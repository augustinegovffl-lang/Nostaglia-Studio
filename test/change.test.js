// "What should be different?", typed at a finished picture, clip or video.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';
import { isAboutMovement, sceneAt } from '../public/change.js';

const dir = sandbox();
const tools = fakeTools(dir, JSON.stringify({ title: 'Van', same: 'A girl in a raincoat.', shots: [1, 2].map((n) => ({ title: `Scene ${n}`, picture: `HERO waits by a van on a green hill, view ${n}.`, motion: 'HERO waves. Soft wind.' })) }));
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); comfy.close(); });
async function call(method, url, body, type) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'content-type': type || 'application/json' }, body: type ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
async function finished(id) {
  for (let i = 0; i < 6000; i += 1) { // four minutes, because other tests may be running beside this one
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) { 
      assert.equal(run.status, 'done', run.error);
      const p = (await call('GET', `/api/projects/${id}`)).body;
      if (!p.toApprove.length) return p;
      await call('POST', `/api/projects/${id}/parts/approve`, {});
    }
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error('the run never finished');
}
const jobs = (from) => comfy.log.slice(from).map((g) => Object.values(g).find((n) => /Runner(Generate|Edit)|NostalgiaEdit|LTX2MLXGenerate|NostalgiaTake/.test(n.class_type)));
const kinds = (from) => jobs(from).map((j) => (/^Runner|NostalgiaEdit/.test(j.class_type) ? 'picture' : 'clip'));

test('a wish is about the picture unless it is clearly about movement', () => {
  for (const t of ['Make the gas can much bigger', 'Big red gas tank instead of the small one', 'more red sunset', 'Remove the lamp', 'He should wear a hat']) assert.equal(isAboutMovement(t), false, t);
  for (const t of ['He should walk slower', 'Make him wave at me', 'No shaking camera', 'He hugs me at the end']) assert.equal(isAboutMovement(t), true, t);
  assert.deepEqual([0, 4.9, 5.1, 99].map((s) => sceneAt([0, 5.04, 10], s)), [0, 0, 1, 2]);
});

test('a change in a finished video is made in that scene, and put into the video', async () => {
  const { body: can } = await call('POST', '/api/library', { type: 'prop', name: 'Fuel can' });
  const file = path.join(dir, 'can.png');
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=300x300', '-frames:v', '1', file]);
  await call('POST', `/api/library/${can.id}/pictures`, fs.readFileSync(file), 'image/png');
  const { body } = await call('POST', '/api/projects', { idea: 'A van', sceneCount: 2, uses: [can.id], then: 'pictures', options: { kind: 'nostalgia' } });
  await finished(body.id);
  await call('POST', `/api/projects/${body.id}/runs`, { kind: 'video' });
  let p = await finished(body.id);
  assert.deepEqual(p.exports[0].starts.map((s) => s.id), p.scenes.map((s) => s.id));
  assert.ok(Math.abs(p.exports[0].starts[1].at - 121 / 24) < 0.1);

  let from = comfy.log.length;
  const second = p.scenes[1].id;
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'picture', sceneId: second, instruction: 'a big gas tank instead of the small one', then: 'video' });
  p = await finished(p.id);
  assert.deepEqual(kinds(from), ['picture', 'clip', 'clip'], 'the clip before ends on the changed picture, so the film still flows');
  const [edit] = jobs(from);
  assert.match(edit.inputs.prompt, /^Change image 1: a big gas tank instead of the small one\. .*at least twice as wide.*Image 2 shows the fuel can/);
  assert.ok(edit.inputs.reference);
  assert.equal(p.exports.length, 2);
  assert.equal(p.exports[0].key, p.filmKey);

  // A movement: the writer works the wish into the description, and only the clip is made again.
  tools.setAnswer('{"motion": "HERO stands still and nods. Soft wind."}');
  from = comfy.log.length;
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'clip', sceneId: second, instruction: 'no waving, a nod' });
  p = await finished(p.id);
  assert.deepEqual(kinds(from), ['clip']);
  assert.equal(p.scenes[1].motion, 'HERO stands still and nods. Soft wind.');
  assert.match(jobs(from)[0].inputs.prompt, /stands still and nods/);
  assert.equal(p.exports.length, 2, 'only the clip was asked for');
});

test('without the writer the wish comes first', async () => {
  tools.setAnswer('I can not do that.');
  const { body } = await call('POST', '/api/projects', { idea: 'x', mode: 'scenes', empty: true, options: { kind: 'scenes' } });
  body.scenes[0].start = 'words';
  Object.assign(body.scenes[0], { visual: 'A path.', motion: 'Leaves fall.' });
  await call('PUT', `/api/projects/${body.id}`, { scenes: body.scenes });
  await call('POST', `/api/projects/${body.id}/runs`, { kind: 'clip', sceneId: body.scenes[0].id, instruction: 'He hugs me' });
  const p = await finished(body.id);
  assert.equal(p.scenes[0].motion, 'He hugs me. Leaves fall.');
  assert.equal(p.scenes[0].direct.body, 'hug');
  assert.ok(p.shots[p.scenes[0].id].clip);
});
