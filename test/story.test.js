import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sandbox } from './helpers.js';
import { fakeTools } from './fake-ai.js';

const tools = fakeTools(sandbox(), '1. In this town, a goose is the price of a lie. So nobody lies.\n2. "In this town, lying summons geese."\n3. Hey guys, welcome to my town.\n4. My grandma tells everybody exactly how they look.');
const { aboveUsual, checkScript, checkTitle, compareScripts, cutList, KINDS, likedTraits, openingPrompt, rankOpenings, readOpenings, readRetention, TRAITS, traitsOf, whatWorked } = await import('../src/story/index.js');
const { MOST } = await import('../src/story/rules.js');
const { READY } = await import('../src/ready-stories.js');
const { packCuts, packHooks, packRetention, packTitle } = await import('../src/pack.js');
const { createServer } = await import('../server.js');

const goose = READY['every time you lie, a goose appears'];
const town = (lines, seconds = 70) => checkScript({ mode: 'town', lines, seconds });
const texts = (check) => check.findings.map((f) => f.text).join(' ');
const part = (check, id) => check.parts.find((p) => p.id === id);

test('no kind of video can get more points than words can show', () => {
  for (const mode of Object.keys(KINDS)) {
    for (const lines of [goose, [{ text: 'Wait... Gus?', at: 5 }, ...goose.slice(1)]]) for (const p of checkScript({ mode, lines, seconds: 70 }).parts) {
      assert.ok(p.of <= MOST[p.id], `${mode} ${p.id} ${p.of}`);
      assert.ok(p.points <= p.of && p.sure > 0 && p.sure <= 0.8);
    }
  }
});

test('a good story of the town has no serious fault, and the damaged ones have', () => {
  const good = town(goose);
  assert.equal(good.stop, false);
  assert.deepEqual(good.findings, []);
  assert.match(texts(town(['Hey everybody, today I will tell you a story.', ...goose.slice(1)])), /does not give the rule/);
  assert.ok(part(town(['Hey everybody, today I will tell you a story.', ...goose.slice(1)]), 'hook').points <= 2);
  assert.match(texts(town([`${goose[0].slice(0, -1)} because the mayor signed a law about it.`, ...goose.slice(1)])), /explains itself/);
  assert.match(texts(town([...goose.slice(0, -3), 'Then a train came.', 'It was blue.'])), /comes out of nowhere/);
  assert.match(texts(town(Array.from({ length: 28 }, (_, i) => `Line ${i} has got exactly seven words.`))), /equally long/);
});

test('only what was counted stops a video', () => {
  assert.match(town(goose.slice(0, 5)).why, /most of the video would be silent/);
  assert.match(town(goose, 20).why, /can not be said in 20 seconds/);
  assert.match(town([]).why, /no words/);
  const dull = town(['Hey everybody, today I will tell you a story.', ...goose.slice(1)]);
  assert.equal(dull.stop, false);
});

test('a short piece is not asked for its ending', () => {
  const short = town(goose.slice(0, 4), 8);
  assert.equal(part(short, 'story'), undefined);
  assert.match(short.unverified.join(), /only a short piece/);
});

test('a meeting with a hero has no narrator, and who speaks too early is only known with times', () => {
  const meet = (lines) => checkScript({ mode: 'gaming', lines, seconds: 8 });
  const good = meet(['Wait... Gus?']);
  assert.equal(good.stop, false);
  assert.deepEqual(good.findings, []);
  assert.match(good.unverified.join(), /when the first words come/);
  assert.match(texts(meet([{ text: 'Wait... Gus?', at: 0.2 }])), /before the viewer has arrived/);
  assert.match(texts(meet(['I still remember this game from when I was a kid.'])), /narrator who looks back/);
});

test('every kind of video has its own opening', () => {
  const lines = ['In this town, naps are illegal.', 'My uncle lost his bed.'];
  const asked = Object.keys(KINDS).filter((m) => m !== 'scenes').map((mode) => openingPrompt({ mode, lines }).user);
  assert.equal(new Set(asked).size, asked.length);
  assert.match(asked[0], /begins with "In this town,"/);
  assert.match(asked[0], /takes the place of "In this town, naps are illegal\.", and right behind it comes "My uncle lost his bed\."/);
  assert.doesNotMatch(openingPrompt({ mode: 'town', lines: lines.slice(0, 1) }).user, /undefined|behind it|After it/);
  assert.match(openingPrompt({ mode: 'gaming', lines }).user, /Never a narrator/);
  for (const mode of ['scenes', 'composite']) assert.match(openingPrompt({ mode, lines }).user, /Never a narrator/, 'scenes of own files are talked in, too');
});

