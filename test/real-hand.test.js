// The viewer's hands as a photograph shows them, public/composite/real-hand.js: a few paintings of the same hand, and which of them it wears. How real it
// looks was judged by eye. Measured here is what anybody would notice in the moving film: skin that jumps, a hand that is pulled out of shape, skin like
// orange paint, and a hand that is missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as modules from 'node:module';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { Vector3 } from '../public/vendor/three/three.module.js';

// The page tells the browser where 'three' is. Here it has to be told as well.
const THREE_AT = new URL('../public/vendor/three/three.module.js', import.meta.url).href;
if (modules.registerHooks) modules.registerHooks({ resolve: (name, context, next) => (name === 'three' ? { url: THREE_AT, shortCircuit: true } : next(name, context)) });
else modules.register(`data:text/javascript,${encodeURIComponent(`export const resolve = (name, context, next) => (name === 'three' ? { url: ${JSON.stringify(THREE_AT)}, shortCircuit: true } : next(name, context));`)}`);
const { looksFor, onSkin, ROOM, vividIn } = await import('../public/composite/real-hand.js');

const REAL = path.join(import.meta.dirname, '..', 'public', 'composite', 'you', 'real');
const looks = JSON.parse(fs.readFileSync(path.join(REAL, 'looks.json'), 'utf8'));
const V = (...v) => new Vector3(...v);
// How much every painting counts.
const much = (view, curl) => { const out = looks.map(() => 0); for (const { i, much: x } of looksFor(looks, { view, curl })) out[i] += x; return out; };

test('a hand that is held and seen as it was painted wears that painting', () => {
  for (const [i, look] of looks.entries()) {
    assert.ok(Math.abs(V(...look.from).length() - 1) < 1e-3, look.name);
    assert.ok(much(look.from, look.curl)[i] > 0.9, `${look.name}: ${much(look.from, look.curl)}`);
  }
});

test('no painting jumps in or out, whatever a hand does and from wherever it is seen', () => {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const anywhere = () => V(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1).normalize();
  for (let way = 0; way < 1500; way += 1) {
    // From one of the paintings to another one, or to anywhere, in steps of one degree.
    const [p, q] = [looks[way % looks.length], looks[Math.floor(random() * looks.length)]];
    const [from, to] = [V(...p.from).normalize(), way % 3 ? V(...q.from).normalize() : anywhere()];
    const angle = from.angleTo(to);
    const axis = from.clone().cross(to).normalize();
    const steps = Math.max(8, Math.ceil(angle * 180 / Math.PI), Math.ceil(Math.abs(p.curl - q.curl)));
    let last = null;
    for (let k = 0; k <= steps; k += 1) {
      const view = from.clone().applyAxisAngle(axis, angle * k / steps).toArray();
      const now = much(view, p.curl + (q.curl - p.curl) * (k / steps));
      if (!now.every((x) => x > -1e-9 && x < 1 + 1e-9) || Math.abs(now.reduce((s, x) => s + x, 0) - 1) > 1e-9) assert.fail(`${way}: ${now}`);
      const i = last ? now.findIndex((x, n) => Math.abs(x - last[n]) > 0.42) : -1;
      assert.equal(i, -1, `${looks[i]?.name} goes from ${last?.[i]?.toFixed(2)} to ${now[i]?.toFixed(2)} within one step of ${way}`);
      last = now;
    }
  }
});

test('skin at sunset is warm but no orange paint, and by day it has its own colours', () => {
  for (const level of [0.05, 0.4, 1]) for (const [i, x] of onSkin([level, level, level]).entries()) assert.ok(Math.abs(x - level) < 1e-9, `${level}: ${i}`);
  const sunset = [0.13, 0.06, 0.033];
  const [r, g, b] = onSkin(sunset);
  assert.ok(r > 1.7 * g && r < sunset[0] && g === sunset[1] && b === g, `${[r, g, b]}`);
  const [r2, g2, b2] = onSkin([0.05, 0.07, 0.12]); // at night
  assert.ok(b2 > g2 && g2 > r2 && b2 < 0.12, `${[r2, g2, b2]}`);
  // The many colours of an evening are there only in the evening.
  assert.equal(vividIn(sunset), 1);
  assert.ok(vividIn([1, 0.8, 0.6]) < 0.75 && vividIn([1, 1, 1]) < 0.5 && vividIn([0.05, 0.07, 0.12]) < 0.5);
});

