// The rooms behind the doors of the town: school, shop, homes, police station, hospital, town hall and nightclub.
// A shot says "place": "classroom". The middle of the room is [0, 0], the back wall is north (-z), and the camera usually
// looks in from the south. Walls between the camera and the people step aside by themselves, like in a film studio.
import * as THREE from 'three';
import { softBeam } from './light.js';
import { SEAT, TABLE } from './places.js';
import { Batch, add, ball, clamp, dice, group, hash, paint, pick, place, ring, sign, surface, tube } from './kit.js';

const { sin, cos, PI } = Math;
const TOY = ['#e8413c', '#f2b632', '#3f8fd2', '#4fae5b', '#8d5fc9', '#ef7fa8', '#f08a2c', '#35b5a8'];

// ---------- Furniture. Everything stands on the floor at [x, z], turned by "turn" ----------
const at = (b, x, z, turn, work, y = 0) => b.at(place(x, y, z, 0, turn, 0), work);
const F = {
  table(b, x, z, { w = 3, d = 1.8, h = TABLE, turn = 0, tint = '#c98d54', legs = '#5a5f6b' } = {}) {
    at(b, x, z, turn, () => {
      b.box('wood', tint, [w, 0.16, d], [0, h - 0.08, 0], { bevel: 0.05 });
      for (const s of [-1, 1])
        for (const e of [-1, 1])
          b.box('plain', legs, [0.16, h - 0.16, 0.16], [s * (w / 2 - 0.2), (h - 0.16) / 2, e * (d / 2 - 0.2)], { bevel: 0.04 });
    });
  },
  chair(b, x, z, { turn = 0, tint = '#3f8fd2', legs = '#5a5f6b' } = {}) {
    at(b, x, z, turn, () => {
      b.box('plain', tint, [1.1, 0.14, 1.05], [0, SEAT - 0.07, 0], { bevel: 0.05 });
      b.box('plain', tint, [1.1, 0.8, 0.13], [0, SEAT + 0.72, -0.5], { bevel: 0.05, tilt: -0.08 });
      for (const s of [-1, 1]) {
        b.box('plain', legs, [0.1, SEAT + 0.6, 0.1], [s * 0.44, (SEAT + 0.6) / 2, -0.46]);
        b.box('plain', legs, [0.1, SEAT, 0.1], [s * 0.44, SEAT / 2, 0.42]);
      }
    });
  },
  schoolDesk(b, x, z, n) {
    F.table(b, x, z, { w: 2.1, d: 1.2, tint: '#d9a86a' });
    F.chair(b, x, z - 1.25, { tint: TOY[(n * 3) % 8] });
    const r = dice(n + 3);
    if (r() < 0.8) b.box('plain', pick(TOY, r()), [0.62, 0.1, 0.44], [x - 0.4, TABLE + 0.05, z + 0.05], { turn: r() - 0.5 });
    if (r() < 0.6) b.box('plain', '#ffffff', [0.5, 0.02, 0.66], [x + 0.4, TABLE + 0.015, z], { turn: r() - 0.5, bevel: 0 });
    b.geo('plain', '#f2b632', tube(0.03, 0.03, 0.5, 6), [x + 0.76, TABLE + 0.03, z + 0.1], { tilt: PI / 2, turn: r() });
  },
  shelf(b, x, z, { turn = 0, w = 4, h = 4.4, rows = 4, tint = '#8a5a34', seed = 1, goods = 'boxes' } = {}) {
    at(b, x, z, turn, () => {
      const r = dice(seed * 13 + 5);
      for (const s of [-1, 1]) b.box('wood', tint, [0.16, h, 1.1], [s * (w / 2), h / 2, 0]);
      b.box('wood', tint, [w, h, 0.1], [0, h / 2, -0.5]);
      for (let k = 0; k <= rows; k += 1) {
        const y = 0.22 + (k * (h - 0.3)) / rows;
        b.box('wood', tint, [w, 0.12, 1.1], [0, y, 0]);
        if (k === rows) break;
        const high = (h - 0.3) / rows - 0.24;
        let p = -w / 2 + 0.25;
        const same = pick(TOY, r());
        while (p < w / 2 - 0.3) {
          const wide = goods === 'books' ? 0.12 + 0.12 * r() : goods === 'cans' ? 0.34 : 0.42 + 0.3 * r();
          const tall = high * (goods === 'books' ? 0.62 + 0.36 * r() : goods === 'cans' ? 0.62 : 0.5 + 0.45 * r());
          const c = goods === 'cans' ? (r() < 0.8 ? same : pick(TOY, r())) : pick(TOY, r());
          if (r() < 0.93) {
            if (goods === 'cans') {
              b.geo('gloss', c, tube(0.15, 0.15, tall, 12), [p + 0.17, y + 0.06 + tall / 2, 0.25]);
              b.geo('plain', '#f7f2e4', tube(0.154, 0.154, tall * 0.4, 12), [p + 0.17, y + 0.06 + tall / 2, 0.25]);
            } else {
              b.box('plain', c, [wide * 0.94, tall, 0.6], [p + wide / 2, y + 0.06 + tall / 2, 0.15], {
                bevel: 0.025,
                roll: goods === 'books' && r() < 0.1 ? 0.16 : 0,
              });
              if (goods !== 'books')
                b.box('plain', '#fbf4e2', [wide * 0.6, tall * 0.34, 0.02], [p + wide / 2, y + 0.06 + tall * 0.55, 0.46], { bevel: 0 });
            }
          }
          p += wide + 0.02;
        }
      }
    });
  },
  counter(b, x, z, { turn = 0, w = 6, h = 2, tint = '#4fa39a', top = '#e9dfcb' } = {}) {
    at(b, x, z, turn, () => {
      b.box('boards', tint, [w, h - 0.18, 1.3], [0, (h - 0.18) / 2, 0]);
      b.box('plain', top, [w + 0.3, 0.2, 1.6], [0, h - 0.1, 0], { bevel: 0.06 });
      b.box('plain', '#3b3642', [w, 0.24, 1.36], [0, 0.12, 0]);
    });
  },
  sofa(b, x, z, { turn = 0, tint = '#6b5bd6', w = 4.4 } = {}) {
    at(b, x, z, turn, () => {
      b.box('fabric', tint, [w, 0.6, 1.9], [0, 0.42, 0], { bevel: 0.14 });
      for (const s of [-1, 1]) {
        b.box('fabric', tint, [w / 2 - 0.5, 0.42, 1.5], [s * (w / 4 - 0.2), 0.88, 0.14], { bevel: 0.15 });
        b.box('fabric', tint, [w / 2 - 0.5, 1.2, 0.5], [s * (w / 4 - 0.2), 1.56, -0.62], { bevel: 0.18, tilt: -0.12 });
        b.box('fabric', tint, [0.56, 1.35, 1.9], [s * (w / 2 - 0.16), 0.82, 0], { bevel: 0.18 });
      }
      b.box('fabric', '#f2b632', [0.8, 0.8, 0.26], [-w / 2 + 0.95, 1.44, -0.2], { bevel: 0.11, tilt: -0.3, turn: 0.3 });
    });
  },
  bed(b, x, z, { turn = 0, tint = '#3f8fd2', w = 2.6 } = {}) {
    at(b, x, z, turn, () => {
      b.box('wood', '#a8703f', [w + 0.2, 0.5, 5], [0, 0.5, 0]);
      b.box('wood', '#a8703f', [w + 0.3, 2.5, 0.24], [0, 1.25, -2.5]);
      b.box('wood', '#a8703f', [w + 0.3, 1.5, 0.24], [0, 0.75, 2.5]);
      b.box('fabric', '#f7f3ea', [w, 0.5, 4.8], [0, 0.95, 0], { bevel: 0.18 });
      b.box('fabric', tint, [w + 0.24, 0.42, 3.3], [0, 1.12, 0.78], { bevel: 0.17 });
      b.box('fabric', '#ffffff', [w + 0.26, 0.44, 0.5], [0, 1.13, -0.8], { bevel: 0.17 });
      b.box('fabric', '#ffffff', [w * 0.72, 0.4, 0.9], [0, 1.34, -1.8], { bevel: 0.18, tilt: 0.16 });
    });
  },
  plant(b, x, z, { s = 1, tint = '#4fa052' } = {}) {
    b.geo('plain', '#c9694a', tube(0.42 * s, 0.32 * s, 0.7 * s, 18), [x, 0.35 * s, z]);
    for (let i = 0; i < 9; i += 1) {
      const a = i * 2.4;
      b.geo(
        'plain',
        i % 3 ? tint : '#3c8646',
        ball(0.5 * s, 10),
        [x + cos(a) * 0.34 * s, (1.3 + 0.16 * (i % 3) * 2) * s, z + sin(a) * 0.34 * s],
        { size: [0.36, 1.25, 0.16], turn: -a, tilt: 0.42 },
      );
    }
  },
  lamp(b, x, z, lights, { h = 3.6, tint = '#f2c14b' } = {}) {
    b.geo('metal', '#3b3642', tube(0.5, 0.55, 0.12, 20), [x, 0.06, z]);
    b.geo('metal', '#3b3642', tube(0.05, 0.05, h, 8), [x, h / 2, z]);
    b.geo('fabric', tint, tube(0.4, 0.66, 0.76, 20), [x, h, z]);
    lights.push([x, h - 0.1, z]);
  },
  rug(b, x, z, w, d, [one, two], { turn = 0 } = {}) {
    at(b, x, z, turn, () => {
      b.box('carpet', one, [w, 0.05, d], [0, 0.025, 0], { bevel: 0 });
      b.box('carpet', two, [w - 0.7, 0.02, d - 0.7], [0, 0.055, 0], { bevel: 0 });
      b.box('carpet', one, [w - 1.5, 0.02, d - 1.5], [0, 0.065, 0], { bevel: 0 });
    });
  },
  bench(b, x, z, { turn = 0, w = 5, tint = '#d9a86a', h = SEAT } = {}) {
    at(b, x, z, turn, () => {
      b.box('wood', tint, [w, 0.16, 0.85], [0, h - 0.08, 0]);
      for (const s of [-1, 1]) b.box('plain', '#5a5f6b', [0.16, h - 0.16, 0.7], [s * (w / 2 - 0.4), (h - 0.16) / 2, 0]);
    });
  },
  bin(b, x, z, tint = '#5a5f6b') {
    b.geo('metal', tint, tube(0.46, 0.38, 1.1, 18), [x, 0.55, z]);
    b.geo('plain', '#f7f2e4', ball(0.2, 8), [x + 0.1, 1.08, z]);
  },
};

