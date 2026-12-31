// The viewer in a scene of somebody's own files: walks up to something, picks it up, carries it, hands it over. What has to be true for it to look real
// is measured here: nothing is at two places at once, the hand is where the handle is, and nothing jumps. The things are plain shapes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { choicesFor, firstPart, ideasFor, ideasWith, secondsToSay, sentenceOf, withSteps } from '../public/composer-you.js';
import { checkPlan } from '../public/composite/check.js';
import { pointOf, RAD, toPictureFrom, widthOf } from '../public/composite/moves.js';
import { tankIn } from '../public/composite/cap.js';
import { onwardFrom } from '../public/composite/onward.js';
import { blankScene, cleanScene, planOf } from '../public/composite/plan.js';
import { soundsOf } from '../public/composite/sound.js';
import { findWay, within } from '../public/composite/ways.js';
import { bodyFor, endsOf, eyesOf, isYou, leaned, leansAt, leansBack, takesAt, tiltAt, TIMES, turnedAt, whereOf, youOf } from '../public/composite/you.js';

const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const picture = (id, name, type, w, h, more = {}) => ({ id, name, kind: 'picture', original: [{ file: `${id}.png` }], width: w, height: h, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, from: { id: `p-${id}`, name, type }, ...more });
const eye = (x) => ({ x, y: 0.2, r: 0.03, edge: [] });
const kit = {
  can: picture('can', 'Plain canister', 'prop', 400, 520), box: picture('box', 'Crate', 'prop', 700, 600), cart: picture('cart', 'Cart', 'vehicle', 900, 450, { wheels: [{}, {}] }),
  ned: picture('ned', 'Paper figure', 'character', 300, 900, { eyes: [eye(0.4), eye(0.6)] }), case: { ...picture('case', 'Case', 'prop', 1217, 1000), kind: 'model', original: [{ file: 'case.glb' }], figure: { clips: [], moves: [], can: {}, size: { x: 0.42, y: 0.345, z: 0.13 } } },
  van: picture('van', 'Van', 'vehicle', 900, 520, { wheels: [0.8, 0.2].map((x) => ({ x, y: 0.86, r: 0.14 })), eyes: [eye(0.45), eye(0.49)] }), hill: picture('hill', 'A hill', 'place', 1080, 1920),
};
const video = { id: 'you-test', kit };
const VIEW = { horizon: 0.44, eye: 1.62, fov: 70 };
const CAN = { id: 't1', asset: 'can', name: 'Canister', tall: 0.36, keys: [{ t: 0, side: 0.75, far: 3.1 }] };
const CART = { id: 't2', asset: 'cart', name: 'Cart', tall: 1.5, keys: [{ t: 0, side: -0.6, far: 5.6 }] };
const NED = { id: 't3', asset: 'ned', name: 'Ned', tall: 1.7, keys: [{ t: 0, side: 1.2, far: 5 }] };
const CASE = { id: 't4', asset: 'case', name: 'Case', tall: 0.34, keys: [{ t: 0, side: -0.5, far: 2.4 }], look: { facing: 25 } };
const sceneOf = (does, { things = [CAN, CART], view = VIEW, seconds, ...you } = {}) => {
  const scene = cleanScene({ ...blankScene(), background: { asset: 'hill' }, view, camera: { kind: 'you' }, things, you: { does: does.map((a, i) => ({ id: `a${i + 1}`, ...a })), ...you } });
  return { ...scene, seconds: seconds ?? Math.min(60, Math.ceil(planOf(video, scene).you.seconds * 10) / 10) };
};
const planned = (...args) => planOf(video, sceneOf(...args));
const STORY = [{ what: 'take', thing: 't1' }, { what: 'give', thing: 't1', to: 't2' }, { what: 'back' }, { what: 'drives', thing: 't2' }];
const thingIn = (plan, id) => plan.things.find((x) => x.id === id);
const spotOf = (plan, id, t) => { const w = whereOf(plan, thingIn(plan, id), t); return [w.side, w.above, w.far]; };
const away = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
// Where its handle and its foot are seen at a moment, however it leans and however far it is tipped.
function drawn(plan, id, t) {
  const w = whereOf(plan, thingIn(plan, id), t);
  const e = eyesOf(plan, t);
  const { grip, flat } = w.hold ?? youOf(plan).you.holds.find((h) => h.thing === id);
  const by = flat ? leansAt(w, t, [e.x, plan.view.eye + e.y, -e.z], youOf(plan).body(t).walk) : { turn: 0, lean: 0 };
  const plus = (a, b) => a.map((v, i) => v + b[i]);
  if (!w.hold) { const foot = [w.side, w.above, -w.far]; return [...plus(foot, leaned(grip, by)), ...foot]; }
  const handle = [w.side + grip.side, w.above + grip.above, -w.far];
  const tilt = tiltAt(w.hold, t) * RAD;
  const [across, down] = [-grip.side * Math.cos(tilt) - grip.above * Math.sin(tilt), grip.side * Math.sin(tilt) - grip.above * Math.cos(tilt)];
  return [...handle, ...plus(handle, leaned({ side: across, above: down }, by))];
}

test('in the first moment everything is seen as the background was, whoever looked there', () => {
  for (const view of [VIEW, { horizon: 0.3, eye: 1.4, fov: 55 }, { horizon: 0.62, eye: 1.85, fov: 40 }]) {
    const e = eyesOf(planned(STORY, { view }), 0);
    for (const k of ['x', 'y', 'z']) near(e[k], 0, 0.03, k);
    for (const k of ['yaw', 'pitch', 'roll']) near(e[k], 0, 0.9, k);
    assert.ok(Math.abs(bodyFor(view).tall / view.eye - 1.07) < 0.02, 'as tall as the eyes were high');
  }
});

test('the small steps in between are put in by themselves, and everything happens in its order', () => {
  const { you } = planned(STORY);
  assert.deepEqual(you.does.map((d) => `${d.added ? 'by itself ' : ''}${d.what}`), ['by itself walk', 'take', 'by itself walk', 'give', 'back', 'drives']);
  assert.deepEqual(you.problems, []);
  for (const [i, d] of you.does.entries()) { assert.ok(d.to > d.from); if (i) assert.ok(d.from >= you.does[i - 1].from, 'one after the other'); }
  // Whoever gives what is still on the ground picks it up first.
  assert.deepEqual(planned([STORY[1]]).you.does.map((d) => d.what), ['walk', 'take', 'walk', 'give']);
  // Who already stands there doesn't walk there once more.
  assert.deepEqual(planned([{ what: 'walk', to: 't1' }, STORY[0]]).you.does.map((d) => `${d.added ? '*' : ''}${d.what}`), ['walk', 'take']);
  // It is as long as the list says, with the time before and after it.
  near(planned(STORY, { wait: 2 }).you.seconds, you.seconds + 1.4, 0.01);
  near(planned(STORY, { stay: 3 }).you.seconds, you.seconds + 3, 0.01);
});

