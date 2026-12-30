// Somebody corrects the cut-out of a driver after they were put into the seat of their vehicle. The picture of both is a file of its own, so it doesn't change
// by that, and a scene goes on showing the older one. What is checked: the app notices it and says so, one click takes the newest version, a new meeting takes it
// by itself, and a yes to the older picture is no yes to the new one. Everybody in here is a plain shape that this test draws: a cart, and a figure of blocks with
// something purple beside its head, as when a piece of the background was left there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { BROWSER, noPage, openPage } from './in-page.js';
/* global press, until */

const dir = sandbox();
process.env.NOSTALGIA_SCENES = '180x320x12x1';
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '60000' });
process.env.NOSTALGIA_LOCAL_DIR = path.join(dir, 'local');
const { narratorPython } = await import('../src/local.js');
const python = spawnSync('python3', ['-c', 'import cv2, numpy, sys; print(sys.executable)'], { encoding: 'utf8' });
if (python.status === 0) { fs.mkdirSync(path.dirname(narratorPython()), { recursive: true }); fs.writeFileSync(narratorPython(), `#!/bin/sh\nexec '${python.stdout.trim()}' "$@"\n`, { mode: 0o755 }); }
const { closeDrawer } = await import('../src/drawer.js');
const { createServer } = await import('../server.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const page = noPage ? null : await openPage(base);
test.after(async () => { await Promise.all([page?.close(), closeDrawer()]); server.close(); server.closeAllConnections(); });
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
const skip = python.status === 0 ? noPage : 'needs a Python with OpenCV';

async function ok(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: body instanceof Uint8Array ? body : body && JSON.stringify(body) });
  const said = await res.json();
  assert.ok(res.ok, `${method} ${url}: ${res.status} ${said.error ?? ''}`);
  return said;
}
function painted(name, w, h, at) {
  const pixels = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) pixels.set(at(x + 0.5, y + 0.5) ?? [0, 0, 0, 0], (y * w + x) * 4);
  const file = path.join(dir, name);
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: pixels }).status, 0);
  return file;
}
async function bring(file, more) {
  const { id } = await ok('POST', '/api/library/trays', {});
  await ok('POST', `/api/library/trays/${id}?name=${path.basename(file)}`, fs.readFileSync(file), 'application/octet-stream');
  return (await ok('PUT', `/api/library/trays/${id}`, more)).added[0];
}
const inside = (x, y, a, b, c, d) => x > a && x < c && y > b && y < d;
// A cart from the side with a low door in the middle, and somebody who stands. The purple piece is above the door, so it is seen when they sit in it.
const CART = (x, y) => ([130, 470].some((cx) => Math.hypot(x - cx, y - 240) < 60) ? [34, 32, 32, 255] : inside(x, y, 200, 150, 380, 220) || inside(x, y, 380, 110, 570, 220) || inside(x, y, 30, 120, 200, 220) ? [60, 120, 170, 255] : null);
const LEFT = [16, 20, 44, 60];
const FIGURE = (x, y) => (inside(x, y, 60, 10, 130, 84) ? [230, 200, 160, 255] : inside(x, y, 66, 84, 122, 190) ? [90, 150, 90, 255] : inside(x, y, 70, 190, 118, 300) ? [70, 70, 110, 255] : inside(x, y, ...LEFT) ? [220, 40, 220, 255] : null);
const wagon = await bring(painted('Cart.png', 600, 330, CART), { type: 'vehicle' });
const figure = await bring(painted('Figure.png', 190, 310, FIGURE), { type: 'character' });
// What the brush of the page sends when somebody paints roughly over the purple piece to take it away.
const away = fs.readFileSync(painted('away.png', 190, 310, (x, y) => (inside(x, y, 6, 8, 54, 72) ? [255, 255, 255, 255] : null)));
const cut = (one, query, body, type) => ok('POST', `/api/library/${one.profile}/files/${one.asset}/cut${query}`, body, type);
const touchUp = () => cut(figure, '?marks=away', away, 'image/png');
const libraryNow = () => ok('GET', '/api/library');
// The pictures of both in the library that nobody has put aside.
const together = async () => (await libraryNow()).find((p) => p.id === wagon.profile).assets.filter((a) => a.joined && !a.away);
const read = (id) => ok('GET', `/api/projects/${id}`);

