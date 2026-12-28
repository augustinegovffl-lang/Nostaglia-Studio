// Films a gaming nostalgia video in one take, five seconds at a time. Everything comes out of one approved picture: the first clip starts
// from it, and every other clip from the last picture of the clip before. So there is only ever one place, one vehicle and one hero, and
// nothing has to be matched from scene to scene. The viewer's hand with the can is never filmed. It is laid over the finished clip, see
// hand.js, until the hero takes the can. Every clip is watched before it is shown, and filmed again when something is wrong with it.
//
// project.oneTake = {
//   parts: { [id]: { say, now, versions: [{ file, raw, after, … }] } }   say: somebody's own words for it. now: the version in use
//   look: { file, needed, failed, of, start }                            the hero in the right clothes, see dress
//   film: { file, of, seconds, starts }                                  the parts so far, joined
//   goOn                                                                 film the parts after it by itself
// }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canEndOnPicture, CLIP_SIZES } from './comfy.js';
import { asBefore, canWatch, inWords, judgeClip, peopleIn, watchClip } from './clip-check.js';
import { FILM, joinFilm, lastFrame, quiet } from './film.js';
import { finishClip, lightOff, soundOff, turnAround } from './hand.js';
import { heroOf } from './library.js';
import { currentPicture, mediaDir } from './media.js';
import { ownScenes } from './nostalgia.js';
import { castOf, dressPrompt, handoverPrompt, looksOf, storyOf, wordsFor } from './one-take-story.js';
import { canAlone, prepareRefs, wholeOf } from './parts.js';
import { keepHead, keepPlace, pastEdge, sizeOf } from './pixels.js';
import { smoothClip } from './smooth.js';
import { projectDir } from './storage.js';
import { fingerprint } from './storyboard.js';
import { seedFor, tidyHand } from './take.js';
import { TRIES } from './tries.js'; // how often a part is filmed until nothing is wrong with it
import { FFMPEG, run } from './video.js';

const at = (project, file) => path.join(mediaDir(project.id), file);
const has = (project, file) => !!file && fs.existsSync(at(project, file));
const fail = (status, message) => Object.assign(new Error(message), { status });
const SECONDS = 5;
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
// The picture of the hero in the right clothes, as long as the film begins with the same picture.
const lookOf = (project) => { const look = project.oneTake?.look; return look && look.start === startOf(project)?.file && (!look.file || has(project, look.file)) ? look : null; };
// Whether the clothes are only seen once this part is filmed.
const hides = (part) => part.i === 0 && part.sits;
// Whether the clothes are still to be compared, which can mean that the part is filmed twice.
export const toDress = (project, id) => canWatch() && !lookOf(project) && partsOf(project).some((p) => p.id === id && hides(p));

// Whether it can be filmed at all, and what is meant by the id: a part, 'join' for only putting the finished ones together, or 'smooth'
// for clips from before the app could make their movement smooth.
export function checkTake(project, id) {
  const parts = partsOf(project);
  if (!parts.length) throw fail(400, 'Make the first picture of this video first.');
  if (['join', 'finish', 'smooth'].includes(id)) {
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
    rough: parts.some((p) => p.version && p.version.smooth === undefined),
    film: film && fingerprint(film.of) === fingerprint(now) && has(project, film.file) ? { url: url(project, film.file), seconds: film.seconds, starts: film.starts } : null,
    // The finished video of exactly these versions, if there is one.
    finished: (now.length > 0 && (project.exports ?? []).find((x) => x.take && x.key === takeKey(project, parts))?.file) || null,
    parts: parts.map((p) => ({
      id: p.id, title: p.title, text: p.say ?? p.text, usual: p.text, own: p.say !== null, clip: p.version ? url(project, p.version.file) : null, file: p.version?.file ?? null,
      // Whether the words were changed after it was filmed.
      old: !!p.version && (p.version.made?.words ?? null) !== p.say,
      note: p.version ? noteOn(p.version, name ?? 'Your hero') : null,
      // Filmed before the app looked after the clothes.
      undressed: !!p.version && hides(p) && !lookOf(project) && !!heroOf(project)?.pictures.length,
      // Whether the clothes in it could not be compared with anything.
      unchecked: !!p.version && hides(p) && !!lookOf(project)?.failed,
      versions: p.fits.map((v) => v.file),
    })),
  };
}
const noteOn = ({ problems, smooth }, name) => {
  const wrong = [...problems.slice(0, 2).map((p) => inWords(p, name)), ...(smooth?.repeated > 3 && !smooth.drawn ? ['the movement stutters, because it could not be made smooth on this computer'] : [])];
  return wrong.length ? `${capital([...new Set(wrong)].join(', and '))}.` : null;
};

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
// instead: the file of the version whose place it takes.
export function addTake(project, id, version, instead = version.file) {
  project.oneTake ??= { parts: {} };
  const saved = (project.oneTake.parts[id] ??= { versions: [] });
  const at = saved.versions.findIndex((v) => v.file === instead);
  if (at >= 0) saved.versions[at] = version;
  else saved.versions.push(version);
  if (at < 0 || saved.now === instead) saved.now = version.file;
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

const GIVE = { width: 1008, height: 1792 };
// The last picture of a finished part, to paint on.
async function endOf(project, { raw, tone }) {
  const frame = `frame-${fingerprint(raw)}.png`;
  if (!has(project, frame)) await lastFrame(at(project, raw), at(project, frame), { ...GIVE, tone });
  return frame;
}

// The hero with the can in both arms, painted into the last picture of the part before. The clip of the handover ends on it. When none
// comes out right, the words alone have to do, so that is no reason to stop.
const CAN_ALONE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'can.png');
async function handover({ project, before, hero, paint, tell, tries }) {
  const frame = await endOf(project, before);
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
    await keepPlace(at(project, raw), at(project, frame), at(project, file), { also: hero, size: GIVE });
    // The can hides the chest, so of the clothes only the legs are compared. Without anything new in his arms there is no can.
    const seen = await compare(project, frame, file, hero, { dressed: at(project, frame), chest: false, last: at(project, file) });
    if (!seen) return file;
    if (!looksRight(seen) || seen.frames[1].there === undefined) continue;
    if (sameFace(seen) || await putBack(project, file, frame, seen)) return file;
  }
  return null;
}

