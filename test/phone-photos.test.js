// A photo straight from an iPhone (HEIC) lies in its file in many small tiles, and nearly always on its side. What is checked: it comes into the library as it looks
// on the phone, whole, upright and in its colours, and so does a reference picture made of it. An FFmpeg before 8.1 can't read such a photo. With one of those a
// stand-in does here what the newer ones do. The photo is made by this test.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { into, phonePhoto, SCREEN } from './made-photos.js';

const dir = sandbox();
const at = (name) => path.join(dir, name);
const FF = process.env.FFMPEG_PATH || 'ffmpeg';

// ---------- The photo ----------
// Four fields: the numbers in the file, and the colours that somebody sees on the phone.
const FIELDS = [[[185, 57, 44], [201, 41, 33]], [[72, 95, 155], [65, 96, 160]], [[239, 208, 80], [245, 207, 40]], [[128, 128, 128], [128, 128, 128]]];
const [W, H] = [700, 520];
const drawn = (width, height, order) => {
  const points = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) points.set(FIELDS[order[(x < width / 2 ? 0 : 1) + (y < height / 2 ? 0 : 2)]][0], (y * width + x) * 3);
  return points;
};
const saved = (name, points, width, height) => { assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${width}x${height}`, '-i', '-', '-frames:v', '1', at(name)], { input: points }).status, 0); return at(name); };
// As it lies in the file, and as it is seen: a quarter turned with the clock.
const LYING = [0, 1, 2, 3];
const UPRIGHT = [2, 0, 3, 1];
const photo = at('IMG_1234.heic');
fs.writeFileSync(photo, phonePhoto(drawn(W, H, LYING), W, H, { turns: 3 }));
const seen = saved('seen.png', drawn(H, W, UPRIGHT), H, W);
// The four fields of a picture, by its bare numbers, and its size.
function fieldsOf(file) {
  const { stdout } = spawnSync(process.env.FFPROBE_PATH || FF.replace(/ffmpeg([^/]*)$/, 'ffprobe$1'), ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  const { stdout: points } = spawnSync(FF, ['-v', 'error', '-i', file, '-vf', 'scale=4:4:flags=neighbor', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  return { size: stdout.trim().split(',').map(Number), fields: [5, 7, 13, 15].map((n) => [...points.subarray(n * 3, n * 3 + 3)]) };
}
// Packing makes the numbers a little less exact. Without its profile the red would be 16 away.
const near = (found, order, what) => found.forEach((c, i) => assert.ok(c.every((v, k) => Math.abs(v - FIELDS[order[i]][1][k]) <= 8), `${what}, field ${i + 1}: ${c} is not ${FIELDS[order[i]][1]}`));

// ---------- Stand-ins ----------
// A program that does something of its own with such a photo, and everything else as FFmpeg does it. how: a piece of a program, with photo, args and target.
const standIn = (name, how) => {
  const file = at(`${name}/ffmpeg`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
const target = args.at(-1);
const photo = args.find((a, i) => args[i - 1] === '-i' && fs.existsSync(a) && fs.readFileSync(a).toString('latin1', 4, 12) === 'ftypheic');
if (photo) { ${how} }
process.exit(require('node:child_process').spawnSync(${JSON.stringify(FF)}, args, { stdio: 'inherit' }).status ?? 1);
`, { mode: 0o755 });
  return file;
};
const newer = standIn('newer', `if (args.includes('-vf')) { console.error('Simple and complex filtering cannot be used together for the same stream.'); process.exit(234); } args[args.indexOf(photo)] = ${JSON.stringify(seen)};`);
const older = standIn('older', `args[args.indexOf(photo)] = ${JSON.stringify(saved('tile.png', drawn(512, 512, LYING), 512, 512))};`);
const reads = spawnSync(FF, ['-y', '-v', 'error', '-i', photo, '-frames:v', '1', '-update', '1', at('try.png')]).status === 0 && fieldsOf(at('try.png')).size.join() === `${H},${W}`;
process.env.FFPROBE_PATH ??= FF.replace(/ffmpeg([^/]*)$/, 'ffprobe$1');
const use = (program) => { process.env.FFMPEG_PATH = program; };
use(reads ? FF : newer);

const { cleanPicture, cleanReference, cropPicture } = await import('../src/film.js');
const { isPhonePhoto, unpacked } = await import('../src/phone-photos.js');
const { assetDir } = await import('../src/shelf.js');
const { createServer } = await import('../server.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); server.closeAllConnections(); });
async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  const said = await res.json();
  assert.ok(res.ok, `${method} ${url}: ${res.status} ${said.error ?? ''}`);
  return said;
}

