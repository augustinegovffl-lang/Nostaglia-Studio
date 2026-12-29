// The one town where every episode happens. The map never changes, so the bakery is always across from the bank.
// North is -z. Main Street runs north to south (x = 0), Maple Street runs west to east (z = 0).
// One unit is about half a metre: a kid is 3.1 tall, a door 4.7, a floor of a house 6.
import * as THREE from 'three';
import { softBeam } from './light.js';
import { PARKED, ROAD, TOWER, WALK, ground } from './places.js';
import {
  Batch,
  add,
  ball,
  block,
  clamp,
  dice,
  group,
  hash,
  mix,
  paint,
  pick,
  place,
  ring,
  sign,
  surface,
  tube,
  wedge,
  wordPicture,
} from './kit.js';

const EDGE = ROAD / 2 + WALK;
export { ROAD, WALK, ground };

const WALLS = ['#d9694f', '#e8b23e', '#4f9fb5', '#8d78c9', '#e9dcc3', '#5f9e6e', '#c9596b', '#f0a35e', '#7fb7d9', '#b7c46a'];
const ROOFS = ['#5b3f48', '#3f4a63', '#7a3b34', '#445a4d', '#4a4552'];
const GREENS = ['#4f9a3d', '#5fae45', '#3f8a3a', '#74b84c', '#58a24a'];

// ---------- Small things that make a street feel lived in ----------
export const bits = {
  tree(b, x, z, s = 1, seed = 1, greens = GREENS) {
    const r = dice(seed * 17 + 3);
    const lean = (r() - 0.5) * 0.12;
    b.at(place(x, 0, z, 0, r() * 6.3, lean, s), () => {
      b.box('wood', '#8a5b3a', [0.95, 4.6, 0.95], [0, 2.2, 0], { bevel: 0.12 });
      b.box('wood', '#7d5133', [1.5, 0.5, 1.5], [0, 0.2, 0], { bevel: 0.1 });
      b.box('wood', '#8a5b3a', [0.4, 2.2, 0.4], [0.9, 4.2, 0.1], { roll: -0.75 });
      b.box('wood', '#8a5b3a', [0.4, 2, 0.4], [-0.8, 4.5, -0.2], { roll: 0.7 });
      const n = 9;
      for (let i = 0; i < n; i += 1) {
        const a = i * 2.4 + r();
        const up = i / n;
        const out = (1 - up * 0.8) * 1.75;
        const size = mix(3.4, 2, up) * (0.85 + 0.3 * r());
        b.box('leaf', pick(greens, r()), [size, size * 0.82, size], [Math.cos(a) * out, 5.4 + up * 3.7, Math.sin(a) * out], {
          turn: r() * 3,
          tilt: (r() - 0.5) * 0.4,
          roll: (r() - 0.5) * 0.4,
          bevel: 0.34,
        });
      }
    });
  },
  pine(b, x, z, s = 1, seed = 1) {
    const r = dice(seed * 13 + 9);
    b.at(place(x, 0, z, 0, r() * 6, 0, s), () => {
      b.box('wood', '#6e4a32', [0.8, 2.4, 0.8], [0, 1.2, 0]);
      for (let i = 0; i < 5; i += 1)
        b.box('leaf', pick(['#2f7a4a', '#3a8a50', '#2a6e46'], r()), [4.6 - i * 0.85, 1.5, 4.6 - i * 0.85], [0, 2.8 + i * 1.45, 0], {
          turn: i * 0.5 + r(),
          bevel: 0.3,
        });
    });
  },
  bush(b, x, z, s = 1, seed = 1, flowers = null) {
    const r = dice(seed * 7 + 5);
    for (let i = 0; i < 4; i += 1) {
      const size = s * (1.1 + 0.6 * r());
      b.box('leaf', pick(GREENS, r()), [size, size * 0.85, size], [x + (r() - 0.5) * 1.5 * s, size * 0.38, z + (r() - 0.5) * 1.2 * s], {
        turn: r() * 3,
        bevel: 0.2 * s,
      });
    }
    if (flowers)
      for (let i = 0; i < 7; i += 1)
        b.box('plain', flowers, [0.2, 0.2, 0.2], [x + (r() - 0.5) * 2.1 * s, s * (0.8 + 0.45 * r()), z + (0.2 + r() * 0.65) * s], {
          turn: r() * 3,
        });
  },
  hedge(b, x, z, length, turn = 0, h = 1.7) {
    const n = Math.max(1, Math.round(length / 1.7));
    b.at(place(x, 0, z, 0, turn), () => {
      for (let i = 0; i < n; i += 1)
        b.box('leaf', GREENS[i % 3], [length / n + 0.12, h + (i % 2) * 0.14, 1.2], [(i + 0.5 - n / 2) * (length / n), h / 2, 0], {
          bevel: 0.2,
        });
    });
  },
  fence(b, x, z, length, turn = 0, tint = '#f4f1ea', h = 1.9) {
    b.at(place(x, 0, z, 0, turn), () => {
      const n = Math.round(length / 0.62);
      for (let i = 0; i <= n; i += 1) {
        const px = (i / n - 0.5) * length;
        b.box('wood', tint, [0.36, h, 0.14], [px, h / 2, 0], { bevel: 0.03 });
        b.box('wood', tint, [0.26, 0.26, 0.14], [px, h, 0], { roll: Math.PI / 4, bevel: 0.02 });
      }
      for (const y of [0.5, 1.35]) b.box('wood', tint, [length, 0.2, 0.1], [0, y, -0.12], { bevel: 0.02 });
    });
  },
  planks(b, x, z, length, turn = 0, tint = '#a9764c', h = 4.6) {
    b.at(place(x, 0, z, 0, turn), () => {
      b.box('wood', tint, [length, h, 0.22], [0, h / 2, 0], { bevel: 0.04 });
      b.box('wood', tint, [length, 0.24, 0.42], [0, h, 0], { bevel: 0.04 });
      for (let i = 0; i <= length / 5; i += 1) b.box('wood', '#8f6240', [0.42, h + 0.3, 0.42], [-length / 2 + i * 5, h / 2, -0.2]);
    });
  },
  bench(b, x, z, turn = 0, tint = '#a5683c') {
    b.at(place(x, 0, z, 0, turn), () => {
      for (let i = 0; i < 3; i += 1) {
        b.box('wood', tint, [4.4, 0.16, 0.36], [0, 1.25, -0.42 + i * 0.44]);
        b.box('wood', tint, [4.4, 0.36, 0.14], [0, 1.75 + i * 0.46, -0.78 - i * 0.07], { tilt: -0.14 });
      }
      for (const s of [-1, 1]) {
        b.box('metal', '#3b414d', [0.2, 1.25, 1.2], [s * 1.8, 0.62, 0]);
        b.box('metal', '#3b414d', [0.2, 1.7, 0.18], [s * 1.8, 1.95, -0.9], { tilt: -0.14 });
        b.box('metal', '#3b414d', [0.24, 0.14, 1.2], [s * 1.8, 1.95, -0.1]);
      }
    });
  },
  bin(b, x, z, tint = '#3f7d62', turn = 0) {
    b.at(place(x, 0, z, 0, turn), () => {
      b.box('gloss', tint, [1.3, 2, 1.3], [0, 1.12, 0], { bevel: 0.14 });
      b.box('gloss', tint, [1.44, 0.24, 1.44], [0, 2.2, 0], { bevel: 0.08 });
      b.box('plain', '#2b2f38', [0.9, 0.2, 0.1], [0, 1.95, 0.72]);
      for (const s of [-1, 1]) b.box('plain', '#23262e', [0.24, 0.42, 0.42], [s * 0.5, 0.2, -0.6]);
    });
  },
  hydrant(b, x, z) {
    b.at(place(x, 0, z), () => {
      const red = '#d23b32';
      b.box('gloss', red, [0.62, 1.2, 0.62], [0, 0.75, 0], { bevel: 0.14 });
      b.box('gloss', red, [0.9, 0.18, 0.9], [0, 0.12, 0]);
      b.box('gloss', red, [0.8, 0.16, 0.8], [0, 1.4, 0]);
      b.box('gloss', red, [0.44, 0.36, 0.44], [0, 1.62, 0], { bevel: 0.12 });
      b.box('metal', '#d9d5c8', [1.16, 0.32, 0.32], [0, 0.95, 0]);
      b.box('metal', '#d9d5c8', [0.34, 0.34, 0.9], [0, 0.95, 0.1]);
    });
  },
  mailbox(b, x, z, turn = 0, tint = '#3a6fc4') {
    b.at(place(x, 0, z, 0, turn), () => {
      b.box('wood', '#8a6244', [0.26, 2.1, 0.26], [0, 1.05, 0]);
      b.box('gloss', tint, [0.8, 0.72, 1.3], [0, 2.35, 0], { bevel: 0.16 });
      b.box('plain', '#e5483b', [0.08, 0.6, 0.12], [0.45, 2.75, -0.2]);
      b.box('plain', '#e5483b', [0.08, 0.24, 0.36], [0.45, 2.95, -0.08]);
    });
  },
  cone(b, x, z, turn = 0) {
    b.at(place(x, 0, z, 0, turn), () => {
      b.box('plain', '#2a2c33', [1.1, 0.12, 1.1], [0, 0.06, 0]);
      b.box('plain', '#ff7a2b', [0.78, 0.5, 0.78], [0, 0.36, 0]);
      b.box('plain', '#fff', [0.6, 0.4, 0.6], [0, 0.8, 0]);
      b.box('plain', '#ff7a2b', [0.42, 0.5, 0.42], [0, 1.24, 0]);
    });
  },
  flowers(b, x, z, w = 2, seed = 1) {
    const r = dice(seed + 90);
    for (let i = 0; i < w * 5; i += 1) {
      const [px, pz, h] = [x + (r() - 0.5) * w, z + (r() - 0.5) * 0.9, 0.4 + 0.4 * r()];
      b.box('leaf', '#4f9a3d', [0.09, h, 0.09], [px, h / 2, pz], { bevel: 0 });
      b.box('plain', pick(['#ff6f91', '#ffd34d', '#ffffff', '#b58cff', '#ff8a4c'], r()), [0.3, 0.2, 0.3], [px, h, pz], {
        turn: r() * 3,
        bevel: 0.04,
      });
    }
  },
  // Glows only after dark. The lamp posts are part of the town, the light itself is added by lamps().
  lamp(b, x, z, turn = 0) {
    b.at(place(x, 0, z, 0, turn), () => {
      b.box('metal', '#39404d', [0.7, 0.5, 0.7], [0, 0.25, 0]);
      b.box('metal', '#39404d', [0.28, 9.6, 0.28], [0, 4.8, 0]);
      b.box('metal', '#39404d', [0.2, 0.2, 2.6], [0, 9.5, 1.2]);
      b.box('metal', '#39404d', [0.8, 0.26, 1.5], [0, 9.45, 2.3]);
    });
  },
  roadSign(parent, b, x, z, turn, text, { back = '#ffffff', ink = '#20232b', w = 2.4, h = 2.4, tall = 5.2, border = '#d8392f' } = {}) {
    b.at(place(x, 0, z, 0, turn), () => {
      b.box('metal', '#8b929e', [0.18, tall, 0.18], [0, tall / 2, 0]);
      b.box('plain', border, [w + 0.24, h + 0.24, 0.12], [0, tall - h / 2 + 0.3, 0.12], { bevel: 0.05 });
    });
    const g = group(parent, x, 0, z);
    g.rotation.y = turn;
    sign(g, text, [w, h], [0, tall - h / 2 + 0.3, 0.2], { back, ink, border: null, pad: 0.13 });
  },
};

