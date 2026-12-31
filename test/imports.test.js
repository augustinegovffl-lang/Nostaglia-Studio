// Files that somebody made elsewhere: how they are read, kept as they came, and changed without losing anything. All of the pictures here are
// plain shapes that this test draws itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';

const dir = sandbox();
const { createServer } = await import('../server.js');
const { formatOf, groupFiles, measureAlpha } = await import('../src/imports.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());
const FF = process.env.FFMPEG_PATH || 'ffmpeg';

async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const ffmpeg = (...args) => { const r = spawnSync(FF, ['-y', '-v', 'error', ...args]); assert.equal(r.status, 0, String(r.stderr)); };
const at = (name) => path.join(dir, name);
const raw = (args, input) => spawnSync(FF, ['-v', 'error', ...args, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { input, maxBuffer: 1e9 }).stdout;

// A post with a ball on top that leans over and back: 8 pictures, each 100 x 140, with see-through surroundings.
const [W, H, N] = [100, 140, 8];
function drawn(i) {
  const pixels = Buffer.alloc(W * H * 4);
  const lean = Math.sin((i / N) * 2 * Math.PI) * 16;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const up = (120 - y) / 90; // the post stands on row 120 and is 90 high
    const post = up >= 0 && up <= 1 && Math.abs(x - 50 - lean * up) < 6;
    const ball = (x - 50 - lean) ** 2 + (y - 26) ** 2 < 14 ** 2;
    if (post || ball) pixels.set(ball ? [230, 120, 40, 255] : [70, 80, 160, 255], (y * W + x) * 4);
  }
  return pixels;
}
const frames = Array.from({ length: N }, (_, i) => {
  const file = at(`post_${String(i + 1).padStart(2, '0')}.png`);
  const r = spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '-', '-frames:v', '1', file], { input: drawn(i) });
  assert.equal(r.status, 0, String(r.stderr));
  return file;
});
ffmpeg('-framerate', '8', '-i', at('post_%02d.png'), '-vf', 'format=rgba,tile=4x2:color=black@0', '-frames:v', '1', at('post-sheet.png'));
ffmpeg('-framerate', '8', '-i', at('post_%02d.png'), '-c:v', 'qtrle', at('post.mov'));
ffmpeg('-framerate', '8', '-i', at('post_%02d.png'), '-f', 'apng', '-plays', '0', at('post-moving.png'));
ffmpeg('-f', 'lavfi', '-i', 'color=white:s=64x64', '-frames:v', '1', at('plain.jpg'));

async function bring(files, more = {}, names = files.map((f) => path.basename(f))) {
  const { body: { id } } = await call('POST', '/api/library/trays', {});
  for (const [i, file] of files.entries()) assert.equal((await call('POST', `/api/library/trays/${id}?name=${encodeURIComponent(names[i])}`, fs.readFileSync(file), 'application/octet-stream')).status, 201);
  return call('PUT', `/api/library/trays/${id}`, more);
}
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
// Every picture of a working copy, as raw bytes, with the box that it was cut to.
async function pictures(asset) {
  const list = await (await fetch(base + asset.urls.list)).json();
  const all = [];
  for (const [from, bytes] of list.frames) {
    const res = await fetch(base + asset.urls.frames, { headers: { range: `bytes=${from}-${from + bytes - 1}` } });
    assert.equal(res.status, 206);
    all.push(raw(['-f', 'png_pipe', '-i', '-'], Buffer.from(await res.arrayBuffer())));
  }
  return { list, all };
}
// The same part of what was drawn.
const cut = (i, [x, y, w, h]) => { const whole = drawn(i); const out = Buffer.alloc(w * h * 4); for (let r = 0; r < h; r += 1) whole.copy(out, r * w * 4, ((y + r) * W + x) * 4, ((y + r) * W + x + w) * 4); return out; };

test('the bytes say what a file is, whatever it is called', () => {
  assert.deepEqual(formatOf(frames[0]), { format: 'png' });
  assert.deepEqual(formatOf(at('post-moving.png')), { format: 'png', moves: true });
  assert.equal(formatOf(at('post.mov')).format, 'film');
  assert.equal(formatOf(at('plain.jpg')).format, 'jpeg');
  fs.writeFileSync(at('figure.fbx'), 'Kaydara FBX Binary  \0');
  assert.equal(formatOf(at('figure.fbx')).format, 'fbx');
});

