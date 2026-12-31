// The strip at the top of the first page, see src/autopilot/going-on.js and public/going-part.js: whoever opens the app finds the film that they work on there, one
// sentence about where it stands, and one button that leads to the next step. Everybody in here is drawn by the tests themselves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { sayYes } from './helpers.js';
import { noPage, openPage } from './in-page.js';
import { noBrowser, ownLibrary } from './own-library.js';

const { base, ok, add } = await ownLibrary(test);
const { goingOn, whereItStands } = await import('../src/autopilot/going-on.js');
const { describeJob } = await import('../src/autopilot/index.js');
const { edit, one } = await import('../src/autopilot/db.js');
const { askingOf, describeFilm } = await import('../src/autopilot/directed.js');
const { addJob, answer, stopJob } = await import('../src/autopilot/engine.js');
const { keepClip } = await import('../src/composite/film.js');
const { dataDir, getProject, saveProject, writeJson } = await import('../src/storage.js');

const until = async (what, why) => { for (let i = 0; i < 3000; i += 1) { const now = await what(); if (now) return now; await new Promise((r) => { setTimeout(r, 40); }); } throw new Error(why); };
const choice = (saved) => writeJson(path.join(dataDir(), 'motion-test', 'roadside.json'), { saved });

test('Wherever the film stands, there is one sentence and one button for it, and nothing is asked twice', () => {
  const scene = (n, state, more = {}) => ({ scene: `s${n}`, n, name: ['The opening', 'Getting out', 'Walking over'][n - 1], state, job: null, sent: null, ...more });
  const film = (scenes, more = {}) => ({ scenes, next: null, comes: null, voice: null, films: null, whole: false, joins: null, ...more });
  const at = (scenes, more, rest = {}) => whereItStands({ film: film(scenes, more), ready: true, opening: true, ...rest });
  const kept = scene(1, 'kept');
  const early = (more, test = {}) => whereItStands({ film: null, ready: false, opening: false, asks: [], test: { running: null, short: null, drawn: null, opening: null, ...test }, ...more });
  const LATER = 'The pen broke. The app tries again at 7:35 AM.';
  const all = {
    'nothing yet': [early(), 'Go on with it', 'film'],
    'the opening picture waits': [early({ asks: [{}] }), 'Look at it', 'film'],
    'a yes to the opening': [early({ opening: true }), 'Go to the short test', 'test'],
    'the short test is made': [early({ opening: true }, { running: { id: 'd' }, short: {} }), 'Show me', 'test'],
    'the larger test is made': [early({ opening: true }, { running: { id: 'c' } }), 'Show me', 'test'],
    'the short test is there': [early({ opening: true }, { short: {}, drawn: { film: '/files/d.mp4' }, opening: { taken: true } }), 'Look at the short test', 'test'],
    'the opening is another one now': [early({ opening: true }, { short: {}, drawn: { film: '/files/d.mp4' }, opening: { taken: false } }), 'Go to the short test', 'test'],
    'the first scene comes': [at([scene(1, 'new')], { next: { scene: 's1', n: 1, does: 'make' } }), 'Go on with it', 'film', 's1'],
    'it is being made': [at([scene(1, 'new', { job: { state: 'working' } })]), 'Show me', 'pilot'],
    'it is tried again later': [at([kept, scene(2, 'new', { job: { state: 'waiting', why: LATER } })]), 'Show me', 'pilot'],
    'it could not be made': [at([kept, scene(2, 'new', { job: { state: 'failed' } })], { next: { scene: 's2', n: 2, does: 'make' } }), 'See why', 'pilot'],
    'it waits for a yes': [at([scene(1, 'look', { job: { state: 'asking' } })]), 'Look at it', 'pilot'],
    'it was made by hand': [at([scene(1, 'look')], { next: { scene: 's1', n: 1, does: 'look' } }), 'Go on with it', 'film', 's1'],
    'it was sent back': [at([kept, scene(2, 'look', { sent: 'slower', job: { state: 'asking' } })]), 'Open that scene', 'film', 's2'],
    'a note on the page': [at([kept, scene(2, 'wrong')]), 'Open that scene', 'film', 's2'],
    'a changed one': [at([kept, scene(2, 'changed')], { next: { scene: 's2', n: 2, does: 'make' } }), 'Go on with it', 'film', 's2'],
    'one whose words need more time': [at([kept, scene(2, 'changed', { longer: true })], { next: { scene: 's2', n: 2, does: 'make' } }), 'Go on with it', 'film', 's2'],
    'a picture of theirs waits': [at([kept, scene(2, 'new')], { next: { scene: 's2', n: 2, does: 'make' } }, { asks: [{}] }), 'Look at it', 'film'],
    'the next one is put together': [at([kept], { comes: { n: 2, name: 'Getting out' } }), 'Go on with it', 'film'],
    'the words need a voice': [at([kept], { next: { does: 'voice' } }), 'Go on', 'pilot'],
    'the words are said': [at([kept], { voice: { job: { state: 'working' } } }), 'Show me', 'pilot'],
    'the words are there': [at([kept], { voice: { job: { state: 'asking' } } }), 'Listen to them', 'pilot'],
    'the video AI could film it': [at([kept], { next: { scene: 's1', n: 1, does: 'film' } }), 'Go on', 'pilot'],
    'the video AI films': [at([kept], { films: { busy: true, scenes: [{ n: 1, state: 'working' }] } }), 'Show me', 'pilot'],
    'both versions are there': [at([kept], { films: { busy: true, scenes: [{ n: 1, state: 'asking' }] } }), 'Look at both', 'pilot'],
    'all can be joined': [at([kept], { next: { does: 'join' } }), 'Go on', 'pilot'],
    'they are being joined': [at([kept], { whole: true, joins: { state: 'working' } }), 'Show me', 'pilot'],
    'joining them waits': [at([kept], { whole: true, joins: { state: 'waiting', why: LATER } }), 'Show me', 'pilot'],
    'joining them has stopped': [at([kept], { whole: true, joins: { state: 'failed' } }), 'Look at it', 'pilot'],
    'it is finished': [at([kept], { whole: true }, { finished: new Date().toISOString() }), 'Watch it', 'film'],
  };
  for (const [when, [now, button, to, id]] of Object.entries(all)) {
    assert.deepEqual([now?.button, now?.to, now?.scene], [button, to, id], when);
    assert.match(now.says, /^[A-Z].*[.]$/, when);
    assert.doesNotMatch(now.says, /undefined|null|NaN/, when);
    assert.equal(!!now.busy, button === 'Show me', `${when}: only what needs nobody has no bright button`);
  }
  // Nobody has changed anything in a scene that is only made once more because the voice needs longer for its words, and so nothing says so.
  assert.deepEqual(['a changed one', 'one whose words need more time'].map((when) => all[when][0].says), ['Scene 2, "Getting out", was changed, so it is made again.', 'Scene 2, "Getting out", needs a little more time for your words, so it is made once more.']);
  assert.match(all['the short test is made'][0].says, /^The short test/);
  assert.deepEqual(['it is tried again later', 'joining them waits'].map((when) => all[when][0].says), [`Scene 2, "Getting out" waits. ${LATER}`, `Every scene has your yes. Joining them waits. ${LATER}`]);
  assert.match(all['the larger test is made'][0].says, /^The movement test/);
  const old = (more) => at([kept], { whole: true }, { finished: '2020-01-01T00:00:00Z', ...more })?.button;
  assert.deepEqual([old(), old({ newest: () => true })], [undefined, 'Watch it'], 'an old film stands there until they begin something else');
});