// ---------- Cars, vans and buses. wheels: give a list to get them as separate, turning parts ----------
export function wheel(b, x, y, z, r = 0.82, w = 0.62) {
  const g = tube(r, r, w, 22);
  b.geo('plain', '#1d1f26', g, [x, y, z], { roll: Math.PI / 2 });
  b.geo('metal', '#cfd4dc', tube(r * 0.56, r * 0.56, w + 0.06, 16), [x, y, z], { roll: Math.PI / 2 });
  b.box('metal', '#8d94a1', [w + 0.1, r * 0.9, 0.16], [x, y, z], { bevel: 0.02 });
  b.box('metal', '#8d94a1', [w + 0.1, 0.16, r * 0.9], [x, y, z], { bevel: 0.02 });
}
export const cars = {
  // Front is +z. Returns where the wheels go.
  hatch(b, tint) {
    b.box('gloss', tint, [4.1, 1.25, 8.6], [0, 1.45, 0], { bevel: 0.3 });
    b.box('gloss', tint, [3.9, 0.5, 8.2], [0, 2.15, 0], { bevel: 0.22 });
    b.box('glass', '#2b3a4d', [3.55, 1.45, 4.7], [0, 3, -0.7], { bevel: 0.34 });
    b.box('gloss', tint, [3.5, 0.3, 3.9], [0, 3.78, -0.75], { bevel: 0.12 });
    for (const s of [-1, 1]) {
      for (const z of [-2.85, -0.75, 1.35]) b.box('gloss', tint, [0.2, 1.5, 0.3], [s * 1.68, 3, z], { tilt: z > 1 ? -0.35 : 0 });
      b.box('gloss', tint, [0.55, 0.36, 0.3], [s * 2.2, 2.75, 1.5]);
      b.box('metal', '#c9ced6', [0.08, 0.14, 0.6], [s * 2.08, 2, -0.9]);
      b.box('plain', '#fff6d8', [0.9, 0.44, 0.16], [s * 1.38, 1.72, 4.28], { bevel: 0.06 });
      b.box('plain', '#c8261f', [0.8, 0.4, 0.14], [s * 1.42, 1.8, -4.28], { bevel: 0.05 });
      b.box('plain', '#20242c', [0.08, 0.08, 6.4], [s * 2.06, 1.0, 0]);
    }
    b.box('plain', '#23262e', [2, 0.44, 0.12], [0, 1.6, 4.3]);
    b.box('metal', '#c9ced6', [4.2, 0.36, 0.42], [0, 0.92, 4.2], { bevel: 0.12 });
    b.box('metal', '#c9ced6', [4.2, 0.36, 0.42], [0, 0.92, -4.2], { bevel: 0.12 });
    b.box('plain', '#f4f4ee', [1.3, 0.36, 0.06], [0, 0.98, 4.43]);
    b.box('plain', '#f4f4ee', [1.3, 0.36, 0.06], [0, 1.3, -4.36]);
    return {
      wheels: [
        [-1.95, 0.82, 2.65],
        [1.95, 0.82, 2.65],
        [-1.95, 0.82, -2.65],
        [1.95, 0.82, -2.65],
      ],
      r: 0.82,
      lights: [
        [-1.38, 1.72, 4.4],
        [1.38, 1.72, 4.4],
      ],
      seat: [0.92, 1.42, -0.7],
    };
  },
  sport(b, tint = '#e23b2f') {
    b.box('gloss', tint, [4.3, 0.9, 9], [0, 1.1, 0], { bevel: 0.3 });
    b.box('gloss', tint, [4.1, 0.5, 4], [0, 1.6, 2.2], { tilt: 0.08, bevel: 0.2 });
    b.box('glass', '#202a38', [3.3, 1, 3.5], [0, 2.1, -0.7], { bevel: 0.32 });
    b.box('gloss', tint, [3.1, 0.24, 2.2], [0, 2.62, -0.9], { bevel: 0.1 });
    b.box('gloss', tint, [4.2, 0.18, 1], [0, 2.7, -4.1]);
    for (const s of [-1, 1]) {
      b.box('gloss', tint, [0.16, 0.9, 0.5], [s * 1.6, 2.2, -4.1]);
      b.box('plain', '#fff6d8', [1, 0.24, 0.2], [s * 1.35, 1.45, 4.42]);
      b.box('plain', '#c8261f', [1.1, 0.24, 0.14], [s * 1.3, 1.5, -4.5]);
      b.box('metal', '#e9c45a', [0.1, 0.18, 6.2], [s * 2.16, 0.9, 0]);
    }
    return {
      wheels: [
        [-2, 0.8, 2.8],
        [2, 0.8, 2.8],
        [-2, 0.8, -2.8],
        [2, 0.8, -2.8],
      ],
      r: 0.8,
      lights: [
        [-1.35, 1.45, 4.5],
        [1.35, 1.45, 4.5],
      ],
    };
  },
  // No roof, so everybody sees who is driving. The seat for the driver is at [0.92, 1.42, -0.7].
  open(b, tint = '#e23b2f') {
    b.box('gloss', tint, [4.1, 0.6, 8.6], [0, 1.1, 0], { bevel: 0.22 });
    b.box('gloss', tint, [4.1, 1.1, 3.1], [0, 1.85, 2.75], { bevel: 0.32 });
    b.box('gloss', tint, [4.1, 1.1, 2.2], [0, 1.85, -3.2], { bevel: 0.32 });
    for (const s of [-1, 1]) {
      b.box('gloss', tint, [0.4, 1.1, 4], [s * 1.85, 1.85, -0.6], { bevel: 0.16 });
      b.box('metal', '#c9ced6', [0.08, 0.14, 0.6], [s * 2.08, 2.05, -0.9]);
      b.box('plain', '#fff6d8', [0.9, 0.44, 0.16], [s * 1.38, 1.82, 4.3], { bevel: 0.06 });
      b.box('plain', '#c8261f', [0.8, 0.4, 0.14], [s * 1.42, 1.9, -4.3], { bevel: 0.05 });
      b.box('leather', '#f2e6cf', [1.36, 0.5, 1.3], [s * 0.92, 1.2, -0.7], { bevel: 0.14 });
      b.box('leather', '#f2e6cf', [1.36, 1.5, 0.4], [s * 0.92, 1.95, -1.5], { bevel: 0.14, tilt: -0.12 });
    }
    b.box('plain', '#2a2d36', [3.4, 0.3, 0.5], [0, 2.3, 1.35], { bevel: 0.1 });
    b.box('glass', '#bcd8e8', [3.3, 0.8, 0.06], [0, 2.78, 1.3], { tilt: -0.42, bevel: 0.02 });
    b.box('metal', '#c9ced6', [3.5, 0.1, 0.1], [0, 3.14, 1.14]);
    b.geo('leather', '#23262e', ring(0.42, 0.06, 22), [0.92, 2.42, 0.28], { tilt: -0.5 });
    b.box('metal', '#8d94a1', [0.08, 0.08, 1], [0.92, 2.3, 0.74], { tilt: 0.3 });
    b.box('plain', '#23262e', [2, 0.44, 0.12], [0, 1.7, 4.32]);
    for (const e of [-1, 1]) b.box('metal', '#c9ced6', [4.2, 0.36, 0.42], [0, 0.95, e * 4.2], { bevel: 0.12 });
    b.box('plain', '#f4f4ee', [1.3, 0.36, 0.06], [0, 1.0, 4.43]);
    return {
      wheels: [
        [-1.95, 0.82, 2.65],
        [1.95, 0.82, 2.65],
        [-1.95, 0.82, -2.65],
        [1.95, 0.82, -2.65],
      ],
      r: 0.82,
      lights: [
        [-1.38, 1.82, 4.42],
        [1.38, 1.82, 4.42],
      ],
      seat: [0.92, 1.42, -0.7],
    };
  },
  tractor(b, tint = '#4f9a3d') {
    b.box('gloss', tint, [1.7, 1.5, 3.4], [0, 2.1, 1.7], { bevel: 0.2 });
    b.box('plain', '#23262e', [1.3, 1, 0.12], [0, 2.1, 3.42]);
    for (let i = 0; i < 4; i += 1) b.box('metal', '#c9ced6', [1.2, 0.07, 0.06], [0, 1.78 + i * 0.22, 3.5]);
    b.box('gloss', '#f2b01e', [1.74, 0.16, 3.2], [0, 1.5, 1.7]);
    b.box('metal', '#3b414d', [1.1, 0.7, 5], [0, 1.3, 0.2]);
    b.geo('metal', '#3b414d', tube(0.12, 0.12, 1.9, 12), [0.5, 3.6, 2.4]);
    b.geo('metal', '#3b414d', tube(0.17, 0.17, 0.3, 12), [0.5, 4.5, 2.4]);
    b.geo('leather', '#23262e', ring(0.44, 0.06, 22), [0, 3.4, -0.22], { tilt: -0.7 });
    b.box('metal', '#8d94a1', [0.09, 0.09, 1.2], [0, 3.02, 0.16], { tilt: 0.85 });
    b.box('leather', '#23262e', [1.3, 0.24, 1.1], [0, 2.3, -1.25], { bevel: 0.1 });
    b.box('leather', '#23262e', [1.3, 0.9, 0.2], [0, 2.8, -1.78], { bevel: 0.08 });
    for (const s of [-1, 1]) {
      b.box('gloss', tint, [0.86, 0.2, 2.9], [s * 1.75, 3.24, -1.3], { bevel: 0.08 });
      b.box('gloss', tint, [0.86, 1.2, 0.2], [s * 1.75, 2.7, 0.1], { tilt: -0.3, bevel: 0.08 });
      b.box('metal', '#3b414d', [0.3, 0.3, 0.3], [s * 0.98, 2.6, 3.3]);
      b.geo('plain', '#fff6d8', ball(0.24, 14), [s * 0.98, 2.62, 3.44]);
    }
    return {
      wheels: [
        [-1.8, 1.55, -1.3, 1.55],
        [1.8, 1.55, -1.3, 1.55],
        [-1.3, 0.86, 2.6, 0.86],
        [1.3, 0.86, 2.6, 0.86],
      ],
      r: 1.55,
      lights: [
        [-0.98, 2.62, 3.62],
        [0.98, 2.62, 3.62],
      ],
      seat: [0, 2.42, -1.2],
    };
  },
  police(b) {
    const at = cars.hatch(b, '#f4f5f7');
    for (const s of [-1, 1]) {
      b.box('gloss', '#27324a', [0.12, 1.3, 3.6], [s * 2.05, 1.55, -0.6]);
    }
    b.box('gloss', '#27324a', [3.94, 0.1, 2.6], [0, 2.42, 2.9]);
    b.box('metal', '#3b414d', [2.7, 0.16, 0.7], [0, 4, -0.7]);
    b.box('plain', '#e8362b', [1.2, 0.44, 0.6], [-0.7, 4.26, -0.7], { bevel: 0.12 });
    b.box('plain', '#2c6bff', [1.2, 0.44, 0.6], [0.7, 4.26, -0.7], { bevel: 0.12 });
    return at;
  },
  bus(b, tint = '#f2b01e') {
    b.box('gloss', tint, [5.6, 5, 17.6], [0, 3.55, 0], { bevel: 0.42 });
    b.box('gloss', '#f7f3e6', [5.3, 0.6, 16.8], [0, 6.2, 0], { bevel: 0.24 });
    b.box('plain', '#2a2d36', [5.72, 0.22, 17.4], [0, 2.35, 0]);
    b.box('plain', '#2a2d36', [5.72, 0.14, 17.4], [0, 2.95, 0]);
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i += 1) {
        if (s > 0 && i === 5) continue;
        b.box('plain', '#2a2d36', [0.1, 1.9, 2.3], [s * 2.8, 4.65, -6.8 + i * 2.55], { bevel: 0.03 });
        b.box('glass', '#38506a', [0.14, 1.6, 2], [s * 2.8, 4.65, -6.8 + i * 2.55], { bevel: 0.03 });
      }
    b.box('plain', '#2a2d36', [0.12, 4.2, 2.2], [2.8, 3.5, 6.1]);
    for (const z of [5.6, 6.6]) b.box('glass', '#38506a', [0.18, 3.7, 0.86], [2.8, 3.55, z], { bevel: 0.03 });
    b.box('plain', '#2a2d36', [4.9, 2.5, 0.12], [0, 4.5, 8.78]);
    b.box('glass', '#38506a', [4.6, 2.2, 0.16], [0, 4.5, 8.8], { bevel: 0.04 });
    b.box('plain', '#2a2d36', [4.4, 1.7, 0.12], [0, 4.7, -8.78]);
    b.box('glass', '#38506a', [4.1, 1.4, 0.16], [0, 4.7, -8.8], { bevel: 0.04 });
    for (const s of [-1, 1]) {
      b.box('plain', '#fff6d8', [0.9, 0.7, 0.18], [s * 2, 1.9, 8.8], { bevel: 0.1 });
      b.box('plain', '#c8261f', [0.8, 0.7, 0.18], [s * 2.1, 2, -8.8], { bevel: 0.1 });
      b.box('plain', '#2a2d36', [0.2, 0.9, 0.5], [s * 3.15, 4.9, 8.6]);
      b.box('plain', '#2a2d36', [0.7, 0.12, 0.12], [s * 2.95, 5.3, 8.5]);
    }
    b.box('metal', '#b9bfc9', [5.7, 0.6, 0.6], [0, 1.05, 8.7], { bevel: 0.16 });
    b.box('metal', '#b9bfc9', [5.7, 0.6, 0.6], [0, 1.05, -8.7], { bevel: 0.16 });
    b.box('plain', '#23262e', [3.2, 0.7, 0.14], [0, 1.95, 8.82]);
    return {
      roof: [0, 6.5, -7.6],
      wheels: [
        [-2.45, 1.05, 5.1],
        [2.45, 1.05, 5.1],
        [-2.45, 1.05, -5.1],
        [2.45, 1.05, -5.1],
      ],
      r: 1.05,
      lights: [
        [-2, 1.9, 8.95],
        [2, 1.9, 8.95],
      ],
      panes: [-1, 1].flatMap((s) =>
        [0, 1, 2, 3, 4, 5].filter((i) => s < 0 || i < 5).map((i) => [s * 2.885, 4.65, -6.8 + i * 2.55, 1.96, 1.56]),
      ),
    };
  },
};
// A bus with its lights on shows who is in it: flat little people behind warm windows, some with a hand on the glass.
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });
function passengers(parent, panes) {
  const b = new Batch();
  const side = (n, x) => (x < 0 ? -1 : 1) * n * 0.012;
  for (const [n, [x, y, z, w, h]] of panes.entries()) {
    const put = (tint, wide, tall, py, pz, layer) =>
      b.box('glow', tint, [0.012, tall, wide], [x + side(layer, x), y + py, z + pz], { bevel: 0 });
    put('#ffd694', w, h, 0, 0, 0);
    if (hash(n * 3.3 + 1) > 0.88) continue;
    const pz = (hash(n + 5) - 0.5) * 0.66;
    const low = -0.14 * hash(n + 4);
    const skin = pick(['#c98a5e', '#8a5636', '#e0ab80', '#6f432b'], hash(n + 9));
    const eyes = (hash(n + 6) - 0.5) * 0.16;
    put(pick(['#3f6fb4', '#a8433b', '#3c8a5a', '#7a4f9c', '#c98a2e'], hash(n + 3)), 1.14, 0.5 + low, -0.53 + low / 2, pz, 1);
    put(skin, 0.66, 0.6, low, pz, 2);
    put(pick(['#2a1c18', '#5b3a22', '#8f5a2a', '#20202a'], hash(n + 7)), 0.72, 0.2, 0.32 + low, pz, 3);
    for (const e of [-1, 1]) put('#1b161c', 0.075, 0.15, 0.03 + low, pz + e * 0.14 + eyes, 4);
    put('#1b161c', 0.18, 0.045, -0.17 + low, pz + eyes, 4);
    if (hash(n + 2) < 0.5) put(skin, 0.24, 0.26, -0.2, clamp(pz + 0.62, -0.8, 0.8), 4);
  }
  b.build(parent, { cast: false, receive: false, make: () => GLOW });
}
// A car that can drive: roll(distance) turns its wheels.
export function drivable(parent, kind, tint) {
  const root = group(parent);
  const body = group(root);
  const b = new Batch();
  const at = cars[kind](b, tint);
  b.build(body);
  body.children.forEach((m) => {
    m.matrixAutoUpdate = true;
  });
  const wheels = at.wheels.map(([x, y, z, r = at.r]) => {
    const g = group(root, x, y, z);
    const w = new Batch();
    wheel(w, 0, 0, 0, r, 0.66);
    w.build(g);
    g.userData.r = r;
    return g;
  });
  const beams = group(body);
  for (const p of at.lights) add(beams, ball(0.3, 10), paint('#fff1c2', 'glow', { power: 4 }), p, { cast: false });
  if (at.panes) passengers(beams, at.panes);
  beams.visible = false;
  return {
    root,
    body,
    wheels,
    beams,
    r: at.r,
    seat: at.seat || [0.92, 1.1, -0.7],
    roof: at.roof || [0, 3.6, -1],
    roll(d) {
      wheels.forEach((w) => {
        w.rotation.x = d / w.userData.r;
      });
    },
  };
}

