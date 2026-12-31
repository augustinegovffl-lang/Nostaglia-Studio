// Every kind of video has a voice of its own: which one, one take for a whole story, the time of every word, and what happens when it
// can't be asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';
import { fakeEleven, KEY, SEAN } from './fake-eleven.js';

const dir = sandbox();
const tools = fakeTools(dir, 'no');
const comfy = await fakeComfy(dir);
const { plan, asked, close } = await fakeEleven(dir);
const { createServer } = await import('../server.js');
const { VOICED, voiceFor } = await import('../src/voices.js');
const { perform } = await import('../src/elevenlabs.js');
const { pulseOf } = await import('../src/takes.js');
const { spokenOnly } = await import('../src/narration.js');
const { currentSpeech, speechKey, speechPlan } = await import('../src/media.js');
const store = await import('../src/storage.js');
const { narratorModel, narratorPython } = await import('../src/local.js');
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
const again = async (id, kind = 'video') => { await call('POST', `/api/projects/${id}/runs`, { kind }); return finished(id); };
const soundOf = (p, i) => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, 'media', p.media[p.scenes[i].id].speech.file);
const seconds = (file) => Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout);

const SNAIL = {
  title: 'The Last Runner', who: ['Otto = a tiny green snail with a cracked yellow shell and a blue headband'],
  plan: { Want: 'to cross one finish line, just once', Obstacle: 'a broom man rolls up the finish line', Worse: 'he crashes into the prizes and wears the gold cup', Turn: 'the crowd chases its cup, so the race goes on', Ending: 'Otto crosses the line first, backwards' },
  places: [{ name: 'the finish line', looks: 'a grassy hill with a white line across the path, two wooden posts and orange evening light' }],
  shots: [
    ['Nobody had told Otto that the race ended four hours ago.', 'curious, like a secret'],
    ['But the broom man is already rolling up the finish line.', 'worried'],
    ['So Otto lets go, crashes into the prizes and wears the cup.', 'fast, out of breath'],
    ['Otto crosses it first, backwards, and the winner calls it a tie.', 'deadpan'],
  ].map(([line, say], n) => ({ line, picture: `Otto sits on the hill, view ${n}.`, motion: `Otto stretches his neck, ${n}.`, scene: { who: ['Otto'], things: [], size: ['wide', 'close', 'medium', 'wide'][n] }, say })),
};

test('every kind of video has a voice of its own, and none that ElevenLabs takes away', () => {
  const ids = ['town', 'cartoon', 'cinematic', 'pov', 'custom'].map(voiceFor);
  assert.equal(new Set(ids).size, 5);
  assert.ok(ids.every((id) => /^eleven:\w{20}$/.test(id)));
  // Its default voices, which stop on 31 December 2026.
  const old = 'Xb7hH8MSUJpSbSDYk0k2 pqHfZKP75CvOlQylNhV4 nPczCjzI2devNBz1zQrb N2lVS1w4EtoT3dr4eOWO IKne3meq5aSn9XLyUdCD iP95p4xoKVk53GoZ742B onwK4e9ZLuTAKqWW03F9 cjVigY5qzO86Huf0OWal JBFqnCBsd6RMkjVDRZzb cgSgspJ2msm6clMCkdW9 FGY2WhTYpPnrIDTdsKH5 TX3LPaxmHKxFdv7VOQHJ pFZP5JQG7iQjIQuC4Bku XrExE9yKIg1WjnnlVkGX EXAVITQu4vr4xnSDxMaL bIHbv24MWmeRgasZH58o'.split(' ');
  const source = fs.readFileSync(new URL('../src/voices.js', import.meta.url), 'utf8');
  assert.deepEqual(old.filter((id) => source.includes(id)), []);
  assert.ok(Object.values(VOICED).every((k) => k.fits.length === 3 && k.line.length < 160));
});

