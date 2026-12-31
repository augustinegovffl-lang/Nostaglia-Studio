// One scene of somebody's own files in three ways: moved exactly as it says, filmed by the video AI, and both together. How the scene is told in
// words, how it becomes clips, and the AI Lab that lays the three next to each other. Everybody in it is made of boxes that a test draws itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fakeComfy, fakeTools } from './fake-ai.js';
import { robot } from './figure-shapes.js';
import { sandbox, sayYes } from './helpers.js';

const dir = sandbox();
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
Object.assign(process.env, { NOSTALGIA_SCENES: '180x320x12x1', NOSTALGIA_PILOT_MS: '20', NOSTALGIA_PILOT_MINUTE_MS: '10' });
const tools = fakeTools(dir, '{}');
tools.setEyes(Array(8).fill({ living: [{ who: 'robot', looks: 'red shirt', where: 'middle', size: 'large' }], things: ['yes'] }));
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { cutIn, letTheAi, shorten } = await import('../src/animate/convert.js');
const { whyNotByAi } = await import('../src/animate/index.js');
const { throughOwnEyes, whoIsIn } = await import('../src/animate/knows.js');
const { inWords } = await import('../src/animate/words.js');
const { all, one } = await import('../src/autopilot/db.js');
const { quiet } = await import('../src/autopilot/engine.js');
const { pretend } = await import('../src/autopilot/guard.js');
const { sceneClipPrompt, sceneWriterPrompt } = await import('../src/direct.js');
const { expectedIn, knownOf } = await import('../src/expected.js');
const { unmeasured } = await import('../src/eyes.js');
const { narratorPython } = await import('../src/local.js');
const { describeInspection, inspectionOf } = await import('../src/inspect/index.js');
const { describeExperiment, startExperiment, variablesFor } = await import('../src/lab/index.js');
const { applyChange, choicesFor, differences } = await import('../src/lab/variables.js');
const { isStill } = await import('../src/media.js');
const { runFor } = await import('../src/runs.js');
const { getProject, saveProject } = await import('../src/storage.js');
const { viewKey } = await import('../public/composite/nearer.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { probe } = await import('../src/film.js');
const { checkPlan } = await import('../public/composite/check.js');
const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
const { readDirection } = await import('../public/scene-words.js');
pretend({ free: 500 * 2 ** 30, plugged: true, pressure: 'normal' });
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); server.closeAllConnections(); comfy.close(); });
async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: body instanceof Uint8Array ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const over = async (job) => { for (;;) { const j = one('SELECT * FROM jobs WHERE id = ?', job); if (['done', 'failed', 'stopped', 'paused', 'asking'].includes(j.state)) { await quiet(); return j; } await new Promise((r) => { setTimeout(r, 20); }); } };

// Everybody who plays, before the first test, because the server is closed after the last one that is known by then.
async function bring(files, more) {
  const { body: { id } } = await call('POST', '/api/library/trays', {});
  for (const file of files) assert.equal((await call('POST', `/api/library/trays/${id}?name=${encodeURIComponent(path.basename(file))}`, fs.readFileSync(file), 'application/octet-stream')).status, 201);
  const { status, body } = await call('PUT', `/api/library/trays/${id}`, more);
  assert.ok(status < 300 && !body.problems.length, JSON.stringify(body).slice(0, 300));
  return body.added[0];
}
function painted(name, w, h, point) {
  const pixels = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) pixels.set(point(x, y), (y * w + x) * 4);
  const file = path.join(dir, name);
  assert.equal(spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', file], { input: pixels }).status, 0);
  return file;
}
fs.writeFileSync(path.join(dir, 'moss.glb'), robot().glb());
const hill = await bring([painted('hill.png', 540, 960, (_, y) => (y < 432 ? [110, 150, 210, 255] : [70, 110, 60, 255]))], { type: 'place', name: 'Hill' });
const moss = await bring([path.join(dir, 'moss.glb')], { type: 'character', name: 'Moss' });
const post = await bring([painted('post.png', 120, 240, (x, y) => (x >= 40 && x < 80 && y >= 20 && y < 220 ? [200, 60, 60, 255] : [0, 0, 0, 0]))], { type: 'prop', name: 'Post' });

// ---------- In words ----------
const KIT = {
  moss: { from: { id: 'p-moss', name: 'Moss', type: 'character' }, figure: { clips: [{ name: 'Armature|Wave_01', label: 'Wave 01' }], moves: ['Stands', 'Walks', 'Sits'] } },
  elias: { from: { id: 'p-elias', name: 'Elias', type: 'character' } },
  betsy: { from: { id: 'p-betsy', name: 'Betsy', type: 'vehicle' } },
  lamp: { from: { id: 'p-lamp', name: 'Oil lamp', type: 'prop' } },
  wren: { from: { id: 'p-wren', name: 'Wren', type: 'character' }, eyes: [{ x: 0.4 }, { x: 0.6 }] },
};
const at = (t, side, far) => ({ t, side, far });
const scene = (things, more = {}) => cleanScene({ seconds: 8, camera: { kind: 'breath' }, ...more, things: things.map((t, i) => ({ id: `t${i}`, tall: 1.6, ...t })) });
const told = (things, { from, to, described, place, ...more } = {}) => inWords({ kit: KIT }, scene(things, more), { from, to, described, place });

