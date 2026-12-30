import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { agree, sandbox } from './helpers.js';
import { fakeComfy, fakeTools, shotsAnswer } from './fake-ai.js';

const dir = sandbox();
const tools = fakeTools(dir, shotsAnswer(3));
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); comfy.close(); });

async function call(method, url, body, type) {
  const res = await fetch(base + url, {
    method, headers: { 'content-type': type || 'application/json' }, body: type ? body : body && JSON.stringify(body),
  });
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
const kinds = (from) => comfy.log.slice(from).map((g) => Object.values(g).map((n) => n.class_type).find((c) => /Runner(Generate|Edit)|LTX2MLXGenerate/.test(c)));
const fileOf = (p, url) => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, ...url.split('/').slice(3));

let id;

test('one request turns an idea into a finished video', async () => {
  const created = await call('POST', '/api/projects', { idea: 'A blanket fort', sceneCount: 3, then: 'video', options: { voice: 'Samantha' } });
  assert.equal(created.status, 201);
  id = created.body.id;
  const run = await finished(id);
  assert.equal(run.status, 'done', run.error);
  const p = await get(id);
  assert.equal(p.title, 'The blanket fort');
  assert.equal(p.options.year, 1998);
  assert.equal(p.notice, null);
  assert.deepEqual(kinds(0), ['RunnerGenerate', 'RunnerEdit', 'RunnerEdit', 'LTX2MLXGenerate', 'LTX2MLXGenerate', 'LTX2MLXGenerate']);
  const [film] = p.exports;
  assert.deepEqual(film.warnings, []);
  assert.equal(film.key, p.filmKey, 'the page knows the video is up to date');
  const info = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,nb_frames:format=duration', '-of', 'json', fileOf(p, film.url)], { encoding: 'utf8' }).stdout);
  const video = info.streams.find((s) => s.codec_type === 'video');
  assert.deepEqual([video.width, video.height], [1080, 1920]);
  assert.ok(info.streams.some((s) => s.codec_type === 'audio'));
  assert.ok(Math.abs(Number(info.format.duration) - 3 * (121 / 24)) < 0.3, info.format.duration);
});

test('video files can be read in parts, which Safari needs', async () => {
  const { exports: [film] } = await get(id);
  const res = await fetch(base + film.url, { headers: { range: 'bytes=0-1' } });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), `bytes 0-1/${film.bytes}`);
  assert.equal((await res.arrayBuffer()).byteLength, 2);
  assert.equal((await fetch(base + film.url, { headers: { range: `bytes=${film.bytes}-` } })).status, 416);
});

test('redoing one shot leaves the others alone, and can be undone', async () => {
  const before = await get(id);
  const sceneId = before.scenes[1].id;
  let from = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId, instruction: 'Remove the lamp' });
  assert.equal((await finished(id)).status, 'done');
  assert.match(Object.values(comfy.log.at(-2)).find((n) => n.class_type === 'RunnerEdit').inputs.prompt, /^Change image 1: Remove the lamp\./);
  let p = await get(id);
  assert.notEqual(p.shots[sceneId].picture, before.shots[sceneId].picture);
  assert.ok(p.shots[sceneId].clip && p.shots[sceneId].clip !== before.shots[sceneId].clip, 'it moved before, so it moves again');
  assert.deepEqual(kinds(from).slice(-1), ['LTX2MLXGenerate']);

  from = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  assert.equal((await finished(id)).status, 'done');
  assert.deepEqual(kinds(from), []);

  p = (await call('POST', `/api/projects/${id}/shots/${sceneId}/version`, { kind: 'picture', file: p.shots[sceneId].pictures[0].file })).body;
  assert.equal(p.shots[sceneId].picture, before.shots[sceneId].picture);
  assert.equal(p.shots[sceneId].clip, before.shots[sceneId].clip, 'the clip of that picture comes back too');
});

test('changing the text marks only that shot for making again', async () => {
  const p = await get(id);
  p.scenes[2].visual = 'The fort at night.';
  p.scenes[0].narration = 'New words.';
  const saved = (await call('PUT', `/api/projects/${id}`, { scenes: p.scenes })).body;
  assert.notEqual(saved.filmKey, saved.exports[0].key);
  assert.deepEqual(saved.scenes.map((s) => !!saved.shots[s.id].picture), [true, true, false]);
});

