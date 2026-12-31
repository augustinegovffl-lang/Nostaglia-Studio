// What of somebody who sits in the flat picture of a vehicle is left out when they are turned towards the viewer: only what would come out behind a part of the
// vehicle that also covers the edge at which they end. All shapes are plain ones.
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { leftOut, pointsLeftOut } from '../public/composite/behind.js';

const [W, H] = [400, 300];
const FLOOR = 240; // where the edge of the door is
const within = (a, b, c, d) => (x, y) => x > a && x < c && y > b && y < d;
const bar = ([a, b], [c, d], thick) => (x, y) => { const t = Math.min(1, Math.max(0, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))); return Math.hypot(x - a - t * (c - a), y - b - t * (d - b)) < thick / 2; };
const one = (...all) => (x, y) => all.some((f) => f(x, y));
const drawn = (shape) => Uint8Array.from({ length: W * H }, (_, i) => (shape((i % W) + 0.5, Math.floor(i / W) + 0.5) ? 255 : 0));
// A round head and a body that is as wide as the head, with its face in the middle at 200, 90.
const HEAD = (x, y) => Math.hypot(x - 200, y - 90) < 40;
const BODY = within(160, 125, 240, 300);
const AT = { face: [0.5, 0.3], neck: 126 / H, cut: FLOOR / H };
const DOOR = within(20, FLOOR, 380, 290);
// what: the parts of the vehicle above its door. more: what else of them the picture shows. Gives how much is left out at a point.
function out(what, more = () => false) {
  const picture = { width: W, height: H, who: drawn((x, y) => y < FLOOR && one(HEAD, BODY, more)(x, y)), ride: drawn(one(DOOR, ...what)) };
  const data = pointsLeftOut(picture, AT);
  return { picture, data, at: (x, y) => data[y * W + x] };
}
const HIGH = within(140, 100, 150, FLOOR); // the high back of a seat
const RIM = within(246, 190, 250, 225); // a steering wheel, seen from the side, and the column that it stands on
const COLUMN = bar([250, 206], [276, 242], 4);

test('behind the high back of their seat nobody comes out, and the edge is in the middle of it', () => {
  const { at } = out([HIGH]);
  for (const y of [135, 180, 238]) {
    for (const x of [0, 90, 138, 142]) assert.equal(at(x, y), 255, `${x}, ${y}`);
    for (const x of [148, 155, 200, 260, 399]) assert.equal(at(x, y), 0, `${x}, ${y}`);
  }
  // Their head and their hair may be wider than the seat, and right below them they are lost softly.
  for (const y of [40, 90, 125]) assert.equal(at(130, y), 0);
  assert.ok(at(130, 127) > 0 && at(130, 127) < at(130, 129) && at(130, 129) < 255);
  // The same the other way round, when they look to the left.
  const other = out([within(250, 100, 260, FLOOR)]);
  assert.deepEqual([other.at(258, 180), other.at(290, 180), other.at(252, 180), other.at(140, 180)], [255, 255, 0, 0]);
});

test('before a steering wheel, a low seat or a thin post their clothes are never cut off', () => {
  const none = (what, more, about) => { const { data } = out(what, more); assert.equal(data.findIndex((v, i) => v > 0 && i < FLOOR * W), -1, about); };
  none([], undefined, 'nothing but a door');
  // Not beside the wheel, and not in the gap between it, the column that it stands on and the door either.
  none([RIM, COLUMN], undefined, 'a wheel');
  none([RIM, COLUMN], within(230, 200, 262, 212), 'a hand that holds it');
  none([within(152, 185, 160, FLOOR)], undefined, 'a low seat');
  none([within(215, 40, 219, FLOOR)], undefined, 'a post before them');
  none([within(228, 40, 232, FLOOR)], undefined, 'a post before the end of their shoulder');
  none([within(240, 170, 262, 184)], undefined, 'a mirror that stands out in front of them');
});

test('each part of the vehicle counts by itself', () => {
  // A high seat and a wheel, as in most vehicles.
  const both = out([HIGH, RIM, COLUMN]);
  assert.deepEqual([both.at(100, 180), both.at(142, 180), both.at(255, 200), both.at(262, 235), both.at(320, 180)], [255, 255, 0, 0, 0]);
  // A bar that leans back behind a low seat: between the two of them they are seen, and behind the bar they aren't.
  const leaning = out([within(152, 185, 160, FLOOR), bar([138, FLOOR], [96, 96], 6)]);
  for (const [x, y, v] of [[140, 150, 0], [148, 200, 0], [70, 150, 255], [100, 200, 255], [156, 220, 0]]) assert.equal(leaning.at(x, y), v, `${x}, ${y}`);
  // The back of a seat that ends a little below their neck: the small step beside it is overlooked, more isn't.
  assert.equal(out([within(140, 134, 150, FLOOR)]).at(120, 180), 255);
  assert.equal(out([within(150, 150, 158, FLOOR)]).at(140, 180), 0);
  // An arm that the picture itself shows behind the seat goes on there. The rim of a coat that is hardly to be seen isn't one.
  const arm = out([HIGH], within(120, 170, 165, 200));
  assert.deepEqual([arm.at(130, 190), arm.at(100, 190)], [0, 0]);
  assert.equal(out([HIGH], within(137, 130, 165, FLOOR)).at(130, 190), 255);
});

