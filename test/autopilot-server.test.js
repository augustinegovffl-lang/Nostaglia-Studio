// The Autopilot and the AI Lab as their pages use them: only over the server, from the first yes to what somebody says about the video.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { madeAll, sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';
import { fakeEleven, KEY } from './fake-eleven.js';

const dir = sandbox();
process.env.NOSTALGIA_PILOT_MS = '20';
process.env.NOSTALGIA_PILOT_MINUTE_MS = '10';
const IDEAS = ['A snail enters a race because the prize is a house, and he already carries one on his back.', 'A moth is the new keeper of a lighthouse, but he only ever looks at the lamp.', 'A goose has to guard a bakery all night, although she can smell nothing else than bread.'];
const LINES = ['Nobody had told Otto that the race ended four hours ago.', 'Otto only wants to cross one finish line, just once.', 'But the broom man is already rolling up the finish line.', 'So Otto holds on to the ribbon and gets rolled up with it.', 'He lets go, crashes into the prizes and wears the gold cup.', 'The whole crowd wants its cup back, and starts to chase him.', 'The broom man rolls the finish line out again to stop them.', 'Otto crosses it first, backwards, and the winner calls it a tie.'];
const tools = fakeTools(dir, JSON.stringify({
  title: 'The Last Runner', who: ['Otto = a tiny green snail with a cracked yellow shell and a blue headband'], ideas: IDEAS, likes: ['moth'], openings: ['The finish line left at noon, and nobody told Otto.'],
  plan: { Want: 'to cross one finish line, just once', Obstacle: 'a broom man rolls up the finish line', Worse: 'he crashes into the prizes and wears the gold cup', Turn: 'the crowd chases its cup, so the race goes on', Ending: 'Otto crosses the line first, backwards' },
  places: [{ name: 'the finish line', looks: 'a grassy hill with a white line across the path, two wooden posts and orange evening light' }],
  shots: LINES.map((line, n) => ({ line, picture: `Otto sits on the hill, view ${n}.`, motion: `Otto stretches his neck, ${n}.`, scene: { who: ['Otto'], things: n ? [] : [{ what: 'a flag', where: 'on the left' }], size: ['wide', 'close', 'medium'][n % 3] }, say: ['curious', 'worried', 'fast', 'deadpan'][n % 4] })),
}));
tools.setEyes(Array(8).fill({ living: [{ who: 'snail', looks: 'green, yellow shell', where: 'middle', size: 'large' }], things: ['yes'] }));
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { pretend } = await import('../src/autopilot/guard.js');
const { quiet } = await import('../src/autopilot/engine.js');
const { setSetting } = await import('../src/autopilot/db.js');
const { workOutAgain } = await import('../src/inspect/index.js');
const { saveUsual } = await import('../src/modes.js');
pretend({ free: 500 * 2 ** 30, plugged: true, pressure: 'normal', used: 9 * 2 ** 30, total: 24 * 2 ** 30 });
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => { server.once('listening', r); });
test.after(async () => { server.close(); await comfy.close(); });
async function call(method, url, body) {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, ...await res.json() };
}
const pilot = () => call('GET', '/autopilot');
const until = async (what) => {
  const end = Date.now() + 240000;
  for (;;) {
    const now = await pilot();
    if (what(now)) return now;
    const bad = now.jobs.find((j) => j.state === 'failed');
    assert.ok(!bad && Date.now() < end, bad?.error ?? `it stands still: ${JSON.stringify([now.on, now.waiting, now.working, now.jobs.map((j) => [j.title, j.state, j.stepName, j.note]), now.events.slice(0, 6).map((e) => e.text)])}`);
    await new Promise((r) => { setTimeout(r, 60); });
  }
};
const asks = (step) => (now) => now.jobs[0]?.asks?.step === step;

