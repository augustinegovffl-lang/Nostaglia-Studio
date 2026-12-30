// Drawing over something in a finished picture: what counts as drawn, the grey shape for the picture model, and laying in only that spot.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { MOST } from '../public/spots.js';
import { wipePrompt } from '../src/storyboard.js';
import { cleanSpots, cover, layIn, whereIs } from '../src/wipe.js';

const dir = sandbox();
const [W, H] = [180, 320];
const at = (name) => path.join(dir, name);
// color: (x, y) => [r, g, b]
function paint(name, color) {
  const pixels = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) pixels.set(color(x, y), (y * W + x) * 3);
  const { status, stderr } = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-frames:v', '1', at(name)], { input: pixels });
  assert.equal(status, 0, String(stderr));
  return at(name);
}
const read = (file) => spawnSync('ffmpeg', ['-loglevel', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: W * H * 4 }).stdout;
const pixel = (raw, x, y) => [...raw.subarray((y * W + x) * 3, (y * W + x) * 3 + 3)];

const wall = (x, y) => [90 + Math.round(x / 4), 110 + Math.round(y / 8), 140];
const inDisk = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) <= r;

test('what was drawn has to be dots in the picture, and not more than half of it', () => {
  assert.equal(cleanSpots(null), null);
  assert.equal(cleanSpots([]), null);
  assert.equal(cleanSpots('all'), null);
  assert.equal(cleanSpots([[0.5, 0.5]]), null, 'a dot without a size');
  assert.equal(cleanSpots([[1.4, 0.5, 0.05], [0.5, Number.NaN, 0.05], [0.5, 0.5, 0]]), null, 'dots that are not in the picture');
  assert.deepEqual(cleanSpots([[0.123456, 0.5, 0.05], ['a', 1, 1]]), [[0.1235, 0.5, 0.05]]);
  assert.equal(cleanSpots(Array.from({ length: MOST + 500 }, () => [0.5, 0.5, 0.05])).length, MOST);
  const all = []; for (let y = 0; y <= 1; y += 0.02) for (let x = 0; x <= 1; x += 0.05) all.push([x, y, 0.05]);
  assert.equal(cleanSpots(all), null, 'all of the picture');
});

test('where it is in the picture is said as somebody would say it, but only when something else should be there', () => {
  assert.equal(whereIs([[0.8, 0.1, 0.05], [0.9, 0.2, 0.05]]), 'at the top right');
  assert.equal(whereIs([[0.1, 0.5, 0.05]]), 'at the left');
  assert.equal(whereIs([[0.5, 0.9, 0.05]]), 'at the bottom');
  assert.equal(whereIs([[0.2, 0.5, 0.05], [0.8, 0.7, 0.05]]), '', 'in the middle nothing has to be said');
  assert.match(wipePrompt('a small white cat sleeps there', 'at the top right'), /without the grey shape\. Where it was, the picture simply goes on, .* And exactly there, at the top right of the picture, is now this: a small white cat sleeps there\. It has the same light and the same style/);
  assert.match(wipePrompt('a white envelope'), /without the grey shape\. Where it was, this is seen now: a white envelope\. It has the same light/);
  assert.match(wipePrompt(''), /without the grey shape\. Where it was, the picture simply goes on/);
});

test('the picture model gets plain grey where somebody drew, and everything else as it is', async () => {
  const old = paint('old-1.png', wall);
  await cover(old, cleanSpots([[0.5, 0.5, 0.1]]), at('grey.png'));
  const [was, is] = [read(old), read(at('grey.png'))];
  assert.deepEqual(pixel(is, 90, 160), [128, 128, 128]);
  assert.deepEqual(pixel(is, 90, 144), [128, 128, 128]);
  for (const [x, y] of [[0, 0], [90, 130], [60, 160], [179, 319]]) assert.deepEqual(pixel(is, x, y), pixel(was, x, y));
});

test('only that spot comes out of the new picture, in the old light, with whatever sticks out of it', async () => {
  // A red ball with a long tail on a wall. Somebody draws over the ball, not over the tail. The model takes both away, makes everything a bit
  // brighter, and paints a blue ball far away that nobody asked for.
  const tail = (x, y) => y >= 98 && y <= 102 && x >= 100 && x <= 122;
  const old = paint('old-2.png', (x, y) => (inDisk(x, y, 90, 100, 14) || tail(x, y) ? [220, 30, 30] : wall(x, y)));
  const painted = paint('new-2.png', (x, y) => (inDisk(x, y, 40, 270, 16) ? [20, 40, 230] : wall(x, y).map((v) => v + 7)));
  const share = await layIn(old, painted, cleanSpots([[0.5, 100 / 320, 0.1]]), at('laid.png'));
  const [was, is] = [read(old), read(at('laid.png'))];
  for (const [x, y] of [[90, 100], [84, 92], [103, 100], [118, 100]]) {
    const [want, got] = [wall(x, y), pixel(is, x, y)];
    assert.ok(want.every((v, c) => Math.abs(v - got[c]) <= 4), `the wall goes on at ${x},${y}: ${got} instead of ${want}`);
  }
  assert.deepEqual(pixel(is, 40, 270), pixel(was, 40, 270), 'the blue ball stays out');
  let changed = 0;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (pixel(is, x, y).some((v, c) => v !== pixel(was, x, y)[c])) { changed += 1; assert.ok(Math.abs(y - 100) < 40 && Math.abs(x - 95) < 60, `nothing changes far away, but it did at ${x},${y}`); }
  assert.ok(changed > 500 && share > 0 && share < 0.1, `${changed} pixels, share ${share}`);
});
