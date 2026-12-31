// Every sound that was laid under the scenes is looked for in the finished film, one by one. Here the film is only what is heard: once as planned, and then with
// one mistake in it after the other. Nothing is drawn, and what covers a word or a step is a recording of the app.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { sandbox } from './helpers.js';

const dir = sandbox();
const { cleanScene } = await import('../public/composite/plan.js');
const { around } = await import('../src/around.js');
const { heardInAll, layScenes, movingBy } = await import('../src/composite/sound.js');
const { comesLate, fft, richOf, soundsHeard, soundsIn, standsOut } = await import('../src/inspect/sounding.js');
const { speechKey } = await import('../src/media.js');
const { decode, RATE, SOUNDS, writeWav } = await import('../src/mix.js');
const { together } = await import('../src/recorded.js');
const { mediaDir } = await import('../src/shot-files.js');
const { sanitizeOptions, sanitizeScenes } = await import('../src/storyboard.js');

const flat = (id, name, type, more = {}) => ({ id, kind: 'picture', name, width: 1200, height: 800, alpha: type !== 'place', box: [0, 0, 1, 1], foot: { x: 0.5, y: 1, from: 0.2, to: 0.8 }, original: [{ file: `${id}.png`, name: `${id}.png`, bytes: 1 }], from: { id: `p-${id}`, name, type }, ...more });
// Somebody walks over a meadow, and does things with a car and a can. Then something drives away, and the wind is left.
const project = { id: '00000000-0000-4000-8000-000000000002', title: 'Sounds', options: sanitizeOptions({ kind: 'composite' }), media: {}, kit: { hill: flat('hill', 'Hill', 'place'), rover: flat('rover', 'Rover', 'vehicle', { tall: 1.9 }) } };
const own = (id, t, name, loud = 0.6) => ({ id, t, name, loud });
project.scenes = sanitizeScenes([
  cleanScene({ seconds: 6, background: { asset: 'hill' }, camera: { kind: 'walk', go: 4, to: 5 }, things: [], sound: { place: 'wind', hits: [own('a', 0.8, 'car-door-open'), own('b', 5.4, 'cap-off')] } }),
  cleanScene({ seconds: 9, background: { asset: 'hill' }, camera: { kind: 'still' }, things: [{ id: 't1', asset: 'rover', name: 'Rover', tall: 1.9, to: 5, keys: [{ t: 0, side: 1, far: 6 }, { t: 1.4, side: 1, far: 6 }, { t: 5, side: 9, far: 12 }] }], sound: { place: 'wind' } }),
].map((composite, i) => ({ title: `Scene ${i + 1}`, composite })));
const [one, two] = project.scenes;
const planned = { own: true, scenes: [{ id: one.id, n: 1, from: 0, to: 6 }, { id: two.id, n: 2, from: 6, to: 15 }] };

// What the finished film sounds like. change: makes a mistake in the list of its sounds. over: { name, at, gain } covers something, like a voice does.
// Everything is quieter than planned and comes 8 thousandths of a second later, as after the last mix of a real film.
async function filmOf(name, change = () => {}, over = null, said = []) {
  const list = structuredClone(heardInAll(project, project.scenes));
  change(list);
  const { moving, films, ...rest } = list;
  const ready = await Promise.all(moving.map(async (m) => ({ sides: await movingBy(project, m), at: m.from, gain: m.gain })));
  const sides = await together({ ...rest, ready });
  const loud = over && await together({ seconds: list.seconds, hits: [over] });
  // said: what the viewer says, [{ sides, at, gain }], and it is as loud as somebody made it.
  const words = said.length && await together({ seconds: list.seconds, ready: said });
  const later = Math.round(0.008 * RATE);
  const file = path.join(dir, `${name}.wav`);
  writeWav(file, sides.map((x, c) => Float32Array.from(x, (_, i) => 0.6 * (x[i - later] ?? 0) + (loud ? loud[c][i] : 0) + (words ? words[c][i] : 0))));
  return file;
}
const at = (t, text) => `${t === null ? '-' : Math.round(t * 10) / 10} ${text}`;
// The list that a finished film keeps of the sounds that were put into it.
const { laid } = await layScenes(project, project.scenes, path.join(dir, 'laid.wav'));
const heard = async (...how) => soundsIn(project, await filmOf(...how), planned, { laid });

test('the tones of a sound are the right ones, and it is found where it is, also under a louder one', () => {
  const [re, im] = [Float64Array.from({ length: 1024 }, (_, i) => Math.cos((2 * Math.PI * 37 * i) / 1024)), new Float64Array(1024)];
  fft(re, im);
  assert.ok(Math.abs(re[37] - 512) < 1e-6 && Math.abs(re[1024 - 37] - 512) < 1e-6 && Math.hypot(re[36], im[36]) < 1e-6);
  // A click with a few tones in it, 0.031 seconds too late, under a deep hum that is twenty times louder.
  const click = Float32Array.from({ length: 24000 }, (_, i) => Math.exp(-i / 900) * (Math.sin(i * 0.31) + Math.sin(i * 0.17) + Math.sin(i * 0.57)) * 0.05);
  const by = Math.round((0.2 + 0.031) * RATE);
  const film = Float32Array.from({ length: 24000 + 0.4 * RATE }, (_, i) => (click[i - by] ?? 0) + Math.sin(i * 0.035) + 0.3 * Math.sin(i * 0.0467));
  const { late, sure } = comesLate(film, click);
  assert.ok(Math.abs(late - 0.031) < 0.0001 && sure > 6, `${late} ${sure}`);
  const { there, off, rows } = standsOut(film.subarray(by, by + 24000), click, click);
  assert.ok(Math.abs(there - 1) < 1e-6 && off < 0.15 && rows[0].over > 10, JSON.stringify([there, off, rows[0]]));
});

