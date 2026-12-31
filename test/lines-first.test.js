// What somebody says in their film is asked for once, before its scenes are made, see public/lines-first.js. Whoever only follows the bright buttons would never come by the box for it on
// the page of the film, and a line that is written later has scenes made again that they have said yes to. Everybody in here is drawn by the tests themselves, and nothing is filmed.
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { noPage, openPage } from './in-page.js';
import { ownLibrary } from './own-library.js';

const { base, ok, add } = await ownLibrary(test);
const { linesIn, nextOfStory } = await import('../public/composite/stories.js');
const { lookKey } = await import('../src/approval/look.js');
const { describeFilm } = await import('../src/autopilot/directed.js');
const { goingOn } = await import('../src/autopilot/going-on.js');
const { keepClip } = await import('../src/composite/film.js');
const { say } = await import('../src/review.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { dataDir, getProject, saveProject, writeJson } = await import('../src/storage.js');

const MOMENTS = ['opening', 'walk', 'take', 'pour'];
const LINES = ['Hm. Hello.', 'What a cold wind.', 'Is the lamp on? Look there.', 'I... I like it here.'];

// A film with a yes to its opening. Its first two scenes were made before the app drew the ground better, and nobody has written a word.
async function film(title, { yes = 1 } = {}) {
  const who = await add('betsy', 'can');
  const { id } = await ok('POST', '/api/composites', { title, meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } });
  writeJson(path.join(dataDir(), 'motion-test', 'roadside.json'), { saved: { id: 'd', way: 'manual' } });
  const p = getProject(id);
  p.scenes.push(...sanitizeScenes([nextOfStory(p)]));
  const [first] = p.scenes;
  p.approval = { looks: { [first.id]: { key: lookKey(p, first), eyes: first.composite.things.map((t) => t.id), said: 'yes', pictures: [] } } };
  for (const [i, s] of p.scenes.entries()) { keepClip(p, s, { file: `${s.id}.mp4`, seconds: s.composite.seconds }, new Set()); if (i < yes) say(p, s, { state: 'kept' }); }
  for (const m of Object.values(p.media)) for (const c of m.clips) delete c.ground;
  saveProject(p);
  return id;
}

test('Pasted lines are found with numbers, with quotes, and between everything else that somebody has written about their film', () => {
  const moments = [{ key: 'opening' }, { key: 'walk' }, { key: 'take', two: true }, { key: 'pour' }];
  const five = ['Hm. Hello.', 'What a cold wind.', 'Is the lamp on?', 'Look there.', 'I... I like it here.'];
  const finds = (text) => linesIn(text, moments);
  assert.deepEqual(finds(five.join('\n')), LINES);
  assert.deepEqual(finds(five.map((l, i) => `${i + 1}. ${l}`).join('\n\n')), LINES);
  assert.deepEqual(finds(five.map((l) => `“${l}”`).join('\n')), LINES);
  assert.deepEqual(finds(five.map((l) => `Words: "${l}"`).join('\n')), LINES, 'nobody says what a line is called');
  assert.deepEqual(finds(`SCENE 1\n\nIt begins in the car.\n\nWords: "${five[0]}"\n\nSCENE 2\n\nThe door.\n\n- Steps\n- Wind\n\nWords: "${five[1]}"\n\n"${five[2]}"\n\nThen the head turns.\n\n"${five[3]}"\n\nVery quietly:\n\n"${five[4]}"\n\nThe end.`), LINES);
  assert.deepEqual(finds(`${five[0]}\nWhat a "cold" wind.`), [five[0], 'What a "cold" wind.'], 'a word in quotes is no line of its own');
  assert.equal(finds(five[0]), null, 'one line stays where it was pasted');
  assert.equal(finds('A text\nthat has\nnothing\nto do\nwith\ntheir\nlines'), null);
});

test('Nobody is asked for their lines who has written one, has said that nobody speaks, or has finished their film', async () => {
  const id = await film('A can for Betsy');
  const asks = (change = () => {}) => { const p = getProject(id); change(p); return describeFilm(p).asksWords; };
  assert.deepEqual(asks().map((m) => m.key), MOMENTS);
  assert.deepEqual(asks()[0], { key: 'opening', when: 'In your car, when you see who is over there' });
  assert.deepEqual([goingOn().to, goingOn().asksWords], ['better', asks()], 'the button on the first page knows it');
  assert.equal(asks((p) => { p.scenes[0].narration = 'Hm. Hello.'; }), null);
  assert.equal(asks((p) => { p.media[p.scenes[0].id].recording = { file: 'own.wav' }; }), null, 'or has recorded one');
  assert.equal(asks((p) => { delete p.approval; delete p.review; }), null, 'before the yes to the opening there is nothing to say yet');
  assert.equal(asks((p) => { for (const s of p.scenes) say(p, s, { state: 'kept' }); p.exports = [{ file: 'film.mp4', film: true, preview: false, scenes: p.scenes.map((s) => `${s.id}.mp4`).join(' ') }]; }), null, 'a finished film stays as it is');
  await ok('PUT', `/api/projects/${id}`, { words: Object.fromEntries(MOMENTS.map((key) => [key, ''])) });
  assert.deepEqual([asks(), goingOn().asksWords, getProject(id).scenes.map((s) => s.narration ?? '')], [null, null, ['', '']]);
});

