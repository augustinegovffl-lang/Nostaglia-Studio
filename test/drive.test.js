// What drives away along a road: that it starts gently, stands on its wheels all the way, turns them as far as it rolls and moves above them on its springs,
// that the viewer looks after it calmly, and that it is gone behind the top of the hill. Everything that drives here is a plain cart made of boxes and discs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';

const dir = sandbox();
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
const { driveOf, dustOf, goneAt, humpsAt, PACE, roadFrom, roadThrough, shownFrom, wayFrom } = await import('../public/composite/drive.js');
const { wheelsApart } = await import('../public/composite/wheels.js');
const { FAR, goingAt, RAD, thingAt, toPictureFrom, widthOf } = await import('../public/composite/moves.js');
const { blankScene, cleanScene, planOf, shownAt } = await import('../public/composite/plan.js');
const { soundsOf } = await import('../public/composite/sound.js');
const { viewKey } = await import('../public/composite/nearer.js');
const { axlesOf, eyesOf, whereOf } = await import('../public/composite/you.js');
const { choicesFor, ideasWith, sentenceOf } = await import('../public/composer-you.js');
const { layRecordings } = await import('../src/recorded.js');
const { decode, RATE } = await import('../src/mix.js');
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const every = (from, to, step, f) => { for (let t = from; t <= to + 1e-9; t += step) f(t); };

// Past the viewer to the right, behind a bush, and up a hill until it is behind its top. It rises by 1.7 metres.
const ROAD = { line: [[-6, 8, -0.4], [0, 8, 0], [4, 8.2, 0.3], [8, 9.5, 0.2], [11, 9, 0.3], [13.5, 7, 0.9], [15, 4.5, 1.6], [16, 2.8, 1.7], [17.5, 1.6, 1.2], [19.5, 1.2, 0.1], [23, 1.2, -2]], wide: 3, top: 7, hidden: [2, 3] };
const AXLES = [{ x: -1.1, y: 0, r: 0.38 }, { x: 1.1, y: 0.02, r: 0.38 }];
const way = wayFrom({ side: 0, far: 8 }, { slope: 5, road: ROAD });
const DRIVE = { from: 2, engine: 1, line: way.line, axles: AXLES, slope: 5, top: way.top };

test('a road goes through its points without a corner, and straight on beyond them', () => {
  const road = roadThrough(ROAD.line);
  for (const [side, far, high] of ROAD.line) {
    let best = Infinity;
    every(0, road.long, 0.02, (s) => { best = Math.min(best, Math.hypot(road.side(s) - side, road.far(s) - far, road.high(s) - high)); });
    assert.ok(best < 0.03, `${side}, ${far} is ${best} metres beside it`);
  }
  let [before, most] = [null, 0];
  every(0.1, road.long - 0.1, 0.05, (s) => {
    const a = Math.atan2(road.far(s + 0.05) - road.far(s - 0.05), road.side(s + 0.05) - road.side(s - 0.05));
    if (before !== null) most = Math.max(most, Math.abs(a - before));
    before = a;
    near(Math.hypot(road.side(s + 0.05) - road.side(s - 0.05), road.far(s + 0.05) - road.far(s - 0.05)), 0.1, 0.002, 'the same number of points for every metre');
  });
  assert.ok(most < 0.09, `it bends by ${most} from one spot to the next`);
  near(road.side(road.long + 2) - road.side(road.long), 2, 0.1, 'it goes on');
  assert.equal(roadThrough([[0, 5, 0], [0, 5, 0]]).long > 0.9, true, 'even when there is only one point');
});

test('it stands as it stood until it rolls, and then it starts gently', () => {
  const drive = driveOf(DRIVE);
  assert.equal(drive.begins, 1);
  const still = drive.at(1);
  near(still.side, 0, 1e-9); near(still.far, 8, 1e-9); near(still.ground, 0, 1e-9); near(still.slope, 5, 1e-6); near(still.yaw, 0, 1e-9); near(still.rolled, 0, 1e-9);
  near(still.body.up, 0, 1e-9); near(still.body.turn, 0, 1e-9);
  // The engine shakes its body, and its wheels don't move.
  let shaken = 0;
  every(1, 1.99, 0.01, (t) => { const n = drive.at(t); near(n.way, 0, 1e-9); near(n.ground, 0, 1e-4); shaken = Math.max(shaken, Math.abs(n.body.up)); });
  assert.ok(shaken > 0.0005 && shaken < 0.02, `${shaken} metres`);
  // No jump in how fast it is, and no pull that throws anybody back.
  let last = null;
  every(1, drive.when(drive.long - 1), 0.02, (t) => {
    const n = drive.at(t);
    if (last) { assert.ok(n.way >= last.way - 1e-9, 'never backwards'); const pull = (n.speed - last.speed) / 0.02; assert.ok(pull < 1.6 && pull > -1.6, `${pull} metres a second in a second`); }
    last = n;
  });
  assert.ok(drive.at(2.5).speed < 0.4 && drive.at(4).speed > 1, 'slowly at first');
  assert.ok(Math.max(...Array.from({ length: 100 }, (_, i) => drive.at(2 + i / 10).speed)) < 1.3 * PACE);
  // Uphill it takes longer than on flat ground.
  const flat = driveOf({ from: 0, line: [[0, 8, 0], [30, 8, 0]], axles: AXLES });
  const steep = driveOf({ from: 0, line: [[0, 8, 0], [30, 8, 9]], axles: AXLES });
  assert.ok(steep.when(20) > flat.when(20) * 1.2);
  // Any moment is the same whenever it is asked for, also by somebody who only has a copy of the numbers.
  const again = driveOf(structuredClone(DRIVE));
  for (const t of [7, 3, 11.5, 3]) assert.deepEqual(again.at(t), drive.at(t));
});

