// A film in one take in which the viewer walks up to the hero: the pictures that it goes through, painted before anything is filmed, the
// clips between them, and the way back to the film from before.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox, yesTo } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';

const dir = sandbox();
const tools = fakeTools(dir, '{}');
const comfy = await fakeComfy(dir);
const { createServer } = await import('../server.js');
const { aimPrompt, looksOf, storyOf, wordsFor } = await import('../src/one-take-story.js');
const { inWords, judgeClip } = await import('../src/clip-check.js');
const { looksRight, paintAim } = await import('../src/key-pictures.js');
const { colourLike } = await import('../src/pixels.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); comfy.close(); });

async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const get = async (id) => (await call('GET', `/api/projects/${id}`)).body;
async function finished(id) {
  for (const until = Date.now() + 240000; Date.now() < until;) {
    const run = (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
    if (!['queued', 'running'].includes(run.status)) {
      if (run.status !== 'done') return run;
      if (!(await get(id)).toApprove.length) { if (await yesTo(id, call)) continue; return run; } // the first picture beside the originals, see src/approval
      await call('POST', `/api/projects/${id}/parts/approve`, {});
    }
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error('the run never finished');
}
const ff = (...args) => { const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
const draw = (name, size, back, ...boxes) => {
  const file = path.join(dir, `${name}.png`);
  ff('-f', 'lavfi', '-i', `color=${back}:s=${size}`, '-vf', boxes.map(([c, x, y, w, h]) => `drawbox=${x}:${y}:${w}:${h}:${c}:fill`).join(','), '-frames:v', '1', file);
  return file;
};
const colourAt = (file, second, x, y) => [...spawnSync('ffmpeg', ['-v', 'error', '-ss', String(second), '-i', file, '-vf', `crop=40:40:${x}:${y},scale=1:1:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout];
const jobs = (from = 0) => comfy.log.slice(from).map((g) => Object.values(g).find((n) => /Runner(Generate|Edit)|NostalgiaEdit|LTX2MLXGenerate|NostalgiaTake/.test(n.class_type)));
const made = (from) => jobs(from).map((j) => j.class_type.replace(/RunnerEdit|NostalgiaEdit/, 'paint').replace('LTX2MLXGenerate', 'film').replace('NostalgiaTake', 'film to the end'));

// ---------- The words ----------
const LOOKS = 'a cartoon man with a red cap, a green striped jumper, brown trousers and yellow boots';
const hill = {
  id: 'x', idea: 'Gus ran out of gas on a hill and I bring him the fuel can', options: { kind: 'nostalgia', light: 'red' },
  uses: [{ type: 'character', name: 'Gus', description: LOOKS, pictures: [] }, { type: 'vehicle', name: 'Old Truck' }, { type: 'prop', name: 'Fuel can', description: '' }],
  scenes: [{ visual: 'HERO sits at the steering wheel of the Old Truck, about four metres away on a hillside. The viewer\'s two hands hold the Fuel can.', motion: '' }],
};
const outside = { ...hill, scenes: [{ visual: 'HERO stands on a hillside.', motion: '' }] };

test('the camera walks up to somebody who stays where he is, and the video model hears of nobody else', () => {
  const parts = storyOf(hill, { brings: true });
  assert.deepEqual(parts.map((p) => [p.id, p.ends, p.walks, p.holds]), [
    ['near', 'enlarged', true, false], ['wow', 'look', false, false], ['gets', 'thing', false, true], ['glad', 'look', false, true], ['wave', 'first', true, true]]);
  assert.match(parts[0].text, /^You walk up to Gus, who sits all alone in the Old Truck/);
  for (const project of [hill, outside]) {
    for (const { id } of parts) {
      const words = wordsFor(project, id, { brings: true });
      assert.doesNotMatch(words, /viewer|\byou\b|\byour\b|HERO|Gus|fuel can|undefined|null|footstep|laugh|sigh/i, id);
      assert.ok(words.split(/\s+/).length < 200, `${id} is short enough`);
      assert.match(words, /The only sound is soft wind\.$/);
      assert.equal(/jerrycan/.test(words), ['gets', 'glad', 'wave'].includes(id), `${id} and the can`);
      assert.equal(/camera standing completely still/.test(words), id === 'gets', `${id} and the camera`);
      assert.equal(/its door closed/.test(words), project === hill, 'the door');
    }
  }
  assert.match(wordsFor(hill, 'near', { brings: true }), /The camera dollies forward .* until it is right in front of him\. He sits at the wheel of the parked old truck/);
  assert.match(wordsFor(outside, 'wave', { brings: true }), /dollies backward .* until he is seen from head to feet/);
  // Behind a door the bottom edge of the picture is out of reach.
  for (const back of [false, true]) {
    assert.match(wordsFor(hill, 'gets', { brings: true, back }), /leans out over the closed door and (reaches down in front of it|lets the jerrycan down)/);
    assert.match(wordsFor(outside, 'gets', { brings: true, back }), /below the bottom edge of the picture/);
  }
  // Without a picture to end on, the camera had better stay.
  assert.match(wordsFor(hill, 'glad', { brings: true, free: true }), /camera standing completely still/);
  // Without a can there is no handover, and nobody holds one.
  assert.deepEqual(storyOf(hill).map((p) => p.id), ['near', 'wow', 'glad', 'wave']);
  for (const { id } of storyOf(hill)) assert.doesNotMatch(wordsFor(hill, id), /jerrycan|below the bottom edge/);
});

test('nobody who sits behind a door is painted with legs', () => {
  assert.equal(looksOf(hill, { seated: true }), 'a cartoon man with a red cap, a green striped jumper');
  const gus = (description, seated = true) => looksOf({ ...hill, uses: [{ ...hill.uses[0], description }] }, { seated });
  assert.equal(gus('blue jeans, a red plaid shirt and big brown leather boots, a round nose'), 'a red plaid shirt, a round nose');
  assert.equal(gus('blue jeans and a red shirt'), 'a red shirt');
  assert.equal(gus('boots'), null);
  assert.equal(gus('a coat over his trousers', false), 'a coat over his trousers');
  for (const id of ['near', 'wow', 'gets', 'glad', 'wave']) {
    const [inside, stands] = [hill, outside].map((p) => aimPrompt(p, id, { brings: true, hero: true }));
    assert.match(inside, /^Image 1 is a frame of a film/);
    for (const words of [inside, stands]) assert.doesNotMatch(words, /Gus|HERO|viewer|\byou\b|undefined|null|fuel can/i, id);
    assert.doesNotMatch(inside, /trousers|boots/);
    assert.match(inside, /old truck with its closed door/);
    assert.doesNotMatch(stands, /truck|door/);
    assert.equal(/image 2/.test(inside), ['near', 'gets', 'wave'].includes(id));
    assert.equal(/one can in the picture/.test(inside), ['gets', 'glad', 'wave'].includes(id));
  }
  for (const id of ['near', 'wow', 'glad', 'wave']) assert.doesNotMatch(aimPrompt(hill, id), /image 2|\bcan\b(?!'t)/, id);
});

// ---------- Watching a clip ----------
test('while the camera walks the place may change, but it has to arrive, and a door may not vanish in between', () => {
  const face = { x: 0.4, y: 0.3, w: 0.2, h: 0.18, sure: 0.9, skin: 0.2, other: 0.6 };
  const wrong = (change, part) => judgeClip({ hero: face, frames: Array.from({ length: 30 }, (_, i) => ({ faces: [face], place: 1, step: 1, ...change(i) })) }, part).problems;
  const walks = (i) => ({ place: 1 - i * 0.02, step: 0.8, end: i > 27 ? 0.95 : 0.4 });
  assert.deepEqual(wrong(walks, { walks: true }), []);
  assert.deepEqual(wrong(walks, {}).map((p) => p.what), ['jump']);
  assert.deepEqual(wrong((i) => ({ ...walks(i), step: i === 12 ? 0.4 : 0.9 }), { walks: true }), [{ what: 'jump', weight: 90, at: 2 }]);
  const [lost] = wrong(() => ({ end: 0.5 }), { walks: true });
  assert.deepEqual(lost, { what: 'misses', weight: 50, at: 4.8 });
  assert.equal(inWords(lost, 'Gus'), 'it does not end the way it should');
  const [door] = wrong((i) => ({ patch: i > 8 && i < 19 ? 12 : 1 }));
  assert.deepEqual(door, { what: 'scene', weight: 5, at: 1.5 });
  assert.equal(inWords(door, 'Gus'), 'something around Gus may look different for a while at 1.5 seconds');
});

const able = spawnSync('python3', ['-c', 'import cv2; assert int(cv2.__version__.split(".")[0]) >= 5']).status === 0;
// What the script says about pictures. ends: the last of them, when nothing else is given.
const look = (files, more = {}) => JSON.parse(spawnSync('python3', [path.join(import.meta.dirname, '..', 'scripts', 'look_at_clip.py')], { encoding: 'utf8', maxBuffer: 2 ** 24, input: JSON.stringify({ model: path.join(import.meta.dirname, '..', 'models', 'face_detection_yunet_2023mar.onnx'), hero: files[0], frames: files, ends: files.at(-1), second: 6, ...more }) }).stdout.trim().split('\n').pop()).frames;
test('a part of the picture that turns into something else for a second is found, and a camera that creeps closer is not', { skip: !able && 'this computer has no OpenCV 5' }, () => {
  const [place, hurt] = [path.join(dir, 'place.png'), path.join(dir, 'hurt.png')];
  ff('-f', 'lavfi', '-i', 'color=0x506070:s=576x1024', '-vf', "geq=lum='110+60*sin(X/23)*cos(Y/31)+30*sin(X/7+Y/11)':cb='120+20*sin(Y/90)':cr=140", '-frames:v', '1', place);
  ff('-i', place, '-vf', "drawbox=60:700:300:200:0x204020:fill", '-frames:v', '1', hurt);
  const list = (n) => Array.from({ length: n }, (_, i) => i);
  const frames = (hurts) => list(12).map((i) => {
    const file = path.join(dir, `f-${hurts}-${i}.png`);
    const wide = Math.round((576 * (1 + 0.07 * (i / 11))) / 2) * 2;
    ff('-i', hurts && i > 1 && i < 10 ? hurt : place, '-vf', `scale=${wide}:-2,crop=576:1024`, '-frames:v', '1', file);
    return file;
  });
  const [good, bad] = [look(frames(false)), look(frames(true))];
  assert.deepEqual(good.map((f) => f.patch), list(12).map(() => 0));
  assert.ok(bad.slice(2, 10).every((f) => f.patch > 8) && bad[0].patch === 0 && bad[11].patch === 0, String(bad.map((f) => f.patch)));
  assert.ok(good.at(-1).end > 0.95 && good[0].end > 0.8);
  assert.equal(look(frames(true), { walks: true })[5].patch, undefined);
});

// A face as the finder knows it, drawn with OpenCV: the colours of the skin and the cap, and how light the picture is.
const FACE = `
import cv2, json, sys
import numpy as np
for name, skin, cap, light in json.loads(sys.argv[1]):
    y, x = np.mgrid[0:1024, 0:576]
    base = 120 + 60 * np.sin(x / 23) * np.cos(y / 31) + 30 * np.sin(x / 7 + y / 11) + x / 12
    im = np.clip(np.dstack([base * 0.7, base * 0.8, base]), 0, 255).astype(np.uint8)
    dark = lambda k: tuple(int(v * k) for v in skin)
    cv2.ellipse(im, (288, 760), (200, 200), 0, 180, 360, (60, 120, 60), -1)
    cv2.rectangle(im, (250, 520), (326, 620), dark(0.85), -1)
    cv2.ellipse(im, (288, 420), (105, 140), 0, 0, 360, skin, -1)
    cv2.ellipse(im, (288, 330), (112, 75), 0, 180, 360, cap, -1)
    for at in (246, 330):
        cv2.ellipse(im, (at, 405), (19, 11), 0, 0, 360, (245, 245, 245), -1)
        cv2.circle(im, (at, 405), 9, (40, 40, 60), -1)
        cv2.ellipse(im, (at, 380), (26, 8), 0, 180, 360, (30, 40, 60), 6)
    cv2.line(im, (288, 410), (280, 455), dark(0.75), 5)
    cv2.line(im, (280, 455), (298, 458), dark(0.7), 5)
    cv2.ellipse(im, (288, 497), (36, 13), 0, 0, 360, (70, 70, 170), -1)
    im = cv2.GaussianBlur(im, (0, 0), 3).astype(float) * light
    cv2.imwrite(name, np.clip(im, 0, 255).astype(np.uint8))
`;
const faces = (...all) => { const r = spawnSync('python3', ['-c', FACE, JSON.stringify(all.map(([name, ...rest]) => [path.join(dir, `${name}.png`), ...rest]))], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return all.map(([name]) => path.join(dir, `${name}.png`)); };

test('the hero may also look as in the picture that the clip goes to, but not like somebody else', { skip: !able && 'this computer has no OpenCV 5' }, () => {
  const [hero, close, stranger] = faces(['hero', [140, 175, 225], [160, 60, 40], 1], ['close', [120, 140, 235], [150, 70, 60], 1], ['stranger', [120, 175, 150], [60, 160, 40], 1]);
  const far = (more) => look([hero, close, stranger], { hero, ends: undefined, ...more }).map((f) => f.faces[0].other);
  const [first, painted, other] = far();
  assert.ok(first < 0.1 && painted > 0.7 && other > 1, String([first, painted, other]));
  const [again, now, still] = far({ ends: close });
  assert.ok(again < 0.1 && now < 0.1 && still === other, String([again, now, still]));
});

test('of a painted picture only what is clearly wrong is turned down', () => {
  const face = { x: 0.4, y: 0.3, w: 0.2, h: 0.18, sure: 0.9, skin: 0.2, other: 0.6 };
  const right = (before, now, place = 0.95) => looksRight({ hero: face, frames: [{ faces: before, place: 1 }, { faces: now, place }] });
  assert.ok(right([face], [face]));
  assert.ok(right([], []) && right([], [face]), 'the finder does not know every face');
  assert.ok(!right([face], []), 'but a face that was there has to stay');
  assert.ok(!right([face], [face], 0.4), 'another place');
  assert.ok(!right([face], [{ ...face, x: 0.6 }]), 'another spot');
  assert.ok(!right([face], [face, { ...face, x: 0.05 }]), 'somebody else as well');
  assert.ok(!right([face], [{ ...face, wears: 1.3 }]), 'other clothes');
});

test('a painting from another spot is painted again, and the light of the evening comes back into one that is right', { skip: !able && 'this computer has no OpenCV 5' }, async () => {
  const python = path.join(process.env.NOSTALGIA_LOCAL_DIR, 'voice', 'venv', 'bin', 'python');
  fs.mkdirSync(path.dirname(python), { recursive: true });
  fs.writeFileSync(python, '#!/bin/sh\nexec python3 "$@"\n', { mode: 0o755 });
  const project = { ...hill, id: 'painting' };
  const folder = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', project.id, 'media');
  fs.mkdirSync(folder, { recursive: true });
  const [evening] = faces(['evening', [100, 130, 190], [120, 50, 40], 0.6]);
  ff('-i', evening, '-vf', 'scale=1008:1792', '-frames:v', '1', path.join(folder, 'first.png'));
  const asked = [];
  const paint = async (says, { from, seed }, raw) => {
    asked.push({ says, seed });
    // At first it is seen from the other side, and then as it should be, only that it is day.
    ff('-i', path.join(folder, from[0]), '-vf', `${asked.length === 1 ? 'hflip,' : ''}eq=gamma=1.7:saturation=0.6`, '-frames:v', '1', path.join(folder, raw));
    return { seed };
  };
  try {
    const seen = await paintAim({ project, part: { id: 'near', ends: 'enlarged', seated: true }, from: 'first.png', brings: false, paint, tell: () => {}, seed: 7 });
    assert.deepEqual(asked.map((a) => a.seed), [7, 8]);
    assert.match(asked[1].says, /once more, because the last picture was not right/);
    assert.equal(seen.made.seed, 8);
    const [then, now, day] = [seen.base, seen.file, seen.file.replace('aim-', 'aim-raw-')].map((f) => colourAt(path.join(folder, f), 0, 120, 1500));
    assert.ok(day.some((v, i) => v - then[i] > 25), `${day} ${then}`);
    assert.ok(now.every((v, i) => Math.abs(v - then[i]) < 10), `${now} ${then}`);
  } finally {
    // The other tests film without anything that looks at the clips.
    fs.rmSync(python);
  }
});

test('the evening also comes back when the view was painted a little larger, and nothing in it gets misty', async () => {
  const evening = draw('dusk', '1008x1792', '0x402018', ['0xe08030', 0, 0, 1008, 700], ['0xb04020', 0, 120, 700, 60], ['0xa03828', 260, 300, 748, 70], ['0x503048', 0, 620, 1008, 120],
    ['0x2838a0', 420, 520, 200, 90], ['0xd89878', 430, 610, 180, 190], ['0x101010', 660, 560, 40, 420], ['0x206038', 400, 800, 260, 160],
    ['0x901818', 60, 960, 948, 460], ['0x141418', 640, 1260, 320, 320], ['0xa0a0b0', 730, 1350, 140, 140]);
  const [larger, day, now] = ['larger', 'larger-day', 'larger-now'].map((name) => path.join(dir, `${name}.png`));
  ff('-i', evening, '-vf', 'scale=1050:-2,crop=1008:1792:30:10', '-frames:v', '1', larger);
  ff('-i', larger, '-vf', 'eq=gamma=1.7:saturation=0.6', '-frames:v', '1', day);
  await colourLike(day, evening, now, { width: 1008, height: 1792 }, 0.12);
  for (const [what, x, y] of [['sky', 880, 60], ['cloud', 300, 135], ['cap', 520, 555], ['face', 520, 700], ['jumper', 510, 870], ['door', 200, 1100], ['tyre', 670, 1300], ['rim', 790, 1420], ['road', 200, 1650]]) {
    const [right, pale, is] = [larger, day, now].map((file) => colourAt(file, 0, x, y));
    assert.ok(pale.some((v, i) => Math.abs(v - right[i]) > 25), `${what} was pale: ${pale}`);
    assert.ok(is.every((v, i) => Math.abs(v - right[i]) < 16), `${what}: ${is} is not ${right}`);
  }
});

// ---------- Painting and filming ----------
let id;
const take = (body) => call('PUT', `/api/projects/${id}/take`, body);
const written = () => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'project.json');
const saved = () => JSON.parse(fs.readFileSync(written(), 'utf8'));
const media = (name) => path.join(path.dirname(written()), 'media', path.basename(name));
async function go(sceneId) {
  const from = comfy.log.length;
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId })).status, 202);
  const run = await finished(id);
  assert.equal(run.status, 'done', run.error);
  return { from, made: made(from), run, take: (await get(id)).oneTake };
}
// The picture that a job got, by its place among them.
const given = (n, i) => path.join(dir, `up-${Object.values(comfy.log[n]).filter((node) => node.class_type === 'LoadImage')[i].inputs.image}`);

test('all pictures of the film are painted first, each out of the one before, and nothing is filmed', async () => {
  const profile = async (type, name, file, description = '') => {
    const { body } = await call('POST', '/api/library', { type, name, description });
    await call('POST', `/api/library/${body.id}/pictures`, fs.readFileSync(file), 'image/png');
    return body.id;
  };
  const uses = [
    await profile('character', 'Gus', draw('gus', '600x1100', 'white', ['0x2040c0', 240, 300, 110, 330], ['0xe0b090', 260, 210, 70, 90]), LOOKS),
    await profile('vehicle', 'Old Truck', draw('truck', '900x600', 'white', ['0x705030', 100, 200, 700, 260])),
    await profile('prop', 'Fuel Can', draw('can', '500x700', 'white', ['0xb01010', 100, 150, 300, 450])),
  ];
  comfy.paint = (inputs, target) => { if (/the fist/.test(inputs.prompt)) return false; ff('-f', 'lavfi', '-i', `testsrc2=s=${inputs.width}x${inputs.height}`, '-vf', 'eq=contrast=0.3', '-frames:v', '1', target); return true; };
  comfy.film = (inputs, target) => { ff('-f', 'lavfi', '-i', `color=0x3a5a1c:s=${inputs.width}x${inputs.height}:r=24:d=${inputs.num_frames / 24}`, '-f', 'lavfi', '-i', `anoisesrc=a=0.1:d=${inputs.num_frames / 24}`, '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', target); return true; };
  tools.setAnswer(JSON.stringify({ title: 'Out of gas', same: '', shots: Array.from({ length: 4 }, (_, i) => ({ title: `${i}`, picture: 'HERO waits by the Old Truck.', motion: 'HERO waves.' })) }));
  const { body } = await call('POST', '/api/projects', { idea: 'Gus ran out of gas on a hill and I bring him the Fuel Can', sceneCount: 4, uses, then: 'video', options: { kind: 'nostalgia' } });
  id = body.id;
  assert.equal((await finished(id)).status, 'done');
  const { oneTake: before } = await get(id);
  assert.deepEqual([before.way, before.next, before.unpainted, before.other], ['near', 'near', 5, null]);
  assert.deepEqual(before.parts.map((p) => p.paints), [true, false, false, false, true], 'the others need the one before them');
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: 'aim-glad' })).status, 400);

  const { made: all, from, take: now, run } = await go('aims');
  assert.deepEqual(all, Array(5).fill('paint'));
  assert.equal(run.done, 5);
  assert.deepEqual([now.unpainted, now.next, now.film], [0, 'near', null]);
  assert.ok(now.parts.every((p) => p.aim && !p.aim.plain && p.paints && !p.clip));
  const { aims } = saved().oneTake;
  const file = (part) => aims[part].versions.at(-1);
  assert.equal(file('near').from, file('wave').from, 'the goodbye is the first picture of the film again');
  for (const [part, before] of [['wow', 'near'], ['gets', 'wow'], ['glad', 'gets']]) assert.equal(file(part).from, file(before).file);
  // How many pictures the model gets: what it goes on from, and the hero or the can.
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => Object.values(comfy.log[from + n]).filter((node) => node.class_type === 'LoadImage').length), [2, 1, 2, 1, 2]);
  assert.match(jobs(from)[0].inputs.prompt, /enlarged and therefore soft/);
  assert.deepEqual([jobs(from)[0].inputs.width, jobs(from)[0].inputs.height], [1008, 1792]);
});

test('every clip goes from one of the pictures to the next, with steps while the viewer walks', async () => {
  const first = await go('near');
  assert.deepEqual(first.made, ['film to the end']);
  const [clip] = jobs(first.from);
  assert.equal(clip.inputs.prompt, wordsFor(saved(), 'near', { brings: true }));
  assert.deepEqual([first.take.next, first.take.parts[0].note, first.take.parts[0].aim.newer], ['wow', null, false]);
  const { versions: [near] } = saved().oneTake.parts.near;
  assert.equal(near.last, saved().oneTake.aims.near.versions[0].file);
  // Without the part that measures the movement here, the viewer walks all the time.
  assert.deepEqual([near.walk.from, Math.round(near.walk.to * 100) / 100, near.carries], [0.2, 4.74, true]);
  const second = await go('wow');
  assert.deepEqual(second.made, ['film to the end']);
  assert.equal(saved().oneTake.parts.wow.versions[0].walk, null);
  assert.ok(Math.abs(second.take.film.seconds - 10) < 0.1);
  // The can is laid on top of both, and gone once the hero has it.
  for (const part of ['near', 'wow']) assert.ok(colourAt(media(saved().oneTake.parts[part].versions[0].file), 1, 540, 1500)[0] > 120, part);
  const third = await go('gets');
  assert.deepEqual(third.made, ['film to the end'], 'the picture with the can is there already');
  const gets = saved().oneTake.parts.gets.versions[0];
  assert.ok(gets.gives > 0);
  assert.ok(colourAt(media(gets.file), 4, 540, 1500)[0] < 120);
});

test('a picture that is painted again takes those after it with it, and an older one brings them back', async () => {
  const [old] = (await get(id)).oneTake.parts[3].aim.versions;
  const { made: again, take: now } = await go('aim-wow');
  assert.deepEqual(again, ['paint']);
  assert.deepEqual([now.parts[1].aim.versions.length, now.parts[1].aim.newer], [2, true]);
  assert.deepEqual(now.parts.map((p) => !!p.aim), [true, true, false, false, true]);
  assert.equal(now.unpainted, 1, 'the can is filmed already, so only the thank-you is missing');
  const back = (await take({ id: 'wow', aim: now.parts[1].aim.versions[0] })).body.oneTake;
  assert.deepEqual([back.unpainted, back.parts[3].aim.versions, back.parts[1].aim.newer], [0, [old], false]);
  assert.equal((await take({ id: 'wow', aim: 'nonsense' })).status, 404);
});

test('nobody paints a look for somebody\'s own words', async () => {
  const changed = (await take({ id: 'glad', say: 'Gus nods at me' })).body.oneTake;
  assert.deepEqual([changed.parts[3].aim, changed.parts[3].paints, changed.unpainted], [null, false, 0]);
  const { made: all, from, take: now } = await go('glad');
  assert.deepEqual(all, ['film']);
  assert.match(jobs(from)[0].inputs.prompt, /camera standing completely still.*The cartoon man nods at the camera\./);
  assert.equal(now.parts[3].note, null);
});

test('the last part goes back to the first picture, and the film is finished with everything in it', async () => {
  const { made: all, from, take: now, run } = await go('wave');
  assert.deepEqual(all, ['film to the end']);
  assert.match(jobs(from)[0].inputs.prompt, /dollies backward/);
  assert.equal(run.status, 'done');
  const p = await get(id);
  assert.deepEqual([now.next, p.exports.length, p.exports[0].take, now.finished], [null, 1, 5, p.exports[0].file]);
  assert.ok(Math.abs(p.exports[0].durationSec - 25) < 0.2);
});

test('the film from before stays, and somebody can go back and forth', async () => {
  const comes = (await take({ way: 'comes' })).body.oneTake;
  assert.deepEqual([comes.way, comes.next, comes.film, comes.finished, comes.unpainted], ['comes', 'over', null, null, 0]);
  assert.deepEqual(comes.other, { way: 'near', parts: 5 });
  await go('over');
  const near = (await take({ way: 'near' })).body.oneTake;
  assert.deepEqual([near.next, near.other, !!near.finished, near.parts.every((p) => p.clip)], [null, { way: 'comes', parts: 1 }, true, true]);
  assert.ok(near.film && fs.existsSync(media(near.film.url)));
  assert.equal((await take({ way: 'nonsense' })).status, 400);
});

test('to film the rest by itself, the missing pictures are painted and looked at first', async () => {
  const p = saved();
  const { near } = p.oneTake.parts;
  fs.writeFileSync(written(), JSON.stringify({ ...p, oneTake: { way: 'near', goOn: true, parts: { near }, aims: { near: p.oneTake.aims.near } } }));
  const painted = await go('wow');
  assert.deepEqual([painted.made, painted.run.sceneId], [Array(4).fill('paint'), 'aims']);
  assert.deepEqual([painted.take.unpainted, painted.take.next], [0, 'wow']);
  const all = await go('wow');
  assert.deepEqual(all.made, Array(4).fill('film to the end'));
  assert.equal(all.take.finished, (await get(id)).exports[0].file);
});
