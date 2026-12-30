// The whole iris of a flat picture, though a lid or the outline of the eye hides a part of it, see eyes.js. What can be seen of it stays as it is. The rest
// goes on around its middle: for every distance between the pupil and the edge it has the colours that can be seen at that distance. So there is one pupil,
// and it is round, also when somebody is drawn from the side and the outline cuts it in two. Only numbers in and out.
import { clamp, middle, mix, soft, solve } from './eyes.js';

const RGB = [0, 1, 2];
const TURN = 2 * Math.PI;
const WAYS = 96; // directions around its middle
const ALL = Array.from({ length: WAYS }, (_, k) => [Math.cos((k / WAYS) * TURN), Math.sin((k / WAYS) * TURN)]);
const light = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const step = (a, b, v) => soft((v - a) / (b - a));
const wayOf = (x, y) => { const a = Math.atan2(y, x) / TURN; return (a < 0 ? a + 1 : a) * WAYS; };
// How far two directions are from each other, in turns of WAYS.
const apart = (a, b) => { const d = Math.abs(a - b) % WAYS; return Math.min(d, WAYS - d); };

// ---------- The edge of the opening ----------
// How soft the picture is where the white ends, and how far the outline shines into it. deep: how far inside of the opening a point is, colour: the
// picture there, own: one of its points. Gives { clear, line, much }: from which depth on nothing of the outline is left, how far outside it is all there, and
// how much of the white there is at a depth, 0 to 1.
export function edgeOf({ eye, colour, deep, own, near }) {
  const n = eye.edge.length;
  const long = eye.edge.map(([x, y], i) => { const [u, v] = eye.edge[(i + 1) % n]; return Math.hypot(u - x, v - y); });
  const all = long.reduce((a, b) => a + b, 0);
  const reach = clamp(0.5 * eye.ry, 3 * own, 9 * own);
  const STEPS = 48; // from outside to inside
  const at_ = (i) => ((i + 0.5) / STEPS) * 2 * reach - reach;
  const rows = [];
  const p = [0, 0, 0];
  for (let i = 0; i < n; i += 1) {
    const [a, b] = [eye.edge[i], eye.edge[(i + 1) % n]];
    const many = Math.max(1, Math.round((120 * long[i]) / all));
    for (let k = 0; k < many; k += 1) {
      const f = (k + 0.5) / many;
      const [x, y] = [mix(a[0], b[0], f), mix(a[1], b[1], f)];
      if (Math.hypot(x / eye.rx, y / eye.ry) < 1.25 + reach / eye.rx) continue;
      const inward = inside(deep, x, y, near);
      if (!inward || deep(x + inward[0] * reach, y + inward[1] * reach) < 0.8 * reach) continue;
      const line = Array.from({ length: STEPS }, (_, q) => [...colour(x + inward[0] * at_(q), y + inward[1] * at_(q), p)]);
      const white = line.at(-1);
      const off = line.map((c) => Math.hypot(...RGB.map((q) => c[q] - white[q])));
      const most = Math.max(...off.slice(0, STEPS >> 1));
      if (most < 24) continue;
      rows.push(off.map((v) => 1 - v / most));
    }
  }
  const usual = { clear: 1.2 * near, line: 1.2 * near, much: (d) => soft(0.5 + d / (2.4 * near)) };
  if (rows.length < 10) return usual;
  const much = Array.from({ length: STEPS }, (_, q) => middle(rows.map((r) => r[q])));
  // Where it turns from the one to the other, seen from inside.
  const cross = (level) => { let q = STEPS - 1; while (q > 0 && much[q - 1] > level) q -= 1; if (!q) return at_(0); const [a, b] = [much[q - 1], much[q]]; return mix(at_(q - 1), at_(q), clamp((level - a) / Math.max(1e-6, b - a))); };
  const [low, high] = [cross(0.12), cross(0.88)];
  const [half, wide] = [(low + high) / 2, clamp((high - low) / 1.15, 0.5 * near, 0.6 * reach)];
  return { clear: half + wide, line: wide - half, much: (d) => soft(0.5 + (d - half) / (2 * wide)) };
}
// The way that leads further inside from a place, or null in the middle of the opening, where all of them are alike.
export function inside(deep, x, y, near) {
  const [u, v] = [deep(x + near, y) - deep(x - near, y), deep(x, y + near) - deep(x, y - near)];
  const far = Math.hypot(u, v);
  return far > 0.4 * near ? [u / far, v / far] : null;
}

