// A video from an idea to a checked result, without anybody in between. Stand-ins write, paint and film. Everything else is the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { madeAll, sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
process.env.NOSTALGIA_PILOT_MS = '20';
process.env.NOSTALGIA_PILOT_MINUTE_MS = '10';
const IDEAS = ['A snail enters a race because the prize is a house, and he already carries one on his back.', 'A moth is the new keeper of a lighthouse, but he only ever looks at the lamp.', 'A goose has to guard a bakery all night, although she can smell nothing else than bread.', 'Mario races a snail through the old town before the sun goes down.', 'An adventure about friendship and the power of dreams in a magical world.'];
const LINES = ['Nobody had told Otto that the race ended four hours ago.', 'Otto only wants to cross one finish line, just once.', 'But the broom man is already rolling up the finish line.', 'So Otto holds on to the ribbon and gets rolled up with it.', 'He lets go, crashes into the prizes and wears the gold cup.', 'The whole crowd wants its cup back, and starts to chase him.', 'The broom man rolls the finish line out again to stop them.', 'Otto crosses it first, backwards, and the winner calls it a tie.'];
const snail = (lines = LINES, more = {}) => JSON.stringify({
  title: 'The Last Runner', who: ['Otto = a tiny green snail with a cracked yellow shell and a blue headband'], ideas: IDEAS, likes: ['moth'],
  plan: { Want: 'to cross one finish line, just once', Obstacle: 'a broom man rolls up the finish line', Worse: 'he crashes into the prizes and wears the gold cup', Turn: 'the crowd chases its cup, so the race goes on', Ending: 'Otto crosses the line first, backwards' },
  places: [{ name: 'the finish line', looks: 'a grassy hill with a white line across the path, two wooden posts and orange evening light' }],
  shots: lines.map((line, n) => ({ line, picture: `Otto sits on the hill, view ${n}.`, motion: `Otto stretches his neck, ${n}.`, scene: { who: ['Otto'], things: n ? [] : [{ what: 'a flag', where: 'on the left' }], size: ['wide', 'close', 'medium'][n % 3] }, say: ['curious', 'worried', 'fast', 'deadpan'][n % 4] })), ...more,
});
const tools = fakeTools(dir, snail());
const comfy = await fakeComfy(dir);
const { getProject, listProjects, saveProject } = await import('../src/storage.js');
const { all, one } = await import('../src/autopilot/db.js');
const { addJob, answer, describeEngine, quiet, stopJob, turnOn } = await import('../src/autopilot/engine.js');
const { changeSettings, pretend, settings, whyNotHere } = await import('../src/autopilot/guard.js');
const { finishedIdeas, finishedTurn, ideasPrompt, needsMany, ownIdeas, OWN_IDEAS, rankIdeas, readIdeas, whyNotIdea } = await import('../src/autopilot/ideas.js');
const { draw, SPARKS } = await import('../src/autopilot/sparks.js');
const { kindOf } = await import('../src/living.js');
const { newLines, nextVideo, whyNotStory } = await import('../src/autopilot/making.js');
const { onlyBeginning, putRestBack } = await import('../src/beginning.js');
const { describeTeam, TEAM } = await import('../src/autopilot/team.js');
await import('../src/autopilot/index.js'); // says what comes next when nothing waits
const { inspectionOf } = await import('../src/inspect/index.js');
pretend({ free: 500 * 2 ** 30, plugged: true, pressure: 'normal' });
const { length: before } = await madeAll('cartoon');
test.after(() => comfy.close());
const job = async (id, states = ['done', 'failed', 'stopped', 'paused', 'asking']) => { for (;;) { const j = one('SELECT * FROM jobs WHERE id = ?', id); if (states.includes(j.state)) { await quiet(); return j; } await new Promise((r) => { setTimeout(r, 20); }); } };
const told = (id) => all('SELECT text FROM events WHERE job = ? ORDER BY id', id).map((e) => e.text);
const until = async (what) => { const end = Date.now() + 240000; while (!what()) { assert.ok(Date.now() < end, 'it stands still'); await new Promise((r) => { setTimeout(r, 10); }); } };
const otto = { who: 'snail', looks: 'green, yellow shell', where: 'middle', size: 'large' };

