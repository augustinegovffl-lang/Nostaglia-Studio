// The place goes on wherever the viewer looks: behind its edges, and under the feet. What has to be true for it to look real is measured here: the
// first moment is exactly the background, nothing is empty, the sky never lies on the ground, no seam can be seen where the background ends, and the
// ground is as sharp under the feet as it is ahead. The places are plain shapes that this test paints itself.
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
const { drawClip } = await import('../src/draw.js');
const { getProject } = await import('../src/storage.js');
const { linear } = await import('../public/composite/light.js');
const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
const { CALM, calmOf, columnsOf, coveredBy, inPicture, kindsOf, linesOf, pieceOf, softGround, surroundings, tonesOf, TURNS, wayAround } = await import('../public/composite/surroundings.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); server.closeAllConnections(); });
const FF = process.env.FFMPEG_PATH || 'ffmpeg';

const RAD = Math.PI / 180;
const VIEW = { horizon: 0.45, eye: 1.6, fov: 55 };
const ASPECT = 9 / 16;
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const chance = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

// ---------- A place to try it with ----------
// An evening sky that is orange on the left and violet on the right, a far hill, a dark hill before it, and grass with a path in it. What is seen in a
// direction (s, from -1 to 1 across the picture) and at a height (up, in degrees above the horizon).
const FAR_HILL = (s) => 9 + 3 * Math.sin(s * 2.4 + 0.5);
const DARK_HILL = (s) => 3 + 1.5 * Math.sin(s * 3.1 + 2);
const at = coveredBy(VIEW, [0, 0, 1, 1], ASPECT);
function placeAt(x, y, { cloud = true, sun = false, path: hasPath = true } = {}) {
  const way = Math.atan((x - 0.5) * at.wide);
  const up = Math.atan((VIEW.horizon - y) * at.tall * Math.cos(way)) / RAD;
  const s = (x - 0.5) * 2;
  if (up > FAR_HILL(s)) {
    if (sun && Math.hypot(way / RAD + 6, up - 16) < 1.6) return [255, 250, 225];
    if (cloud && Math.hypot((way / RAD - 4) / 6, (up - 19) / 1.5) < 1) return [70, 40, 70];
    return [230 - 70 * s, 120 - 25 * s, 80 + 60 * s].map((v) => v * (1 - up / 90));
  }
  if (up > DARK_HILL(s)) return [95 - 12 * s, 85, 130];
  if (up > 0) return [40, 46, 38];
  const far = VIEW.eye / Math.tan(-up * RAD) * Math.cos(way);
  const side = Math.tan(way) * far;
  const grain = 0.7 + 0.6 * chance(Math.floor(side * 60) * 13.7 + Math.floor(far * 60) * 3.1);
  return (hasPath && Math.abs(side) < 0.32 ? [170, 90, 70] : [80, 96, 44]).map((v) => v * grain);
}
const bytes = (w, h, of, more = {}) => { const data = new Uint8ClampedArray(w * h * 4); for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) data.set([...of((i + 0.5) / w, (j + 0.5) / h), 255], (j * w + i) * 4); return { data, width: w, height: h, ...more }; };
const small = bytes(80, 142, (x, y) => placeAt(x, y));
const light = ([r, g, b]) => 0.3 * linear(r / 255) + 0.6 * linear(g / 255) + 0.1 * linear(b / 255);

test('what a background covers of the world around, and where its ground begins', () => {
  near(at.left, -at.right, 1e-9);
  near(at.right / RAD, 16.2, 0.1);
  // The lower edge of the picture shows the ground 2.8 metres ahead of the feet.
  near(at.begin, 1.6 / ((0.996 - 0.45) * 2 * Math.tan(27.5 * RAD)), 1e-9);
  const [x, y] = inPicture(at, 0, at.begin);
  near(x, 0.5, 1e-9); near(y, 0.996, 1e-9);
  // Only the middle third of a wide picture is on the screen: the rest is still known.
  const wide = coveredBy(VIEW, [1 / 3, 0, 1 / 3, 1], ASPECT);
  near(Math.tan(wide.right) / Math.tan(at.right), 3, 0.03);
});

