// The place goes on wherever the viewer looks. A background only shows what was ahead when it was painted or filmed. Whoever turns aside, walks on or
// looks down at their own feet sees more than that, and there the place goes on with what the background has: to the sides and behind with its own
// hills and its own sky, and under the feet with its own ground, as sharp as it is where the background shows it from close by. Where it shows
// something, that stays as it is, and from the spot where it was seen it comes out exactly as it went in.
//
// The first half works on the bytes of a picture, so it can be tried without drawing. The second half is the shader that uses it.
import { linear } from './light.js';
import { clamp, FAR, mix, RAD, soft as ease } from './moves.js';
import { NEARER } from './nearer.js';
import { TIPS, WIND } from './wind.js';

const RIM = 0.004; // so much at the edges of a picture isn't used: often there is a line, or it gets soft
const round = Math.round;

// A small copy of a picture, the same to a hair in every browser: they all make pictures smaller in their own way, and then the place would go on in one
// way while somebody looks at it, and in another in the finished film. rows: gives the bytes of so many lines from one on, as (first, many) => bytes.
export function smaller(rows, width, height, wide, high) {
  const data = new Float32Array(wide * high * 4);
  const across = Array.from({ length: width }, (_, x) => { const [a, b] = [(x * wide) / width, ((x + 1) * wide) / width]; const i = Math.min(wide - 1, Math.floor(a)); const over = Math.max(0, Math.min(1, (b - i - 1) / (b - a))); return [i, i + 1 < wide ? over : 0]; });
  const line = new Float32Array(wide * 4);
  const share = (wide * high) / (width * height);
  for (let first = 0; first < height; first += 128) {
    const many = Math.min(128, height - first);
    const bytes = rows(first, many);
    for (let y = 0; y < many; y += 1) {
      line.fill(0);
      for (let x = 0, n = y * width * 4; x < width; x += 1, n += 4) {
        const [i, over] = across[x];
        for (let k = 0; k < 4; k += 1) { const v = bytes[n + k] * share; line[i * 4 + k] += v * (1 - over); if (over) line[i * 4 + 4 + k] += v * over; }
      }
      const [a, b] = [((first + y) * high) / height, ((first + y + 1) * high) / height];
      const j = Math.min(high - 1, Math.floor(a));
      const over = j + 1 < high ? Math.max(0, Math.min(1, (b - j - 1) / (b - a))) : 0;
      for (let i = 0; i < line.length; i += 1) { data[j * wide * 4 + i] += line[i] * (1 - over); if (over) data[(j + 1) * wide * 4 + i] += line[i] * over; }
    }
  }
  return { data, width: wide, height: high };
}

// ---------- What the background covers ----------
// crop: which part of it is on the screen, [x, y, w, h] in parts of the whole. What lies beyond the screen but still in the picture counts too.
// left, right: directions in radians, 0 is ahead. top, bottom: in heights of the screen. begin: how many metres ahead its ground begins.
export function coveredBy(view, crop, aspect) {
  const tall = 2 * Math.tan((view.fov * RAD) / 2); // what is seen of a wall one metre away
  const wide = tall * aspect;
  const [l, r] = [RIM, 1 - RIM].map((v) => (v - crop[0]) / crop[2]);
  const [top, bottom] = [RIM, 1 - RIM].map((v) => (v - crop[1]) / crop[3]);
  return { tall, wide, eye: view.eye, horizon: view.horizon, crop, left: Math.atan((l - 0.5) * wide), right: Math.atan((r - 0.5) * wide), top, bottom, begin: view.eye / (Math.max(0.03, bottom - view.horizon) * tall), reach: top > view.horizon + 0.01 ? view.eye / ((top - view.horizon) * tall) : 1e4 };
}
// The point of the whole picture, from 0 to 1, that shows a spot of the ground.
export const inPicture = ({ tall, wide, eye, horizon, crop }, side, far) => [crop[0] + (0.5 + side / (far * wide)) * crop[2], crop[1] + (horizon + eye / (far * tall)) * crop[3]];

// ---------- The place without its details ----------
// How its colour changes from left to right and from above to below, as a smooth curve in the sky and another one on the ground. Trees, hills and the sun
// are left out. With it, a part of the picture can be shown somewhere else in the light that belongs there.
const curve = (a, e) => [1, a, e, a * a, a * e, e * e, a * a * e, a * e * e, e * e * e, a * a * e * e];
function solve(m, v) {
  const n = v.length;
  const a = m.map((row, i) => [...row, v[i]]);
  for (let i = 0; i < n; i += 1) {
    let best = i;
    for (let k = i + 1; k < n; k += 1) if (Math.abs(a[k][i]) > Math.abs(a[best][i])) best = k;
    [a[i], a[best]] = [a[best], a[i]];
    if (Math.abs(a[i][i]) < 1e-12) continue;
    for (let k = 0; k < n; k += 1) if (k !== i) { const f = a[k][i] / a[i][i]; for (let j = i; j <= n; j += 1) a[k][j] -= f * a[i][j]; }
  }
  return a.map((row, i) => (Math.abs(row[i]) < 1e-12 ? 0 : row[n] / row[i]));
}
// points: [{ a, e, log: [r, g, b], w }]. darker: how much darker something may be before it no longer counts, brighter: how much brighter.
function fitted(points, darker, brighter) {
  const size = 10;
  let c = null;
  for (let turn = 0; turn < 7; turn += 1) {
    const m = Array.from({ length: size }, (_, i) => Array.from({ length: size }, (__, j) => (i === j ? 1e-3 * points.length : 0)));
    const v = [0, 1, 2].map(() => new Array(size).fill(0));
    for (const p of points) {
      let { w } = p;
      if (c) { const off = (p.log[1] + p.log[0]) / 2 - (c[1].reduce((s, k, i) => s + k * p.b[i], 0) + c[0].reduce((s, k, i) => s + k * p.b[i], 0)) / 2; w = (0.15 + 0.85 * p.w) / (1 + (off / (off < 0 ? darker : brighter)) ** 4); }
      for (let i = 0; i < size; i += 1) { for (let j = 0; j < size; j += 1) m[i][j] += w * p.b[i] * p.b[j]; for (let k = 0; k < 3; k += 1) v[k][i] += w * p.b[i] * p.log[k]; }
    }
    c = v.map((x) => solve(m, x));
  }
  return (b) => c.map((x) => x.reduce((s, k, i) => s + k * b[i], 0));
}
// small: a small copy of the whole picture, as { data, width, height }. Gives the same picture in real amounts of light, without its details.
export function tonesOf(small, at) {
  const { data, width, height } = small;
  const { crop, horizon, left, right, top, bottom, wide } = at;
  const out = new Float32Array(width * height * 3);
  const line = clamp((crop[1] + horizon * crop[3]) * height, 0, height);
  const where = (i, j) => {
    const px = ((i + 0.5) / width - crop[0]) / crop[2];
    const py = ((j + 0.5) / height - crop[1]) / crop[3];
    const way = Math.atan((px - 0.5) * wide);
    return curve(clamp(((way - left) / (right - left)) * 2 - 1, -1, 1), j + 0.5 < line ? clamp((horizon - py) / Math.max(0.05, horizon - top)) : clamp((py - horizon) / Math.max(0.05, bottom - horizon)));
  };
  const step = Math.max(1, round(Math.sqrt((width * height) / 4000)));
  for (const [from, to, isSky] of [[0, Math.ceil(line - 0.5), true], [Math.ceil(line - 0.5), height, false]]) {
    if (to - from < 1) continue;
    const points = [];
    const [low, high] = [[9, 9, 9], [-9, -9, -9]];
    for (let j = from; j < to; j += step) {
      const row = [];
      for (let i = Math.floor(step / 2); i < width; i += step) {
        const n = (j * width + i) * 4;
        const log = [0, 1, 2].map((k) => Math.log(linear(data[n + k] / 255) + 0.002));
        log.forEach((v, k) => { low[k] = Math.min(low[k], v); high[k] = Math.max(high[k], v); });
        row.push({ b: where(i, j), log, w: 1, light: (log[0] + log[1]) / 2 });
      }
      // In the sky the darker half of a line is what stands before it.
      if (isSky && row.length) { const all = row.map((p) => p.light); const [a, b] = [Math.min(...all), Math.max(...all)]; for (const p of row) p.w = b - a < 0.3 ? 1 : ((p.light - a) / (b - a)) ** 2; }
      points.push(...row);
    }
    const model = fitted(points, isSky ? 0.28 : 0.6, 0.7);
    for (let j = from; j < to; j += 1) for (let i = 0; i < width; i += 1) {
      const c = model(where(i, j));
      for (let k = 0; k < 3; k += 1) out[(j * width + i) * 3 + k] = Math.max(1e-4, Math.exp(clamp(c[k], low[k], high[k])) - 0.002);
    }
  }
  return { data: out, width, height, line };
}

