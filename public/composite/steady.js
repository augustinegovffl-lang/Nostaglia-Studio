// The ground stays the same ground while somebody looks at it.
//
// A place is painted from several spots, and every point of it is shown by the painting that saw it most like the viewer does now, see nearer.js. But the blades
// of two paintings are never the same ones. Whoever walked over to a gas can saw the meadow around it go from soft tufts to single blades within half a second,
// and that right where they looked. So the paintings change places while the head turns quickly, when nobody can see it. As soon as somebody turns to something, every
// point of the ground is shown the way it suits all of the way until the next quick turn: what they still see at its end as it looks from there, and what they have
// passed by then as it looked from a step before it. Until then nothing changes any more.
//
// Only whoever walks up to something and then looks down at it sees the ground from quite another side at the end. The thing would lie on a round rug all the way: the
// meadow painted from above, seen from three metres away, and beside it a strip that was painted from there as well. So there all of the ground goes over slowly with
// every step, from how it suits the beginning of the way, see lateIn.
//
// On a long way that would show paintings from too far away, so there they still change while one walks. And at the end of a way the ground looks as it does for
// whoever stands there, so a scene that goes on from there begins with the same picture. A way can also go on in the next scene. Then both know where it begins and
// where it leads (scene.you.ground), and the ground is the same one in both.
import { clamp, focal, RAD, soft, turned } from './moves.js';
import { eyesOf, isYou } from './you.js';

const EACH = 1 / 30; // seconds from one look at the head to the next
const [TURNS, QUICK] = [35, 50]; // degrees in a second: from where on it counts as a turn, and how quick it has to be at its quickest
export const SHORT = 5; // metres. A longer way is walked as before
const RIM = 1.6; // so far beyond the edges of the picture that is seen at the end, one goes over into the other, where 1 is the edge
const DOWN = 40; // degrees. Somebody who looks down as steeply as that at the end of a way sees the ground from another side there
const [SOON, DONE] = [0.15, 0.85]; // over this part of such a way it goes over, 0 is its beginning and 1 its end
const FEW = 0.5; // metres. On a shorter way it doesn't
const STEP = 1; // metres. From so far one sees a point of the ground as large as it gets, before it goes out of the picture at its lower edge

