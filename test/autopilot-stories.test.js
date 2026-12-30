// Of the three stories that are written for a video one is chosen. Somebody can read the other two and take one of them, in Copilot mode and for a
// video that they make by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
process.env.NOSTALGIA_PILOT_MS = '20';
process.env.NOSTALGIA_PILOT_MINUTE_MS = '10';
const told = (title, lines) => ({ title, shots: lines.map((line, n) => ({ line, picture: `Otto sits on the hill, view ${n}.`, motion: `Otto stretches his neck, ${n}.`, scene: { who: ['Otto'], things: [], size: ['wide', 'close', 'medium'][n % 3] } })) });
const DRAFTS = [
  told('The Last Runner', ['Nobody had told Otto that the race ended four hours ago.', 'Otto only wants to cross one finish line, just once.', 'But the broom man is already rolling up the finish line.', 'So Otto holds on to the ribbon and gets rolled up with it.', 'He lets go and lands in the prizes, with the gold cup on his head.', 'Now the crowd wants its cup back, so everybody runs after him.', 'Because nobody guards the line, Otto crosses it first, backwards.', 'His medal is so heavy that he wears it as a house.']),
  told('The Ribbon', ['Otto ate the finish line, because he took it for spaghetti.', 'Otto only wants to give it back before the race is over.', 'But the runners are already on the last hill, and there is no line.', 'So Otto lies down across the road and holds his breath.', 'The first runner trips over him, and all the others fall on top.', 'Now nobody knows who was first, so they ask the only witness.', 'Because Otto was under all of them, he says that it was him.', 'He gets the cup, and it tastes of tomato sauce.']),
  told('The Shortcut', ['Otto started three weeks early, and he is still going to be late.', 'Otto only wants to see the finish line before it is taken down.', 'But a goose sits on the path and wants a toll of one lettuce.', 'So Otto pays with his lunch and goes on with an empty stomach.', 'The hill is wet, and he slides all the way back to the goose.', 'Now he takes the goose for a sled and holds on to her neck.', 'Because geese hate wet feet, she flies straight over the crowd.', 'Otto lands on the line, and the goose gets the medal.']),
];
const plan = { Want: 'to cross one finish line, just once', Obstacle: 'a broom man rolls up the finish line', Worse: 'he crashes into the prizes and wears the gold cup', Turn: 'the crowd chases its cup, so the race goes on', Ending: 'Otto crosses the line first' };
const tools = fakeTools(dir, JSON.stringify({ ...DRAFTS[0], who: ['Otto = a tiny green snail with a cracked yellow shell and a blue headband'], plan, drafts: DRAFTS, openings: ['The finish line left at noon, and nobody told Otto.'], places: [{ name: 'the finish line', looks: 'a grassy hill with a white line across the path and orange evening light' }] }));
tools.setEyes(Array(8).fill({ living: [{ who: 'snail', looks: 'green, yellow shell', where: 'middle', size: 'large' }], things: ['yes'] }));
const comfy = await fakeComfy(dir);
const { bestOf } = await import('../src/production/screenwriter.js');
const { createServer } = await import('../server.js');
const { pretend } = await import('../src/autopilot/guard.js');
pretend({ free: 500 * 2 ** 30, plugged: true, pressure: 'normal', used: 9 * 2 ** 30, total: 24 * 2 ** 30 });
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => { server.once('listening', r); });
test.after(async () => { server.close(); await comfy.close(); });
async function call(method, url, body) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { ...await res.json(), code: res.status };
}
async function until(what) {
  for (const end = Date.now() + 120000; ;) {
    const now = await call('GET', '/autopilot');
    if (what(now)) return now;
    const bad = now.jobs.find((j) => j.state === 'failed');
    assert.ok(!bad && Date.now() < end, bad?.error ?? `it stands still: ${JSON.stringify([now.waiting, now.jobs.map((j) => [j.title, j.state, j.stepName, j.note]), now.events.slice(0, 5).map((e) => e.text)])}`);
    await new Promise((r) => { setTimeout(r, 50); });
  }
}
const asks = (step) => (now) => now.jobs[0]?.asks?.step === step;
const lines = (n) => DRAFTS[n].shots.map((s) => s.line);

