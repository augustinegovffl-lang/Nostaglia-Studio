// How much of the light from every side gets to every point of the car: through the window, the windscreen and the open door, straight or thrown back by
// what is inside. Six numbers for each point: for the light from the right, the left, above, below, behind and in front. They add up to 1 for a point in
// the open. Worked out three times: with the door shut, a little open and wide open.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os'; import { fileURLToPath } from 'node:url';

export const SIDES = 6; // +x -x +y -y +z -z
const shareOf = (x, y, z, out, o, much) => { out[o + (x > 0 ? 0 : 1)] += x * x * much; out[o + (y > 0 ? 2 : 3)] += y * y * much; out[o + (z > 0 ? 4 : 5)] += z * z * much; };

// ---------- Boxes in boxes, to find quickly what a ray hits ----------
export function treeOf(tri) {
  const n = tri.length / 9;
  const mid = new Float32Array(n * 3); const lo = new Float32Array(n * 3); const hi = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) for (let k = 0; k < 3; k += 1) { const [a, b, c] = [tri[i * 9 + k], tri[i * 9 + 3 + k], tri[i * 9 + 6 + k]]; lo[i * 3 + k] = Math.min(a, b, c); hi[i * 3 + k] = Math.max(a, b, c); mid[i * 3 + k] = (lo[i * 3 + k] + hi[i * 3 + k]) / 2; }
  const order = Uint32Array.from({ length: n }, (_, i) => i);
  const [box, info] = [[], []]; // six numbers, and [first or left child, how many or 0]
  const make = (from, to) => {
    const at = info.length / 2;
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    const m = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = from; i < to; i += 1) for (let k = 0; k < 3; k += 1) { const t = order[i] * 3 + k; b[k] = Math.min(b[k], lo[t]); b[k + 3] = Math.max(b[k + 3], hi[t]); m[k] = Math.min(m[k], mid[t]); m[k + 3] = Math.max(m[k + 3], mid[t]); }
    box.push(...b); info.push(from, to - from);
    if (to - from <= 4) return at;
    // Cut where the boxes on both sides are the smallest.
    let best = null;
    const N = 12;
    for (let k = 0; k < 3; k += 1) {
      const wide = m[k + 3] - m[k];
      if (wide < 1e-7) continue;
      const bins = Array.from({ length: N }, () => ({ n: 0, b: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] }));
      for (let i = from; i < to; i += 1) { const t = order[i]; const q = bins[Math.min(N - 1, Math.floor(((mid[t * 3 + k] - m[k]) / wide) * N))]; q.n += 1; for (let c = 0; c < 3; c += 1) { q.b[c] = Math.min(q.b[c], lo[t * 3 + c]); q.b[c + 3] = Math.max(q.b[c + 3], hi[t * 3 + c]); } }
      const area = (v) => { const [x, y, z] = [v[3] - v[0], v[4] - v[1], v[5] - v[2]]; return x < 0 ? 0 : x * y + y * z + z * x; };
      const join = (p, q) => p.map((v, i) => (i < 3 ? Math.min(v, q[i]) : Math.max(v, q[i])));
      for (let c = 1; c < N; c += 1) {
        const [l, r] = [bins.slice(0, c), bins.slice(c)].map((list) => list.reduce((s, q) => ({ n: s.n + q.n, b: join(s.b, q.b) })));
        if (!l.n || !r.n) continue;
        const cost = l.n * area(l.b) + r.n * area(r.b);
        if (!best || cost < best.cost) best = { cost, k, at: m[k] + (wide * c) / N };
      }
    }
    if (!best) return at;
    let i = from;
    for (let j = from; j < to; j += 1) if (mid[order[j] * 3 + best.k] < best.at) { const t = order[i]; order[i] = order[j]; order[j] = t; i += 1; }
    if (i === from || i === to) i = (from + to) >> 1;
    make(from, i);
    const right = make(i, to);
    info[at * 2] = right; info[at * 2 + 1] = 0;
    return at;
  };
  make(0, n);
  const sorted = new Float32Array(new SharedArrayBuffer(n * 36));
  const from = new Uint32Array(new SharedArrayBuffer(n * 4));
  for (let i = 0; i < n; i += 1) { from[i] = order[i]; sorted.set(tri.subarray(order[i] * 9, order[i] * 9 + 9), i * 9); }
  const share = (list, Kind) => { const a = new Kind(new SharedArrayBuffer(list.length * 4)); a.set(list); return a; };
  return { tri: sorted, from, box: share(box, Float32Array), info: share(info, Int32Array) };
}
// The nearest thing on a ray: gives its number and where on it, or nothing.
const stack = new Int32Array(128);
export function hitOf({ tri, from, box, info }, ox, oy, oz, dx, dy, dz, only = false) {
  const [ix, iy, iz] = [1 / (dx || 1e-12), 1 / (dy || 1e-12), 1 / (dz || 1e-12)];
  let near = Infinity; let found = -1; let [fu, fv] = [0, 0];
  let top = 0; stack[top++] = 0;
  while (top) {
    const at = stack[--top];
    const b = at * 6;
    let [t0, t1] = [0, near];
    let [p, q] = [(box[b] - ox) * ix, (box[b + 3] - ox) * ix]; if (p > q) { const s = p; p = q; q = s; } if (p > t0) t0 = p; if (q < t1) t1 = q;
    p = (box[b + 1] - oy) * iy; q = (box[b + 4] - oy) * iy; if (p > q) { const s = p; p = q; q = s; } if (p > t0) t0 = p; if (q < t1) t1 = q;
    p = (box[b + 2] - oz) * iz; q = (box[b + 5] - oz) * iz; if (p > q) { const s = p; p = q; q = s; } if (p > t0) t0 = p; if (q < t1) t1 = q;
    if (t0 > t1) continue;
    const many = info[at * 2 + 1];
    if (!many) { stack[top++] = info[at * 2]; stack[top++] = at + 1; continue; }
    const first = info[at * 2];
    for (let i = first; i < first + many; i += 1) {
      const k = i * 9;
      const [ax, ay, az] = [tri[k], tri[k + 1], tri[k + 2]];
      const [e1x, e1y, e1z, e2x, e2y, e2z] = [tri[k + 3] - ax, tri[k + 4] - ay, tri[k + 5] - az, tri[k + 6] - ax, tri[k + 7] - ay, tri[k + 8] - az];
      const [hx, hy, hz] = [dy * e2z - dz * e2y, dz * e2x - dx * e2z, dx * e2y - dy * e2x];
      const det = e1x * hx + e1y * hy + e1z * hz;
      if (det > -1e-14 && det < 1e-14) continue;
      const f = 1 / det;
      const [sx, sy, sz] = [ox - ax, oy - ay, oz - az];
      const u = f * (sx * hx + sy * hy + sz * hz);
      if (u < 0 || u > 1) continue;
      const [qx, qy, qz] = [sy * e1z - sz * e1y, sz * e1x - sx * e1z, sx * e1y - sy * e1x];
      const v = f * (dx * qx + dy * qy + dz * qz);
      if (v < 0 || u + v > 1) continue;
      const t = f * (e2x * qx + e2y * qy + e2z * qz);
      if (t > 1e-5 && t < near) { near = t; found = i; fu = u; fv = v; if (only) return true; }
    }
  }
  return only ? false : found < 0 ? null : { t: near, tri: from[found], u: fu, v: fv };
}

