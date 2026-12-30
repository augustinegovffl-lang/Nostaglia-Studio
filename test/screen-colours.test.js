// A Mac writes a screenshot, and an iPhone a photo, for its own screen, and a profile in the file says so. What is checked: the app reads that profile, whatever it
// makes out of such a picture keeps the colours that are seen in it, and the file itself stays as it came. All pictures and profiles in here are made by this test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { noPage, openPage } from './in-page.js';
import { formula, into, list, lying, OTHERS, profile, SCREEN, USUAL } from './made-photos.js';

const dir = sandbox();
process.env.NOSTALGIA_LOCAL_DIR = path.join(dir, 'local');
const { narratorPython } = await import('../src/local.js');
const python = spawnSync('python3', ['-c', 'import cv2, numpy, sys; print(sys.executable)'], { encoding: 'utf8' });
if (python.status === 0) { fs.mkdirSync(path.dirname(narratorPython()), { recursive: true }); fs.writeFileSync(narratorPython(), `#!/bin/sh\nexec '${python.stdout.trim()}' "$@"\n`, { mode: 0o755 }); }
const { whatIsNewer } = await import('../public/composite/aboard.js');
const { cleanReference, cropPicture } = await import('../src/film.js');
const { needProfile, profileDir, saveProfile } = await import('../src/library.js');
const { hasOwnColours, plainFrom, profileIn, savePlain } = await import('../src/screen-colours.js');
const { assetDir, mendColours } = await import('../src/shelf.js');
const { createServer } = await import('../server.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); server.closeAllConnections(); });
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
const skip = python.status === 0 ? false : 'needs a Python with OpenCV';
const at = (name) => path.join(dir, name);

const usual = (v) => (v >= USUAL[4] ? (USUAL[1] * v + USUAL[2]) ** USUAL[0] : v * USUAL[3]);

// ---------- Pictures ----------
// The numbers in the file, and the colours that a browser shows for them: a strong red, a blue, skin, a yellow and a grey.
const FIELDS = [[[185, 57, 44], [201, 41, 33]], [[72, 95, 155], [65, 96, 160]], [[220, 186, 146], [227, 184, 140]], [[239, 208, 80], [245, 207, 40]], [[128, 128, 128], [128, 128, 128]]];
const [W, H] = [420, 200];
// Five fields of one colour in a row, in front of white or of nothing.
const field = (x, y) => (y > 40 && y < 160 && x > 10 && x < 410 ? Math.floor((x - 10) / 80) : null);
function painted(name, { clear = false } = {}) {
  const pixels = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const n = field(x + 0.5, y + 0.5); pixels.set(n === null ? (clear ? [0, 0, 0, 0] : [255, 255, 255, 255]) : [...FIELDS[n][0], 255], (y * W + x) * 4); }
  const more = name.endsWith('.jpg') ? ['-q:v', '1', '-pix_fmt', 'yuvj444p'] : [];
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '-', '-frames:v', '1', ...more, at(name)], { input: pixels }).status, 0);
  return at(name);
}
// The bare numbers in the middle of the five fields, as every program reads them that knows no profiles, and those of the corner.
function numbersIn(file) {
  const { stdout } = spawnSync(FF, ['-v', 'error', '-i', file, '-vf', `scale=${W}:${H}:flags=neighbor`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 });
  const one = (x, y) => [...stdout.subarray((y * W + x) * 4, (y * W + x) * 4 + 4)];
  return { fields: FIELDS.map((_, i) => one(50 + 80 * i, 100)), corner: one(3, 3) };
}
const near = (found, wanted, by, what) => found.forEach((c, i) => assert.ok([0, 1, 2].every((k) => Math.abs(c[k] - wanted[i][k]) <= by), `${what}, field ${i + 1}: ${c} is not ${wanted[i]}`));
const [IN_FILE, SEEN] = [0, 1].map((k) => FIELDS.map((f) => f[k]));

