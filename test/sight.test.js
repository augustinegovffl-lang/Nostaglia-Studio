// What is measured in the scenes of a video: which tool looks for what, what a number means, and that nothing is fetched before somebody presses
// for it. The tools themselves are stand-ins here. How often the real ones were right was counted on real clips, see the README.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
process.env.NOSTALGIA_POLL_MS = '5';
const tools = fakeTools(dir, 'no');
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { afterBringing, bringing, bringTool, bytesOf, describeTools, filesHere, hasTool, placeOf, stopBringing, TOOLS, toolsHere } = await import('../src/sight/tools.js');
const { COUNTED, LIMITS, measureClip, readNumbers } = await import('../src/sight/index.js');
const { hintsIn } = await import('../src/eyes.js');
const { CHECKS, countedFor, MEASURED, SEEN_AS, sureOf } = await import('../src/inspect/catalogue.js');
const { findingsIn } = await import('../src/inspect/findings.js');
const { scoreOf } = await import('../src/inspect/score.js');
const { noteFor } = await import('../src/autopilot/mend.js');
const { narratorPython } = await import('../src/local.js');
const { setOnlyHere } = await import('../src/alone.js');
const { measured } = await import('../src/mactest/stations.js');
const store = await import('../src/storage.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const call = async (method, url, body) => { const res = await fetch(`${base}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: res.status, body: await res.json() }; };
const here = path.dirname(fileURLToPath(import.meta.url));

// Files of the right size, with nothing in them, are enough for the app to believe that a tool is there.
const put = (id) => { for (const [key, f] of Object.entries(TOOLS[id].files)) { fs.mkdirSync(path.dirname(placeOf(id, key)), { recursive: true }); fs.closeSync(fs.openSync(placeOf(id, key), 'w')); fs.truncateSync(placeOf(id, key), f.bytes); } };
const take = (id) => fs.rmSync(path.dirname(placeOf(id, Object.keys(TOOLS[id].files)[0])), { recursive: true, force: true });

const pinned = structuredClone(TOOLS);
const asked = [];
let how = 'whole';
const small = Object.fromEntries(Object.values(TOOLS).flatMap((t) => Object.values(t.files)).map((f, i) => [f.file, randomBytes(200000 + i * 1000)]));
const shelf = http.createServer((req, res) => {
  asked.push(req.url);
  const body = small[Object.keys(small).find((f) => req.url.endsWith(f))];
  if (how === 'gone') return res.writeHead(404).end();
  res.writeHead(200, { 'content-length': body.length });
  if (how === 'hangs') { res.write(body.subarray(0, 1000)); return undefined; }
  return res.end(body);
}).listen(0, '127.0.0.1');
await new Promise((r) => shelf.once('listening', r));
process.env.NOSTALGIA_ADDONS_URL = `http://127.0.0.1:${shelf.address().port}`;
test.after(() => { for (const s of [server, shelf]) { s.closeAllConnections(); s.close(); } comfy.close(); });

test('each tool is pinned to one version, with its size, its sum and its licence', () => {
  for (const f of Object.values(pinned).flatMap((t) => Object.values(t.files))) {
    assert.match(f.version, /^[0-9a-f]{40}$/);
    assert.match(f.sha256, /^[0-9a-f]{64}$/);
    assert.equal(f.licence, 'Apache 2.0');
  }
  assert.deepEqual(describeTools().map((t) => [t.id, t.size, t.here]), [['faces', '63 MB', false], ['things', '618 MB', false], ['body', '331 MB', false]], 'these are the sizes that the buttons show');
  assert.deepEqual([toolsHere(), new Set(Object.values(filesHere()))], [[], new Set([null])]);
});

test('a tool is fetched only after a press, one at a time, and it can be stopped', async () => {
  const [name, looks] = [TOOLS.faces.files.same, TOOLS.faces.files.looks];
  for (const f of [name, looks]) Object.assign(f, { bytes: small[f.file].length, sha256: createHash('sha256').update(small[f.file]).digest('hex') });
  assert.equal((await call('GET', '/api/autopilot/sight')).body.tools[0].here, false);
  assert.equal(asked.length, 0, 'looking at the page fetches nothing');

  setOnlyHere(true);
  const no = await call('POST', '/api/autopilot/sight', { what: 'get', tool: 'faces' });
  assert.equal(no.status, 409);
  assert.match(no.body.error, /^For this, the tool "Faces" needs 2 free files of 0.4 MB together, once\. "Only on this Mac" is switched on/);
  setOnlyHere(false);
  assert.equal(asked.length, 0);

  how = 'hangs';
  assert.equal((await call('POST', '/api/autopilot/sight', { what: 'get', tool: 'faces' })).body.bringing.id, 'faces');
  assert.throws(() => bringTool('body'), /Faces is being fetched\. The next one can come after it/);
  assert.equal(bringTool('faces').id, 'faces', 'a second press changes nothing');
  assert.equal((await call('POST', '/api/autopilot/sight', { what: 'stop' })).body.bringing, null);
  assert.equal(hasTool('faces'), false);

  how = 'gone';
  bringTool('faces');
  await afterBringing();
  assert.match(bringing().error, /The free file for the tool "Faces" \(0\.2 MB\) could not be fetched: the server answered 404/);
  how = 'whole';
  bringTool('faces');
  await afterBringing();
  assert.equal(bringing(), null);
  assert.deepEqual(toolsHere(), ['faces']);
  assert.ok(fs.readFileSync(placeOf('faces', 'looks')).equals(small[looks.file]));
  const before = asked.length;
  assert.equal(bringTool('faces'), null, 'it is there already');
  assert.equal(asked.length, before);
  assert.equal((await call('POST', '/api/autopilot/sight', { what: 'get', tool: '../../etc' })).status, 404);
  assert.equal((await call('POST', '/api/autopilot/sight', { what: 'everything' })).status, 400);
  await stopBringing();
  Object.assign(name, pinned.faces.files.same);
  Object.assign(looks, pinned.faces.files.looks);
  take('faces');
  assert.equal(bytesOf('faces'), 63143053);
});

// ---------- What a number means ----------
const read = (numbers, more) => Object.fromEntries(readNumbers({ by: ['faces', 'things', 'body'], ...numbers }, { who: 'Elias', ...more }).map((r) => [r.what, r]));
const face = (faces) => { const r = read({ model: true, faces }).face; return `${r.state}${r.by ? ` ${r.by}` : ''}${r.since ? ` ${r.since}` : ''}`; };
test('a face is somebody else, or less like itself than in the other scenes, or it can\'t be told', () => {
  assert.equal(face({ face: 0.6, looks: 0.8, first: 0.6, usual: 0.6 }), 'ok');
  assert.equal(face({ face: 0.2, looks: 0.4, first: 0.2 }), 'found other start', 'two different people');
  assert.equal(face({ face: 0.4, looks: 0.7, first: 0.4, usual: 0.6 }), 'found less start');
  assert.equal(face({ face: 0.4, looks: 0.7, first: 0.6, usual: 0.6 }), 'found less later', 'it began with the right face, so the picture is not to blame');
  assert.equal(face({ face: 0.4, looks: 0.7, first: 0.4 }), 'unsure', 'without other scenes to compare with, nobody knows');
  assert.equal(face({ face: 0.4, looks: 0.7, first: 0.4, usual: 0.45 }), 'unsure', 'somebody who looks different in every scene');
  assert.equal(face({}), 'unsure', 'never seen from the front');
  assert.equal(read({ model: false, faces: { faces: 3 } }).face, undefined, 'nobody to compare with');
  assert.match(read({ model: true, faces: { face: 0.4, looks: 0.7, first: 0.4, usual: 0.6 } }).face.text, /^Elias looks less like themselves here than in the other scenes\.$/);
});
test('what changes in the middle of a clip is said with the second in which it happens', () => {
  const bad = read({ faces: { stays: [0.46, 1.33], wears: [0.3, 2.04], colours: 0.99 } });
  assert.deepEqual([bad.changes.state, bad.changes.text, bad.changes.at], ['found', 'A face changes at 1.3 seconds.', 1.33]);
  assert.deepEqual([bad.clothes.state, bad.clothes.text], ['found', 'The clothes change their colour at 2 seconds.']);
  const good = read({ faces: { stays: [0.86, 1], wears: [0.95, 1], colours: 0.5 } });
  assert.deepEqual([good.changes.state, good.clothes.state, good.clothes.text], ['ok', 'found', 'The clothes of Elias have other colours here.']);
  assert.deepEqual(Object.keys(read({ faces: { stays: null, wears: null, colours: null } })), []);
});
test('a thing is there, or can\'t be found, and between the two nobody knows', () => {
  const said = readNumbers({ by: ['things'], things: { 'a red can': [0.02, 0.41, 0.1], 'a blue flag': [0.05, 0.1, 0.02], 'a map': [0.25, 0.1, 0.1] } });
  assert.deepEqual(said.map((r) => [r.state, r.text]), [['ok', 'A red can is there.'], ['found', 'The app can\'t find a blue flag.'], ['unsure', 'Something could be a map, or not.']], 'once in three moments is enough');
});
test('feet slide or stay, and the legs take turns or not', () => {
  const steps = (body) => { const r = read({ body }); return [r.feet.state, r.walk.state]; };
  assert.deepEqual(steps({ feet: true, slides: { usual: 0.05, most: 0.1, at: 0 }, turns: { against: -0.8, swing: 0.5 } }), ['ok', 'ok']);
  assert.deepEqual(steps({ feet: true, slides: { usual: 0.5, most: 0.7, at: 1.25 }, turns: { against: 0.9, swing: 0.4 } }), ['found', 'found']);
  assert.deepEqual(steps({ feet: false, slides: null, turns: null }), ['unsure', 'unsure']);
  assert.equal(read({ body: { feet: false, slides: null, turns: null } }).feet.text, 'No feet can be seen.');
});
test('every kind of hint has its place in the report, a mistake to note and a number that was counted', () => {
  for (const what of ['face', 'look', 'changes', 'thing', 'feet', 'walk']) assert.ok(CHECKS[SEEN_AS[what]], what);
  for (const [id, { tool, what }] of Object.entries(MEASURED)) { assert.ok(CHECKS[id]); assert.ok(tool === null || TOOLS[tool]); assert.ok(what); }
  for (const c of Object.values(COUNTED)) assert.ok(c.found <= c.bad && c.wrong <= c.good && c.good >= 20 && c.what);
  assert.deepEqual(countedFor('gone', { by: 'thing' }), COUNTED.thing);
  assert.ok(sureOf('gone', 'found', { by: 'thing' }) > sureOf('gone', 'found'), 'the tool was right more often than Gemma');
  assert.ok(LIMITS.thing < LIMITS.sure && LIMITS.less > 0);
});
test('of what was measured and what Gemma said, each counts where it was right more often', () => {
  const eyes = { hints: [{ what: 'thing', text: 'It can\'t find a red can.' }, { what: 'face', text: 'It thinks that Elias has another face here.' }, { what: 'twice', text: 'It sees two people.' }] };
  const what = (sight) => hintsIn({ eyes, sight }).map((h) => `${h.what}${h.by ? ` ${h.by}` : ''}`);
  assert.deepEqual(what(undefined), ['thing', 'face', 'twice'], 'without a tool only Gemma speaks');
  assert.deepEqual(what({ by: ['things'], things: { 'a red can': [0.9, 0.8, 0.9] } }), ['face', 'twice'], 'the tool has found the can');
  assert.deepEqual(what({ by: ['faces'], who: 'Elias', model: true, faces: { face: 0.6, looks: 0.9, first: 0.6, usual: 0.6 } }), ['thing', 'face', 'twice'], 'a face that is only a little off, Gemma sees better');
  assert.deepEqual(what({ by: ['faces'], who: 'Elias', model: true, faces: { face: 0.1, looks: 0.3, first: 0.1 } }), ['thing', 'twice', 'face other'], 'and it is said once');
  // Whoever was counted by the tool is not judged by Gemma any more, unless the tool could not tell.
  const counted = (...beings) => what({ by: ['things'], things: {}, beings, should: { most: 1, began: 1, stay: [['Elias'], ['Elias'], ['Elias']] } });
  assert.deepEqual(counted([gus], [gus], [gus], [gus]), ['thing', 'face']);
  assert.deepEqual(counted([gus], [gus, clara], [gus, clara], [gus]), ['thing', 'face', 'twice who']);
  assert.deepEqual(counted([gus], [gus, clara], [gus], [gus]), ['thing', 'face', 'twice']);
  assert.deepEqual(hintsIn(null), []);
});

// Whoever the tool saw in a picture: how well the words fit, where, and what it is called.
const one = (fits, x, what = 'cartoon character', { y = 0.4, w = 0.2, h = 0.4 } = {}) => [fits, x, y, w, h, what];
const [gus, clara, cat] = [one(0.45, 0.5), one(0.4, 0.1, 'woman'), one(0.4, 0.1, 'cat')];
const alone = { most: 1, began: 1, stay: [['Gus'], ['Gus'], ['Gus']] };
const who = (beings, should = alone) => readNumbers({ by: ['things'], things: {}, beings, should }).map((r) => `${r.what} ${r.state}${r.by ? ` ${r.by} ${r.since}` : ''}: ${r.text}`);
test('whoever is in a clip is counted next to the picture that it began with', () => {
  const fine = ['who ok: Nobody is there twice, and nobody is gone.'];
  assert.deepEqual(who([[gus], [gus], [gus], [gus]]), fine);
  assert.deepEqual(who([[gus], [gus], [gus, one(0.44, 0.1)], [gus, one(0.42, 0.1)]]), ['twice found who later: The app sees two cartoon characters here, and there should be only one.']);
  assert.deepEqual(who([[gus], [gus, clara], [gus, clara], [gus]]), ['twice found who later: The app sees a cartoon character and a woman here, and there should be only one.'], 'a figure is easily called a woman');
  assert.deepEqual(who([[gus], [gus, cat], [gus, cat], [gus, cat]]), ['stranger found who later: The app sees a cartoon character and a cat here, and there should be only one.'], 'but not a cat');
  assert.deepEqual(who([[gus], [], [], [gus]]), ['gone found who later: The app can\'t find Gus here.']);
  // Once is not enough, and what is only there perhaps is told as that.
  const open = ['who unsure: Somebody may be there who should not be, or may be gone. The app can\'t tell.'];
  assert.deepEqual(who([[gus], [gus, clara], [gus], [gus]]), open);
  assert.deepEqual(who([[gus], [gus, one(0.16, 0.1)], [gus, one(0.17, 0.1)], [gus]]), open);
  assert.deepEqual(who([[gus], [one(0.15, 0.5)], [one(0.16, 0.5)], [gus]]), open, 'he is there, only hard to see');
  // The head of somebody is not somebody else.
  assert.deepEqual(who([[gus], ...Array(3).fill([gus, one(0.3, 0.55, 'man', { y: 0.41, w: 0.1, h: 0.1 })])]), fine);
});
test('nobody is missed who may go, and nobody is too many who was there from the beginning', () => {
  const fine = ['who ok: Nobody is there twice, and nobody is gone.'];
  // He walks out of the picture, or comes in, as the scene says.
  assert.deepEqual(who([[gus], [gus], [], []], { most: 1, began: 1, stay: [['Gus'], [], []] }), fine);
  assert.deepEqual(who([[], [], [gus], [gus]], { most: 1, began: 0, stay: [[], [], []] }), fine);
  // Somebody stands in the photo behind him. That is as it was.
  assert.deepEqual(who([[gus, clara], [gus, clara], [gus, clara], [gus]]), fine);
  // Of a picture about which nobody knows anything, only that nobody comes in.
  assert.deepEqual(who([[gus, clara], [gus, clara], [gus, clara], [gus]], { most: 0 }), fine);
  assert.match(who([[gus], [gus, clara], [gus, clara], [gus]], { most: 0 })[0], /^twice found/);
  assert.deepEqual(who([[], ...Array(3).fill([])], { most: 0 }), fine);
  assert.match(who([[], ...Array(3).fill([cat])], { most: 0 })[0], /^stranger found.*and there should be nobody\.$/);
  // Two who belong there, and one of them is gone.
  const two = { most: 2, began: 2, stay: Array(3).fill(['Gus', 'Clara']) };
  assert.deepEqual(who([[gus, clara], [gus], [gus], [gus, clara]], two), ['gone found who later: The app only sees a cartoon character here, and Gus and Clara should be there.']);
  // Whom the tool doesn't even see in the picture that is right, it can't miss.
  assert.match(who([[], [], [], []])[0], /^who unsure/);
  assert.match(who([[gus, one(0.15, 0.1, 'woman')], [gus], [gus], [gus]], two)[0], /^who unsure/);
});

// ---------- The report ----------
const scene = (n, more) => ({ id: `s${n}`, n, from: (n - 1) * 4, to: n * 4, line: '', still: false, plan: null, seen: null, eyes: { hints: [] }, sight: null, review: null, ...more });
const film = (scenes) => ({ mode: 'cartoon', scenes, seen: { seconds: scenes.length * 4, cuts: [], jumps: [], flashes: [], frozen: [], dark: [], repeats: 0, sound: null }, words: null, shots: null, moments: null, changes: null, voice: null, cuts: null, plan: null, opening: { word: null, change: null } });
const walks = (usual) => ({ by: ['body'], who: null, model: false, faces: {}, body: { feet: true, slides: { usual, most: usual, at: 1.5 }, turns: null } });
test('without a tool the report says which one could tell it, and with it the feet are measured', () => {
  const without = findingsIn(film([scene(1), scene(2)]));
  assert.deepEqual([without.feet.state, without.feet.by, without.feet.tool], ['open', 'person', 'body']);
  assert.match(without.feet.how, /The free tool "Steps" \(331 MB\) can measure it\.$/);
  assert.deepEqual([without.hands.state, without.hands.tool], ['open', undefined], 'no tool can tell a bad hand');
  put('body');
  assert.match(findingsIn(film([scene(1), scene(2)])).feet.how, /not measured in this video yet/);
  const e = film([scene(1, { sight: walks(0.04) }), scene(2, { sight: walks(0.6) })]);
  const { feet, walking } = findingsIn(e);
  assert.deepEqual([feet.state, feet.by, feet.counted, feet.items.map((i) => [i.n, i.at, i.since])], ['found', 'ruler', 'feet', [[2, 5.5, 'later']]]);
  assert.ok(feet.sure > 0.9);
  assert.deepEqual([walking.state, walking.how], ['open', 'Nobody walks past the camera, so the steps can\'t be told.']);
  const steps = (x) => scoreOf(x, findingsIn(x)).parts.find((p) => p.id === 'animation').criteria.find((c) => c.id === 'steps');
  assert.deepEqual([steps(e).points, steps(e).of], [1.5, 3], 'one of two scenes');
  assert.equal(steps(film([scene(1)])).of ?? 0, 0, 'what nobody measured gives no points and takes none');
  // Whoever kept the scene has seen it.
  e.scenes[1].review = { state: 'kept' };
  assert.deepEqual([findingsIn(e).feet.state, findingsIn(e).feet.how], ['fine', 'You kept the scenes that the app was not sure about.']);
  e.scenes[1].review = { state: 'wrong', mistakes: ['move'], note: 'he floats' };
  assert.match(findingsIn(e).feet.items[0].text, /^You said that something is wrong in scene 2: "he floats"$/);
  take('body');
});
test('a face that changes keeps a video from passing, and Gemma still counts for what no tool said', () => {
  const e = film([scene(1, { sight: { by: ['faces'], who: 'Elias', model: true, faces: { face: 0.6, looks: 0.9, first: 0.6, stays: [0.4, 2], wears: null, colours: 0.9 } } }), scene(2, { eyes: { hints: [{ what: 'face', text: 'It thinks that Elias has another face here.' }] } })]);
  const f = findingsIn(e);
  assert.deepEqual([f.morph.state, f.morph.stops, f.morph.items[0].text], ['found', true, 'A face changes at 2 seconds.']);
  assert.deepEqual([f.face.state, f.face.by, f.face.items.map((i) => i.n)], ['found', 'eyes', [2]]);
  assert.deepEqual([f.clothes.state, f.clothes.by], ['fine', 'ruler']);
  assert.equal(scoreOf(e, f).band, 'stops');
});

// ---------- The programs ----------
const python = (code) => { const { stdout, stderr, status } = spawnSync('python3', ['-I', '-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(here, '..', 'scripts', 'sight'))})\nimport numpy as np\n${code}`], { encoding: 'utf8' }); assert.equal(status, 0, stderr); return JSON.parse(stdout.trim().split('\n').pop()); };
const hasCv = spawnSync('python3', ['-c', 'import cv2, numpy']).status === 0;
const WALKER = `
import body
# Somebody of 200 points height who walks to the right, seen from the side, 12 pictures a second. together: both legs swing at once.
# slide: how fast the foot that should stand moves along, in body heights a second. camera: how fast everything runs past.
def walk(slide=0.0, together=False, camera=0.0, seconds=3):
    times, bodies, ground = [], [], []
    rng = np.random.default_rng(1)
    dots = rng.uniform([0, 380], [900, 470], (120, 2))
    step, tall = 0.5, 200.0
    for n in range(int(seconds * 12)):
        t = n / 12
        phase = t / step
        k = np.zeros((133, 3)); k[:, 2] = 3
        hip = np.array([200 + tall * 0.7 * t, 400 - 0.53 * tall])
        for side, (h, kn, an, toes, heel) in enumerate(((11, 13, 15, 17, 19), (12, 14, 16, 20, 22))):
            q = phase + (0 if together else side)
            i, part = int(q // 2), (q % 2)
            stand = 200 + tall * 0.7 * step * (2 * i - (0 if together else side) + 1) 
            foot = np.array([stand, 400.0]) if part < 1 else np.array([stand + (part - 1) * tall * 0.7 * step * 2, 400 - 12 * np.sin(np.pi * (part - 1))])
            foot = foot + [slide * tall * t, 0]
            k[h, :2] = hip; k[an, :2] = foot; k[kn, :2] = (hip + foot) / 2 + [6, 0]; k[toes, :2] = foot + [12, 4]; k[heel, :2] = foot + [-6, 4]
        k[5, :2] = k[6, :2] = hip - [0, 0.29 * tall]
        k[:, 0] -= camera * t
        ground.append(np.zeros((0, 4)) if n == 0 else np.c_[dots - [camera * (t - 1 / 12), 0], dots - [camera * t, 0]].astype(np.float32))
        times.append(t); bodies.append(k)
    return np.array(times), np.array(bodies), ground
def told(**how):
    t, b, g = walk(**how); s, w = body.slides(t, b, g), body.turns(t, b)
    return [s and s["usual"], w and w["against"]]
`;
test('a foot that stands is told from one that slides, also when the camera walks along', { skip: !hasCv }, () => {
  const [still, along, slides, both, away] = python(`${WALKER}\nprint(json.dumps([told(), told(camera=140.0), told(slide=0.5), told(together=True), told(slide=0.5, camera=140.0)]))`);
  assert.ok(still[0] < 0.05 && along[0] < 0.05, `${still} ${along}`);
  assert.ok(slides[0] > LIMITS.slides && away[0] > LIMITS.slides, `${slides} ${away}`);
  assert.ok(still[1] < -0.5, 'legs that take turns');
  assert.ok(both[1] > LIMITS.against, 'legs that move as one');
});
test('clothes in another colour are other clothes, and the same ones in the evening are not', { skip: !hasCv }, () => {
  const [same, evening, other] = python(`import faces
rng = np.random.default_rng(2)
def person(shirt, light=(1, 1, 1)):
    image = np.zeros((400, 300, 3)); image[:] = (120, 140, 120)
    image[40:140, 100:200] = (140, 170, 220); image[140:400, 60:240] = shirt
    return np.clip(image * light + rng.normal(0, 3, image.shape), 0, 255).astype(np.uint8)
face = np.array([100, 40, 100, 100] + [0] * 10 + [0.9], float)
c = lambda *a: faces.chest(person(*a), face)
red = c((40, 40, 190))
print(json.dumps([faces.same_colours(red, c((40, 40, 190))), faces.same_colours(red, c((40, 40, 190), (0.7, 0.85, 1.0))), faces.same_colours(red, c((190, 90, 40)))]))`);
  assert.ok(same > 0.9 && evening > LIMITS.colours, `${same} ${evening}`);
  assert.ok(other < LIMITS.colours, String(other));
});
test('the second in which somebody looks least like themselves', { skip: !hasCv }, () => {
  const [bad, good, short] = python(`import faces
a, b = np.eye(2)
def seq(all): return faces.lowest_second(lambda i, j: float(all[i] @ all[j]), [n / 3 for n in range(len(all))])
print(json.dumps([seq([a] * 6 + [b] * 4), seq([a] * 8), seq([a, b])]))`);
  assert.deepEqual([bad[0], bad[1] > 1.9, good[0], short], [0, true, 1, null]);
});
test('the report says whether somebody was counted by the tool or by Gemma', () => {
  const counts = (...beings) => ({ by: ['things'], things: {}, beings, should: alone });
  const eyes = { hints: [], like: true };
  put('things');
  const good = findingsIn(film([scene(1, { eyes, sight: counts([gus], [gus], [gus], [gus]) }), scene(2, { eyes, sight: counts([gus], [gus], [gus], [gus]) })]));
  assert.deepEqual(['twice', 'stranger', 'gone'].map((id) => [good[id].state, good[id].by, good[id].how]), Array(3).fill(['fine', 'ruler', 'Measured in 2 of 2 scenes. Gemma looked as well.']));
  assert.ok(good.twice.sure > 0.85, `${good.twice.sure}`);
  const bad = findingsIn(film([scene(1, { eyes, sight: counts([gus], [gus], [gus], [gus]) }), scene(2, { eyes, sight: counts([gus], [gus, clara], [gus, clara], [gus, clara]) })]));
  assert.deepEqual([bad.twice.state, bad.twice.by, bad.twice.counted, bad.twice.like, bad.twice.items.map((i) => [i.n, i.since])], ['found', 'ruler', 'who', undefined, [[2, 'later']]]);
  assert.ok(bad.twice.sure > 0.9, `${bad.twice.sure}`);
  assert.equal(bad.gone.state, 'fine');
  // Where the tool can't tell, it is Gemma's word, and nobody has counted that.
  const open = findingsIn(film([scene(1, { eyes: { ...eyes, hints: [{ what: 'twice', text: 'It sees two living beings.', since: 'later' }] }, sight: counts([gus], [gus, clara], [gus], [gus]) })]));
  assert.deepEqual([open.twice.state, open.twice.by, open.twice.like], ['found', 'eyes', true]);
  take('things');
});

test('names are cut into pieces as the network learned them', { skip: !hasCv }, () => {
  const file = path.join(dir, 'tokenizer.json');
  fs.writeFileSync(file, JSON.stringify({ model: { vocab: { '<|startoftext|>': 1, '<|endoftext|>': 2, 'a</w>': 3, 'red</w>': 4, 'c': 5, 'an</w>': 6, 'n</w>': 7, 'can</w>': 8 }, merges: ['r e', 're d</w>', 'a n</w>', 'c an</w>'] } }));
  assert.deepEqual(python(`import things\nw = things.Words(${JSON.stringify(file)})\nprint(json.dumps([w.pieces("a  Red can"), len(w.pieces("can " * 40))]))`), [[1, 3, 4, 8, 2], 16]);
});
test('everybody in a picture is told once, by the words that fit them best', { skip: !hasCv }, () => {
  const [all, others, told] = python(`
import things
names = [b.split(" ", 1)[1] for b in things.BEINGS]
fits = lambda **much: [much.get(n, 0.01) for n in names]
places = np.array([[10, 40, 20, 80], [11, 41, 20, 78], [70, 60, 20, 60], [0, 0, 5, 5], [12, 42, 8, 10]], float)
much = np.array([fits(man=0.3, robot=0.5), fits(man=0.45), fits(cat=0.4, animal=0.38), fits(cat=0.05), fits(person=0.2)])
who = things.who_is(much, places, (200, 100, 3))
# The same places, but a hand fits the first two nearly as well as a robot does, and the cat has legs.
own = np.array([[0.31, 0.1, 0], [0, 0.3, 0], [0, 0, 0.15], [0, 0, 0], [0, 0, 0.01]])
others = things.who_is(np.concatenate([much, own], 1), places, (200, 100, 3))
class Finder:
    def find(self, image, names):
        return [(0.6, None) for _ in names]
    def look(self, image, names):
        return [0.7 for _ in names], [[0.5, image]]
things.pictures = lambda ffmpeg, file, at=None: [(0, f"{file} {at}")]
clips = [{"id": 1, "file": "a", "seconds": 4, "things": ["a can"], "first": "began"}, {"id": 2, "file": "b", "seconds": 4, "things": [], "first": "began"}, {"id": 3, "file": "c", "seconds": 4, "things": ["a can"]}]
print(json.dumps([who, others, list(things.look(Finder(), "", clips, [0.25, 0.5], {}))]))`);
  assert.deepEqual(all, [[0.5, 0.1, 0.2, 0.2, 0.4, 'robot'], [0.4, 0.7, 0.3, 0.2, 0.3, 'cat'], [0.2, 0.12, 0.21, 0.08, 0.05, 'person']], 'two places that are nearly the same are one');
  assert.deepEqual(others.map((x) => x[5]), ['cat', 'person'], 'the viewer\'s own hands and knees are nobody else, and whoever has legs is still somebody');
  const seen = (file) => [[[0.5, 'began None']], [[0.5, `${file} 1.0`]], [[0.5, `${file} 2.0`]]];
  assert.deepEqual(told, [[1, { found: [[0.7, 0.7]], beings: seen('a') }], [2, { found: [], beings: seen('b') }], [3, { found: [[0.6, 0.6]] }]]);
});

// ---------- All of it, through the app ----------
const shot = (line, picture, things = []) => ({ line, picture, motion: 'Elias looks up.', scene: { who: ['Elias'], things } });
const STORY = {
  title: 'The Long Way', who: ['Elias = an old man with a white beard, a grey coat and a green cap'],
  plan: { Want: 'to bring back one thing', Obstacle: 'the road is closed', Worse: 'it begins to rain', Turn: 'somebody opens the gate', Ending: 'he puts it back where it was' },
  places: [{ name: 'the road', looks: 'a narrow road between two stone walls in soft evening light' }],
  shots: [
    shot('Every autumn, Elias walks nine miles to return one umbrella.', 'Elias walks along the road.', [{ what: 'a red umbrella', where: 'in his left hand' }]),
    shot('But this year, somebody has closed the road.', 'Elias stands in front of a gate.'),
    shot('So he climbs over it, and that is when it begins to rain.', 'Elias looks up at the sky.'),
    shot('Elias hangs it back on the hook, dry, and walks home wet.', 'Elias walks away.'),
  ],
};
// Stands in for the program that measures: what it says about each clip comes from a file, and what it was asked is written down.
const program = path.join(dir, 'measures.cjs');
fs.writeFileSync(program, `
const fs = require('fs');
let job = '';
process.stdin.on('data', (d) => { job += d; }).on('end', () => {
  job = JSON.parse(job);
  fs.appendFileSync(${JSON.stringify(path.join(dir, 'asked.jsonl'))}, JSON.stringify(job) + '\\n');
  const says = JSON.parse(fs.readFileSync(${JSON.stringify(path.join(dir, 'says.json'))}, 'utf8'));
  const line = (id, part, what) => console.log(JSON.stringify({ id, part, ...what }));
  job.clips.forEach((c, n) => line(c.id, 'faces', says.faces[n] ?? says.faces[0]));
  if (job.things) for (const c of job.clips) if (c.things.length) line(c.id, 'things', { found: c.things.map((t) => says.things[t] ?? [0.9, 0.9, 0.9]) });
  if (job.people) for (const c of job.clips) if (c.feet && !c.still) line(c.id, 'body', says.body);
  if (says.breaks) { console.error('the model is damaged'); process.exit(1); }
});
`);
const says = (what) => fs.writeFileSync(path.join(dir, 'says.json'), JSON.stringify(what));
const jobs = () => fs.readFileSync(path.join(dir, 'asked.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
async function finished(id) {
  for (;;) {
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) return { run, p: (await call('GET', `/api/projects/${id}`)).body };
    await new Promise((r) => setTimeout(r, 40));
  }
}
const good = { faces: 9, stays: [0.9, 1], wears: [0.95, 1], face: 0.62, looks: 0.85, first: 0.6, examples: 3, usual: 0.6, colours: 0.97 };
const steady = { feet: true, slides: { usual: 0.05, most: 0.1, at: 0.5 }, turns: { against: -0.8, swing: 0.5 } };
let id;
test('a video is measured first, and Gemma is asked only about the rest', async () => {
  tools.setAnswer(JSON.stringify(STORY));
  id = (await call('POST', '/api/projects', { idea: 'An old man returns an umbrella', mode: 'cinematic', setup: { seconds: 20 }, options: { voice: '' }, then: 'video' })).body.id;
  await finished(id);
  fs.mkdirSync(path.dirname(narratorPython()), { recursive: true });
  fs.writeFileSync(narratorPython(), '#!/bin/sh\nexec node "$@"\n', { mode: 0o755 });
  process.env.NOSTALGIA_SIGHT_PROGRAM = program;
  put('faces'); put('things');
  says({ faces: [good, { ...good, face: 0.3, first: 0.6 }, { ...good, stays: [0.5, 1.33] }, good], things: { 'a red umbrella': [0.05, 0.1, 0.02] }, body: steady });
  const old = { who: 'man', looks: 'white beard, grey coat, green cap', where: 'middle', size: 'large' };
  tools.setEyes([0, 1, 2, 3].map(() => ({ living: [old], things: [] })));
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'look' })).status, 202);
  const { run, p } = await finished(id);
  assert.equal(run.status, 'done', run.error);
  const [job] = jobs();
  assert.deepEqual(job.clips.map((c) => [c.things, c.feet, c.still, !!c.model]), [[['a red umbrella'], true, false, true], [[], true, false, true], [[], true, false, true], [[], true, false, true]]);
  assert.deepEqual([!!job.same, !!job.things, job.people], [true, true, null], 'only the tools that are here');
  assert.ok(tools.looked()[0].looks.every((l) => l.asks.every((a) => !a.id.startsWith('thing'))), 'Gemma is not asked for the umbrella again');
  assert.deepEqual(p.review.scenes.map((s) => s.hints.map((h) => [h.id, h.text])), [
    [['twice', 'The app can\'t find a red umbrella.']], [['look', 'Elias looks less like themselves here than in the other scenes.']], [['look', 'A face changes at 1.3 seconds.']], [],
  ]);
  assert.deepEqual(p.review.scenes.map((s) => s.state), ['open', 'open', 'open', 'open'], 'a hint decides nothing');
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'look' })).status, 409, 'everything was looked at');
  // What the repair would do about feet that slide: film the scene again. Its picture was right.
  const saved = store.getProject(id);
  const note = noteFor(saved, saved.scenes[1], [{ id: 'feet', text: 'A foot that stands on the ground slides over it.', since: 'later', wants: null, sure: 0.9, stops: false }]);
  assert.deepEqual([note.mistakes, note.from, note.film], [['move'], 'later', false]);
});
test('a tool that comes later looks at everything once more, and Gemma does not', async () => {
  put('body');
  says({ faces: [good], things: {}, body: { ...steady, slides: { usual: 0.5, most: 0.8, at: 0.75 } } });
  const before = tools.looked().length;
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'look' })).status, 202);
  const { run, p } = await finished(id);
  assert.equal(run.status, 'done', run.error);
  assert.equal(tools.looked().length, before);
  assert.deepEqual(p.review.scenes.map((s) => s.hints.map((h) => h.id)), [['move'], ['move'], ['move'], ['move']]);
  // Somebody who looked at it says what is right. A movement counts only where something was said about it.
  const say = async (n, body) => (await call('POST', `/api/projects/${id}/review`, { sceneId: p.scenes[n].id, ...body })).body;
  await say(0, { state: 'wrong', mistakes: ['move'] });
  assert.deepEqual((await say(1, { state: 'kept' })).review.eyes.soFar.move, { right: 1, false: 1, missed: 0, clean: 0 });
});
test('one scene that was made again is measured with the others next to it', async () => {
  const p = store.getProject(id);
  const [first] = p.scenes;
  delete p.media[first.id].clips.at(-1).sight;
  store.saveProject(p);
  says({ faces: [good, { ...good, usual: 0.7 }], things: { 'a red umbrella': [0.5, 0.6, 0.4] }, body: steady });
  await call('POST', `/api/projects/${id}/runs`, { kind: 'look' });
  const { run, p: now } = await finished(id);
  assert.equal(run.status, 'done', run.error);
  const job = jobs().at(-1);
  assert.deepEqual(job.clips.map((c) => [c.things.length, c.feet]), [[1, true], [0, false], [0, false], [0, false]], 'the others are only there to compare the face with');
  const kept = store.getProject(id).media[p.scenes[1].id].clips.at(-1).sight;
  assert.deepEqual([kept.faces.usual, kept.body.slides.usual], [0.7, 0.5], 'what is known about their steps stays');
  assert.deepEqual(now.review.scenes[0].hints, []);
});
test('when nothing can be measured, Gemma looks all the same', async () => {
  const p = store.getProject(id);
  for (const s of p.scenes) { delete p.media[s.id].clips.at(-1).sight; delete p.media[s.id].clips.at(-1).eyes; }
  store.saveProject(p);
  says({ faces: [], things: {}, body: steady, breaks: true });
  tools.setEyes([0, 1, 2, 3].map(() => ({ living: [{ who: 'man', looks: 'grey coat', where: 'middle', size: 'large' }], things: ['Yes.'] })));
  await call('POST', `/api/projects/${id}/runs`, { kind: 'look' });
  const { run, p: now } = await finished(id);
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(now.review.scenes.map((s) => s.hints), [[], [], [], []]);
});
test('the test of this Mac shows the tools a man with a red bucket and without an umbrella', async () => {
  const clip = path.join(dir, `data/projects/${id}/media`, store.getProject(id).media[store.getProject(id).scenes[0].id].clips.at(-1).file);
  const file = fs.existsSync(clip) ? clip : path.join(store.projectDir(id), 'media', path.basename(clip));
  const ask = async (kept = { clip: file, picture: file }) => {
    const said = {};
    await measured({ kept: (what) => kept[what], say() {}, child() {}, fact: (name, what) => { said[name] = what; }, note: (name, ok, text) => { Object.assign(said, { ok, text }); }, left: (name, text) => { Object.assign(said, { ok: null, text }); } });
    return said;
  };
  says({ faces: [good], things: { 'a red bucket': [0.6, 0.5, 0.4], 'a green umbrella': [0.01, 0.02, 0.05] }, body: steady });
  const well = await ask();
  assert.equal(well.ok, true, well.text);
  assert.match(well.text, /^Faces, Things, Steps: one clip of [\d.]+ seconds took .*The fisherman has their own face/);
  says({ faces: [{ ...good, face: 0.1, looks: 0.2 }], things: { 'a red bucket': [0.01, 0.02, 0.05], 'a green umbrella': [0.6, 0.5, 0.4] }, body: steady });
  const bad = await ask();
  assert.equal(bad.ok, false);
  assert.match(bad.text, /But it did not find his red bucket, and it took something for a green umbrella, and it took him for somebody else\.$/);
  assert.equal((await ask({})).ok, null, 'without a clip there is nothing to measure');
});
test('one clip on its own can be measured for whoever has just made it', async () => {
  says({ faces: [{ ...good, face: 0.1, looks: 0.3, first: 0.1 }], things: { 'a blue ball': [0.6, 0.5, 0.4] }, body: steady });
  const told = await measureClip({ file: path.join(dir, 'a.mp4'), seconds: 5, model: path.join(dir, 'a.png'), who: 'Mia', things: ['a blue ball'], others: [{ file: path.join(dir, 'b.mp4'), seconds: 5 }] });
  assert.deepEqual(told.map((r) => [r.what, r.state]), [['face', 'found'], ['changes', 'ok'], ['clothes', 'ok'], ['thing', 'ok'], ['feet', 'ok'], ['walk', 'ok']]);
  assert.equal(told[0].text, 'Mia looks like somebody else here.');
  assert.deepEqual(jobs().at(-1).clips.map((c) => [c.id, c.things.length, c.feet]), [['clip', 1, true], ['other 0', 0, false]]);
  fs.rmSync(narratorPython());
  assert.equal(await measureClip({ file: 'x.mp4' }), null, 'nothing here can measure');
});
