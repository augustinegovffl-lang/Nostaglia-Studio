// "Use my script exactly": the lines of a pasted script, and the app that films them without writing them again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.js';
import { fakeTools } from './fake-ai.js';
import { READY } from '../src/ready-stories.js';
import { isScript, MOST_LINES, scriptLines } from '../public/script-lines.js';

const SCRIPT = [
  'In this town, you pay for everything with secrets.',
  'Kevin wanted a sandwich.',
  'The cashier said, "That\'ll be one secret."',
  'Kevin whispered, "I still sleep with a night light."',
  "But Mike didn't have any secrets, so he used Kevin's.",
  'Then Dr. Smith, who was nine, bought a boat for 2.50 dollars.',
];

test('a pasted script stays word for word', () => {
  assert.deepEqual(scriptLines(SCRIPT.join('\n')), SCRIPT);
  assert.deepEqual(scriptLines(SCRIPT.join('\r\n\r\n')), SCRIPT);
  assert.deepEqual(scriptLines(SCRIPT.join(' ')), SCRIPT, 'also when it is one long paragraph');
  for (const [rule, lines] of Object.entries(READY)) assert.deepEqual(scriptLines(lines.join('\n')), lines, rule);
});

test('only what nobody reads aloud is left out', () => {
  const pasted = `The Secrets Town 🤫

**Hook (0–3 sec):** “In this town, you pay for everything with secrets.”
2. “Kevin wanted a sandwich.”
[Kevin at the counter]
Visual: a sandwich with a price tag
SFX: ding
[0:05 - 0:08] “The cashier said, ‘That’ll be one secret.’”
Scene 2: The store
Narrator: (quietly) “Kevin whispered, ‘I still sleep with a night light.’” 😭
---
- “But Mike didn’t have any secrets, so he used Kevin’s.”
**Twist:** “Then Dr. Smith, who was nine, bought a boat for 2.50 dollars.”
#fyp #inthistown`;
  assert.deepEqual(scriptLines(pasted), SCRIPT);
  assert.deepEqual(scriptLines('In this town, nobody\ncan whisper. So\neverybody writes.'), [
    'In this town, nobody can whisper.',
    'So everybody writes.',
  ]);
  assert.deepEqual(scriptLines('in this town nobody whispers\nkevin did it anyway'), [
    'in this town nobody whispers',
    'kevin did it anyway',
  ]);
  assert.deepEqual(scriptLines('"Huss." he said. "Huss. Huss." Then he left.'), ['"Huss." he said.', '"Huss. Huss."', 'Then he left.']);
  assert.deepEqual(scriptLines(' \n---\n#fyp\n'), []);
});

test('a very long script fits, and no word gets lost', () => {
  const words = (lines) => lines.join(' ').split(' ');
  const many = Array.from({ length: 70 }, (_, i) => `Goose number ${i} was elected.`);
  assert.equal(scriptLines(many.join('\n')).length, MOST_LINES);
  assert.deepEqual(words(scriptLines(many.join('\n'))), words(many));
  const endless = `In this town, ${Array.from({ length: 200 }, (_, i) => `goose${i}`).join(' ')}`;
  const cut = scriptLines(endless);
  assert.ok(cut.every((line) => line.length <= 400));
  assert.deepEqual(words(cut), words([endless]));
});

test('the app sees the difference between a finished script and an idea', () => {
  for (const lines of Object.values(READY)) assert.ok(isScript(lines.join('\n')));
  assert.equal(isScript('In this town, the mayor is a sandwich'), false);
  assert.equal(isScript('In this town, the mayor is a sandwich. He wins every time. Kevin gets hungry. Then he eats the mayor.'), false);
  assert.equal(isScript(`I want a funny video about a town. ${SCRIPT.join(' ')} ${SCRIPT.join(' ')}`), false);
});

