// Where everything in a scene is at a moment, and from where it is seen. Only numbers, no drawing, so the app, the page and the tests all go by
// the same ones.
//
// The world is measured in metres: side to the right of the viewer, far away from them, above the ground. The view says where the ground would
// end in the picture (horizon, 0 at the top and 1 at the bottom), how high the eyes are, and how wide they see. That is enough to know how large
// somebody is at every spot: whoever goes further away gets smaller by himself.
import { driveOf } from './drive.js';

export const RAD = Math.PI / 180;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, k) => a + (b - a) * k;
export const soft = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
// The seconds since the film began. Wind and breath go by them, so they go on from one scene to the next. you: of a plan, see tell() in you.js.
export const filmTime = (you, t) => (you?.since ?? 0) + t * (you?.runs ?? 1);
export const NEAR = 0.35; // nothing comes closer than that, in metres
export const FAR = 80; // where the ground ends and the background stands

// How many picture heights one metre is at one metre away.
export const focal = (view) => 0.5 / Math.tan((view.fov * RAD) / 2);

// ---------- Between the world and the picture ----------
// Both from 0 to 1, from the top left. aspect: width by height. view.across: where the middle of the lens is from left to right, when that is not the
// middle of the picture, because only a part of a film is shown.
const across = ({ across: a = 0.5 }) => a;
export const toPicture = (view, { side, far, above = 0 }, aspect) => ({ x: across(view) + (focal(view) * side) / (far * aspect), y: view.horizon + (focal(view) * (view.eye - above)) / far });
// The spot on the ground below a point of the picture. Above the horizon there is no ground, so that gives the furthest one.
export function toGround(view, x, y, aspect) {
  const down = Math.max(y - view.horizon, (focal(view) * view.eye) / FAR);
  const far = clamp((focal(view) * view.eye) / down, NEAR, FAR);
  return { side: ((x - across(view)) * aspect * far) / focal(view), far };
}
// Which part of the background is seen, [x, y, w, h] in parts of the whole picture. zoom: 1 shows as much as fits. x, y: where the middle is.
export function cropOf({ zoom = 1, x = 0.5, y = 0.5 }, [w, h], aspect) {
  const wide = w / h > aspect;
  const [cw, ch] = wide ? [(h * aspect) / w, 1] : [1, w / aspect / h];
  const [pw, ph] = [cw / Math.max(1, zoom), ch / Math.max(1, zoom)];
  return [clamp(x - pw / 2, 0, 1 - pw), clamp(y - ph / 2, 0, 1 - ph), pw, ph];
}
// The same while the viewer has moved or turned: e is what eyesAt() gives.
export const turned = ({ yaw = 0, pitch = 0, roll = 0 }, [x, y, z], back = false) => {
  const [a, b, c] = [-yaw * RAD, pitch * RAD, -roll * RAD];
  const about = { z: ([u, v, w], k) => [u * Math.cos(k) - v * Math.sin(k), u * Math.sin(k) + v * Math.cos(k), w], x: ([u, v, w], k) => [u, v * Math.cos(k) - w * Math.sin(k), v * Math.sin(k) + w * Math.cos(k)], y: ([u, v, w], k) => [u * Math.cos(k) + w * Math.sin(k), v, -u * Math.sin(k) + w * Math.cos(k)] };
  return back ? about.z(about.x(about.y([x, y, z], -a), -b), -c) : about.y(about.x(about.z([x, y, z], c), b), a);
};
export function toPictureFrom(view, e, { side, far, above = 0 }, aspect) {
  const [x, y, z] = turned(e, [side - (e.x ?? 0), above - view.eye - (e.y ?? 0), -far + (e.z ?? 0)], true);
  const away = Math.max(0.02, -z);
  return { x: across(view) + (focal(view) * x) / (away * aspect), y: view.horizon - (focal(view) * y) / away, away };
}
export function toGroundFrom(view, e, x, y, aspect) {
  const [dx, dy, dz] = turned(e, [((x - across(view)) * aspect) / focal(view), (view.horizon - y) / focal(view), -1]);
  const eye = view.eye + (e.y ?? 0);
  const k = dy < -1e-4 ? eye / -dy : Infinity;
  const far = (e.z ?? 0) - dz * k;
  if (!Number.isFinite(k) || far > FAR) { const n = (FAR - (e.z ?? 0)) / Math.max(0.05, -dz); return { side: (e.x ?? 0) + dx * n, far: FAR }; }
  return { side: (e.x ?? 0) + dx * k, far: Math.max(NEAR, far) };
}
// When each picture of a film begins, and how long all of it is. each: how long they are shown, one number for all of them or one for each. In older files
// that was rounded to a ten-thousandth of a second, which adds up to whole pictures. Films have a whole number of them in a second, or a thousandth less.
export function startsOf(each, count = each.length) {
  const exact = (d) => {
    if (Math.abs(d * 1e4 - Math.round(d * 1e4)) > 1e-6) return d;
    const n = Math.round(1 / d);
    return [1 / n, 1.001 / n].find((v) => Math.abs(Math.round(v * 1e4) / 1e4 - d) < 1e-9) ?? d;
  };
  const starts = [];
  let long = 0;
  for (let i = 0; i < count; i += 1) { starts.push(long); long += exact(Array.isArray(each) ? each[i] ?? 0 : each); }
  return { starts, long };
}
// Which picture of a film is shown after so many seconds of it. starts: when each of them begins. long: how long all of it is. loop: again, back (there
// and back) or once.
export function pictureAt({ starts, long }, seconds, loop = 'again') {
  const count = starts.length;
  // A moment that lies right between two pictures belongs to the later one, also when their times are not quite exact. Otherwise the first picture of a
  // film stays twice as long, and all others come too late.
  let s = Math.max(0, seconds) + Math.min(0.01, long / count / 4);
  if (loop === 'once') s = Math.min(s, long - 1e-6);
  else if (loop === 'back' && count > 1) {
    s %= 2 * long;
    if (s >= long) s = 2 * long - s - 1e-6;
  } else s %= long;
  let [low, high] = [0, count - 1];
  while (low < high) { const mid = (low + high + 1) >> 1; if (starts[mid] <= s + 1e-7) low = mid; else high = mid - 1; }
  return low;
}
// How high something is in the picture that is this tall and this far away.
export const highAt = (view, tall, far) => (focal(view) * tall) / far;

