// The same scene in every way the app knows, side by side, and the chosen one for all scenes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
const VISUAL = 'The Old Truck stands on a slope. HERO leans against the side of the Old Truck. The viewer\'s two hands hold the Fuel Can by its handle.';
fakeTools(dir, JSON.stringify({ title: 'x', same: '', shots: [VISUAL, 'HERO smiles.'].map((picture, i) => ({ title: `${i}`, picture, motion: 'HERO waves.' })) }));
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { sizeOf } = await import('../src/pixels.js');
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
  for (let i = 0; i < 1500; i += 1) {
    const run = (await call('GET', '/api/status')).runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) { assert.equal(run.status, 'done', run.error); return call('GET', `/api/projects/${id}`); }
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error('the run never finished');
}
async function profile(type, name, size, boxes) {
  const file = path.join(dir, `${name}.png`);
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=white:s=${size}`, '-vf', boxes.map(([c, x, y, w, h]) => `drawbox=${x}:${y}:${w}:${h}:${c}:fill`).join(','), '-frames:v', '1', file], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const { id } = await call('POST', '/api/library', { type, name });
  return call('POST', `/api/library/${id}/pictures`, fs.readFileSync(file), 'image/png');
}
const jobs = (from) => comfy.log.slice(from).map((g) => Object.values(g).find((n) => /Runner(Generate|Edit)|NostalgiaEdit/.test(n.class_type)).inputs);

test('one press makes a scene in every way, and the best one is used for all', async () => {
  const gus = await profile('character', 'Gus', '256x520', [['0x2040c0', 90, 150, 70, 330], ['0xe0b090', 100, 60, 50, 90]]);
  const truck = await profile('vehicle', 'Old Truck', '861x627', [['0x705030', 60, 200, 740, 300]]);
  const can = await profile('prop', 'Fuel Can', '500x700', [['0xb01010', 100, 150, 300, 450]]);
  const { id } = await call('POST', '/api/projects', { idea: 'Gus ran out of gas and I bring him the Fuel Can', sceneCount: 2, uses: [gus.id, truck.id, can.id], options: { kind: 'nostalgia', detail: 'best' } });
  let p = await finished(id);
  p = await call('PUT', `/api/projects/${id}`, { scenes: p.scenes.map((s, i) => ({ ...s, follows: false, seed: 99, ...(i ? {} : { visual: VISUAL }) })) });
  const [scene] = p.scenes;
  let from = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId: scene.id, ask: true, compare: true });
  p = await finished(id);
  assert.equal(comfy.log.length - from, 2, 'the place and the can, and then it waits');
  assert.equal(p.waiting.compare, true);
  assert.ok(!p.compared);

  from = comfy.log.length;
  await call('POST', `/api/projects/${id}/parts/approve`, {});
  p = await finished(id);
  const made = jobs(from);
  assert.deepEqual(p.compared.ways.map((w) => w.id), ['plain', 'prepared', 'whole', 'large', 'steps']);
  assert.deepEqual(made.map((m) => [m.width, m.height, m.steps, m.seed]), [[672, 1248, 4, 99], [672, 1248, 4, 99], [672, 1248, 4, 99], [1008, 1872, 4, 99], [672, 1248, 8, 99]]);
  assert.ok(!p.shots[scene.id].picture, 'nothing is chosen for them');
  const file = (f) => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'media', f);
  const [plain, prepared, whole, large] = p.compared.ways;
  assert.deepEqual(plain.made.sent.map((r) => r.role), ['place', 'character']);
  assert.deepEqual(prepared.made.sent.map((r) => r.role), ['place', 'character', 'face']);
  assert.ok(plain.made.over && prepared.made.over && !whole.made.over && !whole.made.keep);
  // The can is told about only where it is painted.
  assert.doesNotMatch(plain.made.prompt, /\bcan\b/);
  assert.match(whole.made.prompt, /big metal can from image 4, knuckles up/);
  assert.ok(whole.made.prompt.length < 2200 && !whole.checks.some((c) => /too long/.test(c.text)));
  assert.match(whole.made.prompt, /outside, on the ground beside the/);
  assert.equal(whole.made.from.length, 4);
  // Never squeezed, and small ones larger.
  const small = await sizeOf(file(plain.made.from[1]));
  const big = await sizeOf(file(prepared.made.from[1]));
  assert.deepEqual(small, { width: 256, height: 512 });
  assert.ok(big.width * big.height > 0.55e6 && Math.abs(big.width / big.height - 256 / 520) < 0.02, JSON.stringify(big));
  assert.deepEqual(await sizeOf(file(large.file)), { width: 1008, height: 1872 });

  p = await call('POST', `/api/projects/${id}/way`, { id: 'whole' });
  assert.equal(p.options.way, 'whole');
  assert.ok(p.shots[scene.id].picture, 'it is the picture of its scene now');
  assert.equal(p.shots[scene.id].made.picture.way, 'whole');
  // Exactly the same again keeps its size and steps.
  from = comfy.log.length;
  await call('POST', `/api/projects/${id}/way`, { id: 'large' });
  p = await call('GET', `/api/projects/${id}`);
  await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId: scene.id, again: p.shots[scene.id].picture.split('/').at(-1) });
  await finished(id);
  assert.deepEqual([jobs(from)[0].width, jobs(from)[0].seed], [1008, 99]);
});
