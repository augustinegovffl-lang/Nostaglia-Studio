// The emotional narrator, against a stand-in for ElevenLabs: the key, the credits, one take for all lines, and the mix.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const KEY = `sk_${'b'.repeat(40)}`;
const LINES = ['[quiet] Hey, Bill.', "[soft nervous laugh] You don't remember me, do you?", '', '[shaky exhale] I brought the gas.'];
const dir = sandbox();
fakeTools(dir, JSON.stringify({
  title: 'Out of gas', same: '',
  shots: LINES.map((line, i) => ({ title: `Scene ${i + 1}`, picture: `HERO waits by an old jeep on a hillside of dry grass, view ${i + 1}.`, motion: 'The viewer walks closer. HERO tilts the head and nods slowly.', line })),
}));
const comfy = await fakeComfy(dir);

// A take in which every word is a tone of 0.3 s, a breath of noise comes before every line but the first, and lines are 1.2 s apart.
const plan = { left: 100000, voices: [{ voice_id: 'v2', name: 'Seana' }, { voice_id: 'v1', name: 'Sean - Expressive and Conversational' }], letters: true };
const asked = [];
function takeOf(text) {
  const [characters, starts, ends, sounds] = [[], [], [], []];
  let at = 0.2;
  for (const line of text.split('\n')) {
    if (sounds.length) { sounds.push(['anoisesrc=a=0.1', at - 0.45, 0.2]); }
    for (const part of line.split(/(\[[^\]]*\]|\s+)/).filter(Boolean)) {
      const word = !/^[[\s]/.test(part);
      for (const letter of part) { characters.push(letter); starts.push(at); ends.push(word ? at + 0.3 : at); }
      if (word) { sounds.push(['sine=frequency=300', at, 0.3]); at += 0.35; }
    }
    characters.push('\n'); starts.push(at); ends.push(at);
    at += 1.2;
  }
  const file = path.join(dir, 'take.mp3');
  const inputs = sounds.flatMap(([kind, , seconds]) => ['-f', 'lavfi', '-i', `${kind}:d=${seconds}`]);
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...inputs, '-filter_complex', `${sounds.map(([, from], i) => `[${i}]adelay=${Math.round(from * 1000)}:all=1[s${i}]`).join(';')};${sounds.map((_, i) => `[s${i}]`).join('')}amix=inputs=${sounds.length}:normalize=0[a]`, '-map', '[a]', file], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return { audio_base64: fs.readFileSync(file).toString('base64'), alignment: plan.letters ? { characters, character_start_times_seconds: starts, character_end_times_seconds: ends } : null };
}
const eleven = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const json = (status, data) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
  if (req.headers['xi-api-key'] !== KEY) return json(401, { detail: { status: 'invalid_api_key', message: `bad ${req.headers['xi-api-key']}` } });
  if (req.url === '/v1/user/subscription') return json(200, { character_count: 121000 - plan.left, character_limit: 121000 });
  if (req.url.startsWith('/v2/voices')) return json(200, { voices: plan.voices });
  asked.push({ url: req.url, ...JSON.parse(Buffer.concat(chunks)) });
  return json(200, takeOf(asked.at(-1).text));
}).listen(0, '127.0.0.1');
await new Promise((r) => eleven.once('listening', r));
process.env.NOSTALGIA_ELEVENLABS_URL = `http://127.0.0.1:${eleven.address().port}`;

const { createServer } = await import('../server.js');
const { findLines, placeLines, spokenOnly, wordsFromLetters } = await import('../src/narration.js');
const { sanitizeOptions } = await import('../src/storyboard.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); comfy.close(); eleven.close(); });

async function call(method, url, body) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
async function finished(id) {
  for (;;) {
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) {
      const p = (await call('GET', `/api/projects/${id}`)).body;
      if (run.status !== 'done' || !p.toApprove.length) return { run, p };
      await call('POST', `/api/projects/${id}/parts/approve`, {});
    }
    await new Promise((r) => setTimeout(r, 40));
  }
}
const media = (p, url) => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, 'media', path.basename(url));
const seconds = (file) => Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout);