// ---------- The colours of the ground ----------
// The ground right before the picture is as the picture is at its lower edge, without single blades and stones: those are laid over it by themselves.
// reach: how far around is averaged there, in metres. Above the horizon there is no ground.
export function softGround(small, at, reach) {
  const { data, width, height } = small;
  const { crop, horizon, wide, tall, eye, begin } = at;
  const line = clamp(Math.ceil((crop[1] + horizon * crop[3]) * height - 0.5), 0, height - 1);
  const rows = height - line;
  const [sx, sy] = [(reach / (begin * wide)) * crop[2] * width, ((reach * eye) / (begin * begin * tall)) * crop[3] * height].map((v) => Math.max(0.6, v));
  let now = new Float32Array(width * rows * 3);
  for (let j = 0; j < rows; j += 1) for (let i = 0; i < width; i += 1) for (let k = 0; k < 3; k += 1) now[(j * width + i) * 3 + k] = linear(data[((j + line) * width + i) * 4 + k] / 255);
  const along = (from, s, dx, dy) => {
    const to = new Float32Array(from.length);
    const n = Math.min(60, Math.ceil(s * 2.2));
    const much = Array.from({ length: n * 2 + 1 }, (_, i) => Math.exp(-0.5 * ((i - n) / s) ** 2));
    for (let j = 0; j < rows; j += 1) for (let i = 0; i < width; i += 1) {
      const sum = [0, 0, 0];
      let all = 0;
      for (let q = -n; q <= n; q += 1) {
        const [x, y] = [i + dx * q, j + dy * q];
        if (x < 0 || y < 0 || x >= width || y >= rows) continue;
        const w = much[q + n];
        const f = (y * width + x) * 3;
        for (let k = 0; k < 3; k += 1) sum[k] += from[f + k] * w;
        all += w;
      }
      for (let k = 0; k < 3; k += 1) to[(j * width + i) * 3 + k] = sum[k] / all;
    }
    return to;
  };
  now = along(along(now, sx, 1, 0), sy, 0, 1);
  // Above the horizon goes on what is right below it, so that nothing of it gets mixed in at the line.
  const out = new Float32Array(width * height * 3);
  for (let j = 0; j < height; j += 1) out.set(now.subarray(Math.max(0, j - line) * width * 3, (Math.max(0, j - line) + 1) * width * 3), j * width * 3);
  return { data: out, width, height, line };
}
// How a colour looks to the eye: how bright, how green or red, how blue or yellow.
const seenAs = ([r, g, b]) => {
  const [l, m, s] = [0.4122 * r + 0.5363 * g + 0.0515 * b, 0.2119 * r + 0.6807 * g + 0.1074 * b, 0.0883 * r + 0.2817 * g + 0.63 * b].map((v) => Math.cbrt(Math.max(0, v)));
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
};
// How green the middle between two kinds of ground is, and how much greener the second one is. A little light is added to both: in the dark, colours don't
// say much. The shader does the same.
export function kindsAre(colours) {
  if (!colours) return [0, 0];
  const [a, b] = colours.map(([r, g]) => Math.log((g + 0.0015) / (r + 0.0015)));
  return [(a + b) / 2, (b - a) * 0.6];
}
// Often there are two kinds of ground, such as a path and the grass beside it. Gives how much of the second one there is at every point (share) and the
// colours of both, or null when it is all the same. both: other paintings of the place show grass and earth from above, so there are two, even if they look
// almost alike in a dark evening.
export function kindsOf(ground, at, both = false) {
  const { data, width, height, line } = ground;
  const { crop, horizon, begin, bottom } = at;
  const lowest = crop[1] + (horizon + (bottom - horizon) / 5) * crop[3]; // five times as far as its lower edge
  const all = new Float32Array(width * height * 3);
  for (let n = 0; n < width * height; n += 1) { const c = seenAs([data[n * 3], data[n * 3 + 1], data[n * 3 + 2]]); all.set([c[0] * 0.45, c[1], c[2]], n * 3); }
  const used = [];
  for (let j = Math.max(line, Math.floor(lowest * height)); j < height; j += 1) for (let i = 0; i < width; i += 1) used.push((j * width + i) * 3);
  if (used.length < 8 || !(begin > 0)) return null;
  // The two that differ most, and from there the middle of each.
  const mean = [0, 1, 2].map((k) => used.reduce((s, n) => s + all[n + k], 0) / used.length);
  const away = (n, c) => (all[n] - c[0]) ** 2 + (all[n + 1] - c[1]) ** 2 + (all[n + 2] - c[2]) ** 2;
  const furthest = (c) => { let [best, most] = [used[0], -1]; for (const n of used) { const d = away(n, c); if (d > most) { most = d; best = n; } } return [all[best], all[best + 1], all[best + 2]]; };
  let a = furthest(mean);
  let b = furthest(a);
  for (let turn = 0; turn < 12; turn += 1) {
    const sums = [[0, 0, 0, 0], [0, 0, 0, 0]];
    for (const n of used) { const s = sums[away(n, a) <= away(n, b) ? 0 : 1]; for (let k = 0; k < 3; k += 1) s[k] += all[n + k]; s[3] += 1; }
    if (!sums[0][3] || !sums[1][3]) return null;
    [a, b] = sums.map((s) => s.slice(0, 3).map((v) => v / s[3]));
  }
  // In the dark all colours lie closer together.
  if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < (both ? 0.5 : 1) * Math.min(0.03, (0.1 * (a[0] + b[0])) / 0.9)) return null;
  // Where one ends and the other begins, both are mixed half and half: of each as much as where there is hardly anything of the other in it.
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const which = (p, n) => ((p[n] - a[0]) * dx + (p[n + 1] - a[1]) * dy + (p[n + 2] - a[2]) * dz) / (dx * dx + dy * dy + dz * dz); // 0 is the first one, 1 the second
  const sides = [[], []];
  for (const n of used) sides[away(n, a) <= away(n, b) ? 0 : 1].push(n);
  if (!sides[0].length || !sides[1].length) return null;
  const purest = sides.map((list, i) => { const other = i ? a : b; const best = list.map((n) => [n, away(n, other)]).sort((x, y) => y[1] - x[1]).slice(0, Math.ceil(list.length * 0.4)); return [0, 1, 2].map((k) => best.reduce((sum, [n]) => sum + data[n + k], 0) / best.length); });
  const c = seenAs([0, 1, 2].map((k) => (purest[0][k] + purest[1][k]) / 2));
  const half = which([c[0] * 0.45, c[1], c[2]], 0);
  const share = new Float32Array(width * height); // of the second one
  for (let n = 0; n < share.length; n += 1) share[n] = ease((which(all, n * 3) - half) / 0.4 + 0.5);
  return { share, colours: purest };
}

// How much its brightness changes within a step or two: darker and brighter patches, clumps of grass, worn spots.
export function patchesIn(ground, at) {
  const { data, width, height, line } = ground;
  const { crop, wide, begin, horizon, bottom } = at;
  const from = Math.max(line, Math.floor((crop[1] + (horizon + (bottom - horizon) / 2) * crop[3]) * height));
  const light = (i, j) => { const n = (j * width + i) * 3; return Math.log(0.3 * data[n] + 0.6 * data[n + 1] + 0.1 * data[n + 2] + 0.002); };
  let [sum, n] = [0, 0];
  for (let j = from; j < height; j += 1) {
    const far = (at.eye / Math.max(0.03, ((j + 0.5) / height - crop[1]) / crop[3] - horizon)) / at.tall;
    const step = Math.max(1, round(((0.24 * begin) / (far * wide)) * crop[2] * width));
    for (let i = 0; i + step < width; i += 1) { sum += (light(i, j) - light(i + step, j)) ** 2; n += 1; }
  }
  return n ? clamp(Math.sqrt(sum / n) * 0.7, 0, 0.35) : 0;
}

