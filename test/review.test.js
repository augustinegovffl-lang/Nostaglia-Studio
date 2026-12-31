// The review: somebody keeps a scene or says what is wrong with it, only that scene is made again, the one from before stays to compare
// with, and an earlier video can come back whole. The app never says yes by itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';
import { fakeEleven, KEY } from './fake-eleven.js';

const dir = sandbox();
const tools = fakeTools(dir, 'no');
const comfy = await fakeComfy(dir);
const { asked, close } = await fakeEleven(dir);
const { createServer } = await import('../server.js');
const { getProject } = await import('../src/storage.js');
const { causeOf } = await import('../src/repair.js');
const { mistakesFor } = await import('../public/review-words.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); comfy.close(); close(); });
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
const say = async (id, body) => (await call('POST', `/api/projects/${id}/review`, body)).body;
const files = (p) => p.review.scenes.map(({ picture, clip }) => ({ picture, clip }));
const states = (p) => p.review.scenes.map((s) => s.state);
const there = (p, url) => fs.existsSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, url.split(`${p.id}/`)[1]));

const SNAIL = {
  title: 'The Last Runner', who: ['Otto = a tiny green snail with a cracked yellow shell and a blue headband'],
  plan: { Want: 'to cross one finish line, just once', Obstacle: 'a broom man rolls up the finish line', Worse: 'he crashes into the prizes and wears the gold cup', Turn: 'the crowd chases its cup, so the race goes on', Ending: 'Otto crosses the line first, backwards' },
  places: [{ name: 'the finish line', looks: 'a grassy hill with a white line across the path, two wooden posts and orange evening light' }],
  shots: [
    ['Nobody had told Otto that the race ended four hours ago.', 'curious, like a secret'],
    ['But the broom man is already rolling up the finish line.', 'worried'],
    ['So Otto lets go, crashes into the prizes and wears the cup.', 'fast, out of breath'],
    ['Otto crosses it first, backwards, and the winner calls it a tie.', 'deadpan'],
  ].map(([line, how], n) => ({ line, picture: `Otto sits on the hill, view ${n}.`, motion: `Otto stretches his neck, ${n}.`, scene: { who: ['Otto'], things: [], size: ['wide', 'close', 'medium', 'wide'][n] }, say: how })),
};

