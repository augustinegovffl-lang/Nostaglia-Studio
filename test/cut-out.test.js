// Pictures and films that still have their background: whoever is in them is cut out, and the file itself is never touched. Everything here is
// a plain shape that this test draws itself, so it is known at every point what belongs to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';

const dir = sandbox();
process.env.NOSTALGIA_LOCAL_DIR = path.join(dir, 'local');
const { narratorPython } = await import('../src/local.js');
const { createServer } = await import('../server.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
const eyes = spawnSync('python3', ['-c', 'import cv2, numpy, sys; print(sys.executable)'], { encoding: 'utf8' });
const skip = eyes.status === 0 ? false : 'needs a Python with OpenCV';

async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const at = (name) => path.join(dir, name);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

// A round top with a white eye on a post, both with a dark line around them, and a handle at the side with a gap between it and the post.
const [W, H] = [360, 480];
const LINE = 5;
const parts = {
  top: (x, y) => 78 - Math.hypot(x - 170, y - 130), post: (x, y) => Math.min(48 - Math.abs(x - 170), 105 - Math.abs(y - 315)),
  handle: (x, y) => (x > 214 ? 14 - Math.abs(Math.hypot(x - 216, y - 300) - 52) : -99), eye: (x, y) => 17 - Math.hypot(x - 140, y - 115), black: (x, y) => 6 - Math.hypot(x - 143, y - 117),
};
const COLOURS = { top: [225, 160, 90], post: [40, 90, 170], handle: [225, 160, 90], eye: [255, 255, 255], black: [16, 18, 20] };
const much = (inside) => Math.min(1, Math.max(0, inside + 0.5)); // how much of a point is covered
const covered = (x, y) => much(Math.max(parts.top(x, y), parts.post(x, y), parts.handle(x, y)) + LINE);
const inGap = (x, y) => x > 226 && Math.hypot(x - 216, y - 300) < 28;
// The shape on a background. behind(x, y): its colour there. shift: how far it has moved.
function drawn(behind, shift = 0) {
  const out = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const u = x - shift;
    let colour = behind(x, y);
    const lay = (part, c) => { colour = colour.map((v, i) => v + (c[i] - v) * part); };
    lay(covered(u, y), COLOURS.black);
    for (const key of ['handle', 'post', 'top', 'eye', 'black']) lay(much(parts[key](u, y)), COLOURS[key]);
    out.set(colour.map(Math.round), (y * W + x) * 3);
  }
  return out;
}
const save = (name, frames, args = []) => { const r = spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', '12', '-i', '-', ...args, at(name)], { input: Buffer.concat(frames) }); assert.equal(r.status, 0, String(r.stderr)); return at(name); };
const read = (file, frame = 0) => spawnSync(FF, ['-v', 'error', '-i', file, '-vf', `select=eq(n\\,${frame})`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 }).stdout;
const WHITE = () => [255, 255, 255];
const HILL = (x, y) => (y < 260 ? [190 - y * 0.2, 60 + y * 0.12, 60] : [34 + ((x * 7 + y * 13) % 11) * 2, 30 + ((x * 5 + y * 3) % 7) * 2, 20]); // a red sky above dark ground

async function bring(file, type = 'character') {
  const { body: { id } } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${id}?name=${encodeURIComponent(path.basename(file))}`, fs.readFileSync(file), 'application/octet-stream');
  const { body } = await call('PUT', `/api/library/trays/${id}`, { type });
  return { profile: body.added[0].profile, id: body.added[0].asset, asset: body.profiles[0].assets[0] };
}
const cut = async ({ profile, id }, wish = {}) => { const { status, body } = await call('POST', `/api/library/${profile}/files/${id}/cut`, wish); return { status, help: body.help, error: body.error, asset: body.assets?.find((a) => a.id === id) }; };
const paint = async ({ profile, id }, what, lines, wide) => {
  const mask = Buffer.alloc(W * H);
  for (const line of lines) for (const [i, [x1, y1]] of line.entries()) {
    const [x0, y0] = line[Math.max(0, i - 1)];
    const long = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      const t = Math.min(1, Math.max(0, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / long ** 2));
      if (Math.hypot(x - x0 - t * (x1 - x0), y - y0 - t * (y1 - y0)) < wide / 2) mask[y * W + x] = 255;
    }
  }
  const png = spawnSync(FF, ['-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${W}x${H}`, '-i', '-', '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', '-'], { input: mask }).stdout;
  const { status, body } = await call('POST', `/api/library/${profile}/files/${id}/cut?marks=${what}`, png, 'image/png');
  return { status, error: body.error, asset: body.assets?.find((a) => a.id === id) };
};
const shown = async (asset) => { const file = at(`shown-${Date.now()}-${Math.random()}.png`); fs.writeFileSync(file, Buffer.from(await (await fetch(base + (asset.urls.shown ?? asset.urls.original))).arrayBuffer())); return read(file); };
// How many points are wrong, against the size of the shape: solid where nothing is, or gone where something is. gap: it doesn't count.
function wrong(pixels, { gap = false, shift = 0 } = {}) {
  let [bad, size] = [0, 0];
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    if (gap && x - shift > 214 && Math.hypot(x - shift - 216, y - 300) < 40) continue;
    const should = covered(x - shift, y);
    size += should;
    if (Math.abs(pixels[(y * W + x) * 4 + 3] / 255 - should) > 0.4) bad += 1;
  }
  return bad / size;
}