// ---------- Houses ----------
function windowOn(b, nights, r, [w, h], [x, y, z], { trim = '#f6f2e9', shutters = null, box = false, curtain = null, turn = 0 } = {}) {
  b.at(place(x, y, z, 0, turn), () => {
    b.box('plain', trim, [w + 0.5, h + 0.5, 0.22], [0, 0, 0.06], { bevel: 0.05 });
    b.box('glass', '#8fb9d8', [w, h, 0.2], [0, 0, 0.12], { bevel: 0.02 });
    if (curtain) for (const s of [-1, 1]) b.box('fabric', curtain, [w * 0.24, h, 0.04], [s * w * 0.37, 0, 0.23], { bevel: 0 });
    b.box('plain', trim, [0.13, h, 0.12], [0, 0, 0.24], { bevel: 0 });
    b.box('plain', trim, [w, 0.13, 0.12], [0, h * 0.08, 0.24], { bevel: 0 });
    b.box('plain', trim, [w + 0.9, 0.22, 0.5], [0, -h / 2 - 0.3, 0.2]);
    if (shutters) for (const s of [-1, 1]) b.box('siding', shutters, [w * 0.42, h + 0.3, 0.14], [s * (w * 0.72 + 0.12), 0, 0.12]);
    if (box) {
      b.box('wood', '#8a5b3a', [w + 0.4, 0.5, 0.6], [0, -h / 2 - 0.66, 0.42]);
      for (let i = 0; i < 6; i += 1) {
        b.box('leaf', '#4f9a3d', [0.36, 0.36, 0.36], [(i - 2.5) * (w / 6.4), -h / 2 - 0.34, 0.44], { turn: i });
        b.box('plain', pick(['#ff6f91', '#ffd34d', '#ffffff'], r()), [0.2, 0.18, 0.2], [(i - 2.5) * (w / 6.4), -h / 2 - 0.12, 0.5], {
          turn: i * 2,
        });
      }
    }
  });
  if (nights && r() < 0.62)
    nights.at(place(x, y, z, 0, turn), () => {
      nights.box('glow', pick(['#ffcf87', '#ffdba0', '#ffc070', '#ffe7bd'], r()), [w * 0.98, h * 0.98, 0.02], [0, 0, 0.225], { bevel: 0 });
    });
}
export function house(
  b,
  nights,
  {
    x,
    z,
    turn = 0,
    w = 15,
    d = 12,
    floors = 2,
    wall = '#d9694f',
    skin = 'siding',
    roof = '#5b3f48',
    trim = '#f6f2e9',
    door = '#2f6f8f',
    seed = 1,
    porch = true,
    chimney = true,
    garage = false,
    number = '',
  },
) {
  const r = dice(seed * 31 + 7);
  const F = 6;
  const H = floors * F + 0.8;
  const shutters = r() < 0.5 ? pick(['#2f5f7f', '#7a3b34', '#3f6b4d', '#4a4552'], r()) : null;
  const curtain = pick(['#f7e7c6', '#ffffff', '#f2b8b0', '#cfe0f2'], r());
  b.at(place(x, 0, z, 0, turn), () =>
    nights.at(place(x, 0, z, 0, turn), () => {
      b.box('concrete', '#b9b3a8', [w + 0.5, 0.9, d + 0.5], [0, 0.4, 0]);
      b.box(skin, wall, [w, H, d], [0, H / 2 + 0.6, 0], { bevel: 0.05 });
      for (const s of [-1, 1])
        for (const e of [-1, 1])
          b.box('plain', trim, [0.5, H, 0.5], [s * (w / 2 - 0.12), H / 2 + 0.6, e * (d / 2 - 0.12)], { bevel: 0.05 }); // corner boards
      if (floors > 1) b.box('plain', trim, [w + 0.24, 0.34, d + 0.24], [0, F + 0.7, 0], { bevel: 0.05 });
      // Pitched roof, ridge left to right, with overhanging edges.
      const pitch = 0.62 + 0.14 * r();
      const half = d / 2 + 1.1;
      const rise = half * Math.tan(pitch);
      const slope = half / Math.cos(pitch);
      const top = H + 0.6;
      b.geo(skin, wall, wedge(d, (d / 2) * Math.tan(pitch), w - 0.1), [0, top - 0.02, 0], { turn: Math.PI / 2 });
      for (const s of [-1, 1]) {
        b.box('shingle', roof, [w + 2, 0.42, slope + 0.2], [0, top + rise / 2 - 0.62, s * half * 0.5], { tilt: s * pitch, bevel: 0.06 });
        b.box('plain', trim, [w + 2.1, 0.46, 0.2], [0, top - 0.68, s * (half + 0.02)], { bevel: 0.04 });
        b.box('metal', '#e8e6df', [w + 2.1, 0.24, 0.32], [0, top - 0.42, s * (half + 0.2)], { bevel: 0.06 });
        for (const e of [-1, 1])
          b.box('plain', trim, [0.22, 0.5, slope + 0.3], [e * (w / 2 + 1.02), top + rise / 2 - 0.66, s * half * 0.5], {
            tilt: s * pitch,
            bevel: 0.04,
          });
      }
      b.box('shingle', roof, [w + 2.1, 0.34, 0.8], [0, top + rise - 0.42, 0]);
      if (chimney) {
        const cx = w * (0.2 + 0.12 * r()) * (r() < 0.5 ? -1 : 1);
        b.box('brick', '#a5503c', [1.7, rise + 2.4, 1.7], [cx, top + rise / 2 + 0.4, -d * 0.18]);
        b.box('concrete', '#c9c3b8', [2.1, 0.36, 2.1], [cx, top + rise + 1.7, -d * 0.18]);
        b.box('plain', '#3a3436', [0.7, 0.5, 0.7], [cx, top + rise + 2.05, -d * 0.18]);
      }
      if (r() < 0.45) {
        b.geo('plain', '#dfe2e6', ball(0.9, 14), [-w * 0.32, top + rise * 0.55, half * 0.55], {
          size: [1, 1, 0.28],
          turn: 0.5,
          tilt: -0.5,
        });
        b.box('metal', '#8b929e', [0.1, 1, 0.1], [-w * 0.32, top + rise * 0.55 - 0.7, half * 0.5]);
      } // dish
      // Attic window, then rows of windows with the door in the lower row.
      for (const s of [-1, 1])
        windowOn(b, nights, r, [1.6, 1.9], [s * (w / 2 + 0.02), top + rise * 0.3, 0], { trim, turn: (s * Math.PI) / 2 });
      const spots = w > 13 ? [-0.32, 0, 0.32] : [-0.27, 0.27];
      const doorAt = garage ? -0.3 : spots.length === 3 ? 0 : -0.27;
      for (let f = 0; f < floors; f += 1)
        for (const s of spots) {
          const isDoor = f === 0 && s === doorAt;
          if (isDoor || (garage && f === 0 && s >= 0)) continue;
          windowOn(b, nights, r, [2.3, 2.7], [s * w, f * F + 3.9, d / 2 + 0.02], { trim, shutters, box: f === 1 && r() < 0.5, curtain });
        }
      for (let f = 0; f < floors; f += 1)
        for (const side of [-1, 1])
          for (const s of [-0.24, 0.24])
            windowOn(b, nights, r, [2.1, 2.5], [side * (w / 2 + 0.02), f * F + 3.9, s * d], { trim, curtain, turn: (side * Math.PI) / 2 });
      const dx = doorAt * w;
      const dz = d / 2;
      b.box('plain', trim, [3.3, 5.3, 0.3], [dx, 3.35, dz + 0.08]);
      b.box('wood', door, [2.6, 4.8, 0.3], [dx, 3.1, dz + 0.16], { bevel: 0.05 });
      for (const y of [2, 4.1])
        for (const s of [-1, 1]) b.box('plain', door, [0.84, y > 3 ? 1.5 : 1.7, 0.1], [dx + s * 0.58, y, dz + 0.34], { bevel: 0.04 });
      b.geo('metal', '#f0c25a', ball(0.16, 12), [dx + 0.98, 2.9, dz + 0.42]);
      b.box('metal', '#33383f', [0.36, 0.7, 0.36], [dx + 2.05, 4.7, dz + 0.3]);
      nights.box('glow', '#ffd28a', [0.26, 0.44, 0.26], [dx + 2.05, 4.68, dz + 0.36]);
      if (porch) {
        b.box('boards', '#b98a62', [6.6, 0.3, 3.4], [dx, 0.78, dz + 1.7]);
        for (let i = 0; i < 2; i += 1) b.box('concrete', '#c9c3b8', [3.4, 0.4 - i * 0.02, 0.9], [dx, 0.52 - i * 0.3, dz + 3.7 + i * 0.7]);
        for (const s of [-1, 1]) {
          b.box('plain', trim, [0.4, 5.4, 0.4], [dx + s * 3, 3.6, dz + 3.1]);
          b.box('plain', trim, [1.5, 0.16, 0.16], [dx + s * 2.35, 2.5, dz + 3.1]);
          for (let i = 0; i < 3; i += 1) b.box('plain', trim, [0.13, 1.7, 0.13], [dx + s * (1.8 + i * 0.45), 1.7, dz + 3.1], { bevel: 0 });
        }
        b.box('shingle', roof, [7.6, 0.34, 4.3], [dx, 6.6, dz + 1.9], { tilt: 0.2 });
        b.box('plain', trim, [7.7, 0.4, 0.2], [dx, 6.05, dz + 3.95]);
        b.box('carpet', '#7a4a3a', [2.2, 0.06, 1.1], [dx, 0.97, dz + 1.2]);
      }
      if (garage) {
        b.box('plain', trim, [6.6, 5, 0.3], [w * 0.24, 3.1, dz + 0.08]);
        for (let i = 0; i < 4; i += 1) b.box('siding', '#efe9dc', [6, 1.1, 0.2], [w * 0.24, 1.15 + i * 1.18, dz + 0.22]);
        b.box('concrete', '#c4beb2', [7.4, 0.12, 9], [w * 0.24, 0.06, dz + 4.6]);
      } else {
        bits.bush(b, -w * 0.34, dz + 1.3, 0.95, seed, r() < 0.6 ? '#ff7fa0' : null);
        bits.bush(b, w * 0.36, dz + 1.3, 1.05, seed + 4, r() < 0.5 ? '#ffd34d' : null);
      }
      b.box('concrete', '#cfc8bb', [2.6, 0.1, 6.4], [dx, 0.05, dz + 7.2]);
    }),
  );
  if (number)
    b.at(place(x, 0, z, 0, turn), () => b.box('plain', '#23262e', [1.1, 0.7, 0.08], [doorNumber(w, garage) + 2.05, 5.7, d / 2 + 0.2]));
}
const doorNumber = (w, garage) => (garage ? -0.3 * w : w > 13 ? 0 : -0.27 * w);

