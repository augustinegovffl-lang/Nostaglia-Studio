// A place that is painted once more from where the viewer comes to stand: that every painting lies where it belongs, that one goes over into the other, that
// the first moment stays as it was, and that the app finds the spots by itself. The place is a plain pattern on the ground that this test draws itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';

const dir = sandbox();
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
const { createServer } = await import('../server.js');
const { drawnKey, stillAt } = await import('../src/composite/film.js');
const { sameLight } = await import('../src/composite/same-light.js');
const { getProject } = await import('../src/storage.js');
const { toGroundFrom, turned } = await import('../public/composite/moves.js');
const { lensOf, mirrorOf, MOST_NEARER, spotsFor, turnOf, viewKey } = await import('../public/composite/nearer.js');
const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
const { turnsOf } = await import('../public/composite/steady.js');
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);

const VIEW = { horizon: 0.44, eye: 1.62, fov: 70 };
const video = { id: 'near-test', kit: { hill: { id: 'hill', name: 'A hill', kind: 'picture', type: 'place', original: [{ file: 'hill.png' }], width: 1080, height: 1920 } } };
const walk = (keys, more = {}) => cleanScene({ ...blankScene(), seconds: keys.at(-1)[0], background: { asset: 'hill', ...more }, view: VIEW, camera: { kind: 'own', keys: keys.map(([t, x, z, yaw = 0, pitch = 0]) => ({ t, x, y: 0, z, yaw, pitch, roll: 0 })) } });

test('a picture from another spot looks the way its eyes were turned', () => {
  for (const eyes of [{ yaw: 0, pitch: 0 }, { yaw: 30, pitch: -25 }, { yaw: -70, pitch: 12 }, { yaw: 140, pitch: -60 }]) {
    const m = turnOf(eyes);
    // A direction out of these eyes, turned into the world by the same rules as everything else in a scene, comes back as it was.
    for (const ray of [[0, 0, -1], [0.3, 0.2, -1], [-0.4, -0.7, -1]]) {
      const world = turned({ ...eyes, roll: 0 }, ray);
      const back = [0, 3, 6].map((i) => m[i] * world[0] + m[i + 1] * world[1] + m[i + 2] * world[2]);
      const size = Math.hypot(...world) / Math.hypot(...ray);
      back.forEach((v, i) => near(v / size, ray[i], 1e-9, JSON.stringify(eyes)));
    }
  }
  assert.deepEqual(lensOf({ fov: 90, width: 100, height: 100 }).map((v) => Math.round(v * 1e6) / 1e6), [1, 1]);
  near(lensOf({ fov: 60, width: 90, height: 160 })[0], (1 / Math.tan(Math.PI / 6)) * (16 / 9), 1e-9);
});

test('a scene keeps the further pictures of its place, and leaves them out while they do not fit its view', () => {
  const scene = walk([[0, 0, 0], [4, 0, 6]]);
  const one = { file: 'nearer-a1.png', x: 0, y: 0, z: 6, yaw: 0, pitch: -10, fov: 84, width: 832, height: 1472, of: viewKey(scene) };
  const kept = cleanScene({ ...scene, background: { ...scene.background, nearer: [one, { ...one, file: '../../secret.png' }, { ...one, file: 'nearer-b.jpg' }, null, 'x'] } });
  assert.deepEqual(kept.background.nearer, [one]);
  assert.deepEqual(cleanScene(kept), kept, 'cleaning it once more changes nothing');
  assert.equal(cleanScene({ ...scene, background: { ...scene.background, nearer: Array(20).fill(one) } }).background.nearer.length, MOST_NEARER);
  // One that goes on beyond its edge says on which side.
  const sides = cleanScene({ ...scene, background: { ...scene.background, nearer: ['right', 'left', 'up', 1].map((on) => ({ ...one, on })) } }).background.nearer;
  assert.deepEqual(sides, [{ ...one, on: 'right' }, { ...one, on: 'left' }, one, one]);
  // And one that gives no ground to the others keeps that.
  assert.deepEqual(cleanScene({ ...scene, background: { ...scene.background, nearer: [false, true, 0].map((above) => ({ ...one, above })) } }).background.nearer, [{ ...one, above: false }, one, one]);
  const wild = cleanScene({ ...scene, background: { ...scene.background, nearer: [{ file: 'nearer-a1.png', x: 1e9, yaw: 'x', fov: 0 }] } }).background.nearer[0];
  assert.ok(wild.x <= 60 && wild.yaw === 0 && wild.fov >= 12 && wild.of === '');
  assert.equal(scene.background.nearer, undefined);
  // In the plan it gets its address.
  assert.equal(planOf(video, kept).background.nearer[0].url, '/files/near-test/media/nearer-a1.png');
  for (const change of [(c) => { c.view.horizon = 0.5; }, (c) => { c.view.fov = 60; }, (c) => { c.background.zoom = 1.3; }, (c) => { c.background.x = 0.2; }]) {
    const other = structuredClone(kept); change(other);
    assert.equal(planOf(video, other).background.nearer, undefined, 'with another view of the place it does not fit any more');
    assert.equal(cleanScene(other).background.nearer.length, 1, 'but it is not thrown away');
  }
  // The film is another one with it, so it is drawn again.
  const project = { id: 'near-test', kit: video.kit };
  assert.notEqual(drawnKey(project, { composite: scene }), drawnKey(project, { composite: kept }));
});