test('without the part that can do it, it says so and the file stays as it is', async () => {
  const one = await bring(save('early.png', [drawn(WHITE)]));
  const { status, error } = await cut(one);
  assert.equal(status, 409);
  assert.match(error, /Run the line that installs the app once more/);
});

test('a drawing on white: the outline is exact, eyes stay, and a gap goes when somebody clicks on it', { skip }, async () => {
  fs.mkdirSync(path.dirname(narratorPython()), { recursive: true });
  fs.writeFileSync(narratorPython(), `#!/bin/sh\nexec '${eyes.stdout.trim()}' "$@"\n`, { mode: 0o755 });
  for (const [name, args] of [['white.png', []], ['white.jpg', ['-q:v', '4']]]) {
    const file = save(name, [drawn(WHITE)], args);
    const one = await bring(file);
    assert.equal(one.asset.alpha, false);
    const first = await cut(one);
    assert.equal(first.status, 200, first.error);
    assert.equal(first.asset.cut.way, 'plain');
    assert.equal(first.asset.alpha, true);
    let pixels = await shown(first.asset);
    assert.ok(wrong(pixels, { gap: true }) < 0.003, `${name}: ${wrong(pixels, { gap: true })} are wrong`);
    // Both the eye and the gap are white. The app can't know which is which, so it asks.
    assert.equal(first.asset.cut.holes.length, 2);
    const gap = first.asset.cut.holes.find((h) => inGap(h.x * W, h.y * H));
    const second = await cut(one, { taken: [[gap.x, gap.y]] });
    pixels = await shown(second.asset);
    assert.ok(wrong(pixels) < 0.003, `${name}: ${wrong(pixels)} are wrong`);
    assert.equal(second.asset.cut.holes.length, 1);
    // Along the outline no white is left: every point that is half there has the dark colour of the line.
    let pale = 0;
    let half = 0;
    for (let i = 0; i < W * H; i += 1) { const a = pixels[i * 4 + 3]; if (a > 40 && a < 215) { half += 1; if (pixels[i * 4] > 120 && pixels[i * 4 + 2] > 120) pale += 1; } }
    assert.ok(half > 200 && pale / half < 0.03, `${pale} of ${half} are pale`);
    // Where it stands is found again, and the file is what it was.
    assert.ok(Math.abs(second.asset.foot.y * H - 425) < 3, `it stands at ${second.asset.foot.y * H}`);
    assert.equal(sha(Buffer.from(await (await fetch(base + second.asset.urls.original)).arrayBuffer())), sha(fs.readFileSync(file)));
    assert.deepEqual((await call('GET', `/api/library/${one.profile}/files/${one.id}/check`)).body.same, true);
  }
});

