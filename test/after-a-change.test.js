// A finished film stays as it is when somebody changes one of its scenes. Then its page has to say that the film above is the one from before, and what comes next is that
// scene, with the only bright button. And whatever somebody chooses as the place of a scene has to be something that can be one. Everybody in here is drawn by the tests.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sayYes } from './helpers.js';
import { noPage, openPage } from './in-page.js';
import { noBrowser, ownLibrary } from './own-library.js';

const { base, call, ok, add } = await ownLibrary(test);
const { getProject, saveProject } = await import('../src/storage.js');
const who = await add('can', 'hill', 'betsy');
// Makes the film of such a video. First the app shows its picture beside the original, and gets a yes for it.
async function film(id) {
  const make = async () => {
    await ok('POST', `/api/projects/${id}/runs`, { kind: 'video' });
    while ((await ok('GET', '/api/status')).runs.some((r) => r.projectId === id && ['queued', 'running'].includes(r.status))) await new Promise((r) => { setTimeout(r, 40); });
  };
  await make();
  if (await sayYes(id)) await make();
}

test('A film from before a change says so, and its button is not the bright one any more', { skip: noBrowser || noPage }, async (t) => {
  const { id } = await ok('POST', '/api/composites', { title: 'Only a can', uses: [{ profile: who.can }], seconds: 2 });
  await film(id);
  const page = await openPage(`${base}/#${id}`);
  t.after(() => page.close());
  const seen = await page.run(async () => {
    const save = () => [...document.querySelectorAll('#film a')].find((a) => a.textContent === 'Save to Downloads');
    const from = () => [...document.querySelectorAll('#film p')].find((p) => /"Update my video"/.test(p.textContent));
    // What is said about its scenes is about how they are now, so it doesn't stand beside a film from before.
    const now = () => [save().classList.contains('primary'), !!from()?.checkVisibility(), document.querySelector('#film').innerText.includes('Nobody has looked at its scenes')];
    await until(save, 'The film');
    const all = [now()];
    const tall = () => [...document.querySelectorAll('.composer label')].find((l) => l.textContent.startsWith('How tall it is'))?.querySelector('input[type=range]');
    const slider = await until(tall, 'How tall it is');
    const [was, other] = [slider.value, String((Number(slider.min) + Number(slider.max)) / 2)];
    // Changed, and then put back to what it was: the film shows the scene as it is again.
    let says = null;
    for (const v of [other, was]) {
      const one = tall();
      one.value = v;
      for (const what of ['input', 'change']) one.dispatchEvent(new Event(what, { bubbles: true }));
      await until(() => now()[1] === (v === other), `The film after ${v}`);
      all.push(now());
      says ??= from().textContent;
    }
    return { all, says };
  });
  assert.deepEqual(seen, { all: [[true, false, true], [false, true, false], [true, false, true]], says: 'You have changed something since then. "Update my video" brings it up to date.' });
});

test('In a film whose scenes each wait for a yes, the look at it scene by scene offers no second way to go on after a change', { skip: noBrowser || noPage }, async (t) => {
  const { id } = await ok('POST', '/api/composites', { title: 'A can in the grass', uses: [{ profile: who.can }], seconds: 2 });
  await film(id);
  const project = getProject(id);
  const [thing] = project.scenes[0].composite.things;
  project.direction = { id: 'stranded', driver: thing.asset, vehicle: null, fuel: null };
  thing.tall = 1.1;
  saveProject(project);
  const page = await openPage(`${base}/#${id}`);
  t.after(() => page.close());
  const seen = await page.run(async () => {
    await until(() => [...document.querySelectorAll('#film a')].some((a) => a.textContent === 'Save to Downloads'), 'The film');
    const bright = () => [...document.querySelectorAll('#film :is(button, a), #review :is(button, a)')].filter((b) => b.checkVisibility() && getComputedStyle(b).backgroundColor === 'rgb(212, 255, 0)').map((b) => b.textContent);
    const all = [document.querySelector('#film').innerText.includes('The new film comes here as soon as its scenes are joined'), bright()];
    await press('Check it scene by scene');
    const says = await until(() => [...document.querySelectorAll('p')].find((p) => p.checkVisibility() && /What comes next stands below/.test(p.textContent)), 'What comes next');
    return [...all, says.textContent, bright()];
  });
  assert.deepEqual(seen, [true, [], 'You changed something since, so this is the film from before. What comes next stands below.', []]);
});