test('where the road turns right under its front wheels it doesn\'t jump onto it, however it stood', () => {
  let most = 0;
  const axles = [{ x: -0.7, y: 0, r: 0.3 }, { x: 0.7, y: 0.02, r: 0.3 }]; // a short one, so its wheels are in the middle of the first bend
  const bend = { line: [[-6, 8, 0], [0, 8, 0], [3, 10, 0.3], [6, 14, 0.6], [8, 20, 1], [9, 28, 1.2]], top: 5 };
  for (const [spot, stands, road = ROAD] of [[{ side: -0.05, far: 9.3 }, { slope: 8.5 }], [{ side: 0.4, far: 7.2 }, { slope: 3, yaw: 14 }], [{ side: -1, far: 8.6 }, { yaw: -20 }], [{ side: 9, far: 8 }, { to: -1, yaw: 6 }], [{ side: 0, far: 8 }, { slope: 2 }, bend], [{ side: 0.1, far: 8.2 }, { yaw: 9 }, bend]]) {
    const { line, top } = wayFrom(spot, { ...stands, road });
    const drive = driveOf({ from: 1, engine: 0.2, line, axles, slope: stands.slope ?? 0, ...(stands.yaw && { yaw: stands.yaw }) });
    const what = JSON.stringify({ ...spot, ...stands });
    const first = drive.at(drive.begins);
    near(first.side, spot.side, 1e-9, what); near(first.far, spot.far, 1e-9, what); near(first.yaw, stands.yaw ?? 0, 1e-9, what);
    // From there it gets onto the road little by little, and after two metres both wheels are on the middle of it.
    const beside = (n) => {
      const [p, q] = axles.map((x) => { const m = n.way + x.x * drive.to * Math.cos(n.slope * RAD); return [drive.road.side(m), drive.road.far(m)]; });
      return { turned: n.yaw - Math.atan2(q[1] - p[1], q[0] - p[0]) / RAD, off: Math.hypot(n.side - (p[0] + q[0]) / 2, n.far - (p[1] + q[1]) / 2) };
    };
    let last = beside(first);
    every(drive.begins, drive.when(Math.min(6, top)), 1 / 24, (t) => {
      const [n, now] = [drive.at(t), beside(drive.at(t))];
      assert.ok(Math.abs(now.turned - last.turned) < 0.2 && Math.abs(now.off - last.off) < 0.005, `${what}: at ${t.toFixed(2)} s it jumps, ${JSON.stringify([last, now])}`);
      if (n.way > 2) { near(now.turned, 0, 1e-6, what); near(now.off, 0, 1e-6, what); }
      last = now;
    });
    most = Math.max(most, Math.abs(beside(first).turned));
  }
  assert.ok(most > 0.5, `the road never turned right under it, ${most} degrees at most`);
});

test('both wheels stay on the ground, and they turn exactly as far as they roll', () => {
  const drive = driveOf(DRIVE);
  const { road } = drive;
  every(3, drive.when(way.top), 0.1, (t) => {
    const n = drive.at(t);
    const [c, s] = [Math.cos(n.slope * RAD), Math.sin(n.slope * RAD)];
    for (const [i, a] of AXLES.entries()) {
      // Where the lowest point of this wheel is, and the ground right there, with its humps. A wheel can only be above a hollow, never below the ground.
      const high = n.ground + s * a.x + c * a.y;
      const m = n.way + c * a.x;
      const off = high - (road.high(m) + humpsAt(m));
      const smooth = high - road.high(m);
      if (n.way > 4) assert.ok(off > -0.02 && off < 0.05, `at ${t.toFixed(1)} s wheel ${i} is ${(off * 100).toFixed(1)} cm above the ground`);
      assert.ok(Math.abs(smooth) < 0.075, `at ${t.toFixed(1)} s wheel ${i} is ${(smooth * 100).toFixed(1)} cm beside the road`);
    }
    // It points along the road.
    const ahead = Math.atan2(road.far(n.way + 1) - road.far(n.way - 1), road.side(n.way + 1) - road.side(n.way - 1)) / RAD;
    near(n.yaw, ahead, 6, `at ${t.toFixed(1)} s it looks another way:`);
  });
  // How far it has rolled is the way over the ground, uphill and downhill.
  const t = drive.when(way.top);
  let over = 0;
  every(0.01, way.top - 0.01, 0.02, (s) => { over += Math.hypot(0.02, road.high(s + 0.01) - road.high(s - 0.01)); });
  near(drive.at(t).rolled, over, 0.35, 'metres');
  // To the left they turn the other way round.
  const back = driveOf({ from: 0, line: [[0, 8, 0], [-10, 8, 0]], axles: AXLES });
  assert.ok(back.at(4).rolled < -3 && back.at(4).side < -3);
  assert.equal(back.to, -1);
});

test('its body moves on its springs above the wheels, a little and never at once', () => {
  const drive = driveOf(DRIVE);
  const seen = [];
  every(1, drive.when(way.top), 1 / 48, (t) => { const n = drive.at(t); seen.push([t, n.body.up, n.body.turn / RAD]); });
  const most = (k) => Math.max(...seen.map((v) => Math.abs(v[k])));
  assert.ok(most(1) > 0.008 && most(1) < 0.09, `${most(1)} metres up and down`);
  assert.ok(most(2) > 0.4 && most(2) < 4, `${most(2)} degrees to and fro`);
  for (let i = 1; i < seen.length; i += 1) assert.ok(Math.abs(seen[i][1] - seen[i - 1][1]) < 0.012, `a jump of ${seen[i][1] - seen[i - 1][1]} metres at ${seen[i][0]} s`);
  // When it starts its front rises and its back goes down.
  const pulls = seen.filter(([t]) => t > 2.8 && t < 3.6).map((v) => v[2]);
  assert.ok(pulls.reduce((a, b) => a + b, 0) / pulls.length > 0.1);
});

test('the way out of the spot joins the road, to the right and to the left', () => {
  assert.deepEqual(way.line[0], [0, 8, 0]);
  near(way.line[1][2], 1.1 * Math.tan(5 * RAD), 1e-9, 'first it goes on as it stands');
  const road = roadThrough(way.line);
  near(road.high(way.top), 1.7, 0.03, 'the top of the hill');
  assert.ok(way.hidden[0] > 3 && way.hidden[1] > way.hidden[0] && way.top > way.hidden[1]);
  const left = wayFrom({ side: 1, far: 8 }, { to: -1, road: { ...ROAD, top: 0 } });
  assert.ok(left.line.at(-1)[0] === -6 && left.top > 5);
  // Where a place has no road it simply goes on as it stands.
  const free = wayFrom({ side: 0, far: 6 }, { slope: 0, yaw: 30, long: 12 });
  assert.deepEqual([free.top, free.hidden], [null, null]);
  near(free.line.at(-1)[0], 12 * Math.cos(30 * RAD), 1e-9); near(free.line.at(-1)[1], 6 + 12 * Math.sin(30 * RAD), 1e-9);
});

