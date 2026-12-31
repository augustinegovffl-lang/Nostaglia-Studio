// Scenes that somebody puts together from their own files: a background, and characters, vehicles and objects in front of it, see
// public/composite. The page draws every picture of them, and nothing here thinks up anything: what comes out is what somebody brought and
// where they put it. No AI model has any part in it.
//
// Such a video has options.kind 'composite'. Each of its scenes keeps what it is made of in scene.composite, see public/composite/plan.js, and
// the video keeps its own copies of the files in its kit: project.kit[id of the file].
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { viewKey } from '../../public/composite/nearer.js';
import { onwardFrom } from '../../public/composite/onward.js';
import { blankScene, cleanScene, placeNew, planOf } from '../../public/composite/plan.js';
import { cutByMarks } from '../cut-out.js';
import { drawClip } from '../draw.js';
import { FILM, videoCodec } from '../film.js';
import { measurePicture, readClip, thumbOf } from '../imports.js';
import { needProfile } from '../library.js';
import { addVersion, mediaDir, mediaOf } from '../shot-files.js';
import { copyAsset, kitDir, layersFor } from '../shelf.js';
import { cameraFor, withItsFilm } from './follow.js';
import { newId, projectDir, readJson, saveProject } from '../storage.js';
import { fingerprint, isComposite, sanitizeOptions, sanitizeScenes } from '../storyboard.js';
import { soundKey } from './sound.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
// width, height, pictures a second, and how many moments each picture is the average of, so that what moves is soft where it moves. Twice the
// pictures of a usual film, because everything in it can be drawn at every moment. NOSTALGIA_SCENES, for the tests: smaller ones.
const size = () => { const [width, height, fps, passes] = (process.env.NOSTALGIA_SCENES || `${FILM.width}x${FILM.height}x48x6`).split('x').map(Number); return { width, height, fps, passes }; };

// For stillAt(): as often as every picture of the film, with the same smooth edges. Whoever says yes to a picture gets exactly that in the film.
export const finely = () => ({ passes: size().passes });