// ---------- Shops: flat roofs, striped awnings, big windows and a sign ----------
export function shop(
  parent,
  b,
  nights,
  {
    x,
    z,
    turn = 0,
    w = 13,
    d = 12,
    h = 10,
    name = 'SHOP',
    skin = 'brick',
    wall = '#b5604a',
    awning = ['#e5483b', '#fff6e6'],
    board = '#2b3a55',
    ink = '#fff2cf',
    lit = true,
    seed = 1,
    goods = ['#ffd34d', '#ff7a5c', '#7fd4a8'],
    door = '#3a2c26',
    font = {},
  },
) {
  const r = dice(seed * 19 + 1);
  b.at(place(x, 0, z, 0, turn), () =>
    nights.at(place(x, 0, z, 0, turn), () => {
      b.box(skin, wall, [w, h, d], [0, h / 2, 0], { bevel: 0.05 });
      b.box('concrete', '#d8d1c3', [w + 0.7, 0.6, d + 0.7], [0, h - 0.7, 0], { bevel: 0.1 });
      b.box('concrete', '#c9c2b4', [w + 0.3, 1.1, d + 0.3], [0, h + 0.1, 0], { bevel: 0.08 });
      b.box('concrete', '#8f8a82', [w - 0.8, 0.2, d - 0.8], [0, h + 0.62, 0]);
      for (let i = 0; i < Math.floor(w / 1.4); i += 1)
        b.box('concrete', '#d8d1c3', [0.5, 0.5, 0.6], [-w / 2 + 0.9 + i * 1.4, h - 1.2, d / 2 + 0.24]); // little teeth under the edge
      b.box('metal', '#aeb4bf', [2.2, 1.4, 1.8], [w * 0.24, h + 1.3, -1]);
      b.box('metal', '#8b929e', [1.6, 1, 0.1], [w * 0.24, h + 1.35, -0.06]);
      b.box('plain', '#f4efe2', [w - 1, 5.2, 0.24], [0, 3, d / 2 + 0.06]);
      b.box('concrete', '#9a948a', [w - 0.8, 0.9, 0.5], [0, 0.45, d / 2 + 0.2]);
      const ww = w - 5.4;
      const wx = -w / 2 + 0.9 + ww / 2;
      b.box('glass', '#8db6d2', [ww, 3.9, 0.2], [wx, 3.05, d / 2 + 0.14], { bevel: 0.02 });
      for (let i = 1; i < 3; i += 1)
        b.box('plain', '#f4efe2', [0.16, 3.9, 0.2], [wx - ww / 2 + (i * ww) / 3, 3.05, d / 2 + 0.24], { bevel: 0 });
      for (let i = 0; i < 9; i += 1) {
        const s = 0.5 + 0.5 * r();
        b.box('plain', pick(goods, r()), [s, s, 0.3], [wx + (i / 8 - 0.5) * (ww - 1.2), 1.4 + (i % 3 === 0 ? 1.1 : 0), d / 2 + 0.3], {
          turn: 0.2 * (r() - 0.5),
        });
      }
      b.box('wood', '#c69a66', [ww - 0.3, 0.14, 0.4], [wx, 1.08, d / 2 + 0.36]);
      const dx = w / 2 - 2.2;
      b.box('wood', door, [2.7, 4.9, 0.3], [dx, 2.9, d / 2 + 0.16]);
      b.box('glass', '#8db6d2', [1.9, 3.2, 0.12], [dx, 3.4, d / 2 + 0.34], { bevel: 0.02 });
      b.box('metal', '#f0c25a', [0.12, 0.9, 0.16], [dx - 1.05, 2.7, d / 2 + 0.42]);
      const n = Math.round((w - 0.6) / 1.05);
      for (let i = 0; i < n; i += 1) {
        const px = -(w - 0.6) / 2 + ((i + 0.5) * (w - 0.6)) / n;
        b.box('fabric', awning[i % 2], [(w - 0.6) / n, 0.16, 3.1], [px, 6.1, d / 2 + 1.5], { tilt: 0.42, bevel: 0.03 });
        b.box('fabric', awning[i % 2], [(w - 0.6) / n, 0.62, 0.12], [px, 5.18, d / 2 + 2.92], { bevel: 0.05 });
      }
      b.box('plain', board, [w - 1.6, 1.75, 0.34], [0, 7.75, d / 2 + 0.22], { bevel: 0.08 });
      nights.box('glow', '#ffd9a0', [ww * 0.98, 3.8, 0.02], [wx, 3.05, d / 2 + 0.25], { bevel: 0 });
      for (const s of [-1, 0, 1]) {
        b.box('metal', '#33383f', [0.12, 0.12, 0.9], [s * (w * 0.32), 9, d / 2 + 0.6]);
        b.box('metal', '#33383f', [0.5, 0.3, 0.5], [s * (w * 0.32), 8.95, d / 2 + 1.05]);
        nights.box('glow', '#ffe2ad', [0.34, 0.1, 0.34], [s * (w * 0.32), 8.78, d / 2 + 1.05]);
      }
    }),
  );
  const g = group(parent, x, 0, z);
  g.rotation.y = turn;
  sign(g, name, [w - 2, 1.5], [0, 7.75, d / 2 + 0.42], { ink, pad: 0.06, lit: lit === 'neon' ? 2.4 : false, ...font });
}

