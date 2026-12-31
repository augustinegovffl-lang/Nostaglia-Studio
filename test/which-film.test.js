// When every scene of a film has a yes, the video AI can film them in the way that was chosen in the movement test: one scene first, then somebody chooses
// between its two versions, and only when they like the film better the others follow. The video AI is a stand-in here, and everybody is a plain shape.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { filming } from './filming.js';
import { sayYes } from './helpers.js';
import { noBrowser, ownLibrary } from './own-library.js';

process.env.NOSTALGIA_FILM_STEPS = '3';
const { call, ok, comfy, over, add } = await ownLibrary(test);
process.env.NOSTALGIA_SCENES = '144x256x12x1';
process.env.NOSTALGIA_PILOT_MINUTE_MS = '400';
const { drawnClip, filmOf, saidOf } = await import('../src/animate/along.js');
const { filming: howFar } = await import('../src/autopilot/along.js');
const { all } = await import('../src/autopilot/db.js');
const { saidYes } = await import('../src/autopilot/directed.js');
const { filmRows, scenesNow } = await import('../src/inspect/scene.js');
const { currentClip, mediaDir } = await import('../src/media.js');
const { say, stateOf } = await import('../src/review.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { getProject, saveProject } = await import('../src/storage.js');
const { noPython, asked, pretend, choose } = await filming(comfy);
const skip = noBrowser || noPython;

let id; // of the film
const project = () => getProject(id);
const scene = (n) => project().scenes[n - 1];
const pilot = () => ok('GET', '/api/autopilot');
const next = async () => { const { film } = await pilot(); return film.next && [film.next.does, film.next.n, film.next.many]; };
const jobs = () => all("SELECT id, state, wants FROM jobs WHERE kind = 'along' ORDER BY made");
const answer = async (job, body) => { await ok('PUT', `/api/autopilot/jobs/${job}`, { what: 'answer', ...body }); return over(job); };
const until = async (what, why) => { for (let i = 0; i < 3000; i += 1) { const now = await what(); if (now) return now; await new Promise((r) => { setTimeout(r, 40); }); } throw new Error(why); };

test('A film with a yes to both of its scenes', { skip }, async () => {
  const who = await add('betsy', 'can');
  ({ id } = await ok('POST', '/api/composites', { title: 'A can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } }));
  const p = project();
  const c = p.scenes[0].composite;
  const by = (asset) => c.things.find((t) => t.asset === asset);
  const [cart, can] = [by(p.direction.vehicle), by(p.direction.fuel)];
  const long = (one) => { one.seconds = Math.ceil(planOf(p, one).you.seconds * 10) / 10; return cleanScene(one); };
  const one = long(cleanScene({ ...c, things: [{ ...cart, keys: [{ t: 0, side: -0.2, far: 8 }], slope: 0 }, { ...can, keys: [{ t: 0, side: 0.25, far: 2.7 }] }], you: { start: { side: 0, far: 0, turn: 0 }, does: [{ id: 'a', what: 'wait', seconds: 0.2 }] } }));
  const on = onwardFrom(p, one);
  const two = long(cleanScene({ ...on, you: { ...on.you, does: [{ id: 'b', what: 'drives', thing: cart.id, seconds: 0.6 }] } }));
  p.scenes = sanitizeScenes([one, two].map((composite, i) => ({ title: ['Standing there', 'Goodbye'][i], composite })));
  saveProject(p);
  const made = async (body) => { const { id: run } = await ok('POST', `/api/projects/${id}/runs`, body); const one = await until(async () => { const r = (await ok('GET', '/api/status')).runs.find((x) => x.id === run); return !['queued', 'running'].includes(r.status) && r; }, 'it never ended'); assert.equal(one.status, 'done', one.error); };
  await made({ kind: 'pictures' });
  await sayYes(id);
  choose('c');
  pretend('real');
  for (const s of project().scenes) await made({ kind: 'clip', sceneId: s.id });
  const no = await call('POST', '/api/autopilot/film', { film: scene(1).id });
  assert.deepEqual([no.status, no.body.error], [409, 'Scene 1 needs your yes first, the way the app draws it.']);
  const kept = project();
  for (const s of kept.scenes) say(kept, s, { state: 'kept' });
  saveProject(kept);
});

test('Nothing of it begins by itself. One scene is filmed, and they choose between its two versions or have it filmed once more', { skip }, async () => {
  assert.deepEqual(await next(), ['film', 1, 1]);
  await ok('PUT', '/api/autopilot/settings', { mode: 'internal' });
  await ok('PUT', '/api/autopilot/on', { on: true });
  const rests = await until(async () => { const p = await pilot(); return /films them/.test(p.waiting?.text) && p; }, 'it never said why it rests');
  assert.match(rests.waiting.text, /Every scene has your yes\. Say whether the video AI films them, or whether they are joined as they are\.$/);
  assert.equal(all('SELECT id FROM jobs').length, 0);
  await ok('PUT', '/api/autopilot/on', { on: false });
  await ok('PUT', '/api/autopilot/settings', { mode: 'manual' });

  const drawn = drawnClip(project(), scene(1)).file;
  await ok('POST', '/api/autopilot/film', {});
  assert.deepEqual(jobs(), [], 'whether it is filmed or joined has to be said');
  await ok('POST', '/api/autopilot/film', { film: scene(1).id });
  const [{ id: job }] = jobs();
  await over(job);
  const asks = async () => (await pilot()).jobs.find((j) => j.id === job).asks;
  const first = await asks();
  assert.deepEqual([first.step, first.n, first.name, first.again], ['film-ok', 1, 'Standing there', true]);
  assert.match(first.text, /^Scene 1 is filmed\. .* Take the one you like better\.$/);
  assert.ok(first.drawn.endsWith(`/${drawn}`) && first.film.endsWith(`/${filmOf(project(), scene(1)).file}`));
  assert.deepEqual([first.given.map((g) => g.name), first.rows.map((r) => r.id)], [['Red can'], ['alike']], 'the cart is a 3D file, so there is no picture of it to compare with');
  assert.deepEqual([currentClip(project(), scene(1)).file, stateOf(project(), scene(1)).state, await next()], [drawn, 'kept', null], 'as long as they have not chosen, everything stays as it was');
  assert.equal((await call('POST', '/api/autopilot/film', { join: true })).status, 409);

  // Once more: another film, and the first one doesn't come back.
  const many = asked.length;
  await answer(job, { yes: false });
  const second = await asks();
  assert.ok(second.film !== first.film && second.drawn === first.drawn && asked.length > many);
  assert.deepEqual([filmOf(project(), scene(1)).along.tries, second.again], [2, true]);
  await answer(job, { yes: true, pick: 'film' });
  const film = filmOf(project(), scene(1)).file;
  assert.deepEqual([currentClip(project(), scene(1)).file, stateOf(project(), scene(1)).state, saidOf(project(), scene(1)).what], [film, 'kept', 'film']);
  // While the app is still at work on something else, that is only written down later. It already looks like their choice then, and not like a scene that is filmed again.
  const later = { id: job, kind: 'along', state: 'waiting', step: 'film-ok', wants: { scene: scene(1).id } };
  assert.deepEqual([saidYes(later), howFar(project(), [later]).scenes[0].said, saidYes({ ...later, step: 'film' })], [true, 'film', false]);
  assert.ok(fs.existsSync(path.join(mediaDir(id), drawn)), 'the one of the app stays');
  // The scene after it is still the app's own drawing.
  assert.match(scenesNow(project())[1].rows.find((r) => r.id === 'joins').text, /^This one is drawn by the app, and scene 1 is a film of the video AI\./);
  assert.deepEqual([await next(), (await pilot()).film.films.took], [['film', 2, 1], { film: 1, drawn: 0 }]);
});

test('A scene that the video AI doesn\'t follow stays as the app has drawn it, and then the film can be joined', { skip }, async () => {
  comfy.astray = 3;
  const was = currentClip(project(), scene(2)).file;
  await ok('POST', '/api/autopilot/film', { film: 'all' });
  const job = jobs().at(-1);
  const row = await over(job.id);
  assert.deepEqual([row.state, comfy.astray, saidOf(project(), scene(2)).what, currentClip(project(), scene(2)).file], ['done', 0, 'astray', was], row.error);
  assert.deepEqual(fs.readdirSync(mediaDir(id)).filter((f) => /^along-/.test(f)), [], 'nothing big is left over');
  const { film, events } = await pilot();
  assert.deepEqual([film.films.scenes.map((s) => s.state), film.films.open, film.next.does], [['film', 'astray'], [], 'join']);
  assert.ok(events.some((e) => /didn't follow scene 2 in 3 tries/.test(e.text)));
  assert.deepEqual(filmRows(project(), scene(2).id), []);

  // Somebody moves something in the first scene. Nothing that was filmed of it fits any more, and all of it begins with their yes to the opening picture.
  const { scenes } = project();
  scenes[0].composite.things[1].keys[0].side += 0.1;
  await ok('PUT', `/api/projects/${id}`, { scenes });
  const now = await pilot();
  assert.deepEqual([now.film.scenes[0].state, now.film.films.scenes[0].state, now.film.next, now.film.why], ['changed', null, null, 'First it needs your yes to the opening picture.']);
});
