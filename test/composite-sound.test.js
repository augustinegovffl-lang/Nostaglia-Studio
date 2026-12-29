// What is heard in scenes of somebody's own files: the place, the viewer's own steps, and an engine that starts and drives off. No browser is
// needed for that. The clip itself is a stand-in, so that only the sound is looked at.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-heard-'));
process.env.NOSTALGIA_DATA_DIR = path.join(dir, 'data');
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const { blankScene, cleanScene } = await import('../public/composite/plan.js');
const { eyesAt } = await import('../public/composite/moves.js');
const { engineOf, GROUPS, placeFor, soundsOf, stepsOf } = await import('../public/composite/sound.js');
const { layScenes, listenTo, playable, putUnder, soundKey } = await import('../src/composite/sound.js');
const { compositeKey, drawnKey } = await import('../src/composite/film.js');
const { decode, library, RATE } = await import('../src/mix.js');
const { FFMPEG } = await import('../src/video.js');

const cart = { id: 'cart', name: 'Cart', kind: 'picture', original: [{ file: 'cart.png' }], box: [0, 0, 1, 1], width: 400, height: 200, foot: { x: 0.5, y: 1 }, wheels: [], from: { id: 'p1', name: 'Cart', type: 'vehicle' } };
const hill = { id: 'hill', name: 'Hill', kind: 'picture', original: [{ file: 'hill.png' }], box: [0, 0, 1, 1], width: 1080, height: 1920, from: { id: 'p2', name: 'A hill', type: 'place' } };
const project = { id: 'heard-test', options: { kind: 'composite' }, kit: { cart, hill }, scenes: [], media: {} };
const sceneOf = (more = {}) => ({ id: `s${Math.random().toString(36).slice(2, 8)}`, composite: cleanScene({ ...blankScene(), seconds: 6, background: { asset: 'hill' }, camera: { kind: 'still' }, ...more }) });
const drivesOff = { id: 't1', asset: 'cart', name: 'Cart', tall: 1, keys: [{ t: 0, side: -2, far: 4 }, { t: 3, side: -2, far: 4 }, { t: 6, side: 9, far: 9 }] };
const plan = (scene) => ({ ...scene.composite, assets: project.kit, background: { kind: 'picture' } });
// How loud a part of a sound is, for one ear, in dB.
const loud = (x, from, to, ear) => { let sum = 0; const [a, b] = [Math.round(from * RATE), Math.round(to * RATE)]; for (let i = a; i < b; i += 1) sum += x[i * 2 + ear] ** 2; return 10 * Math.log10(sum / (b - a) + 1e-12); };
const at = (name) => path.join(dir, name);

test('the viewer is heard walking: one step each time the head is lowest, and none while they stand', () => {
  const camera = { kind: 'walk', much: 1, go: 3, from: 0.5, to: 4 };
  const steps = stepsOf(camera, 6);
  assert.equal(steps.length, 5, 'four on the way, and the other foot that comes beside the last one');
  for (const { t, last } of steps) if (!last) {
    const high = (d) => eyesAt(camera, t + d, 6).y;
    assert.ok(high(0) < high(-0.12) && high(0) < high(0.12), `lowest at ${t}`);
  }
  assert.deepEqual(steps.map((s) => s.right), [true, false, true, false, true]);
  assert.ok(steps[0].t > 0.5 && steps.at(-1).t <= 4.4);
  assert.deepEqual(stepsOf({ kind: 'breath' }, 6), []);
});

test('an engine is turned on before the wheels turn, and only what drives has one', () => {
  const scene = sceneOf({ things: [drivesOff] });
  const engine = engineOf(scene.composite.things[0], cart, 6);
  assert.ok(engine.starts > 2 && engine.starts < 2.3 && engine.from > engine.starts);
  assert.equal(engineOf({ ...drivesOff, sound: false }, cart, 6), null, 'somebody has switched it off');
  assert.equal(engineOf({ ...drivesOff, keys: [drivesOff.keys[0]] }, cart, 6), null, 'it only stands there');
  assert.ok(engineOf({ ...drivesOff, keys: [drivesOff.keys[0]], sound: true }, cart, 6), 'it stands there with its engine on');
  assert.equal(engineOf(drivesOff, { ...cart, from: { type: 'prop' } }, 6), null, 'a crate that is pushed has none');
  const { moving } = soundsOf(plan(scene));
  const { way } = moving.find((m) => m.name === 'engine');
  const [begin, fast] = [way[0], way.reduce((a, b) => (b.rate > a.rate ? b : a))];
  assert.ok(fast.rate > begin.rate * 1.2, 'it turns faster under way');
  assert.ok(way.at(-1).metres > way[0].metres + 5 && way.at(-1).angle > 30 && way[0].angle < -20, 'from the left far away to the right');
});