test('a drawing on plain grey: the gap goes by itself, and small white places such as eyes stay', { skip }, async () => {
  const pixels = drawn(() => [217, 217, 217]);
  // A white button of a few points on the post, with a dark line around it. It is close to the grey, but it isn't the background.
  for (let y = 270; y < 300; y += 1) for (let x = 145; x < 175; x += 1) {
    const r = Math.hypot(x - 160, y - 285);
    if (r < 9) pixels.set(r < 6 ? [250, 250, 250] : COLOURS.black, (y * W + x) * 3);
  }
  for (const [name, args] of [['grey.png', []], ['grey.jpg', ['-q:v', '3']]]) {
    const { asset, error } = await cut(await bring(save(name, [pixels], args)));
    assert.equal(asset?.cut?.way, 'plain', error);
    const got = await shown(asset);
    assert.ok(wrong(got) < 0.004, `${name}: ${wrong(got)} are wrong`);
    for (const [x, y, what] of [[160, 285, 'the button'], [130, 110, 'the white of the eye']]) assert.equal(got[(y * W + x) * 4 + 3], 255, `${name}: ${what} is see-through`);
    assert.deepEqual(asset.cut.holes, []);
  }
});

// A can on white with a white label, and a handle: a bar on two posts with a gap below it. wide: how wide the handle is, in parts of the can.
const canAt = (wide) => (x, y) => {
  const [cx, half] = [180, 80];
  const bar = half * wide;
  const body = Math.abs(x - cx) < half && y > 150 && y < 420;
  const handle = Math.abs(x - cx) < bar && y > 70 && y < 151 && !(Math.abs(x - cx) < bar - 18 && y > 90);
  const label = Math.abs(x - cx) < 45 && y > 230 && y < 330;
  return (body || handle) && !label ? [170, 30, 34] : [255, 255, 255];
};
test('the gap under a handle goes by itself, a white label stays, and nobody loses an eye by that', { skip }, async () => {
  const plain = (at) => { const out = Buffer.alloc(W * H * 3); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) out.set(at(x + 0.5, y + 0.5), (y * W + x) * 3); return out; };
  const solid = (pixels, x, y) => pixels[(y * W + x) * 4 + 3];
  const file = save('can.png', [plain(canAt(0.6))]);
  const can = await cut(await bring(file, 'prop'));
  let pixels = await shown(can.asset);
  assert.deepEqual([solid(pixels, 180, 120), solid(pixels, 180, 280), solid(pixels, 180, 80), solid(pixels, 120, 400)], [0, 255, 255, 255], 'the gap, the label, the handle and the can');
  assert.equal(can.asset.cut.holes.length, 1, 'the label is named, in case it is a gap after all');
  // The same picture could be somebody with a white eye up there. That is never taken away without being asked.
  const figure = await cut(await bring(file));
  assert.equal(solid(await shown(figure.asset), 180, 120), 255);
  assert.equal(figure.asset.cut.holes.length, 2);
  // A white field that goes on as wide as the can is no handle for sure, so it stays, and is named.
  const jar = await cut(await bring(save('jar.png', [plain(canAt(1))]), 'prop'));
  assert.equal(solid(await shown(jar.asset), 180, 120), 255);
  assert.equal(jar.asset.cut.holes.length, 2);
});

test('every step can be taken back, and the whole picture can come back', { skip }, async () => {
  const one = await bring(save('steps.png', [drawn(WHITE)]));
  const first = (await cut(one)).asset;
  const gap = first.cut.holes.find((h) => inGap(h.x * W, h.y * H));
  const second = (await cut(one, { taken: [[gap.x, gap.y]] })).asset;
  assert.notEqual(second.cut.file, first.cut.file);
  const again = (await cut(one, { back: true })).asset;
  assert.equal(again.cut.file, first.cut.file);
  const whole = (await cut(one, { whole: true })).asset;
  assert.equal(whole.cut, undefined);
  assert.equal(whole.alpha, false);
  assert.equal(whole.urls.shown, undefined);
  assert.equal((await cut(one, { back: true })).asset.cut.file, first.cut.file);
});