test('from wherever somebody looks, it stays on the road as it was painted', () => {
  const [eye, from] = [1.62, [-0.5, 3]];
  const road = { ...ROAD, from, rest: [38, 8, -1.7] };
  assert.equal(roadFrom(road, from, { eye, wall: FAR }), road, 'from there it is the road itself');
  assert.equal(roadFrom(ROAD, [2, 5], { eye, wall: FAR }), ROAD, 'and so is one of which nobody knows from where it was painted');
  // Where the place shows a point that somebody at a spot sees: on the ground, or on the wall around them.
  const shown = (at, p) => { const [dx, dz, up] = [p[0] - at[0], p[1] - at[1], p[2] - eye]; const k = Math.min(FAR / Math.hypot(dx, dz), up < 0 ? eye / -up : Infinity); return [at[0] + dx * k, at[1] + dz * k, eye + up * k]; };
  for (const at of [[-1.1, 6.2], [0, 0], [2.4, 1], [-6, 3]]) {
    const other = roadFrom(road, at, { eye, wall: FAR });
    road.line.slice(0, road.top + 1).forEach((p, i) => {
      const [now, w] = [other.line[i], shown(at, other.line[i])];
      const [a, b] = [p, w].map((q) => [Math.atan2(q[0] - from[0], q[1] - from[1]), Math.atan2(q[2] - eye, Math.hypot(q[0] - from[0], q[1] - from[1]))]);
      a.forEach((v, k) => near(b[k] / RAD, v / RAD, 0.02, `point ${i} seen from ${at}, ${k ? 'up' : 'to the side'}`));
      assert.equal(now[2], p[2]);
    });
    assert.deepEqual(other.line[1].map((v, k) => Math.round((v - road.line[1][k]) * 1e6)), [0, 0, 0], 'what lies on the flat ground stays where it is');
    // Behind the top nothing is painted, and there it goes on as it is. The last look goes in the same direction.
    const by = (i) => [0, 1].map((k) => other.line[i][k] - road.line[i][k]);
    for (let i = road.top; i < road.line.length; i += 1) by(i).forEach((v, k) => near(v, by(road.top)[k], 1e-9));
    [0, 1].forEach((k) => near(other.rest[k] - at[k], road.rest[k] - from[k], 1e-9));
  }
});

test('it is gone when all of it is behind the top of the hill, and not before', () => {
  const eye = [0, 1.62, -3];
  const ends = [-1.6, 1.6];
  const gone = goneAt(DRIVE, eye, { tall: 1.9, ends });
  const drive = driveOf(DRIVE);
  assert.ok(gone > drive.when(way.top) + 0.8 && gone < drive.ends, `${gone}`);
  // A taller one is seen for longer, and one that never gets to a top is never gone.
  assert.ok(goneAt(DRIVE, eye, { tall: 2.4, ends }) > gone);
  assert.equal(goneAt({ ...DRIVE, top: undefined }, eye, { tall: 1.9, ends }), null);
});

test('a flat picture is never seen from behind, and at first it stays as it stood', () => {
  near(shownFrom({ side: 0, far: 8, yaw: 0, way: 0 }, [3, 1.6, 0]), 0, 1e-9);
  // Whoever stands right in front of it sees it from the side, as it is.
  near(shownFrom({ side: 2, far: 8, yaw: 0, way: 5 }, [2, 1.6, 0]), 0, 1e-6);
  for (const yaw of [0, 30, 60, 85, -40, -80, 120]) {
    const shown = shownFrom({ side: 0, far: 8, yaw, way: 5 }, [0, 1.6, 0]);
    assert.ok(Math.abs(shown) <= 35.001 && Math.sign(shown) === Math.sign(yaw), `turned by ${yaw} degrees it is shown turned by ${shown}`);
    assert.ok(Math.abs(shown) <= Math.abs(yaw) + 1e-9);
  }
  near(shownFrom({ side: 0, far: 8, yaw: 10, way: 5 }, [0, 1.6, 0]), 10, 0.5, 'a little is hardly changed');
});

test('a little dust rises behind the wheels, on the road, and gets lost again', () => {
  assert.deepEqual(dustOf(DRIVE, 1.9), [], 'none as long as it stands');
  const drive = driveOf(DRIVE);
  const t = drive.when(5);
  const puffs = dustOf(DRIVE, t);
  assert.ok(puffs.length > 8 && puffs.length <= 90, `${puffs.length}`);
  const now = drive.at(t);
  for (const p of puffs) {
    assert.ok(p.side < now.side + 1.1 && p.side > now.side - 9, 'behind a wheel');
    assert.ok(p.high > p.low && p.high < p.low + 1.1, `${p.high - p.low} metres above the ground`);
    assert.ok(p.much >= 0 && p.much <= 1 && p.wide > 0.1 && p.wide < 1.4);
  }
  // The ones that are older are wider and thinner.
  const [young, old] = [puffs[3], puffs.filter((p) => p.side < now.side - 4)[0]];
  if (old) assert.ok(old.wide > young.wide);
  assert.deepEqual(dustOf(DRIVE, t).map((p) => p.seed), puffs.map((p) => p.seed));
});

// ---------- The list of what happens ----------
const cart = { id: 'cart', kind: 'picture', name: 'A cart', from: { type: 'vehicle', name: 'A cart' }, original: [{ file: 'cart.png' }], width: 800, height: 400, box: [0.02, 0.1, 0.96, 0.86], foot: { x: 0.5, y: 0.96 }, wheels: [{ x: 0.2, y: 0.76, r: 0.2 }, { x: 0.8, y: 0.76, r: 0.2 }] };
const hill = { id: 'hill', kind: 'picture', name: 'A hill', from: { type: 'place' }, original: [{ file: 'hill.png' }], width: 1080, height: 1920 };
const VIEW = { horizon: 0.44, eye: 1.62, fov: 70 };
function told(does, { road = ROAD, seconds = 30, start = { side: 0, far: 3, turn: 0 }, more = {} } = {}) {
  const scene = cleanScene({ ...blankScene(), seconds, view: VIEW, background: { asset: 'hill' }, camera: { kind: 'you' }, things: [{ id: 't1', asset: 'cart', name: 'The cart', tall: 1.8, slope: 5, rolls: 1, keys: [{ t: 0, side: 0, far: 8 }], ...more }], you: { start, does } });
  const place = { ...hill, ...(road && { road: { ...road, of: viewKey(scene) } }) };
  return planOf({ id: 'v', kit: { cart, hill: place } }, scene);
}

