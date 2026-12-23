import test from 'node:test';
import assert from 'node:assert/strict';
import { captionPieces } from '../src/film.js';
import { ruleOf, storyPrompt, storyTemplate } from '../src/stories.js';

test('captions show one or two words at a time and fill the narration', () => {
  const pieces = captionPieces('In this town, the mayor is a goose.', 0.1, 2.1);
  assert.deepEqual(pieces.map((p) => p.text), ['In this', 'town,', 'the mayor', 'is a', 'goose.']);
  assert.equal(pieces[0].start, 0.1);
  assert.ok(Math.abs(pieces.at(-1).end - 2.1) < 1e-9);
});

test('the rule is not repeated when the idea already says "In this town"', () => {
  assert.equal(ruleOf('In this town, pigeons drive.'), 'pigeons drive');
  assert.match(storyPrompt({ idea: 'In this town, pigeons drive.', count: 12, look: 'cubes' }).user, /\nIn this town, pigeons drive$/);
  assert.equal(storyTemplate('pigeons drive', 24)[0].narration, 'In this town, pigeons drive.');
});

test('the huss story is ready to make', async () => {
  const { hussStory } = await import('../src/huss.js');
  const { scenes } = hussStory('few');
  assert.equal(scenes.length, 21);
  assert.ok(scenes.every((s) => s.narration && s.visual && s.motion));
  assert.equal(scenes.filter((s) => !s.still).length, 4);
  assert.ok(hussStory('none').scenes.every((s) => s.still));
});
