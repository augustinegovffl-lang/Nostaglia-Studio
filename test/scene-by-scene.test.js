// A film that somebody has a direction for, made one scene after the other: what the Autopilot begins by itself and what rests, that every scene is laid next to
// their own pictures and next to the scene before it, and that nobody but them says yes to it. Everybody in here is drawn by the tests themselves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { sayYes } from './helpers.js';
import { noBrowser, ownLibrary } from './own-library.js';

const { call, ok, over, agreed, add } = await ownLibrary(test);
process.env.NOSTALGIA_SCENES = '360x640x12x1'; // large enough to compare something in it
process.env.NOSTALGIA_PILOT_MINUTE_MS = '400';
const { scenesNow } = await import('../src/inspect/scene.js');
const { joint } = await import('../src/inspect/joints.js');
const { describeFilm, whyNotYet } = await import('../src/autopilot/directed.js');
const { all, one } = await import('../src/autopilot/db.js');
const { quiet } = await import('../src/autopilot/engine.js');
const { GB, pretend } = await import('../src/autopilot/guard.js');
const { probe } = await import('../src/film.js');
const { currentClip, mediaDir } = await import('../src/media.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { hasTime, secondsToSay } = await import('../public/composite/spoken.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { dataDir, getProject, saveProject, writeJson } = await import('../src/storage.js');
const { narratorPython } = await import('../src/local.js');

const python = spawnSync('python3', ['-c', 'import cv2, numpy, sys; print(sys.executable)'], { encoding: 'utf8' });
const noPython = python.status !== 0 && 'Python with OpenCV is not here';
if (!noPython) { fs.mkdirSync(path.dirname(narratorPython()), { recursive: true }); fs.writeFileSync(narratorPython(), `#!/bin/sh\nexec '${python.stdout.trim()}' "$@"\n`, { mode: 0o755 }); }
let id; // of the film
const pilot = () => ok('GET', '/api/autopilot');
const settings = (change) => ok('PUT', '/api/autopilot/settings', change);
const answer = async (id, body) => { await ok('PUT', `/api/autopilot/jobs/${id}`, { what: 'answer', ...body }); return over(id); };
const lengthOf = (url) => probe(path.join(mediaDir(id), url.split('/').at(-1)));
// Somebody changes something in a scene, as the page does it.
const change = (i, edit) => { const { scenes } = getProject(id); edit(scenes[i].composite); return ok('PUT', `/api/projects/${id}`, { scenes }); };
const until = async (what, why) => { for (let i = 0; i < 3000; i += 1) { const now = await what(); if (now) return now; await new Promise((r) => { setTimeout(r, 40); }); } throw new Error(why); };

test('Whether one scene begins with the picture on which the one before ended', () => {
  const [wide, high] = [180, 320];
  // A place with a hill, a sun and grass, seen from a little further to the side, or from a little closer by.
  // aside: only the sun lies somewhere else. clear: how clear the grass is, as after an update that draws it better.
  const draw = ({ across = 0, near = 1, bright = 0, gone = false, aside = 0, clear = 1 } = {}) => Buffer.from(Array.from({ length: wide * high * 3 }, (_, i) => {
    const [x, y] = [((Math.floor(i / 3) % wide) - 90) / near + 90 + across, (Math.floor(i / 3 / wide) - 128) / near + 128];
    const sun = !gone && Math.hypot(x - 104 - aside, y - 80) < 26;
    return Math.max(0, Math.min(255, Math.round((sun ? 230 : y < 128 ? 190 - y / 2 : 90 + clear * (30 * Math.sin(x / 4) + 18 * Math.sin(y / 3 + x / 9))) + bright)));
  }));
  const meet = (before, now) => { const { state, what } = joint(before.map(draw), now.map(draw)); return what ? `${state}, ${what}` : state; };
  const said = (before, now) => meet(before, now).split(',')[0];
  const stands = [{}, {}, {}];
  assert.equal(said(stands, stands), 'fine');
  assert.equal(said(stands, [{ across: 3 }, { across: 3 }]), 'found', 'the head has turned by one sixtieth of the picture');
  assert.equal(said(stands, [{ near: 1.06 }, { near: 1.06 }]), 'found', 'half a step closer');
  assert.equal(said(stands, [{ bright: -12 }, { bright: -12 }]), 'found', 'it got darker');
  // Whoever is walking or turning their head just then sees everything move from one picture to the next.
  assert.equal(said([{ across: 0 }, { across: 2 }, { across: 4 }], [{ across: 6 }, { across: 8 }]), 'fine');
  assert.equal(said([{ across: 0 }, { across: 2 }, { across: 4 }], [{ across: 14 }, { across: 16 }]), 'found');
  // Grass that is only drawn more clearly doesn't jump. When it lies somewhere else as well it does, and also when that is so for one small thing in the picture.
  const both = (to) => [to, to];
  assert.equal(meet(stands, both({ clear: 1.2 })), 'fine, drawn', 'everything lies where it was');
  assert.equal(meet(stands, both({ clear: 1.3 })), 'open, light', 'so clear that somebody has to look');
  assert.equal(said(stands, both({ clear: 1.5 })), 'found', 'that is another meadow');
  assert.equal(meet(stands, both({ across: 0.6 })), 'open, jump', 'four points of a picture that is 1080 wide');
  assert.equal(meet(stands, both({ across: 0.6, clear: 1.2 })), 'open, jump', 'clearer grass doesn\'t hide it');
  assert.equal(meet(stands, both({ across: 1, clear: 1.2 })), 'found, jump');
  assert.equal(meet(stands, both({ aside: 1 })), 'open, jump', 'only the sun, six points');
  assert.equal(meet(stands, both({ aside: 2 })), 'found, jump', 'only the sun, twelve points');
  assert.equal(meet(stands, both({ aside: 2, clear: 1.2 })), 'found, jump');
  assert.equal(meet([{ across: 0 }, { across: 2 }, { across: 4 }], [{ across: 6, clear: 1.2 }, { across: 8, clear: 1.2 }]), 'fine', 'nobody sees that while they walk');
  const empty = [Buffer.alloc(wide * high * 3, 80)];
  assert.deepEqual([joint(empty, empty).state, joint(empty, empty).jump], ['open', null], 'nothing can be told about an empty picture');
});

test('Without a film nothing is begun, and somebody can allow other videos again', { skip: noBrowser }, async () => {
  const before = (await pilot()).settings;
  assert.equal(before.only, 'film', 'that is how it begins');
  await settings({ mode: 'internal' });
  await ok('PUT', '/api/autopilot/on', { on: true });
  const now = await until(async () => { const p = await pilot(); return p.waiting?.text?.includes('everything else rests') && p; }, 'it never said why it rests');
  assert.deepEqual([now.film, now.jobs.length, all('SELECT id FROM jobs').length], [null, 0, 0]);
  assert.match(now.waiting.text, /^It works only on your film, and everything else rests\. The film has no scenes yet\.$/);
  assert.equal((await call('POST', '/api/autopilot/film', {})).status, 409);
  assert.equal((await call('PUT', '/api/autopilot/settings', { only: 'nothing' })).status, 400);
  await ok('PUT', '/api/autopilot/on', { on: false });
  await settings({ mode: 'manual' });
});

// Three scenes of one film: the viewer stands there and sees somebody, the engine starts and they look to the side once, and the old cart drives off.
let who; // their files in the library
async function filmOf() {
  who ??= await add('wren', 'can', 'hill', 'betsy');
  const made = await ok('POST', '/api/composites', { title: 'Wren waits', uses: [{ profile: who.wren }, { profile: who.can }, { profile: who.betsy }], background: { profile: who.hill }, seconds: 2 });
  const project = getProject(made.id);
  const c = project.scenes[0].composite;
  const by = (name) => c.things.find((t) => t.name === name);
  const [wren, can, betsy] = ['Wren', 'Red can', 'Betsy'].map(by);
  assert.ok(wren && can && betsy, c.things.map((t) => t.name).join());
  delete wren.sway;
  Object.assign(wren, { keys: [{ t: 0, side: -0.3, far: 3.4 }], tall: 1.7, ignores: true });
  Object.assign(can, { keys: [{ t: 0, side: 0.9, far: 3.2 }], tall: 0.42 });
  Object.assign(betsy, { keys: [{ t: 0, side: 0.4, far: 7 }] });
  const first = cleanScene({ ...c, things: [betsy, wren, can], camera: { kind: 'you' }, you: { does: [{ id: 'a', what: 'wait', seconds: 2 }] } });
  first.seconds = Math.ceil(planOf(project, first).you.seconds * 10) / 10;
  const next = (from, does, edit = () => {}) => {
    const on = onwardFrom(project, from);
    const scene = cleanScene({ ...on, you: { ...on.you, does } });
    scene.seconds = Math.ceil(planOf(project, scene).you.seconds * 10) / 10;
    edit(scene);
    return cleanScene(scene);
  };
  const second = next(first, [{ id: 'b', what: 'starts', thing: betsy.id, seconds: 0.5 }, { id: 'c', what: 'wait', seconds: 3.4 }], (s) => { s.things.find((t) => t.asset === wren.asset).eyes = { keys: [{ t: 1.5, x: -0.9, y: 0 }, { t: 3 }] }; });
  const third = next(second, [{ id: 'd', what: 'drives', thing: betsy.id, seconds: 2 }]);
  project.scenes = sanitizeScenes([first, second, third].map((composite, i) => ({ title: ['He is there', 'A glance', 'Goodbye'][i], composite })));
  project.direction = { id: 'stranded', driver: wren.asset, vehicle: betsy.asset, fuel: can.asset };
  saveProject(project);
  return project.id;
}

test('No scene is made before the yes to the opening picture and the choice in the movement test', { skip: noBrowser || noPython }, async () => {
  id = await filmOf();
  assert.equal(whyNotYet(getProject(id)), 'First it needs your yes to the opening picture.');
  const { film } = await pilot();
  assert.deepEqual([film.project, film.title, film.next, film.whole, film.ends], [id, 'Wren waits', null, false, true]);
  assert.deepEqual(film.scenes.map((s) => [s.n, s.name, s.state, s.url]), [[1, 'He is there', 'new', null], [2, 'A glance', 'new', null], [3, 'Goodbye', 'new', null]]);
  const no = await call('POST', '/api/autopilot/film', {});
  assert.deepEqual([no.status, no.body.error], [409, 'First it needs your yes to the opening picture.']);
  await ok('POST', `/api/projects/${id}/runs`, { kind: 'pictures' });
  await until(async () => !(await ok('GET', '/api/status')).runs.some((r) => r.projectId === id && ['queued', 'running'].includes(r.status)), 'the pictures never came');
  assert.ok(await sayYes(id) >= 1);
  assert.equal(whyNotYet(getProject(id)), 'First it needs your choice in the movement test.');
  writeJson(path.join(dataDir(), 'motion-test', 'roadside.json'), { saved: { id: 'c', way: 'manual' } });
  assert.deepEqual((await pilot()).film.next, { scene: getProject(id).scenes[0].id, n: 1, does: 'make' });
});

test('One scene after the other: made, laid next to their pictures and shown to them, and only they say yes', { skip: noBrowser || noPython }, async () => {
  const live = () => one("SELECT * FROM jobs WHERE state IN ('waiting', 'working', 'asking', 'paused')");
  // A Mac that is almost full. The line of the scene says so, and as soon as there is a little room, whoever looks at the page sees it go on. It
  // doesn't need the 20 GB that the AI models get, nor the socket, because the app only puts the scene together.
  pretend({ free: 1.5 * GB, plugged: false, pressure: 'full' });
  await ok('POST', '/api/autopilot/film', {});
  const waits = await until(async () => { const { film } = await pilot(); return film.scenes[0].job?.why && film; }, 'nobody said why it waits');
  assert.deepEqual([waits.scenes[0].job.state, waits.scenes[0].job.why], ['waiting', 'Only 1 GB is free on this Mac, and this needs 2 GB. Make some room first.']);
  pretend({ free: 3 * GB, plugged: false, pressure: 'full' });
  await until(async () => (await pilot()).film.scenes[0].job.state !== 'waiting', 'it never went on');
  let job = await agreed(live().id);
  assert.deepEqual([job.kind, job.state, job.step, job.title], ['scene', 'asking', 'scene-ok', 'Scene 1 of Wren waits'], job.error ?? job.note);
  let shown = (await pilot()).jobs.find((j) => j.id === job.id).asks;
  assert.deepEqual([shown.n, shown.name, shown.then, shown.byAi], [1, 'He is there', { n: 2 }, false]);
  assert.match(shown.url, /^\/files\/.*\/media\/clip-.*\.mp4$/);
  assert.deepEqual(shown.given.map((g) => g.name).sort(), ['Red can', 'Wren'], 'the pictures that somebody gave');
  // Of somebody whom the app has put into a vehicle, or into anything else, they see both of their files, the way they came.
  const now = getProject(id);
  const { wren, hill } = Object.fromEntries(Object.values(now.kit).map((a) => [a.from.type === 'place' ? 'hill' : a.from.name.toLowerCase(), a]));
  saveProject({ ...now, kit: { ...now.kit, [wren.id]: { ...wren, joined: Object.fromEntries(Object.entries({ who: wren, in: hill }).map(([k, a]) => [k, { profile: a.from.id, asset: a.id }])) } } });
  const { given } = (await pilot()).jobs.find((j) => j.id === job.id).asks;
  saveProject(now);
  assert.deepEqual(given.map((g) => g.name).sort(), [hill.from.name, 'Red can', 'Wren'].sort());
  for (const { url } of given) assert.match(url, /^\/files\/[\w-]+\/shelf\//, 'as it lies in the library');
  assert.deepEqual(shown.rows.filter((r) => r.id === 'alike').map((r) => r.state), ['fine', 'open'], JSON.stringify(shown.rows));
  assert.ok(shown.rows.some((r) => r.text === 'Red can is so plain that the app finds no lines to compare. Look at it yourself.'), 'a red shape without a single line in it');
  assert.ok(!shown.rows.some((r) => r.id === 'joins'), 'nothing comes before the first scene');
  assert.match(shown.text, /^Scene 1 is made\. .*Only you can say whether it is right\.$/);
  assert.equal(shown.upTo, null, 'the film up to here is this scene');

  // A yes, and the next one right away.
  job = await answer(job.id, { yes: true, pick: 'next' });
  assert.equal(job.state, 'done', job.error ?? job.note);
  assert.equal(scenesNow(getProject(id))[0].state, 'kept');
  assert.equal(getProject(id).review[getProject(id).scenes[0].id].state, 'kept', 'written down as in the review');
  job = await agreed(live().id);
  assert.deepEqual([job.title, job.step], ['Scene 2 of Wren waits', 'scene-ok']);
  shown = (await pilot()).jobs.find((j) => j.id === job.id).asks;
  const row = (what) => shown.rows.find((r) => r.id === what);
  assert.equal(row('joins')?.text, 'It begins with the picture on which scene 1 ended.', JSON.stringify(shown.rows));
  assert.equal(row('glance')?.state, 'fine', JSON.stringify(shown.rows));
  assert.match(row('glance').text, /^Wren looks to the side from [\d.]+ to [\d.]+ seconds, and then forward again\.$/);
  // They can also see it the way it follows the scene before it, as it will be in the film.
  const both = await lengthOf(shown.upTo.url);
  assert.deepEqual([/\/media\/so-far-\w+\.mp4$/.test(shown.upTo.url), shown.upTo.seconds, Math.abs(both.seconds - getProject(id).scenes.slice(0, 2).reduce((n, x) => n + x.composite.seconds, 0)) < 0.1, both.audio], [true, both.seconds, true, true], `${both.seconds} seconds`);

  // A no: nothing is guessed. It waits until they have changed the scene, and then it is another clip.
  const was = currentClip(getProject(id), getProject(id).scenes[1]).file;
  job = await answer(job.id, { yes: false, words: 'Wren should look a little later' });
  assert.deepEqual([job.state, job.step], ['paused', 'film']);
  assert.match(job.note, /^You wanted something else in scene 2: "Wren should look a little later"\. Change it in the scene/);
  let { film } = await pilot();
  assert.deepEqual([film.scenes[1].sent, film.next], ['Wren should look a little later', null]);
  await change(1, (c) => { c.things.find((t) => t.eyes?.keys?.length).eyes.keys = [{ t: 1.9, x: -0.9, y: 0 }, { t: 3.3 }]; });
  assert.equal((await pilot()).film.scenes[1].state, 'changed');
  await ok('PUT', `/api/autopilot/jobs/${job.id}`, { what: 'go-on' });
  job = await agreed(job.id);
  assert.deepEqual([job.state, job.step], ['asking', 'scene-ok'], job.note);
  assert.notEqual(currentClip(getProject(id), getProject(id).scenes[1]).file, was);
  const second = (await pilot()).jobs.find((j) => j.id === job.id).asks;
  assert.notEqual(second.upTo.url, shown.upTo.url, 'with the scene as it is now');
  assert.match(second.text, /^Scene 2 is made again\. /);

  // Somebody says yes in the review of the video, and then nobody has to be asked for it again.
  await ok('POST', `/api/projects/${id}/review`, { sceneId: getProject(id).scenes[1].id, state: 'kept' });
  await until(async () => (await pilot()) && one('SELECT state FROM jobs WHERE id = ?', job.id).state === 'done', 'the yes was not taken over');
  ({ film } = await pilot());
  assert.deepEqual([film.scenes.map((s) => s.state), film.next, film.comes], [['kept', 'kept', 'new'], { scene: getProject(id).scenes[2].id, n: 3, does: 'make' }, null]);
  // Before the last one is put together, the page offers what comes next in the story, by its name.
  const two = getProject(id);
  const { next, comes } = describeFilm({ ...two, scenes: two.scenes.slice(0, 2) });
  assert.deepEqual([next, comes], [null, { name: 'It drives away', n: 3 }]);
  // The same rows stand in the report of the film, scene by scene, beside where every part of the scene comes from.
  const [{ scenes }, gets] = await Promise.all([ok('GET', `/api/projects/${id}/seen`), ok('GET', `/api/projects/${id}/approval/gets`)]);
  assert.deepEqual(scenes.map((s) => [!!s.url, s.url === film.scenes[s.n - 1].url, s.rows.length > 1]), [[true, true, true], [true, true, true], [false, true, false]]);
  assert.deepEqual([gets.files, gets.scenes.map((s) => s.id)], [true, scenes.map((s) => s.id)]);
});

test('Switched on, it takes the next scene by itself and nothing else, and the whole film is joined after the last yes', { skip: noBrowser || noPython }, async () => {
  await settings({ mode: 'internal', daily: 10 });
  pretend({ free: 7 * GB, plugged: true, pressure: 'normal' }); // enough for a scene, too little for an AI model
  await ok('PUT', '/api/autopilot/on', { on: true });
  const mine = await until(() => one("SELECT * FROM jobs WHERE origin = 'pilot' ORDER BY made DESC"), 'it never began');
  assert.deepEqual([mine.kind, mine.title], ['scene', 'Scene 3 of Wren waits']);
  let job = await agreed(mine.id);
  assert.deepEqual([job.state, job.step], ['asking', 'scene-ok'], 'also when it works alone, a scene waits for a person');
  const shown = (await pilot()).jobs.find((j) => j.id === job.id).asks;
  assert.deepEqual([shown.n, shown.then], [3, { join: true }]);
  job = await answer(job.id, { yes: true });
  assert.equal(job.state, 'done', job.error ?? job.note);
  const whole = await until(() => one("SELECT * FROM jobs WHERE kind = 'joined'"), 'the film was never joined');
  // It is joined with that little room too. Only for looking at the whole film, for which an AI model may be needed, it waits, and the page says that.
  const stops = await until(async () => { const p = await pilot(); return p.jobs.find((j) => j.id === whole.id)?.state === 'waiting' && p; }, 'it never waited for room');
  assert.deepEqual([stops.film.whole, stops.film.joins, getProject(id).exports.filter((x) => x.film && !x.preview).length], [true, null, 1]);
  assert.match(stops.jobs.find((j) => j.id === whole.id).note, /^Only 7 GB are free on this Mac, and this needs 8 GB\. Make some room first\.$/);
  pretend({ free: 500 * GB, plugged: true, pressure: 'normal' });
  await pilot(); // somebody looks at it
  const joined = await over(whole.id);
  assert.equal(joined.state, 'done', joined.error ?? joined.note);
  const project = getProject(id);
  assert.equal(project.exports.filter((x) => x.film && !x.preview).length, 1);
  assert.deepEqual(scenesNow(project).map((s) => s.state), ['kept', 'kept', 'kept'], 'joining it changes no scene');
  assert.deepEqual(fs.readdirSync(mediaDir(id)).filter((f) => f.startsWith('so-far-')), [], 'what was joined only to look at isn\'t needed any more');
  await quiet();
  const now = await until(async () => { const p = await pilot(); return !p.working && p.waiting?.text?.includes('the film is joined') && p; }, 'it never came to rest');
  assert.deepEqual([now.film.whole, now.film.next, all("SELECT kind FROM jobs WHERE kind NOT IN ('scene', 'joined')").length], [true, null, 0]);
  assert.equal(now.made, 1, 'the scenes are no pieces of their own');
  assert.deepEqual(now.needs.map((n) => [n.what, n.title]), [['judge', 'Wren waits']]);

  // The opening is changed after that: it has to be shown beside their pictures once more, before anything is made.
  await ok('PUT', '/api/autopilot/on', { on: false });
  await change(0, (c) => { c.things.find((t) => t.name === 'Red can').keys = [{ t: 0, side: 1.1, far: 3.2 }]; });
  const film = describeFilm();
  assert.deepEqual([film.whole, film.scenes.map((s) => s.state), film.next, film.why], [false, ['changed', 'kept', 'kept'], null, 'First it needs your yes to the opening picture.']);
});

const lookAgain = async (scene) => {
  await ok('POST', `/api/projects/${id}/direction`, { scene });
  const now = await until(async () => { const d = await ok('GET', `/api/projects/${id}/direction`); return !d.looking && d; }, 'it never ended');
  return now.scenes.find((s) => s.scene === scene);
};
test('A certain scene is looked at once more on the page of the film', { skip: noBrowser || noPython }, async () => {
  const scene = getProject(id).scenes[1].id;
  const at = getProject(id).media[scene].clips.findLast((c) => c.beside).beside.at;
  const one = await lookAgain(scene);
  assert.ok(one.checked > at && one.rows.some((r) => r.id === 'glance'), JSON.stringify(one));
  assert.equal((await call('POST', `/api/projects/${id}/direction`, { scene: 'nowhere' })).status, 404);
});

test('A program that breaks while it looks at a scene keeps no film from going on: the app says that it doesn\'t know', { skip: noBrowser || noPython }, async () => {
  const scene = getProject(id).scenes[1].id;
  const others = (rows) => rows.filter((r) => !['alike', 'glance'].includes(r.id));
  const before = scenesNow(getProject(id))[1].rows;
  const broken = path.join(dataDir(), 'broken.py');
  fs.writeFileSync(broken, 'raise SystemExit("there is no such thing")\n');
  process.env.NOSTALGIA_SIGHT_PROGRAM = broken;
  try {
    const { rows } = await lookAgain(scene);
    const alike = rows.filter((r) => ['alike', 'glance'].includes(r.id));
    assert.equal(alike.length, 1, JSON.stringify(rows));
    assert.ok(alike[0].state === 'open' && /that didn't work \(.*no such thing.*\)\. Look at it yourself\.$/.test(alike[0].text), alike[0].text);
    assert.deepEqual(others(rows), others(before), 'whatever needs another program is still known');
  } finally { delete process.env.NOSTALGIA_SIGHT_PROGRAM; }
  assert.ok((await lookAgain(scene)).rows.some((r) => r.id === 'glance'), 'and it is known again as soon as it works');
});

test('After a yes the next scene is put together with the words that were written for it, made and shown, and nobody has said yes to that one', { skip: noBrowser || noPython }, async () => {
  const live = () => one("SELECT * FROM jobs WHERE state IN ('waiting', 'working', 'asking', 'paused')");
  // Another film, of which only the first scene is there: they stand on the road, and somebody is over there.
  const film = await filmOf();
  const here = () => getProject(film).scenes;
  saveProject({ ...getProject(film), title: 'Wren waits again', scenes: here().slice(0, 1) });
  await ok('POST', `/api/projects/${film}/runs`, { kind: 'pictures' });
  await until(async () => !(await ok('GET', '/api/status')).runs.some((r) => r.projectId === film && ['queued', 'running'].includes(r.status)), 'the picture never came');
  await sayYes(film);
  // As the page sends what somebody writes. The words for a scene that isn't there yet wait in the film.
  await ok('PUT', `/api/projects/${film}`, { words: { walk: 'It is getting dark now.', drives: 'Nobody says anything there.' } });
  assert.deepEqual(getProject(film).direction.words, { walk: 'It is getting dark now.' });
  await ok('POST', '/api/autopilot/film', {});
  let job = await agreed(live().id);
  const then = async () => (await pilot()).jobs.find((j) => j.id === job.id).asks.then;
  assert.deepEqual([job.project, job.title, job.step], [film, 'Scene 1 of Wren waits again', 'scene-ok'], job.error ?? job.note);
  assert.deepEqual([await then(), here().length], [{ n: 2, name: 'Walking over' }, 1], 'it is told, and nothing is put together before the yes');
  // While the next one is being drawn somebody writes more words for it. It stays the scene that is being drawn, and nothing has to be made a second time.
  const goesOn = async () => { const kept = await answer(job.id, { yes: true, pick: 'next' }); assert.equal(kept.state, 'done', kept.error ?? kept.note); return agreed(live().id); };
  const writes = async () => {
    const drawn = async () => (await ok('GET', '/api/status')).runs.find((r) => r.projectId === film && r.workingOn?.what === 'clip')?.workingOn.sceneId;
    await until(async () => here()[1] && await drawn() === here()[1].id, 'it was never drawn');
    const project = getProject(film);
    await ok('PUT', `/api/projects/${film}`, { words: { walk: 'It is getting dark now. And I left the coat at home again, as on every other evening here.' } });
    return project;
  };
  const [answered, first] = await Promise.all([goesOn(), writes()]);
  const [, second] = first.scenes; // as it was put together
  assert.deepEqual([first.scenes.length, second.title, second.narration, second.composite.you.does.map((d) => d.what)], [2, 'Walking over', 'It is getting dark now.', ['say', 'walk']]);
  assert.ok(hasTime(first, second.composite, { words: second.narration, long: secondsToSay(second.narration) }), 'and those words have their time in it');
  job = answered;
  assert.deepEqual([job.title, job.step], ['Scene 2 of Wren waits again', 'scene-ok'], job.error ?? job.note);
  assert.match(here()[1].narration, /^It is getting dark now\. And I left the coat/);
  assert.deepEqual([here()[1].composite, getProject(film).media[second.id].clips.length], [second.composite, 1]);
  assert.deepEqual(all('SELECT text FROM events WHERE job = ? AND text LIKE ?', job.id, '%tries again%'), []);
  assert.match((await pilot()).jobs.find((j) => j.id === job.id).asks.text, /^Scene 2 is made\. .* Your words can't be heard in it yet: they get their voice when every scene has your yes\. Only you can say whether it is right\.$/);
  assert.deepEqual(scenesNow(getProject(film)).map((s) => s.state), ['kept', 'look']);
  // Meanwhile somebody has put the one after it together on the page. Then it is that one, and there is no second one of the same kind.
  await ok('POST', `/api/projects/${film}/composite/scene`, { story: true });
  assert.deepEqual([await then(), here().map((s) => s.title)], [{ n: 3 }, ['He is there', 'Walking over', 'The can']]);
  job = await answer(job.id, { yes: true, pick: 'next' });
  assert.deepEqual([job.state, here().length, live().title], ['done', 3, 'Scene 3 of Wren waits again'], job.error ?? job.note);
  await ok('PUT', `/api/autopilot/jobs/${live().id}`, { what: 'stop' });
  await quiet();
});