test('the colours of the place without what stands in it', () => {
  const plain = bytes(80, 142, (x, y) => (y < 0.45 ? [200 - 100 * (x - 0.5), 120, 80 + 120 * (x - 0.5)] : [70, 90, 40]));
  const full = bytes(80, 142, (x, y) => { const c = placeAt(x, y, { sun: true }); return y < 0.45 && Math.abs(x - 0.3) < 0.02 ? [15, 12, 10] : c; });
  const [a, b] = [plain, full].map((p) => tonesOf(p, at));
  const get = (t, x, y) => [0, 1, 2].map((k) => t.data[(Math.floor(y * t.height) * t.width + Math.floor(x * t.width)) * 3 + k]);
  for (const x of [0.1, 0.5, 0.9]) for (const y of [0.05, 0.3]) near(get(a, x, y)[0] / linear((200 - 100 * (x - 0.5)) / 255), 1, 0.12, `red at ${x} ${y}`);
  near(get(a, 0.5, 0.8)[1] / linear(90 / 255), 1, 0.1, 'ground');
  // Neither the sun nor a tree is in it, so another part of the picture can take on this light.
  assert.ok(get(b, 0.3, 0.2)[0] > 0.6 * get(b, 0.36, 0.2)[0], 'no tree');
  assert.ok(get(b, 0.32, 0.12)[2] < 0.35, 'no sun');
});

test('a path and the grass beside it are two kinds of ground, and only grass is one', () => {
  const { share: both } = kindsOf(softGround(small, at, 0.2), at);
  const get = (x, y) => both[Math.floor(y * 142) * 80 + Math.floor(x * 80)];
  assert.ok(Math.abs(get(0.5, 0.9) - get(0.1, 0.9)) > 0.7, `${get(0.5, 0.9)} and ${get(0.1, 0.9)}`);
  near(get(0.1, 0.9), get(0.9, 0.9), 0.2);
  assert.equal(kindsOf(softGround(bytes(80, 142, (x, y) => (y < 0.45 ? [120, 150, 200] : [70, 90, 40])), at, 0.2), at), null);
});

test('in a dark evening earth and grass look almost alike, and both are still told apart when other paintings show them from above', () => {
  const dusk = softGround(bytes(80, 142, (x, y) => (y < 0.45 ? [150, 50, 40] : Math.abs(x - 0.5) < 0.2 ? [42, 22, 17] : [30, 19, 14])), at, 0.2);
  assert.equal(kindsOf(dusk, at), null, 'a change of light, as far as anybody knows');
  const { share, colours } = kindsOf(dusk, at, true);
  const get = (x, y) => share[Math.floor(y * 142) * 80 + Math.floor(x * 80)];
  assert.ok(Math.abs(get(0.5, 0.9) - get(0.1, 0.9)) > 0.7, `${get(0.5, 0.9)} and ${get(0.1, 0.9)}`);
  const [earth, grass] = [...colours].sort((a, b) => a[1] / a[0] - b[1] / b[0]);
  assert.ok(grass[1] / grass[0] > 1.3 * (earth[1] / earth[0]), 'the grass is the greener one');
  // What is really the same all over stays so, whatever anybody else has painted.
  const plain = softGround(bytes(80, 142, (x, y) => (y < 0.45 ? [150, 50, 40] : [30, 19, 14])), at, 0.2);
  assert.equal(kindsOf(plain, at, true), null);
});

