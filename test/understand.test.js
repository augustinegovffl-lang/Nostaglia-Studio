import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { nameIn, scenesIn, secondsIn, understand, wishOf } from '../public/understand.js';
import { IDEAS, ideaTurns } from '../public/ideas-page.js';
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

test('every idea with a finished story is read as the kind of video it is, and asks for no other length', async () => {
  const { readyIdeas } = await import('../src/writer.js');
  for (const { idea, mode, count } of readyIdeas()) {
    const said = read(idea);
    assert.deepEqual([said.mode, said.sure, said.seconds], [mode, true, null], idea);
    assert.equal(wishOf(idea), idea, 'nothing of it gets lost on the way to the writer');
    if (mode !== 'town') assert.equal(scenesIn(MODES[mode].setup.seconds, MODES[mode].options.pace), count, 'it fits the usual length');
  }
  // Each kind gets more than one, but for the kinds that have a director of their own.
  for (const mode of ['town', 'cartoon', 'cinematic', 'pov']) assert.ok(readyIdeas().filter((r) => r.mode === mode).length > 1, mode);
});

test('"Give me an idea" shows every finished story once, and the kinds of video take turns', () => {
  const all = [['town', 'a'], ['town', 'b'], ['town', 'c'], ['cartoon', 'd'], ['cartoon', 'e'], ['pov', 'f']].map(([mode, idea]) => ({ mode, idea }));
  const kindOf = (idea) => all.find((r) => r.idea === idea)?.mode;
  for (const dice of [() => 0, () => 0.999, Math.random]) {
    const next = ideaTurns(all, dice);
    const shown = all.map(() => next());
    assert.deepEqual([...shown].sort(), ['a', 'b', 'c', 'd', 'e', 'f'], 'each of them once');
    assert.equal(new Set(shown.slice(0, 3).map(kindOf)).size, 3, 'first one of every kind');
    assert.notEqual(kindOf(shown[3]), kindOf(shown[4]), 'then the next round');
    assert.equal(next(), null);
  }
  const next = ideaTurns(all);
  assert.deepEqual([next('cartoon'), next('cartoon')].sort(), ['d', 'e'], 'only the kind that somebody chose');
  assert.equal(next('cartoon'), null);
  assert.equal(next('gaming'), null, 'a kind without finished stories');
  assert.notEqual(kindOf(next()), 'cartoon', 'and the others are still there');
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
  // Words that decide nothing are asked about, and this is the guess that "You choose" means.
  for (const [text, mode] of [['a cat robs a bank', 'cartoon'], ['two very old sheep open a bakery', 'cartoon'], ['a man and his dog walk home', 'cinematic'], ['a bearded man sells carpets', 'cinematic'], ['a sailor who is afraid of water', 'cinematic']]) {
    assert.deepEqual([read(text).mode, read(text).sure], [mode, false], text);
  }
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
  // On its own, before or after the wish.
  for (const [said, seconds, wish] of [['a cat robs a bank, 30 seconds', 30, 'a cat robs a bank'], ['A cat robs a bank. 45 sec.', 45, 'A cat robs a bank.'], ['one minute: a cat robs a bank', 60, 'a cat robs a bank'],
    ['a cat robs a bank (about 20 seconds long)', 20, 'a cat robs a bank'], ['In this town, soup is illegal, a minute and a half', 90, 'In this town, soup is illegal']]) {
    assert.deepEqual([secondsIn(said), wishOf(said)], [seconds, wish], said);
  }
  // As somebody says it out loud.
  for (const [said, seconds, wish] of [['30 seconds of a cat robbing a bank', 30, 'a cat robbing a bank'], ['Make me one minute about my grandma', 60, 'my grandma'], ['half a minute of a dog in space', 30, 'a dog in space'],
    ['a cat robs a bank 30 seconds', 30, 'a cat robs a bank 30 seconds'], ['in this town the mayor is a sandwich 45 sec', 45, 'In this town, the mayor is a sandwich 45 sec']]) {
    assert.deepEqual([secondsIn(said), wishOf(said)], [seconds, wish], said);
  }
  assert.equal(secondsIn('a cat video of 30 seconds'), 30);
  assert.equal(secondsIn('a thirty second cartoon'), 30);
  // Something that happens in the story, and no length.
  for (const said of ['a dog waits at the stop, ten minutes', 'a kid counts, 5 seconds, then he runs', 'he had ten minutes to finish the film', 'she had 5 minutes to write a story', 'a street, 90s', 'a cat robs a bank in 9 seconds', 'a film with 3 minutes of silence', 'a movie for 5 year olds',
    'a robot counts to 60 seconds', 'a bomb that goes off in half a minute', 'a boy who has only 30 seconds', 'one minute of fame', 'two minutes with my grandpa', 'a kid waits about 30 seconds']) {
    assert.deepEqual([secondsIn(said), wishOf(said)], [null, said], said);
  }
  assert.deepEqual([secondsIn('30 seconds'), wishOf('30 seconds')], [30, '30 seconds'], 'there is nothing else to write about');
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