test('nothing is there before somebody uses it, and it starts nothing in Manual mode', async () => {
  const now = await pilot();
  assert.deepEqual([now.can, now.on, now.settings.mode, now.jobs, now.needs, now.events, now.budget.most], [true, false, 'manual', [], [], [], 0]);
  assert.deepEqual(now.modes.map((m) => [m.id, m.locked]), [['manual', false], ['copilot', false], ['internal', false], ['public', true]]);
  assert.equal((await call('GET', '/status')).pilot, null, 'and the app writes no file for it');
  assert.equal((await call('PUT', '/autopilot/on', { on: true })).status, 409);
  assert.equal((await call('PUT', '/autopilot/settings', { mode: 'public' })).status, 403);
  assert.equal((await call('PUT', '/autopilot/settings', { daily: 'many' })).status, 400);
  assert.equal((await call('PUT', '/autopilot/settings', { dollars: 500 })).settings.dollars, 45, 'never more than was agreed');
  assert.equal((await call('GET', '/autopilot/nothing')).status, 404);
  assert.equal((await call('PUT', '/autopilot/jobs/nobody', { what: 'pause' })).status, 404);
});

let video;
let finished = []; // The stories that came with the app, as if they had been made already. The eyes of this test know nobody but Otto.
const videos = async () => Object.values(await call('GET', '/projects')).filter((p) => p.id && !finished.includes(p.id));
test('Copilot asks after the idea, the story and the pictures, a no sends it back, and the finished video waits for a word', async () => {
  finished = await madeAll('cartoon');
  await call('PUT', '/autopilot/settings', { mode: 'copilot', only: 'all', makes: ['cartoon'], dollars: 0 });
  assert.equal((await call('PUT', '/autopilot/on', { on: true })).on, true);
  let now = await until(asks('idea-ok'));
  let [job] = now.jobs;
  assert.deepEqual([job.asks.idea, job.asks.ideas.length, now.needs[0].what], [IDEAS[1], 5, 'answer'], 'its own three, and two that came with the app');
  assert.equal((await call('GET', '/status')).pilot.waits, 1);
  await call('PUT', `/autopilot/jobs/${job.id}`, { what: 'answer', yes: true, pick: IDEAS[0] });
  now = await until(asks('story-ok'));
  [job] = now.jobs;
  assert.deepEqual([job.asks.lines.length, job.asks.lines[0], job.asks.lines.filter((l) => !l.later).length], [8, { n: 1, says: LINES[0], shows: 'Otto sits on the hill, view 0. Otto stretches his neck, 0.', later: false }, 2], 'what can be seen, in short words');
  const { project: id } = job;
  assert.equal((await call('GET', `/projects/${id}`)).idea, IDEAS[0], 'the idea that was chosen');
  assert.equal((await call('PUT', `/autopilot/jobs/${job.id}`, { what: 'answer', yes: false, words: 'Let the flag fall over' })).status, 200);
  now = await until(asks('story-ok'));
  assert.ok(now.events.some((e) => e.text.includes('Let the flag fall over')));
  await call('PUT', `/autopilot/jobs/${job.id}`, { what: 'answer', yes: true });
  // The pictures come with a quick preview: the voice and the words over them, and nothing filmed.
  now = await until(asks('pictures-ok'));
  const film = async (url) => { const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`); return [res.status, res.headers.get('content-type')]; };
  const saw = now.jobs[0].asks;
  assert.deepEqual([saw.pictures.length, saw.pictures.every((p) => p.url && p.id), await film(saw.preview)], [2, true, [200, 'video/mp4']]);
  assert.match(saw.text, /quick preview.*Nothing is filmed yet.*Shall it be filmed\?/);
  const shots = async () => { const p = await call('GET', `/projects/${id}`); return p.scenes.map((s) => [p.shots[s.id].picture, !!p.shots[s.id].clip]); };
  const painted = await shots();
  assert.ok(painted.every(([url, clip]) => url && !clip));
  // One of them is wrong. Only that one is painted again, with other words, and it is shown again in a new preview.
  const [one, two] = saw.pictures.map((p) => p.id);
  await call('PUT', `/autopilot/jobs/${job.id}`, { what: 'answer', yes: false, words: 'He should hold a red balloon', scenes: [one] });
  await until((n) => n.jobs[0]?.asks?.step !== 'pictures-ok');
  now = await until(asks('pictures-ok'));
  const next = await shots();
  assert.deepEqual([next[0][0] === painted[0][0], next[1][0] === painted[1][0], now.jobs[0].asks.preview === saw.preview], [false, true, false]);
  const { scenes, review } = await call('GET', `/projects/${id}`);
  assert.match(scenes[0].visual, /red balloon/);
  assert.ok(!scenes[1].visual.includes('balloon'));
  assert.equal(review.scenes.find((s) => s.id === one).state, 'again');
  // Without words it is one more try with the same ones.
  await call('PUT', `/autopilot/jobs/${job.id}`, { what: 'answer', yes: false, words: '', scenes: [two] });
  await until((n) => n.jobs[0]?.asks?.step !== 'pictures-ok');
  now = await until(asks('pictures-ok'));
  const last = await shots();
  assert.deepEqual([last[0][0] === next[0][0], last[1][0] === next[1][0]], [true, false]);
  await call('PUT', `/autopilot/jobs/${job.id}`, { what: 'answer', yes: true });
  now = await until((n) => n.done.length);
  // What was filmed is exactly what somebody said yes to, and the two pictures that they had asked for are written down as the right ones.
  assert.deepEqual((await shots()).map(([url, clip]) => [url, clip]), last.map(([url]) => [url, true]));
  const right = (await call('GET', '/record?kind=picture&verdict=kept')).found;
  assert.deepEqual(right.map((x) => [x.n, x.prompt.includes('red balloon')]), [[2, false], [1, true]]);
  await call('PUT', '/autopilot/on', { on: false });
  await quiet();
  assert.deepEqual([now.done[0].state, now.done[0].project], ['done', id]);
  now = await pilot();
  assert.deepEqual(now.needs.filter((n) => n.what === 'judge').map((n) => n.project), [id]);
  video = id;
});

test('the report says what was checked and by whom, and what somebody says goes into it', async () => {
  const { report, team, mend, ...more } = await call('GET', `/projects/${video}/inspect`);
  assert.ok(report, JSON.stringify(more));
  assert.equal(report.groups.flatMap((g) => g.all).length, 32);
  assert.deepEqual([team.length, mend], [13, 0], 'nothing in it can be put right by making a scene again');
  // Without the listener and the judge too little can be checked, and then there is no number for the whole and nothing in the history.
  assert.ok(report.of > 10 && report.of < 50 && report.points <= report.of && report.percent === null, `${report.points} of ${report.of}`);
  assert.deepEqual([report.band.id, (await call('GET', '/autopilot/videos')).history.length, (await pilot()).done[0].percent], ['open', 0, null]);
  setSetting('limits', { enough: 20 });
  workOutAgain(video);
  assert.equal((await call('GET', `/autopilot/inspections/${report.id}`)).id, report.id);
  const told = await call('PUT', `/projects/${video}/feedback`, { liked: false, rating: 4, words: 'It has no plot', parts: { hook: true, story: false } });
  assert.deepEqual([told.report.said.liked, told.report.said.rating, told.report.said.words, told.report.said.parts], [false, 4, 'It has no plot', { hook: true, story: false }]);
  assert.ok(told.report.of > report.of, 'what you say about a part counts for its points');
  assert.equal((await pilot()).needs.filter((n) => n.what === 'judge').length, 0);
  assert.equal((await call('GET', `/projects/${video}`)).verdict.liked, false, 'and the page of the video shows the same');
  // The other way round: a thumb on the page of the video is heard by the Autopilot.
  await call('PUT', `/projects/${video}/verdict`, { liked: true });
  assert.equal((await call('GET', `/projects/${video}/inspect`)).report.said.liked, true);
  assert.equal((await call('PUT', `/projects/${video}/feedback`, { rating: 40 })).status, 400);
  const { videos, history, good } = await call('GET', '/autopilot/videos');
  assert.deepEqual([videos.length, videos[0].from, videos[0].rating, history.length, good], [1, 'autopilot', 4, 1, 80]);
  const learned = await call('GET', '/autopilot/learned');
  assert.deepEqual([learned.judged, learned.videos, learned.team.length], [1, 1, 13]);
  const day = await call('GET', '/autopilot/report');
  assert.match(day.lines.join(' '), /1 video was finished: "The Last Runner".*It cost nothing/);
  assert.equal((await call('POST', `/projects/${video}/whole`, {})).status, 409, 'the whole video needs a yes to longer videos first');
});

test('somebody can change how the 100 points are given and what they mean, and every report is counted again', async () => {
  const reportNow = async () => (await call('GET', `/projects/${video}/inspect`)).report;
  const before = await reportNow();
  const { kinds, parts, usual, limits } = await call('GET', '/autopilot/points');
  assert.deepEqual([kinds.some((k) => k.own), parts.length, limits.map((l) => l.from)], [false, 9, [90, 80, 70]]);
  const own = { ...usual, hook: 25, sound: 0, look: 5 };
  const put = (body) => call('PUT', '/autopilot/points', body);
  assert.match((await put({ mode: 'cartoon', points: { ...own, hook: 26 } })).error, /Now they are 101/);
  assert.match((await put({ mode: 'cartoon', points: { ...own, hook: 24.5, look: 5.5 } })).error, /whole number/);
  assert.equal((await put({ mode: 'youtube', points: own })).status, 400);
  assert.deepEqual((await reportNow()).parts, before.parts, 'nothing of that was taken');
  const changed = await put({ mode: 'cartoon', points: own });
  assert.deepEqual(changed.kinds.filter((k) => k.own).map((k) => [k.id, k.points.hook]), [['cartoon', 25]]);
  const after = await reportNow();
  assert.deepEqual([after.parts.map((p) => p.most), after.parts.at(-1).of], [Object.values(own), 0]);
  assert.notEqual(after.of, before.of);
  assert.equal((await put({ limits: { top: 80, small: 80, scenes: 50 } })).status, 400);
  assert.deepEqual((await put({ limits: { top: 95, small: 85, scenes: 75 } })).limits.map((l) => l.from), [95, 85, 75]);
  assert.equal((await call('GET', '/autopilot/videos')).good, 85);
  await put({ mode: 'cartoon', points: null });
  await put({ limits: null });
  const again = await reportNow();
  assert.deepEqual([again.parts, again.percent, again.band.id], [before.parts, before.percent, before.band.id]);
});

test('an experiment from the page: its versions are not in the list of videos, and the choice of the app is hidden until somebody chose', async () => {
  const { variables } = await call('GET', `/lab/variables?base=${video}`);
  assert.equal(variables.find((v) => v.id === 'camera').not, null);
  const begun = await call('POST', '/lab', { base: video, variable: 'camera', many: 2 });
  assert.deepEqual([begun.status, begun.state, begun.started], [200, 'making', 1]);
  await until((n) => n.needs.some((x) => x.what === 'choose'));
  await quiet();
  const x = await call('GET', `/lab/${begun.id}`);
  assert.deepEqual([x.state, x.told, x.picked, x.versions.length, x.versions.every((v) => v.url && v.percent === null)], ['done', false, null, 2, true]);
  assert.deepEqual((await videos()).map((p) => p.id), [video]);
  // The text for Claude keeps the choice of the app to itself as long as the page does.
  const letter = async () => (await call('GET', `/autopilot/letter?experiment=${begun.id}`)).text;
  const before = await letter();
  assert.match(before, /EXPERIMENT ".+" \(.+\), Cartoon Shorts, .+, done\n {2}A: /);
  assert.match(before, /Nobody has chosen yet/);
  assert.doesNotMatch(before, /The app chose/);
  const chosen = await call('PUT', `/lab/${begun.id}`, { choose: x.versions[1].id, words: 'Calmer' });
  assert.deepEqual([chosen.told, chosen.minesLetter, chosen.versions[1].percent > 0, chosen.versions[1].of < 55], [true, 'B', true, true]);
  assert.match(await letter(), /You chose B\. The app chose .+\n {2}You wrote: "Calmer"/);
  assert.equal((await call('GET', '/lab')).experiments.length, 1);
  assert.equal((await call('PUT', `/lab/${begun.id}`, {})).status, 400);
  // The one that somebody likes becomes a video like every other, and the rest stay in the lab.
  const kept = await call('PUT', `/lab/${begun.id}`, { keep: x.versions[1].id });
  assert.deepEqual(kept.versions.map((v) => v.taken), [false, true]);
  const listed = await videos();
  assert.deepEqual(listed.map((p) => [p.id, p.title]).sort(), [[video, 'The Last Runner'], [x.versions[1].project, 'The Last Runner']].sort());
  assert.equal((await call('PUT', `/lab/${begun.id}`, { keep: 'nothing' })).status, 404);
  assert.equal((await call('POST', '/lab', { mode: 'cartoon', variable: 'structure' })).status, 409);
});

test('the voice of a plan speaks only in what somebody starts with it, whatever the Autopilot itself may use', async () => {
  const eleven = await fakeEleven(dir);
  await call('PUT', '/voices', { key: KEY });
  const { budget, settings } = await pilot();
  assert.deepEqual([budget.voice.ready, budget.voice.names.cartoon, budget.voice.left, settings.voice], [true, 'Jade', 100000, false]);
  // Whoever saved settings of their own for a kind of video, with another voice or with none, reads that and not who would fit.
  saveUsual('cinematic', { options: { voice: 'Samantha' } });
  saveUsual('pov', { options: { voice: '' } });
  assert.deepEqual([(await pilot()).budget.voice.names, (await call('GET', '/lab')).voice.silent], [{ cartoon: 'Jade', cinematic: null, pov: null, scenes: 'Darian', town: 'Warren' }, ['pov']]);
  for (const mode of ['cinematic', 'pov']) saveUsual(mode, null);
  const voiceIn = async (query) => (await call('GET', `/lab/variables?mode=cartoon${query}`)).variables.find((v) => v.id === 'voice').not;
  assert.match(await voiceIn(''), /only one voice/);
  assert.equal(await voiceIn('&voice=1'), null, 'its other voices can be compared then');
  await call('PUT', '/autopilot/settings', { mode: 'manual' });
  const make = async (more) => { const before = (await pilot()).done.length; await call('POST', '/autopilot/jobs', { mode: 'cartoon', idea: IDEAS[2], ...more }); const now = await until((n) => n.done.length > before); await quiet(); return call('GET', `/projects/${now.done[0].project}`); };
  const [free, spoken] = [await make({}), await make({ voice: true })];
  assert.equal(eleven.asked.length, 1, 'only the second one asked for it');
  assert.ok(free.spare && !free.voiceCredits && !spoken.spare && spoken.voiceCredits > 0, JSON.stringify([free.spare, free.voiceCredits, spoken.spare, spoken.voiceCredits]));
  assert.equal((await pilot()).budget.credits, spoken.voiceCredits);
  // The rest of a story: the page says who would say it and what that takes, and the answer counts whatever the settings say.
  await call('PUT', '/autopilot/settings', { long: true });
  const [{ speaks, later }, other] = [await call('GET', `/projects/${spoken.id}/inspect`), await call('GET', `/projects/${free.id}/inspect`)];
  assert.ok(speaks.name === 'Jade' && later === spoken.later.length && speaks.credits > 50 && other.speaks.credits >= speaks.credits, JSON.stringify([speaks, other.speaks]));
  const finished = async (video, body) => { const before = (await pilot()).done.length; const r = await call('POST', `/projects/${video.id}/whole`, body); assert.ok(r.job, r.error); await until((n) => n.done.length > before); await quiet(); return call('GET', `/projects/${video.id}`); };
  eleven.asked.length = 0;
  const whole = await finished(spoken, { voice: true });
  const took = eleven.asked.reduce((n, a) => n + a.text.length, 0);
  assert.deepEqual([whole.scenes.length, whole.later, whole.spare, new Set(whole.scenes.map((s) => whole.media[s.id].speech.by)).size], [spoken.scenes.length + later, undefined, undefined, 1]);
  assert.ok(took > 0 && took <= speaks.credits, `the page said ${speaks.credits}, and it took ${took}`);
  // What happened, as one text for the chat with Claude: with the voice and what it took, and without the key or the name of a folder.
  const { text: told } = await call('GET', '/autopilot/letter');
  assert.match(told, /Said by Jade: Nobody had told Otto/);
  assert.match(told, /IN THE WHOLE APP, in the last day\n(.+\n)* {2}picture.*: \d+, \d+ s each/);
  assert.match(told, new RegExp(`and ${Math.round((await pilot()).budget.credits)} credits`));
  assert.ok(![KEY, 'sk_', os.homedir()].some((x) => told.includes(x)) && told.length < 14001, told);
  // A line that somebody noted is not said again by a free voice on the way.
  await call('POST', `/projects/${spoken.id}/review`, { sceneId: whole.scenes[1].id, state: 'wrong', mistakes: ['voice'] });
  assert.match((await call('POST', `/projects/${spoken.id}/repair`, {})).error, /^You noted the voice of scene 2\. Jade from your ElevenLabs plan says it/);
  await call('PUT', '/autopilot/settings', { long: false, mode: 'copilot' });
  // In Copilot mode every new story says who will speak it and what that takes, before somebody says yes to it.
  await call('POST', '/autopilot/jobs', { mode: 'cartoon', idea: IDEAS[1], voice: true });
  const { id, asks: read } = (await until(asks('story-ok'))).jobs[0];
  const [, says, credits] = read.text.match(/^After your yes the pictures are painted, and you see and hear a quick preview before anything is filmed\. (\w+) from your ElevenLabs plan speaks it\. That takes about (\d+) of the credits it includes, and no money\.$/) ?? assert.fail(read.text);
  eleven.asked.length = 0;
  await call('PUT', `/autopilot/jobs/${id}`, { what: 'answer', yes: true });
  await until(asks('pictures-ok'));
  assert.deepEqual([says, read.paints, eleven.asked.length], ['Jade', true, 1]);
  assert.ok(eleven.asked[0].text.length <= Number(credits), `it said ${credits}, and it took ${eleven.asked[0].text.length}`);
  await call('PUT', `/autopilot/jobs/${id}`, { what: 'stop' });
  await quiet();
  await call('PUT', '/voices', { key: '' });
  await call('PUT', '/autopilot/settings', { mode: 'copilot' });
  eleven.close();
});

test('the first experiment comes with the app: one press, nobody has to write, and no picture stands still in any version', async () => {
  const eleven = await fakeEleven(dir);
  await call('PUT', '/voices', { key: KEY });
  await call('PUT', '/autopilot/settings', { mode: 'manual' });
  const { title, about, minutes, letters, ...wants } = (await call('GET', '/lab')).first;
  assert.ok(title && about && minutes > 0);
  tools.asked();
  const begun = await call('POST', '/lab', { ...wants, voice: true });
  await until((n) => n.needs.some((x) => x.what === 'choose'));
  await quiet();
  const x = await call('GET', `/lab/${begun.id}`);
  assert.deepEqual([x.state, x.versions.map((v) => v.error)], ['done', [null, null, null]]);
  assert.ok(!tools.asked().some((q) => /Write a plan|other first lines/.test(q)));
  const films = await Promise.all(x.versions.map((v) => call('GET', `/projects/${v.project}`)));
  const took = eleven.asked.reduce((n, a) => n + a.text.length, 0);
  assert.ok(took <= Math.ceil(letters / 50) * 50 && took > letters * 0.8, `the page said ${letters}, and it took ${took}`);
  // What is the same in all three is said once, and sounds the same in all of them.
  const voiceOf = (p, i) => fs.readFileSync(path.join(dir, 'data/projects', p.id, 'media', p.media[p.scenes[i].id].speech.file)).toString('base64');
  assert.deepEqual([1, 2].map((i) => new Set(films.map((p) => voiceOf(p, i))).size), [1, 1]);
  assert.equal(new Set(films.map((p) => voiceOf(p, 0))).size, 3);
  assert.deepEqual(films.map((p) => p.scenes[0].narration), ['A lonely scarecrow paid the crows to stay.', 'He was hired to scare the crows. He paid them to stay.', 'Nobody visits a scarecrow for free.']);
  assert.deepEqual(films.map((p) => [p.scenes.length, p.later.length]), [[3, 5], [3, 5], [3, 5]]);
  for (const p of films) {
    assert.deepEqual(p.scenes.slice(1).map((s) => s.narration), films[0].scenes.slice(1).map((s) => s.narration));
    const { starts, durationSec } = p.exports[0];
    const ends = [...starts.slice(1).map((s) => s.at), durationSec];
    // The last picture of a video always stays for a moment.
    p.scenes.slice(0, -1).forEach((s, i) => assert.ok(ends[i] - starts[i].at <= s.durationSec + 0.05, `scene ${i + 1} is seen for ${ends[i] - starts[i].at} s, and its clip has ${s.durationSec} s`));
    assert.ok(durationSec > 6 && durationSec < 13, `${durationSec} s, with the long pauses of the stand-in`);
  }
  await call('PUT', `/lab/${begun.id}`, { choose: x.versions[2].id });
  await call('PUT', '/voices', { key: '' });
  await call('PUT', '/autopilot/settings', { mode: 'copilot' });
  eleven.close();
});

test('the emergency stop ends everything at once, and a person can go on where it was', async () => {
  for (const j of (await pilot()).jobs) await call('PUT', `/autopilot/jobs/${j.id}`, { what: 'stop' });
  comfy.log.length = 0;
  // Nobody is asked whether they like their own idea.
  await call('POST', '/autopilot/jobs', { mode: 'cartoon', idea: IDEAS[2] });
  const { jobs: [own] } = await until(asks('story-ok'));
  assert.ok(!own.steps.some((s) => s.id === 'idea-ok'));
  await call('PUT', '/autopilot/settings', { mode: 'manual' });
  await call('PUT', `/autopilot/jobs/${own.id}`, { what: 'answer', yes: true });
  await until(() => comfy.log.length > 0);
  let now = await call('POST', '/autopilot/emergency', {});
  assert.ok(now.emergency && !now.on);
  await quiet();
  now = await pilot();
  assert.deepEqual([now.jobs[0].state, now.working], ['paused', null]);
  assert.match(now.jobs[0].note, /Emergency stop/);
  comfy.log.length = 0;
  await call('PUT', `/autopilot/jobs/${now.jobs[0].id}`, { what: 'go-on' });
  await until(() => comfy.log.length > 0);
  // Once more. In Manual there is a button to start again, too, and it starts nothing new by itself.
  await call('POST', '/autopilot/emergency', {});
  await quiet();
  now = await call('PUT', '/autopilot/on', { on: true });
  assert.deepEqual([now.status, now.on, now.emergency, now.settings.mode, now.jobs.length], [200, false, null, 'manual', 1]);
  assert.equal((await call('PUT', '/autopilot/on', { on: true })).status, 409, 'without an emergency stop there is nothing to start in Manual');
  now = await until((n) => n.done.some((d) => d.title !== 'The Last Runner' || d.project !== video) && !n.jobs.length);
  assert.equal(now.emergency, null);
});