test('along the road of its place it drives until it is gone, and the head of the viewer turns along once and then rests', () => {
  const plan = told([{ id: 'a1', what: 'wait', seconds: 0.5 }, { id: 'a2', what: 'drives', thing: 't1', way: 'road' }, { id: 'a3', what: 'wait', seconds: 3 }]);
  assert.deepEqual(plan.you.problems, []);
  const [thing] = plan.things;
  const [, drives, waits] = plan.you.does;
  assert.equal(drives.to, thing.gone);
  near(thing.to, thing.gone + 0.4, 1e-6, 'it is there until then');
  near(waits.to - waits.from, 3, 1e-6, 'and then three seconds of the empty place');
  near(thing.drive.from - thing.drive.engine, 0.9, 1e-6, 'the engine first');
  const half = widthOf(cart, 1.8) / 2;
  let [last, most, there] = [null, 0, 0];
  every(0, plan.you.seconds, 0.1, (t) => {
    const [e, w] = [eyesOf(plan, t), whereOf(plan, thing, t)];
    if (t > thing.drive.from && t < driveOf(thing.drive).when(thing.drive.top)) {
      const p = toPictureFrom(plan.view, e, { side: w.side, far: w.far, above: w.ground }, 9 / 16);
      assert.ok(p.x > 0.06 && p.x < 0.94, `at ${t.toFixed(1)} s its middle is at ${p.x.toFixed(2)} of the picture`);
      there += 1;
    }
    if (last) { const by = (e.yaw - last.yaw) / 0.1; most = Math.max(most, by); if (t > 4) assert.ok(by > -2.5, `at ${t.toFixed(1)} s the head turns back by ${by} degrees a second`); }
    // Once it is on the hill the picture stands still, and it drives through it from left to right.
    if (t > driveOf(thing.drive).when(thing.drive.top) - 2.5) near(e.yaw, eyesOf(plan, thing.gone + 0.1).yaw, 1.5, `at ${t.toFixed(1)} s the look`);
    last = e;
  });
  assert.ok(there > 40);
  assert.ok(most > 5 && most < 27, `${most} degrees a second`);
  assert.ok(half > 1);
  // Where it is gone lies well within the picture.
  const top = driveOf(thing.drive).road;
  const seen = toPictureFrom(plan.view, eyesOf(plan, thing.gone), { side: top.side(thing.drive.top), far: top.far(thing.drive.top), above: top.high(thing.drive.top) }, 9 / 16);
  assert.ok(seen.x > 0.55 && seen.x < 0.85, `${seen.x}`);
  // Everybody who asks gets the same: how fast it is, and that it is there.
  assert.ok(goingAt(thing, thing.drive.from + 3).speed > 1);
  assert.equal(thingAt(thing, 0.2).ground, undefined, 'before that nothing is known about another ground');
});

test('whoever steps back to a certain spot keeps the eyes on what drives off next, and from there or from anywhere else it leaves at once', () => {
  const road = { ...ROAD, from: [-0.5, 2.8] };
  const start = { side: 1.4, far: 5.6, turn: -30 };
  const drives = { id: 'a3', what: 'drives', thing: 't1', way: 'road' };
  const plan = told([{ id: 'a1', what: 'starts', thing: 't1' }, { id: 'a2', what: 'back', to: { side: -0.5, far: 2.8 }, thing: 't1' }, drives], { road, start });
  const [thing] = plan.things;
  assert.deepEqual(plan.you.problems, []);
  const [, back] = plan.you.does;
  assert.ok(back.to - back.from > 2.5 && back.to - back.from < 6, `${back.to - back.from} s for 3.4 metres`);
  assert.ok(thing.drive.from >= back.to - 1e-6, 'it waits until the viewer stands');
  every(thing.drive.from, thing.gone, 0.5, (t) => { const e = eyesOf(plan, t); near(Math.hypot(e.x + 0.5, e.z - 2.8), 0, 0.2, `at ${t.toFixed(1)} s the way to the spot`); });
  let last = null;
  every(back.from, thing.drive.from, 0.1, (t) => {
    const [e, w] = [eyesOf(plan, t), whereOf(plan, thing, t)];
    const p = toPictureFrom(plan.view, e, { side: w.side, far: w.far, above: 0.9 }, 9 / 16);
    assert.ok(p && p.x > 0.15 && p.x < 0.85 && p.y > 0.2 && p.y < 0.95, `at ${t.toFixed(1)} s it is at ${JSON.stringify(p)} of the picture`);
    if (last) assert.ok(Math.hypot(e.x - last.x, e.z - last.z) < 0.16 && Math.abs(e.yaw - last.yaw) < 5, `at ${t.toFixed(1)} s there is a jump`);
    last = e;
  });
  assert.deepEqual(plan.you.turns.filter((x) => x.at >= back.from - 0.01 && x.at < back.to), [], 'nobody turns their back on it');
  // Nobody has to go anywhere before it drives off: the road is moved to where it is seen from there, see roadFrom().
  assert.deepEqual(told([drives], { road, start }).you.does.map((x) => x.what), ['drives']);
});

test('an engine that is turned on shakes its vehicle a little on its wheels, and what already ran before the scene is not turned on again', () => {
  const plan = told([{ id: 'a1', what: 'wait', seconds: 1 }, { id: 'a2', what: 'starts', thing: 't1' }]);
  const [thing] = plan.things;
  const [, starts] = plan.you.does;
  assert.equal(thingAt(thing, starts.from - 0.1).body, undefined, 'nothing shakes before that');
  const most = (from, to) => { let m = 0; every(from, to, 0.01, (t) => { const { body } = thingAt(thing, t); m = Math.max(m, Math.abs(body.up) + 1.1 * Math.abs(Math.sin(body.turn))); }); return m; };
  const [first, later] = [most(starts.from + 0.05, starts.from + 0.8), most(starts.from + 3, starts.from + 4)];
  assert.ok(first > 0.002 && first < 0.02, `${first} metres when it starts`);
  assert.ok(later > 0.0005 && later < 0.003, `${later} metres while it runs`);
  every(0, plan.you.seconds, 0.2, (t) => { const w = thingAt(thing, t); assert.deepEqual([w.side, w.far, w.goes, w.slope ?? 5], [0, 8, null, 5], 'and it stays where it is'); });
  // In the next scene it still runs.
  const next = told([{ id: 'a1', what: 'drives', thing: 't1', way: 'road' }], { more: { sound: true } });
  const [on] = next.things;
  near(on.drive.from, next.you.does[0].from, 1e-6, 'so nobody waits for it');
  assert.ok(thingAt(on, 0).body, 'it trembles from the first moment on');
  assert.deepEqual(soundsOf(next).moving.filter((m) => m.name.startsWith('engine')).map((m) => [m.name, m.from]), [['engine', 0]]);
  assert.deepEqual(soundsOf(told([{ id: 'a1', what: 'drives', thing: 't1', way: 'road' }])).moving.filter((m) => m.name.startsWith('engine')).map((m) => m.name).sort(), ['engine', 'engine-start']);
  // What has no wheels that the app knows doesn't shake, and neither does anything whose engine is off.
  assert.equal(thingAt(told([{ id: 'a1', what: 'wait' }]).things[0], 1).body, undefined);
});

