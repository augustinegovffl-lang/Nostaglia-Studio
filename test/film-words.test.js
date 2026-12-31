// What the viewer says in a film that follows a plan, written once for the whole film on its page: every line goes to its scene, also to one that is put together
// later, and nothing gets lost when the app adds a scene while somebody is writing. In a real page. Everybody in here is drawn by the tests themselves.
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { sayYes } from './helpers.js';
import { noPage, openPage } from './in-page.js';
import { noBrowser, ownLibrary } from './own-library.js';

const { base, ok, add } = await ownLibrary(test);
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { dataDir, getProject, saveProject, writeJson } = await import('../src/storage.js');

const until = async (what, why) => { for (let i = 0; i < 3000; i += 1) { const now = await what(); if (now) return now; await new Promise((r) => { setTimeout(r, 40); }); } throw new Error(why); };

// The first scene of a film: they stand there, an old cart is on the other side, and a can stands in the grass.
let who;
async function filmOf() {
  who ??= await add('can', 'hill', 'betsy');
  const { id } = await ok('POST', '/api/composites', { title: 'Betsy stands there', uses: [{ profile: who.can }, { profile: who.betsy }], background: { profile: who.hill }, seconds: 2 });
  const project = getProject(id);
  const c = project.scenes[0].composite;
  const [can, betsy] = ['Red can', 'Betsy'].map((name) => c.things.find((t) => t.name === name));
  Object.assign(can, { keys: [{ t: 0, side: 2.2, far: 4.4 }], tall: 0.42 });
  Object.assign(betsy, { keys: [{ t: 0, side: -0.2, far: 7 }], ignores: true });
  const first = cleanScene({ ...c, things: [betsy, can], camera: { kind: 'you' }, you: { does: [{ id: 'a', what: 'wait', seconds: 0.6 }, { id: 'b', what: 'say', wait: false }, { id: 'c', what: 'wait', seconds: 1 }] } });
  first.seconds = Math.ceil(planOf(project, first).you.seconds * 10) / 10;
  project.scenes = sanitizeScenes([{ title: 'The opening', composite: first }]);
  project.direction = { id: 'stranded', driver: betsy.asset, vehicle: betsy.asset, fuel: can.asset };
  saveProject(project);
  return id;
}

