// Everything a story can suddenly need: a tank, a crown, a teddy bear. They turn up on their word (see `show` in src/town-scenes.js),
// so they are easy to recognise in half a second. Made like the things in things.js: upright on y = 0, looking at the camera.
import * as THREE from 'three';
import { Batch, ball, hash, ring, sign, tube, wedge } from './kit.js';
import { HATS, bar, round } from './people.js';

const { sin, cos, PI, abs } = Math;
const TAU = PI * 2;
const INK = '#23262e';
const CREAM = '#fbf7ee';
const GOLD = '#ffc933';
const STEEL = '#c9ced6';
const IRON = '#8b929e';
const WOOD = '#a86f42';
const FLAT = { tilt: PI / 2 }; // a round thing that looks at the camera
const LYING = { roll: PI / 2 }; // a long thing that points to the side

// Most things are one batch of parts.
const built =
  (parts) =>
  (g, o = {}) => {
    const b = new Batch();
    parts(b, o, g);
    b.build(g);
  };
const sides = [-1, 1];
const corners = sides.flatMap((x) => sides.map((z) => [x, z]));
const eyes = (b, [x, y, z], apart, r = 0.09) => {
  for (const s of sides) {
    b.geo('plain', INK, ball(r, 14), [x + s * apart, y, z], { size: [1, 1.25, 0.5] });
    b.geo('plain', '#ffffff', ball(r * 0.3, 8), [x + s * apart + r * 0.3, y + r * 0.5, z + r * 0.42]);
  }
};

