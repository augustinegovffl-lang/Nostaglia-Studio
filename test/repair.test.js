// Putting a scene right: the likely reason is found before anything is made again, only that step and the ones after it are repeated, each
// try begins one step earlier, and after three tries a person is asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools, ffmpeg } from './fake-ai.js';

const dir = sandbox();
const tools = fakeTools(dir, 'no');
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { getProject, saveProject } = await import('../src/storage.js');
const { byHand, causeOf, hardFaults, heardIn, isStuck, stepsOf } = await import('../src/repair.js');
const { describeReview } = await import('../src/review.js');
const { TRIES } = await import('../src/tries.js');
const { sanitizeOptions } = await import('../src/storyboard.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); comfy.close(); });
const base = `http://127.0.0.1:${server.address().port}`;
const call = async (method, url, body) => { const res = await fetch(`${base}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: res.status, body: await res.json() }; };
async function finished(id) {
  for (;;) {
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) return { run, p: (await call('GET', `/api/projects/${id}`)).body };
    await new Promise((r) => setTimeout(r, 40));
  }
}
const does = async (id, body) => { const { status, body: said } = await call('POST', `/api/projects/${id}/runs`, body); assert.equal(status, 202, said.error); const end = await finished(id); assert.equal(end.run.status, 'done', end.run.error); return end.p; };
const say = async (id, body) => { const { status, body: p } = await call('POST', `/api/projects/${id}/review`, body); assert.equal(status, 200, p.error); return p; };

// ---------- Finding the reason ----------
const plan = (o = {}) => ({ job: 'try', tells: '', say: '', place: 'the hill', who: ['Otto'], things: [], start: 'Otto sits on the grass and looks up.', action: 'Otto stretches his neck towards the hill.', end: 'Otto leans forward.', size: 'medium', camera: 'still', why: '', feeling: 'calm', sound: '', ...o });
const LOOKS = 'a tiny green snail with a cracked yellow shell and a blue headband';
const film = (plans, { looks = LOOKS, review = {} } = {}) => ({
  id: 'x', options: sanitizeOptions({ kind: 'memory', look: 'cartoon' }), story: { who: { name: 'Otto', looks }, others: [] },
  assets: [{ id: 'otto', kind: 'character', name: 'Otto', description: looks, written: true, made: { file: 'otto.png' } }, { id: 'hill', kind: 'place', name: 'the hill', description: 'A grassy hill with a white line across the path and orange light.', written: true, made: { file: 'hill.png' } }],
  scenes: plans.map((p, i) => ({ id: `s${i}`, visual: `${p.start} Only Otto is in the picture. The place is the hill.`, motion: p.action, narration: 'Otto wants to win.', durationSec: 5, plan: p })), review,
});
const why = (project, said, i = 0) => causeOf(project, project.scenes[i], said);

test('whoever looks at a picture is told what to count in it', () => {
  const close = (p, narration = 'Otto wants to win.') => { const made = film([plan(p)]); made.scenes[0].narration = narration; return describeReview(made).scenes[0].close.filter((c) => /Count/.test(c)); };
  assert.deepEqual(close({ things: [{ what: 'three white posts', where: 'beside the path' }] }), ['Count them: three white posts. The picture AI often paints one too many or too few.']);
  // A number that only the line says counts when these things are in the picture.
  assert.equal(close({ things: [{ what: 'white posts', where: 'beside the path' }] }, 'Otto has to pass four posts.')[0], 'Count them: four posts. The picture AI often paints one too many or too few.');
  assert.deepEqual([close({}, 'Otto has to pass four posts.'), close({}, 'Otto tried it eleven times.')], [[], []]);
});

test('the reason follows from what is wrong, and from when it goes wrong', () => {
  const p = film([plan(), plan({ size: 'close' })]);
  assert.equal(why(p, { mistakes: ['twice'] }).step, 'picture');
  assert.equal(why(p, { mistakes: ['move'] }).step, 'clip');
  assert.equal(why(p, { note: 'he walks too fast' }).step, 'clip');
  assert.equal(why(p, { note: 'his hat is red' }).step, 'picture');
  // A stranger who only comes in later is not in the picture, so the good picture stays.
  const later = why(p, { mistakes: ['twice'], from: 'later' });
  assert.deepEqual([later.step, later.why], ['clip', 'It begins right and goes wrong while it moves.']);
  assert.deepEqual([...stepsOf(later, { mistakes: ['twice'] })], ['clip']);
  assert.equal(why(p, { mistakes: ['move'], from: 'start' }).step, 'picture');
  assert.deepEqual([why(p, { mistakes: ['voice'] }).step, why(p, { mistakes: ['words', 'cut'] }).step], ['voice', 'cut']);
  assert.deepEqual([...stepsOf(why(p, { mistakes: ['voice'] }), { mistakes: ['voice'] })], ['voice'], 'nothing is drawn or filmed');
});

test('what somebody writes about the voice or the sound never costs a good picture', () => {
  const all = ['look', 'twice', 'place', 'frame', 'move', 'sound', 'voice', 'words', 'cut'];
  const heard = (note, can = all) => heardIn(note, can);
  // Augustin's own words about the first gaming test and about the moon video.
  assert.equal(heard('Sound is broken.'), 'sound');
  assert.equal(heard('It\'s like when he sighs, and you can hear like a cracking noise, like a glitching noise.'), 'sound');
  assert.equal(heard('I think the voice sounds like a robot'), 'voice');
  assert.equal(heard('the voice sounds like a robot', ['look', 'sound']), 'sound', 'the app says nothing in this video, so the clip does');
  for (const note of ['he walks too fast', 'his hat is red', 'he has two tails', 'the egg cracks open']) assert.equal(heard(note), null, note);
  const p = film([plan()]);
  assert.deepEqual([why(p, { mistakes: ['sound'], note: 'it crackles' }).step, why(p, { mistakes: ['voice'], note: 'he should sound tired' }).step], ['cut', 'voice']);
  assert.equal(why(p, { mistakes: ['sound'], note: 'it crackles, and he has two tails' }).step, 'picture', 'both are put right');
  assert.equal(why(p, { note: 'there is a loud noise' }).step, 'clip', 'where the app can\'t take the sound out');
});

test('a character who looks wrong in more than one scene is drawn again first', () => {
  const p = film([plan(), plan({ size: 'close' }), plan()], { review: { s1: { state: 'wrong', mistakes: ['look'] } } });
  const cause = why(p, { mistakes: ['look'] });
  assert.deepEqual([cause.step, cause.asset], ['sheet', 'otto']);
  assert.match(cause.why, /^Otto looks wrong in 2 scenes/);
  assert.deepEqual([...stepsOf(cause, { mistakes: ['look'] })].sort(), ['clip', 'picture']);
  assert.equal(why(film([plan(), plan()]), { mistakes: ['look'] }).step, 'picture', 'one scene alone is only its own picture');
  assert.equal(why(film([plan()], { looks: 'a snail' }), { mistakes: ['look'] }).step, 'sheet', 'nobody can draw this twice in the same way');
  // Somebody's own picture of a character is never drawn again.
  p.assets[0] = { ...p.assets[0], written: undefined, file: 'mine.png' };
  assert.equal(why(p, { mistakes: ['look'] }).step, 'picture');
});

test('somebody too many in several scenes of one place comes from the picture of the empty place', () => {
  const p = film([plan(), plan({ size: 'close' })], { review: { s1: { state: 'wrong', mistakes: ['twice'] } } });
  const cause = why(p, { mistakes: ['twice'] });
  assert.deepEqual([cause.step, cause.asset], ['sheet', 'hill']);
  assert.match(cause.why, /^The people are wrong in 2 scenes in the hill, so there may be somebody in the picture of the empty place/);
  assert.equal(why(p, { mistakes: ['twice'], from: 'later' }).step, 'clip', 'who only comes in later was not copied');
  assert.equal(why(p, { mistakes: ['twice'], tried: ['sheet'] }).step, 'picture');
});

test('a plan that can not work is planned again, and a good picture stays', () => {
  const p = film([plan({ action: 'Otto runs and jumps and then falls and gets up and then waves and shouts, and looks at the bird while the wind blows the ribbon away over the hill and the posts.' }), plan({ size: 'close' })]);
  const cause = why(p, { mistakes: ['move'] });
  assert.deepEqual([cause.step, cause.keeps], ['words', true]);
  assert.match(cause.why, /Too much happens in scene 1/);
  assert.deepEqual([...stepsOf(cause, { mistakes: ['move'] })], ['clip']);
  assert.match(why(film([plan({ action: 'Otto hugs the bird tightly.' })]), { mistakes: ['move'] }).why, /two bodies that hold each other/);
  // Words that somebody wrote themselves are not blamed on the plan.
  p.scenes[0].mine = true;
  assert.equal(why(p, { mistakes: ['move'] }).step, 'clip');
});

test('a picture that somebody gave is never painted over, unless they say that it is wrong', () => {
  const p = film([plan(), plan({ size: 'close' })], { review: { s1: { state: 'wrong', mistakes: ['look'] } } });
  p.media = { s0: { pictures: [{ file: 'mine.png', own: true }], clips: [] } };
  const tried = [];
  for (const step of ['clip', 'words', 'words']) {
    const cause = why(p, { mistakes: ['look'], tried: [...tried] });
    assert.deepEqual([cause.step, [...stepsOf(cause, { mistakes: ['look'] })]], [step, ['clip']]);
    tried.push(cause.step);
  }
  assert.match(why(p, { mistakes: ['twice'] }).why, /^The picture that it begins with is given/);
  // What a person says about the picture itself counts, and what the Autopilot thinks about it doesn't.
  assert.equal(why(p, { mistakes: ['twice'], from: 'start' }).step, 'picture');
  assert.equal(why(p, { note: 'his hat should be red' }).step, 'picture');
  assert.equal(why(p, { mistakes: ['twice'], from: 'start', by: 'autopilot' }).step, 'clip');
  // One that the app has painted is painted again, as in every other scene.
  p.media.s0.pictures[0] = { ...p.media.s0.pictures[0], file: 'painted.png', own: undefined, key: null };
  assert.equal(why(p, { mistakes: ['twice'] }).step, 'picture');
});

test('each try begins one step earlier, and after three of them a person is asked', () => {
  const p = film([plan(), plan({ size: 'close' })]);
  const tried = [];
  for (const step of ['clip', 'picture', 'words']) {
    const cause = why(p, { mistakes: ['move'], tried: [...tried] });
    assert.equal(cause.step, step);
    if (tried.length) assert.match(cause.why, /did not help\./);
    assert.equal(isStuck({ state: 'wrong', tried }), false);
    tried.push(cause.step);
  }
  assert.equal(tried.length, TRIES);
  assert.equal(isStuck({ state: 'wrong', tried }), true);
  // Own words or an own picture are a new start.
  p.review.s0 = { state: 'wrong', mistakes: ['move'], tried };
  byHand(p, 's0', 'own');
  assert.equal(isStuck(p.review.s0), false);
  assert.equal(why(p, p.review.s0).step, 'clip');
});

test('only faults that nobody can want are tried again by themselves', () => {
  const found = [{ what: 'dark', from: 0, to: 5 }, { what: 'still' }, { what: 'colours' }, { what: 'frozen', from: 1, to: 2 }];
  assert.deepEqual(hardFaults(found, 5), []);
  assert.deepEqual(hardFaults([...found, { what: 'jump', at: 2 }, { what: 'flash', at: 1 }, { what: 'frozen', from: 0, to: 4 }], 5).map((p) => p.what), ['jump', 'flash', 'frozen']);
});

// ---------- In the app ----------
const SNAIL = {
  title: 'The Last Runner', who: [`Otto = ${LOOKS}`],
  plan: { Want: 'to cross one finish line, just once', Obstacle: 'a broom man rolls up the finish line', Worse: 'he crashes into the prizes and wears the gold cup', Turn: 'the crowd chases its cup, so the race goes on', Ending: 'Otto crosses the line first, backwards' },
  places: [{ name: 'the finish line', looks: 'a grassy hill with a white line across the path, two wooden posts and orange evening light' }],
  shots: ['Nobody had told Otto that the race ended four hours ago.', 'But the broom man is already rolling up the finish line.', 'So Otto lets go, crashes into the prizes and wears the cup.', 'Otto crosses it first, backwards, and the winner calls it a tie.']
    .map((line, n) => ({ line, picture: `Otto sits on the hill, view ${n}.`, motion: `Otto stretches his neck, ${n}.`, scene: { who: ['Otto'], things: [], size: ['wide', 'close', 'medium', 'wide'][n] }, say: ['curious', 'worried', 'fast', 'deadpan'][n] })),
};
let id;
let p;
let scenes;
const jobs = () => comfy.log.map((job) => (Object.values(job).some((n) => n.inputs.num_frames) ? 'clip' : 'picture'));
test('a clip that jumps or flashes is filmed again by itself, three times at most, and the best one stays', async () => {
  tools.setAnswer(JSON.stringify(SNAIL));
  // The first two tries of every clip have a hard cut inside.
  let n = 0;
  const cut = (inputs, target) => {
    n += 1;
    const seconds = inputs.num_frames / inputs.frame_rate;
    const size = `${inputs.width}x${inputs.height}`;
    if (n % 3 === 0) return false;
    ffmpeg('-f', 'lavfi', '-i', `testsrc2=s=${size}:r=24:d=${seconds / 2}`, '-f', 'lavfi', '-i', `color=white:s=${size}:r=24:d=${seconds / 2}`, '-filter_complex', '[0][1]concat=n=2:v=1:a=0', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', target);
    return true;
  };
  comfy.film = cut;
  id = (await call('POST', '/api/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 8 }, options: { voice: '' }, then: 'video' })).body.id;
  let run;
  ({ run, p } = await finished(id));
  assert.equal(run.status, 'done', run.error);
  scenes = p.scenes.map((s) => s.id);
  const media = getProject(id).media;
  for (const s of scenes) {
    assert.equal(media[s].clips.length, 3);
    assert.equal(media[s].clip, media[s].clips[2].file);
    assert.equal(new Set(media[s].clips.map((v) => v.made.seed)).size, 3, 'another seed each time');
  }
  assert.ok(p.review.scenes.every((s) => s.state === 'open'), 'and nobody has said yes to it');
  // When all three are bad, the app stops, keeps one and says what is wrong with it.
  comfy.film = (inputs, target) => { n = 1; return cut(inputs, target); };
  comfy.log.length = 0;
  p = await does(id, { kind: 'clip', sceneId: scenes[0] });
  assert.deepEqual(jobs(), ['clip', 'clip', 'clip']);
  assert.match(p.review.scenes[0].measured.join(' '), /suddenly changes/);
  comfy.film = null;
});

test('a noted scene names its reason, and three failed repairs end with a question', async () => {
  p = await say(id, { sceneId: scenes[0], state: 'open' });
  p = await say(id, { sceneId: scenes[1], state: 'kept' });
  const kept = p.review.scenes[1];
  tools.setAnswer(JSON.stringify({ start: 'Otto sits alone in the middle of the hill and looks at us.', action: 'Otto slowly lifts his head.', end: 'Otto looks up at the sky.' }));
  const made = [];
  for (const [step, wants] of [['clip', ['clip']], ['picture', ['picture', 'clip']], ['words', ['picture', 'clip']]]) {
    p = await say(id, { sceneId: scenes[0], state: 'wrong', mistakes: ['twice'], from: 'later' });
    assert.equal(p.review.scenes[0].cause.step, step);
    comfy.log.length = 0;
    p = await does(id, { kind: 'fix' });
    assert.deepEqual(jobs(), wants);
    assert.equal(p.review.scenes[0].state, 'again');
    made.push(p.review.scenes[0].clip);
  }
  assert.equal(new Set(made).size, 3);
  assert.match(p.scenes[0].motion, /slowly lifts his head/, 'the last try planned the scene again');
  assert.match(p.scenes[0].visual, /There is exactly one Otto in the picture\./);
  p = await say(id, { sceneId: scenes[0], state: 'wrong', mistakes: ['twice'] });
  assert.deepEqual([p.review.scenes[0].stuck, p.review.counts.stuck, p.review.counts.wrong], [true, 1, 0]);
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'fix' })).status, 409, 'it does not go on by itself');
  assert.deepEqual([p.review.scenes[1].clip, p.review.scenes[1].state], [kept.clip, 'kept'], 'what was kept was never touched');
  // Somebody may still ask for more, or say it in their own words.
  p = await say(id, { sceneId: scenes[0], state: 'more' });
  assert.deepEqual([p.review.scenes[0].stuck, p.review.counts.wrong], [undefined, 1]);
  p = (await call('PUT', `/api/projects/${id}`, { part: true, scenes: scenes.map((s, i) => ({ id: s, ...(i === 0 && { visual: 'Otto sits on a red box.' }) })) })).body;
  assert.deepEqual([p.review.scenes[0].cause.step, p.review.scenes[0].cause.why], ['picture', 'You changed what the scene shows.']);
  comfy.log.length = 0;
  p = await does(id, { kind: 'fix' });
  assert.deepEqual(jobs(), ['picture', 'clip']);
  assert.equal(p.scenes[0].visual, 'Otto sits on a red box.', 'their words are used word for word');
});

test('the same mistake in two scenes draws the character again once, for both of them', async () => {
  const now = getProject(id);
  const [otto] = now.assets.filter((a) => a.name === 'Otto');
  now.review[scenes[1]] = { state: 'wrong', mistakes: ['look'], choices: {}, note: '', picture: null, clip: null };
  now.review[scenes[0]] = { state: 'wrong', mistakes: ['look'], choices: {}, note: '', picture: null, clip: null };
  saveProject(now);
  comfy.log.length = 0;
  p = await does(id, { kind: 'fix' });
  assert.deepEqual(jobs(), ['picture', 'picture', 'picture', 'clip', 'clip'], 'one clean picture, then both scenes');
  const [then] = getProject(id).assets.filter((a) => a.name === 'Otto');
  assert.notEqual(then.made.file, otto.made.file);
  assert.ok(fs.existsSync(path.join(dir, 'data', 'projects', id, 'media', then.made.file)));
});

// Told "The camera slowly moves closer", the video AI came more than twice as close. Now the edit makes this move, see production/camera.js.
test('a scene from before the edit made the small camera move is told that the camera stands still, with its next clip', async () => {
  const now = getProject(id);
  Object.assign(now.scenes[1], { motion: 'Otto looks up. The camera slowly moves closer. A soft wind.' });
  now.scenes[1].plan.camera = 'push in';
  Object.assign(now.scenes[0], { motion: 'The camera races up into the sky.' });
  now.scenes[0].plan.camera = 'push in';
  saveProject(now);
  comfy.log.length = 0;
  await does(id, { kind: 'clip', sceneId: scenes[1] });
  assert.deepEqual(jobs(), ['clip']);
  const asked = JSON.stringify(comfy.log[0]);
  assert.match(asked, /Otto looks up\. The camera stands still\. A soft wind\./);
  assert.doesNotMatch(asked, /slowly moves closer/);
  assert.equal(getProject(id).scenes[1].motion, 'Otto looks up. The camera stands still. A soft wind.');
  await does(id, { kind: 'clip', sceneId: scenes[0] });
  assert.equal(getProject(id).scenes[0].motion, 'The camera races up into the sky.', 'what somebody wrote themselves stays');
});
