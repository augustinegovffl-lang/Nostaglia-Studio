import test from 'node:test';
import assert from 'node:assert/strict';
import { burstsIn, tooMuch, without } from '../src/said.js';

const RATE = 48000;
// A take in which somebody speaks up at these moments, over the soft hiss of a room.
function take(seconds, moments, { loud = 0.3 } = {}) {
  const s = new Float32Array(Math.round(seconds * RATE));
  let seed = 7;
  for (let i = 0; i < s.length; i += 1) { seed = (seed * 16807) % 2147483647; s[i] = ((seed / 2147483647) - 0.5) * 0.002; }
  for (const [from, to] of moments) for (let i = Math.round(from * RATE); i < Math.round(to * RATE); i += 1) {
    const t = (i / RATE) - from;
    s[i] += loud * Math.sin(2 * Math.PI * 130 * t) * Math.min(1, t / 0.03, (to - from - t) / 0.05) * (0.8 + 0.2 * Math.sin(2 * Math.PI * 5 * t));
  }
  return s;
}
const LINE = '[quietly, unsure] Wait... [softly, hopeful] Otto?';
const near = (a, b, by = 0.06) => assert.ok(Math.abs(a - b) <= by, `${a} is not near ${b}`);

test('every moment at which somebody speaks is found, and a short hole in a word is no pause', () => {
  const found = burstsIn(take(3.2, [[0.3, 0.6], [1.25, 1.6], [2.3, 2.45], [2.55, 2.8]]));
  assert.equal(found.length, 3);
  near(found[0].from, 0.3);
  near(found[1].to, 1.6);
  near(found[2].from, 2.3);
  near(found[2].to, 2.8);
  assert.deepEqual(burstsIn(take(2, [])), []);
});

test('a name that the voice says twice is heard once', () => {
  const sound = take(3.2, [[0.3, 0.6], [1.25, 1.6], [2.3, 2.7]]); // as in the film of 29 December 2026
  const extra = tooMuch(sound, { text: LINE });
  assert.equal(extra.length, 1);
  near(extra[0].from, 2.3);
  const once = without(sound, extra);
  assert.equal(burstsIn(once).length, 2);
  assert.ok(once.length / RATE < 2, 'the empty end is gone too');
  assert.deepEqual([...once.slice(0, 48000)], [...sound.slice(0, 48000)], 'what was said before is untouched');
});

test('the times of the letters say which one of the two was written', () => {
  const sound = take(3.2, [[0.3, 0.6], [1.25, 1.6], [2.3, 2.7]]);
  const wait = { text: 'Wait...', start: 0.3, end: 0.7 };
  // both in one word
  near(tooMuch(sound, { text: LINE, letters: [wait, { text: 'Otto?', start: 1.2, end: 2.7 }] })[0].from, 2.3);
  // only the second one has the word: the first goes, and the pause before the word stays
  const extra = tooMuch(sound, { text: LINE, letters: [wait, { text: 'Otto?', start: 2.3, end: 2.7 }] });
  near(extra[0].from, 1.25);
  const once = burstsIn(without(sound, extra));
  assert.equal(once.length, 2);
  near(once[1].from - once[0].to, 0.65, 0.12);
});

test('what is right stays as it is', () => {
  const right = take(2.2, [[0.3, 0.6], [1.25, 1.6]]);
  assert.deepEqual(tooMuch(right, { text: LINE }), []);
  assert.equal(without(right, []), right);
  const long = take(4, [[0.2, 1.1], [1.5, 2.4], [2.9, 3.6]]);
  assert.deepEqual(tooMuch(long, { text: "Hey. I haven't seen you in years." }), []);
  assert.deepEqual(tooMuch(take(3, [[0.3, 0.6], [1.2, 1.5], [2.2, 2.6]]), { text: '[sighs] Oh, Otto.' }), [], 'a sigh was asked for');
});

test('somebody who listens hears a repeated end in a longer line as well', () => {
  const sound = take(4, [[0.2, 1.6], [2.6, 3]]);
  const words = ['Is', 'that', 'you,', 'Otto?'].map((text, i) => ({ text, start: 0.2 + i * 0.35, end: 0.5 + i * 0.35 }));
  const twice = [...words, { text: 'Otto', start: 2.6, end: 3 }];
  near(tooMuch(sound, { text: 'Is that you, Otto?', listened: twice })[0].from, 2.6);
  assert.deepEqual(tooMuch(sound, { text: 'Is that you, Otto?', listened: words }), []);
  assert.deepEqual(tooMuch(sound, { text: 'Is that you, Otto?', listened: [...words, { text: 'yeah', start: 2.6, end: 3 }] }), [], 'another word may be misheard, so it stays');
});
