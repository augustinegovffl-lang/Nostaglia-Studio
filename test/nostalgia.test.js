import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const answer = (count) => JSON.stringify({
  title: 'The stuck van', same: 'A small cartoon girl with green hair and a red raincoat.',
  shots: Array.from({ length: count }, (_, i) => ({ title: `Scene ${i + 1}`, picture: i === 1 ? 'A toolbox in the grass.' : `A road crosses a field. HERO waits by a van, view ${i + 1}.`, motion: 'The viewer walks closer. HERO waves.' })),
});
const dir = sandbox();
const tools = fakeTools(dir, answer(4));
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { broughtBy, carriesCan, heroClipPrompt, heroTemplate, nobodyDrives, realCanPrompt, scenePieces, viewFor, withoutCan } = await import('../src/nostalgia.js');
const { arcFor, ARC_SCENES, handsOver, tellArc } = await import('../src/arc.js');
const { pictureKey, sanitizeOptions, sanitizeScenes } = await import('../src/storyboard.js');
const { describeMedia } = await import('../src/media.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); comfy.close(); });

async function call(method, url, body) {
  const res = await fetch(base + url, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
// The shared parts wait for a yes, which the tests give unless they are about that.
async function finished(id, approve = true) {
  for (let i = 0; i < 6000; i += 1) { // four minutes, because other tests may be running beside this one
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) {
      if (!approve || run.status !== 'done' || !(await get(id)).toApprove.length) return run;
      await call('POST', `/api/projects/${id}/parts/approve`, {});
    }
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error('the run never finished');
}
const get = async (id) => (await call('GET', `/api/projects/${id}`)).body;
const made = (from = 0) => comfy.log.slice(from).map((g) => Object.values(g).find((n) => /Runner(Generate|Edit)|NostalgiaEdit|LTX2MLXGenerate|NostalgiaTake/.test(n.class_type)));
const mediaFile = (p, name) => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, 'media', name);

let id;

test('the first test makes three pictures of one scene, and keeps how each was made', async () => {
  const { body } = await call('POST', '/api/projects', { idea: 'A hero on a hill', starter: 'first-test', then: 'pictures', tries: 3, options: { kind: 'nostalgia' } });
  id = body.id;
  const run = await finished(id);
  assert.equal(run.status, 'done', run.error);
  const p = await get(id);
  const jobs = made();
  assert.equal(jobs.length, 3);
  assert.equal(new Set(jobs.map((j) => j.inputs.seed)).size, 3);
  const { prompt } = jobs[0].inputs;
  assert.match(prompt, /^A tall photograph taken by somebody standing.*two bare hands hold an old metal toolbox/);
  assert.match(prompt, /looking straight ahead\..*breathtaking.*sunset.*crimson.*orange hair/);
  assert.match(prompt, /orange hair/);
  assert.doesNotMatch(prompt, /HERO/);
  const [scene] = p.scenes;
  assert.equal(p.shots[scene.id].pictures.length, 3);
  assert.equal(p.shots[scene.id].made.picture.seed, jobs[2].inputs.seed);
  assert.equal(p.shots[scene.id].made.picture.prompt, jobs[2].inputs.prompt);
  const list = fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'recipes.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(list.map((r) => r.seed), jobs.map((j) => j.inputs.seed));
});

test('a picture and a clip can be made exactly again', async () => {
  const p = await get(id);
  const sceneId = p.scenes[0].id;
  const first = p.shots[sceneId].pictures[0].file;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId, again: first });
  assert.equal((await finished(id)).status, 'done');
  assert.deepEqual(made().at(-1).inputs, made()[0].inputs);

  for (const again of [undefined, 'made']) {
    const clip = again && (await get(id)).shots[sceneId].clips.at(-1).file;
    await call('POST', `/api/projects/${id}/runs`, { kind: 'clip', sceneId, again: clip });
    const run = await finished(id);
    assert.equal(run.status, 'done', run.error);
  }
  const [one, two] = made().slice(-2).map((j) => j.inputs);
  assert.deepEqual({ ...two, image: 0 }, { ...one, image: 0 });
  assert.match(one.prompt, /stays in exactly the same art style/);
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId, again: 'nothing.png' })).status, 404);
});

