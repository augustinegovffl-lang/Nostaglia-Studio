// The eyes of a flat picture, once somebody has clicked on its pupils, see find-eyes.js. Then the iris can look elsewhere and the lids can close, out of
// nothing but the points of the picture itself: the iris is the one that was drawn, the white goes on behind it as it is around it, and the lid has the
// colour of the skin above. As long as nobody looks elsewhere, not one point of the picture is changed.
//
// An eye: { x, y, rx, ry, edge, right, lid }. x and y are where the middle of its iris is, in parts of the picture. Everything else is in heights of the
// picture, seen from there: how large the iris is, and the line around the opening, from the left corner over the upper lid to the right corner (the
// point with the number right) and back below. lid: its colour, only when somebody has chosen another one than the skin above.
//
// Only numbers in and out, no page, so tests can look at it. pixels: { data, width, height }, four numbers from 0 to 255 for every point.
import { edgeOf, inside as inward, wholeIris } from './whole-iris.js';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, w) => a + (b - a) * w;
export const middle = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
export const soft = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const RGB = [0, 1, 2];
export const MOST_EYES = 4;
// Some equations at once: A times what is looked for is b.
export function solve(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < n; i += 1) {
    let k = i;
    for (let j = i + 1; j < n; j += 1) if (Math.abs(M[j][i]) > Math.abs(M[k][i])) k = j;
    [M[i], M[k]] = [M[k], M[i]];
    if (Math.abs(M[i][i]) < 1e-12) continue;
    for (let j = 0; j < n; j += 1) if (j !== i) { const f = M[j][i] / M[i][i]; for (let c = i; c <= n; c += 1) M[j][c] -= f * M[i][c]; }
  }
  return M.map((row, i) => (Math.abs(row[i]) < 1e-12 ? 0 : row[n] / row[i]));
}

