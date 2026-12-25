// The building blocks of the film look: small maths helpers, soft-edged boxes, drawn surfaces
// (brick, wood, grass...) and a batch that melts thousands of boxes into a few fast meshes.
import * as THREE from 'three';
import { dice, hash, pick } from './chance.js';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, p) => a + (b - a) * p;
export const smooth = (t) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
export const easeOut = (t) => 1 - (1 - clamp(t)) ** 3;
export const easeIn = (t) => clamp(t) ** 3;
export const inOut = (t) => {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};
// Goes past its goal and settles, like a real body or a real camera.
export const spring = (t, bounce = 14, calm = 7) => (t <= 0 ? 0 : 1 - Math.exp(-calm * t) * Math.cos(bounce * t));
export { hash, dice, pick };
// Smooth wandering between -1 and 1, the same every time.
export const drift = (t, seed = 0) => {
  const i = Math.floor(t);
  const f = t - i;
  return mix(hash(i + seed * 57.3) * 2 - 1, hash(i + 1 + seed * 57.3) * 2 - 1, f * f * (3 - 2 * f));
};

// ---------- Drawn surfaces: nearly white pictures, coloured by the block they are on ----------
const TILE = {
  brick: 4,
  siding: 4,
  shingle: 4,
  grass: 9,
  asphalt: 8,
  concrete: 6,
  wood: 4,
  boards: 6,
  tile: 4,
  leaf: 3,
  fabric: 1.6,
  plaster: 6,
  plain: 6,
  metal: 6,
  gloss: 8,
  carpet: 3,
  skin: 3,
  hair: 1.1,
  knit: 0.74,
  denim: 1.4,
  leather: 2.4,
  glass: 4.6,
};
const FEEL = {
  brick: 0.9,
  siding: 0.72,
  shingle: 0.88,
  grass: 1,
  asphalt: 0.95,
  concrete: 0.9,
  wood: 0.75,
  boards: 0.5,
  tile: 0.35,
  leaf: 0.95,
  fabric: 0.86,
  plaster: 0.92,
  plain: 0.55,
  metal: 0.38,
  gloss: 0.22,
  carpet: 1,
  skin: 0.62,
  hair: 0.58,
  knit: 0.92,
  denim: 0.88,
  leather: 0.42,
};

