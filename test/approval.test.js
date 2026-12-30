// Somebody's own pictures beside what came out of them, and their yes to it. Nothing of theirs is filmed before that. A real browser without a window draws
// the pictures, where there is one. Everybody in it is made of plain shapes, see own-library.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sayYes } from './helpers.js';
import { noBrowser, ownLibrary } from './own-library.js';

const { base, comfy, call, ok, painted, add } = await ownLibrary(test);
const { asksOf, whatGoesIn } = await import('../src/approval/index.js');
const { hasYes, keepLook, lookKey, momentsOf } = await import('../src/approval/look.js');
const { planOf } = await import('../public/composite/plan.js');
const { drawnKey } = await import('../src/composite/film.js');
const { needProfile } = await import('../src/library.js');
const { currentClip } = await import('../src/media.js');
const { runFor } = await import('../src/runs.js');
const { getProject, saveProject } = await import('../src/storage.js');
const DATA = process.env.NOSTALGIA_DATA_DIR;
const who = await add('elias', 'fern', 'lamp', 'hill');

const video = async (uses, more = {}) => (await ok('POST', '/api/composites', { title: 'On the hill', uses: uses.map((profile) => ({ profile })), background: { profile: who.hill }, seconds: 1, ...more })).id;
const seen = (id) => ok('GET', `/api/projects/${id}`);
async function rests(id) {
  for (;;) {
    const run = (await ok('GET', '/api/status')).runs.find((r) => r.projectId === id);
    if (!run || !['queued', 'running'].includes(run.status)) { assert.ok(!run?.error, run?.error); return seen(id); }
    await new Promise((r) => { setTimeout(r, 60); });
  }
}
const film = async (id, job = { kind: 'video' }) => { await ok('POST', `/api/projects/${id}/runs`, job); return rests(id); };
const answer = (id, ask, said) => call('POST', `/api/projects/${id}/approval/${ask}`, said);
// Changes something in its first scene, as the page does it.
async function change(id, edit) {
  const scene = structuredClone(getProject(id).scenes[0]);
  edit(scene.composite, scene);
  await ok('PUT', `/api/projects/${id}`, { part: true, scenes: [{ id: scene.id, composite: scene.composite, narration: scene.narration }] });
  return getProject(id);
}
const looksIn = (id) => fs.readdirSync(path.join(DATA, 'projects', id, 'media')).filter((f) => f.startsWith('look-')).length;
const fetched = async (url) => Buffer.from(await (await fetch(base + url)).arrayBuffer());

test('nothing of somebody\'s own is filmed before they have seen it beside their originals', { skip: noBrowser }, async () => {
  const id = await video([who.elias, who.lamp]);
  let p = await film(id);
  const [scene] = p.scenes;
  assert.deepEqual([p.exports.length, currentClip(getProject(id), scene) ?? null, p.waiting], [0, null, { kind: 'video', tries: 1, for: 'yes' }], 'nothing is filmed yet');
  const [ask, ...others] = p.asks;
  assert.deepEqual([others, ask.about, ask.scene, ask.made, ask.result.kind, ask.result.at], [[], 'look', scene.id, 'composited', 'still', 0]);
  // Each original as it came into the library, with what was done with it.
  assert.deepEqual(ask.originals.map((o) => [o.name, o.made]), [['Hill', 'imported'], ['Elias', 'composited'], ['Old lamp', 'composited']]);
  for (const [i, profile] of [who.hill, who.elias, who.lamp].entries()) {
    const [file] = needProfile(profile).assets;
    assert.ok((await fetched(ask.originals[i].url)).equals(fs.readFileSync(path.join(DATA, 'library', profile, 'files', file.id, file.original[0].file))), `${ask.originals[i].name}: the file itself`);
  }
  assert.ok((await fetched(ask.result.url)).length > 500);
  assert.match(ask.says, /No AI has painted anything in it/);
  assert.match(ask.pieces.find((x) => x.name === 'Elias').says.join(' '), /^Your own picture\. Nothing in it is painted again\. It is 1\.7 m tall here and [\d.]+ m away\. The light of the place lies over it, and it throws a shadow\.$/);
  assert.match(ask.pieces.find((x) => x.name === 'Old lamp').says.join(' '), /It is 40 cm tall here/);
  assert.ok(!JSON.stringify(p.asks).includes(DATA), 'the page does not learn where the files lie');
  // The same for whoever asks what goes into the scene.
  const goes = await ok('GET', `/api/projects/${id}/approval/scene/${scene.id}`);
  assert.deepEqual([goes.words, goes.left, goes.asks], [null, [], [ask.id]]);
  assert.deepEqual(goes.pieces.map((x) => [x.sort, x.name, x.way, x.made]), [['place', 'Hill', 'preserve', 'imported'], ['character', 'Elias', 'preserve', 'composited'], ['prop', 'Old lamp', 'preserve', 'composited']]);
  assert.equal(goes.result.url, ask.result.url);

  // A yes films it, without another press of a button.
  assert.equal((await answer(id, ask.id, { answer: 'maybe' })).status, 400);
  assert.equal((await answer(id, ask.id, { answer: 'yes' })).status, 200);
  p = await rests(id);
  assert.deepEqual([p.exports.length, p.asks, p.waiting], [1, [], undefined]);
  assert.ok(currentClip(getProject(id), scene));
  assert.equal((await answer(id, ask.id, { answer: 'yes' })).status, 409, 'it is asked once');
  assert.equal((await ok('GET', `/api/projects/${id}/approval/scene/${scene.id}`)).result.kind, 'clip');
  assert.equal(comfy.log.length, 0, 'and no AI model has any part in it');
});

