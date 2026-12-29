// Small jobs on the pixels of a picture. A picture model repaints everything a little each time it changes something, also what it
// was told to keep, so what must stay the same isn't left to it.
import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { SOON, atMost } from './ends.js';

const FFMPEG = () => process.env.FFMPEG_PATH || 'ffmpeg';
const [W, H] = [672, 1248];
const USUAL = { width: W, height: H };
const HELD_CAN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'held-can.png');

// Every pixel, as bytes.
async function read(file, { width = W, height = H, filter = '', alpha = false } = {}) {
  const { stdout } = await promisify(execFile)(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', `scale=${width}:${height}:flags=area,${filter}format=${alpha ? 'rgba' : 'rgb24'}`, '-frames:v', '1', '-f', 'rawvideo', '-'], { ...SOON, encoding: 'buffer', maxBuffer: 2 ** 26 });
  return stdout;
}
const write = (pixels, target, { width = W, height = H, alpha = false } = {}) => new Promise((resolve, reject) => {
  const child = atMost(spawn(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', alpha ? 'rgba' : 'rgb24', '-s', `${width}x${height}`, '-i', '-', '-frames:v', '1', target], { stdio: ['pipe', 'ignore', 'pipe'] }), 120000);
  let said = '';
  child.stderr.on('data', (d) => { said += d; });
  child.stdin.on('error', () => {}); // the exit code says it
  child.on('error', reject);
  child.on('close', (code) => (code !== 0 ? reject(new Error(`The picture could not be saved. ${said.slice(-300)}`)) : resolve()));
  child.stdin.end(pixels);
});

// The average around every spot, r pixels in each direction. Three times is close to a soft blur.
function soften(values, w, h, r, times = 3) {
  let from = Float32Array.from(values);
  let to = new Float32Array(from.length);
  const line = (start, step, n) => {
    let sum = 0;
    const at = (i) => from[start + Math.min(n - 1, Math.max(0, i)) * step];
    for (let i = -r; i <= r; i += 1) sum += at(i);
    for (let i = 0; i < n; i += 1) {
      to[start + i * step] = sum / (2 * r + 1);
      sum += at(i + r + 1) - at(i - r);
    }
  };
  for (let t = 0; t < times; t += 1) {
    for (let y = 0; y < h; y += 1) line(y * w, 1, w);
    [from, to] = [to, from];
    for (let x = 0; x < w; x += 1) line(x, w, h);
    [from, to] = [to, from];
  }
  return from;
}

// ---------- The place without the can ----------
// A picture that this app made with a can in the viewer's hand has both at a known spot. Asked to remove them, FLUX leaves them there,
// so they are painted over first: with grass from beside them below, and above with the colours around them, for FLUX to make sharp.
// Grain goes too. Returns whether there was a can.
function redAt(pixels, held) {
  // The front of the can, below the handle and the hand, and the ground beside it: in a red sunset that can be red as well.
  const [front, beside] = [[0, 0], [0, 0]];
  for (let i = W * 900; i < W * H; i += 1) {
    const spot = held[i * 4 + 3] >= 128 ? i % W < W * 0.88 && front : i % W < W * 0.27 && beside;
    if (!spot) continue;
    spot[0] += 1;
    const [r, g, b] = [pixels[i * 3], pixels[i * 3 + 1], pixels[i * 3 + 2]];
    if (r > 1.6 * g && r > 1.6 * b) spot[1] += 1;
  }
  const [red, around] = [front, beside].map(([n, reds]) => reds / n);
  return red > 0.6 && red - around > 0.25;
}
export const hasCan = async (picture) => redAt(...await Promise.all([read(picture), read(HELD_CAN, { alpha: true })]));
export async function uncover(picture, target) {
  const clean = await read(picture, { filter: 'hqdn3d=6:5:0:0,' });
  const held = await read(HELD_CAN, { alpha: true });
  const covered = new Float32Array(W * H);
  let left = W;
  for (let i = 0; i < W * H; i += 1) {
    if (held[i * 4 + 3] < 128) continue;
    covered[i] = 1;
    left = Math.min(left, i % W);
  }
  if (!redAt(clean, held)) { await write(clean, target); return false; }

  // Pictures from before have the hand a little elsewhere, so a wide edge goes with it.
  const hole = soften(covered, W, H, 12, 2).map((v) => (v > 0.02 ? 1 : 0));
  left = Math.max(40, left - 24);
  // The colours around the hole grow into it, in a small copy of the picture.
  const s = 8;
  const [w, h] = [W / s, H / s];
  const small = [0, 1, 2].map(() => new Float32Array(w * h));
  const open = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const sum = [0, 0, 0];
    let k = 0;
    for (let dy = 0; dy < s; dy += 1) for (let dx = 0; dx < s; dx += 1) {
      const i = (y * s + dy) * W + x * s + dx;
      if (hole[i]) continue;
      k += 1;
      for (let c = 0; c < 3; c += 1) sum[c] += clean[i * 3 + c];
    }
    if (k > (s * s) / 2) for (let c = 0; c < 3; c += 1) small[c][y * w + x] = sum[c] / k; else open[y * w + x] = 1;
  }
  for (const channel of small) {
    const known = channel.filter((_, i) => !open[i]);
    const middle = known.reduce((a, b) => a + b, 0) / known.length;
    for (let i = 0; i < w * h; i += 1) if (open[i]) channel[i] = middle;
    for (let t = 0; t < 1500; t += 1) {
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
        const i = y * w + x;
        if (open[i]) channel[i] = (channel[x ? i - 1 : i] + channel[x < w - 1 ? i + 1 : i] + channel[y ? i - w : i] + channel[y < h - 1 ? i + w : i]) / 4;
      }
    }
  }
  const out = Buffer.from(clean);
  const edge = soften(hole, W, H, 3, 2);
  const grass = H * 0.75; // from here down there is only ground beside the can
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const i = y * W + x;
    const share = Math.min(1, edge[i] * 1.6);
    if (!share) continue;
    const ground = Math.min(1, Math.max(0, (y - grass) / 60 + 0.5));
    // Mirrored back and forth, so there is no seam.
    const turn = Math.abs(x - left) % (2 * left);
    const beside = y * W + Math.round(turn < left ? left - 1 - turn : turn - left);
    const [sx, sy] = [Math.min(w - 1.001, Math.max(0, (x + 0.5) / s - 0.5)), Math.min(h - 1.001, Math.max(0, (y + 0.5) / s - 0.5))];
    const [x0, y0] = [Math.floor(sx), Math.floor(sy)];
    for (let c = 0; c < 3; c += 1) {
      const v = (a, b) => small[c][(y0 + b) * w + x0 + a];
      const around = (v(0, 0) * (1 - sx + x0) + v(1, 0) * (sx - x0)) * (1 - sy + y0) + (v(0, 1) * (1 - sx + x0) + v(1, 1) * (sx - x0)) * (sy - y0);
      const fill = clean[beside * 3 + c] * ground + around * (1 - ground);
      out[i * 3 + c] = Math.round(clean[i * 3 + c] * (1 - share) + fill * share);
    }
  }
  await write(out, target);
  return true;
}