test('ideas that can not be filmed, were made before or belong to somebody else are left out, and the rest is compared in both orders', async () => {
  const { good, bad } = readIdeas(IDEAS.map((t, i) => `${i + 1}. **${t}**`).join('\n'), { mode: 'cartoon', known: ['A goose has to guard a bakery all night'] });
  assert.deepEqual(good.map((g) => g.text), IDEAS.slice(0, 2));
  assert.deepEqual(bad.map((b) => b.why), ['There is a video like this already.', 'It uses a name that belongs to somebody else.', 'It is a theme, and nothing that a camera could show.']);
  assert.deepEqual(readIdeas('1. The moon is on strike.', { mode: 'town' }).bad.map((b) => b.why), ['It says too little.']);
  assert.deepEqual(readIdeas('1. A goose is the mayor and nobody may mention it.', { mode: 'town' }).bad.map((b) => b.why), ['It is no rule of the town.']);
  // Whoever is read first is liked best by somebody who doesn't really know. That is a draw, and what counts then is what the sentence says.
  const list = good.map((g, i) => ({ ...g, points: i }));
  const first = await rankIdeas(list, async () => '1');
  assert.deepEqual(first.map((i) => i.won), [0.5, 0.5]);
  assert.equal(first[0].text, IDEAS[1]);
  const sure = await rankIdeas(list, async ({ user }) => (user.indexOf('snail') < user.indexOf('moth') ? '1' : '2'));
  assert.deepEqual([sure[0].text, sure[0].won, sure[0].of], [IDEAS[0], 1, 1]);
  // Once somebody has counted that it can't tell them apart, it isn't asked any more.
  const blind = await rankIdeas(list, async () => { throw new Error('nobody asks'); }, { counted: { idea: { right: 5, of: 11 } } });
  assert.deepEqual([blind[0].text, blind[0].of], [IDEAS[1], 0]);
  // Those that came with the app are used one after the other.
  const [one1] = ownIdeas('pov');
  assert.ok(!ownIdeas('pov', [one1.text]).some((i) => i.text === one1.text));
  assert.ok(ownIdeas('town').every((i) => /^In this town, /.test(i.text)));
  assert.deepEqual([ownIdeas('pov', OWN_IDEAS.pov).length, ownIdeas('pov', OWN_IDEAS.pov, { again: false }).length], [5, 0], 'after all of them it starts over, when there is nothing else');
  // Two of them always take part, however many the writer had.
  const many = await rankIdeas([...Array.from({ length: 6 }, (_, i) => ({ text: `Idea ${i}`, points: 3, by: 'gemma' })), ...ownIdeas('cartoon', [], { count: 2 })], async () => '1');
  assert.deepEqual([many.length, many.filter((i) => i.of).length, many.filter((i) => i.of && i.by === 'app').length], [8, 5, 2]);
  for (const [mode, own] of Object.entries(OWN_IDEAS)) assert.deepEqual(own.filter((t) => whyNotIdea(t, { mode, known: own.filter((o) => o !== t) })), [], `nothing in the app's own list for ${mode} would be left out`);
});

