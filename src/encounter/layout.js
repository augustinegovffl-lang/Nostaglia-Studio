// Whether a painted picture kept the camera of the rough frame that it was painted on, and everything in its place. The colours and the
// materials are meant to be other ones, so only the edges are compared: how much alike they lie, from 0 to 1, at the best small shift.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { FFMPEG } from '../video.js';

const [W, H] = [90, 160];
const SHIFT = 4;
// Measured on frames of the stage and what was painted on them: the same view reaches 0.5 to 0.8, another one stays below 0.35. A second,
// smaller car inside the first one can't be told apart like this (0.53), that is for the person to see.
export const KEPT = 0.42;

async function edges(file) {
  const { stdout } = await promisify(execFile)(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', `scale=${W}:${H}:flags=area,format=gray`, '-frames:v', '1', '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 1 << 24 });
  const at = (x, y) => Math.log1p(stdout[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))]); // in the dark, small steps count too
  const sharp = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y += 1) for (let x = 1; x < W - 1; x += 1) sharp[y * W + x] = Math.hypot(at(x + 1, y) - at(x - 1, y), at(x, y + 1) - at(x, y - 1));
  const soft = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y += 1) for (let x = 1; x < W - 1; x += 1) for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) soft[y * W + x] += sharp[(y + i) * W + x + j] / 9;
  return soft;
}
function alike(a, b, dx, dy) {
  let [n, sa, sb, aa, bb, ab] = [0, 0, 0, 0, 0, 0];
  for (let y = SHIFT; y < H - SHIFT; y += 1)
    for (let x = SHIFT; x < W - SHIFT; x += 1) {
      const [u, v] = [a[(y + dy) * W + x + dx], b[y * W + x]];
      n += 1; sa += u; sb += v; aa += u * u; bb += v * v; ab += u * v;
    }
  return (n * ab - sa * sb) / Math.sqrt((n * aa - sa * sa) * (n * bb - sb * sb) + 1e-9);
}
export async function sameView(frame, painted) {
  const [a, b] = await Promise.all([edges(frame), edges(painted)]);
  let best = 0;
  for (let dy = -SHIFT; dy <= SHIFT; dy += 1) for (let dx = -SHIFT; dx <= SHIFT; dx += 1) best = Math.max(best, alike(a, b, dx, dy));
  return best;
}
