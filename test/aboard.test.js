// Somebody in the seat of a vehicle: two flat pictures become one, with what is below the door hidden and everything that was marked in them moved along.
// And the wheels that the app finds by itself. All shapes are drawn here: a plain cart, a plain figure of blocks, and a crate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanJoined, drawAboard, eyesAboard, frameAboard, guessAboard, openingOf, pictureIn, pointsAboard, readyAboard, toWhole, touchedUp, twoIn, wheelsAboard } from '../public/composite/aboard.js';
import { findWheels } from '../public/composite/find-wheels.js';

const CLEAR = [0, 0, 0, 0];
const pixels = (width, height, at) => { const data = new Uint8ClampedArray(width * height * 4); for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) data.set(at(x + 0.5, y + 0.5), (y * width + x) * 4); return { data, width, height }; };
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const inside = (x, y, a, b, c, d) => x > a && x < c && y > b && y < d;

// A cart that is seen from the side and looks to the right: a low door from 200 to 380 whose edge is at 150, a bonnet before it and a bed behind it, a thin
// post and an antenna, and two wheels.
const WHEELS = [{ x: 130, y: 240, r: 60 }, { x: 470, y: 240, r: 60 }];
const wheelAt = (x, y, { x: cx, y: cy, r }) => { const d = Math.hypot(x - cx, y - cy) / r; return d > 1 ? null : d > 0.62 ? [34, 32, 32, 255] : Math.abs(Math.sin(4 * Math.atan2(y - cy, x - cx))) < 0.25 ? [90, 90, 96, 255] : [196, 196, 200, 255]; };
const cart = (x, y) => WHEELS.map((w) => wheelAt(x, y, w)).find(Boolean)
  ?? (inside(x, y, 200, 150, 380, 220) || inside(x, y, 380, 110, 570, 220) || inside(x, y, 30, 120, 200, 220) ? [60, 120, 170, 255]
    : inside(x, y, 384, 50, 391, 112) || inside(x, y, 60, 8, 64, 124) ? [30, 30, 30, 255] : CLEAR);
const CART = pixels(600, 330, cart);
const mirrored = pixels(600, 330, (x, y) => cart(600 - x, y));
// Somebody who stands, with one arm forward.
const figure = (x, y) => (inside(x, y, 60, 10, 130, 84) ? [230, 200, 160, 255] : inside(x, y, 66, 84, 122, 190) ? [90, 150, 90, 255] : inside(x, y, 120, 104, 176, 122) ? [230, 200, 160, 255] : inside(x, y, 70, 190, 118, 300) ? [70, 70, 110, 255] : CLEAR);
const FIGURE = pixels(190, 310, figure);

test('where somebody sits in a vehicle is found by what stands above its door', () => {
  const place = openingOf(CART);
  near(place.from, 200, 6, 'where it begins'); near(place.to, 380, 8, 'where it ends');
  near(place.edge, 150, 2, 'its edge');
  assert.ok(place.sure && place.floor >= 218, JSON.stringify(place));
  assert.equal(openingOf(pixels(20, 20, () => CLEAR)), null, 'nothing is in an empty picture');
  // A crate has no such place, so it is only a guess.
  assert.ok(openingOf(pixels(200, 120, (x, y) => (inside(x, y, 10, 10, 190, 110) ? [150, 110, 60, 255] : CLEAR))));
});

test('the first guess: in the rear part of the opening, hips below the edge of the door, and as large as somebody next to it', () => {
  const guess = guessAboard(CART, FIGURE);
  const [w, h] = [190 / 310, 1 / 330];
  // Where a point of the figure is then, in points of the cart.
  const at = (x, y) => [(guess.x + (x / 190 - 0.5) * guess.size * w) / h, (guess.y + (y / 310 - 0.5) * guess.size) / h];
  const [middle, hips] = at(94, 190);
  assert.ok(middle > 205 && middle < 300, `the body is at ${middle}`);
  assert.ok(hips > 150 && hips < 200, `the hips are at ${hips}`);
  const [, head] = at(94, 10);
  assert.ok(head < 90 && head > -60, `the head ends at ${head}`);
  near(guess.cut / h, 171, 8, 'below that nothing is seen of them');
  assert.ok(guess.sure && !guess.turn);
  // A vehicle that looks to the left: the same the other way round.
  const other = guessAboard(mirrored, FIGURE, { turn: true });
  assert.equal(other.turn, true);
  near(other.size, guess.size, 0.02); near(600 / 330 - other.x, guess.x, 0.06, 'mirrored');
});