test('the piece of ground that is laid under the feet is taken from close by, and from one kind only', () => {
  const big = bytes(720, 700, (x, y) => placeAt(x, 0.453 + y * 0.547), { x: 0, y: 580, whole: [720, 1280] });
  const { share, colours } = kindsOf(softGround(small, at, 0.2), at);
  const path = share[Math.floor(0.9 * 142) * 80 + 40] > 0.5 ? 1 : 0; // which one of both it is
  for (const [name, much, which] of [['path', (s) => (path ? s : 1 - s), path], ['grass', (s) => (path ? 1 - s : s), 1 - path]]) {
    const piece = pieceOf(big, at, (u, v) => much(share[Math.min(141, Math.floor(v * 142)) * 80 + Math.min(79, Math.floor(u * 80))]), 0.2, which ? [...colours].reverse() : colours);
    const { side, far, size } = piece.spot;
    if (name === 'path') assert.ok(side > -0.36 && side + size < 0.36, `${name}: ${side} to ${side + size}`); else assert.ok(side > 0.26 || side + size < -0.26, `${name}: ${side} to ${side + size}`);
    assert.ok(far >= at.begin && far < at.begin * 1.6, `${name}: ${far}`);
    // It only says what is brighter and what is darker, so all of it together changes nothing.
    let [sum, most, least] = [0, 0, 0];
    for (const v of piece.data) { assert.ok(Number.isFinite(v)); sum += v; most = Math.max(most, v); least = Math.min(least, v); }
    near(sum / piece.data.length, 0, 1e-3); assert.ok(most > 0.3 && least < -0.3, 'single blades and stones');
  }
});

test('the lines of the hills are found, and a cloud is not one of them', () => {
  const lines = linesOf(small, at);
  assert.equal(lines.length, 96);
  for (const n of [6, 30, 48, 66, 90]) {
    const way = at.left + (at.right - at.left) * ((n + 0.5) / 96);
    const s = (Math.tan(way) / at.wide) * 2;
    near(lines[n][2] / RAD, FAR_HILL(s), 0.8, `the far hill at ${n}`);
    assert.ok(lines[n].some((v) => Math.abs(v / RAD - DARK_HILL(s)) < 0.8), `the dark hill at ${n}: ${lines[n].map((v) => v / RAD)}`);
    assert.ok(lines[n][0] <= lines[n][1] && lines[n][1] <= lines[n][2], 'from below to above');
  }
  assert.equal(linesOf(bytes(80, 142, () => [120, 130, 140]), at), null, 'nothing where there is nothing');
});

test('hills keep their own colour when everything small is taken out of the picture', () => {
  const columns = columnsOf(small, tonesOf(small, at), at);
  const calm = calmOf(small, at, columns);
  const get = (x, v) => [0, 1, 2].map((k) => calm.data[(Math.floor(v * CALM[1]) * CALM[0] + Math.floor(x * CALM[0])) * 3 + k]);
  // The upper line lies at 0.62 of its height: right above it is the sky. Right below it is the far hill, or, if only two lines were found, below 0.52.
  for (const x of [0.1, 0.5, 0.9]) {
    const { lines } = columns[Math.floor(x * columns.length)];
    const [sky, hill] = [get(x, 0.66), get(x, lines[2] - lines[1] > 0.01 ? 0.585 : 0.485)];
    assert.ok(sky[0] > 2.5 * hill[0], `${sky} above ${hill}`);
    near(hill[2] / linear(130 / 255), 1, 0.25, 'the far hill');
  }
});

test('all the way around, the place goes on with its own directions, and there is only one sun', () => {
  const picture = bytes(80, 142, (x, y) => placeAt(x, y, { sun: true }));
  const { way } = surroundings(picture, null, at);
  const row = (i, n) => [...way.subarray((TURNS * n + i) * 4, (TURNS * n + i) * 4 + 4)];
  const sunny = (d) => Math.abs(d / RAD + 6) < 1.2;
  const step = (2 * Math.PI - (at.right - at.left)) / TURNS;
  let bright = 0;
  for (let i = 0; i < TURNS; i += 1) {
    const [a, runsA, b, runsB] = row(i, 0);
    const [quick, slow] = row(i, 1);
    for (const v of [a, b]) assert.ok(v >= at.left - 1e-6 && v <= at.right + 1e-6, 'inside the picture');
    if ((quick < 0.5 ? sunny(a) : sunny(b))) bright += 1 / TURNS;
    if (!i) continue;
    // Whatever is seen goes on from one direction to the next. Something else begins only where nothing of it is seen yet.
    const [c, , d] = row(i - 1, 0);
    const [before, slowBefore] = row(i - 1, 1);
    const goes = (from, to, runs) => Math.abs(to - from - runs * step) < step * 1.5;
    if (quick < 0.98 && before < 0.98 && !(slow === 0 && slowBefore > 0.9)) assert.ok(goes(c, a, runsA), `the one at ${i}`);
    if (quick > 0.02 && before > 0.02) assert.ok(goes(d, b, runsB), `the next one at ${i}`);
  }
  assert.ok(bright < 0.02, `the sun is seen in ${bright} of all directions`);
  near(row(0, 0)[0], at.right, step, 'goes on from the right edge');
  near(row(TURNS - 1, 0)[2], at.left, step, 'and arrives at the left one');
});