test('the way that comes before something is walked as fast as that says, and with the eyes where it says', () => {
  const steps = { take: { thing: 't1' }, give: { thing: 't1', to: 't2' }, pour: { thing: 't1', to: 't2' }, touch: { to: 't2' } };
  for (const [what, more] of Object.entries(steps)) {
    const way = (own) => { const { you } = planned([...(more.thing && what !== 'take' ? [{ what: 'take', thing: 't1' }] : []), { what, ...more, ...own }], { things: [{ ...CAN, keys: [{ t: 0, side: 0.75, far: 5 }] }, { ...CART, keys: [{ t: 0, side: -0.6, far: 11 }] }] }); return { ...you.does.findLast((d) => d.what === 'walk'), looks: you.looks.filter((l) => l.to === 'path').length }; };
    const [slow, quick, ahead] = [{ pace: 0.9 }, { pace: 1.6 }, { pace: 0.9, glance: false }].map(way);
    assert.ok(slow.to - slow.from > 1.3 * (quick.to - quick.from), `${what}: ${slow.to - slow.from} and ${quick.to - quick.from} seconds`);
    assert.equal(slow.looks - ahead.looks, 1, `${what}: one look down at the way less`);
  }
});

test('something is always at one place only: on the ground, in a hand, or gone', () => {
  const plan = planned(STORY);
  const [take, give] = ['take', 'give'].map((what) => plan.you.does.find((d) => d.what === what));
  const [closes, opens] = [take.from + TIMES.grab, give.from + TIMES.given];
  for (let t = 0; t < plan.seconds; t += 0.05) {
    const w = whereOf(plan, thingIn(plan, 't1'), t);
    if (Math.abs(t - closes) < 0.02) continue;
    if (t < closes) { assert.deepEqual([w.side, w.above, w.far], [0.75, 0, 3.1], `on the ground at ${t}`); assert.ok(!w.held); }
    else if (t < opens) assert.equal(w.held, 'right', `in the hand at ${t}`);
    else if (t > opens + 0.4) assert.equal(w.seen, 0, `gone at ${t}`);
  }
  // Put down it stays where it was laid, in reach and on the ground.
  const down = planned([STORY[0], { what: 'put' }, { what: 'back' }]);
  const [side, above, far] = spotOf(down, 't1', down.seconds);
  const { walk } = youOf(down).body(down.you.does.find((d) => d.what === 'put').from + 1);
  assert.equal(above, 0);
  assert.ok(Math.hypot(side - walk.x, -far - walk.z) < 1, 'right before the feet');
  assert.ok(!whereOf(down, thingIn(down, 't1'), down.seconds).held);
});

test('whoever fills something up tips what is in their hand, hears it run in, and still has it afterwards', () => {
  const pour = { what: 'pour', thing: 't1', to: 't2' };
  const plan = planned([STORY[0], pour, { what: 'back' }, STORY[3]]);
  assert.deepEqual([plan.you.problems, plan.you.does.map((d) => d.what)], [[], ['walk', 'take', 'walk', 'pour', 'back', 'drives']]);
  // Whoever has it not in the hand yet picks it up first, and what is in the hand needs no name.
  assert.deepEqual([[pour], [STORY[0], { what: 'pour', to: 't2' }]].map((does) => planned(does).you.does.map((d) => d.what)), [['walk', 'take', 'walk', 'pour'], ['walk', 'take', 'walk', 'pour']]);
  // It is never gone, and never anywhere else than in this hand.
  const [hold] = plan.you.holds;
  for (let t = hold.from + 0.05; t < plan.seconds; t += 0.05) { const w = whereOf(plan, thingIn(plan, 't1'), t); assert.deepEqual([w.held, w.seen], ['right', 1], `at ${t}`); }
  assert.deepEqual(endsOf(plan).has, { right: 't1' });
  // First it is lifted up to the car, then it is tipped, and the one after the other the other way around.
  const { from, to } = plan.you.does.find((d) => d.what === 'pour');
  assert.deepEqual([from, from + TIMES.lifted, from + TIMES.tipped, to].map((t) => Math.round(tiltAt(hold, t))), [0, 0, 58, 0]);
  const [side, above, far] = spotOf(plan, 't1', from + TIMES.tipped);
  assert.ok(5.6 - far > 0.05 && 5.6 - far < 0.35 && Math.abs(side + 0.6) < widthOf(kit.cart, 1.5) / 2 && above > 0.5, `right before the car: ${side}, ${above}, ${far}`);
  // What runs is heard for exactly as long as it can run.
  const runs = (p) => soundsOf(p).hits.find((h) => h.name === 'pour');
  const { at, lasts } = runs(plan);
  for (let t = at; t < at + lasts; t += 0.05) assert.ok(tiltAt(hold, t) > 14, `tipped at ${t}`);
  near(runs(planned([STORY[0], { ...pour, seconds: 3 }])).lasts - lasts, 1.9, 0.02, 'as long as somebody wants');
  assert.ok(soundsOf(plan).hits.some((h) => h.name === 'can-touch' && h.at > from && h.at < at), 'and it touches the car before');
  assert.equal(soundsOf(planned(STORY)).hits.find((h) => h.name === 'pour'), undefined);
  // The side on which the hand is goes down, or the one that somebody wants.
  const most = (does) => { const p = planned(does); return p.you.holds[0].acts.reduce((v, a) => (a.tilt ? a.tilt : v), 0); };
  assert.deepEqual([{}, { way: 'left' }, { way: 'right' }].flatMap((more) => ['right', 'left'].map((hand) => most([{ ...STORY[0], hand }, { ...pour, ...more }]))), [58, -58, -58, -58, 58, 58]);
  // A 3D thing is turned while it comes up, when it is past the knee, so that one sees it from the side. And it has turned back when it hangs again.
  const flask = planned([{ what: 'take', thing: 't4' }, { what: 'pour', thing: 't4', to: 't2' }], { things: [CASE, CART] });
  const now = flask.you.does.at(-1).from;
  assert.deepEqual([now + 0.2, now + TIMES.lifted, flask.seconds].map((t) => Math.round(turnedAt(flask.you.holds[0], t))), [0, -90, 0]);
  // And what can't be done is said.
  const said = (does) => planned(does).you.problems.map((p) => p.text);
  assert.deepEqual([said([{ what: 'pour', to: 't2' }]), said([STORY[0], { ...pour, to: 't9' }])], [['There is nothing in your hand that you could fill it up with.'], ['What you should fill up is not in the scene any more.']]);
  const wrong = checkPlan(plan).found.filter((f) => f.who === 'Canister' && f.kind !== 'soft');
  assert.deepEqual(wrong, [], 'and nothing about it looks wrong');
});

