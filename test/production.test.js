// The ten stages of a planned video: what goes in, what comes out, and what every check finds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
const tools = fakeTools(dir, 'no');
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { STAGES, inspect } = await import('../src/production/index.js');
const { exampleFor } = await import('../src/production/examples.js');
const { default: director, readPerson } = await import('../src/production/director.js');
const { default: screenwriter, bestOf, checkListener, listenerPrompt, readListener, readScript, storyPrompt } = await import('../src/production/screenwriter.js');
const { default: planner, boardPrompt, cleanPlan, endToday, pictureOf, readBoard } = await import('../src/production/planner.js');
const { directionFor, DIRECTIONS, JOBS, jobsFor, shapeFor, SHAPES } = await import('../src/production/direction.js');
const { jumpsInTime, toldWhen } = await import('../src/production/tense.js');
const { directionOf, startIn, writerBrief } = await import('../src/modes.js');
const { planVideo } = await import('../src/production/produce.js');
const { default: consistency } = await import('../src/production/consistency.js');
const { default: camera, cleanMove, cleanSize, direct, inJerks, inTodaysWords, movedItself, movesInTheEdit, ranAway, standStill } = await import('../src/production/camera.js');
const { default: animation, motionOf } = await import('../src/production/animation.js');
const { default: continuity, carryOn, ledger } = await import('../src/production/continuity.js');
const { default: editor, lengthFor } = await import('../src/production/editor.js');
const { objectsOf } = await import('../src/answers.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); comfy.close(); });
const call = async (method, url, body) => (await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })).json();
async function made(body) {
  const { id } = await call('POST', '/api/projects', body);
  for (;;) {
    const run = (await call('GET', '/api/status')).runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) return { run, p: await call('GET', `/api/projects/${id}`) };
    await new Promise((r) => setTimeout(r, 25));
  }
}
const told = (found) => found.map((f) => f.text).join('\n');
const limits = { least: 6, most: 12, silent: false, firstPerson: false };
const plan = (more) => cleanPlan({ job: 'try', place: 'the shop', who: ['Otto'], things: [], start: 'Otto sits on the counter.', action: 'Otto pushes a cup.', end: 'The cup lies on the floor.', size: 'medium', camera: 'still', ...more });

test('there are ten stages, and each says what goes in and what comes out', () => {
  assert.deepEqual(STAGES.map((s) => s.name), ['Creative director', 'Screenwriter', 'Storyboard planner', 'Character and place keeper', 'Cinematography director', 'Animation director', 'Video editor', 'Sound and narration director', 'Continuity supervisor', 'Final quality control']);
  for (const s of STAGES) {
    assert.ok(s.gets && s.gives && s.id, s.name);
    for (const step of ['input', 'output', 'check']) assert.equal(typeof s[step], 'function', `${s.name} ${step}`);
  }
});

test('the finished examples pass the checks that new stories have to pass', () => {
  const mine = ['always', 'dare'];
  for (const [how, firstPerson] of [...Object.keys(SHAPES).map((shape) => [{ shape }, mine.includes(shape)]), [{ shape: 'plan', remembers: true, firstPerson: true }, true]]) {
    const { idea, answer } = exampleFor(how);
    const story = readScript(answer, 8, how.shape);
    assert.equal(told(director.check({ idea, firstPerson }, story)), '', idea);
    assert.equal(told(screenwriter.check({ idea, story, count: 8, ...limits, firstPerson, remembers: how.remembers }, story.lines)), '', idea);
    assert.ok(Object.keys(SHAPES[how.shape].parts).every((part) => story[part]), how.shape);
  }
});

test('in a plan that goes wrong the last lines are always the lowest point, the turn and the ending', () => {
  assert.deepEqual(jobsFor(1), ['hook']);
  assert.deepEqual(jobsFor(4), ['hook', 'obstacle', 'turn', 'ending']);
  assert.deepEqual(jobsFor(8), ['hook', 'want', 'obstacle', 'worse', 'try', 'worse', 'turn', 'ending']);
  for (let n = 6; n < 20; n += 1) assert.deepEqual([jobsFor(n).length, ...jobsFor(n).slice(-3)], [n, 'worse', 'turn', 'ending']);
});

test('every way to build a story has room for any number of lines, and each of them has a job', () => {
  for (const [id, shape] of Object.entries(SHAPES)) {
    for (let n = 1; n < 25; n += 1) {
      const jobs = jobsFor(n, shape);
      assert.equal(jobs.length, n, `${id} ${n}`);
      assert.ok(jobs.every((j) => JOBS[j]), `${id} ${n}`);
      assert.deepEqual([jobs[0], n > 1 && jobs.at(-1)], ['hook', n > 1 && 'ending'], `${id} ${n}`);
    }
    assert.ok(Object.keys(shape.heard).every((part) => shape.parts[part]), id);
  }
});

test('every kind of video has its own ways to tell, its own camera, voice and cuts', () => {
  const own = ['cartoon', 'cinematic', 'pov'].map((base) => directionFor({ base }));
  for (const what of ['shapes', 'lines', 'say', 'film', 'moves', 'edit']) assert.equal(new Set(own.map((d) => JSON.stringify(d[what]))).size, 3, what);
  assert.deepEqual(directionFor({ base: 'custom', firstPerson: true }).shapes, DIRECTIONS.pov.shapes, 'a free video through somebody\'s eyes is told like a memory');
  assert.equal(directionFor({ base: 'custom', quick: true }).edit, DIRECTIONS.cartoon.edit);
  // What is directed somewhere else gets nothing from here.
  const start = (mode, more) => directionOf(startIn({ mode, ...more }));
  assert.deepEqual([start('town'), start('gaming'), start('scenes'), start('cartoon', { options: { kind: 'star' } })], [null, null, null, null]);
  assert.equal(start('cinematic'), DIRECTIONS.cinematic);
  assert.equal(directionOf({ options: { kind: 'memory', look: 'film' } }), null, 'nor a video from before the modes');
});

test('the idea decides how a story is built, and two in a row are not built alike', () => {
  const [cartoon, cinematic, pov] = ['cartoon', 'cinematic', 'pov'].map((base) => directionFor({ base }));
  assert.equal(shapeFor('A penguin has his first day as a lifeguard', cartoon), 'three');
  assert.equal(shapeFor('A duck thinks that a statue is the king', cartoon), 'mistake');
  assert.equal(shapeFor('An old lighthouse keeper turns on the light one last time', cinematic), 'last');
  assert.equal(shapeFor('Why the piano plays at night', cinematic), 'question');
  assert.equal(shapeFor('Every summer at my grandmother\'s lake', pov), 'always');
  assert.equal(shapeFor('My cousin dared me to climb the water tower', pov), 'dare');
  // Nothing in the idea asks for one of them, so the one that was not used for longest is next.
  const idea = 'A snail and a pancake';
  assert.deepEqual([[], ['plan'], ['mistake', 'plan'], ['three', 'mistake', 'plan'], ['plan', 'three', 'mistake', 'plan']].map((used) => shapeFor(idea, cartoon, { used })), ['plan', 'mistake', 'three', 'plan', 'mistake']);
  // Whoever asks for a new story gets another one, also when the idea fits only the old one.
  assert.notEqual(shapeFor('A penguin has his first day as a lifeguard', cartoon, { not: 'three' }), 'three');
});

test('the question for a story offers a few names, for every idea other ones', () => {
  const offered = (idea, mode = 'cartoon', assets = []) => {
    const { options, setup } = startIn({ mode });
    const { system } = storyPrompt({ idea, count: 8, firstPerson: options.firstPerson, brief: writerBrief(setup, options, assets) });
    return /Write a name, for example (\w+), (\w+), (\w+) or (\w+), then "="/.exec(system)?.slice(1) ?? [];
  };
  const [cat, robot] = ['My cat steals teeth', 'A robot bakes bread'].map((idea) => offered(idea));
  assert.deepEqual([new Set(cat).size, cat, cat.filter((n) => robot.includes(n))], [4, offered('My cat steals teeth'), []]);
  assert.equal(offered('My cat steals teeth', 'cinematic').filter((n) => cat.includes(n)).length, 0, 'a quiet film has other names');
  // Whoever takes a name from the example in the question gets the story back, so none of those may be offered.
  const taken = Object.keys(SHAPES).flatMap((shape) => [...exampleFor({ shape }).answer.matchAll(/^(?:Who|Also): (\w+)/gm)].map(([, n]) => n));
  for (let i = 0; i < 300; i += 1) for (const mode of ['cartoon', 'cinematic']) assert.deepEqual(offered(`idea ${i}`, mode).filter((n) => taken.includes(n)), []);
  assert.deepEqual(offered('My cat steals teeth', 'pov'), [], 'a memory is about my brother, or somebody whom only the writer knows');
  assert.deepEqual(offered('My cat steals teeth', 'cartoon', [{ kind: 'character', name: 'Mimi', description: 'a white cat' }]), [], 'somebody has chosen who is in it');
});

test('the writer and the storyboard artist hear only what counts for this kind of video', () => {
  const asked = (mode, shape) => {
    const { options, setup } = startIn({ mode });
    const brief = writerBrief(setup, { ...options, narrator: false });
    const story = readScript(exampleFor({ shape }).answer, 8, shape);
    return { brief, write: storyPrompt({ idea: 'x', count: 8, firstPerson: options.firstPerson, brief, shape }).system, plan: boardPrompt({ story, brief, firstPerson: options.firstPerson, style: 'x' }).system, listen: listenerPrompt(story.lines, story).system };
  };
  const [cartoon, cinematic, pov] = [asked('cartoon', 'mistake'), asked('cinematic', 'last'), asked('pov', 'dare')];
  assert.match(cartoon.write, /Lines 4 to 5 are what they do because they believe it[\s\S]*never explain a joke[\s\S]*with a straight face/);
  assert.match(cinematic.write, /Line 2 says why this is the last time[\s\S]*One object goes through the whole story/);
  assert.match(pov.write, /says why nobody had done it before[\s\S]*"I" and "we"/);
  assert.doesNotMatch(cinematic.write, /explain a joke|Obstacle/);
  assert.match(cartoon.plan, /stands still for a joke/);
  assert.match(pov.plan, /height of a child/);
  assert.doesNotMatch(pov.plan, /"follow"/);
  assert.match(cinematic.plan, /"pull back"[\s\S]*moves slowly and only for a reason/);
  assert.match(cartoon.listen, /Mistake: what do they get wrong\?/);
  assert.ok(cinematic.brief.most < pov.brief.most, 'a film needs fewer words than a memory');
});

test('the camera of a cartoon stands still for the joke, a film ends by leaving somebody alone, and a head never flies', () => {
  const scenes = (camera) => jobsFor(8).map((job, i) => plan({ job, size: ['wide', 'medium', 'close'][i % 3], place: `place ${i}`, camera, why: 'to see it' }));
  const moving = (list) => list.filter((s) => s.camera !== 'still').length;
  const cartoon = direct(scenes('push in'), DIRECTIONS.cartoon);
  assert.deepEqual([moving(cartoon), cartoon[0].size, cartoon.at(-1).camera], [3, 'medium', 'still']);
  assert.ok(cartoon.filter((s) => s.camera !== 'still').every((s) => ['hook', 'worse', 'turn'].includes(s.job)), 'where it says the most');
  const film = direct(scenes('still'), DIRECTIONS.cinematic);
  assert.deepEqual([film[0].size, film.at(-1).camera], ['wide', 'pull back']);
  assert.deepEqual(new Set(direct(scenes('follow'), DIRECTIONS.pov).map((s) => s.camera)), new Set(['push in', 'still']));
  for (const [kind, list] of [['cartoon', cartoon], ['cinematic', film]]) assert.equal(told(camera.check({ scenes: list, direction: DIRECTIONS[kind] }, list)), '', kind);
  assert.match(told(camera.check({ scenes: [plan({ camera: 'follow', why: 'to run with him' })], direction: DIRECTIONS.pov }, [plan({ camera: 'follow', why: 'to run with him' })])), /the camera does not do "follow", as in scene 1/);
  assert.deepEqual(direct(scenes('push in')).map((s) => s.camera), Array(8).fill('push in'), 'without a direction only mistakes are put right');
});

test('a video without a plot is caught before anything is made', () => {
  // Fragments without somebody who wants anything, like the first cat video.
  const answer = `Title: The Delivery\nWho: Biscuit = a cat\nWant: something nice\nObstacle: a problem\nEnding: he is happy\n\n${['A new job!', 'Biscuit is nervous.', 'A very big box.', 'So much chaos everywhere!', 'He was sad.', 'He was happy.', 'What an adventure!', 'What would you do?'].map((l, i) => `${i + 1}. ${l}`).join('\n')}`;
  const story = readScript(answer, 8);
  const plot = director.check({ idea: 'A cat delivers parcels', firstPerson: false }, story);
  assert.match(told(plot), /"Want" is missing or too short/);
  assert.match(told(plot), /"Turn" is missing/);
  assert.ok(plot.some((f) => f.short), 'and it is not worth filming');
  const lines = told(screenwriter.check({ story, count: 8, ...limits }, story.lines));
  for (const wrong of [/Too short to be a whole sentence: lines 1, 2, 3, 4, 5, 6, 7 and 8/, /big empty words in lines 4 and 7/, /Feelings are only named in lines 2, 5 and 6/, /last line is a lesson or a question/, /do not say how the narrator sounds/]) assert.match(lines, wrong);
});

test('a hook that greets, a list without cause and a hidden plan are caught too', () => {
  const story = readScript(exampleFor({ shape: 'question' }).answer, 8, 'question');
  const lines = ['Meet Ada, who lives in a small town.', 'Ada has a shop with many old radios.', 'Ada has a cat with very white fur.', 'Ada has a kettle in the back room.', 'Ada has a window with green paint.', 'Ada has a bicycle from her uncle.', 'Ada has a garden with yellow flowers.', 'Ada has a friend from the next street.'].map((text) => ({ text, say: 'calm' }));
  const found = told(screenwriter.check({ story, count: 8, ...limits }, lines));
  assert.match(found, /Line 1 makes nobody curious/);
  assert.match(found, /begin with "ada"/);
  assert.match(found, /stand next to each other like a list/);
  assert.match(found, /learns what is behind it/);
  assert.match(found, /sounds the same three times in a row/);
});

// The first story that the real Gemma wrote with these rules.
test('other words for the same thing are fine when somebody who hears the lines understands them', async () => {
  const answer = `Title: The Keeper and the Gull
Who: Barnaby = a short stout man with a grey beard and a yellow oilskin coat
Also: Pip = a small grey seagull with one white wing and a red hat
Want: to have a friend to share his evenings with
Obstacle: Pip hides from the sea behind the lamp
Worse: Barnaby builds a ramp to the beach, and Pip refuses to step on it
Turn: the beam of the lighthouse shines on the white wing of Pip
Ending: Pip circles the lighthouse and collects moths
Feeling: quietly settled

1. [startled] Pip squawked when the light hit him, and then he flew toward it.
2. [lonely] Barnaby had hoped for a companion, someone to talk to each night.
3. [dry] But Pip only sat behind the lamp and hid from the sea.
4. [determined] So Barnaby built a ramp down to the beach for him.
5. [nervous] Pip looked at it and refused to take one single step.
6. [patient] So Barnaby lowered a rope, because birds may like ropes.
7. [quick] Then the beam of the lighthouse shone right on Pip's white wing.
8. [quiet] Now Pip circles the lighthouse all night and collects moths.`;
  const boards = { scenes: answer.match(/^\d+\. .+$/gm).map((_, i) => ({ line: i + 1, place: 'the lamp room', who: ['Pip'], start: `Pip sits on step ${i} of the stairs.`, action: 'Pip hops.', end: `Pip sits ${i} steps higher.` })) };
  const ask = async (prompt, read, check) => { const story = read(/storyboard/.test(prompt.user) ? JSON.stringify(boards) : answer); return { story, found: await check(story) }; };
  const { setup, options } = startIn({ mode: 'cartoon', options: {} });
  const found = async (says) => told((await planVideo({ idea: 'A lighthouse keeper adopts a seagull', count: 8, options, brief: writerBrief(setup, options) }, { ask, listen: async () => says })).found);
  const understood = 'Who: Barnaby and Pip\nWant: a companion for the nights\nProblem: Pip hides from the sea\nChange: Pip flies around the lighthouse\nBored: none';
  assert.equal(await found(understood), '');
  assert.match(await found(understood.replace('a companion for the nights', 'not said')), /could not say what/);
  assert.match(await found(null), /Nobody who hears the lines learns what they want/, 'without anybody to ask, the words have to do');
});

