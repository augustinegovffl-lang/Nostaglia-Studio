// The pictures that somebody supplies: what is really sent, the parts that wait for a yes, prompts and seeds of one's own.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
const tools = fakeTools(dir, '{}');
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { cutHeld, cutOut, hasCan, keepPlace, peel, uncover } = await import('../src/pixels.js');
const { layCanOver } = await import('../src/film.js');
const { ownScenes, scenePieces } = await import('../src/nostalgia.js');
const { nameIn } = await import('../src/library.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); comfy.close(); });

async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
async function finished(id) {
  for (let i = 0; i < 6000; i += 1) { // four minutes, because other tests may be running beside this one
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) return assert.equal(run.status, 'done', run.error);
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error('the run never finished');
}
const get = async (id) => (await call('GET', `/api/projects/${id}`)).body;
const plan = async (id) => { const { status, body } = await call('GET', `/api/projects/${id}/plan`); assert.equal(status, 200, body.error); return body; };
const jobs = (from = 0) => comfy.log.slice(from).map((g) => Object.values(g).find((n) => /Runner(Generate|Edit)|NostalgiaEdit/.test(n.class_type)));
const draw = (name, size, ...boxes) => {
  const file = path.join(dir, `${name}.png`);
  const [back, ...rest] = boxes;
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=${back}:s=${size}`, ...(rest.length ? ['-vf', rest.map(([c, x, y, w, h]) => `drawbox=${x}:${y}:${w}:${h}:${c}:fill`).join(',')] : []), '-frames:v', '1', file], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return file;
};
const at = (file, x, y) => [...spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `crop=4:4:${x}:${y},scale=1:1`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout];
const close = (a, b, most = 12) => a.every((v, i) => Math.abs(v - b[i]) <= most);

// A little world: green ground under an orange sky, and somebody blue.
const place = () => draw('place', '672x1248', '0xd06020', ['0x406020', 0, 620, 672, 628], ['0x705030', 60, 560, 200, 120]);
const person = (x = 300, y = 500, colour = '0x2040c0') => [[colour, x, y, 110, 330], ['0xe0b090', x + 20, y - 90, 70, 90]];

async function profile(type, name, files, more = {}) {
  const { body } = await call('POST', '/api/library', { type, name, ...more });
  assert.ok(body.id, body.error);
  let saved = body;
  for (const f of files) saved = (await call('POST', `/api/library/${body.id}/pictures`, fs.readFileSync(f), 'image/png')).body;
  return saved;
}
const story = (visuals) => tools.setAnswer(JSON.stringify({ title: 'x', same: '', shots: visuals.map((picture, i) => ({ title: `${i}`, picture, motion: 'HERO waves.' })) }));

let id; let gus; let truck; let can; let look;

test('the person\'s own pictures go into every scene, the plan says so beforehand, and nothing is made in bulk without a yes', async () => {
  gus = await profile('character', 'Gus', [draw('gus', '600x1100', 'white', ...person(240, 300)), draw('gus-side', '600x1100', 'white', ...person(200, 300))]);
  truck = await profile('vehicle', 'Old Truck', [draw('truck', '900x600', 'white', ['0x705030', 100, 200, 700, 260])]);
  can = await profile('prop', 'Fuel Can', [draw('can', '500x700', 'white', ['0xb01010', 100, 150, 300, 450])]);
  look = await profile('style', 'Red evening', [draw('look', '600x600', '0xc02010')]);
  comfy.paint = (inputs, target, fileOf) => {
    // The hero stands in the place, and everything else is a little different, as the model does.
    if (!/Put the cartoon hero into it/.test(inputs.prompt)) return false;
    const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', fileOf(inputs.image), '-vf', `eq=brightness=0.03,${person().map(([c, x, y, w, h]) => `drawbox=${x}:${y}:${w}:${h}:${c}:fill`).join(',')}`, target]);
    return r.status === 0;
  };
  story(['A track crosses a hill. HERO stands beside the Old Truck, about four metres away.', 'HERO stands about two metres away.', 'HERO sits at the steering wheel of the Old Truck.', 'HERO smiles, about one metre away.']);
  const { body } = await call('POST', '/api/projects', { idea: 'Gus ran out of gas and I bring him the Fuel Can', sceneCount: 4, uses: [gus.id, truck.id, can.id, look.id], then: 'pictures', options: { kind: 'nostalgia' } });
  id = body.id;
  await finished(id);
  let p = await get(id);
  assert.equal(jobs().length, 3, 'only the place, the truck that was put into it, and the can');
  assert.equal(p.toApprove.length, 2);
  assert.ok(p.scenes.every((s) => !p.shots[s.id].picture));
  const [first, put, hand] = jobs();
  // Their truck is a flat drawing. Painted in one go with it, the place would become a drawing too.
  assert.match(first.inputs.prompt, /A track crosses a hill\. The place is deserted\. Image 1 shows only the look/);
  assert.doesNotMatch(first.inputs.prompt, /truck|cartoon/);
  assert.match(put.inputs.prompt, /photograph of a place with nobody in it\. Put the old truck from image 2 into it, exactly once.*The old truck is a flat 2D drawing/);
  assert.match(hand.inputs.prompt, /drawing of a can that hangs from a fist.*The can looks exactly as in image 1.*the same shape/);

  const before = await plan(id);
  assert.deepEqual(before.parts.map((x) => [x.kind, x.asks, !!x.now.url]), [['place', true, true], ['hand', true, true]]);
  await call('POST', `/api/projects/${id}/parts/approve`, {});
  await finished(id);
  p = await get(id);
  assert.ok(p.scenes.every((s) => p.shots[s.id].picture));
  // Truthful: the plan and what was sent are the same.
  const sent = p.scenes.map((s) => p.shots[s.id].made.picture);
  assert.deepEqual(sent.map((m) => m.prompt), before.scenes.map((s) => s.prompt));
  assert.deepEqual(jobs().slice(3).map((j) => j.inputs.prompt), before.scenes.map((s) => s.prompt));
  assert.deepEqual(sent.map((m) => m.sent.slice(1).map((r) => r.file)), before.scenes.map((s) => s.refs.slice(1).map((r) => r.file)));
  for (const m of sent) {
    assert.ok(m.sent.some((r) => gus.pictures.some((x) => x.file === r.file) && r.by === 'you'), 'the original character is in every scene');
    assert.ok(m.sent.length <= 4 && !m.sent.some((r) => r.role === 'hero'), 'and no redrawn one');
  }
  assert.equal(jobs()[3].class_type, 'NostalgiaEdit');
  // With the can in his arms, its size comes from the two pictures themselves, and the can is the person's own.
  const holds = p.scenes.findIndex((s) => /holds the Fuel Can with both arms/.test(s.visual));
  assert.deepEqual(sent[holds].sent.map((r) => r.role), ['place', 'character', 'guide', 'thing']);
  assert.equal(sent[holds].sent[3].file, can.pictures[0].file);
});

test('one scene is made again, with words, a seed and pictures of one\'s own, and the others stay', async () => {
  let p = await get(id);
  const others = () => p.scenes.filter((_, i) => i !== 1).map((s) => p.shots[s.id].picture);
  const kept = others();
  Object.assign(p.scenes[1], { prompt: 'Image 2 is Gus.  He stands in image 1.', seed: 77, refs: [gus.pictures[1].file] });
  p = (await call('PUT', `/api/projects/${id}`, { scenes: p.scenes })).body;
  assert.equal(p.shots[p.scenes[1].id].picture, null);
  assert.equal(p.scenes[1].mine, true);
  assert.ok((await plan(id)).scenes[1].changed);
  await call('POST', `/api/projects/${id}/runs`, { kind: 'pictures' });
  await finished(id);
  const { inputs } = jobs().at(-1);
  assert.deepEqual([inputs.prompt, inputs.seed], ['Image 2 is Gus.  He stands in image 1.', 77]);
  p = await get(id);
  assert.deepEqual(p.shots[p.scenes[1].id].made.picture.sent.map((r) => r.file).slice(1), [gus.pictures[1].file]);
  assert.deepEqual(others(), kept);
  // Written again from the idea, what somebody changed stays.
  const { visual } = p.scenes[1];
  await call('POST', `/api/projects/${id}/runs`, { kind: 'write' });
  await finished(id);
  p = await get(id);
  assert.equal(p.scenes[1].visual, visual);
  assert.equal(p.scenes[1].prompt, 'Image 2 is Gus.  He stands in image 1.');
});

test('a part can be made again, gone back to, told in other words, or replaced by a photo without anybody in it', async () => {
  let p = await get(id);
  const name = Object.keys(p.parts).find((n) => n.startsWith('place-'));
  const old = p.parts[name].file;
  await call('PUT', `/api/projects/${id}/parts/place`, { prompt: 'A quiet hill.' });
  await call('POST', `/api/projects/${id}/parts/${name}/again`, {});
  await finished(id);
  assert.equal(jobs().at(-2).inputs.prompt, 'A quiet hill.');
  assert.match(jobs().at(-1).inputs.prompt, /Put the old truck from image 2 into it/, 'their truck still stands there');
  p = await get(id);
  assert.deepEqual(p.toApprove, [name]);
  assert.notEqual(p.parts[name].file, old);
  p = (await call('POST', `/api/projects/${id}/parts/${name}/version`, { file: old })).body;
  assert.equal(p.parts[name].file, old);
  assert.deepEqual(p.toApprove, []);
  // Nobody could look at this one, so it is not taken.
  const { status, body } = await call('POST', `/api/projects/${id}/parts/${name}/picture`, fs.readFileSync(place()), 'image/png');
  assert.equal(status, 400);
  assert.match(body.error, /somebody in this picture/);
  assert.equal((await call('POST', `/api/projects/${id}/parts/sky/again`, {})).status, 404);
});

test('scenes written as Scene 1, Scene 2 are filmed word for word, without the ready-made story', async () => {
  assert.equal(ownScenes('A story about scene 1 of my life'), null);
  const { body } = await call('POST', '/api/projects', { idea: 'Red evening light. Scene 1: Gus sleeps under a tree beside the Fuel Can. Scene 2: He wakes up and looks at me, two metres away.', uses: [gus.id, can.id], then: 'pictures', options: { kind: 'nostalgia', approve: false } });
  await finished(body.id);
  const p = await get(body.id);
  assert.deepEqual(p.scenes.map((s) => s.visual), ['HERO sleeps under a tree beside the Fuel Can.', 'HERO wakes up and looks at me, two metres away.']);
  assert.ok(p.scenes.every((s) => s.mine));
  assert.match(p.notice, /word for word.*Red evening light/);
  assert.ok(p.scenes.every((s) => p.shots[s.id].picture), 'without waiting, because that was turned off');
});

test('a set seed gives the same pictures again', async () => {
  story(['A hill. HERO waits.', 'HERO waves.']);
  const seeds = [];
  for (let n = 0; n < 2; n += 1) {
    const from = comfy.log.length;
    const { body } = await call('POST', '/api/projects', { idea: 'A walk', sceneCount: 2, uses: [gus.id], then: 'pictures', options: { kind: 'nostalgia', approve: false, seed: 1234 } });
    await finished(body.id);
    seeds.push(jobs(from).map((j) => j.inputs.seed));
  }
  assert.deepEqual(seeds[0], seeds[1]);
  assert.equal(seeds[0][0], 1234);
});

test('an old can is seen and painted over, and a red evening is not taken for one', async () => {
  const empty = place();
  const held = path.join(dir, 'held.png');
  await layCanOver(empty, held, 'red');
  assert.deepEqual([await hasCan(empty), await hasCan(held), await hasCan(draw('red', '672x1248', '0x901808'))], [false, true, false]);
  const clean = path.join(dir, 'clean.png');
  assert.equal(await uncover(held, clean), true);
  assert.equal(await hasCan(clean), false);
  assert.ok(close(at(clean, 420, 1100), at(empty, 420, 1100), 20), 'there is ground where the can was');
});

test('only the hero is new in a scene: the place stays the same, and a second hero is left out', async () => {
  const empty = place();
  const [w, target] = ['672x1248', path.join(dir, 'kept.png')];
  const painted = draw('painted', w, '0xb87038', ['0x546838', 0, 620, 672, 628], ['0x785c40', 60, 560, 200, 120], ...person(400, 480), ...person(80, 850).map(([c, x, y, a, b]) => [c, x, y, a * 0.8, b * 0.8]));
  const { share, extra } = await keepPlace(painted, empty, target, { most: 1 });
  assert.equal(extra, 1);
  assert.ok(share > 0.05 && share < 0.4);
  assert.ok(close(at(target, 600, 100), at(empty, 600, 100), 3) && close(at(target, 120, 1000), at(empty, 120, 1000), 6), 'the light has not faded, and the second one is gone');
  const [r, , b] = at(target, 450, 650);
  assert.ok(b > r + 60, 'the hero is there');
  assert.equal((await keepPlace(painted, empty, target)).extra, 0);
});

test('somebody on a plain background is cut out, and a full picture is not', async () => {
  const target = path.join(dir, 'cut.png');
  const box = await cutOut(draw('alone', '600x1100', 'white', ...person(240, 300)), target);
  assert.ok(Math.abs(box.left - 240 / 600) < 0.02 && Math.abs(box.height - 420 / 1100) < 0.02);
  const busy = path.join(dir, 'busy.png');
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=600x1100', '-frames:v', '1', busy]);
  assert.equal(await cutOut(busy, target), null);
});

test('the words never ask for two poses at once, and what is left out has a reason', () => {
  const visual = 'HERO sits at the steering wheel of the Jeep, three metres away. The viewer\'s knees are seen. The sky is grey.';
  const { pieces, dropped } = scenePieces({ visual, nameIn, camera: null, refs: [{ role: 'character', name: 'Gus', where: 'image 2' }], uses: [{ type: 'vehicle', name: 'Jeep' }], noText: '' });
  const words = pieces.map((p) => p.text).join(' ');
  assert.match(words, /only steering wheel/);
  assert.doesNotMatch(words, /firmly on the ground|knees|grey|undefined/);
  assert.equal(dropped.length, 2);
  assert.ok(dropped.every((d) => d.why));
});

// What the first real picture from a Mac looked like: light on the wall, and the can smaller and higher than it was drawn.
const WANT = { left: 0.32, top: 0.59, width: 0.68, height: 0.41, area: 0.22 };
const held = (name, wall, { arm = 672 } = {}) => {
  const file = path.join(dir, `${name}.png`);
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `${wall}`, '-vf', `format=rgb24,drawbox=170:660:360:420:0x8c1414:fill,drawbox=230:560:${arm - 230}:110:0xa06a55:fill,gblur=sigma=1`, '-frames:v', '1', file], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return file;
};
const alpha = (file, x, y) => spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `format=rgba,alphaextract,crop=4:4:${x}:${y},scale=1:1`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-']).stdout[0];

test('the can is cut out where it was painted, and nothing of the wall comes along', async () => {
  const wall = 'gradients=s=672x1248:c0=0xe8b080:c1=0x807878:x0=0:y0=300:x1=500:y1=700:nb_colors=2:duration=1:speed=0.00001';
  const target = path.join(dir, 'held-cut.png');
  const box = await cutHeld(held('wall', wall), target, WANT);
  assert.ok(box && Math.abs(box.left - 170 / 672) < 0.02 && Math.abs(box.top - 560 / 1248) < 0.02, JSON.stringify(box));
  // Moved to where the can belongs: its left edge at 0.32 and its top at 0.59, and the arm still leaves on the right.
  assert.ok(alpha(target, 300, 1000) > 250);
  assert.ok(alpha(target, 660, 790) > 250);
  for (const [x, y] of [[20, 20], [100, 1100], [200, 800], [660, 1100], [400, 650]]) assert.ok(alpha(target, x, y) < 5, `${x},${y}`);
});

test('a can that cannot be cut out cleanly is never used', async () => {
  const target = path.join(dir, 'held-none.png');
  assert.equal(await cutHeld(held('short', 'color=0x999999:s=672x1248', { arm: 560 }), target, WANT), null, 'the arm ends in the air');
  assert.equal(await cutHeld(held('busy-wall', 'testsrc2=s=672x1248'), target, WANT), null);
  assert.equal(await cutHeld(draw('no-can', '672x1248', '0x999999'), target, WANT), null);
  assert.ok(!fs.existsSync(target));
});

test('separate scenes: the can waits for a yes, and one that fails three times becomes the drawing', async () => {
  const [normal, bad] = [comfy.paint, (inputs, target) => /the fist/.test(inputs.prompt) && spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=672x1248', '-frames:v', '1', target]).status === 0];
  comfy.paint = bad;
  story(['The viewer\'s two hands hold the Fuel Can by its handle. HERO stands beside the Old Truck.', 'HERO smiles.']);
  const { body } = await call('POST', '/api/projects', { idea: 'Gus ran out of gas and I bring him the Fuel Can', sceneCount: 2, uses: [gus.id, truck.id, can.id], options: { kind: 'nostalgia' } });
  await finished(body.id);
  let p = await get(body.id);
  const [one] = p.scenes;
  p = (await call('PUT', `/api/projects/${p.id}`, { scenes: p.scenes.map((s, i) => ({ ...s, follows: false, ...(i ? {} : { visual: 'The viewer\'s two hands hold the Fuel Can by its handle. HERO stands beside the Old Truck.' }) })) })).body;
  const from = jobs().length;
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'picture', sceneId: one.id });
  await finished(p.id);
  p = await get(p.id);
  assert.equal(jobs(from).length, 5, 'the place, the truck in it, three tries, and no scene');
  assert.deepEqual([p.toApprove.map((n) => n.split('-')[0]), p.shots[one.id].picture], [['place', 'hand'], null]);
  assert.match(p.parts.hand.checks[0].text, /the drawing they were made from/);
  const cut = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, 'media', p.parts.hand.file);
  assert.ok(alpha(cut, 420, 1100) > 250 && alpha(cut, 60, 300) < 5, 'the drawing, cut out');
  comfy.paint = normal;
  await call('POST', `/api/projects/${p.id}/parts/approve`, {});
  await finished(p.id);
  p = await get(p.id);
  assert.equal(jobs(from).length, 6);
  assert.ok(p.shots[one.id].picture);
});

test('a game picture loses its thick black edge, and two arms are never taken', async () => {
  const sticker = draw('sticker', '800x900', '0xd9d9d9', ['black', 150, 150, 500, 650], ['0xe01010', 210, 330, 380, 410], ['0xe01010', 260, 210, 200, 120], ['black', 310, 250, 100, 80]);
  const target = path.join(dir, 'peeled.png');
  const box = await peel(sticker, target);
  assert.ok(box.edge && Math.abs(box.width - 380) < 12 && Math.abs(box.height - 530) < 12, JSON.stringify(box));
  assert.ok(Math.abs(box.grip - 150 / 380) < 0.04);
  assert.ok(alpha(target, 145, 75) < 20, 'the inside of the handle is open');
  assert.equal((await peel(draw('dark', '500x700', 'white', ['0x101010', 100, 150, 300, 450]), target)).edge, false, 'a black can stays');

  const two = path.join(dir, 'two-arms.png');
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=0x999999:s=672x1248', '-vf', 'drawbox=170:660:360:420:0x8c1414:fill,drawbox=230:560:442:110:0xa06a55:fill,drawbox=400:800:272:110:0xa06a55:fill', '-frames:v', '1', two]);
  assert.equal(await cutHeld(two, path.join(dir, 'two-cut.png'), WANT), null);
});
