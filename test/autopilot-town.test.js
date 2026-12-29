// The Autopilot and the AI Lab in the town, whose pictures are drawn by the open page and not painted. Here a stand-in for the page sends
// plain ones, and a stand-in for Gemma writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeTools } from './fake-ai.js';

const dir = sandbox();
process.env.NOSTALGIA_PILOT_MS = '20';
process.env.NOSTALGIA_PILOT_MINUTE_MS = '20';
process.env.COMFY_URL = 'http://127.0.0.1:9'; // nothing is painted, so ComfyUI isn't needed
const LINES = ['In this town, geese carry money.', 'So nobody runs.', 'My dad opened the door.', 'A goose walked in.', 'I said, "Dad, that goose is the mayor."'];
const OPENINGS = ['In this town, a goose decides what you can buy.', 'In this town, you pay the geese or you walk home.'];
fakeTools(dir, JSON.stringify({ title: 'Goose money', openings: OPENINGS, likes: ['geese'], shots: LINES.map((line) => ({ line: line.replace(/"(.*)"/, '\u201c$1\u201d') })) }));
const { createServer } = await import('../server.js');
const { CAN_MAKE, pretend } = await import('../src/autopilot/guard.js');
const { quiet } = await import('../src/autopilot/engine.js');
const { all, one } = await import('../src/autopilot/db.js');
const { newProject, nextVideo } = await import('../src/autopilot/making.js');
const { saveUsual } = await import('../src/modes.js');
const store = await import('../src/storage.js');
const { nameOf } = await import('../src/voices.js');
pretend({ free: 500 * 2 ** 30, plugged: true, pressure: 'normal' });
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
async function call(method, url, body, type) {
  const res = await fetch(base + url, { method, headers: { 'content-type': type || 'application/json' }, body: type ? body : body && JSON.stringify(body) });
  const answer = await res.json();
  assert.ok(res.ok, `${url}: ${answer.error}`);
  return answer;
}

