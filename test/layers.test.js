// A scene in two layers: everything but the own files, and these alone. A video AI can make the first one anew, and the own files are laid over it as they are.
// Laid over the first one as it was, they have to be the whole scene again: with the hand in front of the can, the window of the own car in front of
// everybody, a fence before the cart, and with every shadow. All of it is plain shapes that this test paints itself.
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
const { stillAt } = await import('../src/composite/film.js');
const { getProject, projectDir } = await import('../src/storage.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
const skip = BROWSER ? false : 'needs a browser without a window';

const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
test.after(() => { server.close(); server.closeAllConnections(); });
const base = `http://127.0.0.1:${server.address().port}`;
const call = async (method, url, body, type = 'application/json') => (await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) })).json();
const painted = (name, w, h, at) => {
  const file = path.join(dir, name);
  const pixels = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) pixels.set(at(x + 0.5, y + 0.5) ?? [0, 0, 0, 0], (y * w + x) * 4);
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: pixels }).status, 0);
  return file;
};
const bring = async (file, type) => {
  const { id } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${id}?name=${path.basename(file)}`, fs.readFileSync(file), 'application/octet-stream');
  return (await call('PUT', `/api/library/trays/${id}`, { type })).added.at(-1);
};
const [w, h] = [270, 480];
const VIEW = { horizon: 0.44, eye: 1.62, fov: 70 };
const light = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const shown = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

// Draws a moment as a whole and in its two layers. Gives them as [r, g, b, a] of 255 for every point.
async function layersOf(project, scene, t) {
  const drawn = [];
  for (const only of ['all', 'you', 'files']) {
    const file = path.join(dir, `${t}-${only}.png`);
    await stillAt(project, t, file, { width: w, height: h, sceneId: scene.id, only });
    drawn.push(spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 }).stdout);
  }
  return drawn;
}
// How far the whole scene is off, when the own files are laid over the rest: the share of points that are off by more than two and by more than five of 255.
function off([all, you, files]) {
  let [some, much] = [0, 0];
  for (let i = 0; i < all.length; i += 4) {
    const a = files[i + 3] / 255;
    const apart = Math.max(...[0, 1, 2].map((k) => Math.abs(255 * shown(a * light(files[i + k] / 255) + (1 - a) * light(you[i + k] / 255)) - all[i + k])));
    some += apart > 2.5 ? 1 : 0;
    much += apart > 5 ? 1 : 0;
  }
  return [some / (w * h), much / (w * h)];
}
const count = (pixels, is) => { let n = 0; for (let i = 0; i < pixels.length; i += 4) if (is(pixels, i)) n += 1; return n; };
const green = (p, i) => p[i + 1] > 1.35 * p[i] && p[i + 1] > 1.35 * p[i + 2]; // the cart
const blue = (p, i) => p[i + 2] > 1.8 * p[i] && p[i + 2] > 1.8 * p[i + 1]; // the can, far bluer than the viewer's trousers
const skin = (p, i) => p[i] > 1.35 * p[i + 2] && p[i] > 1.1 * p[i + 1]; // the viewer's hands and sleeves
const violet = (p, i) => p[i] > 1.2 * p[i + 1] && p[i + 2] > 1.2 * p[i + 1]; // the fence

const place = painted('grey.png', 270, 480, (x, y) => (y < 211 ? [150, 152, 156, 255] : [96 + ((x * 7 + y * 13) % 9), 96 + ((x * 7 + y * 13) % 9), 96 + ((x * 7 + y * 13) % 9), 255]));
const cart = painted('cart.png', 480, 300, (x, y) => ([110, 370].some((c) => Math.hypot(x - c, y - 235) < 50) ? [30, 60, 40, 255] : x > 10 && x < 470 && y > 40 && y < 225 ? [40, 170, 70, 255] : null));
const can = painted('can.png', 200, 260, (x, y) => (x > 10 && x < 160 && y > 60 && y < 250 ? [40, 70, 190, 255] : x > 40 && x < 120 && y > 20 && y < 66 && !(x > 54 && x < 106 && y > 34) ? [40, 70, 190, 255] : x > 140 && x < 190 && y > 30 && y < 76 ? [30, 50, 150, 255] : null));

test('laid over the rest, the own files are the whole scene again, and a hand or a fence in front of them leaves a hole', { skip }, async () => {
  const [background, vehicle, prop] = [await bring(place, 'place'), await bring(cart, 'vehicle'), await bring(can, 'prop')];
  const made = await call('POST', '/api/composites', { title: 'In two layers', uses: [vehicle, prop], background, seconds: 30 });
  const project = getProject(made.id);
  const scene = project.scenes[0];
  // Two posts of a fence stand between the viewer and the cart.
  const media = path.join(projectDir(project.id), 'media');
  fs.mkdirSync(media, { recursive: true });
  const post = (x) => (x > 100 && x < 118) || (x > 150 && x < 168);
  fs.copyFileSync(painted('fence.png', 270, 480, (x, y) => (post(x) && y > 200 && y < 300 ? [130, 70, 130, 255] : null)), path.join(media, 'front-fence.png'));
  const [c, b] = scene.composite.things;
  const things = [{ ...c, tall: 1.7, turn: undefined, keys: [{ t: 0, side: 0.3, far: 7.5 }], cap: { x: 0.2, y: 0.4 } }, { ...b, tall: 0.45, turn: undefined, keys: [{ t: 0, side: 0.9, far: 2.2 }] }];
  scene.composite = cleanScene({ ...scene.composite, view: VIEW, seconds: 40, light: { ...scene.composite.light, side: 20, high: 30, shadow: 0.7, blur: 0.4 }, camera: { kind: 'you' }, things,
    front: [{ id: 'f1', name: 'Fence', file: 'front-fence.png', box: [100 / 270, 200 / 480, 68 / 270, 100 / 480], foot: { x: 0.5, y: 300 / 480 } }], you: { does: [{ id: 'a1', what: 'take', thing: b.id }, { id: 'a2', what: 'pour', thing: b.id, to: c.id }] } });
  const plan = planOf(project, scene.composite);
  assert.deepEqual(plan.you.problems, []);
  const [job] = plan.you.caps;
  const taken = plan.you.holds[0].acts[0].at;
  const parts = {};
  for (const [name, t] of Object.entries({ first: 0.2, taken, opens: job.off + 1, runs: (job.run.at + job.run.to) / 2 })) {
    const [all, you, files] = await layersOf(project, scene, Math.round(t * 100) / 100);
    const [some, much] = off([all, you, files]);
    assert.ok(some < 0.004 && much < 0.0008, `${name}: ${(some * 100).toFixed(2)} % of it is off, and ${(much * 100).toFixed(3)} % by a lot`);
    // Nothing of the own files is in the first layer, and nothing of the viewer or the fence in the second.
    assert.equal(count(you, green) + count(you, blue), 0, name);
    const seen = [skin, violet].map((is) => [count(all, is), count(all, (p, i) => is(p, i) && files[i + 3] > 40)]);
    for (const [there, over] of seen) if (there > 300) assert.ok(over <= 0.06 * there, `${name}: ${over} of ${there} points of what is in front`);
    parts[name] = { hand: seen[0][0], fence: seen[1][0], cart: count(files, (p, i) => p[i + 3] > 200 && green(p, i)), can: count(files, (p, i) => p[i + 3] > 200 && blue(p, i)), shade: count(files, (p, i) => p[i + 3] > 20 && p[i + 3] < 200 && p[i] + p[i + 1] + p[i + 2] < 30) };
  }
  const { first, runs } = parts;
  assert.ok(first.fence > 400 && first.cart > 1500 && first.can > 150 && first.shade > 300, JSON.stringify(parts));
  assert.ok(parts.taken.hand > 800 && parts.taken.can > 1500, JSON.stringify(parts));
  assert.ok(parts.opens.hand > 800 && parts.opens.cart > 10000 && runs.hand > 800 && runs.can > 2000, JSON.stringify(parts));
  // They are drawn as a film with transparency too.
  const { drawScene } = await import('../src/composite/film.js');
  const film = path.join(dir, 'files.mov');
  await drawScene(project, scene, film, { width: 90, height: 160, fps: 4, passes: 2, only: 'files', from: 0, to: 0.5 });
  const first_ = spawnSync(FF, ['-v', 'error', '-i', film, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 }).stdout;
  assert.ok(first_[3] === 0 && count(first_, (p, i) => p[i + 3] > 200 && green(p, i)) > 100, 'see-through where nobody is');
});

test('from the own car they are seen through its window', { skip }, async () => {
  const [background, vehicle] = [await bring(place, 'place'), await bring(cart, 'vehicle')];
  const made = await call('POST', '/api/composites', { title: 'Out of the window', uses: [vehicle], background, seconds: 8 });
  const project = getProject(made.id);
  const scene = project.scenes[0];
  // So near that the frame of the window, the mirror and the edge of the door are in front of it.
  scene.composite = cleanScene({ ...scene.composite, view: VIEW, camera: { kind: 'you' }, things: [{ ...scene.composite.things[0], tall: 2.2, turn: undefined, keys: [{ t: 0, side: -0.4, far: 3 }] }], you: { wait: 1, car: { side: 'right' }, does: [{ id: 'a1', what: 'out' }] } });
  for (const t of [0, 3]) {
    const [all, you, files] = await layersOf(project, scene, t);
    const [some, much] = off([all, you, files]);
    assert.ok(some < 0.004 && much < 0.0008, `at ${t} s ${(some * 100).toFixed(2)} % of it is off, and ${(much * 100).toFixed(3)} % by a lot`);
    assert.equal(count(you, green), 0);
    assert.ok(count(files, (p, i) => p[i + 3] > 200 && green(p, i)) > 3000, 'the cart is large in it');
    // At the lower edge is the door, and it covers everything there.
    let door = 0;
    for (let x = 0; x < w; x += 1) door += files[((h - 3) * w + x) * 4 + 3] < 30 ? 1 : 0;
    assert.ok(t || door > 0.95 * w, `${door} of ${w} points above the door`);
  }
});
