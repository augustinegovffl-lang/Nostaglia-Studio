// Somebody who sits in the flat picture of a vehicle, for a viewer who stands beside it: they are turned towards the viewer, so that their face stays as it was
// drawn, and the vehicle stays as it is. All shapes are painted here: a plain cart with a post, and a figure of blocks with three dots in its face.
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
const { bringMore, stillAt } = await import('../src/composite/film.js');
const { getProject, projectDir } = await import('../src/storage.js');
const { givenIn } = await import('../src/sight/given.js');
const { layersFor } = await import('../src/shelf.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { eyesSeen, faceSeen, isTurned, narrowAt, pointsAt, turnedPart } = await import('../public/composite/seen.js');
const { driveOf } = await import('../public/composite/drive.js');
const { viewKey } = await import('../public/composite/nearer.js');
const { layersIn, seenFrom, towards } = await import('../public/composite/towards.js');
const { pointsAboard, toWhole } = await import('../public/composite/aboard.js');
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
const skip = BROWSER ? false : 'needs a browser without a window';
const RAD = Math.PI / 180;
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0);

const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); server.closeAllConnections(); });
const base = `http://127.0.0.1:${server.address().port}`;
const call = async (method, url, body, type = 'application/json') => (await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) })).json();
const paint = (width, height, at) => { const data = new Uint8ClampedArray(width * height * 4); for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) data.set(at(x + 0.5, y + 0.5) ?? [0, 0, 0, 0], (y * width + x) * 4); return { data, width, height }; };
const saved = (name, { data, width, height }) => {
  const file = path.join(dir, name);
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-i', '-', '-frames:v', '1', file], { input: Buffer.from(data.buffer) }).status, 0);
  return file;
};
const read = (file) => spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 }).stdout;
const bring = async (file, to) => {
  const { id } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${id}?name=${path.basename(file)}`, fs.readFileSync(file), 'application/octet-stream');
  return (await call('PUT', `/api/library/trays/${id}`, to)).added.at(-1);
};

const within = (x, y, a, b, c, d) => x > a && x < c && y > b && y < d;
// The cart: a door whose edge is at 150, a bonnet before it and a bed behind it, two wheels, a thin post that stands right before the face of whoever sits in it, the
// back of their seat, and a low steering wheel right before their chest, which is wide enough to go on behind it when they are turned.
const WHEELS = [[130, 250, 50], [470, 250, 50]];
const SEAT = [232, 74, 241, 152];
// Both files have twice as many points, so that nothing here is seen enlarged: from closer by a sharp copy of them is shown, see crisp.js.
const TWICE = 2;
const large = (width, height, at) => paint(width * TWICE, height * TWICE, (x, y) => at(x / TWICE, y / TWICE));
const CART = large(600, 330, (x, y) => (WHEELS.some(([a, b, r]) => Math.hypot(x - a, y - b) < r) ? [30, 30, 34, 255] : within(x, y, ...SEAT) ? [150, 84, 36, 255]
  : within(x, y, 329, 112, 333, 139) || (x > 332 && x < 382 && Math.abs(y - 124 - (x - 332) * 0.4) < 1.6) ? [70, 60, 92, 255]
  : within(x, y, 200, 150, 380, 240) || within(x, y, 380, 110, 570, 240) || within(x, y, 30, 120, 200, 240) ? [40, 150, 70, 255] : within(x, y, 306, 20, 312, 152) ? [20, 90, 40, 255] : null));
// The figure: a round head with two eyes and three dots, and a body.
const DOTS = { left: [48, 62, [40, 60, 220]], right: [112, 62, [230, 210, 30]], chin: [80, 98, [220, 30, 190]] };
const PUPILS = [[64, 50], [96, 50]];
const FIGURE = large(160, 300, (x, y) => {
  for (const [a, b, colour] of Object.values(DOTS)) if (Math.hypot(x - a, y - b) < 8) return [...colour, 255];
  for (const [a, b] of PUPILS) { const d = Math.hypot((x - a) / 1.5, y - b); if (d < 3.6) return [30, 26, 24, 255]; if (d < 7) return [250, 250, 246, 255]; }
  return Math.hypot(x - 80, y - 62) < 56 ? [226, 182, 150, 255] : within(x, y, 36, 112, 124, 290) ? [120, 120, 132, 255] : null;
});
const PLACE = { x: 0.86, y: 0.42, size: 0.88, cut: 0.52, tilt: 4 };
// Both together, point by point, out of where the app says that each of the files is.
function together(place) {
  const { width, height, frame } = pointsAboard(place, CART, FIGURE);
  const file = ({ width: w, height: h }) => ({ file: 'x.png', width: w, height: h });
  const at = layersIn({ layers: { who: file(FIGURE), in: file(CART) }, joined: place, width, height });
  const take = ({ data, width: w, height: h }, rows, x, y) => {
    const [u, v] = rows.map((r) => r[0] * x + r[1] * y + r[2]);
    const [fx, fy] = [u * w - 0.5, v * h - 0.5];
    const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
    const sum = [0, 0, 0, 0];
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const [a, b] = [x0 + i, y0 + j];
      if (a < 0 || b < 0 || a >= w || b >= h) continue;
      const k = (b * w + a) * 4;
      const much = Math.abs(1 - i - (fx - x0)) * Math.abs(1 - j - (fy - y0));
      const alpha = data[k + 3] / 255;
      for (const c of [0, 1, 2]) sum[c] += data[k + c] * alpha * much;
      sum[3] += alpha * much;
    }
    return sum;
  };
  const both = paint(width, height, (x, y) => {
    const [p, q] = [x / width, y / height];
    const [v, r] = [take(CART, at.in, p, q), q < at.cut ? take(FIGURE, at.who, p, q) : [0, 0, 0, 0]];
    const [over, below] = place.front ? [r, v] : [v, r];
    const a = over[3] + below[3] * (1 - over[3]);
    return a < 1 / 255 ? null : [...[0, 1, 2].map((c) => (over[c] + below[c] * (1 - over[3])) / a), a * 255];
  });
  return { both, at, frame };
}
// Where a point of the figure, or of the cart, is in the whole picture, from 0 to 1.
const inWhole = (place) => { const { frame } = pointsAboard(place, CART, FIGURE); const to = toWhole({ frame }, place, 600 / 330, 160 / 300); return { figure: ([x, y]) => to.ofRider([x / 160, y / 300]), cart: ([x, y]) => to.ofVehicle([x / 600, y / 330]) }; };

test('in front of them nobody is turned, and from the side their face is never seen from further than 23 degrees', () => {
  for (const a of [0, 3, -8, 12, -12]) assert.equal(seenFrom(a), a);
  let before = 0;
  for (let a = 0; a <= 85; a += 0.5) { const now = seenFrom(a); assert.ok(now >= before && now - before <= 0.5 + 1e-9 && now <= 23, `${a}: ${now}`); before = now; near(seenFrom(-a), -now, 1e-9); }
  const flat = { right: [1, 0, 0], up: [0, 1, 0], out: [0, 0, 1] };
  const from = (side, high, far = 2) => [Math.sin(side * RAD) * Math.cos(high * RAD) * far, Math.sin(high * RAD) * far, Math.cos(side * RAD) * Math.cos(high * RAD) * far];
  assert.deepEqual(towards(flat, from(10, 5)).by, 0);
  for (const [side, high] of [[50, 0], [-50, 20], [70, -30], [25, 10]]) {
    const { right, up, by } = towards(flat, from(side, high));
    near(dot(right, right), 1, 1e-9); near(dot(up, up), 1, 1e-9); near(dot(right, up), 0, 1e-9);
    near(right[1], 0, 1e-9, 'nobody leans over');
    const out = [right[1] * up[2] - right[2] * up[1], right[2] * up[0] - right[0] * up[2], right[0] * up[1] - right[1] * up[0]];
    const left = Math.acos(dot(out, from(side, high, 1))) / RAD;
    assert.ok(left < 27.5 && by > 0, `from ${side}, ${high} they are seen from ${left} degrees at the side`);
  }
  // Through its back a picture is seen the other way round, and it is the same there.
  const [front, back] = [towards(flat, from(50, 10)), towards(flat, from(130, 10))];
  near(back.by, front.by, 1e-9); near(back.right[0], front.right[0], 1e-9); near(back.right[2], -front.right[2], 1e-9);
});

test('both files are found again in the picture of the two, however they were put together', () => {
  for (const place of [PLACE, { ...PLACE, tilt: -20, turn: true, size: 1.4, x: 0.2, y: 0.1 }, { ...PLACE, tilt: 0, y: -0.2, front: true }]) {
    const { at } = together(place);
    const of = inWhole(place);
    const back = (rows, [x, y]) => rows.map((r) => r[0] * x + r[1] * y + r[2]);
    for (const p of [[10, 20], [150, 290], [80, 62]]) back(at.who, of.figure(p)).forEach((v, i) => near(v, p[i] / [160, 300][i], 1e-6, `${JSON.stringify(place)} ${p}`));
    for (const p of [[10, 20], [580, 300]]) back(at.in, of.cart(p)).forEach((v, i) => near(v, p[i] / [600, 330][i], 1e-6));
    near(at.cut, of.cart([0, place.cut * 330])[1], 1e-6);
    assert.equal(at.front, place.front === true);
  }
  // Without somebody's eyes it is about where a head is.
  const { at } = together(PLACE);
  near(at.face[0], inWhole(PLACE).figure([80, 48])[0], 0.01); near(at.face[1], inWhole(PLACE).figure([80, 48])[1], 0.01);
  assert.equal(layersIn({ joined: PLACE }), null); assert.equal(layersIn(null), null);
});

const [w, h] = [540, 960];
// The middle of all points of one colour, from 0 to 1 of the picture, and how many there are.
function middleOf(pixels, [r, g, b]) {
  let [x, y, n] = [0, 0, 0];
  for (let i = 0; i < w * h; i += 1) { const k = i * 4; if (Math.abs(pixels[k] - r) + Math.abs(pixels[k + 1] - g) + Math.abs(pixels[k + 2] - b) < 60) { x += (i % w) + 0.5; y += Math.floor(i / w) + 0.5; n += 1; } }
  return n ? { x: x / n / w, y: y / n / h, n } : null;
}

// A video with the two of them in one picture, with the eyes marked as somebody does it. of: where a point of either is in that picture.
async function besideThem(more) {
  const { both } = together(PLACE);
  const [cart, figure] = [await bring(saved('cart.png', CART), { type: 'vehicle' }), await bring(saved('figure.png', FIGURE), { type: 'character' })];
  const joined = await bring(saved('both.png', both), { profile: cart.profile });
  // Its eyes, as somebody marks them: the line around each opening, seen from the pupil, in heights of the picture.
  const of = inWhole(PLACE);
  const eyes = PUPILS.map((p) => {
    const [x, y] = of.figure(p);
    const line = (from, to) => Array.from({ length: 9 }, (_, i) => { const a = from + ((to - from) * i) / 8; const [u, v] = of.figure([p[0] + 10.5 * Math.cos(a), p[1] - 7 * Math.sin(a)]); return [((u - x) * both.width) / both.height, v - y]; });
    return { x, y, rx: (5.4 * 0.88) / 300, ry: (3.6 * 0.88) / 300, edge: [...line(Math.PI, 0), ...line(0, -Math.PI).slice(1, -1)], right: 8 };
  });
  await call('PUT', `/api/library/${cart.profile}/files/${joined.asset}`, { joined: { who: figure, in: cart, ...PLACE }, eyes });
  const made = await call('POST', '/api/composites', { title: 'Beside the cart', uses: [{ profile: cart.profile, asset: joined.asset }], seconds: 4, ...more });
  const project = getProject(made.id);
  const kit = project.kit[joined.asset];
  assert.deepEqual(Object.keys(kit.layers), ['who', 'in']);
  assert.ok(Object.values(kit.layers).every(({ file }) => fs.existsSync(path.join(projectDir(project.id), 'kit', joined.asset, file))));
  assert.deepEqual([kit.layers.who.width, kit.layers.who.height, kit.eyes.length], [160 * TWICE, 300 * TWICE, 2]);
  return { project, scene: project.scenes[0], joined, kit, of };
}

test('seen from beside the vehicle the face is as it was drawn, what stands before it stays before it, and not one point of the vehicle moves', { skip }, async () => {
  const { project, scene, joined, kit, of } = await besideThem();
  const seen = async (yaw, { layers = true, eyes: look } = {}) => {
    const things = [{ ...scene.composite.things[0], tall: 1.8, turn: undefined, sway: undefined, keys: [{ t: 0, side: 0.1, far: 2.5 }], yaw, shadow: false, look: { asIs: true }, ...(look && { eyes: look }) }];
    scene.composite = cleanScene({ ...scene.composite, background: { colour: '#c9ced6' }, view: { horizon: 0.42, eye: 1.5, fov: 60 }, things });
    const { layers: kept, ...without } = kit;
    project.kit[joined.asset] = layers ? { ...without, layers: kept ?? kit.layers } : without;
    const file = path.join(dir, `${yaw}-${layers}-${look ? 'look' : ''}.png`);
    await stillAt(project, 0, file, { width: w, height: h, sceneId: scene.id });
    const plan = planOf(project, scene.composite);
    return { pixels: read(file), plan, thing: plan.things[0] };
  };
  // Seen from the front it is the same picture, with the two files and without them.
  const [with_, without] = [await seen(8), await seen(8, { layers: false })];
  assert.ok(with_.pixels.equals(without.pixels), 'nothing changes in front of it');
  assert.equal(turnedPart(with_.plan, with_.thing, 0), null);
  assert.equal(isTurned(with_.plan, with_.thing), false);

  const points = Object.values(DOTS).map(([x, y]) => of.figure([x, y]));
  const wide = ({ pixels }) => { const [a, b, c] = Object.values(DOTS).map((d) => middleOf(pixels, d[2])); return { wide: Math.hypot(a.x - b.x, ((a.y - b.y) * h) / w) / Math.hypot((a.x + b.x) / 2 - c.x, (((a.y + b.y) / 2 - c.y) * h) / w), all: [a, b, c] }; };
  const drawn = wide(await seen(0)).wide;
  for (const yaw of [50, -50]) {
    const [now, flat] = [await seen(yaw), await seen(yaw, { layers: false })];
    assert.deepEqual([now.thing, { ...now.thing, flat: true }].map((x) => [isTurned(now.plan, x), !!turnedPart(now.plan, x, 0)]), [[true, true], [true, false]], 'the page knows where it makes a difference');
    // The app knows where every point of them is.
    pointsAt(now.plan, now.thing, 0, points, w / h, { seated: true }).forEach((p, i) => { const { x, y } = wide(now).all[i]; near(x, p.x, 1.2 / w, `${yaw} across ${i}`); near(y, p.y, 1.2 / h, `${yaw} down ${i}`); });
    pointsAt(flat.plan, flat.thing, 0, points, w / h).forEach((p, i) => near(wide(flat).all[i].x, p.x, 1.2 / w));
    assert.ok(wide(flat).wide < 0.72 * drawn, `a flat picture is squeezed: ${wide(flat).wide} of ${drawn}`);
    assert.ok(wide(now).wide > 0.88 * drawn && wide(now).wide < 1.08 * drawn, `the face is as it was drawn: ${wide(now).wide} of ${drawn}`);
    // The vehicle is the same, and its post is still before their face. What differs lies where they sit.
    const part = turnedPart(now.plan, now.thing, 0, { aspect: w / h });
    const [xs, ys] = [part.map((p) => p[0] * w), part.map((p) => p[1] * h)];
    let [other, outside, green, moved] = [0, 0, 0, 0];
    for (let i = 0; i < w * h; i += 1) {
      const k = i * 4;
      const [x, y] = [(i % w) + 0.5, Math.floor(i / w) + 0.5];
      const apart = Math.max(...[0, 1, 2].map((c) => Math.abs(now.pixels[k + c] - flat.pixels[k + c])));
      if (apart > 8) { other += 1; if (x < Math.min(...xs) - 1.5 || x > Math.max(...xs) + 1.5 || y < Math.min(...ys) - 1.5 || y > Math.max(...ys) + 1.5) outside += 1; }
      const isGreen = (p) => p[k + 1] > 1.6 * p[k] && p[k + 1] > 1.6 * p[k + 2];
      if (isGreen(flat.pixels)) { green += 1; if (apart > 12) moved += 1; }
    }
    assert.ok(other > 2000 && outside < 6, `${other} points are others, ${outside} of them where nobody sits`);
    assert.ok(green > 20000 && moved < 0.004 * green, `${moved} of ${green} points of the vehicle`);
    // No thin line stays behind where they are in the picture: what is seen faintly on the plain background lies beside something that is really there.
    const apartAt = (x, y) => { const k = (y * w + x) * 4; return Math.max(...[201, 206, 214].map((v, c) => Math.abs(now.pixels[k + c] - v))); };
    const faint = [];
    for (let y = 2; y < h - 2; y += 1) for (let x = 2; x < w - 2; x += 1) {
      if (apartAt(x, y) < 4) continue;
      let most = 0;
      for (let j = -2; j <= 2; j += 1) for (let i_ = -2; i_ <= 2; i_ += 1) most = Math.max(most, apartAt(x + i_, y + j));
      if (most < 30) faint.push([x, y]);
    }
    assert.ok(faint.length < 4, `${faint.length} faint points beside nothing, the first ones at ${JSON.stringify(faint.slice(0, 5))}`);
    // Their eyes are seen as large as they are now, and whoever compares the film with the files leaves the turned part out.
    assert.ok(eyesSeen(now.plan, now.thing, 0, w / h).wide > 1.25 * eyesSeen(flat.plan, flat.thing, 0, w / h).wide);
  }
  // They can still look elsewhere, and only their eyes change.
  const [still, aside] = [await seen(50), await seen(50, { eyes: { keys: [{ t: 0, x: 1, y: 0 }] } })];
  let changed = 0;
  const [xs, ys] = [0, 1].map((k) => pointsAt(still.plan, still.thing, 0, PUPILS.map((p) => of.figure(p)), w / h, { seated: true }).map((p) => (k ? p.y * h : p.x * w)));
  for (let i = 0; i < w * h; i += 1) {
    const k = i * 4;
    if (Math.max(...[0, 1, 2].map((c) => Math.abs(still.pixels[k + c] - aside.pixels[k + c]))) < 12) continue;
    changed += 1;
    assert.ok(xs.some((x, n) => Math.hypot((i % w) + 0.5 - x, Math.floor(i / w) + 0.5 - ys[n]) < 24), `a point beside the eyes has changed: ${i % w}, ${Math.floor(i / w)}`);
  }
  assert.ok(changed > 20, `${changed} points of the eyes`);

  // For the comparison with the files, see src/sight/given.js.
  scene.composite = cleanScene({ ...scene.composite, seconds: 2, things: [{ ...scene.composite.things[0], yaw: 40, eyes: undefined, keys: [{ t: 0, side: 0, far: 5 }] }] });
  project.kit[joined.asset] = kit;
  const [one] = givenIn(project, [{ scene, from: 0, to: 2 }]).all;
  assert.ok(one.at.length > 1 && one.at.every(([, corners, front]) => corners && front.length === 1), JSON.stringify(one.at));
  scene.composite.things[0].yaw = 5;
  assert.ok(givenIn(project, [{ scene, from: 0, to: 2 }]).all[0].at.every(([, , front]) => !front.length));
});

test('while the engine runs and when it drives off they stay turned, go up and down with it, and never come out behind their own seat', { skip }, async () => {
  const background = await bring(saved('grey.png', paint(540, 960, (x, y) => (y < 400 ? [150, 160, 180, 255] : [96, 104, 92, 255]))), { type: 'place' });
  const { project, scene, kit, of } = await besideThem({ background });
  kit.wheels = WHEELS.map(([x, y, r]) => { const [[a, b], [, c]] = [of.cart([x, y]), of.cart([x, y + r])]; return { x: a, y: b, r: c - b }; });
  const { id } = scene.composite.things[0];
  scene.composite = cleanScene({
    ...scene.composite, view: { horizon: 0.42, eye: 1.5, fov: 60 }, camera: { kind: 'you' },
    you: { start: { side: -1.7, far: 2.6, turn: 48 }, does: [{ id: 'a1', what: 'wait', seconds: 1.5 }, { id: 'a2', what: 'starts', thing: id }, { id: 'a3', what: 'wait', seconds: 1 }, { id: 'a4', what: 'drives', thing: id, way: 'road' }, { id: 'a5', what: 'wait', seconds: 1 }] },
    things: [{ ...scene.composite.things[0], tall: 1.8, turn: undefined, sway: undefined, yaw: undefined, keys: [{ t: 0, side: 0, far: 4 }], shadow: false, look: { asIs: true } }],
  });
  project.kit[scene.composite.background.asset].road = { line: [[-6, 4, 0], [0, 4, 0], [3, 4.1, 0.1], [7, 4.8, 0.3], [14, 7, 0.8]], wide: 3, of: viewKey(scene.composite) };
  const plan = planOf(project, scene.composite);
  assert.deepEqual(plan.you.problems, []);
  scene.composite.seconds = Math.ceil(plan.you.seconds);
  const [thing] = plan.things;
  const { begins } = driveOf(thing.drive);
  const { from } = thing.drive;
  const { layers } = kit;
  const seen = async (t, { turned = true, eyes } = {}) => {
    const file = path.join(dir, `drives-${t}-${turned}-${eyes ? 'look' : ''}.png`);
    if (!turned) delete kit.layers;
    scene.composite.things[0].eyes = eyes;
    await stillAt(project, t, file, { width: w, height: h, sceneId: scene.id, only: 'things' });
    kit.layers = layers;
    return read(file);
  };
  const dots = Object.values(DOTS).map(([x, y]) => of.figure([x, y]));
  const shape = ([a, b, c]) => Math.hypot(a.x - b.x, ((a.y - b.y) * h) / w) / Math.hypot((a.x + b.x) / 2 - c.x, (((a.y + b.y) / 2 - c.y) * h) / w);
  const drawn = (DOTS.right[0] - DOTS.left[0]) / (DOTS.chin[1] - DOTS.left[1]);
  const shapes = [];
  for (const t of [begins - 0.1, begins + 0.1, begins + 0.7, from + 0.6, from + 1.2, from + 2.4].map((v) => Math.round(v * 100) / 100)) {
    const pixels = await seen(t);
    const is = Object.values(DOTS).map((d) => middleOf(pixels, d[2]));
    pointsAt(plan, thing, t, dots, w / h, { seated: true }).forEach((p, i) => { near(is[i].x * w, p.x * w, 0.8, `at ${t} s across ${i}`); near(is[i].y * h, p.y * h, 0.8, `at ${t} s down ${i}`); });
    shapes.push(shape(is) / drawn);
    near(faceSeen(plan, thing, t, w / h), shapes.at(-1), 0.03, `the app knows at ${t} s how wide the face is seen`);
    // Nothing of their grey clothes is seen on the other side of the back of their seat.
    const [top, low] = pointsAt(plan, thing, t, [[SEAT[0], SEAT[1]], [SEAT[0], SEAT[3]]].map(of.cart), w / h).map((p) => [p.x * w, p.y * h]);
    const behind = (x, y) => y > top[1] && x < top[0] + ((low[0] - top[0]) * (y - top[1])) / (low[1] - top[1]);
    let [beyond, clothes] = [0, 0];
    for (let i = 0; i < w * h; i += 1) {
      const k = i * 4;
      if (pixels[k + 3] < 26 || Math.max(Math.abs(pixels[k] - 120), Math.abs(pixels[k + 1] - 120), Math.abs(pixels[k + 2] - 132)) > 14) continue; // less than a tenth of a point has no colour of its own
      clothes += 1;
      const [x, y] = [(i % w) + 0.5, Math.floor(i / w) + 0.5];
      if (y < low[1] && behind(x, y)) beyond += 1;
    }
    assert.ok(clothes > 5000 && beyond === 0, `at ${t} s ${beyond} of ${clothes} points of their clothes are behind their seat`);
    // And there is no hole in them, also not where the post is before the line between their head and their shoulders.
    const own = [];
    for (let y = 8; y < 170; y += 2) for (let x = 40; x < 134; x += 2) if ([[0, 0], [-3, 0], [3, 0], [0, -3], [0, 3]].every(([a, b]) => FIGURE.data[((y + b) * FIGURE.width + x + a) * TWICE * 4 + 3])) own.push([x, y]);
    const holes = pointsAt(plan, thing, t, own.map(of.figure), w / h, { seated: true }).map((p) => [p.x * w, p.y * h]).filter(([x, y]) => !behind(x - 1, y) && !pixels[(Math.floor(y) * w + Math.floor(x)) * 4 + 3]).length;
    assert.ok(own.length > 2000 && !holes, `at ${t} s ${holes} of ${own.length} points of them are missing`);
  }
  assert.ok(Math.min(...shapes) > 0.88 && Math.max(...shapes) < 1.08 && Math.max(...shapes.map((v, i) => (i ? Math.abs(v - shapes[i - 1]) : 0))) < 0.03, `the face stays as it was drawn: ${shapes.map((v) => v.toFixed(3))}`);
  // Not one point of the vehicle is anywhere else because of that, and nobody who stays flat keeps their face there.
  for (const t of [begins + 0.7, from + 1.2].map((v) => Math.round(v * 100) / 100)) {
    const [now, flat] = [await seen(t), await seen(t, { turned: false })];
    let [green, moved] = [0, 0];
    for (let k = 0; k < now.length; k += 4) if (flat[k + 1] > 1.6 * flat[k] && flat[k + 1] > 1.6 * flat[k + 2]) { green += 1; if (Math.max(...[0, 1, 2].map((c) => Math.abs(now[k + c] - flat[k + c]))) > 12) moved += 1; }
    assert.ok(green > 20000 && moved < 0.006 * green, `at ${t} s ${moved} of ${green} points of the vehicle`); // those are its soft edges before them
    const squeezed = shape(Object.values(DOTS).map((d) => middleOf(flat, d[2]))) / drawn;
    assert.ok(squeezed < 0.72, `at ${t} s a flat picture is squeezed: ${squeezed}`);
    // The app knows that, too, and notices it.
    const one = { ...plan, assets: { ...plan.assets, [thing.asset]: { ...plan.assets[thing.asset], layers: undefined } } };
    near(faceSeen(one, thing, t, w / h), squeezed, 0.03, `and that a flat one is squeezed at ${t} s`);
    near(narrowAt(one, thing, t, w / h), 1 - squeezed, 0.03); near(narrowAt(plan, { ...thing, flat: true }, t, w / h), 1 - squeezed, 0.03); assert.equal(narrowAt(plan, thing, t, w / h), 0);
    // They can look at the viewer then, and only their eyes change.
    const aside = await seen(t, { eyes: { keys: [{ t: 0, x: 1, y: 0 }] } });
    const [pupils, corners] = [0, 10.5].map((more) => pointsAt(plan, thing, t, PUPILS.map(([x, y]) => of.figure([x + more, y])), w / h, { seated: true }));
    const wide = pupils.map((p, i) => 1.15 * Math.hypot((corners[i].x - p.x) * w, (corners[i].y - p.y) * h) + 1.5);
    let changed = 0;
    for (let i = 0; i < w * h; i += 1) {
      const k = i * 4;
      if (Math.max(...[0, 1, 2].map((c) => Math.abs(now[k + c] - aside[k + c]))) < 12) continue;
      changed += 1;
      assert.ok(pupils.some((p, n) => Math.hypot((i % w) + 0.5 - p.x * w, Math.floor(i / w) + 0.5 - p.y * h) < wide[n]), `at ${t} s a point beside the eyes has changed: ${i % w}, ${Math.floor(i / w)}`);
    }
    assert.ok(changed > 20, `at ${t} s ${changed} points of the eyes`);
  }
});

test('an older video gets the two files when they are still in the library, and without them, or with another one, nobody is turned', { skip }, async () => {
  const { both } = together(PLACE);
  const [cart, figure] = [await bring(saved('cart2.png', CART), { type: 'vehicle' }), await bring(saved('figure2.png', FIGURE), { type: 'character' })];
  const joined = await bring(saved('both2.png', both), { profile: cart.profile });
  await call('PUT', `/api/library/${cart.profile}/files/${joined.asset}`, { joined: { who: figure, in: cart, ...PLACE } });
  const made = await call('POST', '/api/composites', { title: 'An older one', uses: [{ profile: cart.profile, asset: joined.asset }], seconds: 2 });
  const project = getProject(made.id);
  const kit = project.kit[joined.asset];
  const { layers } = kit;
  delete kit.layers;
  assert.equal(bringMore(project), true);
  assert.deepEqual(project.kit[joined.asset].layers, layers);
  assert.equal(bringMore(project), false, 'only once');
  assert.equal(layersFor({ joined: { who: { profile: 'gone', asset: 'gone' }, in: cart } }, dir), null);

  const scene = project.scenes[0];
  scene.composite = cleanScene({ ...scene.composite, background: { colour: '#c9ced6' }, view: { horizon: 0.42, eye: 1.5, fov: 60 }, things: [{ ...scene.composite.things[0], tall: 1.8, turn: undefined, sway: undefined, keys: [{ t: 0, side: 0.1, far: 2.5 }], yaw: 50, look: { asIs: true } }] });
  const still = async (name) => { const file = path.join(dir, name); await stillAt(project, 0, file, { width: 270, height: 480, sceneId: scene.id }); return read(file); };
  const turned = await still('turned.png');
  // Put together in another way than it is written down, they are not the picture. Then it stays the picture.
  kit.joined = { ...kit.joined, x: 0.5 };
  const wrong = await still('wrong.png');
  delete kit.layers;
  const flat = await still('flat.png');
  assert.ok(wrong.equals(flat) && !turned.equals(flat));
  // And as somebody wants it.
  Object.assign(kit, { layers, joined: { ...kit.joined, x: PLACE.x } });
  scene.composite = cleanScene({ ...scene.composite, things: [{ ...scene.composite.things[0], flat: true }] });
  assert.ok((await still('wanted.png')).equals(flat));
});