function picture(size, paint) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d'), size);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}
const grey = (v, a = 1) => `rgba(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)},${a})`;
function speckle(g, s, r, count, low, high, size = 2, alpha = 0.35) {
  for (let i = 0; i < count; i += 1) {
    g.fillStyle = grey(mix(low, high, r()), alpha * (0.4 + 0.6 * r()));
    const d = size * (0.5 + r());
    g.fillRect(r() * s, r() * s, d, d);
  }
}
// Large soft stains, so big surfaces never look like one flat colour.
function stains(g, s, r, count, low, high, alpha = 0.1) {
  for (let i = 0; i < count; i += 1) {
    const [x, y, d] = [r() * s, r() * s, s * (0.08 + 0.22 * r())];
    for (const ox of [-s, 0, s])
      for (const oy of [-s, 0, s]) {
        if (x + ox + d < 0 || x + ox - d > s || y + oy + d < 0 || y + oy - d > s) continue;
        const f = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, d);
        const v = mix(low, high, hash(i + 3));
        f.addColorStop(0, grey(v, alpha));
        f.addColorStop(1, grey(v, 0));
        g.fillStyle = f;
        g.fillRect(x + ox - d, y + oy - d, d * 2, d * 2);
      }
  }
}
const DRAW = {
  brick(g, s) {
    const r = dice(3);
    g.fillStyle = grey(0.74);
    g.fillRect(0, 0, s, s);
    const [rows, cols] = [12, 6];
    const [h, w] = [s / rows, s / cols];
    for (let y = 0; y < rows; y += 1)
      for (let x = -1; x < cols; x += 1) {
        const px = x * w + (y % 2 ? w / 2 : 0);
        const v = 0.84 + 0.16 * r();
        for (const o of [0, s]) {
          g.fillStyle = grey(v);
          g.fillRect(px + o + 2, y * h + 2, w - 4, h - 4);
          g.fillStyle = grey(1, 0.25);
          g.fillRect(px + o + 2, y * h + 2, w - 4, 3);
          g.fillStyle = grey(0.3, 0.22);
          g.fillRect(px + o + 2, y * h + h - 5, w - 4, 3);
        }
      }
    speckle(g, s, r, 5000, 0.5, 1, 2, 0.16);
    stains(g, s, r, 9, 0.4, 1, 0.12);
  },
  siding(g, s) {
    const r = dice(5);
    const rows = 8;
    const h = s / rows;
    for (let y = 0; y < rows; y += 1) {
      const v = 0.93 + 0.06 * r();
      const f = g.createLinearGradient(0, y * h, 0, (y + 1) * h);
      f.addColorStop(0, grey(v * 0.62));
      f.addColorStop(0.1, grey(v * 0.93));
      f.addColorStop(0.2, grey(v));
      f.addColorStop(0.92, grey(v));
      f.addColorStop(1, grey(Math.min(1, v * 1.04)));
      g.fillStyle = f;
      g.fillRect(0, y * h, s, h + 1);
      const x = r() * s;
      g.fillStyle = grey(0.5, 0.35);
      g.fillRect(x, y * h, 2, h);
    }
    speckle(g, s, r, 1500, 0.6, 1, 2, 0.1);
    stains(g, s, r, 8, 0.5, 1, 0.09);
  },
  shingle(g, s) {
    const r = dice(7);
    const rows = 8;
    const cols = 8;
    const [h, w] = [s / rows, s / cols];
    g.fillStyle = grey(0.55);
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < rows; y += 1)
      for (let x = -1; x < cols; x += 1) {
        const px = x * w + (y % 2 ? w / 2 : 0);
        const v = 0.74 + 0.26 * r();
        for (const o of [0, s]) {
          const f = g.createLinearGradient(0, y * h, 0, (y + 1) * h);
          f.addColorStop(0, grey(v * 0.6));
          f.addColorStop(0.35, grey(v * 0.95));
          f.addColorStop(1, grey(v));
          g.fillStyle = f;
          g.fillRect(px + o + 1.5, y * h, w - 3, h - 3);
        }
      }
    speckle(g, s, r, 4000, 0.3, 1, 2, 0.18);
  },
  grass(g, s) {
    const r = dice(11);
    g.fillStyle = grey(0.82);
    g.fillRect(0, 0, s, s);
    stains(g, s, r, 26, 0.45, 1, 0.22);
    for (let i = 0; i < 15000; i += 1) {
      const v = 0.52 + 0.48 * r();
      g.strokeStyle = r() < 0.12 ? `rgba(255,248,170,${0.2 + 0.2 * r()})` : grey(v, 0.32);
      g.lineWidth = 1.2;
      const [x, y] = [r() * s, r() * s];
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 7, y - 3 - 8 * r());
      g.stroke();
    }
  },
  asphalt(g, s) {
    const r = dice(13);
    g.fillStyle = grey(0.86);
    g.fillRect(0, 0, s, s);
    stains(g, s, r, 16, 0.45, 1, 0.16);
    speckle(g, s, r, 22000, 0.45, 1, 2.2, 0.35);
    g.strokeStyle = grey(0.35, 0.35);
    g.lineWidth = 1.6;
    for (let k = 0; k < 3; k += 1) {
      let [x, y] = [r() * s, r() * s];
      g.beginPath();
      g.moveTo(x, y);
      for (let i = 0; i < 9; i += 1) {
        x += (r() - 0.5) * 60;
        y += r() * 34;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  },
  concrete(g, s) {
    const r = dice(17);
    g.fillStyle = grey(0.93);
    g.fillRect(0, 0, s, s);
    stains(g, s, r, 18, 0.5, 1, 0.13);
    speckle(g, s, r, 9000, 0.55, 1, 2, 0.2);
    g.fillStyle = grey(0.45, 0.55);
    g.fillRect(0, 0, s, 3);
    g.fillRect(0, 0, 3, s);
    g.fillStyle = grey(1, 0.4);
    g.fillRect(0, 3, s, 2);
    g.fillRect(3, 0, 2, s);
  },
  wood(g, s) {
    const r = dice(19);
    const n = 6;
    const w = s / n;
    for (let i = 0; i < n; i += 1) {
      const v = 0.8 + 0.2 * r();
      g.fillStyle = grey(v);
      g.fillRect(i * w, 0, w, s);
      for (let k = 0; k < 26; k += 1) {
        const x = i * w + r() * w;
        g.strokeStyle = grey(0.45 + 0.4 * r(), 0.2);
        g.lineWidth = 1 + 2 * r();
        g.beginPath();
        g.moveTo(x, 0);
        const b = (r() - 0.5) * 10;
        g.bezierCurveTo(x + b, s / 3, x - b, (2 * s) / 3, x, s);
        g.stroke();
      }
      if (r() < 0.6) {
        const [x, y] = [i * w + w * (0.3 + 0.4 * r()), r() * s];
        g.fillStyle = grey(0.4, 0.4);
        g.beginPath();
        g.ellipse(x, y, 5, 9, 0, 0, 7);
        g.fill();
      }
      g.fillStyle = grey(0.28, 0.75);
      g.fillRect(i * w, 0, 3, s);
      g.fillStyle = grey(1, 0.25);
      g.fillRect(i * w + 3, 0, 2, s);
    }
  },
  boards(g, s) {
    const r = dice(23);
    const n = 8;
    const h = s / n;
    for (let i = 0; i < n; i += 1) {
      const cut = r() * s;
      for (const [x0, x1] of [
        [0, cut],
        [cut, s],
      ]) {
        const v = 0.8 + 0.2 * r();
        g.fillStyle = grey(v);
        g.fillRect(x0, i * h, x1 - x0, h);
        for (let k = 0; k < 9; k += 1) {
          const y = i * h + r() * h;
          g.strokeStyle = grey(0.5, 0.14);
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(x0, y);
          g.bezierCurveTo(mix(x0, x1, 0.3), y + 3, mix(x0, x1, 0.6), y - 3, x1, y);
          g.stroke();
        }
      }
      g.fillStyle = grey(0.3, 0.6);
      g.fillRect(0, i * h, s, 2);
      g.fillRect(cut, i * h, 2, h);
    }
  },
  tile(g, s) {
    const r = dice(29);
    const n = 4;
    const w = s / n;
    g.fillStyle = grey(0.62);
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < n; y += 1)
      for (let x = 0; x < n; x += 1) {
        g.fillStyle = grey((x + y) % 2 ? 0.9 + 0.05 * r() : 0.97 + 0.03 * r());
        g.fillRect(x * w + 2, y * w + 2, w - 4, w - 4);
      }
    stains(g, s, r, 6, 0.6, 1, 0.08);
  },
  leaf(g, s) {
    const r = dice(31);
    g.fillStyle = grey(0.62);
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i += 1) {
      const v = 0.5 + 0.5 * r();
      g.fillStyle = grey(v, 0.6);
      g.save();
      g.translate(r() * s, r() * s);
      g.rotate(r() * 7);
      g.beginPath();
      g.ellipse(0, 0, 4 + 7 * r(), 3 + 3 * r(), 0, 0, 7);
      g.fill();
      g.restore();
    }
  },
  fabric(g, s) {
    const r = dice(37);
    g.fillStyle = grey(0.95);
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < s; i += 4) {
      g.fillStyle = grey(0.72, 0.2);
      g.fillRect(i, 0, 1.5, s);
      g.fillStyle = grey(0.72, 0.16);
      g.fillRect(0, i, s, 1.5);
    }
    speckle(g, s, r, 3500, 0.7, 1, 2, 0.18);
    stains(g, s, r, 7, 0.6, 1, 0.07);
  },
  carpet(g, s) {
    const r = dice(41);
    g.fillStyle = grey(0.86);
    g.fillRect(0, 0, s, s);
    speckle(g, s, r, 26000, 0.6, 1, 2.4, 0.5);
  },
  plaster(g, s) {
    const r = dice(43);
    g.fillStyle = grey(0.96);
    g.fillRect(0, 0, s, s);
    stains(g, s, r, 14, 0.6, 1, 0.1);
    speckle(g, s, r, 5000, 0.7, 1, 2, 0.14);
  },
  plain(g, s) {
    const r = dice(47);
    g.fillStyle = grey(0.98);
    g.fillRect(0, 0, s, s);
    stains(g, s, r, 8, 0.75, 1, 0.07);
    speckle(g, s, r, 900, 0.8, 1, 2, 0.08);
  },
  metal(g, s) {
    const r = dice(53);
    g.fillStyle = grey(0.94);
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 500; i += 1) {
      g.fillStyle = grey(0.6 + 0.4 * r(), 0.08);
      g.fillRect(0, r() * s, s, 1);
    }
    stains(g, s, r, 8, 0.5, 1, 0.08);
  },
  gloss(g, s) {
    g.fillStyle = grey(1);
    g.fillRect(0, 0, s, s);
  },
  skin(g, s) {
    const r = dice(59);
    g.fillStyle = grey(1);
    g.fillRect(0, 0, s, s);
    stains(g, s, r, 12, 0.82, 1, 0.05);
    speckle(g, s, r, 1600, 0.8, 1, 2, 0.05);
  },
  // Strands that run along the hair.
  hair(g, s) {
    const r = dice(61);
    g.fillStyle = grey(0.86);
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i += 1) {
      const x = r() * s;
      g.strokeStyle = grey(r() < 0.5 ? 0.52 + 0.2 * r() : 1, 0.16 + 0.26 * r());
      g.lineWidth = 2 + 6 * r();
      for (const o of [-s, 0, s]) {
        g.beginPath();
        g.moveTo(x + o, -9);
        g.bezierCurveTo(x + o + 12, s * 0.3, x + o - 12, s * 0.7, x + o, s + 9);
        g.stroke();
      }
    }
  },
  knit(g, s) {
    const r = dice(67);
    g.fillStyle = grey(0.89);
    g.fillRect(0, 0, s, s);
    const n = 16;
    const w = s / n;
    for (let x = 0; x < n; x += 1) {
      for (let y = 0; y < n * 1.5; y += 1) {
        const h = s / (n * 1.5);
        g.strokeStyle = grey(0.95 + 0.05 * r(), 0.9);
        g.lineWidth = w * 0.34;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(x * w + w * 0.2, y * h);
        g.lineTo(x * w + w * 0.5, y * h + h * 0.72);
        g.lineTo(x * w + w * 0.8, y * h);
        g.stroke();
      }
    }
  },
  denim(g, s) {
    const r = dice(71);
    g.fillStyle = grey(0.88);
    g.fillRect(0, 0, s, s);
    for (let i = -s; i < s; i += 5) {
      g.strokeStyle = grey(r() < 0.5 ? 0.62 : 1, 0.26);
      g.lineWidth = 1.7;
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + s, s);
      g.stroke();
    }
    speckle(g, s, r, 6000, 0.6, 1, 2, 0.22);
    stains(g, s, r, 10, 0.55, 1, 0.12);
  },
  // Slanted bands of sky, so windows look like windows from every side.
  glass(g, s) {
    g.fillStyle = grey(0.62);
    g.fillRect(0, 0, s, s);
    for (const [x, w, v] of [
      [-0.1, 0.22, 0.95],
      [0.18, 0.06, 0.9],
      [0.5, 0.3, 1],
      [0.9, 0.22, 0.95],
      [1.18, 0.06, 0.9],
    ]) {
      const f = g.createLinearGradient(x * s, 0, (x + w) * s, w * s * 0.4);
      f.addColorStop(0, grey(v, 0));
      f.addColorStop(0.12, grey(v, 0.75));
      f.addColorStop(0.88, grey(v, 0.55));
      f.addColorStop(1, grey(v, 0));
      g.save();
      g.transform(1, 0, -0.5, 1, s * 0.25, 0);
      g.fillStyle = f;
      g.fillRect(x * s, -s * 0.1, w * s, s * 1.2);
      g.restore();
    }
  },
  leather(g, s) {
    const r = dice(73);
    g.fillStyle = grey(0.94);
    g.fillRect(0, 0, s, s);
    speckle(g, s, r, 9000, 0.7, 1, 2.6, 0.16);
    stains(g, s, r, 10, 0.6, 1, 0.1);
  },
};