test('somebody can stay looking ahead, say how fast it is, and do without a road', () => {
  const still = told([{ id: 'a1', what: 'drives', thing: 't1', way: 'road', still: true, pace: 5 }]);
  const calm = told([{ id: 'a1', what: 'drives', thing: 't1', way: 'road' }]);
  assert.equal(still.things[0].drive.pace, 5);
  assert.ok(still.things[0].gone < calm.things[0].gone - 1);
  every(0, still.you.seconds, 0.5, (t) => near(eyesOf(still, t).yaw, 0, 2.5, `at ${t} s`));
  // Where the place has no road it goes on straight, as it stands.
  const free = told([{ id: 'a1', what: 'drives', thing: 't1', way: 'road' }], { road: null });
  assert.equal(free.things[0].gone, undefined);
  assert.ok(free.you.does[0].to > 4 && free.things[0].drive.line.at(-1)[0] > 14);
  // A road that was measured in another view of the place isn't used.
  const other = planOf({ id: 'v', kit: { cart, hill: { ...hill, road: { ...ROAD, of: 'another' } } } }, cleanScene({ ...blankScene(), background: { asset: 'hill' }, view: VIEW }));
  assert.equal(other.background.road, undefined);
});

test('a scene keeps all of that, and nothing that makes no sense', () => {
  const scene = cleanScene({ ...blankScene(), fade: { out: 2, in: 99 }, you: { does: [{ id: 'a', what: 'drives', way: 'road', pace: 50, still: true }, { id: 'b', what: 'walk', pace: 50, still: 'yes' }] } });
  assert.deepEqual(scene.you.does.map((a) => [a.way, a.pace, a.still]), [['road', 12, true], [undefined, 3, undefined]]);
  assert.deepEqual(scene.fade, { in: 10, out: 2 });
  assert.equal('fade' in cleanScene({ ...blankScene(), fade: { out: 0 } }), false);
  const plan = { seconds: 10, fade: { in: 1, out: 2 } };
  assert.deepEqual([0, 1, 5, 8, 9, 10].map((t) => shownAt(plan, t)), [0, 1, 1, 1, 0.5, 0]);
  assert.equal(shownAt({ seconds: 10 }, 10), 1);
});

test('its wheels are found out of the file, and one without any still has two that nobody sees', () => {
  const [a, b] = axlesOf({}, cart, 1.8);
  const metre = 1.8 / (0.86 * 400);
  near(a.x, -0.3 * 800 * metre, 0.01); near(b.x, 0.3 * 800 * metre, 0.01); near(a.r, 0.2 * 400 * metre, 0.01); near(a.y, 0, 0.01);
  const turned = axlesOf({ turn: true }, { ...cart, wheels: [{ x: 0.3, y: 0.76, r: 0.2 }, { x: 0.8, y: 0.76, r: 0.2 }] }, 1.8);
  near(turned[0].x, -0.3 * 800 * metre, 0.01, 'turned around they are the other way round');
  assert.equal(axlesOf({}, { ...cart, wheels: undefined }, 1.8).length, 2);
});

test('the engine is heard from where it is, and fades away behind the hill', () => {
  const plan = told([{ id: 'a1', what: 'drives', thing: 't1', way: 'road' }, { id: 'a2', what: 'wait', seconds: 5 }]);
  const engine = soundsOf(plan).moving.find((m) => m.name === 'engine');
  const [{ gone }] = plan.things;
  const at = (t) => engine.way.reduce((a, b) => (Math.abs(b.at + engine.from - t) < Math.abs(a.at + engine.from - t) ? b : a));
  assert.ok(at(gone - 3).metres > at(3).metres + 4, 'further and further away');
  assert.ok(at(gone + 3).much < 0.4 * at(gone - 0.5).much && at(gone + 4.4).much < 0.02, 'until only the wind is left');
});

test('when it gets dark at the end of a scene it gets quiet with it', async () => {
  const tone = Float32Array.from({ length: 3 * RATE }, (_, i) => 0.2 * Math.sin((i / RATE) * 2 * Math.PI * 300));
  const target = path.join(dir, 'fades.wav');
  await layRecordings({ seconds: 3, ready: [{ sides: [tone, tone], at: 0, gain: 0 }], fades: [{ from: 0, to: 0.5, comes: true }, { from: 1, to: 3 }], target });
  const x = await decode(target);
  const loud = (from, to) => { let sum = 0; for (let i = Math.round(from * RATE); i < to * RATE; i += 1) sum += x[i] ** 2; return Math.sqrt(sum / ((to - from) * RATE)); };
  const full = loud(0.6, 0.9);
  assert.ok(full > 0.1, 'in between it is as loud as ever');
  assert.ok(loud(0, 0.1) < 0.15 * full, 'it comes out of nothing');
  near(loud(1.95, 2.05) / full, 0.5, 0.04, 'halfway');
  assert.ok(loud(2.95, 3) < 0.01 * full, 'and at the end there is nothing left');
});
test('the page offers the road of a place, for pictures only', () => {
  const plan = told([{ id: 'a1', what: 'wait', seconds: 0.5 }]);
  const list = [{ id: 'a1', what: 'wait' }];
  const drives = (all) => all.find((x) => x.label === 'It drives away').does[0];
  assert.deepEqual(drives(ideasWith(plan, list, 't1')), { what: 'drives', thing: 't1', way: 'road' });
  assert.equal(choicesFor(plan, list)['The others do'].find((x) => x.what === 'drives').step.way, 'road');
  assert.match(sentenceOf({ what: 'drives', thing: 't1', way: 'road' }, () => 'The cart'), /^The cart drives away along the road/);
  assert.equal('way' in drives(ideasWith(told([], { road: null }), [], 't1')), false, 'without a road it is as before');
  const solid = { ...plan, assets: { ...plan.assets, cart: { ...plan.assets.cart, kind: 'model', figure: { can: { roll: true }, size: { x: 4, y: 2, z: 2 } } } } };
  assert.equal('way' in drives(ideasWith(solid, [], 't1')), false, 'a 3D file still goes straight on');
});

