// Scenes that are put together from somebody's own files: where everybody stands, how they go there, what the app says about it, and that nothing
// that was brought along or made before is ever changed. Everything in it is a plain shape that this test draws itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { can, cart, robot } from './figure-shapes.js';
import { sandbox } from './helpers.js';

const dir = sandbox();
// A browser without a window draws the pictures, where there is one.
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
process.env.NOSTALGIA_SCENES = '180x320x12x1';
// What stands in front is cut out of the background, which needs a Python with OpenCV.
process.env.NOSTALGIA_LOCAL_DIR = path.join(dir, 'local');
const eyes = spawnSync('python3', ['-c', 'import cv2, numpy, sys; print(sys.executable)'], { encoding: 'utf8' });
const { createServer } = await import('../server.js');
const { stillAt } = await import('../src/composite/film.js');
const { getProject } = await import('../src/storage.js');
const { checkPlan } = await import('../public/composite/check.js');
const { guessHorizon, guessLight, readPlace } = await import('../public/composite/light.js');
const { eyesAt, facingAt, FAR, goingAt, highAt, phaseAt, thingAt, toGround, toGroundFrom, toPicture, toPictureFrom } = await import('../public/composite/moves.js');
const { blankScene, cleanScene, farOf, placeNew, planOf, usualActs } = await import('../public/composite/plan.js');
const { TIMES } = await import('../public/composite/you.js');
const { measure } = await import('../src/checks.js');
const { narratorPython } = await import('../src/local.js');
const { decode, RATE } = await import('../src/mix.js');
// Not a link: a Python in an environment of its own would not find its packages then.
if (eyes.status === 0) { fs.mkdirSync(path.dirname(narratorPython()), { recursive: true }); fs.writeFileSync(narratorPython(), `#!/bin/sh\nexec '${eyes.stdout.trim()}' "$@"\n`, { mode: 0o755 }); }
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); server.closeAllConnections(); });
const FF = process.env.FFMPEG_PATH || 'ffmpeg';

async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) || body instanceof Uint8Array ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
// A picture out of a function: [r, g, b, a] at every point.
function painted(name, w, h, at) {
  const pixels = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) pixels.set(at(x, y), (y * w + x) * 4);
  const file = path.join(dir, name);
  const r = spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: pixels });
  assert.equal(r.status, 0, String(r.stderr));
  return file;
}
const pixelsOf = (file, w, h) => { const r = spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 }); assert.equal(r.stdout.length, w * h * 4, String(r.stderr)); return (x, y) => [...r.stdout.subarray((Math.round(y) * w + Math.round(x)) * 4, (Math.round(y) * w + Math.round(x)) * 4 + 4)]; };
async function bring(files, more) {
  const { body: { id } } = await call('POST', '/api/library/trays', {});
  for (const file of files) assert.equal((await call('POST', `/api/library/trays/${id}?name=${encodeURIComponent(path.basename(file))}`, fs.readFileSync(file), 'application/octet-stream')).status, 201);
  const { status, body } = await call('PUT', `/api/library/trays/${id}`, more);
  assert.ok(status < 300 && !body.problems.length, JSON.stringify(body).slice(0, 300));
  return body.added[0];
}
const sha = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

// A place: blue above, green below, and the line between them at 45 of 100. A post: grey, 40 wide and 200 high, in a picture with room around it.
const place = painted('place.png', 540, 960, (_, y) => (y < 432 ? [110, 150, 210, 255] : [70, 110, 60, 255]));
const post = painted('post.png', 120, 240, (x, y) => (x >= 40 && x < 80 && y >= 20 && y < 220 ? [200, 60, 60, 255] : [0, 0, 0, 0]));
fs.writeFileSync(path.join(dir, 'boxes.glb'), robot().glb());
fs.writeFileSync(path.join(dir, 'cart.glb'), cart().glb());
const [hill, stick, body, wagon] = [await bring([place], { type: 'place', name: 'Hill' }), await bring([post], { type: 'prop', name: 'Post' }), await bring([path.join(dir, 'boxes.glb')], { type: 'character', name: 'Boxes' }), await bring([path.join(dir, 'cart.glb')], { type: 'vehicle', name: 'Cart' })];
assert.equal((await call('PUT', `/api/library/${stick.profile}`, { tall: 1 })).status, 200);

const VIEW = { horizon: 0.45, eye: 1.6, fov: 55 };
const ASPECT = 9 / 16;

test('a spot on the ground and the point of the picture above it belong together, also while the viewer moves', () => {
  for (const spot of [{ side: 0, far: 3 }, { side: -1.2, far: 6 }, { side: 4, far: 25 }]) {
    const p = toPicture(VIEW, spot, ASPECT);
    const back = toGround(VIEW, p.x, p.y, ASPECT);
    near(back.side, spot.side, 1e-6); near(back.far, spot.far, 1e-6);
    for (const eyes of [{ x: 0.3, y: 0.05, z: 1.2 }, { x: 0, y: 0, z: 0.4, yaw: 12, pitch: -6, roll: 3 }]) {
      const q = toPictureFrom(VIEW, eyes, spot, ASPECT);
      const again = toGroundFrom(VIEW, eyes, q.x, q.y, ASPECT);
      near(again.side, spot.side, 1e-6); near(again.far, spot.far, 1e-6);
    }
  }
  // Twice as far away is half as large, and above the horizon there is no ground.
  near(highAt(VIEW, 1.7, 3), 2 * highAt(VIEW, 1.7, 6), 1e-9);
  assert.equal(toGround(VIEW, 0.5, 0.1, ASPECT).far, FAR);
});

