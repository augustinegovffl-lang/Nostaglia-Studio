// The files of somebody laid over a film that has drifted away from its drawing, see scripts/lay_over.py. Ground, sky and file are painted here point by point, so
// it is known exactly where everything belongs. In the middle the viewer looks up, and for a while there is nothing but a sky in which nothing can be measured.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { sandbox } from './helpers.js';

const dir = sandbox();
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const LAY = fileURLToPath(new URL('../scripts/lay_over.py', import.meta.url));
const noPython = spawnSync('python3', ['-c', 'import cv2, numpy']).status !== 0 && 'Python with OpenCV is not here';
const [W, H, MANY] = [216, 384, 48];
const UP = [16, 32]; // the pictures in which only the sky is seen
const looksUp = (n) => n >= UP[0] && n < UP[1];

// Soft spots of every size, always the same ones.
const dice = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const spots = (x, y) => { const [i, j] = [Math.floor(x), Math.floor(y)]; const [a, b] = [x - i, y - j].map((v) => v * v * (3 - 2 * v)); return (dice(i, j) * (1 - a) + dice(i + 1, j) * a) * (1 - b) + (dice(i, j + 1) * (1 - a) + dice(i + 1, j + 1) * a) * b; };
const ground = (x, y) => 60 + 70 * (0.6 * spots(x / 9, y / 9) + 0.4 * spots(x / 4 + 50, y / 4));
const sky = (y) => 150 + (40 * y) / H;
// How far the film is away from the drawing, in points.
const drift = (n) => [2.6 * Math.sin((2 * Math.PI * n) / 44), 1.6 - 1.6 * Math.cos((2 * Math.PI * n) / 60)];

// point: (n, x, y) => the four numbers of a point, from 0 to 255.
function film(name, point, codec) {
  const raw = Buffer.alloc(W * H * 4 * MANY);
  for (let n = 0, i = 0; n < MANY; n += 1) for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) for (const v of point(n, x, y)) { raw[i] = Math.max(0, Math.min(255, v)); i += 1; }
  const file = path.join(dir, name);
  const r = spawnSync(FFMPEG, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', '24', '-i', '-', ...codec, file], { input: raw });
  assert.equal(r.status, 0, String(r.stderr));
  return file;
}
const FINE = ['-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '8', '-colorspace', 'bt709'];
const BOX = [88, 200, 128, 240]; // where the file is in the drawing, in every picture

test('A file goes along with the film, and stays as it is while there is nothing to measure by', { skip: noPython }, () => {
  const guide = film('guide.mp4', (n, x, y) => { const v = looksUp(n) ? sky(y) : ground(x, y); return [v, v * 0.8, v * 0.7, 255]; }, FINE);
  const made = film('film.mp4', (n, x, y) => {
    const [right, down] = drift(n);
    const v = (looksUp(n) ? sky(y) : 1.12 * ground(x - right, y - down)) + 14 * (spots(x / 2.5 + 7, y / 2.5) - 0.5); // it has a grain of its own, which stays where it is
    return [v, v * 0.8, v * 0.7, 255];
  }, FINE);
  const layer = film('layer.mov', (n, x, y) => (x >= BOX[0] && x < BOX[2] && y >= BOX[1] && y < BOX[3] ? [20, 40, 220, 255] : [0, 0, 0, 0]), ['-c:v', 'qtrle', '-pix_fmt', 'argb']);
  const target = path.join(dir, 'laid.mp4');
  const at = Array(MANY).fill([BOX[0] / W, BOX[1] / H, BOX[2] / W, BOX[3] / H]);
  const job = { film: made, guide, lead: 0, base: made, pace: 24, layer, things: [{ id: 'box', at }], width: W, height: H, fps: 24, codec: ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '8', '-pix_fmt', 'yuv420p'], target, ffmpeg: FFMPEG };
  const done = spawnSync('python3', [LAY], { input: JSON.stringify(job), encoding: 'utf8' });
  assert.equal(done.status, 0, done.stderr.slice(-600));
  const said = JSON.parse(done.stdout.trim().split('\n').pop());
  assert.equal(said.pictures, MANY);
  assert.ok(said.things[0].most < 0.03, `it went ${said.things[0].most} of the width away`);

  const raw = spawnSync(FFMPEG, ['-v', 'error', '-i', target, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 }).stdout;
  // The middle of it and its size, to a part of a point: every point counts as much as it is blue.
  const seen = Array.from({ length: MANY }, (_, n) => {
    let [sx, sy, all] = [0, 0, 0];
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = ((n * H + y) * W + x) * 3; const blue = Math.max(0, Math.min(1, (raw[i + 2] - raw[i]) / 200)); if (blue > 0.1) { sx += (x + 0.5) * blue; sy += (y + 0.5) * blue; all += blue; } }
    return { x: sx / all, y: sy / all, wide: Math.sqrt(all) };
  });
  for (const [n, one] of seen.entries()) {
    const [right, down] = drift(n);
    const off = Math.hypot(one.x - (BOX[0] + BOX[2]) / 2 - right, one.y - (BOX[1] + BOX[3]) / 2 - down);
    assert.ok(Math.abs(one.wide / seen[0].wide - 1) < 0.03, `picture ${n}: it is ${one.wide.toFixed(1)} points large, and ${seen[0].wide.toFixed(1)} at the beginning`);
    assert.ok(off < (looksUp(n) ? 4 : 1.2), `picture ${n}: off by ${off.toFixed(2)} points`); // nobody can know better in the sky
    if (n) assert.ok(Math.hypot(one.x - seen[n - 1].x, one.y - seen[n - 1].y) < 1.6, `picture ${n}: it jumps`);
  }
});