// ---------- What you see through a window, and the light that falls in ----------
const views = new Map();
function outside(dark) {
  if (views.has(dark)) return views.get(dark);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 400);
  const r = dice(9);
  for (const [at, tint] of dark
    ? [
        [0, '#101a3e'],
        [0.7, '#33477c'],
        [1, '#4c5f92'],
      ]
    : [
        [0, '#7fc0f2'],
        [0.75, '#d6eefc'],
        [1, '#f6f3e4'],
      ])
    sky.addColorStop(at, tint);
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 512);
  const soft = (x, y, w, h, tint, b = 16) => {
    g.fillStyle = tint;
    g.beginPath();
    g.roundRect(x, y, w, h, b);
    g.fill();
  };
  if (dark) {
    for (let i = 0; i < 40; i += 1) {
      g.fillStyle = `rgba(255,248,225,${0.3 + 0.6 * r()})`;
      g.fillRect(r() * 512, r() * 250, 2.5, 2.5);
    }
    soft(360, 60, 62, 62, '#fff3cf', 20);
  } else
    for (const [x, y, w] of [
      [40, 90, 150],
      [90, 62, 90],
      [300, 150, 170],
      [350, 120, 80],
    ])
      soft(x, y, w, 46, 'rgba(255,255,255,.92)');
  for (let i = 0; i < 9; i += 1)
    soft(i * 62 - 30, 330 - 50 * r(), 92, 260, dark ? pick(['#16223f', '#1b2a4a'], r()) : pick(['#6fae5a', '#5c9c48', '#84bd63'], r()), 30);
  for (const [x, w, y, wall, roof] of [
    [20, 130, 352, '#d9694f', '#5b3f48'],
    [210, 120, 370, '#e8b23e', '#7a3b34'],
    [380, 140, 346, '#4f9fb5', '#3f4a63'],
  ]) {
    soft(x - 10, y - 34, w + 20, 60, dark ? '#0f1730' : roof, 8);
    soft(x, y, w, 200, dark ? '#202c50' : wall, 4);
    for (const o of [0.16, 0.6]) soft(x + w * o, y + 24, w * 0.24, 42, dark ? '#ffce7a' : '#eaf6ff', 3);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map });
  m.color.setScalar(dark ? 0.75 : 1.25);
  views.set(dark, m);
  return m;
}
// The sun through a window: a bright patch on the floor with the shadow of the frame, and dust in the air between.
let patch = null;
let haze = null;
function sunIn(g, o, deep) {
  if (!patch) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#000';
    x.fillRect(0, 0, 128, 128);
    for (let i = 6; i > 0; i -= 1) {
      x.fillStyle = `rgba(255,255,255,${0.2 + 0.13 * (6 - i)})`;
      for (const [a, b] of [
        [8, 8],
        [68, 8],
        [8, 68],
        [68, 68],
      ])
        x.fillRect(a - i + 1, b - i + 1, 50 + i * 2 - 2, 50 + i * 2 - 2);
    }
    patch = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(c),
      color: '#ffcf8a',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    patch.color.multiplyScalar(0.42);
    haze = new THREE.MeshBasicMaterial({
      color: '#ffdca6',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexColors: true,
    });
    haze.color.multiplyScalar(0.045);
  }
  const land = (x, y) => {
    const s = y / 0.8;
    return [x + 0.34 * s, 0.03, 0.92 * s];
  };
  const [l, r2, lo, hi] = [o.x - o.w / 2, o.x + o.w / 2, o.y - o.h / 2, o.y + o.h / 2];
  if (land(0, hi)[2] > deep) return;
  const quad = (points, uv, col, mat) => {
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    q.setIndex([0, 1, 2, 0, 2, 3]);
    q.computeVertexNormals();
    const m = add(g, q, mat, [0, 0, 0], { cast: false, receive: false });
    m.renderOrder = 3;
    return m;
  };
  const white = Array(12).fill(1);
  quad([land(l, lo), land(r2, lo), land(r2, hi), land(l, hi)], [0, 0, 1, 0, 1, 1, 0, 1], white, patch);
  for (let i = 0; i < 9; i += 1) {
    const x = l + ((i + 0.5) / 9) * o.w;
    const fade = [1, 1, 1, 1, 1, 1, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12];
    quad([[x, lo, 0.05], [x, hi, 0.05], land(x, hi), land(x, lo)], [0, 0, 0, 1, 1, 1, 1, 0], fade, haze);
  }
}

// ---------- Four walls, a floor and a ceiling ----------
// Every wall is its own piece, so it can step aside. holes: windows and doors, { on: 'N', x, y, w, h, kind }.
function shell(
  {
    w,
    d,
    h,
    wall = '#f0e2c6',
    low = null,
    floor = ['wood', '#c08a57'],
    trim = '#ffffff',
    skin = 'plaster',
    holes = [],
    ceiling = '#f7f1e4',
  },
  dark,
) {
  const root = new THREE.Group();
  const walls = [];
  const b0 = new Batch();
  b0.box(floor[0], floor[1], [w + 0.6, 0.3, d + 0.6], [0, -0.15, 0], { bevel: 0 });
  b0.box(floor[0], floor[1], [w + 14, 0.3, 16], [0, -0.151, d / 2 + 8.3], { bevel: 0 });
  /* a low camera never sees where the set ends */ b0.build(root);
  const glass = outside(dark);
  const lights = [];
  const sides = {
    N: { long: w, turn: 0, at: [0, 0, -d / 2] },
    S: { long: w, turn: PI, at: [0, 0, d / 2] },
    W: { long: d, turn: PI / 2, at: [-w / 2, 0, 0] },
    E: { long: d, turn: -PI / 2, at: [w / 2, 0, 0] },
  };
  for (const [name, side] of Object.entries(sides)) {
    const g = group(root, ...side.at);
    g.rotation.y = side.turn;
    const b = new Batch();
    b.box(skin, wall, [side.long + 0.4, h, 0.3], [0, h / 2, -0.15], { bevel: 0 });
    if (low) b.box(low[0], low[1], [side.long, low[2], 0.08], [0, low[2] / 2, 0.02], { bevel: 0.02 });
    if (low) b.box('plain', trim, [side.long, 0.16, 0.14], [0, low[2] + 0.08, 0.04]);
    b.box('plain', trim, [side.long, 0.34, 0.14], [0, 0.17, 0.05], { bevel: 0.04 });
    b.box('plain', trim, [side.long, 0.24, 0.16], [0, h - 0.12, 0.05]);
    for (const o of holes.filter((x) => x.on === name)) {
      const [x, y] = [o.x ?? 0, o.y ?? 0];
      if (o.kind === 'window') {
        add(g, new THREE.PlaneGeometry(o.w, o.h), glass, [x, y, 0.03], { cast: false, receive: false });
        if (!dark && (name === 'W' || name === 'E')) sunIn(g, { ...o, x, y }, w);
        for (const s of [-1, 1]) {
          b.box('plain', trim, [0.18, o.h + 0.36, 0.2], [x + s * (o.w / 2 + 0.05), y, 0.08]);
          b.box('plain', trim, [o.w + 0.4, 0.18, 0.24], [x, y + s * (o.h / 2 + 0.05), 0.08]);
        }
        b.box('plain', trim, [0.1, o.h, 0.1], [x, y, 0.07]);
        b.box('plain', trim, [o.w, 0.1, 0.1], [x, y, 0.07]);
        b.box('plain', trim, [o.w + 0.6, 0.12, 0.42], [x, y - o.h / 2 - 0.14, 0.18]);
        if (o.curtain)
          for (const s of [-1, 1])
            for (let i = 0; i < 4; i += 1)
              b.box('fabric', o.curtain, [0.24, o.h + 0.8, 0.16], [x + s * (o.w / 2 + 0.42 - i * 0.2), y - 0.1, 0.24 + 0.05 * (i % 2)], {
                bevel: 0.07,
              });
      }
      if (o.kind === 'door') {
        b.box('plain', trim, [o.w + 0.5, o.h + 0.25, 0.16], [x, (o.h + 0.25) / 2, 0.03]);
        b.box('wood', o.tint || '#8a5a34', [o.w, o.h, 0.16], [x, o.h / 2, 0.09], { bevel: 0.03 });
        for (const yy of [0.3, 0.72])
          b.box('wood', o.tint || '#8a5a34', [o.w * 0.66, o.h * 0.28, 0.08], [x, o.h * yy, 0.19], { bevel: 0.03 });
        b.geo('metal', '#e9c45a', ball(0.13, 12), [x + o.w * 0.38, o.h * 0.48, 0.26]);
        if (o.glass) add(g, new THREE.PlaneGeometry(o.w * 0.5, o.h * 0.24), glass, [x, o.h * 0.74, 0.24], { cast: false, receive: false });
        if (o.says) sign(g, o.says, [o.w * 0.9, 0.42], [x, o.h + 0.62, 0.05], { ink: '#ffffff', back: '#3b3642', pad: 0.06 });
      }
    }
    b.build(g, { cast: false });
    walls.push({ g, side, name });
  }
  // Hardly any light reaches a ceiling from below, so it brings a little of its own.
  const top = group(root, 0, h, 0);
  const c = new Batch();
  c.box('plaster', ceiling, [w + 0.6, 0.3, d + 0.6], [0, 0.15, 0], { bevel: 0 });
  const lid = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: surface('plaster').map,
    roughness: 1,
    emissive: ceiling,
    emissiveIntensity: dark ? 0.1 : 0.5,
  });
  c.build(top, { cast: false, make: () => lid });
  return { root, walls, top, h, w, d, lights, on: Object.fromEntries(walls.map((x) => [x.name, x.g])) };
}
const tubes = (s, spots, { w = 3.4, tint = '#fff6e2', power = 2.4 } = {}) => {
  for (const [x, z] of spots) {
    add(s.top, new THREE.BoxGeometry(w, 0.1, 0.5), paint(tint, 'glow', { power }), [x, -0.12, z], { cast: false, receive: false });
    add(s.top, new THREE.BoxGeometry(w + 0.2, 0.12, 0.66), paint('#d9d4c8'), [x, -0.05, z], { cast: false });
  }
};
const poster = (g, text, x, y, { w = 1.7, h = 2.1, ink = '#ffffff', back = '#d23b32', roll = 0 } = {}) => {
  const m = sign(g, text, [w, h], [x, y, 0.06], { ink, back, border: ink, pad: 0.16 });
  m.rotation.z = roll;
  return m;
};