let id;
let p;
let scenes;
test('a finished video is measured, and still nobody has looked at it', async () => {
  await call('PUT', '/api/voices', { key: KEY });
  tools.setAnswer(JSON.stringify(SNAIL));
  id = (await call('POST', '/api/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, then: 'video' })).body.id;
  ({ p } = await finished(id));
  scenes = p.scenes.map((s) => s.id);
  assert.deepEqual(states(p), ['open', 'open', 'open', 'open']);
  assert.deepEqual(p.review.counts, { all: 4, made: 4, kept: 0, wrong: 0, stuck: 0, again: 0, open: 4 });
  for (const s of p.review.scenes) {
    assert.ok(there(p, s.moments), 'eight moments side by side');
    assert.ok(Array.isArray(s.measured));
    assert.match(s.close[0], /^There is exactly one Otto, and nobody else\.$/);
    assert.deepEqual(s.like.map((l) => l.name), ['Otto', 'the finish line']);
    assert.ok(there(p, s.like[0].url));
    assert.equal(s.film.url, p.exports[0].url);
    assert.ok(s.film.to > s.film.from);
  }
  assert.ok(Array.isArray(p.exports[0].seen.problems) && Number.isFinite(p.exports[0].seen.loudness), 'the finished file was measured');
  const { stages } = (await call('GET', `/api/projects/${id}/stages`)).body;
  assert.equal(stages.length, 10);
  assert.ok(stages.every((s) => s.ready), stages.filter((s) => !s.ready).map((s) => s.name).join());
  assert.match(stages.at(-1).problems.map((x) => x.text).join(' '), /Nobody has looked at scenes 1, 2, 3 and 4 yet\./);
});

test('a scene that somebody keeps stays as it is, whatever changes around it', async () => {
  const before = files(p);
  p = await say(id, { sceneId: scenes[0], state: 'kept' });
  assert.deepEqual(states(p), ['kept', 'open', 'open', 'open']);
  p = (await call('PUT', `/api/projects/${id}`, { options: { ...p.options, look: 'clay' } })).body;
  assert.deepEqual(files(p).map((f) => !!f.clip), [true, false, false, false]);
  assert.deepEqual(files(p)[0], before[0]);
  p = (await call('PUT', `/api/projects/${id}`, { options: { ...p.options, look: 'cartoon' } })).body;
  assert.deepEqual(files(p), before);
  // Changing what is seen in it by hand opens it again, other words don't.
  const change = (what) => call('PUT', `/api/projects/${id}`, { part: true, scenes: scenes.map((s, i) => ({ id: s, ...(i === 0 && what) })) });
  p = (await change({ title: 'The hill' })).body;
  assert.equal(states(p)[0], 'kept');
  const { visual } = p.scenes[0];
  p = (await change({ visual: `${visual} It rains.` })).body;
  assert.equal(states(p)[0], 'open');
  p = (await change({ visual })).body;
  assert.deepEqual(files(p), before);
  p = await say(id, { sceneId: scenes[0], state: 'kept' });
});

test('only the scene with a mistake is made again, and both versions can be compared', async () => {
  const before = files(p);
  const { motion } = p.scenes[1];
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'fix' })).status, 409, 'nothing is noted yet');
  assert.equal((await call('POST', `/api/projects/${id}/review`, { sceneId: scenes[1], state: 'wrong' })).status, 400, 'something has to be wrong');
  p = await say(id, { sceneId: scenes[1], state: 'wrong', mistakes: ['move', 'rubbish'], note: 'he should crawl, not jump' });
  assert.deepEqual([states(p)[1], p.review.scenes[1].mistakes, p.review.scenes[1].note], ['wrong', ['move'], 'he should crawl, not jump']);
  tools.setAnswer(JSON.stringify({ motion: 'Otto crawls slowly up the hill.' }));
  comfy.log.length = 0;
  p = await does(id, { kind: 'fix' });
  assert.equal(comfy.log.length, 1, 'one clip and no picture');
  assert.equal(p.scenes[1].motion, 'Otto crawls slowly up the hill.');
  assert.deepEqual(states(p), ['kept', 'again', 'open', 'open'], 'made again is not the same as good');
  const now = files(p);
  assert.deepEqual([now[0], now[2], now[3]], [before[0], before[2], before[3]]);
  assert.equal(now[1].picture, before[1].picture);
  assert.notEqual(now[1].clip, before[1].clip);
  assert.equal(p.review.scenes[1].before.clip, before[1].clip);
  assert.ok(there(p, before[1].clip));
  assert.equal(p.exports.length, 2, 'the video was put together again');
  assert.equal(p.exports[0].key, p.filmKey);
  // The one from before was better after all: its clip and its words come back.
  p = await say(id, { sceneId: scenes[1], state: 'kept', old: true });
  assert.deepEqual([files(p)[1], p.scenes[1].motion, states(p)[1]], [before[1], motion, 'kept']);
  assert.notEqual(p.exports[0].key, p.filmKey, 'the finished video still has the other one');
  comfy.log.length = 0;
  p = await does(id, { kind: 'video' });
  assert.equal(comfy.log.length, 0);
  assert.deepEqual(files(p), before);
});

test('a wrong picture is painted again first, and then moves again', async () => {
  const before = files(p);
  const was = p.scenes[2];
  p = await say(id, { sceneId: scenes[2], state: 'wrong', mistakes: ['twice', 'frame'], choices: { frame: 'closer' } });
  comfy.log.length = 0;
  p = await does(id, { kind: 'fix' });
  assert.equal(comfy.log.length, 2);
  assert.match(p.scenes[2].visual, /^There is exactly one Otto in the picture\./);
  assert.deepEqual([was.plan.size, p.scenes[2].plan.size], ['medium', 'close']);
  assert.match(p.scenes[2].visual, /Close-up of Otto/);
  assert.doesNotMatch(p.scenes[2].visual, /Medium shot/);
  const now = files(p);
  assert.deepEqual([now[0], now[1], now[3]], [before[0], before[1], before[3]]);
  assert.notEqual(now[2].picture, before[2].picture);
  assert.notEqual(now[2].clip, before[2].clip);
  // Still wrong: noted once more, and this time nothing about it can be said, so only the seed changes.
  p = await say(id, { sceneId: scenes[2], state: 'wrong', mistakes: ['look'] });
  p = await does(id, { kind: 'fix' });
  assert.equal(p.review.scenes[2].before.picture, now[2].picture);
  assert.notEqual(files(p)[2].picture, now[2].picture);
  p = await say(id, { sceneId: scenes[2], state: 'kept' });
  assert.equal(p.review.scenes[2].before, null);
});

