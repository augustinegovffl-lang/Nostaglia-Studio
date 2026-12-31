// A page that is open while the same video is changed somewhere else: in the window of the Autopilot, in the AI Lab, by the work itself, or in a second window. Whatever is changed on the
// page is saved, and nothing else is, or a page would take back what it only hasn't heard of yet. Everybody in here is drawn by the tests themselves, and nothing is filmed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { noPage, openPage } from './in-page.js';
import { ownLibrary } from './own-library.js';

const { base, ok, add } = await ownLibrary(test);
const { nextOfStory } = await import('../public/composite/stories.js');
const { chooseVoice, linesOf, saysAgain, voiceBack } = await import('../src/autopilot/lines.js');
const { currentSpeech, setSpeech, speechKey } = await import('../src/media.js');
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

  // A page from before an update still sends all settings with every change. It may not have heard of the voice, so that one stays.
  await ok('PUT', `/api/projects/${id}`, { options: { ...getProject(id).options, voice: '', tune: 'none' } });
  assert.deepEqual([getProject(id).options.voice, getProject(id).options.tune, linesOf(getProject(id)).out], [voice, 'none', false]);
});

test('A film that has lost its voice in that way gets it back, and nothing that was said takes credits again', async () => {
  const id = await film('Betsy has lost her voice', { opening: 'Hm. Hello.' });
  const p = chooseVoice(getProject(id));
  const [first] = p.scenes;
  setSpeech(p, first.id, { file: 'said.wav', seconds: 1, key: speechKey(p, first), by: 'eleven' });
  const { voice } = p.options;
  const lost = (change = () => {}) => { const x = structuredClone(p); x.options.voice = ''; change(x); return [voiceBack(x), x.options.voice, currentSpeech(x, x.scenes[0])?.file ?? null]; };
  assert.deepEqual(lost(), [true, voice, 'said.wav']);
  assert.deepEqual(lost((x) => { x.scenes[0].narration = 'Hm. Good evening.'; }), [false, '', null], 'nobody has said these words yet');
  assert.deepEqual(lost((x) => { x.unsaid = 'left out'; }), [false, '', null], 'and whoever has left them out wanted it so');
});

test('What somebody chooses for a video is saved, also when the page is drawn anew before that', { skip: noPage }, async (t) => {
  const { id, options } = await ok('POST', '/api/projects', { idea: 'A boat on a quiet lake', options: { kind: 'memory' } });
  const page = await openPage(`${base}/#${id}`);
  t.after(() => page.close());
  await page.run(() => until(() => !document.querySelector('#project').hidden, 'The page of the video'));
  // Somebody gives it another name in a second window, and says who is in it.
  const { cast } = await ok('PUT', `/api/projects/${id}`, { title: 'A boat in the evening', cast: { fern: { hair: 'curly', grown: true } } });
  assert.deepEqual(Object.keys(cast), ['fern']);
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
  assert.deepEqual([getProject(id).title, getProject(id).cast], ['A boat in the evening', cast]);
});

test('The large picture comes as soon as the scene is there, also for somebody who asks for it while that is still being opened', { skip: noPage }, async (t) => {
  const { can, hill } = await add('can', 'hill');
  for (const title of ['The can is looked at closely', 'Something else is opened']) await ok('POST', '/api/composites', { title, uses: [{ profile: can }], background: { profile: hill }, seconds: 2 });
  const page = await openPage(`${base}/`);
  t.after(() => page.close());
  // Opens a video whose pictures take their time, asks for the large picture before they are there, does something else or nothing, and lets them come.
  const early = (title, open) => page.run(async (name, other) => {
    const told = [];
    window.alert = (text) => { told.push(text); };
    const { fetch } = window;
    let [come, asked] = [null, 0];
    const later = new Promise((r) => { come = r; });
    window.fetch = async (url, ...more) => { if (/\.(webp|png|jpe?g|glb)\b/.test(url)) { asked += 1; await later; } return fetch(url, ...more); };
    (await until(() => [...document.querySelectorAll('#project-list button')].find((b) => b.textContent.includes(name)), 'The video in the list')).click();
    const large = await until(() => document.querySelector('#title').value === name && [...document.querySelectorAll('.composer-left button')].find((b) => b.textContent === 'See it large'), 'The button beside the picture');
    await until(() => asked, 'That the scene is being opened');
    large.click();
    await new Promise((r) => { setTimeout(r, 300); });
    const before = [...told, document.querySelector('dialog.large-picture') ? 'a picture that nobody has drawn yet' : 'nothing yet'];
    if (other) (await until(() => document.querySelector(other), other)).click();
    come();
    window.fetch = fetch;
    const veil = document.querySelector('.composer-veil');
    await until(() => veil.hidden, 'The scene');
    const picture = other ? await new Promise((r) => { setTimeout(() => r(document.querySelector('dialog.large-picture img')), 1500); }) : await until(() => (told.length ? 'nothing' : document.querySelector('dialog.large-picture[open] img')), 'The large picture');
    if (told.length) return { before, told };
    await picture?.decode();
    const size = picture && [picture.naturalWidth, picture.naturalHeight];
    picture?.closest('dialog').close();
    return { before, told, size, open: [...document.querySelectorAll('dialog[open]')].map((x) => x.id) };
  }, title, open);
  assert.deepEqual(await early('The can is looked at closely', null), { before: ['nothing yet'], told: [], size: [1080, 1920], open: [] });
  assert.deepEqual(await early('Something else is opened', '#pilot-open'), { before: ['nothing yet'], told: [], size: null, open: ['pilot'] }, 'it doesn\'t come over a window that was opened meanwhile');
});