// ---------- What a video has ----------
// Its own copy of a file from the library. Gives what the scene needs to know about it. again: bring the copy up to date.
export function bringAsset(project, profileId, assetId, { again = false } = {}) {
  project.kit ??= {};
  if (!project.kit[assetId] || again) project.kit[assetId] = copyAsset(projectDir(project.id), profileId, assetId);
  return project.kit[assetId];
}
// A film that no profile has, such as a clip that a video model made. It becomes a background like any other.
// hushed: its own sound is only heard when somebody asks for it, because the ones that a video model makes crackle.
export async function bringFilm(project, file, { name = 'Film', hushed = true } = {}) {
  const id = newId().slice(0, 8);
  const dir = kitDir(projectDir(project.id), id);
  fs.mkdirSync(dir, { recursive: true });
  const kept = `original-${path.basename(file).replace(/[^\w.-]+/g, '-')}`;
  fs.copyFileSync(file, path.join(dir, kept), fs.constants.COPYFILE_FICLONE);
  const found = await readClip(path.join(dir, kept), { dir, name: 'made' });
  project.kit = { ...project.kit, [id]: { id, kind: 'clip', name, original: [{ file: kept, name: path.basename(file), bytes: fs.statSync(file).size }], loop: 'once', ...found, ...(found.speaks && hushed && { hushed: true }) } };
  return project.kit[id];
}
// The places that came with the app, see public/composite/places. Each is a folder with its pictures and place.json: its name, that an AI model has painted
// it (painted), its light, its sound, how strong the wind in its grass is (wind), how somebody sees it (view), and spots where a vehicle or something small can stand.
// before: the pictures of it with which it came in older versions of the app. Everything else that is known about the place fits them too, see newerPlaces.
const PLACES = fileURLToPath(new URL('../../public/composite/places/', import.meta.url));
export const placesHere = () => fs.readdirSync(PLACES).map((id) => { const place = readJson(path.join(PLACES, id, 'place.json'), null); return place && { id, ...place }; }).filter(Boolean);
// One of them for a video. It is a picture like any other there, and can be exchanged for one from the library. Gives { asset, place }.
export async function bringPlace(project, name) {
  const place = placesHere().find((p) => p.id === name);
  if (!place) throw fail('That place is not there any more.', 404);
  const had = Object.values(project.kit ?? {}).find((a) => a.place === name);
  if (had) { bringMore(project); return { asset: had, place }; }
  const id = newId().slice(0, 8);
  const dir = kitDir(projectDir(project.id), id);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, place.picture);
  fs.copyFileSync(path.join(PLACES, name, place.picture), file, fs.constants.COPYFILE_FICLONE);
  await thumbOf(['-i', file], path.join(dir, 'thumb.png'));
  const { sheet, turned, ...found } = await measurePicture(file);
  const asset = { id, kind: 'picture', name: place.name, original: [{ file: place.picture, name: place.picture, bytes: fs.statSync(file).size }], ...found, thumb: 'thumb.png', place: name, ...(place.painted && { painted: place.painted }) };
  Object.assign(asset, alongWith(place, dir, id));
  project.kit = { ...project.kit, [id]: asset };
  return { asset, place };
}
// What else is known about a place: more pictures of it, each from another spot (nearer, see public/composite/nearer.js), with what stands in front in them,
// the road that runs through it (road, see public/composite/drive.js), what stands there (stands, see public/composite/stands.js), and for how many degrees its picture runs back
// beyond its left edge (edges.left, see wayAround in public/composite/surroundings.js). It belongs to the view in which the place came.
function known({ view, nearer = [], road = null, stands = [], edges = null }, asset) {
  const of = viewKey({ background: { asset }, view: { ...blankScene().view, ...view } });
  return { ...(nearer.length && { nearer: nearer.map((n) => ({ ...n, of })) }), ...(road && { road: { ...road, of } }), ...(stands.length && { stands: stands.map((x) => ({ ...x, of })) }), ...(edges && { edges: { ...edges, of } }) };
}
const along = ({ nearer = [], stands = [] }) => [...nearer.flatMap((n) => [n.file, n.front?.file]), ...stands.map((x) => x.file)].filter(Boolean);
function alongWith(place, dir, asset) {
  for (const file of along(place)) fs.copyFileSync(path.join(PLACES, place.id, file), path.join(dir, file), fs.constants.COPYFILE_FICLONE);
  return known(place, asset);
}
// Whether the app knows more about a place by now than this video does: another painting of it, or a better one with the same name, whose file has another
// size then. Its picture is still the one from when it came, and further paintings only fit that picture for which they were made.
const bytesOf = (file) => fs.statSync(file, { throwIfNoEntry: false })?.size;
function knowsLess(project, a, place) {
  const [dir, now] = [kitDir(projectDir(project.id), a.id), path.join(PLACES, place.id)];
  const told = Object.entries(known(place, a.id)).every(([key, what]) => JSON.stringify(a[key]) === JSON.stringify(what));
  if (told && along(place).every((file) => bytesOf(path.join(dir, file)) === bytesOf(path.join(now, file)))) return false;
  return isAppsOwn(a, dir, place);
}
// Whether its picture is one with which the app has brought the place, today or before, and not one that somebody has put there instead.
function isAppsOwn(a, dir, place) {
  const name = path.basename(a.original?.[0]?.file ?? '');
  const mine = path.join(dir, name);
  return [place.picture, ...(place.before ?? [])].includes(name) && fs.existsSync(mine) && fs.readFileSync(mine).equals(fs.readFileSync(path.join(PLACES, place.id, name)));
}
// Of some places the app has a better picture by now than a video does. A video keeps the one that it began with, because the yes to its opening picture belongs to it. This
// brings the better ones there and gives what has to be written about them, [{ asset, is }], but doesn't use them yet: see withNewer.
export async function newerPlaces(project) {
  const list = [];
  for (const a of Object.values(project.kit ?? {})) {
    const place = a.place && placesHere().find((p) => p.id === a.place);
    const dir = kitDir(projectDir(project.id), a.id);
    if (!place || a.original?.[0]?.file === place.picture || !isAppsOwn(a, dir, place)) continue;
    const file = path.join(dir, place.picture);
    fs.copyFileSync(path.join(PLACES, place.id, place.picture), file, fs.constants.COPYFILE_FICLONE);
    await thumbOf(['-i', file], path.join(dir, 'thumb-2.png'));
    const { sheet, turned, ...found } = await measurePicture(file);
    list.push({ asset: a.id, is: { original: [{ file: place.picture, name: place.picture, bytes: fs.statSync(file).size }], ...found, thumb: 'thumb-2.png' } });
  }
  return list;
}
export const withNewer = (project, list) => { for (const { asset, is } of list) if (project.kit?.[asset]) Object.assign(project.kit[asset], is); };
// A place can have come with an older version of the app, when less was known about it. That comes along now. Its picture stays, and so does everything that
// somebody has changed in a scene. Says whether there was anything.
export function bringMore(project) {
  const places = Object.values(project.kit ?? {}).some((a) => a.place) ? placesHere() : [];
  const less = Object.values(project.kit ?? {}).map((a) => [a, a.place && places.find((p) => p.id === a.place)]).filter(([a, p]) => p && knowsLess(project, a, p));
  for (const [a, place] of less) Object.assign(a, alongWith(place, kitDir(projectDir(project.id), a.id), a.id));
  // And so do the two files of somebody who sits in a vehicle, when they came before the app could turn them towards the viewer.
  const seated = Object.values(project.kit ?? {}).filter((a) => a.joined && !a.layers).map((a) => [a, layersFor(a, kitDir(projectDir(project.id), a.id))]).filter(([, layers]) => layers);
  for (const [a, layers] of seated) a.layers = layers;
  return less.length + seated.length > 0;
}
// The one of a profile that somebody means when they only say who: the newest that is not put aside.
export const usualAsset = (profile) => (profile.assets ?? []).findLast((a) => !a.away) ?? null;