test('the stories that were not chosen are kept, the better ones first, and none that is the same or far too short', async () => {
  const story = (text, more = {}) => ({ story: { lines: [{ text }] }, found: [], ...more });
  const writes = (...all) => async () => all.shift();
  // Whoever listens likes the goose best and the snail least, in whichever order they are read.
  const listen = async ({ user }) => { const at = user.split('\n\n').map((s, i) => ['goose', 'moth', 'snail'].findIndex((w) => s.includes(w)) * 10 + i); return `Order: ${[...at].sort((a, b) => a - b).map((x) => 'ABC'[at.indexOf(x)]).join(', ')}`; };
  const texts = ({ story: s, others }) => [s.lines[0].text, ...others.map((o) => o.lines[0].text)];
  assert.deepEqual(texts(await bestOf(writes(story('a snail'), story('a goose'), story('a moth')), { drafts: 3, listen })), ['a goose', 'a moth', 'a snail']);
  assert.deepEqual(texts(await bestOf(writes(story('a snail'), story('a snail'), story('a goose')), { drafts: 3, listen })), ['a goose', 'a snail'], 'the same one twice is one story');
  assert.deepEqual(texts(await bestOf(writes(story('a goose', { found: [{ text: 'dull' }] }), story('a snail'), story('a moth', { found: [{ text: 'short', short: true }] })), { drafts: 3, listen })), ['a snail', 'a goose'], 'one with a fault comes last, half a story not at all');
  assert.deepEqual(texts(await bestOf(writes(story('a snail')), {})), ['a snail']);
});

test('in Copilot mode somebody reads all three stories and takes another one, and only its scenes are planned', async () => {
  await call('PUT', '/autopilot/settings', { mode: 'copilot', only: 'all', makes: ['cartoon'], dollars: 0 });
  await call('POST', '/autopilot/jobs', { mode: 'cartoon', idea: 'A snail enters a race because the prize is a house.' });
  let [job] = (await until(asks('story-ok'))).jobs;
  assert.deepEqual([job.title, job.asks.lines.map((l) => l.says)], [DRAFTS[0].title, lines(0)]);
  assert.deepEqual(job.asks.others, [1, 2].map((n) => ({ n, title: DRAFTS[n].title, lines: lines(n) })));
  tools.asked();
  await call('PUT', `/autopilot/jobs/${job.id}`, { what: 'answer', yes: false, pick: 2 });
  await until((now) => !asks('story-ok')(now));
  const now = await until(asks('story-ok'));
  [job] = now.jobs;
  assert.deepEqual([job.title, job.asks.lines.map((l) => l.says)], [DRAFTS[2].title, lines(2)], 'word for word, also its first line');
  assert.deepEqual(job.asks.others.map((o) => [o.n, o.title]), [[0, DRAFTS[0].title], [1, DRAFTS[1].title]], 'and the first one can be taken again');
  assert.ok(now.events.some((e) => e.text === 'You took another story.'));
  const asked = tools.asked();
  assert.ok(asked.length && asked.every((q) => q.includes('storyboard')), `no story is written, and no other first line: ${asked.map((q) => q.slice(0, 60)).join(' | ')}`);
  assert.deepEqual((await call('GET', '/autopilot/learned')).stories, { of: 1, same: 0 });
  await call('PUT', `/autopilot/jobs/${job.id}`, { what: 'answer', yes: true, read: true });
  [job] = (await until(asks('pictures-ok'))).jobs;
  assert.deepEqual([job.asks.pictures.length, job.asks.pictures[0].says], [2, lines(2)[0]]);
  await call('PUT', `/autopilot/jobs/${job.id}`, { what: 'stop' });
  assert.deepEqual((await call('GET', '/autopilot/learned')).stories, { of: 1, same: 0 }, 'one video, one opinion');
});

test('a no without another story has three new ones written, and a yes after reading all of them counts as well', async () => {
  await call('POST', '/autopilot/jobs', { mode: 'cartoon', idea: 'A snail wants to be first, just once.' });
  let [job] = (await until(asks('story-ok'))).jobs;
  tools.asked();
  await call('PUT', `/autopilot/jobs/${job.id}`, { what: 'answer', yes: false, words: 'Shorter lines', pick: '' });
  await until((now) => !asks('story-ok')(now));
  [job] = (await until(asks('story-ok'))).jobs;
  assert.equal(tools.asked().filter((q) => /plan, and then exactly/.test(q)).length >= 3, true);
  assert.equal(job.asks.others.length, 2);
  await call('PUT', `/autopilot/jobs/${job.id}`, { what: 'answer', yes: true, read: true });
  await until(asks('pictures-ok'));
  assert.deepEqual((await call('GET', '/autopilot/learned')).stories, { of: 2, same: 1 });
  await call('PUT', `/autopilot/jobs/${job.id}`, { what: 'stop' });
});