test('a photo straight from an iPhone comes into the library whole, upright and in its colours, and stays as it came', async (t) => {
  t.diagnostic(reads ? 'read by the real FFmpeg' : 'read by a stand-in, this FFmpeg is too old');
  const { id } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${id}?name=IMG_1234.HEIC`, fs.readFileSync(photo), 'application/octet-stream');
  const { added: [one] } = await call('PUT', `/api/library/trays/${id}`, { type: 'place' });
  const asset = (await call('GET', '/api/library')).find((p) => p.id === one.profile).assets.find((a) => a.id === one.asset);
  assert.deepEqual([asset.kind, asset.width, asset.height, asset.alpha, asset.shown, asset.colours], ['picture', H, W, false, 'upright.jpg', true]);
  const home = assetDir(one.profile, one.asset);
  const { size, fields } = fieldsOf(path.join(home, asset.shown));
  assert.deepEqual(size, [H, W]);
  near(fields, UPRIGHT, 'in the library');
  assert.deepEqual(fs.readdirSync(home).sort(), [asset.original[0].file, asset.thumb, 'upright.jpg'].sort(), 'nothing else is left behind');
  assert.deepEqual(fs.readFileSync(path.join(home, asset.original[0].file)), fs.readFileSync(photo));
});

test('a reference picture, a place and a part cut out of such a photo are upright and in its colours, too', async () => {
  await cleanReference(photo, at('reference.png'));
  await cleanPicture(photo, at('place.png'), { width: 208, height: 280 });
  await cropPicture(photo, at('part.png'), { width: 260, height: 350, x: 0, y: 0, zoom: 1 });
  for (const [name, size] of [['reference', [H, W]], ['place', [208, 280]], ['part', [260, 350]]]) {
    const is = fieldsOf(at(`${name}.png`));
    assert.deepEqual(is.size, size, name);
    near(is.fields, UPRIGHT, name);
  }
});

test('one tile is never taken for the whole photo: then the Mac itself is asked, and without it somebody hears what to do', async () => {
  const paths = process.env.PATH;
  const before = [process.env.FFMPEG_PATH, console.error];
  const left = () => fs.existsSync(`${photo}.png`);
  try {
    use(older);
    console.error = () => {};
    await assert.rejects(unpacked(photo, () => assert.fail('a part of it')), (err) => err.status === 400 && /could not be read\. Open it in Preview.*save it as a PNG or JPG/.test(err.message));
    assert.equal(left(), false);
    // As the Mac saves it: whole, and with the profile in the new file.
    const mac = into(saved('mac.png', drawn(H, W, UPRIGHT), H, W));
    fs.mkdirSync(at('mac'));
    fs.writeFileSync(at('mac/sips'), `#!/bin/sh\n[ "$1 $2 $3 $5" = "-s format png --out" ] && cp '${mac}' "$6"\n`, { mode: 0o755 });
    process.env.PATH = `${at('mac')}:${paths}`;
    await cleanReference(photo, at('by-the-mac.png'));
    const { size, fields } = fieldsOf(at('by-the-mac.png'));
    assert.deepEqual([size, left()], [[H, W], false]);
    near(fields, UPRIGHT, 'read by the Mac');
    // Something see-through is kept only by the Mac's own program, so that one is asked first, also when FFmpeg could read the photo.
    use(newer);
    fs.writeFileSync(at('cut.heic'), phonePhoto(drawn(W, H, LYING), W, H, { turns: 3, more: 'urn:mpeg:hevc:2015:auxid:1' }));
    assert.deepEqual(await unpacked(at('cut.heic'), (file) => fs.readFileSync(file)), fs.readFileSync(mac));
  } finally { [process.env.FFMPEG_PATH, console.error] = before; process.env.PATH = paths; }
});

test('only such photos are unpacked, and every other picture is worked with as it is', async () => {
  const kind = (brand, more = '') => { const file = at('kind'); fs.writeFileSync(file, Buffer.from(`\0\0\0\x18ftyp${brand}\0\0\0\0${more}`, 'latin1')); return isPhonePhoto(file); };
  assert.deepEqual(['heic', 'mif1', 'isom', 'avif'].map((brand) => kind(brand)), [true, true, false, false]);
  assert.equal(kind('avif', 'infe\0\0\0\0\0\x01\0\0grid\0'), true, 'a large one, in tiles');
  const png = into(seen, SCREEN);
  assert.deepEqual(await unpacked(png, async (...files) => files), [png, png]);
});