test('one thing that is wrong in a good picture is put right alone, and the rest of it stays', async () => {
  const before = files(p);
  tools.setAnswer('Order: The headband on the head of Otto is red.');
  p = await say(id, { sceneId: scenes[1], state: 'wrong', mistakes: ['look'], note: 'his headband should be red' });
  assert.deepEqual([p.review.scenes[1].cause.step, p.review.scenes[1].cause.why], ['touch', 'The rest of the picture is right, so only this one thing is changed in it.']);
  comfy.log.length = 0;
  comfy.uploads.clear();
  p = await does(id, { kind: 'fix' });
  assert.equal(comfy.log.length, 2, 'the picture, and then its clip');
  const { prompt } = Object.values(comfy.log[0]).find((n) => n.inputs.prompt).inputs;
  assert.match(prompt, /^Image 1 is a frame of a film\. Keep the whole picture exactly as it is: .* Change only one thing in it: The headband on the head of the snail is red\./);
  const [shown, ...more] = Object.values(comfy.log[0]).filter((n) => n.class_type === 'LoadImage');
  assert.equal(more.length, 0, 'only the picture itself is copied');
  const old = fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, before[1].picture.split(`${id}/`)[1]));
  assert.ok(fs.readFileSync(path.join(dir, `up-${shown.inputs.image}`)).subarray(0, old.length).equals(old));
  assert.match(p.scenes[1].visual, /headband should be red/, 'the clip has to know it as well');
  const now = files(p);
  assert.deepEqual([now[0], now[2], now[3]], [before[0], before[2], before[3]]);
  assert.ok(now[1].picture !== before[1].picture && now[1].clip !== before[1].clip);
  assert.equal(p.review.scenes[1].before.picture, before[1].picture, 'both can be compared');
  assert.equal(getProject(id).review[scenes[1]].touch, undefined);
  // It is still blue. The next try paints a new picture, as before.
  p = await say(id, { sceneId: scenes[1], state: 'wrong', mistakes: ['look'], note: 'his headband should be red' });
  assert.deepEqual([p.review.scenes[1].cause.step, p.review.scenes[1].cause.why], ['picture', 'Changing only that in the picture did not help. This comes from the picture that the scene begins with.']);
  // A note about all of it is never about one thing.
  p = await say(id, { sceneId: scenes[1], state: 'kept', old: true });
  p = await say(id, { sceneId: scenes[1], state: 'wrong', mistakes: [], note: 'it is way too dark' });
  assert.equal(p.review.scenes[1].cause.step, 'picture');
  p = await say(id, { sceneId: scenes[1], state: 'kept' });
  tools.setAnswer(JSON.stringify(SNAIL));
});

