// The clean picture of somebody or of a place, which every scene copies: one thing in it is changed and the rest of it stays, and the picture from
// before can be taken back. Then the scenes that were painted from it count again.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
const tools = fakeTools(dir, 'no');
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { getProject } = await import('../src/storage.js');
const { changeAsset, cleanPicture, copyAssets, earlierLooks, setRedrawn, setWritten, sheetLook, takeEarlier } = await import('../src/assets.js');
const { addLooks, changeLooks } = await import('../src/writer.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); comfy.close(); });
const base = `http://127.0.0.1:${server.address().port}`;
const call = async (method, url, body) => { const res = await fetch(`${base}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: res.status, body: await res.json() }; };
async function finished(id) {
  for (;;) {
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) { assert.equal(run.status, 'done', run.error); return (await call('GET', `/api/projects/${id}`)).body; }
    await new Promise((r) => setTimeout(r, 40));
  }
}
const does = async (id, body) => { const { status, body: said } = await call('POST', `/api/projects/${id}/runs`, body); assert.equal(status, 202, said.error); return finished(id); };

const LOOKS = 'a tiny green snail with a cracked yellow shell and a blue headband';
const SNAIL = {
  title: 'The Last Runner', who: [`Otto = ${LOOKS}`],
  plan: { Want: 'to cross one finish line, just once', Obstacle: 'a broom man rolls up the finish line', Worse: 'he crashes into the prizes and wears the gold cup', Turn: 'the crowd chases its cup, so the race goes on', End: 'he crosses the line backwards' },
  places: [{ name: 'the finish line', looks: 'a grassy hill with a white line across the path, two wooden posts and orange evening light' }],
  shots: ['Nobody had told Otto that the race ended four hours ago.', 'But the broom man is already rolling up the finish line.', 'So Otto lets go, crashes into the prizes and wears the cup.', 'Otto crosses it first, backwards, and the winner calls it a tie.']
    .map((line, n) => ({ line, picture: `Otto sits on the hill, view ${n}.`, motion: `Otto stretches his neck, ${n}.`, scene: { who: ['Otto'], things: [], size: ['wide', 'close', 'medium', 'wide'][n] }, say: 'calm' })),
};
const shown = (p) => p.review.scenes.map((s) => s.picture);
const otto = (p) => p.review.scenes[0].like.find((l) => l.name === 'Otto');
const place = (p) => p.review.scenes[0].like.find((l) => l.kind === 'place');
const mediaOf = (id) => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'media');
const bytes = (id, url) => fs.readFileSync(path.join(mediaOf(id), url.split('/').at(-1)));
const pixels = (id, url) => spawnSync('ffmpeg', ['-loglevel', 'error', '-i', path.join(mediaOf(id), url.split('/').at(-1)), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 2 ** 27 }).stdout;

test('one thing in the clean picture of somebody is changed, and the one before can be taken back', async () => {
  tools.setAnswer(JSON.stringify(SNAIL));
  const { id } = (await call('POST', '/api/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, then: 'pictures' })).body;
  let p = await finished(id);
  const before = shown(p);
  const old = otto(p);
  assert.ok(before.every(Boolean) && old.change && place(p).change);
  assert.deepEqual([old.earlier, place(p).earlier], [[], []]);

  // By words. The free writer says how it looks then, and the same goes into the words that stand in every scene.
  tools.setAnswer('Order: The snail has a smooth red shell.\n{"looks": "a tiny green snail with a smooth red shell and a blue headband"}');
  comfy.log.length = 0;
  comfy.uploads.clear();
  p = await does(id, { kind: 'sheet', sceneId: old.id, instruction: 'his shell should be red and smooth' });
  assert.equal(comfy.log.length, 1, 'only the clean picture');
  const { prompt } = Object.values(comfy.log[0]).find((n) => n.inputs.prompt).inputs;
  assert.match(prompt, /^Image 1 is a frame of a film\. Keep the whole picture exactly as it is: .* Change only one thing in it: The snail has a smooth red shell\./);
  // Tried with the real model: a cat of clay whose cap was changed came back with fur, until its look was said once more.
  assert.ok(prompt.includes(` The snail has a smooth red shell. ${sheetLook(old, p.options)} `), prompt);
  const [copied, ...more] = Object.values(comfy.log[0]).filter((n) => n.class_type === 'LoadImage');
  assert.equal(more.length, 0);
  assert.ok(fs.readFileSync(path.join(dir, `up-${copied.inputs.image}`)).subarray(0, bytes(id, old.url).length).equals(bytes(id, old.url)), 'it is made from the picture itself');
  const asset = () => getProject(id).assets.find((a) => a.name === 'Otto');
  assert.equal(asset().description, 'a tiny green snail with a smooth red shell and a blue headband');
  assert.ok(otto(p).url !== old.url);
  assert.deepEqual(otto(p).earlier, [old.url]);
  assert.deepEqual(shown(p), [null, null, null, null], 'every scene copies him, so all of them are painted again');

  // The one before comes back with its words, and what was painted from it counts again.
  p = (await call('POST', `/api/projects/${id}/assets/${old.id}/earlier`, { file: old.url.split('/').at(-1) })).body;
  assert.equal(asset().description, LOOKS);
  assert.deepEqual([otto(p).url, otto(p).earlier.length], [old.url, 1]);
  assert.deepEqual(shown(p), before);
  assert.equal((await call('POST', `/api/projects/${id}/assets/${old.id}/earlier`, { file: 'never.png' })).status, 404);

  // Drawn over: only that spot is another one, and its words stay.
  const home = place(p);
  const { description } = getProject(id).assets.find((a) => a.kind === 'place');
  const spots = [0.1, 0.13, 0.16, 0.19].map((x) => [x, 0.15, 0.04]);
  p = await does(id, { kind: 'sheet', sceneId: home.id, spots });
  const [was, is] = [pixels(id, home.url), pixels(id, place(p).url)];
  assert.equal(is.length, was.length);
  assert.ok(is.subarray(is.length / 2).equals(was.subarray(was.length / 2)) && !is.equals(was), 'the lower half was not touched');
  assert.deepEqual(place(p).earlier, [home.url]);
  assert.equal(getProject(id).assets.find((a) => a.kind === 'place').description, description);
  assert.ok(!fs.readdirSync(mediaOf(id)).some((f) => /^(raw|covered)-/.test(f)), 'nothing is left over');
  const all = []; for (let y = 0; y <= 1; y += 0.03) for (let x = 0; x <= 1; x += 0.05) all.push([x, y, 0.05]);
  assert.match((await call('POST', `/api/projects/${id}/runs`, { kind: 'sheet', sceneId: home.id, spots: all })).body.error, /Draw over a smaller part/);

  // Somebody's own picture takes its place, and the painted one can still be taken back.
  const own = path.join(dir, 'own.png');
  spawnSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'color=blue:s=672x1248', '-frames:v', '1', own]);
  p = await (await fetch(`${base}/api/projects/${id}/assets/${home.id}/picture`, { method: 'POST', headers: { 'content-type': 'image/png' }, body: fs.readFileSync(own) })).json();
  assert.equal(place(p).change, undefined, 'the app paints nothing into somebody\'s own picture');
  assert.equal(place(p).earlier.length, 2);
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'sheet', sceneId: home.id, instruction: 'greener' })).status, 400);
  p = (await call('POST', `/api/projects/${id}/assets/${home.id}/earlier`, { file: home.url.split('/').at(-1) })).body;
  assert.deepEqual([place(p).url, place(p).written, place(p).change], [home.url, true, true]);
  assert.deepEqual(shown(p), before);
});

test('what was there before stays, but not for ever', () => {
  const project = { id: '11111111-2222-4333-8444-555555555561', story: {}, options: { look: 'cartoon' } };
  const media = mediaOf(project.id);
  fs.mkdirSync(media, { recursive: true });
  const paint = (id, file, looks) => { fs.writeFileSync(path.join(media, file), file); setRedrawn(project, id, file, project.options, looks); };
  setWritten(project, [{ kind: 'character', name: 'Carl', description: 'a fat snowman with a red scarf' }]);
  const [carl] = project.assets;
  assert.equal(cleanPicture(carl, project.options), null);
  paint(carl.id, '1.png');
  for (let n = 2; n <= 7; n += 1) paint(carl.id, `${n}.png`, `a fat snowman with ${n} red scarves`);
  assert.deepEqual([cleanPicture(carl, project.options), earlierLooks(carl, project.options).map((e) => e.file)], ['7.png', ['6.png', '5.png', '4.png', '3.png']]);
  assert.deepEqual(fs.readdirSync(media).sort(), ['3.png', '4.png', '5.png', '6.png', '7.png']);
  // Other words by hand: he is painted anew from them, and the one before is kept once.
  changeAsset(project, carl.id, { description: 'a thin snowman' });
  changeAsset(project, carl.id, { description: 'a very thin snowman' });
  assert.deepEqual([cleanPicture(carl, project.options), earlierLooks(carl, project.options).map((e) => e.file)], [null, ['7.png', '6.png', '5.png', '4.png']]);
  paint(carl.id, '8.png');
  assert.deepEqual([carl.description, earlierLooks(carl, project.options).map((e) => e.file)], ['a very thin snowman', ['7.png', '6.png', '5.png', '4.png']]);
  takeEarlier(project, carl.id, '5.png');
  assert.deepEqual([carl.description, cleanPicture(carl, project.options), earlierLooks(carl, project.options).map((e) => e.file)], ['a fat snowman with 5 red scarves', '5.png', ['8.png', '7.png', '6.png', '4.png']]);
  // In another look of the video none of them fits.
  assert.deepEqual([cleanPicture(carl, { look: 'film' }), earlierLooks(carl, { look: 'film' })], [null, []]);
  // Another video takes nothing of that along, and a new story leaves nothing of it behind.
  assert.deepEqual(copyAssets([{ id: 'a', kind: 'character', name: 'Rex', description: 'a dog', earlier: [{ made: { file: '4.png', key: '' } }] }], media, media), [{ id: 'a', kind: 'character', name: 'Rex', description: 'a dog' }]);
  setWritten(project, [{ kind: 'character', name: 'Mia', description: 'a cat' }]);
  assert.deepEqual(fs.readdirSync(media), []);
});

test('words that somebody changes by hand are changed in the picture from before, as long as it is still the same one', async () => {
  tools.setAnswer(JSON.stringify(SNAIL));
  const { id } = (await call('POST', '/api/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, then: 'pictures' })).body;
  let old = await finished(id);
  let shown = old.review.scenes.map((s) => s.picture);
  old = otto(old);
  const first = async (description) => {
    const changed = await call('PUT', `/api/projects/${id}/assets/${old.id}`, { description });
    assert.equal(changed.status, 200);
    // Until they are painted anew, the row of all scenes shows the ones from before.
    if (shown) assert.deepEqual(changed.body.review.scenes.map((s) => [s.picture, s.was]), shown.map((was) => [null, was]));
    shown = null;
    comfy.log.length = 0;
    comfy.uploads.clear();
    const p = await does(id, { kind: 'pictures' });
    assert.equal(comfy.log.length, 5, 'he comes first, and then the four scenes');
    const nodes = Object.values(comfy.log[0]);
    return { p, prompt: nodes.find((n) => n.inputs.prompt).inputs.prompt, copies: nodes.filter((n) => n.class_type === 'LoadImage').length };
  };
  const green = await first('a tiny green snail with a cracked yellow shell and a green scarf');
  assert.match(green.prompt, /^Image 1 is a frame of a film\. Keep the whole picture .* Change only one thing in it: The tiny green snail is a tiny green snail with a cracked yellow shell and a green scarf\./);
  assert.deepEqual([green.copies, otto(green.p).earlier], [1, [old.url]]);
  const dog = await first('a big brown dog with a green scarf');
  assert.doesNotMatch(dog.prompt, /Image 1|snail/);
  assert.deepEqual([dog.copies, otto(dog.p).earlier.length], [0, 2]);
});

test('when two scenes have the same thing against somebody, what was written about it is changed in the clean picture that both copy', async () => {
  tools.setAnswer(JSON.stringify(SNAIL));
  const { id } = (await call('POST', '/api/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, then: 'pictures' })).body;
  let p = await finished(id);
  const old = otto(p);
  const note = 'he should have a red cap';
  for (const n of [0, 2]) {
    const said = await call('POST', `/api/projects/${id}/review`, { sceneId: p.scenes[n].id, state: 'wrong', mistakes: ['look'], note });
    assert.equal(said.status, 200, said.body.error);
  }
  tools.setAnswer('Order: The snail wears a red cap.\n{"looks": "a tiny green snail with a cracked yellow shell and a red cap", "visual": "Otto sits on the hill with a red cap."}');
  comfy.log.length = 0;
  p = await does(id, { kind: 'fix' });
  const orders = comfy.log.map((job) => Object.values(job).find((n) => n.inputs.prompt).inputs.prompt);
  assert.match(orders[0], /^Image 1 is a frame of a film\. .* Change only one thing in it: The snail wears a red cap\./);
  assert.equal(orders.filter((o) => /Change only one thing/.test(o)).length, 1, 'the scenes copy it, so they are painted anew');
  assert.equal(getProject(id).assets.find((a) => a.name === 'Otto').description, 'a tiny green snail with a cracked yellow shell and a red cap');
  assert.deepEqual([otto(p).earlier, p.review.scenes[0].state, getProject(id).review[p.scenes[0].id].cause.step], [[old.url], 'again', 'sheet']);
});

test('the words for how somebody looks keep who it is', async () => {
  const free = (answer) => ({ there: true, ask: async () => answer });
  const old = 'a thin old man with a full white beard and round glasses';
  const change = (answer, wish = 'light stubble, not a full beard.') => changeLooks(old, wish, () => {}, free(answer));
  assert.equal(await change('{"looks": "a thin old man with light white stubble and round glasses"}'), 'a thin old man with light white stubble and round glasses');
  for (const bad of ['no idea', '{"looks": "He has light stubble."}', '{"looks": "stubble"}']) assert.equal(await change(bad), 'a thin old man with a full white beard and round glasses, light stubble, not a full beard', bad);
  assert.equal(await change('{"looks": "a thin old woman with round glasses"}', 'should be a woman'), 'a thin old woman with round glasses');
  assert.equal(addLooks('A long hall. ', 'a red carpet.'), 'A long hall, a red carpet.');
});