test('the year in the idea counts, not the one that the planner of the scenes makes up', async () => {
  const { idea, answer } = exampleFor({ shape: 'always', remembers: true, firstPerson: true });
  const { setup, options } = startIn({ mode: 'pov', options: {} });
  const board = JSON.stringify({ year: 1992, places: [], scenes: Array.from({ length: 6 }, (_, i) => ({ line: i + 1, start: `Light number ${i} falls on the wall.`, action: 'It moves on.' })) });
  const plan = async (words, year = null) => {
    let asked;
    const ask = async (prompt, read, check) => { const scenes = /storyboard/.test(prompt.user); if (scenes) asked = prompt.system; const story = read(scenes ? board : answer); return { story, found: await check(story) }; };
    const made = await planVideo({ idea: words, count: 6, options: { ...options, year }, brief: writerBrief(setup, options), shape: 'always' }, { ask });
    return [made.year, /choose one between 1988 and 2002/.test(asked), Number(/"year": (\d+)/.exec(asked)[1])];
  };
  assert.deepEqual(await plan(idea), [1992, true, 1996]);
  assert.deepEqual(await plan(`${idea}, in the summer of 1987`), [1987, false, 1987]);
  assert.deepEqual(await plan(`${idea}, in the summer of 1987`, 1979), [1979, false, 1979], 'a year that somebody set themselves');
});

test('a writer who leaves the ending of a memory in the old place does not spoil it', async () => {
  const { idea, answer } = exampleFor({ shape: 'always', remembers: true, firstPerson: true });
  const { setup, options } = startIn({ mode: 'pov', options: {} });
  const board = JSON.stringify({
    places: [{ name: 'the kitchen', looks: 'a small kitchen with yellow walls, a round table and warm light from the window' }],
    scenes: Array.from({ length: 6 }, (_, i) => ({ line: i + 1, place: 'the kitchen', who: [], things: i === 5 ? [{ what: 'an old wooden spoon', where: 'on the wall of a new flat' }] : [{ what: 'a blue bowl', where: 'on the table' }], start: `Light number ${i} falls on the wall.`, action: 'The light moves on.', end: `Light number ${i} is gone.` })),
  });
  const ask = async (prompt, read, check) => { const story = read(/storyboard/.test(prompt.user) ? board : answer); return { story, found: await check(story) }; };
  const made = await planVideo({ idea, count: 6, options, brief: writerBrief(setup, options), shape: 'always' }, { ask });
  assert.deepEqual(made.written.filter((w) => w.kind === 'place').map((w) => [w.name, w.past]), [['the kitchen', true], ['the place today', false]]);
  assert.match(made.scenes.at(-1).visual, /The place is the place today\./);
  // What is left of it today does not look like 1994.
  const { picturePrompt } = await import('../src/storyboard.js');
  assert.deepEqual(made.scenes.map((s) => /The year is 1994/.test(picturePrompt(s, { ...options, year: 1994 }))), [true, true, true, true, true, false]);
  assert.match(made.scenes.at(-2).visual, /The place is the kitchen\./);
  assert.doesNotMatch(told(made.notes), /is about today/);
});

test('of several stories the one is made that somebody who hears only their lines likes best', async () => {
  const { idea, answer } = exampleFor({});
  const drafts = [answer, answer.replace('calls it a tie.', 'gives him the cup.'), answer.replace('calls it a tie.', 'carries him home.')];
  const boards = JSON.stringify({ scenes: Array.from({ length: 8 }, (_, i) => ({ line: i + 1, place: 'the hill', who: ['Otto'], start: `Otto sits on step ${i}.`, action: 'Otto slides down.', end: `Otto sits ${i} steps lower.` })) });
  const { setup, options } = startIn({ mode: 'cartoon', options: {} });
  const ending = async (likes, { fails = [], bad = [], sure = true } = {}) => {
    let n = -1;
    const [steps, read] = [[], []];
    const ask = async (prompt, take) => {
      if (/storyboard/.test(prompt.user)) return { story: take(boards), found: [] };
      if (/five different ways/.test(prompt.user)) return { story: [], found: [] }; // see angles.test.js
      n += 1;
      if (fails.includes(n)) throw new Error('out of memory');
      return { story: take(drafts[n]), found: bad.includes(n) ? [{ text: 'wrong' }] : [] };
    };
    const listen = async ({ user, which }) => {
      read.push(user);
      const order = user.split('\n\n').map((t) => t.match(/calls it a tie|gives him the cup|carries him home/)[0]);
      if (!which) return `Order: ${[likes, ...order.filter((o) => o !== likes)].map((o) => 'ABC'[order.indexOf(o)]).join(', ')}\nWhy: x`;
      // It would name the one that it reads first every time, as the real one does, and is only a little less sure when the other one is better.
      return sure ? [order[0] === likes ? -0.1 : -0.3, order[1] === likes ? -1 : -3] : null;
    };
    const made = await planVideo({ idea, count: 8, options, brief: writerBrief(setup, options) }, { ask, listen, drafts: 3, onStep: (step) => steps.push(step) });
    return { last: made.scenes.at(-1).narration, steps, read };
  };
  for (const likes of ['calls it a tie', 'gives him the cup', 'carries him home']) for (const sure of [true, false]) assert.match((await ending(likes, { sure })).last, new RegExp(likes));
  const { steps, read } = await ending('gives him the cup');
  assert.deepEqual(steps, ['Thinking of five ways to tell it', 'Writing story 1 of 3', 'Writing story 2 of 3', 'Writing story 3 of 3', 'Choosing the best story', 'Planning the scenes']);
  assert.equal(read.length, 6, 'every two of them, once in each order');
  assert.ok(read[0].indexOf('calls it a tie') < read[0].indexOf('gives him the cup') && read[1].indexOf('calls it a tie') > read[1].indexOf('gives him the cup'));
  assert.doesNotMatch(read[0], /Want:|surprised, happy/, 'without the plans');
  // A writer that can't say how sure it is reads all of them at once, in both orders.
  const { read: all } = await ending('gives him the cup', { sure: false });
  assert.equal(all.length, 1 + 2);
  assert.ok(all[1].indexOf('calls it a tie') < all[1].indexOf('carries him home') && all[2].indexOf('calls it a tie') > all[2].indexOf('carries him home'));
  // One that the app has something against only counts when there is no other.
  assert.match((await ending('gives him the cup', { bad: [1] })).last, /tie|home/);
  assert.match((await ending('gives him the cup', { bad: [0, 1, 2] })).last, /gives him the cup/);
  assert.match((await ending('carries him home', { fails: [1] })).last, /calls it a tie/, 'what is there is enough');
  await assert.rejects(ending('calls it a tie', { fails: [0] }), /out of memory/);
});

test('a story that nobody would watch is only made when there is no other one, and then others are written first', async () => {
  // likes: how much each story is liked next to the others. dull: the ones that nobody would watch, with what they lack and how close they came.
  const choose = async (all, { dull = {}, drafts = 3 } = {}) => {
    const [wishes, steps] = [[], []];
    const write = async (wish) => { wishes.push(wish); const [text, found = []] = all[wishes.length - 1]; return { story: { lines: [{ text }] }, found }; };
    const listen = async ({ user }) => { const [a, b] = user.split('\n\n').map((t) => Number(t.match(/\d+$/)[0])); return [a, b]; };
    const watch = async ([text]) => (dull === null ? null : dull[text] ? { yes: false, points: dull[text][1], wish: dull[text][0] } : { yes: true, points: 0.9 });
    const { story, found, others, ...rest } = await bestOf(write, { drafts, listen, watch, onStep: (s) => steps.push(s) });
    assert.deepEqual(rest, {}, 'what was thought of it does not become a part of the story');
    return { made: story.lines[0].text, others: others.map((o) => o.lines[0].text), wishes: wishes.filter(Boolean), steps };
  };
  const [wrong, short] = [{ text: 'wrong' }, { text: 'short', short: true }];
  // It is liked best, but somebody would scroll on. A small fault counts less than that.
  const one = await choose([['goose 9'], ['snail 1', [wrong]], ['moth 5']], { dull: { 'goose 9': ['more', 0.3], 'moth 5': ['less', 0.1] } });
  assert.deepEqual([one.made, one.others, one.wishes], ['snail 1', ['goose 9', 'moth 5'], []]);
  // Nobody would watch any of them, so another one is written, and it is told what the best of them lacked.
  const four = await choose([['goose 9'], ['snail 1'], ['moth 5'], ['bat 2']], { dull: { 'goose 9': ['a plot', 0.2], 'snail 1': ['an end', 0.4], 'moth 5': ['a hero', 0.1] } });
  assert.deepEqual([four.made, four.wishes, four.others.length], ['bat 2', ['an end'], 3]);
  assert.deepEqual(four.steps, ['Writing story 1 of 3', 'Writing story 2 of 3', 'Writing story 3 of 3', 'Reading the stories like a viewer', 'Writing another one, because nobody would watch these to the end']);
  // It doesn't go on for ever. In the end the one is made that is liked best.
  const none = await choose([['goose 1'], ['snail 2'], ['moth 9'], ['bat 4'], ['cow 5'], ['pig 6']], { dull: Object.fromEntries(['goose 1', 'snail 2', 'moth 9', 'bat 4', 'cow 5', 'pig 6'].map((t) => [t, ['x', 0]])) });
  assert.deepEqual([none.made, none.others.length, none.wishes.length], ['moth 9', 4, 2]);
  // Nobody can say it, or there is only one story.
  assert.equal((await choose([['goose 1'], ['snail 2'], ['moth 9']], { dull: null })).made, 'moth 9');
  assert.deepEqual((await choose([['goose 1']], { drafts: 1, dull: { 'goose 1': ['x', 0] } })).steps, ['Writing the story']);
  // What can't be filmed is worse than any number of small faults, and nobody is asked about it.
  assert.equal((await choose([['goose 9', [short]], ['snail 1', [wrong, wrong]], ['moth 5', [short]]])).made, 'snail 1');

  // In a whole plan the writer reads what was missing before it reads the idea.
  const { idea, answer } = exampleFor({});
  const { setup, options } = startIn({ mode: 'cartoon', options: {} });
  const asked = [];
  const ask = async (prompt, take) => {
    if (/storyboard/.test(prompt.user)) return { story: take(JSON.stringify({ scenes: Array.from({ length: 8 }, (_, i) => ({ line: i + 1, place: 'the hill', who: ['Otto'], start: `Otto sits on step ${i}.` })) })), found: [] };
    if (/five different ways/.test(prompt.user)) return { story: [], found: [] };
    asked.push(prompt.user);
    return { story: take(answer), found: [] };
  };
  const watch = async () => (asked.length < 4 ? { yes: false, points: 0, wish: 'Somebody has to want one thing.' } : { yes: true, points: 1 });
  await planVideo({ idea, count: 8, options, brief: writerBrief(setup, options), learned: ['No dogs.'] }, { ask, listen: async () => null, watch, drafts: 3 });
  assert.deepEqual(asked.map((user) => user.split('\n\n')[0]), ['No dogs.', 'No dogs.', 'No dogs.', 'No dogs.\nSomebody has to want one thing.']);
});

