// The review: what a person said about every scene, and what is made again because of it.
//
// project.review[scene] = { state, picture, clip, ... }. Without one, nobody has looked at the scene yet.
//   kept    somebody pressed "Keep" for exactly this picture and this clip. From then on both stay, whatever changes around them.
//   wrong   somebody said what is wrong with it: { mistakes, choices, note, from }. It waits to be made again. While that is being done:
//           { steps } still to do, and { before }
//   again   it was made again and waits to be compared: { before: { picture, clip, speech, scene } }, with the words from before
// tried: the steps that were made again for this already, see src/repair.js. After three of them a person has to decide.
// by: 'autopilot' when no person said it, see src/autopilot/mend.js. That counts as nobody's opinion, and it is never a yes.
// Nothing in this file ever says yes by itself. What the app measures only says where to look.
import fs from 'node:fs';
import path from 'node:path';
import { inWords, MISTAKES, mistakesFor, SAID } from '../public/review-words.js';
import { CLOSENESS } from '../public/film/choices.js';
import { showsTwin, takeTwin, twinOf } from './animate/twin.js';
import { cleanPicture, earlierLooks, pictureOf } from './assets.js';
import { FOLLOWED } from './motions.js';
import { clipProblems, farApart, measure } from './checks.js';
import { isScenes } from './direct.js';
import { canLook, hintsOf, isForEyes, leftToSee, lookedAt, wasRight } from './eyes.js';
import { expectedIn, knownOf } from './expected.js';
import { canMeasure } from './sight/index.js';
import { quiet } from './film.js';
import { inWords as soundsInWords, recordingsFor, soundsIn } from './heard.js';
import { usedIn } from './library.js';
import { directionOf } from './modes.js';
import { chooseVersion, currentClip, currentPicture, currentSpeech, currentStar, filmKey, hasWords, isStill, mediaDir, mediaOf } from './media.js';
import { anyway } from './anyway.js';
import { notesOn } from './autopilot/notes.js';
import { isNarrated } from './narration.js';
import { risksOf } from './production/animation.js';
import { framing, inJerks, ranAway, standStill } from './production/camera.js';
import { inspect } from './production/index.js';
import { areSeveral, countedIn, list, onceEach, sentence, shared } from './production/words.js';
import { canTouch, causeOf, heardIn, isStuck, stepsOf } from './repair.js';
import { cleanSpots } from './wipe.js';
import { eyesSoFar, said as writeDown } from './record.js';
import { castOf } from './scene-maker.js';
import { isComposite, isFilm, isStage } from './storyboard.js';
import { pulseOf } from './takes.js';
import { episodeView, lineNow } from './town-episode.js';
import { filesNow, madeOf, neededFiles, sameFiles, whatChanged, whyGone } from './versions.js';
import { FFMPEG, run } from './video.js';
import { isEleven, voiceNow } from './voices.js';

const fail = (status, message) => Object.assign(new Error(message), { status });
const now = () => new Date().toISOString();
// Whether the page draws the scenes. Then nothing in them can look different by chance, and no model could make them again.
const isDrawnHere = (options) => isStage(options) || isComposite(options);

// ---------- What somebody said ----------
export function stateOf(project, scene) {
  const said = project.review?.[scene.id];
  const files = filesNow(project, scene);
  const made = !!(files.clip || files.picture);
  if (!made) return { state: said && said.state !== 'kept' ? said.state : 'open', made, files };
  // A yes only counts for what somebody saw. A no does too when the scene is moved from somebody's own files: nobody but them changes it, and then it is another one.
  if (said?.state === 'kept' && !sameFiles(said, files)) return { state: 'open', changed: true, made, files };
  if (said?.state === 'wrong' && scene.composite && !sameFiles(said, files)) return { state: 'open', made, files };
  return { state: said?.state ?? 'open', made, files };
}
// The scenes that the app makes again when somebody presses "Fix". One that used up its tries waits for a person instead.
// free: nothing may be spent. Then a line of a voice that takes credits waits as well: only a free voice could say it once more, and that
// one would speak in the whole video from then on.
export const toFix = (project, { free = false } = {}) => project.scenes.filter((s) => project.review?.[s.id]?.state === 'wrong' && !isStuck(project.review[s.id])
  && !(free && project.review[s.id].mistakes?.includes('voice') && isEleven(voiceNow(project))));

