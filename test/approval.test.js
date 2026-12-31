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
const { currentLook, hasYes, isVersion, keepLook, lookKey, momentsOf, oddIn, partsOf, whyAgain } = await import('../src/approval/look.js');
const { piecesOfFiles } = await import('../src/approval/pieces.js');
const { eyesAtTime, seedOf } = await import('../public/composite/eyes.js');
const { planOf } = await import('../public/composite/plan.js');
const { drawnKey } = await import('../src/composite/film.js');
const { stepsOf } = await import('../src/composite/steps.js');
const { copyOf } = await import('../src/lab/copies.js');
const { oneScene } = await import('../src/lab/film.js');
const { needProfile } = await import('../src/library.js');
const { currentClip } = await import('../src/media.js');
const { runFor } = await import('../src/runs.js');
const { deleteProject, getProject, saveProject } = await import('../src/storage.js');
const DATA = process.env.NOSTALGIA_DATA_DIR;
const who = await add('elias', 'fern', 'lamp', 'hill', 'robin');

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

test('whoever changes a scene while its picture waits for their yes is not told that something waits, and after the next yes the Autopilot goes on', { skip: noBrowser }, async () => {
  const { addJob, stopJob } = await import('../src/autopilot/engine.js');
  const { answeredElsewhere } = await import('../src/autopilot/directed.js');
  const { edit, one } = await import('../src/autopilot/db.js');
  const id = await video([who.fern]);
  const { asks: [ask], scenes: [scene] } = await film(id, { kind: 'clip', sceneId: getProject(id).scenes[0].id });
  // As it is while the Autopilot makes a scene of a film and has come to this question.
  const job = addJob({ kind: 'scene', title: 'Scene 1', project: id, wants: { scene: scene.id } });
  edit('jobs', job, { state: 'asking', step: 'film', note: 'A picture waits for your yes, beside your originals.' });
  const now = () => { answeredElsewhere(); const { state, note } = one('SELECT state, note FROM jobs WHERE id = ?', job); return [state, note]; };
  assert.deepEqual(now(), ['asking', 'A picture waits for your yes, beside your originals.'], 'as long as the question is there');
  await change(id, (c) => { c.things[0].tall = 0.7; });
  assert.deepEqual(asksOf(getProject(id)), []);
  assert.deepEqual(now(), ['paused', 'You changed it while it waited for your yes. When it goes on, it is drawn again first.']);
  // On the page of the film they have it drawn once more, and say yes to that one.
  const [other] = (await film(id, { kind: 'clip', sceneId: scene.id })).asks;
  assert.notEqual(other.result.url, ask.result.url, 'another picture');
  assert.equal(now()[0], 'paused');
  assert.equal((await answer(id, other.id, { answer: 'yes' })).status, 200);
  assert.ok(['waiting', 'working'].includes(now()[0]), 'and it goes on by itself');
  stopJob(job);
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
  await same((c, s) => { s.narration = 'It is getting dark now.'; }, 'what is said');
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
  p.scenes[1].composite.things[0].from = 0.5;
  saveProject(p);
  let now = await film(id);
  assert.deepEqual(now.asks.map((a) => a.scene), p.scenes.map((s) => s.id));
  // Fern is not in the first picture yet, so there is one more, from the moment at which she can be seen.
  const [first, second] = now.asks;
  assert.deepEqual([first.result.at, first.result.more.map((m) => m.shows)], [0, [['Fern']]]);
  assert.ok(first.result.more[0].at >= 0.6);
  // The other scene begins with an empty hill. The large picture is the one with Elias in it, and the empty one stands beside it.
  assert.ok(second.result.at >= 0.5, `${second.result.at} s`);
  assert.deepEqual(second.result.more.map((m) => [m.at, m.shows]), [[0, []]]);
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
  assert.deepEqual(momentsOf(plan([thing('Elias', 0)])), { moments: [{ at: 0, shows: ['Elias'] }], never: [], unseen: [] });
  const { moments, never } = momentsOf(plan([thing('Elias', 0), thing('Fern', -9, { keys: [{ t: 0, side: -9, far: 5 }, { t: 3, side: -0.5, far: 5 }] }), thing('Robin', 30)]));
  assert.deepEqual([moments.map((m) => m.shows), never], [[['Elias'], ['Fern']], ['Robin']]);
  assert.ok(moments[1].at > 1.5, `${moments[1].at} s`);
  // Whoever is only a small spot in the first picture and comes close later is shown there as well, once.
  const comes = momentsOf(plan([thing('Elias', 0), thing('Fern', 1, { keys: [{ t: 0, side: 1, far: 24 }, { t: 3, side: 0.6, far: 3 }] })])).moments;
  assert.deepEqual(comes.map((m) => m.shows), [['Elias', 'Fern'], ['Fern']]);
  assert.ok(comes[1].at >= 2.5, `${comes[1].at} s`);
  assert.equal(momentsOf(plan([thing('Elias', 0), thing('Fern', 1, { keys: [{ t: 0, side: 1, far: 24 }] })])).moments.length, 1, 'who stays far away is not seen better in another picture');
  // Nobody is shown while they are behind a bush that stands at the place, when they can be seen beside it as well.
  const passes = thing('Elias', 0, { keys: [{ t: 0, side: -9, far: 8 }, { t: 1.5, side: 0, far: 8 }, { t: 2.5, side: 0, far: 8 }, { t: 3, side: 1.8, far: 8 }] });
  const [free, behind] = [undefined, { stands: [{ side: 0, far: 5, low: 0, wide: 1.6, tall: 2.4 }] }].map((background) => momentsOf({ ...plan([passes]), background }).moments.find((m) => m.shows.includes('Elias')).at);
  assert.ok(free < 2 && behind >= 3, `at ${free} s, and with a bush at ${behind} s`);
  assert.deepEqual(momentsOf({ ...plan([thing('Elias', 0, { keys: [{ t: 0, side: 0, far: 8 }] })]), background: { stands: [{ side: 0, far: 5, low: 0, wide: 1.6, tall: 2.4 }] } }).never, ['Elias'], 'all the time behind it');
  // Who stands so close that they reach out of the picture on all sides fills it, and nobody would say that they can't be seen.
  assert.deepEqual(momentsOf(plan([thing('Elias', 0, { tall: 4, keys: [{ t: 0, side: 0, far: 1.2 }] })])).never, []);
});

