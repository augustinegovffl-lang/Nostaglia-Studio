// What becomes of the question about a scene of the film when somebody does something else than answering it: changes the scene on the page of the film, has it made again there, says yes to
// it there, or takes it out. The Autopilot never asks about a version that isn't there any more, see answeredElsewhere() in src/autopilot/directed.js. Everybody in here is drawn by the
// tests themselves, and nothing is filmed: the clips are only names.
import assert from 'node:assert/strict';
import path from 'node:path';
import test, { mock } from 'node:test';
import { ownLibrary } from './own-library.js';

const { ok, add } = await ownLibrary(test);
const { nextOfStory } = await import('../public/composite/stories.js');
const { lookKey } = await import('../src/approval/look.js');
const { add: write, all, edit, one } = await import('../src/autopilot/db.js');
const { askingOf, describeFilm, wishOf } = await import('../src/autopilot/directed.js');
const { addJob, quiet, stopEverything } = await import('../src/autopilot/engine.js');
const { goingOn } = await import('../src/autopilot/going-on.js');
const { describeAutopilot, inShort } = await import('../src/autopilot/index.js');
const { GROUND, keepClip } = await import('../src/composite/film.js');
const { filesIn } = await import('../src/composite/made.js');
const { currentClip } = await import('../src/media.js');
const { say } = await import('../src/review.js');
const { sanitizeScenes } = await import('../src/storyboard.js');
const { dataDir, getProject, saveProject, writeJson } = await import('../src/storage.js');

// Without real files the scenes can't be laid next to each other. The app says so in its log and goes on.
test.before(() => mock.method(console, 'error', () => {}));
test.after(() => mock.restoreAll());

let clips = 0;
let who = null;
const jobOf = (id) => one("SELECT * FROM jobs WHERE kind = 'scene' AND project = ? ORDER BY made DESC, rowid DESC", id);
const seenBy = (job) => one("SELECT gave FROM steps WHERE job = ? AND name = 'look'", job.id)?.gave?.file ?? null;
// A film of two scenes. The first one has a yes, and the Autopilot asks about the second one.
async function film(title, { asks = true } = {}) {
  who ??= await add('betsy', 'can');
  const { id } = await ok('POST', '/api/composites', { title, meeting: { vehicle: { profile: who.betsy }, fuel: { profile: who.can } } });
  writeJson(path.join(dataDir(), 'motion-test', 'roadside.json'), { saved: { id: 'd', way: 'manual' } });
  const make = (n) => { const p = getProject(id); keepClip(p, p.scenes[n], { file: `clip-${clips += 1}.mp4`, seconds: p.scenes[n].composite.seconds, ground: GROUND, beside: { rows: [] } }, new Set()); saveProject(p); return `clip-${clips}.mp4`; };
  const p = getProject(id);
  p.scenes.push(...sanitizeScenes([nextOfStory(p)]));
  const [first, second] = p.scenes;
  p.approval = { looks: { [first.id]: { key: lookKey(p, first), eyes: first.composite.things.map((t) => t.id), said: 'yes', pictures: [] } } };
  p.direction.words = { opening: '' };
  saveProject(p);
  const files = [make(0), make(1)];
  const yes = getProject(id);
  say(yes, yes.scenes[0], { state: 'kept' });
  saveProject(yes);
  // The page asks where the film stands every few seconds, and whatever follows out of that is done meanwhile.
  const now = async () => { await quiet(); for (let i = 0; i < 3; i += 1) { goingOn(); await new Promise((r) => { setTimeout(r, 30); }); await quiet(); } return { job: jobOf(id), strip: goingOn(), at: describeFilm(getProject(id)).scenes[1] }; };
  // On the page of the film somebody opens the door later, or has the scene made, or says yes to it.
  const change = (later) => { const s = structuredClone(getProject(id).scenes[1]); s.composite.you.does[0].seconds = 1 + later; return ok('PUT', `/api/projects/${id}`, { part: true, scenes: [{ id: first.id }, { id: s.id, composite: s.composite }], knows: [first.id, s.id] }); };
  const keep = () => ok('POST', `/api/projects/${id}/review`, { sceneId: second.id, state: 'kept' });
  const answer = (more) => ok('PUT', `/api/autopilot/jobs/${jobOf(id).id}`, { what: 'answer', ...more });
  if (asks) {
    await change(0);
    files[1] = make(1);
    await ok('POST', '/api/autopilot/film', { scene: second.id });
    const { job, strip } = await now();
    assert.deepEqual([job.state, job.step, seenBy(job), strip.button, askingOf(getProject(id))], ['asking', 'scene-ok', files[1], 'Look at it', second.id]);
  }
  return { id, first: first.id, second: second.id, files, make: () => make(1), now, change, keep, answer };
}
const CHANGED = /^Scene 2, "Getting out", was changed, so it is made again\.$/;