// How many purple points there are in the picture of the vehicle that a video shows.
function purpleIn(project) {
  const { id, shown, original: [{ file }] } = project.kit[project.direction.vehicle];
  const { stdout } = spawnSync(FF, ['-v', 'error', '-i', path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', project.id, 'kit', id, shown ?? file), '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 });
  let n = 0;
  for (let i = 0; i < stdout.length; i += 4) if (stdout[i + 3] > 128 && stdout[i] > 180 && stdout[i + 1] < 90 && stdout[i + 2] > 180) n += 1;
  return n;
}
// The window for a meeting, with the two that it has chosen by itself. Gives the video that it makes.
async function meet() {
  const known = (await ok('GET', '/api/projects')).map((p) => p.id);
  await page.go(base); // away from the video before, which is still being drawn there
  await page.run(async () => {
    await press('First-person meeting');
    await press('Put Figure into the opening picture', { inside: '#meet' });
    await until(() => !document.querySelector('#meet').open, 'The new video');
  });
  return ok('GET', `/api/projects/${(await ok('GET', '/api/projects')).find((p) => !known.includes(p.id)).id}`);
}

// The vehicle in the opening of a video, and the picture of it.
const carIn = (project) => { const [thing] = project.scenes[0].composite.things; return { thing, asset: project.kit[thing.asset] }; };
// The video as soon as another picture of the vehicle stands in it.
const another = async (id) => { for (;;) { const project = await read(film.id); if (carIn(project).asset.id !== id) return project; await new Promise((r) => { setTimeout(r, 50); }); } };
// Puts both together once more, as the button in the scene does. Gives the id of their picture.
const again = (id) => page.run(async (one) => {
  const { joinAnew } = await import('/aboard-window.js');
  const api = async (url, { method = 'GET', body, raw, type = 'application/json' } = {}) => (await fetch(url, { method, ...((raw || body) && { headers: { 'content-type': type }, body: raw ?? JSON.stringify(body) }) })).json();
  return (await joinAnew(api, (await api(`/api/projects/${one}`)).kit[(await api(`/api/projects/${one}`)).direction.vehicle])).asset;
}, id);
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);

let film;
let first;
test('a new meeting takes the corrected cut-out by itself, in the same seat', { skip }, async () => {
  film = await meet();
  assert.ok(purpleIn(film) > 500, 'the purple piece is seen beside them');
  [first] = await together();
  assert.deepEqual([first.joined.who, first.joined.in], [{ profile: figure.profile, asset: figure.asset, file: 'original-Figure.png' }, { profile: wagon.profile, asset: wagon.asset, file: 'original-Cart.png' }], 'it knows of which pictures it was made');
  // Marked in the picture of both itself, so only that one knows it.
  await ok('PUT', `/api/library/${wagon.profile}/files/${first.id}`, { wheels: [{ x: 0.2, y: 0.7, r: 0.15 }] });
  await touchUp();
  const next = await meet();
  assert.equal(purpleIn(next), 0, 'it was taken away, so no new video shows it');
  const now = await together();
  assert.equal(now.length, 1, 'the older one is put aside');
  const { joined, wheels } = now[0];
  assert.deepEqual([joined, wheels], [{ ...first.joined, who: { ...first.joined.who, file: joined.who.file } }, [{ x: 0.2, y: 0.7, r: 0.15 }]], 'where they sit, and what was marked there');
  assert.match(joined.who.file, /^cut-/);
  // Nothing is made once more when nothing is new.
  assert.equal(carIn(await meet()).asset.id, now[0].id);
  assert.equal((await together()).length, 1);
});

