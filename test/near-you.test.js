import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { noPage, openPage } from './in-page.js';

process.env.NOSTALGIA_DATA_DIR ??= fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-test-'));

test('what is close to a hand gets darker below it, and nothing else does', { skip: noPage }, async () => {
  const { createServer } = await import('../server.js');
  const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
  const { youOf } = await import('../public/composite/you.js');
  const kit = { hill: { id: 'hill', name: 'A hill', kind: 'picture', original: [{ file: 'hill.png' }], use: { file: 'hill.png', width: 1080, height: 1920 } } };
  const { you, body: poseAt } = youOf(planOf({ id: 'near', kit }, { ...cleanScene({ ...blankScene(), background: { asset: 'hill' }, camera: { kind: 'you' } }), seconds: 4 }));
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const page = await openPage(`http://127.0.0.1:${server.address().port}`);
  try {
    const seen = await page.run(async (state, viewer) => {
      const THREE = await import('three');
      const { makeBody } = await import('/composite/body.js');
      const { dress, ownLight } = await import('/composite/figures.js');
      const { bringNear, MOST, nearLight } = await import('/composite/near-you.js');
      const V = (...v) => new THREE.Vector3(...v);
      const body = await makeBody({ tall: 1.74, skin: 'drawn' });
      // A gray plate that looks up, one metre wide, in light that comes from everywhere. It is seen from right above, without the body.
      const high = 0.6;
      const renderer = new THREE.WebGLRenderer({ antialias: false });
      renderer.setSize(200, 200, false);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0xffffff, 2));
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x808080, roughness: 1 }));
      plate.position.set(0.3, high, -0.4);
      scene.add(plate);
      const own = { ...ownLight(), ...nearLight() };
      dress(plate, own, { wind: { value: new THREE.Vector2() }, bare: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) } });
      const camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 5);
      camera.position.set(0.3, high + 2, -0.4);
      camera.up.set(0, 0, -1);
      camera.lookAt(plate.position);
      const target = new THREE.WebGLRenderTarget(200, 200, { type: THREE.FloatType });
      const drawn = (bars) => {
        bringNear(own, bars, plate.position, 0.5);
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        const all = new Float32Array(200 * 200 * 4);
        renderer.readRenderTargetPixels(target, 0, 0, 200, 200, all);
        return { many: own.yMany.value, at: (x, z) => all[(Math.round(199 * (0.5 - z)) * 200 + Math.round(199 * (x + 0.5))) * 4] };
      };
      // Four fingers beside each other, that much above it.
      const hand = (up, side = 0) => [0, 1, 2, 3].map((i) => [V(0.27 + side + 0.02 * i, high + up, -0.35), V(0.27 + side + 0.02 * i, high + up, -0.5), 0.011, 0.008]);
      const spots = [[0, 0.02], [0.4, 0.4], [-0.4, -0.4]]; // below the hand, and at two corners
      const read = (bars) => { const { many, at } = drawn(bars); return { many, light: spots.map(([x, z]) => at(x, z)) }; };
      const none = read(null);
      const out = { none, close: read({ right: hand(0.03), left: [] }), higher: read({ right: hand(0.12), left: [] }), away: read({ right: hand(0.03, 3), left: [] }), nearer: read({ right: hand(0.03, 0.9), left: hand(0.03) }) };
      body.set(state, viewer);
      Object.assign(out, { own: Object.values(body.near).map((list) => list.length), most: MOST });
      return out;
    }, poseAt(1), you);
    assert.ok(seen.own.length === 2 && seen.own.every((n) => n > 15 && n <= seen.most), `the fingers and the arm of both hands: ${seen.own}`);
    const share = (one) => one.light.map((v, i) => v / seen.none.light[i]);
    assert.ok(seen.none.light.every((v) => v > 0.05), `there is light on it: ${seen.none.light}`);
    const [close, higher, away, nearer] = [seen.close, seen.higher, seen.away, seen.nearer].map(share);
    assert.ok(close[0] > 0.15 && close[0] < 0.75, `right below the hand: ${close[0]}`);
    assert.ok(higher[0] > close[0] + 0.1 && higher[0] < 0.97, `the higher the hand, the lighter: ${higher[0]}`);
    for (const one of [close, higher]) for (const v of one.slice(1)) assert.ok(v > 0.97, `at the corners nearly nothing: ${one}`);
    assert.deepEqual([seen.away.many, ...away], [0, 1, 1, 1], 'a hand that is far away changes nothing');
    assert.deepEqual(nearer, close, 'of two hands the closer one counts');
  } finally { await page.close(); server.close(); }
});
