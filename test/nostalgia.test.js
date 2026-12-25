import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const answer = (count) => JSON.stringify({
  title: 'The stuck van', same: 'A small cartoon girl with green hair and a red raincoat.',
  shots: Array.from({ length: count }, (_, i) => ({ title: `Scene ${i + 1}`, picture: i === 1 ? 'A toolbox in the grass.' : `HERO waits by a van, view ${i + 1}.`, motion: 'The viewer walks closer. HERO waves.' })),
});
const dir = sandbox();
const tools = fakeTools(dir, answer(4));
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { heroTemplate } = await import('../src/nostalgia.js');
const { pictureKey, sanitizeOptions, sanitizeScenes } = await import('../src/storyboard.js');
const { describeMedia } = await import('../src/media.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); comfy.close(); });

async function call(method, url, body) {
  const res = await fetch(base + url, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
async function finished(id) {
  for (let i = 0; i < 1500; i += 1) {
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) return run;
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error('the run never finished');
}
const get = async (id) => (await call('GET', `/api/projects/${id}`)).body;
const made = (from = 0) => comfy.log.slice(from).map((g) => Object.values(g).find((n) => /Runner(Generate|Edit)|LTX2MLXGenerate/.test(n.class_type)));
const mediaFile = (p, name) => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, 'media', name);

let id;

test('the first test makes three pictures of one scene, and keeps how each was made', async () => {
  const { body } = await call('POST', '/api/projects', { idea: 'A hero on a hill', starter: 'first-test', then: 'pictures', tries: 3, options: { kind: 'nostalgia' } });
  id = body.id;
  const run = await finished(id);
  assert.equal(run.status, 'done', run.error);
  const p = await get(id);
  const jobs = made();
  assert.equal(jobs.length, 3);
  assert.equal(new Set(jobs.map((j) => j.inputs.seed)).size, 3);
  const { prompt } = jobs[0].inputs;
  assert.match(prompt, /^A tall photograph taken by somebody standing.*two bare hands hold an old metal toolbox/);
  assert.match(prompt, /looking straight ahead\..*breathtaking.*sunset.*crimson.*orange hair/);
  assert.match(prompt, /orange hair/);
  assert.doesNotMatch(prompt, /HERO/);
  const [scene] = p.scenes;
  assert.equal(p.shots[scene.id].pictures.length, 3);
  assert.equal(p.shots[scene.id].made.picture.seed, jobs[2].inputs.seed);
  assert.equal(p.shots[scene.id].made.picture.prompt, jobs[2].inputs.prompt);
  const list = fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'recipes.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(list.map((r) => r.seed), jobs.map((j) => j.inputs.seed));
});

test('a picture and a clip can be made exactly again', async () => {
  const p = await get(id);
  const sceneId = p.scenes[0].id;
  const first = p.shots[sceneId].pictures[0].file;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId, again: first });
  assert.equal((await finished(id)).status, 'done');
  assert.deepEqual(made().at(-1).inputs, made()[0].inputs);

  for (const again of [undefined, 'made']) {
    const clip = again && (await get(id)).shots[sceneId].clips.at(-1).file;
    await call('POST', `/api/projects/${id}/runs`, { kind: 'clip', sceneId, again: clip });
    const run = await finished(id);
    assert.equal(run.status, 'done', run.error);
  }
  const [one, two] = made().slice(-2).map((j) => j.inputs);
  assert.deepEqual({ ...two, image: 0 }, { ...one, image: 0 });
  assert.match(one.prompt, /stays in exactly the same art style/);
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId, again: 'nothing.png' })).status, 404);
});

test('asking for the pictures first shows a picture of every scene, and those are what moves', async () => {
  const from = comfy.log.length;
  const { body } = await call('POST', '/api/projects', { idea: 'A van is stuck', sceneCount: 4, then: 'pictures', options: { kind: 'nostalgia' } });
  assert.equal((await finished(body.id)).status, 'done');
  const p = await get(body.id);
  assert.ok(p.scenes.every((s) => p.shots[s.id].picture && !s.follows));
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'video' });
  assert.equal((await finished(p.id)).status, 'done');
  const after = await get(p.id);
  assert.deepEqual(after.scenes.map((s) => after.shots[s.id].picture), p.scenes.map((s) => p.shots[s.id].picture));
  assert.equal(made(from).length, 4 + 4);
});

