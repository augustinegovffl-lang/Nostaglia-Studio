// The visual profile in whole videos: a flat drawing is noticed and the picture AI is told so, what was measured stands beside the originals before the yes and
// stays with it, and somebody can go from the library into a video and back. The models are stand-ins; what they paint is drawn here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { car, figure, lit, pictures } from './drawn.js';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools, shotsAnswer } from './fake-ai.js';

const dir = sandbox();
fakeTools(dir, shotsAnswer(1));
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const store = await import('../src/storage.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); comfy.close(); });

async function call(method, url, body, type) {
  const res = await fetch(base + url, { method, headers: { 'content-type': type || 'application/json' }, body: type ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
async function ok(...args) { const { status, body } = await call(...args); assert.ok(status < 300, `${args[1]}: ${body?.error}`); return body; }
async function rests(id) {
  for (let i = 0; i < 6000; i += 1) {
    const run = (await ok('GET', '/api/status')).runs.find((r) => r.projectId === id);
    if (!run || !['queued', 'running'].includes(run.status)) { assert.ok(!run?.error, run?.error); return ok('GET', `/api/projects/${id}`); }
    await new Promise((r) => { setTimeout(r, 30); });
  }
  throw new Error('the run never finished');
}
const work = async (id, job) => { await ok('POST', `/api/projects/${id}/runs`, job); return rests(id); };
const answer = async (id, ask, said) => { await ok('POST', `/api/projects/${id}/approval/${ask}`, said); return rests(id); };
const picture = pictures(dir);
const man = fs.readFileSync(picture('man', figure()));
const van = fs.readFileSync(picture('van', car(), { w: 400, h: 240 }));
const doll = fs.readFileSync(picture('doll', figure({ ink: false, shade: lit })));
const words = async (id, i = 0) => (await ok('GET', `/api/projects/${id}/approval/gets`)).scenes[i].words;
const told = (graph) => Object.values(graph).find((n) => n.inputs.prompt).inputs.prompt;

async function planned(look, visual = 'Fern stands beside the van on a hill.') {
  const { id } = await ok('POST', '/api/projects', { idea: 'Fern and the van', mode: 'cartoon', setup: { seconds: 5 }, options: { look }, wait: true });
  const p = store.getProject(id);
  p.options.look = look;
  p.scenes = [{ id: `scene-${id}`, title: 'One', visual, motion: '', narration: '', durationSec: 5 }];
  store.saveProject(p);
  return id;
}
async function bring(id, name, file, sort = 'character') {
  await ok('POST', `/api/projects/${id}/assets?${new URLSearchParams({ kind: 'character', name, sort })}`, file, 'image/png');
  // Nobody can check here whether a picture shows somebody real, so it is said.
  const p = store.getProject(id);
  p.assets.at(-1).person = false;
  p.assets.at(-1).way = 'preserve';
  store.saveProject(p);
  return p.assets.at(-1).id;
}

test('the picture AI is told that somebody is a flat drawing, and that only the place around them looks real', async () => {
  let id = await planned('real');
  await bring(id, 'Fern', man);
  await bring(id, 'the van', van, 'vehicle');
  let now = await words(id);
  assert.match(now, /Fern is a flat, hand-drawn 2D cartoon with plain, even areas of colour\. Leave out the background of image 1\./);
  assert.match(now, /The van is a flat, hand-drawn 2D cartoon/);
  assert.match(now, /Fern and the van are flat 2D drawings, exactly as they are drawn in image 1 and image 2, and they stand in a real (photograph|place)/);

  // A doll is no drawing, and a cartoon needs no word about it.
  id = await planned('real', 'Fern stands on a hill.');
  await bring(id, 'Fern', doll);
  now = await words(id);
  assert.match(now, /made in exactly the same style as there/);
  assert.doesNotMatch(now, /flat/);
  id = await planned('cartoon', 'Fern stands on a hill.');
  await bring(id, 'Fern', man);
  assert.doesNotMatch(await words(id), /stands in a/, 'everything is drawn there');
});

test('in the scene editor too, also for somebody from the library', async () => {
  const { id: fern } = await ok('POST', '/api/library', { type: 'character', name: 'Fern', description: 'A tired driver', looks: { face: 'light stubble', body: 'large round head', shape: 'not for people' } });
  await ok('POST', `/api/library/${fern}/pictures`, man, 'image/png');
  const { traits, measured } = await ok('GET', `/api/library/${fern}/looks`);
  assert.deepEqual(traits.map((t) => [t.id, t.text]), [['face', 'light stubble'], ['clothes', ''], ['body', 'large round head'], ['materials', '']]);
  assert.deepEqual(measured.map((m) => m.id), ['colours', 'shape', 'surface']);
  assert.match(measured[2].text, /flat drawing/);
  const { id } = await ok('POST', '/api/projects', { idea: 'Fern waits', options: { kind: 'scenes', look: 'real' }, wait: true, uses: [fern] });
  const p = store.getProject(id);
  p.scenes = [{ id: `s-${id}`, title: 'One', visual: 'Fern waits by the road.', motion: '', narration: '', durationSec: 5, start: 'words', direct: { face: 'calm', eyes: 'me', then: 'calm', body: 'still', hands: 'none', camera: 'still', strength: 'soft', who: '' } }];
  store.saveProject(p);
  let now = await words(id);
  assert.match(now, /A tired driver, face: light stubble, body: large round head/, 'the profile goes along in words');
  assert.match(now, /flat, hand-drawn 2D|flat 2D drawing/);
  // Whoever is to look otherwise isn't told to be flat.
  await ok('PUT', `/api/projects/${id}/approval/ways`, { of: fern, way: 'adapt' });
  now = await words(id);
  assert.doesNotMatch(now, /flat/);
  // What is written can be changed later, and an empty one goes away.
  await ok('PUT', `/api/library/${fern}`, { name: 'Fern', description: 'A tired driver', looks: { face: '', clothes: 'green coat' } });
  assert.deepEqual((await ok('GET', '/api/library')).find((x) => x.id === fern).looks, { clothes: 'green coat' });
});

test('what was measured stands beside both pictures before the yes, and stays with it', async () => {
  const id = await planned('film3d', 'Fern stands on a hill.');
  const fern = await bring(id, 'Fern', man);
  await ok('PUT', `/api/projects/${id}/approval/ways`, { of: fern, way: 'adapt' });
  // The stand-in makes a doll out of the drawing, in a blue coat.
  comfy.paint = (inputs, out) => { if (!/^Show the character in image 1 again|^Turn/.test(inputs.prompt)) return false; fs.copyFileSync(picture('made', figure({ ink: false, shade: lit, coat: [60, 80, 190] })), out); return true; };
  let p = await work(id, { kind: 'pictures' });
  const [ask] = p.asks;
  assert.equal(ask.id, `master-${fern}`);
  assert.deepEqual(ask.measured.map((m) => m.state), ['changed', 'same', 'same'], JSON.stringify(ask.measured));
  assert.match(ask.measured[0].text, /^The green of your picture is not in it any more/);
  assert.match(ask.measured[2].text, /That is the other style that you chose\./);
  assert.deepEqual(ask.measured.map((m) => [m.asset, m.name]), Array(3).fill([fern, 'Fern']));

  // Not in the library before the yes, and with its own profile after it.
  const early = await call('POST', `/api/projects/${id}/assets/${fern}/library`);
  assert.equal(early.status, 400);
  assert.match(early.body.error, /^Say yes to the picture of Fern first\.$/);
  p = await answer(id, ask.id, { answer: 'yes' });
  const { made } = store.getProject(id).assets[0];
  assert.ok(made.yes);
  assert.deepEqual(made.measured, ask.measured, 'what they saw when they said yes');
  const kept = await ok('POST', `/api/projects/${id}/assets/${fern}/library`);
  assert.deepEqual([kept.type, kept.name, kept.from.file, kept.pictures.length], ['character', 'Fern 2', made.file, 1], 'the other Fern stays who she is');
  assert.equal((await ok('POST', `/api/projects/${id}/assets/${fern}/library`)).id, kept.id, 'and only once');
  comfy.paint = null;

  // Into another video: there it is used as it is, without being drawn or asked about again.
  const other = await planned('film3d', 'Fern 2 looks at the evening sky.');
  p = await ok('POST', `/api/projects/${other}/assets`, { from: kept.id });
  assert.deepEqual(p.assets.map((a) => [a.name, a.how, a.person ?? false]), [['Fern 2', 'preserve', false]]);
  assert.deepEqual(p.asks, []);
  const from = comfy.log.length;
  p = await work(other, { kind: 'pictures' });
  assert.equal(comfy.log.slice(from).length, 1, 'only the scene is painted');
  assert.match(told(comfy.log[from]), /Fern 2 looks exactly as in image 1/);
  assert.deepEqual(p.asks.map((a) => a.id), [`look-${p.scenes[0].id}`]);
  const none = await call('POST', `/api/projects/${other}/assets`, { from: 'nobody' });
  assert.equal(none.status, 404);
});

test('a vehicle with somebody at the wheel stays a vehicle when it is drawn once more', async () => {
  const id = await planned('film3d', 'The van stands on a hill.');
  await ok('POST', `/api/projects/${id}/assets?${new URLSearchParams({ kind: 'character', name: 'the van', sort: 'vehicle' })}`, van, 'image/png');
  let p = await work(id, { kind: 'pictures' });
  assert.deepEqual(p.asks.map((a) => [a.about, a.sort]), [['way', 'vehicle']], 'nobody could check its picture here, so it is asked');
  const from = comfy.log.length;
  p = await answer(id, p.asks[0].id, { answer: 'adapt' });
  assert.match(told(comfy.log[from]), /^Show the vehicle in image 1 again.*All its seats are empty\./);
  assert.doesNotMatch(told(comfy.log[from]), /eyes|faces|made character/);
  assert.match(p.asks[0].says[0], /look closely at the shape, the windows, the wheels and the colours\.$/);
});

test('a place that is drawn once more keeps the light of its own picture, and the question says who did that', async () => {
  const evening = picture('evening', () => null, { back: (x, y) => (y < 200 ? [150 - y / 4, 50, 45] : [40, 30, 22]) });
  const id = await planned('cartoon', 'Fern walks over the hill.');
  const p = store.getProject(id);
  p.story = { planned: true };
  p.assets = [{ id: 'hill0000', kind: 'place', name: 'the hill', description: 'a grassy hill', written: true }];
  p.scenes[0].plan = { who: [], things: [], size: 'wide', place: 'the hill' };
  store.saveProject(p);
  await ok('POST', `/api/projects/${id}/assets/hill0000/picture`, fs.readFileSync(evening), 'image/png');
  await ok('PUT', `/api/projects/${id}/approval/ways`, { of: 'hill0000', way: 'adapt' });
  // The stand-in makes a bright day out of the evening, as the real one does.
  comfy.paint = (inputs, out) => { if (!/^Show the place in image 1 again/.test(inputs.prompt)) return false; fs.copyFileSync(picture('day', () => null, { back: (x, y) => (y < 200 ? [150, 200, 250] : (x + y) % 24 < 12 ? [120, 220, 90] : [110, 200, 80]) }), out); return true; };
  const now = await work(id, { kind: 'pictures' });
  const [ask] = now.asks;
  assert.equal(ask.id, 'master-hill0000');
  assert.ok(ask.says.some((s) => /^The AI had changed the light\. The app has put the light and the colours of your picture back/.test(s)), JSON.stringify(ask.says));
  assert.deepEqual(ask.measured.map((m) => m.state), ['same', 'same'], JSON.stringify(ask.measured));
  comfy.paint = null;
  // A drawing of a place that becomes a real one gets a light of its own.
  const { keepLight } = await import('../src/approval/own-light.js');
  const flat = picture('flat-hill', (x, y) => (y > 260 ? [60, 160, 70] : x > 150 && y > 120 && y < 200 ? [240, 240, 240] : [120, 190, 240]));
  const file = path.join(dir, 'real-hill.png');
  fs.copyFileSync(evening, file);
  assert.equal(await keepLight(flat, file, { look: 'real' }), false);
  assert.deepEqual(fs.readFileSync(file), fs.readFileSync(evening));
});