test('an idea that needs a whole group in the picture waits behind the others, because groups are hard to paint', async () => {
  const many = ['A parrot has to conduct an orchestra before noon.', 'A badger leads a marching band, and his drum is broken.', 'A snail has to carry seven sleeping cats home.', 'A clown must calm down a crowd of angry children.', 'A postman has to teach six geese to ring a bell.'];
  const few = ['An octopus has to play all the instruments of the town band alone.', 'A snowman has to deliver a hot pizza before noon.', 'A crab has seven letters to deliver, and only one bag.', 'My brother and I had one pair of skates.'];
  assert.deepEqual([many.filter((t) => !needsMany(t, 'cartoon')), few.filter((t) => needsMany(t, 'cartoon')), needsMany(many[0], 'town')], [[], [], false], 'in the town a crowd is drawn as well as one figure');
  for (const [mode, own] of Object.entries(OWN_IDEAS)) assert.deepEqual(own.filter((t) => needsMany(t, mode)), []);
  const { good } = readIdeas([...many.slice(0, 4), ...few.slice(0, 3)].map((t, i) => `${i + 1}. ${t}`).join('\n'), { mode: 'cartoon' });
  const ranked = await rankIdeas(good, async () => '1');
  assert.deepEqual([ranked.length, ranked.slice(0, 3).some((i) => i.many), ranked.slice(3).every((i) => i.many)], [7, false, true]);
  // Ideas in two sentences, and Gemma puts the second one on the next line.
  const two = readIdeas('Here are two ideas:\n1. A cleaner finds a warm cup in a closed cinema.\n   Now she has to find out who was here, before the first guest comes.\n2. A postman finds his own letter in a box by the sea. He has to answer it today.\n\nI hope you like them!', { mode: 'cinematic' }).good;
  assert.deepEqual(two.map((i) => i.text), ['A cleaner finds a warm cup in a closed cinema. Now she has to find out who was here, before the first guest comes.', 'A postman finds his own letter in a box by the sea. He has to answer it today.']);
  assert.equal((await rankIdeas(good.slice(0, 4), null)).length, 4, 'when there is nothing else, one of them is made all the same');
  assert.ok(/never a whole group/.test(ideasPrompt('pov').system) && !/whole group/.test(ideasPrompt('town').system));
});

test('the app draws a few words for every new idea, and the writer is asked behind them', () => {
  for (const mode of ['cartoon', 'cinematic', 'pov', 'town']) {
    const given = draw(mode, 6);
    assert.equal(new Set(given).size, 6, mode);
    const { system, user } = ideasPrompt(mode, { given });
    assert.ok(given.every((g) => user.includes(g)) && !given.some((g) => system.includes(g)));
    // The real Gemma goes on with whatever it reads last. After a list it would write more of the list.
    assert.match(user, /6\. [^\n]+\n\nNow write (one sentence|two sentences on one line) for each of these, numbered from 1 to 6, and nothing else\.$/);
    assert.match(ideasPrompt(mode, { wish: 'animals in the 90s' }).user, /asked for this: animals in the 90s\nEvery idea has to fit this wish.*\n\nNow write 6 ideas/);
  }
  assert.deepEqual(SPARKS.cartoon.one.filter((hero) => !kindOf(hero)), [], 'the eyes of the app know every hero');
  assert.deepEqual(draw('pov', 2, { random: () => 0 }), ['my grandmother, a jar of buttons', 'my grandfather, a torch']);
  // Whatever an earlier video was about does not come again, as long as there is enough else.
  const known = SPARKS.cartoon.one.slice(0, -6).map((hero) => `Nobody had told ${hero} that the shop was closed.`);
  assert.deepEqual(new Set(draw('cartoon', 6, { known })), new Set(SPARKS.cartoon.one.slice(-6)));
  assert.equal(draw('cartoon', 6, { known: SPARKS.cartoon.one }).length, 6);
});

test('lines that the story has already are no other first or last lines', () => {
  const story = ['A glass shop hired a cat.', 'Biscuit got three vases and one rule: don\'t push them.', 'At the first house, he lasted four seconds.'];
  assert.deepEqual(newLines(['He really loved pushing vases. Biscuit got three vases and one rule: don\'t push them.', 'biscuit got three vases and one rule: don\'t push them', 'At the first house, he lasted four seconds. Now the shop sells rugs.', 'Now the shop sells rugs.', 'A glass shop hired a cat.'], story),
    ['He really loved pushing vases.', 'Now the shop sells rugs.']);
});