test('Every line of a film is written once, in one place, and each scene gets its own', { skip: noBrowser || noPage }, async (t) => {
  const id = await filmOf();
  const film = () => getProject(id);
  const says = () => film().scenes.map((s) => [s.title, s.narration ?? '']);
  const page = await openPage(`${base}/#${id}`);
  t.after(() => page.close());
  await page.run(async () => {
    globalThis.wrong = [];
    addEventListener('error', (e) => wrong.push(e.message));
    addEventListener('unhandledrejection', (e) => wrong.push(String(e.reason)));
    await until(() => document.querySelector('.composer-makes button'));
  });
  assert.equal(await page.run(() => document.querySelector('.composer-lines').hidden), true, 'before the yes to the opening picture there is nothing to say yet');
  await ok('POST', `/api/projects/${id}/runs`, { kind: 'pictures' });
  await until(async () => !(await ok('GET', '/api/status')).runs.some((r) => r.projectId === id && ['queued', 'running'].includes(r.status)), 'the picture never came');
  await sayYes(id);
  writeJson(path.join(dataDir(), 'motion-test', 'roadside.json'), { saved: { id: 'd', way: 'manual' } });

  await page.go(`${base}/#${id}`);
  const fields = await page.run(async () => {
    globalThis.wrong = [];
    addEventListener('error', (e) => wrong.push(e.message));
    addEventListener('unhandledrejection', (e) => wrong.push(String(e.reason)));
    await until(() => document.querySelector('.composer-lines textarea'));
    return [...document.querySelectorAll('.composer-lines label')].map((l) => l.firstChild.textContent);
  });
  assert.deepEqual(fields, ['In your car, when you see who is over there', 'On your way over', 'When you see what is missing, and what stands in the grass', 'While it runs into the tank']);

  // Somebody writes a line for a scene that isn't there yet, and goes on to another one. The first scene knows its words, and gets longer by them.
  const short = film().scenes[0].composite.seconds;
  const write = (at, text) => page.run((at, text) => {
    const field = document.querySelectorAll('.composer-lines textarea')[at];
    field.focus();
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }, at, text);
  await write(1, 'It has been a while.');
  await write(0, 'Oh. Is that really you over there?');
  await until(() => film().direction.words?.walk && film().scenes[0].narration, 'nothing was kept');
  assert.deepEqual([film().direction.words.walk, says()], ['It has been a while.', [['The opening', 'Oh. Is that really you over there?']]]);
  assert.ok(film().scenes[0].composite.seconds > short + 0.5, `${film().scenes[0].composite.seconds} seconds with these words, and ${short} without`);

  // The app puts the next scene together while they are still writing. It is there on the page after that, with its words, and the next thing that is kept there doesn't throw it out.
  await ok('POST', `/api/projects/${id}/composite/scene`, { story: true });
  assert.deepEqual(says(), [['The opening', 'Oh. Is that really you over there?'], ['Walking over', 'It has been a while.']]);
  // The answer to what is kept takes its time, and they don't wait for it: the page hears of the new scene only after they have written another line for it.
  await page.run(async () => {
    const real = globalThis.fetch;
    const held = new Promise((r) => { globalThis.letThrough = () => { globalThis.fetch = real; r(); }; });
    globalThis.fetch = async (...all) => { const answer = await real(...all); if (all[1]?.method === 'PUT') await held; return answer; };
  });
  await write(0, 'Oh. Is that you?');
  await until(() => film().scenes[0].narration === 'Oh. Is that you?', 'it was never kept');
  assert.deepEqual(says(), [['The opening', 'Oh. Is that you?'], ['Walking over', 'It has been a while.']]);
  await write(1, 'It really has been a while.');
  await page.run(async () => { letThrough(); });
  await until(() => film().scenes[1]?.narration === 'It really has been a while.', 'it never reached the scene that is there now');
  assert.deepEqual(film().direction.words, { opening: 'Oh. Is that you?', walk: 'It really has been a while.' });
  assert.equal(await page.run(() => document.activeElement === document.querySelectorAll('.composer-lines textarea')[1]), true, 'whoever writes stays in their field');

  // All lines in one piece, out of a letter: each goes into its own field.
  await page.run(() => {
    const field = document.querySelector('.composer-lines textarea');
    field.focus();
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', '1. "Oh. Hello."\n2. "Such a long time."\n\n3. Is it empty again? Wait there.\n4. I... I still know you.\n');
    field.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  });
  await until(() => film().direction.words?.pour, 'the pasted lines were never kept');
  assert.deepEqual([says(), film().direction.words.take, film().direction.words.pour], [[['The opening', 'Oh. Hello.'], ['Walking over', 'Such a long time.']], 'Is it empty again? Wait there.', 'I... I still know you.']);

  // In the scene itself stand the same words. Written there, they stand in the list of the film too.
  const both = await page.run(async () => {
    document.activeElement.blur();
    document.querySelector('.composer-parts [data-part=words] > summary').click();
    const own = await until(() => document.querySelector('.own-words'));
    const before = own.value;
    own.focus();
    own.value = 'Is that you?';
    own.dispatchEvent(new Event('input', { bubbles: true }));
    return [before, document.querySelector('.composer-lines textarea').value, document.querySelector('.composer-lines small').textContent, wrong];
  });
  assert.deepEqual(both, ['Oh. Hello.', 'Is that you?', '4 lines', []]);
  await until(() => film().scenes[0].narration === 'Is that you?', 'it was never kept');
  assert.equal(film().direction.words.opening, 'Is that you?', 'if that scene is ever put together anew, it gets the newest words');

  // A finished scene keeps its yes when somebody writes longer words for it. How long they really take is known once a voice says them.
  const [{ id: first }] = film().scenes;
  await ok('POST', `/api/projects/${id}/runs`, { kind: 'clip', sceneId: first });
  await until(async () => !(await ok('GET', '/api/status')).runs.some((r) => r.projectId === id && ['queued', 'running'].includes(r.status)), 'the scene was never made');
  await ok('POST', `/api/projects/${id}/review`, { sceneId: first, state: 'kept' });
  const made = film().scenes[0].composite;
  await page.go(`${base}/#${id}`);
  await page.run(async () => { await until(() => document.querySelector('.composer-lines textarea')); });
  const long = 'Is that you? After all of these years, out here, in the same old cart, with the same old wheels?';
  await write(0, long);
  await until(() => film().scenes[0].narration === long, 'it was never kept');
  assert.deepEqual([film().scenes[0].composite, film().review[first]?.state, (await ok('GET', `/api/projects/${id}`)).shots[first].ready], [made, 'kept', true]);
});

test('A line that somebody writes for a scene while the app puts it together gets into it', async () => {
  const id = await filmOf();
  const says = () => getProject(id).scenes.map((s) => s.narration ?? '');
  const long = () => getProject(id).scenes[1].composite.seconds;
  const opening = getProject(id).scenes[0].id;
  // What the page sends: the lines that were written on it, and which scenes it knows.
  const keeps = (words, ...knows) => ok('PUT', `/api/projects/${id}`, { part: true, scenes: [opening, ...knows].map((one) => ({ id: one })), knows: [opening, ...knows], words });
  await keeps({ walk: 'It has been', pour: 'I still know you.' });
  await ok('POST', `/api/projects/${id}/composite/scene`, { story: true });
  assert.deepEqual(says(), ['', 'It has been']);
  const before = long();
  await keeps({ walk: 'It has been a while.' });
  assert.deepEqual([says(), getProject(id).direction.words], [['', 'It has been a while.'], { walk: 'It has been a while.', pour: 'I still know you.' }], 'and the other lines stay');
  // Or it hears of the scene just after the line was written, and before it is kept. More words get more time.
  const second = getProject(id).scenes[1].id;
  await keeps({ walk: `It really has been a while.${' And I never came back to you, not even once.'.repeat(3)}` }, second);
  assert.match(says()[1], /^It really has been a while\. And I never/);
  assert.ok(long() > before + 1, `${long()} seconds, and ${before} before`);
  // What is written in the scene itself stays as long as nobody writes another line for it.
  await ok('PUT', `/api/projects/${id}`, { part: true, scenes: [{ id: opening }, { id: second, narration: 'Such a long time.' }], knows: [opening, second], words: {} });
  assert.deepEqual(says(), ['', 'Such a long time.']);
  // Lines alone are enough.
  await ok('PUT', `/api/projects/${id}`, { words: { walk: 'It has been so long.' } });
  assert.deepEqual(says(), ['', 'It has been so long.']);
});
