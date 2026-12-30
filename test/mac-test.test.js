// The test of this Mac: how it counts, stops and goes on, its second copy of the app, the mistakes that it puts in, and its report.
// The whole test with stand-ins for the AI models is at the end.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { fakeTools } from './fake-ai.js';
import { sandbox } from './helpers.js';

const dir = sandbox();
Object.assign(process.env, { NOSTALGIA_MACTEST_PACE: '20', NOSTALGIA_PILOT_MS: '60', NOSTALGIA_PILOT_MINUTE_MS: '300', NOSTALGIA_POLL_MS: '20' });
const IDEAS = ['A moth is the new keeper of a lighthouse, but he only ever looks at the lamp.', 'A snail enters a race because the prize is a house, and he already carries one on his back.', 'A goose has to guard a bakery all night, but she is afraid of the dark.'];
const LINES = ['Nobody had told Otto that the race ended four hours ago.', 'Otto only wants to cross one finish line, just once.', 'But the broom man is already rolling up the finish line.', 'So Otto holds on to the ribbon and gets rolled up too.', 'He rolls down the hill, right into the table with the prizes.', 'Now Otto wears the gold cup, and he can\'t see a thing.', 'The whole crowd runs after its cup, so the race goes on.', 'Otto still came last, but this time everybody was behind him.'];
const tools = fakeTools(dir, JSON.stringify({
  title: 'The Last Runner', who: ['Otto = a tiny green snail with a cracked yellow shell and a blue headband'], ideas: IDEAS, likes: ['snail'], openings: ['Otto is still running, and the race is over.', 'The race ended hours ago, but Otto keeps going.', 'Somebody forgot to tell Otto that he has lost.'],
  plan: { Want: 'to cross one finish line, just once', Obstacle: 'a broom man rolls up the finish line', Worse: 'he crashes into the prizes and wears the gold cup', Turn: 'the crowd chases its cup, so the race goes on', Ending: 'Otto comes last, but everybody is behind him' },
  places: [{ name: 'the finish line', looks: 'a grassy hill with a white line across the path, two wooden posts and orange evening light' }],
  shots: LINES.map((line, n) => ({ line, picture: `Otto sits on the hill, view ${n}.`, motion: `Otto stretches his neck, ${n}.`, scene: { who: ['Otto'], things: [], size: ['wide', 'close', 'medium'][n % 3] }, say: ['curious', 'worried', 'calm'][n % 3] })),
}));
// Python with OpenCV for what measures the videos. The listener is a stand-in: it hears the line of the test, whatever is in the file.
const local = process.env.NOSTALGIA_LOCAL_DIR;
const heard = JSON.stringify('The old man has lost one of his red shoes in the snow'.split(' ').map((text, i) => ({ text, start: i * 0.2, end: i * 0.2 + 0.18 })));
fs.mkdirSync(path.join(local, 'voice/venv/bin'), { recursive: true });
fs.mkdirSync(path.join(local, 'voice/parakeet-110m-en'), { recursive: true });
fs.writeFileSync(path.join(local, 'voice/parakeet-110m-en/model.int8.onnx'), 'stand-in');
fs.writeFileSync(path.join(local, 'voice/venv/bin/python'), `#!/bin/sh\ncase "$1" in */listen.py) cat > /dev/null; echo '${heard}'; exit 0;; */smooth_clip.py) echo "not in this test" >&2; exit 1;; esac\nexec python3 "$@"\n`, { mode: 0o755 });
// The AI engine as a program of its own, so that something of it can stay behind after a crash.
const here = path.dirname(fileURLToPath(import.meta.url));
fs.writeFileSync(path.join(local, 'ComfyUI/main.py'), `import os, sys\nos.execvp("node", ["node", "${path.join(here, 'fake-engine.mjs')}", "${dir}", "900", *sys.argv])\n`);
// A browser without a window that draws the town, and one that can't.
const [draws, fails] = ['draws', 'flat'].map((how) => { const file = path.join(dir, how); fs.writeFileSync(file, `#!/bin/sh\nexec "${process.execPath}" "${path.join(here, 'fake-browser.mjs')}" "${how}" "${dir}" "${path.join(dir, 'opened')}" "$@"\n`, { mode: 0o755 }); return file; });
const { describeTest, lastTest, pretendStations, reportSaved, startTest, stopTest, testInShort, wakeTest } = await import('../src/mactest/index.js');
const { reportName, reportPage, reportText } = await import('../src/mactest/report.js');
const second = await import('../src/mactest/second.js');
const { STATIONS } = await import('../src/mactest/stations.js');
const { FAULT_IDS, withFault } = await import('../src/mactest/faults.js');
const { FFMPEG, run } = await import('../src/video.js');
after(() => second.end());

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
async function until(what, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(20)) { const said = await what(); if (said) return said; }
  throw new Error(`it never came to that: ${JSON.stringify(testInShort())}`);
}
const over = (ms) => until(() => ['done', 'stopped'].includes(describeTest().state) && describeTest(), ms);
const states = () => Object.fromEntries(describeTest().stations.map((s) => [s.id, s.state]));

