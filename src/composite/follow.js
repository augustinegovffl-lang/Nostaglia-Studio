// How the camera of a film moves, worked out once for every film, see scripts/follow_film.py. What comes out is kept with the film: in the video that has
// it, and in the library when it came from there, so the next video knows it at once. What it is good for is in public/composite/along.js.
//
// asset.way: { key, each, takes }. It says nothing about what is seen in the film, only where its camera was. The film itself is never changed.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { horizonIn } from '../../public/composite/along.js';
import { cleanScene, joinFilm } from '../../public/composite/plan.js';
import { output } from '../film.js';
import { narratorPython } from '../local.js';
import { kitDir, rememberWay } from '../shelf.js';
import * as store from '../storage.js';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'scripts', 'follow_film.py');
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const LONG = 20 * 60000; // the longest film that the app takes, on a Mac that has a lot to do

export const canFollow = () => fs.existsSync(narratorPython());
export const isFilmed = (asset) => ['clip', 'sequence'].includes(asset?.kind) && !!asset.made;
// The camera of a scene that gets another background: along with a film, and as it was in front of a picture. Whoever does something there themselves
// keeps their own eyes. same: the camera of another scene in front of the same film, in which somebody may have tipped the ground. empty: nobody stands
// in the scene yet, whose place would have to be found in the film first, see joinFilm in plan.js.
export function cameraFor(asset, camera, { same = null, empty = true } = {}) {
  if (camera.kind === 'you') return camera;
  if (isFilmed(asset)) return { kind: 'film', much: 1, of: empty ? asset.way?.key : undefined, tip: same?.kind === 'film' ? same.tip : undefined };
  return camera.kind === 'film' ? { kind: 'breath', much: 1 } : camera;
}

// list, pictures: the two files of a film, see keepMovement in src/imports.js. horizon: where the ground seems to end in its first picture.
export async function wayOf({ list, pictures, horizon = 0.44, view = null }, { onProgress = () => {}, onChild = () => {} } = {}) {
  let rest = '';
  const listen = (child) => {
    onChild(child);
    child.stdout.on('data', (d) => {
      const lines = (rest + d).split('\n');
      rest = lines.pop().slice(-1e6);
      for (const l of lines) if (/^\{"at": [\d.]+\}$/.test(l)) onProgress(JSON.parse(l).at);
    });
  };
  const said = await output(narratorPython(), ['-I', script], JSON.stringify({ list, pictures, horizon, view }), undefined, listen, { timeoutMs: LONG });
  const { takes } = JSON.parse(said.trim().split('\n').pop());
  // How long each picture is shown. Most films have the same time for all of them.
  const each = JSON.parse(fs.readFileSync(list, 'utf8')).frames.map(([, , s]) => s);
  const same = each.every((s) => Math.abs(s - each[0]) < 1e-4);
  return { key: createHash('sha256').update(JSON.stringify([takes, each])).digest('hex').slice(0, 10), each: same ? each[0] : each, takes };
}

// Only one of them for every film at a time. Whoever asks while it is being worked out gets to know how far it is.
const running = new Map(); // video and file -> { at, done, promise }
function begin(project, asset, { horizon }) {
  const id = `${project.id} ${asset.id}`;
  if (running.has(id)) return running.get(id);
  const job = { at: 0, done: false };
  const ends = horizon !== null && Number.isFinite(Number(horizon)) ? Math.min(1.2, Math.max(-0.2, Number(horizon))) : undefined;
  const dir = kitDir(store.projectDir(project.id), asset.id);
  job.promise = wayOf({ list: path.join(dir, asset.made.list), pictures: path.join(dir, asset.made.file), horizon: ends }, { onProgress: (at) => { job.at = at; } }).then((way) => {
    // The video may have been changed in the meantime, so only this is put into it.
    const now = store.getProject(project.id);
    const kept = now?.kit?.[asset.id];
    if (kept?.made?.file === asset.made.file && now) { kept.way = way; store.saveProject(now); }
    if (asset.from) rememberWay(asset.from.id, asset.id, asset.made.file, way);
    return way;
  }).finally(() => { job.done = true; running.delete(id); });
  job.promise.catch(() => {}); // whoever waits for it hears of it
  running.set(id, job);
  return job;
}
// Starts it, waits a moment, and says how far it is: { at }, or { way } once it is known. The page asks again until then.
export async function followFilm(project, assetId, { horizon, wait = 1500 } = {}) {
  const asset = project.kit?.[assetId];
  if (!isFilmed(asset)) throw fail('Only the camera of a film can be followed.');
  if (asset.way) return { way: asset.way };
  if (!canFollow()) throw fail('A part of the app is missing for this. Run the line that installs the app once more, and it is added.', 409);
  const job = begin(project, asset, { horizon });
  let timer = null;
  try {
    const way = await Promise.race([job.promise, new Promise((resolve) => { timer = setTimeout(resolve, wait, null); })]);
    return way ? { way } : { at: job.at };
  } catch (err) {
    console.error(err);
    throw fail('The app could not work out how the camera of this film moves. The film itself is fine, and your scene stays as it is.');
  } finally {
    clearTimeout(timer);
  }
}
// Before a scene is drawn that goes along with a film, for videos that nobody has opened in the page since. Changes the scene that it is given, and gives
// whether anything is new in it.
export async function withItsFilm(project, scene, { check = () => {}, onProgress = () => {} } = {}) {
  const { background, camera } = scene.composite;
  const asset = project.kit?.[background.asset];
  if (camera.kind !== 'film' || !isFilmed(asset)) return false;
  if (!asset.way && canFollow()) {
    const job = begin(project, asset, { horizon: horizonIn(scene.composite, asset) });
    // Without it the camera stands still, as in the page. So a film that nobody can follow holds up nothing.
    const found = job.promise.then((way) => { asset.way = way; }, (err) => console.error(err));
    while (!job.done) {
      check(); // somebody may have stopped it
      onProgress(job.at);
      await Promise.race([found, new Promise((resolve) => { setTimeout(resolve, 300); })]);
    }
    await found;
  }
  const next = joinFilm(scene.composite, project.kit);
  if (next === scene.composite) return false;
  scene.composite = cleanScene(next);
  return true;
}
