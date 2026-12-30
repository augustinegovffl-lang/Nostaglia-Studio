// How things move: reading a movement out of a video, the library, a scene that follows a movement, and the same eight seconds three times.
// The picture model and the video model are stand-ins here. Everything that reads or draws pictures needs OpenCV, and is left out without it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools, ffmpeg } from './fake-ai.js';

const dir = sandbox();
fakeTools(dir, '{}');
const local = process.env.NOSTALGIA_LOCAL_DIR;
const PYTHON = process.env.NOSTALGIA_TEST_PYTHON || 'python3';
const sees = spawnSync(PYTHON, ['-c', 'import cv2, numpy; cv2.SIFT_create()']).status === 0;
if (sees) {
  fs.mkdirSync(path.join(local, 'voice/venv/bin'), { recursive: true });
  // The part that draws pictures in between has a model that is not here.
  fs.writeFileSync(path.join(local, 'voice/venv/bin/python'), `#!/bin/sh\ncase "$1" in */smooth_clip.py) echo "not in this test" >&2; exit 1;; esac\nexec ${PYTHON} "$@"\n`, { mode: 0o755 });
}
const opencv = { skip: sees ? false : 'OpenCV is not here' };
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const motions = await import('../src/motions.js');
const { LIBRARY } = await import('../src/motion-library.js');
const { ADDONS, addonFile } = await import('../src/encounter/addons.js');
const { eyesOf, FRAMES, filmWords, START_WORDS } = await import('../src/motion-test.js');
const { keepWorked, workedFor } = await import('../src/motions-worked.js');
const { sanitizeScenes, clipKey, clipPrompt } = await import('../src/storyboard.js');
const { whyNotGuide } = await import('../src/guide.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); server.closeAllConnections(); comfy.close(); });

async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
// As if an add-on had been fetched: a file of the right size that takes no room.
const pretend = (id) => { fs.mkdirSync(path.dirname(addonFile(id)), { recursive: true }); fs.writeFileSync(addonFile(id), ''); fs.truncateSync(addonFile(id), ADDONS[id].bytes); };
const until = async (done) => { for (const end = Date.now() + 850000; Date.now() < end;) { const said = await done(); if (said) return said; await new Promise((r) => setTimeout(r, 200)); } throw new Error('it never finished'); };

test('Every movement of the library has eyes for every picture, and names only what the scene editor knows', () => {
  assert.equal(Object.keys(LIBRARY).length, 11);
  for (const [id, m] of Object.entries(LIBRARY)) {
    const { eyes, hand } = motions.fitMotion(m, 121);
    assert.equal(eyes.length, 121);
    assert.ok(eyes.every((e) => e.length === 5 && e.every(Number.isFinite)), id);
    assert.deepEqual(eyes[0].map(Math.abs), [0, 0, 0, 0, 0], `${id} begins where the picture is`);
    const jump = Math.max(...eyes.slice(1).map((e, i) => Math.hypot(e[1] - eyes[i][1], e[2] - eyes[i][2])));
    assert.ok(jump < 6, `${id} never jerks: ${jump}`);
    if (hand) { assert.ok(fs.existsSync(hand.sheet)); assert.ok(hand.frames.every((n) => n === null || (n >= 0 && n < 40))); }
  }
});

test('A scene keeps its movement, and another movement makes another clip', () => {
  const [plain, guided] = [{}, { guide: { id: 'walk', way: 'depth', much: 9 } }].map((more) => sanitizeScenes([{ id: 'a', start: 'mine', visual: 'x', motion: 'y', durationSec: 5, ...more }])[0]);
  assert.equal(plain.guide, undefined);
  assert.deepEqual(guided.guide, { id: 'walk', way: 'depth', much: 1.5 });
  const o = { kind: 'scenes', quality: 'full' };
  assert.notEqual(clipKey(plain, o, 'p.png'), clipKey(guided, o, 'p.png'));
  assert.match(clipPrompt(guided, o), /walks forward at an easy pace/);
  assert.equal(sanitizeScenes([{ start: 'mine', guide: { id: '../x' } }])[0].guide, undefined);
});

test('Without the add-on a scene says so, and nothing is fetched', async () => {
  assert.match(whyNotGuide({ id: 'nobody-knows', way: 'depth' }), /does not exist/);
  if (sees) assert.match(whyNotGuide({ id: 'walk', way: 'depth' }), /654 MB/);
  assert.equal(whyNotGuide({ id: 'walk', way: 'words' }), null);
  const { body } = await call('GET', '/api/move');
  assert.deepEqual(body.addons.map((a) => a.have), [false, false]);
  assert.equal(body.ways.length, 3);
  for (const m of body.abilities.models) for (const { id } of body.abilities.asked) assert.match(m.can[id].state, /^(yes|partly|no)$/);
  assert.equal(body.motions.length, 11);
});

test('The Lab compares how a movement is given, and changes nothing else', async () => {
  const { applyChange, choicesFor, differences, whyNotVary } = await import('../src/lab/variables.js');
  const project = { options: { kind: 'scenes', look: 'real' }, scenes: [{ id: 'a', motion: 'x', visual: 'y', durationSec: 5, guide: { id: 'walk', way: 'real', much: 1 } }, { id: 'b', motion: 'x', visual: 'y', durationSec: 5 }] };
  const [now, words] = choicesFor('guide', project);
  assert.deepEqual([now.label, words.label], ['Shown as a rough 3D film', 'Only words']);
  const other = applyChange(structuredClone(project), words.change);
  assert.equal(differences(project, other).length, 1);
  assert.deepEqual([other.scenes[0].guide.way, other.scenes[1].guide], ['words', undefined]);
  assert.match(whyNotVary('guide', { ...project, scenes: [project.scenes[1]] }), /follow a movement/);
});

test('What worked is counted for every way', () => {
  keepWorked({ clip: 'a', motion: 'reach', way: 'depth', score: 0.8 });
  keepWorked({ clip: 'b', motion: 'reach', way: 'depth', score: 0.6, liked: true });
  keepWorked({ clip: 'b', motion: 'reach', way: 'depth', score: 0.6, liked: true }); // the same clip counts once
  assert.deepEqual(workedFor('reach'), { depth: { times: 2, score: 0.7, liked: 1 } });
});

test('A film is only called followed when it moves like the reference', () => {
  const want = eyesOf();
  const as = (eyes) => ({ frames: FRAMES, cuts: [], way: { from: 0, sure: 1, floor: true, eyes } });
  assert.ok(motions.compareWays(want, as(want)).score > 0.98);
  const late = motions.compareWays(want, as(want.map((_, i) => want[Math.max(0, i - 12)])));
  assert.equal(late.late, 0.5);
  assert.ok(late.score < 0.9);
  assert.ok(motions.compareWays(want, as(want.map(() => [0, 0, 0, 0, 0, 0]))).score < 0.1);
  assert.equal(motions.compareWays(want, { frames: FRAMES, cuts: [], way: null }).score, null, 'what can\'t be measured gets no number');
});

test('The three versions get the same words, and nobody else\'s character is in them', () => {
  for (const i of [0, 1]) {
    assert.equal(filmWords('a', i), filmWords('b', i));
    assert.equal(filmWords('c', i), `3DREAL. Make it photorealistic. ${filmWords('a', i)}`);
  }
  assert.doesNotMatch(START_WORDS + filmWords('c', 0) + filmWords('c', 1), /fire|water|lava|temple|pool|bill|jeep/i);
  assert.ok(START_WORDS.length < 1980);
});

test('The same eight seconds three times, and a movement out of a video', { ...opencv, timeout: 900000 }, async (t) => {
  pretend('real');
  comfy.film = (inputs, target) => {
    const frames = String(inputs.num_frames);
    const guide = inputs.plan && JSON.parse(inputs.plan).guides[0][0];
    // The stand-in does exactly what it is shown, and without a film it stands still.
    ffmpeg(...(guide ? ['-i', guide] : ['-f', 'lavfi', '-i', `testsrc2=size=${inputs.width}x${inputs.height}:rate=24,trim=end_frame=1,loop=-1:1`]), '-frames:v', frames, '-r', '24', '-pix_fmt', 'yuv420p', target);
    return true;
  };
  await t.test('A and C are made, and B says what it needs', async () => {
    assert.equal((await call('POST', '/api/move/test', { what: 'start' })).status, 200);
    const said = await until(async () => { const { test: x } = (await call('GET', '/api/move')).body; return !x.running && !x.waits && x; });
    assert.equal(said.failed, null);
    const [a, b, c] = said.versions;
    assert.ok(a.film && c.film);
    assert.equal(b.film, null);
    assert.equal(b.addon.megabytes, 654);
    assert.ok(c.motion.score > 0.85, `C did what it was shown: ${JSON.stringify(c.motion)}`);
    assert.ok((a.motion?.score ?? 0) < 0.3, 'A stood still');
    assert.ok(c.measured.seconds > 0);
    assert.equal(c.cost, 0);
    const clips = comfy.log.flatMap((g) => Object.values(g)).filter((n) => n.inputs.num_frames);
    assert.deepEqual(clips.map((n) => n.inputs.num_frames), [97, 97, 97, 105]);
    const [first, second] = clips.filter((n) => n.class_type === 'NostalgiaFollow').map((n) => JSON.parse(n.inputs.plan));
    assert.ok(first.pictures.length === 1 && !first.before && second.before && !second.pictures.length);
    for (const v of [a, c]) assert.equal(Number(spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', path.join(process.env.NOSTALGIA_DATA_DIR, 'motion-test', path.basename(v.film))], { encoding: 'utf8' }).stdout.trim().replace(',', '')), FRAMES);
  });
  await t.test('Stars and the saved way stay', async () => {
    assert.equal((await call('POST', '/api/move/test', { what: 'rate', id: 'c', about: 'same', stars: 4 })).body.test.versions[2].rated.same, 4);
    assert.equal((await call('POST', '/api/move/test', { what: 'rate', id: 'b', about: 'same', stars: 4 })).status, 409);
    const { body } = await call('POST', '/api/move/test', { what: 'keep', id: 'c' });
    assert.deepEqual(body.test.saved, { id: 'c', way: 'real' });
    assert.equal(body.motions.find((m) => m.id === 'step-down').worked.real.liked, 1);
  });
  await t.test('Out of a video come the way of the camera and the pauses, and only numbers go on', async () => {
    const rough = path.join(process.env.NOSTALGIA_DATA_DIR, 'motion-test', JSON.parse(fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'motion-test', 'test.json'))).guides.rough);
    const { status, body } = await call('POST', '/api/move/motions?name=Leaves', fs.readFileSync(rough), 'video/mp4');
    assert.equal(status, 200, body.error);
    assert.equal(body.name, 'Leaves');
    assert.ok(body.found.head, 'the camera was followed in 3D');
    const left = body.found.head.moves.find((m) => m.what === 'turns left');
    assert.ok(left && Math.abs(left.from - 1.7) < 0.5, JSON.stringify(body.found.head.moves));
    const cut = await call('PUT', `/api/move/motions/${body.id}`, { part: { from: 0, to: 1.5 }, name: 'Standing' });
    assert.equal(cut.body.name, 'Standing');
    assert.ok(cut.body.found.head.moves.length <= 1);
    assert.equal((await call('PUT', '/api/move/motions/walk', { name: 'x' })).status, 400);
    assert.equal((await call('DELETE', `/api/move/motions/${body.id}`, {})).status, 200);
    assert.equal((await call('GET', `/api/move/motions/${body.id}`)).status, 404);
  });
});

test('A scene of the scene editor follows a movement, ends on a picture, and says how well', { ...opencv, timeout: 600000 }, async () => {
  pretend('real');
  const { body: made } = await call('POST', '/api/projects', { idea: 'x', mode: 'scenes', empty: true, options: { kind: 'scenes' } });
  const png = (name, seed) => { const f = path.join(dir, name); ffmpeg('-f', 'lavfi', '-i', `cellauto=s=336x624:rule=110:seed=${seed},scale=672:1248:flags=neighbor`, '-frames:v', '1', f); return fs.readFileSync(f); };
  const [scene] = made.scenes;
  assert.equal((await call('POST', `/api/projects/${made.id}/shots/${scene.id}/base`, png('a.png', 3), 'image/png')).status, 200);
  const { body: ended } = await call('POST', `/api/projects/${made.id}/shots/${scene.id}/goal`, png('b.png', 4), 'image/png');
  assert.equal(ended.scenes[0].end, 'mine');
  for (const what of ['base', 'goal']) await call('PUT', `/api/projects/${made.id}/shots/${scene.id}/${what}`, { made: true });
  await call('PUT', `/api/projects/${made.id}`, { scenes: [{ ...ended.scenes[0], motion: 'The leaves move', guide: { id: 'approach', way: 'real', much: 1 } }] });
  const before = comfy.log.length;
  assert.equal((await call('POST', `/api/projects/${made.id}/runs`, { kind: 'clip', sceneId: scene.id })).status, 202);
  const run = await until(async () => { const r = (await call('GET', '/api/status')).body.runs.find((x) => x.projectId === made.id); return !['queued', 'running'].includes(r.status) && r; });
  assert.equal(run.status, 'done', run.error);
  const node = Object.values(comfy.log[before])[0];
  assert.equal(node.class_type, 'NostalgiaFollow');
  const plan = JSON.parse(node.inputs.plan);
  assert.deepEqual(plan.pictures.map((p) => p[1]), [0, node.inputs.num_frames - 1]);
  const { body: now } = await call('GET', `/api/projects/${made.id}`);
  assert.ok(now.shots[scene.id].clip);
  assert.ok(now.shots[scene.id].followed.camera > 0.9, JSON.stringify(now.shots[scene.id].followed));
});
