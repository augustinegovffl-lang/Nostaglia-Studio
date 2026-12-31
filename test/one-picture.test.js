// One picture can show somebody together with their vehicle, as a screenshot of a game does. What is checked: added for both it is used once, the app asks when only
// the picture of who is met shows a vehicle, and somebody who sits in it twice can be taken out again. Also that a file with a name from a phone gets one that says
// something, and that the page tells of a can that stands beside what is seen. Everybody in here is a plain shape that this test draws.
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
const { closeDrawer } = await import('../src/drawer.js');
const { called, saysNothing } = await import('../src/imports.js');
const { findWheels } = await import('../public/composite/find-wheels.js');
const { isNamed, sameFile, showsVehicle } = await import('../public/library-choices.js');
const { createServer } = await import('../server.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const page = noPage ? null : await openPage(base);
test.after(async () => { await Promise.all([page?.close(), closeDrawer()]); server.close(); server.closeAllConnections(); });

async function ok(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: body instanceof Uint8Array ? body : body && JSON.stringify(body) });
  const said = await res.json();
  assert.ok(res.ok, `${method} ${url}: ${res.status} ${said.error ?? ''}`);
  return said;
}
const pixelsOf = (w, h, at) => { const data = Buffer.alloc(w * h * 4); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) data.set(at(x + 0.5, y + 0.5) ?? [0, 0, 0, 0], (y * w + x) * 4); return { data, width: w, height: h }; };
function painted(name, w, h, at) {
  const file = path.join(dir, name);
  assert.equal(spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: pixelsOf(w, h, at).data }).status, 0);
  return file;
}
async function bring(file, more) {
  const { id } = await ok('POST', '/api/library/trays', {});
  await ok('POST', `/api/library/trays/${id}?name=${path.basename(file)}`, fs.readFileSync(file), 'application/octet-stream');
  return (await ok('PUT', `/api/library/trays/${id}`, more)).added[0];
}
const inside = (x, y, a, b, c, d) => x > a && x < c && y > b && y < d;
const wheel = (x, y, cx, cy, r) => { const d = Math.hypot(x - cx, y - cy) / r; return d > 1 ? null : d > 0.62 ? [34, 32, 32, 255] : Math.abs(Math.sin(4 * Math.atan2(y - cy, x - cx))) < 0.25 ? [90, 90, 96, 255] : [196, 196, 200, 255]; };
// A cart from the side with a low door, the same one with somebody in it, and somebody who stands, with two dark round shoes.
const CART = (x, y) => wheel(x, y, 130, 240, 60) ?? wheel(x, y, 470, 240, 60) ?? (inside(x, y, 200, 150, 380, 220) || inside(x, y, 380, 110, 570, 220) || inside(x, y, 30, 120, 200, 220) ? [60, 120, 170, 255] : null);
const BOTH = (x, y) => CART(x, y) ?? (inside(x, y, 250, 10, 320, 84) ? [230, 200, 160, 255] : inside(x, y, 256, 84, 312, 160) ? [90, 150, 90, 255] : null);
const FIGURE = (x, y) => wheel(x, y, 70, 296, 12) ?? wheel(x, y, 118, 296, 12) ?? (inside(x, y, 60, 10, 130, 84) ? [230, 200, 160, 255] : inside(x, y, 66, 84, 122, 190) ? [90, 150, 90, 255] : inside(x, y, 70, 190, 118, 296) ? [70, 70, 110, 255] : null);
const CAN = (x, y) => (inside(x, y, 20, 40, 100, 140) || inside(x, y, 40, 20, 80, 30) || inside(x, y, 40, 20, 48, 40) || inside(x, y, 72, 20, 80, 40) ? [170, 40, 40, 255] : null);
const libraryNow = () => ok('GET', '/api/library');
const profileOf = async ({ profile }) => (await libraryNow()).find((p) => p.id === profile);
const carIn = (project) => project.kit[project.direction.vehicle];

const photo = painted('IMG_4417.png', 600, 330, BOTH);
const who = await bring(photo, { type: 'character' });
const car = await bring(photo, { type: 'vehicle' });
const can = await bring(painted('Can.png', 120, 150, CAN), { type: 'prop' });