// ---------- The same light ----------
// Which level of a colour becomes which, so that a picture has the light of another one of the same place. What differs most between
// the two, such as somebody who stands in one of them, doesn't count.
// How alike the shapes around every spot are in two pictures, up to 1, however light or dark they are in each. r: how far around it.
function alikeShapes(from, to, { width, height }, r = 5) {
  const grey = (p) => Float32Array.from({ length: width * height }, (_, i) => p[i * 3] * 0.4 + p[i * 3 + 1] * 0.4 + p[i * 3 + 2] * 0.2);
  const mean = (values) => soften(values, width, height, r, 1);
  const [a, b] = [grey(from), grey(to)];
  const [ma, mb, aa, bb, ab] = [a, b, a.map((v) => v * v), b.map((v) => v * v), a.map((v, i) => v * b[i])].map(mean);
  return a.map((_, i) => (ab[i] - ma[i] * mb[i]) / Math.sqrt(Math.max(4, aa[i] - ma[i] ** 2) * Math.max(4, bb[i] - mb[i] ** 2)));
}
// Where the two show the same shapes.
function sameShapes(from, to, size) {
  const same = alikeShapes(from, to, size).map((v) => (v > 0.7 ? 1 : 0));
  return same.reduce((sum, v) => sum + v, 0) > same.length * 0.06 ? same : same.fill(1);
}
function curvesFrom(from, to, size) {
  const n = size.width * size.height;
  const same = sameShapes(from, to, size);
  const STEPS = 17;
  const levels = (v) => (v / 255) * (STEPS - 1);
  let trusted = same;
  let curves;
  for (let round = 0; round < 4; round += 1) {
    curves = [0, 1, 2].map((c) => {
      const [sum, weight] = [new Float64Array(STEPS), new Float64Array(STEPS)];
      for (let i = 0; i < n; i += 1) {
        if (!trusted[i]) continue;
        const l = levels(from[i * 3 + c]);
        const a = Math.min(STEPS - 2, Math.floor(l));
        for (const [k, part] of [[a, 1 - l + a], [a + 1, l - a]]) { sum[k] += (to[i * 3 + c] - from[i * 3 + c]) * part; weight[k] += part; }
      }
      // Levels that hardly occur change like their neighbours. It is the change that is averaged, or black would turn grey.
      const all = sum.map((_, k) => {
        let [a, b] = [0, 0];
        for (let j = 0; j < STEPS; j += 1) { const near = Math.exp(-((j - k) ** 2) / 1.2); a += sum[j] * near; b += weight[j] * near; }
        return (k / (STEPS - 1)) * 255 + a / (b + n * 0.0005);
      });
      for (let k = 1; k < STEPS; k += 1) all[k] = Math.max(all[k], all[k - 1]);
      return all;
    });
    const off = Float32Array.from({ length: n }, (_, i) => [0, 1, 2].reduce((d, c) => d + Math.abs(bend(curves[c], from[i * 3 + c]) - to[i * 3 + c]), 0));
    const known = off.filter((_, i) => same[i]).sort();
    const limit = known[Math.floor((known.length - 1) * 0.85)];
    trusted = same.map((v, i) => (v && off[i] <= limit ? 1 : 0));
  }
  return { curves, trusted };
}
function bend(curve, v) {
  const l = (v / 255) * (curve.length - 1);
  const a = Math.min(curve.length - 2, Math.floor(l));
  return curve[a] * (1 - l + a) + curve[a + 1] * (l - a);
}
// How much light is missing in every part of the picture, softly, seen only where the two show the same.
function lightField(pixels, to, trusted, { width, height }) {
  const known = soften(trusted, width, height, 7);
  return [0, 1, 2].map((c) => {
    const off = soften(Float32Array.from(trusted, (t, i) => (t ? to[i * 3 + c] - pixels[i * 3 + c] : 0)), width, height, 7);
    return off.map((v, i) => Math.min(30, Math.max(-30, v / (known[i] + 0.05))));
  });
}
const SMALL = { width: 84, height: 156 };
// Between the spots of a small field that covers a picture of the size `on`.
function between(field, { width, height }, x, y, on = USUAL) {
  const [sx, sy] = [Math.min(width - 1.001, Math.max(0, ((x + 0.5) * width) / on.width - 0.5)), Math.min(height - 1.001, Math.max(0, ((y + 0.5) * height) / on.height - 0.5))];
  const [x0, y0] = [sx | 0, sy | 0];
  const [a, b, i] = [sx - x0, sy - y0, y0 * width + x0];
  return (field[i] * (1 - a) + field[i + 1] * a) * (1 - b) + (field[i + width] * (1 - a) + field[i + width + 1] * a) * b;
}
async function inLightOf(picture, reference, size = USUAL) {
  const [from, to, pixels] = await Promise.all([read(picture, SMALL), read(reference, SMALL), read(picture, size)]);
  const { curves, trusted } = curvesFrom(from, to, SMALL);
  const near = Float32Array.from(from, (v, i) => bend(curves[i % 3], v));
  const field = lightField(near, to, trusted, SMALL);
  const tables = curves.map((curve) => Float32Array.from({ length: 256 }, (_, v) => bend(curve, v)));
  const out = Buffer.alloc(pixels.length);
  for (let y = 0; y < size.height; y += 1) for (let x = 0; x < size.width; x += 1) for (let c = 0; c < 3; c += 1) {
    const i = (y * size.width + x) * 3 + c;
    out[i] = Math.min(255, Math.max(0, Math.round(tables[c][pixels[i]] + between(field[c], SMALL, x, y, size))));
  }
  return { pixels, out };
}
export const matchLight = async (picture, reference, target, size = USUAL) => write((await inLightOf(picture, reference, size)).out, target, size);

