// The camera of a film: the app works out how it moves, so that whoever is put into the film stays in their place. The films are drawn here out of
// coloured noise by a camera whose way is known, see moving-film.py, so it can be measured how far somebody would slide over the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { sandbox, sayYes } from './helpers.js';

const dir = sandbox();
const BROWSER = [process.env.NOSTALGIA_TEST_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (BROWSER) Object.assign(process.env, { NOSTALGIA_DRAWER: BROWSER, NOSTALGIA_DRAWER_SLOW: '1', NOSTALGIA_DRAWER_AFTER_MS: '300', NOSTALGIA_DRAWER_REST_MS: '1500' });
process.env.NOSTALGIA_SCENES = '180x320x12x1';
process.env.NOSTALGIA_LOCAL_DIR = path.join(dir, 'local');
const { createServer } = await import('../server.js');
const { prepare } = await import('../src/animate/convert.js');
const { stillAt } = await import('../src/composite/film.js');
const { narratorPython } = await import('../src/local.js');
const { kitDir } = await import('../src/shelf.js');
const { getProject, projectDir } = await import('../src/storage.js');
const { alongFilm, goAlong, levelAt, movesItself, stayBehind, takeOf, tipFor } = await import('../public/composite/along.js');
const { checkPlan } = await import('../public/composite/check.js');
const { cropOf, eyesAt, pictureAt, startsOf, toGroundFrom, toPicture, toPictureFrom } = await import('../public/composite/moves.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { blankScene, cleanScene, joinFilm, placeNew, planOf } = await import('../public/composite/plan.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); server.closeAllConnections(); });
const FF = process.env.FFMPEG_PATH || 'ffmpeg';
const python = spawnSync('python3', ['-c', 'import cv2, numpy, sys; print(sys.executable)'], { encoding: 'utf8' });
const skip = python.status === 0 ? false : 'needs a Python with OpenCV';

