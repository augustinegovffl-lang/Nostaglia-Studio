// The scene editor: own characters and pictures, directions, the voice on the reaction, and the finished file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { agree, sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
fakeTools(dir, JSON.stringify({
  title: 'The bus stop', same: 'An old bus stop between tall ferns.',
  shots: Array.from({ length: 4 }, (_, i) => ({ title: `Scene ${i + 1}`, picture: `Moss sits on the bench of an old bus stop, view ${i + 1}.`, motion: 'Moss looks up. Rain on the roof.', direct: { face: 'sad', then: 'hopeful', eyes: 'meets', body: 'nod', camera: 'kneel', hands: 'nonsense' }, line: `Hello ${i + 1}.` })),
}));
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { cleanDirect, guessSeconds, reactionAt, readDirection, voiceAt, PLAIN, beginsAs, goesOnAs } = await import('../public/scene-words.js');
const { beginWithTheirs, directKey, placeByReaction, sceneClipPrompt } = await import('../src/direct.js');
const { evenOut } = await import('../src/scene-maker.js');
const { meanColour } = await import('../src/film.js');
const { sanitizeOptions, sanitizeScenes } = await import('../src/storyboard.js');
const { understand } = await import('../public/understand.js');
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
    if (!['queued', 'running'].includes(run.status)) return run;
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error('the run never finished');
}
const work = async (id, body) => { const r = await call('POST', `/api/projects/${id}/runs`, body); assert.equal(r.status, 202, r.body.error); const run = await finished(id); return { run, p: (await call('GET', `/api/projects/${id}`)).body }; };
// The same with a yes to every picture that is shown beside the ones from the library first, see src/approval.
const workWithYes = async (id, body) => { const { run } = await work(id, body); await agree(id, { call, finished }); return { run, p: (await call('GET', `/api/projects/${id}`)).body }; };
const save = async (p) => (await call('PUT', `/api/projects/${p.id}`, { scenes: p.scenes, options: p.options })).body;
const jobs = (from = 0) => comfy.log.slice(from).map((g) => Object.values(g).find((n) => /Runner(Generate|Edit)|LTX2MLXGenerate/.test(n.class_type)));
const media = (p, url) => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, 'media', path.basename(url));
const ffmpeg = (...args) => { const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
const picture = (colours, size = '600x400') => {
  const file = path.join(dir, `p-${Math.random()}.png`);
  ffmpeg('-f', 'lavfi', '-i', `color=${colours[0]}:s=${size}`, '-f', 'lavfi', '-i', `color=${colours[1] || colours[0]}:s=${size}`, '-filter_complex', 'hstack', '-frames:v', '1', file);
  return fs.readFileSync(file);
};
async function character(name, colour = 'green') {
  const { body } = await call('POST', '/api/library', { type: 'character', name });
  for (let i = 0; i < 2; i += 1) await call('POST', `/api/library/${body.id}/pictures`, picture([colour]), 'image/png');
  return body.id;
}
const moss = await character('Moss');
const editor = async () => (await call('POST', '/api/projects', { idea: 'My scenes', mode: 'scenes', empty: true, options: { kind: 'scenes' } })).body;

test('a sentence sets the choices', () => {
  assert.deepEqual(readDirection('He looks sad, then he slowly smiles and takes my hand while I kneel down'), { then: 'happy', face: 'sad', body: 'takes', camera: 'kneel' });
  assert.deepEqual(readDirection('She recognises me and hugs me'), { then: 'recognises', body: 'hug' });
  assert.deepEqual(readDirection('I wave and he waves back'), { body: 'wave', hands: 'wave' });
  assert.deepEqual(readDirection(''), {});
  assert.deepEqual({ ...cleanDirect({ face: 'constructor', at: 'x', nudge: 99, who: '../x' }) }, { ...PLAIN, who: '', elsewhere: false, at: null, nudge: 2 });
});

test('somebody\'s own character keeps its own face in a new scene, until they choose another one', () => {
  const own = { id: 'moss', type: 'character', way: 'preserve' };
  const same = { ...PLAIN, face: 'same', then: 'same', eyes: 'same' };
  assert.deepEqual(beginsAs([{ id: 'lamp', type: 'prop', way: 'preserve' }, own]), same);
  for (const uses of [undefined, [], [{ ...own, way: 'adapt' }], [{ ...own, way: undefined }], [{ ...own, type: 'prop' }]]) assert.deepEqual(beginsAs(uses), PLAIN);
  assert.deepEqual(beginsAs([own], 'nobody'), PLAIN);
  assert.deepEqual(goesOnAs(cleanDirect({ ...same, face: 'calm', then: 'sad' }), [own]), { ...same, face: 'sad', then: 'sad', who: '' }, 'the mood goes on and nothing turns it into a smile');
  assert.deepEqual(goesOnAs(cleanDirect({ then: 'sad' }), []), { ...PLAIN, face: 'sad', who: '' });

  const video = (more = {}) => ({ options: { kind: 'scenes' }, uses: [own], scenes: [{ id: 'one', direct: cleanDirect() }, { id: 'two', direct: cleanDirect({ body: 'nod' }) }], ...more });
  const faces = (p, before) => { beginWithTheirs(p, before); return p.scenes.map((s) => s.direct.then); };
  assert.deepEqual(faces(video()), ['same', 'happy'], 'only a scene that nobody has touched');
  assert.deepEqual(faces(video({ media: { one: { pictures: [{}], clips: [] } } })), ['happy', 'happy'], 'never one that has a picture');
  assert.deepEqual(faces(video(), [{ ...own, id: 'other' }]), ['happy', 'happy'], 'nor one of a video that had a character before');
  assert.deepEqual(faces(video({ options: { kind: 'nostalgia' } })), ['happy', 'happy']);
  const told = sceneClipPrompt({ ...video().scenes[0], motion: '', narration: '', durationSec: 5, direct: cleanDirect(same) }, { kind: 'scenes', look: 'real' });
  assert.doesNotMatch(told, /smile|calm/);
});

test('the reaction lands after, during or before the words, and moving the voice never makes the clip again', () => {
  const scene = (direct, narration = 'I thought you forgot about me.') => ({ durationSec: 5, narration, motion: '', direct: cleanDirect(direct) });
  const after = scene({ when: 'after' });
  assert.ok(reactionAt(after) > guessSeconds(after.narration));
  assert.ok(Math.abs(voiceAt(after, 2) + 2 + 0.25 - reactionAt(after)) < 0.02);
  const during = scene({ when: 'during', at: 2.5 });
  assert.equal(voiceAt(during, 3), 1);
  assert.ok(voiceAt(scene({ when: 'before', at: 1 }), 2) > 1);
  assert.equal(voiceAt(after, 9), 0.3, 'words that are too long start early');
  assert.deepEqual(directKey(scene({ at: 3 })), directKey(scene({ at: 3, nudge: 1, when: 'during' }, 'Other words')));
  assert.notDeepEqual(directKey(scene({ at: 3 })), directKey(scene({ at: 2 })));
  const { at, last } = placeByReaction([scene({ at: 3 }), scene({}, ''), scene({ at: 1 })])([2, 0, 6], [5, 5, 5]);
  assert.deepEqual(at, [0.75, null, 10.3]);
  assert.ok(last > 7);
});

test('the clip prompt tells the acting in order, with one camera', () => {
  const [scene] = sanitizeScenes([{ start: 'words', motion: 'Rain on the roof', direct: { face: 'sad', then: 'hopeful', body: 'takes', camera: 'kneel', at: 2 } }]);
  const prompt = sceneClipPrompt(scene, sanitizeOptions({ kind: 'scenes' }));
  assert.match(prompt, /kneels down.*At first, the character has sad.*After about 2 seconds.*hope.*gently takes hold.*Rain on the roof\..*light.*stay the same/);
  const alone = sceneClipPrompt({ ...scene, direct: { ...scene.direct, who: 'nobody' } }, sanitizeOptions({ kind: 'scenes' }));
  assert.doesNotMatch(alone, /character has|mouth/);
});

test('colours are evened out a little, and scenes that carry on get the same', () => {
  const s = (start, elsewhere = false) => ({ start, direct: { elsewhere } });
  const out = evenOut([[100, 100, 100], [50, 100, 100], [90, 90, 90], [10, 10, 10], [10, 10, 10]], [s('words'), s('words'), s('follow'), s('words', true), s('words')]);
  assert.equal(out[0], null);
  assert.ok(out[1][0] > 1.1 && out[1][0] < 1.25 && out[1][1] === 1);
  assert.equal(out[2], out[1]);
  assert.equal(out[3], null);
  assert.equal(out[4], null);
});

test('the other kinds of video are not changed', () => {
  assert.deepEqual(Object.keys(sanitizeScenes([{ visual: 'x' }])[0]).filter((k) => ['start', 'direct'].includes(k)), []);
  assert.equal(sanitizeOptions({ kind: 'memory' }).lighting, undefined);
  assert.equal(sanitizeOptions({ kind: 'memory', narrator: true }).narrator, false);
});

test('pressing the button once more opens the empty scene that nobody has touched, and no other', async () => {
  const again = async (more = {}) => (await call('POST', '/api/projects', { idea: 'My scenes', mode: 'scenes', empty: true, again: true, options: { kind: 'scenes' }, ...more })).body;
  const first = await again();
  const second = await again();
  assert.equal(second.id, first.id);
  // With a word in it, it is somebody's work, and a new one comes.
  await call('PUT', `/api/projects/${first.id}`, { scenes: [{ ...first.scenes[0], visual: 'Moss waves at me.' }] });
  const third = await again();
  assert.notEqual(third.id, first.id);
  assert.equal((await call('GET', `/api/projects/${first.id}`)).body.scenes[0].visual, 'Moss waves at me.');
  // Whoever doesn't ask for it gets a new one, and an own scene is never taken for one of the scene editor.
  assert.notEqual((await editor()).id, third.id);
  const own = async () => (await call('POST', '/api/composites', { title: 'My own scene', again: true })).body.id;
  const mine = await own();
  assert.equal(await own(), mine);
  const { getProject, listProjects } = await import('../src/storage.js');
  assert.equal(getProject(mine).options.kind, 'composite');
  assert.equal(listProjects().filter((x) => x.title === 'My own scene').length, 1);
});

test('the box understands what is wanted', async () => {
  const { modes } = (await call('GET', '/api/modes')).body;
  const mode = (text) => understand(text, { modes, people: ['Moss'] }).mode;
  for (const text of ['Bring this picture to life', 'Animate my drawing of Moss', 'Use this as the starting frame, Moss hugs me', 'Make this photo move']) assert.equal(mode(text), 'scenes', text);
  assert.equal(mode('Moss waits on a hill'), 'gaming');
  assert.equal(mode('Something I remember from when I was a kid'), 'pov');
});

let id;
test('an own picture is cut where somebody chose, and starts the scene as it is', async () => {
  let p = await editor();
  id = p.id;
  const [scene] = p.scenes;
  assert.equal(scene.start, 'mine');
  const { run } = await work(id, { kind: 'clip', sceneId: scene.id });
  assert.match(run.error, /Add your own picture/);
  ({ body: p } = await call('POST', `/api/projects/${id}/shots/${scene.id}/base`, picture(['red', 'blue']), 'image/png'));
  const colour = async () => (await meanColour(media(p, p.shots[scene.id].picture))).map(Math.round);
  ({ body: p } = await call('PUT', `/api/projects/${id}/shots/${scene.id}/base`, { frame: { x: 0, y: 0.5, zoom: 1 } }));
  assert.ok((await colour())[0] > 200);
  ({ body: p } = await call('PUT', `/api/projects/${id}/shots/${scene.id}/base`, { frame: { x: 1, y: 0.5, zoom: 2 } }));
  assert.ok((await colour())[2] > 200);
  assert.equal(comfy.log.length, 0);
});

test('a picture that may show somebody real is only zoomed, until somebody says that nobody in it is', async () => {
  let { body: p } = await call('GET', `/api/projects/${id}`);
  const sceneId = p.scenes[0].id;
  assert.equal(p.shots[sceneId].base.face, true, 'nothing here can check it');
  ({ p } = await work(id, { kind: 'clip', sceneId }));
  assert.equal(comfy.log.length, 0);
  assert.equal(p.shots[sceneId].still, true);
  await call('PUT', `/api/projects/${id}/shots/${sceneId}/base`, { made: true });
  const from = comfy.log.length;
  ({ p } = await work(id, { kind: 'clip', sceneId }));
  assert.equal(jobs(from).length, 1);
  assert.ok(p.shots[sceneId].clip);
  assert.ok(p.scenes[0].direct.at > 0, 'the reaction keeps its moment from now on');
});

test('the character is copied from its own pictures into the own picture, and can be put right', async () => {
  let { body: p } = await call('PUT', `/api/projects/${id}/uses/${moss}`, {});
  p.scenes[0].start = 'blend';
  p.scenes[0].visual = 'Moss sits on the bench.';
  await save(p);
  let from = comfy.log.length;
  ({ p } = await work(id, { kind: 'picture', sceneId: p.scenes[0].id }));
  const [job] = jobs(from);
  assert.equal(job.class_type, 'RunnerEdit');
  assert.ok(job.inputs.image && job.inputs.reference);
  assert.match(job.inputs.prompt, /^Image 1 is a finished picture.*Add the character.*The character sits on the bench.*image 2 .*two views/i);
  assert.doesNotMatch(job.inputs.prompt, /Moss/);
  from = comfy.log.length;
  ({ p } = await work(id, { kind: 'picture', sceneId: p.scenes[0].id, match: true }));
  assert.match(jobs(from)[0].inputs.prompt, /^Redraw only the character in image 1/);
  assert.equal(p.shots[p.scenes[0].id].pictures.length >= 3, true);
});

test('one press makes a scene with everything it carries on from, and later scenes copy the place', async () => {
  let { body: p } = await call('GET', `/api/projects/${id}`);
  p.scenes.push({ id: 'two', title: 'Two', start: 'follow', direct: { ...PLAIN, body: 'hug' } }, { id: 'three', title: 'Three', start: 'words', visual: 'Moss stands by the road.', direct: { ...PLAIN } }, { id: 'four', title: 'Four', start: 'words', visual: 'An empty road.', direct: { ...PLAIN, who: 'nobody', elsewhere: true } });
  p.options.lighting = 'Blue dusk.';
  p = await save(p);
  let from = comfy.log.length;
  ({ p } = await workWithYes(id, { kind: 'clip', sceneId: 'two' }));
  assert.deepEqual(jobs(from).map((j) => j.class_type), ['LTX2MLXGenerate', 'LTX2MLXGenerate'], 'the first scene moves, then this one goes on from it');
  from = comfy.log.length;
  ({ p } = await work(id, { kind: 'pictures' }));
  const [three, four] = jobs(from);
  assert.match(three.inputs.prompt, /The light: Blue dusk\..*Image 2 shows the same place a moment earlier/s);
  assert.equal(four.class_type, 'RunnerGenerate', 'another place without anybody copies nothing');
  assert.ok(p.shots.three.picture);
});

test('the whole video is 1080x1920, and the voice is where the reaction is', async () => {
  let { body: p } = await call('GET', `/api/projects/${id}`);
  p.options.voice = 'Samantha';
  Object.assign(p.options, { sway: 'strong', finish: true, captions: true });
  p.scenes = p.scenes.slice(0, 3);
  p.scenes[2].narration = '[softly] I came back.';
  p.scenes[2].direct.at = 3.5;
  await save(p);
  let run;
  ({ run, p } = await work(id, { kind: 'voice' }));
  assert.equal(run.status, 'done', run.error);
  const voice = p.shots[p.scenes[2].id].voice;
  assert.ok(Math.abs(voice.seconds - 2.4) < 0.3);
  ({ run, p } = await workWithYes(id, { kind: 'video' }));
  assert.equal(run.status, 'done', run.error);
  const [film] = p.exports;
  assert.deepEqual(film.warnings, []);
  const file = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'exports', film.file);
  const size = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout.trim();
  assert.equal(size, '1080,1920');
  // The stand-in voice is a tone of 300 Hz, and the clips have one of 200 Hz.
  const level = (from) => Number(/mean_volume: (-?[\d.]+)/.exec(spawnSync('ffmpeg', ['-ss', from, '-t', 0.4, '-i', file, '-af', 'highpass=f=290:p=2,highpass=f=290:p=2,highpass=f=290:p=2,volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1]);
  const scene = 2 * (121 / 24);
  const starts = scene + voiceAt(p.scenes[2], voice.seconds);
  assert.ok(level(starts + 0.3) > level(starts - 0.6) + 6, `${level(starts + 0.3)} over ${level(starts - 0.6)}`);
  assert.ok(level(starts + 1) > level(scene + 4.2) + 6);

  // Moving the voice only joins the video again.
  const from = comfy.log.length;
  p.scenes[2].direct.nudge = -0.5;
  const saved = await save(p);
  assert.notEqual(saved.filmKey, film.key);
  ({ p } = await work(id, { kind: 'video' }));
  assert.equal(comfy.log.length, from);
});

test('one sentence and a picture become directed scenes', async () => {
  const { body } = await call('POST', '/api/projects', { idea: 'Bring this scene to life: I find Moss at the bus stop', mode: 'scenes', wait: true, setup: { seconds: 20 }, options: { kind: 'scenes', voice: 'Samantha' } });
  assert.deepEqual(body.uses.map((u) => u.name), ['Moss']);
  assert.equal((await call('POST', `/api/projects/${body.id}/opening`, picture(['gray']), 'image/png')).status, 200);
  const { run, p } = await work(body.id, { kind: 'write' });
  assert.equal(run.status, 'done', run.error);
  assert.equal(p.notice, null);
  assert.deepEqual(p.scenes.map((s) => s.start), ['blend', 'follow', 'follow', 'words']);
  assert.equal(p.scenes[0].direct.camera, 'kneel');
  assert.equal(p.scenes[0].direct.hands, 'none');
  assert.ok(p.shots[p.scenes[0].id].base);
  assert.equal(p.options.place, 'An old bus stop between tall ferns.');
  assert.equal(p.opening, undefined);
});