test('every station counts for itself: an error in one of them doesn\'t end the others', async () => {
  assert.equal(testInShort().state, null);
  assert.equal(reportPage(), null, 'there is nothing to tell yet');
  pretendStations([
    { id: 'good', name: 'Good', about: 'All of it works.', yours: true, minutes: 2, async does(t) { t.note('One', true, `In ${os.homedir()}/Movies it was fine.`); t.fact('number', 7); t.keep('project', 'x'); } },
    { id: 'half', name: 'Half', about: 'Some of it works.', yours: true, minutes: 3, async does(t) { t.note('One', true); await t.try('Two', () => { throw new Error('the voice was <missing>'); }); t.also('inside').note('Seen', true); t.also('inside').over(); } },
    { id: 'inside', name: 'Inside', about: 'Tried out within another one.', yours: true, within: 'half' },
    { id: 'broken', name: 'Broken', about: 'It breaks off.', yours: true, minutes: 1, needs: ['video'], async does() { throw new Error('nothing here'); } },
    { id: 'nothing', name: 'Nothing', about: 'It can\'t be tried.', yours: true, minutes: 1, async does(t) { t.left('That', 'It is not installed.'); } },
    { id: 'never', name: 'Never', about: 'It never comes to that.', yours: true, within: 'broken' },
  ]);
  startTest();
  assert.throws(() => startTest(), /running already/);
  const now = await over();
  assert.equal(now.state, 'done');
  assert.deepEqual(states(), { good: 'ok', half: 'part', inside: 'ok', broken: 'bad', nothing: 'left', never: 'left' });
  assert.deepEqual(now.counted, { ok: 2, of: 6, tried: 4 });
  assert.equal(now.left, 0);
  assert.match(now.stations.find((s) => s.id === 'half').notes[1].says, /^The voice was <missing>$/);
  assert.match(now.stations.find((s) => s.id === 'broken').error, /nothing here/);
  // The report: nobody's folder is in it, and nothing in it is taken for a part of the page.
  const [text, page] = [reportText(), reportPage()];
  assert.match(text, /2 of 6 work on this Mac, 2 were not tried\./);
  assert.match(text, /◐ Half: works in part/);
  assert.match(text, /✗ Two\. The voice was <missing>/);
  assert.ok(page.includes('The voice was &lt;missing&gt;') && !page.includes('<missing>'));
  for (const said of [text, page]) assert.ok(!said.includes(os.homedir()) && said.includes('~/Movies'));
  assert.match(reportName(), /^Nostalgia test of this Mac \d{4}-\d\d-\d\d\.html$/);
  assert.equal(testInShort().saved, null);
  reportSaved();
  assert.ok(testInShort().saved, 'somebody has it, so the page doesn\'t ask for it any more');
});

