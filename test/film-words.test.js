// What the viewer says in a film that follows a plan, written once for the whole film on its page: every line goes to its scene, also to one that is put together
// later, and nothing gets lost when the app adds a scene while somebody is writing. In a real page. Everybody in here is drawn by the tests themselves.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { sayYes } from './helpers.js';
import { noPage, openPage } from './in-page.js';
import { noBrowser, ownLibrary } from './own-library.js';

const { base, ok, add, hold } = await ownLibrary(test);
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { secondsToSay, timed } = await import('../public/composite/spoken.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { dataDir, getProject, saveProject, writeJson } = await import('../src/storage.js');

const movementYes = () => writeJson(path.join(dataDir(), 'motion-test', 'roadside.json'), { saved: { id: 'd', way: 'manual' } });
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
  movementYes();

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
  await write(1, 'It is getting dark now.');
  await write(0, 'Hm. What is that thing over there?');
  await until(() => film().direction.words?.walk && film().scenes[0].narration, 'nothing was kept');
  assert.deepEqual([film().direction.words.walk, says()], ['It is getting dark now.', [['The opening', 'Hm. What is that thing over there?']]]);
  assert.ok(film().scenes[0].composite.seconds > short + 0.5, `${film().scenes[0].composite.seconds} seconds with these words, and ${short} without`);

  // The app puts the next scene together while they are still writing. It is there on the page after that, with its words, and the next thing that is kept there doesn't throw it out.
  await ok('POST', `/api/projects/${id}/composite/scene`, { story: true });
  assert.deepEqual(says(), [['The opening', 'Hm. What is that thing over there?'], ['Walking over', 'It is getting dark now.']]);
  // The answer to what is kept takes its time, and they don't wait for it: the page hears of the new scene only after they have written another line for it.
  await page.run(async () => {
    const real = globalThis.fetch;
    const held = new Promise((r) => { globalThis.letThrough = () => { globalThis.fetch = real; r(); }; });
    globalThis.fetch = async (...all) => { const answer = await real(...all); if (all[1]?.method === 'PUT') await held; return answer; };
  });
  await write(0, 'Hm. What is that?');
  await until(() => film().scenes[0].narration === 'Hm. What is that?', 'it was never kept');
  assert.deepEqual(says(), [['The opening', 'Hm. What is that?'], ['Walking over', 'It is getting dark now.']]);
  await write(1, 'It is really getting dark now.');
  await page.run(async () => { letThrough(); });
  await until(() => film().scenes[1]?.narration === 'It is really getting dark now.', 'it never reached the scene that is there now');
  assert.deepEqual(film().direction.words, { opening: 'Hm. What is that?', walk: 'It is really getting dark now.' });
  assert.equal(await page.run(() => document.activeElement === document.querySelectorAll('.composer-lines textarea')[1]), true, 'whoever writes stays in their field');

  // All lines in one piece, out of a letter: each goes into its own field, and both that are said at the can go into one. In a window beside another one the next step lies below them, so it comes into sight.
  await page.size(746, 800);
  const inSight = await page.run(async () => {
    document.querySelector('.composer-lines').scrollIntoView({ block: 'start' });
    const field = document.querySelector('.composer-lines textarea');
    field.focus();
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', '1. "Hm. Hello."\n2. "What a cold wind."\n\n3. Is the lamp on?\n4. Look there.\n5. I... I like it here.\n');
    field.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    const { top, bottom } = document.querySelector('.composer-makes .primary').getBoundingClientRect();
    return top >= 0 && bottom <= innerHeight;
  });
  assert.equal(inSight, true, 'whoever has pasted their words sees what comes next');
  await until(() => film().direction.words?.pour, 'the pasted lines were never kept');
  const stays = await page.run(async () => {
    await until(() => document.querySelector('#save-state').textContent === 'Saved' && document.querySelector('.composer-makes .primary'), 'That they are saved');
    await new Promise((r) => { setTimeout(r, 300); });
    const { top, bottom } = document.querySelector('.composer-makes .primary').getBoundingClientRect();
    return top >= 0 && bottom <= innerHeight;
  });
  assert.equal(stays, true, 'also when the app only knows after that which step it is');
  assert.deepEqual([says(), film().direction.words.take, film().direction.words.pour], [[['The opening', 'Hm. Hello.'], ['Walking over', 'What a cold wind.']], 'Is the lamp on? Look there.', 'I... I like it here.']);

  // In the scene itself stand the same words. Written there, they stand in the list of the film too.
  const both = await page.run(async () => {
    document.activeElement.blur();
    document.querySelector('.composer-parts [data-part=words] > summary').click();
    const own = await until(() => document.querySelector('.own-words'));
    const before = own.value;
    own.focus();
    own.value = 'What is that?';
    own.dispatchEvent(new Event('input', { bubbles: true }));
    return [before, document.querySelector('.composer-lines textarea').value, document.querySelector('.composer-lines small').textContent, wrong];
  });
  assert.deepEqual(both, ['Hm. Hello.', 'What is that?', '4 lines', []]);
  await until(() => film().scenes[0].narration === 'What is that?', 'it was never kept');
  assert.equal(film().direction.words.opening, 'What is that?', 'if that scene is ever put together anew, it gets the newest words');

  // A finished scene keeps its yes when somebody writes longer words for it. How long they really take is known once a voice says them.
  const [{ id: first }] = film().scenes;
  await ok('POST', `/api/projects/${id}/runs`, { kind: 'clip', sceneId: first });
  await until(async () => !(await ok('GET', '/api/status')).runs.some((r) => r.projectId === id && ['queued', 'running'].includes(r.status)), 'the scene was never made');
  await ok('POST', `/api/projects/${id}/review`, { sceneId: first, state: 'kept' });
  const made = film().scenes[0].composite;
  await page.go(`${base}/#${id}`);
  await page.run(async () => { await until(() => document.querySelector('.composer-lines textarea')); });
  const long = 'What is that? On top of this hill, out here, in the cold dark grass, with the old wooden pole?';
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
  await keeps({ walk: 'It is getting', pour: 'I like it here.' });
  await ok('POST', `/api/projects/${id}/composite/scene`, { story: true });
  assert.deepEqual(says(), ['', 'It is getting']);
  const before = long();
  await keeps({ walk: 'It is getting dark now.' });
  assert.deepEqual([says(), getProject(id).direction.words], [['', 'It is getting dark now.'], { walk: 'It is getting dark now.', pour: 'I like it here.' }], 'and the other lines stay');
  // Or it hears of the scene just after the line was written, and before it is kept. More words get more time.
  const second = getProject(id).scenes[1].id;
  await keeps({ walk: `It is really getting dark now.${' And I left the coat at home again, of course.'.repeat(3)}` }, second);
  assert.match(says()[1], /^It is really getting dark now\. And I left/);
  assert.ok(long() > before + 1, `${long()} seconds, and ${before} before`);
  // What is written in the scene itself stays as long as nobody writes another line for it.
  await ok('PUT', `/api/projects/${id}`, { part: true, scenes: [{ id: opening }, { id: second, narration: 'What a cold wind.' }], knows: [opening, second], words: {} });
  assert.deepEqual(says(), ['', 'What a cold wind.']);
  // Lines alone are enough.
  await ok('PUT', `/api/projects/${id}`, { words: { walk: 'It is cold out here.' } });
  assert.deepEqual(says(), ['', 'It is cold out here.']);

  // A yes to a scene with words isn't over because somebody writes a line for another one, in whatever order the parts of that scene were written down.
  const yes = () => getProject(id).review?.[second]?.state;
  const turned = (x) => (Array.isArray(x) ? x.map(turned) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).reverse().map(([k, v]) => [k, turned(v)])) : x);
  const { scenes } = getProject(id);
  saveProject({ ...getProject(id), scenes: [scenes[0], { ...scenes[1], composite: turned(scenes[1].composite) }], review: { [second]: { state: 'kept', picture: null, clip: null, at: new Date().toISOString() } } });
  await ok('PUT', `/api/projects/${id}`, { words: { pour: 'And I like this hill.' } });
  assert.deepEqual([yes(), getProject(id).scenes[1].composite], ['kept', scenes[1].composite]);
  await ok('PUT', `/api/projects/${id}`, { part: true, scenes: [{ id: opening }, { id: second, composite: { ...scenes[1].composite, light: { ...scenes[1].composite.light, warm: 0.4 } } }], knows: [opening, second] });
  assert.equal(yes(), undefined, 'another light is another scene');
});

