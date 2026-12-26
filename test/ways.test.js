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
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=white:s=600x600', '-vf', 'drawbox=150:120:300:360:0xe0b090:fill', '-frames:v', '1', path.join(dir, 'front.png')]);
  const gus = await profile('character', 'Gus', '256x520', [['0x2040c0', 90, 150, 70, 330], ['0xe0b090', 100, 60, 50, 90]]);
  await call('POST', `/api/library/${gus.id}/pictures`, fs.readFileSync(path.join(dir, 'front.png')), 'image/png');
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
  assert.deepEqual(p.compared.ways.map((w) => [w.id, w.way]), [['mix', 'mix'], ['again', 'mix'], ['two', 'two'], ['fine', 'fine']]);
  assert.deepEqual(made.map((m) => [m.width, m.height, m.steps, m.seed]), [[1008, 1872, 4, 99], [1008, 1872, 4, 100], [1008, 1872, 4, 99], [1008, 1872, 8, 99]]);
  assert.ok(!p.shots[scene.id].picture, 'nothing is chosen for them');
  const file = (f) => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'media', f);
  const [mix, , two] = p.compared.ways;
  assert.deepEqual(mix.made.sent.map((r) => r.name), ['The approved place', 'Gus', 'Old Truck']);
  assert.deepEqual(two.made.sent.map((r) => r.name), ['The approved place', 'Gus', 'Gus', 'Old Truck']);
  assert.match(mix.made.prompt, /exactly once.*The camera is closer than in image 1: the old truck is large/);
  assert.doesNotMatch(mix.made.prompt, /\bcan\b/, 'the can is only told about where it is painted');
  // The approved can lies on top, as large as the picture, and the light is that of the place.
  assert.ok(mix.made.over.x + mix.made.over.width === 1008 && mix.made.keep.light);
  assert.deepEqual(await sizeOf(file(mix.file)), { width: 1008, height: 1872 });
  // Never squeezed, and small ones larger.
  const big = await sizeOf(file(mix.made.from[1]));
  assert.ok(big.width * big.height > 0.55e6 && Math.abs(big.width / big.height - 256 / 520) < 0.02, JSON.stringify(big));

  p = await call('POST', `/api/projects/${id}/way`, { id: 'again' });
  assert.equal(p.options.way, 'mix');
  assert.equal(p.compared.chosen, 'again');
  assert.ok(p.shots[scene.id].picture, 'it is the picture of its scene now');
  assert.equal(p.shots[scene.id].made.picture.way, 'mix');
  // Exactly the same again keeps its size and steps.
  from = comfy.log.length;
  await call('POST', `/api/projects/${id}/way`, { id: 'mix' });
  p = await call('GET', `/api/projects/${id}`);
  await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId: scene.id, again: p.shots[scene.id].picture.split('/').at(-1) });
  await finished(id);
  p = await finished(id);
  assert.deepEqual([jobs(from)[0].width, jobs(from)[0].seed], [1008, 99]);

  // Everything in one go, with the can, is still there for somebody who wants it.
  await call('PUT', `/api/projects/${id}`, { options: { ...p.options, way: 'whole' } });
  from = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId: scene.id });
  await finished(id);
  const [all] = jobs(from);
  assert.match(all.prompt, /big metal can from image 4, knuckles up/);
  assert.ok(all.prompt.length < 2200);
  assert.match(all.prompt, /outside, on the ground beside the/);
});

test('the mood of the place comes over at every size, and a face keeps its colours', async () => {
  const { matchMood } = await import('../src/pixels.js');
  const draw = (name, size, filter) => { const file = path.join(dir, `${name}.png`); assert.equal(spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=0x604040:s=${size}`, '-vf', filter, '-frames:v', '1', file]).status, 0); return file; };
  const place = draw('red', '672x1248', 'drawbox=0:0:672:600:0x701810:fill');
  const pale = draw('pale', '1008x1872', 'drawbox=0:0:1008:900:0x987868:fill,drawbox=460:1000:80:80:0xe0b090:fill');
  const target = path.join(dir, 'mood.png');
  await matchMood(pale, place, target, { width: 1008, height: 1872 });
  assert.deepEqual(await sizeOf(target), { width: 1008, height: 1872 });
  const at = (x, y) => [...spawnSync('ffmpeg', ['-v', 'error', '-i', target, '-vf', `crop=4:4:${x}:${y},format=rgb24`, '-f', 'rawvideo', '-']).stdout.subarray(0, 3)];
  const [sky, face] = [at(100, 100), at(500, 1040)];
  assert.ok(sky[1] < 90 && sky[0] > sky[1] + 40, `the sky is red: ${sky}`);
  assert.ok(face[0] > face[1] && face[1] > face[2] && face[0] > 150, `still a face: ${face}`);
});