// ---------- A piece of the ground, seen from above ----------
export const PIECE = 512; // points of its side
// near: the picture, or its lower part, as { data, width, height, x, y } where x and y say where in the whole picture it begins, whole: [w, h] of that.
// Every spot of the ground is looked up in it, so the piece is flat and all of it is equally large, however slanted it was seen.
function lookerAt(near, at) {
  const { data, width, height, x: left, y: top, whole } = near;
  const light = lookerAt.light ??= Float32Array.from({ length: 256 }, (_, i) => linear(i / 255));
  const of = (byte) => light[(byte + 0.5) | 0]; // a smaller copy has amounts between the whole numbers
  return (side, far, out) => {
    const [u, v] = inPicture(at, side, far);
    const px = clamp(u * whole[0] - left - 0.5, 0, width - 1.001);
    const py = clamp(v * whole[1] - top - 0.5, 0, height - 1.001);
    const [i, j] = [Math.floor(px), Math.floor(py)];
    const [fx, fy] = [px - i, py - j];
    const n = (j * width + i) * 4;
    const below = n + width * 4;
    for (let k = 0; k < 3; k += 1) out[k] = (of(data[n + k]) * (1 - fx) + of(data[n + 4 + k]) * fx) * (1 - fy) + (of(data[below + k]) * (1 - fx) + of(data[below + 4 + k]) * fx) * fy;
    return out;
  };
}
// The best spot for it: close by, where the picture is sharp, all of one kind, and with as much going on in it as there usually is.
// share: how much there is of this kind at a point of the small picture, as (u, v) => 0 to 1. colours: its own colour, and that of the other kind. Single
// blades that hang into a path are too thin to be seen in the share, but not in their colours.
function spotFor(look, at, share, colours) {
  const { begin, left, right } = at;
  const c = [0, 0, 0];
  const bright = (side, far) => { look(side, far, c); return Math.log(0.3 * c[0] + 0.6 * c[1] + 0.1 * c[2] + 0.003); };
  const [own, other] = (colours ?? [[1, 1, 1], [1, 1, 1]]).map((x) => seenAs(x).slice(1));
  const [dx, dy] = [other[0] - own[0], other[1] - own[1]];
  const differ = dx * dx + dy * dy;
  const isOther = () => { if (differ < 1e-4) return 0; const [, x, y] = seenAs(c); return ease((((x - own[0]) * dx + (y - own[1]) * dy) / differ - 0.45) / 0.3 + 0.5); };
  for (const enough of [0.95, 0.8]) {
    const list = [];
    for (const size of [0.46, 0.34, 0.25, 0.17].map((part) => part * begin)) for (let far = begin * 1.03; far + size < begin * 2.3; far += size / 3) {
      const [a, b] = [Math.tan(left) * far + size * 0.05, Math.tan(right) * far - size * 1.05];
      if (b < a) continue;
      const n = Math.min(24, Math.max(1, Math.ceil((b - a) / (size / 3))));
      for (let i = 0; i <= n; i += 1) {
        const side = mix(a, b, i / n);
        let [pure, least, busy, strange] = [0, 1, 0, 0];
        for (let q = 0; q < 25; q += 1) { const s = share(...inPicture(at, side + (((q % 5) + 0.5) / 5) * size, far + ((Math.floor(q / 5) + 0.5) / 5) * size)); pure += s / 25; least = Math.min(least, s); }
        if (pure < enough) continue;
        const fine = size / 90;
        for (let q = 0; q < 64; q += 1) { const [x, y] = [side + (((q % 8) + 0.5) / 8) * size, far + ((Math.floor(q / 8) + 0.5) / 8) * size]; const here = bright(x, y); strange += isOther() / 64; busy += Math.abs(here - bright(x + fine, y)) + Math.abs(here - bright(x, y + fine)); }
        list.push({ side, far, size, busy: busy / 128, pure, least, strange });
      }
    }
    if (!list.length) continue;
    const clean = [...list].sort((a, b) => a.strange - b.strange).slice(0, Math.ceil(list.length / 2)).sort((a, b) => a.busy - b.busy);
    const usual = clean[Math.floor(clean.length * 0.6)].busy + 0.004;
    const cost = (x) => Math.abs(Math.log((x.busy + 0.004) / usual)) + 1.5 * (1 - x.pure) + 0.5 * (1 - x.least) + 3 * x.strange + 1.2 * Math.log(x.far / begin) + 0.5 * Math.log((0.46 * begin) / x.size);
    return list.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  }
  return null;
}
// Gives how much brighter or darker every point is than what is around it: { data, metres }, three numbers a point. 0 is no difference, 1 is twice as
// bright, -1 is black.
export function pieceOf(near, at, share, reach, colours = null) {
  const look = lookerAt(near, at);
  const spot = spotFor(look, at, share, colours);
  if (!spot) return null;
  const n = PIECE;
  const all = new Float32Array(n * n * 3);
  const c = [0, 0, 0];
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) { look(spot.side + ((i + 0.5) / n) * spot.size, spot.far + ((j + 0.5) / n) * spot.size, c); all.set(c, (j * n + i) * 3); }
  // One point of the picture covers more of the ground away from the viewer than across. Between both.
  const far = spot.far + spot.size / 2;
  const across = (far * at.wide * at.crop[2]) / near.whole[0];
  const grains = Math.max(spot.size / n, Math.sqrt(across * ((far * far * at.tall * at.crop[3]) / at.eye / near.whole[1])));
  return { data: differences(all, n, spot.size, reach), points: n, metres: spot.size, grains, spot };
}
// How much brighter or darker every point of a square piece is than what is around it. all: its colours, three numbers a point, n points at each side, size
// metres large. They are changed. reach: how many metres count as around it.
export function differences(all, n, size, reach) {
  // The colours around: a coarse copy of it, made smooth.
  const m = 32;
  let coarse = new Float32Array(m * m * 3);
  const w = n / m;
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) for (let k = 0; k < 3; k += 1) coarse[(Math.floor(j / w) * m + Math.floor(i / w)) * 3 + k] += all[(j * n + i) * 3 + k] / (w * w);
  const s = clamp((reach / size) * m, 1.5, m / 5);
  const wide = Math.ceil(s * 2.2);
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const to = new Float32Array(coarse.length);
    for (let j = 0; j < m; j += 1) for (let i = 0; i < m; i += 1) for (let q = -wide; q <= wide; q += 1) {
      const [x, y] = [i + dx * q, j + dy * q].map((v) => (v < 0 ? -v - 1 : v >= m ? 2 * m - 1 - v : v)); // as in a mirror beyond the edge
      const f = Math.exp(-0.5 * (q / s) ** 2);
      for (let k = 0; k < 3; k += 1) to[(j * m + i) * 3 + k] += coarse[(clamp(y, 0, m - 1) * m + clamp(x, 0, m - 1)) * 3 + k] * f;
    }
    let sum = 0;
    for (let q = -wide; q <= wide; q += 1) sum += Math.exp(-0.5 * (q / s) ** 2);
    coarse = to.map((v) => v / sum);
  }
  const mean = [0, 0, 0];
  for (let j = 0; j < n; j += 1) {
    const y = clamp((j + 0.5) / w - 0.5, 0, m - 1.001);
    const [j0, fy] = [Math.floor(y), y - Math.floor(y)];
    for (let i = 0; i < n; i += 1) {
      const x = clamp((i + 0.5) / w - 0.5, 0, m - 1.001);
      const [i0, fx] = [Math.floor(x), x - Math.floor(x)];
      const q = (j0 * m + i0) * 3;
      for (let k = 0; k < 3; k += 1) {
        const low = (coarse[q + k] * (1 - fx) + coarse[q + 3 + k] * fx) * (1 - fy) + (coarse[q + m * 3 + k] * (1 - fx) + coarse[q + m * 3 + 3 + k] * fx) * fy;
        const f = (j * n + i) * 3 + k;
        all[f] = clamp(all[f] / Math.max(2e-4, low) - 1, -1, 7);
        mean[k] += all[f] / (n * n);
      }
    }
  }
  for (let i = 0; i < n * n; i += 1) for (let k = 0; k < 3; k += 1) all[i * 3 + k] -= mean[k];
  return all;
}

