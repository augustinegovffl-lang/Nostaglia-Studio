// Your own body in a scene, as you see it yourself: two hands, two sleeves, two legs, two shoes and the front of a jacket. How it moves is in
// public/encounter/body.js. Here it gets real skin and real cloth. They are pictures, see public/composite/you/: the picture model of the app painted them
// once over plain views of this very body, so nobody was photographed for them, and the light was taken out again, so the light of every place can fall on
// them. And here a hand takes hold of what is picked up, whether that is a flat picture or a 3D thing.
import * as THREE from 'three';
import { Viewer, cloth } from '../encounter/body.js';
import { HANDS, loadHands, mixPose } from '../encounter/hand.js';
import { clamp, ease, reachEase } from '../encounter/walk.js';
import { capAt, handOnCap } from './cap.js';
import { closeLight } from './close-light.js';
import { clothLimb, loadCloth } from './cloth-limb.js';
import { inTheGrass } from './in-the-grass.js';
import { jacket } from './jacket.js';
import { loadLooks, realHand } from './real-hand.js';
import { shoe } from './shoe.js';
import { filmTime } from './moves.js';
import { besideLegs } from './legs.js';
import { besideAt, besideLeg, easedAt, facesAt, gripAt, shownAt, swingsAt, tiltAt } from './you.js';

// A pose out of several: { open: 0.4, grip: 0.6 }.
const posed = (shares) => { let [now, all] = [null, 0]; for (const [name, much] of Object.entries(shares)) if (much > 0) { all += much; now = now ? mixPose(now, HANDS[name], much / all) : HANDS[name]; } return now ?? HANDS.loose; };

// Before the fingers close around the edge of a cap.
const AROUND = mixPose(HANDS.lid, HANDS.open, 0.45);
// The bones of a hand as round bars: from, to, how thick at both ends in metres.
const FINGERS = [...['index', 'middle', 'ring', 'pinky'].flatMap((f, i) => {
  const k = [1, 1.02, 0.96, 0.84][i];
  const [palm, first, second, last, tip] = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((n) => `${f}-finger-${n}`);
  return [[palm, first, 0.0125, 0.0115 * k], [first, second, 0.0098 * k, 0.0088 * k], [second, last, 0.0086 * k, 0.0076 * k], [last, tip, 0.0075 * k, 0.0062 * k]];
}), ['thumb-metacarpal', 'thumb-phalanx-proximal', 0.0145, 0.0112], ['thumb-phalanx-proximal', 'thumb-phalanx-distal', 0.0106, 0.0098], ['thumb-phalanx-distal', 'thumb-tip', 0.0095, 0.0078]];
// How a hand comes to what it takes from above. there: when it has arrived, as a part of its time. up: degrees that its wrist is bent up on the way, so that its
// fingers point at what it takes and the eyes see them, and turns: when they turn down. above: how far over it the hand comes, in metres, and down: when it goes
// down. bends: when the fingers curl over it, as far as half says, and shuts: when they close around it. Each of these is [begins, how long it takes].
const TAKES = { there: 0.98, up: 62, turns: [0.6, 0.36], above: 0.17, down: [0.61, 0.38], bends: [0.62, 0.25], half: 0.7, shuts: [0.78, 0.1] };
const RAD = Math.PI / 180;
const EASY = 46; // degrees that a wrist bends at most while it holds up something heavy
// How long before and after a leg passes the arm makes room for it, in seconds, and how many moments of a second are looked at for that.
const [SOON, STEPS] = [0.3, 30];

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PICTURES = '/composite/you/';
// What isn't on a picture, in the colours of the pictures.
const LOOK = { sleeve: '#706748', rubber: '#ded6c6', canvas: '#282c44', lace: '#ece6d8' };