// ---------- The whole town ----------
// Places people can be, always at the same spot. face: which way the place looks.
export const PLACES = {
  'main street': { at: [0, 0, 52], turn: 0 },
  'bus stop': { at: [ROAD / 2 + 2, 0, 22], turn: -Math.PI / 2 },
  'kevins house': { at: [-19, 0, 40], turn: Math.PI / 2 },
  crossing: { at: [0, 0, 14], turn: 0 },
  shops: { at: [0, 0, -36], turn: 0 },
  'town square': { at: [0, 0, -84], turn: 0 },
  'police station': { at: [-34, 0, -14], turn: 0 },
  school: { at: [64, 0, -14], turn: 0 },
  'water tower': { at: [58, 0, -88], turn: 0 },
  hospital: { at: [104, 0, -14], turn: 0 },
  park: { at: [-66, 0, 38], turn: 0 },
  'forty-one house': { at: [30, 0, 66], turn: -Math.PI / 2 },
};
const HOMES = [
  // x side, z, size and colours
  { side: -1, z: 40, wall: '#4f9fb5', roof: '#3f4a63', door: '#f2b632', seed: 2, floors: 2 },
  { side: 1, z: 44, wall: '#d9694f', skin: 'brick', roof: '#5b3f48', door: '#2f6f5f', seed: 3, floors: 2, garage: true, w: 18 },
  { side: -1, z: 62, wall: '#e8b23e', roof: '#7a3b34', door: '#7a3b34', seed: 4, floors: 2, w: 16 },
  { side: 1, z: 88, wall: '#8d78c9', roof: '#3f4a63', door: '#f4efe2', seed: 5, floors: 2 },
  { side: -1, z: 84, wall: '#e9dcc3', skin: 'plaster', roof: '#7a3b34', door: '#3f7d62', seed: 6, floors: 1, garage: true, w: 19 },
  { side: 1, z: 110, wall: '#5f9e6e', roof: '#445a4d', door: '#c9596b', seed: 7, floors: 2 },
  { side: -1, z: 106, wall: '#c9596b', skin: 'brick', roof: '#4a4552', door: '#f6f2e9', seed: 8, floors: 2 },
  { side: -1, z: 128, wall: '#7fb7d9', roof: '#5b3f48', door: '#e5483b', seed: 9, floors: 2 },
  { side: 1, z: 132, wall: '#f0a35e', roof: '#5b3f48', door: '#3f4a63', seed: 10, floors: 1 },
];
const SHOPS = [
  {
    side: -1,
    z: -19,
    name: 'LOAF STORY',
    wall: '#c06a4c',
    awning: ['#f2a93b', '#fff6e6'],
    board: '#5b2f22',
    goods: ['#e0a458', '#c97f3a', '#f3d9a4'],
    seed: 1,
  },
  { side: 1, z: -19, name: 'SLOW MART', skin: 'plaster', wall: '#8fc7b5', awning: ['#2f8f6b', '#ffffff'], board: '#1f5f4a', seed: 2 },
  {
    side: -1,
    z: -33,
    name: "MAYOR'S BANK (TRUST ME)",
    skin: 'plaster',
    wall: '#e6dcc6',
    awning: ['#6b3fa8', '#f3e3a0'],
    board: '#5a2d94',
    ink: '#ffe08a',
    goods: ['#ffd34d', '#7bc47f'],
    seed: 3,
  },
  {
    side: 1,
    z: -33,
    name: 'CLUB 9:30',
    wall: '#4a3a6b',
    awning: ['#ff4fa3', '#2a1c4a'],
    board: '#1c1233',
    ink: '#ff8ad0',
    lit: 'neon',
    goods: ['#ff4fa3', '#5ad1ff'],
    seed: 4,
  },
  {
    side: -1,
    z: -47,
    name: 'JUST CHAIRS',
    wall: '#d99a4a',
    awning: ['#3a7fc4', '#ffffff'],
    board: '#234a78',
    goods: ['#a5683c', '#e5483b', '#3a7fc4'],
    seed: 5,
  },
  {
    side: 1,
    z: -47,
    name: 'HOT SOUP, COLD STARES',
    skin: 'plaster',
    wall: '#e79a83',
    awning: ['#c4382f', '#fff2df'],
    board: '#7a231d',
    goods: ['#ff8a4c', '#ffd34d'],
    seed: 6,
  },
];