test('only a gaming video has the narrator, and he is the only voice in it', () => {
  assert.equal(sanitizeOptions({ kind: 'nostalgia', narrator: true, voice: 'Samantha' }).voice, '');
  assert.equal(sanitizeOptions({ kind: 'memory', narrator: true, voice: 'Samantha' }).narrator, false);
  assert.equal(sanitizeOptions({ kind: 'nostalgia' }).narrator, false);
});

test('cues are never words, and lines are found when a word is heard wrongly', () => {
  assert.equal(spokenOnly('[hesitant] I just... [swallows] I stopped.'), 'I just... I stopped.');
  const letters = [...'[sad] Hi you'];
  const words = wordsFromLetters({ characters: letters, character_start_times_seconds: letters.map((_, i) => i), character_end_times_seconds: letters.map((_, i) => i + 1) });
  assert.deepEqual(words, [{ text: 'Hi', start: 6, end: 8 }, { text: 'you', start: 9, end: 12 }]);
  const heard = 'hey bell you do not remember me i brought the gas'.split(' ').map((text, i) => ({ text, start: i, end: i + 0.5 }));
  assert.deepEqual(findLines(['Hey, Bill.', "You don't remember me", '[breath] I brought the gas.'], heard).map((f) => f && [f.start, f.end]), [[0, 0.5], [2, 6.5], [7, 10.5]]);
  assert.equal(findLines(['Something else entirely.'], heard)[0], null);
});

test('a line that is too long for its scene moves the next one, never over it', () => {
  const { at, last } = placeLines([2, 7, 0, 3], [5, 5, 5, 5]);
  assert.deepEqual(at, [1, 5.5, null, 15.5]);
  assert.ok(Math.abs(last - 5.1) < 1e-6);
  const late = placeLines([4, 6, 4], [5, 5, 5]);
  assert.deepEqual(late.at.map((v) => Math.round(v * 10) / 10), [1, 5.7, 12.4]);
  assert.ok(Math.abs(late.last - 8) < 1e-6);
  assert.deepEqual(placeLines([0, 0], [5, 5]), { at: [null, null], last: 5 });
});

let id;
test('without a key a free voice of this computer says the lines, and the video says so', async () => {
  const { body } = await call('POST', '/api/projects', { idea: 'Bill runs out of gas and I bring him the can', mode: 'gaming', setup: { seconds: 20 }, options: { narrator: true }, then: 'pictures' });
  id = body.id;
  await finished(id);
  await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  const { run, p } = await finished(id);
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(p.scenes.map((s) => s.narration), LINES);
  assert.match(p.exports[0].warnings.join(' '), /^A free voice on this Mac says the narrator's lines, because ElevenLabs is not connected\./);
  assert.equal(p.exports[0].key, p.filmKey, 'nothing went wrong, so the video counts as finished');
  assert.deepEqual(p.scenes.map((s) => !!p.shots[s.id].take), LINES.map(Boolean), 'every line has a voice');
  assert.equal(asked.length, 0);
});

test('the key is tried first, kept private, and never comes back out', async () => {
  const wrong = await call('PUT', '/api/narrator', { key: 'sk_wrong_wrong_wrong_wrong' });
  assert.equal(wrong.status, 400);
  assert.match(wrong.body.error, /did not accept the key/);
  assert.doesNotMatch(wrong.body.error, /sk_wrong/);
  const [, sean] = plan.voices;
  plan.voices.pop();
  assert.match((await call('PUT', '/api/narrator', { key: KEY })).body.error, /add it to My Voices/);
  plan.voices.push(sean);
  const { body } = await call('PUT', '/api/narrator', { key: KEY });
  assert.equal(body.voice, sean.name);
  assert.doesNotMatch(JSON.stringify([body, (await call('GET', '/api/narrator')).body]), /sk_/);
  assert.equal(fs.statSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'elevenlabs.json')).mode & 0o777, 0o600);
});

test('with too few credits nothing is asked', async () => {
  plan.left = 50;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  const { p } = await finished(id);
  assert.match(p.exports[0].warnings.join(' '), /too few credits/);
  assert.equal(asked.length, 0);
  plan.left = 100000;
});

