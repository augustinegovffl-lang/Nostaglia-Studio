// The first-person stage of the gaming nostalgia videos: what its memory lets happen, what the body does with it, and the whole story from
// the first step to the wave at the end. How the opening is painted and filmed is in meeting.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as modules from 'node:module';
import { direct, memoryAt, BEATS } from '../public/encounter/memory.js';
import { actOut, inView } from '../public/encounter/acting.js';
import { whereabouts, carAt } from '../public/encounter/where.js';
import { planWalk } from '../public/encounter/walk.js';
import { Group, Matrix4, Raycaster, ShaderChunk, Vector3 } from '../public/vendor/three/three.module.js';
import { softer } from '../public/encounter/shadows.js';
import { meetingOf, opening, whole } from '../src/encounter/story.js';

// The page tells the browser where 'three' is. Here it has to be told as well.
const THREE_AT = new URL('../public/vendor/three/three.module.js', import.meta.url).href;
if (modules.registerHooks) modules.registerHooks({ resolve: (name, context, next) => (name === 'three' ? { url: THREE_AT, shortCircuit: true } : next(name, context)) });
else modules.register(`data:text/javascript,${encodeURIComponent(`export const resolve = (name, context, next) => (name === 'three' ? { url: ${JSON.stringify(THREE_AT)}, shortCircuit: true } : next(name, context));`)}`);

const project = {
  id: 'hill', idea: 'Bill is out of gas on a hill at sunset', options: { kind: 'nostalgia', light: 'red' },
  uses: [{ id: 'a', type: 'character', name: 'Bill', description: 'red cap worn backwards, brown hair, big round nose, grey stubble, red plaid shirt, blue jeans', pictures: ['bill.png'] },
    { id: 'b', type: 'vehicle', name: 'Jeep', description: 'a small open red jeep', pictures: [] }],
  scenes: [{ id: 's', visual: 'HERO sits at the wheel of the parked Jeep on a grassy hillside.', motion: '' }],
};
const me = meetingOf(project);
const { setting } = opening(me);
const tell = (does, more = {}) => direct({ setting: { ...structuredClone(setting), ...more }, beats: [{ name: 'help', does }] });
const did = (d) => d.timeline.filter((a) => a.who === 'viewer').map((a) => `${a.what} ${a.thing ?? a.where ?? a.at ?? ''}`.trim());
// The can is in one hand or on the ground, never both and never neither.
const once = (d) => d.states.every(({ state: s }) => {
  const can = s.things.can;
  const hands = Object.values(s.viewer.hands).filter((h) => h === 'can').length;
  return hands === (/^viewer/.test(can.heldBy ?? '') ? 1 : 0) && (can.heldBy ? !can.at : Array.isArray(can.at));
});

test('nobody pours from a can that was not found, lifted and carried there, into a cap that is closed', () => {
  const d = tell([{ who: 'viewer', what: 'pour', thing: 'can' }]);
  assert.deepEqual(d.problems, []);
  const list = did(d);
  const order = ['look can', 'walk can', 'take can', 'walk cap', 'open cap', 'pour can'].map((x) => list.indexOf(x));
  assert.ok(order.every((k, i) => k >= 0 && (!i || k > order[i - 1])), `what was missing is done first, in the right order: ${list.join(', ')}`);
  assert.ok(once(d));
  const pours = d.timeline.find((a) => a.what === 'pour');
  assert.equal(memoryAt(d, pours.from).car.fuel, 0);
  assert.ok(memoryAt(d, pours.to + 0.01).car.fuel > 0, 'and only then there is something in the tank');
});

