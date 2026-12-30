// The cap over the opening of a tank. Whoever fills something up takes it off first, keeps it in the other hand, and puts it back afterwards. Here is where
// it is, when what happens to it, and where the hand is that does it. Only numbers, so the list of what the viewer does, the drawing and the tests mean
// the same. How it looks is in lids.js.
//
// thing.cap: { x, y }, where it is on the picture of a thing, from 0 to 1 from the top left of what is seen of it. The app lays it over the picture in the
// scene. The file of the picture never changes.
import { clamp, RAD, sidesOf, soft, spotOf } from './moves.js';
import { reachEase } from '../encounter/walk.js';

// Metres, for a hand as large as in encounter/hand.js: half of how wide it is, how far it stands out, half of the opening below it, and half of the ring around that.
export const CAP = { wide: 0.036, high: 0.022, opening: 0.0235, ring: 0.031 };
export const HAND = 1.04; // how much larger than its model a hand is drawn, see encounter/body.js
export const TURNS = 75; // degrees until it is loose
const PULLED = 0.11; // metres that it is drawn out before the arm goes down with it
// Seconds after the hand has set off to take it: when it is there, has closed, has turned it, has drawn it out, and hangs at the side again.
export const TAKE = { there: 0.9, held: 1.05, loose: 1.6, out: 2, hangs: 2.75 };
// And to put it back: when it is there, the cap is on, has been turned tight, the fingers have let go, and the hand hangs again.
export const BACK = { there: 0.8, on: 1.05, tight: 1.6, free: 1.76, hangs: 2.5 };

const part = (t, [from, to]) => soft((t - from) / (to - from));
// What happens to it at a moment. job: { off, on }, when the hand sets off to take it, and to put it back. Gives { on, turned, out, much, hold, close }: whether
// it is on its opening, how far it is turned, against the clock, how far in front of it the hand is, in metres, how much the arm is there and not at the side,
// how far the fingers are closed around it, and how much they do anything else than hanging.
export function capAt(job, t) {
  if (!job || t <= job.off || t >= job.on + BACK.hangs) return { on: true, turned: 0, out: 0, much: 0, hold: 0, close: 0 };
  const [u, v] = [t - job.off, t - job.on];
  if (v < 0) {
    const away = part(u, [TAKE.out - 0.22, TAKE.hangs]);
    return {
      on: u < TAKE.loose, turned: TURNS * part(u, [TAKE.held, TAKE.loose - 0.04]), hold: part(u, [TAKE.there - 0.1, TAKE.held]), close: part(u, [0, 0.5]),
      // It comes from the front, with open fingers, and goes back the same way.
      out: u < TAKE.held ? 0.05 * (1 - part(u, [0.45, TAKE.there])) : PULLED * part(u, [TAKE.loose, TAKE.out]), much: Math.min(reachEase(u / TAKE.there), 1 - away),
    };
  }
  return {
    on: v >= BACK.on, turned: TURNS * (1 - part(v, [BACK.on + 0.04, BACK.tight])), hold: 1 - part(v, [BACK.tight, BACK.free]), close: 1 - part(v, [BACK.free, BACK.hangs]),
    out: v < BACK.tight ? PULLED * (1 - part(v, [0.5, BACK.on])) : 0.05 * part(v, [BACK.free - 0.05, BACK.free + 0.3]), much: Math.min(reachEase(v / BACK.there), 1 - reachEase((v - BACK.free) / (BACK.hangs - BACK.free))),
  };
}