let made;
test('the Autopilot thinks up an idea, writes, paints, films, checks and sums it up alone, and stays inside of its limits', async () => {
  tools.setEyes(Array(8).fill({ living: [otto], things: ['yes'] }));
  changeSettings({ mode: 'internal', only: 'all', makes: ['cartoon'], daily: 1 });
  turnOn(true);
  await until(() => one("SELECT id FROM jobs WHERE state IN ('done', 'failed')"));
  await quiet();
  made = one('SELECT * FROM jobs');
  assert.equal(made.state, 'done', `${made.error} ${told(made.id).join(' | ')}`);
  const p = getProject(made.project);
  assert.deepEqual([p.idea, p.title, p.from, p.mode], [IDEAS[1], 'The Last Runner', 'autopilot', 'cartoon'], 'Gemma likes the moth best');
  // A test of eight seconds, and the rest of the story waits.
  assert.deepEqual([p.scenes.length, p.later.length > 0, p.scenes.reduce((n, s) => n + s.durationSec, 0) <= 12], [2, true, true]);
  assert.ok(p.exports[0].film && made.result.file === p.exports[0].file);
  const row = inspectionOf(made.result.inspection);
  assert.deepEqual([made.result.percent, made.result.band, row.percent], [row.report.score.percent, row.band, null], 'too little could be checked for a number that counts');
  assert.equal(p.verdict, undefined);
  assert.ok(!Object.values(p.review ?? {}).some((r) => r.state === 'kept'), 'nobody has kept anything');
  // Nothing that costs anything was asked, and the day is over after one.
  assert.deepEqual({ ...one('SELECT sum(dollars) AS dollars, sum(credits) AS credits FROM usage') }, { dollars: 0, credits: 0 });
  await new Promise((r) => { setTimeout(r, 120); });
  assert.equal(all('SELECT id FROM jobs').length, 1);
  assert.deepEqual(all('SELECT name, state FROM steps WHERE job = ?', made.id).filter((s) => s.state !== 'done').map((s) => s.name), []);
  turnOn(false);
});

test('thirteen roles, and each of them says what it did and where its mistakes go back to', () => {
  assert.equal(TEAM.length, 13);
  const p = getProject(made.project);
  const steps = Object.fromEntries(all('SELECT name, state FROM steps WHERE job = ?', made.id).map((s) => [s.name, s.state]));
  const row = structuredClone(inspectionOf(made.result.inspection));
  row.report.findings.twice = { id: 'twice', name: 'Somebody is there twice', state: 'found', items: [{ text: 'It sees two of Otto.', n: 2 }] };
  const team = describeTeam(p, { row, steps });
  assert.ok(team.every((r) => r.name && r.gets && r.gives && ['done', 'wrong'].includes(r.state)), JSON.stringify(team.map((r) => [r.id, r.state])));
  const keeper = team.find((r) => r.id === 'characters');
  assert.deepEqual([keeper.state, keeper.problems.at(-1)], ['wrong', { text: 'Somebody is there twice: It sees two of Otto.', at: 2, back: 'pictures' }]);
  assert.ok(describeTeam(p, { steps: { story: 'working' } }).find((r) => r.id === 'writer').state === 'working');
});

test('a story that does not hold up is written again with what is wrong, and after three the next idea gets its turn', async () => {
  const short = Array.from({ length: 8 }, (_, i) => ['Otto runs.', 'He falls.', 'He stops.'][i % 3]);
  tools.setAnswer(snail(short));
  tools.asked();
  const id = addJob({ kind: 'video', title: 'New', wants: { mode: 'cartoon' } });
  await until(() => told(id).some((t) => /^Story 3 does not hold up/.test(t)));
  tools.setAnswer(snail());
  const j = await job(id);
  assert.equal(j.state, 'done', j.error);
  const texts = told(id);
  assert.ok(texts.some((t) => /^Back to "Find an idea"/.test(t)), texts.join('\n'));
  assert.deepEqual(j.wants.used.length, 2);
  assert.notEqual(j.wants.used[0], j.wants.used[1]);
  assert.equal(getProject(j.project).idea, j.wants.used[1]);
  assert.equal(listProjects().length, before + 2, 'no empty video is left behind');
  const wishes = tools.asked().filter((q) => /Write a plan, and then|plan, and then/.test(q));
  assert.ok(wishes.length > 3);
});

