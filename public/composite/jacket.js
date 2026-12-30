// The viewer's jacket, as its wearer sees it when looking down at themselves: the front, which bulges a little above its hem, the flap over the zip in the
// middle, two pockets, and folds that run down to the hem.
//
// It stands on the ground between the feet, in metres, and its front looks along -z.
import * as THREE from 'three';
import { clamp, ease, mix } from '../encounter/walk.js';

const ROWS = 92;
const COLS = 168;
const HEM = 0.868; // how high its lower edge is
const NECK = 1.47;
const BAND = 0.046; // how high the hem is
export const FRONT = { wide: 0.44, low: 0.858, high: 0.62 }; // which piece of it the picture shows, in metres
const bump = (v, a, b) => ease((v - a) / (b - a));
const between = (v, a, b, soft) => bump(v, a - soft, a + soft) * (1 - bump(v, b - soft, b + soft));
const wave = (v) => Math.sin(v) * 0.65 + Math.sin(v * 2.31 + 1.7) * 0.35;

// How far a point lies out from a plain body, in metres, and how much light it keeps. x: from the middle to the right. a: around it. y: its height.
function lies(a, x, y, front) {
  const up = y - HEM;
  const blouse = bump(up, BAND - 0.004, BAND + 0.05) * (1 - bump(up, BAND + 0.06, BAND + 0.26));
  // Gathers above the hem, broad folds higher up, and the slack across the belly of somebody who bends forward.
  const gathers = wave(a * 19) * 0.0042 * bump(up, BAND, BAND + 0.02) * (1 - bump(up, BAND + 0.03, BAND + 0.15));
  const broad = wave(a * 5 + up * 6.5) * 0.0055 * bump(up, BAND + 0.02, BAND + 0.12);
  const across = Math.max(0, wave(up * 42 + Math.cos(a * 2) * 1.6)) ** 2 * 0.006 * between(up, 0.1, 0.27, 0.05) * front;
  let out = 0.013 * blouse + gathers + broad + across;
  let light = 1 - 0.35 * between(up, BAND - 0.003, BAND + 0.003, 0.002) - 0.12 * Math.max(0, -gathers / 0.0042);
  if (front > 0) {
    // the flap over the zip: it lies on top from its seam on the left to its open edge on the right of the middle
    const flap = between(x, -0.03, 0.014, 0.0012);
    out += 0.0034 * flap * front;
    // a pocket on each side, with a flap of its own (their seams are in the picture)
    for (const side of [1, -1]) {
      const px = x * side;
      const pocket = between(px, 0.052, 0.142, 0.0018) * between(up, 0.225, 0.335, 0.002);
      const lid = between(px, 0.049, 0.145, 0.0018) * between(up, 0.318, 0.366, 0.002);
      out += front * (0.0028 * pocket + 0.0036 * lid);
    }
  }
  light *= 1 - 0.22 * (between(up, 0.0055, 0.0068, 0.0006) + between(up, BAND - 0.0068, BAND - 0.0055, 0.0006)); // the seams of the hem
  return { out, light };
}

// material: with the picture of its front (you/jacket.webp). Gives the mesh.
export function jacket(material) {
  const [position, color, uv, index] = [[], [], [], []];
  // The rows lie close together where the hem and the seams are, and the lowest ones go in below the edge, so it is as thick as cloth is.
  const heights = [-0.4, 0];
  for (let r = 0; r <= ROWS; r += 1) heights.push(r < 26 ? (r / 26) * 0.062 : mix(0.062, NECK - HEM, ((r - 26) / (ROWS - 26)) ** 1.15));
  for (const [r, up] of heights.entries()) {
    const inside = r === 0;
    const y = HEM + (inside ? 0.004 : r === 1 ? 0 : up + 0.0015);
    const u = clamp((y - HEM) / (NECK - HEM));
    // At the hem it goes around the top of the trousers.
    const wide = mix(0.192, 0.198, ease(u * 1.6)) * (1 - 0.62 * ease((u - 0.86) / 0.14));
    const deep = (0.13 + 0.012 * (1 - ease(u * 5))) * (1 - 0.48 * ease((u - 0.8) / 0.2));
    for (let c = 0; c <= COLS; c += 1) {
      // More columns at the front, where the flap and the pockets are.
      const q = c / COLS;
      const a = Math.PI * (0.5 + 2 * q) + 0.42 * Math.sin(Math.PI * 2 * q);
      const x = Math.cos(a) * wide;
      const front = ease((-Math.sin(a) - 0.25) / 0.3);
      const { out, light } = lies(a, x, Math.max(y, HEM), front);
      const more = inside ? -0.006 : r === 1 ? -0.0012 : out;
      position.push(Math.cos(a) * (wide + more), y, Math.sin(a) * (deep + more) + 0.012);
      const l = inside ? 0.3 : light;
      color.push(l, l, l);
      // Its picture is one of the front, the back takes the same one.
      uv.push(0.5 + x / FRONT.wide, 1 - (y - FRONT.low) / FRONT.high);
    }
  }
  const rows = heights.length - 1;
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < COLS; c += 1) {
    const i = r * (COLS + 1) + c;
    index.push(i, i + COLS + 1, i + 1, i + 1, i + COLS + 1, i + COLS + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // Where it closes, both sides look the same way.
  const n = g.attributes.normal;
  for (let r = 0; r <= rows; r += 1) {
    const [i, j] = [r * (COLS + 1), r * (COLS + 1) + COLS];
    const m = new THREE.Vector3(n.getX(i) + n.getX(j), n.getY(i) + n.getY(j), n.getZ(i) + n.getZ(j)).normalize();
    n.setXYZ(i, m.x, m.y, m.z);
    n.setXYZ(j, m.x, m.y, m.z);
  }
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}