test('what is saved of it, and what is left out', () => {
  const [who, into] = [{ profile: 'p1', asset: 'a1' }, { profile: 'p2', asset: 'a2' }];
  assert.deepEqual(cleanJoined({ who, in: into, x: 1, y: 0.2, size: 0.5, cut: 0.7, tilt: 0, turn: false, more: 'no' }), { who, in: into, x: 1, y: 0.2, size: 0.5, cut: 0.7 });
  assert.deepEqual(cleanJoined({ who, in: into, x: 99, y: 'z', size: 0, cut: 0.7, tilt: 200, turn: true, front: true, high: 1.4 }), { who, in: into, x: 8, y: 0.3, size: 0.02, cut: 0.7, tilt: 90, turn: true, front: true, high: 1.4 });
  for (const bad of [null, 'x', {}, { who }, { who, in: { profile: '../x', asset: 'a' } }]) assert.equal(cleanJoined(bad), null);
  // The names of the two pictures that were taken, and nothing that would lead out of a folder.
  const seat = { x: 1, y: 0.2, size: 0.5, cut: 0.7 };
  const named = { who: { ...who, file: 'cut-mk0a1b2cxyz.png' }, in: { ...into, file: 'original-Cart.png' }, ...seat };
  assert.deepEqual(cleanJoined(named), named);
  for (const file of ['../../secret', 'a/b.png', '.hidden', '', 7, null]) assert.deepEqual(cleanJoined({ ...named, who: { ...who, file } }), { ...named, who }, `${file}`);
});

