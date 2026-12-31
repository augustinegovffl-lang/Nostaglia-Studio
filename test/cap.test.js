// The cap of a tank: whoever fills something up takes it off first, keeps it in the other hand, and puts it back afterwards. Measured here is what makes it
// look real: the fingers are at its edge, the arms are long enough, the spout is over the opening, no part of the can is inside of the vehicle, and nothing
// jumps. The vehicle is a plain cart, and the can a plain canister.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';

const dir = sandbox();
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
const { BACK, CAP, capAgain, capAt, capOn, CLOCK, GRIP, guessCap, HAND, handOnCap, mirrored, TAKE, TURNS } = await import('../public/composite/cap.js');
const { pointOf, RAD, sidesOf, spotOf, toPictureFrom } = await import('../public/composite/moves.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
const { soundsOf } = await import('../public/composite/sound.js');
const { eyesOf, gripAt, holdAt, leaned, leansAt, lidAt, spoutOf, tiltAt, turnedAt, whereOf, youOf } = await import('../public/composite/you.js');
const { BODY, postureOf } = await import('../public/encounter/posture.js');
const { sentenceOf } = await import('../public/composer-you.js');
const { doneBy, stepsOf } = await import('../src/animate/steps.js');
const { measureAlpha } = await import('../src/imports.js');
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const every = (from, to, step, f) => { for (let t = from; t <= to + 1e-9; t += step) f(t); };
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const minus = (a, b) => a.map((v, i) => v - b[i]);
const far = (a, b) => Math.hypot(...minus(a, b));

const picture = (id, name, type, w, h, more = {}) => ({ id, name, kind: 'picture', original: [{ file: `${id}.png` }], width: w, height: h, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, from: { id: `p-${id}`, name, type }, ...more });
const kit = {
  can: picture('can', 'Plain canister', 'prop', 400, 520, { spouts: { left: { x: 0.02, y: 0.2 }, right: { x: 0.95, y: 0.08 } } }), old: picture('old', 'Another canister', 'prop', 400, 520), box: picture('box', 'Crate', 'prop', 400, 400),
  cart: picture('cart', 'Cart', 'vehicle', 900, 560, { wheels: [{ x: 0.22, y: 0.8, r: 0.19 }, { x: 0.8, y: 0.8, r: 0.19 }] }), hill: picture('hill', 'A hill', 'place', 1080, 1920),
};
const video = { id: 'cap-test', kit };
const VIEW = { horizon: 0.44, eye: 1.62, fov: 70 };
const CAN = { id: 't1', asset: 'can', name: 'Canister', tall: 0.42, keys: [{ t: 0, side: 1.4, far: 2.6 }] };
const CART = { id: 't2', asset: 'cart', name: 'Cart', tall: 1.9, keys: [{ t: 0, side: 0.2, far: 5.4 }], cap: { x: 0.13, y: 0.45 } };
const FILL = [{ what: 'take', thing: 't1' }, { what: 'pour', thing: 't1', to: 't2' }];
const sceneOf = (does, things = [CAN, CART], more = {}) => cleanScene({ ...blankScene(), background: { asset: 'hill' }, view: VIEW, seconds: 40, camera: { kind: 'you' }, things, you: { does: does.map((a, i) => ({ id: `a${i + 1}`, ...a })), ...more } });
const planned = (...args) => planOf(video, sceneOf(...args));
const step = (plan, what) => plan.you.does.find((d) => d.what === what);
const thingIn = (plan, id) => plan.things.find((x) => x.id === id);

test('the cap comes off, stays in the hand, and goes on again, and nothing of it jumps', () => {
  const job = { off: 2, on: 8 };
  const at = (t) => capAt(job, t);
  for (const t of [0, 1.99, 2 + TAKE.loose - 0.01, 8 + BACK.on + 0.01, 20]) assert.ok(at(t).on, `it is on at ${t}`);
  for (const t of [2 + TAKE.loose + 0.01, 4, 6, 8 + BACK.on - 0.01]) assert.ok(!at(t).on, `and off at ${t}`);
  near(at(2 + TAKE.loose).turned, TURNS, 0.5, 'loose');
  near(at(8 + BACK.tight).turned, 0, 0.5, 'and tight again');
  // In the moment in which it comes off or goes on the hand is exactly there, and has closed its fingers.
  for (const t of [2 + TAKE.loose, 8 + BACK.on]) { near(at(t).out, 0, 0.002, 'at the opening'); near(at(t).hold, 1, 1e-6); near(at(t).much, 1, 1e-6); }
  assert.deepEqual([at(5).much, at(5).hold, at(5).close], [0, 1, 1], 'the arm hangs, with the cap in its fingers');
  every(1.9, 11, 1 / 48, (t) => {
    const [a, b] = [at(t), at(t + 1 / 48)];
    assert.ok(Math.abs(a.turned - b.turned) < 6, `turned at ${t}`);
    if (Math.min(a.much, b.much) > 0.02) assert.ok(Math.abs(a.out - b.out) < 0.012, `out at ${t}`);
    for (const key of ['much', 'hold', 'close']) assert.ok(Math.abs(a[key] - b[key]) < 0.2, `${key} at ${t}`);
  });
});

test('the hand is around it wherever it is, and the wrist in front of the vehicle', () => {
  for (const [yaw, tip] of [[0, 0], [35, 0], [-50, 6]]) for (const hand of ['right', 'left']) for (const turned of [0, 40, TURNS]) {
    const frame = { at: [1, 0.9, -3], ...sidesOf({ yaw, tip }) };
    const { at, along, back } = handOnCap(frame, hand, { turned, out: 0.02 }, 1.05);
    near(Math.hypot(...along), 1, 1e-4);
    near(Math.hypot(...back), 1, 1e-4);
    near(dot(along, back), 0, 1e-4, 'square to each other');
    // The same three directions as in encounter/body.js, and in them the middle of what the fingers are around.
    const y = along.map((v) => -v);
    const x = back.map((v) => (hand === 'right' ? v : -v));
    const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    const g = mirrored(GRIP.at, hand).map((v) => v * 1.05 * HAND);
    const middle = at.map((v, i) => v + x[i] * g[0] + y[i] * g[1] + z[i] * g[2]);
    near(far(middle, frame.at.map((v, i) => v + frame.out[i] * (0.02 + (CAP.high / 2) * 1.05 * HAND))), 0, 1e-4, 'its middle');
    const through = mirrored(GRIP.through, hand);
    near(dot(x.map((v, i) => v * through[0] + y[i] * through[1] + z[i] * through[2]), frame.out), -1, 1e-3, 'the fingers point into it');
    assert.ok(dot(minus(at, frame.at), frame.out) > 0.08, 'the wrist has room');
    // Turned open it goes against the clock.
    const a = (CLOCK[hand] - turned) * RAD;
    const aside = minus(at, middle);
    const turn = (Math.atan2(dot(aside, frame.right), dot(aside, frame.up)) - a) / RAD;
    near(turn - 360 * Math.round(turn / 360), 0, 12, 'where the wrist is, in degrees');
  }
});

test('whoever fills up something with a cap opens it, pours, and closes it, with the right hand for each', () => {
  const plan = planned(FILL);
  assert.deepEqual(plan.you.problems, []);
  assert.deepEqual(plan.you.does.map((d) => `${d.added ? '*' : ''}${d.what} ${d.hand ?? ''}`.trim()), ['*walk', 'take right', '*walk', '*open left', 'pour right', '*shut left']);
  assert.equal(plan.you.caps.length, 1);
  assert.equal(plan.you.caps[0].hand, 'left');
  // With the can in the left hand it is the other way around.
  const other = planned([{ ...FILL[0], hand: 'left' }, FILL[1]]);
  assert.deepEqual([other.you.caps[0].hand, step(other, 'pour').hand], ['right', 'left']);
  // Without a cap everything is as before.
  const { cap, ...open } = CART;
  const without = planned(FILL, [CAN, open]);
  assert.deepEqual(without.you.does.map((d) => d.what), ['walk', 'take', 'walk', 'pour']);
  assert.equal(without.you.caps, undefined);
  // Two at once don't work with something in each hand, and nobody reaches a cap on a roof.
  const both = planned([FILL[0], { what: 'take', thing: 't3' }, FILL[1]], [CAN, CART, { id: 't3', asset: 'box', name: 'Crate', tall: 0.3, keys: [{ t: 0, side: 0.6, far: 2.4 }] }]);
  assert.match(both.you.problems[0].text, /Both of your hands are full/);
  assert.match(planned(FILL, [CAN, { ...CART, tall: 5, cap: { x: 0.2, y: 0.1 } }]).you.problems[0].text, /metres above the ground/);
});

// Where the points of a picture in the hand are, as the engine draws it.
function heldAt(plan, id, t, points) {
  const thing = thingIn(plan, id);
  const asset = plan.assets[thing.asset];
  const [w, e] = [whereOf(plan, thing, t), eyesOf(plan, t)];
  const lies = leansAt(w, t, [e.x, plan.view.eye + e.y, -e.z], youOf(plan).body(t).walk);
  const a = tiltAt(w.hold, t) * RAD;
  const grip = gripAt(plan.you, w.hold, t, youOf(plan).body(t).walk);
  return points.map((p) => {
    const [x, y] = pointOf({ turn: thing.turn }, asset, { side: 0, far: 0, tall: w.tall }, p);
    const [dx, dy] = [x - w.hold.grip.side, y - w.hold.grip.above];
    const q = leaned({ side: dx * Math.cos(a) + dy * Math.sin(a), above: dy * Math.cos(a) - dx * Math.sin(a) }, lies);
    return grip.map((v, i) => v + q[i]);
  });
}
const CORNERS = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

test('the spout is right over the opening, and no part of the can goes into the vehicle', () => {
  const stands = [[], [{ yaw: 24 }], [{ yaw: -30, slope: 8 }], [{ turn: true, cap: { x: 0.8, y: 0.5 } }], [{ tip: 6 }]];
  for (const [more = {}] of stands) for (const asset of ['can', 'old']) for (const hand of ['right', 'left']) {
    const plan = planned([{ ...FILL[0], hand }, FILL[1]], [{ ...CAN, asset }, { ...CART, ...more }]);
    const what = `${JSON.stringify(more)} ${asset} ${hand}`;
    assert.deepEqual(plan.you.problems, [], what);
    const [cart, job, pour] = [thingIn(plan, 't2'), plan.you.caps[0], step(plan, 'pour')];
    const frame = capOn(cart, plan.assets.cart, whereOf(plan, cart, pour.from));
    near(far(frame.at, job.at), 0, 0.001, `${what}: where its cap is`);
    near(far(frame.at, spotOf(cart, plan.assets.cart, whereOf(plan, cart, 0), cart.cap)), 0, 0.001, what);
    const down = hand === 'right' ? 1 : -1;
    const [spout] = heldAt(plan, 't1', job.run.to - 0.3, [spoutOf(thingIn(plan, 't1'), plan.assets[asset], down)]);
    const from = minus(spout, frame.at);
    assert.ok(Math.abs(dot(from, frame.right)) < 0.06 && dot(from, frame.up) > 0.03 && dot(from, frame.up) < 0.2, `${what}: ${dot(from, frame.right)} beside it and ${dot(from, frame.up)} above it`);
    near(dot(from, frame.out), 0.058, 0.02, `${what}: before it`);
    // As the viewer sees it, it is above the opening and not beside it.
    const e = eyesOf(plan, job.run.to - 0.3);
    const eye = [e.x, plan.view.eye + e.y, -e.z];
    const seen = minus(eye.map((v, i) => v + (spout[i] - v) * (dot(minus(frame.at, eye), frame.out) / dot(minus(spout, eye), frame.out))), frame.at);
    near(dot(seen, frame.right), 0, 0.03, `${what}: seen beside it`);
    assert.ok(dot(seen, frame.up) > 0.02 && dot(seen, frame.up) < 0.09, `${what}: seen ${dot(seen, frame.up)} above it`);
    // From the moment in which it is lifted until it hangs again, all of it is before the panel.
    every(pour.from + 0.95, job.run.to + 0.6, 0.1, (t) => { for (const p of heldAt(plan, 't1', t, CORNERS)) assert.ok(dot(minus(p, frame.at), frame.out) > 0.02, `${what}: at ${t} a corner is ${dot(minus(p, frame.at), frame.out)} before it`); });
  }
});

// A 3D can with a lid of its own, which says where its spout is: at the front, and a little beside its middle.
const JERRY = {
  id: 'jerry', name: 'Metal can', kind: 'model', original: [{ file: 'jerry.glb' }], width: 750, height: 1000, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, figure: { size: { x: 0.36, y: 0.48, z: 0.16 }, moves: [], can: {} }, from: { id: 'p-jerry', name: 'Metal can', type: 'prop' },
  pours: { spout: [0.17, 0.42, -0.04], opens: { lever: [0, 0, -180], lid: [0, 0, 105] } },
};
// Where a point of its file is at a moment, in the hand that has it, and tipped around that.
function inTheHand(plan, id, t, [x, y, z]) {
  const [hold, { walk }] = [holdAt(plan.you, id, t), youOf(plan).body(t)];
  const k = hold.tall / plan.assets[thingIn(plan, id).asset].figure.size.y;
  const [grip, a, tilt] = [gripAt(plan.you, hold, t, walk), (hold.facing + turnedAt(hold, t)) * RAD - walk.turn, tiltAt(hold, t) * RAD];
  const [px, pz] = [k * (x * Math.cos(a) + z * Math.sin(a)), k * (z * Math.cos(a) - x * Math.sin(a))];
  const [right, ahead] = [[Math.cos(walk.turn), 0, Math.sin(walk.turn)], [Math.sin(walk.turn), 0, -Math.cos(walk.turn)]];
  const [aside, up, deep] = [px * right[0] + pz * right[2], k * y - hold.grip.above, px * ahead[0] + pz * ahead[2]];
  const [over, high] = [aside * Math.cos(tilt) + up * Math.sin(tilt), up * Math.cos(tilt) - aside * Math.sin(tilt)];
  return grip.map((v, i) => v + right[i] * over + ahead[i] * deep + (i === 1 ? high : 0));
}

test('a 3D can that says where its spout is has that over the opening too, however it was picked up, and nobody sees its lid open by itself', () => {
  const known = { ...video, kit: { ...kit, jerry: JERRY } };
  const told = (does, can = {}, more = {}) => planOf(known, sceneOf(does, [{ ...CAN, asset: 'jerry', tall: 0.47, ...can }, { ...CART, ...more }]));
  const seen = new Set();
  // While its lid opens and shuts, that isn't in the picture.
  const unseen = (plan, hold, what) => {
    assert.deepEqual(hold.lids.map((x) => x.opens), [1, 0], what);
    for (const { at, over } of hold.lids) every(at, at + over, 0.05, (t) => {
      const [side, above, z] = inTheHand(plan, 't1', t, [0.1, 0.45, -0.04]);
      const { x, y } = toPictureFrom(plan.view, eyesOf(plan, t), { side, above, far: -z }, 9 / 16) ?? {};
      assert.ok(!(x > -0.08 && x < 1.08 && y > -0.05 && y < 1.05), `${what}: at ${t} it is at ${x}, ${y}`);
    });
  };
  for (const facing of [0, 90, 180, 270]) for (const hand of ['right', 'left']) for (const way of [undefined, 'left', 'right']) for (const more of [{}, { yaw: 24 }]) {
    const plan = told([{ ...FILL[0], hand }, { ...FILL[1], way }], { look: { facing } }, more);
    const what = `${facing} ${hand} ${way} ${JSON.stringify(more)}`;
    assert.deepEqual(plan.you.problems, [], what);
    const [{ run, ...job }] = plan.you.caps;
    const hold = holdAt(plan.you, 't1', run.at);
    seen.add(hold.facing);
    every(run.at + 0.3, run.to - 0.3, 0.2, (t) => {
      const from = minus(inTheHand(plan, 't1', t, JERRY.pours.spout), job.at);
      assert.ok(Math.abs(dot(from, job.right)) < 0.06 && dot(from, job.up) > 0.02 && dot(from, job.up) < 0.2 && dot(from, job.out) > 0.02 && dot(from, job.out) < 0.12, `${what}: at ${t} its spout is ${from.map((v) => v.toFixed(3))} away`);
      // It is the lowest edge of its neck, so it does run out there.
      assert.ok(inTheHand(plan, 't1', t, JERRY.pours.spout)[1] < inTheHand(plan, 't1', t, [0.12, 0.43, -0.04])[1] - 0.02, what);
    });
    // Its lid is shut when it is picked up and at the end. It is open before the can comes up to the opening, and until it hangs at the side again.
    const lifted = hold.acts.findLast((a) => a.easy === 1).at;
    assert.deepEqual([hold.from, hold.from + 0.6, plan.seconds].map((t) => lidAt(hold, t)), [0, 0, 0], what);
    every(lifted, run.to + 0.9, 0.1, (t) => near(lidAt(hold, t), 1, 1e-6, `${what}: open at ${t}`));
    unseen(plan, hold, what);
    const clicks = soundsOf(plan).hits.filter((h) => h.name === 'can-handle' && h.at > hold.from + 0.3);
    assert.equal(clicks.length, 2, `${what}: both are heard`);
    assert.ok(clicks[0].at < lifted && clicks[1].at > run.to, what);
  }
  assert.ok(seen.size > 1, 'it hangs from the hand one way and the other');
  // With the can in the hand since the scene before, it is opened on the way there, when the eyes are up.
  const [first, second] = [[FILL[0]], [FILL[1]]];
  const before = sceneOf(first, [{ ...CAN, asset: 'jerry', tall: 0.47 }, CART]);
  const next = onwardFrom({ ...known, scenes: [{ id: 's1', composite: before }] }, before);
  const plan = planOf(known, { ...next, seconds: 40, you: { ...next.you, does: second.map((a) => ({ id: 'b1', ...a })) } });
  const [hold] = plan.you.holds;
  assert.ok(hold.lids[0].at < plan.you.caps[0].off, `at ${hold.lids[0].at}`);
  unseen(plan, hold, 'in the next scene');
  // A can without all that is emptied as ever.
  const plain = planOf({ ...known, kit: { ...known.kit, jerry: { ...JERRY, pours: undefined } } }, sceneOf(FILL, [{ ...CAN, asset: 'jerry', tall: 0.47 }, CART]));
  assert.deepEqual([plain.you.problems, plain.you.holds[0].lids], [[], undefined]);
});

test('both arms are long enough, and the viewer stands right before the cap', () => {
  for (const more of [{}, { yaw: 24 }, { yaw: -30, slope: 8 }, { tall: 1.4 }, { tall: 2.4, cap: { x: 0.1, y: 0.4 } }]) {
    const plan = planned(FILL, [CAN, { ...CART, ...more }]);
    const [job, size] = [plan.you.caps[0], plan.you.size];
    const { walk } = youOf(plan).body(job.off + 1);
    const away = minus([walk.x, job.at[1], walk.z], job.at);
    assert.ok(Math.hypot(...away) > 0.45 * size && Math.hypot(...away) < 0.88 * size, `${JSON.stringify(more)}: ${Math.hypot(...away)} metres before it`);
    near(dot(away, job.right), 0, 0.06, 'straight before it');
    for (const t of [job.off + TAKE.held, job.off + TAKE.loose, job.on + BACK.on]) {
      const state = youOf(plan).body(t);
      const { body } = postureOf({ ...state, size });
      const shoulder = body([-0.183 * size, BODY.shoulder * size, 0.006]);
      const { at } = handOnCap(job, 'left', capAt(job, t), size);
      assert.ok(far(shoulder, at) < 0.553 * size, `${JSON.stringify(more)}: the arm would have to be ${far(shoulder, at)} long at ${t}`);
    }
  }
});

test('high or low, one sees what one does: nobody has the own hand right before the eyes, or looks down along the vehicle', () => {
  for (const [tall, y] of [[1.4, 0.5], [1.5, 0.52], [1.7, 0.5], [2, 0.52], [2, 0.42], [2.4, 0.4]]) for (const hand of ['right', 'left']) {
    const plan = planned([{ ...FILL[0], hand }, FILL[1]], [CAN, { ...CART, tall, slope: 8.5, cap: { x: 0.14, y } }]);
    assert.deepEqual(plan.you.problems, []);
    const [job, hold, size] = [plan.you.caps[0], plan.you.holds[0], plan.you.size];
    const t = (job.run.at + job.run.to) / 2;
    const e = eyesOf(plan, t);
    const eye = [e.x, plan.view.eye + e.y, -e.z];
    const grip = hold.acts.find((a) => a.along).to;
    const what = `a cap ${job.at[1].toFixed(2)} m above the ground, with the ${hand} hand`;
    assert.ok(far(eye, grip) > 0.26 * size, `${what}: the hand is ${far(eye, grip).toFixed(2)} m from the eyes`);
    const way = minus(eye, job.at);
    const steep = Math.atan2(way[1], Math.hypot(way[0], way[2])) / RAD;
    assert.ok(steep < 60 && far(eye, job.at) > 0.42 * size, `${what}: seen ${steep.toFixed(0)} degrees from above, from ${far(eye, job.at).toFixed(2)} m`);
    // Both arms get there.
    const { body } = postureOf({ ...youOf(plan).body(t), size });
    const own = hand === 'right' ? 1 : -1;
    const reach = far(body([own * 0.183 * size, BODY.shoulder * size, 0.006]), [grip[0], grip[1] + 0.07 * size, grip[2]]);
    assert.ok(reach < 0.62 * size, `${what}: the arm would have to be ${reach.toFixed(2)} long`);
  }
});

test('nothing jumps while it happens: not the eyes, and not the can', () => {
  const plan = planned(FILL);
  let [before, was] = [null, null];
  every(0, plan.you.seconds, 1 / 48, (t) => {
    const e = eyesOf(plan, t);
    const now = [e.x, e.y, e.z];
    const can = holdAt(plan.you, 't1', t) ? heldAt(plan, 't1', t, CORNERS).flat() : null;
    if (before) { assert.ok(far(now, before.now) < 0.05, `the eyes at ${t}`); assert.ok(Math.hypot(e.yaw - before.e.yaw, e.pitch - before.e.pitch) < 5.2, `the head at ${t}: ${Math.hypot(e.yaw - before.e.yaw, e.pitch - before.e.pitch)}`); }
    if (can && was) for (let i = 0; i < 4; i += 1) assert.ok(far(can.slice(i * 3, i * 3 + 3), was.slice(i * 3, i * 3 + 3)) < 0.12, `the can at ${t}: ${far(can.slice(i * 3, i * 3 + 3), was.slice(i * 3, i * 3 + 3))}`);
    [before, was] = [{ e, now }, can];
  });
});

test('it is heard as it is seen: the cap, the gasoline that runs, and the cap again', () => {
  const plan = planned(FILL);
  const [job] = plan.you.caps;
  const heard = plan.you.sounds.filter((s) => s.t > job.off).map((s) => s.name);
  assert.deepEqual(['cap-off', 'nozzle-in', 'pour', 'nozzle-out', 'cap-on'].filter((name) => heard.includes(name)), ['cap-off', 'nozzle-in', 'pour', 'nozzle-out', 'cap-on']);
  const at = (name) => plan.you.sounds.find((s) => s.name === name && s.t > job.off).t;
  assert.ok(at('cap-off') < at('nozzle-in') && at('nozzle-in') < at('pour') && at('pour') < at('nozzle-out') && at('nozzle-out') < at('cap-on'));
  near(at('cap-off'), job.off + TAKE.loose, 0.1);
  near(at('cap-on'), job.on + BACK.tight, 0.1);
  const { hits, moving } = soundsOf(plan);
  for (const name of ['cap-off', 'pour', 'cap-on']) assert.ok([...hits, ...moving].some((s) => s.name === name), `${name} is in the sound of the scene`);
});

test('while it runs for a while one looks up at whoever is there, and what is said meanwhile makes it run as long as the words', () => {
  const driver = { ...CART, eyes: undefined };
  const kinds = { cap: driver, none: { ...driver, cap: undefined } };
  for (const [name, thing] of Object.entries(kinds)) {
    const film = (words, pour = {}) => planned([{ what: 'take', thing: 't1' }, { what: 'say', runs: true, ...words }, { what: 'pour', thing: 't1', to: 't2', ...pour }], [CAN, thing]).you;
    const runs = (you) => { const [first] = you.sounds.filter((x) => x.name === 'pour'); return you.caps?.[0].run ?? { at: first.t, to: you.does.find((d) => d.what === 'pour').to - 0.3 - 1.3 + 0.2 }; };
    const looksUp = (you) => { const { at, to } = runs(you); return you.looks.filter((l) => l.at > at && l.at < to && l.to === 'thing:t2'); };
    // Without any words the scene is as long as without that step, and the eyes stay on what one does.
    const bare = planned(FILL, [CAN, thing]).you;
    assert.equal(film({}).seconds, bare.seconds, name);
    assert.deepEqual([looksUp(film({})).length, looksUp(bare).length], [0, 0], `${name}: there is no time for it`);
    assert.equal(looksUp(film({}, { seconds: 2.4 })).length, 1, `${name}: now there is`);
    // Words of three seconds begin while it runs, and it still runs when they are over.
    const spoken = film({ seconds: 3 });
    const [says, run] = [spoken.does.find((d) => d.what === 'say'), runs(spoken)];
    near(says.from, run.at + 0.95, 0.02, name); near(spoken.says, says.from, 0.02, name);
    assert.ok(says.to < run.to && says.to > run.to - 0.8, `${name}: said until ${says.to}, and it runs until ${run.to}`);
    const [up] = looksUp(spoken);
    assert.ok(up && up.at < says.from - 0.3, `${name}: the eyes are on their way to them before the first word`);
    if (thing.cap) assert.ok(spoken.looks.some((l) => l.at > says.to - 0.2 && l.at < run.to && Array.isArray(l.to)), 'and back on the opening before the can is tipped back');
    assert.deepEqual(spoken.problems, []);
  }
  // When nothing is filled up after all, the words are still said.
  const alone = planned([{ what: 'say', runs: true, seconds: 2 }, { what: 'wait', seconds: 1 }]).you;
  near(alone.says, 0.6, 0.01); assert.deepEqual(alone.does.map((d) => d.what), ['say', 'wait']);
  const without = planned([{ what: 'say', runs: true, seconds: 2 }, { what: 'pour', thing: 'gone', to: 't2' }]).you;
  assert.ok(without.says > 0 && without.problems.length === 1);
  assert.equal(cleanScene({ you: { does: [{ id: 'a', what: 'walk', runs: true }, { id: 'b', what: 'say', runs: true }] } }).you.does.map((d) => d.runs).join(), ',true');
});

test('a cap belongs to the thing in the scene: it is saved, cleaned, and there in the next scene too', () => {
  const capOf = (cap) => sceneOf(FILL, [CAN, { ...CART, cap }]).things[1].cap;
  assert.deepEqual(capOf({ x: 0.13, y: 0.45, more: 1 }), { x: 0.13, y: 0.45 });
  assert.deepEqual(capOf({ x: -3, y: 9 }), { x: 0, y: 1 });
  for (const wrong of [null, true, 'a', { x: 1 }, { x: 'a', y: 2 }]) assert.equal(capOf(wrong), undefined);
  const next = onwardFrom(sceneOf(FILL), planned(FILL));
  assert.deepEqual((next.scene ?? next).things.find((x) => x.id === 't2').cap, CART.cap);
  // Above the rear wheel, as on most vehicles, when it is seen from its right side.
  const guess = guessCap(kit.cart);
  near(guess.x, 0.22, 0.03);
  assert.ok(guess.y > 0.35 && guess.y < 0.6);
  assert.deepEqual(guessCap(kit.box), { x: 0.2, y: 0.5 });
  // A file that looks to the left is mirrored in the scene, and its rear wheel is the one on the right.
  near(guessCap(kit.cart, true).x, 0.78, 0.03);
  assert.equal(guessCap(kit.cart, true).y, guess.y);
  // In another picture of the same vehicle it is at the same spot of it: in a larger one, and in one with more room around it.
  const [cap, small] = [{ x: 0.3, y: 0.4 }, { kind: 'picture', width: 600, height: 300, box: [0.1, 0.2, 0.8, 0.7], wheels: [{ x: 0.25, y: 0.75, r: 0.12 }, { x: 0.8, y: 0.75, r: 0.12 }] }];
  const larger = { ...small, width: 2400, height: 1200 };
  const roomy = { ...larger, width: 3000, height: 1800, box: [0.15, 0.3, 0.7, 0.6], wheels: small.wheels.map((w) => ({ x: (w.x * 2400 + 300) / 3000, y: (w.y * 1200 + 500) / 1800, r: (w.r * 1200) / 1800 })) };
  assert.deepEqual([capAgain(cap, small, small), capAgain(cap, small, larger)], [cap, cap]);
  const inFile = ({ box: [x, y, w, h], width, height }, c) => [(x + c.x * w) * width, (y + c.y * h) * height];
  const [was, now] = [inFile(larger, cap), inFile(roomy, capAgain(cap, small, roomy))];
  near(now[0], was[0] + 300, 3); near(now[1], was[1] + 500, 3);
  assert.deepEqual([capAgain(cap, small, { ...roomy, wheels: [] }), capAgain(cap, small, { kind: 'model' }), capAgain(undefined, small, roomy)], [cap, undefined, undefined]);
});

test('the spout of a can is found in its picture', () => {
  const [W, H] = [200, 260];
  const alpha = new Uint8Array(W * H);
  const fill = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y += 1) alpha.fill(255, y * W + x0, y * W + x1); };
  fill(30, 80, 150, 240); // the can
  fill(60, 50, 110, 60); // its handle
  for (const x of [60, 100]) fill(x, 50, x + 10, 82);
  for (let i = 0; i < 40; i += 1) fill(130 + i, 80 - i, 150 + i, 88 - i); // and a spout that goes up to the right
  const { spouts } = measureAlpha(alpha, W, H);
  near(spouts.right.x * W, 188, 5, 'across');
  near(spouts.right.y * H, 45, 6, 'down');
  near(spouts.left.x * W, 30, 3, 'on the other side its corner, across');
  near(spouts.left.y * H, 83, 6, 'and down');
  // A picture that was brought in before has none yet. Then it is where most cans have it.
  const p = spoutOf({}, kit.old, 1);
  assert.ok(p.x > 0.85 && p.y < 0.4);
  near(spoutOf({}, kit.old, -1).x, 1 - p.x, 1e-9);
  assert.deepEqual(spoutOf({ turn: true }, kit.can, 1), kit.can.spouts.left);
});