// ---------- Next to somebody, because it is far too big ----------
const LARGE = {
  tank: built((b) => {
    for (const s of sides) {
      b.geo('plain', INK, round(1.05, 1.4, 6.6, 0.62), [s * 1.75, 0.74, 0]);
      for (let i = 0; i < 5; i += 1) b.geo('metal', IRON, tube(0.42, 0.42, 1.12, 18), [s * 1.75, 0.66, (i - 2) * 1.22], LYING);
      for (let i = 0; i < 16; i += 1) b.box('plain', '#3a3f47', [1.1, 0.1, 0.18], [s * 1.75, 1.45, (i - 7.5) * 0.38]);
      b.box('metal', '#5c7540', [1.2, 0.16, 6.9], [s * 1.75, 1.6, 0], { bevel: 0.06 });
    }
    b.geo('metal', '#7a9650', round(2.7, 1.2, 6.2, 0.3), [0, 1.4, 0]);
    b.geo('metal', '#86a35a', round(3, 1.15, 3.1, 0.4), [0, 2.45, -0.3]);
    b.geo('metal', '#5c7540', tube(0.25, 0.25, 3.6, 20), [0, 2.5, 2.8], FLAT);
    b.geo('metal', '#4b6136', tube(0.36, 0.36, 0.55, 20), [0, 2.5, 4.6], FLAT);
    b.geo('plain', INK, tube(0.24, 0.24, 0.02, 20), [0, 2.5, 4.88], FLAT);
    b.geo('metal', '#5c7540', tube(0.62, 0.68, 0.34, 24), [-0.55, 3.15, -0.6]);
    b.geo('metal', IRON, tube(0.03, 0.03, 1.9, 8), [1.05, 3.8, -1.4]);
    b.box('plain', '#e5483b', [0.02, 0.3, 0.5], [1.05, 4.6, -1.66], { bevel: 0 });
    for (const s of sides) b.geo('glow', '#fff3c4', tube(0.2, 0.2, 0.1, 18), [s * 1.0, 1.7, 3.1], FLAT);
  }),
  bed: built((b, { tint = '#3f6fd1' }) => {
    for (const [x, z] of corners) b.geo('wood', '#8a5a34', tube(0.17, 0.14, 0.9, 12), [x * 1.65, 0.45, z * 2.9]);
    b.box('wood', WOOD, [3.6, 0.4, 6.3], [0, 0.85, 0], { bevel: 0.08 });
    b.geo('wood', WOOD, round(3.8, 2.4, 0.3, 0.14), [0, 1.9, -3.15]);
    b.geo('wood', '#b98046', round(3.8, 1.1, 0.26, 0.12), [0, 1.2, 3.15]);
    b.geo('fabric', CREAM, round(3.4, 0.66, 6, 0.2), [0, 1.3, 0]);
    b.geo('fabric', tint, round(3.62, 0.5, 4, 0.2), [0, 1.54, 0.98]);
    b.geo('fabric', CREAM, round(3.64, 0.3, 0.8, 0.13), [0, 1.7, -0.86]);
    b.geo('fabric', '#ffffff', round(2.5, 0.56, 1.3, 0.26), [0, 1.86, -2.24], { tilt: 0.2 });
  }),
  vacuum: built((b) => {
    b.geo('gloss', '#e5342b', round(1.5, 0.5, 1.2, 0.2), [0, 0.27, 0.35]);
    b.box('plain', INK, [1.56, 0.12, 0.3], [0, 0.1, 0.9], { bevel: 0.03 });
    b.geo('gloss', '#e5342b', round(0.95, 1.9, 0.72, 0.3), [0, 1.5, -0.1], { tilt: -0.14 });
    b.geo('glass', '#bfe3ff', tube(0.32, 0.32, 1.1, 20), [0, 1.6, 0.26], { tilt: -0.14 });
    b.geo('metal', IRON, tube(0.07, 0.07, 1.9, 12), [0, 3.3, -0.36], { tilt: -0.14 });
    b.geo('plain', INK, round(0.26, 0.62, 0.3, 0.1), [0, 4.3, -0.5], { tilt: -0.3 });
    b.geo('plain', INK, ring(0.5, 0.06, 24), [0.5, 1.1, -0.35], { turn: PI / 2 });
    eyes(b, [0, 0.36, 0.95], 0.3, 0.1);
  }),
  fridge: built((b) => {
    b.geo('gloss', '#f4f6f8', round(2.4, 4.9, 2, 0.22), [0, 2.5, 0]);
    b.box('plain', '#aeb6c0', [2.42, 0.05, 2.02], [0, 3.3, 0], { bevel: 0 });
    for (const [y, h] of [
      [4.1, 0.9],
      [2.3, 1.2],
    ])
      b.geo('metal', IRON, tube(0.07, 0.07, h, 10), [-0.85, y, 1.12]);
    for (const [x, y, c] of [
      [0.4, 4.2, '#ffd23f'],
      [0.7, 2.6, '#ff7a90'],
      [0.1, 2.2, '#7fd0ff'],
    ])
      b.box('plain', c, [0.5, 0.5, 0.03], [x, y, 1.02], { roll: x * 0.3, bevel: 0 });
  }),
  television: built((b, { text = '' }, g) => {
    b.geo('wood', '#7a4a2a', round(3.3, 2.5, 1.5, 0.2), [0, 1.95, 0]);
    b.geo('glow', '#a9d6ff', round(2.3, 1.8, 0.12, 0.2), [-0.32, 2, 0.74]);
    for (const y of [2.6, 2.1]) b.geo('metal', GOLD, tube(0.14, 0.14, 0.14, 14), [1.28, y, 0.78], FLAT);
    for (let i = 0; i < 4; i += 1) b.box('plain', INK, [0.5, 0.05, 0.03], [1.28, 1.72 - i * 0.13, 0.76], { bevel: 0 });
    for (const s of sides) {
      b.geo('metal', STEEL, tube(0.03, 0.03, 1.5, 8), [s * 0.45, 3.85, 0], { roll: s * -0.62 });
      b.geo('metal', STEEL, ball(0.07, 8), [s * 0.89, 4.46, 0]);
      b.geo('wood', '#5a3520', tube(0.1, 0.07, 0.8, 10), [s * 1.3, 0.4, 0.4]);
      b.geo('wood', '#5a3520', tube(0.1, 0.07, 0.8, 10), [s * 1.3, 0.4, -0.4]);
    }
    if (text) sign(g, text, [2.1, 1.3], [-0.32, 2, 0.81], { ink: INK, pad: 0.06 });
  }),
  piano: built((b) => {
    b.geo('gloss', '#1d1f27', round(5, 3.6, 1.1, 0.12), [0, 1.9, -0.7]);
    b.geo('gloss', '#1d1f27', round(5, 0.36, 1.3, 0.1), [0, 1.78, 0.4]);
    for (const s of sides) b.box('gloss', '#1d1f27', [0.3, 1.7, 1.2], [s * 2.3, 0.85, 0.4], { bevel: 0.05 });
    for (let i = 0; i < 24; i += 1) b.box('gloss', '#ffffff', [0.172, 0.08, 0.86], [(i - 11.5) * 0.184, 2, 0.56], { bevel: 0.01 });
    for (let i = 0; i < 23; i += 1)
      if (![2, 6].includes(i % 7)) b.box('gloss', '#101116', [0.1, 0.12, 0.5], [(i - 11) * 0.184, 2.05, 0.38], { bevel: 0.01 });
    b.box('plain', CREAM, [1.3, 0.9, 0.04], [0, 2.85, -0.02], { tilt: -0.2, bevel: 0 });
    b.geo('metal', GOLD, round(5.02, 0.08, 1.12, 0.03), [0, 3.45, -0.7]);
  }),
  throne: built((b) => {
    b.geo('metal', GOLD, round(3, 0.5, 2.6, 0.12), [0, 1.35, 0]);
    b.geo('fabric', '#c8261f', round(2.4, 0.4, 2.2, 0.18), [0, 1.7, 0.1]);
    b.geo('metal', GOLD, round(3, 4.6, 0.4, 0.16), [0, 3.6, -1.2]);
    b.geo('fabric', '#c8261f', round(2.2, 3.2, 0.3, 0.14), [0, 3.5, -1.02]);
    for (const s of sides) {
      b.geo('metal', GOLD, round(0.4, 0.3, 2.3, 0.12), [s * 1.4, 2.55, 0]);
      b.geo('metal', GOLD, round(0.4, 2.6, 0.4, 0.12), [s * 1.4, 1.3, 1.05]);
      b.geo('gloss', '#c8261f', ball(0.24, 16), [s * 1.4, 2.8, 1.1]);
      b.geo('metal', GOLD, ball(0.32, 16), [s * 1.35, 6.05, -1.2]);
      b.geo('metal', GOLD, round(0.4, 1.3, 0.4, 0.1), [s * 1.3, 0.65, -1.1]);
    }
    b.geo('metal', GOLD, wedge(1.8, 0.9, 0.4), [0, 5.85, -1.4]);
    b.geo('gloss', '#3aa0ff', ball(0.3, 16), [0, 6.05, -1.02], { size: [1, 1, 0.5] });
  }),
  bathtub: built((b) => {
    b.geo('gloss', '#ffffff', round(5, 1.7, 2.5, 0.7), [0, 1.35, 0]);
    b.geo('gloss', '#ffffff', round(5.3, 0.22, 2.8, 0.1), [0, 2.15, 0]);
    b.geo('gloss', '#8fd0ff', round(4.5, 0.1, 2.1, 0.04), [0, 2.24, 0]);
    for (const [x, z] of corners) b.geo('metal', GOLD, ball(0.28, 14), [x * 1.9, 0.26, z * 0.8]);
    b.geo('metal', STEEL, tube(0.12, 0.12, 1, 12), [2.4, 2.7, 0]);
    b.geo('metal', STEEL, tube(0.1, 0.1, 0.7, 12), [2.12, 3.15, 0], LYING);
    for (let i = 0; i < 14; i += 1)
      b.geo('gloss', CREAM, ball(0.22 + 0.2 * hash(i), 12), [-1.9 + 0.29 * i * (i % 2 ? 1 : 0.7), 2.34, 0.7 * sin(i * 2.4)]);
  }),
  robot: built((b) => {
    b.geo('metal', '#9fb2c6', round(1.9, 1.5, 1.4, 0.24), [0, 4.35, 0]);
    for (const s of sides) {
      b.geo('glow', '#7ff0ff', tube(0.25, 0.25, 0.1, 20), [s * 0.44, 4.5, 0.7], FLAT);
      b.geo('metal', IRON, tube(0.2, 0.2, 0.3, 14), [s * 1.05, 4.35, 0], LYING);
      b.geo('metal', '#7d8fa3', round(0.62, 2, 0.7, 0.2), [s * 1.5, 2.5, 0], { roll: s * 0.12 });
      b.geo('metal', IRON, round(0.72, 0.5, 0.8, 0.16), [s * 1.64, 1.3, 0]);
      b.geo('metal', '#7d8fa3', round(0.8, 1.5, 0.9, 0.2), [s * 0.55, 0.75, 0]);
    }
    b.geo('metal', '#b9c8d8', round(2.3, 2.1, 1.5, 0.26), [0, 2.45, 0]);
    b.box('plain', INK, [1, 0.26, 0.06], [0, 3.98, 0.7], { bevel: 0.02 });
    for (let i = 0; i < 5; i += 1) b.box('plain', '#ffffff', [0.13, 0.18, 0.07], [(i - 2) * 0.18, 3.98, 0.71], { bevel: 0.01 });
    for (const [x, c] of [
      [-0.5, '#ff5a5a'],
      [0, '#ffd23f'],
      [0.5, '#5ae07f'],
    ])
      b.geo('glow', c, tube(0.15, 0.15, 0.1, 16), [x, 2.8, 0.76], FLAT);
    b.geo('metal', IRON, tube(0.05, 0.05, 0.7, 8), [0, 5.4, 0]);
    b.geo('glow', '#ff5a5a', ball(0.17, 14), [0, 5.8, 0]);
  }),
  rocket: built((b) => {
    b.geo('gloss', '#f4f6f8', tube(0.95, 1.15, 5, 28), [0, 3.9, 0]);
    b.geo('gloss', '#e5342b', new THREE.ConeGeometry(0.95, 2, 28), [0, 7.4, 0]);
    b.geo('metal', IRON, tube(0.8, 1, 0.6, 24), [0, 1.1, 0]);
    b.geo('metal', STEEL, ring(0.52, 0.1, 24), [0, 4.9, 0.98]);
    b.geo('glass', '#7fd0ff', tube(0.48, 0.48, 0.1, 24), [0, 4.9, 0.98], FLAT);
    for (const a of [0, 1, 2]) {
      const t = (a / 3) * TAU + PI;
      b.geo('gloss', '#e5342b', round(0.24, 2.1, 1.3, 0.1), [sin(t) * 1.5, 1.25, cos(t) * 1.5], { turn: t });
    }
    b.geo('glow', '#ffb52e', new THREE.ConeGeometry(0.62, 1.1, 18), [0, 0.4, 0], { tilt: PI });
  }),
  ufo: built((b) => {
    b.geo('metal', STEEL, ball(2.6, 30), [0, 2.6, 0], { size: [1, 0.26, 1] });
    b.geo('glass', '#a9ffcf', ball(1.25, 24), [0, 2.95, 0], { size: [1, 0.95, 1] });
    b.geo('metal', IRON, ring(2.5, 0.14, 40), [0, 2.6, 0], FLAT);
    for (let i = 0; i < 10; i += 1)
      b.geo('glow', i % 2 ? '#ffd23f' : '#7ff0ff', ball(0.2, 12), [sin((i / 10) * TAU) * 2.05, 2.2, cos((i / 10) * TAU) * 2.05]);
    for (const a of [0.5, 2.6, 4.7]) b.geo('metal', IRON, tube(0.08, 0.08, 2, 8), [sin(a) * 1.5, 1, cos(a) * 1.5]);
    b.geo('plain', '#6fd06a', ball(0.62, 18), [0, 3.3, 0.2], { size: [1, 1.1, 0.9] });
    for (const s of sides) b.geo('gloss', INK, ball(0.2, 14), [s * 0.24, 3.4, 0.7], { size: [0.8, 1.3, 0.5], roll: s * -0.3 });
  }),
  horse: built((b) => {
    const [coat, mane] = ['#a5673a', '#3b2418'];
    b.geo('skin', coat, round(1.5, 1.5, 3.4, 0.4), [0, 3.1, -0.6]);
    b.geo('skin', coat, round(0.95, 2.1, 1.1, 0.34), [0, 4.3, 1.15], { tilt: 0.42 });
    b.geo('skin', coat, round(0.95, 0.95, 1.9, 0.32), [0, 5.25, 2.1], { tilt: 0.3 });
    b.geo('skin', '#d9b08c', round(1, 0.8, 0.6, 0.26), [0, 4.92, 2.95], { tilt: 0.3 });
    for (const s of sides) {
      b.geo('plain', INK, ball(0.07, 8), [s * 0.22, 4.95, 3.28]);
      b.geo('plain', INK, ball(0.13, 14), [s * 0.47, 5.5, 2.2], { size: [0.5, 1.2, 1] });
      b.geo('skin', coat, new THREE.ConeGeometry(0.2, 0.55, 8), [s * 0.3, 5.98, 1.5]);
      for (const z of [0.7, -1.9]) {
        b.geo('skin', coat, round(0.5, 2.4, 0.55, 0.18), [s * 0.46, 1.35, z]);
        b.geo('plain', mane, round(0.56, 0.4, 0.62, 0.12), [s * 0.46, 0.2, z]);
      }
    }
    for (let i = 0; i < 7; i += 1) b.geo('hair', mane, round(0.3, 0.7, 0.5, 0.14), [0, 5.75 - i * 0.36, 1.25 - i * 0.24], { tilt: 0.5 });
    b.geo('hair', mane, round(0.4, 0.4, 0.6, 0.14), [0, 5.95, 1.75]);
    b.geo('hair', mane, round(0.42, 2, 0.42, 0.18), [0, 2.7, -2.5], { tilt: 0.24 });
  }),
  shark: built((b) => {
    b.geo('skin', '#7d97b2', round(2.2, 2.2, 5, 0.9), [0, 1.7, -0.4]);
    b.geo('skin', '#eef3f7', round(1.8, 1, 4.2, 0.45), [0, 0.95, 0.2]);
    b.geo('plain', '#7a1f2a', round(1.6, 0.8, 0.5, 0.2), [0, 1.25, 2.0]);
    for (let i = 0; i < 7; i += 1) {
      b.geo('plain', '#ffffff', new THREE.ConeGeometry(0.13, 0.34, 4), [(i - 3) * 0.23, 1.5, 2.26], { tilt: PI });
      b.geo('plain', '#ffffff', new THREE.ConeGeometry(0.13, 0.3, 4), [(i - 3) * 0.23, 0.98, 2.26]);
    }
    b.geo('skin', '#6d87a2', new THREE.ConeGeometry(0.8, 1.7, 4), [0, 3.3, -0.6], { size: [0.3, 1, 1], tilt: -0.3 });
    b.geo('skin', '#6d87a2', new THREE.ConeGeometry(0.8, 2.4, 4), [0, 2.4, -3.2], { size: [0.28, 1, 1], tilt: -0.5 });
    for (const s of sides) {
      b.geo('skin', '#6d87a2', new THREE.ConeGeometry(0.6, 1.7, 4), [s * 1.5, 0.9, 0.2], { size: [1, 1, 0.3], roll: s * 1.9 });
      b.geo('plain', INK, ball(0.16, 14), [s * 0.85, 2.3, 1.62]);
    }
  }),
  dinosaur: built((b) => {
    const [skin, belly] = ['#58b368', '#d9f0a8'];
    b.geo('skin', skin, round(2, 2.6, 2.2, 0.6), [0, 3, 0], { tilt: 0.2 });
    b.geo('skin', belly, round(1.4, 2.1, 0.5, 0.24), [0, 2.95, 1.0], { tilt: 0.2 });
    b.geo('skin', skin, round(1.9, 1.5, 2.4, 0.4), [0, 5.1, 1]);
    b.geo('plain', '#7a1f2a', round(1.6, 0.3, 1.5, 0.1), [0, 4.36, 1.4]);
    b.geo('skin', skin, round(1.7, 0.4, 1.8, 0.16), [0, 4.05, 1.2]);
    for (let i = 0; i < 6; i += 1)
      b.geo('plain', '#ffffff', new THREE.ConeGeometry(0.12, 0.3, 4), [(i - 2.5) * 0.28, 4.32, 2.16], { tilt: PI });
    eyes(b, [0, 5.5, 2.18], 0.5, 0.17);
    for (const s of sides) {
      b.geo('skin', skin, round(0.9, 2.1, 1.1, 0.36), [s * 0.85, 1.1, -0.1]);
      b.geo('skin', skin, round(0.95, 0.5, 1.6, 0.2), [s * 0.85, 0.26, 0.35]);
      b.geo('skin', skin, round(0.34, 1, 0.34, 0.14), [s * 1.0, 3.3, 1.1], { tilt: -1 });
    }
    for (let i = 0; i < 5; i += 1)
      b.geo('skin', skin, round(1.3 - i * 0.22, 1.2 - i * 0.2, 1, 0.3), [0, 2 - i * 0.28, -1.2 - i * 0.72], { tilt: 0.3 });
    for (let i = 0; i < 6; i += 1)
      b.geo('plain', '#ff9a3c', new THREE.ConeGeometry(0.26, 0.6, 4), [0, 6 - i * 0.62, 0.2 - i * 0.3 - (i > 1 ? 0.35 : 0)], {
        tilt: -0.5,
      });
  }),
  snowman: built((b) => {
    for (const [r, y] of [
      [1.3, 1.1],
      [0.95, 2.75],
      [0.72, 4],
    ])
      b.geo('plaster', '#ffffff', ball(r, 24), [0, y, 0]);
    eyes(b, [0, 4.15, 0.64], 0.25);
    b.geo('plain', '#ff8a2a', new THREE.ConeGeometry(0.12, 0.8, 12), [0, 3.95, 1.0], FLAT);
    for (let i = 0; i < 3; i += 1) b.geo('plain', INK, ball(0.1, 10), [0, 3.1 - i * 0.36, 0.92 - 0.04 * i]);
    b.geo('fabric', '#e5342b', tube(0.7, 0.74, 0.3, 24), [0, 3.45, 0]);
    b.geo('fabric', '#e5342b', round(0.3, 1.1, 0.16, 0.07), [0.42, 2.95, 0.72], { roll: 0.14 });
    b.geo('fabric', INK, tube(0.95, 0.95, 0.1, 28), [0, 4.55, 0]);
    b.geo('fabric', INK, tube(0.6, 0.6, 0.9, 28), [0, 5, 0]);
    for (const s of sides) b.geo('wood', '#6b4630', tube(0.06, 0.05, 1.7, 8), [s * 1.55, 3.1, 0], { roll: s * -1.0 });
  }),
  chest: built((b) => {
    b.geo('wood', WOOD, round(3.2, 1.5, 2, 0.1), [0, 0.8, 0]);
    b.geo('metal', GOLD, ball(0.96, 20), [0, 1.35, 0.1], { size: [1.45, 0.62, 0.86] });
    for (let i = 0; i < 26; i += 1) {
      const [x, z] = [(hash(i) - 0.5) * 2.7, (hash(i + 40) - 0.5) * 1.6];
      b.geo('metal', GOLD, tube(0.19, 0.19, 0.05, 14), [x, 1.6 + 0.4 * hash(i + 9) * (1 - abs(x) / 1.6), z], {
        tilt: hash(i + 3),
        roll: hash(i + 5),
      });
    }
    b.geo('gloss', '#ff4a6a', new THREE.OctahedronGeometry(0.26), [0.7, 1.95, 0.6]);
    b.geo('gloss', '#3aa0ff', new THREE.OctahedronGeometry(0.22), [-0.6, 1.98, 0.7]);
    b.geo('wood', WOOD, round(3.2, 1.7, 0.7, 0.3), [0, 2.4, -1.15], { tilt: -0.3 });
    for (const x of [-1.3, 0, 1.3]) {
      b.box('metal', '#6d5a2a', [0.26, 1.56, 2.06], [x, 0.8, 0], { bevel: 0.03 });
      b.box('metal', '#6d5a2a', [0.26, 1.76, 0.76], [x, 2.4, -1.15], { tilt: -0.3, bevel: 0.03 });
    }
    b.box('metal', GOLD, [0.5, 0.6, 0.16], [0, 1.25, 1.06], { bevel: 0.05 });
  }),
  cactus: built((b) => {
    b.geo('plaster', '#c8693a', tube(0.95, 0.7, 1.2, 20), [0, 0.6, 0]);
    b.geo('leaf', '#4fa35a', round(1.1, 3.8, 1.1, 0.5), [0, 2.9, 0]);
    for (const [s, y] of [
      [-1, 2.5],
      [1, 3.1],
    ]) {
      b.geo('leaf', '#4fa35a', round(1.2, 0.6, 0.6, 0.28), [s * 0.85, y, 0]);
      b.geo('leaf', '#4fa35a', round(0.6, 1.5, 0.6, 0.28), [s * 1.3, y + 0.6, 0]);
    }
    for (let i = 0; i < 26; i += 1)
      b.geo(
        'plain',
        '#f6f0d8',
        new THREE.ConeGeometry(0.03, 0.22, 5),
        [0.5 * sin(i * 2.4), 1.5 + i * 0.12, 0.5 * abs(cos(i * 2.4)) + 0.1],
        FLAT,
      );
    b.geo('plain', '#ff6fa8', ball(0.3, 12), [0, 4.9, 0], { size: [1, 0.6, 1] });
    eyes(b, [0, 3.5, 0.55], 0.24);
  }),
  ladder: built((b) => {
    for (const s of sides) b.box('wood', '#d9a45c', [0.2, 7, 0.26], [s * 0.85, 3.5, 0]);
    for (let i = 0; i < 9; i += 1) b.geo('wood', '#c98d54', tube(0.09, 0.09, 1.7, 10), [0, 0.6 + i * 0.75, 0], LYING);
  }),
  trashcan: built((b) => {
    b.geo('metal', IRON, tube(1, 0.85, 2.5, 26), [0, 1.25, 0]);
    for (let i = 0; i < 18; i += 1)
      b.box('metal', '#6d747f', [0.08, 2.3, 0.08], [sin((i / 18) * TAU) * 0.94, 1.25, cos((i / 18) * TAU) * 0.94]);
    b.geo('metal', STEEL, tube(1.1, 1.1, 0.16, 26), [0, 2.6, 0], { roll: 0.08 });
    b.geo('metal', STEEL, ring(0.24, 0.05, 16), [0, 2.78, 0]);
    b.geo('plain', '#ffd23f', round(0.3, 0.9, 0.2, 0.1), [0.6, 2.3, 0.72], { roll: 0.4 });
  }),
  cannon: built((b) => {
    b.geo('metal', '#3b414d', tube(0.62, 0.8, 4, 26), [0, 2.1, 0.5], { tilt: PI / 2 - 0.3 });
    b.geo('metal', '#2a2d36', ring(0.62, 0.15, 26), [0, 2.7, 2.42], { tilt: -0.3 });
    b.geo('plain', '#101116', tube(0.5, 0.5, 0.05, 24), [0, 2.71, 2.46], { tilt: PI / 2 - 0.3 });
    b.box('wood', WOOD, [1.1, 0.6, 3.2], [0, 1.1, -0.5], { tilt: 0.16 });
    for (const s of sides) {
      b.geo('wood', '#6b4630', tube(1.15, 1.15, 0.26, 26), [s * 0.95, 1.15, 0.2], LYING);
      b.geo('metal', GOLD, tube(0.3, 0.3, 0.34, 16), [s * 0.95, 1.15, 0.2], LYING);
    }
  }),
  parcel: built((b, { text }, g) => {
    b.geo('plaster', '#c99a63', round(2.6, 2.2, 2.6, 0.06), [0, 1.1, 0]);
    b.box('plain', '#e8cf9a', [0.5, 2.24, 2.64], [0, 1.1, 0], { bevel: 0 });
    b.box('plain', '#ffffff', [0.9, 0.6, 0.03], [0.76, 1.5, 1.31], { bevel: 0 });
    for (let i = 0; i < 3; i += 1) b.box('plain', INK, [0.6, 0.05, 0.02], [0.76, 1.66 - i * 0.15, 1.33], { bevel: 0 });
    if (text) sign(g, text, [2.3, 0.7], [0, 0.6, 1.34], { ink: '#5a3520', pad: 0.02 });
  }),
  safe: built((b) => {
    b.geo('metal', '#5a6470', round(3, 3.2, 2.6, 0.18), [0, 1.8, 0]);
    b.geo('metal', '#77828f', round(2.5, 2.7, 0.2, 0.1), [0, 1.8, 1.3]);
    b.geo('metal', STEEL, ring(0.6, 0.09, 26), [0.1, 1.9, 1.5]);
    for (let i = 0; i < 3; i += 1) b.geo('metal', STEEL, tube(0.06, 0.06, 1.5, 10), [0.1, 1.9, 1.5], { roll: (i / 3) * PI });
    b.geo('metal', GOLD, tube(0.26, 0.26, 0.16, 20), [-0.8, 2.6, 1.42], FLAT);
    for (const s of sides) b.box('metal', '#3b414d', [0.6, 0.24, 2], [s * 1, 0.12, 0], { bevel: 0.05 });
  }),
  vending: built((b, { text = 'SNACKS' }, g) => {
    b.geo('gloss', '#d8342b', round(3.2, 5.8, 2.2, 0.14), [0, 2.95, 0]);
    b.box('glow', '#eaf6ff', [2.1, 3.6, 0.06], [-0.34, 3.0, 1.1], { bevel: 0 });
    const goods = ['#ffd23f', '#4fc06a', '#3aa0ff', '#ff7a2e', '#b46fe0'];
    for (let y = 0; y < 4; y += 1)
      for (let x = 0; x < 4; x += 1)
        b.geo('gloss', goods[(x * 2 + y) % 5], round(0.36, 0.56, 0.2, 0.06), [-1.12 + x * 0.52, 1.75 + y * 0.84, 1.2]);
    for (let y = 0; y < 4; y += 1) b.box('metal', IRON, [2.1, 0.06, 0.2], [-0.34, 1.4 + y * 0.84, 1.16], { bevel: 0 });
    b.box('plain', INK, [0.5, 0.7, 0.06], [1.15, 3.4, 1.12], { bevel: 0.02 });
    b.box('plain', INK, [2.1, 0.5, 0.08], [-0.34, 0.75, 1.1], { bevel: 0.02 });
    sign(g, text, [2.8, 0.7], [0, 5.3, 1.12], { ink: '#ffffff', pad: 0.02 });
  }),
  bike: built((b, { tint = '#e5342b' }) => {
    for (const x of [-1.5, 1.5]) {
      b.geo('plain', INK, ring(1, 0.1, 34), [x, 1.1, 0]);
      for (let i = 0; i < 6; i += 1) b.geo('metal', STEEL, tube(0.02, 0.02, 1.96, 5), [x, 1.1, 0], { roll: (i / 6) * PI });
    }
    const pipe = ([x1, y1], [x2, y2], r = 0.08) =>
      b.geo('gloss', tint, tube(r, r, Math.hypot(x2 - x1, y2 - y1), 10), [(x1 + x2) / 2, (y1 + y2) / 2, 0], {
        roll: -Math.atan2(x2 - x1, y2 - y1),
      });
    pipe([-1.5, 1.1], [-0.1, 1]);
    pipe([-1.5, 1.1], [-0.55, 2.3]);
    pipe([-0.1, 1], [-0.6, 2.6]);
    pipe([-0.1, 1], [1.05, 2.3]);
    pipe([-0.55, 2.3], [1.05, 2.3]);
    pipe([1.5, 1.1], [0.95, 2.8]);
    b.geo('leather', INK, round(0.8, 0.18, 0.4, 0.08), [-0.64, 2.7, 0]);
    b.geo('metal', STEEL, tube(0.05, 0.05, 1.2, 10), [0.95, 2.86, 0], { tilt: PI / 2 });
    for (const s of sides) b.geo('plain', INK, tube(0.08, 0.08, 0.3, 10), [0.95, 2.86, s * 0.6], { tilt: PI / 2 });
    b.geo('metal', IRON, ring(0.24, 0.05, 18), [-0.1, 1, 0.08]);
  }),
  cart: built((b) => {
    const bars = (n, make2) => {
      for (let i = 0; i < n; i += 1) make2(i / (n - 1));
    };
    for (const y of [1.6, 2.4, 3.2]) for (const z of sides) b.box('metal', STEEL, [3.0, 0.08, 0.08], [0, y, z * 0.95], { bevel: 0.02 });
    bars(9, (f) => {
      for (const z of sides) b.box('metal', STEEL, [0.05, 1.7, 0.05], [-1.5 + 3 * f, 2.4, z * 0.95], { bevel: 0 });
      b.box('metal', STEEL, [0.05, 0.05, 1.9], [-1.5 + 3 * f, 1.6, 0], { bevel: 0 });
    });
    bars(6, (f) => {
      for (const x of sides) b.box('metal', STEEL, [0.05, 1.7, 0.05], [x * 1.5, 2.4, -0.95 + 1.9 * f], { bevel: 0 });
    });
    b.geo('gloss', '#e5342b', tube(0.1, 0.1, 2.2, 12), [-1.95, 3.5, 0], FLAT);
    for (const z of sides) b.box('metal', IRON, [2.6, 0.1, 0.1], [0, 0.7, z * 0.8], { roll: 0.06, bevel: 0.02 });
    for (const [x, z] of corners) b.geo('plain', INK, tube(0.26, 0.26, 0.16, 16), [x * 1.2, 0.28, z * 0.8], FLAT);
  }),
  tent: built((b, { tint = '#ff9a3c' }) => {
    for (const s of sides) b.box('fabric', tint, [0.1, 4.6, 5], [s * 1.35, 1.75, 0], { roll: s * 0.66, bevel: 0.02 });
    b.geo('fabric', '#c96a1e', wedge(5, 3.5, 0.08), [0, 0, -2.4]);
    b.geo('plain', '#3a2416', wedge(2.6, 2.6, 0.08), [0, 0, 2.3]);
    b.geo('fabric', tint, wedge(5, 3.5, 0.06), [0, 0, 2.2]);
  }),
  baby: built((b, { tint = '#8fd0ff' }) => {
    const skin = '#f3c79e';
    b.geo('fabric', tint, round(1.1, 1.05, 0.9, 0.3), [0, 0.85, 0]);
    b.geo('fabric', '#ffffff', round(1.2, 0.5, 1, 0.2), [0, 0.4, 0]);
    b.geo('skin', skin, round(1.45, 1.3, 1.3, 0.48), [0, 1.95, 0.05]);
    eyes(b, [0, 2.0, 0.69], 0.32, 0.13);
    b.geo('plain', '#ff6f8f', tube(0.22, 0.22, 0.08, 18), [0, 1.62, 0.74], FLAT);
    b.geo('plain', '#ffffff', ring(0.12, 0.035, 16), [0, 1.62, 0.84]);
    b.geo('hair', '#6b4630', new THREE.TorusGeometry(0.17, 0.06, 8, 14, PI * 1.4), [0, 2.68, 0.1]);
    for (const s of sides) {
      b.geo('skin', skin, ball(0.16, 12), [s * 0.75, 1.9, 0]);
      b.geo('plain', '#ff9aae', ball(0.13, 12), [s * 0.52, 1.72, 0.66], { size: [1, 0.7, 0.2] });
      b.geo('skin', skin, round(0.34, 0.8, 0.34, 0.15), [s * 0.7, 1.0, 0.22], { roll: s * 0.5, tilt: -0.4 });
      b.geo('skin', skin, round(0.42, 0.42, 0.95, 0.18), [s * 0.34, 0.26, 0.62]);
    }
  }),
  ghost: built((b) => {
    b.geo('plaster', '#ffffff', round(2, 4.2, 1.6, 0.76), [0, 2.9, 0]);
    for (let i = 0; i < 5; i += 1)
      b.geo('plaster', '#ffffff', ball(0.32, 12), [(i - 2) * 0.42, 0.86, 0.3 * (i % 2)], { size: [1, 1.5, 1] });
    for (const s of sides) {
      b.geo('plain', INK, ball(0.2, 14), [s * 0.36, 3.9, 0.78], { size: [1, 1.5, 0.4] });
      b.geo('plaster', '#ffffff', round(0.5, 1.1, 0.5, 0.24), [s * 1.1, 3.0, 0.3], { roll: s * 0.9 });
    }
    b.geo('plain', INK, ball(0.2, 14), [0, 3.2, 0.8], { size: [1, 1.7, 0.4] });
  }),
  mirror: built((b) => {
    b.geo('metal', GOLD, round(2.5, 4.8, 0.3, 0.14), [0, 2.9, 0]);
    b.geo('gloss', '#cfe6f5', round(2.1, 4.4, 0.32, 0.1), [0, 2.9, 0.02]);
    for (const x of [-0.4, 0.1]) b.box('plain', '#ffffff', [0.12, 3, 0.02], [x, 3, 0.19], { roll: -0.5, bevel: 0 });
    for (const s of sides) b.box('metal', GOLD, [0.3, 0.5, 1.2], [s * 0.9, 0.25, 0], { bevel: 0.06 });
  }),
  teddy: built((b, { tint = '#b97a45' }) => {
    b.geo('fabric', tint, round(1.5, 1.5, 1.1, 0.5), [0, 1.0, 0]);
    b.geo('fabric', '#ecd0a6', round(0.9, 0.95, 0.2, 0.1), [0, 0.98, 0.5]);
    b.geo('fabric', tint, round(1.4, 1.25, 1.15, 0.5), [0, 2.2, 0.05]);
    b.geo('fabric', '#ecd0a6', ball(0.36, 16), [0, 2.0, 0.6], { size: [1, 0.8, 0.6] });
    b.geo('plain', INK, ball(0.12, 10), [0, 2.12, 0.82], { size: [1.3, 0.8, 0.6] });
    eyes(b, [0, 2.42, 0.62], 0.32, 0.1);
    b.geo('fabric', '#e5342b', bar(0.7, 0.3, 0.2, { bevel: 0.06, rings: 2 }), [0, 1.56, 0.56]);
    for (const s of sides) {
      b.geo('fabric', tint, ball(0.32, 14), [s * 0.58, 2.8, 0]);
      b.geo('fabric', '#ecd0a6', ball(0.18, 12), [s * 0.58, 2.8, 0.2]);
      b.geo('fabric', tint, round(0.5, 1, 0.5, 0.22), [s * 0.92, 1.2, 0.2], { roll: s * 0.6 });
      b.geo('fabric', tint, round(0.6, 0.6, 1, 0.26), [s * 0.45, 0.32, 0.5]);
      b.geo('fabric', '#ecd0a6', ball(0.2, 12), [s * 0.45, 0.32, 1.0], { size: [1, 1, 0.3] });
    }
  }),
  present: built((b, { tint = '#e5342b' }) => {
    b.geo('gloss', tint, round(2, 1.7, 2, 0.08), [0, 0.85, 0]);
    b.geo('gloss', tint, round(2.2, 0.44, 2.2, 0.08), [0, 1.72, 0]);
    b.box('gloss', GOLD, [0.4, 1.98, 2.24], [0, 0.98, 0], { bevel: 0.02 });
    b.box('gloss', GOLD, [2.24, 1.98, 0.4], [0, 0.98, 0], { bevel: 0.02 });
    for (const s of sides) b.geo('gloss', GOLD, ring(0.36, 0.12, 18), [s * 0.36, 2.26, 0], { roll: s * -0.5 });
    b.geo('gloss', GOLD, ball(0.2, 12), [0, 2.06, 0]);
  }),
  bomb: built((b) => {
    b.geo('gloss', '#23262e', ball(1.1, 28), [0, 1.1, 0]);
    b.geo('metal', IRON, tube(0.34, 0.34, 0.34, 18), [0, 2.25, 0]);
    b.geo('fabric', '#e9dab0', new THREE.TorusGeometry(0.42, 0.06, 8, 16, PI * 0.8), [0.42, 2.44, 0], { roll: 0.4 });
    b.geo('glow', '#ffb52e', ball(0.2, 10), [0.82, 2.72, 0]);
    b.geo('glow', '#fff3c4', ball(0.1, 10), [0.82, 2.72, 0.14]);
  }),
};

