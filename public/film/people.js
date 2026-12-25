// People. One body plan for everybody in town: fifteen joints, a costume sewn from soft blocks, and a face.
// The costume bends softly at the spine, elbows and knees, because every corner of it follows its two closest joints.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/three/RoundedBoxGeometry.js';
import {
  Batch,
  add,
  ball,
  clamp,
  dice,
  group,
  hash,
  keep,
  mix,
  paint,
  pick,
  place,
  printed,
  ring,
  sign,
  smooth,
  surface,
  tileOf,
  tube,
  wordPicture,
} from './kit.js';
import { Face } from './faces.js';

const NECK = 1.2;
const SHOULDER = 0.94;
const UPPER = 0.42;
const FORE = 0.25;
const THIGH = 0.56;
const SHIN = 0.4;
const SOLE = 0.2;
export { SOLE };
export const BONES = [
  'hips',
  'chest',
  'head',
  'armR',
  'foreR',
  'handR',
  'armL',
  'foreL',
  'handL',
  'legR',
  'shinR',
  'footR',
  'legL',
  'shinL',
  'footL',
];

// ---------- Shapes for clothes and hair ----------
// A soft-edged bar with extra rings along its length, so it can bend. shape(0 at the bottom to 1 at the top) makes it wider or narrower.
export function bar(w, h, d, { bevel = 0.09, cap: tip = bevel, rings = 7, shape = null } = {}) {
  const make = () => {
    const [a, c] = [w / 2, d / 2];
    const pos = [];
    const nor = [];
    const uv = [];
    const index = [];
    const ys = [];
    const n = Math.max(2, rings);
    for (let i = 0; i < n; i += 1) ys.push(-h / 2 + tip + ((h - tip * 2) * i) / (n - 1));
    const corners = [
      [-1, 1, 0, 0, 1],
      [1, 1, 0, 0, 1],
      [1, 1, 1, 1, 0],
      [1, -1, 1, 1, 0],
      [1, -1, 0, 0, -1],
      [-1, -1, 0, 0, -1],
      [-1, -1, 1, -1, 0],
      [-1, 1, 1, -1, 0],
    ];
    const put = (x, y, z, nx, ny, nz, u, v) => {
      pos.push(x, y, z);
      nor.push(nx, ny, nz);
      uv.push(u, v);
    };
    ys.forEach((y) => {
      const [kx, kz] = shape ? shape((y + h / 2) / h) : [1, 1];
      for (const [sx, sz, side, nx, nz] of corners) {
        const x = sx * (a * kx - (side ? 0 : bevel));
        const z = sz * (c * kz - (side ? bevel : 0));
        put(x, y, z, nx, 0, nz, side ? z : x, y);
      }
    });
    for (let i = 0; i + 1 < n; i += 1)
      for (let k = 0; k < 8; k += 1) {
        const [p, q] = [i * 8 + k, i * 8 + ((k + 1) % 8)];
        index.push(p, q, q + 8, p, q + 8, p + 8);
      }
    for (const [end, s] of [
      [0, -1],
      [n - 1, 1],
    ]) {
      const [kx, kz] = shape ? shape(end ? 1 : 0) : [1, 1];
      const o = pos.length / 3;
      const base = end * 8;
      for (const [sx, sz] of [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ])
        put(sx * (a * kx - bevel), (s * h) / 2, sz * (c * kz - bevel), 0, s, 0, sx * a, sz * c);
      const tri = (i, j, k) => (s > 0 ? index.push(i, j, k) : index.push(i, k, j));
      tri(o, o + 1, o + 2);
      tri(o, o + 2, o + 3);
      for (let f = 0; f < 4; f += 1) {
        const [p, q, r, t] = [base + f * 2, base + f * 2 + 1, o + ((f + 1) % 4), o + f];
        tri(p, q, r);
        tri(p, r, t);
        tri(q, base + ((f * 2 + 2) % 8), r);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.userData.measure = true;
    return g;
  };
  return shape ? make() : keep(`bar${w},${h},${d},${bevel},${tip},${rings}`, make);
}
// A lock of hair: thick at its root, pointed at its end. It grows up and curls forward.
export const lock = (w, long, thick, curl = 0.9, tip = 0.22) =>
  keep(`lock${w},${long},${thick},${curl},${tip}`, () => {
    const N = 7;
    const M = 8;
    const pos = [];
    const uv = [];
    const index = [];
    let [y, z] = [0, 0];
    for (let i = 0; i <= N; i += 1) {
      const s = i / N;
      const a = curl * s;
      if (i) {
        y += (Math.cos(a) * long) / N;
        z += (Math.sin(a) * long) / N;
      }
      const [kw, kt] = [w * mix(1, tip, s ** 1.9) * (0.82 + 0.18 * Math.sin(Math.min(1, s * 2.4) * 1.57)), thick * mix(1, tip, s ** 1.5)];
      for (let k = 0; k < M; k += 1) {
        const t = ((k + 0.5) / M) * Math.PI * 2;
        const [cx, cz] = [Math.cos(t), Math.sin(t)];
        const q = 1 / (Math.abs(cx) ** 3.4 + Math.abs(cz) ** 3.4) ** (1 / 3.4);
        const [px, pz] = [cx * q * kw * 0.5, cz * q * kt * 0.5];
        pos.push(px, y - pz * Math.sin(a), z + pz * Math.cos(a));
        uv.push(px * 1.6 + k * 0.03, s * long);
      }
    }
    for (let i = 0; i < N; i += 1)
      for (let k = 0; k < M; k += 1) {
        const [p, q] = [i * M + k, i * M + ((k + 1) % M)];
        index.push(p, q + M, q, p, p + M, q + M);
      }
    const end = pos.length / 3;
    pos.push(0, y, z);
    uv.push(0, long);
    for (let k = 0; k < M; k += 1) index.push(N * M + k, end, N * M + ((k + 1) % M));
    const start = pos.length / 3;
    pos.push(0, 0, 0);
    uv.push(0, 0);
    for (let k = 0; k < M; k += 1) index.push(k, (k + 1) % M, start);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    g.userData.measure = true;
    return g;
  });
// A thin strand along a line of points.
const strand = (key, points, thick = 0.03) =>
  keep(`strand${key}`, () => {
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 18, thick, 6);
    g.userData.measure = true;
    return g;
  });
export const round = (w, h, d, r, detail = 4) =>
  keep(`round${w},${h},${d},${r},${detail}`, () => new RoundedBoxGeometry(w, h, d, detail, r));

// ---------- The tailor: sews blocks onto the joints ----------
class Tailor extends Batch {
  constructor(size) {
    super();
    this.size = size;
    this.part = 'hips';
  }
  on(part, [x, y, z], work, scale = 1) {
    const was = this.part;
    this.part = part;
    this.at(place(x, y, z, 0, 0, 0, scale), work);
    this.part = was;
    return this;
  }
  geo(name, tint, geometry, at, more) {
    // bars and locks carry their own measured cloth pattern
    if (!geometry.userData.measure) return super.geo(name, tint, geometry, at, more);
    if (!geometry.userData[name]) {
      const k = 1 / tileOf(name);
      geometry.userData[name] = {
        ...geometry,
        attributes: { ...geometry.attributes, uv: { array: Float32Array.from(geometry.attributes.uv.array, (v) => v * k) } },
        userData: { keepUv: true },
      };
    }
    return super.geo(name, tint, geometry.userData[name], at, more);
  }
  raw(name, parts, local, tint, uv) {
    super.raw(name, parts, local, tint, uv);
    const [p, start] = this.last;
    p.who ||= [];
    p.how ||= [];
    const S = this.size;
    const side = this.part.slice(-1);
    const part = this.part;
    for (let i = start; i < p.pos.length / 3; i += 1) {
      const [x, y] = [p.pos[i * 3], p.pos[i * 3 + 1]];
      let two = [0, 0];
      let k = 0;
      if (part === 'body') {
        two = [0, 1];
        k = smooth((y - S.hip - 0.12) / 0.62);
      } else if (part.startsWith('sleeve')) {
        const o = side === 'R' ? 3 : 6;
        two = [o, o + 1];
        k = smooth((S.hip + SHOULDER - y - (UPPER - 0.17)) / 0.34);
      } else if (part.startsWith('trouser')) {
        const o = side === 'R' ? 9 : 12;
        two = [o, o + 1];
        k = smooth((S.hip - y - (S.thigh - 0.17)) / 0.34);
      } else if (part === 'skirt') {
        const down = smooth((S.hip + 0.05 - y) / 0.75) * 0.8;
        p.who.push(0, 9, 12, 0);
        const r = smooth(0.5 - x / 0.7);
        p.how.push(1 - down, down * r, down * (1 - r), 0);
        continue;
      } else {
        two = [BONES.indexOf(part), 0];
        k = 0;
      }
      p.who.push(two[0], two[1], 0, 0);
      p.how.push(1 - k, k, 0, 0);
    }
    return this;
  }
  sew(parent, skeleton, bind) {
    const out = [];
    for (const p of this.piles.values()) {
      const g = new THREE.BufferGeometry();
      for (const [name, list, n] of [
        ['position', p.pos, 3],
        ['normal', p.nor, 3],
        ['uv', p.uv, 2],
        ['color', p.col, 3],
        ['skinWeight', p.how, 4],
      ])
        g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(p.who, 4));
      g.setIndex(p.index);
      const m = new THREE.SkinnedMesh(g, surface(p.name));
      m.castShadow = p.name !== 'glow';
      m.receiveShadow = true;
      m.frustumCulled = false;
      parent.add(m);
      m.bind(skeleton, bind);
      out.push(m);
    }
    this.piles.clear();
    return out;
  }
}
const dark = (tint, k = 0.8) => `#${new THREE.Color(tint).multiplyScalar(k).getHexString()}`;
const light = (tint, k = 0.25) => `#${new THREE.Color(tint).lerp(new THREE.Color('#ffffff'), k).getHexString()}`;

