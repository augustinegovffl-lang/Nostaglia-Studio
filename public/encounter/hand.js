// The viewer's own hands: a real hand shape with 25 joints (WebXR generic hand, MIT licence), its skin drawn here.
// In the model's own space the wrist is the middle, the fingers point down (-y), the thumb points forward (-z), and the back of the
// hand looks outwards. So a hand that hangs beside somebody who looks along -z needs no turning at all.
import * as THREE from 'three';

const RAD = Math.PI / 180;
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => {
  const x = clamp((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};

// ---------- Reading the model ----------
function readModel(buffer) {
  const view = new DataView(buffer);
  const long = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, long)));
  const start = 20 + long + 8;
  const read = (index) => {
    const a = json.accessors[index];
    const v = json.bufferViews[a.bufferView];
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
    const Kind = { 5126: Float32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
    const from = start + (v.byteOffset || 0) + (a.byteOffset || 0);
    return new Kind(buffer.slice(from, from + a.count * size * Kind.BYTES_PER_ELEMENT));
  };
  const part = json.meshes[0].primitives[0];
  const skin = json.skins[0];
  const inverse = read(skin.inverseBindMatrices);
  const joints = skin.joints.map((n, i) => {
    const away = new THREE.Matrix4().fromArray(inverse, i * 16);
    return { name: json.nodes[n].name, away, bind: away.clone().invert() };
  });
  return {
    joints,
    position: read(part.attributes.POSITION),
    normal: read(part.attributes.NORMAL),
    uv: read(part.attributes.TEXCOORD_0),
    skinIndex: read(part.attributes.JOINTS_0),
    skinWeight: read(part.attributes.WEIGHTS_0),
    index: read(part.indices),
  };
}

// Every triangle becomes four, and the new corners bulge out as the skin around them does. The outline gets round.
function finer(m) {
  const count = m.position.length / 3;
  const position = [...m.position];
  const normal = [...m.normal];
  const uv = [...m.uv];
  const skinIndex = [...m.skinIndex];
  const skinWeight = [...m.skinWeight];
  const index = [];
  const middle = new Map();
  const vec = (list, i) => [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]];
  const between = (a, b) => {
    const key = a < b ? a * count + b : b * count + a;
    if (middle.has(key)) return middle.get(key);
    const [p, q, n, o] = [vec(position, a), vec(position, b), vec(normal, a), vec(normal, b)];
    const mid = p.map((v, i) => (v + q[i]) / 2);
    const onto = (at, dir) => {
      const d = mid.reduce((s, v, i) => s + (v - at[i]) * dir[i], 0);
      return mid.map((v, i) => v - d * dir[i]);
    };
    const [one, two] = [onto(p, n), onto(q, o)];
    position.push(...mid.map((v, i) => v * 0.3 + ((one[i] + two[i]) / 2) * 0.7));
    const s = n.map((v, i) => v + o[i]);
    const l = Math.hypot(...s) || 1;
    normal.push(...s.map((v) => v / l));
    uv.push((uv[a * 2] + uv[b * 2]) / 2, (uv[a * 2 + 1] + uv[b * 2 + 1]) / 2);
    const sum = new Map();
    for (const v of [a, b])
      for (let k = 0; k < 4; k += 1) {
        const w = skinWeight[v * 4 + k] / 2;
        if (w) sum.set(skinIndex[v * 4 + k], (sum.get(skinIndex[v * 4 + k]) || 0) + w);
      }
    const best = [...sum].sort((x, y) => y[1] - x[1]).slice(0, 4);
    const all = best.reduce((t, x) => t + x[1], 0) || 1;
    for (let k = 0; k < 4; k += 1) {
      skinIndex.push(best[k]?.[0] ?? 0);
      skinWeight.push((best[k]?.[1] ?? 0) / all);
    }
    const id = position.length / 3 - 1;
    middle.set(key, id);
    return id;
  };
  for (let i = 0; i < m.index.length; i += 3) {
    const [a, b, c] = [m.index[i], m.index[i + 1], m.index[i + 2]];
    const [ab, bc, ca] = [between(a, b), between(b, c), between(c, a)];
    index.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  return { ...m, position, normal, uv, skinIndex, skinWeight, index };
}