const dir = sandbox();
const { setAnswer } = fakeTools(dir, 'nobody may ask the writer');
process.env.COMFY_URL = 'http://127.0.0.1:9';
const { createServer } = await import('../server.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => server.close());
async function call(method, url, body) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
async function written(body) {
  const created = await call('POST', '/api/projects', { exact: true, then: 'write', ...body });
  assert.equal(created.status, 201);
  for (let i = 0; i < 6000; i += 1) {
    const project = (await call('GET', `/api/projects/${created.body.id}`)).body;
    if (project.scenes.length) return project;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('the story never came');
}
const said = (project) => project.scenes.map((s) => s.narration);
async function until({ id }, sceneCount) {
  if (sceneCount) await call('POST', `/api/projects/${id}/runs`, { kind: 'write', sceneCount });
  for (;;) {
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) return (await call('GET', `/api/projects/${id}`)).body;
    await new Promise((r) => setTimeout(r, 25));
  }
}
async function again(project, sceneCount = project.scenes?.length || 4) {
  const now = await until(project, sceneCount);
  return { project: now, run: (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === project.id) };
}

test('the film look says the script exactly, without any writer', async () => {
  const project = await written({ idea: SCRIPT.join('\n'), options: { kind: 'story', look: 'town' } });
  assert.deepEqual(said(project), SCRIPT);
  assert.equal(project.notice, null);
  assert.equal(project.title, 'You pay for everything with secrets');
  // Writing it again brings the same words back.
  await call('PUT', `/api/projects/${project.id}`, { scenes: [{ narration: 'Something else.' }] });
  await call('POST', `/api/projects/${project.id}/runs`, { kind: 'write' });
  for (let i = 0; i < 400 && said((await call('GET', `/api/projects/${project.id}`)).body).length < 2; i += 1)
    await new Promise((r) => setTimeout(r, 25));
  assert.deepEqual(said((await call('GET', `/api/projects/${project.id}`)).body), SCRIPT);
  assert.equal((await call('POST', '/api/projects', { exact: true, idea: '#fyp', options: { look: 'town' } })).status, 400);
});

test('in the other looks only the pictures are thought up, and the words stay', async () => {
  const options = { kind: 'story', look: 'toys' };
  const plain = await written({ idea: SCRIPT.join('\n'), options });
  assert.deepEqual(said(plain), SCRIPT, 'also when no picture could be thought up');
  assert.match(plain.notice, /Your lines are all here/);
  setAnswer(
    JSON.stringify({
      title: 'Secrets',
      shots: SCRIPT.map((_, i) => ({ line: i + 1, set: 'square', camera: 'close', actors: [{ who: 'mayor', do: 'wave' }] })),
    }),
  );
  const drawn = await written({ idea: SCRIPT.join('\n'), options });
  assert.deepEqual(said(drawn), SCRIPT);
  assert.equal(drawn.notice, null);
  assert.equal(drawn.scenes[2].stage.set, 'square');
  // And again, when somebody wants other pictures for the same words.
  const more = await again(drawn);
  assert.deepEqual([more.run.status, said(more.project)], ['done', SCRIPT]);
});

test('a new story can be written as often as somebody wants, and a finished one comes only once', async () => {
  const lines = ['In this town, every yawn makes a hat fall down.', 'So nobody sleeps.', 'I yawned.', 'The mayor lost his hat.'];
  const answer = (say) => setAnswer(JSON.stringify({ title: 'Hats', cast: {}, shots: say.map((line) => ({ line, set: 'street', actors: [{ who: 'mayor', do: 'look' }] })) }));
  answer(lines);
  const { body } = await call('POST', '/api/projects', { idea: 'every yawn makes a hat fall down', sceneCount: 4, options: { kind: 'story', look: 'toys' }, then: 'write' });
  assert.deepEqual(said(await until(body)), lines);
  const other = [lines[0], 'So I bought a helmet.', ...lines.slice(2)];
  answer(other);
  const { run, project } = await again(body);
  assert.deepEqual([run.status, said(project)], ['done', other]);

  const [rule] = Object.keys(READY);
  const ready = await call('POST', '/api/projects', { idea: rule, sceneCount: 28, options: { kind: 'story', look: 'town' }, then: 'write' });
  const first = await until(ready.body);
  assert.deepEqual(said(first), READY[rule]);
  assert.match(first.notice, /came with the app\. "Write a new story from the idea" gives you a new one/);
  const { project: second } = await again(first, 28);
  assert.notDeepEqual(said(second), READY[rule]);
  assert.doesNotMatch(second.notice ?? '', /came with the app/);
});
