// Eyes that move in a flat picture: that a click on the pupil is enough to find them, that they look where they should, and that nothing of the picture
// changes as long as nobody asks for it. All eyes in it are drawn by the test itself, so it knows exactly what is right.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { alike, anyEye, drawEyes, inkedEye, sideEye, smallEye, truthOf } from './eye-shapes.js';
import { sandbox } from './helpers.js';

const dir = sandbox();
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
const { createServer } = await import('../server.js');
const { stillAt } = await import('../src/composite/film.js');
const { getProject } = await import('../src/storage.js');
const { findEye } = await import('../public/composite/find-eyes.js');
const { blinkAt, cleanEyes, eyeColour, eyesAtTime, eyesWithin, lookOf, piecesOf } = await import('../public/composite/eyes.js');
const { cleanScene } = await import('../public/composite/plan.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); server.closeAllConnections(); });
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const clickOn = (pixels, x, y) => findEye(pixels, x / pixels.width, y / pixels.height);

// Two eyes on a head that leans a bit, with an outline, brown irises and a bright spot. They look a bit to the left.
const LEAN = 6;
const both = (more = {}) => [-1, 1].map((side) => ({ a: 46, b: 40, lean: LEAN, line: 4, iris: { x: -10, y: 2, r: 17 }, pupil: 0.5, shine: { x: 0.3, y: -0.35, r: 0.2 }, x: 200 + side * 70 * Math.cos((LEAN * Math.PI) / 180), y: 210 + side * 70 * Math.sin((LEAN * Math.PI) / 180), ...more }));
const face = (more, scene) => { const eyes = both(more); return { pixels: drawEyes({ width: 400, height: 600, eyes, ...scene }), eyes }; };
const found = (pixels, eyes) => eyes.map((e) => { const t = truthOf(e); return clickOn(pixels, t.x + 3, t.y + 2); });

test('one click on the pupil is enough: eyes of all sorts are found, with their lids and the whole iris', () => {
  const wrong = [];
  const some = Array.from({ length: 24 }, (_, i) => 1000 + i);
  for (const n of some) {
    const { scene, truth, click } = anyEye(n);
    const pixels = drawEyes(scene);
    const eye = clickOn(pixels, ...click);
    const right = eye && alike(eye, pixels, truth) > 0.86 && Math.hypot(eye.x * pixels.width - truth.x, eye.y * pixels.height - truth.y) < 0.25 * truth.r && Math.abs((eye.rx * pixels.height) / truth.r - 1) < 0.2;
    if (!right) wrong.push(n);
  }
  // Very small, very noisy or grey ones on grey skin can go wrong. For those there are lines to move.
  assert.ok(wrong.length <= 2, `wrong: ${wrong}`);
});

// The opening is mostly the same, and the iris is where it should be and about as large.
const isRight = (eye, pixels, truth, much) => !!eye && alike(eye, pixels, truth) > much && Math.hypot(eye.x * pixels.width - truth.x, eye.y * pixels.height - truth.y) < 0.45 * truth.r
  && Math.abs(((eye.rx + eye.ry) * pixels.height) / (truth.r + truth.tall) - 1) < 0.35;
test('in a face seen from the side the iris lies in a corner, and one click on it is enough there too', () => {
  const wrong = Array.from({ length: 16 }, (_, i) => 2001 + i).filter((n) => {
    const { scene, truth, click } = sideEye(n);
    const pixels = drawEyes(scene);
    return !isRight(clickOn(pixels, ...click), pixels, truth, 0.8);
  });
  assert.ok(wrong.length <= 2, `wrong: ${wrong}`);
});

// How far the line that is found lies from the true edge of the open eye all around the iris, in parts of the iris: 0.1 is a tenth of half its width.
function besideIris({ scene, truth: t, click }) {
  const pixels = drawEyes(scene);
  const eye = clickOn(pixels, ...click);
  if (!eye) return Infinity;
  const steps = (from, to, by) => Array.from({ length: Math.ceil((to - from) / by) }, (_, i) => from + i * by);
  const inside = steps(-3, 3, 0.1).flatMap((v) => steps(-3, 3, 0.1).map((u) => [t.x + u * t.r, t.y + v * t.r])).filter(([x, y]) => t.open(x, y));
  const middle = [0, 1].map((k) => inside.reduce((sum, at) => sum + at[k], 0) / inside.length);
  const off = [];
  for (const [u, v] of eye.edge) {
    const [x, y] = [eye.x * pixels.width + u * pixels.height, (eye.y + v) * pixels.height];
    if (Math.hypot(x - t.x, y - t.y) > 1.25 * t.r) continue;
    const far = Math.hypot(x - middle[0], y - middle[1]);
    const way = [(x - middle[0]) / far, (y - middle[1]) / far];
    const edge = Math.max(...steps(0, 6, 0.02).filter((q) => t.open(middle[0] + way[0] * q * t.r, middle[1] + way[1] * q * t.r)));
    off.push(Math.abs(far / t.r - edge));
  }
  return off.reduce((sum, d) => sum + d, 0) / off.length;
}

// A dark iris, or an eye that is nothing but a black dot, right beside a thick black outline: from the outline to the pupil everything has the same colour.
// What the line leaves out there stays behind as a dark arc when the eye looks elsewhere. How far off it may be, for an iris and for a dot:
test('where a thick black outline touches the iris, the line runs along between the two', () => {
  const wrong = [];
  for (const [seed, dot, most] of [[2, false, 0.05], [18, false, 0.05], [1, true, 0.08], [18, true, 0.08], [16, true, 0.13]]) {
    const off = besideIris(inkedEye(seed, dot));
    if (off > most) wrong.push(`${dot ? 'dot' : 'iris'} ${seed}: ${off.toFixed(3)} instead of ${most}`);
  }
  assert.deepEqual(wrong, []);
});

test('in the picture of a whole body such an eye is only some points wide, and it is found as well', () => {
  const wrong = (list) => list.filter(([n, a]) => { const { pixels, truth, click } = smallEye(n, a); return !isRight(clickOn(pixels, ...click), pixels, truth, 0.75); }).map(([n]) => n);
  const some = wrong(Array.from({ length: 12 }, (_, i) => [2001 + i, [13.5, 11, 17, 22][i % 4]]));
  assert.ok(some.length <= 2, `wrong: ${some}`);
  // A dark pupil in a blue or a grey iris, right beside the outline: the iris is meant, and not the pupil in it. Around a third one no white was found at first.
  assert.deepEqual(wrong([[186, 17], [167, 22], [5, 11], [126, 17]]), []);
});

test('sleepy eyes: the lid cuts the iris, and the line goes on behind it', () => {
  for (const [what, more, scene] of [
    ['a lid like the skin, no outline', { upper: 0.45, line: 0, pupil: 0 }, {}],
    ['a brown lid with an outline', { upper: 0.4, lids: '#a9744d' }, {}],
    ['half closed, black iris, thick outline', { upper: 0.5, line: 6, colours: { iris: '#14100e' }, pupil: 0 }, {}],
    ['both lids, and noise', { upper: 0.35, lower: 0.12, lids: '#c98f63' }, { noise: 8, blur: 1 }],
  ]) {
    const { pixels, eyes } = face(more, scene);
    found(pixels, eyes).forEach((eye, i) => {
      const truth = truthOf(eyes[i]);
      assert.ok(eye, `${what}: nothing found`);
      const same = alike(eye, pixels, truth);
      assert.ok(same > 0.93, `${what}: only ${same.toFixed(2)} of it is the same`);
      near(eye.x * 400, truth.x, 0.15 * truth.r, `${what}, x`); near(eye.y * 600, truth.y, 0.3 * truth.r, `${what}, y`);
    });
  }
});

test('it does not matter where on the pupil somebody clicks, and where no eye is, none is found', () => {
  const { pixels, eyes } = face();
  const t = truthOf(eyes[0]);
  const all = [[0, 0], [0.5, 0], [-0.5, 0.1], [0, 0.55], [0.1, -0.5]].map(([u, v]) => clickOn(pixels, t.x + u * t.r, t.y + v * t.r));
  for (const eye of all) { near(eye.x * 400, t.x, 1, 'x'); near(eye.y * 600, t.y, 1, 'y'); near(eye.rx * 600, t.r, 1.2, 'size'); assert.ok(alike(eye, pixels, t) > 0.95); }
  assert.equal(clickOn(pixels, 200, 480), null);
});

test('without a look not one point changes, and with one the iris is there and the white is where it was', () => {
  const { pixels, eyes } = face();
  const list = found(pixels, eyes);
  const pieces = piecesOf(pixels, list);
  const before = [0.2, 0.4, 0.6];
  for (const now of [eyesAtTime(undefined, list, 1), eyesAtTime({ keys: [{ t: 2, x: 1 }] }, list, 1), eyesAtTime({ keys: [{ t: 0 }] }, list, 1)]) for (const [x, y] of [[0, 0], [0.02, 0.01], [-0.03, 0]]) assert.deepEqual(eyeColour(pieces, 0, now[0], x, y, before), before);
  const at = (px, py) => { const k = (Math.floor(py) * 400 + Math.floor(px)) * 4; return [0, 1, 2].map((q) => pixels.data[k + q] / 255); };
  const see = (row, now, dx, dy) => { const e = list[row]; const [x, y] = [e.x * 400 + dx, e.y * 600 + dy]; return eyeColour(pieces, row, now, dx / 600, dy / 600, at(x, y)); };
  const light = (c) => (c[0] + c[1] + c[2]) / 3;
  list.forEach((eye, i) => {
    // To the right: the iris is at the right end now, and where it was there is white.
    const [now] = [eyesAtTime({ keys: [{ t: 0, x: 1, y: 0 }] }, list, 1)[i]];
    assert.ok(now.x * 600 > 20, `it goes ${now.x * 600} points`);
    assert.ok(light(see(i, now, now.x * 600, now.y * 600)) < 0.3, 'the pupil is not where it looks');
    assert.ok(light(see(i, now, -8, 2)) > 0.85, 'something of the iris is left where it was');
    // Closed: the skin of the lid, nothing white and nothing dark in the middle of it.
    const [shut] = [eyesAtTime({ keys: [{ t: 0, lid: 1 }] }, list, 1)[i]];
    const lid = see(i, shut, 5, 0);
    near(lid[0], 0.86, 0.08, 'lid'); near(lid[1], 0.66, 0.08, 'lid'); near(lid[2], 0.47, 0.08, 'lid');
    // And outside of the opening nothing ever changes.
    const { x, y } = eyes[i];
    const t = truthOf(eyes[i]);
    for (const n of [now, shut]) for (let a = 0; a < 12; a += 1) { const [px, py] = [x + 54 * Math.cos(a / 1.91), y + 50 * Math.sin(a / 1.91)]; assert.ok(!t.open(px, py)); assert.deepEqual(see(i, n, px - eye.x * 400, py - eye.y * 600), at(px, py)); }
  });
  // Both of them look the same way along the head, which leans.
  const [a, b] = eyesAtTime({ keys: [{ t: 0, x: 1, y: 0 }] }, list, 1);
  near(Math.atan2(a.y, a.x) * (180 / Math.PI), Math.atan2(b.y, b.x) * (180 / Math.PI), 9);
  assert.ok(lookOf(list, 400 / 600).x < -0.15, 'the picture itself looks to the left');
});

// The eye in numbers, exactly as it was drawn, so that only what is made of it counts.
function exactly({ x: ex, y: ey }, pixels, truth) {
  const reach = truth.reach * 1.1;
  let [n, sx, sy] = [0, 0, 0];
  for (let y = ey - reach; y <= ey + reach; y += reach / 60) for (let x = ex - reach; x <= ex + reach; x += reach / 60) if (truth.open(x, y)) { n += 1; sx += x; sy += y; }
  const [mx, my] = [sx / n, sy / n];
  const edge = Array.from({ length: 96 }, (_, k) => { const a = Math.PI + (k / 48) * Math.PI; let q = reach * 1.5; while (q > 0 && !truth.open(mx + Math.cos(a) * q, my + Math.sin(a) * q)) q -= 0.1; return [(mx + Math.cos(a) * q - truth.x) / pixels.height, (my + Math.sin(a) * q - truth.y) / pixels.height]; });
  return { x: truth.x / pixels.width, y: truth.y / pixels.height, rx: truth.r / pixels.height, ry: truth.tall / pixels.height, edge, right: 48 };
}
test('an iris that a lid or the outline cuts off is whole when it looks elsewhere, as if it had been drawn there, with one pupil', () => {
  const off = [];
  for (const [made, x] of [...[1, 2, 3, 5, 7, 9, 10, 12, 14, 17].map((n) => [sideEye(n), 0]), ...[3, 8, 14, 27].map((n) => [anyEye(n), 0.8])]) {
    const { scene, truth } = made;
    const pixels = drawEyes({ ...scene, noise: 0 });
    const { width, height } = pixels;
    const eye = exactly(scene.eyes[0], pixels, truth);
    const pieces = piecesOf(pixels, [eye]);
    const [now] = eyesAtTime({ keys: [{ t: 0, x, y: 0 }] }, [eye], 1, { aspect: width / height });
    // The same eye with its iris at that place from the start.
    const lean = ((scene.eyes[0].lean ?? 0) * Math.PI) / 180;
    const [gx, gy] = [now.x * height, now.y * height];
    const { iris } = scene.eyes[0];
    const want = drawEyes({ ...scene, noise: 0, eyes: [{ ...scene.eyes[0], iris: { ...iris, x: iris.x + gx * Math.cos(lean) + gy * Math.sin(lean), y: iris.y - gx * Math.sin(lean) + gy * Math.cos(lean) } }] });
    let [sum, many, same] = [0, 0, 0];
    const reach = truth.reach * 1.2;
    for (let py = Math.floor(scene.eyes[0].y - reach); py < scene.eyes[0].y + reach; py += 1) for (let px = Math.floor(scene.eyes[0].x - reach); px < scene.eyes[0].x + reach; px += 1) {
      const k = (py * width + px) * 4;
      const before = [0, 1, 2].map((q) => pixels.data[k + q] / 255);
      const after = eyeColour(pieces, 0, now, (px + 0.5 - truth.x) / height, (py + 0.5 - truth.y) / height, before);
      // White that the iris neither leaves nor covers stays point by point as it was drawn.
      const away = (ox, oy) => Math.hypot((px + 0.5 - truth.x - ox) / truth.r, (py + 0.5 - truth.y - oy) / truth.tall) > 1.8;
      if (away(0, 0) && away(gx, gy)) { assert.deepEqual(after, before); same += 1; }
      if (!truth.open(px + 0.5, py + 0.5)) continue;
      many += 1;
      sum += [0, 1, 2].reduce((v, q) => v + Math.abs(after[q] * 255 - want.data[k + q]), 0) / 3;
    }
    assert.ok(same > 0);
    off.push(sum / many);
  }
  // Most of what is left is the edge of an iris that isn't exactly round.
  assert.ok(Math.max(...off) < 14, `off by ${off.map((v) => v.toFixed(1))}`);
  assert.ok(off.reduce((a, b) => a + b, 0) / off.length < 7.5, `off by ${off.map((v) => v.toFixed(1))}`);
});

test('they jump to a new place, close and open again, and blink now and then', () => {
  const { pixels, eyes } = face();
  const list = found(pixels, eyes);
  const at = (t) => eyesAtTime({ keys: [{ t: 0, x: -1, y: 0 }, { t: 1, x: 1, y: 0 }, { t: 2, x: 1, y: 0, lid: 1 }, { t: 3 }] }, list, t)[0];
  assert.ok(at(0.5).x < 0 && at(0.99).x < 0);
  assert.ok(at(1.06).x > at(0.99).x && at(1.06).x < at(1.5).x, 'it is on its way');
  near(at(1.13).x, at(1.9).x, 1e-9);
  assert.equal(at(1.9).lid, 0); assert.equal(at(2.5).lid, 1); assert.equal(at(3.5).lid, 0);
  assert.equal(at(3.5).x, 0); assert.equal(at(3.5).on, 0);
  const shut = Array.from({ length: 3000 }, (_, i) => blinkAt(i / 100, 4));
  const times = shut.filter((v, i) => v > 0.5 && (shut[i - 1] ?? 0) <= 0.5).length;
  assert.ok(times >= 7 && times <= 13, `${times} times in 30 s`);
  assert.ok(shut.filter((v) => v > 0).length / shut.length < 0.15);
});

test('nobody blinks during a short look, right before it, or while the eyes go back, and at all other times as always', () => {
  const { pixels, eyes } = face();
  const list = found(pixels, eyes);
  let missed = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    const from = 1 + 0.23 * seed;
    const to = from + 1.4;
    const at = (t, keys) => eyesAtTime({ blinks: true, keys }, list, t, { seed })[0].lid;
    for (let t = 0; t < 16; t += 0.02) {
      const [usual, lid] = [blinkAt(t, seed), at(t, [{ t: 0 }, { t: from, x: -1, y: 0 }, { t: to }])];
      const look = t > from - 0.2 && t < to + 0.4;
      assert.ok(look ? lid === 0 : lid === usual || (lid === 0 && t > from - 0.55 && t < to + 0.75), `${seed}: ${lid} at ${t.toFixed(2)} s, with a look from ${from.toFixed(2)} s`);
      if (look && usual > 0.9) missed += 1;
      // Whoever looks elsewhere for a long time, or for good, blinks meanwhile.
      assert.deepEqual([at(t, [{ t: 1, x: 1, y: 0 }, { t: 9 }]), at(t, [{ t: 1, x: 1, y: 0 }]), at(t, undefined)], [usual, usual, usual]);
    }
  }
  assert.ok(missed > 40, `${missed}`);
});

