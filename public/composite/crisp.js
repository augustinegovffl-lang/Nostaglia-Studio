// A drawing that is seen from so close by that one of its points covers several points of the screen. Read as usual, its edges get soft there and have steps, while
// the grass and the hands around it stay sharp. So there is a larger copy of it for that, in which the way from the colour on one side of an edge to the colour on
// its other side is as narrow as when the drawing is seen from further away, along a smooth line. Nothing gets into it that isn't in the file: every plain area
// keeps its colour, and as long as it isn't seen enlarged, the file itself is read as before.
//
// A photograph has small things everywhere, and would look painted like that. So it has no such copy, see drawnIn.
//
// Only numbers in and out, no page, so tests can look at it. A picture is { data, width, height }, as a canvas gives it.
import { clamp, soft } from './moves.js';

const LINES = 60; // so many of its lines are looked at
const CALM = 8; // of 255: so little differs between two points that lie beside each other in a plain area, also when the file was saved with losses
const [PHOTO, DRAWING] = [0.6, 0.7]; // how much of it is plain
// How sure it is that a picture is drawn, from 0 to 1.
// Measured on 31 December 2026: drawings of games had 0.72 to 0.86 of plain points, also from pictures that were saved with losses. Paintings that look like
// photographs, and frames of films, had 0.27 to 0.69.
export function drawnIn({ data, width, height }) {
  if (width < 3 || height < 3) return 0;
  const many = Math.min(LINES, height - 2);
  const row = width * 4;
  let [all, plain] = [0, 0];
  for (let k = 0; k < many; k += 1) {
    const first = (1 + Math.floor(((k + 0.5) / many) * (height - 2))) * row;
    for (let i = first + 4; i < first + row - 4; i += 4) {
      if (data[i + 3] < 250 || data[i - 1] < 250 || data[i + 7] < 250 || data[i + 3 - row] < 250 || data[i + 3 + row] < 250) continue;
      all += 1;
      let most = 0;
      for (let q = i; q < i + 3; q += 1) most = Math.max(most, Math.abs(data[q - 4] - data[q + 4]), Math.abs(data[q - row] - data[q + row]));
      if (most < CALM) plain += 1;
    }
  }
  return all ? soft((plain / all - PHOTO) / (DRAWING - PHOTO)) : 0;
}

