// How the words of the viewer sound in a film that somebody has a direction for: a note for every moment of its story, right before the words that it is for.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sandbox } from './helpers.js';

sandbox();
const { giveNotes, noteFor } = await import('../src/composite/how-said.js');
const { spokenOnly, laughsIn } = await import('../src/narration.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { asked } = await import('../src/takes.js');

const scene = (id, steps, more = {}) => ({ id, narration: 'Is it you? I am here.', composite: { you: { does: steps.map((what) => ({ what })) } }, ...more });
const film = (scenes, direction = { id: 'stranded' }) => ({ direction, scenes });
const STORY = [scene('a', ['look', 'say', 'wait']), scene('b', ['out']), scene('c', ['say', 'walk']), scene('d', ['say', 'look', 'take']), scene('e', ['say', 'pour']), scene('f', ['back', 'starts', 'looks']), scene('g', ['drives', 'wait'])];

test('Every moment with words has a note of its own, and the others have none', () => {
  const p = film(STORY);
  const notes = STORY.map((s) => noteFor(p, s));
  assert.deepEqual(notes.map(Boolean), [true, false, true, true, true, false, false]);
  assert.equal(new Set(notes.filter(Boolean)).size, 4);
  for (const note of notes.filter(Boolean)) {
    assert.equal(sanitizeScenes([{ title: 'x', say: note }])[0].say, note, 'a scene can keep it as it is');
    assert.equal(laughsIn({ characters: [...`[${note}]`], character_start_times_seconds: [...`[${note}]`].map(() => 0), character_end_times_seconds: [...`[${note}]`].map(() => 0) }).length, 0, `"${note}" asks for no sound that nobody wrote`);
  }
  // Somebody goes over there out of breath, and the voice cracks only once.
  assert.deepEqual([/breath/, /crack/].map((x) => notes.map((n) => +x.test(n)).join('')), ['0010000', '0000100']);
});

test('What they have written themselves counts, and nothing is written for a line that they have heard', () => {
  const p = film([scene('a', ['say'], { say: 'loud and happy' }), scene('c', ['say', 'walk'], { edit: { take: 1 } }), scene('d', ['say', 'take'])]);
  assert.deepEqual(p.scenes.slice(0, 2).map((s) => noteFor(p, s)), ['loud and happy', '']);
  giveNotes(p, p.scenes);
  assert.deepEqual(p.scenes.map((s) => s.say), ['loud and happy', undefined, noteFor(film(STORY), STORY[3])]);
  // Every other video stays as it is: one without a direction, one with another one, and scenes that nobody has put together.
  assert.deepEqual([film(STORY, null), film(STORY, { id: 'toString' }), film([{ id: 'a', narration: 'Hello.' }])].map((x) => x.scenes.map((s) => noteFor(x, s)).join('')), ['', '', '']);
});

test('A note stands right before the words that it is for', () => {
  const say = 'gentle, then warm';
  assert.equal(asked({ text: 'Is it you?' }), 'Is it you?');
  assert.equal(asked({ say: 'quiet [low]', text: 'Is it you?' }), '[quiet low] Is it you?');
  assert.equal(asked({ say, text: 'Is it you? Wait there. I am coming.' }), '[gentle] Is it you? [warm] Wait there. I am coming.');
  assert.equal(asked({ say, text: 'Oh... it is you.' }), '[gentle, then warm] Oh... it is you.', 'three dots are no end');
  assert.equal(asked({ say: 'quiet, and then very loud', text: '"Well!" Now run.' }), '[quiet] "Well!" [very loud] Now run.');
  for (const text of ['Is it you? Wait there. I am coming.', 'Oh... it is you.', '"Well!" Now run.']) assert.equal(spokenOnly(asked({ say, text })), text, 'nothing of it is heard');
});
