// What matters in a moment is heard. What runs on in the hand of the viewer steps back while they say something, and comes again after it, no line of a story that is
// told calmly is much softer than the others, and an engine that starts beside them is louder than the wind, until it has driven away.
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { sandbox } from './helpers.js';

const dir = sandbox();
const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
const { heardIn, layScenes } = await import('../src/composite/sound.js');
const { decode, library, loudness, RATE } = await import('../src/mix.js');
const { layRecordings } = await import('../src/recorded.js');
const { heardWell } = await import('../src/takes.js');

const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
// How loud a file is from one second to another, in dB.
const loudIn = (x, from, to) => { const part = x.slice(Math.round(from * RATE), Math.round(to * RATE)); return 10 * Math.log10(part.reduce((sum, v) => sum + v * v, 0) / part.length + 1e-12); };

const picture = (id, name, type, w, h, more = {}) => ({ id, name, kind: 'picture', original: [{ file: `${id}.png` }], width: w, height: h, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, from: { id: `p-${id}`, name, type }, ...more });
const video = { id: 'heard-well', kit: {
  can: picture('can', 'Plain canister', 'prop', 400, 520, { spouts: { left: { x: 0.02, y: 0.2 }, right: { x: 0.95, y: 0.08 } } }),
  cart: picture('cart', 'Cart', 'vehicle', 900, 560, { wheels: [{ x: 0.22, y: 0.8, r: 0.19 }, { x: 0.8, y: 0.8, r: 0.19 }] }), hill: picture('hill', 'A hill', 'place', 1080, 1920),
} };
const THINGS = [{ id: 't1', asset: 'can', name: 'Canister', tall: 0.42, keys: [{ t: 0, side: 1.4, far: 2.6 }] }, { id: 't2', asset: 'cart', name: 'Cart', tall: 1.9, keys: [{ t: 0, side: 0.2, far: 5.4 }], cap: { x: 0.13, y: 0.45 } }];
const sceneOf = (does, seconds = 40) => cleanScene({ ...blankScene(), background: { asset: 'hill' }, view: { horizon: 0.44, eye: 1.62, fov: 70 }, seconds, camera: { kind: 'you' }, things: THINGS, sound: { place: 'none', steps: 'none' }, you: { does: does.map((a, i) => ({ id: `a${i + 1}`, ...a })) } });
const fill = (says) => sceneOf([{ what: 'take', thing: 't1' }, ...(says ? [{ what: 'say', runs: true, ...says }] : []), { what: 'pour', thing: 't1', to: 't2', seconds: 4 }]);

test('What runs on in the hand steps back while words are said', () => {
  const scene = fill({ seconds: 3 });
  const words = planOf(video, scene).you.does.find((d) => d.what === 'say');
  const { hits } = heardIn(video, { composite: scene });
  const [pour] = hits.filter((h) => h.name === 'pour');
  near(pour.back.from, words.from, 0.001); near(pour.back.to, words.to, 0.001);
  assert.ok(pour.at < pour.back.from - 0.3 && pour.at + pour.lasts > pour.back.to, `it runs from ${pour.at} for ${pour.lasts} s, and they talk from ${pour.back.from} to ${pour.back.to}`);
  assert.deepEqual(hits.filter((h) => h.back).map((h) => h.name), ['pour'], 'the cap, the spout and the clothes are over by then');
  // Without any words everything is as it was.
  for (const says of [null, {}]) assert.equal(heardIn(video, { composite: fill(says) }).hits.some((h) => h.back), false);
});

test('It is heard at first, then the words, then it again', async () => {
  const lay = async (name, back) => decode((await layRecordings({ seconds: 7, hits: [{ name: 'pour', at: 0.5, lasts: 6, ...(back && { back }) }], target: path.join(dir, name) }), path.join(dir, name)));
  const [plain, steps] = [await lay('plain.wav'), await lay('steps.wav', { from: 2, to: 4, by: 9 })];
  const less = (from, to) => loudIn(steps, from, to) - loudIn(plain, from, to);
  for (const [from, to, by] of [[0.5, 1.7, 0], [2, 4, -9], [4.3, 6, 0]]) near(less(from, to), by, 0.2, `from ${from} to ${to}`);
  // It goes there without a jump.
  for (let t = 1.7; t < 4.3; t += 0.05) assert.ok(Math.abs(less(t, t + 0.05) - less(t + 0.05, t + 0.1)) < 3.5, `at ${t.toFixed(2)}`);
});