test('the hand closes exactly at the handle, as it is seen from there', () => {
  for (const things of [[CAN, CART], [{ ...CAN, tall: 0.12 }, CART], [{ ...CAN, tall: 0.75, keys: [{ t: 0, side: -1.4, far: 4 }] }, CART], [{ ...CASE, id: 't1' }, CART]]) {
    const plan = planned(STORY, { things });
    const all = youOf(plan);
    const [hold] = all.you.holds;
    const { walk } = all.body(hold.from);
    const e = eyesOf(plan, hold.from);
    const stood = { side: things[0].keys[0].side, above: 0, far: things[0].keys[0].far, tall: things[0].tall };
    const p = leaned(hold.grip, hold.flat ? leansAt(stood, hold.from, [e.x, plan.view.eye + e.y, -e.z], walk) : { turn: 0, lean: 0 });
    assert.ok(away([stood.side + p[0], p[1], -stood.far + p[2]], hold.spot) < 0.004, 'at the handle');
    // And it is in reach of somebody who bends down.
    assert.ok(Math.hypot(hold.spot[0] - walk.x, hold.spot[2] - walk.z) < 0.9 * plan.you.size);
  }
});

test('nothing jumps: not the eyes, not the head, and not what is carried', () => {
  const pour = { what: 'pour', thing: 't1', to: 't2' };
  const lists = [STORY, [STORY[0], pour, { what: 'put' }], [STORY[0], { ...pour, way: 'left' }, { what: 'give', thing: 't1', to: 't3', then: 'stays' }], [{ ...STORY[0], hand: 'left' }, pour, { what: 'walk', to: 't3' }], [{ what: 'wave', to: 't3' }, { what: 'take', thing: 't4' }, { what: 'take', thing: 't1' }, { what: 'put', thing: 't1' }, { what: 'touch', to: 't2' }, { what: 'give', thing: 't4', to: 't3', then: 'stays' }, { what: 'look', at: 'feet' }]];
  for (const does of lists) {
    const plan = planned(does, { things: [CAN, CART, NED, CASE] });
    assert.deepEqual(plan.you.problems, []);
    const every = 1 / 120;
    const most = { eye: 0, turn: 0, carried: 0 };
    let last = null;
    for (let t = 0; t < plan.seconds; t += every) {
      const now = { e: eyesOf(plan, t), carried: plan.you.holds.map((h) => (t > h.from - 0.05 && t < (h.then ? h.to + 0.05 : h.to ?? 99) ? drawn(plan, h.thing, t) : null)) };
      if (last) {
        most.eye = Math.max(most.eye, away([now.e.x, now.e.y, now.e.z], [last.e.x, last.e.y, last.e.z]) / every);
        most.turn = Math.max(most.turn, Math.hypot(now.e.yaw - last.e.yaw, now.e.pitch - last.e.pitch) / every);
        now.carried.forEach((p, i) => { if (p && last.carried[i]) most.carried = Math.max(most.carried, away(p, last.carried[i]) / every); });
      }
      last = now;
    }
    assert.ok(most.eye < 2.4, `the eyes move ${most.eye} metres in a second`);
    assert.ok(most.turn < 260, `the head turns ${most.turn} degrees in a second`);
    assert.ok(most.carried < 4, `what is carried moves ${most.carried} metres in a second`);
  }
});

test('what can\'t happen is said in plain words, and the rest of the list goes on', () => {
  const said = (does, more) => planned(does, more).you.problems.map((p) => p.text);
  assert.deepEqual(said([{ what: 'take', thing: 't2' }]), ['Cart is 1.5 metres tall. Nobody can pick that up with one hand.']);
  assert.deepEqual(said([{ what: 'take', thing: 't1' }, { what: 'take', thing: 't1' }]), ['You already have Canister in your hand.']);
  assert.deepEqual(said([{ what: 'put' }]), ['There is nothing in your hand that you could put down.']);
  assert.deepEqual(said([{ what: 'take', thing: 't9' }, { what: 'back' }]), ['What you should pick up is not in the scene any more.']);
  assert.match(said([{ what: 'looks', thing: 't2' }])[0], /without marked eyes/);
  assert.deepEqual(said([STORY[0], STORY[1], { what: 'take', thing: 't1' }]), ['What you should pick up is not in the scene any more.'], 'what was given away is gone');
  const three = [CAN, { ...CAN, id: 't5', keys: [{ t: 0, side: 0.2, far: 3 }] }, { ...CAN, id: 't6', keys: [{ t: 0, side: -0.4, far: 3 }] }];
  assert.deepEqual(said(['t1', 't5', 't6'].map((thing) => ({ what: 'take', thing })), { things: three }), ['Both of your hands are full. Put something down first.']);
  // The check of the scene says the same, and that a scene is too short for its list.
  const found = checkPlan(planned([{ what: 'take', thing: 't2' }])).found.map((f) => f.kind);
  assert.ok(found.includes('impossible'));
  assert.ok(checkPlan(planned(STORY, { seconds: 6 })).found.some((f) => f.kind === 'cut off'));
  // What is in a hand neither floats nor slides.
  const fine = checkPlan(planned(STORY)).found.map((f) => `${f.kind} ${f.who}`);
  assert.ok(!fine.some((f) => /^(floating|sliding|sudden jump|collision) Canister/.test(f)), fine.join(', '));
});