// The light of the reference on a picture that shows the same view, only painted anew. A painting often comes back in the light of another
// time of day, and curves for the whole picture would take the blue out of a cap together with that of the sky. So around every spot it is
// measured how the colours of the one turn into those of the other (a guided filter). What is new in the picture, such as eyes that are wide
// open now or a can in somebody's arms, doesn't count there. It gets the light of the things around it.
// reach: how far around a spot is looked, as a part of the width. It has to be more than the largest new thing.
export async function colourLike(picture, reference, target, size = USUAL, reach = 0.25) {
  const s = 4;
  const [w, h] = [Math.round(size.width / s), Math.round(size.height / s)];
  const n = w * h;
  const r = Math.max(2, Math.round(reach * w));
  const [pixels, from, there] = await Promise.all([read(picture, size), read(picture, { width: w, height: h }), read(reference, { width: w, height: h })]);
  // The mean of everything around a spot, found from sums, so it takes as long for a large window as for a small one.
  const sums = new Float64Array((w + 1) * (h + 1));
  const around = (values) => {
    for (let y = 0; y < h; y += 1) for (let x = 0, row = 0; x < w; x += 1) { row += values[y * w + x]; sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + row; }
    const out = new Float32Array(n);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const [top, bottom, left, right] = [Math.max(0, y - r) * (w + 1), Math.min(h, y + r + 1) * (w + 1), Math.max(0, x - r), Math.min(w, x + r + 1)];
      out[y * w + x] = ((sums[bottom + right] - sums[top + right] - sums[bottom + left] + sums[top + left]) * (w + 1)) / ((bottom - top) * (right - left));
    }
    return out;
  };
  const { to, known } = laidOn(from, there, { width: w, height: h });
  const weight = sameThere(from, to, { width: w, height: h }).map((v, i) => v * known[i]);
  const much = around(weight);
  // Where hardly anything is the same, what is true for the whole picture counts.
  const FEW = 0.05;
  const total = weight.reduce((sum, v) => sum + v, 0);
  const mean = (values) => {
    const own = values.map((v, i) => v * weight[i]);
    const all = (FEW * own.reduce((sum, v) => sum + v, 0)) / total;
    return around(own).map((v, i) => (v + all) / (much[i] + FEW));
  };
  const one = (p, c) => Float32Array.from({ length: n }, (_, i) => p[i * 3 + c]);
  const [g, q] = [from, to].map((p) => [0, 1, 2].map((c) => one(p, c)));
  const [mg, mq] = [g.map(mean), q.map(mean)];
  const spread = [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]].map(([a, b]) => mean(g[a].map((v, i) => v * g[b][i])).map((v, i) => v - mg[a][i] * mg[b][i]));
  const shared = q.map((to, k) => g.map((v, a) => mean(v.map((x, i) => x * to[i])).map((x, i) => x - mg[a][i] * mq[k][i])));
  // For every spot, how much red, green and blue of the picture goes into every colour of the result, and what is added.
  const EVEN = 40; // the smallest differences in an even area say nothing, so they stay as they are painted
  const mix = [0, 1, 2].map(() => [0, 1, 2, 3].map(() => new Float32Array(n)));
  for (let i = 0; i < n; i += 1) {
    const [a, b, c, d, e, f] = spread.map((v, k) => v[i] + ([0, 3, 5].includes(k) ? EVEN : 0));
    const inverse = [d * f - e * e, c * e - b * f, b * e - c * d, a * f - c * c, b * c - a * e, a * d - b * b];
    const all = a * inverse[0] + b * inverse[1] + c * inverse[2];
    for (let k = 0; k < 3; k += 1) {
      const [x, y, z] = [0, 1, 2].map((j) => shared[k][j][i] + (j === k ? EVEN : 0));
      const parts = [inverse[0] * x + inverse[1] * y + inverse[2] * z, inverse[1] * x + inverse[3] * y + inverse[4] * z, inverse[2] * x + inverse[4] * y + inverse[5] * z];
      let rest = mq[k][i];
      for (const j of [0, 1, 2]) { const v = parts[j] / all; mix[k][j][i] = v; rest -= v * mg[j][i]; }
      mix[k][3][i] = rest;
    }
  }
  const even = mix.map((list) => list.map(around));
  const small = { width: w, height: h };
  const out = Buffer.alloc(pixels.length);
  for (let y = 0; y < size.height; y += 1) for (let x = 0; x < size.width; x += 1) {
    const i = (y * size.width + x) * 3;
    for (let k = 0; k < 3; k += 1) {
      const [a, b, c, d] = even[k];
      out[i + k] = Math.min(255, Math.max(0, Math.round(between(a, small, x, y, size) * pixels[i] + between(b, small, x, y, size) * pixels[i + 1] + between(c, small, x, y, size) * pixels[i + 2] + between(d, small, x, y, size))));
    }
  }
  await write(out, target, size);
}
// A painting can show the view a little larger than the picture it was painted on, or a little beside it. This lays that picture on the
// painting, so that every spot is compared with the same spot of the place. known: 1 where there is something of it.
function laidOn(picture, reference, { width, height }) {
  // Only shapes count, however light or dark they are.
  const shapes = (p, k) => {
    const [w, h] = [Math.floor(width / k), Math.floor(height / k)];
    const grey = new Float32Array(w * h);
    for (let y = 0; y < h * k; y += 1) for (let x = 0; x < w * k; x += 1) { const i = (y * width + x) * 3; grey[(y / k | 0) * w + (x / k | 0)] += (p[i] * 0.4 + p[i + 1] * 0.4 + p[i + 2] * 0.2) / (k * k); }
    const [m, mm] = [grey, grey.map((v) => v * v)].map((v) => soften(v, w, h, Math.round(w / 14), 1));
    return { w, h, v: grey.map((v, i) => (v - m[i]) / Math.sqrt(mm[i] - m[i] ** 2 + 9)) };
  };
  const like = (a, b, zoom, dx, dy) => {
    let [sum, all] = [0, 0];
    for (let y = 0; y < a.h; y += 1) {
      const v = Math.round((y - a.h / 2 - dy) / zoom + a.h / 2);
      if (v < 0 || v >= a.h) continue;
      for (let x = 0; x < a.w; x += 1) { const u = Math.round((x - a.w / 2 - dx) / zoom + a.w / 2); if (u >= 0 && u < a.w) { sum += a.v[y * a.w + x] * b.v[v * a.w + u]; all += 1; } }
    }
    return sum / all;
  };
  const look = (k, zooms, xs, ys) => {
    const [a, b] = [shapes(picture, k), shapes(reference, k)];
    const still = like(a, b, 1, 0, 0);
    let best = { like: still + 0.02, zoom: 1, dx: 0, dy: 0 };
    for (const zoom of zooms) for (const dx of xs) for (const dy of ys) { const v = like(a, b, zoom, dx, dy); if (v > best.like) best = { like: v, zoom, dx, dy }; }
    return best;
  };
  const range = (from, to, step = 1) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
  const rough = look(6, range(0.86, 1.16, 0.02), range(-4, 4), range(-6, 6));
  const fine = rough.zoom === 1 && !rough.dx && !rough.dy ? look(2, range(0.99, 1.01, 0.01), range(-3, 3), range(-3, 3)) : look(2, range(rough.zoom - 0.01, rough.zoom + 0.01, 0.005), range(rough.dx * 3 - 2, rough.dx * 3 + 2), range(rough.dy * 3 - 2, rough.dy * 3 + 2));
  const [zoom, dx, dy] = [fine.zoom, fine.dx * 2, fine.dy * 2];
  const to = new Float32Array(width * height * 3);
  const known = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const [u, v] = [(x - width / 2 - dx) / zoom + width / 2, (y - height / 2 - dy) / zoom + height / 2];
    const i = y * width + x;
    known[i] = u >= 0 && v >= 0 && u <= width - 1 && v <= height - 1 ? 1 : 0;
    const [a, b] = [Math.min(width - 1.001, Math.max(0, u)), Math.min(height - 1.001, Math.max(0, v))];
    const [x0, y0] = [a | 0, b | 0];
    const at = (y0 * width + x0) * 3;
    for (let c = 0; c < 3; c += 1) to[i * 3 + c] = (reference[at + c] * (1 - a + x0) + reference[at + 3 + c] * (a - x0)) * (1 - b + y0) + (reference[at + width * 3 + c] * (1 - a + x0) + reference[at + width * 3 + 3 + c] * (a - x0)) * (b - y0);
  }
  return { to, known };
}
// The same, softly: 1 where two pictures show the same, and next to nothing where something is new, or right beside it.
function sameThere(from, to, size) {
  const same = alikeShapes(from, to, size, Math.round(size.width / 43)).map((v) => Math.min(1, Math.max(0, (v - 0.5) / 0.3)));
  return same.map((_, i) => {
    const [x, y] = [i % size.width, Math.floor(i / size.width)];
    let least = 1;
    for (let v = Math.max(0, y - 1); v <= Math.min(size.height - 1, y + 1); v += 1) for (let u = Math.max(0, x - 1); u <= Math.min(size.width - 1, x + 1); u += 1) least = Math.min(least, same[v * size.width + u]);
    return least + 0.0005;
  });
}

// The same mood for a picture that shows the place from another distance, so that nothing in it is where it was. Only how dark, how
// red and how blue it is altogether moves towards the place, and not all the way, or faces would lose their colours.
export async function matchMood(picture, reference, target, { width, height, strength = 0.8 }) {
  const [from, to, pixels] = await Promise.all([read(picture, SMALL), read(reference, SMALL), read(picture, { width, height })]);
  const n = from.length / 3;
  const tables = [0, 1, 2].map((c) => {
    const [a, b] = [from, to].map((all) => Float32Array.from({ length: n }, (_, i) => all[i * 3 + c]).sort());
    // What is brighter than a part of the picture becomes as bright as the same part of the place, in soft steps.
    const marks = Array.from({ length: 21 }, (_, k) => Math.min(n - 1, Math.round((k / 20) * n)));
    const points = [[0, 0], ...marks.slice(1, -1).map((m) => [a[m], b[m]]), [255, 255]];
    return Float32Array.from({ length: 256 }, (_, v) => {
      let [sum, weight] = [0, 0];
      for (const [x, y] of points) { const near = Math.exp(-(((v - x) / 24) ** 2)) + 1e-6; sum += (y - x) * near; weight += near; }
      return Math.min(255, Math.max(0, v + (sum / weight) * strength));
    });
  });
  const out = Buffer.from(pixels.map((v, i) => Math.round(tables[i % 3][v])));
  await write(out, target, { width, height });
}