test('what a profile says is read: the numbers become those of the colours that somebody sees', () => {
  const shown = (icc, colours = IN_FILE) => { const points = Buffer.from(colours.flatMap((c) => [...c, 7])); const to = plainFrom(icc); if (!to) return null; to(points); return colours.map((_, i) => [...points.subarray(i * 4, i * 4 + 4)]); };
  near(shown(SCREEN), SEEN, 1, 'a Mac');
  assert.ok(shown(SCREEN).every((c) => c[3] === 7), 'how solid a point is stays');
  assert.deepEqual(shown(SCREEN, [[0, 0, 0], [255, 255, 255]]).map((c) => c.slice(0, 3)), [[0, 0, 0], [255, 255, 255]]);
  // The same curve as a list, and written down in the other ways that there are.
  near(shown(profile({ curve: list(...Array.from({ length: 1024 }, (_, i) => Math.round(65535 * usual(i / 1023)))) })), SEEN, 1, 'a curve as a list');
  near(shown(profile({ curve: formula(4, ...USUAL, 0, 0) })), SEEN, 1, 'the longest formula');
  const [simple, ...others] = [list(Math.round(2.2 * 256)), formula(0, 2.2), formula(1, 2.2, 1, 0), formula(2, 2.2, 1, 0, 0)].map((curve) => shown(profile({ curve })));
  for (const one of others) near(one, simple, 1, 'only a power');
  // Nothing to do, and what the app can't read.
  assert.equal(plainFrom(profile({ colours: OTHERS })), null, 'the colours of every other screen');
  assert.equal(plainFrom(null), null);
  assert.equal(plainFrom(SCREEN.subarray(0, 200)), null, 'half a profile');
  assert.equal(plainFrom(profile({ curve: Buffer.from('mft2\0\0\0\0aaaaaaaa') })), null, 'a table');
});

test('it is found where a Mac and an iPhone put it, and a copy has the colours without it', async () => {
  const [png, jpg, clear, none] = [into(painted('shot.png')), into(painted('photo.jpg')), into(painted('clear.png', { clear: true })), painted('none.png')];
  for (const file of [png, jpg, clear]) assert.deepEqual(profileIn(file), SCREEN, path.basename(file));
  assert.deepEqual([profileIn(none), hasOwnColours(none), hasOwnColours(png)], [null, false, true]);
  assert.equal(hasOwnColours(into(painted('other.png'), profile({ colours: OTHERS }))), false);
  // A photo of an iPhone (HEIC) and a WebP have it lying in them as it is. Whatever only looks like one is none.
  const photo = at('photo.heic');
  fs.writeFileSync(photo, Buffer.concat([Buffer.from('....ftypheic....meta....acsp....colrprof', 'latin1'), SCREEN, Buffer.alloc(50, 9)]));
  assert.deepEqual(profileIn(photo), SCREEN);
  fs.writeFileSync(photo, Buffer.concat([Buffer.alloc(80, 9), Buffer.from('acsp'), Buffer.alloc(300, 200)]));
  assert.equal(profileIn(photo), null);

  assert.equal(await savePlain(none, at('copy.png')), false, 'nothing to do');
  assert.ok(!fs.existsSync(at('copy.png')));
  for (const [file, corner] of [[png, [255, 255, 255, 255]], [jpg, [255, 255, 255, 255]], [clear, [0, 0, 0, 0]]]) {
    near(numbersIn(file).fields, IN_FILE, 2, `the bare numbers of ${path.basename(file)}`);
    assert.equal(await savePlain(file, at('copy.png')), true);
    const { fields, corner: now } = numbersIn(at('copy.png'));
    near(fields, SEEN, file === jpg ? 4 : 1, path.basename(file));
    assert.deepEqual([now, profileIn(at('copy.png'))], [corner, null], path.basename(file));
  }
  await assert.rejects(savePlain(at('nowhere.png'), at('copy.png')));
});

test('a picture for the AI, and a part cut out of one, have the colours that somebody sees', async () => {
  const file = into(painted('for-the-ai.png'));
  await cleanReference(file, at('reference.png'));
  near(numbersIn(at('reference.png')).fields, SEEN, 1, 'a reference picture');
  await cropPicture(file, at('part.png'), { width: W, height: H, x: 0, y: 0, zoom: 1 });
  near(numbersIn(at('part.png')).fields, SEEN, 1, 'a part of it');
});

