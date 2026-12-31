// A quick picture of a film is the average of more moments than a calm one, so that what moves is one soft stripe and not a few thin lines beside each other.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { sandbox } from './helpers.js';

const dir = sandbox();
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500', NOSTALGIA_SCENES: '270x480x48x6' });
const { ENOUGH, momentsOf, MOST, wayOf } = await import('../public/composite/moments.js');
const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
const { eyesOf } = await import('../public/composite/you.js');

const VIEW = { horizon: 0.44, eye: 1.62, fov: 70 };
const OPEN = 1 / 96; // half of a picture, 48 of them in a second
const CRATE = { id: 'crate', name: 'A crate', kind: 'picture', original: [{ file: 'crate.png' }], width: 400, height: 400, alpha: true, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 } };
const video = { id: 'quick', kit: { crate: CRATE } };
const sceneOf = (more) => cleanScene({ ...blankScene(), background: { colour: '#402018' }, view: VIEW, seconds: 6, ...more });
const crate = (keys, way = 'steady') => ({ id: 'c', asset: 'crate', name: 'A crate', tall: 1, way, keys });

test('somebody who stands there gets the usual number, and who turns their head gets as many as it needs', () => {
  const does = [{ what: 'look', at: 'ahead', seconds: 2 }, { what: 'look', at: 'feet', seconds: 2 }, { what: 'look', at: 'ahead', seconds: 2 }];
  const plan = planOf(video, sceneOf({ camera: { kind: 'you' }, you: { wait: 0, does: does.map((d, i) => ({ id: `d${i}`, ...d })) } }));
  const at = (t, passes = 6) => momentsOf(plan, t, passes, OPEN);
  for (const t of [0, 0.5, 1.2, 1.7]) assert.equal(at(t), 6, `calm at ${t} s`);
  // The quickest moment of the look down to the feet.
  const speed = (t) => Math.abs(eyesOf(plan, t + 0.01).pitch - eyesOf(plan, t - 0.01).pitch);
  const quick = Array.from({ length: 200 }, (_, i) => 2 + i / 100).reduce((a, b) => (speed(b) > speed(a) ? b : a));
  assert.ok(at(quick) > 9 && at(quick) <= 6 * MOST, `${at(quick)} at ${quick} s`);
  assert.equal(at(quick, 1), 1, 'a single moment stays one');
  assert.ok(Math.abs(at(quick, 3) - at(quick) / 2) <= 1, 'a rough film gets more of them in the same way');
  assert.equal(momentsOf({ ...plan, seen: { yaw: 0, pitch: -60, fov: 70 } }, quick, 6, OPEN), 6, 'whoever paints the place anew sees it as it is');
  // How far everything goes is about how far the eyes have turned.
  const turned = Math.abs(eyesOf(plan, quick + OPEN / 2).pitch - eyesOf(plan, quick - OPEN / 2).pitch) * (Math.PI / 180) * (0.5 / Math.tan((35 * Math.PI) / 180)) * (16 / 9);
  assert.ok(wayOf(plan, quick, OPEN) > turned && wayOf(plan, quick, OPEN) < 2.2 * turned, `${wayOf(plan, quick, OPEN)} and ${turned}`);
});

test('something that goes by quickly close to the camera gets them too, and only while it is seen', () => {
  const plan = planOf(video, sceneOf({ things: [crate([{ t: 0, side: -6, far: 3 }, { t: 2, side: 6, far: 3 }])] }));
  const fast = momentsOf(plan, 1, 6, OPEN);
  // 6 metres in a second, 3 metres away: 1 / 96 s of it is 2.5 % of a picture that shows 2.36 metres there.
  assert.ok(Math.abs(wayOf(plan, 1, OPEN) - 0.0265) < 0.003, `${wayOf(plan, 1, OPEN)}`);
  assert.equal(fast, Math.ceil((6 * wayOf(plan, 1, OPEN)) / ENOUGH));
  assert.equal(momentsOf(plan, 0.05, 6, OPEN), 6, 'still outside');
  assert.equal(momentsOf(plan, 4, 6, OPEN), 6, 'long gone');
  const slow = planOf(video, sceneOf({ things: [crate([{ t: 0, side: -1, far: 6 }, { t: 6, side: 1, far: 6 }])] }));
  assert.equal(momentsOf(slow, 3, 6, OPEN), 6);
});

