// Nothing that somebody brought into a planned video, a video about their picture, a scene of the scene editor or a gaming film is drawn again, or filmed,
// before they have seen it beside their originals and said yes. The models are stand-ins that write down what they were asked for.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools, shotsAnswer } from './fake-ai.js';

const dir = sandbox();
const tools = fakeTools(dir, shotsAnswer(3));
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { currentClip, currentPicture, keyOfPicture } = await import('../src/media.js');
const { getProject, saveProject } = await import('../src/storage.js');
const { listRuns, stopRun } = await import('../src/runs.js');
const { copyOf } = await import('../src/lab/copies.js');
const { consistency } = await import('../src/production/index.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); comfy.close(); });

async function call(method, url, body, type) {
  const res = await fetch(base + url, { method, headers: { 'content-type': type || 'application/json' }, body: type ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
async function ok(...args) { const { status, body } = await call(...args); assert.ok(status < 300, body?.error); return body; }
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
// They answer, and somebody presses Stop, or closes the app, while the picture is painted once more.
const until = async (is) => { for (let i = 0; i < 600 && !is(); i += 1) await new Promise((r) => { setTimeout(r, 25); }); assert.ok(is()); };
async function stopped(id, ask, said) {
  const [from, usual] = [comfy.log.length, comfy.delay];
  comfy.delay = 5000;
  try {
    await ok('POST', `/api/projects/${id}/approval/${ask}`, said);
    await until(() => comfy.log.length > from);
    stopRun(id);
    await until(() => listRuns().find((r) => r.projectId === id)?.status === 'stopped');
  } finally { comfy.delay = usual; }
  return ok('GET', `/api/projects/${id}`);
}
const colour = (name, size = '300x400') => { const file = path.join(dir, `${name}-${size}.png`); if (!fs.existsSync(file)) assert.equal(spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=${name}:s=${size}`, '-frames:v', '1', file]).status, 0); return fs.readFileSync(file); };
const told = (graph) => { const { inputs } = Object.values(graph).find((n) => n.inputs.prompt); return inputs; };
const isClip = (graph) => /LTX|Video/i.test(JSON.stringify(Object.values(graph).map((n) => n.class_type)));
const asked = (from) => comfy.log.slice(from);
const media = (id, file) => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'media', file);

// Three scenes about Fern in her garden, already written.
async function planned({ look = 'cartoon', mode = 'cartoon' } = {}) {
  const { id } = await ok('POST', '/api/projects', { idea: 'Fern waters the garden', mode, setup: { seconds: 15 }, options: { look }, wait: true });
  const p = getProject(id);
  p.options.look = look;
  p.scenes = ['Fern stands in the garden with a watering can.', 'Fern bends down to a red flower in the garden.', 'An empty road in the rain.'].map((visual, i) => ({ id: `scene-${i}-${id}`, title: `Scene ${i + 1}`, visual, motion: 'The camera moves a little.', narration: '', durationSec: 5 }));
  saveProject(p);
  return id;
}
const bring = async (id, name, what = {}) => (await ok('POST', `/api/projects/${id}/assets?${new URLSearchParams({ kind: 'character', name, ...what })}`, colour(what.colour ?? 'red'), 'image/png')).assets.at(-1);

test('a picture that may show somebody real is not touched before its owner has chosen how it may be used', async () => {
  const id = await planned();
  const fern = await bring(id, 'Fern');
  assert.equal(fern.person, true, 'nobody could check it here, so it counts as a person');
  // It is asked right away, before anything runs.
  let p = await ok('GET', `/api/projects/${id}`);
  assert.deepEqual(p.asks.map((a) => [a.about, a.asset, a.result, a.choices]), [['way', fern.id, null, ['preserve', 'adapt', 'create']]]);
  assert.equal(p.asks[0].originals[0].url, fern.url);
  assert.ok(!JSON.stringify(p.asks).includes(process.env.NOSTALGIA_DATA_DIR));
  const from = comfy.log.length;
  p = await work(id, { kind: 'pictures' });
  assert.equal(comfy.log.length, from, 'nothing was drawn at all');
  assert.deepEqual(p.waiting, { kind: 'pictures', tries: 1, for: 'yes' });
  assert.equal((await call('POST', `/api/projects/${id}/approval/${p.asks[0].id}`, { answer: 'yes' })).status, 400, 'a yes says nothing here');

  // Preserve: she is drawn. Every scene gets her very picture, and nothing is redrawn. It goes on by itself.
  p = await answer(id, p.asks[0].id, { answer: 'preserve' });
  const jobs = asked(from).map(told);
  assert.equal(jobs.length, 3, 'only the three scenes');
  assert.ok(jobs.every((j) => !/^Turn the person/.test(j.prompt)));
  const [first, second, last] = p.scenes.map((s) => currentPicture(getProject(id), s));
  assert.deepEqual([first.made.from, last.made.from.includes(fern.file)], [[fern.file], false]);
  assert.deepEqual(second.made.from, [fern.file], 'the first scene shows her too, and beside her own picture the AI would paint her twice');
  assert.match(jobs[0].prompt, /Image 1 shows Fern\. In the new picture Fern looks exactly as in image 1, made in exactly the same style as there/);
  // Both scenes with her stand beside her picture now, and the empty road does not have to.
  assert.deepEqual(p.asks.map((a) => [a.about, a.scene, a.made, a.originals.map((o) => o.url), a.words === null]), [0, 1].map((i) => ['look', p.scenes[i].id, 'generated', [fern.url], false]));
});

test('nothing of theirs is filmed before their yes, and a yes to all of them films it', async () => {
  const id = await planned();
  await bring(id, 'Fern');
  let from = comfy.log.length;
  let p = await answer(id, (await ok('GET', `/api/projects/${id}`)).asks[0].id, { answer: 'preserve' });
  assert.equal(comfy.log.length, from, 'nothing waited, so nothing starts');
  p = await work(id, { kind: 'video' });
  assert.deepEqual([asked(from).length, asked(from).some(isClip), p.exports.length], [3, false, 0], 'all pictures are there, and no clip');
  assert.deepEqual([p.asks.length, p.waiting], [2, { kind: 'video', tries: 1, for: 'yes' }]);
  const seen = p.scenes.map((s) => currentPicture(getProject(id), s).file);
  // One of them once more, one with a wish: first these are painted, and then they are asked about again.
  from = comfy.log.length;
  p = await answer(id, p.asks[0].id, { answer: 'again' });
  assert.equal(comfy.log.length, from, 'the other question is still open');
  p = await answer(id, p.asks[0].id, { answer: 'change', note: 'her hat is green' });
  assert.deepEqual([asked(from).length, asked(from).some(isClip), p.waiting?.kind, p.ordered], [2, false, 'video', 0]);
  assert.match(told(asked(from)[1]).prompt, /her hat is green/i);
  assert.deepEqual(p.asks.map((a) => [a.before.said, a.before.note]), [['again', undefined], ['change', 'her hat is green']]);
  assert.ok(p.asks[0].before.url.endsWith(seen[0]));
  from = comfy.log.length;
  p = await answer(id, 'all', {});
  assert.deepEqual([p.asks, p.waiting, p.exports.length], [[], undefined, 1], 'the last yes makes the video');
  assert.equal(asked(from).filter(isClip).length, 3);
  assert.ok(p.scenes.every((s) => currentClip(getProject(id), s)));
  // The same video once more asks nothing.
  p = await work(id, { kind: 'video' });
  assert.deepEqual([p.asks, p.waiting], [[], undefined]);
});

test('what is drawn from their picture stands beside it first, and can be changed, made again or refused', async () => {
  const id = await planned();
  const fern = await bring(id, 'Fern');
  let from = comfy.log.length;
  await work(id, { kind: 'pictures' });
  let p = await answer(id, `way-${fern.id}`, { answer: 'adapt' });
  assert.equal(asked(from).length, 1, 'she is drawn once, and no scene yet');
  assert.match(told(asked(from)[0]).prompt, /^Turn the person in image 1 into an original made character/);
  const [ask] = p.asks;
  assert.deepEqual([p.asks.length, ask.id, ask.about, ask.made, ask.originals[0].url, ask.choices], [1, `master-${fern.id}`, 'redraw', 'generated', fern.url, ['yes', 'change', 'again', 'no']]);
  assert.match(ask.words, /^Turn the person in image 1/, 'and what the AI was told');
  assert.deepEqual(p.waiting, { kind: 'pictures', tries: 1, for: 'yes' });

  // Something else in it.
  from = comfy.log.length;
  tools.setAnswer('Order: The figure wears a yellow scarf.\n{"looks": "a yellow scarf"}');
  p = await answer(id, ask.id, { answer: 'change', note: 'The scarf is yellow.' });
  assert.deepEqual([asked(from).length, p.asks.length, p.asks[0].before.note, p.asks[0].before.url], [1, 1, 'The scarf is yellow.', ask.result.url]);
  assert.match(told(asked(from)[0]).prompt, /Keep the whole picture exactly as it is.*scarf/i);
  assert.notEqual(p.asks[0].result.url, ask.result.url);

  // A whole new one.
  from = comfy.log.length;
  p = await answer(id, ask.id, { answer: 'again' });
  assert.match(told(asked(from)[0]).prompt, /^Turn the person in image 1/);
  assert.deepEqual([asked(from).length, p.asks.map((a) => a.id)], [1, [ask.id]]);

  // Not at all: then they choose once more, and nothing is drawn.
  from = comfy.log.length;
  p = await answer(id, ask.id, { answer: 'no' });
  assert.deepEqual([asked(from).length, p.asks.map((a) => a.id)], [0, [`way-${fern.id}`]]);
  p = await answer(id, `way-${fern.id}`, { answer: 'adapt' });
  const approved = p.asks[0].result.url;
  from = comfy.log.length;
  p = await answer(id, ask.id, { answer: 'yes' });
  assert.equal(asked(from).length, 3, 'now the scenes are painted');
  const made = getProject(id).assets[0].made.file;
  assert.ok(approved.endsWith(made), 'every scene copies the one that they said yes to');
  assert.deepEqual(currentPicture(getProject(id), p.scenes[0]).made.from, [made]);
  assert.deepEqual(p.asks.map((a) => a.id), [0, 1].map((i) => `look-${p.scenes[i].id}`), 'and each scene is shown beside the original once more');
  assert.deepEqual(p.asks[0].originals.map((o) => o.url), [approved, fern.url], 'beside the drawing that they said yes to, and beside their own picture');
});

test('their picture can stay out, and then somebody new comes from their words', async () => {
  const id = await planned();
  const fern = await bring(id, 'Fern');
  await work(id, { kind: 'pictures' });
  assert.match((await call('POST', `/api/projects/${id}/approval/way-${fern.id}`, { answer: 'create' })).body.error, /Write what Fern looks like/);
  const from = comfy.log.length;
  const p = await answer(id, `way-${fern.id}`, { answer: 'create', note: 'A round blue owl with a red scarf' });
  assert.match(told(asked(from)[0]).prompt, /^A round blue owl with a red scarf\. This is Fern, one single figure/);
  assert.ok(!told(asked(from)[0]).image, 'without their picture');
  assert.deepEqual([asked(from).length, p.asks[0].id, p.asks[0].choices], [1, `master-${fern.id}`, ['yes', 'change', 'again']]);
  assert.match(p.asks[0].says[0], /from these words: "A round blue owl with a red scarf" Your picture is not used\./);
});

test('a video from before there were questions stays as it is', async () => {
  const id = await planned();
  const fern = await bring(id, 'Fern');
  await work(id, { kind: 'pictures' });
  let p = await answer(id, `way-${fern.id}`, { answer: 'adapt' });
  p = await answer(id, `master-${fern.id}`, { answer: 'yes' });
  p = await answer(id, 'all', {});
  p = await work(id, { kind: 'video' });
  assert.equal(p.exports.length, 1);
  // As it would have been saved by the version before: nobody was asked, and there are no marks.
  const old = getProject(id);
  delete old.approval;
  for (const a of old.assets) { delete a.way; delete a.made.yes; }
  for (const s of old.scenes) old.media[s.id].pictures.find((v) => v.file === old.media[s.id].picture).key = keyOfPicture(old, s);
  saveProject(old);
  const from = comfy.log.length;
  p = await ok('GET', `/api/projects/${id}`);
  assert.deepEqual([p.asks, p.scenes.every((s) => p.shots[s.id].picture)], [[], true], 'its pictures still count, and nothing is asked');
  p = await work(id, { kind: 'video' });
  assert.equal(asked(from).length, 0, 'and nothing is made again');
});

test('their own picture of a place is copied by the scenes, and another way for all places draws it first', async () => {
  const id = await planned();
  const p = getProject(id);
  p.story = { planned: true };
  p.assets = [{ id: 'garden00', kind: 'place', name: 'the garden', description: 'a small garden with a red gate', written: true }];
  for (const s of p.scenes) s.plan = { who: [], things: [], size: 'wide', place: 'the garden' };
  saveProject(p);
  let now = await ok('POST', `/api/projects/${id}/assets/garden00/picture`, colour('green'), 'image/png');
  const mine = now.assets[0].file;
  let from = comfy.log.length;
  now = await work(id, { kind: 'pictures' });
  assert.equal(asked(from).length, 3, 'nothing is drawn first');
  assert.deepEqual(currentPicture(getProject(id), now.scenes[0]).made.from, [mine]);
  assert.match(told(asked(from)[0]).prompt, /^Image 1 shows the place, the garden/);
  assert.deepEqual(now.asks.map((a) => [a.about, a.originals[0].name]), [['look', 'the garden'], ['look', 'the garden']]);
  // Adapt for every place: it is drawn in the style of the video, and they see it before a scene uses it.
  now = await ok('PUT', `/api/projects/${id}/approval/ways`, { all: { place: 'adapt' } });
  assert.deepEqual([now.ways.place, now.ways.character, now.assets[0].how, now.scenes.map((s) => !!now.shots[s.id].picture)], ['adapt', 'preserve', 'adapt', [false, false, true]]);
  from = comfy.log.length;
  now = await work(id, { kind: 'pictures' });
  assert.deepEqual([asked(from).length, now.asks.map((a) => [a.id, a.sort])], [1, [['master-garden00', 'place']]]);
  assert.match(told(asked(from)[0]).prompt, /^Show the place in image 1 again, easy to recognise/);
  now = await answer(id, 'master-garden00', { answer: 'yes' });
  const drawn = getProject(id).assets[0].made.file;
  assert.deepEqual(currentPicture(getProject(id), now.scenes[0]).made.from, [drawn]);
  // The keeper of characters and places and the review show the one that the scenes copy, also after somebody has gone back to their own.
  const shown = (p) => [consistency.output(getProject(id)).find((a) => a.id === 'garden00').picture, path.basename(p.review.scenes[0].like[0].url)];
  assert.deepEqual(shown(now), [drawn, drawn]);
  assert.deepEqual(shown(await ok('PUT', `/api/projects/${id}/approval/ways`, { of: 'garden00', way: 'preserve' })), [mine, mine]);
  assert.equal((await call('PUT', `/api/projects/${id}/approval/ways`, { all: { place: 'melt' } })).status, 400);
});

test('what they wanted to be different is still known after the work was stopped, and what they did not want is used by no scene', async () => {
  const id = await planned();
  const fern = await bring(id, 'Fern');
  await work(id, { kind: 'pictures' });
  let p = await answer(id, `way-${fern.id}`, { answer: 'adapt' });
  const [{ id: ask, result }] = p.asks;
  tools.setAnswer('Order: The dress is blue.\n{"looks": "a blue dress"}');
  p = await stopped(id, ask, { answer: 'change', note: 'The dress is blue.' });
  assert.deepEqual([p.asks, p.ordered, p.waiting?.kind], [[], 1, 'pictures'], 'the wish is not lost, and nothing is asked in the meantime');

  // Whichever button they press then: it is drawn as they wanted it first, and the scenes wait for their yes to that.
  let from = comfy.log.length;
  p = await work(id, { kind: 'pictures' });
  assert.deepEqual([asked(from).length, p.asks.map((a) => a.id), p.ordered], [1, [ask], 0]);
  assert.deepEqual([p.asks[0].before.note, p.asks[0].result.url === result.url], ['The dress is blue.', false]);
  assert.ok(p.scenes.every((s) => !currentPicture(getProject(id), s)));

  // The same with the button that is there for it. When nothing is left to draw again, it says so.
  p = await stopped(id, ask, { answer: 'again' });
  assert.equal(p.ordered, 1);
  from = comfy.log.length;
  p = await work(id, { kind: 'redo' });
  assert.deepEqual([asked(from).length, p.asks.map((a) => a.id), p.ordered], [1, [ask], 0]);
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'redo' })).status, 409);

  // They take back an earlier one themselves instead. That is the newest word about it, so nothing is drawn for what they wanted before.
  const wanted = getProject(id).assets[0].made.file;
  await stopped(id, ask, { answer: 'change', note: 'The dress is green.' });
  p = await ok('POST', `/api/projects/${id}/assets/${fern.id}/earlier`, { file: getProject(id).assets[0].earlier[0].made.file });
  assert.deepEqual([p.ordered, p.asks], [0, []]);
  p = await ok('POST', `/api/projects/${id}/assets/${fern.id}/earlier`, { file: wanted });
  assert.deepEqual([p.ordered, p.asks], [0, []]);
  const made = getProject(id);
  made.assets[0].made.asks = true; // as it was before they looked at it
  delete made.approval.orders;
  saveProject(made);
  // The versions of an experiment begin with what they said yes to, and here something is still missing.
  await stopped(id, ask, { answer: 'again' });
  assert.equal(copyOf(getProject(id), { title: 'Another first line' }).approval.base, false);
  // Whoever chooses that their own picture stays wants no other one any more.
  await ok('PUT', `/api/projects/${id}/approval/ways`, { of: fern.id, way: 'preserve' });
  from = comfy.log.length;
  p = await work(id, { kind: 'pictures' });
  assert.deepEqual([asked(from).length, p.ordered, p.asks.map((a) => a.about)], [3, 0, ['look', 'look']]);
  assert.deepEqual(currentPicture(getProject(id), p.scenes[0]).made.from, [getProject(id).assets[0].file]);
  // A video that is about no picture of theirs has nothing to draw first, whoever asks for it.
  const { status, body } = await call('POST', `/api/projects/${id}/runs`, { kind: 'star' });
  assert.deepEqual([status, body.error], [409, 'This video is not about a picture of yours, so there is nothing to draw first.']);
});

test('a video about their picture asks what happens with it, and shows what was drawn from it', async () => {
  const start = async (look) => {
    const { id } = await ok('POST', '/api/projects', { idea: 'My friend becomes the king of the ducks', sceneCount: 3, options: { kind: 'star', look }, wait: true });
    const p = getProject(id);
    p.scenes = ['STAR sits on a throne of reeds.', 'STAR waves to a hundred ducks.'].map((visual, i) => ({ id: `star-${i}-${id}`, title: `Shot ${i}`, visual, motion: 'The camera moves a little.', narration: '', durationSec: 4 }));
    saveProject(p);
    await ok('POST', `/api/projects/${id}/reference`, colour('red'), 'image/png');
    return id;
  };
  const id = await start('clay');
  let from = comfy.log.length;
  let p = await work(id, { kind: 'video' });
  assert.deepEqual([asked(from).length, p.asks.map((a) => a.id), p.waiting.kind], [0, ['way-star'], 'video']);
  assert.equal(p.asks[0].originals[0].url, p.referenceUrl);
  // What goes into a shot, on its own page: their picture is one piece, and whatever is sent for it belongs to that piece.
  const inShot = async (video) => { const all = await ok('GET', `/api/projects/${video}/approval/scene/${getProject(video).scenes[0].id}`); return all.pieces.map((x) => [x.id ?? null, x.name, x.originals.length, x.sent?.length ?? 0]); };
  assert.deepEqual(await inShot(id), [['star', 'Your picture', 1, 1]]);
  p = await answer(id, 'way-star', { answer: 'adapt' });
  assert.deepEqual([asked(from).length, p.asks.map((a) => a.id)], [1, ['master-star']], 'drawn once, and no shot yet');
  assert.match(told(asked(from)[0]).prompt, /^Turn the person in image 1 into an original made character/);
  await stopped(id, 'master-star', { answer: 'again' });
  from = comfy.log.length;
  p = await work(id, { kind: 'video' });
  assert.deepEqual([asked(from).length, p.asks.map((a) => a.id), p.ordered, p.waiting.kind], [1, ['master-star'], 0, 'video'], 'the shots still wait');
  const drawn = p.asks[0].result.url;
  from = comfy.log.length;
  p = await answer(id, 'master-star', { answer: 'change', note: 'His crown is made of gold.' });
  assert.match(told(asked(from)[0]).prompt, /Keep the whole picture exactly as it is.*His crown is made of gold/);
  assert.deepEqual([p.asks[0].before.url, p.asks[0].before.note], [drawn, 'His crown is made of gold.']);
  from = comfy.log.length;
  p = await answer(id, 'master-star', { answer: 'yes' });
  assert.ok(!fs.existsSync(media(id, path.basename(drawn))), 'the one before is not needed any more');
  assert.deepEqual([asked(from).length, asked(from).some(isClip), p.asks.length], [2, false, 2], 'both shots are painted, and shown before they move');
  p = await answer(id, 'all', {});
  assert.equal(p.exports.length, 1);
  assert.deepEqual(await inShot(id), [['star', 'Your picture', 1, 1]]);

  // Preserve: the shots copy the picture itself, and nobody draws it anew.
  const other = await start('clay');
  await work(other, { kind: 'pictures' });
  from = comfy.log.length;
  p = await answer(other, 'way-star', { answer: 'preserve' });
  assert.equal(asked(from).length, 2);
  assert.deepEqual(currentPicture(getProject(other), p.scenes[0]).made.from, [getProject(other).reference.file]);
  assert.equal(p.options.person, false, 'they have said that nobody real is in it');
  assert.deepEqual(await inShot(other), [['star', 'Your picture', 1, 1]]);
});

const profile = async (type, name, ...colours) => {
  const { id } = await ok('POST', '/api/library', { type, name });
  for (const c of colours) await ok('POST', `/api/library/${id}/pictures`, colour(c), 'image/png');
  return id;
};
test('a picture of the scene editor stands beside the ones from the library before it moves', async () => {
  const moss = await profile('character', 'Moss', 'green', 'blue');
  const { id } = await ok('POST', '/api/projects', { idea: 'My scenes', mode: 'scenes', empty: true, options: { kind: 'scenes' } });
  await ok('PUT', `/api/projects/${id}/uses/${moss}`, {});
  const p = getProject(id);
  Object.assign(p.scenes[0], { visual: 'Moss sits on a bench.', motion: 'Moss looks up.', start: 'words' });
  saveProject(p);
  let from = comfy.log.length;
  let now = await work(id, { kind: 'clip', sceneId: p.scenes[0].id });
  assert.deepEqual([asked(from).length, asked(from).some(isClip), now.waiting], [1, false, { kind: 'clip', sceneId: p.scenes[0].id, tries: 1, for: 'yes' }]);
  assert.deepEqual(now.asks.map((a) => [a.about, a.originals.map((o) => o.name)]), [['look', ['Moss', 'Moss, another side']]]);
  from = comfy.log.length;
  now = await answer(id, now.asks[0].id, { answer: 'yes' });
  assert.deepEqual([asked(from).length, asked(from).every(isClip), now.asks], [1, true, []], 'the yes films just this scene');
  // Another movement films it again, without another question.
  now.scenes[0].motion = 'Moss stands up.';
  await ok('PUT', `/api/projects/${id}`, { scenes: now.scenes });
  from = comfy.log.length;
  now = await work(id, { kind: 'clip', sceneId: p.scenes[0].id });
  assert.deepEqual([asked(from).length, asked(from).every(isClip)], [1, true]);
  // A new picture is a new question.
  now = await work(id, { kind: 'picture', sceneId: p.scenes[0].id });
  assert.deepEqual([now.asks.length, now.waiting], [1, undefined]);
  // They want something else in it, and that is stopped. The one they did not want doesn't move either, also when they press the button that films it.
  const [{ id: ask, result }] = now.asks;
  now = await stopped(id, ask, { answer: 'change', note: 'Moss wears a hat.' });
  assert.deepEqual([now.asks, now.ordered], [[], 1]);
  from = comfy.log.length;
  now = await work(id, { kind: 'clip', sceneId: p.scenes[0].id });
  assert.deepEqual([asked(from).length, asked(from).some(isClip), now.ordered, now.waiting], [1, false, 0, { kind: 'clip', sceneId: p.scenes[0].id, tries: 1, for: 'yes' }]);
  assert.match(told(asked(from)[0]).prompt, /hat/);
  assert.deepEqual([now.asks[0].before.note, now.asks[0].before.url, now.asks[0].result.url === result.url], ['Moss wears a hat.', result.url, false]);
  // What they type at the picture itself afterwards takes the place of it. Painting it once more is all that the button for it does.
  await stopped(id, ask, { answer: 'change', note: 'The bench is red.' });
  from = comfy.log.length;
  now = await work(id, { kind: 'picture', sceneId: p.scenes[0].id, instruction: 'The bench is blue.' });
  assert.deepEqual([asked(from).length, now.ordered, now.asks.length], [1, 0, 1]);
  assert.match(told(asked(from)[0]).prompt, /blue/);
  await stopped(id, ask, { answer: 'again' });
  from = comfy.log.length;
  now = await work(id, { kind: 'picture', sceneId: p.scenes[0].id });
  assert.deepEqual([asked(from).length, now.ordered, now.asks.length], [1, 0, 1]);
});

test('something of theirs that can not be used stops the scene and says why', async () => {
  const id = await planned({ look: 'real', mode: 'cinematic' });
  const p = getProject(id);
  p.assets = ['Fern', 'Robin', 'Ash', 'Hazel', 'Rowan'].map((name, i) => { fs.mkdirSync(path.dirname(media(id, 'x')), { recursive: true }); fs.writeFileSync(media(id, `own-${i}.png`), colour('red')); return { id: `own0000${i}`, kind: 'character', name, description: '', file: `own-${i}.png`, person: false }; });
  p.scenes[0].visual = 'Fern, Robin, Ash, Hazel and Rowan stand in the garden.';
  saveProject(p);
  let from = comfy.log.length;
  let now = await work(id, { kind: 'picture', sceneId: p.scenes[0].id });
  assert.equal(asked(from).length, 0);
  assert.deepEqual(now.asks.map((a) => [a.about, a.originals.map((o) => o.name), a.choices]), [['left', ['Rowan'], ['yes', 'no']]]);
  assert.match(now.asks[0].says[0], /^Rowan can't be used in this scene\. The AI engine takes only four pictures at once/);
  now = await answer(id, now.asks[0].id, { answer: 'yes' });
  assert.deepEqual([asked(from).length, now.asks.map((a) => a.about)], [1, ['look']], 'painted without Rowan, because they know');
  // Asked once about the same ones.
  from = comfy.log.length;
  await work(id, { kind: 'picture', sceneId: p.scenes[0].id });
  assert.equal(asked(from).length, 1);
});
