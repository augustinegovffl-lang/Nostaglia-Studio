// The production modes: separate settings, what is added to one video, and saved presets and categories.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { agree, sandbox } from './helpers.js';
import { fakeComfy, fakeTools, shotsAnswer } from './fake-ai.js';

const dir = sandbox();
const tools = fakeTools(dir, shotsAnswer(6));
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { MODES, planShots, startIn, writerBrief } = await import('../src/modes.js');
const { writerPrompt } = await import('../src/writer.js');
const { changeAsset, referencesFor, assetsKey } = await import('../src/assets.js');
const { LOOKS } = await import('../src/storyboard.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); comfy.close(); });

async function call(method, url, body, type) {
  const res = await fetch(base + url, { method, headers: { 'content-type': type || 'application/json' }, body: type ? body : body && JSON.stringify(body) });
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
const get = async (id) => (await call('GET', `/api/projects/${id}`)).body;
const modeIn = (all, id) => all.modes.find((m) => m.id === id);
const promptOf = (graph) => Object.values(graph).find((n) => n.inputs.prompt).inputs;
const make = (ending, ...args) => {
  const file = path.join(dir, `made-${args.length}-${Date.now()}.${ending}`);
  const { status, stderr } = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args, file], { encoding: 'utf8' });
  assert.equal(status, 0, stderr);
  return fs.readFileSync(file);
};
const picture = make('png', '-f', 'lavfi', '-i', 'color=red:s=300x400', '-frames:v', '1');

test('there are seven modes, and every one starts with a look it knows', async () => {
  const { modes, presets } = (await call('GET', '/api/modes')).body;
  assert.deepEqual(modes.map((m) => m.name), ['In This Town', 'Cinematic Gaming Nostalgia', 'First-Person POV', 'Cartoon Shorts', 'Cinematic Shorts', 'Scene Editor', 'Custom Creation']);
  assert.deepEqual(presets, []);
  for (const m of modes.filter((x) => x.id !== 'town')) {
    assert.ok(m.looks.includes(m.settings.options.look), m.name);
    assert.ok(m.looks.every((l) => !LOOKS[l].film), `${m.name} must not offer the town`);
  }
});

test('no mode is told the rules of another', () => {
  const asked = (id) => { const s = startIn({ mode: id }); return writerPrompt({ idea: 'x', count: 6, ...s.options, brief: writerBrief(s.setup, s.options) }).system; };
  for (const id of ['gaming', 'pov', 'cartoon', 'cinematic', 'custom']) assert.doesNotMatch(asked(id), /in this town/i, id);
  for (const id of ['cartoon', 'cinematic', 'custom']) assert.doesNotMatch(asked(id), /nostalgi|memory|remember(ing)\b/i, id);
  assert.match(asked('gaming'), /Always leave it empty/);
  assert.match(asked('pov'), /nostalgia videos/);
  // A video from before modes is asked for exactly as it always was.
  const old = writerPrompt({ idea: 'x', count: 3, firstPerson: true }).system;
  assert.match(old, /^You write short vertical nostalgia videos\. A video is a row of separate 5 second AI clips\./);
  assert.match(old, /At most 11 words, spoken by an adult remembering/);
  assert.doesNotMatch(old, /What this video needs/);
});

test('the length decides how many shots there are', () => {
  assert.deepEqual(planShots({ seconds: 30 }, { kind: 'memory', pace: 'calm' }), { count: 6, each: 5 });
  assert.deepEqual(planShots({ seconds: 5 }, { kind: 'memory', pace: 'calm' }), { count: 1, each: 5 });
  assert.deepEqual(planShots({ seconds: 30 }, { kind: 'memory', pace: 'quick' }), { count: 8, each: 3.8 });
  assert.equal(planShots({ seconds: 90 }, { kind: 'memory', pace: 'quick' }).count, 23);
});

test('changing a mode changes neither the other modes nor older videos', async () => {
  const before = (await call('GET', '/api/modes')).body;
  const { body: old } = await call('POST', '/api/projects', { idea: 'A lighthouse', mode: 'cinematic', then: 'write' });
  await finished(old.id);
  const { setup, options } = modeIn(before, 'cinematic').settings;
  const after = (await call('PUT', '/api/modes/cinematic', { setup: { ...setup, story: 'Always ends with a storm.', seconds: 10 }, options: { ...options, look: 'super8' } })).body;
  assert.equal(modeIn(after, 'cinematic').settings.setup.seconds, 10);
  for (const m of before.modes.filter((x) => x.id !== 'cinematic')) assert.deepEqual(modeIn(after, m.id), m, m.name);
  const now = await get(old.id);
  assert.deepEqual([now.setup.seconds, now.options.look], [30, 'real']);
  const { body: fresh } = await call('POST', '/api/projects', { idea: 'A lighthouse', mode: 'cinematic', wait: true });
  assert.deepEqual([fresh.setup.seconds, fresh.setup.story, fresh.options.look], [10, 'Always ends with a storm.', 'super8']);
  const back = (await call('DELETE', '/api/modes/cinematic', {})).body;
  assert.deepEqual(modeIn(back, 'cinematic').settings, { setup: MODES.cinematic.setup, options: MODES.cinematic.options });
  assert.equal((await call('PUT', '/api/modes/town', {})).status, 404, 'the town keeps its own episode settings');
});