// ---------- The iris ----------
// The circle through points, [x, y, how sure] each. It stays near the one it had as far as they say little. keeps: how much its middle stays, and its size.
function circleThrough(points, start, keeps) {
  let c = { ...start };
  for (let round = 0; round < 25; round += 1) {
    const [A, b] = [Array.from({ length: 3 }, () => [0, 0, 0]), [0, 0, 0]];
    for (const [x, y, sure = 1] of points) {
      const [dx, dy] = [x - c.x, y - c.y];
      const d = Math.hypot(dx, dy) || 1e-6;
      const [off, row] = [d - c.r, [-dx / d, -dy / d, -1]];
      const w = sure / Math.max(1, Math.abs(off) / (0.08 * start.r));
      for (let i = 0; i < 3; i += 1) { b[i] -= w * row[i] * off; for (let k = 0; k < 3; k += 1) A[i][k] += w * row[i] * row[k]; }
    }
    const all = points.reduce((sum, q) => sum + (q[2] ?? 1), 0);
    ['x', 'y', 'r'].forEach((k, i) => { const pull = all * keeps[i === 2 ? 1 : 0]; A[i][i] += pull + 1e-6; b[i] += pull * (start[k] - c[k]); });
    const go = solve(A, b).map((v) => clamp(v, -0.3 * start.r, 0.3 * start.r));
    c = { x: c.x + go[0], y: c.y + go[1], r: clamp(c.r + go[2], 0.3 * start.r, 2.5 * start.r) };
    if (go.every((v) => Math.abs(v) < 1e-4)) break;
  }
  return c;
}

// Where its edge is in every direction, in parts of its size: as it can be seen, and in between like an ellipse through that. much(x, y): how much of the
// iris is at a place, sure(x, y): how far that can be trusted, both from 0 to 1. x and y are in parts of its size here, seen from its middle.
function roundOf(much, sure) {
  const found = ALL.map(([c, s]) => {
    let best = null;
    for (let q = 0.6; q < 1.5; q += 0.02) {
      const [a, b] = [much(c * (q - 0.02), s * (q - 0.02)), much(c * q, s * q)];
      if (a < 0.5 || b >= 0.5 || sure(c * (q - 0.08), s * (q - 0.08)) < 0.9 || sure(c * (q + 0.08), s * (q + 0.08)) < 0.9) continue;
      const exact = q - 0.02 + (0.02 * (a - 0.5)) / Math.max(1e-6, a - b);
      if (best === null || Math.abs(exact - 1) < Math.abs(best - 1)) best = exact;
    }
    return best;
  });
  const known = found.map((v, k) => (v === null ? null : [k, v])).filter(Boolean);
  // Its middle a bit elsewhere, and longer in one direction. The less can be seen of it, the more it stays the circle that somebody has marked.
  const shape = (k) => { const a = (k / WAYS) * TURN; return [1, Math.cos(a), Math.sin(a), Math.cos(2 * a), Math.sin(2 * a)]; };
  const keeps = [0.5, 0.5, 0.5, 4, 4];
  let by = [0, 0, 0, 0, 0];
  for (let round = 0; round < 4 && known.length > 6; round += 1) {
    const [A, b] = [Array.from({ length: 5 }, () => [0, 0, 0, 0, 0]), [0, 0, 0, 0, 0]];
    for (const [k, v] of known) {
      const row = shape(k);
      const off = v - 1 - row.reduce((sum, w, i) => sum + w * by[i], 0);
      const w = round ? 1 / Math.max(1, Math.abs(off) / 0.03) : 1;
      for (let i = 0; i < 5; i += 1) { b[i] += w * row[i] * (v - 1); for (let j = 0; j < 5; j += 1) A[i][j] += w * row[i] * row[j]; }
    }
    keeps.forEach((v, i) => { A[i][i] += v; });
    by = solve(A, b).map((v) => clamp(v, -0.35, 0.35));
  }
  const plain = ALL.map((_, k) => 1 + shape(k).reduce((sum, w, i) => sum + w * by[i], 0));
  // As it can be seen, without the noise of single points. Next to that it goes over into the ellipse.
  const seen = found.map((v, k) => { if (v === null) return null; const near = [-2, -1, 0, 1, 2].map((o) => found[(k + o + WAYS) % WAYS]).filter((q) => q !== null); return middle(near); });
  const edge = plain.map((v, k) => {
    if (seen[k] !== null) return clamp(seen[k], v - 0.25, v + 0.25);
    let [much_, all] = [0, 0];
    for (const by_ of [-1, 1]) for (let o = 1; o < WAYS / 6; o += 1) { const q = (k + by_ * o + WAYS) % WAYS; if (seen[q] === null) continue; const w = Math.exp(-((o / 5) ** 2)); much_ += w * clamp(seen[q] - plain[q], -0.25, 0.25); all += w; break; }
    return v + much_ / Math.max(1, all);
  });
  const at = (list) => (x, y) => { const f = wayOf(x, y); const k = Math.floor(f) % WAYS; return mix(list[k], list[(k + 1) % WAYS], f - Math.floor(f)); };
  // How soft its edge is: from almost all to almost nothing.
  const wide = known.map(([k, v]) => { const [c, s] = ALL[k]; const till = (level, from, by_) => { let q = from; while (q > 0.4 && q < 1.8 && (by_ > 0 ? much(c * q, s * q) > level : much(c * q, s * q) < level)) q += by_ * 0.02; return q; }; return till(0.12, v, 1) - till(0.88, v, -1); });
  return { edge: at(edge), seen: known.length / WAYS, soft: known.length > 6 ? clamp(middle(wide) / 1.15, 0.03, 0.4) : 0.08, middle: [by[1], by[2]] };
}