test('a name that a phone or a computer has given says nothing, and one that somebody has written does', async () => {
  for (const name of ['IMG_4417', 'IMG_E4417', 'DSC00123', 'Screenshot 2026-12-30 at 3.30.12 PM', 'Bildschirmfoto 2026-12-30 um 15.30.12', 'WhatsApp Image 2026-12-30 at 15.30.12', 'image (3)', 'image0', 'unnamed', '4417', '20261230_153012', '3F2504E0-4F89-11D3-9A0C-0305E82C3301', 'download-1']) assert.ok(saysNothing(called(name)), name);
  for (const name of ['Bill', 'red can', 'R2D2', 'jeep-2', 'Mario64', 'M4', 'Pat', 'May', 'cat photo', 'New Jeep', 'hero', '机']) assert.ok(!saysNothing(called(name)), name);
  assert.deepEqual([(await profileOf(who)).name, (await profileOf(car)).name, (await profileOf(can)).name], ['My character', 'My vehicle', 'Can']);
  assert.deepEqual(['My character', 'My vehicle 2', 'My characters', 'Bill'].map(isNamed), [false, false, true, true]);
});

test('two large wheels tell that somebody\'s picture shows a vehicle, and round shoes don\'t', () => {
  const of = (w, h, at) => { const pixels = pixelsOf(w, h, at); return showsVehicle({ box: [0, 0, 1, 1] }, findWheels(pixels)); };
  assert.deepEqual([of(600, 330, CART), of(600, 330, BOTH), of(190, 310, FIGURE), of(120, 150, CAN)], [true, true, false, false]);
  // In a picture with much empty space around them the wheels are smaller, but not beside whoever sits between them.
  assert.ok(showsVehicle({ box: [0.4, 0.4, 0.2, 0.2] }, [{ r: 0.03 }, { r: 0.03 }]));
  assert.ok(!showsVehicle({ box: [0, 0, 1, 1] }, [{ r: 0.03 }, { r: 0.03 }]));
  assert.deepEqual([sameFile({ original: [{ sha256: 'a' }] }, { original: [{ sha256: 'a' }] }), sameFile({ original: [{ sha256: 'a' }] }, { original: [{ sha256: 'b' }] }), sameFile(undefined, undefined), sameFile({ original: [{ sha256: 'a' }] }, undefined)], [true, false, false, false]);
});

// The window for a meeting. choose: names of pictures that are clicked on first. answer: what is said to its question, or null when none may come. Gives what the window
// said before the bright button was pressed, and the new video.
async function meet({ choose = [], answer = null, button = 'Put them into the opening picture' } = {}) {
  const known = (await ok('GET', '/api/projects')).map((p) => p.id);
  await page.go(base);
  const said = await page.run(async (choose, answer, button) => {
    await press('First-person meeting');
    const meeting = document.querySelector('#meet');
    await until(() => meeting.querySelector('.meet-slot'), 'The window');
    for (const name of choose) await press(name, { inside: '#meet' });
    const before = meeting.innerText;
    await press(button, { inside: '#meet' });
    await until(() => !meeting.open || meeting.querySelector('[role=alert]'), 'An answer');
    const asked = meeting.open ? meeting.querySelector('[role=alert]').innerText : null;
    if (asked && !answer) throw new Error(`It asks: ${asked}`);
    if (answer) await press(answer, { inside: '#meet' });
    await until(() => !meeting.open, 'The new video');
    return { before, asked };
  }, choose, answer, button);
  const { id } = (await ok('GET', '/api/projects')).find((p) => !known.includes(p.id));
  return { ...said, project: await ok('GET', `/api/projects/${id}`) };
}

let film;
test('the same picture for both is used once', { skip: noPage }, async () => {
  const { before, project } = await meet();
  film = project;
  assert.match(before, /Sits in the vehicle already/);
  assert.match(before, /One picture shows both, so it is used once\./);
  assert.equal(film.title, 'Meeting by the road');
  assert.deepEqual([carIn(film).id, carIn(film).joined, film.direction.driver], [car.asset, undefined, null], 'nobody was put into its seat');
  assert.equal((await profileOf(car)).assets.length, 1, 'and no picture of both was made');
});