// Both hands outside of a browser, each with the skin that goes on into the sleeve.
async function hands() {
  const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
  const brush = new Proxy({}, { get: (_, k) => (k === 'getImageData' ? (x, y, w, h) => pixels(w, h) : k === 'createImageData' ? pixels : () => brush), set: () => true });
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => brush }) };
  const { Hand, loadHands } = await import('../public/encounter/hand.js');
  const { fetch } = globalThis;
  globalThis.fetch = async (url) => { const b = fs.readFileSync(new URL(`../public${url}`, import.meta.url)); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
  await loadHands().finally(() => { globalThis.fetch = fetch; });
  return Object.fromEntries(['right', 'left'].map((side) => { const hand = new Hand(side); hand.withArm({ room: ROOM }); return [side, hand]; }));
}

test('every painting has its picture and its shape, no part of a hand moves far for it, and the left hand is the right one in a mirror', async () => {
  const both = await hands();
  const sides = Object.values(both).map(({ mesh, armSkin }) => [mesh, armSkin].map((m) => m.geometry.attributes.position));
  const many = sides.map(([a, b]) => a.count + b.count);
  assert.ok(looks.length >= 3);
  assert.equal(new Set(looks.map((l) => l.name)).size, looks.length);
  // For some points of the left hand the one of the right hand that lies there in a mirror.
  const point = (side, i) => { const [a, b] = sides[side]; const p = i < a.count ? V().fromBufferAttribute(a, i) : V().fromBufferAttribute(b, i - a.count); return side ? p.setX(-p.x) : p; };
  const all = Array.from({ length: many[0] }, (_, i) => point(0, i));
  const shift = new Vector3().setFromMatrixPosition(both.left.centre).multiply(V(-1, 1, 1)).sub(new Vector3().setFromMatrixPosition(both.right.centre));
  const pairs = [];
  for (let i = 3; i < many[1]; i += 97) {
    const p = point(1, i).add(shift);
    const near = all.reduce((best, q, k) => { const d = q.distanceToSquared(p); return d < best.d ? { d, k } : best; }, { d: Infinity });
    assert.ok(near.d < 1e-10, `point ${i} of the left hand has none beside it on the right one, ${Math.sqrt(near.d) * 1000} mm`);
    pairs.push([near.k, i]);
  }
  for (const { name, gain, turn, sun } of looks) {
    assert.ok(gain.length === 3 && gain.every((x) => x > 0.2 && x < 12) && turn.length === 9 && sun.length === 3, name);
    const picture = fs.readFileSync(path.join(REAL, `${name}.webp`));
    assert.ok(picture.length > 20_000 && picture.length < 700_000 && picture.toString('latin1', 8, 12) === 'WEBP', name);
    const file = fs.readFileSync(path.join(REAL, `${name}.bin`));
    assert.equal(file.length, (many[0] + many[1]) * 3 * 2, name);
    const shape = new Int16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
    const moves = (side, i) => V(...shape.subarray((side * many[0] + i) * 3, (side * many[0] + i) * 3 + 3)).multiplyScalar(1e-5);
    for (const side of [0, 1]) for (let i = 0; i < many[side]; i += 1) assert.ok(moves(side, i).length() < 0.0065, `${name}: point ${i} moves by ${(moves(side, i).length() * 1000).toFixed(1)} mm`);
    for (const [r, l] of pairs) assert.ok(moves(0, r).multiply(V(-1, 1, 1)).distanceTo(moves(1, l)) < 1e-4, `${name}: ${l} is not ${r} in a mirror`);
  }
});

const FF = process.env.FFMPEG_PATH || 'ffmpeg';

