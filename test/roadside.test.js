// A meeting at the roadside: the opening picture is put together out of files that somebody has chosen from their own library, in a place that came with the
// app. What is checked: everything stands where the place has room for it, the files stay as they are, nothing is thought up, and nothing moves by itself.
// Everybody in here is a plain shape that this test draws: a cart, a figure of blocks, and a can.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';

const dir = sandbox();
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
process.env.NOSTALGIA_SCENES = '180x320x12x1';
const { createServer } = await import('../server.js');
const { placesHere, stillAt } = await import('../src/composite/film.js');
const { leanCloser, tallFor } = await import('../src/composite/meeting.js');
const { deleteProject, getProject, saveProject } = await import('../src/storage.js');
const { tankIn } = await import('../public/composite/cap.js');
const { toPicture } = await import('../public/composite/moves.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { timed } = await import('../public/composite/spoken.js');
const { eyesOf } = await import('../public/composite/you.js');
const { choicesOf, firstOf } = await import('../public/library-choices.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); server.closeAllConnections(); });
const FF = process.env.FFMPEG_PATH || 'ffmpeg';

async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: body instanceof Uint8Array ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
async function ok(...asked) { const { status, body } = await call(...asked); assert.ok(status < 300, `${asked[0]} ${asked[1]}: ${status} ${body.error ?? ''}`); return body; }
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const sha = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function painted(name, w, h, at) {
  const pixels = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) pixels.set(at(x + 0.5, y + 0.5), (y * w + x) * 4);
  const file = path.join(dir, name);
  const r = spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: pixels });
  assert.equal(r.status, 0, String(r.stderr));
  return file;
}
async function bring(file, more) {
  const { id } = await ok('POST', '/api/library/trays', {});
  await ok('POST', `/api/library/trays/${id}?name=${encodeURIComponent(path.basename(file))}`, fs.readFileSync(file), 'application/octet-stream');
  const { added, problems } = await ok('PUT', `/api/library/trays/${id}`, more);
  assert.deepEqual(problems, []);
  return added[0];
}
const inside = (x, y, a, b, c, d) => x > a && x < c && y > b && y < d;
const CLEAR = [0, 0, 0, 0];
// A cart from the side, 600 points wide with 30 free ones on each side. Its body begins 80 points above the ground, and between body and ground there is air.
const cart = (more = () => null) => (x, y) => {
  for (const cx of [130, 470]) if (Math.hypot(x - cx, y - 240) < 60) return Math.hypot(x - cx, y - 240) < 38 ? [196, 196, 200, 255] : [34, 32, 32, 255];
  return inside(x, y, 30, 120, 570, 220) ? [60, 120, 170, 255] : more(x, y) ?? CLEAR;
};
const [wagon, can] = [await bring(painted('Cart.png', 600, 330, cart()), { type: 'vehicle' }), await bring(painted('Can.png', 90, 120, (x, y) => (inside(x, y, 5, 20, 85, 118) || inside(x, y, 25, 4, 65, 22) ? [90, 130, 80, 255] : CLEAR)), { type: 'prop' })];
const WHEELS = [{ x: 130 / 600, y: 240 / 330, r: 60 / 330 }, { x: 470 / 600, y: 240 / 330, r: 60 / 330 }];
await ok('PUT', `/api/library/${wagon.profile}/files/${wagon.asset}`, { wheels: WHEELS });
const { spots, ...place } = placesHere().find((p) => p.id === 'evening-hill');
let film;

test('the places that come with the app have a picture, a light, and spots that can be seen', () => {
  for (const p of placesHere()) {
    const folder = path.join(import.meta.dirname, '..', 'public', 'composite', 'places', p.id);
    assert.ok(fs.statSync(path.join(folder, p.picture)).size > 50e3, p.id);
    assert.equal(p.painted, 'ai', 'it says who has painted it');
    const scene = cleanScene({ view: p.view, light: p.light });
    assert.deepEqual([scene.view, scene.light], [p.view, { warm: 0, bright: 0, ...p.light }], 'a scene keeps all of it');
    const at = toPicture(p.view, p.spots.vehicle, 9 / 16);
    assert.ok(at.x > 0.2 && at.x < 0.8 && at.y > p.view.horizon && at.y < 0.8, `the vehicle stands at ${at.x} ${at.y}`);
  }
});