test('somebody goes from spot to spot, and steps and wheels go along with the way', () => {
  const who = { tall: 1.7, keys: [{ t: 1, side: 0, far: 6 }, { t: 3, side: 2, far: 6 }, { t: 5, side: 2, far: 3 }] };
  assert.equal(thingAt(who, 0).side, 0);
  assert.equal(thingAt(who, 9).far, 3);
  near(thingAt(who, 9).gone, 5, 1e-9);
  near(thingAt({ ...who, way: 'steady' }, 2).side, 1, 1e-9);
  assert.ok(thingAt(who, 1.2).side < thingAt({ ...who, way: 'steady' }, 1.2).side, 'starts gently');
  // One round of its movement goes 0.8 metres: after 5 metres it is six rounds and a quarter further.
  near(phaseAt({ ...who, play: { stride: 0.8 } }, 1.2, 9), (5 / 0.8) * 1.2, 1e-9);
  // Out and back again: the wheels are where they were.
  const there = { tall: 1, keys: [{ t: 0, side: 0, far: 5 }, { t: 1, side: 2, far: 5 }, { t: 2, side: 0, far: 5 }] };
  near(thingAt(there, 2).rolled, 0, 1e-9);
  near(thingAt(there, 2).gone, 4, 1e-9);
  near(goingAt({ ...there, way: 'steady' }, 0.5).speed, 2, 1e-6);
});

test('who walks turns into the way and back, and a vehicle never turns on the spot', () => {
  const keys = [{ t: 1, side: -2, far: 6 }, { t: 3, side: 0, far: 6 }];
  const who = { tall: 1.7, look: { facing: 0 }, acts: { turns: true }, keys };
  near(facingAt(who, 0), 0, 1e-6);
  near(facingAt(who, 2), 90, 1e-6);
  near(facingAt(who, 4), 0, 1e-6);
  near(facingAt({ ...who, rolls: 1 }, 0), 90, 1e-6);
  near(facingAt({ ...who, rolls: 1 }, 4), 90, 1e-6);
  near(facingAt({ ...who, acts: {} }, 2), 0, 1e-6);
  const corner = { ...who, rolls: 1, keys: [...keys, { t: 5, side: 0, far: 3 }] };
  let most = 0;
  for (let i = 1; i < 130; i += 1) most = Math.max(most, Math.abs(facingAt(corner, i / 24) - facingAt(corner, (i - 1) / 24)));
  assert.ok(most < 15, `turns ${most} degrees from one picture to the next`);
  near(facingAt(corner, 6), 0, 1e-6, 'towards the viewer');
});

test('what a saved scene may contain, and what is left out of it', () => {
  const s = cleanScene({
    seconds: 900, background: { colour: 'red; background: url(x)' }, view: { horizon: 'a', eye: 1.2 }, light: { shadow: 7, side: -400 }, camera: { kind: 'fly' }, front: [{ id: 'f1', file: '../../secret.png' }],
    things: [{ id: 't1', asset: 'abc', tall: '1.5', keys: [{ t: 3, side: 1, far: 0 }, { t: 0, side: 0, far: 4 }], acts: { clip: 'Walk', walk: 'Walk', then: [{ t: 4, clip: 'Nod' }, { t: 2, watch: true }] }, evil: 1 }, { id: 't1', asset: 'abc' }, { id: 'a b', asset: 'abc' }, { id: 't2' }],
  });
  assert.equal(s.seconds, 60);
  assert.deepEqual(s.background, { colour: '#7d8790' });
  assert.deepEqual([s.view.horizon, s.view.eye, s.light.shadow, s.light.side, s.camera.kind], [0.42, 1.2, 1, -180, 'still']);
  assert.deepEqual(s.front, []);
  assert.equal(s.things.length, 1);
  assert.deepEqual(s.things[0].keys, [{ t: 0, side: 0, far: 4 }, { t: 3, side: 1, far: 0.35 }]);
  assert.deepEqual(s.things[0].acts.then.map((x) => x.t), [2, 4]);
  assert.ok(!('evil' in s.things[0]));
  assert.deepEqual(cleanScene(s), s, 'cleaned twice is the same');
});

test('somebody new gets a spot where all of them can be seen and nobody stands yet', () => {
  const s = blankScene();
  for (const [id, tall, w, h] of [['a', 1.7, 300, 600], ['b', 1.7, 300, 600], ['c', 0.3, 300, 300], ['d', 3, 900, 300]]) {
    const thing = placeNew(s, { id, tall, width: w, height: h, box: [0, 0, 1, 1] }, { name: id });
    const { side, far } = thing.keys[0];
    const wide = (tall * w) / h;
    const [left, right] = [side - wide / 2, side + wide / 2].map((x) => toPicture(s.view, { side: x, far }, ASPECT));
    assert.ok(left.x > 0 && right.x < 1 && left.y < 1 && left.y > s.view.horizon, `${id} from ${left.x} to ${right.x} at ${left.y}`);
    for (const other of s.things) assert.ok(Math.abs(other.keys[0].side - side) > 0.2 || Math.abs(other.keys[0].far - far) > 1, `${id} stands in ${other.id}`);
    s.things.push(thing);
  }
  // Out of a 3D file: its own movement for standing and for walking, or the ones of the app.
  assert.deepEqual(usualActs({ clips: [{ name: 'a|Idle', label: 'Idle' }, { name: 'a|Walk_Cycle', label: 'Walk cycle' }], moves: ['Stands', 'Walks'] }), { clip: 'a|Idle', walk: 'a|Walk_Cycle', turns: true });
  assert.deepEqual(usualActs({ clips: [], moves: ['Stands', 'Walks'] }), { clip: 'Stands', walk: 'Walks', turns: true });
  assert.deepEqual(usualActs({ clips: [], moves: [], can: { roll: true } }), { turns: true });
  assert.deepEqual(usualActs({ clips: [{ name: 'dance', label: 'Dance' }], moves: ['Stands', 'Walks'] }), { clip: 'dance', walk: 'Walks', turns: true });
});

