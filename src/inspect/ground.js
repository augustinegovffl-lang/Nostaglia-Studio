// Whether the ground stays where it is. Blades of grass move in the wind, and the soil under them never does. In a film in which the wind took both along the whole
// meadow shook, and nothing in the app had noticed.
//
// The app knows where the viewer stands and looks at every moment, so it knows where every spot of the ground has to be in the picture. It takes two pictures of a
// clip that are less than a second apart, lays small parts of the ground out of the second one over the first, as the viewer has moved in between, and looks how far
// each of them still lies beside itself. What stands still lies on itself. Where many parts lie somewhere else, the ground itself has moved.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { boxOf } from '../animate/knows.js';
import { rootedAt } from '../../public/composite/seen.js';
import { toGroundFrom, toPictureFrom } from '../../public/composite/moves.js';
import { CAR } from '../../public/composite/car/measures.js';
import { carAt, eyesOf, isYou } from '../../public/composite/you.js';
import { probe, quiet } from '../film.js';
import { FFMPEG } from '../video.js';

const LATER = [0.35, 0.7]; // seconds: with one of them alone a gust that comes and goes in between would not be noticed
const NEAR = [1.1, 8]; // metres. Closer are the viewer's own shoes, and further away a few centimetres are less than a point of the picture
const BUSY = ['take', 'pour', 'give', 'open', 'shut']; // hands are in the way then
const WIDE = 540; // points across are enough
const PART = 0.09; // of the width, one part of the ground
const AROUND = 0.03; // of the width, so far beside itself it is looked for
const FAST = 0.45; // widths of the picture in a second. A spot that goes by faster than that is smeared
const GROWS = 1.35; // a spot that comes closer by more than that doesn't look like itself any more
const LIKE = 0.6; // so much a part has to look like itself, from 0 to 1, or nothing is known about it
const MIRROR = 0.18; // metres from the middle of the side mirror, see scripts/car/parts.mjs
const NODES = 5; // in so many steps from side to side it is worked out where a part lies in the second picture, and in between it is a straight line
// A part counts as moved from so many points of a picture that is 1080 wide, and the ground as moved with so many parts, which are such a share of all. With less than
// enough parts at once nothing is said. Measured in the seven scenes of a film: where the soil stands still, a quarter of the parts lay at most 0.8 points beside
// themselves, right before the viewer's own feet, and 0.1 to 0.4 everywhere else. With the wind that took the soil along it were 1.5 to 8.
export const LIMITS = { moved: 1.5, parts: 6, share: 0.25, enough: 12 };

