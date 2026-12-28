// The review: what a person said about every scene, and what is made again because of it.
//
// project.review[scene] = { state, picture, clip, ... }. Without one, nobody has looked at the scene yet.
//   kept    somebody pressed "Keep" for exactly this picture and this clip. From then on both stay, whatever changes around them.
//   wrong   somebody said what is wrong with it: { mistakes, choices, note }. It waits to be made again. While that is being done:
//           { steps } still to do, and { before }
//   again   it was made again and waits to be compared: { before: { picture, clip, speech, scene } }, with the words from before
// Nothing in this file ever says yes by itself. What the app measures only says where to look.
import fs from 'node:fs';
import path from 'node:path';
import { inWords, MISTAKES, mistakesFor, SAID } from '../public/review-words.js';
import { CLOSENESS } from '../public/film/choices.js';
import { clipProblems, farApart, measure } from './checks.js';
import { isScenes } from './direct.js';
import { quiet } from './film.js';
import { usedIn } from './library.js';
import { chooseVersion, currentClip, currentPicture, currentSpeech, currentStar, filmKey, hasWords, isStill, mediaDir, mediaOf } from './media.js';
import { isNarrated } from './narration.js';
import { risksOf } from './production/animation.js';
import { framing } from './production/camera.js';
import { inspect } from './production/index.js';
import { list, sentence } from './production/words.js';
import { castOf } from './scene-maker.js';
import { isFilm, isStage } from './storyboard.js';
import { pulseOf } from './takes.js';
import { episodeView, lineNow } from './town-episode.js';
import { filesNow, madeOf, sameFiles, whatChanged, whyGone } from './versions.js';
import { FFMPEG, run } from './video.js';

const fail = (status, message) => Object.assign(new Error(message), { status });
const now = () => new Date().toISOString();

// ---------- What somebody said ----------
export function stateOf(project, scene) {
  const said = project.review?.[scene.id];
  const files = filesNow(project, scene);
  const made = !!(files.clip || files.picture);
  if (!made) return { state: said && said.state !== 'kept' ? said.state : 'open', made, files };
  // A yes only counts for what somebody saw.
  if (said?.state === 'kept' && !sameFiles(said, files)) return { state: 'open', changed: true, made, files };
  return { state: said?.state ?? 'open', made, files };
}
export const toFix = (project) => project.scenes.filter((s) => project.review?.[s.id]?.state === 'wrong');

// What can be wrong with a scene of this video, as far as the app can put it right.
const canBeWrong = (project, scene) => mistakesFor({
  film: isFilm(project.options), stage: isStage(project.options), captions: project.options.captions && hasWords(scene),
  talks: !!project.options.voice && !isNarrated(project.options) && hasWords(scene) && !project.media?.[scene.id]?.recording,
});

