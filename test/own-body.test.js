// The viewer's own clothes: the folds of sleeves and trousers, the canvas shoe, the front of the jacket, and the grass that leans over the soles. Measured
// here is what anybody would notice at once: a gap, a hole, cloth that goes through cloth, a limb that gets longer, and blades that grow out of a road. How
// real it looks was judged by eye.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as modules from 'node:module';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { noPage, openPage } from './in-page.js';
import { Matrix4, MeshStandardMaterial, Vector3 } from '../public/vendor/three/three.module.js';

const dir = sandbox();
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
// The page tells the browser where 'three' is. Here it has to be told as well.
const THREE_AT = new URL('../public/vendor/three/three.module.js', import.meta.url).href;
if (modules.registerHooks) modules.registerHooks({ resolve: (name, context, next) => (name === 'three' ? { url: THREE_AT, shortCircuit: true } : next(name, context)) });
else modules.register(`data:text/javascript,${encodeURIComponent(`export const resolve = (name, context, next) => (name === 'three' ? { url: ${JSON.stringify(THREE_AT)}, shortCircuit: true } : next(name, context));`)}`);
const { clothLimb, loadCloth, sharesOf } = await import('../public/composite/cloth-limb.js');
const { FRONT, jacket } = await import('../public/composite/jacket.js');
const { shoe } = await import('../public/composite/shoe.js');
const { BODY } = await import('../public/encounter/posture.js');
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const V = (...v) => new Vector3(...v);

const YOU = path.join(import.meta.dirname, '..', 'public', 'composite', 'you');
const folds = Object.fromEntries(await Promise.all(['sleeve', 'leg'].map(async (name) => [name, await loadCloth(`data:application/octet-stream;base64,${fs.readFileSync(path.join(YOU, `${name}.bin`)).toString('base64')}`)])));
// Where the points of a sleeve or a trouser leg are when the limb goes from top over joint to end. looks: which way the cloth looks there instead.
function pointsOf(limb, [top, joint, end], front = V(0, 0, -1), looks = false) {
  limb.set(top, joint, end, front);
  const { mesh } = limb;
  const [p, s, w] = [mesh.geometry.attributes[looks ? 'normal' : 'position'], mesh.geometry.attributes.skinIndex, mesh.geometry.attributes.skinWeight];
  const bones = mesh.skeleton.bones.map((b, i) => new Matrix4().multiplyMatrices(b.matrix, mesh.skeleton.boneInverses[i]));
  const shapes = mesh.geometry.morphAttributes[looks ? 'normal' : 'position'];
  return Array.from({ length: p.count }, (_, i) => {
    const q = V().fromBufferAttribute(p, i);
    for (const [k, m] of shapes.entries()) q.addScaledVector(V().fromBufferAttribute(m, i), mesh.morphTargetInfluences[k]);
    const out = V();
    for (let k = 0; k < 4; k += 1) if (w.getComponent(i, k) > 0) { const m = bones[s.getComponent(i, k)]; out.addScaledVector(looks ? q.clone().applyMatrix4(m).sub(V().setFromMatrixPosition(m)) : q.clone().applyMatrix4(m), w.getComponent(i, k)); }
    return looks ? out.normalize() : out;
  });
}
const bent = (cloth, degrees) => { const a = (degrees * Math.PI) / 180; const joint = V(0, -cloth.upper, 0); return [V(), joint, joint.clone().add(V(0, -Math.cos(a), Math.sin(a) * (cloth === folds.leg ? 1 : -1)).multiplyScalar(cloth.lower))]; };

