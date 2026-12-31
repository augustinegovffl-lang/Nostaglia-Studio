// The files behind the characters, vehicles, objects and environments of the library: what somebody made elsewhere and puts into scenes.
//
// Every file is kept exactly as it came, in a folder of its own, locked and with a checksum, and nothing in the app ever writes to it again.
// Whatever is chosen about it later (that it is a sheet with eight pictures, where its feet are) stands beside it in the profile, and what is
// made from it, see imports.js, can be made again at any time. So everything can still be changed, and nothing is lost by it.
//
// They are kept in profile.assets: { id, kind, name, original: [{ file, name, bytes, sha256 }], width, height, alpha, box, foot, ... }.
//   kind: picture, sheet, sequence, clip or model.   box, foot: in parts of the picture, see measureAlpha in imports.js.
//   grid: of a sheet.   frames, seconds, fps, loop: of what moves.   made: the working copy.   whole: a 3D file with everything that lay beside it.
//   upright: a copy of a picture that not every browser can open, that a phone has kept lying on its side, or whose colours were saved for one certain
//   screen (then also colours: true, see screen-colours.js).   shown: what is shown of a picture instead of the file itself, when there is something
//   better.   cut: without its background, see cut-out.js: { file, way, holes, inside, taken, was }, and cuts: the steps before that.   was: see mendColours.
//   figure: what a 3D file can do, see figures3d.js.   wheels and eyes: where those of a picture are.
//   joined: that it was put together out of two others, and how, see public/composite/aboard.js, and in a video also layers, see layersFor.
//   reference: the reference picture that it came from.
//   changedAt: when it was changed here the last time.   away: since when somebody has put it aside.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { cleanJoined, pictureIn, shownOf, touchedUp, twoIn } from '../public/composite/aboard.js';
import { cleanEyes } from '../public/composite/eyes.js';
import { cutByMarks, cutFilm, cutName, cutPicture } from './cut-out.js';
import { packFigure, readFigure } from './figures3d.js';
import { convertPicture, formatOf, groupFiles, inARow, measurePicture, onGrey, openFilm, readClip, readSequence, readSheet, saysNothing, thumbOf } from './imports.js';
import { createProfile, listProfiles, needProfile, profileDir, saveProfile, TYPES } from './library.js';
import { unpacked } from './phone-photos.js';
import { hasOwnColours, savePlain } from './screen-colours.js';
import { dataDir, isValidId, newId, readJson, writeJson } from './storage.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const MOST_BYTES = 4 * 1024 ** 3;
const MOST_ASSETS = 60;
export const LOOPS = ['again', 'back', 'once'];
// How tall something usually is, in metres, until somebody says it.
export const USUAL_TALL = { character: 1.7, vehicle: 1.7, prop: 0.4, place: 3, style: 1 };

// ---------- Files on their way in ----------
// Pictures of one movement, or a 3D figure and its parts, only make sense together. So all files of one choice arrive in a tray first.
const trays = () => path.join(dataDir(), 'arriving');
function needTray(id) {
  const file = path.join(trays(), isValidId(id) ? id : 'none', 'tray.json');
  const tray = readJson(file, null);
  if (!tray) throw fail('These files did not arrive. Choose them once more.', 404);
  return { dir: path.dirname(file), tray };
}
export function openTray() {
  // What was left behind when the page was closed in the middle of it.
  for (const old of fs.existsSync(trays()) ? fs.readdirSync(trays()) : []) if (Date.now() - fs.statSync(path.join(trays(), old)).mtimeMs > 24 * 3600 * 1000) fs.rmSync(path.join(trays(), old), { recursive: true, force: true });
  const id = newId();
  writeJson(path.join(trays(), id, 'tray.json'), { files: [] });
  return { id };
}
// A name that is safe on every disk, and still says what it was.
const safe = (name) => { const plain = path.basename(String(name)).normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/^[.-]+/, '').slice(-80); return /[A-Za-z0-9]/.test(plain) ? plain : 'file'; };
export async function layInTray(id, name, from) {
  const { dir } = needTray(id);
  const given = String(name || 'file').slice(0, 200);
  const file = path.join(dir, `${newId().slice(0, 8)}-${safe(given)}`);
  const sum = createHash('sha256');
  let bytes = 0;
  const count = new Transform({ transform(chunk, _, done) { bytes += chunk.length; if (bytes > MOST_BYTES) return done(fail('That file is larger than 4 GB.', 413)); sum.update(chunk); return done(null, chunk); } });
  try {
    await pipeline(from, count, fs.createWriteStream(file));
    if (!bytes) throw fail(`${given} is empty.`);
  } catch (err) {
    fs.rmSync(file, { force: true });
    throw err;
  }
  const { tray } = needTray(id); // read again, because others may have arrived meanwhile
  tray.files.push({ file, name: given, bytes, sha256: sum.digest('hex') });
  writeJson(path.join(dir, 'tray.json'), tray);
  return { name: given, bytes };
}

