// Films a gaming nostalgia video in one take, five seconds at a time. Everything comes out of one approved picture: the first clip starts
// from it, and every other clip from the last picture of the clip before. So there is only ever one place, one vehicle and one hero, and
// nothing has to be matched from scene to scene. The viewer's hand with the can is never filmed. It is laid over the finished clip, see
// hand.js, until the hero takes the can. Every clip is watched before it is shown, and filmed again when something is wrong with it.
//
// project.oneTake = {
//   way                                                                  'near' or 'comes', see WAYS in one-take-story.js
//   parts: { [id]: { say, now, versions: [{ file, raw, after, … }] } }   say: somebody's own words for it. now: the version in use
//   aims: { [id]: { now, versions: [{ id, from, file, base, made }] } }  the painted picture that a part ends on, see key-pictures.js
//   look: { file, needed, failed, of, start }                            the hero in the right clothes, see dress. Only in the way "comes"
//   film, walk: { file, of, seconds, starts }                            the parts so far, joined: those of "comes" and those of "near"
//   goOn                                                                 film the parts after it by itself
// }
import fs from 'node:fs';
import path from 'node:path';
import { canEndOnPicture, CLIP_SIZES } from './comfy.js';
import { canWatch, inWords, judgeClip, peopleIn, watchClip } from './clip-check.js';
import { FILM, joinFilm, lastFrame, quiet } from './film.js';
import { finishClip, lightOff, turnAround } from './hand.js';
import { heroOf } from './library.js';
import { canPicture, compare, looksRight, paintAim, PICTURE, putBack, sameFace } from './key-pictures.js';
import { currentPicture, mediaDir } from './media.js';
import { ownScenes } from './nostalgia.js';
import { castOf, dressPrompt, handoverPrompt, looksOf, storyOf, WAYS, wordsFor } from './one-take-story.js';
import { wholeOf } from './parts.js';
import { keepPlace, pastEdge, sizeOf } from './pixels.js';
import { smoothClip } from './smooth.js';
import { projectDir } from './storage.js';
import { fingerprint } from './storyboard.js';
import { seedFor, tidyHand } from './take.js';
import { takeSound, walkOf } from './take-sound.js';
import { TRIES } from './tries.js'; // how often a part is filmed until nothing is wrong with it
import { FFMPEG, run } from './video.js';

const at = (project, file) => path.join(mediaDir(project.id), file);
const has = (project, file) => !!file && fs.existsSync(at(project, file));
const fail = (status, message) => Object.assign(new Error(message), { status });
const SECONDS = 5;
// How a filmed clip is finished: smooth, and with recorded sounds. A clip from before that is finished once more, see finishOlder.
const FINISHED = 2;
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

// How it is told: the viewer walks up to the hero, unless somebody wants it the other way.
export const wayOf = (project) => (WAYS.includes(project.oneTake?.way) ? project.oneTake.way : WAYS[0]);

