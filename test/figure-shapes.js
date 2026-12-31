// 3D files for the tests, made here out of simple boxes: a robot with a skeleton, a face and movements, and a cart with four wheels. Nothing in them
// comes from anybody else.
import * as THREE from '../public/vendor/three/three.module.js';

const RAD = Math.PI / 180;
// Collects numbers into one buffer and writes the description of a glTF file beside them.
export class Writer {
  constructor() { this.json = { asset: { version: '2.0', generator: 'Nostalgia Studio tests' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [] }; this.parts = []; this.size = 0; }
  bytes(data) {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const at = this.size;
    this.parts.push(bytes, new Uint8Array((4 - (bytes.length % 4)) % 4));
    this.size += bytes.length + ((4 - (bytes.length % 4)) % 4);
    return this.json.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: bytes.length }) - 1;
  }
  numbers(list, type) {
    const [Kind, componentType] = type === 'JOINTS' ? [Uint16Array, 5123] : type === 'INDEX' ? [Uint32Array, 5125] : [Float32Array, 5126];
    const wide = { SCALAR: 1, INDEX: 1, VEC2: 2, VEC3: 3, VEC4: 4, JOINTS: 4, MAT4: 16 }[type];
    const count = list.length / wide;
    const ends = type === 'VEC3' || type === 'SCALAR' ? { min: Array.from({ length: wide }, (_, k) => Math.min(...list.filter((_, i) => i % wide === k))), max: Array.from({ length: wide }, (_, k) => Math.max(...list.filter((_, i) => i % wide === k))) } : {};
    return this.json.accessors.push({ bufferView: this.bytes(Kind.from(list)), componentType, count, type: { JOINTS: 'VEC4', INDEX: 'SCALAR' }[type] ?? type, ...ends }) - 1;
  }
  get bin() { const all = new Uint8Array(this.size); let at = 0; for (const part of this.parts) { all.set(part, at); at += part.length; } return all; }
  // As one file. change: a last word about its description.
  glb(change = () => {}) {
    const { bin } = this;
    const json = structuredClone(this.json);
    json.buffers = [{ byteLength: bin.length }];
    change(json);
    const words = new TextEncoder().encode(JSON.stringify(json));
    const long = Math.ceil(words.length / 4) * 4;
    const all = new Uint8Array(28 + long + bin.length).fill(32, 20, 20 + long);
    const view = new DataView(all.buffer);
    [0x46546c67, 2, all.length, long, 0x4e4f534a].forEach((n, i) => view.setUint32(i * 4, n, true));
    all.set(words, 20);
    [bin.length, 0x004e4942].forEach((n, i) => view.setUint32(20 + long + i * 4, n, true));
    all.set(bin, 28 + long);
    return all;
  }
  // As a .gltf with its numbers in a file of their own.
  gltf(bin = 'robot.bin') { return { json: new TextEncoder().encode(JSON.stringify({ ...this.json, buffers: [{ byteLength: this.size, uri: bin }] })), files: { [bin]: this.bin } }; }
}