test('the app finds the spots from which a place has to be painted once more', () => {
  const plan = (keys, more) => planOf(video, walk(keys, more));
  assert.deepEqual(spotsFor(plan([[0, 0, 0], [6, 0, 0]])).spots, [], 'nobody walks');
  assert.deepEqual(spotsFor(plan([[0, 0, 0], [3, 0.1, 0.8], [6, 0.1, 0.8]])).spots, [], 'one step doesn\'t need it');
  // Nine metres, then a look down at the feet.
  const keys = [[0, 0, 0], [1, 0, 0], [8, 1, 9], [10, 1, 9, 0, -45], [13, 1, 9, 0, -45]];
  const { spots, amiss, left } = spotsFor(plan(keys));
  assert.ok(spots.length >= 1 && spots.length <= 3, JSON.stringify(spots));
  assert.ok(left < amiss / 4, `${amiss} became only ${left}`);
  const down = spots[0];
  near(down.x, 1, 0.3); near(down.z, 9, 0.6); near(down.pitch, -48, 8);
  assert.ok(down.from <= down.at && down.at <= down.to && down.width === 832 && down.height === 1472);
  assert.ok(down.fov > VIEW.fov && down.fov < 100, 'a little more is painted than is seen');
  // What is there already isn't asked for again.
  const scene = walk(keys);
  const had = spots.map((s, i) => ({ ...s, file: `nearer-${i}.png`, of: viewKey(scene) }));
  assert.deepEqual(spotsFor(plan(keys, { nearer: had })).spots, []);
  assert.ok(spotsFor(plan(keys, { nearer: had.slice(1) })).spots.length >= 1);
  // In front of a film everything is seen as it was filmed.
  assert.deepEqual(spotsFor({ ...plan(keys), background: { kind: 'film' } }).spots, []);
});

test('a painting gets the light of the rough view back, and keeps its blades of grass', () => {
  const [w, h] = [160, 240];
  const skyline = (x) => 100 + Math.round(8 * Math.sin(x / 17));
  const make = (at) => { const b = Buffer.alloc(w * h * 3); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) b.set(at(x, y).map((v) => Math.max(0, Math.min(255, Math.round(v)))), (y * w + x) * 3); return b; };
  const blade = (x, y) => ((x * 7 + y * 13) % 11 < 3 ? 1.6 : 0.8);
  const rough = make((x, y) => (y < skyline(x) ? [230, 90 - y / 3, 50] : [30, 26, 14]));
  const painted = make((x, y) => (y < skyline(x) ? [170, 90, 150 - y / 4] : [50, 60, 62].map((v) => v * blade(x, y))));
  const out = sameLight(rough, painted, w, h);
  const mean = (b, x0, x1, y0, y1) => { const sum = [0, 0, 0]; let n = 0; for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) { for (let e = 0; e < 3; e += 1) sum[e] += b[(y * w + x) * 3 + e]; n += 1; } return sum.map((v) => v / n); };
  for (const box of [[10, 150, 10, 60], [10, 150, 130, 230]]) {
    const [a, b] = [mean(rough, ...box), mean(out, ...box)];
    a.forEach((v, e) => near(b[e], v, 7, `the light at ${box} in colour ${e}`));
  }
  // The blades are still there: the bright ones as much brighter than the dark ones as in the painting.
  const [up, low] = [[], []];
  for (let y = 140; y < 220; y += 1) for (let x = 20; x < 140; x += 1) (blade(x, y) > 1 ? up : low).push(out[(y * w + x) * 3 + 1]);
  const m = (l) => l.reduce((n, v) => n + v, 0) / l.length;
  assert.ok(m(up) / m(low) > 1.6, `only ${m(up) / m(low)}`);
  // No dark and no pale line along the skyline.
  for (let x = 20; x < 140; x += 7) {
    const s = skyline(x);
    const [above, higher] = [mean(out, x - 2, x + 3, s - 9, s - 5), mean(out, x - 2, x + 3, s - 34, s - 26)];
    above.forEach((v, e) => near(v, higher[e], 22, `above the skyline at ${x}`));
  }
  assert.deepEqual([...sameLight(rough, rough, w, h)].every((v, i) => Math.abs(v - rough[i]) <= 1), true, 'the same picture stays as it is');
  assert.deepEqual(Buffer.from(sameLight(rough, painted, w, h, { much: 0 })), painted);
});

// ---------- Drawn ----------
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); server.closeAllConnections(); });
const base = `http://127.0.0.1:${server.address().port}`;
async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  return res.json();
}
const picture = (file, w, h, at) => {
  const pixels = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) pixels.set(at((x + 0.5) / w, (y + 0.5) / h).map((v) => Math.max(0, Math.min(255, Math.round(v)))), (y * w + x) * 3);
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: pixels }).status, 0);
  return file;
};
const pixelsOf = (file) => spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e9 }).stdout;
// The ground has a soft pattern in metres, so every point of it says where it is. blue: which picture it is.
const ground = (g, blue) => { const much = 70 * Math.exp(-((g.side - 1) ** 2 + (g.far - 5) ** 2) / 60); return [120 + much * Math.sin(g.side * 2.1), 120 + much * Math.sin(g.far * 1.9), blue]; };
const seenFrom = (view, eyes, aspect, blue) => (x, y) => { const g = toGroundFrom(view, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, ...eyes }, x, y, aspect); return g && g.far !== undefined && Math.hypot(g.side, g.far) < 79 ? ground(g, blue) : [150, 90, blue]; };