test('a new opening has to be better than the one that is there', () => {
  const ranked = rankOpenings({ mode: 'town', lines: goose, seconds: 70 }, ['Hey guys, welcome to my town.', 'In this town, every lie turns into a goose.']);
  assert.equal(ranked[0].now, true);
  assert.equal(ranked.at(-1).text, 'Hey guys, welcome to my town.');
  assert.ok(ranked.at(-1).missing.length);
});

test('what the real Gemma answered: only real other first lines are left', () => {
  const others = (mode, lines, answer) => rankOpenings({ mode, lines, seconds: mode === 'town' ? 70 : 25 }, readOpenings(answer)).filter((o) => !o.now).map((o) => o.text);
  // Asked in the first way, it wrote one line about another rule and then the whole story again.
  assert.deepEqual(others('town', goose, ['In this town, spitting is against the law, and everyone does it.', ...goose.slice(1)].map((l, i) => `${i + 1}. ${l}`).join('\n')), []);
  assert.deepEqual(others('town', goose, `1. In this town, falsehood brings a goose. So nobody lies.
2. In this town, a goose is the price of a lie, so nobody lies.
3. In this town, a goose is the price of a lie.
4. In this town, visitors never expect the geese.`).sort(), ['In this town, a goose is the price of a lie.', 'In this town, falsehood brings a goose.', 'In this town, visitors never expect the geese.']);
  const cat = ['A glass shop hired a cat.', "Biscuit got three vases and one rule: don't push them.", 'At the first house, he lasted four seconds.', 'The second one wore a seat belt. He still pushed it.',
    'So for the last one, he sat on his own paws.', 'Then he pushed it with his nose.', 'But Mrs. Plum clapped, because behind her sat forty cats.', 'Now she orders ten vases a day, so the shop hired another cat.'];
  // A piece of line 2, and two lines that give the ending away.
  assert.deepEqual(others('cartoon', cat, `1. Three vases and one rule: don't push them.
2. One push led to forty furry faces.
3. Mrs. Plum needed a lot of vases.
4. Biscuit should have listened better.`), ['Biscuit should have listened better.']);
  // The marks around what somebody says stay whole when line 2 is cut off.
  const jeep = ["I haven't been on this hill since I was ten.", 'The little red jeep stood right where I had left it.', 'Bill looked up.'];
  assert.deepEqual(others('gaming', jeep, `1. "It's...him." ${jeep[1]}\n2. "Still here?" ${jeep[1]}\n3. "Jeep..." ${jeep[1]}`).sort(), ["It's...him.", 'Jeep...', 'Still here?']);
  // A sentence keeps its own last words, and a story of one line can be asked about as well.
  assert.deepEqual(others('custom', ['The lamp was on.', 'Dad left.'], '1. The lamp was on because Dad left.'), ['The lamp was on because Dad left.']);
  assert.deepEqual(others('custom', ['The lamp was on.'], '1. Somebody left the lamp on.'), ['Somebody left the lamp on.']);
});

test('one point more does not put a new first line above the one that is there', () => {
  const seagull = ["For thirty years, the same seagull stole Henry's sandwich.", 'She came every evening, right when he turned on the light.', 'He made two sandwiches.', 'The bench was empty.', 'He packed his suitcase.', 'The sea was quiet.'];
  const ranked = rankOpenings({ mode: 'cinematic', lines: seagull, seconds: 30 }, ['The suitcase felt unusually heavy.', 'The light always meant dinner.']);
  assert.ok(ranked.some((o) => !o.now && o.points === ranked[0].points + 1), JSON.stringify(ranked));
  assert.equal(ranked[0].now, true);
});

