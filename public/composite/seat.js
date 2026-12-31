// The viewer in their own car, as numbers: where it stands around them, how they sit in it, and how they open the door and get out. What it looks like
// is in car.js.
//
// The first moment is seen from the seat, out of the window, exactly as the background was seen. All of it is worked out for the door on the right of the
// car. In a car that is seen from its other side, left and right change places in the end.
import { aboutX, aboutY, aboutZ, BODY, postureOf } from '../encounter/posture.js';
import { clamp, ease, mix, reachEase } from '../encounter/walk.js';
import { CAR } from './car/measures.js';
import { focal } from './moves.js';

const RAD = Math.PI / 180;
const plus = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const minus = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const lerp = (a, b, k) => a.map((v, i) => mix(v, b[i], k));

export const OPEN = 68; // degrees of the door when it is open
export const LONG = 4.9; // seconds from the first look at the handle until one stands outside
const CLICK = 1.1; // when the lock lets go of the door
// How the right hand comes to the handle. up: degrees that its wrist is bent up, so that the fingers point at the handle and the eyes see them. before, above:
// how far from there it still is, in metres. Both end at [when, how long that takes]: first it is over the handle, then down behind it. shuts: when it closes.
const COMES = { up: 30, before: 0.05, above: 0.045, there: [0.52, 0.34], down: [0.62, 0.28], shuts: [0.56, 0.34] };
// It leaves the same way when it lets go: up out of the handle and away from the door, and only then its fingers open. Before, they went through the door.
const GOES = { off: [-0.12, 0.12], opens: [-0.1, 0.3] };
const LANDS = { right: 3.34, left: 4.26 }; // when the feet are on the ground
export const HEARD = [['car-handle', 0.96, 0.32], ['car-door-open', 1.13, 0.6], ['car-door-stop', 2.98, 0.24]]; // [recording, when, how loud]

// Where the car stands. Its window is right in front of the eyes, so close and so high that the upper edge of the door is at the lower edge of the picture
// and the upper edge of the window just above it. size: how tall the viewer is, compared with BODY. The car is as much larger or smaller.
const EDGE = 0.0215; // how far the outer edge of the door is from the plane of the window, seen from the eyes
export function parked(view, size, side = 'right') {
  const tall = 1 / focal(view); // how high the picture is at one metre
  const [low, high] = [(0.9245 - view.horizon) * tall, view.horizon * tall + 0.01];
  const deep = clamp((0.592 - EDGE * low - 0.042 * high) / Math.max(0.2, low + high), 0.4, 0.56);
  const above = clamp(low * (deep + EDGE), 0.2, 0.34);
  return { at: [0, view.eye - above * size, -deep * size], size, mirrored: side === 'left' };
}

// A curve through points in time, [[t, value], ...], that starts and ends at rest and has no jerk in between.
export function curve(keys) {
  const n = keys.length;
  const [T, Y] = [0, 1].map((k) => keys.map((p) => p[k]));
  const slope = new Array(n).fill(0);
  const [upper, right] = [new Array(n).fill(0), new Array(n).fill(0)];
  for (let i = 1; i < n - 1; i += 1) {
    const [a, b] = [1 / (T[i] - T[i - 1]), 1 / (T[i + 1] - T[i])];
    const m = 2 * (a + b) - a * upper[i - 1];
    upper[i] = b / m;
    right[i] = (3 * ((Y[i] - Y[i - 1]) * a * a + (Y[i + 1] - Y[i]) * b * b) - a * right[i - 1]) / m;
  }
  for (let i = n - 2; i > 0; i -= 1) slope[i] = right[i] - upper[i] * slope[i + 1];
  return (t) => {
    if (t <= T[0]) return Y[0];
    if (t >= T[n - 1]) return Y[n - 1];
    let i = 0;
    while (t > T[i + 1]) i += 1;
    const h = T[i + 1] - T[i];
    const u = (t - T[i]) / h;
    return Y[i] * (1 + 2 * u) * (1 - u) ** 2 + slope[i] * h * u * (1 - u) ** 2 + Y[i + 1] * u * u * (3 - 2 * u) + slope[i + 1] * h * u * u * (u - 1);
  };
}
// The same for several numbers at once: [[t, [a, b, c]], ...].
const curves = (keys) => { const all = keys[0][1].map((_, k) => curve(keys.map(([t, v]) => [t, v[k]]))); return (t) => all.map((f) => f(t)); };