test('every painting lies where it belongs, and one goes over into the other', { skip: BROWSER ? false : 'needs a browser without a window' }, async () => {
  const aspect = 9 / 16;
  const spot = { x: 1.5, y: 0, z: 5, yaw: 12, pitch: -38, fov: 80, width: 360, height: 640 };
  const first = picture(path.join(dir, 'pattern.png'), 720, 1280, seenFrom(VIEW, {}, aspect, 40));
  const { id: tray } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${tray}?name=pattern.png`, fs.readFileSync(first), 'application/octet-stream');
  const background = (await call('PUT', `/api/library/trays/${tray}`, { type: 'place' })).added[0];
  const made = await call('POST', '/api/composites', { title: 'A pattern', uses: [], background, seconds: 9 });
  const project = getProject(made.id);
  const scene = project.scenes[0];
  // Stands still, walks, looks down where the second one was painted, and walks on.
  const keys = [[0, 0, 0], [1, 0, 0], [3, 0.75, 2.5, 6, -14], [5, 1.5, 5, 12, -38], [6, 1.5, 5, 12, -38], [9, 1, 5.6, -8, -30]].map(([t, x, z, yaw = 0, pitch = 0]) => ({ t, x, y: 0, z, yaw, pitch, roll: 0 }));
  scene.composite = cleanScene({ ...scene.composite, seconds: 9, view: VIEW, camera: { kind: 'own', keys } });
  const media = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', project.id, 'media');
  fs.mkdirSync(media, { recursive: true });
  picture(path.join(media, 'nearer-one.png'), spot.width, spot.height, seenFrom({ horizon: 0.5, eye: VIEW.eye, fov: spot.fov }, spot, aspect, 200));
  const nearer = [{ ...spot, file: 'nearer-one.png', of: viewKey(scene.composite) }];
  const [w, h] = [270, 480];
  const draw = async (name, at, more = {}, size = [w, h]) => { const file = path.join(dir, `${name}.png`); await stillAt(project, at, file, { width: size[0], height: size[1], sceneId: scene.id, only: 'place', ...more }); return pixelsOf(file); };
  const alone = { seat: await draw('seat-alone', 0.5), there: await draw('there-alone', 5.5) };
  scene.composite = cleanScene({ ...scene.composite, background: { ...scene.composite.background, nearer } });
  const both = { seat: await draw('seat', 0.5), way: await draw('way', 4), there: await draw('there', 5.5), on: await draw('on', 7.5) };
  assert.deepEqual(both.seat, alone.seat, 'before the viewer moves nothing is changed, to the last point');
  // Every point of the ground shows the pattern of exactly that spot, whichever painting it comes from.
  const rightly = (pixels, eyes, what, { rows = [0.1, 0.95], by }) => {
    let [off, n, blue] = [0, 0, 0];
    for (let y = Math.ceil(rows[0] * h); y < rows[1] * h; y += 3) for (let x = 8; x < w - 8; x += 3) {
      const g = toGroundFrom(VIEW, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, ...eyes }, (x + 0.5) / w, (y + 0.5) / h, aspect);
      if (!g || Math.hypot(g.side - eyes.x, g.far - eyes.z) > 9) continue;
      const want = ground(g, 0);
      const i = (y * w + x) * 3;
      off += (Math.abs(pixels[i] - want[0]) + Math.abs(pixels[i + 1] - want[1])) / 2; blue += pixels[i + 2]; n += 1;
    }
    assert.ok(n > 300, `${what}: only ${n} points`);
    assert.ok(off / n < by, `${what}: the ground is off by ${off / n}`);
    return blue / n;
  };
  const eyes = { x: 1.5, z: 5, yaw: 12, pitch: -38 };
  const before = rightly(alone.there, eyes, 'the first one alone', { by: 12 });
  const now = rightly(both.there, eyes, 'the second one', { by: 5 });
  assert.ok(before < 60, `without the second painting it is the first one: ${before}`);
  assert.ok(now > 180, `where it was painted the second one shows the ground: ${now}`);
  const way = rightly(both.way, { x: 1.125, z: 3.75, yaw: 9, pitch: -26 }, 'on the way', { by: 7 });
  assert.ok(way > 45 && way < 190, `on the way both are seen: ${way}`);
  assert.ok(rightly(both.on, { x: 1.25, z: 5.3, yaw: 2, pitch: -34 }, 'a little further', { by: 7 }) > 150);
  // Seen from its own spot through its own lens the second painting is the picture itself.
  const itself = await draw('itself', 0.5, { seen: spot }, [spot.width, spot.height]);
  const was = pixelsOf(path.join(media, 'nearer-one.png'));
  let [off, blue, n] = [0, 0, 0];
  for (let y = 80; y < 560; y += 1) for (let x = 60; x < 300; x += 1) { const i = (y * 360 + x) * 3; for (const e of [0, 1]) off += Math.abs(itself[i + e] - was[i + e]) / 2; blue += itself[i + 2]; n += 1; }
  assert.ok(off / n < 1, `it is off by ${off / n}`);
  assert.ok(blue / n > 188, `and hardly anything of the first one is seen there: ${blue / n}`);
  // At its edges it goes over softly into what lies behind it: beyond them there may be no painting that fits, and one would see its corner on the ground.
  let soft = 0;
  for (let y = 200; y < 440; y += 1) for (let x = 0; x < 60; x += 1) { const v = itself[(y * 360 + x) * 3 + 2]; if (v > 80 && v < 160) soft += 1 / 240; }
  assert.ok(soft > 12, `its edge is only ${soft} points wide`);
  // The outermost one can go on beyond its edge as in an upright mirror, where nothing else was painted. On its other side it ends as before.
  const outermost = { ...nearer[0], on: 'right' };
  scene.composite = cleanScene({ ...scene.composite, background: { ...scene.composite.background, nearer: [outermost] } });
  const broad = await draw('broad', 0.5, { seen: spot }, [spot.width * 2, spot.height]);
  const [over, back] = mirrorOf(outermost);
  const [behind, left] = [{ off: 0, blue: 0, n: 0 }, { blue: 0, n: 0 }];
  for (let y = 80; y < 600; y += 4) for (let x = 6; x < 714; x += 4) {
    const g = toGroundFrom({ horizon: 0.5, eye: VIEW.eye, fov: spot.fov }, { ...spot, roll: 0 }, (x + 0.5) / 720, (y + 0.5) / 640, 720 / 640);
    if (!g || Math.hypot(g.side - spot.x, g.far - spot.z) > 6) continue;
    const at = (y * 720 + x) * 3;
    const past = (g.side - spot.x) * over - (g.far - spot.z) * back; // metres behind the mirror
    if (past > 0.05 && past < 1) {
      const want = ground({ side: g.side - 2 * past * over, far: g.far + 2 * past * back }, 0);
      behind.off += (Math.abs(broad[at] - want[0]) + Math.abs(broad[at + 1] - want[1])) / 2; behind.blue += broad[at + 2]; behind.n += 1;
    }
    if (x < 165) { left.blue += broad[at + 2]; left.n += 1; }
  }
  assert.ok(behind.n > 300 && behind.off / behind.n < 4, `behind the mirror it is off by ${behind.off / behind.n} at ${behind.n} points`);
  assert.ok(behind.blue / behind.n > 180, `there only ${behind.blue / behind.n} of it is seen`);
  assert.ok(left.n > 300 && left.blue / left.n < 60, `to the left there is ${left.blue / left.n} of it`);
  // Two that meet close to the viewer: beside the strip where they do, only the better one of them is seen. With a little of the other one over it grass looks soft.
  const pair = [{ x: 0.7, blue: 200 }, { x: 2.3, blue: 100 }].map(({ x, blue: its }, i) => {
    const from = { ...spot, x, yaw: 12, file: `nearer-pair-${i}.png`, of: nearer[0].of };
    picture(path.join(media, from.file), spot.width, spot.height, seenFrom({ horizon: 0.5, eye: VIEW.eye, fov: spot.fov }, from, aspect, its));
    return from;
  });
  scene.composite = cleanScene({ ...scene.composite, background: { ...scene.composite.background, nearer: pair } });
  const meets = await draw('meets', 5.5);
  rightly(meets, eyes, 'where two meet', { by: 5 });
  const seen = { one: 0, other: 0, both: 0 };
  for (let y = 100; y < 460; y += 3) for (let x = 8; x < w - 8; x += 3) { const v = meets[(y * w + x) * 3 + 2]; seen[v >= 188 ? 'one' : v <= 112 ? 'other' : 'both'] += 1; }
  const all = seen.one + seen.other + seen.both;
  assert.ok(seen.one / all > 0.25 && seen.other / all > 0.25, `each has its side: ${JSON.stringify(seen)}`);
  assert.ok(seen.both / all < 0.1, `both are seen at once in ${seen.both / all} of the picture`);
  // Only while somebody turns their head quickly one goes over softly into the other there as well: that is when the paintings change places, see steady.js.
  const { composite } = scene;
  scene.composite = cleanScene({ ...composite, seconds: 4, camera: { kind: 'you' }, you: { wait: 0, start: { side: 1.5, far: 5, turn: 12 }, does: [{ id: 'a', what: 'look', at: 'ahead', seconds: 1 }, { id: 'b', what: 'look', at: 'feet', seconds: 2.6 }] } });
  const [turns] = turnsOf(planOf(project, scene.composite));
  const softly = async (t) => {
    const pixels = await draw(`turns-${t.toFixed(2)}`, t);
    const blues = [];
    for (let y = 240; y < 460; y += 3) for (let x = 8; x < w - 8; x += 3) blues.push(pixels[(y * w + x) * 3 + 2]);
    return blues.filter((v) => v > 112 && v < 188).length / blues.length;
  };
  const [turning, calm] = [await softly((turns.from + turns.to) / 2), await softly(turns.to + 0.5)];
  assert.ok(turning > 1.5 * calm, `both are seen at once in ${turning} of the picture while the head turns, and in ${calm} of it afterwards`);
  scene.composite = composite;
  // For another view of the place it isn't used.
  scene.composite = cleanScene({ ...scene.composite, background: { ...scene.composite.background, nearer: [{ ...nearer[0], of: 'something else' }] } });
  assert.deepEqual(await draw('other', 5.5), alone.there);
});

test('the first moment stays as it was painted, also where the head moves a little beyond its edge, and in the mirror of the own car', { skip: BROWSER ? false : 'needs a browser without a window' }, async () => {
  const [w, h] = [270, 480];
  const first = picture(path.join(dir, 'edge.png'), 720, 1280, seenFrom(VIEW, {}, 9 / 16, 40));
  const { id: tray } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${tray}?name=edge.png`, fs.readFileSync(first), 'application/octet-stream');
  const background = (await call('PUT', `/api/library/trays/${tray}`, { type: 'place' })).added[0];
  const project = getProject((await call('POST', '/api/composites', { title: 'An edge', uses: [], background, seconds: 4 })).id);
  const scene = project.scenes[0];
  const media = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', project.id, 'media');
  fs.mkdirSync(media, { recursive: true });
  // Seen from nearly the same spot, but further to the side, and much bluer, so that everybody sees where it is.
  const spot = { x: 0.2, y: 0, z: 0.3, yaw: 18, pitch: -12, fov: 84, width: 360, height: 640 };
  picture(path.join(media, 'nearer-side.png'), spot.width, spot.height, seenFrom({ horizon: 0.5, eye: VIEW.eye, fov: spot.fov }, spot, 9 / 16, 200));
  const plain = cleanScene({ ...scene.composite, seconds: 4, view: VIEW });
  const nearer = [{ ...spot, file: 'nearer-side.png', of: viewKey(plain) }];
  const draw = async (more, only) => {
    scene.composite = cleanScene({ ...plain, ...more, background: { ...plain.background, ...more.background } });
    const file = path.join(dir, 'edge-seen.png');
    await stillAt(project, 0, file, { width: w, height: h, sceneId: scene.id, only });
    return pixelsOf(file);
  };
  // How blue every column of the screen is, below the skyline and above it.
  const columns = (pixels, [from, to]) => Array.from({ length: w }, (_, x) => { let sum = 0; for (let y = from; y < to; y += 1) sum += pixels[(y * w + x) * 3 + 2]; return sum / (to - from); });
  const step = (list) => Math.max(...list.slice(1).map((v, i) => Math.abs(v - list[i])));
  const turnedBy = (yaw) => ({ camera: { kind: 'own', keys: [0, 4].map((t) => ({ t, x: 0, y: 0, z: 0, yaw, pitch: 0, roll: 0 })) }, background: { nearer } });
  const [breath, look] = [await draw(turnedBy(0.4), 'place'), await draw(turnedBy(9), 'place')];
  for (const [what, rows] of [['the sky', [20, 190]], ['the ground', [240, 460]]]) {
    const [little, much] = [columns(breath, rows), columns(look, rows)];
    assert.ok(little.at(-1) < 75 && step(little) < 15, `${what}: a line at the edge, ${little.slice(-5).map(Math.round)}`);
    assert.ok(much.at(-1) > 150, `${what}: whoever looks there sees the other picture, ${much.slice(-5).map(Math.round)}`);
    assert.ok(step(much) < 30, `${what}: and there is no line either, ${step(much)}`);
  }
  // Out of the own car everything is as it was before the place had more than one picture: the view, what the mirror shows, and the light on the door.
  const car = { camera: { kind: 'you' }, you: { car: { side: 'right' }, does: [{ id: 'first', what: 'wait', seconds: 3 }] } };
  const [alone, both] = [await draw(car), await draw({ ...car, background: { nearer } })];
  let [most, blue] = [0, 0];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w - 4; x += 1) for (const e of [0, 1, 2]) { const i = (y * w + x) * 3 + e; most = Math.max(most, Math.abs(alone[i] - both[i])); if (e === 2) blue += alone[i]; }
  assert.ok(blue > 0 && most <= 1, `a point differs by ${most}`);
  // The same when its picture runs back for longer beyond its left edge, see edges in place.json. Whoever looks there sees that, and the mirror stays as it was.
  const there = (much) => { const a = project.kit[plain.background.asset]; if (much) a.edges = { left: much, of: viewKey(plain) }; else delete a.edges; return planOf(project, scene.composite).background.edges?.left ?? 0; };
  const left = { camera: { kind: 'own', keys: [0, 4].map((t) => ({ t, x: 0, y: 0, z: 0, yaw: -50, pitch: 0, roll: 0 })) } };
  const [aside, usual] = [await draw(left, 'place'), there(45)];
  assert.equal(usual, 45);
  const [longer, still] = [await draw(left, 'place'), await draw(car)];
  assert.ok(aside.some((v, i) => Math.abs(v - longer[i]) > 12), 'something else is seen beyond the edge');
  assert.ok(alone.equals(still), 'and out of the car, in its mirror and on its door it is the same picture point by point');
  // One that was painted from the same spot and goes on beside such an edge (joins) is seen there after half a degree, so nobody sees how the first picture runs back
  // as in a mirror. In front of the edge nothing changes, and from another spot one still sees what was painted there, and in the car and its mirror the same as before.
  for (const [side, name] of [[-1, 'left'], [1, 'right']]) {
    const paint = (file, at, blue) => { picture(path.join(media, file), 360, 640, seenFrom({ horizon: 0.5, eye: VIEW.eye, fov: 84 }, at, 9 / 16, blue)); return { ...at, fov: 84, width: 360, height: 640, file, of: viewKey(plain) }; };
    const beside = paint(`nearer-beside-${name}.png`, { x: 0, y: 0, z: 0, yaw: side * 35, pitch: -8 }, 200);
    const over = paint(`nearer-over-${name}.png`, { x: side * 2.5, y: 0, z: 1.5, yaw: side * 25, pitch: -15 }, 120);
    const looks = ({ x, z }, yaw, list) => draw({ camera: { kind: 'own', keys: [0, 4].map((t) => ({ t, x, y: 0, z, yaw: side * yaw, pitch: 0, roll: 0 })) }, background: { nearer: list } }, 'place');
    const [slow, quick] = [await looks(beside, 9, [beside]), await looks(beside, 9, [{ ...beside, joins: name }])];
    for (const [what, rows] of [['the sky', [20, 190]], ['the ground', [240, 380]]]) {
      const [late, soon] = [slow, quick].map((pixels) => { const all = columns(pixels, rows); return side < 0 ? all.reverse() : all; }); // from the middle of the screen outwards, its edge is at 211
      assert.ok(soon[222] > 150 && late[216] < 100, `${name}, ${what}: it is seen beside the edge, ${Math.round(soon[222])}, and otherwise only further out, ${Math.round(late[216])}`);
      assert.ok(soon.slice(0, 208).every((v, i) => Math.abs(v - late[i]) < 0.5), `${name}, ${what}: in front of the edge nothing changes`);
    }
    const [without, with_] = [await looks(over, 25, [over]), await looks(over, 25, [over, { ...beside, joins: name }])];
    let off = 0; // On the ground close by. Far away it looks the same from both spots, and right at the sides of the screen that one ends.
    for (let y = 290; y < 440; y += 1) for (let x = 60; x < 210; x += 1) for (const e of [0, 1, 2]) { const i = (y * w + x) * 3 + e; off = Math.max(off, Math.abs(without[i] - with_[i])); }
    assert.ok(off <= 2, `${name}: from another spot one sees what was painted there, ${off}`);
    const now = await draw({ ...car, background: { nearer: [{ ...beside, joins: name }] } });
    let most_ = 0; // but not in the outermost columns, where the edge itself is
    for (let y = 0; y < h; y += 1) for (let x = 4; x < w - 4; x += 1) for (const e of [0, 1, 2]) { const i = (y * w + x) * 3 + e; most_ = Math.max(most_, Math.abs(alone[i] - now[i])); }
    assert.ok(most_ <= 1, `${name}: and out of the car it is the same picture, a point differs by ${most_}`);
  }
  assert.equal(there(0), 0);
});