const surfaces = new Map();
// surface('brick') is one material for every brick wall in town; each wall brings its own colour.
export function surface(name) {
  if (surfaces.has(name)) return surfaces.get(name);
  let m;
  if (name === 'glow') {
    m = new THREE.MeshBasicMaterial({ vertexColors: true });
    m.color.setScalar(3.2);
  } else if (name === 'glass')
    m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.12,
      metalness: 0.1,
      envMapIntensity: 1.5,
      map: picture(256, DRAW.glass),
    });
  else
    m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: FEEL[name],
      metalness: name === 'metal' ? 0.45 : 0,
      map: picture(name === 'grass' || name === 'asphalt' ? 1024 : 512, DRAW[name]),
    });
  m.name = name;
  surfaces.set(name, m);
  return m;
}
export const tileOf = (name) => TILE[name] || 6;
// A picture that can be sewn onto clothes like any other cloth: printed('41', texture) gives its surface a name.
export function printed(key, map, more = {}) {
  const name = `print:${key.replace(/\s+/g, ' ')}`; // the name ends up in the drawing program, where a new line would break it
  if (!surfaces.has(name)) {
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map,
      transparent: true,
      roughness: 0.7,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      ...more,
    });
    m.name = name;
    surfaces.set(name, m);
  }
  return name;
}