export function buildTown(scene, { near = [0, 0, 40], mood, tufts = 9000, only = null } = {}) {
  const town = group(scene);
  const b = new Batch({ chunk: 48 });
  const nights = new Batch({ chunk: 48 });
  const lampSpots = [];
  // Ground, roads and pavements.
  b.box('grass', '#6fb24a', [560, 1, 560], [0, -0.62, 0], { bevel: 0 });
  const road = (x, z, w, l) => {
    b.box('asphalt', '#5a5f6b', [w, 0.1, l], [x, -0.06, z], { bevel: 0 });
  };
  road(0, 0, ROAD, 330);
  road(0, 0, 330, ROAD - 0.02);
  for (let z = -150; z < 160; z += 7) {
    if (Math.abs(z) < 13) continue;
    b.box('plain', '#f2c84b', [0.34, 0.02, 3.4], [0, 0.005, z], { bevel: 0 });
  }
  for (let x = -150; x < 160; x += 7) {
    if (Math.abs(x) < 13) continue;
    b.box('plain', '#f2c84b', [3.4, 0.02, 0.34], [x, 0.005, 0], { bevel: 0 });
  }
  const path = (x, z, w, l) => {
    b.box('concrete', '#cbc5ba', [w, 0.42, l], [x, 0.02, z], { bevel: 0.03 });
  };
  for (const s of [-1, 1])
    for (const e of [-1, 1]) {
      const mid = (EDGE + 165) / 2;
      const long = 165 - ROAD / 2;
      path(s * (ROAD / 2 + WALK / 2), e * (ROAD / 2 + long / 2), WALK, long);
      path(s * mid, e * (ROAD / 2 + WALK / 2), 165 - EDGE, WALK);
      b.box('concrete', '#a9a398', [0.3, 0.46, long], [s * (ROAD / 2 + 0.05), 0, e * (ROAD / 2 + long / 2)]);
      b.box('concrete', '#a9a398', [165 - EDGE, 0.46, 0.3], [s * mid, 0, e * (ROAD / 2 + 0.05)]);
    }
  // Zebra crossings around the junction.
  for (const e of [-1, 1])
    for (let i = -5; i <= 5; i += 1) {
      b.box('plain', '#f4f2ea', [0.75, 0.02, 3.6], [i * 1.18, 0.008, e * 10], { bevel: 0 });
      b.box('plain', '#f4f2ea', [3.6, 0.02, 0.75], [e * 10, 0.008, i * 1.18], { bevel: 0 });
    }
  for (const [x, z] of [
    [2.6, 30],
    [-3, 71],
    [3.2, -28],
    [40, 2.4],
  ]) {
    b.geo('metal', '#4a4e58', tube(1, 1, 0.05, 24), [x, 0.0, z]);
  }
  // Homes along the south half of Main Street, shops along the north half.
  for (const h of HOMES) {
    if (h.side === 1 && h.z === 66) continue;
    house(b, nights, { ...h, x: h.side * 27, turn: (-h.side * Math.PI) / 2, number: 'x' });
    const front = h.side * (EDGE + 0.9);
    if (h.seed % 3 !== 0) {
      for (const o of [-1, 1])
        bits.fence(b, front, h.z + o * 5.4 + (h.garage ? 0 : 0), 6.2, Math.PI / 2, h.seed % 2 ? '#f4f1ea' : '#e9dcc3');
    } else bits.hedge(b, front, h.z - 5.6, 6, Math.PI / 2);
    bits.mailbox(
      b,
      h.side * (EDGE - 0.6),
      h.z + 2.4,
      (-h.side * Math.PI) / 2,
      pick(['#3a6fc4', '#d23b32', '#3f7d62', '#f2b632'], hash(h.seed)),
    );
    bits.planks(b, h.side * 34, h.z + 10.4, 22, 0, pick(['#a9764c', '#b98a62', '#8f6a4c'], hash(h.seed + 3)));
  }
  // The house of the man with forty-one sons: one tiny floor, clothes line outside.
  house(b, nights, {
    x: 28,
    z: 66,
    turn: -Math.PI / 2,
    w: 13,
    d: 10,
    floors: 1,
    wall: '#7fb7d9',
    roof: '#7a3b34',
    door: '#d23b32',
    seed: 41,
    porch: true,
  });
  for (const s of SHOPS) shop(town, b, nights, { ...s, x: s.side * (EDGE + 6.6), turn: (-s.side * Math.PI) / 2, w: 13.4 });
  // Street furniture.
  for (const s of [-1, 1])
    for (const z of [18, 34, 50, 75, 90, 104, 120, -14, -27, -41, -56]) {
      const x = s * (ROAD / 2 + 0.8);
      if ((z / 2 + s) % 3 !== 0) {
        bits.lamp(b, x, z, s > 0 ? -Math.PI / 2 : Math.PI / 2);
        lampSpots.push([x - s * 2.3, 9.2, z]);
      }
    }
  for (const [s, z, k] of [
    [-1, 28, 1.05],
    [1, 34, 0.95],
    [-1, 51, 1.1],
    [1, 56, 0.9],
    [-1, 73, 1],
    [1, 78, 1.12],
    [-1, 95, 1.05],
    [1, 99, 1],
    [1, 121, 1.1],
    [-1, 117, 0.95],
    [-1, -26, 0.7],
    [1, -26, 0.7],
    [-1, -40, 0.7],
    [1, -40, 0.7],
  ]) {
    const x = s * (z > 0 ? EDGE + 3 : ROAD / 2 + 1.5);
    bits.tree(b, x, z, k * (z > 0 ? 1.15 : 0.78), Math.round(z * 3 + s * 7 + 200));
    if (z < 0) b.box('concrete', '#8f8a82', [2.4, 0.5, 2.4], [x, 0.24, z]);
  }
  for (const [x, z, k, seed] of [
    [-38, 30, 1.3, 3],
    [-40, 52, 1.5, 4],
    [-41, 74, 1.25, 5],
    [40, 34, 1.4, 6],
    [42, 55, 1.2, 7],
    [41, 78, 1.5, 8],
    [-39, 96, 1.4, 9],
    [40, 100, 1.35, 10],
    [-22, 14.8, 1.05, 11],
    [23, 15.4, 1.1, 12],
    [-42, 118, 1.4, 13],
    [40, 122, 1.2, 14],
    [16, 17, 0.8, 15],
  ])
    bits.tree(b, x, z, k, seed);
  for (const [x, z, turn] of [
    [-9.6, 16.6, Math.PI / 2],
    [9.8, -22.5, -Math.PI / 2],
    [-9.8, -30, Math.PI / 2],
  ])
    bits.bench(b, x, z, turn);
  for (const [x, z] of [
    [-8, 24],
    [8.3, 47],
    [-8.2, 90],
    [8, -15],
  ])
    bits.hydrant(b, x, z);
  for (const [x, z, c] of [
    [-10.6, 47.4, '#3f7d62'],
    [-10.6, 49, '#3a6fc4'],
    [10.6, 80.6, '#3f7d62'],
    [10.5, 38, '#7a4a3a'],
    [10.6, 52.4, '#3a6fc4'],
    [-10.4, -40.8, '#3f7d62'],
  ])
    bits.bin(b, x, z, c, x < 0 ? Math.PI / 2 : -Math.PI / 2);
  // Bus stop on the east side.
  b.at(place(9.7, 0, 24, 0, -Math.PI / 2), () => {
    b.box('metal', '#3b6f8f', [7.4, 0.24, 3], [0, 6, -0.3], { bevel: 0.08 });
    for (const x of [-3.4, 3.4]) for (const z of [-1.5, 0.9]) b.box('metal', '#3b4a5d', [0.2, 6, 0.2], [x, 3, z]);
    b.box('glass', '#9fc4d8', [6.8, 3.8, 0.1], [0, 3.6, -1.5]);
    b.box('wood', '#a5683c', [5.6, 0.2, 1], [0, 1.4, -0.8]);
    for (const x of [-2.2, 2.2]) b.box('metal', '#3b4a5d', [0.2, 1.4, 0.8], [x, 0.7, -0.8]);
  });
  nights.box('glow', '#dfeeff', [0.5, 0.1, 6.2], [9.9, 5.84, 24], { bevel: 0 });
  bits.roadSign(town, b, 8.1, 19, -Math.PI / 2 - 0.35, 'BUS\nSTOP', {
    back: '#2f6fb0',
    ink: '#ffffff',
    border: '#ffffff',
    w: 2,
    h: 2.1,
    tall: 6.2,
  });
  bits.roadSign(town, b, -8, 58.6, Math.PI / 2 - 0.9, 'NO\nRUNNING', { w: 2.7, h: 2.2, tall: 6 });
  bits.roadSign(town, b, 7.8, 60.4, -0.35, 'NO\nHUSS', { w: 2.4, h: 2.4, tall: 5.8 });
  bits.roadSign(town, b, 7.8, -12.6, 0.2, 'MAX\nSPEED\nSTROLL', { w: 2.4, h: 2.6, tall: 5.8 });
  for (const [kind, tint, x, z, face] of PARKED)
    b.at(place(x, 0, z, 0, (face * Math.PI) / 180), () => {
      const at = cars[kind](b, tint);
      for (const p of at.wheels) wheel(b, ...p, at.r);
    });
  landmarks(town, b, nights);
  // Hills with trees all around, so there's never an empty edge.
  const r = dice(77);
  for (let i = 0; i < 22; i += 1) {
    const a = (i / 22) * Math.PI * 2 + r() * 0.2;
    const far = 205 + 45 * r();
    const [hx, hz, size] = [Math.cos(a) * far, Math.sin(a) * far, 46 + 30 * r()];
    const tall = 0.28 + 0.2 * r();
    b.geo('grass', pick(['#66a84a', '#5c9c48', '#72b252'], r()), ball(1, 36), [hx, -4, hz], { size: [size, size * tall, size] });
    for (let k = 0; k < 9; k += 1) {
      const [u, v] = [(r() - 0.5) * 1.1, (r() - 0.5) * 1.1];
      const up = Math.sqrt(Math.max(0, 1 - u * u - v * v)) * size * tall - 4.6;
      if (up < 1) continue;
      b.at(place(hx + u * size, up, hz + v * size), () =>
        r() < 0.5 ? bits.pine(b, 0, 0, 1.2 + r(), k + i * 9) : bits.tree(b, 0, 0, 1 + 0.6 * r(), k + i * 9),
      );
    }
  }
  // More roofs behind the first rows, so streets keep going.
  for (const [x, z, turn, seed] of [
    [-62, 78, 0.1, 21],
    [-86, 80, -0.1, 22],
    [-60, 104, 3.1, 23],
    [62, 48, 0, 24],
    [86, 52, 0.05, 25],
    [64, 82, 3.1, 26],
    [92, 84, 3.2, 27],
    [-58, -52, 0, 28],
    [-84, -56, 0.1, 29],
    [60, -66, 0, 30],
    [66, 112, 0, 31],
    [-88, 110, 0, 32],
  ])
    house(b, nights, {
      x,
      z,
      turn,
      wall: pick(WALLS, hash(seed)),
      roof: pick(ROOFS, hash(seed + 2)),
      skin: hash(seed) < 0.3 ? 'brick' : 'siding',
      seed,
      floors: 1 + (seed % 2),
      door: pick(['#d23b32', '#2f6f8f', '#f2b632'], hash(seed + 5)),
      porch: seed % 3 !== 0,
    });
  b.build(town);
  const night = group(town);
  nights.build(night, { cast: false, receive: false });
  const extras = [clouds(town, mood), grassTufts(town, near, tufts)];
  const lamps = lampLight(town, lampSpots);
  return {
    root: town,
    night,
    lamps,
    // Turn the evening lights on or off, and move the clouds.
    update(t, { near: focus } = {}) {
      extras[0](t);
      if (focus) lamps.closeTo(focus);
    },
    light(amount) {
      night.visible = amount > 0.3;
      lamps.set(amount);
    },
  };
}

