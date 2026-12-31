// The viewer's body as they see it themselves: two arms in jacket sleeves, two hands, the front of the jacket, two legs and two shoes.
// It is a real body in the world. It has a place on the ground, it throws a shadow, and an arm that isn't in the picture is still there.
import * as THREE from 'three';
import { Hand, HANDS, mixPose } from './hand.js';
import { BODY as MEASURES, postureOf } from './posture.js';
import { clamp, drift, ease, mix } from './walk.js';

const RAD = Math.PI / 180;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------- Cloth ----------
const spot = (a, b) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const soft = (x, y, round = 0) => {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy].map((f) => f * f * (3 - 2 * f));
  const at = (a, b) => spot(round ? ((a % round) + round) % round : a, b);
  return mix(mix(at(ix, iy), at(ix + 1, iy), fx), mix(at(ix, iy + 1), at(ix + 1, iy + 1), fx), fy);
};
// Folds in a sleeve or a trouser leg: long soft ridges that run around it on a slant.
const fold = (around, along, seed) => {
  const a = (around / (Math.PI * 2)) * 4;
  const ridge = (n) => 1 - Math.abs(n * 2 - 1);
  const one = ridge(soft(a + along * 7 + seed * 5, along * 17 + seed, 0));
  const two = ridge(soft(a * 2 - along * 11 + seed * 9, along * 31 + seed * 3, 0));
  return one * 0.7 + two * 0.3 - 0.5;
};

const cloths = new Map();
// kind: 'canvas', 'denim', or a checked shirt: { check: [colour, colour, colour] }
export function cloth(kind) {
  const key = kind.check ? kind.check.join() : kind;
  if (cloths.has(key)) return cloths.get(key);
  if (kind.check) {
    const [base, dark, thin] = kind.check;
    const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
    const g = c.getContext('2d');
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 256);
    for (const [w, at, tint, alpha] of [[72, 28, dark, 0.55], [22, 150, dark, 0.4], [5, 130, thin, 0.55], [5, 196, thin, 0.55], [3, 64, thin, 0.4]]) {
      g.globalAlpha = alpha;
      g.fillStyle = tint;
      g.fillRect(at, 0, w, 256);
      g.fillRect(0, at, 256, w);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.9, vertexColors: true, side: THREE.DoubleSide });
    cloths.set(key, m);
    return m;
  }
  const size = 512;
  const [paint, high] = [0, 1].map(() => Object.assign(document.createElement('canvas'), { width: size, height: size }));
  const [g, h] = [paint, high].map((c) => c.getContext('2d'));
  const [a, b] = [g.createImageData(size, size), h.createImageData(size, size)];
  for (let y = 0; y < size; y += 1)
    for (let x = 0; x < size; x += 1) {
      const wash = soft(x / 64, y / 64, 8) * 0.6 + soft(x / 16, y / 16, 32) * 0.4 - 0.5;
      const twill = kind === 'denim' ? ((x + y * 2) % 8 < 4 ? 1 : -1) : (Math.floor(x / 3) + Math.floor(y / 3)) % 2 ? 1 : -1;
      const grain = spot(x, y) - 0.5;
      const light = 232 + wash * (kind === 'denim' ? 60 : 34) + twill * (kind === 'denim' ? 9 : 5) + grain * 22;
      const i = (y * size + x) * 4;
      a.data.set([light, light, light, 255], i);
      const up = 128 + twill * 44 + grain * 60 + wash * 40;
      b.data.set([up, up, up, 255], i);
    }
  g.putImageData(a, 0, 0);
  h.putImageData(b, 0, 0);
  const map = new THREE.CanvasTexture(paint);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(high);
  for (const t of [map, bumpMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
  const m = new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: kind === 'denim' ? 0.7 : 0.5, roughness: 0.92, vertexColors: true });
  cloths.set(key, m);
  return m;
}