test('in a film that sounds as planned every single sound is found, at its moment, and the wind is alone in the end', async () => {
  const r = await heard('right');
  assert.equal(r.late, 0.008);
  assert.ok(r.all.length >= 6 && r.all.some((x) => x.name === 'car-door-open' && x.n === 1 && x.at === 0.8) && r.all.filter((x) => x.name.startsWith('step-')).length >= 4, JSON.stringify(r.all));
  for (const x of r.all) assert.ok(Math.abs(x.there - 1) < 0.12 && Math.abs(x.late) <= 0.002 && x.over > 3, JSON.stringify(x));
  assert.deepEqual(r.moving.map((m) => [m.n, m.name]).sort(), [[2, 'engine'], [2, 'engine-start'], [2, 'starter']]);
  assert.deepEqual(r.place.map((p) => [p.n, p.name, Math.round(p.there * 10) / 10]), [[1, 'wind-soft', 1], [2, 'wind-soft', 1]]);
  const engine = r.moving.find((m) => m.name === 'engine');
  assert.ok(engine.to > 9.5 && engine.to <= 11.1, JSON.stringify(engine));
  assert.ok(r.rest.from >= engine.to && r.rest.to === 15 && r.rest.else > 10, JSON.stringify(r.rest));
  const { sounds, quiet } = soundsHeard(r, at);
  assert.equal(sounds.state, 'fine', JSON.stringify(sounds.items));
  assert.match(sounds.how, /your car door \(0\.8\), your steps \([\d.]+\), the metal at the tank \(5\.4\), the engine when it starts \([\d.]+\) and the engine when it drives/);
  assert.equal(quiet.state, 'fine', JSON.stringify(quiet));
  assert.match(quiet.how, /After that there is only the wind, until it gets dark at 15\.$/);
});

