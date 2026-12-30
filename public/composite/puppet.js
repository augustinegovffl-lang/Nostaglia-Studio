// A flat picture with joints, in motion. The movements are the ones that the app teaches every figure with a skeleton (walking, waving, reaching out,
// sitting …), see public/figures/moves3d.js. So there is a skeleton behind the picture that nobody sees: as tall as whoever is drawn, with arms and legs
// as long as theirs. It moves in space, and every part of the picture turns the way in which its bone is seen from the viewer. A leg that comes towards
// the viewer gets shorter and its foot lower, as it does for everybody who looks at somebody walking.
//
// The picture itself stays as it is. It is laid into a second one, the sheet, part by part and the furthest one first, and that is what stands in the
// scene: with the same light, shadow and mirror as every other flat picture.
import * as THREE from 'three';
import { EYES } from './eyes.js';
import { angle, boneOf, BONES, DRAWN, isAside, jointNumber, jointOf, LIMBS, long, orderOf, restOf, shortest, turned, twinOf, waysOf } from './joints.js';
import { clamp, mix, RAD, soft } from './moves.js';

const V = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const between = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;
const JOINTS = 2 + LIMBS.length * 3;

// ---------- The skeleton behind it ----------
const NAMES = { 'left arm': ['LeftArm', 'LeftForeArm', 'LeftHand'], 'right arm': ['RightArm', 'RightForeArm', 'RightHand'], 'left leg': ['LeftUpLeg', 'LeftLeg', 'LeftFoot'], 'right leg': ['RightUpLeg', 'RightLeg', 'RightFoot'] };
// skin and thick: see jointsWithin and partsOf in joints.js. foot: where it touches the ground, in heights of the picture as well. Limbs that can't be
// seen are as long as they usually are, so that the rest can move. soles: where every shoe ends. Gives how long everything is, with 1 for the height of
// the picture.
export function measures(skin, thick, foot, soles = {}) {
  const has = (what) => ['left', 'right'].map((s) => `${s} ${what}`).filter((l) => skin.limbs[l]);
  const part = (l, i) => long(V(jointOf(skin, l, i + 1), jointOf(skin, l, i)));
  const most = (list, i, usual) => (list.length ? Math.max(...list.map((l) => part(l, i))) : usual);
  const [arms, legs] = [has('arm'), has('leg')];
  const body = Math.max(0.02, long(V(skin.neck, skin.hips)));
  const aside = isAside(skin.turn);
  const seen = Math.max(0.5, Math.cos(skin.turn * RAD));
  const apart = (list) => (list.length === 2 && !aside ? Math.abs(skin.limbs[list[0]][0][0] - skin.limbs[list[1]][0][0]) / 2 / seen : null);
  // The longer leg is the one that is seen best: the other one is often bent, or a little further away.
  const above = Object.fromEntries(legs.map((l) => { const all = part(l, 0) + part(l, 1); return [l, clamp((soles[l] ?? foot[1]) - skin.limbs[l][2][1], 0.03 * all, 0.8 * all)]; }));
  const best = legs.reduce((a, l) => (!a || part(l, 0) + part(l, 1) + above[l] > part(a, 0) + part(a, 1) + above[a] ? l : a), null);
  const [thigh, shin, ankle] = best ? [part(best, 0), part(best, 1), above[best]] : [0.85 * body, 0.85 * body, 0.17 * body];
  const up = (p) => ((p[0] - skin.hips[0]) * (skin.neck[0] - skin.hips[0]) + (p[1] - skin.hips[1]) * (skin.neck[1] - skin.hips[1])) / body;
  const leg = thick['left leg'] ?? thick['right leg'] ?? 0.3 * body;
  return {
    body, thigh, shin, ankle, above, foot: 1.7 * leg, head: Math.max(0.02, long(V(skin.top, skin.neck))),
    upper: most(arms, 0, 0.55 * body), fore: most(arms, 1, 0.45 * body),
    hips: Math.max(0.01, apart(legs) ?? 0.45 * thick.torso), shoulders: Math.max(0.02, apart(arms) ?? 0.9 * thick.torso),
    shoulder: arms.length ? clamp(mean(arms.map((l) => up(skin.limbs[l][0]))), 0.4 * body, 1.05 * body) : 0.9 * body,
    wide: thick.torso, skull: thick.head, leg, grounded: legs.length > 0,
  };
}
// The same as a file, as figure3d.js reads it: bones with the names that every program knows, and boxes where the body is, so an arm hangs beside it.
export function stickOf(m) {
  const nodes = [];
  const node = (name, translation, children = [], more = {}) => { nodes.push({ name, translation, children, ...more }); return nodes.length - 1; };
  const box = (name, [x, y, z], [w, h, d]) => node(name, [x, y, z], [], { mesh: 0, scale: [w, h, d] });
  const side = (s, x) => {
    const toe = node(`${s}ToeBase`, [0, -0.9 * m.ankle, m.foot]);
    const leg = node(`${s}UpLeg`, [x * m.hips, 0, 0], [node(`${s}Leg`, [0, -m.thigh, 0], [node(`${s}Foot`, [0, -m.shin, 0], [toe])])]);
    const arm = node(`${s}Arm`, [x * m.shoulders, m.shoulder - 0.15 * m.body, 0], [node(`${s}ForeArm`, [x * m.upper, 0, 0], [node(`${s}Hand`, [x * m.fore, 0, 0])])]);
    return { leg, arm };
  };
  const [left, right] = [side('Left', 1), side('Right', -1)];
  const head = node('Head', [0, 0.85 * m.body, 0], [box('skull', [0, m.head / 2, 0], [2 * m.skull, m.head, 2 * m.skull])]);
  const spine = node('Spine', [0, 0.15 * m.body, 0], [head, left.arm, right.arm, box('chest', [0, 0.4 * m.body, 0], [2 * m.wide, 0.85 * m.body, m.wide])]);
  const high = m.ankle + m.shin + m.thigh;
  const hips = node('Hips', [0, high, 0], [left.leg, right.leg, spine, box('seat', [0, -0.1 * m.thigh, 0], [2 * (m.hips + m.leg), 0.5 * m.thigh, m.wide]), box('ground', [0, 0.005 - high, 0], [m.hips, 0.01, m.hips])]);
  // One cube, one long, one wide and one high.
  const corners = new Float32Array(Array.from({ length: 8 }, (_, i) => [i & 1, (i >> 1) & 1, i >> 2].map((v) => v - 0.5)).flat());
  const faces = new Uint16Array([0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5]);
  const bytes = new Uint8Array(corners.byteLength + faces.byteLength);
  bytes.set(new Uint8Array(corners.buffer), 0);
  bytes.set(new Uint8Array(faces.buffer), corners.byteLength);
  return new TextEncoder().encode(JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [hips] }], nodes: nodes.map(({ children, ...n }) => ({ ...n, ...(children.length && { children }) })),
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] }, { bufferView: 1, componentType: 5123, count: faces.length, type: 'SCALAR' }],
    bufferViews: [{ buffer: 0, byteLength: corners.byteLength }, { buffer: 0, byteOffset: corners.byteLength, byteLength: faces.byteLength }],
    buffers: [{ byteLength: bytes.length, uri: `data:application/octet-stream;base64,${btoa(String.fromCharCode(...bytes))}` }],
  }));
}