// ---------- An arm or a leg in its cloth ----------
// It hangs down from the middle: the upper piece as long as `upper`, then the lower one. Two bones move it, and the cloth around the
// elbow or knee follows both. radius(u): how thick it is, from 0 at the top to 1 at the end.
export function limb({ upper, lower, radius, folds, tint, kind = 'canvas', rings = 90, sides = 40, seed = 1, seam, weave }) {
  const long = upper + lower;
  const [pos, uv, col, skin, weight, index] = [[], [], [], [], [], []];
  const base = new THREE.Color(tint);
  for (let r = 0; r <= rings; r += 1) {
    const u = r / rings;
    const y = -u * long;
    const [rx, rz] = radius(u);
    const low = ease((u * long - upper + 0.055) / 0.11);
    for (let s = 0; s <= sides; s += 1) {
      const a = ((s % sides) / sides) * Math.PI * 2;
      const f = folds(u, a) * fold(a, u * long * 3, seed);
      const k = 1 + f / rx;
      pos.push(Math.cos(a) * rx * k, y, Math.sin(a) * rz * k);
      uv.push((s / sides) * (weave ? weave[0] : Math.max(2, Math.round(rx * 60))), u * long * (weave ? weave[1] : 9));
      const dark = clamp(0.96 + (f / 0.004) * 0.1, 0.72, 1.12) * (1 - 0.3 * ease((u - 0.985) / 0.015));
      const line = seam ? seam(u, a) : 1;
      col.push(base.r * dark * line, base.g * dark * line, base.b * dark * line);
      skin.push(0, 1, 0, 0);
      weight.push(1 - low, low, 0, 0);
    }
  }
  const w = sides + 1;
  for (let r = 0; r < rings; r += 1)
    for (let s = 0; s < sides; s += 1) {
      const i = r * w + s;
      index.push(i, i + 1, i + w, i + 1, i + w + 1, i + w);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skin, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  // The seam where a ring closes gets one common normal, or it shows as a line.
  const n = g.attributes.normal;
  for (let r = 0; r <= rings; r += 1) {
    const [i, k] = [r * w, r * w + sides];
    const m = V(n.getX(i) + n.getX(k), n.getY(i) + n.getY(k), n.getZ(i) + n.getZ(k)).normalize();
    n.setXYZ(i, m.x, m.y, m.z);
    n.setXYZ(k, m.x, m.y, m.z);
  }
  const mesh = new THREE.SkinnedMesh(g, cloth(kind));
  mesh.material.side = THREE.DoubleSide;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const bones = [new THREE.Bone(), new THREE.Bone()];
  for (const b of bones) b.matrixAutoUpdate = false;
  const group = new THREE.Group();
  group.add(...bones, mesh);
  mesh.bind(new THREE.Skeleton(bones, [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, upper, 0)]), new THREE.Matrix4());
  // front: a direction that the front of the limb looks in, so that it doesn't twist.
  const lay = (from, to, front) => {
    const y = from.clone().sub(to).normalize();
    const z = front.clone().addScaledVector(y, -front.dot(y)).normalize().negate();
    const x = V().crossVectors(y, z);
    return new THREE.Matrix4().makeBasis(x, y, z).setPosition(from);
  };
  return {
    object: group,
    set(top, joint, end, front) {
      bones[0].matrix.copy(lay(top, joint, front));
      bones[1].matrix.copy(lay(joint, end, front));
    },
  };
}

// Where the elbow or the knee is, when both ends are known. pole: the side it points to.
export function between(from, to, a, b, pole) {
  const way = to.clone().sub(from);
  const far = clamp(way.length(), 0.02, a + b - 0.002);
  way.normalize();
  const along = (a * a - b * b + far * far) / (2 * far);
  const out = Math.sqrt(Math.max(0, a * a - along * along));
  const side = pole.clone().addScaledVector(way, -pole.dot(way)).normalize();
  return { joint: from.clone().addScaledVector(way, along).addScaledVector(side, out), end: from.clone().addScaledVector(way, far) };
}