// ---------- Hair and hats. Head: 1.38 wide, 1.34 high, 1.3 deep, its chin at y = 0 ----------
const cap = (b, c, low = 0.62) => {
  b.geo('hair', c, round(1.5, 0.52, 1.42, 0.24), [0, 1.24, -0.03], {});
  b.geo('hair', c, round(1.5, 1.42 - low, 0.98, 0.26), [0, (1.42 + low) / 2, -0.26], {});
};
export const HAIR = {
  // each gets the batch, a colour, and dice
  none() {},
  short(b, c, r) {
    cap(b, c, 0.52);
    for (let row = 0; row < 3; row += 1)
      for (let i = 0; i < 6; i += 1) {
        const front = row === 0;
        b.geo(
          'hair',
          [c, light(c, 0.1), dark(c, 0.94)][(i + row) % 3],
          lock(0.36 + 0.06 * r(), front ? 0.46 + 0.1 * r() : 0.72, front ? 0.17 : 0.24, front ? 0.9 : 0.55, 0.24),
          [-0.58 + i * 0.23, front ? 1.33 : 1.42 + row * 0.02, front ? 0.46 : 0.1 - (row - 1) * 0.46],
          { turn: (front ? 0.3 : 0.2) + 0.3 * (r() - 0.5), tilt: front ? 1.72 : 1.2 },
        );
      }
    for (const s of [-1, 1]) b.geo('hair', dark(c, 0.93), bar(0.12, 0.42, 0.5, { bevel: 0.05, rings: 2 }), [s * 0.71, 0.86, 0.06]);
  },
  messy(b, c, r) {
    cap(b, c, 0.4);
    for (let i = 0; i < 22; i += 1) {
      const a = i * 2.39996;
      const d = Math.sqrt((i + 0.5) / 22);
      b.geo(
        'hair',
        pick([c, light(c, 0.1), dark(c, 0.9)], r()),
        lock(0.4 + 0.14 * r(), 0.6 + 0.24 * r(), 0.26, 0.9 + 0.6 * r(), 0.16),
        [Math.sin(a) * d * 0.56, 1.42 - d * d * 0.2, Math.cos(a) * d * 0.5 - 0.02],
        { turn: a + (r() - 0.5) * 0.7, tilt: 0.25 + d * 0.85 },
      );
    }
    for (let i = 0; i < 5; i += 1)
      b.geo('hair', i % 2 ? c : light(c, 0.1), lock(0.36, 0.52, 0.18, 1.2, 0.16), [-0.5 + i * 0.25, 1.32, 0.56], {
        turn: (i - 2) * 0.3 + 0.3,
        tilt: 0.9,
      });
  },
  curly(b, c, r) {
    cap(b, c, 0.46);
    for (let i = 0; i < 46; i += 1) {
      const a = i * 2.39996;
      const up = 1 - (i / 46) * 1.05;
      const out = Math.sqrt(Math.max(0, 1 - up * up));
      const [x, z] = [Math.sin(a) * out * 0.72, Math.cos(a) * out * 0.68];
      if (z > 0.42 && up < 0.42) continue;
      b.geo('hair', pick([c, light(c, 0.08), dark(c, 0.92)], r()), round(0.36, 0.36, 0.36, 0.15, 3), [x, 1.02 + up * 0.58, z], {
        turn: r() * 3,
        tilt: r() * 3,
      });
    }
  },
  bob(b, c, r) {
    cap(b, c, 0.2);
    for (const s of [-1, 1]) {
      b.geo('hair', c, bar(0.22, 1.16, 1, { bevel: 0.08, rings: 3, shape: (k) => [1, 1.1 - k * 0.12] }), [s * 0.76, 0.62, -0.1]);
    }
    b.geo('hair', dark(c, 0.95), bar(1.5, 1.2, 0.3, { bevel: 0.1, rings: 3 }), [0, 0.6, -0.68]);
    for (let i = 0; i < 7; i += 1)
      b.geo(
        'hair',
        i % 2 ? c : light(c, 0.08),
        bar(0.215, 0.46 + 0.05 * r(), 0.14, { bevel: 0.05, rings: 2 }),
        [-0.62 + i * 0.207, 1.2, 0.68],
        { tilt: -0.06 },
      );
  },
  long(b, c, r) {
    HAIR.bob(b, c, r);
    b.geo('hair', dark(c, 0.93), bar(1.42, 1.5, 0.3, { bevel: 0.1, rings: 3 }), [0, -0.4, -0.72], { tilt: 0.1 });
  },
  ponytail(b, c, r, hat) {
    cap(b, c, 0.4);
    for (let i = 0; i < (hat ? 0 : 5); i += 1)
      b.geo('hair', i % 2 ? c : light(c, 0.08), lock(0.42, 0.62, 0.2, 1.4, 0.3), [-0.44 + i * 0.2, 1.34, 0.46], {
        turn: -0.9 + i * 0.12,
        tilt: 0.5,
      });
    b.geo('plain', '#ff5f8a', ring(0.17, 0.08, 14), [0, 1.2, -0.86], { tilt: 0.5 });
    b.geo('hair', c, lock(0.6, 1.5, 0.46, 2.1, 0.2), [0, 1.2, -0.82], { turn: Math.PI, tilt: 1.0 });
  },
  bun(b, c) {
    b.geo('hair', c, round(1.46, 0.46, 1.4, 0.24), [0, 1.24, -0.03], {});
    b.geo('hair', c, round(1.45, 1.06, 0.92, 0.26), [0, 0.92, -0.28], {});
    for (let i = 0; i < 5; i += 1)
      b.geo('hair', i % 2 ? c : light(c, 0.1), lock(0.34, 0.86, 0.12, 0.6, 0.6), [-0.5 + i * 0.25, 1.24, 0.66], {
        turn: Math.PI,
        tilt: 0.85,
      });
    b.geo('hair', c, ball(0.42, 18), [0, 1.72, -0.2], { size: [1, 0.86, 1] });
    b.geo('hair', dark(c, 0.88), ring(0.3, 0.07, 18), [0, 1.54, -0.2], { tilt: Math.PI / 2 });
  },
  slick(b, c) {
    cap(b, c, 0.5);
    for (let row = 0; row < 3; row += 1)
      for (let i = 0; i < 5; i += 1)
        b.geo(
          'hair',
          [c, light(c, 0.2), dark(c, 0.94)][(i + row) % 3],
          lock(0.46, 1.16 - row * 0.1, 0.3, -1.7, 0.22),
          [-0.52 + i * 0.25 + row * 0.04, 1.2 + row * 0.13, 0.64 - row * 0.36],
          { tilt: -0.12 - row * 0.16, turn: 0.32 },
        );
    for (const s of [-1, 1]) {
      b.geo('hair', dark(c, 0.92), round(0.16, 0.5, 0.7, 0.07, 3), [s * 0.7, 0.92, -0.02]);
      b.geo('hair', dark(c, 0.86), round(0.13, 0.24, 0.24, 0.05, 3), [s * 0.7, 0.62, 0.2]);
    }
  },
  balding(b, c) {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i += 1)
        b.geo('hair', i % 2 ? c : dark(c, 0.92), round(0.28, 0.34, 0.36, 0.12, 3), [s * 0.72, 0.7 + (i % 2) * 0.16, 0.12 - i * 0.22], {
          turn: i,
        });
    }
    for (let i = 0; i < 6; i += 1)
      b.geo('hair', i % 2 ? c : dark(c, 0.92), round(0.34, 0.42, 0.3, 0.12, 3), [-0.55 + i * 0.22, 0.7 + (i % 2) * 0.14, -0.66]);
    for (let i = 0; i < 5; i += 1)
      b.geo(
        'hair',
        i % 2 ? c : light(c, 0.12),
        strand(
          `comb${i}`,
          [
            [-0.7, 0.92, 0.2 - i * 0.14],
            [-0.66, 1.14, 0.24 - i * 0.14],
            [-0.44, 1.335, 0.3 - i * 0.14],
            [0, 1.352, 0.34 - i * 0.13],
            [0.4, 1.338, 0.3 - i * 0.12],
            [0.62, 1.2, 0.22 - i * 0.12],
          ],
          0.03,
        ),
        [0, 0, 0],
      );
  },
  // What sticks out below a hat.
  under(b, c, r, kind) {
    b.geo('hair', c, round(1.47, 0.92, 0.9, 0.24), [0, 0.86, -0.28], {});
    for (let i = 0; i < 17; i += 1) {
      const a = Math.PI + ((i / 16) * 2 - 1) * 2.25;
      const k = Math.abs(Math.cos(a)) > 0.7 ? 1 : 0.94;
      b.geo(
        'hair',
        pick([c, light(c, 0.1), dark(c, 0.9)], r()),
        lock(0.36, 0.44 + 0.22 * r(), 0.2, 0.7 + 0.5 * r(), 0.16),
        [Math.sin(a) * 0.72 * k, 0.94, Math.cos(a) * 0.68 * k - 0.02],
        { turn: a + (r() - 0.5) * 0.5, tilt: 2.35 },
      );
    }
    if (kind !== 'beanie' && kind !== 'police')
      for (const s of [-1, 1])
        for (let i = 0; i < 2; i += 1)
          b.geo('hair', i ? c : light(c, 0.1), lock(0.3, 0.4, 0.14, 0.6, 0.16), [s * (0.42 + i * 0.16), 1.06, 0.64], {
            turn: s * 0.5,
            tilt: 2.5,
          });
  },
  curls(b, c, r) {
    cap(b, c, 0.5);
    for (let i = 0; i < 62; i += 1) {
      const a = i * 2.39996;
      const up = 1 - (i / 62) * 1.05;
      const out = Math.max(0, 1 - Math.max(0, up) ** 3.4) ** (1 / 3.4);
      const [sx, sz] = [Math.sin(a), Math.cos(a)];
      const q = out / (Math.abs(sx) ** 3 + Math.abs(sz) ** 3) ** (1 / 3);
      const [x, z] = [sx * q * 0.74, sz * q * 0.7];
      if (z > 0.4 && up < 0.12) continue;
      const y = 1.06 + up * 0.44;
      b.geo('hair', i % 3 ? c : light(c, 0.3), ring(0.13, 0.085, 12), [x, y, z], { turn: a, tilt: -up * 1.2 + r() * 0.3 });
      b.geo('hair', c, ball(0.15, 10), [x * 0.94, y, z * 0.94]);
    }
  },
  mohawk(b, c, r) {
    for (let i = 0; i < 8; i += 1)
      b.geo(
        'hair',
        i % 2 ? c : light(c, 0.12),
        lock(0.24, 0.72 - Math.abs(i - 3) * 0.05, 0.34, -0.5, 0.2),
        [0, 1.28 - Math.max(0, i - 4) * 0.13, 0.5 - i * 0.17],
        { tilt: 0.55 - i * 0.2, turn: (r() - 0.5) * 0.2 },
      );
  },
  plaits(b, c) {
    cap(b, c, 0.36);
    for (let i = 0; i < 6; i += 1)
      b.geo('hair', i % 2 ? c : light(c, 0.08), bar(0.24, 0.4, 0.14, { bevel: 0.05, rings: 2 }), [-0.6 + i * 0.24, 1.22, 0.66], {
        roll: (i - 2.5) * 0.05,
      });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i += 1)
        b.geo(
          'hair',
          i % 2 ? c : dark(c, 0.92),
          round(0.32 - i * 0.02, 0.28, 0.32 - i * 0.02, 0.12, 3),
          [s * (0.86 + i * 0.03), 0.62 - i * 0.22, -0.1],
          { turn: i * 0.6 },
        );
      b.geo('plain', '#ff5f8a', ring(0.11, 0.06, 12), [s * 1.0, -0.4, -0.1], { tilt: Math.PI / 2 });
    }
  },
};
export const HATS = {
  cap(b, c, more = {}) {
    b.geo('fabric', c, round(1.56, 0.62, 1.5, 0.3), [0, 1.26, -0.03]);
    b.geo('fabric', dark(c, 0.86), round(1.5, 0.12, 0.9, 0.05, 3), [0, 1.06, more.back ? -0.98 : 0.98], { tilt: more.back ? -0.12 : 0.12 });
    b.geo('plain', dark(c, 0.7), ball(0.09, 10), [0, 1.58, -0.03]);
    for (const s of [-1, 1]) b.box('plain', dark(c, 0.8), [0.025, 0.02, 0.9], [s * 0.3, 1.566, -0.03], { bevel: 0 });
  },
  police(b, c) {
    HATS.driver(b, c, { band: '#15171d' });
    b.geo('metal', '#ffce45', star(0.24, 0.1), [0, 1.42, 0.8], { tilt: -0.1 });
  },
  driver(b, c, { band = '#e8c45a' } = {}) {
    b.geo('fabric', c, round(1.5, 0.34, 1.44, 0.12), [0, 1.2, -0.02]);
    b.geo('fabric', c, round(1.86, 0.34, 1.76, 0.16), [0, 1.5, -0.04], { tilt: -0.08 });
    b.box('leather', band, [1.54, 0.13, 1.48], [0, 1.1, -0.02], { bevel: 0.03 });
    b.geo('leather', '#15171d', round(1.36, 0.09, 0.6, 0.04, 3), [0, 1.04, 0.86], { tilt: 0.36 });
  },
  beanie(b, c) {
    b.geo('knit', c, round(1.56, 0.8, 1.48, 0.36), [0, 1.26, -0.03]);
    b.geo('knit', dark(c, 0.82), round(1.62, 0.32, 1.54, 0.13), [0, 0.98, -0.03]);
    b.geo('knit', light(c, 0.2), ball(0.24, 14), [0, 1.76, -0.03]);
  },
  tiny(b, c) {
    b.geo('fabric', c, tube(0.46, 0.46, 0.07, 24), [0.1, 1.37, 0]);
    b.geo('fabric', c, tube(0.31, 0.29, 0.56, 24), [0.1, 1.66, 0]);
    b.geo('gloss', '#f2c23a', tube(0.312, 0.312, 0.13, 24), [0.1, 1.48, 0]);
  },
  propeller(b, c) {
    const q = [c, '#ffd23f', '#3aa0ff', '#3cc27a'];
    for (let i = 0; i < 4; i += 1) b.geo('fabric', q[i], round(0.8, 0.6, 0.78, 0.26), [i % 2 ? 0.37 : -0.37, 1.26, i < 2 ? 0.34 : -0.4]);
    b.geo('fabric', '#e5483b', round(1.2, 0.11, 0.56, 0.05, 3), [0, 1.04, 0.92], { tilt: 0.14 });
    b.geo('metal', '#cfd4dc', tube(0.05, 0.05, 0.26, 10), [0, 1.66, -0.02]);
  },
  party(b, c) {
    b.geo('gloss', c, new THREE.ConeGeometry(0.46, 1, 24), [0, 1.8, 0]);
    for (let i = 0; i < 9; i += 1)
      b.geo('plain', pick(['#ffd23f', '#ffffff', '#3aa0ff'], hash(i)), ball(0.07, 8), [
        Math.sin(i * 2.4) * (0.4 - i * 0.035),
        1.42 + i * 0.085,
        Math.cos(i * 2.4) * (0.4 - i * 0.035),
      ]);
    b.geo('plain', '#ffffff', ball(0.16, 12), [0, 2.32, 0]);
  },
  hard(b, c) {
    b.geo('gloss', c, round(1.56, 0.66, 1.5, 0.34), [0, 1.3, -0.03]);
    b.geo('gloss', c, round(1.72, 0.1, 1.78, 0.05, 3), [0, 1.04, 0.05]);
    b.box('gloss', c, [0.24, 0.1, 1.3], [0, 1.65, -0.03]);
  },
  crown(b, c = '#f2c23a') {
    b.geo('metal', c, tube(0.62, 0.62, 0.34, 28), [0, 1.44, -0.02]);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      b.geo('metal', c, new THREE.ConeGeometry(0.16, 0.36, 4), [Math.sin(a) * 0.55, 1.74, Math.cos(a) * 0.55 - 0.02]);
      b.geo('gloss', i % 2 ? '#e5483b' : '#3aa0ff', ball(0.07, 10), [Math.sin(a) * 0.62, 1.44, Math.cos(a) * 0.62 - 0.02]);
    }
  },
  band(b, c) {
    b.geo('knit', c, round(1.45, 0.24, 1.37, 0.1), [0, 1.08, 0]);
  },
  nightcap(b, c) {
    b.geo('fabric', c, round(1.48, 0.5, 1.42, 0.24), [0, 1.35, -0.05], { tilt: -0.05 });
    b.geo('knit', light(c, 0.55), round(1.56, 0.24, 1.5, 0.11), [0, 1.18, -0.04], { tilt: -0.05 });
    b.geo('fabric', c, lock(1.12, 1.7, 1.0, 1.9, 0.2), [0.02, 1.47, -0.1], { turn: 1.9, tilt: 0.12 });
    b.geo('knit', '#ffffff', ball(0.24, 14), [1.0, 2.13, -0.44]);
  },
};
const star = (r, deep) =>
  keep(`star${r},${deep}`, () => {
    const s = new THREE.Shape();
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2 + Math.PI / 2;
      const q = i % 2 ? r * 0.56 : r;
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q);
    }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false });
    g.translate(0, 0, -deep / 2);
    return g;
  });