test('Whoever changes a scene that waits for their yes reads that it was changed, and is asked once about the new one', async () => {
  const { id, second, make, now, change, answer } = await film('Betsy at the door');
  const { waits } = inShort();
  await change(0.4);
  assert.equal(inShort().waits, waits - 1, 'also on the page of the film, where nobody asks how far it is');
  let { job, strip, at } = await now();
  assert.deepEqual([job.state, job.step, job.note], ['paused', 'film', 'You changed it while it waited for your yes. When it goes on, it is drawn again first.']);
  assert.match(strip.says, CHANGED);
  assert.deepEqual([strip.button, strip.to, strip.scene, at.state, at.sent, askingOf(getProject(id))], ['Go on with it', 'film', second, 'changed', null, null]);
  // They have it made there. The Autopilot lays that one next to their pictures by itself, and then it is the one that they are asked about.
  const file = make();
  ({ job, strip } = await now());
  assert.deepEqual([job.state, job.step, seenBy(job), strip.button, strip.to], ['asking', 'scene-ok', file, 'Look at it', 'pilot']);
  assert.match(job.note, /^Scene 2 is made again\. (?!Last time)/);
  await answer({ yes: true });
  ({ job, strip, at } = await now());
  assert.deepEqual([job.state, job.result, at.state], ['done', { scene: second, n: 2 }, 'kept'], 'one yes is enough');
  assert.match(strip.says, /^You said yes to scene 2\./);
});

test('A change that is taken back brings the same question back', async () => {
  const { files, now, change } = await film('Betsy at the gate');
  await change(0.4);
  assert.equal((await now()).job.state, 'paused');
  await change(0);
  const { job } = await now();
  assert.deepEqual([job.state, seenBy(job)], ['asking', files[1]]);
});

test('After a no a scene waits for exactly as long as it is the one that they saw', async () => {
  const { id, second, make, now, change, keep, answer } = await film('Betsy in the wind');
  await answer({ yes: false, words: 'Look a little longer first' });
  let { job, strip, at } = await now();
  assert.deepEqual([job.state, job.step, at.sent, wishOf(getProject(id))], ['paused', 'film', 'Look a little longer first', { scene: second, text: 'Look a little longer first' }]);
  assert.match(strip.says, /waits for what you want to change: "Look a little longer first"\.$/);
  await change(0.4);
  ({ job, strip } = await now());
  assert.equal(job.state, 'paused', 'it isn\'t made with every change');
  assert.match(strip.says, CHANGED);
  // As soon as another one is there, nothing says any more that it waits for them to change it.
  const file = make();
  at = describeFilm(getProject(id)).scenes[1];
  assert.deepEqual([at.state, at.sent, wishOf(getProject(id))], ['look', null, null]);
  ({ job, strip } = await now());
  assert.deepEqual([job.state, seenBy(job), strip.button], ['asking', file, 'Look at it']);
  assert.match(job.note, /Last time you said: "Look a little longer first"\./, 'and the question tells what they wanted');
  // The same once more, and this time they say yes on the page of the film.
  await answer({ yes: false, words: 'And a little more' });
  assert.equal((await now()).at.sent, 'And a little more');
  await change(0.8);
  make();
  await keep();
  ({ job, strip } = await now());
  assert.deepEqual([job.state, job.result], ['done', { scene: second, n: 2 }]);
  assert.match(strip.says, /^You said yes to scene 2\./);
});

