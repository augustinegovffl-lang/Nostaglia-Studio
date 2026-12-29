// One picture to try things out: only what it needs is made, it stops for a yes, and afterwards it says what it took.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
const VM = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                               10000.
Pages wired down:                        200000.
Pages purgeable:                          10000.
Anonymous pages:                         500000.
Pages occupied by compressor:             60000.
`;
fs.mkdirSync(path.join(dir, 'bin'));
fs.writeFileSync(path.join(dir, 'bin', 'vm_stat'), `#!/bin/sh\ncat <<'X'\n${VM}X\n`, { mode: 0o755 });
process.env.PATH = `${path.join(dir, 'bin')}:${process.env.PATH}`;
const shots = ['A track crosses a hill. HERO stands about four metres away.', 'HERO stands about two metres away.', 'HERO smiles, about one metre away.'];
fakeTools(dir, JSON.stringify({ title: 'x', same: '', shots: shots.map((picture, i) => ({ title: `${i}`, picture, motion: 'HERO waves.' })) }));
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { swapUsed, usedMemory } = await import('../src/memory.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); comfy.close(); });
async function call(method, url, body, type = 'application/json') {
  const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  const data = await res.json();
  assert.ok(res.ok, data.error);
  return data;
}
async function finished(id) {
  for (let i = 0; i < 6000; i += 1) { // four minutes, because other tests may be running beside this one
    const run = (await call('GET', '/api/status')).runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) { assert.equal(run.status, 'done', run.error); return call('GET', `/api/projects/${id}`); }
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error('the run never finished');
}

test('memory is read the way the Mac prints it', () => {
  assert.equal(usedMemory(VM), 750000 * 16384);
  assert.equal(usedMemory('nothing'), null);
  assert.equal(swapUsed('total = 2048.00M  used = 512.50M  free = 1535.50M  (encrypted)'), 512.5 * 2 ** 20);
  assert.equal(swapUsed(''), null);
});

test('one test picture: the place, a yes, that scene, and nothing else', async () => {
  const hero = await call('POST', '/api/library', { type: 'character', name: 'Gus' });
  for (const [i, colour] of ['red', 'blue', 'green'].entries()) {
    const file = path.join(dir, `gus-${i}.png`);
    spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=${colour}:s=600x1000`, '-frames:v', '1', file]);
    await call('POST', `/api/library/${hero.id}/pictures`, fs.readFileSync(file), 'image/png');
  }
  const { id } = await call('POST', '/api/projects', { idea: 'Gus on a hill', sceneCount: 3, uses: [hero.id], options: { kind: 'nostalgia', detail: 'best' } });
  let p = await finished(id);
  const [, second] = p.scenes;
  await call('PUT', `/api/projects/${id}`, { ...p, scenes: p.scenes.map((s) => (s === second ? { ...s, seed: 777 } : s)) });
  const from = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId: second.id, ask: true });
  p = await finished(id);
  assert.equal(comfy.log.length - from, 1, 'only the place');
  assert.equal(p.waiting.ask, true);
  assert.equal(p.toApprove.length, 1);
  assert.ok(!p.shots[second.id].picture);

  // A place that isn't right is made again, and that still leads to the one scene only.
  await call('POST', `/api/projects/${id}/parts/${p.toApprove[0]}/again`, {});
  p = await finished(id);
  assert.equal(comfy.log.length - from, 2);
  assert.equal(p.waiting.sceneId, second.id);

  await call('POST', `/api/projects/${id}/parts/approve`, {});
  p = await finished(id);
  assert.equal(comfy.log.length - from, 3);
  assert.deepEqual(p.scenes.map((s) => !!p.shots[s.id].picture), [false, true, false]);
  const { made } = p.shots[second.id];
  assert.equal(made.picture.seed, 777);
  assert.equal(made.picture.detail, 'best');
  assert.equal(made.picture.redrawn, false);
  assert.equal(made.picture.sent.filter((r) => r.by === 'you').length, 3);
  assert.equal(made.picture.measured.arrived.length, 4);
  assert.equal(made.picture.measured.model, 9e9);
  assert.equal(made.picture.measured.mac.most, 750000 * 16384);
  assert.ok(made.picture.measured.seconds > 0);

  // Again with the seed that is set, and not with the next one.
  await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId: second.id, ask: true });
  p = await finished(id);
  assert.equal(comfy.log.length - from, 4);
  assert.equal(p.shots[second.id].made.picture.seed, 777);
});

test('a video with separate scenes, or with one, gets a shared place too when it is asked for', async () => {
  const hills = await call('POST', '/api/library', { type: 'place', name: 'Green hills' });
  const file = path.join(dir, 'hills.png');
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=green:s=600x600', '-frames:v', '1', file]);
  await call('POST', `/api/library/${hills.id}/pictures`, fs.readFileSync(file), 'image/png');
  const [gus] = (await call('GET', '/api/library')).filter((u) => u.type === 'character');
  const { id } = await call('POST', '/api/projects', { idea: 'Gus on a hill', sceneCount: 3, uses: [gus.id, hills.id], options: { kind: 'nostalgia' } });
  let p = await finished(id);
  p = await call('PUT', `/api/projects/${id}`, { ...p, scenes: p.scenes.map((s) => ({ ...s, follows: false })) });
  const planned = async () => (await call('GET', `/api/projects/${id}/plan`));
  assert.ok((await planned()).scenes[1].refs.some((r) => r.name === 'Green hills'), 'without a place, the hills are copied into the scene');
  p = await call('PUT', `/api/projects/${id}`, { ...p, options: { ...p.options, place: true } });
  const plan = await planned();
  assert.deepEqual(plan.parts.map((x) => x.kind), ['place']);
  for (const s of plan.scenes) {
    assert.equal(s.refs[0].role, 'place');
    assert.ok(!s.refs.some((r) => r.name === 'Green hills'));
  }
  const from = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId: p.scenes[1].id, ask: true });
  p = await finished(id);
  assert.equal(comfy.log.length - from, 1);
  assert.equal(p.waiting.sceneId, p.scenes[1].id);
  await call('POST', `/api/projects/${id}/parts/approve`, {});
  p = await finished(id);
  assert.equal(comfy.log.length - from, 2);
  assert.equal(p.shots[p.scenes[1].id].made.picture.sent[0].role, 'place');
});