test('each mistake is found, and nothing else with it', async () => {
  const door = (l) => l.hits.find((h) => h.name === 'car-door-open');
  const cap = (l) => l.hits.find((h) => h.name === 'cap-off');
  const cases = [
    ['missing', [(l) => { l.hits = l.hits.filter((h) => h !== door(l)); }], /^0\.8 Your car door can't be heard at 0\.8 seconds, although the sound was planned there\.$/],
    ['late', [(l) => { cap(l).at += 0.15; }], /^5\.4 The metal at the tank is heard 0\.2 seconds too late, at 5\.4 seconds\.$/],
    ['soft', [(l) => { door(l).gain -= 20; }], /^0\.8 Your car door can't be heard at 0\.8 seconds, although/],
    ['covered', [undefined, { name: 'crowd-cheer', at: 5.2, gain: 14, lasts: 1 }], /^5\.4 The metal at the tank can't be heard at 5\.4 seconds, because everything else is louder\.$/],
    ['calm', [(l) => { l.loops[0].to = 6; }], /^- The wind can't be heard in scene 2\.$/],
    ['steps', [(l) => { let n = 0; l.hits = l.hits.filter((h) => !h.name.startsWith('step-') || (n += 1) < 2); }], /^[\d.]+ Your steps can't be heard at [\d.]+ seconds, although/],
    ['silent engine', [(l) => { l.moving = l.moving.filter((m) => m.name !== 'engine-start'); }], /^[\d.]+ The engine when it starts can't be heard at/],
  ];
  const found = await Promise.all(cases.map(([name, how]) => heard(name, ...how)));
  for (const [i, [name, , text]] of cases.entries()) {
    const { sounds } = soundsHeard(found[i], at);
    assert.equal(sounds.items.length, 1, `${name}: ${JSON.stringify(sounds)}`);
    assert.match(sounds.items[0], text);
  }
  // Without any sound at all, that is told once.
  assert.deepEqual(soundsHeard(await heard('silent', (l) => { l.hits = []; l.moving = []; l.loops = []; }), at).sounds.items, ['- None of the planned sounds can be heard in the finished film.']);
  // Something is heard where only the wind should be.
  const { quiet } = soundsHeard(await heard('end', (l) => { l.hits.push({ name: 'dog', at: 13.5, gain: 0 }); }), at);
  assert.match(quiet.items.join(), /Something else than the wind can be heard in the last seconds\.$/);
});

test('a film that was joined before the app had some of its sounds has no mistake because of that', async () => {
  const isNew = (name) => ['car-door-open', 'engine-start', 'starter'].includes(name);
  assert.deepEqual(laid.filter(([name]) => isNew(name) || name === 'engine').map(([name]) => name).sort(), ['car-door-open', 'engine', 'engine-start', 'starter'], 'the list has the single sounds, and what drives');
  assert.deepEqual(laid.find(([name]) => name === 'car-door-open'), ['car-door-open', 0.8]);
  const before = laid.filter(([name]) => !isNew(name));
  const older = await filmOf('older', (l) => { l.hits = l.hits.filter((h) => !isNew(h.name)); l.moving = l.moving.filter((m) => !isNew(m.name)); });
  // Its list says what was put into it. The rest is looked for as always, and what the app has learned since then is told.
  const r = await soundsIn(project, older, planned, { laid: before });
  assert.deepEqual([r.known, r.newer.map((x) => [x.n, x.name]).sort()], [true, [[1, 'car-door-open'], [2, 'engine-start'], [2, 'starter']]]);
  const { sounds } = soundsHeard(r, at);
  assert.equal(sounds.state, 'fine', JSON.stringify(sounds.items));
  assert.match(sounds.how, new RegExp(`^The app looked for all ${before.length} sounds .* The app has 3 more for these scenes by now: your car door and the engine when it starts\\. They come in when the film is joined anew\\.$`));
  // Without that list nobody knows it, and nothing is claimed.
  const open = soundsHeard(await soundsIn(project, older, planned), at).sounds;
  assert.equal(open.state, 'open', JSON.stringify(open));
  assert.match(open.how, /^The app didn't find your car door at 0\.8 seconds and the engine when it starts at [\d.]+ seconds\. An older version of the app has joined this film, so these sounds may be newer than it\./);
  // What is in it, but at the wrong moment, is a mistake all the same.
  const late = soundsHeard(await soundsIn(project, await filmOf('older and late', (l) => { l.hits = l.hits.filter((h) => !isNew(h.name)); l.hits.find((h) => h.name === 'cap-off').at += 0.15; }), planned), at).sounds;
  assert.deepEqual([late.state, late.items], ['found', ['5.4 The metal at the tank is heard 0.2 seconds too late, at 5.4 seconds.']]);
});

test('only for films out of own scenes, and it stops when somebody says so', async () => {
  const file = await filmOf('again');
  assert.equal(await soundsIn(project, file, { ...planned, own: false }), null);
  assert.equal(await soundsIn(project, file, { ...planned, hushed: true }), null);
  await assert.rejects(soundsIn(project, file, planned, { check: () => { throw new Error('Stopped.'); } }), /Stopped/);
});

test('every line of the viewer is looked for as well, and whether it can be understood', async () => {
  // Nobody speaks in the recordings of the app, so somebody who laughs stands in for the words. It has the tones of a voice, and a whistle hasn't.
  const [laugh, whistle] = [await decode(path.join(SOUNDS, 'laugh-man.ogg')), Float32Array.from({ length: RATE }, (_, i) => 0.2 * Math.sin(i * 0.04))];
  assert.ok(richOf(laugh) >= 9 && richOf(whistle) <= 3, `${richOf(laugh)} ${richOf(whistle)}`);
  fs.mkdirSync(mediaDir(project.id), { recursive: true });
  const speaks = structuredClone(project);
  speaks.scenes.forEach((s) => { s.narration = 'Hello there.'; });
  for (const [i, s] of speaks.scenes.entries()) {
    writeWav(path.join(mediaDir(project.id), `says-${i}.wav`), [laugh, laugh]);
    speaks.media[s.id] = { pictures: [], clips: [], picture: null, clip: null, speech: { file: `says-${i}.wav`, key: speechKey(speaks, s), seconds: laugh.length / RATE } };
  }
  const spoken = [[2, 2 + laugh.length / RATE], [11.5, 11.5 + laugh.length / RATE]];
  const voice = around(laugh, { me: true });
  const hear = async (name, said, over) => soundsHeard(await soundsIn(speaks, await filmOf(name, undefined, over, said), planned, { spoken }), at, (n) => speaks.scenes[n - 1].narration).lines;
  const both = [{ sides: voice, at: 2, gain: 3 }, { sides: voice, at: 11.5, gain: 3 }];
  const right = await hear('said', both);
  assert.match(`${right.state} ${right.how}`, /^fine All 2 lines are in the finished film at their moment, and can be understood over the wind and everything else\. The softest one reaches 0\.[6-9]\d? of 1 there, and 0\.45 is enough\.$/);
  const items = async (...how) => (await hear(...how)).items;
  assert.deepEqual(await items('one', both.slice(0, 1)), ['11.5 Your line "Hello there." can\'t be heard in the finished film.']);
  assert.deepEqual(await items('too late', [both[0], { ...both[1], at: 11.8 }]), ['11.5 Your line "Hello there." is heard 0.3 seconds too late.']);
  assert.deepEqual(await items('whispered', [both[0], { ...both[1], gain: -20 }]), ['11.5 Your line "Hello there." is hard to understand, because everything else is almost as loud.']);
  // Without knowing when they are said nothing is claimed.
  assert.equal(soundsHeard(await soundsIn(speaks, await filmOf('unknown', undefined, null, both), planned), at).lines, undefined);
});
