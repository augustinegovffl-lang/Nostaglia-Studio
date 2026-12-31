// The real server in a process of its own, killed in the middle of the work of the Autopilot. What is written down has to be enough to go on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { madeAll, sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
const finished = await madeAll('cartoon'); // the eyes of this test know nobody but Otto
const LINES = ['Nobody had told Otto that the race ended four hours ago.', 'Otto only wants to cross one finish line, just once.', 'But the broom man is already rolling up the finish line.', 'So Otto holds on to the ribbon and gets rolled up with it.', 'He lets go, crashes into the prizes and wears the gold cup.', 'The whole crowd starts chasing the cup, right behind him.', 'Now there is a race again, and Otto is leading it.', 'Otto crosses the line first, backwards, and the winner calls it a tie.'];
const IDEAS = ['A moth is the new keeper of a lighthouse, but he only ever looks at the lamp.', 'A snail enters a race because the prize is a house, and he already carries one on his back.', 'A goose has to guard a bakery all night, although she can smell nothing else than bread.'];
const tools = fakeTools(dir, JSON.stringify({
  title: 'The Last Runner', who: ['Otto = a tiny green snail with a cracked yellow shell and a blue headband'], ideas: IDEAS, likes: ['snail'],
  plan: { Want: 'to cross one finish line, just once', Obstacle: 'a broom man rolls up the finish line', Worse: 'he crashes into the prizes and wears the gold cup', Turn: 'the crowd chases its cup, so the race goes on', Ending: 'Otto crosses the line first, backwards' },
  places: [{ name: 'the finish line', looks: 'a grassy hill with a white line across the path, two wooden posts and orange evening light' }],
  shots: LINES.map((line, n) => ({ line, picture: `Otto sits on the hill, view ${n}.`, motion: `Otto stretches his neck, ${n}.`, scene: { who: ['Otto'], things: [], size: ['wide', 'close', 'medium'][n % 3] }, say: ['curious', 'worried', 'fast', 'deadpan'][n % 4] })),
}));
tools.setEyes(Array(8).fill({ living: [{ who: 'snail', looks: 'green, yellow shell', where: 'middle', size: 'large' }], things: ['yes'] }));
const comfy = await fakeComfy(dir, { delay: 700 });
const clips = () => comfy.log.filter((j) => Object.values(j).some((n) => n.inputs.num_frames)).length;
const port = 41000 + (process.pid % 9000);
const env = { ...process.env, PORT: String(port), NOSTALGIA_PILOT_MS: '40', NOSTALGIA_PILOT_MINUTE_MS: '500', NODE_NO_WARNINGS: '1' };
let app;
let said = '';
const call = async (method, url, body) => (await fetch(`http://127.0.0.1:${port}/api${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })).json();
const pilot = () => call('GET', '/autopilot');
async function until(what) {
  let now = null;
  for (const end = Date.now() + 120000; Date.now() < end;) {
    now = await pilot().catch(() => null);
    if (now && await what(now)) return now;
    await new Promise((r) => { setTimeout(r, 25); });
  }
  throw new Error(`it stands still: ${JSON.stringify({ on: now?.on, working: now?.working, waiting: now?.waiting, jobs: now?.jobs?.map((j) => [j.title, j.state, j.note, j.error]) })}\n${said.slice(-1500)}`);
}
async function open() {
  app = spawn(process.execPath, ['server.js'], { cwd: path.dirname(path.dirname(fileURLToPath(import.meta.url))), env, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const out of [app.stdout, app.stderr]) out.on('data', (d) => { said += d; });
  await until(() => true);
}
const kill = async () => { const gone = new Promise((r) => { app.once('exit', r); }); app.kill('SIGKILL'); await gone; };
test.after(() => { app?.kill('SIGKILL'); comfy.close(); });

test('killed while it paints and killed again while it films, it goes on by itself and makes nothing twice', async () => {
  await open();
  await call('PUT', '/autopilot/settings', { mode: 'internal', only: 'all', makes: ['cartoon'], daily: 1, keepFree: 5, plugged: false });
  await call('PUT', '/autopilot/on', { on: true });
  await until(() => comfy.log.length === 2);
  await kill();
  const { length: painted } = comfy.log;
  assert.equal(clips(), 0);
  await open();
  assert.equal((await pilot()).on, true, 'nobody has to start it again');
  await until(() => clips() === 2);
  await kill();
  assert.ok(comfy.log.length > painted);
  await open();
  const now = await until((n) => n.done.length);
  assert.deepEqual([now.done.length, now.done[0].state, now.done[0].kind], [1, 'done', 'video'], JSON.stringify(now.jobs));
  const videos = Object.values(await call('GET', '/projects')).filter((p) => p?.id && !finished.includes(p.id));
  assert.deepEqual(videos.map((p) => p.title), ['The Last Runner'], 'one video, and none that was only begun');
  const p = await call('GET', `/projects/${videos[0].id}`);
  assert.deepEqual([p.scenes.length, p.exports.filter((x) => x.film).length], [2, 1]);
  // The idea and the story were ready before the first time, so they were written once. Of the pictures and clips only what was on its way
  // when the app was killed is made again.
  const plans = tools.asked().filter((q) => /Write a plan, and then|plan, and then/.test(q)).length;
  assert.ok(plans <= 3, `${plans} times a story was written`);
  assert.ok(clips() <= 3, `${clips()} clips for two scenes`);
  const pictures = comfy.log.length - clips();
  const things = new Set(comfy.log.filter((j) => !Object.values(j).some((n) => n.inputs.num_frames)).map((j) => Object.values(j).map((n) => n.inputs.prompt).filter(Boolean).join()));
  assert.ok(pictures <= things.size + 2, `${pictures} pictures, ${things.size} different ones`);
  assert.equal(now.events.filter((e) => /in the middle|goes on/i.test(e.text)).length >= 2, true, now.events.map((e) => e.text).join(' | '));
});

test('what a person makes comes first, and the Autopilot goes on with its own afterwards', async () => {
  await call('PUT', '/autopilot/settings', { daily: 2 });
  const before = clips();
  await until((n) => n.working && comfy.log.length > 0 && clips() > before);
  const { id } = await call('POST', '/projects', { idea: 'A snail wants to win a race', mode: 'cartoon', setup: { seconds: 15 }, then: 'pictures' });
  const mine = async () => (await call('GET', '/status')).runs.find((r) => r.projectId === id);
  const now = await until(async () => ['done', 'failed', 'stopped'].includes((await mine())?.status));
  assert.equal((await mine()).status, 'done', (await mine()).error);
  assert.equal(now.done.length, 1, 'its second video was not ready before that');
  const end = await until((n) => n.done.length === 2);
  assert.equal(end.done[0].state, 'done');
});