// ---------- To the sides and behind ----------
// Beyond its edges the picture goes on with parts of itself, one after the other, all the way around. Each begins where the picture looks most like the
// end of the one before, and there one fades into the other while both of their skylines meet at the same height. Right at an edge it runs back for a
// few degrees, as in a mirror, because nothing else fits there without a seam. It stays away from the sun, because there is only one.
export const TURNS = 2048; // so many directions from its right edge all the way around to its left one
const COLUMNS = 96; // so many directions within the picture are compared
const FADE = 5 * RAD;
const EDGE = 3.5 * RAD; // the same right at an edge of the picture, where it runs back as in a mirror: as little of that as possible
const CLOUDS = 9 * RAD; // the same in the sky, where a quick change would look like a curtain
const LOWEST = -12 * RAD; // hills go down to there at most, everything below is the ground close by
const lightness = (x) => 0.3 * x[0] + 0.6 * x[1] + 0.1 * x[2];
// Where one looks into the picture in a direction, and so high above the horizon: [x, y] in its small copy.
const pointAt = (small, { crop, wide, tall, horizon }, way, up) => [
  clamp(Math.floor((crop[0] + (0.5 + Math.tan(way) / wide) * crop[2]) * small.width), 0, small.width - 1),
  clamp(Math.floor((crop[1] + (horizon - Math.tan(up) / (Math.cos(way) * tall)) * crop[3]) * small.height), 0, small.height - 1),
];
// The three lines that go through the picture from its left to its right and at which most changes: hills and roofs before the sky, and what stands before
// those. As heights above the horizon in every direction, the lowest one first, the sky begins above the last one. Each is found as a whole, so a cloud
// or a single tree isn't one. Where there are fewer than three, the last one comes twice.
export function linesOf(small, at) {
  const { left, right, top, horizon, tall } = at;
  const high = Math.atan((horizon - top) * tall * Math.cos(Math.max(Math.abs(left), Math.abs(right))));
  const low = 0.7 * LOWEST;
  if (high < 4 * RAD) return null;
  const levels = 140;
  const step = (high - low) / levels;
  const ways = Array.from({ length: COLUMNS }, (_, c) => mix(left, right, (c + 0.5) / COLUMNS));
  // How much changes there: how many times as bright it gets, which also counts in the dark, and how different both sides look to the eye.
  const brightest = 1.1 * Math.max(...ways.flatMap((way) => [0.1, 0.3, 0.5, 0.7, 0.9].map((n) => { const [i, j] = pointAt(small, at, way, mix(low, high, n)); return lightness([0, 1, 2].map((k) => small.data[(j * small.width + i) * 4 + k])); })), 12);
  const change = ways.map((way) => {
    const seen = Array.from({ length: levels }, (_, n) => { const [i, j] = pointAt(small, at, way, low + (n + 0.5) * step); const q = (j * small.width + i) * 4; return [0, 1, 2, 3, 4, 5].map((k) => (k < 3 ? Math.log(linear(small.data[q + k] / 255) + 0.004) : (small.data[q + k - 3] / brightest) * 3.5)); });
    const mean = (from, to) => seen[0].map((_, k) => { let sum = 0; for (let n = from; n < to; n += 1) sum += seen[clamp(n, 0, levels - 1)][k]; return sum / (to - from); });
    const size = (d) => 0.4 * Math.abs(d[0]) + 0.4 * Math.abs(d[1]) + 0.3 * Math.abs(d[2]);
    return seen.map((_, n) => { if (n < 4 || n > levels - 5) return 0; const below = mean(n - 4, n); const d = mean(n, n + 4).map((v, k) => v - below[k]); return Math.min(1.6, (size(d) + size(d.slice(3))) / 2) * (lightness(d) > 0 ? 1 : 0.4); });
  });
  const track = (allowed, counts = (v) => v) => {
    const best = [];
    const came = [];
    for (let c = 0; c < COLUMNS; c += 1) {
      best.push(new Float32Array(levels));
      came.push(new Int16Array(levels));
      for (let n = 0; n < levels; n += 1) {
        let [most, from] = [c ? -Infinity : 0, n];
        if (c) for (let m = Math.max(0, n - 3); m <= Math.min(levels - 1, n + 3); m += 1) { const v = best[c - 1][m] - 0.08 * Math.abs(m - n); if (v > most) { most = v; from = m; } }
        best[c][n] = most + (allowed(c, n) ? counts(change[c][n], n) : -3);
        came[c][n] = from;
      }
    }
    const line = new Array(COLUMNS);
    line[COLUMNS - 1] = best[COLUMNS - 1].indexOf(Math.max(...best[COLUMNS - 1]));
    for (let c = COLUMNS - 1; c > 0; c -= 1) line[c - 1] = came[c][line[c]];
    const on = line.map((n, c) => (allowed(c, n) ? change[c][n] : 0));
    return { line, much: on.reduce((sum, v) => sum + v, 0) / COLUMNS, whole: on.filter((v) => v > 0.12).length / COLUMNS };
  };
  // Lower ones count more: high up there are clouds.
  const lower = (v, n) => v * mix(1, 0.3, clamp((low + n * step) / high));
  const first = track(() => true, lower);
  if (first.much < 0.15) return null;
  const apart = Math.max(4, Math.ceil((0.8 * RAD) / step));
  const lines = [first.line];
  for (const least of [0.2, 0.25]) {
    const more = track((c, n) => lines.every((line) => Math.abs(n - line[c]) > apart), lower);
    if (more.much > Math.max(0.15, least * first.much) && more.whole > 0.7) lines.push(more.line);
  }
  return ways.map((_, c) => { const all = lines.map((line) => low + line[c] * step).sort((a, b) => a - b); return [all[0], all[1] ?? all[0], all[2] ?? all[1] ?? all[0]]; });
}
// The calm colours of the picture: what is left of them when everything that is narrower than a few degrees is gone. Its rows follow the hills, so a hill
// keeps its colour and the sky doesn't shine into it. BANDS: at which heights of it (from 0 to 1) the deepest look down, the ground close by (see LOWEST),
// the three lines and the upper edge of the picture are.
export const CALM = [128, 256]; // directions from its left to its right edge, and rows
const BANDS = [0, 0.3, 0.42, 0.52, 0.62, 1];
export function calmOf(small, at, columns) {
  const { left, right, horizon, top, bottom, tall } = at;
  const [w, h] = CALM;
  const deep = -Math.atan((bottom - horizon) * tall);
  let now = new Float32Array(w * h * 3);
  for (let i = 0; i < w; i += 1) {
    const way = mix(left, right, (i + 0.5) / w);
    const high = Math.atan((horizon - top) * tall * Math.cos(way));
    const low = Math.min(LOWEST, high - 0.04);
    const x = clamp(((i + 0.5) / w) * COLUMNS - 0.5, 0, COLUMNS - 1.001);
    const lines = [0, 1, 2].map((k) => clamp(mix(columns[Math.floor(x)].lines[k], columns[Math.floor(x) + 1].lines[k], x - Math.floor(x)), low + 0.01, high - 0.01));
    const knots = [Math.min(deep, low - 0.05), low, ...lines, high];
    for (let j = 0; j < h; j += 1) {
      const v = (j + 0.5) / h;
      const k = BANDS.findIndex((_, n) => v <= BANDS[n + 1]);
      const [a, b] = pointAt(small, at, way, mix(knots[k], knots[k + 1], (v - BANDS[k]) / (BANDS[k + 1] - BANDS[k])));
      for (let q = 0; q < 3; q += 1) now[(j * w + i) * 3 + q] = Math.log(linear(small.data[(b * small.width + a) * 4 + q] / 255) + 0.004);
    }
  }
  const blur = (many, steps, stride, s) => {
    const n = Math.ceil(s * 2.4);
    const much = Array.from({ length: n + 1 }, (_, i) => Math.exp(-0.5 * (i / s) ** 2));
    const rim = Math.max(1, round(s * 0.35));
    const all = much.reduce((sum, v, i) => sum + v * (i ? 2 : 1), 0);
    const to = new Float32Array(now.length);
    for (let line = 0; line < many; line += 1) for (let k = 0; k < 3; k += 1) {
      const from = (i) => (stride === 1 ? line * w + i : i * w + line) * 3 + k;
      const [first, last] = [0, 1].map((end) => { let sum = 0; for (let i = 0; i < rim; i += 1) sum += now[from(end ? steps - 1 - i : i)] / rim; return sum; });
      // Beyond an end it goes on as steeply as it got there, or the ends would be too calm.
      const get = (i) => (i < 0 ? 2 * first - now[from(Math.min(steps - 1, -i))] : i >= steps ? 2 * last - now[from(Math.max(0, 2 * steps - 2 - i))] : now[from(i)]);
      for (let i = 0; i < steps; i += 1) { let sum = get(i) * much[0]; for (let q = 1; q <= n; q += 1) sum += (get(i - q) + get(i + q)) * much[q]; to[from(i)] = sum / all; }
    }
    now = to;
  };
  blur(h, w, 1, Math.max(1, (Math.min(4.5 * RAD, (right - left) * 0.16) / (right - left)) * w));
  blur(w, h, w, 1);
  return { data: now.map((v) => Math.exp(v)), width: w, height: h };
}
// How the picture differs from its smooth colours in every direction, where its lines are, and where it is as bright as only the sun is.
export function columnsOf(small, tones, at) {
  const { left, right, top, horizon, bottom, crop } = at;
  const lines = linesOf(small, at);
  const list = Array.from({ length: COLUMNS }, (_, n) => {
    const way = mix(left, right, (n + 0.5) / COLUMNS);
    const [i] = pointAt(small, at, way, 0);
    const get = (j) => { const q = j * small.width + i; return [[0, 1, 2].map((k) => linear(small.data[q * 4 + k] / 255)), [0, 1, 2].map((k) => tones.data[q * 3 + k])]; };
    let sun = 0;
    for (let j = 0; j < Math.floor(tones.line); j += 1) { const [c, t] = get(j).map(lightness); if (c > 0.35 && c > t * (c > 0.75 ? 1.35 : 1.9)) sun = 1; }
    const rows = Array.from({ length: 34 }, (__, k) => {
      const y = k < 18 ? mix(top, horizon, (k + 0.5) / 18) : mix(horizon, bottom, ((k - 17.5) / 16) * 0.8);
      const [c, t] = get(clamp(Math.floor((crop[1] + y * crop[3]) * small.height), 0, small.height - 1));
      return [0, 1, 2].map((q) => Math.log((c[q] + 0.004) / (t[q] + 0.004)));
    });
    return { lines: lines?.[n] ?? [0, 0, 0], sun, rows };
  });
  // When it is as bright as that in many directions, those are white clouds.
  if (list.filter((c) => c.sun).length > COLUMNS * 0.25) for (const c of list) c.sun = 0;
  // Something that stands there by itself, such as one tree or a house: far more different from the rest than the others are.
  const usual = list[0].rows.map((row, k) => row.map((_, q) => { const all = list.map((c) => c.rows[k][q]).sort((a, b) => a - b); return all[COLUMNS / 2]; }));
  const other = list.map((c) => c.rows.reduce((sum, row, k) => sum + row.reduce((s, v, q) => s + Math.min(1, Math.abs(v - usual[k][q])), 0), 0) / c.rows.length / 3);
  const middle = [...other].sort((a, b) => a - b)[COLUMNS / 2];
  return list.map((c, n) => ({ ...c, alone: clamp((other[n] - middle * 1.5 - 0.03) / 0.12) }));
}
const chance = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const LONGER = 0.4; // where the picture runs back as in a mirror, clouds get longer by that, or one would see two halves of the same
// Four rows of four numbers for every direction. First: which direction of the picture is seen there, how it goes on from one to the next (-1: it runs
// back), and the same for the part that comes after it. Second: how much of that one is seen already, how much of its calm colours, which go over into
// each other more slowly, and how high the lower two lines of the hills are there. Third: how much the right edge counts for the light, and how high the
// upper line is, above which the sky begins, and how much of the second one is seen already in the sky. Fourth: the same as the first for the clouds.
// back: for how many degrees the picture runs back beyond its left edge before another part of it follows. A road at that edge simply goes on then, while in
// another part it can lie elsewhere, and one would see a step in it. That much is put in the place of whole parts, and all others stay as they are without it.
export function wayAround({ left, right }, columns, back = 0) {
  const own = right - left;
  const open = 2 * Math.PI - own; // what has to be filled
  const fade = Math.min(FADE, own * 0.18);
  const at = (way) => columns[clamp(Math.floor(((way - left) / own) * COLUMNS), 0, COLUMNS - 1)];
  // How little the end of one part looks like the beginning of another. a, b: [direction where the fade begins, 1 or -1].
  const apart = (a, b) => {
    let sum = 0;
    for (let i = 0; i < 6; i += 1) {
      const [x, y] = [a, b].map(([way, runs]) => at(way + runs * ((i + 0.5) / 6) * fade));
      sum += x.lines.reduce((all, v, k) => all + Math.abs(v - y.lines[k]), 0) * 4;
      for (let k = 0; k < x.rows.length; k += 1) for (let q = 0; q < 3; q += 1) sum += (Math.min(1.2, Math.abs(x.rows[k][q] - y.rows[k][q])) * (k < 18 ? 0.8 : 1.6)) / x.rows.length / 3;
    }
    return sum / 6;
  };
  // All parts are equally long, and have room to begin at different places. They are shorter when there is something that shouldn't be seen twice.
  const single = columns.filter((c) => c.alone > 0.5 || c.sun).length / COLUMNS;
  const n = Math.ceil((open - fade) / ((single > 0.08 ? 0.45 : 0.66) * own - fade));
  const long = (open - fade) / n + fade;
  const room = own - long - 0.01 * own;
  // From both edges towards the back. side: 1 to the right, where every part is seen from its left to its right, and -1 the other way round.
  const half = (side, many) => {
    const out = [];
    let end = side > 0 ? [right, -1] : [left, 1]; // where the last one fades out, seen in the way one goes
    let seen = side > 0 ? [right - own * 0.7, right] : [left, left + own * 0.7]; // what is close by, and should not come again at once
    for (let k = 0; k < many; k += 1) {
      let best = null;
      for (let i = 0; i <= 60; i += 1) {
        const from = left + 0.005 * own + (room * i) / 60;
        const begin = side > 0 ? from : from + long;
        const covers = columns.filter((_, c) => { const w = left + ((c + 0.5) / COLUMNS) * own; return w >= from && w <= from + long; });
        const again = Math.max(0, Math.min(from + long, seen[1]) - Math.max(from, seen[0])) / long;
        const cost = apart(end, [begin, side]) + 0.35 * again + (covers.some((c) => c.sun) ? 1 : 0) + covers.reduce((sum, c) => sum + 1.2 * c.sun + 0.7 * c.alone, 0) / Math.max(1, covers.length) + 0.03 * chance(i + k * 7.3);
        if (!best || cost < best.cost) best = { from, cost };
      }
      out.push(best.from);
      end = side > 0 ? [best.from + long - fade, 1] : [best.from + fade, -1];
      seen = [best.from, best.from + long];
    }
    return out;
  };
  const first = half(1, Math.ceil(n / 2));
  const parts = [...first, ...half(-1, n - first.length).reverse()].map((from, k) => ({ from: k * (long - fade), to: k * (long - fade) + long, way: from, runs: 1 }));
  // At both edges it runs back like in a mirror. All that is small goes over into the next part within a few degrees. The colours behind it, see calmOf,
  // and the height of the hills do it more gently.
  const fewer = clamp(round((back * RAD) / (long - fade)), 0, n - 1);
  const until = open - fewer * (long - fade);
  const all = [{ from: 0, to: fade, way: right, runs: -1 }, ...parts.slice(0, n - fewer), { from: until - fade, to: open, way: left + open - until + fade, runs: -1 }];
  const gently = Math.min(16 * RAD, 0.9 * (long - fade));
  const rim = Math.min(EDGE, fade);
  const seen = (x, q) => { const way = x.way + (q - x.from) * x.runs; return way < left ? [2 * left - way, -x.runs] : way > right ? [2 * right - way, -x.runs] : [way, x.runs]; };
  const turns = all.slice(1).map((x, k) => {
    const middle = (x.from + all[k].to) / 2;
    const atEdge = k === 0 || (k === all.length - 2 && !fewer);
    const during = (long) => (k === 0 ? [0, long] : atEdge ? [open - long, open] : [middle - long / 2, middle + long / 2]);
    return { quick: during(atEdge ? rim : fade), slow: during(gently), sky: during(Math.min(CLOUDS, gently)) };
  });
  // The clouds over the part k of them. They get longer from the edge at which it turns round. The runs that begin at an edge of the picture can go on past
  // its middle and even past the other edge, and stay with the one they began at all along: otherwise the clouds jump there, with an upright line in the sky.
  const above = (k, q) => {
    if (k === 0) return [Math.max(left, right - LONGER * q), -LONGER];
    if (k === all.length - 1) return [Math.min(right, left + LONGER * (open - q)), -LONGER];
    const [way, runs] = seen(all[k], q);
    return runs > 0 ? [way, runs] : [way > (left + right) / 2 ? right - LONGER * (right - way) : left + LONGER * (way - left), -LONGER];
  };
  const list = new Float32Array(TURNS * 16);
  const lineAt = (way, k) => { const x = clamp(((way - left) / own) * COLUMNS - 0.5, 0, COLUMNS - 1.001); return mix(columns[Math.floor(x)].lines[k], columns[Math.floor(x) + 1].lines[k], x - Math.floor(x)); };
  for (let i = 0; i < TURNS; i += 1) {
    const q = ((i + 0.5) / TURNS) * open;
    const k = turns.findIndex(({ slow }) => q < slow[1]);
    const turn = k >= 0 && q >= turns[k].slow[0] ? turns[k] : null;
    const two = turn ? [k, k + 1] : [0, 1].map(() => (k < 0 ? all.length - 1 : k));
    const [a, b] = two.map((n) => seen(all[n], q));
    const [quick, slow, sky] = turn ? [turn.quick, turn.slow, turn.sky].map(([x, y]) => ease((q - x) / (y - x))) : [0, 0, 0];
    list.set([...a, ...b], i * 4);
    list.set([quick, slow, ...[0, 1].map((n) => mix(lineAt(a[0], n), lineAt(b[0], n), slow))], (TURNS + i) * 4);
    list.set([1 - ease(q / open / 0.5 - 0.5), mix(lineAt(a[0], 2), lineAt(b[0], 2), slow), sky, 0], (TURNS * 2 + i) * 4);
    list.set(two.flatMap((n) => above(n, q)), (TURNS * 3 + i) * 4);
  }
  return list;
}