test('the sound of the place comes from what the place is called, and somebody can choose another one', () => {
  assert.deepEqual(['A hill', 'Beach at noon', 'My old bedroom', 'The street at night', 'Pine forest', 'Something'].map(placeFor), ['wind', 'sea', 'none', 'night', 'leaves', 'wind']);
  assert.equal(soundsOf(plan(sceneOf()), { words: 'A hill' }).loops[0].name, 'wind-soft');
  assert.equal(soundsOf(plan(sceneOf({ sound: { place: 'rain' } })), { words: 'A hill' }).loops[0].name, 'rain-soft');
  assert.equal(soundKey(project, sceneOf({ sound: { place: 'none' } })), null, 'then nothing is heard at all');
  assert.equal(cleanScene({ ...blankScene(), sound: { place: 'a palace', loud: 'x', hits: [{ id: 'h1', t: 1, name: '../secret' }] } }).sound, undefined, 'nothing that doesn\'t exist gets into a scene');
  const all = library();
  for (const [group, names] of GROUPS) for (const name of names) assert.ok(all[name], `${group}: ${name}`);
});

test('the wind goes on over a cut without a gap, and everything is heard at its moment and on its side', async () => {
  const [one, two] = [sceneOf({ seconds: 3 }), sceneOf({ things: [drivesOff], sound: { hits: [{ id: 'h1', t: 1, name: 'door-slam' }] } })];
  const made = await layScenes(project, [one, two], at('both.wav'));
  assert.equal(made.seconds, 9);
  const x = await decode(made.file, { channels: 2 });
  assert.ok(Math.abs(x.length / 2 / RATE - 9) < 0.001);
  const wind = loud(x, 0.5, 2.5, 0);
  assert.ok(wind > -36 && wind < -20, `the wind is there, ${wind.toFixed(1)} dB`);
  for (let t = 2.7; t < 3.3; t += 0.05) assert.ok(loud(x, t, t + 0.05, 0) > wind - 9, `no gap at ${t.toFixed(2)}`);
  assert.ok(loud(x, 3.95, 4.1, 0) > loud(x, 3.6, 3.8, 0) + 5, `the door slams one second into the second scene, ${loud(x, 3.95, 4.1, 0).toFixed(1)} dB`);
  // The engine starts on the left at second 3 + 2.1, and is on the right when it drives off.
  const side = (from, to) => loud(x, from, to, 0) - loud(x, from, to, 1);
  assert.ok(side(5.6, 6.2) > 2, `on the left, ${side(5.6, 6.2).toFixed(1)}`);
  assert.ok(side(7.6, 8.4) < -1.5, `on the right, ${side(7.6, 8.4).toFixed(1)}`);
});

test('when only the sound changes, the pictures of the clip stay exactly the same', async () => {
  const scene = sceneOf({ things: [drivesOff] });
  const other = { ...scene, composite: cleanScene({ ...scene.composite, sound: { place: 'night' }, things: [{ ...drivesOff, sound: false }] }) };
  assert.equal(drawnKey(project, scene), drawnKey(project, other));
  assert.notEqual(compositeKey(project, scene), compositeKey(project, other));
  assert.notEqual(drawnKey(project, scene), drawnKey(project, { ...scene, composite: { ...scene.composite, seconds: 5 } }));
  execFileSync(FFMPEG(), ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=90x160:r=24:d=6', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', at('clip.mp4')]);
  const pictures = (file) => execFileSync(FFMPEG(), ['-v', 'error', '-i', file, '-map', '0:v', '-c', 'copy', '-f', 'md5', '-']).toString();
  await layScenes(project, [other], at('night.wav'));
  await putUnder(at('clip.mp4'), at('night.wav'), at('with.mp4'));
  await putUnder(at('with.mp4'), null, at('without.mp4'));
  assert.equal(pictures(at('with.mp4')), pictures(at('clip.mp4')));
  assert.equal(pictures(at('without.mp4')), pictures(at('clip.mp4')));
  assert.ok((await decode(at('with.mp4'), { channels: 2 })).length / 2 / RATE > 5.8);
  await assert.rejects(decode(at('without.mp4')), 'no sound is left in it');
});

test('the page gets the sound of a scene, once for every state of it, and single recordings to listen to', async () => {
  const scene = sceneOf();
  const a = await listenTo(project, scene);
  assert.match(a.url, /^\/files\/heard-test\/media\/sound-[a-f0-9]+\.wav$/);
  assert.equal(a.place, 'wind');
  const file = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', 'heard-test', 'media', path.basename(a.url));
  const { mtimeMs } = fs.statSync(file);
  assert.deepEqual(await listenTo(project, scene), a);
  assert.equal(fs.statSync(file).mtimeMs, mtimeMs, 'not made a second time');
  assert.equal((await listenTo(project, sceneOf({ sound: { place: 'none' } }))).url, null);
  assert.equal(fs.readFileSync(await playable('birds')).subarray(0, 4).toString(), 'RIFF');
  await assert.rejects(playable('../../package'), { status: 404 });
});
