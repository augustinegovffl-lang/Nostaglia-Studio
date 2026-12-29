// Whoever writes a story by hand gets the same as the Autopilot: when nobody would watch any of the free writer's three stories to the end, it writes
// another one, and is told what was missing. Whether Gemma can tell that is found out first, with stories that somebody knows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.js';
import { fakeTools } from './fake-ai.js';

const dir = sandbox();
const { BAD_STORIES } = await import('../src/inspect/known-stories.js');
const { QUESTIONS } = await import('../src/inspect/worth.js');
const { READY_PLANS } = await import('../src/production/ready.js');
const { readScript } = await import('../src/production/screenwriter.js');
// Four stories that the app has nothing against, told by the stand-in for the free writer.
const FOUR = READY_PLANS.filter((p) => p.mode === 'cartoon' && p.count === 8).slice(0, 4).map((p) => {
  const s = readScript(p.story, p.count, p.shape);
  return { title: s.title, who: [s.who, ...s.others].map((w) => `${w.name} = ${w.looks}`), shots: s.lines.map((l) => ({ line: l.text, say: l.say, picture: l.text })) };
});
const says = (dull) => JSON.stringify({ ...FOUR[0], about: 'yes', drafts: [...FOUR.slice(0, 3), { ...FOUR[3], after: QUESTIONS.list.wish }], dull: [...BAD_STORIES.map((s) => s.lines[0]), ...FOUR.slice(0, dull).map((s) => s.shots[0].line)] });
const tools = fakeTools(dir, says(3));
const { createServer } = await import('../server.js');
const server = createServer();
await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
test.after(() => { server.closeAllConnections(); server.close(); });
const call = async (method, url, body) => (await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { method, headers: { 'content-type': 'application/json' }, ...(body && { body: JSON.stringify(body) }) })).json();

async function write(idea) {
  tools.asked();
  const { id } = await call('POST', '/projects', { idea, mode: 'cartoon', setup: { seconds: 30 } });
  const steps = new Set();
  for (const end = Date.now() + 120000; ; await new Promise((r) => { setTimeout(r, 5); })) {
    const mine = (await call('GET', '/status')).runs.filter((r) => r.projectId === id);
    for (const r of mine) steps.add(r.step);
    if (mine.length && mine.every((r) => !['queued', 'running'].includes(r.status))) { assert.deepEqual(mine.map((r) => r.error).filter(Boolean), []); break; }
    assert.ok(Date.now() < end, 'it never came to rest');
  }
  const [project, asked] = [await call('GET', `/projects/${id}`), tools.asked()];
  return { title: project.title, others: project.others.map((o) => o.title), told: asked.some((q) => q.includes(QUESTIONS.list.wish)), read: asked.filter((q) => Object.values(QUESTIONS).some(({ ask }) => q.includes(ask))).length, steps: [...steps] };
}

test('when all three stories are dull, another one is written, and the writer hears what was missing', async () => {
  const [a, b, c, d] = FOUR.map((s) => s.title);
  const first = await write('Somebody wants something, and it goes wrong');
  assert.deepEqual([first.title, first.others.toSorted(), first.told], [d, [a, b, c].toSorted(), true]);
  // Three short questions about each of the 27 known stories, only once, and then about each of the four new ones.
  assert.equal(first.read, 27 * 3 + 4 * 3);
  // Two dull ones: the third one is made, and nothing has to be written again.
  tools.setAnswer(says(2));
  const second = await write('Somebody wants something else, and it goes wrong too');
  assert.deepEqual([second.title, second.told, second.read], [c, false, 9]);
});