test('only what makes sense is saved', () => {
  const { pixels, eyes } = face();
  const list = found(pixels, eyes);
  assert.equal(cleanEyes(list).length, 2);
  assert.deepEqual(cleanEyes(cleanEyes(list)), cleanEyes(list));
  assert.deepEqual(cleanEyes([null, {}, { x: 0.5 }, { ...list[0], x: 'left' }, { ...list[0], edge: [[0, 0]] }, { ...list[0], edge: list[0].edge.map(() => [NaN, 1]) }]), []);
  assert.equal(cleanEyes([{ ...list[0], lid: '#A0B0C0' }])[0].lid, '#a0b0c0');
  assert.equal(cleanEyes([{ ...list[0], lid: 'red' }])[0].lid, undefined);
  assert.equal(cleanEyes(Array(9).fill(list[0])).length, 4);
  const scene = cleanScene({ things: [{ id: 't1', asset: 'aa', keys: [{ t: 0, side: 0, far: 3 }], eyes: { keys: [{ t: 2, x: 5, y: -0.4, lid: 7, more: 1 }, { t: 0 }, { t: 1, lid: 0 }], blinks: true, no: 1 } }, { id: 't2', asset: 'aa', keys: [{ t: 0, side: 0, far: 3 }], eyes: {} }] });
  assert.deepEqual(scene.things[0].eyes, { keys: [{ t: 0 }, { t: 1 }, { t: 2, x: 1, y: -0.4, lid: 1 }], blinks: true });
  assert.equal(scene.things[1].eyes, undefined);
  // In a part of the picture they are the same eyes.
  const [e] = eyesWithin(list, [100, 150, 200, 300], [400, 600]);
  near(100 + e.x * 200, list[0].x * 400, 1e-6); near(150 + e.y * 300, list[0].y * 600, 1e-6); near(e.rx * 300, list[0].rx * 600, 1e-6);
});