test('whoever stands in the way is passed at the side', () => {
  const plan = planned([{ what: 'walk', to: 't3' }], { things: [{ ...NED, keys: [{ t: 0, side: 0, far: 9 }] }, { ...CART, id: 't7', keys: [{ t: 0, side: 0.1, far: 5 }] }] });
  const half = widthOf(kit.cart, 1.5) / 2;
  const { body } = youOf(plan);
  let closest = Infinity;
  for (let t = 0; t < plan.seconds; t += 0.05) { const { walk } = body(t); if (Math.abs(-walk.z - 5) < 0.12) closest = Math.min(closest, Math.abs(walk.x - 0.1)); }
  assert.ok(closest > half + 0.2, `${closest} metres from its middle, and it is ${half} to its edge`);
  const { walk } = body(plan.seconds);
  near(Math.hypot(walk.x, walk.z + 9), 1.15 * plan.you.size, 0.02, 'and stops right before the figure');
  assert.ok(walk.z > -9 && Math.abs(walk.turn + Math.atan2(walk.x, 9 + walk.z)) < 0.36, 'facing it');
});

test('small flat things lean back for whoever looks down at them, large and far ones stand', () => {
  const at = { x: 0, z: 0, turn: 0 };
  const lean = (tall, far, taken) => leansBack({ side: 0, above: 0, far, tall }, [0, 1.6, 0], at, taken).lean;
  assert.ok(lean(0.36, 0.6) > 0.3);
  assert.equal(lean(0.36, 6), 0);
  assert.equal(lean(1.7, 0.8), 0);
  assert.ok(lean(0.36, 0.6, 1) > lean(0.36, 0.6, 0), 'more in the hand');
});

test('a 3D thing hangs from the hand with its long side along the leg', () => {
  const plan = planned([{ what: 'take', thing: 't4' }, { what: 'walk', to: 't2' }, { what: 'put' }], { things: [CASE, CART] });
  const [hold] = plan.you.holds;
  assert.equal(hold.flat, undefined);
  near(((hold.facing % 180) + 180) % 180, 90, 1e-6);
  assert.ok(Math.abs(hold.facing - 25) <= 90 + 60, 'without turning more than it has to');
  assert.ok(Number.isFinite(whereOf(plan, thingIn(plan, 't4'), plan.seconds).facing), 'and lies as it was laid down');
});

test('the others do their part: an engine starts, it drives off, and eyes stay on the viewer', () => {
  const plan = planned([{ what: 'looks', thing: 't3', lid: 0.4 }, { what: 'walk', to: 't2' }, { what: 'drives', thing: 't2', way: 'left' }], { things: [CART, NED] });
  const [cart, ned] = ['t2', 't3'].map((id) => thingIn(plan, id));
  const drives = plan.you.does.at(-1);
  assert.ok(cart.engine >= drives.from - 0.01 && cart.keys.at(-1).side < -10);
  assert.ok(cart.keys[1].t - cart.engine > 0.5, 'the engine runs before the wheels turn');
  const xs = ned.eyes.keys.filter((k) => k.x !== undefined).map((k) => k.x);
  assert.ok(xs[0] < 0 && xs.at(-1) < xs[0] - 0.1, `the eyes go along with whoever walks past: ${xs}`);
  assert.ok(ned.eyes.keys.at(-1).lid === 0.4);
  const { moving, hits } = soundsOf(plan);
  assert.ok(moving.some((m) => m.name === 'engine') && moving.some((m) => m.name === 'engine-start' && Math.abs(m.from - cart.engine) < 0.01));
  assert.equal(hits.filter((h) => /^step-/.test(h.name)).length, youOf(plan).steps.length);
});

test('what happens by itself can begin while the viewer still does something, and nobody is held up by it', () => {
  const list = (early) => [{ what: 'walk', to: 't2', near: 2 }, { what: 'starts', thing: 't2', seconds: 1, ...(early && { early }) }, { what: 'wait', seconds: 1 }];
  const [usual, soon, much] = [undefined, 0.6, 9].map((early) => planned(list(early), { things: [CART, NED] }));
  const at = (plan, what) => plan.you.does.find((d) => d.what === what);
  near(at(usual, 'starts').from, at(usual, 'walk').to, 1e-6);
  near(at(soon, 'starts').from, at(soon, 'walk').to - 0.6, 1e-6);
  near(at(soon, 'wait').from, at(soon, 'starts').to, 1e-6, 'what comes next goes by it');
  near(at(much, 'wait').from, at(much, 'walk').to, 1e-6, 'and never begins before the viewer is there');
  assert.ok(at(much, 'starts').from >= 0.2, 'nor does anything before the scene');
  // Nobody walks before they have finished what they do.
  const steps = planned([{ what: 'wait', seconds: 1 }, { what: 'walk', to: 't2', near: 2, early: 0.5 }], { things: [CART] });
  near(at(steps, 'walk').from, at(steps, 'wait').to, 1e-6);
});

test('steps and hands are heard at the moment in which they are seen', () => {
  const plan = planned(STORY);
  const { hits } = soundsOf(plan);
  const [hold] = plan.you.holds;
  assert.ok(hits.some((h) => h.name === 'can-handle' && Math.abs(h.at - hold.from) < 0.01));
  assert.ok(hits.some((h) => h.name === 'can-touch' && Math.abs(h.at - hold.to) < 0.5));
  const steps = hits.filter((h) => /^step-/.test(h.name)).map((h) => h.at);
  const walks = plan.you.walks;
  assert.ok(steps.length >= 8 && steps.every((t) => walks.some((w) => t > w.from - 0.01 && t < w.to + 0.6)), 'only while they walk');
  assert.equal(soundsOf({ ...plan, sound: { steps: 'none' } }).hits.filter((h) => /^step/.test(h.name)).length, 0);
});