const ASPECT = 9 / 16;
const [W, H, FPS, SECONDS] = [270, 480, 24, 2];
const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
async function bring(file, type, name) {
  const { body: { id } } = await call('POST', '/api/library/trays', {});
  assert.equal((await call('POST', `/api/library/trays/${id}?name=${path.basename(file)}`, fs.readFileSync(file), 'application/octet-stream')).status, 201);
  const { body } = await call('PUT', `/api/library/trays/${id}`, { type, name });
  assert.equal(body.problems.length, 0, JSON.stringify(body.problems));
  return { profile: body.added[0].profile, asset: body.added[0].asset.id };
}
const run = (cmd, args) => new Promise((resolve, reject) => { let out = ''; const c = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'] }); c.stdout.on('data', (d) => { out += d; }); c.on('exit', (code) => (code ? reject(new Error(`${cmd}: ${code}`)) : resolve(out))); });

// A red block that stands on the ground, in a picture without a background.
const block = path.join(dir, 'block.png');
{
  const pixels = Buffer.alloc(200 * 400 * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([230, 20, 30, 255], i);
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '200x400', '-i', '-', '-frames:v', '1', block], { input: pixels }).status, 0);
}
const red = await bring(block, 'prop', 'Block');
// The films, with where their camera really was in every picture.
const films = {};
if (!skip) {
  // Not a link: a Python in an environment of its own would not find its packages then.
  fs.mkdirSync(path.dirname(narratorPython()), { recursive: true });
  fs.writeFileSync(narratorPython(), `#!/bin/sh\nexec '${python.stdout.trim()}' "$@"\n`, { mode: 0o755 });
  await Promise.all(['walk', 'turn', 'still', 'cut'].map(async (kind) => {
    const raw = path.join(dir, `${kind}.rgb`);
    const said = await run('python3', [new URL('./moving-film.py', import.meta.url).pathname, JSON.stringify({ kind, out: raw, seconds: SECONDS, fps: FPS, width: W, height: H, view: 60 })]);
    await run(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', String(FPS), '-i', raw, '-c:v', 'libx264', '-crf', '12', '-pix_fmt', 'yuv420p', path.join(dir, `${kind}.mp4`)]);
    fs.rmSync(raw);
    films[kind] = { eyes: JSON.parse(said).eyes.map(([x, y, z, yaw, pitch, roll]) => ({ x, y, z, yaw, pitch, roll })) };
  }));
  for (const kind of Object.keys(films)) films[kind].place = await bring(path.join(dir, `${kind}.mp4`), 'place', `Film ${kind}`);
}
const REAL = { horizon: 0.5, across: 0.5, eye: 1.6, fov: 60 }; // the lens that drew them
const make = async (kind, uses = [red]) => { const { status, body } = await call('POST', '/api/composites', { title: kind, uses, background: films[kind].place }); assert.equal(status, 201, JSON.stringify(body)); return body; };
const sceneOf = (id) => getProject(id).scenes[0].composite;
const wayOf = async (project) => {
  for (let i = 0; i < 200; i += 1) {
    const { status, body } = await call('POST', `/api/projects/${project.id}/composite/follow`, { asset: project.scenes[0].composite.background.asset, horizon: 0.42 });
    assert.equal(status, 200, JSON.stringify(body));
    if (body.way) return body.way;
    assert.ok(body.at >= 0 && body.at <= 1);
  }
  throw new Error('It took too long.');
};
// How far the feet of somebody slide who stands on the ground of the film: for many spots and every picture, in parts of the width of the picture.
function slides(plan, eyes, { from = 0, to = eyes.length - 1 } = {}) {
  const off = [];
  const mine = (i) => eyesAt(plan.camera, (i - from + 0.5) / FPS, plan.seconds);
  for (const first of [from, Math.round((from + to) / 2), to]) for (const x of [0.2, 0.5, 0.8]) for (const y of [0.6, 0.72, 0.9]) {
    const spot = toGroundFrom(REAL, eyes[first], x, y, ASPECT);
    const found = toGroundFrom(plan.view, mine(first), x, y, ASPECT);
    for (let i = from; i <= to; i += 1) {
      const p = toPictureFrom(REAL, eyes[i], spot, ASPECT);
      if (p.away < 0.4 || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) continue;
      const q = toPictureFrom(plan.view, mine(i), found, ASPECT);
      off.push(Math.hypot(p.x - q.x, (p.y - q.y) / ASPECT));
    }
  }
  off.sort((a, b) => a - b);
  return { most: off.at(-1), usually: off[Math.floor(off.length * 0.95)], many: off.length };
}
const about = {}; // what was found for every film

test('the app works out how the camera of a film moves, and who stands in it does not slide over the ground', { skip, timeout: 240_000 }, async (t) => {
  const kinds = ['walk', 'turn', 'still', 'cut'];
  const made = await Promise.all(kinds.map((k) => make(k)));
  assert.deepEqual(made.map((p) => p.scenes[0].composite.camera), kinds.map(() => ({ kind: 'film', much: 1 })), 'along with the film by itself');
  assert.ok(made.every((p) => p.scenes[0].composite.things[0].loose), 'its place was only chosen by the app');
  const files = (id) => { const now = getProject(id); const { id: film, made: { file } } = now.kit[now.scenes[0].composite.background.asset]; return createHash('sha256').update(fs.readFileSync(path.join(kitDir(projectDir(id), film), file))).digest('hex'); };
  const before = made.map((p) => files(p.id));
  const ways = await Promise.all(made.map(wayOf));
  kinds.forEach((kind, i) => {
    const film = getProject(made[i].id).kit[made[i].scenes[0].composite.background.asset];
    assert.equal(film.way.key, ways[i].key, 'kept with the film in the video');
    const scene = joinFilm(sceneOf(made[i].id), { ...getProject(made[i].id).kit });
    about[kind] = { id: made[i].id, way: ways[i], film, scene, plan: planOf(getProject(made[i].id), cleanScene(scene)) };
    assert.equal(files(made[i].id), before[i], 'the film itself is never changed');
  });
  assert.deepEqual(kinds.map((k) => about[k].way.takes.map((x) => x.kind)), [['way'], ['turns'], ['still'], ['way', 'way']]);
  assert.deepEqual(about.cut.way.takes.map((x) => [x.from, x.to]), [[0, 23], [24, 47]]);
  assert.ok(['walk', 'cut'].every((k) => about[k].way.takes.every((x) => x.ground)), 'the ground was seen');
  for (const kind of ['walk', 'turn', 'still']) {
    const { most, usually, many } = slides(about[kind].plan, films[kind].eyes);
    t.diagnostic(`${kind}: ${many} times looked, 95 of 100 within ${(usually * 1080).toFixed(1)} points of 1080, most ${(most * 1080).toFixed(1)}`);
    assert.ok(usually < 0.006 && most < 0.015, `${kind} slides by ${usually} and ${most} of the width`);
  }
});

test('of a film with a cut the part is taken in which the scene begins, and the app says where the cut comes', { skip }, () => {
  const { film, scene, id, way } = about.cut;
  const video = getProject(id);
  assert.equal(about.cut.plan.camera.cut, 1);
  assert.equal(checkPlan(about.cut.plan).found.filter((f) => f.kind === 'cut in the film').length, 1);
  const later = cleanScene({ ...scene, seconds: 1, background: { ...scene.background, from: 1.01 } });
  const plan = planOf(video, later);
  assert.equal(plan.camera.cut, undefined);
  assert.deepEqual(plan.camera.eyes.length, way.takes[1].eyes.length);
  const { most } = slides(plan, films.cut.eyes, { from: 24, to: 46 });
  assert.ok(most < 0.015, `slides by ${most}`);
  assert.ok(movesItself(film.way, later.background));
  assert.equal(takeOf(film.way, { from: 9, loop: 'once' }).from, 24, 'the last picture stays');
});

test('whoever is drawn into the film is seen where they would really stand', { skip: skip || (BROWSER ? false : 'needs a browser'), timeout: 120_000 }, async () => {
  const { id, film } = about.walk;
  const [w, h] = [180, 320];
  // On the ground at one point of the first picture, and from there on wherever that spot of the ground is.
  const start = eyesAt(about.walk.plan.camera, 0, SECONDS);
  const spot = toGroundFrom(about.walk.plan.view, start, 0.56, 0.62, ASPECT);
  const real = toGroundFrom(REAL, films.walk.eyes[0], 0.56, 0.62, ASPECT);
  const project = getProject(id);
  project.scenes[0].composite = cleanScene({ ...about.walk.scene, things: about.walk.scene.things.map((x) => ({ ...x, tall: 1, keys: [{ t: 0, ...spot }] })) });
  for (const i of [0, 20, 40]) {
    const file = await stillAt(project, (i + 0.5) / FPS, path.join(dir, `block-${i}.png`), { width: w, height: h, only: 'things' });
    const pixels = spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']).stdout;
    let [left, right, low, high] = [w, 0, 0, h];
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const o = (y * w + x) * 4; if (pixels[o + 3] > 200 && pixels[o] > 60) { left = Math.min(left, x); right = Math.max(right, x + 1); low = Math.max(low, y + 1); high = Math.min(high, y); } }
    const [foot, head] = [0, 1].map((above) => toPictureFrom(REAL, films.walk.eyes[i], { ...real, above }, ASPECT));
    near((left + right) / 2 / w, foot.x, 0.012, `picture ${i}, to the side`);
    near(low / h, foot.y, 0.012, `picture ${i}, its foot`);
    near(high / h, head.y, 0.02, `picture ${i}, its head`);
  }
  assert.equal(film.kind, 'clip');
});

