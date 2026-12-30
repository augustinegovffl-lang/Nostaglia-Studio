// The three short tests, made with one button: the old seconds next to the new ones, with what was measured, and how sharp this
// computer can film. Stand-ins make the pictures and clips, and a stand-in for the page draws the town.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
const tools = fakeTools(dir, '{}');
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const store = await import('../src/storage.js');
const { bestOf, strained, provedSizes, keepSizes } = await import('../src/sizes.js');
const { endOfTest } = await import('../src/tests.js');
const { startIn } = await import('../src/modes.js');
const { DIRECTED } = await import('../src/ready-stories.js');
const { asText, eyesLine, numbersOf, sizeLine } = await import('../public/tests-page.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); comfy.close(); });

async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const ff = (...args) => { const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
const secondsOf = async (url) => {
  const file = path.join(dir, 'got.mp4');
  fs.writeFileSync(file, Buffer.from(await (await fetch(base + url)).arrayBuffer()));
  return Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout);
};
async function until(done, what) {
  for (const end = Date.now() + 300000; Date.now() < end;) {
    const { body } = await call('GET', '/api/tests');
    if (done(body)) return body;
    await new Promise((r) => { setTimeout(r, 60); });
  }
  throw new Error(`${what} never happened`);
}
// A page that is open all the time and draws plain pictures.
function openPage() {
  const closed = new AbortController();
  const jpg = path.join(dir, 'plain.jpg');
  ff('-f', 'lavfi', '-i', 'color=0x2a9d8f:s=1080x1920', '-frames:v', '1', jpg);
  const plain = fs.readFileSync(jpg);
  const work = (async () => {
    while (!closed.signal.aborted) {
      const { drawing } = await (await fetch(`${base}/api/draw?page=p`, { signal: closed.signal })).json();
      if (!drawing) continue;
      for (let from = 0; from < drawing.frames; from += 24) {
        const count = Math.min(24, drawing.frames - from);
        await call('POST', `/api/draw/${drawing.id}/frames?page=p&from=${from}&count=${count}`, Buffer.concat(Array(count).fill(plain)), 'image/jpeg');
      }
    }
  })().catch((err) => { if (err.name !== 'AbortError') throw err; });
  return () => { closed.abort(); return work; };
}

test('the largest size is only suggested when it is worth it and the Mac stays well', () => {
  const GB = 2 ** 30;
  const size = (quality, seconds, detail, more) => ({ quality, seconds, detail, strained: false, unsteady: false, ...more });
  const all = [size('full', 60, 1), size('crisp', 75, 1.2), size('sharp', 100, 1.5), size('fine', 150, 1.8), size('finest', 210, 2)];
  assert.equal(bestOf(all), 'fine', 'the largest one takes too long');
  assert.equal(bestOf(all.map((s) => (s.quality === 'fine' ? { ...s, strained: true } : s))), 'sharp');
  assert.equal(bestOf(all.map((s) => (s.quality === 'full' ? s : { ...s, detail: 0.7 }))), 'full', 'larger, but there is nothing more to see');
  assert.equal(bestOf([size('full', 60, 1), { quality: 'crisp', error: 'no memory' }]), 'full');
  assert.equal(bestOf([]), null);
  assert.ok(strained({ before: 8 * GB, most: 20 * GB, total: 24 * GB, swapBefore: 0, swapMost: 3 * GB }), 'it went on on the disk');
  assert.ok(!strained({ before: 8 * GB, most: 20 * GB, total: 24 * GB, swapBefore: 2 * GB, swapMost: 2.4 * GB }));
  assert.ok(!strained(null), 'on other computers nothing is known');
});

test('one button makes the tests, next to the same seconds from before, and measures five clip sizes', async () => {
  const start = await call('GET', '/api/tests');
  assert.deepEqual(start.body.next, ['town', 'gaming', 'sizes'], 'there is no video yet for Gemma to look at');
  assert.ok(start.body.tests.every((t) => !t.after && !t.verdict));
  // What was made before the update: a town video, and a gaming video that still has its first picture.
  tools.setAnswer(JSON.stringify({ title: 'Out of gas', same: '', shots: Array.from({ length: 4 }, () => ({ title: 'x', picture: 'HERO waits by the old truck.', motion: 'HERO waves.' })) }));
  const { body: gaming } = await call('POST', '/api/projects', { idea: 'A cartoon man ran out of gas on a hill', sceneCount: 4, then: 'video', options: { kind: 'nostalgia' } });
  for (const end = Date.now() + 120000; ;) {
    assert.ok(Date.now() < end, 'the first picture was never made');
    const now = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === gaming.id);
    if (now && !['queued', 'running'].includes(now.status)) {
      assert.equal(now.status, 'done', now.error);
      const p = (await call('GET', `/api/projects/${gaming.id}`)).body;
      if (!p.toApprove.length) { assert.equal(p.oneTake?.next, 'near'); break; }
      await call('POST', `/api/projects/${gaming.id}/parts/approve`, {});
    }
    await new Promise((r) => { setTimeout(r, 60); });
  }
  const { body: town } = await call('POST', '/api/projects', { idea: 'In this town, the moon has to be switched on by hand, and today it is your turn.\nMy dad forgot it.', exact: true, wait: true, mode: 'town' });
  const old = store.getProject(town.id);
  old.scenes = [{ ...(old.scenes[0] ?? { id: store.newId() }), narration: 'In this town, the moon has to be switched on by hand, and today it is your turn.' }];
  store.saveProject(old);
  for (const [id, colour] of [[gaming.id, 'red'], [town.id, 'blue']]) {
    const to = path.join(store.projectDir(id), 'exports', 'old.mp4');
    fs.mkdirSync(path.dirname(to), { recursive: true });
    ff('-f', 'lavfi', '-i', `testsrc2=s=108x192:r=30:d=12`, '-f', 'lavfi', '-i', 'sine=frequency=300:duration=12', '-vf', `drawbox=c=${colour}:t=fill:w=40:h=40`, '-pix_fmt', 'yuv420p', to);
    const p = store.getProject(id);
    p.exports = [{ file: 'old.mp4', url: `/files/${id}/exports/old.mp4`, film: true, durationSec: 12, createdAt: '2026-12-27T00:00:00.000Z' }];
    store.saveProject(p);
  }

  const close = openPage();
  try {
    const from = comfy.log.length;
    // Somebody filmed the first part themselves just before. The tests wait for it, and don't film it once more.
    assert.equal((await call('POST', `/api/projects/${gaming.id}/runs`, { kind: 'take', sceneId: 'near' })).status, 202);
    assert.equal((await call('POST', '/api/tests', { what: 'start', only: 'gaming' })).status, 200);
    await until((now) => now.running?.step === 'Finishing what was started before' || !now.running, 'the tests to wait');
    await until((now) => !now.running, 'the gaming test');
    assert.equal((await call('POST', '/api/tests', { what: 'start' })).status, 200);
    assert.equal((await call('POST', '/api/tests', { what: 'start' })).status, 409, 'one at a time');
    const seen = new Set();
    const made = await until((now) => { if (now.running) seen.add(now.running.id); return !now.running; }, 'the end of the tests');
    assert.deepEqual([...seen], ['town', 'sizes']);
    const [first, second] = made.tests;
    for (const t of [first, second]) {
      assert.equal(t.error, null, t.id);
      assert.ok(Math.abs(await secondsOf(t.before) - 8) < 0.2, `${t.id}: 8 seconds of the old one`);
      const long = await secondsOf(t.after);
      assert.ok(long > 5.5 && long < (t.id === 'gaming' ? 8.2 : 16), `${t.id}: ${long} seconds of the new one`);
      assert.ok(t.took >= 0 && t.at && t.verdict === null, 'nobody has said yet whether it is good');
      assert.ok(Array.isArray(t.problems));
    }
    assert.deepEqual([first.width, first.height], [1080, 1920]);
    assert.ok(Math.abs(await secondsOf(first.after) - store.getProject(first.project).exports[0].durationSec) < 0.2, 'the whole film of the first three scenes, and not half a sentence');
    const story = store.getProject(first.project);
    assert.deepEqual(story.scenes.map((s) => s.narration), Object.values(DIRECTED)[0].slice(0, 3).map(([line]) => line));
    assert.deepEqual(second.tries, [0, 1], 'what was filmed before the test is not one of its tries');
    // The town is drawn and needs no model. Then two parts, one clip to warm up, five sizes with the same words and seed, and the best one
    // once more.
    const clips = comfy.log.slice(from).map((g) => Object.values(g).find((n) => n.inputs.num_frames)?.inputs).filter(Boolean);
    assert.equal(clips.length, 9);
    const sizes = clips.slice(3, 8);
    assert.deepEqual(sizes.map((c) => `${c.width}x${c.height}`), ['448x832', '512x896', '576x1024', '640x1152', '704x1280']);
    assert.equal(new Set(sizes.map((c) => `${c.seed} ${c.prompt} ${c.num_frames}`)).size, 1);
    assert.equal(made.sizes.sizes.length, 5);
    assert.ok(made.sizes.sizes.every((s) => s.url && s.detail > 0 && s.width && !s.strained));
    // The video itself did not change.
    assert.equal(store.getProject(gaming.id).exports.length, 1);
    assert.deepEqual(made.next, []);
    assert.equal(made.tests[2].waits, 'Cinematic Gaming Nostalgia');
    assert.equal((await call('POST', '/api/tests', { what: 'start' })).status, 409, 'nobody has looked at the second one');
  } finally {
    await close();
  }
});