test('what is saved of it, and what is left out', () => {
  const s = cleanScene({ ...blankScene(), camera: { kind: 'you' }, you: { wait: 99, evil: 1, does: [{ id: 'a1', what: 'take', thing: 't1', hand: 'third', evil: 2 }, { id: 'a1', what: 'back' }, { id: 'a2', what: 'fly' }, { id: 'a3', what: 'walk', to: { side: 900, far: 5, x: 1 } }, { id: 'a4', what: 'give', thing: 't1', to: 't2', spot: { x: 4, y: 0.5 }, then: 'stays' }] } });
  assert.equal(s.camera.kind, 'you');
  assert.deepEqual(s.you, { wait: 20, does: [{ id: 'a1', what: 'take', thing: 't1' }, { id: 'a3', what: 'walk', to: { side: 60, far: 5 } }, { id: 'a4', what: 'give', thing: 't1', to: 't2', spot: { x: 1, y: 0.5 }, then: 'stays' }] });
  assert.deepEqual(cleanScene(s), s, 'cleaned twice is the same');
  assert.ok(!('you' in cleanScene(blankScene())));
  // The list stays saved while somebody only looks, and does nothing then.
  const looks = planOf(video, { ...sceneOf(STORY), camera: { kind: 'breath', much: 1 } });
  assert.ok(!isYou(looks) && looks.you === undefined && looks.things[0].to === undefined);
});

test('a next scene can go on exactly where this one ended', () => {
  const first = planned([STORY[0], { what: 'walk', to: 't2' }]);
  const { start, has, moved } = endsOf(first);
  assert.deepEqual([has, moved], [{ right: 't1' }, {}]);
  const next = planOf(video, cleanScene({ ...sceneOf([], {}), you: { does: [], start, has }, seconds: 4 }));
  const [a, b] = [eyesOf(first, first.seconds), eyesOf(next, 0)];
  for (const k of ['x', 'y', 'z']) near(a[k], b[k], 0.02, k);
  for (const k of ['yaw', 'pitch', 'roll']) near(a[k], b[k], 0.6, k);
  assert.equal(whereOf(next, thingIn(next, 't1'), 1).held, 'right', 'and it is still in the hand');
});

// How far a point is from the middle of what the viewer sees, in degrees.
function besideLook(plan, t, [x, y, z]) {
  const e = eyesOf(plan, t);
  const [dx, dy, dz] = [x - e.x, y - (plan.view.eye + e.y), -z - e.z];
  return [Math.atan2(dx, dz) / RAD - e.yaw, Math.atan2(dy, Math.hypot(dx, dz)) / RAD - e.pitch];
}
test('whoever is given something has it in their own hand from then on, and takes it along', () => {
  const things = [CAN, CART, NED];
  const gives = [STORY[0], { what: 'give', thing: 't1', to: 't3', then: 'stays' }];
  const scene = sceneOf([...gives, { what: 'back' }], { things });
  const plan = planOf(video, scene);
  const [give, back] = plan.you.does.slice(-2);
  const opens = give.from + TIMES.given;
  const hold = plan.you.holds[0];
  // While it happens the viewer sees both hands, and afterwards the face and what they have now.
  const [a, b] = besideLook(plan, opens, hold.acts.at(-2).to);
  assert.ok(Math.abs(a) < 14 && Math.abs(b) < 20, `the hands are seen: ${a}, ${b}`);
  const later = whereOf(plan, thingIn(plan, 't1'), opens + 1.4);
  const [c, d] = besideLook(plan, opens + 1.4, [later.side, later.above + 0.3, -later.far]);
  assert.ok(Math.abs(c) < 20 && Math.abs(d) < 30, `it is seen with them: ${c}, ${d}`);
  // It is at their side, off the ground and never gone, also when the viewer steps back.
  for (let t = opens + 0.5; t < plan.seconds; t += 0.1) {
    const w = whereOf(plan, thingIn(plan, 't1'), t);
    assert.deepEqual([w.by.who, w.seen, !!w.held], ['t3', 1, false], `at ${t}`);
    assert.ok(Math.abs(w.side - 1.2) < 0.6 && Math.abs(w.far - 5) < 0.2 && w.above > 0.2, JSON.stringify(w));
  }
  assert.ok(back.from > opens);
  const wrong = checkPlan(plan).found.filter((x) => ['collision', 'floating', 'sliding', 'sudden jump'].includes(x.kind));
  assert.deepEqual(wrong, [], 'a thing in a hand neither floats nor stands inside somebody');
  // In the next scene they still have it.
  const next = onwardFrom(video, scene);
  const has = next.things.find((x) => x.id === 't1');
  assert.deepEqual([has.by, Object.keys(has.keys[0]).sort()], [{ who: 't3', hand: later.side > 1.2 ? 'left' : 'right' }, ['above', 'far', 'side', 't', 'tall']]);
  assert.deepEqual(cleanScene(next), next, 'and it is saved');
  const goes = (more) => planOf(video, cleanScene({ ...next, seconds: 5, ...more }));
  const still = goes();
  assert.ok(away(spotOf(still, 't1', 0), spotOf(plan, 't1', plan.seconds)) < 0.02, 'at the same place');
  assert.equal(checkPlan(still).found.filter((x) => x.kind === 'floating').length, 0);
  // They walk off with it, and are gone together with it.
  const off = goes({ things: next.things.map((x) => (x.id === 't3' ? { ...x, keys: [x.keys[0], { t: 3, side: -1, far: 8 }], to: 4 } : x)) });
  const [ned, can] = [2, 4.5].map((t) => ['t3', 't1'].map((id) => whereOf(off, thingIn(off, id), t)));
  assert.ok(away([ned[1].side - ned[0].side, ned[1].far - ned[0].far], [has.keys[0].side - 1.2, has.keys[0].far - 5]) < 0.02 && ned[0].side < 0.5, 'as far from them as before');
  assert.deepEqual(can.map((w) => w.seen), [0, 0]);
  // The viewer can take it back. And when nobody is there any more who could have it, it stands on the ground.
  const takes = goes({ you: { ...next.you, does: [{ id: 'b1', what: 'take', thing: 't1' }] }, seconds: 6 });
  assert.deepEqual([takes.you.problems, takes.you.ends.has], [[], { right: 't1' }]);
  const [mine, theirs] = [5.5, 0].map((t) => whereOf(takes, thingIn(takes, 't1'), t));
  assert.deepEqual([mine.held, mine.by, theirs.held, theirs.by.who], ['right', undefined, undefined, 't3']);
  assert.deepEqual(checkPlan(takes).found.filter((x) => x.kind === 'collision'), []);
  const again = sceneOf([...gives, { what: 'take', thing: 't1' }], { things });
  assert.deepEqual([endsOf(planOf(video, again)).has, onwardFrom(video, again).things.find((x) => x.id === 't1').by], [{ right: 't1' }, undefined], 'taken back at once');
  const alone = cleanScene({ ...next, things: next.things.filter((x) => x.id !== 't3') }).things.find((x) => x.id === 't1');
  assert.deepEqual([alone.by, alone.keys[0].above], [undefined, undefined]);
  // What has no hands gets it as before, right before it.
  const cart = planned([STORY[0], { what: 'give', thing: 't1', to: 't2', then: 'stays' }]);
  assert.equal(whereOf(cart, thingIn(cart, 't1'), cart.seconds).by, undefined);
  assert.ok(whereOf(cart, thingIn(cart, 't1'), cart.seconds).far < 5.6);
  // The page doesn't say that one should bring them what they have, only that one can take it from them.
  const list = scene.you.does;
  assert.ok(!ideasFor(still, []).some((x) => /Pick up Canister/.test(x.label)), ideasFor(still, []).map((x) => x.label).join());
  assert.deepEqual([ideasWith(still, [], 't1')[0].label, ideasWith(plan, list, 't1')[0].label], ['Take it from Ned', 'Take it from Ned']);
});

