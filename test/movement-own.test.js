// Version C of the movement test with somebody's own files in it, see src/motion-test.js. The video AI never gets to see them, and they are laid over its film as
// they are, just like in the scenes of their film. The video AI is a stand-in here: it does what it is shown, only a little closer, a little to the side and a
// little brighter, as if it had drifted. The cart and the can are drawn by the tests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { filming, goneAlong } from './filming.js';
import { noBrowser, ownLibrary } from './own-library.js';

const SIZE = { width: 288, height: 512 };
process.env.NOSTALGIA_MOVE_SIZE = `${SIZE.width}x${SIZE.height}`;
const { dir, ok, comfy, add } = await ownLibrary(test);
const { noPython, asked, pretend } = await filming(comfy);
const { narratorPython } = await import('../src/local.js');
const { getProject } = await import('../src/storage.js');
const { stillAt } = await import('../src/composite/film.js');
const { placesIn } = await import('../src/roadside.js');
const { FRAMES } = await import('../src/motion-test.js');
// How the camera went is measured in movement.test.js. It takes longer than everything else in here.
if (!noPython) fs.writeFileSync(narratorPython(), fs.readFileSync(narratorPython(), 'utf8').replace('exec', 'case "$1" in */read_motion.py) echo "not in this test" >&2; exit 1;; esac\nexec'));

const testDir = path.join(process.env.NOSTALGIA_DATA_DIR, 'motion-test');
const FILE = path.join(testDir, 'roadside.json');
const saved = () => JSON.parse(fs.readFileSync(FILE, 'utf8'));
const now = async () => (await ok('GET', '/api/move')).test;
const through = async () => { for (;;) { const t = await now(); if (!t.running && !t.waits) return t; await new Promise((r) => { setTimeout(r, 100); }); } };
// The points of one picture of a film, or of a picture.
const pointsOf = (file, n = 0) => spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-v', 'error', '-i', file, '-vf', `select='eq(n\\,${n})',scale=${SIZE.width}:${SIZE.height}`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 }).stdout;
// The middle of what is red around the place where the can is drawn, from 0 to 1, and how many points that are. The road and the sky are red as well, but further up.
function canIn(points, [left, top, right, bottom]) {
  let [sx, sy, many] = [0, 0, 0];
  for (let y = Math.round((top - 0.03) * SIZE.height); y < (bottom + 0.03) * SIZE.height; y += 1) for (let x = Math.round((left - 0.05) * SIZE.width); x < Math.min(1, right + 0.05) * SIZE.width; x += 1) {
    const i = (y * SIZE.width + x) * 3;
    if (points[i] > 40 && points[i + 1] < points[i] * 0.45 && points[i + 2] < points[i] * 0.45) { sx += x + 0.5; sy += y + 0.5; many += 1; }
  }
  return { x: sx / many / SIZE.width, y: sy / many / SIZE.height, many };
}

let last; // the box of the can in the last picture, from 0 to 1
const guides = []; // the last picture of every drawing that the video AI was shown

