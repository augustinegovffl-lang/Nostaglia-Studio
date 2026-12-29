import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeTools, shotsAnswer } from './fake-ai.js';

fakeTools(sandbox({ hardCapUsd: 5 }), shotsAnswer(3));
const { createServer } = await import('../server.js');
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;

const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

async function call(method, url, body) {
  const res = await fetch(base + url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

// Creating a project writes its shots in the background.
async function create(idea) {
  const created = await call('POST', '/api/projects', { idea, sceneCount: 3 });
  assert.equal(created.status, 201);
  for (;;) {
    const { body } = await call('GET', `/api/projects/${created.body.id}`);
    if (body.scenes.length) return body;
    await new Promise((r) => setTimeout(r, 30));
  }
}

test('serves the app page', async () => {
  const res = await fetch(base + '/');
  assert.equal(res.status, 200);
  const page = await res.text();
  assert.match(page, /Nostalgia Studio/);
  // With the same id twice, a part of the page would write into another one.
  const ids = [...page.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
  assert.equal((await fetch(base + '/../package.json')).status, 404);
  // An open page notices an update, and never gets half of the old one.
  assert.equal(res.headers.get('cache-control'), 'no-cache');
  assert.match((await call('GET', '/api/status')).body.version, /^[0-9a-f]{12}$/);
});

test('create, edit and estimate a project', async () => {
  const created = await create('Blowing into game cartridges');
  assert.equal(created.scenes.length, 3);

  const { scenes } = created;
  scenes[0].title = 'Edited';
  const updated = await call('PUT', `/api/projects/${created.id}`, { scenes });
  assert.equal(updated.body.scenes[0].title, 'Edited');

  const est = await call('GET', `/api/projects/${created.id}/estimate`);
  assert.ok(est.body.totalUsd > 0);

  assert.equal((await call('POST', '/api/projects', { idea: '' })).status, 400);
  assert.equal((await call('GET', '/api/projects/not-a-real-id')).status, 404);
});

test('rejects non-JSON writes', async () => {
  const res = await fetch(base + '/api/projects', { method: 'POST', body: 'idea=x' });
  assert.equal(res.status, 415);
});

test('exports a free vertical test video with FFmpeg', { skip: !hasFfmpeg && 'ffmpeg not installed' }, async () => {
  const p = await create("Grandma's kitchen radio");
  const res = await call('POST', `/api/projects/${p.id}/export`, {});
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.costUsd, 0);
  const file = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, 'exports', res.body.file);
  assert.ok(fs.statSync(file).size > 1000);

  const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height:format=duration', '-of', 'json', file], { encoding: 'utf8' });
  const info = JSON.parse(probe.stdout);
  assert.equal(info.streams[0].width, 720);
  assert.equal(info.streams[0].height, 1280);
  assert.ok(Math.abs(Number(info.format.duration) - res.body.durationSec) < 0.5);

  const video = await fetch(base + res.body.url);
  assert.equal(video.status, 200);
  assert.equal(video.headers.get('content-type'), 'video/mp4');
});