// Vehicles that chance has put together, always the same ones: posts and bars, low and high, thin and thick.
function* byChance(many) {
  let seed = 7;
  const dice = (a, b) => { seed = (seed * 16807) % 2147483647; return a + ((b - a) * seed) / 2147483647; };
  for (let n = 0; n < many; n += 1) {
    const parts = Array.from({ length: Math.round(dice(1, 5)) }, () => { const [x, y] = [dice(60, 340), dice(60, 235)]; return dice(0, 1) < 0.5 ? within(x, y, x + dice(3, 24), FLOOR + 2) : bar([x, y], [x + dice(-50, 50), FLOOR + 2], dice(3, 12)); });
    yield out(parts, dice(0, 1) < 0.3 ? within(dice(100, 150), 180, 170, 196) : undefined);
  }
}

test('from wherever somebody looks, they are never cut off straight', () => {
  let [some, longest] = [0, 0];
  for (const { picture: { who, ride }, data } of byChance(80)) for (const wide of [1.2, 1.45, 1.7]) {
    // They are so many times as wide as in the picture there. How many points of them in a row are seen right above ones that are left out, with no part of the vehicle on them?
    const own = (x, y) => who[y * W + Math.floor(200 + (x + 0.5 - 200) / wide)] > 127 && ride[y * W + x] < 128;
    const gone = (x, y) => data[y * W + x] > 127;
    for (let y = 131; y < FLOOR - 1; y += 1) for (let [x, row] = [1, 0]; x < W - 1; x += 1) {
      if (own(x, y) && gone(x, y)) some += 1;
      row = own(x, y) && !gone(x, y) && [y - 1, y + 1].some((b) => own(x, b) && gone(x, b)) ? row + 1 : 0;
      longest = Math.max(longest, row);
    }
  }
  assert.ok(some > 5000, `${some} points of them are left out`);
  assert.ok(longest <= 4, `${longest} points in a row`);
});

test('what is left of them beside the top of a seat ends evenly, without steps', () => {
  // The top of this seat lies a bit below their neck. There they get narrower towards it, along a slanted line.
  const { picture, at } = out([within(140, 136, 150, FLOOR)]);
  const soft = leftOut(picture, AT);
  // For each row where exactly half of them is left out, seen from the seat outwards.
  const ends = (value) => { const rows = []; for (let y = 129; y < 135; y += 1) { let x = 139; while (x > 100 && value(x, y) < 127.5) x -= 1; const [a, b] = [value(x, y), value(x + 1, y)]; rows.push(x + (a - 127.5) / (a - b)); } return rows; };
  const bends = (rows) => Math.max(...rows.slice(2).map((v, i) => Math.abs(v - 2 * rows[i + 1] + rows[i])));
  const [before, now] = [ends(at), ends((x, y) => soft[y * W + x])];
  assert.ok(Math.max(...now) - Math.min(...now) > 1.5, `the line is slanted: ${now.map((v) => v.toFixed(1))}`);
  assert.ok(bends(before) > 0.9, `it has steps before: ${before}`);
  assert.ok(bends(now) < 0.35, `and none after: ${now.map((v) => v.toFixed(2))}`);
  // Nothing else changes: a bit away from every edge it is the same, also behind a thin post.
  for (const what of [[HIGH], [HIGH, RIM, COLUMN], [within(152, 185, 160, FLOOR), bar([138, FLOOR], [96, 96], 6)]]) {
    const one_ = out(what);
    const even = leftOut(one_.picture, AT);
    for (let y = 140; y < FLOOR - 4; y += 1) for (let x = 4; x < W - 4; x += 1) {
      const k = y * W + x;
      if ([-3, 3].some((d) => one_.data[k + d] !== one_.data[k] || one_.data[k + d * W] !== one_.data[k]) || [-3, 3].some((d) => [-3, 3].some((g) => one_.data[k + d + g * W] !== one_.data[k]))) continue;
      assert.ok(Math.abs(even[k] - one_.data[k]) < 40, `${x}, ${y}: ${even[k]} and not ${one_.data[k]}`);
    }
  }
});

test('the comparison with the files leaves out the same', { skip: spawnSync('python3', ['-c', 'import cv2, numpy']).status !== 0 && 'Python with OpenCV is not here' }, () => {
  // Some of the vehicles above, and a few that chance has put together.
  const all = [out([HIGH, RIM, COLUMN]), out([within(152, 185, 160, FLOOR), bar([138, FLOOR], [96, 96], 6)]), out([HIGH], within(120, 170, 165, 200)), ...byChance(30)];
  const script = `
import sys, numpy as np
sys.path.insert(0, sys.argv[1])
from alike import behind
high, wide = ${H}, ${W}
data = np.frombuffer(sys.stdin.buffer.read(), np.uint8).reshape(-1, 2, high, wide) / 255
sys.stdout.buffer.write(np.uint8([behind(who, ride, (${AT.face}), ${AT.neck}, ${AT.cut}) for who, ride in data]).tobytes())`;
  const told = spawnSync('python3', ['-c', script, path.join(path.dirname(fileURLToPath(import.meta.url)), '../scripts/sight')], { input: Buffer.concat(all.flatMap(({ picture }) => [picture.who, picture.ride])), maxBuffer: 1e8 });
  assert.equal(told.status, 0, String(told.stderr));
  let some = 0;
  for (const [n, { picture, data }] of all.entries()) {
    const his = told.stdout.subarray(n * W * H, (n + 1) * W * H);
    const other = data.findIndex((v, i) => picture.ride[i] < 128 && v > 0 !== his[i] > 0);
    assert.equal(other, -1, `vehicle ${n}: ${other % W}, ${Math.floor(other / W)}`);
    some += data.some((v) => v > 0) ? 1 : 0;
  }
  assert.ok(some > 8 && some < all.length, `${some} of ${all.length} leave something out`);
});