test('The video AI is shown the place without the files of the person, and they lie over its film where the ground has gone', { skip: noBrowser || noPython, timeout: 1800000 }, async () => {
  const who = await add('betsy', 'can');
  pretend('real');
  await ok('POST', '/api/move/test', { what: 'prepare', uses: { vehicle: who.betsy, thing: who.can } });
  const shown = await through();
  assert.equal(shown.failed, null);
  assert.deepEqual([shown.fresh, shown.originals.length], [true, 2]);
  await ok('POST', '/api/move/test', { what: 'approve' });

  // Somebody had begun this test with an older version of the app, in which the drawing had their files in it.
  for (const f of ['old-rough.mp4', 'old-depth.mp4', 'old-piece.mp4']) fs.writeFileSync(path.join(testDir, f), 'x');
  fs.writeFileSync(FILE, JSON.stringify({ ...saved(), guides: { rough: 'old-rough.mp4', depth: 'old-depth.mp4' }, versions: { c: { tries: 1, pieces: { 'part-1': { file: 'old-piece.mp4', seconds: 1 } } } } }));
  // The first film has nothing to do with the drawing, so that piece is filmed once more.
  comfy.astray = 1;
  const does = comfy.film;
  comfy.film = (inputs, target) => { const { guides: [[file]], pictures } = JSON.parse(inputs.plan); guides.push({ end: pointsOf(file, inputs.num_frames - 1), first: pictures[0] && pointsOf(pictures[0][0]) }); return does(inputs, target); };
  await ok('POST', '/api/move/test', { what: 'start', id: 'c' });
  const said = await through();
  assert.equal(said.failed, null, said.failed?.says);
  const [a, , c] = said.versions;
  assert.deepEqual([a.film, asked.map((x) => x.frames)], [null, [97, 97, 105]]);
  assert.ok(c.film && c.laid && !c.problems.some((p) => p.id === 'older'));
  assert.ok(c.laid.follows > 0.5, `${c.laid.follows}`);
  assert.equal(c.laid.things.length, 2);
  const kept = saved();
  assert.deepEqual([kept.versions.c.tries, kept.versions.c.pieces['part-1'].file !== 'old-piece.mp4', !!kept.guides.files], [2, true, true]);
  const seeds = comfy.log.flatMap((g) => Object.values(g)).filter((n) => n.inputs.num_frames).map((n) => n.inputs.seed ?? JSON.parse(n.inputs.plan).seed);
  assert.equal(new Set(seeds).size, 3, `every try begins from another seed: ${seeds}`);

  // Nothing of theirs is in what it was shown and told.
  const project = getProject(said.project);
  const [cart, can] = placesIn(project);
  last = can.at[FRAMES - 1];
  const inside = (b) => !!b && b[0] < 1 && b[1] < 1 && b[2] > 0 && b[3] > 0;
  assert.deepEqual([cart.at[0], can.at[0], last].map(inside), [true, false, true], 'the vehicle is seen first, and the can at the end');
  for (const { prompt } of asked) assert.doesNotMatch(prompt, /betsy|\bcart\b|\bcan\b|\bgas\b|vehicle|driver|nobody/i);
  assert.ok(asked.every((x) => x.twice <= 2), `whoever reads the drawing, its colours are right: ${asked.map((x) => x.twice)}`);
  const drawn = pointsOf(await stillAt(project, (FRAMES - 1) / 24, path.join(dir, 'end.png'), { ...SIZE }));
  const is = canIn(drawn, last);
  assert.ok(is.many > 60, `the can in the drawing: ${is.many}`);
  assert.ok(canIn(guides.at(-1).end, last).many < 0.05 * is.many, 'the can is not in the drawing that the video AI got');
  const [start, first] = [pointsOf(path.join(testDir, kept.start.file)), guides[0].first];
  const off = (from, to) => { let [sum, many] = [0, 0]; for (let y = Math.round(from[1] * SIZE.height); y < to[1] * SIZE.height; y += 1) for (let x = Math.max(0, Math.round(from[0] * SIZE.width)); x < Math.min(1, to[0]) * SIZE.width; x += 1) { sum += Math.abs(start[(y * SIZE.width + x) * 3 + 1] - first[(y * SIZE.width + x) * 3 + 1]); many += 1; } return sum / many; };
  const [vehicle, beside] = [off(cart.at[0].slice(0, 2), cart.at[0].slice(2)), off([0.86, 0], [1, 0.3])]; // its long shadow lies on the grass in front of it, so not everything else is the same
  assert.ok(vehicle > 4 && beside < 1.5, `the vehicle is not in the first picture that it got: ${vehicle} and ${beside}`);

  // In the finished film the can stands where the ground around it has gone.
  const film = pointsOf(path.join(testDir, path.basename(c.film)), FRAMES - 1);
  const [has, should] = [canIn(film, last), goneAlong(is)];
  assert.ok(has.many > 0.7 * is.many, `${has.many} of ${is.many}`);
  assert.ok(Math.hypot(has.x - should.x, ((has.y - should.y) * 16) / 9) < 0.006, JSON.stringify({ was: is, has, should }));
  assert.deepEqual(fs.readdirSync(testDir).filter((f) => /^(making|raw|whole)-/.test(f)), [], 'nothing is left over');
});

test('A film that doesn\'t follow the drawing is not taken, and one from an older version of the app is named', { skip: noBrowser || noPython, timeout: 900000 }, async () => {
  const film = saved().versions.c;
  const { laid, ...older } = film;
  fs.writeFileSync(FILE, JSON.stringify({ ...saved(), versions: { c: older } }));
  assert.deepEqual((await now()).versions[2].problems.map((p) => p.id).slice(0, 1), ['older']);
  fs.writeFileSync(FILE, JSON.stringify({ ...saved(), versions: { c: film } }));

  const before = asked.length;
  comfy.astray = 3;
  await ok('POST', '/api/move/test', { what: 'start', id: 'c' });
  const said = await through();
  assert.deepEqual([said.failed?.id, asked.length - before, said.versions[2].film, said.versions[2].begun], ['c', 3, null, 0]);
  assert.match(said.failed.says, /didn't follow the drawing in 3 tries/);
  assert.equal(saved().versions.c.tries, 4, 'the next one begins from other seeds');

  // When the program that measures is not complete, that is said before anything is filmed.
  const python = fs.readFileSync(narratorPython(), 'utf8');
  fs.writeFileSync(narratorPython(), '#!/bin/sh\nexit 1\n');
  await ok('POST', '/api/move/test', { what: 'start', id: 'c' });
  const without = await through();
  fs.writeFileSync(narratorPython(), python);
  assert.match(without.failed.says, /Paste the install line once more/);
  assert.equal(asked.length - before, 3);
});