test('somebody who looks different gets their own looks again in the same picture', async () => {
  const before = files(p);
  const { visual } = p.scenes[3];
  p = await say(id, { sceneId: scenes[3], state: 'wrong', mistakes: ['look'] });
  assert.deepEqual([p.review.scenes[3].cause.step, p.review.scenes[3].cause.why], ['touch', 'The rest of the picture is right, so only Otto is painted again in it, copied from the clean picture.']);
  comfy.log.length = 0;
  p = await does(id, { kind: 'fix' });
  assert.equal(comfy.log.length, 2, 'the picture, and then its clip');
  const { prompt } = Object.values(comfy.log[0]).find((n) => n.inputs.prompt).inputs;
  assert.match(prompt, /and the pose of everything in it, the light and the colours\. Change only one thing in it: The snail is the one from image 2, a tiny green snail with a cracked yellow shell and a blue headband\. The head, the face, /);
  // First the picture itself, then the clean picture.
  const media = (file) => fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, file));
  const sent = Object.values(comfy.log[0]).filter((n) => n.class_type === 'LoadImage').map((n) => fs.readFileSync(path.join(dir, `up-${n.inputs.image}`)));
  const [shown, clean] = [before[3].picture.split(`${id}/`)[1], `media/${getProject(id).assets.find((x) => x.name === 'Otto').made.file}`].map(media);
  assert.equal(sent.length, 2);
  assert.ok(sent[0].subarray(0, shown.length).equals(shown) && sent[1].subarray(0, clean.length).equals(clean));
  assert.equal(p.scenes[3].visual, visual, 'the words were right');
  assert.deepEqual(files(p).slice(0, 3), before.slice(0, 3));
  // Two different mistakes in one picture are not one thing.
  p = await say(id, { sceneId: scenes[3], state: 'kept', old: true });
  p = await say(id, { sceneId: scenes[3], state: 'wrong', mistakes: ['look', 'twice'] });
  assert.ok(['picture', 'words'].includes(p.review.scenes[3].cause.step), p.review.scenes[3].cause.why);
  // With two gulls in a picture the real model took both away, so what is there twice is never put right alone.
  const reason = async (note) => { p = await say(id, { sceneId: scenes[3], state: 'wrong', mistakes: [], note }); return p.review.scenes[3].cause; };
  assert.equal((await reason('there are two snails')).step, 'picture');
  assert.match((await reason('he looks different here')).why, /only Otto is painted again in it/);
  assert.match((await reason("that's not Otto, wrong face")).why, /only Otto is painted again in it/);
  assert.match((await reason('his headband should be a different colour')).why, /only this one thing is changed in it/);
  p = await say(id, { sceneId: scenes[3], state: 'kept' });
});

test('a line is said again with a direction, and the scene keeps its picture and its clip', async () => {
  const before = files(p);
  const voice = p.review.scenes[3].voice;
  p = await say(id, { sceneId: scenes[3], state: 'wrong', mistakes: ['voice'], choices: { voice: 'livelier' } });
  asked.length = 0;
  comfy.log.length = 0;
  p = await does(id, { kind: 'fix' });
  assert.equal(comfy.log.length, 0);
  assert.equal(asked.length, 1);
  assert.match(asked[0].text, /^\[excited, full of energy\] Otto crosses it first/);
  assert.deepEqual(files(p), before);
  assert.notEqual(p.review.scenes[3].voice, voice);
  assert.equal(p.review.scenes[3].before.voice, voice);
  assert.ok(there(p, voice), 'the line from before can still be heard');
  p = await say(id, { sceneId: scenes[3], state: 'kept', old: true });
  assert.equal(p.review.scenes[3].voice, voice);
  asked.length = 0;
  p = await does(id, { kind: 'video' });
  assert.equal(asked.length, 0, 'the old line is not paid for again');
});

test('a clip that crackles goes on without its own sound, and keeps its picture and its movement', async () => {
  const before = files(p);
  assert.ok(p.review.scenes[1].can.includes('sound'));
  // Nobody has to find the right button: what somebody writes about it is understood.
  p = await say(id, { sceneId: scenes[1], state: 'wrong', note: 'Sound is broken. It\'s like crackling.' });
  assert.deepEqual([p.review.scenes[1].mistakes, p.review.scenes[1].cause], [['sound'], { step: 'cut', why: 'Only the sound is wrong, so this scene goes on without it.' }]);
  comfy.log.length = 0;
  p = await does(id, { kind: 'fix' });
  assert.equal(comfy.log.length, 0);
  assert.deepEqual(files(p), before);
  assert.deepEqual([p.scenes[1].edit, p.review.scenes[1].hushed, p.exports[0].key], [{ sound: 'off' }, true, p.filmKey]);
  assert.ok(!p.review.scenes[1].can.includes('sound'), 'there is no other sound left in it');
  p = await say(id, { sceneId: scenes[1], state: 'kept', old: true });
  assert.deepEqual([p.scenes[1].edit, p.review.scenes[1].hushed], [undefined, undefined], 'and it comes back when somebody wants it');
  p = await does(id, { kind: 'video' });
});

