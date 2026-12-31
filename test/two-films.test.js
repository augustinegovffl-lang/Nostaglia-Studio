// Somebody can have more than one film of a meeting, and all of them can have the same name. Whatever they press belongs to the film on whose page they press it, only
// what they do themselves makes a film the one that is worked on, and whoever is in the middle of one doesn't begin another one by mistake. Everybody in here is drawn by
// the tests themselves.
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { sayYes } from './helpers.js';
import { noPage, openPage } from './in-page.js';
import { noBrowser, ownLibrary } from './own-library.js';

const { base, call, ok, add } = await ownLibrary(test);
const { goingOn } = await import('../src/autopilot/going-on.js');
const { all } = await import('../src/autopilot/db.js');
const { theFilm } = await import('../src/autopilot/directed.js');
const { stopJob } = await import('../src/autopilot/engine.js');
const { keepClip } = await import('../src/composite/film.js');
const { dataDir, getProject, saveProject, writeJson } = await import('../src/storage.js');

const until = async (what, why) => { for (let i = 0; i < 3000; i += 1) { const now = await what(); if (now) return now; await new Promise((r) => { setTimeout(r, 40); }); } throw new Error(why); };
const NAME = 'Meeting Betsy';
let who;
async function begin() {
  const { id } = await ok('POST', '/api/composites', { title: NAME, meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } });
  await ok('POST', `/api/projects/${id}/runs`, { kind: 'pictures' });
  await until(async () => !(await ok('GET', '/api/status')).runs.some((r) => r.projectId === id && ['queued', 'running'].includes(r.status)), 'the picture never came');
  await sayYes(id);
  return id;
}
const pilot = (body) => call('POST', '/api/autopilot/film', body);
const sceneOf = (id) => getProject(id).scenes[0].id;
// Somebody has changed this one. Two files that are written in the same moment have the same time on them, and people are slower than that.
const change = async (id) => { const wait = () => new Promise((r) => { setTimeout(r, 30); }); await wait(); saveProject(getProject(id)); await wait(); };
// The jobs that are there for a film, and none of them any more.
const ended = (id) => all('SELECT * FROM jobs WHERE project = ?', id).filter((j) => !['stopped', 'done'].includes(j.state)).map((j) => { stopJob(j.id); return JSON.parse(typeof j.wants === 'string' ? j.wants : JSON.stringify(j.wants)).scene; });

test('A press belongs to the film on whose page it is, and only what somebody does makes a film the one that is worked on', { skip: noBrowser }, async () => {
  who = await add('betsy', 'can');
  const none = await ok('GET', '/api/composites');
  assert.equal(none.film, null, 'nobody is in the middle of a film yet');
  const [older, newer] = [await begin(), await begin()];
  writeJson(path.join(dataDir(), 'motion-test', 'roadside.json'), { saved: { id: 'd', way: 'manual' } });
  assert.equal(theFilm().id, newer, 'the one that was changed last');
  assert.deepEqual((await ok('GET', '/api/composites')).film, { id: newer, title: NAME });
  assert.deepEqual((await ok('GET', `/api/composites?of=${older}`)).film, { id: older, title: NAME }, 'from the page of the other one');

  // The app knows more about the place of the older one by now. That comes along when somebody opens it, and nothing else changes by that.
  const less = getProject(older);
  const place = Object.values(less.kit).find((a) => a.place);
  const many = place.nearer.length;
  assert.ok(many > 1);
  place.nearer = place.nearer.slice(0, 1);
  saveProject(less);
  await change(newer);
  const listed = async () => (await ok('GET', '/api/projects')).map((p) => [p.id, p.updatedAt]);
  const before = await listed();
  await ok('GET', `/api/projects/${older}`);
  assert.equal(Object.values(getProject(older).kit).find((a) => a.place).nearer.length, many, 'it has everything now');
  assert.deepEqual([theFilm().id, goingOn().project, await listed()], [newer, newer, before], 'and the first page still shows the film that somebody works on');

  // Whoever looks at the older one from its page sees that one, and nothing is made by that.
  assert.equal((await pilot({ of: older, show: true })).status, 200);
  assert.deepEqual([theFilm().id, ended(older), ended(newer)], [older, [], []]);
  // A press on the page of one film, although the other one was changed since.
  await change(newer);
  assert.equal((await pilot({ of: older, scene: sceneOf(newer) })).status, 404, 'this scene is in the other one');
  await change(newer);
  assert.equal((await pilot({ of: older, scene: sceneOf(older) })).status, 200);
  assert.deepEqual([ended(newer), ended(older)], [[], [sceneOf(older)]]);
  // One that is not there any more, and no name at all, as from a page of the version before.
  assert.equal((await pilot({ of: 'nobody', show: true })).status, 404);
  assert.equal((await pilot({ show: true })).status, 200);

  // The page of a video without a direction leads to the same window, for example while the video AI films it. The film stays the one that somebody works on.
  const plain = await ok('POST', '/api/composites', { title: 'Only a wagon', uses: [{ profile: who.betsy }] });
  assert.equal((await pilot({ of: plain.id, show: true })).status, 200);
  assert.equal(theFilm().id, older);
  // And a version of a film from the AI Lab isn't the film.
  const version = saveProject({ ...structuredClone(getProject(older)), id: 'aversion1', title: 'A version', from: 'lab' });
  const no = await pilot({ of: version.id, scene: sceneOf(older) });
  assert.deepEqual([no.status, theFilm().id], [409, older]);
});

