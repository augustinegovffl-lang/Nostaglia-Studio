import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const shots = [
  'HERO sits in the Jeep on a hill.', 'HERO points at an empty tank.', 'A Fuel Can lies in the grass.', 'HERO waves goodbye.',
].map((picture, i) => ({ title: `Scene ${i + 1}`, picture, motion: 'HERO waves.' }));
const dir = sandbox();
const tools = fakeTools(dir, JSON.stringify({ title: 'Out of fuel', same: '', shots }));
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { broughtBy, heroPicturePrompt, putRight } = await import('../src/nostalgia.js');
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
const media = (id, file) => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'media', file);
const jobs = (from = 0) => comfy.log.slice(from).map((g) => Object.values(g).find((n) => /Runner(Generate|Edit)|NostalgiaEdit/.test(n.class_type))).filter(Boolean);
const picture = (color, size = '300x500') => {
  const file = path.join(dir, `${color}.png`);
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=${color}:s=${size}`, '-frames:v', '1', file]);
  return fs.readFileSync(file);
};
const colourAt = (file, x, y) => [...spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `crop=1:1:${x}:${y}`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout];
async function profile(type, name, colours, more = {}) {
  const { status, body } = await call('POST', '/api/library', { type, name, ...more });
  assert.equal(status, 201, body.error);
  let saved = body;
  for (const c of colours) saved = (await call('POST', `/api/library/${body.id}/pictures`, picture(c), 'image/png')).body;
  return saved;
}

let driver; let jeep; let can; let hills; let id;

test('profiles are saved with several pictures, and can be changed', async () => {
  driver = await profile('character', 'Driver', ['red', 'lime', 'blue']);
  jeep = await profile('vehicle', 'Jeep', ['white']);
  can = await profile('prop', 'Fuel Can', ['black'], { description: 'a dented can' });
  hills = await profile('place', 'Hills', ['yellow']);
  assert.equal(driver.pictures.length, 3);
  assert.equal((await fetch(base + driver.pictures[0].url)).status, 200);
  assert.equal((await call('POST', '/api/library', { type: 'prop', name: 'jeep' })).status, 400, 'names are unique');
  assert.equal((await call('POST', '/api/library', { type: 'prop', name: 'HERO' })).status, 400);
  assert.equal((await call('POST', '/api/library', { type: 'ship', name: 'x' })).status, 400);
  // A cropped picture takes the place of the whole one.
  const [first, second] = driver.pictures;
  driver = (await call('POST', `/api/library/${driver.id}/pictures?instead=${first.file}`, picture('orange'), 'image/png')).body;
  assert.equal(driver.pictures.length, 3);
  assert.notEqual(driver.pictures[0].file, first.file);
  assert.equal(driver.pictures[1].file, second.file);
  assert.equal((await fetch(base + first.url)).status, 404);
  // The whole one is kept, and can take its place back. Then the cropped one is kept the same way.
  const crop = driver.pictures[0].file;
  assert.deepEqual(driver.earlier.map((e) => [e.file, e.now]), [[first.file, crop]]);
  assert.equal((await fetch(base + driver.earlier[0].url)).status, 200);
  driver = (await call('POST', `/api/library/${driver.id}/earlier/${first.file}`, {})).body;
  assert.deepEqual(driver.pictures.map((x) => x.file), [first.file, second.file, driver.pictures[2].file]);
  assert.deepEqual(driver.earlier.map((e) => [e.file, e.now]), [[crop, first.file]]);
  assert.equal((await fetch(base + first.url)).status, 200);
  driver = (await call('POST', `/api/library/${driver.id}/earlier/${crop}`, {})).body;
  // One that was removed comes back at the end. Only "for good" really deletes one.
  const third = driver.pictures[2].file;
  driver = (await call('DELETE', `/api/library/${driver.id}/pictures/${third}`, {})).body;
  assert.equal(driver.pictures.length, 2);
  driver = (await call('POST', `/api/library/${driver.id}/earlier/${third}`, {})).body;
  assert.deepEqual(driver.pictures.map((x) => x.file), [crop, second.file, third]);
  driver = (await call('DELETE', `/api/library/${driver.id}/earlier/${first.file}`, {})).body;
  assert.equal(driver.earlier, undefined);
  assert.equal((await call('POST', `/api/library/${driver.id}/earlier/${first.file}`, {})).status, 404);
  assert.equal((await call('POST', `/api/library/${driver.id}/earlier/..%2Fprofile.json`, {})).status, 404, 'only its own pictures');
});

test('every scene copies the character from the supplied pictures, and things only where they are named', async () => {
  const { body } = await call('POST', '/api/projects', { idea: 'A trip uphill', sceneCount: 4, uses: [driver.id, jeep.id, can.id], options: { kind: 'nostalgia' } });
  id = body.id;
  await finished(id);
  const p = await get(id);
  for (const s of p.scenes) s.follows = false;
  await call('PUT', `/api/projects/${id}`, { scenes: p.scenes });
  const from = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'pictures' });
  await finished(id);
  const made = await get(id);
  const recipes = made.scenes.map((s) => made.shots[s.id].made.picture);
  const [one, two, three, four] = recipes;
  assert.equal(jobs(from).length, 4);

  // Every supplied picture goes along on its own, up to four: the character first, then the things, then the first picture for the place.
  assert.equal(new Set([one, two, three, four].map((r) => r.from[0])).size, 1);
  assert.deepEqual([one, two, three].map((r) => r.from.length), [4, 4, 4]);
  assert.ok([one, two, three].every((r) => r.from.every((f) => /^ref-/.test(f))), 'and nothing shares a picture');
  assert.match(three.prompt, /20 litre can.*shows the same place a moment earlier/);
  assert.equal(jobs(from)[0].class_type, 'NostalgiaEdit');
  assert.equal(jobs(from)[0].inputs.image_4?.length, 2);

  assert.match(one.prompt, /Image 1 shows the cartoon hero\. Keep this character exactly.*It is made in exactly the same style as in image 1/);
  assert.doesNotMatch(one.prompt, /three-dimensional|real, solid/, 'nobody asked for another style');
  assert.match(one.prompt, /Image 4 shows the jeep\. It is full size, about four metres/);
  assert.match(one.prompt, /the cartoon hero sits in the jeep from image 4 on a hill/);
  assert.match(two.prompt, /Image 2 shows the same cartoon hero from another side.*Image 4 shows the same place a moment earlier.*same style as there/);
  assert.match(three.prompt, /A fuel can from image \d lies in the grass. the cartoon hero waits/);
  assert.match(three.prompt, /a dented can/);
  for (const r of recipes) assert.doesNotMatch(r.prompt, /HERO|Jeep|Fuel Can|Driver|the the/);

  // An engine from before the update takes two, so the views share one, side by side on plain grey.
  comfy.oldEngine = true;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId: made.scenes[0].id });
  await finished(id);
  comfy.oldEngine = false;
  const both = (await get(id)).shots[made.scenes[0].id].made.picture;
  assert.equal(both.from.length, 2);
  assert.match(both.prompt, /the same one in three views/);
  const sheet = media(id, both.from[0]);
  assert.ok(colourAt(sheet, 256, 384)[0] > 200 && colourAt(sheet, 768, 384)[1] > 200 && colourAt(sheet, 1280, 384)[2] > 200);
  assert.ok(Math.abs(colourAt(sheet, 2, 2)[0] - 0xd9) < 4);
  assert.deepEqual(made.shots[made.scenes[0].id].uses.map((u) => u.name), ['Driver', 'Jeep']);
});

test('what the viewer brings is in their hands, and their own body stays out of the words', () => {
  const uses = [{ type: 'character', name: 'Otto' }, { type: 'prop', name: 'Fuel can' }];
  const brought = (idea) => broughtBy(idea, uses, nameIn)?.name;
  assert.equal(brought('Otto runs out of gas and I bring him the fuel can'), 'Fuel can');
  assert.equal(brought('Otto runs out of gas and I help him'), 'Fuel can');
  assert.equal(brought('nostalgia video of me, him running out of gas'), 'Fuel can');
  assert.equal(brought('I find a fuel can for Otto'), undefined);
  const scenes = [{ visual: 'HERO stands by the Jeep on a hill, with a red gas can beside him. The viewer\'s knees are visible.', motion: '' }, { visual: 'The gas can lies in the grass.', motion: '' }];
  putRight(scenes, uses, uses[1], nameIn);
  assert.match(scenes[0].visual, /^HERO stands by the Jeep on a hill\. /);
  assert.match(scenes[0].visual, /two hands hold the Fuel can by its handle\.$/);
  assert.match(scenes[1].visual, /^The Fuel can lies in the grass\. HERO waits/);
  const prompt = (visual) => heroPicturePrompt({ visual, light: 'red', nameIn, noText: '' });
  assert.doesNotMatch(prompt(scenes[0].visual), /knees|leg|viewer|two bare hands/i);
  assert.match(prompt(scenes[0].visual), /fist is closed around the handle on top of the Fuel can.*half as wide as the whole picture/);
  assert.match(prompt('The viewer\'s two hands hold the Fuel can out to HERO.'), /two bare hands hold the Fuel can out.*fills the lower third/);
  assert.match(prompt('The viewer\'s two hands tilt the Fuel can over the Jeep.'), /two bare hands tilt.*large and close/);
  assert.match(prompt(scenes[0].visual), /looks straight into the lens/);
  assert.doesNotMatch(prompt('HERO waits. The soft golden sky is pale.'), /pale/, 'the chosen light decides about the sky');
  assert.doesNotMatch(prompt('HERO walks away over the hill.'), /lens|from the front/);
});

test('a changed thing makes only its own scenes again, and a recipe still works', async () => {
  await call('POST', `/api/library/${can.id}/pictures`, picture('gray'), 'image/png');
  let p = await get(id);
  assert.ok(p.scenes.every((s) => p.shots[s.id].picture), 'the video keeps its own copy');
  p = (await call('PUT', `/api/projects/${id}/uses/${can.id}`, {})).body;
  assert.deepEqual(p.scenes.map((s) => !!p.shots[s.id].picture), [true, true, false, true]);

  const { from, seed, prompt } = p.shots[p.scenes[0].id].made.picture;
  await call('DELETE', `/api/library/${driver.id}`);
  await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId: p.scenes[0].id, again: p.shots[p.scenes[0].id].pictures.find((v) => v.current).file });
  await finished(id);
  p = await get(id);
  const again = p.shots[p.scenes[0].id].made.picture;
  assert.deepEqual([again.from, again.seed, again.prompt], [from, seed, prompt]);
});

test('one place belongs to every scene, several characters get a picture each, and a real person becomes a cartoon', async () => {
  const kid = await profile('character', 'Kid', ['red'], { person: true });
  const dog = await profile('character', 'Dog', ['blue']);
  const { body } = await call('POST', '/api/projects', { idea: 'x', starter: 'first-test', then: 'pictures', uses: [kid.id, dog.id, hills.id, jeep.id], options: { kind: 'nostalgia' } });
  await finished(body.id);
  let p = await get(body.id);
  let { prompt } = p.shots[p.scenes[0].id].made.picture;
  assert.match(p.scenes[0].visual, /^Jeep has stopped/);
  assert.match(prompt, /never a lifelike human/);
  assert.match(prompt, /Image 3 shows the place/);
  assert.match(prompt, /Take only the shapes of the land/);
  assert.doesNotMatch(prompt, /another cartoon character/, 'a character who is not in the scene is not mentioned');

  p.scenes[0].visual = 'HERO throws a ball to Dog.';
  await call('PUT', `/api/projects/${p.id}`, { scenes: p.scenes });
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'pictures' });
  await finished(p.id);
  p = await get(p.id);
  ({ prompt } = p.shots[p.scenes[0].id].made.picture);
  assert.match(prompt, /throws a ball to the cartoon character from image 2/);
});

test('a prompt brings in everything it is about, and prepared profiles come in one file', async () => {
  const data = ['red', 'blue'].map((c) => picture(c).toString('base64'));
  const game = 'Hill Climb Racing';
  const pack = { profiles: [
    { type: 'character', name: 'Otto', game, pictures: data }, { type: 'vehicle', name: 'Buggy', game, pictures: data.slice(1) },
    { type: 'prop', name: 'Gas can', game, pictures: data.slice(1) },
  ] };
  assert.equal((await call('POST', '/api/library/import', pack)).status, 201);
  const again = await call('POST', '/api/library/import', pack);
  assert.deepEqual(again.body.map((p) => [p.name, p.pictures.length]), [['Otto', 2], ['Buggy', 1], ['Gas can', 1]], 'the same file twice adds nothing');
  assert.equal((await call('POST', '/api/library/import', { profiles: [] })).status, 400);

  const all = (await call('GET', '/api/library')).body;
  const asked = async (text) => (await call('GET', `/api/library/mentioned?text=${encodeURIComponent(text)}`)).body.map((x) => all.find((p) => p.id === x).name);
  const team = ['Otto', 'Buggy', 'Gas can'];
  assert.deepEqual(await asked('hey, make a hill climb racing game of otto with an empty tank'), team);
  assert.deepEqual(await asked('A hill climb video'), team);
  assert.deepEqual(await asked('I help Otto'), team);
  assert.deepEqual(await asked('Ottokar drives a buggy'), [], 'a thing of a game needs the game or its character');

  tools.setAnswer(JSON.stringify({ title: 'Empty', shots: [{ title: 'a', picture: 'Otto leans on the Buggy.', motion: 'Otto waves.' }] }));
  const { body } = await call('POST', '/api/projects', { idea: 'I help Otto', sceneCount: 1, options: { kind: 'nostalgia' } });
  await finished(body.id);
  const p = await get(body.id);
  assert.deepEqual(p.uses.map((u) => u.name), team);
  assert.match(p.scenes[0].visual, /The Buggy has stopped.*HERO stands beside it.*lonely eyes.*two hands hold the Gas can by its handle\.$/);
  assert.match(p.scenes[0].motion, /^HERO .*lifts the head and looks over/);
});

test('pictures that come with the prompt become a saved hero', async () => {
  const { body } = await call('POST', '/api/projects', { idea: 'Make a video of Pip from Moon Garden Quest losing a lamp', wait: true, options: { kind: 'nostalgia' } });
  for (const c of ['red', 'blue']) assert.equal((await call('POST', `/api/projects/${body.id}/pictures`, picture(c), 'image/png')).status, 201);
  const p = await get(body.id);
  assert.deepEqual(p.uses.map((u) => [u.name, u.type, u.pictures.length]), [['Pip', 'character', 2]]);
  const saved = (await call('GET', '/api/library')).body.find((x) => x.name === 'Pip');
  assert.equal(saved.game, 'Moon Garden Quest');
  await call('POST', `/api/projects/${body.id}/runs`, { kind: 'write', sceneCount: 1 });
  await finished(body.id);
  assert.equal((await get(body.id)).scenes.length, 1);
});

test('a missing or empty profile is refused, and nothing is left behind', async () => {
  const before = (await call('GET', '/api/projects')).body.length;
  const empty = (await call('POST', '/api/library', { type: 'prop', name: 'Nothing' })).body;
  assert.equal((await call('POST', '/api/projects', { idea: 'x', uses: [empty.id], options: { kind: 'nostalgia' } })).status, 400);
  assert.equal((await call('POST', '/api/projects', { idea: 'x', uses: [driver.id], options: { kind: 'nostalgia' } })).status, 404);
  assert.equal((await call('GET', '/api/projects')).body.length, before);
});
