// Things people carry, sit on, eat, throw or trip over. thing('sandwich') always gives the same sandwich, standing upright on y = 0.
import * as THREE from 'three';
import { Batch, add, ball, clamp, dice, drift, group, hash, mix, paint, pick, place, ring, sign, smooth, spring, tube } from './kit.js';
import { Face, feeling, talking } from './faces.js';
import { bar, lock, round } from './people.js';
import { PROPS, PROP_GRIP } from './props.js';
import { STOCK, STOCK_GRIP } from './stock.js';

const TAU = Math.PI * 2;
// A ticket from the police, or any other bit of paper with a few big words on it.
function fine(parent, text) {
  const p = new Batch();
  p.box('plain', '#ffe9a8', [0.98, 0.9, 0.03], [0, 0, 0], { bevel: 0 });
  p.build(parent);
  for (const e of [0, 1]) {
    const side = group(parent);
    side.rotation.y = e * Math.PI;
    sign(side, text, [0.86, 0.74], [0, 0, 0.03], { ink: '#d23b32', pad: 0.02 });
  }
}

const make = {
  ...PROPS,
  ...STOCK,
  // Breakfast for the way down.
  cereal(g) {
    const b = new Batch();
    b.geo('gloss', '#e5483b', tube(0.44, 0.24, 0.32, 28), [0, 0.16, 0]);
    b.geo('gloss', '#ffffff', tube(0.452, 0.43, 0.07, 28), [0, 0.3, 0]);
    b.geo('plain', '#fffaf0', tube(0.39, 0.39, 0.02, 28), [0, 0.3, 0]);
    for (let i = 0; i < 13; i += 1) {
      const a = i * 2.4;
      const d = 0.33 * Math.sqrt((i + 0.4) / 13);
      b.geo(
        'plaster',
        pick(['#e8a63c', '#d98a3a', '#ff7f9e', '#7fc9e8'], hash(i)),
        ring(0.062, 0.03, 12),
        [Math.cos(a) * d, 0.335 + 0.02 * hash(i + 4), Math.sin(a) * d],
        { tilt: Math.PI / 2 + (hash(i) - 0.5) * 0.7 },
      );
    }
    b.build(g);
  },
  spoon(g) {
    const b = new Batch();
    b.geo('metal', '#dfe3ea', ball(0.12, 14), [0, 0.52, 0.02], { size: [0.8, 1.15, 0.36] });
    b.box('metal', '#dfe3ea', [0.05, 0.5, 0.035], [0, 0.18, 0]);
    b.build(g);
  },
  cloud(g, o) {
    const r = dice((o.seed || 1) * 19);
    const b = new Batch();
    for (let i = 0; i < 7; i += 1) {
      const s = 1.7 + 1.5 * r();
      b.geo('plain', '#ffffff', round(s * 1.7, s * 0.8, s * 1.15, 0.32, 4), [
        (i - 3) * 1.15,
        (r() - 0.35) * 0.9 + (i > 1 && i < 5 ? 0.8 : 0),
        (r() - 0.5) * 1.5,
      ]);
    }
    b.build(g, { cast: false });
  },
  snail(g, o) {
    // ticket: what is written on it. ticketAt: the moment it lands on the shell (it is there from the start without one).
    if (o.ticket) {
      const papers = [-1, 1].map((e) => {
        const t = group(g, e * 0.82, 0.98, -0.2);
        t.rotation.set(0, (e * Math.PI) / 2, e * 0.07);
        fine(t, o.ticket);
        return t;
      });
      const big = g.scale.x;
      if (o.ticketAt !== undefined)
        g.userData.live = (t, k) => {
          const d = k - o.ticketAt;
          papers.forEach((p) => {
            p.visible = d >= 0;
            p.scale.setScalar(1 + 0.5 * Math.exp(-Math.max(0, d) * 22));
          });
          const hit = d > 0 ? Math.exp(-d * 8) * Math.cos(d * 30) : 0;
          g.scale.set(big * (1 + 0.09 * hit), big * (1 - 0.14 * hit), big * (1 + 0.09 * hit));
        };
    }
    const b = new Batch();
    b.geo('skin', '#d9a86a', bar(0.62, 0.34, 2.2, { bevel: 0.12, rings: 3 }), [0, 0.17, 0.1]);
    b.geo('skin', '#d9a86a', bar(0.56, 0.96, 0.56, { bevel: 0.16, rings: 4 }), [0, 0.6, 1.02], { tilt: 0.22 });
    b.geo('gloss', '#c4553a', ball(0.74, 28), [0, 0.86, -0.22], { size: [0.68, 1, 1] });
    for (const [i, q] of [0.62, 0.44, 0.27, 0.12].entries())
      for (const e of [-1, 1])
        b.geo('gloss', i % 2 ? '#c4553a' : '#f2b05c', ring(q, 0.075, 30), [e * (0.32 + i * 0.075), 0.88, -0.22], { turn: Math.PI / 2 });
    for (const e of [-1, 1]) {
      b.geo('skin', '#d9a86a', tube(0.05, 0.065, 0.56, 10), [e * 0.17, 1.28, 1.2], { roll: e * -0.2 });
      b.geo('plain', '#ffffff', ball(0.17, 16), [e * 0.24, 1.62, 1.22]);
      b.geo('plain', '#1d1822', ball(0.085, 12), [e * 0.24, 1.66, 1.36]);
      b.box('plain', '#4a2f22', [0.26, 0.05, 0.05], [e * 0.24, 1.83, 1.33], { roll: e * -0.45 });
    }
    b.geo('plain', '#4a2029', ball(0.075, 12), [0, 0.62, 1.37], { size: [1.3, 1, 0.4] });
    b.build(g);
  },
  speedsign(g, o) {
    const b = new Batch();
    b.box('metal', '#8b929e', [0.2, 3.4, 0.2], [0, 1.7, 0]);
    b.box('plain', '#17191f', [2.7, 2.1, 0.26], [0, 4.1, 0.04], { bevel: 0.06 });
    b.box('metal', '#f2b01e', [2.86, 0.12, 0.3], [0, 5.18, 0.04]);
    b.build(g);
    sign(g, 'YOUR SPEED', [2.3, 0.36], [0, 4.78, 0.19], { ink: '#ffffff', pad: 0.02, lit: 1.4 });
    sign(g, o.text || '1', [2.3, 1.2], [0, 3.98, 0.19], { ink: o.ink || '#ff5a3c', pad: 0.02, lit: 2.2 });
  },
  clipboard(g) {
    const b = new Batch();
    b.box('wood', '#a5683c', [0.86, 1.12, 0.06], [0, 0.56, 0]);
    b.box('plain', '#fdfbf3', [0.74, 0.96, 0.02], [0, 0.52, 0.045], { bevel: 0 });
    b.box('metal', '#c9ced6', [0.34, 0.14, 0.08], [0, 1.06, 0.04]);
    for (let i = 0; i < 6; i += 1) {
      b.box('plain', '#23262e', [0.44, 0.03, 0.01], [0.08, 0.86 - i * 0.13, 0.058], { bevel: 0 });
      b.box('plain', i < 4 ? '#e5483b' : '#c9ccd2', [0.07, 0.07, 0.01], [-0.26, 0.86 - i * 0.13, 0.058], { bevel: 0 });
    }
    b.build(g);
  },
  tickets(g) {
    const b = new Batch();
    b.box('leather', '#1b1e27', [0.46, 0.66, 0.08], [0, 0.33, 0]);
    b.box('plain', '#ffe9a8', [0.4, 0.56, 0.05], [0, 0.31, 0.05], { bevel: 0.005 });
    b.box('plain', '#e5483b', [0.4, 0.1, 0.02], [0, 0.55, 0.08], { bevel: 0 });
    for (let i = 0; i < 3; i += 1) b.box('plain', '#23262e', [0.28, 0.025, 0.01], [0, 0.42 - i * 0.09, 0.08], { bevel: 0 });
    b.build(g);
  },
  ticket(g, o) {
    const b = new Batch();
    b.box('plain', '#ffe9a8', [0.5, 0.8, 0.02], [0, 0.4, 0], { bevel: 0 });
    b.build(g);
    sign(g, o.text || 'TOO\nFAST', [0.44, 0.36], [0, 0.56, 0.02], { ink: '#d23b32', pad: 0.02 });
  },
  pen(g) {
    const b = new Batch();
    b.geo('gloss', '#2f6fb0', tube(0.035, 0.035, 0.4, 10), [0, 0.2, 0]);
    b.geo('metal', '#cfd4dc', new THREE.ConeGeometry(0.035, 0.08, 10), [0, -0.02, 0], { tilt: Math.PI });
    b.build(g);
  },
  cardboard(g, o) {
    const b = new Batch();
    b.box('plaster', '#c79a68', [1.5, 0.98, 0.05], [0, 0.49, 0], { bevel: 0.01 });
    b.box('plaster', '#a87c4e', [1.5, 0.02, 0.06], [0, 0.62, 0], { bevel: 0 });
    b.build(g);
    sign(g, o.text || 'TOLD\nYOU', [1.32, 0.84], [0, 0.49, 0.032], { ink: '#2b2018', pad: 0.04 });
  },
  placard(g, o) {
    const b = new Batch();
    b.box('wood', '#b98a62', [0.12, 2.6, 0.12], [0, 0.6, 0]);
    b.box('plain', o.back || '#ffffff', [1.7, 1.15, 0.07], [0, 2.1, 0.06]);
    b.build(g);
    sign(g, o.text || 'NO', [1.5, 0.98], [0, 2.1, 0.1], { ink: o.ink || '#d23b32', pad: 0.03 });
  },
  stopsign(g) {
    const b = new Batch();
    b.box('wood', '#e9e4d8', [0.14, 1.5, 0.14], [0, 0.2, 0]);
    b.geo('gloss', '#ffffff', tube(0.62, 0.62, 0.07, 8), [0, 1.36, 0], { tilt: Math.PI / 2, roll: 0 });
    b.geo('gloss', '#d8322a', tube(0.55, 0.55, 0.09, 8), [0, 1.36, 0], { tilt: Math.PI / 2 });
    b.build(g);
    for (const s of [1, -1]) sign(g, 'STOP', [0.88, 0.36], [0, 1.36, s * 0.05], { ink: '#ffffff', pad: 0, turn: s < 0 ? Math.PI : 0 });
  },
  phone(g) {
    const b = new Batch();
    b.box('gloss', '#1b1e27', [0.36, 0.7, 0.07], [0, 0.35, 0], { bevel: 0.03 });
    b.box('glow', '#8fc7ff', [0.31, 0.6, 0.01], [0, 0.36, 0.04], { bevel: 0 });
    b.build(g);
  },
  cash(g) {
    const b = new Batch();
    for (let i = 0; i < 5; i += 1)
      b.box('fabric', i % 2 ? '#8fd09a' : '#6fb87c', [0.62, 0.032, 0.32], [(i % 2) * 0.02, 0.02 + i * 0.034, (i % 3) * 0.012], {
        bevel: 0,
        turn: (i % 3) * 0.05,
      });
    b.box('plain', '#fff3dc', [0.16, 0.2, 0.36], [0, 0.09, 0.01], { bevel: 0.01 });
    b.build(g);
  },
  bill(g) {
    const b = new Batch();
    b.box('fabric', '#8fd09a', [0.62, 0.014, 0.3], [0, 0, 0], { bevel: 0 });
    b.box('plain', '#4f9a62', [0.2, 0.018, 0.2], [0, 0, 0], { bevel: 0 });
    b.build(g);
  },
  moneybag(g) {
    const b = new Batch();
    b.geo('fabric', '#d9c08a', round(0.9, 0.86, 0.72, 0.3), [0, 0.43, 0]);
    b.geo('fabric', '#d9c08a', tube(0.3, 0.2, 0.26, 14), [0, 0.96, 0]);
    b.geo('plain', '#8a5b3a', ring(0.2, 0.05, 16), [0, 0.86, 0], { tilt: Math.PI / 2 });
    b.build(g);
    sign(g, '$', [0.5, 0.5], [0, 0.44, 0.365], { ink: '#3f7d4a', pad: 0 });
  },
  cane(g) {
    const b = new Batch();
    b.geo('wood', '#6b4630', tube(0.055, 0.045, 1.9, 12), [0, 0.95, 0]);
    b.geo('wood', '#6b4630', new THREE.TorusGeometry(0.17, 0.055, 10, 16, Math.PI), [0, 1.88, 0.17], { turn: Math.PI / 2 });
    b.geo('plain', '#23262e', tube(0.065, 0.065, 0.09, 12), [0, 0.03, 0]);
    b.build(g);
  },
  cup(g) {
    const b = new Batch();
    b.geo('plain', '#ffffff', tube(0.2, 0.15, 0.44, 18), [0, 0.22, 0]);
    b.geo('plain', '#6b4630', tube(0.205, 0.19, 0.18, 18), [0, 0.22, 0]);
    b.geo('plain', '#23262e', tube(0.215, 0.215, 0.06, 18), [0, 0.46, 0]);
    b.build(g);
  },
  soup(g) {
    const b = new Batch();
    b.geo('gloss', '#e5483b', tube(0.46, 0.26, 0.3, 26), [0, 0.15, 0]);
    b.geo('gloss', '#ff9a3c', tube(0.42, 0.42, 0.02, 26), [0, 0.29, 0]);
    b.build(g);
  },
  sandwich(g) {
    const b = new Batch();
    b.box('plaster', '#e0a85c', [0.7, 0.14, 0.6], [0, 0.07, 0], { bevel: 0.05 });
    b.box('leaf', '#7fc052', [0.78, 0.05, 0.68], [0, 0.17, 0], { turn: 0.1 });
    b.box('plain', '#ffd34d', [0.74, 0.04, 0.64], [0, 0.21, 0], { turn: -0.2 });
    b.box('plain', '#e5483b', [0.6, 0.06, 0.5], [0, 0.26, 0]);
    b.box('plaster', '#d99a4c', [0.72, 0.2, 0.62], [0, 0.38, 0], { bevel: 0.08 });
    b.build(g);
  },
  pizza(g) {
    const b = new Batch();
    b.geo('plaster', '#d99a4c', new THREE.CylinderGeometry(0.8, 0.8, 0.09, 24, 1, false, 0, 0.8), [0, 0.05, -0.4]);
    b.geo('plain', '#ffcf4a', new THREE.CylinderGeometry(0.72, 0.72, 0.1, 24, 1, false, 0.04, 0.72), [0, 0.06, -0.38]);
    for (const [x, z] of [
      [0.2, 0.06],
      [0.34, 0.18],
      [0.16, 0.24],
    ])
      b.geo('plain', '#d23b32', tube(0.08, 0.08, 0.03, 12), [x, 0.12, z - 0.1]);
    b.build(g);
  },
  umbrella(g, o) {
    const b = new Batch();
    const c = o.colour || '#e5483b';
    b.geo('metal', '#8b929e', tube(0.035, 0.035, 2.3, 8), [0, 1.0, 0]);
    const top = new THREE.SphereGeometry(1.35, 16, 5, 0, Math.PI * 2, 0, 1.15);
    b.geo('fabric', c, top, [0, 0.98, 0]);
    b.build(g);
    g.children.forEach((m) => {
      m.material = m.material.clone();
      m.material.side = THREE.DoubleSide;
    });
  },
  balloon(g, o) {
    const b = new Batch();
    b.geo('gloss', o.colour || '#e5483b', ball(0.46, 20), [0, 2.4, 0], { size: [1, 1.18, 1] });
    b.geo('plain', '#f7f3ea', tube(0.012, 0.012, 1.9, 6), [0, 0.95, 0]);
    b.build(g);
  },
  bag(g, o) {
    const b = new Batch();
    b.box('plaster', o.colour || '#e9c48a', [0.8, 0.92, 0.44], [0, 0.46, 0], { bevel: 0.03 });
    for (let i = 0; i < 3; i += 1) b.geo('leaf', '#5fae45', lock(0.2, 0.42, 0.14, 0.6), [-0.2 + i * 0.2, 0.9, 0], { turn: i });
    b.geo('plaster', '#c98a4a', round(0.16, 0.7, 0.16, 0.07, 3), [0.24, 0.95, 0.04], { roll: -0.2 });
    b.build(g);
  },
  newspaper(g) {
    const b = new Batch();
    for (const s of [-1, 1]) b.box('plain', '#ece7da', [0.74, 1, 0.03], [s * 0.36, 0.5, -0.06], { turn: s * 0.24, bevel: 0.01 });
    b.build(g);
    sign(g, 'STILL NO\nRUNNING', [0.56, 0.34], [-0.36, 0.76, 0.0], { ink: '#23262e', pad: 0.02, turn: -0.24 });
  },
  megaphone(g) {
    const b = new Batch();
    b.geo('gloss', '#f4f5f7', new THREE.CylinderGeometry(0.42, 0.13, 0.8, 22), [0, 0.3, 0.3], { tilt: Math.PI / 2 });
    b.geo('gloss', '#e5483b', tube(0.43, 0.43, 0.08, 22), [0, 0.3, 0.7], { tilt: Math.PI / 2 });
    b.box('plain', '#23262e', [0.1, 0.34, 0.14], [0, 0.08, 0.1]);
    b.build(g);
  },
  pineapple(g) {
    const b = new Batch();
    b.geo('leaf', '#e8a92f', round(0.62, 0.86, 0.62, 0.26), [0, 0.43, 0]);
    for (let i = 0; i < 9; i += 1)
      b.geo('leaf', i % 2 ? '#4f9a3d' : '#3f8a3a', lock(0.17, 0.6, 0.08, 0.7), [0, 0.8, 0], { turn: i * 0.7, tilt: 0.3 });
    b.build(g);
  },
  // A pale heart in curled leaves with white ribs.
  cabbage(g) {
    const b = new Batch();
    b.geo('plain', '#d9efa2', ball(0.42, 22), [0, 0.44, 0], { size: [1, 0.94, 1] });
    b.geo('plain', '#f3f8dc', tube(0.13, 0.16, 0.14, 12), [0, 0.03, 0]);
    for (const [ring2, count, far, up, tall, lean, tints] of [
      [0, 5, 0.3, 0.45, 0.66, -0.1, ['#bfe486', '#cbeb95']],
      [1, 6, 0.41, 0.34, 0.6, 0.3, ['#8fcf58', '#a2d96b']],
    ])
      for (let i = 0; i < count; i += 1) {
        const turn = (i + ring2 * 0.5) * (TAU / count);
        const at = (r, y) => [Math.sin(turn) * r, y, Math.cos(turn) * r];
        const spin = { turn, tilt: lean };
        b.geo('plain', tints[i % 2], ball(0.32, 16), at(far, up), { ...spin, size: [1.12, tall / 0.6, 0.3] });
        b.geo('plain', '#e9f6cf', bar(0.05, tall * 0.46, 0.05, { bevel: 0.02, rings: 2 }), at(far + 0.066, up - 0.04), spin);
        for (const e of [-1, 1])
          b.geo(
            'plain',
            '#e0f1bd',
            bar(0.026, tall * 0.26, 0.04, { bevel: 0.012, rings: 1 }),
            [
              Math.sin(turn) * (far + 0.062) + Math.cos(turn) * e * 0.08,
              up + 0.05,
              Math.cos(turn) * (far + 0.062) - Math.sin(turn) * e * 0.08,
            ],
            { ...spin, roll: e * -0.7 },
          );
      }
    b.build(g);
  },
  ball(g) {
    const b = new Batch();
    b.geo('leather', '#e07a2f', ball(0.44, 24), [0, 0.44, 0]);
    for (const t of [
      [0, 0, 0],
      [0, Math.PI / 2, 0],
      [Math.PI / 2, 0, 0],
    ])
      b.geo('plain', '#3a2418', ring(0.436, 0.013, 30), [0, 0.44, 0], { tilt: t[0], turn: t[1] });
    b.build(g);
  },
  briefcase(g) {
    const b = new Batch();
    b.box('leather', '#7a4a2c', [1.1, 0.78, 0.32], [0, 0.39, 0], { bevel: 0.07 });
    b.box('metal', '#e8c45a', [0.16, 0.12, 0.05], [0, 0.58, 0.17]);
    b.geo('leather', '#4a2c1a', new THREE.TorusGeometry(0.16, 0.04, 8, 14, Math.PI), [0, 0.78, 0]);
    b.build(g);
  },
  // Packed and ready, with a label that says where it wants to go.
  suitcase(g, { tint = '#e2542f', text = 'HOME' }) {
    const b = new Batch();
    b.box('leather', tint, [1.5, 1.06, 0.42], [0, 0.55, 0], { bevel: 0.09 });
    for (const x of [-0.46, 0.46]) b.box('leather', '#8f2f1a', [0.14, 1.09, 0.45], [x, 0.55, 0], { bevel: 0.03 });
    b.geo('leather', '#3b2418', new THREE.TorusGeometry(0.2, 0.055, 8, 14, Math.PI), [0, 1.08, 0]);
    for (const x of [-0.46, 0.46]) b.box('metal', '#e8c45a', [0.18, 0.1, 0.05], [x, 0.96, 0.23]);
    b.box('plain', '#fff6e2', [0.62, 0.38, 0.02], [0, 0.5, 0.22], { bevel: 0.02 });
    b.build(g);
    sign(g, text, [0.54, 0.26], [0, 0.5, 0.236], { ink: '#23262e', pad: 0.02 });
  },
  chair(g, o) {
    const b = new Batch();
    const c = o.colour || '#c4803c';
    b.box('wood', c, [1.3, 0.16, 1.25], [0, 1.3, 0]);
    for (const [x, z] of [
      [-0.54, -0.5],
      [0.54, -0.5],
      [-0.54, 0.5],
      [0.54, 0.5],
    ])
      b.box('wood', c, [0.16, 1.3, 0.16], [x, 0.65, z]);
    for (const x of [-0.54, 0.54]) b.box('wood', c, [0.16, 1.5, 0.16], [x, 2.05, -0.54]);
    for (let i = 0; i < 3; i += 1) b.box('wood', c, [1.1, 0.2, 0.09], [0, 1.75 + i * 0.4, -0.54]);
    b.build(g);
  },
  table(g, o) {
    const b = new Batch();
    const c = o.colour || '#b0713c';
    b.box('wood', c, [o.w || 4, 0.2, o.d || 2.2], [0, 2.1, 0], { bevel: 0.06 });
    for (const s of [-1, 1])
      for (const e of [-1, 1]) b.box('wood', c, [0.24, 2.05, 0.24], [s * ((o.w || 4) / 2 - 0.3), 1.02, e * ((o.d || 2.2) / 2 - 0.3)]);
    b.build(g);
  },
  sofa(g, o) {
    const b = new Batch();
    const c = o.colour || '#d9694f';
    b.geo('fabric', c, round(5.4, 0.8, 2.3, 0.18), [0, 0.7, 0]);
    b.geo('fabric', c, round(5.4, 1.9, 0.7, 0.24), [0, 1.7, -0.9]);
    for (const s of [-1, 1]) {
      b.geo('fabric', c, round(0.7, 1.3, 2.3, 0.22), [s * 2.7, 1.1, 0]);
      b.geo('fabric', '#e98a6f', round(2.2, 0.4, 1.7, 0.15), [s * 1.15, 1.22, 0.14]);
    }
    for (const s of [-1, 1]) for (const e of [-1, 1]) b.box('wood', '#5b3f2a', [0.2, 0.34, 0.2], [s * 2.5, 0.16, e * 0.9]);
    b.build(g);
  },
  cuffs(g) {
    for (const s of [-1, 1]) add(g, ring(0.17, 0.035, 18), paint('#d5d9e0', 'metal'), [s * 0.22, 0, 0]).rotation.x = Math.PI / 2;
    add(g, tube(0.02, 0.02, 0.24, 6), paint('#8b929e', 'metal')).rotation.z = Math.PI / 2;
  },
  // The washing line of forty-one brothers: the same red shirt, over and over.
  washing(g, o) {
    const n = o.count || 14;
    const w = o.w || 16;
    const b = new Batch();
    for (const s of [-1, 1]) {
      b.box('wood', '#8a6244', [0.26, 5, 0.26], [(s * w) / 2, 2.5, 0]);
      b.box('wood', '#8a6244', [0.2, 0.2, 1.4], [(s * w) / 2, 4.8, 0]);
    }
    b.box('plain', '#e9e4d8', [w, 0.045, 0.045], [0, 4.72, 0], { bevel: 0 });
    b.build(g);
    const shirts = [];
    for (let i = 0; i < n; i += 1) {
      const h = group(g, ((i + 0.5) / n - 0.5) * (w - 0.8), 4.72, 0);
      const s = new Batch();
      const size = 0.86 + 0.24 * hash(i + 3);
      const c = '#e5413a';
      s.geo('fabric', c, bar(0.74 * size, 0.98 * size, 0.09, { bevel: 0.03, rings: 5 }), [0, -0.52 * size, 0]);
      for (const e of [-1, 1]) {
        s.geo('fabric', c, bar(0.32 * size, 0.38 * size, 0.085, { bevel: 0.03, rings: 3 }), [e * 0.5 * size, -0.24 * size, 0], {
          roll: e * 0.5,
        });
        s.box('wood', '#d9a66b', [0.05, 0.16, 0.1], [e * 0.24 * size, 0, 0]);
      }
      s.build(h);
      sign(h, String(o.numbers?.[i] ?? i + 1), [0.46 * size, 0.4 * size], [0, -0.5 * size, 0.05], { ink: '#ffffff', pad: 0 });
      shirts.push(h);
    }
    g.userData.live = (t) =>
      shirts.forEach((h, i) => {
        h.rotation.x = 0.16 * Math.sin(t * 2.1 + i * 0.7) + 0.1 * drift(t * 0.9 + i * 0.2, 3);
      });
  },
  // A wedding or birthday cake, 3.4 high. squashAt: when somebody lands in it.
  cake(g, o) {
    const tiers = [
      [1.7, 1.1],
      [1.22, 1.0],
      [0.76, 0.9],
    ];
    const parts = [];
    let y = 0.1;
    const b0 = new Batch();
    b0.geo('metal', '#e9ecef', tube(2.0, 2.0, 0.1, 32), [0, 0.05, 0]);
    b0.build(g);
    for (const [r, h] of tiers) {
      const t = group(g, 0, y, 0);
      const b = new Batch();
      b.geo('plain', '#fff6ee', tube(r, r, h, 32), [0, h / 2, 0]);
      b.geo('plain', '#ff8fb6', tube(r + 0.03, r + 0.03, 0.16, 32), [0, 0.1, 0]);
      const n = Math.round(r * 9);
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * TAU;
        b.geo('plain', i % 2 ? '#ff8fb6' : '#ffffff', ball(0.16, 10), [Math.cos(a) * r, h, Math.sin(a) * r]);
        if (i % 3 === 0) b.geo('gloss', '#e8413c', ball(0.1, 8), [Math.cos(a) * (r + 0.02), h * 0.55, Math.sin(a) * (r + 0.02)]);
      }
      b.build(t);
      parts.push([t, y]);
      y += h;
    }
    const top = group(g, 0, y, 0);
    const b = new Batch();
    for (const s of [-1, 1]) {
      b.box('plain', s < 0 ? '#23262e' : '#ffffff', [0.2, 0.42, 0.18], [s * 0.15, 0.21, 0]);
      b.geo('skin', '#f0c39a', ball(0.1, 10), [s * 0.15, 0.52, 0]);
    }
    b.build(top);
    parts.push([top, y]);
    if (o.squashAt !== undefined)
      g.userData.live = (t, k) => {
        const d = k - o.squashAt;
        const s = d <= 0 ? 0 : 1 - Math.exp(-20 * d) * Math.cos(26 * d);
        parts.forEach(([m, y0], i) => {
          m.scale.set(1 + 0.34 * s, 1 - 0.72 * s, 1 + 0.34 * s);
          m.position.set((i % 2 ? 1 : -1) * 0.24 * s * i, y0 * (1 - 0.74 * s), 0.2 * s * (i % 2));
          m.rotation.z = (i % 2 ? -1 : 1) * 0.16 * s;
          m.visible = i < 3 || d < 0;
        });
      };
  },
  // The most important switch in town. post: on a stand instead of in a hand. onAt: when somebody pushes it. note: a board below it.
  // goneAt: when somebody takes it away. left: how much time is left, on the display that is behind it.
  switch(g, { post = false, onAt, text, note, left, goneAt }) {
    const stand = group(g, 0, 0, 0);
    const plate = group(g, 0, 0, 0);
    let b = new Batch();
    const y = post ? 1.5 : 0.5;
    if (post) {
      b.box('metal', '#3b414d', [0.24, 1.5, 0.24], [0, 0.75, -0.06]);
      b.box('metal', '#3b414d', [1, 0.12, 0.8], [0, 0.06, -0.06]);
      b.box('plain', '#f2b01e', [1.3, 1.62, 0.12], [0, y + 0.3, -0.1], { bevel: 0.05 });
      b.build(stand);
      b = new Batch();
    }
    b.box('plain', '#fbf7ee', [0.94, 1.2, 0.16], [0, y + 0.1, 0], { bevel: 0.05 });
    b.box('plain', '#cfc7b8', [0.5, 0.72, 0.06], [0, y + 0.06, 0.08], { bevel: 0.03 });
    for (const e of [-1, 1]) b.geo('metal', '#8d94a1', ball(0.05, 10), [0, y + 0.1 + e * 0.5, 0.09]);
    b.build(plate);
    const lever = group(plate, 0, y + 0.06, 0.1);
    const q = new Batch();
    q.box('gloss', '#e5483b', [0.4, 0.34, 0.3], [0, 0, 0.12], { bevel: 0.07 });
    q.build(lever);
    sign(
      post ? stand : plate,
      text || (post ? 'MOON' : 'ON / OFF'),
      [post ? 0.9 : 0.6, 0.22],
      [0, y + (post ? 0.88 : 0.55), post ? -0.02 : 0.09],
      { ink: '#23262e', pad: 0.02 },
    );
    // What everybody should know about it, on a board below.
    if (post && note) {
      add(stand, round(1.5, 0.46, 0.06, 0.03, 2), paint('#c8261f'), [0, 0.74, 0.12]);
      sign(stand, note, [1.36, 0.34], [0, 0.74, 0.16], { ink: '#ffffff', pad: 0.03 });
    }
    if (post && left) {
      // Just behind the front of the plate, so nothing of it shows as long as the switch is there.
      add(stand, round(0.92, 0.94, 0.1, 0.03, 2), paint('#170d10'), [0, y + 0.1, 0.02]);
      sign(stand, left, [0.86, 0.42], [0, y + 0.2, 0.073], { ink: '#ff5a45', pad: 0, lit: 1.7 });
      sign(stand, 'LEFT', [0.5, 0.16], [0, y - 0.16, 0.073], { ink: '#ff5a45', pad: 0, lit: 1.3 });
    }
    lever.rotation.x = 0.42;
    if (onAt !== undefined || goneAt !== undefined)
      g.userData.live = (t, k) => {
        if (onAt !== undefined) lever.rotation.x = mix(0.42, -0.42, clamp((k - onAt) / 0.06));
        if (goneAt !== undefined) plate.visible = k < goneAt;
      };
  },
  // The moon, with a face. It hangs in the sky (radius 1, so give it a size). onAt: when it is switched on. talkAt, hushAt: when it speaks.
  // hat: the colour of a woolly hat. flag: who has bought it. pole: where its flag stands: [x, y, lean, size].
  // bob: how much it floats up and down (0 when somebody sits on it).
  // worn: somebody is the moon. Then it has no face of its own, only theirs. popAt: when it is suddenly there, around their belly.
  moon(
    whole,
    {
      worn = false,
      popAt,
      onAt = -9,
      talkAt = 99,
      hushAt = 99,
      feel = 'sleepy',
      wakeAt = 99,
      wake = 'stern',
      asleep = false,
      gaze,
      hat,
      flag,
      pole: spotOf = [0.86, 0.42, -0.42, 1],
      bob = 0.03,
    },
  ) {
    const g = popAt === undefined ? whole : group(whole);
    const skin = new THREE.MeshStandardMaterial({ color: '#8f8a78', emissive: '#ffefc2', emissiveIntensity: 0, roughness: 1, fog: false });
    const spot = new THREE.MeshStandardMaterial({ color: '#7d7866', emissive: '#e3cf98', emissiveIntensity: 0, roughness: 1, fog: false });
    const still = { cast: false, receive: false };
    add(g, ball(1, 48), skin, [0, 0, 0], still);
    g.updateWorldMatrix(true, false);
    for (const [a, h, r] of [
      [-0.95, 0.5, 0.2],
      [0.9, -0.42, 0.24],
      [0.95, 0.42, 0.13],
      [-0.8, -0.62, 0.15],
      [0.1, 0.95, 0.17],
      [-0.25, -0.98, 0.14],
    ]) {
      const d = new THREE.Vector3(Math.sin(a) * Math.cos(h), Math.sin(h), Math.cos(a) * Math.cos(h));
      const m = add(g, new THREE.SphereGeometry(r, 20, 12), spot, d.toArray(), still);
      m.scale.z = 0.1;
      m.lookAt(m.position.clone().multiplyScalar(2).applyMatrix4(g.matrixWorld));
    }
    const own = (tint, glow = 0.32) =>
      new THREE.MeshStandardMaterial({ color: tint, emissive: tint, emissiveIntensity: glow, roughness: 1, fog: false });
    if (hat) {
      const top = group(g, 0.1, 0.05, 0);
      top.rotation.set(0.06, 0, -0.16);
      const pale = new THREE.Color(hat).lerp(new THREE.Color('#ffffff'), 0.4);
      add(top, new THREE.SphereGeometry(0.86, 40, 18, 0, TAU, 0, Math.PI / 2), own(hat), [0, 0.56, 0], still).scale.y = 0.98;
      add(top, ring(0.84, 0.13, 48), own(new THREE.Color(hat).multiplyScalar(0.66)), [0, 0.58, 0], still).rotation.x = Math.PI / 2;
      add(top, ball(0.2, 18), own(pale), [0, 1.5, 0], still);
    }
    if (flag) {
      const [px, py, lean, much] = spotOf;
      const pole = group(g, px, py, 0.1);
      pole.rotation.z = lean;
      pole.scale.setScalar(much);
      add(pole, new THREE.CylinderGeometry(0.022, 0.022, 1.5, 10), own('#e9e4d8', 0.6), [0, 0.7, 0], still);
      add(pole, new THREE.BoxGeometry(1.0, 0.42, 0.03), own('#5a2d94', 0.5), [0.51, 1.2, 0], still);
      for (const s of [1, -1]) {
        const look = { ink: '#ffe08a', pad: 0.02, lit: 1, turn: s < 0 ? Math.PI : 0 };
        sign(pole, flag, [0.94, 0.36], [0.51, 1.2, s * 0.018], look).material.fog = false;
      }
    }
    const face = worn ? null : new Face({ eyes: 'big', eyeSize: [54, 86], gap: 92, brow: '#6b5f45', mouthWide: 92 }, 512);
    if (face) {
      face.material.fog = false;
      const reach = 1.5;
      add(
        g,
        new THREE.SphereGeometry(1.012, 32, 24, Math.PI / 2 - reach / 2, reach, Math.PI / 2 - reach / 2, reach),
        face.material,
        [0, 0, 0],
        still,
      ).userData.face = true;
    }
    whole.userData.live = (t, k) => {
      const d = k - onAt;
      const on = d <= 0 ? 0 : d < 0.22 ? (Math.sin(d * 60) > 0 ? 1.5 : 0.25) : 1;
      skin.emissiveIntensity = 0.95 * on;
      spot.emissiveIntensity = 0.8 * on;
      if (popAt !== undefined) {
        g.visible = k > popAt;
        g.scale.setScalar(Math.max(0.01, spring(k - popAt, 19, 8)));
      }
      if (!face) return;
      const f = { ...feeling(k >= wakeAt ? wake : feel) };
      if (asleep) f.lid = mix(1, f.lid, smooth((k - wakeAt) / 0.28));
      if (gaze) {
        const p = smooth((k - (gaze.at ?? 0)) / (gaze.in ?? 2));
        f.lookX = mix(gaze.from[0], gaze.to[0], p);
        f.lookY = mix(gaze.from[1], gaze.to[1], p);
      }
      const blink = (t % 3.1) / 0.16;
      if (blink < 1) f.lid = Math.max(f.lid, Math.sin(blink * Math.PI));
      if (k >= talkAt && k <= hushAt) {
        const m = talking(t, 4);
        f.open = m.open;
        f.round = Math.max(f.round, m.round);
      }
      face.show(f);
      whole.position.y = (whole.userData.base ??= whole.position.y) + bob * whole.scale.y * Math.sin(t * 1.1);
    };
  },
  // The front of a house with a door that really opens. openAt, shutAt: when. tint: the door. The hall behind it is lit.
  doorway(g, { tint = '#e8b23e', wall = '#4f9fb5', openAt = 0.4, shutAt = 9, number = '9' }) {
    const b = new Batch();
    const [w, h] = [2.9, 5];
    const wide = 15;
    const tall = 10;
    b.box('siding', wall, [wide / 2 - w / 2, tall, 0.4], [-(wide / 4 + w / 4), tall / 2, 0], { bevel: 0 });
    b.box('siding', wall, [wide / 2 - w / 2, tall, 0.4], [wide / 4 + w / 4, tall / 2, 0], { bevel: 0 });
    b.box('siding', wall, [w, tall - h, 0.4], [0, h + (tall - h) / 2, 0], { bevel: 0 });
    for (const s of [-1, 1]) b.box('plain', '#f6f2e9', [0.34, h + 0.3, 0.56], [s * (w / 2 + 0.15), h / 2 + 0.1, 0.06]);
    b.box('plain', '#f6f2e9', [w + 0.9, 0.4, 0.62], [0, h + 0.2, 0.06]);
    b.box('concrete', '#cfc7b8', [5.4, 0.34, 3], [0, 0.0, 1.6]);
    b.box('fabric', '#8a5a3c', [2.2, 0.06, 1.1], [0, 0.2, 1.2], { bevel: 0.02 });
    b.box('metal', '#33383f', [0.36, 0.7, 0.4], [-2.4, 5.0, 0.4]);
    b.geo('plain', '#c9694a', tube(0.42, 0.32, 0.7, 18), [2.6, 0.5, 1.0]);
    for (let i = 0; i < 9; i += 1)
      b.geo('plain', i % 2 ? '#4fa052' : '#3c8646', ball(0.4, 10), [
        2.6 + Math.cos(i * 2.4) * 0.3,
        1.2 + 0.18 * (i % 3),
        1.0 + Math.sin(i * 2.4) * 0.3,
      ]);
    for (const x of [-5, 5]) {
      b.box('glass', '#8db6d2', [2.6, 3, 0.1], [x, 4.4, 0.2]);
      for (const s of [-1, 1]) {
        b.box('plain', '#f6f2e9', [0.24, 3.4, 0.3], [x + s * 1.36, 4.4, 0.24]);
        b.box('plain', '#f6f2e9', [2.9, 0.24, 0.3], [x, 4.4 + s * 1.6, 0.24]);
      }
      b.box('plain', '#f6f2e9', [0.12, 3, 0.2], [x, 4.4, 0.26]);
    }
    b.box('plaster', '#e9c79a', [6, 7, 0.2], [0, 3.5, -4.4]);
    for (const s of [-1, 1]) b.box('plaster', '#d9b184', [0.2, 7, 4.4], [s * 2.6, 3.5, -2.3]);
    b.box('boards', '#a9713f', [5.4, 0.2, 4.4], [0, 0.1, -2.3], { bevel: 0 });
    b.box('plaster', '#f7f1e4', [5.4, 0.2, 4.4], [0, 6.6, -2.3], { bevel: 0 });
    b.box('wood', '#6b4630', [1.5, 1.9, 0.1], [1.1, 4, -4.25]);
    b.box('plain', '#6fb1d9', [1.2, 1.6, 0.12], [1.1, 4, -4.24]);
    b.build(g);
    add(g, ball(0.3, 14), paint('#ffd9a0', 'glow', { power: 4 }), [0, 6.0, -2.4], { cast: false });
    add(g, ball(0.2, 12), paint('#ffd9a0', 'glow', { power: 3 }), [-2.4, 5.0, 0.62], { cast: false });
    const l = new THREE.PointLight('#ffcf94', 34, 12, 1.6);
    l.position.set(0, 5.2, -2);
    g.add(l);
    const hinge = group(g, -w / 2, 0, -0.05);
    const d = new Batch();
    d.box('wood', tint, [w, h, 0.24], [w / 2, h / 2 + 0.1, 0], { bevel: 0.04 });
    for (const y of [1.4, 3.7]) for (const x of [0.8, 2.1]) d.box('wood', tint, [0.95, 1.7, 0.12], [x, y, 0.13], { bevel: 0.04 });
    d.geo('metal', '#f0c25a', ball(0.15, 14), [w - 0.32, 2.5, 0.26]);
    d.build(hinge);
    sign(hinge, number, [0.7, 0.6], [w / 2, 4.7, 0.2], { ink: '#fff6e6', pad: 0.02 });
    // It opens inwards, slowly. It shuts fast, and the whole wall feels it.
    g.userData.live = (t, k) => {
      const open = smooth((k - openAt) / 0.32);
      const shut = clamp((k - shutAt) / 0.11);
      const bounce = k > shutAt + 0.11 ? 0.05 * Math.exp(-(k - shutAt - 0.11) * 14) * Math.abs(Math.sin((k - shutAt) * 40)) : 0;
      hinge.rotation.y = 1.75 * open * (1 - shut * shut) + bounce;
      l.intensity = 34 * open * (1 - shut);
    };
  },
  // A brick wall that somebody runs through. hitAt: when. holes: [{ x, w, h }] how big whoever comes through is. It flies towards +z.
  brickwall(
    g,
    { wide = 16, tall = 8, tint = '#b5604a', hitAt = 0.6, holes = [{ x: 0, w: 2.3, h: 3.5 }], seed = 3, dark = false, sudden = false },
  ) {
    if (dark)
      add(g, new THREE.PlaneGeometry(wide, tall), new THREE.MeshBasicMaterial({ color: '#0d0b10', fog: false }), [0, tall / 2, -0.34], {
        cast: false,
        receive: false,
      }); // for a wall with a room in front of it: only the night is behind the hole
    const [bw, bh, bd] = [1.05, 0.5, 0.62];
    const rows = Math.round(tall / bh);
    const cols = Math.ceil(wide / bw);
    const list = [];
    const r = dice(seed * 17 + 3);
    for (let y = 0; y < rows; y += 1)
      for (let x = 0; x <= cols; x += 1) {
        const px = (x - cols / 2) * bw + (y % 2 ? bw / 2 : 0);
        const py = (y + 0.5) * bh;
        const far = holes.map((q) => Math.hypot((px - q.x) / (q.w / 2 + 0.3), Math.max(0, py - q.h * 0.55) / (q.h * 0.55)));
        const near = Math.min(...far);
        const hole = holes[far.indexOf(near)];
        const loose = near < 1 || (near < 1.35 && r() < 0.5);
        list.push({
          px,
          py,
          loose,
          near,
          v: [(px - hole.x) * 2.6 + (r() - 0.5) * 5, 2.5 + 6 * r() + (py > 3 ? 1.5 : 0), 7 + 9 * r()],
          spin: [(r() - 0.5) * 16, (r() - 0.5) * 12, (r() - 0.5) * 16],
          tone: 0.8 + 0.3 * r(),
          wait: 0.05 * near * r() + (hole.late || 0),
        });
      }
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(bw - 0.07, bh - 0.06, bd), paint('#ffffff', 'concrete'), list.length);
    const c = new THREE.Color();
    list.forEach((q, i) => m.setColorAt(i, c.set(tint).multiplyScalar(q.tone)));
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    g.add(m);
    const mortar = new Batch();
    mortar.build(g);
    const M = new THREE.Matrix4();
    const Q = new THREE.Quaternion();
    const E = new THREE.Euler();
    const P = new THREE.Vector3();
    const S = new THREE.Vector3(1, 1, 1);
    g.userData.live = (t, k) => {
      if (sudden) g.visible = k >= hitAt;
      list.forEach((q, i) => {
        const d = k - hitAt - q.wait;
        if (d <= 0) {
          M.makeTranslation(q.px, q.py, 0);
        } else if (!q.loose) {
          const j = 0.12 * Math.exp(-q.near * 0.9) * Math.exp(-d * 7) * Math.sin(d * 40);
          M.compose(P.set(q.px, q.py, 0.1 * Math.exp(-q.near) + j), Q.setFromEuler(E.set(0, 0.05 * Math.sin(i), 0)), S);
        } else {
          const up = q.py + q.v[1] * d - 13 * d * d;
          const land = up < bh / 2;
          const e = land ? (q.v[1] + Math.sqrt(q.v[1] ** 2 + 52 * Math.max(0, q.py - bh / 2))) / 26 : d;
          const slow = land ? e + 0.12 * (1 - Math.exp(-(d - e) * 6)) : d;
          M.compose(
            P.set(q.px + q.v[0] * slow, land ? bh / 2 : up, q.v[2] * slow),
            Q.setFromEuler(E.set(q.spin[0] * e, q.spin[1] * slow, q.spin[2] * e)),
            S,
          );
        }
        m.setMatrixAt(i, M);
      });
      m.instanceMatrix.needsUpdate = true;
    };
  },
};
export const THINGS = Object.keys(make);
export function thing(parent, kind, { at = [0, 0, 0], turn = 0, size = 1, ...o } = {}) {
  const g = group(parent, ...at);
  g.rotation.y = turn;
  g.scale.setScalar(size);
  (make[kind] || make.bag)(g, o);
  g.traverse((m) => {
    if (m.isMesh) m.matrixAutoUpdate = true;
  });
  return g;
}
// How each thing sits in a hand: [place next to the hand, how it is tipped].
const GRIP = {
  ...PROP_GRIP,
  ...STOCK_GRIP,
  cereal: [[0, 0.1, 0.36]],
  spoon: [
    [0, 0.08, 0.12],
    [-0.5, 0, 0],
  ],
  speedgun: [[0, 0.1, 0.2]],
  clipboard: [
    [0, -0.12, 0.34],
    [-0.5, 0, 0],
  ],
  tickets: [
    [0.04, 0.12, 0.26],
    [-0.9, 0, 0],
  ],
  pen: [
    [0.02, 0.02, 0.3],
    [-0.5, 0, 0.5],
  ],
  cardboard: [[0, -0.42, 0.36]],
  placard: [[0, -0.2, 0.1]],
  stopsign: [[0, -0.1, 0.06]],
  phone: [[0, 0.02, 0.22]],
  cash: [[0, 0.16, 0.12]],
  moneybag: [[0, -1.02, 0.04]],
  cane: [[0, -1.92, -0.1]],
  cup: [[0, 0.04, 0.34]],
  soup: [[0, 0.12, 0.3]],
  sandwich: [[0, 0.16, 0.16]],
  pizza: [[0, 0.18, 0.2]],
  umbrella: [[0, -0.1, 0.1]],
  balloon: [[0, 0, 0.1]],
  bag: [[0, -0.2, 0.42]],
  briefcase: [[0, -1.0, 0]],
  newspaper: [
    [0, -0.2, 0.3],
    [-0.25, Math.PI, 0],
  ],
  megaphone: [[0, -0.1, 0.1]],
  pineapple: [[0, 0.16, 0.1]],
  cabbage: [[0, 0.16, 0.1]],
  ball: [[0, 0.16, 0.1]],
  switch: [[0, -0.02, 0.14]],
};
export function give(person, kind, { hand = 'R', at, tip, level, ...o } = {}) {
  const [a, b] = GRIP[kind] || [[0, 0, 0.1]];
  const g = thing(person.J[`hand${hand}`], kind, o);
  return person.hold(g, { hand, at: at || a, tip: tip || b, level });
}