test('a scene of own files is told in words, and only what is known about it', () => {
  const walks = { asset: 'moss', keys: [at(0, 0, 6), at(3, 0, 3)], acts: { clip: 'Stands', walk: 'Walks', watch: true, then: [{ t: 3.2, clip: 'Armature|Wave_01', feeling: { happy: 0.8 } }] } };
  const [one, two] = [[0, 4], [4, 8]].map(([from, to]) => told([walks, { asset: 'betsy', tall: 1.7, keys: [at(0, -3, 9), at(6, 3, 9)], rolls: 1 }, { asset: 'lamp', tall: 0.4, keys: [at(0, 0.8, 3.4)] }], { from, to, place: 'an old bus stop at night.', described: { 'p-betsy': 'An old blue van with a dent in the door, 1980s' }, camera: { kind: 'walk', go: 1.5 } }));
  // The names of the library stand in what the picture shows, so that everybody is looked for in it.
  assert.equal(one.visual, 'Moss stands in front of me, about 6 metres away. Oil lamp is on the right, about 3 metres away. The place: an old bus stop at night.');
  assert.deepEqual(one.late, ['Betsy'], 'she only drives into the picture later');
  // The video model doesn't know any names.
  assert.equal(one.motion, 'The character walks towards the camera, stops and then waves with one hand. The old blue van drives from the left to the right.');
  assert.deepEqual([one.direct.who, one.direct.body, one.direct.camera, one.direct.eyes, one.direct.face, one.direct.then, one.direct.at], ['p-moss', 'told', 'walk', 'me', 'same', 'happy', 3.2]);
  assert.deepEqual([two.direct.body, two.direct.face, two.direct.then], ['wave', 'happy', 'happy'], 'what the scene editor has words of its own for');
  assert.match(two.motion, /^The old blue van drives from the left to the right and out of the picture\.$/);
  const says = sceneClipPrompt({ narration: '', durationSec: 4, ...one }, {});
  assert.match(says, /The character has the same look on the face as in the first picture|At first, the character has the same look on the face as in the first picture\./);
  assert.doesNotMatch(says, /Moss|Betsy|stands in place|undefined|hardly moves/, 'nobody stands still and walks at the same time');
  // One flat picture: nobody knows what its face shows or where it looks, so that stays as it is.
  const flat = told([{ asset: 'elias', keys: [at(0, -1, 4), at(3, 1, 4)] }], { to: 4 });
  assert.deepEqual([flat.motion, flat.direct.eyes, flat.direct.face, flat.direct.then], ['The character walks from the left to the right and then stops.', 'same', 'same', 'same']);
  assert.match(sceneClipPrompt({ narration: '', durationSec: 4, ...flat }, {}), /The character has the same look on the face as in the first picture, and keeps looking the same way as in the first picture\. The acting is clear/);
  // Unless somebody has marked its eyes. Then it is known when it notices the viewer, as with a 3D figure.
  const looks = { blinks: true, keys: [{ t: 0, x: 0.8, y: 0.15 }, { t: 3.4, x: 0, y: 0 }] };
  const eyes = (thing, more) => told([{ keys: [at(0, 0, 4)], ...thing }], { to: 5, ...more }).direct.eyes;
  assert.deepEqual([eyes({ asset: 'wren', eyes: looks }), eyes({ asset: 'wren', eyes: looks }, { from: 4, to: 8 }), eyes({ asset: 'wren', eyes: { blinks: true } }), eyes({ asset: 'elias', eyes: looks })], ['notices', 'me', 'same', 'same']);
  assert.deepEqual([eyes({ asset: 'moss', look: { facing: 60 }, acts: { clip: 'Stands', then: [{ t: 3.4, clip: 'Stands', watch: true }] } }), eyes({ asset: 'moss', look: { facing: 60 }, acts: { clip: 'Stands', watch: true, then: [{ t: 1, clip: 'Sits' }] } }, { from: 2 })], ['notices', 'same']);
  assert.match(sceneClipPrompt({ narration: '', durationSec: 5, ...told([{ asset: 'wren', keys: [at(0, 0, 4)], eyes: looks }], { to: 5 }) }, {}), /looks to the side first, then notices the camera and looks straight into it/);
  assert.match(told([{ asset: 'moss', keys: [at(0, -0.4, 3)] }, { asset: 'wren', tall: 1.4, keys: [at(0, 0.8, 5)], eyes: looks }], { to: 5 }).motion, /^The second character looks straight into the camera\.$/);
  // One simple thing each time.
  const body = (keys, more = {}) => told([{ asset: 'moss', keys, acts: { clip: 'Stands', walk: 'Walks', ...more } }], { to: 4 }).direct.body;
  assert.deepEqual([body([at(0, 0, 4)]), body([at(0, 0, 6), at(4, 0, 3)]), body([at(0, 0, 3), at(4, 0, 6)]), body([at(0, 0, 12), at(3, 0, 3)]), body([at(0, 0, 4)], { clip: 'Sits' })], ['still', 'closer', 'leaves', 'runs', 'told']);
  assert.equal(told([{ asset: 'moss', keys: [at(0, 0, 4)], acts: { clip: 'Sits' } }]).motion, 'The character sits there and breathes.');
  // Two of them, a thing that nobody has described, and nobody at all.
  assert.match(told([{ asset: 'moss', keys: [at(0, -0.4, 3)] }, { asset: 'elias', keys: [at(0, 0.8, 5)] }]).motion, /^The second character stays where it is and breathes\.$/);
  assert.equal(told([{ asset: 'betsy', keys: [at(0, -1, 9), at(6, 1, 9)], rolls: 1 }]).motion, 'The vehicle drives from the left to the right and then stops.');
  assert.equal(told([{ asset: 'betsy', keys: [at(0, 0, 9)] }]).direct.who, 'nobody');
  assert.equal(told([{ asset: 'moss', keys: [at(0, -9, 4), at(3, 0, 4)] }]).visual, 'Nobody is in the picture yet.');
  // What the viewer does.
  const camera = (c) => told([{ asset: 'moss', keys: [at(0, 0, 6)] }], { to: 4, seconds: 4, camera: c }).direct.camera;
  assert.deepEqual([{ kind: 'still' }, { kind: 'breath' }, { kind: 'walk', go: 2 }, { kind: 'walk', go: -2 }, { kind: 'push', go: 1 }, { kind: 'turn' }, { kind: 'own', keys: [{ t: 0, y: 0 }, { t: 3, y: -0.7 }] }].map(camera), ['stand', 'stand', 'walk', 'back', 'lean', 'over', 'kneel']);
});