// ---------- Clothes. Hips are at y = 0 here, the neck at 1.2; arms and legs hang down from 0 ----------
function dress(b, look, S) {
  const { wide: W, deep: D } = S;
  const f = D / 2;
  const top = { kind: 'tee', colour: '#3f8fd2', on: 'fabric', sleeve: null, ...look.top };
  const c = top.colour;
  const on = top.on || 'fabric';
  const long = top.sleeve ?? !['tee', 'polo', 'vest', 'shirt-short'].includes(top.kind);
  const arm = look.arms ?? 1;
  const skin = look.skin;
  const legs = { kind: 'trousers', colour: '#34406b', on: 'denim', ...look.legs };
  const torso = (tint, on2 = on, grow = 0) =>
    b.geo(
      on2,
      tint,
      bar(1.3 * W + grow, 1.2, D + grow, {
        bevel: 0.1,
        rings: 9,
        shape: look.belly
          ? (k) => [1 + look.belly * 0.12 * Math.sin(k * 2.6), 1 + look.belly * 0.36 * Math.sin(Math.min(1, k * 1.25) * 3.14)]
          : (k) => [0.965 + 0.035 * k, 1],
      }),
      [0, 0.6, 0],
    );
  const front = (y) => f * (look.belly ? 1 + look.belly * 0.36 * Math.sin(Math.min(1, (y / 1.2) * 1.25) * 3.14) : 1);
  b.on('body', [0, S.hip, 0], () => {
    b.geo('skin', skin, round(0.56, 0.34, 0.5, 0.1, 3), [0, 1.24, 0]);
    if (top.kind === 'stripes') {
      const n = 7;
      for (let i = 0; i < n; i += 1)
        b.geo(on, i % 2 ? top.second || '#f7f3ea' : c, bar(1.3 * W, 1.2 / n + 0.004, D, { bevel: 0.1, cap: 0.002, rings: 3 }), [
          0,
          (i + 0.5) * (1.2 / n),
          0,
        ]);
    } else torso(top.kind === 'dungarees' ? top.second || '#f4efe2' : ['blazer', 'coat', 'cardigan'].includes(top.kind) ? c : c);
    const hem = (tint, h = 0.15) =>
      b.geo('knit', tint, bar(1.33 * W, h, D + 0.05, { bevel: 0.1, cap: 0.035, rings: 2 }), [0, h / 2 - 0.02, 0]);
    const neck = (tint) => b.geo('knit', tint, round(0.74, 0.13, 0.62, 0.06, 3), [0, 1.2, 0.02]);
    const collar = (tint, up = 0) => {
      for (const s of [-1, 1]) {
        b.geo(
          on,
          tint,
          bar(0.42, 0.28, 0.09, { bevel: 0.035, rings: 2 }),
          [s * (up ? 0.34 : 0.23), up ? 1.16 : 1.12, front(1.1) + (up ? -0.03 : 0.02)],
          { roll: s * (up ? 1.02 : 0.46), tilt: 0.12 },
        );
        if (up)
          b.geo(
            on,
            dark(tint, 0.9),
            bar(0.3, 0.5, 0.08, { bevel: 0.03, rings: 2, shape: (k) => [1 - 0.25 * k, 1] }),
            [s * 0.5, 1.32, 0.12],
            { turn: s * 1.2, roll: s * -0.22 },
          );
        b.geo(on, tint, bar(0.1, 0.24 + up, 0.56, { bevel: 0.035, rings: 2 }), [s * 0.4, 1.2 + up * 0.5, 0.02], { roll: s * -0.2 });
      }
      b.geo(on, tint, bar(0.76, 0.24 + up, 0.1, { bevel: 0.035, rings: 2 }), [0, 1.21 + up * 0.5, -0.29]);
    };
    const buttons = (tint, n, x = 0, metal = 'plain') => {
      for (let i = 0; i < n; i += 1) {
        const y = 0.16 + (i * 0.86) / Math.max(1, n - 1);
        b.geo(metal, tint, tube(0.05, 0.05, 0.04, 12), [x, y, front(y) + 0.02], { tilt: Math.PI / 2 });
      }
    };
    const tie = (tint, second = light(tint)) => {
      b.geo('fabric', tint, bar(0.22, 0.17, 0.12, { bevel: 0.04, rings: 2, shape: (k) => [0.75 + 0.35 * k, 1] }), [
        0,
        1.08,
        front(1.08) + 0.05,
      ]);
      const L = 0.76;
      b.geo('fabric', tint, bar(0.36, L, 0.06, { bevel: 0.02, rings: 8, shape: (k) => [1 - 0.5 * k, 1] }), [
        0,
        1.0 - L / 2,
        front(0.6) + 0.045,
      ]);
      b.geo('fabric', tint, bar(0.25, 0.25, 0.055, { bevel: 0.015, rings: 2 }), [0, 1.0 - L, front(0.3) + 0.042], { roll: Math.PI / 4 });
      if (second !== tint)
        for (let i = 0; i < 4; i += 1) {
          const y = 0.86 - i * 0.19;
          b.geo('fabric', second, bar(0.2 + i * 0.045, 0.065, 0.066, { bevel: 0.012, rings: 2 }), [0, y, front(y * 0.5 + 0.3) + 0.047], {
            roll: 0.42,
          });
        }
    };
    const seam = (y) =>
      b.geo('plain', dark(c, 0.74), bar(1.3 * W + 0.01, 0.016, D + 0.012, { bevel: 0.1, cap: 0.002, rings: 2 }), [0, y, 0]);
    if (top.kind === 'hoodie') {
      hem(dark(c, 0.88));
      b.geo(on, c, round(1.02, 0.42, 0.56, 0.16), [0, 1.2, -f + 0.06], { tilt: 0.24 });
      b.geo(on, dark(c, 0.66), round(0.74, 0.2, 0.4, 0.09), [0, 1.36, -f + 0.16]);
      for (const s of [-1, 1]) {
        b.geo(on, light(c, 0.05), bar(0.34, 0.26, 0.2, { bevel: 0.07, rings: 2 }), [s * 0.3, 1.18, f - 0.08], { roll: s * 0.5 });
        b.geo('plain', '#f7f3ea', tube(0.026, 0.026, 0.36, 8), [s * 0.17, 0.92, f + 0.035]);
        b.geo('metal', '#cfd4dc', tube(0.034, 0.034, 0.07, 8), [s * 0.17, 0.72, f + 0.035]);
      }
      b.geo(on, light(c, 0.04), bar(0.86, 0.42, 0.1, { bevel: 0.045, rings: 2, shape: (k) => [1.06 - k * 0.24, 1] }), [0, 0.38, f + 0.02]);
      b.box('plain', dark(c, 0.72), [0.6, 0.012, 0.02], [0, 0.575, f + 0.07], { bevel: 0 });
      seam(1.02);
    }
    if (top.kind === 'tee' || top.kind === 'stripes') {
      neck(top.kind === 'stripes' ? dark(c, 0.9) : dark(c, 0.88));
      seam(0.09);
      if (top.tag) b.box('plain', '#ffffff', [0.18, 0.16, 0.02], [0, 1.08, f + 0.02], { bevel: 0.01 });
    }
    if (top.kind === 'sweater') {
      hem(dark(c, 0.86));
      neck(dark(c, 0.86));
      if (top.second)
        for (let i = 0; i < 9; i += 1)
          b.geo('knit', top.second, bar(0.1, 0.1, 0.03, { bevel: 0.01, rings: 2 }), [(i - 4) * 0.14 * W, 0.66 + (i % 2) * 0.09, f + 0.01], {
            roll: 0.78,
          });
    }
    if (['shirt', 'shirt-short', 'polo'].includes(top.kind)) {
      collar(light(c, 0.12), top.popped ? 0.2 : 0);
      b.geo(on, light(c, 0.05), bar(0.16, 1.02, 0.03, { bevel: 0.01, rings: 8 }), [0, 0.6, front(0.6) * (look.belly ? 0.985 : 1) + 0.01]);
      if (!top.tie) buttons(dark(c, 0.6), top.kind === 'polo' ? 2 : 5);
      if (top.tie) tie(...top.tie);
      if (top.kind !== 'polo') {
        b.geo(on, light(c, 0.05), bar(0.32, 0.3, 0.03, { bevel: 0.012, rings: 2 }), [0.36 * W, 0.78, front(0.78) + 0.01]);
      }
    }
    if (['blazer', 'coat', 'cardigan'].includes(top.kind)) {
      const inner = top.shirt || '#ffffff';
      b.geo('fabric', inner, bar(0.46, 1.06, 0.05, { bevel: 0.02, rings: 8, shape: (k) => [0.25 + 0.95 * k, 1] }), [0, 0.66, f + 0.005]);
      if (top.tie) tie(...top.tie);
      else if (top.kind !== 'cardigan') buttons('#d9d4c8', 3);
      if (top.kind !== 'cardigan') {
        for (const s of [-1, 1]) {
          b.geo(
            on,
            light(c, 0.09),
            bar(0.24, 0.72, 0.07, { bevel: 0.025, rings: 5, shape: (k) => [0.5 + 0.7 * k, 1] }),
            [s * 0.3, 0.82, f + 0.03],
            { roll: s * -0.2 },
          );
          b.geo(on, light(c, 0.05), bar(0.36, 0.12, 0.04, { bevel: 0.02, rings: 2 }), [s * 0.44 * W, 0.34, f + 0.01]);
        }
        collar(inner);
        for (const s of [-1, 1])
          b.geo(on, light(c, 0.09), bar(0.12, 0.2, 0.62, { bevel: 0.04, rings: 2 }), [s * 0.45, 1.19, -0.02], { roll: s * -0.3 });
      } else {
        neck(light(inner));
        for (const s of [-1, 1])
          b.geo('knit', dark(c, 0.86), bar(0.1, 1.14, 0.05, { bevel: 0.02, rings: 8 }), [s * 0.27, 0.6, f + 0.02], { roll: s * -0.09 });
        hem(dark(c, 0.86));
      }
      if (top.buttons)
        for (const y of [0.18, 0.42])
          for (const s of top.double ? [-1, 1] : [1]) b.geo('metal', top.buttons, ball(0.065, 10), [s * 0.2 * W, y, f + 0.04]);
    }
    if (top.kind === 'uniform') {
      collar(light(c, 0.08));
      tie('#1b1e27', '#1b1e27');
      for (const s of [-1, 1]) {
        b.geo(on, light(c, 0.06), bar(0.36, 0.34, 0.05, { bevel: 0.015, rings: 2 }), [s * 0.4, 0.76, f + 0.01]);
        b.geo(on, dark(c, 0.8), bar(0.38, 0.1, 0.07, { bevel: 0.015, rings: 2 }), [s * 0.4, 0.92, f + 0.015]);
        b.geo('fabric', '#1b1e27', bar(0.34, 0.06, 0.5, { bevel: 0.02, rings: 2 }), [s * 0.48, 1.21, 0]);
      }
      b.geo('metal', '#ffce45', star(0.17, 0.05), [0.4, 0.7, f + 0.06]);
      b.geo('plain', '#22252e', bar(0.16, 0.3, 0.12, { bevel: 0.03, rings: 2 }), [-0.52, 1.06, f + 0.02], { roll: 0.1 });
      b.box('metal', '#ffce45', [0.3, 0.08, 0.02], [-0.38, 0.64, f + 0.045]);
    }
    if (top.kind === 'dungarees') {
      b.geo('denim', c, bar(1.33 * W, 0.62, D + 0.04, { bevel: 0.06, rings: 4 }), [0, 0.3, 0]);
      b.geo('denim', c, bar(0.86, 0.5, 0.07, { bevel: 0.025, rings: 3 }), [0, 0.8, f + 0.01]);
      b.geo('denim', light(c, 0.1), bar(0.42, 0.26, 0.05, { bevel: 0.02, rings: 2 }), [0, 0.76, f + 0.05]);
      for (const s of [-1, 1]) {
        b.geo('denim', dark(c, 0.92), bar(0.16, 0.5, 0.06, { bevel: 0.02, rings: 2 }), [s * 0.36, 1.06, f + 0.005]);
        b.geo('denim', dark(c, 0.92), bar(0.16, 0.06, D + 0.06, { bevel: 0.02, rings: 2 }), [s * 0.36, 1.215, 0]);
        b.geo('metal', '#ffd34d', tube(0.07, 0.07, 0.05, 14), [s * 0.36, 0.96, f + 0.05], { tilt: Math.PI / 2 });
      }
      neck(dark(top.second || '#f4efe2', 0.92));
    }
    if (top.kind === 'vest') {
      neck(dark(c, 0.86));
      for (const y of [0.34, 0.56]) b.geo('plain', '#e9f0a0', bar(1.32 * W, 0.12, D + 0.03, { bevel: 0.02, rings: 2 }), [0, y, 0]);
    }
    const x = look.extras || [];
    const has = (n) => x.includes(n);
    // A flat picture or ribbon laid over the front (or back), following its shape.
    const drape = (w, h, [cx, cy], roll, lift, back) => {
      const g = new THREE.PlaneGeometry(w, h, 26, 6);
      const p = g.attributes.position;
      const n = g.attributes.normal;
      for (let i = 0; i < p.count; i += 1) {
        const [u, v] = [p.getX(i), p.getY(i)];
        const px = cx + u * Math.cos(roll) - v * Math.sin(roll);
        const py = cy + u * Math.sin(roll) + v * Math.cos(roll);
        const edge = 0.65 * W - 0.06;
        const past = Math.max(0, Math.abs(px) - edge);
        const X1 = Math.sign(px) * Math.min(Math.abs(px), edge + Math.min(past, 0.06 + lift));
        const z = front(clamp(py, 0, 1.2)) + lift - Math.max(0, past - 0.03);
        p.setXYZ(i, back ? -X1 : X1, Math.min(py, 1.2 + lift), (back ? -1 : 1) * z);
        n.setXYZ(i, past > 0.05 ? Math.sign(px) * (back ? -1 : 1) : 0, 0.05, back ? -1 : 1);
      }
      g.userData.keepUv = true;
      return g;
    };
    if (look.print) {
      const q = look.print;
      const text = wordPicture(q.text, {
        ink: q.ink || '#ffffff',
        w: 256,
        h: Math.round((256 * (q.size?.[1] || 0.5)) / (q.size?.[0] || 0.86)),
        pad: 0.02,
      });
      b.geo(
        printed(`${q.text}${q.ink}`, text),
        '#ffffff',
        drape(...(q.size || [0.86, 0.5]), [0, q.y ?? 0.66], 0, has('apron') ? 0.085 : 0.012, q.back),
        [0, 0, 0],
      );
    }
    if (has('sash')) {
      const w = 1.3 * W;
      const tilt = Math.atan2(1.0, w * 0.98);
      const long = Math.hypot(1.0, w * 0.98) + 0.34;
      for (const back of [false, true]) {
        b.geo('gloss', '#c08a14', drape(long, 0.4, [0, 0.66], back ? -tilt : tilt, 0.05, back), [0, 0, 0]);
        b.geo('gloss', '#f7c531', drape(long, 0.32, [0, 0.66], back ? -tilt : tilt, 0.06, back), [0, 0, 0]);
      }
      b.geo(
        printed('sash', wordPicture(look.sash || 'MAYOR', { ink: '#5a2d94', w: 384, h: 84, pad: 0.02 })),
        '#ffffff',
        drape(1.02, 0.24, [0.02, 0.675], tilt, 0.085),
        [0, 0, 0],
      );
    }
    if (has('apron')) {
      const tint = look.apron || '#2f9e5b';
      b.geo('fabric', tint, bar(0.98, 0.66, 0.07, { bevel: 0.03, rings: 3 }), [0, 0.76, f + 0.04]);
      b.geo('fabric', tint, bar(1.28 * W, 0.86, 0.08, { bevel: 0.03, rings: 3 }), [0, 0.06, f + 0.05]);
      b.geo('fabric', dark(tint, 0.8), bar(1.35 * W, 0.12, D + 0.08, { bevel: 0.03, rings: 2 }), [0, 0.44, 0]);
      b.geo('fabric', dark(tint, 0.86), bar(0.8, 0.26, 0.04, { bevel: 0.015, rings: 2 }), [0, 0.1, f + 0.1]);
      for (const e of [-1, 1])
        b.geo('fabric', dark(tint, 0.86), bar(0.1, 0.26, 0.05, { bevel: 0.02, rings: 2 }), [e * 0.42, 1.12, f + 0.02], { roll: e * -0.2 });
    }
    if (has('belt') || ['shirt', 'shirt-short', 'uniform'].includes(top.kind)) {
      b.geo(
        'leather',
        look.belt || '#3b2a20',
        bar(1.33 * W, 0.15, D + 0.05, { bevel: 0.03, rings: 2, shape: look.belly ? () => [1.03, 1.05] : null }),
        [0, 0.06, 0],
      );
      b.box('metal', '#e8c45a', [0.24, 0.19, 0.05], [0, 0.06, f * (look.belly ? 1.05 : 1) + 0.04], { bevel: 0.02 });
    }
    if (has('pouches')) {
      b.geo('leather', '#1b1e27', bar(0.26, 0.26, 0.16, { bevel: 0.04, rings: 2 }), [-0.5, 0.02, f + 0.03]);
      b.geo('metal', '#c9ced6', ring(0.09, 0.025, 16), [0.46, -0.02, f + 0.07]);
      b.geo('metal', '#c9ced6', ring(0.09, 0.025, 16), [0.56, -0.07, f + 0.08], { roll: 1 });
      b.geo('leather', '#1b1e27', tube(0.055, 0.055, 0.5, 10), [-0.74, -0.16, 0.05]);
    }
    if (has('chain'))
      for (let i = 0; i < 17; i += 1) {
        const a = ((i / 16) * 2 - 1) * 1.45;
        const px = Math.sin(a) * 0.46;
        const y = 1.16 - Math.cos(a) * 0.36;
        b.geo('metal', '#ffc93a', ring(0.05, 0.022, 10), [px, y, front(y) + 0.045 - Math.max(0, y - 1.08) * 0.6], {
          roll: a,
          turn: i % 2 ? 0.9 : 0,
        });
        if (i === 8) b.geo('metal', '#ffc93a', tube(0.14, 0.14, 0.05, 20), [0, y - 0.18, front(0.7) + 0.06], { tilt: Math.PI / 2 });
      }
    if (has('pearls'))
      for (let i = 0; i < 13; i += 1) {
        const a = ((i / 12) * 2 - 1) * 1.35;
        b.geo('gloss', '#fff8ee', ball(0.072, 12), [Math.sin(a) * 0.38, 1.18 - Math.cos(a) * 0.2, f + 0.05 - Math.abs(Math.sin(a)) * 0.1]);
      }
    if (has('whistle')) {
      for (const s of [-1, 1])
        b.geo('plain', '#e5483b', bar(0.045, 0.56, 0.03, { bevel: 0.01, rings: 2 }), [s * 0.12, 0.92, f + 0.09], { roll: s * -0.42 });
      b.geo('metal', '#d5d9e0', tube(0.09, 0.09, 0.13, 14), [0, 0.62, f + 0.12], { roll: Math.PI / 2 });
      b.box('metal', '#d5d9e0', [0.1, 0.08, 0.2], [0, 0.68, f + 0.2]);
    }
    if (has('patches'))
      for (const [px, y, s, tint] of [
        [-0.4, 0.3, 0.3, '#8a6a3f'],
        [0.44, 0.72, 0.24, '#5a7a5c'],
        [0.3, 0.2, 0.2, '#a0563f'],
      ]) {
        b.geo('fabric', tint, bar(s, s, 0.03, { bevel: 0.008, rings: 2 }), [px, y, f + 0.02], { roll: 0.12 });
        for (let i = 0; i < 4; i += 1)
          for (const e of [-1, 1]) {
            b.box('plain', '#efe2c4', [0.02, 0.07, 0.02], [px + (i / 3 - 0.5) * s * 0.8, y + e * s * 0.5, f + 0.04], { bevel: 0 });
            b.box('plain', '#efe2c4', [0.07, 0.02, 0.02], [px + e * s * 0.5, y + (i / 3 - 0.5) * s * 0.8, f + 0.04], { bevel: 0 });
          }
      }
    if (has('cash'))
      for (const s of [-1, 1])
        for (let i = 0; i < 3; i += 1)
          b.box(
            'fabric',
            i % 2 ? '#8fd09a' : '#69ad76',
            [0.3, 0.36, 0.02],
            [s * (0.46 * W) + (i - 1) * 0.06, 0.2 + i * 0.03, front(0.24) + 0.03 + i * 0.015],
            { roll: (i - 1) * 0.24, tilt: 0.25, bevel: 0 },
          );
    if (has('scarf')) {
      b.geo('knit', look.scarf || '#c9483b', round(1.0, 0.26, 0.86, 0.12), [0, 1.2, 0.02]);
      b.geo('knit', look.scarf || '#c9483b', bar(0.28, 0.7, 0.1, { bevel: 0.04, rings: 4 }), [0.26, 0.86, f + 0.05], { roll: 0.08 });
    }
    if (has('backpack')) {
      b.geo('fabric', look.bag || '#e5483b', round(0.94, 0.98, 0.42, 0.14), [0, 0.7, -f - 0.2]);
      b.geo('fabric', dark(look.bag || '#e5483b', 0.85), round(0.72, 0.42, 0.16, 0.06), [0, 0.46, -f - 0.42]);
      for (const s of [-1, 1])
        b.geo('fabric', dark(look.bag || '#e5483b', 0.85), bar(0.15, 1.0, 0.05, { bevel: 0.02, rings: 5 }), [s * 0.42, 0.72, f + 0.02]);
    }
  });
  // Arms
  for (const [side, s] of [
    ['R', -1],
    ['L', 1],
  ]) {
    const at = [s * S.arm, S.hip + SHOULDER, 0];
    const [w, d] = [0.52 * arm, 0.6 * Math.min(arm, 1.35)];
    const bulge =
      arm > 1.2 ? (k) => [0.72 + 0.34 * Math.sin(clamp(k * 1.5 - 0.35) * 3.14), 0.78 + 0.3 * Math.sin(clamp(k * 1.5 - 0.35) * 3.14)] : null;
    const cloth = top.kind === 'dungarees' ? top.second || '#f4efe2' : top.kind === 'vest' ? skin : top.sleeves || c;
    const material = top.kind === 'vest' ? 'skin' : top.kind === 'dungarees' ? 'fabric' : on;
    b.on(`sleeve${side}`, at, () => {
      if (long) {
        b.geo(material, cloth, bar(w, 0.94, d, { bevel: 0.1, rings: 9, shape: bulge }), [0, -0.22, 0]);
        b.geo(
          'knit',
          ['shirt', 'uniform', 'blazer', 'coat'].includes(top.kind) ? light(cloth, 0.1) : dark(cloth, 0.88),
          bar(w * (bulge ? 0.8 : 1) + 0.03, 0.12, d * (bulge ? 0.86 : 1) + 0.03, { bevel: 0.04, rings: 2 }),
          [0, -0.63, 0],
        );
        if (['blazer', 'coat'].includes(top.kind))
          b.geo('fabric', top.shirt || '#ffffff', bar(w - 0.02, 0.08, d - 0.02, { bevel: 0.03, rings: 2 }), [0, -0.71, 0]);
        if (top.elbow) b.geo('leather', top.elbow, round(0.34, 0.32, 0.06, 0.03, 2), [0, UPPER * -1, -d / 2 - 0.01]);
      } else {
        b.geo('skin', skin, bar(w - 0.03, 0.94, d - 0.03, { bevel: 0.09, rings: 9, shape: bulge }), [0, -0.22, 0]);
        if (top.kind !== 'vest') {
          b.geo(material, cloth, bar(w + 0.02, 0.5, d + 0.02, { bevel: 0.08, rings: 5 }), [0, 0.02, 0]);
          b.geo(material, dark(cloth, 0.9), bar(w + 0.03, 0.07, d + 0.03, { bevel: 0.02, rings: 2 }), [0, -0.21, 0]);
        }
      }
      if ((look.extras || []).includes('stripe-band'))
        b.geo('plain', '#ffce45', bar(w + 0.03, 0.06, d + 0.03, { bevel: 0.02, rings: 2 }), [0, 0.05, 0]);
    });
    b.on(`hand${side}`, [at[0], at[1] - UPPER - FORE, 0], () => {
      const glove = look.gloves;
      b.geo('skin', skin, bar(w * (bulge ? 0.86 : 1), 0.36, d * (bulge ? 0.9 : 1), { bevel: 0.1, rings: 3 }), [0, -0.16, 0]);
      if (glove) {
        b.geo('knit', glove, bar(w + 0.03, 0.25, d + 0.03, { bevel: 0.05, rings: 2 }), [0, -0.085, 0]);
        b.geo('knit', dark(glove, 0.8), bar(w + 0.045, 0.045, d + 0.045, { bevel: 0.015, rings: 2 }), [0, -0.2, 0]);
      }
      if ((look.extras || []).includes('watch') && s > 0) {
        b.geo('metal', '#ffc93a', bar(w + 0.05, 0.1, d + 0.05, { bevel: 0.03, rings: 2 }), [0, 0.0, 0]);
        b.geo('gloss', '#1b1e27', tube(0.12, 0.12, 0.05, 18), [s * (w / 2 + 0.035), 0, 0], { roll: Math.PI / 2 });
      }
    });
  }
  // Legs and shoes
  for (const [side, s] of [
    ['R', -1],
    ['L', 1],
  ]) {
    const w = 0.6 * W;
    const at = [s * S.leg, S.hip, 0];
    const T = S.thigh + SHIN;
    const short = legs.kind === 'shorts';
    const bare = legs.kind === 'skirt' || short;
    b.on(`trouser${side}`, at, () => {
      if (bare) {
        b.geo('skin', skin, bar(w - 0.06, T + 0.06, 0.56, { bevel: 0.1, rings: 9 }), [0, -T / 2 + 0.03, 0]);
        if (short) {
          b.geo(legs.on, legs.colour, bar(w + 0.01, 0.6, 0.67, { bevel: 0.07, rings: 6 }), [0, -0.2, 0]);
          b.geo(legs.on, dark(legs.colour, 0.84), bar(w + 0.03, 0.06, 0.69, { bevel: 0.02, rings: 2 }), [0, -0.47, 0]);
        }
        const sock = legs.socks?.[s < 0 ? 0 : 1] || '#ffffff';
        b.geo('knit', sock, bar(w - 0.02, 0.3, 0.6, { bevel: 0.05, rings: 3 }), [0, -T + 0.12, 0]);
        b.geo('knit', light(sock, 0.4), bar(w, 0.05, 0.62, { bevel: 0.02, rings: 2 }), [0, -T + 0.25, 0]);
      } else {
        b.geo(legs.on, legs.colour, bar(w, T + 0.08, 0.64, { bevel: 0.09, rings: 10 }), [0, -T / 2 + 0.05, 0]);
        b.geo(legs.on, dark(legs.colour, 0.84), bar(w + 0.02, 0.08, 0.66, { bevel: 0.025, rings: 2 }), [0, -T + 0.06, 0]);
        b.box('plain', dark(legs.colour, 0.72), [0.012, T - 0.1, 0.012], [s * (w / 2 + 0.002), -T / 2, 0], { bevel: 0 });
        if (legs.crease) b.box('plain', dark(legs.colour, 0.86), [0.02, T - 0.1, 0.02], [0, -T / 2, 0.32], { bevel: 0 });
        if (legs.patch && s < 0)
          b.geo('fabric', legs.patch, bar(0.32, 0.3, 0.03, { bevel: 0.01, rings: 3 }), [0.02, -S.thigh, 0.325], { roll: 0.1 });
      }
    });
    const shoe = Array.isArray(look.shoes) ? look.shoes[s < 0 ? 0 : 1] : look.shoes || '#f2f0ea';
    const kind = look.shoe || 'trainer';
    b.on(`foot${side}`, [at[0], at[1] - T, 0], () => {
      const grip = kind === 'slipper' ? dark(shoe, 0.7) : kind === 'trainer' ? '#f7f5ef' : '#2a211d';
      b.geo('plain', grip, bar(w + 0.05, 0.1, 0.82, { bevel: 0.035, rings: 2 }), [0, -SOLE + 0.05, 0.07]);
      b.geo(
        kind === 'trainer' ? 'fabric' : kind === 'slipper' ? 'carpet' : 'leather',
        shoe,
        bar(w + 0.02, 0.22, 0.76, { bevel: 0.075, rings: 2 }),
        [0, -0.01, 0.055],
      );
      if (kind === 'trainer') {
        b.geo('fabric', dark(shoe, 0.93), bar(w - 0.06, 0.12, 0.24, { bevel: 0.05, rings: 2 }), [0, 0.0, 0.35]);
        for (let i = 0; i < 2; i += 1) b.box('plain', '#ffffff', [w * 0.56, 0.03, 0.04], [0, 0.11, 0.2 + i * 0.09], { bevel: 0.01 });
        b.box('plain', look.flash || '#c9ccd2', [w + 0.03, 0.05, 0.26], [0, -0.03, -0.02], { roll: 0, tilt: 0.3, bevel: 0.01 });
      }
      if (kind === 'slipper') b.geo('carpet', light(shoe, 0.5), ball(0.12, 10), [0, 0.12, 0.34]);
    });
  }
  if (legs.kind === 'skirt')
    b.on('skirt', [0, S.hip, 0], () => {
      b.geo(
        legs.on,
        legs.colour,
        bar(1.46 * W, legs.long || 0.86, D + 0.22, { bevel: 0.06, rings: 8, shape: (k) => [1.12 - 0.2 * k, 1.2 - 0.34 * k] }),
        [0, 0.06 - (legs.long || 0.86) / 2 + 0.06, 0],
      );
      if (legs.dots)
        for (let i = 0; i < 26; i += 1) {
          const a = i * 2.39996;
          const y = -0.05 - (i / 26) * ((legs.long || 0.86) - 0.2);
          const [nx, nz] = [Math.sin(a), Math.cos(a)];
          const big = Math.max(Math.abs(nx) / (0.73 * W * 1.02), Math.abs(nz) / ((D + 0.22) * 0.52));
          b.geo('plain', pick([legs.dots, '#fff4d6', '#ffd3df'], hash(i)), ball(0.065, 8), [nx / big, y, nz / big], { size: [1, 1, 1] });
        }
    });
  if (legs.kind !== 'skirt')
    b.on('body', [0, S.hip, 0], () =>
      b.geo(
        legs.on,
        legs.colour,
        bar(1.24 * W, 0.24, D - 0.04, { bevel: 0.06, rings: 2, shape: look.belly ? () => [1, 1.02] : null }),
        [0, -0.02, 0],
      ),
    );
  if (['coat'].includes(top.kind) && top.long !== false)
    b.on('skirt', [0, S.hip, 0], () => {
      const L = top.long || 0.62;
      b.geo(on, c, bar(1.4 * W, L, D + 0.16, { bevel: 0.05, rings: 7, shape: (k) => [1.06 - 0.09 * k, 1.12 - 0.12 * k] }), [
        0,
        0.08 - L / 2,
        0,
      ]);
      b.box('plain', dark(c, 0.6), [0.03, L, 0.02], [0, 0.08 - L / 2, f + 0.12], { bevel: 0 });
    });
}