test('The button that has scenes made asks for the lines first, all of them can be pasted at once, and closing it makes nothing', { skip: noPage }, async (t) => {
  const id = await film('Betsy needs a can');
  const page = await openPage(`${base}/`);
  t.after(() => page.close());
  await page.size(746, 800);
  const seen = await page.run(async (pasted) => {
    // What the page asks the app to do. The scenes themselves are not made in here.
    const [real, sent] = [globalThis.fetch, []];
    globalThis.fetch = async (url, more = {}) => {
      if (more.method === 'PUT' || more.method === 'POST') sent.push([more.method, String(url).replace(/^.*\/api\//, '').replace(/projects\/.*/, 'projects'), JSON.parse(more.body)]);
      return /autopilot\/film/.test(url) ? real('/api/autopilot') : real(url, more);
    };
    const strip = () => press('Make scenes 1 and 2 once more', { inside: '#going' });
    const box = () => document.querySelector('dialog.lines-first[open]');
    const bright = () => [...box().querySelectorAll('.primary')].map((b) => [b.textContent, !b.disabled]);
    const quiet = () => [...box().querySelectorAll('.quiet')].map((b) => b.textContent);
    await strip();
    await until(box, 'The question for the lines');
    const labels = [...box().querySelectorAll('label')].map((l) => l.firstChild.textContent);
    const edge = box().getBoundingClientRect();
    const out = [...box().querySelectorAll('*')].filter((x) => { const r = x.getBoundingClientRect(); return r.right > edge.right + 1 || r.bottom > Math.min(innerHeight, edge.bottom) + 1; }).length;
    const [empty, there, beside] = [bright(), document.activeElement === box().querySelector('textarea'), quiet()];
    await press('Close', { inside: 'dialog.lines-first' });
    await until(() => !document.querySelector('dialog.lines-first'), 'It never went away');
    const closed = [sent.length, document.querySelector('#pilot').open];
    await strip();
    const field = (await until(box, 'The question once more')).querySelector('textarea');
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', pasted);
    field.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    const [fields, ready] = [[...box().querySelectorAll('textarea')].map((f) => f.value), bright()];
    await press('Go on with these lines', { inside: 'dialog.lines-first' });
    await until(() => document.querySelector('#pilot').open, 'The window that shows how far it is');
    return { labels, out, empty, there, beside, closed, fields, ready, sent, left: document.querySelectorAll('dialog.lines-first').length };
  }, `1. "${LINES[0]}"\n2. "${LINES[1]}"\n3. "Is the lamp on?"\n4. "Look there."\n5. "${LINES[3]}"`);
  const words = Object.fromEntries(MOMENTS.map((key, i) => [key, LINES[i]]));
  assert.deepEqual(seen, {
    labels: ['In your car, when you see who is over there', 'On your way over', 'When you see what is missing, and what stands in the grass', 'While it runs into the tank'],
    out: 0, empty: [['Go on with these lines', false]], there: true, beside: ['Close', 'Nobody speaks in it'], closed: [0, false], fields: LINES, ready: [['Go on with these lines', true]],
    sent: [['PUT', 'projects', { words }], ['POST', 'autopilot/film', { better: true, of: id }]], left: 0,
  });
  assert.deepEqual([getProject(id).direction.words, getProject(id).scenes.map((s) => s.narration ?? '')], [words, [LINES[0], '']]);
});

test('Whoever has written their lines on the page of the film a moment ago is not asked for them, and none of them is lost', { skip: noPage }, async (t) => {
  const id = await film('Betsy hears a voice');
  const page = await openPage(`${base}/`);
  t.after(() => page.close());
  const seen = await page.run(async (project, words) => {
    const [real, sent] = [globalThis.fetch, []];
    globalThis.fetch = async (url, more = {}) => { if (!/autopilot\/film/.test(url)) return real(url, more); sent.push(JSON.parse(more.body)); return real('/api/autopilot'); };
    // The button still stands there as it was drawn before that. And whoever presses it twice has pressed it once.
    const again = await until(() => [...document.querySelectorAll('#going button')].find((b) => b.textContent === 'Make scenes 1 and 2 once more'), 'The strip on the first page');
    await real(`/api/projects/${project}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ words }) });
    again.click();
    again.click();
    await until(() => document.querySelector('#pilot').open || document.querySelector('dialog.lines-first'), 'Anything at all');
    return { asked: !!document.querySelector('dialog.lines-first'), sent };
  }, id, { opening: LINES[0] });
  assert.deepEqual(seen, { asked: false, sent: [{ better: true, of: id }] });
  assert.equal(getProject(id).scenes[0].narration, LINES[0]);
});

test('Before the next scene is made they are asked too, and whoever says that nobody speaks is never asked again', { skip: noPage }, async (t) => {
  const id = await film('Betsy waits', { yes: 2 });
  const p = getProject(id);
  for (const m of Object.values(p.media)) for (const c of m.clips) c.ground = 2;
  saveProject(p);
  assert.equal(describeFilm(getProject(id)).comes?.name, 'Walking over');
  const page = await openPage(`${base}/`);
  t.after(() => page.close());
  const seen = await page.run(async () => {
    // Two questions about finished scenes: after a yes to the first one the next one is looked at, after a yes to the other one the next one is made.
    const [real, sent] = [globalThis.fetch, []];
    let then = { n: 2, look: true };
    globalThis.fetch = async (url, more = {}) => {
      if (/autopilot\/jobs/.test(url)) { sent.push(JSON.parse(more.body)); return real('/api/autopilot'); }
      const answer = await real(url, more);
      if (!/\/api\/autopilot$/.test(url)) return answer;
      const asks = { step: 'scene-ok', scene: 's1', n: 1, name: 'The opening', url: '/files/none/media/none.mp4', given: [], rows: [], then, text: 'Scene 1 is made.' };
      const job = { id: 'j1', kind: 'scene', state: 'asking', title: 'Scene 1 of a film', steps: [], asks };
      return new Response(JSON.stringify({ ...await answer.json(), jobs: then ? [job] : [], needs: then ? [{ what: 'answer', job: 'j1', title: job.title, text: asks.text }] : [] }), { headers: { 'content-type': 'application/json' } });
    };
    const asked = () => !!document.querySelector('dialog.lines-first[open]');
    const open = async () => { document.querySelector('#pilot-open').click(); await until(() => document.querySelector('#pilot').open); };
    await open();
    await press('Keep it, and look at scene 2', { inside: '#pilot' });
    await until(() => sent.length, 'The yes to the first one');
    const all = [asked()];
    document.querySelector('#pilot').close();
    then = { n: 3, name: 'Walking over' };
    await open();
    await press('Keep it, and make the next one: Walking over', { inside: '#pilot' });
    await until(asked, 'The question for the lines');
    all.push(sent.length);
    await press('Close', { inside: 'dialog.lines-first' });
    // The same with the button of the film itself.
    then = null;
    document.querySelector('#pilot').close();
    await open();
    await press('Next scene: Walking over', { inside: '#pilot' });
    await until(asked, 'The question for the lines, once more');
    await press('Nobody speaks in it', { inside: 'dialog.lines-first' });
    await until(() => !document.querySelector('#pilot').open, 'The page of the scene that was put together');
    return { all, sent };
  });
  assert.deepEqual(seen, { all: [false, 1], sent: [{ what: 'answer', yes: true, words: '', pick: 'next' }] });
  const now = getProject(id);
  assert.deepEqual([now.direction.words, now.scenes.map((s) => s.title), describeFilm(now).asksWords], [Object.fromEntries(MOMENTS.map((key) => [key, ''])), ['The opening', 'Getting out', 'Walking over'], null]);

  // They can still write a line on the page of the film. A scene that is made already stays as it is until a voice says it, and one that isn't gets the time for it.
  const long = now.scenes.map((s) => s.composite.seconds);
  await ok('PUT', `/api/projects/${id}`, { words: { opening: 'Hm. Is that a lamp over there, on top of the hill?', walk: 'What a cold wind there is up here tonight, and how dark it is.' } });
  const later = getProject(id);
  assert.deepEqual(later.scenes.map((s) => s.narration ?? ''), ['Hm. Is that a lamp over there, on top of the hill?', '', 'What a cold wind there is up here tonight, and how dark it is.']);
  assert.deepEqual(later.scenes.map((s, i) => Math.sign(s.composite.seconds - long[i])), [0, 0, 1]);
});