// ---------- The rooms. Where people go in them is in places.js ----------
const ROOMS = {
  classroom(dark) {
    const s = shell(
      {
        w: 17,
        d: 15,
        h: 7,
        wall: '#cfe3d4',
        low: ['boards', '#e9dcc0', 2.1],
        floor: ['boards', '#c99a62'],
        holes: [
          { on: 'W', kind: 'window', x: -4, y: 3.9, w: 3, h: 2.8 },
          { on: 'W', kind: 'window', x: 0, y: 3.9, w: 3, h: 2.8 },
          { on: 'W', kind: 'window', x: 4, y: 3.9, w: 3, h: 2.8 },
          { on: 'E', kind: 'door', x: -4.8, w: 2.2, h: 4.3, glass: true, tint: '#c4694a', says: 'EXIT (WALK)' },
        ],
      },
      dark,
    );
    const b = new Batch();
    b.build(s.root);
    const n = s.on.N;
    const f = new Batch();
    f.box('wood', '#8a5a34', [9.4, 3.9, 0.16], [0, 4.1, 0.08]);
    f.box('plain', '#2f5b4a', [9, 3.5, 0.1], [0, 4.1, 0.16], { bevel: 0.02 });
    f.box('wood', '#8a5a34', [9.2, 0.14, 0.36], [0, 2.18, 0.26]);
    for (const x of [-1.4, -1, 2.2]) f.box('plain', '#ffffff', [0.26, 0.09, 0.09], [x, 2.3, 0.28]);
    f.geo('plain', '#fffdf4', tube(0.62, 0.62, 0.12, 24), [6.4, 5.7, 0.1], { tilt: PI / 2 });
    f.box('plain', '#23262e', [0.06, 0.46, 0.04], [6.4, 5.86, 0.19]);
    f.box('plain', '#23262e', [0.34, 0.06, 0.04], [6.54, 5.7, 0.19]);
    f.build(n);
    s.board = sign(n, 'TODAY: DO NOT RUN\n1 + 1 = 41', [8.2, 2.9], [0, 4.1, 0.24], { ink: '#f3f6ee', pad: 0.16 });
    poster(n, 'SIT\nSTILL', -6.4, 4.6, { back: '#3f8fd2' });
    poster(s.on.E, 'NO\nRUNNING', 1.6, 4.2);
    poster(s.on.E, 'RUNNING?\nWHY?', 4.6, 4.3, { back: '#f2b632', ink: '#3b2d1c', roll: 0.04 });
    tubes(s, [
      [-4, -2],
      [4, -2],
      [-4, 3.4],
      [4, 3.4],
    ]);
    const m = new Batch();
    for (const [k, z] of [-0.6, 2.4, 5.4].entries())
      for (const [i, x] of [-5, -1.7, 1.7, 5].entries()) at(m, x, z, PI, () => F.schoolDesk(m, 0, 0, k * 4 + i));
    F.table(m, 3.6, -4.9, { w: 3.4, d: 1.5 });
    m.geo('plain', '#e8413c', ball(0.2, 12), [2.6, TABLE + 0.2, -4.9]);
    m.box('plain', '#3f8fd2', [0.7, 0.36, 0.5], [4.5, TABLE + 0.18, -4.9]);
    m.geo('plain', '#4fa3c9', ball(0.42, 16), [3.6, TABLE + 0.62, -5.0]);
    m.geo('wood', '#8a5a34', tube(0.24, 0.3, 0.14, 14), [3.6, TABLE + 0.07, -5.0]);
    F.shelf(m, -7.6, 5.2, { turn: PI / 2, w: 3.4, h: 2.8, rows: 2, goods: 'books', seed: 4 });
    F.plant(m, -7.5, -6.4, { s: 1.2 });
    F.bin(m, 7.4, -1.4);
    m.build(s.root);
    return { ...s };
  },
  hallway(dark) {
    const s = shell(
      {
        w: 10,
        d: 30,
        h: 6.6,
        wall: '#f3dfae',
        low: ['tile', '#4f9fb5', 1.5],
        floor: ['tile', '#e6ddca'],
        holes: [
          { on: 'N', kind: 'window', y: 3.9, w: 5, h: 3 },
          { on: 'E', kind: 'door', x: 5, w: 2.2, h: 4.3, tint: '#4f7fc4', glass: true, says: 'ROOM 1' },
          { on: 'E', kind: 'door', x: -6, w: 2.2, h: 4.3, tint: '#4f7fc4', glass: true, says: 'ROOM 41' },
          { on: 'W', kind: 'door', x: 9, w: 2.2, h: 4.3, tint: '#c4694a', glass: true, says: 'HEAD TEACHER' },
        ],
      },
      dark,
    );
    for (const [side, spans] of [
      ['W', [[-13, 6.4]]],
      [
        'E',
        [
          [-13, -8.4],
          [-3.6, 2.6],
          [7.6, 13],
        ],
      ],
    ]) {
      const b = new Batch();
      for (const [a, z] of spans) {
        let i = 0;
        for (let x = a; x < z - 0.6; x += 1.12, i += 1) {
          const tint = i % 4 === 3 ? '#e8b23e' : '#e05a45';
          b.box('metal', tint, [1.06, 4.4, 0.7], [x + 0.56, 2.2, 0.36], { bevel: 0.05 });
          for (const y of [3.5, 3.7, 3.9]) b.box('plain', '#7a2d22', [0.5, 0.06, 0.03], [x + 0.56, y, 0.72], { bevel: 0 });
          b.box('metal', '#d9dde4', [0.09, 0.4, 0.09], [x + 0.9, 2.3, 0.74]);
        }
      }
      b.build(s.on[side]);
    }
    poster(s.on.W, 'WALK.\nOR ELSE.', 7, 3.8);
    poster(s.on.E, 'BE EARLY\nSLOWLY', 3.6, 4.0, { back: '#4fae5b', w: 1.4 });
    const m = new Batch();
    m.box('plain', '#4f9fb5', [1.2, 0.02, 29], [-1.6, 0.01, 0], { bevel: 0 });
    m.box('plain', '#4f9fb5', [1.2, 0.02, 29], [1.6, 0.01, 0], { bevel: 0 });
    F.bin(m, -4.3, 7.6, '#4f9fb5');
    m.box('metal', '#cfd4db', [1.1, 0.7, 0.8], [4.5, 2.1, 6.9], { turn: PI / 2 });
    m.build(s.root);
    tubes(
      s,
      [
        [0, -11],
        [0, -5.5],
        [0, 0],
        [0, 5.5],
        [0, 11],
      ],
      { w: 4 },
    );
    return { ...s };
  },
  canteen(dark) {
    const s = shell(
      {
        w: 20,
        d: 17,
        h: 7.4,
        wall: '#f7e3c0',
        low: ['tile', '#7fc4a8', 2],
        floor: ['tile', '#e9e2d2'],
        holes: [
          { on: 'W', kind: 'window', x: -4, y: 4.4, w: 4, h: 2.8 },
          { on: 'W', kind: 'window', x: 3, y: 4.4, w: 4, h: 2.8 },
          { on: 'E', kind: 'door', x: 4, w: 2.4, h: 4.4, tint: '#c4694a', glass: true },
        ],
      },
      dark,
    );
    const m = new Batch();
    for (const x of [-5.6, 0.2, 6])
      for (const z of [0.6, 5.2]) {
        F.table(m, x, z, { w: 4.6, d: 1.7, tint: '#f2b632' });
        for (const e of [-1, 1]) F.bench(m, x, z + e * 1.5, { w: 4.4, tint: '#e05a45' });
        for (const k of [-1.3, 0.9]) {
          m.box('plain', '#6fb1d9', [1, 0.08, 0.7], [x + k, TABLE + 0.04, z + 0.3]);
          m.geo('plain', '#fffdf4', tube(0.26, 0.2, 0.12, 16), [x + k - 0.2, TABLE + 0.13, z + 0.3]);
          m.geo('plain', pick(TOY, hash(x + k)), ball(0.16, 10), [x + k + 0.26, TABLE + 0.16, z + 0.24]);
        }
      }
    F.counter(m, -2, -5.8, { w: 12, h: 2.2, tint: '#4fa39a' });
    for (let i = 0; i < 6; i += 1) {
      m.box('metal', '#cfd4db', [1.5, 0.16, 1], [-7 + i * 2, 2.24, -5.8]);
      for (let k = 0; k < 5; k += 1)
        m.geo('plain', ['#8fcf58', '#e8a63c', '#c9694a', '#f7e6a8', '#d8406a', '#8a5a34'][i], ball(0.22, 8), [
          -7.5 + i * 2 + 0.26 * k,
          2.4,
          -5.8 + 0.3 * (hash(i + k * 3) - 0.5),
        ]);
    }
    m.build(s.root);
    sign(s.on.N, 'TODAY: SOUP', [8, 1.3], [-2, 5.7, 0.08], { ink: '#fff6e2', back: '#3b3642', pad: 0.12 });
    poster(s.on.N, 'NO\nRUNNING\nWITH SOUP', 6.6, 4.4, { h: 2.6, w: 2 });
    tubes(s, [
      [-5, -3],
      [5, -3],
      [-5, 3],
      [5, 3],
    ]);
    return { ...s };
  },
  gym(dark) {
    const s = shell(
      {
        w: 30,
        d: 21,
        h: 11,
        wall: '#f3ead6',
        low: ['fabric', '#3f6fc4', 3],
        floor: ['boards', '#dba561'],
        skin: 'brick',
        holes: [
          { on: 'N', kind: 'window', x: -8, y: 8.4, w: 5, h: 2.2 },
          { on: 'N', kind: 'window', x: 0, y: 8.4, w: 5, h: 2.2 },
          { on: 'N', kind: 'window', x: 8, y: 8.4, w: 5, h: 2.2 },
          { on: 'E', kind: 'door', x: 6, w: 3, h: 4.6, tint: '#c4694a', glass: true, says: 'NO RUNNING' },
        ],
      },
      dark,
    );
    const m = new Batch();
    const line = (x, z, w, d, tint = '#ffffff') => m.box('plain', tint, [w, 0.02, d], [x, 0.01, z], { bevel: 0 });
    line(0, 0, 0.16, 18);
    for (const e of [-1, 1]) {
      line(0, e * 9, 26, 0.16);
      line(e * 13, 0, 0.16, 18);
      line(e * 10.6, -2.4, 4.8, 0.14);
      line(e * 10.6, 2.4, 4.8, 0.14);
      line(e * 8.2, 0, 0.14, 4.9);
      m.box('plain', '#e8efe9', [5, 0.015, 4.7], [e * 10.6, 0.006, 0], { bevel: 0 });
    }
    m.geo('plain', '#ffffff', ring(2.4, 0.08, 48), [0, 0, 0], { tilt: PI / 2, size: [1, 1, 0.2] });
    for (const e of [-1, 1])
      at(m, e * 14.2, 0, (-e * PI) / 2, () => {
        m.box('metal', '#5a5f6b', [0.3, 0.3, 1.6], [0, 6.6, -0.1]);
        m.box('plain', '#ffffff', [3.6, 2.4, 0.14], [0, 6.9, 0.7]);
        m.box('plain', '#e05a45', [1.2, 0.9, 0.03], [0, 6.6, 0.79]);
        m.box('plain', '#ffffff', [1, 0.7, 0.04], [0, 6.6, 0.8]);
        m.geo('metal', '#f08a2c', ring(0.62, 0.07, 26), [0, 6.0, 1.5], { tilt: PI / 2 });
        for (let i = 0; i < 12; i += 1) {
          const a = i * 0.524;
          m.box('plain', '#ffffff', [0.03, 0.85, 0.03], [cos(a) * 0.5, 5.55, 1.5 + sin(a) * 0.5], {
            roll: cos(a) * -0.25,
            tilt: sin(a) * 0.25,
          });
        }
      });
    for (let i = 0; i < 3; i += 1) {
      m.box('wood', '#c08a57', [20, 0.2, 1.3], [-1, 1.1 + i * 0.95, -8.2 - i * 1.0 + 0.9]);
      m.box('plain', '#4a5a7a', [20, 0.9 + i * 0.95, 0.9], [-1, (0.9 + i * 0.95) / 2, -8.4 - i * 1.0 + 0.9]);
    }
    m.geo('plain', '#e8792c', ball(0.44, 20), [6, 0.44, 4.4]);
    m.geo('plain', '#3f8fd2', ball(0.5, 20), [-7.4, 0.5, 3]);
    for (let i = 0; i < 4; i += 1)
      m.box('fabric', i % 2 ? '#3f6fc4' : '#e05a45', [4, 0.34, 2.2], [11.5, 0.17 + i * 0.35, -6.4], { bevel: 0.1, turn: 0.04 * i });
    m.build(s.root);
    sign(s.on.W, 'HOME 0\nVISITORS 41', [5.2, 2.4], [0, 8.8, 0.1], { ink: '#ffd23f', back: '#23262e', pad: 0.14, lit: 1.2 });
    tubes(
      s,
      [
        [-8, -4],
        [0, -4],
        [8, -4],
        [-8, 4],
        [0, 4],
        [8, 4],
      ],
      { w: 5 },
    );
    return { ...s };
  },
  home(dark) {
    const s = shell(
      {
        w: 15,
        d: 12,
        h: 6.4,
        wall: '#f2d9b8',
        floor: ['boards', '#a9713f'],
        low: null,
        holes: [
          { on: 'W', kind: 'window', x: 1, y: 3.6, w: 3.4, h: 2.8, curtain: '#e8705a' },
          { on: 'N', kind: 'door', x: 5.2, w: 2.2, h: 4.4, tint: '#4f7fc4' },
        ],
      },
      dark,
    );
    const m = new Batch();
    const lights = [];
    F.rug(m, -0.4, 0.8, 8, 5, ['#c4504a', '#f2d9a8']);
    F.sofa(m, -0.4, -2.6, { tint: '#4f8f8a' });
    F.table(m, -0.4, 0.4, { w: 2.8, d: 1.4, h: 0.8, tint: '#8a5a34' });
    m.box('plain', '#f7f2e4', [0.6, 0.05, 0.42], [-0.9, 0.84, 0.3], { turn: 0.3 });
    m.geo('plain', '#e8413c', tube(0.16, 0.14, 0.3, 14), [0.3, 0.96, 0.5]);
    F.lamp(m, -4.4, -3.8, lights);
    F.plant(m, 3, -5, { s: 1.3 });
    F.shelf(m, -6.2, -5.1, { w: 2.2, h: 4.2, rows: 4, goods: 'books', seed: 8 });
    at(m, 6.6, 1.4, -PI / 2, () => {
      m.box('wood', '#8a5a34', [3.6, 1, 1.1], [0, 0.5, 0]);
      m.box('plain', '#1d1a22', [3, 1.9, 0.24], [0, 2.1, 0], { bevel: 0.08 });
      m.box('gloss', '#33506a', [2.7, 1.6, 0.05], [0, 2.1, 0.13]);
    });
    m.build(s.root);
    const f = new Batch();
    for (const [x, y, w, h, c] of [
      [-3.4, 4.2, 1.5, 1.8, '#6fb1d9'],
      [-1.2, 4.5, 1.9, 1.4, '#8fcf58'],
      [1.2, 4.1, 1.3, 1.6, '#f0a35e'],
    ]) {
      f.box('wood', '#6b4630', [w + 0.2, h + 0.2, 0.1], [x, y, 0.06]);
      f.box('plain', c, [w, h, 0.04], [x, y, 0.12]);
      f.box('plain', '#edbd96', [0.4, 0.4, 0.03], [x, y + 0.12, 0.15], { bevel: 0.01 });
      f.box('plain', pick(TOY, hash(x)), [0.7, h * 0.3, 0.03], [x, y - h * 0.28, 0.15], { bevel: 0.01 });
    }
    f.build(s.on.N);
    return { ...s, lights };
  },
  kitchen(dark) {
    const s = shell(
      {
        w: 14,
        d: 12,
        h: 6.4,
        wall: '#cfe6ea',
        floor: ['tile', '#f3ead8'],
        low: null,
        holes: [
          { on: 'N', kind: 'window', x: 0.4, y: 4.2, w: 2.8, h: 2, curtain: '#f2b632' },
          { on: 'E', kind: 'door', x: 2, w: 2.2, h: 4.4, tint: '#e9dcc0' },
        ],
      },
      dark,
    );
    const m = new Batch();
    const lights = [];
    F.counter(m, 0.4, -5.2, { w: 7.4, h: 2.1, tint: '#e8f0f0', top: '#c98d54' });
    for (const x of [-2.4, -0.6, 1.4, 3.2]) {
      m.box('plain', '#ffffff', [1.6, 1.4, 0.08], [x, 1.05, -4.52]);
      m.geo('metal', '#8a8f9c', ball(0.07, 8), [x + 0.6, 1.5, -4.44]);
    }
    m.box('metal', '#cfd4db', [1.7, 0.1, 1], [0.4, 2.12, -5.2]);
    m.geo('metal', '#cfd4db', tube(0.05, 0.05, 0.8, 8), [0.4, 2.5, -5.7]);
    for (const x of [-3.2, 3.8]) {
      m.box('plain', '#ffffff', [2.4, 1.7, 1], [x, 4.8, -5.4]);
      m.box('plain', '#e8f0f0', [1.1, 1.5, 0.06], [x - 0.58, 4.8, -4.88]);
      m.box('plain', '#e8f0f0', [1.1, 1.5, 0.06], [x + 0.58, 4.8, -4.88]);
    }
    m.box('gloss', '#e05a45', [2.1, 4.6, 1.7], [-5.4, 2.3, -4.9], { bevel: 0.22 });
    m.box('plain', '#7a2d22', [2.12, 0.05, 1.72], [-5.4, 3.1, -4.9]);
    m.box('metal', '#e9ecef', [0.1, 1.2, 0.14], [-4.6, 3.9, -4.0]);
    m.box('metal', '#e9ecef', [0.1, 1.6, 0.14], [-4.6, 2, -4.0]);
    m.box('plain', '#fff27a', [0.4, 0.4, 0.02], [-5.6, 3.8, -4.03], { roll: 0.1, bevel: 0 });
    F.table(m, 0, 1, { w: 4, d: 2.4 });
    F.rug(m, 0, 1, 7, 5.4, ['#e9b44c', '#f7e8c4']);
    const list = [
      [-1, -0.9, 0],
      [1, -0.9, 0],
      [-1, 2.9, 180],
      [1, 2.9, 180],
    ];
    for (const [x, z, t] of list) F.chair(m, x, z, { turn: (t * PI) / 180, tint: '#e9dcc0', legs: '#a8703f' });
    m.geo('plain', '#fffdf4', tube(0.5, 0.4, 0.1, 20), [-1, TABLE + 0.05, 0.6]);
    m.geo('plain', '#f0c04a', ball(0.2, 10), [-1, TABLE + 0.16, 0.6], { size: [1.4, 0.4, 1.4] });
    m.geo('plain', '#e8413c', tube(0.17, 0.15, 0.34, 14), [1, TABLE + 0.17, 0.7]);
    m.geo('plain', '#3f8fd2', tube(0.32, 0.22, 0.4, 16), [0.1, TABLE + 0.2, 1.3]);
    for (let i = 0; i < 4; i += 1)
      m.geo('plain', ['#e8413c', '#f2b632', '#8fcf58', '#f08a2c'][i], ball(0.17, 10), [
        0.1 + 0.16 * cos(i * 1.6),
        TABLE + 0.46,
        1.3 + 0.16 * sin(i * 1.6),
      ]);
    m.build(s.root);
    add(s.top, new THREE.ConeGeometry(0.8, 0.6, 24, 1, true), paint('#e8413c', 'plain', { twoSided: true }), [0, -1.6, 1]);
    add(s.top, ball(0.2, 12), paint('#fff1c2', 'glow', { power: 4 }), [0, -1.75, 1], { cast: false });
    lights.push([0, 4.8, 1, 0.75]); // high and soft enough that the table does not burn out
    return { ...s, lights };
  },
  bedroom(dark) {
    const s = shell(
      {
        w: 13,
        d: 12,
        h: 6.2,
        wall: '#9fc4e8',
        floor: ['carpet', '#c9b48f'],
        holes: [
          { on: 'N', kind: 'window', x: 1.6, y: 3.8, w: 3, h: 2.4, curtain: '#f2b632' },
          { on: 'E', kind: 'door', x: 2.5, w: 2.1, h: 4.3, tint: '#ffffff' },
        ],
      },
      dark,
    );
    const m = new Batch();
    const lights = [];
    F.bed(m, -3.6, -2.8, { tint: '#35b5a8' });
    F.rug(m, 1.6, 1.6, 4.6, 4, ['#8d5fc9', '#f2d9a8']);
    F.shelf(m, -6, 3.4, { turn: PI / 2, w: 3, h: 3, rows: 3, seed: 12 });
    m.box('wood', '#c98d54', [1.4, 1.5, 1.3], [-1.3, 0.75, -4.8]);
    lights.push([-1.3, 2.4, -4.8]);
    m.geo('fabric', '#fff0c4', tube(0.24, 0.4, 0.5, 16), [-1.3, 2.3, -4.8]);
    m.geo('plain', '#e8413c', tube(0.08, 0.12, 0.6, 10), [-1.3, 1.8, -4.8]);
    m.box('wood', '#e9dcc0', [2.6, 4.6, 1.3], [5.2, 2.3, -5.0]);
    m.box('plain', '#ffffff', [0.05, 4.2, 0.03], [5.2, 2.3, -4.33]);
    for (const s2 of [-1, 1]) m.geo('metal', '#e9c45a', ball(0.09, 8), [5.2 + s2 * 0.2, 2.3, -4.3]);
    for (let i = 0; i < 9; i += 1)
      m.box('plain', TOY[i % 8], [0.42, 0.42, 0.42], [0.6 + 0.9 * hash(i), 0.27 + (i > 6 ? 0.42 : 0), 2 + 1.2 * hash(i + 9)], {
        turn: hash(i + 3) * 3,
      });
    m.geo('plain', '#e8792c', ball(0.4, 16), [3.4, 0.4, 3.2]);
    m.build(s.root);
    poster(s.on.N, 'ZERO\nTROPHIES', -3.6, 4.4, { back: '#8d5fc9' });
    poster(s.on.E, 'PATRICK', -2, 3.8, { back: '#4fae5b' });
    return { ...s, lights };
  },
  shop(dark) {
    const s = shell(
      {
        w: 18,
        d: 15,
        h: 6.6,
        wall: '#f7ecd2',
        low: ['plain', '#4fae5b', 0.9],
        floor: ['tile', '#efe8d8'],
        holes: [
          { on: 'W', kind: 'window', x: 3, y: 3.6, w: 5, h: 3.4 },
          { on: 'W', kind: 'door', x: -3.4, w: 2.4, h: 4.4, tint: '#4fae5b', glass: true },
        ],
      },
      dark,
    );
    const m = new Batch();
    for (const [i, x] of [-6, -1.6, 2.8].entries())
      F.shelf(m, x, -6.8, { w: 4.2, h: 4.4, seed: i + 2, goods: i === 1 ? 'cans' : 'boxes', tint: '#e9dcc0' });
    for (const [i, x] of [-3.4, 1.4].entries()) {
      F.shelf(m, x, -0.6, { w: 3.6, h: 2.9, rows: 3, seed: i + 7, tint: '#e9dcc0', goods: i ? 'cans' : 'boxes' });
      F.shelf(m, x, -1.7, { turn: PI, w: 3.6, h: 2.9, rows: 3, seed: i + 17, tint: '#e9dcc0' });
    }
    F.counter(m, 6.4, 2.6, { turn: PI / 2, w: 4.4, h: 2, tint: '#4fae5b' });
    m.box('plain', '#4a5160', [0.9, 0.5, 0.8], [6.4, 2.25, 0.95]); // the till is at the far end, so there is room to lean over
    m.box('plain', '#7fd4a0', [0.6, 0.3, 0.05], [6.0, 2.62, 0.95], { turn: PI / 2, tilt: 0.2 });
    for (let i = 0; i < 5; i += 1)
      m.geo('plain', '#f08a2c', ball(0.24, 12), [4.4 + 0.42 * (i % 3), 1.3 + 0.36 * (i > 2 ? 1 : 0), 6 + 0.1 * i]);
    m.box('wood', '#a8703f', [2, 1.1, 1.4], [4.8, 0.55, 6]);
    m.build(s.root);
    sign(s.on.N, 'SLOW MART', [6.6, 1.1], [0.4, 5.7, 0.08], { ink: '#ffffff', back: '#2f8a4a', pad: 0.1 });
    poster(s.on.N, 'SALE!\n2 FOR\n9', 7, 4, { h: 2.6 });
    poster(s.on.E, 'NO\nRUNNING\nIN AISLES', 2, 4, { h: 2.4 });
    tubes(s, [
      [-4, -3],
      [4, -3],
      [-4, 3],
      [4, 3],
    ]);
    return { ...s };
  },
  // The mayor's own bank. The sign says what he thinks of it.
  bank(dark) {
    const s = shell(
      {
        w: 18,
        d: 15,
        h: 7.6,
        wall: '#efe4c8',
        low: ['wood', '#7a4a2c', 2.2],
        trim: '#e9c45a',
        floor: ['tile', '#e6dccb'],
        holes: [
          { on: 'W', kind: 'window', x: 3.4, y: 4.6, w: 3.4, h: 3.4, curtain: '#5a2d94' },
          { on: 'W', kind: 'door', x: -4.2, w: 2.6, h: 4.8, tint: '#5a2d94', glass: true },
        ],
      },
      dark,
    );
    const m = new Batch();
    const gold = '#e9c45a';
    F.rug(m, 0, 2.4, 7, 6, ['#5a2d94', gold]);
    // The counter, with a gold rail and one open window in the middle.
    m.box('wood', '#6b3f26', [11.4, 1.86, 1.3], [0, 0.93, -2.9], { bevel: 0.06 });
    m.box('plain', '#f4eedf', [11.8, 0.18, 1.7], [0, 1.94, -2.9], { bevel: 0.06 });
    for (const x of [-4.4, -2.2, 2.2, 4.4]) m.box('wood', '#7f5030', [1.7, 1.2, 0.08], [x, 0.98, -2.23]);
    for (const x of [-5.6, -1.9, 1.9, 5.6]) {
      m.geo('metal', gold, tube(0.09, 0.09, 2.7, 12), [x, 3.38, -2.7]);
      m.geo('metal', gold, ball(0.17, 14), [x, 4.8, -2.7]);
    }
    for (const e of [-1, 1]) {
      m.box('metal', gold, [3.7, 0.12, 0.12], [e * 3.75, 4.5, -2.7]);
      for (let i = 0; i < 5; i += 1) m.geo('metal', gold, tube(0.045, 0.045, 2.4, 8), [e * (2.5 + i * 0.62), 3.26, -2.7]);
    }
    m.geo('metal', gold, ball(0.2, 14), [1.35, 2.12, -2.7], { size: [1, 0.7, 1] }); // the bell nobody may ring
    // The vault is always a little bit open.
    m.geo('metal', '#8b929e', tube(2.3, 2.3, 0.5, 40), [5.9, 2.7, -7.2], { tilt: PI / 2 });
    m.geo('metal', '#4a5160', tube(1.95, 1.95, 0.62, 40), [5.9, 2.7, -7.18], { tilt: PI / 2 });
    m.at(place(3.8, 2.7, -6.7, 0, -0.9, 0), () => {
      m.geo('metal', '#aeb4bf', tube(2.05, 2.05, 0.4, 40), [2.05, 0, 0], { tilt: PI / 2 });
      m.geo('metal', gold, ring(0.7, 0.09, 26), [2.05, 0, 0.34]);
      for (let i = 0; i < 4; i += 1) m.box('metal', gold, [1.5, 0.12, 0.12], [2.05, 0, 0.34], { roll: (i * PI) / 4 });
      for (let i = 0; i < 10; i += 1)
        m.geo('metal', '#5a5f6b', ball(0.12, 10), [2.05 + cos((i * PI) / 5) * 1.7, sin((i * PI) / 5) * 1.7, 0.22]);
    });
    for (let i = 0; i < 16; i += 1)
      m.box(
        'plain',
        i % 3 ? '#7fbf82' : '#f2cf5a',
        [0.8, 0.24, 0.42],
        [4.7 + 0.86 * (i % 4), 0.13 + 0.25 * Math.floor(i / 8), -6 + 0.5 * (Math.floor(i / 4) % 2)],
        { turn: 0.3 * (hash(i) - 0.5) },
      );
    for (const e of [-1, 1]) {
      m.geo('concrete', '#f4eedf', tube(0.5, 0.56, 7.2, 20), [e * 8.2, 3.7, -6.6]);
      m.box('concrete', '#f4eedf', [1.4, 0.4, 1.4], [e * 8.2, 7.3, -6.6]);
      m.box('concrete', '#f4eedf', [1.4, 0.5, 1.4], [e * 8.2, 0.25, -6.6]);
    }
    F.chair(m, 7.6, 1.6, { turn: -PI / 2, tint: '#5a2d94' });
    F.plant(m, 7.8, 5.4, { s: 1.2 });
    F.plant(m, -8, -4.4, { s: 1.1 });
    m.build(s.root);
    sign(s.on.N, "MAYOR'S BANK", [7.6, 1.1], [-2.2, 6.2, 0.08], { ink: '#ffe08a', back: '#5a2d94', pad: 0.1 });
    poster(s.on.N, 'ME', -5.6, 4.3, { back: gold, ink: '#5a2d6a', w: 1.8, h: 2.1 });
    poster(s.on.N, 'YOUR\nMONEY\nIS FINE', -2.6, 4.3, { back: '#ffffff', ink: '#d23b32', w: 1.9, h: 2.1 });
    poster(s.on.E, 'NO\nREFUNDS', -1, 4.6, { h: 2 });
    tubes(
      s,
      [
        [-4.6, 0.6],
        [0, 0.6],
        [4.6, 0.6],
        [0, -5],
      ],
      { w: 2.6 },
    );
    return { ...s };
  },
  // A tunnel with wet walls. The brushes are things of the shot, because they turn.
  'car wash'(dark) {
    const s = shell(
      { w: 15, d: 26, h: 8, wall: '#bfe3f2', low: ['tile', '#2f8fc4', 3], floor: ['concrete', '#8d9aa6'], ceiling: '#dff1f8', holes: [] },
      dark,
    );
    const m = new Batch();
    for (const e of [-1, 1]) {
      m.box('metal', '#f2b632', [0.3, 0.34, 25], [e * 2.7, 0.17, 0], { bevel: 0.08 }); // the rails that hold the wheels
      m.box('metal', '#5a5f6b', [0.24, 0.24, 25], [e * 6.9, 6.6, 0]);
      for (let i = 0; i < 6; i += 1) {
        const z = -10 + i * 4;
        m.box('metal', '#e8ecef', [0.5, 7.6, 0.5], [e * 7, 3.8, z], { bevel: 0.08 });
        for (const y of [1.6, 3.2, 4.8]) m.geo('metal', '#5a5f6b', tube(0.09, 0.14, 0.4, 10), [e * 6.62, y, z], { roll: (e * PI) / 2 });
      }
    }
    for (const z of [-11, 9]) {
      m.box('metal', '#e23b2f', [15, 0.9, 0.7], [0, 7.2, z], { bevel: 0.1 });
      for (let i = 0; i < 17; i += 1)
        m.box('fabric', i % 2 ? '#3a8fe0' : '#ffffff', [0.8, 1.6, 0.1], [-6.6 + i * 0.825, 6.1, z], { bevel: 0.03 });
    }
    m.box('metal', '#4a5160', [2.6, 0.06, 23], [0, 0.03, 0], { bevel: 0 }); // the drain
    for (let i = 0; i < 28; i += 1) m.box('metal', '#2f3540', [2.3, 0.03, 0.2], [0, 0.07, -11 + i * 0.8], { bevel: 0 });
    m.build(s.root);
    sign(s.on.N, 'WASH & CRY', [9, 1.6], [0, 5.2, 0.08], { ink: '#ffffff', back: '#e23b2f', pad: 0.1 });
    poster(s.on.W, 'NO\nTALKING\nTO THE\nFOAM', 3, 5.2, { h: 2.6, w: 2.1 });
    poster(s.on.E, 'TEARS\nARE\nEXTRA', -3.5, 5.2, { back: '#f2b632', ink: '#3b2d1c', h: 2.4 });
    tubes(
      s,
      [
        [-3.4, -7],
        [3.4, -7],
        [-3.4, 1],
        [3.4, 1],
        [-3.4, 7],
        [3.4, 7],
      ],
      { w: 2.4, tint: '#e6f6ff' },
    );
    return { ...s };
  },
  diner(dark) {
    const s = shell(
      {
        w: 18,
        d: 13,
        h: 6.4,
        wall: '#f7d9cf',
        low: ['boards', '#d8505a', 2],
        floor: ['tile', '#f4efe4'],
        holes: [
          { on: 'W', kind: 'window', x: 0, y: 3.9, w: 7, h: 2.8 },
          { on: 'E', kind: 'door', x: 3.4, w: 2.3, h: 4.3, tint: '#d8505a', glass: true },
        ],
      },
      dark,
    );
    const m = new Batch();
    for (let i = -4; i <= 4; i += 1)
      for (let k = -3; k <= 3; k += 1) if ((i + k) % 2) m.box('plain', '#d8505a', [2, 0.02, 1.85], [i * 2, 0.006, k * 1.86], { bevel: 0 });
    F.counter(m, 1, -4.4, { w: 11, h: 2.3, tint: '#d8505a', top: '#f7f2e4' });
    for (let i = 0; i < 6; i += 1) {
      const x = -3.4 + i * 1.8;
      m.geo('gloss', '#35b5a8', tube(0.5, 0.5, 0.22, 20), [x, 1.46, -2.9]);
      m.geo('metal', '#d9dde4', tube(0.09, 0.09, 1.36, 10), [x, 0.68, -2.9]);
      m.geo('metal', '#d9dde4', tube(0.4, 0.44, 0.08, 18), [x, 0.04, -2.9]);
    }
    for (const x of [-6.6, -1.4, 3.8]) {
      F.table(m, x + 0.6, 2.8, { w: 1.9, d: 2.2, tint: '#f7f2e4' });
      for (const e of [-1, 1]) {
        m.box('leather', '#35b5a8', [0.9, 1.05, 2.4], [x + 0.6 + e * 1.65, 0.52, 2.8], { bevel: 0.12 });
        m.box('leather', '#35b5a8', [0.36, 2.5, 2.4], [x + 0.6 + e * 2.2, 1.25, 2.8], { bevel: 0.14 });
      }
      m.geo('plain', '#e8413c', tube(0.1, 0.12, 0.44, 10), [x + 0.4, TABLE + 0.22, 2]);
      m.geo('plain', '#f2c84b', tube(0.1, 0.12, 0.44, 10), [x + 0.7, TABLE + 0.22, 2]);
    }
    m.build(s.root);
    sign(s.on.N, 'EAT SLOWLY', [6.4, 1.2], [1, 5.0, 0.12], { ink: '#ff6fae', lit: 2.4, pad: 0.05 });
    poster(s.on.N, 'SOUP 1\nMORE SOUP 2', -6.4, 4.2, { back: '#3b3642', w: 2.8, h: 1.8 });
    tubes(s, [
      [-4, 0],
      [4, 0],
    ]);
    return { ...s };
  },
  police(dark) {
    const s = shell(
      {
        w: 16,
        d: 13,
        h: 6.4,
        wall: '#b9cbd8',
        low: ['boards', '#5b6f8a', 2],
        floor: ['tile', '#d6d2c6'],
        holes: [
          { on: 'W', kind: 'window', x: 1, y: 3.9, w: 3, h: 2.4 },
          { on: 'E', kind: 'door', x: 3.6, w: 2.3, h: 4.3, tint: '#5b6f8a', glass: true },
        ],
      },
      dark,
    );
    const m = new Batch();
    F.table(m, -3, -1.4, { w: 4.2, d: 2, tint: '#8a5a34' });
    F.chair(m, -3, -3.4, { tint: '#3b3642' });
    m.box('plain', '#f7f2e4', [0.8, 0.5, 0.6], [-4.4, TABLE + 0.25, -1.4]);
    for (let i = 0; i < 5; i += 1)
      m.geo(
        'plain',
        ['#ef7fa8', '#8a5a34', '#f2c84b'][i % 3],
        ring(0.16, 0.08, 16),
        [-2 + 0.34 * (i % 3), TABLE + 0.09 + 0.14 * (i > 2 ? 1 : 0), -1.2 + 0.1 * i],
        { tilt: PI / 2 },
      );
    m.box('plain', '#ffffff', [0.7, 0.5, 0.5], [-3.2, TABLE + 0.25, -1.7]);
    for (let i = 0; i < 3; i += 1) m.box('metal', '#7d8794', [1.2, 3.6, 1.2], [-7 + i * 1.3, 1.8, -5.7]);
    for (let i = 0; i < 9; i += 1) m.geo('metal', '#5a5f6b', tube(0.07, 0.07, 6.2, 8), [2.2 + i * 0.66, 3.1, -1.6]);
    for (const y of [0.3, 3.1, 6]) m.box('metal', '#5a5f6b', [5.8, 0.18, 0.2], [4.9, y, -1.6]);
    m.box('metal', '#5a5f6b', [0.24, 6.2, 0.3], [2, 3.1, -1.6]);
    F.bench(m, 5, -5.4, { w: 4.4 });
    m.build(s.root);
    poster(s.on.N, 'WANTED\nANYONE\nFAST', -1.4, 4.2, { back: '#e9d2a0', ink: '#3b2d1c', w: 1.8, h: 2.4 });
    poster(s.on.N, 'SPEED\nLIMIT\n0', 0.9, 4.2, { back: '#ffffff', ink: '#d23b32', w: 1.7 });
    sign(s.on.N, 'POLICE', [5, 1], [-5, 5.6, 0.08], { ink: '#ffffff', back: '#2c4a7c', pad: 0.12 });
    tubes(s, [
      [-4, 0],
      [4, 1],
    ]);
    return { ...s };
  },
  hospital(dark) {
    const s = shell(
      {
        w: 17,
        d: 13,
        h: 6.4,
        wall: '#dff0ee',
        low: ['plain', '#8fcfc4', 1.6],
        floor: ['tile', '#eef3f1'],
        holes: [
          { on: 'W', kind: 'window', x: 0, y: 3.9, w: 4, h: 2.6 },
          { on: 'E', kind: 'door', x: 3, w: 2.6, h: 4.4, tint: '#ffffff', glass: true, says: 'SLOW WARD' },
        ],
      },
      dark,
    );
    const m = new Batch();
    const beds = [];
    for (const x of [-5.4, 0, 5.4]) {
      at(m, x, -3.6, 0, () => {
        m.box('metal', '#d9dde4', [2.6, 0.24, 5], [0, 1.05, 0]);
        m.box('fabric', '#ffffff', [2.4, 0.44, 4.8], [0, 1.36, 0], { bevel: 0.17 });
        m.box('fabric', '#9fd4ea', [2.5, 0.36, 3], [0, 1.52, 0.9], { bevel: 0.15 });
        m.box('fabric', '#ffffff', [1.7, 0.36, 0.8], [0, 1.72, -1.8], { bevel: 0.16 });
        m.box('metal', '#d9dde4', [2.6, 1.6, 0.12], [0, 1.8, -2.5]);
        for (const a of [-1, 1])
          for (const e of [-1, 1]) {
            m.geo('metal', '#d9dde4', tube(0.07, 0.07, 0.8, 8), [a * 1.1, 0.62, e * 2.2]);
            m.geo('plain', '#3b3642', ball(0.16, 10), [a * 1.1, 0.16, e * 2.2]);
          }
        m.box('plain', '#4a5160', [0.9, 0.7, 0.4], [1.9, 3, -2.2]);
        m.box('plain', '#7fe0a0', [0.7, 0.06, 0.02], [1.9, 3, -1.98]);
        m.geo('metal', '#d9dde4', tube(0.05, 0.05, 3, 8), [1.9, 1.4, -2.2]);
      });
      beds.push({ at: [x, 1.62, -3.6], face: 0 });
      if (x < 5)
        for (let i = 0; i < 7; i += 1)
          m.box('fabric', i % 2 ? '#a9dcd2' : '#bfe6de', [0.14, 4.4, 0.62], [x + 2.75, 3.2, -5.6 + i * 0.6], { bevel: 0.06 });
    }
    m.build(s.root);
    poster(s.on.N, 'PLEASE\nREST\nFASTER', 2.75, 4.5, { back: '#35b5a8' });
    tubes(s, [
      [-5, 0],
      [0, 0],
      [5, 0],
    ]);
    return { ...s };
  },
  office(dark) {
    const s = shell(
      {
        w: 17,
        d: 13,
        h: 7.4,
        wall: '#5a2d6a',
        low: ['wood', '#7a4a2c', 2.8],
        trim: '#e9c45a',
        floor: ['wood', '#8a5230'],
        holes: [
          { on: 'N', kind: 'window', x: 0, y: 4.9, w: 4, h: 3.4, curtain: '#c4303a' },
          { on: 'E', kind: 'door', x: 3, w: 2.6, h: 4.6, tint: '#5a3420' },
        ],
      },
      dark,
    );
    const m = new Batch();
    const lights = [];
    F.rug(m, 0, 1.4, 10, 7, ['#c4303a', '#e9c45a']);
    m.box('wood', '#5a3420', [6, 1.7, 2.2], [0, 0.85, -2.4], { bevel: 0.08 });
    m.box('wood', '#7a4a2c', [6.5, 0.2, 2.7], [0, 1.8, -2.4], { bevel: 0.07 });
    m.box('plain', '#e9c45a', [2.4, 0.34, 0.1], [0, 1.0, -1.25]);
    m.box('leather', '#8a2430', [1.9, 3.2, 0.5], [0, 2.2, -4.9], { bevel: 0.2 });
    m.box('leather', '#8a2430', [1.8, 0.5, 1.6], [0, 1.0, -4.3], { bevel: 0.18 });
    m.box('plain', '#f7f2e4', [0.8, 0.4, 0.6], [-1.8, 2.1, -2.3]);
    m.geo('metal', '#e9c45a', ball(0.22, 14), [1.9, 2.2, -2.3]);
    for (const s2 of [-1, 1]) {
      m.geo('metal', '#e9c45a', tube(0.06, 0.06, 5.4, 8), [s2 * 4, 2.7, -5.5]);
      for (let i = 0; i < 4; i += 1)
        m.box(
          'fabric',
          i % 2 ? '#f2c84b' : '#6b3fa8',
          [0.44, 2.4, 0.1],
          [s2 * 4 + s2 * (0.3 + i * 0.4), 4 - i * 0.1, -5.5 + 0.06 * (i % 2)],
          { bevel: 0.03 },
        );
    }
    m.box('metal', '#4a5160', [2.4, 2.8, 2], [-6.8, 1.4, -4.6], { bevel: 0.08 });
    m.geo('metal', '#e9c45a', ring(0.42, 0.08, 20), [-6.8, 1.5, -3.55]);
    for (let i = 0; i < 12; i += 1)
      m.box('plain', '#7fbf82', [0.7, 0.16, 0.34], [-5.4 + 0.5 * hash(i), 0.09 + 0.17 * Math.floor(i / 4), -3 + 0.4 * (i % 4)], {
        turn: hash(i) - 0.5,
      });
    F.lamp(m, 7, -4.8, lights, { tint: '#e9c45a' });
    m.build(s.root);
    lights.push([0, 5.3, 1.2, 0.4]);
    const c = new Batch();
    c.geo('metal', '#e9c45a', tube(0.06, 0.06, 1.5, 8), [0, -0.75, 1.2]);
    c.geo('metal', '#e9c45a', ring(1.3, 0.08, 32), [0, -1.5, 1.2], { tilt: PI / 2 });
    c.geo('metal', '#e9c45a', ball(0.24, 14), [0, -1.5, 1.2]);
    for (let i = 0; i < 8; i += 1) {
      const a = (i * PI) / 4;
      const [x, z] = [cos(a) * 1.3, 1.2 + sin(a) * 1.3];
      c.geo('plain', '#fff6e2', tube(0.07, 0.07, 0.3, 10), [x, -1.32, z]);
      add(s.top, ball(0.11, 10), paint('#ffd9a0', 'glow', { power: 4 }), [x, -1.1, z], { cast: false, receive: false });
    }
    c.build(s.top, { cast: false });
    poster(s.on.W, 'ME', 1, 4.9, { back: '#e9c45a', ink: '#5a2d6a', w: 2.4, h: 2.8 });
    poster(s.on.W, 'ALSO ME', -2.6, 4.9, { back: '#e9c45a', ink: '#5a2d6a', w: 2, h: 2.4 });
    return { ...s, lights };
  },
  club(dark) {
    const s = shell(
      {
        w: 22,
        d: 18,
        h: 9,
        wall: '#2a1b4a',
        floor: ['plain', '#1a1230'],
        trim: '#3a2768',
        ceiling: '#120c24',
        holes: [{ on: 'E', kind: 'door', x: 5, w: 2.6, h: 4.6, tint: '#d8406a', says: 'NO RUNNING' }],
      },
      dark,
    );
    const m = new Batch();
    m.box('plain', '#3a2768', [9, 1.3, 3.4], [0, 0.65, -6.8], { bevel: 0.08 });
    F.counter(m, 0, -5.9, { w: 5, h: 2.6, tint: '#5a35a8', top: '#1a1230' });
    for (const x of [-1.2, 1.2]) {
      m.geo('plain', '#23262e', tube(0.6, 0.6, 0.12, 28), [x, 2.7, -5.9]);
      m.geo('plain', '#d8406a', tube(0.18, 0.18, 0.14, 16), [x, 2.71, -5.9]);
    }
    for (const e of [-1, 1]) {
      m.box('plain', '#17131f', [2.4, 5, 2.2], [e * 6.6, 2.5, -7], { bevel: 0.1 });
    }
    F.counter(m, -9.4, 2, { turn: PI / 2, w: 7, h: 2.2, tint: '#5a35a8', top: '#d8406a' });
    m.build(s.root);
    const cones = [];
    for (const e of [-1, 1])
      for (const y of [1.4, 3.4]) {
        const c = add(s.root, new THREE.ConeGeometry(0.8, 0.5, 28, 1, true), paint('#3b3642', 'plain', { twoSided: true }), [
          e * 6.6,
          y,
          -5.85,
        ]);
        c.rotation.x = PI / 2;
        cones.push(c);
      }
    const tiles = [];
    const plate = new THREE.BoxGeometry(1.62, 0.12, 1.62);
    for (let i = 0; i < 8; i += 1)
      for (let k = 0; k < 6; k += 1) {
        const t = add(s.root, plate, new THREE.MeshBasicMaterial(), [(i - 3.5) * 1.7, 0.0, (k - 2) * 1.7 + 0.6], {
          cast: false,
          receive: false,
        });
        tiles.push([t, i, k]);
      }
    const disco = group(s.top, 0, -1.7, 0.4);
    add(
      disco,
      new THREE.IcosahedronGeometry(0.95, 4),
      new THREE.MeshStandardMaterial({
        color: '#e6e9f5',
        metalness: 0.85,
        roughness: 0.16,
        flatShading: true,
        emissive: '#8a7ad0',
        emissiveIntensity: 0.5,
      }),
    );
    add(s.top, new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), paint('#d9dde4'), [0, -0.45, 0.4]);
    const tints = ['#ff3f8e', '#38c8ff', '#ffd23f', '#7a5cff'];
    const beams = tints.map((c, i) => {
      const g = group(s.top, (i - 1.5) * 4.6, -0.4, -1);
      const cone = new THREE.ConeGeometry(1.7, 9, 32, 1, true);
      cone.translate(0, -4.5, 0);
      add(g, cone, softBeam(c, 9, 0.5), [0, 0, 0], { cast: false, receive: false });
      const l = new THREE.SpotLight(c, 260, 26, 0.36, 0.7, 1.5);
      g.add(l);
      l.position.set(0, 0, 0);
      s.root.add(l.target);
      return { g, l, i };
    });
    const wash = [
      new THREE.PointLight('#ff5fa2', 60, 30, 1.5),
      new THREE.PointLight('#58b0ff', 60, 30, 1.5),
      new THREE.PointLight('#ffd6b8', 44, 30, 1.5),
    ];
    wash[0].position.set(-8, 5, 6);
    wash[1].position.set(8, 5, 6);
    wash[2].position.set(0.5, 6.4, 9);
    s.root.add(...wash);
    sign(s.on.N, 'CLUB SLOW', [7.4, 1.5], [0, 6.9, 0.14], { ink: '#ff5fb0', lit: 2.6, pad: 0.04 });
    const c = new THREE.Color();
    const beat = 124 / 60;
    return {
      ...s,
      live(t) {
        const n = Math.floor(t * beat);
        const f = t * beat - n;
        const kick = Math.exp(-f * 5);
        tiles.forEach(([m2, i, k]) => {
          const h = hash(i * 7 + k * 13 + n * 3.1);
          c.set(tints[Math.floor(h * 4)]);
          const on = h > 0.42 ? 1 : 0.16;
          m2.material.color.copy(c).multiplyScalar(on * (0.5 + 0.7 * kick));
        });
        cones.forEach((x) => {
          x.scale.setScalar(1 + 0.12 * kick);
        });
        disco.rotation.y = t * 0.8;
        beams.forEach(({ g, l, i }) => {
          const [a, b] = [0.5 * sin(t * 1.3 + i * 1.7), 0.42 * sin(t * 1.7 + i * 2.3) + 0.12];
          g.rotation.set(b, 0, a);
          g.updateMatrixWorld(true);
          l.target.position.copy(g.localToWorld(new THREE.Vector3(0, -8, 0)));
          s.root.worldToLocal(l.target.position);
        });
        wash.slice(0, 2).forEach((l, i) => {
          l.intensity = 52 + 40 * (i ? kick : 1 - kick);
        });
      },
    };
  },
};

