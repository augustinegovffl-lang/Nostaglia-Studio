// The app learns to draw a place better while somebody is in the middle of a film: some of its scenes are made already, one has their yes and the next one waits for it.
// Nothing of theirs changes by itself. The app says what is better, and one press has these scenes made once more, one after the other. Everybody in here is drawn by the tests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { sayYes } from './helpers.js';
import { noPage, openPage } from './in-page.js';
import { noBrowser, ownLibrary } from './own-library.js';

const { base, call, ok, over, agreed, add, hold } = await ownLibrary(test);
process.env.NOSTALGIA_SCENES = '180x320x8x1';
process.env.NOSTALGIA_PILOT_MINUTE_MS = '400';
const { goingOn, whereItStands } = await import('../src/autopilot/going-on.js');
const { one } = await import('../src/autopilot/db.js');
const { GROUND } = await import('../src/composite/film.js');
const { openFindings } = await import('../src/inspect/direction.js');
const { currentClip } = await import('../src/media.js');
const { whatIsBetter } = await import('../public/older.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { dataDir, getProject, saveProject, writeJson } = await import('../src/storage.js');

const until = async (what, why) => { for (let i = 0; i < 3000; i += 1) { const now = await what(); if (now) return now; await new Promise((r) => { setTimeout(r, 40); }); } throw new Error(why); };
const pilot = () => ok('GET', '/api/autopilot');
const jobFor = (scene, states = "'waiting', 'working', 'asking', 'paused'") => one(`SELECT * FROM jobs WHERE json_extract(wants, '$.scene') = ? AND state IN (${states}) ORDER BY made DESC`, scene);

// Three scenes in which somebody stands beside the road and the wind blows. The first two are made, the first one has their yes, and the second one waits for it.
let id;
const clips = () => { const p = getProject(id); return p.scenes.map((s) => currentClip(p, s)); };
async function filmOf() {
  const who = await add('wren', 'can', 'hill', 'betsy');
  const made = await ok('POST', '/api/composites', { title: 'Wren waits', uses: [{ profile: who.wren }, { profile: who.can }, { profile: who.betsy }], background: { profile: who.hill }, seconds: 1 });
  const project = getProject(made.id);
  const c = project.scenes[0].composite;
  const all = [];
  for (const [title, does] of [['The opening', [{ id: 'a', what: 'wait', seconds: 1 }]], ['Getting out', [{ id: 'b', what: 'back', seconds: 1 }]], ['Goodbye', [{ id: 'c', what: 'drives', thing: c.things.find((t) => t.name === 'Betsy').id, seconds: 1 }]]]) {
    const from = all.length ? onwardFrom(project, all.at(-1).composite) : cleanScene({ ...c, background: { ...c.background, wind: 0.5 }, camera: { kind: 'you' }, sound: { place: 'none', steps: 'none' } });
    const composite = cleanScene({ ...from, you: { ...from.you, does } });
    composite.seconds = Math.ceil(planOf(project, composite).you.seconds * 10) / 10;
    all.push({ title, composite });
  }
  project.scenes = sanitizeScenes(all);
  const by = (name) => c.things.find((t) => t.name === name).asset;
  project.direction = { id: 'stranded', driver: by('Wren'), vehicle: by('Betsy'), fuel: by('Red can') };
  saveProject(project);
  id = project.id;
  await ok('POST', `/api/projects/${id}/runs`, { kind: 'pictures' });
  await until(async () => !(await ok('GET', '/api/status')).runs.some((r) => r.projectId === id && ['queued', 'running'].includes(r.status)), 'the pictures never came');
  await sayYes(id);
  writeJson(path.join(dataDir(), 'motion-test', 'roadside.json'), { saved: { id: 'd', way: 'manual' } });
  await ok('POST', '/api/autopilot/film', {});
  const first = await agreed((await until(() => jobFor(project.scenes[0].id), 'the first scene was never begun')).id);
  assert.deepEqual([first.state, first.step], ['asking', 'scene-ok'], first.error ?? first.note);
  await ok('PUT', `/api/autopilot/jobs/${first.id}`, { what: 'answer', yes: true, pick: 'next' });
  const second = await agreed((await until(() => jobFor(project.scenes[1].id), 'the second scene was never begun')).id);
  assert.deepEqual([second.state, second.step], ['asking', 'scene-ok'], second.error ?? second.note);
}
// As if the version before had made what is there: its clips know nothing about the ground.
function asBefore() {
  const p = getProject(id);
  for (const m of Object.values(p.media)) for (const c of m.clips) delete c.ground;
  saveProject(p);
}

test('What is better is said in the same words everywhere, with the scenes that were made before', () => {
  const s = (n, ...older) => ({ n, ...(older.length && { older }) });
  assert.equal(whatIsBetter([s(1), s(2)]), null);
  const both = whatIsBetter([s(1, 'ground'), s(2, 'ground', 'body'), s(3)]);
  assert.deepEqual([both.n, both.button], [[1, 2], 'Make scenes 1 and 2 once more']);
  assert.match(both.says, /^The ground stands still now, .* The app draws your own hands, sleeves and shoes better now\. Scenes 1 and 2 were made before that\.$/);
  const [one_, many] = [whatIsBetter([s(1), s(2, 'body')]), whatIsBetter([s(1, 'ground'), s(2, 'ground'), s(3, 'ground')])];
  assert.deepEqual([one_.button, one_.says], ['Make scene 2 once more', 'The app draws your own hands, sleeves and shoes better now. Scene 2 was made before that.']);
  assert.equal(many.button, 'Make scenes 1 to 3 once more');
  const button = (...all) => whatIsBetter(all.map((n) => s(n, 'ground'))).button;
  assert.deepEqual([button(1, 2, 3, 5), button(2, 3, 5, 6, 7), button(1, 3, 5)], ['Make scenes 1 to 3 and 5 once more', 'Make scenes 2, 3 and 5 to 7 once more', 'Make scenes 1, 3 and 5 once more']);
  // On the first page it comes before every other step, as long as no scene is newer and nothing is being made.
  const scene = (n, state, more = {}) => ({ scene: `s${n}`, n, name: `Scene ${n}`, state, file: 'a.mp4', job: null, sent: null, older: ['ground'], ...more });
  const at = (scenes, more = {}) => whereItStands({ film: { scenes, next: null, comes: null, voice: null, films: null, whole: false, joins: null, ...more }, ready: true, opening: true }).button;
  const asking = { job: { state: 'asking' } };
  assert.equal(at([scene(1, 'kept'), scene(2, 'look', asking)]), 'Make scenes 1 and 2 once more');
  assert.equal(at([scene(1, 'kept'), scene(2, 'kept')], { comes: { n: 3, name: 'Walking over' } }), 'Make scenes 1 and 2 once more');
  assert.equal(at([scene(1, 'kept'), scene(2, 'look', { sent: 'the ground shakes', job: { state: 'paused' } })]), 'Make scenes 1 and 2 once more', 'also when they have written down what is wrong with it');
  assert.equal(at([scene(1, 'kept'), scene(2, 'look', { ...asking, older: undefined })]), 'Look at it', 'whoever goes on without that isn\'t asked for ever');
  assert.equal(at([scene(1, 'look', { job: { state: 'working' } }), scene(2, 'look', { job: { state: 'waiting' } })]), 'Show me');
});

test('One press has all scenes from before made once more, and only then they are asked again', { skip: noBrowser }, async () => {
  await filmOf();
  assert.deepEqual(clips().map((c) => c?.ground), [GROUND, GROUND, undefined], 'a clip knows how its place was drawn');
  assert.equal((await pilot()).film.better, null);
  assert.equal((await call('POST', '/api/autopilot/film', { better: true })).status, 409, 'there is nothing to make again');
  assert.equal(goingOn().button, 'Look at it');

  asBefore();
  const before = clips().map((c) => c?.file);
  const { film, jobs } = await pilot();
  assert.deepEqual([film.scenes.map((s) => s.state), film.better.n], [['kept', 'look', 'new'], [1, 2]], 'nothing has changed by itself');
  assert.deepEqual(jobs.find((j) => j.asks?.scene).asks.better, film.better, 'whoever is asked about such a scene reads it there');
  assert.deepEqual([goingOn().to, goingOn().button], ['better', 'Make scenes 1 and 2 once more']);
  const { shots } = await ok('GET', `/api/projects/${id}`);
  assert.deepEqual(getProject(id).scenes.map((s) => shots[s.id].older), [['ground'], ['ground'], undefined]);

  // The first one first, because the second one begins where it ends. Both were drawn once more, nothing else in them is another one, and the ones from before are still there.
  const scenes = JSON.stringify(getProject(id).scenes.map((s) => s.composite));
  await ok('POST', '/api/autopilot/film', { better: true });
  assert.equal(goingOn().busy, true);
  const now = [];
  for (const { id: scene } of getProject(id).scenes.slice(0, 2)) now.push(await agreed((await until(() => jobFor(scene), 'it was never begun')).id));
  assert.deepEqual(now.map((j) => [j.state, j.step]), [['asking', 'scene-ok'], ['asking', 'scene-ok']], now.map((j) => j.error ?? j.note).join());
  const after = clips();
  assert.deepEqual(after.map((c) => c?.ground), [GROUND, GROUND, undefined]);
  assert.ok(after[0].file !== before[0] && after[1].file !== before[1]);
  assert.ok(after[0].createdAt < after[1].createdAt, `the first one first: ${after.map((c) => c?.createdAt)}`);
  assert.equal(JSON.stringify(getProject(id).scenes.map((s) => s.composite)), scenes);
  for (const file of before.filter(Boolean)) assert.ok(fs.existsSync(path.join(dataDir(), 'projects', id, 'media', file)));
  const shown = await pilot();
  assert.deepEqual([shown.film.scenes.map((s) => s.state), shown.film.better], [['look', 'look', 'new'], null], 'and they say yes to what they see now');
  const asked = shown.jobs.filter((j) => j.asks?.scene).map((j) => j.asks);
  assert.deepEqual(asked.map((a) => a.better), [undefined, undefined]);
  for (const a of asked) assert.match(a.text, new RegExp(`^Scene ${a.n} is made again\\. (?!Last time)`));
  assert.ok(asked.every((a) => a.url.endsWith(after[a.n - 1].file)));

  // Two yeses, and it goes on as always.
  for (const j of now) { await ok('PUT', `/api/autopilot/jobs/${j.id}`, { what: 'answer', yes: true }); assert.equal((await over(j.id)).state, 'done'); }
  assert.deepEqual((await pilot()).film.next, { scene: getProject(id).scenes[2].id, n: 3, does: 'make' });
});

test('Whoever keeps one of them as it was is told before the film is joined, and can still have it made once more', { skip: noBrowser }, async () => {
  const p = getProject(id);
  for (const c of p.media[p.scenes[0].id].clips) delete c.ground;
  saveProject(p);
  // These clips are too small to measure their ground in them, so its rule stays open.
  const found = () => openFindings(getProject(id)).filter((f) => f.id === 'ground' && f.state === 'found').map((f) => [f.n, f.state]);
  assert.deepEqual(found(), [[1, 'found']]);
  assert.equal(goingOn().button, 'Go on with it', 'the first page goes on, because scene 2 is newer');
  assert.deepEqual((await pilot()).film.better.button, 'Make scene 1 once more');
  // Only its sound is another one: its pictures stay, and with them the ground from before.
  const other = getProject(id).scenes.map((s, i) => ({ ...s, composite: { ...s.composite, ...(!i && { sound: { place: 'rain' } }) } }));
  await ok('PUT', `/api/projects/${id}`, { part: true, scenes: other });
  await ok('POST', `/api/projects/${id}/runs`, { kind: 'clip', sceneId: other[0].id });
  await until(async () => !(await ok('GET', '/api/status')).runs.some((r) => r.projectId === id && ['queued', 'running'].includes(r.status)), 'it was never made');
  assert.deepEqual([clips()[0].ground, found()], [undefined, [[1, 'found']]]);
  await ok('POST', '/api/autopilot/film', { better: true });
  const job = await agreed((await until(() => jobFor(other[0].id), 'it was never begun')).id);
  assert.deepEqual([job.state, job.step, clips()[0].ground, found()], ['asking', 'scene-ok', GROUND, []], job.error ?? job.note);
});

test('Whoever has written down what is wrong with a scene gets the same offer, and one press is enough for it', { skip: noBrowser }, async () => {
  asBefore();
  const [first, second] = getProject(id).scenes.map((s) => s.id);
  const asked = jobFor(first, "'asking'");
  await ok('PUT', `/api/autopilot/jobs/${asked.id}`, { what: 'answer', yes: false, words: 'The ground shakes' });
  assert.equal((await over(asked.id)).state, 'paused', 'nothing in it has changed yet');
  assert.deepEqual([(await pilot()).film.scenes[0].sent, goingOn().button], ['The ground shakes', 'Make scenes 1 and 2 once more']);
  // Two quick presses are one.
  await Promise.all([1, 2].map(() => call('POST', '/api/autopilot/film', { better: true })));
  const now = [];
  for (const scene of [first, second]) now.push(await agreed((await until(() => jobFor(scene), 'it was never begun')).id));
  assert.deepEqual(now.map((j) => [j.state, j.step, j.wants.wishes.slice(-2).filter((w) => w.pick === 'better').length]), [['asking', 'scene-ok', 1], ['asking', 'scene-ok', 1]], now.map((j) => j.error ?? j.note).join());
  assert.deepEqual([now[0].id, clips().map((c) => c?.ground)], [asked.id, [GROUND, GROUND, undefined]]);
  assert.deepEqual([(await pilot()).film.better, goingOn().button], [null, 'Look at it']);
});

test('A yes to the first one counts at once, also while the app is still at work on the second one', { skip: noBrowser }, async (t) => {
  asBefore();
  const [first, second] = getProject(id).scenes.map((s) => s.id);
  await ok('POST', '/api/autopilot/film', { better: true });
  const asked = await until(() => clips()[0]?.ground === GROUND && jobFor(first, "'asking'"), 'the first one was never there');
  const goOn = hold(); // the second one takes as long as this needs
  t.after(goOn);
  await until(() => jobFor(second, "'working'"), 'the second one was never begun');
  await ok('PUT', `/api/autopilot/jobs/${asked.id}`, { what: 'answer', yes: true, pick: 'next' });
  // The app writes it down as soon as it has its hands free. Until then nothing sounds as if that scene was made again, and nobody can take their own yes out of the line.
  const { film, jobs } = await pilot();
  assert.deepEqual(film.scenes.slice(0, 2).map((s) => [s.job?.state, !!s.job?.said]), [['waiting', true], ['working', false]]);
  assert.deepEqual([first, second].map((scene) => jobs.find((j) => j.id === jobFor(scene).id).answered), [true, false]);
  goOn();
  assert.deepEqual([(await over(asked.id)).state, (await agreed(jobFor(second).id)).state, (await pilot()).film.scenes.map((s) => s.state)], ['done', 'asking', ['kept', 'look', 'new']]);
  assert.ok((await pilot()).film.scenes.every((s) => !s.job?.said));
});

test('In the question about such a scene the button for that is the bright one, also in a narrow window', { skip: noBrowser || noPage }, async (t) => {
  asBefore();
  const page = await openPage(`${base}/`);
  t.after(() => page.close());
  await page.size(746, 800);
  const seen = await page.run(async () => {
    await until(() => document.querySelector('#going').innerText.includes('once more'), 'the first page');
    const strip = document.querySelector('#going').innerText.replace(/\s+/g, ' ');
    // Somebody who wants to write their words first finds a quiet way into the film. There the same button is in sight, and nothing of it changes when they write.
    await press('Open the film', { inside: '#going' });
    const field = await until(() => document.querySelector('.composer-lines textarea'), 'the lines of the film');
    const again = await until(() => document.querySelector('.composer-makes .can-be-better .primary'), 'the same button there');
    await until(() => { const { top, bottom } = again.getBoundingClientRect(); return top >= 0 && bottom <= innerHeight; }, 'it never came into sight');
    const opened = again.textContent;
    field.focus();
    field.value = 'Hm. What is that there?';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await until(() => document.querySelector('#save-state').textContent === 'Saved', 'the words were never kept');
    field.blur();
    document.querySelector('#pilot-open').click();
    const box = await until(() => document.querySelector('#pilot .side-by-side .can-be-better'), 'the question');
    const [r, body] = [box.getBoundingClientRect(), document.querySelector('#pilot .pilot-body').getBoundingClientRect()];
    return { strip, opened, says: box.innerText.replace(/\s+/g, ' '), bright: [...document.querySelectorAll('#pilot button.primary')].filter((b) => b.checkVisibility()).map((b) => b.textContent), inSight: r.top >= body.top && r.bottom <= Math.min(body.bottom, innerHeight), wide: innerWidth };
  });
  assert.equal(seen.wide, 746);
  assert.match(seen.strip, /The ground stands still now, .* Scenes 1 and 2 were made before that\. Open the film Make scenes 1 and 2 once more$/);
  assert.equal(seen.opened, 'Make scenes 1 and 2 once more');
  assert.equal(getProject(id).scenes[0].narration, 'Hm. What is that there?');
  assert.match(seen.says, /Make scenes 1 and 2 once more Everything else stays/);
  assert.deepEqual(seen.bright, ['Make scenes 1 and 2 once more']);
  assert.equal(seen.inSight, true);
  // One press on the first page, and it shows how far it is.
  assert.equal(await page.run(async () => {
    document.querySelector('#pilot').close();
    document.querySelector('#new').click();
    await until(() => document.querySelector('#going').innerText.includes('once more'), 'the first page');
    [...document.querySelectorAll('#going button')].at(-1).click();
    await until(() => document.querySelector('#pilot').open && !document.querySelector('#pilot .can-be-better button:not([disabled])'), 'the window of the Autopilot');
    return true;
  }), true);
  await until(() => jobFor(getProject(id).scenes[0].id, "'working', 'asking'"), 'nothing was begun');
  // That is enough here. A drawing that goes on would look for the app when these tests are over.
  for (const { id: scene } of getProject(id).scenes.slice(0, 2).reverse()) { const j = jobFor(scene); await ok('PUT', `/api/autopilot/jobs/${j.id}`, { what: 'stop' }); await over(j.id); }
});