test('the app says what would look wrong, before anything is drawn', () => {
  const asset = { id: 'a', kind: 'picture', width: 300, height: 600, box: [0, 0, 1, 1] };
  const kinds = (things, more = {}, a = asset) => checkPlan({ seconds: 6, view: VIEW, camera: { kind: 'breath' }, background: { kind: 'picture' }, assets: { a }, things: things.map((t, i) => ({ id: `t${i}`, asset: 'a', name: `T${i}`, tall: 0.6, ...t })), ...more }).found.map((f) => f.kind).sort();
  assert.deepEqual(kinds([{ keys: [{ t: 0, side: 0, far: 4 }] }]), []);
  assert.deepEqual(kinds([{ keys: [{ t: 0, side: 0, far: 4 }, { t: 3, side: 1, far: 4 }] }]), ['sliding']);
  assert.deepEqual(kinds([{ play: { stride: 0.5 }, keys: [{ t: 0, side: 0, far: 4 }, { t: 3, side: 1, far: 4 }] }]), []);
  assert.deepEqual(kinds([{ keys: [{ t: 0, side: 0, far: 4, above: 0.4 }] }]), ['floating']);
  assert.deepEqual(kinds([{ keys: [{ t: 0, side: 9, far: 4 }] }]), ['hidden']);
  assert.deepEqual(kinds([{ keys: [{ t: 0, side: 0, far: 4 }] }, { keys: [{ t: 0, side: 0.05, far: 4.02 }] }]), ['collision']);
  assert.deepEqual(kinds([{ keys: [{ t: 0, side: 0, far: 4 }] }], { camera: { kind: 'still' } }), ['frozen']);
  assert.deepEqual(kinds([{ tall: 1.7, keys: [{ t: 0, side: 0, far: 2 }] }]), ['soft']);
  // Eight metres in two seconds is no walk.
  assert.deepEqual(kinds([{ tall: 1.7, acts: { walk: 'Walks' }, keys: [{ t: 0, side: 0, far: 12 }, { t: 2, side: 0, far: 4 }] }], {}, { id: 'a', kind: 'model', figure: { moves: ['Walks'], size: { x: 1.8, y: 1.8, z: 0.3 } } }), ['hurry']);
});

test('the line of the ground and the side of the light are found in a picture', () => {
  const picture = (at) => { const [width, height] = [48, 85]; const data = new Uint8ClampedArray(width * height * 4); for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) data.set(at(x / width, y / height), (y * width + x) * 4); return { data, width, height }; };
  const evening = picture((x, y) => (y > 0.55 ? [40, 45, 30, 255] : (x - 0.8) ** 2 + ((y - 0.45) * 1.8) ** 2 < 0.02 ? [255, 230, 180, 255] : [150, 90, 80, 255]));
  const line = guessHorizon(evening);
  near(line.at, 0.55, 0.03);
  assert.ok(line.sure > 0.5, String(line.sure));
  const light = guessLight(readPlace(evening), { horizon: 0.55 });
  assert.ok(light.side > 20 && light.high < 40, JSON.stringify(light));
  // Only grass, dark and light without any order: there is no line in it.
  const grass = (x, y) => { const n = Math.sin(x * 9631.7 + y * 5381.3) * 43758.5; return 70 + 40 * (n - Math.floor(n)); };
  assert.ok(guessHorizon(picture((x, y) => { const v = grass(x, y); return [v * 0.8, v, v * 0.5, 255]; })).sure < 0.3, 'no line in a picture of the ground');
});