// ---------- The skin ----------
const noise = (x, y, z) => {
  const h = (a, b, c) => {
    const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [fx, fy, fz] = [x - ix, y - iy, z - iz].map((f) => f * f * (3 - 2 * f));
  let sum = 0;
  for (let i = 0; i < 8; i += 1) {
    const [a, b, c] = [i & 1, (i >> 1) & 1, (i >> 2) & 1];
    sum += h(ix + a, iy + b, iz + c) * (a ? fx : 1 - fx) * (b ? fy : 1 - fy) * (c ? fz : 1 - fz);
  }
  return sum;
};

// Colour and height of the skin for every point of the model's own picture. Nails, knuckles, folds and veins sit where the joints are.
function skinPictures(m, { size = 768, tone = [196, 138, 104] } = {}) {
  const at = Object.fromEntries(m.joints.map((j) => [j.name, j.bind]));
  const local = (matrix, p) => new THREE.Vector3(...p).applyMatrix4(new THREE.Matrix4().copy(matrix).invert());
  const digits = [...FINGERS.map((f) => `${f}-finger-phalanx-distal`), 'thumb-phalanx-distal'].map((name) => {
    const back = new THREE.Matrix4().copy(at[name]).invert();
    let end = 0;
    let wide = 0;
    const own = m.joints.findIndex((j) => j.name === name);
    const tip = m.joints.findIndex((j) => j.name === name.replace('phalanx-distal', 'tip'));
    for (let i = 0; i < m.position.length / 3; i += 1) {
      let w = 0;
      for (let k = 0; k < 4; k += 1) if ([own, tip].includes(m.skinIndex[i * 4 + k])) w += m.skinWeight[i * 4 + k];
      if (w < 0.6) continue;
      const v = new THREE.Vector3(m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]).applyMatrix4(back);
      end = Math.max(end, -v.z);
      wide = Math.max(wide, Math.abs(v.x));
    }
    return { back, end, wide };
  });
  const folds = m.joints
    .filter((j) => /phalanx-(proximal|intermediate|distal)$/.test(j.name))
    .map((j) => ({ back: new THREE.Matrix4().copy(j.bind).invert(), knuckle: /proximal$/.test(j.name) && !/thumb/.test(j.name) }));
  const wrist = new THREE.Matrix4().copy(at.wrist).invert();
  const paint = document.createElement('canvas');
  const high = document.createElement('canvas');
  paint.width = paint.height = high.width = high.height = size;
  const [g, h] = [paint.getContext('2d'), high.getContext('2d')];
  const [colour, bump] = [g.createImageData(size, size), h.createImageData(size, size)];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const v = new THREE.Vector3();
  const dot = (x, y) => {
    // light and dark patches, as real skin has them
    const patch = noise(p.x * 95, p.y * 95, p.z * 95) - 0.5;
    const fine = noise(p.x * 900, p.y * 900, p.z * 900) - 0.5;
    let [r, gr, b] = tone;
    let up = 0.5 + fine * 0.12;
    const w = v.copy(p).applyMatrix4(wrist);
    const palm = smooth(0.1, -0.5, n.clone().transformDirection(wrist).y); // 0 on the back of the hand, 1 in the palm
    r += patch * 26 + palm * 14;
    gr += patch * 20 + palm * 2;
    b += patch * 16 + palm * 6;
    // Veins on the back of the hand, very faint.
    const vein = Math.abs(noise(w.x * 60 + 9, w.z * 26, 3) - 0.5) * (1 - palm) * smooth(0.0, -0.03, w.z) * smooth(-0.1, -0.08, w.z);
    if (vein && vein < 0.035) {
      const k = (1 - vein / 0.035) * 0.5;
      r -= 12 * k;
      gr -= 5 * k;
      up += 0.1 * k;
    }
    for (const f of folds) {
      const q = v.copy(p).applyMatrix4(f.back);
      const far = Math.hypot(q.x, q.y, q.z);
      if (far > 0.017) continue;
      const near = 1 - smooth(0.004, 0.016, far);
      const top = q.y > 0;
      r += near * (f.knuckle ? 10 : 7);
      gr -= near * 11;
      b -= near * 9;
      const lines = f.knuckle ? 0.35 : 1;
      for (const o of top ? [-0.0024, 0, 0.0021] : [0]) {
        // Soft and not quite straight. Drawn as sharp waves, they stay drawn waves in every painting made from it.
        const cut = Math.exp(-(((q.z - o + 0.0002 * Math.sin(q.x * 480 + o * 2000)) / 0.00062) ** 2)) * near * lines * 0.55;
        r -= 34 * cut;
        gr -= 32 * cut;
        b -= 28 * cut;
        up -= 0.3 * cut;
      }
    }
    for (const d of digits) {
      const q = v.copy(p).applyMatrix4(d.back);
      if (-q.z < 0 || Math.abs(q.x) > d.wide * 1.1 || -q.z > d.end * 1.1) continue;
      const long = -q.z / d.end;
      const side = Math.abs(q.x) / d.wide;
      r += smooth(0.45, 1, long) * 10; // finger tips are a little redder
      if (q.y < 0.001) continue;
      const nail = Math.hypot(Math.max(0, side - 0.42) / 0.3, Math.max(0, Math.abs(long - 0.72) - 0.13) / 0.15);
      const on = 1 - smooth(0.82, 1.0, nail);
      const edge = Math.exp(-(((nail - 1.02) / 0.14) ** 2));
      const white = smooth(0.93, 0.965, long) * on;
      r += on * 26 + white * 16 - edge * 30;
      gr += on * 20 + white * 40 - edge * 34;
      b += on * 22 + white * 48 - edge * 30;
      up += on * 0.14 - edge * 0.25;
    }
    const i = (y * size + x) * 4;
    colour.data.set([r, gr, b, 255], i);
    const tall = clamp(up) * 255;
    bump.data.set([tall, tall, tall, 255], i);
  };
  const seen = new Uint8Array(size * size);
  for (let t = 0; t < m.index.length; t += 3) {
    const c = [0, 1, 2].map((k) => m.index[t + k]);
    const px = c.map((i) => [m.uv[i * 2] * size - 0.5, m.uv[i * 2 + 1] * size - 0.5]);
    const area = (px[1][0] - px[0][0]) * (px[2][1] - px[0][1]) - (px[2][0] - px[0][0]) * (px[1][1] - px[0][1]);
    if (!area) continue;
    const box = [0, 1].map((k) => [Math.max(0, Math.floor(Math.min(...px.map((q) => q[k])) - 1.5)), Math.min(size - 1, Math.ceil(Math.max(...px.map((q) => q[k])) + 1.5))]);
    for (let y = box[1][0]; y <= box[1][1]; y += 1)
      for (let x = box[0][0]; x <= box[0][1]; x += 1) {
        const b1 = ((x - px[0][0]) * (px[2][1] - px[0][1]) - (px[2][0] - px[0][0]) * (y - px[0][1])) / area;
        const b2 = ((px[1][0] - px[0][0]) * (y - px[0][1]) - (x - px[0][0]) * (px[1][1] - px[0][1])) / area;
        const b0 = 1 - b1 - b2;
        const inside = Math.min(b0, b1, b2) >= -1e-6;
        const k = y * size + x;
        // A border of two dots around every piece, or its edges show as thin lines.
        if ((!inside && Math.min(b0, b1, b2) < -0.6) || seen[k] === 2 || (!inside && seen[k])) continue;
        seen[k] = inside ? 2 : 1;
        const w = [b0, b1, b2];
        p.set(0, 0, 0);
        n.set(0, 0, 0);
        for (let q = 0; q < 3; q += 1) {
          p.x += m.position[c[q] * 3] * w[q];
          p.y += m.position[c[q] * 3 + 1] * w[q];
          p.z += m.position[c[q] * 3 + 2] * w[q];
          n.x += m.normal[c[q] * 3] * w[q];
          n.y += m.normal[c[q] * 3 + 1] * w[q];
          n.z += m.normal[c[q] * 3 + 2] * w[q];
        }
        dot(x, y);
      }
  }
  g.putImageData(colour, 0, 0);
  h.putImageData(bump, 0, 0);
  const map = new THREE.CanvasTexture(paint);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(high);
  for (const t of [map, bumpMap]) {
    t.flipY = false;
    t.anisotropy = 8;
  }
  void local;
  return { map, bumpMap };
}

