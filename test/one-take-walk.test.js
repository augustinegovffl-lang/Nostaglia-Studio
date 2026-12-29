// A film in one take in which the viewer walks up to the hero: the pictures that it goes through, painted before anything is filmed, the
// clips between them, and the way back to the film from before.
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
const { aimPrompt, looksOf, storyOf, wordsFor } = await import('../src/one-take-story.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); comfy.close(); });

async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const get = async (id) => (await call('GET', `/api/projects/${id}`)).body;
async function finished(id) {
  for (const until = Date.now() + 240000; Date.now() < until;) {
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) {
      if (run.status !== 'done' || !(await get(id)).toApprove.length) return run;
      await call('POST', `/api/projects/${id}/parts/approve`, {});
    }
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error('the run never finished');
}
const ff = (...args) => { const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
const draw = (name, size, back, ...boxes) => {
  const file = path.join(dir, `${name}.png`);
  ff('-f', 'lavfi', '-i', `color=${back}:s=${size}`, '-vf', boxes.map(([c, x, y, w, h]) => `drawbox=${x}:${y}:${w}:${h}:${c}:fill`).join(','), '-frames:v', '1', file);
  return file;
};
const colourAt = (file, second, x, y) => [...spawnSync('ffmpeg', ['-v', 'error', '-ss', String(second), '-i', file, '-vf', `crop=40:40:${x}:${y},scale=1:1:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout];
const jobs = (from = 0) => comfy.log.slice(from).map((g) => Object.values(g).find((n) => /Runner(Generate|Edit)|NostalgiaEdit|LTX2MLXGenerate|NostalgiaTake/.test(n.class_type)));
const made = (from) => jobs(from).map((j) => j.class_type.replace(/RunnerEdit|NostalgiaEdit/, 'paint').replace('LTX2MLXGenerate', 'film').replace('NostalgiaTake', 'film to the end'));

// ---------- The words ----------
const LOOKS = 'a cartoon man with a red cap, a green striped jumper, brown trousers and yellow boots';
const hill = {
  id: 'x', idea: 'Gus ran out of gas on a hill and I bring him the fuel can', options: { kind: 'nostalgia', light: 'red' },
  uses: [{ type: 'character', name: 'Gus', description: LOOKS, pictures: [] }, { type: 'vehicle', name: 'Old Truck' }, { type: 'prop', name: 'Fuel can', description: '' }],
  scenes: [{ visual: 'HERO sits at the steering wheel of the Old Truck, about four metres away on a hillside. The viewer\'s two hands hold the Fuel can.', motion: '' }],
};
const outside = { ...hill, scenes: [{ visual: 'HERO stands on a hillside.', motion: '' }] };

test('the camera walks up to somebody who stays where he is, and the video model hears of nobody else', () => {
  const parts = storyOf(hill, { brings: true });
  assert.deepEqual(parts.map((p) => [p.id, p.ends, p.walks, p.holds]), [
    ['near', 'enlarged', true, false], ['wow', 'look', false, false], ['gets', 'thing', false, true], ['glad', 'look', false, true], ['wave', 'first', true, true]]);
  assert.match(parts[0].text, /^You walk up to Gus, who sits all alone in the Old Truck/);
  for (const project of [hill, outside]) {
    for (const { id } of parts) {
      const words = wordsFor(project, id, { brings: true });
      assert.doesNotMatch(words, /viewer|\byou\b|\byour\b|HERO|Gus|fuel can|undefined|null|footstep|laugh|sigh/i, id);
      assert.ok(words.split(/\s+/).length < 200, `${id} is short enough`);
      assert.match(words, /The only sound is soft wind\.$/);
      assert.equal(/jerrycan/.test(words), ['gets', 'glad', 'wave'].includes(id), `${id} and the can`);
      assert.equal(/camera standing completely still/.test(words), id === 'gets', `${id} and the camera`);
      assert.equal(/its door closed/.test(words), project === hill, 'the door');
    }
  }
  assert.match(wordsFor(hill, 'near', { brings: true }), /The camera dollies forward .* until his head and shoulders fill the picture\. He sits at the wheel of the parked old truck/);
  assert.match(wordsFor(outside, 'wave', { brings: true }), /dollies backward .* until he is seen from head to feet/);
  assert.match(wordsFor(hill, 'gets', { brings: true, back: true }), /lets go of it/);
  // Without a picture to end on, the camera had better stay.
  assert.match(wordsFor(hill, 'glad', { brings: true, free: true }), /camera standing completely still/);
  // Without a can there is no handover, and nobody holds one.
  assert.deepEqual(storyOf(hill).map((p) => p.id), ['near', 'wow', 'glad', 'wave']);
  for (const { id } of storyOf(hill)) assert.doesNotMatch(wordsFor(hill, id), /jerrycan|below the bottom edge/);
});

test('nobody who sits behind a door is painted with legs', () => {
  assert.equal(looksOf(hill, { seated: true }), 'a cartoon man with a red cap, a green striped jumper');
  const gus = (description, seated = true) => looksOf({ ...hill, uses: [{ ...hill.uses[0], description }] }, { seated });
  assert.equal(gus('blue jeans, a red plaid shirt and big brown leather boots, a round nose'), 'a red plaid shirt, a round nose');
  assert.equal(gus('blue jeans and a red shirt'), 'a red shirt');
  assert.equal(gus('boots'), null);
  assert.equal(gus('a coat over his trousers', false), 'a coat over his trousers');
  for (const id of ['near', 'wow', 'gets', 'glad', 'wave']) {
    const [inside, stands] = [hill, outside].map((p) => aimPrompt(p, id, { brings: true, hero: true }));
    assert.match(inside, /^Image 1 is a frame of a film/);
    for (const words of [inside, stands]) assert.doesNotMatch(words, /Gus|HERO|viewer|\byou\b|undefined|null|fuel can/i, id);
    assert.doesNotMatch(inside, /trousers|boots/);
    assert.match(inside, /old truck with its closed door/);
    assert.doesNotMatch(stands, /truck|door/);
    assert.equal(/image 2/.test(inside), ['near', 'gets', 'wave'].includes(id));
    assert.equal(/one can in the picture/.test(inside), ['gets', 'glad', 'wave'].includes(id));
  }
  for (const id of ['near', 'wow', 'glad', 'wave']) assert.doesNotMatch(aimPrompt(hill, id), /image 2|\bcan\b(?!'t)/, id);
});

// ---------- Painting and filming ----------
let id;
const take = (body) => call('PUT', `/api/projects/${id}/take`, body);
const written = () => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'project.json');
const saved = () => JSON.parse(fs.readFileSync(written(), 'utf8'));
const media = (name) => path.join(path.dirname(written()), 'media', path.basename(name));
async function go(sceneId) {
  const from = comfy.log.length;
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId })).status, 202);
  const run = await finished(id);
  assert.equal(run.status, 'done', run.error);
  return { from, made: made(from), run, take: (await get(id)).oneTake };
}
// The picture that a job got, by its place among them.
const given = (n, i) => path.join(dir, `up-${Object.values(comfy.log[n]).filter((node) => node.class_type === 'LoadImage')[i].inputs.image}`);

test('all pictures of the film are painted first, each out of the one before, and nothing is filmed', async () => {
  const profile = async (type, name, file, description = '') => {
    const { body } = await call('POST', '/api/library', { type, name, description });
    await call('POST', `/api/library/${body.id}/pictures`, fs.readFileSync(file), 'image/png');
    return body.id;
  };
  const uses = [
    await profile('character', 'Gus', draw('gus', '600x1100', 'white', ['0x2040c0', 240, 300, 110, 330], ['0xe0b090', 260, 210, 70, 90]), LOOKS),
    await profile('vehicle', 'Old Truck', draw('truck', '900x600', 'white', ['0x705030', 100, 200, 700, 260])),
    await profile('prop', 'Fuel Can', draw('can', '500x700', 'white', ['0xb01010', 100, 150, 300, 450])),
  ];
  comfy.paint = (inputs, target) => { if (/the fist/.test(inputs.prompt)) return false; ff('-f', 'lavfi', '-i', `testsrc2=s=${inputs.width}x${inputs.height}`, '-vf', 'eq=contrast=0.3', '-frames:v', '1', target); return true; };
  comfy.film = (inputs, target) => { ff('-f', 'lavfi', '-i', `color=0x3a5a1c:s=${inputs.width}x${inputs.height}:r=24:d=${inputs.num_frames / 24}`, '-f', 'lavfi', '-i', `anoisesrc=a=0.1:d=${inputs.num_frames / 24}`, '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', target); return true; };
  tools.setAnswer(JSON.stringify({ title: 'Out of gas', same: '', shots: Array.from({ length: 4 }, (_, i) => ({ title: `${i}`, picture: 'HERO waits by the Old Truck.', motion: 'HERO waves.' })) }));
  const { body } = await call('POST', '/api/projects', { idea: 'Gus ran out of gas on a hill and I bring him the Fuel Can', sceneCount: 4, uses, then: 'video', options: { kind: 'nostalgia' } });
  id = body.id;
  assert.equal((await finished(id)).status, 'done');
  const { oneTake: before } = await get(id);
  assert.deepEqual([before.way, before.next, before.unpainted, before.other], ['near', 'near', 5, null]);
  assert.deepEqual(before.parts.map((p) => p.paints), [true, false, false, false, true], 'the others need the one before them');
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: 'aim-glad' })).status, 400);

  const { made: all, from, take: now, run } = await go('aims');
  assert.deepEqual(all, Array(5).fill('paint'));
  assert.equal(run.done, 5);
  assert.deepEqual([now.unpainted, now.next, now.film], [0, 'near', null]);
  assert.ok(now.parts.every((p) => p.aim && !p.aim.plain && p.paints && !p.clip));
  const { aims } = saved().oneTake;
  const file = (part) => aims[part].versions.at(-1);
  assert.equal(file('near').from, file('wave').from, 'the goodbye is the first picture of the film again');
  for (const [part, before] of [['wow', 'near'], ['gets', 'wow'], ['glad', 'gets']]) assert.equal(file(part).from, file(before).file);
  // How many pictures the model gets: what it goes on from, and the hero or the can.
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => Object.values(comfy.log[from + n]).filter((node) => node.class_type === 'LoadImage').length), [2, 1, 2, 1, 2]);
  assert.match(jobs(from)[0].inputs.prompt, /enlarged and therefore soft/);
  assert.deepEqual([jobs(from)[0].inputs.width, jobs(from)[0].inputs.height], [1008, 1792]);
});

test('every clip goes from one of the pictures to the next, with steps while the viewer walks', async () => {
  const first = await go('near');
  assert.deepEqual(first.made, ['film to the end']);
  const [clip] = jobs(first.from);
  assert.equal(clip.inputs.prompt, wordsFor(saved(), 'near', { brings: true }));
  assert.deepEqual([first.take.next, first.take.parts[0].note, first.take.parts[0].aim.newer], ['wow', null, false]);
  const { versions: [near] } = saved().oneTake.parts.near;
  assert.equal(near.last, saved().oneTake.aims.near.versions[0].file);
  // Without the part that measures the movement here, the viewer walks all the time.
  assert.deepEqual([near.walk.from, Math.round(near.walk.to * 100) / 100, near.carries], [0.2, 4.74, true]);
  const second = await go('wow');
  assert.deepEqual(second.made, ['film to the end']);
  assert.equal(saved().oneTake.parts.wow.versions[0].walk, null);
  assert.ok(Math.abs(second.take.film.seconds - 10) < 0.1);
  // The can is laid on top of both, and gone once the hero has it.
  for (const part of ['near', 'wow']) assert.ok(colourAt(media(saved().oneTake.parts[part].versions[0].file), 1, 540, 1500)[0] > 120, part);
  const third = await go('gets');
  assert.deepEqual(third.made, ['film to the end'], 'the picture with the can is there already');
  const gets = saved().oneTake.parts.gets.versions[0];
  assert.ok(gets.gives > 0);
  assert.ok(colourAt(media(gets.file), 4, 540, 1500)[0] < 120);
});

test('a picture that is painted again takes those after it with it, and an older one brings them back', async () => {
  const [old] = (await get(id)).oneTake.parts[3].aim.versions;
  const { made: again, take: now } = await go('aim-wow');
  assert.deepEqual(again, ['paint']);
  assert.deepEqual([now.parts[1].aim.versions.length, now.parts[1].aim.newer], [2, true]);
  assert.deepEqual(now.parts.map((p) => !!p.aim), [true, true, false, false, true]);
  assert.equal(now.unpainted, 1, 'the can is filmed already, so only the thank-you is missing');
  const back = (await take({ id: 'wow', aim: now.parts[1].aim.versions[0] })).body.oneTake;
  assert.deepEqual([back.unpainted, back.parts[3].aim.versions, back.parts[1].aim.newer], [0, [old], false]);
  assert.equal((await take({ id: 'wow', aim: 'nonsense' })).status, 404);
});

test('nobody paints a look for somebody\'s own words', async () => {
  const changed = (await take({ id: 'glad', say: 'Gus nods at me' })).body.oneTake;
  assert.deepEqual([changed.parts[3].aim, changed.parts[3].paints, changed.unpainted], [null, false, 0]);
  const { made: all, from, take: now } = await go('glad');
  assert.deepEqual(all, ['film']);
  assert.match(jobs(from)[0].inputs.prompt, /camera standing completely still.*The cartoon man nods at the camera\./);
  assert.equal(now.parts[3].note, null);
});

test('the last part goes back to the first picture, and the film is finished with everything in it', async () => {
  const { made: all, from, take: now, run } = await go('wave');
  assert.deepEqual(all, ['film to the end']);
  assert.match(jobs(from)[0].inputs.prompt, /dollies backward/);
  assert.equal(run.status, 'done');
  const p = await get(id);
  assert.deepEqual([now.next, p.exports.length, p.exports[0].take, now.finished], [null, 1, 5, p.exports[0].file]);
  assert.ok(Math.abs(p.exports[0].durationSec - 25) < 0.2);
});

test('the film from before stays, and somebody can go back and forth', async () => {
  const comes = (await take({ way: 'comes' })).body.oneTake;
  assert.deepEqual([comes.way, comes.next, comes.film, comes.finished, comes.unpainted], ['comes', 'over', null, null, 0]);
  assert.deepEqual(comes.other, { way: 'near', parts: 5 });
  await go('over');
  const near = (await take({ way: 'near' })).body.oneTake;
  assert.deepEqual([near.next, near.other, !!near.finished, near.parts.every((p) => p.clip)], [null, { way: 'comes', parts: 1 }, true, true]);
  assert.ok(near.film && fs.existsSync(media(near.film.url)));
  assert.equal((await take({ way: 'nonsense' })).status, 400);
});

test('to film the rest by itself, the missing pictures are painted and looked at first', async () => {
  const p = saved();
  const { near } = p.oneTake.parts;
  fs.writeFileSync(written(), JSON.stringify({ ...p, oneTake: { way: 'near', goOn: true, parts: { near }, aims: { near: p.oneTake.aims.near } } }));
  const painted = await go('wow');
  assert.deepEqual([painted.made, painted.run.sceneId], [Array(4).fill('paint'), 'aims']);
  assert.deepEqual([painted.take.unpainted, painted.take.next], [0, 'wow']);
  const all = await go('wow');
  assert.deepEqual(all.made, Array(4).fill('film to the end'));
  assert.equal(all.take.finished, (await get(id)).exports[0].file);
});
