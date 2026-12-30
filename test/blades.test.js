// Whoever stands in the grass has some of it in front of their feet, see public/composite/blades.js. A blue crate on a meadow that is painted here out of single
// bright blades, with a road of bare earth in it. What is measured: how much of the crate the blades hide, how high they reach, that none grow out of the
// road, and that they stay behind when the crate is lifted and don't come along to where it is put down.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { can } from './figure-shapes.js';
import { sandbox } from './helpers.js';

const dir = sandbox();
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
const { createServer } = await import('../server.js');
const { stillAt } = await import('../src/composite/film.js');
const { getProject } = await import('../src/storage.js');
const { toGroundFrom } = await import('../public/composite/moves.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { youOf } = await import('../public/composite/you.js');
const FF = process.env.FFMPEG_PATH || 'ffmpeg';

const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); server.closeAllConnections(); });
const base = `http://127.0.0.1:${server.address().port}`;
const call = async (method, url, body, type = 'application/json') => (await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) })).json();
const pixelsOf = (file) => spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e9 }).stdout;
// at: for each point of the picture, from 0 to 1, its four numbers.
function painted(name, w, h, at) {
  const file = path.join(dir, `${name}.png`);
  const b = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) b.set(at((x + 0.5) / w, (y + 0.5) / h).map((v) => Math.max(0, Math.min(255, Math.round(v)))), (y * w + x) * 4);
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: b }).status, 0);
  return file;
}
async function bring(name, type, file) {
  const { id } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${id}?name=${name}${path.extname(file)}`, fs.readFileSync(file), 'application/octet-stream');
  return (await call('PUT', `/api/library/trays/${id}`, { type })).added[0];
}

test('how much grass is in front of somebody, and whether only grass counts, belongs to a scene', () => {
  const clean = (more) => cleanScene({ background: { kind: 'colour' }, seconds: 3, things: [{ id: 't1', asset: 'a1', keys: [{ t: 0, side: 0, far: 4 }], tall: 1, ...more }] }).things[0];
  assert.equal(clean({ sink: 0.14, grass: true }).grass, true);
  assert.equal(clean({ sink: 0.14 }).grass, undefined);
  assert.equal(clean({ sink: 0.14, grass: 'yes' }).grass, undefined);
});

test('blades of the meadow hide the foot of what stands in it, and they neither grow out of a road nor come along with it', { skip: BROWSER ? false : 'needs a browser without a window' }, async () => {
  const VIEW = { horizon: 0.44, eye: 1.62, fov: 70 };
  const ROAD = [0.3, 3.2];
  const blade = ({ side, far }) => { const v = Math.max(0, Math.sin(side * 160 + 2.2 * Math.sin(far * 23)) * 1.6 - 0.75); return [22 + 100 * v, 26 + 128 * v, 14 + 40 * v]; };
  const meadow = painted('meadow', 720, 1280, (x, y) => {
    const g = toGroundFrom(VIEW, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }, x, y, 9 / 16);
    if (!g || g.far === undefined || Math.hypot(g.side, g.far) > 70) return [190, 90, 60, 255];
    return [...(g.side > ROAD[0] && g.side < ROAD[1] ? [104 + 14 * Math.sin(g.side * 90) * Math.sin(g.far * 70), 46, 34] : blade(g)), 255];
  });
  const crate = painted('crate', 300, 400, (x, y) => (x < 0.04 || x > 0.96 || y < 0.03 || y > 0.97 ? [0, 0, 0, 0] : [40, 70, 235, 255]));
  const [background, box] = [await bring('meadow', 'place', meadow), await bring('crate', 'prop', crate)];
  const made = await call('POST', '/api/composites', { title: 'A crate', uses: [box], background, seconds: 6 });
  const project = getProject(made.id);
  const [scene] = project.scenes;
  const [thing] = scene.composite.things;
  const [w, h] = [540, 960];
  const [SINK, TALL] = [0.14, 0.44];
  let n = 0;
  const still = async (more, t, change) => {
    scene.composite = cleanScene({ ...scene.composite, seconds: 6, view: VIEW, light: { ...scene.composite.light, shadow: 0, grain: 0 }, things: [{ ...thing, tall: TALL, shadow: false, look: { much: 0 }, ...more }], ...change });
    const file = path.join(dir, `seen-${(n += 1)}.png`);
    await stillAt(project, t, file, { width: w, height: h, sceneId: scene.id });
    if (process.env.KEEP) fs.copyFileSync(file, path.join(process.env.KEEP, `blades-${n}.png`));
    return pixelsOf(file);
  };
  const isCrate = (p, i) => p[i + 2] > 60 && p[i + 2] > 1.7 * p[i] && p[i + 2] > 1.5 * p[i + 1];
  // What became of the crate, for each centimetre above the ground: how much of it is hidden. a: without the grass, b: with it.
  const hidden = (a, b) => {
    let [top, foot] = [h, 0];
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (isCrate(a, (y * w + x) * 3)) { top = Math.min(top, y); foot = Math.max(foot, y); }
    assert.ok(foot - top > 40, `the crate is ${foot - top} points high`);
    const metre = (foot + 1 - top) / (TALL * 0.97);
    const rows = Array.from({ length: 43 }, () => [0, 0]);
    for (let y = top; y <= foot; y += 1) for (let x = 0; x < w; x += 1) { const i = (y * w + x) * 3; if (!isCrate(a, i)) continue; const cm = Math.min(42, Math.floor(((foot + 0.5 - y) / metre) * 100)); rows[cm][0] += 1; if (!isCrate(b, i)) rows[cm][1] += 1; }
    const part = (from, to) => { const [all, gone] = rows.slice(from, to).reduce(([p, q], [r, s]) => [p + r, q + s], [0, 0]); return gone / Math.max(1, all); };
    return part;
  };
  const same = (a, b, what) => { let most = 0; for (let i = 0; i < a.length; i += 1) most = Math.max(most, Math.abs(a[i] - b[i])); assert.ok(most <= 2, `${what}: ${most} of 255`); };
  const near = { camera: { kind: 'own', keys: [0, 6].map((t) => ({ t, x: -0.9, y: -0.1, z: 1.9, yaw: 0, pitch: -26, roll: 0 })) } };

  // From where the place was painted, and from close by, with a wind and without one.
  for (const [what, keys, change] of [['from afar', { side: -0.6, far: 3 }, { camera: { kind: 'still' } }], ['from close by', { side: -0.9, far: 3.2 }, { ...near, background: { ...scene.composite.background, wind: 1 } }]]) {
    const where = { keys: [{ t: 0, ...keys }] };
    const part = hidden(await still(where, 1, change), await still({ ...where, sink: SINK, grass: true }, 1, change));
    assert.ok(part(0, 2) > 0.85, `${what}: right above the ground ${Math.round(part(0, 2) * 100)} % are hidden`);
    assert.ok(part(5, 10) > 0.08 && part(5, 10) < 0.7, `${what}: further up only single blades, ${Math.round(part(5, 10) * 100)} %`);
    assert.ok(part(0, 5) > part(5, 10) && part(5, 10) > part(10, 14), `${what}: fewer and fewer`);
    assert.ok(part(20, 42) < 0.005, `${what}: and none above the grass`);
  }
  // On the road nothing grows. What somebody has chosen for its stones stays as it was.
  const road = { keys: [{ t: 0, side: 1.4, far: 4 }] };
  const bare = await still(road, 1, { camera: { kind: 'still' } });
  same(bare, await still({ ...road, sink: SINK, grass: true }, 1, { camera: { kind: 'still' } }), 'on the road');
  assert.ok(hidden(bare, await still({ ...road, sink: SINK }, 1, { camera: { kind: 'still' } }))(0, 2) > 0.5, 'and stones are in front of it when somebody wants that');

  // A 3D file stands in the same grass.
  fs.writeFileSync(path.join(dir, 'can.glb'), can().glb());
  const solid = await bring('can', 'prop', path.join(dir, 'can.glb'));
  const second = await call('POST', '/api/composites', { title: 'A can', uses: [solid], background, seconds: 6 });
  const [other] = getProject(second.id).scenes;
  const drawn = async (things, name) => {
    const project_ = getProject(second.id);
    project_.scenes[0].composite = cleanScene({ ...other.composite, seconds: 6, view: VIEW, light: { ...other.composite.light, grain: 0 }, ...near, things });
    const file = path.join(dir, `${name}.png`);
    await stillAt(project_, 1, file, { width: w, height: h, sceneId: other.id });
    if (process.env.KEEP) fs.copyFileSync(file, path.join(process.env.KEEP, `solid-${name}.png`));
    return pixelsOf(file);
  };
  const can_ = { ...other.composite.things[0], tall: TALL, shadow: false, keys: [{ t: 0, side: -0.9, far: 3.2 }] };
  const [none, a, b] = [await drawn([], 'none'), await drawn([can_], 'plain'), await drawn([{ ...can_, sink: SINK, grass: true }], 'grass')];
  const differs = (p, q, i) => Math.max(...[0, 1, 2].map((k) => Math.abs(p[i + k] - q[i + k]))) > 14;
  let [top, foot] = [h, 0];
  const rows = Array.from({ length: h }, () => [0, 0]);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const i = (y * w + x) * 3; if (!differs(none, a, i)) continue; top = Math.min(top, y); foot = Math.max(foot, y); rows[y][0] += 1; if (differs(a, b, i)) rows[y][1] += 1; }
  const share = (from, to) => { const [all, gone] = rows.slice(Math.round(foot - to * (foot - top)), Math.round(foot - from * (foot - top))).reduce(([p, q], [r, s]) => [p + r, q + s], [0, 0]); return gone / Math.max(1, all); };
  assert.ok(foot - top > 60, `it is ${foot - top} points high`);
  assert.ok(share(0, 0.15) > 0.25, `blades in front of its foot, ${Math.round(share(0, 0.15) * 100)} %`);
  assert.ok(share(0.5, 1) < 0.01, `and none further up, ${Math.round(share(0.5, 1) * 1000) / 10} %`);

  // Lifted out of the grass it is whole, and where it is put down on the road it stays so. The grass is shorter here, so that it is still seen by then.
  const story = { seconds: 14, camera: { kind: 'you' }, you: { wait: 0.4, does: [{ id: 'd1', what: 'take', thing: thing.id }, { id: 'd2', what: 'walk', to: { side: 1, far: 4.2 } }, { id: 'd3', what: 'put' }] } };
  const start = { keys: [{ t: 0, side: -0.9, far: 2.2 }] };
  const short = { sink: 0.06, grass: true };
  scene.composite = cleanScene({ ...scene.composite, things: [{ ...thing, ...start, tall: TALL }], ...story });
  const plan = planOf(project, scene.composite);
  const [hold] = plan.you.holds;
  const above = (t) => youOf(plan).where(thing.id, t)?.above ?? 0;
  let up = hold.from;
  while (above(up) < 0.09) { up += 0.02; assert.ok(up < hold.to, 'it is lifted'); }
  const seen = (p) => { let k = 0; for (let i = 0; i < p.length; i += 3) if (isCrate(p, i)) k += 1; return k; };
  for (const [what, t, whole] of [['before it is lifted', hold.from - 0.1, false], ['in the hand', up, true], ['where it was put down', hold.to + 0.1, true]]) {
    const [a, b] = [await still(start, t, story), await still({ ...start, ...short }, t, story)];
    assert.ok(seen(a) > 3000, `${what}: ${seen(a)} points of it are seen`);
    if (whole) same(a, b, what); else assert.ok(seen(b) < 0.985 * seen(a), `${what}: ${seen(b)} of ${seen(a)} points`);
  }
  const { side, above: high = 0 } = youOf(plan).where(thing.id, hold.to + 0.1);
  assert.ok(side > ROAD[0] && side < ROAD[1] && high < 0.01, `it stands on the road, at ${side}`);
});
