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
const { faultsOfStory, newProject, nextVideo } = await import('../src/autopilot/making.js');
const { scriptIn } = await import('../src/inspect/index.js');
const { saveUsual } = await import('../src/modes.js');
const { readyScenes } = await import('../src/ready-stories.js');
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

// A page that is open all the time and draws whatever the app asks for. seen(line, job): what it measures in the 3D scene of a line, or null
// for a page that can't.
const plain = {};
let page = null;
let seen = () => null;
async function drawAll({ signal }) {
  while (!signal.aborted) {
    const { drawing: job } = await (await fetch(`${base}/api/draw?page=p`, { signal })).json();
    if (!job) continue;
    const size = `${job.width}x${job.height}`;
    if (!plain[size]) {
      // Something large that goes from left to right, or the inspector would say that the picture stands still.
      const made = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=0x2a9d8f:s=${size}:r=24[a];color=0xf4a261:s=${job.width / 2}x${job.height / 3}:r=24[b];[a][b]overlay=x='(W-w)*n/24':y=H/3`, '-frames:v', '24', path.join(dir, `${size}-%d.jpg`)]);
      assert.equal(made.status, 0, String(made.stderr));
      plain[size] = Array.from({ length: 24 }, (_, i) => fs.readFileSync(path.join(dir, `${size}-${i + 1}.jpg`)));
    }
    const facts = seen(job.episode.shots.find((s) => (s.from + 0.05) * job.fps >= job.first)?.line, job);
    if (facts) await call('POST', `/api/draw/${job.id}/measured?page=p`, facts);
    for (let from = 0; from < job.frames; from += 24) {
      const count = Math.min(24, job.frames - from);
      await call('POST', `/api/draw/${job.id}/frames?page=p&from=${from}&count=${count}`, Buffer.concat(plain[size].slice(0, count)), 'image/jpeg');
    }
  }
}
const openPage = () => { const gone = new AbortController(); page = { gone, over: drawAll(gone).catch((err) => { if (err.name !== 'AbortError') throw err; }) }; };
const closePage = async () => { page.gone.abort(); await page.over; await call('POST', '/api/draw/left?page=p', {}); };
openPage();
await call('PUT', '/api/episode-settings', { length: { ideal: 15 }, words: { least: 20, most: 34 } }); // so the stories have five lines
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

test('a finished story of the town is filmed as it is, and only what the free writer wrote is thrown away for what was heard in the video', async () => {
  const { standard: { length, words } } = await call('GET', '/api/episode-settings');
  const { mine } = await call('GET', '/api/episode-settings');
  await call('PUT', '/api/episode-settings', { length, words });
  const rule = 'every time you lie, a goose appears';
  const { jobs } = await call('POST', '/api/autopilot/jobs', { mode: 'town' });
  const { id } = jobs.at(-1);
  const now = await until((n) => n.done.some((j) => j.id === id));
  await call('PUT', '/api/episode-settings', { length: mine.length, words: mine.words });
  const p = store.getProject(now.done.find((j) => j.id === id).project);
  assert.equal(p.idea, `In this town, ${rule}.`);
  assert.equal(p.script.by, 'app');
  assert.deepEqual([...p.scenes, ...p.later].map((s) => s.narration), readyScenes(rule).map((s) => s.narration));
  assert.deepEqual(now.events.filter((e) => e.job === id && /^Back to|does not hold up/.test(e.text)), []);
  // The listener may understand hardly anything. That is not the fault of a story that has enough words.
  const row = one('SELECT * FROM inspections WHERE project = ?', p.id);
  const hears = (project, count, text) => faultsOfStory({ job: { project } }, { report: { evidence: { ...row.report.evidence, words: 'So he said that'.split(' ').slice(0, count).map((word, i) => ({ text: word, start: i, end: i + 0.5 })) }, findings: { story: { id: 'story', state: 'found', sure: 0.8, items: [{ text }] } } } }).length;
  const said = scriptIn({ ...row.report.evidence, words: 'So he said that'.split(' ').map((text, i) => ({ text, start: i, end: i + 0.5 })) }).why;
  assert.match(said, /^Only 4 words for/);
  assert.deepEqual([hears(p.id, 4, said), hears(video, 4, said), hears(video, 4, 'Gemma would not watch it to the end.')], [0, 0, 1]);
});

test('a fault that the page measures in the 3D scene is found, the director tries something else, and the better version stays', async () => {
  // Somebody glides through the second line until the director has another idea for it. What the page says about the third line makes no sense.
  const clean = { moments: 20, found: [], doubles: [] };
  const glides = { ...clean, found: [{ at: 3, kind: 'sliding', who: 'kevin', text: 'a foot of kevin slides', bad: 0.4, times: 15 }] };
  const drawn = [];
  seen = (line, job) => {
    drawn.push(line);
    const at = job.first / job.fps;
    return line === 1 && drawn.filter((n) => n === 1).length === 1 ? { ...glides, found: [{ ...glides.found[0], at: at + 0.4 }] } : line === 2 ? { moments: 20, found: 'nothing', doubles: [null, 3] } : clean;
  };
  const { jobs } = await call('POST', '/api/autopilot/jobs', { mode: 'town', idea: 'In this town, geese carry money' });
  const { id } = jobs.at(-1);
  await until((n) => n.done.some((j) => j.id === id));
  seen = () => null;
  const p = store.getProject((await call('GET', '/api/autopilot')).done.find((j) => j.id === id).project);
  const fixes = all('SELECT n, what, try, outcome FROM repairs WHERE project = ?', p.id);
  assert.deepEqual(fixes.map((r) => ({ ...r })), [{ n: 2, what: 'feet that slide', try: 1, outcome: 'fixed' }]);
  assert.deepEqual([p.scenes[1].notes, p.scenes[0].notes ?? null], [{ again: 1 }, null], 'only this scene was asked for another idea');
  assert.deepEqual(drawn, [0, 1, 2, 3, 1], 'and only this one was drawn again');
  const { report } = await call('GET', `/api/projects/${p.id}/inspect`);
  const of = (id) => report.groups.flatMap((g) => g.all.map((f) => ({ ...f, by: g.by }))).find((f) => f.id === id);
  assert.deepEqual([of('feet').state, of('feet').by, of('feet').counted], ['fine', 'ruler', null]);
  assert.match(of('feet').how, /Measured in the 3D scene at 80 moments/);
  const part = (id) => report.criteria.find((c) => c.id === 'animation').all.find((c) => c.id === id);
  assert.deepEqual(['steps', 'body'].map(part).map((c) => [c.points, c.of]), [[3, 3], [5, 5]]);
  assert.equal(all('SELECT id FROM inspections WHERE project = ?', p.id).length, 2, 'it was looked at before and after');
});

test('somebody speaks in a new video of every kind, unless somebody saved their own settings for it without a voice', () => {
  const who = (mode) => nameOf(newProject({ mode, idea: 'A rainy Saturday' }).options.voice);
  assert.deepEqual(Object.keys(CAN_MAKE).map((mode) => [mode, who(mode)]), [['cartoon', 'Jade'], ['cinematic', 'Sawyer'], ['pov', 'Caleb'], ['town', 'Warren'], ['scenes', 'Darian']]);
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
  await until((n) => n.done.some((j) => j.kind === 'experiment'));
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
  assert.match(now.events.map((e) => e.text).join(), /while a page of the app is open/);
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

test('in Copilot mode a town video is drawn small first, a no has another story written, and a yes draws it large', async () => {
  await call('PUT', '/api/autopilot/settings', { mode: 'copilot' });
  const { id } = (await call('POST', '/api/autopilot/jobs', { mode: 'town', idea: 'In this town, geese carry money' })).jobs.at(-1);
  const mine = (n) => [...n.jobs, ...n.done].find((j) => j.id === id);
  const asked = async (step) => mine(await until((n) => mine(n)?.asks?.step === step));
  const say = (body) => call('PUT', `/api/autopilot/jobs/${id}`, { what: 'answer', ...body });
  const story = (await asked('story-ok')).asks;
  assert.deepEqual([story.paints, story.text], [false, 'After your yes it is drawn small, and you see and hear it before it is drawn in full size.']);
  await say({ yes: true });
  const { asks, project } = await asked('pictures-ok');
  assert.deepEqual([asks.pictures, /\.mp4$/.test(asks.preview)], [[], true], 'there are no painted pictures in the town');
  assert.equal(asks.text, 'This is a quick preview, drawn small. Shall it be drawn in full size?');
  const films = () => store.getProject(project).exports.map((x) => [x.preview === true, x.width]);
  assert.deepEqual(films(), [[true, 540]]);
  await say({ yes: false, words: 'Let the goose win' });
  await asked('story-ok');
  assert.ok((await call('GET', '/api/autopilot')).events.some((e) => e.text.includes('Let the goose win')));
  await say({ yes: true });
  await asked('pictures-ok');
  await say({ yes: true });
  await until((n) => mine(n)?.state === 'done');
  assert.deepEqual(films()[0], [false, 1080]);
  await call('PUT', '/api/autopilot/settings', { mode: 'manual' });
});