// The pupil: the dark round thing in it. points: [x, y, how light, how sure]. Gives { x, y, r } in parts of the size of the iris, or null when there is none to be seen.
function pupilOf(points) {
  if (points.length < 40) return null;
  const list = points.map((p) => p[2]).sort((a, b) => a - b);
  const [least, most] = [list[0], list.at(-1)];
  if (most - least < 24) return null;
  // Into two groups, so that each of them is as even as can be.
  const sums = [0];
  for (const v of list) sums.push(sums.at(-1) + v);
  let best = { apart: 0 };
  for (let i = Math.ceil(0.04 * list.length); i < 0.96 * list.length; i += 1) {
    const [a, b] = [sums[i] / i, (sums.at(-1) - sums[i]) / (list.length - i)];
    const w = i / list.length;
    const between = w * (1 - w) * (b - a) ** 2;
    if (between > best.apart) best = { apart: between, a, b, level: (a + b) / 2 };
  }
  const mean = sums.at(-1) / list.length;
  const all = list.reduce((sum, v) => sum + (v - mean) ** 2, 0) / list.length;
  if (!(best.b - best.a > 20) || best.apart < 0.6 * all) return null;
  // Its middle, by itself and then by its edge: the circle that has as much of the dark in it, and as little else, as possible.
  const dark = points.filter((p) => p[2] < best.level);
  const [mx, my] = [0, 1].map((i) => dark.reduce((sum, p) => sum + p[i], 0) / dark.length);
  let c = null;
  for (let r = 0.2; r <= 0.8; r += 0.05) for (let v = -0.4; v <= 0.41; v += 0.1) for (let u = -0.4; u <= 0.41; u += 0.1) {
    if (Math.hypot(u, v) + r > 1.05) continue;
    let [right, wrong] = [0, 0];
    for (const [x, y, l, sure] of points) { const inIt = Math.hypot(x - u, y - v) < r; if (l < best.level === inIt) right += sure; else wrong += sure; }
    const fit = right / (right + wrong) - 0.03 * Math.hypot(u, v) - 0.02 * Math.abs(r - 0.5);
    if (!c || fit > c.fit) c = { fit, x: u, y: v, r };
  }
  if (!c || c.fit < 0.8 || Math.hypot(mx - c.x, my - c.y) > c.r) return null;
  for (const by of [0.04, 0.02, 0.01]) {
    let better = null;
    for (const du of [-by, 0, by]) for (const dv of [-by, 0, by]) for (const dr of [-by, 0, by]) {
      const [u, v, r] = [c.x + du, c.y + dv, c.r + dr];
      let [right, wrong] = [0, 0];
      for (const [x, y, l, sure] of points) { const d = Math.hypot(x - u, y - v); const w = sure * clamp(Math.abs(d - r) / 0.05); if (l < best.level === d < r) right += w; else wrong += w; }
      const fit = right / (right + wrong) - 0.03 * Math.hypot(u, v) - 0.02 * Math.abs(r - 0.5);
      if (!better || fit > better.fit) better = { fit, x: u, y: v, r };
    }
    c = better;
  }
  return c;
}