// ---------- The same place ----------
// Somebody was put into a place, and the model painted the place again along the way. Only the part with the hero is taken from
// its picture. Everything else is the place itself, so it is the same in every scene.
// most: how many separate things may be new in the picture. What is painted beyond that, such as the hero a second time, is left out.
// also: another picture of the same place, from when somebody wasn't there yet. What differs from the place there is taken from the
// picture too, such as somebody who only changed the clothes, of whom nothing may be left out. Whatever else is new is left out.
// face: where a face is in the place already, { x, y, w, h } as parts of the picture. Its head is then new as a whole, or not at all.
// Returns { share, extra, beside }: how much of the picture is new, how many things were left out, and whether two figures seem to
// stand side by side.
export async function keepPlace(picture, place, target, { most = Infinity, also = null, face = null, size = USUAL } = {}) {
  const { width: W, height: H } = size;
  const [{ pixels, out }, behind, other] = await Promise.all([inLightOf(picture, place, size), read(place, size), also && read(also, size)]);
  const s = 4;
  const [w, h] = [W / s, H / s];
  const shrink = (from) => {
    const small = [0, 1, 2].map(() => new Float32Array(w * h));
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) for (let c = 0; c < 3; c += 1) small[c][(y / s | 0) * w + (x / s | 0)] += from[(y * W + x) * 3 + c] / (s * s);
    return small.map((v) => soften(v, w, h, 2, 2));
  };
  const [a, b, o] = [shrink(out), shrink(behind), other && shrink(other)];
  const apart = (one, i) => Math.abs(one[0][i] - b[0][i]) + Math.abs(one[1][i] - b[1][i]) + Math.abs(one[2][i] - b[2][i]);
  const off = a[0].map((_, i) => Math.max(apart(a, i), o ? apart(o, i) : 0));
  // What clearly differs, with what differs a little right next to it, such as a shadow. Small spots are only repainted grass.
  const fresh = new Float32Array(w * h);
  const seen = new Uint8Array(w * h);
  const spots = [];
  for (let i = 0; i < w * h; i += 1) {
    if (seen[i] || off[i] < 40) continue;
    const spot = [i];
    seen[i] = 1;
    let strong = 0;
    for (let k = 0; k < spot.length; k += 1) {
      const j = spot[k];
      if (off[j] > 90) strong += 1;
      const x = j % w;
      for (const next of [x && j - 1, x < w - 1 && j + 1, j - w, j + w]) if (next !== false && next >= 0 && next < w * h && !seen[next] && off[next] >= 40) { seen[next] = 1; spot.push(next); }
    }
    if (strong > w * h * 0.004) spots.push(spot);
  }
  // Parts of one thing lie close together, such as a raised hand in front of the sky, so they count as one.
  const things = [];
  for (const spot of spots.sort((x, y) => y.length - x.length)) {
    const [xs, ys] = [spot.map((j) => j % w), spot.map((j) => j / w | 0)];
    const box = [xs, ys].flatMap((v) => [v.reduce((m, n) => Math.min(m, n)), v.reduce((m, n) => Math.max(m, n))]);
    const near = things.find(({ box: t }) => box[0] < t[1] + 6 && box[1] > t[0] - 6 && box[2] < t[3] + 6 && box[3] > t[2] - 6);
    if (near) near.spots.push(spot); else things.push({ box, spots: [spot] });
  }
  const kept = (o ? things.filter((t) => t.spots.some((spot) => spot.some((j) => apart(o, j) >= 40))) : things).slice(0, most);
  for (const thing of kept) for (const spot of thing.spots) for (const j of spot) fresh[j] = 1;
  const extra = things.length - kept.length;
  // Nothing of the place shows through the hero.
  const outside = new Uint8Array(w * h);
  const open = [];
  for (let i = 0; i < w * h; i += 1) if (!fresh[i] && (i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1)) { outside[i] = 1; open.push(i); }
  while (open.length) {
    const j = open.pop();
    const x = j % w;
    for (const next of [x && j - 1, x < w - 1 && j + 1, j - w, j + w]) if (next !== false && next >= 0 && next < w * h && !outside[next] && !fresh[next]) { outside[next] = 1; open.push(next); }
  }
  const hero = outside.map((v) => 1 - v);
  // Two figures that touch can't be told apart safely, and cutting could hurt the right one. Two tall parts with a gap between them are reported.
  const tall = Array.from({ length: w }, (_, x) => { let sum = 0; for (let y = 0; y < h; y += 1) sum += hero[y * w + x]; return sum; });
  const top = tall.indexOf(Math.max(...tall));
  const beside = [-1, 1].some((way) => {
    let low = tall[top];
    for (let x = top; x >= 0 && x < w; x += way) {
      low = Math.min(low, tall[x]);
      if (tall[x] > tall[top] * 0.4 && low < tall[x] * 0.7) return true;
    }
    return false;
  });
  // A wide edge goes with it, for what looks so much like the place that it wasn't noticed.
  const near = soften(hero, w, h, 14, 1).map((v) => (v > 0.002 ? 1 : 0));
  if (face) wholeHead(near, out, behind, face, size);
  const share = near.reduce((sum, v) => sum + v, 0) / near.length;
  const around = soften(near, w, h, 3);
  // Only well inside the hero, or a pale edge would show.
  const inner = soften(soften(hero, w, h, 1, 2).map((v) => (v > 0.95 ? 1 : 0)), w, h, 1, 2);
  const mixed = Buffer.alloc(out.length);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const m = between(around, { width: w, height: h }, x, y, size);
    // The hero is lit by the same sky, but keeps most of the colours of skin and cloth.
    const own = m ? between(inner, { width: w, height: h }, x, y, size) * 0.45 : 0;
    for (let c = 0; c < 3; c += 1) {
      const i = (y * W + x) * 3 + c;
      const mine = out[i] * (1 - own) + pixels[i] * own;
      if (!m || m === 1) { mixed[i] = Math.round(m ? mine : behind[i]); continue; }
      // The light goes over from one picture into the other in wide soft steps, and what is drawn in them at one line. In wide steps too,
      // whatever was painted a little further on would be seen twice there.
      const [now, was] = [a, b].map((soft) => between(soft[c], { width: w, height: h }, x, y, size));
      const line = Math.min(1, Math.max(0, (m - 0.5) * 10 + 0.5));
      mixed[i] = Math.min(255, Math.max(0, Math.round(was * (1 - m) + now * m + (behind[i] - was) * (1 - line) + (mine - now) * line)));
    }
  }
  await write(mixed, target, size);
  return { share, extra, beside };
}

// The model likes to paint a head a little further on, on a large picture by four pixels. Where the line between the two pictures would go
// through the face, it goes around the whole head instead, where both look most alike, such as in the sky around a cap.
function wholeHead(near, now, was, face, size) {
  const [w, h] = [size.width / 4, size.height / 4];
  const around = { x: (face.x + face.w / 2) * size.width, y: (face.y + face.h / 2) * size.height, wide: face.w * size.width, high: face.h * size.height };
  const taken = [];
  for (let y = Math.max(0, Math.ceil(face.y * h)); y < Math.min(h, (face.y + face.h) * h); y += 1) for (let x = Math.max(0, Math.ceil(face.x * w)); x < Math.min(w, (face.x + face.w) * w); x += 1) taken.push(near[y * w + x]);
  if (!taken.includes(1) || !taken.includes(0)) return;
  const { reach } = bestCut(now, was, around, size, { still: true });
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const [dx, dy] = [x * 4 + 2 - around.x, y * 4 + 2 - around.y];
    if (Math.hypot(dx, dy) <= reach(dx, dy)) near[y * w + x] = 1;
  }
}

// ---------- The same head ----------
// Asked for other clothes, the model paints the whole character again, and the face along with it. That one was right already, so the head
// is taken from the picture before. It is cut out where both pictures look the same, such as in the sky around the hair and across the
// chin or the neck, so that nobody sees where one ends and the other begins.
// face: where the finder sees it in the picture before, { x, y, w, h } as parts of the picture.
// Returns whether it fits. When the cut would show, nothing is written.
const SHOWS = 16; // levels between the two pictures along the cut
export async function keepHead(picture, before, target, face, size = USUAL) {
  const { width: W, height: H } = size;
  const [now, was] = await Promise.all([read(picture, size), read(before, size)]);
  const around = { x: (face.x + face.w / 2) * W, y: (face.y + face.h / 2) * H, wide: face.w * W, high: face.h * H };
  const { right, down, scale, reach, seam, apart } = bestCut(now, was, around, size);
  if (seam > SHOWS) return false;

  // How far every spot of the new picture is from the middle of the face, as large as it was before.
  const back = (x, y) => [(x - around.x - right) / scale, (y - around.y - down) / scale];
  const half = { width: W / 2, height: H / 2 };
  const mask = new Float32Array(half.width * half.height);
  for (let y = 0; y < half.height; y += 1) for (let x = 0; x < half.width; x += 1) {
    const [dx, dy] = back(x * 2 + 1, y * 2 + 1);
    if (Math.hypot(dx, dy) <= reach(dx, dy)) mask[y * half.width + x] = 1;
  }
  const soft = soften(mask, half.width, half.height, 1, 2);
  const quarter = { width: W / 4, height: H / 4 };
  const hardly = membrane(quarter, (x, y) => { const [dx, dy] = back(x * 4 + 2, y * 4 + 2); return Math.hypot(dx, dy) <= reach(dx, dy) ? null : apart(dx, dy); });
  const out = Buffer.from(now);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const m = between(soft, half, x, y, size);
    if (!m) continue;
    const [dx, dy] = back(x + 0.5, y + 0.5);
    const [px, py] = [Math.min(W - 1.001, Math.max(0, around.x + dx - 0.5)), Math.min(H - 1.001, Math.max(0, around.y + dy - 0.5))];
    const [a, b, i, o] = [px % 1, py % 1, ((py | 0) * W + (px | 0)) * 3, (y * W + x) * 3];
    for (let c = 0; c < 3; c += 1) {
      const head = (was[i + c] * (1 - a) + was[i + 3 + c] * a) * (1 - b) + (was[i + W * 3 + c] * (1 - a) + was[i + W * 3 + 3 + c] * a) * b;
      out[o + c] = Math.min(255, Math.max(0, Math.round(now[o + c] * (1 - m) + (head + between(hardly[c], quarter, x, y, size)) * m)));
    }
  }
  await write(out, target, size);
  return true;
}