// A viewer with hands and legs, see public/composite/you.js. The scene is as long as what they do. Everybody in it is a cut-out picture of that size.
const cut = (id, name, type, width, height, more) => ({ id, kind: 'picture', name, width, height, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, original: [{ file: `${id}.png` }], from: { id: `p-${id}`, name, type }, ...more });
const YOURS = { can: cut('can', 'Petrol can', 'prop', 400, 520), betsy: cut('betsy', 'Betsy', 'vehicle', 900, 450), wren: cut('wren', 'Wren', 'character', 300, 900, { eyes: [{ x: 0.4, y: 0.1 }, { x: 0.6, y: 0.1 }] }) };
const does = (list, things, more = {}) => {
  const s = scene(things, { view: { horizon: 0.44, eye: 1.62, fov: 70 }, camera: { kind: 'you' }, you: { does: list.map((a, i) => ({ id: `a${i + 1}`, ...a })) }, ...more });
  return { ...s, seconds: more.seconds ?? Math.ceil(planOf({ id: '', kit: YOURS }, s).you.seconds * 10) / 10 };
};
const CAN = { asset: 'can', tall: 0.36, keys: [at(0, 0.6, 2.4)] };
const BRINGS = [CAN, { asset: 'betsy', tall: 1.6, keys: [at(0, -0.8, 5)] }, { asset: 'wren', keys: [at(0, 1, 4)] }];

