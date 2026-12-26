// Claude as the script writer, against a stand-in server: the key, the limits, the price, the check of the story, and what is learned.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { sandbox } from './helpers.js';
import { fakeTools, shotsAnswer } from './fake-ai.js';

const KEY = `sk-ant-${'a'.repeat(40)}`;
const dir = sandbox();
fakeTools(dir, shotsAnswer(6));
const asked = [];
const answers = [];
const usage = { input_tokens: 2000, output_tokens: 3000 };
const claude = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const json = (status, data) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
  if (req.headers.authorization !== `Bearer ${KEY}`) return json(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid key' } });
  if (req.method === 'GET') return json(200, { id: 'claude-opus-5-6', type: 'model' });
  asked.push(JSON.parse(Buffer.concat(chunks)));
  const answer = answers.shift();
  if (answer?.status) return json(answer.status, { type: 'error', error: { type: 'invalid_request_error', message: answer.message } });
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const event = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  event('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage: { ...usage, output_tokens: 1 } } });
  if (answer?.breaks) return setTimeout(() => res.destroy(), 50);
  event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  event('content_block_delta', { index: 0, delta: { type: 'text_delta', text: answer } });
  event('content_block_stop', { index: 0 });
  event('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: usage.output_tokens } });
  event('message_stop', {});
  return res.end();
}).listen(0, '127.0.0.1');
await new Promise((r) => claude.once('listening', r));
process.env.NOSTALGIA_CLAUDE_URL = `http://127.0.0.1:${claude.address().port}`;

const { createServer } = await import('../server.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); claude.close(); });

async function call(method, url, body) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
async function written(idea, more = {}) {
  const { id } = (await call('POST', '/api/projects', { idea, mode: 'cinematic', setup: { seconds: 30 }, then: 'write', options: { voice: '', captions: true }, ...more })).body;
  for (;;) {
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) return (await call('GET', `/api/projects/${id}`)).body;
    await new Promise((r) => setTimeout(r, 30));
  }
}
const story = (count, line = (i) => `The old man rows a little further, number ${i}.`) => JSON.stringify({
  title: 'The storm', year: null, same: 'An old man in a yellow coat.',
  shots: Array.from({ length: count }, (_, i) => ({ title: 'x', picture: `An old man in a yellow coat rows a small boat past rock number ${i}, in grey light.`, motion: 'The boat rocks.', line: line(i) })),
});
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
const ONE = 2000 * 4e-6 + 3000 * 20e-6; // 0.068

test('without a key the free writer does it, and nothing is asked', async () => {
  const p = await written('A storm at sea');
  assert.equal(p.script.by, 'gemma');
  assert.equal(p.script.costUsd, 0);
  assert.equal(asked.length, 0);
  assert.equal((await call('GET', '/api/writer')).body.on, false);
});

test('a key is tried before it is kept, only this user can read it, and it never comes back out', async () => {
  assert.match((await call('PUT', '/api/writer', { key: 'hello' })).body.error, /does not look like/);
  const wrong = await call('PUT', '/api/writer', { key: `sk-ant-${'b'.repeat(40)}` });
  assert.match(wrong.body.error, /did not accept the key/);
  assert.ok(!JSON.stringify(wrong.body).includes('bbbb'));
  assert.equal((await call('GET', '/api/writer')).body.hasKey, false);
  const right = (await call('PUT', '/api/writer', { key: KEY })).body;
  assert.deepEqual([right.hasKey, right.on, right.spentUsd, right.limitUsd], [true, true, 0, 5]);
  assert.ok(!JSON.stringify(right).includes('sk-ant'));
  assert.equal(fs.statSync(path.join(dir, 'data', 'claude.json')).mode & 0o777, 0o600);
});

test('Claude writes the story, and its real price is kept', async () => {
  answers.push(story(6));
  const p = await written('A storm at sea');
  assert.equal(p.script.by, 'claude');
  near(p.script.costUsd, ONE);
  assert.equal(p.scenes.length, 6);
  assert.equal(p.notice, null);
  const [question] = asked;
  assert.equal(question.model, 'claude-opus-5-6');
  assert.ok(question.max_tokens * 20e-6 < 0.25);
  const now = (await call('GET', '/api/writer')).body;
  assert.deepEqual([now.spentUsd, now.usualUsd, now.measured], [0.068, 0.068, true]);
});

test('a story that falls short goes back with what is wrong', async () => {
  asked.length = 0;
  answers.push(story(6, () => 'Sea.'), story(6));
  const p = await written('A storm at sea');
  assert.equal(asked.length, 2);
  assert.match(asked[1].messages[0].content, /most of the video is silent[\s\S]*Write all of it again/);
  near(p.script.costUsd, ONE * 2);
});

test('when Claude cannot do it, the free writer does, and the video says why', async () => {
  asked.length = 0;
  answers.push({ status: 400, message: 'Your credit balance is too low to access the Anthropic API.' });
  const p = await written('A storm at sea');
  assert.equal(p.script.by, 'gemma');
  assert.match(p.notice, /no credit left.*free writer/);
  assert.equal(p.script.costUsd, 0);
});

test('an answer that breaks off counts as the most it can have cost', async () => {
  const before = (await call('GET', '/api/writer')).body.spentUsd;
  answers.push({ breaks: true });
  const p = await written('A storm at sea');
  assert.equal(p.script.by, 'gemma');
  assert.ok(p.script.costUsd > 0.1 && p.script.costUsd <= 0.25);
  assert.ok((await call('GET', '/api/writer')).body.spentUsd > before + 0.1);
});

test('the limit of the month is never passed', async () => {
  asked.length = 0;
  assert.equal((await call('PUT', '/api/writer', { limitUsd: 0.1 })).status, 400);
  await call('PUT', '/api/writer', { limitUsd: 1 });
  const { spentUsd } = (await call('GET', '/api/writer')).body;
  answers.push(...Array.from({ length: 12 }, () => story(6)));
  for (let i = 0; i < 11; i += 1) await written('A storm at sea');
  const end = (await call('GET', '/api/writer')).body;
  assert.ok(end.spentUsd > spentUsd && end.spentUsd <= 1, `${end.spentUsd}`);
  assert.ok(asked.length < 11);
  assert.match((await written('A storm at sea')).notice, /limit of \$1\.00 a month is reached/);
  await call('PUT', '/api/writer', { limitUsd: 20 });
});

test('the next story learns from what was liked and disliked, in the same mode only', async () => {
  answers.length = 0;
  answers.push(story(6, (i) => `Seagull number ${i} steals a sandwich from the captain.`));
  const good = await written('A storm at sea');
  await call('PUT', `/api/projects/${good.id}/verdict`, { liked: true, why: 'the seagulls' });
  answers.push(story(6));
  const bad = await written('A storm at sea');
  await call('PUT', `/api/projects/${bad.id}/verdict`, { liked: false, why: 'too much rowing' });
  asked.length = 0;
  answers.push(story(6), story(6));
  await written('A lighthouse');
  assert.match(asked[0].messages[0].content, /Seagull number 3 steals[\s\S]*the seagulls[\s\S]*did not like before[^\n]*too much rowing/);
  assert.doesNotMatch(asked[0].messages[0].content, /rows a little further/);
  await written('A blanket fort', { mode: 'pov' });
  assert.doesNotMatch(asked[1].messages[0].content, /Seagull/);
});

test('"Only on this Mac" keeps Claude out, and the key stays', async () => {
  await call('PUT', '/api/only-here', { on: true });
  const { body } = await call('GET', '/api/writer');
  assert.deepEqual([body.on, body.hasKey, body.onlyHere], [false, true, true]);
  await call('PUT', '/api/only-here', { on: false });
  assert.equal((await call('GET', '/api/writer')).body.on, true);
});

test('taking the key out goes back to the free writer', async () => {
  const now = (await call('PUT', '/api/writer', { key: '' })).body;
  assert.deepEqual([now.hasKey, now.on], [false, false]);
  assert.equal((await written('A storm at sea')).script.by, 'gemma');
});
