// Smooth solid shapes as distances: less than 0 is inside. And the surface of one as a mesh with exact normals.
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, k) => a + (b - a) * k;
export const ease = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
// A box with round edges. c: its middle. h: how far it reaches to each side, with the roundness.
export const box = ([cx, cy, cz], [hx, hy, hz], r = 0.004) => (x, y, z) => {
  const [a, b, c] = [Math.abs(x - cx) - hx + r, Math.abs(y - cy) - hy + r, Math.abs(z - cz) - hz + r];
  return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r;
};
export const ball = ([cx, cy, cz], r) => (x, y, z) => Math.hypot(x - cx, y - cy, z - cz) - r;
export const tube = ([ax, ay, az], [bx, by, bz], r, r2 = r) => {
  const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
  const all = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => { const k = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / all); return Math.hypot(x - ax - dx * k, y - ay - dy * k, z - az - dz * k) - mix(r, r2, k); };
};
// An outline seen from the side, points [x, y] in order, and how far a point is outside of it.
export const outline = (points) => (x, y) => {
  let near = Infinity;
  let inside = false;
  for (let i = 0, k = points.length - 1; i < points.length; k = i, i += 1) {
    const [ax, ay] = points[k];
    const [bx, by] = points[i];
    const [ex, ey, wx, wy] = [bx - ax, by - ay, x - ax, y - ay];
    const u = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey));
    near = Math.min(near, (wx - ex * u) ** 2 + (wy - ey * u) ** 2);
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return Math.sqrt(near) * (inside ? -1 : 1);
};
// Both together with a round edge of this size, where they meet.
export const most = (a, b, r = 0.004) => { const [u, v] = [Math.max(r + a, 0), Math.max(r + b, 0)]; return Math.min(-r, Math.max(a, b)) + Math.hypot(u, v); };
export const least = (a, b, r = 0.004) => { const [u, v] = [Math.max(r - a, 0), Math.max(r - b, 0)]; return Math.max(r, Math.min(a, b)) - Math.hypot(u, v); };
export const and = (r, ...list) => (x, y, z) => list.reduce((d, f) => (d === null ? f(x, y, z) : most(d, f(x, y, z), r)), null);
export const or = (r, ...list) => (x, y, z) => list.reduce((d, f) => (d === null ? f(x, y, z) : least(d, f(x, y, z), r)), null);
export const without = (r, a, ...list) => (x, y, z) => list.reduce((d, f) => most(d, -f(x, y, z), r), a(x, y, z));
// The outline from the side, as thick as from one z to the other. round: of its edges.
export const slab = (shape, z0, z1, r = 0.004) => (x, y, z) => most(shape(x, y), Math.max(z0 - z, z - z1), r);
// Turned around a point, in degrees around x, then y, then z. The shape itself is described unturned.
export const turned = (f, [cx, cy, cz], [ax = 0, ay = 0, az = 0]) => {
  const back = turnBack([ax, ay, az]);
  return (x, y, z) => { const [a, b, c] = back(x - cx, y - cy, z - cz); return f(a + cx, b + cy, c + cz); };
};
const turnBack = (deg) => {
  const [a, b, c] = deg.map((v) => (v * Math.PI) / 180);
  const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  return (x, y, z) => { const [x1, y1] = [x * cc + y * sc, -x * sc + y * cc]; const [x2, z2] = [x1 * cb - z * sb, x1 * sb + z * cb]; return [x2, y1 * ca + z2 * sa, -y1 * sa + z2 * ca]; };
};
export const turn3 = (deg) => { const f = turnBack(deg); const m = [f(1, 0, 0), f(0, 1, 0), f(0, 0, 1)]; return ([x, y, z]) => [m[0][0] * x + m[0][1] * y + m[0][2] * z, m[1][0] * x + m[1][1] * y + m[1][2] * z, m[2][0] * x + m[2][1] * y + m[2][2] * z]; };