test('the third test waits for somebody to look at the second or to want only this one, and tells the same idea with a story', async () => {
  // The older video of the same idea.
  const cat = store.saveProject({ id: store.newId(), title: 'First Delivery', idea: 'A claymation short about a nervous cat', mode: 'cartoon', options: { kind: 'memory' }, scenes: [], exports: [{ file: 'old.mp4', film: true, durationSec: 12, createdAt: '2026-12-27T00:00:00.000Z' }], createdAt: '2026-12-27T00:00:00.000Z' });
  const to = path.join(store.projectDir(cat.id), 'exports', 'old.mp4');
  fs.mkdirSync(path.dirname(to), { recursive: true });
  ff('-f', 'lavfi', '-i', 'testsrc2=s=108x192:r=30:d=12', '-pix_fmt', 'yuv420p', to);
  const from = comfy.log.length;
  const start = await call('POST', '/api/tests', { what: 'start', only: 'cartoon' });
  assert.deepEqual([start.status, start.body.running?.id, start.body.running?.of], [200, 'cartoon', 1], 'the second one has no verdict yet');
  const { tests: [, , third] } = await until((now) => !now.running, 'the cartoon test');
  assert.equal(third.error, null);
  assert.ok(third.after && third.verdict === null);
  assert.ok(Math.abs(await secondsOf(third.before) - 8) < 0.2);
  const p = store.getProject(third.project);
  assert.equal(p.scenes.length, 3, 'only the first scenes of the story are filmed');
  assert.equal(p.story.shape, 'three');
  assert.equal(comfy.log.slice(from).filter((g) => Object.values(g).some((n) => n.inputs.num_frames)).length, 3);
  assert.equal(store.getProject(cat.id).exports.length, 1);
  assert.ok(Math.abs(await secondsOf(third.after) - p.exports[0].durationSec) < 0.2, 'nobody can judge a joke that is cut off');

  // An update that tells the story better: the test is out of date and made anew, next to what somebody saw last. The video of last time stays.
  const file = path.join(store.dataDir(), 'tests.json');
  const all = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal((await call('GET', '/api/tests')).body.tests[2].old, false);
  fs.writeFileSync(file, JSON.stringify({ ...all, cartoon: { ...all.cartoon, told: 'as it was before', telling: 'as it was before', verdict: 'better' } }));
  assert.equal((await call('GET', '/api/tests')).body.tests[2].old, false, 'whoever liked it is not asked again');
  fs.writeFileSync(file, JSON.stringify({ ...all, cartoon: { ...all.cartoon, told: 'as it was before', telling: 'as it was before' } }));
  assert.equal((await call('GET', '/api/tests')).body.tests[2].old, true);
  assert.equal((await call('POST', '/api/tests', { what: 'start', only: 'cartoon' })).status, 200);
  const { tests: [, , anew] } = await until((now) => !now.running, 'the cartoon test once more');
  assert.deepEqual([anew.error, anew.old, anew.again], [null, false, true]);
  assert.notEqual(anew.project, third.project);
  assert.equal(store.getProject(third.project).exports.length, 1);
  assert.match(anew.before, /cartoon-last\.mp4$/);
});