let brought = null;
const load = () => (brought ??= Promise.all([
  ...['hand', 'sleeve', 'leg', 'shoe', 'jacket'].map(async (name) => {
    const t = await new THREE.TextureLoader().loadAsync(`${PICTURES}${name}.webp`);
    Object.assign(t, { flipY: false, colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
    if (name === 'sleeve' || name === 'leg') t.wrapS = THREE.RepeatWrapping;
    return [name, t];
  }),
  ...['sleeve', 'leg'].map(async (name) => [`${name}Folds`, await loadCloth(`${PICTURES}${name}.bin`)]),
]).then((list) => Object.fromEntries(list)));

// tall: metres. skin: 'real' for hands as in a photograph, see real-hand.js, 'drawn' for the painted ones. Gives the body with everything that a scene needs of it.
export async function makeBody({ tall, skin: kind = 'real' }) {
  const [skin, , looks] = await Promise.all([load(), loadHands(), kind === 'real' ? loadLooks() : null]);
  const object = new THREE.Group();
  const made = [];
  const own = (m) => { made.push(m); return m; };
  const clothOf = (picture, kind, bump) => {
    const map = picture.clone();
    map.channel = 1;
    return own(new THREE.MeshStandardMaterial({ map, bumpMap: cloth(kind).bumpMap, bumpScale: bump, roughness: 0.95, metalness: 0, vertexColors: true, side: THREE.DoubleSide }));
  };
  const [sleeve, leg] = [clothOf(skin.sleeve, 'canvas', 0.35), clothOf(skin.leg, 'denim', 0.45)];
  const front = own(new THREE.MeshStandardMaterial({ map: skin.jacket, bumpMap: skin.jacket, bumpScale: 0.8, vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
  const parts = {
    cloth: own(new THREE.MeshStandardMaterial({ map: skin.shoe, bumpMap: skin.shoe, bumpScale: 1, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })),
    rubber: own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide })),
    lace: own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide })),
  };
  const both = (make) => ({ right: make(true), left: make(false) });
  const viewer = new Viewer(object, {
    sleeve: '#ffffff', tall, brisk: 0.95,
    own: {
      arms: both((right) => clothLimb(skin.sleeveFolds, { right, joint: true, material: sleeve })),
      legs: both((right) => clothLimb(skin.legFolds, { right, material: leg })),
      shoes: both((right) => shoe(right, LOOK, parts)),
      trunk: jacket(front),
    },
  });
  const light = {}; // of every part, see close-light.js
  const real = {}; // hands as in a photograph, see real-hand.js
  for (const side of ['right', 'left']) {
    const { mesh } = viewer.hands[side];
    const was = mesh.material;
    if (looks) {
      real[side] = realHand(viewer.hands[side], looks);
      made.push(real[side].material);
      light[side] = { bars() {}, light: real[side].light };
    } else {
      // Skin lets a little light in, so its shaded side is never grey.
      mesh.material = own(new THREE.MeshPhysicalMaterial({ map: skin.hand, bumpMap: skin.hand, bumpScale: 1.1, roughness: 0.62, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ff7a4c'), specularIntensity: 0.4 }));
      light[side] = closeLight([mesh.material, own(viewer.hands[side].withArm())], 'skin', { deep: [0.75, 1.1, 1.25], cool: [0.66, 0.88] });
    }
    was.map.dispose();
    was.bumpMap.dispose();
    was.dispose();
  }
  const how = looks ? { warm: [0.5, 1.45], cool: [0.25, 0.65] } : {}; // beside hands as in a photograph the clothes look as in one, too
  Object.assign(light, { sleeve: closeLight([sleeve], 'sleeve', { ...how, inside: 0.2 }), leg: closeLight([leg], 'trousers', how), shoe: closeLight(Object.values(parts), 'shoe', how), trunk: closeLight([front], 'jacket', how) });
  const grass = inTheGrass(Object.values(parts), { size: viewer.size });
  // Everything that takes light away from something close to it, as round bars.
  const V0 = (m, x, y, z) => V(x, y, z).applyMatrix4(m);
  const near = { right: [], left: [] }; // the same for what is close to a hand, see near-you.js
  function shade() {
    const { size } = viewer;
    const bars = { arms: [], hands: [], legs: [], shoes: [] };
    for (const side of ['right', 'left']) {
      const hand = viewer.hands[side];
      const spots = hand.bones.map((b) => V().setFromMatrixPosition(b.matrix).applyMatrix4(hand.object.matrix));
      const fingers = FINGERS.map(([a, b, r, s]) => [spots[hand.index[a]], spots[hand.index[b]], r * size, s * size]);
      light[side].bars(fingers);
      const [arm, thigh] = [viewer.arms[side].at, viewer.legs[side].at];
      bars.arms.push([arm.top, arm.joint, 0.058 * size, 0.05 * size], [arm.joint, arm.end, 0.05 * size, 0.04 * size]);
      near[side] = [...fingers, ...bars.arms.slice(-2)];
      bars.hands.push([spots[hand.index.wrist], spots[hand.index['middle-finger-phalanx-intermediate']], 0.03 * size, 0.026 * size]);
      bars.legs.push([thigh.top, thigh.joint, 0.082 * size, 0.062 * size], [thigh.joint, thigh.end, 0.06 * size, 0.062 * size]);
      const foot = viewer.shoes[side].object.children.find((o) => o.isBone).matrix;
      bars.shoes.push([V0(foot, 0, 0.045, 0.05), V0(foot, 0, 0.035, -0.17), 0.042 * size, 0.036 * size]);
    }
    const { matrix } = viewer.trunk;
    const trunk = [V0(matrix, 0, 0.95, 0.01), V0(matrix, 0, 1.36, 0.01), 0.135 * size, 0.14 * size];
    light.sleeve.bars([trunk, ...bars.legs]);
    light.leg.bars([trunk, ...bars.legs, ...bars.arms, ...bars.hands]);
    light.shoe.bars([...bars.legs, ...bars.shoes]);
    light.trunk.bars([...bars.arms, ...bars.legs]);
  }
  let now = null;

  // How a hand takes something from above: the wrist over it, the thumb to the inside, the back of the hand away from the body.
  const fromAbove = (side, w) => {
    const [cos, sin] = [Math.cos(w.turn), Math.sin(w.turn)];
    const out = side === 'right' ? 1 : -1;
    const dir = (a, up, front) => [cos * a + sin * front, up, sin * a - cos * front];
    return { along: dir(-0.12 * out, -0.88, 0.46), back: dir(0.55 * out, 0.42, 0.72) };
  };
  // Held out to somebody: the arm goes forward, the hand still over what it holds.
  const heldOut = (side, w) => {
    const [cos, sin] = [Math.cos(w.turn), Math.sin(w.turn)];
    const out = side === 'right' ? 1 : -1;
    const dir = (a, up, front) => [cos * a + sin * front, up, sin * a - cos * front];
    return { along: dir(-0.1 * out, -0.55, 0.83), back: dir(0.45 * out, 0.72, 0.52) };
  };
  // The wrist bent up by so many degrees, so that the fingers point forward instead of down.
  const stretched = ({ along, back }, up) => {
    const [a, b] = [along, back].map((v) => V(...v).normalize());
    const axis = V().crossVectors(a, b).normalize();
    return { along: a.applyAxisAngle(axis, up * RAD).toArray(), back: b.applyAxisAngle(axis, up * RAD).toArray() };
  };
  const easyAt = (h, t) => ({ easy: EASY + (180 - EASY) * (1 - easedAt(h, t)) });
  const reaching = (h, p, w, size) => (p[1] > 0.55 * size ? heldOut(h.hand, w) : fromAbove(h.hand, w));
  // What is tipped takes the hand along. To the other side no arm turns that far, it would only lie before what it holds.
  const tipped = (way, h, t, w) => {
    const far = tiltAt(h, t) * (h.hand === 'right' ? 1 : -1);
    const tilt = ((far < 0 ? 0.3 : 1) * tiltAt(h, t) * Math.PI) / 180;
    return tilt ? Object.fromEntries(Object.entries(way).map(([key, v]) => [key, V(...v).applyAxisAngle(V(-Math.sin(w.turn), 0, Math.cos(w.turn)), -tilt).toArray()])) : way;
  };
  // From one way to hold it to another.
  const between = (a, b, u) => Object.fromEntries(Object.keys(a).map((key) => [key, V(...a[key]).lerp(V(...b[key]), u).normalize().toArray()]));
  const RAISED = {
    wave: { near: [0.15, -0.1, 0.46], back: [0.15, 0.2, -0.97], along: [0.05, 0.99, 0.1], pose: 'open' },
    touch: { back: [0.2, 0.86, -0.3], along: [-0.08, 0.34, 0.94], pose: 'open' },
  };

  // The legs as the body sees them: x to its right, z behind it.
  const seenFrom = (w, legs) => Object.fromEntries(Object.entries(legs).map(([side, leg]) => [side, Object.fromEntries(['top', 'joint', 'end'].map((k) => {
    const [x, z] = [leg[k].x - w.x, leg[k].z - w.z];
    return [k, { x: x * Math.cos(w.turn) + z * Math.sin(w.turn), y: leg[k].y, z: z * Math.cos(w.turn) - x * Math.sin(w.turn) }];
  }))]));
  // How far something in the hand has to go to the side, so that the legs are beside it, or with ahead away from the body, so that they are behind it.
  function roomFor(h, { t, walk: w }, [x, y, z], legs, ahead = false) {
    const at = seenFrom(w, { it: { top: { x, y, z }, joint: { x, y, z }, end: { x, y, z } } }).it.top;
    return besideLegs(legs, { at, facing: facesAt(h, t, w.turn) + w.turn / RAD + (h.across ? 90 : 0), half: [h.long, h.wide], from: y - h.grip.above, to: y - h.grip.above + h.tall, size: viewer.size, turn: ahead ? -Math.PI / 2 : 0, out: ahead || h.hand === 'right' ? 1 : -1 });
  }
  // The legs shortly before and after a moment, and how much each of these counts. others: { at, from, to }: any other moment of the same scene, and when it begins
  // and ends. There only the moment itself counts, because the next scene goes on from it.
  const strides = new WeakMap();
  function soon(you, t, others) {
    if (!others) return [];
    const all = strides.get(you) ?? strides.set(you, new Map()).get(you);
    const wide = Math.min(SOON, t - others.from, others.to - t);
    const found = [];
    for (let k = Math.ceil((t - wide) * STEPS); k <= (t + wide) * STEPS; k += 1) {
      if (!all.has(k)) { const s = others.at(k / STEPS); all.set(k, seenFrom(s.walk, viewer.legsIn({ ...s, ground: () => 0 }))); }
      found.push([all.get(k), 1 - ease(Math.abs(k / STEPS - t) / wide)]);
    }
    return found;
  }

  // state: from youOf(plan).body(t). you: plan.you. where the hands have what they hold is worked out here, because only the body knows it exactly.
  // others: other moments of the same scene, see soon.
  function set(state, you, others) {
    const { t, walk: w } = state;
    const base = { ...state, t: filmTime(you, t), ground: () => 0 };
    const holding = you.holds.filter((h) => t >= h.reach && t < (h.to ?? Infinity) + 1);
    const pull = {};
    for (const h of holding) if (t >= h.from && t < (h.to ?? Infinity)) pull[h.hand] = { much: ease((t - h.from) / 0.4), heavy: clamp((h.tall - 0.12) / 0.2), aside: besideLeg(h, you.size) };
    const swings = swingsAt(you, t);
    const more = { ...base, holds: Object.fromEntries(Object.entries(pull).map(([k, v]) => [k, v.much])), heavy: Object.fromEntries(Object.entries(pull).map(([k, v]) => [k, v.much * v.heavy])), aside: Object.fromEntries(Object.entries(pull).map(([k, v]) => [k, v.much * v.aside])), shows: { right: swings, left: swings, ...Object.fromEntries(holding.filter((h) => t >= h.from).map((h) => [h.hand, shownAt(h, t)])) } };
    // First the body as if nobody did anything with the hands: then it is known where a hanging hand is.
    viewer.set({ ...more, hands: {} });
    // What is wide goes around the legs, and the arm from which it hangs goes along.
    const wide = holding.filter((h) => h.wide && pull[h.hand]);
    const legs = wide.length ? seenFrom(w, viewer.legsIn(more)) : null;
    const outOf = (h) => (h.hand === 'right' ? 1 : -1);
    const around = (h, p) => {
      const { beside, before } = h.wide ? besideAt(h, t) : { beside: 0, before: 0 };
      const aside = beside && beside * roomFor(h, state, p, legs) * outOf(h);
      const at = [p[0] + Math.cos(w.turn) * aside, p[1], p[2] + Math.sin(w.turn) * aside];
      const away = before && before * roomFor(h, state, at, legs, true);
      return [at[0] + Math.sin(w.turn) * away, at[1], at[2] - Math.cos(w.turn) * away];
    };
    for (const h of wide) {
      const fist = viewer.fist(h.hand).toArray();
      // The arm makes room a little before a leg comes, and comes back a little after it.
      const room = Math.max(roomFor(h, state, fist, legs), ...soon(you, t, others).map(([other, much]) => much && much * roomFor(h, state, fist, other)));
      more.aside[h.hand] += pull[h.hand].much * room;
    }
    if (wide.length) viewer.set({ ...more, hands: {} });
    // Who sits in the car or gets out of it has the hands on something all the time, see seat.js.
    const jobs = Object.fromEntries(Object.entries(state.hands ?? {}).filter(([, h]) => h.much > 0).map(([side, h]) => [side, { ...h, pose: posed(h.pose) }]));
    const held = new Map();
    for (const h of holding) {
      const free = viewer.fist(h.hand);
      const last = h.acts.findLast((a) => t >= a.at);
      const hangs = last?.to === 'hang' && t >= last.at + last.over;
      if (t < h.from) {
        // The hand comes over what it takes with its fingers stretched out, so that the eyes see all of them. Then they go down behind it and around it.
        const k = (t - h.reach) / (h.from - h.reach);
        const came = ([begins, takes]) => ease((k - begins) / takes);
        const [u, shut, [x, y, z]] = [reachEase(k / TAKES.there), TAKES.half * came(TAKES.bends) + (1 - TAKES.half) * came(TAKES.shuts), h.spot];
        const at = [x, y + TAKES.above * you.size * (1 - came(TAKES.down)), z];
        jobs[h.hand] = { at, ...stretched(fromAbove(h.hand, w), TAKES.up * (1 - came(TAKES.turns))), fist: true, much: u, pose: mixPose(HANDS.open, HANDS.grip, shut), close: ease(u * 1.6) };
      } else if (t < (h.to ?? Infinity)) {
        const p = around(h, gripAt(you, h, t, w, free.toArray()));
        held.set(h.thing, { hold: h, at: V(...p), hand: h.hand, hangs });
        if (hangs) continue;
        // From the ground into the hanging hand, or from there out to somebody.
        const u = last ? reachEase((t - last.at) / last.over) : 0;
        const before = h.acts[h.acts.indexOf(last) - 1];
        const up = Array.isArray(before?.to); // it was there already, so the arm doesn't have to go there again
        if (!last || last.to === 'hang') jobs[h.hand] = { at: p, ...tipped(up ? between(reaching(h, before.to, w, you.size), fromAbove(h.hand, w), ease(u * 1.5)) : fromAbove(h.hand, w), h, t, w), ...easyAt(h, t), fist: true, much: 1 - ease((u - 0.35) / 0.65), pose: 'grip', close: 1 };
        else jobs[h.hand] = { at: last.opens ? before.to : p, ...tipped(reaching(h, last.opens ? before.to : p, w, you.size), h, t, w), ...easyAt(h, t), fist: true, much: last.opens || up ? 1 : ease(u * 1.7), pose: last.opens ? mixPose(HANDS.grip, HANDS.open, ease(u * 1.6)) : 'grip', close: 1 };
        if (last?.opens) held.get(h.thing).goes = true;
      } else {
        // It has let go, and the hand comes back.
        const u = reachEase((t - h.to) / 0.85);
        const at = h.acts.findLast((a) => a.to !== 'hang' && !a.opens)?.to ?? h.spot;
        if (u < 1) jobs[h.hand] = { at, ...reaching(h, at, w, you.size), fist: true, much: 1 - u, pose: mixPose(HANDS.grip, HANDS.open, h.acts.at(-1).opens ? 1 : ease(u * 5)), close: 1 };
      }
    }
    for (const side of ['right', 'left']) for (const h of you.hands[side]) if (t >= h.at && t <= h.to) jobs[side] = over(jobs[side], raised(h, side, state));
    // The cap of a tank: the hand turns it, and has it in its fingers until it is put back, also while the arm hangs.
    const caps = new Map();
    for (const job of you.caps ?? []) {
      const c = capAt(job, t);
      if (!c.close) continue;
      jobs[job.hand] = { ...handOnCap(job, job.hand, c, you.size), much: c.much, pose: mixPose(AROUND, HANDS.lid, c.hold), close: c.close };
      if (!c.on) caps.set(job.thing, job.hand);
    }
    const seen = viewer.set({ ...more, hands: jobs });
    // An arm that is too short brings the thing closer instead of letting it hang in the air.
    for (const x of held.values()) if (!x.goes) x.at = viewer.fist(x.hand);
    for (const x of Object.values(real)) x.set(viewer.eye);
    shade();
    now = { t, seen, held, caps };
    return now;
  }
  // What a hand does instead of something else that it was doing.
  const over = (a, b) => (!a ? b : { at: a.at.map((v, i) => v + (b.at[i] - v) * b.much), along: a.along.map((v, i) => v + (b.along[i] - v) * b.much), back: a.back.map((v, i) => v + (b.back[i] - v) * b.much), pose: mixPose(a.pose, HANDS[b.pose] ?? b.pose, clamp(b.much)), much: 1 - (1 - a.much) * (1 - b.much), close: 1 });
  // A greeting, or a hand that is laid onto something.
  function raised(h, side, { t, walk: w, look }) {
    const out = side === 'right' ? 1 : -1;
    const how = RAISED[h.how];
    const much = Math.min(reachEase((t - h.at) / 0.75), reachEase((h.to - t) / 0.85));
    const yaw = h.how === 'wave' ? look.yaw : w.turn;
    const dir = ([a, up, front]) => [Math.cos(yaw) * a * out + Math.sin(yaw) * front, up, Math.sin(yaw) * a * out - Math.cos(yaw) * front];
    if (h.how === 'touch') return { at: h.spot, along: dir(how.along), back: dir(how.back), pose: how.pose, much, close: much };
    // To and fro a few times, out of the elbow, in the view, wherever the eyes go.
    const swing = Math.sin(((t - h.at - 0.55) * 2 * Math.PI) / 0.68) * ease((t - h.at - 0.4) / 0.3) * ease((h.to - 0.6 - t) / 0.3);
    const [x, y, z] = dir([how.near[0] + 0.05 * swing, how.near[1], how.near[2]]);
    const { eye } = viewer;
    return { at: [eye.x + x, eye.y + y, eye.z + z], along: dir([how.along[0] + 0.16 * swing, how.along[1], how.along[2]]), back: dir(how.back), pose: how.pose, much, close: much };
  }

  return {
    object, viewer, set, tall, skin: kind, real, near,
    // towards: where the sun is. all: how much light there is and of what colour, see lightAt.
    light: (towards, all) => { for (const x of Object.values(light)) x.light(towards, all); },
    // The grass around the shoes, see in-the-grass.js.
    grass,
    get now() { return now; },
    held: (id) => now?.held.get(id) ?? null,
    // The hand that has the cap of a thing right now: { hand, matrix }, or nothing while it is on.
    capOf: (id) => { const hand = now?.caps.get(id); return hand ? { hand, matrix: viewer.hands[hand].object.matrix } : null; },
    dispose() {
      object.removeFromParent();
      object.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const m of made) { if (m.map?.channel === 1) m.map.dispose(); if (m.isMeshPhysicalMaterial) m.bumpMap?.dispose(); m.dispose(); }
    },
  };
}
