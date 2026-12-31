// Where two scenes of a film without cuts meet. The second one has to begin with the picture on which the first one ended. How far the picture jumps there is
// told from the difference between the two, against how steep the lines are at that spot: next to a steep line a small way makes a large difference, and where
// there is no line at all nothing can be told. When the viewer is walking just then, or turning their head, everything moves from one picture to the next
// anyway. So the way that it moves inside of the two scenes is taken off.
//
// That says how much is different, and not yet why. Grass that an update has made clearer is different as well, and doesn't jump. A head that lies somewhere else is
// only a small part of the picture. So where everything stands still it is also looked for the step that every tile has made, see stepsBetween().
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { quiet } from '../film.js';
import { FFMPEG } from '../video.js';

const SIZE = { wide: 180, high: 320, tile: 20 };
const LINES = 0.9; // so steep a tile has to be on average, in steps of grey from one point to the next, to tell anything
const ENOUGH = 12; // tiles that can tell something, or nothing is said
const MOST = 0.9; // the way that nine of ten tiles stay below: a leaf in the wind moves by itself, and a car that jumps moves many of them
const TOLD = 0.5; // so much of what is different in a tile has to be gone after its step, or it hasn't moved but looks different
const FEW = 4; // tiles that have moved are a jump from so many on
const STRAIGHT = 0.05; // of the lines across it: with less than that there is only one straight line in a tile, and how far it went along itself nobody can see
// jump: in thousandths of the width of the picture. light: steps of 255. Fine up to the first number, wrong from the second one on, and in between somebody has
// to look. Counted on the six joints of a first-person film of own shapes (at the window, getting out, walking, picking up, pouring, driving off): right ones
// come to 0.6 and 0.2 at most. Of 92 wrong ones that can be seen at all (10 cm closer, 2 degrees aside, another lens, somebody moved, larger, darker or gone)
// 88 were found, 3 were left to a person and 1 was missed, a vehicle far away that got a little darker. At seven joints of a real film it was 0.2 and 0.9 at most.
// Then 120 smaller ones were put into drawn pictures of five joints: everything, or only a part as large as a head, 3 to 12 points of 1080 aside, or up to 1.5 % closer
// by, with the same grass and with grass that an update had made clearer. 118 are named, and 78 without the steps of single tiles. At 159 joints where nothing was
// wrong nothing is said.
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
// The step that every tile has made from one picture to the other: [{ way, told, apart }] with way in thousandths of the width, told from 0 to 1, how much of the
// difference is gone with it, and apart, the way that wayBetween() sees in this tile. null for a tile without lines. Something that lies somewhere else is explained by
// its step nearly completely, and blades of grass that are only lighter or darker want a step in every direction at once. Good for small steps, up to a point or two
// of the small pictures.
export function stepsBetween(one, two) {
  const { wide, high, tile } = SIZE;
  const [a, b] = [greyOf(one), greyOf(two)];
  const steps = [];
  for (let top = 0; top + tile <= high; top += tile) for (let left = 0; left + tile <= wide; left += tile) {
    let [usual, lines, xx, xy, yy, xd, yd, all, sum] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let y = top; y < top + tile; y += 1) for (let x = left; x < left + tile; x += 1) usual += a[y * wide + x] - b[y * wide + x];
    usual /= tile * tile;
    for (let y = top; y < top + tile; y += 1) for (let x = left; x < left + tile; x += 1) {
      const i = y * wide + x;
      const steep = (p, q, far) => (a[p] + b[p] - a[q] - b[q]) / (2 * far);
      const across = steep(x < wide - 1 ? i + 1 : i, x ? i - 1 : i, x && x < wide - 1 ? 2 : 1);
      const down = steep(y < high - 1 ? i + wide : i, y ? i - wide : i, y && y < high - 1 ? 2 : 1);
      const apart = a[i] - b[i] - usual;
      lines += Math.hypot(across, down);
      xx += across * across; xy += across * down; yy += down * down; xd += across * apart; yd += down * apart; all += apart * apart; sum += Math.abs(apart);
    }
    if (lines / (tile * tile) < LINES) { steps.push(null); continue; }
    // The two directions in which the lines of this tile are the steepest and the least steep, and how far it went in each of them.
    const turn = Math.atan2(2 * xy, xx - yy) / 2;
    const went = [turn, turn + Math.PI / 2].map((t) => { const [c, d] = [Math.cos(t), Math.sin(t)]; return { lines: c * c * xx + 2 * c * d * xy + d * d * yy, by: c * xd + d * yd }; });
    const seen = went.filter((w) => w.lines > STRAIGHT * went[0].lines);
    steps.push({ way: (Math.hypot(...seen.map((w) => w.by / w.lines)) / wide) * 1000, told: all ? seen.reduce((n, w) => n + (w.by * w.by) / w.lines, 0) / all : 0, apart: (sum / lines / wide) * 1000 });
  }
  return steps;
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

// before, now: the last pictures of one scene and the first ones of the next. Gives { state: 'fine' | 'found' | 'open', what, jump, light }.
// what: 'jump' when something lies or may lie somewhere else, 'light' when only that may have changed, and 'drawn' when it is fine because everything lies where it
// was, and only looks a little different. In the finished film one goes over into the other softly then, see src/animate/soft.js.
export function joint(before, now) {
  const [way, light] = [wayBetween, lightBetween].map((how) => { const at = how(before.at(-1), now[0]); return at === null ? null : Math.max(0, at - Math.max(within(before, how), within(now, how))); });
  if (way === null) return { state: 'open', what: null, jump: way, light };
  // Only tiles that stand still in both scenes tell what jumps between them, and only when that is most of the picture.
  const own = [before, now].flatMap((all) => all.slice(1).map((p, i) => stepsBetween(all[i], p)));
  const most = (i, what) => Math.max(0, ...own.map((o) => o[i]?.[what] ?? 0));
  const all = stepsBetween(before.at(-1), now[0]).map((s, i) => s && { ...s, moves: most(i, 'way'), more: s.apart - most(i, 'apart') }).filter(Boolean);
  const still = all.filter((s) => s.moves <= LIMITS.jump[0]);
  const known = still.length >= Math.max(ENOUGH, all.length / 2);
  const ways = (list) => list.map((s) => s.way).sort((x, y) => x - y);
  const moved = known ? ways(still.filter((s) => s.way - s.moves > LIMITS.jump[0] && s.told > TOLD)) : [];
  const odd = known ? still.filter((s) => s.more >= LIMITS.jump[1]).length : 0; // so different that somebody may have gone there
  const far = Math.max(way, moved.length >= FEW ? moved[Math.floor(moved.length / 2)] : 0);
  const [jumps, bright] = [far / LIMITS.jump[1], light / LIMITS.light[1]];
  if (far <= LIMITS.jump[0] && light <= LIMITS.light[0] && odd < FEW) return { state: 'fine', what: null, jump: far, light };
  // Nothing lies anywhere else, however different it looks.
  const stands = known && !odd && moved.length < FEW && ways(still)[Math.floor(still.length * MOST)] <= LIMITS.jump[0];
  if (stands && jumps < 1 && light <= LIMITS.light[0]) return { state: 'fine', what: 'drawn', jump: far, light };
  return { state: jumps >= 1 || bright >= 1 ? 'found' : 'open', what: !stands && (jumps >= 1 || jumps >= bright || odd >= FEW) ? 'jump' : 'light', jump: far, light };
}
// The same for two clips.
export async function meets(before, now) { const [a, b] = await Promise.all([pictures(before, { end: true }), pictures(now)]); return joint(a, b); }