// Somebody who sits in a car hardly shows any clothes, so the video model makes them up as soon as the hero gets out. That is why the last
// picture of the first clip is painted once more, with the hero dressed as in the person's own picture. Where that changes the clothes, the
// part is filmed again and ends on this picture, and the rest of the film grows out of it.
// Returns { file, needed, failed, of, start }: a picture with the right clothes, or null when there is none, whether those of the clip were
// others, whether no painting came out right, the clip it was painted on, and the first picture of the film.
async function dress({ project, version, hero, paint, tell, seed }) {
  const about = { of: version.raw, start: startOf(project).file };
  const whole = canWatch() && has(project, version.raw) ? await wholeOf(project) : null;
  if (!whole) return { file: null, needed: false, ...about };
  const frame = await endOf(project, version);
  const who = castOf(project).name ?? 'your hero';
  // The model may copy more than the clothes, such as the flat look of a drawing, or that it is seen from the side. Then the words alone
  // say what the hero wears, if they do.
  const words = dressPrompt(project, { alone: true });
  for (let n = 0; n < TRIES; n += 1) {
    const raw = `dressed-raw-${Date.now()}.png`;
    const how = n === 1 && words ? { prompt: words, from: [frame] } : { prompt: dressPrompt(project), from: [frame, whole] };
    try {
      await paint(n ? `Painting ${who} once more, because the last picture was not right` : `Painting ${who} in the right clothes`, { ...how, seed: seed + n, ...GIVE }, raw);
    } catch (err) {
      // The film can go on without this picture, for example when the Mac is short of memory. Only somebody who presses Stop ends it here.
      tell('Going on without a picture of the clothes');
      console.error(err);
      break;
    }
    tell('Looking at the clothes');
    const file = raw.replace('-raw', '');
    // Only the hero is new. In the first picture of the film nobody stands there, so it shows where the hero is.
    await keepPlace(at(project, raw), at(project, frame), at(project, file), { also: hero, size: GIVE });
    const seen = await compare(project, frame, file, hero, { dressed: at(project, file), chest: true });
    if (!seen) break;
    if (!looksRight(seen)) continue;
    // Both show the same moment, so even a small difference counts.
    const needed = peopleIn(seen.frames[0])[0]?.wears > 0.7;
    // Only the clothes were wrong, but the model paints the face again as well, so the film's own one comes back.
    if (needed && !await putBack(project, file, frame, seen) && !sameFace(seen)) continue;
    return { file: needed ? file : frame, needed, ...about };
  }
  return { file: null, needed: false, failed: true, ...about };
}