// ---------- A shoe ----------
// Canvas shoe with a rubber sole and a rubber toe. The middle is under the ankle, on the ground; the toe points along -z.
export const HEEL = 0.075; // from the ankle back
export const TOE = 0.205; // from the ankle to the front
export const BALL = 0.115; // where the foot bends
function shoe(right, { canvas = '#2c3444', rubber = '#e6dccb', lace = '#efe8da' } = {}) {
  const long = HEEL + TOE;
  const side = right ? 1 : -1;
  const half = (s) => {
    // half the width of the sole from the heel (0) to the toe (1)
    const end = Math.sqrt(Math.max(0, 1 - ((s - 0.5) / 0.5) ** 6));
    return (0.034 + 0.016 * ease((s - 0.3) / 0.38) - 0.006 * ease((s - 0.75) / 0.25)) * end;
  };
  const bend = (s) => side * -0.006 * Math.sin(Math.PI * s); // a shoe is a little curved, so there is a left and a right one
  const parts = [];
  const skinOf = (z) => clamp((-z - BALL + 0.018) / 0.036);
  const build = (rows, cols, at, tintAt) => {
    const [pos, col, skin, weight, index] = [[], [], [], [], []];
    for (let r = 0; r <= rows; r += 1)
      for (let c = 0; c <= cols; c += 1) {
        const [x, y, z] = at(r / rows, c / cols);
        pos.push(x, y, z);
        const t = tintAt(r / rows, c / cols);
        col.push(t.r, t.g, t.b);
        const w = ease(skinOf(z));
        skin.push(0, 1, 0, 0);
        weight.push(1 - w, w, 0, 0);
      }
    for (let r = 0; r < rows; r += 1)
      for (let c = 0; c < cols; c += 1) {
        const i = r * (cols + 1) + c;
        index.push(i, i + cols + 1, i + 1, i + 1, i + cols + 1, i + cols + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skin, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
    g.setIndex(index);
    g.computeVertexNormals();
    parts.push(g);
  };
  const [cv, rb, lc] = [canvas, rubber, lace].map((c) => new THREE.Color(c));
  const dirt = new THREE.Color('#8a5a3c');
  const SOLE = 0.026;
  const outline = (a, grow = 0) => {
    // once around the sole
    const s = 0.5 - 0.5 * Math.cos(a);
    const x = (a <= Math.PI ? 1 : -1) * half(s) + bend(s) + (a <= Math.PI ? 1 : -1) * grow * Math.min(1, half(s) / 0.02);
    return [x, HEEL - s * long - (s > 0.97 ? grow : 0) + (s < 0.03 ? grow : 0)];
  };
  // the sole: its wall, then its top
  build(5, 72, (r, c) => {
    const [x, z] = outline(c * Math.PI * 2, 0.0035 - 0.002 * Math.abs(r - 0.5));
    const rise = 0.012 * ease((-z - BALL) / (TOE - BALL)) ** 1.4; // the toe looks up a little
    return [x, r * SOLE + rise, z];
  }, (r) => rb.clone().lerp(dirt, 0.5 - 0.42 * r).multiplyScalar(r > 0.38 && r < 0.62 ? 0.62 : 1));
  // the upper part
  const tall = (s) => mix(mix(0.082, 0.098, ease((s - 0.05) / 0.2)), 0.034, ease((s - 0.34) / 0.52)) * Math.sqrt(Math.max(0, 1 - Math.max(0, (s - 0.8) / 0.2) ** 3));
  const rub = (s, q) => s > 0.82 || q < 0.1;
  build(64, 40, (r, c) => {
    const s = clamp(r, 0.004, 0.996);
    const a = Math.PI * c;
    const w = half(s) * 0.98;
    const squash = 0.62; // a foot is flatter at the sides than a tube
    const x = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** squash * w * (1 - 0.42 * Math.sin(a) ** 2 * (1 - s)) + bend(s);
    const rise = 0.012 * ease((s * long - HEEL - BALL) / (TOE - BALL)) ** 1.4;
    return [x, SOLE - 0.002 + rise + Math.sin(a) ** 0.72 * tall(s), HEEL - s * long];
  }, (s, c) => {
    const q = Math.sin(Math.PI * c);
    const t = rub(s, q) ? rb.clone().lerp(dirt, 0.22) : cv.clone();
    if (!rub(s, q)) {
      if (Math.abs(s - 0.82) < 0.012) t.multiplyScalar(0.6);
      if (s > 0.38 && s < 0.8 && q > 0.93) t.lerp(lc, 0.12); // the tongue
      t.lerp(dirt, 0.18 * (1 - q) + 0.05);
    }
    return t.multiplyScalar(0.9 + 0.16 * spot(Math.round(s * 64), Math.round(c * 40)));
  });
  const merged = (list, material) => list.map((g) => {
    const m = new THREE.SkinnedMesh(g, material);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    return m;
  });
  const material = new THREE.MeshStandardMaterial({ name: 'shoe', vertexColors: true, roughness: 0.78, side: THREE.DoubleSide });
  const meshes = merged(parts, material);
  // laces: six bars over the tongue
  const laces = new THREE.MeshStandardMaterial({ name: 'laces', color: lace, roughness: 0.9 });
  for (let i = 0; i < 6; i += 1) {
    const s = 0.46 + i * 0.062;
    const w = 0.021 + 0.004 * Math.sin(i * 2.1);
    const y = SOLE + tall(s) * 0.985 + 0.002;
    const z = HEEL - s * long;
    const curve = new THREE.CatmullRomCurve3([
      V(-w + bend(s), y - 0.008, z + 0.004 * (i % 2 ? 1 : -1)), V(-w * 0.5 + bend(s), y + 0.0015, z), V(w * 0.5 + bend(s), y + 0.0015, z),
      V(w + bend(s), y - 0.008, z - 0.004 * (i % 2 ? 1 : -1)),
    ]);
    const g = new THREE.TubeGeometry(curve, 10, 0.0032, 6);
    const n = g.attributes.position.count;
    const t = ease(skinOf(z));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n }, () => [0, 1, 0, 0]).flat(), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [1 - t, t, 0, 0]).flat(), 4));
    meshes.push(...merged([g], laces));
  }
  const bones = [new THREE.Bone(), new THREE.Bone()];
  for (const b of bones) b.matrixAutoUpdate = false;
  const group = new THREE.Group();
  group.add(...bones, ...meshes);
  const skeleton = new THREE.Skeleton(bones, [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, 0, BALL)]);
  for (const m of meshes) m.bind(skeleton, new THREE.Matrix4());
  return { object: group, set: footing(bones) };
}
// How a shoe stands on the ground, rolls over its heel and its ball, and bends there. bones: of the shoe and of its toe.
export function footing(bones) {
  // foot: from walk.js. ground(x, z): how high the land is. Gives the place of the ankle.
  return (foot, ground) => {
    const turn = new THREE.Matrix4().makeRotationY(-foot.turn);
    const front = V(0, 0, -1).applyMatrix4(turn);
    const here = V(foot.x, 0, foot.z);
    const pitch = foot.pitch;
    const tip = new THREE.Matrix4();
    const low = ground(foot.x, foot.z) + foot.up;
    const lean = Math.atan2(ground(foot.x + front.x * 0.1, foot.z + front.z * 0.1) - ground(foot.x - front.x * 0.1, foot.z - front.z * 0.1), 0.2);
    let toe = 0;
    if (foot.down && pitch > 0) {
      // The heel is up and the ball stays on the ground.
      tip.makeTranslation(0, 0, -BALL).multiply(new THREE.Matrix4().makeRotationX(-pitch)).multiply(new THREE.Matrix4().makeTranslation(0, 0, BALL));
      toe = pitch;
    } else if (pitch < 0) tip.makeTranslation(0, 0, HEEL * 0.8).multiply(new THREE.Matrix4().makeRotationX(-pitch)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -HEEL * 0.8));
    else {
      tip.makeTranslation(0, 0.09, 0).multiply(new THREE.Matrix4().makeRotationX(-pitch)).multiply(new THREE.Matrix4().makeTranslation(0, -0.09, 0));
      toe = pitch * 0.35;
    }
    const world = new THREE.Matrix4().makeTranslation(here.x, low, here.z).multiply(turn);
    if (foot.down) world.multiply(new THREE.Matrix4().makeRotationX(lean));
    world.multiply(tip);
    bones[0].matrix.copy(world);
    bones[1].matrix.copy(world).multiply(new THREE.Matrix4().makeTranslation(0, 0, -BALL)).multiply(new THREE.Matrix4().makeRotationX(toe));
    return { ankle: V(0, 0.092, 0).applyMatrix4(world), front: V(0, 0.15, -1).transformDirection(world) };
  };
}