test('painted squares that stand for transparency, soft light and a green screen count as one colour', { skip }, async () => {
  const grounds = {
    'squares.jpg': (x, y) => ((Math.floor(x / 9) + Math.floor(y / 9)) % 2 ? [204, 204, 204] : [255, 255, 255]),
    'light.jpg': (x, y) => [215 - y * 0.12, 210 - y * 0.12, 200 - y * 0.12 + x * 0.05],
    'green.jpg': () => [35, 185, 45],
  };
  await Promise.all(Object.entries(grounds).map(async ([name, behind]) => {
    const one = await bring(save(name, [drawn(behind)], ['-q:v', '3']));
    const { asset, status, error } = await cut(one);
    assert.equal(status, 200, error);
    assert.equal(asset.cut.way, 'plain');
    // Nobody has green in their eyes, so there the gap goes by itself.
    const share = wrong(await shown(asset), { gap: name !== 'green.jpg' });
    assert.ok(share < 0.005, `${name}: ${share} are wrong`);
  }));
});

test('in front of a hill somebody paints one rough line, and the dark outline and the eye come along', { skip }, async () => {
  const one = await bring(save('hill.jpg', [drawn(HILL)], ['-q:v', '2']));
  const first = await cut(one);
  assert.equal(first.help, true, 'the app can\'t tell by itself what belongs to it');
  assert.equal(first.asset.cut, undefined);
  const { asset, status, error } = await paint(one, 'keep', [[[170, 80], [170, 200], [170, 390]], [[216, 248], [262, 275], [262, 325], [216, 352]]], 22);
  assert.equal(status, 200, error);
  assert.equal(asset.cut.way, 'marks');
  const pixels = await shown(asset);
  assert.ok(wrong(pixels) < 0.01, `${wrong(pixels)} are wrong`);
  assert.equal(pixels[(115 * W + 132) * 4 + 3], 255, 'the white of the eye is there');
  assert.ok(pixels[(300 * W + 232) * 4 + 3] < 20, 'the hill between the handle and the post is gone');
  // A part of it is taken away with the other brush. Everything else stays to the point.
  const less = (await paint(one, 'away', [[[170, 60], [170, 190]]], 60)).asset;
  const after = await shown(less);
  assert.ok(after[(90 * W + 170) * 4 + 3] < 20, 'the top is gone');
  for (const [x, y] of [[170, 380], [140, 400], [265, 300]]) assert.deepEqual([...after.subarray((y * W + x) * 4, (y * W + x) * 4 + 4)], [...pixels.subarray((y * W + x) * 4, (y * W + x) * 4 + 4)]);
});

test('something without a dark line around it gets none, also in dark grass', { skip }, async () => {
  // A plank without any outline. Dark spots of the grass beside it could be taken for one.
  const inside = (x, y) => Math.min(30 - Math.abs(x - 180), 170 - Math.abs(y - 270));
  const grass = (x, y) => { const n = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1; return [20 + 60 * n * n, 24 + 50 * n * n, 14 + 20 * n * n]; };
  const pixels = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const k = much(inside(x, y)); pixels.set(grass(x, y).map((v, i) => Math.round(v + ([118, 74, 52][i] + (x % 7) * 2 - v) * k)), (y * W + x) * 3); }
  const one = await bring(save('plank.png', [pixels]), 'prop');
  const { asset, error } = await paint(one, 'keep', [[[180, 130], [180, 410]]], 26);
  assert.ok(asset?.cut, error);
  const got = await shown(asset);
  let [bad, size] = [0, 0];
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { size += much(inside(x, y)); if (Math.abs(got[(y * W + x) * 4 + 3] / 255 - much(inside(x, y))) > 0.6) bad += 1; }
  assert.ok(bad / size < 0.05, `${(100 * bad) / size} % wrong`);
});

test('what the Mac finds by itself is used when the background is not plain', { skip }, async () => {
  // This stands for the small program of the Mac: it gets an upright picture and writes a mask.
  const program = at('finder');
  const mask = Buffer.alloc(W * H);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) mask[y * W + x] = inGap(x, y) ? 0 : 255 * covered(x, y);
  fs.writeFileSync(at('mask.pgm'), Buffer.concat([Buffer.from(`P5\n${W} ${H}\n255\n`), mask]));
  fs.writeFileSync(program, `#!/bin/sh\ncase "$1" in *.png) cp '${at('mask.pgm')}' "$2" ;; *) exit 1 ;; esac\n`, { mode: 0o755 });
  const code = `process.env.NOSTALGIA_FINDER = ${JSON.stringify(program)}; const { cutPicture } = await import(${JSON.stringify(new URL('../src/cut-out.js', import.meta.url).href)}); console.log(JSON.stringify(await cutPicture(${JSON.stringify(save('hill-2.jpg', [drawn(HILL)], ['-q:v', '2']))}, ${JSON.stringify(dir)})));`;
  const done = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', env: process.env });
  assert.equal(done.status, 0, done.stderr);
  const said = JSON.parse(done.stdout.trim().split('\n').pop());
  assert.equal(said.way, 'subject');
  assert.ok(wrong(read(at(said.file))) < 0.01);
  assert.deepEqual(fs.readdirSync(dir).filter((f) => /-in\.png$|^found-/.test(f)), [], 'nothing is left lying around');
});