test('a scene that has the older one says so, and one click takes the newest', { skip }, async () => {
  const was = carIn(await read(film.id));
  assert.deepEqual([was.asset.newer, was.asset.touched, was.asset.two], [true, ['Figure'], { who: 'Figure', in: 'Cart' }]);
  assert.ok(purpleIn(await read(film.id)) > 500, 'nothing changes in a video by itself');
  await page.go(`${base}/#${film.id}`);
  await page.run(async () => {
    await until(() => document.querySelector('#composer').innerText.includes('You have touched up Figure in your library since then. This video still has the older one.'), 'The hint');
    await press('Take the newest version', { inside: '#composer' });
  });
  const saved = await another(was.asset.id);
  const now = carIn(saved);
  assert.equal(purpleIn(saved), 0);
  assert.equal(now.asset.id, (await together())[0].id, 'the one that was made for the other video, not one more');
  assert.deepEqual([now.asset.newer, now.asset.touched], [undefined, undefined]);
  // The same vehicle at the same spot: as long as before, and with its fuel cap where it was.
  const long = ({ thing, asset }) => (thing.tall * asset.width) / asset.height / (asset.box[3] || 1) * asset.box[2];
  near(long(now), long(was), 0.02, 'how long it is');
  assert.deepEqual([now.thing.keys, now.thing.slope], [was.thing.keys, was.thing.slope]);
  assert.deepEqual([saved.direction.driver, saved.direction.vehicle], [now.asset.id, now.asset.id]);
});

