// Eyes that look away from the bright evening sky, down into the dark grass, get used to it: the picture gets brighter within a second, and as it was as soon as
// the sky is there again. The opening of a scene, a film as background and a place that is painted stay as they are to the last point.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';

const dir = sandbox();
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
const { behindDoor, BRIGHTER, duskOf, usedTo } = await import('../public/composite/dark.js');
const { fadesOf, filmProblems } = await import('../src/checks.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { turnsOf } = await import('../public/composite/steady.js');
const { carAt, eyesOf } = await import('../public/composite/you.js');
const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
const VIEW = { horizon: 0.44, eye: 1.62, fov: 70 };
const video = { id: 'dark', kit: {} };
const sceneOf = (does, seconds, more = {}) => cleanScene({ ...blankScene(), background: { colour: '#402018' }, view: VIEW, seconds, camera: { kind: 'you' }, you: { wait: 0, does: does.map((d, i) => ({ id: `d${i}`, ...d })) }, ...more });
const DOWN = [{ what: 'look', at: 'ahead', seconds: 1 }, { what: 'look', at: 'feet', seconds: 3 }, { what: 'look', at: 'ahead', seconds: 3 }];

// How fast the head turns at a moment, in degrees a second.
const turning = (plan, t) => { const [a, b] = [eyesOf(plan, t - 0.01), eyesOf(plan, t + 0.01)]; return Math.hypot((b.yaw - a.yaw) * Math.cos((b.pitch * Math.PI) / 180), b.pitch - a.pitch) / 0.02; };
// How much the light changes from one moment to the next, where 1 is twice as much of it: the most of it at once, while the head turns and while it is calm.
function changes(plan, step = 1 / 24) {
  const most = { turning: 0, calm: 0 };
  for (let t = step; t < plan.seconds; t += step) {
    const by = Math.abs(Math.log2((1 + BRIGHTER * usedTo(plan, t)) / (1 + BRIGHTER * usedTo(plan, t - step))));
    const how = turning(plan, t - step / 2) > 25 ? 'turning' : 'calm';
    most[how] = Math.max(most[how], by);
  }
  return most;
}

test('eyes get used to the dark when no sky is before them, and to the light again', () => {
  const plan = planOf(video, sceneOf(DOWN, 7));
  const at = (t) => usedTo(plan, t);
  for (const t of [0, 0.5, 1]) assert.equal(at(t), 0, `with the sky before them, at ${t} s`);
  const [down, up, ...more] = turnsOf(plan);
  assert.ok(down && up && !more.length);
  const [first, last] = [(x) => x.from + 0.35 * (x.to - x.from), (x) => x.from + 0.65 * (x.to - x.from)];
  assert.ok(at(first(down)) < 0.05 && at(down.to) > 0.95 && at(up.from) > 0.95, 'as long as the sky is still there it stays as it is, and it is done when they have arrived');
  assert.ok(at(last(up)) < 0.05 && at(7) < 0.01, 'before the sky is there again it is done as well');
  const { turning: most, calm } = changes(plan);
  assert.ok(most < 0.5 && calm < 0.02, `nobody sees it change while they look at something: ${calm.toFixed(3)} at once, and ${most.toFixed(3)} while the head turns`);
  assert.ok(BRIGHTER > 1.8 && BRIGHTER <= 2.4, 'enough to see what the own hand does at a door in the evening, and still an evening');
  // The grass of an evening, a dark forest, a street by day.
  assert.deepEqual([0.01, 0.05, 0.19].map(duskOf).map((v) => Math.round(v * 100) / 100), [1, 0.5, 0]);
});

test('whoever looks down slowly gets used to it a moment after the look', () => {
  // Down to the own feet in three seconds, and as slowly up again. No turn of that is quick.
  const pitch = (t) => -50 * Math.max(0, Math.min(1, t < 5 ? (t - 1) / 3 : (9 - t) / 3));
  const plan = planOf(video, cleanScene({ ...blankScene(), background: { colour: '#402018' }, view: VIEW, seconds: 10, camera: { kind: 'led', eyes: Array.from({ length: 240 }, (_, i) => [0, 0, 0, 0, pitch(i / 24), 0]) } }));
  assert.deepEqual(turnsOf(plan), []);
  const at = (t) => usedTo(plan, t);
  assert.ok(at(1) < 0.01 && at(2.3) > 0.05 && at(2.3) < 0.8 && at(4.5) > 0.97, [1, 2.3, 4.5].map(at).join());
  assert.ok(at(7.5) < 0.9 && at(7.5) > 0.05 && at(9.8) < 0.03, [7.5, 9.8].map(at).join());
  assert.ok(changes(plan).calm < 0.12, 'gently: nothing flickers');
});

test('a scene that goes on begins as bright as the one before ended', () => {
  // The head is lowered a little, so there is some sky left. Then the eyes are used to the dark by half.
  const first = sceneOf([{ what: 'wait', seconds: 1 }], 1, { you: { wait: 0, start: { side: 0, far: 0, turn: 0, yaw: 0, pitch: -20 }, does: [{ id: 'a', what: 'wait', seconds: 1 }] } });
  const [before, next] = [planOf(video, first), planOf(video, cleanScene({ ...onwardFrom(video, first), seconds: 4 }))];
  const ends = usedTo(before, before.seconds);
  assert.ok(ends > 0.1 && ends < 0.9, `${ends}`);
  assert.ok(Math.abs(ends - usedTo(next, 0)) < 0.006, `${ends} and then ${usedTo(next, 0)}`);
  assert.equal(cleanScene({ ...first, you: { ...first.you, start: { side: 0, far: 0, turn: 0, used: 7 } } }).you.start.used, 1);
  assert.equal(cleanScene({ ...first, you: { ...first.you, start: { side: 0, far: 0, turn: 0, used: 0 } } }).you.start.used, undefined, 'in the light nothing has to be known about it');
});

test('a video that slowly gets dark at its end was made like that, and everywhere else a picture in which nothing can be seen is a fault', () => {
  const faded = fadesOf([{ from: 0, to: 5, fade: { in: 1 } }, { from: 5, to: 40 }, { from: 40, to: 54, fade: { out: 2.6 } }]);
  assert.deepEqual(faded.map((p) => p.map((v) => Math.round(v * 10) / 10)), [[0, 1], [51.4, 54]]);
  const found = (dark, more) => filmProblems({ dark, frozen: [], jumps: [], cuts: [], flashes: [], seconds: 54, sound: { loudness: -14, peak: -2, silent: [] } }, more).filter((p) => p.what === 'dark').map((p) => p.from);
  const [comes, inside, goes, early] = [{ from: 0, to: 0.7 }, { from: 21, to: 22 }, { from: 53.1, to: 54.1 }, { from: 49, to: 54 }];
  assert.deepEqual(found([comes, inside, goes], { faded }), [21]);
  assert.deepEqual(found([early], { faded }), [49], 'it was dark long before that');
  assert.deepEqual(found([comes, inside, goes], {}), [0, 21, 53.1], 'nobody planned any of it');
});

test('on a measured way the first picture stays as somebody has seen it, and only what is darker than that gets brighter', () => {
  // Out over the road, down at the own feet, and up into the sky.
  const pitch = (t) => (t < 1 ? -14 : t < 1.6 ? -14 - 44 * ((t - 1) / 0.6) : t < 4 ? -58 : t < 4.8 ? -58 + 58 * ((t - 4) / 0.8) : 0);
  const plan = planOf(video, cleanScene({ ...blankScene(), background: { colour: '#402018' }, view: VIEW, seconds: 7, camera: { kind: 'led', eyes: Array.from({ length: 7 * 24 }, (_, i) => [0, 0, 0, 0, pitch(i / 24), 0]) } }));
  const at = (t) => usedTo(plan, t);
  assert.ok([0, 0.5, 1].every((t) => at(t) < 0.03), `the first picture, and as long as nothing is darker: ${[0, 0.5, 1].map(at).join()}`);
  assert.ok(at(1.9) > 0.6 && at(3.9) > 0.97, [1.9, 3.9].map(at).join());
  assert.ok(at(6) < 0.01 && at(7) < 0.01, 'the bright sky at the end is no brighter than it was painted');
  let last = at(0);
  for (let t = 0.02; t <= 7; t += 0.02) { assert.ok(Math.abs(at(t) - last) < 0.08, `at ${t.toFixed(2)} s from ${last} to ${at(t)}`); last = at(t); }
});

test('whoever still sits behind the shut door of their car sees the evening in its window as it was', () => {
  // They look at the handle, open the door, and look down again on their way out.
  const plan = planOf(video, sceneOf([{ what: 'look', at: 'ahead', seconds: 0.6 }, { what: 'out' }, { what: 'look', at: 'feet', seconds: 2 }], 8, { you: { wait: 0, car: { side: 'right' }, does: [{ id: 'a', what: 'look', at: 'ahead', seconds: 0.6 }, { id: 'b', what: 'out' }, { id: 'c', what: 'look', at: 'feet', seconds: 2 }] } }));
  const all = Array.from({ length: 80 }, (_, i) => ({ t: i / 10, open: carAt(plan, i / 10).open, shut: behindDoor(plan, i / 10), used: usedTo(plan, i / 10) }));
  const [handle, outside] = [all.filter((x) => x.open === 0), all.filter((x) => x.open > 50)];
  assert.ok(Math.max(...handle.map((x) => x.used)) > 0.7 && handle.every((x) => x.shut === 1), 'the look at the handle');
  assert.ok(Math.max(...outside.map((x) => x.used)) > 0.7 && outside.every((x) => x.shut === 0), 'and the one at their own shoes in the grass');
  all.forEach((x, i) => assert.ok(!i || (x.shut <= all[i - 1].shut && all[i - 1].shut - x.shut < 0.5), `at ${x.t} s`));
  // While the door opens and they look at their feet, the land outside gets brighter as well, but no faster than eyes get used to the dark anyway.
  const land = all.map((x) => x.used * (1 - x.shut)), fastest = (of) => Math.max(...of.map((v, i) => (i ? Math.abs(v - of[i - 1]) : 0)));
  assert.ok(fastest(land) <= fastest(all.map((x) => x.used)) + 0.01, `${fastest(land).toFixed(2)} at once`);
  assert.equal(behindDoor(planOf(video, sceneOf(DOWN, 7)), 3), 0, 'without a car');
});

test('a camera is not the eyes of somebody', () => {
  const plan = planOf(video, sceneOf(DOWN, 7));
  assert.equal(usedTo({ ...plan, seen: { yaw: 0, pitch: -60, fov: 70 } }, 3), 0, 'whoever paints the place anew sees it as it is');
  assert.equal(usedTo(planOf(video, sceneOf([], 4, { camera: { kind: 'still' } })), 3), 0);
});

test('it is seen: dark grass gets brighter, before the look nothing changes, and by day nothing ever does', { skip: BROWSER ? false : 'needs a browser without a window' }, async () => {
  const { createServer } = await import('../server.js');
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  test.after(() => { server.close(); server.closeAllConnections(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, body, type = 'application/json') => (await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : JSON.stringify(body) })).json();
  const { stillAt } = await import('../src/composite/film.js');
  const { getProject } = await import('../src/storage.js');
  const FF = process.env.FFMPEG_PATH || 'ffmpeg';
  // A place without anything in it: one colour all over, so every point of what is drawn has to be that colour, or the one that the eyes make of it.
  const seen = async (colour, t) => {
    const place = path.join(dir, `${colour}.png`);
    assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=0x${colour}:s=180x320`, '-frames:v', '1', '-pix_fmt', 'rgb24', place]).status, 0);
    const { id: tray } = await call('POST', '/api/library/trays', {});
    await call('POST', `/api/library/trays/${tray}?name=${colour}.png`, fs.readFileSync(place), 'application/octet-stream');
    const background = (await call('PUT', `/api/library/trays/${tray}`, { type: 'place' })).added[0];
    const project = getProject((await call('POST', '/api/composites', { title: colour, uses: [], background, seconds: 7 })).id);
    project.scenes[0].composite = sceneOf(DOWN, 7, { background: project.scenes[0].composite.background });
    const mean = async (at) => {
      const file = path.join(dir, `${colour}-${at}.png`);
      await stillAt(project, at, file, { width: 90, height: 160 });
      const { stdout } = spawnSync(FF, ['-v', 'error', '-i', file, '-vf', 'crop=60:60:15:0', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }); // above the own feet
      return [0, 1, 2].map((k) => { let sum = 0; for (let i = k; i < stdout.length; i += 3) sum += stdout[i]; return sum / (stdout.length / 3); });
    };
    return [await mean(t[0]), await mean(t[1])];
  };
  const [before, after] = await seen('241a10', [0.6, 3.8]);
  before.forEach((v, i) => assert.ok(Math.abs(v - [0x24, 0x1a, 0x10][i]) <= 3, `as it is: ${before}`));
  after.forEach((v, i) => assert.ok(v > before[i] * 1.5 && v < before[i] * 2.4, `${before} and then ${after}`));
  // By day the ground is bright enough, and the picture stays as it is.
  const [day, still] = await seen('787a76', [0.6, 3.8]);
  still.forEach((v, i) => assert.ok(Math.abs(v - day[i]) < 1.5, `${day} and then ${still}`));
});

test('in the evening somebody who gets out, and who picks something up, always sees their own hands and shoes', { skip: BROWSER ? false : 'needs a browser without a window' }, async () => {
  const { createServer } = await import('../server.js');
  const { stillAt } = await import('../src/composite/film.js');
  const { getProject } = await import('../src/storage.js');
  const { scenesOf } = await import('../src/mactest/first-person.js');
  const { focal, turned } = await import('../public/composite/moves.js');
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  test.after(() => { server.close(); server.closeAllConnections(); });
  const call = async (method, url, body, type = 'application/json') => (await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : JSON.stringify(body) })).json();
  const FF = process.env.FFMPEG_PATH || 'ffmpeg';
  // A plain block stands in the road, and the app puts the story around it on its own evening hill.
  const bring = async (name, type, colour, size) => {
    const file = path.join(dir, `${name}.png`);
    assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=0x${colour}:s=${size}`, '-frames:v', '1', '-pix_fmt', 'rgb24', file]).status, 0);
    const { id: tray } = await call('POST', '/api/library/trays', {});
    await call('POST', `/api/library/trays/${tray}?name=${name}.png`, fs.readFileSync(file), 'application/octet-stream');
    return (await call('PUT', `/api/library/trays/${tray}`, { type })).added[0];
  };
  const project = getProject((await call('POST', '/api/composites', { title: 'Evening', meeting: { vehicle: await bring('Block', 'vehicle', '406080', '600x360'), fuel: await bring('Tin', 'prop', '305070', '300x400') } })).id);
  const scenes = scenesOf(project);
  // The land in the window of the shut door is as bright while they look at the handle as it was in the first picture.
  project.scenes[0].composite = scenes.find((s) => s.title === 'Getting out').composite;
  const out = planOf(project, project.scenes[0].composite), [W, H] = [324, 576];
  const handle = Array.from({ length: 40 }, (_, i) => i / 10).filter((t) => carAt(out, t).open < 1).reduce((a, b) => (eyesOf(out, b).pitch < eyesOf(out, a).pitch ? b : a));
  assert.ok(usedTo(out, handle) > 0.9, 'they look down at the handle');
  // Where a spot of the land is in the picture, in parts of it.
  const seenAt = (t, [x, z]) => {
    const [e, f] = [eyesOf(out, t), focal(out.view)];
    const q = turned(e, [x - e.x, -(out.view.eye + e.y), e.z - z], true);
    return q[2] > -0.05 ? null : [0.5 - (((q[0] / q[2]) * f * H) / W), out.view.horizon + (q[1] / q[2]) * f];
  };
  // Those that are in both pictures, beside the post of the window and above the mirror.
  const land = [];
  for (let x = -6; x <= -1; x += 0.5) for (let z = 7; z <= 11; z += 0.5) {
    const [first, then] = [seenAt(0, [x, z]), seenAt(handle, [x, z])];
    if (first && then && first[0] > 0.04 && first[0] < 0.96 && first[1] < 0.62 && then[0] > 0.35 && then[0] < 0.96 && then[1] > 0.03 && then[1] < 0.22) land.push([x, z]);
  }
  const lightsAt = async (t) => {
    const file = path.join(dir, 'land.png');
    await stillAt(project, t, file, { width: W, height: H });
    const { stdout } = spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1e8 });
    return land.map((spot) => {
      const [u, v] = seenAt(t, spot).map((k, i) => Math.round(k * [W, H][i]));
      let sum = 0;
      for (let j = -5; j <= 5; j += 1) for (let i = -5; i <= 5; i += 1) sum += stdout[(v + j) * W + u + i];
      return sum / 121;
    });
  };
  const [first, then] = [await lightsAt(0), await lightsAt(handle)];
  const times = then.map((v, i) => v / first[i]).sort((a, b) => a - b);
  assert.ok(times.length > 12, `${times.length} spots of the land are in both pictures`);
  const [low, high] = [0.2, 0.8].map((k) => times[Math.floor(k * times.length)]);
  assert.ok(low > 0.92 && high < 1.08, `the land outside at ${handle} s, so many times as bright: ${times.map((v) => v.toFixed(2)).join(' ')}`);
  // How bright it is, as the app's own check of a finished film measures it: all of it, and the brightest tenth. A quarter of a second is too long.
  for (const name of ['Getting out', 'The can']) {
    const scene = scenes.find((s) => s.title === name);
    project.scenes[0].composite = scene.composite;
    const plan = planOf(project, scene.composite);
    let [dark, looks] = [0, 0];
    const all = [];
    for (let t = 0, step; t < plan.seconds; t += step) {
      step = usedTo(plan, t) > 0.97 ? 0.25 : 1 / 12;
      if (eyesOf(plan, t).pitch > -30) { dark = 0; continue; }
      const file = path.join(dir, 'down.png');
      await stillAt(project, t, file, { width: 324, height: 576 });
      const { stdout } = spawnSync(FF, ['-v', 'error', '-i', file, '-vf', 'scale=180:320:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 });
      const light = [];
      for (let i = 0; i < stdout.length; i += 3) light.push(16 + (219 / 255) * (0.2126 * stdout[i] + 0.7152 * stdout[i + 1] + 0.0722 * stdout[i + 2]));
      light.sort((a, b) => a - b);
      const [mean, bright] = [light.reduce((a, b) => a + b, 0) / light.length, light[Math.floor(light.length * 0.9)]];
      all.push(`${t.toFixed(2)}: ${Math.round(mean)}/${Math.round(bright)}`);
      dark = mean < 42 && bright < 62 ? dark + step : 0;
      looks += step;
      assert.ok(dark < 0.24, `${name}: next to nothing can be seen. ${all.join(' ')}`);
    }
    assert.ok(looks > 0.4, `${name}: they look down for only ${looks.toFixed(2)} s`);
  }
});