// Directions around a normal, each as likely as the light from there counts. Always the same ones, so a surface gets no spots.
const spiral = (n) => Array.from({ length: n }, (_, i) => { const r = Math.sqrt((i + 0.5) / n); const a = i * 2.399963229728653; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]; });

if (!isMainThread && workerData?.car) {
  const { tree, pos, nor, own, before, many, from, to, out, index, albedo } = workerData;
  const rays = spiral(many);
  const sum = new Float64Array(SIDES);
  for (let i = from; i < to; i += 1) {
    const [nx, ny, nz] = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]];
    // Two directions across it.
    const s = nz >= 0 ? 1 : -1; const a = -1 / (s + nz); const b = nx * ny * a;
    const [tx, ty, tz, bx, by, bz] = [1 + s * nx * nx * a, s * b, -s * nx, b, s + ny * ny * a, -ny];
    const [ox, oy, oz] = [pos[i * 3] + nx * 0.0012, pos[i * 3 + 1] + ny * 0.0012, pos[i * 3 + 2] + nz * 0.0012];
    sum.fill(0);
    for (const [p, q, r] of rays) {
      const [dx, dy, dz] = [tx * p + bx * q + nx * r, ty * p + by * q + ny * r, tz * p + bz * q + nz * r];
      if (!before) { if (!hitOf(tree, ox, oy, oz, dx, dy, dz, true)) shareOf(dx, dy, dz, sum, 0, 1); continue; }
      const h = hitOf(tree, ox, oy, oz, dx, dy, dz);
      if (!h) { shareOf(dx, dy, dz, sum, 0, 1); continue; }
      // What is there gives back a part of the light that it gets itself.
      const back = albedo[h.tri];
      for (let c = 0; c < 3; c += 1) { const w = (c === 0 ? 1 - h.u - h.v : c === 1 ? h.u : h.v) * back; const v = index[h.tri * 3 + c] * SIDES; for (let k = 0; k < SIDES; k += 1) sum[k] += before[v + k] * w; }
    }
    for (let k = 0; k < SIDES; k += 1) out[i * SIDES + k] = sum[k] / many;
  }
  parentPort.postMessage('done');
}

const shared = (a) => { const s = new a.constructor(new SharedArrayBuffer(a.byteLength)); s.set(a); return s; };
// pos, nor: of all points. index, albedo: of all triangles that they are part of, and how much light each of those gives back.
export async function lightOn({ tree, pos, nor, index, albedo, before = null, many = 256 }) {
  const n = pos.length / 3;
  const out = new Float32Array(new SharedArrayBuffer(n * SIDES * 4));
  const [p, q, i, a, b] = [pos, nor, index, albedo, before].map((x) => x && shared(x));
  const pieces = 4 * os.cpus().length;
  // Pieces of the work that are all alike would be unlucky, so each worker takes the next one when it is done.
  let next = 0;
  await Promise.all(os.cpus().map(async () => {
    while (next < pieces) {
      const k = next; next += 1;
      const [from, to] = [Math.floor((n * k) / pieces), Math.floor((n * (k + 1)) / pieces)];
      await new Promise((resolve, reject) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { car: true, tree, pos: p, nor: q, index: i, albedo: a, before: b, many, from, to, out } }); w.on('message', resolve); w.on('error', reject); });
    }
  }));
  return out;
}
