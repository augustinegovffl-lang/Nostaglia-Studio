import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeTools } from './fake-ai.js';

const dir = sandbox();
fakeTools(dir, JSON.stringify({
  title: 'Pigeon town',
  cast: { narrator: { hair: 'curly' }, twin: { hair: 'curly' } },
  shots: ['In this town, pigeons drive.', 'So we walk.'].map((line) => ({ line, set: 'street', actors: [{ who: 'narrator', do: 'wave', face: 'happy' }] })),
}));
process.env.COMFY_URL = 'http://127.0.0.1:9'; // 3D videos work without ComfyUI
const { createServer } = await import('../server.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

const jpg = path.join(dir, 'frame.jpg');
spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=1080x1920', '-frames:v', '1', jpg]);
const frame = fs.readFileSync(jpg);

async function call(method, url, body, type) {
  const res = await fetch(base + url, { method, headers: { 'content-type': type || 'application/json' }, body: type ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const runOf = async (id) => (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
const create = async (then = 'video') => (await call('POST', '/api/projects', { idea: 'pigeons drive', sceneCount: 2, then, options: { kind: 'story', look: 'toys', voice: 'Samantha' } })).body.id;
async function finished(id) {
  for (let i = 0; i < 6000; i += 1) { // four minutes, because other tests may be running beside this one
    const run = await runOf(id);
    if (!['queued', 'running'].includes(run.status)) return run;
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error('the run never finished');
}
const ask = async (page) => (await call('GET', `/api/draw?page=${page}`)).body.drawing;
const send = (job, page, from, count) => call('POST', `/api/draw/${job.id}/frames?page=${page}&from=${from}&count=${count}`, Buffer.concat(Array(count).fill(frame)), 'image/jpeg');

test('the page draws the shots of a 3D story, and they become a video', async () => {
  const id = await create();
  const seen = [];
  for (let n = 0; n < 2; n += 1) {
    const job = await ask('a');
    seen.push(job.stage.actors[0].who);
    assert.deepEqual([job.width, job.height, job.look, job.cast.narrator.hair, job.cast.twin.hair], [1080, 1920, 'toys', 'none', 'curly']);
    assert.equal((await send(job, 'b', 0, 1)).status, 409, 'only the page that was asked may draw');
    assert.equal((await send(job, 'a', 5, 1)).status, 409, 'no frame may be skipped');
    for (let from = 0; from < job.frames; from += 24) assert.equal((await send(job, 'a', from, Math.min(24, job.frames - from))).status, 200);
  }
  const run = await finished(id);
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(seen, ['narrator', 'narrator']);
  let { body: p } = await call('GET', `/api/projects/${id}`);
  assert.equal(p.exports[0].key, p.filmKey);
  assert.ok(p.scenes.every((s) => p.shots[s.id].ready));

  // Another face makes only that shot out of date, and other clothes do so for all of them.
  p.scenes[1].stage.actors[0].face = 'angry';
  ({ body: p } = await call('PUT', `/api/projects/${id}`, { scenes: p.scenes }));
  assert.deepEqual(p.scenes.map((s) => p.shots[s.id].ready), [true, false]);
  ({ body: p } = await call('PUT', `/api/projects/${id}`, { cast: { narrator: { hair: 'bun' } } }));
  assert.deepEqual(p.scenes.map((s) => p.shots[s.id].ready), [false, false]);
});

test('a reloaded page starts the shot again, and a closed one is reported', async () => {
  process.env.NOSTALGIA_DRAW_WAIT_MS = '1500';
  test.after(() => { delete process.env.NOSTALGIA_DRAW_WAIT_MS; });
  const id = await create();
  const first = await ask('a');
  await send(first, 'a', 0, 5);
  const again = await ask('a');
  assert.equal(again.id, first.id);
  assert.equal((await send(again, 'a', 0, 5)).status, 200);
  const run = await finished(id);
  assert.equal(run.status, 'failed');
  assert.match(run.error, /has to stay open/);
});

test('a drawing can be stopped', async () => {
  const id = await create();
  const job = await ask('a');
  await call('POST', `/api/projects/${id}/stop`, {});
  assert.equal((await finished(id)).status, 'stopped');
  assert.equal((await send(job, 'a', 0, 1)).status, 409);
});

test('an FFmpeg that hangs while it saves a shot is ended, and the page draws that shot once more', async () => {
  const [hangs, real] = [path.join(dir, 'hangs', 'ffmpeg'), process.env.FFMPEG_PATH];
  fs.mkdirSync(path.dirname(hangs));
  fs.writeFileSync(path.join(path.dirname(hangs), 'ffprobe'), '#!/bin/sh\nexec ffprobe "$@"\n', { mode: 0o755 });
  // The first one takes all pictures and then never ends.
  fs.writeFileSync(hangs, `#!/bin/bash\ncase "$*" in *mjpeg*) if [ ! -e "${dir}/hung" ]; then touch "${dir}/hung"; cat > /dev/null; exec sleep 300; fi;; esac\nexec ${real || 'ffmpeg'} "$@"\n`, { mode: 0o755 });
  Object.assign(process.env, { FFMPEG_PATH: hangs, NOSTALGIA_SAVE_MS: '1500' });
  try {
    const id = await create();
    const drawn = [];
    const draw = async () => {
      const job = await ask('a');
      drawn.push(job.id);
      for (let from = 0; from < job.frames; from += 24) assert.equal((await send(job, 'a', from, Math.min(24, job.frames - from))).status, 200);
    };
    for (let n = 0; n < 3; n += 1) await draw();
    const run = await finished(id);
    assert.equal(run.status, 'done', run.error);
    assert.deepEqual([drawn[0] === drawn[1], drawn[1] === drawn[2], fs.existsSync(path.join(dir, 'hung'))], [true, false, true]);
  } finally {
    delete process.env.NOSTALGIA_SAVE_MS;
    if (real) process.env.FFMPEG_PATH = real; else delete process.env.FFMPEG_PATH;
  }
});