// One scene with Robin, whose eyes can move, and with the lamp, edited by edit(composite, robin, lamp, project). Nothing of it is saved.
async function sceneWith() {
  const p = getProject(await video([who.robin, who.lamp]));
  return (edit = () => {}) => { const q = structuredClone(p); const [scene] = q.scenes; const [robin, lamp] = scene.composite.things; edit(scene.composite, robin, lamp, q); return [q, scene]; };
}
const does = (...all) => ({ does: all.map((a, i) => ({ id: `d${i}`, ...a })) });

test('what is said about a picture is what the scene does with it, also when the list of the viewer brings it about', { skip: noBrowser }, async () => {
  const scene = await sceneWith();
  const said = (edit) => { const [q, one] = scene(edit); const [, robin, lamp] = piecesOfFiles(q, one).map((x) => x.says.join(' ')); return { robin, lamp }; };
  const asYou = (c, you) => { c.camera = { kind: 'you' }; c.seconds = 12; c.you = you; };
  const wheels = (q, thing) => { q.kit[thing.asset].wheels = [{ x: 0.2, y: 0.9, r: 0.06 }, { x: 0.8, y: 0.9, r: 0.06 }]; thing.rolls = 1; };
  // Marked wheels turn when something drives, and not while it stands still.
  assert.doesNotMatch(said((c, robin, lamp, q) => wheels(q, lamp)).lamp, /wheels|In this scene/);
  assert.match(said((c, robin, lamp, q) => { wheels(q, lamp); lamp.keys.push({ t: 1, side: 2, far: 5 }); }).lamp, /In this scene it goes to another spot and its wheels turn\. The rest of the drawing stays as it is\.$/);
  const drives = (way) => said((c, robin, lamp, q) => { wheels(q, lamp); asYou(c, does({ what: 'starts', thing: lamp.id }, { what: 'drives', thing: lamp.id, way })); }).lamp;
  assert.match(drives('right'), /when the scene begins\..* In this scene it drives away, its wheels turn and it trembles a little while its engine runs\. The rest of the drawing/);
  assert.match(said((c, robin, lamp, q) => { wheels(q, lamp); asYou(c, does({ what: 'starts', thing: lamp.id })); }).lamp, /In this scene it trembles a little while its engine runs\. The drawing itself stays as it is\.$/);
  assert.match(drives('road'), /In this scene it drives away, its wheels turn and it rocks on its springs\./);
  assert.match(said((c, robin, lamp) => asYou(c, does({ what: 'drives', thing: lamp.id, way: 'closer' }))).lamp, /In this scene it drives closer\. The drawing itself stays as it is\.$/);
  // A look to the side, and what the app does with the drawing for it.
  const looks = (at, more, side = 1.5) => said((c, robin) => { robin.keys = [{ t: 0, side, far: 3 }]; asYou(c, does({ what: 'wait', seconds: 1 }, { what: 'looks', thing: robin.id, at, ...more })); }).robin;
  assert.match(looks('you'), /its eyes look at you/);
  assert.doesNotMatch(looks('you', {}, 0), /its eyes look|pupils/, 'whoever looks straight ahead in the file looks at somebody who stands there already');
  assert.match(looks('left'), /its eyes look somewhere else than in your file.*For its eyes the app moves the pupils of your own drawing, and fills the gap with the white around them\./);
  assert.match(looks('picture', { lid: 0.4 }), /its lids close a little.*Its lids get the colour of the skin above its eyes\./);
  assert.match(said((c, robin, lamp, q) => { robin.eyes = { blinks: true }; for (const e of q.kit[robin.asset].eyes) e.lid = '#a0522d'; }).robin, /it blinks\. Its lids get the colour that you chose\./);
  assert.doesNotMatch(looks('picture'), /its eyes look|pupils/);
  assert.match(said((c, robin) => { robin.eyes = { keys: [{ t: 0.4, x: 1, y: 0 }] }; }).robin, /its eyes look somewhere else than in your file/);
  assert.doesNotMatch(said((c, robin, lamp, q) => { robin.eyes = { keys: [{ t: 0.4, x: 1, y: 0 }], blinks: true }; q.kit[robin.asset].eyes = []; }).robin, /its eyes|blinks/, 'without marked eyes nothing moves');
  // How far away it is counts from where the viewer stands when the scene begins, and not from where the first scene began.
  const far = (you) => said((c, robin, lamp) => { lamp.keys = [{ t: 0, side: 0, far: 6 }]; asYou(c, { ...does({ what: 'wait', seconds: 1 }), ...you }); }).lamp;
  assert.match(far({}), /40 cm tall here and 6 m away\./);
  assert.match(far({ start: { side: 0, far: 4, turn: 0 } }), /40 cm tall here and (1\.9|2|2\.1) m away\./);
  assert.match(said((c, robin, lamp) => asYou(c, { ...does({ what: 'put', thing: lamp.id }), has: { right: lamp.id } })).lamp, /40 cm tall here and in your hand\..*In this scene you put it down\. The drawing itself stays as it is\.$/);
  // Somebody turns along with a viewer who walks around them, unless they don't react to the viewer.
  const around = (ignores) => said((c, robin, lamp) => { robin.ignores = ignores; asYou(c, does({ what: 'walk', to: lamp.id })); });
  assert.match(around().robin, /it keeps its front turned to you/);
  assert.doesNotMatch(`${around(true).robin} ${around().lamp}`, /keeps its front/);
  // The small cap that the app lays over the tank of a vehicle is the one thing on it that isn't in the file.
  const capped = (you) => said((c, robin, lamp) => { lamp.cap = { x: 0.2, y: 0.5 }; if (you) asYou(c, { ...does({ what: 'pour', thing: robin.id, to: lamp.id }), has: { right: robin.id } }); });
  assert.match(capped().lamp, /The app lays a small black fuel cap over it, for the moment when you fill it up\. The cap is the one thing there that is not in your picture\. Your file stays as it is\.$/);
  assert.match(capped(true).lamp, /Your file stays as it is\. In this scene you take its fuel cap off and put it back\. The drawing itself stays as it is\.$/);
  assert.doesNotMatch(`${capped(true).robin} ${far({})}`, /fuel cap/);
  // Whoever sits in a vehicle is turned towards a viewer who sees it from the side, unless somebody wants them as they are in the picture.
  const aboard = (yaw, flat) => said((c, robin, lamp, q) => {
    const part = (width, height) => ({ file: 'x.png', width, height });
    Object.assign(q.kit[lamp.asset], { joined: { who: { profile: 'a', asset: 'a' }, in: { profile: 'b', asset: 'b' }, x: 0.86, y: 0.42, size: 0.88, cut: 0.52, tilt: 4 }, layers: { who: part(160, 300), in: part(600, 330) } });
    Object.assign(lamp, { yaw, flat, tall: 1.8, keys: [{ t: 0, side: 0, far: 5 }] });
  }).lamp;
  assert.match(aboard(50), /When you see it from the side, the app turns whoever sits in it towards you, so that their face keeps its shape\. The vehicle stays as it is\./);
  for (const other of [aboard(5), aboard(50, true), said((c, robin, lamp) => { lamp.yaw = 50; }).lamp]) assert.doesNotMatch(other, /turns whoever/);
  // How it stands there, and what lies over it.
  const stands = said((c, robin, lamp) => { Object.assign(lamp, { slope: 8.5, yaw: -20, tip: 5, lean: -3, sink: 0.05, mirror: 0.4, look: { soft: 1 } }); }).lamp;
  for (const words of ['It is tilted by 8.5°, because the ground rises there.', 'It is turned in depth by 20°, so it looks narrower than in your file.', 'It leans 5° back and 3° to the left.', 'It is a little softer than in your file.', 'The ground hides its lowest 5 cm.', 'It is mirrored in the wet ground.']) assert.ok(stands.includes(words), `${words} is missing in: ${stands}`);
});