let cart;
test('when only the picture of who is met shows a vehicle, the app asks once', { skip: noPage }, async () => {
  cart = await bring(painted('Cart.png', 600, 330, CART), { type: 'vehicle' });
  const yes = await meet({ choose: ['Cart'], answer: 'Yes, this one picture is enough' });
  assert.match(yes.before, /Is somebody in the picture of Cart already\? Then choose “Nobody extra”/);
  assert.match(yes.asked, /^The picture of who you meet shows a vehicle, too\. Do they sit in it already\?/);
  assert.deepEqual([carIn(yes.project).id, carIn(yes.project).joined], [car.asset, undefined], 'the file is there as a vehicle already, so that one is used');
  // It isn't there as a vehicle: then it comes in once more, and is called after who sits in it.
  await ok('DELETE', `/api/library/${car.profile}`);
  await ok('PUT', `/api/library/${who.profile}`, { name: 'Pip' });
  const named = await meet({ choose: ['Cart'], answer: 'Yes, this one picture is enough', button: 'Put Pip into the opening picture' });
  assert.match(named.asked, /^The picture of Pip shows a vehicle, too\./);
  assert.equal(named.project.title, 'Meeting Pip');
  const [theirs] = (await libraryNow()).filter((p) => p.name === 'Pip\'s vehicle');
  assert.deepEqual([theirs?.type, carIn(named.project).from.id], ['vehicle', theirs?.id]);
  assert.ok(sameFile(theirs.assets[0], (await profileOf(who)).assets[0]), 'it is the very same file');
  // Somebody may say no. Then they are put into the seat, and nobody is asked about that again.
  const no = await meet({ choose: ['Cart'], answer: 'No, put them into Cart', button: 'Put Pip into the opening picture' });
  assert.deepEqual([carIn(no.project).joined.who.asset, carIn(no.project).joined.in.asset], [who.asset, cart.asset]);
  const again = await meet({ choose: ['Cart'], button: 'Put Pip into the opening picture' });
  assert.equal(carIn(again.project).id, carIn(no.project).id);
  film = again.project;
});

// The video as soon as something about it is as it should be.
const once = async (is) => { for (const began = Date.now(); Date.now() - began < 60000; await new Promise((r) => { setTimeout(r, 60); })) { const project = await ok('GET', `/api/projects/${film.id}`); if (is(project)) return project; } throw new Error('It never changed.'); };
const canIn = (project) => project.scenes[0].composite.things.find((t) => t.asset === project.direction.fuel);

test('the page says that the can stands beside what is seen, and one button moves it into the picture', { skip: noPage }, async () => {
  const [{ side, far }] = canIn(film).keys;
  await page.go(`${base}/#${film.id}`);
  const said = await page.run(async () => {
    const list = () => document.querySelector('.who-list')?.innerText ?? '';
    await until(() => list().includes('outside of this picture'), 'Where the can stands');
    const before = list();
    [...document.querySelectorAll('.who-list button')].find((b) => b.innerText.startsWith('Can')).click();
    await until(() => document.querySelector('.thing-label.on-right'), 'The label at the edge');
    const label = document.querySelector('.thing-label.on-right').textContent;
    const about = document.querySelector('#composer').innerText;
    await press('Move it into the picture');
    await until(() => !list().includes('outside of this picture'), 'The can in the picture');
    return { before, label, about };
  });
  assert.match(said.before, /Can\n0\.42 m tall, on your right, outside of this picture/);
  assert.equal(said.label, 'Can: further to the right →');
  assert.match(said.about, /It stands on your right, outside of this picture\. You turn your head to it in a later scene\./);
  const [now] = canIn(await once((p) => canIn(p).keys[0].side !== side)).keys;
  assert.ok(now.side < side && now.side > 0.5, `from ${side} m to ${now.side} m`);
  assert.equal(now.far, far, 'it stays as far away');
});

test('somebody can be taken out of the seat again, and the vehicle stays as large as it was', { skip: noPage }, async () => {
  const before = await ok('GET', `/api/projects/${film.id}`);
  const [was] = before.scenes[0].composite.things;
  await page.go(`${base}/#${film.id}`);
  await page.run(async () => {
    await until(() => document.querySelector('.who-list')?.innerText.includes('Pip in Cart'), 'The list');
    // Whoever sits there is selected from the start, and one more click would let go of them.
    const one = [...document.querySelectorAll('.who-list button')].find((b) => b.innerText.startsWith('Pip in Cart'));
    if (one.getAttribute('aria-pressed') !== 'true') one.click();
    await press('Take Pip out of it');
  });
  const now = await once((p) => p.direction.vehicle === cart.asset);
  const [thing] = now.scenes[0].composite.things;
  assert.deepEqual([thing.asset, thing.name, now.direction.driver], [cart.asset, 'Cart', null]);
  const { high } = before.kit[was.asset].joined;
  assert.ok(Math.abs(thing.tall * high - was.tall * (now.kit[cart.asset].box?.[3] ?? 1) / (before.kit[was.asset].box?.[3] ?? 1)) < 0.02, `${was.tall} m with them, ${thing.tall} m without`);
});
