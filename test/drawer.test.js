// The page that the app opens by itself to draw a 3D film, in a browser without a window, see src/drawer.js. Small programs stand in for the
// browsers here, one of each kind of trouble.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sandbox } from './helpers.js';

const dir = sandbox();
process.env.COMFY_URL = 'http://127.0.0.1:9';
Object.assign(process.env, { NOSTALGIA_DRAWER_AFTER_MS: '100', NOSTALGIA_DRAWER_REST_MS: '700' });
const { createServer } = await import('../server.js');
const { drawClip } = await import('../src/draw.js');
const { drawerIsOpen, drawsAlone, endForgottenDrawer, known, closeDrawer } = await import('../src/drawer.js');
const { probe } = await import('../src/film.js');
const { programs } = await import('../src/ends.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(async () => { await closeDrawer(); server.closeAllConnections(); server.close(); });

const [picture, opened] = [path.join(dir, 'frame.jpg'), path.join(dir, 'opened')];
spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=180x320', '-frames:v', '1', picture]);
const browsers = async (...hows) => {
  await closeDrawer();
  process.env.NOSTALGIA_DRAWER = hows.map((how) => {
    const file = path.join(dir, how.replace(':', '-'));
    fs.writeFileSync(file, `#!/bin/sh\nexec "${process.execPath}" "${fileURLToPath(new URL('./fake-browser.mjs', import.meta.url))}" "${how}" "${dir}" "${opened}" "$@"\n`, { mode: 0o755 });
    return file;
  }).join(',');
  fs.rmSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'drawer.json'), { force: true });
  fs.writeFileSync(opened, '');
};
const all = () => fs.readFileSync(opened, 'utf8').split('\n').filter(Boolean);
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
let n = 0;
async function film(seconds = 1, onProgress = () => {}) {
  const file = path.join(dir, `clip-${n += 1}.mp4`);
  await drawClip({ stage: {}, cast: {}, look: 'toys', width: 180, height: 320, fps: 24, seconds }, file, { check: () => {}, onProgress });
  return probe(file);
}
const get = async (url) => (await fetch(base + url)).json();
const during = async (env, work) => { Object.assign(process.env, env); try { return await work(); } finally { for (const k of Object.keys(env)) delete process.env[k]; } };

test('without an open page the app opens a browser by itself, draws in it, and closes it when nothing is left', async () => {
  await browsers('draws');
  assert.equal(drawsAlone(), 'maybe', 'nobody has tried it yet');
  const { seconds, width, height } = await film(2);
  assert.deepEqual([Math.round(seconds), width, height], [2, 180, 320]);
  assert.equal(drawsAlone(), 'yes');
  const { ok, chip, drew } = known().draws;
  assert.deepEqual([ok, chip, drew.pictures, drew.width], [true, 'Apple M5 Pro', 40, 180], 'what is known about it');
  assert.ok(drew.each > 0 && drew.speed > 0);
  assert.ok(drawerIsOpen(), 'the next shot follows at once');
  const drawing = path.join(process.env.NOSTALGIA_DATA_DIR, 'drawer.pid');
  const pid = Number(fs.readFileSync(drawing, 'utf8'));
  assert.ok((await programs()).some((p) => p.pid === pid));
  for (let i = 0; i < 100 && (drawerIsOpen() || fs.existsSync(drawing)); i += 1) await wait(50);
  assert.ok(!drawerIsOpen(), 'it needs a lot of memory, so it goes when nothing is drawn');
  await wait(200);
  assert.ok(!(await programs()).some((p) => p.pid === pid && !/defunct/.test(p.command)));
  for (let i = 0; i < 60 && fs.existsSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'drawer', 'draws')); i += 1) await wait(50);
  assert.ok(!fs.existsSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'drawer', 'draws')), 'its folder is gone');
});

test('once it has worked, the open page has nothing to draw any more', async () => {
  await browsers('draws');
  await film();
  const page = new AbortController();
  let given = null;
  const asks = fetch(`${base}/api/draw?page=mine`, { signal: page.signal }).then((r) => r.json()).then(({ drawing }) => { given = drawing; }, () => {});
  await wait(100);
  await film();
  assert.equal(given, null);
  page.abort();
  await asks;
  assert.equal((await get('/api/status')).alone, true);
  const { kinds } = await get('/api/lab');
  assert.equal(kinds.find((k) => k.id === 'town').page, false, 'so nobody is told to leave the page open');
});

