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
// A browser without a window draws the scenes, where there is one.
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
process.env.NOSTALGIA_SCENES = '180x320x24x1';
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
const { eyesOf, FRAMES, filmWords } = await import('../src/motion-test.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { eyesOf: eyesFrom, youOf } = await import('../public/composite/you.js');
const { keepWorked, workedFor } = await import('../src/motions-worked.js');
const { sanitizeOptions, sanitizeScenes, clipKey, clipPrompt } = await import('../src/storyboard.js');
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

test('The own body goes along with a measured way, and the feet stay where they stand', () => {
  const eyes = eyesOf();
  const plan = planOf({ id: 'x' }, cleanScene({ seconds: FRAMES / 24, view: { horizon: 0.405, eye: 1.6, fov: 76 }, camera: { kind: 'led', eyes } }));
  const me = youOf(plan);
  let before = null;
  for (let i = 0; i < FRAMES; i += 1) {
    const t = i / 24;
    const seen = eyesFrom(plan, t);
    assert.ok(Math.abs(seen.x - eyes[i][0]) < 1e-3 && Math.abs(seen.y - eyes[i][1]) < 1e-3 && Math.abs(seen.z - eyes[i][2]) < 1e-3 && Math.abs(seen.yaw - eyes[i][3]) < 1e-3, 'the eyes are where they were measured');
    const { walk } = me.body(t);
    for (const k of ['right', 'left']) {
      assert.ok(Math.hypot(walk[k].x - walk.x, walk[k].z - walk.z) < 0.75, `${k} foot at ${t.toFixed(2)}: a leg is not longer than that`);
      if (before?.[k].down && walk[k].down) assert.ok(Math.hypot(walk[k].x - before[k].x, walk[k].z - before[k].z) < 0.03, `${k} foot slides at ${t.toFixed(2)}`);
    }
    before = walk;
  }
  assert.ok(me.steps.length >= 4);
  assert.equal(cleanScene({ camera: { kind: 'led' } }).camera.kind, 'still', 'no way, no movement');
});

test('The three versions get the same words, and nobody else\'s character is in them', () => {
  for (const i of [0, 1]) {
    assert.equal(filmWords('a', i), filmWords('b', i));
    assert.equal(filmWords('c', i), `3DREAL. Make it photorealistic. ${filmWords('a', i)}`);
  }
  // Whoever is in the scene is called by what the person has written about them, and never by a name. An empty spot stays empty.
  const cast = { vehicle: { name: 'Rusty', description: 'A grey block on four wheels' }, who: null, thing: { name: 'Tin' } };
  for (const i of [0, 1]) {
    assert.match(filmWords('a', i, cast), /The stranded vehicle: A grey block on four wheels\./);
    assert.doesNotMatch(filmWords('a', i, cast), /Rusty|Tin\b|the driver/);
    assert.match(filmWords('a', i), /no vehicle/);
    assert.doesNotMatch(filmWords('a', i), /stranded|driver|can\b/);
    assert.ok(filmWords('c', i, cast).length < 1980);
  }
});

test('The same eight seconds three times, and a movement out of a video', { skip: opencv.skip || (!BROWSER && 'there is no browser here that could draw the scene'), timeout: 1800000 }, async (t) => {
  pretend('real');
  comfy.film = (inputs, target) => {
    const frames = String(inputs.num_frames);
    const guide = inputs.plan && JSON.parse(inputs.plan).guides[0][0];
    // The stand-in does exactly what it is shown, and without a film it stands still.
    ffmpeg(...(guide ? ['-i', guide] : ['-f', 'lavfi', '-i', `testsrc2=size=${inputs.width}x${inputs.height}:rate=24,trim=end_frame=1,loop=-1:1`]), '-frames:v', frames, '-r', '24', '-pix_fmt', 'yuv420p', target);
    return true;
  };
  const shown = async () => { const { test: x } = (await call('GET', '/api/move')).body; return !x.running && !x.waits && x; };
  await t.test('Nothing is filmed before somebody has said yes to the first picture', async () => {
    assert.equal((await call('POST', '/api/move/test', { what: 'start' })).status, 409);
    assert.equal((await call('POST', '/api/move/test', { what: 'approve' })).status, 409);
    assert.equal((await call('POST', '/api/move/test', { what: 'prepare', uses: {} })).status, 200);
    const said = await until(shown);
    assert.equal(said.failed, null);
    assert.ok(said.start && said.fresh && !said.approved && !said.originals.length);
    assert.equal((await call('POST', '/api/move/test', { what: 'start' })).status, 409);
    // Whoever changes the scene in the scene builder has to look again.
    assert.equal((await call('POST', '/api/move/test', { what: 'approve' })).body.test.approved, true);
    const { body: project } = await call('GET', `/api/projects/${said.project}`);
    const [scene] = project.scenes;
    assert.equal((await call('PUT', `/api/projects/${project.id}`, { scenes: [{ ...scene, composite: { ...scene.composite, light: { ...scene.composite.light, shadow: 0.9 } } }] })).status, 200);
    const later = await until(shown);
    assert.ok(!later.fresh && !later.approved);
    await call('POST', '/api/move/test', { what: 'prepare' });
    assert.ok((await until(shown)).fresh);
    assert.equal((await call('POST', '/api/move/test', { what: 'approve' })).body.test.approved, true);
  });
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
    assert.deepEqual(clips.map((n) => n.inputs.num_frames), [97, 105, 97, 97], 'C first, because the scenes can only use that one');
    // Beside them stands what the app draws alone, as large as every scene, and nobody has to wait for the others to see it.
    const { drawn: d } = said;
    assert.deepEqual([said.versions.length, d.letter, d.drawn, d.addon, d.size], [3, 'D', true, null, { width: 180, height: 320, fps: 24 }]);
    assert.ok(d.film && d.measured.seconds > 0 && fs.statSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'motion-test', path.basename(d.film))).mtimeMs < fs.statSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'motion-test', path.basename(c.film))).mtimeMs);
    assert.deepEqual(d.problems, [], 'nothing stands still in it, jumps or is too dark');
    const [first, second] = clips.filter((n) => n.class_type === 'NostalgiaFollow').map((n) => JSON.parse(n.inputs.plan));
    assert.ok(first.pictures.length === 1 && !first.before && second.before && !second.pictures.length);
    for (const v of [a, c, d]) assert.equal(Number(spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', path.join(process.env.NOSTALGIA_DATA_DIR, 'motion-test', path.basename(v.film))], { encoding: 'utf8' }).stdout.trim().replace(',', '')), FRAMES);
  });
  await t.test('Stars and the saved way stay', async () => {
    assert.equal((await call('POST', '/api/move/test', { what: 'rate', id: 'c', about: 'same', stars: 4 })).body.test.versions[2].rated.same, 4);
    assert.equal((await call('POST', '/api/move/test', { what: 'rate', id: 'b', about: 'same', stars: 4 })).status, 409);
    const { body } = await call('POST', '/api/move/test', { what: 'keep', id: 'c' });
    assert.deepEqual(body.test.saved, { id: 'c', way: 'real' });
    assert.equal(body.motions.find((m) => m.id === 'step-down').worked.real.liked, 1);
  });
  await t.test('A test from before gets the film that the app draws alone, and what was filmed and said there stays', async () => {
    const file = path.join(process.env.NOSTALGIA_DATA_DIR, 'motion-test', 'roadside.json');
    const { d: _, ...older } = JSON.parse(fs.readFileSync(file)).versions;
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file)), versions: older }));
    const before = await until(shown);
    assert.ok(before.approved && before.versions[0].film && !before.drawn.film);
    assert.equal((await call('POST', '/api/move/test', { what: 'keep', id: 'd' })).status, 409, 'it isn\'t there yet');
    const filmed = comfy.log.length;
    assert.equal((await call('POST', '/api/move/test', { what: 'start', id: 'd' })).status, 200);
    const said = await until(shown);
    assert.equal(said.failed, null);
    assert.ok(said.drawn.film && said.approved);
    assert.deepEqual([comfy.log.length, said.versions.map((v) => v.film), said.saved], [filmed, before.versions.map((v) => v.film), before.saved]);
    // Whoever likes that one best has chosen as well. The scenes stay as the app draws them, and the video AI isn't offered for them.
    const { body } = await call('POST', '/api/move/test', { what: 'keep', id: 'd' });
    assert.deepEqual([body.test.saved, body.motions.find((m) => m.id === 'step-down').worked.real.liked], [{ id: 'd', way: null }, 1]);
    const { whyNotAlong } = await import('../src/animate/along.js');
    const film = { id: 'x', options: sanitizeOptions({ kind: 'composite' }), direction: {}, media: {}, scenes: [{ id: 'a', composite: cleanScene({}) }] };
    assert.equal(whyNotAlong(film, film.scenes[0]), 'You chose version D in the movement test. With it your scenes stay as the app draws them.');
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file)), saved: before.saved }));
  });
  await t.test('Out of a video come the way of the camera and the pauses, and only numbers go on', async () => {
    const rough = path.join(process.env.NOSTALGIA_DATA_DIR, 'motion-test', JSON.parse(fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'motion-test', 'roadside.json'))).guides.rough);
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