function landmarks(town, b, nights) {
  // Town square with the town hall, a fountain and flags.
  b.box('tile', '#d9cfbd', [64, 0.36, 52], [0, 0.0, -96], { bevel: 0.04 });
  const wall = '#efe2c4';
  b.at(place(0, 0, -128), () =>
    nights.at(place(0, 0, -128), () => {
      b.box('plaster', wall, [40, 17, 16], [0, 8.5, 0]);
      b.box('concrete', '#d8d1c3', [42, 1, 17.4], [0, 17, 0]);
      b.box('shingle', '#6b3fa8', [41, 2.4, 15], [0, 18.6, 0], { bevel: 0.7 });
      for (let i = 0; i < 4; i += 1) b.box('concrete', '#cfc7b8', [18 - i * 0.6, 0.5, 6 - i * 1.2], [0, 0.35 + i * 0.5, 10.5 - i * 0.5]);
      for (const x of [-7, -3.5, 3.5, 7]) {
        b.geo('concrete', '#f4eedf', tube(0.8, 0.9, 11, 20), [x, 7.6, 10]);
        b.box('concrete', '#f4eedf', [2.1, 0.6, 2.1], [x, 13.2, 10]);
        b.box('concrete', '#f4eedf', [2.1, 0.6, 2.1], [x, 2.2, 10]);
      }
      b.box('concrete', '#f4eedf', [18, 1.3, 4.4], [0, 14.1, 9.4]);
      b.geo('plaster', wall, wedge(18, 4, 4), [0, 14.7, 9.4]);
      b.box('wood', '#5a2d94', [4.6, 7, 0.4], [0, 5.4, 8.2]);
      for (const x of [-15, -10.8, 10.8, 15])
        for (const y of [5, 11.6]) windowOn(b, nights, dice(Math.round(x * 7 + y)), [2.6, 3.8], [x, y, 8.02], { trim: '#ffffff' });
      b.box('plaster', wall, [8, 9, 8], [0, 23.6, 0]);
      b.box('concrete', '#d8d1c3', [9, 0.8, 9], [0, 28.2, 0]);
      b.geo('shingle', '#6b3fa8', new THREE.ConeGeometry(6, 7, 4), [0, 32, 0], { turn: Math.PI / 4 });
      b.geo('plain', '#fffdf4', tube(2.6, 2.6, 0.3, 28), [0, 24.2, 4.1], { tilt: Math.PI / 2 });
      b.box('plain', '#23262e', [0.24, 1.7, 0.1], [0, 24.9, 4.32]);
      b.box('plain', '#23262e', [1.3, 0.22, 0.1], [0.55, 24.2, 4.32]);
    }),
  );
  const hall = group(town, 0, 0, -128);
  sign(hall, 'TOWN HALL', [11, 1.1], [0, 14.1, 11.7], { ink: '#5a2d94', pad: 0.02 });
  sign(hall, 'ALL RULES\nFINAL', [4.6, 1.7], [0, 10.4, 8.3], { ink: '#5a2d94', pad: 0.02 });
  b.geo('concrete', '#cfc7b8', tube(6.4, 6.8, 1.5, 32), [0, 0.8, -92]);
  b.geo('glass', '#4fa3c9', tube(5.8, 5.8, 0.2, 32), [0, 1.45, -92]);
  b.geo('concrete', '#e4ddcd', tube(0.8, 1.2, 4, 20), [0, 2.6, -92]);
  b.geo('concrete', '#e4ddcd', tube(2.6, 1, 0.8, 24), [0, 4.6, -92]);
  // Police station, school, hospital, water tower and park.
  const big = (x, z, w, h, d, skin, tint, top, words, ink, more) => {
    b.at(place(x, 0, z), () =>
      nights.at(place(x, 0, z), () => {
        b.box(skin, tint, [w, h, d], [0, h / 2, 0]);
        b.box('concrete', '#d8d1c3', [w + 0.8, 0.8, d + 0.8], [0, h, 0]);
        b.box('concrete', top, [w - 1, 0.5, d - 1], [0, h + 0.4, 0]);
        const n = Math.floor(w / 5);
        for (let i = 0; i < n; i += 1)
          for (let y = 3.9; y < h - 2.2; y += 6) {
            const px = (i - (n - 1) / 2) * 5;
            if (Math.abs(px) < 3 && y < 5) continue;
            windowOn(b, nights, dice(i * 7 + Math.round(y) + Math.round(x)), [3, 3], [px, y, d / 2 + 0.02], { trim: '#f4efe2' });
          }
        b.box('plain', '#f4efe2', [6, 5.6, 0.3], [0, 2.9, d / 2 + 0.06]);
        for (const s of [-1, 1]) b.box('glass', '#8db6d2', [2.5, 4.9, 0.2], [s * 1.35, 2.7, d / 2 + 0.22]);
        b.box('concrete', '#d8d1c3', [8.4, 0.6, 4], [0, 6, d / 2 + 1.9]);
        more?.();
      }),
    );
    const g = group(town, x, 0, z);
    sign(g, words, [Math.min(w - 2, words.length * 1.25), 1.8], [0, 7.4, d / 2 + 0.3], { ink, pad: 0.04 });
  };
  big(-34, -24, 26, 13, 14, 'brick', '#8a5a4a', '#77716a', 'POLICE', '#fff2cf', () => {
    nights.box('glow', '#5a9bff', [0.8, 0.8, 0.8], [-4.8, 5.4, 7.6]);
    nights.box('glow', '#5a9bff', [0.8, 0.8, 0.8], [4.8, 5.4, 7.6]);
  });
  big(64, -26, 44, 14, 18, 'brick', '#c4694a', '#8a4a3a', 'TOWN SCHOOL', '#fff6e6');
  big(108, -26, 30, 20, 16, 'plaster', '#eef3f4', '#c9d3d6', 'HOSPITAL', '#d23b32', () => {
    b.box('plain', '#d23b32', [1.2, 4, 0.3], [0, 15.4, 8.1]);
    b.box('plain', '#d23b32', [4, 1.2, 0.3], [0, 15.4, 8.12]);
  });
  b.at(place(58, 0, -88), () => {
    for (const s of [-1, 1])
      for (const e of [-1, 1]) {
        b.box('metal', '#1d8d88', [0.8, 26, 0.8], [s * 4, 13, e * 4], { roll: s * 0.05, tilt: -e * 0.05 });
      }
    for (const y of [9, 18]) {
      for (const s of [-1, 1]) {
        b.box('metal', '#1d8d88', [8, 0.4, 0.4], [0, y, s * 4]);
        b.box('metal', '#1d8d88', [0.4, 0.4, 8], [s * 4, y, 0]);
      }
    }
    b.geo('plain', '#2bb5ad', tube(7, 7, 9.6, 28), [0, 30, 0]);
    b.geo('plain', '#1d8d88', tube(7.3, 7.3, 0.6, 28), [0, 27, 0]);
    b.geo('plain', '#1d8d88', new THREE.ConeGeometry(7.6, 4, 28), [0, 36.8, 0]);
    b.geo('plain', '#2a5f66', tube(TOWER.reach, TOWER.reach, 0.5, 40), [0, TOWER.high - 0.25, 0]);
    b.geo('metal', '#1d8d88', tube(TOWER.reach + 0.12, TOWER.reach + 0.12, 0.22, 40), [0, TOWER.high - 0.1, 0]);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      b.box('metal', '#1d8d88', [0.3, 0.3, 4.6], [Math.sin(a) * 9.2, TOWER.high - 0.9, Math.cos(a) * 9.2], { turn: a, tilt: -0.28 });
    }
    for (let i = 0; i < 34; i += 1) {
      const a = (i / 34) * Math.PI * 2;
      if (Math.abs(a) < 0.1) continue;
      b.box(
        'metal',
        '#e8f3f1',
        [0.12, 1.5, 0.12],
        [Math.sin(a) * (TOWER.reach - 0.2), TOWER.high + 0.75, Math.cos(a) * (TOWER.reach - 0.2)],
        { turn: a },
      );
    }
    for (const y of [0.8, 1.5]) b.geo('metal', '#e8f3f1', ring(TOWER.reach - 0.2, 0.07, 60), [0, TOWER.high + y, 0], { tilt: Math.PI / 2 });
    for (const s of [-1, 1]) b.box('metal', '#c9ced6', [0.14, 27.4, 0.14], [5 + s * 0.8, 13.2, TOWER.reach + 0.1]);
    for (let y = 0.6; y < 26.4; y += 0.72) b.box('metal', '#c9ced6', [1.6, 0.1, 0.1], [5, y, TOWER.reach + 0.1]);
  });
  mansion(town, b, nights);
  b.geo('glass', '#4fa3c9', tube(11, 11, 0.12, 40), [-72, -0.02, 44]);
  b.geo('concrete', '#bdb5a6', tube(12, 12, 0.1, 40), [-72, -0.07, 44]);
  for (let i = 0; i < 8; i += 1) bits.tree(b, -72 + Math.cos(i * 0.7) * 19, 44 + Math.sin(i * 0.7) * 17, 1.1 + 0.3 * hash(i), i + 60);
  bits.bench(b, -58, 42, -Math.PI / 2);
  bits.bench(b, -66, 30, 0);
}