// ---------- What the door and the handle do ----------
// The hand pushes it as far as the arm reaches. Then it goes on by itself, and is caught softly at its end.
const doorAt = curve([[CLICK + 0.04, 0], [1.5, 5], [1.9, 18], [2.3, 40], [2.7, 60], [3.0, 68.5], [3.3, OPEN]]);
const pullOf = (t, lets) => 32 * reachEase((t - 0.92) / 0.24) * (1 - ease((t - lets + 0.06) / 0.12)); // the handle springs back when it is let go
// A point of the door (from its hinge, along it, up and into the car) in the space of the car.
const onDoor = ([x, y, z], open) => { const [c, s] = [Math.cos(open * RAD), Math.sin(open * RAD)]; return [CAR.hinge[0] + x * c + z * s, y, CAR.hinge[1] - x * s + z * c]; };
const turnedWith = ([x, y, z], open) => { const [c, s] = [Math.cos(open * RAD), Math.sin(open * RAD)]; return [x * c + z * s, y, -x * s + z * c]; };
// Where the fingers have the handle: close to its loose end.
const onLever = (open, pull) => { const [c, s] = [Math.cos(pull * RAD), Math.sin(pull * RAD)]; const [x, z] = [0.084, 0.006]; return onDoor([CAR.lever[0] - CAR.hinge[0] + x * c - z * s, -0.176, CAR.lever[1] - CAR.hinge[1] + x * s + z * c], open); };
export const leverAt = ({ at, size, mirrored }) => { const [x, y, z] = onLever(0, 0); return [(mirrored ? -1 : 1) * x * size + at[0], y * size + at[1], z * size + at[2]]; };

// ---------- The body ----------
const THIGH = 0.452;
const SHIN = 0.446;
const FIST = [0.034, -0.083, -0.002]; // the middle of a closed hand, from its wrist, see encounter/body.js. The first one towards the back of the hand is less than 0
// Where a knee is, for a hip and an ankle. front: which way it bends.
function kneeOf(hip, ankle, front, size) {
  const way = minus(ankle, hip);
  const [a, b] = [THIGH * size, SHIN * size];
  const far = clamp(Math.hypot(...way), 0.02, a + b - 0.002);
  const w = unit(way);
  const along = (a * a - b * b + far * far) / (2 * far);
  const side = unit(plus(front, w, -dot(front, w)));
  return plus(plus(hip, w, along), side, Math.sqrt(Math.max(0, a * a - along * along)));
}
// The wrist, for something that the closed hand has in its middle. way: where the fingers point, back: where the back of the hand looks. far: how much
// further in front of the hand it is, when only the fingers have it.
function wristOf(at, way, back, right, size, far = 0) {
  const y = unit(way).map((v) => -v);
  const out = right ? 1 : -1;
  const x = unit(plus(back, y, -dot(back, y))).map((v) => v * out);
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  let p = at;
  for (const [axis, k] of [[x, -FIST[0] * out], [y, FIST[1] - far], [z, FIST[2]]]) p = plus(p, axis, -k * size * 1.04);
  return p;
}
const poses = (a, b, k) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((n) => [n, (a[n] ?? 0) * (1 - k) + (b[n] ?? 0) * k]));
const between = (a, b, k) => (k <= 0 ? a : k >= 1 ? b : { at: lerp(a.at, b.at, k), along: unit(lerp(a.along, b.along, k)), back: unit(lerp(a.back, b.back, k)), pose: poses(a.pose, b.pose, k), much: mix(a.much, b.much, k) });