// ---------- From the skeleton to the picture ----------
// Which limbs a movement needs. All others stay as they were drawn, unless somebody who stands or walks has already let them hang.
const NEEDS = { 'Waves goodbye': ['right arm'], 'Reaches forward': ['right arm'] };
// How much every limb follows the skeleton at a moment, from 0, as it was drawn, to 1. state: for set() of figure3d.js. rest: what the limbs do that the
// movement doesn't need. arms: false when they always stay as they were drawn.
export function sharesOf(state, { rest = 0, arms = true, swap = false } = {}) {
  const of = (clip) => (l) => (!clip || clip === DRAWN ? 0 : NEEDS[clip] ? Math.max(rest, NEEDS[clip].includes(l) ? 1 : 0) : 1);
  let all = Object.fromEntries(LIMBS.map((l) => [l, of(state.clip)(l)]));
  for (const over of [state.blend].flat().filter(Boolean)) { const next = of(over.clip); all = Object.fromEntries(LIMBS.map((l) => [l, mix(all[l], next(l), clamp(over.much))])); }
  if (!arms) for (const l of LIMBS.slice(0, 2)) all[l] = 0;
  // Seen from the other side, its right hand is the left one of the picture.
  return swap ? Object.fromEntries(LIMBS.map((l) => [l, all[twinOf(l)]])) : all;
}
// How much of a movement is seen at a moment, while one goes over into the next.
const muchOf = (state, clip) => [state.blend].flat().filter(Boolean).reduce((v, over) => mix(v, over.clip === clip ? 1 : 0, clamp(over.much)), state.clip === clip ? 1 : 0);
// How far something is seen, compared with how far it is: a hand that is held out to the viewer is larger. eye: [across, up, away] from where the picture
// touches the ground, in heights of the picture.
const seenFrom = ([ex, ey, away]) => ([x, y, near]) => { const f = away > 0.2 ? clamp(away / Math.max(0.05, away - near), 0.6, 1.7) : 1; return { x: ex + (x - ex) * f, y: ey + (y - ey) * f, f }; };