// A page that is open all the time and draws whatever the app asks for.
const plain = {};
let page = null;
async function drawAll({ signal }) {
  while (!signal.aborted) {
    const { drawing: job } = await (await fetch(`${base}/api/draw?page=p`, { signal })).json();
    if (!job) continue;
    const size = `${job.width}x${job.height}`;
    if (!plain[size]) {
      const jpg = path.join(dir, `${size}.jpg`);
      assert.equal(spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=0x2a9d8f:s=${size}`, '-frames:v', '1', jpg]).status, 0);
      plain[size] = fs.readFileSync(jpg);
    }
    for (let from = 0; from < job.frames; from += 24) {
      const count = Math.min(24, job.frames - from);
      await call('POST', `/api/draw/${job.id}/frames?page=p&from=${from}&count=${count}`, Buffer.concat(Array(count).fill(plain[size])), 'image/jpeg');
    }
  }
}
const openPage = () => { const gone = new AbortController(); page = { gone, over: drawAll(gone).catch((err) => { if (err.name !== 'AbortError') throw err; }) }; };
const closePage = async () => { page.gone.abort(); await page.over; await call('POST', '/api/draw/left?page=p', {}); };
openPage();
test.after(async () => { await closePage(); server.close(); server.closeAllConnections(); }); // also one on which the page never asked anything
const until = async (what) => {
  for (const end = Date.now() + 240000; ;) {
    const now = await call('GET', '/api/autopilot');
    const bad = now.jobs.find((j) => j.state === 'failed');
    if (what(now)) { await quiet(); return now; }
    assert.ok(!bad && Date.now() < end, bad?.error ?? `it stands still: ${JSON.stringify([now.waiting, now.working, now.jobs.map((j) => [j.title, j.state, j.stepName, j.note]), now.events.slice(0, 6).map((e) => e.text)])}`);
    await new Promise((r) => { setTimeout(r, 60); });
  }
};

let video;
test('a rule becomes a video in the look of the town, and the page draws it', async () => {
  await call('PUT', '/api/episode-settings', { length: { ideal: 15 }, words: { least: 20, most: 34 } }); // so the story has five lines
  await call('POST', '/api/autopilot/jobs', { mode: 'town', idea: 'In this town, geese carry money' });
  const now = await until((n) => n.done.length === 1);
  video = now.done[0].project;
  const p = store.getProject(video);
  assert.deepEqual([p.mode, p.options.look, p.options.kind, !!p.episode], ['town', 'town', 'story', true]);
  assert.match(p.scenes[0].narration, /^In this town, geese carry money/);
  assert.equal(p.scenes.length + (p.later?.length ?? 0), LINES.length, 'a test shows the beginning, and the rest is kept');
  const [film] = p.exports;
  assert.ok(film.film && !film.preview && fs.existsSync(path.join(store.projectDir(video), 'exports', path.basename(film.file))));
  // ElevenLabs is not connected here, so a free voice stepped in for the narrator of the town. Without one there would only be words on the screen.
  assert.deepEqual([nameOf(p.options.voice), film.voice], ['Warren', { name: 'Samantha', free: true }]);
  assert.ok(Math.abs(film.seen.loudness + 14) < 2, `a video with a narrator is as loud as others, and this one has ${film.seen.loudness} LUFS`);
  const { report } = await call('GET', `/api/projects/${video}/inspect`);
  assert.equal(report.mode, 'town');
});

test('somebody speaks in a new video of every kind, unless somebody saved their own settings for it without a voice', () => {
  const who = (mode) => nameOf(newProject({ mode, idea: 'A rainy Saturday' }).options.voice);
  assert.deepEqual(Object.keys(CAN_MAKE).map((mode) => [mode, who(mode)]), [['cartoon', 'Jade'], ['cinematic', 'Sawyer'], ['pov', 'Caleb'], ['town', 'Warren']]);
  saveUsual('pov', { options: { voice: '' } });
  assert.equal(who('pov'), '');
  saveUsual('pov', null);
});

test('what makes no sense for a new video of the town is said before anything is written', async () => {
  const { variables } = await call('GET', '/api/lab/variables?mode=town');
  const can = variables.filter((v) => !v.not).map((v) => v.id);
  assert.deepEqual(can, ['hook']);
  assert.match(variables.find((v) => v.id === 'style').not, /draws this kind of video itself/);
  // In a painted look it is a video like any other, but nobody plans it scene by scene.
  const painted = (await call('GET', '/api/lab/variables?mode=town&look=clay')).variables.filter((v) => !v.not).map((v) => v.id);
  assert.deepEqual(painted, ['hook', 'pace', 'sound', 'style']);
});

test('two first lines for one town story: each version is drawn, and only that line is different', async () => {
  const { id } = await call('POST', '/api/lab', { mode: 'town', variable: 'hook', idea: 'In this town, geese carry money', many: 2 });
  await until((n) => n.done.length === 2);
  await call('PUT', `/api/lab/${id}`, { show: true });
  const x = await call('GET', `/api/lab/${id}`);
  assert.deepEqual([x.state, x.versions.length, x.versions.every((v) => v.url)], ['done', 2, true]);
  assert.deepEqual([...new Set(x.versions.flatMap((v) => v.differs))], ['the first line']);
  const [a, b] = x.versions.map((v) => store.getProject(v.project));
  assert.match(a.scenes[0].narration, /geese carry money/);
  assert.ok(OPENINGS.includes(b.scenes[0].narration), b.scenes[0].narration);
  assert.deepEqual(a.scenes.slice(1).map((s) => s.narration), b.scenes.slice(1).map((s) => s.narration));
  assert.deepEqual([a.options.look, b.options.look], ['town', 'town']);
});

test('without a page that draws, a town video waits, costs no try and holds nothing up, and goes on when the page is there again', async () => {
  await closePage();
  process.env.NOSTALGIA_DRAW_WAIT_MS = '500'; // how long the app waits for a page, otherwise five minutes
  const [{ id }] = (await call('POST', '/api/autopilot/jobs', { mode: 'town', idea: 'In this town, geese carry money' })).jobs;
  const job = (n) => n.jobs.find((j) => j.id === id);
  const now = await until((n) => job(n)?.state === 'waiting' && /page/.test(job(n).note));
  assert.match(job(now).note, /^Goes on when this page is open/);
  assert.match(now.events.map((e) => e.text).join(), /no page of the app is open/);
  const asked = () => all('SELECT id FROM usage WHERE job = ?', id).length;
  const before = asked();
  await new Promise((r) => { setTimeout(r, 600); });
  assert.equal(asked(), before, 'nobody tries again while no page is open');
  assert.equal(one("SELECT count(*) AS n FROM steps WHERE job = ? AND tries > 0", id).n, 0);
  // What it makes by itself is something else now.
  const next = (makes) => nextVideo({ makes, wish: '', seconds: 8, long: false })?.wants.mode;
  assert.deepEqual([next(['town']), next(['town', 'cartoon'])], [undefined, 'cartoon']);
  delete process.env.NOSTALGIA_DRAW_WAIT_MS;
  openPage();
  const after = await until((n) => n.done.some((j) => j.id === id));
  assert.equal(store.getProject(after.done.find((j) => j.id === id).project).options.look, 'town');
});