test('whoever paints the place anew gets a soft view of it, without the streaks that upright grass leaves on the ground', { skip: BROWSER ? false : 'needs a browser without a window' }, async () => {
  // A place with fine blades: every second point of the picture is bright.
  const blades = picture(path.join(dir, 'blades.png'), 540, 960, (x, y) => (y < VIEW.horizon ? [200, 90, 60] : (Math.floor(x * 540) * 7 + Math.floor(y * 96) * 3) % 5 < 2 ? [150, 160, 90] : [40, 50, 30]));
  const { id: tray } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${tray}?name=blades.png`, fs.readFileSync(blades), 'application/octet-stream');
  const background = (await call('PUT', `/api/library/trays/${tray}`, { type: 'place' })).added[0];
  const project = getProject((await call('POST', '/api/composites', { title: 'Blades', uses: [], background, seconds: 3 })).id);
  const scene = project.scenes[0];
  scene.composite = cleanScene({ ...scene.composite, view: VIEW });
  const seen = { x: 1, y: 0, z: 5, yaw: 0, pitch: -45, fov: 70 };
  const [w, h] = [180, 320];
  const draw = async (more) => { const file = path.join(dir, 'blades-seen.png'); await stillAt(project, 0, file, { width: w, height: h, sceneId: scene.id, only: 'place', seen: { ...seen, ...more } }); return pixelsOf(file); };
  const [sharp, soft] = [await draw({}), await draw({ even: 2 })];
  const measure = (b) => { let [rough, light, n] = [0, 0, 0]; for (let y = 60; y < h - 20; y += 1) for (let x = 20; x < w - 20; x += 1) { const i = (y * w + x) * 3; rough += Math.abs(b[i + 1] - b[i + 4]); light += b[i + 1]; n += 1; } return [rough / n, light / n]; };
  const [a, b] = [measure(sharp), measure(soft)];
  assert.ok(b[0] < a[0] / 2, `the fine blades are gone: ${a[0]} and ${b[0]}`);
  near(b[1], a[1], 22, 'and it is about as bright');
});

test('a place that comes with the app has all its pictures, as large as it says, and a new video gets every one of them', async () => {
  const { createComposite, placesHere } = await import('../src/composite/film.js');
  const { probe } = await import('../src/film.js');
  const folder = new URL('../public/composite/places/', import.meta.url).pathname;
  const sizeOf = async (place, file) => { const { width, height } = await probe(path.join(folder, place.id, file)); return [width, height]; };
  for (const place of placesHere()) {
    const { nearer = [], road = null } = place;
    assert.ok(nearer.length <= MOST_NEARER, place.name);
    for (const n of nearer) {
      assert.deepEqual(await sizeOf(place, n.file), [n.width, n.height], n.file);
      if (n.front) { const [w, h] = await sizeOf(place, n.front.file); near(w / h, n.width / n.height, 0.01, n.front.file); }
    }
    const { id } = await createComposite({ title: place.name, background: { place: place.id } });
    const project = getProject(id);
    const { background } = planOf(project, project.scenes[0].composite);
    // Without these the picture is smeared a few steps away from where it was painted, and nobody could drive off.
    assert.equal(background.nearer?.length ?? 0, nearer.length, place.name);
    assert.deepEqual(background.road?.line ?? null, road?.line ?? null, place.name);
    for (const url of (background.nearer ?? []).flatMap((n) => [n.url, n.front?.url]).filter(Boolean)) assert.ok(fs.existsSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'kit', background.asset, path.basename(url))), url);
  }
});

test('where two paintings of the evening hill meet, the sky has the same light in both', () => {
  const folder = new URL('../public/composite/places/evening-hill/', import.meta.url).pathname;
  const { view, picture: first, nearer } = JSON.parse(fs.readFileSync(path.join(folder, 'place.json'), 'utf8'));
  const [W, H, FAR] = [108, 192, 80]; // only the light counts, so every painting is small here. All that is far away stands on a round wall, so far from the first spot
  const small = (file) => spawnSync(FF, ['-v', 'error', '-i', path.join(folder, file), '-vf', `scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout;
  const tall = 2 * Math.tan((view.fov * Math.PI) / 360);
  const all = [{ file: first, colours: small(first), at: ([x, y, z]) => (z < 0 ? [0.5 + x / -z / ((tall * 9) / 16), view.horizon - (y - view.eye) / -z / tall] : null) }];
  for (const n of nearer.filter((one) => one.pitch > -25)) {
    const [t, lens] = [turnOf(n), lensOf(n)];
    const at = ([x, y, z]) => { const d = [x - n.x, y - view.eye - n.y, z + n.z]; const [r, u, f] = [0, 3, 6].map((k) => t[k] * d[0] + t[k + 1] * d[1] + t[k + 2] * d[2]); return f < -0.05 ? [0.5 + (0.5 * r * lens[0]) / -f, 0.5 - (0.5 * u * lens[1]) / -f] : null; };
    all.push({ file: n.file, colours: small(n.file), at });
  }
  const seen = (p, point) => { const at = p.at(point); if (!at || at.some((v) => v < 0.02 || v > 0.98)) return null; const n = (Math.floor(at[1] * H) * W + Math.floor(at[0] * W)) * 3; return [...p.colours.subarray(n, n + 3)]; };
  let pairs = 0;
  for (let i = 0; i < all.length; i += 1) for (let j = i + 1; j < all.length; j += 1) {
    const off = [];
    for (let way = -70; way <= 110; way += 0.5) for (let up = 14; up <= 30; up += 1) {
      const [a, e] = [way, up].map((v) => (v * Math.PI) / 180);
      const [p, q] = [all[i], all[j]].map((one) => seen(one, [FAR * Math.sin(a), view.eye + FAR * Math.tan(e), -FAR * Math.cos(a)]));
      if (p && q) off.push(p.map((v, k) => v - q[k]));
    }
    if (off.length < 24) continue;
    pairs += 1;
    // With five or ten steps of 255 between them one saw an upright edge beside the driver's head.
    const what = `${all[i].file} and ${all[j].file}`;
    for (const k of [0, 1, 2]) near(off.reduce((sum, o) => sum + o[k], 0) / off.length, 0, 2.5, `${what}, colour ${k}:`);
    const most = off.map((o) => Math.max(...o.map(Math.abs))).sort((a, b) => a - b);
    assert.ok(most[Math.floor(most.length * 0.9)] <= 6, `${what}: ${most[Math.floor(most.length * 0.9)]} of 255`);
  }
  assert.ok(pairs >= 8, `${pairs} pairs`);
});