test('one request makes the opening out of the files that were chosen, and nothing in it moves by itself', async () => {
  film = await ok('POST', '/api/composites', { title: 'Meeting', meeting: { vehicle: wagon, fuel: can } });
  assert.equal(film.options.kind, 'composite');
  assert.equal(film.scenes.length, 1);
  const [{ composite: c }] = film.scenes;
  const [vehicle, fuel] = c.things;
  assert.equal(c.things.length, 2, 'only what was chosen');
  assert.deepEqual([vehicle.keys, vehicle.slope], [[{ t: 0, side: spots.vehicle.side, far: spots.vehicle.far }], spots.vehicle.slope], 'on the road, and aslant like it');
  assert.deepEqual([fuel.keys, fuel.sink, fuel.grass], [[{ t: 0, side: spots.fuel.side, far: spots.fuel.far }], spots.fuel.grass, true], 'in the grass, and it stands in it');
  assert.ok(vehicle.ignores && !vehicle.sway && !vehicle.acts && !vehicle.eyes, 'whoever is met stays as they are');
  assert.deepEqual(vehicle.cap, tankIn(film.kit[vehicle.asset]), 'the cap that is opened later is there from the first picture on, above its rear wheel');
  // The cart in its picture is 3.4 metres long, and the can is as high as one that fits a hand.
  const { box, height } = film.kit[vehicle.asset];
  near((vehicle.tall * 540) / (box[3] * height), 3.4, 0.02, 'its length');
  assert.equal(fuel.tall, 0.42);
  assert.deepEqual([c.view, c.light], [place.view, { warm: 0, bright: 0, ...place.light }]);
  assert.deepEqual([c.camera.kind, c.you.car, c.you.does.map((d) => d.what), c.sound.place], ['you', { side: 'right' }, ['wait', 'closer', 'say', 'wait'], 'wind']);
  assert.ok(place.wind > 0 && c.background.wind === place.wind, 'the grass moves in the wind that is heard there');
  // Nobody else is there, so nobody is thought up.
  assert.deepEqual(film.direction, { id: 'stranded', driver: null, vehicle: vehicle.asset, fuel: fuel.asset });
  // The place is a copy, painted by the AI model and marked like that, and the files of the person are copies too, byte for byte.
  const kit = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', film.id, 'kit');
  const back = film.kit[c.background.asset];
  assert.deepEqual([back.painted, back.place], ['ai', 'evening-hill']);
  assert.equal(sha(path.join(kit, back.id, place.picture)), sha(path.join(import.meta.dirname, '..', 'public', 'composite', 'places', 'evening-hill', place.picture)));
  for (const [asset, name] of [[vehicle.asset, 'Cart.png'], [fuel.asset, 'Can.png']]) {
    const copy = fs.readdirSync(path.join(kit, asset)).find((f) => f.startsWith('original-'));
    assert.equal(sha(path.join(kit, asset, copy)), sha(path.join(dir, name)), name);
  }
  // Two different moments of it look the same: neither of them has gone anywhere.
  const plan = planOf(getProject(film.id), getProject(film.id).scenes[0].composite);
  assert.ok(plan.seconds >= 4.5 && !plan.you.problems?.length, JSON.stringify(plan.you.problems));
});

test('without a vehicle there is nobody to meet, and the can may be missing', async () => {
  const none = await call('POST', '/api/composites', { meeting: {} });
  assert.deepEqual([none.status, none.body.error], [400, 'Choose the vehicle first.']);
  const before = (await ok('GET', '/api/projects')).length;
  assert.ok((await call('POST', '/api/composites', { meeting: { vehicle: { profile: 'nobody' } } })).status >= 400);
  assert.equal((await ok('GET', '/api/projects')).length, before, 'and no empty video is left behind');
  const alone = await ok('POST', '/api/composites', { meeting: { vehicle: { profile: wagon.profile } } });
  assert.deepEqual([alone.scenes[0].composite.things.length, alone.direction.fuel], [1, null], 'its place stays empty');
  assert.equal(alone.scenes[0].composite.things[0].cap, undefined, 'and nothing is laid over a vehicle that nobody fills up');
  // The next time the same ones are offered first.
  const last = await ok('GET', '/api/composites');
  assert.deepEqual(last, { who: null, vehicle: wagon.profile, fuel: null });
});

