// When somebody has watched their finished film and something in it isn't right: they stop it there and press one button. What the app can change in that scene by itself is one press, everything
// else is written down and copied, and when the scene from before was better after all, that one comes back and the film is finished again. See public/not-right.js, src/autopilot/notes.js and
// src/composite/before.js. The film is put together here as the Autopilot leaves it, and nothing is drawn, said or joined.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { mock } from 'node:test';
import { noPage, openPage } from './in-page.js';
import { ownLibrary } from './own-library.js';

const { base, ok, call, add, over } = await ownLibrary(test);
const { nextOfStory } = await import('../public/composite/stories.js');
const { lookKey } = await import('../src/approval/look.js');
const { all, one } = await import('../src/autopilot/db.js');
const { clipBefore, describeFilm } = await import('../src/autopilot/directed.js');
const { stopJob } = await import('../src/autopilot/engine.js');
const { goingOn } = await import('../src/autopilot/going-on.js');
const { chooseVoice, linesOf } = await import('../src/autopilot/lines.js');
const { notesOn } = await import('../src/autopilot/notes.js');
const { GROUND, keepClip } = await import('../src/composite/film.js');
const { filesIn } = await import('../src/composite/made.js');
const { inspectVideo } = await import('../src/inspect/index.js');
const { oneScene } = await import('../src/lab/film.js');
const { changesFor } = await import('../src/lab/otherwise.js');
const { applyChange } = await import('../src/lab/variables.js');
const { currentClip, filmKey, mediaDir, setSpeech, speechKey } = await import('../src/media.js');
const { say } = await import('../src/review.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { dataDir, getProject, projectDir, saveProject, writeJson } = await import('../src/storage.js');

test.before(() => mock.method(console, 'error', () => {})); // the clips are only names, so they can't be laid next to each other
test.after(() => mock.restoreAll());

// Seven scenes with a yes, two lines that a voice has said, and the film that is joined of them.
const who = await add('betsy', 'can');
const { id } = await ok('POST', '/api/composites', { title: 'A can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } });
writeJson(path.join(dataDir(), 'motion-test', 'roadside.json'), { saved: { id: 'd', way: 'manual' } });
const film = () => getProject(id);
const clip = (p, s, name) => { fs.mkdirSync(mediaDir(id), { recursive: true }); fs.writeFileSync(path.join(mediaDir(id), name), 'a clip'); keepClip(p, s, { file: name, seconds: s.composite.seconds, ground: GROUND, beside: { rows: [] } }, new Set()); };
{
  const p = film();
  for (let next = nextOfStory(p); next; next = nextOfStory(p)) p.scenes = [...p.scenes, ...sanitizeScenes([{ ...next, visual: next.title, narration: '' }])];
  saveProject(p);
}
await ok('PUT', `/api/projects/${id}`, { words: { opening: 'Hm. Hello.', walk: 'It is a quiet road.' } });
{
  const p = chooseVoice(film());
  const [first] = p.scenes;
  p.approval = { looks: { [first.id]: { key: lookKey(p, first), eyes: first.composite.things.map((t) => t.id), said: 'yes', pictures: [] } } };
  let at = 0;
  const starts = p.scenes.map((s) => { const begins = at; at += s.durationSec; return { id: s.id, at: Math.round(begins * 100) / 100 }; });
  for (const s of p.scenes) {
    if (s.narration) setSpeech(p, s.id, { file: `said-${s.id}.wav`, seconds: 1, key: speechKey(p, s), by: 'eleven' });
    clip(p, s, `${s.id}.mp4`);
    say(p, s, { state: 'kept' });
  }
  p.exports = [{ file: 'video-1.mp4', film: true, preview: false, durationSec: at, createdAt: new Date().toISOString(), starts, scenes: filesIn(p), key: filmKey(p) }];
  saveProject(p);
}
const AT = '/api/autopilot/film';
const [{ starts }] = film().exports;
const walk = film().scenes[2].id;
const isFinished = () => [describeFilm(film()).whole, goingOn()?.says, film().exports.length];
const FINISHED = [true, 'Your film is finished.', 1];
let page;
test.after(() => page?.close());
// Stops the film a second after its third scene begins, and says that something is wrong there.
const wrongInTheWalk = () => page.run(async (at) => {
  const video = await until(() => document.querySelector('#film video'), 'The finished film');
  video.currentTime = at;
  video.dispatchEvent(new Event('timeupdate'));
  const says = document.querySelector('.stop-here').innerText.replace(/\s+/g, ' ').trim();
  await press('Something is wrong here', { inside: '#film' });
  await until(() => document.querySelector('#review .otherwise .chip'), 'What the app can change');
  return says;
}, starts[2].at + 1);

test('A finished film stays on the first page until they work on something else, however long ago that was', async () => {
  const finished = (createdAt) => { const p = film(); p.exports[0].createdAt = createdAt; saveProject(p); };
  const { createdAt } = film().exports[0];
  finished('2020-01-01T00:00:00Z');
  assert.deepEqual(isFinished(), FINISHED);
  await ok('POST', '/api/composites', { title: 'Only a can', uses: [{ profile: who.can }], seconds: 2 });
  assert.equal(goingOn(), null);
  finished(createdAt);
});

test('Whoever stops the film where something is wrong gets to that scene, and to what the app can change in it', { skip: noPage }, async () => {
  assert.deepEqual(isFinished(), FINISHED);
  page = await openPage(`${base}/#${id}`);
  await page.size(746, 800);
  const at = starts[2].at + 1;
  assert.equal(await wrongInTheWalk(), `Something in it isn't right? Stop the film there, and press this. Something is wrong here That is scene 3 now, "Walking over", at 0:${String(Math.floor(at)).padStart(2, '0')}.`);
  const seen = await page.run(() => {
    const box = document.querySelector('#review');
    const visible = (what) => [...box.querySelectorAll(what)].filter((b) => b.checkVisibility()).map((b) => b.textContent);
    return { title: box.querySelector('.pane h2').textContent, chips: visible('.chip'), bright: visible('.primary'), film: document.querySelector('#film').checkVisibility(), wide: document.documentElement.scrollWidth <= innerWidth, says: box.querySelector('.next').innerText.trim() };
  });
  assert.equal(seen.title, 'Scene 3 of 7, Walking over');
  assert.ok(['I walk slower', 'I walk faster', 'The line should sound different'].every((x) => seen.chips.includes(x)), seen.chips.join('; '));
  assert.deepEqual([seen.bright, seen.film, seen.wide, seen.says], [[], false, true, 'Your film stays as it is until you have said yes to something new.']);

  // Looking for it in another scene: they only have to press that one, and still say what is wrong.
  const other = await page.run(async () => { document.querySelectorAll('#review .mark:not(.whole)')[6].click(); const box = await until(() => document.querySelector('#review .otherwise .chip') && document.querySelector('#review .pane'), 'What the app can change there'); return box.querySelector('h2').textContent; });
  assert.equal(other, 'Scene 7 of 7, It drives away');
  await page.run(async () => { await press('Cancel', { inside: '#review' }); await until(() => document.querySelector('#film').checkVisibility() && document.querySelector('#review').hidden, 'The film again'); });
  assert.deepEqual(isFinished(), FINISHED);
});

test('What the app can\'t change is written down with its moment, and copied with everything that belongs to it', { skip: noPage }, async () => {
  await wrongInTheWalk();
  const box = await page.run(async () => {
    const field = document.querySelector('#review textarea');
    const down = [...document.querySelectorAll('#review button')].find((b) => b.textContent === 'Write it down');
    const early = down.disabled;
    field.value = '  The sky is   too dark ';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    down.click();
    const list = await until(() => document.querySelector('#film').checkVisibility() && document.querySelector('#film .written-down li'), 'What they wrote, beside the film');
    return { early, says: list.innerText.trim(), buttons: [...document.querySelectorAll('#film .written-down button')].map((b) => b.textContent), at: document.querySelector('#film video').currentTime };
  });
  const at = starts[2].at + 1;
  assert.deepEqual(box, { early: true, says: `Scene 3, "Walking over", at 0:${String(Math.floor(at)).padStart(2, '0')}: \u201cThe sky is too dark\u201d Take it back`, buttons: ['Take it back', 'Copy it for Claude'], at });
  const [note] = notesOn(film());
  assert.deepEqual([note.scene, note.at, note.words], [walk, 1, 'The sky is too dark']);
  assert.deepEqual(isFinished(), FINISHED, 'a note takes no yes back');

  // About a whole scene, without a moment. And nothing can be written down about nothing.
  await ok('POST', `/api/projects/${id}/review`, { sceneId: film().scenes[6].id, state: 'note', note: 'It takes long' });
  assert.equal((await call('POST', `/api/projects/${id}/review`, { sceneId: walk, state: 'note', note: '  ' })).status, 400);
  const { text } = await ok('GET', `/api/projects/${id}/notes`);
  assert.match(text, /^What should be different in my film "A can for Betsy", made with Nostalgia Studio:\n1\. Scene 3, "Walking over", at 0:\d\d of the film \(1 s into the scene\): "The sky is too dark"\n2\. Scene 7, "It drives away": "It takes long"\n/);
  assert.match(text, /\nScene 3: [\d.]+ s, made .+ walk [\d.]+ to [\d.]+/);
  assert.ok(text.includes('"you":{') && !text.includes(dataDir()), text.slice(0, 600));
  // Whoever copies what happened on this Mac, and not this letter, has these words in it too.
  const { text: all } = await ok('GET', '/api/autopilot/letter');
  assert.match(all, /\n\nWHAT SHOULD BE DIFFERENT in the film "A can for Betsy"\n {2}1\. Scene 3, "Walking over", at 0:\d\d of the film \(1 s into the scene\): "The sky is too dark"\n {2}2\. Scene 7, "It drives away": "It takes long"$/m);

  await page.go(`${base}/#${id}`);
  await page.run(async () => {
    const list = () => document.querySelectorAll('#film .written-down li');
    await until(() => list().length === 2, 'Both of them');
    list()[0].querySelector('button').click();
    await until(() => list().length === 1, 'The other one alone');
  });
  assert.deepEqual(notesOn(film()).map((n) => n.words), ['It takes long']);
});

test('The scene from before comes back with one press when it was better after all, and the film is finished again', { skip: noPage }, async () => {
  const { composite, durationSec } = film().scenes[2];
  // As if the app had drawn the scene already that comes out of the next press. Gives that press.
  const drawn = (says, name) => {
    const p = film();
    const s = p.scenes[2];
    const was = structuredClone(s);
    const { id: press, change } = changesFor(p, walk).find((c) => says.test(c.says));
    Object.assign(s, applyChange(oneScene(p, walk), change).scenes[0], { id: walk });
    clip(p, s, name);
    Object.assign(s, was);
    saveProject(p);
    return press;
  };
  drawn(/^I walk faster$/, 'faster.mp4');
  assert.deepEqual([currentClip(film(), film().scenes[2]).file, ...isFinished()], [`${walk}.mp4`, ...FINISHED]);

  await page.go(`${base}/#${id}`);
  await wrongInTheWalk();
  await page.run(async () => { await press('I walk faster', { inside: '#review' }); await until(() => document.querySelector('#pilot').open && document.querySelector('#pilot .side-left > h2'), 'The question about the new one'); });
  const job = () => one("SELECT * FROM jobs WHERE kind = 'scene' ORDER BY made DESC");
  assert.deepEqual([(await over(job().id)).step, describeFilm(film()).whole, currentClip(film(), film().scenes[2]).file], ['scene-ok', false, 'faster.mp4']);
  const card = await page.run(() => ({
    title: document.querySelector('#pilot .side-left > h2').textContent, chips: [...document.querySelectorAll('#pilot .film-ways button')].map((b) => b.textContent),
    buttons: [...document.querySelectorAll('#pilot .side-left > .row:not(.film-ways) button')].map((b) => b.textContent),
  }));
  assert.deepEqual(card, { title: 'Is scene 3 right? "Walking over"', chips: ['The new one', 'The one before'], buttons: ['Keep it, and join all scenes', 'The one before was better', 'Something is wrong'] });

  // They try another one first. The one that comes back is still the one that had their yes.
  await ok('POST', AT, { of: id, scene: walk, change: drawn(/^I look longer at the beginning/, 'longer.mp4') });
  assert.deepEqual([(await over(job().id)).step, currentClip(film(), film().scenes[2]).file], ['scene-ok', 'longer.mp4']);
  const { about, was } = clipBefore(film(), job());
  assert.deepEqual([about, was.state], [`${walk}.mp4`, 'kept']);
  const longer = film();
  setSpeech(longer, walk, { file: 'long.wav', seconds: 30, key: speechKey(longer, longer.scenes[2]), by: 'eleven' });
  assert.equal(clipBefore(longer, job()), null, 'it isn\'t offered when the line has no time in it any more');

  await page.run(async () => { await press('The one before was better', { inside: '#pilot' }); await until(() => /Every scene has your yes, and the film is joined/.test(document.querySelector('#pilot .pilot-film').innerText), 'The film as it was'); });
  assert.equal((await over(job().id)).state, 'done');
  const now = film();
  assert.deepEqual([currentClip(now, now.scenes[2]).file, now.scenes[2].composite, now.scenes[2].durationSec, now.exports[0].key === filmKey(now)], [`${walk}.mp4`, composite, durationSec, true]);
  assert.deepEqual(isFinished(), FINISHED, 'nothing has to be joined again');
  assert.equal(all("SELECT text FROM events WHERE text = 'You took the one from before back.'").length, 1);
  // The app has not looked at all of this film yet, and changing something in it had ended that. So it does that now.
  const look = one("SELECT * FROM jobs WHERE kind = 'inspect'");
  assert.deepEqual([look.project, look.title], [id, 'Check: A can for Betsy']);
  stopJob(look.id);
});

test('Whatever the report has found is seen in the film with one press, and another one leads to what can be changed in that scene', { skip: noPage }, async () => {
  // As if the app had looked at the film, and its picture stood still in the third scene for a while.
  const from = starts[2].at + 1.5;
  const seen = { seconds: film().exports[0].durationSec, width: 1080, height: 1920, cuts: [], frozen: [{ from, to: from + 2 }], dark: [], flashes: [], jumps: [], repeats: 0.02, sound: { loudness: -14.5, peak: -1.5, silent: [] } };
  const think = async (title) => (/^Checking/.test(title) ? { file: 'video-1.mp4', seen, words: null, cutsKnown: true, shots: null, moments: null, changes: null, voice: null } : null);
  fs.mkdirSync(path.join(projectDir(id), 'exports'), { recursive: true });
  fs.writeFileSync(path.join(projectDir(id), 'exports', 'video-1.mp4'), 'a film');
  await inspectVideo(id, { check() {}, run: async () => {}, think });
  await page.go(`${base}/#${id}`);
  const found = await page.run(async () => {
    await until(() => [...document.querySelectorAll('#film button')].find((b) => b.textContent === 'See what the app has found'), 'The report');
    await press('See what the app has found', { inside: '#film' });
    const item = await until(() => document.querySelector('#inspection ul.found p'), 'What it has found');
    const [show, change, ...more] = item.querySelectorAll('button');
    show.click();
    const at = document.querySelector('#inspection video').currentTime;
    const long = [...document.querySelectorAll('#inspection .direction .found')].find((l) => /^25 to 35 seconds/.test(l.querySelector('strong').textContent)).querySelectorAll('button').length;
    change.click();
    await until(() => !document.querySelector('#inspection').open && document.querySelector('#review .otherwise .chip'), 'What the app can change');
    return { says: item.innerText, more: more.length, at, long, title: document.querySelector('#review .pane h2').textContent };
  });
  assert.match(found.says, /^Scene 3: .+ Show me Change scene 3$/);
  assert.ok(Math.abs(found.at - (from - 1)) < 0.02, `${found.at} for ${from}`);
  assert.deepEqual([found.more, found.long, found.title], [0, 0, 'Scene 3 of 7, Walking over'], 'the whole film is too long, and no scene alone can change that');
  await page.run(async () => { await press('Cancel', { inside: '#review' }); await until(() => document.querySelector('#film').checkVisibility(), 'The film again'); });
  assert.deepEqual(isFinished(), FINISHED);
});

test('A line that should sound different is heard first, which takes no credits', { skip: noPage }, async () => {
  await page.go(`${base}/#${id}`);
  await wrongInTheWalk();
  const seen = await page.run(async () => {
    await press('The line should sound different', { inside: '#review' });
    const list = await until(() => document.querySelector('#pilot').open && document.querySelector('#pilot .said-lines'), 'Their lines');
    const card = list.parentElement;
    const open = [...list.querySelectorAll('li')].filter((l) => !l.querySelector('.row').hidden);
    await until(() => document.activeElement === open[0]?.querySelector('input'), 'The field for how it should sound');
    return { title: card.querySelector('h3').textContent, lines: list.querySelectorAll('audio').length, open: open.map((l) => l.querySelector('.story-n').textContent), bright: [...document.querySelectorAll('#pilot .primary')].map((b) => b.textContent.replace(/\d+/, 'N')) };
  });
  assert.deepEqual(seen, { title: 'Do your lines sound right?', lines: 2, open: ['3'], bright: ['Say it again (about N credits)'] }, 'the line that they came for');
  const row = one("SELECT * FROM jobs WHERE kind = 'lines'");
  assert.deepEqual([row.state, row.step, linesOf(film()).open, describeFilm(film()).whole], ['asking', 'lines-ok', [], true]);
  await page.run(async () => { await press('They sound right', { inside: '#pilot' }); await until(() => !document.querySelector('#pilot .said-lines'), 'It still asks'); });
  assert.equal((await over(row.id)).state, 'done');
  assert.deepEqual(isFinished(), FINISHED);

  // Before a voice has said them there is nothing to hear.
  await ok('PUT', `/api/projects/${id}`, { words: { opening: 'Good evening.' } });
  const { status, body } = await call('POST', AT, { hear: true });
  assert.deepEqual([status, body.error], [409, 'Somebody has to say your words first.']);
});
