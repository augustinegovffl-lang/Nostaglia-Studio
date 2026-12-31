// The sound of a film in one take: real recordings, laid down where the picture needs them, and nothing of what the video model made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';

const dir = sandbox();
const { decode, RATE } = await import('../src/mix.js');
const { layRecordings } = await import('../src/recorded.js');
const { soundOf, stepsOf, takeSound, walkOf } = await import('../src/take-sound.js');
const { joinFilm, loudnessOf, probe } = await import('../src/film.js');

const ff = (...args) => { const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
const file = (name) => path.join(dir, name);
const level = (x) => 10 * Math.log10(x.reduce((sum, v) => sum + v * v, 0) / x.length + 1e-12);
const between = (x, from, to) => x.subarray(Math.round(from * RATE), Math.round(to * RATE));

test('somebody walks for as long as everything comes closer, and leaning in is not walking', () => {
  const curve = (seconds, zoom) => Array.from({ length: seconds * 6 + 1 }, (_, i) => zoom(i / 6));
  const walk = walkOf(curve(5, (t) => 1 / (1 - 0.55 * Math.min(1, Math.max(0, (t - 0.5) / 4)))));
  assert.ok(Math.abs(walk.from - 0.5) < 0.35 && Math.abs(walk.to - 4.5) < 0.35, JSON.stringify(walk));
  assert.ok(walk.every >= 0.6 && walk.every <= 0.76);
  const back = walkOf(curve(5, (t) => 2.2 - 1.2 * Math.min(1, t / 4.5)));
  assert.ok(back.from < 0.4 && back.to > 4, 'away from somebody as well');
  // As measured in a real clip, in which the camera hardly moved at first.
  const real = walkOf([1, 0.998, 0.998, 0.997, 0.996, 0.995, 0.994, 0.994, 1.011, 1.017, 1.026, 1.036, 1.047, 1.058, 1.07, 1.089, 1.115, 1.143, 1.165, 1.197, 1.244, 1.299, 1.363, 1.434, 1.513, 1.605, 1.706, 1.814, 1.935, 2.068]);
  assert.ok(real.from > 1.5 && real.to > 4.7, JSON.stringify(real));
  for (const still of [curve(5, (t) => 1 + 0.07 * (t / 5)), curve(5, () => 1), [1], [], null, undefined]) assert.equal(walkOf(still), null);
  const steps = stepsOf(walk);
  assert.ok(steps.length >= 5 && steps[0] > walk.from && steps.at(-2) < walk.to, JSON.stringify(steps));
  assert.ok(steps.slice(1).every((t, i) => t - steps[i] > 0.5 && t - steps[i] < 0.8));
});

test('steps are only heard while somebody walks, and the can only as long as it is carried', () => {
  const walk = { from: 0.4, to: 4.4, every: 0.66 };
  const names = (parts, from) => soundOf(parts, from).hits.map((h) => h.name.replace(/-\d$/, ''));
  const near = names([{ seconds: 5, walk, carries: true }]);
  assert.ok(near.filter((n) => n === 'step-dirt').length >= 6 && near.includes('slosh'));
  assert.deepEqual(names([{ seconds: 5, carries: true }]), []);
  assert.ok(names([{ seconds: 5, walk }]).every((n) => n === 'step-dirt'), 'empty hands');
  assert.deepEqual(names([{ seconds: 5, carries: true, gives: 2.5 }]), ['can-handle', 'slosh', 'slosh']);
  // On its own, a part sounds as it does in the whole film.
  const parts = [{ seconds: 5, walk, carries: true }, { seconds: 5, carries: true }, { seconds: 5, carries: true, gives: 2 }, { seconds: 5, walk }];
  const whole = soundOf(parts);
  assert.equal(whole.seconds, 20);
  const alone = parts.flatMap((p, i) => soundOf([p], i * 5).hits.map((h) => ({ ...h, at: h.at + i * 5 })));
  assert.deepEqual(whole.hits, alone);
  // Two of the same steps never follow each other.
  const steps = whole.hits.filter((h) => h.name.startsWith('step'));
  assert.ok(steps.slice(1).every((h, i) => h.name !== steps[i].name));
});

test('nothing in the sound of a walk crunches or clicks', async () => {
  const [walk, alone, sharp] = ['walk.wav', 'soft.wav', 'sharp.wav'].map(file);
  const above = (from) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-i', from, '-af', 'highpass=f=4000,highpass=f=4000,volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }); return ['mean', 'max'].map((v) => Number(new RegExp(`${v}_volume: (-?[\\d.]+)`).exec(r.stderr)[1])); };
  const parts = [{ seconds: 5, walk: { from: 0.4, to: 4.6, every: 0.66 }, carries: true }, { seconds: 5, carries: true, gives: 2 }];
  const { hits } = soundOf(parts);
  const steps = hits.filter((h) => h.name.startsWith('step'));
  // The steps as they are heard, against the recordings as they are: what crunches is gone, and the steps themselves are still there.
  await layRecordings({ seconds: 6, hits: steps, target: alone });
  await layRecordings({ seconds: 6, hits: steps.map(({ soft, ...h }) => h), target: sharp });
  assert.ok(above(alone)[0] < above(sharp)[0] - 15, `${above(alone)} against ${above(sharp)}`);
  const [low, was] = await Promise.all([alone, sharp].map(async (f) => level(await decode(f))));
  assert.ok(was - low < 8, `${low} against ${was}`);
  await takeSound(parts, walk);
  assert.ok(above(walk)[1] < -24, `the sharpest moment has ${above(walk)[1]} dB`);
});

