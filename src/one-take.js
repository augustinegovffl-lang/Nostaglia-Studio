// Films a gaming nostalgia video in one take, five seconds at a time. Everything comes out of one approved picture: the first clip starts
// from it, and every other clip from the last picture of the clip before. So there is only ever one place, one vehicle and one hero, and
// nothing has to be matched from scene to scene. The viewer's hand with the can is never filmed. It is laid over the finished clip, see
// hand.js, until the hero takes the can. Every clip is watched before it is shown, and filmed again when something is wrong with it.
//
// project.oneTake = {
//   parts: { [id]: { say, now, versions: [{ file, raw, after, … }] } }   say: somebody's own words for it. now: the version in use
//   film: { file, of, seconds, starts }                                  the parts so far, joined
//   goOn                                                                 film the parts after it by itself
// }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLIP_SIZES } from './comfy.js';
import { inWords, judgeClip, peopleIn, watchClip } from './clip-check.js';
import { FILM, joinFilm, lastFrame, quiet } from './film.js';
import { finishClip, lightOff } from './hand.js';
import { currentPicture, mediaDir } from './media.js';
import { ownScenes } from './nostalgia.js';
import { castOf, handoverPrompt, storyOf, wordsFor } from './one-take-story.js';
import { canAlone, prepareRefs } from './parts.js';
import { matchLight, pastEdge, sizeOf } from './pixels.js';
import { projectDir } from './storage.js';
import { fingerprint } from './storyboard.js';
import { seedFor, tidyHand } from './take.js';
import { FFMPEG, run } from './video.js';

const at = (project, file) => path.join(mediaDir(project.id), file);
const has = (project, file) => !!file && fs.existsSync(at(project, file));
const fail = (status, message) => Object.assign(new Error(message), { status });
const SECONDS = 5;
// How often a part is filmed until nothing is wrong with it.
export const TRIES = 3;
// Versions of one part that are kept.
const KEEP = 12;

// ---------- What there is ----------
// Whether a video is told like this: gaming nostalgia, unless somebody wrote every scene themselves or wants another story than ours.
export const inOneTake = (project) => project.options.kind === 'nostalgia' && project.scenes.length > 0 && project.options.guided !== false && !ownScenes(project.idea);

// The picture that the film begins with: { picture, file: the same without the viewer's hand, hand: how that is laid over it }.
export function startOf(project) {
  if (!inOneTake(project)) return null;
  const [scene] = project.scenes;
  const m = project.media?.[scene.id];
  const v = currentPicture(project, scene) ?? m?.pictures.find((p) => p.file === m.picture) ?? m?.pictures.at(-1);
  if (!v || v.person) return null; // somebody real is never shown doing something they never did
  const hand = v.made?.over && has(project, v.without) && has(project, v.made.over.file) ? v.made.over : null;
  return { picture: v.file, file: hand ? v.without : v.file, hand };
}

// Every part with the version in use. A version belongs to what it goes on from. So when a part is filmed again, those after it are
// missing until they are filmed again too, and going back to the older one brings them back.
export function partsOf(project) {
  const start = startOf(project);
  if (!start) return [];
  let after = start.file;
  let i = 0;
  return storyOf(project, { brings: !!start.hand }).map((part) => {
    const saved = project.oneTake?.parts?.[part.id];
    const fits = after ? (saved?.versions ?? []).filter((v) => v.after === after) : [];
    const version = fits.find((v) => v.file === saved.now) ?? fits.at(-1) ?? null;
    const shown = { ...part, i, say: saved?.say ?? null, after, fits, version };
    after = version?.raw ?? null;
    i += 1;
    return shown;
  });
}
export const nextPart = (project) => partsOf(project).find((p) => !p.version) ?? null;

// Whether it can be filmed at all, and what is meant by the id: a part, or 'join' for only putting the finished ones together.
export function checkTake(project, id) {
  const parts = partsOf(project);
  if (!parts.length) throw fail(400, 'Make the first picture of this video first.');
  if (['join', 'finish'].includes(id)) {
    if (!parts[0].version) throw fail(400, 'Film the first 5 seconds first.');
    return;
  }
  const part = parts.find((p) => p.id === id);
  if (!part) throw fail(404, 'That part no longer exists.');
  if (!part.after) throw fail(400, 'The part before this one has to be filmed first.');
}

