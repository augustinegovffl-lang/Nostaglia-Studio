// The arrows of the browser, and two fingers on a trackpad, lead from a video back to the first page and forward again, as on every other page. Only the address changed
// once: nothing happened at the first press, and the second one left the app.
import assert from 'node:assert/strict';
import test from 'node:test';
import { noPage, openPage } from './in-page.js';
import { ownLibrary } from './own-library.js';

const { base, ok, add } = await ownLibrary(test);
const who = await add('betsy', 'can');
const film = await ok('POST', '/api/composites', { title: 'A can for Betsy', meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } });
const other = await ok('POST', '/api/composites', { title: 'Another one' });

// In the page: which video is open, whether the first page is seen, which windows are open, and what an alert has said.
const now = () => ({
  title: document.querySelector('#project').hidden ? null : document.querySelector('#title').value, first: !document.querySelector('#new-form').hidden,
  windows: document.querySelectorAll('dialog[open]').length, at: location.hash.slice(1), said: globalThis.said ?? null,
});
const goes = (way) => { history[way](); };
const open = (title) => { [...document.querySelectorAll('#project-list button')].find((b) => b.textContent === title).click(); };

test('The arrows of the browser lead from a video to the first page and back again', { skip: noPage }, async (t) => {
  const page = await openPage();
  t.after(() => page.close());
  await page.first(() => { globalThis.alert = (words) => { globalThis.said = words; }; });
  await page.go(`${base}/`);
  // Waits until the page looks like that, and gives what else there is to see.
  const seen = async (title) => {
    await page.run((name) => until(() => (document.querySelector('#project').hidden ? null : document.querySelector('#title').value) === name && document.querySelectorAll('#project-list button').length, `The page of ${name}`), title);
    return page.run(now);
  };
  await seen(null);
  await page.run(open, 'A can for Betsy');
  assert.equal((await seen('A can for Betsy')).at, film.id);
  await page.run(open, 'Another one');
  assert.equal((await seen('Another one')).at, other.id);

  await page.run(goes, 'back');
  assert.deepEqual(await seen('A can for Betsy'), { title: 'A can for Betsy', first: false, windows: 0, at: film.id, said: null });
  // A window that is open belongs to the page that somebody leaves.
  await page.run(() => { document.querySelector('#pilot-open').click(); });
  await page.run(() => until(() => document.querySelector('#pilot[open]'), 'The window of the Autopilot'));
  await page.run(goes, 'back');
  assert.deepEqual(await seen(null), { title: null, first: true, windows: 0, at: '', said: null });
  await page.run(goes, 'forward');
  assert.equal((await seen('A can for Betsy')).at, film.id);

  // Whoever goes to the first page with the button there comes back to the video with the arrow.
  await page.run(() => { document.querySelector('#new').click(); });
  assert.deepEqual(await seen(null), { title: null, first: true, windows: 0, at: '', said: null });
  await page.run(goes, 'back');
  assert.equal((await seen('A can for Betsy')).at, film.id);

  // A video that was deleted meanwhile leads to the first page, without a message.
  await page.run(goes, 'forward');
  await seen(null);
  await ok('DELETE', `/api/projects/${film.id}`, {});
  await page.run(goes, 'back');
  await page.run(() => until(() => location.hash === '', 'The address of the first page'));
  assert.deepEqual(await seen(null), { title: null, first: true, windows: 0, at: '', said: null });
});