// The bones of the robot: where each one begins, in metres, in the pose with its arms spread, looking along +z. Its left is +x.
const BONES = {
  hips: [null, 0, 0.95, 0], spine: ['hips', 0, 1.08, 0], chest: ['spine', 0, 1.25, 0], neck: ['chest', 0, 1.48, 0], head: ['neck', 0, 1.56, 0],
  'eye.L': ['head', 0.035, 1.64, 0.1], 'eye.R': ['head', -0.035, 1.64, 0.1], jaw: ['head', 0, 1.6, 0.02],
  'upper.L': ['chest', 0.18, 1.42, 0], 'fore.L': ['upper.L', 0.46, 1.42, 0], 'hand.L': ['fore.L', 0.72, 1.42, 0],
  'upper.R': ['chest', -0.18, 1.42, 0], 'fore.R': ['upper.R', -0.46, 1.42, 0], 'hand.R': ['fore.R', -0.72, 1.42, 0],
  'thigh.L': ['hips', 0.1, 0.92, 0], 'shin.L': ['thigh.L', 0.1, 0.5, 0.01], 'foot.L': ['shin.L', 0.1, 0.09, -0.02], 'toe.L': ['foot.L', 0.1, 0.03, 0.13],
  'thigh.R': ['hips', -0.1, 0.92, 0], 'shin.R': ['thigh.R', -0.1, 0.5, 0.01], 'foot.R': ['shin.R', -0.1, 0.09, -0.02], 'toe.R': ['foot.R', -0.1, 0.03, 0.13],
};
// Four fingers and a thumb for each hand, three bones each: [bone, where it begins, how long].
const LONG = [0.036, 0.028, 0.024];
const FINGERS = ['L', 'R'].flatMap((s) => { const o = s === 'L' ? 1 : -1; return [
  ...['index', 'middle', 'ring', 'pinky'].flatMap((name, n) => LONG.map((long, i) => [`${name}${i + 1}.${s}`, i ? `${name}${i}.${s}` : `hand.${s}`, [o * (0.81 + LONG.slice(0, i).reduce((a, b) => a + b, 0)), 1.42, 0.033 - 0.022 * n], [o * long * 0.94, 0, 0]])),
  ...[1, 2, 3].map((i) => [`thumb${i}.${s}`, i > 1 ? `thumb${i - 1}.${s}` : `hand.${s}`, [o * (0.735 + 0.02 * i), 1.412, 0.03 + 0.021 * (i - 1)], [o * 0.018, 0, 0.02]]),
]; });
// How different programs call them.
const CALLED = {
  mixamo: { hips: 'Hips', spine: 'Spine', chest: 'Spine2', neck: 'Neck', head: 'Head', eye: 'Eye', jaw: 'Jaw', upper: 'Arm', fore: 'ForeArm', hand: 'Hand', thigh: 'UpLeg', shin: 'Leg', foot: 'Foot', toe: 'ToeBase' },
  blender: { hips: 'pelvis', spine: 'spine', chest: 'chest', neck: 'neck', head: 'head', eye: 'eye', jaw: 'jaw', upper: 'upper_arm', fore: 'forearm', hand: 'hand', thigh: 'thigh', shin: 'shin', foot: 'foot', toe: 'toe' },
  unreal: { hips: 'pelvis', spine: 'spine_01', chest: 'spine_03', neck: 'neck_01', head: 'head', eye: 'eye', jaw: 'jaw', upper: 'upperarm', fore: 'lowerarm', hand: 'hand', thigh: 'thigh', shin: 'calf', foot: 'foot', toe: 'ball' },
};
export function nameIn(style, bone) {
  const [part, side] = bone.split('.');
  const [, finger, n] = /^(index|middle|ring|pinky|thumb)(\d)$/.exec(part) ?? [];
  if (finger) return style === 'mixamo' ? `mixamorig:${{ L: 'Left', R: 'Right' }[side]}Hand${finger[0].toUpperCase()}${finger.slice(1)}${n}` : style === 'blender' ? `${finger === 'thumb' ? '' : 'f_'}${finger}.0${n}.${side}` : `${finger}_0${n}_${side.toLowerCase()}`;
  const word = CALLED[style][part];
  if (style === 'mixamo') return `mixamorig:${side ? { L: 'Left', R: 'Right' }[side] : ''}${word}`;
  if (style === 'blender') return side ? `${word}.${side}` : word;
  return side ? `${word}_${side.toLowerCase()}` : word;
}
// The boxes that it is made of: [bone, from, to, wide, deep, colour]
const [GREY, RED, DARK, SKIN, WHITE] = [[0.55, 0.6, 0.65], [0.75, 0.15, 0.1], [0.12, 0.13, 0.16], [0.86, 0.66, 0.5], [0.95, 0.95, 0.95]];
const BOXES = [
  ['hips', [0, 0.88, 0], [0, 1.08, 0], 0.3, 0.19, DARK], ['spine', [0, 1.08, 0], [0, 1.27, 0], 0.28, 0.18, RED], ['chest', [0, 1.25, 0], [0, 1.48, 0], 0.36, 0.21, RED], ['neck', [0, 1.46, 0], [0, 1.57, 0], 0.1, 0.1, SKIN],
  ['head', [0, 1.55, 0], [0, 1.78, 0], 0.18, 0.2, SKIN], ['head', [0, 1.75, -0.01], [0, 1.82, -0.01], 0.21, 0.23, DARK], ['jaw', [0, 1.57, 0.095], [0, 1.59, 0.095], 0.08, 0.03, DARK],
  ...['L', 'R'].flatMap((s) => { const o = s === 'L' ? 1 : -1; return [
    [`eye.${s}`, [o * 0.035, 1.622, 0.1], [o * 0.035, 1.658, 0.1], 0.036, 0.02, WHITE], [`eye.${s}`, [o * 0.035, 1.632, 0.112], [o * 0.035, 1.648, 0.112], 0.016, 0.008, DARK],
    [`upper.${s}`, [o * 0.16, 1.42, 0], [o * 0.47, 1.42, 0], 0.1, 0.1, RED], [`fore.${s}`, [o * 0.45, 1.42, 0], [o * 0.73, 1.42, 0], 0.08, 0.08, GREY], [`hand.${s}`, [o * 0.72, 1.42, 0], [o * 0.88, 1.42, 0], 0.04, 0.09, SKIN],
    [`hand.${s}`, [o * 0.76, 1.42, 0.03], [o * 0.76, 1.42, 0.1], 0.03, 0.03, SKIN],
    [`thigh.${s}`, [o * 0.1, 0.95, 0], [o * 0.1, 0.49, 0.005], 0.14, 0.15, DARK], [`shin.${s}`, [o * 0.1, 0.51, 0.005], [o * 0.1, 0.08, -0.01], 0.11, 0.12, DARK],
    [`foot.${s}`, [o * 0.1, 0.045, -0.08], [o * 0.1, 0.045, 0.13], 0.1, 0.09, GREY], [`toe.${s}`, [o * 0.1, 0.03, 0.12], [o * 0.1, 0.03, 0.2], 0.1, 0.06, GREY]]; }),
];
function boxAt([bone, from, to, wide, deep, colour]) {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const way = b.clone().sub(a);
  const shape = new THREE.BoxGeometry(wide, way.length(), deep).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
  shape.translate(...a.add(b).multiplyScalar(0.5));
  return { bone, colour, positions: [...shape.attributes.position.array], normals: [...shape.attributes.normal.array], index: [...shape.index.array] };
}
const key = (t, q) => ({ t, q });
const about = (x, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * RAD, y * RAD, z * RAD));