test('a film in front of a green wall becomes one with transparency, picture by picture', { skip }, async () => {
  const shifts = [0, 6, 14, 24, 33, 38];
  const file = save('film.mp4', shifts.map((s) => drawn(() => [35, 185, 45], s)), ['-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p']);
  const one = await bring(file);
  assert.equal(one.asset.alpha, false);
  const { asset, status, error } = await cut(one);
  assert.equal(status, 200, error);
  assert.equal(asset.alpha, true);
  assert.equal(asset.frames, shifts.length);
  assert.ok(Math.abs(asset.seconds - shifts.length / 12) < 0.02, `${asset.seconds} s`);
  const list = await (await fetch(base + asset.urls.list)).json();
  const all = Buffer.from(await (await fetch(base + asset.urls.frames)).arrayBuffer());
  const [bx, by, bw, bh] = asset.made.box;
  for (const [n, shift] of shifts.entries()) {
    const [from, bytes] = list.frames[n];
    fs.writeFileSync(at('frame.png'), all.subarray(from, from + bytes));
    const small = read(at('frame.png'));
    const full = Buffer.alloc(W * H * 4);
    for (let y = 0; y < bh; y += 1) small.copy(full, ((by + y) * W + bx) * 4, y * bw * 4, (y + 1) * bw * 4);
    assert.ok(wrong(full, { shift }) < 0.005, `picture ${n}: ${wrong(full, { shift })} are wrong`);
  }
  // Without one plain colour behind it a film can't be cut out, and the app says so.
  const hill = await bring(save('film-2.mp4', shifts.map((s) => drawn(HILL, s)), ['-c:v', 'libx264', '-pix_fmt', 'yuv420p']));
  const no = await cut(hill);
  assert.equal(no.status, 400);
  assert.match(no.error, /not plain/);
});

test('a video keeps its own copy, and is told when the file was cut out later', { skip }, async () => {
  const one = await bring(save('later.png', [drawn(WHITE)]));
  const { body: video } = await call('POST', '/api/composites', { title: 'Later', uses: [{ profile: one.profile, asset: one.id }], background: { colour: '#445566' } });
  assert.equal(video.kit[one.id].alpha, false);
  await cut(one);
  const seen = (await call('GET', `/api/projects/${video.id}`)).body;
  assert.equal(seen.kit[one.id].alpha, false, 'nothing in the video has changed');
  assert.equal(seen.kit[one.id].newer, true);
  const { body: fresh } = await call('POST', `/api/projects/${video.id}/composite/fresh`, { scene: video.scenes[0].id, asset: one.id });
  assert.equal(fresh.kit[one.id].alpha, true);
  assert.equal(fresh.kit[one.id].newer, undefined);
});

test('a picture that a phone has kept lying on its side stands upright', async () => {
  const jpeg = fs.readFileSync(save('side.jpg', [drawn(WHITE)], ['-q:v', '3']));
  const word = (n, size) => { const b = Buffer.alloc(size); b.writeUIntBE(n, 0, size); return b; };
  const tiff = Buffer.concat([Buffer.from('MM\0*', 'latin1'), word(8, 4), word(1, 2), word(0x0112, 2), word(3, 2), word(1, 4), word(6, 2), word(0, 2), word(0, 4)]);
  const exif = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  fs.writeFileSync(at('turned.jpg'), Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1]), word(exif.length + 2, 2), exif, jpeg.subarray(2)]));
  const { asset } = await bring(at('turned.jpg'), 'place');
  assert.deepEqual([asset.width, asset.height], [H, W]);
  assert.match(asset.urls.shown, /upright\.jpg$/);
});