// How wide something is in metres. Somebody out of a 3D file has the arms spread in the file, but not in the scene. A thing out of one is as wide as
// it is turned, and with a right angle more that is how deep it is.
export function widthOf(asset, tall, facing = 0) {
  const { figure } = asset ?? {};
  if (figure?.moves?.length) return tall * 0.34;
  if (figure?.size) return ((Math.abs(Math.cos((facing * Math.PI) / 180)) * figure.size.x + Math.abs(Math.sin((facing * Math.PI) / 180)) * figure.size.z) / Math.max(1e-6, figure.size.y)) * tall;
  const [, , w, h] = asset?.box ?? [0, 0, 1, 1];
  return (tall * w * (asset?.width || 1)) / Math.max(1, h * (asset?.height || 1));
}

// How a flat picture stands in the world: which way is right, up and out of it, to who stands before it. yaw: its right side is further away. tip: its top
// leans back.
export function sidesOf({ yaw = 0, tip = 0 }) {
  const [c, s, C, S] = [Math.cos(yaw * RAD), Math.sin(yaw * RAD), Math.cos(tip * RAD), Math.sin(tip * RAD)];
  return { right: [c, 0, -s], up: [-s * S, C, -c * S], out: [s * C, S, c * C] };
}
// Where a point of a flat picture is in the world, [x, y, z], as engine.js puts it there. p: from 0 to 1 in the whole of its file. where: from thingAt().
export function pointOf(thing, asset, where, { x, y }) {
  const foot = asset?.foot ?? { x: 0.5, y: 1 };
  const metre = where.tall / Math.max(1e-3, foot.y - (asset?.box?.[1] ?? 0)); // for the whole height of the file
  const turn = ([a, b], angle) => [Math.cos(angle) * a - Math.sin(angle) * b, Math.sin(angle) * a + Math.cos(angle) * b];
  const above = where.above ?? 0;
  const [px, py] = turn([(x - foot.x) * metre * ((asset?.width || 1) / (asset?.height || 1)) * (thing.turn ? -1 : 1), (foot.y - y) * metre], -(thing.lean ?? 0) * RAD);
  const [along, high] = turn([px, py + above], (where.slope ?? thing.slope ?? 0) * RAD);
  const { right, up } = sidesOf(thing);
  return [where.side, (where.ground ?? 0) + above, -where.far].map((v, i) => v + right[i] * along + up[i] * (high - above));
}
// The same for a point of what is seen of it, from 0 to 1 from its top left, as somebody clicks on it.
export const spotOf = (thing, asset, where, { x, y }) => { const [bx, by, bw, bh] = asset?.box ?? [0, 0, 1, 1]; return pointOf(thing, asset, where, { x: bx + x * bw, y: by + y * bh }); };