test('asking for the pictures first shows a picture of every scene, and those are what moves', async () => {
  const from = comfy.log.length;
  const { body } = await call('POST', '/api/projects', { idea: 'A van is stuck', sceneCount: 4, then: 'pictures', options: { kind: 'nostalgia' } });
  assert.equal((await finished(body.id)).status, 'done');
  const p = await get(body.id);
  assert.ok(p.scenes.every((s) => p.shots[s.id].picture));
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'video' });
  assert.equal((await finished(p.id)).status, 'done');
  const after = await get(p.id);
  assert.deepEqual(after.scenes.map((s) => after.shots[s.id].picture), p.scenes.map((s) => p.shots[s.id].picture));
  assert.equal(made(from).length, 2 + 4 + 4, 'the place and the hero are made once');
});

test('an idea becomes one picture first, and the older way leads one take from picture to picture', async () => {
  const from = comfy.log.length;
  const { body } = await call('POST', '/api/projects', { idea: 'A van is stuck', sceneCount: 4, then: 'video', options: { kind: 'nostalgia', light: 'dusk' } });
  assert.equal((await finished(body.id)).status, 'done');
  assert.equal(made(from).length, 2 + 1, 'the place, the hero, and the picture that the film grows out of');
  await call('POST', `/api/projects/${body.id}/runs`, { kind: 'video' });
  const run = await finished(body.id);
  assert.equal(run.status, 'done', run.error);
  let p = await get(body.id);
  assert.deepEqual(p.scenes.map((s) => s.follows), [false, true, true, true]);
  assert.deepEqual([p.options.captions, p.options.voice, p.options.firstPerson, p.options.year], [false, '', true, null]);
  const pictures = made(from).filter((j) => /Runner|NostalgiaEdit/.test(j.class_type));
  assert.equal(pictures.length, 2 + 4, 'the place, the hero, and four scenes');
  assert.match(pictures[0].inputs.prompt, /Blue dusk/);
  assert.match(pictures[1].inputs.prompt, /green hair.*whole body/);
  assert.doesNotMatch(pictures[0].inputs.prompt, /hero|green hair/, 'nobody is in the place');
  // No picture is made from another scene, so faults can't add up and nobody is painted twice.
  const parts = p.scenes.map((s) => p.shots[s.id].made.picture.from);
  assert.equal(new Set(parts.map((f) => f[0])).size, 4, 'every scene looks at the place from its own spot');
  assert.ok(parts.every((f) => f[0].startsWith('view-')));
  const { media } = JSON.parse(fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, 'project.json'), 'utf8'));
  assert.equal(new Set(p.scenes.map((s) => media[s.id].pictures[0].bare)).size, 1, 'and it is one place');
  assert.match(p.shots[p.scenes[0].id].made.picture.sent[1].file, /^hero-/);
  assert.equal(parts[2][1], parts[0][1]);
  assert.equal(parts[1].length, 1, 'a scene without the hero gets no hero');
  const clips = made(from).slice(6);
  assert.deepEqual(clips.map((j) => j.class_type), ['NostalgiaTake', 'NostalgiaTake', 'NostalgiaTake', 'LTX2MLXGenerate'], 'only the last scene has no picture to end on');
  assert.deepEqual(p.scenes.map((s) => p.shots[s.id].made.clip.from[1]), [...p.scenes.slice(1).map((s) => p.shots[s.id].picture.split('/').at(-1)), undefined]);
  assert.ok(Math.abs(p.exports[0].durationSec - (4 * 121 - 3) / 24) < 0.1);
  assert.deepEqual(p.exports[0].warnings, []);

  // The second scene really starts on the last picture of the first clip.
  const [a, b] = p.scenes.map((s) => p.shots[s.id]);
  const clip = mediaFile(p, a.clips.at(-1).file);
  const last = path.join(dir, 'last.png');
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', clip, '-vf', "select='eq(n,120)',scale=448:832:flags=lanczos+accurate_rnd+full_chroma_int,format=gbrp", '-frames:v', '1', last]);
  const same = spawnSync('ffmpeg', ['-i', last, '-i', mediaFile(p, b.made.clip.from[0]), '-lavfi', 'psnr', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  assert.match(same, /average:(inf|[4-9]\d)/);

  // Another first clip means the scenes that carry on from it are made again, and the next take is not.
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'clip', sceneId: p.scenes[0].id });
  assert.equal((await finished(p.id)).status, 'done');
  p = await get(p.id);
  assert.deepEqual(p.scenes.map((s) => p.shots[s.id].ready), [true, false, false, false]);
});