test('a question is worked out once, and again as soon as anything in the scene or about its files is another', { skip: noBrowser }, async () => {
  const { planNow } = await import('../src/approval/does.js');
  const { viewKey } = await import('../public/composite/nearer.js');
  const scene = await sceneWith();
  const [now, one] = scene();
  const plan = planNow(now, one);
  assert.deepEqual(plan, planOf(now, one.composite));
  assert.equal(planNow(...scene()), plan, 'the same scene, loaded once more');
  const edits = {
    'a size': (c, robin) => { robin.tall += 0.1; },
    'the name of a file': (c, robin, lamp, q) => { q.kit[lamp.asset].name = 'Another lamp'; },
    'marked eyes': (c, robin, lamp, q) => { q.kit[robin.asset].eyes[0].x += 0.01; },
    'more pictures of the place': (c, robin, lamp, q) => { q.kit[c.background.asset].nearer = [{ file: 'nearer-1.webp', x: 0, y: 0, z: 2, yaw: 0, pitch: -10, fov: 84, of: viewKey(c) }]; },
    'the same video as a copy': (c, robin, lamp, q) => { q.id = crypto.randomUUID(); },
  };
  for (const [what, edit] of Object.entries(edits)) {
    const [q, other] = scene(edit);
    assert.notDeepEqual(planNow(q, other), plan, what);
    assert.deepEqual(planNow(q, other), planOf(q, other.composite), what);
  }
  // Whoever changes the video afterwards doesn't change what was worked out for the one before.
  now.kit[one.composite.things[0].asset].eyes[0].x = 0;
  assert.equal(planNow(...scene()), plan);
  assert.deepEqual(plan, planOf(...scene().map((x, i) => (i ? x.composite : x))));
});

