// The wind in a painted place: that it knows grass from earth, that a scene begins exactly as it was painted, that the ground stands still and only the light tips
// of the grass move, that roads, hills and whoever stands there keep still, and that every moment looks the same whenever it is drawn. The meadow is one that this
// test draws itself.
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
const { getProject } = await import('../src/storage.js');
const { toGroundFrom } = await import('../public/composite/moves.js');
const { viewKey } = await import('../public/composite/nearer.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
const { ACROSS, horizonOf, leavesOf, twoHeaps } = await import('../public/composite/wind.js');
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
// Never with deepEqual: writing down how two whole pictures differ takes all of the memory.
const same = (a, b, what) => { let [n, most] = [0, 0]; for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) { n += 1; most = Math.max(most, Math.abs(a[i] - b[i])); } assert.ok(a.length === b.length && !n, `${what}: ${n} of ${a.length} values differ, by ${most} at most`); };

const VIEW = { horizon: 0.44, eye: 1.62, fov: 70 };
const FIRST = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
// A red evening: a meadow with tufts, and a road of red earth across it, which begins six metres ahead and is two metres wide.
const onRoad = (g) => g.far > 6 && g.far < 8;
const edge = (g) => Math.min(Math.abs(g.far - 6), Math.abs(g.far - 8));
// How light a tuft is at a spot of it: up to 1.62 at its tips, and down to 0.38 in the dark between them.
const tuft = (g) => { const far = Math.max(1, g.far / 3); return 1 + 0.62 * Math.sin((g.side * 26) / far + 2 * Math.sin((g.far * 5) / far)) * Math.sin((g.far * 17) / far + 1); };
const meadow = (g) => {
  if (onRoad(g)) { const v = 1 + 0.12 * Math.sin(g.side * 9) * Math.sin(g.far * 11); return [104 * v, 46 * v, 34 * v]; }
  const v = tuft(g);
  return [46 * v, 50 * v, 24 * v];
};
// The same meadow, painted by somebody who put the dark spots where the light ones are.
const other = (g) => (onRoad(g) ? meadow(g) : [46, 50, 24].map((v) => v * (2 - tuft(g))));
const seen = (view, eyes, ground = meadow) => (x, y) => { const g = toGroundFrom(view, { ...FIRST, ...eyes }, x, y, 9 / 16); return g && g.far !== undefined && Math.hypot(g.side, g.far) < 79 ? ground(g) : [205 - 90 * (0.44 - y), 84 - 60 * (0.44 - y), 44 + 40 * (0.44 - y)]; };
const pointsOf = (w, h, at, four = false) => { const many = four ? 4 : 3; const b = new Uint8Array(w * h * many).fill(255); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) at((x + 0.5) / w, (y + 0.5) / h).forEach((v, e) => { b[(y * w + x) * many + e] = Math.max(0, Math.min(255, Math.round(v))); }); return b; };

test('grass is known by its colour, also when everything is red in the evening', () => {
  const [w, h] = [ACROSS, Math.round((ACROSS * 16) / 9)];
  const leaves = leavesOf({ data: pointsOf(w, h, seen(VIEW, {}), true), width: w, height: h }, 0.44 * h);
  assert.equal(leaves.length, w * h);
  const at = (side, far) => leaves[Math.floor((VIEW.horizon + (VIEW.eye / far) / (2 * Math.tan((35 * Math.PI) / 180))) * h) * w + Math.floor((0.5 + side / far / (2 * Math.tan((35 * Math.PI) / 180)) / (9 / 16)) * w)];
  for (const [side, far] of [[0, 2.4], [-0.5, 3.1], [0.6, 4.2], [0, 5]]) assert.ok(at(side, far) > 70, `the grass at ${side}, ${far}: ${at(side, far)}`);
  for (const [side, far] of [[0, 7], [-1.5, 6.9], [1.8, 7.1], [0, 6.4]]) assert.ok(at(side, far) < 12, `the road at ${side}, ${far}: ${at(side, far)}`);
  for (let y = 0; y < Math.floor(0.42 * h); y += 9) for (let x = 0; x < w; x += 9) assert.equal(leaves[y * w + x], 0, 'the sky is no grass');
  // One kind of ground is all of it grass, and nobody finds a road in it.
  const field = leavesOf({ data: pointsOf(w, h, (x, y) => (y < 0.44 ? [200, 80, 40] : meadow({ side: x * 3, far: 2 + y * 3 })), true), width: w, height: h }, 0.44 * h);
  for (let y = Math.ceil(0.55 * h); y < h - 5; y += 11) for (let x = 5; x < w - 5; x += 11) assert.ok(field[y * w + x] > 60, `nothing moves at ${x}, ${y}`);
  const { between, apart } = twoHeaps([...Array(300).fill(-1.4), ...Array(200).fill(0.2)]);
  assert.ok(between > -1.4 && between <= 0.2 && apart > 1.4, `${between} ${apart}`);
  assert.equal(twoHeaps(Array(50).fill(0.1)).apart, 0);
  // Where the horizon of a picture from another spot lies: in its middle for somebody who looks straight ahead, above it for one who looks down.
  assert.equal(horizonOf({ pitch: 0, fov: 80 }), 0.5);
  assert.ok(horizonOf({ pitch: -60, fov: 84 }) < -0.4);
});