// Lines of a grid from a to b, this far apart, and closer around some places: [[place, how close, how wide around it], ...].
export function lines(a, b, step, finer = []) {
  const at = [a];
  while (at.at(-1) < b) {
    const x = at.at(-1);
    let s = step;
    for (const [p, close, wide] of finer) { const far = Math.max(0, Math.abs(x + 0.5 * close - p) - wide); s = Math.min(s, close + far * 0.5); }
    at.push(x + s);
  }
  return Float64Array.from(at);
}
export const normalOf = (f, x, y, z, e = 0.0006) => {
  const n = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)];
  const long = Math.hypot(...n) || 1;
  return n.map((v) => v / long);
};
// The surface of f as a mesh: one point in every cell of the grid that it goes through.
export function surface(f, xs, ys, zs) {
  const [nx, ny, nz] = [xs.length, ys.length, zs.length];
  const d = new Float32Array(nx * ny * nz);
  const at = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k += 1) for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) d[at(i, j, k)] = f(xs[i], ys[j], zs[k]);
  const own = new Int32Array(nx * ny * nz).fill(-1);
  const [pos, nor, index] = [[], [], []];
  const near = (list, i) => Math.min(list[i + 1] - list[i], i ? list[i] - list[i - 1] : Infinity);
  for (let k = 0; k < nz - 1; k += 1) for (let j = 0; j < ny - 1; j += 1) for (let i = 0; i < nx - 1; i += 1) {
    let inside = 0;
    for (let c = 0; c < 8; c += 1) if (d[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) inside += 1;
    if (!inside || inside === 8) continue;
    let [sx, sy, sz, n] = [0, 0, 0, 0];
    const edge = (a, b) => {
      const [i0, j0, k0, i1, j1, k1] = [i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2), i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2)];
      const [u, v] = [d[at(i0, j0, k0)], d[at(i1, j1, k1)]];
      if (u < 0 === v < 0) return;
      const q = u / (u - v);
      sx += mix(xs[i0], xs[i1], q); sy += mix(ys[j0], ys[j1], q); sz += mix(zs[k0], zs[k1], q); n += 1;
    };
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) edge(a, b);
    let [x, y, z] = [sx / n, sy / n, sz / n];
    // Onto the surface itself, but not out of its own cell.
    for (let r = 0; r < 4; r += 1) { const v = f(x, y, z); const g = normalOf(f, x, y, z); x = clamp(x - g[0] * v * 0.9, xs[i], xs[i + 1]); y = clamp(y - g[1] * v * 0.9, ys[j], ys[j + 1]); z = clamp(z - g[2] * v * 0.9, zs[k], zs[k + 1]); }
    own[at(i, j, k)] = pos.length / 3;
    pos.push(x, y, z);
    nor.push(...normalOf(f, x, y, z, Math.max(0.0005, 0.12 * Math.min(near(xs, i), near(ys, j), near(zs, k)))));
  }
  const quad = (a, b, c, e, flip) => {
    if (a < 0 || b < 0 || c < 0 || e < 0) return;
    // Along the shorter way across.
    const long = (p, q) => (pos[p * 3] - pos[q * 3]) ** 2 + (pos[p * 3 + 1] - pos[q * 3 + 1]) ** 2 + (pos[p * 3 + 2] - pos[q * 3 + 2]) ** 2;
    const two = long(a, c) <= long(b, e) ? [[a, b, c], [a, c, e]] : [[b, c, e], [b, e, a]];
    for (const [p, q, r] of two) index.push(p, ...(flip ? [r, q] : [q, r]));
  };
  for (let k = 1; k < nz - 1; k += 1) for (let j = 1; j < ny - 1; j += 1) for (let i = 1; i < nx - 1; i += 1) {
    const v = d[at(i, j, k)] < 0;
    if (v !== d[at(i + 1, j, k)] < 0) quad(own[at(i, j - 1, k - 1)], own[at(i, j, k - 1)], own[at(i, j, k)], own[at(i, j - 1, k)], !v);
    if (v !== d[at(i, j + 1, k)] < 0) quad(own[at(i - 1, j, k - 1)], own[at(i - 1, j, k)], own[at(i, j, k)], own[at(i, j, k - 1)], !v);
    if (v !== d[at(i, j, k + 1)] < 0) quad(own[at(i - 1, j - 1, k)], own[at(i, j - 1, k)], own[at(i, j, k)], own[at(i - 1, j, k)], !v);
  }
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), index: Uint32Array.from(index) };
}
// A surface described by two numbers from 0 to 1. at(u, v) -> [x, y, z].
export function sheet(at, nu, nv, { flip = false } = {}) {
  const [pos, nor, index] = [[], [], []];
  const e = 1e-3;
  for (let j = 0; j <= nv; j += 1) for (let i = 0; i <= nu; i += 1) {
    const [u, v] = [i / nu, j / nv];
    const p = at(u, v);
    const [a, b, c, g] = [at(Math.min(1, u + e), v), at(Math.max(0, u - e), v), at(u, Math.min(1, v + e)), at(u, Math.max(0, v - e))];
    const [s, t] = [a.map((q, k) => q - b[k]), c.map((q, k) => q - g[k])];
    const n = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
    const long = (Math.hypot(...n) || 1) * (flip ? -1 : 1);
    pos.push(...p); nor.push(...n.map((q) => q / long));
  }
  for (let j = 0; j < nv; j += 1) for (let i = 0; i < nu; i += 1) { const a = j * (nu + 1) + i; const [b, c, g] = [a + 1, a + nu + 2, a + nu + 1]; index.push(...(flip ? [a, c, b, a, g, c] : [a, b, c, a, c, g])); }
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), index: Uint32Array.from(index) };
}