// ---------- Somebody or something in the scene ----------
// keys: the spots it passes, [{ t, side, far, above, tall }], in the order of their times. way: steady walks at one speed, smooth starts and
// stops gently. drive: it goes along a road, see drive.js. Then the ground below it may be higher or lower than the ground of the picture (ground, in metres),
// it stands on it aslant (slope, yaw), and its body moves above its wheels (body). way: how far it has come on it.
export function thingAt(thing, t) {
  const { keys } = thing;
  let i = keys.findLastIndex((k) => k.t <= t);
  if (i < 0) i = 0;
  const [a, b] = [keys[i], keys[i + 1]];
  const over = b && b.t > a.t ? clamp((t - a.t) / (b.t - a.t)) : 0;
  const k = thing.way === 'steady' ? over : soft(over);
  const between = (key, usual = 0) => mix(a[key] ?? usual, (b ?? a)[key] ?? a[key] ?? usual, k);
  // How far it has come, and how far to the right (wheels turn back when it goes back).
  let [gone, rolled, last] = [0, 0, 1];
  const leg = (from, to, part = 1) => { const long = Math.hypot(to.side - from.side, to.far - from.far) * part; last = Math.abs(to.side - from.side) > 0.02 ? Math.sign(to.side - from.side) : last; gone += long; rolled += long * last; };
  for (let n = 1; n <= i; n += 1) leg(keys[n - 1], keys[n]);
  if (b) leg(a, b, k);
  const now = { side: between('side'), far: Math.max(NEAR, between('far', 4)), above: between('above'), tall: between('tall', thing.tall), gone, rolled, seen: seenAt(thing, t), goes: b && over > 0 && over < 1 ? { side: b.side - a.side, far: b.far - a.far } : null };
  const drive = thing.drive && driveOf(thing.drive);
  if (!drive || t < drive.begins) return now;
  const { way, speed, side, far, ground, slope, yaw, body, rolled: more } = drive.at(t);
  // Its engine runs, and it goes nowhere because of that: only its body trembles above its wheels.
  if (thing.drive.stands) return { ...now, way: 0, slope: thing.slope ?? 0, yaw: thing.yaw ?? 0, body };
  const ahead = [Math.cos(yaw * RAD) * drive.to, Math.sin(yaw * RAD) * drive.to];
  return { ...now, side, far, way, gone: gone + way, rolled: rolled + more, ground, slope, yaw, body, goes: speed > 0.01 ? { side: ahead[0], far: ahead[1] } : null };
}
// from, to: when it is there at all. It comes and goes within a few pictures, so nothing flickers.
const FADE = 0.12;
export const seenAt = ({ from = null, to = null }, t) => Math.min(from === null ? 1 : clamp((t - from) / FADE + 0.5), to === null ? 1 : clamp((to - t) / FADE + 0.5));
// How fast a thing goes over the ground at a moment, in metres a second, and in which direction.
export function goingAt(thing, t, step = 0.04) {
  const [a, b] = [thingAt(thing, Math.max(0, t - step)), thingAt(thing, t + step)];
  const over = t + step - Math.max(0, t - step);
  const [side, far] = [b.side - a.side, b.far - a.far];
  const speed = Math.hypot(side, far) / over;
  return { speed, facing: speed > 1e-3 ? Math.atan2(side, -far) / RAD : null };
}
const TURNS = 0.45; // seconds that somebody takes to turn into the way they go
const CURVE = 5; // metres in which a vehicle that drives off has turned into its way
// Which way a figure looks, in degrees: 0 towards the viewer, 90 to the right. Somebody who goes somewhere turns into the way first, and at the
// end back to where they are meant to look.
export function facingAt(thing, t) {
  const own = thing.look?.facing ?? 0;
  if (!thing.acts?.turns || (thing.keys.length < 2 && !thing.drive)) return own;
  // What is sent off in a story (drives) stood there in the scene before already, in its own direction. So it turns into its way while it drives.
  const off = !thing.drives ? Infinity : thing.drive ? driveOf(thing.drive).begins : thing.keys.at(-2).t;
  // A vehicle can't turn on the spot: it already stands in the direction in which it will drive, and stops in the one in which it came.
  const legs = !thing.rolls ? [] : thing.keys.slice(1).map((b, i) => ({ a: thing.keys[i], b })).filter(({ a, b }) => Math.hypot(b.side - a.side, b.far - a.far) > 0.02);
  const resting = (at) => { const leg = legs.findLast(({ a }) => a.t <= at) ?? legs.find(({ a }) => a.t < off); return leg ? Math.atan2(leg.b.side - leg.a.side, -(leg.b.far - leg.a.far)) / RAD : own; };
  const into = (angle, at) => {
    if (at < off - 0.05) return angle; // so far does goingAt look ahead
    const stood = resting(off - 0.01);
    return stood + ((((angle - stood) % 360) + 540) % 360 - 180) * soft(clamp((thingAt(thing, at).gone - thingAt(thing, off).gone) / CURVE));
  };
  // The directions of the ways around this moment, each as much as it counts now.
  let [x, y, all] = [0, 0, 0];
  const add = (angle, much) => { x += Math.sin(angle * RAD) * much; y += Math.cos(angle * RAD) * much; all += much; };
  const n = 9;
  for (let i = 0; i < n; i += 1) {
    const at = t + ((i / (n - 1)) * 2 - 1) * TURNS;
    const go = goingAt(thing, Math.max(0, at));
    const much = 0.3 + 0.7 * (1 - Math.abs((i / (n - 1)) * 2 - 1));
    add(into(go.facing !== null && go.speed > 0.05 ? go.facing : resting(at), at), much);
  }
  return Math.hypot(x, y) < 0.05 * all ? resting(t) : Math.atan2(x, y) / RAD;
}
// How many seconds of its movement have passed. stride: how many metres it goes with one round of the movement, so that feet never slide.
export function phaseAt(thing, seconds, t) {
  const play = thing.play ?? {};
  if (play.stride > 0 && seconds > 0) return (thingAt(thing, t).gone / play.stride) * seconds + (play.from ?? 0);
  return Math.max(0, t - (play.wait ?? 0)) * (play.speed ?? 1) + (play.from ?? 0);
}