// ---------- Poses: how far each joint is bent, in degrees ----------
// A finger: [at the knuckle, in the middle, at the tip]. The thumb: [towards the palm, away from the hand, middle, tip].
export const HANDS = {
  // hanging, nobody thinks about it
  loose: { index: [16, 26, 14], middle: [22, 32, 18], ring: [27, 36, 20], pinky: [30, 36, 20], thumb: [6, 6, 10, 14], spread: 2 },
  // a little firmer while walking
  walking: { index: [6, 17, 9], middle: [14, 25, 14], ring: [21, 32, 18], pinky: [26, 34, 19], thumb: [15, -20, 6, 6], spread: 2 },
  // open, before it takes something
  open: { index: [4, 14, 8], middle: [6, 14, 8], ring: [8, 16, 8], pinky: [8, 18, 10], thumb: [-8, 22, 6, 4], spread: 8 },
  // around a handle as thick as a finger, with the thumb over the ends of the first two fingers
  grip: { index: [55, 90, 45], middle: [64, 92, 48], ring: [70, 92, 48], pinky: [74, 88, 46], thumb: [39, 40, 38, 48], spread: 0 },
  // four fingers behind something flat, to pull at it
  hook: { index: [30, 82, 46], middle: [32, 86, 48], ring: [36, 84, 46], pinky: [40, 78, 42], thumb: [8, 10, 14, 18], spread: 1 },
  // a finger that turns or presses something, the thumb against it
  pinch: { index: [48, 48, 28], middle: [54, 56, 30], ring: [40, 50, 26], pinky: [34, 44, 24], thumb: [30, 14, 20, 26], spread: 2 },
  // around the edge of a cap that is as wide as a palm, with the thumb and three fingertips
  lid: { index: [20, 56, 32], middle: [27, 51, 31], ring: [38, 33, 17], pinky: [41, 33, 17], thumb: [26, 42, 14, -4], spread: 0 },
  // half raised, before a word comes
  asking: { index: [10, 22, 12], middle: [16, 26, 14], ring: [22, 32, 16], pinky: [26, 34, 18], thumb: [0, 14, 8, 8], spread: 5 },
};
export function mixPose(a, b, p) {
  const out = { spread: a.spread + (b.spread - a.spread) * p };
  for (const k of [...FINGERS, 'thumb']) out[k] = a[k].map((v, i) => v + (b[k][i] - v) * p);
  return out;
}