test('in words too, and what is cut short opens nothing', () => {
  const plan = planned(FILL);
  const list = sceneOf(FILL).you.does;
  const steps = stepsOf(plan, list);
  assert.deepEqual(steps.filter((s) => ['open', 'pour', 'shut'].includes(s.what)).map((s) => s.goal), ['t2', 't2', 't2']);
  const open = steps.find((s) => s.what === 'open');
  assert.deepEqual(doneBy(plan, list, open.to + 0.3).map((a) => a.what), ['take', 'walk'], 'the viewer only gets there');
  assert.equal(sentenceOf(list[1], (id) => ({ t1: 'Canister', t2: 'Cart' })[id]), 'Fill up Cart with Canister');
});

// ---------- Drawn ----------
const { createServer } = await import('../server.js');
const { stillAt } = await import('../src/composite/film.js');
const { kitDir } = await import('../src/shelf.js');
const { getProject, projectDir } = await import('../src/storage.js');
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
const painted = (name, w, h, at) => {
  const file = path.join(dir, name);
  const pixels = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) pixels.set(at(x + 0.5, y + 0.5), (y * w + x) * 4);
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: pixels }).status, 0);
  return file;
};
const pixelsOf = (file) => spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 }).stdout;
const bring = async (file, type) => {
  const { id } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${id}?name=${path.basename(file)}`, fs.readFileSync(file), 'application/octet-stream');
  return (await call('PUT', `/api/library/trays/${id}`, { type })).added.at(-1);
};

test('it is seen: a dark cap, below it an opening, and what runs into that, and the file stays as it is', { skip }, async () => {
  const background = await bring(painted('grey.png', 270, 480, (x, y) => (y < 211 ? [150, 160, 180, 255] : [120, 122, 118, 255])), 'place');
  // A pale box on two wheels, and a blue can whose spout is in its upper right corner.
  const vehicle = await bring(painted('box-cart.png', 480, 300, (x, y) => ([110, 370].some((c) => Math.hypot(x - c, y - 235) < 50) ? [40, 40, 44, 255] : x > 10 && x < 470 && y > 40 && y < 225 ? [214, 214, 206, 255] : [0, 0, 0, 0])), 'vehicle');
  const can = await bring(painted('blue-can.png', 200, 260, (x, y) => (x > 10 && x < 160 && y > 60 && y < 250 ? [40, 70, 190, 255] : x > 40 && x < 120 && y > 20 && y < 66 && !(x > 54 && x < 106 && y > 34) ? [40, 70, 190, 255] : x > 140 && x < 190 && y > 30 && y < 76 ? [30, 50, 150, 255] : [0, 0, 0, 0])), 'prop');
  const made = await call('POST', '/api/composites', { title: 'Out of gas', uses: [vehicle, can], background, seconds: 20 });
  const project = getProject(made.id);
  const scene = project.scenes[0];
  const [cart, blue] = scene.composite.things;
  assert.ok(project.kit[blue.asset].spouts.right.x > 0.85, 'its spout was found');
  const things = [{ ...cart, tall: 1.9, turn: undefined, keys: [{ t: 0, side: 0.6, far: 4.6 }], cap: { x: 0.24, y: 0.42 } }, { ...blue, tall: 0.45, turn: undefined, keys: [{ t: 0, side: 1.3, far: 2.2 }] }];
  scene.composite = cleanScene({ ...scene.composite, view: VIEW, seconds: 40, camera: { kind: 'you' }, things, you: { does: [{ id: 'a1', what: 'take', thing: blue.id }, { id: 'a2', what: 'pour', thing: blue.id, to: cart.id }] } });
  const files = fs.readdirSync(kitDir(projectDir(project.id), cart.asset)).map((f) => path.join(kitDir(projectDir(project.id), cart.asset), f));
  const had = files.map((f) => fs.readFileSync(f).toString('base64'));
  const plan = planOf(project, scene.composite);
  assert.deepEqual(plan.you.problems, []);
  const [job] = plan.you.caps;
  const [w, h] = [540, 960];
  const draw = async (t) => { const file = path.join(dir, `cap-${t}.png`); await stillAt(project, t, file, { width: w, height: h, sceneId: scene.id, only: 'things' }); return pixelsOf(file); };
  const frame = capOn(plan.things[0], plan.assets[cart.asset], whereOf(plan, plan.things[0], 0));
  // The middle of what is seen at a spot beside the cap, so many metres to the right and up.
  const at = (pixels, t, right, up, r = 1) => {
    const [x, y, z] = frame.at.map((v, i) => v + frame.right[i] * right + frame.up[i] * up);
    const p = toPictureFrom(plan.view, eyesOf(plan, t), { side: x, above: y, far: -z }, w / h);
    const sum = [0, 0, 0, 0];
    for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) for (let k = 0; k < 4; k += 1) sum[k] += pixels[((Math.round(p.y * h) + dy) * w + Math.round(p.x * w) + dx) * 4 + k];
    return sum.map((v) => v / (2 * r + 1) ** 2);
  };
  const bright = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const s = plan.you.size * HAND;
  const [before, opened, runs, after] = [job.off - 0.3, job.off + TAKE.hangs - 0.55, (job.run.at + job.run.to) / 2, job.on + BACK.hangs + 0.1].map((t) => Math.round(t * 100) / 100);
  for (const t of [before, after]) {
    const pixels = await draw(t);
    const beside = Math.min(...[-0.13, 0.13].map((x) => bright(at(pixels, t, x, 0))));
    const cap = [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].map(([x, y]) => bright(at(pixels, t, x * CAP.wide * s, y * CAP.wide * s)));
    assert.ok(beside > 110, `beside it is the vehicle: ${beside}`);
    assert.ok(Math.max(...cap) < 0.6 * beside, `at ${t} the cap is ${cap.map(Math.round)} and the vehicle beside it ${Math.round(beside)}`);
  }
  const open = await draw(opened);
  const inside = at(open, opened, 0, 0);
  assert.ok(bright(inside) < 80 && inside[3] > 250, `it is dark in there, and nobody looks through the vehicle: ${inside}`);
  assert.ok(bright(at(open, opened, 0.035 * s * 1.35, 0)) > 75, 'the opening is smaller than the cap was');
  // All around it is a ring that covers the edge of the hole. Nowhere there is anything to be seen through.
  for (let a = 0; a < 360; a += 15) for (const r of [0.8, 1, 1.1, 1.2, 1.3]) {
    const [, , , much] = at(open, opened, Math.cos(a * RAD) * r * CAP.opening * s, Math.sin(a * RAD) * r * CAP.opening * s, 0);
    assert.ok(much > 250, `at ${a} degrees, ${r} of its size, one looks through the vehicle: ${much}`);
  }
  // Something golden falls from the spout into the opening.
  const pouring = await draw(runs);
  const gold = (c) => c[0] > 1.25 * c[2] && c[0] > c[1] && c[1] > 1.1 * c[2];
  let golden = 0;
  for (let up = 0; up < 0.07; up += 0.004) for (let right = -0.03; right < 0.03; right += 0.004) golden += gold(at(pouring, runs, right, up, 0)) ? 1 : 0;
  assert.ok(golden >= 5, `only ${golden} golden points`);
  assert.deepEqual(files.map((f) => fs.readFileSync(f).toString('base64')), had, 'the file of the vehicle is still the same');
  // Also when nobody walks there: the cap belongs to the vehicle.
  scene.composite = cleanScene({ ...scene.composite, camera: { kind: 'still' }, you: undefined });
  const still = await draw(0.5);
  const seen = toPictureFrom(plan.view, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }, { side: frame.at[0], above: frame.at[1], far: -frame.at[2] }, w / h);
  const i = (Math.round(seen.y * h) * w + Math.round(seen.x * w)) * 4;
  assert.ok(bright([...still.subarray(i, i + 4)]) < 80, `the cap is ${[...still.subarray(i, i + 4)]}`);
});