test('The film gets the light and the colours of the drawing up to the line between sky and ground, and its lines stay its own', { skip: noPython }, () => {
  const LINE = 130; // the sky is above it
  const place = (x, y) => (y < LINE ? [225, 90 + 0.2 * y, 60] : [1, 0.82, 0.4].map((v) => v * (18 + 26 * spots(x / 23, y / 17))));
  // The film's sky is more orange. Its ground is a third darker, and browner from one picture to the next. And it has grass of its own.
  const grass = (x, y) => (y < LINE ? 1 : 0.6 + 0.8 * spots(x / 1.9 + 90, y / 1.9));
  const other = (n, y) => (y < LINE ? [1.03, 1.15, 0.85] : [0.8, 0.7 - 0.15 * (n / MANY), 0.75]);
  const points = (n, x, y) => { const o = other(n, y); const g = grass(x, y); return place(x, y).map((v, c) => v * o[c] * g); };
  const guide = film('drawn.mp4', (n, x, y) => [...place(x, y), 255], FINE);
  const made = film('other.mp4', (n, x, y) => [...points(n, x, y), 255], FINE);
  const layer = film('nothing.mov', () => [0, 0, 0, 0], ['-c:v', 'qtrle', '-pix_fmt', 'argb']);
  const target = path.join(dir, 'coloured.mp4');
  const job = { film: made, guide, lead: 0, base: made, pace: 24, layer, things: [], width: W, height: H, fps: 24, codec: ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '4', '-pix_fmt', 'yuv420p'], target, ffmpeg: FFMPEG };
  const done = spawnSync('python3', [LAY], { input: JSON.stringify(job), encoding: 'utf8' });
  assert.equal(done.status, 0, done.stderr.slice(-600));
  const said = JSON.parse(done.stdout.trim().split('\n').pop());
  assert.ok(said.light[0] > said.light[1] && said.light[1] < 0.85, `what it says about the light: ${said.light}`);

  const raw = (file) => spawnSync(FFMPEG, ['-v', 'error', '-i', file, '-vf', 'scale=flags=accurate_rnd+full_chroma_int,format=rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 }).stdout;
  const [drawn, before, now] = [guide, made, target].map(raw);
  const mean = (all, n, x0, y0, c, wide = 27, high = 10) => { let sum = 0; for (let y = y0; y < y0 + high; y += 1) for (let x = x0; x < x0 + wide; x += 1) sum += all[((n * H + y) * W + x) * 3 + c]; return sum / (wide * high); };
  const apart = (all, n) => { let most = 0; for (let y = 0; y + 10 <= H; y += 10) for (let x = 0; x + 27 <= W; x += 27) for (const c of [0, 1, 2]) most = Math.max(most, Math.abs(mean(all, n, x, y, c) - mean(drawn, n, x, y, c))); return most; };
  // Right at the line a few points are of both, so a little more is allowed than the 2 of 255 that it is everywhere else.
  for (const n of [0, 20, MANY - 1]) assert.ok(apart(now, n) < 6 && apart(before, n) > 10, `picture ${n}: ${apart(now, n).toFixed(1)} of 255 apart somewhere, and ${apart(before, n).toFixed(1)} before`);
  // Its own grass is still there: how each point differs from those around it.
  let [ab, aa, bb] = [0, 0, 0];
  for (let y = LINE + 20; y < H - 4; y += 2) for (let x = 4; x < W - 4; x += 2) {
    const own = (all) => all[((20 * H + y) * W + x) * 3] - mean(all, 20, x - 3, y - 3, 0, 7, 7);
    const [a, b] = [own(before), own(now)];
    ab += a * b; aa += a * a; bb += b * b;
  }
  assert.ok(ab / Math.sqrt(aa * bb) > 0.9 && bb > aa, `${ab / Math.sqrt(aa * bb)}, ${bb / aa}`);
});