// ---------- Its wheels by themselves ----------
// A plain van out of numbers: blue, with two dark wheels that have bright spokes. covers: its body is in front of their upper part. flat: the tyres are cut off below.
function van({ width = 360, height = 200, covers = true, flat = true } = {}) {
  const data = new Uint8ClampedArray(width * height * 4);
  const wheels = [[85, 150], [275, 150]];
  const R = 36;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const k = (y * width + x) * 4;
    let c = null;
    for (const [cx, cy] of wheels) {
      const [dx, dy] = [x + 0.5 - cx, y + 0.5 - cy];
      const m = Math.hypot(dx, dy);
      if (m < R && !(flat && y > cy + R - 6)) c = m > R * 0.6 ? [36, 36, 40] : Math.abs(Math.sin(1.5 * Math.atan2(dy, dx) + 0.4)) < 0.3 ? [90, 90, 96] : [190, 190, 200];
    }
    const body = x > 20 && x < 340 && y > 60 && y < 150;
    const open = wheels.some(([cx, cy]) => Math.hypot(x + 0.5 - cx, (y + 0.5 - cy - 12) * 1.05) < R + 6); // the hole in its body, a little lower than the wheel
    if (body && (covers ? !open : !c)) c = [40, 110, 190];
    if (c) { data.set(c, k); data[k + 3] = 255; }
  }
  return { picture: { data, width, height }, wheels: wheels.map(([x, y]) => ({ x: x / width, y: y / height, r: (R + 1.5) / height })), R };
}
const pointOf = ({ data, width }, x, y) => { const k = (Math.floor(y) * width + Math.floor(x)) * 4; return [...data.slice(k, k + 4)]; };

test('a wheel is taken out of a picture whole, also where the body is in front of it and where its tyre is flat', () => {
  const { picture, wheels, R } = van();
  const { sheet, body, cover, list } = wheelsApart(picture, wheels);
  assert.equal(list.length, 2);
  near(list[0].r * 200, R, 1.2, 'as large as it really is');
  near(list[0].low * 200, 150 + R - 6, 1.5, 'and where the ground is below it');
  const size = sheet.height;
  assert.equal(sheet.width, 2 * size);
  const half = (R * 1.14 * size) / (2 * R * 1.14);
  for (const n of [0, 1]) for (let a = 0; a < 360; a += 5) {
    const [x, y] = [n * size + size / 2 + Math.cos(a * RAD) * half * 0.8 / 1.14, size / 2 + Math.sin(a * RAD) * half * 0.8 / 1.14];
    const [r, g, b, alpha] = pointOf(sheet, x, y);
    assert.ok(alpha > 250 && r < 60 && g < 60 && b < 66, `the tyre of wheel ${n} at ${a} degrees is ${[r, g, b, alpha]}`);
  }
  // Nothing of a wheel is left in the body, and what covers it is known.
  for (const [x, y] of [[85, 150], [85, 170], [60, 150]]) { const c = pointOf(body, x, y); assert.ok(c[0] < 60 && c[1] < 60, `${c}`); }
  assert.ok(cover, 'something is in front of them');
  assert.ok(pointOf(cover, 85, 118)[3] > 200 && pointOf(cover, 85, 150)[3] === 0 && pointOf(cover, 85, 180)[3] === 0);
  // Everything else is as it was.
  assert.deepEqual(pointOf(body, 180, 100), [40, 110, 190, 255]);
});
test('a wheel that stands free in front of its body leaves a gap as it was, and covers nothing', () => {
  const { picture, wheels } = van({ covers: false, flat: false });
  // The arch around it is wider than the wheel, so one can see through between them.
  const free = structuredClone(picture);
  for (let y = 0; y < 200; y += 1) for (let x = 0; x < 360; x += 1) { const m = Math.min(Math.hypot(x + 0.5 - 85, y + 0.5 - 150), Math.hypot(x + 0.5 - 275, y + 0.5 - 150)); if (m >= 36 && m < 46) free.data[(y * 360 + x) * 4 + 3] = 0; }
  const { cover, body, list } = wheelsApart(free, wheels);
  assert.ok(cover === null, 'nothing is in front of it');
  near(list[0].low * 200, 186, 1.5);
  for (const y of [120, 150, 180]) assert.equal(pointOf(body, 85, y)[3], 0, 'where the wheel was one can see through');
});