const models = new Map();
export async function loadHands(base = '/vendor/hands/') {
  for (const side of ['left', 'right']) {
    if (models.has(side)) continue;
    const res = await fetch(`${base}${side}.glb`);
    if (!res.ok) throw new Error(`the ${side} hand could not be loaded`);
    models.set(side, finer(readModel(await res.arrayBuffer())));
  }
}

export class Hand {
  constructor(side, { tone } = {}) {
    const m = models.get(side);
    if (!m) throw new Error('loadHands comes first');
    this.side = side;
    this.joints = m.joints;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(m.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(m.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(m.skinIndex, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(m.skinWeight, 4));
    g.setIndex(m.index);
    const material = new THREE.MeshPhysicalMaterial({
      name: 'hand', // both are the same skin, see flats in encounter.js
      ...skinPictures(m, { tone }),
      bumpScale: 0.9,
      roughness: 0.58,
      metalness: 0,
      // light that goes a little way into the skin and comes out red
      sheen: 0.35,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color('#ff6a3c'),
      specularIntensity: 0.55,
    });
    this.bones = m.joints.map((j) => {
      const b = new THREE.Bone();
      b.name = j.name;
      b.matrixAutoUpdate = false;
      return b;
    });
    this.object = new THREE.Group();
    this.object.matrixAutoUpdate = false;
    const mesh = new THREE.SkinnedMesh(g, material);
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    this.mesh = mesh;
    this.object.add(...this.bones, mesh);
    mesh.bind(new THREE.Skeleton(this.bones, m.joints.map((j) => j.away)), new THREE.Matrix4());
    this.index = Object.fromEntries(m.joints.map((j, i) => [j.name, i]));
    this.mirror = side === 'left' ? -1 : 1;
    this.world = m.joints.map(() => new THREE.Matrix4());
    // The wrist is moved into the middle of the hand's own space.
    const w = new THREE.Vector3().setFromMatrixPosition(m.joints[this.index.wrist].bind);
    this.centre = new THREE.Matrix4().makeTranslation(-w.x, -w.y, -w.z);
    this.pose(HANDS.loose);
  }

  pose(p) {
    const turn = new THREE.Matrix4();
    const step = new THREE.Matrix4();
    const bend = (parent, name, x, y = 0, z = 0) => {
      const [i, k] = [this.index[name], this.index[parent]];
      turn.makeRotationFromEuler(new THREE.Euler(-x * RAD, y * RAD * this.mirror, z * RAD * this.mirror, 'YXZ'));
      step.multiplyMatrices(this.joints[k].away, this.joints[i].bind);
      this.world[i].multiplyMatrices(this.world[k], step).multiply(turn);
    };
    this.world[this.index.wrist].multiplyMatrices(this.centre, this.joints[this.index.wrist].bind);
    FINGERS.forEach((f, i) => {
      const [a, b, c] = p[f];
      const out = (i - 1.2) * -p.spread;
      bend('wrist', `${f}-finger-metacarpal`, [0, 0, 3, 6][i] * clamp(a / 60));
      bend(`${f}-finger-metacarpal`, `${f}-finger-phalanx-proximal`, a, out);
      bend(`${f}-finger-phalanx-proximal`, `${f}-finger-phalanx-intermediate`, b);
      bend(`${f}-finger-phalanx-intermediate`, `${f}-finger-phalanx-distal`, c);
      bend(`${f}-finger-phalanx-distal`, `${f}-finger-tip`, 0);
    });
    const [near, away, mid, tip] = p.thumb;
    bend('wrist', 'thumb-metacarpal', near * 0.6, away, near * 0.5);
    bend('thumb-metacarpal', 'thumb-phalanx-proximal', mid);
    bend('thumb-phalanx-proximal', 'thumb-phalanx-distal', tip);
    bend('thumb-phalanx-distal', 'thumb-tip', 0);
    this.world.forEach((m, i) => this.bones[i].matrix.copy(m));
  }

  // The hand of the model ends two centimetres behind the wrist. Here its skin goes on into the sleeve and bends on its way there, so nobody sees where the
  // hand ends when the wrist is bent and the sleeve slides back. The colours are those of the hand right before, as in a mirror.
  // room: [x, y, wide, high], a free part of the hand's own picture that shows this skin too. Then it has no colours of its own.
  withArm({ room = null } = {}) {
    const { geometry: g, material } = this.mesh;
    const [p, uv, index, joint, share] = [g.attributes.position, g.attributes.uv, g.index, g.attributes.skinIndex, g.attributes.skinWeight];
    const middle = new THREE.Vector3().setFromMatrixPosition(this.centre).negate(); // the wrist, in the space of the model
    const bone = Object.assign(new THREE.Bone(), { name: 'arm', matrixAutoUpdate: false });
    this.bones.push(bone);
    this.arm = bone;
    this.object.add(bone);
    const goes = (y) => smooth(0.001, 0.045, y); // how much of the way to the arm a point behind the wrist has gone
    for (let i = 0; i < p.count; i += 1) {
      const much = goes(p.getY(i) - middle.y);
      if (!much) continue;
      const own = [0, 1, 2, 3].map((k) => [joint.getComponent(i, k), share.getComponent(i, k)]).sort((a, b) => b[1] - a[1]).slice(0, 3);
      const all = own.reduce((sum, [, v]) => sum + v, 0) || 1;
      [...own.map(([j, v]) => [j, (v / all) * (1 - much)]), [this.bones.length - 1, much]].forEach(([j, v], k) => { joint.setComponent(i, k, j); share.setComponent(i, k, v); });
    }
    // The outline of the hand at a height: for every direction how far it is from the middle there, and which point of its picture lies there.
    const AROUND = 56;
    const outline = (y) => {
      const lines = [];
      for (let i = 0; i < index.count; i += 3) {
        const corners = [0, 1, 2].map((k) => index.getX(i + k));
        const cut = [];
        for (const [a, b] of [[0, 1], [1, 2], [2, 0]].map((e) => e.map((k) => corners[k]))) {
          const [ya, yb] = [p.getY(a) - middle.y - y, p.getY(b) - middle.y - y];
          if (ya * yb > 0 || ya === yb) continue;
          const u = ya / (ya - yb);
          cut.push([[p.getX(a), p.getX(b)], [p.getZ(a), p.getZ(b)], [uv.getX(a), uv.getX(b)], [uv.getY(a), uv.getY(b)]].map(([v, w], k) => v + (w - v) * u - (k === 0 ? middle.x : k === 1 ? middle.z : 0)));
        }
        if (cut.length >= 2) lines.push(cut);
      }
      const ends = lines.flat();
      const at = [0, 1].map((k) => (Math.min(...ends.map((e) => e[k])) + Math.max(...ends.map((e) => e[k]))) / 2);
      const spots = Array.from({ length: AROUND }, (_, n) => {
        const [dx, dz] = [Math.cos((n / AROUND) * 2 * Math.PI), Math.sin((n / AROUND) * 2 * Math.PI)];
        let best = null;
        for (const [a, b] of lines) {
          const [ax, az, bx, bz] = [a[0] - at[0], a[1] - at[1], b[0] - at[0], b[1] - at[1]];
          const under = dx * (bz - az) - dz * (bx - ax);
          if (Math.abs(under) < 1e-12) continue;
          const [far, u] = [(ax * bz - az * bx) / under, (ax * dz - az * dx) / under];
          if (u >= -1e-6 && u <= 1 + 1e-6 && far > (best?.far ?? 0)) best = { far, uv: [a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u] };
        }
        return best;
      });
      return { at, spots: spots.map((s, n) => s ?? spots.find(Boolean, n)) };
    };
    // What the skin looks like at a point of its picture.
    const { image, flipY } = material.map;
    const paint = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }).getContext('2d', { willReadFrequently: true });
    paint.drawImage(image, 0, 0, 256, 256);
    const { data } = paint.getImageData(0, 0, 256, 256);
    const colourAt = ([u, v]) => { const i = (Math.min(255, Math.max(0, Math.floor((flipY ? 1 - v : v) * 256))) * 256 + Math.min(255, Math.max(0, Math.floor(u * 256)))) * 4; return new THREE.Color().setRGB(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, THREE.SRGBColorSpace); };
    const LAST = 0.006; // so far back the hand is still whole
    const end = outline(LAST);
    // What of the hand is behind that goes inwards, so its own end doesn't look out of the arm.
    for (let i = 0; i < p.count; i += 1) {
      const in_ = 0.2 * smooth(LAST, 0.018, p.getY(i) - middle.y);
      if (in_) [[0, 'X', middle.x], [1, 'Z', middle.z]].forEach(([k, axis, from]) => { const v = p[`get${axis}`](i) - from; p[`set${axis}`](i, from + v + (end.at[k] - v) * in_); });
    }
    const rings = [-0.006, -0.002, 0.002, 0.006, 0.01, 0.015, 0.021, 0.028, 0.036, 0.046, 0.058, 0.072, 0.09, 0.11];
    const [spots, colours, faces, joints, shares, places, mirror] = [[], [], [], [], [], [], []];
    const W = AROUND + (room ? 1 : 0); // with a picture the last point of a ring lies where the first one is, or the picture couldn't go all the way around
    const back = room && this.side === 'left'; // a left arm goes around the other way, so that it has the picture of the right one as in a mirror
    const outlines = rings.map((y) => outline(Math.max(-0.045, Math.min(LAST, 2 * LAST - y))));
    const colouring = outlines.map((o) => o.spots.map((s) => colourAt(s.uv)));
    rings.forEach((y, j) => {
      const u = smooth(LAST, 0.11, y);
      const inside = [0.95, 0.975, 0.993][j] ?? 1.003;
      for (let k = 0; k < W; k += 1) {
        const n = (back ? AROUND * 1.5 - k : k) % AROUND;
        const [c, s] = [Math.cos((n / AROUND) * 2 * Math.PI), Math.sin((n / AROUND) * 2 * Math.PI)];
        const arm = 1 / Math.hypot(c / 0.026, s / 0.032);
        const far = (end.spots[n].far * (1 - u) + arm * u) * inside;
        if (room) { places.push(room[0] + (k / AROUND) * room[2], room[1] + ((y - rings[0]) / (rings.at(-1) - rings[0])) * room[3]); mirror.push(...outlines[j].spots[n].uv); }
        spots.push(middle.x + end.at[0] * (1 - u) + c * far, middle.y + y, middle.z + end.at[1] * (1 - u) + s * far);
        // Softly, over the neighbours: a line or a hair of the hand doesn't go on along the arm.
        const near = [-2, -1, 0, 1, 2].flatMap((dn) => [-1, 0, 1].map((dj) => colouring[Math.min(rings.length - 1, Math.max(0, j + dj))][(n + dn + AROUND) % AROUND]));
        colours.push(...['r', 'g', 'b'].map((k) => near.reduce((sum, x) => sum + x[k], 0) / near.length));
        joints.push(this.index.wrist, this.bones.length - 1, 0, 0);
        shares.push(1 - goes(y), goes(y), 0, 0);
        const next = room ? k + 1 : (n + 1) % AROUND;
        if (j && next < W) { const [a, b, d, e] = [(j - 1) * W + k, (j - 1) * W + next, j * W + k, j * W + next]; faces.push(...(back ? [a, b, d, b, e, d] : [a, d, b, b, d, e])); }
      }
    });
    const skin = new THREE.BufferGeometry();
    for (const [name, list, size] of [['position', spots, 3], ['color', colours, 3], ['skinWeight', shares, 4]]) skin.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    skin.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4));
    skin.setIndex(faces);
    skin.computeVertexNormals();
    if (room) {
      const { normal } = skin.attributes;
      for (let j = 0; j < rings.length; j += 1) {
        const [a, b] = [j * W, j * W + AROUND];
        const v = new THREE.Vector3().fromBufferAttribute(normal, a).add(new THREE.Vector3().fromBufferAttribute(normal, b)).normalize();
        for (const i of [a, b]) normal.setXYZ(i, v.x, v.y, v.z);
      }
      skin.setAttribute('uv', new THREE.Float32BufferAttribute(places, 2));
      skin.setAttribute('mirror', new THREE.Float32BufferAttribute(mirror, 2)); // where the hand has the skin that it is like
    }
    const like = room ? material : Object.assign(material.clone(), { map: null, bumpMap: null, vertexColors: true });
    const mesh = Object.assign(new THREE.SkinnedMesh(skin, like), { frustumCulled: false, castShadow: true, receiveShadow: true });
    this.object.add(mesh);
    this.armSkin = mesh;
    const skeleton = new THREE.Skeleton(this.bones, [...this.joints.map((j) => j.away), this.centre.clone()]);
    for (const x of [this.mesh, mesh]) x.bind(skeleton, new THREE.Matrix4());
    this.along([0, 1, 0]);
    return like;
  }
  // Which way the arm goes from the wrist, in the hand's own space.
  along(way) { this.arm?.matrix.makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...way).normalize())); }

  // Where a point of the hand is, in the hand's own space: the middle of the fist, the tip of a finger.
  point(name) {
    return new THREE.Vector3().setFromMatrixPosition(this.world[this.index[name]]);
  }
}
