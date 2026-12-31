// Ground from above: a painting of somebody who looked down gives real grass and real earth for wherever else the viewer looks down. That the right piece is cut
// out of it, that grass stays grass and earth stays earth, that nothing is smeared any more, and that nothing changes without such a painting. The place is
// a plain pattern that this test draws itself.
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
const { createComposite, stillAt } = await import('../src/composite/film.js');
const { getProject } = await import('../src/storage.js');
const { groundAt, hueOf, squareFor, squareOf } = await import('../public/composite/above.js');
const { linear } = await import('../public/composite/light.js');
const { toGroundFrom } = await import('../public/composite/moves.js');
const { lensOf, turnOf, viewKey } = await import('../public/composite/nearer.js');
const { cleanScene } = await import('../public/composite/plan.js');
const { coveredBy, smaller, surroundings } = await import('../public/composite/surroundings.js');
const { horizonOf, kindsIn, leavesOf } = await import('../public/composite/wind.js');
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);

const EYE = 1.62;
const VIEW = { horizon: 0.44, eye: EYE, fov: 70 };
const shown = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
// The place: a meadow with a path of earth across it, from 7 to 9.4 metres ahead. Blades lie in every direction, stones are round.
const cell = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
const isPath = (side, far) => far > 7 && far < 9.4;
function seenFromAbove(side, far) {
  let much = 0;
  const step = isPath(side, far) ? 0.11 : 0.07;
  const [i, j] = [Math.floor(side / step), Math.floor(far / step)];
  for (let y = j - 1; y <= j + 1; y += 1) for (let x = i - 1; x <= i + 1; x += 1) {
    const [px, py, turn, light] = [0, 1, 2, 3].map((k) => cell(x, y, k));
    const [dx, dy] = [side - (x + px) * step, far - (y + py) * step];
    const [c, s] = [Math.cos(turn * Math.PI), Math.sin(turn * Math.PI)];
    const [along, across] = isPath(side, far) ? [dx / 0.03, dy / 0.03] : [(dx * c + dy * s) / 0.06, (dy * c - dx * s) / 0.009];
    much = Math.max(much, (0.4 + light) * Math.max(0, 1 - along * along - across * across));
  }
  return (isPath(side, far) ? [0.05, 0.014, 0.008] : [0.016, 0.014, 0.004]).map((v) => v * (0.45 + 1.6 * much));
}
// The same place painted from a spot: { x, z, yaw, pitch, fov }. Everything above the horizon is a plain sky.
function painted(n, width, height, ground = seenFromAbove) {
  const [m, lens] = [turnOf(n), lensOf({ ...n, width, height })];
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let j = 0; j < height; j += 1) for (let i = 0; i < width; i += 1) {
    const ray = [(((i + 0.5) / width) * 2 - 1) / lens[0], (1 - ((j + 0.5) / height) * 2) / lens[1], -1];
    const [x, y, z] = [0, 1, 2].map((k) => m[k] * ray[0] + m[k + 3] * ray[1] + m[k + 6] * ray[2]);
    const t = y < -1e-4 ? EYE / -y : 1e9;
    const c = t < 1e4 ? ground((n.x ?? 0) + x * t, (n.z ?? 0) - z * t, i, j) : [0.5, 0.12, 0.05];
    for (let k = 0; k < 3; k += 1) data[(j * width + i) * 4 + k] = shown(c[k]);
  }
  return { data, width, height };
}
const small = (p, w) => {
  const h = Math.round((w * p.height) / p.width);
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  const s = p.width / w;
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) for (let k = 0; k < 3; k += 1) {
    let sum = 0; let n = 0;
    for (let y = Math.floor(j * s); y < Math.min(p.height, (j + 1) * s); y += 1) for (let x = Math.floor(i * s); x < Math.min(p.width, (i + 1) * s); x += 1) { sum += linear(p.data[(y * p.width + x) * 4 + k] / 255); n += 1; }
    data[(j * w + i) * 4 + k] = shown(sum / n);
  }
  return { data, width: w, height: h };
};
// Seen from where the place was painted first, blades stand upright, so they are thin and high in the picture.
const upright = (side, far, i, j, away = far) => { const w = 2 + 26 / Math.max(1, away); const v = cell(Math.floor(i / w), Math.floor(j / (9 * w)), 5); return (isPath(side, far) ? [0.05, 0.014, 0.008] : [0.016, 0.014, 0.004]).map((c) => c * (0.5 + v)); };
const FIRST = { x: 0, z: 0, yaw: 0, pitch: 0, fov: 70 };
const MEADOW = { x: 1, z: 4, yaw: 40, pitch: -66, fov: 84 };
const PATH = { x: -1, z: 6.8, yaw: 10, pitch: -55, fov: 84 };