test('a test ends with a scene, as near to 8 seconds as there is one', () => {
  assert.equal(endOfTest([2.1, 6.3, 9.4, 15]), 9.4);
  assert.equal(endOfTest([2.1, 7.2, 9.4]), 7.2);
  assert.equal(endOfTest([3, 14]), 8, 'none of its scenes ends near them');
  assert.equal(endOfTest([]), 8, 'an old film doesn\'t say when its scenes end');
});

test('Gemma looks at the oldest video about the cat, which has no plan, and what it notices decides nothing', async () => {
  const shots = ['The cat sits on the kitchen floor.', 'The cat rides a bicycle.', 'Two people wave.'].map((picture) => ({ title: 'x', picture, motion: 'The cat blinks.', line: 'He was nervous.' }));
  tools.setAnswer(JSON.stringify({ title: 'Nervous', same: '', shots }));
  const { body: made } = await call('POST', '/api/projects', { idea: 'A nervous cat on his first day', sceneCount: 3, then: 'video', options: { kind: 'memory', voice: '' } });
  for (const end = Date.now() + 240000; ;) {
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === made.id);
    if (run && !['queued', 'running'].includes(run.status)) { assert.equal(run.status, 'done', run.error); break; }
    assert.ok(Date.now() < end, 'the older video was never made');
    await new Promise((r) => { setTimeout(r, 60); });
  }
  store.saveProject({ ...store.getProject(made.id), title: 'Very old', mode: 'cartoon', createdAt: '2026-12-20T00:00:00.000Z' });
  const cat = { who: 'cat', looks: 'orange fur', where: 'left', size: 'large' };
  tools.setEyes([{ living: [cat], things: [] }, { living: [cat, cat], things: [] }]);
  const start = await call('POST', '/api/tests', { what: 'start' });
  assert.equal(start.body.running?.name, 'What Gemma sees', JSON.stringify(start.body));
  const { eyes, next } = await until((now) => !now.running, 'Gemma');
  assert.equal(eyes.error, null);
  assert.deepEqual([eyes.title, eyes.looked, eyes.hints], ['Very old', 2, [{ n: 2, text: 'It sees two cats, and there should be one cat.' }]], 'a scene with a crowd is left out');
  assert.ok(eyes.took >= 0 && !next.includes('eyes'));
  assert.equal(store.getProject(made.id).review, undefined);
  assert.match(eyesLine({ ...eyes, took: 70, mac: { most: 9 * 2 ** 30, total: 24 * 2 ** 30 } }), /^Gemma looked at 2 scenes of .Very old. in a minute\. The Mac used up to 9\.0 of 24 GB\.$/);
});