test('a cut-out that was corrected after both were put together is noticed, and one that was not is taken as it is', () => {
  const at = (iso) => `cut-${Date.parse(iso).toString(36).padStart(8, '0')}abc.png`;
  const [first, second] = [at('2026-12-30T10:00:00Z'), at('2026-12-30T12:00:00Z')];
  const seat = { x: 0.8, y: 0.2, size: 0.9, cut: 0.52 };
  const photo = (id, more) => ({ id, original: [{ file: `original-${id}.png` }], alpha: true, ...more });
  const cartFile = photo('cart');
  // As the library has them: somebody with these steps of cutting, and the vehicle with the pictures of both.
  const library = (figureFile, ...both) => [{ id: 'people', assets: [figureFile] }, { id: 'cars', assets: [cartFile, ...both] }];
  const both = (id, whoFile, more = {}) => ({ id, addedAt: '2026-12-30T11:00:00.000Z', joined: { who: { profile: 'people', asset: 'figure', ...(whoFile && { file: whoFile }) }, in: { profile: 'cars', asset: 'cart', ...(whoFile && { file: 'original-cart.png' }) }, ...seat, high: 1.2 }, ...more });
  const once = photo('figure', { shown: first, cuts: [null] });
  const twice = photo('figure', { shown: second, cuts: [null, { file: first }] });
  const known = both('b1', first);
  assert.deepEqual([touchedUp(library(once, known), known), touchedUp(library(twice, known), known)], [[], ['who']]);
  // One from before the names were kept: a cut that was made after it can't be in it, so it was the step before that one.
  const older = both('b0', null);
  assert.deepEqual([touchedUp(library(once, older), older), touchedUp(library(twice, older), older)], [[], ['who']]);
  assert.equal(pictureIn(older, 'who', twice), first);
  assert.equal(pictureIn(older, 'in', cartFile), 'original-cart.png');
  // Lying down when it came in, and cut out only later: then the upright copy is in it. When not even that is known, nothing is said for certain.
  assert.equal(pictureIn(older, 'who', photo('figure', { upright: 'upright.png', shown: second, cuts: [null] })), 'upright.png');
  assert.equal(pictureIn(older, 'who', photo('figure', { shown: second, cuts: [] })), null);
  // A see-through picture whose colours were saved for one certain screen: since then the app works with a copy of it, see src/screen-colours.js. That is no other picture.
  const cameClear = both('b4', 'original-figure.png');
  assert.deepEqual([touchedUp(library(photo('figure'), cameClear), cameClear), touchedUp(library(photo('figure', { upright: 'upright.png', shown: 'upright.png' }), cameClear), cameClear)], [[], []]);
  assert.deepEqual(touchedUp(library(once, cameClear), cameClear), ['who'], 'cut out since then');
  // Its colours were put right by the app itself, in every step, see mendColours in src/shelf.js. Of an older picture of both it is known that it has the one from before.
  const third = at('2026-12-30T15:00:00Z');
  const mended = photo('figure', { upright: 'upright.png', shown: third, cut: { file: third, was: first }, cuts: [null] });
  for (const one of [known, older]) assert.deepEqual([touchedUp(library(mended, one), one), pictureIn(one, 'who', mended)], [['who'], first]);
  assert.equal(pictureIn(older, 'who', { ...mended, cut: { file: third, was: second }, cuts: [null, { file: at('2026-12-30T14:59:00Z'), was: first }] }), first, 'corrected by somebody in between');
  // Somebody who went back to the whole picture in the library doesn't want that in a seat.
  assert.deepEqual(touchedUp(library(photo('figure', { alpha: false }), known), known), []);
  // One of the two is gone: nothing can be put together, and nothing is said.
  assert.deepEqual([twoIn([{ id: 'cars', assets: [cartFile] }], known), touchedUp([{ id: 'cars', assets: [cartFile] }], known), twoIn(library(once), { joined: null })], [null, [], null]);
  assert.deepEqual(Object.entries(twoIn(library(twice, known), known)).map(([part, { profile, asset }]) => [part, profile.id, asset.id]), [['who', 'people', 'figure'], ['in', 'cars', 'cart']]);

  // What can be taken as it is: the same two in the same place, and nothing newer in the library.
  const now = { who: { profile: 'people', asset: 'figure' }, in: { profile: 'cars', asset: 'cart' }, ...seat };
  const all = [cartFile, known, both('b2', second), both('b3', second)];
  assert.equal(readyAboard(library(once, known), [cartFile, known], now)?.id, 'b1');
  assert.equal(readyAboard(library(twice, known), [cartFile, known], now), null, 'the older one is not taken any more');
  assert.equal(readyAboard(library(twice, ...all.slice(1)), all, now).id, 'b3', 'the newest one');
  assert.equal(readyAboard(library(twice, ...all.slice(1)), all, now, 'b2').id, 'b2', 'the one that is there already');
  assert.equal(readyAboard(library(twice, ...all.slice(1)), all, { ...now, x: 0.81 }), null, 'they sit somewhere else');
});

// What a canvas would do with a picture: where each of its corners ends up, and in which order everything is drawn.
function recorded(place, points) {
  const all = [];
  let [m, clip] = [[1, 0, 0, 1, 0, 0], null];
  const kept = [];
  const times = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  let rect = null;
  const pen = {
    canvas: { width: points.width, height: points.height }, clearRect() {}, setTransform: (...n) => { m = n; }, save: () => kept.push([m, clip]), restore: () => { [m, clip] = kept.pop(); }, beginPath() {}, rect: (...r) => { rect = r; }, clip: () => { clip = rect; },
    translate: (x, y) => { m = times(m, [1, 0, 0, 1, x, y]); }, rotate: (a) => { m = times(m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]); }, scale: (x, y) => { m = times(m, [x, 0, 0, y, 0, 0]); },
    drawImage: (image, x, y, w, h) => { const now = m; all.push({ image, clip, at: (u, v) => { const [a, b] = [x + u * w, y + v * h]; return [now[0] * a + now[2] * b + now[4], now[1] * a + now[3] * b + now[5]]; } }); },
  };
  const both = { vehicle: { width: 600, height: 330 }, rider: { width: 190, height: 310 } };
  drawAboard(pen, both, place, points);
  return { all, both };
}