test('how a story is built can be counted, and what somebody likes is learned only from their own words', () => {
  assert.deepEqual(traitsOf({ mode: 'town', lines: goose, seconds: 70 }), { opening: 'something simply happens', pace: 'calm', length: 'short lines', talk: 'the characters talk', end: 'with something from the beginning', last: 'very short' });
  assert.deepEqual(traitsOf({ mode: 'gaming', lines: ['Wait... Gus?', 'You are still here.'], seconds: 8 }), { opening: 'a question', length: 'short lines' }, 'nobody narrates there, and it is only an opening');
  assert.equal(traitsOf({ mode: 'town', lines: [], seconds: 8 }), null);
  // Four with short lines that somebody likes, and four with long ones that they don't.
  const short = ['A cat got a job.', 'It was a bad idea.', 'The vase fell.', 'Nobody clapped.'];
  const long = ['A cat got a job in the very old glass shop at the corner.', 'It was a bad idea because the shop had only one very tall shelf.', 'The first vase fell down before anybody could say good morning to him.', 'Nobody clapped when the owner came back from the station that evening.'];
  const judged = (lines, liked, weight = 1) => ({ liked, weight, traits: traitsOf({ mode: 'cartoon', lines, seconds: 12 }) });
  const all = [...Array(4).fill(judged(short, true)), ...Array(4).fill(judged(long, false))];
  const length = (list) => likedTraits(list).find((t) => t.id === 'length');
  assert.deepEqual([length(all).best, length(all).wish, length(all).says], ['short lines', 'Most lines have six words or fewer.', 'You liked 4 of 4 stories that have short lines, and 0 of 4 that have long lines.']);
  assert.ok(likedTraits(all.slice(1)).every((t) => t.best === null && t.wish === null), 'three are too few');
  assert.equal(length(all.map((v) => ({ ...v, weight: 0.5 }))).best, null, 'four hints say less than four verdicts');
  assert.deepEqual(likedTraits(all.map((v) => ({ ...v, liked: null }))), [], 'nobody said anything, so nothing is learned');
  assert.deepEqual(likedTraits(JSON.parse(JSON.stringify(all))), likedTraits(all), 'it can be kept in a file');
  for (const t of Object.values(TRAITS)) assert.deepEqual(Object.keys(t.said), Object.keys(t.wish));
});

test('two versions are only a fair test when one thing is different', () => {
  const a = { id: 'a', mode: 'town', seconds: 70, lines: goose };
  const dull = { ...a, id: 'b', lines: ['Hey everybody, today I will tell you a story.', ...goose.slice(1)] };
  const one = compareScripts([dull, a]);
  assert.deepEqual([one.fair, one.changed, one.best], [true, ['the opening'], 'a']);
  assert.match(one.why, /rule of the town/);
  assert.equal(compareScripts([a, { ...dull, voice: 'another' }]).fair, false);
  const voice = compareScripts([a, { ...a, id: 'c', voice: 'another' }]);
  assert.deepEqual([voice.fair, voice.best], [true, null]);
  assert.match(voice.why, /only somebody who watches both/);
  assert.equal(compareScripts([a, { ...a, id: 'd' }]).best, null);
});

test('a title is about the story, keeps the ending and does not repeat the cover', () => {
  const look = (title, cover) => checkTitle({ mode: 'town', title, cover, lines: goose }).findings.map((f) => f.text).join(' ');
  assert.equal(look('Never Lie Near a Goose', 'NINE HUNDRED?'), '');
  assert.match(look('The Goose That Knows', 'GOOSE'), /repeats the title/);
  assert.match(look('You won\'t believe this INSANE viral video about my town'), /promises something big.*|A phone shows/);
  assert.match(look('Dinosaurs of the Moon'), /Nothing of the title/);
  const other = checkTitle({ mode: 'town', title: 'My Dad Has a Suitcase', lines: ['In this town, naps are illegal.', 'My dad yawned.', 'So he ran.', 'He hid in a tree.', 'The tree told everybody.', 'Now he owns a suitcase.'] });
  assert.match(other.findings.map((f) => f.text).join(), /gives away the ending: "Suitcase"/);
});

test('pauses that a joke and the last line need are kept', () => {
  const said = [
    { text: 'In this town, naps are illegal.', start: 0, end: 2 }, { text: 'Um, so yeah.', start: 2.1, end: 2.8 },
    { text: 'Kevin has been awake since March.', start: 5, end: 7 }, { text: 'Kevin has been awake since second grade.', start: 7.2, end: 9.5 },
    { text: 'He blinked once.', start: 10.2, end: 11 }, { text: 'Now he lives with the mayor.', start: 12.2, end: 14 },
  ];
  const { cuts, kept, after } = cutList({ mode: 'town', said });
  assert.deepEqual(cuts.map((c) => c.kind), ['filler', 'silence', 'again']);
  assert.deepEqual(kept.map((k) => k.why), ['the moment before a short line', 'the moment before the last line']);
  assert.ok(after < 14);
  assert.equal(cutList({ mode: 'gaming', said }).cuts.some((c) => c.kind === 'silence'), false);
});