test('where something stands is measured, and a speck of dust below it does not count', () => {
  const alpha = new Uint8Array(100 * 100);
  for (let y = 20; y < 80; y += 1) for (let x = 40; x < 60; x += 1) alpha[y * 100 + x] = 255;
  alpha[95 * 100 + 5] = 255;
  const { box, foot, clear } = measureAlpha(alpha, 100, 100);
  assert.deepEqual(foot, { x: 0.5, y: 0.8, from: 0.4, to: 0.6 });
  assert.equal(box[1], 0.2);
  assert.ok(clear > 0.87 && clear < 0.89);
});

let post;
test('one press brings a transparent picture into the library, and the original stays byte for byte', async () => {
  const { status, body } = await bring([frames[0]], { type: 'prop' }, ['My wooden post.png']);
  assert.equal(status, 200, body.error);
  [post] = body.profiles;
  assert.equal(post.name, 'My wooden post');
  assert.equal(post.type, 'prop');
  const [asset] = post.assets;
  assert.equal(asset.kind, 'picture');
  assert.equal(asset.alpha, true);
  assert.equal(asset.original[0].name, 'My wooden post.png');
  const kept = Buffer.from(await (await fetch(base + asset.urls.original)).arrayBuffer());
  assert.equal(sha(kept), sha(fs.readFileSync(frames[0])));
  assert.equal(asset.original[0].sha256, sha(kept));
  assert.equal((await fetch(base + asset.thumbUrl)).status, 200);
  assert.ok(Math.abs(asset.foot.y - 121 / 140) < 0.01, `stands at ${asset.foot.y}`);
  // The same file once more is not taken twice.
  const again = await bring([frames[0]], { profile: post.id });
  assert.equal(again.status, 400);
  assert.match(again.body.error, /there already/);
});

test('pictures with numbers become one movement, and every point stays as it was drawn', async () => {
  const { status, body } = await bring([...frames].reverse(), { type: 'prop' });
  assert.equal(status, 200, body.error);
  const [asset] = body.profiles[0].assets;
  assert.deepEqual([asset.kind, asset.frames, asset.original.length, asset.loop], ['sequence', N, N, 'again']);
  const { list, all } = await pictures(asset);
  all.forEach((bytes, i) => assert.ok(bytes.equals(cut(i, list.box)), `picture ${i + 1} was changed`));
});

test('a sprite sheet is recognised, cut without changing a point, and can be corrected', async () => {
  const { body } = await bring([at('post-sheet.png')], { type: 'prop' });
  let [profile] = body.profiles;
  let [asset] = profile.assets;
  assert.deepEqual([asset.kind, asset.guessed, asset.frames], ['sheet', true, N]);
  assert.deepEqual(asset.grid, { columns: 4, rows: 2, count: N });
  const { list, all } = await pictures(asset);
  all.forEach((bytes, i) => assert.ok(bytes.equals(cut(i, list.box)), `picture ${i + 1} was changed`));
  // Somebody knows better: it is one picture. And then it is a sheet with fewer pictures after all.
  const change = async (wish) => { const r = await call('PUT', `/api/library/${profile.id}/files/${asset.id}`, wish); assert.equal(r.status, 200, r.body.error); profile = r.body; [asset] = profile.assets; };
  const before = asset.made.file;
  await change({ kind: 'picture' });
  assert.equal(asset.made, undefined);
  assert.equal(asset.guessed, undefined);
  assert.equal(fs.existsSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'library', profile.id, 'files', asset.id, before)), false, 'the old working copy goes');
  await change({ kind: 'sheet', grid: { columns: 4, rows: 2, count: 6 } });
  assert.equal(asset.frames, 6);
  await change({ fps: 24, loop: 'back' });
  assert.equal(asset.loop, 'back');
  assert.equal(asset.seconds, 0.25);
  assert.equal((await call('GET', `/api/library/${profile.id}/files/${asset.id}/check`)).body.same, true);
});