test('what only the editing decides needs no picture and no clip', async () => {
  p = await say(id, { sceneId: scenes[3], state: 'wrong', mistakes: ['words', 'cut'], choices: { words: 'off', cut: 'longer' } });
  comfy.log.length = 0;
  p = await does(id, { kind: 'fix' });
  assert.equal(comfy.log.length, 0);
  assert.deepEqual(p.scenes[3].edit, { words: 'off', cut: 1 });
  p = await say(id, { sceneId: scenes[3], state: 'kept', old: true });
  assert.equal(p.scenes[3].edit, undefined);
});

test('one scene made again by its own button opens it, and can be compared too', async () => {
  const before = files(p);
  p = await say(id, { sceneId: scenes[0], state: 'kept' });
  p = await does(id, { kind: 'clip', sceneId: scenes[0] });
  assert.equal(states(p)[0], 'again');
  assert.notEqual(files(p)[0].clip, before[0].clip);
  assert.equal(p.review.scenes[0].before.clip, before[0].clip);
  // When that fails, the scene is as it was, and still kept.
  p = await say(id, { sceneId: scenes[0], state: 'kept' });
  const kept = files(p)[0];
  comfy.failNext = 'not enough memory';
  await call('POST', `/api/projects/${id}/runs`, { kind: 'clip', sceneId: scenes[0] });
  let run;
  ({ run, p } = await finished(id));
  assert.equal(run.status, 'failed');
  assert.deepEqual([states(p)[0], files(p)[0]], ['kept', kept]);
});

test('a fix that was interrupted goes on where it stopped, and changes the words only once', async () => {
  p = await say(id, { sceneId: scenes[1], state: 'wrong', mistakes: ['look'], note: 'his shell is red' });
  tools.setAnswer(JSON.stringify({ picture: 'Otto with his cracked yellow shell sits on the hill.' }));
  comfy.failNext = 'not enough memory';
  await call('POST', `/api/projects/${id}/runs`, { kind: 'fix' });
  let run;
  ({ run, p } = await finished(id));
  assert.equal(run.status, 'failed');
  assert.deepEqual([states(p)[1], p.review.scenes[1].working], ['wrong', true]);
  assert.equal(p.scenes[1].visual, 'Otto with his cracked yellow shell sits on the hill.');
  tools.setAnswer(JSON.stringify({ picture: 'Something else.' }));
  p = await does(id, { kind: 'fix' });
  assert.equal(p.scenes[1].visual, 'Otto with his cracked yellow shell sits on the hill.');
  assert.equal(states(p)[1], 'again');
  p = await say(id, { sceneId: scenes[1], state: 'kept' });
});

test('an earlier video comes back with its words, settings and scenes', async () => {
  const { films } = p.review;
  assert.ok(films.length >= 5);
  const first = films.at(-1);
  assert.equal(first.gone, null);
  assert.match(films.at(-2).changed.join(' '), /^Scene \d made again$/); // ten of them are kept
  const words = () => p.scenes.map((s) => s.visual);
  const [now, were] = [files(p), words()];
  p = (await call('POST', `/api/projects/${id}/back`, { file: first.file })).body;
  assert.equal(p.exports[0].file, first.file);
  assert.equal(p.exports[0].key, p.filmKey, 'nothing has to be made again');
  assert.notDeepEqual(words(), were);
  assert.notDeepEqual(files(p), now);
  assert.ok(p.review.scenes.every((s) => s.film && there(p, s.clip)));
  // And back to the newest one, with what was kept in it.
  p = (await call('POST', `/api/projects/${id}/back`, { file: films[0].file })).body;
  assert.equal(p.exports[0].file, films[0].file);
  assert.deepEqual([files(p)[2], words()], [now[2], were]);
  assert.equal(states(p)[2], 'kept');
});