test('somebody who is drawn in the vehicle from the start is the one to meet as soon as their eyes are marked in it', async () => {
  const both = await bring(painted('Both.png', 600, 400, (x, y) => cart((a, b) => (inside(a, b, 250, -60, 310, 130) ? [230, 200, 160, 255] : null))(x, y - 70)), { type: 'vehicle', name: 'Somebody in a cart' });
  const made = await ok('POST', '/api/composites', { meeting: { vehicle: both, fuel: can } });
  assert.equal(made.direction.driver, null, 'the app can\'t know that by itself');
  await ok('PUT', `/api/library/${both.profile}/files/${both.asset}`, { eyes: [0.44, 0.49].map((x) => ({ x, y: 0.1, rx: 0.012, ry: 0.022, edge: [[-0.03, -0.045], [0.03, -0.045], [0.03, 0.045], [-0.03, 0.045]] })) });
  // The can has no eyes, so nothing changes with it.
  assert.equal((await ok('POST', `/api/projects/${made.id}/composite/fresh`, { asset: can.asset })).direction.driver, null);
  const now = await ok('POST', `/api/projects/${made.id}/composite/fresh`, { asset: both.asset });
  assert.deepEqual([now.direction.driver, now.direction.vehicle], [both.asset, both.asset]);
  assert.deepEqual(now.scenes[0].composite.things, made.scenes[0].composite.things, 'and nothing else of the opening changes');
  assert.equal((await ok('POST', '/api/composites', { meeting: { vehicle: both } })).direction.driver, both.asset, 'the next film knows it from the start');
});

test('somebody who is put into the seat in another way leaves the vehicle as large as it was, in every scene', async () => {
  // The same cart with somebody of blocks in it, once low and once with a tall hat, so that the whole picture is higher.
  const EYES = [0.44, 0.49].map((x) => ({ x, y: 0.12, rx: 0.012, ry: 0.022, edge: [[-0.03, -0.045], [0.03, -0.045], [0.03, 0.045], [-0.03, 0.045]] }));
  const seated = async (name, top) => {
    const high = 330 + top;
    const file = painted(name, 600, high, (x, y) => cart((a, b) => (inside(a, b, 250, -top + 4, 310, 130) ? [230, 200, 160, 255] : null))(x, y - top));
    const one = await bring(file, { profile: wagon.profile });
    const k = 330 / high;
    await ok('PUT', `/api/library/${wagon.profile}/files/${one.asset}`, { joined: { who: { profile: can.profile, asset: can.asset }, in: { profile: wagon.profile, asset: wagon.asset }, x: 0.8, y: 0, size: 0.5, cut: 0.5, high: 1 / k }, eyes: EYES, wheels: WHEELS.map((w) => ({ x: w.x, y: 1 - (1 - w.y) * k, r: w.r * k })) });
    return one;
  };
  const [low, tall] = [await seated('Low.png', 40), await seated('Tall.png', 200)];
  const made = await ok('POST', '/api/composites', { meeting: { vehicle: low, fuel: can } });
  assert.deepEqual([made.direction.driver, made.direction.vehicle], [low.asset, low.asset], 'both are one picture');
  assert.equal(made.kit[low.asset].eyes.length, 2);
  assert.equal(made.scenes[0].composite.things[0].eyes, undefined, 'whoever is met doesn\'t even blink');
  // Somebody has moved the cap to a certain spot of the cart, and there it stays.
  const spotOn = (project, thing) => { const { box: [bx, by, bw, bh], width, height } = project.kit[thing.asset]; return [(bx + thing.cap.x * bw) * width, (by + thing.cap.y * bh) * height - (height - 330)]; };
  made.scenes[0].composite.things[0].cap = { x: 0.12, y: 0.5 };
  await ok('PUT', `/api/projects/${made.id}`, { scenes: made.scenes });
  const cap = spotOn(made, made.scenes[0].composite.things[0]);
  // How long the cart itself is, in metres.
  const long = (project, thing) => { const a = project.kit[thing.asset]; return (thing.tall * 540) / (a.box[3] * a.height); };
  near(long(made, made.scenes[0].composite.things[0]), 3.4, 0.02);
  await ok('POST', `/api/projects/${made.id}/composite/scene`, { after: made.scenes[0].id });
  const changed = await ok('POST', `/api/projects/${made.id}/composite/seat`, { from: low.asset, ...tall });
  assert.equal(changed.scenes.length, 2);
  for (const s of changed.scenes) {
    const [thing] = s.composite.things;
    assert.equal(thing.asset, tall.asset);
    near(long(changed, thing), 3.4, 0.02, 'as long as before');
    assert.deepEqual([thing.keys[0].side, thing.keys[0].far], [spots.vehicle.side, spots.vehicle.far]);
    spotOn(changed, thing).forEach((v, i) => near(v, cap[i], 1, `its cap ${i ? 'down' : 'across'}`));
  }
  assert.deepEqual([changed.direction.driver, changed.direction.vehicle], [tall.asset, tall.asset]);
  assert.equal((await call('POST', `/api/projects/${made.id}/composite/seat`, { from: 'nothing', ...tall })).status, 404);
  near(tallFor(changed.kit[tall.asset], 3.4), changed.scenes[0].composite.things[0].tall, 0.01);
});