// Even where the two pictures look alike, one is a few levels lighter, and in an evening sky the cut would show as an edge. So the head
// takes on what differs along the cut, and that evens out towards its middle, like a skin that is stretched over a frame.
// apart: null inside, and outside how much the new picture is lighter than the old one, in each colour.
function membrane({ width, height }, apart) {
  const MOST = 12; // more than that isn't light, but something that ends at the cut
  const fields = [0, 1, 2].map(() => new Float32Array(width * height));
  const inside = [];
  const known = new Uint8Array(width * height);
  const edge = [0, 0, 0, 0];
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const i = y * width + x;
    const off = apart(x, y);
    if (off === null) { inside.push(i); known[i] = 1; } else if (off) { known[i] = 1; fields.forEach((f, c) => { f[i] = Math.min(MOST, Math.max(-MOST, off[c])); }); }
  }
  const beside = (i) => [[i % width > 0, i - 1], [i % width < width - 1, i + 1], [i >= width, i - width], [i < width * (height - 1), i + width]].filter(([there, j]) => there && known[j]).map(([, j]) => j);
  const next = inside.map(beside);
  const isIn = new Set(inside);
  for (const list of next) for (const j of list) if (!isIn.has(j)) { edge[3] += 1; fields.forEach((f, c) => { edge[c] += f[j]; }); }
  for (const [c, f] of fields.entries()) {
    for (const i of inside) f[i] = edge[c] / (edge[3] || 1);
    for (let round = 0; round < 200; round += 1) for (let k = 0; k < inside.length; k += 1) {
      const list = next[k];
      let sum = 0;
      for (let j = 0; j < list.length; j += 1) sum += f[list[j]];
      if (list.length) f[inside[k]] += 1.85 * (sum / list.length - f[inside[k]]);
    }
  }
  return fields;
}

// The line around the face on which the two pictures differ least. The new body may be a little further on or larger, so the head is also
// tried in other places and sizes, unless it should stay where it is (still). Returns how far it moves, in pixels, and grows, how far the
// line is from the middle of the face in any direction, and how much the pictures differ along it.
function bestCut(now, was, { x: cx, y: cy, wide, high }, size, { still = false } = {}) {
  const s = 4;
  const small = { width: size.width / s, height: size.height / s };
  const shrink = (pixels) => {
    const sums = [0, 1, 2].map(() => new Float32Array(small.width * small.height));
    for (let y = 0; y < size.height; y += 1) for (let x = 0; x < size.width; x += 1) for (let c = 0; c < 3; c += 1) sums[c][(y / s | 0) * small.width + (x / s | 0)] += pixels[(y * size.width + x) * 3 + c] / (s * s);
    return sums.map((v) => soften(v, small.width, small.height, 1, 1));
  };
  const [a, b] = [shrink(now), shrink(was)];
  const colour = (from, x, y) => (x >= 0 && y >= 0 && x < size.width && y < size.height ? from.map((v) => between(v, small, x, y, size)) : null);

  // It never goes through the eyes, the nose or the mouth, and has room to go around hair and hats, also around a new one that is larger.
  const [TURNS, STEPS, BEND] = [360, 80, 2];
  const range = (dx, dy) => [[0.56, 0.42], [2, dy < 0 ? 2 : 0.95]].map(([w, h]) => 1 / Math.hypot(dx / (w * wide), dy / (h * high)));
  const spots = Array.from({ length: TURNS }, (_, t) => {
    const [dx, dy] = [Math.cos((t / TURNS) * 2 * Math.PI), Math.sin((t / TURNS) * 2 * Math.PI)];
    const [near, far] = range(dx, dy);
    return Array.from({ length: STEPS }, (__, k) => { const r = near + ((far - near) * k) / (STEPS - 1); return { dx: dx * r, dy: dy * r, before: colour(b, cx + dx * r, cy + dy * r) }; });
  });
  const cheapest = (costs, k) => {
    let at = k;
    for (let n = Math.max(0, k - BEND); n <= Math.min(STEPS - 1, k + BEND); n += 1) if (costs[n] + 2 * Math.abs(n - k) < costs[at] + 2 * Math.abs(at - k)) at = n;
    return at;
  };
  const cut = (right, down, scale) => {
    const differs = spots.map((list) => Float32Array.from(list, ({ dx, dy, before }, k) => {
      const after = before && colour(a, cx + right + dx * scale, cy + down + dy * scale);
      // Where it makes no difference, the line stays close to the head.
      return k / STEPS + (after ? after.reduce((sum, v, c) => sum + Math.abs(v - before[c]), 0) : 0);
    }));
    // Twice around, so that it ends where it began.
    const costs = [differs[0]];
    for (let t = 1; t < TURNS * 2; t += 1) costs.push(Float32Array.from(differs[t % TURNS], (v, k) => { const n = cheapest(costs[t - 1], k); return v + costs[t - 1][n] + 2 * Math.abs(n - k); }));
    const line = new Float32Array(TURNS);
    let sum = 0;
    for (let t = TURNS * 2 - 1, k = costs[t].indexOf(Math.min(...costs[t])); t >= TURNS / 2; t -= 1) {
      if (t < TURNS * 1.5) { line[t % TURNS] = k / (STEPS - 1); sum += differs[t % TURNS][k]; }
      k = cheapest(costs[t - 1], k);
    }
    // It only moves for something that can be seen.
    const seam = sum / TURNS;
    return { right, down, scale, line, seam, cost: seam + 15 * (Math.abs(scale - 1) + Math.hypot(right / wide, down / high)) };
  };
  // First in large steps, then in small ones around the best.
  const search = (from, scales, across, along) => scales.flatMap((k) => across.flatMap((x) => along.map((y) => cut(from.right + x * wide, from.down + y * high, from.scale + k)))).reduce((one, two) => (two.cost < one.cost ? two : one));
  const rough = still ? null : search({ right: 0, down: 0, scale: 1 }, [-0.08, -0.04, 0, 0.04, 0.08, 0.12], [-0.08, 0, 0.08], [-0.08, -0.04, 0, 0.04, 0.08]);
  const found = still ? cut(0, 0, 1) : search(rough, [-0.02, 0, 0.02], [-0.04, 0, 0.04], [-0.02, 0, 0.02]);
  const reach = (dx, dy) => {
    const r = Math.hypot(dx, dy) || 1;
    const [near, far] = range(dx / r, dy / r);
    return near + (far - near) * found.line[Math.floor((Math.atan2(dy, dx) / (2 * Math.PI)) * TURNS + TURNS + 0.5) % TURNS];
  };
  // How much lighter the new picture is beside the head, at a spot that is so far from the middle of the face.
  const apart = (dx, dy) => {
    const [before, after] = [colour(b, cx + dx, cy + dy), colour(a, cx + found.right + dx * found.scale, cy + found.down + dy * found.scale)];
    return before && after && after.map((v, c) => v - before[c]);
  };
  return { ...found, reach, apart };
}