test('whoever is asked once more reads in one line what has changed since their yes', { skip: noBrowser }, async () => {
  const scene = await sceneWith();
  const agreed = partsOf(...scene());
  const why = (edit) => whyAgain({ agreed, parts: partsOf(...scene(edit)) })?.replace('You said yes to this scene before', '');
  const cases = {
    '. Since then the size of Robin has changed.': (c, robin) => { robin.tall += 0.1; },
    '. Since then the place of Robin has changed.': (c, robin) => { robin.keys[0].side += 1; },
    '. Since then the picture of Robin has changed.': (c, robin, lamp, q) => { q.kit[robin.asset].shown = 'cut-another.png'; q.kit[robin.asset].eyes[0].x += 0.01; },
    '. Since then the eyes of Robin have changed.': (c, robin, lamp, q) => { q.kit[robin.asset].eyes[0].x += 0.01; },
    '. Since then the glance of Robin has changed.': (c, robin) => { robin.eyes = { keys: [{ t: 0.4, x: 1, y: 0 }] }; },
    '. Since then the light has changed.': (c) => { c.light.warm = 0.9; },
    '. Since then the view has changed.': (c) => { c.view.eye += 0.3; },
    '. Since then the size of Robin, the place of Old lamp and the light have changed.': (c, robin, lamp) => { robin.tall += 0.1; lamp.keys[0].far += 1; c.light.warm = 0.9; },
    '. Since then Second lamp is new in it.': (c, robin, lamp) => { c.things.push({ ...structuredClone(lamp), id: 'one-more', name: 'Second lamp' }); },
    '. Since then the size of Robin has changed and Old lamp is not in it any more.': (c, robin) => { robin.tall += 0.1; c.things.pop(); },
    // What moves later belongs to no yes, and what is as it was before is said as well.
    ', and now it is as it was then.': (c, robin) => { robin.keys.push({ ...robin.keys[0], t: 1, side: robin.keys[0].side + 1 }); },
  };
  for (const [line, edit] of Object.entries(cases)) assert.equal(why(edit), line);
  // Somebody who has not said yes yet reads nothing, and of a yes from an older version nobody knows any more what it was for.
  assert.deepEqual([whyAgain({ parts: agreed }), whyAgain({ agreed: {}, parts: agreed })], [null, 'You said yes to this scene before, and something in it has changed since then.']);
});