// An arm whose hand has to be at one point bends at its elbow, in the picture itself. Pointed at the viewer it looks a little shorter, and when the point is
// too far away a little longer. from: the shoulder. to: the hand. parts: how long the upper arm and the rest are. out: to which side the elbow goes, 1 is
// clockwise. Gives the two directions and how long both are then.
export function bentTo(from, to, [upper, lower], out) {
  const [far, all] = [long(V(to, from)), upper + lower];
  const k = far > all * 0.99 ? Math.min(1.35, far / (all * 0.99)) : clamp((far / all) * 1.2, 0.6, 1);
  const [a, b] = [upper * k, lower * k];
  const d = clamp(far, Math.abs(a - b) + 1e-4, a + b - 1e-6);
  const first = angle(V(to, from)) + out * Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const elbow = add(from, [Math.cos(first) * a, Math.sin(first) * a]);
  const reach = add(from, V(to, from).map((v) => (v * d) / Math.max(1e-6, far)));
  return { turns: [first, angle(V(reach, elbow))], along: [a, b] };
}
// One pose of the picture. bones: from readIn, the skeleton at this moment. limbs: how much each limb follows it. toes: how far each foot is tipped.
// goals: [{ limb, to: [across, up, near], much }], where a hand has to be. Gives { now, bones }: where every joint of the picture is, in the order of
// jointNumber, and how far every part has turned, for the shader below. everybody: the limbs that there are, also the ones that are drawn twice.
export function poseOf({ skin, foot, everybody, still, seen, limbs, goals = [], eye, breath = 0 }) {
  const look = seenFrom(eye);
  const flat = ({ x, y }) => [foot[0] + x, foot[1] - y];
  const spot = (p) => [p[0] - foot[0], foot[1] - p[1], 0];
  const aside = Math.abs(Math.sin(skin.turn * RAD));
  const now = Object.fromEntries(['hips', 'neck'].map((k) => [k, skin[k]]));
  const bones = {};
  const joints = {};
  const feet = {}; // where every ankle is: [across, up, near]
  // The legs first, because they carry everything else.
  const legs = everybody.filter((l) => l.endsWith('leg'));
  const moved = [];
  const chain = (l, root, parts) => {
    const J = [0, 1, 2].map((i) => jointOf(skin, limbs[l].from, i));
    const at = [root];
    parts.forEach((b, i) => { if (i < 2) at.push(add(at[i], turned(V(J[i + 1], J[i]).map((v) => v * b.along), b.turn))); });
    joints[l] = at;
    bones[l] = parts;
  };
  // The two bones of a limb, as they are seen. root: [across, up, near] of where it begins.
  const seenLimb = (l, root, middle, lower = 0) => {
    const J = [0, 1, 2].map((i) => jointOf(skin, limbs[l].from, i));
    const { ways: [one, two] } = seen.limbs[l];
    const elbow = root.map((v, i) => v + one[i] + (i === 1 ? lower / 2 : 0));
    const end = elbow.map((v, i) => v + two[i] + (i === 1 ? lower / 2 : 0));
    const [a, b, c] = [root, elbow, end].map(look);
    const [first, second] = [V(flat(b), flat(a)), V(flat(c), flat(b))];
    const rest = [V(J[1], J[0]), V(J[2], J[1])];
    // Around the middle of the way that an arm can go, so it doesn't jump from one side to the other when it points up.
    const within = (v) => middle + shortest(angle(v) - middle);
    const t1 = within(first) - within(rest[0]);
    const t2 = t1 + shortest(angle(second) - angle(rest[1]) - t1);
    const fit = (v, r) => clamp(long(v) / Math.max(1e-6, long(r)), 0.25, 1.4);
    return { parts: [{ turn: t1, along: fit(first, rest[0]), across: clamp((a.f + b.f) / 2, 0.8, 1.35) }, { turn: t2, along: fit(second, rest[1]), across: clamp((b.f + c.f) / 2, 0.8, 1.35) }], f: clamp(c.f, 0.75, 1.6), end };
  };
  const mixed = (a, b, k) => ({ turn: mix(a.turn, b.turn, k), along: mix(a.along, b.along, k), across: mix(a.across ?? 1, b.across ?? 1, k) });
  for (const l of legs) {
    const { much, from } = limbs[l];
    const J = [0, 1, 2].map((i) => jointOf(skin, from, i));
    const [x, y] = spot(J[0]);
    const { root } = seen.limbs[l];
    const lower = (still.above?.[from] ?? still.ankle ?? 0) - (still.ankle ?? 0); // so that the sole of this one is where the sole of the skeleton is
    // As drawn it only shifts its weight, and the foot stays where it is.
    const drawn = [x + root[0] * 0.6, y, 0];
    const [p3, p2] = [[x + root[0], still.hips + root[1], root[2]], drawn];
    const at = look(between(p2, p3, much));
    const begin = flat(at);
    moved.push(V(begin, J[0]));
    const [was, is] = [V(J[2], J[0]), V(J[2], begin)];
    const kept = { turn: shortest(angle(is) - angle(was)), along: long(is) / Math.max(1e-6, long(was)), across: 1 };
    const { parts: [a, b], f, end } = seenLimb(l, p3, Math.PI / 2, lower);
    feet[l] = between(spot(J[2]), end, much);
    chain(l, begin, [mixed(kept, a, much), mixed(kept, b, much), { turn: -seen.limbs[l].tip * much, along: mix(1, f, much), across: mix(1, f, much) }]);
  }
  // Whoever has no legs in the picture still goes up and down with the steps.
  const shift = moved.length ? [mean(moved.map((v) => v[0])), mean(moved.map((v) => v[1]))] : [seen.hips[0] * 0.6, -seen.hips[1]];
  now.hips = add(skin.hips, shift);
  bones.pelvis = { turn: seen.lean.hips, along: 1, across: 1 };
  bones.torso = { turn: seen.lean.chest, along: 1 + 0.006 * breath, across: 1 };
  now.neck = add(now.hips, turned(V(skin.neck, skin.hips).map((v) => v * bones.torso.along), bones.torso.turn));
  bones.head = { turn: seen.lean.head, along: 1, across: 1 };
  for (const l of everybody.filter((x) => x.endsWith('arm'))) {
    const { much, from } = limbs[l];
    const J = [0, 1, 2].map((i) => jointOf(skin, from, i));
    const [dx, dy] = seen.limbs[l].root;
    const begin = add(add(now.hips, turned(V(J[0], skin.hips).map((v) => v * bones.torso.along), bones.torso.turn)), [dx * aside, -dy * aside]);
    const [x, y] = spot(begin);
    const middle = isAside(skin.turn) || skin.turn ? (skin.turn > 0 ? 0 : Math.PI) : J[0][0] < skin.neck[0] ? Math.PI : 0;
    const { parts: [a, b], f } = seenLimb(l, [x, y, 0], middle);
    const kept = { turn: bones.torso.turn, along: 1, across: 1 };
    const parts = [mixed(kept, a, much), mixed(kept, b, much)];
    parts.push({ turn: parts[1].turn, along: mix(1, f, much), across: mix(1, f, much) });
    chain(l, begin, parts);
    // Where the hand has to be to take something. The elbow goes away from the body, and from the side to the back.
    for (const goal of goals.filter((g) => g.limb === l && g.much > 0)) {
      const seen_ = look([goal.to[0], goal.to[1], Math.max(0, goal.to[2])]);
      const palm = V(skin.limbs[from][2], J[2]);
      const f_ = clamp(seen_.f, 1, 1.45);
      const out = Math.abs(skin.turn) >= 45 ? Math.sign(skin.turn) : J[0][0] < skin.neck[0] ? 1 : -1;
      const { turns: [t1, t2], along: [a1, a2] } = bentTo(begin, flat(seen_), [long(V(J[1], J[0])), long(V(J[2], J[1])) + long(palm) * f_], out);
      const near = (is, was, now_) => { const t = middle + shortest(is - middle) - (middle + shortest(was - middle)); return now_ + shortest(t - now_); };
      const one = near(t1, angle(V(J[1], J[0])), parts[0].turn);
      const two = one + shortest(near(t2, angle(V(J[2], J[1])), parts[1].turn) - one);
      const ends = [{ turn: one, along: a1 / long(V(J[1], J[0])), across: 1 }, { turn: two, along: Math.max(0.2, (a2 - long(palm) * f_) / long(V(J[2], J[1]))), across: 1 }, { turn: two, along: f_, across: f_ }];
      chain(l, begin, parts.map((p, i) => mixed(p, ends[i], clamp(goal.much))));
    }
  }
  return { now, joints, bones, feet };
}
// Where the hand of an arm is in a pose, in heights of the picture.
export const handIn = ({ joints, bones }, skin, l, from = l) => joints[l] && add(joints[l][2], turned(V(skin.limbs[from][2], jointOf(skin, from, 2)).map((v) => v * bones[l][2].along), bones[l][2].turn));