test('all lines are said in one take, each in its scene, and no clip is made again', async () => {
  const jobs = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  const { run, p } = await finished(id);
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(p.exports[0].warnings || [], []);
  assert.equal(comfy.log.length, jobs);
  assert.equal(asked.length, 1);
  assert.match(asked[0].url, /text-to-speech\/v1\/with-timestamps/);
  assert.equal(asked[0].model_id, 'eleven_v4');
  assert.equal(asked[0].text, [LINES[0], LINES[1], LINES[3]].join(' [long pause]\n'));
  const lengths = p.scenes.map((s) => p.shots[s.id].take && seconds(media(p, p.shots[s.id].take)));
  // Two words, then a breath with seven words, nothing, and a breath with four words.
  [0.65, 2.85, null, 1.8].forEach((length, i) => (length === null ? assert.equal(lengths[i], null) : assert.ok(Math.abs(lengths[i] - length) < 0.3, `line ${i}: ${lengths[i]}`)));
  const film = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, 'exports', p.exports[0].file);
  const level = (from, length) => Number(/mean_volume: (-?[\d.]+)/.exec(spawnSync('ffmpeg', ['-ss', from, '-t', length, '-i', film, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1]);
  const [spoken, between] = [level(1.05, 0.5), level(3, 1.5)];
  assert.ok(spoken > between + 4, `${spoken} over ${between}`);
  assert.ok(between > -45, `the world is still heard: ${between}`);
});

test('a film in one take has the narrator too, wherever its parts begin', async () => {
  for (const sceneId of ['over', 'finish']) {
    await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId });
    const { run } = await finished(id);
    assert.equal(run.status, 'done', run.error);
  }
  const { p } = await finished(id);
  assert.equal(asked.length, 1, 'the lines are there already');
  assert.deepEqual([p.exports[0].take, p.exports[0].warnings], [1, []]);
  // Three lines need longer than five seconds, so the last picture waits for them.
  const said = p.scenes.map((s) => p.shots[s.id].take && seconds(media(p, p.shots[s.id].take))).filter(Boolean).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(p.exports[0].durationSec - (1 + said + 2 * 0.7 + 1.6)) < 0.2, `${p.exports[0].durationSec} for ${said}`);
});

test('a changed line is a new take, the same lines are not, and a lost cut is not paid for twice', async () => {
  let { p } = await finished(id);
  await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  await finished(id);
  assert.equal(asked.length, 1);
  plan.letters = false; // and there is no listener here
  const scenes = p.scenes.map((s, i) => (i === 0 ? { ...s, narration: '[quiet] Hello, Bill.' } : s));
  await call('PUT', `/api/projects/${id}`, { scenes });
  for (let i = 0; i < 2; i += 1) {
    await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
    ({ p } = await finished(id));
    assert.match(p.exports[0].warnings.join(' '), /could not be found in the recording/);
  }
  assert.equal(asked.length, 2);
});

test('"Only on this Mac" asks nobody, and the real narrator comes back when it is switched off', async () => {
  plan.letters = true;
  assert.equal((await call('PUT', '/api/only-here', { on: true })).body.onlyHere, true);
  const before = asked.length;
  const scenes = (await finished(id)).p.scenes.map((s, i) => (i === 0 ? { ...s, narration: '[quiet] Hello again.' } : s));
  await call('PUT', `/api/projects/${id}`, { scenes });
  await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  let { p } = await finished(id);
  assert.equal(asked.length, before);
  assert.match(p.exports[0].warnings.join(' '), /A free voice .* because "Only on this Mac" is switched on\./);
  assert.equal(p.exports[0].key, p.filmKey);
  assert.equal((await call('PUT', '/api/narrator', { key: KEY })).status, 400);

  await call('PUT', '/api/only-here', { on: false });
  ({ p } = await finished(id));
  assert.notEqual(p.exports[0].key, p.filmKey, 'a better voice can be had, so the video can be made again');
  await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  ({ p } = await finished(id));
  assert.equal(asked.length, before + 1);
  assert.deepEqual(p.exports[0].warnings || [], []);
});