test('a gaming video is made without any words', async () => {
  const { status, body } = await call('POST', '/api/projects', { idea: 'A stranded explorer', mode: 'gaming', setup: { seconds: 30 }, then: 'pictures' });
  assert.equal(status, 201);
  assert.equal((await finished(body.id)).status, 'done');
  const p = await get(body.id);
  assert.equal(p.modeName, 'Cinematic Gaming Nostalgia');
  assert.equal(p.scenes.length, 6);
  assert.ok(p.scenes.every((s) => s.narration === '' && s.durationSec === 5 && !s.still));
  assert.match(promptOf(comfy.log.at(-1)).prompt, /^(A tall photograph taken by somebody standing upright|Image 1 is one frame of a film|Image 1 is a photograph of a place with nobody in it)/);
});

test('characters and a style picture reach only the shots of their own video', async () => {
  const { body: made } = await call('POST', '/api/projects', { idea: 'Rex goes shopping', mode: 'cartoon', setup: { seconds: 15 }, wait: true });
  const { id } = made;
  assert.equal((await call('GET', '/api/status')).body.runs.some((r) => r.projectId === id), false, 'it waits for what is added');
  await call('POST', `/api/projects/${id}/assets`, { kind: 'character', name: 'Mo', description: 'a tiny blue snail' });
  await call('POST', `/api/projects/${id}/assets?kind=character&name=Rex&description=red%20dragon`, picture, 'image/png');
  const { body: withStyle } = await call('POST', `/api/projects/${id}/assets?kind=image&name=Look`, picture, 'image/png');
  const [mo, rex, style] = withStyle.assets;
  assert.equal(mo.url, null);
  assert.equal(rex.person, true, 'a picture nobody could check counts as a person');
  await call('PUT', `/api/projects/${id}/assets/${style.id}`, { use: true });
  tools.setAnswer(JSON.stringify({
    title: 'Rex pays', year: null, who: ['Rex = a dragon', 'Mo = a snail'], places: [{ name: 'the shop', looks: 'a small shop with green shelves, a wooden counter and warm light from the window' }],
    shots: [
      ['Rex and Mo stand in front of the counter.', 'Rex lays a hat on the counter.', 'Rex has eaten the only hat in the shop, so Mo hides.'],
      ['An empty shelf with one label.', 'The label falls to the floor.', 'Now the shelf is empty, and somebody wants that hat back.'],
      ['Rex holds out a gold coin.', 'Rex drops the coin into the till.', 'So Rex pays with the last coin of the dragons.'],
      ['Rex waves from the door.', 'Rex wears the empty box and walks out.', 'The shop sells boxes now, and Rex goes shopping in one.'],
    ].map(([picture, motion, line], i) => ({ title: `${i}`, picture, motion, line })),
  }));
  const from = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'write', then: 'pictures' });
  const run = await finished(id);
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(await agree(id, { call, finished }), ['way', 'redraw', 'look', 'look', 'look'], 'how the picture may be used, what was drawn from it, and every shot with Rex');
  const jobs = comfy.log.slice(from).map(promptOf);
  assert.equal(jobs.length, 7, 'Rex redrawn, Mo and the shop drawn alone, and four pictures');
  assert.match(jobs[0].prompt, /^Turn the person in image 1 into an original made character/);
  assert.match(jobs[1].prompt, /^a tiny blue snail\. This is Mo, one single figure/);
  assert.ok(!jobs[1].image, 'Mo is drawn from words alone');
  assert.match(jobs[2].prompt, /^A small shop with green shelves.*The place is deserted/);
  assert.match(jobs[3].prompt, /^Image 1 shows Rex\..*Image 2 shows Mo alone\. There is exactly one Mo.*Image 3 shows the place, the shop.*Use image 4 only as the reference for the art style.*Rex: red dragon\. Mo: a tiny blue snail\. the shop: A small shop/);
  assert.match(jobs[4].prompt, /^Image 1 shows the place, the shop, while nobody is there\..*Use image 2 only as the reference for the art style/);
  // A new description makes only that character's pictures out of date.
  await call('PUT', `/api/projects/${id}/assets/${mo.id}`, { description: 'a tiny green snail' });
  const p = await get(id);
  assert.deepEqual(p.scenes.map((s) => !!p.shots[s.id].picture), [false, true, true, true]);
  await call('DELETE', `/api/projects/${id}/assets/${rex.id}`, {});
  assert.equal(fs.existsSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'media', rex.file)), false);
  tools.setAnswer(shotsAnswer(6));
});