// A law on a post, for whatever is not allowed any more. text: what it is about, and the line through it does the rest.
LARGE.nosign = built((b, { text = 'FUN' }, g) => {
  b.box('metal', IRON, [0.24, 5.4, 0.2], [0, 2.7, -0.12], { bevel: 0.03 });
  b.geo('plain', '#d8261c', round(3.7, 2.9, 0.12, 0.05), [0, 4.3, 0]);
  b.geo('plain', '#ffffff', round(3.36, 2.56, 0.14, 0.04), [0, 4.3, 0.01]);
  sign(g, 'NO', [2.4, 1.05], [0, 4.94, 0.085], { ink: '#d8261c', pad: 0 });
  sign(g, text, [3.1, 1.15], [0, 3.76, 0.085], { ink: INK, pad: 0.02 });
});

// ---------- In a hand. They are a little too large, like everything in a cartoon ----------
const SMALL = {
  shaker: built((b, { tint = '#2f323b', letter = 'P' }, g) => {
    b.geo('gloss', tint, tube(0.24, 0.32, 0.8, 20), [0, 0.4, 0]);
    b.geo('metal', STEEL, tube(0.2, 0.26, 0.2, 20), [0, 0.88, 0]);
    b.geo('metal', STEEL, ball(0.2, 16), [0, 0.96, 0], { size: [1, 0.6, 1] });
    sign(g, letter, [0.34, 0.34], [0, 0.42, 0.29], { ink: tint === '#2f323b' ? '#ffffff' : INK, pad: 0 });
  }),
  burger: built((b) => {
    b.geo('plaster', '#d99a4c', tube(0.5, 0.46, 0.16, 26), [0, 0.09, 0]);
    b.geo('leaf', '#7fc052', tube(0.57, 0.57, 0.07, 14), [0, 0.2, 0]);
    b.geo('plaster', '#6b3a22', tube(0.5, 0.5, 0.16, 26), [0, 0.31, 0]);
    b.box('plain', '#ffd34d', [0.86, 0.05, 0.86], [0, 0.41, 0], { turn: 0.5, bevel: 0 });
    b.geo('plaster', '#d99a4c', ball(0.52, 24), [0, 0.42, 0], { size: [1, 0.74, 1] });
    for (let i = 0; i < 12; i += 1)
      b.geo('plain', '#fff3dc', ball(0.035, 6), [0.33 * sin(i * 2.4), 0.72 - 0.05 * (i % 2), 0.33 * cos(i * 2.4)], { size: [1, 0.6, 1.5] });
  }),
  donut: built((b) => {
    b.geo('plaster', '#d99a4c', ring(0.34, 0.2, 30), [0, 0.55, 0]);
    b.geo('gloss', '#ff8fc0', ring(0.34, 0.185, 30), [0, 0.55, 0.05]);
    for (let i = 0; i < 16; i += 1)
      b.box(
        'plain',
        ['#ffd23f', '#ffffff', '#3aa0ff'][i % 3],
        [0.03, 0.11, 0.03],
        [0.34 * sin(i * 2.4), 0.55 + 0.34 * cos(i * 2.4), 0.235],
        { roll: i, bevel: 0 },
      );
  }),
  cookie: built((b) => {
    b.geo('plaster', '#cf9a56', tube(0.5, 0.5, 0.14, 26), [0, 0.5, 0], FLAT);
    for (let i = 0; i < 9; i += 1)
      b.geo('plain', '#4a2a1a', ball(0.07, 8), [0.12 * Math.sqrt(i) * sin(i * 2.4), 0.5 + 0.12 * Math.sqrt(i) * cos(i * 2.4), 0.08]);
  }),
  icecream: built((b) => {
    b.geo('plaster', '#d9a45c', new THREE.ConeGeometry(0.3, 0.9, 18), [0, 0.45, 0], { tilt: PI });
    for (const [x, y, c] of [
      [-0.17, 1.02, '#ff9ac2'],
      [0.17, 1.02, '#fff3dc'],
      [0, 1.32, '#8a5a34'],
    ])
      b.geo('gloss', c, ball(0.28, 16), [x, y, 0]);
    b.geo('gloss', '#e5342b', ball(0.1, 12), [0, 1.62, 0]);
  }),
  banana: built((b) => {
    for (const s of [-0.16, 0, 0.16]) {
      b.geo('gloss', '#ffd93b', new THREE.TorusGeometry(0.56, 0.12, 10, 18, PI * 0.72), [0.1, 0.9, s], { roll: -2.4, turn: s * 1.4 });
    }
    for (const s of [-0.16, 0, 0.16]) b.geo('plain', '#6b4630', ball(0.1, 8), [0.65, 1.0, s * 0.4]);
  }),
  apple: built((b) => {
    b.geo('gloss', '#e5342b', ball(0.42, 22), [0, 0.42, 0], { size: [1, 0.92, 1] });
    b.geo('wood', '#6b4630', tube(0.03, 0.03, 0.26, 8), [0, 0.88, 0], { roll: 0.2 });
    b.geo('leaf', '#5fb04a', ball(0.15, 10), [0.17, 0.93, 0], { size: [1.3, 0.25, 0.7], roll: 0.4 });
  }),
  egg: built((b) => b.geo('plaster', '#fff6e8', ball(0.42, 24), [0, 0.52, 0], { size: [0.94, 1.26, 0.94] })),
  cheese: built((b) => {
    b.geo('gloss', '#ffd23f', new THREE.CylinderGeometry(0.9, 0.9, 0.56, 24, 1, false, -0.42, 0.84), [0, 0.28, -0.5]);
    for (const [x, y, r] of [
      [-0.14, 0.36, 0.1],
      [0.16, 0.2, 0.08],
      [0.05, 0.42, 0.06],
    ])
      b.geo('plain', '#e0a81f', ball(r, 12), [x, y, 0.4], { size: [1, 1, 0.3] });
  }),
  loaf: built((b) => {
    b.geo('plaster', '#c9853c', round(1.3, 0.6, 0.6, 0.26), [0, 0.32, 0]);
    for (let i = 0; i < 4; i += 1) b.geo('plaster', '#f0cd8f', round(0.08, 0.1, 0.5, 0.04), [(i - 1.5) * 0.3, 0.6, 0], { turn: 0.5 });
  }),
  fish: built((b) => {
    b.geo('gloss', '#5aa0d8', ball(0.42, 20), [0, 0.5, 0], { size: [1.5, 0.86, 0.5] });
    b.geo('gloss', '#3f7fb8', new THREE.ConeGeometry(0.36, 0.5, 4), [-0.66, 0.5, 0], { roll: -PI / 2, size: [1, 1, 0.3] });
    b.geo('gloss', '#3f7fb8', new THREE.ConeGeometry(0.2, 0.36, 4), [0, 0.92, 0], { size: [1.3, 1, 0.3] });
    b.geo('plain', '#ffffff', ball(0.11, 12), [0.36, 0.58, 0.17]);
    b.geo('plain', INK, ball(0.055, 10), [0.38, 0.58, 0.26]);
  }),
  milk: built((b, _, g) => {
    b.geo('plain', '#ffffff', round(0.62, 0.9, 0.62, 0.04), [0, 0.45, 0]);
    b.geo('plain', '#3aa0ff', wedge(0.62, 0.34, 0.62), [0, 0.9, -0.31]);
    b.box('plain', '#ffffff', [0.62, 0.14, 0.06], [0, 1.28, 0], { bevel: 0 });
    sign(g, 'MILK', [0.56, 0.24], [0, 0.5, 0.316], { ink: '#2a6fc0', pad: 0 });
  }),
  pills: built((b, _, g) => {
    b.geo('glass', '#ff9a3c', tube(0.28, 0.28, 0.72, 20), [0, 0.36, 0]);
    b.geo('plain', '#ffffff', tube(0.31, 0.31, 0.2, 20), [0, 0.82, 0]);
    b.geo('plain', '#ffffff', tube(0.285, 0.285, 0.36, 20), [0, 0.36, 0]);
    sign(g, 'Rx', [0.34, 0.26], [0, 0.36, 0.29], { ink: '#d23b32', pad: 0 });
  }),
  candle: built((b) => {
    b.geo('plaster', '#fff3dc', tube(0.16, 0.16, 0.8, 18), [0, 0.48, 0]);
    b.geo('metal', GOLD, tube(0.34, 0.3, 0.1, 20), [0, 0.06, 0]);
    b.geo('glow', '#ffb52e', ball(0.12, 12), [0, 1.04, 0], { size: [0.8, 1.6, 0.8] });
  }),
  key: built((b) => {
    b.geo('metal', GOLD, ring(0.24, 0.08, 22), [0, 1.1, 0]);
    b.geo('metal', GOLD, tube(0.07, 0.07, 0.9, 12), [0, 0.44, 0]);
    for (const y of [0.08, 0.28]) b.box('metal', GOLD, [0.26, 0.11, 0.1], [0.15, y, 0], { bevel: 0.02 });
  }),
  letter: built((b) => {
    b.box('plain', '#fffdf6', [1.3, 0.86, 0.05], [0, 0.43, 0], { bevel: 0.01 });
    for (const s of sides) b.box('plain', '#cfc8b6', [0.76, 0.03, 0.02], [s * 0.32, 0.6, 0.03], { roll: s * 0.56, bevel: 0 });
    b.geo('gloss', '#d23b32', ball(0.13, 14), [0, 0.42, 0.04], { size: [1, 1, 0.4] });
  }),
  book: built((b, { text = '' }, g) => {
    b.geo('leather', '#a3282a', round(0.96, 1.24, 0.3, 0.05), [0, 0.62, 0]);
    b.box('plain', '#fffdf6', [0.9, 1.14, 0.2], [0.05, 0.62, 0], { bevel: 0 });
    b.box('metal', GOLD, [0.7, 0.05, 0.02], [-0.02, 0.98, 0.155], { bevel: 0 });
    b.box('metal', GOLD, [0.7, 0.05, 0.02], [-0.02, 0.3, 0.155], { bevel: 0 });
    if (text) sign(g, text, [0.8, 0.44], [-0.02, 0.66, 0.158], { ink: GOLD, pad: 0 });
  }),
  // For whoever is too small to see over the wheel.
  'lying-book': built((b, { tint = '#a3282a' }) => {
    b.geo('leather', tint, round(1.2, 0.2, 0.94, 0.04), [0, 0.1, 0]);
    b.box('plain', '#fffdf6', [1.1, 0.13, 0.9], [0.06, 0.1, 0.03], { bevel: 0 });
  }),
  trophy: built((b) => {
    b.geo('wood', '#4a2a1a', round(0.6, 0.24, 0.6, 0.05), [0, 0.12, 0]);
    b.geo('metal', GOLD, tube(0.08, 0.16, 0.4, 14), [0, 0.42, 0]);
    b.geo('metal', GOLD, tube(0.42, 0.16, 0.62, 26), [0, 0.92, 0]);
    b.geo('metal', GOLD, tube(0.45, 0.45, 0.06, 26), [0, 1.24, 0]);
    for (const s of sides) b.geo('metal', GOLD, ring(0.2, 0.05, 16), [s * 0.46, 0.98, 0]);
  }),
  medal: built((b) => {
    for (const s of sides)
      b.box('fabric', s < 0 ? '#2a6fc0' : '#d23b32', [0.2, 0.7, 0.03], [s * 0.16, 1.0, 0], { roll: s * 0.4, bevel: 0 });
    b.geo('metal', GOLD, tube(0.36, 0.36, 0.09, 26), [0, 0.42, 0.02], FLAT);
    b.geo('metal', '#e0a81f', ring(0.29, 0.03, 26), [0, 0.42, 0.07]);
  }),
  gold: built((b) => {
    for (const [x, y] of [
      [-0.32, 0.13],
      [0.32, 0.13],
      [0, 0.4],
    ])
      b.geo('metal', GOLD, round(0.58, 0.26, 1, 0.05), [x, y, 0]);
  }),
  diamond: built((b) => {
    b.geo('gloss', '#8fe3ff', new THREE.CylinderGeometry(0.32, 0.52, 0.24, 8), [0, 0.78, 0]);
    b.geo('gloss', '#5fc8f0', new THREE.ConeGeometry(0.52, 0.66, 8), [0, 0.33, 0], { tilt: PI });
    b.geo('glow', '#ffffff', ball(0.06, 8), [-0.2, 0.86, 0.34]);
  }),
  jewel: built((b) => {
    b.geo('metal', GOLD, ring(0.32, 0.06, 28), [0, 0.36, 0]);
    b.geo('gloss', '#8fe3ff', new THREE.OctahedronGeometry(0.24), [0, 0.86, 0]);
  }),
  alarmclock: built((b) => {
    b.geo('gloss', '#e5342b', tube(0.52, 0.52, 0.34, 28), [0, 0.62, 0], FLAT);
    b.geo('plain', '#ffffff', tube(0.43, 0.43, 0.02, 28), [0, 0.62, 0.18], FLAT);
    b.box('plain', INK, [0.05, 0.32, 0.02], [0, 0.76, 0.2], { bevel: 0 });
    b.box('plain', INK, [0.22, 0.05, 0.02], [0.1, 0.62, 0.2], { bevel: 0 });
    for (const s of sides) {
      b.geo('metal', GOLD, ball(0.2, 14), [s * 0.32, 1.14, 0], { size: [1, 0.7, 1] });
      b.geo('metal', IRON, tube(0.05, 0.05, 0.3, 8), [s * 0.3, 0.12, 0], { roll: s * 0.4 });
    }
  }),
  hammer: built((b) => {
    b.geo('wood', '#c98d54', tube(0.07, 0.09, 1.3, 12), [0, 0.65, 0]);
    b.geo('metal', '#6d747f', round(0.8, 0.32, 0.32, 0.05), [0, 1.34, 0]);
  }),
  sword: built((b) => {
    b.geo('leather', '#4a2a1a', tube(0.08, 0.08, 0.5, 12), [0, 0.25, 0]);
    b.geo('metal', GOLD, round(0.8, 0.12, 0.2, 0.05), [0, 0.54, 0]);
    b.box('metal', '#e6ebf2', [0.24, 2.1, 0.07], [0, 1.62, 0], { bevel: 0.03 });
    b.geo('metal', '#e6ebf2', new THREE.ConeGeometry(0.17, 0.36, 4), [0, 2.82, 0], { size: [0.98, 1, 0.3] });
  }),
  guitar: built((b) => {
    b.geo('wood', '#c9762e', tube(0.56, 0.56, 0.26, 26), [0, 0.56, 0], FLAT);
    b.geo('wood', '#c9762e', tube(0.42, 0.42, 0.26, 26), [0, 1.18, 0], FLAT);
    b.geo('plain', INK, tube(0.18, 0.18, 0.02, 20), [0, 0.98, 0.14], FLAT);
    b.box('wood', '#4a2a1a', [0.18, 1.7, 0.1], [0, 2.1, 0.12], { bevel: 0.02 });
    b.box('wood', '#4a2a1a', [0.34, 0.42, 0.1], [0, 3.1, 0.1], { bevel: 0.03 });
    b.box('wood', '#4a2a1a', [0.4, 0.09, 0.05], [0, 0.42, 0.15], { bevel: 0.01 });
    for (const s of [-0.05, 0, 0.05]) b.box('metal', '#f4f6f8', [0.012, 2.6, 0.01], [s, 1.7, 0.19], { bevel: 0 });
  }),
  pillow: built((b) => b.geo('fabric', '#ffffff', round(1.5, 0.95, 0.5, 0.24), [0, 0.5, 0])),
  sock: built((b, { tint = '#e5483b' }) => {
    b.geo('knit', tint, round(0.42, 0.95, 0.36, 0.14), [0, 0.8, 0]);
    b.geo('knit', tint, round(0.8, 0.4, 0.38, 0.17), [0.18, 0.24, 0]);
    for (const y of [1.2, 1.02]) b.geo('knit', '#ffffff', round(0.46, 0.1, 0.4, 0.04), [0, y, 0]);
    b.geo('knit', '#ffffff', round(0.24, 0.36, 0.4, 0.12), [0.48, 0.23, 0]);
  }),
  shoe: built((b, { tint = '#e5342b' }) => {
    b.geo('fabric', tint, round(1.1, 0.42, 0.46, 0.18), [0.08, 0.36, 0]);
    b.geo('fabric', tint, round(0.52, 0.5, 0.44, 0.14), [-0.22, 0.6, 0]);
    b.geo('plain', '#ffffff', round(1.2, 0.17, 0.52, 0.07), [0.08, 0.1, 0]);
    for (let i = 0; i < 3; i += 1) b.box('plain', '#ffffff', [0.05, 0.05, 0.4], [0.08 + i * 0.14, 0.62 - i * 0.05, 0], { bevel: 0 });
  }),
  remote: built((b) => {
    b.geo('plain', '#2a2d36', round(0.36, 1.16, 0.16, 0.06), [0, 0.58, 0]);
    b.geo('plain', '#e5342b', tube(0.07, 0.07, 0.04, 12), [0, 1.0, 0.09], FLAT);
    for (let i = 0; i < 9; i += 1)
      b.box('plain', '#aab2be', [0.07, 0.07, 0.03], [((i % 3) - 1) * 0.1, 0.72 - Math.floor(i / 3) * 0.13, 0.085], { bevel: 0.01 });
  }),
  flower: built((b, { tint = '#ff6fa8' }) => {
    b.geo('leaf', '#4fa35a', tube(0.045, 0.045, 1.1, 10), [0, 0.55, 0]);
    for (const s of sides) b.geo('leaf', '#5fb04a', ball(0.2, 10), [s * 0.18, 0.4, 0], { size: [1, 0.25, 0.5], roll: s * 0.6 });
    for (let i = 0; i < 7; i += 1)
      b.geo('plain', tint, ball(0.2, 12), [0.27 * sin((i / 7) * TAU), 1.24 + 0.27 * cos((i / 7) * TAU), 0], { size: [1, 1, 0.4] });
    b.geo('plain', '#ffd23f', ball(0.17, 14), [0, 1.24, 0.07], { size: [1, 1, 0.5] });
  }),
  rock: built((b) => {
    b.geo('concrete', '#8d9299', round(1, 0.74, 0.86, 0.26), [0, 0.38, 0], { turn: 0.4 });
    b.geo('concrete', '#9aa0a8', round(0.56, 0.4, 0.5, 0.16), [0.3, 0.22, 0.32], { turn: 1 });
  }),
  toothbrush: built((b) => {
    b.geo('gloss', '#3aa0ff', round(0.17, 1.7, 0.13, 0.05), [0, 0.85, 0]);
    for (let i = 0; i < 6; i += 1)
      b.box('plain', i % 2 ? '#ffffff' : '#9fe0ff', [0.16, 0.07, 0.24], [0, 1.3 + i * 0.07, 0.16], { bevel: 0.01 });
  }),
  soap: built((b) => {
    b.geo('gloss', '#ff9ac2', round(0.9, 0.36, 0.6, 0.16), [0, 0.2, 0]);
    for (let i = 0; i < 8; i += 1)
      b.geo('gloss', '#ffffff', ball(0.1 + 0.08 * hash(i), 12), [(i - 3.5) * 0.12, 0.42 + 0.1 * hash(i + 8), 0.16 * sin(i * 2)]);
  }),
  paperroll: built((b) => {
    b.geo('plaster', '#ffffff', tube(0.42, 0.42, 0.72, 26), [0, 0.4, 0]);
    b.geo('plain', '#b98a5a', tube(0.15, 0.15, 0.74, 18), [0, 0.4, 0]);
    b.box('plaster', '#ffffff', [0.03, 0.9, 0.7], [0.42, 0.1, 0], { turn: PI / 2, bevel: 0 });
  }),
  magnet: built((b) => {
    b.geo('gloss', '#e5342b', new THREE.TorusGeometry(0.4, 0.15, 12, 24, PI), [0, 0.4, 0], { roll: PI });
    for (const s of sides) {
      b.geo('gloss', '#e5342b', tube(0.15, 0.15, 0.4, 14), [s * 0.4, 0.6, 0]);
      b.geo('metal', '#ffffff', tube(0.155, 0.155, 0.24, 14), [s * 0.4, 0.9, 0]);
    }
  }),
  drumstick: built((b) => {
    b.geo('gloss', '#b9692e', ball(0.4, 20), [0, 0.92, 0], { size: [0.94, 1.16, 0.94] });
    b.geo('plain', CREAM, tube(0.08, 0.08, 0.6, 12), [0, 0.3, 0]);
    for (const s of sides) b.geo('plain', CREAM, ball(0.11, 10), [s * 0.08, 0.04, 0]);
  }),
  bell: built((b) => {
    b.geo('metal', GOLD, tube(0.2, 0.46, 0.66, 24), [0, 0.42, 0]);
    b.geo('metal', GOLD, ring(0.46, 0.05, 24), [0, 0.1, 0], FLAT);
    b.geo('wood', '#6b4630', tube(0.09, 0.09, 0.5, 12), [0, 1.0, 0]);
    b.geo('metal', IRON, ball(0.12, 12), [0, 0.04, 0]);
  }),
};