test('what a small model carries over from the examples in its prompts is caught', () => {
  const { answer } = exampleFor({});
  const story = readScript(answer, 8);
  const check = (idea) => told(screenwriter.check({ idea, story, count: 8, ...limits }, story.lines));
  assert.match(check('A lighthouse keeper adopts a seagull'), /Otto and the broom man are from the example\./);
  assert.match(check('A lighthouse keeper adopts a seagull'), /Something from the example is in lines 1, 2, /);
  assert.doesNotMatch(check('A snail in a race'), /from the example/, 'an idea may be about the same thing');
  // The storyboard for a lighthouse once came back with the hill of the snail.
  const { setup, options } = startIn({ mode: 'cartoon', options: {} });
  const { system } = boardPrompt({ story, brief: writerBrief(setup, options), style: 'x' });
  const [, name, looks] = system.match(/"places": \[\{"name": "([^"]+)", "looks": "([^"]+)"/);
  const placed = (lines, places) => told(planner.check({ lines, places }, [plan({ place: places[0].name })]));
  assert.match(placed(['Pip yells at the waves until they stop.'], [{ name, looks }]), /The place "the finish line" is from the example/);
  assert.equal(placed(['Otto pushes the cup over the finish line.'], [{ name, looks }]), '');
  assert.equal(placed(['Pip yells at the cup until it stops.'], [{ name: 'the pier', looks: 'a long wooden pier with two ropes, a red buoy and grey morning light' }]), '');
});

test('luck that solves everything and words that nobody says out loud are caught', () => {
  const story = readScript(`Title: The Feathered Friend
Who: Silas = a short, round man with a grey beard and a blue knitted hat
Also: Pip = a small, fluffy seagull with one yellow sock on its left foot
Want: to have a friend to share his tea and biscuits with
Obstacle: Pip is terrified of the ocean waves crashing against the lighthouse
Worse: Silas tries to encourage Pip with a miniature boat, which Pip promptly destroys.
Turn: A sudden storm blows a pile of colourful blankets against the window.
Ending: Pip builds a nest inside the lighthouse, using the blankets and Silas's hat.

1. [urgent] Silas found a seagull dismantling a tiny wooden sailboat.
2. [hopeful] Silas is a lighthouse keeper who simply wants a friend nearby.
3. [concerned] But Pip the seagull refuses to even look at the sea.
4. [helpful] So Silas built a miniature boat to show Pip how it floats.
5. [frustrated] Pip then tore the boat apart, scattering the pieces everywhere.
6. [determined] He attempted to build Pip a sandy beach inside the tower.
7. [calm] A sudden storm pushed a pile of blankets against the glass.
8. [content] Pip now sleeps soundly, nestled in blankets and Silas's hat.`, 8);
  const check = () => told(screenwriter.check({ story, count: 8, ...limits }, story.lines));
  assert.match(check(), /nobody and nothing in it was there before, in line 7\./);
  assert.match(check(), /nobody says out loud are in lines 1 and 6\. A friend would say "take apart" for "dismantling" and "try" for "attempted"\./);
  story.lines[0].text = 'Silas has to move into assisted living, and the seagull has his sailboat.';
  story.lines[5].text = 'He tried to build Pip a sandy beach inside the tower.';
  assert.doesNotMatch(check(), /out loud/);
  story.lines[6].text = 'Then the storm took his roof, and Pip sat down on his tea.';
  assert.doesNotMatch(check(), /was there before/);
});

test('a story that jumps between now and long ago, or hides what it is about, is caught', () => {
  // Written by the real Gemma for "My cat steals grandma's false teeth".
  const said = (lines) => `Title: The Missing Dentures
Who: Clementine = a fluffy grey cat with one green eye and a tiny red bow tie
Also: Nana Rose = a small woman with bright pink hair and purple spectacles
Want: to play with a new, sparkly, red ball of yarn
Obstacle: Nana Rose is knitting with the yarn
Worse: Clementine jumps onto the table and grabs the dentures
Turn: Nana Rose thinks that Clementine is helping her
Ending: Clementine bats the dentures across the floor
Feeling: amused

${lines.map((l, i) => `${i + 1}. [dry ${i}] ${l}`).join('\n')}`;
  const lines = ['Clementine was batting something hard across the kitchen floor.', 'Clementine wants to play with the new sparkly red ball of yarn.', 'But Nana Rose is using it to knit a scarf for her parrot.',
    'So Clementine tried to sneak onto the table, and spilled the juice.', 'She grabbed the shiny white things, thinking they were a toy.', 'Nana Rose smiled, believing Clementine was helping her eat.',
    'Clementine pushes them with her paw, and they bounce along happily.', 'The parrot is now wearing the dentures, and squawking loudly.'];
  const check = (list) => { const story = readScript(said(list), 8); return { story, found: screenwriter.check({ idea: 'My cat steals grandma\'s false teeth', story: { ...story, heard: {} }, count: 8, least: 7, most: 11 }, story.lines) }; };
  const { story, found } = check(lines);
  assert.deepEqual(found.map((f) => f.text), ['Nobody learns what it is in lines 1 and 5. Say exactly what "something hard" and "the shiny white things" are.',
    'The story is told in the present tense, but not in lines 1, 4, 5 and 6. Write them in the present tense too.']);
  // Only these lines are written again.
  const { mend } = storyPrompt({ idea: 'x', count: 8, brief: { what: 'videos', wishes: [], least: 7, most: 11 } });
  assert.match(mend(story, found).user, /Write only lines 1, 4, 5 and 6 again/);
  const now = [...lines];
  Object.assign(now, { 0: 'Clementine is batting grandma\'s teeth across the kitchen floor.', 3: 'So Clementine sneaks onto the table and spills the juice.', 4: 'She grabs the white teeth, because she thinks they are a toy.', 5: 'Nana Rose smiles, because Clementine seems to help her eat.' });
  assert.deepEqual(check(now).found, []);
  // One look back, a habit in the middle and an end that is about today are no jumps.
  const told = (list, names) => list.map((l) => ({ now: 'N', then: 'T' })[toldWhen(l, names)] ?? '-').join('');
  assert.equal(told(['Nobody has mentioned to Winston that he is just a dog.', 'Then Agnes asked him to bake a brioche.', 'She said, "I want a dog that is red."', 'Nobody had told Otto that the race ended four hours ago.', 'He still has the cup that she gave him.', 'We listen to the phone.', 'Rusty\'s circuits sparked.', 'The cup is made of gold.']), 'NTT--NTN');
  assert.equal(told(['Rose waits.', 'The broom man rolls it up.', 'The cars drove past.', 'The cars of the broom man.'], ['Rose', 'the broom man']), 'NNT-');
  for (const [lines, jumps] of [
    [['Dex robbed the bank in nine seconds.', 'They had to get away.', 'But Walter always puts on his seat belt first.', 'Then he cleaned the mirror.', 'So Dex got out and pushed the car himself.', 'They can still see the bank.'], null],
    [['Rusty\'s circuits sparked as he watched the loaf.', 'Today he has to bake three perfect loaves.', 'First, he tried a simple white loaf.', 'Next, he tried a rye loaf.', 'So he baked bread that looked like robots.', 'Now the bakery sells robot bread.'], { to: 'then', lines: [1] }],
  ]) assert.deepEqual(jumpsInTime(lines), jumps);
  // The finished stories are clean, and a thing that nobody knows in the story may stay unknown.
  for (const line of ['Something knocked on my wall every night at nine.', 'It was the only thing he wanted.', 'He put his things into the red suitcase.', 'The first thing she did was wrong.']) assert.doesNotMatch(check([line, ...lines.slice(1)]).found.map((f) => f.text).join(), /it is in line 1\b|it is in lines 1\b/, line);
});

test('somebody who only hears the lines has to understand the story', () => {
  const lines = Array.from({ length: 6 }, (_, i) => ({ text: `Line ${i}` }));
  const heard = readListener('Who: a cat\nWant: not said\nProblem: unclear\nChange: he has a hat\nBored: 2, 3 and 5', lines);
  assert.deepEqual(heard.bored, [2, 3, 5]);
  const found = told(checkListener(heard, lines));
  assert.match(found, /could not say what they want and what stops them/);
  assert.match(found, /scroll on at lines 2, 3 and 5/);
  assert.equal(readListener('I liked it!', lines), null, 'no answer proves nothing');
  assert.deepEqual(checkListener(null, lines), []);
});

test('a character is read from every way that a small model writes one', () => {
  for (const line of ['Otto = a green snail with a hat', 'Otto - a green snail with a hat.', 'Otto, a green snail with a hat', '"Otto": a green snail with a hat', 'Otto (a green snail with a hat)']) {
    assert.deepEqual(readPerson(line), { name: 'Otto', looks: 'a green snail with a hat' }, line);
  }
  assert.deepEqual(readPerson('My sister = Sarah, = twelve, with a pink swimsuit.'), { name: 'Sarah', looks: 'my sister, twelve, with a pink swimsuit' });
  assert.equal(readPerson('nobody'), null);
});

test('the clean picture of an animal shows the paws that a scene needs later', async () => {
  const { sheetPrompt } = await import('../src/assets.js');
  const words = (description) => sheetPrompt({ kind: 'character', name: 'Biscuit', description }, { look: 'clay' });
  assert.match(words('a round orange cat in a cap that is much too large'), /whole from top to bottom, with both front paws and both ears in full view, standing/);
  for (const other of ['a tiny blue snail with a hat', 'a tall man with a cat on his arm', 'a boxy yellow robot']) assert.match(words(other), /whole from top to bottom, standing/);
});

test('in a first-person picture, only the hands of the viewer count as theirs', async () => {
  const { picturePrompt } = await import('../src/storyboard.js');
  const words = (visual) => picturePrompt({ visual }, { kind: 'idea', look: 'real', firstPerson: true });
  const mine = (visual) => /viewer's own hands? (are|is) in/.test(words(visual));
  for (const text of ['My hands hold a red bucket.', 'Two hands unwrap a chocolate bar.', "The viewer's hands hold the rope.", 'He lays the brush in my hand.', 'Her hand lies in my hands.']) assert.ok(mine(text), text);
  for (const text of ['My grandfather holds a brush in his hand.', "A brush in my grandfather's old hands.", 'My brother runs, bucket in hand.', 'A hand-painted sign.', 'A second-hand radio.']) assert.ok(!mine(text), text);
  for (const text of ['The girl holds a ball up to me with both hands.', 'Ben stands in front of me and holds up one hand.', 'My sister folds both hands.', 'Dad hands me a torch.', 'Mrs. Potter bends down to me and holds out a shoe in both hands.', 'Ben holds up one fist.', 'He waves with both hands.', 'My wife holds up both hands.', "My parents' hands lie on the table.", 'I see my friend, who holds up one hand.', 'A small hand mirror lies on the table.']) assert.equal(picturePrompt({ visual: text, plan: { who: ['Ben', 'Mrs. Potter'] } }, { kind: 'idea', look: 'real', firstPerson: true }).includes("viewer's own hand"), false, text);
  // As many as the scene names, so that no second or third one comes along.
  for (const text of ['My small hand reaches for the red receiver.', 'He lays the brush in my hand.', 'One of my hands lies on the table.', 'My right hand holds the fork.', 'I hold the cup in one hand. His dog waits in the other room.', 'Ben waits, and I hold the letter from Grandma in one hand.', 'My small fist lies against the wall.', 'My hand is a fist.']) assert.match(words(text), /viewer's own hand is in .* natural and complete, with a sleeve at the wrist\./, text);
  for (const text of ['I hold a fan of cards in my two small hands.', 'My left hand holds the bowl and my right hand the spoon.', 'One hand holds the rope, my other hand the lamp.', 'A bucket in one hand and a spade in the other.']) assert.match(words(text), /viewer's own hands are in .* and sleeves at the wrists\./, text);
});

// Two black shoes under the edge of a blanket became the viewer's own legs, or were there twice.
test('when only the shoes of somebody else are seen, the picture AI is not told whose eyes these are', async () => {
  const { picturePrompt } = await import('../src/storyboard.js');
  const words = (visual, who = []) => picturePrompt({ visual, plan: { who, things: [] } }, { kind: 'idea', look: 'film', firstPerson: true });
  for (const text of ['Under the edge of a blanket stand two big black shoes.', 'Grandpa\'s old boots stand beside the back door.', 'The ends of grey trousers can be seen under the curtain. My sister\'s laugh is everywhere.']) assert.ok(!/First-person view/.test(words(text)), text);
  for (const text of ['My two small bare feet are stretched out towards the television.', 'My small hand ties the laces of the old boots.', 'The old red phone stands on its table.']) assert.match(words(text), /^First-person view/, text);
  assert.match(words('Tim wears one white shoe and one grey sock.', ['Tim']), /^First-person view/, 'with somebody whole in it, it is never mistaken');
});

// "a boy in a blue suit and a lady in a" was all that was left of a photograph with three people.
test('nothing in a finished story is too long, and what is too long is never cut in the middle of a word', async () => {
  const { READY_PLANS } = await import('../src/production/ready.js');
  const { cleanPlan } = await import('../src/production/planner.js');
  for (const { board } of READY_PLANS) {
    for (const p of [...board.places, ...(board.others ?? [])]) assert.ok(p.looks.length <= 300 && p.name.length <= 60, p.looks);
    for (const s of board.scenes) {
      const kept = cleanPlan(s);
      for (const key of ['start', 'action', 'end', 'why', 'feeling', 'sound']) assert.equal(kept[key], s[key] ?? '', s.start);
      assert.deepEqual(kept.things, s.things.map(({ what, where }) => ({ what, where })));
    }
  }
  assert.equal(cleanPlan({ feeling: 'glad, because the summer is here and it will stay for a long time, or so' }).feeling, 'glad, because the summer is here and it will stay for a long');
});

// "His passenger is a second glass vase" gave two vases on the seat.
test('a second thing is only counted in a picture that shows the first one too', async () => {
  const { pictureOf, cleanPlan } = await import('../src/production/planner.js');
  const words = (start, ...what) => pictureOf(cleanPlan({ start, things: what.map((w) => ({ what: w, where: 'on the seat' })), who: ['Biscuit'], size: 'wide' }));
  assert.match(words('Beside Biscuit stands a second tall glass vase. A belt runs across the vase.', 'a second tall glass vase'), /stands a tall glass vase\. A belt runs across the vase\. Only/);
  assert.match(words('Another old egg lies beside Biscuit.', 'another old egg'), /^An old egg lies beside Biscuit\./);
  assert.match(words('Biscuit looks up.', 'a third cup'), /^Biscuit looks up\. A cup on the seat\./);
  assert.match(words('Biscuit holds a glass vase, and a second glass vase stands on the seat.', 'a second glass vase'), /a second glass vase stands/);
  assert.match(words('A second vase stands beside Biscuit.', 'a second vase', 'a tall blue vase'), /^A second vase stands/);
  assert.match(words('Biscuit has a second chance and holds a cup.', 'a cup'), /a second chance/);
});

test('the viewer is the same person in every scene, down to the sleeve', async () => {
  const { pictureKey, picturePrompt } = await import('../src/storyboard.js');
  const options = { kind: 'idea', look: 'real', firstPerson: true };
  const story = readScript(exampleFor({ shape: 'always', remembers: true, firstPerson: true }).answer, 6, 'always');
  const board = (more, row = {}, lines = story.lines) => readBoard({
    ...more, places: [{ name: 'the hall', looks: 'a narrow hall with a red phone' }],
    scenes: lines.map((_, i) => ({ line: i + 1, place: 'the hall', start: i === 1 ? 'My two small hands hold the receiver.' : 'My small hand lies on the phone.', ...(i === 3 && row) })),
  }, { ...story, lines }, { firstPerson: true }).plans;
  const told = (plans) => plans.map((plan) => /viewer's own .*?, with ([^,.]+)\./.exec(picturePrompt({ visual: plan.start, plan }, options, false))[1]);
  const red = 'the cuff of a dark red knitted sweater at the wrist';
  assert.deepEqual(told(board({})), [red, red.replace('the wrist', 'each wrist'), red, red, red, 'the cuff of a grey knitted sweater at the wrist'], 'long after that, a grown-up');
  assert.deepEqual(told(board({ sleeve: 'the cuff of striped pyjamas' })).slice(0, 2), ['the cuff of striped pyjamas at the wrist', 'the cuff of striped pyjamas at each wrist']);
  assert.equal(told(board({}, { sleeve: 'a white cuff' }))[3], 'a white cuff at the wrist', 'one scene can be another day');
  const summer = board({}, {}, story.lines.map((l, i) => (i ? l : { ...l, text: 'Every summer we all waited for one call.' })));
  assert.deepEqual(told(summer).slice(0, 2), ['a bare forearm', 'bare forearms']);
  // What was painted before viewers had a sleeve of their own stays valid, and another sleeve is another picture.
  const scene = (sleeve) => ({ visual: 'My hand lies on the phone.', plan: cleanPlan({ ...board({})[0], sleeve }) });
  assert.equal(pictureKey(scene(), options), pictureKey({ visual: 'My hand lies on the phone.' }, options));
  assert.notEqual(pictureKey(scene('bare'), options), pictureKey(scene('a white cuff'), options));
  assert.match(picturePrompt(scene(), options, false), /viewer's own hand is in the lower middle of the picture, in sharp focus, natural and complete, with a sleeve at the wrist\./);
  assert.equal(readBoard({ scenes: story.lines.map((_, i) => ({ line: i + 1, start: 'Otto waits.' })) }, story).plans.some((p) => p.sleeve), false, 'only for somebody who sees it with their own eyes');
});

test('the clean picture of a person shows the whole face', async () => {
  const { sheetPrompt } = await import('../src/assets.js');
  const words = (name, description) => sheetPrompt({ kind: 'character', name, description }, { look: 'real' });
  for (const [name, looks] of [['Elias', 'a man of sixty, short, grey suit'], ['my grandfather', 'small, always in a faded blue sweater'], ['Agnes', 'a round baker with grey hair']]) {
    assert.match(words(name, looks), /standing in the middle and looking at the viewer, with a calm face in full view, on a plain/, name);
  }
  assert.match(words('Biscuit', 'a round orange cat'), /standing in the middle and turned a little to the side, with a calm face, on a plain/);
});

// With "no people and no animals" and "room for somebody in the middle", a stranger sat in the empty cinema, and every scene copied him.
test('the words for an empty place name nobody', async () => {
  const { sheetPrompt } = await import('../src/assets.js');
  const { LOOKS } = await import('../src/storyboard.js');
  for (const look of Object.keys(LOOKS).filter((id) => !LOOKS[id].stage)) {
    const words = sheetPrompt({ kind: 'place', name: 'the cinema', description: 'a dark cinema with red velvet seats.' }, { look });
    assert.match(words, LOOKS[look].drawn ? /^a dark cinema with red velvet seats\. The place is deserted\. Seen from a few steps away at eye level/ : /The place is deserted, real and full-size\. Seen/);
    assert.doesNotMatch(words, /\b(people|person|animals?|somebody|anybody|nobody|man|woman|child(ren)?)\b/i, look);
  }
});

// Every scene copies the picture of its place, so a living room of 1992 without the year has a flat television in all of them.
test('the picture of a place from back then knows its year, and that of today does not', async () => {
  const { setRedrawn, setWritten, sheetPrompt, toRedraw } = await import('../src/assets.js');
  const project = { id: '11111111-2222-4333-8444-555555555556', story: {}, options: { look: 'film', year: 1992 } };
  const room = { kind: 'place', name: 'the living room', description: 'a living room with a television' };
  setWritten(project, [{ ...room, past: true }, { ...room, name: 'the place today', past: false }]);
  const words = () => project.assets.map((a) => sheetPrompt(a, project.options));
  assert.match(words()[0], /The year is 1992\. .*heavy, bulky tube set/);
  assert.doesNotMatch(words()[1], /year|tube/);
  const again = () => toRedraw(project, { visual: 'A lamp is lit. The place is the living room.' })?.name;
  setRedrawn(project, project.assets[0].id, 'room.png', project.options);
  assert.equal(again(), undefined);
  project.options.year = 1975;
  assert.equal(again(), 'the living room', 'in another year it looks different');
  project.options.year = null;
  assert.doesNotMatch(words()[0], /year|tube/);
});

// The style says "warm late afternoon light" to the picture model. A story about Christmas Eve happens at night.
test('the planner chooses the light by the story', async () => {
  const { answer } = exampleFor({ shape: 'always', remembers: true, firstPerson: true });
  const { setup, options } = startIn({ mode: 'pov', options: {} });
  let asked;
  const ask = async (prompt, read, check) => { const scenes = /storyboard/.test(prompt.user); if (scenes) asked = prompt.system; const story = read(scenes ? '{"scenes": []}' : answer); return { story, found: story ? await check(story) : [] }; };
  await planVideo({ idea: 'Christmas Eve', count: 6, options, brief: writerBrief(setup, options), shape: 'always' }, { ask }).catch(() => {});
  assert.match(asked, /The style is a photorealistic film shot on 35mm, in the light of the hour/);
  assert.doesNotMatch(asked, /afternoon/);
});

test('a boat or a car that is a place stands somewhere', async () => {
  const { sheetPrompt } = await import('../src/assets.js');
  const words = (description) => sheetPrompt({ kind: 'place', name: 'it', description }, { look: 'film' });
  for (const boat of ['A small wooden sailboat, blue paint peeling, a bucket on deck.', 'a small, old rowboat with oars inside']) assert.match(words(boat), /\. It lies in the water at the shore, large enough to climb in\. The place is deserted/, boat);
  assert.match(words('An old green pickup truck, rust on the doors.'), /\. It stands at the side of the road, large enough to climb in\. The place is deserted/);
  for (const other of ['A blue sailboat at a wooden dock on a grey lake.', 'The interior of an old truck, green seats.', "inside my father's car, a cassette player", 'A yellow school bus with green seats, sun through the windows.', 'A living room with a toy car on the floor.', 'A small wooden dock with a boat.', 'A yellow bus in a snowy car park.']) assert.doesNotMatch(words(other), /climb in/, other);
});

test('the picture of a place asks for nothing that has a face', async () => {
  const { sheetPrompt } = await import('../src/assets.js');
  const { LOOKS, picturePrompt } = await import('../src/storyboard.js');
  const words = (kind, look) => sheetPrompt({ kind, name: 'the van', description: 'a small green van' }, { look });
  for (const look of Object.keys(LOOKS).filter((id) => LOOKS[id].drawn && !LOOKS[id].stage)) assert.doesNotMatch(words('place', look), /\b(eyes|faces?|figures?|characters?|noses?|mouths?|puppets)\b/i, look);
  assert.match(words('character', 'clay'), /figures .*round eyes/);
  const scene = (...who) => picturePrompt({ visual: 'A small green van stands in the street.', plan: { who } }, { kind: 'idea', look: 'clay' });
  assert.doesNotMatch(scene(), /eyes|figures/);
  assert.match(scene('Biscuit'), /round eyes/);
  const { clipPrompt, sanitizeOptions } = await import('../src/storyboard.js');
  const clip = (who, visual = 'A small green van stands in the street.') => clipPrompt({ visual, motion: 'The door swings.', plan: { who } }, sanitizeOptions({ look: 'clay', firstPerson: false }));
  assert.doesNotMatch(clip([]), /faces|hands/);
  for (const seen of [clip(['Biscuit']), clip([], 'My hands open the van.')]) assert.match(seen, /the same faces, hands, colours/);
});

test('a figure of clay stays clay when it moves, and is not filmed like a drawing', async () => {
  const { clipPrompt, sanitizeOptions } = await import('../src/storyboard.js');
  const clip = (look) => clipPrompt({ visual: 'Biscuit sits on the table.', motion: 'Biscuit looks up.', plan: { who: ['Biscuit'] } }, sanitizeOptions({ look }));
  for (const look of ['clay', 'film3d', 'puppet']) {
    assert.match(clip(look), /Smooth 3D cartoon animation: every movement is fluid and continuous, .* Everything keeps the look and the materials of the starting image\./);
    // Real films of clay skip pictures. The video AI would do the same, and that looks like a stutter. Told "lively", it jumped from pose to pose.
    assert.doesNotMatch(clip(look), /drawn|stop-motion|claymation|lively/i);
  }
  assert.match(clip('cartoon'), /exactly the same drawn style/);
  assert.doesNotMatch(clip('real'), /animation/);
});

// The brush lay on the boat behind him and was in his hand as well.
test('what somebody holds is not left lying in the place too', async () => {
  const { referencesFor, setWritten } = await import('../src/assets.js');
  const project = { id: '11111111-2222-4333-8444-555555555557', options: { look: 'film' } };
  setWritten(project, [{ kind: 'character', name: 'my grandfather', description: 'a small man' }, { kind: 'place', name: 'the boat', description: 'a blue boat with a bucket and scrubbing brush on deck' }]);
  const says = (...things) => referencesFor(project, { visual: 'My grandfather laughs. The place is the boat.', plan: { things } }).says;
  assert.match(says({ what: 'the scrubbing brush', where: 'in his hand' }), /There is exactly one scrubbing brush in the new picture, in his hand\./);
  assert.doesNotMatch(says({ what: 'the scrubbing brush', where: 'in the bucket' }, { what: 'a mug', where: 'in his hand' }), /exactly one/);
  setWritten(project, [{ kind: 'place', name: 'the boat', description: 'a blue boat with two oars and a compass' }]);
  assert.match(says({ what: 'a compass', where: 'in his hand' }), /exactly one compass/);
  assert.doesNotMatch(says({ what: 'the oars', where: 'in his hands' }, { what: 'two oars', where: 'in his hands' }), /exactly one/);
});

test('through the viewer\'s own eyes, a thing is not painted twice because it is "right in front of me"', () => {
  const at = (start, more = {}, o = { firstPerson: true }) => pictureOf(plan({ who: [], start, ...more }), o);
  assert.match(at('The old red phone stands on the small dark table, right in front of me at the height of my eyes. A clock hangs above it.'), /^The old red phone stands on the small dark table\. A clock hangs above it\./);
  assert.match(at('A lamp glows.', { things: [{ what: 'a brown dog', where: 'on the carpet, right in front of me' }] }), /A brown dog on the carpet\. /);
  assert.match(at('I look out. Right in front of me, two big black shoes stand on the carpet.'), /^I look out\. Two big black shoes stand on the carpet\./);
  assert.match(at('The old red phone stands right in front of me, and my small hand reaches for it.'), /right in front of me, and my small hand/);
  assert.match(at('Dad kneels right in front of me.', { who: ['Dad'] }), /kneels right in front of me/);
});

test('shoes that stand beside a door are empty, and nobody\'s legs grow out of them', () => {
  const at = (start, more = {}) => pictureOf(plan({ who: [], start, ...more })).split('. ')[0];
  assert.equal(at('Grandpa\'s old brown work boots stand on a mat beside the back door.'), 'Grandpa\'s old brown work boots lie empty on a mat beside the back door');
  assert.equal(at('A pair of small red slippers still stands in front of the door.'), 'A pair of small red slippers lies empty in front of the door');
  assert.equal(at('Four muddy sneakers are standing in the hallway.'), 'Four muddy sneakers lie empty in the hallway');
  assert.equal(at('Dad\'s big boots are on the mat at the door.'), 'Dad\'s big boots lie empty on the mat at the door');
  assert.equal(at('The boots are huge and shiny beside the door.'), 'The boots are huge and shiny beside the door');
  for (const worn of ['Under the blanket stand the two big black shoes of a grown man who waits at the door', 'Two big black shoes stand on the carpet', 'Two boots stop at the door', 'Blue jeans and brown boots stand at the door']) assert.equal(at(`${worn}.`), worn);
  assert.match(at('Mia\'s boots stand at the door.', { who: ['Mia'] }), /boots stand at the door/);
});

test('a closer scene copies from a closer part of the place', async () => {
  const { cutNear, referencesFor, setRedrawn, setWritten } = await import('../src/assets.js');
  const { mediaDir } = await import('../src/shot-files.js');
  const { meanColour } = await import('../src/film.js');
  const project = { id: '11111111-2222-4333-8444-555555555555', options: { look: 'clay' } };
  setWritten(project, [{ kind: 'character', name: 'Biscuit', description: 'a round orange cat' }, { kind: 'place', name: 'the hallway', description: 'a narrow green hallway' }]);
  const [biscuit, hallway] = project.assets;
  setRedrawn(project, biscuit.id, 'biscuit.png', project.options);
  setRedrawn(project, hallway.id, 'hallway.png', project.options);
  const asked = (size, visual = 'Biscuit sits at the table. The place is the hallway.') => referencesFor(project, { visual, ...(size && { plan: { size } }) });
  const medium = asked('medium');
  assert.deepEqual([medium.files, medium.near], [['biscuit.png', 'hallway.png'], ['', 'near']]);
  assert.match(medium.says, /Image 2 shows the place, the hallway, from close by, .*stay as close as in image 2/);
  for (const whole of [asked('wide'), asked('close'), asked(), asked('medium', 'The hallway is empty.')]) {
    assert.ok(whole.near.every((how) => !how));
    assert.match(whole.says, /but see it from the distance that is described here/);
  }
  // Seen from close by, a thing that also stands in the picture of its place would be there twice.
  const hall = { id: project.id, options: { look: 'film' } };
  setWritten(hall, [{ kind: 'place', name: 'the hall', description: 'a narrow hall with an old red phone on a small dark table and a round brass bell' }]);
  setRedrawn(hall, hall.assets[0].id, 'hall.png', hall.options);
  const closeUp = (what, size = 'close') => referencesFor(hall, { visual: 'My hand is there. The place is the hall.', plan: { size, things: [{ what, where: '' }] } }).near;
  for (const what of ['the receiver of the old red phone', 'a round bell', 'the small table']) assert.deepEqual(closeUp(what), ['near'], what);
  for (const what of ['a framed photograph of Grandma', 'a fan of playing cards']) assert.deepEqual(closeUp(what), [''], what);
  assert.deepEqual([closeUp('the old red phone', 'medium'), closeUp('the old red phone', 'wide')], [['near'], ['']], 'from further away the whole place is shown');
  // A bell beside a door: from the picture of the whole house a hand would point at it from a few steps away. So it is painted from its own words.
  const detail = (what, where, more) => referencesFor(hall, { visual: 'My finger is there. The place is the hall.', plan: { size: 'close', things: [{ what, where }], ...more } });
  for (const [what, where] of [['a round brass bell', 'on the bricks beside the dark green door'], ['a white light switch', 'on the wall'], ['the handle of the old door', 'right under my hand'], ['a brass number', 'on the front door']]) assert.equal(detail(what, where), null, what);
  for (const [what, where] of [['a round wall clock', 'on the wall'], ['a small brass bell', 'in my hand beside the door'], ['a white plate', 'in front of the door'], ['an old red phone', 'on the wall']]) assert.equal(detail(what, where).files.length, 1, what);
  assert.equal(detail('a round brass bell', 'beside the door', { size: 'medium' }).files.length, 1, 'from further away the house is seen as well');
  // Through the viewer's own eyes: with their hands in it, the scene is closer than the picture of the place.
  const mine = (visual, firstPerson = true, size = 'medium', ...what) => referencesFor({ ...hall, options: { look: 'film', firstPerson } }, { visual: `${visual} The place is the hall.`, plan: { size, things: what.map((w) => ({ what: w, where: '' })), who: [] } }).near;
  for (const size of ['medium', 'close']) assert.deepEqual(mine('A red cord is wound around one finger of my small hand.', true, size), ['near']);
  assert.deepEqual(mine('The old red phone stands on its table.'), ['']);
  assert.deepEqual(mine('A red cord is wound around one finger of my small hand.', false), ['']);
  // And closest when a hand reaches for something that stands there.
  const reach = 'My small hand reaches down and lies on the red receiver.';
  assert.deepEqual([mine(reach, true, 'close', 'the old red phone'), mine(reach, true, 'medium', 'the old red phone'), mine(reach, true, 'close', 'a green marble')], [['closer'], ['near'], ['near']]);
  assert.deepEqual(mine('My small hand lies on the cold wall.', true, 'close', 'the hall floor'), ['near'], 'a floor or a wall is large by itself');
  // A red picture with a green middle that reaches a little below the half: the closer part is green all over.
  const media = mediaDir(project.id);
  fs.mkdirSync(media, { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=672x1248,format=rgb24,drawbox=x=120:y=320:w=432:h=800:color=lime:t=fill', '-frames:v', '1', path.join(media, 'hallway.png')]);
  for (const how of ['near', 'closer']) {
    const [red, green] = await meanColour(path.join(media, await cutNear(project, 'hallway.png', how)));
    assert.ok(red < 5 && green > 240, `${how}: ${red}, ${green}`);
  }
  assert.equal(fs.readdirSync(media).length, 3);
  setRedrawn(project, hallway.id, 'hallway-2.png', project.options);
  assert.deepEqual(fs.readdirSync(media), ['hallway.png'], 'another picture of the place takes the closer parts of the old one along, and the old one can be taken back');
});

test('a storyboard with a broken bracket keeps its other scenes', () => {
  const story = readScript(exampleFor({}).answer, 8);
  const scene = (n) => `{"line": ${n}, "place": "the hill", "who": ["Otto the snail", "a stranger"], "things": [{"what": "a cup", "where": "on his shell"}], "start": "Otto sits on the hill.", "action": "Otto looks up.", "end": "Otto leans forward.", "size": "close-up", "camera": "slow zoom in", "why": "to see him"}`;
  const answer = `{"year": null, "places": [{"name": "the hill", "looks": "a green hill"}], "others": [], "scenes": [${[1, 2, 3, 4].map(scene).join(',')}, {"line": 5, "place": , ${[6, 7, 8].map(scene).join(',')}`;
  const board = readBoard({ places: objectsOf(answer, 'places', 'others'), others: [], scenes: objectsOf(answer, 'scenes') }, story);
  assert.equal(board.plans.length, 8);
  assert.deepEqual([board.plans[0].who, board.plans[0].size, board.plans[0].camera], [['Otto'], 'close', 'push in'], 'names and camera words are understood');
  assert.equal(board.plans[4].start, story.lines[4].text, 'a lost scene shows what its line says');
  assert.equal(board.plans[4].place, 'the hill');
  // Without any storyboard the pictures show the words of the lines, and whoever a line talks about is still in them.
  const none = readBoard({ scenes: story.lines.map((l, i) => ({ line: i + 1, start: l.text, action: l.text })) }, story);
  assert.deepEqual(none.plans.map((p) => p.who.join()), ['Otto', 'Otto', 'the broom man', 'Otto', 'Otto', 'Otto', 'the broom man', 'Otto']);
  assert.equal(readBoard({ scenes: [] }, story), null);
});

test('whoever the words of a picture show is in it, and nobody else', () => {
  const story = readScript(exampleFor({}).answer, 8);
  const starts = [["Otto's painted face can be seen through the glass.", ['Otto']], ['Otto waits behind the glass.', ['Otto']], ["Otto's empty chair stands by the window.", []], ['The broom man sleeps.', ['the broom man']], ['A bottle rolls away.', []]];
  const board = readBoard({ scenes: story.lines.map((_, i) => ({ line: i + 1, who: [], start: starts[i % 5][0], action: 'It moves.' })) }, story);
  assert.deepEqual(board.plans.slice(0, 5).map((p) => p.who), starts.map(([, who]) => who));
  // What the model says about a scene counts more.
  assert.deepEqual(readBoard({ scenes: story.lines.map((_, i) => ({ line: i + 1, who: ['the broom man'], start: 'The broom man looks for Otto.' })) }, story).plans[0].who, ['the broom man']);
});

test('the first and the last scene show somebody from the story', () => {
  const empty = plan({ who: [], things: [{ what: 'a door', where: 'in the wall' }], start: 'A door stands closed in the wall.' });
  const check = (plans, people = ['Otto']) => told(planner.check({ lines: [], people }, plans));
  assert.match(check([empty, plan(), empty]), /Nobody is in the first scene\. Show Otto at once[^]*Nobody is in the last scene\. Show Otto there/);
  assert.equal(check([plan(), empty, plan({ start: 'Otto lies on the floor.' })]), '');
  assert.doesNotMatch(check([empty, plan(), empty], []), /Nobody is in the/, 'what somebody sees with their own eyes needs nobody');
});

test('nobody has to paint a smell, and what somebody always wears cannot get lost', () => {
  const story = readScript(exampleFor({ shape: 'always', remembers: true, firstPerson: true }).answer, 6, 'always');
  story.who = { name: 'my grandfather', looks: "a small man, always wearing a faded blue fisherman's sweater" };
  const things = [
    { what: 'The smell of salt and wood', where: 'permeating the air' }, { what: 'distant voices', where: 'behind the door' }, { what: 'a surprised expression', where: 'on his face' },
    { what: "a faded blue fisherman's sweater", where: "worn on my grandfather's shoulders" }, { what: 'a music box', where: 'on the shelf' },
  ];
  const kept = (all) => readBoard({ scenes: story.lines.map((_, i) => ({ line: i + 1, who: ['my grandfather'], things: all, start: 'My grandfather sits by the window.' })) }, story, { firstPerson: true }).plans[0].things.map((t) => t.what);
  assert.deepEqual([kept(things.slice(0, 3)), kept(things.slice(3))], [[], ['a music box']]);
  assert.deepEqual(kept([{ what: 'his blue sweater', where: 'on a hook behind the door' }]), ['his blue sweater'], 'taken off, it is a thing like any other');
  assert.deepEqual(kept([{ what: 'blue sweater', where: 'on my grandfather' }]), []);
});

test('a place that is described again for every scene is one place', () => {
  const story = readScript(exampleFor({ shape: 'always', remembers: true, firstPerson: true }).answer, 6, 'always');
  const looks = ['on the grey lake', 'seen from lower', 'from the stern', 'from the bow'].map((how) => ({ name: 'The boat', looks: `an old wooden boat ${how}` }));
  const read = (scenes) => readBoard({ places: [{ name: 'the dock', looks: 'a wooden dock' }, ...looks, { name: 'my closet', looks: 'a narrow closet' }], scenes: story.lines.map((_, i) => ({ line: i + 1, place: scenes[i] ?? 'the boat', start: 'A gull sits on the mast.' })) }, story, { firstPerson: true }).places;
  const places = read(['the dock', 'the boat', 'the boat', 'my closet']);
  assert.deepEqual(places.map((p) => p.name), ['the dock', 'The boat', 'my closet']);
  assert.equal(places[1].looks, 'an old wooden boat on the grey lake');
  assert.deepEqual(read([]).map((p) => p.name), ['The boat'], 'nobody paints a place that no scene uses');
});

test('a fifth place is no other place, and a memory may end back then', () => {
  const story = readScript(exampleFor({ shape: 'always', remembers: true, firstPerson: true }).answer, 6, 'always');
  const places = ['the yard', 'the hall', 'the stairs', 'the attic', 'the roof'].map((name) => ({ name, looks: `${name} of an old brick house with green doors and evening light from the left` }));
  const read = (last) => readBoard({ places, scenes: story.lines.map((_, i) => ({ line: i + 1, place: places[Math.min(i, 4)].name, start: 'A gull sits there.', ...(i === 5 && last) })) }, story, { firstPerson: true });
  assert.deepEqual(read().plans.map((p) => p.place), ['the yard', 'the hall', 'the stairs', 'the attic', 'the roof', 'the roof']);
  assert.equal(read().plans[5].today, true, 'the last scene of a memory is about today');
  assert.equal(read({ today: false }).plans[5].today, undefined);
  const check = (board) => told(planner.check({ lines: story.lines.map((l) => l.text), places, back: board.plans[5].today === true }, board.plans));
  assert.match(check(read()), /Line 6 is about today, but its scene is still in "the roof"/);
  assert.doesNotMatch(check(read({ today: false })), /is about today/);
});

test('the picture model knows nobody by name, and whoever looks different is copied from the clean picture again', async () => {
  const { unnamed, whatIs } = await import('../src/production/words.js');
  const known = [{ name: 'Otto', is: 'snail' }, { name: 'the gull', is: 'seagull' }, { name: 'my dad', is: 'man' }, { name: 'Carl', is: 'snowman' }, { name: 'Strawberry Carl', is: 'figure' }, { name: 'Zed', is: '' }];
  assert.equal(unnamed("Otto's headband is red. The gull flies behind Strawberry Carl and Carl.", known), "The snail's headband is red. The seagull flies behind the figure and the snowman.");
  assert.equal(unnamed('An ottoman beside Zed. His dad waits.', known), 'An ottoman beside Zed. The man waits.');
  for (const [looks, is] of [['a fat old king with a long white beard', 'fat old king'], ['a red brick building with a flat roof', 'red brick building'], ['a narrow wooden bed with a red blanket', 'narrow wooden bed'], ['a man standing with a dog', 'man']]) assert.equal(whatIs(looks), is);

  const { sameAgain, setRedrawn, setWritten, whoIsIn } = await import('../src/assets.js');
  const { orderPrompt, takesAway } = await import('../src/writer.js');
  const project = { id: '11111111-2222-4333-8444-555555555558', story: {}, options: { look: 'cartoon' } };
  setWritten(project, [
    { kind: 'character', name: 'Hector', description: 'a small round brown hedgehog with a yellow scarf.' }, { kind: 'character', name: 'Grandma', description: 'a plump old grey hedgehog with a flowered bag' },
    { kind: 'character', name: 'the three pigs', description: 'three small pink pigs in striped pyjamas' }]);
  const scene = { plan: plan({ who: ['Grandma', 'Hector', 'the three pigs'] }), visual: 'Grandma waves at Hector, and the three pigs look on.' };
  assert.equal(sameAgain(project, scene), null, 'nobody has a clean picture yet');
  project.assets.forEach((a, i) => setRedrawn(project, a.id, `${i}.png`, project.options));
  const same = sameAgain(project, scene, '', 3);
  assert.deepEqual([same.names, same.files], [['Grandma', 'Hector'], ['1.png', '0.png']], 'three pigs are not one person');
  assert.match(same.order, /^The plump old grey hedgehog is the one from image 2, a plump old grey hedgehog with a flowered bag\. .* The small round brown hedgehog is the one from image 3, a small round brown hedgehog with a yellow scarf\. /);
  assert.deepEqual([sameAgain(project, scene).names, sameAgain(project, scene, "that's not Hector").names], [['Grandma'], ['Hector']]);
  assert.match(orderPrompt('Grandma waves at Hector.', "Hector's scarf is gone", whoIsIn(project, scene)).user,
    /^The picture: The plump old grey hedgehog waves at the small round brown hedgehog\. .*The small round brown hedgehog is a small round brown hedgehog with a yellow scarf\..*\nRemark: "The small round brown hedgehog's scarf is gone"\nOrder:$/);
  // What the scene is about only goes away when the remark names it.
  const farm = 'The farmer stands in the wheat with a wooden hay fork in one hand. His eyes are narrow. a big farmer with a green cap';
  for (const [order, remark, wrong] of [
    ["Remove the hay fork from the farmer's hand. The hand is large and brown.", 'there is something weird on his hand', true], ['Remove the green cap.', 'whats that on his head', true],
    ['Remove the hay fork. The wheat goes on there.', 'the fork looks silly', false], ['Remove the eyes from the wheat. The wheat goes on there.', 'why does the wheat have eyes', false],
    ['Remove the object at the left edge of the picture. The wheat goes on there.', 'whats that thing on the left', false], ["The farmer's hand is a bare hand with five fingers.", 'there is something weird on his hand', false],
  ]) assert.equal(takesAway(order, farm, remark), wrong, order);
});

test('"the three pigs" are three, and a crowd is painted from its words', async () => {
  const { countedIn, howManyAre, isCrowd, onceEach } = await import('../src/production/words.js');
  for (const [count, name, looks] of [
    [3, 'the three pigs'], [3, 'the big clouds', 'three big fat clouds with round faces'], [Infinity, 'the neighbours', 'an old man in a white shirt, two women in summer dresses'], [10, 'the passengers', 'about ten very different people in warm coats'], [2, 'Mom and Dad'], [2, 'the cook and the waiter'],
    [2, 'the old couple'], [4, 'The Bridge Club', 'four old ladies in cardigans'], [Infinity, 'pigeons', 'a flock of grey pigeons'], [3, 'the boys next door', 'three boys in football shirts'], [Infinity, "Grandma's cats"], [Infinity, 'the crew'], [20, 'the class', 'twenty kids in school uniforms'], [Infinity, 'the wolf pack', 'grey wolves with yellow eyes'],
    [0, 'Otto'], [0, 'the boss', 'a large man'], [0, 'Socks', 'a black cat with white paws'], [0, 'my uncle James'], [0, 'the walrus'], [0, 'the robot', 'two metres tall, thin'], [0, 'Leo', 'three years old, with a red cap'], [0, 'the black and white cat'],
    [0, 'the snowman', 'three snowballs with a carrot nose'], [0, 'the man with the hat and cane'], [0, 'the family dog', 'a brown dog'], [0, 'Boots', 'a pair of old boots with a face'], [0, 'the girl', 'a girl of eight years in red boots'], [0, 'the finish line', 'a grassy hill with two wooden posts'], [0, 'the rubber band', 'a red rubber band with eyes'], [0, 'Strawberry Carl', 'three big scoops of pink ice cream with a carrot nose'],
  ]) assert.equal(howManyAre(name, looks), count, `${name}: ${looks}`);
  assert.deepEqual([isCrowd('the neighbours'), isCrowd('the three pigs'), isCrowd('Otto')], [true, false, false]);
  assert.equal(onceEach(['Otto', 'the cook'], 'in the picture'), 'There is exactly one Otto and one cook in the picture.');
  assert.equal(onceEach(['Bruno', 'the three pigs']), 'There is exactly one Bruno. The three pigs are there just once.');
  // The picture model can't count, so somebody has to, but only what is there to be seen.
  for (const [text, count] of [['Three tall, blue glass vases stand on the table.', 'three tall blue glass vases'], ['Four minutes later six birds land on the roof', 'six birds'], ['Bruno. the three pigs', 'three pigs'], ['5 red balloons', '5 red balloons']]) assert.equal(countedIn(text), count);
  for (const text of ['He pressed it eleven times, for three years', 'two vases', 'forty cats', 'three of them wait', 'At seven the lights go on', 'It was ten, and nobody came', 'three scissors', '', null]) assert.equal(countedIn(text), null, text);

  const { isDrawnHere, referencesFor, setRedrawn, setWritten, sheetPrompt, toRedraw } = await import('../src/assets.js');
  const project = { id: '11111111-2222-4333-8444-555555555559', story: {}, options: { look: 'cartoon' } };
  setWritten(project, [
    { kind: 'character', name: 'Bruno', description: 'a large grey wolf in a blue apron' }, { kind: 'character', name: 'the three pigs', description: 'three small pink pigs in striped pyjamas' },
    { kind: 'character', name: 'the neighbours', description: 'about ten people of all ages in summer clothes' }]);
  const [bruno, pigs, neighbours] = project.assets;
  assert.match(sheetPrompt(pigs, project.options), /These are the three pigs, exactly three of them, side by side .*with calm faces/);
  assert.match(sheetPrompt(bruno, project.options), /This is Bruno, one single figure/);
  assert.deepEqual([bruno, pigs, neighbours].map(isDrawnHere), [true, true, false]);
  const scene = { plan: plan({ who: ['Bruno', 'the three pigs'] }), visual: 'Bruno carries the three pigs past the neighbours.' };
  assert.equal(toRedraw(project, scene).name, 'Bruno');
  setRedrawn(project, bruno.id, 'bruno.png', project.options);
  assert.equal(toRedraw(project, scene).name, 'the three pigs');
  setRedrawn(project, pigs.id, 'pigs.png', project.options);
  assert.equal(toRedraw(project, scene), undefined, 'ten people side by side would be too small to copy');
  const { files, says } = referencesFor(project, scene);
  assert.deepEqual(files, ['bruno.png', 'pigs.png']);
  assert.match(says, /There is exactly one Bruno in the new picture, .*Image 2 shows the three pigs\. They are in the new picture just once, exactly three of them, each with the same face.*the neighbours: about ten people of all ages in summer clothes\./);

  assert.match(pictureOf(plan({ who: ['Puff', 'the big clouds'], start: 'Puff floats below the big clouds.' })), /Only Puff and the big clouds are in the picture, and nobody else\..*Medium shot: Puff and the big clouds take up/);
  assert.match(pictureOf(plan({ who: ['the big clouds'], start: 'The big clouds look down.', feeling: 'grumpy' })), /Only the big clouds are in the picture, and nobody else\. The faces show: grumpy\..*Medium shot: the big clouds take up .*The faces are in the upper half/);
  const crowded = pictureOf(plan({ who: ['Carl', 'the children'], start: 'Carl stands between the children.' }));
  assert.match(crowded, /There is only one Carl\./);
  assert.doesNotMatch(crowded, /only one children|nobody else/);
});

test('a street at night is not painted in the light of a late afternoon', async () => {
  const { lookWords, picturePrompt } = await import('../src/storyboard.js');
  const { sheetPrompt } = await import('../src/assets.js');
  const o = { look: 'film', kind: 'memory' };
  const at = (visual, says, scene = { plan: plan({ who: [] }) }) => picturePrompt({ visual, ...scene }, o, says);
  assert.match(at('A red bicycle leans against a wall. The place is the yard.', ''), /Photorealistic, warm late afternoon light, 35mm lens/);
  assert.match(at('A red bicycle leans against a wall. The place is the yard.', 'the yard: a small yard at night, with one lamp above the door.'), /Photorealistic, 35mm lens/);
  assert.match(at('Two hands hold a bowl in the light of a candle.', ''), /Photorealistic, 35mm lens/);
  assert.match(at('Two hands hold a bowl in the light of a candle.', '', {}), /warm late afternoon light/, 'without a plan everything stays as it was');
  for (const words of ['Every Sunday a snowman in a raincoat sits there', 'the fireman and a hen', 'a pale light blue wall and a yellow light wooden table']) assert.match(lookWords('film', words), /late afternoon/, words);
  for (const words of ['bare shelves and pale daylight from a shop window', 'a tent of blankets in warm yellow light']) assert.doesNotMatch(lookWords('film', words), /late afternoon/, words);
  for (const [look, words] of [['film3d', 'a lighthouse on a stormy night'], ['clay', 'a cosy bedroom at night'], ['camcorder', 'a hall in the morning']]) assert.doesNotMatch(lookWords(look, words, { empty: true }), / light[,.:]/, look);
  const street = { kind: 'place', name: 'our street', description: 'a quiet street of small houses on a warm summer night' };
  assert.doesNotMatch(sheetPrompt(street, o), /late afternoon/);
  assert.match(sheetPrompt({ ...street, description: 'a quiet street of small wooden houses' }, o), /late afternoon/);
});

test('light from one side gives a picture its depth, but the clean picture of somebody has none', async () => {
  const { lookWords, picturePrompt, styleWords } = await import('../src/storyboard.js');
  const { sheetPrompt } = await import('../src/assets.js');
  const side = /The light comes from one side and rolls softly over everything it touches/;
  const scene = { visual: 'Henry sits on a stool. The place is the terrace.', plan: plan({ who: ['Henry'], start: 'Henry sits on a stool.' }) };
  for (const look of ['real', 'film', 'film3d']) {
    const o = { look, kind: 'story' };
    assert.match(picturePrompt(scene, o, ''), side, look);
    assert.match(sheetPrompt({ kind: 'place', name: 'the terrace', description: 'a terrace by the sea' }, o), side, look);
    assert.doesNotMatch(sheetPrompt({ kind: 'character', name: 'Henry', description: 'an old man with a white beard' }, o), side, look);
  }
  for (const look of ['clay', 'cartoon', 'puppet', 'camcorder']) assert.doesNotMatch(lookWords(look, ''), side, look);
  // The writer is told the style, and not how a photograph is made.
  assert.equal(styleWords('real'), 'Photorealistic, natural light, true-to-life colours and textures, like a frame from a well shot video');
});

test('a scene is painted in its own place, without whoever is only looked for', async () => {
  const { referencesFor, setRedrawn, setWritten } = await import('../src/assets.js');
  const { isShown } = await import('../src/production/words.js');
  const project = { id: '11111111-2222-4333-8444-555555555561', story: {}, options: { look: 'cartoon' } };
  setWritten(project, [
    { kind: 'character', name: 'Henry', description: 'an old man with a white beard' }, { kind: 'character', name: 'the gull', description: 'a big white gull with grey wings' },
    { kind: 'place', name: 'the pool', description: 'a blue pool with a green hedge' }, { kind: 'place', name: 'the slide', description: 'the top of a yellow slide' }, { kind: 'place', name: 'the fort', description: 'a fort of striped blankets over chairs, with one yellow flashlight' }]);
  for (const a of project.assets) setRedrawn(project, a.id, `${a.name.split(' ').at(-1)}.png`, project.options);
  const made = (visual, more) => referencesFor(project, { visual, plan: plan({ who: ['Henry'], size: 'wide', ...more }) }, undefined, 4);
  assert.deepEqual(made('Henry stands on the slide and looks at the pool. The place is the slide.', { place: 'the slide' }).files, ['Henry.png', 'slide.png']);
  assert.deepEqual(made('Henry looks out over the pool.', { place: 'the slide' }).files, ['Henry.png', 'pool.png'], 'words that somebody changed by hand count more than the plan');
  assert.deepEqual(made('Henry looks for the gull. The place is the pool.', { place: 'the pool' }).files, ['Henry.png', 'pool.png']);
  assert.deepEqual(made('Henry looks at the gull. The place is the pool.', { place: 'the pool' }).files, ['Henry.png', 'gull.png', 'pool.png']);
  for (const away of ['He waits at the window for the gull.', 'He thinks of the old gull.', 'He opens a letter from the gull.', 'The roof is empty without the gull.']) assert.equal(isShown('the gull', away), false, away);
  for (const there of ['The gull looks for a sandwich.', 'He waits for the gull. The gull lands on the roof.', 'He shouts, and the gull asks for more.']) assert.equal(isShown('the gull', there), true, there);
  // Of the many blankets one is lifted. Of the one flashlight there must not be a second one.
  const { says } = made('Henry lifts a blanket. The place is the fort.', { place: 'the fort', things: [{ what: 'a striped blanket', where: "in Henry's left hand" }, { what: 'a yellow flashlight', where: "in Henry's right hand" }] });
  assert.match(says, /exactly one yellow flashlight/);
  assert.doesNotMatch(says, /exactly one striped blanket/);
});
test('a name inside a longer name is somebody or something else', async () => {
  const { referencesFor, setRedrawn, setWritten } = await import('../src/assets.js');
  const project = { id: '11111111-2222-4333-8444-555555555560', story: {}, options: { look: 'cartoon' } };
  setWritten(project, [
    { kind: 'character', name: 'Carl', description: 'a white snowman with a black hat' }, { kind: 'character', name: 'Strawberry Carl', description: 'a pink snowman of ice cream' }, { kind: 'place', name: "Carl's garden", description: 'a green garden behind a wooden house' }]);
  for (const a of project.assets) setRedrawn(project, a.id, `${a.kind}-${a.name.length}.png`, project.options);
  const shown = (visual, who) => referencesFor(project, { visual, ...(who && { plan: plan({ who, size: 'wide' }) }) }, undefined, 4).files;
  assert.deepEqual(shown("Strawberry Carl waves. The place is Carl's garden.", ['Strawberry Carl']), ['character-15.png', 'place-13.png']);
  assert.deepEqual(shown('Strawberry Carl waves at Carl.', ['Strawberry Carl', 'Carl']), ['character-15.png', 'character-4.png']);
  assert.deepEqual(shown("Carl's black hat floats in a puddle. Nobody is in the picture. The place is Carl's garden.", []), ['place-13.png'], 'his hat does not show him');
  assert.deepEqual(shown("Carl's hand holds a flower. The place is Carl's garden.", []), ['character-4.png', 'place-13.png']);
  // The writer brings him along as somebody of his own, but "Otto the snail" stays Otto.
  const story = { title: 'Just One Day', who: { name: 'Carl', looks: 'a small round white snowman with a carrot nose and a black hat' }, others: [], lines: ['Carl wants to see the summer.', 'He melts.', 'Somebody builds him again.'].map((text) => ({ text })) };
  const others = [{ name: 'Strawberry Carl', looks: 'a small round snowman of pink strawberry ice cream with a carrot nose and a black hat' }, { name: 'Carl the snowman', looks: 'a small round white snowman with a carrot nose' }, { name: 'little Carl', looks: 'a small round white snowman with a black hat' }, { name: 'the mayor', looks: 'a tall man with a golden chain' }];
  const board = readBoard({ places: [{ name: 'the garden', looks: 'a green garden' }], others, scenes: [['Carl the snowman'], ['little Carl'], ['Strawberry Carl', 'Carl']].map((who, i) => ({ line: i + 1, place: 'the garden', who, start: 'A sunny day.' })) }, story);
  assert.deepEqual(board.others.map((o) => o.name), ['Strawberry Carl'], 'and nobody who is in no scene');
  assert.deepEqual(board.plans.map((p) => p.who), [['Carl'], ['Carl'], ['Strawberry Carl', 'Carl']]);
});

test('a place that carries the name from the example gets its own', () => {
  const story = readScript(exampleFor({ shape: 'always', remembers: true, firstPerson: true }).answer, 6, 'always');
  const read = (looks, told = story) => readBoard({ places: [{ name: 'The finish line', looks }], scenes: told.lines.map((_, i) => ({ line: i + 1, place: 'the finish line', start: 'A gull sits near the finish line.' })) }, told, { firstPerson: true });
  for (const [looks, name] of [['a small wooden dock, grey wood, a boat', 'the small wooden dock'], ['A dark, plush cinema with red seats', 'the plush cinema'], ['the kitchen of an old house, yellow walls', 'the kitchen'], ['an overgrown garden behind the house', 'the overgrown garden'], ['a small wooden dock jutting into a grey lake, reeds along the edge', 'the small wooden dock'], ['a narrow road winding up a grassy hill, tall weeds', 'the narrow road'], ['an old house overlooking the sea', 'the old house']]) {
    const { places, plans } = read(looks);
    assert.deepEqual([places[0].name, plans[0].place, plans[0].start], [name, name, `A gull sits near ${name}.`]);
  }
  const race = { ...story, lines: story.lines.map((l, i) => (i ? l : { ...l, text: 'Every summer we ran one race.' })) };
  assert.equal(read('a white line across the path', race).places[0].name, 'The finish line', 'in a story about a race it is right');
  // The last line says by itself that it is about today, also in a story that is not built that way.
  const ends = (line) => readBoard({ scenes: story.lines.map((_, i) => ({ line: i + 1 })) }, { ...story, shape: 'plan', lines: [...story.lines.slice(0, -1), { ...story.lines.at(-1), text: line }] }).plans.at(-1).today;
  assert.deepEqual([ends('It is a car park now, and I still slow down.'), ends('Nobody ever told her.')], [true, undefined]);
});

test('a memory ends today, in a place of its own', () => {
  const today = readScript(exampleFor({ shape: 'always', remembers: true, firstPerson: true }).answer, 6, 'always');
  const prompt = (story) => boardPrompt({ story, firstPerson: true, style: 'real life', brief: { what: 'memories', seconds: 5, remembers: true, wishes: [] } }).system;
  assert.match(prompt(today), /Line 6 is about today, many years later\. It has a place of its own/);
  // Another way of telling may end today or not, so there it is only said for the case that it does.
  assert.match(prompt({ ...today, shape: 'plan' }), /- A line about today, many years later, has a place of its own/);
  const plans = [plan({ place: 'the dock' }), plan({ place: 'the boat' }), plan({ place: 'the dock' })];
  assert.match(told(planner.check({ lines: [], back: true }, plans)), /Line 3 is about today, but its scene is still in "the dock" from back then/);
  assert.equal(told(planner.check({ lines: [], back: true }, [...plans.slice(0, 2), plan({ place: 'the hallway today' })])), '');
  // When the writer still leaves it there, what stands in that scene makes the place. The other scenes stay where they are.
  const board = { places: [{ name: 'the dock', looks: 'a grey wooden dock' }], plans: [...plans.slice(0, 2), plan({ who: [], place: 'the dock', things: [{ what: 'a closet door', where: 'slightly ajar' }], start: 'Warm light falls out of the closet.' })] };
  const made = endToday(board);
  assert.deepEqual(made.plans.map((p) => p.place), ['the dock', 'the boat', 'the place today']);
  assert.deepEqual(made.places.at(-1), { name: 'the place today', looks: 'a closet door slightly ajar. Warm light falls out of the closet' });
  assert.equal(told(planner.check({ lines: [], back: true }, made.plans)), '');
  for (const same of [{ ...board, plans: board.plans.slice(1) }, { ...board, plans: [...plans.slice(0, 2), plan({ place: 'the hallway' })] }]) assert.equal(endToday(same), same);
  assert.equal(told(planner.check({ lines: [] }, plans)), '');
});

test('every scene needs a start, an action, an end, and a place for every object', () => {
  const found = told(planner.check({ lines: [] }, [plan({ end: '' }), plan({ things: [{ what: 'a cup' }] }), plan({ place: '' }), plan({ start: 'Otto sits calmly on the red counter.', end: 'Otto sits calmly on the red counter.' })]));
  assert.match(found, /Scene 1 has no "end"/);
  assert.match(found, /Scene 2 does not say where "a cup" is/);
  assert.match(found, /Scene 3 does not say where it is/);
  assert.match(found, /Scene 4 ends exactly as it starts/);
  // The picture shows the start, so two people need two places in it.
  const two = (start) => told(planner.check({ lines: [] }, [plan({ who: ['Otto', 'Clara'], start })]));
  assert.match(two('Otto sits alone in the last row.'), /Scene 1 does not say where Clara is when it starts/);
  for (const start of ['Otto sits in the last row, and Clara stands behind him.', 'They sit in the last row.', 'Otto holds her hand in the last row.']) assert.equal(two(start), '', start);
});

test('the picture names everybody once and says who else is not there', () => {
  const words = pictureOf(plan({ things: [{ what: 'a gold cup', where: 'on his shell' }], feeling: 'proud', size: 'close' }));
  assert.equal(words, 'Otto sits on the counter. A gold cup on his shell. Only Otto is in the picture, and nobody else. The face shows: proud. The place is the shop. Close-up of Otto, whose face is large and easy to read. The face is in the upper half of the picture.');
  assert.match(pictureOf(plan({ who: [], start: 'An empty shop.' })), /Nobody is in the picture\./);
  assert.doesNotMatch(pictureOf(plan({ who: [] }), { firstPerson: true }), /Nobody is/);
  assert.match(pictureOf(plan({ who: ['Otto', 'Clara'], size: 'close' })), /Only Otto and Clara are in the picture, .*of Otto and Clara, whose faces are large and easy to read\. The faces are in the upper half/);
});

test('a thing that the words of a picture name is not named as a second one', () => {
  const words = (what, start, where = 'in one of his hands') => pictureOf(plan({ start, things: [{ what, where }] })).split(/ (?:Only|There is only) /)[0];
  const holds = 'Otto holds a lantern in the rain.';
  for (const what of ['a lantern', 'the lantern', 'his lantern', 'lantern']) assert.equal(words(what, holds), holds, what);
  // How it looks is still told, but as the same one.
  assert.equal(words('a small yellow lantern', holds), `${holds} The small yellow lantern is in one of his hands.`);
  assert.equal(words('his old lantern', holds), `${holds} His old lantern is in one of his hands.`);
  assert.equal(words('hot dogs', 'Dogs fly through the air.', 'in the air'), 'Dogs fly through the air. The hot dogs are in the air.');
  assert.equal(words('a small yellow lantern', holds, ''), holds);
  assert.equal(words('a small yellow lantern', 'Otto walks in the rain.'), 'Otto walks in the rain. A small yellow lantern in one of his hands.');
  assert.equal(words('a TV', 'Otto sits in the kitchen.', 'on the wall'), 'Otto sits in the kitchen. A TV on the wall.');
  assert.equal(words('a TV', 'Otto sits in front of a TV.', 'on the wall'), 'Otto sits in front of a TV.');
  // Others of the same kind are more than the one in his hand.
  const carries = 'Otto carries a suitcase down the stairs.';
  assert.equal(words('another suitcase', carries, 'by the door'), `${carries} Another suitcase by the door.`);
  assert.equal(words('two suitcases', carries, 'by the door'), `${carries} Two suitcases by the door.`);
  assert.equal(words('two suitcases', 'Otto has a suitcase in each hand.', 'in his hands'), 'Otto has a suitcase in each hand.');
  assert.equal(words('two suitcases', 'Otto drops two heavy suitcases.', 'on the floor'), 'Otto drops two heavy suitcases.');
  assert.equal(words('a door that stands open', 'Otto walks towards a door.', 'at the end of the hall'), 'Otto walks towards a door. The door that stands open is at the end of the hall.');
});

test('whoever stands far behind the others is small in the picture', () => {
  const words = (start, who = ['Otto', 'Clara']) => pictureOf(plan({ start, who, size: 'medium' }));
  for (const start of ['Otto waits. Clara stands far away on the right.', 'Otto waits. Far behind him in the dark stands Clara.', 'Otto waits. On the other side of the river stands Clara.', 'Otto waits. Clara sits alone in the background.', 'Otto waits. In the background, Clara is asleep in her chair.', 'Clara waits on the other side of the river, and Otto holds the letter.']) {
    assert.match(words(start), /Medium shot: Otto takes up about two thirds of the height of the picture\. Clara is far away and much smaller\./, start);
  }
  // What somebody looks at far away says nothing about them, and somebody has to be near.
  for (const start of ['Otto waits. Clara looks at a light far away.', 'Otto waits. Clara stands behind him.', 'Otto and Clara stand far away on the hill.', 'Clara is not far away from Otto.', 'Clara\'s house is far away on the hill. Otto waits.',
    'Clara points at a ship that is far away. Otto waits.', 'Otto waves to Clara in the distance.', 'In the distance Clara sees a light. Otto waits.', 'Otto waits. Clara is looking far away.']) {
    assert.match(words(start), /Medium shot: Otto and Clara take up about two thirds of the height of the picture\. The faces/, start);
  }
  assert.match(words('Otto stands far away on the hill.', ['Otto']), /Medium shot: Otto takes up/);
});

test('a face that nobody can see is not described', () => {
  const words = (start, who = ['Otto']) => pictureOf(plan({ start, who, feeling: 'sad', size: 'close' }));
  for (const start of ['Otto stands on the dock, seen from behind.', 'Otto stands at the stove with his back to me.', 'Otto has a pot over his whole head.', 'Otto buries his face in his hands.']) {
    assert.doesNotMatch(words(start), /face shows|whose face|The face/, start);
    assert.match(words(start), /Close-up of Otto\. The head is in the upper half/);
  }
  for (const start of ['Otto sits with his back against the wall.', 'Otto holds an umbrella over his head.', 'Light shines out from behind Otto.']) assert.match(words(start), /The face shows: sad\. .*whose face is large/, start);
  // Of two, it counts who the face belongs to.
  assert.match(words('Otto looks at Clara. Clara is seen from behind.', ['Otto', 'Clara']), /The face of Otto shows: sad/);
  assert.doesNotMatch(words('Otto and Clara sit on a bench, seen from behind.', ['Otto', 'Clara']), /face/);
  for (const start of ['Clara, seen from behind, watches Otto.', 'Otto pulls at Clara, who hides her face.']) assert.match(words(start, ['Otto', 'Clara']), /The face of Otto shows: sad/, start);
  assert.doesNotMatch(words('Otto kneels beside Clara with his back to us.', ['Otto', 'Clara']), /face/);
});

test('somebody in a crowd is there once, and the crowd may stay', () => {
  const seen = pictureOf(plan({ who: ['Mrs. Plum'], start: 'Mrs. Plum stands in her living room. Forty cats sit on the sofa behind her.' }));
  assert.match(seen, /There is only one Mrs\. Plum\./);
  assert.doesNotMatch(seen, /nobody else/);
  assert.match(motionOf(plan({ end: 'Mrs. Plum beams.' })), /At the end, Mrs\. Plum beams\./);
});

test('neighbouring scenes are never equally close, and the camera never goes back and forth', () => {
  assert.deepEqual(['static', 'dolly in', 'slow push-in', 'pulls back', 'tracking shot', 'pan to the left', 'tilts down'].map(cleanMove), ['still', 'push in', 'push in', 'pull back', 'follow', 'pan left', 'tilt down']);
  assert.deepEqual(['extreme close-up', 'establishing shot', 'waist up', ''].map(cleanSize), ['close', 'wide', 'medium', 'medium']);
  const raw = () => [plan(), plan({ camera: 'push in', why: 'to see his face' }), plan({ camera: 'pull back', why: 'to show the shop' }), plan({ place: 'the hill' })];
  const wrong = raw();
  assert.match(told(camera.check({ scenes: wrong }, wrong)), /Scenes 1 and 2 show the same characters in the same place from the same distance[\s\S]*straight back/);
  const right = direct(raw());
  assert.equal(told(camera.check({ scenes: right }, right)), '');
});

test('a scene without any light is caught, because its picture would be black', () => {
  const dark = (start) => told(camera.check({ scenes: [plan({ start })] }, [plan({ start })]));
  for (const start of ['The cinema is completely dark after the bulb exploded.', 'Otto sits alone in the darkness and looks lost.', 'The lights are out, and the room is totally dark.']) assert.match(dark(start), /Scene 1 is so dark that its picture would be black/, start);
  for (const start of ['The cinema is completely dark, and only the green glow of a sign falls on the seats.', 'Otto still sits in the dark cinema and looks up.', 'A nearly black cat sits on the white sofa.', 'Five fishing boats sail in the dark.']) assert.equal(dark(start), '', start);
});
// The first planned clip from a Mac: told that the camera slowly moves closer, the video AI came more than twice as close in four seconds, and
// the vases that the line speaks of were gone. A still camera stood still.
test('coming a little closer is left to the edit, and a camera that runs away is noticed', () => {
  for (const camera of ['push in', 'pull back']) {
    const motion = motionOf(plan({ camera }));
    assert.match(motion, /The camera stands still\./);
    assert.doesNotMatch(motion, /closer|back/);
    assert.equal(movesInTheEdit({ camera }, motion), true);
    assert.equal(movesInTheEdit({ camera }, 'Otto waves. The camera slowly moves closer.'), false, 'a clip from before that moves by itself');
  }
  assert.equal(movesInTheEdit({ camera: 'still' }, motionOf(plan({ camera: 'still' }))), false);
  // Somebody's own eyes don't zoom. They take a step.
  assert.match(motionOf(plan({ camera: 'push in' }), { firstPerson: true }), /The view moves only a little closer/);
  assert.equal(movesInTheEdit({ camera: 'push in' }, motionOf(plan({ camera: 'push in' }), { firstPerson: true })), false);
  for (const was of ['The camera slowly moves closer.', 'The camera slowly moves back and shows more of the place.', 'The view slowly turns to the left.', 'The camera moves along with them.', 'The camera stands still.']) {
    assert.equal(standStill(`Otto waves. ${was} At the end, he sits.`), 'Otto waves. The camera stands still. At the end, he sits.');
  }
  assert.equal(standStill('Otto waves.'), 'Otto waves.');
  // A scene that was planned before, for its next clip.
  assert.equal(inTodaysWords('Otto waves. The camera slowly moves closer. A soft wind.', { camera: 'push in' }), 'Otto waves. The camera stands still. A soft wind.');
  assert.equal(inTodaysWords('Otto waves. The view slowly moves closer.', { camera: 'push in' }, true), 'Otto waves. The view moves only a little closer, as with one small step.');
  for (const [motion, camera] of [['The camera slowly moves closer.', 'still'], ['The camera slowly turns to the left.', 'pan left'], ['The camera comes nearer and nearer.', 'push in']]) assert.equal(inTodaysWords(motion, { camera }), motion);
  assert.equal(inTodaysWords('The camera slowly moves closer.', null), 'The camera slowly moves closer.', 'a scene that was never planned');
  // The edit adds nothing to a clip whose camera came closer by itself.
  assert.deepEqual([[1, 1.5, 2.2], [1, 0.8], [1, 1.04, 1.02], [], undefined].map(movedItself), [true, true, false, false, false]);

  const [real, stood] = [[1, 1.09, 1.19, 1.38, 1.64, 1.98, 2.18, 2.22], [1, 1.01, 1.02, 1.04, 1.05]];
  assert.deepEqual(ranAway(real, { camera: 'push in' }), { what: 'closer', times: 2.22 });
  for (const camera of ['still', 'push in', 'pan left']) assert.equal(ranAway(stood, { camera }), null);
  assert.equal(ranAway(real, { camera: 'follow' }), null, 'whoever walks along comes closer to what is behind them');
  assert.equal(ranAway([1, 1.3, 1.6], { camera: 'push in' }, true), null, 'one step of the viewer');
  assert.equal(ranAway([1, 1.3, 1.6], { camera: 'still' }, true).what, 'closer');
  assert.equal(ranAway([1, 0.8, 0.6], { camera: 'pull back' }).what, 'further');
  assert.equal(ranAway(undefined, { camera: 'still' }), null, 'a clip that nobody measured');
  assert.equal(ranAway([1, 1.5, 2], { camera: 'still', action: 'Grandpa walks up to me and holds out the key.' }, true), null, 'somebody who comes closer grows');
  assert.equal(ranAway([1, 1.5, 2], { camera: 'still', action: 'Otto walks towards the hill.' }).what, 'closer');
});

test('whoever jumps from pose to pose is noticed, and whoever moves is not', () => {
  // Measured in clips of the video AI: a cat that turned its head in two jerks, the same cat turning it once, a walk, and hardly anything.
  const jerky = [1, 1, 1, 1, 6, 22, 59, 44, 5, 1, 1, 1, 1, 1, 6, 39, 39, 28, 11, 1, 1, 1, 1, 1];
  assert.equal(inJerks(jerky), 2);
  for (const pace of [
    [2, 1, 3, 2, 2, 2, 2, 6, 2, 2, 2, 1, 1, 2, 2, 2, 1, 2, 2], [1, 2, 3, 6, 9, 9, 9, 17, 12, 27, 24, 21, 14, 9, 28, 52, 18], [1, 1, 1, 1, 1, 40, 60, 30, 4, 1, 1, 1, 1, 1, 1], jerky.map((v) => v / 5), [], undefined,
  ]) assert.equal(inJerks(pace), 0, JSON.stringify(pace));
});

test('one movement a scene, only in words that say what does happen', () => {
  assert.equal(motionOf(plan({ camera: 'follow', sound: 'a clink' }), { names: ['Otto'] }), 'Otto pushes a cup. The camera moves along with them. At the end, the cup lies on the floor. A clink.');
  assert.match(motionOf(plan({ camera: 'pan left' }), { firstPerson: true }), /The view slowly turns to the left/);
  const found = told(animation.check({ seconds: [5, 5, 5] }, [plan({ action: 'Otto does not move.' }), plan({ action: 'Otto jumps up, runs to the door, opens it, waves and then falls into the river' }), plan({ action: '' })]));
  assert.match(found, /Scene 1 says what does not happen \("not"\)/);
  assert.match(found, /Too much happens in scene 2/);
  assert.match(found, /Nothing moves in scene 3/);
  assert.deepEqual(animation.risks([plan({ action: 'Otto hugs the winner.' })]).map((r) => r.at), [0]);
  // A real clip: Bill opened the door of his jeep and climbed out, and the door was gone.
  const climbs = (action) => animation.check({ seconds: [5] }, [plan({ action, end: 'He looks at the hill.' })]).filter((p) => /climbs in or out/.test(p.text)).length;
  for (const action of ['Bill opens the door of the jeep and climbs out.', 'My father gets into the car and waves.', 'She steps out of the old bus.', 'Bill opens the door and steps out.']) assert.equal(climbs(action), 1, action);
  for (const action of ['She steps into the light.', 'The cat climbs into the box.', 'My hand opens the closet door further.', 'The bus rolls down the hill.']) assert.equal(climbs(action), 0, action);
  assert.equal(animation.risks([plan({ action: 'My hand opens the closet door further.' })]).length, 1);
  // The third test on the Mac: two small things in two seconds became poses with a jump between them. The shorter a scene is, the less fits into it.
  const much = (action, seconds) => animation.check({ seconds: [seconds] }, [plan({ action, end: 'He looks at the hill.' })]).filter((p) => /^Too much happens in scene 1 for/.test(p.text)).length;
  assert.deepEqual([2.5, 3.2, 5].map((s) => much('Kiln lifts the pot and shakes it, and only a little dust falls out.', s)), [1, 1, 0]);
  assert.deepEqual([2, 3].map((s) => much('Otto looks up, and his hat falls down.', s)), [1, 0]);
  assert.equal(much('Otto pushes the cup over the edge and looks straight ahead.', 2), 0);
});

test('objects stay where they are from one scene to the next', () => {
  const cup = (where) => [{ what: 'a gold cup', where }];
  const jump = [plan({ things: cup('on the counter'), action: 'Otto yawns.', end: 'Otto sleeps.' }), plan({ things: cup('under the door') })];
  assert.match(told(continuity.check({}, jump)), /"a gold cup" is on the counter in scene 1, and under the door at the start of scene 2/);
  const pushed = [plan({ things: cup('on the counter'), action: 'Otto pushes the cup away.' }), plan({ things: cup('under the door') })];
  assert.equal(told(continuity.check({}, pushed)), '');
  const worn = () => [plan({ things: cup("on Otto's shell"), action: 'Otto yawns.', end: 'Otto sleeps.' }), plan({ start: 'Otto wakes up.' })];
  assert.match(told(continuity.check({}, worn())), /Otto still has "a gold cup" at the end of scene 1, and it is gone in scene 2/);
  assert.equal(told(continuity.check({}, carryOn(worn()))), '', 'what somebody wears is carried on');
  assert.match(told(continuity.check({}, [plan(), plan({ who: ['Otto', 'Bea'], start: 'Otto looks up.' })])), /Bea is suddenly there in scene 2/);
});

test('an object only changes hands when somebody sees it', () => {
  const cup = (where) => [{ what: 'a gold cup', where }];
  const both = { who: ['Otto', 'the broom man'] };
  const story = (action, more = {}) => [plan({ ...both, things: cup("on Otto's shell"), action, end: 'Otto blinks.' }), plan({ ...both, things: cup("in the broom man's hands"), start: 'The broom man holds a gold cup.', ...more })];
  assert.match(told(continuity.check({}, story('Otto yawns.'))), /^Otto has "a gold cup" at the end of scene 1, and the broom man has it at the start of scene 2, but nobody sees how it changes hands/);
  for (const action of ['The broom man grabs the cup.', 'Otto gives the cup to the broom man.', 'Otto lifts the cup, and the broom man takes it.', 'Otto hands the broom man his cup.', 'Otto drops the cup.'])
    assert.equal(told(continuity.check({}, story(action))), '', action);
  assert.equal(told(continuity.check({ lines: ['', 'So the broom man takes his cup back.'] }, story('Otto yawns.'))), '', 'the line says it');
  // The way it went is written down for every scene, also when the object was not seen for a while.
  const far = [...story('Otto grins.').slice(0, 1), plan({ start: 'Otto slides along.' }), story('')[1]];
  assert.match(told(continuity.check({}, far)), /Otto has "a gold cup" at the end of scene 1, and the broom man has it at the start of scene 3/);
  assert.deepEqual(ledger(story('Otto gives the cup to the broom man.')).map(([t]) => [t.has, t.then]), [['Otto', 'the broom man'], ['the broom man', 'the broom man']]);
  // What was given away is in the new hands at once.
  const given = carryOn([plan({ ...both, things: cup("on Otto's shell"), action: 'Otto gives the cup to the broom man.' }), plan({ ...both, start: 'The broom man smiles.' })]);
  assert.deepEqual(given[1].things.map((t) => t.where), ["in the broom man's hands"]);
});

test('what somebody holds goes on as it was at the end of the scene before, and not into hands that are full', () => {
  const belt = plan({ things: [{ what: 'a yellow seat belt', where: "in Otto's hand, far out beside him" }], start: 'Otto holds a yellow seat belt.', action: 'Otto pulls the belt.', end: 'The yellow seat belt lies across Otto\'s belly, and he pats it.' });
  const next = (more = {}) => plan({ start: 'Otto looks ahead.', action: 'Otto blinks.', end: 'Otto smiles.', ...more });
  const carried = (...plans) => carryOn(plans).at(-1).things.map((t) => t.where);
  assert.deepEqual(carried(belt, next()), ["across Otto's belly"]);
  assert.deepEqual(carried(belt, next(), next({ start: 'Otto holds the wheel with both hands.' })), ["across Otto's belly"], 'it is not in his hands');
  // Where it was is only half of it: he still holds it, but no longer against the mirror.
  const cloth = plan({ things: [{ what: 'a white cloth', where: "in Otto's hand, on the round mirror" }], start: 'Otto holds a white cloth against the mirror.', action: 'Otto wipes the mirror.', end: 'The mirror shines.' });
  assert.deepEqual(carried(cloth, next()), ["in Otto's hand"]);
  assert.deepEqual(carried(cloth, next({ start: 'Otto holds the wheel with both of his long hands.' })), []);
  assert.deepEqual(carried(cloth, next({ who: ['Otto', 'Bea'], start: 'Bea pushes the car with both hands. Otto looks ahead.' })), ["in Otto's hand"], 'the full hands are hers');
  assert.equal(told(continuity.check({}, [cloth, next({ start: 'Otto holds the wheel with both hands.' })])), '', 'nobody asks where it is');
  // "The pot stands on the table" now, so nobody has it any more.
  const pot = plan({ things: [{ what: 'a clay pot', where: "in Otto's hands" }], start: 'Otto holds a clay pot.', action: 'Otto shakes the pot.', end: 'The clay pot stands on the table, and Otto sighs.' });
  assert.deepEqual(carried(pot, next()), []);
  assert.equal(told(continuity.check({}, [pot, next()])), '');
});

test('somebody in a photograph on the wall does not stand in the room', async () => {
  const { onlyPictured } = await import('../src/production/words.js');
  for (const [name, text, word] of [
    ['Grandma', 'A small framed photograph hangs beside the phone. It shows Grandma, a small woman with white curls, who laughs.', 'photograph'],
    ['my grandfather', 'An old photo of my late grandfather and me stands on the shelf.', 'photo'],
    ['the captain', 'A portrait of the old captain hangs above the door.', 'portrait'],
    ['Tim', 'A picture of Anna, Tim and Leo is pinned to the wall.', 'picture'],
    ['Grandpa', 'Grandma holds a photograph of Grandpa in both hands.', 'photograph'],
  ]) assert.equal(onlyPictured(name, text), word, text);
  for (const [name, text] of [
    ['Grandma', 'Grandma holds a photograph of Grandpa in both hands.'], ['Grandma', 'The photograph of Grandpa lies on the table, and Grandma looks at it.'],
    ['my grandfather', 'My grandfather sits in his chair under an old painting of a ship.'], ['Tim', 'Tim paints a picture with Anna.'], ['Otto', 'Otto smiles.'], ['Otto', 'A photograph hangs on the wall.'],
  ]) assert.equal(onlyPictured(name, text), '', text);
  // The writer puts them on the list all the same, or their name in the words is enough.
  const story = { title: 'Two Rings', who: { name: 'Grandma', looks: 'a small woman with short white curls and round glasses' }, others: [], lines: ['The phone rang twice.', 'That was Grandma.', 'It rang again.'].map((text) => ({ text })) };
  const scene = (line, who, start) => ({ line, place: 'the hall', who, things: [{ what: 'a red phone', where: 'on the table' }], start, action: 'The red phone rings.', end: 'The red phone is quiet.', size: 'close', camera: 'still' });
  const board = readBoard({ places: [{ name: 'the hall', looks: 'a narrow hall with a red phone on a table' }], scenes: [
    scene(1, ['Grandma'], 'A framed photograph of Grandma hangs above the red phone.'), scene(2, [], 'A photograph beside the phone shows Grandma.'), scene(3, [], 'Grandma sits beside the red phone.')] }, story, { firstPerson: true });
  assert.deepEqual(board.plans.map((p) => p.who), [[], [], ['Grandma']]);
  assert.doesNotMatch(pictureOf(board.plans[0], { firstPerson: true }), /Only Grandma is in the picture|The face shows/);
  // Her clean picture still says how the woman in the photograph looks.
  const { referencesFor, setRedrawn, setWritten } = await import('../src/assets.js');
  const project = { id: '11111111-2222-4333-8444-555555555558', options: { look: 'film' } };
  setWritten(project, [{ kind: 'character', name: 'Grandma', description: 'a small woman with short white curls' }]);
  setRedrawn(project, project.assets[0].id, 'grandma.png', project.options);
  const says = (visual) => referencesFor(project, { visual, plan: { size: 'medium' } }).says;
  assert.match(says('A framed photograph of Grandma hangs above the red phone.'), /Grandma as in the photograph: in the new picture Grandma is small and flat, inside the edges of that photograph/);
  assert.doesNotMatch(says('A framed photograph of Grandma hangs above the red phone.'), /exactly one Grandma/);
});

test('everybody and every place has one description that is good enough to draw twice', () => {
  const all = [{ kind: 'character', name: 'Otto', looks: 'a snail' }, { kind: 'character', name: 'Bea', looks: 'a small blue bird with a red scarf' }, { kind: 'character', name: 'Cleo', looks: 'a small blue bird with a red scarf' }, { kind: 'place', name: 'the shop', looks: 'a shop' }];
  const found = told(consistency.check({ scenes: [plan({ who: ['Otto', 'Dan'] }), plan({ who: ['Otto', 'Bea', 'Cleo'], place: 'the moon' })] }, all));
  for (const wrong of [/Otto is not described well enough/, /Bea and Cleo look almost the same/, /The place "the shop" needs more/, /Dan in scene 1 has no description/, /Scene 2 shows 3 characters/, /The place "the moon" in scene 2/]) assert.match(found, wrong);
});

test('a scene is as long as its line, and never too short to be seen', () => {
  assert.deepEqual([lengthFor(3), lengthFor(0.4), lengthFor(9)], [3.4, 2, 5]);
  const project = { setup: { seconds: 30 }, options: { pace: 'quick' }, scenes: [{ durationSec: 4 }, { durationSec: 4 }, { durationSec: 1 }] };
  const rows = editor.output(project, { voices: [2.65, 4.6, 0.5] });
  assert.deepEqual(rows.map((r) => [r.start, r.seconds]), [[0, 3], [3, 5], [8, 1.2]]);
  const found = told(editor.check(editor.input(project), rows));
  assert.match(found, /longer than the clip in scene 2/);
  assert.match(found, /The video is 9\.2 seconds long, and you asked for about 30/);
});

// ---------- In the app ----------
const SNAIL = {
  title: 'The Last Runner', year: null,
  who: ['Otto = a tiny green snail with a cracked yellow shell and a blue headband', 'the broom man = a tall thin man with a grey moustache and an orange vest'],
  plan: { Want: 'to cross one finish line, just once', Obstacle: 'the broom man is rolling up the finish line', Worse: 'he crashes into the prizes and wears the gold cup', Turn: 'the crowd chases its cup, so the race goes on', Ending: 'Otto crosses the line first, backwards' },
  places: [{ name: 'the finish line', looks: 'a grassy hill with a white line across the path, two wooden posts and orange evening light' }],
  shots: [
    ['Nobody had told Otto that the race ended four hours ago.', 'Otto sits alone at the bottom of the empty hill.', 'Otto stretches his neck towards the top.', {}],
    ['But the broom man is already rolling up the finish line.', 'The broom man bends over a white ribbon.', 'The broom man rolls the ribbon up with both hands.', { things: [{ what: 'a white ribbon', where: 'on the grass' }] }],
    ['So Otto lets go, crashes into the prizes and wears the cup.', 'Otto slides down the hill towards a table with a gold cup.', 'Otto hits the table and the cup lands on his shell.', { things: [{ what: 'a gold cup', where: 'on a small table' }] }],
    ['Otto crosses it first, backwards, and the winner calls it a tie.', 'Otto with the gold cup on his shell is one step before the line.', 'Otto slides backwards over the white line.', { things: [{ what: 'a gold cup', where: "on Otto's shell" }] }],
  ].map(([line, picture, motion, scene]) => ({ title: '', line, picture, motion, scene })),
};

// What the free writer was asked since the last time, without the question for five ways to tell the idea (it has none here, unless a test gives it some)
// and without the test that it takes before its first story, see viewer.test.js.
const wasAsked = () => tools.asked().filter((q) => !/five very different ways|You hear the words of one video\./.test(q));

test('a planned video keeps its story, and every scene knows how it starts and ends', async () => {
  tools.setAnswer(JSON.stringify(SNAIL));
  tools.asked();
  tools.loaded();
  const { run, p } = await made({ idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, options: { voice: '' }, then: 'pictures' });
  assert.equal(run.status, 'done', run.error);
  assert.equal(p.notice, null);
  assert.deepEqual([p.title, p.story.who.name, p.story.want, p.story.found], ['The Last Runner', 'Otto', 'to cross one finish line, just once', []]);
  const asked = wasAsked();
  assert.equal(asked.length, 13, 'three stories, each told to somebody who listens, every two of them in both orders, and the storyboard');
  assert.equal(tools.loaded(), 1, 'the model stays loaded for all of them');
  assert.doesNotMatch(asked[1], /finish line, just once/, 'whoever listens never sees the plan');
  assert.match(asked[6], /only one of them is made[^]*Story A\n1\. Nobody had told Otto[^]*Story B\n1\. Nobody/);
  assert.doesNotMatch(asked[6], /finish line, just once/, 'and whoever chooses does not either');
  assert.deepEqual(p.scenes.map((s) => s.title), ['The hook', 'What stops them', 'The turn', 'The ending']);
  assert.equal(p.story.shape, 'plan');
  const [first, , , last] = p.scenes;
  assert.deepEqual([first.plan.start, first.plan.who, first.plan.place], ['Otto sits alone at the bottom of the empty hill.', ['Otto'], 'the finish line']);
  assert.match(last.visual, /^Otto with the gold cup on his shell is one step before the line\. Only Otto is in the picture/);
  assert.match(first.motion, /^Otto stretches his neck towards the top\. The camera stands still\. At the end, /);
  // Two characters and the place are drawn once, alone, before the scenes that need them. No scene is copied as a whole.
  const jobs = comfy.log.map((g) => Object.values(g).find((n) => n.inputs.prompt).inputs);
  const sheets = jobs.filter((j) => !j.image);
  assert.deepEqual(sheets.map((j) => j.prompt.slice(0, 20)), ['a tiny green snail w', 'A grassy hill with a', 'a tall thin man with']);
  assert.equal(jobs.length, 7);
  assert.ok(jobs.filter((j) => j.image).every((j) => /There is exactly one (Otto|broom man) in the new picture/.test(j.prompt) && !/Use image \d only as the reference for the people/.test(j.prompt)));
  assert.deepEqual(p.assets.map((a) => [a.kind, a.name, a.written]), [['character', 'Otto', true], ['character', 'the broom man', true], ['place', 'the finish line', true]]);
  // The page sends the scenes back as it got them.
  const saved = await call('PUT', `/api/projects/${p.id}`, { scenes: p.scenes });
  assert.deepEqual(saved.scenes[2].plan, p.scenes[2].plan);
  assert.ok(saved.scenes.every((s) => saved.shots[s.id].picture), 'saving changes nothing');
  // Other words for somebody make only their pictures out of date.
  const after = await call('PUT', `/api/projects/${p.id}/assets/${p.assets[1].id}`, { description: 'a short round man with a red beard and an orange vest' });
  assert.deepEqual(after.scenes.map((s) => !!after.shots[s.id].picture), [true, false, true, true]);
});

test('the next video of the same kind is built in another way, and so is a new story for the same idea', async () => {
  tools.setAnswer(JSON.stringify(SNAIL));
  const { p } = await made({ idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, options: { voice: '' }, then: 'write' });
  assert.equal(p.story.shape, 'mistake');
  assert.ok(p.story.truth && p.story.belief && !p.story.want);
  tools.asked();
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'write' });
  for (;;) { const run = (await call('GET', '/api/status')).runs.find((r) => r.projectId === p.id && ['queued', 'running'].includes(r.status)); if (!run) break; await new Promise((r) => setTimeout(r, 25)); }
  assert.equal((await call('GET', `/api/projects/${p.id}`)).story.shape, 'three');
  assert.match(wasAsked()[0], /- Task: what the main character has to do three times/);
  const film = await made({ idea: 'A snail wants to win a race', mode: 'cinematic', setup: { seconds: 20 }, options: { voice: '' }, then: 'write' });
  assert.equal(film.p.story.shape, 'question', 'another kind of video has its own ways');
});

test('every finished story passes every check, is used once, and then the writer writes a new one', async () => {
  const { READY_PLANS, readyPlan } = await import('../src/production/ready.js');
  tools.setAnswer('no');
  for (const { idea, count, mode } of READY_PLANS) {
    assert.ok(readyPlan(idea, count, mode) && !readyPlan(idea, count, 'custom') && !readyPlan(idea, count + 1, mode), 'only in its own kind of video, with its own length');
    const { run, p } = await made({ idea, mode, wait: false, then: null });
    assert.equal(run.status, 'done', run.error);
    assert.equal(p.scenes.length, count);
    assert.deepEqual(p.story.found, [], 'nothing is wrong with it');
    assert.match(p.notice, /came with the app/);
    assert.ok(p.scenes.every((s) => s.plan?.start && s.plan.action && s.plan.end && s.narration));
    assert.ok(p.assets.some((a) => a.written && a.name === p.story.who.name));
    const { status } = await fetch(`http://127.0.0.1:${server.address().port}/api/projects/${p.id}/runs`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'write' }) });
    assert.equal(status, 202);
    for (let again; !again || ['queued', 'running'].includes(again.status); await new Promise((r) => { setTimeout(r, 25); })) again = (await call('GET', '/api/status')).runs.find((r) => r.projectId === p.id);
    assert.doesNotMatch((await call('GET', `/api/projects/${p.id}`)).notice, /came with the app/);
  }
});

test('a writer that stops after the plan gets it back and writes the lines for it', async () => {
  tools.setAnswer(JSON.stringify({ ...SNAIL, halfway: true }));
  tools.asked();
  const { p } = await made({ idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, options: { voice: '' }, then: 'write' });
  const asked = wasAsked();
  assert.equal(asked.length, 16, 'three times the plan, its lines and somebody who listens, then the choice in pairs and the storyboard');
  assert.match(asked[1], /The plan is finished and stays as it is:\nTitle: The Last Runner\nWho: Otto = [^]*\n\nNow write exactly 4 lines for it/);
  assert.doesNotMatch(asked[1], /Write the plan/, 'or it writes the plan once more');
  assert.deepEqual([p.story.who.name, p.story.found, p.scenes.map((s) => s.narration)], ['Otto', [], SNAIL.shots.map((s) => s.line)]);
});

test('a line that is too long or stiff is written again alone, and the rest of the story stays', async () => {
  const good = SNAIL.shots[2].line;
  const shots = SNAIL.shots.map((s, i) => (i === 2 ? { ...s, line: 'So Otto attempted to let go, crashes into the prizes and wears the cup.' } : s));
  tools.setAnswer(JSON.stringify({ ...SNAIL, shots, mend: { 1: '[loud] Nobody asked for this line.', 3: `[fast] ${good}` } }));
  tools.asked();
  const { p } = await made({ idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, options: { voice: '' }, then: 'write' });
  const asked = tools.asked();
  const small = asked.find((q) => q.includes('You correct single lines'));
  assert.match(small, /3\. \[\w+\] So Otto attempted to let go[^]*- Words that nobody says out loud are in line 3\. A friend would say "try" for "attempted"\.\n[^]*Write only line 3 again/);
  assert.deepEqual([p.scenes.map((s) => s.narration), p.story.found], [SNAIL.shots.map((s) => s.line), []], 'only the faulty line is another one');
  assert.equal(asked.filter((q) => /Write the plan, and then/.test(q)).length, 3, 'no story was written as a whole again');
});

test('a story can be about the idea in other words, and one about something else is written again', async () => {
  // "By accident" tells it as a mistake, whatever was told before. As a plan, the snail would be the one from the example.
  const write = async (about) => {
    tools.setAnswer(JSON.stringify({ ...SNAIL, about }));
    tools.asked();
    const { p } = await made({ idea: 'An old cinema opens its doors by accident', mode: 'cartoon', setup: { seconds: 15 }, options: { voice: '' }, then: 'write' });
    const asked = tools.asked();
    return [p.story.found, p.story.about, asked.filter((q) => /Asked for: An old cinema opens its doors by accident\n\nThe story: The Last Runner\n1\. /.test(q)).length, asked.filter((q) => /Write the plan, and then/.test(q)).length];
  };
  assert.deepEqual(await write('Yes.'), [[], 'An old cinema opens its doors by accident', 3, 3]);
  const [found, about, , plans] = await write('No.');
  assert.deepEqual([found.map((f) => /not about the idea any more/.test(f.text ?? f)), about, plans], [[true], undefined, 6]);
});

test('the free writer thinks of five ways to tell an idea first, and its stories tell the ones that are liked', async () => {
  const ways = [
    'Nobody has the heart to tell the snail that the race is over, so they roll the finish line back out.', 'Grandma holds the clock, and she only starts it when her snail arrives.',
    'The snail starts one day early and falls asleep on the finish line.', 'By an old rule, whoever comes last may choose the next race.', 'The snail carries the lamp for all the others, so he always comes last.',
  ];
  tools.setAnswer(JSON.stringify({ ...SNAIL, ways, likes: ['Grandma', 'lamp'] }));
  tools.asked();
  const { p } = await made({ idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, options: { voice: '' }, then: 'write' });
  const asked = tools.asked();
  assert.match(asked[0], /five very different ways[^]*Idea: A snail wants to win a race\n\nWrite five different ways/);
  assert.equal(asked.filter((q) => /^Video A: /m.test(q)).length, 20, 'every two of them, in both orders');
  assert.deepEqual(asked.filter((q) => /Write the plan, and then/.test(q)).map((q) => /\nIdea: (.*)\n\nWrite the plan/.exec(q)[1]), [ways[1], ways[4], ways[1]].map((way) => `A snail wants to win a race. ${way}`));
  assert.equal(p.idea, 'A snail wants to win a race');
  assert.deepEqual(p.story.found, []);
  assert.equal(tools.loaded() > 0, true);
});

test('after Stop the writer is asked nothing more', async () => {
  tools.setAnswer(JSON.stringify(SNAIL));
  tools.asked();
  const p = await call('POST', '/api/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, options: { voice: '' }, then: 'write' });
  const runNow = async () => (await call('GET', '/api/status')).runs.find((r) => r.projectId === p.id);
  while (!(await runNow())?.step?.startsWith('Thinking of five ways')) await new Promise((r) => { setTimeout(r, 10); });
  await call('POST', `/api/projects/${p.id}/stop`);
  while (['queued', 'running'].includes((await runNow()).status)) await new Promise((r) => { setTimeout(r, 10); });
  assert.equal((await runNow()).status, 'stopped');
  assert.ok(tools.asked().length <= 1, 'only the question that was open');
});

test('a story without a plot stops before the pictures, and the page says why', async () => {
  tools.setAnswer(JSON.stringify({ ...SNAIL, plan: { ...SNAIL.plan, Want: 'fun', Ending: 'yes' } }));
  const from = comfy.log.length;
  const { p } = await made({ idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, options: { voice: '' }, then: 'video' });
  assert.match(p.notice, /no real plot yet, so nothing was made from it: "\w+" is missing/);
  assert.equal(p.scenes.length, 4, 'it can still be read and changed');
  assert.equal(comfy.log.length, from);
});

test('without a storyboard the story is kept, and its pictures show what the lines say', async () => {
  // Good lines, but the second answer can't be read.
  tools.setAnswer(JSON.stringify({ ...SNAIL, shots: SNAIL.shots.map((s) => ({ ...s, picture: s.line, motion: s.line })), places: [{ name: 'x' }] }));
  const { p } = await made({ idea: 'A snail wants to win a race', mode: 'cinematic', setup: { seconds: 20 }, options: { voice: '' }, then: 'write' });
  assert.equal(p.scenes.length, 4);
  assert.ok(p.story.found.length, 'what is wrong is kept with the story');
  assert.deepEqual(p.assets.filter((a) => a.kind === 'place'), []);
});

test('the page can ask what every stage found', async () => {
  tools.setAnswer(JSON.stringify(SNAIL));
  const { p } = await made({ idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, options: { voice: '' }, then: 'write' });
  const stages = Object.fromEntries(inspect(p).map((s) => [s.id, s]));
  for (const id of ['director', 'screenwriter', 'planner', 'consistency', 'camera', 'animation', 'continuity']) assert.deepEqual([id, stages[id].ready, stages[id].problems], [id, true, []]);
  assert.deepEqual([stages.sound.ready, stages.final.ready], [false, false], 'nothing was recorded or made yet');
  p.scenes[1].plan.start = '';
  assert.match(inspect(p).find((s) => s.id === 'planner').problems[0].text, /Scene 2 has no "start"/);
  assert.deepEqual(inspect(p, { changed: [1] }).find((s) => s.id === 'planner').problems, [], 'who writes a scene alone is not told off by the plan');
  // A video from before has no plan, and nothing is wrong with that.
  assert.deepEqual(inspect({ options: {}, scenes: sanitizeScenes([{ visual: 'x' }]) }).filter((s) => s.problems.length), []);
});