// ---------- In the app ----------
const { pixels, eyes } = face();
const file = path.join(dir, 'eyes.png');
assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '400x600', '-i', '-', '-frames:v', '1', file], { input: Buffer.from(pixels.data.buffer) }).status, 0);
let who;
let film;
test('the library keeps them with the file, the file stays as it is, and a video has them too', async () => {
  const { body: { id } } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${id}?name=eyes.png`, fs.readFileSync(file), 'application/octet-stream');
  who = (await call('PUT', `/api/library/trays/${id}`, { type: 'character', name: 'Two eyes' })).body.added[0];
  const url = `/api/library/${who.profile}/files/${who.asset}`;
  film = (await call('POST', '/api/composites', { title: 'Eyes', uses: [who], background: { colour: '#204060' }, seconds: 3 })).body;
  assert.equal(film.scenes[0].composite.things[0].eyes, undefined);
  const saved = await call('PUT', url, { eyes: found(pixels, eyes) });
  assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 200));
  const asset = saved.body.assets.find((a) => a.id === who.asset);
  assert.equal(asset.eyes.length, 2);
  const originals = fs.readdirSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'library'), { recursive: true }).filter((f) => /original-/.test(f)).map((f) => path.join(process.env.NOSTALGIA_DATA_DIR, 'library', f));
  assert.deepEqual(originals.map((f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex')), [createHash('sha256').update(fs.readFileSync(file)).digest('hex')]);
  // The video that was there before gets them when somebody wants that, and whoever comes in now blinks by itself.
  const scene = film.scenes[0].id;
  assert.equal(film.kit[who.asset].eyes, undefined);
  film = (await call('POST', `/api/projects/${film.id}/composite/fresh`, { asset: who.asset })).body;
  assert.equal(film.kit[who.asset].eyes.length, 2);
  film = (await call('POST', `/api/projects/${film.id}/composite/things`, { scene, profile: who.profile, asset: who.asset })).body;
  assert.deepEqual(film.scenes[0].composite.things.map((t) => t.eyes), [undefined, { blinks: true }]);
  const other = (await call('POST', '/api/composites', { title: 'More eyes', uses: [who], background: { colour: '#204060' }, seconds: 3 })).body;
  assert.deepEqual(other.scenes[0].composite.things[0].eyes, { blinks: true });
  // The next scene begins with the look that this one ended with.
  const c = structuredClone(other.scenes[0].composite);
  c.things[0].eyes = { keys: [{ t: 0, x: -1, y: 0 }, { t: 1.5, x: 0.5, y: 0.2, lid: 0.3 }], blinks: true };
  await call('PUT', `/api/projects/${other.id}`, { part: true, scenes: [{ id: other.scenes[0].id, composite: c }] });
  const next = (await call('POST', `/api/projects/${other.id}/composite/scene`, { after: other.scenes[0].id })).body;
  assert.deepEqual(next.scenes[1].composite.things[0].eyes, { keys: [{ t: 0, x: 0.5, y: 0.2, lid: 0.3 }], blinks: true });
  // Taken away again.
  assert.equal((await call('PUT', url, { eyes: [] })).body.assets.find((a) => a.id === who.asset).eyes, undefined);
  assert.equal((await call('PUT', url, { eyes: found(pixels, eyes) })).status, 200);
});

test('in a drawn scene they look where they should', { skip: BROWSER ? false : 'no browser here that draws' }, async () => {
  const [w, h] = [360, 640];
  const c = structuredClone(film.scenes[0].composite);
  // Straight in front, as they are in the picture, 540 points high.
  Object.assign(c, { view: { horizon: 0.5, eye: 1, fov: 30 }, camera: { kind: 'still' }, light: { side: 0, high: 45, shadow: 0, blur: 0, much: 0, haze: 0, grain: 0, bright: 0, warm: 0 } });
  const tall = 2;
  const far = (0.5 / Math.tan((15 * Math.PI) / 180)) * tall / (540 / h);
  c.things = [{ ...c.things[0], tall, keys: [{ t: 0, side: 0, far }], look: { asIs: true }, shadow: false }];
  const still = async (name, looks, more = {}) => {
    c.things[0] = { ...c.things[0], turn: undefined, ...more, eyes: looks && { keys: [{ t: 0, ...looks }] } };
    assert.equal((await call('PUT', `/api/projects/${film.id}`, { part: true, scenes: [{ id: film.scenes[0].id, composite: c }] })).status, 200);
    const target = await stillAt(getProject(film.id), 0.5, path.join(dir, `${name}.png`), { width: w, height: h });
    const r = spawnSync(FF, ['-v', 'error', '-i', target, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 });
    return r.stdout;
  };
  const plain = await still('plain', null);
  // The picture stands with its foot on the ground, so its top is 540 points above that.
  const foot = h * 0.5 + (540 / tall) * 1;
  const spot = (eye, dx = 0, dy = 0) => [Math.round(w / 2 + ((eye.x * 400 - 200 + dx) * 540) / 600), Math.round(foot - 540 + ((eye.y * 600 + dy) * 540) / 600)];
  const light = (list, [x, y]) => { const k = (y * w + x) * 4; return (list[k] + list[k + 1] + list[k + 2]) / 3; };
  const list = found(pixels, eyes);
  for (const e of list) assert.ok(light(plain, spot(e)) < 90, `the pupil of the picture: ${light(plain, spot(e))}`);
  const right = await still('right', { x: 1, y: 0 });
  const now = eyesAtTime({ keys: [{ t: 0, x: 1, y: 0 }] }, list, 1);
  list.forEach((e, i) => {
    assert.ok(light(right, spot(e, -8, 2)) > 200, 'white where it was');
    assert.ok(light(right, spot(e, now[i].x * 600, now[i].y * 600)) < 90, 'dark where it looks');
  });
  const shut = await still('shut', { lid: 1 });
  for (const e of list) { const v = light(shut, spot(e, 4, 0)); assert.ok(v > 130 && v < 200, `the lid is ${v}`); }
  // Everything else is as it was, point for point.
  const changed = [];
  const around = eyes.map((e) => spot({ x: e.x / 400, y: e.y / 600 }));
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { if (around.some(([a, b]) => Math.hypot(x - a, y - b) < 46)) continue; const k = (y * w + x) * 4; if ([0, 1, 2].some((q) => Math.abs(right[k + q] - plain[k + q]) > 1 || Math.abs(shut[k + q] - plain[k + q]) > 1)) changed.push([x, y, ...right.subarray(k, k + 3), ...shut.subarray(k, k + 3), ...plain.subarray(k, k + 3)]); }
  assert.deepEqual(changed, []);
  // Turned around it still looks to the right of the picture that people see.
  const turned = await still('turned', { x: 1, y: 0 }, { turn: true });
  const other = await still('other', { x: -1, y: 0 }, { turn: true });
  const flipped = (e, n) => spot({ x: 1 - e.x, y: e.y }, -n.x * 600, n.y * 600);
  const away = eyesAtTime({ keys: [{ t: 0, x: -1, y: 0 }] }, list, 1);
  list.forEach((e, i) => { assert.ok(light(turned, flipped(e, away[i])) < 90, 'turned, to the right'); assert.ok(light(other, flipped(e, now[i])) < 90, 'turned, to the left'); });
});