test('a story that somebody sent back stays beside the new one and can be taken again, also a finished one', async () => {
  const { READY_PLANS } = await import('../src/production/ready.js');
  const { finishedIdeas } = await import('../src/autopilot/ideas.js');
  const { readScript } = await import('../src/production/screenwriter.js');
  await call('PUT', '/autopilot/settings', { mode: 'copilot', only: 'all', makes: ['cartoon'], dollars: 0 });
  const { stories: start } = await call('GET', '/autopilot/learned');
  await call('POST', '/autopilot/jobs', { mode: 'cartoon' });
  let [job] = (await until(asks('idea-ok'))).jobs;
  const { idea, ideas, why, finished } = job.asks;
  assert.deepEqual([idea, ideas[0], finished], [finishedIdeas('cartoon')[0].text, idea, [idea]]);
  assert.match(why, /^Its story is finished already/);
  await call('PUT', `/autopilot/jobs/${job.id}`, { what: 'answer', yes: true, pick: idea });
  [job] = (await until(asks('story-ok'))).jobs;
  const plan = READY_PLANS.find((p) => p.idea === idea);
  const its = readScript(plan.story, plan.count, plan.shape).lines.map((l) => l.text);
  const shown = () => job.asks.lines.map((l) => l.says);
  const before = () => job.asks.earlier.map((o) => o.lines);
  const seen = () => job.asks.lines.map((l) => l.shows);
  const pictures = seen();
  assert.deepEqual([shown(), job.asks.others, job.asks.earlier], [its, [], []]);
  // One from before is there at once, so this waits for another question and not for the time between two.
  const again = async (body) => {
    const was = JSON.stringify(job.asks);
    await call('PUT', `/autopilot/jobs/${job.id}`, { what: 'answer', yes: false, ...body });
    [job] = (await until((now) => asks('story-ok')(now) && JSON.stringify(now.jobs[0].asks) !== was)).jobs;
  };
  await again({ words: 'The cat should be braver' });
  assert.ok(DRAFTS.some((d, n) => lines(n).join() === shown().join()), 'a new one');
  assert.deepEqual([job.asks.others.length, before()], [2, [its]]);
  // Two that were sent back, the newest first. Another one of the three is no story that was sent back.
  await again({ pick: job.asks.others[0].n });
  const third = shown();
  assert.deepEqual(before(), [its]);
  await again({ words: 'Funnier' });
  const fourth = shown();
  assert.deepEqual(before(), [third, its]);
  tools.asked();
  const { n, title } = job.asks.earlier[1];
  await again({ pick: n });
  assert.deepEqual([shown(), seen(), job.title, before(), tools.asked()], [its, pictures, title, [third, fourth], []], 'word for word as it was, and the one that was there takes its place');
  const { story, assets } = await call('GET', `/projects/${job.project}`);
  assert.equal(assets.find((a) => a.written && a.kind === 'character').name, story.who.name, 'with everybody who belongs to it');
  assert.equal((await call('GET', `/projects/${job.project}`)).before, undefined, 'the page of a video does not carry them');
  assert.deepEqual((await call('GET', '/autopilot/learned')).stories, { of: start.of + 1, same: start.same }, 'only the choice among the three says something about Gemma');
  await call('PUT', `/autopilot/jobs/${job.id}`, { what: 'stop' });
  assert.equal((await call('PUT', '/autopilot/on', { on: false })).code, 200);
});