// Between the fingers and along the can, scraps of the pale wall can stay in the cut-out. Under a sunset they shine white. They take the
// colours around them, so that they look like shadow, and no hole can appear in the can. A can that is pale itself stays as it is.
export async function tidyHeld(file, target) {
  const n = W * H;
  const pixels = await read(file, { alpha: true });
  const solid = Float32Array.from({ length: n }, (_, i) => (pixels[i * 4 + 3] > 0 ? 1 : 0));
  const pale = Float32Array.from({ length: n }, (_, i) => {
    const [r, g, b] = pixels.subarray(i * 4, i * 4 + 3);
    return solid[i] && Math.min(r, g, b) > 118 && Math.max(r, g, b) - Math.min(r, g, b) < 42 ? 1 : 0;
  });
  // The same wall in the shade, and what of it is mirrored on the can, right next to it.
  const next = [];
  for (let i = 0; i < n; i += 1) if (pale[i]) next.push(i);
  for (let k = 0; k < next.length; k += 1) {
    const x = next[k] % W;
    for (const j of [x && next[k] - 1, x < W - 1 && next[k] + 1, next[k] - W, next[k] + W]) {
      if (j === false || j < 0 || j >= n || pale[j] || !solid[j]) continue;
      const [r, g, b] = pixels.subarray(j * 4, j * 4 + 3);
      if (Math.min(r, g, b) > 62 && Math.max(r, g, b) - Math.min(r, g, b) < 50) { pale[j] = 1; next.push(j); }
    }
  }
  const count = (all) => all.reduce((a, b) => a + b, 0);
  const found = count(pale);
  if (!found || found > count(solid) * 0.03) { fs.copyFileSync(file, target); return false; }
  // The wall also shines through as a thin line where the can has a second edge, close to its outline.
  const light = Float32Array.from({ length: n }, (_, i) => (solid[i] ? (pixels[i * 4] + pixels[i * 4 + 1] + pixels[i * 4 + 2]) / 3 : 0));
  const [mean, inside, edge] = [soften(light, W, H, 6, 1), soften(solid, W, H, 6, 1), soften(solid, W, H, 14, 2)];
  for (let i = 0; i < n; i += 1) {
    const [r, g, b] = pixels.subarray(i * 4, i * 4 + 3);
    if (solid[i] && edge[i] < 0.999 && Math.min(r, g, b) > 28 && Math.max(r, g, b) - Math.min(r, g, b) < 55 && light[i] - mean[i] / inside[i] > 14) pale[i] = 1;
  }
  const wide = soften(pale, W, H, 1, 2).map((v) => (v > 0.02 ? 1 : 0));
  const good = solid.map((v, i) => (v && !wide[i] && pixels[i * 4 + 3] > 250 ? 1 : 0));
  // The colours close by, and in the middle of a larger scrap those from further away.
  const colours = [7, 25].map((r) => [good, ...[0, 1, 2].map((c) => good.map((v, i) => v * pixels[i * 4 + c]))].map((v) => soften(v, W, H, r, 2)));
  const part = soften(wide, W, H, 1, 1);
  const out = Buffer.from(pixels);
  for (let i = 0; i < n; i += 1) {
    if (!part[i] || !solid[i]) continue;
    const near = colours.find(([known]) => known[i] > 0.01);
    if (near) for (let c = 0; c < 3; c += 1) out[i * 4 + c] = Math.round(pixels[i * 4 + c] * (1 - part[i]) + (near[c + 1][i] / near[0][i]) * part[i]);
  }
  await write(out, target, { alpha: true });
  return true;
}

// A cut-out that will be turned and made larger: its colours go on a little past its edge. Otherwise whatever is hidden in the
// see-through parts mixes in there as a dark or pale rim.
export async function pastEdge(file, target) {
  const n = W * H;
  const pixels = await read(file, { alpha: true });
  const shown = Float32Array.from({ length: n }, (_, i) => pixels[i * 4 + 3] / 255);
  const near = [2, 8].map((r) => [shown, ...[0, 1, 2].map((c) => shown.map((v, i) => v * pixels[i * 4 + c]))].map((v) => soften(v, W, H, r, 2)));
  const out = Buffer.from(pixels);
  for (let i = 0; i < n; i += 1) {
    if (shown[i] > 0.1) continue;
    const found = near.find(([known]) => known[i] > 0.01);
    for (let c = 0; c < 3; c += 1) out[i * 4 + c] = found ? Math.round(found[c + 1][i] / found[0][i]) : 0;
  }
  await write(out, target, { alpha: true });
}

// ---------- The vehicle from closer by ----------
// Asked for a larger vehicle, the model paints a second one next to the first. So the one in the place is moved closer here: it is what
// differs between the place and the same place without it, and it is laid back larger. The hills and the sky stay where they are.
// width: how wide it becomes, and bottom: where its wheels stand, both in parts of the picture. Returns { zoom, box }, or null when no
// single thing differs.
export async function bringCloser(place, empty, target, { width = 0.94, bottom = 0.75, most = 1.8 } = {}) {
  const n = W * H;
  const [a, b] = await Promise.all([read(place), read(empty)]);
  const off = soften(Float32Array.from({ length: n }, (_, i) => Math.abs(a[i * 3] - b[i * 3]) + Math.abs(a[i * 3 + 1] - b[i * 3 + 1]) + Math.abs(a[i * 3 + 2] - b[i * 3 + 2])), W, H, 3, 2);
  const done = new Uint8Array(n);
  let thing = [];
  for (let i = 0; i < n; i += 1) {
    if (done[i] || off[i] < 45) continue;
    const spot = [i];
    done[i] = 1;
    for (let k = 0; k < spot.length; k += 1) {
      const x = spot[k] % W;
      for (const next of [x && spot[k] - 1, x < W - 1 && spot[k] + 1, spot[k] - W, spot[k] + W]) if (next !== false && next >= 0 && next < n && !done[next] && off[next] >= 45) { done[next] = 1; spot.push(next); }
    }
    if (spot.length > thing.length) thing = spot;
  }
  const xs = thing.map((i) => i % W).sort((p, q) => p - q);
  const ys = thing.map((i) => i / W | 0).sort((p, q) => p - q);
  // Without the last few pixels, such as a blade of grass that was painted anew.
  const part = (all, k) => all[Math.round((all.length - 1) * k)];
  const [left, right, top, low] = [part(xs, 0.002), part(xs, 0.998), part(ys, 0.002), part(ys, 0.998)];
  if (thing.length < n * 0.02 || thing.length > n * 0.4 || right - left > W * 0.97 || low - top > H * 0.5) return null;
  const zoom = Math.min(most, (W * width) / (right - left));
  if (zoom < 1.05) return null;
  // With what is close around it, and a soft edge, so that no rim is seen.
  const shape = new Float32Array(n);
  for (const i of thing) shape[i] = 1;
  const wide = soften(shape, W, H, 6, 2).map((v) => (v > 0.15 ? 1 : 0));
  // Nothing of the empty place shows through between its parts.
  const outside = new Uint8Array(n);
  const open = [];
  for (let i = 0; i < n; i += 1) if (!wide[i] && (i < W || i >= n - W || i % W === 0 || i % W === W - 1)) { outside[i] = 1; open.push(i); }
  while (open.length) {
    const j = open.pop();
    const x = j % W;
    for (const next of [x && j - 1, x < W - 1 && j + 1, j - W, j + W]) if (next !== false && next >= 0 && next < n && !outside[next] && !wide[next]) { outside[next] = 1; open.push(next); }
  }
  const soft = soften(outside.map((v) => 1 - v), W, H, 3, 2);
  const cut = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i += 1) { a.copy(cut, i * 4, i * 3, i * 3 + 3); cut[i * 4 + 3] = Math.round(255 * soft[i]); }
  const piece = `${target}.piece.png`;
  await write(cut, piece, { alpha: true });
  const [w, h] = [W, H].map((v) => Math.round(v * zoom));
  const [x, y] = [Math.round(W / 2 - ((left + right) / 2) * zoom), Math.round(H * bottom - low * zoom)];
  // It is larger than the picture by now, so only the part that is seen is read back.
  const large = await read(piece, { width: w, height: h, alpha: true });
  fs.rmSync(piece, { force: true });
  // Away from where it stood, it is the approved place itself.
  const out = Buffer.from(a);
  for (let i = 0; i < n * 3; i += 1) { const m = soft[i / 3 | 0]; out[i] = Math.round(a[i] * (1 - m) + b[i] * m); }
  for (let v = Math.max(0, y); v < Math.min(H, y + h); v += 1) for (let u = Math.max(0, x); u < Math.min(W, x + w); u += 1) {
    const [i, j] = [(v * W + u) * 3, ((v - y) * w + u - x) * 4];
    const m = large[j + 3] / 255;
    if (m) for (let c = 0; c < 3; c += 1) out[i + c] = Math.round(out[i + c] * (1 - m) + large[j + c] * m);
  }
  await write(out, target);
  return { zoom, box: { left: (left * zoom + x) / W, right: (right * zoom + x) / W, top: (top * zoom + y) / H, bottom: (low * zoom + y) / H } };
}