let id;
test('without ElevenLabs a free voice steps in, and the video says so', async () => {
  tools.setAnswer(JSON.stringify(SNAIL));
  const { body } = await call('POST', '/api/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, then: 'video' });
  id = body.id;
  assert.equal(body.options.voice, voiceFor('cartoon'));
  const { run, p } = await finished(id);
  assert.equal(run.status, 'done', run.error);
  assert.equal(asked.length, 0);
  assert.match(p.exports[0].warnings.join(' '), /^A free voice on this Mac says the words, because ElevenLabs is not connected yet\..* to hear Jade\.$/);
  assert.equal(p.exports[0].key, p.filmKey, 'nothing went wrong, so the video counts as finished');
  assert.deepEqual([p.exports[0].voice.free, p.spare.why], [true, 'ElevenLabs is not connected yet']);
  // It can't act, but it does what it can with the directions: a secret is quiet and slow, and somebody who runs is fast.
  const [secret, , chase, dry] = p.scenes.map((s) => speechPlan(p, s)[0]);
  assert.ok(secret.gain < dry.gain && secret.speed < dry.speed && dry.speed < chase.speed && secret.pitch < chase.pitch);
  assert.ok(p.scenes.every((s) => currentSpeech(p, s)));
  // An older version read every line alike. What it said counts, until somebody wants the line another way.
  const [first] = p.scenes;
  p.media[first.id].speech.key = speechKey(p, { ...first, plan: { ...first.plan, say: '' } });
  assert.ok(currentSpeech(p, first));
  assert.equal(currentSpeech(p, { ...first, say: 'whispering' }), null);
});

test('every kind of video has a free voice of its own, and each of them can be heard', async () => {
  // A stand-in for the voices that the installer adds. It writes down what it was asked.
  const jobs = path.join(dir, 'narrator.jsonl');
  fs.mkdirSync(narratorModel(), { recursive: true });
  fs.writeFileSync(path.join(narratorModel(), 'model.onnx'), '');
  fs.mkdirSync(path.dirname(narratorPython()), { recursive: true });
  const before = fs.existsSync(narratorPython()) && fs.readFileSync(narratorPython());
  fs.rmSync(narratorPython(), { force: true });
  fs.writeFileSync(narratorPython(), `#!/usr/bin/env node
const job = JSON.parse(require('fs').readFileSync(0, 'utf8'));
require('fs').appendFileSync(${JSON.stringify(jobs)}, JSON.stringify(job) + '\\n');
for (const { out } of job.lines) require('child_process').execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=200:duration=2', '-ar', '48000', out]);
`, { mode: 0o755 });
  const asked = () => fs.readFileSync(jobs, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).at(-1);
  const kinds = async () => Object.fromEntries((await call('GET', '/api/voices')).body.kinds.map((k) => [k.id, k]));
  const { town, cartoon, cinematic, pov } = await kinds();
  assert.deepEqual([town, cartoon, cinematic, pov].map((k) => k.free), ['Town narrator', 'Bella (free)', 'Heart (free)', 'Michael (free)']);
  assert.ok(cartoon.frees.some((v) => v.id === 'Heart (free)' && v.name === 'Heart, a warm woman') && cartoon.frees.some((v) => v.id === 'Samantha'));
  const listen = (kind) => call('POST', '/api/voices/listen', { id: kind.free, line: kind.line, kind: kind.id });
  const { body: heard } = await listen(cartoon);
  assert.equal((await fetch(`${base}${heard.url}`)).status, 200);
  assert.deepEqual([asked().speaker, asked().bright, asked().lines[0].pitch, asked().lines[0].text], [2, false, 1.1, cartoon.line], 'a woman is only a little higher in a cartoon');
  await listen(town);
  assert.deepEqual([asked().speaker, asked().bright, asked().lines[0].pitch > 1.3], [11, true, true], 'the one that was chosen for the town by ear stays as he was');
  // Somebody likes another one better.
  assert.equal((await call('PUT', '/api/voices', { kind: 'cartoon', voice: 'Heart (free)' })).body.kinds.find((k) => k.id === 'cartoon').free, 'Heart (free)');
  assert.equal((await call('PUT', '/api/voices', { kind: 'cartoon', voice: 'Nobody' })).status, 404);
  tools.setAnswer(JSON.stringify(SNAIL));
  const { body } = await call('POST', '/api/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, then: 'write' });
  await finished(body.id);
  const { p } = await again(body.id, 'voice');
  assert.deepEqual([p.spare.voice, asked().speaker, asked().lines.length], ['Heart (free)', 3, 4]);
  // In a video from an older version the voice that began goes on, until the story is a new one.
  store.saveProject({ ...store.getProject(p.id), spare: { ...p.spare, voice: 'Town narrator' } });
  assert.deepEqual([(await again(p.id, 'voice')).p.spare.voice, asked().speaker], ['Town narrator', 11]);
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'write' });
  assert.equal((await finished(p.id)).p.spare, undefined);
  assert.deepEqual([(await again(p.id, 'voice')).p.spare.voice, asked().speaker], ['Heart (free)', 3]);
  fs.rmSync(path.join(narratorModel(), 'model.onnx'));
  if (before) fs.writeFileSync(narratorPython(), before, { mode: 0o755 }); else fs.rmSync(narratorPython());
});

