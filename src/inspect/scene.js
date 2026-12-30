// One scene of a film that somebody has set rules for (project.direction), looked at as soon as it is made. Nobody has to wait for the whole film to learn
// that its second scene is wrong:
//   alike    everybody and everything of somebody's own next to the picture that they gave, twice a second, see src/sight/alike.js
//   glance   whether the one look to the side can really be seen in the clip
//   joins    whether the clip begins with the picture on which the one before ended
//   and every rule that the scene breaks already as it was put together, see direction.js
// What was measured is kept with the clip itself, so a scene that is made again has to be looked at again. It says where to look, and never says yes.
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { cleanScene, planOf } from '../../public/composite/plan.js';
import { secondsOf } from '../composite/film.js';
import { quiet } from '../film.js';
import { currentClip, mediaDir } from '../media.js';
import { stateOf } from '../review.js';
import { looksIn, readAlike } from '../sight/alike.js';
import { givenIn } from '../sight/given.js';
import { canMeasure, measure, readNumbers } from '../sight/index.js';
import * as store from '../storage.js';
import { FFMPEG } from '../video.js';
import { checkDirection, directionOf, glancesIn } from './direction.js';

const once = (n) => Math.round(n * 10) / 10;
const STATE = { same: 'fine', changed: 'found', unsure: 'open', ok: 'fine', found: 'found' };

