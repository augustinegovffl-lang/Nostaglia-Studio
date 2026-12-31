// The emotional narrator, against a stand-in for ElevenLabs: the key, the credits, one take for all lines, and the mix.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';
import { fakeEleven, KEY, SEAN } from './fake-eleven.js';

const LINES = ['[quiet] Hey, Otto.', "[soft nervous laugh] You don't remember me, do you?", '', '[shaky exhale] I brought the gas.'];
const dir = sandbox();
fakeTools(dir, JSON.stringify({
  title: 'Out of gas', same: '',
  shots: LINES.map((line, i) => ({ title: `Scene ${i + 1}`, picture: `HERO waits by an old jeep on a hillside of dry grass, view ${i + 1}.`, motion: 'The viewer walks closer. HERO tilts the head and nods slowly.', line })),
}));
const comfy = await fakeComfy(dir);

const { plan, asked, close } = await fakeEleven(dir);

const { createServer } = await import('../server.js');
const { findLines, laughsIn, onlyWritten, placeLines, spokenOnly, wordsFromLetters } = await import('../src/narration.js');
const { RATE } = await import('../src/mix.js');
const { sanitizeOptions } = await import('../src/storyboard.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); comfy.close(); close(); });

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
  const heard = 'hey otta you do not remember me i brought the gas'.split(' ').map((text, i) => ({ text, start: i, end: i + 0.5 }));
  assert.deepEqual(findLines(['Hey, Otto.', "You don't remember me", '[breath] I brought the gas.'], heard).map((f) => f && [f.start, f.end]), [[0, 0.5], [2, 6.5], [7, 10.5]]);
  assert.equal(findLines(['Something else entirely.'], heard)[0], null);
});