test('the library remembers the way, so the next video goes along at once', { skip }, async () => {
  const again = await make('walk');
  const { camera, things } = again.scenes[0].composite;
  assert.deepEqual(camera, { kind: 'film', much: 1, of: about.walk.way.key });
  assert.ok(!things[0].loose);
  const listed = (await call('GET', '/api/library')).body.find((p) => p.id === films.walk.place.profile).assets[0];
  assert.equal(listed.way.key, about.walk.way.key);
  assert.ok(!listed.newer, 'and it is no other file by that');
  // Somebody new stands where they are seen for most of the time.
  const plan = planOf(getProject(again.id), sceneOf(again.id));
  const seen = Array.from({ length: 24 }, (_, i) => (i / 24) * SECONDS).filter((t) => { const p = toPictureFrom(plan.view, eyesAt(plan.camera, t, SECONDS), things[0].keys[0], ASPECT); return p.away > 0.5 && p.x > 0 && p.x < 1 && p.y < 1; });
  assert.ok(seen.length >= 20, `seen in ${seen.length} of 24 moments`);
});

test('a video that nobody has opened finds out by itself before it is made', { skip: skip || (BROWSER ? false : 'needs a browser'), timeout: 240_000 }, async () => {
  // The same film as a file that the library does not know yet.
  const file = path.join(dir, 'turn-again.mp4');
  await run(FF, ['-y', '-v', 'error', '-i', path.join(dir, 'turn.mp4'), '-t', '1.5', '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', file]);
  films.again = { place: await bring(file, 'place', 'Film again') };
  const { id, scenes: [{ id: scene }] } = await make('again');
  assert.equal(sceneOf(id).camera.of, undefined);
  const before = getProject(id);
  const steps = new Set();
  const filmed = async () => {
    assert.ok((await call('POST', `/api/projects/${id}/runs`, { kind: 'clip', sceneId: scene })).status < 300);
    for (let i = 0; i < 1500; i += 1) {
      const now = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
      if (now) steps.add(now.step);
      if (now && !['queued', 'running'].includes(now.status)) { assert.equal(now.status, 'done', now.error); return; }
      await new Promise((r) => { setTimeout(r, 60); });
    }
  };
  await filmed();
  if (await sayYes(id)) await filmed(); // first it shows the picture beside the originals
  assert.ok([...steps].some((s) => /camera of your film/.test(s)), [...steps].join(', '));
  const kept = getProject(id);
  const film = kept.kit[kept.scenes[0].composite.background.asset];
  assert.equal(film.way.takes[0].kind, 'turns');
  assert.equal(kept.scenes[0].composite.camera.of, film.way.key);
  const [clip] = (await call('GET', `/api/projects/${id}`)).body.media[scene].clips;
  assert.ok(clip.file && !clip.old, 'and the clip shows what the scene is now');
  // The same for the video AI. A longer scene becomes two clips, and when the second one begins, the camera of the film has turned away already. So what
  // is said about it must not be about a camera that stands still, only because nobody has followed the film before.
  assert.equal(before.kit[before.scenes[0].composite.background.asset].way, undefined);
  const told = [];
  for (const p of [before, kept]) {
    const [s] = p.scenes;
    Object.assign(s, { durationSec: 8, composite: { ...s.composite, seconds: 8, things: [{ ...s.composite.things[0], loose: undefined, keys: [{ t: 0, side: 0, far: 4 }] }] } });
    await prepare(p, { twins: false });
    told.push(p.animate.parts.map(({ words, knows }) => [words.visual, knows.who.map((w) => w.seen)]));
  }
  assert.deepEqual(told[0], told[1]);
  assert.notEqual(told[0][0][0], told[0][1][0], told[0].join(' '));
});