test('Whoever opens the app finds their film there, and its button is the only bright one', { skip: noBrowser || noPage }, async (t) => {
  assert.equal(goingOn(), null, 'as long as nobody has begun one');
  const page = await openPage();
  t.after(() => page.close());
  // What stands on the first page, and which buttons are bright there.
  const seen = () => page.run(async () => {
    const shown = (b) => b.checkVisibility() && !b.closest('dialog');
    return { strip: document.querySelector('#going').checkVisibility() ? document.querySelector('#going').innerText.replace(/\s+/g, ' ') : null, bright: [...document.querySelectorAll('button.primary')].filter(shown).map((b) => b.textContent) };
  });
  const comes = (words) => page.run((w) => until(() => document.querySelector('#going').innerText.includes(w), `"${w}" on the first page`).then(() => true), words);
  await page.first(() => { globalThis.wrong = []; addEventListener('error', (e) => wrong.push(e.message)); addEventListener('unhandledrejection', (e) => wrong.push(String(e.reason))); });
  await page.go(`${base}/`);
  await page.run(() => until(() => !document.querySelector('#new-form').hidden));
  const before = await seen();
  assert.equal(before.strip, null);
  assert.equal(before.bright.length, 2, 'as it always was');

  const who = await add('betsy', 'can');
  const { id } = await ok('POST', '/api/composites', { title: 'A can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } });
  await comes('First comes its opening picture');
  assert.deepEqual((await seen()).bright, ['Go on with it']);
  // Somebody writes down another idea, or presses one of the app: the button for that one is the bright one then, also when the strip above it is drawn anew. The film's button stays in its place.
  const writes = (text) => page.run((words) => { const box = document.querySelector('#idea'); box.value = words; box.dispatchEvent(new Event('input', { bubbles: true })); }, text);
  const goesOn = () => page.run(() => [...document.querySelectorAll('#going button')].filter((b) => b.checkVisibility()).at(-1).textContent);
  await writes('A cat in a small boat');
  assert.deepEqual([(await seen()).bright, await goesOn()], [['Make a quick preview'], 'Go on with it']);
  await writes('');
  assert.deepEqual((await seen()).bright, ['Go on with it']);
  await page.run(() => { document.querySelector('#idea-wall button').click(); });
  assert.deepEqual([(await seen()).bright, await goesOn()], [['Make a quick preview'], 'Go on with it']);
  await writes('');
  assert.deepEqual((await seen()).bright, ['Go on with it']);

  // With a yes to its opening picture comes the short test, and the button opens that window.
  await ok('POST', `/api/projects/${id}/runs`, { kind: 'pictures' });
  await until(async () => !(await ok('GET', '/api/status')).runs.some((r) => r.projectId === id && ['queued', 'running'].includes(r.status)), 'the picture never came');
  await comes('Your opening picture is there');
  await sayYes(id);
  await comes('Next is the short test');
  assert.match(goingOn().picture, new RegExp(`^/files/${id}/media/`), 'their opening picture stands beside it');
  assert.equal(await page.run(async () => { await press('Go to the short test'); await until(() => document.querySelector('.move-test h2')); return document.querySelector('#move').open; }), true);
  // Whoever opens that window without this button looks for their film there, too. So it comes first, and nothing below it is bright.
  assert.deepEqual(await page.run(async () => {
    document.querySelector('#move').close();
    document.querySelector('#animate').click();
    await until(() => document.querySelector('.move-library button'), 'the movements');
    return [document.querySelector('#move h2').textContent, document.querySelectorAll('.move-ways .primary, .move-library .primary').length];
  }), ['The short test of your film', 0]);
  await page.run(() => document.querySelector('#move').close());

  // With a yes to that one the scenes begin, and the button opens the one that is next.
  choice({ id: 'd', way: 'manual' });
  await comes('Next is scene 1, "The opening".');
  // Beside another app the window is only half as wide as the screen. Their film is in sight there too, and the list of all their videos behind one button.
  await page.size(746, 800);
  const list = await page.run(async () => {
    const [videos, more] = ['#project-list', '#list-open'].map((x) => document.querySelector(x));
    const button = document.querySelector('#going button').getBoundingClientRect();
    const all = [button.top > 0 && button.bottom < 400, videos.checkVisibility()];
    for (let i = 0; i < 2; i += 1) { more.click(); all.push([videos.checkVisibility(), more.getAttribute('aria-expanded')]); }
    more.click();
    return [...all, document.documentElement.scrollWidth <= innerWidth];
  });
  assert.deepEqual(list, [true, false, [true, 'true'], [false, 'false'], true]);
  await page.run(async () => { await press('Go on with it', { inside: '#going' }); await until(() => document.querySelector('.composer-makes .primary')); });
  assert.deepEqual([(await seen()).strip, (await seen()).bright], [null, ['Make this scene']], 'and there is only one bright button again');
  assert.equal(await page.run(() => document.querySelector('#title').value), 'A can for Betsy');
  const beside = () => page.run(async () => {
    await until(() => document.querySelector('.composer-makes .primary') && !document.body.innerText.includes('Opening the scene'));
    const at = ['.composer-screen', '.composer-lines', '.composer-makes .primary'].map((x) => document.querySelector(x).getBoundingClientRect());
    return [document.querySelector('#project-list').checkVisibility(), at.map((r) => r.top >= 0 && r.bottom <= innerHeight), at[0].right < at[1].left, document.documentElement.scrollWidth <= innerWidth];
  });
  assert.deepEqual(await beside(), [false, [true, true, true], true, true], 'the list is closed again, and the picture, the words and the next step stand beside each other');
  assert.deepEqual(await page.run(() => wrong), []);
  await page.go(`${base}/#${id}`);
  assert.deepEqual(await beside(), [false, [true, true, true], true, true], 'the same on a page that loads itself again, as it does after an update');
  await page.size(1280, 1260);
  assert.equal(await page.run(async () => { await until(() => !document.body.innerText.includes('Opening the scene')); const { top, bottom } = document.querySelector('.composer-makes .primary').getBoundingClientRect(); return top >= 0 && bottom <= innerHeight; }), true, 'which can be seen without scrolling');
  // Whoever presses it reads in its place that something is happening, because how far it is stands on top of the page.
  const inPlace = () => page.run(() => document.querySelector('.composer-makes').innerText.replace(/\s+/g, ' '));
  await page.run(async () => { await press('Make this scene'); await until(() => document.querySelector('.composer-makes').innerText.includes('It is being made right now')); });
  assert.match(await inPlace(), /When it is there, the next step stands here\. Show me how far it is$/);
  // When several scenes are made one after the other, the first of them may wait for their yes already. They read that here too, and don't have to wait for the others.
  const { scenes: [first] } = getProject(id);
  const made = (is) => { const p = getProject(id); if (is) keepClip(p, p.scenes[0], { file: 'scene-1.mp4', seconds: 5, beside: { rows: [] } }, new Set()); else p.media[first.id].clips = []; saveProject(p); };
  made(true);
  const job = addJob({ kind: 'scene', title: 'Scene 1', wants: { scene: first.id }, project: id });
  edit('jobs', job, { state: 'asking', step: 'scene-ok' });
  await page.run(() => until(() => document.querySelector('.composer-makes').innerText.includes('waits for your yes')));
  assert.match(await inPlace(), /^Scene 1 is made, and waits for your yes\. Meanwhile the app goes on with the next one\. Look at scene 1 Show me how far it is$/);
  assert.deepEqual((await seen()).bright, ['Look at scene 1']);
  assert.equal(await page.run(async () => { await press('Look at scene 1'); await until(() => document.querySelector('#pilot').open); document.querySelector('#pilot').close(); return true; }), true, 'the button leads to the question');
  // In a narrow window the list of what is being made would stand right above the same words on the page of this video.
  const lists = async (w, h) => { await page.size(w, h); return page.run(() => ['#queue', '#progress'].map((x) => document.querySelector(x).checkVisibility())); };
  assert.deepEqual([await lists(746, 800), await lists(1280, 1260)], [[false, true], [true, true]]);
  // They have said yes. That is written down once the app has finished what it is at work on, and until then nothing sounds as if that scene was made again.
  answer(job, { yes: true, pick: 'next' });
  assert.deepEqual([describeFilm(getProject(id)).scenes[0].job.said, describeJob(one('SELECT * FROM jobs WHERE id = ?', job)).answered, askingOf(getProject(id))], [true, true, null]);
  stopJob(job);
  made(false);
  await page.run(() => until(() => document.querySelector('.composer-makes').innerText.includes('It is being made right now')));
  await page.run(async () => { document.querySelector('#stop').click(); await until(() => document.querySelector('.composer-makes .primary')); });
  assert.match(await inPlace(), /Make this scene$/, 'and it is there again when somebody has stopped it');

  // A video that follows no plan has nothing to do with it.
  const film = getProject(id);
  delete film.direction;
  saveProject(film);
  assert.equal(goingOn(), null);
  assert.deepEqual(await page.run(() => wrong), []);
});

test('What somebody asked for last is what they see, also when the answer to something before that comes later', { skip: noBrowser || noPage }, async (t) => {
  const who = await add('betsy', 'can');
  await ok('POST', '/api/composites', { title: 'Another can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } });
  const page = await openPage();
  t.after(() => page.close());
  // The page needs a moment to start, and one to open a video. Here the answers that it waits for then are kept back until they are let go.
  await page.first(() => {
    const real = window.fetch;
    Object.assign(window, { wrong: [], held: [] });
    for (const what of ['error', 'unhandledrejection']) addEventListener(what, (e) => window.wrong.push(e.message ?? String(e.reason)));
    window.fetch = async (...asks) => { const answer = await real(...asks); if (/\/api\/(writer|projects\/[^/]+)$/.test(asks[0])) await new Promise((go) => { window.held.push({ of: asks[0], go }); }); return answer; };
  });
  await page.go(`${base}/`);
  const letGo = (what) => page.run(async (part) => {
    const about = (h) => h.of.includes(part);
    await until(() => window.held.some(about), `An answer about ${part}`);
    for (const h of window.held.filter(about)) { window.held.splice(window.held.indexOf(h), 1); h.go(); }
  }, what);
  const opens = () => page.run(() => press('Go on with it', { inside: '#going' }));
  const isThere = () => page.run(async () => { await until(() => location.hash && !document.querySelector('#new-form').checkVisibility()); return document.querySelector('#title').value; });
  // They leave it again, and only then everything else is answered.
  const leaves = () => page.run(async () => {
    document.querySelector('#new').click();
    for (let i = 0; i < 8; i += 1) { await new Promise((r) => { setTimeout(r, 100); }); for (const h of window.held.splice(0)) h.go(); }
    return [document.querySelector('#new-form').checkVisibility(), location.hash];
  });

  await opens();
  await letGo('projects/');
  assert.equal(await isThere(), 'Another can for Betsy');
  await letGo('writer');
  await page.run(() => new Promise((r) => { setTimeout(r, 700); }));
  assert.deepEqual(await leaves(), [true, ''], 'the page has started only now, and did not open it once more');
  await opens();
  await page.run(() => until(() => window.held.some((h) => h.of.includes('projects/')), 'The answer with the film'));
  assert.deepEqual(await leaves(), [true, ''], 'they had left it before it was there');
  assert.deepEqual(await page.run(() => window.wrong), []);
});

test('Whatever breaks while the app works out how far a film is, the way into it stays', async (t) => {
  const who = await add('betsy', 'can');
  const { id } = await ok('POST', '/api/composites', { title: 'A third can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } });
  const film = getProject(id);
  keepClip(film, film.scenes[0], { file: 'scene-1.mp4', seconds: 5, beside: { rows: [] } }, new Set());
  saveProject(film);
  const job = addJob({ kind: 'scene', title: 'Scene 1', wants: { scene: film.scenes[0].id }, project: id });
  edit('jobs', job, { state: 'asking', step: 'scene-ok', note: 'Scene 1 is made. Only you can say whether it is right.' });
  const [log, usual] = [[], console.error];
  console.error = (what) => log.push(what);
  t.after(() => { console.error = usual; stopJob(job); saveProject(film); });
  assert.match(goingOn().says, /^First comes its opening picture/);

  // Nothing of that can be read any more: its clips and its finished films are no lists.
  saveProject({ ...film, exports: 7, media: { [film.scenes[0].id]: { clips: 7 } } });
  for (let i = 0; i < 2; i += 1) {
    assert.deepEqual(await ok('GET', '/api/autopilot/next'), { project: id, title: film.title, picture: null, says: 'Everything that you have made is there. Open it to go on.', button: 'Open your film', to: 'film' });
    const now = await ok('GET', '/api/autopilot');
    assert.deepEqual([now.film.project, now.film.title, now.film.scenes, now.film.next], [id, film.title, [], null]);
    assert.match(now.film.why, /Everything that you have made is still there\.$/);
    // The question is still there with its words, only without what is shown beside it.
    assert.deepEqual([now.jobs.map((j) => [j.id, j.asks]), now.needs.filter((n) => n.job === job).map((n) => n.text)], [[[job, null]], ['Scene 1 is made. Only you can say whether it is right.']]);
  }
  assert.equal(new Set(log).size, log.length, `and each mistake stands in the log once: ${log}`);
  assert.ok(log.length >= 3, `${log}`);
});

test('Whoever is asked whether a scene is right sees all of its film, with a sign that plays it', { skip: noBrowser || noPage }, async (t) => {
  const page = await openPage(`${base}/`);
  t.after(() => page.close());
  const seen = await page.run(async () => {
    // One made scene waits for an answer.
    const real = globalThis.fetch;
    const asks = { step: 'scene-ok', scene: 's1', n: 1, name: 'The opening', url: '/files/none/media/none.mp4', upTo: { url: '/files/none/media/up-to-here.mp4', seconds: 9.6 }, given: [], rows: [], then: { n: 2, name: 'Getting out' }, text: 'Scene 1 is made. Only you can say whether it is right.' };
    globalThis.fetch = async (url, ...more) => {
      const answer = await real(url, ...more);
      if (!/\/api\/autopilot$/.test(url)) return answer;
      const now = await answer.json();
      const job = { id: 'j1', kind: 'scene', state: 'asking', title: 'Scene 1 of a film', project: 'its-film', steps: [], asks };
      return new Response(JSON.stringify({ ...now, jobs: [job], needs: [{ what: 'answer', job: 'j1', title: job.title, text: asks.text }] }), { headers: { 'content-type': 'application/json' } });
    };
    await until(() => !document.querySelector('#new-form').hidden);
    document.querySelector('#pilot').style.height = '632px'; // as high as it is in a window of 673 points
    document.querySelector('#pilot-open').click();
    const film = await until(() => document.querySelector('#pilot .side-result > video'));
    const sign = document.querySelector('#pilot .play-sign');
    const [f, s, body] = [film, sign, document.querySelector('#pilot .pilot-body')].map((x) => x.getBoundingClientRect());
    let played = 0;
    film.play = () => { played += 1; film.dispatchEvent(new Event('play')); return Promise.resolve(); };
    const [signs, bars] = [[!sign.hidden], [film.controls]];
    sign.click();
    signs.push(!sign.hidden);
    bars.push(film.controls);
    film.dispatchEvent(new Event('ended'));
    signs.push(!sign.hidden);
    // The same place shows the film up to here, from its beginning, and that scene alone again.
    const ways = [...document.querySelectorAll('#pilot .film-ways button')];
    const now = () => [film.getAttribute('src').split('/').at(-1), ...ways.map((w) => w.getAttribute('aria-pressed') === 'true')];
    const shows = [now()];
    for (const w of [ways[1], ways[0]]) { w.click(); shows.push(now()); }
    const middle = (r) => [r.x + r.width / 2, r.y + r.height / 2].map(Math.round);
    const clicks = [false, true].map((bar) => { film.controls = bar; const before = played; film.click(); return played - before; }); // into the picture itself
    return { clicks, all: f.top >= body.top && f.bottom <= body.bottom, height: Math.round(f.height), shape: Math.round((f.width / f.height) * 100) / 100, middles: [middle(f), middle(s)], low: s.top > f.top + f.height * 0.6 && s.bottom < f.bottom - 44, bars, played, signs, ways: ways.map((w) => w.textContent), shows, bright: [...document.querySelectorAll('#pilot button.primary')].filter((b) => b.checkVisibility()).map((b) => b.textContent) };
  });
  assert.equal(seen.all, true, 'nothing of it lies below the edge of the window');
  assert.ok(seen.height > 330, `it is as large as there is room for, ${seen.height} points`);
  assert.equal(seen.shape, 0.56);
  assert.equal(seen.middles[0][0], seen.middles[1][0], 'the sign stands in the middle from left to right');
  assert.equal(seen.low, true, 'and low in the picture, so it never lies on the face that the question is about');
  assert.deepEqual(seen.bars, [false, true], "the browser's own bar, with a second sign in some of them, comes with the first play");
  assert.deepEqual([seen.played - 1, seen.signs], [3, [true, false, true]], 'gone while it plays, and there again when it is over');
  assert.deepEqual(seen.clicks, [1, 0], 'a click into the picture plays it too, and with its bar the browser does that itself');
  assert.deepEqual([seen.ways, seen.shows], [['Only this scene', 'Your film up to here, 10 seconds'], [['none.mp4', true, false], ['up-to-here.mp4', false, true], ['none.mp4', true, false]]]);
  assert.deepEqual(seen.bright, ['Keep it, and make the next one: Getting out']);
  // In a window that stands beside another app it is smaller, but still beside the question.
  await page.size(746, 800);
  const beside = await page.run(() => {
    document.querySelector('#pilot').style.height = '';
    const [film, says, keep, body] = ['.side-result > video', '.side-left > h2', '.side-left .primary', '.pilot-body'].map((x) => document.querySelector(`#pilot ${x}`).getBoundingClientRect());
    // The four ways to work have only their names then, all in one line. In a window that is too low for the question the buttons stay in sight, and nothing looks
    // out below them.
    const modes = [...document.querySelectorAll('#pilot .pilot-modes strong')].map((x) => x.getBoundingClientRect());
    const [own, row] = [document.querySelector('#pilot'), document.querySelector('#pilot .side-left > .row:not(.film-ways)')];
    own.style.height = '430px';
    const [low, yes] = [document.querySelector('#pilot .pilot-body'), row.querySelector('.primary')].map((x) => x.getBoundingClientRect());
    const below = [Math.round(low.bottom - row.getBoundingClientRect().bottom), yes.top >= low.top && yes.bottom <= low.bottom];
    own.style.height = '';
    return [says.right <= film.left, [film, says, keep].map((r) => r.top >= body.top && r.bottom <= body.bottom), Math.round((film.width / film.height) * 100) / 100, film.width > 200,
      modes.length, new Set(modes.map((r) => Math.round(r.top))).size, modes.every((r) => r.width > 40 && r.right <= body.right), below];
  });
  assert.deepEqual(beside, [true, [true, true, true], 0.56, true, 4, 1, true, [0, true]]);
  await page.size(1280, 1260);
  await page.run(() => { document.querySelector('#pilot').style.height = '632px'; });
  // Something is wrong with it: there is what the app can change by itself, and one press sends that. The box is for everything else.
  const wrong = await page.run(async () => {
    const [answers, sent] = [globalThis.fetch, []];
    globalThis.fetch = async (url, more = {}) => {
      if (!/\/api\/autopilot\/film/.test(url)) return answers(url, more);
      sent.push(more.method === 'POST' ? JSON.parse(more.body) : url.split('?')[1]);
      if (more.method === 'POST') return answers('/api/autopilot');
      return new Response(JSON.stringify({ changes: [['steps-1', 'I walk slower'], ['steps-2', 'I walk faster'], ['pause-1', 'I look longer at the beginning, for 3 seconds']].map(([id, says]) => ({ id, says, seconds: 5 })) }), { headers: { 'content-type': 'application/json' } });
    };
    await press('Something is wrong', { inside: '#pilot' });
    const box = document.querySelector('#pilot .wish');
    const chips = await until(() => { const all = [...box.querySelectorAll('.chip')]; return all.length && all; }, 'What the app can change');
    const [r, body] = [box.getBoundingClientRect(), document.querySelector('#pilot .pilot-body').getBoundingClientRect()];
    const looks = { says: box.querySelector('p').textContent, chips: chips.map((c) => c.textContent), example: box.querySelector('textarea').placeholder, inSight: r.top >= body.top && r.bottom <= body.bottom + 1 };
    chips[1].click();
    await until(() => sent.length > 1, 'What was pressed');
    return { ...looks, sent };
  });
  assert.deepEqual([wrong.says, wrong.example], ['What should be different in this scene?', 'Something else? Write it down, for example: I turn my head too early']);
  assert.deepEqual([wrong.chips.slice(0, 2), wrong.chips.length], [['I walk slower', 'I walk faster'], 3]);
  assert.deepEqual(wrong.sent, ['scene=s1&of=its-film', { scene: 's1', change: 'steps-2', of: 'its-film' }], 'about the film of this scene, also when another one was changed since');
  assert.equal(wrong.inSight, true, 'and all of it is in sight');
});

test('Beside another app the button for the yes to a first picture is in sight, however much stands above it, and then the film goes on where it is made', { skip: noBrowser || noPage }, async (t) => {
  const who = await add('betsy', 'can');
  const { id, scenes: [{ id: opening }] } = await ok('POST', '/api/composites', { title: 'Beside each other', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } });
  await ok('POST', `/api/projects/${id}/composite/scene`, { after: opening });
  const second = getProject(id).scenes[1].id;
  const page = await openPage(`${base}/`);
  t.after(() => page.close());
  await page.size(746, 800);
  const [short, long, after] = await page.run(async (film, first, next) => {
    // The app asks about the first picture of its second scene, and shows it beside four originals. rows: how much was measured in it. waits: whether the Autopilot waits for that yes.
    let [rows, waits, asked] = [1, false, true];
    const said = [];
    const real = globalThis.fetch;
    const drawn = (w, h) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="teal"/></svg>`)}`;
    const originals = [['Sam', 'composited'], ['Old cart', 'composited'], ['Red can', 'composited'], ['Evening hill', 'generated']].map(([name, made]) => ({ name, made, url: drawn(300, 200) }));
    globalThis.fetch = async (url, ...more) => {
      const json = (body) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
      if (/approval\/look-2$/.test(url)) { said.push(JSON.parse(more[0].body).answer); asked = false; return json(await (await real(`/api/projects/${film}`)).json()); }
      const answer = await real(url, ...more);
      if (/\/api\/autopilot$/.test(url) && waits) return json({ ...await answer.json(), jobs: [{ id: 'j1', kind: 'scene', project: film, state: 'waiting', title: 'Scene 2 of a film', steps: [] }] });
      if (!asked || !new RegExp(`/api/projects/${film}$`).test(url)) return answer;
      const measured = Array.from({ length: rows }, () => ({ state: 'same', text: 'Sam in Old cart looks like your picture: the same lines and proportions, and the same colours in the light of this place, which makes them darker and redder.' }));
      const ask = { id: 'look-2', about: 'look', scene: next, moment: true, name: 'The can', made: 'composited', originals, says: 'Your files stand in it as they are. What was newly made is marked.', result: { url: drawn(360, 640), more: [{ at: 4, shows: ['Red can'], url: drawn(360, 640) }] }, measured, choices: ['yes', 'no', 'change'], pieces: [{ name: 'Sam', made: 'composited', says: 'It stands there.', originals: [] }] };
      const now = await answer.json(); // with a yes to its opening, and to the short test
      return json({ ...now, asks: [ask], steps: { ...now.steps, opening: true, movement: 'd', ready: true }, review: { ...now.review, scenes: [{ id: first, state: 'kept' }] } });
    };
    const [seen, after, bright] = [[], [], []];
    for (rows of [1, 7]) {
      asked = true;
      document.querySelector('#new').click();
      await until(() => !document.querySelector('#new-form').hidden, 'the first page');
      (await until(() => [...document.querySelectorAll('#project-list button')].find((b) => b.textContent.includes('Beside each other')), 'the film in the list')).click();
      const yes = await until(() => [...document.querySelectorAll('#asks .primary')].find((b) => b.textContent === 'Yes, film it' && b.getBoundingClientRect().width && document.querySelectorAll('#asks .measured li').length === rows), 'the question');
      await Promise.all([...document.querySelectorAll('#asks img')].map((i) => i.decode()));
      document.querySelector('.strip .tile').click(); // they look at the opening once more meanwhile
      await until(() => document.querySelector('.strip .tile').classList.contains('open'), 'the opening');
      document.querySelector('#asks').scrollIntoView({ block: 'start', behavior: 'instant' });
      const [b, title, picture] = [yes, document.querySelector('#asks h2'), document.querySelector('#asks .side-result > img')].map((x) => x.getBoundingClientRect());
      const over = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      seen.push([title, picture, b].map((r) => r.top >= 0 && r.bottom <= innerHeight).concat(yes.contains(over), title.right <= picture.left, document.querySelector('#asks .side-left').scrollHeight > innerHeight));
      bright.push([...document.querySelectorAll('button.primary')].filter((x) => x.checkVisibility()).map((x) => x.textContent));
      // After that yes the Autopilot goes on with the scene, if it was the one that waited, and its window shows how far it is.
      waits = rows > 1;
      yes.click();
      await until(() => document.querySelector('#asks').hidden && (!waits || document.querySelector('#pilot').open), 'what comes after the yes');
      await new Promise((r) => { setTimeout(r, 300); });
      after.push(document.querySelector('#pilot').open);
    }
    return [...seen, [after, said, bright]];
  }, id, opening, second);
  assert.deepEqual(short, [true, true, true, true, true, false], 'the question, the picture and the yes, without scrolling');
  assert.deepEqual(long, [true, true, true, true, true, true], 'the same when there is more to read than fits into the window');
  assert.deepEqual(after.slice(0, 2), [[false, true], ['yes', 'yes']], 'whoever made it on the page of the film stays there');
  assert.deepEqual(after[2], [['Yes, film it'], ['Yes, film it']], 'and below the question no other button leads away from it');
});

test('Whoever has said yes to a scene sees how far the next one is, however many there are already', { skip: noBrowser || noPage }, async (t) => {
  const page = await openPage(`${base}/`);
  t.after(() => page.close());
  const seen = await page.run(async () => {
    const real = globalThis.fetch;
    let [project, state] = ['film', 'working'];
    globalThis.fetch = async (url, ...more) => {
      const answer = await real(url, ...more);
      if (!/\/api\/autopilot$/.test(url)) return answer;
      const now = await answer.json();
      const scenes = [1, 2, 3, 4, 5, 6].map((n) => ({ scene: `s${n}`, n, name: `Scene ${n}`, state: n < 6 ? 'kept' : 'new', url: null, sent: null, rows: [], job: n < 6 ? null : { id: 'j1', state } }));
      const job = { id: 'j1', kind: 'scene', kindName: 'A scene', state, project, title: 'Scene 6 of a film', at: 1, note: 'Making the scene', steps: [{ id: 'film', name: 'Make the scene', state: 'working' }], left: 90 };
      const film = { project: 'film', title: 'A film', name: 'Stranded', why: null, scenes, next: null, comes: null, whole: false, joins: null, ends: false, voice: null, films: null };
      return new Response(JSON.stringify({ ...now, jobs: [job], film, working: { id: 'j1', step: 'film', run: { step: 'Drawing scene 6', done: 0, total: 2, secondsLeft: 60, projectId: project } } }), { headers: { 'content-type': 'application/json' } });
    };
    await until(() => !document.querySelector('#new-form').hidden);
    document.querySelector('#pilot').style.height = '632px';
    document.querySelector('#pilot-open').click();
    const at = () => {
      const [work, film] = ['.pilot-work', '.pilot-film'].map((x) => document.querySelector(`#pilot ${x}`));
      const [a, b] = [work.querySelector('progress'), document.querySelector('#pilot .pilot-body')].map((x) => x.getBoundingClientRect());
      return { above: !!(work.compareDocumentPosition(film) & Node.DOCUMENT_POSITION_FOLLOWING), inSight: a.top >= b.top && a.bottom <= b.bottom };
    };
    await until(() => document.querySelector('#pilot .pilot-work progress'));
    const all = [at()];
    // Work on something else stands below the film.
    project = 'other';
    await until(() => !at().above);
    all.push(at().above);
    project = 'film';
    await until(() => at().above);
    all.push(at());
    return all;
  });
  assert.deepEqual(seen, [{ above: true, inSight: true }, false, { above: true, inSight: true }]);
  // In a window beside another app too, and all of their scenes with it: the four ways to work only have their names then.
  await page.size(746, 800);
  assert.deepEqual(await page.run(() => {
    document.querySelector('#pilot').style.height = '';
    const body = document.querySelector('#pilot .pilot-body').getBoundingClientRect();
    return ['.pilot-work progress', '.film-scenes'].map((x) => document.querySelector(`#pilot ${x}`).getBoundingClientRect()).map((r) => r.top >= body.top && r.bottom <= body.bottom);
  }), [true, true]);
});

test('After the yes to the last scene the button for the voice is in sight, and whoever has to connect ElevenLabs for it comes back by themselves', { skip: noBrowser || noPage }, async (t) => {
  const page = await openPage(`${base}/`);
  t.after(() => page.close());
  const seen = await page.run(async () => {
    const real = globalThis.fetch;
    let [connected, out] = [false, false];
    const sent = [];
    const json = (data) => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
    globalThis.fetch = async (url, ...more) => {
      if (/\/api\/voices$/.test(url) && more[0]?.method === 'PUT') { connected = JSON.parse(more[0].body).key === 'sk_mine'; return json({ ...await (await real('/api/voices')).json(), ready: connected }); }
      const leaves = /\/api\/autopilot\/film$/.test(url); // somebody leaves the words out, or wants them after all
      if (leaves) { sent.push(JSON.parse(more[0].body)); out = sent.at(-1).silent; }
      const answer = await (leaves ? real('/api/autopilot') : real(url, ...more));
      if (!leaves && !/\/api\/autopilot$/.test(url)) return answer;
      const scenes = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ scene: `s${n}`, n, name: `Scene ${n}`, state: 'kept', url: null, sent: null, rows: [], job: null }));
      const voice = { lines: [1, 3, 4, 5].map((n) => ({ n, text: 'It is getting dark now.', how: 'quietly' })), open: out ? [] : [1, 3, 4, 5], out, by: 'Sean', plan: true, credits: 410, left: connected ? 100000 : null, why: connected ? null : 'ElevenLabs is not connected yet', offline: false, other: false, job: null };
      return json({ ...await answer.json(), film: { project: 'film', title: 'A film', name: 'Stranded', why: null, scenes, next: out ? null : { does: 'voice', scene: null, n: null }, comes: null, whole: out, joins: null, ends: true, voice, films: null } });
    };
    await until(() => !document.querySelector('#new-form').hidden);
    document.querySelector('#pilot').style.height = '632px';
    document.querySelector('#pilot-open').click();
    const bright = () => {
      const b = document.querySelector('#pilot .pilot-film button.primary');
      const [a, all] = [b, document.querySelector('#pilot .pilot-body')].map((x) => x.getBoundingClientRect());
      return [b.textContent, a.top >= all.top && a.bottom <= all.bottom];
    };
    const all = [await until(() => document.querySelector('#pilot .pilot-film button.primary') && bright())];
    await press('Connect ElevenLabs');
    const box = document.querySelector('#voices');
    await until(() => box.open);
    const key = box.querySelector('input');
    // A key that is just made may do nothing at ElevenLabs, so the window says what to set.
    all.push([document.activeElement === key, box.querySelectorAll('select').length, [...box.querySelectorAll('button')].map((b) => b.textContent), /Text to Speech to "Access", Voices to "Read", and User to "Access"/.test(box.querySelector('ol').textContent)]);
    key.value = 'sk_mine';
    await press('Connect', { inside: '#voices' });
    await until(() => !box.open);
    await until(() => bright()[0] !== 'Connect ElevenLabs');
    all.push(bright());
    // A film without any words, and the way back to them.
    await press('Leave the words out', { inside: '#pilot' });
    await until(() => bright()[0] === 'Watch your film');
    all.push([document.querySelector('#pilot .pilot-film > p').textContent, bright()]);
    await press('Put my words into it', { inside: '#pilot' });
    await until(() => bright()[0] !== 'Watch your film');
    all.push(bright(), sent);
    return all;
  });
  assert.deepEqual(seen, [
    ['Connect ElevenLabs', true], [true, 0, ['Close', 'Connect'], true], ['Let Sean say them', true],
    ['Every scene has your yes, and the film is joined, without your words.', ['Watch your film', true]], ['Let Sean say them', true], [{ silent: true, of: 'film' }, { silent: false, of: 'film' }],
  ]);
});

test('The page of a finished film leads to what the app has found in it, as soon as it has checked it by itself', { skip: noBrowser || noPage }, async (t) => {
  const who = await add('can');
  const { id } = await ok('POST', '/api/composites', { title: 'Only a can', uses: [{ profile: who.can }], seconds: 2 });
  const folder = path.join(dataDir(), 'projects', id, 'exports');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'film.mp4'), 'a film');
  saveProject({ ...getProject(id), exports: [{ file: 'film.mp4', film: true, preview: false, durationSec: 63, starts: [], createdAt: new Date().toISOString() }] });
  const page = await openPage(`${base}/`);
  t.after(() => page.close());
  const seen = await page.run(async () => {
    const real = globalThis.fetch;
    const answers = [{ report: null, job: { state: 'waiting', note: 'Only 16 GB are free. Make some room.' } }, { report: null, job: { state: 'working' } }, { report: { file: 'film.mp4', points: 37.04, of: 44 }, job: null }];
    globalThis.fetch = (url, ...more) => (/\/inspect$/.test(url) ? Promise.resolve(new Response(JSON.stringify(answers.length > 1 ? answers.shift() : answers[0]), { headers: { 'content-type': 'application/json' } })) : real(url, ...more));
    await until(() => document.querySelector('#project-list button'));
    await press('Only a can', { begins: true, inside: '#project-list' });
    const row = () => { const b = [...document.querySelectorAll('#film button')].find((x) => /the app|how far/.test(x.textContent)); return b ? [b.textContent, b.nextSibling.textContent] : null; };
    const all = [];
    for (const words of ['Only 16 GB', 'checking it right now', 'has checked']) { await until(() => row()?.[1].includes(words), words); all.push(row()); }
    return all;
  });
  // Whoever presses "Watch your film" in the window of the Autopilot may stand anywhere on that page, and sees the film, not what stood there before.
  const watched = await page.run(async (project) => {
    const real = globalThis.fetch;
    globalThis.fetch = async (url, ...more) => {
      const answer = await real(url, ...more);
      if (!/\/api\/autopilot$/.test(url)) return answer;
      const film = { project, title: 'Only a can', name: 'Only a can', why: null, scenes: [], next: null, comes: null, whole: true, joins: null, ends: true, voice: null, films: null };
      const jobs = [['a', 'waiting', 'Only 16 GB are free. Make some room.', 30], ['b', 'waiting', null, null], ['c', 'paused', 'You stopped it', 120]].map(([job, state, note, left]) => ({ id: job, title: job, kind: 'joined', state, note, left, steps: [] }));
      return new Response(JSON.stringify({ ...await answer.json(), film, jobs }), { headers: { 'content-type': 'application/json' } });
    };
    let played = 0;
    HTMLMediaElement.prototype.play = () => { played += 1; return Promise.resolve(); };
    scrollTo(0, 1e5);
    const film = () => Math.round(document.querySelector('#film').getBoundingClientRect().top);
    const before = film();
    document.querySelector('#pilot-open').click();
    await until(() => [...document.querySelectorAll('#pilot .pilot-film button')].some((b) => b.textContent === 'Watch your film'));
    const line = [...document.querySelectorAll('#pilot .queued li .hint')].map((x) => x.textContent);
    await press('Watch your film', { inside: '#pilot' });
    await until(() => played);
    const now = film();
    return { line, above: before < 0, top: now >= 0 && now < 24, played, open: document.querySelector('#pilot').open };
  }, id);
  assert.deepEqual(watched, { line: ['Waits for its turn. Only 16 GB are free. Make some room. Less than a minute of work.', 'Waits for its turn', 'Paused: You stopped it. About 2 minutes of work.'], above: true, top: true, played: 1, open: false }, 'the film lies at the top of the window, and it plays');
  assert.deepEqual(seen, [
    ['See how far it is', 'The app checks it by itself. Only 16 GB are free. Make some room.'],
    ['See how far it is', 'The app is checking it right now.'],
    ['See what the app has found', 'It has checked all of it. 37 of 44 points, for what could be checked.'],
  ]);
});