// ---------- On a head ----------
const RIM = 1.02; // where a hat begins, counted from the middle of the neck
const LOWER = (b) =>
  Object.fromEntries(
    ['box', 'geo'].map((part) => [part, (on, tint, what, [x, y, z], more) => b[part](on, tint, what, [x, y - RIM, z], more)]),
  );
const TINT = { crown: '#f2c23a', hard: '#ffb52e', party: '#e5483b', nightcap: '#5a7fd0' };
const WORN = {
  // hat: any hat from people.js, for somebody who gets one in the middle of a shot.
  hat: built((b, { hat = 'crown', tint = TINT[hat] || '#3f6fd1' }) => HATS[hat](LOWER(b), tint)),
  bucket: built((b) => {
    b.geo('metal', STEEL, tube(0.66, 0.98, 1.5, 28), [0, 0.1, 0]);
    b.geo('metal', IRON, ring(0.98, 0.06, 30), [0, -0.64, 0], FLAT);
  }),
  wig: built((b, { tint = '#ff6fc8' }) => {
    for (let i = 0; i < 30; i += 1) {
      const [a, up] = [i * 2.4, i / 30];
      b.geo('hair', tint, ball(0.42 + 0.1 * hash(i), 12), [
        sin(a) * 0.86 * (1 - up * 0.7),
        0.1 + up * 0.9,
        cos(a) * 0.8 * (1 - up * 0.7) - 0.16,
      ]);
    }
  }),
};

export const STOCK = { ...LARGE, ...SMALL, ...WORN };
// How they sit in a hand: [place next to the hand, how it is tipped].
export const STOCK_GRIP = {
  ...Object.fromEntries(Object.keys(SMALL).map((kind) => [kind, [[0, -0.06, 0.32]]])),
  ...Object.fromEntries(Object.keys(LARGE).map((kind) => [kind, [[0, 0.1, 0.5]]])),
  letter: [
    [0, -0.1, 0.3],
    [-0.2, 0, 0],
  ],
  hammer: [[0, -0.3, 0.1]],
  sword: [[0, -0.25, 0.1]],
  guitar: [[0, -0.7, 0.4]],
  key: [[0, 0, 0.24]],
  toothbrush: [[0, -0.5, 0.2]],
  flower: [[0, -0.2, 0.16]],
  hat: [[0, 0.2, 0.3]],
  bucket: [[0, 0.6, 0.4]],
  wig: [[0, 0.1, 0.4]],
};
