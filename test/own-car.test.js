// The viewer in their own car: they look out of its window, open the door by its handle and get out. What has to be true for it to look real is measured
// here: the first moment is seen from where the background was seen, the hand is where the handle is, all of it is one movement, and nothing of the body goes
// through the door. The things in the scenes are plain shapes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';

const dir = sandbox();
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
const { createServer } = await import('../server.js');
const { drawClip } = await import('../src/draw.js');
const { decode } = await import('../src/mix.js');
const { getProject } = await import('../src/storage.js');
const { layRecordings } = await import('../src/recorded.js');
const { choicesFor, ideasFor, sentenceOf, sitsInCar, withSteps } = await import('../public/composer-you.js');
const { checkPlan } = await import('../public/composite/check.js');
const { CAR } = await import('../public/composite/car/measures.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
const { blocksOf, curve, HEARD, LONG, leverAt, OPEN, parked } = await import('../public/composite/seat.js');
const { soundsOf } = await import('../public/composite/sound.js');
const { eyesOf, youOf } = await import('../public/composite/you.js');
const { BODY, postureOf } = await import('../public/encounter/posture.js');
const { parts } = await import('../scripts/car/parts.mjs');
const FF = process.env.FFMPEG_PATH || 'ffmpeg';

const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const picture = (id, name, type, w, h, more = {}) => ({ id, name, kind: 'picture', original: [{ file: `${id}.png` }], width: w, height: h, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, from: { id: `p-${id}`, name, type }, ...more });
const kit = { can: picture('can', 'Plain canister', 'prop', 400, 520), cart: picture('cart', 'Cart', 'vehicle', 900, 450, { wheels: [{}, {}] }), hill: picture('hill', 'A hill', 'place', 360, 640) };
const video = { id: 'car-test', kit };
const VIEW = { horizon: 0.44, eye: 1.62, fov: 70 };
const VIEWS = [VIEW, { horizon: 0.45, eye: 1.5, fov: 55 }, { horizon: 0.42, eye: 1.8, fov: 50 }];
const CAN = { id: 't1', asset: 'can', name: 'Canister', tall: 0.36, keys: [{ t: 0, side: 0.9, far: 4.6 }] };
const CART = { id: 't2', asset: 'cart', name: 'Cart', tall: 1.5, keys: [{ t: 0, side: -0.6, far: 7.2 }] };
const sceneOf = (does, { things = [CAN, CART], view = VIEW, side = 'right', seconds, ...you } = {}) => {
  const scene = cleanScene({ ...blankScene(), background: { asset: 'hill' }, view, camera: { kind: 'you' }, things, you: { wait: 1, car: { side }, does: does.map((a, i) => ({ id: `a${i + 1}`, ...a })), ...you } });
  return { ...scene, seconds: seconds ?? Math.min(60, Math.ceil(planOf(video, scene).you.seconds * 10) / 10) };
};
const planned = (...args) => planOf(video, sceneOf(...args));
const OUT = [{ what: 'out' }, { what: 'wait', seconds: 1 }];
const STORY = [{ what: 'out' }, { what: 'take', thing: 't1' }, { what: 'give', thing: 't1', to: 't2' }, { what: 'back' }, { what: 'drives', thing: 't2' }];

test('whoever leans closer comes nearer to the window with the head, until what they say is over, and sits as before when the scene ends', () => {
  const WAITS = { what: 'wait', seconds: 1.5 };
  const LEANS = [WAITS, { what: 'closer' }, { what: 'say', wait: false }, { what: 'wait', seconds: 2.1 }];
  for (const side of ['right', 'left']) {
    const [plan, calm] = [planned(LEANS, { side }), planned([{ ...WAITS, seconds: 1.9 }, ...LEANS.slice(2)], { side })];
    assert.deepEqual([plan.you.seconds, plan.you.says], [calm.you.seconds, calm.you.says], 'it takes no time of its own');
    const by = (t) => { const [a, b] = [eyesOf(plan, t), eyesOf(calm, t)]; return [a.x - b.x, a.y - b.y, a.z - b.z, a.yaw - b.yaw, a.pitch - b.pitch, a.roll - b.roll]; };
    for (const t of [0, 1, 2.45, plan.seconds - 0.05, plan.seconds]) near(Math.max(...by(t).map(Math.abs)), 0, 0.003, `${side} at ${t}`);
    const [x, y, z, ...turned] = by(4);
    assert.ok(z > 0.025 && z < 0.06 && Math.abs(x) < 0.035 && Math.abs(y) < 0.015, `to the window: ${[x, y, z]}`);
    assert.ok(Math.sign(x) === (side === 'right' ? 1 : -1) && Math.max(...turned.map(Math.abs)) < 1, `and looks where they have looked: ${turned}`);
    // It begins and ends softly: never faster than a fifth of a metre in a second, and without any jerk.
    const way = Array.from({ length: Math.round(plan.seconds * 50) }, (_, i) => eyesOf(plan, i / 50));
    const fast = way.slice(1).map((e, i) => Math.hypot(e.x - way[i].x, e.y - way[i].y, e.z - way[i].z) * 50);
    assert.ok(Math.max(...fast) < 0.2 && Math.max(...fast.slice(1).map((v, i) => Math.abs(v - fast[i]))) < 0.02, `${Math.max(...fast)}`);
  }
  // As long as the words last, and the scene waits until they sit as before.
  const long = planned([WAITS, { what: 'closer' }, { what: 'say', wait: false, seconds: 3 }, { what: 'wait', seconds: 0.5 }]);
  const quiet = planned([{ ...WAITS, seconds: 1.9 }, { what: 'say', wait: false, seconds: 3 }, { what: 'wait', seconds: 0.5 }], { seconds: long.seconds });
  const closer = (t) => eyesOf(long, t).z - eyesOf(quiet, t).z;
  assert.ok(closer(long.you.says + 2.9) > 0.035, `still there while they speak: ${closer(long.you.says + 2.9)}`);
  near(closer(long.seconds), 0, 0.002, 'and back in the end');
  // Whoever gets out then leans back first, and whoever stands there bends to the front.
  const out = planned([WAITS, { what: 'closer' }, { what: 'out' }]);
  const [lean, leaves] = [out.you.does.find((d) => d.what === 'closer'), out.you.car.leaves];
  assert.ok(leaves.at >= lean.to, `${leaves.at} and ${lean.to}`);
  const [there, still] = [[{ what: 'closer' }, { what: 'wait', seconds: 2.5 }], [{ what: 'wait', seconds: 2.9 }]].map((does) => planned(does, { car: undefined }));
  assert.ok(eyesOf(there, 2.4).z - eyesOf(still, 2.4).z > 0.05 && Math.abs(eyesOf(there, there.seconds).z - eyesOf(still, there.seconds).z) < 0.005);
  assert.equal(sentenceOf({ what: 'closer' }), 'Lean closer to see better');
  assert.ok(choicesFor(planned([]), [])['You do'].some((x) => x.what === 'closer'));
});

test('the first moment is seen from the seat exactly as the background was, at either door', () => {
  for (const view of VIEWS) for (const side of ['right', 'left']) {
    const plan = planned(OUT, { view, side });
    const e = eyesOf(plan, 0);
    for (const k of ['x', 'y', 'z']) near(e[k], 0, 0.004, `${side} ${k}`);
    for (const k of ['yaw', 'pitch', 'roll']) near(e[k], 0, 0.6, `${side} ${k}`);
    // The lower edge of the window is at the lower edge of the picture, its upper one above it, and the door as close as in a car.
    const { at, size } = parked(view, plan.you.size, side);
    const tall = 2 * Math.tan((view.fov * Math.PI) / 360);
    const low = view.horizon + (view.eye - at[1]) / (-at[2] * tall);
    assert.ok(low > 0.86 && low < 1.02, `its edge is at ${low}`);
    assert.ok(view.horizon - (at[1] + CAR.window[1][1] * size - view.eye) / (-at[2] * tall) < 0.02, 'no roof in the picture');
    assert.ok(-at[2] / size > 0.38 && -at[2] / size < 0.58);
  }
});

test('the left door is the right one in a mirror', () => {
  // Whoever is met stands on the other side then, because the eyes go to them as soon as one is out of the car.
  const other = [CAN, CART].map((x) => ({ ...x, keys: x.keys.map((k) => ({ ...k, side: -k.side })) }));
  const [a, b] = [planned(OUT, { side: 'right' }), planned(OUT, { side: 'left', things: other })];
  for (let t = 1.2; t < a.you.seconds; t += 0.31) {
    const [p, q] = [eyesOf(a, t), eyesOf(b, t)];
    // Only the life in the movement, such as the breath, isn't mirrored.
    near(p.x, -q.x, 0.03, `x at ${t}`); near(p.y, q.y, 0.02, `y at ${t}`); near(p.z, q.z, 0.02, `z at ${t}`); near(p.yaw, -q.yaw, 3, `yaw at ${t}`);
    const [c, d] = [youOf(a).car(t), youOf(b).car(t)];
    near(c.open, d.open, 1e-9);
    assert.ok(!c.mirrored && d.mirrored);
  }
});

test('getting out is one movement, and nobody gets longer arms or legs for it', () => {
  for (const [view, side] of [[VIEW, 'right'], [VIEWS[1], 'left']]) {
    const plan = planned(OUT, { view, side });
    const { body, steps } = youOf(plan);
    const { size } = plan.you;
    const every = 1 / 60;
    const most = { eye: 0, turn: 0, jerk: 0, leg: 0, arm: 0 };
    const list = [];
    for (let t = 0; t <= plan.seconds; t += every) {
      const [e, b] = [eyesOf(plan, t), body(t)];
      const pose = postureOf({ ...b, size });
      const { walk: w } = b;
      const [cos, sin] = [Math.cos(w.turn), Math.sin(w.turn)];
      for (const [name, out] of [['right', 1], ['left', -1]]) {
        const [hx, hy] = [out * 0.088 * size, (BODY.hip - 0.02) * size];
        const hip = [pose.middle[0] + cos * hx, pose.middle[1] + hy, pose.middle[2] + sin * hx];
        const foot = w[name];
        assert.ok(foot.up > -0.001, 'no foot in the ground');
        most.leg = Math.max(most.leg, Math.hypot(hip[0] - foot.x, hip[1] - foot.up - 0.092, hip[2] - foot.z) / (0.898 * size));
        const hand = b.hands?.[name];
        if (hand?.much > 0.95) { const s = pose.body([out * 0.183 * size, BODY.shoulder * size, 0.006]); most.arm = Math.max(most.arm, Math.hypot(...s.map((v, k) => v - hand.at[k])) / (0.554 * size)); }
      }
      list.push(e);
      if (list.length > 2) {
        const [p, q, r] = list.slice(-3);
        const by = (a, c, keys) => Math.hypot(...keys.map((k) => a[k] - c[k]));
        most.eye = Math.max(most.eye, by(r, q, ['x', 'y', 'z']) / every);
        most.turn = Math.max(most.turn, by(r, q, ['yaw', 'pitch']) / every);
        most.jerk = Math.max(most.jerk, Math.hypot(...['x', 'y', 'z'].map((k) => p[k] - 2 * q[k] + r[k])) / every ** 2);
      }
    }
    assert.ok(most.eye < 1.2, `the eyes move ${most.eye} metres in a second`);
    assert.ok(most.turn < 170, `the head turns ${most.turn} degrees in a second`);
    assert.ok(most.jerk < 6, `and is pushed with ${most.jerk}`);
    assert.ok(most.leg < 1.0, `a leg is ${most.leg} of its length`);
    assert.ok(most.arm < 1.08, `an arm is ${most.arm} of its length`); // a shoulder goes along by some centimetres
    // Both feet come down outside, the one beside the door first, and then they stand still.
    const { at, seconds } = plan.you.car.leaves;
    assert.deepEqual(steps.slice(0, 2).map((s) => s.right), side === 'right' ? [true, false] : [false, true]);
    assert.ok(steps[0].t > at + 3 && steps[1].t < at + seconds);
    const [last, end] = [body(steps[1].t + 0.02), body(plan.seconds)];
    for (const name of ['right', 'left']) for (const k of ['x', 'z', 'up']) near(last.walk[name][k], end.walk[name][k], 0.012, `${name} ${k}`);
    // They stand upright between the car and its open door.
    near(eyesOf(plan, plan.seconds).y, 0, 0.03, 'as high as in the first moment');
  }
});

test('nothing of the body goes through the door or the sill', () => {
  const all = parts().filter((p) => p.sdf && p.group !== 'lever');
  for (const [view, side] of [[VIEW, 'right'], [VIEWS[1], 'left']]) {
    const plan = planned(OUT, { view, side });
    const { body, car } = youOf(plan);
    const { size } = plan.you;
    const worst = {};
    for (let t = 1; t < 6; t += 1 / 16) {
      const [{ walk: w }, c] = [body(t), car(t)];
      const a = (c.open * Math.PI) / 180;
      const inside = ([x, y, z]) => [((c.mirrored ? -1 : 1) * (x - c.at[0])) / c.size, (y - c.at[1]) / c.size, (z - c.at[2]) / c.size];
      const inDoor = ([x, y, z]) => { const [dx, dz] = [x - CAR.hinge[0], z - CAR.hinge[1]]; return [CAR.hinge[0] + dx * Math.cos(a) - dz * Math.sin(a), y, CAR.hinge[1] + dx * Math.sin(a) + dz * Math.cos(a)]; };
      for (const name of ['right', 'left']) for (const k of [-0.05, 0.03, 0.11, 0.18]) {
        const f = w[name];
        const p = inside([f.x + Math.sin(f.turn) * k * size, f.up + 0.045 * size, f.z - Math.cos(f.turn) * k * size]);
        for (const q of all) { const d = q.sdf(...(q.group === 'body' ? p : inDoor(p))) * size - 0.035 * size; if (d < (worst[q.name]?.d ?? 0)) worst[q.name] = { d, t, name }; }
      }
    }
    for (const [what, { d, t, name }] of Object.entries(worst)) assert.ok(d > -0.035, `the ${name} shoe is ${(-d * 100).toFixed(1)} cm in the ${what} at ${t.toFixed(2)}, ${side}`);
  }
});

test('the hand has the handle while it is pulled, the lock lets go of the door, and then it opens', () => {
  const plan = planned(OUT);
  const { body, car } = youOf(plan);
  const { at } = plan.you.car.leaves;
  const lever = leverAt(plan.you.car);
  const hand = (t) => body(t).hands.right;
  assert.ok(Math.hypot(...hand(at).at.map((v, k) => v - lever[k])) > 0.25, 'it lies on the leg before');
  // From the wrist to the handle. Its loose end comes a few centimetres into the car when it is pulled, and the hand goes along.
  near(Math.hypot(...hand(at + 0.94).at.map((v, k) => v - lever[k])), 0.11, 0.035);
  assert.ok(hand(at + 1.15).at[2] > hand(at + 0.94).at[2] + 0.02);
  assert.ok(hand(at + 1.05).pose.hook > 0.95 && !(hand(at + 0.4).pose.hook > 0.05), 'and the fingers close around it only there');
  assert.ok(car(at + 0.9).pull < 1 && car(at + 1.2).pull > 30 && car(at + 2.2).pull < 1, 'the handle springs back');
  assert.equal(car(at + 1.1).open, 0, 'closed until the handle has been pulled');
  let last = 0;
  for (let t = 1.15; t < 3; t += 0.05) { const { open } = car(at + t); assert.ok(open >= last, 'the door never goes back'); last = open; }
  near(car(plan.seconds).open, OPEN, 0.01);
  // What is heard is heard then.
  const { hits } = soundsOf(plan);
  assert.deepEqual(HEARD.map(([name]) => hits.find((h) => h.name === name)?.near), [true, true, true]);
  for (const [name, when] of HEARD) near(hits.find((h) => h.name === name).at, at + when, 0.002, name);
  assert.ok(hits.filter((h) => /^step-/.test(h.name)).length >= 2);
});

test('a curve starts and ends at rest, and goes through its points without a corner', () => {
  const f = curve([[0, 0], [1, 5], [2, 4], [4, 10]]);
  for (const [t, v] of [[-1, 0], [0, 0], [1, 5], [2, 4], [4, 10], [9, 10]]) near(f(t), v, 1e-9);
  const slope = (t) => (f(t + 1e-5) - f(t - 1e-5)) / 2e-5;
  const bend = (t) => (f(t + 1e-3) - 2 * f(t) + f(t - 1e-3)) / 1e-6;
  near(slope(1e-4), 0, 0.01); near(slope(4 - 1e-4), 0, 0.01);
  for (const t of [1, 2]) { near(slope(t - 2e-5), slope(t + 2e-5), 0.01); near(bend(t - 2e-3), bend(t + 2e-3), 0.3); }
});

test('whoever wants to do something out there gets out first, by themselves', () => {
  const { you } = planned([{ what: 'take', thing: 't1' }]);
  assert.deepEqual(you.does.map((d) => `${d.added ? 'by itself ' : ''}${d.what}`), ['by itself out', 'by itself walk', 'take']);
  assert.ok(you.does.every((d) => d.id === 'a1'));
  // Looking, waiting, speaking and waving can be done from the seat.
  const stays = planned([{ what: 'look', to: 't1' }, { what: 'wave', to: 't2' }, { what: 'say' }, { what: 'wait' }]);
  assert.ok(!stays.you.does.some((d) => d.what === 'out') && !stays.you.car.leaves);
  assert.equal(youOf(stays).car(stays.seconds).open, 0);
  assert.deepEqual(stays.you.problems, []);
  assert.deepEqual(planned([{ what: 'out' }, { what: 'out' }]).you.problems.map((p) => p.text), ['You have already got out of your car.']);
  assert.deepEqual(planned([{ what: 'out' }], { car: undefined }).you.problems.map((p) => p.text), ['You don\'t sit in a car in this scene.']);
  // Slower, when somebody says so.
  near(planned([{ what: 'out', seconds: 7 }]).you.car.leaves.seconds, 7, 0.001);
  near(planned([{ what: 'out' }]).you.car.leaves.seconds, LONG, 0.001);
});

test('the way goes around the own car and its open door', () => {
  for (const side of ['right', 'left']) {
    const plan = planned([{ what: 'walk', to: { side: side === 'right' ? 4 : -4, far: 0.2 } }, { what: 'walk', to: { side: side === 'right' ? -4 : 4, far: 0.4 } }], { side, things: [] });
    assert.deepEqual(plan.you.problems, []);
    const { body } = youOf(plan);
    const blocks = blocksOf(plan.you.car, OPEN);
    const inside = ({ x, z }) => blocks.find((b) => Math.abs(x - b.x) < b.wide + 0.12 && Math.abs(z - b.z) < b.deep + 0.12);
    for (let t = plan.you.car.leaves.at + LONG; t < plan.seconds; t += 0.05) assert.ok(!inside(body(t).walk), `in the ${side} car at ${t.toFixed(2)}`);
    assert.ok(Math.abs(body(plan.seconds).walk.x) > 2.5, 'and gets to the other side');
  }
});

test('what stands where the door opens is said, and nothing else', () => {
  const said = (side, far, more = {}) => planned(OUT, { things: [{ ...CAN, keys: [{ t: 0, side, far }] }], ...more }).you.problems.map((p) => p.text);
  assert.match(said(0.1, 0.9)[0], /^Canister stands where the door of your car opens\. Move it about \d\.\d metres further away\.$/);
  assert.match(said(0.1, 0.9, { side: 'left' })[0], /door of your car opens/);
  assert.deepEqual(said(0.9, 4.6), []);
  assert.ok(checkPlan(planned(OUT, { things: [{ ...CAN, keys: [{ t: 0, side: 0.1, far: 0.9 }] }] })).found.some((f) => f.kind === 'impossible'));
  assert.ok(!checkPlan(planned(STORY)).found.some((f) => ['impossible', 'floating', 'sudden jump', 'collision', 'cut off'].includes(f.kind)));
});

test('the next scene goes on in the car, or beside it', () => {
  const next = onwardFrom(video, sceneOf(STORY));
  assert.deepEqual(next.you.car, { side: 'right', out: true });
  const [before, after] = [planned(STORY), planOf(video, next)];
  const [a, b] = [youOf(before).body(before.seconds).walk, youOf(after).body(0).walk];
  near(a.x, b.x, 0.01); near(a.z, b.z, 0.01);
  const [c, d] = [youOf(before).car(before.seconds), youOf(after).car(0)];
  assert.deepEqual([d.at, d.size, d.mirrored], [c.at, c.size, c.mirrored]);
  near(d.open, c.open, 0.01);
  assert.ok(!sitsInCar(after) && soundsOf(after).inside === undefined);
  // Who has only looked out of the window still sits there, and can get out in the next scene.
  const stays = onwardFrom(video, sceneOf([{ what: 'look', to: 't1' }], { side: 'left' }));
  assert.deepEqual(stays.you.car, { side: 'left' });
  const goes = planOf(video, cleanScene({ ...stays, seconds: 8, you: { ...stays.you, does: [{ id: 'b1', what: 'out' }] } }));
  assert.deepEqual(goes.you.problems, []);
  assert.ok(sitsInCar(planOf(video, stays)) && goes.you.car.leaves);
  // The look goes on where it was, out of the window as beside the car, so nobody can see that a new scene begins.
  for (const scene of [sceneOf(STORY), sceneOf([{ what: 'look', to: 't1' }]), sceneOf([{ what: 'look', to: 't2' }], { side: 'left' })]) {
    const [was, is] = [scene, onwardFrom(video, scene)].map((c) => planOf(video, c));
    const [e, f] = [eyesOf(was, was.seconds), eyesOf(is, 0)];
    for (const k of ['x', 'y', 'z']) near(e[k], f[k], 0.001, k);
    for (const k of ['yaw', 'pitch', 'roll']) near(e[k], f[k], 0.05, k);
  }
  assert.equal(onwardFrom(video, { ...sceneOf(STORY), fade: { out: 2 } }).fade, undefined, 'and it does not get dark again');
});

test('from further away the car is left out, and the check says so', () => {
  const plan = planned(STORY);
  const { car } = youOf(plan);
  const { at, seconds } = plan.you.car.leaves;
  assert.ok(car(0).near && car(at + 2).near && car(at + seconds + 0.1).near);
  assert.ok(!car(plan.seconds).near);
  const said = (p) => checkPlan(p).found.filter((f) => f.kind === 'own car').length;
  assert.equal(said(plan), 0, 'whoever walks ahead never sees it from there');
  assert.equal(said(planned([{ what: 'walk', to: { side: 0, far: 6 } }, { what: 'look', to: { side: 0, far: -4 } }, { what: 'walk', to: { side: 5, far: -3 } }], { things: [] })), 1);
});

test('what is saved of the car, and what is left out', () => {
  const kept = (car) => cleanScene({ ...blankScene(), camera: { kind: 'you' }, you: { does: [], car } }).you.car;
  assert.deepEqual(kept({ side: 'left', evil: 1 }), { side: 'left' });
  assert.deepEqual(kept({ side: 'up', out: 'yes' }), { side: 'right' });
  assert.deepEqual(kept({ side: 'right', out: true }), { side: 'right', out: true });
  assert.equal(kept('right'), undefined);
  const s = sceneOf(STORY);
  assert.deepEqual(cleanScene(s), { ...s }, 'cleaned twice is the same');
});

test('the page offers the whole story from the seat with one click', () => {
  const plan = planned([]);
  assert.ok(sitsInCar(plan));
  const [first, pours, second] = ideasFor(plan, []);
  assert.equal(first.label, 'Get out of your car, pick up Canister and give it to Cart, then it drives away');
  assert.ok(first.main);
  assert.deepEqual(first.does.map((d) => d.what), ['out', 'take', 'give', 'starts', 'back', 'drives']);
  assert.deepEqual([pours.label, pours.does.map((d) => d.what)], ['Get out of your car, pick up Canister and fill up Cart with it, then it drives away', ['out', 'take', 'pour', 'starts', 'back', 'drives']]);
  assert.equal(second.label, 'Open the door and get out of your car');
  assert.deepEqual(ideasFor(plan, [], { words: 'Hang on!' })[0].does.slice(0, 2), [{ what: 'out' }, { what: 'say', wait: false }]);
  assert.ok(choicesFor(plan, [])['You do'].some((x) => x.what === 'out'));
  const done = withSteps([], first.does);
  const after = planned(done);
  assert.deepEqual(after.you.problems, []);
  assert.ok(!choicesFor(after, done)['You do'].some((x) => x.what === 'out'), 'only once');
  assert.ok(!ideasFor(planned([], { car: undefined }), []).some((x) => x.does.some((d) => d.what === 'out')), 'and only for whoever sits in a car');
  assert.equal(sentenceOf({ what: 'out' }), 'Open the door and get out of your car');
});

test('the place sounds dull through the closed door, and clear once it is open', async () => {
  const plan = planned(OUT);
  const { inside, loops } = soundsOf(plan);
  assert.deepEqual(inside[0], [0, 0]);
  assert.equal(inside.at(-1)[1], 1);
  assert.ok(inside.every(([t, much], i) => !i || (t > inside[i - 1][0] && much >= inside[i - 1][1])));
  assert.ok(inside[1][0] >= plan.you.car.leaves.at + 1.1, 'not before the door opens');
  const file = path.join(dir, 'door.wav');
  const clear = path.join(dir, 'clear.wav');
  await layRecordings({ seconds: plan.seconds, loops, inside, target: file });
  await layRecordings({ seconds: plan.seconds, loops, target: clear });
  const [x, y] = [await decode(file), await decode(clear)];
  // How much there is of what lies high: the difference from one sample to the next.
  const high = (s, a, b) => { let sum = 0; for (let i = Math.round(a * 48000); i < b * 48000; i += 1) sum += (s[i + 1] - s[i]) ** 2; return 10 * Math.log10(sum); };
  assert.ok(high(y, 0.2, 1.9) - high(x, 0.2, 1.9) > 9, `${high(y, 0.2, 1.9)} and ${high(x, 0.2, 1.9)}`);
  near(high(y, 4, plan.seconds - 0.1), high(x, 4, plan.seconds - 0.1), 0.01, 'the same outside');
});

test('the file of the car fits its measures', () => {
  const all = fs.readFileSync(path.join(import.meta.dirname, '..', 'public', 'composite', 'car', 'car.bin'));
  const head = JSON.parse(all.subarray(8, 8 + all.readUInt32LE(0)).toString());
  assert.deepEqual(head.CAR, JSON.parse(JSON.stringify(CAR)), 'after a change in measures.js it has to be made again, see scripts/car/make.mjs');
  assert.ok(head.meshes.length > 10 && head.meshes.some((m) => m.group === 'door') && head.meshes.some((m) => m.group === 'lever'));
});

test('the window frames the place without changing it, and the open door shows it', { skip: BROWSER ? false : 'no browser here that draws' }, async () => {
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const call = async (method, url, body, type = 'application/json') => (await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'content-type': type }, body: type === 'application/json' ? JSON.stringify(body) : body })).json();
  try {
    // An evening sky over a meadow, in plain colours.
    const file = path.join(dir, 'meadow.png');
    spawnSync(FF, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=0xc05038:s=360x282:d=1', '-f', 'lavfi', '-i', 'color=0x3c5a28:s=360x358:d=1', '-filter_complex', 'vstack', '-frames:v', '1', file]);
    const { id } = await call('POST', '/api/library/trays', {});
    await call('POST', `/api/library/trays/${id}?name=meadow.png`, fs.readFileSync(file), 'application/octet-stream');
    const [place] = (await call('PUT', `/api/library/trays/${id}`, { type: 'place', name: 'Meadow' })).added;
    const made = await call('POST', '/api/composites', { title: 'Meadow', uses: [], background: place, seconds: 2 });
    const [W, H] = [180, 320];
    const show = async (name, you, moments) => {
      const c = cleanScene({ ...blankScene(), background: made.scenes[0].composite.background, view: VIEW, light: { side: 20, high: 30, shadow: 0.3, blur: 0.6, much: 0.6, haze: 0, grain: 0, bright: 0, warm: 0 }, camera: { kind: 'you' }, you });
      const target = path.join(dir, `${name}.mov`);
      const frames = Math.round(moments.at(-1) * 10) + 1;
      await drawClip({ composition: planOf(getProject(made.id), { ...c, seconds: 8 }), compositionKey: name, passes: 1, seconds: frames / 10, frames, fps: 10, first: 0, width: W, height: H, png: true }, target, { check: () => {}, onProgress: () => {}, codec: ['-c:v', 'png', '-pix_fmt', 'rgb24'] });
      const out = spawnSync(FF, ['-v', 'error', '-i', target, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e9 }).stdout;
      return moments.map((t) => (x, y) => { const at = (Math.round(t * 10) * W * H + Math.round(y * H) * W + Math.round(x * W)) * 3; return [...out.subarray(at, at + 3)]; });
    };
    const [first, open] = await show('car', { does: [{ id: 'a1', what: 'out' }], wait: 0, car: { side: 'right' } }, [0, 2.7]);
    const [bare] = await show('bare', { does: [] }, [0]);
    const apart = (a, b) => Math.max(...a.map((v, k) => Math.abs(v - b[k])));
    for (const [x, y] of [[0.5, 0.2], [0.8, 0.35], [0.5, 0.55], [0.8, 0.8]]) assert.ok(apart(first(x, y), bare(x, y)) < 14, `seen through the window at ${x} ${y}: ${first(x, y)} and ${bare(x, y)}`);
    // The sky shines a little on the upper edge of the door, but it stays darker than the meadow.
    const bright = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    for (const [x, y] of [[0.03, 0.03], [0.6, 0.985]]) assert.ok(bright(first(x, y)) < 0.65 * bright(bare(x, y)), `the car is dark at ${x} ${y}: ${first(x, y)}`);
    const [r, g, b] = open(0.85, 0.6);
    assert.ok(g > r && g > b && g > 40, `the meadow beside the open door: ${open(0.85, 0.6)}`);
  } finally { server.close(); server.closeAllConnections(); }
});
