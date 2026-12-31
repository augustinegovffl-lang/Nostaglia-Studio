// The viewer's own body on a way that is given: where the eyes are at every moment comes from a movement that was measured in a film, see
// src/motions.js, and the legs, the back and the arms are worked out so that they belong to it. Only numbers, like in you.js.
//
// scene.camera { kind: 'led', eyes: [[x, y, z, yaw, pitch, roll], ...], body, hands }
//   eyes: 24 of them a second. x, y, z in metres from the place where somebody of view.eye stands in the beginning (z forward), yaw in degrees to the
//   right, pitch above (more than 0) or below the horizon, roll. After the last one the eyes stay there.
//   body: false leaves the own body out.  hands: [{ hand, how, at, to }], for example a hand that waves
import { clamp, focal, mix, RAD, soft } from './moves.js';
import { postureOf } from '../encounter/posture.js';
import { planWalk } from '../encounter/walk.js';

export const LED_FPS = 24;
const GOES = 0.3; // metres a second: slower than that somebody only shifts their weight
const FAR_ROUND = 32; // degrees that a head turns before the feet follow
const STILL = { x: 0, z: 0, turn: 0, bob: 0, sway: 0, settle: 0, speed: 0, twist: 0, roll: 0, yaw: 0, nod: 0 };
const STEPS_AHEAD = 0.42; // metres
const mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
const level = (view) => Math.atan((view.horizon - 0.5) / focal(view)) / RAD; // how far above the horizon the middle of the background looks
const around = (list, far) => list.map((_, i) => mean(list.slice(Math.max(0, i - far), i + far + 1)));