test('a test that was stopped goes on where it was, and so does one that ended with the app', async () => {
  const did = [];
  let slow = true;
  pretendStations([
    { id: 'first', name: 'First', about: '', yours: true, minutes: 1, async does(t) { did.push('first'); t.note('Fine', true); } },
    { id: 'long', name: 'Long', about: '', yours: true, minutes: 5, async does(t) { did.push('long'); if (!t.has('small')) { t.also('small').note('Fine', true); t.also('small').over(); did.push('small'); } t.say('Waiting'); if (slow) await t.rest(9999); t.note('Fine', true); } },
    { id: 'small', name: 'Small', about: '', yours: true, within: 'long' },
    { id: 'last', name: 'Last', about: '', yours: true, minutes: 1, async does(t) { did.push('last'); t.note('Fine', true); } },
  ]);
  startTest({ fresh: true });
  await until(() => testInShort().step === 'Waiting');
  assert.deepEqual([testInShort().name, testInShort().left], ['Long', 6]);
  assert.deepEqual(states(), { first: 'ok', long: 'working', small: 'ok', last: 'waiting' });
  stopTest();
  assert.equal((await over()).state, 'stopped');
  assert.deepEqual(states(), { first: 'ok', long: 'waiting', small: 'ok', last: 'waiting' });
  assert.match(reportText(), /was stopped before its end/);
  startTest();
  await until(() => testInShort().step === 'Waiting');
  stopTest();
  await over();
  // As if the app had been closed in the middle of it: nothing runs, but the file still says so.
  const file = path.join(second.testDir(), 'result.json');
  fs.writeFileSync(file, JSON.stringify({ ...lastTest(), state: 'running' }));
  await wakeTest();
  assert.equal(describeTest().state, 'stopped');
  slow = false;
  startTest();
  assert.equal((await over()).state, 'done');
  assert.deepEqual(did, ['first', 'long', 'small', 'long', 'long', 'last'], 'what is done stays done');
  pretendStations(null);
});

test('the second copy of the app has its own folder, and after a crash nothing of it stays behind', async () => {
  await second.open();
  assert.ok(second.isOpen());
  assert.deepEqual((await second.call('GET', '/api/autopilot')).done, []);
  const { id } = await second.call('POST', '/api/projects', { idea: 'A pier', mode: 'custom', wait: true, options: {} });
  assert.ok(fs.existsSync(path.join(second.copyDir(), 'projects', id, 'project.json')));
  assert.ok(!fs.existsSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id)), 'nothing of it is in the folder of the person');
  await assert.rejects(second.call('GET', '/api/projects/nobody'), (err) => err.status === 404 || err.status === 400);
  await second.call('PUT', `/api/projects/${id}`, { scenes: [{ visual: 'A pier', motion: 'Water', durationSec: 2 }] });
  const { scenes } = JSON.parse(fs.readFileSync(path.join(second.copyDir(), 'projects', id, 'project.json'), 'utf8'));
  await second.call('POST', `/api/projects/${id}/runs`, { kind: 'picture', sceneId: scenes[0].id });
  await until(async () => (await second.itsPrograms()).length > 0);
  await wait(500);
  const left = await second.crash();
  assert.ok(left.length > 0 && !second.isOpen());
  assert.deepEqual(await second.stillThere(left), left, 'the engine runs on alone after a crash');
  await second.open();
  await until(async () => !(await second.stillThere(left)).length);
  assert.equal(await second.close(), true);
  assert.ok(!second.isOpen());
  await second.close(); // closing twice does nothing
});