test('the page offers what makes sense next, in short sentences', () => {
  const plan = planOf(video, { ...sceneOf([]), camera: { kind: 'breath' } });
  const [first, second] = ideasFor(plan, []);
  assert.equal(first.label, 'Pick up Canister and give it to Cart, then it drives away');
  const does = withSteps([], first.does);
  assert.deepEqual(does.map((a) => [a.id, a.what]), [['a1', 'take'], ['a2', 'give'], ['a3', 'starts'], ['a4', 'back'], ['a5', 'drives']]);
  assert.deepEqual(planned(does).you.problems, []);
  // Given to the car it is gone. Who wants to keep it fills the car up.
  assert.deepEqual([second.label, second.does.map((a) => a.what)], ['Pick up Canister and fill up Cart with it, then it drives away', ['take', 'pour', 'starts', 'back', 'drives']]);
  // With something in the hand: give it, or put it down.
  const holding = [{ id: 'a1', ...STORY[0] }];
  assert.deepEqual(ideasFor(planned(holding), holding).slice(0, 3).map((x) => x.label), ['Give Canister to Cart', 'Fill up Cart with Canister', 'Put Canister down']);
  assert.deepEqual(ideasWith(planned(holding), holding, 't2').map((x) => x.label), ['Give it Canister', 'Fill it up with Canister', 'Walk to it', 'Lay your hand on it', 'It drives away']);
  assert.deepEqual(ideasWith(planned(holding), holding, 't1').map((x) => x.label), ['Put it down', 'Give it to Cart', 'Fill up Cart with it']);
  // Nobody fills it up twice, and only a car is filled up, and only with what runs out of something.
  const filled = withSteps(holding, [{ what: 'pour', thing: 't1', to: 't2' }]);
  assert.deepEqual(ideasFor(planned(filled), filled).slice(0, 3).map((x) => x.label), ['Take a step back', 'Cart drives to the right', 'Put Canister down']);
  const main = (things) => ideasFor(planOf(video, { ...sceneOf([], { things }), camera: { kind: 'breath' } }), [])[0].label;
  assert.deepEqual([main([CAN, NED]), main([{ id: 't5', asset: 'box', name: 'Crate', tall: 0.4, keys: CAN.keys }, CART])], ['Pick up Canister and give it to Ned', 'Pick up Crate and give it to Cart, then it drives away']);
  assert.deepEqual(ideasWith(plan, [], 't1').map((x) => x.label), ['Pick it up', 'Walk to it', 'Look at it']);
  // What a character got stays with them.
  assert.equal(ideasWith(planOf(video, sceneOf(holding, { things: [CAN, NED] })), holding, 't3')[0].does[0].then, 'stays');
  // Only what is possible: nothing can be picked up where nothing is.
  const nothing = Object.values(choicesFor(planOf(video, sceneOf([], { things: [] })), [])).flat().map((x) => x.what);
  assert.deepEqual(nothing, ['walk', 'look', 'wave', 'back', 'say', 'closer', 'wait']);
  for (const group of Object.values(choicesFor(plan, []))) for (const { step } of group) assert.ok(sentenceOf(step, () => 'It').length > 3);
  near(secondsToSay('Hang on, I have got you'), 2.6, 0.01);
  assert.equal(secondsToSay('  '), 0);
});

test('what happens next begins when the first sentence has been said', () => {
  near(firstPart('Is the jar open, huh? Hang on. I have it here.'), 0.38, 0.03);
  near(firstPart('Oh. You need some help here, do you not?'), 0.2, 0.001); // it never begins at once
  assert.ok(firstPart('Hey, do you know that you look like somebody whom I have met before?! Wait.') === 0.6, 'nor only at the very end');
  assert.equal(firstPart('Hang on'), 0.6); // one sentence: while it is still being said
  assert.equal(firstPart('Wait... is it you'), 0.6); // three dots are no end of a sentence
  assert.equal(firstPart('"Is it you?" That was a long time ago.') < 0.5, true);
  for (const nothing of ['', null, undefined, '...', '?!']) assert.equal(firstPart(nothing), 0.6);
  // Only words have such a part, and only one that makes sense is kept.
  assert.deepEqual(cleanScene({ you: { does: [{ id: 'a', what: 'say', upTo: 0.4 }, { id: 'b', what: 'say', upTo: 7 }, { id: 'c', what: 'say', upTo: 0 }, { id: 'd', what: 'walk', upTo: 0.4 }] } }).you.does.map((d) => d.upTo), [0.4, 1, undefined, undefined]);
});