// Something with the same outline all along a way that lies in one plane, such as a frame or a rubber lip. way: corners [x, y], closed or not, with
// round corners of a radius. shape: a closed outline as points [out, z, how its normal points: out, z], out being away from the inside of the way.
export function sweep(corners, shape, { closed = false, radius = 0.03, step = 0.05, start = null, end = null } = {}) {
  const at = [];
  const n = corners.length;
  for (let i = 0; i < n; i += 1) {
    const p = corners[i];
    if (!closed && (i === 0 || i === n - 1)) { at.push(p); continue; }
    const [a, b] = [corners[(i + n - 1) % n], corners[(i + 1) % n]];
    const [u, v] = [[a[0] - p[0], a[1] - p[1]], [b[0] - p[0], b[1] - p[1]]].map((q) => { const l = Math.hypot(...q); return [q[0] / l, q[1] / l]; });
    const half = Math.acos(clamp(u[0] * v[0] + u[1] * v[1], -1, 1)) / 2;
    const cut = radius / Math.tan(half);
    const middle = [p[0] + ((u[0] + v[0]) * cut) / (2 * Math.cos(half) ** 2), p[1] + ((u[1] + v[1]) * cut) / (2 * Math.cos(half) ** 2)];
    const [s, e] = [[p[0] + u[0] * cut, p[1] + u[1] * cut], [p[0] + v[0] * cut, p[1] + v[1] * cut]];
    const [a0, a1] = [Math.atan2(s[1] - middle[1], s[0] - middle[0]), Math.atan2(e[1] - middle[1], e[0] - middle[0])];
    const by = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
    for (let k = 0; k <= 8; k += 1) at.push([middle[0] + Math.cos(a0 + (by * k) / 8) * radius, middle[1] + Math.sin(a0 + (by * k) / 8) * radius]);
  }
  if (closed) at.push(at[0]);
  const dense = [at[0]];
  for (let i = 1; i < at.length; i += 1) { const [a, b] = [at[i - 1], at[i]]; const many = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 1; k <= many; k += 1) dense.push([mix(a[0], b[0], k / many), mix(a[1], b[1], k / many)]); }
  const [pos, nor, index] = [[], [], []];
  const wide = shape.length + 1;
  // Which side is outside: away from the middle of all corners.
  const middle = corners.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n], [0, 0]);
  dense.forEach((p, i) => {
    const last = dense.length - 1;
    const [a, b] = [closed && i === 0 ? dense[last - 1] : dense[Math.max(0, i - 1)], closed && i === last ? dense[1] : dense[Math.min(last, i + 1)]];
    const units = [[p, a, -1], [b, p, 1]].map(([q, r]) => { const l = Math.hypot(q[0] - r[0], q[1] - r[1]); return l > 1e-9 ? [(q[0] - r[0]) / l, (q[1] - r[1]) / l] : null; }).filter(Boolean);
    const t = units.reduce((s, q) => [s[0] + q[0], s[1] + q[1]], [0, 0]);
    const l = Math.hypot(...t);
    let out = [t[1] / l, -t[0] / l];
    if (out[0] * (p[0] - middle[0]) + out[1] * (p[1] - middle[1]) < 0) out = [-out[0], -out[1]];
    const stretch = 1 / Math.max(0.5, units[0][0] * (t[0] / l) + units[0][1] * (t[1] / l)); // in a corner the way across is longer
    for (let k = 0; k < wide; k += 1) { const [o, z, no, nz] = shape[k % shape.length]; pos.push(p[0] + out[0] * o * stretch, p[1] + out[1] * o * stretch, z); nor.push(out[0] * no, out[1] * no, nz); }
  });
  const turnsLeft = (() => { const [a, b] = [dense[0], dense[1]]; const out = nor.slice(0, 2); return (b[0] - a[0]) * out[1] - (b[1] - a[1]) * out[0]; })();
  for (let i = 0; i < dense.length - 1; i += 1) for (let k = 0; k < wide - 1; k += 1) { const [a, b, c, d] = [i * wide + k, i * wide + k + 1, (i + 1) * wide + k + 1, (i + 1) * wide + k]; index.push(a, b, c, a, c, d); }
  return facingOut({ pos: Float32Array.from(pos), nor: Float32Array.from(nor), index: Uint32Array.from(index) });
}
// Every triangle seen from the side to which its normals point.
export function facingOut(m) {
  const { pos, nor, index } = m;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    const [u, v] = [[0, 1, 2].map((k) => pos[b + k] - pos[a + k]), [0, 1, 2].map((k) => pos[c + k] - pos[a + k])];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    let s = 0;
    for (let k = 0; k < 3; k += 1) s += n[k] * (nor[a + k] + nor[b + k] + nor[c + k]);
    if (s < 0) { const t = index[i + 1]; index[i + 1] = index[i + 2]; index[i + 2] = t; }
  }
  return m;
}
// The outline of a bar with round edges, and the one of a tube, for sweep().
export function bar(o0, o1, z0, z1, r, fine = 3) {
  const all = [];
  for (const [co, cz, from] of [[o1 - r, z1 - r, 0], [o0 + r, z1 - r, 1], [o0 + r, z0 + r, 2], [o1 - r, z0 + r, 3]]) for (let k = 0; k <= fine; k += 1) { const a = ((from + k / fine) * Math.PI) / 2; all.push([co + Math.cos(a) * r, cz + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); }
  return all;
}
export const pipe = (o, z, r, sides = 12) => Array.from({ length: sides }, (_, k) => { const a = (k / sides) * 2 * Math.PI; return [o + Math.cos(a) * r, z + Math.sin(a) * r, Math.cos(a), Math.sin(a)]; });
