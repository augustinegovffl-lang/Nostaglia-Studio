// Who says the words in the film that somebody has a direction for. It is asked once every scene has a yes, it is said before what that takes, and no other voice ever
// steps in. Then they hear every line. A scene whose words need more time than it has is made again, and all others stay as they are. ElevenLabs is a stand-in here.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fakeEleven, KEY } from './fake-eleven.js';
import { filming } from './filming.js';
import { sayYes } from './helpers.js';
import { noBrowser, ownLibrary } from './own-library.js';

const { call, ok, comfy, over, add } = await ownLibrary(test);
process.env.NOSTALGIA_SCENES = '144x256x12x1';
process.env.NOSTALGIA_PILOT_MINUTE_MS = '400';
const { all } = await import('../src/autopilot/db.js');
const { linesOf } = await import('../src/autopilot/lines.js');
const { noteFor } = await import('../src/composite/how-said.js');
const { giveTime, onlyForWords } = await import('../src/composite/words.js');
const { currentClip, currentSpeech } = await import('../src/media.js');
const { directionNow } = await import('../src/inspect/index.js');
const { say, stateOf } = await import('../src/review.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { voiceBegins } = await import('../public/composite/spoken.js');
const { goesOn } = await import('../public/composite/stories.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { mediaDir, mediaOf } = await import('../src/shot-files.js');
const { dataDir, getProject, saveProject } = await import('../src/storage.js');
const { noPython, choose } = await filming(comfy);
const skip = noBrowser || noPython;
const eleven = await fakeEleven(path.dirname(dataDir()));
test.after(() => eleven.close());

let id; // of the film
const project = () => getProject(id);
const scene = (n) => project().scenes[n - 1];
const pilot = () => ok('GET', '/api/autopilot');
const film = async () => (await pilot()).film;
const jobs = (kind) => all('SELECT id, state, step, error, wants FROM jobs WHERE kind = ? ORDER BY made', kind);
const answer = async (job, body) => { await ok('PUT', `/api/autopilot/jobs/${job}`, { what: 'answer', ...body }); return over(job); };
const asked = async (job) => (await pilot()).jobs.find((j) => j.id === job).asks;
const until = async (what, why) => { for (let i = 0; i < 3000; i += 1) { const now = await what(); if (now) return now; await new Promise((r) => { setTimeout(r, 40); }); } throw new Error(why); };
const made = async (body) => {
  const { id: run } = await ok('POST', `/api/projects/${id}/runs`, body);
  const one = await until(async () => { const r = (await ok('GET', '/api/status')).runs.find((x) => x.projectId === id); return r && !['queued', 'running'].includes(r.status) && r; }, `${body.kind} was never over`);
  assert.equal(one.status, 'done', one.error);
  return run;
};
const aboutLines = (p) => directionNow(p).direction.rules.find((r) => r.id === 'lines');
const kept = () => project().scenes.map((s) => stateOf(project(), s).state === 'kept' && !!currentClip(project(), s));
const WORDS = ['Hello there, old cart.', 'I did not think that I would ever see you again.'];
let note; // how the story asks for the words of the opening

test('A film of three scenes with a yes to each of them, and words in two', { skip }, async () => {
  const who = await add('betsy', 'can');
  ({ id } = await ok('POST', '/api/composites', { title: 'A can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } }));
  const p = project();
  const c = p.scenes[0].composite;
  const by = (asset) => c.things.find((t) => t.asset === asset);
  const [cart, can] = [by(p.direction.vehicle), by(p.direction.fuel)];
  const long = (one) => { one.seconds = Math.ceil(planOf(p, one).you.seconds * 10) / 10; return cleanScene(one); };
  const one = long(cleanScene({
    ...c, things: [{ ...cart, keys: [{ t: 0, side: -0.2, far: 8 }], slope: 0 }, { ...can, keys: [{ t: 0, side: 0.25, far: 2.7 }] }],
    you: { start: { side: 0, far: 0, turn: 0 }, does: [{ id: 'a', what: 'wait', seconds: 0.3 }, { id: 'b', what: 'say', seconds: 2 }, { id: 'c', what: 'wait', seconds: 0.3 }] },
  }));
  const then = (from, does) => { const on = onwardFrom(p, from); return long(cleanScene({ ...on, you: { ...on.you, does } })); };
  // The voice will take more than five seconds for the words of the second one, and here they have only three.
  const two = then(one, [{ id: 'd', what: 'say', seconds: 3.2 }, { id: 'e', what: 'wait', seconds: 0.4 }]);
  const three = then(two, [{ id: 'f', what: 'drives', thing: cart.id, seconds: 0.6 }]);
  p.scenes = sanitizeScenes([one, two, three].map((composite, i) => ({ title: ['Standing there', 'So long', 'Goodbye'][i], composite, narration: WORDS[i] ?? '' })));
  saveProject(p);
  await made({ kind: 'pictures' });
  await sayYes(id);
  choose('a');
  for (const s of project().scenes) await made({ kind: 'clip', sceneId: s.id });
  const now = project();
  for (const s of now.scenes) say(now, s, { state: 'kept' });
  saveProject(now);
  assert.deepEqual(kept(), [true, true, true]);
  assert.equal(now.options.voice, '', 'nobody has chosen a voice yet');
});

test('Whose voice it is and what it takes is said first, and it is never begun by itself', { skip }, async () => {
  const now = await film();
  assert.deepEqual([now.next.does, now.whole], ['voice', false]);
  assert.deepEqual([now.voice.by, now.voice.plan, now.voice.open, now.voice.why], ['Sean', true, [1, 2], 'ElevenLabs is not connected yet']);
  assert.deepEqual(now.voice.lines.map((l) => [l.n, l.text, l.url, l.own]), [[1, WORDS[0], null, false], [2, WORDS[1], null, false]]);
  const no = await call('POST', '/api/autopilot/film', { voice: true });
  assert.deepEqual([no.status, no.body.error], [409, 'Sean can\'t speak now, because ElevenLabs is not connected yet.']);
  assert.equal((await ok('GET', `/api/projects/${id}`)).openLines, 2, 'the page of the scenes says it too');

  // It works alone, and still waits for them.
  await ok('PUT', '/api/autopilot/settings', { mode: 'internal' });
  await ok('PUT', '/api/autopilot/on', { on: true });
  const rests = await until(async () => { const p = await pilot(); return /who says/.test(p.waiting?.text) && p; }, 'it never said why it rests');
  assert.match(rests.waiting.text, /Every scene has your yes\. Say who says your lines\.$/);
  await ok('PUT', '/api/autopilot/on', { on: false });
  await ok('PUT', '/api/autopilot/settings', { mode: 'manual' });
  await ok('POST', '/api/autopilot/film', {});
  await ok('POST', '/api/autopilot/film', { join: true });
  assert.equal(all('SELECT id FROM jobs').length, 0, 'the film isn\'t joined without its words either, unless they want that');

  await ok('PUT', '/api/voices', { key: KEY });
  const { voice } = await film();
  note = noteFor(project(), scene(1));
  assert.deepEqual([!!note, voice.lines.map((l) => l.how)], [true, [note, '']], 'the page shows how he will be asked to say them');
  assert.deepEqual(project().scenes.map((s) => s.say), [undefined, undefined, undefined], 'only looking changes nothing');
  const letters = WORDS.reduce((n, w) => n + w.length + 1, note.length + 3);
  assert.deepEqual([voice.by, voice.why, voice.left, voice.other], ['Sean', null, 100000, false]);
  assert.ok(voice.credits >= letters && voice.credits < letters + 10, `${voice.credits} for ${letters} letters`);
  assert.equal(eleven.asked.length, 0);
});

test('After one press all lines are said in one go, and only the scene whose words need more time is made again', { skip }, async () => {
  const before = project().scenes.map((s) => [currentClip(project(), s).file, JSON.stringify(s.composite)]);
  await ok('POST', '/api/autopilot/film', { voice: true });
  const [{ id: job }] = jobs('lines');
  const row = await over(job);
  assert.deepEqual([row.state, row.step], ['asking', 'lines-ok'], row.error ?? row.note);
  assert.deepEqual(eleven.asked.map((a) => [a.voice, a.text]), [['v1', `[${note}] ${WORDS.join('\n\n')}`]]);
  assert.equal(row.note, 'Sean has said your 2 lines. Listen to them. In scene 2 the words need more time than there was, so that scene is made again, and you see it once more. The others stay as you said yes to them.');

  const p = project();
  assert.deepEqual([p.spare, p.scenes.map((s) => currentSpeech(p, s)?.by ?? null)], [undefined, ['eleven', 'eleven', null]]);
  assert.deepEqual(kept(), [true, false, true]);
  const after = p.scenes.map((s) => JSON.stringify(s.composite));
  assert.deepEqual([after[0] === before[0][1], after[1] === before[1][1], after[2] === before[2][1]], [true, false, true], 'what they said yes to is the very same');
  assert.equal(currentClip(p, p.scenes[0]).file, before[0][0]);
  const two = p.scenes[1];
  const long = currentSpeech(p, two).seconds;
  assert.ok(long > 3 && two.sayAt + long <= two.composite.seconds, `${long} s of words from ${two.sayAt} on in ${two.composite.seconds} s`);
  assert.equal(two.sayAt, voiceBegins(p, two.composite));
  assert.ok(goesOn(p, 2), 'the drive still begins where the longer scene ends');
  // The list of what they have decided would say it, if the scene had kept its old length.
  const short = { ...p, scenes: p.scenes.map((s, i) => (i === 1 ? { ...s, composite: JSON.parse(before[1][1]) } : s)) };
  assert.deepEqual([aboutLines(p).state, aboutLines(short).state, aboutLines(short).items.map((x) => x.text)], ['fine', 'found', ['Your words in scene 2 take longer than the time they have there.']]);

  // Also when that scene was made before anybody knew its words, so that it had no time of its own for them.
  const early = structuredClone(p);
  for (const { settings } of mediaOf(early, two.id).clips) for (const a of settings.you.does) if (a.what === 'say') delete a.seconds;
  assert.deepEqual([p, early].map((x) => onlyForWords(x, x.scenes[1])), [true, true]);

  // Words that have no place in the list of what somebody does make no scene longer or shorter.
  const [placed, plain] = [structuredClone(early), structuredClone(early)];
  for (const x of [placed, plain]) x.scenes[1].composite.seconds = 9;
  plain.scenes[1].composite.you.does = plain.scenes[1].composite.you.does.filter((a) => a.what !== 'say');
  assert.deepEqual([placed, plain].map((x) => [giveTime(x, x.scenes[1]), x.scenes[1].composite.seconds < 9]), [[true, true], [false, false]]);

  const now = await film();
  assert.deepEqual([now.next, now.voice.job.state, now.voice.open], [null, 'asking', []]);
  assert.deepEqual(now.scenes.map((s) => [s.state, s.longer ?? false]), [['kept', false], ['changed', true], ['kept', false]]);
  const { shots } = await ok('GET', `/api/projects/${id}`);
  assert.deepEqual(project().scenes.map((s) => shots[s.id].longer ?? false), [false, true, false], 'and the page of the film knows why it is made once more');
  const asks = await asked(job);
  assert.deepEqual([asks.by, asks.then, asks.lines.map((l) => [l.n, !!l.url, l.own])], ['Sean', { n: 2 }, [[1, true, false], [2, true, false]]]);
});

test('One line is said once more in the way that they write, and the others are not paid for again', { skip }, async () => {
  const [{ id: job }] = jobs('lines');
  const was = project().scenes.slice(0, 2).map((s) => currentSpeech(project(), s).file);
  const row = await answer(job, { yes: false, words: 'quieter, [close] to tears', scenes: [scene(1).id] });
  assert.equal(row.state, 'asking', row.error);
  assert.deepEqual([eleven.asked.length, eleven.asked.at(-1).text], [2, `[quieter, close to tears] ${WORDS[0]}`]);
  const now = project().scenes.slice(0, 2).map((s) => currentSpeech(project(), s).file);
  assert.deepEqual([now[0] === was[0], now[1] === was[1]], [false, true]);
  const { lines } = await asked(job);
  assert.equal(lines[0].how, 'quieter, close to tears');
  assert.equal(lines[0].again, WORDS[0].length + 1, 'the page adds what the voice is told about how to say it');
  assert.deepEqual(kept(), [true, false, true], 'said more quietly it still fits');

  // Other words while they listen: nobody has said these yet.
  await ok('PUT', `/api/projects/${id}`, { scenes: project().scenes.map((s, i) => (i ? s : { ...s, narration: 'Hello again, old cart.' })) });
  assert.deepEqual((await asked(job)).open, [1]);
  await answer(job, { yes: false, scenes: [] });
  assert.deepEqual([eleven.asked.length, eleven.asked.at(-1).text], [3, '[quieter, close to tears] Hello again, old cart.']);
  assert.deepEqual((await asked(job)).open, []);
});

test('After their yes the longer scene is made again and shown to them, and then the film is joined with that voice', { skip }, async () => {
  const [{ id: job }] = jobs('lines');
  assert.equal((await answer(job, { yes: true, pick: 'next' })).state, 'done');
  const [again] = jobs('scene');
  const row = await over(again.id);
  assert.deepEqual([row.title, row.state, row.step], ['Scene 2 of A can for Betsy', 'asking', 'scene-ok'], row.error ?? row.note);
  const shown = await asked(again.id);
  assert.deepEqual(shown.then, { join: true });
  // They see it once more because of their words, so they hear them in it. The clip alone has none.
  assert.match(shown.text, /^Scene 2 is made again\. .* Your words can be heard in it now\. Only you/);
  const at = scene(2).sayAt + currentSpeech(project(), scene(2)).words[2].start + 0.05;
  const tone = (file) => Number(/mean_volume: (-?[\d.]+)/.exec(spawnSync('ffmpeg', ['-hide_banner', '-ss', String(at), '-t', '0.2', '-i', path.join(mediaDir(id), file), '-vn', '-af', 'bandpass=f=300:width_type=h:w=60,volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1]);
  const [said, clip] = [shown.url.split('/').at(-1), currentClip(project(), scene(2)).file].map(tone);
  assert.ok(said > clip + 10, `${said} dB at the third word, and ${clip} dB in the clip`);
  assert.ok(shown.upTo.seconds > scene(2).composite.seconds + 1, 'and the film up to there');
  await answer(again.id, { yes: true, pick: 'next' });
  assert.deepEqual(kept(), [true, true, true]);
  assert.equal(aboutLines(project()).state, 'fine', JSON.stringify(aboutLines(project()).items));

  const [whole] = jobs('joined');
  const done = await over(whole.id);
  assert.equal(done.state, 'done', done.error);
  const now = await film();
  assert.deepEqual([now.whole, now.next, eleven.asked.length], [true, null, 3]);
  const { scenes } = project().exports.find((x) => x.film && !x.preview);
  assert.equal(scenes, project().scenes.map((s) => [currentClip(project(), s).file, currentSpeech(project(), s)?.file].filter(Boolean).join('+')).join(' '), 'the film remembers whose voice is in it');
});

test('When the voice can\'t speak nobody else does. It is one try, and they can leave the words out', { skip }, async () => {
  eleven.plan.refuse = 'quota_exceeded';
  await ok('PUT', `/api/projects/${id}`, { scenes: project().scenes.map((s, i) => (i ? s : { ...s, narration: 'There you are, old cart.' })) });
  const now = await film();
  assert.deepEqual([now.whole, now.next?.does, now.voice.open], [false, 'voice', [1]]);
  await ok('POST', '/api/autopilot/film', { voice: true });
  const job = jobs('lines').at(-1).id;
  const row = await over(job);
  assert.deepEqual([row.state, row.error], ['failed', 'Nobody has said your lines yet, because your ElevenLabs plan has no credits left.']);
  assert.deepEqual([project().spare, currentSpeech(project(), scene(1))], [undefined, null], 'no free voice says it instead');
  const { voice, next } = await film();
  assert.deepEqual([next.does, voice.job.state], ['voice', 'failed'], 'they can press it again');
  assert.deepEqual(kept(), [true, true, true]);

  await ok('POST', '/api/autopilot/film', { silent: true });
  assert.equal(all('SELECT state FROM jobs WHERE id = ?', job)[0].state, 'stopped');
  assert.deepEqual([project().options.voice, linesOf(project()).open], ['', []]);
  const joins = jobs('joined').at(-1);
  assert.equal((await over(joins.id)).state, 'done');
  assert.deepEqual([(await film()).whole, (await film()).next, (await film()).voice.out], [true, null, true]);
  // They want their words in it after all: the page names the voice again, and nobody says anything because of this press.
  const [asked, spoken] = [eleven.asked.length, jobs('lines').length];
  await ok('POST', '/api/autopilot/film', { silent: false });
  const after = await film();
  assert.deepEqual([after.whole, after.next.does, after.voice.out, after.voice.open], [false, 'voice', false, [1]], 'what was said before counts again, and takes no credits a second time');
  assert.deepEqual([after.voice.credits, after.voice.lines.map((l) => !!l.url)], [voice.credits, [false, true]]);
  assert.deepEqual([eleven.asked.length, jobs('lines').length, kept()], [asked, spoken, [true, true, true]]);
  assert.equal((await call('POST', '/api/autopilot/film', { silent: false })).status, 409);
  await ok('POST', '/api/autopilot/film', { silent: true });
  assert.deepEqual([(await film()).whole, (await film()).next], [true, null], 'and that film is there already');
  // With other words it is asked again.
  await ok('PUT', `/api/projects/${id}`, { scenes: project().scenes.map((s, i) => (i ? s : { ...s, narration: 'What is that there?' })) });
  const other = await film();
  assert.deepEqual([other.next?.does, other.voice.open], ['voice', [1]]);
});