test('after a no nothing is filmed, and what should be different is remembered until it is seen again', { skip: noBrowser }, async () => {
  const id = await video([who.elias]);
  let p = await film(id);
  const { scene, id: ask, result } = p.asks[0];
  assert.equal((await answer(id, ask, { answer: 'no' })).status, 200);
  p = await rests(id);
  assert.deepEqual([p.asks, p.exports.length, p.waiting], [[], 0, undefined]);
  // The same once more, without a change: the same picture, and what was said about it.
  p = await film(id);
  assert.deepEqual([p.asks[0].result.url, p.asks[0].before, looksIn(id)], [result.url, { said: 'no' }, 1]);
  // Something else is wanted, in somebody's own words.
  assert.match((await answer(id, ask, { answer: 'change', note: '  ' })).body.error, /Write what should be different/);
  p = (await answer(id, ask, { answer: 'change', note: 'Elias further to the right' })).body;
  assert.deepEqual([p.asks, p.approval.looks[scene].said, p.approval.looks[scene].note], [[], 'change', 'Elias further to the right']);
  await change(id, (c) => { c.things[0].keys[0].side += 0.4; });
  assert.deepEqual((await seen(id)).asks, [], 'a picture of what was there before is no question any more');
  p = await film(id);
  const [again] = p.asks;
  assert.notEqual(again.result.url, result.url);
  assert.deepEqual([again.before, looksIn(id)], [{ url: result.url, said: 'change', note: 'Elias further to the right' }, 2], 'the one before stays beside it');
  assert.equal((await answer(id, again.id, { answer: 'yes' })).status, 200);
  p = await rests(id);
  assert.deepEqual([p.exports.length, looksIn(id)], [1, 1], 'and goes after the yes');
});

test('the yes belongs to the picture: what moves, what is heard and what is said can change after it', { skip: noBrowser }, async () => {
  const id = await video([who.elias, who.lamp]);
  await film(id);
  assert.equal(await sayYes(id), 1);
  const same = async (edit, what) => { const p = await change(id, edit); assert.ok(hasYes(p, p.scenes[0]), what); };
  await same((c) => { c.seconds = 2; }, 'how long it is');
  await same((c) => { c.things[0].keys.push({ t: 1, side: 1.5, far: 5 }); c.things[0].way = 'smooth'; }, 'where Elias goes');
  await same((c) => { c.things[0].sway = { much: 2, every: 3 }; }, 'that he sways');
  await same((c) => { c.camera = { kind: 'walk', much: 1, go: 1 }; }, 'how the viewer goes');
  await same((c) => { c.sound = { place: 'rain' }; }, 'what is heard');
  await same((c, s) => { s.narration = 'It has been a while.'; }, 'what is said');
  const was = structuredClone(getProject(id));
  const other = async (edit, what) => { const p = await change(id, edit); assert.ok(!hasYes(p, p.scenes[0]), what); saveProject(structuredClone(was)); };
  await other((c) => { c.things[0].tall = 1.9; }, 'how tall he is');
  await other((c) => { c.things[0].keys[0].far = 6; }, 'where he stands');
  await other((c) => { c.things[0].turn = true; }, 'which way he looks');
  await other((c) => { c.things[0].shadow = false; }, 'his shadow');
  await other((c) => { c.things[0].look = { bright: 0.3 }; }, 'how bright he is');
  await other((c) => { c.light.side = -100; }, 'the light');
  await other((c) => { c.view.horizon = 0.5; }, 'the view');
  await other((c) => { c.background.zoom = 1.5; }, 'the place');
  await other((c) => { c.things.pop(); }, 'who is in it');
  // What a scene can have one day counts as well, as long as nobody has said that it is only a movement.
  const [scene] = was.scenes;
  assert.equal(lookKey(was, { ...scene, composite: { ...scene.composite, background: { ...scene.composite.background, nearer: [] } } }), lookKey(was, scene), 'other views of the same place are for later');
  // Another file for him.
  const kit = structuredClone(was);
  kit.kit[scene.composite.things[0].asset].shown = 'cut-1.png';
  assert.ok(!hasYes(kit, scene));
  // What is filmed already with exactly these pictures counts as seen, and so does a yes that the movement test has asked for.
  const old = structuredClone(was);
  delete old.approval;
  assert.ok(!hasYes(old, scene));
  const test_ = path.join(DATA, 'motion-test', 'roadside.json');
  fs.mkdirSync(path.dirname(test_), { recursive: true });
  fs.writeFileSync(test_, JSON.stringify({ project: id, approved: drawnKey(old, scene) }));
  assert.ok(hasYes(old, scene));
  fs.rmSync(test_);
  await film(id);
  const filmed = getProject(id);
  delete filmed.approval;
  assert.ok(hasYes(filmed, filmed.scenes[0]), 'an older video is not asked about again');
});