const once = (n) => Math.round(n * 10) / 10;
const RAD = Math.PI / 180;
// Whether the viewer's own car, its side mirror or its open door is between their eyes and a spot of the ground. car: from carAt(). Only its window can be seen through.
export function carHides(car, view, e, { side, far }) {
  if (!car?.near) return false;
  const into = (x, y, z) => [(x - car.at[0]) / (car.mirrored ? -car.size : car.size), (y - car.at[1]) / car.size, (z - car.at[2]) / car.size]; // into its own space, see measures.js
  const [a, b] = [into(e.x ?? 0, view.eye + (e.y ?? 0), -(e.z ?? 0)), into(side, 0, -far)];
  const [dx, dy, dz] = b.map((v, i) => v - a[i]);
  if (b[2] > -0.15) return true; // it is below the car
  if (a[2] > 0) { // they sit in it, and look out through the hole that the door closes
    const k = -a[2] / dz;
    const [x, y] = [a[0] + k * dx, a[1] + k * dy];
    if (x < CAR.hinge[0] + 0.05 || x > CAR.latch - 0.05 || y < CAR.sill + 0.05) return true;
  }
  // The side mirror goes with the door, and all of it fits into a ball. How near the line of sight comes to its middle.
  const [c, s] = [Math.cos(car.open * RAD), -Math.sin(car.open * RAD)];
  const [mx, mz] = [CAR.mirror.at[0] - CAR.hinge[0], CAR.mirror.at[2] - CAR.hinge[1]];
  const [x, y, z] = [CAR.hinge[0] + c * mx - s * mz - a[0], CAR.mirror.at[1] - a[1], CAR.hinge[1] + s * mx + c * mz - a[2]];
  const there = Math.max(0, Math.min(1, (x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz)));
  if (Math.hypot(x - there * dx, y - there * dy, z - there * dz) < MIRROR) return true;
  // The door turns around its hinge. Where the line of sight goes through the plane of it: so far along it, and so high.
  const [hx, hz] = [a[0] - CAR.hinge[0], a[2] - CAR.hinge[1]];
  const across = c * dz - s * dx;
  if (Math.abs(across) < 1e-6) return true;
  const k = (s * hx - c * hz) / across;
  const [along, up] = [c * (hx + k * dx) + s * (hz + k * dz), a[1] + k * dy];
  if (k < 0 || k > 1 || along < -0.12 || along > CAR.latch - CAR.hinge[0] + 0.15 || up < CAR.ground || up > 0.72) return false;
  const [low, highL, highR, right] = CAR.window.map(([x]) => x - CAR.hinge[0]);
  const part = up / CAR.window[1][1];
  return up < 0.05 || part > 0.95 || along < low + (highL - low) * part + 0.05 || along > right + (highR - right) * part - 0.05;
}
// The moments of a scene in which the ground can be told: [{ from, to, parts: [{ x, y, far }] }]. x and y: the middle of a part in the first picture, from 0 to 1,
// and far: how many metres away it is. most: no more moments than that, and those in which the most ground is seen.
export function momentsIn(plan, { aspect = 9 / 16, most = 8 } = {}) {
  if (!isYou(plan) || !plan.background) return [];
  const busy = plan.you.does.filter((d) => BUSY.includes(d.what));
  const [half, high] = [PART / 2, (PART / 2) * aspect];
  const [beside, below] = [half + AROUND, high + AROUND * aspect];
  const all = [];
  for (let from = 0; from < plan.seconds; from += 0.125) for (const later of LATER) {
    const to = from + later;
    if (to > plan.seconds - 0.05 || busy.some((d) => d.from < to + 0.1 && d.to > from - 0.3)) continue;
    const [e, f, soon, before] = [from, to, from + 0.02, to - 0.02].map((t) => eyesOf(plan, t));
    const inTheWay = [[from, e], [to, f]].map(([t]) => [...plan.things.map((x) => boxOf(plan, x, t)), ...rootedAt(plan, t, aspect).map((r) => r.edges)].filter(Boolean));
    const cars = [from, to].map((t) => carAt(plan, t));
    const covered = (boxes, x, y) => boxes.some((b) => x + beside > b.left && x - beside < b.right && y + below > b.top && y - below < b.bottom);
    const parts = [];
    for (let y = 1 - below; y > below; y -= 2 * high) for (let x = beside; x < 1 - beside; x += 2 * half) {
      const g = toGroundFrom(plan.view, e, x, y, aspect);
      const far = Math.hypot(g.side - (e.x ?? 0), g.far - (e.z ?? 0));
      if (far < NEAR[0] || far > NEAR[1]) continue;
      const seen = (eyes, spot = g) => toPictureFrom(plan.view, eyes, { ...spot, above: 0 }, aspect);
      const p = seen(f);
      if (p.x < beside || p.x > 1 - beside || p.y < below || p.y > 1 - below || covered(inTheWay[0], x, y) || covered(inTheWay[1], p.x, p.y)) continue;
      // Not only its middle: all of it has to be ground.
      if (cars.some((car) => car?.near) && [-1, 1].some((i) => [-1, 1].some((j) => { const at = toGroundFrom(plan.view, e, x + i * beside, y + j * below, aspect); return carHides(cars[0], plan.view, e, at) || carHides(cars[1], plan.view, f, at); }))) continue;
      const speed = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) / aspect) / 0.02;
      if (speed(seen(soon), { x, y }) > FAST || speed(seen(before), p) > FAST) continue;
      const right = seen(f, toGroundFrom(plan.view, e, x + 0.01, y, aspect));
      const down = seen(f, toGroundFrom(plan.view, e, x, y + 0.01 * aspect, aspect));
      const [grows, longer] = [right, down].map((q) => Math.hypot(q.x - p.x, (q.y - p.y) / aspect) / 0.01);
      if ([grows, longer].some((k) => k > GROWS || k < 1 / GROWS)) continue;
      parts.push({ x, y, far });
    }
    if (parts.length >= LIMITS.enough) all.push({ from, to, parts });
  }
  if (all.length <= most) return all;
  // One out of every stretch of the scene, the one that shows the most.
  return Array.from({ length: most }, (_, i) => all.filter((m) => Math.floor((m.from / plan.seconds) * most) === i).sort((a, b) => b.parts.length - a.parts.length)[0]).filter(Boolean);
}