test('a scene without the hero does not mention the hero', async () => {
  tools.setAnswer(answer(2));
  const from = comfy.log.length;
  const { body } = await call('POST', '/api/projects', { idea: 'A toolbox', sceneCount: 2, options: { kind: 'nostalgia' } });
  await finished(body.id);
  const p = await get(body.id);
  p.scenes[1].follows = false;
  await call('PUT', `/api/projects/${p.id}`, { scenes: p.scenes });
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'pictures' });
  assert.equal((await finished(p.id)).status, 'done');
  const { prompt } = made(from)[1].inputs;
  assert.match(prompt, /Leave out the cartoon hero/);
  assert.doesNotMatch(prompt, /raincoat/);
});

test('a new hero who is only described in words works with the can, the sunset and the narrator', async () => {
  const from = comfy.log.length;
  tools.setAnswer(JSON.stringify({ title: 'Out of gas', same: 'A round robot with a yellow raincoat.', shots: [
    { title: 'a', picture: 'HERO sits by a van on a green hill, with a red gas can beside him. The pale golden sky glows.', motion: 'HERO blinks.', line: 'You waited for me.' },
    { title: 'b', picture: 'HERO stands by the van.', motion: 'HERO nods.', line: 'All these years.' },
  ] }));
  const { body } = await call('POST', '/api/projects', { idea: 'A little robot runs out of gas on a hill, and I bring him a fuel can. A narrator talks to him.', sceneCount: 2, then: 'pictures', options: { kind: 'nostalgia', narrator: true } });
  const run = await finished(body.id);
  assert.equal(run.status, 'done', run.error);
  const p = await get(body.id);
  const [one, hero, , , two] = made(from).map((j) => j.inputs.prompt);
  assert.deepEqual(p.scenes.map((s) => s.narration), ['You waited for me.', 'All these years.']);
  assert.match(one, /breathtaking/);
  assert.match(hero, /yellow raincoat.*three-dimensional figure/);
  assert.doesNotMatch(one, /beside him|pale golden|You waited|gas can/);
  assert.match(two, /exactly once, together with the can.*holds the big red metal jerry can.*exactly as in image 2/);
});

test('a memory goes on as gaming nostalgia with the same picture, which can move', async () => {
  tools.setAnswer(answer(1));
  const { body } = await call('POST', '/api/projects', { idea: 'A van', sceneCount: 1, then: 'pictures', options: { kind: 'memory', voice: 'Samantha' } });
  assert.equal((await finished(body.id)).status, 'done');
  const before = await get(body.id);
  const [scene] = before.scenes;
  const { body: after } = await call('POST', `/api/projects/${body.id}/nostalgia`, {});
  assert.equal(after.options.kind, 'nostalgia');
  assert.ok(before.shots[scene.id].picture);
  assert.equal(after.shots[scene.id].picture, before.shots[scene.id].picture);
  await call('POST', `/api/projects/${body.id}/runs`, { kind: 'clip', sceneId: scene.id });
  assert.equal((await finished(body.id)).status, 'done');
  assert.ok((await get(body.id)).shots[scene.id].clip);
  assert.equal((await call('POST', `/api/projects/${body.id}/nostalgia`, {})).status, 400);
});