// Every part with the version in use. A version belongs to what it goes on from. So when a part is filmed again, those after it are
// missing until they are filmed again too, and going back to the older one brings them back. The same is true for the painted pictures.
export function partsOf(project, way = wayOf(project)) {
  const start = startOf(project);
  if (!start) return [];
  let after = start.file;
  let from = start.file;
  let i = 0;
  return storyOf(project, { brings: !!start.hand, way }).map((usual) => {
    const saved = project.oneTake?.parts?.[usual.id];
    // Nobody can know which look on the face goes with somebody's own words, so none is painted for them.
    const part = { ...usual, ends: saved?.say && usual.ends === 'look' ? null : usual.ends };
    const fits = after ? (saved?.versions ?? []).filter((v) => v.after === after) : [];
    const version = fits.find((v) => v.file === saved.now) ?? fits.at(-1) ?? null;
    const shown = { ...part, i, say: saved?.say ?? null, after, fits, version, aim: part.ends ? aimOf(project, part, part.ends === 'first' ? start.file : from) : null };
    after = version?.raw ?? null;
    if (part.ends) from = shown.aim.version ? shown.aim.version.file ?? shown.aim.version.base : null;
    i += 1;
    return shown;
  });
}
// The painted picture that a part ends on. from: the picture that it is painted on, or null when that is still missing.
function aimOf(project, { id }, from) {
  const saved = project.oneTake?.aims?.[id];
  const fits = from ? (saved?.versions ?? []).filter((v) => v.from === from && has(project, v.file ?? v.base)) : [];
  return { from, fits, version: fits.find((v) => v.id === saved.now) ?? fits.at(-1) ?? null };
}
// The parts whose picture is still to be painted before they can be filmed.
export const unpainted = (project, parts = partsOf(project)) => parts.filter((p) => p.ends && !p.version && !p.aim.version);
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
  const aim = parts.find((p) => p.ends && `aim-${p.id}` === id);
  if (id === 'aims' || aim) {
    if (aim && !aim.aim.from) throw fail(400, 'The picture before this one has to be painted first.');
    return;
  }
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
// The film of the parts so far, for each of the two ways.
const FILMS = { near: 'walk', comes: 'film' };
const pictureIn = (aim) => aim && (aim.file ?? aim.base);
// For the page.
export function describeTake(project) {
  const start = startOf(project);
  if (!start) return null;
  const parts = partsOf(project);
  const { name } = castOf(project);
  const { goOn = false } = project.oneTake ?? {};
  const way = wayOf(project);
  const film = project.oneTake?.[FILMS[way]];
  const now = joined(parts);
  const [other] = WAYS.filter((w) => w !== way && partsOf(project, w).some((p) => p.version));
  return {
    way,
    // What was filmed in the other way is still there.
    other: other ? { way: other, parts: joined(partsOf(project, other)).length } : null,
    // The pictures that are still to be painted before the rest can be filmed in one go.
    unpainted: unpainted(project, parts).length,
    picture: url(project, start.picture),
    hand: !!start.hand,
    name,
    goOn,
    next: parts.find((p) => !p.version)?.id ?? null,
    rough: parts.some((p) => p.version && p.version.finished !== FINISHED),
    film: film && fingerprint(film.of) === fingerprint(now) && has(project, film.file) ? { url: url(project, film.file), seconds: film.seconds, starts: film.starts } : null,
    // The finished video of exactly these versions, if there is one.
    finished: (now.length > 0 && (project.exports ?? []).find((x) => x.take && x.key === takeKey(project, parts))?.file) || null,
    parts: parts.map((p) => ({
      id: p.id, title: p.title, text: p.say ?? p.text, usual: p.text, own: p.say !== null, clip: p.version ? url(project, p.version.file) : null, file: p.version?.file ?? null,
      // Whether the words were changed after it was filmed.
      old: !!p.version && (p.version.made?.words ?? null) !== p.say,
      // The picture that it ends on, and whether that was changed after it was filmed.
      aim: p.aim?.version ? { url: url(project, pictureIn(p.aim.version)), id: p.aim.version.id, versions: p.aim.fits.map((v) => v.id), plain: !p.aim.version.made, missed: !p.aim.version.file, newer: !!p.version && p.version.aim !== p.aim.version.id } : null,
      paints: !!p.ends && !!p.aim.from,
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

// Somebody's own words for a part, another version of it or of the picture that it ends on, whether it goes on by itself, or the other way.
export function changeTake(project, { id, say, file, aim, goOn, way }) {
  project.oneTake ??= { parts: {} };
  if (goOn !== undefined) project.oneTake.goOn = goOn === true;
  if (way !== undefined) {
    if (!WAYS.includes(way)) throw fail(400, 'There is no such way to tell it.');
    project.oneTake.way = way;
  }
  if (id === undefined) return;
  const part = partsOf(project).find((p) => p.id === id);
  if (!part) throw fail(404, 'That part no longer exists.');
  const saved = (project.oneTake.parts[id] ??= { versions: [] });
  if (aim !== undefined) {
    if (!part.aim?.fits.some((v) => v.id === aim)) throw fail(404, 'That picture no longer exists.');
    project.oneTake.aims[id].now = aim;
  }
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

// A newly painted picture that a part ends on.
export function addAim(project, id, aim) {
  project.oneTake ??= { parts: {} };
  const saved = ((project.oneTake.aims ??= {})[id] ??= { versions: [] });
  saved.versions.push(aim);
  saved.now = aim.id;
  while (saved.versions.length > KEEP) for (const f of [saved.versions.shift().file]) if (f) fs.rmSync(at(project, f), { force: true });
}

// ---------- The pictures that a clip starts and ends on ----------
// Paints the pictures that the parts end on, one after the other, as far as they are missing.
//   look        gives the project as it is now
//   until       the part up to which they are needed
//   again       whether that one is painted once more
//   paint       makes a picture, see painter in runs.js
//   aimed(id, aim)   saves one
export async function paintAims({ look, until, again = false, paint, tell, aimed }) {
  const all = partsOf(look());
  const last = all.findIndex((p) => p.id === until);
  // The goodbye is painted on the first picture of the film, so it needs none of the others.
  for (const { id } of all[last].ends === 'first' ? [all[last]] : all.slice(0, last + 1)) {
    const project = look();
    const part = partsOf(project).find((p) => p.id === id);
    if (!part.ends || (part.aim.version && !(again && id === until))) continue;
    const start = startOf(project);
    const seed = seedFor(project, project.scenes[0], part.i * 100 + part.aim.fits.length * TRIES);
    const made = await paintAim({ project, part, from: part.aim.from, brings: !!start.hand, paint, tell, seed });
    aimed(id, { id: `${Date.now()}`, from: part.aim.from, ...made });
  }
}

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

// The last picture of a finished part, to paint on.
async function endOf(project, { raw, tone }) {
  const frame = `frame-${fingerprint(raw)}.png`;
  if (!has(project, frame)) await lastFrame(at(project, raw), at(project, frame), { ...PICTURE, tone });
  return frame;
}

// The hero with the can in both arms, painted into the last picture of the part before. The clip of the handover ends on it. When none
// comes out right, the words alone have to do, so that is no reason to stop.
async function handover({ project, before, hero, paint, tell, tries }) {
  const frame = await endOf(project, before);
  const can = await canPicture(project);
  const who = castOf(project).name ?? 'your hero';
  for (let n = 0; n < TRIES; n += 1) {
    const raw = `give-raw-${Date.now()}.png`;
    await paint(n ? `Painting ${who} with the can once more, because the last picture was not right` : `Painting how ${who} holds the can`, { prompt: handoverPrompt(project), from: [frame, can], seed: seedFor(project, project.scenes[0], tries + n), ...PICTURE }, raw);
    tell('Looking at the picture');
    const file = raw.replace('-raw', '');
    await keepPlace(at(project, raw), at(project, frame), at(project, file), { also: hero, size: PICTURE });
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
      await paint(n ? `Painting ${who} once more, because the last picture was not right` : `Painting ${who} in the right clothes`, { ...how, seed: seed + n, ...PICTURE }, raw);
    } catch (err) {
      // The film can go on without this picture, for example when the Mac is short of memory. Only somebody who presses Stop ends it here.
      tell('Going on without a picture of the clothes');
      console.error(err);
      break;
    }
    tell('Looking at the clothes');
    const file = raw.replace('-raw', '');
    // Only the hero is new. In the first picture of the film nobody stands there, so it shows where the hero is.
    await keepPlace(at(project, raw), at(project, frame), at(project, file), { also: hero, size: PICTURE });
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

// ---------- Filming a part ----------
const HINTS = ['unsure', 'scene'];
// Films one part until nothing is wrong with it, or the tries are used up. Then the best one is taken. Returns whether it is clean.
//   film(says, { prompt, seed, seconds, image, last }, name)   makes a clip with the video model. image and last give the picture for a quality
//   paint                                                      makes a picture, see painter in runs.js
//   tell(words)                                                says in the page what is going on
//   keep(version)                                              saves a finished version right away, so that stopping never loses one
//   choose(file)                                               which of them is used
//   dressed(look)                                              saves the picture of the hero in the right clothes
//   look, aimed                                                see paintAims
export async function filmPart({ look: current, id, film, paint, tell, keep, choose, dressed, aimed }) {
  await paintAims({ look: current, until: id, paint, tell, aimed });
  const project = current();
  const start = startOf(project);
  const parts = partsOf(project);
  const part = parts.find((p) => p.id === id);
  // The painted picture that the part ends on.
  const aim = part.aim?.version ?? null;
  const before = parts[part.i - 1]?.version ?? null;
  const { after } = part;
  const name = castOf(project).name ?? 'your hero';
  const near = part.way === 'near';
  // Once the viewer stands in front of the hero, the hero is compared with how he looks from there.
  const hero = at(project, await forModel(project, (near && part.i && parts[0].aim.version?.file) || start.file, 'sharp'));
  const tries = part.fits.length;
  const give = !part.brings ? null : near ? aim.file : await handover({ project, before, hero, paint, tell, tries });
  // Just before the hero got the can, to see that it stays. When the camera goes away with it, everything is somewhere else.
  const bare = part.holds && !part.brings && !part.walks ? parts[parts.findIndex((p) => p.brings) - 1] : null;
  const without = bare && await endOf(project, bare.version);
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
  const looks = looksOf(project, { seated: near && part.seated });
  const named = parts.slice(0, part.i).every(({ version: v }) => !v.problems.some((p) => p.what === 'clothes') && (!looks || v.made?.prompt?.includes(looks)));
  const words = (back) => wordsFor(project, id, { brings: !!start.hand, say: part.say, face: before?.face, named, back, free: near && !aim?.file });
  // It is hard for the video model to let something come out of nowhere, but it can take away what it sees from the start. So every other
  // try films the handover backwards: the hero puts the can away, and then the clip is turned around.
  const turns = !!give && part.turns && !part.say && await canEndOnPicture();

  const made = [];
  for (let n = 0; n < TRIES; n += 1) {
    const title = part.i ? `part ${part.i + 1} of ${parts.length}, "${part.title}"` : 'the first 5 seconds';
    const wrong = made.at(-1)?.problems[0];
    // Without wrong clothes so far, the clip may end as it likes.
    const last = give ?? aim?.file ?? (hides(part) && (look?.needed || (doubted && made.at(-1).problems.some((p) => p.what === 'clothes'))) ? look.file : null);
    const back = turns && (tries + n) % 2 === 1;
    const file = `take-${id}-${Date.now()}.mp4`;
    const raw = `raw-${file}`;
    const [begins, ends] = [(quality) => forModel(project, after, quality, before?.tone), last && ((quality) => forModel(project, last, quality))];
    const how = back ? ', this time backwards' : '';
    const recipe = await film(wrong ? `Filming ${title} again${how}, because ${inWords(wrong, name)}. Try ${n + 1} of ${TRIES}` : `Filming ${title}${how}`,
      { prompt: words(back), seed: seedFor(project, project.scenes[0], tries + n), seconds: SECONDS, ...(back ? { image: ends, last: begins } : { image: begins, last: ends }) }, raw);
    if (back) await turnAround(at(project, raw));
    tell('Watching the clip for strangers, jumps and wrong clothes');
    const seen = await watchClip({ clip: at(project, raw), hero, last: give && at(project, give), without: without && at(project, without), ends: aim?.file && at(project, aim.file), walks: part.walks, covered: part.holds, dressed: !near && look?.file ? at(project, look.file) : null });
    const { problems, face, meets } = seen ? judgeClip(seen, { ...part, sits: hides(part), goesOn: part.i > 0 }) : { problems: [], face: null, meets: null };
    // Without a picture that it ends on, nothing here can tell whether the hero really gets the can, so somebody has to look at it.
    const unsure = part.brings && !give ? [{ what: 'unsure', weight: 10 }] : [];
    const begin = at(project, await begins(qualityOf(recipe)));
    const tone = await lightOff(begin, at(project, raw));
    const gives = part.brings ? meets ?? 1.6 : null;
    const seconds = recipe.num_frames / recipe.frame_rate;
    const done = await finish({ project, parts, part, raw, file, seconds, gives, tone, begin: back ? begin : null, tell });
    const version = { file, raw, after, seconds, tone, gives, ...done, problems: [...problems, ...unsure], face, ...(last && { last }), ...(aim && { aim: aim.id }), made: { ...recipe, words: part.say } };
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
    // What nobody but a person can tell is no reason to film it again, but one to stop there.
    if (version.problems.some((p) => !HINTS.includes(p.what))) continue;
    if (!hides(part)) return !version.problems.length;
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

// The clip as it is shown: with smooth movement, in the light of the picture that it starts on, with recorded sounds instead of those of the
// video model, and with the viewer's hand on top. seconds: how long it is.
async function finish({ project, parts, part, raw, file, seconds, gives, tone, begin = null, tell }) {
  const start = startOf(project);
  const earlier = parts.slice(0, part.i);
  const carries = !!start.hand && !earlier.some((p) => p.brings);
  const hand = carries ? { ...start.hand, file: at(project, await edgeOf(project, start.hand.file)) } : null;
  // Where the sway of the hand and the wind go on.
  const from = earlier.reduce((sum, p) => sum + p.version.seconds - 1 / FILM.fps, 0);
  const [even, sound] = [`even-${raw}.mkv`, `sound-${raw}.wav`].map((f) => at(project, f));
  try {
    tell('Making the movement smooth');
    const found = await smoothClip(at(project, raw), even, { times: 2, walks: part.walks });
    const { closer = null, ...smooth } = found ?? {};
    const drawn = smooth.drawn > 0;
    const fps = drawn ? FILM.fps * 2 : FILM.fps;
    const walk = part.walks ? stepping(closer, seconds) : null;
    tell(hand ? 'Laying in your hand with the can, and the sound' : 'Laying in the sound');
    await takeSound([{ seconds, walk, carries, gives }], sound, from);
    await finishClip(drawn ? even : at(project, raw), at(project, file), { hand, on: hand && await sizeOf(at(project, start.picture)), from, gives, walk, tone, begin, sound, fps });
    return { smooth: found && smooth, fps, walk, carries, finished: FINISHED };
  } finally {
    for (const f of [even, sound]) fs.rmSync(f, { force: true });
  }
}
// When the viewer walks in a clip. Where nothing here can measure it, all the time. At the end the picture has to be back where it was
// filmed, because the next part goes on from there.
function stepping(closer, seconds) {
  const walk = closer ? walkOf(closer) : { from: 0.2, to: seconds, every: 0.68 };
  return walk && { ...walk, to: Math.min(walk.to, seconds - 0.3) };
}
// Clips that were finished before an update are finished once more. Nothing is filmed for it.
//   instead(id, file, version)   puts a version in the place of the one with that file
export async function finishOlder({ project, tell, instead }) {
  const parts = partsOf(project);
  for (const part of parts.filter((p) => p.version && p.version.finished !== FINISHED)) {
    const { version } = part;
    const file = `take-${part.id}-${Date.now()}.mp4`;
    // Without the clip as it was filmed, it stays the way it is.
    if (!has(project, version.raw)) { instead(part.id, version.file, { ...version, finished: FINISHED }); continue; }
    let { gives } = version;
    if (part.brings && gives === undefined) {
      const hero = at(project, await forModel(project, startOf(project).file, 'sharp'));
      const seen = await watchClip({ clip: at(project, version.raw), hero, last: version.last && at(project, version.last), covered: true });
      gives = (seen && judgeClip(seen, part).meets) ?? 1.6;
    }
    const done = await finish({ project, parts, part, raw: version.raw, file, seconds: version.seconds, gives: gives ?? null, tone: version.tone, tell });
    instead(part.id, version.file, { ...version, ...done, gives: gives ?? null, file });
  }
}
async function edgeOf(project, file) {
  const edge = `edge-${fingerprint(file)}.png`;
  if (!has(project, edge)) await pastEdge(at(project, await tidyHand(project, file)), at(project, edge));
  return edge;
}

// ---------- Putting the parts together ----------
// The parts so far as one film, with one sound from its beginning to its end. more: what else joinFilm needs.
export async function joinTake(project, more) {
  const parts = partsOf(project).filter((p) => p.version);
  const fps = Math.max(...parts.map(({ version }) => version.fps ?? FILM.fps));
  const shots = parts.map(({ version }, i) => {
    const own = version.fps ?? FILM.fps;
    const seconds = version.seconds - 1 / FILM.fps + 1 / own; // as many pictures as there are, each as long as it is seen
    return { clip: at(project, version.file), fps: own, ...(i > 0 && { after: at(project, parts[i - 1].version.file) }), seconds, frames: Math.round(seconds * fps), narration: '' };
  });
  const soundtrack = at(project, `sound-${Date.now()}.wav`);
  try {
    // From the second part on, the first picture is left out.
    await takeSound(parts.map(({ version: { walk, carries, gives } }, i) => { const skip = i ? 1 / shots[i].fps : 0; return { seconds: shots[i].seconds - skip, skip, walk, carries, gives }; }), soundtrack);
    return { ...await joinFilm({ shots, fps, soundtrack, captions: false, workDir: path.join(projectDir(project.id), 'join'), ...more }), parts: parts.length };
  } finally {
    fs.rmSync(soundtrack, { force: true });
  }
}
// What there is so far, to look at. Returns it for setFilm, or null while there is only one part.
export async function joinSoFar(project) {
  const parts = partsOf(project).filter((p) => p.version);
  if (parts.length < 2) return null;
  const file = `so-far-${Date.now()}.mp4`;
  const { seconds, starts } = await joinTake(project, { fades: false, quick: true, target: at(project, file) });
  return { file, of: joined(parts), seconds, starts };
}
export function setFilm(project, film) {
  const key = FILMS[wayOf(project)];
  const old = project.oneTake[key]?.file;
  if (old && old !== film?.file) fs.rmSync(at(project, old), { force: true });
  if (film) project.oneTake[key] = film;
  else delete project.oneTake[key];
}