test('where the story lets the viewer stand still to look after the one who drives away, the evening hill was painted from there', async () => {
  const { placesHere } = await import('../src/composite/film.js');
  const { nextOfStory, whatIsNext } = await import('../public/composite/stories.js');
  const { eyesOf } = await import('../public/composite/you.js');
  const place = placesHere().find((p) => p.id === 'evening-hill');
  const of = viewKey({ background: { asset: 'hill' }, view: { ...blankScene().view, ...place.view } });
  const flat = (id, type, width, height, more = {}) => ({ id, kind: 'picture', name: `A plain ${id}`, type, width, height, alpha: true, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1, from: 0.2, to: 0.8 }, original: [{ file: `${id}.png` }], ...more });
  const kit = {
    hill: flat('hill', 'place', 832, 1472, { alpha: false, nearer: place.nearer.map((n) => ({ ...n, of })), road: { ...place.road, of } }),
    cart: flat('cart', 'vehicle', 1200, 800, { eyes: [], wheels: [{ x: 0.25, y: 0.85, r: 0.14 }, { x: 0.75, y: 0.85, r: 0.14 }], tall: 2 }),
    can: flat('can', 'prop', 300, 400, { tall: 0.42 }),
  };
  const opening = cleanScene({
    seconds: 5, view: place.view, background: { asset: 'hill' }, camera: { kind: 'you' },
    things: [{ id: 't1', asset: 'cart', name: 'Cart', tall: 2, slope: 8, ignores: true, cap: { x: 0.2, y: 0.5 }, keys: [{ t: 0, side: -0.1, far: 9.3 }] }, { id: 't2', asset: 'can', name: 'Can', tall: 0.42, keys: [{ t: 0, side: 2.6, far: 5.1 }] }],
    you: { car: { side: 'right' }, wait: 0.6, does: [{ id: 'o', what: 'wait', seconds: 3.8 }] },
  });
  const project = { id: 'near-story', title: 'Stranded', kit, media: {}, scenes: [{ composite: opening }], direction: { id: 'stranded', driver: 'cart', vehicle: 'cart', fuel: 'can' } };
  while (whatIsNext(project)) project.scenes.push(nextOfStory(project));
  const last = planOf(project, project.scenes.at(-1).composite);
  const [then, end] = [eyesOf(last, last.seconds - 5), eyesOf(last, last.seconds)];
  assert.ok(Math.hypot(end.x - then.x, end.z - then.z) < 0.1 && Math.abs(end.yaw - then.yaw) < 1, 'they stand still in the last seconds and look one way');
  // Without the painting from there this is 6, and the grass right at their feet is smeared, for nine seconds.
  const { amiss } = spotsFor(last, { most: 0 });
  assert.ok(amiss < 1, `what they see there is ${amiss} off from how it was painted`);
  // Everything that they see in the end lies well inside of one of the paintings, and nothing of it is made up.
  const half = Math.atan(Math.tan((last.view.fov / 2) * (Math.PI / 180)) * (9 / 16)) * (180 / Math.PI);
  const seen = place.nearer.map((n) => ({ n, off: Math.hypot(end.x - n.x, end.z - n.z), rim: Math.atan(1 / lensOf(n)[0]) * (180 / Math.PI) - Math.abs(end.yaw - n.yaw) - half })).filter((x) => x.off < 0.3 && x.n.pitch > -40);
  assert.ok(seen.some((x) => x.rim > 0), `${end.x}, ${end.z}, looking to ${end.yaw} degrees`);
});