// ---------- Puffs, bills and crumbs: little pieces that fly by a formula, so any moment can be drawn ----------
class Pieces {
  constructor(parent, geometry, material, count, { cast = false } = {}) {
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = cast;
    this.mesh.receiveShadow = true;
    this.count = count;
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.p = new THREE.Vector3();
    this.s = new THREE.Vector3();
    parent.add(this.mesh);
  }
  set(i, x, y, z, s, rx = 0, ry = 0, rz = 0) {
    this.m.compose(
      this.p.set(x, y, z),
      this.q.setFromEuler(this.e.set(rx, ry, rz)),
      Array.isArray(s) ? this.s.set(...s) : this.s.set(s, s, s),
    );
    this.mesh.setMatrixAt(i, this.m);
  }
  done() {
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
// A ring of dust that jumps up and thins out: for landings, skids and doors.
export function dust(parent, { at = [0, 0, 0], from = 0, count = 22, size = 1, reach = 2.6, tint = '#d9cfbf', life = 1.1, up = 1 } = {}) {
  const pieces = new Pieces(
    parent,
    round(1, 1, 1, 0.34, 3),
    new THREE.MeshStandardMaterial({ color: tint, roughness: 1, transparent: true, opacity: 0.94 }),
    count,
  );
  const r = dice(Math.round(from * 97) + 5);
  const list = Array.from({ length: count }, (_, i) => ({
    a: (i / count) * Math.PI * 2 + r() * 0.4,
    d: reach * (0.6 + 0.6 * r()),
    h: (0.35 + 0.9 * r()) * up,
    s: (0.4 + 0.55 * r()) * size,
    l: life * (0.7 + 0.5 * r()),
    q: r() * 6,
  }));
  return (t) => {
    const k = t - from;
    pieces.mesh.visible = k > 0 && k < life * 1.25;
    if (!pieces.mesh.visible) return;
    list.forEach((p, i) => {
      const f = clamp(k / p.l);
      const out = p.d * (1 - (1 - f) ** 3);
      const grow = smooth(f / 0.16) * (1 - f ** 1.7);
      pieces.set(
        i,
        at[0] + Math.cos(p.a) * out,
        at[1] + 0.2 * p.s + p.h * Math.sin(Math.min(1, f * 1.3) * Math.PI * 0.5) * (1 - 0.3 * f),
        at[2] + Math.sin(p.a) * out,
        Math.max(0.0001, p.s * grow),
        p.q + f * 2,
        p.q,
        f * 1.5,
      );
    });
    pieces.done();
  };
}
// Chips of road, wood or whatever just got hit.
// floor: how high the ground is. rest: pieces that come down this close to the middle stay on top of whatever was hit.
export function chips(
  parent,
  { at = [0, 0, 0], from = 0, count = 18, tint = '#5a5f6b', size = 0.22, speed = 6, up = 7, floor = 0, rest = 0 } = {},
) {
  const pieces = new Pieces(parent, round(1, 1, 1, 0.12, 2), new THREE.MeshStandardMaterial({ color: tint, roughness: 0.9 }), count, {
    cast: true,
  });
  const r = dice(Math.round(from * 53) + 9);
  const list = Array.from({ length: count }, () => ({
    a: r() * 6.28,
    v: speed * (0.35 + 0.75 * r()),
    u: up * (0.4 + 0.7 * r()),
    s: size * (0.4 + 0.9 * r()),
    w: 6 + 9 * r(),
  }));
  return (t) => {
    const k = t - from;
    pieces.mesh.visible = k > 0;
    if (k <= 0) return;
    list.forEach((p, i) => {
      const soon = (2 * p.u) / 22;
      const deep = p.v * soon < rest ? 0 : at[1] - floor;
      const land = (p.u + Math.sqrt(p.u * p.u + 44 * deep)) / 22;
      const f = Math.min(k, land);
      const y = Math.max(-deep, p.u * f - 11 * f * f);
      const roll = f * p.w;
      pieces.set(i, at[0] + Math.cos(p.a) * p.v * f, at[1] + p.s * 0.4 + y, at[2] + Math.sin(p.a) * p.v * f, p.s, roll, p.a, roll * 0.7);
    });
    pieces.done();
  };
}
// Money in the air, fluttering down.
export function bills(
  parent,
  { at = [0, 2.6, 0], from = 0, count = 40, spread = 3, rate = 14, up = 3.4, dir = [0, 0, 1], floor: low = 0.03 } = {},
) {
  const g = new THREE.BoxGeometry(0.62, 0.012, 0.3);
  const pieces = new Pieces(parent, g, new THREE.MeshStandardMaterial({ color: '#8fd09a', roughness: 0.8 }), count, { cast: true });
  const r = dice(count + 3);
  const list = Array.from({ length: count }, (_, i) => ({
    go: from + i / rate,
    x: (r() - 0.5) * spread,
    z: (r() - 0.5) * spread,
    u: up * (0.7 + 0.6 * r()),
    p: r() * 6.28,
    w: 2 + 2.4 * r(),
    out: 1.4 + 1.6 * r(),
  }));
  return (t) => {
    list.forEach((p, i) => {
      const k = t - p.go;
      if (k <= 0) {
        pieces.set(i, 0, -50, 0, 0.0001);
        return;
      }
      const rise = p.u * Math.min(k, 0.42) - 3.4 * Math.min(k, 0.42) ** 2;
      const y = at[1] + rise - Math.max(0, k - 0.42) * 1.25;
      const on = y <= low;
      const f = on ? 0 : 1;
      const kk = on ? (at[1] + rise - low) / 1.25 + 0.42 : k;
      pieces.set(
        i,
        at[0] + (dir[0] * p.out + p.x) * Math.min(1.4, kk) * 0.7 + 0.3 * Math.sin(kk * p.w + p.p),
        Math.max(low + i * 0.0006, y),
        at[2] + (dir[2] * p.out + p.z) * Math.min(1.4, kk) * 0.7 + 0.3 * Math.cos(kk * p.w * 0.8 + p.p),
        1,
        f * 0.8 * Math.sin(kk * p.w * 1.6 + p.p),
        p.p + kk * 0.6,
        f * 0.9 * Math.cos(kk * p.w * 1.3 + p.p),
      );
    });
    pieces.done();
  };
}
export function confetti(
  parent,
  { at = [0, 9, 0], from = 0, count = 160, spread = 14, tints = ['#ff5f8a', '#ffd23f', '#3aa0ff', '#5ac48a', '#b06be0'] } = {},
) {
  const pieces = new Pieces(parent, new THREE.BoxGeometry(0.16, 0.012, 0.1), new THREE.MeshStandardMaterial({ roughness: 0.6 }), count);
  const r = dice(count);
  const c = new THREE.Color();
  const list = Array.from({ length: count }, (_, i) => {
    pieces.mesh.setColorAt(i, c.set(pick(tints, r())));
    return { x: (r() - 0.5) * spread, z: (r() - 0.5) * spread, y: r() * 6, v: 1.6 + 1.6 * r(), p: r() * 6.28, w: 3 + 6 * r() };
  });
  return (t) => {
    const k = Math.max(0, t - from);
    list.forEach((p, i) => {
      const y = at[1] + p.y - p.v * k;
      pieces.set(
        i,
        at[0] + p.x + 0.4 * Math.sin(k * 1.7 + p.p),
        Math.max(0.02, y),
        at[2] + p.z + 0.4 * Math.cos(k * 1.4 + p.p),
        1,
        k * p.w,
        p.p,
        k * p.w * 0.7,
      );
    });
    pieces.done();
  };
}
// Breath, steam, a small raincloud over Kevin's head.
export function puffs(
  parent,
  {
    at = () => [0, 0, 0],
    dir = [0, 0.2, 1],
    times = [0],
    count = 7,
    size = 0.4,
    tint = '#ffffff',
    life = 0.55,
    reach = 1.6,
    opacity = 0.85,
  } = {},
) {
  const pieces = new Pieces(
    parent,
    round(1, 1, 1, 0.36, 3),
    new THREE.MeshStandardMaterial({ color: tint, roughness: 1, transparent: true, opacity, emissive: tint, emissiveIntensity: 0.25 }),
    count * times.length,
  );
  const r = dice(times.length * 7 + count);
  const list = times.map(() =>
    Array.from({ length: count }, () => ({
      x: (r() - 0.5) * 0.7,
      y: (r() - 0.4) * 0.5,
      s: size * (0.4 + 0.7 * r()),
      v: 0.6 + 0.6 * r(),
      q: r() * 6,
    })),
  );
  return (t) => {
    times.forEach((go, n) => {
      const k = t - go;
      const [ax, ay, az] = k > 0 && k < life ? at(go) : [0, -99, 0];
      list[n].forEach((p, i) => {
        const f = clamp(k / life);
        const on = k > 0 && k < life;
        const out = reach * p.v * (1 - (1 - f) ** 2.4);
        pieces.set(
          n * count + i,
          ax + dir[0] * out + p.x * f,
          ay + dir[1] * out + p.y * f + 0.2 * f,
          az + dir[2] * out,
          on ? p.s * smooth(f / 0.2) * (1 - f ** 1.6) + 0.0001 : 0.0001,
          p.q + f,
          p.q,
          f,
        );
      });
    });
    pieces.done();
  };
}
// "Z z z": letters that rise from somebody who is fast asleep, each a little bigger than the one before.
// at: where the head is. eye: where the camera is, because letters are read from the front.
// clock: what time it is when k is 0, so the letters go on rising through a cut. side: right (1) or left (-1) of the head.
const LETTER = [
  [-0.5, 0.5],
  [0.5, 0.5],
  [0.5, 0.26],
  [-0.14, -0.26],
  [0.5, -0.26],
  [0.5, -0.5],
  [-0.5, -0.5],
  [-0.5, -0.26],
  [0.14, 0.26],
  [-0.5, 0.26],
];
export function snores(parent, { at, eye, from = 0, until = Infinity, clock = 0, side = 1, every = 0.42, count = 4, size = 0.7 } = {}) {
  const shape = new THREE.Shape(LETTER.map(([x, y]) => new THREE.Vector2(x, y)));
  const cut = (wider) =>
    new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: wider, bevelSegments: 2 });
  const white = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#e8eeff', emissiveIntensity: 0.55, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: '#27304f', roughness: 0.9 });
  const layers = [
    { back: 0, pieces: new Pieces(parent, cut(0.02), white, count) },
    { back: 0.13, pieces: new Pieces(parent, cut(0.13), dark, count) }, // an outline, for in front of something bright
  ];
  for (const { pieces } of layers) pieces.e.order = 'YXZ';
  const life = every * count;
  return (k) => {
    const [x, y, z] = at(k);
    const [ex, ey, ez] = eye(k);
    const turn = Math.atan2(ex - x, ez - z);
    const tilt = -Math.atan2(ey - y - 1.5, Math.hypot(ex - x, ez - z));
    const far = clamp(Math.hypot(ex - x, ey - y, ez - z) / 9, 0.4, 1); // from close by, small letters are big enough
    for (let i = 0; i < count; i += 1) {
      const f = ((((clock + k) / life + i / count) % 1) + 1) % 1;
      const born = k - f * life;
      const s = born < from || k > until ? 0 : far * size * (0.42 + 0.62 * f) * smooth(f / 0.14) * (1 - smooth((f - 0.8) / 0.2));
      // From the cheek up past the corner of the hat, in front of it, so they fit in a close-up too.
      const [right, near] = [side * (0.72 + 0.3 * f + 0.1 * Math.sin(f * 7 + i)), 0.95];
      const px = x + right * Math.cos(turn) + near * Math.sin(turn);
      const pz = z - right * Math.sin(turn) + near * Math.cos(turn);
      const py = y + 0.1 + 2 * f;
      for (const { back, pieces } of layers) {
        const b = back * s;
        pieces.set(
          i,
          px - b * Math.sin(turn) * Math.cos(tilt),
          py + b * Math.sin(tilt),
          pz - b * Math.cos(turn) * Math.cos(tilt),
          Math.max(0.0001, s),
          tilt,
          turn,
          0.2 * Math.sin(f * 6 + i * 2),
        );
      }
    }
    for (const { pieces } of layers) pieces.done();
  };
}
// Small things that float next to somebody who is falling: loops of cereal, a teddy, a slipper.
export function floaters(
  parent,
  { at = () => [0, 0, 0], off = [0, 0, 0], count = 14, reach = 0.9, tints = ['#e8a63c', '#d98a3a', '#ff7f9e', '#7fc9e8'], size = 1 } = {},
) {
  const pieces = new Pieces(parent, ring(0.075 * size, 0.036 * size, 12), new THREE.MeshStandardMaterial({ roughness: 0.8 }), count, {
    cast: true,
  });
  const r = dice(count + 11);
  const c = new THREE.Color();
  const list = Array.from({ length: count }, (_, i) => {
    pieces.mesh.setColorAt(i, c.set(pick(tints, r())));
    return { x: (r() - 0.5) * 2, y: r(), z: (r() - 0.35) * 1.4, p: r() * 6.28, w: 1 + 2 * r() };
  });
  return (k) => {
    const [x, y, z] = at(k).map((v, i) => v + off[i]);
    list.forEach((p, i) =>
      pieces.set(
        i,
        x + p.x * reach * 0.7 + 0.1 * Math.sin(k * 3 + p.p),
        y + 0.1 + p.y * reach * 1.3 + 0.12 * Math.sin(k * 4 * p.w * 0.5 + p.p),
        z + p.z * reach * 0.7,
        1,
        k * p.w * 2 + p.p,
        p.p,
        k * p.w,
      ),
    );
    pieces.done();
  };
}
// A sheet of water thrown up by a wheel: many small drops, drawn long in the way they fly. dir: which way it goes.
export function splash(
  parent,
  { at = [0, 0, 0], from = 0, dir = [1, 0], count = 460, size = 0.066, speed = 6, up = 6.5, wide = 2.2, tint = '#a9d6f5', glow = 0.4 } = {},
) {
  const pieces = new Pieces(
    parent,
    ball(0.5, 7),
    new THREE.MeshStandardMaterial({
      color: tint,
      emissive: tint,
      emissiveIntensity: glow,
      roughness: 0.08,
      transparent: true,
      opacity: 0.62,
    }),
    count,
  );
  const r = dice(Math.round(from * 71) + 23);
  const [ax, az] = [-dir[1], dir[0]];
  const UP = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const list = Array.from({ length: count }, () => {
    const side = (r() - 0.5) * 2;
    const power = 0.4 + 0.7 * r();
    return {
      go: r() * 0.12,
      side: side * wide * 0.5,
      v: speed * power,
      out: side * 1.7,
      u: up * (0.3 + 0.8 * r()) * (1 - 0.4 * Math.abs(side)),
      s: size * (0.4 + 1.5 * r() ** 3),
    };
  });
  return (t) => {
    const all = t - from;
    pieces.mesh.visible = all > 0 && all < 1.6;
    if (!pieces.mesh.visible) return;
    list.forEach((p, i) => {
      const k = Math.max(0, all - p.go);
      const y = p.u * k - 10 * k * k;
      const on = k > 0 && at[1] + y > 0.02;
      const f = p.side + p.out * k;
      v.set(dir[0] * p.v + ax * p.out, p.u - 20 * k, dir[1] * p.v + az * p.out);
      const fast = v.length();
      q.setFromUnitVectors(UP, v.divideScalar(fast || 1));
      const w = on ? p.s * (1 - 0.3 * clamp(k / 0.9)) : 0.0001;
      pieces.m.compose(
        pieces.p.set(at[0] + dir[0] * p.v * k + ax * f, Math.max(0.02, at[1] + y), at[2] + dir[1] * p.v * k + az * f),
        q,
        pieces.s.set(w, w * (1.2 + fast * 0.42), w),
      );
      pieces.mesh.setMatrixAt(i, pieces.m);
    });
    pieces.done();
  };
}
// The shadow of somebody who is falling towards a person: an unseen shape between them and the sun, so the shadow is a real one.
export function looming(parent, { at = () => [0, 0, 0], sun = [0, 1, 0], from = 0, in: long = 0.9, size = 1.6, far = 9, near = 3.4 } = {}) {
  const g = group(parent);
  const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const part = (w, h, x, y, roll = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.3), unseen);
    m.position.set(x, y, 0);
    m.rotation.z = roll;
    m.castShadow = true;
    m.frustumCulled = false;
    g.add(m);
  };
  part(1, 1.1, 0, 0);
  part(0.62, 0.6, 0, 0.92);
  for (const s of [-1, 1]) {
    part(0.36, 1.1, s * 0.86, 0.5, s * -0.95);
    part(0.42, 1.1, s * 0.42, -1.0, s * 0.35);
  }
  const d = new THREE.Vector3(...sun).normalize();
  return (t) => {
    const f = clamp((t - from) / long);
    g.visible = f > 0;
    if (!g.visible) return;
    const p = at(t);
    const away = mix(far, near, f);
    g.position.set(p[0] + d.x * away, p[1] + d.y * away + (1 - smooth(f)) * 2.6, p[2] + d.z * away);
    g.lookAt(p[0], p[1], p[2]);
    g.rotateZ(0.5 + t * 1.4);
    g.scale.setScalar(size * (0.7 + 0.5 * f));
  };
}
// A shadow that grows on the ground: something is coming down.
export function shade(parent, { at = [0, 0, 0], from = 0, in: long = 0.9, size = 3, dark = 0.72 } = {}) {
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    uniforms: { a: { value: 0 } },
    vertexShader: `
      varying vec2 q;
      void main() {
        q = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec2 q;
      uniform float a;
      void main() {
        gl_FragColor = vec4(.03, .02, .05, a * smoothstep(1., .55, length(q)));
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(at[0], at[1] + 0.03, at[2]);
  parent.add(mesh);
  return (t) => {
    const f = clamp((t - from) / long);
    mesh.visible = f > 0;
    mesh.scale.setScalar(Math.max(0.01, size * (0.35 + 0.65 * f * f)));
    m.uniforms.a.value = dark * smooth(f);
  };
}
export const flying = (from, to, t, { height = 3, seconds = 0.8, start = 0 } = {}) => {
  const k = clamp((t - start) / seconds);
  return [mix(from[0], to[0], k), mix(from[1], to[1], k) + height * 4 * k * (1 - k), mix(from[2], to[2], k)];
};
export { place };