// ---------- Drawn ----------
const { createServer } = await import('../server.js');
const { stillAt } = await import('../src/composite/film.js');
const { kitDir } = await import('../src/shelf.js');
const { getProject, projectDir } = await import('../src/storage.js');
const { cornersAt } = await import('../public/composite/seen.js');
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
const skip = BROWSER ? false : 'needs a browser without a window';
const server = createServer().listen(0, '127.0.0.1');
await new Promise((done) => server.once('listening', done));
test.after(() => server.close());
const base = `http://127.0.0.1:${server.address().port}`;
async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  return res.json();
}
const picture = (file, w, h, at) => {
  const pixels = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) pixels.set(at(x + 0.5, y + 0.5), (y * w + x) * 4);
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: pixels }).status, 0);
  return file;
};
const pixelsOf = (file) => spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 }).stdout;
// A red box on two dark wheels. Each hub is green, and one spoke of each wheel is white, so one can see how far it has turned.
const HUBS = [[110, 180], [370, 180]];
const boxCart = (x, y, hubs = HUBS) => {
  for (const [cx, cy] of hubs) {
    const [dx, dy] = [x - cx, y - cy];
    const m = Math.hypot(dx, dy);
    if (m < 9) return [0, 255, 0, 255];
    if (m < 44) return dx > 14 && m < 34 && Math.abs(dy) < 5 ? [255, 255, 255, 255] : [40, 40, 44, 255];
  }
  return x > 24 && x < 456 && y > 40 && y < 170 ? [220, 30, 30, 255] : [0, 0, 0, 0];
};
// The middle of all points of one colour, within reach of a spot when there are several.
function middleOf(pixels, w, fits, near_ = null, reach = 40) {
  let [sx, sy, n] = [0, 0, 0];
  for (let i = 0; i < pixels.length / 4; i += 1) {
    const [x, y] = [(i % w) + 0.5, Math.floor(i / w) + 0.5];
    if (near_ && Math.hypot(x - near_[0], y - near_[1]) > reach) continue;
    const much = fits(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2], pixels[i * 4 + 3]);
    sx += x * much; sy += y * much; n += much;
  }
  return n > 1.5 ? [sx / n, sy / n] : null;
}
// A point of a flat square whose four corners are seen at these spots.
function within4([[x0, y0], [x1, y1], [x2, y2], [x3, y3]], u, v) {
  const [ax, ay, bx, by, sx, sy] = [x1 - x2, y1 - y2, x3 - x2, y3 - y2, x0 - x1 + x2 - x3, y0 - y1 + y2 - y3];
  const all = ax * by - bx * ay;
  const [g, h] = [(sx * by - bx * sy) / all, (ax * sy - sx * ay) / all];
  const by_ = g * u + h * v + 1;
  return [((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / by_, ((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / by_];
}
const green = (r, g, b, a) => (a > 90 && g > 90 && g > 1.8 * r && g > 1.8 * b ? (g - Math.max(r, b)) / 255 : 0);
const white = (r, g, b, a) => (a > 90 && Math.min(r, g, b) > 120 ? Math.min(r, g, b) / 255 : 0);

// A video with that cart on a plain grey place, and with its wheels marked.
async function withTheCart(hubs = HUBS) {
  const { id: tray } = await call('POST', '/api/library/trays', {});
  const bring = async (file, type) => { await call('POST', `/api/library/trays/${tray}?name=${path.basename(file)}`, fs.readFileSync(file), 'application/octet-stream'); return (await call('PUT', `/api/library/trays/${tray}`, { type })).added.at(-1); };
  const background = await bring(picture(path.join(dir, 'grey.png'), 540, 960, (x, y) => (y < 0.44 * 960 ? [150, 160, 180, 255] : [120, 122, 118, 255])), 'place');
  const { id: tray2 } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${tray2}?name=box-cart.png`, fs.readFileSync(picture(path.join(dir, 'box-cart.png'), 480, 240, (x, y) => boxCart(x, y, hubs))), 'application/octet-stream');
  const vehicle = (await call('PUT', `/api/library/trays/${tray2}`, { type: 'vehicle' })).added[0];
  const made = await call('POST', '/api/composites', { title: 'A drive', uses: [vehicle], background, seconds: 20 });
  const project = getProject(made.id);
  const scene = project.scenes[0];
  const drawnCart = project.kit[scene.composite.things[0].asset];
  drawnCart.wheels = hubs.map(([x, y]) => ({ x: x / 480, y: y / 240, r: 45 / 240 }));
  return { project, scene, drawnCart };
}

test('it is drawn on its wheels, where the numbers say, and they turn as far as it rolls', { skip }, async () => {
  const { project, scene, drawnCart } = await withTheCart();
  const only_ = (does, fade) => { scene.composite = cleanScene({ ...scene.composite, view: VIEW, camera: { kind: 'you' }, ...(fade && { fade }), you: { start: { side: 0, far: 3, turn: 0 }, does }, things: [{ ...scene.composite.things[0], tall: 1.8, slope: 5, rolls: 1, look: { asIs: true }, keys: [{ t: 0, side: 0, far: 8 }] }] }); };
  only_([]);
  const place = project.kit[scene.composite.background.asset];
  place.road = { ...ROAD, of: viewKey(scene.composite) };
  const [w, h] = [360, 640];
  const draw = async (t, only = 'things') => { const file = path.join(dir, `drive-${only}-${t}.png`); await stillAt(project, t, file, { width: w, height: h, sceneId: scene.id, only }); return pixelsOf(file); };
  // Before it starts it is drawn as if nothing would ever happen.
  only_([{ id: 'a1', what: 'wait', seconds: 1 }, { id: 'a2', what: 'wait', seconds: 1 }]);
  const alone = await draw(0.4);
  only_([{ id: 'a1', what: 'wait', seconds: 1 }, { id: 'a2', what: 'drives', thing: scene.composite.things[0].id, way: 'road' }, { id: 'a3', what: 'wait', seconds: 3 }]);
  const plan = planOf(project, scene.composite);
  const thing = plan.things[0];
  assert.deepEqual(plan.you.problems, []);
  scene.composite.seconds = Math.ceil(plan.you.seconds);
  const before = await draw(0.4);
  let differs = 0;
  for (let i = 0; i < alone.length; i += 1) differs = Math.max(differs, Math.abs(alone[i] - before[i]));
  assert.ok(differs <= 1, `it already looks different by ${differs} before it starts`);

  const [bx, by, bw, bh] = drawnCart.box;
  const drive = driveOf(thing.drive);
  const top = drive.when(thing.drive.top);
  for (const t of [1.3, 3.5, 5, top - 2, top - 0.6].map((v) => Math.round(v * 100) / 100)) {
    const pixels = await draw(t);
    const now = whereOf(plan, thing, t);
    const corners = cornersAt(plan, thing, t).map(([x, y]) => [x * w, y * h]);
    const spotOf = ([x, y]) => within4(corners, (x / 480 - bx) / bw, (y / 240 - by) / bh);
    const apart = Math.hypot(...[0, 1].map((k) => spotOf(HUBS[1])[k] - spotOf(HUBS[0])[k]));
    for (const [i, hub] of HUBS.entries()) {
      const want = spotOf(hub);
      if (want[0] < 12 || want[0] > w - 12) continue;
      const is = middleOf(pixels, w, green, want, apart * 0.3);
      assert.ok(is, `at ${t} s nothing of hub ${i} is seen around ${want.map(Math.round)}`);
      assert.ok(Math.hypot(is[0] - want[0], is[1] - want[1]) < 2.2 + 0.012 * apart, `at ${t} s hub ${i} is at ${is.map((v) => v.toFixed(1))} and not at ${want.map((v) => v.toFixed(1))}`);
      if (apart < 90) continue; // too small to see its spoke
      const spoke = middleOf(pixels, w, white, is, apart * 0.16);
      assert.ok(spoke, `at ${t} s the spoke of wheel ${i} isn't seen`);
      // How it points, turned back by the slope on which it stands.
      const points = Math.atan2(spoke[1] - is[1], spoke[0] - is[0]) / RAD + (now.slope ?? 5);
      const size = (drawnCart.wheels[i].r * 240 * 1.8) / ((drawnCart.foot.y - by) * 240);
      const turned = ((now.rolled ?? 0) / size) / RAD;
      const off = ((points - turned + 540) % 360 + 360) % 360 - 180;
      assert.ok(Math.abs(off) < 13, `at ${t} s the spoke of wheel ${i} is ${off.toFixed(1)} degrees beside where it should be`);
    }
  }
  // What stands in front of the road hides it.
  const t = Math.round((top - 1) * 100) / 100;
  const free = await draw(t);
  const eyes = eyesOf(plan, t);
  const files = kitDir(projectDir(project.id), place.id);
  fs.mkdirSync(files, { recursive: true });
  picture(path.join(files, 'further.png'), 180, 320, () => [120, 122, 118, 255]);
  picture(path.join(files, 'front.png'), 90, 160, () => [255, 255, 255, 255]);
  const from = { x: Math.round(eyes.x * 100) / 100, y: 0, z: Math.round(eyes.z * 100) / 100, yaw: Math.round(eyes.yaw), pitch: Math.round(eyes.pitch), fov: 90, width: 180, height: 320, of: viewKey(scene.composite) };
  const seen = (pixels) => { let n = 0; for (let i = 3; i < pixels.length; i += 4) n += pixels[i] > 128; return n; };
  const away = Math.hypot(whereOf(plan, thing, t).side - eyes.x, whereOf(plan, thing, t).far - eyes.z);
  place.nearer = [{ ...from, file: 'further.png', front: { file: 'front.png', far: away + 5 } }];
  const nearer_ = await draw(t);
  assert.ok(Math.abs(seen(nearer_) / seen(free) - 1) < 0.02, 'it is in front of what is further away');
  place.nearer = [{ ...from, file: 'further.png', front: { file: 'front.png', far: away - 5 } }];
  assert.ok(seen(await draw(t)) < 0.02 * seen(free), 'and behind what is closer');
  delete place.nearer;
  // And at the end it gets dark.
  const light = (pixels) => { let sum = 0; for (let i = 0; i < pixels.length; i += 4) sum += pixels[i] + pixels[i + 1] + pixels[i + 2]; return sum / (pixels.length / 4) / 3; };
  const long = scene.composite.seconds;
  const full = light(await draw(long - 0.05, 'all'));
  scene.composite = cleanScene({ ...scene.composite, fade: { out: 2 } });
  const [half, none, still_] = [light(await draw(long - 1, 'all')), light(await draw(long - 0.01, 'all')), light(await draw(long - 2.2, 'all'))];
  near(still_, full, 3, 'before that it is as bright as ever');
  assert.ok(half < 0.85 * full && half > 0.25 * full, `${half} of ${full}`);
  assert.ok(none < 1.5, `${none}`);
});

test('each of its wheels stands in its own dark spot on the ground, also one that is drawn a little higher than the other', { skip }, async () => {
  // The wheel on the right is drawn 7 points higher, which is nearly four centimetres here.
  const hubs = [HUBS[0], [HUBS[1][0], HUBS[1][1] - 7]];
  const { project, scene, drawnCart } = await withTheCart(hubs);
  const [w, h] = [540, 960];
  const [bx, by, bw, bh] = drawnCart.box;
  const marked = drawnCart.wheels;
  // How much of its light the ground has below each wheel: right where it stands, and 2, 5, 8 and 12 points further down in the picture.
  const below = async (name, wheels, more = {}) => {
    drawnCart.wheels = wheels;
    scene.composite = cleanScene({ ...scene.composite, view: VIEW, things: [{ ...scene.composite.things[0], tall: 1, look: { asIs: true }, keys: [{ t: 0, side: 0, far: 4.6 }], ...more }] });
    const pixels = pixelsOf(await stillAt(project, 0, path.join(dir, `stands-${name}.png`), { width: w, height: h, sceneId: scene.id }));
    const plan = planOf(project, scene.composite);
    const corners = cornersAt(plan, plan.things[0], 0).map(([x, y]) => [x * w, y * h]);
    const light = (x, y) => { let sum = 0; for (let j = 0; j < 3; j += 1) for (let i = -4; i <= 4; i += 1) sum += pixels[(Math.round(y + j) * w + Math.round(x + i)) * 4 + 1]; return sum / 27 / 122; };
    return hubs.map(([x, y]) => { const [sx, sy] = within4(corners, (x / 480 - bx) / bw, ((y + 45) / 240 - by) / bh); return [0, 2, 5, 8, 12].map((d) => light(sx, sy + d)); });
  };
  const said = (all) => all.map((list) => list.map((v) => v.toFixed(2)).join(' ')).join(', and ');
  const stands = await below('stands', marked);
  assert.ok(stands.every(([first]) => first < 0.4), `where they stand it is dark: ${said(stands)}`);
  assert.ok(stands.every((list) => list.every((v, i) => !i || v > list[i - 1])), `and nowhere darker than there: ${said(stands)}`);
  // Of a drawing without marked wheels, only what is lowest touches the ground.
  const plain = await below('plain', undefined);
  assert.ok(plain[1][0] > 0.8, said(plain));
  // There is no such spot in the air, and none where somebody wants no shadow.
  const [up, bare] = [await below('up', marked, { keys: [{ t: 0, side: 0, far: 4.6, above: 0.5 }] }), await below('bare', marked, { shadow: false })];
  assert.ok(up.flat().every((v) => v > 0.95), said(up));
  assert.ok(bare.flat().every((v) => v > 0.99), said(bare));
});

test('in a hazy evening its colours stay the same while its engine starts, and until it rolls off', { skip }, async () => {
  const { project, scene } = await withTheCart();
  const id = scene.composite.things[0].id;
  // The viewer stands somewhere beside it, not where the first scene began.
  const from = { side: -2.5, far: 4, turn: 30 };
  const set = (does, more) => { scene.composite = cleanScene({ ...scene.composite, view: VIEW, light: { ...scene.composite.light, haze: 0.6, shadow: 0, grain: 0 }, camera: { kind: 'you' }, you: { start: from, does, ...more }, things: [{ ...scene.composite.things[0], tall: 1.8, rolls: 1, look: undefined, keys: [{ t: 0, side: 0, far: 8 }] }] }); };
  // The mean colour of its red body at a moment, on its own and without what is around it.
  const colourAt = async (t) => {
    const file = path.join(dir, `haze-${t}.png`);
    await stillAt(project, t, file, { width: 270, height: 480, sceneId: scene.id, only: 'things' });
    const p = pixelsOf(file);
    let [n, sum] = [0, [0, 0, 0]];
    for (let i = 0; i < p.length; i += 4) if (p[i + 3] > 250 && p[i] > 1.4 * p[i + 1] && p[i] > 1.4 * p[i + 2]) { n += 1; sum = sum.map((v, k) => v + p[i + k]); }
    assert.ok(n > 1500, `${n} points of it at ${t} s`);
    return sum.map((v) => v / n);
  };
  const same = (a, b, what) => { for (const k of [0, 1, 2]) near(a[k], b[k], 1.6, `${what}: ${a.map((v) => v.toFixed(1))} and ${b.map((v) => v.toFixed(1))},`); };
  set([{ id: 'a1', what: 'wait', seconds: 1 }, { id: 'a2', what: 'starts', thing: id }, { id: 'a3', what: 'wait', seconds: 2 }]);
  const { drive } = planOf(project, scene.composite).things[0];
  assert.ok(drive.stands && drive.engine > 0.5, JSON.stringify(drive));
  const [before, after] = [await colourAt(Math.round((drive.engine - 0.1) * 100) / 100), await colourAt(Math.round((drive.engine + 0.4) * 100) / 100)];
  same(before, after, 'its engine starts');
  // The next scene goes on from there, and it drives away.
  project.kit[scene.composite.background.asset].road = { ...ROAD, of: viewKey(scene.composite) };
  set([{ id: 'b1', what: 'wait', seconds: 0.6 }, { id: 'b2', what: 'drives', thing: id, way: 'road' }]);
  same(after, await colourAt(0), 'the next scene');
  const { from: rolls } = planOf(project, scene.composite).things[0].drive;
  same(after, await colourAt(Math.round((rolls + 0.2) * 100) / 100), 'it rolls off');
});