// What can be wrong with a scene of this video, as far as the app can put it right.
export const canBeWrong = (project, scene) => mistakesFor({
  film: isFilm(project.options), stage: isDrawnHere(project.options), own: isComposite(project.options), captions: project.options.captions && hasWords(scene), moves: isFilm(project.options) || !!currentClip(project, scene),
  talks: !!project.options.voice && !isNarrated(project.options) && hasWords(scene) && !project.media?.[scene.id]?.recording,
  heard: !!directionOf(project)?.edit && scene.edit?.sound !== 'off' && (soundOf(project, scene)?.play.length > 0 || (!isHushed(project, scene) && !isStill(project, scene) && currentClip(project, scene)?.seen?.sound !== null)),
});
// What is heard of a scene in the newest video besides the voice: { own, play }, whether its clip is, and which recordings are. Null when
// nobody knows it yet, also because somebody said something about its sound since then.
function soundOf(project, scene) {
  const heard = (project.exports ?? []).find((x) => x.film && x.starts)?.starts.find((s) => s.id === scene.id)?.heard;
  return heard && heard.edit === scene.edit?.sound ? heard : null;
}
// Whether the own sound of a clip is left out: because somebody said that it is wrong, or because recordings took its place.
const isHushed = (project, scene) => !!scene.edit?.sound || soundOf(project, scene)?.own === false;