// For people who want everybody to know: columns, a gold gate, a fountain, and hedges cut into balls.
function mansion(town, b, nights) {
  const [white, gold] = ['#fbf6ea', '#e9c45a'];
  b.at(place(-78, 0, -29), () =>
    nights.at(place(-78, 0, -29), () => {
      b.box('concrete', '#d8d1c3', [33, 1, 15], [0, 0.4, 0]);
      b.box('plaster', white, [32, 13, 13], [0, 7, 0]);
      b.box('concrete', '#e6decd', [33.4, 0.8, 14.4], [0, 13.4, 0], { bevel: 0.12 });
      b.box('shingle', '#3f4a63', [31.6, 2.6, 12.4], [0, 14.9, 0], { bevel: 0.9 });
      for (const s of [-1, 1]) b.box('brick', '#a5503c', [1.8, 4, 1.8], [s * 10.6, 16.4, -2]);
      for (const x of [-13, -9, 9, 13])
        for (const y of [3.9, 9.8])
          windowOn(b, nights, dice(Math.round(x * 5 + y)), [2.5, 3.6], [x, y, 6.52], { trim: '#ffffff', shutters: '#3f7d62' });
      for (const x of [-4.4, 0, 4.4]) windowOn(b, nights, dice(Math.round(x * 7 + 3)), [2.3, 3.2], [x, 10, 6.52], { trim: '#ffffff' });
      for (let i = 0; i < 4; i += 1) b.box('concrete', '#e6decd', [15 - i * 0.8, 0.32, 6.4 - i * 1.1], [0, 0.18 + i * 0.3, 9.6 - i * 0.55]);
      for (const x of [-6, -3.1, 3.1, 6]) {
        b.geo('concrete', '#ffffff', tube(0.62, 0.7, 11, 20), [x, 6.7, 9.4]);
        b.box('concrete', '#ffffff', [1.7, 0.5, 1.7], [x, 12.3, 9.4]);
        b.box('concrete', '#ffffff', [1.7, 0.5, 1.7], [x, 1.3, 9.4]);
      }
      b.box('concrete', '#ffffff', [15.4, 1, 4.4], [0, 13, 8.4]);
      b.geo('plaster', white, wedge(15.4, 3.6, 4.2), [0, 13.5, 8.4]);
      b.box('plain', gold, [4.8, 7, 0.3], [0, 4.7, 6.56], { bevel: 0.05 });
      for (const s of [-1, 1]) {
        b.box('wood', '#5b2f22', [2, 6.4, 0.3], [s * 1.04, 4.5, 6.72], { bevel: 0.05 });
        b.geo('metal', gold, ball(0.2, 14), [s * 0.34, 4.2, 6.98]);
      }
      // the drive, the fountain and the gate
      b.box('concrete', '#d9d2c4', [7, 0.12, 11.4], [0, 0.0, 17.2]);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i += 1) {
          b.geo('leaf', '#3f8a3a', ball(1.15, 18), [s * (6 + i * 4.4), 1.5, 13]);
          b.box('wood', '#6b4630', [0.3, 1.1, 0.3], [s * (6 + i * 4.4), 0.4, 13]);
        }
        b.box('brick', '#c9b79a', [1.5, 4.6, 1.5], [s * 5, 2.2, 18.4]);
        b.geo('metal', gold, ball(0.62, 18), [s * 5, 5.1, 18.4]);
        b.box('metal', gold, [11.6, 0.14, 0.14], [s * 11.6, 3.1, 18.4]);
        b.box('metal', gold, [11.6, 0.14, 0.14], [s * 11.6, 0.7, 18.4]);
        for (let i = 0; i < 16; i += 1) b.box('metal', gold, [0.12, 3.4, 0.12], [s * (6.1 + i * 0.74), 1.8, 18.4]);
      }
    }),
  );
}

function clouds(parent, mood) {
  const g = group(parent);
  // Colour, and a glow of their own: in the evening light alone they look like giant hands, at night like black blocks.
  const LOOK = {
    golden: ['#c6c6ee', '#ffd2d6', 0.62],
    dusk: ['#c6c6ee', '#ffd2d6', 0.3],
    night: ['#33406f', '#5a6db0', 0.3],
    club: ['#33406f', '#5a6db0', 0.3],
    rain: ['#aab6c4'],
    snow: ['#aab6c4'],
  };
  const [tint, glow = '#000000', power = 0] = LOOK[mood] || ['#ffffff'];
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 1, fog: false, emissive: glow, emissiveIntensity: power });
  const list = [];
  for (let i = 0; i < 13; i += 1) {
    const c = group(g, 0, 78 + 34 * hash(i), 0);
    for (let k = 0; k < 6; k += 1) {
      const s = 10 + 10 * hash(i * 7 + k);
      block(
        c,
        [s * 1.7, s * 0.62, s],
        [(k - 2.5) * 8, (hash(k + i) - 0.4) * 4 + (k > 1 && k < 4 ? 4 : 0), (hash(k * 3 + i) - 0.5) * 9],
        m,
        { bevel: 2.4 },
      ).castShadow = false;
    }
    list.push([c, (i / 13) * Math.PI * 2 + hash(i), 185 + 55 * hash(i + 4)]);
  }
  return (t) =>
    list.forEach(([c, a, far], i) => {
      const turn = a + t * 0.0016 * (1 + hash(i));
      c.position.x = Math.cos(turn) * far;
      c.position.z = Math.sin(turn) * far;
      c.rotation.y = -turn + Math.PI / 2;
    });
}
// Little blades of grass close to where the scene happens.
function grassTufts(parent, [cx, , cz], count) {
  if (!count) return () => {};
  const blades = [];
  const nor = [];
  const col = [];
  const idx = [];
  for (let i = 0; i < 6; i += 1) {
    const a = i * 1.7;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const [out, h, w] = [0.04 + 0.13 * hash(i + 2), 0.2 + 0.18 * hash(i), 0.026];
    const o = blades.length / 3;
    blades.push(dx * out - dz * w, 0, dz * out + dx * w, dx * out + dz * w, 0, dz * out - dx * w, dx * (out + 0.1), h, dz * (out + 0.1));
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    col.push(0.62, 0.66, 0.6, 0.62, 0.66, 0.6, 1.1, 1.08, 0.9);
    idx.push(o, o + 1, o + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const mesh = new THREE.InstancedMesh(
    g,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
    count,
  );
  const r = dice(5);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  let n = 0;
  const size = new THREE.Vector3();
  // Thick in patches, thin in between, like a lawn that nobody dares to run on.
  for (let k = 0; k < count * 8 && n < count; k += 1) {
    const a = r() * Math.PI * 2;
    const d = r() ** 0.62 * 44;
    const [x, z] = [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
    if (Math.abs(x) < EDGE + 0.25 || Math.abs(z) < EDGE + 0.25) continue;
    if (Math.abs(Math.abs(x) - 27) < 7.6 && z > 12) continue;
    if (hash(Math.floor(x / 2.6) * 7.1 + Math.floor(z / 2.6) * 3.3) < 0.35 && r() < 0.8) continue;
    const s = 0.75 + 0.75 * r();
    m.makeRotationY(r() * 6)
      .scale(size.set(s, s * (0.8 + 0.5 * r()), s))
      .setPosition(x, -0.13, z);
    mesh.setMatrixAt(n, m);
    mesh.setColorAt(n, c.set(pick(['#639f42', '#6fb24a', '#78b851', '#5c9a3e'], r())));
    n += 1;
  }
  mesh.count = n;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  parent.add(mesh);
  return () => {};
}
// Street lamps: a glowing bulb and a soft beam on all of them, real light on the ones closest to the scene.
function lampLight(parent, spots) {
  const g = group(parent);
  const bulb = paint('#ffd9a0', 'glow', { power: 4.5 });
  const beam = softBeam('#ffc27a', 8.6);
  const cone = new THREE.ConeGeometry(3.7, 8.6, 32, 1, true);
  cone.translate(0, -4.3, 0);
  for (const p of spots) {
    add(g, new THREE.BoxGeometry(0.6, 0.1, 1.1), bulb, p, { cast: false, receive: false });
    add(g, cone, beam, p, { cast: false, receive: false });
  }
  const real = Array.from({ length: 4 }, () => {
    const l = new THREE.SpotLight('#ffbf73', 0, 34, 1.05, 0.9, 1.2);
    parent.add(l, l.target);
    return l;
  });
  return {
    set(amount) {
      g.visible = amount > 0.3;
      beam.uniforms.power.value = (0.2 * Math.max(0, amount - 0.45)) / 0.55;
      real.forEach((l) => {
        l.intensity = 100 * amount * amount;
        l.visible = amount > 0.3;
      });
    },
    closeTo([x, , z]) {
      const best = [...spots]
        .sort((a, b2) => (a[0] - x) ** 2 + (a[2] - z) ** 2 - (b2[0] - x) ** 2 - (b2[2] - z) ** 2)
        .slice(0, real.length);
      best.forEach((p, i) => {
        real[i].position.set(...p);
        real[i].target.position.set(p[0], 0, p[2]);
      });
    },
  };
}
export { surface, wordPicture };