test('for a video that somebody makes by hand the other stories are there too, and one of them can take its place', async () => {
  const { id } = await call('POST', '/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 } });
  const rest = async () => {
    for (const end = Date.now() + 60000; Date.now() < end; await new Promise((r) => { setTimeout(r, 50); })) {
      const { runs } = await call('GET', '/status');
      const mine = runs.filter((r) => r.projectId === id);
      if (mine.length && mine.every((r) => !['queued', 'running'].includes(r.status))) return mine;
    }
    throw new Error('it never came to rest');
  };
  await rest();
  const has = async () => { const p = await call('GET', `/projects/${id}`); return [p.title, p.others.map((o) => o.title), 'drafts' in p]; };
  assert.deepEqual(await has(), [DRAFTS[0].title, [DRAFTS[1].title, DRAFTS[2].title], false]);
  assert.equal((await call('POST', `/projects/${id}/runs`, { kind: 'write', draft: 1 })).code, 202);
  await rest();
  assert.deepEqual(await has(), [DRAFTS[1].title, [DRAFTS[0].title, DRAFTS[2].title], false]);
  for (const draft of [3, -1, '1', 'all']) assert.equal((await call('POST', `/projects/${id}/runs`, { kind: 'write', draft })).code, 409, `${draft}`);
  assert.equal((await call('POST', `/projects/${id}/runs`, { kind: 'pictures', draft: 1 })).code, 409, 'a story is only taken by writing');
  // A new one replaces the whole round, and the one that was there can be taken again. Only its pictures and clips are gone.
  const { getProject, saveProject } = await import('../src/storage.js');
  const plans = (p) => p.scenes.map((s) => [s.narration, s.visual, s.motion]);
  const second = plans(getProject(id));
  await call('POST', `/projects/${id}/runs`, { kind: 'write' });
  await rest();
  const { earlier } = await call('GET', `/projects/${id}`);
  assert.deepEqual(earlier.map((o) => [o.title, o.lines]), [[DRAFTS[1].title, lines(1).slice(0, 4)]]);
  const now = plans(getProject(id));
  tools.asked();
  assert.equal((await call('POST', `/projects/${id}/runs`, { kind: 'write', draft: earlier[0].n + 1 })).code, 409);
  assert.equal((await call('POST', `/projects/${id}/runs`, { kind: 'write', draft: earlier[0].n })).code, 202);
  await rest();
  assert.deepEqual([plans(getProject(id)), tools.asked()], [second, []], 'nobody has to write or plan it again');
  await call('POST', `/projects/${id}/runs`, { kind: 'write', draft: earlier[0].n });
  await rest();
  assert.deepEqual(plans(getProject(id)), now, 'and back again');
  await call('POST', `/projects/${id}/runs`, { kind: 'write', draft: earlier[0].n });
  await rest();
  // A video that is only the beginning of its story stays one, with the rest of the new story behind it and nothing of the old one.
  const { onlyBeginning } = await import('../src/beginning.js');
  const test = getProject(id);
  onlyBeginning(test, 8);
  saveProject(test);
  assert.deepEqual([...test.scenes, ...test.later].map((s) => s.narration), lines(1).slice(0, 4));
  assert.ok(test.scenes.length < 4);
  await call('POST', `/projects/${id}/runs`, { kind: 'write', draft: 2 });
  await rest();
  const p = getProject(id);
  assert.deepEqual([...p.scenes, ...p.later].map((s) => s.narration), lines(2).slice(0, 4), 'fifteen seconds have room for four lines');
  assert.ok(p.scenes.length < 4);
  // When its scenes can't be planned, the pictures are described with the words of the lines, as for any other story.
  tools.fallOver(9);
  await call('POST', `/projects/${id}/runs`, { kind: 'write', draft: 0 });
  await rest();
  assert.deepEqual([...getProject(id).scenes, ...getProject(id).later].map((s) => s.narration), lines(0).slice(0, 4));
  tools.fallOver(0);
});

test('when a town story can\'t be taken, the one that is there stays', async () => {
  const { id } = await call('POST', '/projects', { idea: 'nobody may sneeze', sceneCount: 2, wait: true, options: { kind: 'story', look: 'toys' } });
  const { getProject, saveProject } = await import('../src/storage.js');
  const p = getProject(id);
  const scenes = [{ narration: 'In this town, nobody may sneeze.' }, { narration: 'So I hid in the soup.' }].map((s, n) => ({ id: `s${n}`, title: '', visual: 'a town', motion: 'it waits', durationSec: 3, movement: 'none', ...s }));
  saveProject({ ...p, scenes, drafts: { is: 0, all: [scenes.map((s) => s.narration), ['In this town, soup is a pet.', 'Mine is called Bernd.']] } });
  assert.deepEqual((await call('GET', `/projects/${id}`)).others, [{ n: 1, title: '', lines: ['In this town, soup is a pet.', 'Mine is called Bernd.'] }]);
  tools.fallOver(9);
  await call('POST', `/projects/${id}/runs`, { kind: 'write', draft: 1 });
  let run;
  for (const end = Date.now() + 30000; Date.now() < end && !['failed', 'done'].includes(run?.status); await new Promise((r) => { setTimeout(r, 50); })) run = (await call('GET', '/status')).runs.find((r) => r.projectId === id);
  tools.fallOver(0);
  assert.deepEqual([run.status, /could not be taken, because .*Nothing was changed\./.test(run.error)], ['failed', true], run.error);
  assert.deepEqual(getProject(id).scenes, scenes);
  assert.equal(getProject(id).drafts.is, 0);
});
