// What stands at a place by itself, like the bush beside the road: it stands upright from wherever somebody looks, whoever goes past behind it is hidden by
// it and whoever is in front of it hides it, and it comes along with its place. A blue post on a grey ground, and a plain red board as the character.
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
const { createComposite, placesHere, stillAt } = await import('../src/composite/film.js');
const { getProject } = await import('../src/storage.js');
const { viewKey } = await import('../public/composite/nearer.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { rootedAt } = await import('../public/composite/seen.js');
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const RAD = Math.PI / 180;

const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); server.closeAllConnections(); });
const base = `http://127.0.0.1:${server.address().port}`;
async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  return res.json();
}
const picture = (file, w, h, at) => {
  const pixels = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) pixels.set(at((x + 0.5) / w, (y + 0.5) / h), (y * w + x) * 4);
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: pixels }).status, 0);
  return file;
};
const pixelsOf = (file, format = 'rgb24') => spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', format, '-'], { maxBuffer: 1e9 }).stdout;
async function bring(name, type, file) {
  const { id } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${id}?name=${name}.png`, fs.readFileSync(file), 'application/octet-stream');
  return (await call('PUT', `/api/library/trays/${id}`, { type })).added[0];
}

test('the bush of the evening hill comes along with its place, and only for the view in which it was measured', async () => {
  const places = placesHere().filter((p) => p.stands?.length);
  for (const place of places) {
    const { id } = await createComposite({ title: place.name, background: { place: place.id } });
    const project = getProject(id);
    const scene = project.scenes[0].composite;
    const { stands } = planOf(project, scene).background;
    assert.deepEqual(stands.map(({ file, side, far, low, wide, tall }) => ({ file, side, far, low, wide, tall })), place.stands);
    for (const s of stands) {
      assert.ok(fs.existsSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'kit', project.scenes[0].composite.background.asset, s.file)), s.url);
      assert.ok(s.wide > 0 && s.tall > 0 && s.low <= 0 && s.low > -s.tall / 2, 'its foot reaches the ground');
    }
    const other = structuredClone(scene); other.view.horizon += 0.05;
    assert.equal(planOf(project, cleanScene(other)).background.stands, undefined);
  }
});

test('it stands upright from everywhere, and it hides what is behind it', { skip: BROWSER ? false : 'needs a browser without a window' }, async () => {
  const flat = picture(path.join(dir, 'grey.png'), 360, 640, (x, y) => (y < 0.44 ? [200, 200, 200, 255] : [90, 90, 90, 255]));
  const board = picture(path.join(dir, 'board.png'), 200, 400, (x, y) => (x > 0.1 && x < 0.9 && y > 0.05 && y < 0.95 ? [220, 30, 30, 255] : [0, 0, 0, 0]));
  // The post fills the middle half of its picture. Around it there is nothing.
  const post = (x) => (x > 0.25 && x < 0.75 ? [20, 40, 230, 255] : [0, 0, 0, 0]);
  const background = await bring('grey', 'place', flat);
  const red = await bring('board', 'character', board);
  const made = await call('POST', '/api/composites', { title: 'A post', uses: [red], background, seconds: 9 });
  const project = getProject(made.id);
  const scene = project.scenes[0];
  const VIEW = { horizon: 0.44, eye: 1.62, fov: 70 };
  const SPOTS = [[0, 0, 0], [3, 1, -28], [-2.5, 2, 34], [1, 3.5, -12]];
  const keys = SPOTS.flatMap(([x, z, yaw], i) => [0, 1].map((e) => ({ t: i * 2 + e, x, y: 0, z, yaw, pitch: 0, roll: 0 })));
  const [thing] = scene.composite.things;
  const at = (far, side = 0) => cleanScene({ ...scene.composite, seconds: 9, view: VIEW, light: { ...scene.composite.light, shadow: 0 }, camera: { kind: 'own', keys }, things: [{ ...thing, tall: 1.8, keys: [{ t: 0, side, far }] }] });
  scene.composite = at(40, 30); // the board is far away
  const kit = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', project.id, 'kit', scene.composite.background.asset);
  picture(path.join(kit, 'post.png'), 200, 400, post);
  const POST = { file: 'post.png', side: 0.5, far: 6, low: 0, wide: 1.6, tall: 1.5, of: viewKey(scene.composite) };
  const [w, h] = [270, 480];
  const draw = async (name, t, more = {}) => { const file = path.join(dir, `${name}.png`); await stillAt(project, t, file, { width: w, height: h, sceneId: scene.id, ...more }); return file; };
  const without = pixelsOf(await draw('without', 0.5));
  project.kit[scene.composite.background.asset].stands = [POST];
  // Blue is the post, red is the board.
  const blue = (p, x, y) => { const i = (y * w + x) * 3; return p[i + 2] > p[i] + 60 && p[i + 2] > p[i + 1] + 60; };
  const isRed = (p, x, y) => { const i = (y * w + x) * 3; return p[i] > p[i + 2] + 60; };
  const count = (p, is) => { let n = 0; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) n += is(p, x, y) ? 1 : 0; return n; };
  assert.equal(count(without, blue), 0);
  const f = h / 2 / Math.tan((VIEW.fov / 2) * RAD);
  for (const [i, [x, z, yaw]] of SPOTS.entries()) {
    const p = pixelsOf(await draw(`from-${i}`, i * 2 + 0.5));
    const [dx, dz] = [POST.side - x, POST.far - z];
    const [across, ahead] = [dx * Math.cos(yaw * RAD) - dz * Math.sin(yaw * RAD), dx * Math.sin(yaw * RAD) + dz * Math.cos(yaw * RAD)];
    const row = (up) => VIEW.horizon * h + (f * (VIEW.eye - up)) / ahead;
    const [top, foot] = [row(POST.tall), row(0)];
    const middle = w / 2 + (f * across) / ahead;
    const edges = (y) => { const on = [...Array(w).keys()].filter((c) => blue(p, c, Math.round(y))); assert.ok(on.length, `from spot ${i} there is no post in row ${y}`); return [on[0], on.at(-1) + 1]; };
    // Its left and right edges are the same high up and far down: it does not lean.
    const [high, low] = [edges(top + 4), edges(foot - 4)];
    for (const e of [0, 1]) near(high[e], low[e], 1.6, `spot ${i}, it leans:`);
    near((high[0] + high[1]) / 2, middle, 2.5, `spot ${i}, its middle:`);
    near(high[1] - high[0], (f * POST.wide * 0.5) / ahead, 6, `spot ${i}, how wide:`);
    const rows = [...Array(h).keys()].filter((y) => blue(p, Math.round(middle), y));
    near(rows[0], top, 2, `spot ${i}, its top:`); near(rows.at(-1) + 1, foot, 2, `spot ${i}, its foot:`);
    // And the same in numbers, for whoever looks at the finished film.
    const [{ corners, edges: box, away }] = rootedAt(planOf(project, scene.composite), i * 2 + 0.5, w / h);
    const [left, right] = [0.25, 0.75].map((k) => (corners[3][0] + (corners[2][0] - corners[3][0]) * k) * w);
    near(left, low[0], 3, `spot ${i}, its left edge in numbers:`); near(right, low[1], 3, `spot ${i}, its right edge in numbers:`);
    near(box.top * h, top, 5, `spot ${i}, its top in numbers:`); near(box.bottom * h, foot, 5, `spot ${i}, its foot in numbers:`);
    near(away, ahead, 0.05, `spot ${i}, how far away:`);
  }
  // Somebody behind it is hidden by it, somebody in front of it hides it.
  const red_ = {};
  for (const [name, far] of [['behind', 8], ['before', 4]]) {
    scene.composite = at(far, 0.5);
    red_[name] = pixelsOf(await draw(name, 0.5));
  }
  const post_ = count(pixelsOf(path.join(dir, 'from-0.png')), blue);
  assert.ok(Math.abs(count(red_.behind, blue) - post_) < post_ * 0.03, 'nothing covers it');
  assert.ok(count(red_.behind, isRed) > 300, 'and beside it the board is seen');
  assert.ok(count(red_.before, blue) < post_ * 0.12, `the board in front covers it: ${count(red_.before, blue)} of ${post_}`);
  // Everybody alone, to be laid over the place later: what it hides is cut out, and it isn't in it itself.
  scene.composite = at(8, 0.5);
  const alone = pixelsOf(await draw('alone', 0.5, { only: 'things' }), 'rgba');
  const f0 = Math.round(VIEW.horizon * h + (f * 1) / POST.far); const c0 = Math.round(w / 2 + (f * POST.side) / POST.far);
  assert.equal(alone[(f0 * w + c0) * 4 + 3], 0, 'where the post stands nothing is left');
  // In two layers, so that a video AI can make the first one anew: it belongs to the first one and leaves a hole in that of the own files.
  assert.ok(Math.abs(count(pixelsOf(await draw('you', 0.5, { only: 'you' })), blue) - post_) < post_ * 0.03);
  const files = pixelsOf(await draw('files', 0.5, { only: 'files' }), 'rgba');
  assert.ok(files[(f0 * w + c0) * 4 + 3] < 3, `the layer of the own files is ${files[(f0 * w + c0) * 4 + 3]} of 255 there where the post stands`);
  // The place alone has it.
  assert.ok(Math.abs(count(pixelsOf(await draw('place', 0.5, { only: 'place' })), blue) - post_) < post_ * 0.03);
  // Whoever paints the place anew from another spot has to see it without it, because it stands there by itself.
  const seen = { x: 0, y: 0, z: 0.5, yaw: 0, pitch: 0, fov: 70, width: w, height: h };
  assert.equal(count(pixelsOf(await draw('seen', 0.5, { only: 'place', seen })), blue), 0);
  // The wind goes through it as well: its foot stays where it is, and its top sways by some centimetres. A film begins with it as it was painted, and the
  // same moment always looks the same.
  const [W, H] = [540, 960];
  const [far, still] = [at(40, 30), [0, 9].map((t) => ({ t, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }))];
  const middles = async (wind, t) => {
    scene.composite = cleanScene({ ...far, background: { ...far.background, wind }, camera: { kind: 'own', keys: still } });
    const p = pixelsOf(await draw(`wind-${wind}-${t}`, t, { width: W, height: H }));
    return [POST.tall - 0.1, 0.1].map((up) => {
      const y = Math.round(VIEW.horizon * H + (2 * f * (VIEW.eye - up)) / POST.far);
      let [sum, all] = [0, 0];
      for (let x = 0; x < W; x += 1) { const i = (y * W + x) * 3; const b = Math.max(0, p[i + 2] - p[i]); sum += b * x; all += b; }
      return sum / all;
    });
  };
  const metre = (2 * f) / POST.far; // in points of the picture
  const calm = await middles(undefined, 3);
  for (const [n, v] of (await middles(1, 0)).entries()) near(v, calm[n], 0.01, 'the first moment:');
  const sways = []; for (const t of [0.8, 1.7, 2.6, 3.5, 4.4]) sways.push(await middles(1, t));
  const [tops, feet] = [0, 1].map((n) => sways.map((v) => Math.abs(v[n] - calm[n]) / metre));
  assert.ok(Math.max(...tops) > 0.003 && Math.max(...tops) < 0.02, `its top moves by ${tops} metres`);
  assert.ok(Math.max(...feet) < 0.002, `its foot moves by ${feet} metres`);
  assert.deepEqual(await middles(1, 2.6), sways[2]);
});