// ---------- Drawing ----------
const VERTEX = `
  attribute vec4 hangs; // around which joint it turns, the bone before and behind that, and how much it goes with the second one
  uniform vec4 joint[${JOINTS}]; // where every joint is drawn, and where it is now
  uniform vec4 bone[${BONES.length + 1}]; // how far it has turned, and how much longer and thicker it has become
  uniform vec2 way[${BONES.length + 1}]; // along which line it is drawn
  uniform vec4 frame; // what of the plane is on the sheet: left, top, 1 / width, 1 / height
  uniform float aspect;
  varying vec2 at, spot;
  vec2 stretched(vec2 v, int i) { vec2 w = way[i], n = vec2(-w.y, w.x); return w * dot(v, w) * bone[i].y + n * dot(v, n) * bone[i].z; }
  void main() {
    ivec4 k = ivec4(hangs + .5);
    vec4 j = joint[k.x];
    vec2 v = position.xy - j.xy;
    vec2 q = mix(stretched(v, k.y), stretched(v, k.z), hangs.w);
    float a = mix(bone[k.y].x, bone[k.z].x, hangs.w);
    vec2 p = j.zw + vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
    at = vec2(position.x / aspect, position.y);
    spot = position.xy;
    gl_Position = vec4((p - frame.xy) * frame.zw * 2. - 1., 0., 1.);
  }
`;
const WHEELS = 4;
const FRAGMENT = `
  precision highp float;
  uniform sampler2D map, own, fill; // the picture itself, which of its points belong to which part, and the colours of what was hidden (and where it is at all)
  uniform vec2 points;
  uniform vec4 which;
  uniform float shade;
  uniform bool face, still;
  uniform vec4 wheel[${WHEELS}];
  uniform vec4 cap; // the round end with which an arm begins in its shoulder: where, how large it is drawn, and how thick the line around it is
  uniform vec4 root; // to where the arm goes from there, how far it has turned, 0 to 1, and how large that round end is then
  uniform vec3 ink;
  varying vec2 at, spot;
  ${EYES}
  void main() {
    vec2 uv = at;
    if (still) for (int i = 0; i < ${WHEELS}; i++) if (wheel[i].z > 0.) {
      vec2 d = (uv - wheel[i].xy) * points / points.y;
      if (length(d) < wheel[i].z) { float c = cos(wheel[i].w), s = sin(wheel[i].w); uv = wheel[i].xy + mat2(c, -s, s, c) * d * points.y / points; }
    }
    vec4 p = texture2D(map, uv);
    vec4 f = texture2D(fill, at);
    float mine = smoothstep(.25, .75, dot(texture2D(own, at), which));
    vec2 from = spot - cap.xy;
    float d = length(from), fine = max(fwidth(d), 1e-5);
    if (root.z > 0.) {
      // A sleeve that was drawn raised has an edge where it begins. Now that it has turned, nothing of that may stick out, and no line may go across it.
      float along = dot(from, root.xy) / root.w;
      mine *= 1. - root.z * (1. - smoothstep(.2, .4, along)) * clamp((d - root.w) / fine + .5, 0., 1.);
      if (cap.w > 0. && p.a > .003) {
        vec3 to = ink - f.rgb;
        float line = clamp(3. * dot(p.rgb / p.a - f.rgb, to) / max(dot(to, to), 1e-4) - .4, 0., 1.);
        p.rgb = mix(p.rgb, f.rgb * p.a, root.z * line * (1. - smoothstep(.35, .8, along)) * clamp((root.w - 1.2 * cap.w - d) / fine + .5, 0., 1.));
      }
    }
    float all = max(mine, smoothstep(.25, .75, f.a));
    if (face && eyeSize.x > 0. && p.a > .003) { vec2 h = at * vec2(points.x / points.y, 1.); p.rgb = withEyes(p.rgb / p.a, at, max(length(dFdx(h)), length(dFdy(h)))) * p.a; }
    vec4 c = p * mine + vec4(f.rgb, 1.) * (all - mine);
    if (cap.z > 0.) {
      vec3 tone = mix(f.rgb, ink, cap.w > 0. ? clamp((d - cap.z + cap.w) / fine + .5, 0., 1.) : 0.);
      c += vec4(tone, 1.) * clamp((cap.z - d) / fine + .5, 0., 1.) * (1. - c.a);
    }
    if (c.a < .002) discard;
    gl_FragColor = vec4(c.rgb * shade, c.a);
  }
`;
const SMALL = 640; // points of the picture in which the parts are looked for
const FINEST = 1500; // points of the sheet for one height of the picture, at most