// ---------- Something alone on a plain background ----------
// Cuts it out along its own edge, by letting the background run in from the sides. Returns null when the background isn't plain, and
// otherwise { left, top, width, height, area }, in parts of the picture. holes: also what is closed in, such as inside a handle. The cut-out keeps the size of the picture it came from.
export async function cutOut(picture, target, { holes = false } = {}) {
  const size = await sizeOf(picture);
  if (!size) return null;
  const scale = Math.min(1, 1280 / Math.max(size.width, size.height));
  const [w, h] = [size.width, size.height].map((v) => Math.max(2, Math.round(v * scale)));
  const pixels = await read(picture, { width: w, height: h, alpha: true });
  const n = w * h;
  const rim = [];
  for (let x = 0; x < w; x += 1) rim.push(x);
  for (let y = 0; y < h; y += 1) rim.push(y * w, y * w + w - 1);
  // See-through already.
  const clear = rim.filter((i) => pixels[i * 4 + 3] < 20).length > rim.length * 0.5;
  const plain = [0, 1, 2].map((c) => rim.map((i) => pixels[i * 4 + c]).sort((a, b) => a - b)[rim.length >> 1]);
  const off = (i) => (clear ? pixels[i * 4 + 3] : Math.max(...plain.map((v, c) => Math.abs(pixels[i * 4 + c] - v))));
  const limit = 26;
  if (!clear && rim.filter((i) => off(i) < limit).length < rim.length * 0.6) return null;
  const outside = new Uint8Array(n);
  const open = [];
  for (let i = 0; i < n; i += 1) if ((i < w || i >= n - w || i % w === 0 || i % w === w - 1) && off(i) < limit) { outside[i] = 1; open.push(i); }
  while (open.length) {
    const j = open.pop();
    const x = j % w;
    for (const next of [x && j - 1, x < w - 1 && j + 1, j - w, j + w]) if (next !== false && next >= 0 && next < n && !outside[next] && off(next) < limit) { outside[next] = 1; open.push(next); }
  }
  // What shows through a closed shape, such as the handle of a can. Not for characters, whose clothes may have the same colour.
  if (holes) {
    const seen = new Uint8Array(n);
    for (let i = 0; i < n; i += 1) {
      if (outside[i] || seen[i] || off(i) >= limit) continue;
      const hole = [i];
      seen[i] = 1;
      for (let k = 0; k < hole.length; k += 1) {
        const x = hole[k] % w;
        for (const next of [x && hole[k] - 1, x < w - 1 && hole[k] + 1, hole[k] - w, hole[k] + w]) if (next !== false && next >= 0 && next < n && !outside[next] && !seen[next] && off(next) < limit) { seen[next] = 1; hole.push(next); }
      }
      if (hole.length > n * 0.0003) for (const j of hole) outside[j] = 1;
    }
  }
  let [left, top, right, bottom, area] = [w, h, -1, -1, 0];
  for (let i = 0; i < n; i += 1) if (!outside[i]) { area += 1; left = Math.min(left, i % w); right = Math.max(right, i % w); top = Math.min(top, i / w | 0); bottom = Math.max(bottom, i / w | 0); }
  if (area < n * 0.01) return null;
  const inside = soften(outside.map((v) => 1 - v), w, h, 1, 2);
  const out = Buffer.from(pixels);
  // A little inside the edge, so that nothing of the background comes along.
  for (let i = 0; i < n; i += 1) out[i * 4 + 3] = Math.round(Math.min(pixels[i * 4 + 3], 255 * Math.min(1, Math.max(0, (inside[i] - 0.5) * 2.2))));
  await write(out, target, { width: w, height: h, alpha: true });
  return { left: left / w, top: top / h, width: (right - left + 1) / w, height: (bottom - top + 1) / h, area: area / n };
}

// Pictures from games often have a thick black edge around them, like a sticker. Copied by the model it becomes a black shell behind the
// thing, so it is peeled off, with what is black inside a handle. Saves only the thing, cut out and cropped, and returns
// { width, height, grip, edge }: grip is the middle of its uppermost part, from 0 to 1, and edge whether there was a black one. Null when there is nothing to cut out.
export async function peel(picture, target) {
  const cut = `${target}.cut.png`;
  try {
    if (!await cutOut(picture, cut, { holes: true })) return null;
    const { width: w, height: h } = await sizeOf(cut);
    const n = w * h;
    const pixels = await read(cut, { width: w, height: h, alpha: true });
    const solid = Uint8Array.from({ length: n }, (_, i) => (pixels[i * 4 + 3] > 128 ? 1 : 0));
    const light = (i) => Math.max(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]);
    const beside = (i) => [i % w ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1, i - w, i + w].filter((j) => j >= 0 && j < n);
    const spread = (list, test, done) => { for (let k = 0; k < list.length; k += 1) for (const j of beside(list[k])) if (!done[j] && test(j)) { done[j] = 1; list.push(j); } return list; };
    const before = solid.reduce((a, b) => a + b, 0);
    const gone = solid.map((v) => 1 - v);
    let edge = false;
    // The edge itself is soft, so it is looked at a few pixels further in.
    let rim = [...gone.keys()].filter((i) => gone[i]);
    const deep = Uint8Array.from(gone);
    for (let t = 0; t < Math.max(4, w / 90); t += 1) { const next = []; for (const i of rim) for (const j of beside(i)) if (!deep[j]) { deep[j] = 1; next.push(j); } rim = next; }
    if (rim.length && rim.filter((i) => light(i) < 60).length > rim.length * 0.6) { edge = true; gone.set(deep); spread(rim, (j) => light(j) < 75, gone); }
    const seen = Uint8Array.from(gone);
    const top = [...solid.keys()].find((i) => solid[i]) / w | 0;
    const bottom = [...solid.keys()].findLast((i) => solid[i]) / w | 0;
    for (let i = 0; i < n; i += 1) {
      if (seen[i] || light(i) >= 45) continue;
      seen[i] = 1;
      const hole = spread([i], (j) => light(j) < 60, seen);
      if (hole.length > before * 0.004 && (hole[hole.length >> 1] / w | 0) < top + (bottom - top) * 0.45) for (const j of hole) gone[j] = 1;
    }
    // Only the largest piece: a lid that hung on the black edge alone would float.
    const found = Uint8Array.from(gone);
    let best = [];
    for (let i = 0; i < n; i += 1) if (!found[i]) { found[i] = 1; const piece = spread([i], () => true, found); if (piece.length > best.length) best = piece; }
    // Something that is black itself stays as it is.
    const kept = best.length > before * 0.35 ? Uint8Array.from({ length: n }) : solid;
    if (kept !== solid) for (const i of best) kept[i] = 1;
    const inside = soften(kept, w, h, 2, 2);
    let [left, right, upper, lower] = [w, -1, h, -1];
    for (let i = 0; i < n; i += 1) {
      const a = Math.round(255 * Math.min(1, Math.max(0, (inside[i] - 0.6) * 3)));
      pixels[i * 4 + 3] = a;
      if (a > 20) { left = Math.min(left, i % w); right = Math.max(right, i % w); upper = Math.min(upper, i / w | 0); lower = Math.max(lower, i / w | 0); }
    }
    const [cw, ch] = [right - left + 1, lower - upper + 1];
    if (cw < 8 || ch < 8) return null;
    const out = Buffer.alloc(cw * ch * 4);
    for (let y = 0; y < ch; y += 1) pixels.copy(out, y * cw * 4, ((y + upper) * w + left) * 4, ((y + upper) * w + right + 1) * 4);
    let [sum, count] = [0, 0];
    for (let y = 0; y < ch * 0.06; y += 1) for (let x = 0; x < cw; x += 1) if (out[(y * cw + x) * 4 + 3] > 128) { sum += x; count += 1; }
    await write(out, target, { width: cw, height: ch, alpha: true });
    return { width: cw, height: ch, grip: count ? sum / count / cw : 0.5, edge: edge && kept !== solid };
  } finally {
    fs.rmSync(cut, { force: true });
  }
}

