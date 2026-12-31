// What somebody carries doesn't go through their own leg. The real gas can is 16 cm wide: it comes up out of the grass first, then it goes around the knee, and
// while they walk it hangs beside the leg. Found by looking at every picture of a film: for a fifth of a second its corner had gone through the knee.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { noPage, openPage } from './in-page.js';

process.env.NOSTALGIA_DATA_DIR ??= fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-test-'));

test('something wide comes up first, goes around the knee, and hangs beside the leg', { skip: noPage }, async () => {
  const { createServer } = await import('../server.js');
  const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
  const { RAD } = await import('../public/composite/moves.js');
  const { takenAt, turnedAt, youOf } = await import('../public/composite/you.js');
  const { tall } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'public', 'composite', 'things', 'gas-can', 'thing.json')));
  const [size, facing] = [{ x: 0.354, y: 0.47, z: 0.158 }, 99];
  const flat = (id, name, width, height, more) => ({ id, name, kind: 'picture', original: [{ file: `${id}.png` }], width, height, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, ...more });
  const kit = { can: { id: 'can', name: 'Can', kind: 'model', original: [{ file: 'can.glb' }], figure: { size, clips: [], moves: [], head: null, eyes: [] } }, hill: flat('hill', 'A hill', 360, 640), cart: flat('cart', 'Cart', 900, 450, { from: { id: 'p-cart', name: 'Cart', type: 'vehicle' } }) };
  // As the film has it: the can stands to the right of the way, and whoever takes it comes from the road. And the same with the other hand, in a mirror.
  const all = [['right', 1], ['left', -1]].map(([hand, out]) => {
    const scene = cleanScene({ ...blankScene(), background: { asset: 'hill' }, view: { horizon: 0.44, eye: 1.62, fov: 70 }, camera: { kind: 'you' },
      things: [{ id: 't1', asset: 'can', name: 'Can', tall, keys: [{ t: 0, side: 2.4 * out, far: 5 }], look: { facing: facing * out } }, { id: 't2', asset: 'cart', name: 'Cart', tall: 1.5, keys: [{ t: 0, side: 0, far: 9 }] }],
      you: { wait: 0.2, start: { side: 0.3 * out, far: 3.6, turn: 56 * out }, does: [{ id: 'a1', what: 'take', thing: 't1', hand }, { id: 'a2', what: 'walk', to: 't2' }] } });
    const { you, body } = youOf(planOf({ id: 'past-the-knee', kit }, { ...scene, seconds: 20 }));
    const [hold] = you.holds;
    const walk = you.does.findLast((d) => d.what === 'walk');
    const times = Array.from({ length: Math.floor((walk.to - 0.75 - hold.from) / 0.05) }, (_, i) => hold.from + i * 0.05);
    const states = times.map((t) => body(t));
    const turns = times.map((t, i) => { const own = facing * out; return own + (hold.facing + turnedAt(hold, t) - states[i].walk.turn / RAD - own) * takenAt(hold, t)[0]; });
    // Whoever turns on the spot, also at the end of the way, has their legs in another place than their arms for a moment, and looks up by then.
    const calm = states.map((_, i) => Math.abs((states[i + 1] ?? states[i]).walk.turn - (states[i - 1] ?? states[i]).walk.turn) < 3 * RAD);
    return { hand, you, above: hold.grip.above, states, turns, calm, after: times.map((t) => t - hold.from) };
  });
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const page = await openPage(`http://127.0.0.1:${server.address().port}`);
  try {
    // How deep the leg is in it, in metres (less than 0: how far away), and where its foot is. The leg is round, as its cloth is, and the can is a box.
    const found = await page.run(async (list, box) => {
      const THREE = await import('three');
      const { makeBody } = await import('/composite/body.js');
      const body = await makeBody({ tall: 1.74, skin: 'drawn' });
      const V = (...v) => new THREE.Vector3(...v);
      return list.map(({ hand, you, above, states, turns }) => states.map((state, n) => {
        body.set(state, you);
        const { at } = body.held('t1');
        const { size, legs } = body.viewer;
        const { top, joint, end } = legs[hand].at;
        const back = new THREE.Matrix4().makeRotationY((turns[n] * Math.PI) / 180).setPosition(at.x, at.y - above, at.z).invert();
        let deep = -1;
        for (const [a, b, r0, r1] of [[top, joint, 0.082, 0.062], [joint, end, 0.06, 0.062]]) {
          const axis = b.clone().sub(a).normalize();
          const u = V(1, 0, 0).cross(axis).normalize();
          const v = axis.clone().cross(u);
          for (let k = 0; k <= 24; k += 1) for (let q = 0; q < 24; q += 1) {
            const r = (r0 + ((r1 - r0) * k) / 24) * size;
            const p = a.clone().lerp(b, k / 24).addScaledVector(u, Math.cos((q * Math.PI) / 12) * r).addScaledVector(v, Math.sin((q * Math.PI) / 12) * r).applyMatrix4(back);
            deep = Math.max(deep, Math.min(box.x / 2 - Math.abs(p.x), p.y, box.y - p.y, box.z / 2 - Math.abs(p.z)));
          }
        }
        return { deep, foot: [at.x, at.y - above, at.z] };
      }));
    }, all, size);
    for (const [n, rows] of found.entries()) {
      const { hand, after, calm } = all[n];
      const said = rows.map((r, i) => `${after[i].toFixed(2)}: ${(r.deep * 1000).toFixed(0)}`).join(', ');
      if (process.env.SAY) console.log(hand, said);
      const [x, low, z] = rows[0].foot;
      const lift = rows.filter((_, i) => after[i] < 0.95);
      // The corners of a real can are round, so a centimetre of a box with sharp ones is nothing.
      assert.ok(rows.every((r, i) => after[i] > 0.95 || !calm[i] || r.deep < 0.012), `with the ${hand} hand it goes through the leg on its way up, in mm: ${said}`);
      const carried = rows.filter((_, i) => after[i] > 1.4 && calm[i]);
      // The first step with the other leg comes closer to what is in the left hand.
      assert.ok(carried.length > 20 && carried.filter((r) => r.deep < 0.012).length >= (hand === 'right' ? 1 : 0.7) * carried.length, `it hangs in the leg, ${hand}, in mm: ${said}`);
      assert.ok(carried.every((r) => r.deep > -0.09), `it is held far away from the leg, ${hand}, in mm: ${said}`);
      for (const { foot } of lift) { const way = Math.hypot(foot[0] - x, foot[2] - z); assert.ok(foot[1] - low > Math.min(0.03, 0.25 * way - 0.01), `it is pulled through the grass: ${(way * 100).toFixed(0)} cm away and only ${((foot[1] - low) * 100).toFixed(1)} cm up`); }
    }
  } finally { await page.close(); server.close(); server.closeAllConnections(); }
});