test('what was measured is said in plain words, also when something failed', () => {
  const GB = 2 ** 30;
  const mac = { before: 9 * GB, most: 19.6 * GB, total: 24 * GB, swapBefore: GB, swapMost: GB };
  const town = { id: 'town', n: 1, name: 'In This Town', after: 'x', took: 154, mac, credits: 131, voice: { name: 'Warren' }, length: 8, width: 1080, height: 1920, verdict: 'better', note: '' };
  assert.equal(numbersOf(town).join(' '), 'Making it took 3 minutes. The Mac used up to 19.6 of 24 GB. The voice took 131 credits of your ElevenLabs plan. It cost $0 on top. Warren speaks.');
  const gaming = { id: 'gaming', n: 2, name: 'Gaming', after: 'x', took: 723, filming: 611, clip: '576x1024', tries: [1, 2], mac, problems: ['Nothing moves from 3 to 4 seconds.'], length: 8, width: 1080, height: 1920 };
  assert.match(numbersOf(gaming).join(' '), /The filming alone took 10 minutes, in 576x1024, with 3 tries for two clips\./);
  const [usual, sharp] = [{ quality: 'full', width: 448, height: 832, seconds: 60, detail: 4 }, { quality: 'sharp', width: 576, height: 1024, seconds: 102, detail: 5, strained: true, mac }];
  assert.equal(sizeLine(sharp, usual), '576x1024: 25% more fine detail, takes 1.7 times as long. It was too much for the memory.');
  const text = asText({ tests: [town, gaming, { n: 3, name: 'Later', error: 'No picture.' }], sizes: { sizes: [usual, sharp, { quality: 'fine', width: 640, height: 1152, error: 'Out of memory.' }], best: 'full', proof: null } });
  assert.match(text, /I said: better\./);
  assert.match(text, /Test 3, Later: failed\. No picture\./);
  assert.match(text, /640x1152: this Mac could not film it\. Out of memory\./);
  assert.match(text, /Suggested: full\./);
});