test('what is held is not on the ground, and what is put down is in no hand', () => {
  const d = tell([{ who: 'viewer', what: 'take', thing: 'can' }, { who: 'viewer', what: 'put', thing: 'can' }]);
  assert.ok(once(d));
  const [take, put] = ['take', 'put'].map((what) => d.timeline.find((a) => a.what === what));
  const held = memoryAt(d, put.from);
  assert.deepEqual([held.things.can.heldBy, held.things.can.at, held.viewer.hands[take.hand]], [`viewer.${take.hand}`, null, 'can']);
  const after = memoryAt(d, put.to + 0.01);
  assert.deepEqual([after.things.can.heldBy, after.viewer.hands], [null, { right: null, left: null }]);
  assert.ok(Math.hypot(after.things.can.at[0] - after.viewer.at[0], after.things.can.at[1] - after.viewer.at[1]) < 0.8, 'it stands where an arm can put it');
});

test('what cannot be done is said, and never shown', () => {
  const none = direct({ setting: { ...structuredClone(setting), things: {} }, beats: [{ name: 'help', does: [{ who: 'viewer', what: 'take', thing: 'can' }] }] });
  assert.equal(none.timeline.some((a) => a.what === 'take'), false);
  assert.equal(none.problems.length, 1);
  const alone = direct({ setting: { ...structuredClone(setting), someone: null }, beats: [{ name: 'approach', does: [{ who: 'someone', what: 'notice' }] }] });
  assert.match(alone.problems[0].says, /no character/);
  // He can't recognize somebody he has not seen.
  const blind = tell([{ who: 'someone', what: 'recognize' }]);
  assert.ok(blind.problems.length || blind.timeline.findIndex((a) => a.what === 'notice') < blind.timeline.findIndex((a) => a.what === 'recognize'));
});

test('the whole story can be played: all nine beats, and nothing in it is impossible', () => {
  const d = direct(whole(me));
  assert.deepEqual(d.problems, []);
  assert.deepEqual([...new Set(d.timeline.map((a) => a.beat))], BEATS);
  assert.ok(once(d));
  const end = memoryAt(d, d.seconds);
  assert.deepEqual([end.viewer.hands, end.things.can.heldBy, end.car.cap, end.car.gone], [{ right: null, left: null }, null, 'closed', true]);

  const plan = actOut(d);
  // The can comes into view when the viewer turns to it, after he has said what is missing, and not a moment before.
  const looks = d.timeline.find((a) => a.what === 'look' && a.at === 'can');
  const [first] = inView(plan, 'can');
  assert.ok(first.from >= looks.from && first.from < looks.to + 0.5, `seen from ${first.from} s, looked for at ${looks.from} s`);
  const asks = d.timeline.find((a) => a.what === 'say' && /gas/i.test(a.words));
  assert.ok(asks.to <= looks.from + 0.5);
  // Every word is said by somebody who is there, nobody tells the story from outside.
  assert.ok(plan.lines.length >= 6 && plan.lines.every((l) => ['viewer', 'someone'].includes(l.who)));
  // Whoever drives away takes the car, its sound and himself along.
  const w = whereabouts(plan);
  const [was, is] = [d.timeline.find((a) => a.what === 'drive').from, d.seconds].map((t) => w.heard('engine', t).metres);
  assert.ok(was < 6 && is > 25, `${was} m, then ${is} m`);
  assert.ok(w.heard('someone', d.seconds).metres > 25);
  assert.ok(Math.hypot(...carAt(plan.car, d.seconds).at.map((v, i) => v - plan.car.at[i])) > 25);
  // The wave at the end is held up where the eyes are.
  assert.ok(plan.viewer.hands.right.some((h) => h.to === 'view'));
});

test('whoever is sad looks down with the eyes, and the face can still be seen', () => {
  const waits = { ...opening(me), setting: { ...structuredClone(setting), someone: { ...setting.someone, feeling: 'sad' } } };
  for (const story of [opening(me), whole(me), { ...waits, beats: waits.beats.map((b) => ({ ...b, does: b.does.filter((a) => a.what !== 'try') })) }]) {
    let [lean, pitch] = [0, 0];
    const { acts } = actOut(direct(story)).someone;
    for (const act of acts) {
      lean = act.lean ?? lean;
      pitch = act.head === 'viewer' ? 0 : act.head?.pitch ?? pitch;
      assert.ok(lean - pitch <= 30, `at ${act.at} s his head is bowed ${lean - pitch} degrees: his cap and the car hide his face, and a painter puts it somewhere else`);
    }
    const sad = acts.filter((a) => a.mood === 'sad');
    assert.ok(sad.length && sad.every((a) => a.eyes.pitch <= -15));
  }
});