// ---------- Everything of one background ----------
// small: a small copy of all of it, near: its lower part as large as it is. Both as bytes, see above. back: see wayAround.
export function surroundings(small, near, at, both = false, back = 0) {
  const reach = 0.075 * at.begin;
  const tones = tonesOf(small, at);
  const ground = softGround(small, at, reach);
  const { share = null, colours = null } = kindsOf(ground, at, both) ?? {};
  const { width, height } = small;
  const lookUp = (list) => (u, v) => list[clamp(Math.floor(v * height), 0, height - 1) * width + clamp(Math.floor(u * width), 0, width - 1)];
  const pieces = near ? (share ? [0, 1].map((k) => pieceOf(near, at, ((g) => (u, v) => (k ? g(u, v) : 1 - g(u, v)))(lookUp(share)), reach, k ? [...colours].reverse() : colours)) : [pieceOf(near, at, () => 1, reach)]) : [];
  const columns = columnsOf(small, tones, at);
  return { tones, ground, share, colours, reach, pieces, patches: patchesIn(ground, at), way: wayAround(at, columns, back), plain: back ? wayAround(at, columns) : null, lines: columns.map((c) => c.lines), calm: calmOf(small, at, columns) };
}

// ---------- The shader ----------
// One layer over the whole screen. Every point of it looks along its own ray: onto the ground, or into the distance, which stands all around.
export const AROUND_VERTEX = `
  uniform vec3 ahead, across, upward; // the ray of the middle of the screen, and what comes to it at its right and at its upper edge
  varying vec3 ray;
  void main() { ray = ahead + across * position.x + upward * position.y; gl_Position = vec4(position.xy, 0., 1.); }
`;
// It needs toLight() and bright() from the engine.
export const AROUND_FRAGMENT = `
  uniform sampler2D place, tone, soil, way, lines, calm, pieceA, pieceB; // the background, without its details, its ground, where it goes on, how high its hills are, its calm colours, and pieces of its ground
  uniform vec4 crop;
  uniform vec2 screen; // its size in points while the viewer stands where the background was seen, otherwise nothing
  uniform float fine, points; // how many times (as a power of two) the background is finer than the screen, and how many points high that is
  uniform vec4 lens; // how wide and how high it is at one metre, where its horizon is, and how high the eyes were
  uniform vec4 edge; // the directions of its left and right edge, and its upper and lower edge in heights of the screen
  uniform vec4 piece; // how many times each piece fits into a metre, how many there are, and how far ahead the ground begins
  uniform vec3 from, rayX, rayY; // where the viewer is, and how the ray changes from one point of the screen to the next
  uniform float soft, patches; // how gently the picture ends at its lower edge, as a share of the way to it, and how uneven the ground is
  uniform vec2 grains; // how many metres one point of each piece really covers
  uniform float above; // 1 when they were painted by somebody who looked down at the ground, see above.js
  uniform vec2 kinds; // how green the ground is in the middle between both pieces, and how much greener the second one, see kindsAre
  uniform float reach; // how far away the ground is where the picture ends at the top, when that is still below the horizon
  uniform float told; // 1 when its alpha says how much of the ground is grass, for the shoes that stand in it, see in-the-grass.js
  uniform float even; // for whoever paints the place anew from here, see nearer.js: only what is large is left of the ground
  varying vec3 ray;
  const float FAR = ${FAR.toFixed(1)}, ROUND = 6.2831853, LOWEST = ${LOWEST.toFixed(4)};
  vec2 uvOf(vec2 p) { return crop.xy + p * crop.zw; }
  vec2 chance(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }

  float cloudy(vec2 p) {
    vec2 i = floor(p), f = fract(p), k = f * f * (3. - 2. * f);
    return mix(mix(chance(i).x, chance(i + vec2(1., 0.)).x, k.x), mix(chance(i + vec2(0., 1.)).x, chance(i + 1.).x, k.x), k.y) * 2. - 1.;
  }

  // Beyond its edges: which direction of the picture is seen there and whether it runs back, for the two parts that are seen there (a), how much of
  // the second one, of its calm colours and of its sky (much), how high the hills are there (hills), see linesOf, and how much the right edge of the
  // picture counts for the light (share). sky: the same as a for the clouds.
  void elsewhere(float az, out vec4 a, out vec4 sky, out vec3 much, out vec3 hills, out float share) {
    float open = ROUND - edge.y + edge.x;
    float q = (az > edge.y ? az - edge.y : az - edge.y + ROUND) / open * ${TURNS}.;
    float i = clamp(floor(q), 0., ${TURNS}. - 1.), d = (q - i - .5) * open / ${TURNS}.;
    a = texelFetch(way, ivec2(int(i), 0), 0); sky = texelFetch(way, ivec2(int(i), 3), 0);
    // What stands between two of the directions is in between, except where the next part begins.
    float k = d / (open / ${TURNS}.);
    int here = int(i), next = int(clamp(i + sign(k), 0., ${TURNS}. - 1.));
    vec4 b = texelFetch(way, ivec2(here, 1), 0), c = texelFetch(way, ivec2(here, 2), 0), e = texelFetch(way, ivec2(next, 1), 0), f = texelFetch(way, ivec2(next, 2), 0);
    if (abs(e.y - b.y) > .5) { e.xy = b.xy; f.z = c.z; }
    b = mix(b, e, abs(k)); c = mix(c, f, abs(k));
    much = vec3(b.xy, c.z); hills = vec3(b.zw, c.y); share = c.x;
    a.xz = clamp(a.xz + d * a.yw, edge.x, edge.y); sky.xz = clamp(sky.xz + d * sky.yw, edge.x, edge.y);
  }
  float highest(float s) { return atan((lens.z - edge.z) * lens.y * cos(s)); }
  vec3 linesAt(float s, float low, float high) { return clamp(texture2D(lines, vec2((s - edge.x) / (edge.y - edge.x), .5)).xyz, low + .01, high - .01); }
  // While one part goes over into the other, their hills meet at the same height. s: the direction in the picture, up: how high one looks, to: where its
  // hills are meant to be. Gives how high that is in the picture.
  float bent(float s, float up, vec3 to) {
    float high = highest(s), low = min(LOWEST, high - .04);
    if (up <= low || up >= high) return up;
    // Not more than a few degrees, or the sky above would look torn. Then they rather don't meet.
    vec3 own = linesAt(s, low, high);
    to = clamp(own + clamp(to - own, -.09, .09), low + .01, high - .01);
    if (up < to.x) return mix(low, own.x, (up - low) / (to.x - low));
    if (up < to.y) return mix(own.x, own.y, (up - to.x) / max(1e-4, to.y - to.x));
    if (up < to.z) return mix(own.y, own.z, (up - to.y) / max(1e-4, to.z - to.y));
    return mix(own.z, high, (up - to.z) / (high - to.z));
  }
  // Its calm colours in a direction and at a height, see calmOf.
  vec3 calmAt(float s, float up) {
    float high = highest(s), low = min(LOWEST, high - .04), deep = min(-atan((edge.w - lens.z) * lens.y), low - .05);
    vec3 own = linesAt(s, low, high);
    float v = up < low ? mix(${BANDS[0]}., ${BANDS[1]}, (up - deep) / (low - deep)) : up < own.x ? mix(${BANDS[1]}, ${BANDS[2]}, (up - low) / (own.x - low))
      : up < own.y ? mix(${BANDS[2]}, ${BANDS[3]}, (up - own.x) / max(1e-4, own.y - own.x)) : up < own.z ? mix(${BANDS[3]}, ${BANDS[4]}, (up - own.y) / max(1e-4, own.z - own.y))
      : mix(${BANDS[4]}, 1., (up - own.z) / (high - own.z));
    return texture2D(calm, vec2((s - edge.x) / (edge.y - edge.x), v)).rgb;
  }
  // 1 for hills, trees and the ground, 0 for the sky.
  float landAt(float up, vec3 hills) { return 1. - smoothstep(-.009, .009, up - hills.z); }
  vec2 pointAt(float s, float up) { return vec2(.5 + tan(s) / lens.x, clamp(lens.z - tan(up) / (cos(s) * lens.y), edge.z, edge.w)); }
  vec3 tones(vec2 p) { return max(vec3(1e-4), texture2D(tone, uvOf(p)).rgb); }
  // The light of the edges that a part of the picture goes on from, for a point of it (in the direction s and at the height own): how many times as bright
  // it gets, in the sky by the colours of the sky, and otherwise by those of the ground. up: at which height it is seen now.
  vec3 lightOf(float s, float own, float up, float share, float land) {
    vec2 p = pointAt(s, own), e = vec2(.5 + tan(edge.x) / lens.x, .5 + tan(edge.y) / lens.x);
    float above = lens.z - .02, low = max(lens.z + .02, p.y);
    vec2 h = clamp(lens.z - tan(up) / (cos(edge.xy) * lens.y), edge.z, max(edge.z, above));
    vec3 sky = mix(tones(vec2(e.x, h.x)), tones(vec2(e.y, h.y)), share) / tones(vec2(p.x, min(p.y, above)));
    vec3 hills = mix(tones(vec2(e.x, low)), tones(vec2(e.y, low)), share) / tones(vec2(p.x, low));
    // The brightness changes, the colours only half as much: a cloud that is grey already doesn't turn green.
    float l = bright(hills), k = bright(sky);
    return mix(clamp(k, .4, 2.5) * sqrt(clamp(sky / k, .4, 2.5)), clamp(l, .45, 2.2) * sqrt(clamp(hills / l, .4, 2.5)), land);
  }
  // There is only one sun. Whatever is as bright as that in another part of the sky shines less.
  vec3 noSun(vec3 c, vec3 calm_, float land, float beyond) {
    float much = bright(c) / bright(calm_), most = mix(6., 1.7, smoothstep(0., .06, beyond));
    return much > most ? c * mix((most + (much - most) * .12) / much, 1., land) : c;
  }
  // What is seen beyond the edges, out of the two parts there: their calm colours go over into each other slowly, and all that is small quickly and along
  // an uneven line. So there is neither a curtain nor a cloud with two halves. one, two: how they look at the heights own, w: how much is seen of what is
  // small in both, slow: how much of the calm colours of the second one.
  vec3 joined(vec3 one, vec3 two, vec4 a, vec2 own, vec2 w, float slow, float up, float share, float land, float beyond) {
    vec3 calmOne = calmAt(a.x, own.x), calmTwo = calmAt(a.z, own.y);
    one = noSun(one, calmOne, land, beyond) / calmOne; two = noSun(two, calmTwo, land, beyond) / calmTwo;
    vec3 most = vec3(mix(3., 12., land)), small = min(one, most) * w.x + min(two, most) * w.y + max(0., 1. - w.x - w.y);
    return mix(calmOne * lightOf(a.x, own.x, up, share, land), calmTwo * lightOf(a.z, own.y, up, share, land), slow) * small;
  }
  // Grass and stones run back for a much shorter way than hills. near: how close by they are.
  float shorter(float much, vec4 a, float near) { return a.y < 0. ? min(1., much * (1. + 2. * near)) : a.w < 0. ? max(0., 1. - (1. - much) * (1. + 2. * near)) : much; }
  float uneven(float much, vec2 p) { return much <= 0. || much >= 1. ? much : smoothstep(.22, .78, much + (1.5 * cloudy(p) + .9 * cloudy(p.yx * 2.7 + 3.1)) * much * (1. - much)); }

  // How much of both parts is seen in the sky. Clouds that run back as in a mirror are gone before the next ones come, with a bit of calm sky in between.
  vec2 clouds(float much, vec2 p, vec4 a) {
    float m = clamp(much + (cloudy(p) + .6 * cloudy(p.yx * 2.7 + 3.1)) * much * (1. - much), 0., 1.);
    return a.y < 0. ? vec2(1. - smoothstep(0., .5, m), smoothstep(.2, 1., m)) : a.w < 0. ? vec2(1. - smoothstep(0., .8, m), smoothstep(.5, 1., m)) : vec2(1. - m, m);
  }

  // Pieces of the ground as somebody sees them from above, in small parts that overlap, each from somewhere else, so nothing comes again.
  // a: how uv changes over one point of the screen, b: over one point of the picture. What the picture shows already (had) isn't laid once more.
  vec2 spotOf(vec2 i) { // the middle of a part: somewhere in the piece or in one of its mirrored copies, but never across a border
    vec2 c = chance(i);
    return mix(vec2(.22), vec2(.78), c) + floor(chance(i + 71.7) * 2.) - vec2(i.x + .5 * i.y, .8660254 * i.y) / 3.4;
  }
  vec3 partsOf(sampler2D t, vec2 uv, vec4 a, vec4 b, float had) {
    vec2 s = mat2(1., 0., -.57735027, 1.15470054) * uv * 3.4;
    vec2 i = floor(s), f = s - i;
    float z = 1. - f.x - f.y;
    vec3 w = z > 0. ? vec3(z, f.y, f.x) : vec3(-z, 1. - f.y, 1. - f.x);
    vec2 one = z > 0. ? i : i + 1., two = z > 0. ? i + vec2(0., 1.) : i + vec2(1., 0.), three = z > 0. ? i + vec2(1., 0.) : i + vec2(0., 1.);
    w = w * w * w;
    w /= length(w);
    vec2 u = uv + spotOf(one), v = uv + spotOf(two), q = uv + spotOf(three);
    vec3 sum = w.x * textureGrad(t, u, a.xy, a.zw).rgb + w.y * textureGrad(t, v, a.xy, a.zw).rgb + w.z * textureGrad(t, q, a.xy, a.zw).rgb;
    if (had > 0.) sum -= had * (w.x * textureGrad(t, u, b.xy, b.zw).rgb + w.y * textureGrad(t, v, b.xy, b.zw).rgb + w.z * textureGrad(t, q, b.xy, b.zw).rgb);
    return sum;
  }
  // One of the pieces, k times in a metre. Where the screen shows more than there is even in the piece, a smaller copy of it is laid over it: small
  // stones look like large ones. grains: what one point of it covers, in metres.
  vec3 pieceAt(sampler2D t, vec2 g, vec4 a, vec4 b, float had, float k, float grains) {
    vec3 d = partsOf(t, g * k, a * k, b * k, had);
    float finer = smoothstep(1.2, 4., grains / max(length(a.xy), length(a.zw)));
    if (finer > 0.) d += .55 * finer * partsOf(t, g.yx * k * 3.7 + 9.3, a.yxwz * k * 3.7, b.yxwz * k * 3.7, had);
    return d;
  }
  vec3 missing(vec2 g, vec4 a, vec4 b, float had, float second) {
    vec3 d = vec3(0.);
    if (piece.z > .5 && second < .99) d += (1. - second) * pieceAt(pieceA, g, a, b, had, piece.x, grains.x);
    if (piece.z > 1.5 && second > .01) d += second * pieceAt(pieceB, g, a, b, had, piece.y, grains.y);
    return d;
  }

  // What a point of the screen sees of the place: the directions of the picture (a), how much of the second one (much, w), how high its hills are, how much
  // the right edge counts (share), how high one looks (up) and at which heights of the picture that is (own), whether that is land, and how far beyond its
  // edges. Then where in the picture both are (one, two), and how that changes from one point of the screen to the next. For the ground: how much of it the
  // picture doesn't show (bare) and how far ahead it is there (ahead). For the sky: how high above the picture (over), how much softer it is (far), and
  // which of its smaller copies is right for that (copy_).
  struct Seen { vec4 a; vec3 much, hills; vec2 w, own, one, oneX, oneY, two, twoX, twoY; float share, up, land, beyond, bare, ahead, over, top, far, copy_; };

  // Where in the picture a spot of the ground is that is r metres away in one of its directions (s). u: the way from the viewer to the spot that is drawn.
  // The same step is taken there as here: as far away from the viewer, and as far across (px, py). up: how high it is in the picture.
  vec2 spotAt(float s, float runs, float r, vec2 u, vec2 gx, vec2 gy, vec3 to, bool outside, out float up, out vec2 px, out vec2 py) {
    vec2 src = r * vec2(sin(s), cos(s)), w = vec2(u.y, -u.x), su = vec2(sin(s), cos(s)), sw = vec2(cos(s), -sin(s)) * runs;
    src.y = clamp(src.y, piece.w * 1.001, reach);
    vec2 p = vec2(.5 + src.x / (src.y * lens.x), lens.z + lens.w / (src.y * lens.y));
    up = -atan(lens.w / r);
    if (outside && up > LOWEST) { up = bent(s, up, to); p = pointAt(s, up); }
    vec2 dx = su * dot(gx, u) + sw * dot(gx, w), dy = su * dot(gy, u) + sw * dot(gy, w);
    px = vec2((dx.x - src.x * dx.y / src.y) / (src.y * lens.x), -lens.w * dx.y / (src.y * src.y * lens.y)) * crop.zw;
    py = vec2((dy.x - src.x * dy.y / src.y) / (src.y * lens.x), -lens.w * dy.y / (src.y * src.y * lens.y)) * crop.zw;
    return uvOf(p);
  }
  // g: a spot of the ground, to the right and ahead. gx, gy: how it changes from one point of the screen to the next.
  Seen down(vec2 g, vec2 gx, vec2 gy) {
    float begin = piece.w, r = max(1e-3, length(g)), az = atan(g.x, g.y);
    vec2 u = g / r;
    bool outside = az < edge.x || az > edge.y;
    Seen s;
    s.a = vec4(az, 1., az, 1.); s.w = vec2(1., 0.); s.much = vec3(0.); s.hills = vec3(0.); s.share = 0.; s.ahead = g.y; s.beyond = max(edge.x - az, az - edge.y); s.over = 0.; s.top = 0.; s.far = 0.; s.copy_ = 0.;
    vec4 sky = s.a;
    if (outside) { elsewhere(az, s.a, sky, s.much, s.hills, s.share); s.ahead = r * cos(az > 0. ? edge.y : edge.x); }
    // Nothing of the picture itself is seen where it begins further ahead. There, what is at its lower edge goes on straight: a path in the middle runs on
    // between the feet of the viewer, and behind them. The same where the picture ends before the horizon.
    s.bare = max(1. - smoothstep(begin, begin * (1.001 + soft), s.ahead), smoothstep(0., .12 * begin, begin - g.y) * (1. - smoothstep(1.2 * begin, 2.4 * begin, r)));
    s.bare = max(s.bare, smoothstep(reach * (.999 - soft), reach, s.ahead));
    // One doesn't fade into the other. They meet along a line as uneven as the grass is.
    if (s.bare > 0. && s.bare < 1.) s.bare = smoothstep(.3, .7, s.bare + .34 * cloudy(g * 21. / begin) + .22 * cloudy(g.yx * 57. / begin));
    s.up = -atan(lens.w / r); s.land = landAt(s.up, s.hills);
    s.a.xz = mix(sky.xz, s.a.xz, s.land);
    s.much.x = uneven(shorter(s.much.x, s.a, smoothstep(.1, .25, -s.up)), vec2(az * 38., log(r) * 22.));
    s.w = mix(clouds(s.much.z, vec2(az, s.up) * 20., sky), vec2(1. - s.much.x, s.much.x), s.land);
    s.one = spotAt(s.a.x, s.a.y, r, u, gx, gy, s.hills, outside, s.own.x, s.oneX, s.oneY);
    s.two = spotAt(s.a.z, s.a.w, r, u, gx, gy, s.hills, outside, s.own.y, s.twoX, s.twoY);
    return s;
  }
  // How much of what stood upright at a spot of the ground (at) has to go, because it lies there as a streak that many times longer than it was painted
  // (longer). Whoever looks steeply down sees that sooner than somebody who looks ahead over the meadow, where blades do stand up.
  float streaks(float longer, vec3 at) {
    float steep = 1. - smoothstep(1.2, 1.7, length(at - from) / max(.05, from.y));
    return above * smoothstep(mix(2., 1.35, steep), mix(3.4, 2.1, steep), longer);
  }
  // The colours of the ground without its blades and stones: what is narrower than two hands is gone. r: how far away it is.
  vec3 calmed(vec2 uv, float r) {
    vec2 size = vec2(textureSize(place, 0));
    float n = max(0., log2(.2 * crop.z * size.x / (r * lens.x)));
    vec2 d = .75 * exp2(n) / size;
    return toLight((2. * textureLod(place, uv, n).rgb + textureLod(place, uv + d, n).rgb + textureLod(place, uv - d, n).rgb + textureLod(place, uv + vec2(d.x, -d.y), n).rgb + textureLod(place, uv - vec2(d.x, -d.y), n).rgb) / 6.);
  }
  vec3 ground(Seen s, vec3 one, vec3 two, vec2 g, vec2 gx, vec2 gy) {
    float begin = piece.w, r = max(1e-3, length(g)), ahead_ = clamp(s.ahead, begin * 1.001, reach), way_ = s.much.x > .5 ? s.a.z : s.a.x;
    vec2 u = g / r, w = vec2(u.y, -u.x);
    vec3 c = s.beyond > 0. ? joined(one, two, s.a, s.own, s.w, s.much.y, s.up, s.share, s.land, 1.) : one;
    float second = texture2D(soil, uvOf(vec2(.5 + tan(way_) / lens.x, lens.z + lens.w / (clamp(r * cos(way_), begin * 1.001, reach) * lens.y)))).a;
    if (s.bare > 0.) {
      vec2 q = g / begin;
      vec4 low = texture2D(soil, uvOf(vec2(.5 + clamp(g.x / ahead_, tan(edge.x), tan(edge.y)) / lens.x, lens.z + lens.w / (ahead_ * lens.y))));
      c = mix(c, low.rgb * exp(patches * 1.9 * (cloudy(q * 3.1) + .6 * cloudy(q.yx * 7.3 + 4.7))), s.bare);
      second = mix(second, low.a, s.bare);
    }
    // What one point of the picture covers on the ground, away from the viewer and across, and what one point of the screen does.
    vec2 had = s.ahead * lens.y / points * vec2(r / lens.w, 1.);
    vec2 has = vec2(length(vec2(dot(gx, u), dot(gy, u))), length(vec2(dot(gx, w), dot(gy, w))));
    float need = max(smoothstep(0., .1, s.bare), smoothstep(1.05, 1.9, max(had.x / has.x, had.y / has.y)));
    // Blades stand up. Whoever looks ahead over a meadow sees them from the side, but in the piece they lie, and their thin lines across would look as if somebody
    // had scratched the grass. So only a little of it is taken there, and no more in one direction than in the other.
    float lying = kinds.y == 0. ? 0. : (1. - s.bare) * smoothstep(1.2, 1.7, length(vec3(g.x, 0., -g.y) - from) / max(.05, from.y)) * (kinds.y > 0. ? second : 1. - second);
    need *= 1. - .6 * lying;
    // The ground was seen flat, so blades that stood upright lie on it. Seen from close by they would be streaks, several times as long as they were painted. So
    // only the colour of the ground stays there, and the blades come from the piece.
    float flat_ = (1. - s.bare) * streaks((had.x * has.y) / (had.y * has.x), vec3(g.x, 0., -g.y));
    vec3 low = c;
    if (flat_ > 0. || (need > 0. && even <= 0.)) {
      low = calmed(s.one, r);
      if (s.beyond > 0.) low = joined(low, calmed(s.two, r), s.a, s.own, s.w, s.much.y, s.up, s.share, s.land, 1.);
    }
    if (flat_ > 0.) {
      if (kinds.y != 0.) second = mix(second, clamp((log((low.g + .0015) / (low.r + .0015)) - kinds.x) / kinds.y + .5, 0., 1.), flat_);
      c = mix(c, low, flat_); need = max(need, flat_);
      had = mix(had, max(had, vec2(.2 * r / lens.w, .2)), flat_);
    }
    // Whoever paints the place anew gets soft tufts in their real size instead, and makes grass or earth out of them.
    if (even > 0.) return c * exp(.5 * cloudy(g * 1.7) + .4 * cloudy(g.yx * 5.3 + 3.1) + .3 * cloudy(g * .45 + 7.7));
    if (need <= 0. || piece.z < .5) return c;
    had = max(had, has);
    had = mix(had, has * min(had.x / has.x, had.y / has.y), lying * (1. - flat_));
    vec3 more = missing(g, vec4(gx, gy), vec4(u * had.x, w * had.y), 1. - s.bare, second);
    vec3 m = max(vec3(.04), 1. + need * more);
    // Where a bright blade of the picture crosses a bright one of the piece, one is laid over the other. Taken times each other they would glitter like glass.
    return c * m - max(c - low, 0.) * max(m - 1., 0.);
  }

  // How often a ray fits into the way to the round wall in which all that is far away stands.
  float farAlong(vec3 d) {
    float k = max(1e-9, dot(d.xz, d.xz)), l = dot(from.xz, d.xz), m = dot(from.xz, from.xz) - FAR * FAR;
    return (sqrt(max(0., l * l - k * m)) - l) / k;
  }
  Seen away(vec3 d) {
    // Where the ray meets that wall, and where that was seen from the first spot.
    vec3 w = from + d * farAlong(d);
    float az = atan(w.x, -w.z);
    Seen s;
    s.a = vec4(az, 1., az, 1.); s.w = vec2(1., 0.); s.much = vec3(0.); s.hills = vec3(0.); s.share = 0.; s.up = atan((w.y - lens.w) / FAR); s.beyond = max(edge.x - az, az - edge.y); s.bare = 0.; s.ahead = FAR; s.far = 0.; s.copy_ = 0.;
    vec4 sky = s.a;
    if (s.beyond > 0.) elsewhere(az, s.a, sky, s.much, s.hills, s.share);
    // Above its upper edge the sky goes on with what is right below it, softer and softer.
    float high = s.beyond > 0. ? mix(highest(edge.x), highest(edge.y), s.share) : highest(az);
    s.over = s.up - high; s.top = high;
    if (s.over > 0.) {
      float band = .45 * max(.05, high);
      float turned = abs(mod(s.over, 2. * band) - band);
      s.up = high - (band - turned);
      s.far = smoothstep(0., mix(.02, .7, smoothstep(0., .25, high)), s.over);
      // Where it turns round a second time, further up, a cloud would be cut and stand against its own mirror image like an arrow. So it is quite soft there,
      // but never so soft that hills which are close below in the picture shine into it.
      float hill = s.beyond > 0. ? s.hills.z : linesAt(az, min(LOWEST, high - .04), high).z;
      float softest = log2(max(1., .4 * (high - band - hill) * crop.w * float(textureSize(place, 0).y) / lens.y));
      s.copy_ = min(4. * (1. - smoothstep(0., .4 * band, turned)), max(0., softest - fine - 6. * s.far));
    }
    s.land = landAt(s.up, s.hills);
    s.own = vec2(s.up);
    if (s.beyond > 0.) {
      s.a.xz = mix(sky.xz, s.a.xz, s.land);
      s.much.x = uneven(s.much.x, vec2(az, s.up) * 48.);
      s.w = mix(clouds(s.much.z, vec2(az, s.up) * 20., sky), vec2(1. - s.much.x, s.much.x), s.land);
      s.own = vec2(bent(s.a.x, s.up, s.hills), bent(s.a.z, s.up, s.hills));
    }
    s.copy_ += fine + 6. * s.far;
    s.one = uvOf(pointAt(s.a.x, s.own.x)); s.two = uvOf(pointAt(s.a.z, s.own.y));
    s.oneX = s.oneY = s.twoX = s.twoY = vec2(0.);
    return s;
  }
  // Above its upper edge the clouds run back as in a mirror, but not the light: otherwise a sky that gets darker towards the top would get brighter again
  // from there on, with a dark line across it. Its calm colours stay as they are at the edge, and go on a little in the way in which they change below it.
  vec3 higher(Seen s) {
    vec2 high = s.beyond > 0. ? vec2(bent(s.a.x, s.top, s.hills), bent(s.a.z, s.top, s.hills)) : vec2(s.top);
    vec3 now = calmAt(s.a.x, s.own.x), edge_ = calmAt(s.a.x, high.x), below = calmAt(s.a.x, high.x - .1);
    if (s.beyond > 0.) { now = mix(now, calmAt(s.a.z, s.own.y), s.much.y); edge_ = mix(edge_, calmAt(s.a.z, high.y), s.much.y); below = mix(below, calmAt(s.a.z, high.y - .1), s.much.y); }
    return edge_ / now * pow(clamp(edge_ / below, .75, 1.1), vec3(1.6 * (1. - exp(-s.over / .16))));
  }
  vec3 distant(Seen s, vec3 one, vec3 two) {
    vec3 c = s.beyond > 0. ? joined(one, two, s.a, s.own, s.w, s.much.y, s.up, s.share, s.land, s.beyond) : one;
    if (s.over > 0.) c *= higher(s);
    if (s.far <= 0.) return c;
    // Right above the viewer all directions meet, so there it has only one colour.
    vec3 top = (tones(vec2(.2, edge.z)) + tones(vec2(.5, edge.z)) + tones(vec2(.8, edge.z))) / 3.;
    vec3 there = s.beyond > 0. ? mix(tones(vec2(.5 + tan(edge.x) / lens.x, edge.z)), tones(vec2(.5 + tan(edge.y) / lens.x, edge.z)), s.share) : tones(vec2(.5 + tan(s.a.x) / lens.x, edge.z));
    return mix(c, mix(there, top, smoothstep(.1, .7, s.over)), s.far * mix(.88, 1., smoothstep(.25, .75, s.over)));
  }

${NEARER}${WIND}
  void main() {
    if (screen.x > 0.) {
      vec2 p = gl_FragCoord.xy / screen;
      vec2 uv = uvOf(vec2(p.x, 1. - p.y));
      gl_FragColor = vec4(toLight(texture2D(place, uv).rgb), mix(1., textureLod(leaf, uv, 0.).r, told));
      return;
    }
    float t = from.y / max(1e-5, -ray.y);
    vec2 g = vec2(from.x + ray.x * t, -from.z - ray.z * t), along = vec2(ray.x, -ray.z) * t * t / from.y;
    vec2 gx = vec2(rayX.x, -rayX.z) * t + along * rayX.y, gy = vec2(rayY.x, -rayY.z) * t + along * rayY.y;
    bool below = ray.y < -1e-5 && dot(g, g) < FAR * FAR;
    Seen s;
    vec3 look = ray;
    float grass = 0.;
    vec2 spot = g, blown = vec2(0.); // where it is when no wind blows, and how far the wind takes the tips of blades there
    if ((wind.x > 0. || told > 0.) && below) {
      s = down(g, gx, gy);
      vec2 low = uvOf(vec2(.5 + clamp(g.x / clamp(s.ahead, piece.w * 1.001, reach), tan(edge.x), tan(edge.y)) / lens.x, lens.z + lens.w / (clamp(s.ahead, piece.w * 1.001, reach) * lens.y)));
      vec2 much = vec2(mix(dot(s.w, vec2(textureLod(leaf, s.one, 0.).r, textureLod(leaf, s.two, 0.).r)), textureLod(leaf, low, 0.).r, s.bare), 0.);
      if (wind.x > 0.) {
        float metre = crop.w * float(textureSize(place, 0).y) / (lens.y * length(vec3(g, lens.w))), near_ = max(0., log2(${TIPS[0]} * metre)), wide = max(1., log2(${TIPS[1]} * metre));
        much.y = dot(s.w, vec2(tipOf(textureLod(place, s.one, near_).rgb, textureLod(place, s.one, wide).rgb), tipOf(textureLod(place, s.two, near_).rgb, textureLod(place, s.two, wide).rgb)));
        much.y = mix(much.y, .5, s.bare);
      }
      grass = much.x;
      // Right below somebody's eyes a few millimetres are a lot, and far away nobody sees them.
      if (wind.x > 0.) { float off_ = length(vec3(g.x, 0., -g.y) - from); blown = mix(.4, 1., smoothstep(1., 2.6, off_)) * (1. - smoothstep(4., 8., off_)) * sway(g); g -= much.x * much.y * blown; }
    } else if (wind.x > 0.) look = drifted(ray);
    // From afar the ground was seen flat, so a point of the picture is much longer than it is wide there, and whatever stands upright lies on the ground a
    // metre long. From close by that would be streaks, and somebody who paints the place anew would paint them too.
    float coarse = below ? even * max(.03 * length(g), dot(g, g) / lens.w * lens.y / (crop.w * float(textureSize(place, 0).y))) : 0.;
    bool rough = coarse > max(length(gx), length(gy));
    if (rough) s = down(g, vec2(coarse, 0.), vec2(0., coarse)); else if (below) s = down(g, gx, gy); else s = away(look);
    // The picture is looked up here, for every point, and not only where there is ground: to find out how coarse it may be, some renderers look at four
    // points at a time, and two of them can be ground while the others are sky.
    vec3 one = textureGrad(place, s.one, s.oneX, s.oneY).rgb, two = textureGrad(place, s.two, s.twoX, s.twoY).rgb;
    if (!below) { one = textureLod(place, s.one, s.copy_).rgb; two = textureLod(place, s.two, s.copy_).rgb; }
    vec3 c = below ? ground(s, toLight(one), toLight(two), g, gx, gy) : distant(s, toLight(one), toLight(two));
    if (many > 0) {
      vec3 at, atX, atY;
      vec2 has = vec2(textureSize(place, 0)), px = s.oneX * has, py = s.oneY * has;
      if (rough) { px = (s.oneX * gx.x + s.oneY * gx.y) / coarse * has; py = (s.oneX * gy.x + s.oneY * gy.y) / coarse * has; }
      if (below) { at = vec3(spot.x, 0., -spot.y); atX = vec3(gx.x, 0., -gx.y); atY = vec3(gy.x, 0., -gy.y); }
      else {
        float far = farAlong(look), by = crop.w * has.y / points;
        at = from + look * far; atX = rayX * far; atY = rayY * far; px = vec2(by, 0.); py = vec2(0., by);
      }
      // What the picture doesn't show itself, but what goes on beyond it, only counts where nobody else has seen anything.
      float goneOn = max(goesOn(s.beyond), max(s.bare, goesOn(s.over)));
      vec2 beside = besideIt(s.beyond, below ? spot.x : look.x);
      // Far away its small clouds are flatter than a point of the picture, and one would see fine lines across where two paintings meet.
      float off_ = length(at - from), grain = below ? (1. - smoothstep(8., 14., off_)) * cloudy(spot * 3.1) + .6 * (1. - smoothstep(4., 7.5, off_)) * cloudy(spot.yx * 9.7) : cloudy(ray.xy / length(ray) * 31.);
      // How it suits the end of the way, and how much of it is shown yet as it suits the beginning.
      float early = 1. - judgeLate;
      vec3 own = c;
      float leaf_ = grass;
      for (int n = 0; n < 2; n += 1) {
        if (n == 0 ? early >= 1. : early <= 0.) continue;
        vec4 judge = judgeOf(at, float(n));
        float its = leaf_;
        vec3 so = fromNearer(own, amiss(at, vec3(0., lens.w, 0.), judge.xyz, px, py), 1. - goneOn, beside, at, judge, atX, atY, grain, blown, its);
        c = n == 0 ? so : mix(c, so, early); grass = n == 0 ? its : mix(grass, its, early);
      }
    }
    gl_FragColor = vec4(c, mix(1., grass, told));
  }
`;
