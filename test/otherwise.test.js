// After "Something is wrong" about a scene of the film: what the app can change in it by itself, one press each, and that nothing else is changed by it, see
// src/lab/otherwise.js and public/otherwise.js. Everybody in here is drawn by the tests themselves.
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { sayYes } from './helpers.js';
import { noPage, openPage } from './in-page.js';
import { noBrowser, ownLibrary } from './own-library.js';

const { base, call, ok, over, agreed, add } = await ownLibrary(test);
process.env.NOSTALGIA_SCENES = '180x320x12x1';
const { all, one } = await import('../src/autopilot/db.js');
const { quiet } = await import('../src/autopilot/engine.js');
const { isWhole } = await import('../src/autopilot/directed.js');
const { goingOn } = await import('../src/autopilot/going-on.js');
const { filesIn } = await import('../src/composite/made.js');
const { currentClip } = await import('../src/media.js');
const { say, stateOf } = await import('../src/review.js');
const { filesNow } = await import('../src/versions.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { dataDir, getProject, saveProject, writeJson } = await import('../src/storage.js');

const until = async (what, why) => { for (let i = 0; i < 3000; i += 1) { const now = await what(); if (now) return now; await new Promise((r) => { setTimeout(r, 40); }); } throw new Error(why); };
const AT = '/api/autopilot/film';
const offered = async (scene) => (await ok('GET', `${AT}?scene=${scene}`)).changes;
const live = () => one("SELECT * FROM jobs WHERE state IN ('waiting', 'working', 'asking', 'paused')");
const asked = async (job) => (await ok('GET', '/api/autopilot')).jobs.find((j) => j.id === job).asks.text;
let id; // of the film
const film = () => getProject(id);
const clips = (scene) => film().media[scene].clips.length;

test('What can be changed in a scene is said in the words of whoever says it, and asking for it changes nothing', { skip: noBrowser }, async () => {
  // They stand there for two seconds, an old cart is on the other side, and a can stands in the grass. Then they walk over.
  const who = await add('can', 'hill', 'betsy');
  ({ id } = await ok('POST', '/api/composites', { title: 'Betsy stands there', uses: [{ profile: who.can }, { profile: who.betsy }], background: { profile: who.hill }, seconds: 2 }));
  const project = film();
  const c = project.scenes[0].composite;
  const [can, betsy] = ['Red can', 'Betsy'].map((name) => c.things.find((t) => t.name === name));
  Object.assign(can, { keys: [{ t: 0, side: 2.2, far: 4.4 }], tall: 0.42 });
  Object.assign(betsy, { keys: [{ t: 0, side: -0.2, far: 7 }], ignores: true });
  const first = cleanScene({ ...c, things: [betsy, can], camera: { kind: 'you' }, you: { does: [{ id: 'a', what: 'wait', seconds: 2 }] } });
  first.seconds = Math.ceil(planOf(project, first).you.seconds * 10) / 10;
  project.scenes = sanitizeScenes([{ title: 'The opening', composite: first }]);
  project.direction = { id: 'stranded', driver: betsy.asset, vehicle: betsy.asset, fuel: can.asset };
  saveProject(project);
  const [{ id: scene }] = film().scenes;

  const before = JSON.stringify(film());
  assert.deepEqual((await offered(scene)).map((o) => [o.says, Object.keys(o).sort().join()]), [['I look longer at the beginning, for 3.5 seconds', 'id,says,seconds'], ['I look shorter at the beginning, for 0.5 seconds', 'id,says,seconds']]);
  assert.equal(JSON.stringify(film()), before);
  assert.equal((await call('GET', `${AT}?scene=nowhere`)).status, 404);
  const early = await call('POST', AT, { scene, change: 'pause-1' });
  assert.deepEqual([early.status, early.body.error], [409, 'First it needs your yes to the opening picture.'], 'no scene is made before that, also not like this');
  assert.equal(JSON.stringify(film()), before);
});

test('One press, and the scene is made again like that. Everything else stays, also the scene after it', { skip: noBrowser }, async () => {
  await ok('POST', `/api/projects/${id}/runs`, { kind: 'pictures' });
  await until(async () => !(await ok('GET', '/api/status')).runs.some((r) => r.projectId === id && ['queued', 'running'].includes(r.status)), 'the picture never came');
  await sayYes(id);
  writeJson(path.join(dataDir(), 'motion-test', 'roadside.json'), { saved: { id: 'd', way: 'manual' } });
  await ok('POST', AT, {});
  let job = await agreed(live().id);
  assert.deepEqual([job.title, job.step], ['Scene 1 of Betsy stands there', 'scene-ok'], job.error ?? job.note);
  assert.doesNotMatch(await asked(job.id), /Last time/);
  // The scene after it is there already, and goes on from where this one ends.
  await ok('POST', `/api/projects/${id}/composite/scene`, { story: true });
  const [was, next] = film().scenes;
  const kinds = (await offered(next.id)).map((o) => o.says);
  assert.ok(['I walk slower', 'I walk faster'].every((s) => kinds.includes(s)), kinds.join('; '));
  assert.equal((await call('POST', AT, { scene: was.id, change: 'steps-1' })).body.error, 'That can\'t be changed in this scene any more.');

  const [longer] = await offered(was.id);
  await ok('POST', AT, { scene: was.id, change: longer.id });
  job = await agreed(job.id);
  assert.deepEqual([job.state, job.step], ['asking', 'scene-ok'], job.error ?? job.note);
  const [now, after] = film().scenes;
  assert.deepEqual([now.composite.you.does[0].seconds, now.durationSec, clips(was.id)], [3.5, longer.seconds, 2]);
  assert.deepEqual([after.composite, after.durationSec], [next.composite, next.durationSec], 'nobody has touched that one');
  assert.match(await asked(job.id), /^Scene 1 is made again\. Last time you said: "I look longer at the beginning, for 3\.5 seconds"\. The app has found /);
  assert.equal(all('SELECT text FROM events WHERE job = ? AND text LIKE ?', job.id, 'You want it another way: "I look longer%').length, 1);
  assert.equal(all('SELECT text FROM events WHERE job = ? AND text LIKE ?', job.id, '%Change it in the scene%').length, 0);

  // Back to how it was: that one is there already, so nothing has to be drawn, and they are asked about it.
  const back = (await offered(was.id)).find((o) => o.says === 'I look shorter at the beginning, for 2 seconds');
  await ok('POST', AT, { scene: was.id, change: back.id });
  job = await over(job.id);
  assert.deepEqual([job.state, job.step, clips(was.id), currentClip(film(), film().scenes[0]).file], ['asking', 'scene-ok', 2, film().media[was.id].clips[0].file], job.error ?? job.note);
  assert.match(await asked(job.id), /Last time you said: "I look shorter at the beginning, for 2 seconds"\./);
  // A no in the check scene by scene counts for the clip that somebody has seen there, and for no other one.
  const seenAs = (n) => { const p = film(); return stateOf({ ...p, review: { [was.id]: { state: 'wrong', mistakes: ['sound'], ...filesNow(p, p.scenes[0]), clip: p.media[was.id].clips[n].file } } }, p.scenes[0]).state; };
  assert.deepEqual([seenAs(0), seenAs(1)], ['wrong', 'open']);
});

test('What somebody writes instead stays in sight in the scene itself, and there the app says too what it can change', { skip: noBrowser || noPage }, async (t) => {
  const [{ id: scene }] = film().scenes;
  const job = live();
  await ok('PUT', `/api/autopilot/jobs/${job.id}`, { what: 'answer', yes: false, words: 'The can is hard to see' });
  assert.equal((await over(job.id)).state, 'paused');
  const { wish } = await ok('GET', `/api/projects/${id}`);
  assert.deepEqual(wish, { scene, text: 'The can is hard to see' });
  assert.match(goingOn().says, /^Scene 1, "The opening", waits for what you want to change: "The can is hard to see"\.$/);

  const page = await openPage(`${base}/`);
  t.after(() => page.close());
  const seen = await page.run(async () => {
    globalThis.wrong = [];
    addEventListener('error', (e) => wrong.push(e.message));
    addEventListener('unhandledrejection', (e) => wrong.push(String(e.reason)));
    await until(() => !document.querySelector('#new-form').hidden);
    document.querySelector('#pilot-open').click();
    const bright = (inside) => [...document.querySelectorAll(`${inside} button.primary`)].filter((b) => b.checkVisibility()).map((b) => b.textContent);
    const card = await until(() => document.querySelector('#pilot .pilot-film > p'), 'The film in the window of the Autopilot');
    const window = { says: card.textContent, bright: bright('#pilot') };
    await press('Open scene 1', { inside: '#pilot' });
    const box = await until(() => document.querySelector('.composer-makes .otherwise .chip') && document.querySelector('.composer-makes'), 'What the app can change');
    return { window, says: box.querySelector('p').textContent, chips: [...box.querySelectorAll('.chip')].map((b) => b.textContent), bright: bright('.composer-makes'), quiet: [...box.querySelectorAll('.row:not(.ways-on) button')].map((b) => b.textContent), out: [...box.querySelectorAll('.chip')].filter((b) => b.getBoundingClientRect().right > box.getBoundingClientRect().right).length, wrong };
  });
  assert.deepEqual(seen.window, { says: 'You wanted something else in scene 1. Open it, and change it there. The app shows you what it can change by itself.', bright: ['Open scene 1'] });
  assert.equal(seen.says, 'You wanted something else in scene 1: "The can is hard to see"');
  assert.deepEqual(seen.chips, ['I look longer at the beginning, for 3.5 seconds', 'I look shorter at the beginning, for 0.5 seconds']);
  assert.deepEqual([seen.bright, seen.quiet, seen.wrong], [[], ['Look at it beside my originals'], []], 'no bright button leads back to the question that they have answered');
  assert.equal(seen.out, 0, 'none of them stands beyond the edge of the card');

  await page.run(async () => { [...document.querySelectorAll('.composer-makes .chip')][1].click(); await until(() => document.querySelector('#pilot').open, 'The window of the Autopilot'); });
  await until(() => one('SELECT * FROM jobs WHERE id = ?', job.id).state !== 'paused', 'it never went on');
  assert.equal((await ok('GET', `/api/projects/${id}`)).wish, null, 'it is being made again, so nothing waits for them any more');
  assert.equal(film().scenes[0].composite.you.does[0].seconds, 0.5);
  assert.equal((await agreed(job.id)).step, 'scene-ok');
  assert.match(await asked(job.id), /Last time you said: "The can is hard to see", and then "I look shorter at the beginning, for 0\.5 seconds"\. The app has found /);
  // The page that was open all the time asks about the new one, and doesn't go on with what they had wanted.
  await page.run(async () => { await until(() => document.querySelector('.composer-makes p').textContent.startsWith('Scene 1, "The opening", is made.'), 'the page of that scene never heard of it'); });
  // Whoever looks at another scene meanwhile gets to that question with one press.
  const other = await page.run(async () => {
    document.querySelector('#pilot').close();
    [...document.querySelectorAll('.composer .strip .tile, .strip .tile')][1].click();
    const box = document.querySelector('.composer-makes');
    await until(() => !box.innerText.includes('is made.'), 'the page of the other scene');
    const says = [box.querySelector('p').textContent, [...box.querySelectorAll('button.primary')].map((b) => b.textContent)];
    await press('Look at scene 1', { inside: '.composer-makes' });
    await until(() => document.querySelector('#pilot').open && document.querySelector('#pilot .side-left > h2'), 'the question');
    return [...says, document.querySelector('#pilot .side-left > h2').textContent, wrong];
  });
  assert.deepEqual(other, ['Scene 1 comes first, because this one goes on from there.', ['Look at scene 1'], 'Is scene 1 right? "The opening"', []]);

  await ok('PUT', `/api/autopilot/jobs/${job.id}`, { what: 'stop' });
  await quiet();
});

test('A film that is joined outside of the Autopilot counts as joined there too, so nothing is joined a second time', { skip: noBrowser }, async () => {
  const p = film();
  p.scenes.length = 1;
  say(p, p.scenes[0], { state: 'kept' });
  saveProject(p);
  assert.equal(isWhole(film()), false);
  await ok('POST', `/api/projects/${id}/runs`, { kind: 'video' });
  await until(async () => !(await ok('GET', '/api/status')).runs.some((r) => r.projectId === id && ['queued', 'running'].includes(r.status)), 'the film was never joined');
  const [made] = film().exports;
  assert.deepEqual([made.film, made.scenes, isWhole(film())], [true, filesIn(film()), true]);
  // As soon as they take their yes to a scene back, it isn't what they want any more.
  const open = film();
  say(open, open.scenes[0], { state: 'open' });
  assert.equal(isWhole(open), false);
});