// ---------- Where it is, and the hand on it ----------
// Where the cap of a thing is in the world, and how: { at, right, up, out }, at right on the picture.
export const capOn = (thing, asset, where) => ({ at: spotOf(thing, asset, where, thing.cap), ...sidesOf(thing) });
// How a hand holds it, with the thumb and three fingertips around its edge: where the middle of the cap is from the wrist, and the way that goes from the palm
// through it, in the own space of a right hand. The left one is the same in a mirror. The pose for it is HANDS.lid.
export const GRIP = { at: [-0.0759, -0.0967, -0.0155], through: [-0.8254, -0.525, -0.2075] };
export const mirrored = ([x, y, z], hand) => [hand === 'left' ? -x : x, y, z];
// Where the wrist is around it before it is turned, in degrees on a clock face. Turning it open, the right arm turns inwards and the left one outwards, so
// both go through what an arm can do.
export const CLOCK = { right: 262, left: 165 };

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sum = (...list) => [0, 1, 2].map((i) => list.reduce((n, [v, k]) => n + v[i] * k, 0));
// Where the wrist is then, and how the hand is turned: { at, along, back }, as encounter/body.js wants it. frame: from capOn(). now: from capAt(). size: of the viewer.
export function handOnCap(frame, hand, { turned = 0, out = 0 }, size) {
  const a = (CLOCK[hand] - turned) * RAD;
  const around = sum([frame.right, Math.sin(a)], [frame.up, Math.cos(a)]); // from the cap to the wrist
  const into = frame.out.map((v) => -v);
  const through = mirrored(GRIP.through, hand);
  const steep = -through[1]; // how much the fingers point into it
  const along = sum([into, steep], [around, -Math.sqrt(1 - steep * steep)]);
  // The same three directions that the drawn hand has: x to the back of a right hand, y back along the fingers.
  const y = along.map((v) => -v);
  const long = Math.hypot(through[0], through[2]);
  const q = sum([into, 1 / long], [y, -through[1] / long]);
  const x = sum([q, through[0] / long], [cross(y, q), through[2] / long]);
  const z = cross(x, y);
  const [gx, gy, gz] = mirrored(GRIP.at, hand).map((v) => v * size * HAND);
  const middle = sum([frame.at, 1], [frame.out, out + (CAP.high / 2) * size * HAND]);
  return { at: sum([middle, 1], [x, -gx], [y, -gy], [z, -gz]), along, back: hand === 'left' ? x.map((v) => -v) : x };
}

// ---------- Where it probably is ----------
// On most vehicles it is above the rear wheel, and in a picture that looks to the right that is the one on the left. turned: the thing is mirrored in the scene,
// so its file looks to the left, and there it is the one on the right. Nothing without marked wheels.
const inside = (v) => Math.round(clamp(v, 0.02, 0.98) * 1000) / 1000;
const wheelsIn = (asset) => { const all = (asset?.wheels ?? []).filter((w) => [w.x, w.y, w.r].every(Number.isFinite)).sort((a, b) => a.x - b.x); return all.length > 1 ? all : null; };
export function tankIn(asset, turned = false) {
  const [bx, by, bw, bh] = asset?.box ?? [0, 0, 1, 1];
  const rear = wheelsIn(asset)?.at(turned ? -1 : 0);
  return rear ? { x: inside((rear.x - bx) / bw), y: inside((rear.y - 1.6 * rear.r - by) / bh) } : null;
}
export const guessCap = (asset, turned = false) => tankIn(asset, turned) ?? { x: turned ? 0.8 : 0.2, y: 0.5 };
// The same cap on another picture of that vehicle, for example a larger one, or after somebody was seated anew. It stays at its spot between the wheels, and
// without marked wheels where it was. from, to: as they are in the kit. Gives nothing when the other one is no picture.
export function capAgain(cap, from, to) {
  if (!cap || to?.kind !== 'picture') return undefined;
  const same = ({ box, width, height, wheels }) => JSON.stringify([box, width, height, (wheels ?? []).map(({ x, y }) => [x, y])]);
  const [a, b] = [from, to].map((asset) => {
    const all = wheelsIn(asset);
    const [bx, by, bw, bh] = asset?.box ?? [0, 0, 1, 1];
    const { width: w, height: h } = asset ?? {};
    return all && w > 0 && h > 0 ? { x: all[0].x * w, y: all[0].y * h, long: (all.at(-1).x - all[0].x) * w, box: [bx * w, by * h, bw * w, bh * h] } : null;
  });
  if (!(a?.long > 0) || !(b?.long > 0) || same(from) === same(to)) return cap;
  const [across, down] = [(a.box[0] + cap.x * a.box[2] - a.x) / a.long, (a.box[1] + cap.y * a.box[3] - a.y) / a.long];
  return { x: inside((b.x + across * b.long - b.box[0]) / b.box[2]), y: inside((b.y + down * b.long - b.box[1]) / b.box[3]) };
}
export const cleanCap = (c) => (c && typeof c === 'object' && [c.x, c.y].every(Number.isFinite) ? { x: clamp(c.x), y: clamp(c.y) } : undefined);
