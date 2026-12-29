// The files behind the characters, vehicles, objects and environments of the library: what somebody made elsewhere and puts into scenes.
//
// Every file is kept exactly as it came, in a folder of its own, locked and with a checksum, and nothing in the app ever writes to it again.
// Whatever is chosen about it later (that it is a sheet with eight pictures, where its feet are) stands beside it in the profile, and what is
// made from it, see imports.js, can be made again at any time. So everything can still be changed, and nothing is lost by it.
//
// They are kept in profile.assets: { id, kind, name, original: [{ file, name, bytes, sha256 }], width, height, alpha, box, foot, ... }.
//   kind: picture, sheet, sequence, clip or model.   box, foot: in parts of the picture, see measureAlpha in imports.js.
//   grid: of a sheet.   frames, seconds, fps, loop: of what moves.   made: the working copy.   shown: a copy of a picture that not every browser can
//   open.   whole: a 3D file with everything that lay beside it.   figure: what a 3D file can do, see figures3d.js.   wheels: where the wheels of a
//   picture are.   away: since when somebody has put it aside.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { packFigure, readFigure } from './figures3d.js';
import { convertPicture, formatOf, groupFiles, measurePicture, onGrey, readClip, readSequence, readSheet, thumbOf } from './imports.js';
import { createProfile, listProfiles, needProfile, profileDir, saveProfile, TYPES } from './library.js';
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
const freeName = (name) => {
  const taken = new Set(listProfiles().map((p) => p.name.toLowerCase()));
  const base = /\p{L}/u.test(name) && name.toUpperCase() !== 'HERO' ? name : `New ${name}`.trim();
  for (let n = 1; ; n += 1) { const one = n === 1 ? base : `${base.slice(0, 36)} ${n}`; if (!taken.has(one.toLowerCase())) return one; }
};

// Everything in a tray becomes part of a profile, or of a new one for each. type: what they are when no profile is given.
// Gives { added: [{ profile, asset }], problems: [{ name, why }] }.
export async function unpackTray(id, { profile = null, type = 'character' } = {}) {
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
      const home = profile ?? createProfile({ type, name: freeName(group.name) }).id;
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

// Reads the original and makes the working copy. Called again when somebody says that it is something else.
async function work(asset, dir) {
  const from = asset.original.map((o) => path.join(dir, o.file));
  const before = asset.made;
  const name = `made-${Date.now().toString(36)}`;
  const thumb = `thumb-${Date.now().toString(36)}.png`;
  if (asset.kind === 'model') return figureIn(asset, dir); // it is drawn as it is, and its small picture comes from the page
  if (asset.kind === 'picture' || asset.kind === 'sheet') {
    const found = await measurePicture(from[0]);
    if (asset.kind === 'picture' && !asset.grid && found.sheet) Object.assign(asset, { kind: 'sheet', grid: found.sheet, guessed: true });
    if (asset.kind === 'picture') {
      const { sheet, ...is } = found;
      for (const key of ['made', 'frames', 'seconds', 'fps', 'loop']) delete asset[key];
      Object.assign(asset, is, asset.placed && { foot: asset.placed });
      if (formatOf(from[0]).format === 'heic') { asset.shown ??= 'shown.png'; await convertPicture(from[0], path.join(dir, asset.shown)); }
    }
  }
  if (asset.kind !== 'picture') {
    if (asset.kind !== 'clip') asset.fps ??= 12;
    asset.loop ??= 'again';
    const how = { dir, name, fps: asset.fps };
    const found = asset.kind === 'sheet' ? await readSheet(from[0], { ...how, grid: asset.grid }) : asset.kind === 'sequence' ? await readSequence(from, how) : await readClip(from[0], how);
    Object.assign(asset, found, asset.placed && { foot: asset.placed });
  }
  await thumbOf(...(asset.made ? [await oneOf(asset, dir), path.join(dir, thumb)] : [['-i', from[0]], path.join(dir, thumb)]));
  if (asset.made) fs.rmSync(path.join(dir, 'one.png'), { force: true });
  for (const old of [asset.thumb, before?.file, before?.list]) if (old && old !== asset.made?.file && old !== asset.made?.list) fs.rmSync(path.join(dir, old), { force: true });
  asset.thumb = thumb;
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
  if (again) await work(asset, assetDir(profileId, id));
  return change(profileId, (p) => { p.assets = p.assets.map((a) => (a.id === id ? asset : a)); });
}
// How tall it really is, in metres.
export const setTall = (profileId, tall) => change(profileId, (p) => { p.tall = Math.round((number(tall, 0.02, 40) ?? USUAL_TALL[p.type]) * 1000) / 1000; });

// Also a reference picture for the AI, on plain grey, because the picture model can't see through anything. The file itself stays as it is.
export async function asReference(profileId, id, target) {
  const asset = needAsset(needProfile(profileId), id);
  const dir = assetDir(profileId, id);
  if (asset.kind === 'model' && !asset.thumb) throw fail('Open it in the library once, so that there is a picture of it.');
  const from = asset.kind === 'model' ? ['-i', path.join(dir, asset.thumb)] : asset.made ? await oneOf(asset, dir) : ['-i', path.join(dir, asset.original[0].file)];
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
export function copyAsset(projectDir, profileId, id) {
  const profile = needProfile(profileId);
  const { away, ...asset } = needAsset(profile, id);
  const [from, to] = [assetDir(profileId, id), kitDir(projectDir, id)];
  fs.mkdirSync(to, { recursive: true });
  const wanted = [...(asset.whole ? [asset.whole] : ['picture', 'model'].includes(asset.kind) ? asset.original.map((o) => o.file) : []), asset.shown, asset.made?.file, asset.made?.list, asset.thumb].filter(Boolean);
  for (const file of wanted) if (!fs.existsSync(path.join(to, file))) fs.copyFileSync(path.join(from, file), path.join(to, file), fs.constants.COPYFILE_FICLONE);
  return { ...describe(asset), from: { id: profile.id, name: profile.name, type: profile.type }, tall: profile.tall ?? USUAL_TALL[profile.type] };
}

// What the page needs to show one.
export function showAsset(asset, base) {
  const url = (file) => (file ? `${base}/${asset.id}/${file}` : null);
  return {
    ...asset, thumbUrl: url(asset.thumb),
    urls: { original: url(asset.original[0].file), ...((asset.shown ?? asset.whole) && { shown: url(asset.shown ?? asset.whole) }), ...(asset.made && { frames: url(asset.made.file), list: url(asset.made.list) }) },
    bytes: asset.original.reduce((n, o) => n + o.bytes, 0),
  };
}