// ---------- Where two scenes meet ----------
// The film has no cuts, so a scene has to begin with the picture on which the one before ended. Both are made small and grey, and the middle of one is laid
// over the other, because the viewer may be walking or turning their head just then. 1: the same picture. Counted on scenes that the app drew: two pictures
// that follow each other in the same scene, and the end of one scene next to the beginning of another place.
const SMALL = { wide: 45, high: 80, left: 7, top: 12 };
export const MEETS = { same: 0.8, other: 0.6 };
async function smallPicture(file, { end = false } = {}) {
  const { wide, high } = SMALL;
  const { stdout } = await promisify(execFile)(FFMPEG(), [...quiet, ...(end ? ['-sseof', '-0.5'] : []), '-i', file, '-vf', `scale=${wide}:${high}:flags=area,format=gray`, ...(end ? [] : ['-frames:v', '1']), '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 1e7, timeout: 60000 });
  if (stdout.length < wide * high) throw new Error('This clip has no pictures.');
  return stdout.subarray(stdout.length - wide * high);
}
// How well the middle of b fits somewhere in a, from -1 to 1.
export function fitsOver(a, b) {
  const { wide, high, left, top } = SMALL;
  const [w, h] = [wide - 2 * left, high - 2 * top];
  const part = new Float64Array(w * h);
  let sum = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { part[y * w + x] = b[(y + top) * wide + x + left]; sum += part[y * w + x]; }
  const usual = sum / part.length;
  let own = 0;
  for (let i = 0; i < part.length; i += 1) { part[i] -= usual; own += part[i] ** 2; }
  let best = -1;
  for (let down = 0; down <= 2 * top; down += 1) for (let across = 0; across <= 2 * left; across += 1) {
    let [s, ss, both] = [0, 0, 0];
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const v = a[(y + down) * wide + x + across]; s += v; ss += v * v; both += v * part[y * w + x]; }
    const spread = ss - (s * s) / part.length;
    if (spread > 1 && own > 1) best = Math.max(best, both / Math.sqrt(spread * own));
  }
  return best;
}
export const meets = async (before, now) => { const [a, b] = await Promise.all([smallPicture(before, { end: true }), smallPicture(now)]); return fitsOver(a, b); };

// ---------- One scene ----------
// Looks at the clip of a scene as it is now and keeps what came out with it: [{ id, state: 'found' | 'fine' | 'open', text, at }]. Gives these rows, or null when
// there is no clip that fits the scene.
export async function checkScene(project, sceneId, { onChild } = {}) {
  const direction = directionOf(project);
  const i = project.scenes.findIndex((s) => s.id === sceneId);
  const scene = project.scenes[i];
  const clip = scene && currentClip(project, scene);
  if (!clip) return null;
  const at = (one) => path.join(mediaDir(project.id), one.file);
  const rows = [];
  if (scene.composite && canMeasure()) {
    const seconds = secondsOf(scene);
    const alike = givenIn(project, [{ scene, from: 0, to: seconds }]);
    const all = alike ? (await measure([{ id: scene.id, file: at(clip), seconds, faces: false, alike }], { onChild })).get(scene.id).alike ?? [] : [];
    const read = all.map((one) => ({ one, r: readAlike(one, { still: one.asset === direction?.driver }) }));
    rows.push(...read.map(({ r }) => ({ id: 'alike', state: STATE[r.state], text: r.text, at: r.at })));
    // The one look to the side, when it is played here.
    const should = direction ? glancesIn(project, scene) : [];
    const mine = read.find(({ one }) => one.asset === direction?.driver);
    const seen = mine && looksIn(mine.one);
    if (should.length || seen?.length) {
      if (!seen) rows.push({ id: 'glance', state: 'open', text: `The eyes are too small in the picture to see whether ${mine?.one.name ?? 'the driver'} looks to the side. Look at it yourself.`, at: once(should[0].from) });
      else if (seen.length === should.length) rows.push({ id: 'glance', state: 'fine', text: `${mine.one.name} looks to the side from ${once(seen[0].from)} to ${once(seen[0].to)} seconds, and then forward again.`, at: once(seen[0].from) });
      else rows.push({ id: 'glance', state: 'found', text: seen.length > should.length ? `${mine.one.name} looks to the side at ${once(seen.at(-1).from)} seconds, and that is not in the scene.` : `The look to the side can't be seen in the clip.`, at: once(seen.at(-1)?.from ?? should[0].from) });
    }
  } else if (clip.sight) {
    // The video AI has filmed it, and that clip was measured right after it.
    rows.push(...readNumbers(clip.sight).filter((r) => ['alike', 'twice', 'stranger', 'gone', 'who'].includes(r.what)).map((r) => ({ id: r.what === 'alike' ? 'alike' : 'who', state: STATE[r.state] ?? 'open', text: r.text, at: r.at })));
  }
  const last = i > 0 ? currentClip(project, project.scenes[i - 1]) : null;
  if (last) {
    const fits = await meets(at(last), at(clip));
    rows.push(fits >= MEETS.same ? { id: 'joins', state: 'fine', text: `It begins with the picture on which scene ${i} ended.`, at: 0 }
      : { id: 'joins', state: fits < MEETS.other ? 'found' : 'open', text: fits < MEETS.other ? `It doesn't begin with the picture on which scene ${i} ended, so there is a cut between them.` : `Look at the place where scene ${i} goes over into this one. The app can't tell whether it jumps.`, at: 0 });
  }
  // The clip may have been made again meanwhile, and then this is about another one.
  const now = store.getProject(project.id);
  const same = now?.media?.[sceneId]?.clips?.find((v) => v.file === clip.file);
  if (same) { same.beside = { at: new Date().toISOString(), rows }; store.saveProject(now); }
  return rows;
}

// How far every scene of the film is, for whoever makes them one after the other: [{ scene, n, name, state, file, checked, rows, note }]. state:
//   new      not made yet                 changed   made, and changed since then
//   look     made, and it waits for a yes          kept   somebody has said yes to exactly this clip          wrong   somebody has said what is wrong
// checked: when it was looked at, or null. rows: what was measured then, and every rule that the scene breaks as it stands in the plan.
export function scenesNow(project) {
  const broken = (checkDirection(project)?.rules ?? []).filter((r) => r.state === 'found').flatMap((r) => r.items.filter((x) => x.scene).map((x) => ({ id: r.id, state: 'found', text: x.text, at: null, scene: x.scene })));
  return project.scenes.map((scene, i) => {
    const clip = currentClip(project, scene);
    const said = stateOf(project, scene).state;
    const rows = [...broken.filter((r) => r.scene === scene.id).map(({ scene: _, ...r }) => r), ...(clip?.beside?.rows ?? [])];
    return {
      scene: scene.id, n: i + 1, name: scene.title || `Scene ${i + 1}`, state: !clip ? (project.media?.[scene.id]?.clips?.length ? 'changed' : 'new') : said === 'kept' ? 'kept' : said === 'wrong' ? 'wrong' : 'look',
      file: clip?.file ?? null, checked: clip?.beside?.at ?? null, rows, seconds: scene.composite ? planOf(project, cleanScene(scene.composite)).seconds : scene.durationSec,
    };
  });
}