test('an idea becomes one long take, with a fresh picture every third scene', async () => {
  const from = comfy.log.length;
  const { body } = await call('POST', '/api/projects', { idea: 'A van is stuck', sceneCount: 4, then: 'video', options: { kind: 'nostalgia', light: 'dusk' } });
  const run = await finished(body.id);
  assert.equal(run.status, 'done', run.error);
  let p = await get(body.id);
  assert.deepEqual(p.scenes.map((s) => s.follows), [false, true, true, false]);
  assert.deepEqual([p.options.captions, p.options.voice, p.options.firstPerson, p.options.year], [false, '', true, null]);
  const pictures = made(from).filter((j) => /Runner/.test(j.class_type));
  assert.equal(pictures.length, 2);
  assert.match(pictures[1].inputs.prompt, /Image 1 shows the cartoon hero/);
  assert.match(pictures[1].inputs.prompt, /Blue dusk.*green hair/);

  assert.equal(made(from).length, 2 + 4, 'a joined scene needs no picture of its own');
  assert.ok(Math.abs(p.exports[0].durationSec - 4 * (121 / 24)) < 0.3);
  assert.deepEqual(p.exports[0].warnings, []);

  // The second scene really starts on the last picture of the first clip.
  const [a, b] = p.scenes.map((s) => p.shots[s.id]);
  const clip = mediaFile(p, a.clips.at(-1).file);
  const last = path.join(dir, 'last.png');
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', clip, '-vf', "select='eq(n,120)',scale=672:1248:flags=lanczos", '-frames:v', '1', last]);
  const same = spawnSync('ffmpeg', ['-i', last, '-i', mediaFile(p, b.pictures[0].file), '-lavfi', 'psnr', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  assert.match(same, /average:(inf|[4-9]\d)/);

  // Another first clip means the scenes that carry on from it are made again, and the next take is not.
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'clip', sceneId: p.scenes[0].id });
  assert.equal((await finished(p.id)).status, 'done');
  p = await get(p.id);
  assert.deepEqual(p.scenes.map((s) => p.shots[s.id].ready), [true, false, false, true]);
});

test('a scene without the hero does not mention the hero', async () => {
  tools.setAnswer(answer(2));
  const from = comfy.log.length;
  const { body } = await call('POST', '/api/projects', { idea: 'A toolbox', sceneCount: 2, options: { kind: 'nostalgia' } });
  await finished(body.id);
  const p = await get(body.id);
  p.scenes[1].follows = false;
  await call('PUT', `/api/projects/${p.id}`, { scenes: p.scenes });
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'pictures' });
  assert.equal((await finished(p.id)).status, 'done');
  const { prompt } = made(from)[1].inputs;
  assert.match(prompt, /Leave out the cartoon hero/);
  assert.doesNotMatch(prompt, /raincoat/);
});

test('a new hero who is only described in words works with the can, the sunset and the narrator', async () => {
  tools.setAnswer(JSON.stringify({ title: 'Out of gas', same: 'A round robot with a yellow raincoat.', shots: [
    { title: 'a', picture: 'HERO sits by a van on a green hill, with a red gas can beside him. The pale golden sky glows.', motion: 'HERO blinks.', line: 'You waited for me.' },
    { title: 'b', picture: 'HERO stands by the van.', motion: 'HERO nods.', line: 'All these years.' },
  ] }));
  const { body } = await call('POST', '/api/projects', { idea: 'A little robot runs out of gas on a hill, and I bring him a fuel can. A narrator talks to him.', sceneCount: 2, then: 'pictures', options: { kind: 'nostalgia', narrator: true } });
  const run = await finished(body.id);
  assert.equal(run.status, 'done', run.error);
  const p = await get(body.id);
  assert.deepEqual(p.scenes.map((s) => s.narration), ['You waited for me.', 'All these years.']);
  const [one, two] = p.scenes.map((s) => p.shots[s.id].made.picture.prompt);
  assert.match(one, /fist is closed around the handle on top of the fuel can.*breathtaking.*yellow raincoat.*three-dimensional figure/);
  assert.doesNotMatch(one, /beside him|pale golden|You waited/);
  assert.match(two, /breathtaking.*Keep the hero exactly the same.*yellow raincoat/);
});

test('a memory goes on as gaming nostalgia with the same picture, which can move', async () => {
  tools.setAnswer(answer(1));
  const { body } = await call('POST', '/api/projects', { idea: 'A van', sceneCount: 1, then: 'pictures', options: { kind: 'memory', voice: 'Samantha' } });
  assert.equal((await finished(body.id)).status, 'done');
  const before = await get(body.id);
  const [scene] = before.scenes;
  const { body: after } = await call('POST', `/api/projects/${body.id}/nostalgia`, {});
  assert.equal(after.options.kind, 'nostalgia');
  assert.ok(before.shots[scene.id].picture);
  assert.equal(after.shots[scene.id].picture, before.shots[scene.id].picture);
  await call('POST', `/api/projects/${body.id}/runs`, { kind: 'clip', sceneId: scene.id });
  assert.equal((await finished(body.id)).status, 'done');
  assert.ok((await get(body.id)).shots[scene.id].clip);
  assert.equal((await call('POST', `/api/projects/${body.id}/nostalgia`, {})).status, 400);
});

test('the other kinds of video are not changed by this one', () => {
  assert.notEqual(sanitizeOptions({ kind: 'memory', look: 'blend' }).look, 'blend');
  assert.equal(sanitizeOptions({ kind: 'memory' }).captions, true);
  const scene = { visual: 'A room' };
  assert.equal(pictureKey(scene, sanitizeOptions({ light: 'dusk' })), pictureKey(scene, sanitizeOptions()));
  assert.equal(sanitizeScenes([{ visual: 'x' }])[0].follows, false);
});

test('a template of any length works, and a take of 40 scenes is worked out quickly', () => {
  for (const count of [1, 3, 8, 18]) assert.ok(heroTemplate(count).length >= Math.min(count, 8));
  const scenes = sanitizeScenes(Array.from({ length: 40 }, () => ({ visual: 'HERO', follows: true })));
  const started = Date.now();
  describeMedia({ id: 'x', options: sanitizeOptions({ kind: 'nostalgia' }), scenes });
  assert.ok(Date.now() - started < 1000);
});