// car: from parked(). view: of the scene. look: { yaw, pitch } in the first moment. life: how somebody who only stands moves in the first moment, from
// planWalk().at(). from: when they begin to get out, or nothing when they stay in it. seconds: how long that takes. there: where they stand afterwards, see
// standing(). Gives, for a moment and the life in it:
//   until        when it is over, and the usual walk goes on
//   at(t, w)     how the body sits or gets out, in the words of planWalk().at()
//   lean(t)      degrees that the back is bent more to the front
//   hands(t, w)  where the hands are, w: what at() gave
//   open(t), pull(t)  degrees of the door and of its handle
//   steps        [{ t, right }], when a foot comes down outside
export function rideOf({ car, view, look, life, from = Infinity, seconds = LONG, there = null }) {
  const { size: s, mirrored } = car;
  const own = { ...car, at: [0, car.at[1], car.at[2]] };
  const W = ([x, y, z]) => [x * s, own.at[1] + y * s, own.at[2] + z * s];
  const k = seconds / LONG;
  const clock = (t) => (t - from) / k;
  const across = mirrored ? -1 : 1;
  const deep = -own.at[2] / s; // from the eyes to the door
  const lets = 1.92 - 1.5 * Math.max(0, deep - 0.42); // when the hand lets go of the handle: sooner when the door is further away, because the arm is straight sooner
  const pullAt = (u) => pullOf(u, lets);

  const floor = own.at[1] + CAR.floor * s;
  const sits = { turn: -80, twist: 25, lean: -6 };
  const feet = { right: { x: -0.7 * s, z: W([0, 0, 0.34])[2], turn: -84 }, left: { x: -0.74 * s, z: W([0, 0, 0.58])[2], turn: -90 } };
  // Everything of the body that isn't about where it is: the breath, and the small movements of the head.
  const lives = (w) => ({ ...w, speed: 0, settle: 0, armRight: 0, armLeft: 0, still: 1, sway: w.sway * 0.4, ahead: 0, sits: true, ...(mirrored && { sway: -w.sway * 0.4, yaw: -w.yaw, roll: -w.roll }) });
  const poseOf = (w, { hip, turn, twist, tilt = 0 }) => ({ ...lives(w), x: hip[0], z: hip[2], bob: hip[1] - BODY.hip * s + w.breath * 0.004, turn: turn * RAD, twist: twist * RAD, tilt: tilt * RAD });
  // Where the hips are, so that in the first moment the eyes are exactly where the background was seen from.
  const seen = postureOf({ walk: poseOf(life, { hip: [0, 0, 0], ...sits }), look: { yaw: across * look.yaw, pitch: look.pitch }, lean: sits.lean, size: s }).eye;
  const hip0 = [-seen[0], view.eye - seen[1], -seen[2]];

  // ---------- Getting out ----------
  const goal = there && { hip: [across * there.x, BODY.hip * s, there.z], ...Object.fromEntries(['right', 'left'].map((side) => { const f = there[mirrored ? (side === 'right' ? 'left' : 'right') : side]; return [side, { x: across * f.x, z: f.z, turn: (across * f.turn) / RAD }]; })) };
  const height = (hip0[1] - own.at[1]) / s;
  const hipAt = goal && curves([[1.3, hip0], [2.0, plus(hip0, [0, 0, -0.025 * s])], [2.62, W([-0.01, height + 0.045, 0.33])], [3.06, W([0.04, height - 0.015, 0.1])], [3.42, W([0.09, height - 0.075, -0.13])], [3.95, plus(W([0.11, 0, -0.36]), [0, 0, 0]).map((v, i) => (i === 1 ? goal.hip[1] - 0.035 * s : v))], [4.8, goal.hip]]);
  const turnAt = curve([[1.45, sits.turn], [2.1, -64], [2.9, -26], [3.6, -5], [4.3, 0]]);
  const twistAt = curve([[1.7, sits.twist], [2.7, 12], [3.7, 0]]);
  const tiltAt = curve([[0.15, 0], [0.95, 7], [1.75, 9 + 90 * Math.max(0, deep - 0.42)], [2.6, 3], [3.2, 0]]);
  const leanAt = curve([[0.2, sits.lean], [1.1, -2], [2.0, 1], [2.7, 14], [3.2, 26], [3.6, 25], [4.15, 13], [4.8, 0]]);
  const ground = (h) => (h - own.at[1]) / s; // a height above the ground, in the space of the car
  const footAt = goal && {
    right: curves([[2.1, [feet.right.x, floor, feet.right.z, feet.right.turn, 0]], [2.46, [...W([-0.58, -0.645, 0.27]), -72, 9]], [2.8, [...W([-0.35, -0.545, 0.03]), -44, 2]], [3.08, [...W([-0.08, ground(0.24 * s), -0.27]), -14, -7]], [LANDS.right, [goal.right.x, 0, goal.right.z, goal.right.turn, 0]]]),
    left: curves([[2.4, [feet.left.x, floor, feet.left.z, feet.left.turn, 0]], [2.84, [...W([-0.53, -0.73, 0.34]), -62, 6]], [3.18, [...W([-0.28, -0.66, 0.14]), -38, 8]], [3.5, [...W([-0.09, -0.63, -0.06]), -20, 4]], [3.88, [...W([-0.02, ground(0.22 * s), -0.34]), -8, -6]], [LANDS.left, [goal.left.x, 0, goal.left.z, goal.left.turn, 0]]]),
  };
  const FOOT = { right: [2.1, LANDS.right], left: [2.4, LANDS.left] };
  const footOf = (side, u) => {
    const f = feet[side];
    if (!goal || u <= FOOT[side][0]) return { x: f.x, z: f.z, up: floor, pitch: 0, turn: f.turn * RAD, down: true, roll: 0 };
    const [x, up, z, turn, pitch] = footAt[side](u);
    const down = u >= FOOT[side][1];
    return { x, z, up: down ? 0 : up, pitch: pitch * RAD, turn: turn * RAD, down, roll: 0 };
  };

  // ---------- Its hands ----------
  // The point of the upper body, and of the hips, where something begins.
  const bodyOf = (w, lean) => {
    const [cos, sin] = [Math.cos(w.turn), Math.sin(w.turn)];
    const put = ([x, y, z]) => [w.x + cos * (x + w.sway) - sin * z, w.bob + y, w.z + sin * (x + w.sway) + cos * z];
    const bow = (2.5 + lean) * RAD;
    return { hip: (side) => put([(side === 'right' ? 1 : -1) * 0.088 * s, (BODY.hip - 0.02) * s, 0.01]), upper: (p) => put(plus(aboutX(-bow, aboutY(-w.twist, aboutZ(-(w.roll * 1.6 + w.tilt), plus(p, [0, -BODY.hip * s, 0])))), [0, BODY.hip * s, 0])), front: [sin, 0, -cos], side: [cos, 0, sin] };
  };
  // Laid down on the own leg.
  const onLeg = (side, w) => {
    const [body, foot, out] = [bodyOf(w, 0), w[side], side === 'right' ? 1 : -1];
    const hip = body.hip(side);
    const knee = kneeOf(hip, [foot.x, foot.up + 0.092, foot.z], plus(body.front, body.side, out * 0.12), s);
    const way = unit(minus(knee, hip));
    const back = unit(plus([0, 1, 0], way, -way[1]));
    return { at: plus(plus(plus(hip, way, 0.235 * s), back, 0.118 * s), body.side, -out * 0.012 * s), along: unit(plus(plus(way, body.side, -out * 0.3), back, -0.16)), back: unit(plus(back, body.side, out * 0.16)), pose: { loose: 0.55, open: 0.45 }, much: 1 };
  };
  const hold = (u) => { // the right one has the handle
    const open = doorAt(u);
    const [came, gone] = [([t, takes]) => ease((u - t) / takes), ([t, takes]) => ease((u - lets - t) / takes)];
    const closed = came(COMES.shuts) * (1 - gone(GOES.opens));
    const [short, over] = u < CLICK ? [1 - came(COMES.there), 1 - came(COMES.down)] : [gone(GOES.off), gone(GOES.off)];
    const [way, up] = [unit([-0.5, -0.36, -0.79]), [-0.12, 0.93, -0.34]].map((v) => turnedWith(v, open * 0.7));
    const above = unit(plus(up, way, -dot(up, way)));
    const [cos, sin] = [Math.cos(over * COMES.up * RAD), Math.sin(over * COMES.up * RAD)];
    const [along, back] = [plus(way.map((v) => v * cos), above, sin), plus(above.map((v) => v * cos), way, -sin)];
    const at = plus(W(onLever(open, pullAt(u))), [0, COMES.above * over, COMES.before * short], s);
    return { at: wristOf(at, along, back, true, s, 0.036), along, back, pose: { walking: (1 - closed) * over, open: (1 - closed) * (1 - over), hook: closed }, much: 1 };
  };
  const push = { at: W([0.14, -0.4, 0.17]), along: unit([-0.1, -0.35, -0.93]), back: unit([0.2, 0.9, -0.3]), pose: { walking: 0.6, open: 0.4 }, much: 1 }; // the right one pushes away from the seat, its palm on it
  const rest = (u) => { // the left one has the upper edge of the door
    const open = doorAt(u);
    const [along, back] = [[0.3, -0.42, -0.85], [0.1, 0.9, -0.42]].map((v) => turnedWith(v, open));
    return { at: wristOf(W(onDoor([0.55, 0.004, 0.052], open)), along, back, false, s, 0.01), along, back, pose: { open: 0.45, grip: 0.55 }, much: 1 };
  };
  const HANDS = { right: [[0.1, 0.78, hold], [lets, 0.62, () => push], [3.05, 0.75, null]], left: [[2.5, 0.72, rest], [3.95, 0.7, null]] };
  const handOf = (side, u, w) => {
    let now = onLeg(side, w);
    for (const [t, over, job] of goal ? HANDS[side] : []) {
      if (u <= t) break;
      const x = reachEase((u - t) / over);
      now = job ? between(now, job(u), x) : { ...now, much: now.much * (1 - x) };
    }
    return now;
  };

  // ---------- In a car that is seen from its other side ----------
  const other = (side) => (side === 'right' ? 'left' : 'right');
  const turned = (w) => (!mirrored ? w : { ...w, x: -w.x, sway: -w.sway, turn: -w.turn, twist: -w.twist, tilt: -w.tilt, yaw: -w.yaw, roll: -w.roll, ...Object.fromEntries(['right', 'left'].map((side) => { const f = w[other(side)]; return [side, { ...f, x: -f.x, turn: -f.turn }]; })) });
  const plain = (u, life_) => {
    const w = poseOf(life_, goal && u > 0 ? { hip: hipAt(u), turn: turnAt(u), twist: twistAt(u), tilt: tiltAt(u) } : { hip: hip0, ...sits });
    return Object.assign(w, { right: footOf('right', u), left: footOf('left', u) });
  };
  const until = goal ? from + seconds : Infinity;
  const NEAR = 0.55; // seconds in which the usual walk takes over
  return {
    until,
    at(t, w) {
      if (t >= until) return w;
      const mine = turned(plain(clock(t), w));
      const b = goal ? ease((t - (until - NEAR)) / NEAR) : 0;
      if (b <= 0) return mine;
      const both = (p, q) => Object.fromEntries(Object.entries(q).map(([key, v]) => [key, typeof v === 'number' ? mix(p[key] ?? v, v, b) : v]));
      return { ...both({ ...mine, settle: 0 }, w), tilt: mix(mine.tilt, 0, b), ahead: mix(0, w.turn, b), right: { ...both(mine.right, w.right), down: w.right.down }, left: { ...both(mine.left, w.left), down: w.left.down } };
    },
    lean: (t) => (t >= until ? 0 : goal ? leanAt(clock(t)) : sits.lean),
    hands(t, w) {
      if (t >= until) return null;
      const u = clock(t);
      const mine = mirrored ? { ...w, x: -w.x, sway: -w.sway, turn: -w.turn, twist: -w.twist, tilt: -w.tilt, roll: -w.roll, right: { ...w.left, x: -w.left.x }, left: { ...w.right, x: -w.right.x } } : w;
      return Object.fromEntries(['right', 'left'].map((side) => {
        const h = handOf(mirrored ? other(side) : side, u, mine);
        return [side, !mirrored ? h : { ...h, ...Object.fromEntries(['at', 'along', 'back'].map((key) => [key, [-h[key][0], h[key][1], h[key][2]]])) }];
      }));
    },
    open: (t) => (goal ? doorAt(clock(t)) : 0),
    pull: (t) => (goal ? pullAt(clock(t)) : 0),
    steps: goal ? ['right', 'left'].map((side) => ({ t: from + LANDS[side] * k, right: (side === 'right') !== mirrored })) : [],
  };
}
// Where somebody stands who has just got out, between the car and its open door: [x, z].
export const outside = ({ at, size, mirrored }) => [at[0] + (mirrored ? -1 : 1) * 0.11 * size, at[2] - 0.5 * size];
// What stands in the way outside: the car itself, and its open door, as boxes for ways.js.
export function blocksOf({ at, size, mirrored }, open) {
  const s = mirrored ? -size : size;
  const box = (x0, x1, z0, z1, room) => ({ x: at[0] + (s * (x0 + x1)) / 2, z: at[2] + (size * (z0 + z1)) / 2, wide: (size * (x1 - x0)) / 2, deep: (size * (z1 - z0)) / 2, room: room * size });
  const door = open < 5 ? [] : [0.2, 0.45, 0.7, 0.98].map((x) => { const [px, , pz] = onDoor([x, 0, 0], open); return box(px - 0.12, px + 0.12, pz - 0.13, pz + 0.13, 0.27); });
  return [box(-2, 2.75, -0.13, 1.6, 0.25), ...door];
}
// Its corners, to find out whether it is in the picture: [{ side, far, above }].
export const cornersOf = ({ at, size, mirrored }) => [-1.9, -0.9, 0, 1, 2.2].flatMap((x) => [0, 1.5].flatMap((z) => [-1.1, 0, 0.6].map((y) => ({ side: at[0] + (mirrored ? -x : x) * size, far: -(at[2] + z * size), above: at[1] + y * size }))));
// How far something reaches into where the door opens and one gets out, in metres. at: its middle [x, z], wide: half of its width.
export function inTheDoor(car, [x, z], wide) {
  const s = car.mirrored ? -car.size : car.size;
  const [cx, cz] = [(x - car.at[0]) / s, (z - car.at[2]) / car.size];
  const w = wide / car.size;
  const [dx, dz] = [cx - CAR.hinge[0], CAR.hinge[1] - cz];
  const [far, by] = [Math.hypot(dx, dz), Math.atan2(dz, dx) / RAD];
  const swept = by > -8 && by < OPEN + 6 ? 1.13 + w - far : -1; // the round way of its end
  const stands = Math.min(0.36 + w - Math.abs(cx - 0.11), 0.42 + w - Math.abs(cz + 0.45));
  return Math.max(swept, stands) * car.size;
}