// A painted picture next to the one that it was painted on, or null when nothing can look at them here.
const compare = (project, frame, file, hero, more) => watchClip({ pictures: [frame, file].map((f) => at(project, f)), hero, covered: true, ...more });
// Whether the painted hero has the film's face, and the head from the film on the painted body, if it fits.
const sameFace = ({ frames }) => { const [a, b] = frames.map((f) => peopleIn(f)[0]?.other ?? 0); return b < asBefore(a); };
const putBack = (project, file, frame, { frames }) => keepHead(at(project, file), at(project, frame), at(project, file), peopleIn(frames[0])[0], GIVE);
// Somebody in the same spot and the same place, in the clothes that the hero should wear, and nobody else.
function looksRight(seen) {
  const [before, now] = seen.frames.map((f) => peopleIn(f));
  if (now.length > Math.max(1, before.length) || (seen.frames[1].place ?? 1) < 0.8) return false;
  if (!before.length || !now.length) return !seen.hero;
  const [a, b] = [before[0], now[0]];
  const moved = Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2);
  return moved < 0.12 && b.h / a.h > 0.7 && b.h / a.h < 1.4 && (b.wears ?? 0) < 1;
}

// ---------- Filming a part ----------
// Films one part until nothing is wrong with it, or the tries are used up. Then the best one is taken. Returns whether it is clean.
//   film(says, { prompt, seed, seconds, image, last }, name)   makes a clip with the video model. image and last give the picture for a quality
//   paint                                                      makes a picture, see painter in runs.js
//   tell(words)                                                says in the page what is going on
//   keep(version)                                              saves a finished version right away, so that stopping never loses one
//   choose(file)                                               which of them is used
//   dressed(look)                                              saves the picture of the hero in the right clothes
export async function filmPart({ project, id, film, paint, tell, keep, choose, dressed }) {
  const start = startOf(project);
  const parts = partsOf(project);
  const part = parts.find((p) => p.id === id);
  const before = parts[part.i - 1]?.version ?? null;
  const { after } = part;
  const name = castOf(project).name ?? 'your hero';
  const hero = at(project, await forModel(project, start.file, 'sharp'));
  const tries = part.fits.length;
  const give = part.brings ? await handover({ project, before, hero, paint, tell, tries }) : null;
  // Just before the hero got the can, to see that it stays.
  const without = part.holds && !part.brings ? await endOf(project, parts[parts.findIndex((p) => p.brings) - 1].version) : null;
  let look = lookOf(project);
  let looked = false;
  let doubted = false;
  const wear = async (version) => {
    looked = true;
    const found = await dress({ project, version, hero, paint, tell, seed: seedFor(project, project.scenes[0], tries) });
    if (found.file || !look?.file) dressed(look = found);
  };
  // A clip that is there already shows what the clothes need. One that ended on the painted picture before gets a new picture.
  const now = part.version;
  if (hides(part) && now && !now.problems.length && !look?.file) await wear(now);
  else if (hides(part) && look?.needed && now?.last === look.file) await wear({ raw: look.of, tone: part.fits.find((v) => v.raw === look.of)?.tone });
  // Somebody may have let other clothes pass than those of the character. Named now, they would change in the middle of the film.
  const looks = looksOf(project);
  const named = parts.slice(0, part.i).every(({ version: v }) => !v.problems.some((p) => p.what === 'clothes') && (!looks || v.made?.prompt?.includes(looks)));
  const words = (back) => wordsFor(project, id, { brings: !!start.hand, say: part.say, face: before?.face, named, back });
  // It is hard for the video model to let something come out of nowhere, but it can take away what it sees from the start. So every other
  // try films the handover backwards: the hero puts the can away, and then the clip is turned around.
  const turns = !!give && part.turns && !part.say && await canEndOnPicture();

  const made = [];
  for (let n = 0; n < TRIES; n += 1) {
    const title = part.i ? `part ${part.i + 1} of ${parts.length}, "${part.title}"` : 'the first 5 seconds';
    const wrong = made.at(-1)?.problems[0];
    // Without wrong clothes so far, the clip may end as it likes.
    const last = give ?? (hides(part) && (look?.needed || (doubted && made.at(-1).problems.some((p) => p.what === 'clothes'))) ? look.file : null);
    const back = turns && (tries + n) % 2 === 1;
    const file = `take-${id}-${Date.now()}.mp4`;
    const raw = `raw-${file}`;
    const [begins, ends] = [(quality) => forModel(project, after, quality, before?.tone), last && ((quality) => forModel(project, last, quality))];
    const how = back ? ', this time backwards' : '';
    const recipe = await film(wrong ? `Filming ${title} again${how}, because ${inWords(wrong, name)}. Try ${n + 1} of ${TRIES}` : `Filming ${title}${how}`,
      { prompt: words(back), seed: seedFor(project, project.scenes[0], tries + n), seconds: SECONDS, ...(back ? { image: ends, last: begins } : { image: begins, last: ends }) }, raw);
    if (back) await turnAround(at(project, raw));
    tell('Watching the clip for strangers, jumps and wrong clothes');
    const seen = await watchClip({ clip: at(project, raw), hero, last: give && at(project, give), without: without && at(project, without), covered: part.holds, dressed: look?.file ? at(project, look.file) : null });
    const { problems, face, meets } = seen ? judgeClip(seen, { ...part, sits: hides(part), goesOn: part.i > 0 }) : { problems: [], face: null, meets: null };
    // Without a picture that it ends on, nothing here can tell whether the hero really gets the can, so somebody has to look at it.
    const unsure = part.brings && !give ? [{ what: 'unsure', weight: 10 }] : [];
    const begin = at(project, await begins(qualityOf(recipe)));
    const tone = await lightOff(begin, at(project, raw));
    const gives = part.brings ? meets ?? 1.6 : null;
    const smooth = await finish({ project, parts, part, raw, file, gives, tone, begin: back ? begin : null, tell });
    const version = { file, raw, after, seconds: recipe.num_frames / recipe.frame_rate, tone, gives, smooth, problems: [...problems, ...unsure], face, ...(last && { last }), made: { ...recipe, words: part.say } };
    keep(version);
    made.push(version);
    // The clothes of an earlier clip were taken as right, and this one has others, so one of the two is wrong. A new painting tells which.
    if (hides(part) && look && !look.needed && !doubted && problems.length === 1 && problems[0].what === 'clothes') {
      const before = look.file;
      doubted = true;
      await wear(version);
      if (look.file !== before && !look.needed) {
        version.problems = [];
        keep(version);
      }
    }
    if (version.problems.some((p) => p.what !== 'unsure')) continue;
    if (!hides(part)) return !unsure.length;
    // Now that the hero stands there, the clothes can be compared for the first time.
    if (!look?.file && !looked) {
      await wear(version);
      if (look.needed) {
        version.problems = [{ what: 'clothes', weight: 35 }];
        keep(version);
        continue;
      }
    }
    return !look.failed;
  }
  const weight = (v) => v.problems.reduce((sum, p) => sum + p.weight, 0);
  choose(made.reduce((best, v) => (weight(v) < weight(best) ? v : best)).file);
  return false;
}
const qualityOf = (recipe) => Object.keys(CLIP_SIZES).find((q) => CLIP_SIZES[q].width === recipe.width);

