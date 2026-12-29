import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOKS, picturePrompt, sanitizeOptions } from '../src/storyboard.js';
import { matchShots, parseLines, parseShots, tellApart, writeStory } from '../src/writer.js';
import { captionPieces } from '../src/film.js';
import { linesPrompt, readTones, ruleOf, storyPrompt, storyTemplate, tonePrompt } from '../src/stories.js';

test('captions show one or two words at a time and fill the narration', () => {
  const pieces = captionPieces('In this town, the mayor is a goose.', 0.1, 2.1);
  assert.deepEqual(pieces.map((p) => p.text), ['In this', 'town,', 'the mayor', 'is a', 'goose.']);
  assert.equal(pieces[0].start, 0.1);
  assert.ok(Math.abs(pieces.at(-1).end - 2.1) < 1e-9);
});

test('the rule is not repeated when the idea already says "In this town"', () => {
  assert.equal(ruleOf('In this town, pigeons drive.'), 'pigeons drive');
  assert.match(linesPrompt({ idea: 'In this town, pigeons drive.', count: 12 }).user, /^Rule: In this town, pigeons drive\.\n/);
  assert.equal(storyTemplate('pigeons drive', 24)[0].narration, 'In this town, pigeons drive.');
});

test('the huss story is ready to make', async () => {
  const { hussStory } = await import('../src/huss.js');
  const { scenes } = hussStory('few');
  assert.equal(scenes.length, 32);
  assert.ok(scenes.every((s) => s.narration && s.visual && s.motion));
  assert.equal(scenes.filter((s) => !s.still).length, 6);
  const options = sanitizeOptions({ kind: 'story', look: 'cartoon', firstPerson: false, people: hussStory('few').people });
  const withMayor = scenes.filter((s) => /mayor|moustache/i.test(picturePrompt(s, options, true)));
  assert.equal(withMayor.length, 2, 'the mayor is only mentioned in his own shots');
  assert.ok(hussStory('none').scenes.every((s) => s.still));
});

test('every person in the huss story is in its cast', async () => {
  const { hussStory } = await import('../src/huss.js');
  const { scenes, cast } = hussStory('few');
  const people = scenes.flatMap((s) => s.stage.actors.map((a) => a.who));
  assert.deepEqual([...new Set(people)].filter((who) => !cast[who]), []);
  assert.equal(scenes[0].stage.moment, 'crash');
});

test('the style is one whole sentence in every look', () => {
  for (const kind of ['star', 'story']) {
    for (const look of Object.keys(LOOKS).filter((l) => LOOKS[l].prompt)) {
      const { system } = storyPrompt({ lines: ['A line.'], look, kind });
      assert.match(system, /The style is: [^\n]*[^.\s]\. Do not describe any other style\./, `${kind}, ${look}`);
    }
  }
});