test('both become one picture: the vehicle in front, nothing cut off above, and what was marked goes along', () => {
  for (const more of [{}, { turn: true }, { tilt: -14 }, { tilt: 20, turn: true }, { front: true }]) {
    const place = { x: 0.8, y: 0.2, size: 0.9, cut: 0.52, ...more };
    const points = pointsAboard(place, { width: 600, height: 330 }, { width: 190, height: 310 });
    const [left, top, right, bottom] = points.frame;
    assert.ok(top < 0 && left === 0 && right >= 600 / 330 && bottom === 1, `the head has room: ${points.frame}`);
    near(points.width / points.height, (right - left) / (bottom - top), 0.01);
    assert.ok(points.k >= 330, 'the vehicle keeps all its points');
    const { all, both } = recorded(place, points);
    assert.deepEqual(all.map((d) => d.image), more.front ? [both.vehicle, both.rider] : [both.rider, both.vehicle], 'what is drawn first is behind');
    const rider = all.find((d) => d.image === both.rider);
    near(rider.clip[3], (0.52 - top) * points.k, 0.01, 'below that line nothing is seen');
    // The sums for marked points say the same as the canvas.
    const to = toWhole(points, place, 600 / 330, 190 / 310);
    for (const [u, v] of [[0, 0], [1, 0], [0.3, 0.8], [0.9, 0.2]]) {
      const [a, b] = [rider.at(u, v), to.ofRider([u, v])];
      near(a[0] / points.width, b[0], 2e-3); near(a[1] / points.height, b[1], 2e-3);
      const [c, d] = [all.find((x) => x.image === both.vehicle).at(u, v), to.ofVehicle([u, v])];
      near(c[0] / points.width, d[0], 2e-3); near(c[1] / points.height, d[1], 2e-3);
    }
    const [wheel] = wheelsAboard([{ x: 130 / 600, y: 240 / 330, r: 60 / 330 }], points, place, 600 / 330, 190 / 310);
    near(wheel.r * points.height, 60 * (points.k / 330), 0.5, 'a wheel stays as large as it was');
    // An eye: its upper lid stays the upper one, from the left to the right.
    const eye = { x: 0.6, y: 0.15, rx: 0.02, ry: 0.015, right: 2, edge: [[-0.03, 0], [0, -0.02], [0.03, 0], [0.01, 0.015], [-0.01, 0.015]] };
    const [moved] = eyesAboard([eye], points, place, 600 / 330, 190 / 310);
    assert.equal(moved.edge.length, 5);
    if (!more.tilt) assert.ok(moved.edge[0][0] < moved.edge[1][0] && moved.edge[1][0] < moved.edge[2][0] && moved.edge[1][1] < 0 && moved.edge[3][1] > 0 && moved.edge[3][0] > moved.edge[4][0], JSON.stringify(moved.edge));
    near(moved.rx / eye.rx, (0.9 * points.k) / points.height, 1e-3);
  }
  // Somebody who is small enough makes the picture no larger.
  assert.deepEqual(frameAboard({ x: 0.8, y: 0.4, size: 0.5, cut: 0.6 }, 600 / 330, 190 / 310), [0, 0, 600 / 330, 1]);
});

test('the wheels of a flat picture are found, and nothing round in a thing without any', () => {
  for (const [picture, wanted] of [[CART, WHEELS], [mirrored, WHEELS.map((w) => ({ ...w, x: 600 - w.x })).reverse()]]) {
    const found = findWheels(picture);
    assert.equal(found.length, 2, JSON.stringify(found));
    found.forEach((w, i) => { near(w.x * 600, wanted[i].x, 2.5, 'x'); near(w.y * 330, wanted[i].y, 2.5, 'y'); near(w.r * 330, wanted[i].r, 2.5, 'r'); });
  }
  assert.deepEqual(findWheels(pixels(300, 200, (x, y) => (inside(x, y, 20, 20, 280, 190) ? [150, 110, 60, 255] : CLEAR))), [], 'a crate');
  assert.deepEqual(findWheels(FIGURE), [], 'somebody who stands');
  assert.deepEqual(findWheels(pixels(40, 40, () => CLEAR)), [], 'an empty picture');
});
