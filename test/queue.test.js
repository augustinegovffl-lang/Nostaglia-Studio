// The line of videos: it survives closing the app, is only offered afterwards, and a waiting video can be made next.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
fakeTools(dir, JSON.stringify({ title: 'Van', same: 'A girl in a raincoat.', shots: [1, 2].map((n) => ({ title: `Scene ${n}`, picture: `HERO waits by a van, view ${n}.`, motion: 'HERO waves.' })) }));
const comfy = await fakeComfy(dir);
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const port = 20000 + (process.pid % 20000);
const file = path.join(process.env.NOSTALGIA_DATA_DIR, 'queue.json');
const saved = () => JSON.parse(fs.readFileSync(file, 'utf8'));
let app;

async function call(method, url, body) {
  const res = await fetch(`http://127.0.0.1:${port}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const status = async () => (await call('GET', '/api/status')).body;
async function until(what) {
  for (let i = 0; i < 6000; i += 1) { // four minutes, because a whole film takes long next to other tests
    const now = await what().catch(() => null);
    if (now) return now;
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error('it never happened');
}
async function open() {
  app = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  await until(status);
}
async function quit(signal) {
  const gone = new Promise((r) => app.once('exit', r));
  if (signal) app.kill(signal);
  else await call('POST', '/api/quit', {});
  await gone;
}
test.after(() => { app?.kill('SIGKILL'); comfy.close(); });
const make = async (idea) => (await call('POST', '/api/projects', { idea, sceneCount: 2, then: 'video', options: { kind: 'nostalgia', guided: false } })).body.id;

// Everything is made, and the pictures that a video asks about are approved on the way.
const allMade = () => until(async () => {
  const s = await status();
  if (s.runs.some((r) => ['queued', 'running'].includes(r.status))) return null;
  for (const { projectId } of s.runs) {
    if (!(await call('GET', `/api/projects/${projectId}`)).body.toApprove.length) continue;
    await call('POST', `/api/projects/${projectId}/parts/approve`, {});
    return null;
  }
  return s;
});

const ids = [];
test('three videos wait in line, and the last can be made next', async () => {
  await open();
  for (const idea of ['First', 'Second', 'Third']) ids.push(await make(idea));
  assert.equal((await call('POST', '/api/queue', { what: 'first', projectId: ids[2] })).status, 200);
  const { runs } = await status();
  assert.deepEqual(runs.map((r) => r.projectId), [ids[0], ids[2], ids[1]]);
  assert.ok(runs.every((r) => r.title));
  assert.equal((await call('POST', '/api/queue', { what: 'nonsense' })).status, 400);
});

test('closing keeps the line, and opening only offers it', async () => {
  await quit();
  assert.deepEqual(saved().map((job) => job.projectId), [ids[0], ids[2], ids[1]]);
  const before = comfy.log.length;
  await open();
  const now = await status();
  assert.deepEqual(now.left.map((job) => job.projectId), [ids[0], ids[2], ids[1]]);
  assert.deepEqual(now.runs, []);
  assert.equal(comfy.log.length, before);
});

test('a crash loses nothing either, and carrying on finishes every video', async () => {
  await quit('SIGKILL');
  await open();
  const { body } = await call('POST', '/api/queue', { what: 'carry-on' });
  assert.deepEqual(body.left, []);
  assert.deepEqual(body.runs.map((r) => r.projectId), [ids[0], ids[2], ids[1]]);
  const { runs } = await allMade();
  assert.deepEqual(runs.map((r) => r.status), ['done', 'done', 'done']);
  for (const id of ids) assert.equal((await call('GET', `/api/projects/${id}`)).body.exports.length, 1);
  assert.deepEqual(saved(), []);
});

test('a change that is already worked in is not made twice', async () => {
  const { body: p } = await call('GET', `/api/projects/${ids[0]}`);
  const from = comfy.log.length;
  await call('POST', `/api/projects/${ids[0]}/runs`, { kind: 'picture', sceneId: p.scenes[0].id, instruction: 'a red hat', then: 'video' });
  assert.equal(saved()[0].instruction, 'a red hat');
  await until(async () => saved()[0]?.instruction !== 'a red hat');
  await quit('SIGKILL');
  assert.deepEqual(saved(), [{ projectId: ids[0], kind: 'video' }]);
  await open();
  await call('POST', '/api/queue', { what: 'carry-on' });
  await allMade();
  const edits = comfy.log.slice(from).filter((g) => JSON.stringify(g).includes('a red hat'));
  assert.equal(edits.length, 1);
});

test('comparing one scene in every way is still that after a restart', async () => {
  const { body: p } = await call('GET', `/api/projects/${ids[1]}`);
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'picture', sceneId: p.scenes[0].id, ask: true, compare: true });
  assert.deepEqual([saved()[0].ask, saved()[0].compare], [true, true]);
  await quit('SIGKILL');
  await open();
  await call('POST', '/api/queue', { what: 'carry-on' });
  await allMade();
  assert.ok((await call('GET', `/api/projects/${p.id}`)).body.compared.ways.length > 1);
});

test('a film in one take goes on with the part it was at', async () => {
  const { id } = (await call('POST', '/api/projects', { idea: 'In one take', sceneCount: 2, then: 'video', options: { kind: 'nostalgia' } })).body;
  await allMade();
  await call('PUT', `/api/projects/${id}/take`, { goOn: true });
  // The pictures that it goes through are painted first, and nothing is filmed before somebody has seen them.
  await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: 'aims' });
  await allMade();
  const [first, second] = (await call('GET', `/api/projects/${id}`)).body.oneTake.parts;
  assert.ok(second.aim && !first.versions.length);
  await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: first.id });
  await until(async () => saved()[0]?.sceneId === second.id);
  await quit('SIGKILL');
  assert.deepEqual(saved().map((job) => [job.projectId, job.kind, job.sceneId]), [[id, 'take', second.id]]);
  await open();
  await call('POST', '/api/queue', { what: 'carry-on' });
  await allMade();
  const { oneTake, exports } = (await call('GET', `/api/projects/${id}`)).body;
  assert.deepEqual([oneTake.next, exports.length, exports[0].take], [null, 1, oneTake.parts.length]);
  assert.equal(oneTake.parts[0].versions.length, 1, 'nothing is filmed twice');
});

test('what is not wanted any more, stopped or deleted never comes back', async () => {
  const [a, b] = [await make('Fourth'), await make('Fifth')];
  await call('POST', `/api/projects/${b}/stop`, {});
  await quit();
  assert.deepEqual(saved().map((job) => job.projectId), [a]);
  await open();
  await call('DELETE', `/api/projects/${a}`);
  assert.deepEqual((await status()).left, []);
  await call('POST', '/api/queue', { what: 'forget' });
  assert.deepEqual(saved(), []);
  await quit();
});