test('the other kinds of video are not changed by this one', () => {
  assert.notEqual(sanitizeOptions({ kind: 'memory', look: 'blend' }).look, 'blend');
  assert.equal(sanitizeOptions({ kind: 'memory' }).captions, true);
  const scene = { visual: 'A room' };
  assert.equal(pictureKey(scene, sanitizeOptions({ light: 'dusk' })), pictureKey(scene, sanitizeOptions()));
  assert.equal(sanitizeScenes([{ visual: 'x' }])[0].follows, false);
});

test('a template of any length works, and a take of 40 scenes is worked out quickly', () => {
  for (const count of [1, 3, 8, 18]) assert.ok(heroTemplate(count).length >= Math.min(count, 8));
  const scenes = sanitizeScenes(Array.from({ length: 40 }, () => ({ visual: 'HERO', follows: true })));
  const started = Date.now();
  describeMedia({ id: 'x', options: sanitizeOptions({ kind: 'nostalgia' }), scenes });
  assert.ok(Date.now() - started < 1000);
});

test('a fuel can that the viewer carries is laid in at full size, and FLUX only makes it real', async () => {
  tools.setAnswer(answer(2));
  const from = comfy.log.length;
  const { body } = await call('POST', '/api/projects', { idea: 'A little robot runs out of gas on a hill, and I bring him the gas tank.', sceneCount: 2, then: 'pictures', options: { kind: 'nostalgia' } });
  assert.equal((await finished(body.id)).status, 'done');
  const p = await get(body.id);
  const [scene] = p.scenes;
  const jobs = made(from).map((j) => j.inputs);
  assert.equal(jobs.length, 5, 'place, hero, can, and two scenes');
  for (const n of [0, 1, 3]) assert.doesNotMatch(jobs[n].prompt, /fuel can|gas|fist|bare hands/i);
  assert.match(jobs[2].prompt, /Keep the can exactly as large as in image 1/);

  // Red is where the can hangs, and the scene behind it stays as it was.
  const recipe = p.shots[scene.id].made.picture;
  assert.deepEqual([recipe.from.length, recipe.prompt], [2, jobs[3].prompt]);
  const file = p.shots[scene.id].pictures[0].file;
  const at = (file, x, y) => [...spawnSync('ffmpeg', ['-v', 'error', '-i', mediaFile(p, file), '-vf', `crop=8:8:${x}:${y},scale=1:1`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout];
  const bare = `without-${file}`;
  const hand = p.parts.hand.made.from[0];
  const held = hand.startsWith('ref-') || hand.startsWith('drawn-') ? hand : '';
  for (const x of [250, 420, 570]) {
    const [r, g, b] = at(held, x, 1100);
    assert.ok(r > 60 && r > 2.5 * g && r > 2.5 * b, `the can is more than half as wide as the picture: ${[r, g, b]}`);
  }
  assert.ok(at(file, 420, 1100).some((v, i) => Math.abs(v - at(bare, 420, 1100)[i]) > 10), 'the can is in the finished picture');
  assert.ok(at(file, 60, 300).every((v, i) => Math.abs(v - at(bare, 60, 300)[i]) < 4));

  // Exactly the same again needs only one step.
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'picture', sceneId: scene.id, again: p.shots[scene.id].pictures[0].file });
  assert.equal((await finished(p.id)).status, 'done');
  assert.deepEqual(made(from).slice(5).map((j) => [j.inputs.seed, j.inputs.prompt]), [[jobs[3].seed, jobs[3].prompt]]);
  const twice = (await get(p.id)).shots[scene.id].pictures[1].file;
  assert.deepEqual(at(twice, 420, 1100).map((v, i) => Math.abs(v - at(file, 420, 1100)[i]) < 6), [true, true, true], 'with the same can laid over it');
  assert.ok((await get(p.id)).shots[p.scenes[1].id].picture, 'the other scenes stay as they are');
  assert.match(p.scenes[1].visual, /HERO .*holds the fuel can with both arms/);
  assert.match(p.scenes[0].motion, /takes it with both hands/);
});

