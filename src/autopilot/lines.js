// Who says the lines in a film that somebody has a direction for. When every scene has a yes, its words get a voice, before the video AI films the scenes and before
// all of them are joined: how long a line really takes decides whether its scene gives it enough time, see src/composite/words.js. Where the words fit, a scene stays
// exactly what they said yes to. Where they don't, that one scene gets the time, and is shown to them once more.
//
// This is asked for, and never just done: the voice that fits such a film uses credits of their own ElevenLabs plan. A free one never steps in here without a word.
import { noteFor } from '../composite/how-said.js';
import { nextTake, noteFirst, takesOf } from '../composite/line-takes.js';
import { canPerform, elevenStatus, seanHere, tooFew } from '../elevenlabs.js';
import { currentSpeech, hasWords, sayOf } from '../media.js';
import { spokenOnly } from '../narration.js';
import { mediaOf } from '../shot-files.js';
import * as store from '../storage.js';
import { sanitizeOptions } from '../storyboard.js';
import { isChosen, isEleven, kindOf, nameOf, voiceFor, whyNot } from '../voices.js';
import { lettersOf } from './credits.js';

const FITS = 'Sean'; // the voice that was chosen for this kind of film by ear. The app knows him only once ElevenLabs is connected
const ownOf = (project, scene) => mediaOf(project, scene.id).recording ?? null;
const inTens = (n) => Math.ceil(n / 10) * 10;
const wordsIn = (project) => project.scenes.filter(hasWords).map((s) => `${s.id} ${s.narration.trim()}`).join('\n');
// Whether they want the film without the words that stand in it now. With other words, or once they choose a voice, that is over.
export const isLeftOut = (project) => !project.options.voice && !!project.unsaid && project.unsaid === wordsIn(project);
// Whose voice it is: the one that says them now, the one that did before they left their words out, or the one that is meant for this kind of film.
export const voiceOf = (project) => project.options.voice || project.unsaidBy || voiceFor(kindOf(project));

// Everything that is said in the film, for the page, or null when there are no words in it.
//   lines    [{ scene, n, text, how, url, own, again, takes }], in the order of the scenes. how: how it should sound, as somebody wrote it, or as the story asks for as
//            long as nobody has said it. url: the voice, or null as
//            long as nobody has said it. own: it is a recording of theirs. again: how many credits it takes to say this one once more, without what somebody writes
//            about how it should sound. takes: [{ file, how, now, url }], when it was said several times and they can choose, see src/composite/line-takes.js
//   open     the numbers of the scenes in which nobody has said them yet. None when they want the film without its words, and then out is true
//   by       whose voice says them. plan: whether it comes from their ElevenLabs plan. credits: about how many that takes. left: how many there are, if that is known
//   few      { need, left, until } when there are not enough for it, see tooFew() in src/elevenlabs.js, or null
//   why      why this voice can't speak right now, or null. offline: whether that is because of "Only on this Mac". other: that it isn't the one that was meant for
//            this film, because their account doesn't have that one
export function linesOf(project) {
  const spoken = project.scenes.filter(hasWords);
  if (!spoken.length) return null;
  const { options, spare } = project;
  const voice = voiceOf(project);
  const [plan, status] = [isEleven(voice), elevenStatus()];
  // As it is once they press the button that names this voice: what it has said before counts again then, and takes no credits a second time.
  const then = { ...project, options: { ...options, voice } };
  const isOpen = (s) => !ownOf(project, s) && (!currentSpeech(then, s) || (plan && !!spare)); // spare: a free voice has only stepped in
  const out = isLeftOut(project);
  const open = out ? [] : spoken.filter(isOpen);
  const numberOf = (s) => project.scenes.indexOf(s) + 1;
  const noted = (s) => (plan && open.includes(s) ? { ...s, say: noteFor(project, s) } : s); // what the voice is going to be told
  const letters = plan ? lettersOf(spoken.filter((s) => !ownOf(project, s)).map(noted), open.map(noted)) : 0;
  return {
    lines: spoken.map((s) => {
      const [own, said] = [ownOf(project, s), currentSpeech(then, s)];
      return { scene: s.id, n: numberOf(s), text: spokenOnly(s.narration), how: sayOf(noted(s)), url: said ?? own ? `/files/${project.id}/media/${(said ?? own).file}` : null, own: !!own, again: plan ? lettersOf([{ ...s, say: '' }]) : 0, takes: takesOf(then, s).map((t) => ({ ...t, url: `/files/${project.id}/media/${t.file}` })) };
    }),
    open: open.map(numberOf), out, by: plan && !status.ready && !options.voice ? FITS : nameOf(voice), plan,
    credits: inTens(letters), left: plan ? status.credits?.left ?? null : null, few: plan && status.ready && letters ? tooFew(letters) : null,
    why: plan && !canPerform() ? whyNot(status) : null, offline: status.onlyHere, other: plan && status.ready && !options.voice && !seanHere() && !isChosen(kindOf(project)),
  };
}