test('a picture can run back for longer beyond its left edge, and everything that is further around stays as it is without that', () => {
  const columns = columnsOf(small, tonesOf(small, at), at);
  const [usual, longer] = [0, 45].map((back) => wayAround(at, columns, back));
  const open = 2 * Math.PI - (at.right - at.left);
  const step = open / TURNS;
  const past = (i) => (open - (i + 0.5) * step) / RAD; // how many degrees beyond the left edge
  const row = (list, i, n) => list.subarray((TURNS * n + i) * 4, (TURNS * n + i) * 4 + 4);
  const seen = (list, i) => { const [a, , b] = row(list, i, 0); return row(list, i, 1)[0] < 0.5 ? a : b; };
  // How often another part of the picture begins within so many degrees.
  const jumps = (list, until) => { let n = 0; for (let i = 1; i < TURNS; i += 1) if (past(i) < until && Math.abs(seen(list, i) - seen(list, i - 1)) > step * 2) n += 1; return n; };
  assert.ok(jumps(usual, 40) >= 2, 'without it other parts follow soon');
  assert.equal(jumps(longer, 40), 0, 'with it one and the same picture goes on');
  near(seen(longer, TURNS - 1), at.left, step, 'from its left edge on');
  // Its clouds as well, also where the picture has run back past its own middle. They get longer there, from the left edge on.
  const cloudy = (i) => { const [a, , b] = row(longer, i, 3); return row(longer, i, 2)[2] < 0.5 ? a : b; };
  for (let i = TURNS - 1; past(i) < 40; i -= 1) near(cloudy(i), at.left + 0.4 * past(i) * RAD, step, `the clouds ${past(i)} degrees beyond it`);
  for (let i = 0; i < TURNS; i += 1) if (past(i) > 80) for (const n of [0, 1, 2, 3]) assert.deepEqual(row(longer, i, n), row(usual, i, n), `the same as before ${past(i)} degrees beyond it`);
  assert.deepEqual(wayAround(at, columns), usual);
});