// said: { state: 'kept' | 'wrong' | 'open' | 'more' | 'files', mistakes, choices, note, from, spots, instead, old, by }.
//   from   'start' when the scene is wrong from its first moment on, 'later' when it begins right
//   spots  what somebody drew over in the picture, see src/wipe.js. instead: what should be there, when it should not only go away
//   old    take the version from before back, and keep that one
//   more   three more tries for a scene that used them up
//   files  the clip that is only moved from somebody's own files takes the place of the one by the video AI, see animate/twin.js. Then both stand next to each other
export function say(project, scene, { state, mistakes = [], choices = {}, note = '', from = null, spots: drawn = null, instead = '', old = false, by = null }) {
  const all = (project.review ??= {});
  const last = all[scene.id];
  const before = last?.before;
  if (state === 'open') { delete all[scene.id]; return project; }
  if (state === 'more') {
    if (!isStuck(last)) throw fail(409, 'This scene can still be fixed.');
    all[scene.id] = { ...last, tried: [] };
    return project;
  }
  if (state === 'files') {
    const was = beforeOf(project, scene);
    takeTwin(project, scene, neededFiles(project));
    // Without a clip of the video AI there is nothing to compare it with.
    if (!was.clip) delete all[scene.id];
    else all[scene.id] = { state: 'again', mistakes: last?.mistakes ?? [], choices: last?.choices ?? {}, note: last?.note ?? '', ...(last?.tried?.length && { tried: last.tried }), before: was, cause: { step: 'files', why: 'It is moved from your own files now, without AI.' }, ...(by === 'autopilot' && { by }), ...filesNow(project, scene), at: now() };
    return project;
  }
  if (state === 'kept') {
    if (by) throw fail(409, 'Only a person can keep a scene.');
    if (old) {
      if (!before) throw fail(409, 'There is no earlier version of this scene.');
      scene = takeBack(project, scene, before);
    }
    const files = filesNow(project, scene);
    if (!files.picture && !files.clip) throw fail(409, 'This scene is not made yet, so there is nothing to keep.');
    all[scene.id] = { state: 'kept', ...files, at: now() };
    return project;
  }
  if (state !== 'wrong') throw fail(400, 'Choose "Keep" or say what is wrong.');
  const text = isDrawnHere(project.options) ? '' : String(note ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  const can = canBeWrong(project, scene);
  const wrong = can.filter((id) => Array.isArray(mistakes) && mistakes.includes(id));
  // Somebody who writes that it crackles does not have to press the button for it as well.
  const heard = heardIn(text, can);
  if (can.includes(heard) && !wrong.includes(heard) && (heard === 'sound' || !wrong.length)) wrong.push(heard);
  const spots = drawn && canTouch(project, scene) ? cleanSpots(drawn) : null;
  if (drawn?.length && !spots) throw fail(400, 'Draw over a smaller part of the picture, only over what has to go away.');
  const there = spots ? String(instead ?? '').replace(/\s+/g, ' ').trim().slice(0, 160) : '';
  if (!wrong.length && !text && !spots) throw fail(400, 'Choose what is wrong first.');
  const chosen = Object.fromEntries(wrong.filter((id) => Object.hasOwn(MISTAKES[id].choices ?? {}, choices?.[id])).map((id) => [id, choices[id]]));
  // When it is still wrong after it was made again, the next try begins somewhere else.
  const tried = ['wrong', 'again'].includes(last?.state) ? last.tried : null;
  all[scene.id] = {
    state: 'wrong', mistakes: wrong, choices: chosen, note: text, ...(['start', 'later'].includes(from) && { from }), ...(spots && { spots, ...(there && { instead: there }) }), ...(tried?.length && { tried }), ...(last?.state === 'wrong' && last.edited && { edited: last.edited }), ...(by === 'autopilot' && { by }),
    ...filesNow(project, scene), at: now(),
  };
  return project;
}

// The same, and written down for the record of what worked, see src/record.js. Of a scene that is wrong, only what is made again is to blame.
export function answer(project, scene, body) {
  const all = (s) => ({ ...filesNow(project, s), key: null, voice: isFilm(project.options) ? null : currentSpeech(project, s)?.file });
  const seen = all(scene);
  const eyes = wasRight(project, scene, body);
  say(project, scene, body);
  const now = project.review?.[scene.id];
  if (body.state === 'kept') {
    if (body.old) writeDown(project, scene.id, { verdict: 'worse', files: seen });
    writeDown(project, scene.id, { verdict: 'kept', files: all(project.scenes.find((s) => s.id === scene.id)), eyes });
  } else if (body.state === 'wrong') {
    const cause = isStuck(now) ? null : causeOf(project, scene, now);
    const steps = cause ? stepsOf(cause, now) : new Set(['picture', 'clip']);
    writeDown(project, scene.id, { verdict: 'wrong', files: Object.fromEntries(Object.entries(seen).filter(([k]) => steps.has(k))), ...now, ...(now.spots && { note: now.instead ? `Drawn over. Instead: ${now.instead}` : 'Drawn over' }), cause, eyes });
  }
  return project;
}

// The whole video, approved by somebody. It needs a yes to every scene, and all of those scenes in exactly this file. Saving a video never
// needs this: until then it is a draft.
export function approve(project, file) {
  const film = (project.exports ?? []).find((x) => x.film);
  if (film?.file !== file) throw fail(409, 'There is a newer version of this video. Watch that one first.');
  if (film.preview) throw fail(409, 'This is a quick preview. Make the full video first.');
  const states = project.scenes.map((s) => stateOf(project, s).state);
  const [wrong, open] = [states.filter((s) => s === 'wrong').length, states.filter((s) => ['open', 'again'].includes(s)).length];
  if (wrong) throw fail(409, `${wrong === 1 ? 'One scene still needs' : `${wrong} scenes still need`} fixing.`);
  if (open) throw fail(409, `${open === 1 ? 'One scene is' : `${open} scenes are`} not looked at yet.`);
  if (film.key !== filmKey(project)) throw fail(409, 'This video doesn\'t have all the scenes that you kept. Update it first.');
  project.approved = { file, at: now() };
  writeDown(project, null, { verdict: 'kept', files: { film: file }, note: 'Approved' });
  return project;
}

// The scene as it is now, to compare with once it was made again: its words too, because they are changed to put the mistake right.
export const beforeOf = (project, scene) => ({ ...filesNow(project, scene), speech: isFilm(project.options) ? null : currentSpeech(project, scene) ?? null, scene: structuredClone(scene) });
const CHANGED = ['visual', 'motion', 'plan', 'say', 'edit', 'notes', 'follows', 'still', 'durationSec', 'prompt', 'refs', 'seed', 'stage', 'start', 'direct', 'composite', 'sayAt'];
export function takeBack(project, scene, before) {
  for (const k of CHANGED) if (before.scene[k] === undefined) delete scene[k]; else scene[k] = structuredClone(before.scene[k]);
  if (isFilm(project.options)) return scene; // its clips are found by the words
  if (before.picture) chooseVersion(project, scene, 'picture', before.picture);
  if (before.clip) chooseVersion(project, scene, 'clip', before.clip);
  if (before.speech && fs.existsSync(path.join(mediaDir(project.id), before.speech.file))) mediaOf(project, scene.id).speech = before.speech;
  return scene;
}

// ---------- What is made again ----------
const withSentence = (text, more) => (more && !text.toLowerCase().includes(more.toLowerCase().replace(/[.]$/, '')) ? `${more} ${text}`.trim() : text);
const NEARER = { closer: { wide: 'medium', medium: 'close', close: 'close' }, further: { close: 'medium', medium: 'wide', wide: 'wide' } };
const SIZES = ['wide', 'medium', 'close'];
// What somebody wrote about the voice, as a direction for it. A complaint is turned around: who hears a robot wants more life in it, and the
// robot is never handed on.
const TURNED = {
  livelier: /\b(robot\w*|flat|monoton\w*|bor(ed|ing)|(one|same) tone|lifeless|reading)\b/i, slower: /\b(too fast|rush\w*|slower|slow down)\b/i,
  calmer: /\b(too loud|shout\w*|scream\w*|too (much|excited))\b/i,
};
const WISH = /\b(should|must|needs? to|has to|more|less|please|say it|as if|like (he|she|it|they|somebody|someone) )/i;
const asked = (note) => SAID[Object.keys(TURNED).find((id) => TURNED[id].test(note))] ?? (WISH.test(note) ? note.slice(0, 80) : null);
const howToSay = (scene, { mistakes, choices, note }, steps) => (mistakes.includes('voice') ? {
  ...(SAID[choices.voice] ? { say: SAID[choices.voice] } : steps.size === 1 && asked(note) ? { say: asked(note) } : {}),
  take: (scene.edit?.take ?? 0) + 1, // the same words once more, never the recording that was wrong
} : null);

// The director of the town gets a wish, or one more try.
function askDirector(project, scene, said) {
  const notes = { ...scene.notes };
  if (said.mistakes.includes('frame') && said.choices.frame) {
    const sizes = Object.keys(CLOSENESS); // from the eyes to far away
    const at = Math.max(0, sizes.indexOf(notes.camera ?? episodeView(project)?.lines[scene.id]?.decided.camera ?? 'medium'));
    notes.camera = sizes[Math.min(sizes.length - 1, Math.max(0, at + (said.choices.frame === 'closer' ? -1 : 1)))];
  } else if (said.mistakes.some((id) => ['frame', 'move'].includes(id))) notes.again = (notes.again ?? 0) + 1;
  const how = howToSay(scene, said, new Set(['voice']));
  return { ...(Object.keys(notes).length && { notes }), ...(how && { edit: { ...scene.edit, take: how.take }, ...(how.say && { say: how.say }) }) };
}

// The words of a scene, changed so that the mistake can't easily happen again. Only what should be there is said, never what should
// not: a picture model paints whatever it reads.
//   change(text, wish, what)   works a wish into a description, by the free writer. what: 'picture' or 'movement'
//   plan(wrong, keeps)         plans the scene again, by the free writer. Gives { plan, visual, motion }, or null
//   one(text, note)            how the one thing that somebody means looks when it is right, by the free writer: { order, visual }, or null
// Gives { cause, steps, words, touch }: why it is wrong, what has to be made again, the parts of the scene that are different, and what is
// changed in the picture when the rest of it stays: { order, file }, { same, note, file } when somebody has to look as in their clean picture, or
// { spots, instead, file } when somebody has drawn over it.
export async function putRight(project, scene, said, { change, plan: planAgain = async () => null, one = async () => null }) {
  const { mistakes = [], choices = {}, note = '' } = said;
  let cause = causeOf(project, scene, said);
  const byWords = cause.step === 'touch' && !cause.same && !cause.drawn;
  const right = byWords && await one(scene.visual, note);
  if (byWords && !right) cause = causeOf(project, scene, { ...said, whole: true });
  if (isFilm(project.options)) return { cause, steps: new Set(), words: askDirector(project, scene, { mistakes, choices, note }) };
  const steps = stepsOf(cause, said);
  const has = (id) => mistakes.includes(id);
  const again = cause.step === 'words' && !said.edited && scene.plan ? await planAgain([...(said.tried?.length ? [] : [cause.why]), ...mistakes.filter((id) => WRONG[id]).map((id) => WRONG[id](scene.plan, choices[id])), note && `Somebody who saw it says: "${note}"`].filter(Boolean).join(' '), cause.keeps) : null;
  const next = { visual: scene.visual, motion: scene.motion, plan: scene.plan && structuredClone(scene.plan), edit: { ...scene.edit }, ...again };
  const { plan } = next;
  const who = plan?.who ?? [];
  if (right) next.visual = right.visual; // the clip has to know it as well
  else if (cause.drawn) { if (said.instead) next.visual = withSentence(next.visual, sentence(said.instead)); }
  else if (!said.edited && !cause.same && steps.has('picture')) {
    if (has('frame') && plan) {
      const size = NEARER[choices.frame]?.[plan.size] ?? SIZES.find((s) => s !== plan.size);
      const [was, is] = [framing(plan), framing({ ...plan, size })];
      next.visual = next.visual.includes(was) ? next.visual.replace(was, is) : withSentence(next.visual, is);
      plan.size = size;
    } else if (has('frame')) next.visual = withSentence(next.visual, choices.frame === 'further' ? 'Seen from further away, with more of the place around.' : 'Seen from closer, so that what matters is large.');
    if (has('twice') && who.length) next.visual = withSentence(next.visual, onceEach(who, 'in the picture'));
    if (has('twice')) for (const t of plan?.things ?? []) next.visual = withSentence(next.visual, sentence(`${t.what} ${t.where}`));
    if (has('place') && plan?.place) next.visual = withSentence(next.visual, `The place is ${plan.place}, with exactly its own things, colours and light.`);
    if (note && !again) next.visual = await change(next.visual, note, 'picture');
    // A scene that begins on the last moment of the one before gets a picture of its own when its picture is wrong.
    if (scene.follows && project.options.kind !== 'nostalgia') Object.assign(next, { follows: false, ...(scene.start === 'follow' && { start: 'words' }) });
  } else if (!said.edited && steps.has('clip')) {
    // The picture is right, so the clip only has to stay with it.
    if (has('twice') && who.length) next.motion = withSentence(next.motion, `Only ${list(who)} ${areSeveral(who) ? 'are' : 'is'} in the picture, from the first moment to the last.`);
    if (has('look') && who.length) next.motion = withSentence(next.motion, `${list(who)} ${areSeveral(who) ? 'keep' : 'keeps'} exactly the same face, colours and clothes from the first moment to the last.`);
    // In the scene editor nobody has planned who is there, so the first picture says it.
    if (!plan && isScenes(project.options)) {
      if (has('twice')) next.motion = withSentence(next.motion, 'Exactly those who are there in the first moment stay in the picture until the last, each of them once.');
      if (has('look')) next.motion = withSentence(next.motion, 'Everybody keeps exactly the same face, colours and clothes as in the first moment.');
    }
    if (has('place')) next.motion = withSentence(next.motion, 'The place and the light stay exactly the same from the first moment to the last.');
    if (has('frame') && plan && plan.camera !== 'still') [next.motion, plan.camera] = [standStill(next.motion), 'still'];
    if (note && !again) next.motion = await change(next.motion, note, 'movement');
  }
  const how = howToSay(scene, { mistakes, choices, note }, steps);
  if (how) {
    next.edit.take = how.take;
    if (how.say) next.say = how.say;
  }
  // First recordings take the place of the clip's own sound. When they are what is wrong, only the voice is left.
  if (has('sound')) next.edit.sound = !isHushed(project, scene) && recordingsFor(soundsIn(project, scene)).play.length ? 'real' : 'off';
  if (has('words')) next.edit.words = choices.words ?? 'higher';
  if (has('cut')) next.edit.cut = Math.max(-3, Math.min(3, (next.edit.cut ?? 0) + (choices.cut === 'longer' ? 1 : -1)));
  if (!Object.keys(next.edit).length) delete next.edit;
  return {
    cause, steps, words: Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)),
    ...((right || cause.same || cause.drawn) && { touch: { ...(right ? { order: right.order } : cause.drawn ? { spots: said.spots, instead: said.instead } : { same: true, note }), file: currentPicture(project, scene).file } }),
  };
}
// What is wrong, for the writer who plans the scene again.
const WRONG = {
  twice: (plan) => `The picture model drew somebody twice or left somebody out. ${plan.who.length ? `It should be like this: ${onceEach(plan.who)}` : 'Nobody should be there.'}`,
  look: (plan) => `${list(plan.who) || 'Somebody'} came out with another look. Show them from closer and from the front.`,
  place: (plan) => `The place did not look like ${plan.place || 'it should'}. Name two things that stand there.`,
  frame: (_, choice) => `It is ${choice === 'further' ? 'too close' : 'too far away'}.`,
  move: () => 'The movement came out wrong. Choose another, simpler one that shows the same.',
};