// The quick turns of the head in a scene, and where the way after each of them ends: [{ from, to, begins, ends }], in seconds of the scene, and as eyes. ends: null on
// a long way. The first of them can have been in the scene before, then its seconds are less than nothing.
const known = new WeakMap();
export const isShort = (a, b) => Math.hypot(b.x - a.x, b.z - a.z) <= SHORT;
export function turnsOf(plan) {
  if (known.has(plan)) return known.get(plan);
  const all = [];
  const many = Math.ceil(plan.seconds / EACH - 1e-6);
  const at = Array.from({ length: many + 1 }, (_, i) => Math.min(plan.seconds, i * EACH));
  const eyes = isYou(plan) && !plan.seen ? at.map((t) => eyesOf(plan, t)) : [];
  let turn = null;
  for (let i = 1; i < eyes.length; i += 1) {
    const [a, b] = [eyes[i - 1], eyes[i]];
    const fast = Math.hypot((b.yaw - a.yaw) * Math.cos(b.pitch * RAD), b.pitch - a.pitch) / Math.max(1e-6, at[i] - at[i - 1]);
    if (fast > TURNS) { if (!turn) all.push((turn = { from: at[i - 1], top: 0 })); turn.to = at[i]; turn.top = Math.max(turn.top, fast); } else turn = null;
  }
  const quick = all.filter((x) => x.top > QUICK).map(({ from, to }) => ({ from, to, begins: eyesOf(plan, to) }));
  // Somebody may have changed the steps of this scene since then. What is too far from where it begins or ends now doesn't count any more.
  const still = (spot, now) => (spot && isShort(spot, now) ? { ...spot, roll: 0 } : null);
  const { from, to } = (eyes.length && plan.you.ground) || {};
  const began = still(from, eyes[0]);
  if (began) quick.unshift({ from: -2, to: -1, begins: began });
  quick.forEach((x, i) => {
    const end = i + 1 < quick.length ? eyesOf(plan, quick[i + 1].from) : still(to, eyes.at(-1)) ?? eyes.at(-1);
    x.ends = isShort(x.begins, end) ? end : null;
  });
  known.set(plan, quick);
  return quick;
}
// Whether somebody looks steeply down at something at the end of the way after such a turn.
export const endsDown = ({ ends }) => !!ends && ends.pitch <= -DOWN;
// From where the ground is judged at a moment. much: from 0, all of it from a, to 1, all of it along the way from one spot to another. late: how far they have gone
// over from how it looks at the beginning of the way to how it looks at its end. now: the eyes at that moment.
export function judgedAt(plan, t, now = eyesOf(plan, t)) {
  const turns = turnsOf(plan);
  const last = turns.findLast((x) => x.from <= t);
  if (!last) return { a: now, begins: now, ends: now, much: 0, late: 1 };
  const { begins, ends } = last.ends ? last : { begins: now, ends: now };
  return { a: t < last.to ? eyesOf(plan, last.from) : now, begins, ends, much: soft(clamp((t - last.from) / (last.to - last.from), 0, 1)), late: lateIn(begins, ends, now) };
}
function lateIn(begins, ends, now) {
  const [x, z] = [ends.x - begins.x, ends.z - begins.z];
  const goes = x * x + z * z;
  return goes < FEW ** 2 || !endsDown({ ends }) ? 1 : soft(clamp((((now.x - begins.x) * x + (now.z - begins.z) * z) / goes - SOON) / (DONE - SOON), 0, 1));
}
// A step towards where the eyes look at the end of the way, in the axes of the drawing: to the right, and towards the viewer. Somebody who walks backwards looks the
// other way than they go, so what they come past appears in front of their feet, and doesn't vanish there.
export const stepOf = (e) => [STEP * Math.sin(e.yaw * RAD), -STEP * Math.cos(e.yaw * RAD)];
// The same as in the shader, for one point in the axes of the drawing: to the right, up, and towards the viewer. early: as it suits the beginning of the way.
export function judgeOf({ a, begins, ends, much }, view, at, early = false, aspect = 9 / 16) {
  const [from, s, d] = [a, begins, ends].map((e) => [e.x, view.eye + e.y, -e.z]);
  const [wx, wz] = [d[0] - s[0], d[2] - s[2]];
  const goes = Math.hypot(wx, wz);
  const [lx, lz] = stepOf(ends);
  const k = goes < 0.05 ? 1 : clamp(((at[0] - lx - s[0]) * wx + (at[2] - lz - s[2]) * wz) / (goes * goes), 0, 1);
  const q = turned(ends, at.map((v, i) => v - d[i]), true);
  const f = focal(view);
  const out = q[2] > -0.05 ? 9 : Math.max(Math.abs((q[0] / -q[2]) * 2 * (f / aspect)), Math.abs(2 * view.horizon - 1 - (q[1] / -q[2]) * 2 * f));
  const seen = 1 - soft(clamp((out - 1.02) / (RIM - 1.02), 0, 1));
  return from.map((v, i) => { const on = s[i] + (d[i] - s[i]) * k; return v + ((early ? s[i] : on + (d[i] - on) * seen) - v) * much; });
}
export const STEADY = `
  uniform vec3 judgeA, judgeS, judgeD; // see judgedAt in steady.js: a, begins and ends
  uniform vec2 judgeStep; // see stepOf
  uniform float judgeMuch, judgeLate;
  uniform mat4 judgeSees; // out of the world into the picture that is seen at the end
  float lastSeen(vec3 at) { // 1 for what is still in the picture at the end of the way
    vec4 q = judgeSees * vec4(at, 1.);
    return q.w < .05 ? 0. : 1. - smoothstep(1.02, ${RIM.toFixed(2)}, max(abs(q.x), abs(q.y)) / q.w);
  }
  // early: 1 for the spot that suits the beginning of the way, the same for all of the ground, and 0 for the one that suits its end.
  // As its fourth number: 1 halfway from what is still seen at the end to what isn't, and 0 where only one of both counts.
  vec4 judgeOf(vec3 at, float early) {
    if (judgeMuch <= 0.) return vec4(judgeA, 0.);
    vec2 way = judgeD.xz - judgeS.xz;
    float goes = length(way), seen = lastSeen(at);
    vec3 on = goes < .05 ? judgeD : mix(judgeS, judgeD, clamp(dot(at.xz - judgeStep - judgeS.xz, way) / (goes * goes), 0., 1.));
    return vec4(mix(judgeA, mix(mix(on, judgeD, seen), judgeS, early), judgeMuch), goes < .05 ? 0. : (1. - early) * judgeMuch * 4. * seen * (1. - seen));
  }
`;