test('recordings flow on without a seam or a click, and nothing is too loud', async () => {
  const [one, two, all] = ['one.wav', 'two.wav', 'all.wav'].map(file);
  const loop = { name: 'wind-soft', gain: -5 };
  await layRecordings({ seconds: 3, loops: [{ ...loop, from: 34 }], target: one });
  await layRecordings({ seconds: 3, loops: [{ ...loop, from: 37 }], target: two });
  await layRecordings({ seconds: 6, loops: [{ ...loop, from: 34 }], target: all }); // over the end of the recording
  const [a, b, c] = await Promise.all([one, two, all].map((f) => decode(f)));
  assert.deepEqual([a.length, b.length, c.length], [3 * RATE, 3 * RATE, 6 * RATE]);
  const most = (list) => list.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
  assert.ok(most(a.subarray(1000, -1000).map((v, i) => v - c[i + 1000])) < 0.001 && most(b.subarray(1000, -1000).map((v, i) => v - c[3 * RATE + i + 1000])) < 0.001, 'both halves are those of the whole');
  // A click is a jump that is much larger than those around it.
  const jumps = c.subarray(1, -1).map((v, i) => Math.abs(c[i + 2] - 2 * v + c[i]));
  const usual = jumps.slice().sort()[Math.floor(jumps.length * 0.99)];
  assert.ok(most(jumps.slice(1000, -1000)) < usual * 4, `${most(jumps.slice(1000, -1000))} against ${usual}`);

  // Very many loud ones at once.
  const peak = await layRecordings({ seconds: 2, hits: Array.from({ length: 12 }, () => ({ name: 'step-dirt-4', at: 1 })), target: one });
  assert.ok(peak <= -2.9 && peak > -4, `${peak} dB`);
  const x = await decode(one);
  const loudest = x.reduce((best, v, i) => (Math.abs(v) > Math.abs(x[best]) ? i : best), 0) / RATE;
  assert.ok(Math.abs(loudest - 1) < 0.06, `its loudest moment is at ${loudest}`);
  // A background for one scene only, and a long sound that is cut off.
  await layRecordings({ seconds: 4, loops: [{ name: 'wind', at: 1, to: 3 }], target: one });
  const w = await decode(one);
  assert.ok(level(between(w, 0, 0.95)) < -70 && level(between(w, 3.05, 4)) < -70 && level(between(w, 1.5, 2.5)) > -30);
  await layRecordings({ seconds: 4, hits: [{ name: 'splash-1', at: 0.5, lasts: 0.8 }], target: one });
  assert.ok(level(between(await decode(one), 1.3, 4)) < -70);
  await assert.rejects(layRecordings({ seconds: 1, hits: [{ name: 'dragon', at: 0 }], target: one }), /no recording called "dragon"/);
});

test('a film with its own sound has nothing of what is in the clips, and the video model is never made louder', async () => {
  const clip = (name, loud) => { ff('-f', 'lavfi', '-i', 'color=0x445566:s=108x192:r=24:d=2', '-f', 'lavfi', '-i', 'sine=frequency=3000:duration=2', '-af', `volume=${loud}dB`, '-c:a', 'aac', file(name)); return file(name); };
  const [quiet, loud] = [clip('quiet.mp4', -22), clip('loud.mp4', 16)];
  const sound = file('sound.wav');
  await takeSound([{ seconds: 2 }, { seconds: 2 - 1 / 24, skip: 1 / 24 }], sound);
  const shots = (one) => [{ clip: one, seconds: 2 }, { clip: one, after: one, seconds: 2 }];
  const film = file('film.mp4');
  const tone = async (from) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-i', from, '-vn', '-af', 'bandpass=f=3000:w=100,volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }); return Number(/mean_volume: (-?[\d.]+)/.exec(r.stderr)[1]); };
  await joinFilm({ shots: shots(loud), soundtrack: sound, fps: 48, captions: false, fades: false, quick: true, workDir: file('join'), target: film });
  assert.ok(await tone(film) < -50, 'the tone of the clips is gone');
  assert.ok(Math.abs(await loudnessOf(film) - await loudnessOf(sound)) < 1, 'as loud as it was made');
  const { fps, seconds } = await probe(film);
  assert.deepEqual([fps, Math.round(seconds * 10) / 10], [48, 4]);

  // Without one, the clips are heard, but a quiet clip stays quiet, and a loud one gets quieter.
  for (const [one, right] of [[quiet, (l) => l < -35], [loud, (l) => l > -22.5 && l < -18]]) {
    await joinFilm({ shots: shots(one), captions: false, fades: false, quick: true, workDir: file('join'), target: film });
    const now = await loudnessOf(film);
    assert.ok(right(now), `${now} LUFS`);
  }
});