test('a picture that the AI copies from can stand in a scene too, and is taken only once', async () => {
  const { id } = await ok('POST', '/api/library', { type: 'prop', name: 'Lantern' });
  const file = painted('Lantern.png', 200, 300, (x, y) => (inside(x, y, 60, 40, 140, 280) ? [220, 180, 90, 255] : CLEAR));
  const { pictures } = await ok('POST', `/api/library/${id}/pictures`, fs.readFileSync(file), 'image/png');
  const stored = path.join(process.env.NOSTALGIA_DATA_DIR, 'library', id, pictures[0].file);
  const was = sha(stored);
  const first = await ok('POST', `/api/library/${id}/files/from`, { picture: pictures[0].file });
  assert.equal(first.assets.length, 1);
  assert.equal(first.assets[0].reference, pictures[0].file);
  // Asked for again it is the same file, also after somebody has put it aside.
  assert.equal((await ok('POST', `/api/library/${id}/files/from`, { picture: pictures[0].file })).asset, first.asset);
  await ok('DELETE', `/api/library/${id}/files/${first.asset}`, {});
  const again = await ok('POST', `/api/library/${id}/files/from`, { picture: pictures[0].file });
  assert.deepEqual([again.asset, again.assets.length, again.assets[0].away], [first.asset, 1, undefined]);
  assert.equal(sha(stored), was, 'the picture itself stays as it is');
  assert.equal((await call('POST', `/api/library/${id}/files/from`, { picture: '../profile.json' })).status, 404);
  // In the window it is offered once and not twice, and whoever was there the last time comes first.
  const library = await ok('GET', '/api/library');
  const props = choicesOf(library, 'prop');
  assert.deepEqual(props.map((c) => c.name).sort(), ['Can', 'Lantern']);
  assert.equal(firstOf(props, id).name, 'Lantern');
  assert.equal(firstOf(props, 'gone').profile.id, props[0].profile.id);
  const vehicles = choicesOf(library, 'vehicle');
  assert.equal(vehicles.filter((c) => c.joined).length, 2);
  assert.equal(firstOf(vehicles, wagon.profile).joined, false, 'one without anybody in it first');
  assert.equal(firstOf([], 'x'), null);
});

test('an opening that was begun with an older version gets the lean to the window too, as long as nobody has made or changed it', async () => {
  // The steps as those versions wrote them, with whatever somebody has done since then.
  const OLDER = [{ id: 'first', what: 'wait', seconds: 1.9 }, { id: 'words', what: 'say', wait: false }, { id: 'then', what: 'wait', seconds: 2.1 }];
  const begun = async (change = () => {}) => {
    const { id } = await ok('POST', '/api/composites', { title: 'From before', meeting: { vehicle: wagon, fuel: can } });
    const p = getProject(id);
    const [s] = p.scenes;
    s.composite = cleanScene({ ...s.composite, you: { ...s.composite.you, does: OLDER } });
    s.composite.seconds = Math.ceil(planOf(p, s.composite).you.seconds * 10) / 10;
    change(p, s);
    return saveProject(p);
  };
  const stepsOf = (p) => p.scenes[0].composite.you.does.map((d) => d.what);
  const plain = await begun();
  const spoken = await begun((p, s) => { s.composite = timed(p, s.composite, { words: 'Is it you there?', long: 2.6 }); });
  const others = [await begun((p, s) => { s.composite.you.does[0].seconds = 3; s.composite.seconds = 6.4; }), await begun((p, s) => { s.composite.seconds = 9; }), await begun((p, s) => { p.media = { [s.id]: { clips: [{ file: 'clip.mp4' }] } }; }), await begun((p, s) => { s.composite.you.does.pop(); })];
  leanCloser();
  for (const before of [plain, spoken]) {
    const now = getProject(before.id);
    const [a, b] = [before.scenes[0], now.scenes[0]];
    assert.deepEqual(stepsOf(now), ['wait', 'closer', 'say', 'wait']);
    assert.deepEqual(b.composite.you.does[2], a.composite.you.does[1], 'the words stay as they were');
    const [was, is] = [planOf(before, a.composite), planOf(now, b.composite)];
    near(is.you.says, was.you.says, 0.02, 'and so does their moment,');
    near(b.sayAt, is.you.says + 0.1, 0.011, 'the voice begins there,');
    assert.equal(b.durationSec, b.composite.seconds);
    const [begins, began, ends, ended] = [eyesOf(is, 0), eyesOf(was, 0), eyesOf(is, is.seconds), eyesOf(was, was.seconds)];
    assert.deepEqual(begins, began, 'the first picture is the same one');
    for (const [k, most] of [['x', 0.004], ['y', 0.004], ['z', 0.004], ['yaw', 0.2], ['pitch', 0.2], ['roll', 0.2]]) near(ends[k], ended[k], most, `${k} at the end`); // they breathe on, and longer words take longer
    near(is.seconds, was.seconds, before === plain ? 0.01 : 1, 'its length'); // they only sit back when their words are over
    const moved = (plan) => Math.hypot(...['x', 'z'].map((k) => eyesOf(plan, 3.5)[k] - eyesOf(plan, 0)[k]));
    assert.ok(moved(was) < 0.004 && moved(is) > 0.03, `they come closer in between: ${moved(was)} and now ${moved(is)}`);
    const { you: { does, ...you }, seconds, ...rest } = b.composite;
    const { you: { does: _, ...mine }, seconds: long, ...theirs } = a.composite;
    assert.deepEqual([rest, you], [theirs, mine], 'nothing else about it is different');
  }
  assert.equal(getProject(plain.id).scenes[0].composite.seconds, plain.scenes[0].composite.seconds, 'it is as long as before');
  for (const p of others) assert.deepEqual(getProject(p.id).scenes, p.scenes);
  const now = JSON.stringify(getProject(plain.id));
  leanCloser();
  assert.equal(JSON.stringify(getProject(plain.id)), now, 'and it happens once');
  for (const { id } of [plain, spoken, ...others]) deleteProject(id);
});