test('only a can that is carried is laid in, and the words left over make sense', () => {
  assert.ok(carriesCan('HERO waits. The viewer\'s two hands hold out the red fuel can.'));
  for (const no of ['A fuel can lies in the grass.', 'The viewer\'s two hands tilt the fuel can over the tank.', 'HERO holds the fuel can.', 'The viewer\'s two hands hold a toolbox.']) assert.ok(!carriesCan(no), no);
  assert.equal(withoutCan('HERO looks at the old fuel can and reaches for it. The viewer\'s two hands hold out the fuel can.'), 'HERO looks at the camera and reaches for the camera.');
  assert.equal(withoutCan('A track. The viewer\'s two hands hold the gas can that HERO wants.'), 'A track. HERO stands about two metres away.');
  assert.equal(broughtBy('A robot is stuck and I bring him the big gas tank', [], () => /x/).name, 'fuel can');
  for (const light of ['red', 'golden', 'dusk', 'misty']) assert.doesNotMatch(realCanPrompt({ light, noText: '' }), /undefined/);
});

test('bringing something always has the handover in it, and nothing drives by itself', () => {
  const brought = { type: 'prop', name: 'fuel can' };
  for (let count = 1; count <= ARC_SCENES; count += 1) {
    const arc = arcFor({ idea: 'A van runs out of gas', brought, uses: [], count });
    assert.equal(arc.length, count);
    if (count === 1) continue;
    assert.ok(handsOver(arc, brought), `${count} scenes`);
    const at = arc.findIndex((s) => handsOver([s], brought));
    assert.ok(arc.slice(0, at).every((s) => /viewer's two hands hold/.test(s.visual)) && arc.slice(at).every((s) => !/viewer's two hands/.test(s.visual)), 'the can never goes back');
    const before = JSON.stringify(arc);
    nobodyDrives(arc);
    assert.equal(JSON.stringify(arc), before, 'the fixed moments follow the rule already');
  }
  assert.equal(arcFor({ idea: 'x', brought: null, uses: [], count: 3 }), null);
  assert.match(tellArc([{ visual: 'A road crosses a desert. HERO waits.' }], arcFor({ idea: 'x', brought, uses: [], count: 1 }))[0].visual, /^A road crosses a desert\. The old car has stopped/);

  const scenes = [{ visual: 'HERO waves beside the jeep.', motion: 'The jeep drives away. HERO smiles.' }, { visual: 'HERO laughs.', motion: 'HERO drives the jeep over the hill.' }];
  nobodyDrives(scenes);
  assert.equal(scenes[0].motion, 'The jeep stands still. HERO smiles.');
  assert.match(scenes[1].visual, /HERO sits at the wheel of the jeep\.$/);
  assert.match(heroClipPrompt(scenes[0], scenes[1]), /flows without a break into this: The cartoon hero laughs.*stays parked/);
  assert.doesNotMatch(heroClipPrompt(scenes[1]), /stays parked|HERO/);
});

test('an engine from before the update is not used for a take, and says what to do', async () => {
  comfy.oldEngine = true;
  tools.setAnswer(answer(2));
  const { body } = await call('POST', '/api/projects', { idea: 'A van is stuck', sceneCount: 2, then: 'video', options: { kind: 'nostalgia' } });
  await finished(body.id);
  await call('POST', `/api/projects/${body.id}/runs`, { kind: 'video' });
  const run = await finished(body.id);
  comfy.oldEngine = false;
  assert.equal(run.status, 'failed');
  assert.match(run.error, /Restart your Mac/);
});

test('a place that is only told together with the hero is cleared first', async () => {
  tools.setAnswer(JSON.stringify({ title: 'Swing', same: 'A blue fox.', shots: [1, 2].map((n) => ({ title: `${n}`, picture: `HERO sits on a swing in a playground, view ${n}.`, motion: 'HERO swings.' })) }));
  const from = comfy.log.length;
  const { body } = await call('POST', '/api/projects', { idea: 'A fox on a swing', sceneCount: 2, then: 'pictures', options: { kind: 'nostalgia' } });
  assert.equal((await finished(body.id)).status, 'done');
  const prompts = made(from).map((j) => j.inputs.prompt);
  assert.equal(prompts.length, 5);
  assert.match(prompts[0], /swing in a playground.*blue fox/);
  assert.match(prompts[1], /^Remove every person, cartoon character, hand and can from image 1/);
  assert.match(prompts[3], /exactly once\..*The cartoon hero sits on a swing/);
});

