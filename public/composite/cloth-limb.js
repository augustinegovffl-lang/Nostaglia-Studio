// The cloth around an arm or a leg: a jacket sleeve, a leg of a pair of jeans. Its folds aren't drawn. They were worked out once, by letting a tube of cloth
// hang on a limb and bending that, and are kept for a few bends (you/sleeve.bin, you/leg.bin). In between one goes over into the next, so the folds behind a
// knee and in an elbow move when it does.
//
// Such a file: how many points around, how many rings, how long the upper and the lower part are and how many bends there are (five floats), the bends in
// degrees (floats), then for each bend its points in twentieths of a millimetre on the straight limb (x, y, z as whole numbers of two bytes), and for each
// bend how much of the light from all around reaches each point (one byte). The limb hangs down from the middle, and the knee or the elbow points to -z.
import * as THREE from 'three';
import { clamp, ease } from '../encounter/walk.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UNIT = 1 / 20000;

export async function loadCloth(url) {
  const file = await (await fetch(url)).arrayBuffer();
  const [sides, rings, upper, lower, n] = new Float32Array(file, 0, 5);
  const bends = [...new Float32Array(file, 20, n)];
  const many = sides * rings;
  const at = 20 + 4 * n;
  const each = (size, make) => Array.from({ length: n }, (_, k) => make(k * size));
  return {
    sides, rings, upper, lower, bends,
    points: each(many * 3, (from) => new Int16Array(file, at + from * 2, many * 3)),
    light: each(many, (from) => new Uint8Array(file, at + many * 3 * n * 2 + from, many)),
  };
}

// How much of each bend there is in one of `degrees`: one number for each but the first, which is what is left.
export function sharesOf(bends, degrees) {
  const k = bends.findIndex((b) => degrees < b);
  const [i, u] = k === 0 ? [0, 0] : k < 0 ? [bends.length - 2, 1] : [k - 1, (degrees - bends[k - 1]) / (bends[k] - bends[k - 1])];
  return bends.slice(1).map((_, j) => (j + 1 === i ? 1 - u : j === i ? u : 0));
}

