// A sound is put to where it comes from: to one side, further away, behind, or into the mouth of the viewer. Measured, because nobody can
// listen to a test.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { sandbox } from './helpers.js';

const dir = sandbox();
const { around, soundAround } = await import('../src/around.js');
const { decode, RATE, writeWav } = await import('../src/mix.js');

const level = (x, from = 0, to = x.length / RATE) => 10 * Math.log10(x.subarray(from * RATE, to * RATE).reduce((sum, v) => sum + v * v, 1e-12) / ((to - from) * RATE));
const tone = (hz, seconds = 1) => Float32Array.from({ length: seconds * RATE }, (_, i) => 0.3 * Math.sin((2 * Math.PI * hz * i) / RATE));
const heard = (hz, how, seconds) => around(tone(hz, seconds), { tail: 0.5, ...how }).map((side) => level(side, 0.4, 0.9));
const one = (metres, angle = 0) => ({ path: [{ metres, angle }] });
const near = (value, wanted, off, what) => assert.ok(Math.abs(value - wanted) <= off, `${what}: ${value.toFixed(1)}, not ${wanted}`);

test('what is on the right is heard on the right, and nothing is lost on a phone with one speaker', () => {
  const [left, right] = heard(500, one(2, 60));
  assert.ok(right - left > 3 && right - left < 9, `${right - left}`);
  const high = heard(5000, one(2, 60));
  assert.ok(high[1] - high[0] > right - left + 3, 'the head keeps more of what is high from the other ear');
  const other = heard(500, one(2, -60));
  near(other[0], right, 0.3, 'the left is the same the other way round');
  for (const hz of [150, 500, 1500, 4000]) {
    const ahead = heard(hz, one(2, 0));
    near(ahead[0], ahead[1], 0.6, `${hz} Hz straight ahead`);
    for (const angle of [-90, -40, 30, 90, 150]) {
      const [l, r] = around(tone(hz), one(2, angle));
      near(level(l.map((v, i) => (v + r[i]) / 2), 0.4, 0.9), (ahead[0] + ahead[1]) / 2, 3.2, `${hz} Hz at ${angle} degrees, from one speaker`);
    }
  }
});

test('farther away is quieter, duller, and has more of the world around it', () => {
  // Many tones, because the ground swallows single ones: what comes back from it is a little later.
  const many = (from, to) => { const all = Array.from({ length: 40 }, (_, k) => tone(from * (to / from) ** ((k + 0.37) / 40))); return all[0].map((_, i) => all.reduce((sum, x) => sum + x[i], 0) / 12); };
  const [bass, hiss] = [many(200, 700), many(5000, 8000)];
  const [close, far] = [1, 12].map((m) => ({ low: level(around(bass, one(m))[0], 0.4, 0.9), high: level(around(hiss, one(m))[0], 0.4, 0.9) }));
  assert.ok(close.low - far.low > 8 && close.low - far.low < 18, `${close.low - far.low}`);
  assert.ok(close.high - far.high > close.low - far.low + 2, 'what is high gets lost on the way');
  // A word of 0.2 seconds, and what comes after it.
  const word = tone(400, 0.2);
  const after = (m, how) => { const [l] = around(word, { ...one(m), ...how }); return level(l, 0.24, 0.4) - level(l, 0, 0.2); };
  assert.ok(after(12) > after(1) + 5, `${after(12)} ${after(1)}`);
  assert.ok(after(1) < -25, 'outdoors nothing rings');
  assert.ok(after(2, { inside: true }) > after(2) + 6, 'a room rings longer');
  assert.ok(heard(5000, one(3, 180))[0] < heard(5000, one(3, 0))[0] - 3, 'what is behind is duller');
});

test('the voice of the viewer is in the middle, as loud as before, and not as sharp as into a microphone', () => {
  const [low, high] = [heard(300, { me: true }), heard(9000, { me: true })];
  near(low[0], low[1], 0.4, 'both sides');
  near(low[0], level(tone(300)), 2, 'as loud');
  assert.ok(high[0] < low[0] - 3 && high[0] > low[0] - 8, `${high[0] - low[0]}`);
});

test('when the viewer turns the head, the sound moves over without a click', () => {
  const [l, r] = around(tone(300, 3), { path: [{ at: 0.5, metres: 4, angle: 70 }, { at: 1.2, metres: 3, angle: -50 }, { at: 2, metres: 1, angle: 0 }] });
  assert.ok(level(r, 0.1, 0.5) > level(l, 0.1, 0.5) + 3 && level(l, 1.15, 1.25) > level(r, 1.15, 1.25) + 2);
  // A click is where the wave suddenly bends. This tone bends by at most 0.0005 from one sample to the next.
  for (const x of [l, r]) { let most = 0; for (let i = 2000; i < 3 * RATE - 100; i += 1) most = Math.max(most, Math.abs(x[i + 1] - 2 * x[i] + x[i - 1])); assert.ok(most < 0.0011, `${most}`); }
  // From 170 on the right to 170 on the left it goes behind the head, and not through the middle of the face.
  const behind = around(tone(5000, 2), { path: [{ at: 0.5, metres: 2, angle: 170 }, { at: 1.5, metres: 2, angle: -170 }] });
  assert.ok(level(behind[0], 0.95, 1.05) < level(around(tone(5000, 2), one(2, 0))[0], 0.95, 1.05) - 3);
});

test('a file becomes a file with both sides, a little longer, and never too loud', async () => {
  const [file, target] = ['said.wav', 'there.wav'].map((name) => path.join(dir, name));
  writeWav(file, [tone(440).map((v) => v * 3.2), tone(440).map((v) => v * 3.2)]);
  const made = await soundAround({ file, target, me: true });
  assert.equal(made.seconds, 1.5);
  assert.ok(made.peak <= -0.9, `${made.peak}`);
  const x = await decode(target, { channels: 2 });
  assert.equal(x.length, 2 * 1.5 * RATE);
});