test('the edge of each of the two can be corrected right in the scene, and both are put together again', { skip }, async () => {
  const [before] = await together();
  await page.run(async () => { await press('Correct the edge of Cart', { inside: '#composer' }); await until(() => document.querySelector('dialog.brush .paint')?.getBoundingClientRect().width > 50, 'The brush'); });
  await page.run(() => press('This is background', { inside: 'dialog.brush' }));
  // Its rear end, from the top down to the ground.
  const at = await page.run(() => { const r = document.querySelector('dialog.brush .paint').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  await page.paint([[0.04, 0.3], [0.05, 0.45], [0.05, 0.6], [0.05, 0.68]].map(([x, y]) => [at[0] + x * at[2], at[1] + y * at[3]]));
  await page.run(async () => { await until(() => document.querySelector('dialog.brush .brush-says').hidden === false, 'The search for the edge'); await press('Done', { inside: 'dialog.brush' }); });
  const saved = await another(before.id);
  const [now] = await together();
  assert.deepEqual([now.id, now.joined.who], [carIn(saved).asset.id, before.joined.who], 'only the vehicle is another one');
  assert.match(now.joined.in.file, /^cut-/);
  assert.equal(carIn(saved).asset.newer, undefined);
  await page.go(base); // nothing has to be drawn there any more
});

test('a picture of both from an older version says nothing about the two, and the app still notices', { skip }, async () => {
  const [both] = await together();
  const { who: { file: _, ...who }, in: { file: __, ...into }, ...place } = both.joined;
  await ok('PUT', `/api/library/${wagon.profile}/files/${both.id}`, { joined: { who, in: into, ...place } });
  const made = await ok('POST', '/api/composites', { meeting: { vehicle: { profile: wagon.profile, asset: both.id } } });
  assert.deepEqual([carIn(made).asset.joined.who.file, carIn(made).asset.newer], [undefined, undefined], 'nothing was touched up since');
  // The upper half of its head comes off.
  await cut(figure, '?marks=away', fs.readFileSync(painted('head.png', 190, 310, (x, y) => (inside(x, y, 50, 0, 140, 30) ? [255, 255, 255, 255] : null))), 'image/png');
  const later = carIn(await ok('POST', '/api/composites', { meeting: { vehicle: { profile: wagon.profile, asset: both.id } } })).asset;
  assert.deepEqual([carIn(await read(made.id)).asset.touched, later.touched], [['Figure'], ['Figure']]);
  // The two files beside it are those that it was made of, also when it comes into a video only now. Otherwise nobody in it could be turned towards the viewer.
  assert.equal(later.layers.who.file, `who-${both.joined.who.file}`);
  // One step back, and it is right again.
  await cut(figure, '', { back: true });
  assert.equal(carIn(await read(made.id)).asset.newer, undefined);
  await ok('PUT', `/api/library/${wagon.profile}/files/${both.id}`, { joined: both.joined });
});

test('what is touched up behind the door changes nothing that is seen, so the picture stays the same one', { skip }, async () => {
  await again(film.id);
  const [before] = await together();
  // Its legs, far below the edge of the door.
  await cut(figure, '?marks=away', fs.readFileSync(painted('legs.png', 190, 310, (x, y) => (y > 270 ? [255, 255, 255, 255] : null))), 'image/png');
  assert.deepEqual(carIn(await read(film.id)).asset.touched, ['Figure'], 'the app can\'t know that before it has put them together');
  const asset = await again(film.id);
  assert.equal(asset, before.id);
  const [now, ...more] = await together();
  assert.deepEqual([now.id, more.length, now.original, now.joined.in], [before.id, 0, before.original, before.joined.in]);
  assert.notEqual(now.joined.who.file, before.joined.who.file, 'and it knows that it is up to date');
  const fresh = carIn(await ok('POST', `/api/projects/${film.id}/composite/fresh`, { asset }));
  assert.deepEqual([fresh.asset.newer, fresh.asset.touched, fresh.asset.layers.who.file], [undefined, undefined, `who-${now.joined.who.file}`]);
});

test('a yes to the opening is one to the picture that was shown, so after another one the app asks once more and says why', { skip }, async () => {
  // Shows the opening beside the originals, as the button on the page does.
  const asked = async () => {
    await ok('POST', `/api/projects/${film.id}/runs`, { kind: 'pictures' });
    for (;;) { const run = (await ok('GET', '/api/status')).runs.find((r) => r.projectId === film.id); if (!run || !['queued', 'running'].includes(run.status)) { assert.ok(!run?.error, run?.error); break; } await new Promise((r) => { setTimeout(r, 50); }); }
    const { asks: [ask, ...more] } = await read(film.id);
    assert.deepEqual([ask.about, more.length], ['look', 0]);
    return ask;
  };
  const yes = async (ask) => { await ok('POST', `/api/projects/${film.id}/approval/${ask.id}`, { answer: 'yes' }); const { asks, steps } = await read(film.id); assert.deepEqual([asks, steps.opening], [[], true]); };
  const change = async (edit) => { const { scenes: [{ id, composite }] } = await read(film.id); edit(composite); await ok('PUT', `/api/projects/${film.id}`, { part: true, scenes: [{ id, composite }] }); };
  const hint = /^You have touched up Figure in your library since then, and this scene still has the older one\./;
  await page.go(); // the app draws by itself
  const first = await asked();
  assert.equal(first.why, undefined, 'nobody has said yes to anything before');
  assert.ok(!first.checks.some((c) => hint.test(c.text)));
  await yes(first);
  // Touched up now. The video doesn't change by that, and so the yes still holds.
  const { asset: { id } } = carIn(await read(film.id));
  await cut(figure, '?marks=away', fs.readFileSync(painted('hat.png', 190, 310, (x, y) => (inside(x, y, 50, 0, 140, 24) ? [255, 255, 255, 255] : null))), 'image/png');
  assert.equal((await read(film.id)).steps.opening, true);
  // Somebody changes something else, so they are asked once more. The app says why, and that there is a newer one.
  await change((c) => { c.light.warm = 0.3; });
  const other = await asked();
  assert.equal(other.why, 'You said yes to this scene before. Since then the light has changed.');
  assert.ok(other.checks.some((c) => c.level === 'warn' && hint.test(c.text)), JSON.stringify(other.checks));
  await page.go(`${base}/#${film.id}`);
  assert.ok(await page.run(() => until(() => document.querySelector('#asks').innerText.includes('You said yes to this scene before. Since then the light has changed.'), 'The reason')));
  await yes(other);
  await page.run(() => press('Take the newest version', { inside: '#composer' }));
  const newest = await another(id);
  await page.go();
  assert.equal(newest.steps.opening, false);
  const last = await asked();
  assert.equal(last.why, 'You said yes to this scene before. Since then the picture of Figure in Cart has changed.', 'and nothing else is named, although both have another height now');
  assert.ok(!last.checks.some((c) => hint.test(c.text)));
  // A no in between doesn't make them forget it. And what is the same again is said, too.
  await ok('POST', `/api/projects/${film.id}/approval/${last.id}`, { answer: 'no' });
  await change((c) => { c.things[0].keys[0].side += 0.5; c.things = c.things.map((t) => ({ ...t, tall: t.tall * 1.1 })); });
  assert.equal((await asked()).why, 'You said yes to this scene before. Since then the picture, the size and the place of Figure in Cart have changed.');
});