test('a person never sets the style of a realistic video', () => {
  const project = { id: 'x', options: { look: 'real' }, assets: [{ id: 'a', kind: 'image', name: 'Me', file: 'a.png', person: true }] };
  assert.throws(() => changeAsset(project, 'a', { use: true }), /seems to be a person/);
  // Also not when the look becomes realistic afterwards.
  project.assets[0].use = 'a.png';
  assert.equal(referencesFor(project, { visual: 'A room' }), null);
  assert.equal(assetsKey(project, { visual: 'A room' }), null);
});

test('a video is measured, and gives four pictures to choose from', async () => {
  const { body: { id } } = await call('POST', '/api/projects', { idea: 'x', mode: 'custom', wait: true });
  const clip = make('mp4', '-f', 'lavfi', '-i', 'color=red:s=320x240:d=2:r=30', '-f', 'lavfi', '-i', 'color=blue:s=320x240:d=2:r=30', '-filter_complex', 'concat=n=2', '-pix_fmt', 'yuv420p');
  const { status, body } = await call('POST', `/api/projects/${id}/assets?kind=video&name=Trip`, clip, 'video/mp4');
  assert.equal(status, 201, JSON.stringify(body));
  const [video] = body.assets;
  assert.deepEqual([video.seconds, video.cuts, video.stills.length], [4, 1, 4]);
  assert.equal((await fetch(base + video.stills[3].url)).status, 200);
  assert.equal((await call('POST', `/api/projects/${id}/assets?kind=video&name=Bad`, Buffer.from('no'), 'video/mp4')).status, 400);
});

test('settings can be saved as a preset or as a mode, with their characters', async () => {
  const { body: { id } } = await call('POST', '/api/projects', { idea: 'x', mode: 'cartoon', setup: { story: 'Rex always loses his hat.' }, options: { look: 'clay' }, wait: true });
  await call('POST', `/api/projects/${id}/assets?kind=character&name=Rex`, picture, 'image/png');
  assert.equal((await call('POST', '/api/presets', { name: ' ', projectId: id })).status, 400);
  const { body: one } = await call('POST', '/api/presets', { name: 'Clay jokes', projectId: id });
  assert.equal(one.presets[0].name, 'Clay jokes');
  assert.equal((await call('POST', '/api/presets', { name: 'clay jokes', projectId: id })).status, 409);
  const { body: two } = await call('POST', '/api/presets', { name: 'Rex Show', category: true, projectId: id });
  assert.equal(two.modes.at(-1).name, 'Rex Show');
  await call('DELETE', `/api/projects/${id}`, {});

  const { body: byPreset } = await call('POST', '/api/projects', { idea: 'y', mode: 'cartoon', preset: one.saved, wait: true });
  const { body: byMode } = await call('POST', '/api/projects', { idea: 'y', mode: two.saved, wait: true });
  for (const p of [byPreset, byMode]) {
    assert.deepEqual([p.setup.story, p.options.look, p.assets[0].name], ['Rex always loses his hat.', 'clay', 'Rex']);
    assert.equal((await fetch(base + p.assets[0].url)).status, 200);
  }
  const { body: left } = await call('DELETE', `/api/presets/${two.saved}`, {});
  assert.equal(left.modes.length, 7);
  const kept = await get(byMode.id);
  assert.equal(kept.setup.base, 'cartoon', 'a video outlives the mode it was made in');
  assert.equal((await call('POST', `/api/projects/${byMode.id}/runs`, { kind: 'write' })).status, 202);
  assert.equal((await finished(byMode.id)).status, 'done');
});

test('the town mode gives the same video as before there were modes', async () => {
  const wanted = { idea: 'In this town, geese carry money', then: 'write', options: { kind: 'story', look: 'town', voice: 'Samantha', movement: 'few' } };
  tools.setAnswer(JSON.stringify({ shots: Array.from({ length: 40 }, (_, i) => ({ line: i ? `The goose bought hat ${i}.` : 'In this town, geese carry money.' })) }));
  const made = [];
  for (const body of [wanted, { ...wanted, mode: 'town' }]) {
    const { body: p } = await call('POST', '/api/projects', body);
    assert.equal((await finished(p.id)).status, 'done');
    made.push(await get(p.id));
  }
  const [before, now] = made;
  assert.equal(now.setup, undefined);
  assert.deepEqual([now.title, now.options, now.episode, now.cast], [before.title, before.options, before.episode, before.cast]);
  assert.deepEqual(now.scenes.map(({ id: _, ...s }) => s), before.scenes.map(({ id: _, ...s }) => s));
  // Its episode settings can be saved too.
  await call('PUT', `/api/projects/${now.id}`, { episode: { length: { ideal: 40 } } });
  const { body: all } = await call('POST', '/api/presets', { name: 'Short town', projectId: now.id });
  const { body: short } = await call('POST', '/api/projects', { ...wanted, mode: 'town', preset: all.saved });
  assert.deepEqual(short.episode, (await get(now.id)).episode);
  await finished(short.id);
  tools.setAnswer(shotsAnswer(6));
});
