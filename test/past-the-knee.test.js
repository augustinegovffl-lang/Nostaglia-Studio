// What somebody carries doesn't go through their own legs. The real gas can is 16 cm wide: it comes up out of the grass first, goes around the knee, and hangs
// beside the leg while they walk, turn and stop. Found by looking at every picture of a film: for a fifth of a second its corner had gone through the knee.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { noPage, openPage } from './in-page.js';
import { besideLegs } from '../public/composite/legs.js';

process.env.NOSTALGIA_DATA_DIR ??= fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-test-'));
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);

test('how far something has to go to the side is as much as a leg is in its way, and nothing when none is', () => {
  // Two legs that stand upright, 20 cm from each other, and something 36 cm long and 16 cm wide that hangs with its long side along the way.
  const post = (x, z = 0) => ({ top: { x, y: 0.9, z }, joint: { x, y: 0.5, z }, end: { x, y: 0.09, z } });
  const legs = { right: post(0.1), left: post(-0.1) };
  const room = (x, more = {}) => besideLegs(legs, { at: { x, y: 0.7, z: 0 }, facing: 90, half: [0.18, 0.08], from: 0.25, to: 0.72, turn: 0, size: 1, out: 1, ...more });
  const beside = 0.1 + 0.075 + 0.08; // the middle of the leg, half of a thigh, and half of the thing
  near(room(0.1), beside - 0.1, 0.015, 'in the middle of the leg');
  near(room(0.2), beside - 0.2, 0.015, 'half in it');
  assert.equal(room(0.3), 0, 'beside it');
  near(room(0.2, { facing: 0 }), beside + 0.1 - 0.2, 0.02, 'when it is turned across, its long side counts');
  near(room(-0.2, { out: -1 }), beside - 0.2, 0.02, 'and in the left hand it is the same in a mirror');
  assert.equal(besideLegs(legs, { at: { x: 0.1, y: 0.7, z: -0.6 }, facing: 90, half: [0.18, 0.08], from: 0.25, to: 0.72, turn: 0, size: 1, out: 1 }), 0, 'far before them nothing is in its way');
  assert.equal(room(0.1, { from: 1.3, to: 1.77 }), 0, 'and far over them neither');
  // It makes room little by little as a round leg comes, a centimetre more for a centimetre, so that nothing jumps.
  let last = 0;
  for (let z = -0.6; z <= 0; z += 0.01) { const now = besideLegs(legs, { at: { x: 0.2, y: 0.7, z }, facing: 90, half: [0.18, 0.08], from: 0.25, to: 0.72, turn: 0, size: 1, out: 1 }); assert.ok(now - last < 0.02, `${now} after ${last}`); last = now; }
});