// ---------- What the app can see by itself ----------
const MOMENTS = 8; // pictures from a clip, side by side
// Measures one clip and puts its moments side by side in one picture.
export async function lookAt(file) {
  const seen = await measure(file);
  const moments = `${path.parse(file).name}-moments.jpg`;
  await run(FFMPEG(), [...quiet, '-i', file, '-an', '-vf', `fps=${MOMENTS}/${Math.max(0.5, seen.seconds)},scale=-2:300,tile=${MOMENTS}x1`, '-frames:v', '1', '-q:v', '4', path.join(path.dirname(file), moments)]);
  return { ...seen, moments };
}
const clipOf = (project, scene) => (isFilm(project.options) ? lineNow(project, scene).clip : isStill(project, scene) ? null : currentClip(project, scene));
// The clips on screen that nobody has measured yet: { [file]: seen }. A few at a time, so that the Mac stays usable.
export async function lookThrough(project) {
  const files = project.scenes.map((s) => clipOf(project, s)).filter((v) => v && !v.seen).map((v) => v.file);
  const found = {};
  const work = async () => {
    for (let file; (file = files.shift()); ) found[file] = await lookAt(path.join(mediaDir(project.id), file)).catch((err) => { console.error(err); return { failed: true }; });
  };
  await Promise.all([work(), work(), work()]);
  return found;
}
export function keepSeen(project, found) {
  for (const m of Object.values(project.media ?? {})) for (const v of m.clips) if (found[v.file]) v.seen = found[v.file];
  return project;
}