// A place is a picture or a film. A 3D figure stands in one, and with a figure as its place a scene can't be shown at all.
export function needPlace(who, asset) {
  if (who.assets?.find((a) => a.id === asset)?.kind === 'model') throw fail(`"${who.name}" is a 3D figure. It can stand in a place, but a place needs a picture or a film.`);
}
// A new video with one scene in it. uses: [{ profile, asset }], asset can be left out. background: { profile, asset } from the library,
// { place } for one that came with the app, { file, seconds } for a film on the disk, or { colour }.
export async function createComposite({ title = 'My scene', uses = [], background = null, seconds = null } = {}) {
  const now = new Date().toISOString();
  const project = { id: newId(), title: String(title).slice(0, 80), idea: String(title).slice(0, 300), options: sanitizeOptions({ kind: 'composite', captions: false }), scenes: [], cast: {}, exports: [], mode: 'composite', kit: {}, createdAt: now };
  const scene = blankScene();
  try {
    if (background?.file) {
      const film = await bringFilm(project, background.file);
      scene.background = { asset: film.id, loop: background.loop ?? 'once' };
      scene.seconds = seconds ?? background.seconds ?? film.seconds;
      scene.camera = cameraFor(film, scene.camera);
    } else if (background?.profile) {
      const asset = background.asset ?? usualAsset(needProfile(background.profile))?.id;
      if (!asset) throw fail(`${needProfile(background.profile).name} has no picture or film yet.`);
      needPlace(needProfile(background.profile), asset);
      const film = bringAsset(project, background.profile, asset);
      scene.background = { asset };
      if (film.seconds) scene.seconds = film.seconds;
      scene.camera = cameraFor(film, scene.camera);
    } else if (background?.place) {
      const { asset, place } = await bringPlace(project, background.place);
      Object.assign(scene, { background: { asset: asset.id, ...(place.wind && { wind: place.wind }) }, view: { ...scene.view, ...place.view }, light: { ...scene.light, ...place.light }, ...(place.sound && { sound: { ...scene.sound, place: place.sound } }) });
    } else if (background?.colour) scene.background = { colour: background.colour };
    if (seconds) scene.seconds = seconds;
    for (const { profile, asset } of uses) {
      const who = needProfile(profile);
      const one = asset ?? usualAsset(who)?.id;
      if (!one) throw fail(`${who.name} has no file for scenes yet. Add one in the library first.`);
      scene.things.push(placeNew(scene, bringAsset(project, profile, one), { film: project.kit[scene.background.asset] }));
    }
  } catch (err) {
    fs.rmSync(projectDir(project.id), { recursive: true, force: true });
    throw err;
  }
  project.scenes = sanitizeScenes([{ title: 'Scene 1', composite: cleanScene(scene) }]);
  return saveProject(project);
}