// ---------- Head ----------
// Moustaches are not part of the head, because their ends move with the mouth: [shape, colour, at, turn, tilt] of one side.
const WHISKERS = {
  moustache: (tint) => [
    [lock(0.3, 0.56, 0.2, 1.1, 0.2), tint, [0.02, 0, 0], 1.5, 1.42],
    [lock(0.2, 0.36, 0.16, 0.9, 0.24), dark(tint, 0.94), [0.04, -0.05, 0.02], 1.45, 1.65],
  ],
  long: (tint) => [[lock(0.26, 0.5, 0.18, 1.0, 0.2), light(tint, 0.12), [0.02, -0.01, 0], 1.45, 1.6]],
};
function headOf(b, look, r) {
  b.geo('skin', look.skin, round(1.38, 1.34, 1.3, 0.34, 6), [0, 0.66, 0]);
  const x = look.extras || [];
  const has = (n) => x.includes(n);
  if (look.ears !== false)
    for (const s of [-1, 1]) {
      b.geo('skin', look.skin, round(0.2, 0.36, 0.3, 0.09, 3), [s * 0.72, 0.62, 0]);
      b.geo('skin', dark(look.skin, 0.88), round(0.06, 0.2, 0.16, 0.03, 2), [s * 0.81, 0.62, 0.02]);
    }
  const hair = { style: 'none', colour: '#4a3426', ...look.hair };
  HAIR[
    look.hat &&
    !['tiny', 'party', 'band'].includes(look.hat.kind) &&
    !['none', 'bob', 'long', 'plaits', 'ponytail', 'balding'].includes(hair.style)
      ? 'under'
      : hair.style
  ](b, hair.colour, r, look.hat?.kind);
  if (look.hat) HATS[look.hat.kind](b, look.hat.colour, look.hat);
  const beard = look.beard;
  if (beard?.kind === 'brush')
    b.geo('hair', beard.colour, bar(0.62, 0.2, 0.16, { bevel: 0.05, rings: 2, shape: (k) => [1.08 - k * 0.2, 1] }), [0, 0.47, 0.71]);
  if (beard?.kind === 'long') {
    for (let i = 0; i < 15; i += 1) {
      const a = ((i / 14) * 2 - 1) * 1.6;
      b.geo(
        'hair',
        i % 3 === 0 ? light(beard.colour, 0.22) : i % 3 === 1 ? beard.colour : dark(beard.colour, 0.9),
        lock(0.34, 0.95 - Math.abs(a) * 0.3 + 0.12 * r(), 0.3, 0.45, 0.14),
        [Math.sin(a) * 0.64, 0.26 + Math.abs(a) * 0.2, 0.18 + Math.cos(a) * 0.48],
        { turn: a, tilt: 2.72, roll: 0 },
      );
    }
    for (let i = 0; i < 6; i += 1)
      b.geo('hair', i % 2 ? beard.colour : light(beard.colour, 0.15), lock(0.36, 0.72, 0.24, 0.4, 0.14), [(i - 2.5) * 0.19, 0.2, 0.62], {
        tilt: 2.86,
        turn: (i - 2.5) * 0.12,
      });
    for (const s of [-1, 1]) b.geo('hair', beard.colour, bar(0.12, 0.66, 0.4, { bevel: 0.05, rings: 2 }), [s * 0.7, 0.5, 0.22]);
  }
  if (has('glasses') || has('round-glasses')) {
    const tint = look.glasses || '#23262e';
    for (const s of [-1, 1]) {
      const shape = has('round-glasses')
        ? ring(0.235, 0.038, 24)
        : keep('frame', () => {
            const g = new THREE.TorusGeometry(0.27, 0.036, 6, 4);
            g.rotateZ(Math.PI / 4);
            g.computeVertexNormals();
            return g;
          });
      b.geo('gloss', tint, shape, [s * 0.31, 0.78, 0.7], { turn: s * 0.1, size: has('round-glasses') ? 1 : [1.18, 0.92, 1] });
      b.box('gloss', tint, [0.05, 0.06, 0.72], [s * 0.7, 0.8, 0.34]);
    }
    b.box('gloss', tint, [0.13, 0.05, 0.05], [0, 0.8, 0.72]);
  }
  if (has('shades')) {
    for (const s of [-1, 1]) {
      b.geo(
        'leather',
        '#14161c',
        bar(0.5, 0.36, 0.09, { bevel: 0.04, rings: 3, shape: (k) => [0.78 + 0.24 * k, 1] }),
        [s * 0.29, 0.77, 0.7],
        { turn: s * 0.12, roll: s * -0.06 },
      );
      b.box('metal', look.glasses || '#d8b24a', [0.56, 0.05, 0.07], [s * 0.29, 0.96, 0.71], { turn: s * 0.12 });
      b.box('metal', look.glasses || '#d8b24a', [0.05, 0.06, 0.74], [s * 0.7, 0.92, 0.34]);
      b.box('plain', '#ffffff', [0.11, 0.025, 0.012], [s * 0.29 - 0.09, 0.87, 0.752], { roll: 0.5, bevel: 0, turn: s * 0.12 });
    }
    b.box('metal', look.glasses || '#d8b24a', [0.16, 0.05, 0.05], [0, 0.93, 0.72]);
  }
  if (has('plaster')) {
    const spot = place(0.4, 1.13, 0.612, -0.5, 0.24, 0);
    b.at(spot, () => {
      for (const q of [0.8, -0.8]) {
        b.geo('plain', '#d98f5c', round(0.42, 0.15, 0.05, 0.022, 2), [0, 0, 0], { roll: q });
        for (const e of [-1, 1])
          for (let i = 0; i < 2; i += 1)
            b.box(
              'plain',
              '#b06f42',
              [0.018, 0.018, 0.06],
              [Math.cos(q) * e * (0.13 + i * 0.045), Math.sin(q) * e * (0.13 + i * 0.045), 0.002],
              { bevel: 0 },
            );
      }
      b.geo('plain', '#f6dcc0', round(0.14, 0.14, 0.065, 0.02, 2), [0, 0, 0], { roll: 0.8 });
    });
  }
  if (has('pencil')) {
    b.geo('plain', '#f2b632', tube(0.045, 0.045, 0.7, 6), [0.78, 0.92, 0.12], { tilt: 1.35 });
    b.geo('plain', '#ff8fa3', tube(0.05, 0.05, 0.1, 8), [0.78, 1.0, -0.24], { tilt: 1.35 });
  }
  if (has('earrings')) for (const s of [-1, 1]) b.geo('gloss', '#fff4e2', ball(0.075, 10), [s * 0.78, 0.4, 0.04]);
  if (has('headphones')) {
    b.geo('plain', '#23262e', ring(0.78, 0.06, 28), [0, 0.72, 0]);
    for (const s of [-1, 1]) b.geo('plain', '#e5483b', tube(0.26, 0.26, 0.2, 18), [s * 0.82, 0.62, 0], { roll: Math.PI / 2 });
  }
}