// ---------- A box with soft edges: 24 corners, 44 triangles, and light rolls over its edges ----------
const AXES = [
  [0, 1, 2, 1],
  [0, 1, 2, -1],
  [1, 2, 0, 1],
  [1, 2, 0, -1],
  [2, 0, 1, 1],
  [2, 0, 1, -1],
]; // normal axis, u axis, v axis, side
function boxParts(w, h, d, b) {
  const half = [w / 2, h / 2, d / 2];
  const pos = [];
  const nor = [];
  const corner = new Map();
  AXES.forEach(([n, u, v, side], f) => {
    for (const [su, sv] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const p = [0, 0, 0];
      p[n] = side * half[n];
      p[u] = su * (half[u] - b);
      p[v] = sv * (half[v] - b);
      const s = [0, 0, 0];
      s[n] = side;
      s[u] = su;
      s[v] = sv;
      corner.set(`${n}${side}|${s}`, pos.length / 3);
      pos.push(...p);
      const m = [0, 0, 0];
      m[n] = side;
      nor.push(...m);
    }
  });
  const index = [];
  const at = (n, s) => corner.get(`${n}${s[n]}|${s}`);
  const face = (a, bb, c) => {
    // turn each triangle outwards
    const [A, B, C] = [a, bb, c].map((i) => pos.slice(i * 3, i * 3 + 3));
    const e = B.map((x, i) => x - A[i]);
    const g = C.map((x, i) => x - A[i]);
    const o = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]];
    const mid = A.map((x, i) => x + B[i] + C[i]);
    if (o[0] * mid[0] + o[1] * mid[1] + o[2] * mid[2] >= 0) index.push(a, bb, c);
    else index.push(a, c, bb);
  };
  for (let f = 0; f < 6; f += 1) {
    const o = f * 4;
    face(o, o + 1, o + 2);
    face(o, o + 2, o + 3);
  }
  if (b > 0) {
    for (let a = 0; a < 3; a += 1) {
      // edges run along axis a, between faces n and m
      const [n, m] = [(a + 1) % 3, (a + 2) % 3];
      for (const sn of [-1, 1])
        for (const sm of [-1, 1]) {
          const s1 = [0, 0, 0];
          const s2 = [0, 0, 0];
          s1[a] = -1;
          s2[a] = 1;
          s1[n] = s2[n] = sn;
          s1[m] = s2[m] = sm;
          const [p, q, r2, t] = [at(n, s1), at(n, s2), at(m, s2), at(m, s1)];
          face(p, q, r2);
          face(p, r2, t);
        }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) face(at(0, [x, y, z]), at(1, [x, y, z]), at(2, [x, y, z]));
  }
  return { pos, nor, index };
}
const partsCache = new Map();
function partsOf(w, h, d, b) {
  const key = `${w.toFixed(4)},${h.toFixed(4)},${d.toFixed(4)},${b.toFixed(4)}`;
  if (!partsCache.has(key)) partsCache.set(key, boxParts(w, h, d, b));
  return partsCache.get(key);
}