// said: { state: 'kept' | 'wrong' | 'open', mistakes, choices, note, old }. old: take the version from before back, and keep that one.
export function say(project, scene, { state, mistakes = [], choices = {}, note = '', old = false }) {
  const all = (project.review ??= {});
  const before = all[scene.id]?.before;
  if (state === 'open') { delete all[scene.id]; return project; }
  if (state === 'kept') {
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
  const wrong = canBeWrong(project, scene).filter((id) => Array.isArray(mistakes) && mistakes.includes(id));
  const text = isStage(project.options) ? '' : String(note ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!wrong.length && !text) throw fail(400, 'Choose what is wrong first.');
  const chosen = Object.fromEntries(wrong.filter((id) => Object.hasOwn(MISTAKES[id].choices ?? {}, choices?.[id])).map((id) => [id, choices[id]]));
  all[scene.id] = { state: 'wrong', mistakes: wrong, choices: chosen, note: text, ...filesNow(project, scene), at: now() };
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
  return project;
}

// The scene as it is now, to compare with once it was made again: its words too, because they are changed to put the mistake right.
export const beforeOf = (project, scene) => ({ ...filesNow(project, scene), speech: isFilm(project.options) ? null : currentSpeech(project, scene) ?? null, scene: structuredClone(scene) });
const CHANGED = ['visual', 'motion', 'plan', 'say', 'edit', 'notes', 'follows', 'still', 'durationSec', 'prompt', 'refs', 'seed', 'stage', 'start', 'direct'];
function takeBack(project, scene, before) {
  for (const k of CHANGED) if (before.scene[k] === undefined) delete scene[k]; else scene[k] = structuredClone(before.scene[k]);
  if (isFilm(project.options)) return scene; // its clips are found by the words
  if (before.picture) chooseVersion(project, scene, 'picture', before.picture);
  if (before.clip) chooseVersion(project, scene, 'clip', before.clip);
  if (before.speech && fs.existsSync(path.join(mediaDir(project.id), before.speech.file))) mediaOf(project, scene.id).speech = before.speech;
  return scene;
}

// ---------- What is made again ----------
// Which steps a mistake needs. A note without a mistake is about the picture, unless it is about a movement.
const ABOUT_MOVING = /\b(mov\w+|walks?|runs?|jumps?|turns?|falls?|fast(er)?|slow(er|ly)?|speed|still|stands?|shak\w+|wobbl\w+|slid\w+|float\w*|mouth|lips|blink\w*|wav(es|ing))\b/i;
export function stepsFor({ mistakes = [], note = '' }) {
  const steps = new Set(mistakes.map((id) => MISTAKES[id].again));
  if (!mistakes.length) steps.add(ABOUT_MOVING.test(note) ? 'clip' : 'picture');
  if (steps.has('picture')) steps.add('clip');
  return steps;
}
const withSentence = (text, more) => (more && !text.toLowerCase().includes(more.toLowerCase().replace(/[.]$/, '')) ? `${more} ${text}`.trim() : text);
const NEARER = { closer: { wide: 'medium', medium: 'close', close: 'close' }, further: { close: 'medium', medium: 'wide', wide: 'wide' } };
const SIZES = ['wide', 'medium', 'close'];
const howToSay = (scene, { mistakes, choices, note }, steps) => (mistakes.includes('voice') ? {
  ...(SAID[choices.voice] ? { say: SAID[choices.voice] } : steps.size === 1 && note ? { say: note.slice(0, 80) } : {}),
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
// Gives { steps, words }: what has to be made again, and the parts of the scene that are different.
export async function putRight(project, scene, { mistakes = [], choices = {}, note = '' }, { change }) {
  const said = { mistakes, choices, note };
  if (isFilm(project.options)) return { steps: new Set(), words: askDirector(project, scene, said) };
  const steps = stepsFor(said);
  const next = { visual: scene.visual, motion: scene.motion, plan: scene.plan && structuredClone(scene.plan), edit: { ...scene.edit } };
  const { plan } = next;
  const who = plan?.who ?? [];
  const has = (id) => mistakes.includes(id);
  if (has('frame') && plan) {
    const size = NEARER[choices.frame]?.[plan.size] ?? SIZES.find((s) => s !== plan.size);
    const [was, is] = [framing(plan), framing({ ...plan, size })];
    next.visual = next.visual.includes(was) ? next.visual.replace(was, is) : withSentence(next.visual, is);
    plan.size = size;
  } else if (has('frame')) next.visual = withSentence(next.visual, choices.frame === 'further' ? 'Seen from further away, with more of the place around.' : 'Seen from closer, so that what matters is large.');
  if (has('twice') && who.length) next.visual = withSentence(next.visual, `There is exactly one ${list(who.map((w, i) => (i ? `one ${w}` : w)))} in the picture.`);
  if (has('twice')) for (const t of plan?.things ?? []) next.visual = withSentence(next.visual, sentence(`${t.what} ${t.where}`));
  if (has('place') && plan?.place) next.visual = withSentence(next.visual, `The place is ${plan.place}, with exactly its own things, colours and light.`);
  if (note && steps.has('picture')) next.visual = await change(next.visual, note, 'picture');
  if (note && steps.has('clip') && !steps.has('picture')) next.motion = await change(next.motion, note, 'movement');
  const how = howToSay(scene, said, steps);
  if (how) {
    next.edit.take = how.take;
    if (how.say) next.say = how.say;
  }
  if (has('words')) next.edit.words = choices.words ?? 'higher';
  if (has('cut')) next.edit.cut = Math.max(-3, Math.min(3, (next.edit.cut ?? 0) + (choices.cut === 'longer' ? 1 : -1)));
  if (!Object.keys(next.edit).length) delete next.edit;
  // A scene that begins on the last moment of the one before gets a picture of its own when its picture is wrong.
  if (steps.has('picture') && scene.follows && project.options.kind !== 'nostalgia') next.follows = false;
  return { steps, words: Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)) };
}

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
  const drawn = isStage(project.options);
  const found = clipProblems(seen, { seconds: drawn ? 0 : scene.durationSec, drawn });
  const before = project.scenes[i - 1];
  const other = before && !drawn && clipOf(project, before)?.seen;
  if (other?.ends && scene.plan && before.plan?.place === scene.plan.place && farApart(other, seen)) found.push({ what: 'colourJump', scene: i + 1 });
  return [...checks, ...found.map(inWords)];
}
// What only somebody's eyes can judge, as short things to compare with the clip. It comes from the plan of the scene.
function lookClosely(project, scene, i) {
  const { plan } = scene;
  if (!plan) return [];
  const before = project.scenes[i - 1]?.plan;
  return [
    plan.who.length ? `There is exactly one ${list(plan.who.map((n, k) => (k ? `one ${n}` : n)))}, and nobody else.` : 'Nobody is in it.',
    ...plan.things.slice(0, 2).map((t) => `${sentence(t.what).replace(/\.$/, '')}: ${t.where}.`),
    plan.end && `At the end: ${plan.end.replace(/[.]*$/, '.')}`,
    before && before.place === plan.place && before.end && `It goes on from: ${before.end.replace(/[.]*$/, '.')}`,
    ...risksOf(plan.action).slice(0, 1).map((why) => `Look twice, because ${why}.`),
  ].filter(Boolean);
}
// The pictures that a scene should look like: its star or its hero, its other characters and its place.
function likeWhat(project, scene, url) {
  if (isStage(project.options)) return [];
  const text = ` ${scene.visual.toLowerCase()} `;
  const star = currentStar(project);
  const own = project.options.kind === 'nostalgia' ? usedIn(project, scene) : isScenes(project.options) ? castOf(project, scene) : [];
  return [
    ...(star ? [{ name: 'Your star', kind: 'character', url: url(star.file) }] : []),
    ...own.filter((u) => u.pictures?.length && u.type !== 'style').map((u) => ({ name: u.name, kind: u.type, url: url(u.pictures[0]) })),
    ...(project.assets ?? []).filter((a) => ['character', 'place'].includes(a.kind) && text.includes(a.name.toLowerCase()) && (a.made?.file || (a.file && !a.person)))
      .map((a) => ({ id: a.id, name: a.name, kind: a.kind, url: url(a.made?.file ?? a.file), ...(a.written && { written: true }) })),
  ].slice(0, 4);
}