test('a spot of the ground is found in a picture that was painted from anywhere', () => {
  for (const n of [MEADOW, PATH, { ...PATH, yaw: 200, y: 0.4 }]) {
    const at = groundAt({ ...n, width: 90, height: 160 }, EYE);
    const [m, lens] = [turnOf(n), lensOf({ ...n, width: 90, height: 160 })];
    for (const [u, v] of [[0.5, 0.5], [0.2, 0.8], [0.93, 0.31]]) {
      const ray = [(u * 2 - 1) / lens[0], (1 - v * 2) / lens[1], -1];
      const [x, y, z] = [0, 1, 2].map((k) => m[k] * ray[0] + m[k + 3] * ray[1] + m[k + 6] * ray[2]);
      const t = (EYE + (n.y ?? 0)) / -y;
      const back = at(n.x + x * t, n.z - z * t);
      near(back[0], u, 1e-6); near(back[1], v, 1e-6);
    }
    assert.equal(at(n.x - 50 * Math.sin((n.yaw * Math.PI) / 180), n.z - 50 * Math.cos((n.yaw * Math.PI) / 180)), null, 'far behind the viewer');
  }
});

const place = painted({ ...FIRST, pitch: 0 }, 270, 480, upright);
const kinds = kindsIn(small(place, 135), 0.5 * 240);
const cut = (n, grass, reach = 0.15) => { const p = painted(n, 360, 640); const s = small(p, 180); return squareOf(p, { ...n, width: 360, height: 640 }, EYE, { data: leavesOf(s, horizonOf(n) * s.height, kinds), width: s.width, height: s.height }, grass, reach); };

test('grass and earth are told apart by the colours of the first painting, also where only one of them is seen', () => {
  assert.equal(kinds.two, true);
  const meadow = cut(MEADOW, true);
  const path = cut(PATH, false);
  assert.ok(meadow && path);
  assert.equal(cut(MEADOW, false), null, 'no earth in the meadow');
  near(meadow.hue, hueOf([0.016, 0.014]), 0.08); near(path.hue, hueOf([0.05, 0.014]), 0.08);
  assert.ok(meadow.metres >= 0.62 && meadow.points >= 128 && meadow.data.length === meadow.points ** 2 * 3);
  // What it holds is how much brighter or darker every point is than what is around it.
  let [sum, much] = [0, 0];
  for (let i = 0; i < meadow.data.length; i += 3) { sum += meadow.data[i]; much += Math.abs(meadow.data[i]); }
  near(sum / meadow.points ** 2, 0, 0.02); assert.ok(much / meadow.points ** 2 > 0.12, `only ${much / meadow.points ** 2}`);
});
test('who looks ahead has no ground from above', () => { assert.equal(cut({ ...MEADOW, pitch: -20 }, true), null); });
test('a painting that is only there for its own spot gives no ground to the others', () => { assert.equal(cut({ ...MEADOW, above: false }, true), null); });
test('a kind of ground gets the square of its own colour, or none', () => {
  const [grass, earth] = [{ hue: -0.2 }, { hue: -1.25 }];
  assert.equal(squareFor([0.016, 0.014, 0.004], [null, earth, grass]), grass);
  assert.equal(squareFor([0.05, 0.014, 0.008], [grass, earth, null]), earth);
  assert.equal(squareFor([0.05, 0.014, 0.008], [grass, null]), null, 'no grass on a path');
  assert.equal(squareFor([0.05, 0.014, 0.008], []), null);
});