test('a face whose eyes are to look elsewhere is shown beside the original, and a yes to the usual face is none to that', { skip: noBrowser }, async () => {
  const scene = await sceneWith();
  const glance = (seconds, at = 'left', wait = 1) => (c, robin) => { c.camera = { kind: 'you' }; c.seconds = 6; c.you = does({ what: 'wait', seconds: wait }, { what: 'looks', thing: robin.id, at, seconds }, { what: 'looks', thing: robin.id, at: 'ahead', seconds: 0.5 }); };
  const momentsIn = (edit) => { const [q, one] = scene(edit); return momentsOf(planOf(q, one.composite)); };
  // It is shown while they look there, and once.
  const { moments, unseen } = momentsIn(glance(1.2));
  assert.deepEqual([moments.map((m) => [m.shows, m.looks]), unseen], [[[['Robin', 'Old lamp'], undefined], [[], ['Robin']]], []]);
  assert.ok(moments[1].at > 1.1 && moments[1].at < 3.2, `${moments[1].at} s`);
  assert.equal(momentsIn(glance(1.2, 'picture')).moments.length, 1, 'eyes as in the file need no picture of their own');
  assert.deepEqual(momentsIn((c, robin) => { robin.eyes = { keys: [{ t: 0, x: 1, y: 0 }] }; }).moments.map((m) => m.looks), [['Robin']], 'the first picture shows it already');
  // Nobody can see it when the face is outside of the picture, and the question says so.
  const [far, one] = scene((c, robin) => { robin.eyes = { keys: [{ t: 0.3, x: 1, y: 0 }] }; robin.tall = 7; robin.keys[0].far = 1.6; });
  assert.match(oddIn(far, one).map((o) => o.text).join(' '), /The eyes of Robin look elsewhere in this scene, but they are outside of the picture then, so nobody sees it\./);

  // No picture is taken while somebody blinks: not of a long look, and not of somebody else who is only seen later.
  const closed = [];
  for (let from = 0.5; from < 8; from += 0.2) {
    const [q, one2] = scene((c, robin, lamp) => {
      Object.assign(c, { seconds: 12, camera: { kind: 'you' }, you: does({ what: 'wait', seconds: 1 }) });
      robin.eyes = { blinks: true, keys: [{ t: from, x: 1, y: 0 }] };
      lamp.keys = [{ t: from, side: 9, far: 5 }, { t: from + 0.3, side: 0.8, far: 3 }, { t: from + 2.4, side: 0.8, far: 3 }, { t: from + 2.6, side: 9, far: 5 }];
    });
    const plan = planOf(q, one2.composite);
    const at = momentsOf(plan).moments;
    assert.deepEqual([at.flatMap((m) => m.shows), at.flatMap((m) => m.looks ?? [])], [['Robin', 'Old lamp'], ['Robin']]);
    const [robin] = plan.things;
    closed.push(...at.filter((m) => eyesAtTime(robin.eyes, plan.assets[robin.asset].eyes, m.at, { seed: seedOf(robin.id) })[0].lid > 0));
  }
  assert.deepEqual(closed, []);

  // Drawn for real, and what a yes is good for.
  const id = await video([who.robin]);
  await film(id);
  await sayYes(id);
  const edit = (how) => change(id, (c) => how(c, c.things[0]));
  let p = await edit(glance(1));
  assert.ok(!hasYes(p, p.scenes[0]), 'the face with the look to the side was not seen yet');
  const { asks: [ask] } = await film(id);
  assert.deepEqual(ask.result.more.map((m) => [m.shows, m.looks]), [[[], ['Robin']]]);
  assert.match(ask.pieces.find((x) => x.name === 'Robin').says.join(' '), /its eyes look somewhere else than in your file/);
  const [usual, aside] = await Promise.all([ask.result.url, ask.result.more[0].url].map(fetched));
  assert.ok(aside.length > 500 && !aside.equals(usual), 'it is another picture');
  assert.equal((await answer(id, ask.id, { answer: 'yes' })).status, 200);
  await rests(id);
  p = await edit(glance(2.4, 'left', 2));
  assert.ok(hasYes(p, p.scenes[0]), 'when it happens and how long is only a movement');
  p = await edit((c) => { c.you = does({ what: 'wait', seconds: 2 }); });
  assert.ok(hasYes(p, p.scenes[0]), 'and the face as it is in the file was seen as well');
  assert.equal(currentLook(p, p.scenes[0]), null, 'but its pictures show something that is not in the scene any more');
});

