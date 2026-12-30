// Somebody draws over what has to go away in a finished picture. The picture model gets the picture with a plain grey shape there and paints what
// is behind it, and only that part of what it painted is laid into the old picture. So everything else stays as it was, pixel for pixel. Asked in
// words to take away one of two gulls, the real model took away both.
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { MOST, isTooMuch, shapeOf } from '../public/spots.js';
import { SOON, atMost } from './ends.js';
import { sizeOf } from './pixels.js';

const FFMPEG = () => process.env.FFMPEG_PATH || 'ffmpeg';
const GREY = 128;

// What was drawn: [[x, y, r], ...]. x is a part of the width, y of the height, and r of the width. Null when there is nothing usable, or when it is
// more than half of the picture, because then nothing is left that says what belongs there.
export function cleanSpots(raw) {
  if (!Array.isArray(raw)) return null;
  const spots = raw.slice(0, MOST).filter((s) => Array.isArray(s) && s.length === 3 && s.every(Number.isFinite) && s[0] >= 0 && s[0] <= 1 && s[1] >= 0 && s[1] <= 1 && s[2] > 0 && s[2] <= 0.5)
    .map((s) => s.map((n) => Math.round(n * 1e4) / 1e4));
  return spots.length && !isTooMuch(spots) ? spots : null;
}

// Where in the picture that is, as somebody would say it, or '' when it is not near an edge.
export function whereIs(spots) {
  const middle = (k) => (Math.min(...spots.map((s) => s[k])) + Math.max(...spots.map((s) => s[k]))) / 2;
  const [across, down] = [middle(0), middle(1)];
  const words = [down < 0.3 ? 'top' : down > 0.8 ? 'bottom' : '', across < 0.3 ? 'left' : across > 0.7 ? 'right' : ''].filter(Boolean);
  return words.length ? `at the ${words.join(' ')}` : '';
}

async function read(file, { width, height }) {
  const { stdout } = await promisify(execFile)(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', `scale=${width}:${height}:flags=lanczos,format=rgb24`, '-frames:v', '1', '-f', 'rawvideo', '-'],
    { encoding: 'buffer', maxBuffer: width * height * 3 + 4096, ...SOON });
  if (stdout.length !== width * height * 3) throw new Error('This picture could not be read.');
  return stdout;
}
const write = (pixels, target, { width, height }) => new Promise((resolve, reject) => {
  const child = atMost(spawn(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${width}x${height}`, '-i', '-', '-frames:v', '1', target], { stdio: ['pipe', 'ignore', 'pipe'] }), SOON.timeout);
  let said = '';
  child.stderr.on('data', (d) => { said += d; });
  child.stdin.on('error', () => {}); // the exit code says it
  child.on('error', reject);
  child.on('close', (code) => (code !== 0 ? reject(new Error(`The picture could not be saved. ${said.slice(-300)}`)) : resolve()));
  child.stdin.end(pixels);
});

// The average around every pixel, r in each direction. Three times is close to a soft blur.
function soften(values, w, h, r, times = 3) {
  let from = Float32Array.from(values);
  let to = new Float32Array(from.length);
  const along = (start, step, n) => {
    const at = (i) => from[start + Math.min(n - 1, Math.max(0, i)) * step];
    let sum = 0;
    for (let i = -r; i <= r; i += 1) sum += at(i);
    for (let i = 0; i < n; i += 1) { to[start + i * step] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); }
  };
  for (let t = 0; t < times; t += 1) {
    for (let y = 0; y < h; y += 1) along(y * w, 1, w);
    [from, to] = [to, from];
    for (let x = 0; x < w; x += 1) along(x, w, h);
    [from, to] = [to, from];
  }
  return from;
}

// The picture as the model gets it.
export async function cover(file, spots, target) {
  const size = await sizeOf(file);
  const pixels = Buffer.from(await read(file, size));
  shapeOf(spots, size.width, size.height).forEach((there, i) => { if (there) pixels.fill(GREY, i * 3, i * 3 + 3); });
  await write(pixels, target, size);
}

const OTHER = 28; // levels by which something differs so much that it is another thing
// Lays what was painted there into the old picture. A model shifts the light of the whole picture a little, so what it painted gets the colours that
// it has around the spot in the old one. Whatever sticks out of what was drawn, such as the feet of a bird or its shadow, goes along when the model
// has changed it too. Another thing far away that it changed stays out. Returns which part of the picture is new, from 0 to 1.
export async function layIn(old, painted, spots, target) {
  const size = await sizeOf(old);
  const { width: w, height: h } = size;
  const [was, is] = await Promise.all([read(old, size), read(painted, size)]);
  const edge = Math.max(2, Math.round(w * 0.01));
  const drawn = shapeOf(spots, w, h, edge);

  // How the light differs around the spot, carried on into it from the outside, first from close by and then from further away.
  const shift = [0, 1, 2].map(() => new Float32Array(w * h));
  const known = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) {
    const apart = [0, 1, 2].map((c) => was[i * 3 + c] - is[i * 3 + c]);
    if (!drawn[i] && Math.max(...apart.map(Math.abs)) <= OTHER) { known[i] = 1; apart.forEach((d, c) => { shift[c][i] = d; }); }
  }
  const light = [0, 1, 2].map(() => new Float32Array(w * h));
  const open = new Uint8Array(w * h).fill(1);
  for (let r = edge * 2; r < w; r *= 2) {
    const near = soften(known, w, h, r);
    const sums = shift.map((s) => soften(s, w, h, r));
    let left = 0;
    for (let i = 0; i < w * h; i += 1) if (open[i]) { if (near[i] > 0.05) { sums.forEach((s, c) => { light[c][i] = s[i] / near[i]; }); open[i] = 0; } else left += 1; }
    if (!left) break;
  }
  const even = light.map((l) => soften(l, w, h, edge * 2));
  const now = (i, c) => Math.min(255, Math.max(0, is[i * 3 + c] + even[c][i]));

  const differs = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) differs[i] = Math.max(...[0, 1, 2].map((c) => Math.abs(was[i * 3 + c] - now(i, c))));
  const other = soften(differs, w, h, 1, 1);
  const reach = shapeOf(spots, w, h, Math.round(w * 0.12));
  const taken = Uint8Array.from(drawn);
  const next = [];
  drawn.forEach((there, i) => { if (there) next.push(i); });
  while (next.length) {
    const i = next.pop();
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !taken[j] && reach[j] && other[j] > OTHER) { taken[j] = 1; next.push(j); }
  }

  // A soft edge, a little outside of it, so that nothing of what was there shows through.
  const wide = soften(taken, w, h, edge, 1).map((v) => (v > 0.02 ? 1 : 0));
  const soft = soften(wide, w, h, Math.max(1, Math.round(edge / 2)));
  const pixels = Buffer.from(was);
  let share = 0;
  for (let i = 0; i < w * h; i += 1) if (soft[i] > 0.004) { share += soft[i]; for (let c = 0; c < 3; c += 1) pixels[i * 3 + c] = Math.round(was[i * 3 + c] * (1 - soft[i]) + now(i, c) * soft[i]); }
  await write(pixels, target, size);
  return share / (w * h);
}