test('what the hands of the viewer do is told as well, and each clip goes on where the one before ended', () => {
  const words = (s, from, to) => inWords({ kit: YOURS }, s, { from, to, described: { 'p-can': 'A red petrol can', 'p-betsy': 'An old blue van with a dent' } });
  const parts = (s) => cutIn(s.seconds).map(({ from, to }) => words(s, from, to));
  const car = parts(does([{ what: 'take', thing: 't0' }, { what: 'give', thing: 't0', to: 't1' }, { what: 'back' }, { what: 'drives', thing: 't1' }], BRINGS));
  const all = car.map((c) => c.motion).join(' ');
  // One after the other, and each of them once, also where one clip ends in the middle of it.
  const order = ['The viewer walks up to the red petrol can.', 'The viewer\'s right hand reaches down to the red petrol can, closes around it and lifts it up.', 'The viewer walks up to the old blue van.', 'puts the red petrol can into the old blue van, and then the hand is empty.', 'The viewer takes a slow step back.', 'The old blue van drives from the left to the right and out of the picture.'];
  const found = order.map((text) => all.indexOf(text));
  assert.ok(found.every((n, i) => n >= 0 && (!i || n > found[i - 1])), `${found} in ${all}`);
  assert.equal(all.match(/lifts it up/g).length, 1);
  assert.equal(all.match(/hand is empty/g).length, 1);
  assert.doesNotMatch(all, /Betsy|Wren|undefined|null/, 'the video model knows no names');
  assert.deepEqual([car[0].direct.camera, car.at(-1).motion.includes('drives')], ['walk', true]);
  assert.match(car[0].visual, /Petrol can is on the right, about 2 metres away\./);
  assert.ok(car.some((c) => /Petrol can is in my right hand/.test(c.visual)), 'a clip can begin with it in the hand');
  // Somebody gets it, and it stays with them. A spot on the ground has no name.
  const wren = parts(does([{ what: 'wave', to: 't2' }, { what: 'give', thing: 't0', to: 't2', then: 'stays' }, { what: 'looks', thing: 't2' }, { what: 'walk', to: { side: -1, far: 4 } }], BRINGS)).map((c) => c.motion).join(' ');
  assert.match(wren, /^The viewer's right hand waves at the character at the edge of the picture\..*holds the red petrol can out to the character, who takes it with one hand and keeps it there\..*The viewer walks a few steps forward\./);
  // In the scene after that they still have it, and the viewer can take it back.
  const gave = does([{ what: 'take', thing: 't0' }, { what: 'give', thing: 't0', to: 't2', then: 'stays' }], BRINGS);
  const on = { ...onwardFrom({ id: '', kit: YOURS }, gave), seconds: 4 };
  assert.deepEqual([/Petrol can is in the hand of Wren\./.test(words(on, 0, 4).visual), words(on, 0, 4).motion], [true, 'The character holds the red petrol can in one hand the whole time.']);
  assert.match(words({ ...on, you: { ...on.you, does: [{ id: 'a1', what: 'take', thing: 't0' }] } }, 0, 4).motion, /The viewer's right hand takes the red petrol can out of the hand of the character\.$/);
  // A car is filled up out of it, and it stays in the hand. In a clip that ends in the middle of that nothing runs yet.
  const fills = parts(does([{ what: 'take', thing: 't0' }, { what: 'pour', thing: 't0', to: 't1' }, { what: 'starts', thing: 't1' }, { what: 'back' }], BRINGS)).map((c) => c.motion).join(' ');
  assert.match(fills, /The viewer's right hand lifts the red petrol can up to the old blue van, tips it so that it runs in, and lowers it again, still in the hand\..*The engine of the old blue van starts\..*The viewer takes a slow step back\./);
  assert.doesNotMatch(fills, /hand is empty/);
  const there = does([], BRINGS, { seconds: 5, you: { does: [{ id: 'a1', what: 'pour', thing: 't0', to: 't1' }], has: { right: 't0' }, start: { side: -0.8, far: 4.2, turn: 0 } } });
  assert.deepEqual([[0, 5], [0, 1.6]].map(([from, to]) => words(there, from, to).motion), ['The viewer\'s right hand lifts the red petrol can up to the old blue van, tips it so that it runs in, and lowers it again, still in the hand.', 'The viewer\'s right hand lifts the red petrol can up to the old blue van.']);
  // A car has no hand for it.
  assert.match(parts(does([{ what: 'give', thing: 't0', to: 't1', then: 'stays' }], BRINGS)).map((c) => c.motion).join(' '), /puts the red petrol can down right at the old blue van and lets go of it\./);
  // Without anything to do it is a viewer who stands there, and one who only holds something holds it.
  assert.deepEqual([words(does([], [CAN], { seconds: 4 }), 0, 4)].map((w) => [w.motion, w.direct.camera]), [['', 'stand']]);
  assert.equal(words(does([], [CAN], { seconds: 4, you: { does: [], has: { left: 't0' } } }), 0, 4).motion, 'The viewer\'s left hand holds the red petrol can the whole time.');
});

test('getting out of the own car is told by the hand and the door, and a clip that shows a part of it says only that part', () => {
  const words = (s, from, to) => { const { visual, motion, direct } = inWords({ kit: YOURS }, s, { from, to }); return [visual.split('.')[0], motion, direct.camera]; };
  const sits = (side, list, more = {}) => does([], [{ asset: 'wren', keys: [at(0, 0.3, 4)] }], { seconds: 9, you: { wait: 0.7, car: { side, ...more }, does: list.map((a, i) => ({ id: `a${i}`, ...a })) } });
  const out = [{ what: 'out', seconds: 3.7 }];
  const [INSIDE, OPEN, DOOR] = ['I sit in my car and look out of its open side window', 'I am getting out of my car, and its door is open', (hand) => `The viewer's ${hand} hand pulls the handle of the car door and pushes the door open.`];
  assert.deepEqual(words(sits('right', out), 0, 5), [INSIDE, `${DOOR('right')} Then the viewer gets out of the car and stands up.`, 'out']);
  assert.deepEqual(words(sits('left', out), 0, 5), [INSIDE, `${DOOR('left')} Then the viewer gets out of the car and stands up.`, 'out']);
  assert.deepEqual(words(sits('right', out), 0, 0.6), [INSIDE, '', 'seat']);
  assert.deepEqual(words(sits('right', out), 0, 1.5).slice(0, 2), [INSIDE, 'The viewer\'s right hand reaches for the handle of the car door.']);
  assert.deepEqual(words(sits('right', out), 0, 2.6), [INSIDE, `${DOOR('right')} Then the viewer begins to get out of the car.`, 'out']);
  assert.deepEqual(words(sits('right', out), 2.6, 5), [OPEN, 'The viewer gets out of the car and stands up.', 'out']);
  assert.deepEqual(words(sits('right', out), 5, 9), ['Wren stands in front of me, about 3 metres away', '', 'stand'], 'and then it is over');
  // Whoever walks on after that gets out by themselves, also when nobody said so. Whoever has already left it only walks.
  const [first, then] = cutIn(9).map(({ from, to }) => words(sits('right', [{ what: 'walk', to: 't0' }]), from, to));
  assert.deepEqual([first[0], first[2]], [INSIDE, 'out']);
  assert.match(`${first[1]} ${then[1]}`, /pushes the door open\. Then the viewer (gets|begins to get) out of the car.*The viewer walks up to the character\./);
  assert.doesNotMatch(words(sits('right', [{ what: 'walk', to: 't0' }], { out: true }), 0, 4).join(' '), /car/);
});

test('for every part of a clip the app knows who can be seen in it', () => {
  const seen = (things, { from, to, ...more } = {}) => whoIsIn({ kit: YOURS }, scene(things, { view: { horizon: 0.44, eye: 1.62, fov: 70 }, seconds: 5, ...more }), { from, to }).map((w) => `${w.name} ${w.seen}`);
  const stays = { asset: 'wren', keys: [at(0, 0, 4)] };
  assert.deepEqual(seen([stays, { asset: 'can', tall: 0.36, keys: [at(0, 0.9, 2.6)] }]), ['Wren 22222222222', 'Petrol can 22222222222']);
  // Whoever comes, goes, is far away, too close, or was never there.
  const [comes] = seen([{ asset: 'wren', keys: [at(0, -6, 4), at(5, 0, 4)] }]);
  assert.match(comes, /^Wren 0+1*2+$/);
  const [part] = seen([{ asset: 'wren', keys: [at(0, -6, 4), at(5, 0, 4)] }], { from: 4, to: 5 });
  assert.equal(part, 'Wren 22222222222', 'only the seconds that this clip shows');
  assert.match(seen([{ asset: 'wren', keys: [at(0, 0, 4), at(4, 5, 4)] }])[0], /^Wren 2+1*0+$/);
  assert.match(seen([{ asset: 'wren', keys: [at(0, 0, 30)] }])[0], /^Wren 1{11}$/, 'so small that nobody can say for sure');
  assert.match(seen([{ asset: 'wren', keys: [at(0, 0, 0.7)] }])[0], /^Wren 1{11}$/, 'only a part of them is in the picture');
  assert.match(seen([{ ...stays, from: 2.5 }])[0], /^Wren 0{4,5}1?2+$/);
  assert.deepEqual(seen([{ asset: 'wren', keys: [at(0, 9, 4)] }]), []);
  // Somebody stands right in front of somebody else, and a van hides both.
  const two = [stays, { asset: 'wren', tall: 1.7, keys: [at(0, 0.05, 2.5)] }];
  assert.deepEqual(seen(two), ['Wren 11111111111', 'Wren 22222222222']);
  assert.deepEqual(seen([stays, { asset: 'betsy', tall: 1.8, keys: [at(0, 0, 3)] }])[0], 'Wren 11111111111');
  assert.deepEqual(seen([stays], { front: [{ asset: 'x', box: [0, 0.5, 1, 0.5], y: 0.9, file: 'fence.png' }] }).length, 1);
  // A bush that stands at the place hides whoever is behind it, and nobody before it.
  const hill = scene([stays, { asset: 'wren', tall: 1.7, keys: [at(0, 0.5, 2.2)] }], { background: { asset: 'hill' }, view: { horizon: 0.44, eye: 1.62, fov: 70 }, seconds: 5 });
  const grown = (more) => whoIsIn({ kit: { ...YOURS, hill: { ...cut('hill', 'Hill', 'place', 900, 1600), stands: [{ file: 'bush.webp', side: 0, far: 3, low: 0, wide: 2, tall: 2, of: viewKey(hill), ...more }] } } }, hill).map((w) => w.seen);
  assert.deepEqual([grown(), grown({ side: 3 }), grown({ of: 'another view' })], [['11111111111', '22222222222'], ['22222222222', '22222222222'], ['22222222222', '22222222222']]);
  // The hand takes the can away, and what the viewer does with it is in there as well.
  const gives = does([{ what: 'take', thing: 't0' }, { what: 'give', thing: 't0', to: 't2' }], BRINGS);
  const mine = Object.fromEntries(whoIsIn({ kit: YOURS }, gives).map((w) => [w.name, w.seen]));
  assert.match(mine['Petrol can'], /^2.*[01]$/, 'it is gone in the end');
  assert.ok(mine.Wren.includes('2') && mine.Betsy.includes('2'));
  // Whoever fills up a vehicle has its middle beside them or behind them, and what they see is still full of it.
  const fills = does([{ what: 'take', thing: 't0' }, { what: 'pour', thing: 't0', to: 't1' }], BRINGS);
  const { from: pours } = planOf({ id: '', kit: YOURS }, fills).you.does.find((d) => d.what === 'pour');
  assert.match(whoIsIn({ kit: YOURS }, fills, { from: pours }).find((w) => w.name === 'Betsy').seen, /^2[12]+$/);
  // Out of the window of the own car, and while the door is in the way.
  const out = does([{ what: 'out' }], [{ asset: 'wren', tall: 1.7, keys: [at(0, 0.2, 5)] }], { you: { does: [{ id: 'a1', what: 'out' }], car: { side: 'right' }, wait: 1.5 }, seconds: 8 });
  const [{ seen: through }] = whoIsIn({ kit: YOURS }, out);
  assert.ok(through[0] === '2' && !through.slice(3, 8).includes('2'), through);
  // Then the viewer's own hands may be in the picture, and they are nobody who came in.
  assert.deepEqual([gives, fills, out, hill].map((one) => throughOwnEyes({ kit: YOURS }, one)), [true, true, true, false]);
});

test('the choices that only a picture can answer are never given to the writer, and no sentence is taken for them', () => {
  const { system } = sceneWriterPrompt({ idea: 'x', count: 2, seconds: 5 });
  assert.doesNotMatch(system, /same \(|told \(|over \(|seat \(|out \(|as in the picture|only what I describe/i);
  assert.match(system, /calm \(calm\).*leaves \(walks away\)/s);
  assert.deepEqual(readDirection('Moss looks sad, then smiles'), { face: 'sad', then: 'happy' });
  assert.deepEqual(readDirection('a lamp on a table'), {});
});

test('a long scene becomes several clips, and of a very long one only the beginning is taken, at the same speed', () => {
  assert.deepEqual(cutIn(8), [{ from: 0, to: 4 }, { from: 4, to: 8 }]);
  assert.deepEqual([cutIn(5).length, cutIn(5.05).length, cutIn(12).length, cutIn(1).length], [1, 1, 3, 1]);
  const p = { scenes: [{ id: 'a', durationSec: 30, composite: { ...blankScene(), seconds: 30, camera: { kind: 'walk', go: 6 } } }, { id: 'b', durationSec: 8, composite: blankScene() }] };
  shorten(p, 8);
  assert.deepEqual(p.scenes.map((s) => [s.id, s.durationSec, s.composite.seconds, s.composite.camera.go]), [['a', 8, 8, 1.6]]);
  assert.deepEqual(p.later.map((s) => s.id), ['b']);
  const three = { scenes: [5, 2.5, 4].map((n, i) => ({ id: `${i}`, durationSec: n, composite: { ...blankScene(), seconds: n } })) };
  assert.deepEqual(shorten(three, 8).scenes.map((s) => s.composite.seconds), [5, 2.5], 'half a second of a scene is no scene');
  // Of what the viewer does, only that stays for which there is time, and of a step that is too long its beginning.
  const short = (list, seconds) => { const c = does(list, BRINGS); const v = shorten({ id: 'x', kit: YOURS, scenes: [{ id: 'y', durationSec: c.seconds, composite: c }] }, seconds); return v.scenes[0].composite; };
  const steps = (c) => c.you.does.map((a) => `${a.what} ${typeof a.to === 'string' ? a.to : a.thing ?? ''}`.trim());
  const story = [{ what: 'take', thing: 't0' }, { what: 'give', thing: 't0', to: 't1' }, { what: 'back' }];
  const whole = does(story, BRINGS).seconds;
  assert.ok(whole > 9, `${whole}`);
  assert.deepEqual(steps(short(story, whole - 1.5)), ['take t0', 'give t1']);
  assert.deepEqual(steps(short(story, 5.5)), ['take t0']);
  assert.deepEqual(steps(short([story[1]], 5.5)), ['take t0'], 'what should be brought is at least picked up');
  assert.deepEqual(steps(short([story[1]], 3.5)), ['walk t0']);
  const after = shorten({ id: 'x', kit: YOURS, scenes: [{ id: 'a', durationSec: 5.5, composite: { ...blankScene(), seconds: 5.5 } }, { id: 'b', durationSec: 11, composite: does(story, BRINGS) }] }, 8);
  assert.deepEqual(after.scenes.map((s) => s.id), ['a'], 'a scene in which there is no time for anything is no scene');
  for (const seconds of [3.5, 5.5, whole - 1.5]) assert.ok(!checkPlan(planOf({ id: 'x', kit: YOURS }, short(story.slice(1), seconds))).found.some((f) => ['cut off', 'impossible'].includes(f.kind)), `nothing is cut off after ${seconds}`);
});

// ---------- In the AI Lab ----------
async function ownVideo({ seconds = 6, uses = [moss, post], title = 'Moss on the hill' } = {}) {
  const { status, body } = await call('POST', '/api/composites', { title, uses, background: hill, seconds });
  assert.equal(status, 201, JSON.stringify(body).slice(0, 200));
  const p = getProject(body.id);
  const c = p.scenes[0].composite;
  c.things[0].keys = [at(0, 0, 5), at(2.4, 0, 3)];
  if (c.things[1]) c.things[1].keys = [at(0, 0.9, 4)];
  return saveProject(p);
}

test('what the video AI may not or can not animate is said before anything begins', async () => {
  const own = await ownVideo();
  assert.equal(whyNotByAi(own), null);
  assert.match(whyNotByAi({ ...own, options: { ...own.options, kind: 'memory' } }), /your own files/);
  const empty = structuredClone(own);
  empty.scenes[0].composite.things = [];
  assert.match(whyNotByAi(empty), /nobody and nothing/);
  // Somebody has said about these files that they show a real person.
  const library = path.join(process.env.NOSTALGIA_DATA_DIR, 'library', moss.profile, 'profile.json');
  const was = fs.readFileSync(library, 'utf8');
  fs.writeFileSync(library, JSON.stringify({ ...JSON.parse(was), person: true }));
  assert.match(whyNotByAi(own), /^Moss is a real person\. The video AI never animates a real person/);
  await assert.rejects(() => startExperiment({ variable: 'way', base: own.id, madeUp: true }), /real person/);
  fs.writeFileSync(library, was);
  await assert.rejects(() => startExperiment({ variable: 'way', base: own.id }), /Say first that nobody in this scene is a real person/);
  // What there is to compare in such a scene, and what isn't.
  const can = Object.fromEntries((await variablesFor({ mode: 'composite', project: own })).map((v) => [v.id, v.not]));
  assert.deepEqual([can.way, can.camera], [null, null]);
  assert.match(can.style, /shown as they are/);
  assert.match(can.length, /belongs to the movement/);
  assert.match(Object.fromEntries((await variablesFor({ mode: 'cartoon' })).map((v) => [v.id, v.not])).way, /This is for your own characters/);
  // Exactly one thing is different each time, and nothing is made to find that out.
  const files = fs.readdirSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', own.id), { recursive: true }).length;
  assert.deepEqual(choicesFor('way', own).map((c) => c.label), ['Your own files, moved', 'Animated by the AI', 'Both together']);
  for (const { change } of choicesFor('way', own).slice(1)) assert.deepEqual(differences(own, applyChange(structuredClone(own), change, { dry: true })), ['how it is animated']);
  for (const { change, label } of choicesFor('camera', own).slice(1)) assert.deepEqual(differences(own, applyChange(structuredClone(own), change)), ['the movement'], label);
  const walks = applyChange(structuredClone(own), choicesFor('camera', own).find((c) => c.change.walks === 'walk').change).scenes[0].composite.camera;
  assert.deepEqual([walks.kind, walks.go], ['walk', 1.5]);
  // Where the viewer does something, the camera is their own eyes, so there is no other one. How all of it is animated can be compared.
  const mine = structuredClone(own);
  mine.scenes[0].composite = { ...mine.scenes[0].composite, camera: { kind: 'you' }, you: { does: [{ id: 'a1', what: 'back' }] } };
  const open = Object.fromEntries((await variablesFor({ mode: 'composite', project: mine })).map((v) => [v.id, v.not]));
  assert.deepEqual([open.way, open.camera], [null, 'In these scenes you do something yourself, and the camera is your own eyes. So there is no other one.']);
  assert.equal(fs.readdirSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', own.id), { recursive: true }).length, files);
  assert.equal(getProject(own.id).options.kind, 'composite');
});

test('one scene in three ways: the same first picture, the same length, and only who animates it is different', { skip: BROWSER ? false : 'no browser here that draws' }, async () => {
  const own = await ownVideo();
  await runFor(own.id, { kind: 'video' });
  assert.equal(await sayYes(own.id), 1);
  await runFor(own.id, { kind: 'video' });
  const before = fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', own.id, 'project.json'), 'utf8');
  const clips = () => comfy.log.filter((j) => Object.values(j).some((n) => n.inputs.num_frames)).length;
  const { id, job } = await startExperiment({ variable: 'way', base: own.id, many: 3, madeUp: true });
  const j = await over(job);
  assert.equal(j.state, 'done', j.error);
  assert.equal(fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', own.id, 'project.json'), 'utf8'), before, 'somebody\'s own video is never touched');
  const rows = all('SELECT * FROM versions WHERE experiment = ? ORDER BY letter', id);
  assert.deepEqual(rows.map((v) => [v.letter, v.label, v.error, v.change.differs]), [['A', 'Your own files, moved', null, []], ['B', 'Animated by the AI', null, ['how it is animated']], ['C', 'Both together', null, ['how it is animated']]]);
  const [a, b, c] = rows.map((v) => getProject(v.project));
  assert.deepEqual([a, b, c].map((p) => [p.options.kind, p.scenes.length]), [['composite', 1], ['scenes', 2], ['scenes', 2]]);
  assert.equal(clips(), 4, 'two clips of three seconds for each version of the video AI, and none for the own files');
  // Both begin on the picture that the scene itself begins with.
  const pictureOf = (p, s) => fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, 'media', p.media[s.id].picture));
  assert.ok(pictureOf(b, b.scenes[0]).equals(pictureOf(c, c.scenes[0])));
  assert.deepEqual([b, c].map((p) => p.scenes.map((s) => [s.start, s.end ?? null])), [[['mine', null], ['follow', null]], [['mine', 'mine'], ['follow', 'mine']]]);
  assert.ok([b, c].every((p) => p.scenes.every((s) => !isStill(p, s))), 'nobody in it is real, so nothing is only zoomed');
  assert.ok(b.scenes[0].motion === '' && b.scenes[0].direct.body === 'closer' && b.scenes[0].direct.who === moss.profile);
  assert.deepEqual(b.uses.map((u) => [u.name, u.pictures.length]), [['Moss', 2], ['Post', 1]], 'two pictures of him are drawn out of his 3D file, to compare with');
  // Of every clip the app knows who has to be there, so the video AI can't bring somebody in or lose somebody without being noticed.
  for (const p of [b, c]) {
    const known = p.scenes.map((s) => knownOf(p, s));
    assert.deepEqual(known.map((k) => k.who.map((w) => `${w.type} ${w.name} ${w.seen}`)), Array(2).fill(['character Moss 22222222222', 'prop Post 22222222222']));
    assert.ok(known.every((k) => fs.existsSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, 'media', k.first)) && Math.abs(k.turns.light) < 25), JSON.stringify(known.map((k) => k.turns)));
    const [first, second] = p.scenes.map((s) => expectedIn(p, s));
    assert.deepEqual([first.people.map((x) => x.name), first.things, first.like.most, first.like.began, first.like.stay], [['Moss'], ['your Post'], 1, 1, [['Moss'], ['Moss'], ['Moss']]]);
    assert.notEqual(first.like.first, second.like.first, 'each clip is compared with the picture that it should begin with');
  }
  // Gemma has seen that picture and three moments of each clip, and nobody is there twice.
  const looks = tools.looked().flatMap((job) => job.looks);
  assert.ok(looks.filter((l) => / first$/.test(l.id) && /whole-\w+-[01]\.png$/.test(l.pictures[0]) && l.asks.map((x) => x.id).join() === 'living,thing 0').length >= 4, looks.map((l) => l.id).join(', '));
  assert.ok(rows.slice(1).every((v) => ['twice', 'stranger', 'gone'].every((f) => inspectionOf(v.inspection).report.findings[f].state === 'fine')));
  // Where the free tool for things is here, it counts everybody in that same picture, and then in the clip.
  fs.mkdirSync(path.dirname(narratorPython()), { recursive: true });
  fs.writeFileSync(narratorPython(), '#!/bin/sh\n', { mode: 0o755 });
  const counts = [b, c].flatMap((p) => unmeasured(p).map((x) => [x.first === path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, 'media', p.media[x.id].knows.first), x.should]));
  fs.rmSync(narratorPython());
  assert.deepEqual(counts, Array(4).fill([true, { most: 1, began: 1, stay: [['Moss'], ['Moss'], ['Moss']] }]));
  // How often this comparison is right was never counted with the real Gemma, so the report claims nothing about it.
  const shown = describeInspection(inspectionOf(rows[1].inspection)).groups.flatMap((g) => g.all).find((f) => f.id === 'twice');
  assert.deepEqual([shown.like, shown.counted], [true, null]);
  const long = await Promise.all([a, b, c].map(async (p) => (await probe(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, 'exports', p.exports[0].file))).seconds));
  assert.ok(Math.max(...long) - Math.min(...long) < 0.25, `as long as each other: ${long}`);
  // Each has a report of its own, by the same rules.
  const reports = rows.map((v) => inspectionOf(v.inspection).report);
  assert.match(reports[0].findings.feet.how, /^Worked out from where everybody stands/);
  const loud = reports.map((r) => r.evidence.seen.sound?.loudness ?? null);
  assert.ok(loud.every((l) => l !== null && l > -50 && Math.abs(l - loud[0]) < 0.6), `the same wind is heard in all of them: ${loud}`);
  // Somebody chooses before the app says anything.
  const hidden = describeExperiment(id);
  assert.deepEqual([hidden.state, hidden.told, hidden.picked], ['done', false, null]);
  assert.ok(hidden.versions.every((v) => v.url));
  // The page sends a video back whenever somebody changes something in it. What has nothing to do with who is there changes nothing.
  const { body: page } = await call('GET', `/api/projects/${b.id}`);
  const saved = async (change) => {
    const scenes = structuredClone(page.scenes);
    change(scenes[0]);
    const { status, body } = await call('PUT', `/api/projects/${b.id}`, { ...page, scenes });
    assert.equal(status, 200, JSON.stringify(body).slice(0, 200));
    const p = getProject(b.id);
    return p.scenes.map((s) => !!knownOf(p, s));
  };
  assert.deepEqual(await saved((s) => { s.title = 'Hello'; s.direct.then = 'smiles'; }), [true, true]);
  assert.deepEqual(await saved((s) => { s.direct.body = 'turns'; }), [false, false], 'he may turn away and leave now, and nobody knows it');
});