test('before that, an open page draws as it always did, and one that is closed in the middle is taken over', async () => {
  await browsers('draws');
  const frame = fs.readFileSync(picture);
  const asks = get('/api/draw?page=mine');
  await wait(50);
  const clip = film();
  const { drawing: job } = await asks;
  assert.ok(job, 'it gets the shot at once');
  await fetch(`${base}/api/draw/${job.id}/frames?page=mine&from=0&count=8`, { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: Buffer.concat(Array(8).fill(frame)) });
  await wait(400);
  assert.ok(!drawerIsOpen(), 'nothing is opened while it draws');
  assert.equal((await get('/api/lab')).kinds.find((k) => k.id === 'town').page, true);
  const left = await fetch(`${base}/api/draw/left?page=mine`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(left.status, 200);
  assert.equal(Math.round((await clip).seconds), 1);
  assert.deepEqual(all(), ['draws']);
});

test('a page that falls asleep in the middle of a shot doesn\'t hold it up', async () => {
  await browsers('draws');
  const asks = get('/api/draw?page=sleeps');
  await wait(50);
  const began = Date.now();
  const clip = film();
  assert.ok((await asks).drawing);
  assert.equal(Math.round((await clip).seconds), 1);
  assert.ok(Date.now() - began > 7500, 'it gets a while before somebody else draws');
  assert.deepEqual(all(), ['draws']);
});

test('a browser that can\'t do it is left alone, and the next one gets the shot', async () => {
  await browsers('silent', 'flat', 'slow', 'fails', 'draws');
  await during({ NOSTALGIA_DRAWER_MS: '1500' }, () => film());
  assert.deepEqual(all(), ['silent', 'flat', 'slow', 'fails', 'draws']);
  const k = known();
  assert.deepEqual(Object.values(k).map((w) => w.ok), [false, false, false, false, true]);
  assert.match(k.silent.why, /never answered/);
  assert.match(k.flat.why, /can't draw in 3D/);
  assert.match(k.slow.why, /without the graphics chip \(Google SwiftShader\)/);
  assert.match(k.fails.why, /could not draw: no such thing/);
  assert.ok(k.silent.until > Date.now() + 6 * 24 * 3600 * 1000);
  await closeDrawer();
  await film();
  assert.deepEqual(all().slice(5), ['draws'], 'the next time it is taken first');
});

test('one that falls over begins the shot once more, and one that always does is left alone', async () => {
  await browsers('falls:2');
  assert.equal(Math.round((await film()).seconds), 1);
  assert.deepEqual([all().length, known()['falls-2'].ok, drawsAlone()], [3, true, 'yes']);
  await closeDrawer();
  // It has worked before, so it is only the Mac that was too busy, and gets another chance after an hour.
  fs.writeFileSync(opened, '');
  fs.writeFileSync(process.env.NOSTALGIA_DRAWER, fs.readFileSync(process.env.NOSTALGIA_DRAWER, 'utf8').replace('falls:2', 'falls:9'));
  await assert.rejects(during({ NOSTALGIA_DRAW_WAIT_MS: '2500' }, () => film()), (err) => err.page === true && /has to stay open/.test(err.message));
  assert.equal(all().length, 3);
  const { ok, until, drew } = known()['falls-2'];
  assert.ok(!ok && drew && until > Date.now() + 50 * 60000 && until < Date.now() + 70 * 60000);
  assert.equal(drawsAlone(), 'no', 'so an open page draws again');
  const asks = get('/api/draw?page=mine');
  await wait(50);
  const clip = film();
  const { drawing: job } = await asks;
  assert.ok(job);
  await fetch(`${base}/api/draw/${job.id}/frames?page=mine&from=0&count=${job.frames}`, { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: Buffer.concat(Array(job.frames).fill(fs.readFileSync(picture))) });
  assert.equal(Math.round((await clip).seconds), 1);
});

test('when the graphics chip lets go in the middle of a scene, a new browser draws it once more, and somebody hears only of the second time', async () => {
  // The first one draws a whole shot, so it is known that it can. The second one loses the chip, and the third one draws again.
  await browsers('loses:2');
  await film();
  await closeDrawer();
  const parts = [];
  assert.equal(Math.round((await film(2, (part) => parts.push(part))).seconds), 2);
  assert.deepEqual([all().length, parts], [3, [1, 1, 2, 3, 4, 5, 6].map((x) => x / 6)], 'from its first picture');
  assert.ok(known()['loses-2'].ok);
  await film();
  assert.equal(all().length, 3, 'the same one goes on with the next shot');
  await closeDrawer();
  // Twice in one shot.
  fs.writeFileSync(opened, 'loses:9\n');
  fs.writeFileSync(process.env.NOSTALGIA_DRAWER, fs.readFileSync(process.env.NOSTALGIA_DRAWER, 'utf8').replace('loses:2', 'loses:9'));
  await assert.rejects(film(), /could not draw this shot \(the graphics chip has let go of it\)/);
  assert.deepEqual([all().length, drawsAlone()], [3, 'yes'], 'the browser is not to blame, and draws the next shot');
});

test('one that stops in the middle of a scene is ended', async () => {
  await browsers('stuck', 'draws');
  await during({ NOSTALGIA_DRAWER_STUCK_MS: '600' }, () => film());
  assert.deepEqual(all(), ['stuck', 'stuck', 'stuck', 'draws']);
  assert.match(known().stuck.why, /stopped in the middle/);
});

test('a Mac that is closed in the middle of a scene goes on where it was as soon as it is opened', async () => {
  await browsers('calm');
  const parts = [];
  const closed = (part) => {
    parts.push(part);
    if (parts.length === 2) mock.timers.enable({ apis: ['Date'], now: Date.now() + 8 * 3600 * 1000 }); // the whole night
  };
  try {
    assert.equal(Math.round((await film(2, closed)).seconds), 2);
  } finally {
    mock.timers.reset();
  }
  assert.deepEqual(parts, [1, 2, 3, 4, 5, 6].map((x) => x / 6), 'no picture is drawn a second time');
  assert.deepEqual([all(), known().calm.ok], [['calm'], true]);
});

test('the emergency stop of the Autopilot closes it at once, and doesn\'t wait until it has rested', async () => {
  await browsers('draws');
  await during({ NOSTALGIA_DRAWER_REST_MS: '60000' }, async () => {
    await film();
    assert.ok(drawerIsOpen());
    const pid = Number(fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'drawer.pid'), 'utf8'));
    const said = await fetch(`${base}/api/autopilot/emergency`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(said.status, 200);
    assert.ok(!drawerIsOpen());
    assert.ok(!(await programs()).some((p) => p.pid === pid && !/defunct/.test(p.command)));
  });
});

test('what is left of a crash is ended when the app is opened again, and nothing else', async () => {
  await closeDrawer();
  const file = path.join(process.env.NOSTALGIA_DATA_DIR, 'drawer.pid');
  const sleeper = (...more) => spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)', ...more], { stdio: 'ignore' });
  const [left, other] = [sleeper('http://127.0.0.1:1/drawer.html?key=x'), sleeper()];
  const over = new Promise((r) => { left.once('exit', () => r('ended')); });
  await wait(200);
  fs.writeFileSync(file, String(other.pid));
  await endForgottenDrawer();
  assert.ok(!fs.existsSync(file) && other.exitCode === null && other.signalCode === null, 'its number belongs to another program now');
  fs.writeFileSync(file, String(left.pid));
  await endForgottenDrawer();
  assert.equal(await Promise.race([over, wait(3000).then(() => 'still there')]), 'ended');
  other.kill();
});

test('a lock that was left when the Mac went out in the middle of a drawing holds nothing up', async () => {
  await browsers('draws');
  await wait(1700); // the folder of the one before is gone by then
  const own = path.join(process.env.NOSTALGIA_DATA_DIR, 'drawer', 'draws');
  fs.mkdirSync(own, { recursive: true });
  fs.symlinkSync('this-mac-on-another-network-4711', path.join(own, 'SingletonLock')); // it leads nowhere, as in Chrome
  await film();
  assert.deepEqual([all(), known().draws.ok], [['draws'], true], 'it was opened once, and drew');
});

test('nobody else can speak for it, and the script for Safari\'s engine can be read', async () => {
  const said = await (await fetch(`${base}/api/draw/hello?drawer=wrong`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chip: 'x' }) })).json();
  assert.equal(said.open, false);
  assert.equal((await get('/api/draw?page=x&drawer=wrong')).over, true);
  assert.equal(spawnSync(process.execPath, ['--check', fileURLToPath(new URL('../scripts/drawer-webkit.js', import.meta.url))]).status, 0);
});