// Cutting a picture takes a second or so. That happens beside the page, so nothing stands still meanwhile, and what was cut last is kept for the next time.
let helper = null;
const waiting = new Map();
function beside(picture, skin) {
  helper ??= new Worker(new URL('./cut-worker.js', import.meta.url), { type: 'module' });
  helper.onmessage ??= ({ data: { id, made, error } }) => { const w = waiting.get(id); waiting.delete(id); if (error) w.no(new Error(error)); else w.yes(made); };
  helper.onerror ??= (e) => { for (const w of waiting.values()) w.no(new Error(e.message || 'The picture could not be cut into its parts.')); waiting.clear(); helper = null; };
  const id = (beside.last = (beside.last ?? 0) + 1);
  return new Promise((yes, no) => { waiting.set(id, { yes, no }); helper.postMessage({ id, picture, skin }); });
}
const KEPT = 4;
const kept = new Map(); // what was cut last
// What is the same for everybody in the scene who has this picture: which part is which, what was hidden, and the nets. image: a canvas with it, name:
// another one for every other picture. skin and foot: in heights of it.
export async function cutUp(image, skin, foot, name = null) {
  const key = name && JSON.stringify([name, skin]);
  let made = key && kept.get(key);
  if (!made) {
    const s = Math.min(1, SMALL / Math.max(image.width, image.height));
    const [w, h] = [image.width, image.height].map((v) => Math.max(8, Math.round(v * s)));
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(image, 0, 0, w, h);
    const { data } = pen.getImageData(0, 0, w, h);
    made = beside({ data, width: w, height: h }, skin);
    if (key) { kept.set(key, made); made.catch(() => kept.delete(key)); }
  } else kept.delete(key), kept.set(key, made); // the latest one is the last one to go
  while (kept.size > KEPT) kept.delete(kept.keys().next().value);
  const { width: w, height: h, skin: better, thick, soles, ink, layers, pages } = await made;
  const lay = (data) => Object.assign(new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType), { colorSpace: THREE.NoColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, needsUpdate: true });
  const own = layers.map(({ name: part, fill, page, place, cap, net }) => {
    const shape = new THREE.BufferGeometry();
    const position = new Float32Array((net.at.length / 2) * 3);
    for (let i = 0; i < net.at.length / 2; i += 1) { position[i * 3] = net.at[i * 2]; position[i * 3 + 1] = net.at[i * 2 + 1]; }
    shape.setAttribute('position', new THREE.BufferAttribute(position, 3)).setAttribute('hangs', new THREE.BufferAttribute(net.hangs, 4)).setIndex(new THREE.BufferAttribute(net.index, 1));
    return { name: part, shape, fill: lay(fill), page, place, cap };
  });
  const sheets = pages.map(lay);
  return { skin: better, foot, thick, ink, layers: own, pages: sheets, aspect: w / h, measures: measures(better, thick, foot, soles), dispose() { for (const l of own) { l.shape.dispose(); l.fill.dispose(); } for (const p of sheets) p.dispose(); } };
}