test('a video that was made with less of a place gets the rest when it is opened, and nothing that somebody made of it changes', async () => {
  const { bringMore, bringPlace, createComposite } = await import('../src/composite/film.js');
  const { saveProject } = await import('../src/storage.js');
  const { id } = await createComposite({ title: 'Older', background: { place: 'evening-hill' }, uses: [] });
  const project = getProject(id);
  const [asset] = Object.values(project.kit).filter((a) => a.place === 'evening-hill');
  const folder = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'kit', asset.id);
  const whole = JSON.stringify([asset.nearer, asset.road, asset.edges]);
  assert.ok(asset.edges.left > 0);
  // As an older version of the app left it: the picture alone. And somebody has moved something in the scene since.
  for (const n of asset.nearer) for (const file of [n.file, n.front?.file].filter(Boolean)) fs.rmSync(path.join(folder, file));
  delete asset.nearer;
  delete asset.road;
  delete asset.edges;
  project.scenes[0].composite.light = { ...project.scenes[0].composite.light, haze: 0.123 };
  saveProject(project);
  const [picture, scene] = [fs.readFileSync(path.join(folder, asset.original[0].file)), JSON.stringify(getProject(id).scenes)];
  const opened = await call('GET', `/api/projects/${id}`);
  const now = getProject(id);
  const has = now.kit[asset.id];
  assert.equal(JSON.stringify([has.nearer, has.road, has.edges]), whole);
  for (const n of has.nearer) for (const file of [n.file, n.front?.file].filter(Boolean)) assert.ok(fs.existsSync(path.join(folder, file)), file);
  assert.equal(JSON.stringify(now.scenes), scene, 'the scenes are as they were');
  assert.ok(fs.readFileSync(path.join(folder, asset.original[0].file)).equals(picture), 'and so is the picture');
  assert.equal(opened.kit?.[asset.id]?.nearer?.length ?? has.nearer.length, has.nearer.length);
  // It comes once.
  assert.equal(bringMore(now), false);
  // Made when the app had fewer paintings of it: the others come along too. That takes back no yes and no film, because the scenes and the picture stay.
  const [last] = has.nearer.splice(-1);
  fs.rmSync(path.join(folder, last.file));
  const { drawnKey } = await import('../src/composite/film.js');
  const key = drawnKey(now, now.scenes[0]);
  assert.equal(bringMore(now), true);
  assert.equal(JSON.stringify([has.nearer, has.road, has.edges]), whole);
  assert.ok(fs.existsSync(path.join(folder, last.file)));
  assert.equal(drawnKey(now, now.scenes[0]), key);
  // One of them was painted better since, or the app knows by now that it is only for the ground: that reaches a video that has the older one.
  fs.appendFileSync(path.join(folder, last.file), 'as it was before');
  assert.equal(bringMore(now), true);
  assert.ok(fs.readFileSync(path.join(folder, last.file)).equals(fs.readFileSync(new URL(`../public/composite/places/evening-hill/${last.file}`, import.meta.url))));
  delete has.nearer.find((n) => n.above === false).above;
  assert.deepEqual([bringMore(now), JSON.stringify([has.nearer, has.road, has.edges]) === whole, bringMore(now)], [true, true, false]);
  // With another picture of the place, as an older version had one, none of them would fit. And a place of somebody's own is left alone.
  has.nearer.splice(-1);
  fs.appendFileSync(path.join(folder, asset.original[0].file), 'another one');
  const own = { ...now, kit: { a: has, b: { id: 'b', kind: 'picture', type: 'place' }, c: { id: 'c', kind: 'picture', place: 'not-there-any-more' } } };
  const before = JSON.stringify(own);
  assert.deepEqual([bringMore(own), JSON.stringify(own)], [false, before]);
  assert.equal((await bringPlace(now, 'evening-hill')).asset.id, asset.id, 'it is never there twice');
});