// What was measured in the clip of a scene, as sentences. Null when nobody measured it yet.
function measured(project, scene, i) {
  const checks = (isFilm(project.options) ? [] : currentPicture(project, scene)?.checks ?? []).filter((c) => c.level === 'warn').map((c) => c.text);
  const clip = clipOf(project, scene);
  if (!clip) return checks;
  const { seen } = clip;
  if (!seen) return null;
  if (seen.failed) return [...checks, 'This clip could not be opened. Have it made again.'];
  const drawn = isDrawnHere(project.options);
  const found = clipProblems(seen, { seconds: drawn ? 0 : scene.durationSec, drawn, turns: knownOf(project, scene)?.turns });
  const before = project.scenes[i - 1];
  const other = before && !drawn && clipOf(project, before)?.seen;
  if (other?.ends && scene.plan && before.plan?.place === scene.plan.place && farApart(other, seen)) found.push({ what: 'colourJump', scene: i + 1 });
  const ran = scene.plan && !drawn && ranAway(clip.smooth?.closer, scene.plan, project.options.firstPerson);
  if (ran) found.push(ran);
  if (scene.plan && !drawn && inJerks(clip.smooth?.pace)) found.push({ what: 'jerks' });
  // The video model shows many pictures twice. The ones that are missing are drawn right after filming, see src/smooth.js, if that works here.
  if (clip.smooth?.repeated > 3 && !clip.smooth.drawn) checks.push('The movement stutters, because it could not be made smooth on this computer.');
  const { guide, followed } = clip;
  if (guide && guide.way !== 'words' && Number.isFinite(followed?.camera) && followed.camera < FOLLOWED) checks.push(`The camera followed the chosen movement only to ${Math.round(followed.camera * 100)} of 100.`);
  return [...checks, ...found.map(inWords)];
}
// What only somebody's eyes can judge, as short things to compare with the clip. It comes from the plan of the scene.
function lookClosely(project, scene, i) {
  const { plan } = scene;
  if (!plan) return ownClosely(project, scene);
  const before = project.scenes[i - 1]?.plan;
  const moves = !!clipOf(project, scene); // a painted picture shows only how the scene begins
  // The picture model can't count. A number that only the line names counts when the picture shows these things.
  const inPicture = [...plan.who, plan.start, ...plan.things.map((t) => t.what)].join('. ');
  const [many, told] = [countedIn(inPicture), countedIn(scene.narration)];
  const count = many ?? (told && shared(told.split(' ').at(-1), inPicture).length ? told : null);
  return [
    plan.who.length ? `${onceEach(plan.who).replace(/\.$/, '')}, and nobody else.` : 'Nobody is in it.',
    ...plan.things.slice(0, 2).map((t) => `${sentence(t.what).replace(/\.$/, '')}: ${t.where}.`),
    count && `Count them: ${count}. The picture AI often paints one too many or too few.`,
    moves && plan.end && `At the end: ${plan.end.replace(/[.]*$/, '.')}`,
    before && before.place === plan.place && before.end && `It goes on from: ${before.end.replace(/[.]*$/, '.')}`,
    ...(moves ? risksOf(plan.action) : []).slice(0, 1).map((why) => `Look twice, because ${why}.`),
  ].filter(Boolean);
}
// Whoever and whatever of somebody's own library is in a scene.
const ownIn = (project, scene) => (project.options.kind === 'nostalgia' ? usedIn(project, scene) : isScenes(project.options) ? castOf(project, scene) : []);
// The same for a scene without a plan, in which somebody's own characters are.
function ownClosely(project, scene) {
  const theirs = ownIn(project, scene).filter((u) => !['place', 'style'].includes(u.type));
  if (!theirs.length) return [];
  const own = theirs.filter((u) => u.pictures?.length).map((u) => u.name);
  const { people } = expectedIn(project, scene);
  return [
    people && (people.length ? `${onceEach(people.map((p) => p.name)).replace(/\.$/, '')}, and nobody else.` : 'Nobody is in it.'),
    own.length > 0 && `${sentence(list(own)).replace(/\.$/, '')} ${own.length > 1 ? 'look' : 'looks'} the same as in your ${own.length > 1 ? 'pictures' : 'picture'}.`,
  ].filter(Boolean);
}
// The pictures that a scene should look like: its star or its hero, its other characters and its place.
function likeWhat(project, scene, url) {
  if (isDrawnHere(project.options)) return [];
  const text = ` ${(scene.visual ?? '').toLowerCase()} `;
  const star = currentStar(project);
  const own = ownIn(project, scene);
  return [
    ...(star ? [{ name: 'Your star', kind: 'character', url: url(star.file) }] : []),
    ...own.filter((u) => u.pictures?.length && u.type !== 'style').map((u) => ({ name: u.name, kind: u.type, url: url(u.pictures[0]) })),
    ...(project.assets ?? []).filter((a) => ['character', 'place'].includes(a.kind) && text.includes(a.name.toLowerCase()) && (a.made?.file || (a.file && !a.person)))
      .map((a) => ({
        id: a.id, name: a.name, kind: a.kind, url: url(pictureOf(a, project.options) ?? a.made?.file ?? a.file), ...(a.written && { written: true }),
        ...(cleanPicture(a, project.options) && { change: true }), earlier: earlierLooks(a, project.options).map((e) => url(e.file)),
      })),
  ].slice(0, 4);
}