test('A yes on the page of the film ends the question, also when it was for another version than the one in the question', async () => {
  const { second, make, now, change, keep } = await film('Betsy by the road');
  await change(0.4);
  make();
  await keep();
  const { job, at, strip } = await now();
  assert.deepEqual([job.state, job.result, at.state], ['done', { scene: second, n: 2 }, 'kept']);
  assert.match(strip.says, /^You said yes to scene 2\./);
});

test('What went wrong with a scene is over once it is made on its page, but not by a yes from before', async () => {
  const { id, second, files, make, now, change, keep } = await film('Betsy has a flat tyre', { asks: false });
  const failed = () => { const job = addJob({ kind: 'scene', title: 'Scene 2', project: id, wants: { scene: second } }); write('steps', { job, name: 'film', state: 'failed', tries: 3, error: 'No room' }); edit('jobs', job, { state: 'failed', step: 'film', error: 'No room', ended: new Date().toISOString() }); return job; };
  const soon = () => new Promise((r) => { setTimeout(r, 20); });
  // They had said yes to it, wanted it better, and that didn't work.
  await keep();
  await soon();
  const job = failed();
  assert.deepEqual([(await now()).job.state, (await now()).at.state], ['failed', 'kept'], 'the yes was for the one from before');
  await soon();
  await keep();
  assert.equal((await now()).job.state, 'done', 'now they have looked at it once more, and it is right as it is');
  // Another one was never made here, and then they had it made on its page.
  await change(0.4);
  const next = failed();
  assert.equal((await now()).job.state, 'failed');
  const file = make();
  const { job: asked } = await now();
  assert.deepEqual([asked.id, asked.state, asked.error, seenBy(asked)], [next, 'asking', null, file]);
  assert.ok(job !== next && file !== files[1]);
});

test('Whether a finished film is any good is only asked for as long as it is finished', async () => {
  const { id, second, now, keep } = await film('Betsy says goodbye', { asks: false });
  await keep();
  const p = getProject(id);
  p.exports = [{ file: 'film.mp4', film: true, preview: false, scenes: p.scenes.map((s) => currentClip(p, s).file).join(' '), createdAt: new Date().toISOString() }];
  saveProject(p);
  const job = addJob({ kind: 'joined', title: p.title, project: id, wants: {} });
  edit('jobs', job, { state: 'done', step: null, ended: new Date().toISOString(), result: {} });
  const asked = async () => (await describeAutopilot()).needs.filter((x) => x.project === id).map((x) => x.what);
  assert.deepEqual([await asked(), (await now()).strip.says], [['judge'], 'Your film is finished.']);
  await ok('PUT', `/api/projects/${id}`, { part: true, scenes: [{ id: second, narration: 'Goodbye, then.' }] });
  assert.deepEqual([await asked(), describeFilm(getProject(id)).whole], [[], false], 'they have written another line, and that needs a voice first');
});