test('nothing was ever kept without somebody saying so', () => {
  const said = getProject(id).review;
  for (const r of Object.values(said)) if (r.state === 'kept') assert.ok(r.at && (r.picture || r.clip));
  const source = ['runs', 'media', 'shot-files', 'take', 'one-take'].map((f) => fs.readFileSync(new URL(`../src/${f}.js`, import.meta.url), 'utf8')).join('\n');
  assert.doesNotMatch(source, /state: 'kept'/, 'only somebody\'s own answer in the review, or an earlier video that comes back, sets it');
});

test('what can be wrong depends on how a video is made', () => {
  assert.deepEqual(mistakesFor({ talks: true, captions: true }), ['look', 'twice', 'place', 'frame', 'move', 'voice', 'words', 'cut']);
  assert.deepEqual(mistakesFor({ film: true, stage: true, talks: true, captions: true }), ['frame', 'move', 'voice']);
  assert.ok(mistakesFor({ heard: true }).includes('sound'), 'only where the app can take out the sound of a clip');
  assert.deepEqual(mistakesFor({ stage: true, talks: false, captions: true }), ['words', 'cut']);
});

test('what somebody draws over goes away, and the rest of the picture stays dot for dot', async () => {
  tools.setAnswer(JSON.stringify(SNAIL));
  const { body: { id: other } } = await call('POST', '/api/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, then: 'pictures' });
  let { p: v } = await finished(other); // only its pictures are painted yet
  const at = v.scenes[2].id;
  const before = files(v);
  assert.ok(v.review.scenes.every((s) => s.draw && s.picture && !s.clip), 'the app painted these pictures, so they can be drawn over');
  const all = []; for (let y = 0; y <= 1; y += 0.03) for (let x = 0; x <= 1; x += 0.05) all.push([x, y, 0.05]);
  assert.match((await say(other, { sceneId: at, state: 'wrong', spots: all })).error, /Draw over a smaller part/);
  v = await say(other, { sceneId: at, state: 'wrong', spots: [0.1, 0.13, 0.16, 0.19].map((x) => [x, 0.15, 0.04]), instead: 'a red balloon' });
  let mine = v.review.scenes[2];
  assert.deepEqual([mine.state, mine.over, mine.spots.length, mine.cause.step], ['wrong', 'a red balloon', 4, 'touch']);
  comfy.log.length = 0;
  v = await does(other, { kind: 'fix' });
  const { prompt } = Object.values(comfy.log[0]).find((n) => n.inputs.prompt).inputs;
  assert.match(prompt, /a plain grey shape at the top left covers one part of it\. .* is now this: a red balloon\./);
  assert.equal(Object.values(comfy.log[0]).filter((n) => n.class_type === 'LoadImage').length, 1, 'only the picture itself is copied');
  mine = v.review.scenes[2];
  assert.deepEqual([mine.state, mine.over, mine.spots, mine.before.picture], ['again', 'a red balloon', undefined, before[2].picture]);
  assert.deepEqual([0, 1, 3].map((n) => files(v)[n].picture), [0, 1, 3].map((n) => before[n].picture), 'nothing else was painted again');
  // Far away from the spot it is the old picture, and at the spot it is not.
  const pixels = (url) => spawnSync('ffmpeg', ['-loglevel', 'error', '-i', path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', other, url.split(`${other}/`)[1]), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 2 ** 27 }).stdout;
  const [was, is] = [pixels(before[2].picture), pixels(mine.picture)];
  assert.equal(is.length, was.length);
  assert.ok(is.subarray(is.length / 2).equals(was.subarray(was.length / 2)), 'the lower half was not touched');
  assert.ok(!is.equals(was));
  // Another picture was chosen since then, so what was drawn has nothing to do with it any more.
  v = await say(other, { sceneId: at, state: 'wrong', spots: [[0.5, 0.5, 0.05]] });
  assert.equal(v.review.scenes[2].cause.step, 'touch');
  assert.equal(causeOf(getProject(other), getProject(other).scenes[2], { ...getProject(other).review[at], picture: 'another.png' }).step, 'clip');
});