test('own photo, recorded voice and music are used', async () => {
  let p = await get(id);
  const sceneId = p.scenes[2].id;
  const wide = path.join(dir, 'wide.jpg');
  const sound = path.join(dir, 'voice.webm');
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=900x600', '-frames:v', '1', wide]);
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=500:duration=7', sound]);
  p = (await call('POST', `/api/projects/${id}/shots/${sceneId}/picture`, fs.readFileSync(wide), 'image/jpeg')).body;
  assert.ok(p.shots[sceneId].picture);
  p = (await call('POST', `/api/projects/${id}/shots/${sceneId}/recording`, fs.readFileSync(sound), 'audio/webm;codecs=opus')).body;
  assert.ok(p.shots[sceneId].recording);
  p = (await call('POST', `/api/projects/${id}/music?name=My%20song.webm`, fs.readFileSync(sound), 'audio/webm')).body;
  assert.equal(p.music.name, 'My song.webm');
  assert.equal((await call('POST', `/api/projects/${id}/shots/${sceneId}/picture`, 'not a picture', 'image/png')).status, 400);

  // Nothing could check the photo for a person, so it is only zoomed and never made to move.
  const from = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  const run = await finished(id);
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(kinds(from), []);
  const [film] = (await get(id)).exports;
  assert.ok(film.durationSec > 17 && film.durationSec < 18.5, `the 7 s recording holds its shot longer: ${film.durationSec}`);
});

test('a strange rule becomes a fast story, mostly from moving pictures', async () => {
  tools.setAnswer(shotsAnswer(9));
  const from = comfy.log.length;
  const { body } = await call('POST', '/api/projects', { idea: 'In this town, stairs need compliments', sceneCount: 14, then: 'video', options: { kind: 'story', look: 'cartoon', voice: 'Samantha', firstPerson: false } });
  const run = await finished(body.id);
  assert.equal(run.status, 'done', run.error);
  const p = await get(body.id);
  assert.equal(p.scenes.length, 9, 'a slightly short answer is still used');
  assert.equal(kinds(from).filter((k) => k === 'LTX2MLXGenerate').length, 2);
  const [first, second] = comfy.log.slice(from).map((g) => Object.values(g).find((n) => n.class_type === 'RunnerEdit')?.inputs);
  assert.equal(first, undefined, 'the first picture has nothing to copy yet');
  assert.match(second.prompt, /^Use image 1 only as the reference/);
  const [film] = p.exports;
  assert.deepEqual(film.warnings, []);
  // The fake voice speaks for 2.4 s per shot. Stories raise it, which shortens it, and leave almost no pause. Whispered lines are slower.
  assert.equal(p.options.pitch, 1.4);
  assert.deepEqual([...new Set(p.scenes.map((s) => s.say))], ['calm, as if normal', 'dry', 'whispering']);
  assert.ok(Math.abs(film.durationSec - 9 * (2.4 / 1.4 + 0.15)) < 2, String(film.durationSec));
  assert.equal((await call('PUT', `/api/projects/${p.id}`, { ...p, options: { ...p.options, pitch: 1 } })).body.options.pitch, 1);
  assert.notEqual((await get(p.id)).filmKey, film.key, 'another voice height means a new video');
});

test('an engine error is shown, and the next try carries on', async () => {
  tools.setAnswer(shotsAnswer(2));
  const { body } = await call('POST', '/api/projects', { idea: 'Fort two', sceneCount: 2 });
  assert.equal((await finished(body.id)).status, 'done');
  comfy.failNext = 'Out of memory';
  await call('POST', `/api/projects/${body.id}/runs`, { kind: 'pictures' });
  const failed = await finished(body.id);
  assert.equal(failed.status, 'failed');
  assert.match(failed.error, /Out of memory/);
  await call('POST', `/api/projects/${body.id}/runs`, { kind: 'pictures' });
  assert.equal((await finished(body.id)).status, 'done');
});

test('a run can be stopped, and a busy project is protected', async () => {
  const { body } = await call('POST', '/api/projects', { idea: 'Fort three', sceneCount: 2 });
  await finished(body.id);
  comfy.delay = 60000;
  assert.equal((await call('POST', `/api/projects/${body.id}/runs`, { kind: 'video' })).status, 202);
  assert.equal((await call('POST', `/api/projects/${body.id}/runs`, { kind: 'video' })).status, 409);
  assert.equal((await call('DELETE', `/api/projects/${body.id}`, {})).status, 409);
  await new Promise((r) => setTimeout(r, 200));
  await call('POST', `/api/projects/${body.id}/stop`, {});
  assert.equal((await finished(body.id)).status, 'stopped');
  comfy.delay = 30;
  assert.equal((await call('DELETE', `/api/projects/${body.id}`, {})).status, 200);
});

test('an unreadable answer falls back to the template and says so', async () => {
  tools.setAnswer('Sorry, no.');
  const from = comfy.log.length;
  const { body } = await call('POST', '/api/projects', { idea: 'Fort four', sceneCount: 9, then: 'video' });
  assert.equal((await finished(body.id)).status, 'done');
  const p = await get(body.id);
  assert.equal(p.scenes.length, 9);
  assert.match(p.notice, /built-in template/);
  assert.equal(comfy.log.length, from, 'no video is made from template shots without asking');
});