test('every scene is asked about once, all of them before the first is filmed, and whoever comes later is shown too', { skip: noBrowser }, async () => {
  const id = await video([who.elias, who.fern]);
  const p = getProject(id);
  const [one] = p.scenes;
  one.composite.things[1].from = 0.6;
  p.scenes.push({ ...structuredClone(one), id: crypto.randomUUID(), title: 'Another one' });
  p.scenes[1].composite.things.pop();
  saveProject(p);
  let now = await film(id);
  assert.deepEqual(now.asks.map((a) => a.scene), p.scenes.map((s) => s.id));
  // Fern is not in the first picture yet, so there is one more, from the moment at which she can be seen.
  const [first, second] = now.asks;
  assert.deepEqual([first.result.more.map((m) => m.shows), second.result.more], [[['Fern']], []]);
  assert.ok(first.result.more[0].at >= 0.6);
  await ok('POST', `/api/projects/${id}/approval/${first.id}`, { answer: 'yes' });
  now = await rests(id);
  assert.deepEqual([now.asks.length, now.exports.length, now.waiting?.for], [1, 0, 'yes'], 'the other one still waits');
  await ok('POST', `/api/projects/${id}/approval/${second.id}`, { answer: 'yes' });
  now = await rests(id);
  assert.equal(now.exports.length, 1);
  // Only one of them is another one by now, so only that one is asked about.
  await change(id, (c) => { c.things[0].tall = 1.5; });
  now = await film(id);
  assert.deepEqual(now.asks.map((a) => a.scene), [one.id]);
  // Two films that are laid over each other somewhere else are films too.
  await ok('POST', `/api/projects/${id}/approval/${now.asks[0].id}`, { answer: 'no' });
  now = await film(id, { kind: 'layers', sceneId: one.id });
  assert.deepEqual([now.asks.length, now.layers ?? null, now.waiting], [1, null, { kind: 'layers', sceneId: one.id, tries: 1, for: 'yes' }]);
});

test('whoever can hardly be seen is named, and what the picture leaves out is not hidden', async () => {
  const plan = (things) => ({ seconds: 4, view: { horizon: 0.42, eye: 1.6, fov: 55 }, camera: { kind: 'still' }, things, assets: { a: { id: 'a', kind: 'picture', width: 200, height: 400, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 } } } });
  const thing = (id, side, more) => ({ id, asset: 'a', name: id, tall: 1.7, keys: [{ t: 0, side, far: 5 }], ...more });
  assert.deepEqual(momentsOf(plan([thing('Elias', 0)])), { moments: [{ at: 0, shows: ['Elias'] }], never: [] });
  const { moments, never } = momentsOf(plan([thing('Elias', 0), thing('Fern', -9, { keys: [{ t: 0, side: -9, far: 5 }, { t: 3, side: -0.5, far: 5 }] }), thing('Robin', 30)]));
  assert.deepEqual([moments.map((m) => m.shows), never], [[['Elias'], ['Fern']], ['Robin']]);
  assert.ok(moments[1].at > 1.5, `${moments[1].at} s`);
});