// The picture that a scene had until something changed. It is still in the finished video, so the row of all scenes goes on showing it.
function lastPicture(project, scene) {
  const { pictures = [], picture } = project.media?.[scene.id] ?? {};
  return (pictures.find((v) => v.file === picture) ?? pictures.at(-1))?.file ?? null;
}

// Everything the page shows in the review.
export function describeReview(project) {
  const url = (file) => (file ? `/files/${project.id}/media/${file}` : null);
  const film = (project.exports ?? []).find((x) => x.film);
  const made = film && madeOf(project, film.file);
  const begins = film?.starts ?? film?.begins ?? [];
  const nothingChanged = film && !made && film.key === filmKey(project, { preview: film.preview });
  // Where a scene is in the finished video, as long as it is still the same one there.
  const inFilm = (scene, files) => {
    const n = begins.findIndex((b) => b.id === scene.id);
    const then = made?.scenes.find((s) => s.scene.id === scene.id);
    const parts = ({ narration, say: how, edit }) => JSON.stringify([narration, how, edit]);
    if (n < 0 || !(nothingChanged || (then && sameFiles(then, files) && parts(then.scene) === parts(scene)))) return null;
    return { url: film.url, from: begins[n].at, to: begins[n + 1]?.at ?? film.durationSec };
  };
  const left = isForEyes(project) ? leftToSee(project) : new Set(); // the scenes at which the app could still look
  const scenes = project.scenes.map((scene, i) => {
    const { state, changed, made: isMade, files } = stateOf(project, scene);
    const said = project.review?.[scene.id];
    const { mistakes, choices, note, from, before, steps, tried } = said ?? {};
    const cause = state === 'wrong' && !steps && !isStuck(said) ? causeOf(project, scene, said) : null;
    const clip = clipOf(project, scene);
    return {
      id: scene.id, state, made: isMade, ...(changed && { changed }), picture: url(files.picture), ...(!files.picture && lastPicture(project, scene) && { was: url(lastPicture(project, scene)) }), clip: url(files.clip), moments: url(clip?.seen?.moments), seconds: clip?.seen?.seconds ?? null,
      voice: isFilm(project.options) ? null : url(currentSpeech(project, scene)?.file), ...(isHushed(project, scene) && { hushed: true }), heard: soundsInWords(soundOf(project, scene)?.play ?? []), film: inFilm(scene, files), can: canBeWrong(project, scene),
      ...(canTouch(project, scene) && { draw: true }), ...(['wrong', 'again'].includes(state) && { mistakes, choices, note, from, tried: tried?.length ?? 0, ...(said.by && { by: said.by }), ...(said.spots && { over: said.instead ?? '', ...(state === 'wrong' && !steps && { spots: said.spots }) }) }), ...(steps && { working: true }), ...(isStuck(said) && { stuck: true }), ...(twinOf(project, scene) && { twin: showsTwin(project, scene) ? 'is' : 'can' }),
      ...(cause && { cause: { step: cause.step, why: cause.why } }),
      before: state === 'again' && before ? { picture: url(before.picture), clip: url(before.clip), voice: url(before.speech?.file), words: before.scene.narration } : null,
      measured: measured(project, scene, i), close: lookClosely(project, scene, i), hints: isForEyes(project) ? hintsOf(project, scene) : null, ...(isForEyes(project) && { looked: { ...lookedAt(project, scene), left: left.has(scene.id) } }), like: likeWhat(project, scene, url),
    };
  });
  const count = (state) => scenes.filter((s) => s.made && s.state === state).length;
  return {
    scenes, counts: { all: scenes.length, made: scenes.filter((s) => s.made).length, kept: count('kept'), wrong: toFix(project).length, stuck: scenes.filter((s) => s.stuck).length, again: count('again'), open: count('open') },
    ...(isDrawnHere(project.options) ? {} : { note: true }), ...(isComposite(project.options) && { own: true }), ...(project.direction && { notes: anyway('What somebody wrote down about their film', () => notesOn(project), []) }), ...(isForEyes(project) && (canLook() || canMeasure()) && { eyes: { left: left.size, soFar: eyesSoFar() } }), films: describeFilms(project), approved: project.approved ?? null,
  };
}
// The finished videos, the newest first: what was measured in each, what is different in it, and whether it can come back.
const describeFilms = (project) => (project.exports ?? []).filter((x) => x.film).map((x) => ({
  file: x.file, url: x.url, preview: x.preview, seconds: x.durationSec, createdAt: x.createdAt, found: x.seen?.problems?.map(inWords) ?? null, seen: x.seen && { cuts: x.seen.cuts, loudness: x.seen.loudness },
  changed: whatChanged(project, x.file), gone: whyGone(project, x.file),
})).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

// The ten stages of a planned video with what each of them has to say, see src/production.
export function describeStages(project) {
  if (!project.story) return null;
  const review = describeReview(project);
  const speech = project.scenes.map((s) => { const v = currentSpeech(project, s); return v && { ...v, by: v.by ?? (project.spare ? 'spare' : 'here') }; });
  const pulse = pulseOf(speech);
  if (pulse && speech.some(Boolean)) Object.assign(speech.find(Boolean), { pulse });
  const found = review.films[0]?.found;
  return inspect(project, {
    voices: speech.map((v) => v?.seconds ?? 0), takes: speech,
    edit: directionOf(project)?.edit, clips: review.scenes.map((s) => s.seconds),
    scenes: review.scenes.map((s) => ({ made: s.made, state: s.state === 'again' ? 'open' : s.state, measured: s.measured })),
    film: found ? { found } : null,
    changed: project.scenes.map((s, i) => (s.mine ? i : -1)).filter((i) => i >= 0),
  });
}