test('requests from other websites are refused', async () => {
  const { default: http } = await import('node:http');
  const status = await new Promise((resolve) => {
    http.get(`${base}/api/projects`, { headers: { host: 'evil.example' } }, (res) => { res.resume(); resolve(res.statusCode); });
  });
  assert.equal(status, 403);
});

test('somebody in a picture becomes the star of a whole video', async () => {
  tools.setAnswer(shotsAnswer(9));
  const from = comfy.log.length;
  const { body } = await call('POST', '/api/projects', { idea: 'My friend becomes the king of the ducks', sceneCount: 9, options: { kind: 'star', look: 'real', voice: 'Samantha' } });
  const picture = path.join(dir, 'friend.jpg');
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=orange:s=700x900', '-frames:v', '1', picture]);
  const sent = (await call('POST', `/api/projects/${body.id}/reference`, fs.readFileSync(picture), 'image/jpeg')).body;
  assert.ok(sent.referenceUrl);
  // Nothing could check this picture for a person, so it is treated as one.
  assert.equal(sent.options.person, true);
  assert.equal(sent.options.look, 'film3d');
  await call('POST', `/api/projects/${body.id}/runs`, { kind: 'write', then: 'video', count: 9 });
  assert.equal((await finished(body.id)).status, 'done');
  assert.deepEqual([...new Set(await agree(body.id, { call, finished }))], ['way', 'redraw', 'look'], 'nothing is drawn, copied or filmed without a yes');
  const run = await finished(body.id);
  assert.equal(run.status, 'done', run.error);
  const p = await get(body.id);
  assert.ok(p.starUrl);
  const edits = comfy.log.slice(from).flatMap((job) => Object.values(job)).filter((n) => n.class_type === 'RunnerEdit').map((n) => n.inputs.prompt);
  assert.match(edits[0], /^Turn the person in image 1 into an original made character/);
  assert.equal(edits.length, 1 + p.scenes.length, 'the star is drawn once, and every shot copies it');
  assert.ok(edits.slice(1).every((e) => /^Image 1 shows the main character/.test(e)));
  const asked = (await call('PUT', `/api/projects/${body.id}`, { options: { look: 'real', person: false } })).body;
  assert.equal(asked.options.look, 'film3d', 'a real person never gets the real life look');
});

test('a clip the person filmed keeps its length and gets music, even when nothing can listen', async () => {
  const { body } = await call('POST', '/api/projects', { idea: 'My clip', options: { kind: 'own', tune: 'piano' } });
  assert.equal(body.options.pitch, 1.4);
  assert.equal((await call('POST', `/api/projects/${body.id}/runs`, { kind: 'own' })).status, 400);
  const filmed = path.join(dir, 'filmed.mov');
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=640x360:r=30:d=2', '-f', 'lavfi', '-i', 'sine=frequency=300:duration=2', '-c:v', 'mpeg4', filmed]);
  assert.equal((await call('POST', `/api/projects/${body.id}/clip`, 'not a video', 'video/mp4')).status, 400);
  const sent = (await call('POST', `/api/projects/${body.id}/clip`, fs.readFileSync(filmed), 'video/quicktime')).body;
  assert.ok(sent.clipUrl);
  await call('POST', `/api/projects/${body.id}/runs`, { kind: 'own' });
  const run = await finished(body.id);
  assert.equal(run.status, 'done', run.error);
  const p = await get(body.id);
  const [film] = p.exports;
  assert.ok(Math.abs(film.durationSec - 2) < 0.15, `still 2 seconds: ${film.durationSec}`);
  assert.equal(film.key, p.filmKey);
  assert.match(film.warnings[0], /no captions/);
  assert.equal((await fetch(base + film.plainUrl)).status, 200, 'there is a version without music');

  // Music chosen once can play in every new short video.
  const song = path.join(dir, 'song.mp3');
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=500:duration=2', song]);
  assert.equal((await call('POST', `/api/projects/${body.id}/usual-music`, { on: true })).status, 400);
  await call('POST', `/api/projects/${body.id}/music?name=Mine.mp3`, fs.readFileSync(song), 'audio/mpeg');
  assert.equal((await call('POST', `/api/projects/${body.id}/usual-music`, { on: true })).body.usualMusic, true);
  const later = (await call('POST', '/api/projects', { idea: 'Another clip', options: { kind: 'own' } })).body;
  assert.equal(later.music.name, 'Mine.mp3');
  await call('POST', `/api/projects/${later.id}/usual-music`, { on: false });
  assert.equal((await call('POST', '/api/projects', { idea: 'One more', options: { kind: 'own' } })).body.music, undefined);
});