test('Words that somebody writes while their scene is being drawn don\'t make the app draw it a second time', { skip: noBrowser || noPage }, async (t) => {
  const id = await filmOf();
  const film = () => getProject(id);
  const [{ id: first, composite: drawn }] = film().scenes;
  const run = async () => (await ok('GET', '/api/status')).runs.find((r) => r.projectId === id && ['queued', 'running'].includes(r.status));
  const over = () => until(async () => !(await run()), 'it never ended');
  await ok('POST', `/api/projects/${id}/runs`, { kind: 'pictures' });
  await over();
  await sayYes(id);
  movementYes();
  const page = await openPage(`${base}/#${id}`);
  t.after(() => page.close());
  await page.run(async () => { globalThis.wrong = []; addEventListener('error', (e) => wrong.push(e.message)); addEventListener('unhandledrejection', (e) => wrong.push(String(e.reason))); await until(() => document.querySelector('.composer-lines textarea')); });
  const lasts = () => page.run(() => document.querySelector('.clock').textContent.split(' of ')[1]);
  // Gives how long the scene is on the page right after that.
  const write = (text) => page.run((words) => {
    const field = document.querySelector('.composer-lines textarea');
    field.focus();
    field.value = words;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    return document.querySelector('.clock').textContent.split(' of ')[1];
  }, text);
  const words = 'What is that? On top of this hill, out here, in the cold dark grass, with the old wooden pole?';
  const longer = timed(film(), drawn, { words, long: secondsToSay(words) });
  assert.ok(longer.seconds > drawn.seconds + 2, `${longer.seconds} seconds with these words, and ${drawn.seconds} without`);

  const goOn = hold(); // it isn't finished before they have written, also not on a quick computer
  t.after(goOn);
  await ok('POST', `/api/projects/${id}/runs`, { kind: 'clip', sceneId: first });
  await page.run(async () => { await until(() => document.querySelector('.composer-makes').innerText.includes('It is being made right now')); });
  await until(async () => (await run())?.workingOn?.what === 'clip', 'it never began');
  await page.run(() => new Promise((r) => { setTimeout(r, 1500); })); // until the page has heard of it too
  const before = await lasts();
  assert.equal(await write(words), before);
  await until(() => film().scenes[0].narration === words, 'it was never kept');
  assert.deepEqual([film().scenes[0].composite, await lasts()], [drawn, before], 'it stays as long as it is');
  // A page that didn't know yet that the scene is being drawn has given these words their time.
  const late = () => ok('PUT', `/api/projects/${id}`, { part: true, scenes: [{ id: first, composite: longer, durationSec: longer.seconds }] });
  await late();
  assert.equal(film().scenes[0].composite.seconds, longer.seconds);
  assert.ok(await run(), 'all of that was while it was being drawn');
  goOn();
  await over();
  const now = async () => [film().scenes[0].composite, film().scenes[0].durationSec, film().scenes[0].narration, film().media[first].clips.length, (await ok('GET', `/api/projects/${id}`)).shots[first].ready];
  assert.deepEqual(await now(), [drawn, drawn.seconds, words, 1, true]);
  // The same when it hears a moment too late that the scene is finished. The yes to it stays, too.
  await ok('POST', `/api/projects/${id}/review`, { sceneId: first, state: 'kept' });
  await late();
  assert.deepEqual([...await now(), film().review[first]?.state], [drawn, drawn.seconds, words, 1, true, 'kept']);
  // And on the page itself, which takes over what the app makes of it.
  await page.run(async () => { await until(() => document.querySelector('.composer-makes').innerText.includes('You said yes to scene 1')); }); // it has heard of the end
  const saved = () => page.run(async () => { await until(() => document.querySelector('#save-state').textContent === 'Saved'); });
  await page.run((scene) => {
    const real = globalThis.fetch;
    globalThis.fetch = async (url, ...more) => {
      const answer = await real(url, ...more);
      if (globalThis.knows || !/\/api\/projects\/[\w-]+$/.test(url)) return answer;
      const project = await answer.json();
      project.shots[scene].ready = false;
      return new Response(JSON.stringify(project), { headers: { 'content-type': 'application/json' } });
    };
  }, first);
  await write(`${words} Really?`);
  await saved();
  const other = `${words} Really? You can't see a thing from here at night.`;
  assert.ok(parseFloat(await write(other)) > drawn.seconds + 2, 'a page that doesn\'t know that it is finished');
  await page.run(() => { globalThis.knows = true; });
  await until(() => film().scenes[0].narration === other, 'it was never kept');
  await saved();
  assert.deepEqual([(await now())[0], await lasts(), film().review[first]?.state, await page.run(() => wrong)], [drawn, before, 'kept', []]);
  // Later the app draws something in it better, and they have it made once more. It is drawn again anyway, so their words get their time in it right then. Otherwise it
  // would have to be drawn a third time as soon as a voice says them.
  const right = timed(film(), drawn, { words: other, long: secondsToSay(other) }).seconds;
  await ok('POST', `/api/projects/${id}/runs`, { kind: 'clip', sceneId: first, anew: true });
  await over();
  const [again, long, , clips, ready] = await now();
  assert.deepEqual([again.seconds, long, clips, ready, film().review[first]?.state], [right, right, 2, true, 'again'], 'and it asks them about the new one');

  // Only a voice says how long they really take. One that fits into the time that they have by now changes nothing, and nothing has to be drawn again.
  const voice = (long) => spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `sine=f=300:d=${long},volume=0.8`, '-f', 'wav', '-'], { maxBuffer: 1e8 }).stdout;
  await ok('POST', `/api/projects/${id}/shots/${first}/recording`, voice(6), 'audio/wav');
  assert.deepEqual([(await now())[0].seconds, (await now()).at(-1)], [right, true]);
  // Whoever says them with their own needs more time than there is, and then it is another scene.
  await ok('POST', `/api/projects/${id}/shots/${first}/recording`, voice(18), 'audio/wav');
  assert.ok(film().scenes[0].composite.seconds > right + 2, `${film().scenes[0].composite.seconds} seconds`);
  assert.equal((await now()).at(-1), false);
});