// ---------- The can in the viewer's hand ----------
// The model doesn't keep to the drawing: it lights the background, and paints the can higher or smaller. So the edge is looked for in the
// picture itself. The background runs in from the top and the left, where nothing is held, and may change slowly, as light on a wall does.
// Returns null when that doesn't give one clean thing that comes in from the right. Then nothing of the picture may be used.
// want: where the can belongs, in parts of the picture. The cut-out is moved there, so that the arm still leaves at the right edge.
export async function cutHeld(picture, target, want) {
  const n = W * H;
  const pixels = await read(picture, { alpha: true });
  const smooth = [0, 1, 2].map((c) => soften(Float32Array.from({ length: n }, (_, i) => pixels[i * 4 + c]), W, H, 1, 1));
  const [step, limit] = [0.08, 20];
  // An edge is sudden, and light on a wall isn't. Red metal is never the wall.
  const sudden = (i) => {
    const [x, y] = [i % W, i / W | 0];
    const [a, b, c, d] = [y * W + Math.max(0, x - 2), y * W + Math.min(W - 1, x + 2), Math.max(0, y - 2) * W + x, Math.min(H - 1, y + 2) * W + x];
    return smooth[0][i] - smooth[1][i] > 80 || smooth.some((v) => Math.abs(v[a] - v[b]) > 14 || Math.abs(v[c] - v[d]) > 14);
  };
  const wall = Uint8Array.from({ length: n }, (_, i) => (sudden(i) ? 0 : 1));
  const outside = new Uint8Array(n);
  const seen = smooth.map((v) => Float32Array.from(v)); // what the background looks like on the way to every spot
  const open = [];
  for (let x = 0; x < W; x += 1) { outside[x] = 1; open.push(x); }
  for (let y = 1; y < H; y += 1) { outside[y * W] = 1; open.push(y * W); }
  const spread = (list) => {
    for (let k = 0; k < list.length; k += 1) {
      const j = list[k];
      const x = j % W;
      for (const next of [x && j - 1, x < W - 1 && j + 1, j - W, j + W]) {
        if (next === false || next < 0 || next >= n || outside[next] || !wall[next]) continue;
        if (seen.some((v, c) => Math.abs(smooth[c][next] - v[j]) >= limit)) continue;
        outside[next] = 1;
        seen.forEach((v, c) => { v[next] = v[j] * (1 - step) + smooth[c][next] * step; });
        list.push(next);
      }
    }
  };
  spread(open);
  // The background further on, where the can hides it: the average of what is seen around it, or of all of it.
  const all = outside.reduce((a, b) => a + b, 0);
  const usual = smooth.map((v) => v.reduce((sum, p, i) => sum + p * outside[i], 0) / all);
  const known = soften(outside, W, H, 40, 2);
  const behind = smooth.map((v) => { const sum = soften(v.map((p, i) => p * outside[i]), W, H, 40, 2); return sum.map((p, i) => (known[i] > 0.002 ? p / known[i] : usual[smooth.indexOf(v)])); });
  const alike = (i, most = limit) => behind.every((v, c) => Math.abs(smooth[c][i] - v[i]) < most);
  // The flood stops a little before the edge.
  for (let t = 0; t < 12; t += 1) {
    const more = [];
    for (let i = 0; i < n; i += 1) if (!outside[i] && ((i % W && outside[i - 1]) || (i % W < W - 1 && outside[i + 1]) || outside[i - W] || outside[i + W]) && alike(i, 28)) more.push(i);
    for (const i of more) outside[i] = 1;
  }
  // Inside the handle, and below the arm.
  const groups = (test) => {
    const done = new Uint8Array(n);
    const list = [];
    for (let i = 0; i < n; i += 1) {
      if (done[i] || !test(i)) continue;
      const group = [i];
      done[i] = 1;
      for (let k = 0; k < group.length; k += 1) {
        const x = group[k] % W;
        for (const next of [x && group[k] - 1, x < W - 1 && group[k] + 1, group[k] - W, group[k] + W]) if (next !== false && next >= 0 && next < n && !done[next] && test(next)) { done[next] = 1; group.push(next); }
      }
      list.push(group);
    }
    return list.sort((a, b) => b.length - a.length);
  };
  for (const hole of groups((i) => !outside[i] && alike(i))) if (hole.length > n * 0.0003) for (const i of hole) outside[i] = 1;
  const [held, ...crumbs] = groups((i) => !outside[i]);
  if (!held || crumbs.reduce((sum, g) => sum + g.length, 0) > held.length * 0.05) return null;
  for (const i of crumbs.flat()) outside[i] = 1;
  let [left, top, right, bottom] = [W, H, -1, -1];
  for (const i of held) { left = Math.min(left, i % W); right = Math.max(right, i % W); top = Math.min(top, i / W | 0); bottom = Math.max(bottom, i / W | 0); }
  const box = { left: left / W, top: top / H, width: (right - left + 1) / W, height: (bottom - top + 1) / H, area: held.length / n };
  const size = Math.min(1.5, Math.max(1, want.height / box.height));
  if (left < W * 0.03 || top < H * 0.03 || right < W - 3 || box.height * 1.5 < want.height * 0.9 || box.height > want.height * 1.6 || box.area < want.area * 0.35) return null;

  // Fine hairs on the arm come with a rim of background, so the edge is made even, and at the edge the colours are those from a little
  // further inside.
  const small = soften(outside.map((v) => 1 - v), W, H, 3, 2).map((v) => (v > 0.93 ? 1 : 0));
  const even = soften(small, W, H, 3, 2).map((v, i) => (v > 0.12 && !outside[i] ? 1 : 0));
  // Two arms at the right side are two hands.
  const arms = [];
  for (let y = 0; y < H; y += 1) if (!outside[y * W + W - 3]) { if (y && !outside[(y - 1) * W + W - 3]) arms[arms.length - 1] += 1; else arms.push(1); }
  if (arms.filter((n) => n > H * 0.03).length !== 1) return null;
  const inside = soften(even, W, H, 1, 2);
  const core = soften(even, W, H, 2, 2).map((v) => (v > 0.97 ? 1 : 0));
  const near = soften(core, W, H, 3, 2);
  const inner = [0, 1, 2].map((c) => soften(core.map((v, i) => v * pixels[i * 4 + c]), W, H, 3, 2));
  const out = Buffer.from(pixels);
  for (let i = 0; i < n; i += 1) {
    if (!core[i] && near[i] > 0.01) for (let c = 0; c < 3; c += 1) out[i * 4 + c] = Math.min(255, Math.round(inner[c][i] / near[i]));
    out[i * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0, (inside[i] - 0.5) * 2.2)));
  }
  const cut = `${target}.whole.png`;
  await write(out, cut, { alpha: true });
  const [w, h] = [W, H].map((v) => Math.round((v * size) / 2) * 2);
  const x = Math.max(W - w, Math.round(want.left * W - box.left * w));
  const y = Math.round(want.top * H - box.top * h);
  try {
    // Room for it on every side, and then the frame out of that.
    await promisify(execFile)(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', cut, '-vf', `format=rgba,scale=${w}:${h}:flags=lanczos,pad=${w + 4 * W}:${h + 4 * H}:${2 * W}:${2 * H}:color=black@0,crop=${W}:${H}:${2 * W - x}:${2 * H - y}`, '-frames:v', '1', target], SOON);
  } finally {
    fs.rmSync(cut, { force: true });
  }
  return box;
}

// The size of a PNG, from its first bytes.
export async function sizeOf(file) {
  const handle = await fs.promises.open(file);
  try {
    const { buffer } = await handle.read(Buffer.alloc(24), 0, 24, 0);
    return buffer.toString('latin1', 1, 4) === 'PNG' ? { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) } : null;
  } finally {
    await handle.close();
  }
}

// How different two pictures are, from 0 to 255.
export async function difference(one, two) {
  const [a, b] = await Promise.all([one, two].map((f) => read(f, SMALL)));
  return a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;
}