const url = (project, file) => `/files/${project.id}/media/${file}`;
const capital = (t) => t[0].toUpperCase() + t.slice(1);
const joined = (parts) => parts.filter((p) => p.version).map((p) => p.version.file);
// What the finished film is made of. When something else is chosen, it is finished once more.
export const takeKey = (project, parts = partsOf(project)) => fingerprint(joined(parts), project.music?.file, project.music && project.options.musicLevel);
// For the page.
export function describeTake(project) {
  const start = startOf(project);
  if (!start) return null;
  const parts = partsOf(project);
  const { name } = castOf(project);
  const { film, goOn = false } = project.oneTake ?? {};
  const now = joined(parts);
  return {
    picture: url(project, start.picture),
    hand: !!start.hand,
    name,
    goOn,
    next: parts.find((p) => !p.version)?.id ?? null,
    film: film && fingerprint(film.of) === fingerprint(now) && has(project, film.file) ? { url: url(project, film.file), seconds: film.seconds, starts: film.starts } : null,
    // The finished video of exactly these versions, if there is one.
    finished: (now.length > 0 && (project.exports ?? []).find((x) => x.take && x.key === takeKey(project, parts))?.file) || null,
    parts: parts.map((p) => ({
      id: p.id, title: p.title, text: p.say ?? p.text, usual: p.text, own: p.say !== null, clip: p.version ? url(project, p.version.file) : null, file: p.version?.file ?? null,
      // Whether the words were changed after it was filmed.
      old: !!p.version && (p.version.made?.words ?? null) !== p.say,
      note: p.version ? noteOn(p.version, name ?? 'Your hero') : null,
      versions: p.fits.map((v) => v.file),
    })),
  };
}
const noteOn = ({ problems }, name) => (problems.length ? `${capital([...new Set(problems.slice(0, 2).map((p) => inWords(p, name)))].join(', and '))}.` : null);

// Somebody's own words for a part, another version of it, or whether it goes on by itself.
export function changeTake(project, { id, say, file, goOn }) {
  project.oneTake ??= { parts: {} };
  if (goOn !== undefined) project.oneTake.goOn = goOn === true;
  if (id === undefined) return;
  const part = partsOf(project).find((p) => p.id === id);
  if (!part) throw fail(404, 'That part no longer exists.');
  const saved = (project.oneTake.parts[id] ??= { versions: [] });
  if (say !== undefined) {
    const words = String(say ?? '').trim().slice(0, 400);
    if (words && words !== part.text) saved.say = words;
    else delete saved.say;
  }
  if (file !== undefined) {
    if (!part.fits.some((v) => v.file === file)) throw fail(404, 'That version no longer exists.');
    saved.now = file;
  }
}
export function addTake(project, id, version) {
  project.oneTake ??= { parts: {} };
  const saved = (project.oneTake.parts[id] ??= { versions: [] });
  saved.versions.push(version);
  saved.now = version.file;
  while (saved.versions.length > KEEP) {
    const [old] = saved.versions.splice(0, 1);
    for (const f of [old.file, old.raw]) fs.rmSync(at(project, f), { force: true });
  }
}

// ---------- The pictures that a clip starts and ends on ----------
// Twice as large as the clip, because the video model presses them together first.
// tone: what the light of that clip needed in the end. The next one starts with it too, so small changes never add up.
async function forModel(project, file, quality, tone = null) {
  const [width, height] = [CLIP_SIZES[quality].width * 2, CLIP_SIZES[quality].height * 2];
  const name = `begin-${fingerprint(file, quality)}.png`;
  if (has(project, name)) return name;
  if (file.endsWith('.mp4')) await lastFrame(at(project, file), at(project, name), { width, height, tone });
  else await run(FFMPEG(), [...quiet, '-i', at(project, file), '-vf', `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width}:${height},setsar=1`, '-frames:v', '1', at(project, name)]);
  return name;
}

// The hero with the can in both arms, painted into the last picture of the part before. The clip of the handover ends on it. When none
// comes out right, the words alone have to do, so that is no reason to stop.
const GIVE = { width: 1008, height: 1792 };
const CAN_ALONE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'can.png');
async function handover({ project, before, hero, paint, tell, tries }) {
  const after = before.raw;
  const frame = `frame-${fingerprint(after)}.png`;
  if (!has(project, frame)) await lastFrame(at(project, after), at(project, frame), { ...GIVE, tone: before.tone });
  const drawn = 'can-drawing.png';
  const own = await canAlone(project);
  if (!own && !has(project, drawn)) fs.copyFileSync(CAN_ALONE, at(project, drawn));
  const [can] = await prepareRefs(project, [own?.file ?? drawn], 1);
  const who = castOf(project).name ?? 'your hero';
  for (let n = 0; n < TRIES; n += 1) {
    const raw = `give-raw-${Date.now()}.png`;
    await paint(n ? `Painting ${who} with the can once more, because the last picture was not right` : `Painting how ${who} holds the can`, { prompt: handoverPrompt(project), from: [frame, can], seed: seedFor(project, project.scenes[0], tries + n), ...GIVE }, raw);
    tell('Looking at the picture');
    const file = raw.replace('-raw', '');
    await matchLight(at(project, raw), at(project, frame), at(project, file));
    if (await looksRight(project, frame, file, hero)) return file;
  }
  return null;
}
// The same character in the same spot and the same place, and nobody else.
async function looksRight(project, frame, file, hero) {
  const seen = await watchClip({ pictures: [frame, file].map((f) => at(project, f)), hero, covered: true, workDir: path.join(projectDir(project.id), 'watch') });
  if (!seen) return true; // nothing can look at it here
  const [before, now] = seen.frames.map((f) => peopleIn(f));
  if (now.length > Math.max(1, before.length) || (seen.frames[1].place ?? 1) < 0.8) return false;
  if (!before.length || !now.length) return !seen.hero;
  const [a, b] = [before[0], now[0]];
  const moved = Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2);
  return moved < 0.12 && b.h / a.h > 0.7 && b.h / a.h < 1.4 && (b.other ?? 0) < 1;
}