test('the cloth of sleeves and trousers goes around the limb at every bend, without a hole, and is never pulled long', () => {
  for (const [name, cloth] of Object.entries(folds)) {
    assert.ok(cloth.bends.length >= 3 && cloth.bends[0] < 20 && cloth.bends.at(-1) > 90 && cloth.bends.every((b, i) => !i || b > cloth.bends[i - 1]), `${name}: ${cloth.bends}`);
    const W = cloth.sides + 1;
    for (const right of [true, false]) {
      const limb = clothLimb(cloth, { right, joint: name === 'sleeve', material: new MeshStandardMaterial() });
      for (const degrees of [0, 12, 35, 60, 85, 110, 128]) {
        const line = bent(cloth, degrees);
        const points = pointsOf(limb, line, V(0, 0, -1));
        const what = `${name}, ${right ? 'right' : 'left'}, bent by ${degrees}`;
        assert.ok(points.every((p) => [p.x, p.y, p.z].every(Number.isFinite)), what);
        let [longest, widest] = [0, 0];
        for (let r = 0; r < cloth.rings; r += 1) {
          assert.ok(points[r * W].distanceTo(points[r * W + cloth.sides]) < 1e-4, `${what}: ring ${r} doesn't close`);
          for (let s = 0; s < cloth.sides; s += 1) { widest = Math.max(widest, points[r * W + s].distanceTo(points[r * W + s + 1])); if (r) longest = Math.max(longest, points[r * W + s].distanceTo(points[(r - 1) * W + s])); }
        }
        assert.ok(longest < 0.045 && widest < 0.03, `${what}: two neighbours are ${longest.toFixed(3)} and ${widest.toFixed(3)} m from each other`);
        // The hem or the cuff is where the limb ends, all around it.
        const middle = points.slice(-W, -1).reduce((sum, p) => sum.add(p), V()).divideScalar(cloth.sides);
        assert.ok(middle.distanceTo(line[2]) < 0.07, `${what}: it ends ${middle.distanceTo(line[2]).toFixed(3)} m beside the end`);
      }
    }
  }
});

test('in between two bends one shape goes over into the next, without a jump, and it never gets black in a fold', () => {
  const { bends } = folds.leg;
  for (const [i, b] of bends.entries()) sharesOf(bends, b).forEach((v, k) => near(v, k + 1 === i ? 1 : 0, 1e-9, `${b} degrees`));
  let before = null;
  for (let d = -5; d < 150; d += 0.5) {
    const now = sharesOf(bends, d);
    assert.ok(now.every((v) => v >= 0 && v <= 1) && now.reduce((a, b) => a + b, 0) <= 1 + 1e-9, `${d}: ${now}`);
    if (before) for (const [k, v] of now.entries()) assert.ok(Math.abs(v - before[k]) < 0.05, `a jump at ${d} degrees`);
    before = now;
  }
  for (const [name, cloth] of Object.entries(folds)) {
    const { geometry } = clothLimb(cloth, { material: new MeshStandardMaterial() }).mesh;
    const light = geometry.attributes.color.array;
    for (const more of [null, ...geometry.morphAttributes.color]) { let least = 1; for (let i = 0; i < light.length; i += 1) least = Math.min(least, light[i] + (more ? more.array[i] : 0)); assert.ok(least > 0.12, `${name}: ${least}`); }
  }
});

