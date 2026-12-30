// A character, an animal, a vehicle or a thing out of somebody's own 3D file (GLB or GLTF), as an object for a three.js scene. It stands on the
// ground at the place of the object and looks along +z, however it lies in the file. The file and its colours stay as they are.
//
// set(t, state) gives it a pose. The same time and the same state always give the same pose: there is no clock in here and nothing is remembered,
// so any picture of a film can be drawn again by itself.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/addons/loaders/GLTFLoader.js';
import { aheadOf, bonesOf, clipsOf, creditOf, expressionsOf, faceFor, FEELINGS, fingersOf, gazeFor, isBody, looksIn, metresFor, missingOf, MOVES, namesOf, needsOf, opened, packed, problemOf, rolesOf, shapesOf, withColours } from './file3d.js';
import { movesFor } from './moves3d.js';

const RAD = Math.PI / 180;
const { clamp, lerp } = THREE.MathUtils;
const [Y, Z] = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
// How far a head and an eye can turn, in degrees. Beyond that it would look broken.
const HEAD = { yaw: 75, pitch: 45 };
const EYE = { yaw: 32, pitch: 22 };
const turn = (yaw, pitch = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch * RAD, yaw * RAD, 0, 'YXZ')); // yaw to its own left, pitch up
const anglesOf = (v) => ({ yaw: Math.atan2(v.x, v.z) / RAD, pitch: Math.asin(clamp(v.y / (v.length() || 1), -1, 1)) / RAD });
const said = (message) => Object.assign(new Error(message), { status: 400 });

async function fetched(url) {
  const answer = await fetch(url);
  if (!answer.ok) throw said('This 3D file can’t be opened any more. Choose it again.');
  return new Uint8Array(await answer.arrayBuffer());
}

// source: the address of a .glb or .gltf, or its bytes. files: what lies beside a .gltf, { 'scene.bin': bytes, … }. From an address they are found
// by themselves. Gives { object, size, info, set, toward, palm, here, hold, dispose }:
//   object   a THREE.Group. Move it, turn it and scale it. Its feet are at y = 0, and 1 is one metre, as the file says
//   size     { x, y, z } in the pose that it has in the file
//   info     { clips: [{ name, label, seconds, pace, made }], bones, head, eyes, expressions, feelings, can, arm, metres, wheels, credit, missing }
//            label: its name as somebody would say it. pace: metres in a second. Moved forward as fast as that, its feet don't slide. made: a movement of the app, not of the file.
//            arm: how far it can reach from its shoulder, in metres. metres: how long one unit of the file most likely is, 1 for nearly all, 0.01 for a
//            body that would be 180 metres tall. The figure stays as the file says, scale the object with it
//   set      see below
//   toward   (x, y, z) in the scene gives the { yaw, pitch } for state.look, so that it looks there
//   palm     ('left' or 'right') where that palm is in the scene, in the pose that was set last
export async function load(source, { files = null } = {}) {
  const bytes = typeof source === 'string' ? await fetched(source) : new Uint8Array(source.buffer ?? source, source.byteOffset ?? 0, source.byteLength);
  const first = opened(bytes);
  const problem = problemOf(first.json);
  if (problem) throw said(problem);
  const beside = { ...files };
  if (typeof source === 'string' && !files) {
    await Promise.all(needsOf(first.json).map(async (name) => { try { beside[name] = await fetched(new URL(name.split('/').map(encodeURIComponent).join('/'), new URL(source, globalThis.location?.href)).href); } catch { /* said below */ } }));
  }
  const lost = needsOf(first.json).filter((name) => !Object.keys(beside).some((n) => n.split('/').at(-1).toLowerCase() === name.split('/').at(-1).toLowerCase()));
  const { json, bin } = opened(packed(bytes, beside));
  const clean = withColours(json);
  const whole = clean === json ? { json, bin } : { json: clean, bin };
  const gltf = await new GLTFLoader().parseAsync(joined(whole), '');
  return build(gltf, whole.json, lost);
}
const joined = ({ json, bin }) => { const all = packed(new TextEncoder().encode(JSON.stringify({ ...json, buffers: [{ ...json.buffers[0], uri: 'all.bin' }] })), { 'all.bin': bin }); return all.buffer; };