test('Whatever somebody sets in a scene, only the next step of their film is bright', { skip: noBrowser || noPage }, async (t) => {
  const { id } = await ok('POST', '/api/composites', { title: 'Nobody there', background: { profile: who.hill }, seconds: 2 });
  // Which bright buttons somebody sees beside the picture, one part of the settings after the other unfolded.
  const look = async () => {
    const page = await openPage(`${base}/#${id}`);
    t.after(() => page.close());
    return page.run(async () => {
      const folds = () => [...document.querySelectorAll('.composer-parts details')];
      await until(() => folds().length, 'the settings');
      const all = [];
      for (const name of folds().map((d) => d.dataset.part)) {
        const part = () => folds().find((d) => d.dataset.part === name);
        part().querySelector('summary').click();
        await until(() => part().open, name);
        all.push(...[...document.querySelectorAll('.composer-right button')].filter((b) => b.checkVisibility() && getComputedStyle(b).backgroundColor === 'rgb(212, 255, 0)' && !b.closest('.composer-makes')).map((b) => b.textContent));
      }
      return [...new Set(all)];
    });
  };
  const free = await look();
  for (const name of ['Add a character or thing', 'Let the app find the light', 'Paint over what stands in front']) assert.ok(free.includes(name), `${name} is bright in a video without a plan: ${free}`);
  const project = getProject(id);
  project.direction = { id: 'stranded', driver: null, vehicle: null, fuel: null };
  saveProject(project);
  assert.deepEqual(await look(), []);
});

test('A 3D figure can stand in a place, but it can\'t be one', { skip: noBrowser || noPage }, async (t) => {
  const { id } = await ok('POST', '/api/composites', { title: 'On the hill', uses: [{ profile: who.can }], background: { profile: who.hill }, seconds: 2 });
  const scene = getProject(id).scenes[0];
  const place = scene.composite.background.asset;
  const refused = [await call('POST', `/api/projects/${id}/composite/background`, { scene: scene.id, profile: who.betsy }), await call('POST', '/api/composites', { title: 'In a cart', uses: [{ profile: who.can }], background: { profile: who.betsy } })];
  for (const { status, body } of refused) assert.deepEqual([status, /"Betsy" is a 3D figure\. It can stand in a place, but a place needs a picture or a film\./.test(body.error)], [400, true]);
  assert.equal(getProject(id).scenes[0].composite.background.asset, place, 'the scene keeps the place that it has');
  // And the window doesn't offer it in the first place.
  const page = await openPage(`${base}/#${id}`);
  t.after(() => page.close());
  const seen = await page.run(async () => {
    (await until(() => [...document.querySelectorAll('.composer .who')].find((b) => /Background/.test(b.textContent)), 'The place that it has')).click();
    const box = await until(() => [...document.querySelectorAll('dialog[open]')].find((d) => /Where does it happen/.test(d.textContent)), 'The window for the place');
    const offers = (name) => [...box.querySelectorAll('.shelf-card')].filter((c) => c.textContent.includes(name)).map((c) => [...c.querySelectorAll('button')].some((b) => b.textContent === 'Use this place'));
    const all = [await until(() => { const now = offers('Hill'); return now.length && now; }, 'The hill')];
    await press('Vehicles', { inside: 'dialog[open]', begins: true });
    all.push(await until(() => { const now = offers('Betsy'); return now.length && now; }, 'The cart'));
    [...box.querySelectorAll('.shelf-card')].find((c) => c.textContent.includes('Betsy')).querySelector('.shelf-open').click();
    all.push((await until(() => [...box.querySelectorAll('p.hint')].find((p) => /3D figure/.test(p.textContent)), 'Why not')).textContent);
    return all;
  });
  assert.deepEqual(seen, [[true], [false], 'This is a 3D figure. It can stand in a place, but a place needs a picture or a film.']);
});