// ---------- The whole body ----------
const UPPER = 0.292;
const FORE = 0.262;
const THIGH = 0.452;
const SHIN = 0.446;
export const BODY = { ...MEASURES, arm: UPPER + FORE };
const FIST = [-0.034, -0.083, -0.002]; // the middle of what a closed right hand holds, from its wrist, in the hand's own space

export class Viewer {
  // plain: without the drawn seams, for cloth out of a picture, which has its own.
  // own: arms, legs, shoes and the front of the jacket that somebody else made, each as they are here.
  constructor(scene, { sleeve = '#4d4f38', jeans = '#46587a', shoes, tone, tall = BODY.tall, brisk = 0.5, plain = false, own = {} } = {}) {
    this.size = tall / BODY.tall;
    this.brisk = brisk;
    this.object = new THREE.Group();
    scene.add(this.object);
    this.hands = { right: new Hand('right', { tone }), left: new Hand('left', { tone }) };
    const around = (u, at, wide) => Math.exp(-(((u - at) / wide) ** 2));
    const arm = (seed) =>
      limb({
        upper: UPPER,
        lower: FORE - 0.004,
        seed,
        tint: sleeve,
        radius: (u) => {
          const r = mix(0.074, 0.0425, ease(u * 1.02) * 0.65 + u * 0.35) + 0.006 * around(u, 0.56, 0.09);
          const cuff = u > 0.945 ? 0.0028 : u > 0.93 ? -0.001 : 0;
          return [(r + cuff) * 1.04, (r + cuff) * 0.96];
        },
        folds: (u) => (u > 0.94 ? 0.0008 : 0.0035 + 0.007 * around(u, 0.53, 0.12) + 0.006 * around(u, 0.86, 0.09)),
        seam: plain ? null : (u, a) => (Math.abs(u - 0.944) < 0.004 || Math.abs(u - 0.992) < 0.003 ? 0.62 : Math.abs(a - 4.2) < 0.05 ? 0.8 : 1),
      });
    this.arms = own.arms ?? { right: arm(3), left: arm(8) };
    const leg = (seed) =>
      limb({
        upper: THIGH,
        lower: SHIN - 0.052,
        kind: 'denim',
        seed,
        tint: jeans,
        rings: 110,
        radius: (u) => {
          const r = mix(0.089, 0.0615, ease(u * 1.7)) + 0.012 * ease((u - 0.7) / 0.3);
          return [r * 0.96, r * 1.05];
        },
        folds: (u) => (u > 0.985 ? 0.001 : 0.003 + 0.007 * around(u, 0.53, 0.07) + 0.0095 * around(u, 0.93, 0.07) + 0.005 * around(u, 0.05, 0.08)),
        // worn lighter over the thigh and the knee, a darker seam down the side
        seam: plain ? null : (u, a) => (1 + 0.42 * Math.max(0, Math.sin(a + Math.PI)) * (around(u, 0.3, 0.17) * 0.8 + around(u, 0.54, 0.07))) * (Math.abs(((a + 0.05) % Math.PI) - 0.05) < 0.045 ? 0.7 : 1),
      });
    this.legs = own.legs ?? { right: leg(5), left: leg(11) };
    this.shoes = own.shoes ?? { right: shoe(true, shoes), left: shoe(false, shoes) };
    this.trunk = own.trunk ?? this.jacket(sleeve);
    for (const side of ['right', 'left']) this.object.add(this.arms[side].object, this.hands[side].object, this.legs[side].object, this.shoes[side].object);
    this.object.add(this.trunk);
    this.eye = V();
    this.wrists = { right: V(), left: V() };
  }