// ---------- Without a film ----------
// A way that somebody could walk: two metres ahead, half a metre to the side, and the head turns.
const eyes = Array.from({ length: 48 }, (_, i) => { const k = i / 47; return [0.5 * k, -0.02 * Math.abs(Math.sin(k * 9)), 2 * k, 10 * k, -6 + 3 * k, k]; });
const film = { id: 'f', kind: 'clip', name: 'Film', width: W, height: H, seconds: 2, frames: 48, loop: 'once', made: { file: 'made.frames', list: 'made.json' }, original: [{ file: 'f.mp4' }], way: { key: 'k1', each: 1 / 24, takes: [{ from: 0, to: 47, kind: 'way', eyes, view: 60, horizon: 0.41, ground: true, off: 0.2, fits: 1 }] } };
const disc = { id: 'd', kind: 'picture', width: 400, height: 800, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, original: [{ file: 'd.png' }], from: { name: 'Disc', type: 'prop' } };
const kit = { f: film, d: disc };
const scene = (more = {}) => cleanScene({ ...blankScene(), seconds: 2, background: { asset: 'f' }, camera: { kind: 'film', of: 'k1' }, ...more });
const thing = (more = {}) => ({ id: 't1', asset: 'd', name: 'Disc', tall: 1, keys: [{ t: 0, side: 0.4, far: 6 }], ...more });

