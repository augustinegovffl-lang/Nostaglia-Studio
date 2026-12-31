// Who says the lines in a film that somebody has a direction for. When every scene has a yes, its words get a voice, before the video AI films the scenes and before
// all of them are joined: how long a line really takes decides whether its scene gives it enough time, see src/composite/words.js. Where the words fit, a scene stays
// exactly what they said yes to. Where they don't, that one scene gets the time, and is shown to them once more.
//
// This is asked for, and never just done: the voice that fits such a film uses credits of their own ElevenLabs plan. A free one never steps in here without a word.
import { noteFor } from '../composite/how-said.js';
import { canPerform, elevenStatus, seanHere } from '../elevenlabs.js';
import { currentSpeech, hasWords, sayOf } from '../media.js';
import { spokenOnly } from '../narration.js';
import { mediaOf } from '../shot-files.js';
import * as store from '../storage.js';
import { isChosen, isEleven, kindOf, nameOf, voiceFor, whyNot } from '../voices.js';
import { lettersOf } from './credits.js';

const FITS = 'Sean'; // the voice that was chosen for this kind of film by ear. The app knows him only once ElevenLabs is connected
const ownOf = (project, scene) => mediaOf(project, scene.id).recording ?? null;
const inTens = (n) => Math.ceil(n / 10) * 10;
const wordsIn = (project) => project.scenes.filter(hasWords).map((s) => `${s.id} ${s.narration.trim()}`).join('\n');
// Whether they want the film without the words that stand in it now. With other words, or once they choose a voice, that is over.
const isLeftOut = (project) => !project.options.voice && !!project.unsaid && project.unsaid === wordsIn(project);

// Everything that is said in the film, for the page, or null when there are no words in it.
//   lines    [{ scene, n, text, how, url, own, again }], in the order of the scenes. how: how it should sound, as somebody wrote it, or as the story asks for as
//            long as nobody has said it. url: the voice, or null as
//            long as nobody has said it. own: it is a recording of theirs. again: how many credits it takes to say this one once more, without what somebody writes
//            about how it should sound
//   open     the numbers of the scenes in which nobody has said them yet. None when they want the film without its words, and then out is true
//   by       whose voice says them. plan: whether it comes from their ElevenLabs plan. credits: about how many that takes. left: how many there are, if that is known
//   why      why this voice can't speak right now, or null. offline: whether that is because of "Only on this Mac". other: that it isn't the one that was meant for
//            this film, because their account doesn't have that one
export function linesOf(project) {
  const spoken = project.scenes.filter(hasWords);
  if (!spoken.length) return null;
  const { options, spare } = project;
  const voice = options.voice || voiceFor(kindOf(project));
  const [plan, status] = [isEleven(voice), elevenStatus()];
  const isOpen = (s) => !ownOf(project, s) && (!currentSpeech(project, s) || (plan && !!spare)); // spare: a free voice has only stepped in
  const out = isLeftOut(project);
  const open = out ? [] : spoken.filter(isOpen);
  const numberOf = (s) => project.scenes.indexOf(s) + 1;
  const noted = (s) => (plan && open.includes(s) ? { ...s, say: noteFor(project, s) } : s); // what the voice is going to be told
  return {
    lines: spoken.map((s) => {
      const [own, said] = [ownOf(project, s), currentSpeech(project, s)];
      return { scene: s.id, n: numberOf(s), text: spokenOnly(s.narration), how: sayOf(noted(s)), url: said ?? own ? `/files/${project.id}/media/${(said ?? own).file}` : null, own: !!own, again: plan ? lettersOf([{ ...s, say: '' }]) : 0 };
    }),
    open: open.map(numberOf), out, by: plan && !status.ready && !options.voice ? FITS : nameOf(voice), plan,
    credits: plan ? inTens(lettersOf(spoken.filter((s) => !ownOf(project, s)).map(noted), open.map(noted))) : 0, left: plan ? status.credits?.left ?? null : null,
    why: plan && !canPerform() ? whyNot(status) : null, offline: status.onlyHere, other: plan && status.ready && !options.voice && !seanHere() && !isChosen(kindOf(project)),
  };
}

// Somebody has pressed the button that names the voice, so it is the one of this film from now on. again: the scenes whose lines are said once more. how: how these
// should sound, in a few words, or '' for as the voice thinks best.
const HOW = 80; // letters, as in a scene, see storyboard.js
export function chooseVoice(project, { again = [], how = '' } = {}) {
  const wish = how.replace(/[[\]\s]+/g, ' ').trim().slice(0, HOW);
  project.options.voice ||= voiceFor(kindOf(project));
  delete project.spare;
  delete project.unsaid;
  for (const s of project.scenes.filter((x) => again.includes(x.id) && !ownOf(project, x))) {
    s.edit = { ...s.edit, take: (s.edit?.take ?? 0) + 1 };
    if (wish) s.say = wish; else delete s.say;
  }
  return store.saveProject(project);
}
// The film is made without its words. What they have recorded themselves is still heard.
export function saysNothing(project) {
  project.options.voice = '';
  delete project.spare;
  project.unsaid = wordsIn(project);
  return store.saveProject(project);
}
// They want their words in it after all. Nobody says anything because of that: the page then names the voice again, and about how many credits it takes.
export function saysAgain(project) {
  delete project.unsaid;
  return store.saveProject(project);
}