// Why a scene can't be made here, in one sentence, or null.
export function whyNotHere(project, scene) {
  const c = scene.composite;
  if (!c) return 'This scene has nothing in it yet.';
  const missing = [c.background.asset, ...c.things.map((t) => t.asset)].filter((id) => id && !project.kit?.[id]);
  if (missing.length) return 'A file of this scene is missing. Choose it once more from the library.';
  if (!c.background.asset && !c.things.length) return 'Choose a background, or put somebody into the scene first.';
  return null;
}

// ---------- Drawing it ----------
export const secondsOf = (scene) => scene.composite?.seconds ?? scene.durationSec;
const filesOf = (project, { background, things }) => [background.asset, ...things.map((t) => t.asset)].filter(Boolean).map((id) => { const a = project.kit?.[id]; return a && [id, a.made?.file ?? a.whole ?? a.original[0].file, a.box, a.foot, a.loop, a.wheels, a.eyes, a.parts, ...(a.grip ? [a.grip] : [])]; });
// What is seen, without what is heard: when only the sound is another one, nothing has to be drawn again. The number goes up when the app has learned to
// draw something better: since 2 the place goes on beyond the background, which is seen when the viewer walks, turns or gets closer.
export const drawnKey = (project, scene) => { const { sound, ...c } = cleanScene(scene.composite); if (c.camera.kind !== 'you') delete c.you; return fingerprint(['still', 'breath'].includes(c.camera.kind) ? 'composite 1' : 'composite 2', { ...c, things: c.things.map(({ sound: _, ...t }) => t) }, filesOf(project, c)); };
export const compositeKey = (project, scene) => fingerprint(drawnKey(project, scene), soundKey(project, scene));
const jobOf = (project, scene, more = {}) => { const plan = planOf(project, cleanScene(scene.composite)); return { composition: { ...plan, ...more }, compositionKey: `${project.id} ${scene.id}` }; };

