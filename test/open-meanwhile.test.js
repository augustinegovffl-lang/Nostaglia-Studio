// A page that is open while the same video is changed somewhere else: in the window of the Autopilot, in the AI Lab, by the work itself, or in a second window. Whatever is changed on the
// page is saved, and nothing else is, or a page would take back what it only hasn't heard of yet. Everybody in here is drawn by the tests themselves, and nothing is filmed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { noPage, openPage } from './in-page.js';
import { ownLibrary } from './own-library.js';

const { base, ok, add } = await ownLibrary(test);
const { nextOfStory } = await import('../public/composite/stories.js');
const { chooseVoice, linesOf, saysAgain } = await import('../src/autopilot/lines.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { getProject, saveProject } = await import('../src/storage.js');
const { voiceFor } = await import('../src/voices.js');

let who = null;
async function film(title, words) {
  who ??= await add('betsy', 'can');
  const { id } = await ok('POST', '/api/composites', { title, meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } });
  const p = getProject(id);
  p.scenes.push(...sanitizeScenes([nextOfStory(p)]));
  saveProject(p);
  await ok('PUT', `/api/projects/${id}`, { words });
  return id;
}

test('A page that was open while a voice was chosen for a film doesn\'t take it out again with the next change on it', { skip: noPage }, async (t) => {
  const id = await film('Betsy hears a voice', { opening: 'Hm. Hello.' });
  const voice = voiceFor('gaming');
  assert.deepEqual([getProject(id).options.voice, getProject(id).options.tune], ['', 'none']);
  const page = await openPage(`${base}/`);
  t.after(() => page.close());
  await page.run(async (title) => {
    (await until(() => [...document.querySelectorAll('#project-list button')].find((b) => b.textContent.includes(title)), 'The film in the list')).click();
    await until(() => document.querySelector('#title').value === title && !document.querySelector('#project').hidden, 'The page of the film');
  }, 'Betsy hears a voice');

  // Sean is chosen in the window of the Autopilot, and somebody chooses the piano in a second window. This page hears of neither.
  chooseVoice(getProject(id));
  await ok('PUT', `/api/projects/${id}`, { options: { tune: 'piano' } });
  const change = (title, captions) => page.run(async (name, on) => {
    const [field, box, said] = ['#title', '#captions', '#save-state'].map((x) => document.querySelector(x));
    field.value = name;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    box.checked = on;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    await until(() => said.textContent === 'Saving', 'That it is being saved');
    await until(() => said.textContent === 'Saved', 'That it is saved');
    return ['#voice', '#tune'].map((x) => document.querySelector(x).value);
  }, title, captions);
  const shown = await change('Betsy hears Sean', true);
  const now = getProject(id);
  assert.deepEqual([now.title, now.options.captions, now.options.voice, now.options.tune], ['Betsy hears Sean', true, voice, 'piano']);
  assert.deepEqual(shown, [voice, 'piano'], 'and the page shows what it has heard of now');

  // Whoever chooses there that nobody speaks has left the words out, as with the button for it, and gets them back in the same way.
  assert.equal(linesOf(getProject(id)).out, false);
  await page.run(async () => {
    const [field, said] = ['#voice', '#save-state'].map((x) => document.querySelector(x));
    field.value = '';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await until(() => said.textContent === 'Saving', 'That it is being saved');
    await until(() => said.textContent === 'Saved', 'That it is saved');
  });
  assert.deepEqual([getProject(id).options.voice, getProject(id).unsaidBy, linesOf(getProject(id)).out, linesOf(getProject(id)).open], ['', voice, true, []]);
  await change('Betsy is quiet', false);
  assert.deepEqual([getProject(id).options.voice, linesOf(getProject(id)).out], ['', true], 'another change leaves it at that');
  saysAgain(getProject(id)); // "Put my words into it" in the window of the Autopilot
  assert.deepEqual([getProject(id).options.voice, linesOf(getProject(id)).out, linesOf(getProject(id)).open], [voice, false, [1]]);
  assert.deepEqual(await change('Betsy talks again', false), [voice, 'piano']);
  assert.equal(getProject(id).options.voice, voice);
});

test('What somebody chooses for a video is saved, also when the page is drawn anew before that', { skip: noPage }, async (t) => {
  const { id, options } = await ok('POST', '/api/projects', { idea: 'A boat on a quiet lake', options: { kind: 'memory' } });
  const page = await openPage(`${base}/#${id}`);
  t.after(() => page.close());
  const [year, look] = await page.run(async () => {
    const field = await until(() => { const x = document.querySelector('#look'); return !document.querySelector('#project').hidden && x.options.length > 1 && x; }, 'The page of the video');
    const [when, said] = [document.querySelector('#year'), document.querySelector('#save-state')];
    when.value = '1992';
    when.dispatchEvent(new Event('change', { bubbles: true }));
    field.value = [...field.options].map((o) => o.value).find((v) => v !== field.value);
    for (const what of ['input', 'change']) field.dispatchEvent(new Event(what, { bubbles: true })); // another look has other settings under the shots, so all of it is drawn anew
    await until(() => said.textContent === 'Saving', 'That it is being saved');
    await until(() => said.textContent === 'Saved', 'That it is saved');
    return [when.value, field.value];
  });
  assert.notEqual(look, options.look);
  assert.deepEqual([getProject(id).options.look, getProject(id).options.year, year], [look, 1992, '1992']);
});
