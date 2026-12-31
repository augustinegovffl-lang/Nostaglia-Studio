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
  for (let i = 0; i < 6000; i += 1) { // four minutes, because other tests may be running beside this one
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
  assert.equal(comfy.log.length - from, 3, 'the place, the truck that is put into it, and the can, and then it waits');
  assert.equal(p.waiting.compare, true);
  assert.ok(!p.compared);

  from = comfy.log.length;
  await call('POST', `/api/projects/${id}/parts/approve`, {});
  p = await finished(id);
  const made = jobs(from);
  assert.deepEqual(p.compared.ways.map((w) => [w.id, w.way]), [['two', 'two'], ['two-2', 'two'], ['two-3', 'two'], ['fine', 'fine']]);
  assert.deepEqual(made.map((m) => [m.width, m.height, m.steps, m.seed]), [[1008, 1872, 4, 99], [1008, 1872, 4, 100], [1008, 1872, 4, 101], [1008, 1872, 8, 99]]);
  assert.ok(!p.shots[scene.id].picture, 'nothing is chosen for them');
  const file = (f) => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'media', f);
  const [two] = p.compared.ways;
  assert.deepEqual(two.made.sent.map((r) => r.name), ['The approved place', 'Gus', 'Gus', 'Old Truck']);
  assert.match(two.made.prompt, /exactly once.*The hero is close to the camera and large/);
  assert.doesNotMatch(two.made.prompt, /\bcan\b/, 'the can is only told about where it is painted');
  // The approved can lies on top, as large as the picture, and the light is that of the place.
  assert.ok(two.made.over.x + two.made.over.width === 1008 && two.made.keep.light);
  assert.deepEqual(await sizeOf(file(two.file)), { width: 1008, height: 1872 });
  // Never squeezed, and small ones larger.
  const big = await sizeOf(file(two.made.from[1]));
  assert.ok(big.width * big.height > 0.55e6 && Math.abs(big.width / big.height - 256 / 520) < 0.02, JSON.stringify(big));

  p = await call('POST', `/api/projects/${id}/way`, { id: 'two-2' });
  assert.equal(p.options.way, 'two');
  assert.equal(p.compared.chosen, 'two-2');
  assert.ok(p.shots[scene.id].picture, 'it is the picture of its scene now');
  assert.equal(p.shots[scene.id].made.picture.way, 'two');
  // The other scenes follow, and the chosen picture stays.
  const chosen = p.shots[scene.id].picture;
  // Scenes that don't carry on from each other share its place, as the button on the page asks for, and nothing has to be approved.
  await call('PUT', `/api/projects/${id}`, { options: { ...p.options, place: true } });
  assert.equal(p.options.seed, 100);
  from = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'pictures' });
  p = await finished(id);
  assert.equal(p.shots[scene.id].picture, chosen);
  assert.ok(p.scenes.every((s) => p.shots[s.id].picture));
  assert.ok(!p.waiting);
  assert.deepEqual(jobs(from).map((m) => m.width), [1008]);
  // Comparing once more changes nothing until somebody chooses.
  const before = p.scenes.map((s) => p.shots[s.id].picture);
  await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId: scene.id, ask: true, compare: true });
  p = await finished(id);
  assert.deepEqual([p.options.way, p.compared.ways.length, p.compared.chosen], ['two', 4, undefined]);
  assert.deepEqual(p.scenes.map((s) => p.shots[s.id].picture), before);
  await call('POST', `/api/projects/${id}/way`, { id: 'two-2' });
  // A picture from before an update gets the better can when the video is opened, without painting.
  const { getProject, saveProject } = await import('../src/storage.js');
  const old = getProject(id);
  const version = old.media[scene.id].pictures.at(-1);
  delete version.made.tidy;
  version.checks = [{ level: 'warn', text: 'Something else' }];
  saveProject(old);
  from = comfy.log.length;
  p = await call('GET', `/api/projects/${id}`);
  assert.equal(comfy.log.length, from);
  assert.match(p.shots[scene.id].picture, /-t3\.png$/);
  assert.equal((await call('GET', `/api/projects/${id}`)).shots[scene.id].picture, p.shots[scene.id].picture, 'only once');
  assert.deepEqual(p.shots[scene.id].checks.map((c) => c.text), ['Something else']);
  // Exactly the same again keeps its size and steps.
  from = comfy.log.length;
  await call('POST', `/api/projects/${id}/way`, { id: 'two' });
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