test('of several pictures of somebody the window begins with one that shows them whole, and not with a face', async () => {
  const { id } = await ok('POST', '/api/library', { type: 'character', name: 'Ria' });
  const sizes = [[220, 250], [180, 350], [170, 400]];
  let pictures;
  for (const [w, h] of sizes) ({ pictures } = await ok('POST', `/api/library/${id}/pictures`, fs.readFileSync(painted(`Ria ${w}.png`, w, h, (x, y) => (inside(x, y, 20, 20, w - 20, h - 20) ? [90, 160, 90, 255] : CLEAR))), 'image/png'));
  const choices = choicesOf(await ok('GET', '/api/library'), 'character').filter((c) => c.profile.id === id);
  const shapes = new Map(choices.map((c, i) => [c.key, sizes[i][1] / sizes[i][0]]));
  assert.equal(firstOf(choices, id, shapes).picture, pictures[1].file);
  assert.equal(firstOf(choices, id).picture, pictures[0].file, 'as long as nobody knows how large they are');
  assert.equal(firstOf(choices.slice(0, 1), id, shapes).picture, pictures[0].file, 'a face is better than nothing');
  // Whoever has used the face in a scene before begins with it again.
  await ok('POST', `/api/library/${id}/files/from`, { picture: pictures[0].file });
  const used = choicesOf(await ok('GET', '/api/library'), 'character').filter((c) => c.profile.id === id);
  assert.equal(firstOf(used, id, shapes).asset?.reference, pictures[0].file);
  // A vehicle is needed from the side, so one that is wider than high comes first.
  const front = { key: 'a', profile: { id: 'v', type: 'vehicle' }, picture: 'front.png' };
  const side = { ...front, key: 'b', picture: 'side.png' };
  assert.equal(firstOf([front, side], 'v', new Map([['a', 0.95], ['b', 0.73]])), side);
});

test('how somebody has placed it is kept: slope, turned, tipped, its shadow and its haze', () => {
  const [t] = cleanScene({ things: [{ id: 't1', asset: 'a1', tall: 2, keys: [{ t: 0, side: 0, far: 5 }], slope: 8.5, yaw: 120, tip: -200, ignores: true, shade: { much: 5, long: -1, soft: 0.4, more: 1 }, look: { haze: 0.2, much: 0.4, bright: -9 } }] }).things;
  assert.deepEqual([t.slope, t.yaw, t.tip, t.ignores, t.shade, t.look], [8.5, 75, -45, true, { much: 2, long: 0, soft: 0.4 }, { bright: -1, much: 0.4, haze: 0.2 }]);
  const [plain] = cleanScene({ things: [{ id: 't1', asset: 'a1', tall: 2, keys: [{ t: 0, side: 0, far: 5 }], slope: 0, yaw: 0, ignores: 'yes', shade: {} }] }).things;
  for (const k of ['slope', 'yaw', 'tip', 'ignores', 'shade']) assert.equal(plain[k], undefined, `${k} is only kept when it says something`);
  assert.deepEqual(cleanScene({ light: { car: { much: 3, bright: 0.2, x: 1 } } }).light.car, { much: 1, bright: 0.2 });
  assert.equal(cleanScene({}).light.car, undefined);
});