test('in a film with a plan, a scene that only goes on from one with a yes isn\'t asked about beforehand, and what is seen for the first time is', { skip: noBrowser }, async () => {
  const { onwardFrom } = await import('../public/composite/onward.js');
  const { compositeKey } = await import('../src/composite/film.js');
  const { say } = await import('../src/review.js');
  const { addVersion, mediaDir } = await import('../src/shot-files.js');
  const id = await video([who.robin, who.lamp]);
  const p = getProject(id);
  const [robin, lamp] = p.scenes[0].composite.things;
  p.direction = { id: 'stranded', driver: robin.asset };
  // The lamp stands far out at the side. It is there from the beginning, but nobody sees it before they turn their head.
  lamp.keys = [{ t: 0, side: 9, far: 5 }];
  const plays = (scene, ...all) => Object.assign(scene.composite, { seconds: 4, camera: { kind: 'you' }, you: { ...scene.composite.you, ...does(...all) } });
  plays(p.scenes[0], { what: 'wait', seconds: 1 });
  const next = (...all) => { const last = p.scenes.at(-1); const scene = { ...structuredClone(last), id: crypto.randomUUID(), title: `Scene ${p.scenes.length + 1}`, composite: onwardFrom(p, last.composite) }; plays(scene, ...all); p.scenes.push(scene); };
  // Somebody has seen a finished scene and says yes to it. In here that is a file with nothing in it.
  const kept = (n) => {
    const scene = p.scenes[n - 1];
    const file = `clip-${n}.mp4`;
    fs.mkdirSync(mediaDir(id), { recursive: true });
    fs.writeFileSync(path.join(mediaDir(id), file), 'made');
    addVersion(p, scene.id, 'clip', { key: compositeKey(p, scene), drawn: drawnKey(p, scene), file, seconds: 4, settings: structuredClone(scene.composite) });
    say(p, scene, { state: 'kept' });
  };
  const asks = (n, edit = () => {}) => { const q = structuredClone(p); const scene = q.scenes[n - 1]; edit(scene.composite.things, scene, q); return !hasYes(q, scene); };
  next({ what: 'wait', seconds: 1 });
  assert.deepEqual([asks(1), asks(2)], [true, true], 'nobody has seen the scene before it yet');
  kept(1);
  assert.equal(asks(2), false, 'it begins with the picture on which that one ended, and everybody in it was seen there');
  // The version of the app that has put it together ended the scene before a little differently.
  const begins = (start) => (things, scene) => Object.assign(scene.composite.you.start, start);
  const { yaw = 0, pitch = 0 } = p.scenes[1].composite.you.start;
  assert.equal(asks(2, begins({ yaw: yaw + 0.2, pitch: pitch - 0.1, used: 0.4 })), false, 'nobody sees that');
  assert.equal(asks(2, begins({ yaw: yaw + 4 })), true, 'one looks elsewhere all at once');
  assert.deepEqual([0.01, 0.2].map((by) => asks(2, ([x]) => { x.keys[0].side += by; })), [false, true], 'one centimetre to the side, and twenty');
  assert.equal(asks(2, (things, scene, q) => { delete q.direction; }), true, 'without a plan nobody looks at every scene, so each one is asked about');
  assert.equal(asks(2, (things, scene, q) => { q.review[q.scenes[0].id].state = 'wrong'; }), true, 'the yes to the one before was taken back');
  assert.equal(asks(2, ([x]) => { x.tall *= 1.1; }), true, 'somebody is larger all at once');
  assert.equal(asks(2, (things, scene) => { scene.composite.light = { ...scene.composite.light, much: 0.2 }; }), true, 'the light is another one');
  assert.equal(asks(2, (things, scene, q) => { q.kit[robin.asset].made = { file: 'in-another-style.png' }; }), true, 'the drawing itself is another one, in the scene before too');
  const aside = ([x]) => { x.eyes = { keys: [{ t: 1, x: 1, y: 0 }, { t: 2 }] }; };
  assert.equal(asks(2, aside), true, 'the eyes have not looked elsewhere before');
  assert.equal(asks(2, (things, scene) => plays(scene, { what: 'look', to: lamp.id, seconds: 2 })), true, 'the lamp is seen for the first time');
  // What was seen in a scene with a yes is known from then on, a look to the side too.
  aside(p.scenes[1].composite.things);
  kept(2);
  next({ what: 'wait', seconds: 1 });
  assert.deepEqual([asks(3), asks(3, aside)], [false, false]);
  plays(p.scenes[2], { what: 'look', to: lamp.id, seconds: 2 });
  assert.equal(asks(3), true);
  kept(3);
  next({ what: 'wait', seconds: 1 });
  assert.equal(asks(4), false);
  // Somebody who was only a small spot far away has not really been seen yet.
  const [first] = p.scenes;
  const all = p.scenes.splice(1);
  first.composite.things[1].keys = [{ t: 0, side: 0.6, far: 9 }];
  kept(1);
  next({ what: 'wait', seconds: 1 });
  assert.equal(asks(2), false, 'it stays as far away as it was');
  plays(p.scenes[1], { what: 'walk', to: lamp.id }).seconds = 9;
  assert.equal(asks(2), true, 'here one gets close to it');
  assert.deepEqual(momentsOf(planOf(p, p.scenes[1].composite)).moments.at(-1).shows, ['Old lamp'], 'and that is what the question shows');
  Object.assign(first.composite.things[1], all[0].composite.things[1], { keys: [{ t: 0, side: 9, far: 5 }] });
  p.scenes.splice(1, 1, ...all);
  kept(1);
  saveProject(p);
  await runFor(id, { kind: 'pictures' });
  assert.deepEqual([asksOf(getProject(id)).length, looksIn(id), getProject(id).waiting ?? null], [0, 0, null], 'so nothing is drawn for a question, and nothing waits');

  // Three scenes are finished, and only now they mark the pupils a little better. What is finished stays, so nobody is asked about any of it again, not even about the
  // opening picture. Only the next one is shown with them.
  const marked = getProject(id);
  marked.kit[robin.asset].eyes[0].x += 0.01;
  saveProject(marked);
  const now = () => getProject(id);
  const files = () => now().scenes.map((s) => currentClip(now(), s)?.file ?? null);
  assert.deepEqual([files(), stepsOf(now()).opening], [['clip-1.mp4', 'clip-2.mp4', 'clip-3.mp4', null], true]);
  // The versions of the AI Lab are drawn anew, a finished scene too. So they are shown with the new pupils before that, and nobody is asked as long as nothing is new.
  const needsNoYes = (film) => { const copy = copyOf(oneScene(film, film.scenes[1].id), { title: 'A version' }); deleteProject(copy.id); return isVersion(copy); };
  assert.deepEqual([needsNoYes(p), needsNoYes(now())], [true, false]);
  await runFor(id, { kind: 'pictures' });
  assert.deepEqual([asksOf(now()).map((a) => a.name), files().slice(0, 3)], [['Scene 4'], ['clip-1.mp4', 'clip-2.mp4', 'clip-3.mp4']]);
  await sayYes(id);
  // Whoever wants a finished one made once more sees it with the new pupils first.
  const asked = structuredClone(now());
  await runFor(id, { kind: 'clip', sceneId: now().scenes[1].id });
  assert.deepEqual(asksOf(now()).map((a) => a.name), ['Scene 2']);
  // And when the one with the new pupils is finished too, the scene after it only goes on, as before.
  Object.assign(p, asked);
  kept(4);
  next({ what: 'wait', seconds: 1 });
  assert.equal(asks(5), false);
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