// A voice that acts says a name once more now and then, a second later.
test('a word that the voice says once more is left out, a breath, a laugh and a real pause stay', () => {
  const take = (long, ...parts) => {
    const sound = new Float32Array(long * RATE);
    for (const [from, to, loud = 0.2, kind = 'voice'] of parts) {
      for (let k = Math.round(from * RATE); k < to * RATE; k += 1) sound[k] = loud * (kind === 'voice' ? Math.sin((k / RATE) * 2 * Math.PI * 160) + 0.5 * Math.sin((k / RATE) * 2 * Math.PI * 320) : 2 * Math.random() - 1);
    }
    return sound;
  };
  const words = [{ text: 'Wait...', start: 0.2, end: 0.5 }, { text: 'Otto?', start: 1.2, end: 1.55 }];
  const heardAt = (sound, from, to) => Math.max(...sound.subarray(from * RATE, to * RATE).map(Math.abs)) > 0.001;
  const twice = take(4, [0.2, 0.5], [1.2, 1.55], [2.5, 2.85]);
  const { sound, left } = onlyWritten(twice, words);
  assert.deepEqual(left, [{ from: 2.5, to: 2.85 }]);
  assert.ok(heardAt(sound, 0.2, 0.5) && heardAt(sound, 1.2, 1.55) && !heardAt(sound, 2.4, 3));
  assert.deepEqual(sound.slice(0, 2 * RATE), twice.slice(0, 2 * RATE), 'nothing else changes');
  // The time of the last letter goes on to the end of the recording now and then.
  assert.deepEqual(onlyWritten(twice, [words[0], { ...words[1], end: 2.85 }]).left, [{ from: 2.5, to: 2.85 }]);
  assert.deepEqual(onlyWritten(twice, [words[0], { text: 'Otto-Otto!', start: 1.2, end: 2.85 }]).left, [], 'somebody wrote that');
  // Between two words it goes too, but not where somebody is told to laugh.
  const between = take(4, [0.2, 0.5], [1.2, 1.55], [2.5, 2.85], [3.4, 3.8]);
  const more = [...words, { text: 'Hey.', start: 3.4, end: 3.8 }];
  assert.equal(onlyWritten(between, more).left.length, 1);
  const text = [...'Otto? [laughs] Hey.'];
  const at = text.map((_, i) => (i < 5 ? 1.2 + i * 0.07 : i < 15 ? 2.4 : 3.4));
  const letters = { characters: text, character_start_times_seconds: at, character_end_times_seconds: at.map((t) => t + 0.05) };
  assert.deepEqual(laughsIn(letters).map((l) => l.start), [2.4]);
  assert.deepEqual(laughsIn({ ...letters, characters: [...'Otto? [softer] Hey.'] }), []);
  const makesASound = (note) => { const all = [...`[${note}] Hey.`]; return laughsIn({ characters: all, character_start_times_seconds: all.map((_, i) => i), character_end_times_seconds: all.map((_, i) => i + 1) }).length > 0; };
  for (const note of ['soft nervous laugh', 'shaky exhale', 'clears throat', 'sobbing', 'hmm']) assert.ok(makesASound(note), note);
  for (const note of ['cheerful', 'fast, out of breath', 'teasing, a bit proud', 'whispering', 'long pause']) assert.ok(!makesASound(note), note);
  assert.equal(onlyWritten(between, more, laughsIn(letters)).left.length, 0);
  // A breath is noise, also a loud one. And when the times are wrong, a word may be where no letter is.
  assert.equal(onlyWritten(take(4, [0.2, 0.5], [1.2, 1.55], [2.5, 2.85, 0.15, 'breath']), words).left.length, 0);
  assert.equal(onlyWritten(twice, [words[0], { ...words[1], start: 1.7, end: 2.1 }]).left.length, 0);
  assert.equal(onlyWritten(twice, []).left.length, 0);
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
  const { body } = await call('POST', '/api/projects', { idea: 'Otto runs out of gas and I bring him the can', mode: 'gaming', setup: { seconds: 20 }, options: { narrator: true }, then: 'pictures' });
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
  const wrong = await call('PUT', '/api/voices', { key: 'sk_wrong_wrong_wrong_wrong' });
  assert.equal(wrong.status, 400);
  assert.match(wrong.body.error, /did not accept the key/);
  assert.doesNotMatch(wrong.body.error, /sk_wrong/);
  // A key that was just made may do nothing at first, and somebody who doesn't know that has to read here what to do.
  plan.restricted = true;
  const closed = await call('PUT', '/api/voices', { key: KEY });
  plan.restricted = false;
  assert.equal(closed.status, 400);
  assert.match(closed.body.error, /^The key was not saved, because this key may not do everything that the voices need\. .*"Edit".*User to "Access", and save it there\. The key itself stays the same\. Then press Connect here once more\.$/);
  assert.equal((await call('GET', '/api/voices')).body.ready, false);
  // Without Sean the other voices still work, and somebody else speaks for him. One in the public library is as good as an own one.
  const gaming = ({ body }) => { const { now, choices } = body.kinds.find((k) => k.id === 'gaming'); return choices.find((v) => v.id === now).name; };
  plan.voices.pop();
  const without = await call('PUT', '/api/voices', { key: KEY });
  assert.deepEqual([without.body.ready, without.body.sean, gaming(without)], [true, false, 'Darian']);
  plan.library = [{ ...SEAN, voice_id: 'dear', rate: 2 }, { ...SEAN, voice_id: 'v3', rate: 1 }];
  assert.deepEqual((await call('PUT', '/api/voices', { key: KEY })).body.kinds.find((k) => k.id === 'gaming').now, 'v3');
  plan.voices.push(SEAN);
  const { body } = await call('PUT', '/api/voices', { key: KEY });
  assert.deepEqual([body.sean, gaming({ body })], [true, 'Sean']);
  assert.deepEqual([body.credits.left, body.credits.all], [100000, 121000]);
  assert.doesNotMatch(JSON.stringify([body, (await call('GET', '/api/voices')).body]), /sk_/);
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
  plan.again = 'last'; // he says "gas" once more at the end
  await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  const { run, p } = await finished(id);
  delete plan.again;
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
  await call('PUT', `/api/projects/${id}/take`, { way: 'comes' });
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
  const scenes = p.scenes.map((s, i) => (i === 0 ? { ...s, narration: '[quiet] Hello, Otto.' } : s));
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
  assert.equal((await call('PUT', '/api/voices', { key: KEY })).status, 400);

  await call('PUT', '/api/only-here', { on: false });
  ({ p } = await finished(id));
  assert.notEqual(p.exports[0].key, p.filmKey, 'a better voice can be had, so the video can be made again');
  await call('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  ({ p } = await finished(id));
  assert.equal(asked.length, before + 1);
  assert.deepEqual(p.exports[0].warnings || [], []);
});