// right: a right limb, a left one is the same in a mirror. joint: true when only the elbow says where the front of the cloth is, because an arm bends wherever
// its hand goes. deep: how dark it gets between the folds.
export function clothLimb(cloth, { right = true, joint: byJoint = false, material, deep = 1, weave = [4, 9] }) {
  const { sides: S, rings: R, upper, lower, bends } = cloth;
  const long = upper + lower;
  const w = S + 1; // the last point of a ring is the first one again, so that a picture closes around it
  const n = w * R;
  const flip = right ? 1 : -1;
  const index = [];
  for (let r = 0; r < R - 1; r += 1) for (let s = 0; s < S; s += 1) { const i = r * w + s; index.push(...(right ? [i, i + 1, i + w, i + 1, i + w + 1, i + w] : [i, i + w, i + 1, i + 1, i + w, i + w + 1])); }
  const shareAt = (r) => ease(((r / (R - 1)) * long - upper + 0.055) / 0.11); // how much of a ring goes with the lower part
  const shapes = bends.map((bend, k) => {
    const [from, light] = [cloth.points[k], cloth.light[k]];
    const [position, normal, color, bent] = [0, 1, 2, 3].map(() => new Float32Array(n * 3));
    // What the two bones make of a ring at this bend: y and z are turned and get a little shorter, x stays.
    const [cos, sin] = [Math.cos((bend * Math.PI) / 180), Math.sin((bend * Math.PI) / 180)];
    const turns = Array.from({ length: R }, (_, r) => { const low = shareAt(r); return [1 - low + low * cos, low * sin]; });
    for (let r = 0; r < R; r += 1) for (let s = 0; s <= S; s += 1) {
      const [i, q, [c, d]] = [(r * w + s) * 3, (r * S + (s % S)) * 3, turns[r]];
      const [x, y, z] = [from[q] * UNIT * flip, from[q + 1] * UNIT, from[q + 2] * UNIT];
      position.set([x, y, z], i);
      bent.set([x, c * (y + upper) + d * z - upper, c * z - d * (y + upper)], i);
    }
    const at = (r, s, c) => bent[(clamp(r, 0, R - 1) * w + ((s + S) % S)) * 3 + c];
    for (let r = 0; r < R; r += 1) for (let s = 0; s <= S; s += 1) {
      const i = (r * w + s) * 3;
      // Which way the cloth looks is taken from the bent limb and turned back, so the bones turn it to where it belongs. On the straight one the cloth over
      // a bent knee is pushed together, and would look into the leg.
      const [around, down] = [1, 0].map((side) => [0, 1, 2].map((c) => (side ? at(r, s + 1, c) - at(r, s - 1, c) : at(r + 1, s, c) - at(r - 1, s, c))));
      const out = V(...around).cross(V(...down)).multiplyScalar(flip).normalize();
      const [c, d] = turns[r];
      normal.set([out.x, (c * out.y - d * out.z) / (c * c + d * d), (d * out.y + c * out.z) / (c * c + d * d)], i);
      // What little light gets into a fold comes back from the cloth around it.
      color.fill(mixLight(light[r * S + (s % S)] / 255, deep), i, i + 3);
    }
    return { position, normal, color };
  });
  const g = new THREE.BufferGeometry();
  g.setIndex(index);
  for (const key of ['position', 'normal', 'color']) {
    g.setAttribute(key, new THREE.BufferAttribute(shapes[0][key], 3));
    g.morphAttributes[key] = shapes.slice(1).map((x) => new THREE.BufferAttribute(x[key].map((v, i) => v - shapes[0][key][i]), 3));
  }
  g.morphTargetsRelative = true;
  const [uv, uv1, skin, weight] = [new Float32Array(n * 2), new Float32Array(n * 2), new Uint16Array(n * 4), new Float32Array(n * 4)];
  for (let r = 0; r < R; r += 1) for (let s = 0; s <= S; s += 1) {
    const [i, u] = [r * w + s, r / (R - 1)];
    const low = shareAt(r);
    uv.set([(s / S) * weave[0], u * long * weave[1]], i * 2);
    uv1.set([s / S, u], i * 2);
    skin.set([0, 1, 0, 0], i * 4);
    weight.set([1 - low, low, 0, 0], i * 4);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(skin, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  const mesh = new THREE.SkinnedMesh(g, material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const bones = [new THREE.Bone(), new THREE.Bone()];
  for (const b of bones) b.matrixAutoUpdate = false;
  const group = new THREE.Group();
  group.add(...bones, mesh);
  mesh.bind(new THREE.Skeleton(bones, [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, upper, 0)]), new THREE.Matrix4());
  // front: the way the knee or the elbow points, so that the cloth doesn't twist. A limb that is a little longer or shorter takes its cloth along.
  const lay = (from, to, front, as) => {
    const y = from.clone().sub(to);
    const far = y.length();
    y.divideScalar(far);
    const z = front.clone().addScaledVector(y, -front.dot(y)).normalize().negate();
    return new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y.multiplyScalar(as ? far / as : 1), z).setPosition(from);
  };
  const at = {}; // where the limb is right now: top, joint and end
  return {
    object: group,
    mesh,
    at,
    set(top, joint, end, front) {
      Object.assign(at, { top, joint, end });
      const [a, b] = [joint.clone().sub(top), end.clone().sub(joint)];
      // A limb bends in one plane, and there the cloth has its front. A leg that is almost straight goes by its foot: when somebody sits, a foot that points
      // forward says nothing about the front of a thigh, which lies just the same way.
      const way = end.clone().sub(top);
      const out = a.clone().addScaledVector(way, -a.dot(way) / Math.max(1e-9, way.lengthSq()));
      if (!byJoint) front = front.clone().normalize().multiplyScalar(0.004).add(out);
      else if (out.lengthSq() > 1e-10) front = out;
      bones[0].matrix.copy(lay(top, joint, front, upper));
      bones[1].matrix.copy(lay(joint, end, front));
      for (const [i, v] of sharesOf(bends, (a.angleTo(b) * 180) / Math.PI).entries()) mesh.morphTargetInfluences[i] = v;
    },
  };
}
function mixLight(seen, deep) {
  const light = Math.max(0.14, seen); // even in the deepest fold it is never quite black
  return 1 - deep * (1 - light / (light + (1 - light) * 0.8));
}