test('a part of the film that is shown larger shows the same spot of the ground at the same point of the film', () => {
  const whole = alongFilm(scene(), film);
  const part = alongFilm(scene({ background: { asset: 'f', zoom: 1.7, x: 0.4, y: 0.65 } }), film);
  const [x, y, w, h] = cropOf({ zoom: 1.7, x: 0.4, y: 0.65 }, [W, H], ASPECT);
  for (const t of [0, 0.7, 1.9]) for (const spot of [{ side: 0, far: 5 }, { side: -1, far: 9, above: 1 }]) {
    const p = toPictureFrom(whole.view, eyesAt(whole.camera, t, 2), spot, ASPECT);
    const q = toPictureFrom(part.view, eyesAt(part.camera, t, 2), spot, ASPECT);
    near(x + q.x * w, p.x, 1e-3); near(y + q.y * h, p.y, 1e-3);
  }
  // Eyes that are twice as high walk twice as far in the same film, and everybody in it is seen at the same point when they are twice as far away.
  const tall = alongFilm(scene({ view: { horizon: 0.4, eye: 3.2, fov: 50 } }), film);
  const [p, q] = [toPictureFrom(whole.view, eyesAt(whole.camera, 1.5, 2), { side: 0.5, far: 5 }, ASPECT), toPictureFrom(tall.view, eyesAt(tall.camera, 1.5, 2), { side: 1, far: 10 }, ASPECT)];
  near(p.x, q.x, 1e-3); near(p.y, q.y, 1e-3);
  assert.equal(alongFilm(scene({ camera: { kind: 'film', of: 'another' } }), film), null, 'only with the way in which everybody has their place');
  assert.equal(planOf({ id: 'v', kit }, scene({ camera: { kind: 'film' } })).camera.kind, 'still', 'it stands still until that is known');
});

test('every picture of a film is shown in its own moment, also when the times of its pictures were rounded', () => {
  // With so few digits, 23.976 pictures a second look like 24, and 59.94 like 60. That is one picture in more than ten seconds.
  const usual = [8, 12, 24, 25, 30 / 1.001, 30, 50, 60];
  for (const [round, all] of [[1e4, usual], [1e6, [...usual, 24 / 1.001, 60 / 1.001]]]) for (const fps of all) {
    const [seconds, each] = [15, Math.round((1 / fps) * round) / round];
    const count = Math.round(seconds * fps);
    const film = startsOf(each, count);
    for (let i = 0; i < count; i += 1) assert.equal(pictureAt(film, i / fps, 'once'), i, `${fps} pictures a second, picture ${i}`);
    assert.equal(pictureAt(film, seconds + 9, 'once'), count - 1);
    assert.equal(pictureAt(film, count / fps, 'again'), 0, 'and from the beginning again');
    assert.equal(pictureAt(film, (count + 3) / fps, 'again'), 3);
    assert.equal(pictureAt(film, (count + 2.5) / fps, 'back'), count - 3);
  }
  // Pictures that stay for different times, as in a drawn animation.
  assert.deepEqual(startsOf([0.3, 0.1, 0.5]), { starts: [0, 0.3, 0.4], long: 0.9 });
});

test('the film plays slower, begins later and repeats, and the camera goes along', () => {
  const at = (more, t) => { const { camera } = alongFilm(scene({ background: { asset: 'f', ...more } }), film); return eyesAt(camera, t, 2).z; };
  const z = (i) => eyes[i][2];
  near(at({}, 1.01), z(24), 1e-3);
  near(at({ speed: 0.5 }, 1.01), z(12), 1e-3);
  near(at({ from: 0.5 }, 1.01), z(36), 1e-3);
  near(at({ from: 1.5, loop: 'again' }, 1.01), z(12), 1e-3);
  near(at({ from: 1.5, loop: 'once' }, 1.01), z(47), 1e-3);
});

test('the ground can be tipped by hand, and ends where somebody wants it', () => {
  const { view, camera } = alongFilm(scene(), film);
  const now = eyesAt(camera, 0, 2);
  const tip = tipFor(view, now, 0.55);
  const after = alongFilm(scene({ camera: { kind: 'film', of: 'k1', tip } }), film);
  near(levelAt(after.view, eyesAt(after.camera, 0, 2)).horizon, 0.55, 2e-3);
  // Far away on the ground is just below that line.
  const far = toPictureFrom(after.view, eyesAt(after.camera, 0, 2), { side: 0, far: 79 }, ASPECT);
  assert.ok(far.y > 0.55 && far.y < 0.57, `${far.y}`);
});