async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  const said = await res.json();
  assert.ok(res.ok, `${method} ${url}: ${res.status} ${said.error ?? ''}`);
  return said;
}
async function bring(file, type = 'vehicle') {
  const { id } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${id}?name=${path.basename(file)}`, fs.readFileSync(file), 'application/octet-stream');
  return (await call('PUT', `/api/library/trays/${id}`, { type })).added[0];
}
const fileOf = async (one) => (await call('GET', '/api/library')).find((p) => p.id === one.profile).assets.find((a) => a.id === one.asset);
const inLibrary = (one, name) => path.join(assetDir(one.profile, one.asset), name);

let shot;
test('a screenshot keeps its colours when its background is taken away, and the file stays as it came', { skip }, async () => {
  const file = into(painted('Wagon.png'));
  shot = await bring(file);
  await call('POST', `/api/library/${shot.profile}/files/${shot.asset}/cut`, {});
  const asset = await fileOf(shot);
  assert.deepEqual([asset.cut.way, asset.upright, asset.colours, asset.shown], ['plain', 'upright.png', true, asset.cut.file]);
  const { fields, corner } = numbersIn(inLibrary(shot, asset.shown));
  near(fields, SEEN, 1, 'without its background');
  assert.equal(corner[3], 0);
  near(numbersIn(inLibrary(shot, asset.thumb)).fields, SEEN, 3, 'its small picture');
  assert.deepEqual(fs.readFileSync(inLibrary(shot, 'original-Wagon.png')), fs.readFileSync(file));
  assert.equal((await call('GET', `/api/library/${shot.profile}/files/${shot.asset}/check`)).same, true);
  // A picture that has no profile stays the file itself, as before.
  const plain = await fileOf(await bring(painted('Crate.png', { clear: true }), 'prop'));
  assert.deepEqual([plain.upright, plain.colours, plain.shown], [undefined, undefined, undefined]);
});

test('a browser shows the file and what was cut out of it in the same colours', { skip: skip || noPage }, async () => {
  const { urls } = await fileOf(shot);
  const page = await openPage(base);
  try {
    const [file, cut] = await page.run((all, places) => Promise.all(all.map(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const pen = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight }).getContext('2d');
      pen.drawImage(image, 0, 0);
      return places.map((x) => [...pen.getImageData(x, 100, 1, 1).data]);
    })), [urls.original, urls.shown], FIELDS.map((_, i) => 50 + 80 * i));
    near(file, SEEN, 1, 'the file');
    near(cut, file, 1, 'the cut-out');
  } finally { await page.close(); }
});

// A file of the library as an older version of the app has left it: everything was made out of the bare numbers, and the file with its profile lies beside that.
async function fromBefore(file, type) {
  const one = await bring(file, type);
  const home = needProfile(one.profile);
  const [first] = home.assets[0].original;
  const bytes = fs.readFileSync(into(file));
  fs.rmSync(inLibrary(one, first.file));
  fs.writeFileSync(inLibrary(one, first.file), bytes);
  Object.assign(first, { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
  saveProfile(home);
  return one;
}
test('what was cut out before the app could read a profile is put right once, and a video says so and changes only with a click', { skip }, async () => {
  const old = await fromBefore(painted('Trailer.png'));
  // Cut out by the bare numbers, too. The older version didn't look at the profile, so for that moment there is none in the file.
  const file = inLibrary(old, 'original-Trailer.png');
  const bytes = fs.readFileSync(file);
  fs.rmSync(file);
  fs.copyFileSync(painted('bare.png'), file);
  await call('POST', `/api/library/${old.profile}/files/${old.asset}/cut`, {});
  fs.writeFileSync(file, bytes);
  const was = await fileOf(old);
  near(numbersIn(inLibrary(old, was.shown)).fields, IN_FILE, 1, 'before');
  const video = await call('POST', '/api/composites', { title: 'With a trailer', uses: [{ profile: old.profile }], seconds: 1 });
  const { scenes: [{ composite: { things: [{ asset: id }] } }] } = video;
  assert.equal(video.kit[id].newer, undefined);

  await mendColours();
  const now = await fileOf(old);
  near(numbersIn(inLibrary(old, now.shown)).fields, SEEN, 1, 'after');
  assert.deepEqual([now.cut, now.cuts, now.box, now.foot, now.upright], [{ ...was.cut, file: now.cut.file, was: was.cut.file }, [null], was.box, was.foot, 'upright.png'], 'everything else stays');
  assert.notEqual(now.shown, was.shown);
  const others = JSON.stringify(await call('GET', '/api/library'));
  await mendColours();
  assert.equal(JSON.stringify(await call('GET', '/api/library')), others, 'only once');

  const seen = (await call('GET', `/api/projects/${video.id}`)).kit[id];
  assert.deepEqual([seen.shown, seen.newer, seen.touched, seen.paler], [was.shown, true, ['Trailer'], true]);
  assert.equal(whatIsNewer(seen), 'Until now the app made the colours of Trailer a little duller than they are in your file. In your library that is put right.');
  await call('POST', `/api/projects/${video.id}/composite/fresh`, { asset: id });
  const fresh = (await call('GET', `/api/projects/${video.id}`)).kit[id];
  assert.deepEqual([fresh.shown, fresh.newer, fresh.touched, fresh.paler], [now.shown, undefined, undefined, undefined]);

  // Whatever somebody corrects after that is their own doing again, and no mixture of both comes out: one stroke over the lower left of the first field.
  const stroke = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) stroke.set(x < 60 && y > 110 ? [255, 255, 255, 255] : [0, 0, 0, 0], (y * W + x) * 4);
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '-', '-frames:v', '1', at('stroke.png')], { input: stroke }).status, 0);
  await call('POST', `/api/library/${old.profile}/files/${old.asset}/cut?marks=away`, fs.readFileSync(at('stroke.png')), 'image/png');
  near(numbersIn(inLibrary(old, (await fileOf(old)).shown)).fields.slice(1), SEEN.slice(1), 1, 'touched up');
  const mine = (await call('GET', `/api/projects/${video.id}`)).kit[id];
  assert.deepEqual([mine.touched, mine.paler], [['Trailer'], undefined]);
  assert.equal(whatIsNewer(mine), 'You have touched up Trailer in your library since then.');
  assert.equal(whatIsNewer({ touched: ['Moss', 'Cart'], paler: true }), 'Until now the app made the colours of Moss and Cart a little duller than they are in your files. In your library that is put right.');
  assert.equal(whatIsNewer({}), 'You have changed this file in your library since then.');
});

test('the copy of a photo that lay on its side is put right as well, and a file that was shown itself has never been duller', async () => {
  const [photo, plain] = [await fromBefore(lying(painted('Meadow.jpg')), 'place'), await fromBefore(painted('Hill.jpg'), 'place')];
  const [was, before] = [await fileOf(photo), await fileOf(plain)];
  assert.deepEqual([was.width, was.height, was.shown, was.colours, before.shown], [H, W, 'upright.jpg', undefined, undefined]);
  const video = await call('POST', '/api/composites', { title: 'A meadow', uses: [{ profile: photo.profile }], seconds: 1 });
  const other = await call('POST', '/api/composites', { title: 'A hill', uses: [{ profile: plain.profile }], seconds: 1 });

  // What somebody changes meanwhile waits for it, so nothing gets lost.
  const mended = mendColours();
  while (!fs.readdirSync(assetDir(photo.profile, photo.asset)).includes('upright-2.jpg')) await new Promise((r) => { setTimeout(r, 2); });
  await call('PUT', `/api/library/${photo.profile}/files/${photo.asset}`, { name: 'My meadow' });
  await mended;
  const [now, hill] = [await fileOf(photo), await fileOf(plain)];
  assert.deepEqual([now.width, now.height, now.shown, now.colours, now.name, hill.shown, hill.colours], [H, W, 'upright-2.jpg', true, 'My meadow', 'upright.jpg', true]);
  const { stdout } = spawnSync(FF, ['-v', 'error', '-i', inLibrary(photo, now.shown), '-vf', `transpose=cclock,scale=${W}:${H}:flags=neighbor`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 });
  near(FIELDS.map((_, i) => [...stdout.subarray((100 * W + 50 + 80 * i) * 4, (100 * W + 50 + 80 * i) * 4 + 3)]), SEEN, 5, 'after');
  const kitOf = async (one, used) => (await call('GET', `/api/projects/${one.id}`)).kit[used.asset];
  const seen = await kitOf(video, photo);
  assert.deepEqual([seen.shown, seen.newer, seen.touched, seen.paler], ['upright.jpg', true, undefined, true]);
  assert.equal(whatIsNewer(seen), 'Until now the app made the colours of this picture a little duller than they are in your file. In your library that is put right.');
  await call('POST', `/api/projects/${video.id}/composite/fresh`, { asset: photo.asset });
  const fresh = await kitOf(video, photo);
  assert.deepEqual([fresh.shown, fresh.newer, fresh.paler], ['upright-2.jpg', undefined, undefined]);
  // The page showed the file itself, and a browser reads its profile. So there is nothing to say.
  assert.deepEqual([(await kitOf(other, plain)).newer, (await kitOf(other, plain)).paler], [undefined, undefined]);
});

test('a file of the library becomes a picture for the AI in the colours that somebody sees', { skip }, async () => {
  const { pictures } = await call('POST', `/api/library/${shot.profile}/files/${shot.asset}/reference`, {});
  const file = path.join(profileDir(shot.profile), pictures.at(-1).file);
  const { stdout } = spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e9 });
  const { width, height } = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'json', file], { encoding: 'utf8' }).stdout).streams[0];
  const row = Math.round(height / 2) * width;
  const all = Array.from({ length: width }, (_, x) => [...stdout.subarray((row + x) * 3, (row + x) * 3 + 3)]);
  for (const colour of SEEN) assert.ok(all.some((c) => c.every((v, k) => Math.abs(v - colour[k]) <= 2)), `${colour} is in it`);
});