export function ledAt({ eyes }, t) {
  const at = clamp(t * LED_FPS, 0, eyes.length - 1);
  const [a, b] = [eyes[Math.floor(at)], eyes[Math.ceil(at)]];
  return a.map((v, i) => mix(v, b[i], at % 1));
}
// As eyesAt() gives it: turns compared with the picture that is the background.
export function ledEyes({ camera, view }, t) {
  const [x, y, z, yaw, pitch, roll] = ledAt(camera, t);
  return { x, y, z, yaw, pitch: pitch - level(view), roll };
}
// Where the feet have to go so that the eyes get there: the parts in which somebody walks, and the turns on the spot between them.
// The eyes are in front of the feet, and further when somebody looks down, so the way of the body is another one than that of the eyes.
export function stepsFor(eyes, size = 1) {
  const yaw = around(eyes.map((e) => e[3]), 6);
  const slow = around(yaw, 20);
  const below = eyes.map((e, i) => { const { eye } = postureOf({ walk: { ...STILL, turn: slow[i] * RAD }, look: { yaw: e[3] * RAD, pitch: e[4] * RAD }, crouch: clamp(-e[1] / 0.6), size }); 
    // Whoever looks far down while they go sees where they step: the feet are then a little in front of the eyes.
    const ahead = STEPS_AHEAD * size * soft((-e[4] - 30) / 20);
    return [e[0] - eye[0] + Math.sin(slow[i] * RAD) * ahead, e[2] + eye[2] + Math.cos(slow[i] * RAD) * ahead];
  });
  const [x, z] = [0, 1].map((k) => around(below.map((p) => p[k]), 8));
  const speed = around(x.map((_, i) => { const [a, b] = [Math.max(0, i - 3), Math.min(x.length - 1, i + 3)]; return (Math.hypot(x[b] - x[a], z[b] - z[a]) / Math.max(1, b - a)) * LED_FPS; }), 4);
  const walks = [];
  for (let i = 0; i < speed.length; i += 1) {
    if (speed[i] < GOES) continue;
    const first = i;
    while (i + 1 < speed.length && speed[i + 1] >= GOES) i += 1;
    const [a, b] = [Math.max(0, first - 5), Math.min(x.length - 1, i + 5)];
    if (Math.hypot(x[b] - x[a], z[b] - z[a]) < 0.25) continue;
    const points = [];
    for (let k = a; k <= b; k += 1) { const p = [x[k], -z[k]]; const last = points.at(-1); if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.3 || k === b) points.push(p); }
    if (points.length > 2 && Math.hypot(points.at(-1)[0] - points.at(-2)[0], points.at(-1)[1] - points.at(-2)[1]) < 0.2) points.splice(-2, 1); // no small hook at the end
    // The body turns most of the way into the direction of the steps, and the head looks where it looked. Steps back are taken without turning around.
    const heading = Math.atan2(points.at(-1)[0] - points[0][0], points[0][1] - points.at(-1)[1]) / RAD;
    const looks = mean(yaw.slice(a, b + 1));
    const off = ((heading - looks + 540) % 360) - 180;
    walks.push({ from: a / LED_FPS, to: b / LED_FPS, points, start: 0.35, stop: 0.5, face: (looks + (Math.abs(off) < 80 ? 0.5 * off : 0)) * RAD });
  }
  // Whoever slowly leans over to somewhere else takes a small step after it.
  const spot = (t) => { const i = Math.round(clamp(t * LED_FPS, 0, x.length - 1)); return [x[i], -z[i]]; };
  let stands = spot(0);
  for (let i = 0; i < x.length - 12; i += 1) {
    const t = i / LED_FPS;
    const busy = walks.find((w) => t >= w.from - 1 && t <= w.to);
    if (busy) { if (t >= busy.from) stands = busy.points.at(-1); continue; }
    const goal = spot(t + 0.5);
    if (Math.hypot(spot(t)[0] - stands[0], spot(t)[1] - stands[1]) < 0.2) continue;
    walks.push({ from: t, to: t + 0.8, points: [stands, goal], start: 0.3, stop: 0.3, face: walks.findLast((w) => w.to <= t)?.face ?? yaw[i] * RAD });
    walks.sort((a, b) => a.from - b.from);
    stands = goal;
  }
  const turns = [{ at: -1, to: yaw[0] * RAD, over: 0.01 }];
  let facing = yaw[0];
  for (let i = 0; i < yaw.length; i += 1) {
    const t = i / LED_FPS;
    const walk = walks.find((w) => t >= w.from && t <= w.to + 0.3);
    if (walk) { facing = walk.face / RAD; continue; }
    if (Math.abs(yaw[i] - facing) < FAR_ROUND || walks.some((w) => t < w.from && t > w.from - 0.6)) continue;
    const goal = yaw[Math.min(yaw.length - 1, i + 14)];
    turns.push({ at: t, to: goal * RAD, over: 0.9 });
    facing = goal;
    i += 20;
  }
  return { start: [x[0], -z[0]], walks, turns };
}
// The place of tell() in you.js. body: from bodyFor().
export function leadOf({ camera, seconds }, { size, tall }) {
  const hands = { right: [], left: [] };
  for (const { hand, ...h } of camera.hands ?? []) hands[hand].push(h);
  return { size, tall, ...stepsFor(camera.eyes, size), looks: [], back: [], hands, holds: [], does: [], changes: {}, sounds: [], problems: [], seconds, led: true };
}
// The place of youOf() in you.js: the body at every moment.
export function ledBody(plan) {
  const { you, camera, view } = plan;
  const seconds = Math.max(plan.seconds, camera.eyes.length / LED_FPS) + 1;
  const walk = planWalk({ walks: you.walks, turns: you.turns, seconds, tall: you.tall, gentle: true });
  const parts = you.walks.length > 0;
  let last = null;
  const body = (t) => {
    if (last?.t === t) return last;
    const [x, y, z, yaw, pitch, roll] = ledAt(camera, t);
    const goal = [x, view.eye + y, -z];
    // The measured shaking of the head is already in the eyes, so the walk adds none. A tilted head tilts the back only a little.
    const w = { ...walk.at(t), yaw: 0, nod: 0, roll: (-roll * RAD) / 4, ...(!parts && { x: you.start[0], z: you.start[1] }) };
    const look = { yaw: yaw * RAD, pitch: pitch * RAD };
    // As deep as it takes for the eyes to be that low. What bending the knees can't do, the whole body does.
    const high = (crouch) => postureOf({ walk: w, look, crouch, size: you.size }).eye[1];
    let [low, most] = [0, 1];
    for (let i = 0; i < 12; i += 1) { const half = (low + most) / 2; if (high(half) > goal[1]) low = half; else most = half; }
    const crouch = (low + most) / 2;
    const { eye } = postureOf({ walk: w, look, crouch, size: you.size });
    return (last = { t, walk: { ...w, x: w.x + goal[0] - eye[0], z: w.z + goal[2] - eye[2], bob: w.bob + clamp(goal[1] - eye[1], -0.06, 0.06) }, look, crouch, lean: 0 });
  };
  // Somebody who goes aside while walking would put one foot across the other. So every foot comes down on its own side of the body, for as long as it stands.
  const { landings } = walk;
  const beside = landings.map((l, i) => {
    const until = landings.slice(i + 1).find((n) => n.right === l.right)?.time ?? plan.seconds;
    let [sum, count] = [0, 0];
    for (let t = l.time; t <= until; t += 0.1) { const { walk: w } = body(t); sum += (l.x - w.x) * Math.cos(w.turn) + (l.z - w.z) * Math.sin(w.turn); count += 1; }
    const side = (sum / count) * (l.right ? 1 : -1);
    return { l, turn: body(l.time).walk.turn, by: clamp(0.1 * you.size - side, 0, 0.3) * (l.right ? 1 : -1) };
  });
  for (const { l, turn, by } of beside) { l.x += Math.cos(turn) * by; l.z += Math.sin(turn) * by; }
  last = null;
  return { you, walk, body, eyes: (t) => ledEyes(plan, t), where: () => null, steps: walk.landings.map(({ time, right }) => ({ t: Math.round(time * 1000) / 1000, right })), car: () => null };
}