// The same questions as the town answers: light(amount), update(t, { eye }).
export function buildRoom(scene, name, { mood } = {}) {
  if (!ROOMS[name]) throw new Error(`There is no room called "${name}". There is: ${Object.keys(ROOMS).join(', ')}.`);
  const dark = mood === 'evening' || mood === 'club';
  const made = ROOMS[name](dark);
  const { root, walls, top, h, w, d } = made;
  scene.add(root);
  const bulbs = made.lights.map(([x, y, z, power = 1]) => {
    const l = new THREE.PointLight('#ffc98a', 0, 16, 1.7);
    l.userData.power = power;
    l.position.set(x, y, z);
    root.add(l);
    return l;
  });
  return {
    ...made,
    room: name,
    // A wall or the ceiling steps aside as soon as the camera is behind it.
    update(t, { eye } = {}) {
      made.live?.(t);
      if (!eye) return;
      for (const { g, name: side } of walls)
        g.visible =
          side === 'N'
            ? eye[2] > -d / 2 + 0.1
            : side === 'S'
              ? eye[2] < d / 2 - 0.1
              : side === 'W'
                ? eye[0] > -w / 2 + 0.1
                : eye[0] < w / 2 - 0.1;
      top.visible = eye[1] < h - 0.1;
    },
    light(amount) {
      bulbs.forEach((l) => {
        l.intensity = (dark ? 46 : 16) * l.userData.power * clamp(0.4 + amount);
      });
    },
  };
}
