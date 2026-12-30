// Whoever and whatever comes out of the library is used in one of three ways too: as it is, translated into a style, or made anew from words. Before that a
// drawn character became a three-dimensional figure without a word about it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools, shotsAnswer } from './fake-ai.js';

const dir = sandbox();
fakeTools(dir, shotsAnswer(1));
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const store = await import('../src/storage.js');
const { keyOfPicture } = await import('../src/media.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); comfy.close(); });

async function ok(method, url, body, type) {
  const res = await fetch(base + url, { method, headers: { 'content-type': type || 'application/json' }, body: type ? body : body && JSON.stringify(body) });
  const said = await res.json();
  assert.ok(res.status < 300, `${url}: ${said.error}`);
  return said;
}
const refused = async (method, url, body) => { const res = await fetch(base + url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); assert.equal(res.status, 400); return (await res.json()).error; };
const picture = (colour) => { const file = path.join(dir, `${colour}.png`); assert.equal(spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=${colour}:s=400x700`, '-frames:v', '1', file]).status, 0); return fs.readFileSync(file); };
async function profile(what, colour) {
  const { id } = await ok('POST', '/api/library', what);
  await ok('POST', `/api/library/${id}/pictures`, picture(colour), 'image/png');
  return id;
}
const fern = await profile({ type: 'character', name: 'Fern', description: 'a girl with two red plaits and a green dress' }, 'red');
const van = await profile({ type: 'vehicle', name: 'Van', description: 'an old yellow van with a round front' }, 'yellow');
const hill = await profile({ type: 'place', name: 'Green Hill', description: 'a round green hill with one oak' }, 'green');
const real = await profile({ type: 'character', name: 'Otis', person: true }, 'white');
const gets = async (id) => (await ok('GET', `/api/projects/${id}/approval/gets`)).scenes[0];
const setWay = (id, body) => ok('PUT', `/api/projects/${id}/approval/ways`, body);

async function video(kind, visual) {
  const { id } = await ok('POST', '/api/projects', { idea: 'Fern and the van', options: { kind, look: 'realistic' }, wait: true, uses: [fern, van, hill] });
  const p = store.getProject(id);
  p.scenes = [{ id: `s-${id}`, title: 'One', visual, motion: '', narration: '', durationSec: 5, start: 'words', direct: { face: 'calm', eyes: 'me', then: 'calm', body: 'still', hands: 'none', camera: 'still', strength: 'soft', who: '' } }];
  store.saveProject(p);
  return id;
}

test('in the scene editor a character and a thing from the library keep their own style, unless somebody wants it otherwise', async () => {
  const id = await video('scenes', 'Fern stands beside the Van.');
  let p = await ok('GET', `/api/projects/${id}`);
  assert.deepEqual(p.uses.map((u) => [u.name, u.way, u.how]), [['Fern', 'preserve', 'preserve'], ['Van', 'preserve', 'preserve'], ['Green Hill', 'preserve', 'preserve']]);
  let now = await gets(id);
  assert.match(now.words, /shows? the character.*Keep this character exactly.*It is made in exactly the same style as in/);
  assert.match(now.words, /shows the van.*Keep its shape, parts and colours, made in exactly the same style as in/);
  assert.match(now.words, /The place in the new picture is exactly this one/);
  assert.doesNotMatch(now.words, /three-dimensional|real cloth|real, solid/, 'nobody asked for another style');
  const key = keyOfPicture(store.getProject(id), store.getProject(id).scenes[0]);

  // One of them in another style, and the page says what that means.
  p = await setWay(id, { of: fern, way: 'adapt' });
  assert.match(p.uses[0].means, /three-dimensional figure.*Choose Preserve/);
  now = await gets(id);
  assert.match(now.words, /It is a three-dimensional figure with real cloth/);
  assert.match(now.words, /shows the van.*same style/, 'the van stays as it is');
  assert.notEqual(keyOfPicture(store.getProject(id), store.getProject(id).scenes[0]), key, 'a picture that was painted before doesn\'t fit any more');

  // A whole kind, made anew: its picture stays out, and its words are told where its name stands.
  p = await setWay(id, { all: { vehicle: 'create' } });
  now = await gets(id);
  assert.ok(!now.sent.some((s) => /Van/.test(s.name)));
  assert.match(now.words, /beside the Van \(an old yellow van with a round front\)/);
  assert.match(now.left.find((l) => l.name === 'Van').why, /You chose Create/);
  // And the character, from other words than those about the pictures.
  await setWay(id, { of: fern, way: 'create', words: 'an old sailor with a white beard' });
  now = await gets(id);
  assert.match(now.words, /The character is an old sailor with a white beard\./);
  assert.ok(!now.sent.some((s) => /Fern/.test(s.name)));
  // The way back.
  await setWay(id, { of: fern, way: 'preserve' });
  await setWay(id, { of: van, way: 'preserve' });
  assert.equal(keyOfPicture(store.getProject(id), store.getProject(id).scenes[0]), key, 'and the picture from before fits again');
});

test('a gaming scene keeps the style of a character and a vehicle too, and only the land becomes real by itself', async () => {
  const id = await video('nostalgia', 'HERO stands on the Green Hill beside the parked Van.');
  const p = await ok('GET', `/api/projects/${id}`);
  assert.deepEqual(p.uses.map((u) => u.how), ['preserve', 'preserve', 'adapt']);
  assert.match(p.uses[2].means, /real land/);
  let now = await gets(id);
  assert.match(now.words, /Keep this character exactly.*It is made in exactly the same style as in image 1/);
  assert.match(now.words, /shows the van.*Keep its exact shape, parts and colours, made in exactly the same style as in image \d/);
  assert.match(now.words, /Take only the shapes of the land from it, as real, photographed land/);
  assert.match(now.words, /Only the cartoon characters look exactly as in their own pictures/);
  assert.doesNotMatch(now.words, /three-dimensional|3D animated|real, solid object/);
  await setWay(id, { all: { character: 'adapt', vehicle: 'adapt', place: 'preserve' } });
  now = await gets(id);
  assert.match(now.words, /three-dimensional figure.*real, solid object.*The place in the new picture is exactly this one/s);
});

test('a photo of somebody real never stays as it is, and a video from before keeps what it had', async () => {
  const id = await video('scenes', 'Otis waves.');
  await ok('PUT', `/api/projects/${id}/uses/${real}`, {});
  let p = await ok('GET', `/api/projects/${id}`);
  assert.equal(p.uses.find((u) => u.name === 'Otis').how, 'adapt');
  assert.match(await refused('PUT', `/api/projects/${id}/approval/ways`, { of: real, way: 'preserve' }), /marked as a real person/);
  assert.match(await refused('PUT', `/api/projects/${id}/approval/ways`, { of: real, way: 'create' }), /Write what should be made instead of Otis/);
  // Without a way, as in every video from before: a figure, said as what it is, and also after the copy was brought up to date.
  const old = store.getProject(id);
  for (const u of old.uses) delete u.way;
  old.scenes[0].visual = 'Fern stands beside the Van.';
  store.saveProject(old);
  await ok('PUT', `/api/projects/${id}/uses/${fern}`, {});
  p = await ok('GET', `/api/projects/${id}`);
  assert.deepEqual(p.uses.map((u) => [u.way, u.how]), [[undefined, 'adapt'], [undefined, 'adapt'], [undefined, 'adapt'], [undefined, 'adapt']]);
  assert.match((await gets(id)).words, /three-dimensional figure.*real, solid object/s);
});

test('only whoever has fur in the words about them is told so to the picture AI', async () => {
  const { madeOf } = await import('../src/approval/words.js');
  const fur = (description, name = 'Otto') => /real fur/.test(madeOf({ name, description }));
  for (const words of ['a man in a red plaid shirt', 'an old man with shaggy grey hair and a woolly hat', 'a farmer with fuzzy stubble and a fur-lined jacket', 'a girl in a fluffy pink sweater', 'a woman with a furry winter coat', '']) assert.equal(fur(words), false, words);
  for (const words of ['a round orange cat', 'a furry blue monster with a woolly hat', 'a small creature with shaggy brown fur', 'a bear in a green jacket']) assert.equal(fur(words), true, words);
  assert.equal(fur('', 'Rusty the Fox'), true);
});
