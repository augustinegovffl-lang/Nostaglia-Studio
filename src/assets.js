// What somebody adds to one video: pictures, videos and characters. They are kept in project.assets, with their files in the
// video's own media folder, and are never used in another video.
//
// The story writer adds to the same list who and where its story is about, marked "written": characters and places that only have a
// description. The app draws one clean picture of each, alone, and every scene copies from that one and not from an earlier scene. A
// whole earlier scene as the example is what put the same cat into a picture twice.
import fs from 'node:fs';
import path from 'node:path';
import { becomesMade, comesFromFile, copiesFile, followWays, isWay, sortOf, SORTS } from './approval/ways.js';
import { copyWords, keepWords } from './approval/words.js';
import { PICTURE } from './comfy.js';
import { cleanReference, cropPicture, output, probe, quiet } from './film.js';
import { kindOf } from './living.js';
import { lookAtPicture } from './look.js';
import { bare, content, howManyAre, isCrowd, isNamed, isShown, onlyPictured, shared, unnamed, whatIs, wordsIn } from './production/words.js';
import { mediaDir } from './shot-files.js';
import { newId } from './storage.js';
import { fingerprint, isDrawn, lookWords, NO_TEXT, ownHands, period, PERSON_LOOK } from './storyboard.js';
import { FFMPEG, run } from './video.js';

export const KINDS = ['image', 'video', 'character'];
export const MOST = 12;
const STILLS = 4;
const LONGEST = 600;

const fail = (status, message) => Object.assign(new Error(message), { status });
const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// When nobody could check a picture, treat it as a person, to be on the safe side.
const showsPerson = async (file) => (await lookAtPicture(file))?.face !== false;