test('the evening hill of the app: its meadow gets real grass and its road real earth, although both are almost equally dark there', () => {
  const folder = path.join(import.meta.dirname, '..', 'public', 'composite', 'places', 'evening-hill');
  const here = JSON.parse(fs.readFileSync(path.join(folder, 'place.json')));
  const read = (file, w, h) => { const r = spawnSync(FF, ['-v', 'error', '-i', path.join(folder, file), '-vf', `scale=${w}:${h}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 27 }); assert.equal(r.status, 0, String(r.stderr)); return { data: new Uint8ClampedArray(r.stdout), width: w, height: h }; };
  const { eye, horizon } = here.view;
  const evening = read(here.picture, 720, 1280);
  const rows = (y, many) => evening.data.subarray(y * 720 * 4, (y + many) * 720 * 4);
  const all = surroundings(smaller(rows, 720, 1280, 80, 142), null, coveredBy({ fov: 70, ...here.view }, [0, 0, 1, 1], 9 / 16), true);
  assert.ok(all.colours, 'only one kind of ground was found');
  const [earth, grass] = [...all.colours].sort((a, b) => hueOf(a) - hueOf(b));
  assert.ok(hueOf(grass) - hueOf(earth) > 0.4, `${hueOf(grass)} and ${hueOf(earth)}`);
  const two = kindsIn(small(evening, 135), horizon * 240);
  const squares = here.nearer.filter((n) => n.pitch <= -40).flatMap((n) => {
    const p = read(n.file, 512, 896); const s = small(p, 128); const of = { ...n, width: 512, height: 896 };
    return [true, false].map((green) => squareOf(p, of, eye, { data: leavesOf(s, horizonOf(of) * s.height, two), width: s.width, height: s.height }, green, 0.15));
  });
  assert.equal(squareFor(grass, squares)?.grass, true, 'the meadow');
  assert.equal(squareFor(earth, squares)?.grass, false, 'the road');
});

// How much everything runs in one direction: 0 is every direction alike, 1 is nothing but streaks.
function streaks({ data, width, height }, x0, y0, x1, y1) {
  let [a, b, all] = [0, 0, 0];
  const v = (x, y) => Math.log(4 + data[(y * width + x) * 4] + data[(y * width + x) * 4 + 1]);
  for (let y = Math.round(y0 * height) + 1; y < y1 * height - 1; y += 1) for (let x = Math.round(x0 * width) + 1; x < x1 * width - 1; x += 1) {
    const [gx, gy] = [v(x + 1, y) - v(x - 1, y), v(x, y + 1) - v(x, y - 1)];
    a += gx * gx - gy * gy; b += 2 * gx * gy; all += gx * gx + gy * gy;
  }
  return Math.hypot(a, b) / (all + 1e-9);
}
// How much of it are thin dark lines: darker than what is two points above and below (across), or two points to the left and right (upright).
function scratches({ data, width, height }, across, x0, y0, x1, y1) {
  let [thin, all] = [0, 0];
  const v = (x, y) => Math.log(4 + data[(y * width + x) * 4] + data[(y * width + x) * 4 + 1]);
  const [dx, dy] = across ? [0, 2] : [2, 0];
  for (let y = Math.round(y0 * height) + 2; y < y1 * height - 2; y += 1) for (let x = Math.round(x0 * width) + 2; x < x1 * width - 2; x += 1) { all += 1; thin += Math.min(v(x - dx, y - dy), v(x + dx, y + dy)) - v(x, y) > 0.25; }
  return thin / all;
}
const mean = ({ data, width, height }, x0, y0, x1, y1) => { const sum = [0, 0, 0]; for (let y = Math.round(y0 * height); y < y1 * height; y += 1) for (let x = Math.round(x0 * width); x < x1 * width; x += 1) for (let k = 0; k < 3; k += 1) sum[k] += linear(data[(y * width + x) * 4 + k] / 255); return sum; };

test('somebody who has walked on and looks down sees grass from above instead of streaks, and the path stays a path', { skip: BROWSER ? false : 'needs a browser without a window' }, async () => {
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const call = async (method, url, body, type = 'application/json') => (await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : JSON.stringify(body) })).json();
  const write = (file, p) => { assert.equal(spawnSync(FF, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${p.width}x${p.height}`, '-i', '-', '-frames:v', '1', file], { input: Buffer.from(p.data.buffer) }).status, 0); return file; };
  try {
    const zero = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
    const first = { data: new Uint8ClampedArray(720 * 1280 * 4).fill(255), width: 720, height: 1280 };
    for (let j = 0; j < 1280; j += 1) for (let i = 0; i < 720; i += 1) {
      const g = toGroundFrom(VIEW, zero, (i + 0.5) / 720, (j + 0.5) / 1280, 9 / 16);
      const c = g && g.far !== undefined && g.far < 900 ? upright(g.side, g.far, i, j) : [0.5, 0.12, 0.05];
      for (let k = 0; k < 3; k += 1) first.data[(j * 720 + i) * 4 + k] = shown(c[k]);
    }
    const { id: tray } = await call('POST', '/api/library/trays', {});
    await call('POST', `/api/library/trays/${tray}?name=meadow.png`, fs.readFileSync(write(path.join(dir, 'meadow.png'), first)), 'application/octet-stream');
    const background = (await call('PUT', `/api/library/trays/${tray}`, { type: 'place' })).added[0];
    const made = await call('POST', '/api/composites', { title: 'A meadow', uses: [], background, seconds: 4 });
    const project = getProject(made.id);
    const scene = project.scenes[0];
    // Looks at the meadow at one second, at the path at three, both far away from where the further ones were painted.
    const keys = [[0, 0, 0, 0, 0], [1, -2.6, 4.6, -70, -50], [2, -2.6, 4.6, -70, -50], [3, 3.2, 7.4, 75, -50], [4, 3.2, 7.4, 75, -50]].map(([t, x, z, yaw, pitch]) => ({ t, x, y: 0, z, yaw, pitch, roll: 0 }));
    scene.composite = cleanScene({ ...scene.composite, seconds: 4, view: VIEW, camera: { kind: 'own', keys } });
    const media = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', project.id, 'media');
    fs.mkdirSync(media, { recursive: true });
    const nearer = [MEADOW, PATH].map((n, i) => { const size = { width: 540, height: 960 }; write(path.join(media, `nearer-${i}.png`), painted(n, size.width, size.height)); return { ...n, y: 0, ...size, file: `nearer-${i}.png`, of: viewKey(scene.composite) }; });
    const draw = async (name, at) => {
      const file = path.join(dir, `${name}.png`);
      await stillAt(project, at, file, { width: 270, height: 480, sceneId: scene.id, only: 'place' });
      return { data: spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 }).stdout, width: 270, height: 480 };
    };
    const without = { start: await draw('without-0', 0), meadow: await draw('without-1', 1.5), path: await draw('without-3', 3.5) };
    scene.composite = cleanScene({ ...scene.composite, background: { ...scene.composite.background, nearer } });
    const along = { start: await draw('along-0', 0), meadow: await draw('along-1', 1.5), path: await draw('along-3', 3.5) };
    assert.ok(Buffer.compare(without.start.data, along.start.data) === 0, 'the first moment is the painting itself, to the last point');
    const part = [0.1, 0.4, 0.9, 0.95];
    const [was, is] = [without, along].map((x) => streaks(x.meadow, ...part));
    assert.ok(was > 0.45 && is < 0.3, `streaks ${was.toFixed(2)} before, ${is.toFixed(2)} now`);
    const [grass, earth] = [mean(along.meadow, ...part), mean(along.path, ...part)].map(hueOf);
    near(grass, hueOf([0.016, 0.014]), 0.25, 'grass'); near(earth, hueOf([0.05, 0.014]), 0.3, 'earth');
    // As dark as it was: only the streaks are gone.
    for (const k of ['meadow', 'path']) { const [a, b] = [without[k], along[k]].map((x) => mean(x, ...part)[0]); assert.ok(b / a > 0.7 && b / a < 1.4, `${k} is ${(b / a).toFixed(2)} times as light`); }
    // A further painting can have seen that spot from afar as well, by somebody who looked ahead. Then its blades are streaks there too, and go in the same way.
    const AHEAD = { x: 0.69, z: 3.4, yaw: -70, pitch: -10, fov: 84 };
    write(path.join(media, 'nearer-ahead.png'), painted(AHEAD, 540, 960, (side, far, i, j) => upright(side, far, i, j, Math.hypot(side - AHEAD.x, far - AHEAD.z))));
    const ahead = { ...AHEAD, y: 0, width: 540, height: 960, file: 'nearer-ahead.png', of: viewKey(scene.composite) };
    const look = async (name, list) => { scene.composite = cleanScene({ ...scene.composite, background: { ...scene.composite.background, nearer: list } }); return draw(name, 1.5); };
    const [alone, both] = [await look('ahead-alone', [ahead]), await look('ahead', [ahead, ...nearer])];
    const [had, has] = [alone, both].map((x) => streaks(x, ...part));
    assert.ok(had > 0.45 && has < 0.3, `streaks of the further painting: ${had.toFixed(2)} alone, ${has.toFixed(2)} with one from above`);
    near(hueOf(mean(both, ...part)), hueOf([0.016, 0.014]), 0.25, 'grass in the further painting');
    const lighter = mean(both, ...part)[0] / mean(alone, ...part)[0]; assert.ok(lighter > 0.7 && lighter < 1.4, `${lighter.toFixed(2)} times as light`);
  } finally { server.close(); server.closeAllConnections?.(); }
});