test('one take for the whole story, every line with its direction, and every scene as long as its line', async () => {
  await call('PUT', '/api/voices', { key: KEY });
  let { p } = await finished(id);
  assert.notEqual(p.exports[0].key, p.filmKey, 'the right voice can be had now, so the video can be made again');
  plan.busy = 1; // asked too fast once
  plan.again = 'all'; // every last word is said twice, but written once
  let run;
  ({ run, p } = await again(id));
  delete plan.again;
  assert.equal(run.status, 'done', run.error);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].text, SNAIL.shots.map((s) => `[${s.say}] ${s.line}`).join('\n'));
  assert.deepEqual([asked[0].voice, asked[0].model_id], [voiceFor('cartoon').slice(7), 'eleven_v4']);
  assert.deepEqual(p.exports[0].warnings || [], []);
  assert.equal(p.spare, undefined);
  assert.deepEqual(p.exports[0].voice, { name: 'Jade', credits: asked[0].text.length });
  const said = p.scenes.map((s) => p.media[s.id].speech);
  said.forEach((s, i) => {
    assert.deepEqual(s.words.map((w) => w.text), SNAIL.shots[i].line.split(' '), 'the time of every word, without the directions');
    assert.ok(s.words.every((w, n) => w.end > w.start && (!n || w.start >= s.words[n - 1].end - 0.001)) && s.words.at(-1).end <= s.seconds + 0.001);
    assert.ok(Math.abs(seconds(soundOf(p, i)) - s.seconds) < 0.02);
    assert.ok(s.rest >= 0.06 && s.rest <= 0.4, `the voice's own pause: ${s.rest}`);
    // A breath belongs to the line after it. An echo of the last word would make a line at least 0.5 s longer.
    assert.ok(s.seconds - s.words.at(-1).end < 0.3 && s.words[0].start < 0.75, `nothing but the line and a breath: ${s.words[0].start}, ${s.words.at(-1).end} of ${s.seconds}`);
  });
});

test('one changed line is said alone, most of them are said all together, and going back is free', async () => {
  const before = asked.length;
  let { p } = await finished(id);
  const old = p.scenes.map((s) => p.media[s.id].speech.file);
  const put = (scenes) => call('PUT', `/api/projects/${id}`, { scenes });
  const words = p.scenes.map((s) => s.narration);
  await put(p.scenes.map((s, i) => (i === 1 ? { ...s, narration: 'But the broom man has nearly rolled up the line.', say: 'very quiet' } : s)));
  ({ p } = await again(id, 'voice'));
  assert.equal(asked.length, before + 1);
  assert.equal(asked.at(-1).text, '[very quiet] But the broom man has nearly rolled up the line.', 'what somebody chose counts more than the plan');
  assert.deepEqual(p.scenes.map((s, i) => p.media[s.id].speech.file === old[i]), [true, false, true, true]);
  await put(p.scenes.map((s, i) => ({ ...s, narration: words[i], say: '' })));
  ({ p } = await again(id, 'voice'));
  assert.equal(asked.length, before + 1, 'every line that was said is kept');
  await put(p.scenes.map((s, i) => (i < 3 ? { ...s, narration: `${s.narration} Really.` } : s)));
  ({ p } = await again(id, 'voice'));
  assert.equal(asked.length, before + 2);
  assert.equal(asked.at(-1).text.split('\n').length, 4, 'with most lines new, the feeling runs through all of them');
  assert.equal(p.voiceCredits, asked.reduce((n, a) => n + a.text.length, 0));
});