const PLAIN = 3; // of 255: where nothing around a point differs by more, nothing has to be done
const NARROW = 3.6; // so much narrower the way over an edge gets
const [NEAR, FAR] = [0.7, 1.35]; // so far from it, in points, the colours of its two sides are taken. The nearer one is for thin lines
// The same picture with k times as many points to each side. much: how sure it is that it is a drawing, see drawnIn.
export function enlarged({ data, width: w, height: h }, k, much = 1) {
  // Its colours with their transparency multiplied in, so that nothing of what nobody sees gets into an edge. Two more points go around it, like those at its edges.
  const R = 2;
  const wide = w + 2 * R;
  const line = wide * 4;
  const from = new Float32Array(line * (h + 2 * R));
  for (let y = 0, o = 0; y < h + 2 * R; y += 1) for (let x = 0; x < wide; x += 1, o += 4) {
    const i = (Math.min(h - 1, Math.max(0, y - R)) * w + Math.min(w - 1, Math.max(0, x - R))) * 4;
    const a = data[i + 3] / 255;
    from[o] = data[i] * a; from[o + 1] = data[i + 1] * a; from[o + 2] = data[i + 2] * a; from[o + 3] = data[i + 3];
  }
  const busy = busyIn(from, wide, h + 2 * R);
  const out = new Uint8ClampedArray(w * k * h * k * 4);
  // Where its new points lie between the old ones, and how much each of the four around them counts, read smoothly, and for how that changes.
  const phases = Array.from({ length: k }, (_, i) => {
    const at = (i + 0.5) / k - 0.5;
    const f = at - Math.floor(at);
    const e = 1 - f;
    return { at, first: Math.floor(at), f, b: [e ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (3 * e ** 3 - 6 * e * e + 4) / 6, f ** 3 / 6], g: [-e * e / 2, (3 * f * f - 4 * f) / 2, (4 * e - 3 * e * e) / 2, f * f / 2] };
  });
  const [now, c, dx, dy, goes, a, a_, b, b_] = Array.from({ length: 9 }, () => new Float64Array(4));
  const [rows, slopes] = [new Float64Array(20), new Float64Array(20)]; // the five points above each other around one point, put together for one line between them
  const read = (to, x, y) => { // between four points, as usual
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const i = y0 * line + x0 * 4;
    const p = (1 - fx) * (1 - fy);
    const q = fx * (1 - fy);
    const s = (1 - fx) * fy;
    const v = fx * fy;
    for (let n = 0; n < 4; n += 1) to[n] = from[i + n] * p + from[i + 4 + n] * q + from[i + line + n] * s + from[i + line + 4 + n] * v;
  };
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3];
  for (let y = 0; y < h; y += 1) for (let j = 0; j < k; j += 1) {
    const { at: down, first: firstY, f: fy, b: by, g: gy } = phases[j];
    let o = (y * k + j) * w * k * 4;
    for (let x = 0; x < w; x += 1) {
      const here = (y + R) * wide + x + R;
      const edge = much > 0 && busy[here] > 0;
      if (edge) {
        for (let m = 0; m < 5; m += 1) for (let n = 0; n < 4; n += 1) {
          const i = (here + m - 2 + (firstY - 1) * wide) * 4 + n;
          rows[m * 4 + n] = from[i] * by[0] + from[i + line] * by[1] + from[i + 2 * line] * by[2] + from[i + 3 * line] * by[3];
          slopes[m * 4 + n] = from[i] * gy[0] + from[i + line] * gy[1] + from[i + 2 * line] * gy[2] + from[i + 3 * line] * gy[3];
        }
      }
      for (let i = 0; i < k; i += 1, o += 4) {
        const { at: across, first: firstX, f: fx, b: bx, g: gx } = phases[i];
        const p = (here + firstX + firstY * wide) * 4;
        for (let n = 0; n < 4; n += 1) now[n] = (from[p + n] * (1 - fx) + from[p + 4 + n] * fx) * (1 - fy) + (from[p + line + n] * (1 - fx) + from[p + line + 4 + n] * fx) * fy;
        if (edge) sharpen(x + R + across, y + R + down, (firstX + 1) * 4, bx, gx);
        const alpha = now[3];
        if (alpha > 0) { out[o] = (now[0] * 255) / alpha; out[o + 1] = (now[1] * 255) / alpha; out[o + 2] = (now[2] * 255) / alpha; }
        out[o + 3] = alpha;
      }
    }
  }
  return { data: out, width: w * k, height: h * k };

  function sharpen(x, y, first, bx, gx) {
    // Read smoothly, and how it changes to the right and down.
    let [xx, xy, yy] = [0, 0, 0];
    for (let n = 0; n < 4; n += 1) {
      const m = first + n;
      c[n] = rows[m] * bx[0] + rows[m + 4] * bx[1] + rows[m + 8] * bx[2] + rows[m + 12] * bx[3];
      const right = rows[m] * gx[0] + rows[m + 4] * gx[1] + rows[m + 8] * gx[2] + rows[m + 12] * gx[3];
      const below = slopes[m] * bx[0] + slopes[m + 4] * bx[1] + slopes[m + 8] * bx[2] + slopes[m + 12] * bx[3];
      dx[n] = right; dy[n] = below;
      xx += right * right; xy += right * below; yy += below * below;
    }
    // The way in which it changes most, over all of its colours, and by how much each of them changes there.
    const turn = 0.5 * Math.atan2(2 * xy, xx - yy);
    const nx = Math.cos(turn);
    const ny = Math.sin(turn);
    for (let n = 0; n < 4; n += 1) goes[n] = dx[n] * nx + dy[n] * ny;
    read(a, x - nx * NEAR, y - ny * NEAR); read(a_, x - nx * FAR, y - ny * FAR);
    read(b, x + nx * NEAR, y + ny * NEAR); read(b_, x + nx * FAR, y + ny * FAR);
    // Of the two points on each side the one that differs more, softly where they are nearly the same.
    const apart = Math.max(1e-6, dot(b, goes) - dot(a, goes)) * 0.2;
    const low = clamp(0.5 + (dot(a, goes) - dot(a_, goes)) / apart);
    const high = clamp(0.5 + (dot(b_, goes) - dot(b, goes)) / apart);
    let [all, on, is] = [0, 0, 0]; // on: how far on the way from one side to the other this point is, and is: how far its colour is, read as usual
    for (let n = 0; n < 4; n += 1) { a[n] += (a_[n] - a[n]) * low; b[n] += (b_[n] - b[n]) * high; const d = b[n] - a[n]; all += d * d; on += (c[n] - a[n]) * d; is += (now[n] - a[n]) * d; }
    const strong = much * clamp((Math.sqrt(all) - 10) / 25);
    if (strong <= 0) return;
    const more = strong * (clamp((on / all - 0.5) * NARROW + 0.5) - is / all);
    // Never beyond what is there: where three colours meet, the way between two of them would lead further.
    for (let n = 0; n < 4; n += 1) now[n] = Math.min(Math.max(a[n], b[n], now[n]), Math.max(Math.min(a[n], b[n], now[n]), now[n] + (b[n] - a[n]) * more));
  }
}
// Where something differs from what is around it, within two points.
function busyIn(from, w, h) {
  const line = w * 4;
  const one = new Uint8Array(w * h);
  for (let y = 0, i = 0; y < h; y += 1) for (let x = 0; x < w; x += 1, i += 4) {
    let most = 0;
    for (let n = i; n < i + 4; n += 1) {
      if (x + 1 < w) most = Math.max(most, Math.abs(from[n] - from[n + 4]));
      if (y + 1 < h) most = Math.max(most, Math.abs(from[n] - from[n + line]));
    }
    if (most > PLAIN) one[i / 4] = 1;
  }
  const [across, all] = [new Uint8Array(w * h), new Uint8Array(w * h)];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) for (let n = Math.max(0, x - 2); n <= Math.min(w - 1, x + 2); n += 1) across[y * w + x] |= one[y * w + n];
  for (let y = 0; y < h; y += 1) for (let n = Math.max(0, y - 2); n <= Math.min(h - 1, y + 2); n += 1) for (let x = 0; x < w; x += 1) all[y * w + x] |= across[n * w + x];
  return all;
}