// ---------- Into the library ----------
export const assetDir = (profile, asset) => path.join(profileDir(profile), 'files', asset);
const describe = (asset) => ({ ...asset });
const needAsset = (profile, id) => {
  const asset = profile.assets?.find((a) => a.id === id);
  if (!asset) throw fail('That file is not in the library any more.', 404);
  return asset;
};
const MINE = { character: 'My character', vehicle: 'My vehicle', prop: 'My object', place: 'My place', style: 'My look' }; // for a file whose name says nothing
const freeName = (name) => {
  const taken = new Set(listProfiles().map((p) => p.name.toLowerCase()));
  const base = name.toUpperCase() !== 'HERO' ? name : 'New hero';
  for (let n = 1; ; n += 1) { const one = n === 1 ? base : `${base.slice(0, 36)} ${n}`; if (!taken.has(one.toLowerCase())) return one; }
};

// Everything in a tray becomes part of a profile, or of a new one for each. type: what they are when no profile is given. name: what a new one is called, and
// otherwise it is called as its file, when that says anything. Gives { added: [{ profile, asset }], problems: [{ name, why }] }.
export async function unpackTray(id, { profile = null, type = 'character', name: wished = null } = {}) {
  const { dir, tray } = needTray(id);
  if (profile) needProfile(profile);
  else if (!TYPES.includes(type)) throw fail('Choose a character, vehicle, object or environment.');
  const problems = [];
  const added = [];
  try {
    const known = new Map(tray.files.map((f) => [f.file, f]));
    const { groups, left } = groupFiles(tray.files.map(({ file, name }) => ({ file, name })));
    problems.push(...left);
    for (const group of groups) {
      if (profile && (needProfile(profile).assets?.filter((a) => !a.away).length ?? 0) >= MOST_ASSETS) { problems.push({ name: group.name, why: `One character can have ${MOST_ASSETS} files. Put one aside first.` }); continue; }
      const home = profile ?? createProfile({ type, name: freeName(words(wished, 40) || (saysNothing(group.name) ? MINE[type] : group.name)) }).id;
      const asset = { id: newId().slice(0, 8), kind: group.kind, name: group.name, addedAt: new Date().toISOString() };
      const to = assetDir(home, asset.id);
      try {
        fs.mkdirSync(to, { recursive: true });
        asset.original = group.files.map(({ file, name }, i) => {
          const { bytes, sha256 } = known.get(file);
          const kept = `original-${group.files.length > 1 ? `${String(i + 1).padStart(4, '0')}-` : ''}${safe(name)}`;
          fs.renameSync(file, path.join(to, kept));
          fs.chmodSync(path.join(to, kept), 0o444);
          return { file: kept, name, bytes, sha256 };
        });
        const same = needProfile(home).assets?.find((a) => a.original.length === asset.original.length && a.original.every((o, i) => o.sha256 === asset.original[i].sha256));
        if (same) throw fail(same.away ? 'You have put this one aside before. Bring it back below its card.' : 'This one is there already.');
        await work(asset, to);
        change(home, (p) => { (p.assets ??= []).push(asset); p.tall ??= asset.figure ? tallOf(asset.figure) : USUAL_TALL[p.type]; });
        added.push({ profile: home, asset: asset.id });
      } catch (err) {
        fs.rmSync(to, { recursive: true, force: true });
        if (!profile) fs.rmSync(profileDir(home), { recursive: true, force: true }); // it was only made for this file
        if (!err.status) console.error(err);
        problems.push({ name: group.files[0].name, why: err.status ? err.message : 'This file could not be read. It may be damaged.' });
      }
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  if (!added.length && problems.length === 1) throw fail(problems[0].why);
  return { added, problems };
}
function change(id, edit) {
  const profile = needProfile(id); // read again, because reading a file takes time
  edit(profile);
  return saveProfile(profile);
}

// Reads the original, or what was cut out of it, and makes the working copy. Called again when somebody says that it is something else.
async function work(asset, dir) {
  const from = asset.original.map((o) => path.join(dir, o.file));
  const before = asset.made;
  const name = `made-${Date.now().toString(36)}`;
  const thumb = `thumb-${Date.now().toString(36)}.png`;
  if (asset.kind === 'model') return figureIn(asset, dir); // it is drawn as it is, and its small picture comes from the page
  const cut = asset.cut && path.join(dir, asset.cut.file);
  let one = null;
  if (asset.kind === 'picture' || asset.kind === 'sheet') {
    let found;
    one = cut ?? (asset.upright && path.join(dir, asset.upright));
    if (one) found = await measurePicture(one); else ({ one, found } = await workedWith(asset, dir));
    if (asset.kind === 'picture' && !asset.grid && found.sheet) Object.assign(asset, { kind: 'sheet', grid: found.sheet, guessed: true });
    if (asset.kind === 'picture') {
      const { sheet, turned, ...is } = found;
      for (const key of ['made', 'frames', 'seconds', 'fps', 'loop', 'shown']) delete asset[key];
      Object.assign(asset, is, asset.placed && { foot: asset.placed }, one !== from[0] && { shown: path.basename(one) });
    }
  }
  if (asset.kind !== 'picture') {
    delete asset.way; // of the pictures before
    if (asset.kind !== 'clip') asset.fps ??= 12;
    asset.loop ??= 'again';
    delete asset.shown;
    const how = { dir, name, fps: asset.fps };
    const found = asset.kind === 'sheet' ? await readSheet(one, { ...how, grid: asset.grid }) : asset.kind === 'sequence' && !cut ? await readSequence(from, how) : await readClip(cut ?? from[0], how);
    Object.assign(asset, found, asset.placed && { foot: asset.placed });
  }
  await thumbOf(...(asset.made ? [await oneOf(asset, dir), path.join(dir, thumb)] : [['-i', one], path.join(dir, thumb)]));
  if (asset.made) fs.rmSync(path.join(dir, 'one.png'), { force: true });
  for (const old of [asset.thumb, before?.file, before?.list]) if (old && old !== asset.made?.file && old !== asset.made?.list) fs.rmSync(path.join(dir, old), { force: true });
  asset.thumb = thumb;
}
// Which picture is worked with: the file itself, or a copy, see upright above. Gives { one, found }, found as from measurePicture.
function workedWith(asset, dir) {
  const file = path.join(dir, asset.original[0].file);
  const own = hasOwnColours(file);
  return unpacked(file, async (plain, like) => {
    const found = await measurePicture(plain);
    if (plain === file && !found.turned && !own) return { one: file, found };
    const upright = `${asset.upright ? 'upright-2' : 'upright'}.${found.alpha || ['png', 'webp'].includes(formatOf(file).format) ? 'png' : 'jpg'}`; // the second one: see mendColours
    const one = path.join(dir, upright);
    await convertPicture(plain, one, like);
    Object.assign(asset, { upright }, own && { colours: true });
    return { one, found: await measurePicture(one) };
  });
}
// What is in a 3D file. One that came in parts is put into one file, so the page has one address for it.
function figureIn(asset, dir) {
  const read = (o) => fs.readFileSync(path.join(dir, o.file));
  const [first, ...rest] = asset.original;
  const files = Object.fromEntries(rest.map((o) => [o.name, read(o)]));
  const bytes = read(first);
  const found = readFigure(bytes, { files });
  if (!found.ok) throw fail(found.problem);
  if (formatOf(path.join(dir, first.file)).format === 'gltf') {
    asset.whole = 'whole.glb';
    fs.writeFileSync(path.join(dir, asset.whole), packFigure(bytes, files));
  }
  const { ok, problem, needs, lost, extensions, bones, expressions, ...is } = found;
  asset.figure = { ...is, bones: bones.length, expressions: expressions.slice(0, 80) };
  Object.assign(asset, { box: [0, 0, 1, 1], alpha: true, foot: { x: 0.5, y: 1, from: 0, to: 1 }, width: Math.max(1, Math.round((1000 * is.size.x) / is.size.y)), height: 1000 });
  return undefined;
}
const tallOf = ({ size, metres }) => Math.round(Math.min(40, Math.max(0.02, size.y * metres)) * 100) / 100;
// The picture of a 3D file for the list, as the page has drawn it.
export async function keepThumb(profileId, id, bytes) {
  const dir = assetDir(profileId, needAsset(needProfile(profileId), id).id);
  const [raw, thumb] = [path.join(dir, `drawn-${newId()}`), `thumb-${Date.now().toString(36)}.png`];
  fs.writeFileSync(raw, bytes);
  try {
    if (formatOf(raw).format !== 'png') throw fail('That is not a picture.');
    await thumbOf(['-i', raw], path.join(dir, thumb));
  } finally { fs.rmSync(raw, { force: true }); }
  return change(profileId, (p) => { const a = needAsset(p, id); if (a.thumb) fs.rmSync(path.join(dir, a.thumb), { force: true }); a.thumb = thumb; });
}
// The first picture of a movement, as FFmpeg reads it.
async function oneOf({ made }, dir) {
  const { frames: [[at, bytes]] } = readJson(path.join(dir, made.list));
  const one = Buffer.alloc(bytes);
  const door = fs.openSync(path.join(dir, made.file), 'r');
  try { fs.readSync(door, one, 0, bytes, at); } finally { fs.closeSync(door); }
  fs.writeFileSync(path.join(dir, 'one.png'), one);
  return ['-i', path.join(dir, 'one.png')];
}

// ---------- What somebody says about it ----------
const number = (v, least, most) => { const n = Number(v); return Number.isFinite(n) ? Math.min(most, Math.max(least, n)) : null; };
const words = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export async function changeAsset(profileId, id, wish) {
  await mending.get(id);
  const asset = structuredClone(needAsset(needProfile(profileId), id));
  let again = false;
  if (wish.name !== undefined) asset.name = words(wish.name, 60) || asset.name;
  if (wish.loop !== undefined && LOOPS.includes(wish.loop)) asset.loop = wish.loop;
  const single = ['picture', 'sheet'].includes(asset.kind);
  if (wish.kind !== undefined && wish.kind !== asset.kind) {
    if (!single || !['picture', 'sheet'].includes(wish.kind)) throw fail('This file can only be used as what it is.');
    asset.kind = wish.kind;
    asset.grid ??= { columns: 4, rows: 1, count: 4 };
    again = true;
  }
  if (wish.grid !== undefined && single) {
    const [columns, rows] = [number(wish.grid.columns, 1, 64), number(wish.grid.rows, 1, 64)].map((n) => Math.round(n ?? 1));
    asset.grid = { columns, rows, count: Math.round(number(wish.grid.count || columns * rows, 1, columns * rows)) };
    again = asset.kind === 'sheet';
  }
  if (again) delete asset.guessed;
  if (wish.fps !== undefined && asset.frames) { asset.fps = Math.round((number(wish.fps, 1, 60) ?? 12) * 10) / 10; again = true; }
  if (wish.foot !== undefined) {
    if (wish.foot === null) { delete asset.placed; again = true; } else {
      const [x, y, from, to] = ['x', 'y', 'from', 'to'].map((k) => number(wish.foot[k], 0, 1));
      if (x === null || y === null) throw fail('Say where it touches the ground.');
      asset.placed = { x, y, from: Math.min(from ?? x, x), to: Math.max(to ?? x, x) };
      asset.foot = asset.placed;
    }
  }
  // Where the wheels of a picture are: the middle and how large, both in parts of the picture (r of its height).
  if (wish.wheels !== undefined && asset.kind !== 'model') {
    const wheels = (Array.isArray(wish.wheels) ? wish.wheels : []).slice(0, 4).map((w) => Object.fromEntries([['x', 0, 1], ['y', 0, 1], ['r', 0.005, 0.5]].map(([k, a, b]) => [k, number(w?.[k], a, b)]))).filter((w) => Object.values(w).every((v) => v !== null));
    if (wheels.length) asset.wheels = wheels; else delete asset.wheels;
  }
  // The eyes of a picture that somebody has clicked on, see public/composite/eyes.js.
  if (wish.eyes !== undefined && asset.kind === 'picture') { const eyes = cleanEyes(wish.eyes); if (eyes.length) asset.eyes = eyes; else delete asset.eyes; }
  // Two files that were put together to this one, see public/composite/aboard.js: which ones, and how.
  if (wish.joined !== undefined && asset.kind === 'picture') { const joined = cleanJoined(wish.joined); if (joined) asset.joined = joined; else delete asset.joined; }
  if (again) await work(asset, assetDir(profileId, id));
  if (Object.keys(wish).some((k) => k !== 'name')) asset.changedAt = new Date().toISOString();
  return change(profileId, (p) => { p.assets = p.assets.map((a) => (a.id === id ? asset : a)); });
}
// How the camera of a film moves, as soon as the app has worked it out for a video, see src/composite/follow.js. Nobody has changed anything by that, so
// no video says that there is a newer file.
export function rememberWay(profileId, id, file, way) {
  const asset = listProfiles().find((p) => p.id === profileId)?.assets?.find((a) => a.id === id);
  if (asset?.made?.file !== file) return; // it is another one by now, or gone
  change(profileId, (p) => { needAsset(p, id).way = way; });
}
// How tall it really is, in metres.
export const setTall = (profileId, tall) => change(profileId, (p) => { p.tall = Math.round((number(tall, 0.02, 40) ?? USUAL_TALL[p.type]) * 1000) / 1000; });

// ---------- Without its background ----------
const MOST_STEPS = 12; // so many can be taken back
const cutting = new Set();
const mending = new Map(); // see mendColours. Whoever changes the same file waits until that is done, or one of the two would get lost
// wish: {} the app does it by itself, { inside: true } also inside of it, { taken: [[x, y]] } also these places inside, { keep, away } pictures of
// what somebody has painted over, { back: true } the step before this one, { whole: true } the whole picture again.
export async function cutOut(profileId, id, wish = {}) {
  await mending.get(id);
  const asset = structuredClone(needAsset(needProfile(profileId), id));
  if (asset.kind === 'model') throw fail('A 3D file has no background.');
  if (cutting.has(id)) throw fail('This one is being cut out already.', 409);
  cutting.add(id);
  const dir = assetDir(profileId, id);
  try {
    const now = asset.cut ?? null;
    const steps = asset.cuts ?? [];
    if (wish.back) {
      if (!steps.length) throw fail('This is how it came.');
      [asset.cut, asset.cuts] = [steps.at(-1), steps.slice(0, -1)];
    } else {
      const next = wish.whole ? null : await cutNow(asset, dir, { ...wish, handle: needProfile(profileId).type === 'prop' });
      if (next === undefined) return { profile: needProfile(profileId), help: true };
      [asset.cut, asset.cuts] = [next, [...steps, now].slice(-MOST_STEPS)];
    }
    if (!asset.cut) delete asset.cut;
    if (!asset.cuts.length || (!asset.cut && asset.cuts.every((c) => !c))) delete asset.cuts;
    // Somebody may have taken the picture of a movement for one single picture until now.
    if (asset.kind === 'sheet' && asset.guessed) { asset.kind = 'picture'; delete asset.grid; delete asset.guessed; }
    await work(asset, dir);
    asset.changedAt = new Date().toISOString();
    const saved = change(profileId, (p) => { p.assets = p.assets.map((a) => (a.id === id ? asset : a)); });
    const used = new Set([asset.cut, ...(asset.cuts ?? [])].filter(Boolean).map((c) => c.file));
    for (const file of fs.readdirSync(dir)) if (/^cut-/.test(file) && !used.has(file)) fs.rmSync(path.join(dir, file), { force: true });
    return { profile: saved };
  } finally { cutting.delete(id); }
}
// Gives the next step, or undefined when somebody has to say what belongs to it.
async function cutNow(asset, dir, { inside = null, taken, keep, away, handle = false }) {
  const now = asset.cut;
  const from = asset.original.map((o) => path.join(dir, o.file));
  if (['picture', 'sheet'].includes(asset.kind)) {
    const file = asset.upright ? path.join(dir, asset.upright) : from[0];
    if (keep || away) return cutByMarks(file, dir, { old: now?.file ?? (asset.alpha ? path.basename(file) : null), keep, away });
    const places = [...(now?.taken ?? []), ...(Array.isArray(taken) ? taken : []).map((p) => [number(p?.[0], 0, 1), number(p?.[1], 0, 1)]).filter((p) => p.every((v) => v !== null))].slice(-40);
    const made = await cutPicture(file, dir, { inside, taken: places, handle });
    return made ? { ...made, ...(places.length && { taken: places }) } : undefined;
  }
  if (keep || away) throw fail('Only single pictures can be painted over.');
  const list = path.join(dir, 'cut-list.txt');
  try {
    const made = await cutFilm(asset.kind === 'sequence' ? inARow(from, list, asset.fps ?? 12) : (await openFilm(from[0])).before, dir, { inside, rate: Math.max(1, asset.frames / asset.seconds || 24) });
    if (!made) throw fail('The background of this film is not plain. It works in front of one colour, such as a green or a white wall.');
    return made;
  } finally { fs.rmSync(list, { force: true }); }
}

// Older versions of the app didn't know that a picture can be saved for one certain screen, see screen-colours.js. What they cut out of such a one is duller than
// the picture itself, and so is the copy of a photo that lay on its side. That is put right once, in every step, and was says which file each of them was before. It
// happens only here: a video goes on showing the older one and says so, see showKit. The app does it beside everything else after it was started.
export async function mendColours() {
  for (const { id: profile, assets = [] } of listProfiles()) for (const { id } of assets) {
    mending.set(id, mendOne(profile, id).catch(console.error));
    await mending.get(id);
    mending.delete(id);
  }
}
async function mendOne(profileId, id) {
  const asset = structuredClone(needAsset(needProfile(profileId), id));
  const dir = assetDir(profileId, id);
  const first = path.join(dir, asset.original[0].file);
  if (!['picture', 'sheet'].includes(asset.kind) || asset.colours || cutting.has(id) || !hasOwnColours(first)) return;
  cutting.add(id);
  try {
    const seen = asset.cut || asset.upright; // otherwise the page has shown the file itself until now, in its right colours
    await workedWith(asset, dir);
    const mended = async (cut) => {
      if (!cut) return null;
      const file = cutName('.png');
      await savePlain(path.join(dir, cut.file), path.join(dir, file), { like: first });
      return { ...cut, file, was: cut.file };
    };
    if (asset.cuts) asset.cuts = await Promise.all(asset.cuts.map(mended));
    if (asset.cut) asset.cut = await mended(asset.cut);
    if (seen) asset.changedAt = new Date().toISOString();
    await work(asset, dir);
    change(profileId, (p) => { p.assets = p.assets.map((a) => (a.id === id ? asset : a)); });
  } finally { cutting.delete(id); }
}

// The other way round: a reference picture of the AI becomes a file for scenes. The picture itself stays as it is. One that has been taken before is found
// again, also when somebody has put it aside since. Gives the id of the file.
export async function fromReference(profileId, picture) {
  const profile = needProfile(profileId);
  const file = path.join(profileDir(profileId), path.basename(String(picture)));
  if (!profile.pictures.includes(picture) || !fs.existsSync(file)) throw fail('That picture is not there any more.', 404);
  const sum = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  let id = profile.assets?.find((a) => a.original.length === 1 && a.original[0].sha256 === sum)?.id;
  if (!id) {
    const tray = openTray();
    await layInTray(tray.id, `${profile.name}${profile.pictures.indexOf(picture) ? ` ${profile.pictures.indexOf(picture) + 1}` : ''}.png`, fs.createReadStream(file));
    const { added, problems } = await unpackTray(tray.id, { profile: profileId });
    if (!added.length) throw fail(problems[0]?.why ?? 'That picture could not be read.');
    id = added[0].asset;
  } else if (needAsset(profile, id).away) bringBack(profileId, id);
  change(profileId, (p) => { needAsset(p, id).reference = picture; });
  return id;
}
// Also a reference picture for the AI, on plain grey, because the picture model can't see through anything. The file itself stays as it is.
export async function asReference(profileId, id, target) {
  const asset = needAsset(needProfile(profileId), id);
  const dir = assetDir(profileId, id);
  if (asset.kind === 'model' && !asset.thumb) throw fail('Open it in the library once, so that there is a picture of it.');
  const from = asset.kind === 'model' ? ['-i', path.join(dir, asset.thumb)] : asset.made ? await oneOf(asset, dir) : ['-i', path.join(dir, shownOf(asset))];
  await onGrey(from, target, asset.made ? [0, 0, 1, 1] : asset.box);
  fs.rmSync(path.join(dir, 'one.png'), { force: true });
}

// Nothing is thrown away by one press: it is put aside first, and can be brought back.
export const putAside = (profileId, id) => change(profileId, (p) => { needAsset(p, id).away = new Date().toISOString(); });
export const bringBack = (profileId, id) => change(profileId, (p) => { delete needAsset(p, id).away; });
export function throwAway(profileId, id) {
  if (!needAsset(needProfile(profileId), id).away) throw fail('Put it aside first.');
  const saved = change(profileId, (p) => { p.assets = p.assets.filter((a) => a.id !== id); });
  fs.rmSync(assetDir(profileId, id), { recursive: true, force: true });
  return saved;
}

// Whether the originals are still what they were when they came.
export async function checkOriginals(profileId, id) {
  const asset = needAsset(needProfile(profileId), id);
  const all = await Promise.all(asset.original.map(async ({ file, name, sha256 }) => {
    const from = path.join(assetDir(profileId, id), file);
    if (!fs.existsSync(from)) return { name, same: false };
    const sum = createHash('sha256');
    for await (const chunk of fs.createReadStream(from)) sum.update(chunk);
    return { name, same: sum.digest('hex') === sha256 };
  }));
  return { same: all.every((f) => f.same), files: all };
}

// ---------- In a video ----------
// A video gets its own copy, so changing the library never changes a scene that is finished. On a Mac such a copy takes no room.
export const kitDir = (projectDir, asset) => path.join(projectDir, 'kit', asset);
// A file as a video knows it: whose it is, and how tall that is.
export const asInKit = (profile, { away, cuts, ...asset }) => ({ ...describe(asset), from: { id: profile.id, name: profile.name, type: profile.type }, tall: profile.tall ?? USUAL_TALL[profile.type] });
export function copyAsset(projectDir, profileId, id) {
  const profile = needProfile(profileId);
  const asset = needAsset(profile, id);
  const [from, to] = [assetDir(profileId, id), kitDir(projectDir, id)];
  fs.mkdirSync(to, { recursive: true });
  const wanted = [...(asset.whole ? [asset.whole] : ['picture', 'model'].includes(asset.kind) && !asset.shown ? asset.original.map((o) => o.file) : []), asset.shown, asset.made?.file, asset.made?.list, asset.thumb, ...(asset.speaks ? [asset.original[0].file] : [])].filter(Boolean);
  for (const file of wanted) if (!fs.existsSync(path.join(to, file))) fs.copyFileSync(path.join(from, file), path.join(to, file), fs.constants.COPYFILE_FICLONE);
  const layers = layersFor(asset, to);
  return { ...asInKit(profile, asset), ...(layers && { layers }) };
}
// The two files that somebody in a vehicle was put together of, once more beside their picture, so that whoever sits in it can be turned towards a viewer who
// walks up to them, see public/composite/towards.js. dir: where the picture is kept. Gives { who, in }, each { file, width, height, box }, or null when one of them
// is not in the library any more. Then everybody stays as they are in the picture. When one of them was touched up since then, it is still the picture that it was
// made of, as long as the library has that one: only those two fit together.
export function layersFor(both, dir) {
  const two = both.joined && twoIn(listProfiles(), both);
  if (!two) return null;
  const all = ['who', 'in'].map((part) => {
    const { profile, asset } = two[part];
    if (asset.kind !== 'picture' || !(asset.width > 0 && asset.height > 0)) return null;
    const place = (file) => path.join(assetDir(profile.id, asset.id), file);
    const file = [pictureIn(both, part, asset), shownOf(asset)].find((f) => f && fs.existsSync(place(f)));
    if (!file) return null;
    const kept = `${part}-${file}`;
    if (!fs.existsSync(path.join(dir, kept))) fs.copyFileSync(place(file), path.join(dir, kept), fs.constants.COPYFILE_FICLONE);
    return [part, { file: kept, width: asset.width, height: asset.height, box: asset.box ?? [0, 0, 1, 1] }];
  });
  return all.every(Boolean) ? Object.fromEntries(all) : null;
}

// The files of a video for the page, and which of them have changed in the library since they came into it (newer). touched: the names of those whose cut-out
// was corrected there, so that the video still shows an older picture of them. Of somebody in a vehicle that can be one of the two, or both. paler: only the app
// itself has corrected it, see mendColours. two: what both of them are called, { who, in }, as long as the library has their files.
export function showKit(kit) {
  const library = listProfiles();
  return Object.fromEntries(Object.entries(kit).map(([id, asset]) => {
    const home = library.find((p) => p.id === asset.from?.id);
    const there = home?.assets?.find((a) => a.id === id);
    const two = asset.joined && twoIn(library, asset);
    const touched = two ? touchedUp(library, asset).map((part) => ({ ...two[part], was: pictureIn(asset, part, two[part].asset) }))
      : there?.alpha && there.cut?.file !== asset.cut?.file ? [{ profile: home, asset: there, was: asset.cut?.file }] : [];
    const newer = touched.length > 0 || (there && (there.changedAt ?? null) !== (asset.changedAt ?? null));
    const paler = newer && (touched.length ? touched.every(({ asset: { cut }, was }) => was && cut?.was === was) : Boolean(there.colours && asset.upright && !asset.colours));
    return [id, { ...asset, ...(two && { two: { who: two.who.profile.name, in: two.in.profile.name } }), ...(newer && { newer: true }), ...(touched.length && { touched: touched.map((t) => t.profile.name) }), ...(paler && { paler }) }];
  }));
}

// What the page needs to show one.
export function showAsset(asset, base) {
  const url = (file) => (file ? `${base}/${asset.id}/${file}` : null);
  return {
    ...asset, thumbUrl: url(asset.thumb),
    urls: { original: url(asset.original[0].file), before: url(asset.upright ?? asset.original[0].file), ...((asset.shown ?? asset.whole) && { shown: url(asset.shown ?? asset.whole) }), ...(asset.made && { frames: url(asset.made.file), list: url(asset.made.list) }) },
    bytes: asset.original.reduce((n, o) => n + o.bytes, 0),
  };
}
