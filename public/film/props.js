// More things for people to buy, hug, hold up, put on a wall or sit in. They are made and used like the ones in things.js:
// standing upright on y = 0, looking at the camera, always the same.
import * as THREE from 'three';
import { Batch, add, ball, drift, group, hash, paint, ring, sign, tube } from './kit.js';
import { bar, round } from './people.js';

const TAU = Math.PI * 2;
const { sin, cos, PI, abs } = Math;
// The same words on both sides.
const twice = (g, text, size, [x, y, z], look) => {
  for (const s of [1, -1]) sign(g, text, size, [x, y, s * z], { ...look, turn: s < 0 ? PI : 0 });
};

// ---------- The hull of a small boat: a U that gets narrower and higher towards both ends ----------
const LONG = 4.5; // half its length
const rim = (u) => 1.05 + 0.62 * abs(u) ** 3.2;
const wide = (u) => 0.98 * (1 - abs(u) ** 2.6) + 0.02;
function hull(shrink = 0) {
  const [N, M] = [36, 14];
  const pos = [];
  const index = [];
  for (let i = 0; i <= N; i += 1) {
    const u = (i / N) * 2 - 1;
    const [w, top] = [Math.max(0.01, wide(u) - shrink), rim(u)];
    const low = 0.06 + 0.5 * abs(u) ** 5 + shrink;
    for (let k = 0; k <= M; k += 1) {
      const a = (k / M - 0.5) * PI;
      pos.push(w * Math.sign(sin(a)) * abs(sin(a)) ** 0.75, top - (top - low) * cos(a) ** 0.7, u * (LONG - shrink));
    }
  }
  for (let i = 0; i < N; i += 1)
    for (let k = 0; k < M; k += 1) {
      const [a, b] = [i * (M + 1) + k, (i + 1) * (M + 1) + k];
      if (shrink) index.push(a, b, a + 1, a + 1, b, b + 1);
      else index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export const PROPS = {
  microphone(g) {
    const b = new Batch();
    b.geo('plain', '#23262e', tube(0.085, 0.065, 0.62, 16), [0, 0.31, 0]);
    b.geo('plain', '#e5483b', tube(0.1, 0.1, 0.07, 16), [0, 0.62, 0]);
    b.geo('metal', '#dfe3ea', ball(0.19, 20), [0, 0.8, 0]);
    for (const t of [0, PI / 2]) b.geo('metal', '#8b929e', ring(0.19, 0.014, 26), [0, 0.8, 0], { turn: t });
    b.geo('metal', '#8b929e', ring(0.19, 0.022, 26), [0, 0.8, 0], { tilt: PI / 2 });
    b.build(g);
  },
  soda(g) {
    const b = new Batch();
    b.geo('gloss', '#e5342b', tube(0.29, 0.2, 0.78, 26), [0, 0.39, 0]);
    b.geo('gloss', '#ffffff', tube(0.268, 0.248, 0.2, 26), [0, 0.4, 0]);
    b.geo('gloss', '#ffffff', tube(0.32, 0.32, 0.07, 26), [0, 0.8, 0]);
    b.geo('gloss', '#f2f2f2', tube(0.24, 0.28, 0.06, 26), [0, 0.86, 0]);
    for (let i = 0; i < 4; i += 1)
      b.geo('gloss', i % 2 ? '#ffffff' : '#e5342b', tube(0.035, 0.035, 0.14, 10), [0.05 + i * 0.022, 0.94 + i * 0.136, 0], { roll: -0.16 });
    b.build(g);
    twice(g, 'SODA', [0.4, 0.18], [0, 0.4, 0.262], { ink: '#e5342b', pad: 0 });
  },
  // A bag of chips. It is called crisps, because chips are the bits that fly around when something breaks.
  crisps(g) {
    const b = new Batch();
    b.geo('gloss', '#ffc21f', round(0.78, 1, 0.34, 0.12), [0, 0.52, 0]);
    for (const y of [0.05, 1.0]) b.box('gloss', '#e5342b', [0.8, 0.1, 0.1], [0, y, 0], { bevel: 0.02 });
    b.box('gloss', '#e5342b', [0.7, 0.36, 0.36], [0, 0.62, 0], { bevel: 0.08 });
    for (let i = 0; i < 6; i += 1)
      b.geo('plaster', i % 2 ? '#f6d06a' : '#eebf4e', ball(0.17, 12), [(i - 2.5) * 0.11, 1.1 + 0.06 * (i % 3), 0.04 * (i % 2)], {
        size: [1, 0.86, 0.18],
        turn: i * 1.3,
        roll: i * 0.8,
      });
    b.build(g);
    twice(g, 'CHIPS', [0.62, 0.26], [0, 0.62, 0.184], { ink: '#ffffff', pad: 0 });
  },
  hotdog(g) {
    const b = new Batch();
    const lay = { roll: PI / 2 };
    for (const s of [-1, 1]) b.geo('plaster', '#dd9f50', round(0.3, 1.24, 0.34, 0.14), [0, 0.19, s * 0.17], { ...lay, tilt: s * 0.2 });
    b.geo('plaster', '#c98a3e', round(0.16, 1.2, 0.5, 0.07), [0, 0.08, 0], lay);
    b.geo('gloss', '#b8452a', round(0.29, 1.5, 0.29, 0.14), [0, 0.32, 0], lay);
    for (let i = 0; i < 22; i += 1) {
      const x = (i / 21 - 0.5) * 1.24;
      b.geo('gloss', '#ffcf2e', ball(0.05, 8), [x, 0.465, 0.075 * sin(i * 1.15)]);
    }
    b.build(g);
  },
  // head: 'up' stands it on its stick, with the strings hanging down like hair. dressed: somebody gave it a face and a bow tie.
  mop(g, { head = 'down', dressed = false }) {
    const up = head === 'up';
    const b = new Batch();
    const top = up ? 3.06 : 0.62;
    b.geo('wood', '#c98d54', tube(0.07, 0.07, 3.1, 12), [0, up ? 1.55 : 2.1, 0]);
    b.box('plain', '#3a7fc4', [0.62, 0.22, 0.36], [0, top + (up ? -0.02 : 0), 0], { bevel: 0.08 });
    for (let ring2 = 0; ring2 < 2; ring2 += 1)
      for (let i = 0; i < 20; i += 1) {
        const a = (i / 20) * TAU + ring2 * 0.16;
        if (up && cos(a) > 0.52) continue; // room for its face
        const [w, d] = [0.42 + 0.1 * ring2, 0.3 + 0.08 * ring2];
        const long = (up ? 1.06 : 0.66) * (0.86 + 0.28 * hash(i + ring2 * 31));
        b.geo(
          'fabric',
          ['#f6ecd0', '#e9dab0', '#f1e4c0'][(i + ring2) % 3],
          bar(0.12, long, 0.11, { bevel: 0.04, rings: 3 }),
          [sin(a) * w, top + (up ? 0.12 : 0) - long / 2, cos(a) * d],
          { turn: a, tilt: up ? -0.12 : -0.3 },
        );
      }
    if (up) for (let i = 0; i < 7; i += 1) b.geo('fabric', '#f1e4c0', ball(0.17, 10), [(i - 3) * 0.13, 3.18 - 0.02 * abs(i - 3), 0.02]);
    if (dressed) {
      // a paper plate, a marker, and a lot of time alone
      b.geo('plain', '#fffdf6', tube(0.5, 0.46, 0.05, 32), [0, 2.62, 0.34], { tilt: PI / 2 });
      b.geo('plain', '#e9e4d6', ring(0.49, 0.025, 32), [0, 2.62, 0.37]);
      for (const s of [-1, 1]) {
        b.geo('plain', '#23262e', ball(0.075, 12), [s * 0.17, 2.72, 0.38], { size: [1, 1.25, 0.3] });
        for (let i = -1; i < 2; i += 1)
          b.box('plain', '#23262e', [0.022, 0.09, 0.02], [s * 0.17 + i * 0.055, 2.84, 0.38], { roll: i * -0.4 });
        b.geo('plain', '#ff9aae', ball(0.08, 12), [s * 0.31, 2.55, 0.375], { size: [1, 0.7, 0.2] });
        b.geo('fabric', '#d8406a', bar(0.26, 0.24, 0.1, { bevel: 0.04, rings: 2 }), [s * 0.17, 2.02, 0.2], { roll: s * 0.24 });
      }
      b.geo('plain', '#d23b32', new THREE.TorusGeometry(0.17, 0.034, 8, 18, PI), [0, 2.54, 0.385], { roll: PI });
      b.geo('fabric', '#a82c50', ball(0.08, 10), [0, 2.02, 0.25]);
    }
    b.build(g);
  },
  // A printed photo of an earlier shot. of: what that shot is called, taken: which part of it (0.5 is its middle), crop: [left, top,
  // width] in parts of the picture. The film engine takes it (see develop in director.js).
  photo(g, { of, taken = 0.5, crop = [0, 0.2, 1], tint = '#ffffff', note }) {
    const b = new Batch();
    b.box('plain', tint, [1.16, 1.46, 0.03], [0, 0.73, 0], { bevel: 0.01 });
    b.build(g);
    const paper = new THREE.MeshStandardMaterial({ color: '#d9d4c8', roughness: 0.42 });
    add(g, new THREE.PlaneGeometry(1.0, 1.1), paper, [0, 0.84, 0.0166], { cast: false });
    if (note) sign(g, note, [0.94, 0.2], [0, 0.17, 0.018], { ink: '#3b4a8f', pad: 0 });
    if (of === undefined) return;
    const show = (picture) => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [640, 704];
      const [x, y, w] = crop;
      const wide = w * picture.width;
      c.getContext('2d').drawImage(picture, x * picture.width, y * picture.height, wide, wide * 1.1, 0, 0, c.width, c.height);
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      paper.color.set('#cfcfcf');
      Object.assign(paper, { map, emissiveMap: map, emissiveIntensity: 0.3, needsUpdate: true });
      paper.emissive.set('#ffffff');
    };
    g.userData.photo = { of, taken, show };
  },
  // A hand full of them, spread like cards. of: the names of the shots, the last one in front.
  photos(g, { of = [], taken = 0.5, crop }) {
    of.forEach((name, i) => {
      const f = of.length < 2 ? 0 : (i / (of.length - 1)) * 2 - 1;
      const one = group(g, f * 0.42, -0.1 * f * f, i * 0.05);
      one.rotation.z = f * -0.42;
      PROPS.photo(one, { of: name, taken: [taken].flat()[i % [taken].flat().length], crop: crop?.[i] });
    });
  },
  // For a lake that is not there. tag: how it was sold. stand: on its end, for rooms without a lake.
  canoe(parent, { tint = '#b8452f', tag, patched = true, stand = false }) {
    const g = group(parent, 0, stand ? LONG : 0, 0);
    if (stand) g.rotation.x = PI / 2;
    const b = new Batch();
    b.geo('wood', tint, hull(), [0, 0, 0]);
    b.geo('wood', '#d9a86a', hull(0.07), [0, 0, 0]);
    for (const s of [-1, 1])
      for (let i = 0; i < 26; i += 1) {
        const [u, v] = [(i / 26) * 2 - 1, ((i + 1) / 26) * 2 - 1];
        const [x, y, z] = [s * wide((u + v) / 2) * 0.985, (rim(u) + rim(v)) / 2, ((u + v) / 2) * LONG];
        const [dx, dy, dz] = [s * (wide(v) - wide(u)), rim(v) - rim(u), (v - u) * LONG];
        b.box('wood', '#8a5a34', [0.13, 0.11, Math.hypot(dx, dy, dz) + 0.05], [x, y, z], {
          turn: Math.atan2(dx, dz),
          tilt: -Math.atan2(dy, Math.hypot(dx, dz)),
          bevel: 0.03,
        });
      }
    for (const z of [-2, 1.7]) b.box('wood', '#c98d54', [wide(z / LONG) * 1.78, 0.1, 0.6], [0, 0.84, z]);
    for (let i = -3; i <= 3; i += 1)
      b.box('wood', '#b98046', [wide((i * 1.05) / LONG) * 1.2, 0.05, 0.12], [0, 0.24, i * 1.05], { bevel: 0.02 });
    if (patched) {
      // the tape is newer than the boat
      for (const [z, y, r, c] of [
        [2.2, 0.72, 0.5, '#c9ced6'],
        [-0.6, 0.6, -0.3, '#f2c84b'],
        [-2.7, 0.78, 0.2, '#c9ced6'],
      ])
        for (const s of [-1, 1])
          for (const q of [0.7, -0.7])
            b.box('plain', c, [0.05, 0.2, 0.92], [s * (wide(z / LONG) * 0.97 + 0.02), y, z], { tilt: r + q, roll: s * -0.18, bevel: 0.01 });
      b.geo('plain', '#2a1d16', ball(0.16, 12), [0.94, 0.62, 0.7], { size: [0.2, 1, 1.2] });
    }
    b.build(g);
    if (tag) {
      const t = stand ? group(parent, 0, LONG + 2.5, 1.0) : group(g, 0, rim(1) + 0.24, LONG - 0.14);
      const p = new Batch();
      p.box('plain', '#ffe27a', [1.5, 0.72, 0.05], [0, -0.52, 0.12], { bevel: 0.01 });
      p.geo('plain', '#5a4632', tube(0.02, 0.02, 0.3, 6), [0, -0.06, 0.08], { tilt: 0.3 });
      p.build(t);
      twice(t, tag, [1.36, 0.6], [0, -0.52, 0.15], { ink: '#d23b32', pad: 0.02 });
      parent.userData.live = (time) => {
        t.rotation.z = 0.07 * drift(time * 1.4, 4);
      };
    }
  },
  paddle(g) {
    const b = new Batch();
    b.geo('wood', '#c98d54', tube(0.055, 0.055, 2.5, 10), [0, 2.3, 0]);
    b.box('wood', '#c98d54', [0.42, 0.1, 0.12], [0, 3.58, 0], { bevel: 0.04 });
    b.geo('wood', '#e5483b', ball(0.5, 16), [0, 0.6, 0], { size: [0.62, 1.2, 0.12] });
    b.build(g);
  },
  // For people who are not afraid of the dark at all. power: less of it for a small bed.
  nightlight(g, { power = 13 }) {
    const glow = (tint, bright, geometry, at, size = [1, 1, 1]) => {
      const m = add(g, geometry, paint(tint, 'glow', { power: bright }), at, { cast: false, receive: false });
      m.scale.set(...size);
      return m;
    };
    glow('#ffb81f', 0.95, ball(0.62, 28), [0, 0.62, -0.06], [1, 0.82, 1.16]);
    glow('#ffc533', 1.05, ball(0.44, 28), [0, 1.32, 0.28]);
    glow('#ffb81f', 0.9, ball(0.26, 16), [0, 0.86, -0.82], [0.8, 0.7, 1.1]);
    const b = new Batch();
    b.geo('plain', '#ff7a2e', ball(0.2, 16), [0, 1.24, 0.74], { size: [1.25, 0.42, 0.95] });
    for (const s of [-1, 1]) b.geo('plain', '#1d1822', ball(0.075, 12), [s * 0.2, 1.44, 0.64]);
    for (const s of [-1, 1]) glow('#ff9f12', 0.85, ball(0.34, 14), [s * 0.58, 0.68, -0.12], [0.3, 0.62, 1]);
    b.box('plain', '#fbf7ee', [0.9, 0.14, 1], [0, 0.06, 0], { bevel: 0.05 });
    b.build(g, { cast: false });
    const l = new THREE.PointLight('#ffc65a', power, 13, 1.7);
    l.position.set(0, 1.2, 0.9);
    g.add(l);
  },
  // Over somebody in a bed, up to the arms. The folded edge is at the back, where the head is.
  blanket(g, { tint = '#3f6fd1' }) {
    const b = new Batch();
    b.geo('fabric', tint, round(3.04, 0.94, 3.5, 0.34), [0, 0.32, 0]);
    b.geo('fabric', '#fbf7ee', round(3.08, 0.34, 0.74, 0.14), [0, 0.66, -1.5]);
    for (let i = 0; i < 22; i += 1) {
      const [x, z] = [((i * 0.62) % 2.5) - 1.2, -0.86 + Math.floor(i / 4) * 0.46];
      b.geo('fabric', i % 3 ? '#ffd23f' : '#fbf7ee', ball(0.1, 10), [x, 0.78, z], { size: [1, 0.12, 1] });
      b.geo('fabric', i % 3 ? '#ffd23f' : '#fbf7ee', ball(0.09, 10), [((i * 0.62) % 2.6) - 1.25, 0.14 + 0.4 * hash(i), 1.74], {
        size: [1, 1, 0.12],
      });
    }
    b.build(g);
  },
  // Soap, on whoever forgot to close the roof.
  foam(g) {
    const b = new Batch();
    for (let i = 0; i < 17; i += 1) {
      const [a, up] = [i * 2.4, 1 - i / 17];
      const far = 0.44 * Math.sqrt(1 - up);
      b.geo('gloss', i % 4 ? '#ffffff' : '#e6f4ff', ball(0.17 + 0.1 * hash(i * 1.7), 14), [
        sin(a) * far,
        0.05 + 0.42 * up,
        cos(a) * far * 0.92,
      ]);
    }
    b.build(g);
  },
  photocamera(g) {
    const b = new Batch();
    b.box('leather', '#2a2d36', [0.86, 0.52, 0.34], [0, 0.26, 0], { bevel: 0.08 });
    b.box('metal', '#c9ced6', [0.86, 0.12, 0.36], [0, 0.52, 0], { bevel: 0.04 });
    b.geo('metal', '#8b929e', tube(0.22, 0.24, 0.2, 24), [0, 0.26, 0.24], { tilt: PI / 2 });
    b.geo('glass', '#4a6b9a', ball(0.17, 18), [0, 0.26, 0.31], { size: [1, 1, 0.4] });
    b.box('plain', '#fffbe9', [0.24, 0.15, 0.1], [0.24, 0.66, 0.1], { bevel: 0.03 });
    b.geo('metal', '#e5483b', tube(0.06, 0.06, 0.08, 12), [-0.28, 0.61, 0]);
    b.build(g);
  },
  // Words on a cloth. posts: on two poles in the ground, otherwise it hangs from something. dropAt: when it unrolls.
  // For a bride: a wreath of flowers and white cloth behind the head.
  veil(g) {
    const b = new Batch();
    b.geo('fabric', '#ffffff', round(1.66, 0.2, 1.58, 0.09), [0, 0.98, -0.02]);
    b.geo('fabric', '#fdfbff', round(1.72, 2.5, 0.14, 0.06), [0, -0.2, -0.86], { tilt: 0.1 });
    for (const s of [-1, 1]) b.geo('fabric', '#fdfbff', round(0.1, 1.7, 0.8, 0.05), [s * 0.86, 0.15, -0.5]);
    for (let i = 0; i < 7; i += 1) b.geo('fabric', i % 2 ? '#ff9db8' : '#ffffff', ball(0.15, 10), [-0.72 + i * 0.24, 1.08, 0.72 - Math.abs(i - 3) * 0.05]);
    b.build(g);
  },
  banner(g, { text = 'SALE', wide: w = 7, high: h = 1.7, back = '#5a2d94', ink = '#ffe08a', posts = false, dropAt }) {
    const cloth = group(g, 0, posts ? h + 2.5 : 0, 0);
    const b = new Batch();
    b.box('fabric', back, [w, h, 0.05], [0, -h / 2, 0], { bevel: 0.01 });
    for (const s of [-1, 1]) b.box('fabric', ink, [w, 0.09, 0.06], [0, -h / 2 + s * (h / 2 - 0.12), 0.004], { bevel: 0 });
    b.build(cloth);
    twice(cloth, text, [w * 0.94, h * 0.72], [0, -h / 2, 0.034], { ink, pad: 0.02 });
    const p = new Batch();
    if (posts) {
      for (const s of [-1, 1]) {
        p.geo('wood', '#8a5a34', tube(0.09, 0.09, h + 2.8, 12), [s * (w / 2 + 0.06), (h + 2.8) / 2, 0]);
        p.geo('metal', '#e8c45a', ball(0.17, 14), [s * (w / 2 + 0.06), h + 2.86, 0]);
      }
    } else for (const s of [-1, 1]) p.geo('plain', '#e9e4d8', tube(0.025, 0.025, 2.4, 6), [s * (w / 2 - 0.1), 1.2, 0]);
    p.build(g);
    g.userData.live = (t, k) => {
      cloth.rotation.x = 0.05 * drift(t * 1.3, 7);
      if (dropAt === undefined) return;
      const d = k - dropAt;
      const f = d <= 0 ? 0.02 : Math.min(1, 1 - Math.exp(-d * 11) * cos(d * 24));
      cloth.scale.y = Math.max(0.02, f);
      cloth.visible = d > 0;
    };
  },
  // What it costs. big: for something that stands on the floor.
  pricetag(g, { text = '1 SECRET', back = '#ffd23f', ink = '#d23b32' }) {
    const b = new Batch();
    b.box('metal', '#8b929e', [0.5, 0.05, 0.34], [0, 0.03, 0], { bevel: 0.01 });
    b.box('metal', '#8b929e', [0.06, 0.34, 0.06], [0, 0.18, 0]);
    b.box('plain', back, [1.5, 0.74, 0.06], [0, 0.68, 0], { bevel: 0.02 });
    b.box('plain', '#ffffff', [1.38, 0.62, 0.065], [0, 0.68, 0], { bevel: 0.01 });
    b.build(g);
    twice(g, text, [1.28, 0.54], [0, 0.68, 0.036], { ink, pad: 0.02 });
  },
  // FOR SALE, on a post in the grass. soldAt: when somebody slaps the red bit over it.
  forsale(g, { text = 'FOR SALE', price, soldAt }) {
    const b = new Batch();
    b.box('plain', '#ffffff', [0.22, 3.5, 0.22], [-1.5, 1.75, 0]);
    b.box('plain', '#ffffff', [3.3, 0.2, 0.2], [-0.04, 3.4, 0]);
    b.box('plain', '#ffffff', [2.7, 1.8, 0.1], [0.2, 2.2, 0], { bevel: 0.02 });
    b.box('plain', '#c8261f', [2.7, price ? 1.0 : 1.5, 0.11], [0.2, price ? 2.55 : 2.2, 0], { bevel: 0.02 });
    b.build(g);
    twice(g, text, [2.5, price ? 0.9 : 1.3], [0.2, price ? 2.55 : 2.2, 0.062], { ink: '#ffffff', pad: 0.04 });
    if (price) twice(g, price, [2.5, 0.62], [0.2, 1.68, 0.056], { ink: '#23262e', pad: 0.04 });
    if (soldAt === undefined) return;
    const s = group(g, 0.2, 2.3, 0.09);
    const p = new Batch();
    p.box('plain', '#ffd23f', [3, 0.9, 0.05], [0, 0, 0], { bevel: 0.01 });
    p.build(s);
    sign(s, 'SOLD', [2.8, 0.82], [0, 0, 0.03], { ink: '#23262e', pad: 0.02 });
    g.userData.live = (t, k) => {
      const d = k - soldAt;
      s.visible = d >= 0;
      s.rotation.z = 0.2;
      s.scale.setScalar(1 + 0.8 * Math.exp(-Math.max(0, d) * 24));
    };
  },
  // The big soft brushes of a car wash. flat: the one that goes over the roof. They never stop.
  washbrush(g, { tint = '#3a8fe0', flat = false, tall = 5.2, speed = 5 }) {
    const drum = group(g, 0, flat ? 0 : tall / 2 + 0.3, 0);
    if (flat) drum.rotation.z = PI / 2;
    const spin = group(drum);
    const b = new Batch();
    b.geo('metal', '#8b929e', tube(0.16, 0.16, tall + 0.8, 12), [0, 0, 0]);
    const rows = Math.round(tall / 0.42);
    for (let y = 0; y < rows; y += 1)
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * TAU + y * 0.33;
        const far = 0.62;
        b.geo(
          'fabric',
          y % 4 < 2 ? tint : '#ffffff',
          bar(0.36, 0.44, 1.0, { bevel: 0.1, rings: 2 }),
          [sin(a) * far, (y + 0.5 - rows / 2) * 0.42, cos(a) * far],
          { turn: a + 0.5, roll: 0.2 * (hash(y * 9 + i) - 0.5) },
        );
      }
    b.build(spin);
    if (!flat) {
      const p = new Batch();
      p.geo('metal', '#5a5f6b', tube(0.7, 0.8, 0.3, 20), [0, 0.15, 0]);
      p.build(g);
    }
    g.userData.live = (t) => {
      spin.rotation.y = t * speed;
    };
  },
  // Something to sit on when you own everything.
  crate(g) {
    const b = new Batch();
    for (const y of [0.17, 0.52, 0.88]) {
      for (const s of [-1, 1]) {
        b.box('wood', '#c08a54', [1.7, 0.28, 0.1], [0, y, s * 0.72]);
        b.box('wood', '#b37d48', [0.1, 0.28, 1.4], [s * 0.8, y, 0]);
      }
    }
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box('wood', '#8a5a34', [0.14, 1.04, 0.14], [x * 0.74, 0.52, z * 0.66]);
    for (let i = 0; i < 4; i += 1) b.box('wood', '#c98d54', [0.4, 0.08, 1.54], [(i - 1.5) * 0.43, 1.02, 0]);
    b.build(g);
  },
  // A speaker on a pole or a wall that everybody has to listen to.
  loudspeaker(g, { tall = 0 }) {
    const b = new Batch();
    if (tall) b.box('metal', '#5a5f6b', [0.16, tall, 0.16], [0, tall / 2, -0.16]);
    for (const s of [-1, 1]) {
      b.geo('metal', '#dfe3ea', new THREE.CylinderGeometry(0.56, 0.14, 0.9, 24), [s * 0.62, tall + 0.1, 0.4], { tilt: PI / 2 });
      b.geo('metal', '#8b929e', ring(0.54, 0.05, 24), [s * 0.62, tall + 0.1, 0.85]);
      b.geo('plain', '#3b414d', tube(0.24, 0.24, 0.04, 20), [s * 0.62, tall + 0.1, 0.86], { tilt: PI / 2 });
    }
    b.box('metal', '#5a5f6b', [1.3, 0.14, 0.14], [0, tall + 0.1, -0.1]);
    b.build(g);
  },
};

// How they sit in a hand: [place next to the hand, how it is tipped].
export const PROP_GRIP = {
  microphone: [
    [0, -0.3, 0.16],
    [-0.5, 0, 0],
  ],
  soda: [[0, -0.1, 0.36]],
  crisps: [[0, -0.12, 0.34]],
  hotdog: [[0, 0.18, 0.2]],
  mop: [[0, -1.6, 0.1]],
  photo: [
    [0, -0.06, 0.18],
    [-0.12, 0, 0],
  ],
  photos: [
    [0, 0.05, 0.2],
    [-0.12, 0, 0],
  ],
  paddle: [[0, -2.2, 0.1]],
  photocamera: [[0, -0.06, 0.26]],
  pricetag: [[0, -0.1, 0.2]],
};