let film;
test('a video of own files is an ordinary video, and the files themselves stay as they are', async () => {
  const made = await call('POST', '/api/composites', { title: 'Post on a hill', uses: [stick, body], background: hill, seconds: 2 });
  assert.equal(made.status, 201);
  film = made.body;
  assert.equal(film.options.kind, 'composite');
  const [{ id: scene, composite }] = film.scenes;
  assert.deepEqual(composite.things.map((t) => [t.name, t.tall]), [['Post', 1], ['Boxes', 1.82]]);
  // The library and the copy in the video hold exactly the same bytes, and the library's stay.
  const originals = [...fs.readdirSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'library'), { recursive: true })].filter((f) => /original-/.test(f)).map((f) => path.join(process.env.NOSTALGIA_DATA_DIR, 'library', f));
  assert.equal(originals.length, 4);
  const [mine, theirs] = [[post, place, path.join(dir, 'boxes.glb')].map(sha).sort(), [...fs.readdirSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', film.id, 'kit'), { recursive: true })].filter((f) => /original-/.test(f)).map((f) => sha(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', film.id, 'kit', f))).sort()];
  assert.deepEqual(theirs, mine);
  // Somebody else comes in, takes the place of somebody, and the next scene goes on where this one ends.
  const step = async (what, more) => { const r = await call('POST', `/api/projects/${film.id}/composite/${what}`, { scene, ...more }); assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200)); film = r.body; return r.body; };
  const { added } = await step('things', wagon);
  assert.equal(film.scenes[0].composite.things.find((t) => t.id === added).name, 'Cart');
  const c = structuredClone(film.scenes[0].composite);
  c.things[1].keys = [{ t: 0, side: 1, far: 6 }, { t: 1.5, side: 0.4, far: 4 }];
  c.things[1].acts.then = [{ t: 1, clip: 'Nod', feeling: { sad: 0.7 } }];
  c.things[2].keys = [{ t: 0, side: -1, far: 7 }, { t: 2, side: -1, far: 5 }];
  c.things[0].to = 1;
  c.sound = { place: 'birds', loud: 0.8, hits: [{ id: 'h1', t: 1, name: 'door-slam' }] };
  assert.equal((await call('PUT', `/api/projects/${film.id}`, { part: true, scenes: [{ id: scene, composite: c }] })).status, 200);
  await step('scene', { after: scene });
  assert.equal(film.scenes.length, 2);
  const next = film.scenes[1].composite;
  assert.deepEqual(next.things.map((t) => t.name), ['Boxes', 'Cart'], 'who was gone stays away');
  assert.deepEqual(next.sound, { place: 'birds', loud: 0.8 }, 'the birds go on, and the door doesn\'t slam a second time');
  assert.deepEqual(next.things[0].keys, [{ t: 0, side: 0.4, far: 4 }]);
  assert.deepEqual([next.things[0].acts.clip, next.things[0].acts.feeling, next.things[0].acts.then], ['Nod', { sad: 0.7 }, undefined]);
  near(next.things[1].look.facing, 0, 1e-6, 'it stands as it drove');
  // Another file for the cart.
  await step('swap', { scene: film.scenes[1].id, thing: next.things[1].id, ...stick });
  assert.equal(film.scenes[1].composite.things[1].acts, undefined);
  for (const f of originals) assert.ok(fs.existsSync(f));
  // What can't be: no such scene, no such file, somebody who isn't there.
  assert.equal((await call('POST', `/api/projects/${film.id}/composite/things`, { scene: 'no', ...stick })).status, 404);
  assert.equal((await call('POST', `/api/projects/${film.id}/composite/things`, { scene, profile: '../..', asset: 'x' })).status, 404);
  assert.ok((await call('POST', '/api/composites', { uses: [{ profile: stick.profile, asset: 'nothing' }] })).status >= 400);
});

test('it is drawn where it stands, as large as it is, and the background stays as it was', { skip: BROWSER ? false : 'no browser here that draws' }, async () => {
  const [w, h] = [270, 480];
  const made = (await call('POST', '/api/composites', { title: 'Drawn', uses: [stick], background: hill, seconds: 2 })).body;
  const c = structuredClone(made.scenes[0].composite);
  Object.assign(c, { view: VIEW, camera: { kind: 'still' }, light: { side: 90, high: 45, shadow: 0.8, blur: 0.2, much: 0, haze: 0, grain: 0, bright: 0, warm: 0 } });
  Object.assign(c.things[0], { tall: 1, keys: [{ t: 0, side: 0.3, far: 4 }] });
  await call('PUT', `/api/projects/${made.id}`, { part: true, scenes: [{ id: made.scenes[0].id, composite: c }] });
  const file = await stillAt(getProject(made.id), 0, path.join(dir, 'drawn.png'), { width: w, height: h });
  const at = pixelsOf(file, w, h);
  const same = (a, b, by, what) => a.slice(0, 3).forEach((v, i) => near(v, b[i], by, what));
  same(at(20, 40), [110, 150, 210], 1, 'sky');
  same(at(20, 440), [70, 110, 60], 1, 'ground');
  const foot = toPicture(VIEW, { side: 0.3, far: 4 }, ASPECT);
  const top = toPicture(VIEW, { side: 0.3, far: 4, above: 1 }, ASPECT);
  const red = ([r, g]) => r > 1.6 * g;
  const x = foot.x * w;
  for (const [y, inside] of [[top.y * h - 2, false], [top.y * h + 3, true], [foot.y * h - 3, true], [foot.y * h + 3, false]]) assert.equal(red(at(x, y)), inside, `at ${y}: ${at(x, y)}`);
  // It is a fifth as wide as it is high.
  const half = ((foot.y - top.y) * h) / 5 / 2;
  for (const [dx, inside] of [[-half - 2, false], [-half + 2, true], [half - 2, true], [half + 2, false]]) assert.equal(red(at(x + dx, (foot.y * h + top.y * h) / 2)), inside, `at ${dx}`);
  // The sun is on the right, so the shadow lies to the left and not to the right.
  const [left, right] = [-1, 1].map((side) => Math.min(...[0, 1, 2, 3, 4, 5, 6].map((dy) => at(x + side * (half + 12), foot.y * h + dy)[1])));
  assert.ok(left < right - 15, `${left} and ${right}`);
  // By itself it has nothing around it.
  const alone = pixelsOf(await stillAt(getProject(made.id), 0, path.join(dir, 'alone.png'), { width: w, height: h, only: 'things' }), w, h);
  assert.equal(alone(20, 40)[3], 0);
  assert.equal(alone(x, (foot.y * h + top.y * h) / 2)[3], 255);
});

