// Pictures for the tests that measure, drawn point by point: a little man and a car of simple shapes, flat with dark outlines or shaded like a doll.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const [W, H] = [240, 400];
// at(x, y): the colour of a point, or null for the background. The numbers are in points of a picture of 240 x 400. Gives the file.
export const pictures = (dir) => function picture(name, at, { back = () => [255, 255, 255], w = W, h = H } = {}) {
  const file = path.join(dir, `${name}.png`);
  const px = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const c = at(x, y) ?? back(x, y); for (let k = 0; k < 3; k += 1) px[(y * w + x) * 3 + k] = Math.max(0, Math.min(255, Math.round(c[k]))); }
  assert.equal(spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: px }).status, 0);
  return file;
};
// A little man of simple shapes: a red hat, a face, a green coat and blue legs. ink: with dark outlines. head: how large the head is. coat: its colour.
export const figure = ({ head = 1, coat = [47, 143, 91], ink = true, shade = null, wide = 1 } = {}) => (px, y) => {
  const x = 120 + (px - 120) / wide;
  const parts = [
    [(p, q) => p > 70 && p < 170 && q > 40 && q < 62, [184, 67, 47]],
    [(p, q) => Math.hypot(p - 120, q - 105) < 48 * head, [231, 180, 143]],
    [(p, q) => p > 75 && p < 165 && q > 140 && q < 290, coat],
    [(p, q) => ((p > 85 && p < 112) || (p > 128 && p < 155)) && q > 280 && q < 360, [59, 74, 122]],
  ];
  const [found] = parts.filter(([is]) => is(x, y));
  if (!found) return null;
  const [is, colour] = found;
  const rim = ink && [[4, 0], [-4, 0], [0, 4], [0, -4]].some(([a, b]) => !is(x + a, y + b));
  return rim ? [28, 30, 36] : shade ? colour.map((v) => v * shade(x, y)) : colour;
};
// Lit from the right side, as a doll is.
export const lit = (x, y) => 0.55 + 0.7 * ((x - 60) / 120) - 0.2 * Math.sin(y / 40);
// A car, seen from the side, in a picture of 400 x 240.
export const car = ({ colour = [40, 90, 170], ink = true } = {}) => (x, y) => {
  const parts = [
    [(p, q) => Math.hypot(p - 120, q - 180) < 28 || Math.hypot(p - 290, q - 180) < 28, [58, 60, 66]],
    [(p, q) => p > 130 && p < 270 && q > 75 && q < 112, [168, 208, 232]],
    [(p, q) => p > 105 && p < 295 && q > 60 && q < 125, [240, 240, 236]],
    [(p, q) => p > 60 && p < 350 && q > 120 && q < 180, colour],
  ];
  const [found] = parts.filter(([is]) => is(x, y));
  if (!found) return null;
  const [is, c] = found;
  return ink && [[4, 0], [-4, 0], [0, 4], [0, -4]].some(([a, b]) => !is(x + a, y + b)) ? [28, 30, 36] : c;
};
