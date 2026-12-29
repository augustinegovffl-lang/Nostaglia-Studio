// Repairs without a person: only the scene with the fault is made again, both versions are compared, the better one stays, and after three
// tries a scene is put aside. Stand-ins make the pictures and clips and answer as Gemma. Everything between them is the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
process.env.NOSTALGIA_PILOT_MS = '20';
process.env.NOSTALGIA_PILOT_MINUTE_MS = '10';
const SNAIL = {
  title: 'The Last Runner', who: ['Otto = a tiny green snail with a cracked yellow shell and a blue headband'],
  plan: { Want: 'to cross one finish line, just once', Obstacle: 'a broom man rolls up the finish line', Worse: 'he crashes into the prizes and wears the gold cup', Turn: 'the crowd chases its cup, so the race goes on', Ending: 'Otto crosses the line first, backwards' },
  places: [{ name: 'the finish line', looks: 'a grassy hill with a white line across the path, two wooden posts and orange evening light' }],
  shots: ['Nobody had told Otto that the race ended four hours ago.', 'But the broom man is already rolling up the finish line.', 'So Otto lets go, crashes into the prizes and wears the cup.', 'Otto crosses it first, backwards, and the winner calls it a tie.']
    .map((line, n) => ({ line, picture: `Otto sits on the hill, view ${n}.`, motion: `Otto stretches his neck, ${n}.`, scene: { who: ['Otto'], things: n ? [] : [{ what: 'a flag', where: 'on the left' }], size: ['wide', 'close', 'medium', 'wide'][n] }, say: ['curious', 'worried', 'fast', 'deadpan'][n] })),
};
const tools = fakeTools(dir, JSON.stringify(SNAIL));
const comfy = await fakeComfy(dir);
const { getProject, saveProject } = await import('../src/storage.js');
const { createServer } = await import('../server.js');
const { all } = await import('../src/autopilot/db.js');
const { addJob, quiet } = await import('../src/autopilot/engine.js');
const { badness, mend, noteFor, toMend } = await import('../src/autopilot/mend.js');
await import('../src/autopilot/jobs.js');
const { pretend } = await import('../src/autopilot/guard.js');
const { inspectionOf } = await import('../src/inspect/index.js');
const { toFix } = await import('../src/review.js');
const { runFor } = await import('../src/runs.js');
pretend({ free: 500 * 2 ** 30, plugged: true, pressure: 'normal' });
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); comfy.close(); });
const base = `http://127.0.0.1:${server.address().port}`;
const call = async (method, url, body) => { const res = await fetch(`${base}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: res.status, body: await res.json() }; };
async function finished(id) {
  for (;;) {
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) { assert.equal(run.status, 'done', run.error); return getProject(id); }
    await new Promise((r) => { setTimeout(r, 40); });
  }
}
const make = async (title, seconds = 15) => {
  tools.setAnswer(JSON.stringify({ ...SNAIL, title }));
  const { body } = await call('POST', '/api/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds }, options: { voice: '' }, then: 'video' });
  return finished(body.id);
};
const job = async (id) => { for (;;) { const [j] = all('SELECT * FROM jobs WHERE id = ?', id); if (!['waiting', 'working'].includes(j.state)) { await quiet(); return j; } await new Promise((r) => { setTimeout(r, 20); }); } };
const jobs = () => comfy.log.map((j) => (Object.values(j).some((n) => n.inputs.num_frames) ? 'clip' : 'picture'));

// What Gemma sees in a scene: one snail, or two, and whether the flag is there.
const otto = { who: 'snail', looks: 'green, yellow shell', where: 'middle', size: 'large' };
const sees = (many = 1, ...things) => ({ living: Array(many).fill(otto), things });
let p;

test('a finished video is checked by a job of its own, and nothing in it is changed', async () => {
  p = await make('The Last Runner');
  assert.equal(p.scenes.length, 4);
  tools.setEyes([sees(1, 'yes'), sees(2), sees(1), sees(1)]);
  const before = JSON.stringify([p.scenes, p.media, p.exports]);
  const done = await job(addJob({ kind: 'inspect', title: 'Check "The Last Runner"', project: p.id }));
  assert.equal(done.state, 'done', done.error);
  const row = inspectionOf(done.result.inspection);
  assert.deepEqual([row.band, row.critical], ['stops', 1], 'somebody is there twice, so it does not pass');
  assert.deepEqual(row.report.findings.twice.items.map((i) => [i.n, i.since]), [[2, undefined]]);
  const now = getProject(p.id);
  for (const s of p.scenes) for (const v of now.media[s.id].clips) delete v.eyes;
  assert.equal(JSON.stringify([now.scenes, now.media, now.exports]), before);
});

test('only the scene with the fault is made again, and the new version stays next to the old one', async () => {
  comfy.log.length = 0;
  tools.setEyes([sees(1)]); // the new clip of scene 2 is the only one that it has not seen
  const old = getProject(p.id);
  const done = await job(addJob({ kind: 'repair', title: 'Repair', project: p.id }));
  assert.equal(done.state, 'done', done.error);
  assert.deepEqual(jobs(), ['picture', 'clip'], 'one picture and one clip, and nothing else');
  const now = getProject(p.id);
  const [, two] = now.scenes;
  assert.match(two.visual, /There is exactly one Otto in the picture\./);
  assert.deepEqual([now.review[two.id].state, now.review[two.id].by, now.review[two.id].before.clip], ['again', 'autopilot', old.media[two.id].clip], 'a person can still compare them and take the old one back');
  for (const s of now.scenes) if (s.id !== two.id) assert.equal(now.media[s.id].clip, old.media[s.id].clip);
  assert.equal(now.exports.length, old.exports.length + 1);
  assert.equal(done.result.file, now.exports[0].file);
  assert.ok(done.result.percent > done.result.before.percent && done.result.stops === 0 && done.result.before.stops === 1, JSON.stringify(done.result));
  const [r] = all('SELECT * FROM repairs WHERE project = ?', p.id);
  assert.deepEqual([r.n, r.what, r.try, r.outcome], [2, 'somebody is there twice', 1, 'fixed']);
  assert.equal(r.step, 'words', 'its plan shows the same as an earlier scene, and that is the first reason');
  assert.ok(r.why && r.before.clip === old.media[two.id].clip && r.after.clip === now.media[two.id].clip);
  // The story was judged once: the same words are said in both.
  const [a, b] = all("SELECT * FROM inspections WHERE project = ? ORDER BY at DESC LIMIT 2", p.id);
  assert.deepEqual(a.report.story, b.report.story);
  // A person's word counts more: what they keep is never touched again.
  p = (await call('POST', `/api/projects/${p.id}/review`, { sceneId: two.id, state: 'kept' })).body;
  assert.deepEqual(toMend(getProject(p.id), { [two.id]: [{ id: 'twice', sure: 0.9, stops: true }] }), []);
});

test('what helps for a fault follows from the fault, and nothing is tried that could not help', () => {
  const project = getProject(p.id);
  const [one] = project.scenes;
  const f = (id, more = {}) => ({ id, text: '', since: null, wants: null, sure: 0.9, stops: false, ...more });
  assert.deepEqual(noteFor(project, one, [f('twice', { since: 'later' }), f('clothes', { since: 'later' })]), { mistakes: ['twice', 'look'], choices: {}, from: 'later', film: false });
  assert.deepEqual(noteFor(project, one, [f('twice', { since: 'later' }), f('gone', { since: 'start' })]).from, 'start');
  assert.deepEqual(noteFor(project, one, [f('covers', { wants: 'higher' })]), { mistakes: ['words'], choices: { words: 'higher' }, from: null, film: false });
  assert.equal(noteFor(project, { ...one, edit: { words: 'higher' } }, [f('covers', { wants: 'higher' })]), null, 'they are higher already');
  assert.equal(noteFor(project, one, [f('small')]), null, 'the letters stay as small as they are');
  assert.deepEqual(noteFor(project, one, [f('timing', { wants: 'shorter' })]), { mistakes: ['cut'], choices: { cut: 'shorter' }, from: null, film: false }, 'a pause that is too long');
  for (const id of ['hook', 'story', 'ending', 'robot', 'said', 'mix', 'light']) assert.equal(noteFor(project, one, [f(id)]), null, id);
  assert.equal(noteFor(project, { ...one, still: true }, [f('zoom')]).film, true, 'a still picture is filmed');
  assert.ok(badness([f('twice', { stops: true, sure: 0.6 })]) > badness([f('zoom'), f('light'), f('flash')]), 'one critical fault is worse than three small ones');
});

// Hands without an engine, and eyes that say what the test wants. What is made in between is real.
const hands = (more = {}) => {
  const h = { kept: null, told: [], keep(part) { h.kept = structuredClone(part); return h.kept; }, note: (text) => h.told.push(text), check() {}, may: () => false, run: (id, what) => runFor(id, { ...what, auto: 'test' }), ...more };
  return h;
};
const saw = (list) => { let n = 0; return Object.assign(async () => { const faults = list[Math.min(n, list.length - 1)]; n += 1; return { id: null, file: 'x', percent: 50, stops: 0, faults: structuredClone(faults) }; }, { times: () => n }); };
const twice = { id: 'twice', text: 'It sees two.', since: null, wants: null, sure: 0.9, stops: true };
const gone = { id: 'gone', text: 'It can\'t find a flag.', since: null, wants: null, sure: 0.9, stops: false };

test('the better version stays each time, and after three tries a scene is put aside', async () => {
  const project = await make('Another Race', 8);
  const [one, two] = project.scenes.map((s) => s.id);
  const first = project.media[one].clip;
  const clip = () => getProject(project.id).media[one].clip;
  const shown = [];
  // First two snails and no flag. Then better, then worse, then nothing changes.
  const list = [{ [one]: [twice, gone] }, { [one]: [gone] }, { [one]: [twice] }, { [one]: [gone] }];
  let n = 0;
  const see = async () => { shown.push(clip()); const faults = structuredClone(list[n]); n += 1; return { id: null, file: 'x', percent: 50, stops: 0, faults }; };
  const h = hands();
  const end = await mend(project.id, h, { see });
  assert.deepEqual([end.rounds, end.stuck], [3, [1]]);
  assert.equal(new Set(shown).size, 4, 'three new versions were made');
  assert.equal(shown[0], first);
  const now = getProject(project.id);
  assert.equal(now.media[one].clip, shown[1], 'the best of all four is on screen');
  assert.deepEqual([now.review[one].state, now.review[one].tried.length, now.review[one].by], ['wrong', 3, 'autopilot']);
  assert.equal(now.review[two], undefined, 'the other scene was never touched');
  const outcomes = all('SELECT outcome, step, try FROM repairs WHERE project = ? ORDER BY at, try', project.id).map((r) => ({ ...r }));
  assert.deepEqual(outcomes.map((r) => [r.try, r.outcome]), [[1, 'better'], [2, 'worse'], [3, 'same']]);
  assert.deepEqual(outcomes.map((r) => r.step), ['picture', 'words', 'words'], 'what did not help is not simply done once more');
  assert.match(h.told.at(-1), /Scene 1 is put aside after 3 tries/);
  const { body } = await call('GET', `/api/projects/${project.id}`);
  assert.deepEqual([body.review.scenes[0].stuck, body.review.counts.stuck], [true, 1]);
  // Asked once more, it leaves that scene alone.
  const again = await mend(project.id, hands(), { see: saw([{ [one]: [gone] }]) });
  assert.deepEqual([again.rounds, again.stuck], [0, [1]]);
});

test('after a crash it goes on where it was, and makes nothing twice', async () => {
  const project = await make('A Third Race', 8);
  const [one] = project.scenes.map((s) => s.id);
  const see = saw([{ [one]: [twice] }, {}]);
  let h = hands({ run: async () => { throw new Error('the power went out'); } });
  await assert.rejects(mend(project.id, h, { see }), /the power went out/);
  comfy.log.length = 0;
  h = hands({ kept: h.kept });
  h.keep = (part) => { h.kept = structuredClone(part); if (part.doing?.made) throw new Error('and once more'); return h.kept; };
  await assert.rejects(mend(project.id, h, { see }), /and once more/);
  assert.deepEqual(jobs(), ['picture', 'clip']);
  const end = await mend(project.id, hands({ kept: h.kept }), { see });
  assert.deepEqual([end.rounds, end.stuck, see.times()], [1, [], 2]);
  assert.deepEqual(jobs(), ['picture', 'clip'], 'the new clip was made once');
  assert.deepEqual(all('SELECT outcome FROM repairs WHERE project = ?', project.id).map((r) => r.outcome), ['fixed']);
});

test('what a person decides meanwhile counts, and what they noted is made again for them', async () => {
  const project = await make('A Fourth Race', 8);
  const [one, two] = project.scenes.map((s) => s.id);
  const old = project.media[one].clip;
  // While it looks at the new version, somebody presses "Keep" for the old one.
  let n = 0;
  const see = async () => {
    n += 1;
    if (n === 2) assert.equal((await call('POST', `/api/projects/${project.id}/review`, { sceneId: one, state: 'kept', old: true })).status, 200);
    return { id: null, faults: n === 1 ? { [one]: [twice] } : { [one]: [twice] } };
  };
  const end = await mend(project.id, hands(), { see });
  const now = getProject(project.id);
  assert.deepEqual([end.rounds, end.stuck, now.review[one].state, now.media[one].clip], [1, [], 'kept', old]);
  assert.deepEqual(all('SELECT outcome FROM repairs WHERE project = ?', project.id).map((r) => r.outcome), ['left']);
  // Their own note is worked on, and they say whether it is better.
  await call('POST', `/api/projects/${project.id}/review`, { sceneId: two, state: 'wrong', mistakes: ['move'] });
  const next = await mend(project.id, hands(), { see: saw([{ [two]: [twice] }]) });
  assert.equal(next.rounds, 1);
  assert.deepEqual([getProject(project.id).review[two].state, getProject(project.id).review[two].by], ['again', undefined]);
});

test('a repair that may spend nothing never puts a free voice in the place of one that takes credits', async () => {
  const project = await make('A Fifth Race', 8);
  const [one] = project.scenes.map((s) => s.id);
  // It is spoken by a voice from ElevenLabs, and somebody did not like how the first line is said.
  saveProject({ ...project, options: { ...project.options, voice: 'eleven:abc' } });
  assert.equal((await call('POST', `/api/projects/${project.id}/review`, { sceneId: one, state: 'wrong', mistakes: ['voice'] })).status, 200);
  const h = hands();
  assert.equal((await mend(project.id, h, { see: saw([{}]) })).rounds, 0);
  assert.match(h.told.join(' '), /about the voice in scene 1\. Saying it again takes credits/);
  const now = getProject(project.id);
  assert.deepEqual([now.review[one].state, now.spare, now.exports.length], ['wrong', undefined, 1]);
  assert.deepEqual([toFix(now), toFix(now, { free: true })].map((list) => list.map((s) => s.id)), [[one], []]);
  // The voice of the Mac costs nothing, so it says a line again whenever somebody wants that.
  assert.equal(toFix({ ...now, options: { ...now.options, voice: 'af_heart' } }, { free: true }).length, 1);
});