// The clip as it is shown: with smooth movement, in the light of the picture that it starts on, as loud as the others, and with the
// viewer's hand on top.
async function finish({ project, parts, part, raw, file, gives, tone, begin = null, tell }) {
  const start = startOf(project);
  const earlier = parts.slice(0, part.i);
  const hand = start.hand && !earlier.some((p) => p.brings) ? { ...start.hand, file: at(project, await edgeOf(project, start.hand.file)) } : null;
  // Where the sway of the hand goes on.
  const from = earlier.reduce((sum, p) => sum + p.version.seconds - 1 / FILM.fps, 0);
  const even = at(project, `even-${raw}.mkv`);
  try {
    tell('Making the movement smooth');
    const smooth = await smoothClip(at(project, raw), even);
    tell(hand ? 'Laying in your hand with the can' : 'Finishing the clip');
    const drawn = smooth?.drawn > 0;
    await finishClip(drawn ? even : at(project, raw), at(project, file), { hand, on: hand && await sizeOf(at(project, start.picture)), from, gives, tone, begin, sound: drawn ? at(project, raw) : null, louder: await soundOff(at(project, raw)) });
    return smooth;
  } finally {
    fs.rmSync(even, { force: true });
  }
}
// Clips from before the app could do that get their smooth movement too. Nothing is filmed for it.
//   instead(id, file, version)   puts a version in the place of the one with that file
export async function smoothOlder({ project, tell, instead }) {
  const parts = partsOf(project);
  for (const part of parts.filter((p) => p.version && p.version.smooth === undefined)) {
    const { version } = part;
    const file = `take-${part.id}-${Date.now()}.mp4`;
    let smooth = null;
    if (has(project, version.raw)) {
      const hero = at(project, await forModel(project, startOf(project).file, 'sharp'));
      const seen = part.brings && await watchClip({ clip: at(project, version.raw), hero, last: version.last && at(project, version.last), covered: true });
      smooth = await finish({ project, parts, part, raw: version.raw, file, gives: part.brings ? (seen && judgeClip(seen, part).meets) ?? 1.6 : null, tone: version.tone, tell });
    }
    if (!smooth?.drawn) fs.rmSync(at(project, file), { force: true });
    instead(part.id, version.file, { ...version, smooth, ...(smooth?.drawn && { file }) });
  }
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
