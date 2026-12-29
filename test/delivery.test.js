import test from 'node:test';
import assert from 'node:assert/strict';
import { SAID } from '../public/review-words.js';
import { delivery, gently, howItSounds, magicWord, moodOf, split } from '../src/delivery.js';
import { READY_PLANS } from '../src/production/ready.js';
import { readScript } from '../src/production/screenwriter.js';
import { READY, readyScenes } from '../src/ready-stories.js';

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

test('a direction from the writer decides how a line is said, also by a voice that can\'t act', () => {
  const mood = (say, text = 'The door is blue.') => moodOf(text, null, say);
  assert.deepEqual(['whispering, horrified', 'fast, out of breath', 'panting, faster', 'dry', 'moved, tearful', 'yelling, betrayed', 'cheerful, then flat', 'shocked'].map((say) => mood(say)),
    ['hush', 'hurry', 'panic', 'smug', 'sad', 'shout', 'happy', 'shock']);
  assert.deepEqual([mood('like a robot'), mood(''), mood('puzzled', 'He yells at the moon.')], ['plain', 'plain', 'shout'], 'without a feeling in it, the words of the line count as before');
  const place = { at: 10, count: 12, magic: null, pitch: 1.3 };
  const line = (say) => delivery({ text: 'The door is blue.', stage: null, say }, place)[0];
  assert.ok(line('whispering').gain < line('dry').gain && line('dry').gain < line('yelling').gain);
  assert.ok(line('fast').speed > line('dry').speed && line('dry').speed > line('whispering').speed);
  assert.deepEqual(line(''), line('whispering'), 'the line before the end is quiet by itself');
  assert.ok(line('yelling').gain > 0, 'but not when the writer wants it loud');
});

// The first four are from stories of the real Gemma. A voice that acts out "[rummaging]" would make the noise.
test('a note about what is seen in the picture is no way of saying a line', () => {
  assert.deepEqual(['wet', 'sparkling', 'rummaging', 'blocked', 'proud', 'very, very quiet', 'relaxed, chewing', undefined].map((say) => howItSounds(say)), ['', '', '', '', 'proud', 'very, very quiet', 'relaxed, chewing', '']);
  const written = [...READY_PLANS.flatMap((p) => readScript(p.story, p.count, p.shape).lines), ...Object.keys(READY).flatMap(readyScenes)].map((l) => l.say).filter(Boolean);
  assert.ok(written.length > 500);
  assert.deepEqual(written.filter((say) => howItSounds(say) !== say), [], 'the finished stories have only notes for the voice');
});

test('what somebody asks for in the review is heard, also from a free voice', () => {
  const [livelier, calmer, slower, quiet] = ['livelier', 'calmer', 'slower', 'quiet'].map((id) => gently(SAID[id], true));
  assert.ok(livelier.speed > 1 && livelier.swing > calmer.swing && calmer.speed < 1 && slower.speed < 1 && quiet.gain < calmer.gain);
  // From the plan of the writer it is only a hint, and the voice keeps its own melody.
  const hint = gently(SAID.quiet);
  assert.ok(hint.gain === quiet.gain / 2 && hint.swing === 0 && hint.speed > quiet.speed);
  assert.deepEqual(gently('puzzled'), { pitch: 1, speed: 1, gain: 0, swing: 0, lift: 0 });
});

test('"huss" is a sound of its own, in quick rows of three', () => {
  const pieces = delivery({ text: 'I panic. "Huss, huss, huss! Huss, huss, huss!" Oh no.' }, { at: 4, count: 12, magic: 'huss', pitch: 1.4 });
  assert.deepEqual(pieces.map((p) => p.sound || p.text), ['I panic.', 'huss-1', 'huss-2', 'huss-3', 'huss-1', 'huss-2', 'huss-3', 'Oh no.']);
  assert.ok(pieces.slice(1, 7).every((p) => p.magic && p.pitch === 1));
  assert.deepEqual(pieces.map((p) => p.pause > 0.05), [false, true, false, false, true, false, false, true]);
});
