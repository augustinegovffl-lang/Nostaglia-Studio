// Clips that move as in stop motion get the missing pictures, and all others stay as they are.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';

const dir = sandbox();
process.env.NOSTALGIA_LOCAL_DIR = path.join(dir, 'local');
const { narratorPython } = await import('../src/local.js');
const { smoothInPlace } = await import('../src/smooth.js');
const { finishClip } = await import('../src/hand.js');
const { lastFrame, probe } = await import('../src/film.js');

const ff = (...args) => { const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
const W = 192;
const H = 320;
// A ball rolls to the right in front of a wall, `rate` times a second, and the clip has 24 pictures a second. It makes a sound too.
function rolls(name, rate, speed = 60) {
  const [ball, clip] = [path.join(dir, 'ball.png'), path.join(dir, `${name}.mp4`)];
  ff('-f', 'lavfi', '-i', 'color=black:s=64x64,format=rgba', '-vf', "geq=r=230:g='90+2*Y':b=60:a='255*lt(hypot(X-32,Y-32),30)'", '-frames:v', '1', ball);
  ff('-f', 'lavfi', '-i', `color=0x304050:s=${W}x${H}:r=${rate}:d=2`, '-loop', '1', '-r', String(rate), '-i', ball, '-f', 'lavfi', '-i', 'sine=frequency=300:duration=2',
    '-filter_complex', `[0:v]geq=lum='60+30*sin(X/9)*cos(Y/13)':cb=120:cr=130[wall];[wall][1:v]overlay=x='10+${speed}*t':y=120:shortest=1,fps=24,format=yuv420p[v]`, '-map', '[v]', '-map', '2:a', '-t', '2', '-crf', '12', '-c:a', 'aac', clip);
  return clip;
}
// Where the ball is in every picture.
function places(clip) {
  const { stdout } = spawnSync('ffmpeg', ['-v', 'error', '-i', clip, '-vf', `crop=${W}:20:0:142,scale=${W}:1:flags=area,format=rgb24`, '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 24 });
  return Array.from({ length: stdout.length / 3 / W }, (_, n) => {
    let [sum, weight] = [0, 0];
    for (let x = 0; x < W; x += 1) if (stdout[(n * W + x) * 3] > 150) { sum += x; weight += 1; }
    return sum / weight;
  });
}

test('without the part that can do it, a clip stays as it is', async () => {
  const clip = rolls('alone', 12);
  const before = fs.readFileSync(clip);
  assert.equal(await smoothInPlace(clip), null);
  assert.ok(before.equals(fs.readFileSync(clip)));
});

const able = spawnSync('python3', ['-c', 'import cv2; assert int(cv2.__version__.split(".")[0]) >= 5']).status === 0;
test('every second picture that only repeats the one before is drawn anew, in between its neighbours', { skip: !able && 'this computer has no OpenCV 5' }, async () => {
  fs.mkdirSync(path.dirname(narratorPython()), { recursive: true });
  fs.writeFileSync(narratorPython(), '#!/bin/sh\nexec python3 "$@"\n', { mode: 0o755 });
  const clip = rolls('doubled', 12);
  const from = places(clip);
  assert.ok(from.filter((x, i) => i && x === from[i - 1]).length >= 20, 'it stutters');
  const found = await smoothInPlace(clip);
  assert.ok(found.repeated >= 20 && found.drawn === found.repeated && found.moving >= 40, JSON.stringify(found));
  const to = places(clip);
  assert.equal(to.length, from.length);
  const steps = to.slice(1, -1).map((x, i) => x - to[i]); // after the last picture nothing comes that it could be drawn towards
  assert.ok(steps.every((s) => s > 0.8 && s < 4.2), `it moves on in every picture: ${steps.map((s) => s.toFixed(1))}`);
  for (const i of [0, 2, 20, from.length - 1]) assert.ok(Math.abs(to[i] - from[i]) < 0.6, 'the others are where they were');
  const { audio, fps, seconds } = await probe(clip);
  assert.deepEqual([audio, fps, Math.round(seconds)], [true, 24, 2]);
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.startsWith('doubled')), ['doubled.mp4'], 'nothing is left lying around');

  // Smooth already, or nobody moves: not one byte is changed.
  for (const other of [rolls('smooth', 24), rolls('still', 12, 0)]) {
    const before = fs.readFileSync(other);
    assert.equal((await smoothInPlace(other)).drawn, 0);
    assert.ok(before.equals(fs.readFileSync(other)));
  }
});

test('when the drawing fails altogether, the clip stays as it is, and the page can still say that it stutters', { skip: !able && 'this computer has no OpenCV 5' }, async () => {
  fs.writeFileSync(narratorPython(), '#!/bin/sh\njob=$(cat)\ncase "$job" in *rife*) kill -9 $$ ;; esac\nprintf %s "$job" | python3 "$@"\n', { mode: 0o755 });
  const clip = rolls('crash', 12);
  const before = fs.readFileSync(clip);
  const { repeated, drawn } = await smoothInPlace(clip);
  assert.ok(repeated >= 20 && drawn === 0);
  assert.ok(before.equals(fs.readFileSync(clip)));
});

test('a clip without sound is finished with the sound of another, with or without a hand on top', async () => {
  const [clip, mute, hand, target] = [rolls('sound', 24), ...['mute.mkv', 'hand.png', 'done.mp4'].map((f) => path.join(dir, f))];
  ff('-i', clip, '-an', '-c:v', 'ffv1', '-pix_fmt', 'bgr0', mute);
  ff('-f', 'lavfi', '-i', 'color=0xb01010:s=60x80,format=rgba', '-frames:v', '1', hand);
  for (const on of [null, { width: W, height: H }]) {
    await finishClip(mute, target, { hand: on && { file: hand, x: 100, y: 200, width: 60 }, on, sound: clip });
    assert.equal((await probe(target)).audio, true);
    // The colours are those of the clip that was finished without the detour.
    const straight = path.join(dir, 'straight.mp4');
    await finishClip(clip, straight, { hand: on && { file: hand, x: 100, y: 200, width: 60 }, on });
    const [a, b] = await Promise.all([target, straight].map(async (f) => {
      await lastFrame(f, `${f}.png`, { width: 54, height: 96 });
      return spawnSync('ffmpeg', ['-v', 'error', '-i', `${f}.png`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout;
    }));
    assert.ok(a.every((v, i) => Math.abs(v - b[i]) <= 6), 'the same colours');
  }
});