function build(gltf, json, lost) {
  const root = gltf.scene;
  const names = namesOf(json);
  const parts = []; // every part by its number in the file
  for (const [thing, at] of gltf.parser.associations) if (thing.isObject3D && at?.nodes !== undefined) parts[at.nodes] = thing;
  const byName = new Map(names.map((name, i) => [name, parts[i]]).filter(([, part]) => part));

  // The light is the scene's, not the one of the file.
  const others = [];
  const meshes = [];
  root.traverse((o) => { if (o.isLight || o.isCamera) others.push(o); else if (o.isMesh) meshes.push(o); });
  for (const o of others) if (!o.children.length) o.removeFromParent();
  if (!meshes.length) throw said('There is no shape in this file that can be seen.');
  for (const mesh of meshes) {
    Object.assign(mesh, { castShadow: true, receiveShadow: true });
    if (mesh.isSkinnedMesh) mesh.frustumCulled = false; // it is where its bones are, not where the file says
  }

  // ---------- How it stands ----------
  const object = new THREE.Group();
  const stand = new THREE.Group();
  stand.add(root);
  object.add(stand);
  object.name = 'figure';
  // One direction as seen from the figure, whatever the scene does with it.
  const spinOf = (part) => { const q = new THREE.Quaternion(); for (let p = part; p && p !== object; p = p.parent) q.premultiply(p.quaternion); return q; };
  const placeOf = (part, at = new THREE.Vector3()) => { const v = at.clone(); for (let p = part; p && p !== object; p = p.parent) v.multiply(p.scale).applyQuaternion(p.quaternion).add(p.position); return v; };
  const found = rolesOf(json);
  const part = (i) => (i === undefined ? undefined : parts[i]);
  const side = (s) => Object.fromEntries(Object.entries(found[s]).map(([role, i]) => [role, part(i)]).filter(([, p]) => p));
  const body = { head: part(found.head), neck: part(found.neck), jaw: part(found.jaw), hips: part(found.hips), chest: found.chest.map(part).filter(Boolean), left: side('left'), right: side('right') };
  const wheels = found.wheels.map(part).filter(Boolean);

  stand.rotation.y = -aheadOf(json, found) * RAD;
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root, true);
  if (box.isEmpty()) throw said('There is no shape in this file that can be seen.');
  const size = box.getSize(new THREE.Vector3());
  const middle = box.getCenter(new THREE.Vector3());
  if (body.left.foot && body.right.foot) middle.copy(placeOf(body.left.foot)).add(placeOf(body.right.foot)).multiplyScalar(0.5);
  stand.position.set(-middle.x, -box.min.y, -middle.z);
  const home = stand.position.clone();
  const tall = size.y || 1;

  // ---------- How it is in the file ----------
  const rest = [];
  root.traverse((node) => rest.push({ node, position: node.position.clone(), quaternion: node.quaternion.clone(), scale: node.scale.clone() }));
  const shaped = meshes.filter((m) => m.morphTargetInfluences?.length).map((mesh) => ({ mesh, usual: [...mesh.morphTargetInfluences] }));
  const back = () => {
    for (const { node, position, quaternion, scale } of rest) { node.position.copy(position); node.quaternion.copy(quaternion); node.scale.copy(scale); }
    for (const { mesh, usual } of shaped) usual.forEach((v, i) => { mesh.morphTargetInfluences[i] = v; });
    stand.position.copy(home);
  };
  back();
  const still = new Map(rest.map(({ node }) => [node, { spin: spinOf(node), above: spinOf(node.parent) }]));
  // Turns a part, as seen from the figure. With the parts above it moved, it keeps to the way they lie now.
  const spin = (node, q) => { const above = spinOf(node.parent); node.quaternion.premultiply(above.clone().invert().multiply(q).multiply(above)); };
  // Turns a part by itself, as seen from the figure when the parts above it lie as they do in the file.
  const bend = (node, q, above = still.get(node).above) => node.quaternion.premultiply(above.clone().invert().multiply(q).multiply(above));
  const hanging = new Map(); // the same for somebody who stands there with the arms down, so that an elbow bends to the front in every file
  const pose = (node, x, y, z) => bend(node, new THREE.Quaternion().setFromEuler(new THREE.Euler(x * RAD, y * RAD, z * RAD, 'YXZ')), hanging.get(node));

  // ---------- Its hands ----------
  // Where the palm is and which way it lies, in the pose of the file: z along the fingers, y to the thumb. When the hand reaches out with the thumb up,
  // that is ahead and up, as everywhere else. close: 0 opens the fingers, 1 makes a fist.
  const hands = Object.fromEntries(['left', 'right'].filter((s) => body[s].hand && body[s].fore).map((s) => {
    const { hand, fore } = body[s];
    const { thumb, fingers } = Object.fromEntries(Object.entries(fingersOf(json, found[s].hand)).map(([what, bones]) => [what, what === 'thumb' ? bones.map(part) : bones.map((chain) => chain.map(part))]));
    const wrist = placeOf(hand);
    const arm = wrist.clone().sub(placeOf(fore));
    const near = thumb.length ? placeOf(thumb[0]) : null;
    if (near) fingers.sort((a, b) => placeOf(a[0]).distanceTo(near) - placeOf(b[0]).distanceTo(near));
    const knuckles = fingers.length ? fingers.reduce((sum, [first]) => sum.add(placeOf(first)), new THREE.Vector3()).divideScalar(fingers.length) : wrist.clone().addScaledVector(arm, 0.33);
    const z = knuckles.clone().sub(wrist);
    const long = z.length() || arm.length() * 0.33;
    z.normalize();
    const y = near && fingers.length > 1 ? placeOf(fingers[0][0]).sub(placeOf(fingers.at(-1)[0])) : near ? near.clone().sub(wrist) : Z.clone();
    y.addScaledVector(z, -y.dot(z)).normalize();
    if (y.length() < 0.5) y.copy(Y).addScaledVector(z, -z.y).normalize();
    const x = y.clone().cross(z);
    const palm = x.clone().multiplyScalar(s === 'right' ? 1 : -1);
    const way = thumb.length > 1 ? placeOf(thumb.at(-1)).sub(near).normalize() : y;
    const middle = wrist.clone().addScaledVector(z, long * 0.9).addScaledVector(palm, long * 0.3);
    const inside = new THREE.Matrix4();
    for (let p = hand; p && p !== object; p = p.parent) inside.premultiply(new THREE.Matrix4().compose(p.position, p.quaternion, p.scale));
    const spot = new THREE.Group();
    inside.invert().multiply(new THREE.Matrix4().makeBasis(x, y, z).setPosition(middle)).decompose(spot.position, spot.quaternion, spot.scale);
    spot.name = `${s} palm`;
    return [s, { hand, thumb, fingers, bones: [...thumb, ...fingers.flat()], across: z.clone().cross(palm).normalize(), over: way.clone().cross(palm).normalize(), spot, lies: spot.quaternion.clone(), hangs: false }];
  }));
  for (const { hand, spot } of Object.values(hands)) hand.add(spot);
  const usualOf = new Map(rest.map((r) => [r.node, r.quaternion]));
  function close(s, much) {
    const { thumb, fingers, bones, across, over } = hands[s] ?? {};
    if (!bones?.length) return;
    for (const bone of bones) bone.quaternion.copy(usualOf.get(bone));
    fingers.forEach((chain, n) => chain.forEach((bone, i) => bend(bone, new THREE.Quaternion().setFromAxisAngle(across, [70, 88, 55][i] * much * lerp(0.85, 1.15, n / Math.max(1, fingers.length - 1)) * RAD))));
    thumb.forEach((bone, i) => bend(bone, new THREE.Quaternion().setFromAxisAngle(over, [22, 34, 34][i] * much * RAD)));
  }
  // The arm brings the palm to a point, the elbow stays on its side.
  function reach(s, [x, y, z], much) {
    const { upper, fore, hand } = body[s];
    if (!hands[s] || !upper) return;
    const goal = placeOf(hands[s].spot).lerp(new THREE.Vector3(x, y, z), much);
    for (let i = 0; i < 6; i += 1) {
      const [a, b, c] = [placeOf(upper), placeOf(fore), placeOf(hand)];
      const [one, two] = [b.distanceTo(a), c.distanceTo(b)];
      const way = c.clone().add(goal).sub(placeOf(hands[s].spot)).sub(a);
      const far = clamp(way.length(), Math.abs(one - two) * 1.02 + 1e-6, (one + two) * 0.9995);
      way.normalize();
      const pole = b.clone().sub(a);
      pole.addScaledVector(way, -pole.dot(way));
      if (pole.length() < 0.05 * one) { pole.add(new THREE.Vector3(s === 'left' ? 0.4 : -0.4, -1, -0.5).multiplyScalar(one)); pole.addScaledVector(way, -pole.dot(way)); }
      const along = (far ** 2 + one ** 2 - two ** 2) / (2 * far);
      const elbow = a.clone().addScaledVector(way, along).addScaledVector(pole.normalize(), Math.sqrt(Math.max(0, one ** 2 - along ** 2)));
      spin(upper, new THREE.Quaternion().setFromUnitVectors(b.clone().sub(a).normalize(), elbow.clone().sub(a).normalize()));
      const now = placeOf(fore);
      spin(fore, new THREE.Quaternion().setFromUnitVectors(placeOf(hand).sub(now).normalize(), a.clone().addScaledVector(way, far).sub(now).normalize()));
      if (placeOf(hands[s].spot).distanceTo(goal) < 1e-4 * tall) return;
    }
  }

  // ---------- The movements in the file ----------
  const clips = clipsOf(json).map(({ name, label, seconds }, i) => {
    const tracks = gltf.animations[i].tracks.map((track) => {
      const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(track.name);
      const node = THREE.PropertyBinding.findNode(root, nodeName);
      const values = new Float32Array(track.getValueSize());
      return node && { node, what: propertyName, values, reader: track.createInterpolant(values) };
    }).filter(Boolean);
    return { name, label, seconds: seconds || gltf.animations[i].duration, tracks };
  });
  const quat = new THREE.Quaternion();
  const vec = new THREE.Vector3();
  const above = new Set(); // everything from the chest upwards
  for (const from of body.chest.length ? [body.chest[0]] : [body.neck ?? body.head, body.left.collar ?? body.left.upper, body.right.collar ?? body.right.upper].filter(Boolean)) from.traverse((o) => above.add(o));
  // much: how much of it, over what is there already. only: 'top' (chest, arms and head) or 'legs' (all the rest).
  function play({ tracks }, at, much = 1, only = null) {
    for (const { node, what, values, reader } of tracks) {
      if (only && (only === 'top') !== above.has(node)) continue;
      reader.evaluate(at);
      if (what === 'morphTargetInfluences') values.forEach((v, i) => { node.morphTargetInfluences[i] = lerp(node.morphTargetInfluences[i], v, much); });
      else if (what === 'quaternion') node.quaternion.slerp(quat.fromArray(values).normalize(), much);
      else if (node[what]?.isVector3) node[what].lerp(vec.fromArray(values), much);
    }
  }
  const joints = rest.map((r) => r.node).filter((n) => n.isBone);
  const low = () => Math.min(...joints.map((j) => placeOf(j).y));
  back();
  const floor = joints.length ? low() : 0;
  // A movement that walks away from its place stays there, because the scene decides where somebody goes. And where the feet go under the floor,
  // or hang above it, everything is lifted or lowered.
  for (const clip of clips) {
    const from = body.hips ?? clip.tracks.find(({ node, what }) => what === 'position' && (!joints.length || !node.parent?.isBone))?.node;
    const at = (t) => { back(); play(clip, t); return from ? placeOf(from) : new THREE.Vector3(); };
    const gone = at(clip.seconds).sub(at(0)).setY(0);
    clip.gone = gone.length() > 0.12 * tall ? gone : null;
    const looks = Array.from({ length: 24 }, (_, i) => (i / 24) * clip.seconds);
    if (joints.length) {
      const lift = floor - Math.min(...looks.map((t) => { back(); play(clip, t); return low(); }));
      clip.lift = Math.abs(lift) > 0.01 * tall && Math.abs(lift) < 0.35 * tall && !/fly|flies|swim|float|hover|hang|climb|fall|air/i.test(clip.name) ? lift : 0;
    }
    clip.pace = paceOf((t) => { back(); play(clip, t); stay(clip, t); }, clip.seconds);
  }
  function stay(clip, t) {
    if (clip.gone) stand.position.addScaledVector(clip.gone, -t / (clip.seconds || 1));
    if (clip.lift) stand.position.y += clip.lift;
  }
  // How fast the ground goes by under a foot that stands on it.
  function paceOf(show, seconds) {
    const feet = [body.left, body.right].map((s) => s.toe ?? s.foot).filter(Boolean);
    if (feet.length < 2 || !seconds) return 0;
    const n = 48;
    const seen = Array.from({ length: n + 1 }, (_, i) => { show((i / n) * seconds); return feet.map((f) => placeOf(f)); });
    const speeds = [];
    feet.forEach((_, f) => {
      const heights = seen.map((s) => s[f].y);
      const [least, most] = [Math.min(...heights), Math.max(...heights)];
      if (most - least < 0.015 * tall) return;
      for (let i = 0; i < n; i += 1) if (Math.max(heights[i], heights[i + 1]) < least + 0.2 * (most - least)) speeds.push(((seen[i][f].z - seen[i + 1][f].z) * n) / seconds);
    });
    speeds.sort((a, b) => a - b);
    const usual = speeds[Math.floor(speeds.length / 2)] ?? 0;
    return Math.abs(usual) < 0.04 * tall ? 0 : usual;
  }
  back();

  // ---------- Face, eyes and mouth ----------
  const shapes = expressionsOf(json);
  const looks = looksIn(json);
  const wear = (name, much) => {
    if (!much) return;
    if (looks[name]) for (const { mesh, shape, much: share } of looks[name]) for (const m of ofMesh(mesh)) m.morphTargetInfluences[shape] = clamp((m.morphTargetInfluences[shape] ?? 0) + share * much, -1, 1.5);
    else for (const [m, i] of withShape.get(name) ?? []) m.morphTargetInfluences[i] = clamp(m.morphTargetInfluences[i] + much, -1, 1.5);
  };
  const meshOf = new Map(shaped.map(({ mesh }) => [mesh, numberOfMesh(mesh, gltf.parser.associations)]));
  const ofMesh = (number) => shaped.map((s) => s.mesh).filter((m) => meshOf.get(m) === number);
  const withShape = new Map();
  shapesOf(json).forEach((list, number) => list.forEach((name, i) => { for (const m of ofMesh(number)) withShape.set(name, [...(withShape.get(name) ?? []), [m, i]]); }));
  const [blink, mouth, gaze] = [faceFor(shapes, 'blink'), faceFor(shapes, 'mouth'), gazeFor(shapes)];
  const feelings = Object.fromEntries(Object.keys(FEELINGS).map((f) => [f, faceFor(shapes, f)]).filter(([, made]) => made));
  const eyes = [body.left.eye, body.right.eye].filter(Boolean);

  function lookThere(yaw, pitch, much) {
    if (!body.head) return { yaw: yaw * much, pitch: pitch * much };
    // The eyes go first and take a part of the way, the head the rest, and the neck helps it.
    const seeing = eyes.length || gaze;
    const mine = seeing ? { yaw: clamp(yaw * 0.3, -EYE.yaw * 0.7, EYE.yaw * 0.7), pitch: clamp(pitch * 0.3, -EYE.pitch * 0.7, EYE.pitch * 0.7) } : { yaw: 0, pitch: 0 };
    const goal = { yaw: clamp(yaw - mine.yaw, -HEAD.yaw, HEAD.yaw), pitch: clamp(pitch - mine.pitch, -HEAD.pitch, HEAD.pitch) };
    const front = Z.clone().applyQuaternion(still.get(body.head).spin.clone().invert());
    const now = () => anglesOf(front.clone().applyQuaternion(spinOf(body.head)));
    const was = now();
    const to = { yaw: was.yaw + (goal.yaw - was.yaw) * much, pitch: was.pitch + (goal.pitch - was.pitch) * much };
    if (body.neck) { const at = now(); spin(body.neck, new THREE.Quaternion().slerp(turn(to.yaw, to.pitch).multiply(turn(at.yaw, at.pitch).invert()), 0.4)); }
    const at = now();
    spin(body.head, turn(to.yaw, to.pitch).multiply(turn(at.yaw, at.pitch).invert()));
    // What the head can't reach, the eyes do.
    const { yaw: y, pitch: p } = now();
    return seeing ? { yaw: lerp(was.yaw, yaw, much) - y, pitch: lerp(was.pitch, pitch, much) - p } : null;
  }
  function eyesTo({ yaw = 0, pitch = 0 }) {
    const [y, p] = [clamp(yaw, -EYE.yaw, EYE.yaw), clamp(pitch, -EYE.pitch, EYE.pitch)];
    if (!y && !p) return;
    if (eyes.length) {
      const carried = body.head ? spinOf(body.head).multiply(still.get(body.head).spin.clone().invert()) : new THREE.Quaternion();
      for (const eye of eyes) spin(eye, carried.clone().multiply(turn(y, p)).multiply(carried.clone().invert()));
    } else if (gaze) {
      const [across, up] = [Math.abs(y) / EYE.yaw, Math.abs(p) / EYE.pitch];
      if (gaze.all) { wear(gaze.all[y > 0 ? 'left' : 'right'], across); wear(gaze.all[p > 0 ? 'up' : 'down'], up); return; }
      wear(gaze.left[y > 0 ? 'out' : 'in'], across);
      wear(gaze.right[y > 0 ? 'in' : 'out'], across);
      for (const one of [gaze.left, gaze.right]) wear(one[p > 0 ? 'up' : 'down'], up);
    }
  }

  // ---------- The movements that the app knows by itself ----------
  // How wide the body is between two heights, without its arms: a round belly or a big head must not have an arm in it.
  function outline() {
    back();
    object.updateMatrixWorld(true);
    const arms = new Set();
    for (const s of ['left', 'right']) (body[s].collar ?? body[s].upper)?.traverse((o) => arms.add(o));
    const steps = new Float32Array(60);
    const v = new THREE.Vector3();
    for (const mesh of meshes) {
      const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
      if (arms.has(mesh)) continue;
      for (let i = 0; i < position.count; i += Math.max(1, Math.floor(position.count / 6000))) {
        if (mesh.isSkinnedMesh) {
          let most = 0;
          for (let k = 1; k < 4; k += 1) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, most)) most = k;
          if (arms.has(mesh.skeleton.bones[skinIndex.getComponent(i, most)])) continue;
        }
        mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
        const step = clamp(Math.floor((v.y / tall) * 60), 0, 59);
        steps[step] = Math.max(steps[step], Math.abs(v.x));
      }
    }
    // Large boxes have points only at their corners, so a gap is as wide as what is above and below it.
    for (let i = 1; i < 59; i += 1) if (!steps[i]) { let k = i; while (k < 59 && !steps[k]) k += 1; steps[i] = Math.min(steps[i - 1], steps[k] || steps[i - 1]); }
    return (low, high) => { let most = 0; for (let i = clamp(Math.floor((low / tall) * 60), 0, 59); i <= clamp(Math.floor((high / tall) * 60), 0, 59); i += 1) most = Math.max(most, steps[i]); return most; };
  }
  const taught = isBody(json, found) ? movesFor({ body, hands, close, wide: outline(), placeOf, spinOf, spin, still, stand }) : null;
  if (taught) { back(); taught.show('Stands', 0); for (const { node } of rest) hanging.set(node, spinOf(node.parent)); back(); }
  const own = new Map(clips.map((c) => [c.name, c]));
  const made = taught ? Object.entries(MOVES).map(([name, { seconds, pace = 0 }]) => ({ name, label: name, seconds, pace: pace * taught.leg, made: true })) : [];
  const nameOf = (clip) => (typeof clip === 'number' ? clips[clip]?.name : clip);
  const local = (t, seconds, loop) => (seconds <= 0 ? 0 : loop ? ((t % seconds) + seconds) % seconds : clamp(t, 0, seconds));
  // A movement that only nods the head says nothing about the arms. They hang then, and don't stay spread as in the file.
  const arms = new Set([body.left.upper, body.right.upper].filter(Boolean));
  const bare = (clip) => { clip.bare ??= !!taught && arms.size > 0 && !clip.tracks.some(({ node, what }) => what === 'quaternion' && arms.has(node)); return clip.bare; };
  function show(name, t, { loop = true, travel = false }, much = 1, only = null) {
    const clip = own.get(name);
    if (clip) {
      const at = local(t, clip.seconds, loop);
      if (bare(clip) && much >= 1 && !only) taught.show('Stands', t, { loop: true, much: 1, only: null });
      play(clip, at, much, only);
      if (only === 'top') return;
      if (!travel && clip.gone) stand.position.addScaledVector(clip.gone, (-at / (clip.seconds || 1)) * much);
      if (clip.lift) stand.position.y += clip.lift * much;
    } else if (taught && MOVES[name]) taught.show(name, t, { loop, much, only });
  }

  // What it does at one moment. t: seconds. state, everything is optional:
  //   clip        the name of a movement (or its number). None: it stands, with its arms down if the app knows its skeleton
  //   speed       1 as it was made. loop: again and again (true), or once and then the end of it (false). travel: it leaves its place, as in the file
  //   blend       { clip, t, much, speed, loop, only }: a second movement over the first, much 0 to 1, for going over from one to the other. only: 'top' for
  //               chest, arms and head, so that somebody waves while he walks. Or a list of them, one over the other
  //   reach       { left or right: { to: [x, y, z], much } }: the arm brings the palm to that point, seen from the figure (here() says where that is)
  //   grip        0 to 1, or { left, right }: open fingers up to a fist, if the hand has fingers. Without it they stay as the movement has them
  //   look        { yaw, pitch, much }: where head and eyes look, in degrees. yaw to its own left, pitch up, 0 is straight ahead
  //   eyes        { yaw, pitch }: only the eyes, on top of that
  //   blink, mouth  0 to 1: closed eyes, open mouth
  //   feeling     { sad: 0.8 }: one of info.feelings. expression: { name: 0 to 1 }, the shapes of the file by their own names
  //   bones       { name: [x, y, z] }: turns single parts, in degrees, over everything else, as seen from the figure when it stands with its arms down.
  //               x tips it forwards (so an arm that hangs goes to the front with less than 0), y turns it to its left, z tilts it to its right.
  //               'head', 'neck', 'left arm', 'left elbow', 'right hand', 'left leg', 'left knee' … work for every skeleton, else the names in info.bones
  //   roll        metres that a vehicle has gone: its wheels turn as far as that
  function set(t = 0, state = {}) {
    const { clip, speed = 1, loop = true, travel, blend, look, eyes: glance, blink: shut = 0, mouth: open = 0, feeling, expression, bones, reach: arms, grip, roll = 0 } = state;
    back();
    const main = nameOf(clip) ?? (taught ? 'Stands' : null);
    if (main) show(main, t * speed, { loop, travel });
    for (const over of [blend].flat()) if (over?.much > 0) show(nameOf(over.clip) ?? 'Stands', (over.t ?? t) * (over.speed ?? 1), { loop: over.loop ?? true, travel: over.travel }, clamp(over.much, 0, 1), over.only);
    for (const [name, [x = 0, y = 0, z = 0]] of Object.entries(bones ?? {})) { const p = partCalled(name); if (p) pose(p, x, y, z); }
    for (const s of ['left', 'right']) {
      if (arms?.[s]) reach(s, arms[s].to, clamp(arms[s].much ?? 1, 0, 1));
      const much = typeof grip === 'object' ? grip?.[s] : grip;
      if (much !== undefined && much !== null) close(s, clamp(much, 0, 1));
    }
    const left = look ? lookThere(look.yaw ?? 0, look.pitch ?? 0, clamp(look.much ?? 1, 0, 1)) : null;
    eyesTo({ yaw: (left?.yaw ?? 0) + (glance?.yaw ?? 0), pitch: (left?.pitch ?? 0) + (glance?.pitch ?? 0) });
    for (const [name, much] of Object.entries(feeling ?? {})) for (const [shape, share] of Object.entries(feelings[name] ?? {})) wear(shape, share * clamp(much, 0, 1));
    for (const [name, much] of Object.entries(expression ?? {})) wear(name, much);
    if (blink) for (const shape of Object.keys(blink)) wear(shape, clamp(shut, 0, 1));
    if (mouth) for (const shape of Object.keys(mouth)) wear(shape, clamp(open, 0, 1));
    else if (body.jaw && open) pose(body.jaw, 16 * clamp(open, 0, 1), 0, 0);
    for (const { hand, spot, lies, hangs } of Object.values(hands)) {
      spot.quaternion.copy(lies);
      if (!hangs) continue;
      const own = spinOf(hand);
      const along = Y.clone().applyQuaternion(own.clone().multiply(lies)).setY(0);
      if (along.length() < 1e-3) along.copy(Z);
      along.normalize();
      spot.quaternion.copy(own.invert().multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Y.clone().cross(along), Y, along))));
    }
    if (roll) for (const wheel of wheels) { const r = radius.get(wheel); if (r) pose(wheel, roll / r / RAD, 0, 0); }
    object.updateMatrixWorld(true);
  }
  const SIDE = /^(left|right) (arm|elbow|hand|leg|knee|foot|eye|shoulder)$/;
  const CALLED = { arm: 'upper', elbow: 'fore', hand: 'hand', leg: 'thigh', knee: 'shin', foot: 'foot', eye: 'eye', shoulder: 'collar' };
  function partCalled(name) {
    if (byName.has(name)) return byName.get(name);
    const [, s, what] = SIDE.exec(name) ?? [];
    return s ? body[s][CALLED[what]] : name === 'chest' ? body.chest.at(-1) : body[name];
  }
  const radius = new Map(wheels.map((w) => { const b = new THREE.Box3().setFromObject(w, true); return [w, b.isEmpty() ? 0 : (b.max.y - b.min.y) / 2]; }));

  set(0);
  const info = {
    clips: [...clips.map(({ name, label, seconds, pace }) => ({ name, label, seconds, pace })), ...made],
    bones: bonesOf(json), head: found.head === undefined ? null : names[found.head], eyes: [found.left.eye, found.right.eye].filter((i) => i !== undefined).map((i) => names[i]),
    expressions: shapes, feelings: Object.keys(feelings), wheels: found.wheels.map((i) => names[i]), credit: creditOf(json),
    can: { look: !!body.head, eyes: eyes.length > 0 || !!gaze, blink: !!blink, mouth: !!mouth || !!body.jaw, feelings: Object.keys(feelings).length > 0, move: clips.length > 0 || made.length > 0, reach: !!taught && Object.keys(hands).length > 0, grip: Object.values(hands).some((h) => h.fingers.length), roll: wheels.length > 0 },
    arm: Math.max(0, ...['left', 'right'].filter((s) => hands[s] && body[s].upper).map((s) => placeOf(body[s].upper).distanceTo(placeOf(body[s].fore)) + placeOf(body[s].fore).distanceTo(placeOf(hands[s].spot)))),
    metres: metresFor(size.y, isBody(json, found)), missing: missingOf(json, lost),
  };
  const eyeLine = new THREE.Vector3();
  return {
    object, size: { x: size.x, y: size.y, z: size.z }, info, set,
    // A point of the scene as seen from the figure, for state.reach.
    here(x, y, z) { object.updateMatrixWorld(true); return eyeLine.set(x, y, z).applyMatrix4(object.matrixWorld.clone().invert()).toArray(); },
    // Puts something into its hand, as large as it is in the scene. The point 0, 0, 0 of the thing lies in the palm. It turns with the hand, and with the
    // thumb up it stands as it does in the scene. hangs: it hangs from the hand by a handle instead, which runs along its z, and stays upright. The next
    // set() puts it into its place. Gives back what takes it out again, or null when there is no hand.
    hold(thing, side = 'right', { hangs = false } = {}) {
      if (!hands[side]) return null;
      hands[side].hangs = hangs;
      hands[side].spot.add(thing);
      return () => { if (thing.parent === hands[side].spot) thing.removeFromParent(); };
    },
    // Where its palm is in the scene, in the pose that was set last, or null when there is no hand.
    palm(side = 'right') { return hands[side] ? hands[side].spot.getWorldPosition(new THREE.Vector3()) : null; },
    toward(x, y, z) {
      object.updateMatrixWorld(true);
      const from = body.head ? placeOf(body.head) : new THREE.Vector3(0, tall * 0.9, 0);
      const { yaw, pitch } = anglesOf(eyeLine.set(x, y, z).applyMatrix4(object.matrixWorld.clone().invert()).sub(from));
      return { yaw, pitch };
    },
    dispose() {
      for (const { spot } of Object.values(hands)) spot.removeFromParent(); // what it held is somebody else's
      const seen = new Set();
      root.traverse((o) => { o.geometry?.dispose(); o.skeleton?.dispose(); for (const m of [o.material].flat().filter(Boolean)) seen.add(m); });
      for (const m of seen) { for (const v of Object.values(m)) if (v?.isTexture) { v.source?.data?.close?.(); v.dispose(); } m.dispose(); }
      object.removeFromParent();
    },
  };
}