  // The front of the jacket, for looking down at oneself.
  jacket(tint) {
    const [rows, cols] = [30, 44];
    const [pos, col, uv, index] = [[], [], [], []];
    const base = new THREE.Color(tint);
    for (let r = 0; r <= rows; r += 1) {
      const u = r / rows; // 0 at the hem, 1 at the neck
      const y = mix(0.86, 1.47, u);
      const wide = mix(0.178, 0.196, ease(u * 1.6)) * (1 - 0.62 * ease((u - 0.86) / 0.14));
      const deep = mix(0.118, 0.13, ease(u * 1.5)) * (1 - 0.48 * ease((u - 0.8) / 0.2));
      for (let c = 0; c <= cols; c += 1) {
        const a = (c / cols) * Math.PI * 2;
        const f = 0.005 * fold(a, u * 1.4, 21);
        const front = Math.abs(((a - Math.PI * 1.5 + Math.PI) % (Math.PI * 2)) - Math.PI);
        pos.push(Math.cos(a) * (wide + f), y, Math.sin(a) * (deep + f) + 0.012);
        uv.push((c / cols) * 9, u * 6);
        const line = front < 0.05 ? 0.35 : front < 0.13 ? 0.82 : 1;
        col.push(base.r * line, base.g * line, base.b * line);
      }
    }
    for (let r = 0; r < rows; r += 1)
      for (let c = 0; c < cols; c += 1) {
        const i = r * (cols + 1) + c;
        index.push(i, i + cols + 1, i + 1, i + 1, i + cols + 1, i + cols + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, cloth('canvas'));
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    return m;
  }

  // Where the body stands in a moment, which way it looks, and how it holds itself.
  standing({ walk, look, ground, crouch = 0, lean = 0 }) {
    const [cos, sin] = [Math.cos(walk.turn), Math.sin(walk.turn)];
    const [side, front] = [V(cos, 0, sin), V(sin, 0, -cos)];
    // The hips follow the ground slowly, not every stone.
    const land = (ground(walk.x, walk.z) * 2 + ground(walk.x + front.x * 0.4, walk.z + front.z * 0.4) + ground(walk.x - front.x * 0.4, walk.z - front.z * 0.4)) / 4;
    const posture = postureOf({ walk, look, crouch, lean, land, size: this.size });
    return { side, front, posture, trunk: new THREE.Matrix4().makeBasis(side, V(0, 1, 0), front.clone().negate()).setPosition(...posture.middle) };
  }

  // A leg, from the hip over the knee to the ankle.
  leg(name, { walk, ground, side, front, trunk }) {
    const [s, out] = [this.size, name === 'right' ? 1 : -1];
    const foot = this.shoes[name].set(name === 'right' ? walk.right : walk.left, ground);
    const top = V(out * 0.088 * s, (BODY.hip - 0.02) * s, 0.01).applyMatrix4(trunk);
    const { joint, end } = between(top, foot.ankle, THIGH * s, SHIN * s, front.clone().addScaledVector(side, out * 0.12));
    return { top, joint, end, foot };
  }

  // Where both legs are in a moment, without drawing it. The shoes are moved for it, so it is asked before set(), which puts them where they belong.
  legsIn(state) { const it = { ...state, ...this.standing(state) }; return { right: this.leg('right', it), left: this.leg('left', it) }; }

  // Where a hand holds what it holds, in the world.
  fist(name) {
    const out = name === 'right' ? 1 : -1;
    return V(FIST[0] * out, FIST[1], FIST[2]).applyMatrix4(this.hands[name].object.matrix);
  }

  // walk: from planWalk().at(t). look: { yaw, pitch }. hands: what each hand does besides swinging, { right: { pose, at, turn, much } }.
  // fist: true when `at` is not the wrist but the middle of the closed hand. holds: how far a hand is closed around something that hangs
  // from it, and heavy: how much that pulls, { right: 0 to 1 }. shows: how much a hanging arm is held to the front, as when somebody looks at what they carry.
  // aside: how far a hanging hand has to be from the middle of the body, in metres, so that what it holds hangs beside the leg and not in it.
  // crouch: 0 stands, 1 squats. ground(x, z): the height of the land.
  set({ t, walk, look, ground, hands = {}, holds = {}, heavy = {}, shows = {}, aside = {}, crouch = 0, lean = 0 }) {
    const s = this.size;
    const { side, front, trunk, posture } = this.standing({ walk, look, ground, crouch, lean });
    const { bow, eye, yaw, pitch, roll } = posture;
    const body = trunk
      .clone()
      .multiply(new THREE.Matrix4().makeTranslation(0, BODY.hip * s, 0))
      .multiply(new THREE.Matrix4().makeRotationX(-bow))
      .multiply(new THREE.Matrix4().makeRotationY(-walk.twist))
      .multiply(new THREE.Matrix4().makeRotationZ(-walk.roll * 1.6 - (walk.tilt || 0)))
      .multiply(new THREE.Matrix4().makeTranslation(0, -BODY.hip * s, 0));
    this.trunk.matrix.copy(body).scale(V(s, s, s));
    this.eye = V(...eye);
    this.gaze = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, -yaw, roll, 'YXZ'));