// names: which program made it. faces: the direction it looks in the file, in degrees from +z. big: how many units a metre has. twisted: every bone has
// axes of its own, as in most real files. clips, face, eyes, fingers: whether it has movements, shapes for its face, bones for its eyes and its fingers.
// picture: the bytes of a PNG that is laid around it. belly, skull: half as wide as a round belly or a big head, in metres.
export function robot({ names = 'mixamo', faces = 0, big = 1, up = 0, aside = 0, twisted = false, clips = true, face = true, eyes = true, legs = true, fingers = false, picture = null, belly = 0, skull = 0 } = {}) {
  const w = new Writer();
  const { json } = w;
  const bones = Object.entries(BONES).filter(([bone]) => (eyes || !bone.startsWith('eye')) && (legs || !/thigh|shin|foot|toe/.test(bone)));
  if (fingers) bones.push(...FINGERS.map(([bone, above, from]) => [bone, [above, ...from]]));
  const spun = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), faces * RAD);
  const world = new Map(bones.map(([bone, [, x, y, z]], i) => [bone, {
    p: new THREE.Vector3(x, y, z).applyQuaternion(spun).multiplyScalar(big).add(new THREE.Vector3(aside, up, 0)),
    q: twisted ? new THREE.Quaternion().setFromEuler(new THREE.Euler(i * 1.3, i * 0.7, i * 2.1)) : new THREE.Quaternion(),
  }]));
  const at = new Map();
  for (const [bone, [above]] of bones) {
    const [me, over] = [world.get(bone), above && world.get(above)];
    const p = over ? me.p.clone().sub(over.p).applyQuaternion(over.q.clone().invert()) : me.p;
    const q = over ? over.q.clone().invert().multiply(me.q) : me.q;
    at.set(bone, json.nodes.push({ name: nameIn(names, bone), translation: p.toArray(), rotation: q.toArray() }) - 1);
    if (above) (json.nodes[at.get(above)].children ??= []).push(at.get(bone));
  }
  const joints = bones.map(([bone]) => at.get(bone));
  const boxes = BOXES.filter(([bone]) => at.has(bone) && !(fingers && bone.startsWith('hand')));
  if (fingers) {
    for (const o of [1, -1]) boxes.push([`hand.${o > 0 ? 'L' : 'R'}`, [o * 0.72, 1.42, 0], [o * 0.812, 1.42, 0], 0.03, 0.088, SKIN]);
    for (const [bone, , [x, y, z], [a, b, c]] of FINGERS) boxes.push([bone, [x, y, z], [x + a, y + b, z + c], 0.018, 0.018, bone.startsWith('thumb') ? [0.8, 0.58, 0.44] : SKIN]);
  }
  if (belly) boxes.push(['spine', [0, 0.85, 0], [0, 1.36, 0], 2 * belly, 1.5 * belly, RED]);
  if (skull) boxes.push(['head', [0, 1.52, 0], [0, 1.52 + 1.7 * skull, 0], 2 * skull, 1.5 * skull, SKIN]);
  const parts = boxes.map(boxAt);
  const primitive = (list, targets) => {
    const [positions, normals, tied, weights, index, colours, places] = [[], [], [], [], [], [], []];
    for (const part of list) {
      const start = positions.length / 3;
      for (let i = 0; i < part.positions.length; i += 3) {
        positions.push(...new THREE.Vector3(...part.positions.slice(i, i + 3)).applyQuaternion(spun).multiplyScalar(big).add(new THREE.Vector3(aside, up, 0)).toArray());
        normals.push(...new THREE.Vector3(...part.normals.slice(i, i + 3)).applyQuaternion(spun).toArray());
        tied.push(joints.indexOf(at.get(part.bone)), 0, 0, 0);
        weights.push(1, 0, 0, 0);
        colours.push(...(picture ? [1, 1, 1] : part.colour), 1);
        places.push((part.positions[i] + 1) / 2, 1 - part.positions[i + 1] / 1.9);
      }
      index.push(...part.index.map((n) => n + start));
    }
    return {
      attributes: { POSITION: w.numbers(positions, 'VEC3'), NORMAL: w.numbers(normals, 'VEC3'), JOINTS_0: w.numbers(tied, 'JOINTS'), WEIGHTS_0: w.numbers(weights, 'VEC4'), COLOR_0: w.numbers(colours, 'VEC4'), ...(picture && { TEXCOORD_0: w.numbers(places, 'VEC2') }) },
      indices: w.numbers(index, 'INDEX'), material: 0, ...(targets && { targets: targets(positions, list) }),
    };
  };
  json.materials = [{ name: 'Paint', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.6 } }];
  if (picture) {
    Object.assign(json, { images: [{ name: 'Colours', mimeType: 'image/png', bufferView: w.bytes(picture) }], textures: [{ source: 0 }] });
    json.materials[0].pbrMetallicRoughness.baseColorTexture = { index: 0 };
  }
  const onHead = (p) => ['jaw', 'eye.L', 'eye.R'].includes(p.bone);
  json.meshes.push({ name: 'Body', primitives: [primitive(parts.filter((p) => !onHead(p)))] });
  const moved = (list, how) => { const out = []; for (const p of list) for (let i = 0; i < p.positions.length; i += 3) out.push(...new THREE.Vector3(...how(p, p.positions.slice(i, i + 3))).applyQuaternion(spun).multiplyScalar(big).toArray()); return { POSITION: w.numbers(out, 'VEC3') }; };
  const SHAPES = {
    eyeBlinkLeft: (p, [, y]) => (p.bone === 'eye.L' ? [0, (1.64 - y) * 0.95, 0] : [0, 0, 0]), eyeBlinkRight: (p, [, y]) => (p.bone === 'eye.R' ? [0, (1.64 - y) * 0.95, 0] : [0, 0, 0]),
    jawOpen: (p, [, y]) => (p.bone === 'jaw' && y < 1.58 ? [0, -0.03, 0] : [0, 0, 0]),
    mouthSmileLeft: (p, [x]) => (p.bone === 'jaw' && x > 0 ? [0.01, 0.012, 0] : [0, 0, 0]), mouthSmileRight: (p, [x]) => (p.bone === 'jaw' && x < 0 ? [-0.01, 0.012, 0] : [0, 0, 0]),
    mouthFrownLeft: (p, [x]) => (p.bone === 'jaw' && x > 0 ? [0, -0.012, 0] : [0, 0, 0]), mouthFrownRight: (p, [x]) => (p.bone === 'jaw' && x < 0 ? [0, -0.012, 0] : [0, 0, 0]),
    browInnerUp: (p) => (p.bone.startsWith('eye') ? [0, 0.004, 0] : [0, 0, 0]),
  };
  const faced = parts.filter(onHead);
  json.meshes.push({ name: 'Face', primitives: [primitive(faced, face ? (_, list) => Object.values(SHAPES).map((how) => moved(list, how)) : null)], ...(face && { extras: { targetNames: Object.keys(SHAPES) }, weights: Object.keys(SHAPES).map(() => 0) }) });
  const inverse = joints.flatMap((_, i) => { const { p, q } = world.get(bones[i][0]); return new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)).invert().toArray(); });
  json.skins = [{ joints, skeleton: joints[0], inverseBindMatrices: w.numbers(inverse, 'MAT4') }];
  const body = json.nodes.push({ name: 'Body', mesh: 0, skin: 0 }) - 1;
  const head = json.nodes.push({ name: 'Face', mesh: 1, skin: 0 }) - 1;
  json.scenes[0].nodes = [joints[0], body, head];
  if (clips && legs) {
    json.animations = [];
    // Turns bones as seen from the robot. moves: { bone: [{ t, q }] }, goes: where the hips are, [[t, x, y, z]] in metres.
    const clip = (name, moves, goes) => {
      const samplers = [];
      const channels = [];
      const add = (node, path, input, output) => { samplers.push({ input, output, interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node, path } }); };
      for (const [bone, keys] of Object.entries(moves)) {
        const above = BONES[bone][0] ? world.get(BONES[bone][0]).q : new THREE.Quaternion();
        const own = world.get(bone).q;
        const turned = keys.map(({ q }) => above.clone().invert().multiply(spun.clone().multiply(q).multiply(spun.clone().invert())).multiply(own));
        add(at.get(bone), 'rotation', w.numbers(keys.map((k) => k.t), 'SCALAR'), w.numbers(turned.flatMap((q) => q.toArray()), 'VEC4'));
      }
      if (goes) add(at.get('hips'), 'translation', w.numbers(goes.map(([t]) => t), 'SCALAR'), w.numbers(goes.flatMap(([, x, y, z]) => new THREE.Vector3(x, y, z).applyQuaternion(spun).multiplyScalar(big).add(new THREE.Vector3(aside, up, 0)).toArray()), 'VEC3'));
      json.animations.push({ name, samplers, channels });
    };
    const times = Array.from({ length: 25 }, (_, i) => i / 24);
    const swing = (much, phase) => times.map((t) => key(t, about(much * Math.sin((t + phase) * Math.PI * 2))));
    const steps = { 'thigh.L': swing(-26, 0), 'thigh.R': swing(-26, 0.5), 'shin.L': times.map((t) => key(t, about(40 * Math.max(0, Math.cos(t * Math.PI * 2))))), 'shin.R': times.map((t) => key(t, about(40 * Math.max(0, -Math.cos(t * Math.PI * 2))))) };
    clip('Walk', steps);
    clip('Walk away', steps, [[0, 0, 0.95, 0], [1, 0, 0.95, 1.2]]);
    clip('Nod', { head: [key(0, about(0)), key(0.5, about(30)), key(2, about(0))] });
    clip('Crouched', { head: [key(0, about(0)), key(1, about(5))] }, [[0, 0, 0.8, 0], [1, 0, 0.8, 0]]);
  }
  return w;
}

