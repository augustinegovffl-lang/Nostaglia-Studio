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
const { around } = await import('../src/around.js');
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

test('what drives away over the top of a hill gets duller at once, and quieter and quieter until only the wind is left', async () => {
  const away = { ...drivesOff, keys: [{ t: 0, side: -1, far: 5 }, { t: 1, side: -1, far: 5 }, { t: 5, side: 14, far: 15 }], to: 5 };
  const long = { seconds: 12, camera: { kind: 'still' } };
  const [seen, over] = [sceneOf({ ...long, things: [away] }), sceneOf({ ...long, things: [{ ...away, gone: 5 }] })];
  const drives = (scene) => { const p = plan(scene); if (scene === over) p.things = p.things.map((x) => ({ ...x, gone: 5 })); return soundsOf(p).moving.find((m) => m.name === 'engine'); };
  assert.equal(drives(seen).to, 5, 'as before, it ends where it is out of sight');
  assert.ok(drives(seen).way.every((x) => x.behind === undefined));
  const engine = drives(over);
  assert.equal(engine.to, 8.4, 'the empty place is seen for longer than that');
  const near = (t) => engine.way.reduce((a, b) => (Math.abs(b.at + engine.from - t) < Math.abs(a.at + engine.from - t) ? b : a));
  assert.ok(!near(4.4).behind && near(6).behind === 1, 'the hill comes in between within a second');
  assert.ok(near(5).much > near(6).much && near(6).much > near(7).much && near(7).much > near(8).much && near(8.4).much < 0.01);
  assert.ok(near(8).metres > near(5).metres + 6, 'it drives on behind the hill');
  const steps = engine.way.slice(1).map((x, i) => (x.at + engine.from < 4 ? 0 : Math.abs(x.much - engine.way[i].much)));
  assert.ok(Math.max(...steps) < 0.06, 'nothing in it jumps');
});

test('on a dirt road the tyres are heard: nothing while it stands, more and faster the faster it goes', () => {
  const road = { line: [[-3, 5], [6, 11]], wide: 3 };
  const heard = (background) => { const p = plan(sceneOf({ things: [drivesOff] })); Object.assign(p.background, background); return soundsOf(p).moving; };
  assert.ok(!heard({}).some((m) => m.name === 'tyres-dirt'), 'a street sounds different');
  const [engine, tyres] = ['engine', 'tyres-dirt'].map((name) => heard({ road }).find((m) => m.name === name));
  assert.equal(tyres.way[0].much, 0);
  const fast = tyres.way.reduce((a, b) => (b.much > a.much ? b : a));
  assert.ok(fast.much > 0.3 && fast.rate > tyres.way[0].rate, `${fast.much}`);
  assert.deepEqual(tyres.way.map((w) => [w.at, w.metres, w.angle]), engine.way.map((w) => [w.at, w.metres, w.angle]), 'they are where the engine is');
  assert.ok(tyres.gain < engine.gain);
  assert.equal(library()['tyres-dirt'].kind, 'loop');
});

test('a hill in the way keeps what is bright in a sound', () => {
  const noise = Float32Array.from({ length: RATE }, (_, i) => Math.sin(i * i * 0.013) * 0.2);
  const bright = (x) => { let [all, high] = [0, 0]; for (let i = 2; i < x.length; i += 2) { all += x[i] ** 2; high += (x[i] - x[i - 2]) ** 2; } return high / all; };
  const [free, hidden] = [0, 1].map((behind) => { const [l, r] = around(noise, { path: [{ at: 0, metres: 15, behind }] }); return bright(Float32Array.from({ length: l.length * 2 }, (_, i) => (i % 2 ? r : l)[i >> 1])); });
  assert.ok(hidden < free / 3, `${hidden} against ${free}`);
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

test('what was worked out once is kept, and everything that it comes from still counts', () => {
  const scene = sceneOf({ things: [drivesOff] });
  const key = soundKey(project, scene);
  assert.equal(soundKey(project, structuredClone(scene)), key);
  assert.equal(soundKey(structuredClone(project), scene), key);
  const others = {
    'the place is another one': [{ ...project, kit: { cart, hill: { ...hill, name: 'Forest', from: { ...hill.from, name: 'A forest' } } } }, scene],
    'its file is no vehicle any more': [{ ...project, kit: { hill, cart: { ...cart, from: { ...cart.from, type: 'prop' } } } }, scene],
    'it lasts longer': [project, { ...scene, composite: { ...scene.composite, seconds: 7 } }],
    'it drives off later': [project, { ...scene, composite: { ...scene.composite, things: [{ ...drivesOff, keys: drivesOff.keys.map((k) => ({ ...k, t: k.t === 3 ? 3.5 : k.t })) }] } }],
  };
  for (const [what, [one, other]] of Object.entries(others)) assert.notEqual(soundKey(one, other), key, what);
  assert.equal(soundKey(project, scene), key);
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

test('an engine that still runs in the next scene is one sound, without a gap where the two meet', async () => {
  const stands = { id: 't1', asset: 'cart', name: 'Cart', tall: 1, sound: true, keys: [{ t: 0, side: 0, far: 3 }] };
  const [one, two] = [sceneOf({ things: [stands], sound: { place: 'none' }, seconds: 3 }), sceneOf({ things: [stands], sound: { place: 'none' }, seconds: 3 })];
  const x = await decode((await layScenes(project, [one, two], at('runs.wav'))).file, { channels: 2 });
  const usual = loud(x, 1, 2.5, 0);
  assert.ok(usual > -60, 'it is heard');
  for (let t = 2.8; t < 3.2; t += 0.05) assert.ok(loud(x, t, t + 0.05, 0) > usual - 6, `at ${t.toFixed(2)} s it is ${(usual - loud(x, t, t + 0.05, 0)).toFixed(1)} dB quieter`);
  // Exactly as if it were one scene.
  const whole = await decode((await layScenes(project, [sceneOf({ things: [stands], sound: { place: 'none' }, seconds: 6 })], at('whole.wav'))).file, { channels: 2 });
  let most = 0;
  for (let i = 0; i < Math.min(x.length, whole.length); i += 1) most = Math.max(most, Math.abs(x[i] - whole[i]));
  assert.ok(most < 0.02, `${most} apart`);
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
