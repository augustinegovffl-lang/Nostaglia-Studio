import test from 'node:test';
import assert from 'node:assert/strict';
import { generateStoryboard, lookIn, picturePrompt, pictureKey, sanitizeOptions, sanitizeScenes, totalDuration, yearIn } from '../src/storyboard.js';

test('generates the requested number of scenes from an idea', () => {
  const scenes = generateStoryboard('  Saturday   morning cartoons ', 4);
  assert.equal(scenes.length, 4);
  assert.match(scenes[0].narration, /Saturday morning cartoons/);
  assert.equal(scenes.at(-1).title, 'Call back');
  for (const s of scenes) assert.match(s.color, /^#[0-9a-f]{6}$/);
});

test('rejects an empty idea', () => {
  assert.throws(() => generateStoryboard('   '), /idea is required/);
});

test('sanitizes scenes from the browser', () => {
  const [s] = sanitizeScenes([{ title: '', durationSec: 99, color: 'red', narration: 'x'.repeat(1000) }]);
  assert.equal(s.title, 'Shot 1');
  assert.equal(s.durationSec, 5);
  assert.match(s.color, /^#/);
  assert.equal(s.narration.length, 400);
  assert.throws(() => sanitizeScenes(new Array(41).fill({})), /at most 40/);
  assert.equal(totalDuration([{ durationSec: 2 }, { durationSec: 3.5 }]), 5.5);
});

test('objects are described as they looked in that year', () => {
  const scene = { visual: 'Two brothers play a video game. The hands of the viewer hold a controller in front of the TV.' };
  const then = picturePrompt(scene, sanitizeOptions({ year: '1996' }), false);
  assert.match(then, /The year is 1996/);
  assert.match(then, /bulky tube set/);
  assert.match(then, /made-up game/);
  assert.match(then, /five fingers/);
  const now = picturePrompt({ visual: 'A TV in a kitchen.' }, sanitizeOptions({ year: 2015 }), false);
  assert.doesNotMatch(now, /tube set/);
  assert.match(now, /^First-person view through the viewer's own eyes, at eye level\. A TV in a kitchen\./);
  assert.doesNotMatch(now, /hands|legs|body/, 'what is named is painted');
  assert.equal(sanitizeOptions({ year: 'soon' }).year, null);
  assert.equal(yearIn('a rainy day in 1998.'), 1998);
});

test('the afternoon light of the film look stays out of scenes with a light of their own', () => {
  const film = sanitizeOptions({ look: 'film' });
  const sun = (visual) => /warm late afternoon light/.test(picturePrompt({ visual }, film, false));
  for (const visual of ['A tent on a green meadow.', 'A truck on a hill, lit by the setting sun.', 'The nightstand is empty.']) assert.equal(sun(visual), true, visual);
  for (const visual of ['A living room at night with a Christmas tree.', 'My grandmother lights a candle.', 'A shop with a neon sign.', 'The kitchen on a grey morning.']) assert.equal(sun(visual), false, visual);
  assert.equal(lookIn(film, 'a closet with a single bulb'), 'Photorealistic, 35mm lens, shallow depth of field, soft film grain.');
  assert.equal(lookIn(sanitizeOptions({ look: 'real' }), 'a dark street'), lookIn(sanitizeOptions({ look: 'real' }), 'a street'));
});

test('a year is understood the way people say it', () => {
  const years = { "the summer of '94": 1994, 'Christmas ’08': 2008, 'Saturday mornings in the 90s': 1995, "the early '90s": 1992, 'an arcade in the late 1980s': 1988, "the 1980's": 1985, 'growing up in the seventies': 1975, 'the mid-2000s': 2005 };
  for (const [idea, year] of Object.entries(years)) assert.equal(yearIn(idea), year, idea);
  for (const other of ['a woman in her 80s', 'a man in his late seventies', "a 5'10 man", 'ninety cats in 20 rooms', 'the cat who pushed a vase', undefined]) assert.equal(yearIn(other), null, other);
});

test('pictures made before years existed stay valid', () => {
  const scene = generateStoryboard('fort', 1)[0];
  const { year, ...old } = sanitizeOptions();
  assert.equal(pictureKey(scene, old), pictureKey(scene, sanitizeOptions()));
  assert.notEqual(pictureKey(scene, old), pictureKey(scene, sanitizeOptions({ year: 1996 })));
});