// Something without a skeleton: a box on four wheels, with its front at -x.
export function cart() {
  const w = new Writer();
  const { json } = w;
  json.materials = [{ pbrMetallicRoughness: { baseColorFactor: [0.2, 0.45, 0.3, 1], metallicFactor: 0 } }, { pbrMetallicRoughness: { baseColorFactor: [0.05, 0.05, 0.05, 1], metallicFactor: 0 } }];
  const mesh = (shape, material) => json.meshes.push({ primitives: [{ attributes: { POSITION: w.numbers([...shape.attributes.position.array], 'VEC3'), NORMAL: w.numbers([...shape.attributes.normal.array], 'VEC3') }, indices: w.numbers([...shape.index.array], 'INDEX'), material }] }) - 1;
  const [box, wheel] = [mesh(new THREE.BoxGeometry(2, 0.6, 1), 0), mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 16).rotateX(Math.PI / 2), 1)];
  json.nodes.push({ name: 'Cart', children: [1, 2, 3, 4, 5] }, { name: 'Box', mesh: box, translation: [0, 0.7, 0] },
    ...[['Wheel_FL', -0.7, 0.55], ['Wheel_FR', -0.7, -0.55], ['Wheel_BL', 0.7, 0.55], ['Wheel_BR', 0.7, -0.55]].map(([name, x, z]) => ({ name, mesh: wheel, translation: [x, 0.3, z] })));
  json.scenes[0].nodes = [0];
  return w;
}