// ---------- Batches ----------
const colour = new THREE.Color();
const m4 = new THREE.Matrix4();
const q4 = new THREE.Quaternion();
const e4 = new THREE.Euler();
const v4 = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);
export const place = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(s, s, s),
  );

export class Batch {
  constructor({ chunk = 0 } = {}) {
    this.piles = new Map();
    this.chunk = chunk;
    this.stack = [new THREE.Matrix4()];
  }
  // Everything added inside work() is moved and turned together, like a house with its windows.
  at(matrix, work) {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(matrix));
    work();
    this.stack.pop();
    return this;
  }
  pile(name, x, z) {
    const key = this.chunk ? `${name}|${Math.floor(x / this.chunk)}|${Math.floor(z / this.chunk)}` : name;
    if (!this.piles.has(key)) this.piles.set(key, { name, pos: [], nor: [], uv: [], col: [], index: [] });
    return this.piles.get(key);
  }
  raw(name, parts, local, tint, uvAt) {
    const world = this.stack[this.stack.length - 1];
    const full = m4.multiplyMatrices(world, local);
    const e = full.elements;
    const p = this.pile(name, e[12], e[14]);
    const start = p.pos.length / 3;
    colour.set(tint);
    this.last = [p, start];
    const scale = 1 / tileOf(name);
    for (let i = 0; i < parts.pos.length; i += 3) {
      const [x, y, z] = [parts.pos[i], parts.pos[i + 1], parts.pos[i + 2]];
      const [a, b, c] = [parts.nor[i], parts.nor[i + 1], parts.nor[i + 2]];
      p.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      const n = [e[0] * a + e[4] * b + e[8] * c, e[1] * a + e[5] * b + e[9] * c, e[2] * a + e[6] * b + e[10] * c];
      const l = Math.hypot(...n) || 1;
      p.nor.push(n[0] / l, n[1] / l, n[2] / l);
      if (parts.uv) p.uv.push(parts.uv[(i / 3) * 2], parts.uv[(i / 3) * 2 + 1]);
      else {
        const [ax, ay, az] = [Math.abs(a), Math.abs(b), Math.abs(c)];
        const [o1, o2] = uvAt || [0, 0];
        if (ay >= ax && ay >= az) p.uv.push((x + o1) * scale, (z + o2) * scale);
        else if (ax >= az) p.uv.push((z + o1) * scale, (y + o2) * scale);
        else p.uv.push((x + o1) * scale, (y + o2) * scale);
      }
      if (parts.col) p.col.push(parts.col[i] * colour.r, parts.col[i + 1] * colour.g, parts.col[i + 2] * colour.b);
      else p.col.push(colour.r, colour.g, colour.b);
    }
    for (const i of parts.index) p.index.push(start + i);
    return this;
  }
  // box('brick', '#b5533c', [w, h, d], [x, y, z], { turn, tilt, roll, bevel })
  box(name, tint, [w, h, d], [x, y, z], { turn = 0, tilt = 0, roll = 0, bevel, uv } = {}) {
    const b = bevel ?? Math.min(0.06, Math.min(w, h, d) * 0.16);
    q4.setFromEuler(e4.set(tilt, turn, roll, 'YXZ'));
    return this.raw(name, partsOf(w, h, d, b), new THREE.Matrix4().compose(v4.set(x, y, z), q4, one), tint, uv);
  }
  geo(name, tint, geometry, [x, y, z], { turn = 0, tilt = 0, roll = 0, size = 1 } = {}) {
    const g = geometry.index ? geometry : null;
    const parts = {
      pos: geometry.attributes.position.array,
      nor: geometry.attributes.normal.array,
      index: g ? g.index.array : [...Array(geometry.attributes.position.count).keys()],
    };
    if (geometry.attributes.uv && geometry.userData.keepUv) parts.uv = geometry.attributes.uv.array;
    q4.setFromEuler(e4.set(tilt, turn, roll, 'YXZ'));
    const s = Array.isArray(size) ? new THREE.Vector3(...size) : new THREE.Vector3(size, size, size);
    return this.raw(name, parts, new THREE.Matrix4().compose(v4.set(x, y, z), q4, s), tint);
  }
  build(parent, { cast = true, receive = true, make = surface } = {}) {
    const meshes = [];
    for (const p of this.piles.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
      g.setIndex(p.index);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, make(p.name));
      mesh.castShadow = cast && p.name !== 'glow';
      mesh.receiveShadow = receive;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
      meshes.push(mesh);
    }
    this.piles.clear();
    return meshes;
  }
}