function numberOfMesh(mesh, associations) {
  for (let o = mesh; o; o = o.parent) { const at = associations.get(o); if (at?.meshes !== undefined) return at.meshes; }
  return undefined;
}

// Small signs of life for somebody who only stands or sits there: he blinks every few seconds, and his head never keeps quite still. Goes into state:
// set(t, { ...state, ...alive(t) }). seed: another number for everybody in the scene, so that they don't all blink at once.
export function alive(t, { seed = 1, look = { yaw: 0, pitch: 0 } } = {}) {
  const chance = (n) => { const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x); };
  // One blink in every stretch of 3.4 seconds, somewhere in it, and now and then a second one right after it.
  let shut = 0;
  const stretch = Math.floor(t / 3.4);
  for (const n of [stretch - 1, stretch]) {
    const at = n * 3.4 + 0.3 + chance(n) * 2.6;
    for (const begins of chance(n + 0.5) > 0.82 ? [at, at + 0.32] : [at]) {
      const since = t - begins;
      if (since > 0 && since < 0.24) shut = Math.max(shut, since < 0.07 ? since / 0.07 : since < 0.11 ? 1 : 1 - (since - 0.11) / 0.13);
    }
  }
  const sway = (slow, n) => Math.sin(t * slow + seed * n) * 0.6 + Math.sin(t * slow * 1.7 + seed * n * 2.3) * 0.4;
  return { blink: shut, look: { ...look, yaw: (look.yaw ?? 0) + sway(0.9, 1.7) * 1.6, pitch: (look.pitch ?? 0) + sway(0.7, 2.9) * 1.1 } };
}

