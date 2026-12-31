// When a voice has said a line of the film several times, every take of it stays, and somebody can have any of them with one press. Nobody says anything again for that, so it takes no credits, and
// a yes that a scene had is never lost by listening. See src/composite/line-takes.js. ElevenLabs is a stand-in here, and the clips of the scenes are only names.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { mock } from 'node:test';
import { fakeEleven, KEY } from './fake-eleven.js';
import { noPage, openPage } from './in-page.js';
import { ownLibrary } from './own-library.js';

const { base, ok, call, add, over } = await ownLibrary(test);
const { nextOfStory } = await import('../public/composite/stories.js');
const { lookKey } = await import('../src/approval/look.js');
const { all, one } = await import('../src/autopilot/db.js');
const { describeFilm } = await import('../src/autopilot/directed.js');
const { stopJob } = await import('../src/autopilot/engine.js');
const { linesOf } = await import('../src/autopilot/lines.js');
const { GROUND, keepClip } = await import('../src/composite/film.js');
const { filesIn } = await import('../src/composite/made.js');
const { inspectionOf, inspectVideo } = await import('../src/inspect/index.js');
const { oneScene } = await import('../src/lab/film.js');
const { changesFor } = await import('../src/lab/otherwise.js');
const { applyChange } = await import('../src/lab/variables.js');
const { currentClip, currentSpeech, filmKey, mediaDir } = await import('../src/media.js');
const { say } = await import('../src/review.js');
const { openAgain } = await import('../src/shot-files.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { dataDir, getProject, projectDir, saveProject, writeJson } = await import('../src/storage.js');
const { asItWas, keepVersion, neededFiles } = await import('../src/versions.js');

const eleven = await fakeEleven(path.dirname(dataDir()));
test.before(() => mock.method(console, 'error', () => {})); // without real files the scenes can't be laid next to each other
test.after(() => { mock.restoreAll(); eleven.close(); });

// Every scene has its yes, and two of them have words.
const who = await add('betsy', 'can');
const { id } = await ok('POST', '/api/composites', { title: 'A can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } });
writeJson(path.join(dataDir(), 'motion-test', 'roadside.json'), { saved: { id: 'd', way: 'manual' } });
const film = () => getProject(id);
{
  const p = film();
  for (let next = nextOfStory(p); next; next = nextOfStory(p)) p.scenes = [...p.scenes, ...sanitizeScenes([{ ...next, visual: next.title, narration: '' }])];
  saveProject(p);
}
await ok('PUT', `/api/projects/${id}`, { words: { opening: 'Hm. Hello.', walk: 'It is a quiet road.' } });
{
  const p = film();
  const [first] = p.scenes;
  p.approval = { looks: { [first.id]: { key: lookKey(p, first), eyes: first.composite.things.map((t) => t.id), said: 'yes', pictures: [] } } };
  for (const s of p.scenes) { keepClip(p, s, { file: `${s.id}.mp4`, seconds: s.composite.seconds, ground: GROUND, beside: { rows: [] } }, new Set()); say(p, s, { state: 'kept' }); }
  saveProject(p);
}
await ok('PUT', '/api/voices', { key: KEY });
const walk = film().scenes[2].id;
const AT = '/api/autopilot/film';
const job = () => all("SELECT * FROM jobs WHERE kind = 'lines' ORDER BY made").at(-1);
const asks = async () => (await ok('GET', '/api/autopilot')).jobs.find((j) => j.id === job().id).asks;
const line = () => linesOf(film()).lines.find((l) => l.scene === walk);
const again = async (words) => { await ok('PUT', `/api/autopilot/jobs/${job().id}`, { what: 'answer', yes: false, scenes: [walk], words }); const row = await over(job().id); assert.equal(row.state, 'asking', row.error ?? row.note); };
const take = (file) => ok('POST', AT, { of: id, scene: walk, take: file });
const scene3 = () => describeFilm(film()).scenes[2];
const LONGER = /In scene 3 the words need more time than there was, so that scene is made again/;

test('Every take of a line stays, and with one press it is the one in the film, without new credits', { skip: noPage }, async (t) => {
  await ok('POST', AT, { of: id, voice: true });
  assert.equal((await over(job().id)).state, 'asking');
  assert.deepEqual([line().takes, eleven.asked.length], [[], 1], 'as long as there is only one there is nothing to choose');
  const first = { how: line().how, url: line().url };
  await again('quieter');
  assert.deepEqual([line().takes.map((x) => [x.how, x.now]), eleven.asked.length], [[[first.how, false], ['quieter', true]], 2]);
  assert.equal(line().takes[0].url, first.url);
  for (const { file } of line().takes) assert.ok(fs.existsSync(path.join(mediaDir(id), file)));

  const page = await openPage(`${base}/`);
  t.after(() => page.close());
  await page.size(746, 800);
  const seen = await page.run(async () => {
    document.querySelector('#pilot-open').click();
    const li = (n) => [...document.querySelectorAll('#pilot .said-lines li')].find((l) => l.querySelector('.story-n').textContent === n);
    const chips = (n) => [...li(n).querySelectorAll('.chip')].map((b) => [b.textContent, b.getAttribute('aria-pressed')]);
    await until(() => li('3'), 'The lines');
    const [played, stopped] = [[], []];
    HTMLAudioElement.prototype.play = function play() { played.push(this.src.split('/').at(-1)); return Promise.resolve(); };
    HTMLAudioElement.prototype.pause = function pause() { stopped.push(this.closest('li').querySelector('.story-n').textContent); };
    const [before, others, sound, wide] = [chips('3'), chips('1'), li('3').querySelector('audio'), document.querySelector('#pilot').scrollWidth <= document.querySelector('#pilot').clientWidth + 1];
    await press('Take 1', { inside: '#pilot .said-lines' });
    await until(() => chips('3')[0][1] === 'true', 'The first one');
    return { before, others, after: chips('3'), played, stopped, same: li('3').querySelector('audio') === sound, how: li('3').querySelector('input').value, wide, bright: [...document.querySelectorAll('#pilot .primary')].map((b) => b.textContent), says: document.querySelector('#pilot .need').innerText };
  });
  assert.deepEqual([seen.before, seen.others, seen.after], [[['Take 1', 'false'], ['Take 2', 'true']], [], [['Take 1', 'true'], ['Take 2', 'false']]]);
  assert.deepEqual([seen.played, seen.same, seen.how, seen.wide], [[first.url.split('/').at(-1)], true, first.how, true], 'it is heard at once, and goes on while the window is drawn anew');
  assert.deepEqual(seen.stopped, ['1', '3'], 'whatever else plays is stopped first');
  assert.match(seen.says, /Every take stays\. Press one, and you hear it and have it in your film\. That takes no credits\./);
  assert.deepEqual(seen.bright, ['They sound right, join all scenes']);
  assert.deepEqual([line().url, line().how, linesOf(film()).open, eleven.asked.length, scene3().state], [first.url, first.how, [], 2, 'kept']);

  // The next one is a new one, also after an earlier one was taken, and never one that was said already.
  await again('');
  assert.deepEqual([line().takes.map((x) => x.now), eleven.asked.length], [[false, false, true], 3]);
  assert.equal((await call('POST', AT, { of: id, scene: walk, take: 'nothing.wav' })).status, 404);

  // Whoever has closed that window finds the same on the page of the film. Nothing is joined before they have said whether they like their lines, and nobody is told that it is.
  await page.go(`${base}/#${id}`);
  const beside = await page.run(async () => {
    const makes = await until(() => { const box = document.querySelector('.composer-makes'); return box?.checkVisibility() && box.querySelector('.primary') && box; }, 'What comes next');
    const said = [makes.innerText.replace(/\s+/g, ' ').trim(), [...makes.querySelectorAll('.primary')].map((b) => b.textContent)];
    await press('Listen to them', { inside: '.composer-makes' });
    await until(() => document.querySelector('#pilot').open && document.querySelector('#pilot .said-lines li'), 'The lines');
    return said;
  });
  assert.deepEqual(beside, ['Your words have a voice now. Listen to them, and say whether they sound right. After that the film goes on. Listen to them', ['Listen to them']]);
  const jobs = () => all('SELECT id FROM jobs').length;
  const before = jobs();
  await ok('POST', AT, { of: id });
  assert.equal(jobs(), before);
});

test('A longer take makes its scene another one, and with a shorter one the scene and its yes are back', async () => {
  const [short] = line().takes;
  await take(short.file);
  const yes = structuredClone(film().review[walk]);
  eleven.plan.drawl = 5;
  await again('much slower');
  const long = line().takes.at(-1);
  assert.ok(currentSpeech(film(), film().scenes[2]).seconds > 6);
  for (let i = 0; i < 2; i += 1) {
    assert.deepEqual([scene3().state, scene3().longer], ['changed', true]);
    assert.match((await asks()).text, LONGER);
    assert.deepEqual((await asks()).then, { n: 3 });
    await take(short.file);
    assert.equal(scene3().state, 'kept', 'no yes is lost by listening');
    assert.deepEqual(film().review[walk], yes);
    assert.doesNotMatch((await asks()).text, LONGER);
    assert.deepEqual((await asks()).then, { join: true });
    if (!i) await take(long.file);
  }
  eleven.plan.drawl = 1;
});

test('A finished film is finished again with the take that is in it, and other words begin anew', async () => {
  const [one1, two] = line().takes;
  const p = film();
  p.exports = [{ file: 'video-1.mp4', film: true, preview: false, durationSec: 50, createdAt: new Date().toISOString(), scenes: filesIn(p), key: filmKey(p) }];
  saveProject(p);
  const state = () => { const now = film(); const { whole, next } = describeFilm(now); return [whole, next?.does ?? null, filmKey(now) === now.exports[0].key]; };
  assert.equal(line().url, one1.url);
  await take(two.file);
  assert.deepEqual([(await asks()).then, state()[2]], [{ join: true }, false]);
  await take(one1.file);
  assert.deepEqual([(await asks()).then, state()], [null, [true, null, true]]);
  await ok('PUT', `/api/autopilot/jobs/${job().id}`, { what: 'answer', yes: true });
  assert.equal((await over(job().id)).state, 'done');
  assert.equal(describeFilm(film()).whole, true);
  // Nobody has looked at all of this film yet, and trying another take had ended that. So the app does it now.
  const look = one("SELECT * FROM jobs WHERE kind = 'inspect'");
  assert.equal(look.title, 'Check: A can for Betsy');
  stopJob(look.id);
  keepVersion(film(), 'video-1.mp4');

  // Other words: what was said before isn't this line any more.
  await ok('PUT', `/api/projects/${id}`, { words: { walk: 'It is a long way.' } });
  assert.deepEqual([line().takes, linesOf(film()).open], [[], [3]]);
  await ok('POST', AT, { of: id, voice: true });
  await over(job().id);
  assert.deepEqual([line().takes, linesOf(film()).open], [[], []]);
  const lying = fs.readdirSync(mediaDir(id)).filter((f) => f.startsWith(`speech-${walk.slice(0, 4)}`)).sort();
  assert.deepEqual(lying, [one1.file, currentSpeech(film(), film().scenes[2]).file].sort(), 'the finished film needs its own, and nothing else is left lying around');

  // A line that was said before the app kept its takes: that one stays too.
  const old = film();
  delete old.media[walk].takes;
  delete old.media[walk].speech.asked;
  saveProject(old);
  const { url } = line();
  await again('warmer');
  assert.deepEqual(line().takes.map((x) => [x.url === url, x.how, x.now]), [[true, line().takes[0].how, false], [false, 'warmer', true]]);
  assert.equal(one("SELECT count(*) AS n FROM jobs WHERE kind = 'scene'").n, 0, 'and nothing was drawn for all of that');
});

test('The report of a finished film goes by the film as it was joined, whatever somebody has changed since then', async () => {
  const p = film();
  let at = 0;
  const starts = p.scenes.map((s) => { const begins = at; at += s.durationSec; return { id: s.id, at: Math.round(begins * 100) / 100 }; });
  const [was, [other, mine]] = [structuredClone(p), line().takes];
  p.exports = [{ file: 'video-2.mp4', film: true, preview: false, durationSec: at, createdAt: new Date().toISOString(), starts, scenes: filesIn(p), key: filmKey(p) }, ...p.exports];
  saveProject(p);
  fs.mkdirSync(path.join(projectDir(id), 'exports'), { recursive: true });
  fs.writeFileSync(path.join(projectDir(id), 'exports', 'video-2.mp4'), 'a film');
  // While its scenes were being joined, and once more while the app looks at it, they try something else.
  await take(other.file);
  keepVersion(film(), 'video-2.mp4', was);
  const faster = () => {
    const now = film();
    const s = now.scenes[2];
    Object.assign(s, applyChange(oneScene(now, walk), changesFor(now, walk).find((c) => c.says === 'I walk faster').change).scenes[0], { id: walk });
    openAgain(now, walk);
    saveProject(now);
  };
  const seen = { seconds: at, width: 1080, height: 1920, cuts: [], frozen: [], dark: [], flashes: [], jumps: [], repeats: 0.02, sound: { loudness: -14.5, peak: -1.5, silent: [] } };
  const think = async (title) => { if (!/^Checking/.test(title)) return null; faster(); return { file: 'video-2.mp4', seen, words: null, cutsKnown: true, shots: null, moments: null, changes: null, voice: null }; };
  const { evidence, direction } = inspectionOf(await inspectVideo(id, { check() {}, run: async () => {}, think })).report;

  const now = film();
  assert.deepEqual([currentClip(now, now.scenes[2]), currentSpeech(now, now.scenes[2]).file], [null, other.file], 'the film is another one by now');
  const then = asItWas(now, 'video-2.mp4');
  assert.deepEqual([filesIn(then), then.exports.length], [now.exports[0].scenes, 2]);
  assert.equal(currentSpeech(then, then.scenes[2]).file, mine.file);
  assert.ok(neededFiles(now).has(mine.file), 'and its line stays as long as it does');
  assert.equal(evidence.scenes[2].file, `${walk}.mp4`);
  const takes = (rules) => rules.find((r) => r.id === 'long').items[0].text;
  const seconds = (scenes) => Math.round(10 * scenes.reduce((n, s) => n + s.durationSec, 0)) / 10;
  assert.match(takes(direction.rules), new RegExp(` ${seconds(was.scenes)} seconds`));
  assert.notEqual(seconds(was.scenes), seconds(now.scenes));

  // A question about the lines waits for its person. Whoever wants the finished film looked at again needn't answer it first.
  assert.equal(job().state, 'asking');
  await ok('POST', `/api/projects/${id}/inspect`, { file: 'video-2.mp4' });
  const looks = all("SELECT * FROM jobs WHERE kind = 'inspect' AND state IN ('waiting', 'working')");
  assert.deepEqual(looks.map((x) => x.wants.file), ['video-2.mp4']);
  assert.match((await call('POST', `/api/projects/${id}/inspect`, {})).body.error, /at work on this video already/);
  stopJob(looks[0].id);
  await over(looks[0].id);
  assert.match((await call('POST', `/api/projects/${id}/repair`, {})).body.error, /has a question about this video\. Answer that first/);
});