// Somebody who has got out of the car looks ahead over the meadow, and the soft grass at their left was full of thin dark lines across. Blades are seen from the side
// there, but in the piece from above they lie.
test('somebody who looks ahead over the meadow of the evening hill sees blades and no scratches', { skip: BROWSER ? false : 'needs a browser without a window' }, async () => {
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  try {
    const { id } = await createComposite({ title: 'A meadow ahead', background: { place: 'evening-hill' }, uses: [] });
    const project = getProject(id);
    const scene = project.scenes[0];
    const there = { x: 0.11, y: 0.01, z: 1.03, yaw: -3.3, pitch: 7.2, roll: 0 };
    scene.composite = cleanScene({ ...scene.composite, seconds: 4, background: { ...scene.composite.background, wind: 0 }, camera: { kind: 'own', keys: [{ t: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }, { t: 1.5, ...there }, { t: 4, ...there }] } });
    const file = path.join(dir, 'ahead.png');
    await stillAt(project, 3, file, { width: 1080, height: 1920, sceneId: scene.id, only: 'place' });
    const p = { data: spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 }).stdout, width: 1080, height: 1920 };
    const [across, up] = [true, false].map((x) => scratches(p, x, 0, 0.77, 0.28, 0.99));
    assert.ok(across < 0.032 && across < 0.45 * up, `thin dark lines across ${across.toFixed(3)}, upright ${up.toFixed(3)}`); // 0.057 and 0.089 with scratches, 0.019 and 0.063 without
    assert.ok(up > 0.04, `and its blades are still there: ${up.toFixed(3)}`);
  } finally { server.close(); server.closeAllConnections?.(); }
});