// ---------- As it is drawn ----------
async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const [W, H] = [180, 320];
// Several looks at once: [{ x, y, z, yaw, pitch }], one picture of the film each. Gives the points of each as (x, y) => [r, g, b]. more: what else is known about the place.
async function looks(name, of, all, more = {}) {
  const [w, h] = [720, 1280];
  const file = path.join(dir, `${name}.png`);
  const r = spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: Buffer.from(bytes(w, h, of).data.buffer), maxBuffer: 1e9 });
  assert.equal(r.status, 0, String(r.stderr));
  const { body: { id } } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${id}?name=${name}.png`, fs.readFileSync(file), 'application/octet-stream');
  const [place] = (await call('PUT', `/api/library/trays/${id}`, { type: 'place', name })).body.added;
  const made = (await call('POST', '/api/composites', { title: name, uses: [], background: place, seconds: 2 })).body;
  const scene = cleanScene({ ...blankScene(), background: { asset: place.asset ?? place.id }, view: VIEW, light: { side: 90, high: 45, shadow: 0, blur: 0, much: 0, haze: 0, grain: 0, bright: 0, warm: 0 } });
  scene.background = made.scenes[0].composite.background;
  const plan = planOf(getProject(made.id), scene);
  Object.assign(plan.background, more);
  plan.camera = { kind: 'own', keys: all.map((look, i) => ({ t: i / 10, ...look })) };
  const target = path.join(dir, `${name}.mov`);
  await drawClip({ composition: plan, compositionKey: name, passes: 1, seconds: all.length / 10, frames: all.length, fps: 10, first: 0, width: W, height: H, png: true }, target, { check: () => {}, onProgress: () => {}, codec: ['-c:v', 'png', '-pix_fmt', 'rgb24'] });
  const out = spawnSync(FF, ['-v', 'error', '-i', target, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e9 }).stdout;
  assert.equal(out.length, W * H * 3 * all.length);
  return all.map((_, i) => (x, y) => [...out.subarray((i * W * H + Math.round(y) * W + Math.round(x)) * 3, (i * W * H + Math.round(y) * W + Math.round(x)) * 3 + 3)]);
}
const mean = (get, [x0, y0, x1, y1]) => { const sum = [0, 0, 0]; let n = 0; for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) { get(x, y).forEach((v, k) => { sum[k] += v; }); n += 1; } return sum.map((v) => v / n); };
const skip = BROWSER ? false : 'no browser here that draws';

test('the first moment is the background itself, and whoever turns around sees sky above and ground below everywhere', { skip }, async () => {
  const ways = [0, 40, 80, 120, 180, -140, -90, -50];
  const all = await looks('around', (x, y) => placeAt(x, y, { path: false }), [...ways.map((yaw) => ({ yaw })), { yaw: 180, pitch: -50 }, { yaw: 70, pitch: 50 }, { z: 2, pitch: -60 }, { x: 1.5, z: 1, yaw: -100, pitch: -20 }]);
  for (const [x, y] of [[20, 30], [90, 60], [150, 100], [90, 138]]) placeAt((x + 0.5) / W, (y + 0.5) / H, { path: false }).forEach((v, k) => near(all[0](x, y)[k], v, 4, `the first moment at ${x} ${y}`));
  for (const [i, yaw] of ways.entries()) {
    const [sky, ground] = [mean(all[i], [0, 0, W, 60]), mean(all[i], [0, 200, W, H])];
    assert.ok(sky[0] > 100 && sky[0] > sky[1] * 1.4 && light(sky) > light(ground), `an evening sky at ${yaw}: ${sky}`);
    assert.ok(ground[1] > 0.9 * ground[0] && ground[2] < 0.7 * ground[1], `green ground at ${yaw}: ${ground}`);
    for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) assert.ok(Math.max(...all[i](x, y)) > 12, `nothing is empty at ${yaw}: ${x} ${y}`);
  }
  // Behind the viewer and under the feet is ground, and above is sky.
  for (const i of [8, 10]) { const c = mean(all[i], [0, 0, W, H]); assert.ok(c[0] < 130 && c[2] < c[0], `ground: ${c}`); }
  assert.ok(mean(all[9], [0, 0, W, H])[0] > 100, 'sky');
});

test('a road that runs out of the picture at its left edge goes on there without a step', { skip }, async () => {
  // It lies askew, so at the right edge it is nearer than at the left one, and every other part of the picture has it at another height.
  const road = (x, y) => { const way = Math.atan((x - 0.5) * at.wide); const up = Math.atan((VIEW.horizon - y) * at.tall * Math.cos(way)); if (up >= -0.02) return placeAt(x, y, { cloud: false, path: false }); const far = VIEW.eye / Math.tan(-up) * Math.cos(way); return Math.abs(far - 9 + 6 * (x - 0.5)) < 1.2 ? [190, 80, 50] : [60, 96, 40]; };
  const looking = [{ yaw: -36, pitch: -6 }];
  // Where the road begins in every column of the screen, seen from below.
  const edges = async (name, more) => { const [get] = await looks(name, road, looking, more); const list = []; for (let x = 4; x < W - 4; x += 1) { let y = H - 4; while (y > 60 && get(x, y)[0] < 1.25 * get(x, y)[1]) y -= 1; list.push(y); } return list; };
  const step = (list) => Math.max(...list.slice(3).map((v, i) => Math.abs(v - list[i])));
  const [usual, longer] = [await edges('road', {}), await edges('road back', { edges: { left: 45 } })];
  assert.ok(Math.min(...longer) > 120 && Math.max(...longer) < H - 20, `a road all the way: ${Math.min(...longer)} to ${Math.max(...longer)}`);
  assert.ok(step(usual) > 8, `without it there is a step: ${step(usual)}`);
  assert.ok(step(longer) <= 4, `and with it there is none: ${step(longer)}`);
});

// The clouds come from the edge at which it turned round, all along. With the nearer edge they would jump where it has run back past its middle.
test('the sky above a picture that runs back for a long way has no upright line', { skip }, async () => {
  // Darker to the left than to the right, so both halves of it are told apart.
  const askew = (x, y) => placeAt(x, y, { path: false, cloud: false }).map((v) => v * (0.7 + 0.5 * x));
  const middle = (at.right - at.left) / 2 / RAD;
  const looking = { yaw: at.left / RAD - middle, pitch: 24 };
  const [get] = await looks('askew', askew, [looking], { edges: { left: 45 } });
  const strips = Array.from({ length: 30 }, (_, i) => mean(get, [i * 6, 4, i * 6 + 6, 120]));
  const change = strips.slice(1).map((c, i) => Math.max(...c.map((v, k) => Math.abs(v - strips[i][k]))));
  assert.ok(Math.max(...change) < 5, `${change.map((v) => v.toFixed(1))}`);
});

test('no seam where the background ends', { skip }, async () => {
  const [right, left] = await looks('seam', (x, y) => placeAt(x, y, { path: false, cloud: false }), [{ yaw: 16 }, { yaw: -16 }]);
  // The edge is in the middle of these two. Beside it, the colours change no more than they do anywhere else.
  for (const [name, get] of [['right', right], ['left', left]]) for (const [y0, y1, what] of [[4, 60, 'sky'], [137, 143, 'the dark hill'], [240, 310, 'ground']]) {
    const strips = Array.from({ length: 18 }, (_, i) => mean(get, [i * 10, y0, i * 10 + 10, y1]));
    const change = strips.slice(1).map((c, i) => Math.max(...c.map((v, k) => Math.abs(v - strips[i][k]))));
    assert.ok(Math.max(...change) < 20, `${what} at the ${name}: ${change.map((v) => Math.round(v))}`);
  }
});

// Above its upper edge the picture goes on as in a mirror. The light must not: a sky that gets darker towards the top would get brighter again from there on,
// and a dark line would lie across it. 25 degrees above the horizon the background ends, that is the middle of these pictures.
test('an evening sky that gets darker towards the top goes on that way above the background', { skip }, async () => {
  const dusk = (x, y) => { const up = Math.atan((VIEW.horizon - y) * at.tall * Math.cos(Math.atan((x - 0.5) * at.wide))) / RAD; const c = placeAt(x, y, { path: false, cloud: false }); return up > FAR_HILL((x - 0.5) * 2) ? [235, 130, 85].map((v) => v * (1 - up / 45)) : c; };
  const all = await looks('dusk', dusk, [{ pitch: 25 }, { yaw: 14, pitch: 25 }, { yaw: 45, pitch: 25 }, { yaw: -70, pitch: 25 }]);
  for (const [i, get] of all.entries()) {
    // From the middle to the top, in strips of eight lines.
    const strips = Array.from({ length: 24 }, (_, n) => mean(get, [60, 184 - n * 8, 120, 192 - n * 8]));
    for (const [n, c] of strips.entries()) if (n) {
      const [now, before] = [c, strips[n - 1]].map((v) => v[0] + v[1] + v[2]);
      assert.ok(now < before * 1.02, `look ${i}: ${n * 8} lines up it is as dark as below, or darker: ${strips.map((v) => Math.round(v[0] + v[1] + v[2]))}`);
      assert.ok(now > before * 0.8, `look ${i}: no line across the sky: ${strips.map((v) => Math.round(v[0] + v[1] + v[2]))}`);
    }
    const [low, high] = [strips[0], strips.at(-1)];
    assert.ok(high[0] > 25 && high[0] > high[2] * 1.3, `look ${i}: it stays an evening: ${high} above ${low}`);
  }
});

// Further up the mirror turns round a second time, here 36 degrees above the horizon, with what is 14 degrees high in the background. A little cloud that lies just
// there would be cut in two and stand against its own mirror image, like an arrow in an empty sky. So it is soft there, but hills close below don't shine into it.
test('a little cloud above the background is not cut into an arrow', { skip }, async () => {
  const sky = [200, 100, 80];
  const upAt = (x, y) => Math.atan((VIEW.horizon - y) * at.tall * Math.cos(Math.atan((x - 0.5) * at.wide))) / RAD;
  const clouds = (x, y) => {
    const up = upAt(x, y); const way = Math.atan((x - 0.5) * at.wide) / RAD;
    if (up <= 4) return up > 0 ? [40, 46, 38] : placeAt(x, y, { path: false });
    return sky.map((v) => v * ([13.4, 19.5].some((h) => Math.hypot(((way + 100) % 5) - 2.5, up - h) < 0.8) ? 0.6 : 1));
  };
  // Which line of the picture shows how many degrees above the horizon.
  const half = Math.tan(VIEW.fov / 2 * RAD); const looksUp = 25 * RAD - Math.atan((1 - 2 * VIEW.horizon) * half);
  const row = (up) => H / 2 - Math.tan(up * RAD - looksUp) / half * H / 2;
  for (const [i, get] of (await looks('clouds', clouds, [{ pitch: 25 }, { yaw: 8, pitch: 25 }])).entries()) {
    // How much a line across the picture changes from left to right, the most of all lines from one height to another.
    const uneven = (from, to) => { let most = 0; for (let y = Math.ceil(row(to)); y <= row(from); y += 1) { const line = Array.from({ length: 60 }, (_, x) => light(get(60 + x, y))); const middle = line.reduce((a, b) => a + b) / line.length; most = Math.max(most, Math.sqrt(line.reduce((a, b) => a + (b - middle) ** 2, 0) / line.length) / middle); } return most; };
    const [whole, cut] = [uneven(29, 32), uneven(35, 37.5)];
    assert.ok(whole > 0.2, `look ${i}: clouds are still there above the background: ${whole}`);
    assert.ok(cut < 0.3 * whole, `look ${i}: and the one that would be cut has gone soft: ${cut} beside ${whole}`);
  }
  const [get] = await looks('hills below', (x, y) => (upAt(x, y) > FAR_HILL((x - 0.5) * 2) ? sky : placeAt(x, y, { path: false })), [{ pitch: 25 }]);
  for (let y = Math.ceil(row(39)); y <= row(33); y += 1) for (let x = 40; x < W - 30; x += 10) { const c = get(x, y); assert.ok(c[2] < 0.55 * c[0], `no hill shines into the sky at ${x} ${y}: ${c}`); }
});

test('the ground under the feet is as sharp as the ground ahead', { skip }, async () => {
  const [ahead, below, further] = await looks('sharp', (x, y) => placeAt(x, y, { path: false }), [{}, { z: 1.2, pitch: -55 }, { z: 4, pitch: -60 }]);
  const busy = (get, [x0, y0, x1, y1]) => { let sum = 0; for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) sum += Math.abs(get(x, y)[1] - get(x + 1, y)[1]) + Math.abs(get(x, y)[1] - get(x, y + 1)[1]); return sum / (y1 - y0) / (x1 - x0) / mean(get, [x0, y0, x1, y1])[1]; };
  const usual = busy(ahead, [20, 270, 160, 315]);
  for (const [get, what] of [[below, 'after a step'], [further, 'further on']]) assert.ok(busy(get, [20, 100, 160, 300]) > 0.45 * usual, `${what}: ${busy(get, [20, 100, 160, 300])} of ${usual}`);
});