test('the meadow of the evening hill ends at the same place, whichever painting shows its edge', () => {
  // In one of them it once ended up to sixty centimetres before the others. As soon as the viewer looked down, there was grass where earth had been a moment before.
  const folder = new URL('../public/composite/places/evening-hill/', import.meta.url).pathname;
  const { view, nearer } = JSON.parse(fs.readFileSync(path.join(folder, 'place.json'), 'utf8'));
  const [W, H, STEP, CLOSE] = [432, 768, 0.03, 4.05]; // from farther away it is seen too flat
  const small = (file) => spawnSync(FF, ['-v', 'error', '-i', path.join(folder, file), '-vf', `scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout;
  const edges = {};
  for (const n of nearer) {
    const [t, lens, colours] = [turnOf(n), lensOf(n), small(n.file)];
    // How much more red than green the ground is there, over 30 centimetres of width. Null when the painting doesn't show it from close by.
    const red = (x, z) => {
      let [r, g] = [0, 0];
      for (let k = -5; k <= 5; k += 1) {
        const d = [x + 0.03 * k - n.x, -view.eye - n.y, n.z - z];
        const [a, u, f] = [0, 3, 6].map((q) => t[q] * d[0] + t[q + 1] * d[1] + t[q + 2] * d[2]);
        const [px, py] = f < -0.05 ? [0.5 + (0.5 * a * lens[0]) / -f, 0.5 - (0.5 * u * lens[1]) / -f] : [-1, -1];
        if (Math.min(px, py) < 0.03 || Math.max(px, py) > 0.97 || Math.hypot(d[0], d[2]) > CLOSE) return null;
        const at = (Math.floor(py * H) * W + Math.floor(px * W)) * 3; r += colours[at]; g += colours[at + 1];
      }
      return Math.log((r + 1) / (g + 1));
    };
    for (let x = -0.8; x < 2.1; x += 0.4) {
      const list = Array.from({ length: 141 }, (_, i) => red(x, 5.4 + i * STEP));
      const calm = list.map((v, i) => { const about = list.slice(Math.max(0, i - 3), i + 4); return about.includes(null) ? null : about.reduce((sum, w) => sum + w, 0) / about.length; });
      // The edge is where most green lies before and most red behind, 40 centimetres each. A dry patch in the middle of the meadow has less of both.
      const mean = (from, to) => { const part = calm.slice(Math.max(0, from), to); return part.length === to - from && !part.includes(null) ? part.reduce((sum, v) => sum + v, 0) / part.length : NaN; };
      const steps = calm.map((_, k) => mean(k, k + 13) - mean(k - 13, k) || 0);
      const i = steps.indexOf(Math.max(...steps));
      if (steps[i] > 0.3) (edges[x.toFixed(1)] ??= {})[n.file] = 5.4 + i * STEP;
    }
  }
  let pairs = 0;
  for (const [x, by] of Object.entries(edges)) {
    const [first, last] = [Math.min, Math.max].map((pick) => Object.entries(by).find(([, z]) => z === pick(...Object.values(by))));
    pairs += (Object.keys(by).length * (Object.keys(by).length - 1)) / 2;
    assert.ok(last[1] - first[1] < 0.28, `${x} to the side it ends at ${first[1].toFixed(2)} in ${first[0]} and at ${last[1].toFixed(2)} in ${last[0]}`);
  }
  assert.ok(pairs >= 8, `${pairs} pairs`);
});
