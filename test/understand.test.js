import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { nameIn, secondsIn, understand, wishOf } from '../public/understand.js';
import { IDEAS } from '../public/ideas-page.js';
import { MODES } from '../src/modes.js';

const modes = Object.entries(MODES).map(([id, m]) => ({ id, base: id, own: false, ...m }));
const read = (text, more = {}) => understand(text, { modes, ...more });

test('every example of the start page has its clip and becomes the kind of video it says', () => {
  for (const { file, mode, idea } of IDEAS) {
    assert.deepEqual([read(idea).mode, read(idea).sure], [mode, true], idea);
  }
  const look = (file) => read(IDEAS.find((i) => i.file === file).idea).options.look;
  assert.deepEqual([look('cat'), look('glass')], ['clay', 'film3d']);
  assert.ok(IDEAS.length <= 4, 'four at most');
  const clips = IDEAS.flatMap(({ file }) => [`${file}.jpg`, `${file}.mp4`]).sort();
  assert.deepEqual(fs.readdirSync(new URL('../public/ideas/', import.meta.url)).sort(), clips);
});

test('one sentence decides the mode', () => {
  const wanted = {
    'hey, make a hill climb racing game of Bill. Nostalgia video of me, him running out of gas': 'gaming',
    'An old adventure game hero needs my help on a hillside at sunset': 'gaming',
    'a cartoon character I meet in the real world who lost his coins': 'gaming',
    'Playing video games on the couch with my brother in 1998, I remember the pizza': 'pov',
    'my grandma\'s kitchen on a rainy sunday': 'pov',
    'Building a blanket fort with my sister': 'pov',
    'In this town, every dog is a teacher': 'town',
    'make an in this town video where nobody can sit down': 'town',
    'a funny video about a penguin lifeguard': 'cartoon',
    'claymation of a snail who delivers mail': 'cartoon',
    'a cinematic short of a lighthouse keeper in a storm': 'cinematic',
    'A fisherman walks home in the snow': 'cinematic',
  };
  for (const [text, mode] of Object.entries(wanted)) assert.equal(read(text).mode, mode, text);
});

test('a saved character, preset or mode is found by its name', () => {
  assert.equal(read('Bill is stuck in the mud', { people: ['Bill'] }).mode, 'gaming');
  assert.equal(read('the billboard is stuck', { people: ['Bill'] }).mode, 'cinematic');
  const presets = [{ id: 'my-1', name: 'Stormy sea', mode: 'cinematic' }];
  assert.deepEqual([read('stormy sea video with a whale', { presets }).mode, read('stormy sea video with a whale', { presets }).preset], ['cinematic', 'my-1']);
  assert.equal(understand('a Rex Show episode about hats', { modes: [...modes, { id: 'my-2', name: 'Rex Show', base: 'cartoon', looks: MODES.cartoon.looks, own: true }] }).mode, 'my-2');
});

test('the length counts only when it is about the video', () => {
  assert.equal(secondsIn('a 45 second video of a dog'), 45);
  assert.equal(secondsIn('make a one minute nostalgia video'), 60);
  assert.equal(secondsIn('a minute and a half long'), 90);
  assert.equal(secondsIn('30s cinematic clip of rain'), 30);
  assert.equal(secondsIn('a dog. Make it 20 seconds'), 20);
  assert.equal(secondsIn('half a minute video'), 30);
  assert.equal(secondsIn('he waits 10 minutes for the bus'), null);
  assert.equal(secondsIn('a kid who runs 5 miles'), null);
});

test('looks, view and words come from the prompt, and nothing else is decided', () => {
  assert.deepEqual(read('A fisherman walks home').options, {});
  assert.deepEqual(read('anime about two funny cats').options, { look: 'anime' });
  assert.deepEqual(read('cinematic short of a storm, no narrator, no subtitles').options, { voice: '', captions: false });
  assert.equal(read('a cinematic short through my own eyes').options.firstPerson, true);
  assert.equal(read('hill climb game nostalgia in clay').options.look, undefined, 'the real world stays real');
});

test('polite words are left out, and a town story begins with its rule', () => {
  assert.equal(wishOf('Hey, can you make a video of a dog'), 'make a video of a dog');
  assert.equal(wishOf('make an in this town video where nobody can sit down'), 'In this town, nobody can sit down');
  assert.equal(wishOf('In this town, every dog is a teacher'), 'In this town, every dog is a teacher');
});

test('whoever is in a dropped picture gets the name from the prompt', () => {
  assert.equal(nameIn('hey, make a hill climb racing game of Bill. Nostalgia video of me'), 'Bill');
  assert.equal(nameIn('Rex goes shopping'), 'Rex');
  assert.equal(nameIn('a dragon called sparky'), 'Sparky');
  assert.equal(nameIn('my old friend waits in the rain'), 'Hero');
});

test('a narrator in a gaming video is the player who talks to the hero', () => {
  assert.equal(read('Bill from Hill Climb Racing runs out of gas, with an emotional narrator').options.narrator, true);
  assert.equal(read('Bill from Hill Climb Racing runs out of gas and I talk to him about when I was a kid').options.narrator, true);
  assert.equal(read('Bill from Hill Climb Racing, no narrator').options.narrator, false);
  assert.equal(read('Bill from Hill Climb Racing runs out of gas').options.narrator, undefined);
  assert.equal(read('A cinematic short about a storm with a narrator').options.voice, 'first');
});