test('nothing is said about viewers without a file, and nothing about taste without enough videos', () => {
  const points = Array.from({ length: 20 }, (_, i) => [i * 3, 100 - i * 2 - (i > 9 ? 20 : 0)]);
  assert.equal(readRetention({ points }).ok, false);
  assert.equal(readRetention({ points: points.slice(0, 5), source: 'chart.csv' }).ok, false);
  const read = readRetention({ points, source: 'chart.csv', lines: [{ text: 'The long part.', at: 26 }] });
  assert.deepEqual([read.ok, read.lostInOpening, read.cliffs.length, read.cliffs[0].line], [true, 2, 1, 'The long part.']);
  const tried = (choice, ...said) => said.map((liked) => ({ choice, liked }));
  assert.equal(whatWorked([...tried('law', true, true), ...tried('chore', false)]).best, null);
  assert.equal(whatWorked([...tried('law', true, true, true, true, true), ...tried('chore', false, false, false, false, false)]).best, 'law');
  const { found, tooFew } = aboveUsual([...[2, 4, 4, 8].map((value, i) => ({ id: i, mode: 'town', value })), { id: 9, mode: 'pov', value: 9 }]);
  assert.deepEqual([found[0].id, found[0].times, tooFew[0].mode], [3, 2, 'pov']);
});

test('the original tools of the skill answer without Claude', async () => {
  const [low, high] = [await packHooks(['Hey guys, welcome back to my channel, today is an amazing video.']), await packHooks(['You lose 3 hours a day before you even start. Here is why nobody tells you.'])];
  assert.ok(low[0].verdict < high[0].verdict);
  assert.ok((await packTitle('Never Lie Near a Goose', 'GOOSE')).issues.some(([kind]) => kind === 'duplicate'));
  assert.deepEqual((await packCuts([{ text: 'Naps are illegal here.', start: 0, end: 2 }, { text: 'um', start: 5, end: 6 }])).cuts.map((c) => c.kind), ['DEAD', 'FILLER']);
  const chart = await packRetention(`second,percent\n${Array.from({ length: 20 }, (_, i) => `${i * 5},${100 - i * 3}`).join('\n')}`, 70);
  assert.equal(chart.points, 20);
  assert.equal(await packTitle(''), null);
});

test('the skills are installed word for word, each with its license', () => {
  for (const name of ['yt-script', 'yt-package', 'yt-edit', 'yt-retention']) {
    const dir = new URL(`../.claude/skills/${name}/`, import.meta.url);
    assert.match(fs.readFileSync(new URL('SKILL.md', dir), 'utf8'), new RegExp(`^---\\nname: ${name}\\n`));
    assert.match(fs.readFileSync(new URL('LICENSE', dir), 'utf8'), /MIT License[\s\S]*Jake Schincariol/);
  }
  // Nothing in src/story opens a file or goes online.
  const dir = new URL('../src/story/', import.meta.url);
  for (const f of fs.readdirSync(dir)) assert.doesNotMatch(fs.readFileSync(new URL(f, dir), 'utf8'), /node:|fetch\(|process\./, f);
});

test('the page can check a script and ask the free writer for other openings', async (t) => {
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => server.close());
  const post = async (url, body) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  const script = { mode: 'town', text: goose.join('\n'), seconds: 70, title: 'Never Lie Near a Goose', cover: 'GOOSE' };
  const { body } = await post('/api/script', script);
  assert.equal(body.check.stop, false);
  assert.equal(body.lines.length, goose.length);
  assert.match(body.title.findings[0].text, /repeats/);
  assert.equal(typeof body.pack.hook.verdict, 'number');
  const { body: { openings } } = await post('/api/script/openings', script);
  assert.equal(openings.length, 4);
  assert.match(openings.at(-1).text, /Hey guys/);
  assert.match(tools.asked()[0], /You write the first line/);
  assert.equal((await post('/api/script', { ...script, text: '' })).status, 400);
  assert.equal((await post('/api/script', { ...script, mode: 'constructor' })).status, 400);
});