const video = { id: 'wind-test', kit: { hill: { id: 'hill', name: 'A hill', kind: 'picture', type: 'place', original: [{ file: 'hill.png' }], width: 720, height: 1280 } } };
test('a scene keeps how strong the wind is, and one without it stays as it was', () => {
  const scene = cleanScene({ ...blankScene(), background: { asset: 'hill' }, view: VIEW });
  assert.equal('wind' in JSON.parse(JSON.stringify(scene)).background, false, 'nobody asked for wind');
  const blowing = cleanScene({ ...scene, background: { ...scene.background, wind: 0.8 } });
  assert.equal(blowing.background.wind, 0.8);
  assert.deepEqual(cleanScene(blowing), blowing, 'cleaning it once more changes nothing');
  assert.equal(planOf(video, blowing).background.wind, 0.8);
  for (const [said, kept] of [[7, 1], [-2, undefined], [0, undefined], ['x', undefined], [null, undefined]]) assert.equal(cleanScene({ ...scene, background: { ...scene.background, wind: said } }).background.wind, kept, String(said));
  const project = { id: 'wind-test', kit: video.kit };
  assert.notEqual(drawnKey(project, { composite: scene }), drawnKey(project, { composite: blowing }), 'it is another film');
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
const picture = (file, w, h, at, four) => { assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', four ? 'rgba' : 'rgb24', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: pointsOf(w, h, at, four) }).status, 0); return file; };
const pixelsOf = (file) => spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e9 }).stdout;
const bring = async (file, name, type) => {
  const { id } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${id}?name=${encodeURIComponent(name)}`, fs.readFileSync(file), 'application/octet-stream');
  return (await call('PUT', `/api/library/trays/${id}`, { type })).added[0];
};

test('the ground stands still and only the tips of the grass move, the first moment and the road stay, and every moment is always the same', { skip: BROWSER ? false : 'needs a browser without a window' }, async () => {
  const background = await bring(picture(path.join(dir, 'meadow.png'), 720, 1280, seen(VIEW, {})), 'meadow.png', 'place');
  const post = await bring(picture(path.join(dir, 'post.png'), 200, 600, (x, y) => (Math.abs(x - 0.5) < 0.42 && y > 0.03 && y < 0.97 ? [150, 150, 158 + 40 * y, 255] : [0, 0, 0, 0]), true), 'Plain post.png', 'prop');
  const made = await call('POST', '/api/composites', { title: 'A meadow', uses: [post], background, seconds: 9 });
  const project = getProject(made.id);
  const scene = project.scenes[0];
  // Stands still for four seconds, then goes to where the meadow was painted once more, and stands there.
  const spot = { x: 1.2, y: 0, z: 3.4, yaw: 10, pitch: -30, fov: 80, width: 450, height: 800 };
  const keys = [[0, 0, 0], [4, 0, 0], [6, 1.2, 3.4, 10, -30], [9, 1.2, 3.4, 10, -30]].map(([t, x, z, yaw = 0, pitch = 0]) => ({ t, x, y: 0, z, yaw, pitch, roll: 0 }));
  const calm = { ...scene.composite, seconds: 9, view: VIEW, camera: { kind: 'own', keys }, things: scene.composite.things.map((t) => ({ ...t, tall: 1, keys: [{ t: 0, side: -0.55, far: 3.2 }] })) };
  const media = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', project.id, 'media');
  fs.mkdirSync(media, { recursive: true });
  picture(path.join(media, 'nearer-one.png'), spot.width, spot.height, seen({ horizon: 0.5, eye: VIEW.eye, fov: spot.fov }, spot));
  const [w, h] = [360, 640];
  let n = 0;
  const draw = async (wind, t, more = {}) => {
    scene.composite = cleanScene({ ...calm, background: { ...calm.background, ...(wind && { wind }), ...more } });
    const file = path.join(dir, `w-${n += 1}.png`);
    await stillAt(project, t, file, { width: w, height: h, sceneId: scene.id });
    return pixelsOf(file);
  };
  // How much the ground differs between two pictures, for the spots that are asked for.
  const differs = (a, b, which, eyes = {}) => {
    let [sum, many] = [0, 0];
    for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) {
      const g = toGroundFrom(VIEW, { ...FIRST, ...eyes }, (x + 0.5) / w, (y + 0.5) / h, 9 / 16);
      if (!which(g && g.far !== undefined ? g : null, (x + 0.5) / w, (y + 0.5) / h)) continue;
      const i = (y * w + x) * 3;
      sum += (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3; many += 1;
    }
    assert.ok(many > 150, `only ${many} points`);
    return sum / many;
  };
  const clear = (g) => Math.abs(g.side + 0.55) > 0.75; // of the post and its shadow
  const grass = (g) => g && !onRoad(g) && edge(g) > 0.8 && g.far < 14 && clear(g);
  const road = (g) => g && onRoad(g) && edge(g) > 0.35 && clear(g);
  const still = await draw(0, 2);
  assert.equal(differs(await draw(0, 3), still, (g) => !g || clear(g)), 0, 'without wind nothing moves');
  same(await draw(1, 0), await draw(0, 0), 'the first moment is as it was painted');
  const blows = await draw(1, 2);
  const near = (g) => grass(g) && g.far < 4.5;
  const [tips, deep] = [differs(blows, still, (g) => near(g) && tuft(g) > 1.2), differs(blows, still, (g) => near(g) && tuft(g) < 0.75)];
  assert.ok(tips > 0.35, `the tips hardly move: ${tips}`);
  assert.ok(deep < 0.3 * tips, `the ground between them moves with them: ${deep}, and the tips ${tips}`);
  // No piece of the meadow goes anywhere: from side to side, each of them fits best where it was painted. The first wind in here pushed it a few centimetres.
  for (const t of [2, 2.4, 2.8, 3.2]) {
    const now = t === 2 ? blows : await draw(1, t);
    for (let y = Math.round(0.72 * h); y + 60 <= h; y += 50) for (let x = 20; x + 90 <= w - 10; x += 80) {
      const off = (by) => { let sum = 0; for (let j = y; j < y + 60; j += 1) for (let i = x; i < x + 90; i += 1) sum += Math.abs(now[(j * w + i + by) * 3 + 1] - still[(j * w + i) * 3 + 1]); return sum; };
      const best = [-3, -2, -1, 0, 1, 2, 3].map((by) => [off(by), by]).sort((a, b) => a[0] - b[0])[0][1];
      assert.equal(best, 0, `at ${t} s the ground at ${x}, ${y} is ${best} points beside itself`);
    }
  }
  assert.ok(differs(blows, still, road) < 0.15, `the road moves: ${differs(blows, still, road)}`);
  assert.ok(differs(blows, still, (g, x, y) => y > 0.36 && y < 0.42) < 0.3, 'the sky right above the hills moves');
  const post2 = (g, x, y) => { const f = 1 / (2 * Math.tan((35 * Math.PI) / 180)); const [across, down] = [0.5 + (-0.55 / 3.2) * f * (16 / 9), 0.44 + (1.62 / 3.2) * f]; return Math.abs(x - across) < 0.05 && y < down - 0.05 && y > down - 0.19; };
  assert.ok(differs(blows, still, post2) < 0.3, `whoever stands there moves: ${differs(blows, still, post2)}`);
  // A little later it is a little different, and drawn once more it is the same again.
  const [soon, later] = [await draw(1, 2.02), await draw(1, 2.6)];
  assert.ok(differs(blows, soon, grass) < 0.35 * differs(blows, later, grass), `it jumps: ${differs(blows, soon, grass)} after a fiftieth of a second, ${differs(blows, later, grass)} after six tenths`);
  same(await draw(1, 2), blows, 'the same moment always looks the same');
  assert.ok(differs(await draw(0.4, 2), still, grass) < 0.8 * differs(blows, still, grass), 'less wind moves it less');
  // Where the place was painted once more, it blows there as well, and its road stands still, too.
  const nearer = [{ ...spot, file: 'nearer-one.png', of: viewKey(cleanScene(calm)) }];
  const there = [await draw(0, 8, { nearer }), await draw(1, 8, { nearer })];
  assert.ok(differs(...there, (g) => grass(g) && Math.hypot(g.side - 1.2, g.far - 3.4) < 3, spot) > 0.09, `the grass hardly moves from close by: ${differs(...there, (g) => grass(g) && Math.hypot(g.side - 1.2, g.far - 3.4) < 3, spot)}`);
  assert.ok(differs(...there, (g) => g && onRoad(g) && edge(g) > 0.5 && Math.abs(g.side - 1.2) < 1.5, spot) < 0.3, `the road moves from close by: ${differs(...there, (g) => g && onRoad(g) && edge(g) > 0.5 && Math.abs(g.side - 1.2) < 1.5, spot)}`);
  // Two pictures never have the same blade at the same spot. The ones that sway are those of the picture that is seen, also when there is another one of the same ground.
  const aside = { ...spot, x: 0.6, z: 2.7 };
  picture(path.join(media, 'nearer-two.png'), spot.width, spot.height, seen({ horizon: 0.5, eye: VIEW.eye, fov: spot.fov }, aside, other));
  const both = [...nearer, { ...aside, file: 'nearer-two.png', of: nearer[0].of }];
  const two = [await draw(0, 8, { nearer: both }), await draw(1, 8, { nearer: both })];
  const close = (g) => grass(g) && Math.hypot(g.side - 1.2, g.far - 3.4) < 2.6;
  const [light, dark] = [differs(...two, (g) => close(g) && tuft(g) > 1.2, spot), differs(...two, (g) => close(g) && tuft(g) < 0.75, spot)];
  assert.ok(light > 0.09, `the blades that are seen hardly move: ${light}`);
  assert.ok(dark < 0.5 * light, `the ground between them moves: ${dark}, and the blades ${light}`);
});

test('the wind blows on from one scene to the next, and only a film begins as it was painted', { skip: BROWSER ? false : 'needs a browser without a window' }, async () => {
  const background = await bring(picture(path.join(dir, 'on.png'), 720, 1280, seen(VIEW, {})), 'Meadow in the evening.png', 'place');
  const made = await call('POST', '/api/composites', { title: 'Two scenes', background, seconds: 4 });
  const project = getProject(made.id);
  const [scene] = project.scenes;
  const first = cleanScene({ ...scene.composite, seconds: 4, view: VIEW, camera: { kind: 'you' }, you: { start: { side: 0, far: 0, turn: 0 }, does: [{ id: 'w', what: 'wait', seconds: 3 }] } });
  const [w, h] = [360, 640];
  let n = 0;
  const draw = async (composite, t, wind) => {
    scene.composite = cleanScene({ ...composite, background: { ...composite.background, wind } });
    const file = path.join(dir, `on-${n += 1}.png`);
    await stillAt(project, t, file, { width: w, height: h, sceneId: scene.id });
    return pixelsOf(file);
  };
  const next = { ...onwardFrom(project, cleanScene({ ...first, background: { ...first.background, wind: 0.8 } })), you: { ...onwardFrom(project, first).you, does: first.you.does } };
  assert.deepEqual([next.background.wind, next.you.start.since], [0.8, 4], 'it is as strong as before, and the scene knows for how long the film has been running');
  const differs = (a, b) => { let [sum, many] = [0, 0]; for (let y = Math.floor(h * 0.5); y < h; y += 1) for (let x = 0; x < w * 3; x += 1) { sum += Math.abs(a[y * w * 3 + x] - b[y * w * 3 + x]); many += 1; } return sum / many; };
  const [ends, begins] = [await draw(first, 4, 0.8), await draw(next, 0, 0.8)];
  const [still, stillThen] = [await draw(first, 4, undefined), await draw(next, 0, undefined)];
  const [moved, jumps, usual] = [differs(begins, stillThen), differs(ends, begins), differs(still, stillThen)];
  assert.ok(moved > 0.08, `the second scene begins as if there had been no wind: ${moved}`);
  assert.ok(jumps < usual + 0.2 * moved, `the grass jumps where one scene goes over into the next: ${jumps}, and ${usual} without any wind`);
});