// ---------- Adding one ----------
// raw: the uploaded file. Makes what the app needs from it in dir, and returns the asset.
// sort: what a character is when it is a vehicle, a thing or a piece of clothing, see approval/ways.js.
export async function makeAsset({ kind, name, description, sort, raw, dir }) {
  const id = newId().slice(0, 8);
  const asset = { id, kind, name: clean(name, 60) || { image: 'Picture', video: 'Video', character: 'Character' }[kind], ...(kind === 'character' && { description: clean(description, 300), ...(sort !== 'character' && SORTS.includes(sort) && { sort }) }) };
  if (!raw) return asset;
  if (kind !== 'video') {
    asset.file = `asset-${id}.png`;
    await cleanReference(raw, path.join(dir, asset.file));
    asset.person = await showsPerson(path.join(dir, asset.file));
    return asset;
  }
  const { seconds, video } = await probe(raw);
  if (!video || !seconds) throw new Error('no video in this file');
  if (seconds > LONGEST) throw fail(400, 'That video is longer than 10 minutes. Trim it first, then add it again.');
  asset.file = `asset-${id}.mp4`;
  asset.seconds = Math.round(seconds * 10) / 10;
  await run(FFMPEG(), [...quiet, '-i', raw, '-vf', "scale='min(720,iw)':-2", '-map', '0:v:0', '-map', '0:a:0?', '-r', '30', '-pix_fmt', 'yuv420p', '-b:v', '3M', '-c:a', 'aac', '-movflags', '+faststart', '-f', 'mp4', path.join(dir, asset.file)], { timeoutMs: 1800000 });
  asset.cuts = await countCuts(path.join(dir, asset.file));
  asset.stills = [];
  for (let i = 0; i < STILLS; i += 1) {
    const still = `asset-${id}-${i + 1}.png`;
    await run(FFMPEG(), [...quiet, '-ss', ((seconds * (i + 0.5)) / STILLS).toFixed(2), '-i', path.join(dir, asset.file), '-frames:v', '1', path.join(dir, still)]);
    asset.stills.push({ file: still, person: await showsPerson(path.join(dir, still)) });
  }
  return asset;
}
async function countCuts(file) {
  const found = await output(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-i', file, '-an', '-vf', "scale=160:-2,select='gt(scene,0.3)',metadata=print:file=-", '-f', 'null', '-']);
  return (found.match(/pts_time/g) || []).length;
}

// ---------- Changing and removing ----------
const picturesOf = (a) => [a.file, a.made?.file].filter(Boolean);
const filesOf = (a) => [...picturesOf(a), ...(a.kind === 'place' && a.made ? nearFiles(a.made.file) : []), ...(a.stills || []).map((s) => s.file), ...(a.earlier ?? []).flatMap(picturesOf)];
const drop = (project, files, keep = []) => { for (const file of files) if (!keep.includes(file)) fs.rmSync(path.join(mediaDir(project.id), file), { force: true }); };
// How somebody or a place looks: the words and the picture. When that changes, what was there before stays beside it, so that somebody can take
// it back. Whatever was painted from it is right again then.
const LOOKS = ['description', 'written', 'file', 'person', 'way', 'made'];
const EARLIER = 4;
const looksOf = (a) => Object.fromEntries(LOOKS.filter((k) => a[k] !== undefined).map((k) => [k, a[k]]));
const pictureThen = (asset, then, options) => pictureOf({ kind: asset.kind, sort: asset.sort, past: asset.past, ...then }, options);
// Called before something about it changes. What never became a picture is not worth keeping.
function keepEarlier(project, asset) {
  if (pictureOf(asset, project.options)) asset.earlier = [structuredClone(looksOf(asset)), ...(asset.earlier ?? [])];
  const gone = asset.earlier?.splice(EARLIER) ?? [];
  drop(project, gone.flatMap(picturesOf), filesOf(asset));
}
// The ones from before that the scenes could copy again: [{ file, description }].
export const earlierLooks = (asset, options) => (asset.earlier ?? []).map((e) => ({ file: pictureThen(asset, e, options), description: e.description })).filter((e) => e.file);
export function takeEarlier(project, id, file) {
  const asset = needAsset(project, id);
  const then = asset.earlier?.find((e) => pictureThen(asset, e, project.options) === file);
  if (!then) throw fail(404, 'That picture is not there any more.');
  asset.earlier = asset.earlier.filter((e) => e !== then);
  const files = filesOf(asset);
  if (pictureOf(asset, project.options)) asset.earlier.unshift(structuredClone(looksOf(asset)));
  for (const k of LOOKS) delete asset[k];
  Object.assign(asset, then);
  if (asset.made) delete asset.made.asks; // somebody has looked at it and wants exactly this one
  drop(project, files, filesOf(asset));
  return asset;
}
export function needAsset(project, id) {
  const asset = project.assets?.find((a) => a.id === id);
  if (!asset) throw fail(404, 'That file no longer exists.');
  return asset;
}
export function changeAsset(project, id, { name, description, use, sort }) {
  const asset = needAsset(project, id);
  if (sort !== undefined && asset.kind === 'character' && SORTS.includes(sort) && sort !== 'place') { if (sort === 'character') delete asset.sort; else asset.sort = sort; }
  if (name !== undefined) asset.name = clean(name, 60) || asset.name;
  if (description !== undefined && ['character', 'place'].includes(asset.kind) && clean(description, 300) !== asset.description) {
    if (!comesFromFile(asset)) keepEarlier(project, asset);
    asset.description = clean(description, 300);
  }
  if (use !== undefined && ['image', 'video'].includes(asset.kind)) {
    const file = use === true ? asset.file : use;
    const shown = asset.kind === 'image' ? asset : asset.stills.find((s) => s.file === file);
    if (use && !shown) throw fail(404, 'That picture no longer exists.');
    // A real person never appears as if filmed.
    if (use && shown.person && !isDrawn(project.options)) throw fail(400, 'There seems to be a person in that picture, so it can\'t set the style of a realistic video. Choose one without people, or add the person as a character.');
    for (const a of project.assets) delete a.use; // one picture sets the style
    if (use) asset.use = file;
  }
  return asset;
}
export function removeAsset(project, id) {
  const asset = needAsset(project, id);
  for (const file of filesOf(asset)) fs.rmSync(path.join(mediaDir(project.id), file), { force: true });
  project.assets = project.assets.filter((a) => a !== asset);
}
// Somebody's own picture for a character or a place from the story. From then on it is theirs, and stays when a new story is written.
// file: already converted, in the video's folder.
export async function setOwnPicture(project, id, file) {
  const asset = needAsset(project, id);
  const person = asset.kind === 'character' && await showsPerson(path.join(mediaDir(project.id), file));
  return (fresh) => {
    const now = needAsset(fresh, id);
    keepEarlier(fresh, now);
    const files = filesOf(now);
    for (const k of ['made', 'written', 'way']) delete now[k];
    Object.assign(now, { file, person });
    if (now.kind === 'place') now.way = 'preserve'; // until 2026-12-30 a picture of a place was kept here, but no scene ever copied it
    followWays(fresh, now);
    drop(project, files, filesOf(now));
    return now;
  };
}
// Somebody chose what happens with their own picture, see approval/ways.js. words: what somebody or something new looks like, when their picture stays out.
export function setWay(project, id, way, words = '') {
  const asset = needAsset(project, id);
  if (!asset.file || !['character', 'place'].includes(asset.kind) || !isWay(way)) throw fail(400, 'Choose Preserve, Adapt or Create for a picture of your own.');
  const looks = clean(words, 300) || asset.description || '';
  if (way === 'create' && !looks) throw fail(400, `Write what ${asset.name} looks like then.`);
  if (way !== 'preserve' && asset.way !== way) keepEarlier(project, asset);
  if (way === 'create') asset.description = looks;
  if (way === 'preserve') asset.person = false; // they have said that nobody in it is real
  asset.way = way;
  return asset;
}
// How many of them somebody brought. Who the story brings along doesn't count against that.
export const broughtAssets = (project) => (project.assets ?? []).filter((a) => !a.written).length;
// The people and places of a new story take the place of those of the one before. all: [{ kind, name, description, past }], past: a place
// from the year of the video. Somebody's own characters stay, and a character that is described exactly as before keeps its picture.
export function setWritten(project, all) {
  const [old, own] = [[], []];
  for (const a of project.assets ?? []) (a.written ? old : own).push(a);
  const fresh = all.filter((n) => !own.some((a) => a.kind === n.kind && a.name.toLowerCase() === n.name.toLowerCase())).map(({ kind, name, description, past }) => {
    const next = { kind, name: clean(name, 60), description: clean(description, 300), ...(past && { past }) };
    const at = old.findIndex((a) => ['kind', 'name', 'description', 'past'].every((k) => a[k] === next[k]));
    return at < 0 ? { id: newId().slice(0, 8), ...next, written: true } : old.splice(at, 1)[0];
  });
  for (const a of old) for (const file of filesOf(a)) fs.rmSync(path.join(mediaDir(project.id), file), { force: true });
  project.assets = [...own, ...fresh];
}
export function copyAssets(assets, from, to) {
  fs.mkdirSync(to, { recursive: true });
  // Who only belongs to one story isn't kept for the next one.
  return assets.filter((a) => !a.written).map((asset) => {
    const { made, earlier, ...copy } = asset; // drawn again when the new video has another style
    if (made && comesFromFile(asset) && !made.asks) copy.made = made; // somebody has said yes to it, so it stays the same one
    for (const file of filesOf(copy)) fs.copyFileSync(path.join(from, file), path.join(to, file));
    return structuredClone(copy);
  });
}

// ---------- Using them in a picture ----------
// Who or what the words of a scene name. In a planned scene somebody also has to be seen there, and "Grandma's old chair" doesn't show her.
function inShot(project, scene, kind = 'character') {
  const all = (project.assets || []).filter((a) => ['character', 'place'].includes(a.kind));
  const names = all.map((a) => a.name);
  const there = (a) => kind !== 'character' || !scene.plan?.who || scene.plan.who.includes(a.name) || isShown(a.name, scene.visual);
  const found = all.filter((a) => a.kind === kind && isNamed(a.name, scene.visual, names) && there(a));
  // From the top of the slide he looks out over the pool, but the picture is only at the top of the slide.
  const here = kind === 'place' && found.find((a) => a.name === scene.plan?.place);
  return here ? [here] : found;
}

// A photo of a real person is redrawn once as a made character, in the style of the video or as an animated film. Who was written is
// drawn from the description, in the style of the video.
const madeLook = (options) => (isDrawn(options) ? options.look : PERSON_LOOK);
const madeKey = (asset, options) => (!comesFromFile(asset) ? fingerprint('sheet 1', asset.kind, asset.description, options.look, options.style ?? '', ...(asset.past && options.year ? [options.year] : []))
  : becomesMade(asset) ? fingerprint('character 1', asset.file, madeLook(options)) : fingerprint('adapted 1', asset.file, sortOf(asset), options.look, options.style ?? ''));
// The same video as if everybody and every place that is still to be drawn had been drawn: their pictures are called 'later-' and the id. So the app can say
// what a scene will get before anything is made, see whatGoesIn in approval/index.js.
export const asIfDrawn = (project) => ({ ...project, assets: (project.assets ?? []).map((a) => (['character', 'place'].includes(a.kind) && isDrawnHere(a) && !pictureOf(a, project.options) ? { ...a, made: { file: `later-${a.id}`, key: madeKey(a, project.options) } } : a)) });
export const pictureOf = (asset, options) => (copiesFile(asset) ? asset.file : asset.made?.key === madeKey(asset, options) ? asset.made.file : null);
// Somebody's own picture that may show a real person. What happens with it, only they can say, so nothing is drawn from it before that.
export const needsWay = (asset, options) => asset.kind === 'character' && !!asset.file && !asset.way && asset.person === true && !pictureOf(asset, options);
export const isInShot = (project, scene, asset) => inShot(project, scene, asset.kind).includes(asset);
// Everybody and every place of a scene that somebody brought a picture of, and the picture that sets the style.
export const broughtInto = (project, scene) => [...inShot(project, scene), ...inShot(project, scene, 'place')].filter((a) => a.file);
export const styleAsset = (project) => project.assets?.find((a) => a.use) ?? null;
// The picture that the scenes copy somebody from. Undefined while there is none.
export function modelOf(project, name) {
  const asset = project.assets?.find((a) => a.kind === 'character' && a.name.toLowerCase() === name.toLowerCase());
  const file = asset && pictureOf(asset, project.options);
  return file ? path.join(mediaDir(project.id), file) : undefined;
}
// Who only has a description gets a clean picture first, in videos that were planned (src/production). Without "the same look in every
// scene" nothing is drawn first. A crowd has none: ten people side by side would be tiny in it, and every scene paints them from their words.
const hasPicture = (a) => !!a.description && !(a.kind === 'character' && isCrowd(a.name, a.description));
const onlyTold = (project, scene) => (!project.story || project.options.sameLook === false ? [] : [...inShot(project, scene), ...inShot(project, scene, 'place')].filter((a) => !a.file && hasPicture(a)));
export const allToRedraw = (project, scene) => [...[...inShot(project, scene), ...inShot(project, scene, 'place')].filter((a) => a.file), ...onlyTold(project, scene)].filter((a) => !pictureOf(a, project.options));
export const toRedraw = (project, scene) => allToRedraw(project, scene)[0];
// Whether the app draws the picture that the scenes copy from, so that it can draw another one.
export const isDrawnHere = (asset) => ['character', 'place'].includes(asset.kind) && (asset.file ? !copiesFile(asset) : hasPicture(asset));
export const redrawOptions = (options) => ({ ...options, look: madeLook(options), person: true });
// light: the app has given it the light of their own picture back, see approval/own-light.js.
// description: how they look now, when only one thing in the picture was changed. asks: no scene uses it before somebody has seen it and said yes.
export function setRedrawn(project, id, file, options, description = null, { asks = false, words = '', light = false } = {}) {
  const asset = project.assets?.find((a) => a.id === id);
  if (!asset) return drop(project, [file]);
  keepEarlier(project, asset);
  const files = filesOf(asset);
  if (description) asset.description = clean(description, 300);
  asset.made = { file, key: madeKey(asset, options), ...(asks && { asks: true, ...(words && { words }) }), ...(light && { light: true }) };
  drop(project, files, filesOf(asset));
  return asset;
}
// What somebody said to a picture that was drawn for them. Without a yes it is put aside, where they can still take it back.
export function answerMade(project, id, yes) {
  const asset = needAsset(project, id);
  if (yes) {
    delete asset.made.asks;
    asset.made.yes = new Date().toISOString();
    return asset;
  }
  keepEarlier(project, asset);
  delete asset.made;
  return asset;
}
// The clean picture that the scenes copy now, to change something in it. Null when there is none yet, or when it isn't the app's own.
export const cleanPicture = (asset, options) => (isDrawnHere(asset) && asset.made ? pictureOf(asset, options) : null);
// Somebody changed the words by hand, and they still describe the same one: the clean picture from before, { file, description }. What the words say
// now is changed in it, so that the face stays. Null when a whole new picture is needed.
export function pictureBefore(asset, options) {
  const [last] = asset.file || pictureOf(asset, options) ? [] : earlierLooks(asset, options);
  const who = (looks) => wordsIn(whatIs(looks)).at(-1);
  return last && who(last.description) === who(asset.description) ? last : null;
}
// Under a large hat and behind a round belly the picture model leaves out what a scene needs later, such as the paw that pushes a vase.
const PAWED = ['cat', 'dog', 'rabbit', 'mouse', 'bear', 'fox'];
// "A small wooden sailboat, blue paint peeling" as a place came out like a toy on a table, until the words said where it is.
const BOAT = /\b(\w*boat|ship|dinghy|canoe|kayak|ferry|yacht)$/i;
const CAR = /\b(car|truck|pickup|\w*van|bus|camper|jeep|tractor|taxi|wagon)$/i;
const TRAIN = /\b(train|tram|locomotive)$/i;
const SOMEWHERE = /\b(water|waves|sea|ocean|lake|pond|river|harbou?r|dock|pier|shore|beach|sand|roads?|roadside|street|highway|yard|driveway|garage|barn|field|meadow|grass|forest|woods|hill|snow|platform|station|rails|parking lot|car park)\b/i;
const INSIDE = /\b(inside|interior|seats?|dashboard|windshield|windscreen|steering wheel)\b/i;
function whereItIs(description) {
  const what = whatIs(description);
  if (SOMEWHERE.test(description)) return '';
  if (BOAT.test(what)) return ' It lies in the water at the shore, large enough to climb in.';
  if (INSIDE.test(description)) return '';
  if (CAR.test(what)) return ' It stands at the side of the road, large enough to climb in.';
  return TRAIN.test(what) ? ' It stands at the platform of a station, large enough to climb in.' : '';
}
// The one clean picture of somebody or some place from the story. Turned to the side, a real-looking person stands there almost in
// profile, and every scene needs the whole face. Words such as "no people" or "room for somebody" put a stranger into an empty place.
// A place from back then needs the things of that time, because the scenes copy those too.
const COUNT = ['', '', 'two', 'three', 'four'];
const figure = (name, looks) => {
  const count = howManyAre(name, looks);
  const person = (kindOf(looks) ?? kindOf(name)) === 'person';
  if (count) return `These are ${name}${COUNT[count] ? `, exactly ${COUNT[count]} of them` : ''}, side by side with a little room between them, each of them seen once and whole from top to bottom, ${person ? 'looking at the viewer, with calm faces in full view' : 'turned a little to the side, with calm faces'}`;
  return `This is ${name}, one single figure, seen once, whole from top to bottom${PAWED.includes(kindOf(looks)) ? ', with both front paws and both ears in full view' : ''}, standing in the middle and ${person ? 'looking at the viewer, with a calm face in full view' : 'turned a little to the side, with a calm face'}`;
};
// The words about faces are only for whoever has one: with "big expressive eyes" the picture AI painted an eye into the window of a van.
export const sheetLook = ({ kind, sort, description }, options) => (kind === 'place' ? lookWords(options.look, description, { empty: true }) : lookWords(options.look, '', { sheet: true, empty: ['vehicle', 'prop', 'clothing'].includes(sort) }));
// Something that is nobody: a vehicle, a thing or a piece of clothing that is made from words, see approval/ways.js.
const ALONE = {
  vehicle: (name) => `This is ${name}, one single vehicle, seen once, the whole of it, standing in the middle and turned a little to the side, so that its front and one side can be seen`,
  prop: (name) => `This is ${name}, one single thing, seen once, the whole of it, in the middle, turned a little to the side`,
  clothing: (name) => `This is ${name}, seen once from the front, whole, hanging in the middle`,
};
export const sheetPrompt = ({ kind, sort, name, description, past }, options) => [
  kind === 'place'
    ? `${description.replace(/[.!]*$/, '')}.${whereItIs(description)} The place is deserted${isDrawn(options) ? '' : ', real and full-size'}. Seen from a few steps away at eye level, with free space in the middle.`
    : `${description.replace(/[.!]*$/, '')}. ${ALONE[sort]?.(name) ?? figure(name, description)}, on a plain light grey background with nothing else.`,
  past && period(options.year, description), sheetLook({ kind, sort, description }, options), options.style, NO_TEXT,
].filter(Boolean).join(' ');

const styleOf = (project) => {
  const asset = project.assets?.find((a) => a.use);
  if (!asset) return null;
  const { person } = asset.kind === 'image' ? asset : asset.stills.find((s) => s.file === asset.use);
  return person && !isDrawn(project.options) ? null : asset.use;
};
// Changes when a shot has to be drawn again because of what was added. Empty when nothing was, so older pictures stay valid.
export function assetsKey(project, scene) {
  const cast = inShot(project, scene);
  const places = inShot(project, scene, 'place');
  const style = styleOf(project);
  // Only a way that somebody has chosen changes it, so whatever was painted before there were ways stays as it is.
  const how = (a) => (a.way === 'adapt' || a.way === 'create' ? [a.way, a.made?.file] : a.kind === 'place' && a.way ? [a.way, a.file] : []);
  return cast.length || style || places.length ? fingerprint(cast.map((a) => [a.name, a.description, a.file, a.person && madeLook(project.options), ...(a.made && !a.file ? [a.made.file] : []), ...how(a)]), style, ...(places.length ? [places.map((a) => [a.name, a.description, a.made?.file, ...how(a)])] : [])) : null;
}

// The closer part of a place, where somebody stands: the lower middle. And one that is closer still, where a hand reaches for something that
// stands there. They lie beside the whole picture.
const NEAR = { near: 1.6, closer: 2.4 };
const nearFile = (file, how) => `${how}-${path.parse(file).name}.png`;
const nearFiles = (file) => Object.keys(NEAR).map((how) => nearFile(file, how));
export async function cutNear(project, file, how = 'near') {
  const [from, target] = [file, nearFile(file, how)].map((f) => path.join(mediaDir(project.id), f));
  if (!fs.existsSync(target)) await cropPicture(from, target, { ...PICTURE, zoom: NEAR[how], x: 0.5, y: 0.7 });
  return nearFile(file, how);
}

const HELD = /\b(hands?|paws?|arms?|mouth|teeth|beak|head|shoulders?|lap)\b/i;
const SEVERAL = /^(the )?(two|three|four|both|some|many|several|a few|a pair)\b|[^su]s$/i;
// "The receiver of the old red phone" shows the phone as well.
const standsIn = (thing, place) => thing.split(/ of (?=(?:the|an?|his|her|my) )/).some((part) => {
  const noun = wordsIn(whatIs(part)).at(-1);
  return noun && new RegExp(`\\b${noun}s?\\b`, 'i').test(place.description);
});
// Something small that is fixed to a wall or a door. Out of the picture of a whole house the model kept its distance: a finger pointed at the
// bell from a few steps away, or a second door stood in front of the first one. Painted from its own words alone, the finger was on the bell.
const FIXED = /\b((door)?bells?|buttons?|switch(es)?|((pad|door)?lock|keyhole|handle|(door)?knob|bolt|knocker|hook|peephole|number|thermostat)s?|latch(es)?|(name|number)[ -]?plates?|(mail|letter)[ -]?(slots?|box(es)?))$/i;
const WALL = /\b(walls?|\w*doors?|gates?|bricks?|\w*frames?|fences?|houses?|posts?|lockers?|cupboards?|cabinets?|elevators?|lifts?)\b/i;
const SURFACE = /\b(walls?|wallpaper|floors?|carpets?|rugs?|ceilings?|windows?|curtains?|\w*doors?|streets?|roads?|grounds?|grass|sand|snow|water|stairs?|steps?)$/i;
const isDetail = ({ what, where }) => !(HELD.test(where) && /\b(in|between)\b/i.test(where)) && WALL.test(`${what} ${where}`) && FIXED.test(whatIs(what));
// What a picture is copied from: as many pictures as the engine takes, and a sentence for each. other: { file, says, first }, which
// comes last, when there is room, or first.
// near: which of them have to be cut closer first, and how close. The picture model keeps the distance from which the picture of a place
// was seen, whatever it is told. There, somebody whose face matters would be a third as tall as the picture, and the table at which the
// viewer sits far away. And a phone that is seen from close by would be there twice, large in front and once more on its table at the back.
export function referencesFor(project, scene, other, limit = 2) {
  // Whoever the scene names first is copied first.
  const place = (a) => scene.visual.toLowerCase().indexOf(a.name.toLowerCase());
  const cast = inShot(project, scene).sort((a, b) => place(a) - place(b));
  const { size, things = [], who } = scene.plan ?? {};
  const places = size === 'close' && !cast.length && things.some(isDetail) ? [] : inShot(project, scene, 'place');
  const style = styleOf(project);
  // Whoever is only in a photograph on the wall is copied small, and nobody stands there.
  const framed = (a) => onlyPictured(a.name, scene.visual);
  const mine = project.options.firstPerson && ownHands(scene.visual, who) > 0;
  const there = things.filter((t) => places.some((p) => standsIn(t.what, p)));
  // A hand that reached for the phone held something red in the air, a step before the phone: from the closer part it lay on the receiver.
  const near = size === 'close' && mine && there.some((t) => !SURFACE.test(whatIs(t.what))) ? 'closer'
    : (size === 'medium' && cast.some((a) => !framed(a))) || (['medium', 'close'].includes(size) && (mine || there.length)) ? 'near' : '';
  const count = (a, n) => (COUNT[howManyAre(a.name, a.description)] ? `exactly ${COUNT[howManyAre(a.name, a.description)]} of them` : `as many as in image ${n}`);
  const mineIn = (a) => comesFromFile(a); // somebody's own picture, or one that was drawn from it
  const dressed = cast.some((a) => sortOf(a) === 'clothing'); // with a picture of clothes in the scene, whoever wears them has other ones on
  const about = (a, more) => ({ asset: a.id, name: a.name, sort: sortOf(a), ...more });
  const wanted = [
    ...cast.filter((a) => a.file || a.made).map((a) => ({
      ...about(a),
      file: pictureOf(a, project.options),
      says: (n) => (framed(a) ? `Image ${n} shows ${a.name} as in the ${framed(a)}: in the new picture ${a.name} is small and flat, inside the edges of that ${framed(a)}, with the same face, hair and clothes as in image ${n}.`
        : !mineIn(a)
        ? `Image ${n} shows ${a.name}${howManyAre(a.name, a.description) ? `. They are in the new picture just once, ${count(a, n)}, each` : ` alone. There is exactly one ${bare(a.name)} in the new picture,`} with the same face, colours, markings, clothes and proportions as in image ${n}.`
        : copiesFile(a) ? keepWords(a.name, n, sortOf(a), dressed, a.seen?.flat) : copyWords(a.name, n, sortOf(a), dressed)),
      ...(copiesFile(a) && a.seen?.flat && !framed(a) && { flat: true }),
    })),
    ...places.filter((a) => a.file || a.made).map((a) => ({
      ...about(a),
      file: pictureOf(a, project.options),
      near,
      says: (n) => (near
        ? `Image ${n} shows the place, ${a.name}, from close by, while nobody is there. Keep its things, colours and light, and stay as close as in image ${n}.`
        : `Image ${n} shows the place, ${a.name}, while nobody is there. Keep its things, colours and light, but see it from the distance that is described here.`),
    })),
    ...(style ? [{ ...about(styleAsset(project)), file: style, says: (n) => `Use image ${n} only as the reference for the art style, the light and the colours. Leave out the people and things in image ${n}.` }] : []),
    ...(other && !other.first ? [other] : []),
  ].filter((r) => r.file);
  if (other?.first) wanted.unshift(other);
  const left = wanted.splice(limit); // more than the engine takes
  const told = [...cast, ...places].filter((a) => a.description).map((a) => `${a.name}: ${a.description.replace(/[.!]*$/, '.')}`);
  // What lies in the picture of a place and is in somebody's hand now would be there twice.
  // Of blankets there are many in a blanket fort, also while somebody lifts one of them.
  const many = (t, p) => new RegExp(`\\b${wordsIn(t.what).at(-1)}(s|es)\\b`, 'i').test(p.description);
  const held = things.filter((t) => HELD.test(t.where) && !SEVERAL.test(t.what) && places.some((p) => shared(t.what, p.description).length >= Math.max(1, content(t.what).size) && !many(t, p)));
  const once = held.map((t) => `There is exactly one ${bare(t.what)} in the new picture, ${t.where}.`);
  if (!cast.length && !places.length && !style) return null;
  return {
    files: wanted.map((r) => r.file),
    near: wanted.map((r) => r.near ?? ''),
    refs: wanted.map(({ asset = null, name = null, sort = null, file, near: cut = '', says }, i) => ({ asset, name, sort, file, near: cut, says: says(i + 1) })), // what each of them is
    flat: wanted.flatMap((r, i) => (r.flat ? [{ name: r.name, image: i + 1, sort: r.sort }] : [])), // drawings that stay flat, see aroundFlat in approval/words.js
    left: left.map(({ asset = null, name = null, sort = null, file }) => ({ asset, name, sort, file })),
    says: [...wanted.map((r, i) => r.says(i + 1)), ...told, ...once, wanted.length ? 'Create a completely new picture with a new camera position:' : ''].filter(Boolean).join(' '),
  };
}

// Who somebody is for the picture model, which knows nobody by name: "snail". Two cats need what is said about them.
function called(cast) {
  const plain = cast.map((a) => wordsIn(whatIs(a.description)).at(-1) ?? '');
  return cast.map((a, i) => (plain[i] && plain.filter((w) => w === plain[i]).length > 1 ? whatIs(a.description) : plain[i]).toLowerCase());
}
// Everybody in a scene who has been described: [{ name, is, looks }].
export function whoIsIn(project, scene) {
  const cast = inShot(project, scene).filter((a) => a.description && !howManyAre(a.name, a.description));
  const is = called(cast);
  return cast.map((a, i) => ({ name: a.name, is: is[i], looks: a.description.replace(/[\s.!]*$/, '') }));
}

// Somebody who looks different in one scene is put right in the finished picture, and the rest of it stays as it is: the clean picture of them
// comes along. How they look has to be in the words as well. Tried with the real model: with the clean picture alone the face came right and a
// wrong coat stayed on, and with both the man stood there in his sweater, in the same pose, with the same brush in his hands.
// note: what somebody said about it, because only those who are named there are meant. limit: for how many of them there is room.
// Gives { names, files, order }, or null when nobody there has such a picture.
export function sameAgain(project, scene, note = '', limit = 1) {
  const place = (a) => scene.visual.toLowerCase().indexOf(a.name.toLowerCase());
  const names = (project.assets || []).map((a) => a.name);
  const there = inShot(project, scene).filter((a) => pictureOf(a, project.options) && !howManyAre(a.name, a.description) && !onlyPictured(a.name, scene.visual))
    .sort((a, b) => place(a) - place(b));
  const meant = there.filter((a) => isNamed(a.name, note, names));
  const cast = (meant.length ? meant : there).slice(0, limit);
  if (!cast.length) return null;
  const who = called(cast).map((is) => is || 'person');
  // Everybody looks calm in their clean picture, so what the face shows in this scene is said once more. pictureOf in planner.js writes it. Told to
  // keep the expression, the real model kept a crust on a nose as well.
  const [felt, whose = scene.plan?.who?.[0]] = scene.visual.match(/\bThe face (?:of (.+?) )?shows: [^.]+\./) ?? [];
  return {
    names: cast.map((a) => a.name),
    files: cast.map((a) => pictureOf(a, project.options)),
    order: cast.map((a, i) => `The ${who[i]} is the one from image ${i + 2}${a.description ? `, ${a.description.replace(/[\s.!]*$/, '')}` : ''}. The head, the face, the hair or fur and all the clothes are exactly the same as in image ${i + 2}. The ${who[i]} keeps the pose, the size, the place in the picture and everything that is held, in the light of image 1.`).join(' ')
      + (felt && cast.some((a) => a.name === whose) ? ` ${unnamed(felt, cast.map((a, i) => ({ name: a.name, is: who[i] })))}` : ''),
  };
}