    for (const name of ['right', 'left']) {
      const out = name === 'right' ? 1 : -1;
      const job = hands[name] || {};
      const swing = name === 'right' ? walk.armRight : walk.armLeft;
      const lag = name === 'right' ? walk.armRight : walk.armLeft;
      const pull = clamp(heavy[name] ?? 0); // something heavy makes the arm long, takes most of its swing, and pulls the shoulder down
      const brisk = this.brisk * clamp(walk.speed / 1.1) * (1 - pull);
      // The arm in its walk: the shoulder swings it, the elbow bends as it comes forward.
      const forth = shows[name] ?? 0;
      const up = (3 + brisk * 6 + 20 * forth + swing * (25 - 17 * pull) + walk.still * (2 + 1.5 * drift(t * 0.6, out * 7))) * RAD;
      const bend = (20 + brisk * 34 + 21 * Math.max(-0.7, swing + 0.25) + walk.still * 3 * drift(t * 0.5, out * 4)) * RAD * (1 - 0.72 * pull);
      const hangs = (7 + 2 * brisk - 2 * swing + 5 * pull + 5 * forth) * RAD;
      // For something wide the whole arm goes further out, from the shoulder on.
      const wider = Math.asin(clamp(((aside[name] ?? 0) / s - 0.148 - UPPER * Math.sin(hangs)) / (UPPER + FORE - FIST[1]), 0, 0.5));
      const apart = hangs + wider;
      const from = V(out * 0.183 * s, (BODY.shoulder - 0.022 * pull) * s, 0.006).applyMatrix4(body);
      const turned = (v) => v.transformDirection(body);
      const upper = turned(V(out * Math.sin(apart), -Math.cos(up) * Math.cos(apart), -Math.sin(up)));
      const inward = out * (0.03 - 0.3 * Math.sin(bend) + Math.sin(wider));
      const fore = turned(V(inward, -Math.cos(up + bend), -Math.sin(up + bend)));
      let joint = from.clone().addScaledVector(upper, UPPER * s);
      let end = joint.clone().addScaledVector(fore, FORE * s);
      let along = end.clone().sub(joint).normalize();
      // Hanging, the back of the hand looks outwards. As the forearm comes up, it turns up.
      const rolled = (18 + 34 * clamp(bend / (80 * RAD)) + swing * 6) * RAD;
      const outward = turned(V(out, 0, 0));
      const above = V().crossVectors(along, outward).multiplyScalar(-out).normalize();
      let back = outward.clone().multiplyScalar(Math.cos(rolled)).addScaledVector(above, Math.sin(rolled));
      let wrist = (-4 + 7 * Math.sin((walk.steps - 0.25) * Math.PI + (out > 0 ? Math.PI : 0)) * clamp(walk.speed)) * RAD;
      const much = clamp(job.much ?? (job.at ? 1 : 0));
      if (much) {
        const way = job.along ? V(...job.along).normalize() : null;
        const backs = job.back ? V(...job.back) : null;
        const bent = joint.clone().sub(from).lerp(turned(V(out * 0.75, -0.65, 0.35)), much);
        // How the arm gets there with the hand turned like that.
        const solve = () => {
          const goal = V(...job.at);
          if (job.fist) {
            // The wrist is as far behind what is held as a closed hand is long.
            const y = way.clone().negate();
            const x = backs.clone().addScaledVector(y, -backs.dot(y)).normalize().multiplyScalar(out);
            const z = V().crossVectors(x, y);
            for (const [axis, k] of [[x, FIST[0] * out], [y, FIST[1]], [z, FIST[2]]]) goal.addScaledVector(axis, -k * s * 1.04);
          }
          return between(from, end.clone().lerp(goal, much), UPPER * s, FORE * s, bent);
        };
        let solved = solve();
        // A wrist only bends so far (job.easy, in degrees). Then the hand turns around what it holds, towards the arm.
        for (let i = 0; job.easy && way && i < 5; i += 1) {
          const arm = solved.end.clone().sub(solved.joint).normalize();
          const more = way.angleTo(arm) - job.easy * RAD;
          if (more < 0.005) break;
          const axis = V().crossVectors(way, arm).normalize();
          way.applyAxisAngle(axis, more);
          backs?.applyAxisAngle(axis, more);
          solved = solve();
        }
        joint = solved.joint;
        end = solved.end;
        along = end.clone().sub(joint).normalize();
        if (way) along.lerp(way, much).normalize();
        if (backs) back = back.lerp(backs, much);
        wrist *= 1 - much;
      }
      this.arms[name].set(from, joint, end, back.clone());
      back.addScaledVector(along, -back.dot(along)).normalize();
      // The hand: its own -y along the forearm, its own ±x where the back of the hand looks.
      const y = along.clone().negate();
      const x = back.clone().multiplyScalar(out);
      const z = V().crossVectors(x, y);
      const hand = new THREE.Matrix4().makeBasis(x, y, z).setPosition(end);
      hand.multiply(new THREE.Matrix4().makeRotationZ(out * wrist));
      if (job.turn) hand.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...job.turn.map((v) => v * RAD * much))));
      this.hands[name].object.matrix.copy(hand).scale(V(s, s, s).multiplyScalar(1.04));
      this.hands[name].along(joint.clone().sub(end).transformDirection(hand.clone().invert()).toArray());
      const free = mixPose(HANDS.loose, HANDS.walking, clamp(walk.speed / 0.9));
      const alive = 1.6 * drift(t * 0.9, out * 11) + 3 * lag * clamp(walk.speed);
      for (const f of ['index', 'middle', 'ring', 'pinky']) free[f] = free[f].map((v, i) => v + alive * (i ? 1 : 0.6));
      const held = holds[name] ? mixPose(free, HANDS.grip, clamp(holds[name])) : free;
      const pose = job.pose ? mixPose(held, HANDS[job.pose] || job.pose, clamp(job.close ?? much)) : held;
      this.hands[name].pose(pose);
      this.wrists[name] = end;

      const { top, joint: knee, end: ankle, foot } = this.leg(name, { walk, ground, side, front, trunk });
      const toes = front.clone().multiplyScalar(0.6).addScaledVector(foot.front, 0.4);
      this.legs[name].set(top, knee, ankle, toes);
    }
    return { eye: this.eye, gaze: this.gaze };
  }
}