test('the mistakes that it puts in are found, and the video as it is has none of them', async () => {
  const { opening, findingsIn } = await import('../src/inspect/findings.js');
  const { canInspect, lookAtFile } = await import('../src/inspect/gather.js');
  assert.ok(canInspect());
  const work = path.join(dir, 'faults');
  fs.mkdirSync(work, { recursive: true });
  const file = path.join(work, 'film.mp4');
  // Two scenes in which a lot moves, and somebody who hums behind them.
  await run(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', 'testsrc2=s=360x640:r=24:d=3.5,hue=h=40', '-f', 'lavfi', '-i', 'mandelbrot=s=360x640:r=24:start_scale=2.2,trim=duration=3.5', '-f', 'lavfi', '-i', 'sine=f=220:d=7,volume=0.8,tremolo=f=4:d=0.6',
    '-filter_complex', '[0:v]setsar=1[a];[1:v]setsar=1[b];[a][b]concat=n=2:v=1[v]', '-map', '[v]', '-map', '2:a', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-af', 'loudnorm=I=-15:TP=-1.5', file]);
  const scenes = [0, 3.5].map((from, i) => ({ id: `s${i}`, n: i + 1, from, to: from + 3.5, line: 'Somebody says something here.', still: false, plan: null, eyes: null, review: null }));
  const look = async (which) => {
    const e = await lookAtFile(which, { cuts: [3.5] });
    Object.assign(e, { mode: 'cartoon', scenes, oneTake: false, town: false, speaks: true, captions: false, unspoken: [] });
    e.opening = opening(e);
    return findingsIn(e);
  };
  const plain = await look(file);
  const found = {};
  for (const id of ['black', 'flash', 'frozen', 'jump', 'mute', 'mix']) {
    assert.ok(FAULT_IDS.includes(id));
    if (plain[id].state !== 'fine') { found[id] = `the film has it already: ${plain[id].items?.[0]?.text}`; continue; }
    const copy = await withFault(id, { file, dir: work, scenes, fps: 24, width: 360, height: 640 });
    found[id] = (await look(copy.file))[id].state;
  }
  assert.deepEqual(found, { black: 'found', flash: 'found', frozen: 'found', jump: 'found', mute: 'found', mix: 'found' });
  // Where there is only one scene, nothing of another one can be in it.
  assert.equal(await withFault('jump', { file, dir: work, scenes: scenes.slice(0, 1), fps: 24, width: 360, height: 640 }), null);
});

test('the whole test with stand-ins: a video all by itself, a crash, the emergency stop, a broken scene, an experiment, and the limits', async () => {
  const { kindsIn } = await import('../src/living.js');
  // The stand-in for Gemma's eyes sees what was planned for the newest video, and the fisherman as he was painted, once and twice.
  const word = (looks) => kindsIn(looks)[0]?.word ?? 'man';
  const man = { who: 'man', looks: 'white beard, yellow raincoat, black hat', where: 'middle', size: 'large' };
  // And the figure made of blocks as it is, a second time in the same picture, and the place without it.
  const blocks = { who: 'robot', looks: 'grey blocks', where: 'middle', size: 'large' };
  const by = {
    '0 one': { living: [man], things: ['Yes.', 'No.'] }, '1 twice': { living: [man, { ...man, where: 'right' }] },
    '0 began': { living: [blocks] }, '3 nobody': { living: [] }, ...Object.fromEntries([0, 1, 2].flatMap((k) => [[`1 as it is ${k}`, { living: [blocks] }], [`2 twice ${k}`, { living: [{ ...blocks, where: 'right' }, blocks] }]])),
  };
  const folder = path.join(second.copyDir(), 'projects');
  let was = '';
  const feed = setInterval(() => {
    let all = [];
    try { all = fs.readdirSync(folder).map((id) => { try { return JSON.parse(fs.readFileSync(path.join(folder, id, 'project.json'), 'utf8')); } catch { return null; } }).filter((p) => p?.scenes?.length && p.scenes[0].plan).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)); } catch { return; }
    if (!all.length) return;
    const looks = (name) => (all[0].assets ?? []).find((a) => a.kind === 'character' && a.name.toLowerCase() === name.toLowerCase())?.description ?? '';
    const scenes = all[0].scenes.map((s) => ({ living: (s.plan?.who ?? []).map((name) => ({ who: word(looks(name)) || word(name), looks: looks(name), where: 'middle', size: 'large' })), things: Array(6).fill('Yes.') }));
    if (JSON.stringify(scenes) !== was) { was = JSON.stringify(scenes); tools.setEyes(scenes, { by }); }
  }, 100);
  process.env.NOSTALGIA_DRAWER = `${draws},${fails}`;
  // The first-person film needs a browser that really draws. mac-film.test.js tries it with one.
  pretendStations(STATIONS.filter((s) => s.id !== 'film'));
  try {
    startTest({ fresh: true });
    const now = await over(14 * 60000);
    const said = reportText();
    assert.equal(now.state, 'done', said);
    // A stand-in paints coloured pictures, so no face can be found in one, and it can't be broken or repaired like a real one.
    assert.deepEqual(states(), { here: 'ok', tools: 'part', video: 'ok', crash: 'ok', stop: 'ok', inspect: 'ok', repair: 'ok', lab: 'ok', memory: 'ok', town: 'ok', own: 'ok', room: 'ok', sizes: 'ok' }, said);
    assert.deepEqual(now.counted, { ok: 9, of: 9, tried: 9 });
    assert.deepEqual([now.film, now.stations.filter((x) => x.film).map((x) => [x.id, x.film.url])], ['/files/mac-test/video.mp4', [['video', '/files/mac-test/video.mp4'], ['own', '/files/mac-test/own.mp4']]]);
    const failed = now.stations.flatMap((s) => s.notes.filter((n) => n.ok === false).map((n) => n.name));
    assert.deepEqual(failed, ['A face is found in it'], said);
    // Something was at work when the emergency stop was pressed, and afterwards nothing was there any more.
    const { stop } = now.stations.reduce((all, x) => ({ ...all, [x.id]: x }), {});
    assert.match(stop.notes[0].says, /^At the step "Film it" one program was at work, and /);
    assert.deepEqual(lastTest().stations.stop.facts.after, { calm: true, emergency: true, working: false, programs: [] });
    // Nothing of the test runs any more, nothing lies in the folder of the person, and the report has its pictures and its video inside.
    assert.ok(!second.isOpen());
    assert.ok(!fs.existsSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects')) || !fs.readdirSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects')).length);
    const page = reportPage();
    assert.ok(page.match(/data:image\/jpeg;base64,/g).length >= 5 && page.includes('data:video/mp4;base64,'));
    assert.ok(page.length < 12e6, `${page.length}`);
    assert.deepEqual(lastTest().stations.town.facts.drawer.map((w) => [w.ok, !!w.drew]), [[true, true], [false, false]]);
    assert.ok(JSON.parse(fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'drawer.json'), 'utf8')).draws.drew, 'the app itself knows now who can draw here');
    // The stand-in for the video model goes from the first picture to the last one when it gets both, otherwise it films something else.
    const [moved, told, both] = lastTest().stations.own.facts.ways.versions;
    assert.deepEqual([moved.way, told.way, both.way], ['manual', 'ai', 'hybrid']);
    assert.ok(moved.there > 80 && both.there > 80 && told.there < 80, JSON.stringify([moved, told, both]));
    assert.ok(both.seconds > 0 && lastTest().stations.tools.facts.clip.seconds > 0, 'how long a clip took stands in the report');
    // The Autopilot has put a meeting together by itself, in which a thing is picked up and handed over.
    const { facts: { meeting }, film: seen } = lastTest().stations.own;
    assert.ok(meeting.grips.length === 2 && meeting.grips[1] > meeting.grips[0] + 1 && meeting.seconds > meeting.grips[1], JSON.stringify(meeting));
    assert.match(seen.says, /meeting/);
    // Gemma got it twice and not at all, and what it saw in the clips of the video AI stands in the report as well.
    const { counting, ways } = lastTest().stations.own.facts;
    assert.deepEqual([counting.said.as.length, counting.said.twice.length, counting.said.gone.length, counting.answers.length], [0, 1, 1, 8], JSON.stringify(counting));
    assert.equal(lastTest().stations.own.notes.find((n) => /twice, or gone/.test(n.name)).says, 'It noticed the second one, and it noticed that it was gone. About the film as it is it said nothing, and that is right.');
    assert.deepEqual(ways.versions.map((v) => v.saw?.length ?? null), [null, 4, 4], 'its first picture and three moments of each clip');
    const { facts } = lastTest().stations.inspect;
    assert.ok(facts.faults.filter((f) => !f.left).length >= 5 && facts.faults.every((f) => f.left || f.found), JSON.stringify(facts.faults));
  } finally {
    clearInterval(feed);
    pretendStations(null);
    process.env.NOSTALGIA_DRAWER = 'off';
  }
});