// Three fingers in the shade were red like paint once, in the picture of the hand that hangs down over the can.
test('no part of a painted hand is redder than skin gets in that light', async () => {
  const { uv } = (await hands()).right.mesh.geometry.attributes;
  const size = 512;
  const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  for (const { name, gain } of looks) {
    const p = spawnSync(FF, ['-v', 'error', '-i', path.join(REAL, `${name}.webp`), '-vf', `scale=${size}:${size}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e9 }).stdout;
    assert.equal(p.length, size * size * 3, name);
    let red = 0;
    for (let i = 0; i < uv.count; i += 1) {
      const [x, y] = [uv.getX(i), uv.getY(i)].map((v) => Math.min(size - 1, Math.floor(v * size)));
      const [r, g] = [0, 1].map((c) => linear(p[(y * size + x) * 3 + c] / 255) * gain[c]);
      if (r > 2.5 * g) red += 1;
    }
    assert.ok(red < 0.01 * uv.count, `${name}: ${(100 * red / uv.count).toFixed(1)} percent of the hand is red like paint`);
  }
});

// The picture of the skin is in two pieces, the back of the hand and its inside. They meet along the sides of the fingers, and in a large picture one saw a line there.
test('there is no line along the fingers where the two pieces of a painted skin meet', async () => {
  const { geometry } = (await hands()).right.mesh;
  const { position, uv } = geometry.attributes;
  const size = 768;
  const spot = (i) => [uv.getX(i) * size, uv.getY(i) * size];
  const place = (i) => [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 1e5)).join(' ');
  // Every edge of a triangle, with the triangles on both of its sides. Where their corners are at two spots of the picture, two pieces of it meet.
  const edges = new Map();
  for (let n = 0; n < geometry.index.count; n += 3) {
    const corners = [0, 1, 2].map((k) => geometry.index.getX(n + k));
    for (let k = 0; k < 3; k += 1) {
      const ends = [corners[k], corners[(k + 1) % 3]].sort((a, b) => (place(a) < place(b) ? -1 : 1));
      const key = ends.map(place).join(' / ');
      edges.set(key, [...(edges.get(key) ?? []), [...ends, corners[(k + 2) % 3]]]);
    }
  }
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // A little inside of the piece, beside the middle of the edge.
  const beside = ([a, b, c]) => { const [p, q, r] = [a, b, c].map(spot); const m = p.map((v, i) => (v + q[i]) / 2); const [ex, ey] = q.map((v, i) => (v - p[i]) / (apart(p, q) || 1)); const [x, y] = r.map((v, i) => v - m[i]); const k = x * ex + y * ey; const w = [x - k * ex, y - k * ey]; const long = Math.hypot(...w) || 1; return m.map((v, i) => v + (w[i] / long) * 2); };
  const seam = [...edges.values()].filter((l) => l.length === 2 && apart(spot(l[0][0]), spot(l[1][0])) > 4 && apart(spot(l[0][1]), spot(l[1][1])) > 4).map((l) => l.map(beside));
  assert.ok(seam.length > 200, `${seam.length} edges`);
  for (const { name } of looks) {
    const p = spawnSync(FF, ['-v', 'error', '-i', path.join(REAL, `${name}.webp`), '-vf', `scale=${size}:${size}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e9 }).stdout;
    const at = ([x, y]) => [0, 1, 2].map((c) => p[(Math.floor(y) * size + Math.floor(x)) * 3 + c]);
    const steps = seam.map(([a, b]) => { const [u, v] = [at(a), at(b)]; return Math.max(...u.map((x, c) => Math.abs(x - v[c]))); }).sort((a, b) => a - b);
    const [half, most] = [0.5, 0.9].map((k) => steps[Math.floor(k * steps.length)]);
    assert.ok(half < 4.5 && most < 11, `${name}: a step of ${half} of 255 in the middle, and one in ten is over ${most}`);
  }
});

const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });

test('in a film the hand is there, with the colour of skin, light and dark sides and fine lines', { skip: BROWSER ? false : 'needs a browser without a window' }, async () => {
  const dir = sandbox();
  const { createServer } = await import('../server.js');
  const { stillAt } = await import('../src/composite/film.js');
  const { getProject } = await import('../src/storage.js');
  const { blankScene, cleanScene } = await import('../public/composite/plan.js');
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  test.after(() => { server.close(); server.closeAllConnections(); });
  const call = async (method, url, body, type = 'application/json') => (await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : JSON.stringify(body) })).json();
  // A dark blue evening over dark blue ground: nothing there looks like skin.
  const [w, h] = [360, 640];
  const place = path.join(dir, 'blue.png');
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'gradients=s=720x1280:c0=0x5a6a9c:c1=0x18203a:x0=0:y0=0:x1=0:y1=1279:d=1', '-frames:v', '1', place]).status, 0);
  const { id } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${id}?name=blue.png`, fs.readFileSync(place), 'application/octet-stream');
  const background = (await call('PUT', `/api/library/trays/${id}`, { type: 'place' })).added.at(-1);
  const made = await call('POST', '/api/composites', { title: 'Waving', uses: [], background, seconds: 4 });
  const project = getProject(made.id);
  const [scene] = project.scenes;
  scene.composite = cleanScene({ ...blankScene(), background: scene.composite.background, view: { horizon: 0.44, eye: 1.62, fov: 70 }, seconds: 4, camera: { kind: 'you' }, you: { wait: 0, does: [{ id: 'd0', what: 'wave', hand: 'right', seconds: 3 }] } });
  const drawn = async (name) => {
    const file = path.join(dir, name);
    await stillAt(project, 1.6, file, { width: w, height: h, sceneId: scene.id });
    if (process.env.KEEP) fs.copyFileSync(file, path.join(process.env.KEEP, name));
    return spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e9 }).stdout;
  };
  const p = await drawn('waving.png');
  const skin = [];
  for (let i = 0; i < p.length; i += 3) if (p[i] > 1.05 * p[i + 1] && p[i + 1] > 1.03 * p[i + 2] && p[i] + p[i + 1] + p[i + 2] > 190) skin.push([p[i], p[i + 1], p[i + 2]]);
  assert.ok(skin.length > 0.01 * w * h, `${skin.length} points of skin`);
  const [red, green] = [0, 1].map((c) => skin.reduce((sum, v) => sum + v[c], 0) / skin.length);
  // It is no orange paint, and it doesn't turn grey in this light either.
  assert.ok(red / green > 1.12 && red / green < 1.9, `red ${red.toFixed(0)}, green ${green.toFixed(0)}`);
  // Half of it, the lighter one, is clearly lighter than the other. The drawn hand is as bright everywhere.
  const bright = skin.map(([a, b, c]) => a * 0.3 + b * 0.6 + c * 0.1).sort((a, b) => a - b);
  const of = (from, to) => { const part = bright.slice(Math.floor(from * bright.length), Math.floor(to * bright.length)); return part.reduce((a, b) => a + b, 0) / part.length; };
  assert.ok(of(0.8, 1) > 1.35 * of(0, 0.3), `${of(0, 0.3).toFixed(0)} to ${of(0.8, 1).toFixed(0)}`);

  // Whoever wants the drawn hands of a cartoon gets them, in the same place.
  scene.composite = cleanScene({ ...scene.composite, camera: { ...scene.composite.camera, hands: 'drawn' } });
  const other = await drawn('waving-drawn.png');
  let [there, changed] = [0, 0];
  for (let i = 0; i < p.length; i += 3) if (p[i] > 1.05 * p[i + 1] && p[i + 1] > 1.03 * p[i + 2] && p[i] + p[i + 1] + p[i + 2] > 190) { there += other[i] > 1.1 * other[i + 2]; changed += Math.abs(p[i] - other[i]) + Math.abs(p[i + 1] - other[i + 1]) > 12; }
  assert.ok(there > 0.9 * skin.length && changed > 0.5 * skin.length, `${there} and ${changed} of ${skin.length}`);
});

test('the hands of the viewer are like in a photo, unless somebody has chosen the drawn ones, and then in all scenes that follow', async () => {
  const { blankScene, cleanScene } = await import('../public/composite/plan.js');
  const { onwardFrom } = await import('../public/composite/onward.js');
  const with_ = (camera) => cleanScene({ ...blankScene(), camera });
  assert.equal(with_({ kind: 'you' }).camera.hands, undefined);
  assert.equal(with_({ kind: 'you', hands: 'glove' }).camera.hands, undefined);
  assert.equal(with_({ kind: 'breath', hands: 'drawn' }).camera.hands, undefined, 'nobody sees hands of a camera');
  const first = with_({ kind: 'you', much: 1, hands: 'drawn' });
  assert.equal(first.camera.hands, 'drawn');
  assert.equal(onwardFrom({ kit: {}, scenes: [] }, first).camera.hands, 'drawn');
});