test('a vehicle stands on the slope with both wheels, and it is dark below it', { skip: BROWSER ? false : 'no browser here that draws' }, async () => {
  const [w, h] = [540, 960];
  const project = getProject(film.id);
  // The place as a plain grey hill, so that every point says what lies on it, and seen from beside the car.
  const grey = await bring(painted('Grey.png', 270, 480, (_, y) => (y < 211 ? [150, 150, 150, 255] : [120, 120, 120, 255])), { type: 'place' });
  const made = await ok('POST', '/api/composites', { title: 'Grey', uses: [wagon], background: grey, seconds: 2 });
  const c = structuredClone(made.scenes[0].composite);
  const [thing] = c.things;
  Object.assign(c, { view: place.view, camera: { kind: 'still' }, light: { side: 0, high: 60, shadow: 0.45, blur: 0.6, much: 0, haze: 0, grain: 0, bright: 0, warm: 0 } });
  Object.assign(thing, { tall: project.scenes[0].composite.things[0].tall, keys: [{ t: 0, side: 0, far: 6 }], slope: 8.5, sway: undefined });
  await ok('PUT', `/api/projects/${made.id}`, { part: true, scenes: [{ id: made.scenes[0].id, composite: c }] });
  const file = await stillAt(getProject(made.id), 0, path.join(dir, 'slope.png'), { width: w, height: h });
  const { stdout } = spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 });
  const at = (x, y) => [...stdout.subarray((Math.round(y) * w + Math.round(x)) * 4, (Math.round(y) * w + Math.round(x)) * 4 + 3)];
  // Where a point of the cart is seen: metres along it from its middle, and above the ground.
  const seen = (along, high) => { const a = (8.5 * Math.PI) / 180; const p = toPicture(place.view, { side: Math.cos(a) * along - Math.sin(a) * high, above: Math.sin(a) * along + Math.cos(a) * high, far: 6 }, w / h); return [p.x * w, p.y * h]; };
  const metre = 3.4 / 540;
  const dark = (p) => Math.max(...p) < 60;
  for (const wheel of [130, 470]) {
    const along = (wheel - 300) * metre;
    assert.ok(dark(at(...seen(along, 12 * metre))), `the tyre at ${wheel}: ${at(...seen(along, 12 * metre))}`);
    assert.ok(at(...seen(along, -14 * metre))[0] > 45, `below it there is ground: ${at(...seen(along, -14 * metre))}`);
  }
  // Below its body the ground is much darker than beside it, darkest close to the body, and nothing ends with a hard line.
  const [under, front, beside] = [seen(0, 60 * metre), seen(0, 4 * metre), seen(-2.6, 30 * metre)].map((p) => at(...p)[0]);
  assert.ok(under < 0.6 * beside && under < front && front < beside, `${under} ${front} ${beside}`);
  let steepest = 0;
  for (let x = -2.6; x < -1.75; x += 0.02) steepest = Math.max(steepest, Math.abs(at(...seen(x, -0.12))[0] - at(...seen(x + 0.02, -0.12))[0]));
  assert.ok(steepest <= 9, `the shadow is soft at its ends too: ${steepest}`);
});

test('first a yes to the opening beside the originals, then the movement test, and nothing is filmed on the way', { skip: BROWSER ? false : 'no browser here that draws' }, async () => {
  const now = () => ok('GET', `/api/projects/${film.id}`);
  const over = async () => { for (;;) { const run = (await ok('GET', '/api/status')).runs.find((r) => r.projectId === film.id); if (!run || !['queued', 'running'].includes(run.status)) { assert.ok(!run?.error, run?.error); return; } await new Promise((r) => { setTimeout(r, 50); }); } };
  assert.deepEqual((await now()).steps, { opening: false, movement: null, ready: false });
  assert.equal((await ok('GET', `/api/projects/${(await ok('POST', '/api/composites', { title: 'Without a plan' })).id}`)).steps, null);
  // The button on the page. It draws the first picture and asks.
  await ok('POST', `/api/projects/${film.id}/runs`, { kind: 'pictures' });
  await over();
  const asked = await now();
  assert.deepEqual(asked.asks.map((a) => [a.about, a.scene]), [['look', film.scenes[0].id]]);
  const names = asked.asks[0].originals.map((o) => o.name);
  assert.ok(names.includes('Cart') && names.includes('Can'), names.join());
  assert.equal(asked.steps.opening, false);
  // The can is found later. That it can't be seen yet is no mistake.
  assert.deepEqual(asked.asks[0].checks.filter((x) => /Can/.test(x.text)), [{ level: 'info', text: 'Can is there already, outside of this view. You find it in a later scene.' }]);
  // After the yes there is still no film of it.
  await ok('POST', `/api/projects/${film.id}/approval/${asked.asks[0].id}`, { answer: 'yes' });
  await over();
  const agreed = await now();
  assert.deepEqual([agreed.asks, agreed.steps, agreed.exports], [[], { opening: true, movement: null, ready: false }, []]);
  assert.ok(!getProject(film.id).media?.[film.scenes[0].id]?.clips.length, 'nothing was filmed');
  // The way that they keep in the movement test.
  const folder = path.join(process.env.NOSTALGIA_DATA_DIR, 'motion-test');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'roadside.json'), JSON.stringify({ versions: {}, saved: { id: 'c', way: 'real' } }));
  assert.deepEqual((await now()).steps, { opening: true, movement: 'c', ready: true });
  // Whoever moves the vehicle afterwards is asked once more. What is only heard doesn't matter.
  const c = structuredClone(agreed.scenes[0].composite);
  await ok('PUT', `/api/projects/${film.id}`, { part: true, scenes: [{ id: film.scenes[0].id, composite: { ...c, sound: { ...c.sound, much: 0.3 } } }] });
  assert.equal((await now()).steps.opening, true);
  c.things[0].keys[0].far += 1;
  const moved = await ok('PUT', `/api/projects/${film.id}`, { part: true, scenes: [{ id: film.scenes[0].id, composite: c }] });
  assert.deepEqual(moved.steps, { opening: false, movement: 'c', ready: false });
});