test('The app still looks at a finished film, and they change something in it: that comes first, and nobody looks at the old one any more', async () => {
  const { id, second, now, make, change, keep } = await film('Betsy waits for nobody', { asks: false });
  await keep();
  const card = () => { const { whole, joins, next } = describeFilm(getProject(id)); return [whole, joins?.state ?? null, next && [next.does, next.scene]]; };
  // Every scene has a yes, they are joined, and the piece of work that has joined them waits long before it looks at the film, because an AI model needs more room than there is.
  const joinedAs = (file) => {
    const p = getProject(id);
    p.exports = [{ file, film: true, preview: false, scenes: filesIn(p), createdAt: new Date().toISOString() }];
    const job = addJob({ kind: 'joined', title: p.title, project: id, wants: {} });
    edit('jobs', job, { step: 'film', later: '2999-01-01T00:00:00.000Z' });
    assert.deepEqual(card().slice(0, 2), [true, 'waiting'], 'until the scenes are joined it says so');
    saveProject(p);
    for (const name of ['whole', 'film', 'joined']) write('steps', { job, name, state: 'done', gave: name === 'joined' ? { file } : {} });
    edit('jobs', job, { step: 'joined' });
    assert.deepEqual(card(), [true, null, null], 'and then the film is there, however long nobody has looked at it yet');
    return { job, state: () => one('SELECT state FROM jobs WHERE id = ?', job).state };
  };
  const first = joinedAs('film-1.mp4');
  await change(0.4);
  assert.deepEqual(card(), [false, null, ['make', second]], 'the card of the film doesn\'t say that it is being joined');
  // Its turn comes while no page is open.
  edit('jobs', first.job, { later: null });
  addJob({ kind: 'joined', title: 'Another one', project: 'nowhere', wants: {} }); // wakes the engine up
  for (let i = 0; i < 100 && first.state() !== 'done'; i += 1) await new Promise((r) => { setTimeout(r, 20); });
  assert.deepEqual([first.state(), all('SELECT name, gave FROM steps WHERE job = ? AND name IN (\'inspect\', \'finish\') ORDER BY name', first.job).map((s) => [s.name, s.gave])], ['done', [['finish', { left: true }], ['inspect', { left: true }]]]);
  assert.match((await now()).strip.says, CHANGED);

  // The next film, with a page open: its look waits for its turn as long as it is the film as it is now, and not a moment longer.
  make();
  await keep();
  const next = joinedAs('film-2.mp4');
  await now();
  assert.equal(next.state(), 'waiting');
  await change(0.2);
  await now();
  assert.equal(next.state(), 'done');

  // And the same scenes joined once more, for new sounds in them: the film from before needs no look any more, and the new one has its own.
  make();
  await keep();
  const [before, after] = [joinedAs('film-3.mp4'), joinedAs('film-4.mp4')];
  await now();
  assert.deepEqual([before.state(), after.state()], ['done', 'waiting']);
});

test('What has stopped doesn\'t stand in the way once something else comes first, or once it is done in another way', async () => {
  const { id, second, now, change, keep } = await film('Betsy and the wind', { asks: false });
  const stopped = (kind, step) => { const job = addJob({ kind, title: 'Betsy', project: id, wants: {} }); edit('jobs', job, { state: 'failed', step, error: 'No room', ended: new Date().toISOString() }); return () => one('SELECT state FROM jobs WHERE id = ?', job).state; };
  // Every scene has a yes, and joining them didn't work.
  await keep();
  const joined = stopped('joined', 'film');
  assert.deepEqual([(await now()).strip.says, joined()], ['Every scene has your yes. Joining them to one film has stopped.', 'failed']);
  await change(0.4);
  assert.match((await now()).strip.says, CHANGED);
  assert.equal(joined(), 'stopped');
  // The same when the app could not look at a film that is another one since then.
  const seen = stopped('joined', 'inspect');
  await now();
  assert.equal(seen(), 'done', 'it was joined, and there is nothing left to look at');
  // A line that no voice could say yet, and then they record it themselves.
  await ok('PUT', `/api/projects/${id}`, { part: true, scenes: [{ id: second, narration: 'Here we are.' }] });
  const said = stopped('lines', 'speak');
  await now();
  assert.equal(said(), 'failed');
  const p = getProject(id);
  p.media[second].recording = { file: 'own.wav' };
  saveProject(p);
  await now();
  assert.equal(said(), 'stopped');
});

test('A scene that they take out of the film takes its question with it', async () => {
  const { id, first, second, now } = await film('Betsy alone');
  const { waits } = inShort();
  await ok('PUT', `/api/projects/${id}`, { part: true, scenes: [{ id: first }], knows: [first, second] });
  assert.deepEqual([getProject(id).scenes.length, inShort().waits], [1, waits - 1]);
  const { job, strip } = await now();
  assert.equal(job.state, 'stopped');
  assert.match(strip.says, /^You said yes to scene 1\./);
});

test('After an emergency stop nothing goes on by itself, and the first page still says how the scene stands', async () => {
  const { second, make, now, change } = await film('Betsy stands still');
  await change(0.4);
  await now();
  await stopEverything();
  make();
  const { job, strip, at } = await now();
  assert.deepEqual([job.state, at.state, at.sent, strip.button, strip.to, strip.scene], ['paused', 'look', null, 'Go on with it', 'film', second]);
  assert.match(strip.says, /^Scene 2, "Getting out", is made\. Look at it beside your originals/);
});