// The iris as a whole. eye: see eyes.js. size, reach: how many points its piece has on each side, and how much more than the iris is on it. colour, deep: the
// picture and the depth inside of the opening at a place, white: the white without the iris there. edge: see edgeOf. isIt(x, y): how much of what is seen there is
// the iris and not the white. Gives { rgb, shape, gone(x, y) }: its colours, how much of each point belongs to it, and how much of a place it takes up now.
export function wholeIris({ eye, size, reach, colour, deep, white, edge, isIt, own }) {
  const { rx, ry } = eye;
  const r = Math.min(rx, ry);
  // Right beside a lid or an outline a point says nothing about the iris.
  const [least, enough] = [edge.clear, edge.clear + Math.max(0.5 * own, 0.06 * r)];
  const trust = (d) => clamp((d - least) / (enough - least));
  const sure = (x, y) => trust(deep(x * rx, y * ry));
  const round = roundOf((x, y) => isIt(x * rx, y * ry), sure);
  const far = (x, y) => Math.hypot(x, y) / round.edge(x, y); // 1 at its edge
  const solid = 1 - 1.1 * round.soft; // up to here nothing of the white is in its colour

  // What can be seen of it, and how bright a spot in it has to be to be a reflection of the light.
  const p = [0, 0, 0];
  const G = 72;
  const points = [];
  for (let j = 0; j < G; j += 1) for (let i = 0; i < G; i += 1) {
    const [x, y] = [((i + 0.5) / G) * 2.6 - 1.3, ((j + 0.5) / G) * 2.6 - 1.3];
    const [f, w] = [far(x, y), sure(x, y)];
    if (f > solid || w < 0.3) continue;
    colour(x * rx, y * ry, p);
    points.push({ x, y, f, w, c: [...p], l: light(p) });
  }
  const pale = light(white(0, 0, p));
  const usual = middle(points.map((q) => q.l));
  const bright = usual + 0.42 * Math.max(40, pale - usual);
  const calm = points.filter((q) => q.l < bright);
  const pupil = pupilOf(calm.filter((q) => q.f < 0.86).map((q) => [q.x, q.y, q.l, q.w])) ?? { x: round.middle[0], y: round.middle[1], r: 0 };

  // How far a place is on its way from the middle of the pupil (0) over its edge (1) to the edge of the iris (2).
  const onWay = (x, y) => {
    const [u, v] = [x - pupil.x, y - pupil.y];
    const d = Math.hypot(u, v);
    if (d < pupil.r) return d / pupil.r;
    const [cx, cy] = [u / (d || 1), v / (d || 1)];
    // Where the way through that place meets the edge of the iris.
    let [a, b] = [pupil.r, 2.2];
    for (let n = 0; n < 9; n += 1) { const m = (a + b) / 2; if (far(pupil.x + cx * m, pupil.y + cy * m) < 1) a = m; else b = m; }
    return 1 + (d - pupil.r) / Math.max(1e-6, a - pupil.r);
  };
  // The colours for every step on that way and every direction, first from what can be seen and then all around from the nearest that is known.
  const [ROWS, COLUMNS] = [36, 48];
  const table = new Float32Array(ROWS * COLUMNS * 4);
  const rowOf = (q) => clamp(q / 2) * ROWS - 0.5;
  for (const { x, y, w, c, f } of calm) {
    const row = clamp(Math.round(rowOf(onWay(x, y))), 0, ROWS - 1);
    if (f > solid) continue;
    const column = Math.floor((wayOf(x - pupil.x, y - pupil.y) / WAYS) * COLUMNS) % COLUMNS;
    const k = (row * COLUMNS + column) * 4;
    for (const q of RGB) table[k + q] += w * c[q];
    table[k + 3] += w;
  }
  const whole = new Float32Array(ROWS * COLUMNS * 3);
  const rows = Array.from({ length: ROWS }, (_, i) => { let sum = 0; for (let j = 0; j < COLUMNS; j += 1) sum += table[(i * COLUMNS + j) * 4 + 3]; return sum; });
  const filled = rows.map((v, i) => (v > 0.5 ? i : -1)).filter((i) => i >= 0);
  if (!filled.length) return null;
  for (let i = 0; i < ROWS; i += 1) {
    // Where nothing is known of a ring, it is like the next one that is, and never on the other side of the edge of the pupil when that can be helped.
    const same = filled.filter((k) => k < ROWS / 2 === i < ROWS / 2);
    const from = (same.length ? same : filled).reduce((a, k) => (Math.abs(k - i) < Math.abs(a - i) ? k : a));
    for (let j = 0; j < COLUMNS; j += 1) {
      let [sum, all] = [[0, 0, 0], 0];
      for (let o = 0; o < COLUMNS; o += 1) {
        const k = (from * COLUMNS + o) * 4;
        const n = table[k + 3];
        if (n <= 0) continue;
        const d = Math.min(Math.abs(o - j), COLUMNS - Math.abs(o - j));
        const w = Math.min(1, n) / (0.4 + d * d) ** 1.5;
        for (const q of RGB) sum[q] += (w * table[k + q]) / n;
        all += w;
      }
      for (const q of RGB) whole[(i * COLUMNS + j) * 3 + q] = sum[q] / all;
    }
  }
  const goesOn = (x, y, out) => {
    const f = clamp(rowOf(onWay(x, y)), 0, ROWS - 1.001);
    const g = (wayOf(x - pupil.x, y - pupil.y) / WAYS) * COLUMNS - 0.5 + COLUMNS;
    const [i, j] = [Math.floor(f), Math.floor(g)];
    const [a, b] = [(i * COLUMNS + (j % COLUMNS)) * 3, (i * COLUMNS + ((j + 1) % COLUMNS)) * 3];
    for (const q of RGB) out[q] = mix(mix(whole[a + q], whole[b + q], g - j), mix(whole[a + COLUMNS * 3 + q], whole[b + COLUMNS * 3 + q], g - j), f - i);
    return out;
  };

  // A bright spot that a lid cuts off is whole again, too.
  const spot = spotOf(points.filter((q) => q.l >= bright && q.f < 0.95), { sure, colour: (x, y, out) => colour(x * rx, y * ry, out), bright });

  const [rgb, shape] = [new Float32Array(size * size * 3), new Float32Array(size * size)];
  const [seen, other] = [[0, 0, 0], [0, 0, 0]];
  for (let j = 0; j < size; j += 1) for (let i = 0; i < size; i += 1) {
    const k = j * size + i;
    const [x, y] = [(((i + 0.5) / size) * 2 - 1) * reach, (((j + 0.5) / size) * 2 - 1) * reach];
    const f = far(x, y);
    const w = sure(x, y);
    const plain = 1 - step(1 - round.soft, 1 + round.soft, f);
    shape[k] = f > 1.4 ? 0 : mix(plain, isIt(x * rx, y * ry) * (1 - step(1.15, 1.4, f)), w);
    // Its colour, without the white that is in it at its soft edge.
    goesOn(x, y, other);
    if (spot) { const much = 1 - step(spot.r - spot.soft, spot.r + spot.soft, Math.hypot(x - spot.x, y - spot.y)); for (const q of RGB) other[q] = mix(other[q], spot.colour[q], much); }
    const own_ = w * (1 - step(solid - 0.06, solid + 0.02, f));
    if (own_ > 0) colour(x * rx, y * ry, seen);
    for (const q of RGB) rgb[k * 3 + q] = own_ > 0 ? mix(other[q], seen[q], own_) : other[q];
  }
  // A soft picture has something of it further out.
  const [from, to] = [1 + round.soft + 0.06, 1 + round.soft + 0.06 + Math.max(0.12, (1.5 * own) / r)];
  return { rgb, shape, gone: (x, y) => 1 - step(from, to, far(x / rx, y / ry)), pupil, round, spot };
}
// The reflection of a light in an iris: { x, y, r, soft, colour }, or null when there is none that a lid cuts off. points: what is bright there.
function spotOf(points, { sure, colour, bright }) {
  if (points.length < 6) return null;
  const [x, y] = ['x', 'y'].map((k) => points.reduce((sum, q) => sum + q[k], 0) / points.length);
  const start = { x, y, r: clamp(Math.sqrt((points.length * (2.6 / 72) ** 2) / Math.PI), 0.05, 0.5) };
  // Its edge in all directions, as far as it can be seen.
  const p = [0, 0, 0];
  const edge = [];
  let hidden = 0;
  for (const [c, s] of ALL) {
    let q = 0;
    while (q < 2.5 * start.r + 0.1 && light(colour(x + c * q, y + s * q, p)) >= bright) q += 0.01;
    if (sure(x + c * q, y + s * q) < 0.9) hidden += 1; else if (q > 0.02) edge.push([x + c * q, y + s * q]);
  }
  if (hidden < 0.08 * WAYS || edge.length < 0.35 * WAYS) return null;
  const round = circleThrough(edge, start, [0.05, 0.3]);
  if (round.r > 0.6 || round.r < 0.04) return null;
  return { ...round, soft: 0.04, colour: RGB.map((q) => middle(points.filter((o) => o.w > 0.9).map((o) => o.c[q]))) };
}