test('in crowded places too: thirty random scenes, and nobody spins around, jumps, or gets lost', () => {
  let s = 7;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const one = (list) => list[Math.floor(r() * list.length)];
  for (let n = 0; n < 30; n += 1) {
    const things = [['t1', 'can', 0.2 + r() * 0.4], ['t2', 'cart', 1.2 + r()], ['t3', 'ned', 1.3 + r() * 0.6], ['t4', 'case', 0.35], ['t5', 'box', 0.5 + r() * 0.6]].map(([id, asset, tall]) => ({ id, asset, name: kit[asset].name, tall, keys: [{ t: 0, side: r() * 5 - 2.5, far: 1.8 + r() * 7 }] }));
    const does = Array.from({ length: 5 }, () => {
      const what = one(['take', 'take', 'give', 'give', 'put', 'walk', 'touch', 'wave', 'look', 'looks', 'back', 'drives']);
      const [small, big] = [one(['t1', 't4', 't5']), one(['t2', 't3', 't5'])];
      return { what, ...{ take: { thing: small }, give: { to: big, then: one(['stays', undefined]) }, walk: { to: one(['t1', 't2', 't3', { side: r() * 6 - 3, far: 1 + r() * 9 }]) }, touch: { to: big }, wave: { to: big }, look: { to: big }, looks: { thing: 't3' }, drives: { thing: 't2', way: one(['left', 'right', 'away', 'closer']) } }[what] };
    });
    const plan = planned(does, { things, view: { horizon: 0.35 + r() * 0.25, eye: 1.3 + r() * 0.6, fov: 45 + r() * 35 } });
    let last = null;
    for (let t = 0; t < plan.seconds; t += 1 / 30) {
      const [e, { walk }] = [eyesOf(plan, t), youOf(plan).body(t)];
      assert.ok(Object.values(e).every(Number.isFinite), `scene ${n} at ${t}`);
      const round_ = (v) => v - 360 * Math.round(v / 360);
      if (last) {
        assert.ok(away([e.x, e.y, e.z], [last.e.x, last.e.y, last.e.z]) * 30 < 2.6, `scene ${n}: the eyes jump at ${t}`);
        assert.ok(Math.hypot(round_(e.yaw - last.e.yaw), round_(e.pitch - last.e.pitch)) * 30 < 360, `scene ${n}: the head spins at ${t}`);
        assert.ok(Math.abs(round_(((walk.turn - last.turn) * 180) / Math.PI)) * 30 < 360, `scene ${n}: the body spins at ${t}`);
      }
      last = { e, turn: walk.turn };
    }
  }
});

test('the way around things is short, keeps some room, and leaves out tiny corners', () => {
  const wall = { x: 0, z: -5, wide: 2, deep: 0.05, room: 0.45 };
  assert.deepEqual(findWay([0, 0], [0, -3], [wall]).points, [[0, 0], [0, -3]]);
  const { points, cost } = findWay([0.5, 0], [0.5, -9], [wall]);
  assert.ok(points.every(([x, z]) => Math.abs(z + 5) > 0.45 || Math.abs(x) > 2.4), 'round its end');
  assert.ok(points[1][0] > 2.4 && cost > 9 && cost < 11.5, `the nearer end: ${points}, ${cost}`);
  // From right before it there is no more room than that, and on the other side there is.
  const close = findWay([1.8, -4.8], [1.8, -5.6], [wall]).points;
  assert.ok(close.length >= 3 && close.every(([x, z]) => within([x, z], [x + 1e-4, z], [-2, 2, -5.05, -4.95]) === 0));
  // Between two things that stand close together nobody squeezes through when there is a better way.
  const both = findWay([0, 0], [0, -9], [{ x: -1.3, z: -5, wide: 1, deep: 0.05, room: 0.45 }, { x: 1.3, z: -5, wide: 1, deep: 0.05, room: 0.45 }]).points;
  assert.ok(both.some(([x]) => Math.abs(x) > 2.3));
});

// ---------- What is seen of it ----------
const VAN = { id: 't2', asset: 'van', name: 'Van', tall: 1.9, keys: [{ t: 0, side: -0.05, far: 9.3 }], slope: 8.5 };
const inPicture = (plan, [x, y, z], t) => toPictureFrom(plan.view, eyesOf(plan, t), { side: x, above: y, far: -z }, 9 / 16);
const eyeOf = (plan, t) => { const e = eyesOf(plan, t); return [e.x, plan.view.eye + e.y, -e.z]; };

test('the hand that picks something up is in the middle of the picture when it closes, and not right before the eyes', () => {
  // Something at one's feet, further away, and beside one, after having walked somewhere already.
  for (const [side, far, start] of [[0.75, 3.1], [2.4, 5], [-1.4, 3], [1.9, 6.2, { side: 0.1, far: 6.1, turn: 0 }], [2.4, 5, { side: -0.8, far: 2.5, turn: 0 }], [-1.2, 4.6, { side: 0.3, far: 6, turn: 40 }]]) {
    for (const tall of [0.3, 0.42, 0.6]) for (const hand of ['right', 'left']) {
      const plan = planned([{ what: 'take', thing: 't1', hand }], { things: [{ ...CAN, tall, keys: [{ t: 0, side, far }] }, VAN], ...(start && { start }) });
      const [hold] = youOf(plan).you.holds;
      const at = inPicture(plan, hold.spot, hold.from);
      const what = `${tall} m tall at ${side}, ${far} with the ${hand} hand`;
      assert.ok(at.x > 0.25 && at.x < 0.75 && at.y > 0.25 && at.y < 0.75, `${what}: ${at.x.toFixed(2)}, ${at.y.toFixed(2)}`);
      assert.ok(away(eyeOf(plan, hold.from), hold.spot) > 0.34 * plan.you.size, `${what}: the eyes are ${away(eyeOf(plan, hold.from), hold.spot).toFixed(2)} away`);
      // It stands upright there, as something does that is right before one.
      const foot = inPicture(plan, [side, 0, -far], hold.from);
      assert.ok(Math.abs(foot.x - at.x) * (9 / 16) < 0.35 * (foot.y - at.y), `${what}: it lies askew`);
    }
  }
});

test('whoever carries something a longer way looks at it once, and sees the hand and most of it', () => {
  for (const hand of ['right', 'left']) {
    const plan = planned([{ what: 'take', thing: 't1', hand }, { what: 'walk', to: 't2' }], { things: [{ ...CAN, tall: 0.42 }, VAN] });
    const walk = plan.you.does.find((d) => d.what === 'walk' && !d.added);
    let seen = 0;
    for (let t = walk.from; t < walk.to; t += 0.05) {
      const p = drawn(plan, 't1', t);
      const [handle, foot] = [p.slice(0, 3), p.slice(3)].map((q) => inPicture(plan, q, t));
      const middle = [0, 1].map((i) => (i ? handle.y + foot.y : handle.x + foot.x) / 2);
      if (handle.x > 0.05 && handle.x < 0.95 && handle.y < 0.9 && middle[0] > 0 && middle[0] < 1 && middle[1] < 1) seen += 0.05;
    }
    assert.ok(seen > 0.6 && seen < 2.2, `with the ${hand} hand it is seen for ${seen.toFixed(2)} s`);
  }
});