// What somebody has marked, in the form that is saved.
export function cleanEyes(list) {
  const number = (v, least, most) => (Number.isFinite(v) ? Math.round(clamp(v, least, most) * 1e5) / 1e5 : null);
  return (Array.isArray(list) ? list : []).slice(0, MOST_EYES).map((e) => {
    const edge = (Array.isArray(e?.edge) ? e.edge : []).slice(0, 200).map((p) => [number(p?.[0], -1, 1), number(p?.[1], -1, 1)]);
    const eye = { x: number(e?.x, 0, 1), y: number(e?.y, 0, 1), rx: number(e?.rx, 0.0005, 0.5), ry: number(e?.ry, 0.0005, 0.5), edge, right: Math.round(clamp(Number(e?.right) || 1, 1, Math.max(1, edge.length - 1))) };
    if (/^#[0-9a-f]{6}$/i.test(e?.lid ?? '')) eye.lid = e.lid.toLowerCase();
    return edge.length > 3 && Object.values(eye).every((v) => v !== null) && edge.flat().every((v) => v !== null) ? eye : null;
  }).filter(Boolean);
}
// The same eyes in a part of the picture, [x, y, w, h] in points of the whole, which has W times H of them.
export const eyesWithin = (eyes, [x, y, w, h], [W, H]) => eyes.map((e) => ({ ...e, x: (e.x * W - x) / w, y: (e.y * H - y) / h, rx: (e.rx * H) / h, ry: (e.ry * H) / h, edge: e.edge.map((p) => p.map((v) => (v * H) / h)) }));

// The colour between the points of a square, three numbers for each.
export function at({ size, lab: from }, x, y, out) {
  const [fx, fy] = [clamp(x - 0.5, 0, size - 1.001), clamp(y - 0.5, 0, size - 1.001)];
  const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
  const [u, v] = [fx - x0, fy - y0];
  const k = (y0 * size + x0) * 3;
  const down = size * 3;
  for (let c = 0; c < 3; c += 1) out[c] = (from[k + c] * (1 - u) + from[k + 3 + c] * u) * (1 - v) + (from[k + down + c] * (1 - u) + from[k + down + 3 + c] * u) * v;
  return out;
}
// The same for one number for each point.
function one({ size, list }, x, y) {
  const [fx, fy] = [clamp(x - 0.5, 0, size - 1.001), clamp(y - 0.5, 0, size - 1.001)];
  const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
  const [u, v] = [fx - x0, fy - y0];
  const k = y0 * size + x0;
  return (list[k] * (1 - u) + list[k + 1] * u) * (1 - v) + (list[k + size] * (1 - u) + list[k + size + 1] * u) * v;
}

// ---------- How somebody can look ----------
// Whether the head leans to the side: both eyes lie on one line. One eye by itself, as in a face that is seen from the side, looks along its own opening, from
// corner to corner. In radians.
export function leanOf(eyes, aspect) {
  if (eyes.length === 1) {
    const { edge, right } = eyes[0];
    const lean = Math.atan2(edge[right][1] - edge[0][1], edge[right][0] - edge[0][0]);
    const [xs, ys] = [0, 1].map((i) => edge.map((p) => inHead(p, lean)[i]));
    return Math.abs(lean) < 0.75 && Math.max(...xs) - Math.min(...xs) > 1.25 * (Math.max(...ys) - Math.min(...ys)) ? lean : 0;
  }
  if (eyes.length !== 2) return 0;
  const [a, b] = [...eyes].sort((p, q) => p.x - q.x);
  const lean = Math.atan2(b.y - a.y, (b.x - a.x) * aspect);
  return Math.abs(lean) < 0.75 ? lean : 0;
}
const inHead = ([x, y], lean) => [Math.cos(lean) * x + Math.sin(lean) * y, -Math.sin(lean) * x + Math.cos(lean) * y];
// Where the iris is when it looks straight ahead, and how far it goes from there to the left, to the right, up and down. Along the head.
export function roomOf(eye, lean = 0) {
  const edge = eye.edge.map((p) => inHead(p, lean));
  const [xs, ys] = [edge.map((p) => p[0]), edge.map((p) => p[1])];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [wide, open] = [right - left, bottom - top];
  const x = (left + right) / 2;
  // Only in a round and open eye it is clear where the middle is. In a sleepy or a narrow one it stays as high as it was drawn.
  const y = open > 2.2 * eye.ry && open > 0.75 * wide ? (top + bottom) / 2 : 0;
  const side = (far) => Math.max(0.3 * eye.rx, far - 0.78 * eye.rx);
  const up = (far) => Math.max(Math.min(0.3 * open, 0.9 * eye.ry), far - 0.92 * eye.ry);
  return { x, y, left: side(x - left), right: side(right - x), up: up(y - top), down: up(bottom - y) };
}
// How far the iris goes for a look, in heights of the picture. x and y from -1 to 1, and 0 is straight ahead. Without them it looks as in the picture.
export function wayOf(eye, look, lean = 0) {
  if (look?.x === undefined && look?.y === undefined) return [0, 0];
  let [x, y] = [look.x ?? 0, look.y ?? 0];
  const far = Math.hypot(x, y);
  if (far > 1) [x, y] = [x / far, y / far];
  const room = roomOf(eye, lean);
  return inHead([room.x + x * (x < 0 ? room.left : room.right), room.y + y * (y < 0 ? room.up : room.down)], -lean);
}
// And the other way round: which look the picture itself has.
export function lookOf(eyes, aspect) {
  if (!eyes.length) return { x: 0, y: 0 };
  const lean = leanOf(eyes, aspect);
  const all = eyes.map((eye) => { const r = roomOf(eye, lean); return [-r.x / (r.x > 0 ? r.left : r.right), -r.y / (r.y > 0 ? r.up : r.down)]; });
  const [x, y] = [0, 1].map((i) => all.reduce((sum, v) => sum + v[i], 0) / all.length);
  const far = Math.max(1, Math.hypot(x, y));
  return { x: Math.round((x / far) * 100) / 100, y: Math.round((y / far) * 100) / 100 };
}
const JUMP = 0.12; // seconds until the eyes are there: they don't glide, they jump
const LIDS = 0.24;
const SHUT = 0.3; // seconds that a blink takes
// Another number for everybody, so that they don't all blink at once.
export const seedOf = (id) => [...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 97;
// Closed eyes for a moment, every few seconds, and now and then twice. seed: see seedOf. leaves: whether a blink that would begin at a moment is left out.
export function blinkAt(t, seed = 1, leaves = () => false) {
  const chance = (n) => { const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };
  const n = Math.floor(t / 3.6);
  const begins = n * 3.6 + 0.7 + chance(n) * 2.3;
  const shut = (since) => (since < 0 || since > SHUT || leaves(t - since) ? 0 : since < 0.09 ? soft(since / 0.09) : since < 0.13 ? 1 : 1 - soft((since - 0.13) / 0.17));
  return Math.max(shut(t - begins), chance(n + 0.5) > 0.75 ? shut(t - begins - 0.42) : 0);
}
// Nobody blinks during a short look, such as a glance to the side, right before it, or while the eyes go back. It would be over before anybody has seen it.
const SHORT = 4; // seconds until the eyes look elsewhere again
const [BEFORE, AFTER] = [0.2, 0.4];
const sparesLooks = (keys) => (from) => keys.some((k, i) => (k.x !== undefined || k.y !== undefined) && keys[i + 1]?.t - k.t <= SHORT && from + SHUT > k.t - BEFORE && from < keys[i + 1].t + AFTER);

// What the eyes do at a moment, for each of them: { x, y: how far the iris has moved, on: how much of the moved eye is shown, side: how far it looks to the side,
// lid: 0 open to 1 closed }. acts: { keys: [{ t, x, y, lid }], blinks }. Before the first of them they look as in the picture.
export function eyesAtTime(acts, eyes, t, { aspect = 1, seed = 1 } = {}) {
  const keys = acts?.keys ?? [];
  const lean = leanOf(eyes, aspect);
  const i = keys.findLastIndex((k) => k.t <= t + 1e-6);
  const [now, before] = [keys[i], keys[i - 1]];
  const since = now && now.t > 0 ? t - now.t : 9;
  const [there, shut] = [soft(since / JUMP), soft(since / LIDS)];
  const lid = Math.max(mix(before?.lid ?? 0, now?.lid ?? 0, shut), acts?.blinks ? blinkAt(t, seed, sparesLooks(keys)) : 0);
  return eyes.map((eye) => {
    const [a, b] = [wayOf(eye, before, lean), wayOf(eye, now, lean)];
    const [x, y] = [mix(a[0], b[0], there), mix(a[1], b[1], there)];
    return { x, y, on: soft(Math.hypot(x, y) / (0.07 * eye.rx)), side: clamp(inHead([x, y], lean)[0] / (2.5 * eye.rx), -1, 1), lid };
  });
}

// ---------- The pieces ----------
// Which part of the picture belongs to an eye, seen from the middle of its iris: [x, y, w, h] in heights.
export function boxOf(eye, edge = 0) {
  const [xs, ys] = [eye.edge.map((p) => p[0]), eye.edge.map((p) => p[1])];
  const [x, y] = [Math.min(...xs) - edge, Math.min(...ys) - edge];
  return [x, y, Math.max(...xs) + edge - x, Math.max(...ys) + edge - y];
}
// How far a point is from the line around the opening. Inside it is more than 0.
function farFrom(edge, x, y) {
  let [far, inside] = [1e9, false];
  for (let i = 0; i < edge.length; i += 1) {
    const [ax, ay] = edge[i];
    const [bx, by] = edge[(i + 1) % edge.length];
    const [ux, uy, px, py] = [bx - ax, by - ay, x - ax, y - ay];
    const q = clamp((px * ux + py * uy) / (ux * ux + uy * uy || 1));
    far = Math.min(far, (px - q * ux) ** 2 + (py - q * uy) ** 2);
    if (ay > y !== by > y && x < (ux * (y - ay)) / uy + ax) inside = !inside;
  }
  return Math.sqrt(far) * (inside ? 1 : -1);
}
// Where the lids are, straight above and below a place along the head. The edge has to be along the head too.
function lidsAt(edge, x) {
  let [top, bottom] = [1e9, -1e9];
  edge.forEach(([ax, ay], i) => { const [bx, by] = edge[(i + 1) % edge.length]; if (ax > x === bx > x) return; const y = ay + ((by - ay) * (x - ax)) / (bx - ax); top = Math.min(top, y); bottom = Math.max(bottom, y); });
  return top > bottom ? null : [top, bottom];
}
// Fills what isn't known from what is around it, smoothly: smaller and smaller copies of only what is known, and back again. known: 0 to 1 for each point.
function fillIn(rgb, known, size) {
  const levels = [{ n: size, rgb: Float32Array.from(rgb, (v, k) => v * known[(k / 3) | 0]), w: Float32Array.from(known) }];
  while (levels.at(-1).n > 1) {
    const { n, rgb: c, w } = levels.at(-1);
    const m = Math.ceil(n / 2);
    const next = { n: m, rgb: new Float32Array(m * m * 3), w: new Float32Array(m * m) };
    for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) { const [a, b] = [y * n + x, (y >> 1) * m + (x >> 1)]; next.w[b] += w[a]; for (const q of RGB) next.rgb[b * 3 + q] += c[a * 3 + q]; }
    levels.push(next);
  }
  for (const l of levels) for (let k = 0; k < l.w.length; k += 1) if (l.w[k] > 0) for (const q of RGB) l.rgb[k * 3 + q] /= l.w[k];
  const p = [0, 0, 0];
  for (let i = levels.length - 2; i >= 0; i -= 1) {
    const [l, small] = [levels[i], levels[i + 1]];
    for (let y = 0; y < l.n; y += 1) for (let x = 0; x < l.n; x += 1) {
      const k = y * l.n + x;
      const sure = clamp(i ? (l.w[k] / 4 ** i) * 2 : l.w[k]);
      if (sure >= 1) continue;
      if (small.n > 1) at({ size: small.n, lab: small.rgb }, (x + 0.5) / 2, (y + 0.5) / 2, p); else for (const q of RGB) p[q] = small.rgb[q];
      for (const q of RGB) l.rgb[k * 3 + q] = mix(p[q], l.rgb[k * 3 + q], sure);
    }
  }
  return levels[0].rgb;
}
// Larger or smaller by r points on every side. Squares are enough for that.
function grown(from, size, r, more) {
  const pass = (list, by) => {
    const to = new Uint8Array(list.length);
    for (let line = 0; line < size; line += 1) {
      const [start, step] = by === 1 ? [line * size, 1] : [line, size];
      const value = (q) => (q < 0 || q >= size ? 0 : list[start + q * step]);
      let run = 0;
      for (let q = -r; q < r; q += 1) run += value(q);
      for (let q = 0; q < size; q += 1) { run += value(q + r); to[start + q * step] = more ? (run > 0 ? 1 : 0) : run === 2 * r + 1 ? 1 : 0; run -= value(q - r); }
    }
    return to;
  };
  return r > 0 ? pass(pass(from, 1), size) : from;
}
// Everything that can be reached from some points without leaving a set of them.
function reached(size, from, allowed) {
  const found = new Uint8Array(size * size);
  const queue = from.filter((k) => allowed(k));
  for (const k of queue) found[k] = 1;
  for (let i = 0; i < queue.length; i += 1) {
    const k = queue[i];
    const x = k % size;
    for (const j of [x > 0 ? k - 1 : -1, x < size - 1 ? k + 1 : -1, k - size, k + size]) if (j >= 0 && j < found.length && !found[j] && allowed(j)) { found[j] = 1; queue.push(j); }
  }
  return found;
}
// A square part of the picture around a point, with size points on each side. half: how far it reaches, in points of the picture. Where several of those fall on
// a new one, they are averaged. Gives { rgb, seen }: the colours, and how much of each point is there at all.
export function partOf({ data, width, height }, x, y, half, size) {
  const [rgb, seen] = [new Float32Array(size * size * 3), new Float32Array(size * size)];
  const step = (2 * half) / size;
  const n = Math.max(1, Math.min(6, Math.round(step)));
  // Where every point is taken from: the one before it, and how far it is on the way to the next. The same for all lines and all columns.
  const along = (middle_) => { const [first, way] = [new Int32Array(size * n), new Float32Array(size * n)]; for (let i = 0; i < size * n; i += 1) { const f = middle_ - half + ((i + 0.5) / n) * step - 0.5; first[i] = Math.floor(f); way[i] = f - first[i]; } return [first, way]; };
  const [[x0, wx], [y0, wy]] = [along(x), along(y)];
  for (let j = 0; j < size; j += 1) for (let i = 0; i < size; i += 1) {
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    for (let v = j * n; v < (j + 1) * n; v += 1) for (let u = i * n; u < (i + 1) * n; u += 1) for (let c = 0; c < 4; c += 1) {
      const qx = x0[u] + (c & 1);
      const qy = y0[v] + (c >> 1);
      if (qx < 0 || qy < 0 || qx >= width || qy >= height) continue;
      const k = (qy * width + qx) * 4;
      const A = (c & 1 ? wx[u] : 1 - wx[u]) * (c >> 1 ? wy[v] : 1 - wy[v]) * data[k + 3];
      r += data[k] * A; g += data[k + 1] * A; b += data[k + 2] * A; a += A;
    }
    const k = j * size + i;
    seen[k] = a / 255 / (n * n);
    if (a > 0) { rgb[k * 3] = r / a; rgb[k * 3 + 1] = g / a; rgb[k * 3 + 2] = b / a; }
  }
  return { rgb, seen };
}

const PAD = 8; // empty points around every piece, so that smaller copies of them don't run into each other
const REACH = 1.45; // so much more than the iris is on its piece, because it doesn't have to be round
// Cuts the eyes of a picture into what they are put together from again. For every eye one row of four square pieces, with four numbers from 0 to 1 for
// each point (colours as they are shown, not amounts of light):
//   0 the white as it goes on behind the iris, up to the lids and the outline, and how much a point belongs to the opening
//   1 the closed lid, and where a point is between the upper lid (0) and the lower one (1)
//   2 the iris, also what a lid hides of it, and its shape, which can be a square just as well
//   3 how far the lids are apart there, compared with where they are furthest apart; how much of the place is taken up by the iris as it was drawn; how much of
//     an iris there would be seen of it, because right at a lid or an outline it goes over into that; and where the eye may change at all
// Gives { size, data, eyes: [{ box, reach, span, line, thick, soft }] }, lengths in heights of the picture, seen from the middle of the iris.
export function piecesOf(pixels, eyes) {
  const H = pixels.height;
  const lean = leanOf(eyes, pixels.width / H);
  const own = 1 / H; // one point of the picture
  // As many points as the picture has there, but not more than it takes.
  const most = Math.max(...eyes.map((eye) => { const [, , w, h] = boxOf(eye); return Math.max(w, h) * H; }));
  const size = clamp(Math.ceil((most * 1.2 + 2 * PAD) / 32) * 32, 128, 384);
  const data = new Float32Array(size * 4 * size * eyes.length * 4);
  const all = eyes.map((eye, row) => {
    const { white, lid, iris, numbers, ...rest } = cut(pixels, eye, lean, size, own);
    const put = (tile, rgb, a) => { for (let j = 0; j < size; j += 1) for (let i = 0; i < size; i += 1) { const [k, o] = [j * size + i, ((row * size + j) * size * 4 + tile * size + i) * 4]; for (const q of RGB) data[o + q] = rgb ? rgb[k * 3 + q] / 255 : 0; data[o + 3] = a ? a[k] : 1; } };
    put(0, white, numbers.open); put(1, lid, numbers.between); put(2, iris, numbers.shape); put(3, numbers.more, numbers.moves);
    return rest;
  });
  return { size, data, eyes: all };
}
function cut(pixels, eye, lean, size, own) {
  const H = pixels.height;
  const r = Math.min(eye.rx, eye.ry);
  const bounds = boxOf(eye);
  // The part of the picture with the skin around the eye.
  const [mx, my] = [bounds[0] + bounds[2] / 2, bounds[1] + bounds[3] / 2];
  const half = Math.max(bounds[2], bounds[3]) / 2 + 1.7 * eye.ry + 8 * own;
  const n = clamp(Math.ceil(2 * half * H * 1.5), 160, 640);
  const part = { size: n, lab: partOf(pixels, eye.x * pixels.width + mx * H, eye.y * H + my * H, half * H, n).rgb };
  const colour = (x, y, out) => at(part, ((x - mx) / half / 2 + 0.5) * n, ((y - my) / half / 2 + 0.5) * n, out);
  const fade = edgeOf({ eye, colour, deep: (x, y) => farFrom(eye.edge, x, y), own, near: own });
  // The piece lies in the middle of its square, and what is around it is there too.
  const tight = boxOf(eye, Math.max(0.1 * r, 2 * own, fade.line + own));
  const box = RGB.slice(0, 2).map((i) => tight[i] - (tight[i + 2] * PAD) / (size - 2 * PAD)).concat([tight[2], tight[3]].map((v) => (v * size) / (size - 2 * PAD)));
  const placeOf = (i, j) => [box[0] + ((i + 0.5) / size) * box[2], box[1] + ((j + 0.5) / size) * box[3]];
  const inIris = (x, y) => Math.hypot(x / eye.rx, y / eye.ry);
  const p = [0, 0, 0];

  // How far inside of the opening a point is. That changes evenly, so a smaller square of it is enough.
  const G = 128;
  const depth = { size: G, list: Float32Array.from({ length: G * G }, (_, k) => farFrom(eye.edge, box[0] + (((k % G) + 0.5) / G) * box[2], box[1] + ((((k / G) | 0) + 0.5) / G) * box[3])) };
  const deep = (x, y) => one(depth, ((x - box[0]) / box[2]) * G, ((y - box[1]) / box[3]) * G);

  const N = size * size;
  const [seen, inside, round] = [new Float32Array(N * 3), new Float32Array(N), new Float32Array(N)];
  for (let j = 0; j < size; j += 1) for (let i = 0; i < size; i += 1) { const k = j * size + i; const [x, y] = placeOf(i, j); seen.set(colour(x, y, p), k * 3); inside[k] = deep(x, y); round[k] = inIris(x, y); }

  // The white without the iris, at first only from where there is certainly no iris, and nothing of the outline.
  const point = Math.max(box[2], box[3]) / size; // one point of the piece, in heights
  const near = Math.max(own, point);
  const enough = (list) => list.reduce((a, b) => a + b, 0) > 0.004 * N;
  let known = null;
  for (const [far, by] of [[REACH, fade.clear], [1.2, fade.clear], [1.2, near], [1.05, 0.5 * near]]) { known = Float32Array.from(inside, (d, k) => (d > by && round[k] > far ? 1 : 0)); if (enough(known)) break; }
  const first = fillIn(seen, known, size);
  const off = Float32Array.from(inside, (_, k) => Math.hypot(...RGB.map((q) => seen[k * 3 + q] - first[k * 3 + q])));
  const rimOf = (by) => [...off].filter((_, k) => inside[k] > by && round[k] > 0.7 && round[k] < 0.88);
  const rim = middle(rimOf(fade.clear)) || middle(rimOf(near)) || 1;
  // What isn't white and hangs together with the middle is the iris. A bright spot in it belongs to it. Right at a lid nobody can tell.
  const allowed = (k) => (round[k] < 0.7 ? inside[k] > 0 : round[k] < REACH && inside[k] > fade.clear && off[k] > 0.5 * rim);
  const start = [];
  for (let k = 0; k < N; k += 1) if (round[k] < 0.6 && inside[k] > 0) start.push(k);
  const body = reached(size, start, allowed);
  const ends = [];
  for (let i = 0; i < size; i += 1) ends.push(i, (size - 1) * size + i, i * size, i * size + size - 1);
  const outside = reached(size, ends, (k) => !body[k]);
  const whole = Uint8Array.from(outside, (v) => (v ? 0 : 1));
  const step = Math.max(1, Math.round((1.4 * near) / point));
  const [wider, inner] = [grown(whole, size, step, true), grown(whole, size, step, false)];
  // Its edge is as soft as in the picture.
  const shape = { size, list: Float32Array.from(whole, (_, k) => (inner[k] ? 1 : wider[k] && round[k] < REACH ? clamp(off[k] / rim) : 0)) };
  // The last trace of its edge has to be gone from the white behind it.
  const behind = grown(whole, size, Math.max(step, Math.round((2.2 * near + 0.05 * r) / point)), true);
  const clean = [[behind, fade.clear], [wider, fade.clear], [behind, near], [wider, near]].map(([mask, by]) => Float32Array.from(inside, (d, k) => (d > by && !mask[k] ? 1 : 0)));
  const many = clean.map((list) => list.reduce((a, b) => a + b, 0));
  const white = fillIn(seen, clean[many[0] > 0.35 * many[1] && many[0] > 0.004 * N ? 0 : many[1] > 0.004 * N ? 1 : many[2] > 0.35 * many[3] ? 2 : 3], size);

  // The iris as a whole.
  const inPiece = (list, x, y) => one(list, ((x - box[0]) / box[2]) * size, ((y - box[1]) / box[3]) * size);
  const pure = { size, lab: Float32Array.from(white) };
  const made = wholeIris({ eye, size, reach: REACH, colour, deep, edge: fade, own: near, isIt: (x, y) => inPiece(shape, x, y), white: (x, y, out) => at(pure, ((x - box[0]) / box[2]) * size, ((y - box[1]) / box[3]) * size, out) });

  // At the lids and the outline the white goes over into them, as softly as it does where it can be seen.
  const more = new Float32Array(N * 3);
  const moves = new Float32Array(N);
  for (let j = 0; j < size; j += 1) for (let i = 0; i < size; i += 1) {
    const k = j * size + i;
    const [x, y] = placeOf(i, j);
    const d = inside[k];
    const much = fade.much(d);
    if (much < 1 && d > -2 * fade.line) {
      const way = inward(deep, x, y, near);
      if (way) { colour(x - way[0] * (d + fade.line), y - way[1] * (d + fade.line), p); for (const q of RGB) white[k * 3 + q] = mix(p[q], white[k * 3 + q], much); }
    }
    more[k * 3 + 1] = 255 * Math.max(made ? made.gone(x, y) : 0, behind[k]);
    more[k * 3 + 2] = 255 * much;
    moves[k] = soft((d + fade.line) / Math.max(0.5 * near, 0.6 * fade.line));
  }
  const numbers = {
    open: Float32Array.from(inside, (d) => clamp(0.5 + (d + own * 0.35) / (1.4 * near))),
    between: new Float32Array(N), more, moves, shape: made?.shape ?? new Float32Array(N),
  };
  const iris = made?.rgb ?? new Float32Array(N * 3);
  // The lids go straight up and down along the head, and at the corners they meet.
  const edge = eye.edge.map((q) => inHead(q, lean));
  const [left, right] = [Math.min(...edge.map((q) => q[0])), Math.max(...edge.map((q) => q[0]))];
  const STEPS = 160;
  const lids = Array.from({ length: STEPS }, (_, i) => lidsAt(edge, mix(left, right, (i + 0.5) / STEPS)) ?? [0, 0]);
  const span = Math.max(1e-9, ...lids.map(([a, b]) => b - a));
  for (let j = 0; j < size; j += 1) for (let i = 0; i < size; i += 1) {
    const [x, y] = inHead(placeOf(i, j), lean);
    const f = clamp(((x - left) / (right - left)) * STEPS - 0.5, 0, STEPS - 1.001);
    const [p0, p1] = [lids[Math.floor(f)], lids[Math.floor(f) + 1]];
    const [top, bottom] = [mix(p0[0], p1[0], f % 1), mix(p0[1], p1[1], f % 1)];
    numbers.between[j * size + i] = clamp((y - top) / Math.max(0.02 * span, bottom - top));
    more[(j * size + i) * 3] = 255 * clamp((bottom - top) / span);
  }
  const { lid, line, thick } = lidOf({ eye, lean, edge, left, right, colour, placeOf, size, own: near });
  return { white, lid, iris, numbers, box, reach: [REACH * eye.rx, REACH * eye.ry], span, line: line.map((v) => v / 255), thick, soft: Math.max(0.7 * near, 0.012 * r) };
}
// The colours of the closed lid. Above an eye there is often a dark line first, and then the skin. What is dark further up is a brow.
function lidOf({ eye, lean, edge, left, right, colour, placeOf, size, own }) {
  const [ROWS, COLUMNS] = [36, 16];
  const high = Math.max(eye.ry * 1.5, own * 6);
  const p = [0, 0, 0];
  const grid = Array.from({ length: COLUMNS }, (_, i) => {
    const x = mix(left, right, 0.14 + (0.72 * (i + 0.5)) / COLUMNS);
    const top = (lidsAt(edge, x) ?? [0])[0];
    return Array.from({ length: ROWS }, (_unused, k) => [...colour(...inHead([x, top - own * 0.5 - ((k + 0.5) / ROWS) * high], -lean), p)]);
  });
  const light = (v) => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  const rows = Array.from({ length: ROWS }, (_, k) => middle(grid.map((col) => light(col[k]))));
  // The line begins right at the edge, otherwise it is something else, such as a brow or a pair of glasses.
  const first = Math.max(3, Math.ceil((Math.max(2.5 * own, 0.18 * eye.ry) / high) * ROWS));
  const dark = Math.min(...rows.slice(0, first));
  const bright = [...rows].sort((a, b) => a - b)[Math.floor(0.8 * ROWS)];
  const outlined = bright - dark > 26;
  const half = (dark + bright) / 2;
  const begin = rows.indexOf(dark);
  const over = rows.findIndex((v, k) => k > begin && v > half);
  const end = !outlined ? Math.min(2, first - 1) : over < 0 ? begin + 1 : over;
  // The skin goes on until something else begins, but a few rows of it are needed.
  const base = middle(rows.slice(end + 1, end + 5));
  const until = rows.findIndex((v, k) => k > end + 5 && Math.abs(v - base) > 22);
  const skin = grid.map((col) => RGB.map((q) => middle(col.slice(end + 1, until < 0 ? ROWS : until).map((v) => v[q]))));
  const chosen = /^#[0-9a-f]{6}$/i.test(eye.lid ?? '') ? [1, 3, 5].map((i) => parseInt(eye.lid.slice(i, i + 2), 16)) : null;
  // Smooth from side to side.
  const even = skin.map((_, i) => RGB.map((q) => { if (chosen) return chosen[q]; let [sum, all] = [0, 0]; skin.forEach((v, k) => { const w = Math.exp(-0.5 * ((k - i) / 2.5) ** 2); sum += w * v[q]; all += w; }); return sum / all; }));
  const lid = new Float32Array(size * size * 3);
  for (let j = 0; j < size; j += 1) for (let i = 0; i < size; i += 1) {
    const [x] = inHead(placeOf(i, j), lean);
    const f = clamp(((x - left) / (right - left || 1) - 0.14) / 0.72) * COLUMNS - 0.5;
    const k = clamp(Math.floor(f), 0, COLUMNS - 1);
    const next = Math.min(COLUMNS - 1, k + 1);
    for (const q of RGB) lid[(j * size + i) * 3 + q] = mix(even[k][q], even[next][q], clamp(f - k)) * (0.95 + (0.05 * j) / size);
  }
  const usual = RGB.map((q) => middle(even.map((v) => v[q])));
  return outlined
    ? { lid, line: RGB.map((q) => middle(grid.map((col) => col[begin][q]))), thick: clamp((end / ROWS) * high, own, 0.6 * eye.ry) }
    : { lid, line: usual.map((v) => v * 0.5), thick: Math.max(0.09 * eye.ry, own * 0.8) };
}

// The colour of one point of an eye, the way the graphics chip works it out too, see EYES in engine.js. now: what eyesAtTime says about this eye. x, y: seen from the
// middle of the iris, in heights. before: the colour in the picture, 0 to 1.
export function eyeColour({ size, data, eyes }, row, now, x, y, before) {
  const { box, reach, span, line, thick, soft: edge } = eyes[row];
  const take = (tile, u, v) => {
    const [fx, fy] = [clamp(u * size - 0.5, 0, size - 1.001), clamp(v * size - 0.5, 0, size - 1.001)];
    const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
    const [a, b] = [fx - x0, fy - y0];
    const o = (i, j) => ((row * size + y0 + j) * size * 4 + tile * size + x0 + i) * 4;
    return [0, 1, 2, 3].map((q) => mix(mix(data[o(0, 0) + q], data[o(1, 0) + q], a), mix(data[o(0, 1) + q], data[o(1, 1) + q], a), b));
  };
  const [u, v] = [(x - box[0]) / box[2], (y - box[1]) / box[3]];
  if (u < 0 || v < 0 || u > 1 || v > 1) return before;
  const white = take(0, u, v);
  const lid = take(1, u, v);
  const more = take(3, u, v);
  let c = before;
  if (now.on > 0) {
    // An eye is a ball, so an iris that looks away is seen from the side.
    const iris = take(2, ((x - now.x) / reach[0] / (1 - 0.12 * now.side ** 2)) * 0.5 + 0.5, ((y - now.y) / reach[1]) * 0.5 + 0.5);
    const beyond = Math.max(Math.abs((x - now.x) / reach[0]), Math.abs((y - now.y) / reach[1])) > 1 ? 0 : 1;
    // Only where the iris was the white goes on, everywhere else it stays as it was drawn. Then the iris at its new place.
    c = c.map((b, q) => mix(b, mix(mix(b, white[q], more[1]), mix(line[q], iris[q], more[2]), iris[3] * beyond), now.on * more[3]));
  }
  if (now.lid > 0) {
    // How far below the edge of the lid it is. A closed one lies on the lower lid, with most of its line above it.
    const far = (lid[3] - now.lid) * Math.max(0.1, more[0]) * span - 0.35 * now.lid * thick;
    const closed = 1 - soft((far + edge) / (2 * edge));
    const dark = closed * soft((far + thick * soft(now.lid / 0.12) + edge) / (2 * edge));
    c = c.map((b, q) => mix(b, mix(mix(b, lid[q], closed), line[q], dark), white[3]));
  }
  return c;
}

// ---------- For the graphics chip ----------
// The same in the language of shaders, for everything that draws such a picture. It needs a uniform vec2 points, how many points the whole picture has.
export const EYES = `
  uniform sampler2D eyes; // the pieces of its eyes, see piecesOf in eyes.js, and lengths in heights of the picture
  uniform vec2 eyeSize; // points of one piece, and how many rows there are
  uniform vec4 eyeSpot[${MOST_EYES}]; // where the middle of its iris is drawn, how soft the edge of its lid is, and how much of the moved eye is shown
  uniform vec4 eyeBox[${MOST_EYES}]; // which part of the picture it is, seen from there: left, top, 1 / width, 1 / height
  uniform vec4 eyeIris[${MOST_EYES}]; // how far the iris has moved, and 1 / how far its piece reaches
  uniform vec4 eyeLid[${MOST_EYES}]; // the colour of its edge, and how far it is closed
  uniform vec3 eyeMore[${MOST_EYES}]; // how far the lids are apart at most, how thick the edge is, and how much of it lies beyond the lower lid
  // edge: the smaller copies are blended between larger points, so nearer to the border the piece beside it would shine through.
  vec4 eyePiece(int row, float tile, vec2 q, float lod) { float edge = .5 * exp2(ceil(lod)) / eyeSize.x; q = clamp(q, edge, 1. - edge); return textureLod(eyes, vec2((tile + q.x) * .25, (float(row) + q.y) / eyeSize.y), lod); }
  // The eyes, looking elsewhere or closed. foot: how much of the picture is behind one point of the screen, in its heights. The same as eyeColour in eyes.js.
  vec3 withEyes(vec3 was, vec2 uv, float foot) {
    for (int i = 0; i < ${MOST_EYES}; i++) {
      float on = eyeSpot[i].w, lid = eyeLid[i].w;
      if (on <= 0. && lid <= 0.) continue;
      vec2 p = (uv - eyeSpot[i].xy) * vec2(points.x / points.y, 1.);
      vec2 q = (p - eyeBox[i].xy) * eyeBox[i].zw;
      if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) continue;
      float lod = clamp(log2(max(1., foot * eyeBox[i].w * eyeSize.x)), 0., 3.);
      vec4 white = eyePiece(i, 0., q, lod);
      vec4 more = eyePiece(i, 3., q, lod);
      if (white.a <= 0. && more.a <= 0.) continue;
      if (on > 0.) {
        vec2 k = (p - eyeIris[i].xy) * eyeIris[i].zw * .5 + .5;
        vec4 iris = eyePiece(i, 2., k, lod);
        was = mix(was, mix(mix(was, white.rgb, more.g), mix(eyeLid[i].rgb, iris.rgb, more.b), iris.a * step(abs(k.x - .5), .5) * step(abs(k.y - .5), .5)), on * more.a);
      }
      if (lid > 0.) {
        vec4 skin = eyePiece(i, 1., q, lod);
        float far = (skin.a - lid) * max(.1, more.r) * eyeMore[i].x - eyeMore[i].z;
        float e = max(eyeSpot[i].z, foot * .7);
        float closed = 1. - smoothstep(-e, e, far);
        was = mix(was, mix(mix(was, skin.rgb, closed), eyeLid[i].rgb, closed * smoothstep(-e, e, far + eyeMore[i].y)), white.a);
      }
    }
    return was;
  }
`;