// ---------- More shapes ----------
const shapes = new Map();
const keep = (key, make) => {
  if (!shapes.has(key)) shapes.set(key, make());
  return shapes.get(key);
};
export const tube = (r1, r2, h, sides = 20) => keep(`tube${r1},${r2},${h},${sides}`, () => new THREE.CylinderGeometry(r1, r2, h, sides));
export const ball = (r, detail = 20) => keep(`ball${r},${detail}`, () => new THREE.SphereGeometry(r, detail, Math.round(detail * 0.7)));
export const ring = (r, thick, sides = 28) => keep(`ring${r},${thick},${sides}`, () => new THREE.TorusGeometry(r, thick, 10, sides));
// The triangle under a pitched roof, as a solid slab.
export const wedge = (w, h, d) =>
  keep(`wedge${w},${h},${d}`, () => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(0, h);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    g.translate(0, 0, -d / 2);
    return g;
  });

// ---------- Loose blocks, for things and people that move ----------
const paints = new Map();
export function paint(tint, name = 'plain', more = {}) {
  const key = [tint, name, JSON.stringify(more)].join();
  if (paints.has(key)) return paints.get(key);
  const m =
    name === 'glow'
      ? new THREE.MeshBasicMaterial({ color: tint })
      : new THREE.MeshStandardMaterial({
          color: tint,
          roughness: FEEL[name] ?? 0.5,
          metalness: name === 'metal' ? 0.45 : 0,
          ...(name !== 'glass' && DRAW[name] && name !== 'gloss' ? { map: surface(name).map } : {}),
        });
  if (name === 'glow') m.color.multiplyScalar(more.power ?? 2.6);
  if (more.seeThrough) Object.assign(m, { transparent: true, opacity: more.seeThrough, depthWrite: false });
  if (more.rough !== undefined) m.roughness = more.rough;
  if (more.twoSided) m.side = THREE.DoubleSide;
  paints.set(key, m);
  return m;
}
export function softBox(w, h, d, b, name = 'plain') {
  return keep(`soft${w},${h},${d},${b},${name}`, () => {
    const p = partsOf(w, h, d, b);
    const g = new THREE.BufferGeometry();
    const uv = [];
    const s = 1 / tileOf(name);
    for (let i = 0; i < p.pos.length; i += 3) {
      const [ax, ay, az] = [Math.abs(p.nor[i]), Math.abs(p.nor[i + 1]), Math.abs(p.nor[i + 2])];
      if (ay >= ax && ay >= az) uv.push(p.pos[i] * s, p.pos[i + 2] * s);
      else if (ax >= az) uv.push(p.pos[i + 2] * s, p.pos[i + 1] * s);
      else uv.push(p.pos[i] * s, p.pos[i + 1] * s);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(p.index);
    return g;
  });
}
export const group = (parent, x = 0, y = 0, z = 0) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};
export function add(parent, geometry, material, [x, y, z] = [0, 0, 0], { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}
// block(parent, [w, h, d], [x, y, z], '#colour' or material, { bevel, on: 'fabric' })
export function block(parent, [w, h, d], at, material, { bevel, on = 'plain', ...more } = {}) {
  return add(
    parent,
    softBox(w, h, d, bevel ?? Math.min(0.09, Math.min(w, h, d) * 0.18), on),
    typeof material === 'string' ? paint(material, on, more) : material,
    at,
  );
}

// ---------- Words on signs, shirts and scoreboards ----------
const FONT = '"Arial Black", "Arial Rounded MT Bold", "Baloo 2", "DejaVu Sans", sans-serif';
const signs = new Map();
export function wordPicture(
  text,
  { ink = '#ffffff', back = null, w = 512, h = 128, font = FONT, weight = 900, border = null, pad = 0.12, lines = null } = {},
) {
  const key = JSON.stringify([text, ink, back, w, h, weight, border, pad]);
  if (signs.has(key)) return signs.get(key);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (back) {
    g.fillStyle = back;
    g.fillRect(0, 0, w, h);
  }
  if (border) {
    g.strokeStyle = border;
    g.lineWidth = Math.min(w, h) * 0.06;
    g.strokeRect(g.lineWidth * 0.8, g.lineWidth * 0.8, w - g.lineWidth * 1.6, h - g.lineWidth * 1.6);
  }
  const rows = lines || text.split('\n');
  const room = (h * (1 - pad * 2)) / rows.length;
  let size = room * 0.95;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const set = () => {
    g.font = `${weight} ${size}px ${font}`;
  };
  set();
  const widest = Math.max(...rows.map((row) => g.measureText(row).width));
  if (widest > w * (1 - pad * 1.4)) {
    size *= (w * (1 - pad * 1.4)) / widest;
    set();
  }
  g.fillStyle = ink;
  rows.forEach((row, i) => g.fillText(row, w / 2, h * pad + room * (i + 0.5) + size * 0.04));
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  signs.set(key, map);
  return map;
}
export function sign(parent, text, [w, h], at, { turn = 0, lit = false, ...look } = {}) {
  const map = wordPicture(text, { w: 640, h: Math.max(32, Math.round((640 * h) / w)), ...look });
  const m = lit
    ? new THREE.MeshBasicMaterial({ map, transparent: !look.back })
    : new THREE.MeshStandardMaterial({ map, transparent: !look.back, roughness: 0.7 });
  if (lit) m.color.setScalar(typeof lit === 'number' ? lit : 1.6);
  if (!look.back) {
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
  }
  const mesh = add(
    parent,
    keep(`plane${w},${h}`, () => new THREE.PlaneGeometry(w, h)),
    m,
    at,
    { cast: false },
  );
  mesh.rotation.y = turn;
  return mesh;
}
export { THREE, keep };