// Somebody in the scene who has such a picture. cut: from cutUp. map: the texture of the picture, points: how many it has.
// high: how many points high the film is.
export async function makePuppet(cut, { renderer, map, points, high: seen = 1920, most = 4096 }) {
  const { load, alive } = await import('../figures/figure3d.js');
  const { skin, foot, thick, aspect, measures: m } = cut;
  const figure = await load(stickOf(m));
  const node = (name) => figure.object.getObjectByName(name);
  const nodes = Object.fromEntries(LIMBS.map((l) => [l, NAMES[l].map(node)]));
  const [hips, chest, head] = ['Hips', 'Spine', 'Head'].map(node);
  // Somebody who looks to the left is seen as in a mirror, so what the app does with the right hand is done by the nearer one.
  const swap = skin.turn < 0;
  // From the side the second arm or leg is often hidden right behind the first one. As soon as they move it is seen, and it is the same once more.
  const doubles = isAside(skin.turn) ? LIMBS.filter((l) => !skin.limbs[l] && skin.limbs[twinOf(l)]) : [];
  const everybody = [...LIMBS.filter((l) => skin.limbs[l]), ...doubles];
  const at = (o) => { const e = o.matrixWorld.elements; return [e[12], e[13], e[14]]; };
  const up = (o) => { const e = o.matrixWorld.elements; const l = Math.hypot(e[4], e[5], e[6]) || 1; return [e[4] / l, e[5] / l, e[6] / l]; };
  const ahead = (o) => { const e = o.matrixWorld.elements; const l = Math.hypot(e[8], e[9], e[10]) || 1; return [e[8] / l, e[9] / l, e[10] / l]; };
  const less = (a, b) => a.map((v, i) => v - b[i]);
  figure.object.updateMatrixWorld(true);
  figure.set(0, { clip: 'Stands' });
  const high = m.ankle + m.shin + m.thigh;
  const REST = Object.fromEntries(LIMBS.map((l) => { const x = l.startsWith('left') ? 1 : -1; return [l, l.endsWith('leg') ? [x * m.hips, high, 0] : [x * m.shoulders, high + m.shoulder, 0]]; }));

  // ---------- The sheet ----------
  const box = [0, 0, aspect, 1];
  const grow = (x, y, left, top, right, bottom) => { box[0] = Math.min(box[0], x - left); box[1] = Math.min(box[1], y - top); box[2] = Math.max(box[2], x + right); box[3] = Math.max(box[3], y + bottom); };
  for (const [l, [p]] of Object.entries(skin.limbs)) {
    if (l.endsWith('arm')) { const r = 1.3 * (m.upper + m.fore * 1.25) + 2 * thick[l]; grow(...p, r, r, r, r); } else { const r = 1.1 * (m.thigh + m.shin) + 2 * thick[l] + m.foot; grow(...p, 0.9 * r, 0, 0.9 * r, r + 0.05); }
  }
  const frame = [box[0] - 0.03, box[1] - 0.03, box[2] + 0.03, box[3] + 0.03];
  const [wide, tall] = [frame[2] - frame[0], frame[3] - frame[1]];
  // As fine as the picture itself, but not finer than somebody can be seen who fills the film from top to bottom.
  const sizeFor = (points_) => { const fine = Math.min(clamp(points[1], 200, FINEST), Math.max(300, points_), most / Math.max(wide, tall)); return [Math.ceil(wide * fine), Math.ceil(tall * fine)]; };
  let size = sizeFor(seen);
  const paper = () => new THREE.WebGLRenderTarget(...size, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: THREE.NoColorSpace, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 });
  const sheet = paper();
  let over = null; // only the arm that has something, for in front of it
  const scene = new THREE.Scene();
  const eye = new THREE.Camera();
  const rest = restOf(skin);
  const four = (n) => Array.from({ length: n }, () => new THREE.Vector4());
  const ways = waysOf(skin).map((v) => new THREE.Vector2(...v));
  const shared = { map: { value: map }, points: { value: new THREE.Vector2(...points) }, frame: { value: new THREE.Vector4(frame[0], frame[1], 1 / wide, 1 / tall) }, aspect: { value: aspect }, way: { value: ways }, wheel: { value: four(WHEELS) } };
  const eyes = { eyes: { value: null }, eyeSize: { value: new THREE.Vector2(0, 1) }, eyeSpot: { value: four(4) }, eyeBox: { value: four(4) }, eyeIris: { value: four(4) }, eyeLid: { value: four(4) }, eyeMore: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) } };
  const poses = new Map([[null, { joint: four(JOINTS), bone: four(BONES.length + 1) }], ...doubles.map((l) => [l, { joint: four(JOINTS), bone: four(BONES.length + 1) }])]);
  // The hidden ones are the furthest. An arm in front of the body is laid twice: first with the round end in its shoulder, which is behind the body, so that it
  // goes on below a collar or a scarf, and then in front of the body without that. One behind the body of somebody who is seen from the front comes in front of
  // it when it takes something.
  const lies = orderOf(skin);
  const inFront = lies.slice(lies.indexOf('torso') + 1).filter((l) => l.endsWith('arm'));
  const caps = [];
  const comes = Math.abs(skin.turn) < 45 ? lies.slice(0, lies.indexOf('torso')).filter((l) => l.endsWith('arm')) : [];
  const order = [...doubles, ...lies.flatMap((l) => (l === 'torso' ? [...inFront, l] : [l])), ...comes];
  let front = {}; // how much each of those has come to the front
  const meshes = order.map((l, k) => {
    const double = doubles.includes(l);
    const layer = cut.layers.find((x) => x.name === (double ? twinOf(l) : l));
    const { joint, bone } = poses.get(double ? l : null);
    const which = new THREE.Vector4(0, 0, 0, 0);
    which.setComponent(layer.place, 1);
    const [cap, root] = [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(1, 0, 0, 1)];
    if (layer.cap) caps.push({ cap, root, bone, limb: layer.name, drawn: k < order.indexOf('torso'), ...layer.cap });
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared, ...eyes, joint: { value: joint }, bone: { value: bone }, own: { value: cut.pages[layer.page] }, fill: { value: layer.fill }, which: { value: which }, shade: { value: double ? 0.8 : 1 }, face: { value: l === 'head' }, cap: { value: cap }, root: { value: root }, ink: { value: new THREE.Vector3(...(cut.ink?.colour ?? [0, 0, 0]).map((v) => v / 255)) }, still: { value: l === 'rest' } },
      vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    const last = k >= order.length - comes.length ? l : null;
    const mesh = new THREE.Mesh(layer.shape, material);
    Object.assign(mesh, { frustumCulled: false, renderOrder: k, userData: { last } });
    scene.add(mesh);
    return mesh;
  });

  // ---------- One moment ----------
  let pose = null;
  // heading: which way it goes, in degrees: 0 to the viewer, 90 to the right side of the picture, as it is drawn. eye: where the viewer is, [across, up,
  // away] from the point where it touches the ground, in heights of the picture. goals: { left, right }: { to: [across, up, near], much }.
  let heading = skin.turn;
  const spin = () => (swap ? -heading : heading) * RAD;
  // Somebody who is seen from the front and goes to the side would have both hands in front of the body all the time, so their arms swing less that way.
  const besides = (v) => { const was = heading; heading = skin.turn + 0.55 * (((((was - skin.turn + 180) % 360) + 360) % 360) - 180); const p = toPlane(v); heading = was; return p; };
  const toPlane = ([x, y, z]) => { const a = spin(); const u = x * Math.cos(a) + z * Math.sin(a); return [swap ? -u : u, y, -x * Math.sin(a) + z * Math.cos(a)]; };
  const toFigure = ([u, y, w]) => { const a = spin(); const x = swap ? -u : u; return [x * Math.cos(a) - w * Math.sin(a), y, x * Math.sin(a) + w * Math.cos(a)]; };
  function set(t, state, { way = skin.turn, eye: from = [0, 0.5, 3], acts = null } = {}) {
    heading = way;
    const own = (clip) => (clip === DRAWN || !clip ? 'Stands' : clip);
    const { reach, ...most_ } = state; // an arm that takes something bends in the picture, see poseOf
    figure.set(t, { ...most_, clip: own(state.clip), ...(state.blend && { blend: [state.blend].flat().map((b) => ({ ...b, clip: own(b.clip) })) }) });
    const shares = sharesOf(state, { rest: !acts?.clip || acts.clip === DRAWN || NEEDS[acts.clip] ? 0 : 1, arms: acts?.arms !== false, swap });
    const lean = (o) => { const [x, y] = toPlane(up(o)); return Math.atan2(x, y); };
    const seen = { hips: less(toPlane(at(hips)), toPlane([0, high, 0])), lean: { hips: lean(hips), chest: lean(chest), head: lean(head) }, limbs: {} };
    const limbs = {};
    for (const l of everybody) {
      const l3 = swap ? twinOf(l) : l;
      const [a, b, c] = nodes[l3];
      const [p0, p1, p2] = [a, b, c].map(at);
      const leg = l.endsWith('leg');
      // The shoulder of somebody seen from the side goes to the front and to the back with the chest.
      const moved = leg ? toPlane(less(p0, REST[l3])) : toPlane(less(shoulderOf(l3), REST[l3].map((v, i) => (i ? 0 : v))));
      seen.limbs[l] = { root: moved, ways: [less(p1, p0), less(p2, p1)].map((v) => (leg ? toPlane(v) : besides(v))), tip: leg ? Math.asin(clamp(ahead(c)[1], -1, 1)) * Math.sign(toPlane([0, 0, 1])[0] || 1) * Math.abs(toPlane([0, 0, 1])[0]) : 0 };
      limbs[l] = { much: shares[l], from: doubles.includes(l) ? twinOf(l) : l };
    }
    const goals = ['left', 'right'].filter((s) => reach?.[s]).map((s) => ({ limb: swap ? twinOf(`${s} arm`) : `${s} arm`, to: toPlane(reach[s].to), much: reach[s].much ?? 1 }));
    // An arm that reaches forward would come straight out of a picture that is seen from the front, and one would see nothing but a short sleeve in front of the
    // chest. So it holds its hand out to the viewer there, a little to the side.
    const offers = Math.abs(skin.turn) < 45 && acts?.arms !== false ? muchOf(state, 'Reaches forward') : 0;
    if (offers > 0 && everybody.includes('right arm')) {
      const [x, y] = skin.limbs['right arm'][0];
      const arm = m.upper + m.fore;
      goals.unshift({ limb: 'right arm', to: [x - foot[0] + Math.sign(x - skin.neck[0]) * 0.4 * arm, foot[1] - y - 0.5 * arm, 0.8 * arm], much: offers });
    }
    pose = poseOf({ skin, foot, everybody, limbs, seen, goals, still: { hips: high, ankle: m.ankle, above: m.above }, eye: from, breath: Math.sin((t / 4) * Math.PI * 2) });
    front = Object.fromEntries(comes.map((l) => [l, Math.max(0, ...goals.filter((g) => g.limb === l).map((g) => g.much))]));
    for (const [double, { joint, bone }] of poses) write(double, joint, bone);
    // As it was drawn nobody may see the round end of an arm, and the more the arm has turned, the more of it is needed.
    for (const { cap, root, bone, limb, drawn, at: [x, y], r, fits } of caps) {
      const upper = boneOf(limb, 0);
      const k = soft((Math.abs(bone[upper].x - bone[1].x) - 0.05) / 0.4);
      cap.set(x, y, drawn ? mix(fits, r, k) : 0, cut.ink?.thick ?? 0);
      root.set(ways[upper].x, ways[upper].y, k, r);
    }
  }
  // The line from the middle of the chest to the shoulder, turned with the chest.
  const half = new THREE.Vector3();
  const shoulderOf = (l3) => half.set(REST[l3][0], 0, 0).transformDirection(chest.matrixWorld).multiplyScalar(Math.abs(REST[l3][0])).toArray();
  function write(double, joint, bone) {
    const { now, joints, bones } = pose;
    const place = (i, p) => joint[i].set(rest[i][0], rest[i][1], p[0], p[1]);
    const put = (i, { turn, along, across }) => bone[i].set(turn, along, across, 0);
    place(0, now.hips);
    place(1, now.neck);
    ['pelvis', 'torso', 'head'].forEach((name, i) => put(i, bones[name]));
    for (const l of LIMBS) {
      const from = double === l ? twinOf(l) : l; // the picture that it is drawn with
      if (!joints[l] || (double && double !== l && twinOf(double) === l) || (!double && doubles.includes(l))) continue;
      for (let i = 0; i < 3; i += 1) { place(jointNumber(from, i), joints[l][i]); put(boneOf(from, i), bones[l][i]); }
    }
    bone[BONES.length].set(0, 1, 1, 0);
  }
  function draw(on = sheet, only = null) {
    for (const [i, mesh] of meshes.entries()) mesh.visible = (!only || order[i] === only) && (!mesh.userData.last || front[mesh.userData.last] > 0.15);
    renderer.setRenderTarget(on);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, eye);
    renderer.setRenderTarget(null);
  }
  // left and right are the ones of the skeleton here, which every movement goes by.
  const armOf = (side) => { const l = `${side} arm`; const own = swap ? twinOf(l) : l; return everybody.includes(own) ? own : null; };
  return {
    sheet, frame, get points() { return size; }, eyes, wheel: shared.wheel, figure, alive, skin, foot, thick, meshes, order, set, draw, toPlane, toFigure, measures: m,
    info: { ...figure.info, can: { ...figure.info.can, reach: everybody.some((l) => l.endsWith('arm')) }, clips: [{ name: DRAWN, label: DRAWN, seconds: 12, pace: 0, made: true }, ...figure.info.clips], usual: DRAWN },
    get pose() { return pose; },
    turnTo(way) { heading = way; },
    armOf,
    // Where its hand is on the plane of the picture, from where that touches the ground: [across, up], in heights of the picture.
    hand(side) { const l = armOf(side); const p = pose && l && handIn(pose, skin, l, limbFrom(l)); return p ? [p[0] - foot[0], foot[1] - p[1]] : null; },
    // Whether that arm is in front of the body, and a sheet with nothing but it.
    before(side) { const l = armOf(side); return inFront.includes(l) || front[l] > 0.15; },
    arm(side) { over ??= paper(); draw(over, armOf(side)); return over.texture; },
    // Where its shoes are on the ground, for what is dark below them: [across, near, how high above it], in heights of the picture, and where they point.
    get shoes() {
      const [x, , z] = toPlane([0, 0, 1]);
      // Drawn from the front the tip of a shoe is what touches the ground first, so all of it is behind that.
      const tip = 0.6 * Math.max(0, Math.cos(skin.turn * RAD));
      return { ahead: [x, z], long: m.foot, list: Object.values(pose?.feet ?? {}).map(([across, up_, near]) => [across + 0.35 * m.foot * x, near + (0.35 * z - tip) * m.foot, Math.max(0, up_ - m.ankle)]) };
    },
    // Another size of the film.
    fit(points_) { const next = sizeFor(points_); if (next[0] === size[0]) return; size = next; sheet.setSize(...size); over?.setSize(...size); },
    dispose() { sheet.dispose(); over?.dispose(); for (const x of meshes) x.material.dispose(); figure.dispose(); },
  };
  function limbFrom(l) { return doubles.includes(l) ? twinOf(l) : l; }
}