// How far a part lies beside itself: { dx, dy, like } in points, or null when there is nothing in it that could be found again. of: the part itself, size points
// wide and high, over: what lies there in the other picture, with so many points more all around. like: from 0 to 1, how much it looks like itself.
export function besideItself(of, over, size, around) {
  const wide = size + 2 * around;
  const part = new Float32Array(size * size);
  const mean = of.reduce((n, v) => n + v, 0) / part.length;
  let own = 0;
  for (let i = 0; i < part.length; i += 1) { part[i] = of[i] - mean; own += part[i] * part[i]; }
  if (own / part.length < 2) return null; // dark, or without anything in it
  const known = new Map();
  const like = (u, v) => {
    const key = (v + around) * wide + u + around;
    if (!known.has(key)) {
      let [s, ss, st] = [0, 0, 0];
      for (let j = 0, m = 0; j < size; j += 1) for (let i = 0, k = key + j * wide; i < size; i += 1, k += 1, m += 1) { const w = over[k]; s += w; ss += w * w; st += w * part[m]; }
      const other = ss - (s * s) / part.length;
      known.set(key, other > 0 ? st / Math.sqrt(own * other) : -1);
    }
    return known.get(key);
  };
  let best = { u: 0, v: 0, is: like(0, 0) };
  const look = (u, v) => { if (Math.abs(u) <= around && Math.abs(v) <= around && like(u, v) > best.is) best = { u, v, is: like(u, v) }; };
  for (let v = -around; v <= around; v += 2) for (let u = -around; u <= around; u += 2) look(u, v);
  const { u: mu, v: mv } = best;
  for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) look(mu + i, mv + j);
  if (Math.abs(best.u) >= around || Math.abs(best.v) >= around) return null;
  const between = (l, m, r) => { const d = l - 2 * m + r; return d < 0 ? Math.max(-0.5, Math.min(0.5, (l - r) / (2 * d))) : 0; }; // where the top lies between two points
  return { dx: best.u + between(like(best.u - 1, best.v), best.is, like(best.u + 1, best.v)), dy: best.v + between(like(best.u, best.v - 1), best.is, like(best.u, best.v + 1)), like: best.is };
}

// Some pictures of a clip in grey, by their numbers: { high, get(n) }.
async function greys(file, numbers, wide, onChild) {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  const work = promisify(execFile)(FFMPEG(), [...quiet, '-i', file, '-map', '0:v:0', '-vf', `select='${sorted.map((n) => `eq(n,${n})`).join('+')}',scale=${wide}:-2:flags=area,format=gray`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 2 ** 30 });
  onChild(work.child);
  const { stdout } = await work;
  const size = stdout.length / sorted.length;
  return Number.isInteger(size / wide) ? { high: size / wide, get: (n) => stdout.subarray(sorted.indexOf(n) * size, (sorted.indexOf(n) + 1) * size) } : null;
}