// A small thing to carry: a red can with a handle and a spout, half a metre high, with its spout to the right.
export function can() {
  const w = new Writer();
  const { json } = w;
  json.materials = [{ pbrMetallicRoughness: { baseColorFactor: [0.72, 0.09, 0.07, 1], metallicFactor: 0 } }, { pbrMetallicRoughness: { baseColorFactor: [0.09, 0.09, 0.1, 1], metallicFactor: 0 } }];
  const box = (size, at, material) => {
    const shape = new THREE.BoxGeometry(...size);
    const mesh = json.meshes.push({ primitives: [{ attributes: { POSITION: w.numbers([...shape.attributes.position.array], 'VEC3'), NORMAL: w.numbers([...shape.attributes.normal.array], 'VEC3') }, indices: w.numbers([...shape.index.array], 'INDEX'), material }] }) - 1;
    return json.nodes.push({ mesh, translation: at }) - 1;
  };
  json.scenes[0].nodes = [
    box([0.34, 0.36, 0.16], [0, 0.18, 0], 0), box([0.03, 0.09, 0.03], [-0.11, 0.405, 0], 1), box([0.03, 0.09, 0.03], [0.05, 0.405, 0], 1),
    box([0.2, 0.035, 0.04], [-0.03, 0.465, 0], 1), box([0.05, 0.08, 0.05], [0.135, 0.4, 0], 1),
  ];
  return w;
}