test('the movement test takes the opening that somebody has said yes to, with everything where it stands', async () => {
  const { approvedOpening, createFromOpening, seenIn } = await import('../src/roadside.js');
  const { eyesOf, filmWords } = await import('../src/motion-test.js');
  const { eyesOf: seenFrom } = await import('../public/composite/you.js');
  const { lookKey } = await import('../src/approval/look.js');
  const made = await ok('POST', '/api/composites', { title: 'The approved one', meeting: { vehicle: wagon, fuel: can } });
  const opening = getProject(made.id);
  assert.notEqual(approvedOpening()?.id, made.id, 'without a yes it is not taken');
  opening.approval = { looks: { [opening.scenes[0].id]: { key: lookKey(opening, opening.scenes[0]), pictures: [], said: 'yes' } } };
  saveProject(opening);
  assert.equal(approvedOpening().id, made.id);
  assert.equal((await ok('GET', '/api/move')).test.opening.taken, false);
  const project = await createFromOpening(opening, { eyes: eyesOf() });
  const [a, b] = [cleanScene(opening.scenes[0].composite), project.scenes[0].composite];
  assert.deepEqual([b.view, b.light, b.background, b.things], [a.view, a.light, a.background, a.things]);
  assert.ok(!project.direction && !b.you, 'it is a scene of its own');
  for (const t of b.things) for (const f of [project.kit[t.asset].shown ?? project.kit[t.asset].original[0].file]) assert.ok(fs.existsSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', project.id, 'kit', t.asset, f)));
  const plan = planOf(project, b);
  assert.ok(seenFrom(plan, 0).z > 0.5, 'the viewer stands beside the car');
  const [car, fuel] = b.things.map((t) => t.asset);
  const seen = seenIn(project);
  assert.ok(seen.first.includes(car) && !seen.first.includes(fuel) && seen.last.includes(fuel), 'the can is found at the end');
  // What isn't in the first picture is not said to look as it does there.
  const words = filmWords('a', 1, { vehicle: { first: true, last: false }, thing: { first: false, last: true } });
  assert.match(words, /The stranded vehicle looks exactly as in the first picture/);
  assert.match(words, /There the gas can stands in the grass, with the hills behind it/);
  // Beside its first picture stands everything that they brought, as it came. Of somebody who was put into the vehicle both, and not only the vehicle.
  const both = choicesOf(await ok('GET', '/api/library'), 'vehicle').find((c) => c.joined);
  const filled = getProject((await ok('POST', '/api/composites', { title: 'With a driver', meeting: { vehicle: { profile: both.profile.id, asset: both.asset.id }, fuel: can } })).id);
  const file = path.join(process.env.NOSTALGIA_DATA_DIR, 'motion-test', 'roadside.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const was = fs.existsSync(file) ? fs.readFileSync(file) : null;
  fs.writeFileSync(file, JSON.stringify({ versions: {}, project: filled.id }));
  const { originals } = (await ok('GET', '/api/move')).test;
  assert.deepEqual(originals.map((o) => o.name), ['Can', 'Cart', 'Can'], 'in here a can sits in the cart, and another one stands in the grass');
  for (const { url } of originals) assert.equal((await fetch(base + url)).status, 200, url);
  if (was) fs.writeFileSync(file, was); else fs.rmSync(file);
});

test('the scenes of its story are put together one after the other, and one that was left behind goes on from the scene before again', async () => {
  const { goesOn } = await import('../public/composite/stories.js');
  const { id } = await ok('POST', '/api/composites', { title: 'One after the other', meeting: { vehicle: wagon, fuel: can } });
  const at = `/api/projects/${id}/composite`;
  const film = () => getProject(id);
  const next = async () => (await ok('POST', `${at}/scene`, { story: true })).added;
  const second = await next();
  assert.deepEqual(film().scenes.map((s) => s.title), ['The opening', 'Getting out']);
  assert.equal(film().scenes[1].id, second);
  for (let n = 3; n <= 7; n += 1) await next();
  assert.deepEqual(film().scenes.map((s) => s.title), ['The opening', 'Getting out', 'Walking over', 'The can', 'Filling it up', 'The engine', 'It drives away']);
  const filled = planOf(film(), film().scenes[4].composite).you;
  assert.deepEqual([filled.caps?.length, filled.problems ?? []], [1, []], 'whoever fills it up opens its cap first');
  const over = await call('POST', `${at}/scene`, { story: true });
  assert.deepEqual([over.status, over.body.error], [409, 'All scenes of this film are there already.']);

  // The vehicle is placed a little further to the side in the second scene. The third one goes on from there again with one request, and nothing else changes.
  const { scenes } = film();
  scenes[1].composite.things[0].keys[0].side += 0.4;
  await ok('PUT', `/api/projects/${id}`, { scenes });
  assert.equal(goesOn(film(), 2), false);
  const before = film().scenes[2];
  await ok('POST', `${at}/again`, { scene: before.id });
  const after = film().scenes[2];
  assert.equal(goesOn(film(), 2), true);
  near(after.composite.things[0].keys[0].side, before.composite.things[0].keys[0].side + 0.4, 0.011);
  assert.deepEqual([after.title, after.composite.you.does, after.composite.seconds], [before.title, before.composite.you.does, before.composite.seconds]);
  assert.equal(film().scenes.length, 7);
  assert.equal((await call('POST', `${at}/again`, { scene: film().scenes[0].id })).status, 400);
});

test('of the seven scenes of its story only the ones ask beforehand in which something is seen for the first time', async () => {
  const { hasYes, momentsOf } = await import('../src/approval/look.js');
  const { whatGoesIn } = await import('../src/approval/index.js');
  const { compositeKey, drawnKey } = await import('../src/composite/film.js');
  const { addVersion, mediaDir } = await import('../src/shot-files.js');
  const { say } = await import('../src/review.js');
  const { id } = await ok('POST', '/api/composites', { title: 'One yes after the other', meeting: { vehicle: wagon, fuel: can } });
  const film = () => getProject(id);
  // Somebody sits in the cart, and their eyes are marked, so the story can let them look to the side.
  const opening = film();
  opening.kit[wagon.asset].eyes = [0.44, 0.5].map((x) => ({ x, y: 0.42, rx: 0.012, ry: 0.022, edge: [[-0.03, -0.045], [0.03, -0.045], [0.03, 0.045], [-0.03, 0.045]] }));
  saveProject(opening);
  // A scene is filmed, and they look at it and say yes. In here that is a file with nothing in it.
  const kept = (n) => {
    const project = film();
    const scene = project.scenes[n - 1];
    const file = `clip-${n}.mp4`;
    fs.mkdirSync(mediaDir(id), { recursive: true });
    fs.writeFileSync(path.join(mediaDir(id), file), 'made');
    addVersion(project, scene.id, 'clip', { key: compositeKey(project, scene), drawn: drawnKey(project, scene), file, seconds: scene.composite.seconds });
    say(project, scene, { state: 'kept' });
    saveProject(project);
  };
  const asked = [];
  for (let n = 1; n <= 7; n += 1) {
    if (n > 1) await ok('POST', `/api/projects/${id}/composite/scene`, { story: true });
    const project = film();
    const scene = project.scenes[n - 1];
    if (!hasYes(project, scene)) asked.push([scene.title, momentsOf(planOf(project, cleanScene(scene.composite))).moments.map((m) => [...m.shows, ...(m.looks ?? []).map((who) => `${who} looks to the side`)])]);
    kept(n);
  }
  assert.deepEqual(asked, [['The opening', [['Cart']]], ['The can', [['Cart'], ['Can']]], ['The engine', [['Cart'], ['Cart', 'Cart looks to the side']]]]);
  // The hill came with the app, and so did its pictures from other spots. Nothing of theirs is in them, so they are told in words and need no picture.
  const [place] = (await whatGoesIn(film(), film().scenes[2].id)).pieces;
  assert.match(place.says.join(' '), /It is not your picture\..* Where the viewer walks on or turns their head, \d+ more pictures of the same place are used\. They came with it, and an AI has painted them too\./);
});