// Looks at the clip of one scene. Gives null when there is no moment in which it can be told, or { at, moved, of, points, moments }: the moment in which most of
// the ground has moved, how many parts of how many, how far in points of a picture that is 1080 wide, and how many moments were looked at.
export async function groundIn(plan, file, { onChild = () => {}, aspect = 9 / 16, all = false } = {}) {
  const moments = momentsIn(plan, { aspect });
  if (!moments.length) return null;
  const { width, fps, seconds } = await probe(file);
  if (!fps || width < 300) return null; // too small to see single blades in it
  const wide = 2 * Math.floor(Math.min(WIDE, width) / 2);
  const numberOf = (t) => Math.min(Math.round(t * fps), Math.round(seconds * fps) - 1);
  const pictures = await greys(file, moments.flatMap((m) => [numberOf(m.from), numberOf(m.to)]), wide, onChild);
  if (!pictures) return null;
  const { high } = pictures;
  const [size, around] = [Math.round(PART * wide), Math.round(AROUND * wide)];
  const whole = size + 2 * around;
  const seen = moments.map((m) => {
    const [n, l] = [numberOf(m.from), numberOf(m.to)];
    const [a, b] = [pictures.get(n), pictures.get(l)];
    const [e, f] = [n, l].map((k) => eyesOf(plan, k / fps));
    const went = m.parts.map((p) => {
      const [x0, y0] = [Math.round(p.x * wide - size / 2), Math.round(p.y * high - size / 2)];
      const of = new Float32Array(size * size);
      for (let j = 0; j < size; j += 1) for (let i = 0; i < size; i += 1) of[j * size + i] = a[(y0 + j) * wide + x0 + i];
      // Where this part, and some more all around it, lies in the second picture. Worked out at some points of it, with straight lines in between.
      const step = whole / NODES;
      const nodes = Array.from({ length: (NODES + 1) ** 2 }, (_, k) => {
        const [x, y] = [x0 - around + (k % (NODES + 1)) * step, y0 - around + Math.floor(k / (NODES + 1)) * step];
        const q = toPictureFrom(plan.view, f, { ...toGroundFrom(plan.view, e, (x + 0.5) / wide, (y + 0.5) / high, aspect), above: 0 }, aspect);
        return [q.x * wide - 0.5, q.y * high - 0.5];
      });
      const over = new Float32Array(whole * whole);
      for (let j = 0; j < whole; j += 1) for (let i = 0; i < whole; i += 1) {
        const [c, r] = [Math.floor(i / step), Math.floor(j / step)];
        const [u, v] = [i / step - c, j / step - r];
        const [k, d] = [r * (NODES + 1) + c, NODES + 1];
        const at = [0, 1].map((w) => (nodes[k][w] * (1 - u) + nodes[k + 1][w] * u) * (1 - v) + (nodes[k + d][w] * (1 - u) + nodes[k + d + 1][w] * u) * v);
        const [x, y] = [Math.max(0, Math.min(wide - 1.001, at[0])), Math.max(0, Math.min(high - 1.001, at[1]))];
        const [xi, yi] = [Math.floor(x), Math.floor(y)];
        const [fx, fy] = [x - xi, y - yi];
        const o = yi * wide + xi;
        over[j * whole + i] = (b[o] * (1 - fx) + b[o + 1] * fx) * (1 - fy) + (b[o + wide] * (1 - fx) + b[o + wide + 1] * fx) * fy;
      }
      const s = besideItself(of, over, size, around);
      return s && s.like >= LIKE ? { ...p, dx: s.dx * (1080 / wide), dy: s.dy * (1080 / wide), like: s.like } : null;
    }).filter(Boolean);
    const gone = went.map((w) => Math.hypot(w.dx, w.dy)).filter((v) => v > LIMITS.moved).sort((x, y) => x - y);
    return { at: m.from, moved: gone.length, of: went.length, points: gone.length ? once(gone[Math.floor(gone.length / 2)]) : 0, ...(all && { to: m.to, went }) };
  });
  const enough = seen.filter((s) => s.of >= LIMITS.enough);
  if (all) return seen;
  if (!enough.length) return null;
  return { ...enough.reduce((x, y) => (y.moved / y.of > x.moved / x.of ? y : x)), moments: enough.length };
}
export const isShaking = (g) => !!g && g.moved >= LIMITS.parts && g.moved / g.of >= LIMITS.share;