test('a place that an AI has painted once more from another spot belongs to the yes, and so does where the eyes begin', { skip: noBrowser }, async () => {
  const id = await video([who.elias]);
  const p = getProject(id);
  const [scene] = p.scenes;
  const was = lookKey(p, scene);
  Object.assign(scene.composite, { seconds: 4, camera: { kind: 'walk', go: 3 } });
  const walks = lookKey(p, scene);
  assert.equal(walks, was, 'how somebody walks is not part of the picture');
  const { viewKey } = await import('../public/composite/nearer.js');
  scene.composite.background.nearer = [{ file: 'nearer-a1.png', x: 0, y: 0, z: 2, yaw: 0, pitch: -10, fov: 84, width: 832, height: 1472, of: viewKey(scene.composite) }];
  assert.notEqual(lookKey(p, scene), walks, 'nobody has seen that painting yet');
  const [place] = (await whatGoesIn(p, scene.id)).pieces;
  assert.deepEqual([place.made, place.way, place.sent.map((x) => x.name)], ['generated', 'preserve', ['Hill', 'From another spot, 1']]);
  assert.match(place.says.join(' '), /one more picture of the same place is used, which an AI has newly painted after this one/);
  const { moments } = momentsOf(planOf(p, scene.composite));
  assert.deepEqual([moments.length, moments[1].anew, moments[1].at > 1], [2, true, true], 'it is shown where the viewer comes there');
  // The movement test leads the eyes along a way.
  const led = (first, last) => { const at = structuredClone(scene); at.composite.camera = { kind: 'led', eyes: [[0, 0, 0, first, 0, 0], [0, 0, 1, last, 0, 0]] }; return at; };
  assert.equal(lookKey(p, led(0, 10)), lookKey(p, led(0, 40)));
  assert.notEqual(lookKey(p, led(0, 10)), lookKey(p, led(8, 10)));
  assert.equal((await whatGoesIn({ ...p, scenes: [led(0, 10)] }, scene.id)).pieces.at(-1).name, 'Your hands and legs');
});
test('what an AI has painted, and what the app has put together out of two pictures, says so', { skip: noBrowser }, async () => {
  const id = await video([who.elias, who.lamp]);
  const p = getProject(id);
  const [scene] = p.scenes;
  const [elias, lamp] = scene.composite.things.map((t) => t.asset);
  const hill = scene.composite.background.asset;
  p.kit[hill].painted = 'ai';
  p.kit[elias].joined = { who: { profile: who.elias, asset: elias, x: 0.5, y: 0.5, size: 0.4 }, in: { profile: who.fern, asset: needProfile(who.fern).assets[0].id } };
  const { pieces, left } = await whatGoesIn(p, scene.id);
  assert.deepEqual(pieces.map((x) => [x.name, x.made, x.way, x.originals.map((o) => o.name)]), [['Hill', 'generated', 'create', ['Hill']], ['Elias', 'composited', 'preserve', ['Elias', 'Fern']], ['Old lamp', 'composited', 'preserve', ['Old lamp']]]);
  assert.match(pieces[0].says[0], /newly painted by an AI\. It is not your picture/);
  assert.match(pieces[1].says[0], /put it together out of two of your own pictures\. Neither of them is painted again/);
  assert.deepEqual(left, []);
  keepLook(p, scene.id, { key: lookKey(p, scene), pictures: [{ at: 0, file: 'look-x.png', shows: [] }], madeAt: '', said: null });
  fs.mkdirSync(path.join(DATA, 'projects', id, 'media'), { recursive: true });
  fs.writeFileSync(path.join(DATA, 'projects', id, 'media', 'look-x.png'), 'x');
  assert.match(asksOf(p)[0].says, /What was newly made is marked/);
  // The car, the hands and the legs of the viewer come with the app, and are not from anybody's pictures.
  scene.composite.camera = { kind: 'you' };
  scene.composite.you = { car: { side: 'right' }, does: [{ id: 'a1', what: 'wait' }] };
  assert.deepEqual((await whatGoesIn(p, scene.id)).pieces.at(-1), { sort: 'prop', name: 'Your car from inside, your hands and legs', way: 'create', made: 'generated', by: 'app', originals: [], sent: [],
    says: ['They come with the app and are drawn in 3D. Their skin and cloth were painted by an AI when the app was made. They are not from your pictures.'] });
  // Another file of Elias that the scene doesn't use is named, and why.
  const more = painted('Elias from behind.png', 200, 400, (x) => (Math.abs(x - 100) < 40 ? [60, 130, 80, 255] : [0, 0, 0, 0]));
  const { id: tray } = await ok('POST', '/api/library/trays', {});
  await ok('POST', `/api/library/trays/${tray}?name=behind.png`, fs.readFileSync(more), 'application/octet-stream');
  await ok('PUT', `/api/library/trays/${tray}`, { profile: who.elias });
  delete p.kit[elias].joined;
  const [out] = (await whatGoesIn(p, scene.id)).left;
  assert.match(out.name, /^Elias: Behind/);
  assert.match(out.why, /You can choose this one there instead/);
  assert.equal(p.kit[lamp].joined, undefined);
});

test('a run that somebody else waits for ends quietly when a yes is missing', { skip: noBrowser }, async () => {
  const id = await video([who.fern]);
  await runFor(id, { kind: 'pictures' });
  const p = getProject(id);
  assert.deepEqual([asksOf(p).length, p.exports.length, p.waiting.kind], [1, 0, 'pictures'], 'only the first picture, and nothing is filmed');
  await sayYes(id);
  await runFor(id, { kind: 'pictures' });
  assert.deepEqual([asksOf(getProject(id)).length, currentClip(getProject(id), p.scenes[0]) ?? null], [0, null]);
});