test('a voice that can not be asked right now is tried again with the next video', async () => {
  const before = asked.length;
  let { p } = await finished(id);
  plan.left = 20;
  await call('PUT', `/api/projects/${id}`, { scenes: p.scenes.map((s, i) => (i ? s : { ...s, narration: 'Nobody had told Otto anything about the end of the race.' })) });
  ({ p } = await again(id));
  assert.equal(asked.length, before);
  assert.match(p.exports[0].warnings.join(' '), /because your ElevenLabs plan has too few credits left this month\. It sounds flatter\. Make the video again later to hear Jade\./);
  assert.notEqual(p.exports[0].key, p.filmKey, 'the button to make it again stays');
  assert.ok(p.scenes.every((s) => p.media[s.id].speech.by !== 'eleven'), 'one voice for the whole video');
  plan.left = 100000;
  ({ p } = await again(id));
  assert.equal(asked.length, before + 1);
  assert.equal(asked.at(-1).text.split('\n').length, 1, 'the other lines were kept');
  assert.ok(p.scenes.every((s) => p.media[s.id].speech.by === 'eleven'));
  assert.deepEqual(p.exports[0].warnings || [], []);
});

test('what ElevenLabs calls a problem is passed on, but nothing that was sent', async () => {
  await call('PUT', '/api/voices', { key: KEY });
  // What stops somebody for good is said in plain words, with what to do, under its older name and under the one that it has since 2026.
  const plain = [
    [/^ElevenLabs had a problem \(400, model_not_found\)$/, { status: 'model_not_found' }],
    [/no credits left/, { http: 401, type: 'authentication_error', code: 'unauthorized', status: 'quota_exceeded' }, { http: 402, type: 'payment_required', code: 'insufficient_credits' }],
    [/three dots beside it.*Text to Speech to "Access", Voices to "Read" and User to "Access"/, { http: 401, type: 'authentication_error', code: 'unauthorized', status: 'missing_permissions' }, { http: 403, type: 'authorization_error', code: 'insufficient_permissions' }],
    [/plan does not let an app use this voice.*paid plans/, { http: 402, type: 'payment_required', code: 'paid_plan_required', status: 'payment_required' }, { http: 400, type: 'invalid_request', code: 'bad_request', status: 'free_users_not_allowed' }, { http: 403, type: 'authorization_error', code: 'subscription_required' }],
    [/such as a VPN/, { http: 401, status: 'detected_unusual_activity' }],
    [/goes on tomorrow/, { http: 429, type: 'rate_limit_error', code: 'daily_generation_limit_reached' }],
    [/did not accept the key/, { http: 401, type: 'authentication_error', code: 'invalid_api_key', status: 'invalid_api_key' }],
    [/^ElevenLabs had a problem \(403, forbidden\)$/, { http: 403, type: 'authorization_error', code: 'forbidden' }],
  ].flatMap(([sign, ...answers]) => answers.map((answer) => ({ sign, answer })));
  for (const row of plain) {
    plan.refuse = row.answer;
    row.said = await perform('My words.', path.join(dir, 'refused.mp3'), undefined, { id: 'v1', name: 'Sean' }).then(() => 'nothing', (err) => err.message);
  }
  plan.refuse = '';
  for (const { sign, answer, said } of plain) assert.match(said, sign, JSON.stringify(answer));
  assert.ok(plain.every(({ said }) => !said.includes('My words')));
});