test('3D shots from the AI writer are checked', () => {
  const { system } = storyPrompt({ lines: ['In this town, pigeons drive.'], look: 'toys' });
  assert.match(system, /"set": street, square/);
  const { cast, scenes } = parseShots(JSON.stringify({
    title: 'Pigeons',
    cast: { Narrator: { hair: 'curly', topColour: 'red', silly: 'teeth' }, 'Bus Driver': { hair: 'wig', grown: true, extras: ['cap', 'sword'] } },
    shots: [
      { line: 'In this town, pigeons drive.', set: 'street', camera: 'close', actors: [{ who: 'Bus Driver', do: 'cry', face: 'sad' }], crowd: 9, props: ['pigeon', 'rocket'] },
      { line: 'So we walk.', set: 'the moon', actors: 'nobody', crowd: 500 },
    ],
  }), 2);
  assert.deepEqual(Object.keys(cast), ['narrator', 'bus-driver']);
  assert.equal(cast['bus-driver'].hair, 'short');
  assert.deepEqual(cast['bus-driver'].extras, ['cap']);
  assert.match(cast.narrator.topColour, /^#[0-9a-f]{6}$/);
  assert.equal(cast.narrator.silly, 'teeth');
  assert.deepEqual(scenes[0].stage, { set: 'street', camera: 'close', actors: [{ who: 'bus-driver', do: 'cry', face: 'sad' }], crowd: { count: 9, do: 'cry', face: 'sad' }, props: ['pigeon'] });
  assert.equal(scenes[1].stage.set, 'street');
  assert.equal(scenes[1].stage.crowd.count, 40);
});

test('the narrator looks the same in every shot they are in', () => {
  const shots = ['NARRATOR waves.', 'A goose.'].map((picture) => ({ picture }));
  const { scenes } = parseShots(JSON.stringify({ narrator: 'a girl in red dungarees', shots }), 2);
  assert.deepEqual(scenes.map((s) => s.visual), ['a girl in red dungarees waves.', 'A goose.']);
});

test('one wrong bracket does not cost the whole story', () => {
  const shot = (n) => `{"line": "Line ${n} says \\"hi {\\".", "set": "gym", "actors": [{"who": "narrator", "do": "jump", "face": "happy"}], "crowd": 0}`;
  const answer = `{"title": "Oops", "cast": {"baker": {"hair": "bun"}}, "shots": [${shot(1)}}, ${shot(2)}, ${shot(3)}, {"line": "cut o`;
  const story = parseShots(answer, 3);
  assert.equal(story.title, 'Oops');
  assert.deepEqual(story.scenes.map((s) => s.narration), [1, 2, 3].map((n) => `Line ${n} says "hi {".`));
  assert.equal(story.cast.baker.hair, 'bun');
});

test('empty scenes get somebody in them, and a held thing gets a hand', () => {
  const shots = [{ line: 'Oh.', set: 'gym', actors: [] }, { line: 'Honk, says the snail.', set: 'square', actors: [{ who: 'Goose', do: 'stand' }, { who: 'narrator', do: 'look' }] }, { line: 'Rain.', set: 'square', actors: [{ who: 'narrator', do: 'look', face: 'sad' }], props: ['umbrella'] }];
  const { scenes } = parseShots(JSON.stringify({ shots }), 3);
  assert.equal(scenes[0].stage.actors[0].who, 'narrator');
  assert.deepEqual([scenes[1].stage.actors.map((a) => a.who), scenes[1].stage.props], [['narrator'], ['goose', 'snail']]);
  assert.equal(scenes[2].stage.actors[0].hold, 'umbrella');
});

test('the writer tells the story first and picks the scenes after', async () => {
  const lines = ['Plan: my test goes wrong.', '', '1. In this town, every time you lie, a goose appears.', '2. **So nobody exaggerates.**', '3. “I like carrots!”'].join('\n');
  assert.deepEqual(parseLines(lines, 3), ['In this town, every time you lie, a goose appears.', 'So nobody exaggerates.', '"I like carrots!"']);
  assert.equal(parseLines('1. No rule here.\n2. Oh.', 2), null);

  const scene = (line, set) => ({ line, set, actors: [{ who: 'mayor', do: 'shrug', face: 'calm' }] });
  const answers = [lines, 'Sorry, I cannot.', JSON.stringify({ title: 'Geese', cast: { mayor: { hair: 'bun' } }, shots: [scene(1, 'gym'), scene(3, 'shop')] })];
  const asked = [];
  const story = await writeStory({ idea: 'every time you lie, a goose appears', count: 3, look: 'toys' }, async (prompt) => { asked.push(prompt); return answers.shift(); });
  assert.equal(story.title, 'Geese');
  assert.deepEqual(story.scenes.map((s) => [s.narration, s.stage.set, s.stage.actors[0].who]), [
    ['In this town, every time you lie, a goose appears.', 'gym', 'mayor'],
    ['So nobody exaggerates.', 'street', 'narrator'],
    ['"I like carrots!"', 'shop', 'mayor'],
  ]);
  assert.match(asked[1].user, /3\. "I like carrots!"/);
  assert.equal(matchShots('{"shots": []}', ['In this town, a.'], 'toys'), null);

  const pet = matchShots(JSON.stringify({ cast: { pip: {} }, shots: [{ line: 1, set: 'home', actors: [{ who: 'pip', do: 'cheer' }] }, { line: 2, set: 'home', actors: [{ who: 'Pip', do: 'cheer' }] }] }), ['In this town, I trust my snail, Pip.', '"Me too."'], 'toys');
  assert.deepEqual(pet.scenes.map((s) => s.stage.props), [['snail'], ['snail']]);
  assert.deepEqual(Object.keys(pet.cast), ['narrator']);
});

test('of several town stories the one is made that somebody who hears only the lines likes best', async () => {
  const tale = (what) => ['In this town, nobody may sneeze.', 'I just wanted to eat my soup.', 'So I sneezed into it.', `The mayor yelled, "${what}!"`, 'My grandma said, "Bless you."', 'Now the soup sneezes back.'].map((l, i) => `${i + 1}. ${l}`).join('\n');
  const words = ['Stop', 'Out', 'Again'];
  const understood = 'Rule: nobody may sneeze\nWant: to eat soup\nTrouble: a sneeze\nChange: the soup sneezes\nBored: none';
  const made = async (likes, heard = understood, sure = false) => {
    const [asked, told] = [[], []];
    const listen = async ({ system, user, which }) => {
      told.push(`${system}\n${user}`);
      if (!/only one of them is made/.test(system)) return heard;
      const order = user.split('\n\n').map((t) => words.find((w) => t.includes(`"${w}!"`)));
      if (which) return sure ? [order[0] === likes ? -0.1 : -0.3, order[1] === likes ? -1 : -3] : null;
      return `Order: ${[likes, ...order.filter((w) => w !== likes)].map((w) => 'ABC'[order.indexOf(w)]).join(', ')}\nWhy: x`;
    };
    const { scenes, found } = await writeStory({ idea: 'nobody may sneeze', count: 6, look: 'town', kind: 'story' }, async (prompt) => { asked.push(prompt); return tale(words[(asked.length - 1) % 3]); }, { tries: 3, drafts: 3, listen });
    return { yelled: scenes[3].narration, found: found.map((f) => f.text), asked, told };
  };
  for (const word of words) for (const sure of [true, false]) assert.equal((await made(word, understood, sure)).yelled, `The mayor yelled, "${word}!"`);
  const { asked, told, found } = await made('Out');
  assert.deepEqual([asked.length, told.length, found], [3, 6, []], 'three stories, each told once, and then read in both orders, because it could not say how sure it is');
  assert.match(told[0], /Rule: what is strange in this town\?/);
  const unclear = await made('Out', understood.replace('to eat soup', 'not said'));
  assert.match(unclear.found.join(' '), /could not say what the kid wants/);
  assert.equal(unclear.asked.length, 6, 'every one of them is written a second time');
});

test('the directions for the voice are read, however the free writer puts them', () => {
  const lines = ['In this town, hats talk.', 'So nobody whispers.', 'It went very quiet.', 'I ran.', 'My hat yelled, "Left!"'];
  assert.match(tonePrompt(lines).user, /^5\. My hat yelled, "Left!"$/m);
  assert.deepEqual(readTones('1. [Calm, as if normal]\n2) **dry.**\n3. Very quiet\n4. I ran.\n5. yelling, furious and out of breath, like his father\n9. sad', lines), ['calm, as if normal', 'dry', 'very quiet', '', 'yelling, furious and out']);
  assert.equal(readTones('Sorry, I cannot.', lines), null);
  assert.equal(readTones(null, lines), null);
});

test('corrected captions keep the moments when the words are said', async () => {
  const { captionsOf, correctLine, linesOf } = await import('../src/own.js');
  const words = [['Look', 0, 0.3], ['at', 0.3, 0.4], ['my', 0.4, 0.6], ['dug.', 0.6, 1], ['He', 3, 3.2], ['sings', 3.2, 4]].map(([text, start, end]) => ({ text, start, end }));
  const lines = linesOf(words);
  assert.deepEqual(lines.map((l) => l.text), ['Look at my dug.', 'He sings']);
  const fixed = correctLine(lines[0], 'Look at my dog.');
  assert.deepEqual(fixed.words[3], { text: 'dog.', start: 0.6, end: 1 });
  const longer = correctLine(lines[0], 'Look at my big old dog.');
  assert.equal(longer.words.length, 6);
  assert.ok(Math.abs(longer.words[5].end - 1) < 1e-9);
  const back = correctLine(correctLine(longer, ''), 'Hey you');
  assert.deepEqual([back.words[0].start, Math.round(back.words[1].end * 100) / 100], [0, 1], 'an emptied line can come back');
  const shown = captionsOf(lines);
  assert.equal(shown[0].text, 'Look at');
  assert.ok(shown.find((c) => c.text === 'my dug.').end < 2, 'nothing is left on screen in a pause');
});

test('lines where a lot happens get a big moment, also when the writer forgets it', () => {
  const lines = ['In this town, geese are the police.', 'Then a goose stole my hat.', 'So I chased it.', 'Through a wall.', 'It rained hats.', 'I said, "Sorry."'];
  const shots = lines.map((_, i) => ({ line: i + 1, set: 'street', actors: [{ who: 'narrator', do: 'run', face: 'angry' }], props: i === 1 ? ['goose'] : [] }));
  const { scenes } = matchShots(JSON.stringify({ title: 'Geese', cast: {}, shots }), lines, 'toys');
  assert.deepEqual(scenes.map((s) => s.stage.moment), [undefined, 'grab', 'chase', 'wall', 'rain', undefined]);
  assert.deepEqual(scenes[3].stage.props, ['goose'], 'the goose is still being chased');
});

test('every big moment has sounds that fit in its shot', async () => {
  const { WORDS } = await import('../public/stage-words.js');
  const { soundsOf } = await import('../src/sounds.js');
  for (const moment of WORDS.moment) for (const seconds of [1.3, 2, 5]) {
    for (const s of soundsOf({ moment, props: ['goose'] }, seconds)) assert.ok(s.at >= 0 && s.volume > 0 && s.name, moment);
  }
  assert.deepEqual(soundsOf({ props: [] }, 2), []);
});

test('an idea with a finished script skips the writing', async () => {
  const { READY } = await import('../src/ready-stories.js');
  for (const [rule, lines] of Object.entries(READY)) {
    assert.ok(lines[0].startsWith('In this town, '), rule);
    assert.ok(lines.length >= 28 && lines.length <= 40 && lines.every((l) => l.length < 110), rule);
    let asked = 0;
    const story = await writeStory({ idea: `In this town, ${rule}`, count: 28, look: 'toys', kind: 'story' }, async () => {
      asked += 1;
      return JSON.stringify({ title: 'T', cast: {}, shots: lines.map((_, i) => ({ line: i + 1, set: 'street', actors: [{ who: 'narrator' }] })) });
    });
    assert.equal(asked, 1, 'only the pictures are asked for');
    assert.deepEqual(story.scenes.map((s) => s.narration), lines);
  }
});

test('the example of the start page has a finished story, and another one for it is not a copy', async () => {
  const [{ IDEAS }, { READY }] = await Promise.all([import('../public/ideas-page.js'), import('../src/ready-stories.js')]);
  const { idea } = IDEAS.find((i) => i.mode === 'town');
  const { hussStory } = await import('../src/huss.js');
  const { writeShots } = await import('../src/writer.js');
  const { scenes: typed } = await writeShots({ id: 'x', idea, count: 28, options: sanitizeOptions({ kind: 'story', look: 'town' }) });
  for (const film of [true, false]) {
    const { scenes } = hussStory('few', { film });
    assert.deepEqual(scenes.map((s) => s.narration), READY[ruleOf(idea)], 'the same story, whoever asks for it');
    assert.ok(scenes.every((s) => s.say), 'the voice knows how to say every line');
    assert.equal(JSON.stringify(typed.map((s) => [s.narration, s.say, s.stage])) === JSON.stringify(scenes.map((s) => [s.narration, s.say, s.stage])), film);
  }
  const shown = (rule) => linesPrompt({ idea: rule, count: 28, kind: 'story' }).system;
  assert.match(shown('In this town, cows vote'), /\n4\. The last man who jogged/, 'the writer learns from it');
  assert.doesNotMatch(shown(idea), /\n4\. The last man who jogged/, 'but not when it has to write a new one for the same rule');
  assert.equal(shown(idea).match(/^Rule: In this town/gm).length, 2);
});

test('a story that was directed line by line brings along how each line is said', async () => {
  const { DIRECTED, readyScenes, withShows } = await import('../src/ready-stories.js');
  const { writeShots } = await import('../src/writer.js');
  for (const [rule, lines] of Object.entries(DIRECTED)) {
    const { scenes } = await writeShots({ id: 'x', idea: `In this town, ${rule}`, count: 28, options: sanitizeOptions({ kind: 'story', look: 'town' }) });
    assert.deepEqual(scenes.map((s) => [s.narration, s.say]), lines.map(([line, say]) => [line, say]));
    assert.ok(scenes.every((s) => s.say), 'the voice never says a line without a direction');
    assert.deepEqual(withShows(readyScenes(rule)).map((s) => s.shows), lines.map(([, , shows]) => shows));
    const changed = withShows(scenes.map((s, i) => (i === 3 ? { ...s, narration: 'My teacher ate a sandwich.' } : s)));
    assert.equal(changed[3].shows, undefined, 'a changed line is read like any other');
    assert.deepEqual(changed[4].shows, lines[4][2]);
  }
});

test('people in a story look different from each other', () => {
  const same = { skin: '#f9e79f', topColour: '#34406b', legs: '#34406b' };
  const cast = tellApart({ narrator: { topColour: '#1fb5ae' }, mom: { ...same }, mayor: { ...same }, teacher: { ...same } });
  assert.equal(new Set(Object.values(cast).map((c) => c.topColour)).size, 4);
  assert.ok(!Object.values(cast).some((c) => c.skin === '#f9e79f'));
});