test('only a person says that a test is better, and a new size is only used after somebody chose it', async () => {
  assert.equal((await call('PUT', '/api/tests/gaming', { verdict: 'great' })).status, 400);
  assert.equal((await call('PUT', '/api/tests/nothing', { verdict: 'better' })).status, 404);
  const { body } = await call('PUT', '/api/tests/gaming', { verdict: 'worse', note: '  the arm  looks odd ' });
  assert.deepEqual([body.tests[1].verdict, body.tests[1].note], ['worse', 'the arm looks odd']);
  assert.equal(body.tests[2].waits, null);
  // Made again, both parts are filmed anew, and it stands next to what they saw last time.
  const was = fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'tests', 'gaming-after.mp4'));
  // "Film the rest by itself" is ticked in that video. The test still makes its own two parts and nothing else.
  const film = (await call('GET', '/api/tests')).body.tests[1].project;
  assert.equal((await call('PUT', `/api/projects/${film}/take`, { goOn: true })).status, 200);
  assert.equal((await call('POST', '/api/tests', { what: 'start', only: 'gaming' })).status, 200);
  const again = (await until((now) => !now.running, 'the second round')).tests[1];
  assert.deepEqual(['parts', 'aims'].map((k) => Object.keys(store.getProject(film).oneTake[k])), [['near', 'wow'], ['near', 'wow']]);
  assert.deepEqual([again.error, again.again, again.verdict, again.before, again.tries, again.earlier], [null, true, null, '/files/tests/gaming-last.mp4', [1, 1], false]);
  assert.ok(was.equals(Buffer.from(await (await fetch(base + again.before)).arrayBuffer())));
  // A test from before an update that films it in another way is out of date, so it is offered again without anybody saying that it is bad.
  const file = path.join(process.env.NOSTALGIA_DATA_DIR, 'tests.json');
  const kept = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual([kept.gaming.way, again.old], ['near', false]);
  fs.writeFileSync(file, JSON.stringify({ ...kept, gaming: { ...kept.gaming, way: undefined } }));
  const update = (await call('GET', '/api/tests')).body;
  assert.deepEqual([update.tests[1].old, update.next.includes('gaming'), update.tests[0].old], [true, true, false]);
  fs.writeFileSync(file, JSON.stringify(kept));
  const size = (quality, seconds) => ({ quality, seconds, detail: 1, strained: false, unsteady: false });
  const sizes = [size('full', 60), size('crisp', 70), size('sharp', 100), size('fine', 200)];
  keepSizes({ sizes, best: 'sharp', proof: null });
  assert.deepEqual(provedSizes().map((s) => s.id), ['full'], 'not without the longer clip');
  assert.equal((await call('PUT', '/api/tests/size', { quality: 'sharp' })).status, 400);
  keepSizes({ sizes, best: 'sharp', proof: { quality: 'sharp', seconds: 250 } });
  assert.deepEqual(provedSizes().map((s) => [s.id, s.times]), [['full', 1], ['crisp', 1.2], ['sharp', 1.7]]);
  assert.equal(startIn({ mode: 'cartoon' }).options.quality ?? 'full', 'full');
  assert.equal((await call('PUT', '/api/tests/size', { quality: 'sharp' })).status, 200);
  assert.equal(startIn({ mode: 'cartoon' }).options.quality, 'sharp');
  assert.equal((await call('PUT', '/api/tests/size', { quality: 'full' })).status, 200);
  assert.equal(startIn({ mode: 'cartoon' }).options.quality ?? 'full', 'full');
});
