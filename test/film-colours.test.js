// The colours of a scene in the finished video. The page draws its scenes in one system of colours, and the video is in another one. What was said yes to in the scene
// has to look the same there, also in the dark, where one level more or less is a tenth of the light. So nothing is measured with FFmpeg's own way back here,
// which makes the same small mistakes again: the stored numbers are read, and worked out exactly.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-test-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
process.env.NOSTALGIA_DATA_DIR = path.join(dir, 'data');
const { EXACT, joinFilm } = await import('../src/film.js');
const { FFMPEG } = await import('../src/video.js');

// Four stripes: earth and grass in the last light, a red sky, and the red of a can.
const STRIPES = [[16, 11, 6], [27, 22, 14], [81, 36, 27], [180, 60, 30]];
const [W, H] = [108, 192];
// matrix, range: how the clip counts its colours. The page draws with bt601 and pc, a video model films with bt601 and tv, and other films have bt709 and tv.
function clip(matrix, range) {
  const file = path.join(dir, `${matrix}-${range}.mp4`);
  // A little rough, as grass and earth are, so that it doesn't matter how a single number was rounded.
  let seed = 7;
  const rough = () => { seed = (seed * 48271) % 2147483647; return Math.round((seed / 2147483647 - 0.5) * 11); };
  const one = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i += 1) STRIPES[Math.min(3, Math.floor((4 * Math.floor(i / W)) / H))].forEach((v, c) => { one[3 * i + c] = v + rough(); });
  execFileSync(FFMPEG(), ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', '24', '-i', '-', '-vf', `scale=out_color_matrix=${matrix}:out_range=${range}:${EXACT},format=${range === 'pc' ? 'yuvj420p' : 'yuv420p'}`,
    '-c:v', 'libx264', '-qp', '0', '-color_range', range, '-colorspace', matrix === 'bt709' ? 'bt709' : 'bt470bg', file], { input: Buffer.concat(Array(24).fill(one)) });
  return file;
}
// What is really in the middle of every stripe, out of the stored numbers of a picture in the middle.
function colours(file, { w, h, matrix, range }) {
  const raw = execFileSync(FFMPEG(), ['-v', 'error', '-i', file, '-vf', "select='eq(n\\,12)'", '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1e8 });
  assert.equal(raw.length, (w * h * 3) / 2);
  const [kr, kb] = matrix === 'bt709' ? [0.2126, 0.0722] : [0.299, 0.114];
  const middle = (from, wide, high, n) => { let [sum, all] = [0, 0]; for (let y = Math.round(high * (n + 0.3) / 4); y < high * (n + 0.7) / 4; y += 1) for (let x = Math.round(wide * 0.2); x < wide * 0.8; x += 1) { sum += raw[from + y * wide + x]; all += 1; } return sum / all; };
  return STRIPES.map((_, n) => {
    let [y, u, v] = [middle(0, w, h, n), middle(w * h, w / 2, h / 2, n) - 128, middle((w * h * 5) / 4, w / 2, h / 2, n) - 128];
    if (range === 'tv') [y, u, v] = [((y - 16) * 255) / 219, (u * 255) / 224, (v * 255) / 224];
    const [r, b] = [y + 2 * (1 - kr) * v, y + 2 * (1 - kb) * u];
    return [r, (y - kr * r - kb * b) / (1 - kr - kb), b];
  });
}

test('what is dark in a scene is just as dark in the finished video, in whatever way its clip counts the colours', async () => {
  for (const [matrix, range] of [['bt601', 'pc'], ['bt601', 'tv'], ['bt709', 'tv']]) {
    const file = clip(matrix, range);
    const target = path.join(dir, 'film.mp4');
    await joinFilm({ shots: [{ clip: file, seconds: 1, narration: '' }], captions: false, fades: false, fps: 24, workDir: path.join(dir, 'join'), target });
    const [before, after] = [colours(file, { w: W, h: H, matrix, range }), colours(target, { w: 1080, h: 1920, matrix: 'bt709', range: 'tv' })];
    before.forEach((stripe, n) => stripe.forEach((should, c) => {
      assert.ok(Math.abs(should - STRIPES[n][c]) < 1.6, `the clip itself: ${should}`);
      assert.ok(Math.abs(after[n][c] - should) < 0.6, `${matrix} ${range}, stripe ${n + 1}, ${['red', 'green', 'blue'][c]}: ${after[n][c].toFixed(1)} instead of ${should.toFixed(1)}`);
    }));
  }
});