// ---------- Putting a person together ----------
const faceShape = keep('face', () => {
  // the front of the head, with the face stretched over it like a mask
  const g = new RoundedBoxGeometry(1.388, 1.348, 1.31, 6, 0.345);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const pos = [];
  const nor = [];
  const uv = [];
  for (let i = 0; i < p.count; i += 3) {
    if (Math.max(n.getZ(i), n.getZ(i + 1), n.getZ(i + 2)) < 0.28 || Math.min(p.getZ(i), p.getZ(i + 1), p.getZ(i + 2)) < 0.3) continue;
    for (let k = i; k < i + 3; k += 1) {
      pos.push(p.getX(k), p.getY(k), p.getZ(k));
      nor.push(n.getX(k), n.getY(k), n.getZ(k));
      uv.push(p.getX(k) / 1.388 + 0.5, p.getY(k) / 1.348 + 0.5);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
});

export class Person {
  constructor(parent, look, { seed = 1, faceSize = 512 } = {}) {
    const tall = look.tall ?? 1;
    const wide = look.wide ?? 1;
    this.look = look;
    this.seed = seed;
    const S = {
      hip: (THIGH + SHIN) * tall + SOLE,
      thigh: THIGH * tall,
      shin: SHIN * tall,
      wide,
      deep: 0.7 * (look.deep ?? (wide > 1.15 ? 1.24 : 1)),
      leg: 0.32 * wide,
      arm: 0.65 * wide + 0.26 * (look.arms ?? 1) + 0.012,
      head: 0.64 * (look.head ?? 1),
    };
    this.S = S;
    this.root = group(parent);
    this.body = group(this.root);
    this.body.scale.setScalar(0.98 * (look.size ?? 1));
    this.height = (S.hip + NECK + 1.36 * S.head) * 0.98 * (look.size ?? 1);
    const J = {};
    const joint = (name, under, x, y, z) => {
      const j = new THREE.Bone();
      j.name = name;
      j.position.set(x, y, z);
      (under ? J[under] : this.body).add(j);
      J[name] = j;
      return j;
    };
    this.J = J;
    joint('hips', null, 0, S.hip, 0);
    joint('chest', 'hips', 0, 0.42, 0);
    joint('head', 'chest', 0, NECK - 0.42, 0);
    for (const [q, s] of [
      ['R', -1],
      ['L', 1],
    ]) {
      joint(`arm${q}`, 'chest', s * S.arm, SHOULDER - 0.42, 0);
      joint(`fore${q}`, `arm${q}`, 0, -UPPER, 0);
      joint(`hand${q}`, `fore${q}`, 0, -FORE, 0);
    }
    for (const [q, s] of [
      ['R', -1],
      ['L', 1],
    ]) {
      joint(`leg${q}`, 'hips', s * S.leg, 0, 0);
      joint(`shin${q}`, `leg${q}`, 0, -S.thigh, 0);
      joint(`foot${q}`, `shin${q}`, 0, -S.shin, 0);
    }
    for (const q of ['R', 'L']) {
      J[`arm${q}`].rotation.order = 'ZXY';
      J[`leg${q}`].rotation.order = 'ZXY';
      J[`hand${q}`].rotation.order = 'YXZ';
    }
    J.head.rotation.order = J.chest.rotation.order = J.hips.rotation.order = 'YXZ';
    this.body.updateMatrixWorld(true);
    const still = this.body.matrixWorld.clone();
    const bones = BONES.map((n) => J[n]);
    const inverse = bones.map((o) => new THREE.Matrix4().copy(o.matrixWorld).invert().multiply(still));
    const skeleton = new THREE.Skeleton(bones, inverse);
    const b = new Tailor(S);
    dress(b, look, S);
    b.on('head', [0, S.hip + NECK, 0], () => headOf(b, look, dice(seed * 7 + 3)), S.head);
    this.meshes = b.sew(this.body, skeleton, new THREE.Matrix4());
    // Head things that move on their own, and the face itself.
    this.headTop = group(J.head);
    this.headTop.scale.setScalar(S.head);
    const [cr, cg, cb] = new THREE.Color(look.skin || '#f3c9a2').toArray();
    this.face = new Face({ whites: 0.2126 * cr + 0.7152 * cg + 0.0722 * cb < 0.26, ...look.face }, faceSize);
    /* dark eyes on dark skin need some white around them */ this.mask = add(this.headTop, faceShape, this.face.material, [0, 0.66, 0], {
      cast: false,
    });
    this.mask.frustumCulled = false;
    this.mask.userData.face = true;
    this.swing = [];
    this.spin = [];
    this.held = [];
    this.whiskers = [];
    this.extra(look);
  }
  // Loose parts swing a moment later than the body: ties, tags, bobbles, receipts.
  loose(parent, at, amount = 1) {
    const g = group(parent, ...at);
    this.swing.push([g, amount]);
    return g;
  }
  extra(look) {
    const { J, S } = this;
    const f = S.deep / 2;
    const x = look.extras || [];
    const has = (n) => x.includes(n);
    const chest = (y) => y - 0.42;
    if (has('tag')) {
      const g = this.loose(J.chest, [-0.36, chest(0.7), f * (look.belly ? 1.3 : 1) + 0.05], 1.6);
      add(g, tube(0.008, 0.008, 0.2, 6), paint('#ffffff'), [0, -0.1, 0]);
      add(g, round(0.32, 0.24, 0.03, 0.012, 2), paint('#f4423a'), [0, -0.3, 0]);
      sign(g, 'SALE', [0.3, 0.16], [0, -0.3, 0.02], { ink: '#ffffff', pad: 0.02 });
    }
    if (has('receipts'))
      for (let i = 0; i < 3; i += 1) {
        const g = this.loose(J.hips, [0.3 + i * 0.14, 0.06, -f * (look.belly ? 1.06 : 1) - 0.03 - i * 0.02], 1.2);
        const long = 0.8 + i * 0.26;
        add(g, bar(0.17, long, 0.012, { bevel: 0.003, rings: 2 }), paint('#fdfbf3'), [0, -long / 2, 0]);
        for (let k = 0; k < 6; k += 1)
          add(g, bar(0.11, 0.014, 0.004, { bevel: 0.001, rings: 2 }), paint('#8b909a'), [0, -0.1 - k * 0.1, -0.009]);
      }
    const whiskers = WHISKERS[look.beard?.kind]?.(look.beard.colour) || [];
    for (const s of whiskers.length ? [-1, 1] : []) {
      const g = group(this.headTop, 0, 0.47, 0.72);
      const b = new Batch();
      for (const [shape, tint, [px, y, z], turn, tilt] of whiskers) b.geo('hair', tint, shape, [s * px, y, z], { turn: s * turn, tilt });
      b.build(g);
      this.whiskers.push([g, s]);
    }
    if (look.hat?.kind === 'propeller') {
      const g = group(this.headTop, 0, 1.8, -0.02);
      for (const s of [-1, 1]) {
        const m = add(g, round(0.5, 0.035, 0.17, 0.015, 2), paint(s > 0 ? '#e5483b' : '#ffd23f', 'gloss'), [s * 0.27, 0, 0]);
        m.rotation.x = s * 0.5;
      }
      add(g, ball(0.07, 10), paint('#cfd4dc', 'metal'), [0, 0, 0]);
      this.spin.push(g);
    }
    if (has('bow')) {
      const g = group(J.chest, 0, chest(1.09), f + 0.06);
      for (const s of [-1, 1]) {
        const m = add(g, bar(0.3, 0.26, 0.1, { bevel: 0.04, rings: 2 }), paint(look.bow || '#e5483b', 'fabric'), [s * 0.17, 0, 0]);
        m.rotation.z = s * 0.2;
      }
      add(g, round(0.13, 0.15, 0.13, 0.04, 2), paint(dark(look.bow || '#e5483b', 0.8), 'fabric'));
    }
  }
  // A moustache covers the mouth, so its ends say what the mouth does: up with a smile, down when somebody is sad.
  curl(smile) {
    const way = smile > 0 ? 0.62 * smooth((smile - 0.35) / 0.55) : -0.22 * smooth((-smile - 0.3) / 0.4);
    for (const [g, s] of this.whiskers) g.rotation.z = s * way;
  }
  // Something in a hand. level: it stays upright and faces the way the person faces, however the arm turns (a sign, a cup, a sandwich).
  hold(thing, { hand = 'R', at = [0, 0, 0], tip = [0, 0, 0], level = true } = {}) {
    this.J[`hand${hand}`].add(thing);
    this.held.push({ thing, at: new THREE.Vector3(...at), tip: new THREE.Quaternion().setFromEuler(new THREE.Euler(...tip)), level });
    if (!level) {
      thing.position.set(at[0], at[1] - 0.17, at[2]);
      thing.rotation.set(...tip);
    }
    return thing;
  }

  // ---------- Showing a pose ----------
  show(p, { t = 0, before = null } = {}) {
    const { J, S, body, root } = this;
    const R = (j, x, y, z) => J[j].rotation.set(x, y, z);
    body.position.set(p.x, p.y, p.z);
    body.rotation.set(p.lean, p.turn, p.roll, 'YXZ');
    const k = 0.98 * (this.look.size ?? 1);
    const thin = 1 / Math.sqrt(Math.max(0.2, p.sq));
    body.scale.set(k * thin, k * p.sq, k * thin);
    J.hips.position.set(p.hx, S.hip + p.hy, p.hz);
    R('hips', p.hp, p.ht, p.hr);
    R('chest', p.bend, p.twist, p.sway);
    R('head', p.nod, p.look, p.tip);
    J.head.position.y = NECK - 0.42 + p.neck;
    J.head.scale.setScalar(p.big);
    for (const [q, s] of [
      ['R', -1],
      ['L', 1],
    ]) {
      R(`arm${q}`, -p[`a${q}`], s * -p[`t${q}`], s * p[`o${q}`]);
      J[`arm${q}`].position.y = SHOULDER - 0.42 + p[`u${q}`];
      J[`fore${q}`].position.y = -UPPER * p[`z${q}`];
      J[`hand${q}`].position.y = -FORE * p[`z${q}`];
      R(`fore${q}`, -p[`e${q}`], 0, 0);
      R(`hand${q}`, -p[`w${q}`], 0, s * p[`v${q}`]);
      this.leg(q, s, p);
    }
    // Loose parts lag behind the way the body moves.
    if (before) {
      const [vx, vy, vz] = [
        p.x - before.x + (p.hx - before.hx),
        p.y - before.y + (p.hy - before.hy),
        p.z - before.z + (p.bend + p.lean - before.bend - before.lean) * 0.8,
      ];
      for (const [g, amount] of this.swing)
        g.rotation.set(
          clamp(vz * 2.2 - p.bend - p.lean + vy * 0.8, -1.4, 1.4) * amount * 0.6,
          0,
          clamp(-vx * 2 - p.sway - p.roll, -1.2, 1.2) * amount * 0.7,
        );
    }
    for (const g of this.spin) g.rotation.y = t * (p.spin ?? 1.5);
    root.updateMatrixWorld(true);
    for (const h of this.held) {
      if (!h.level || !h.thing.visible) continue;
      h.thing.parent.getWorldQuaternion(q1).invert();
      root.getWorldQuaternion(q2).multiply(q3.setFromAxisAngle(Y, p.turn + (p.ht + p.twist) * 0.5));
      q1.multiply(q2);
      h.thing.position.copy(h.at).applyQuaternion(q1);
      h.thing.position.y -= 0.17;
      h.thing.quaternion.copy(q1).multiply(h.tip);
      h.thing.updateMatrixWorld(true);
    }
  }
  // Feet stay where the pose puts them, whatever the hips do. loose = 1 lets the legs dangle instead.
  leg(q, s, p) {
    const { J, S } = this;
    const free = p.loose;
    const pitch = p[`f${q}p`];
    let [line, alpha, side, knee] = [0, 0, 0, 0];
    if (free < 1) {
      // A foot rolls over its heel or its toes, so the point that touches the ground never slides.
      const [sin, cos] = [Math.sin(pitch), Math.cos(pitch)];
      const edge = pitch >= 0 ? 0.48 : -0.34;
      const [low, back] = [-SOLE * cos - edge * sin, edge - (-SOLE * sin + edge * cos)];
      const goal = v1
        .set(s * S.leg + p[`f${q}x`], p[`f${q}y`] - low, p[`f${q}z`] + back)
        .sub(J.hips.position)
        .applyQuaternion(q1.copy(J.hips.quaternion).invert());
      goal.x -= s * S.leg;
      const [A, B] = [S.thigh, S.shin];
      const D = clamp(goal.length(), Math.abs(A - B) + 0.03, (A + B) * 0.9995);
      line = -Math.asin(clamp(goal.z / Math.max(1e-4, goal.length()), -1, 1));
      side = Math.atan2(goal.x, -goal.y);
      if (goal.y > 0) {
        line = -Math.PI - line;
        side = Math.atan2(-goal.x, goal.y);
      }
      alpha = Math.acos(clamp((A * A + D * D - B * B) / (2 * A * D), -1, 1));
      knee = Math.PI - Math.acos(clamp((A * A + B * B - D * D) / (2 * A * B), -1, 1));
    }
    line = mix(line, -p[`s${q}`], free);
    alpha = mix(alpha, 0, free);
    knee = mix(knee, p[`b${q}`], free);
    side = mix(side, s * p[`q${q}`], free);
    const leg = J[`leg${q}`].quaternion
      .setFromAxisAngle(Z, side)
      .multiply(q1.setFromAxisAngle(X, line))
      .multiply(q1.setFromAxisAngle(Y, s * p[`k${q}`]))
      .multiply(q1.setFromAxisAngle(X, -alpha));
    const shin = J[`shin${q}`].quaternion.setFromAxisAngle(X, knee);
    const foot = J[`foot${q}`].quaternion;
    q2.setFromEuler(e1.set(pitch, s * p[`f${q}t`], 0, 'YXZ'));
    if (free >= 1) {
      foot.setFromAxisAngle(X, pitch);
      return;
    }
    foot.copy(J.hips.quaternion).multiply(leg).multiply(shin).invert().multiply(q2);
    if (free > 0) foot.slerp(q2.setFromAxisAngle(X, pitch), free);
  }
  close() {
    this.root.removeFromParent();
    this.meshes.forEach((m) => m.geometry.dispose());
    this.face.map.dispose();
    this.face.material.dispose();
  }
}
const [X, Y, Z] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const v1 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();
const e1 = new THREE.Euler();

// ---------- A pose is a list of numbers, so poses can melt into each other ----------
export const STAND = Object.freeze({
  x: 0,
  y: 0,
  z: 0,
  turn: 0,
  lean: 0,
  roll: 0,
  sq: 1,
  big: 1, // the whole body
  hx: 0,
  hy: 0,
  hz: 0,
  ht: 0,
  hr: 0,
  hp: 0,
  bend: 0,
  twist: 0,
  sway: 0,
  nod: 0,
  look: 0,
  tip: 0,
  neck: 0, // hips, chest, head
  aR: 0.03,
  oR: 0.05,
  tR: 0,
  eR: 0.16,
  wR: 0,
  vR: 0,
  uR: 0,
  zR: 1,
  aL: 0.03,
  oL: 0.05,
  tL: 0,
  eL: 0.16,
  wL: 0,
  vL: 0,
  uL: 0,
  zL: 1, // arms: raise, out, twist, elbow, wrist, shrug, stretch
  fRx: 0,
  fRy: 0,
  fRz: 0,
  fRp: 0,
  fRt: 0.08,
  kR: 0,
  fLx: 0,
  fLy: 0,
  fLz: 0,
  fLp: 0,
  fLt: 0.08,
  kL: 0, // feet: place, height, pitch, turn; knees out
  loose: 0,
  sR: 0,
  bR: 0,
  qR: 0,
  sL: 0,
  bL: 0,
  qL: 0,
  spin: 1.5, // dangling legs: swing, bend, out
});
export const pose = (...changes) => Object.assign({ ...STAND }, ...changes);
export function blend(a, b, p) {
  if (p <= 0) return a;
  if (p === 1) return b;
  const out = {};
  for (const k in STAND) out[k] = mix(a[k], b[k], p);
  // A foot that has to go somewhere else takes a step instead of sliding, one foot after the other.
  for (const [q, from] of [
    ['R', 0],
    ['L', 0.34],
  ]) {
    const [x, z] = [b[`f${q}x`] - a[`f${q}x`], b[`f${q}z`] - a[`f${q}z`]];
    const far = Math.hypot(x, z);
    if (far < 0.06 || a.loose > 0.5 || b.loose > 0.5) continue;
    const k = smooth((p - from) / 0.66);
    out[`f${q}x`] = a[`f${q}x`] + x * k;
    out[`f${q}z`] = a[`f${q}z`] + z * k;
    out[`f${q}y`] = mix(a[`f${q}y`], b[`f${q}y`], k) + Math.sin(k * Math.PI) * Math.min(0.2, far * 0.3);
  }
  return out;
}
// Arm angles that put a hand on a spot. Spots are measured from the middle of the hips; pole: where the elbow points.
export function armTo(side, [x, y, z], { arm = 0.922, pole = [0.7, -0.5, -0.6] } = {}) {
  const s = side === 'R' ? -1 : 1;
  const d = new THREE.Vector3(x - s * arm, y - SHOULDER, z);
  const [A, B] = [UPPER, FORE + 0.17];
  const far = clamp(d.length() / ((A + B) * 0.985), 1, 1.38);
  const D = clamp(d.length() / far, 0.12, (A + B) * 0.998);
  const bend = Math.PI - Math.acos(clamp((A * A + B * B - D * D) / (2 * A * B), -1, 1));
  const h = new THREE.Vector3(0, -(A + B * Math.cos(bend)), B * Math.sin(bend)).normalize();
  const local = new THREE.Vector3(0, -A, 0);
  local.addScaledVector(h, -local.dot(h));
  if (local.lengthSq() < 1e-6) local.set(0, 0, -1);
  local.normalize();
  const to = d.clone().normalize();
  const out = new THREE.Vector3(pole[0] * s, pole[1], pole[2]);
  out.addScaledVector(to, -out.dot(to)).normalize();
  const m1 = new THREE.Matrix4().makeBasis(h, local, new THREE.Vector3().crossVectors(h, local));
  const m2 = new THREE.Matrix4().makeBasis(to, out, new THREE.Vector3().crossVectors(to, out));
  const e = new THREE.Euler().setFromRotationMatrix(m2.multiply(m1.transpose()), 'ZXY');
  return { [`a${side}`]: -e.x, [`o${side}`]: s * e.z, [`t${side}`]: s * -e.y, [`e${side}`]: bend, [`z${side}`]: far };
}

// The same, for a spot measured from the ground (a knee, a table, a steering wheel), however the body bends.
const [m3, m5, v2] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Vector3()];
export function reach(p, side, [x, y, z], { hip = 1.16, arm = 0.922, ...o } = {}) {
  m3.compose(v2.set(p.hx, hip + p.hy, p.hz), q1.setFromEuler(e1.set(p.hp, p.ht, p.hr, 'YXZ')), new THREE.Vector3(1, 1, 1));
  m5.compose(v2.set(0, 0.42, 0), q1.setFromEuler(e1.set(p.bend, p.twist, p.sway, 'YXZ')), new THREE.Vector3(1, 1, 1));
  m3.multiply(m5).invert();
  const at = v2.set(x, y, z).applyMatrix4(m3);
  return { ...p, ...armTo(side, [at.x, at.y + 0.42, at.z], { arm, ...o }) };
}