test('whoever sits in a vehicle is looked at, also from right before it, and what is meant for the vehicle goes into its tank', () => {
  const plan = planned([{ what: 'take', thing: 't1' }, { what: 'pour', thing: 't1', to: 't2' }, { what: 'look', to: 't2', seconds: 1.5 }, { what: 'put' }, { what: 'look', to: 't2', seconds: 2 }], { things: [CAN, VAN] });
  assert.deepEqual(plan.you.problems, []);
  const van = thingIn(plan, 't2');
  const point = (at, t) => pointOf(van, plan.assets.van, whereOf(plan, van, t), at);
  for (const look of plan.you.does.filter((d) => d.what === 'look')) {
    const face = inPicture(plan, point({ x: 0.47, y: 0.2 }, look.to - 0.1), look.to - 0.1);
    assert.ok(Math.hypot(face.x - 0.5, face.y - 0.5) < 0.14, `their face is at ${face.x.toFixed(2)}, ${face.y.toFixed(2)}`);
  }
  // Above the rear wheel, and not at the front.
  const [hold] = plan.you.holds;
  const pours = hold.acts.find((a) => a.tilt);
  const tank = point(tankIn(plan.assets.van), pours.at);
  assert.ok(Math.abs(pours.to[0] - tank[0]) < 0.45, `it is held at ${pours.to}, and the tank is at ${tank.map((v) => v.toFixed(2))}`);
  assert.ok(tank[0] < point({ x: 0.3, y: 0.5 }, 0)[0]);
  // Afterwards it is put down where nothing drives over it.
  const [side, , far] = spotOf(plan, 't1', plan.seconds);
  assert.ok(9.3 - far > 0.3, `it stands ${(9.3 - far).toFixed(2)} m before the vehicle, at ${side}`);
});

test('whoever steps back keeps their eyes on whom they step away from', () => {
  const does = [{ what: 'take', thing: 't1' }, { what: 'pour', thing: 't1', to: 't2' }, { what: 'put' }, { what: 'back', near: 2.4 }];
  // In one scene, and when the step back is the first thing in the next one.
  const one = planned(does, { things: [CAN, VAN] });
  const next = planOf(video, { ...onwardFrom(video, sceneOf(does.slice(0, 2), { things: [CAN, VAN] })), seconds: 20, you: { ...onwardFrom(video, sceneOf(does.slice(0, 2), { things: [CAN, VAN] })).you, does: [{ id: 'z', what: 'back', near: 2.4 }] } });
  for (const plan of [one, next]) {
    assert.deepEqual(plan.you.problems, []);
    const van = thingIn(plan, 't2');
    const step = plan.you.does.find((d) => d.what === 'back');
    for (let t = step.from + 1; t <= step.to; t += 0.2) {
      const face = inPicture(plan, pointOf(van, plan.assets.van, whereOf(plan, van, t), { x: 0.47, y: 0.2 }), t);
      assert.ok(Math.hypot(face.x - 0.5, face.y - 0.5) < 0.2, `at ${t.toFixed(1)} s their face is at ${face.x.toFixed(2)}, ${face.y.toFixed(2)}`);
    }
    const [a, b] = [step.from, step.to].map((t) => eyesOf(plan, t));
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 2.2 && step.to - step.from < 3.8, `${Math.hypot(a.x - b.x, a.z - b.z).toFixed(2)} m in ${(step.to - step.from).toFixed(1)} s`);
  }
  // Where nobody is met, one just steps back.
  assert.deepEqual(planned([{ what: 'back' }], { things: [] }).you.problems, []);
});

test('after something small the eyes go back to whom one has met, also when nothing else follows', () => {
  const at = (plan, t) => youOf(plan).body(t).look.yaw / RAD;
  const towards = (plan, id, t) => { const [e, w] = [eyesOf(plan, t), whereOf(plan, thingIn(plan, id), t)]; return Math.atan2(w.side - e.x, w.far - e.z) / RAD; };
  // The cart is in the middle of the picture in the first moment, and the can to its right.
  const taken = planned([{ what: 'take', thing: 't1' }], { stay: 1.5 });
  const over = taken.seconds - 0.2;
  assert.ok(Math.abs(at(taken, over) - towards(taken, 't2', over)) < 4, `they look ${at(taken, over)} degrees to the side, and the cart is at ${towards(taken, 't2', over)}`);
  const put = planned([{ what: 'take', thing: 't1' }, { what: 'wait', seconds: 0.5 }, { what: 'put', thing: 't1' }], { stay: 1.5 });
  assert.equal(put.you.looks.at(-1).to, 'thing:t2');
  // Whoever was looked at last comes before whoever was there first.
  const both = planned([{ what: 'look', to: 't3' }, { what: 'take', thing: 't1' }], { things: [CAN, CART, NED] });
  assert.equal(both.you.looks.at(-1).to, 'thing:t3');
  // With nobody there one looks ahead, and nobody stares at something that stood somewhere at the side.
  assert.equal(planned([{ what: 'take', thing: 't1' }], { things: [CAN] }).you.looks.at(-1).to, 'path');
  const aside = planned([{ what: 'take', thing: 't1' }], { things: [CAN, { ...CART, keys: [{ t: 0, side: -6, far: 6 }] }] });
  assert.equal(aside.you.looks.at(-1).to, 'path');
  // What comes next is still more important, and whoever gets out of their car looks at whom they get out for.
  const next = planned([{ what: 'take', thing: 't1' }, { what: 'give', thing: 't1', to: 't3' }], { things: [CAN, CART, NED] });
  assert.ok(next.you.looks.filter((l) => l.at > next.you.does.find((d) => d.what === 'take').from + 1.2)[0].to === 'thing:t3');
  const out = planned([{ what: 'out' }], { things: [{ ...CART, keys: [{ t: 0, side: 0, far: 9 }] }], car: { side: 'right' } });
  assert.equal(out.you.looks.at(-1).to, 'thing:t2');
});

test('the rest after the last step can be cut short, for a scene that goes over into the next one', () => {
  const [usual, short, long] = [undefined, -0.5, 2].map((stay) => planned([{ what: 'wait', seconds: 1 }], { stay }).you.seconds);
  assert.ok(Math.abs(usual - short - 0.5) < 0.01 && Math.abs(long - usual - 2) < 0.01, `${usual} ${short} ${long}`);
  assert.equal(cleanScene({ you: { does: [], stay: -4 } }).you.stay, -0.6);
});
