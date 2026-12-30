// The pieces of a film that the video AI has made, joined to one. A video AI goes on from the last pictures of the piece before, so each of them begins with the
// light that the one before ended with, and then it has to stay the same however many of them there are.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { joinPieces } from '../src/encounter/film.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-pieces-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const at = (name) => path.join(dir, name);
const ffmpeg = (args, input) => {
  const { status, stdout, stderr } = spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { input, maxBuffer: 1 << 28 });
  assert.equal(status, 0, String(stderr));
  return stdout;
};
const [W, H] = [144, 256];
// An evening: a red sky that gets darker towards the ground, with a little more light from the left to the right.
const evening = Buffer.alloc(W * H * 3);
for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const k = (1 - y / H) * (0.8 + (0.2 * x) / W); evening.set([30 + 170 * k, 14 + 70 * k, 10 + 30 * k], (y * W + x) * 3); }
// The way a video AI writes it: in the older system of colours, without saying so.
const piece = (name, frames, light = 1) => {
  const seen = Buffer.from(evening.map((v) => Math.round(v * light)));
  ffmpeg(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-vf', `loop=${frames - 1}:1,fps=24,setpts=N/24/TB,scale=out_color_matrix=bt601:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p,setparams=colorspace=unknown`, '-frames:v', String(frames), '-r', '24', '-c:v', 'libx264', '-crf', '8', at(name)], seen);
  return at(name);
};
// How much red, green and blue there is in every picture of a film, from 0 to 255.
function lightIn(file) {
  const raw = ffmpeg(['-i', file, '-vf', 'scale=36:64:flags=area+accurate_rnd+full_chroma_int,format=rgb24', '-f', 'rawvideo', '-']);
  const one = 36 * 64 * 3;
  return Array.from({ length: raw.length / one }, (_, i) => [0, 1, 2].map((c) => { let sum = 0; for (let k = i * one + c; k < (i + 1) * one; k += 3) sum += raw[k]; return sum / (36 * 64); }));
}
const apart = (a, b) => Math.max(...a.map((v, c) => Math.abs(v - b[c])));

test('A film out of five pieces has the same light from its first picture to its last', async () => {
  const pieces = Array.from({ length: 5 }, (_, i) => ({ from: i * 16, to: i * 16 + 24, carry: i ? 9 : 0, file: piece(`piece-${i}.mp4`, 25) }));
  await joinPieces(pieces, at('joined.mp4'));
  const light = lightIn(at('joined.mp4'));
  assert.equal(light.length, 89);
  const [there] = lightIn(pieces[0].file);
  const most = Math.max(...light.map((l) => apart(l, there)));
  assert.ok(most < 0.6, `${most.toFixed(2)} of 255 away from the light of the first piece`);
});

test('A piece that came out a little brighter gets the light of the one before', async () => {
  const pieces = [1, 1.05].map((light, i) => ({ from: i * 16, to: i * 16 + 24, carry: i ? 9 : 0, file: piece(`other-${i}.mp4`, 25, light) }));
  await joinPieces(pieces, at('brighter.mp4'));
  const light = lightIn(at('brighter.mp4'));
  const [before, after] = [apart(...pieces.map((p) => lightIn(p.file)[0])), apart(light[0], light.at(-1))];
  assert.ok(before > 3 && after < 0.35 * before, `${after.toFixed(2)} instead of ${before.toFixed(2)}`);
});