// Everything the page shows in the review.
export function describeReview(project) {
  const url = (file) => (file ? `/files/${project.id}/media/${file}` : null);
  const film = (project.exports ?? []).find((x) => x.film);
  const made = film && madeOf(project, film.file);
  const begins = film?.starts ?? film?.begins ?? [];
  const nothingChanged = film && !made && film.key === filmKey(project);
  // Where a scene is in the finished video, as long as it is still the same one there.
  const inFilm = (scene, files) => {
    const n = begins.findIndex((b) => b.id === scene.id);
    const then = made?.scenes.find((s) => s.scene.id === scene.id);
    const parts = ({ narration, say: how, edit }) => JSON.stringify([narration, how, edit]);
    if (n < 0 || !(nothingChanged || (then && sameFiles(then, files) && parts(then.scene) === parts(scene)))) return null;
    return { url: film.url, from: begins[n].at, to: begins[n + 1]?.at ?? film.durationSec };
  };
  const scenes = project.scenes.map((scene, i) => {
    const { state, changed, made: isMade, files } = stateOf(project, scene);
    const { mistakes, choices, note, before, steps } = project.review?.[scene.id] ?? {};
    const clip = clipOf(project, scene);
    return {
      id: scene.id, state, made: isMade, ...(changed && { changed }), picture: url(files.picture), clip: url(files.clip), moments: url(clip?.seen?.moments), seconds: clip?.seen?.seconds ?? null,
      voice: isFilm(project.options) ? null : url(currentSpeech(project, scene)?.file), film: inFilm(scene, files), can: canBeWrong(project, scene),
      ...(['wrong', 'again'].includes(state) && { mistakes, choices, note }), ...(steps && { working: true }),
      before: state === 'again' && before ? { picture: url(before.picture), clip: url(before.clip), voice: url(before.speech?.file), words: before.scene.narration } : null,
      measured: measured(project, scene, i), close: lookClosely(project, scene, i), like: likeWhat(project, scene, url),
    };
  });
  const count = (state) => scenes.filter((s) => s.made && s.state === state).length;
  return {
    scenes, counts: { all: scenes.length, made: scenes.filter((s) => s.made).length, kept: count('kept'), wrong: toFix(project).length, again: count('again'), open: count('open') },
    ...(isStage(project.options) ? {} : { note: true }), films: describeFilms(project), approved: project.approved ?? null,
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
    scenes: review.scenes.map((s) => ({ made: s.made, state: s.state === 'again' ? 'open' : s.state, measured: s.measured })),
    film: found ? { found } : null,
    changed: project.scenes.map((s, i) => (s.mine ? i : -1)).filter((i) => i >= 0),
  });
}