test('a writer that falls over is asked again after a while, and no story is blamed for it', async () => {
  tools.fallOver(2);
  const idea = 'A snail wants to cross one finish line, just once.';
  const id = addJob({ kind: 'video', title: idea, wants: { mode: 'cartoon', idea } });
  await until(() => one("SELECT tries FROM steps WHERE job = ? AND name = 'story'", id)?.tries > 0);
  const j = await job(id);
  assert.equal(j.state, 'done', j.error);
  assert.ok(told(id).some((t) => /could not be written, because the AI writer stopped: MemoryError: not enough memory\. It tries again/.test(t)), told(id).join('\n'));
  assert.ok(!told(id).some((t) => /does not hold up/.test(t)));
});

test('what this Mac is missing is said before anything begins', async () => {
  assert.equal(await whyNotHere('cartoon'), null);
  const { NOSTALGIA_LOCAL_DIR: local } = process.env;
  process.env.NOSTALGIA_LOCAL_DIR = `${dir}/empty`;
  try {
    assert.equal(await whyNotHere('cartoon'), 'This can\'t be made yet. Missing on this Mac: the AI writer (Gemma 3).'); // the stand-in for ComfyUI is at another address, which has its own models
    assert.equal(await whyNotHere('cartoon', { written: true }), null);
    changeSettings({ mode: 'internal', daily: 9 });
    turnOn(true);
    await until(() => describeEngine().waiting?.what === 'tools');
    assert.match(describeEngine().waiting.text, /Missing on this Mac: the AI writer/);
    turnOn(false);
  } finally { process.env.NOSTALGIA_LOCAL_DIR = local; }
});

test('what was counted sends a story back, an impression does not', () => {
  const p = getProject(made.project);
  const whole = { ...p, scenes: [...p.scenes, ...p.later] };
  assert.deepEqual(whyNotStory(whole), []);
  assert.match(whyNotStory({ ...whole, scenes: whole.scenes.map((s) => ({ ...s, narration: 'Otto runs.' })) })[0], /^Only 16 words for 27 seconds/);
  assert.deepEqual(whyNotStory(whole, { short: true, faults: ['No plot.'] }), ['No plot.']);
  assert.deepEqual(whyNotStory({ ...whole, scenes: [] }), ['Nothing was written.']);
  // A quick video is cut to the voice, so a test of eight seconds has as many scenes as somebody can tell in that time.
  const later = structuredClone(whole);
  const say = (words) => { for (const s of later.scenes) Object.assign(s, { narration: Array(words).fill('word').join(' '), durationSec: 4 }); };
  say(6);
  onlyBeginning(later, 8);
  assert.equal(later.scenes.length, 3);
  putRestBack(later);
  say(11);
  onlyBeginning(later, 8);
  assert.equal(later.scenes.length, 2);
  putRestBack(later);
  const calm = { ...later, options: { ...later.options, pace: 'calm' } };
  onlyBeginning(calm, 8);
  assert.equal(calm.scenes.length, 2, 'where the pictures lead, their length counts');
  const short = { ...later, scenes: later.scenes.slice(0, 2) };
  onlyBeginning(short, 8);
  assert.deepEqual([short.scenes.length, short.later], [2, undefined], 'a story that is not longer stays whole');
  assert.deepEqual(later.scenes.map((s) => s.id), whole.scenes.map((s) => s.id));
  assert.throws(() => putRestBack(later), /whole already/);
});