test('the front of the trousers stays on the knee when somebody sits, steps out of a car or kneels down, and the cloth over it looks outwards', () => {
  const cloth = folds.leg;
  const W = cloth.sides + 1;
  const ring = Math.round((cloth.upper / (cloth.upper + cloth.lower)) * (cloth.rings - 1));
  // The thigh hangs, lies or points up, the knee is almost straight or deeply bent, and the foot points forward all the time.
  const pose = (lift, knee) => {
    const [a, b] = [(lift * Math.PI) / 180, ((lift - knee) * Math.PI) / 180];
    const joint = V(0, -Math.cos(a), -Math.sin(a)).multiplyScalar(cloth.upper);
    const end = joint.clone().add(V(0, -Math.cos(b), -Math.sin(b)).multiplyScalar(cloth.lower));
    return [V(), joint, end];
  };
  for (const right of [true, false]) {
    const limb = clothLimb(cloth, { right, material: new MeshStandardMaterial() });
    for (const knee of [15, 45, 80, 104, 121, 129]) {
      let before = null;
      for (let lift = 0; lift <= 125; lift += 5) {
        const line = pose(lift, knee);
        const what = `${right ? 'right' : 'left'}, thigh ${lift}, knee ${knee}`;
        const way = line[2].clone().sub(line[0]).normalize();
        const out = line[1].clone().addScaledVector(way, -line[1].dot(way)).normalize();
        const [points, looks] = [pointsOf(limb, line), pointsOf(limb, line, undefined, true)];
        // The front of the straight cloth is the point that lies furthest to -z.
        const { position } = limb.mesh.geometry.attributes;
        let front = 0;
        for (let s = 0; s < cloth.sides; s += 1) if (position.getZ(ring * W + s) < position.getZ(ring * W + front)) front = s;
        const i = ring * W + front;
        const far = points[i].clone().sub(line[1]).dot(out);
        assert.ok(far > 0.035 && far < 0.11, `${what}: the front of the cloth is ${far.toFixed(3)} m before the knee`);
        assert.ok(looks[i].dot(out) > 0.7, `${what}: it looks ${looks[i].dot(out).toFixed(2)} to the front`);
        if (before) { let most = 0; for (const [k, q] of points.entries()) most = Math.max(most, q.distanceTo(before[k])); assert.ok(most < 0.16, `${what}: a point jumps by ${most.toFixed(2)} m`); }
        before = points;
      }
    }
  }
});

const LOOK = { canvas: '#282c44', rubber: '#ded6c6', lace: '#ece6d8' };
const shoes = Object.fromEntries([true, false].map((right) => [right ? 'right' : 'left', shoe(right, LOOK, { cloth: new MeshStandardMaterial(), rubber: new MeshStandardMaterial(), lace: new MeshStandardMaterial() })]));
const shapeOf = (mesh) => { const p = mesh.geometry.attributes.position; return Array.from({ length: p.count }, (_, i) => V().fromBufferAttribute(p, i)); };

test('a shoe has no gap between its sole and its cloth, and the left one is the right one in a mirror', () => {
  const sole = shapeOf(shoes.right.meshes.sole);
  const upper = shapeOf(shoes.right.meshes.upper);
  assert.ok(Math.min(...sole.map((p) => p.y)) > -0.004 && Math.min(...sole.map((p) => p.y)) < 0.002, 'it stands on the ground');
  // At every length of the foot the lowest cloth is below the upper edge of the sole, and inside of it.
  for (let z = -0.19; z <= 0.07; z += 0.01) for (const side of [1, -1]) {
    const at = (list) => list.filter((p) => Math.abs(p.z - z) < 0.006 && p.x * side > 0);
    const [rubber, cloth] = [at(sole), at(upper)];
    if (rubber.length < 4 || cloth.length < 4) continue;
    const [edge, out] = [Math.max(...rubber.map((p) => p.y)), Math.max(...rubber.map((p) => p.x * side))];
    const low = cloth.reduce((a, b) => (b.y < a.y ? b : a));
    assert.ok(low.y < edge && low.x * side < out + 1e-3, `at ${z.toFixed(2)} on the ${side > 0 ? 'outer' : 'inner'} side: the cloth begins ${low.y.toFixed(4)} m high, the sole ends at ${edge.toFixed(4)}`);
  }
  for (const [name, mesh] of Object.entries(shoes.right.meshes)) {
    const [a, b] = [shapeOf(mesh), shapeOf(shoes.left.meshes[name])];
    assert.equal(a.length, b.length);
    a.forEach((p, i) => { if (i % 7 === 0) assert.ok(Math.hypot(p.x + b[i].x, p.y - b[i].y, p.z - b[i].z) < 1e-5, `${name} ${i}`); });
    const rim = mesh.geometry.attributes.rim.array;
    assert.ok(rim.every((v) => v >= 0 && v < 0.06), `${name}: how far from the edge`);
  }
  const { rim } = shoes.right.meshes.sole.geometry.attributes;
  assert.ok(Math.min(...rim.array) < 0.0005, 'the outermost points of the sole are its edge');
});