test('the later parts change nothing about the eight seconds that were liked', () => {
  const [short, long] = [opening(me), whole(me)].map((story) => actOut(direct(story)));
  const until = (list, key = 'at') => list.filter((x) => x[key] < short.seconds - 0.6);
  assert.deepEqual(until(long.viewer.looks), until(short.viewer.looks));
  assert.deepEqual(long.viewer.walks[0], short.viewer.walks[0]);
  assert.deepEqual([long.someone.acts.filter((a) => a.at < 7.5), long.car.acts?.filter((a) => a.at < 7.5)], [short.someone.acts.filter((a) => a.at < 7.5), short.car.acts?.filter((a) => a.at < 7.5)]);
  assert.equal(short.can, undefined, 'and no can is drawn in them');
  const [a, b] = [short, long].map((plan) => whereabouts(plan).walk);
  for (let t = 0; t <= 7.5; t += 0.25) for (const k of ['x', 'z', 'turn', 'bob']) assert.ok(Math.abs(a.at(t)[k] - b.at(t)[k]) < 1e-6, `${k} at ${t} s`);
});

test('whoever turns on the spot sets one foot after the other, and no foot slides', () => {
  const walk = planWalk({ walks: [{ from: 0, to: 0.01, points: [[0, 0], [0, -0.01]] }], turns: [{ at: 1, to: Math.PI / 2 }], seconds: 5 });
  assert.ok(Math.abs(walk.at(0.9).turn) < 0.02 && Math.abs(walk.at(4.5).turn - Math.PI / 2) < 0.05);
  let both = 0;
  let last = walk.at(0.9);
  for (let t = 0.9; t <= 4.5; t += 1 / 96) {
    const now = walk.at(t);
    const up = ['right', 'left'].filter((f) => now[f].up > 0.004);
    if (up.length === 2) both += 1;
    for (const f of ['right', 'left']) {
      const far = Math.hypot(now[f].x - last[f].x, now[f].z - last[f].z);
      if (now[f].up < 0.002 && last[f].up < 0.002) assert.ok(far < 0.012, `a foot that stands moves ${far} m at ${t.toFixed(2)} s`);
      assert.ok(far * 96 < 4, 'and none is faster than a foot can be');
    }
    last = now;
  }
  assert.equal(both, 0, 'one foot is always on the ground');
});
test('a soft shadow is looked at twelve times instead of five, in the way three.js does it now', () => {
  const usual = ShaderChunk.shadowmap_pars_fragment;
  const soft = softer(usual);
  assert.equal(usual.match(/vogelDiskSample\( \d, 5, phi \)/g).length, 5, 'three.js still takes five');
  assert.ok(!/vogelDiskSample\( \d, 5, phi \)/.test(soft) && /look < 12;/.test(soft), 'and the stage twelve');
  assert.equal(soft.match(/[{(]/g).length, soft.match(/[})]/g).length, 'every bracket is closed');
  assert.equal(softer('something else'), 'something else');
});

test('the steering wheel is a part of its own, so that brown painted seats don\'t make it brown, and no two parts of the car share a number', async () => {
  const { makeCar } = await import('../public/encounter/car.js');
  const uses = new Map();
  makeCar(new Group()).root.traverse((o) => { if (o.isMesh) uses.set(o.material, [...(uses.get(o.material) ?? []), o]); });
  assert.ok(uses.size <= 16, `the flat film has 16 numbers for the car, and ${uses.size} are needed`);
  const [wheel] = [...uses.values()].filter((all) => all.some((m) => m.geometry.type === 'TorusGeometry' && m.geometry.parameters.radius === 0.175));
  assert.equal(wheel.length, 5, 'the rim, three spokes and the middle');
});