// ---------- The viewer ----------
// Where the eyes are, compared with the place from which the background was seen: x, y, z in metres (z forward), turns in degrees.
export const CAMERAS = {
  still: 'Stands still',
  breath: 'Your own eyes: you stand and breathe',
  walk: 'Your own eyes: you walk towards it',
  you: 'You are there, with your own hands and feet',
  push: 'Goes in slowly',
  turn: 'You look from one side to the other',
  own: 'My own way',
  film: 'Goes along with the camera of your film',
  led: 'Moves as somebody did in a reference video',
};
export const STEP = 0.72; // metres that one step of the viewer takes
// shown: only for a film that is followed: which of its pictures is shown, and in parts of one how far before or after it.
export function eyesAt(camera, t, seconds, shown = null) {
  const { kind = 'still', much = 1 } = camera ?? {};
  const p = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  if (kind === 'still') return p;
  if (kind === 'film') {
    const { eyes, first = 0 } = camera;
    if (!eyes?.length) return p; // nobody knows it yet, see planOf
    const at = clamp((shown ?? pictureAt(camera, (camera.from ?? 0) + t * (camera.speed ?? 1), camera.loop)) - first, 0, eyes.length - 1);
    const [a, b] = [eyes[Math.floor(at)], eyes[Math.ceil(at)]];
    ['x', 'y', 'z', 'yaw', 'pitch', 'roll'].forEach((key, i) => { p[key] = mix(a[i], b[i], at % 1); });
    return p;
  }
  // Nobody ever stands completely still. Slow waves that never line up.
  const calm = (a, b, c) => Math.sin(t * a + c) * 0.6 + Math.sin(t * b + c * 1.7) * 0.4;
  if (kind === 'breath' || kind === 'walk') {
    Object.assign(p, { x: 0.006 * calm(0.9, 0.53, 1) * much, y: 0.005 * Math.sin((t * 2 * Math.PI) / 3.8) * much, yaw: 0.35 * calm(0.47, 0.83, 2) * much, pitch: 0.28 * calm(0.61, 0.39, 4) * much, roll: 0.12 * calm(0.33, 0.71, 5) * much });
  }
  if (kind === 'walk') {
    const go = camera.go ?? 1.5; // metres in all
    const [from, to] = [camera.from ?? 0.4, camera.to ?? Math.max(1, seconds - 0.4)];
    const k = clamp((t - from) / Math.max(0.1, to - from));
    // It takes a step to get going, and one to stop.
    const run = Math.min(0.3, 0.6 / Math.max(0.6, to - from));
    const eased = k < run ? (k * k) / (2 * run) : k > 1 - run ? 1 - run - ((1 - k) ** 2) / (2 * run) : k - run / 2;
    p.z = (go * eased) / (1 - run);
    const speed = clamp(Math.min(k, 1 - k) / run);
    const phase = (p.z / STEP) * Math.PI; // one step
    p.y += 0.022 * much * speed * -Math.abs(Math.sin(phase)) + 0.012 * much * speed;
    p.x += 0.014 * much * speed * Math.sin(phase);
    p.roll += 0.35 * much * speed * Math.sin(phase);
    p.pitch += 0.25 * much * speed * Math.cos(phase * 2);
  } else if (kind === 'push') p.z = (camera.go ?? 1) * soft(t / Math.max(0.1, seconds));
  else if (kind === 'turn') p.yaw += mix(camera.a ?? -8, camera.b ?? 8, soft(t / Math.max(0.1, seconds)));
  else if (kind === 'own') {
    const keys = camera.keys?.length ? camera.keys : [{ t: 0 }];
    let i = keys.findLastIndex((k) => k.t <= t);
    if (i < 0) i = 0;
    const [a, b] = [keys[i], keys[i + 1] ?? keys[i]];
    const k = b.t > a.t ? soft((t - a.t) / (b.t - a.t)) : 0;
    for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'roll']) p[key] = mix(a[key] ?? 0, b[key] ?? 0, k);
  }
  return p;
}