test('the front of the jacket has a hem as thick as cloth, all of its picture is used once, and the trousers stay in it when somebody stands', () => {
  const mesh = jacket(new MeshStandardMaterial());
  const { position, uv, color, normal } = mesh.geometry.attributes;
  const points = shapeOf(mesh);
  assert.ok(position.count < 20000, `${position.count} points`);
  const low = Math.min(...points.map((p) => p.y));
  const front = points.map((p, i) => ({ p, u: uv.getX(i), v: uv.getY(i), n: normal.getZ(i), light: color.getX(i) })).filter(({ p }) => p.z < 0);
  assert.ok(front.every(({ u, v }) => u >= 0 && u <= 1 && v >= -0.01 && v <= 1.01), 'its picture is large enough');
  const middle = front.filter(({ p }) => Math.abs(p.x) < 0.1 && p.y > low + 0.02 && p.y < 1.3);
  assert.ok(middle.length > 500 && middle.every(({ n }) => n < 0), 'it looks to the front');
  near(FRONT.low + FRONT.high * (1 - middle[0].v), middle[0].p.y, 1e-4, 'how high');
  assert.ok(Math.min(...front.map(({ light }) => light)) > 0.15, 'nothing on it is black');
  // The trouser legs of somebody who stands, at the height of the hem.
  const limb = clothLimb(folds.leg, { material: new MeshStandardMaterial() });
  const hip = V(0.09, BODY.hip ?? 0.93, 0.006);
  const legs = pointsOf(limb, [hip, V(0.095, 0.5, -0.004), V(0.098, 0.5 - folds.leg.lower, 0.012)]);
  const hem = points.filter((p) => p.y > low && p.y < low + 0.045);
  const wide = (list, angle) => Math.max(...list.filter((p) => Math.abs(Math.atan2(p.x, -p.z) - angle) < 0.12).map((p) => Math.hypot(p.x, p.z)), 0);
  for (const angle of [0.3, 0.6, 0.9, 1.2, 1.5]) {
    const [jacketAt, legAt] = [wide(hem, angle), wide(legs.filter((p) => p.y > low && p.y < low + 0.045), angle)];
    assert.ok(legAt < jacketAt + 0.006, `${((angle * 180) / Math.PI).toFixed(0)} degrees to the side the trousers are ${legAt.toFixed(3)} m out, and the hem ${jacketAt.toFixed(3)}`);
  }
});