test('one picture sets the place for the whole video and one sets the hero, then all pictures are made new', async () => {
  tools.setAnswer(answer(4));
  const { body } = await call('POST', '/api/projects', { idea: 'A van is stuck', sceneCount: 4, then: 'pictures', options: { kind: 'nostalgia' } });
  assert.equal((await finished(body.id)).status, 'done');
  let p = await get(body.id);
  const [second, third] = [1, 2].map((i) => p.shots[p.scenes[i].id].pictures[0].file);
  const set = (kind, file, more) => call('POST', `/api/projects/${p.id}/masters/${kind}`, { file, ...more });
  assert.equal((await set('place', 'nothing.png')).status, 404);
  assert.equal((await set('sky', second)).status, 400);
  await set('place', second);
  p = (await set('hero', third, { x: 0.1, y: 0.3 })).body;
  assert.match(p.masters.place, /^master-place-bare-/);
  assert.match(p.masters.hero, /^master-hero-/);
  assert.ok(p.scenes.every((s) => !p.shots[s.id].picture), 'the pictures from before no longer fit');

  const from = comfy.log.length;
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'write', then: 'pictures' });
  assert.equal((await finished(p.id)).status, 'done');
  const jobs = made(from);
  assert.equal(jobs.length, 1 + 4, 'the place behind the chosen picture was empty already');
  assert.ok(jobs.every((j) => /Runner|NostalgiaEdit/.test(j.class_type)), 'nothing is animated');
  assert.match(jobs[0].inputs.prompt, /^Image 1 is the master for the look of the character/);
  const after = await get(p.id);
  assert.equal(after.scenes.length, 4);
  for (const s of after.scenes) {
    assert.equal(after.shots[s.id].pictures.length, 2, 'the picture from before stays as an older version');
    assert.ok(after.shots[s.id].picture.endsWith(after.shots[s.id].pictures[1].file));
  }
  const gone = (await call('DELETE', `/api/projects/${p.id}/masters/place`)).body;
  assert.deepEqual(Object.keys(gone.masters), ['hero']);
});

test('the camera is as close as the words say, and the clip walks there', () => {
  const zooms = ['HERO stands four metres away.', 'HERO waits three metres away.', 'HERO stands two metres away.', 'HERO stands about one and a half metres away.', 'A close-up of HERO.'].map((t) => viewFor(t).zoom);
  assert.deepEqual(zooms, [...zooms].sort((a, b) => a - b));
  assert.equal(new Set(zooms).size, 5);
  assert.ok(viewFor('HERO sits in the jeep, one metre away.').zoom < 1.1, 'the jeep stays in the picture');
  const scene = { visual: 'HERO stands three metres away.', motion: 'HERO waves.' };
  assert.match(heroClipPrompt(scene, { visual: 'A close-up of HERO.' }), /walks closer/);
  assert.match(heroClipPrompt(scene, { visual: 'HERO stands three metres away.' }), /stays where it is/);
  const told = arcFor({ idea: 'His jeep is out of fuel', brought: { name: 'fuel can' }, uses: [], count: 6 }).map((s) => s.visual);
  const at = [/lonely/, /disbelief/, /knows who this is/, /relief/, /close-up.*happy smile/].map((word) => told.findIndex((t) => word.test(t)));
  assert.deepEqual(at, [0, 1, 2, 3, 4]);
  const { pieces } = scenePieces({ visual: 'A toolbox in the grass.', nameIn: () => /x/, noText: '' });
  assert.doesNotMatch(pieces.map((x) => x.text).join(' '), /image 2|undefined/);
});