test('the real gas can goes around the knees and hangs beside the leg, however it stood and in either hand', { skip: noPage }, async () => {
  const { createServer } = await import('../server.js');
  const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
  const { facesAt, youOf } = await import('../public/composite/you.js');
  const { tall } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'public', 'composite', 'things', 'gas-can', 'thing.json')));
  const size = { x: 0.354, y: 0.47, z: 0.158 };
  const flat = (id, name, width, height, more) => ({ id, name, kind: 'picture', original: [{ file: `${id}.png` }], width, height, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, ...more });
  const kit = { can: { id: 'can', name: 'Can', kind: 'model', original: [{ file: 'can.glb' }], figure: { size, clips: [], moves: [], head: null, eyes: [] } }, hill: flat('hill', 'A hill', 360, 640), cart: flat('cart', 'Cart', 900, 450, { from: { id: 'p-cart', name: 'Cart', type: 'vehicle' } }) };
  // It is taken, carried to a cart, tipped there, and hangs at the side again. 24 moments in a second.
  const all = ['right', 'left'].flatMap((hand) => [-60, -15, 30, 75].map((turned, i) => {
    const scene = cleanScene({ ...blankScene(), background: { asset: 'hill' }, view: { horizon: 0.44, eye: 1.62, fov: 70 }, camera: { kind: 'you' },
      things: [{ id: 't1', asset: 'can', name: 'Can', tall, keys: [{ t: 0, side: hand === 'right' ? 2.2 : -1.8, far: 4.6 + i * 0.1 }], look: { facing: turned } }, { id: 't2', asset: 'cart', name: 'Cart', tall: 1.5, keys: [{ t: 0, side: -0.6, far: 9 }] }],
      you: { wait: 0.2, does: [{ id: 'a1', what: 'take', thing: 't1', hand }, { id: 'a2', what: 'pour', thing: 't1', to: 't2' }, { id: 'a3', what: 'back' }] } });
    const plan = planOf({ id: 'past-the-knee', kit }, { ...scene, seconds: 30 });
    const { you, body } = youOf(plan);
    const [hold] = you.holds;
    const pour = you.does.find((d) => d.what === 'pour');
    const times = Array.from({ length: Math.floor((pour.to + 0.8 - hold.from) * 24) }, (_, k) => hold.from + k / 24);
    const states = times.map((t) => body(t));
    const phases = times.map((t) => (t < hold.from + 0.95 ? 'comes up' : t < pour.from ? 'is carried' : 'goes to the tank and back'));
    return { you, states, phases, above: hold.grip.above, faces: times.map((t, k) => facesAt(hold, t, states[k].walk.turn)), others: Array.from({ length: Math.ceil((pour.to + 2) * 30) }, (_, k) => body(k / 30)), said: `turned by ${turned}, ${hand} hand` };
  }));
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const page = await openPage(`http://127.0.0.1:${server.address().port}`);
  try {
    // How deep a leg is in it, in metres (less than 0: how far away), and where the hand has it, seen from the body: to the right, up, and ahead. The legs are
    // round, as their trousers are, and the can is a box.
    const found = await page.run(async (list, box) => {
      const THREE = await import('three');
      const { makeBody } = await import('/composite/body.js');
      const body = await makeBody({ tall: 1.74, skin: 'drawn' });
      const V = (...v) => new THREE.Vector3(...v);
      return list.map(({ you, above, states, faces, others }) => states.map((state, n) => {
        body.set(state, you, { at: (t) => others[Math.round(t * 30)], from: 0, to: 30 });
        const { at } = body.held('t1');
        const { size, legs } = body.viewer;
        const back = new THREE.Matrix4().makeRotationY((faces[n] * Math.PI) / 180).setPosition(at.x, at.y - above, at.z).invert();
        let deep = -1;
        for (const { top, joint, end } of [legs.right.at, legs.left.at]) for (const [a, b, r0, r1] of [[top, joint, 0.082, 0.062], [joint, end, 0.06, 0.062]]) {
          const axis = b.clone().sub(a).normalize();
          const u = V(1, 0, 0).cross(axis).normalize();
          const v = axis.clone().cross(u);
          for (let k = 0; k <= 16; k += 1) for (let q = 0; q < 20; q += 1) {
            const r = (r0 + ((r1 - r0) * k) / 16) * size;
            const p = a.clone().lerp(b, k / 16).addScaledVector(u, Math.cos((q * Math.PI) / 10) * r).addScaledVector(v, Math.sin((q * Math.PI) / 10) * r).applyMatrix4(back);
            deep = Math.max(deep, Math.min(box.x / 2 - Math.abs(p.x), p.y, box.y - p.y, box.z / 2 - Math.abs(p.z)));
          }
        }
        const { x, z, turn } = state.walk;
        return { deep, at: [(at.x - x) * Math.cos(turn) + (at.z - z) * Math.sin(turn), at.y, (at.x - x) * Math.sin(turn) - (at.z - z) * Math.cos(turn)] };
      }));
    }, all, size);
    for (const [n, rows] of found.entries()) {
      const { phases, said } = all[n];
      for (const [i, { deep, at }] of rows.entries()) {
        const when = `${phases[i]}, ${(i / 24).toFixed(2)} s after the hand has it, ${said}`;
        // The corners of a real can are round, so where one touches the knee while it still stands there, a centimetre or two of a box is nothing.
        assert.ok(deep < (phases[i] === 'comes up' ? 0.02 : 0.01), `${(deep * 1000).toFixed(0)} mm of it are in a leg, it ${when}`);
        if (phases[i] === 'is carried') assert.ok(Math.abs(at[0]) < 0.36, `it is held ${(Math.abs(at[0]) * 100).toFixed(0)} cm away from the body, it ${when}`);
        // It comes up before it is far from where it stood, or it would be pulled through the grass.
        const way = Math.hypot(at[0] - rows[0].at[0], at[2] - rows[0].at[2]);
        if (phases[i] === 'comes up') assert.ok(at[1] - rows[0].at[1] > Math.min(0.03, 0.2 * way - 0.01), `it is pulled through the grass, it ${when}`);
        // And making room is no knock: how much faster it gets, in metres for a second and a second.
        const [a, b] = [rows[i - 1]?.at, rows[i - 2]?.at];
        if (b) { const knock = Math.hypot(...at.map((v, k) => v - 2 * a[k] + b[k])) * 24 * 24; assert.ok(knock < 35, `it jumps (${knock.toFixed(0)}), it ${when}`); }
      }
    }
  } finally { await page.close(); server.close(); server.closeAllConnections(); }
});