// Somebody has pressed the button that names the voice, so it is the one of this film from now on. again: the scenes whose lines are said once more. how: how these
// should sound, in a few words, or '' for as the voice thinks best.
const HOW = 80; // letters, as in a scene, see storyboard.js
export function chooseVoice(project, { again = [], how = '' } = {}) {
  const wish = how.replace(/[[\]\s]+/g, ' ').trim().slice(0, HOW);
  project.options.voice = voiceOf(project);
  for (const it of ['spare', 'unsaid', 'unsaidBy']) delete project[it];
  for (const s of project.scenes.filter((x) => again.includes(x.id) && !ownOf(project, x))) {
    noteFirst(project, s);
    s.edit = { ...s.edit, take: nextTake(project, s) };
    if (wish) s.say = wish; else delete s.say;
  }
  return store.saveProject(project);
}
// The voice of a film that had none before was asked, and has said nothing: it isn't allowed to, or somebody has pressed Stop. Then the film has none again, so whoever takes another one under
// Voices hears that one in it.
export function letGo(project) {
  if (project.scenes.some((s) => hasWords(s) && !ownOf(project, s) && currentSpeech(project, s))) return;
  project.options.voice = '';
  store.saveProject(project);
}
// The film is made without its words. What they have recorded themselves is still heard, and what a voice has said stays where it is.
export const saysNothing = (project) => store.saveProject(leaveOut(project));
function leaveOut(project, by = project.options.voice) {
  if (by) project.unsaidBy = by;
  project.options.voice = '';
  delete project.spare;
  project.unsaid = wordsIn(project);
  return project;
}
// The settings of a video as a page sends them, see newOptions() in public/app.js. Whoever chooses there that nobody speaks in a film with a direction has left its words out, as with the
// button for it: without this the film would come out silent, and the Autopilot would still say whose voice it has. But a page that was opened before an update sends all of them with
// every change (kind, which nobody can change there). It may only not have heard yet of a voice that was chosen in the meantime, so that one stays.
export function takeSettings(project, sent) {
  const { voice: before } = project.options;
  const none = !!project.direction && !!before && sent.voice === '';
  project.options = sanitizeOptions(none && sent.kind ? { ...sent, voice: before } : sent, project.options);
  if (none && !sent.kind) leaveOut(project, before);
}
// Until the end of 2026 such a page did take the voice out of a film, right after the lines were said. Nobody has left them out there, so the voice comes back when the app starts, and what it
// has said before takes no credits. Gives whether it did.
export function voiceBack(project) {
  if (!project.direction || project.options.voice || project.unsaid !== undefined) return false;
  const then = { ...project, options: { ...project.options, voice: voiceOf(project) } };
  if (!project.scenes.some((s) => hasWords(s) && !ownOf(project, s) && currentSpeech(then, s))) return false;
  project.options.voice = then.options.voice;
  return true;
}
// They want their words in it after all. Nobody says anything because of that. What was said before is heard again, and for all the rest the page names the voice, and
// about how many credits it takes.
export function saysAgain(project) {
  if (project.unsaidBy) project.options.voice = project.unsaidBy;
  for (const it of ['unsaid', 'unsaidBy']) delete project[it];
  return store.saveProject(project);
}