test('somebody at the wheel: the app moves the one vehicle closer, and only shows the upper body', async () => {
  const lib = (await call('GET', '/api/library')).assets ?? await call('GET', '/api/library');
  const [gus, truck] = ['Gus', 'Old Truck'].map((name) => lib.find((a) => a.name === name));
  const { id } = await call('POST', '/api/projects', { idea: 'Gus sits in the Old Truck', sceneCount: 2, uses: [gus.id, truck.id], options: { kind: 'nostalgia', detail: 'best' } });
  let p = await finished(id);
  const visual = 'The Old Truck stands on a slope. HERO sits behind the wheel of the Old Truck.';
  p = await call('PUT', `/api/projects/${id}`, { scenes: p.scenes.map((s, i) => ({ ...s, follows: false, seed: 7, ...(i ? {} : { visual }) })), options: { ...p.options, way: 'two', approve: false, place: true } });
  // Their truck, a red box, is put into the finished photograph of the place at the lower middle.
  const hill = 'drawbox=0:0:672:600:0x903010:fill';
  const paint = (inputs, target) => {
    if (inputs.width !== 672) return false;
    const box = /Put the old truck from image 2 into it/.test(inputs.prompt) ? ',drawbox=150:760:380:230:0xc02020:fill' : '';
    return spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=0x405020:s=672x1248', '-vf', hill + box, '-frames:v', '1', target]).status === 0;
  };
  comfy.paint = paint;
  const from = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId: p.scenes[0].id });
  p = await finished(id);
  // The box is as red as a can, so the app asks about the place first.
  if (p.waiting) await call('POST', `/api/projects/${id}/parts/approve`, {});
  p = await finished(id);
  comfy.paint = null;
  const { sent, prompt } = p.shots[p.scenes[0].id].made.picture;
  const said = jobs(from).map((j) => j.prompt);
  assert.equal(said.length, 3, 'the place, the truck in it, and the scene');
  assert.match(said[0], /The place is deserted\./);
  assert.ok(!said.some((t) => /^Remove the old truck/.test(t)), 'the place without it is there already');
  assert.deepEqual(sent.map((r) => r.name), ['The approved place, with its vehicle closer', 'Gus, from the hips up', 'Gus']);
  assert.match(prompt, /the light and the old truck, seen from where the camera is.*sits low inside the old truck.*much larger than the hero/);
  assert.doesNotMatch(prompt, /\blegs?\b|camera is closer/);
  const view = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'media', sent[0].file);
  const at = (x, y) => [...spawnSync('ffmpeg', ['-v', 'error', '-i', view, '-vf', `crop=4:4:${x}:${y},format=rgb24`, '-f', 'rawvideo', '-']).stdout.subarray(0, 3)];
  const red = (c) => c[0] > 150 && c[1] < 60;
  assert.ok(red(at(50, 800)) && red(at(620, 800)), 'it fills the width now');
  assert.ok(!red(at(300, 975)), 'and the small one is gone');
});

test('scraps of the pale wall in the cut-out can become shadow, and a pale can stays', async () => {
  const { tidyHeld } = await import('../src/pixels.js');
  const draw = (name, colour, extra) => { const file = path.join(dir, `${name}.png`); const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=black@0:s=672x1248,format=rgba', '-vf', `drawbox=200:740:400:508:${colour}@1:fill:replace=1${extra}`, '-frames:v', '1', file], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return file; };
  const target = path.join(dir, 'tidied.png');
  const at = (x, y) => [...spawnSync('ffmpeg', ['-v', 'error', '-i', target, '-vf', `crop=1:1:${x}:${y},format=rgba`, '-f', 'rawvideo', '-']).stdout.subarray(0, 4)];
  assert.equal(await tidyHeld(draw('scraps', '0x701010', ',drawbox=340:900:40:10:0xd0c8c8@1:fill:replace=1,drawbox=586:1000:2:200:0xa09898@1:fill:replace=1'), target), true);
  for (const [x, y] of [[360, 905], [586, 1100]]) { const c = at(x, y); assert.ok(c[1] < 60 && c[3] === 255, `${x},${y}: ${c}`); }
  assert.equal(await tidyHeld(draw('pale-can', '0xd0d0d0', ''), target), false);
  assert.ok(at(360, 905)[0] > 200);
});

test('a hero who holds the can: one picture of the can, and none of the two together', async () => {
  const lib = (await call('GET', '/api/library')).assets ?? await call('GET', '/api/library');
  const [gus, can] = ['Gus', 'Fuel Can'].map((name) => lib.find((a) => a.name === name));
  const { id } = await call('POST', '/api/projects', { idea: 'Gus gets the Fuel Can', sceneCount: 2, uses: [gus.id, can.id], options: { kind: 'nostalgia' } });
  let p = await finished(id);
  p = await call('PUT', `/api/projects/${id}`, { scenes: p.scenes.map((s, i) => ({ ...s, follows: false, ...(i ? {} : { visual: 'HERO holds the Fuel Can against the chest with both arms.' }) })), options: { ...p.options, way: 'two', place: true } });
  const { planScene } = await import('../src/parts.js');
  const { getProject } = await import('../src/storage.js');
  const project = getProject(id);
  const plan = await planScene(project, project.scenes[0]);
  assert.deepEqual(plan.refs.map((r) => r.role), ['character', 'character', 'thing']);
  assert.match(plan.prompt, /as wide as the whole chest/);
  assert.equal(plan.unsized, false);
});