// ---------- Filming a part ----------
// Films one part until nothing is wrong with it, or the tries are used up. Then the best one is taken. Returns whether it is clean.
//   film(says, { prompt, seed, seconds, image, last }, name)   makes a clip with the video model. image and last give the picture for a quality
//   paint                                                      makes a picture, see painter in runs.js
//   tell(words)                                                says in the page what is going on
//   keep(version)                                              saves a finished version right away, so that stopping never loses one
//   choose(file)                                               which of them is used
export async function filmPart({ project, id, film, paint, tell, keep, choose }) {
  const start = startOf(project);
  const parts = partsOf(project);
  const part = parts.find((p) => p.id === id);
  const before = parts[part.i - 1]?.version ?? null;
  const { after } = part;
  const { name } = castOf(project);
  const hero = at(project, await forModel(project, start.file, 'sharp'));
  const tries = part.fits.length;
  const last = part.brings ? await handover({ project, before, hero, paint, tell, tries }) : null;
  const prompt = wordsFor(project, id, { brings: !!start.hand, say: part.say, face: before?.face?.h ?? null });
  // Where the sway of the hand goes on.
  const from = parts.slice(0, part.i).reduce((sum, p) => sum + p.version.seconds - 1 / FILM.fps, 0);
  const hand = start.hand && !parts.slice(0, part.i).some((p) => p.brings) ? { ...start.hand, file: at(project, await edgeOf(project, start.hand.file)) } : null;
  const on = hand && await sizeOf(at(project, start.picture));

  const made = [];
  for (let n = 0; n < TRIES; n += 1) {
    const title = part.i ? `part ${part.i + 1} of ${parts.length}, "${part.title}"` : 'the first 5 seconds';
    const wrong = made.at(-1)?.problems[0];
    const file = `take-${id}-${Date.now()}.mp4`;
    const raw = `raw-${file}`;
    const recipe = await film(wrong ? `Filming ${title} again, because ${inWords(wrong, name ?? 'your hero')}. Try ${n + 1} of ${TRIES}` : `Filming ${title}`,
      { prompt, seed: seedFor(project, project.scenes[0], tries + n), seconds: SECONDS, image: (quality) => forModel(project, after, quality, before?.tone), last: last && ((quality) => forModel(project, last, quality)) }, raw);
    tell('Watching the clip for strangers and jumps');
    const seen = await watchClip({ clip: at(project, raw), hero, last: last && at(project, last), covered: part.holds, workDir: path.join(projectDir(project.id), 'watch') });
    const { problems, face, meets } = seen ? judgeClip(seen, part) : { problems: [], face: null, meets: null };
    tell(hand ? 'Laying in your hand with the can' : 'Finishing the clip');
    const quality = Object.keys(CLIP_SIZES).find((q) => CLIP_SIZES[q].width === recipe.width);
    const tone = await lightOff(at(project, await forModel(project, after, quality, before?.tone)), at(project, raw));
    await finishClip(at(project, raw), at(project, file), { hand, on, from, gives: part.brings ? meets ?? 1.6 : null, tone });
    const version = { file, raw, after, seconds: recipe.num_frames / recipe.frame_rate, tone, problems, face, ...(last && { last }), made: { ...recipe, words: part.say } };
    keep(version);
    made.push(version);
    if (!problems.length) return true;
  }
  const weight = (v) => v.problems.reduce((sum, p) => sum + p.weight, 0);
  choose(made.reduce((best, v) => (weight(v) < weight(best) ? v : best)).file);
  return false;
}
async function edgeOf(project, file) {
  const edge = `edge-${fingerprint(file)}.png`;
  if (!has(project, edge)) await pastEdge(at(project, await tidyHand(project, file)), at(project, edge));
  return edge;
}

// ---------- Putting the parts together ----------
const shotsOf = (project, parts) => parts.map(({ version }, i) => ({ clip: at(project, version.file), ...(i > 0 && { after: at(project, parts[i - 1].version.file) }), seconds: version.seconds, frames: Math.round(version.seconds * FILM.fps), narration: '' }));
// What there is so far, to look at. Returns it for project.oneTake.film, or null while there is only one part.
export async function joinSoFar(project) {
  const parts = partsOf(project).filter((p) => p.version);
  if (parts.length < 2) return null;
  const file = `so-far-${Date.now()}.mp4`;
  const { seconds, starts } = await joinFilm({ shots: shotsOf(project, parts), fades: false, quick: true, captions: false, workDir: path.join(projectDir(project.id), 'join'), target: at(project, file) });
  return { file, of: joined(parts), seconds, starts };
}
export function setFilm(project, film) {
  const old = project.oneTake.film?.file;
  if (old && old !== film?.file) fs.rmSync(at(project, old), { force: true });
  if (film) project.oneTake.film = film;
  else delete project.oneTake.film;
}
export const finishedShots = (project) => shotsOf(project, partsOf(project).filter((p) => p.version));