// only: 'things' for everybody without the background, with transparency, and 'place' for the background alone. 'you' and 'files' are the scene in two layers,
// for a film in which an AI makes the first one anew, see draw() in public/composite/engine.js. from, to: only these seconds of it.
const SEE = ['things', 'files']; // what has transparency
const SEE_THROUGH = ['-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-alpha_bits', '16', '-vendor', 'apl0', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
export async function drawScene(project, scene, target, { check = () => {}, onProgress = () => {}, only = 'all', measured = null, codec = null, from = 0, to = null, ...wanted } = {}) {
  const { width, height, fps, passes } = { ...size(), ...wanted };
  const why = whyNotHere(project, scene);
  if (why) throw fail(why, 409);
  await withItsFilm(project, scene, { check });
  const seconds = (to ?? secondsOf(scene)) - from;
  const clear = SEE.includes(only);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  await drawClip({ ...jobOf(project, scene), only, clear, passes, seconds, frames: Math.max(1, Math.round(seconds * fps)), fps, first: Math.round(from * fps), width, height, ...(clear && { png: true }), measured }, target,
    { check, onProgress, codec: codec ?? (clear ? SEE_THROUGH : [...await videoCodec('master'), '-pix_fmt', 'yuv420p']) });
  return { seconds, fps, width, height };
}
// One moment of a scene as a picture, for example as the first picture of a clip that a video model makes. at: in seconds of the video.
// seen: { x, y, z, yaw, pitch, fov } for its place from another spot than the viewer's, see public/composite/nearer.js.
// passes: how often it is drawn and averaged. See finely().
export async function stillAt(project, at, target, { width = 672, height = 1248, only = 'all', check = () => {}, sceneId = null, seen = null, passes = 1 } = {}) {
  let left = Math.max(0, at);
  let scene = project.scenes.find((s) => s.id === sceneId) ?? null;
  if (!scene) for (const s of project.scenes) { scene = s; if (left < secondsOf(s) - 1e-6) break; if (s !== project.scenes.at(-1)) left -= secondsOf(s); }
  const why = whyNotHere(project, scene);
  if (why) throw fail(why, 409);
  await withItsFilm(project, scene, { check });
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const fps = 1000;
  await drawClip({ ...jobOf(project, scene, seen ? { seen, aspect: FILM.width / FILM.height } : {}), only, clear: SEE.includes(only), passes, seconds: 1 / fps, frames: 1, fps, first: Math.round(Math.min(left, secondsOf(scene) - 0.001) * fps), width, height, png: true }, target, { check, onProgress: () => {}, codec: ['-frames:v', '1', '-update', '1', '-c:v', 'png'] });
  return target;
}

// How well the app draws the viewer's own hands and clothes. The number goes up when it has learned to draw them better: since 2 cloth has folds and a shoe has laces,
// and the evening lies on both. A finished scene stays as somebody has said yes to it, also when the app is a newer one. Its clip keeps this number, so the page can
// say that the hands from before are in it, and somebody can have it drawn once more. Otherwise a film would show two kinds of sleeves.
export const BODY = 2;
const BY_HAND = ['walk', 'take', 'give', 'pour', 'put', 'touch', 'wave', 'back', 'out']; // what somebody does with a body that is seen
export const showsBody = ({ composite: c }) => c?.camera?.kind === 'you' && !!c.you?.does?.some((d) => BY_HAND.includes(d.what));
export const hasOldBody = (scene, clip) => !!clip && showsBody(scene) && (clip.body ?? 1) < BODY;
// How well it draws a place. Since 2 the ground stands still in the wind and only the blades of grass on it move, and where the picture of a place ends, it goes on with
// another painting beside the car door (joins, see public/composite/nearer.js) and no longer with its own mirror image. What the video AI has filmed isn't meant by it.
export const GROUND = 2;
const showsGround = (project, { composite: c }) => { const a = project.kit?.[c?.background?.asset]; return a?.kind === 'picture' && (c.background.wind > 0 || !!a.place); };
const hasOldGround = (project, scene, clip) => !!clip && !clip.along && showsGround(project, scene) && (clip.ground ?? 1) < GROUND;
// From where it sees a scene in which the viewer does something. The number goes up when a scene that is there already would be seen from elsewhere now. Since 2 the eyes stay
// where they are while the body begins to turn, in a scene that goes on from another one. The plan tells where everything has to be in the pictures of a clip, and in one with
// another number it may be somewhere else, see src/inspect/scene.js.
export const EYES = 2;
export const seenAsNow = (clip) => (clip.eyes ?? 1) === EYES;
// What of a finished scene the app draws better now: ['ground', 'body'], only one of them, or null. The words for it stand in public/older.js.
export function olderIn(project, scene, clip) {
  const older = [hasOldGround(project, scene, clip) && 'ground', hasOldBody(scene, clip) && 'body'].filter(Boolean);
  return older.length ? older : null;
}

// Every finished film of a scene is a version of its clip, with everything that it was made with, so nothing that was made before is written
// over and every one can be brought back.
// ended: where the viewer stands and looks at its end. A newer version may work that out a little otherwise, and the next scene has to begin where this clip ends.
const endOf = (project, c) => (c.camera.kind === 'you' ? onwardFrom(project, c).you?.start : undefined);
export const madeWith = (project, scene) => {
  const c = cleanScene(scene.composite);
  const kit = Object.fromEntries(filesOf(project, c).filter(Boolean).map(([id, file]) => [id, { name: project.kit[id].name, file, who: project.kit[id].from?.name ?? null }]));
  return { way: 'manual', ...(showsBody(scene) && { body: BODY }), ...(showsGround(project, scene) && { ground: GROUND }), ...(c.camera.kind === 'you' && { eyes: EYES }), settings: structuredClone(c), kit, ended: endOf(project, c) };
};
export function keepClip(project, scene, version, needed) {
  addVersion(project, scene.id, 'clip', { ...madeWith(project, scene), key: compositeKey(project, scene), drawn: drawnKey(project, scene), ...version }, needed);
}
// Something is another one now that nobody can see in this scene, such as what stands outside of the view. So its clips are still those of the scene as it is.
export function staysDrawn(project, scene, change) {
  const keys = () => ({ drawn: drawnKey(project, scene), key: compositeKey(project, scene) });
  const was = keys();
  change();
  const now = keys();
  for (const v of project.media?.[scene.id]?.clips ?? []) {
    for (const k of ['drawn', 'key']) if (v[k] === was[k]) v[k] = now[k];
    if (v.along?.of === was.drawn) v.along.of = now.drawn;
  }
  const said = project.along?.[scene.id];
  if (said?.of === was.drawn) said.of = now.drawn;
}
// Back to the way a scene was when one of its films was made.
export function bringVersionBack(project, scene, file) {
  const version = mediaOf(project, scene.id).clips.find((v) => v.file === file);
  if (!version?.settings) throw fail('That version is not there any more.', 404);
  scene.composite = cleanScene(version.settings);
  mediaOf(project, scene.id).clip = file;
  return scene;
}

// ---------- What stands in front ----------
// Somebody has painted roughly over something in the background, such as a fence. Gives a picture of only that, as large as the background:
// { file, box, foot }, see farOf in plan.js. old: the file that came out until now. Nothing in the scene changes before the page says so.
export async function paintFront(project, scene, { old = null, keep = null, away = null }) {
  const back = project.kit?.[scene.composite.background.asset];
  if (!back) throw fail('Choose a place first.');
  if (back.made) throw fail('This works in front of a picture. A film moves, so the app can\'t tell yet where it is in every moment.');
  const dir = mediaDir(project.id);
  fs.mkdirSync(dir, { recursive: true });
  if (old && !(FRONT.test(old) && fs.existsSync(path.join(dir, old)))) throw fail('That is not there any more. Begin once more.', 404);
  const cut = await cutByMarks(path.join(kitDir(projectDir(project.id), back.id), back.shown ?? back.original[0].file), dir, { old, keep, away });
  const file = `front-${newId().slice(0, 8)}.png`;
  fs.renameSync(path.join(dir, cut.file), path.join(dir, file));
  const { box, foot } = await measurePicture(path.join(dir, file));
  return { file, box, foot: { x: foot.x, y: foot.y } };
}
const FRONT = /^front-[\w-]+\.png$/;
const HEARD = /^sound-[\w-]+\.wav$/; // of the preview, and quickly made again
// Files that no scene and no version of one needs any more. What somebody is painting right now is younger than a day.
export function dropUnusedKit(project) {
  const used = new Set();
  const see = (c) => { for (const id of [c?.background?.asset, ...(c?.things ?? []).map((t) => t.asset), ...(c?.front ?? []).map((f) => f.file)]) if (id) used.add(id); };
  for (const s of project.scenes) see(s.composite);
  for (const m of Object.values(project.media ?? {})) for (const v of m.clips) see(v.settings);
  const dir = mediaDir(project.id);
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) if ((FRONT.test(f) || HEARD.test(f)) && !used.has(f) && Date.now() - fs.statSync(path.join(dir, f)).mtimeMs > 24 * 3600000) fs.rmSync(path.join(dir, f), { force: true });
  for (const id of Object.keys(project.kit ?? {})) if (!used.has(id)) { fs.rmSync(kitDir(projectDir(project.id), id), { recursive: true, force: true }); delete project.kit[id]; }
}
export { isComposite };