test('In a film of several scenes it steps back at the right moment', async () => {
  const wait = sceneOf([{ what: 'wait', seconds: 1.5 }], 2);
  const [quiet, loud] = [fill({ seconds: 3 }), fill()].map((s) => ({ composite: { ...s, seconds: 25 } }));
  const heard = async (name, scene) => decode((await layScenes(video, [{ composite: wait }, scene], path.join(dir, name))).file);
  const [a, b] = [await heard('words.wav', quiet), await heard('none.wav', loud)];
  const [pour] = heardIn(video, quiet).hits.filter((h) => h.name === 'pour');
  const less = (from, to) => loudIn(a, 2 + from, 2 + to) - loudIn(b, 2 + from, 2 + to);
  near(less(pour.at + 0.02, pour.at + 0.2), 0, 0.3, 'before the first word');
  near(less(pour.back.from + 0.05, pour.back.from + 1), -9, 0.5, 'while they talk');
});

test('A line that is said almost without a voice stays quiet, but not too quiet to be heard', () => {
  const tone = (much, seconds = 1) => Float32Array.from({ length: RATE * seconds }, (_, i) => much * Math.sin((2 * Math.PI * 220 * i) / RATE));
  const lines = [tone(0.2), tone(0.16), tone(0.18), tone(0.04)];
  const made = heardWell(lines);
  assert.deepEqual(made.slice(0, 3), lines.slice(0, 3), 'the others stay as they were said');
  near(loudIn(made[3], 0, 1) - loudIn(lines[2], 0, 1), -5, 0.8);
  assert.ok(loudIn(made[3], 0, 1) > loudIn(lines[3], 0, 1) + 6);
  // One that only is a little softer stays so, and so does the only line of a take.
  for (const few of [[tone(0.2), tone(0.13), tone(0.2)], [tone(0.03)]]) assert.deepEqual(heardWell(few), few);
  assert.deepEqual(heardWell([]), []);
  // Nothing gets too loud: a sharp sound in a quiet line sets the limit.
  const sharp = tone(0.02); sharp[RATE / 2] = 0.8;
  assert.ok(Math.max(...heardWell([tone(0.2), tone(0.2), sharp])[2]) <= 0.851);
});

test('An engine that starts beside them is clearly louder than the wind, and once it has driven away the wind is left', async () => {
  const drives = { id: 't2', asset: 'cart', name: 'Cart', tall: 1.9, keys: [{ t: 0, side: 0.2, far: 3 }, { t: 4, side: 0.2, far: 3 }, { t: 16, side: 50, far: 60 }] };
  const seen = (things, place) => ({ composite: cleanScene({ ...blankScene(), background: { asset: 'hill' }, seconds: 16, camera: { kind: 'still' }, things, sound: { place } }) });
  const alone = async (name, scene) => {
    const x = await decode((await layScenes(video, [scene], path.join(dir, name))).file, { channels: 2 });
    return { x, from: (a, b) => loudness([0, 1].map((c) => Float32Array.from({ length: Math.round((b - a) * RATE) }, (_, i) => x[(Math.round(a * RATE) + i) * 2 + c]))) };
  };
  const [engine, wind] = [await alone('engine.wav', seen([drives], 'none')), await alone('wind.wav', seen([], 'wind'))];
  const over = (a, b) => engine.from(a, b) - wind.from(0, 16);
  assert.ok(over(3.2, 5) > 7, `it starts ${over(3.2, 5).toFixed(1)} dB above the wind`);
  assert.ok(over(5, 6) > 4, `and drives off ${over(5, 6).toFixed(1)} dB above it`);
  for (let t = 5; t < 15; t += 1) assert.ok(engine.from(t + 1, t + 2) < engine.from(t, t + 1) + 0.5, `after second ${t + 1} it isn't louder than before`);
  assert.ok(over(14, 16) < -2, `far away it is ${over(14, 16).toFixed(1)} dB`);
  // Its recording is only two seconds long, but nobody hears the same two seconds again and again: an old engine never runs quite evenly.
  const idles = seen([{ ...drives, keys: [drives.keys[0]], sound: true }], 'none');
  const [{ way: [{ rate }] }] = heardIn(video, idles).moving;
  const { x } = await alone('idles.wav', idles);
  const round = library().engine.seconds / rate;
  const [first, again] = [4, 4 + round].map((t) => x.slice(Math.round(t * RATE) * 2, Math.round((t + 1) * RATE) * 2));
  let [most, apart] = [0, 0];
  for (let i = 0; i < first.length; i += 1) { most += first[i] ** 2; apart += (first[i] - again[i]) ** 2; }
  assert.ok(apart > most * 0.5, `${(apart / most).toFixed(2)}`);
});