// The rough person outside of a browser.
async function people() {
  // The stage paints cloth and skin on canvases. Here nobody looks at them.
  const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
  const brush = new Proxy({}, { get: (_, k) => (k === 'getImageData' ? (x, y, w, h) => pixels(w, h) : k === 'createImageData' ? pixels : () => brush), set: () => true });
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => brush }) };
  const { loadHands } = await import('../public/encounter/hand.js');
  const { fetch } = globalThis;
  globalThis.fetch = async (url) => { const b = fs.readFileSync(new URL(`../public${url}`, import.meta.url)); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
  await loadHands().finally(() => { globalThis.fetch = fetch; });
  return import('../public/encounter/someone.js');
}

test('below a cap there is hair all around, up to the cloth, and none comes through it', async () => {
  const { Someone } = await people();
  for (const look of [{ capBack: true }, { knitted: true }]) {
    const he = new Someone(new Group(), look);
    he.root.updateMatrixWorld(true);
    const [cap, hair] = ['cap', 'hair'].map((name) => he.head.getObjectByName(name));
    const ray = new Raycaster();
    const seen = (from, to, what) => {
      const [a, b] = [from, to].map((p) => cap.localToWorld(new Vector3(...p)));
      ray.set(a, b.clone().sub(a).normalize());
      ray.far = a.distanceTo(b);
      return ray.intersectObjects(what)[0];
    };
    for (let turn = 1; turn < 360; turn += 6) { // never along an edge where two triangles meet
      const [x, z] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)]; // 0 is behind him
      for (const high of [0.012, 0.05, 0.09, 0.12]) {
        const first = seen([x * 0.4, high, z * 0.4], [0, high, 0], [cap, hair]);
        assert.notEqual(first.object, hair, `hair comes through the cap, ${turn} degrees around and ${high} m above its edge`);
      }
      if (Math.min(turn, 360 - turn) > 80) continue; // in front of the ears there is skin
      const [axis, out] = [[0, 0.004, 0], [x * 0.4, 0.004, z * 0.4]];
      const dark = seen(axis, out, [cap]).distance - (0.4 - seen(out, axis, [hair]).distance);
      assert.ok(dark < 0.016, `${(dark * 1000).toFixed(0)} mm of darkness between hair and cap, ${turn} degrees around`);
    }
  }
});

test('the hair under a cap leaves both brows free, whatever he feels, or the picture model takes one for the other', async () => {
  const { Someone, MOODS } = await people();
  const plain = new Someone(new Group());
  plain.head.traverse((mesh) => assert.notEqual(mesh.name, 'tuft', 'nobody has one who was not said to have one'));
  for (const look of [{ tuft: true, capBack: true }, { tuft: true, knitted: true }]) {
    const he = new Someone(new Group(), look);
    const point = new Vector3();
    for (const [mood, face] of Object.entries(MOODS)) {
      he.set({ face });
      const onHead = (mesh) => { const m = new Matrix4().copy(he.head.matrixWorld).invert().multiply(mesh.matrixWorld); const p = mesh.geometry.attributes.position; return Array.from({ length: p.count }, (_, i) => point.fromBufferAttribute(p, i).applyMatrix4(m).toArray()); };
      const tuft = [];
      he.head.traverse((mesh) => { if (mesh.name === 'tuft') tuft.push(...onHead(mesh)); });
      assert.ok(tuft.length > 100, 'there is some');
      for (const { brow } of he.eyes) {
        const near = Math.min(...onHead(brow).map(([x, y]) => Math.min(...tuft.map((t) => Math.hypot(t[0] - x, t[1] - y)))));
        assert.ok(near > 0.002, `${mood}: only ${(near * 1000).toFixed(1)} mm between hair and brow`);
      }
    }
  }
});

test('the page knows how little the server trusts a meadow, so that it can trust far hills fully', () => {
  const told = ['public/encounter/paint.js', 'src/encounter/grade.js'].map((file) => /const GRASS = ([\d.]+);/.exec(fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'))[1]);
  assert.equal(told[0], told[1]);
});