// Hands that swing up beside the body, or reach out for something, get further in one picture than anything else, and only what draws them knows how far.
test('the viewer\'s own hands get as many as they need, where they are drawn', () => {
  const plan = planOf(video, sceneOf({ camera: { kind: 'you' }, you: { wait: 0, does: [{ id: 'd0', what: 'look', at: 'ahead', seconds: 6 }] } }));
  // Half a metre before the eyes, and a little below them. up: how many metres it goes up in a second.
  const hand = (up, side = 0.1) => ({ hands: (t) => [{ side, far: 0.5, above: 1.4 + up * (t - 1) }] });
  assert.equal(momentsOf(plan, 1, 6, OPEN), 6);
  assert.equal(momentsOf(plan, 1, 6, OPEN, hand(0.2)), 6, 'a calm one needs no more');
  // A metre in a second, half a metre away: 1 / 96 s of it is 2.6 % of a picture that shows 0.39 metres there.
  assert.ok(Math.abs(wayOf(plan, 1, OPEN, hand(1)) - 0.0265) < 0.003, `${wayOf(plan, 1, OPEN, hand(1))}`);
  assert.equal(momentsOf(plan, 1, 6, OPEN, hand(1)), Math.ceil((6 * wayOf(plan, 1, OPEN, hand(1))) / ENOUGH));
  assert.equal(momentsOf(plan, 1, 6, OPEN, hand(1, 0.9)), 6, 'nobody sees it beside the picture');
  assert.equal(momentsOf(plan, 1, 1, OPEN, hand(1)), 1);
});

test('thin bright lines that go by quickly become soft stripes', { skip: BROWSER ? false : 'needs a browser without a window' }, async () => {
  const { createServer } = await import('../server.js');
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  test.after(() => { server.close(); server.closeAllConnections(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, body, type = 'application/json') => (await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : JSON.stringify(body) })).json();
  const { drawScene } = await import('../src/composite/film.js');
  const { getProject } = await import('../src/storage.js');
  const FF = process.env.FFMPEG_PATH || 'ffmpeg';
  const place = path.join(dir, 'lines.png');
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=0x181818:s=720x1280,drawgrid=x=45:y=-9:w=90:h=3000:t=4:c=white', '-frames:v', '1', '-pix_fmt', 'rgb24', place]).status, 0);
  const { id: tray } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${tray}?name=lines.png`, fs.readFileSync(place), 'application/octet-stream');
  const background = (await call('PUT', `/api/library/trays/${tray}`, { type: 'place' })).added[0];
  const project = getProject((await call('POST', '/api/composites', { title: 'Lines', uses: [], background, seconds: 1 })).id);
  // Within a tenth of a second from one side to the other, in the middle of which the lines go 25 points while one picture is open.
  const scene = cleanScene({ ...blankScene(), background: project.scenes[0].composite.background, view: { ...VIEW, fov: 30 }, seconds: 1, camera: { kind: 'own', keys: [{ t: 0.25, yaw: -5 }, { t: 0.35, yaw: 5 }] } });
  project.scenes[0].composite = scene;
  const swings = async (passes) => {
    const film = path.join(dir, `${passes}.mkv`);
    await drawScene(project, project.scenes[0], film, { from: 14 / 48, to: 15 / 48, passes, codec: ['-c:v', 'ffv1', '-pix_fmt', 'gbrp'] });
    const { stdout } = spawnSync(FF, ['-v', 'error', '-i', film, '-frames:v', '1', '-vf', 'crop=140:60:65:60,scale=140:1:flags=area', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1e8 });
    const row = [...stdout];
    // How often it gets brighter again by more than an eighth of its brightest point.
    const step = Math.max(...row) / 8;
    let [low, high, up, count] = [row[0], row[0], false, 0];
    for (const v of row) {
      if (up) { if (v > high) high = v; else if (high - v > step) { up = false; low = v; } } else if (v < low) low = v; else if (v - low > step) { up = true; high = v; count += 1; }
    }
    return { count, row };
  };
  assert.ok(momentsOf(planOf(project, scene), 14 / 48, 6, OPEN) > 20);
  const soft = await swings(6);
  assert.ok(soft.count >= 3 && soft.count <= 5, `one soft stripe for each of the four lines there, and not ${soft.count}: ${soft.row}`);
});