test('the page shows an own scene also the second and the third time', { skip: BROWSER ? false : 'no browser here that draws' }, async () => {
  // The page itself, and a few lines at its end that press its buttons and send back what it says.
  const presses = async () => {
    const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
    const until = async (what, find) => { for (let i = 0; i < 400; i += 1) { const x = find(); if (x) return x; await wait(50); } throw new Error(`${what} never came`); };
    const press = async (words) => (await until(words, () => [...document.querySelectorAll('button')].find((b) => b.offsetParent && b.textContent.trim() === words))).click();
    const said = [];
    try {
      for (let i = 0; i < 3; i += 1) {
        await press('Animate something');
        await press('Animate my own files');
        const veil = await until('The scene', () => document.querySelector('.composer-screen')?.offsetParent && document.querySelector('.composer-veil'));
        await until('The picture', () => veil.hidden || /can't/.test(veil.textContent));
        said.push(veil.hidden ? 'shown' : veil.textContent);
        await press('New video');
        await until('The start page', () => !document.querySelector('.composer-screen').offsetParent);
      }
    } catch (err) { said.push(err.message); }
    await fetch('/said', { method: 'POST', body: JSON.stringify(said) });
  };
  const { promise, resolve } = Promise.withResolvers();
  const front = http.createServer(async (req, res) => {
    const parts = []; for await (const part of req) parts.push(part);
    if (req.url === '/said') { res.end(); return resolve(JSON.parse(Buffer.concat(parts))); }
    const r = await fetch(base + req.url, { method: req.method, headers: { ...(req.headers['content-type'] && { 'content-type': req.headers['content-type'] }) }, ...(parts.length && { body: Buffer.concat(parts) }) });
    const body = Buffer.from(await r.arrayBuffer());
    res.writeHead(r.status, { 'content-type': r.headers.get('content-type') ?? 'text/plain' });
    return res.end(req.url === '/' ? String(body).replace('</body>', `<script type="module">(${presses})();</script></body>`) : body);
  }).listen(0, '127.0.0.1');
  await new Promise((r) => { front.once('listening', r); });
  const window = spawn(BROWSER, ['--headless=new', '--no-sandbox', `--user-data-dir=${path.join(dir, 'window')}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-component-update', '--window-size=1406,800', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `http://127.0.0.1:${front.address().port}/`], { stdio: 'ignore' });
  const tooLong = setTimeout(() => resolve(['The page never answered.']), 90000);
  const said = await promise;
  clearTimeout(tooLong);
  window.kill('SIGKILL');
  front.close();
  front.closeAllConnections();
  assert.deepEqual(said, ['shown', 'shown', 'shown']);
});

test('a 3D figure stands in the same light as a flat picture, and hides what is behind it', { skip: BROWSER ? false : 'no browser here that draws' }, async () => {
  const [w, h] = [270, 480];
  const made = (await call('POST', '/api/composites', { title: 'Both', uses: [stick, body], background: hill, seconds: 2 })).body;
  const c = structuredClone(made.scenes[0].composite);
  Object.assign(c, { view: VIEW, camera: { kind: 'still' }, light: { ...c.light, side: 60, high: 40, shadow: 0.5, much: 0.6, haze: 0, grain: 0 } });
  Object.assign(c.things[0], { tall: 1.9, keys: [{ t: 0, side: 0, far: 5 }] });
  Object.assign(c.things[1], { tall: 1.8, keys: [{ t: 0, side: 0, far: 3.6 }], acts: { clip: 'Stands', alive: false } });
  await call('PUT', `/api/projects/${made.id}`, { part: true, scenes: [{ id: made.scenes[0].id, composite: c }] });
  const draw = async (name, more = {}) => { const p = getProject(made.id); Object.assign(p.scenes[0].composite, more); return pixelsOf(await stillAt(p, 0, path.join(dir, name), { width: w, height: h }), w, h); };
  const front = await draw('front.png');
  const chest = toPicture(VIEW, { side: 0, far: 3.6, above: 1.3 }, ASPECT);
  const [cx, cy] = [chest.x * w, chest.y * h];
  const shirt = front(cx, cy);
  assert.ok(shirt[0] > 1.4 * shirt[1], `the red of its shirt ${shirt}`);
  // The post is in front now, so it hides the middle of the body.
  const things = [{ ...c.things[0], keys: [{ t: 0, side: 0, far: 2.6 }] }, c.things[1]];
  const behind = await draw('behind.png', { things });
  assert.notDeepEqual(behind(cx, cy), shirt);
  const [bright, flat] = [0.2126 * shirt[0] + 0.7152 * shirt[1] + 0.0722 * shirt[2], behind(cx, cy)];
  assert.ok(flat[0] > 1.7 * flat[1], `the red of the post ${flat}`);
  assert.ok(bright > 20 && bright < 150, `neither black nor glowing: ${bright}`);
});

test('what I pour out of is tipped in my hand, a flat picture as well as a 3D file', { skip: BROWSER ? false : 'no browser here that draws' }, async () => {
  const [w, h] = [270, 480];
  const file = path.join(dir, 'Red can.glb');
  fs.writeFileSync(file, can().glb());
  for (const thing of [stick, await bring([file], { type: 'prop', name: 'Red can' })]) {
    const made = (await call('POST', '/api/composites', { title: 'Poured', uses: [thing, wagon], background: hill, seconds: 5 })).body;
    const c = structuredClone(made.scenes[0].composite);
    const [mine, box] = c.things.map((x) => x.id);
    Object.assign(c, { view: VIEW, camera: { kind: 'you' }, light: { ...c.light, haze: 0, grain: 0, bright: 0, warm: 0 } });
    Object.assign(c.things[0], { tall: 0.4, keys: [{ t: 0, side: 0.3, far: 2 }] });
    Object.assign(c.things[1], { tall: 1.1, keys: [{ t: 0, side: 0, far: 2.4 }] });
    c.you = { wait: 0.1, has: { right: mine }, does: [{ id: 'a1', what: 'pour', thing: mine, to: box }] };
    await call('PUT', `/api/projects/${made.id}`, { part: true, scenes: [{ id: made.scenes[0].id, composite: c }] });
    const project = getProject(made.id);
    const does = planOf(project, project.scenes[0].composite).you.does.find((d) => d.what === 'pour');
    // Everything red of it, as points around its middle.
    const red = async (name, t) => {
      const at = pixelsOf(await stillAt(project, t, path.join(dir, `${name}.png`), { width: w, height: h, only: 'things' }), w, h);
      const all = [];
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const [r, g, b, a] = at(x, y); if (a > 128 && r > 60 && r > 1.9 * g && r > 1.9 * b) all.push([x, y]); }
      assert.ok(all.length > 300, `${all.length} red points`);
      const middle = [0, 1].map((i) => all.reduce((sum, p) => sum + p[i], 0) / all.length);
      return { all: all.map((p) => [p[0] - middle[0], p[1] - middle[1]]), middle };
    };
    const [before, tipped, after] = [await red('up', does.from + TIMES.lifted - 0.02), await red('tipped', does.from + TIMES.tipped + 0.3), await red('back', does.to - TIMES.hang + 0.27)];
    // By how many degrees the one has to be turned so that it lies on the other.
    const turned = (a, b) => {
      const there = new Set(b.all.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`));
      const fits = (by) => { const [cos, sin] = [Math.cos((by * Math.PI) / 180), Math.sin((by * Math.PI) / 180)]; return a.all.filter(([x, y]) => there.has(`${Math.round(x * cos - y * sin)} ${Math.round(x * sin + y * cos)}`)).length; };
      return Array.from({ length: 90 }, (_, i) => i - 10).reduce((best, by) => (fits(by) > fits(best) ? by : best), 0);
    };
    // The spout goes down on the right. A box is seen from above, so its outline tells less of it.
    const by = turned(before, tipped);
    assert.ok(thing === stick ? by > 50 && by < 66 : by > 15, `tipped by ${by}`);
    near(turned(before, after), 0, 12, 'and upright again');
  }
});

test('how far away something of the background stands', () => {
  const scene = { ...blankScene(), view: VIEW, background: { asset: 'a', zoom: 1, x: 0.5, y: 0.5 } };
  const f = { box: [0.2, 0.5, 0.4, 0.3], foot: { x: 0.4, y: 0.8 } };
  near(farOf(f, scene, [1080, 1920]), toGround(VIEW, 0.4, 0.8, ASPECT).far, 1e-9, 'where its foot touches the ground');
  // A wide picture is cut at both sides, a zoomed one everywhere, and then the same foot is elsewhere on the ground.
  near(farOf(f, scene, [3840, 1920]), toGround(VIEW, 0.5, 0.8, ASPECT).far, 1e-9);
  const closer = { ...scene, background: { ...scene.background, zoom: 2 } };
  assert.ok(farOf({ ...f, foot: { x: 0.4, y: 0.6 } }, closer, [1080, 1920]) < farOf({ ...f, foot: { x: 0.4, y: 0.6 } }, scene, [1080, 1920]));
  near(farOf({ ...f, foot: { x: 0.4, y: 0.8 } }, closer, [1080, 1920]), toGround(VIEW, 0.5, 1, ASPECT).far, 1e-9, 'below the picture');
  assert.equal(farOf({ box: [0, 0, 1, 0.3], foot: { x: 0.5, y: 0.3 } }, scene, [1080, 1920]), 2, 'a branch that hangs down is near');
  assert.equal(farOf({ ...f, far: 7 }, scene, [1080, 1920]), 7, 'what somebody has said counts');
  // What is saved of it, and what isn't.
  const { front } = cleanScene({ front: [{ id: 'f1', file: 'front-ab.png', name: ' Fence ', box: [0.1, 0.2, 0.3, 9], foot: { x: 0.5, y: 'low' }, more: 1 }, { id: 'f1', file: 'front-cd.png' }, { id: 'f2', file: 'original.png' }] });
  assert.deepEqual(front, [{ id: 'f1', file: 'front-ab.png', name: 'Fence', box: [0.1, 0.2, 0.3, 1], foot: { x: 0.5, y: 1 } }]);
});

test('a wall of the background hides whoever goes behind it, and only behind it', { skip: !BROWSER ? 'no browser here that draws' : eyes.status !== 0 ? 'needs a Python with OpenCV' : false }, async () => {
  const [w, h] = [270, 480];
  // The same place with a yellow wall in it, whose foot is at 80 of 100. It has bricks, as nothing in a photo is of one colour.
  const wall = (x, y) => (x >= 170 && x < 390 && y >= 520 && y < 768 ? [220 - ((x >> 4) % 2) * 14, 190 - ((y >> 4) % 2) * 14, 40, 255] : null);
  const yard = await bring([painted('yard.png', 540, 960, (x, y) => wall(x, y) ?? (y < 432 ? [110 + (y >> 5), 150, 210, 255] : [70 + ((x * 7 + y * 13) % 9), 110 + ((x * 5 + y * 3) % 9), 60, 255]))], { type: 'place', name: 'Yard' });
  const made = (await call('POST', '/api/composites', { title: 'Behind', uses: [stick], background: yard, seconds: 2 })).body;
  const scene = made.scenes[0].id;
  // Somebody paints one rough line over the wall.
  const line = fs.readFileSync(painted('line.png', 540, 960, (x, y) => (Math.abs(y - 640) < 22 && x > 200 && x < 360 ? [0, 255, 0, 255] : [0, 0, 0, 0])));
  const front = await call('POST', `/api/projects/${made.id}/composite/front?scene=${scene}&marks=keep`, line, 'image/png');
  assert.equal(front.status, 200, front.body.error);
  [170 / 540, 520 / 960, 220 / 540, 248 / 960].forEach((v, i) => near(front.body.box[i], v, 0.012, 'where the wall is'));
  near(front.body.foot.y, 0.8, 0.006, 'its foot');
  assert.equal((await fetch(base + front.body.url)).status, 200);
  assert.deepEqual(getProject(made.id).scenes[0].composite.front, [], 'nothing in the scene has changed yet');
  const c = structuredClone(made.scenes[0].composite);
  Object.assign(c, { view: VIEW, camera: { kind: 'still' }, light: { ...c.light, much: 0, haze: 0, grain: 0, shadow: 0 }, front: [{ id: 'f1', name: 'Wall', ...front.body }] });
  const far = toGround(VIEW, 0.5, 0.8, ASPECT).far;
  Object.assign(c.things[0], { tall: 1.7, keys: [{ t: 0, side: 0, far: far * 1.5 }] });
  assert.equal((await call('PUT', `/api/projects/${made.id}`, { part: true, scenes: [{ id: scene, composite: c }] })).status, 200);
  let n = 0;
  const draw = async (more = {}) => { const p = getProject(made.id); Object.assign(p.scenes[0].composite, more); return pixelsOf(await stillAt(p, 0, path.join(dir, `wall-${n += 1}.png`), { width: w, height: h }), w, h); };
  const [red, yellow] = [([r, g]) => r > 1.6 * g, ([r, g, b]) => g > 2.2 * b && r > 1.02 * g];
  const [x, low, high] = [w / 2, 0.62 * h, 0.48 * h];
  const behind = await draw();
  assert.ok(yellow(behind(x, low)), `the wall hides the lower part: ${behind(x, low)}`);
  assert.ok(red(behind(x, high)), `and the upper part looks over it: ${behind(x, high)}`);
  const before = await draw({ things: [{ ...c.things[0], keys: [{ t: 0, side: 0, far: far * 0.8 }] }] });
  assert.ok(red(before(x, low)), `in front of the wall nothing is hidden: ${before(x, low)}`);
  // With nobody there, the place looks as it did without a wall that was cut out.
  const [plain, cut] = [await draw({ things: [], front: [] }), await draw({ things: [] })];
  for (const [px, py] of [[20, 40], [x, low], [0.32 * w - 3, low], [0.32 * w + 3, low], [x, 0.8 * h - 3], [x, 0.8 * h + 4], [250, 440]]) plain(px, py).forEach((v, i) => near(cut(px, py)[i], v, 6, `at ${px} ${py}`));
  // Two steps to the side: the wall moves against the hill behind it, and doesn't stay there a second time.
  const step = { camera: { kind: 'own', much: 1, keys: [{ t: 0, x: 0.8, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }] }, things: [] };
  const [twice, once] = [await draw({ ...step, front: [] }), await draw(step)];
  const where = (picture) => { const all = []; for (let px = 0; px < w; px += 1) if (yellow(picture(px, 0.56 * h))) all.push(px); return [all[0], all.at(-1), all.length]; };
  const shift = toPicture(VIEW, { side: 0, far }, ASPECT).x - toPicture(VIEW, { side: 0.8, far }, ASPECT).x;
  const [from, to] = where(once);
  near(from, (170 / 540 + shift) * w, 3, `the left edge, ${where(twice)}`);
  near(to, (390 / 540 + shift) * w, 3, 'the right edge');
});

test('the finished video, and going back to an earlier one', { skip: BROWSER ? false : 'no browser here that draws' }, async () => {
  const made = (await call('POST', '/api/composites', { title: 'Twice', uses: [stick], background: hill, seconds: 1 })).body;
  const scene = made.scenes[0].id;
  // asks: whether its first picture has to be seen before it is filmed, because it is another one than before.
  const run = async (asks = true) => {
    const r = await call('POST', `/api/projects/${made.id}/runs`, { kind: 'video' });
    assert.ok(r.status < 300, JSON.stringify(r.body).slice(0, 300));
    await rests();
    const { body: { asks: open } } = await call('GET', `/api/projects/${made.id}`);
    assert.equal(open.length, asks ? 1 : 0);
    for (const ask of open) assert.equal((await call('POST', `/api/projects/${made.id}/approval/${ask.id}`, { answer: 'yes' })).status, 200);
    return rests();
  };
  const rests = async () => {
    for (let i = 0; i < 600; i += 1) { const { body: { runs } } = await call('GET', '/api/status'); const mine = runs.find((x) => x.projectId === made.id); if (!mine || !['queued', 'running'].includes(mine.status)) { assert.ok(!mine?.error, mine?.error); break; } await new Promise((ok) => { setTimeout(ok, 200); }); }
    return (await call('GET', `/api/projects/${made.id}`)).body;
  };
  const first = await run();
  assert.equal(first.exports.length, 1);
  const [one] = first.media[scene].clips;
  assert.equal(one.way, 'manual');
  const c = structuredClone(first.scenes[0].composite);
  const was = structuredClone(c.things[0].keys);
  c.things[0].keys = [{ t: 0, side: -0.5, far: 5 }];
  Object.assign(c, { seconds: 3, fade: { out: 2.6 } });
  await call('PUT', `/api/projects/${made.id}`, { part: true, scenes: [{ id: scene, composite: c }] });
  const second = await run();
  // At its end it gets dark, as it was made, so the app doesn't say that nothing can be seen there.
  const { dark } = await measure(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', made.id, 'exports', second.exports[0].file));
  assert.ok(dark.at(-1)?.to > c.seconds - 0.2, JSON.stringify(dark));
  assert.ok(!second.exports[0].seen.problems.some((p) => p.what === 'dark'), JSON.stringify(second.exports[0].seen.problems));
  assert.equal(second.media[scene].clips.length, 2, 'the first clip is still there');
  assert.ok(second.media[scene].clip !== one.file);
  const back = await call('POST', `/api/projects/${made.id}/composite/back`, { scene, file: one.file });
  assert.deepEqual(back.body.scenes[0].composite.things[0].keys, was);
  assert.equal(back.body.media[scene].clip, one.file);
  // Only the sound is another one, and the viewer says something with their own voice: no picture is drawn again for that.
  const at = (kind, file) => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', made.id, kind, file);
  const pictures = (file) => spawnSync(FF, ['-v', 'error', '-i', file, '-map', '0:v', '-c', 'copy', '-f', 'md5', '-'], { encoding: 'utf8' }).stdout;
  const loud = async (file, from, to) => { const x = await decode(file); let sum = 0; for (let i = Math.round(from * RATE); i < to * RATE; i += 1) sum += x[i] ** 2; return 10 * Math.log10(sum / ((to - from) * RATE) + 1e-12); };
  const voice = spawnSync(FF, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=f=300:d=0.4,volume=0.8', '-f', 'wav', '-'], { maxBuffer: 1e8 }).stdout;
  assert.ok((await call('POST', `/api/projects/${made.id}/shots/${scene}/recording`, voice, 'audio/wav')).status < 300);
  await call('PUT', `/api/projects/${made.id}`, { part: true, scenes: [{ id: scene, composite: { ...back.body.scenes[0].composite, sound: { place: 'rain' } } }] });
  const heard = await run(false);
  const last = heard.media[scene].clips.at(-1);
  assert.equal(heard.media[scene].clips.length, 3);
  assert.equal(pictures(at('media', last.file)), pictures(at('media', one.file)));
  assert.ok(await loud(at('media', last.file), 0.2, 0.8) > -45, 'the rain is heard in the clip');
  const film_ = at('exports', heard.exports[0].file);
  assert.ok(await loud(film_, 0.55, 0.85) > await loud(film_, 0.05, 0.4) + 6, 'and the voice in the video, half a second into it');
  // The app knows when something is said in it, and only that has to be as loud as in other videos.
  assert.deepEqual(heard.exports[0].spoken, [[0.5, 0.9]]);
  assert.deepEqual(heard.exports[0].seen.problems.filter((p) => p.what === 'loud'), []);
  assert.ok(heard.shots[scene].voice.url.endsWith('.wav') && heard.shots[scene].recording);
});

test('the numbers of the viewer: nobody stands still, and a walk is a walk', () => {
  const still = Array.from({ length: 48 }, (_, i) => eyesAt({ kind: 'breath' }, i / 12, 4));
  assert.ok(still.some((e) => Math.abs(e.y) > 0.002) && still.every((e) => Math.abs(e.x) < 0.02 && Math.abs(e.yaw) < 1));
  const walk = { kind: 'walk', much: 1, go: 2 };
  near(eyesAt(walk, 0, 4).z, 0, 1e-9);
  near(eyesAt(walk, 4, 4).z, 2, 1e-9);
  let most = 0;
  for (let i = 1; i < 192; i += 1) most = Math.max(most, (eyesAt(walk, i / 48, 4).z - eyesAt(walk, (i - 1) / 48, 4).z) * 48);
  assert.ok(most > 0.6 && most < 1, `${most} metres a second`);
  const plan = planOf({ id: 'p', kit: {} }, blankScene());
  assert.equal(plan.background.kind, 'colour');
});