test('moving pictures with transparency keep their pictures and their times', async () => {
  for (const file of ['post.mov', 'post-moving.png']) {
    const { status, body } = await bring([at(file)], { type: 'prop' });
    assert.equal(status, 200, body.error);
    const [asset] = body.profiles[0].assets;
    assert.deepEqual([asset.kind, asset.alpha, asset.frames, asset.seconds], ['clip', true, N, 1], file);
    const { list, all } = await pictures(asset);
    all.forEach((bytes, i) => assert.ok(bytes.equals(cut(i, list.box)), `${file}: picture ${i + 1} was changed`));
  }
});

test('where it touches the ground, how tall it is and its name can be said', async () => {
  const [{ id }] = post.assets;
  const foot = { x: 0.4, y: 0.9, from: 0.3, to: 0.5 };
  let { body } = await call('PUT', `/api/library/${post.id}/files/${id}`, { foot, name: 'Standing' });
  assert.deepEqual(body.assets[0].foot, foot);
  assert.equal(body.assets[0].name, 'Standing');
  body = (await call('PUT', `/api/library/${post.id}/files/${id}`, { foot: null })).body;
  assert.ok(Math.abs(body.assets[0].foot.y - 121 / 140) < 0.01, 'measured again');
  assert.equal(body.tall, 0.4, 'an object is usually small');
  assert.equal((await call('PUT', `/api/library/${post.id}`, { tall: 1.25 })).body.tall, 1.25);
});

test('nothing is thrown away by one press', async () => {
  const [{ id }] = post.assets;
  const original = path.join(process.env.NOSTALGIA_DATA_DIR, 'library', post.id, 'files', id, post.assets[0].original[0].file);
  assert.equal((await call('DELETE', `/api/library/${post.id}/files/${id}?for=good`)).status, 400, 'it has to be put aside first');
  assert.ok((await call('DELETE', `/api/library/${post.id}/files/${id}`)).body.assets[0].away);
  assert.ok(fs.existsSync(original));
  assert.equal((await call('POST', `/api/library/${post.id}/files/${id}/back`, {})).body.assets[0].away, undefined);
  // And the same for all of it.
  assert.equal((await call('DELETE', `/api/library/${post.id}`, {})).status, 200);
  assert.ok(!(await call('GET', '/api/library')).body.some((p) => p.id === post.id));
  assert.deepEqual((await call('GET', '/api/library/aside')).body, [{ id: post.id, type: 'prop', name: 'My wooden post', count: 1 }]);
  const { body } = await call('POST', `/api/library/aside/${post.id}`, {});
  assert.equal(body.name, 'My wooden post');
  assert.equal(sha(fs.readFileSync(original)), post.assets[0].original[0].sha256);
  // What is put away for good is gone.
  await call('DELETE', `/api/library/${post.id}/files/${id}`);
  assert.deepEqual((await call('DELETE', `/api/library/${post.id}/files/${id}?for=good`)).body.assets, []);
  assert.equal(fs.existsSync(original), false);
});

test('files that belong together are put together, and what can\'t be used says why', async () => {
  fs.writeFileSync(at('figure.gltf'), JSON.stringify({ asset: { version: '2.0' }, nodes: [], buffers: [{ uri: 'figure%20parts.bin' }] }));
  const lay = (names) => names.map((name) => ({ name, file: at(name) }));
  assert.throws(() => groupFiles(lay(['figure.gltf'])), /figure parts\.bin/);
  fs.writeFileSync(at('figure parts.bin'), 'x');
  assert.deepEqual(groupFiles(lay(['figure.gltf', 'figure parts.bin', 'post.mov'])).groups.map((g) => [g.kind, g.files.length]), [['model', 2], ['clip', 1]]);
  const { status, body } = await bring([at('figure.fbx')]);
  assert.equal(status, 400);
  assert.match(body.error, /Blender is free/);
  // One that can't be read does not keep the others out.
  fs.writeFileSync(at('broken.png'), Buffer.concat([fs.readFileSync(frames[0]).subarray(0, 60), Buffer.alloc(40)]));
  const both = await bring([at('broken.png'), frames[2]], { type: 'prop' });
  assert.equal(both.status, 200);
  assert.equal(both.body.added.length, 1);
  assert.deepEqual(both.body.problems.map((p) => p.name), ['broken.png']);
  assert.equal(fs.readdirSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'arriving')).length, 0, 'the tray is empty again');
});