test('blades lean over the edge of a shoe where there is grass, none grow out of a road, and without them nothing is changed', { skip: BROWSER ? false : 'needs a browser without a window' }, async () => {
  const { createServer } = await import('../server.js');
  const { stillAt } = await import('../src/composite/film.js');
  const { getProject } = await import('../src/storage.js');
  const { toGroundFrom } = await import('../public/composite/moves.js');
  const { viewKey } = await import('../public/composite/nearer.js');
  const { blankScene, cleanScene } = await import('../public/composite/plan.js');
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  test.after(() => { server.close(); server.closeAllConnections(); });
  const call = async (method, url, body, type = 'application/json') => (await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : JSON.stringify(body) })).json();
  const VIEW = { horizon: 0.44, eye: 1.62, fov: 70 };
  // Dark ground with thin bright blades, and bare earth. Both places have both: once the viewer stands in the grass beside a road, once on the road.
  const blade = (g) => { const v = Math.max(0, Math.sin(g.side * 210 + 2.2 * Math.sin(g.far * 37)) * 1.6 - 0.75); return [22 + 100 * v, 26 + 128 * v, 14 + 40 * v]; };
  const road = (from, to) => (g) => (g.side > from && g.side < to ? [104, 46, 34] : blade(g));
  const painted = (file, w, h, view, eyes, ground) => {
    const b = Buffer.alloc(w * h * 3);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const g = toGroundFrom(view, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, ...eyes }, (x + 0.5) / w, (y + 0.5) / h, 9 / 16); b.set((g && g.far !== undefined && Math.hypot(g.side, g.far) < 70 ? ground(g) : [190, 90, 60]).map((v) => Math.max(0, Math.min(255, Math.round(v)))), (y * w + x) * 3); }
    assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: b }).status, 0);
    return file;
  };
  const [w, h] = [540, 960];
  const draw = async (name, ground, wind) => {
    const { id } = await call('POST', '/api/library/trays', {});
    await call('POST', `/api/library/trays/${id}?name=${name}.png`, fs.readFileSync(painted(path.join(dir, `${name}.png`), 720, 1280, VIEW, {}, ground)), 'application/octet-stream');
    const background = (await call('PUT', `/api/library/trays/${id}`, { type: 'place' })).added.at(-1);
    const made = await call('POST', '/api/composites', { title: name, uses: [], background, seconds: 4 });
    const project = getProject(made.id);
    const [scene] = project.scenes;
    const spot = { x: 0, y: 0, z: 0, yaw: 0, pitch: -62, fov: 90, width: 720, height: 1280 };
    const plain = cleanScene({ ...blankScene(), background: scene.composite.background, view: VIEW, seconds: 4, camera: { kind: 'you' }, you: { wait: 0, does: [{ id: 'd0', what: 'look', at: 'feet', seconds: 3.6 }] } });
    const media = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', project.id, 'media');
    fs.mkdirSync(media, { recursive: true });
    painted(path.join(media, 'nearer-feet.png'), spot.width, spot.height, { horizon: 0.5, eye: VIEW.eye, fov: spot.fov }, spot, ground);
    scene.composite = cleanScene({ ...plain, background: { ...plain.background, wind, nearer: [{ ...spot, file: 'nearer-feet.png', of: viewKey(plain) }] } });
    const file = path.join(dir, `${name}-${wind}-seen.png`);
    await stillAt(project, 3, file, { width: w, height: h, sceneId: scene.id });
    return { file, pixels: spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e9 }).stdout };
  };
  const seen = {};
  for (const [name, ground] of [['in-the-grass', road(1.3, 4)], ['on-the-road', road(-1.1, 1.1)]]) for (const wind of [0, 1]) seen[`${name}-${wind}`] = await draw(name, ground, wind);
  if (process.env.KEEP) for (const x of Object.values(seen)) fs.copyFileSync(x.file, path.join(process.env.KEEP, path.basename(x.file)));
  // The light rubber of both shoes as it is without any grass, and what became of each of its points.
  const changed = (name) => {
    const [a, b] = [seen[`${name}-0`].pixels, seen[`${name}-1`].pixels];
    let [rubber, other, green] = [0, 0, 0];
    for (let i = Math.round(h * 0.8) * w * 3; i < a.length; i += 3) {
      if (a[i] < 185 || a[i + 1] < 0.8 * a[i] || a[i + 2] < 0.55 * a[i]) continue; // washed denim comes up to 175 for eyes that are used to the dark
      rubber += 1;
      if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 6) other += 1;
      if (b[i + 1] > b[i] + 12) green += 1;
    }
    return { rubber, other: other / rubber, green: green / rubber };
  };
  const [grass, road_] = [changed('in-the-grass'), changed('on-the-road')];
  assert.ok(grass.rubber > 500 && road_.rubber > 500, 'both shoes are seen');
  assert.ok(grass.green > 0.06 && grass.green < 0.5, `blades in front of ${Math.round(grass.green * 100)} % of the rubber that is seen`);
  assert.ok(grass.other > grass.green * 2, 'and it is darker between them');
  assert.equal(road_.other, 0, 'on the road the shoes stay as they are');
});
test('on the way to somebody both empty hands swing into the lower corners in turn', { skip: noPage }, async () => {
  const { createServer } = await import('../server.js');
  const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
  const { toPictureFrom } = await import('../public/composite/moves.js');
  const { eyesOf, youOf } = await import('../public/composite/you.js');
  const kit = { pip: { id: 'pip', name: 'Pip', kind: 'picture', original: [{ file: 'pip.png' }], width: 400, height: 800 }, hill: { id: 'hill', name: 'A hill', kind: 'picture', original: [{ file: 'hill.png' }], width: 360, height: 640 } };
  // Somebody straight ahead, a little to the left, and on a hill to the right. The first one once more for whoever walks slowly, and the last one with the eyes on the face all the way.
  const all = [[{ side: 0, far: 9.4 }, 'hands'], [{ side: -0.7, far: 9.4 }, 'hands'], [{ side: 0.6, far: 10, above: 0.8 }, 'hands'], [{ side: 0, far: 9.4 }, 'hands', 0.75], [{ side: 0.6, far: 10, above: 0.8 }, undefined]].map(([at, sees, pace = 1]) => {
    const plan = planOf({ id: 'over-to-pip', kit }, cleanScene({ ...blankScene(), background: { asset: 'hill' }, view: { horizon: 0.44, eye: 1.62, fov: 70 }, seconds: 6, camera: { kind: 'you' }, things: [{ id: 't1', asset: 'pip', name: 'Pip', tall: 1.75, keys: [{ t: 0, ...at }] }], you: { wait: 0.1, does: [{ id: 'a1', what: 'walk', to: 't1', near: 5.8, pace, glance: false, sees }] } }));
    const [walk] = plan.you.does;
    const { you, body } = youOf(plan);
    const times = Array.from({ length: Math.floor((walk.to - walk.from) * 12) }, (_, i) => walk.from + i / 12);
    return { plan, sees, times, you, states: times.map((t) => body(t)) };
  });
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const page = await openPage(`http://127.0.0.1:${server.address().port}`);
  try {
    const found = await page.run(async (list) => {
      const THREE = await import('three');
      const { makeBody } = await import('/composite/body.js');
      const body = await makeBody({ tall: 1.74, skin: 'drawn' });
      return list.map(({ you, states }) => states.map((state) => {
        body.set(state, you);
        return Object.fromEntries(['right', 'left'].map((side) => { const h = body.viewer.hands[side]; h.object.updateMatrixWorld(true); return [side, ['index-finger-tip', 'thumb-tip'].map((name) => new THREE.Vector3().setFromMatrixPosition(h.bones[h.index[name]].matrixWorld).toArray())]; }));
      }));
    }, all.map(({ you, states }) => ({ you, states })));
    for (const [n, { plan, sees, times }] of all.entries()) {
      // One after the other the hands that are in the picture with the tips of their thumb and forefinger.
      const turns = [];
      for (const [i, t] of times.entries()) {
        const eyes = eyesOf(plan, t, -1);
        for (const side of ['right', 'left']) {
          const tips = found[n][i][side].map(([x, y, z]) => toPictureFrom(plan.view, eyes, { side: x, far: -z, above: y }, 9 / 16));
          if (!tips.every((p) => p && p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1)) continue;
          assert.ok(tips.every((p) => p.y > 0.7 && (side === 'left' ? p.x < 0.35 : p.x > 0.65)), `the ${side} hand stays in its corner, way ${n + 1}: ${JSON.stringify(tips)}`);
          if (turns.at(-1)?.side !== side || t - turns.at(-1).to > 0.2) turns.push({ side, from: t });
          turns.at(-1).to = t;
        }
      }
      const long = turns.filter((x) => x.to - x.from > 0.15).map((x) => x.side);
      if (sees) assert.ok(long.length > 3 && long.every((x, i) => !i || x !== long[i - 1]), `each of them comes in at least twice, way ${n + 1}: ${JSON.stringify(turns)}`);
      else assert.ok(long.length < 2, `with the eyes on the face they are hardly seen: ${JSON.stringify(turns)}`);
    }
  } finally { await page.close(); server.close(); server.closeAllConnections(); }
});
test('a hand comes over what it takes with its fingers in sight, and none of them goes through it on the way', { skip: noPage }, async () => {
  const { createServer } = await import('../server.js');
  const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
  const { eyesOf, youOf } = await import('../public/composite/you.js');
  const { tall, facing } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'public', 'composite', 'things', 'gas-can', 'thing.json')));
  // The real gas can beside the way, at three places and turned each time, taken by either hand. Moments: how much of the time is over that the hand has for it.
  const moments = [0.3, 0.4, 0.5, 0.58, 0.64, 0.7, 0.76, 0.82, 0.88, 0.94, 0.99, 1.03];
  const kit = { can: { id: 'can', name: 'Can', kind: 'model', original: [{ file: 'can.glb' }], figure: { size: { x: 0.354, y: 0.47, z: 0.158 }, clips: [], moves: [], head: null, eyes: [] } }, hill: { id: 'hill', name: 'A hill', kind: 'picture', original: [{ file: 'hill.png' }], width: 360, height: 640, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 } } };
  const all = [[{ side: 2.4, far: 5 }, facing, 'right'], [{ side: -1.6, far: 4.2 }, 0, 'right'], [{ side: 0.8, far: 6 }, 120, 'left']].map(([at, turn, hand]) => {
    const scene = cleanScene({ ...blankScene(), background: { asset: 'hill' }, view: { horizon: 0.44, eye: 1.62, fov: 70 }, camera: { kind: 'you' }, things: [{ id: 't1', asset: 'can', name: 'Can', tall, keys: [{ t: 0, ...at }], look: { facing: turn } }], you: { wait: 0.5, does: [{ id: 'a1', what: 'take', thing: 't1', hand }] } });
    const plan = planOf({ id: 'over-the-can', kit }, { ...scene, seconds: 20 });
    const { you, body } = youOf(plan);
    const [hold] = you.holds;
    const when = moments.map((k) => hold.reach + k * (hold.from - hold.reach));
    return { at: [at.side, 0, -at.far], turn, hand: hold.hand, you, states: when.map((t) => body(t)), eyes: when.map((t) => { const e = eyesOf(plan, t, -1); return [e.x, plan.view.eye + e.y, -e.z]; }) };
  });
  assert.deepEqual(all.map((one) => one.hand), ['right', 'right', 'left']);
  const server = createServer().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const page = await openPage(`http://127.0.0.1:${server.address().port}`);
  try {
    const found = await page.run(async (list, high) => {
      const THREE = await import('three');
      const { makeBody } = await import('/composite/body.js');
      const { GLTFLoader } = await import('/vendor/three/addons/loaders/GLTFLoader.js');
      const body = await makeBody({ tall: 1.74, skin: 'drawn' });
      const { scene: can } = await new GLTFLoader().loadAsync('/composite/things/gas-can/gas-can.glb');
      const V = (...v) => new THREE.Vector3(...v);
      return list.map(({ at, turn, hand, you, states, eyes }) => {
        const box = new THREE.Box3().setFromObject(can);
        const place = new THREE.Matrix4().makeRotationY((turn * Math.PI) / 180).setPosition(...at).multiply(new THREE.Matrix4().makeScale(...Array(3).fill(high / (box.max.y - box.min.y)))).multiply(new THREE.Matrix4().makeTranslation(...box.getCenter(V()).setY(box.min.y).negate().toArray()));
        const pieces = [];
        can.traverse((o) => {
          if (!o.isMesh) return;
          const { position } = o.geometry.attributes, { index } = o.geometry;
          const p = Array.from({ length: position.count }, (_, i) => V().fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).applyMatrix4(place).toArray());
          for (let i = 0; i < index.count; i += 3) pieces.push([0, 1, 2].map((k) => p[index.getX(i + k)]));
        });
        const room = new THREE.Box3().setFromPoints(pieces.flat().map((p) => V(...p)));
        // Whether a point is inside of it: a ray from there goes out through it once more than in. Its thin rims can lie, so two of three rays decide.
        const inside = (p) => [[0, 1, 2], [1, 2, 0], [2, 0, 1]].filter(([u, v, w]) => {
          let through = 0;
          for (const [a, b, c] of pieces) {
            const wide = (b[u] - a[u]) * (c[v] - a[v]) - (c[u] - a[u]) * (b[v] - a[v]);
            const s = ((p[u] - a[u]) * (c[v] - a[v]) - (c[u] - a[u]) * (p[v] - a[v])) / wide;
            const t = ((b[u] - a[u]) * (p[v] - a[v]) - (p[u] - a[u]) * (b[v] - a[v])) / wide;
            if (wide && s >= 0 && t >= 0 && s + t <= 1 && a[w] + s * (b[w] - a[w]) + t * (c[w] - a[w]) > p[w]) through += 1;
          }
          return through % 2;
        }).length > 1;
        return states.map((state, n) => {
          body.set(state, you);
          const { hands, arms } = body.viewer;
          const h = hands[hand];
          h.object.updateMatrixWorld(true);
          h.mesh.skeleton.update();
          const { position, skinIndex, skinWeight } = h.mesh.geometry.attributes;
          const bones = h.mesh.skeleton.boneMatrices;
          let deep = 0;
          for (let i = 0; i < position.count; i += 3) {
            const p = V();
            for (let k = 0; k < 4; k += 1) { const w = skinWeight.getComponent(i, k); if (w) p.addScaledVector(V().fromBufferAttribute(position, i).applyMatrix4(new THREE.Matrix4().fromArray(bones, skinIndex.getComponent(i, k) * 16)), w); }
            if (room.containsPoint(p) && inside(p.toArray())) deep += 1;
          }
          const bone = (name) => V().setFromMatrixPosition(h.bones[h.index[name]].matrixWorld);
          const seen = ['index', 'middle', 'ring', 'pinky'].map((f) => { const [a, b] = ['proximal', 'distal'].map((part) => bone(`${f}-finger-phalanx-${part}`)); return (b.clone().sub(a).angleTo(b.clone().sub(V(...eyes[n]))) * 180) / Math.PI; });
          const { joint, end } = arms[hand].at;
          return { inside: deep / Math.ceil(position.count / 3), seen: seen.reduce((a, b) => a + b) / 4, wrist: (end.clone().sub(joint).angleTo(V(0, -1, 0).transformDirection(h.object.matrix)) * 180) / Math.PI, fist: body.viewer.fist(hand).toArray() };
        });
      });
    }, all, tall);
    for (const [n, list] of found.entries()) {
      const said = (i) => `with the ${all[n].hand} hand at ${moments[i]} of its way, place ${n + 1}`;
      const apart = (i) => Math.hypot(...list[i].fist.map((v, k) => v - list[i - 1].fist[k]));
      const fast = list.map((_, i) => (i ? apart(i) / (moments[i] - moments[i - 1]) : 0));
      const top = fast.indexOf(Math.max(...fast));
      for (const [i, { inside, seen, wrist }] of list.entries()) {
        // While the fingers are on their way, nothing of the hand is in the can. Around the bar its skin lies on it, as it does while the hand holds it.
        if (moments[i] < 0.83) assert.ok(inside < 0.002, `${(inside * 100).toFixed(1)} percent of the hand are in the can, ${said(i)}`);
        else assert.ok(inside < list.at(-1).inside + 0.02, `${(inside * 100).toFixed(1)} percent of the hand are in the can, ${said(i)}`);
        // Fingers that point away from the eyes are only round ends.
        if (moments[i] >= 0.5 && moments[i] < 0.65) assert.ok(seen > 38, `the fingers point away from the eyes, ${seen.toFixed(0)} degrees, ${said(i)}`);
        assert.ok(wrist < 58, `the wrist bends by ${wrist.toFixed(0)} degrees, ${said(i)}`);
        if (i > top) assert.ok(fast[i] < fast[i - 1] * 1.05 + 0.02, `the hand stops and starts again, ${fast.map((v) => v.toFixed(2)).join(' ')}, ${said(i)}`);
      }
      assert.ok(apart(list.length - 1) < 0.004, `the hand jumps when it has the can, ${(apart(list.length - 1) * 1000).toFixed(0)} mm, place ${n + 1}`);
    }
  } finally { await page.close(); server.close(); server.closeAllConnections(); }
});