test('Whoever is in the middle of a film reads that where a new one begins, and the bright button leads back to it', { skip: noBrowser || noPage }, async (t) => {
  const [older, newer] = (await ok('GET', '/api/projects')).filter((p) => p.title === NAME).map((p) => p.id).sort((a, b) => getProject(a).createdAt.localeCompare(getProject(b).createdAt));
  await change(newer);
  const page = await openPage();
  t.after(() => page.close());
  await page.first(() => { globalThis.wrong = []; addEventListener('error', (e) => wrong.push(e.message)); addEventListener('unhandledrejection', (e) => wrong.push(String(e.reason))); globalThis.alert = (m) => wrong.push(m); });
  await page.size(746, 800);
  await page.go(`${base}/#${older}`);
  const ready = () => page.run(() => until(() => document.querySelector('.composer-makes .primary') && !document.body.innerText.includes('Opening the scene')).then(() => true));
  await ready();
  const inWindow = () => page.run(async () => {
    await until(() => document.querySelector('#meet').open && document.querySelector('#meet .meet-slots'));
    const box = document.querySelector('#meet');
    return { bright: [...box.querySelectorAll('.primary')].map((b) => b.textContent), says: box.querySelector('.meet-begun')?.textContent ?? null, fits: document.documentElement.scrollWidth <= innerWidth };
  });
  const back = `Go on with "${NAME}"`;
  await page.run(() => [...document.querySelectorAll('.story-steps button')].find((b) => b.textContent.includes('Your pictures')).click());
  const seen = await inWindow();
  assert.deepEqual([seen.bright, seen.fits], [[back], true]);
  assert.match(seen.says, /^You are in the middle of your film "Meeting Betsy"\. Here you begin another one, from its opening picture on\. Yours stays as it is\.$/);
  await page.run((words) => press(words, { inside: '#meet' }), back);
  assert.deepEqual(await page.run(() => [document.querySelector('#meet').open, location.hash]), [false, `#${older}`]);

  // In the list two of the same name say when they were changed. The others don't need that.
  const list = await page.run(async () => { document.querySelector('#list-open').click(); await until(() => document.querySelector('#project-list small')); return [...document.querySelectorAll('#project-list button')].map((b) => [b.firstChild.textContent, b.querySelector('small')?.textContent ?? null]); });
  for (const [title, says] of list) assert.match(`${title}: ${says}`, title === NAME ? /^Meeting Betsy: Changed \d+:\d\d [AP]M$/ : /: null$/);
  assert.equal(list.filter(([title]) => title === NAME).length, 2);

  // The first scene of the older one is made. Its page asks for a yes to that one, and not for something in the other film.
  const p = getProject(older);
  keepClip(p, p.scenes[0], { file: 'scene-1.mp4', seconds: 5, beside: { rows: [] } }, new Set());
  saveProject(p);
  await change(newer);
  await page.go(`${base}/`);
  await page.go(`${base}/#${older}`);
  await ready();
  assert.equal(theFilm().id, newer);
  await page.run(async () => { await press('Look at it beside my originals'); await until(() => document.querySelector('#pilot').open); });
  assert.equal(theFilm().id, older);
  assert.deepEqual([ended(newer), ended(older)], [[], [sceneOf(older)]]);
  assert.deepEqual(await page.run(() => wrong), []);
});
