// Where two scenes of a film without cuts meet. The second one has to begin with the picture on which the first one ended. How far the picture jumps there is
// told from the difference between the two, against how steep the lines are at that spot: next to a steep line a small way makes a large difference, and where
// there is no line at all nothing can be told. When the viewer is walking just then, or turning their head, everything moves from one picture to the next
// anyway. So the way that it moves inside of the two scenes is taken off.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { quiet } from '../film.js';
import { FFMPEG } from '../video.js';

const SIZE = { wide: 180, high: 320, tile: 20 };
const LINES = 0.9; // so steep a tile has to be on average, in steps of grey from one point to the next, to tell anything
const ENOUGH = 12; // tiles that can tell something, or nothing is said
const MOST = 0.9; // the way that nine of ten tiles stay below: a leaf in the wind moves by itself, and a car that jumps moves many of them
// jump: in thousandths of the width of the picture. light: steps of 255. Fine up to the first number, wrong from the second one on, and in between somebody has
// to look. Counted on the six joints of a first-person film of own shapes (at the window, getting out, walking, picking up, pouring, driving off): right ones
// come to 0.6 and 0.2 at most. Of 92 wrong ones that can be seen at all (10 cm closer, 2 degrees aside, another lens, somebody moved, larger, darker or gone)
// 88 were found, 3 were left to a person and 1 was missed, a vehicle far away that got a little darker. At seven joints of a real film it was 0.2 and 0.9 at most.
export const LIMITS = { jump: [2, 6], light: [2, 3] };

// The last pictures of a clip, or its first ones, small.
async function pictures(file, { end = false, count = 3 } = {}) {
  const { wide, high } = SIZE;
  const { stdout } = await promisify(execFile)(FFMPEG(), [...quiet, ...(end ? ['-sseof', '-0.5'] : []), '-i', file, '-vf', `scale=${wide}:${high}:flags=area,format=rgb24`, ...(end ? [] : ['-frames:v', String(count)]), '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 256 * 1024 * 1024 });
  const one = wide * high * 3;
  const all = Array.from({ length: Math.floor(stdout.length / one) }, (_, i) => stdout.subarray(i * one, (i + 1) * one));
  if (!all.length) throw new Error('This clip has no pictures.');
  return end ? all.slice(-count) : all;
}
// Grey, and a little softer, so that also less than one point can be told.
function greyOf(rgb) {
  const { wide, high } = SIZE;
  const [grey, across, soft] = [0, 0, 0].map(() => new Float32Array(wide * high));
  for (let i = 0; i < grey.length; i += 1) grey[i] = (2 * rgb[3 * i] + 5 * rgb[3 * i + 1] + rgb[3 * i + 2]) / 8;
  for (let y = 0; y < high; y += 1) for (let x = 0; x < wide; x += 1) { const i = y * wide + x; across[i] = (grey[x ? i - 1 : i] + 2 * grey[i] + grey[x < wide - 1 ? i + 1 : i]) / 4; }
  for (let y = 0; y < high; y += 1) for (let x = 0; x < wide; x += 1) { const i = y * wide + x; soft[i] = (across[y ? i - wide : i] + 2 * across[i] + across[y < high - 1 ? i + wide : i]) / 4; }
  return soft;
}
// How far everything has moved from one picture to the other, in thousandths of the width, or null when there is hardly a line in them.
export function wayBetween(one, two) {
  const { wide, high, tile } = SIZE;
  const [a, b] = [greyOf(one), greyOf(two)];
  const ways = [];
  for (let top = 0; top + tile <= high; top += tile) for (let left = 0; left + tile <= wide; left += tile) {
    let [usual, lines, apart] = [0, 0, 0];
    for (let y = top; y < top + tile; y += 1) for (let x = left; x < left + tile; x += 1) usual += a[y * wide + x] - b[y * wide + x];
    usual /= tile * tile;
    for (let y = top; y < top + tile; y += 1) for (let x = left; x < left + tile; x += 1) {
      const i = y * wide + x;
      const steep = (p, q) => (a[p] + b[p] - a[q] - b[q]) / 4;
      lines += Math.hypot(steep(x < wide - 1 ? i + 1 : i, x ? i - 1 : i), steep(y < high - 1 ? i + wide : i, y ? i - wide : i));
      apart += Math.abs(a[i] - b[i] - usual);
    }
    if (lines / (tile * tile) >= LINES) ways.push(apart / lines);
  }
  if (ways.length < ENOUGH) return null;
  ways.sort((x, y) => x - y);
  return (ways[Math.min(ways.length - 1, Math.floor(ways.length * MOST))] / wide) * 1000;
}
// How much brighter or darker one of the three colours has become, of 255, in all but the twentieth part of the picture that changes most.
export function lightBetween(one, two) {
  const { wide, high, tile } = SIZE;
  const all = [];
  for (let top = 0; top + tile <= high; top += tile) for (let left = 0; left + tile <= wide; left += tile) {
    const sums = [0, 0, 0];
    for (let y = top; y < top + tile; y += 1) for (let x = left; x < left + tile; x += 1) for (let c = 0; c < 3; c += 1) { const i = 3 * (y * wide + x) + c; sums[c] += one[i] - two[i]; }
    all.push(Math.max(...sums.map(Math.abs)) / (tile * tile));
  }
  all.sort((x, y) => x - y);
  return all[Math.floor(all.length * 0.95)];
}
const within = (all, way) => Math.max(0, ...all.slice(1).map((p, i) => way(all[i], p) ?? 0));

// before, now: the last pictures of one scene and the first ones of the next. Gives { state: 'fine' | 'found' | 'open', jump, light }.
export function joint(before, now) {
  const [way, light] = [wayBetween, lightBetween].map((how) => { const at = how(before.at(-1), now[0]); return at === null ? null : Math.max(0, at - Math.max(within(before, how), within(now, how))); });
  const state = way === null ? 'open' : way >= LIMITS.jump[1] || light >= LIMITS.light[1] ? 'found' : way > LIMITS.jump[0] || light > LIMITS.light[0] ? 'open' : 'fine';
  return { state, jump: way, light };
}
// The same for two clips.
export async function meets(before, now) { const [a, b] = await Promise.all([pictures(before, { end: true }), pictures(now)]); return joint(a, b); }
