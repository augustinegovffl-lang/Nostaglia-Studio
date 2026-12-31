// Finds the eyes in a flat picture. Somebody clicks on a pupil, and this finds out what the iris is, what the white around it, and where the lids are.
// What can be done with that is in eyes.js: looking elsewhere and closing the lids, out of nothing but the points of the picture itself.
//
// Only numbers in and out, no page, so tests can look at it. pixels: { data, width, height }, four numbers from 0 to 255 for every point.
import { at, clamp, middle, mix, partOf, solve } from './eyes.js';

const share = (list, part) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(part * s.length))] : 0; };

// ---------- Colours as people see their distance (CIELAB) ----------
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const root = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
const linear = (v) => { const i = clamp(v, 0, 255); const k = Math.floor(i); return k >= 255 ? LINEAR[255] : mix(LINEAR[k], LINEAR[k + 1], i - k); };
function lab(r, g, b, out, at) {
  const [R, G, B] = [linear(r), linear(g), linear(b)];
  const x = root((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = root(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = root((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  out[at] = 116 * y - 16;
  out[at + 1] = 500 * (x - y);
  out[at + 2] = 200 * (y - z);
}
// How white something is: bright, and without a colour of its own.
const white = (L, a, b) => L - 1.5 * Math.hypot(a, b);

// ---------- A part of the picture ----------
// { size, lab, seen, ends }, see partOf in eyes.js. ends: where the whole picture ends, in points of this part.
function look(pixels, { x, y, half, size }) {
  const { rgb, seen } = partOf(pixels, x, y, half, size);
  const colour = new Float32Array(rgb.length);
  for (let k = 0; k < rgb.length; k += 3) lab(rgb[k], rgb[k + 1], rgb[k + 2], colour, k);
  const k = size / 2 / half;
  return { size, lab: colour, seen, ends: [size / 2 - x * k, size / 2 - y * k, size / 2 + (pixels.width - x) * k, size / 2 + (pixels.height - y) * k] };
}
// Half as many points, for looking at larger shapes.
function halved({ size, lab: from, seen }) {
  const n = size >> 1;
  const next = { size: n, lab: new Float32Array(n * n * 3), seen: new Float32Array(n * n) };
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const [k, q] = [j * n + i, (j * 2 + v) * size + i * 2 + u];
    next.seen[k] += seen[q] / 4;
    for (const c of [0, 1, 2]) next.lab[k * 3 + c] += from[q * 3 + c] / 4;
  }
  return next;
}
// ---------- The iris ----------
// Circles around a click whose outside is whiter than its inside, above all on the left and on the right, because the lids often cover it above and
// below. Where nothing is white, as in the eyes of a cat, they are circles with a brighter outside, and then it is the pupil that moves. There can be
// several of them, one in the other: the pupil, the iris, the whole eye, the head in front of a white wall. Which one it is shows only afterwards.
const ANGLES = 32;
const WAYS = Array.from({ length: ANGLES }, (_, k) => [Math.cos((k / ANGLES) * 2 * Math.PI), Math.sin((k / ANGLES) * 2 * Math.PI)]);
const SIDES = { right: WAYS.map(([c], k) => (c > 0.7 ? k : -1)).filter((k) => k >= 0), left: WAYS.map(([c], k) => (c < -0.7 ? k : -1)).filter((k) => k >= 0), below: WAYS.map(([, s], k) => (s > 0.7 ? k : -1)).filter((k) => k >= 0), above: WAYS.map(([, s], k) => (s < -0.7 ? k : -1)).filter((k) => k >= 0) };
function circles(layers, { half, size }, from, to) {
  const p = [0, 0, 0];
  const all = { white: [], bright: [] };
  for (let r = from; r < to; r *= 1.09) {
    const best = { white: { score: -1e9 }, bright: { score: -1e9 } };
    const level = Math.min(layers.length - 1, Math.max(0, Math.floor(Math.log2(r / 6))));
    const layer = layers[level];
    const f = 2 ** level;
    const step = Math.max(0.5, r * 0.16);
    for (let oy = -5; oy <= 5; oy += 1) for (let ox = -5; ox <= 5; ox += 1) {
      if (ox * ox + oy * oy > 27) continue;
      const [cx, cy] = [size / 2 + ox * step, size / 2 + oy * step];
      const [byWhite, byLight] = [[], []];
      for (const [c, s] of WAYS) {
        let [w1, l1] = [0, 0];
        // Most of what is inside has to be darker, so a ring around the white itself is no iris, and a small bright spot in it does no harm.
        const [w, l] = [[], []];
        for (const q of [0.55, 0.72, 0.88]) { at(layer, (cx + c * r * q) / f, (cy + s * r * q) / f, p); w.push(white(...p)); l.push(p[0]); }
        const [w0, l0] = [middle(w), middle(l)];
        for (const q of [1.12, 1.3]) { at(layer, (cx + c * r * q) / f, (cy + s * r * q) / f, p); w1 += white(...p) / 2; l1 += p[0] / 2; }
        byWhite.push(clamp(w1 - w0, -30, 80));
        byLight.push(clamp(l1 - l0, -30, 60));
      }
      const near = Math.exp(-0.5 * ((ox * step) ** 2 + (oy * step) ** 2) / (0.9 * r) ** 2);
      for (const [name, steps] of [['white', byWhite], ['bright', byLight]]) {
        const [right, left, below, above] = ['right', 'left', 'below', 'above'].map((k) => share(SIDES[k].map((i) => steps[i]), 0.35));
        const sides = name === 'white' ? 0.5 * Math.max(left, right) + 0.3 * Math.min(left, right) + 0.2 * Math.max(0, below) : 0.3 * (left + right) + 0.2 * (below + above);
        const score = sides > 0 ? sides * near : sides;
        if (score > best[name].score) best[name] = { score, r, x: cx, y: cy, by: name, sides: { right, left, below, above } };
      }
    }
    for (const k of ['white', 'bright']) all[k].push(best[k]);
  }
  const f = (2 * half) / size;
  return Object.values(all).flatMap((list) => list.filter((c, i) => c.score > 12 && c.score >= (list[i - 1]?.score ?? 0) && c.score > (list[i + 1]?.score ?? 0)))
    .map((c) => ({ ...c, x: (c.x - size / 2) * f, y: (c.y - size / 2) * f, r: c.r * f }));
}

// The same once more, closely: where exactly it ends in every direction, and what colours it and the white have. Lids cover parts of it, so only the
// directions count in which its edge can be seen, and an ellipse is laid through those.
const AROUND = 72;
// not: points that turned out to be a bright spot in the iris and not the white of the eye.
function closely(part, { x, y, r }, not = null) {
  const p = [0, 0, 0];
  let e = { x, y, rx: r, ry: r };
  let [inner, outer] = [null, null];
  let seenAt = [];
  for (let round = 0; round < 4; round += 1) {
    // The two colours, from the directions that have seemed right so far.
    const [ins, outs] = [[], []];
    for (let k = 0; k < AROUND; k += 1) {
      const [c, s] = [Math.cos((k / AROUND) * 2 * Math.PI), Math.sin((k / AROUND) * 2 * Math.PI)];
      if (round ? !seenAt[k] : Math.abs(c) < 0.6) continue;
      ins.push([...at(part, e.x + c * e.rx * 0.8, e.y + s * e.ry * 0.8, p)]);
      outs.push([...at(part, e.x + c * e.rx * 1.25, e.y + s * e.ry * 1.25, p)]);
    }
    // On the side of a corner there is no white, so the whiter half counts at first.
    const best = round ? outs : [...outs].sort((a, b) => white(...b) - white(...a)).slice(0, Math.ceil(outs.length / 2));
    inner = [0, 1, 2].map((c) => middle(ins.map((v) => v[c])));
    outer = [0, 1, 2].map((c) => middle(best.map((v) => v[c])));
    const way = outer.map((v, c) => v - inner[c]);
    const long = way.reduce((n, v) => n + v * v, 0) || 1;
    const whiteness = (px, py) => { at(part, px, py, p); return ((p[0] - inner[0]) * way[0] + (p[1] - inner[1]) * way[1] + (p[2] - inner[2]) * way[2]) / long; };
    // Shade makes the white darker, but skin has another colour.
    const likeWhite = (px, py) => { at(part, px, py, p); return Math.hypot(0.6 * (p[0] - outer[0]), p[1] - outer[1], p[2] - outer[2]) < Math.max(9, 0.22 * Math.sqrt(long)) && !not?.[Math.floor(clamp(py, 0, part.size - 1)) * part.size + Math.floor(clamp(px, 0, part.size - 1))]; };
    const edges = [];
    seenAt = [];
    for (let k = 0; k < AROUND; k += 1) {
      const [c, s] = [Math.cos((k / AROUND) * 2 * Math.PI), Math.sin((k / AROUND) * 2 * Math.PI)];
      const of = 1 / Math.hypot(c / e.rx, s / e.ry);
      const reach = round ? 0.35 : 0.6;
      let found = null;
      // From inside to outside, the last place where it turns from the colour of the iris to the white, and stays white.
      for (let q = 1 - reach; q <= 1 + reach; q += 0.02) {
        const [a, b] = [whiteness(e.x + c * of * (q - 0.02), e.y + s * of * (q - 0.02)), whiteness(e.x + c * of * q, e.y + s * of * q)];
        if (a >= 0.5 || b < 0.5) continue;
        const [far, near] = [q + 0.14, q - 0.16];
        if (!likeWhite(e.x + c * of * far, e.y + s * of * far) || whiteness(e.x + c * of * near, e.y + s * of * near) > 0.4) continue;
        const exact = (q - 0.02 + (0.02 * (0.5 - a)) / (b - a)) * of;
        if (!found || Math.abs(exact - of) < Math.abs(found - of)) found = exact;
      }
      seenAt[k] = found !== null;
      if (found !== null) edges.push([c * found + e.x, s * found + e.y]);
    }
    if (edges.length < 8) break;
    e = ellipse(edges, e, round);
  }
  return { ...e, inner, outer, seen: seenAt.filter(Boolean).length / AROUND, seenAt };
}
// The upright ellipse through points, with a pull towards a circle: when only its lower half can be seen, the upper one is like it.
function ellipse(points, from, round) {
  const v = [from.x, from.y, from.rx, from.ry];
  const pull = 0.05 * points.length;
  for (let n = 0; n < 12; n += 1) {
    const [A, b] = [Array.from({ length: 4 }, () => [0, 0, 0, 0]), [0, 0, 0, 0]];
    const add = (row, off, w) => { for (let i = 0; i < 4; i += 1) { b[i] -= w * row[i] * off; for (let j = 0; j < 4; j += 1) A[i][j] += w * row[i] * row[j]; } };
    for (const [px, py] of points) {
      const [dx, dy] = [(px - v[0]) / v[2], (py - v[1]) / v[3]];
      const d = Math.hypot(dx, dy) || 1e-6;
      const size = (v[2] + v[3]) / 2;
      const off = (d - 1) * size;
      add([(-dx / d / v[2]) * size, (-dy / d / v[3]) * size, (-(dx * dx) / d / v[2]) * size, (-(dy * dy) / d / v[3]) * size], off, 1 / Math.max(1, Math.abs(off) / (0.04 * size)));
    }
    add([0, 0, -1, 1], v[3] - v[2], pull / 4);
    for (let i = 0; i < 4; i += 1) A[i][i] += 1e-3;
    const step = solve(A, b);
    for (let i = 0; i < 4; i += 1) v[i] += clamp(step[i], -0.3 * from.rx, 0.3 * from.rx);
    [v[2], v[3]] = [clamp(v[2], from.rx * 0.5, from.rx * 1.8), clamp(v[3], from.ry * 0.5, from.ry * 1.8)];
    if (step.every((q) => Math.abs(q) < 0.01)) break;
  }
  return { x: v[0], y: v[1], rx: v[2], ry: v[3], round };
}

// ---------- The white ----------
// Everything that is connected with the white beside the iris and looks like it. How different it may be is not fixed: the border is taken where the
// picture changes most along it, which is the outline of a drawn eye and the lid of a painted one.
function whiteOf(part, e) {
  const { size, lab: c, seen, ends = [0, 0, size, size] } = part;
  // An eye doesn't go on until the picture ends.
  const [left, top_, right, bottom] = [Math.max(1, ends[0] + 1), Math.max(1, ends[1] + 1), Math.min(size - 1, ends[2] - 1), Math.min(size - 1, ends[3] - 1)];
  const n = size * size;
  const off = new Float32Array(n);
  for (let k = 0; k < n; k += 1) off[k] = seen[k] < 0.5 ? 200 : Math.min(200, Math.hypot(0.75 * (c[k * 3] - e.outer[0]), c[k * 3 + 1] - e.outer[1], c[k * 3 + 2] - e.outer[2]));
  const inIris = (x, y, by) => ((x + 0.5 - e.x) / (e.rx * by)) ** 2 + ((y + 0.5 - e.y) / (e.ry * by)) ** 2 < 1;
  const LEVELS = 256;
  const cost = new Uint16Array(n).fill(LEVELS);
  const queue = Array.from({ length: LEVELS }, () => []);
  const levelOf = (k) => Math.min(LEVELS - 1, Math.round(off[k] * 1.25));
  // Right beside the iris it begins. In a small picture the edge is as wide as a part of the iris, so there it begins behind that.
  const starts = [1.18, 1.3, ...(e.soft > 0.2 * Math.min(e.rx, e.ry) ? [1, 1.6, 2.2].map((q) => 1 + (q * e.soft) / Math.min(e.rx, e.ry)) : [])];
  for (let k = 0; k < AROUND; k += 1) {
    if (!e.seenAt[k]) continue;
    const [cs, sn] = [Math.cos((k / AROUND) * 2 * Math.PI), Math.sin((k / AROUND) * 2 * Math.PI)];
    for (const q of starts) {
      const [x, y] = [Math.floor(e.x + cs * e.rx * q), Math.floor(e.y + sn * e.ry * q)];
      if (x < 1 || y < 1 || x >= size - 1 || y >= size - 1) continue;
      const i = y * size + x;
      if (off[i] < 14 && cost[i] === LEVELS) { cost[i] = levelOf(i); queue[cost[i]].push(i); }
    }
  }
  let edge = LEVELS; // from this level on it reaches the end of the part that is looked at, so it isn't an eye any more
  for (let l = 0; l < LEVELS; l += 1) for (let q = 0; q < queue[l].length; q += 1) {
    const i = queue[l][q];
    const [x, y] = [i % size, (i / size) | 0];
    if (x < left || y < top_ || x >= right || y >= bottom) { edge = Math.min(edge, l); continue; }
    for (const j of [i - 1, i + 1, i - size, i + size]) if (cost[j] === LEVELS && !inIris(j % size, (j / size) | 0, 1.02)) { cost[j] = Math.max(l, levelOf(j)); queue[cost[j]].push(j); }
  }
  // For every level: how large the region is, and how much the colours change across its border, apart from the border to the iris.
  const [area, across, clear, length] = [0, 1, 2, 3].map(() => new Float64Array(LEVELS + 2));
  const change = (i, by) => Math.hypot(c[(i + by) * 3] - c[(i - by) * 3], c[(i + by) * 3 + 1] - c[(i - by) * 3 + 1], c[(i + by) * 3 + 2] - c[(i - by) * 3 + 2]);
  for (let y = 2; y < size - 2; y += 1) for (let x = 2; x < size - 2; x += 1) {
    const i = y * size + x;
    if (cost[i] < LEVELS) { area[cost[i]] += 1; }
    for (const [j, by] of [[i + 1, 1], [i + size, size]]) {
      const [a, b] = [Math.min(cost[i], cost[j]), Math.max(cost[i], cost[j])];
      if (a === b || inIris(x, y, 1.12)) continue;
      const g = Math.min(80, Math.max(change(i, by), change(j, by)));
      across[a] += g; across[b] -= g; clear[a] += Math.min(26, g); clear[b] -= Math.min(26, g); length[a] += 1; length[b] -= 1;
    }
  }
  const iris = Math.PI * e.rx * e.ry;
  const all = [];
  let [A, S, C, N] = [0, 0, 0, 0];
  for (let l = 0; l < edge; l += 1) {
    A += area[l]; S += across[l]; C += clear[l]; N += length[l];
    if (N < 6 || A < 0.05 * iris || l < 4) continue;
    if (A > 45 * iris) break;
    all.push({ level: l, area: A / iris, score: S / N, clear: C / N });
  }
  if (!all.length) return { score: 0, level: 0, area: 0, clear: 0, inside: new Uint8Array(n), off, edge };
  // Among levels that are alike, the larger one: the last soft points of the edge belong to the white too.
  const better = (p, q) => (q.score + 0.02 * q.level > p.score + 0.02 * p.level ? q : p);
  // While the level goes up, the region stays nearly the same until it breaks through a border, and then it is much larger at once. So the white is the
  // first one that stays. The next ones are the white together with a lid of another colour, with the skin inside of a pair of glasses, and so on.
  const stays = (i) => { const j = Math.min(all.length - 1, i + 6); return j - i > 3 && all[j].area < (1 + 0.014 * (j - i)) * all[i].area; };
  const whole = (i) => { let j = i; let top = all[i]; while (j + 1 < all.length && all[j + 1].area < 1.03 * all[j].area) { j += 1; top = better(top, all[j]); } return { top, last: j }; };
  const middleOf = (take) => { const list = []; for (let k = 0; k < n; k += 1) if (take(k)) list.push(k); return list.length ? [0, 1, 2].map((q) => middle(list.map((k) => c[k * 3 + q]))) : null; };
  const skinAround = (take) => {
    let [x0, y0, x1, y1] = [size, size, 0, 0];
    for (let k = 0; k < n; k += 1) if (take(k)) { const [x, y] = [k % size, (k / size) | 0]; [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]; }
    const [mx, my, w, h] = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
    const ring = new Set();
    for (let a = 0; a < 64; a += 1) for (const by of [1.35, 1.5]) { const [x, y] = [Math.round(mx + Math.cos(a / 10.19) * (w * by + 3)), Math.round(my + Math.sin(a / 10.19) * (h * by + 3))]; if (x > left && y > top_ && x < right && y < bottom && seen[y * size + x] > 0.9) ring.add(y * size + x); }
    return ring.size > 12 ? middleOf((k) => ring.has(k)) : null;
  };
  let best = null;
  for (let i = 0; i < all.length; i += 1) {
    if (!stays(i)) continue;
    const { top, last } = whole(i);
    if (top.clear < 11) { i = last; continue; }
    if (!best) { best = top; i = last; continue; }
    // More of it only when that is white in the shade: grey, and not like the skin around the eye.
    const [more, skin] = [middleOf((k) => cost[k] > best.level && cost[k] <= top.level), skinAround((k) => cost[k] <= top.level)];
    if (!more || Math.hypot(more[1], more[2]) > 14 || more[0] < 45 || more[0] > e.outer[0] + 3 || (skin && Math.hypot(...more.map((v, q) => v - skin[q])) < 14)) break;
    best = top;
    i = last;
  }
  // Where nothing stays, as in the soft eyes of a photo, it is the one with the clearest border.
  best ??= all.reduce(better);
  const inside = new Uint8Array(n);
  for (let k = 0; k < n; k += 1) inside[k] = cost[k] <= best.level ? 1 : 0;
  return { ...best, inside: withoutTails(inside, size, e), off, edge, all };
}
// Thin lines that lead away from it, such as light along a fold of the skin, are no part of an eye. The iris counts as inside here, so the narrow white
// between it and a lid stays.
function withoutTails(inside, size, e) {
  const r = Math.max(1, Math.round(0.16 * Math.min(e.rx, e.ry)));
  const full = Uint8Array.from(inside, (v, k) => (v || ((k % size) + 0.5 - e.x) ** 2 / e.rx ** 2 + (((k / size) | 0) + 0.5 - e.y) ** 2 / e.ry ** 2 < 1.1 ? 1 : 0));
  // Squares are enough for that, and quick: first everything smaller by r, then larger again.
  const pass = (from, by, want) => {
    const to = new Uint8Array(from.length);
    for (let line = 0; line < size; line += 1) {
      let run = 0;
      const [start, step] = by === 1 ? [line * size, 1] : [line, size];
      const at_ = (q) => (q < 0 || q >= size ? 0 : from[start + q * step]);
      for (let q = -r; q < r; q += 1) run += at_(q);
      for (let q = 0; q < size; q += 1) { run += at_(q + r); to[start + q * step] = want ? (run > 0 ? 1 : 0) : run === 2 * r + 1 ? 1 : 0; run -= at_(q - r); }
    }
    return to;
  };
  const less = pass(pass(full, 1, false), size, false);
  const again = pass(pass(less, 1, true), size, true);
  return Uint8Array.from(inside, (v, k) => (v && again[k] ? 1 : 0));
}
// The line around points that a rubber band would take, all the way around.
function hullOf(points) {
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const list = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return [list, [...list].reverse()].flatMap((side) => { const row = []; for (const q of side) { while (row.length > 1 && cross(row.at(-2), row.at(-1), q) <= 0) row.pop(); row.push(q); } return row.slice(0, -1); });
}
// How much of its own hull a shape fills: 1 for an eye, less for what only leaks around something.
function solid(inside, size, e) {
  let area = 0;
  const ends = [];
  for (let y = 0; y < size; y += 1) {
    let [a, b] = [size, -1];
    const wide = 1 - ((y + 0.5 - e.y) / e.ry) ** 2;
    const [from, to] = wide > 0 ? [e.x - e.rx * Math.sqrt(wide), e.x + e.rx * Math.sqrt(wide)] : [1, 0];
    for (let x = 0; x < size; x += 1) if (inside[y * size + x] || (x + 0.5 >= from && x + 0.5 <= to)) { area += 1; if (x < a) a = x; b = x; }
    if (b >= a) ends.push([a, y], [b + 1, y], [a, y + 1], [b + 1, y + 1]);
  }
  const hull = hullOf(ends);
  let all = 0;
  for (const [k, [x, y]] of hull.entries()) { const [u, v] = hull[(k + 1) % hull.length]; all += x * v - u * y; }
  return all ? area / Math.abs(all / 2) : 0;
}

// A bright spot in the iris that a lid cuts off looks like white. But the white of an eye is beside the iris, and never only above it.
function shining(inside, size, e) {
  const which = new Int32Array(size * size);
  const spots = [];
  let count = 0;
  for (let k = 0; k < which.length; k += 1) {
    if (!inside[k] || which[k]) continue;
    count += 1;
    which[k] = count;
    const list = [k];
    let [a, b] = [size, 0];
    for (let q = 0; q < list.length; q += 1) {
      const i = list[q];
      const x = i % size;
      if (x < a) a = x;
      if (x > b) b = x;
      for (const j of [i - 1, i + 1, i - size, i + size]) if (inside[j] && !which[j]) { which[j] = count; list.push(j); }
    }
    if (a > e.x - e.rx * 0.98 && b + 1 < e.x + e.rx * 0.98) spots.push(...list);
  }
  if (!spots.length || spots.length === inside.reduce((n, v) => n + v, 0)) return null;
  const found = new Uint8Array(size * size);
  // Its soft edge belongs to it.
  for (const i of spots) for (const dy of [-2, -1, 0, 1, 2]) for (const dx of [-2, -1, 0, 1, 2]) { const j = i + dy * size + dx; if (j >= 0 && j < found.length) found[j] = 1; }
  return { around: found, spots };
}

// ---------- An iris in the corner ----------
// Somebody who is drawn from the side looks ahead, so the iris lies in the front corner of the eye, and the outline there cuts off half of it. Often the
// pupil is as dark as that outline. All that can be seen of its edge is where it takes a bite out of the white. So this looks for the circle that fills
// that bite: white right outside of it, as far around as possible, and nothing white in it.
const CORNER = 200; // points on each side of the part that is looked at
const BITES = 48;
const BITE = Array.from({ length: BITES }, (_, k) => [Math.cos((k / BITES) * 2 * Math.PI), Math.sin((k / BITES) * 2 * Math.PI)]);
const middles = (list) => [0, 1, 2].map((c) => middle(list.map((v) => v[c])));
const between = (list, size, x, y) => {
  const [fx, fy] = [clamp(x - 0.5, 0, size - 1.001), clamp(y - 0.5, 0, size - 1.001)];
  const [i, j] = [fx | 0, fy | 0];
  const [u, v, k] = [fx - i, fy - j, j * size + i];
  return (list[k] * (1 - u) + list[k + 1] * u) * (1 - v) + (list[k + size] * (1 - u) + list[k + size + 1] * u) * v;
};
// How much every point has of the white, from 0 to 1, when it lies between two colours. Skin lies beside that way, and has nothing of it.
function whitesOf({ size, lab: c, seen }, inner, outer) {
  const way = outer.map((v, q) => v - inner[q]);
  const long = way.reduce((n, v) => n + v * v, 0) || 1;
  const far = 0.3 * Math.sqrt(long);
  return Float32Array.from({ length: size * size }, (_, k) => {
    const d = [c[k * 3] - inner[0], c[k * 3 + 1] - inner[1], c[k * 3 + 2] - inner[2]];
    const much = clamp((d[0] * way[0] + d[1] * way[1] + d[2] * way[2]) / long);
    return much * clamp(1.5 - Math.hypot(d[0] - much * way[0], d[1] - much * way[1], d[2] - much * way[2]) / far) * clamp(seen[k] * 2 - 1);
  });
}
// How well a circle fills the bite: 1 when it is white all around it and nowhere in it.
function bitten(w, size, x, y, r, soft) {
  const g = Math.max(0.12, soft / r);
  let sum = 0;
  for (const [c, s] of BITE) {
    const [a, b] = [between(w, size, x + c * r * (1 + g), y + s * r * (1 + g)), between(w, size, x + c * r * (1 - g), y + s * r * (1 - g))];
    sum += Math.max(-0.5, a - b) - 0.7 * a * b - 0.8 * between(w, size, x + c * r * 0.5, y + s * r * 0.5);
  }
  return sum / BITES;
}
const fuller = (a, b) => (!b || (a && a.fills >= b.fills) ? a : b);
// click, start: points of the picture. start: { x, y, r }, about where it could be. Gives { x, y, r, inner, outer, fills } or null.
function inTheCorner(pixels, click, start, blur = 1.1) {
  const size = CORNER;
  const half = 6 * start.r;
  const k = size / 2 / half;
  const part = look(pixels, { x: start.x, y: start.y, half, size });
  const [cx, cy] = [(click.x - start.x) * k + size / 2, (click.y - start.y) * k + size / 2];
  const soft = blur * k; // no edge is sharper than a point of the picture
  const p = [0, 0, 0];
  const around_ = (c, by, ways = BITE) => ways.map(([u, v]) => [...at(part, c.x + u * c.r * by, c.y + v * c.r * by, p)]);
  let now = { x: size / 2, y: size / 2, r: start.r * k };
  const lightest = share([1.2, 1.5, 1.9, 2.4].flatMap((by) => around_(now, by).map((v) => white(...v))), 0.92);
  // The best circle near another one, for two colours. Somebody has clicked in it, or right beside it. Where the white is only a bit lighter than the iris, or not as white as it is
  // close by, it is the soft edge of something else, or the iris around the pupil.
  const search = (from, inner, outer, [reach, step, least, most, by]) => {
    const [dark, light] = [white(...inner), white(...outer)];
    if (light - dark < 18) return null;
    const w = whitesOf(part, inner, outer);
    const much = Math.sqrt(clamp((light - dark) / 70, 0.05, 1)) * clamp((light - lightest + 45) / 40, 0.1, 1);
    let best = null;
    for (let r = from.r * least; r <= from.r * most; r *= by) for (let dy = -reach; dy <= reach + 1e-6; dy += step) for (let dx = -reach; dx <= reach + 1e-6; dx += step) {
      const [x, y] = [from.x + dx * from.r, from.y + dy * from.r];
      const far = Math.hypot(x - cx, y - cy) / r;
      if (far > 1.6) continue;
      const fills = bitten(w, size, x, y, r, soft) * Math.exp(-0.5 * (far / 1.1) ** 2) * much;
      if (!best || fills > best.fills) best = { fills, x, y, r, inner, outer, w };
    }
    return best;
  };
  // The white itself, beyond the soft edge.
  const whitest = (c) => { const by = 1 + Math.max(0.3, (3 * soft) / c.r); const list = [by, by + 0.25].flatMap((q) => around_(c, q)).sort((a, b) => white(...b) - white(...a)); return middles(list.slice(0, Math.ceil(0.12 * list.length))); };
  // Its own colour, for a start. Many a painted iris is dark above and much lighter below, so it is looked for with a lighter one of its colours too.
  const inside = [0.3, 0.6, 0.8].flatMap((by) => around_(now, by)).sort((a, b) => white(...a) - white(...b));
  const [from, light] = [now, whitest(now)];
  now = [[0, 0.6], [0.45, 0.75]].map((part_) => search(from, middles(inside.slice(...part_.map((q) => Math.round(q * inside.length)))), light, [1.3, 0.2, 0.5, 2, 1.12])).reduce(fuller);
  if (!now || now.fills < 0.04) return null;
  for (const [n, range] of [[0.75, 0.15, 0.7, 2.2, 1.1], [0.36, 0.09, 0.78, 1.3, 1.05]].entries()) {
    const g = Math.max(0.14, soft / now.r);
    const seen = BITE.filter(([u, v]) => between(now.w, size, now.x + u * now.r * (1 + g), now.y + v * now.r * (1 + g)) - between(now.w, size, now.x + u * now.r * (1 - g), now.y + v * now.r * (1 - g)) > 0.3);
    if (seen.length < 4) return null;
    const outer = whitest(now);
    // It can be the pupil that was found, and then the iris is what lies around it. So its colour is looked for on both sides of the edge.
    const inners = [now.inner, middles(around_(now, 0.95 - g, seen)), ...(n ? [] : [1.05 + g, 1.35].map((by) => middles(around_(now, by, seen))))];
    now = inners.map((inner) => search(now, inner, outer, range)).reduce(fuller);
    if (!now) return null;
  }
  const { x, y, r } = exactly({ ...now, soft }, size);
  return { x: start.x + (x - size / 2) / k, y: start.y + (y - size / 2) / k, r: r / k, inner: now.inner, outer: now.outer, fills: now.fills };
}
// The circle through the places where it turns white, as far around as that can be seen. A short arc fits to many circles, so it stays near the one it had.
// keeps: how much it keeps its size.
function exactly({ x, y, r, w, soft = 0 }, size, keeps = 0.02) {
  let c = { x, y, r };
  for (let round = 0; round < 4; round += 1) {
    const points = edgeOf(w, size, { x: c.x, y: c.y, rx: c.r, ry: c.r, soft }, round ? 0.4 : 0.6).filter(Boolean);
    if (points.length < 5) break;
    for (let n = 0; n < 15; n += 1) {
      const [A, b] = [Array.from({ length: 3 }, () => [0, 0, 0]), [0, 0, 0]];
      for (const [px, py] of points) {
        const [dx, dy] = [px - c.x, py - c.y];
        const d = Math.hypot(dx, dy) || 1e-6;
        const [off, row] = [d - c.r, [-dx / d, -dy / d, -1]];
        const sure = 1 / Math.max(1, Math.abs(off) / (0.05 * c.r));
        for (let i = 0; i < 3; i += 1) { b[i] -= sure * row[i] * off; for (let j = 0; j < 3; j += 1) A[i][j] += sure * row[i] * row[j]; }
      }
      const pull = keeps * points.length;
      A[2][2] += pull;
      b[2] += pull * (r - c.r);
      for (let i = 0; i < 3; i += 1) A[i][i] += 1e-3;
      const step = solve(A, b).map((v) => clamp(v, -0.25 * c.r, 0.25 * c.r));
      c = { x: c.x + step[0], y: c.y + step[1], r: clamp(c.r + step[2], 0.5 * r, 2.2 * r) };
      if (step.every((v) => Math.abs(v) < 0.01)) break;
    }
  }
  return c;
}
// For every direction where it turns from dark to white, and stays white, or null. The closest place to the edge that is known so far counts.
function edgeOf(w, size, e, reach) {
  const wide = Math.max(0.45, (1.6 * (e.soft ?? 0)) / Math.min(e.rx, e.ry)); // so far it is looked at whether it stays dark and white
  return Array.from({ length: AROUND }, (_, k) => {
    const [c, s] = [Math.cos((k / AROUND) * 2 * Math.PI) * e.rx, Math.sin((k / AROUND) * 2 * Math.PI) * e.ry];
    const much = (q) => between(w, size, e.x + c * q, e.y + s * q);
    let found = null;
    for (let q = 1 - reach; q <= 1 + reach; q += 0.03) {
      const [a, b] = [much(q - 0.03), much(q)];
      if (a >= 0.5 || b < 0.5) continue;
      let [most, least] = [0, 1];
      for (let o = 0; o <= wide; o += 0.05) { most = Math.max(most, much(q + o)); least = Math.min(least, much(q - 0.03 - o)); }
      if (most < 0.8 || least > 0.3) continue;
      const exact = q - 0.03 + (0.03 * (0.5 - a)) / (b - a);
      if (found === null || Math.abs(exact - 1) < Math.abs(found - 1)) found = exact;
    }
    return found === null ? null : [e.x + c * found, e.y + s * found];
  });
}
// All of that around an iris in a corner, in the form in which around() gives it. half: how much of the picture is looked at.
function cornerAround(pixels, { x, y, r, inner, outer, fills }, size = CORNER, half = FAR * r) {
  const k = size / 2 / half;
  const part = look(pixels, { x, y, half, size });
  const iris = { x: size / 2, y: size / 2, rx: r * k, ry: r * k, inner, outer, soft: 1.1 * k }; // no edge is sharper than a point of the picture
  iris.seenAt = edgeOf(whitesOf(part, inner, outer), size, iris, 0.25).map(Boolean);
  iris.seen = iris.seenAt.filter(Boolean).length / AROUND;
  if (iris.seen < 0.08) return null;
  const area = whiteOf(part, iris);
  // When most of it is hidden, the eye can be much longer than it is large, and then the white goes on until the end of what is looked at.
  if (area.level < 1) return half < 1.5 * FAR * r ? cornerAround(pixels, { x, y, r, inner, outer, fills }, size, 2 * FAR * r) : null;
  return { part, iris, white: area, shine: [], k, contrast: Math.hypot(...outer.map((v, i) => v - inner[i])), solid: solid(area.inside, size, iris), at: { x, y, r }, corner: { x, y, r, inner, outer, fills } };
}

// A short arc says little about how large the iris is, above all in a small and soft picture. How high the eye is says as much: in a corner the iris is mostly
// seven tenths as high as the opening. So its size lies between the two.
function ofItsSize(pixels, found) {
  const { short } = openingOf(found) ?? {};
  if (!short) return found;
  const { x, y, r: was, inner, outer, fills } = found.corner;
  const r = was ** 0.4 * ((0.71 * short) / found.k) ** 0.6;
  const size = CORNER;
  const k = size / 2 / (5 * r);
  const w = whitesOf(look(pixels, { x, y, half: 5 * r, size }), inner, outer);
  let best = null;
  for (let dy = -0.6; dy <= 0.61; dy += 0.1) for (let dx = -0.6; dx <= 0.61; dx += 0.1) {
    const [u, v] = [size / 2 + dx * r * k, size / 2 + dy * r * k];
    const much = bitten(w, size, u, v, r * k, 1.1 * k);
    if (!best || much > best.much) best = { much, x: u, y: v, r: r * k, w, soft: 1.1 * k };
  }
  const c = exactly(best, size, 9);
  return cornerAround(pixels, { x: x + (c.x - size / 2) / k, y: y + (c.y - size / 2) / k, r: c.r / k, inner, outer, fills }) ?? found;
}

// Finds the eye around a click. x, y: points of the picture. Gives what the steps above have found, in a part of the picture around the iris.
const FAR = 8; // so many times the size of the iris is looked at around it
function lookAround(pixels, x, y, least = 0.1) {
  const most = Math.max(pixels.width, pixels.height);
  const found = [];
  for (const [part, size, from, to] of [[0.5, 256, 20, 70], [0.25, 512, 8, 97], [0.055, 512, 4, 40]]) {
    const half = Math.max(24, part * most);
    const layers = [look(pixels, { x, y, half, size })];
    while (layers.length < 5) layers.push(halved(layers.at(-1)));
    found.push(...circles(layers, { half, size }, from, to));
  }
  const list = [];
  // An iris is dark in front of something light, and around it there is a shape without holes that ends somewhere. Somebody has clicked near its middle, and
  // it is small in a picture of somebody.
  const shapeOf = (o) => (o.white.area ? clamp(1 - ((1 - o.solid) * (1 + o.white.area)) / o.white.area) ** 2 : 0);
  const like = (o, shape) => clamp(o.contrast / 40) * shape * clamp(o.white.score / 12) * clamp((o.white.area * o.white.clear) / 8) * Math.exp(-0.5 * (Math.hypot(o.at.x - x, o.at.y - y) / (0.75 * o.at.r)) ** 2) / (1 + (o.at.r / (0.15 * most)) ** 2);
  for (const c of found.sort((a, b) => b.score - a.score)) {
    if (list.some((d) => Math.abs(Math.log(c.r / d.c.r)) < 0.07 && Math.hypot(c.x - d.c.x, c.y - d.c.y) < 0.2 * c.r)) continue;
    const now = around(pixels, { x: x + c.x, y: y + c.y, r: c.r }, 200);
    if (!now) { list.push({ c, fit: 0 }); continue; }
    if (list.some((d) => d.now && Math.abs(d.now.at.r - now.at.r) < 0.02 * now.at.r && Math.hypot(d.now.at.x - now.at.x, d.now.at.y - now.at.y) < 0.03 * now.at.r)) continue;
    const shape = shapeOf(now);
    // All of it can be seen, or most of it, and there is no white in it. Otherwise it is the whole eye in front of the skin.
    const fit = like(now, shape) * clamp(now.iris.seen / 0.6) * (0.45 + 0.55 * now.iris.seen) * clamp(1.3 - 8 * whiteIn(now));
    list.push({ c, now, fit, shape, light: white(...now.iris.outer) });
  }
  // One can lie in the other: the pupil in the iris, or what is left of an iris beside a bright spot in it. The one with the whiter surroundings is meant,
  // and among those that are alike the one with more of an edge. Only where nothing is white, as in the eyes of a cat, it is the pupil.
  let best = null;
  const strongest = Math.max(1, ...list.map((o) => (o.fit > 0.1 ? o.now.contrast : 0)));
  for (const one of list) {
    if (!one.now) continue;
    const { at: a, iris } = one.now;
    const outer = list.filter(({ now: o, shape }) => o && o.at.r > 1.15 * a.r && o.at.r < 3.6 * a.r && Math.hypot(o.at.x - a.x, o.at.y - a.y) < 0.8 * o.at.r && o.white.clear > 13 && o.white.area > 0.4 && o.iris.seen > 0.25 && o.contrast > 25 && shape > 0.5);
    const lightest = Math.max(one.light, ...outer.map((o) => o.light));
    const fit = one.fit * (0.4 + 0.6 * clamp(one.now.contrast / strongest)) * clamp((one.light - lightest + 55) / 40, 0.1, 1) * (outer.some((o) => o.light > one.light - 10 && o.now.iris.seen * o.now.at.r > 1.2 * iris.seen * a.r) ? 0.4 : 1);
    if (!best || fit > best.fit) best = { ...one.now, fit };
  }
  // When only one side of it can be seen, it lies in a corner, or it is something else that was found. And what has no white around it can be the pupil alone,
  // in an iris that lies in a corner. Somebody clicks into an iris, so what doesn't hold the click can be a nose beside it.
  const dull = best && white(...best.iris.outer) < 45;
  const beside = best && Math.hypot(best.at.x - x, best.at.y - y) > best.at.r;
  if (!best || best.fit <= least || best.iris.seen < 0.55 || dull || beside) {
    const places = found.filter((c) => c.by === 'white' && c.r < 0.12 * most).slice(0, 6);
    let corners = [];
    // In a soft picture its edge is much wider, and then nothing is found at first.
    for (const blur of [1.1, 2.6]) if (!corners.length) corners = places.map((c) => inTheCorner(pixels, { x, y }, { x: x + c.x, y: y + c.y, r: c.r }, blur)).map((c) => c && cornerAround(pixels, c)).filter(Boolean);
    corners = corners.map((o) => ({ ...o, fit: like(o, shapeOf(o)) * clamp(o.corner.fills / 0.25) }));
    // Here too the one with the whiter surroundings is meant.
    const lightest = Math.max(...corners.filter((o) => o.fit > 0.3 * Math.max(...corners.map((q) => q.fit))).map((o) => white(...o.iris.outer)));
    const worth = (o) => o.fit * clamp((white(...o.iris.outer) - lightest + 55) / 40, 0.1, 1);
    const corner = corners.reduce((a, b) => (a && worth(a) >= worth(b) ? a : b), null);
    // When both have found the same one, its size is right, and where half of its edge can be seen, the usual way knows more about the lids.
    const same = best && corner && Math.hypot(best.at.x - corner.at.x, best.at.y - corner.at.y) < 0.25 * corner.at.r && Math.abs(Math.log(best.at.r / corner.at.r)) < 0.22;
    const whiter = dull && corner?.fit > 0.2 && white(...corner.iris.outer) > white(...best.iris.outer) + 40;
    if (corner && !(same && best.iris.seen > 0.49 && best.fit > least) && (whiter || corner.fit > (best?.fit ?? 0))) best = { ...(same ? corner : ofItsSize(pixels, corner)), fit: corner.fit };
  }
  return best && best.fit > least ? best : null;
}
// How much of what is inside of an iris is white, and whiter than what is around it. A bright spot is only a small part of it.
function whiteIn({ part, iris: e }) {
  const p = [0, 0, 0];
  const more = Math.max(55, white(...e.outer) + 15);
  const all = [0.3, 0.5, 0.7, 0.85].flatMap((q) => WAYS.map(([c, s]) => (white(...at(part, e.x + c * q * e.rx, e.y + s * q * e.ry, p)) > more ? q : 0))); // further out there is more of it
  return all.reduce((sum, v) => sum + v, 0) / (ANGLES * 2.35);
}
// The iris at a place, exactly, and the white around it. size: points on each side of the part that is looked at.
function around(pixels, { x, y, r }, size, half = FAR * r) {
  const k = size / 2 / half;
  const part = look(pixels, { x, y, half, size });
  const start = { x: size / 2, y: size / 2, r: r * k };
  let iris = closely(part, start);
  if (iris.seen < 0.2) return null;
  let area = whiteOf(part, iris);
  if (area.level < 1) return null;
  const shine = shining(area.inside, size, iris);
  if (shine) {
    iris = closely(part, start, shine.around);
    if (iris.seen < 0.2) return null;
    area = whiteOf(part, iris);
  }
  const [dx, dy] = [(iris.x - size / 2) / k, (iris.y - size / 2) / k];
  return { part, iris, white: area, shine: shine?.spots ?? [], k, contrast: Math.hypot(...iris.outer.map((v, i) => v - iris.inner[i])), solid: solid(area.inside, size, iris), at: { x: x + dx, y: y + dy, r: (iris.rx + iris.ry) / 2 / k } };
}


// ---------- The opening between the lids ----------
// From its middle it is looked for in every direction, from outside to inside: what comes first is the white, and then its edge is the lid. Or it is
// the iris, where that reaches a lid. There no white shows where the lid is, only that it isn't beyond the iris, and the line goes on as on both sides.
const WAYS_OUT = 160;
function openingOf({ part: { size }, iris: e, white: { inside: white_, off }, shine }) {
  // A bright spot that a lid cuts off shows where that lid is, too.
  const inside = Uint8Array.from(white_);
  for (const k of shine) if (Math.hypot(((k % size) + 0.5 - e.x) / e.rx, (((k / size) | 0) + 0.5 - e.y) / e.ry) < 1.3) inside[k] = 1;
  const inIris = (x, y, by = 1) => ((x - e.x) / (e.rx * by)) ** 2 + ((y - e.y) / (e.ry * by)) ** 2 < 1;
  // Its middle, and how long it is in its two directions, so that a narrow eye is looked at as evenly as a round one.
  let [n, mx, my, xx, yy, xy] = [0, 0, 0, 0, 0, 0];
  const each = (fn) => { for (let k = 0; k < inside.length; k += 1) { const [x, y] = [(k % size) + 0.5, ((k / size) | 0) + 0.5]; if (inside[k] || inIris(x, y)) fn(x, y); } };
  each((x, y) => { n += 1; mx += x; my += y; });
  [mx, my] = [mx / n, my / n];
  each((x, y) => { xx += (x - mx) ** 2 / n; yy += (y - my) ** 2 / n; xy += ((x - mx) * (y - my)) / n; });
  const [mean, apart] = [(xx + yy) / 2, Math.hypot((xx - yy) / 2, xy)];
  const [long, short] = [2 * Math.sqrt(mean + apart), 2 * Math.sqrt(Math.max(1, mean - apart))];
  const lies = 0.5 * Math.atan2(2 * xy, xx - yy);
  const [cs, sn] = [Math.cos(lies), Math.sin(lies)];
  const value = (list, x, y) => { const [i, j] = [Math.floor(x), Math.floor(y)]; return i < 0 || j < 0 || i >= size || j >= size ? null : list[j * size + i]; };
  const smoothOff = (x, y) => { const [fx, fy] = [clamp(x - 0.5, 0, size - 1.001), clamp(y - 0.5, 0, size - 1.001)]; const [i, j] = [Math.floor(fx), Math.floor(fy)]; const k = j * size + i; return mix(mix(off[k], off[k + 1], fx - i), mix(off[k + size], off[k + size + 1], fx - i), fy - j); };
  const line = [];
  for (let k = 0; k < WAYS_OUT; k += 1) {
    const [u, v] = [long * Math.cos((k / WAYS_OUT) * 2 * Math.PI), short * Math.sin((k / WAYS_OUT) * 2 * Math.PI)];
    const [ux, uy] = [cs * u - sn * v, sn * u + cs * v];
    const far = Math.hypot(ux, uy);
    const [dx, dy] = [ux / far, uy / far];
    let [q, first] = [size, null];
    for (; q > 0; q -= 0.5) { const [x, y] = [mx + dx * q, my + dy * q]; if (value(inside, x, y)) { first = 'white'; break; } if (inIris(x, y)) { first = 'iris'; break; } }
    // Between two points the edge is where the colour is half way to the one behind it.
    if (first === 'white') {
      const at_ = (o) => smoothOff(mx + dx * (q + o), my + dy * (q + o));
      const half = Math.min(60, Math.max(at_(1), at_(2), at_(3))) / 2;
      for (let o = -1; o < 3; o += 0.5) { const [a, b] = [at_(o), at_(o + 0.5)]; if (a < half && b >= half) { q += o + (0.5 * (half - a)) / Math.max(1e-6, b - a); break; } }
    }
    line.push({ x: mx + dx * q, y: my + dy * q, x0: mx, y0: my, dx, dy, known: first === 'white', most: q, far: q });
  }
  return line.filter((p) => p.known).length < 0.3 * WAYS_OUT ? null : { line, long, short, lies, middle: [mx, my] };
}
// What seems to be a narrow notch in the opening is a lash, a shadow or a reflection. A wide one is there, such as the lower lid of somebody who laughs.
function withoutNotches(line, wide, deep) {
  const known = line.filter((p) => p.known);
  const hull = hullOf(known.map((p) => [p.x, p.y]));
  const corner = new Set(hull.map(([x, y]) => `${x} ${y}`));
  const first = line.findIndex((p) => p.known && corner.has(`${p.x} ${p.y}`));
  if (first < 0) return;
  const n = line.length;
  for (let i = 0; i < n;) {
    const a = line[(first + i) % n];
    let k = i + 1;
    while (k < n && !corner.has(`${line[(first + k) % n].x} ${line[(first + k) % n].y}`)) k += 1;
    const b = line[(first + k) % n];
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    if (long > 0 && long < wide) for (let q = i + 1; q < k; q += 1) { const p = line[(first + q) % n]; if (Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / long > deep) p.known = false; }
    i = k;
  }
}
// Where the iris reaches a lid, no white shows where that lid is. But the iris itself is cut off there: outside is the colour of the lid, and inside
// something dark. How the lid looks, and how thick its line is, is seen beside the iris, where the white ends. guess: the line as it would go on by
// itself. seen: how much of the edge of the iris can be seen. point: how large one point of the picture is here.
function lidOverIris(part, line, guess, r, seen, point) {
  const n = line.length;
  const p = [0, 0, 0];
  const colour = (q, far) => at(part, line[q].x0 + line[q].dx * far, line[q].y0 + line[q].dy * far, p).slice();
  const apart = (u, v) => Math.hypot(0.8 * (u[0] - v[0]), u[1] - v[1], u[2] - v[2]);
  // Outwards from the end of the white: how thick the line is, and what comes after it.
  const beside = (q) => {
    const from = line[q].far;
    const row = [];
    for (let o = 0; o < 0.95 * r; o += 1) row.push(colour(q, from + o));
    const L = row.map((v) => v[0]);
    const calm = Math.max(2, 0.05 * r);
    let i = Math.round(0.03 * r) + 1;
    while (i + calm < L.length && L[Math.round(i + calm)] < L[i] - 2) i += 1; // it still gets darker
    if (i + calm >= L.length) return null;
    const first = row[Math.min(row.length - 1, Math.round(i + calm / 2))];
    for (let o = i; o < L.length; o += 1) {
      if (L[o] < first[0] - 10) break;
      if (L[o] < first[0] + 10) continue;
      let top = o;
      while (top + 1 < L.length && L[top + 1] > L[top] + 0.3) top += 1;
      const half = (first[0] + L[top]) / 2;
      let t = i;
      while (L[t] < half) t += 1;
      return { thick: t, lid: row[top] };
    }
    return { thick: 0, lid: first };
  };
  for (let i = 0; i < n; i += 1) {
    if (line[i].known || !line[(i + n - 1) % n].known) continue;
    let k = 1;
    while (k < n && !line[(i + k) % n].known) k += 1;
    if (k >= n) return;
    const side = (start, by) => { const found = []; for (let q = 0; q < 14 && found.length < 9; q += 1) { const at_ = (start + by * q + 2 * n) % n; if (!line[at_].known) break; const b = q > 1 && beside(at_); if (b) found.push(b); } return found.length > 2 ? { thick: middle(found.map((b) => b.thick)), lid: [0, 1, 2].map((c) => middle(found.map((b) => b.lid[c]))) } : null; };
    // Seen from both sides, and what fits better counts: in a corner of the eye the lines come so close to each other that they can't be told apart.
    let best = null;
    const wide = 0.1 * r;
    // It can be a bit further out than the iris was found, and much further when most of the iris is hidden, because then nobody knows yet how large it is.
    const beyond = (0.1 + 0.35 * clamp((0.62 - seen) / 0.12)) * r;
    const [low, steps] = [-0.6 * r, Math.ceil(1.2 * r) + 1];
    for (const model of [side(i - 1, -1), side(i + k, 1)]) {
      if (!model) continue;
      // For every direction and every place there: how much it looks like the lid outside, and unlike it inside.
      const rows = Array.from({ length: k }, (_, q) => {
        const me = (i + q) % n;
        const off = Array.from({ length: Math.ceil(steps + model.thick + 2 * wide) + 1 }, (__, u) => Math.min(22, apart(colour(me, guess[me] + low - wide + u), model.lid)));
        const sums = [0];
        for (const v of off) sums.push(sums.at(-1) + v);
        const mean = (from, to) => (sums[Math.round(to)] - sums[Math.round(from)]) / Math.max(1, Math.round(to) - Math.round(from));
        return Array.from({ length: steps }, (__, u) => (guess[me] + low + u > line[me].most + beyond ? -60 : mean(u + model.thick, u + model.thick + wide) - mean(u + model.thick + wide, u + model.thick + 2 * wide)));
      });
      // The best way through all of them that doesn't jump, from the known point on one side to the one on the other.
      const [start, reach, pull] = [Math.round(-low), Math.max(2, Math.round(0.08 * r)), 1.6 / (0.05 * r) ** 2];
      let sum = Array.from({ length: steps }, (_, u) => (u === start ? 0 : -1e9));
      const came = [];
      for (const row of rows) {
        const [next, from] = [new Array(steps).fill(-1e9), new Int16Array(steps)];
        for (let u = 0; u < steps; u += 1) { for (let w = Math.max(0, u - reach); w <= Math.min(steps - 1, u + reach); w += 1) { const v = sum[w] - pull * (u - w) ** 2; if (v > next[u]) { next[u] = v; from[u] = w; } } next[u] += row[u]; }
        sum = next;
        came.push(from);
      }
      let u = start;
      for (let w = Math.max(0, start - reach); w <= Math.min(steps - 1, start + reach); w += 1) if (sum[w] - pull * (w - start) ** 2 > sum[u] - pull * (u - start) ** 2) u = w;
      const score = sum[u] / k;
      if (score > Math.max(4, rows.reduce((v, row) => v + row[start], 0) / k + 0.7) && (!best || score > best.score)) { const way = []; for (let q = k - 1; q >= 0; q -= 1) { way.unshift(low + u); u = came[q][u]; } best = { score, way }; }
    }
    // A bit further out, so that nothing dark of the iris is left there when it looks elsewhere.
    if (best) for (let q = 0; q < k; q += 1) { const me = line[(i + q) % n]; const far = guess[(i + q) % n] + best.way[q] + 0.7 * point; Object.assign(me, { x: me.x0 + me.dx * far, y: me.y0 + me.dy * far, far, known: true }); }
    i += k;
  }
}
// In a corner of the eye the line goes around the iris: there it is where a rubber band around the white and most of the iris would be. And where a lid cuts
// off a part of the iris, it goes on over it as it was going beside it, so nothing of the line is above that.
function aroundIris(line, e) {
  const n = line.length;
  const r = Math.min(e.rx, e.ry);
  const start = line.findIndex((p, i) => p.known && !line[(i + 1) % n].known);
  if (start < 0) return;
  const hull = hullOf([...line.filter((p) => p.known).map((p) => [p.x, p.y]), ...WAYS.map(([c, s]) => [e.x + 0.8 * c * e.rx, e.y + 0.8 * s * e.ry])]);
  // How far it is along a ray to a line through two points, and where between them that is.
  const cross = (p, [ax, ay], [bx, by]) => {
    const [ux, uy] = [bx - ax, by - ay];
    const det = p.dx * uy - p.dy * ux;
    return Math.abs(det) < 1e-9 ? null : [((ax - p.x0) * uy - (ay - p.y0) * ux) / det, ((ax - p.x0) * p.dy - (ay - p.y0) * p.dx) / det];
  };
  // The straight line through what is known of a lid right beside the iris: through the middles of its two halves.
  const goingOn = (from, by) => {
    const list = [];
    for (let q = 0, far = 0; q < n / 3; q += 1) { const p = line[(from + by * q + n * 2) % n]; if (!p.known || p.guessed) break; if (q) far += Math.hypot(p.x - list.at(-1)[0], p.y - list.at(-1)[1]); if (q > 5 && far > 1.3 * r) break; list.push([p.x, p.y]); }
    if (list.length < 6) return null;
    const half = list.length >> 1;
    const mean = (l) => [0, 1].map((c) => l.reduce((sum, v) => sum + v[c], 0) / l.length);
    const [near, back] = [mean(list.slice(0, half)), mean(list.slice(-half))];
    return [near, [2 * near[0] - back[0], 2 * near[1] - back[1]]];
  };
  for (let i = 0; i < n;) {
    const a = (start + i) % n;
    if (!line[a].known || line[(a + 1) % n].known) { i += 1; continue; }
    let k = 1;
    while (!line[(a + k) % n].known) k += 1;
    const lids = [goingOn(a, -1), goingOn((a + k) % n, 1)].filter(Boolean);
    for (let q = 1; q < k; q += 1) {
      const p = line[(a + q) % n];
      let far = 0;
      hull.forEach((from, h) => { const hit = cross(p, from, hull[(h + 1) % hull.length]); if (hit && hit[1] >= 0 && hit[1] <= 1 && hit[0] > far) far = hit[0]; });
      for (const [near, next] of lids) { const hit = cross(p, near, next); if (hit && hit[0] > 0 && hit[1] > 0 && hit[0] < far) far = hit[0]; }
      Object.assign(p, { x: p.x0 + p.dx * far, y: p.y0 + p.dy * far, far, guessed: true });
    }
    i += k;
  }
  for (const p of line) if (p.guessed) p.known = true;
}
// Where an iris lies in a corner, the line of the opening goes around it, between its colours and what lies outside: the outline, and then the skin. How that
// looks from inside to outside is seen beside it, where the white ends. So this looks for the way around the corner that has the same all along. Also where a
// pupil is as dark as the outline: there it is the outer side of the outline that tells it. Several ways to begin with are tried, and the best one counts.
function aroundCorner(part, line, e, guesses) {
  const n = line.length;
  const r = Math.min(e.rx, e.ry);
  // The longest piece that isn't known.
  let [first, k] = [-1, 0];
  for (let i = 0; i < n; i += 1) { if (!line[i].known || line[(i + 1) % n].known) continue; let q = 1; while (q < n && !line[(i + q) % n].known) q += 1; if (q > k) [first, k] = [i, q]; }
  if (first < 0 || k < 6 || k >= n) return;
  const p = [0, 0, 0];
  const colour = (x, y) => [...at(part, x, y, p), between(part.seen, part.size, x, y)];
  const off = (u, v) => Math.hypot(0.8 * (u[0] - v[0]), u[1] - v[1], u[2] - v[2]);
  const [deep, high] = [1.1 * r, 0.55 * r]; // how far outside is compared, and how far away from the first guess the line can be
  const one = Math.max(1, r / 22);
  const OUT = Math.round(deep / one);
  const normal = (a, b) => { const [u, v] = [b[0] - a[0], b[1] - a[1]]; const long = Math.hypot(u, v) || 1e-6; return [v / long, -u / long]; };
  const place = (i) => { const q = line[(i + n * 2) % n]; return [q.x, q.y]; };
  // Along the line the inside lies on one side. Which one that is, the middle of the opening tells.
  const [a, b] = [first, first + k];
  const turned = (() => { const [c, d] = [place(a - 1), place(a)]; const o = normal(c, d); return o[0] * (d[0] - line[a].x0) + o[1] * (d[1] - line[a].y0) > 0 ? 1 : -1; })();
  const outward = (c, d) => normal(c, d).map((v) => v * turned);
  // What lies outside, beside the corner: for every distance the usual colour of some places.
  const beside = (from, by) => {
    const rows = [];
    for (let i = 1, far = 0; i < n / 3 && rows.length < 14; i += 1) {
      const [c, d, f] = [place(from + by * (i - 1)), place(from + by * i), place(from + by * (i + 1))];
      far += Math.hypot(d[0] - c[0], d[1] - c[1]);
      if (far > (rows.length > 4 ? 1.5 : 3) * r) break;
      if (far < 0.12 * r || [-1, 0, 1].some((o) => !line[(from + by * (i + o) + 2 * n) % n].known)) continue;
      const o = by > 0 ? outward(c, f) : outward(f, c);
      rows.push(Array.from({ length: OUT }, (_, q) => colour(d[0] + o[0] * (q + 0.5) * one, d[1] + o[1] * (q + 0.5) * one)));
    }
    if (rows.length < 3) return null;
    return Array.from({ length: OUT }, (_, q) => [0, 1, 2].map((c) => middle(rows.map((row) => row[q][c]))));
  };
  const sides = [beside(a, -1), beside(b, 1)];
  if (!sides[0] && !sides[1]) return;
  const [left, right] = [sides[0] ?? sides[1], sides[1] ?? sides[0]];
  // What lies inside: the white, and the colours of the iris behind that part of its edge that can be seen.
  const own = [e.outer];
  const inSight = e.seenAt.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
  const [cx, cy] = [Math.cos, Math.sin].map((f) => inSight.reduce((sum, i) => sum + f((i / AROUND) * 2 * Math.PI), 0));
  for (const i of inSight) {
    const [c, s] = [Math.cos((i / AROUND) * 2 * Math.PI), Math.sin((i / AROUND) * 2 * Math.PI)];
    const ahead = (c * cx + s * cy) / (Math.hypot(cx, cy) || 1); // 1 in the middle of what can be seen
    for (const q of [0.15, 0.3, 0.45, 0.62, 0.8]) if (q > 0.4 || ahead > 0.85) own.push(colour(e.x + c * q * e.rx, e.y + s * q * e.ry));
  }
  // Where a part of its edge can be seen there is iris on the one side and white on the other, so the line never goes through there.
  const open_ = e.seenAt.map((_, i) => [-2, -1, 0, 1, 2].filter((o) => e.seenAt[(i + o + AROUND) % AROUND]).length > 1);
  const through = (x, y) => {
    const [u, v] = [(x - e.x) / e.rx, (y - e.y) / e.ry];
    const d = Math.hypot(u, v);
    return d > 0.25 && d < 2.5 && open_[Math.round((Math.atan2(v, u) / (2 * Math.PI)) * AROUND + AROUND) % AROUND];
  };
  const inIt = (c, whiteToo) => (c[3] < 0.5 ? 24 : own.reduce((least, v, i) => (i || whiteToo ? Math.min(least, off(c, v)) : least), 24));
  const found = [];
  for (const guess of guesses) {
    // The guess in even steps, and the way outside at each of them.
    const raw = Array.from({ length: k + 1 }, (_, i) => guess[(a + i) % n]);
    const long = [0];
    for (let i = 1; i <= k; i += 1) long.push(long.at(-1) + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    const M = clamp(Math.round(long.at(-1) / (0.09 * r)), 12, 80);
    const every = long.at(-1) / M;
    const spots = Array.from({ length: M + 1 }, (_, i) => { const at_ = i * every; let q = 1; while (q < k && long[q] < at_) q += 1; const f = clamp((at_ - long[q - 1]) / Math.max(1e-6, long[q] - long[q - 1])); return [mix(raw[q - 1][0], raw[q][0], f), mix(raw[q - 1][1], raw[q][1], f)]; });
    const ways = spots.map((_, i) => { const [c, d] = [spots[Math.max(0, i - 2)], spots[Math.min(M, i + 2)]]; return outward(c, d); });
    const V = Math.round(high / one);
    const cost = spots.map(([x, y], i) => {
      const f = i / M;
      const row = Array.from({ length: 2 * V + 1 + OUT }, (_, q) => colour(x + ways[i][0] * (q - V + 0.5) * one, y + ways[i][1] * (q - V + 0.5) * one));
      const ins = [0];
      for (const c of row) ins.push(ins.at(-1) + inIt(c, Math.min(i, M - i) * every < 0.6 * r));
      // Beside a corner it can look like on the one side, like on the other, or like something between the two.
      const outs = [left, right, left.map((c, o) => [0, 1, 2].map((q) => mix(c[q], right[o][q], f)))];
      return Array.from({ length: 2 * V + 1 }, (_, v) => {
        let least = Infinity;
        for (const model of outs) {
          let sum = 0;
          for (let o = 0; o < OUT; o += 1) sum += (row[v + o][3] < 0.5 ? 0 : Math.min(24, off(row[v + o], model[o]))) * clamp(1.3 - (o * one) / r, 0.2, 1);
          least = Math.min(least, sum);
        }
        const [px, py] = [x + ways[i][0] * (v - V) * one, y + ways[i][1] * (v - V) * one];
        return (ins[v] + least + 2 * V - v + (through(px, py) ? 100 * OUT : 0)) * one;
      });
    });
    const pull = (d) => 150 * (d * one / every) ** 2 * every;
    const reach = Math.max(1, Math.ceil((0.9 * every) / one));
    let sum = cost[0].map((_, v) => (v === V ? 0 : 1e9));
    const came = [];
    for (let i = 1; i <= M; i += 1) {
      const [next, from] = [new Array(2 * V + 1).fill(1e12), new Int16Array(2 * V + 1)];
      for (let v = 0; v <= 2 * V; v += 1) { for (let w = Math.max(0, v - reach); w <= Math.min(2 * V, v + reach); w += 1) { const t = sum[w] + pull(v - w); if (t < next[v]) { next[v] = t; from[v] = w; } } next[v] += i < M ? cost[i][v] * every : 0; }
      sum = next;
      came.push(from);
    }
    const way = new Array(M + 1).fill(V);
    for (let i = M; i > 0; i -= 1) way[i - 1] = came[i - 1][way[i]];
    found.push(Object.assign(spots.map(([x, y], i) => [x + ways[i][0] * (way[i] - V) * one, y + ways[i][1] * (way[i] - V) * one]), { score: sum[V] / long.at(-1) }));
  }
  // Which of them is right is told by all points around the corner together. Each one lies inside, and has a colour of the eye, or it lies outside. There it looks
  // like what is so far outside beside the corner, further out like the skin, and where there is no picture any more the outline has to be over.
  const rest = Array.from({ length: n - k - 1 }, (_, i) => place(b + 1 + i));
  const rings = found.map((way) => [...way, ...rest]);
  const usual = (from, to) => [0, 1, 2].map((c) => middle([...left.slice(from, to), ...right.slice(from, to)].map((v) => v[c])));
  const [dark, skin] = [usual(0, Math.max(2, Math.round(OUT / 12))), usual(-3)];
  let thick = 0; // of the outline
  if (off(skin, dark) > 14) while (thick < OUT && off(left[thick], dark) + off(right[thick], dark) < off(left[thick], skin) + off(right[thick], skin)) thick += 1;
  const [xs, ys] = [0, 1].map((c) => found.flat().map((v) => v[c]));
  const [x0, y0, x1, y1] = [Math.min(...xs) - deep, Math.min(...ys) - deep, Math.max(...xs) + deep, Math.max(...ys) + deep];
  const every = Math.max(one, Math.sqrt(((x1 - x0) * (y1 - y0)) / 6000));
  const wrong = rings.map(() => 0);
  for (let y = y0; y <= y1; y += every) for (let x = x0; x <= x1; x += every) {
    const outs = rings.map((ring) => -depthIn(ring, x, y));
    if (Math.min(...outs) > deep || Math.max(...outs) < -deep) continue;
    const c = colour(x, y);
    outs.forEach((o, i) => {
      if (o <= 0) { wrong[i] += through(x, y) ? 0 : inIt(c, true); return; }
      const near = clamp(1.6 - (2 * o) / r);
      const at_ = Math.min(OUT - 1, Math.floor(o / one));
      wrong[i] += c[3] < 0.5 ? (at_ < thick ? 24 * near : 0) : mix(Math.min(10, off(c, skin)), Math.min(24, off(c, left[at_]), off(c, right[at_])), near);
    });
  }
  const total = found.map((way, i) => (wrong[i] * every ** 2) / r ** 2 + (1.5 * way.score) / r);
  const nearest = found[total.indexOf(Math.min(...total))];
  if (!nearest) return;
  const { spots, further } = insideOfInk(nearest, { colour, off, rest, own, e, one, r, skin, middle: [line[a].x0, line[a].y0], outside: [left, right] });
  const put = (i, [x, y]) => Object.assign(line[(i + n) % n], { x, y, known: true, far: Math.hypot(x - line[a].x0, y - line[a].y0) });
  // Back into as many points as there were.
  for (let i = 1; i < k; i += 1) { const f = (i / k) * (spots.length - 1); const q = Math.min(spots.length - 2, Math.floor(f)); put(a + i, [mix(spots[q][0], spots[q + 1][0], f - q), mix(spots[q][1], spots[q + 1][1], f - q)]); }
  // The known line right beside it can be too far in, where the soft edge of the pupil lies over that of the outline.
  for (const [from, by] of [[a, -1], [b, 1]]) for (let q = 0; q < n / 8; q += 1) {
    const i = (from + by * q + n) % n;
    if (!line[i].known || Math.hypot(line[i].x - place(from)[0], line[i].y - place(from)[1]) > 0.4 * r) break;
    put(i, further([line[i].x, line[i].y]));
  }
}
// Around a corner the line can have been found anywhere in the outline: the pupil is as dark as that, so nothing tells how far in it begins. But everything that
// has a colour of the eye and can be reached from the edge of the iris without crossing the outline lies inside, and nothing else does. So the line goes where a
// rubber band around all of that would be. Where the pupil touches the outline there is nothing of it close by. There the outline is as thick as it is beside
// that place, and the line doesn't go further out than straight on from both sides.
// own: colours of the eye, the white first. outside: what lies outside beside the corner, from the line on. rest: the line away from the corner, on from its end.
// Gives the places back where the line goes, and further(p), which moves one that was found right beside them out to the rubber band, a little at most.
const EDGE = 0.4; // from where on it is the outline, from 0, a colour of the eye, to 1, that of the outline
function insideOfInk(spots, { colour, off, rest, own, e, one, r, skin, middle: [mx, my], outside }) {
  const asIs = { spots, further: (p) => p };
  const ink = outside.map((row) => { let least = row[0]; for (const c of row) { if (c[0] > least[0] + 4) break; if (c[0] < least[0]) least = c; } return least; }).reduce((a, b) => (b[0] < a[0] ? b : a));
  const [white_, ...others] = own;
  // Only an outline that is darker than all of it tells something.
  if (white_[0] - ink[0] < 35 || skin[0] - ink[0] < 14) return asIs;
  const edge = (by) => e.seenAt.flatMap((is, i) => (is ? [[e.x + Math.cos((i / AROUND) * 2 * Math.PI) * by * e.rx, e.y + Math.sin((i / AROUND) * 2 * Math.PI) * by * e.ry]] : []));
  // Many have only a black dot there, or an iris that is as dark as the outline. Then the white alone tells it.
  const usual = others.filter((c) => off(c, ink) > 15);
  const rim = edge(0.8);
  if (!rim.length) return asIs;
  const outer = middles(rim.map((p) => colour(...p)));
  const dot = usual.length < 3 || off(outer, ink) < 0.3 * off(white_, ink) || outer[0] < ink[0];
  if (!dot && off(middles(usual), ink) < 20) return asIs;
  const irises = dot ? [] : usual.filter((c) => off(c, ink) > 0.75 * off(middles(usual), ink));
  const apart = Math.min(off(skin, white_), ...irises.map((c) => off(skin, c))) > 20; // whether the skin looks like nothing in the eye
  const inked = (x, y) => {
    const c = colour(x, y);
    if (c[3] < 0.5) return 1;
    const near = Math.hypot((x - e.x) / e.rx, (y - e.y) / e.ry) < 1.3 ? irises.reduce((n, w) => Math.min(n, off(c, w)), Infinity) : Infinity;
    const [eye, dark] = [Math.min(near, off(c, white_)), off(c, ink)];
    return apart && off(c, skin) < eye ? 1 : eye / Math.max(1e-6, eye + dark);
  };
  if (!dot && rim.filter((p) => inked(...p) >= EDGE).length > 0.2 * rim.length) return asIs;
  // What can be reached, point by point.
  const [xs, ys] = [0, 1].map((q) => [...spots.map((v) => v[q]), [e.x, e.y][q] - 1.4 * r, [e.x, e.y][q] + 1.4 * r]);
  const [x0, y0] = [Math.min(...xs) - 0.9 * r, Math.min(...ys) - 0.9 * r];
  const size = Math.ceil((Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0) + 0.9 * r) / one);
  const seen = new Uint8Array(size * size);
  const place = (k) => [x0 + ((k % size) + 0.5) * one, y0 + (Math.floor(k / size) + 0.5) * one];
  const next = [];
  const look_ = (i, j) => { if (i < 0 || j < 0 || i >= size || j >= size || seen[j * size + i]) return; const k = j * size + i; seen[k] = inked(...place(k)) < EDGE ? 1 : 2; if (seen[k] === 1) next.push(k); };
  const ring = [...spots, ...rest];
  for (const [x, y] of [...(dot ? [] : rim), ...edge(1.2)]) if (depthIn(ring, x, y) > 0.05 * r) look_(Math.floor((x - x0) / one), Math.floor((y - y0) / one));
  const inside = [];
  while (next.length) {
    const k = next.pop();
    const p = place(k);
    // There is a gap in the outline, and it goes on and on outside.
    if (depthIn(ring, ...p) < -0.35 * r) return asIs;
    inside.push(p);
    const [i, j] = [k % size, Math.floor(k / size)];
    look_(i + 1, j); look_(i - 1, j); look_(i, j + 1); look_(i, j - 1);
  }
  const hull = hullOf([...inside, ...rest, spots[0], spots.at(-1)]);
  // What lies beyond the outline: all that can be reached from outside without crossing it. The soft edge of what was reached gets darker and darker, that isn't it.
  const [beyond, least, half] = [new Float32Array(size * size).fill(1e6), new Float32Array(size * size), off(skin, ink) / 2];
  const unlike = (k) => { const c = colour(...place(k)); return c[3] < 0.5 ? 100 : off(c, ink); };
  const from = (list, take) => { const all = [...list]; while (all.length) { const k = all.pop(); const [i, j] = [k % size, Math.floor(k / size)]; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (i + u >= 0 && j + v >= 0 && i + u < size && j + v < size && take(k + u + v * size, k)) all.push(k + u + v * size); } };
  const reached = Array.from(seen.keys()).filter((k) => seen[k] === 1);
  for (const k of reached) least[k] = unlike(k);
  from(reached, (k, before) => { if (least[k]) return false; const v = unlike(k); if (v <= half || v > least[before] + 3) return false; least[k] = Math.min(v, least[before]); return true; });
  const come = (k) => { if (!beyond[k] || least[k] || unlike(k) <= half) return false; beyond[k] = 0; return true; };
  from(Array.from({ length: size }, (_, q) => [q, q * size, (size - 1) * size + q, q * size + size - 1]).flat().filter(come), come);
  for (const [first, by] of [[0, 1], [beyond.length - 1, -1]]) for (let k = first; k >= 0 && k < beyond.length; k += by) {
    const [i, j] = [k % size, Math.floor(k / size)];
    for (const [u, v] of [[-by, 0], [0, -by], [-by, -by], [by, -by]]) if (i + u >= 0 && i + u < size && j + v >= 0 && j + v < size) beyond[k] = Math.min(beyond[k], beyond[k + u + v * size] + Math.hypot(u, v));
  }
  const left = (x, y) => one * between(beyond, size, (x - x0) / one, (y - y0) / one);
  // Where a ray from the middle of the opening comes to a line through two points. part: only between them.
  const reach = ([dx, dy], [ax, ay], [bx, by], part = false) => {
    const [u, v] = [bx - ax, by - ay];
    const det = dx * v - dy * u;
    if (Math.abs(det) < 1e-9) return Infinity;
    const [t, w] = [((ax - mx) * v - (ay - my) * u) / det, ((ax - mx) * dy - (ay - my) * dx) / det];
    return t > 0 && (!part || (w >= -1e-6 && w <= 1 + 1e-6)) ? t : Infinity;
  };
  const M = spots.length - 1;
  // How far a place is from the middle, how far the rubber band, and whether there is a colour of the eye right inside of it.
  const rayTo = ([x, y]) => {
    const far = Math.hypot(x - mx, y - my) || 1e-6;
    const way = [(x - mx) / far, (y - my) / far];
    const hits = hull.map((a, h) => reach(way, a, hull[(h + 1) % hull.length], true)).filter((t) => t < Infinity);
    const band = hits.length ? Math.max(...hits) : 0;
    return { far, way, band, ok: [0.05, 0.1].some((q) => inked(mx + way[0] * (band - q * r), my + way[1] * (band - q * r)) < EDGE) };
  };
  const rays = spots.map(rayTo);
  if (rays.some(({ band }) => !band)) return asIs;
  for (const i of [0, M]) rays[i].ok = true;
  const points = rays.map(({ band, way: [u, v] }) => [mx + u * band, my + v * band]);
  // Right beside the pupil the iris is only a narrow wedge, and its colour isn't its own.
  const ok = rays.map((ray, i) => ray.ok && (i === 0 || i === M || ![-1, 1].some((d) => !rays[i + d].ok && !rays[clamp(i + 2 * d, 0, M)].ok)));
  // What is known on one side of a gap, the nearest first: the straight line that goes on from there, and how thick the outline is.
  const beside = (list) => {
    const long = [0];
    for (let q = 1; q < list.length; q += 1) long.push(long.at(-1) + Math.hypot(list[q][0] - list[q - 1][0], list[q][1] - list[q - 1][1]));
    const near = list.filter((_, q) => long[q] >= 0.3 * r && long[q] <= 1.2 * r); // not right beside it, there two soft edges lie over each other
    const half = near.length >> 1;
    const mean = (l) => [0, 1].map((c) => l.reduce((sum, v) => sum + v[c], 0) / l.length);
    const thick = list.filter(([x, y], q) => long[q] >= 0.1 * r && long[q] <= 1.2 * r && [x - x0, y - y0].every((v) => v > one && v < (size - 1) * one)).map((p) => left(...p)).filter((v) => v < 1e4);
    return { on: half > 1 ? [mean(near.slice(half)), mean(near.slice(0, half))] : null, thick: thick.length > 2 ? middle(thick) : Infinity };
  };
  let gap = null;
  const further = (p) => { const { far, way, band, ok } = rayTo(p); const to = ok ? clamp(band, far, far + 0.15 * r) : far; return [mx + way[0] * to, my + way[1] * to]; };
  return { further, spots: points.map((p, i) => {
    if (ok[i]) return p;
    if (ok[i - 1]) {
      let b = i;
      while (!ok[b]) b += 1;
      gap = [[...rest, ...points.slice(0, i).filter((_, q) => ok[q])].reverse(), [...points.slice(b).filter((_, q) => ok[b + q]), ...rest]].map(beside);
    }
    const { far, way, band } = rays[i];
    const thick = Math.min(...gap.map((v) => v.thick));
    const most = Math.min(far + (thick < Infinity ? 0.15 * r : 0), ...gap.map(({ on }) => (on ? reach(way, ...on) : Infinity)));
    let to = band;
    while (to < most && (thick === Infinity || left(mx + way[0] * to, my + way[1] * to) > thick)) to += one / 4;
    return [mx + way[0] * to, my + way[1] * to];
  }) };
}
// Draws the line on where it isn't known: a curve that leaves the known part on one side as it was going, and arrives in the same way on the other. r: how
// far back it is looked at how it was going. most: it doesn't go further out than that, because then white would be seen.
function drawnOn(line, r) {
  const n = line.length;
  const start = line.findIndex((p, i) => p.known && !line[(i + 1) % n].known);
  if (start < 0) return;
  for (let i = 0; i < n;) {
    const a = (start + i) % n;
    if (!line[a].known || line[(a + 1) % n].known) { i += 1; continue; }
    let k = 1;
    while (!line[(a + k) % n].known) k += 1;
    const b = (a + k) % n;
    // How it was going there: from the known points of the last bit.
    const going = (from, by) => {
      const list = [];
      for (let q = 0, far = 0; q < n / 4; q += 1) { const p = line[(from + by * q + n * 2) % n]; if (!p.known) break; if (q) far += Math.hypot(p.x - list.at(-1).x, p.y - list.at(-1).y); if (q > 2 && far > r) break; list.push(p); }
      if (list.length < 2) return null;
      let [sx, sy, w] = [0, 0, 0];
      for (let q = 1; q < list.length; q += 1) { const share_ = 1 / q; sx += (list[q].x - list[0].x) * share_; sy += (list[q].y - list[0].y) * share_; w += share_; }
      const long = Math.hypot(sx, sy);
      return w && long ? [-sx / long, -sy / long] : null;
    };
    const [p0, p3] = [line[a], line[b]];
    const [cx, cy] = [p3.x - p0.x, p3.y - p0.y];
    const chord = Math.hypot(cx, cy) || 1e-6;
    const along = Math.atan2(cy, cx);
    const off = (v, by) => { if (!v) return 0; let d = Math.atan2(v[1], v[0]) - along; d = Math.atan2(Math.sin(d), Math.cos(d)); return clamp(d * by, -1.4, 1.4); };
    let [one, two] = [off(going(a, -1), 1), off(going(b, 1)?.map((v) => -v), 1)];
    // Both sides bend it the same way. When only one does, it is the noise of the other.
    if (one * two > 0) [one, two] = [0, 0];
    const curve = (much) => {
      const [f, g] = [one * much, two * much];
      const handle = (q) => chord / (3 * Math.cos(q / 2) ** 2);
      const p1 = [p0.x + Math.cos(along + f) * handle(f), p0.y + Math.sin(along + f) * handle(f)];
      const p2 = [p3.x - Math.cos(along + g) * handle(g), p3.y - Math.sin(along + g) * handle(g)];
      return (t) => { const m = 1 - t; const w = [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t]; return [w[0] * p0.x + w[1] * p1[0] + w[2] * p2[0] + w[3] * p3.x, w[0] * p0.y + w[1] * p1[1] + w[2] * p2[1] + w[3] * p3.y]; };
    };
    const beyond = (much) => {
      const at_ = curve(much);
      let worst = 0;
      for (let q = 1; q < k; q += 1) { const p = line[(a + q) % n]; const [x, y] = at_(q / k); const [ox, oy] = [x - (p.x - p.dx * p.most), y - (p.y - p.dy * p.most)]; worst = Math.max(worst, Math.hypot(ox, oy) - p.most); }
      return worst;
    };
    let much = 1;
    while (much > 0.05 && p0.most !== undefined && beyond(much) > 0.06 * r) much -= 0.1;
    const at_ = curve(Math.max(0, much));
    for (let q = 1; q < k; q += 1) { const p = line[(a + q) % n]; [p.x, p.y] = at_(q / k); p.drawn = true; }
    i += k;
  }
}
// The iris once more, now that the lids are known. What a lid covers doesn't count, and what can be seen of it further up does, so that also the half of
// it that nobody sees is round. ring: the line around the opening.
function irisIn(part, e, ring) {
  const p = [0, 0, 0];
  const way = e.outer.map((v, c) => v - e.inner[c]);
  const long = way.reduce((n, v) => n + v * v, 0) || 1;
  const whiteness = (x, y) => { at(part, x, y, p); return ((p[0] - e.inner[0]) * way[0] + (p[1] - e.inner[1]) * way[1] + (p[2] - e.inner[2]) * way[2]) / long; };
  const within = (x, y) => depthIn(ring, x, y);
  const r = Math.min(e.rx, e.ry);
  // All of it can be seen, so it is known already.
  if (WAYS.filter(([c, s]) => within(e.x + c * e.rx, e.y + s * e.ry) < 0.05 * r).length < 0.15 * ANGLES) return e;
  let now = e;
  let [first, last] = [null, null];
  for (let round = 0; round < 3; round += 1) {
    const points = [];
    for (let k = 0; k < 64; k += 1) {
      const [c, s] = [Math.cos((k / 64) * 2 * Math.PI), Math.sin((k / 64) * 2 * Math.PI)];
      const step = 0.03 * r;
      let found = null;
      // From outside to inside, where the white ends. Beside a lid there is no telling whether it is the iris that ends or the lid that begins.
      for (let far = 1.9 * r; far > 0.4 * r; far -= step) {
        const [a, b] = [whiteness(now.x + c * (far - step), now.y + s * (far - step)), whiteness(now.x + c * far, now.y + s * far)];
        if (a >= 0.5 || b < 0.5 || whiteness(now.x + c * (far + 0.12 * r), now.y + s * (far + 0.12 * r)) < 0.75 || whiteness(now.x + c * (far - 0.16 * r), now.y + s * (far - 0.16 * r)) > 0.4) continue;
        const exact = far - step + (step * (0.5 - a)) / (b - a);
        const at_ = [now.x + c * exact, now.y + s * exact];
        if (within(...at_) < 0.1 * r) continue;
        found = at_;
        break;
      }
      if (found) points.push(found);
    }
    if (points.length < 10) return e;
    const off = (q) => points.reduce((sum, [x, y]) => sum + Math.abs(Math.hypot((x - q.x) / q.rx, (y - q.y) / q.ry) - 1), 0) / points.length;
    first ??= off(e);
    now = { ...e, ...ellipse(points, now, 1) };
    last = off(now);
  }
  // Only when it fits far better than before. Otherwise it was right, and a bright spot at its edge has misled this.
  return last < 0.45 * first ? now : e;
}
// The iris in a corner once more, now that the opening is known: everything in there that isn't white has to be in it, and nothing that is. That says far more
// about how large it is than the short piece of its edge alone. Seen from the side it is mostly a bit higher than wide. short: half as high as the opening is.
// soft_: how wide the sharpest edge is in this picture.
function irisInOpening(part, e, ring, short, soft_) {
  const r = Math.min(e.rx, e.ry);
  const p = [0, 0, 0];
  const from = (x, y) => { at(part, x, y, p); return Math.hypot(0.75 * (p[0] - e.outer[0]), p[1] - e.outer[1], p[2] - e.outer[2]); };
  // Where its edge can be seen, and how far its colours are from the white behind that.
  const ways = e.seenAt.map((seen, i) => (seen ? [Math.cos((i / AROUND) * 2 * Math.PI), Math.sin((i / AROUND) * 2 * Math.PI)] : null)).filter(Boolean);
  const [sx, sy] = [0, 1].map((q) => ways.reduce((sum, v) => sum + v[q], 0));
  const far = Math.hypot(sx, sy) || 1;
  const [ux, uy] = [sx / far, sy / far];
  const own = middle(ways.map(([c, s]) => from(e.x + c * 0.6 * e.rx, e.y + s * 0.6 * e.ry)));
  if (own < 15) return e;
  const [xs, ys] = [0, 1].map((q) => ring.map((v) => v[q]));
  const [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const every = Math.max(1, Math.sqrt(((x1 - x0) * (y1 - y0)) / 2500));
  const all = [];
  for (let y = y0; y <= y1; y += every) for (let x = x0; x <= x1; x += every) { const deep = depthIn(ring, x, y); if (deep > 0) all.push([x, y, clamp((from(x, y) / own) * 2 - 0.5), deep]); }
  // Right beside the line a point is a bit of the outline. How far that goes is seen where there is certainly no iris.
  const rest = all.filter(([x, y]) => Math.hypot(x - e.x, y - e.y) > 2 * r);
  let clear = 3 * soft_;
  for (; clear > 0.7 * soft_; clear -= 0.2 * soft_) { const row = rest.filter((v) => v[3] > clear - 0.2 * soft_ && v[3] <= clear); if (row.length && row.reduce((sum, v) => sum + v[2], 0) / row.length > 0.12) break; }
  const spots = all.map(([x, y, much, deep]) => [x, y, much, clamp((deep - clear) / (0.6 * soft_))]).filter((v) => v[3] > 0);
  if (spots.length < 60) return e;
  // What is wrong with an iris, in parts of how large it was found, and how unusual it would be.
  const area = (Math.PI * r * r) / every ** 2;
  const wide = Math.max(0.05 * r, 0.6 * soft_);
  const cost = (q) => {
    let sum = 0;
    for (const [x, y, much, sure] of spots) sum += sure * Math.abs(clamp(0.5 + (q.r - Math.hypot(x - q.x, (y - q.y) / q.tall)) / (2 * wide)) - much);
    return sum / area + 0.05 * Math.log(q.r / (0.66 * short)) ** 2 + 0.6 * (q.tall - 1.12) ** 2;
  };
  const most = Math.max(1.1 * r, Math.min(2 * r, 1.25 * short));
  // Every number a bit to both sides, and also larger while the edge that can be seen stays where it is.
  const steps = [[1, 0, 0, 0], [-1, 0, 0, 0], [0, 1, 0, 0], [0, -1, 0, 0], [0, 0, 1, 0], [0, 0, -1, 0], [-ux, -uy, 1, 0], [ux, uy, -1, 0], [0, 0, 0, 1], [0, 0, 0, -1]];
  let best = null;
  for (const by of [0.8, 1, 1.25, 1.55]) {
    if (by * r > most) continue;
    let now = { x: e.x - ux * (by - 1) * r, y: e.y - uy * (by - 1) * r, r: by * r, tall: 1.12 };
    now.cost = cost(now);
    for (let step = 0.16 * r; step > 0.015 * r; step /= 2) for (let n = 0; n < 12; n += 1) {
      let better = now;
      for (const [dx, dy, dr, dt] of steps) {
        const q = { x: now.x + dx * step, y: now.y + dy * step, r: now.r + dr * step, tall: now.tall + (dt * step) / r };
        if (q.r < 0.5 * r || q.r > most || q.tall < 0.9 || q.tall > 1.45) continue;
        q.cost = cost(q);
        if (q.cost < better.cost) better = q;
      }
      if (better === now) break;
      now = better;
    }
    if (!best || now.cost < best.cost) best = now;
  }
  return { ...e, x: best.x, y: best.y, rx: best.r, ry: best.r * best.tall };
}
// How far a point is inside of a line around something: less than nothing outside.
function depthIn(ring, x, y) {
  let [odd, near] = [false, Infinity];
  for (let i = 0, k = ring.length - 1; i < ring.length; k = i, i += 1) {
    const [[ax, ay], [bx, by]] = [ring[i], ring[k]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
    const [ux, uy] = [bx - ax, by - ay];
    const g = clamp(((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1));
    near = Math.min(near, (x - ax - g * ux) ** 2 + (y - ay - g * uy) ** 2);
  }
  return odd ? Math.sqrt(near) : -Math.sqrt(near);
}
// A line with as few points as it needs: none of the others is further away from it than off.
function fewer(points, off) {
  const keep = new Set([0, points.length - 1]);
  const between = (a, b) => {
    const [ax, ay] = points[a];
    const [bx, by] = points[b];
    const long = Math.hypot(bx - ax, by - ay) || 1e-9;
    let [worst, where] = [off, -1];
    for (let i = a + 1; i < b; i += 1) { const [x, y] = points[i]; const d = Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / long; if (d > worst) [worst, where] = [d, i]; }
    if (where < 0) return;
    keep.add(where); between(a, where); between(where, b);
  };
  between(0, points.length - 1);
  return [...keep].sort((a, b) => a - b).map((i) => points[i]);
}

// The eye in numbers that fit the picture at any size: x and y are parts of the picture, everything else is in heights of it, seen from the middle of
// the iris. edge: the line around the opening, from its left corner over the upper lid to the right one (the point with the number right), and back.
function eyeFrom(pixels, now) {
  const { iris: e, k, at: at_ } = now;
  const found = openingOf(now);
  if (!found) return null;
  const { line, long, short, lies } = found;
  const r = Math.min(e.rx, e.ry);
  withoutNotches(line, 1.3 * r, 0.04 * r);
  // In a corner the white ends at the iris on one side, and that is not where the lid is.
  if (now.corner) for (const p of line) if (p.known && Math.hypot(p.x - e.x, p.y - e.y) < 1.25 * r) Object.assign(p, { known: false, most: p.most + 0.35 * r });
  const guess = line.map((p) => ({ ...p }));
  drawnOn(guess, 0.6 * r);
  if (now.corner) {
    // How large it is can't be told well from a short piece of its edge, so a larger one with the same edge is tried too.
    const [cx, cy] = e.seenAt.reduce(([u, v], seen, i) => (seen ? [u + Math.cos((i / AROUND) * 2 * Math.PI), v + Math.sin((i / AROUND) * 2 * Math.PI)] : [u, v]), [0, 0]);
    const far = Math.hypot(cx, cy) || 1;
    const others = [1, 1.6].map((by) => { const other = line.map((p) => ({ ...p })); aroundIris(other, { ...e, x: e.x - (cx / far) * (by - 1) * e.rx, y: e.y - (cy / far) * (by - 1) * e.ry, rx: by * e.rx, ry: by * e.ry }); return other; });
    aroundCorner(now.part, line, e, [guess, ...others].map((list) => list.map((p) => [p.x, p.y])));
  }
  lidOverIris(now.part, line, guess.map((p) => Math.hypot(p.x - p.x0, p.y - p.y0)), r, e.seen, k);
  drawnOn(line, 0.6 * r);
  // The noise of single points of the picture, but no corners.
  let calm = line.map((p) => [p.x, p.y]);
  const every = calm.reduce((sum, [x, y], i) => { const [u, v] = calm[(i + 1) % calm.length]; return sum + Math.hypot(u - x, v - y); }, 0) / calm.length;
  for (let n = Math.round(clamp(2 * ((1.5 * k) / every) ** 2, 1, 40)); n > 0; n -= 1) calm = calm.map((p, i) => { const [a, b] = [calm.at(i - 1), calm[(i + 1) % calm.length]]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
  // What a lid covers of the iris is known now, too.
  const better = now.corner ? irisInOpening(now.part, e, calm, short, 1.1 * k) : irisIn(now.part, e, calm);
  // Its corners: where it ends along its own direction. A round one has none, and then left and right are left and right.
  const turn = long / short > 1.2 && Math.abs(Math.cos(lies)) > 0.7 ? lies : 0;
  const [cs, sn] = [Math.cos(turn), Math.sin(turn)].map((v) => v * (Math.cos(turn) < 0 ? -1 : 1));
  const along = calm.map(([x, y]) => x * cs + y * sn);
  const [left, right] = [along.indexOf(Math.min(...along)), along.indexOf(Math.max(...along))];
  const from = [...calm.slice(left), ...calm.slice(0, left)];
  // Clockwise in the picture, so the upper lid comes first.
  const area = from.reduce((sum, [x, y], i) => { const [u, v] = from[(i + 1) % from.length]; return sum + x * v - u * y; }, 0);
  const ring = area > 0 ? from : [from[0], ...from.slice(1).reverse()];
  const last = area > 0 ? (right - left + from.length) % from.length : (left - right + from.length) % from.length;
  const upper = fewer(ring.slice(0, last + 1), 0.22);
  const lower = fewer([...ring.slice(last), ring[0]], 0.22);
  const by = (v) => Math.round((v / k / pixels.height) * 1e5) / 1e5;
  return {
    x: Math.round(((at_.x + (better.x - e.x) / k) / pixels.width) * 1e5) / 1e5, y: Math.round(((at_.y + (better.y - e.y) / k) / pixels.height) * 1e5) / 1e5, rx: by(better.rx), ry: by(better.ry),
    edge: [...upper, ...lower.slice(1, -1)].map(([x, y]) => [by(x - better.x), by(y - better.y)]), right: upper.length - 1,
  };
}
// How much of an iris lies in the opening.
function shareInside({ edge, rx, ry }) {
  const on = [0.2, 0.5, 0.8].flatMap((q) => WAYS.map(([c, s]) => [c * q * rx, s * q * ry, q]));
  const inIt = (x, y) => edge.reduce((odd, [ax, ay], i) => { const [bx, by] = edge.at(i - 1); return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd; }, false);
  return on.reduce((sum, [x, y, q]) => sum + (inIt(x, y) ? q : 0), 0) / on.reduce((sum, v) => sum + v[2], 0);
}
// Finds the eye that somebody has clicked on. x, y: parts of the picture. Gives it in numbers, or null when there is none to be seen.
export function findEye(pixels, x, y) {
  let first = lookAround(pixels, x * pixels.width, y * pixels.height, 0.02);
  if (!first) return null;
  // Somebody has clicked beside its middle. Seen from there it is clearer what it is.
  if (Math.hypot(first.at.x - x * pixels.width, first.at.y - y * pixels.height) > 0.3 * first.at.r) { const again = lookAround(pixels, first.at.x, first.at.y); if (again && again.fit > 0.8 * first.fit) first = again; }
  if (first.fit <= 0.1) return null;
  // Once more, and closer: as much of the picture as the eye takes up, but not more points than it really has.
  const { size } = first.part;
  let far = 0;
  first.white.inside.forEach((v, i) => { if (v) far = Math.max(far, Math.abs((i % size) + 0.5 - first.iris.x), Math.abs(((i / size) | 0) + 0.5 - first.iris.y)); });
  const half = Math.max(12, (1.25 * Math.max(far, first.iris.rx * 1.6, first.iris.ry * 1.6)) / first.k + 3);
  const points = Math.round(clamp(half * 5, 160, 400));
  const now = (first.corner ? cornerAround(pixels, first.corner, points, half) : around(pixels, first.at, points, half)) ?? first;
  let eye = eyeFrom(pixels, now) ?? eyeFrom(pixels, first);
  // Somebody has clicked on it, so a good part of it lies in the opening. When the line goes around the white alone, or there is none, the iris lies in a corner.
  if (!now.corner && (!eye || shareInside(eye) < 0.3)) {
    const corner = inTheCorner(pixels, { x: x * pixels.width, y: y * pixels.height }, first.at);
    const again = corner && cornerAround(pixels, corner, points, half);
    const other = again && eyeFrom(pixels, again);
    if (other && shareInside(other) > (eye ? shareInside(eye) + 0.2 : 0.3)) eye = other;
  }
  return eye && { ...eye, sure: Math.round(first.fit * 100) / 100 };
}
export const tools = { look, halved, circles, closely, ellipse, whiteOf, solid, around, whitesOf, bitten, edgeOf, exactly, inTheCorner, cornerAround, lookAround, openingOf, withoutNotches, drawnOn, fewer, eyeFrom };
