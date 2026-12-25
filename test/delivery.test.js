import test from 'node:test';
import assert from 'node:assert/strict';
import { delivery, magicWord, moodOf, split } from '../src/delivery.js';

test('the word in quotes in the first line is the magic word', () => {
  assert.equal(magicWord('In this town, every time you say "huss," a new kid pops out.'), 'huss');
  assert.equal(magicWord('In this town, every time you say "huss, huss, huss," a new kid pops out.'), 'huss');
  assert.equal(magicWord('In this town, stairs need compliments.'), null);
  assert.equal(magicWord('In this town, "we are all very tired today" is a greeting.'), null);
});

test('a line is split without losing any of its words', () => {
  const kinds = (text, magic) => split(text, magic).map((p) => [p.text, p.kind]);
  assert.deepEqual(kinds('Say "huss," and a kid pops out.', 'huss'), [['Say', 'told'], ['"huss,"', 'magic'], ['and a kid pops out.', 'told']]);
  assert.deepEqual(kinds('I panic. "Huss, huss, huss!"', 'huss'), [['I panic.', 'told'], ['"Huss, huss, huss!"', 'magic']]);
  assert.deepEqual(kinds('One rule. "Nobody say huss, huss, huss!"', 'huss'), [['One rule.', 'told'], ['"Nobody say', 'said'], ['huss, huss, huss!"', 'magic']]);
  assert.deepEqual(kinds('He says huss.', 'huss'), [['He says', 'told'], ['huss.', 'magic']]);
  assert.deepEqual(kinds('The mayor yells, "Nobody breathe!"', 'huss'), [['The mayor yells,', 'told'], ['"Nobody breathe!"', 'said']]);
  assert.deepEqual(kinds('I said, "I\'m nine."', 'huss'), [['I said, "I\'m nine."', 'told']], 'two words alone are hard to understand');
  assert.deepEqual(kinds('Who said "no"?', null), [['Who said', 'told'], ['"no"?', 'said']]);
  assert.deepEqual(kinds('...', null), []);
});

test('the voice follows what happens in the shot', () => {
  assert.equal(moodOf('I drop my sandwich.', { actors: [{ do: 'panic', face: 'scared' }] }), 'panic');
  assert.equal(moodOf('She whispers to the goose.', { actors: [{ do: 'stand', face: 'happy' }] }), 'hush');
  const place = { at: 4, count: 12, magic: 'soup', pitch: 1.3 };
  const [calm] = delivery({ text: 'He sleeps.', stage: { actors: [{ do: 'sleep' }] } }, place);
  const [told, magic] = delivery({ text: 'I run and say soup', stage: { actors: [{ do: 'run' }] } }, place);
  assert.ok(magic.pitch > told.pitch && told.pitch > calm.pitch);
  assert.ok(magic.speed > told.speed && told.speed > calm.speed);
  const again = delivery({ text: 'I panic. "Soup, soup, soup!"' }, place);
  assert.deepEqual(again.map((p) => p.text), ['I panic.', '"Soup,', 'soup,', 'soup!"']);
  assert.ok(again[3].pitch > again[1].pitch);
  assert.ok(magic.gain > told.gain && told.gain > calm.gain);
});

test('"huss" is a sound of its own, in quick rows of three', () => {
  const pieces = delivery({ text: 'I panic. "Huss, huss, huss! Huss, huss, huss!" Oh no.' }, { at: 4, count: 12, magic: 'huss', pitch: 1.4 });
  assert.deepEqual(pieces.map((p) => p.sound || p.text), ['I panic.', 'huss-1', 'huss-2', 'huss-3', 'huss-1', 'huss-2', 'huss-3', 'Oh no.']);
  assert.ok(pieces.slice(1, 7).every((p) => p.magic && p.pitch === 1));
  assert.deepEqual(pieces.map((p) => p.pause > 0.05), [false, true, false, false, true, false, false, true]);
});