test('whoever stood in the scene before keeps their point of the picture, and gets it back with another camera', () => {
  const before = scene({ camera: { kind: 'film' }, things: [thing({ keys: [{ t: 0, side: -0.5, far: 4 }, { t: 1.5, side: 0.6, far: 7 }] })] });
  const after = cleanScene(goAlong(before, film));
  assert.equal(after.camera.of, 'k1');
  const plan = planOf({ id: 'v', kit }, after);
  before.things[0].keys.forEach((k, i) => {
    const [p, q] = [toPicture(before.view, k, ASPECT), toPictureFrom(plan.view, eyesAt(plan.camera, k.t, 2), after.things[0].keys[i], ASPECT)];
    near(q.x, p.x, 1e-3); near(q.y, p.y, 1e-3);
  });
  const back = cleanScene(stayBehind(after, film, { kind: 'breath', much: 1 }));
  assert.deepEqual([back.camera, back.view], [{ kind: 'breath', much: 1 }, before.view]);
  back.things[0].keys.forEach((k, i) => { near(k.side, before.things[0].keys[i].side, 0.02); near(k.far, before.things[0].keys[i].far, 0.03); });
  assert.equal(goAlong(after, film), after, 'nothing is done twice');
});

test('who was only put there by the app gets a place that fits, and who was moved by somebody stays', () => {
  const plain = { ...film, way: undefined };
  const s = scene({ camera: { kind: 'film' } });
  for (let i = 0; i < 3; i += 1) s.things.push(placeNew(s, { ...disc, tall: 1.4 }, { film: plain }));
  assert.ok(cleanScene(s).things.every((x) => x.loose));
  delete s.things[1].loose; // somebody has dragged it
  const kept = goAlong({ ...s, things: [s.things[1]] }, film).things[0].keys;
  const next = joinFilm(s, kit);
  assert.deepEqual(next.things.map((x) => x.id), ['t1', 't2', 't3']);
  assert.deepEqual(next.things[1].keys, kept);
  assert.ok(next.things.every((x) => !x.loose));
  const plan = planOf({ id: 'v', kit }, cleanScene(next));
  for (const x of [next.things[0], next.things[2]]) for (const t of [0, 1, 1.95]) {
    const p = toPictureFrom(plan.view, eyesAt(plan.camera, t, 2), x.keys[0], ASPECT);
    assert.ok(p.away > 0.5 && p.x > 0 && p.x < 1 && p.y < 1, `${x.id} is seen at ${t}: ${JSON.stringify(p)}`);
  }
  const [a, , b] = next.things.map((x) => x.keys[0]);
  assert.ok(Math.hypot(a.side - b.side, a.far - b.far) > 0.8, 'not in the middle of each other');
});

test('the app says when the scene does not go along, and when something stands in the way', () => {
  const kinds = (s) => checkPlan(planOf({ id: 'v', kit }, s)).found.map((f) => f.kind);
  assert.ok(!kinds(scene({ things: [thing()] })).some((k) => ['film moves', 'through you'].includes(k)));
  assert.ok(kinds(scene({ camera: { kind: 'breath' }, things: [thing()] })).includes('film moves'));
  assert.ok(kinds(scene({ things: [thing({ keys: [{ t: 0, side: 0.25, far: 1 }] })] })).includes('through you'));
  const calm = { ...film, way: { ...film.way, takes: [{ ...film.way.takes[0], kind: 'still' }] } };
  assert.ok(!checkPlan(planOf({ id: 'v', kit: { ...kit, f: calm } }, scene({ camera: { kind: 'breath' }, things: [thing()] }))).found.some((f) => f.kind === 'film moves'));
});

test('the next scene goes on in the film where this one ends', () => {
  const video = { id: 'v', kit: { ...kit, f: { ...film, seconds: 2 } } };
  const first = scene({ seconds: 1, things: [thing()] });
  const next = onwardFrom(video, first);
  assert.deepEqual([next.background.from, next.seconds, next.camera], [1, 1, { kind: 'film', much: 1, of: 'k1' }]);
  assert.deepEqual(next.things[0].keys, first.things[0].keys, 'and everybody keeps their place in it');
  const [a, b] = [first, next].map((s) => planOf(video, s));
  const [end, begin] = [eyesAt(a.camera, 0.999, 1), eyesAt(b.camera, 0.03, 1)];
  assert.ok(Math.hypot(end.x - begin.x, end.z - begin.z) < 0.1, 'the camera goes on from there');
});

test('only films can be followed, and a computer without the needed part says what to do', async () => {
  const { body } = await call('POST', '/api/composites', { title: 'One colour', uses: [red], background: { colour: '#445566' } });
  const asked = await call('POST', `/api/projects/${body.id}/composite/follow`, { asset: red.asset });
  assert.equal(asked.status, 400);
  assert.match(asked.body.error, /Only the camera of a film/);
  assert.equal(body.scenes[0].composite.camera.kind, 'breath');
});
