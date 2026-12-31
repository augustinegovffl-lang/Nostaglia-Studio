// Characters and things out of somebody's own 3D files: what the app finds in them, how it moves them, and what it says when it can't. All of them are
// made here out of boxes (figure-shapes.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import module from 'node:module';
import { opened, packed, roleOf } from '../public/figures/file3d.js';
import { packFigure, readFigure } from '../src/figures3d.js';
import { onwardFrom } from '../public/composite/onward.js';
import { blankScene, cleanScene, planOf } from '../public/composite/plan.js';
import { eyesOf, whereOf } from '../public/composite/you.js';
import { can, cart, robot } from './figure-shapes.js';

// In the page an import map says where "three" is.
const three = new URL('../public/vendor/three/three.module.js', import.meta.url).href;
if (module.registerHooks) module.registerHooks({ resolve: (name, context, next) => next(name === 'three' ? three : name, context) });
else module.register(`data:text/javascript,${encodeURIComponent(`export const resolve = (name, context, next) => next(name === 'three' ? '${three}' : name, context);`)}`);
const THREE = await import('three');
const { alive, load } = await import('../public/figures/figure3d.js');
const { standing } = await import('../public/composite/figures.js');

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const part = (figure, name) => { let found; figure.object.traverse((o) => { if (o.name === name.replace(/[:.]/g, '')) found ??= o; }); assert.ok(found, name); return found; };
const place = (figure, name) => part(figure, name).getWorldPosition(V());
const shape = (figure, name) => { let much; figure.object.traverse((o) => { if (o.morphTargetDictionary && name in o.morphTargetDictionary) much = o.morphTargetInfluences[o.morphTargetDictionary[name]]; }); return much; };
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? ''} ${a} is not ${b}`);
const at = (a, b, by, what) => assert.ok(a.distanceTo(b) <= by, `${what ?? ''} ${a.toArray().map((n) => n.toFixed(3))} is not at ${b.toArray().map((n) => n.toFixed(3))}`);
const L = (word) => `mixamorig:Left${word}`;
const R = (word) => `mixamorig:Right${word}`;

test('the same part of a body is found in the files of every program', () => {
  const same = {
    'left fore': ['mixamorig:LeftForeArm', 'LeftForeArm', 'forearm.L', 'DEF-forearm.L', 'lowerarm_l', 'Bip01 L Forearm', 'lForearmBend', 'J_Bip_L_LowerArm', 'Left elbow'],
    'right upper': ['mixamorig:RightArm', 'upper_arm.R', 'upperarm_r', 'Bip01 R UpperArm', 'rShldrBend', 'J_Bip_R_UpperArm', 'RightArm'],
    'left thigh': ['mixamorig:LeftUpLeg', 'thigh.L', 'DEF-thigh.L', 'thigh_l', 'Bip01 L Thigh', 'lThighBend', 'J_Bip_L_UpperLeg'],
    'right shin': ['mixamorig:RightLeg', 'shin.R', 'calf_r', 'Bip01 R Calf', 'rShin', 'J_Bip_R_LowerLeg'],
    'left foot': ['mixamorig:LeftFoot', 'foot.L', 'foot_l', 'Bip01 L Foot', 'lFoot'], 'left hand': ['mixamorig:LeftHand', 'hand.L', 'hand_l', 'Bip01 L Hand', 'lHand'],
    'right toe': ['mixamorig:RightToeBase', 'toe.R', 'ball_r', 'Bip01 R Toe0', 'J_Bip_R_ToeBase'], 'left eye': ['LeftEye', 'eye.L', 'eye_l', 'lEye', 'J_Adj_L_FaceEye'.replace('Face', '')],
    ' head': ['mixamorig:Head', 'head', 'Bip01 Head', 'J_Bip_C_Head'], ' hips': ['mixamorig:Hips', 'pelvis', 'Bip01 Pelvis', 'J_Bip_C_Hips'], ' neck': ['mixamorig:Neck', 'neck_01', 'Bip01 Neck'],
    'left wheel': ['Wheel_FL_left', 'wheel.L'],
  };
  for (const [what, names] of Object.entries(same)) for (const name of names) { const is = roleOf(name); assert.equal(is && `${is.side ?? ''} ${is.role}`, what, name); }
  // Fingers, twist bones and the ends of bones are none of them.
  for (const name of ['mixamorig:LeftHandIndex1', 'f_index.01.L', 'lowerarm_twist_01_l', 'mixamorig:HeadTop_End', 'mixamorig:LeftToe_End', 'steering_wheel_cover', 'Body', 'Hair', 'Headlight']) assert.notEqual(roleOf(name)?.role, 'head', name);
  for (const name of ['mixamorig:LeftHandIndex1', 'f_index.01.L', 'lowerarm_twist_01_l', 'mixamorig:LeftToe_End', 'Body']) assert.equal(roleOf(name), null, name);
});

test('the app says what is in a file, without a browser', () => {
  const picture = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const file = robot({ fingers: true, picture }).glb((json) => { json.asset.extras = { title: 'Box man', author: 'Nostalgia Studio', license: 'CC0', source: 'https://example.com/box-man' }; });
  const found = readFigure(file);
  assert.equal(found.ok, true);
  assert.deepEqual(found.clips.map((c) => [c.name, c.seconds]), [['Walk', 1], ['Walk away', 1], ['Nod', 2], ['Crouched', 1]]);
  assert.deepEqual([found.head, found.eyes, found.bones.length], ['mixamorig:Head', [L('Eye'), R('Eye')], 52]);
  assert.deepEqual(found.feelings, ['happy', 'sad', 'surprised', 'scared']);
  assert.deepEqual(found.can, { look: true, eyes: true, blink: true, mouth: true, feelings: true, move: true, reach: true, grip: true, roll: false });
  assert.deepEqual(found.pictures, [{ name: 'Colours', kind: 'image/png', width: 1, height: 1, bytes: picture.length }]);
  assert.deepEqual(found.credit, { title: 'Box man', author: 'Nostalgia Studio', license: 'CC0', source: 'https://example.com/box-man', madeWith: 'Nostalgia Studio tests' });
  assert.deepEqual([found.missing, found.metres, found.triangles], [[], 1, 660]);
  near(found.size.y, 1.82, 0.001, 'height');
  // Wherever it looks in the file, it is as wide as its arms.
  for (const faces of [90, 180, -90]) near(readFigure(robot({ faces, twisted: true }).glb()).size.x, 1.76, 0.001, `width at ${faces}`);
  // Made in centimetres.
  assert.equal(readFigure(robot({ big: 100 }).glb()).metres, 0.01);
  // Names of movements as somebody would say them.
  const called = readFigure(robot().glb((json) => { json.animations.forEach((clip, i) => { clip.name = ['Armature|walk_cycle|BaseLayer', 'Armature|mixamo.com|Layer0', 'mixamo.com', 'SittingIdle'][i]; }); })).clips;
  assert.deepEqual(called.map((c) => c.label), ['Walk cycle', 'Movement 2', 'Movement 3', 'Sitting idle']);
  assert.equal(called[0].name, 'Armature|walk_cycle|BaseLayer');
  // What isn't in there is said, and what the app can do about it.
  const plain = readFigure(robot({ clips: false, face: false, eyes: false }).glb());
  assert.ok(plain.moves.includes('Walks') && plain.can.move && !plain.can.blink);
  assert.match(plain.missing.join(' '), /no movement of its own\. The app can make it stand, walk.*eyes can’t move by themselves.*can’t blink.*face can’t change/);
  const still = readFigure(cart().glb((json) => { json.nodes.forEach((node, i) => { node.name = `Part ${i}`; }); }));
  assert.match(still.missing.join(' '), /no skeleton and no movement/);
  // Bones that lie side by side don't make an arm that the app could move.
  const loose = readFigure(robot().glb((json) => { const all = json.skins[0].joints; for (const i of all) delete json.nodes[i].children; json.scenes[0].nodes = [...all, ...json.nodes.flatMap((n, i) => (n.mesh === undefined ? [] : [i]))]; }));
  assert.deepEqual([loose.ok, loose.moves, loose.can.reach], [true, [], false]);
});

test('a file that can’t be used gives one sentence that helps', () => {
  const change = (how) => robot().glb(how);
  const cases = [
    [Buffer.from('Kaydara FBX Binary  \0rest of it'), /FBX file.*Blender/], [Buffer.from('BLENDER-v401'), /Blender project.*Export/], [Buffer.from('PK\x03\x04 and more of it'), /ZIP file.*Open it first/],
    [Buffer.from('# made by\nmtllib a.mtl\no Cube\nv 1 2 3'), /OBJ file/], [Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG and the rest')]), /picture and not a 3D file/], [Buffer.from('hello, this is a letter'), /can’t read this file.*GLB and GLTF/],
    [Buffer.alloc(3), /empty/], [robot().glb().slice(0, 5000), /ends in the middle/], [Buffer.from('{ "asset": { "version": "2.0" }, "nodes": '), /broken/], [Buffer.from('{ "asset": { "version": "1.0" }, "nodes": [{}] }'), /old kind of GLTF/],
    [change((json) => { json.extensionsRequired = ['KHR_draco_mesh_compression']; }), /Draco.*without the tick at "Compression"/], [change((json) => { json.extensionsRequired = ['EXT_meshopt_compression']; }), /Meshopt/],
    [change((json) => { json.extensionsRequired = ['KHR_texture_basisu']; }), /KTX2.*PNG or JPEG/], [change((json) => { json.extensionsRequired = ['ACME_magic']; }), /ACME_magic/],
    [change((json) => { for (const node of json.nodes) delete node.mesh; }), /no shape in this file/],
  ];
  for (const [bytes, says] of cases) { const { ok, problem } = readFigure(bytes); assert.equal(ok, false, String(says)); assert.match(problem, says); }
});

test('a .gltf and what lies beside it become one file, and the original stays as it is', async () => {
  const picture = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const { json, files } = robot({ clips: false }).gltf('parts/robot data.bin');
  const words = JSON.parse(Buffer.from(json).toString());
  words.buffers[0].uri = 'parts/robot%20data.bin';
  words.images = [{ uri: 'skin.png' }];
  words.textures = [{ source: 0 }];
  words.materials[0].pbrMetallicRoughness.baseColorTexture = { index: 0 };
  const file = Buffer.from(JSON.stringify(words));
  const before = Buffer.from(file);
  const alone = readFigure(file);
  assert.deepEqual([alone.ok, alone.needs, alone.lost], [false, ['parts/robot data.bin', 'skin.png'], ['parts/robot data.bin', 'skin.png']]);
  assert.match(alone.problem, /robot data\.bin.*Choose both together/);
  // The browser hands over files without their folder.
  const bin = files['parts/robot data.bin'];
  const half = readFigure(file, { files: { 'Robot Data.bin': bin } });
  assert.deepEqual([half.ok, half.lost, half.pictures], [true, ['skin.png'], []]);
  assert.match(half.missing[0], /skin\.png.*plain colour/);
  const all = readFigure(file, { files: { 'robot data.bin': bin, 'skin.png': picture } });
  assert.deepEqual([all.lost, all.pictures.length, all.missing.length], [[], 1, 1]);
  const one = packFigure(file, { 'robot data.bin': bin, 'skin.png': picture });
  assert.deepEqual([readFigure(one).needs, readFigure(one).pictures.length], [[], 1]);
  assert.ok(before.equals(file));
  assert.deepEqual(opened(packed(one)).json.accessors, opened(one).json.accessors);
  const figure = await load(file, { files: { 'robot data.bin': bin } });
  assert.match(figure.info.missing[0], /skin\.png/);
  await assert.rejects(load(file), /Choose both together/);
  await assert.rejects(load(Buffer.from('Kaydara FBX Binary  ')), /FBX/);
});

test('it stands on the ground and looks ahead, however it lies in the file', async () => {
  for (const [how, foot] of [[{}, L('Foot')], [{ faces: 180, up: 3, aside: 5, twisted: true }, L('Foot')], [{ names: 'blender', faces: 90, big: 100, up: -2 }, 'foot.L'], [{ names: 'unreal', faces: -90, twisted: true }, 'foot_l']]) {
    const file = robot(how).glb((json) => { json.cameras = [{ type: 'perspective', perspective: { yfov: 1, znear: 0.1 } }]; json.nodes.push({ name: 'Camera', camera: 0 }); json.scenes[0].nodes.push(json.nodes.length - 1); });
    const figure = await load(file);
    const big = how.big ?? 1;
    near(figure.size.y / big, 1.82, 0.001, 'height');
    const box = new THREE.Box3().setFromObject(figure.object, true);
    near(box.min.y / big, 0, 0.012, 'ground');
    // Its left foot is on its left, and the toes are ahead.
    const [left, toe] = [place(figure, foot), place(figure, foot.replace(/Foot|foot/, { M: 'ToeBase', b: 'toe', u: 'ball' }[how.names === 'blender' ? 'b' : how.names === 'unreal' ? 'u' : 'M']))];
    assert.ok(left.x / big > 0.05 && toe.z - left.z > 0.1 * big, `${JSON.stringify(how)} ${left.toArray()} ${toe.toArray()}`);
    let [lights, dark] = [0, 0];
    figure.object.traverse((o) => { if (o.isLight || o.isCamera) lights += 1; if (o.isMesh && !(o.castShadow && o.receiveShadow)) dark += 1; });
    assert.deepEqual([lights, dark], [0, 0]);
    // The server says the same about it.
    const read = readFigure(file);
    assert.deepEqual(read.can, figure.info.can);
    for (const k of ['x', 'y', 'z']) near(read.size[k] / big, figure.size[k] / big, 0.02, k);
    for (const k of ['head', 'eyes', 'bones', 'feelings', 'expressions', 'metres', 'missing', 'wheels']) assert.deepEqual(read[k], figure.info[k], k);
  }
});

test('the same moment always looks the same, whatever was drawn before it', async () => {
  const figure = await load(robot({ fingers: true, twisted: true }).glb());
  const poses = () => { const out = []; figure.object.traverse((o) => { if (o.isBone) out.push(...o.matrixWorld.elements); if (o.morphTargetInfluences) out.push(...o.morphTargetInfluences); }); return out; };
  const moments = [
    [0.3, { clip: 'Walks', look: { yaw: 30, pitch: 5 } }], [1.9, { clip: 'Walk away', travel: true, feeling: { sad: 1 }, grip: 1 }], [0.7, { clip: 'Nod', blink: 1, bones: { 'left arm': [-40, 0, 0] } }],
    [2.2, { clip: 'Kneels down', loop: false }], [0.5, { reach: { right: { to: [0, 1.2, 0.4], much: 0.6 } }, mouth: 0.4 }], [0.4, { clip: 'Walks', blend: { clip: 'Waves goodbye', much: 0.5 } }], [0, {}],
  ];
  const first = moments.map(([t, state]) => { figure.set(t, state); return poses(); });
  for (const i of [3, 0, 6, 2, 5, 1, 4, 3]) { figure.set(...moments[i]); poses().forEach((n, k) => { assert.ok(Math.abs(n - first[i][k]) < 1e-9, `moment ${i}`); }); }
});

test('head and eyes look where they are told, and never further than a neck can turn', async () => {
  const figure = await load(robot({ twisted: true, faces: 90 }).glb());
  // Which way somebody looks: from the middle of the head through the middle of the eyes.
  const heads = () => { const eyes = place(figure, L('Eye')).add(place(figure, R('Eye'))).multiplyScalar(0.5); return eyes.sub(place(figure, 'mixamorig:Head').add(V(0, 0.08, 0).applyQuaternion(turned('mixamorig:Head')))).normalize(); };
  figure.set(0, { clip: 'Nod' });
  const still = new Map(['mixamorig:Head', L('Eye')].map((n) => [n, part(figure, n).getWorldQuaternion(new THREE.Quaternion()).invert()]));
  function turned(name) { return still?.has(name) ? part(figure, name).getWorldQuaternion(new THREE.Quaternion()).multiply(still.get(name)) : new THREE.Quaternion(); }
  const yaw = (name) => { const v = V(0, 0, 1).applyQuaternion(turned(name)); return [Math.atan2(v.x, v.z) * 180 / Math.PI, Math.asin(v.y) * 180 / Math.PI]; };
  figure.set(0, { clip: 'Nod', look: { yaw: 50, pitch: 10 } });
  const [head, eye] = [yaw('mixamorig:Head'), yaw(L('Eye'))];
  near(eye[0], 50, 1, 'eyes'); near(eye[1], 10, 1, 'eyes');
  assert.ok(head[0] > 30 && head[0] < 48, `the head does most of it: ${head[0]}`);
  assert.ok(heads().x > 0.4);
  figure.set(0, { clip: 'Nod', look: { yaw: 50, pitch: 10, much: 0.5 } });
  near(yaw(L('Eye'))[0], 25, 2, 'half of it');
  figure.set(0, { clip: 'Nod', look: { yaw: 170 } });
  assert.ok(yaw('mixamorig:Head')[0] < 80 && yaw(L('Eye'))[0] < 115);
  figure.set(0, { clip: 'Nod', eyes: { yaw: -20 } });
  near(yaw(L('Eye'))[0], -20, 0.5, 'only the eyes'); near(yaw('mixamorig:Head')[0], 0, 0.01, 'not the head');
  // Towards a point in the scene, wherever the figure stands.
  figure.object.position.set(2, 0, 1); figure.object.rotation.y = Math.PI / 2; figure.object.scale.setScalar(0.5);
  const there = figure.toward(6, 0.8, 1);
  near(there.yaw, 0, 0.5, 'straight ahead'); assert.ok(Math.abs(there.pitch) < 5);
  near(figure.toward(2, 0.8, -3).yaw, 90, 0.5, 'to its left');
});

test('its own movements play as they were made, and stay in their place', async () => {
  const figure = await load(robot({ twisted: true, faces: 180, big: 100 }).glb());
  const clip = (name) => figure.info.clips.find((c) => c.name === name);
  near(clip('Walk').pace, clip('Walk away').pace, 1, 'the same steps');
  assert.ok(clip('Walk').pace > 120 && clip('Walk').pace < 230, String(clip('Walk').pace));
  assert.equal(clip('Nod').pace, 0);
  const hips = (t, state) => { figure.set(t, state); return place(figure, 'mixamorig:Hips'); };
  near(hips(0.9, { clip: 'Walk away' }).z, hips(0, { clip: 'Walk away' }).z, 0.1, 'stays');
  near(hips(0.5, { clip: 'Walk away', travel: true }).z - hips(0, { clip: 'Walk away', travel: true }).z, 60, 0.5, 'goes');
  near(hips(1.25, { clip: 'Walk', speed: 2 }).z, hips(0.5, { clip: 'Walk' }).z, 0.01, 'twice as fast');
  // The nod goes 30 degrees forwards at half a second, and with loop: false it stays at the end. It says nothing about the arms, so they hang down and
  // the body breathes a little.
  figure.set(0, { clip: 'Nod' });
  const top = () => V(0, 1, 0).applyQuaternion(part(figure, 'mixamorig:Head').getWorldQuaternion(new THREE.Quaternion()).multiply(usual));
  const usual = part(figure, 'mixamorig:Head').getWorldQuaternion(new THREE.Quaternion()).invert();
  figure.set(0.5, { clip: 'Nod' });
  near(Math.atan2(top().z, top().y) * 180 / Math.PI, 30, 0.6, 'nod');
  assert.ok(place(figure, L('Hand')).y < place(figure, L('Arm')).y - 35, 'the arms hang down');
  figure.set(9, { clip: 'Nod', loop: false });
  near(top().y, 1, 1e-4, 'the end of it');
  // Made with the hips too low: the feet are put back on the floor.
  figure.set(0.5, { clip: 'Crouched' });
  near(place(figure, L('ToeBase')).y, 3, 0.6, 'feet on the floor');
});

test('a body without movements of its own walks, and its feet don’t slide', async () => {
  for (const how of [{ clips: false }, { clips: false, twisted: true, faces: 90, names: 'unreal', big: 100 }, { clips: false, names: 'blender', twisted: true }]) {
    const figure = await load(robot(how).glb());
    const big = how.big ?? 1;
    const [ankle, toe, knee, hip] = { unreal: ['foot_l', 'ball_l', 'calf_l', 'thigh_l'], blender: ['foot.L', 'toe.L', 'shin.L', 'thigh.L'] }[how.names] ?? [L('Foot'), L('ToeBase'), L('Leg'), L('UpLeg')];
    const { seconds, pace } = figure.info.clips.find((c) => c.name === 'Walks');
    assert.ok(pace / big > 0.6 && pace / big < 1.3, `${pace} metres a second`);
    figure.set(0, { bones: {} });
    const lowest = place(figure, toe).y;
    let [slid, onGround, was] = [0, 0, null];
    for (let i = 0; i <= 88; i += 1) {
      const t = (i / 88) * 2 * seconds;
      figure.set(t, { clip: 'Walks' });
      figure.object.position.z = pace * t;
      figure.object.updateMatrixWorld(true);
      const [a, b, k, h] = [ankle, toe, knee, hip].map((n) => place(figure, n));
      assert.ok(b.y > lowest - 0.012 * big && a.y > lowest, `through the floor at ${t}`);
      // The knee is in front of the line from the hip to the ankle.
      const line = a.clone().sub(h);
      assert.ok(k.clone().sub(h).addScaledVector(line, -k.clone().sub(h).dot(line) / line.lengthSq()).z > -0.002 * big, `the knee bends the wrong way at ${t}`);
      const down = b.y < lowest + 0.0003 * big;
      if (down && was) { slid = Math.max(slid, Math.abs(b.z - was.z)); onGround += 1; }
      was = down ? b : null;
    }
    assert.ok(onGround > 30, `${onGround} moments on the ground`);
    assert.ok(slid < 0.006 * big, `the foot slides ${slid}`);
    figure.object.position.set(0, 0, 0);
  }
});

test('it sits, kneels, waves and reaches as somebody does, and goes there from standing', async () => {
  const figure = await load(robot({ clips: false, fingers: true, twisted: true }).glb());
  const see = (t, state, name) => { figure.set(t, state); return place(figure, name); };
  const head = see(0, {}, 'mixamorig:Head').y;
  assert.ok(head > 1.5 && see(0, {}, L('Hand')).y < 1, 'it stands with its arms down');
  near(see(9, { clip: 'Sits' }, L('UpLeg')).y, see(9, { clip: 'Sits' }, L('Leg')).y, 0.03, 'the thighs are level');
  near(see(9, { clip: 'Sits' }, L('Foot')).y, see(0, {}, L('Foot')).y, 0.005, 'the feet stay on the ground');
  near(see(9, { clip: 'Kneels down' }, R('Leg')).y, 0.055, 0.03, 'the knee is on the ground');
  assert.ok(see(9, { clip: 'Kneels down' }, L('Leg')).y > 0.4, 'the other one is not');
  assert.ok(see(0.4, { clip: 'Waves goodbye' }, R('Hand')).y > 1.6 && see(0.4, { clip: 'Waves goodbye' }, L('Hand')).y < 1, 'one hand waves');
  assert.ok(see(0, { clip: 'Reaches forward' }, R('Hand')).z > 0.4);
  // With loop: false it begins as it stood, and nothing jumps.
  for (const clip of ['Sits', 'Sits at a steering wheel', 'Kneels down', 'Reaches forward', 'Waves goodbye']) {
    let was = null;
    for (let t = 0; t <= 3.2; t += 1 / 24) {
      const now = [R('Hand'), 'mixamorig:Head', R('Foot'), L('Leg')].map((n) => see(t, { clip, loop: false }, n));
      if (!was) at(now[1], see(0, {}, 'mixamorig:Head'), 0.01, clip);
      else now.forEach((p, i) => assert.ok(p.distanceTo(was[i]) < 0.13, `${clip} jumps at ${t}: ${p.distanceTo(was[i])}`));
      was = now;
    }
  }
  // Somebody waves while he walks: the legs do as before.
  for (const t of [0.1, 0.6]) {
    const legs = [see(t, { clip: 'Walks' }, L('Foot')), see(t, { clip: 'Walks' }, R('Leg'))];
    const both = { clip: 'Walks', blend: { clip: 'Waves goodbye', much: 1, only: 'top' } };
    at(see(t, both, L('Foot')), legs[0], 1e-6); at(see(t, both, R('Leg')), legs[1], 1e-6);
    assert.ok(see(t, both, R('Hand')).y > 1.5);
  }
  // Turned by hand: with less than 0 an arm goes to the front, and an elbow bends.
  assert.ok(see(0, { bones: { 'left arm': [-90, 0, 0] } }, L('Hand')).z > 0.35);
  const bent = [see(0, { bones: { 'left elbow': [-90, 0, 0] } }, L('Hand')), see(0, {}, L('ForeArm'))];
  assert.ok(bent[0].z - bent[1].z > 0.2 && Math.abs(bent[0].y - bent[1].y) < 0.12);
  // A file with other movements keeps its own names, the app adds its own.
  assert.deepEqual(figure.info.clips.map((c) => c.made), Array(7).fill(true));
});

test('the arms stay out of a round belly, and a waving hand out of a big head', async () => {
  const [slim, round] = [await load(robot({ clips: false }).glb()), await load(robot({ clips: false, twisted: true, belly: 0.3, skull: 0.24 }).glb())];
  const hand = (figure, t, state) => { figure.set(t, state); return place(figure, R('Hand')); };
  assert.ok(Math.abs(hand(slim, 0, {}).x) < 0.31, 'somebody slim lets them hang');
  assert.ok(Math.abs(hand(round, 0, {}).x) > 0.32, `${hand(round, 0, {}).x}`);
  for (const t of [0, 0.3, 0.8]) assert.ok(Math.abs(hand(round, t, { clip: 'Walks' }).x) > 0.31, `walks at ${t}`);
  for (const t of [0, 0.2, 0.4, 0.6]) assert.ok(Math.abs(hand(round, t, { clip: 'Waves goodbye' }).x) > 0.25, `waves at ${t}`);
});

test('a skeleton under a part that is turned and small, as many programs save it', async () => {
  // Lying on its back and counted in centimetres, with one part above it that puts both right.
  const file = robot({ clips: false, big: 100, twisted: true }).glb((json) => {
    const quarter = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2);
    const hips = json.nodes[json.skins[0].joints[0]];
    hips.translation = V(...hips.translation).applyQuaternion(quarter).toArray();
    hips.rotation = quarter.clone().multiply(new THREE.Quaternion(...hips.rotation)).toArray();
    json.nodes.push({ name: 'Armature', rotation: quarter.clone().invert().toArray(), scale: [0.01, 0.01, 0.01], children: [json.skins[0].joints[0]] });
    json.scenes[0].nodes[0] = json.nodes.length - 1;
  });
  const [figure, plain] = [await load(file), await load(robot({ clips: false }).glb())];
  near(figure.size.y, 1.82, 0.001, 'height'); near(readFigure(file).size.y, 1.82, 0.001, 'height on the server');
  assert.equal(figure.info.metres, 1);
  for (const [t, state] of [[0, {}], [0.4, { clip: 'Walks' }], [1, { clip: 'Sits' }], [0, { reach: { left: { to: [0.1, 1.4, 0.3] } }, look: { yaw: 30 } }]]) {
    figure.set(t, state); plain.set(t, state);
    for (const name of [L('Hand'), R('Foot'), 'mixamorig:Head', L('Eye')]) at(place(figure, name), place(plain, name), 0.004, `${name} ${JSON.stringify(state)}`);
  }
  const thing = new THREE.Object3D();
  figure.hold(thing, 'left', { hangs: true }); figure.set(0, {});
  near(thing.getWorldScale(V()).x, 1, 1e-6, 'what it holds keeps its size');
});

test('a hand comes to a point, closes, and holds a thing', async () => {
  for (const how of [{ fingers: true }, { fingers: true, twisted: true, faces: 180, big: 100, names: 'blender' }, { names: 'unreal', twisted: true }]) {
    const figure = await load(robot({ clips: false, ...how }).glb());
    const big = how.big ?? 1;
    const thing = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    let gone = 0;
    thing.geometry.addEventListener('dispose', () => { gone += 1; });
    const leave = figure.hold(thing, 'right');
    const palm = () => thing.getWorldPosition(V());
    const goal = V(-0.05, 1.3, 0.42).multiplyScalar(big);
    figure.set(0, { reach: { right: { to: goal.toArray() } } });
    at(palm(), goal, 0.001 * big, 'the palm');
    figure.set(0, {}); const before = palm();
    figure.set(0, { reach: { right: { to: goal.toArray(), much: 0.5 } } });
    at(palm(), before.clone().lerp(goal, 0.5), 0.001 * big, 'half of the way');
    // Too far away: the arm is stretched out towards it, and no longer than it is.
    figure.set(0, { reach: { right: { to: [0, 1.4 * big, 9 * big] } } });
    assert.ok(palm().z > 0.5 * big && palm().z < (figure.info.arm + 0.1 * big), `${palm().z} of ${figure.info.arm}`);
    // The thing is as large as it was, turns with the hand, and hangs upright when it should.
    near(thing.getWorldScale(V()).y, 1, 1e-6, 'size');
    figure.hold(thing, 'right', { hangs: true });
    for (const state of [{}, { clip: 'Walks' }, { clip: 'Reaches forward' }]) { figure.set(0.4, state); near(V(0, 1, 0).applyQuaternion(thing.getWorldQuaternion(new THREE.Quaternion())).y, 1, 1e-6, 'upright'); }
    // Seen from the figure, wherever it stands.
    figure.object.position.set(1, 0, 2); figure.object.rotation.y = 1; figure.object.updateMatrixWorld(true);
    const spot = figure.object.localToWorld(goal.clone());
    at(V(...figure.here(...spot.toArray())), goal, 1e-4 * big);
    if (how.fingers) {
      const tip = how.names === 'blender' ? 'f_middle.03.R' : R('HandMiddle3');
      const away = (grip) => { figure.set(0, { grip }); return place(figure, tip).distanceTo(palm()) / big; };
      assert.ok(away(1) < away(0) - 0.02, `${away(0)} open, ${away(1)} closed`);
      near(away({ left: 1 }), away(undefined), 1e-9, 'only the other hand');
    }
    figure.dispose();
    assert.equal(gone, 0, 'what it held is not thrown away');
    leave();
    assert.equal(thing.parent, null);
  }
});

test('what somebody is given they take with their own hand, and have it there in the next scene too', async () => {
  const file = (id, name, type, more) => ({ id, name, kind: 'model', original: [{ file: `${id}.glb` }], width: 100, height: 200, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, from: { id: `p-${id}`, name, type }, ...more });
  const kit = { moss: file('moss', 'Moss', 'character', { figure: readFigure(robot().glb()) }), can: file('can', 'Red can', 'prop', { figure: readFigure(can().glb()) }), flat: file('flat', 'Paper can', 'prop', { kind: 'picture', width: 400, height: 420, original: [{ file: 'flat.png' }] }) };
  const figure = await load(robot().glb());
  for (const [asset, tall, facing] of [['can', 1.7, 0], ['can', 1.7, -25], ['flat', 1.7, 20], ['flat', 1, 0]]) {
    const scene = cleanScene({ ...blankScene(), view: { horizon: 0.44, eye: 1.6, fov: 55 }, camera: { kind: 'you' }, things: [{ id: 'a', asset, name: 'Can', tall: 0.36, keys: [{ t: 0, side: 0.35, far: 2 }] }, { id: 'b', asset: 'moss', name: 'Moss', tall, keys: [{ t: 0, side: -0.2, far: 4 }], look: { facing } }], you: { does: [{ id: 'a1', what: 'take', thing: 'a' }, { id: 'a2', what: 'give', thing: 'a', to: 'b', then: 'stays' }] } });
    scene.seconds = planOf({ id: 'x', kit }, scene).you.seconds;
    const plan = planOf({ id: 'x', kit }, scene);
    const [hold] = plan.you.holds;
    const { at: opens } = hold.acts.at(-1);
    const { hand } = hold.then.by;
    const palm = (p, t) => { const moss = p.things.find((x) => x.id === 'b'); standing(figure, moss, whereOf(p, moss, t), t, p, eyesOf(p, t)); return figure.palm(hand); };
    const said = `${asset}, ${tall} m tall, turned by ${facing}`;
    // In the moment in which the viewer lets go, that hand is at the handle too, a little on its own side.
    at(palm(plan, opens), V(...hold.acts.at(-2).to), 0.07, `${said}: the palm`);
    let before = null;
    for (let t = opens - 1.2; t < plan.seconds; t += 1 / 24) { const now = palm(plan, t); assert.ok(!before || now.distanceTo(before) < 0.09, `${said}: nothing jumps at ${t}`); before = now; }
    // Afterwards it is at its side, there where the numbers say. A flat one is in front of the leg, which would cut through it otherwise.
    const [end, w] = [palm(plan, plan.seconds), whereOf(plan, plan.things[0], plan.seconds)];
    at(end, V(w.side + hold.grip.side, w.above + hold.grip.above, -w.far), 0.12, `${said}: at its side`);
    const knee = place(figure, (hand === 'left' ? L : R)('Leg'));
    if (asset === 'flat') assert.ok(figure.here(...end.toArray())[2] > figure.here(...knee.toArray())[2] + 0.05, `${said}: before the leg`);
    // The next scene begins with it in the same hand.
    const next = planOf({ id: 'x', kit }, onwardFrom({ id: 'x', kit }, scene));
    assert.deepEqual(next.things[0].by, { who: 'b', hand });
    at(palm(next, 0), end, 0.08, `${said}: in the next scene`);
  }
  figure.dispose();
});

test('what the viewer pours out of is tipped around the hand that has it', async () => {
  const kit = { can: { id: 'can', name: 'Red can', kind: 'model', original: [{ file: 'can.glb' }], width: 100, height: 100, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, from: { id: 'p', name: 'Red can', type: 'prop' }, figure: readFigure(can().glb()) } };
  const figure = await load(can().glb());
  const plan = planOf({ id: 'x', kit }, cleanScene({ ...blankScene(), things: [{ id: 'a', asset: 'can', tall: 0.4, keys: [{ t: 0, side: 0.3, far: 2 }] }] }));
  const grip = V(0.34, 0.95, -1.9);
  const put = (more) => { standing(figure, plan.things[0], { side: 0.3, above: 0.58, far: 1.9, tall: 0.4, facing: 90, grip, ...more }, 0, plan, eyesOf(plan, 0)); return figure.object; };
  const handle = put({}).worldToLocal(grip.clone());
  const up = (o) => V(0, 1, 0).transformDirection(o.matrixWorld);
  at(up(put({})), V(0, 1, 0), 1e-6);
  for (const by of [58, -58]) {
    // Whoever looks ahead sees it go down on their right, or on their left. What the hand holds stays in the hand.
    const o = put({ tipped: { by: (by * Math.PI) / 180, axis: V(0, 0, 1) } });
    at(up(o), V(Math.sin((by * Math.PI) / 180), Math.cos((by * Math.PI) / 180), 0), 1e-6, `${by}`);
    at(o.localToWorld(handle.clone()), grip, 1e-6, 'the handle');
  }
  figure.dispose();
});

test('a lid opens in the hand of the viewer, one part of it after the other, and is shut again when nobody pours', async () => {
  const file = can().glb((json) => { json.nodes[4].name = 'lid'; json.nodes[1].name = 'lever'; });
  const figure = await load(file);
  const opens = { lever: [0, 0, -180], lid: [0, 0, 100] };
  const plan = { things: [{ id: 'a', asset: 'can', keys: [{ t: 0, side: 0.3, far: 2 }] }], assets: { can: { pours: { spout: [0.13, 0.4, 0], opens } } }, view: { horizon: 0.44, eye: 1.62, fov: 70 }, camera: { kind: 'still' } };
  const turned = (t, held = 'right') => {
    standing(figure, plan.things[0], { side: 0.3, above: 0.58, far: 1.9, tall: 0.47, facing: 0, held, hold: { lids: [{ at: 1, over: 0.6, opens: 1 }, { at: 4, over: 0.4, opens: 0 }] } }, t, plan, { x: 0, y: 0, z: 0 });
    return ['lever', 'lid'].map((name) => { const right = V(1, 0, 0).transformDirection(part(figure, name).matrixWorld); return Math.round((Math.atan2(right.y, right.x) * 180) / Math.PI); });
  };
  assert.deepEqual([turned(0.9), turned(5)], [[0, 0], [0, 0]]);
  const [lever, lid] = turned(2);
  assert.deepEqual([Math.abs(lever), lid], [180, 100]);
  // The lever first, or it would go through the lid.
  const [first, then] = turned(1.24);
  assert.ok(Math.abs(first) > 40 && then < 10, `${first} and ${then}`);
  assert.deepEqual(turned(2, null), [0, 0], 'nobody has it in the hand');
  figure.dispose();
});

test('a face blinks, opens its mouth and feels something, with what the file has for it', async () => {
  const figure = await load(robot().glb());
  figure.set(0, { blink: 1 });
  assert.deepEqual([shape(figure, 'eyeBlinkLeft'), shape(figure, 'eyeBlinkRight')], [1, 1]);
  figure.set(0, { feeling: { sad: 1 }, mouth: 0.5, expression: { mouthSmileLeft: 0.2 } });
  assert.ok(shape(figure, 'mouthFrownLeft') > 0.5 && shape(figure, 'browInnerUp') > 0.5 && shape(figure, 'eyeBlinkLeft') === 0);
  near(shape(figure, 'jawOpen'), 0.5, 1e-9); near(shape(figure, 'mouthSmileLeft'), 0.2, 1e-9);
  // Without shapes the jaw does it.
  const plain = await load(robot({ face: false, twisted: true }).glb());
  assert.deepEqual([plain.info.can.mouth, plain.info.can.blink, plain.info.can.feelings], [true, false, false]);
  const jaw = () => part(plain, 'mixamorig:Jaw').getWorldQuaternion(new THREE.Quaternion());
  plain.set(0, {}); const shut = jaw();
  plain.set(0, { mouth: 1, blink: 1, feeling: { happy: 1 } });
  near(jaw().angleTo(shut) * 180 / Math.PI, 16, 0.1, 'jaw');
  // Small signs of life: he blinks now and then, and never for long.
  let [shuts, longest, now] = [0, 0, 0];
  for (let i = 0; i < 60 * 48; i += 1) { const { blink } = alive(i / 48, { seed: 3 }); if (blink > 0.5) { if (!now) shuts += 1; now += 1; longest = Math.max(longest, now); } else now = 0; }
  assert.ok(shuts >= 16 && shuts <= 28 && longest <= 9, `${shuts} times in a minute, ${longest} pictures long`);
  assert.deepEqual(alive(7.3, { seed: 2 }), alive(7.3, { seed: 2 }));
  assert.notDeepEqual(alive(7.3, { seed: 2 }).look, alive(7.3, { seed: 4 }).look);
});

test('the wheels of a vehicle turn as far as it goes', async () => {
  const figure = await load(cart().glb());
  assert.deepEqual(figure.info.wheels, ['Wheel_FL', 'Wheel_FR', 'Wheel_BL', 'Wheel_BR']);
  assert.ok(place(figure, 'Wheel_FL').z > 0.5 && place(figure, 'Wheel_FL').x > 0.3, 'its front is ahead');
  const wheel = () => part(figure, 'Wheel_FL').getWorldQuaternion(new THREE.Quaternion());
  figure.set(0, {}); const still = wheel();
  figure.set(0, { roll: (Math.PI * 2 * 0.3) / 4 });
  // A quarter of a turn: what was on top is in front now.
  at(V(0, 1, 0).applyQuaternion(wheel().multiply(still.clone().invert())), V(0, 0, 1), 0.001);
  figure.set(0, { roll: Math.PI * 2 * 0.3 });
  assert.ok(wheel().angleTo(still) < 0.001);
  assert.equal(figure.hold(new THREE.Object3D()), null);
});