test('stopping costs nothing: a video that is stopped before its voice asks for none, and one that goes on pays only once', async () => {
  tools.setAnswer(JSON.stringify(SNAIL));
  const { body: { id: other } } = await call('POST', '/api/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, then: 'write' });
  const { p: story } = await finished(other);
  await call('PUT', `/api/projects/${other}`, { scenes: story.scenes.map((s, i) => ({ ...s, narration: `${s.narration.replace(/\.$/, '')}, for the ${['first', 'second', 'third', 'last'][i]} time.` })) });
  const before = asked.length;
  // The other video is at work, so this one waits in line and is stopped there.
  await call('PUT', `/api/projects/${id}`, { scenes: (await finished(id)).p.scenes.map((s, i) => (i ? s : { ...s, narration: 'Nobody had told Otto that this race was over.' })) });
  await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  await call('POST', `/api/projects/${other}/runs`, { kind: 'video' });
  await call('POST', `/api/projects/${other}/stop`);
  assert.equal((await finished(other)).run.status, 'stopped');
  await finished(id);
  assert.equal(asked.length, before + 1, 'only the video that was not stopped');
  // Stopped while its voice is on the way. It is paid for by then, so it still arrives, and going on uses it.
  plan.slow = 2000;
  await call('POST', `/api/projects/${other}/runs`, { kind: 'video' });
  while (asked.length < before + 2) await new Promise((r) => { setTimeout(r, 5); });
  await call('POST', `/api/projects/${other}/stop`);
  assert.equal((await finished(other)).run.status, 'stopped');
  plan.slow = 0;
  const { p, run } = await again(other);
  assert.equal(run.status, 'done', run.error);
  assert.equal(asked.length, before + 2, 'what was paid for is used');
  assert.ok(p.scenes.every((s) => p.media[s.id].speech.by === 'eleven'));
});

test('a take that nobody waits for any more is still kept', async () => {
  const voice = { id: 'v1', name: 'Sean' };
  const target = path.join(dir, 'work', 'late.mp3');
  const notes = path.join(dir, 'work', 'late.json');
  const before = asked.length;
  const start = async (file, options) => {
    let stop;
    const waiting = perform('Some words.', file, (how) => { stop = how; }, voice, options);
    const asks = asked.length + 1;
    while (asked.length < asks) await new Promise((r) => { setTimeout(r, 5); });
    return { waiting, stop };
  };
  plan.slow = 500;
  const first = await start(target, { notes });
  first.stop();
  await assert.rejects(first.waiting, { message: 'it was stopped' });
  assert.ok(!fs.existsSync(target), 'nobody waited for it');
  const credits = 'Some words.'.length;
  assert.equal((await perform('Some words.', target, undefined, voice, { notes })).credits, credits, 'whoever asks again waits for the same take');
  assert.ok(fs.existsSync(target));
  assert.equal(JSON.parse(fs.readFileSync(notes, 'utf8')).credits, credits);
  assert.equal(asked.length, before + 1);
  // The video was deleted before it arrived.
  const second = await start(path.join(dir, 'gone', 'late.mp3'));
  second.stop();
  await assert.rejects(second.waiting, { message: 'it was stopped' });
  fs.rmSync(path.join(dir, 'gone'), { recursive: true });
  await new Promise((r) => { setTimeout(r, 1000); });
  assert.ok(!fs.existsSync(path.join(dir, 'gone')));
  // Stopped before anything was asked for.
  plan.slow = 0;
  const none = asked.length;
  await assert.rejects(perform('Some words.', path.join(dir, 'never.mp3'), (how) => how(), voice));
  await new Promise((r) => { setTimeout(r, 300); });
  assert.equal(asked.length, none, 'nothing is asked for, and nothing is paid');
});

test('a scene without a clip gets the length of its line', async () => {
  tools.setAnswer(JSON.stringify(SNAIL));
  const { body } = await call('POST', '/api/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, then: 'write' });
  const { p } = await finished(body.id);
  assert.deepEqual(p.scenes.map((s) => s.durationSec), [3.8, 3.8, 3.8, 3.8]);
  const after = (await again(body.id, 'voice')).p;
  // A clip can be 5 seconds long at most, and a line needs a breath before and after it.
  after.scenes.forEach((s) => { const { seconds: spoken } = after.media[s.id].speech; assert.equal(s.durationSec, Math.min(5, Math.ceil((spoken + 0.35) * 10) / 10), `${s.durationSec} for ${spoken}`); });
  assert.ok(after.scenes.some((s) => s.durationSec < 5));
});

test('a story of the town is one take too, and its own sounds stay', async () => {
  const before = asked.length;
  const script = 'In this town, you have to say "huss" before you sit down.\nMy uncle forgot, so the chair forgot him too.\nHuss, huss, huss, said the whole park bench.\nNow he eats his dinner standing up.';
  const { body } = await call('POST', '/api/projects', { idea: script, exact: true, mode: 'town', options: { look: 'town', voice: 'first' }, then: 'write' });
  assert.equal(body.options.voice, voiceFor('town'));
  const { p } = await finished(body.id);
  const last = p.scenes.findIndex((s) => /standing up/.test(s.narration));
  await call('PUT', `/api/projects/${p.id}`, { scenes: p.scenes.map((s, i) => (i === last ? { ...s, say: 'whispering' } : s)) });
  const { recordVoice, episodeOf } = await import('../src/town-episode.js');
  const store = await import('../src/storage.js');
const { narratorModel, narratorPython } = await import('../src/local.js');
  const project = store.getProject(p.id);
  const credits = await recordVoice(project, { acts: { voice: { id: 'x', name: 'Warren' }, lively: 0.6, pace: 3 }, onChild() {}, onStep() {} });
  assert.equal(asked.length, before + 1);
  assert.equal(credits, asked.at(-1).text.length);
  assert.doesNotMatch(asked.at(-1).text, /huss, huss/i, 'that word has a sound of its own');
  assert.match(asked.at(-1).text, /\[whispering\] Now he eats/);
  const episode = episodeOf(project);
  assert.ok(!episode.guessed && !episode.unmixed);
  assert.deepEqual(episode.words.map((w) => w.text), spokenOnly(script.replaceAll('\n', ' ')).split(' '));
  assert.ok(episode.words.every((w, i, all) => !i || w.start >= all[i - 1].start), 'in order');
});

test('a story of the town tells the voice how to say every line, and is asked about that only once', async () => {
  const lines = ['In this town, every yawn makes a hat fall down.', 'So nobody sleeps.', 'I yawned.', 'The mayor yelled, "My hat!"'];
  tools.setAnswer(JSON.stringify({ title: 'Hats', cast: {}, shots: lines.map((line, i) => ({ line, set: 'street', actors: [{ who: 'mayor', do: ['look', 'run', 'shrug', 'cheer'][i] }] })) }).replaceAll('": ', '":'));
  const { body } = await call('POST', '/api/projects', { idea: 'every yawn makes a hat fall down', sceneCount: 4, options: { kind: 'story', look: 'toys', voice: voiceFor('town') }, then: 'write' });
  let { p } = await finished(body.id);
  const tones = (project) => project.scenes.map((s) => s.say || '');
  assert.deepEqual(tones(p), ['', '', '', ''], 'nobody needs that before a voice that acts speaks');
  tools.asked();
  const before = asked.length;
  ({ p } = await again(p.id, 'voice'));
  assert.deepEqual(tones(p), ['calm, as if normal', 'dry', 'whispering', 'calm, as if normal']);
  assert.equal(asked.at(-1).text, p.scenes.map((s) => `[${s.say}] ${s.narration}`).join('\n'));
  assert.equal(tools.asked().filter((q) => /You direct the actor/.test(q)).length, 1);
  await call('PUT', `/api/projects/${p.id}`, { scenes: p.scenes.map((s, i) => ({ ...s, say: '', ...(i === 1 && { narration: 'So nobody goes to bed.' }) })) });
  ({ p } = await again(p.id, 'voice'));
  assert.deepEqual([asked.length, tones(p), tools.asked().length], [before + 2, ['', '', '', ''], 0], 'after that, whatever somebody changes counts');
});

test('a free voice follows the directions of a town story too, and a video from an older version keeps its voice', async () => {
  const lines = ['In this town, every yawn makes a hat fall down.', 'So nobody sleeps.', 'I yawned.', 'The mayor yelled, "My hat!"'];
  tools.setAnswer(JSON.stringify({ title: 'Hats', cast: {}, shots: lines.map((line) => ({ line, set: 'street', actors: [{ who: 'mayor', do: 'look' }] })) }).replaceAll('": ', '":'));
  const { body } = await call('POST', '/api/projects', { idea: 'every yawn makes a hat fall down', sceneCount: 4, options: { kind: 'story', look: 'toys', voice: 'Samantha' }, then: 'write' });
  await finished(body.id);
  const questions = () => tools.asked().filter((q) => /You direct the actor/.test(q)).length;
  questions();
  let { p } = await again(body.id, 'voice');
  assert.deepEqual([p.scenes.map((s) => s.say), questions()], [['calm, as if normal', 'dry', 'whispering', 'calm, as if normal'], 1]);
  const [, dry, whisper] = p.scenes.map((s) => speechPlan(p, s)[0]);
  assert.ok(whisper.gain < dry.gain && whisper.speed < dry.speed);
  // The next story in the same video gets directions of its own.
  await call('POST', `/api/projects/${p.id}/runs`, { kind: 'write' });
  ({ p } = await finished(p.id));
  assert.ok(p.scenes.every((s) => !s.say));
  ({ p } = await again(p.id, 'voice'));
  assert.deepEqual([p.scenes[2].say, questions()], ['whispering', 1]);
  const kept = store.getProject(p.id);
  delete kept.toned;
  for (const s of kept.scenes) delete s.say;
  kept.scenes[1].narration = 'So nobody goes to bed.';
  store.saveProject(kept);
  ({ p } = await again(p.id, 'voice'));
  assert.deepEqual([p.scenes.some((s) => s.say), questions()], [false, 0]);
});

test('a voice from the public library is added when the first request does not do it', async () => {
  Object.assign(plan, { strict: true, added: [], library: [{ voice_id: voiceFor('cartoon').slice(7), name: 'Jade - Upbeat and Natural', public_owner_id: 'owner' }] });
  const { p } = await finished(id);
  // A key that may only read can't add her.
  plan.readOnly = true;
  await assert.rejects(perform('Hello.', path.join(dir, 'added.mp3'), undefined, { id: voiceFor('cartoon').slice(7), name: 'Jade' }), { message: 'Jade is not in your voices yet, and this key may not add anybody. Open Voices on the ElevenLabs website, find "Jade - Upbeat and Natural" and add it to My Voices' });
  plan.readOnly = false;
  await call('PUT', `/api/projects/${id}`, { scenes: p.scenes.map((s, i) => (i ? s : { ...s, narration: 'Nobody ever tells Otto that a race has an end.' })) });
  const { run } = await again(id, 'voice');
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(plan.added, [voiceFor('cartoon').slice(7)]);
  plan.strict = false;
});

test('the voices can be heard and changed, and older videos keep theirs', async () => {
  const state = (await call('GET', '/api/voices')).body;
  assert.deepEqual(state.kinds.map((k) => k.id), ['town', 'cartoon', 'cinematic', 'pov', 'gaming', 'custom']);
  const cartoon = state.kinds.find((k) => k.id === 'cartoon');
  const [, other] = cartoon.choices;
  const before = asked.length;
  for (let i = 0; i < 2; i += 1) {
    const { body } = await call('POST', '/api/voices/listen', { id: other.id, line: cartoon.line });
    assert.equal((await fetch(base + body.url)).headers.get('content-type'), 'audio/mpeg');
  }
  assert.equal(asked.length, before + 1, 'the same line is never paid for twice');
  assert.equal((await (await fetch(base + (await call('POST', '/api/voices/listen', { id: other.id })).body.url)).text()), 'a sample');
  assert.equal((await call('PUT', '/api/voices', { kind: 'cartoon', voice: 'nobody' })).status, 404);
  await call('PUT', '/api/voices', { kind: 'cartoon', voice: other.id });
  assert.equal((await call('GET', '/api/choices')).body.fitting.cartoon, `eleven:${other.id}`);
  assert.equal((await finished(id)).p.options.voice, `eleven:${cartoon.now}`);
  // What somebody added on the website can be chosen too.
  plan.voices = [{ voice_id: 'mine', name: 'My own voice' }];
  await call('PUT', '/api/voices', { refresh: true });
  assert.equal((await call('PUT', '/api/voices', { kind: 'town', voice: 'mine' })).body.kinds[0].now, 'mine');
});

test('settings saved with the old voice get the one that fits, once', async () => {
  const { saveUsual, startIn } = await import('../src/modes.js');
  const file = path.join(process.env.NOSTALGIA_DATA_DIR, 'modes.json');
  const old = { look: 'clay', voice: 'Town narrator' };
  const preset = { id: 'my-1', name: 'Clay jokes', mode: 'cartoon', base: 'cartoon', kind: 'memory', setup: {}, options: old };
  fs.writeFileSync(file, JSON.stringify({ usual: { cartoon: { setup: {}, options: old } }, presets: [preset] }));
  const voice = (more) => startIn({ mode: 'cartoon', ...more }).options.voice;
  assert.deepEqual([voice(), voice({ preset: 'my-1' })], ['first', 'first']);
  saveUsual('cartoon', { setup: {}, options: old });
  assert.deepEqual([voice(), voice({ preset: 'my-1' })], ['Town narrator', 'first'], 'chosen again on purpose');
  saveUsual('cartoon', { setup: {}, options: { ...old, voice: voiceFor('cartoon') } });
  assert.equal(voice(), 'first', 'so that it follows the voice that is chosen for this kind of video later');
  fs.rmSync(file);
});

test('a voice that never changes is told apart from one that lives', () => {
  const line = (db, pace) => ({ db, pace });
  assert.deepEqual(pulseOf([line(-20, 3), line(-20, 3), line(-20, 3)]), { lines: 3, loudness: 0, pace: 0 });
  const alive = pulseOf([line(-18, 2.2), line(-24, 3.4), line(-20, 2.8), line(-26, 1.9)]);
  assert.ok(alive.loudness > 2.5 && alive.pace > 0.2);
  assert.equal(pulseOf([null, {}]), null);
});

test('whoever meets somebody of their own speaks with the voice of the gaming videos, all lines in one take, each as it is meant', async () => {
  const { createComposite } = await import('../src/composite/film.js');
  const { sanitizeScenes } = await import('../src/storyboard.js');
  const { kindOf } = await import('../src/voices.js');
  plan.voices = [SEAN]; // he is in their account, whatever the cases before this one did to it
  await call('PUT', '/api/voices', { key: KEY });
  const { id } = await createComposite({ title: 'A meeting', background: { place: 'evening-hill' } });
  assert.equal(kindOf(store.getProject(id)), 'custom', 'a scene of own files has no kind yet');
  const said = [['Otto... is it you?', 'quiet, hesitant voice, hardly believing it'], ["You're still here.", 'soft, slightly out of breath'], ['I... I kept the old map.', 'very quiet, trembling voice']];
  const project = store.getProject(id);
  const [{ composite }] = project.scenes;
  project.direction = { id: 'stranded', driver: null, vehicle: null, fuel: null };
  project.scenes = sanitizeScenes(said.map(([narration, say]) => ({ narration, say, composite: structuredClone(composite) })));
  project.options.voice = voiceFor(kindOf(project));
  store.saveProject(project);
  const before = asked.length;
  const { run, p } = await again(id, 'voice');
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(asked.slice(before).map((a) => [a.voice, a.text]), [['v1', said.map(([line, say]) => `[${say}] ${line}`).join('\n\n')]], 'Sean, asked once');
  assert.deepEqual(p.scenes.map((s) => !!p.shots[s.id].voice), [true, true, true]);
});