test('in Copilot mode it waits for a yes after the idea, the story and the pictures', async () => {
  changeSettings({ mode: 'copilot' });
  comfy.log.length = 0;
  const id = addJob({ kind: 'video', title: 'New', wants: { mode: 'cartoon' } });
  let j = await job(id);
  assert.deepEqual([j.state, j.step], ['asking', 'idea-ok']);
  // Another one of the list is chosen.
  const { ideas } = one("SELECT gave FROM steps WHERE job = ? AND name = 'ideas'", id).gave;
  answer(id, { yes: true, pick: ideas[1].text });
  j = await job(id);
  assert.deepEqual([j.state, j.step, getProject(j.project).idea], ['asking', 'story-ok', ideas[1].text]);
  assert.equal(comfy.log.length, 0, 'nothing is painted before somebody has read the story');
  answer(id, { yes: false, words: 'He should be prouder.' });
  tools.asked();
  j = await job(id);
  assert.deepEqual([j.state, j.step], ['asking', 'story-ok']);
  assert.ok(tools.asked().some((q) => q.includes('He should be prouder.')));
  answer(id, { yes: true });
  j = await job(id);
  assert.deepEqual([j.state, j.step], ['asking', 'pictures-ok']);
  const filmed = () => comfy.log.filter((flow) => Object.values(flow).some((n) => n.inputs.num_frames)).length;
  assert.deepEqual([comfy.log.length > 0, filmed(), getProject(j.project).exports.map((x) => x.preview)], [true, 0, [true]], 'the pictures and a quick preview of them, and nothing is filmed');
  answer(id, { yes: true });
  j = await job(id);
  assert.equal(j.state, 'done', j.error);
  const [film] = getProject(j.project).exports;
  assert.deepEqual([film.film, film.preview ?? false, filmed() > 0], [true, false, true]);
  assert.equal(nextVideo(settings()).wants.mode, 'cartoon');
});

test('the rest of the story is made when somebody asks for the whole video', async () => {
  changeSettings({ mode: 'manual' });
  const before = getProject(made.project);
  const j = await job(addJob({ kind: 'whole', title: before.title, project: before.id }));
  assert.equal(j.state, 'done', j.error);
  const now = getProject(before.id);
  assert.deepEqual([now.scenes.length, now.later], [before.scenes.length + before.later.length, undefined]);
  assert.deepEqual(now.scenes.slice(0, 2).map((s) => now.media[s.id].clip), before.scenes.map((s) => before.media[s.id].clip), 'what was there is not made again');
  assert.ok(now.exports[0].durationSec > before.exports[0].durationSec + 4);
});

test('every second video is a story that is finished already, in the look that its idea names, and nobody has to write it', async () => {
  const [first, second] = finishedIdeas('pov').map((i) => i.text);
  const other = 'My uncle hid a goose in the bathtub.';
  assert.deepEqual([[], [first], [first, other], [first, first, second, other]].map((known) => finishedTurn('pov', known)), [true, false, true, false]);
  assert.deepEqual([finishedIdeas('pov', [first])[0].text, Object.keys(OWN_IDEAS).filter((mode) => finishedIdeas(mode).length < 5)], [second, ['scenes']], 'only for somebody\'s own characters nobody can have written a story before');
  const upTo = async (step, wants) => {
    tools.asked();
    const id = addJob({ kind: 'video', title: 'New', wants: { mode: 'cinematic', ...wants } });
    await until(() => ['done', 'failed'].includes(one('SELECT state FROM steps WHERE job = ? AND name = ?', id, step)?.state));
    stopJob(id);
    await quiet();
    return { p: getProject(one('SELECT project FROM jobs WHERE id = ?', id).project ?? ''), gave: one('SELECT gave FROM steps WHERE job = ? AND name = ?', id, 'ideas').gave, asked: tools.asked() };
  };
  const [toys] = finishedIdeas('cinematic');
  const { p, gave, asked } = await upTo('story');
  assert.deepEqual([gave.idea, p.idea, p.options.look, p.script?.by, p.scenes.length + p.later.length], [toys.text, toys.text, 'film3d', 'app', 6]);
  assert.match(gave.why, /^Its story is finished already\./);
  assert.ok(gave.ideas.length > 3 && !asked.some((q) => /Write the plan, and then/.test(q)), 'the other ideas are there to choose from, and no story was written');
  // The next one is thought up here, and so is every one that somebody has a wish for.
  const own = (i) => !finishedIdeas('cinematic').some(({ text }) => text === i);
  assert.ok(own((await upTo('ideas')).gave.idea));
  saveProject({ ...p, idea: other });
  assert.ok(own((await upTo('ideas', { wish: 'something with a train' })).gave.idea));
});
