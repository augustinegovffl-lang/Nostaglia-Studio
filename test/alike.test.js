// Whether somebody's own character or thing still looks like the picture that they gave of it: what is measured in a picture and in a clip, what the app says
// about it, and that a finished film out of own files is really compared with them. Everybody in here is drawn by the test itself.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { sayYes } from './helpers.js';
import { noBrowser, ownLibrary } from './own-library.js';

const { dir, ok, over, add, painted } = await ownLibrary(test);
process.env.NOSTALGIA_SCENES = '360x640x12x1'; // large enough to compare something in it
const { measure, readNumbers } = await import('../src/sight/index.js');
const { isOf, looksIn, looksThen, readAlike, saying, wrongIn } = await import('../src/sight/alike.js');
const { givenAtFirst, givenIn, givenInClip } = await import('../src/sight/given.js');
const { besideOriginals, besideScene } = await import('../src/sight/beside.js');
const { nextToGiven, plannedFor } = await import('../src/inspect/gather.js');
const { inspectionOf } = await import('../src/inspect/index.js');
const { stillAt } = await import('../src/composite/film.js');
const { pointsAboard, toWhole } = await import('../public/composite/aboard.js');
const { findEye } = await import('../public/composite/find-eyes.js');
const { viewKey } = await import('../public/composite/nearer.js');
const { toPicture } = await import('../public/composite/moves.js');
const { cleanScene, planOf } = await import('../public/composite/plan.js');
const { isTurned, pointsAt } = await import('../public/composite/seen.js');
const { layersIn } = await import('../public/composite/towards.js');
const { narratorPython } = await import('../src/local.js');
const { getProject, projectDir, saveProject } = await import('../src/storage.js');
const FF = process.env.FFMPEG_PATH || 'ffmpeg';

const python = spawnSync('python3', ['-c', 'import cv2, numpy, sys; print(sys.executable)'], { encoding: 'utf8' });
const noPython = python.status !== 0 && 'Python with OpenCV is not here';
if (!noPython) { fs.mkdirSync(path.dirname(narratorPython()), { recursive: true }); fs.writeFileSync(narratorPython(), `#!/bin/sh\nexec '${python.stdout.trim()}' "$@"\n`, { mode: 0o755 }); }

// ---------- What the numbers mean ----------
const good = { size: 300, seen: 1, fits: 0.92, same: 0.98, firm: 0.95, bent: 0.001, wide: 1, tint: 1.3, colours: 0, weak: [0.9, 0.4], eyes: null, away: 0.0008, far: [0.0012, 0.4], should: 1 };
const seen = (list, more = {}) => ({ asset: 'pip', name: 'Pip', sort: 'character', made: false, marked: false, parts: [], moments: list.map((n, i) => [i / 2, n && { ...good, ...n }, null]), ...more });

test('What is wrong is only said when it lasts, and what cannot be told is left open', () => {
  assert.equal(wrongIn(good), null);
  const wrong = { other: { fits: 0.3, firm: 0.05, same: 0.2 }, part: { weak: [0.3, 0.1] }, bent: { far: [0.02, 0.1] }, wide: { wide: 1.2 }, colours: { colours: 0.4 }, unsure: { size: 40 } };
  for (const [what, numbers] of Object.entries(wrong)) assert.equal(wrongIn({ ...good, ...numbers }).what, what);
  assert.equal(wrongIn({ ...good, ...wrong.part, hidden: true }).what, 'unsure', 'a hand of the viewer may be in front of it');
  assert.equal(wrongIn({ ...good, seen: 0.2 }).what, 'unsure', 'hardly anything of it is seen');
  assert.equal(wrongIn({ ...good, colours: 0.15 }).what, 'colours', 'the app draws a file as it is');
  assert.deepEqual([wrongIn({ ...good, colours: 0.15 }, true), wrongIn({ ...good, colours: 0.3 }, true).what], [null, 'colours'], 'an AI never meets a colour exactly');

  const same = readAlike(seen([{}, {}, {}, {}]));
  assert.deepEqual([same.state, same.kept, same.of], ['same', 4, 4]);
  assert.match(same.text, /^Pip looks like your picture: the same lines, proportions and colours at all 4 moments/);
  // In the light of an evening the colours are the same, and look quite different. Whoever reads that has to know it.
  assert.equal(readAlike(seen([{ bright: 0.3, red: 1.9 }, { bright: 0.28, red: 1.8 }, { bright: 0.9, red: 1 }])).text, 'Pip looks like your picture: the same lines and proportions at all 3 moments that were compared, and the same colours in the light of this place, which makes them darker and redder.');
  assert.match(readAlike(seen([{ bright: 1.6, red: 0.5 }])).text, /which makes them brighter and bluer\.$/);
  assert.match(readAlike(seen([{ bright: 0.8, red: 1.3 }])).text, /the same lines, proportions and colours at the one moment that was compared\.$/);
  assert.equal(readAlike(seen([{}, wrong.other, {}, {}])).state, 'same', 'one moment alone may be anything');
  for (const [what, text] of [['other', /^At 0\.5 seconds Pip doesn't look like your picture\.$/], ['bent', /^At 0\.5 seconds the proportions of Pip are not those of your picture, most of all in the upper part\.$/], ['wide', /^At 0\.5 seconds Pip is wider than in your picture\.$/], ['colours', /^At 0\.5 seconds Pip has other colours than in your picture\.$/]]) {
    const said = readAlike(seen([{}, wrong[what], wrong[what], {}]));
    assert.deepEqual([said.state, said.what, said.at], ['changed', what, 0.5]);
    assert.match(said.text, text);
  }
  // A part that is another one may as well be hidden by something. That is for a person to look at, unless nothing may be in front of it or move.
  const part = readAlike(seen([{}, wrong.part, wrong.part, {}]));
  assert.deepEqual([part.state, part.what], ['unsure', 'part']);
  assert.match(part.text, /^At 0\.5 seconds the upper part of Pip looks different from your picture, or something stands in front of it\.$/);
  assert.equal(readAlike(seen([wrong.unsure, wrong.unsure])).state, 'unsure');
  assert.match(readAlike(seen([wrong.unsure, wrong.unsure])).text, /too small, too little or too dark/);
});
test('Whoever sits in a vehicle gets a sentence of their own only when it says something that the one about the picture of both does not', () => {
  const small = { size: 40 };
  const said = (...all) => saying(all.map((a) => ({ a, r: readAlike(a) }))).map(({ a }) => a.name);
  const both = (list) => seen(list, { asset: 'both', name: 'Pip in the cart' });
  const pip = (list) => seen(list, { aboard: 'both' });
  assert.deepEqual(said(both([{}, {}]), pip([small, small])), ['Pip in the cart'], 'Pip is too small to be compared alone, and looks like the picture together with the cart');
  assert.deepEqual(said(both([small, small]), pip([small, small])), ['Pip in the cart'], 'one thing that nobody can tell is said once');
  assert.deepEqual(said(both([{}, {}]), pip([small, {}, {}])), ['Pip in the cart', 'Pip'], 'from close by Pip was compared alone');
  assert.deepEqual(said(pip([small, small])), ['Pip'], 'the picture of both was not seen here at all');
  assert.deepEqual(said(both([{}, {}]), seen([small, small], { asset: 'can', name: 'The can' })), ['Pip in the cart', 'The can'], 'a can stands for itself');
});

test('In a clip of the video AI somebody may move, so only what lasts and cannot be a movement counts against it', () => {
  const clip = (list, more) => seen(list, { made: true, ...more });
  const away = { fits: 0.3, firm: 0.05, same: 0.2 };
  const moved = readAlike(clip([{}, {}, away, away, away]));
  assert.deepEqual([moved.state, moved.what], ['unsure', 'other']);
  assert.equal(moved.text, 'From 1 seconds on the app doesn\'t find your picture of Pip in it any more. It is out of the picture or turned, or it looks different.');
  // The head looks down and up again, and then somebody else sits there. As in the first film of a movement test on a Mac, on 30 December 2026.
  assert.equal(readAlike(clip([{}, {}, away, away, {}, {}, away, away, away])).text, 'Pip looks like your picture from 0 to 0.5 and from 2 to 2.5 seconds. After that the app doesn\'t find it any more. It is out of the picture or turned, or it looks different.');
  assert.equal(readAlike(clip([{}, {}, away, away, {}, {}])).text, 'Pip looks like your picture from 0 to 0.5 and from 2 to 2.5 seconds. In between the app doesn\'t find it: it was out of the picture or turned, or it looked different.');
  assert.equal(readAlike(clip([away, away, {}, {}, {}])).text, 'Pip looks like your picture from 1 to 2 seconds. Before that the app doesn\'t find it: it was out of the picture or turned, or it looked different.');
  assert.equal(readAlike(clip([away, away, away])).text, 'The app doesn\'t find your picture of Pip in it at two moments in a row. It is out of the picture or turned, or it looks different.');
  assert.equal(readAlike(clip([{}, {}, away, away, away]), { still: true }).state, 'changed', 'whoever has to sit still may not');
  assert.equal(readAlike(clip([{}, {}, { colours: 0.5 }, { colours: 0.5 }])).state, 'changed', 'nobody changes their colours by moving');
  // The light of the whole of it, next to its own first moment.
  const lit = clip([{}, {}, {}, {}]);
  lit.moments.forEach((m, i) => { m[2] = { ...good, tint: i > 1 ? 2 : 1.05 }; });
  assert.match(readAlike(lit).text, /^The colour of Pip changes at 1 seconds\.$/);
  // Of something that is so close that hardly any of it is in the picture, nobody can tell which light lies on it.
  lit.moments.forEach((m) => { m[1] = { ...m[1], seen: 0.35 }; });
  assert.equal(readAlike(lit).state, 'same');
  // Only one part of it, such as an arm that goes up.
  const each = (bad) => [[0.95, 0.001], [0.97, 0.002], bad ? [0.4, 0.04] : [0.96, 0.001], bad ? [0.3, 0.05] : [0.95, 0.001]];
  const arm = clip([{}, {}, {}, {}], { parts: [[2, 1, 0.1, each(true)], [2, 2, 0.2, each(true)], [5, 9, 0.8, [[0.5, 0.03], [0.9, 0], [0.9, 0], [0.9, 0]]]] });
  assert.match(readAlike(arm).text, /^From 1 seconds on the upper part of Pip is not as it was in the beginning\. It moves, or it looks different\.$/);
  assert.equal(readAlike(arm, { still: true }).state, 'changed');
});

// ---------- Real pictures ----------
// Somebody in a checked shirt with a hat, in a frame of 400 by 800. big: how large the head is. look: where the pupils are.
const figure = ({ coat = [176, 52, 44], hat = [52, 88, 150], big = 1, look = 0, hair = [92, 56, 30], melts = 0 } = {}) => (px, py) => {
  const [x, y] = melts ? [px + melts * Math.sin(py / 23), py + melts * Math.sin(px / 19 + 1)] : [px, py];
  const [hx, hy] = [200 + (x - 200) / big, 262 + (y - 262) / big];
  const oval = (cx, cy, rx, ry, u = hx, v = hy) => ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 < 1;
  if (hy < 262) {
    if (oval(200, 92, 78, 62) && hy < 96) return Math.abs(hy - 84) < 7 ? [236, 226, 190] : hat;
    if (Math.abs(hy - 100) < 8 && Math.abs(hx - 200) < 104) return hat.map((v) => v * 0.7);
    for (const cx of [170, 230]) {
      if (oval(cx, 150, 17, 13)) return Math.hypot(hx - cx - look * 9, hy - 150) < 8 ? [24, 18, 16] : [246, 243, 236];
      if (oval(cx, 150, 20, 16) || (Math.abs(hx - cx) < 20 && Math.abs(hy - 124 - (cx - 200) * 0.05) < 3)) return [50, 32, 26];
    }
    if (oval(200, 176, 10, 15)) return [206, 140, 110];
    if (oval(200, 212, 30, 6)) return [120, 40, 44];
    if (oval(200, 168, 68, 88)) return hy > 196 && !oval(200, 200, 46, 34) ? hair : [232, 184, 148];
    if (oval(200, 160, 84, 74) && hy < 190) return hair;
  }
  if (Math.abs(x - 200) < 26 && y > 240 && y < 278) return [214, 164, 130];
  const wide = 74 + (y - 268) * 0.06;
  if (y > 268 && y < 520 && Math.abs(x - 200) < wide) {
    if (Math.abs(x - 200) < 5 && (y - 268) % 42 < 10) return [240, 236, 226];
    const [a, b] = [Math.floor((x + 400) / 21) % 2, Math.floor(y / 21) % 2];
    return coat.map((v) => v * (a && b ? 0.45 : a || b ? 0.75 : 1));
  }
  if (y > 275 && y < 500 && Math.abs(Math.abs(x - 200) - 98 - (y - 275) * 0.05) < 20) return y > 462 ? [232, 184, 148] : coat.map((v) => v * (Math.floor(y / 21) % 2 ? 0.55 : 0.9));
  if (y >= 520 && y < 542 && Math.abs(x - 200) < wide) return Math.abs(x - 200) < 13 ? [226, 196, 90] : [70, 44, 28];
  if (y >= 542 && y < 760 && Math.abs(Math.abs(x - 200) - 42) < 36) return Math.abs(Math.abs(x - 200) - 42) < 2 ? [120, 140, 170] : [58, 74, 112];
  if (y >= 760 && y < 796 && Math.abs(Math.abs(x - 200) - 48) < 46) return y > 786 ? [30, 24, 20] : [104, 66, 38];
  return null;
};
const [W, H] = [540, 960];
// A field in the evening with somebody in it, as raw points. They stand with their feet at (cx, foot) and are so many points tall.
function field(who, { cx = 270, foot = 760, tall = 430, light = [1.12, 0.74, 0.52], width = W, height = H, front = null } = {}) {
  const pixels = Buffer.alloc(width * height * 3);
  const by = 800 / tall;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const rough = Math.sin(x * 0.7 + y * 1.3) * Math.sin(x * 0.13 - y * 0.41) * 14;
    let c = y < height * 0.45 ? [226 - y * 0.14, 108 + y * 0.12, 60 + y * 0.05] : [74 + rough, 66 + rough, 34 + rough * 0.6];
    const [u, v] = [(x - cx) * by + 200, (y - foot) * by + 800];
    if (u > -10 && u < 410 && v > -10 && v < 810) {
      const sum = [0, 0, 0, 0];
      for (let j = 0; j < 3; j += 1) for (let i = 0; i < 3; i += 1) { const p = who(u + (i / 3) * by, v + (j / 3) * by); if (p) { sum[3] += 1; for (const k of [0, 1, 2]) sum[k] += p[k] * light[k]; } }
      c = c.map((value, k) => (value * (9 - sum[3]) + sum[k]) / 9);
    }
    if (front && x > front[0] && x < front[2] && y > front[1] && y < front[3]) c = [90, 100, 96];
    pixels.set(c.map((value) => Math.max(0, Math.min(255, Math.round(value)))), (y * width + x) * 3);
  }
  return pixels;
}
const save = (name, pixels, format, width, height, more = [], after = []) => { const file = path.join(dir, name); const made = spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', format, '-s', `${width}x${height}`, ...more, '-i', '-', ...after, file], { input: pixels, maxBuffer: 1e9 }); assert.equal(made.status, 0, String(made.stderr)); return file; };
function cutOut(name, who) {
  const pixels = Buffer.alloc(400 * 800 * 4);
  for (let y = 0; y < 800; y += 1) for (let x = 0; x < 400; x += 1) pixels.set([...(who(x, y) ?? [0, 0, 0]).map(Math.round), who(x, y) ? 255 : 0], (y * 400 + x) * 4);
  return save(name, pixels, 'rgba', 400, 800, [], ['-frames:v', '1']);
}
// The whole file is 400 by 800, and what is seen of it is a little smaller. The corners are those of what is seen.
const SEEN = (() => { const who = figure(); let [a, b, c, d] = [400, 800, 0, 0]; for (let y = 0; y < 800; y += 1) for (let x = 0; x < 400; x += 1) if (who(x, y)) [a, b, c, d] = [Math.min(a, x), Math.min(b, y), Math.max(c, x + 1), Math.max(d, y + 1)]; return [a, b, c, d]; })();
const cornersOf = ({ cx = 270, foot = 760, tall = 430 } = {}, [width, height] = [W, H]) => { const [a, b, c, d] = SEEN; const at = (x, y) => [((x - 200) * (tall / 800) + cx) / width, ((y - 800) * (tall / 800) + foot) / height]; return [at(a, b), at(c, b), at(c, d), at(a, d)]; };
const EYES = [170, 230].map((x) => [x / 400, 150 / 800, 17 / 400, 13 / 800]);
const next = (file, at, more = {}) => ({ rate: 1, all: [{ asset: 'pip', name: 'Pip', sort: 'character', made: false, file, eyes: [], at, ...more }] });

test('In another light and at another size it is still the same, and each change is noticed', { skip: noPython }, async () => {
  const own = cutOut('pip.png', figure());
  const others = {
    'the same': [{}, {}, 'same'], 'the same, far away': [{}, { tall: 190, foot: 640 }, 'same'], 'the same, behind something': [{}, { front: [150, 560, 400, 800] }, 'same'],
    'a larger head': [{ big: 1.2 }, {}, 'changed', 'bent'], 'another shirt': [{ coat: [52, 120, 60] }, {}, 'changed', 'colours'], 'melted lines': [{ melts: 9 }, {}, 'changed', 'bent'],
    'too small': [{}, { tall: 55 }, 'unsure'],
  };
  const clips = Object.entries(others).map(([id, [who, where]], i) => ({
    id, still: true, faces: false, file: save(`field-${i}.png`, field(figure(who), where), 'rgb24', W, H, [], ['-frames:v', '1']),
    alike: next(own, [[0, cornersOf(where), where.front ? [[[where.front[0] / W, where.front[1] / H], [where.front[2] / W, where.front[1] / H], [where.front[2] / W, where.front[3] / H], [where.front[0] / W, where.front[3] / H]]] : [], false]]),
  }));
  // Somebody else in the same place, and a picture in which nobody knows where to look.
  clips.push({ id: 'somebody else', still: true, faces: false, file: clips[0].file, alike: next(cutOut('other.png', (x, y) => (Math.hypot((x - 200) / 90, (y - 130) / 120) < 1 ? [90 + (Math.floor(y / 18) % 3) * 60, 120, 160] : y > 250 && y < 790 && Math.abs(x - 200) < 60 + Math.sin(y / 31) * 34 ? [70, 60 + (Math.floor((x + y) / 26) % 2) * 120, 90] : null)), [[0, cornersOf(), [], false]]) });
  clips.push({ id: 'found by itself', still: true, faces: false, file: clips[0].file, alike: next(own, [[0, null]], { made: true }) });
  const numbers = await measure(clips);
  const told = (id) => readAlike(numbers.get(id).alike[0]);
  for (const [id, [, , state, what]] of Object.entries(others)) { const r = told(id); assert.deepEqual([r.state, ...(what ? [r.what] : [])], [state, ...(what ? [what] : [])], `${id}: ${r.text} ${JSON.stringify(numbers.get(id).alike[0].moments)}`); }
  assert.deepEqual([told('somebody else').state, told('somebody else').what], ['changed', 'other']);
  assert.equal(told('found by itself').state, 'same');
  assert.ok(numbers.get('the same').alike[0].moments[0][1].away < 0.002, 'it is where the scene has it');
  // For whoever shows a result beside the originals. Here nobody knows where they are in it.
  const originals = [{ name: 'Pip', sort: 'character', file: own }, { name: 'the other', file: path.join(dir, 'other.png') }];
  const [pip, other] = await besideOriginals({ file: clips[0].file, originals });
  assert.deepEqual([pip.state, pip.text], ['same', 'Pip looks like your picture: the same lines and proportions, and the same colours in the light of this place, which makes them redder.']);
  assert.equal(other.state, 'unsure');
  assert.doesNotMatch(other.text, /seconds/);
  const [shirt] = await besideOriginals({ file: clips.find((c) => c.id === 'another shirt').file, originals: originals.slice(0, 1) });
  assert.deepEqual([shirt.state, shirt.text], ['changed', 'Pip has other colours than in your picture.']);
  assert.equal(await besideOriginals({ file: clips[0].file, originals: [] }), null);
});

test('A glance to the side is seen, and a clip in which somebody gets another shirt is not taken for a good one', { skip: noPython }, async () => {
  const [own, size, rate] = [path.join(dir, 'pip.png'), [360, 640], 8];
  assert.ok(fs.existsSync(own));
  const at = (t) => ({ cx: 180 + 6 * t, foot: 600, tall: 460 + 20 * t });
  const film = (name, who) => save(name, Buffer.concat(Array.from({ length: 3 * rate }, (_, n) => field(who(n / rate), { ...at(n / rate), width: size[0], height: size[1] }))), 'rgb24', ...size, ['-r', String(rate)], ['-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p']);
  const glance = film('glance.mp4', (t) => figure({ look: t >= 1 && t < 2 ? -1 : 0 }));
  const shirt = film('shirt.mp4', (t) => figure({ coat: t >= 1.5 ? [44, 110, 160] : undefined }));
  const known = (rateOf) => Array.from({ length: 3 * rateOf }, (_, n) => [n, cornersOf(at(n / rateOf), size), [], false]);
  const made = (file) => givenInClip([{ asset: 'pip', name: 'Pip', sort: 'character', eyes: EYES, corners: cornersOf(at(0), size), front: [], unsure: false, file: path.basename(file) }], 3, path.dirname(file));
  const numbers = await measure([
    { id: 'drawn', file: glance, seconds: 3, faces: false, alike: { ...next(own, known(4), { eyes: EYES }), rate: 4 } },
    { id: 'followed', file: glance, seconds: 3, faces: false, alike: made(own) },
    { id: 'shirt', file: shirt, seconds: 3, faces: false, alike: made(own) },
  ]);
  for (const id of ['drawn', 'followed']) {
    const [one] = numbers.get(id).alike;
    assert.equal(readAlike(one).state, 'same', `${id}: ${readAlike(one).text}`);
    assert.equal(readAlike(one, { still: true }).state, 'same', `${id}: looking to the side is no movement`);
    assert.deepEqual(looksIn(one), [{ from: 1, to: 1.75 }], id);
  }
  const [other] = numbers.get('shirt').alike;
  const said = readAlike(other);
  assert.deepEqual([said.state, said.what], ['changed', 'colours'], said.text);
  assert.ok(Math.abs(said.at - 1.5) < 0.3, said.text);
  assert.deepEqual(readNumbers(numbers.get('shirt')).filter((r) => r.what === 'alike').map((r) => [r.state, r.name, r.by]), [['found', 'Pip', 'alike']]);
  assert.deepEqual(looksIn(other), []);
});

test('Whoever goes past behind something is not looked for elsewhere meanwhile, and what comes out behind it is compared again', { skip: noPython }, async () => {
  const [own, size, rate, seconds] = [cutOut('passes.png', figure()), [360, 640], 2, 6];
  // They go from the left to the right, and wait for a while behind something that hides all of them. Where they stood before one sees the field meanwhile.
  const at = (t) => ({ cx: t < 1.5 ? 68 : t < 2 ? 120 : t < 4 ? 200 : 292, foot: 600, tall: 440 });
  const front = [136, 90, 264, 640];
  const film = (name, who) => save(name, Buffer.concat(Array.from({ length: seconds * rate }, (_, n) => field(who(n / rate), { ...at(n / rate), front, width: size[0], height: size[1] }))), 'rgb24', ...size, ['-r', String(rate)], ['-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p']);
  const [a, b, c, d] = [front[0] / size[0], front[1] / size[1], front[2] / size[0], front[3] / size[1]];
  const known = Array.from({ length: seconds * rate }, (_, n) => [n, cornersOf(at(n / rate), size), [[[a, b], [c, b], [c, d], [a, d]]], false]);
  const clip = (id, who) => ({ id, file: film(`${id}.mp4`, who), seconds, faces: false, alike: { ...next(own, known), rate } });
  const numbers = await measure([clip('passes', () => figure()), clip('changes', (t) => figure({ coat: t > 3 ? [44, 110, 160] : undefined }))]);
  const told = (id) => { const [one] = numbers.get(id).alike; return { ...readAlike(one), whats: one.moments.map(([t, now]) => `${t} ${now ? wrongIn(now)?.what ?? 'same' : 'hidden'}`) }; };
  const passes = told('passes');
  assert.equal(passes.state, 'same', `${passes.text} ${passes.whats}`);
  assert.ok(!passes.whats.some((w) => /other|part|bent|wide/.test(w)), `${passes.whats}`);
  assert.deepEqual(passes.whats.slice(4, 8).map((w) => w.split(' ')[1]), Array(4).fill('hidden'), `${passes.whats}`);
  assert.ok(passes.whats.filter((w) => /same/.test(w)).length >= 7, `${passes.whats}`);
  const changes = told('changes');
  assert.deepEqual([changes.state, changes.what], ['changed', 'colours'], `${changes.text} ${changes.whats}`);
  assert.ok(changes.at > 3, changes.text);
});

test('A glance in which the pupils go only a part of the way counts when it comes at the time that was planned', () => {
  const eyes = (...all) => ({ moments: all.map((e, i) => [7 + i / 2, e === null ? null : { eyes: e }]) });
  const planned = { from: 8.3, to: 9.7 };
  // Twice a second, out of a scene of the test film: 70 of 100 of the way to the side, and the same clip without that.
  const [small, none] = [eyes(0.91, 0.9, 0.91, 0.84, 0.83, 0.83, 0.9, 0.89), eyes(0.92, 0.9, 0.91, 0.89, 0.89, 0.89, 0.89, 0.89)];
  assert.deepEqual([looksIn(small), looksIn(none)], [[], []], 'too little to say it at any time');
  assert.deepEqual(looksThen(small, planned), { from: 8.5, to: 9.5 });
  assert.equal(looksThen(none, planned), false);
  assert.equal(looksThen(small, { from: 9.9, to: 11 }), false, 'it is looked for only when it should come');
  assert.deepEqual(looksThen(eyes(0.91, 0.3, 0.91, 0.84, 0.83, 0.83, 0.9, 0.89), planned), { from: 8.5, to: 9.5 }, 'closed for a blink before it');
  assert.equal(looksThen(eyes(0.91, 0.9, 0.91, 0.89, 0.3, 0.9, 0.9, 0.89), planned), false, 'a blink is no look');
  assert.equal(looksThen(eyes(0.92, 0.84, 0.9, 0.86, 0.84, 0.85, 0.93, 0.85), planned), false, 'where it differs that much all the time nothing can be told from it');
  assert.equal(looksThen(eyes(0.91, null, null, 0.84, 0.83, 0.83, null, null), planned), null, 'nothing to compare it with');
  assert.equal(looksThen(eyes(0.91, 0.9, 0.91, null, null, null, 0.9, 0.89), planned), null, 'a hand in front of the eyes');
  assert.deepEqual(looksThen(eyes(0.91, 0.9, 0.91, 0.4, 0.4, 0.4, 0.9, 0.89), planned), { from: 8.5, to: 9.5 }, 'all the way');
});

// ---------- Where they are in a scene ----------
const eye = (x) => ({ x, y: 0.2, rx: 0.02, ry: 0.02, edge: [[-0.04, -0.03], [0.04, -0.03], [0.04, 0.03], [-0.04, 0.03]] });
const flat = (id, name, type, width, height, more = {}) => ({ id, kind: 'picture', name, width, height, alpha: true, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1, from: 0.2, to: 0.8 }, original: [{ file: `${id}.png`, name: `${id}.png`, bytes: 1 }], from: { id: `p-${id}`, name, type }, tall: 1.7, ...more });
const project = { id: '00000000-0000-4000-8000-000000000007', kit: { hill: flat('hill', 'Hill', 'place', 900, 1600, { alpha: false }), pip: flat('pip', 'Pip', 'character', 400, 800, { eyes: [eye(0.42), eye(0.58)] }), cart: flat('cart', 'Cart', 'vehicle', 1200, 800), can: flat('can', 'Fuel can', 'prop', 300, 400, { tall: 0.42 }) } };
const thing = (id, asset, side, far, tall) => ({ id, asset, name: project.kit[asset].from.name, tall, keys: [{ t: 0, side, far }] });
const scene = (more) => cleanScene({ seconds: 8, view: { eye: 1.6, horizon: 0.45, fov: 60 }, background: { asset: 'hill' }, camera: { kind: 'still' }, things: [], ...more });

test('The scene says where each of the own pictures is seen, and what stands in front of it', () => {
  const composite = scene({ things: [thing('t1', 'cart', 0, 7, 1.9), thing('t2', 'pip', 0.4, 5, 1.7), thing('t3', 'can', -9, 5, 0.42)] });
  const { rate, all } = givenIn(project, [{ scene: { composite }, from: 2, to: 4 }]);
  assert.equal(rate, 2);
  assert.deepEqual(all.map((a) => [a.name, a.sort, a.eyes.length, a.at.map(([n]) => n)]), [['Cart', 'vehicle', 0, [5, 6, 7]], ['Pip', 'character', 2, [5, 6, 7]]], 'the can is outside of the picture');
  const [cart, pip] = all;
  assert.ok(path.isAbsolute(pip.file) && pip.file.endsWith(path.join('pip', 'pip.png')));
  // Somebody stands in front of the cart, and nothing in front of them.
  assert.deepEqual([cart.at[0][2].length, cart.at[0][3], pip.at[0][2], pip.at[0][3]], [1, false, [], false]);
  assert.deepEqual(cart.at[0][2][0], pip.at[0][1]);
  assert.equal(givenIn(project, [{ scene: {}, from: 0, to: 4 }]), null);
  assert.equal(givenIn(project, [{ scene: { composite: scene({}) }, from: 0, to: 4 }]), null);
});

test('A bush of the place stands in front of what is further away than it, and of nothing else', () => {
  const composite = scene({ things: [thing('t1', 'cart', 0, 7, 1.9), thing('t2', 'pip', 0.4, 4, 1.7)] });
  const given = (more) => givenIn({ ...project, kit: { ...project.kit, hill: { ...project.kit.hill, stands: [{ file: 'bush.webp', side: 0, far: 5, low: -0.1, wide: 1.6, tall: 2, of: viewKey(composite), ...more }] } } }, [{ scene: { composite }, from: 2, to: 4 }]).all.map((a) => a.at[0]);
  const [cart, pip] = given();
  assert.deepEqual([cart[2].length, cart[3], pip[2].length, pip[3]], [2, false, 0, false], 'somebody and the bush before the cart, nothing before somebody');
  const { view } = planOf(project, composite);
  const spots = [[-0.8, 1.9], [0.8, 1.9], [0.8, -0.1], [-0.8, -0.1]].map(([side, above]) => toPicture(view, { side, far: 5, above }, 9 / 16));
  cart[2][1].forEach(([x, y], i) => assert.ok(Math.hypot(x - spots[i].x, y - spots[i].y) < 0.002, `corner ${i}: ${x}, ${y}`));
  // Behind the cart, beside it, or measured for another view it hides nothing of it.
  for (const more of [{ far: 9 }, { side: 4 }, { of: 'another view' }]) assert.equal(given(more)[0][2].length, 1, JSON.stringify(more));
  // The viewer stands in the middle of it, so nobody knows how much of the cart it hides.
  assert.equal(given({ far: 0.02, side: 0.6 })[0][3], true);
});

test('While I reach for something, my hand may be in front of it, and what I hold is not compared', () => {
  const composite = scene({ camera: { kind: 'you' }, things: [thing('t1', 'cart', 0.2, 5, 1.9), thing('t2', 'can', 0.6, 2.2, 0.42)], you: { wait: 2, does: [{ id: 'a', what: 'take', thing: 't2' }] } });
  const { you } = planOf(project, composite);
  const [took] = you.does;
  const { all } = givenIn(project, [{ scene: { composite }, from: 0, to: 8 }]);
  const can = all.find((a) => a.name === 'Fuel can');
  const reaches = you.does.find((d) => d.what === 'take');
  assert.ok(can.at.length > 4 && took.what === 'walk', JSON.stringify(you.does));
  for (const [n, , , unsure] of can.at) assert.equal(unsure, n / 2 > reaches.from - 0.3 && n / 2 < reaches.to + 0.3, `${n / 2} s, taken from ${reaches.from} to ${reaches.to}`);
  // In the hand nobody knows to a hair where it is. As long as it is there it hides what is behind it, and the arm below it as well.
  const [held] = givenIn(project, [{ scene: { composite: scene({ ...composite, things: [thing('t1', 'cart', 0.2, 3, 1.9), thing('t2', 'can', 0.6, 2.2, 0.42)], you: { ...composite.you, does: [...composite.you.does, { id: 'b', what: 'look', thing: 't1' }, { id: 'c', what: 'wait', seconds: 3 }] } }) }, from: 0, to: 8 }]).all;
  assert.equal(held.name, 'Cart');
  assert.ok(held.at.length > 3 && held.at.every(([, , front]) => front.length === 1), 'the can stands in front of the cart');
  assert.ok(can.at.every(([n]) => n / 2 < you.holds[0].from), `it is in the hand from ${you.holds[0].from} s on, and compared at ${can.at.map(([n]) => n / 2)}`);
  assert.ok(held.at.filter(([n]) => n / 2 > you.holds[0].from).every(([, , [front]]) => front[2][1] === 2), 'and the arm that holds it is below it');
  const first = givenAtFirst(project, composite, 0.2);
  assert.deepEqual(first.map((f) => [f.name, f.unsure, path.basename(f.from)]), [['Cart', false, 'cart.png']], 'the can lies below the picture');
  const clip = givenInClip([{ ...first[0], file: 'given-cart.png' }], 2, '/tmp/x');
  assert.deepEqual([clip.rate, clip.all[0].at.length, clip.all[0].at[0][1], clip.all[0].at[1], clip.all[0].file, clip.all[0].made], [4, 8, first[0].corners, [1, null], '/tmp/x/given-cart.png', true]);
  assert.equal(givenInClip([], 2, '/tmp/x'), null);
  assert.equal(givenInClip(undefined, 2, '/tmp/x'), null);
});

test('Once it drives, its wheels are left out, and behind the top of the hill a person has to look', () => {
  const wheels = [{ x: 0.22, y: 0.86, r: 0.13 }, { x: 0.78, y: 0.86, r: 0.13 }];
  const composite = scene({ seconds: 20, camera: { kind: 'you' }, things: [thing('t1', 'cart', 0.2, 5, 1.9)], you: { wait: 1, does: [{ id: 'a', what: 'starts', thing: 't1', seconds: 1 }, { id: 'b', what: 'drives', thing: 't1', way: 'road', pace: 4 }, { id: 'c', what: 'wait', seconds: 3 }] } });
  const road = { line: [[0.2, 5, 0], [4, 5.3, 0.5], [9, 6.5, 1.4], [14, 9, 2.3], [18, 13, 2], [24, 17, -1]], top: 3, of: viewKey(composite) };
  const now = { ...project, kit: { ...project.kit, hill: { ...project.kit.hill, road }, cart: { ...project.kit.cart, wheels } } };
  const plan = planOf(now, composite);
  const [cart] = plan.things;
  const { from } = plan.you.does.find((d) => d.what === 'drives');
  const { all: [one] } = givenIn(now, [{ scene: { composite }, from: 0, to: 20 }]);
  const [still, drives] = [one.at.filter(([n]) => n / 2 <= from), one.at.filter(([n]) => n / 2 > from + 0.5)];
  assert.ok(still.length >= 3 && drives.length > 4, JSON.stringify(one.at.map(([n]) => n / 2)));
  assert.ok(still.every(([, , front, unsure]) => !front.length && !unsure), 'as long as it stands there everything of it is compared');
  for (const [n, , front] of drives) {
    assert.equal(front.length, 2, `at ${n / 2} seconds`);
    for (const [i, { x, y }] of wheels.entries()) {
      const [{ x: a, y: b }] = pointsAt(plan, cart, n / 2, [[x, y]]);
      const [across, down] = [0, 1].map((k) => front[i].map((p) => p[k]));
      assert.ok(Math.min(...across) < a && a < Math.max(...across) && Math.min(...down) < b && b < Math.max(...down), `wheel ${i + 1} at ${n / 2} seconds`);
    }
  }
  assert.ok(!drives[0][3] && one.at.at(-1)[3], 'on the road everything is seen, and on the top the hill comes in front of it');
  // Without marked wheels it looks like a picture that is pushed along, and all of it is compared.
  const plain = givenIn({ ...now, kit: { ...now.kit, cart: project.kit.cart } }, [{ scene: { composite }, from: 0, to: 20 }]).all[0];
  assert.ok(plain.at.every(([, , front]) => !front.length));
});

// ---------- Whoever sits in a vehicle ----------
// An old cart with planks, two wheels, a post in front of whoever sits in it, and the high back of their seat, in a frame of 900 by 420.
const CART = [900, 420];
const planks = (x, y) => {
  for (const c of [190, 700]) { const far = Math.hypot(x - c, y - 330); if (far < 82) return far > 62 || far < 16 || Math.abs(Math.sin(3 * Math.atan2(y - 330, x - c))) < 0.2 ? [44, 40, 46] : [196, 178, 140]; }
  if ((Math.abs(x - 560) < 6 && y > 40 && y < 200) || (Math.abs(x - 318) < 7 && y > 60 && y < 200)) return [70, 50, 34];
  if (x > 30 && x < 870 && y > (x > 560 ? 150 : 196) && y < 320) return Math.floor(y / 31) % 2 ? [48, 128, 116] : (Math.floor(x / 90) + Math.floor(y / 31)) % 3 ? [62, 150, 136] : [40, 104, 96];
  return null;
};
const SEAT = { x: 1.02, y: 0.3, size: 1.5, cut: 0.47, tilt: 3 };
// The picture of both of them, point by point, out of where the app says that each of the two files is. Gives { width, height, point, eye([x, y] of the figure) }.
function inTheCart(who) {
  const [cart, pip] = [{ width: CART[0], height: CART[1] }, { width: 400, height: 800 }];
  const { width, height, frame } = pointsAboard(SEAT, cart, pip, 1400);
  const at = layersIn({ layers: { who: pip, in: cart }, joined: SEAT, width, height });
  const spot = (rows, x, y, [w, h]) => rows.map((r, i) => (r[0] * x + r[1] * y + r[2]) * [w, h][i]);
  const one = (x, y) => planks(...spot(at.in, x, y, CART)) ?? (y < at.cut ? who(...spot(at.who, x, y, [400, 800])) : null);
  const point = (x, y) => {
    const all = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].map(([a, b]) => one((x + a) / width, (y + b) / height)).filter(Boolean);
    return all.length ? [...[0, 1, 2].map((k) => Math.round(all.reduce((n, c) => n + c[k], 0) / all.length)), Math.round((all.length / 4) * 255)] : [0, 0, 0, 0];
  };
  return { width, height, point, eye: ([x, y]) => toWhole({ frame }, SEAT, CART[0] / CART[1], 0.5).ofRider([x / 400, y / 800]) };
}
const solid = (who) => (x, y) => { const c = who(x + 0.5, y + 0.5); return c ? [...c.map(Math.round), 255] : [0, 0, 0, 0]; };

test('Whoever sits in a vehicle is compared on their own as soon as they are turned towards the viewer, or fill the picture', { skip: noBrowser || noPython }, async () => {
  assert.deepEqual([isOf({ asset: 'a' }, 'a'), isOf({ asset: 'b', aboard: 'a' }, 'a'), isOf({ asset: 'b' }, 'a'), isOf({ asset: 'b' }, undefined)], [true, true, false, false]);
  const bring = async (file, to) => {
    const { id } = await ok('POST', '/api/library/trays', {});
    await ok('POST', `/api/library/trays/${id}?name=${encodeURIComponent(path.basename(file))}`, fs.readFileSync(file), 'application/octet-stream');
    return (await ok('PUT', `/api/library/trays/${id}`, to)).added[0];
  };
  const both = (name, who) => { const { width, height, point } = inTheCart(who); return painted(name, width, height, point); };
  const [cart, pip] = [await bring(painted('Old cart.png', ...CART, solid(planks)), { type: 'vehicle' }), await bring(painted('Pip.png', 400, 800, solid(figure())), { type: 'character' })];
  const joined = await bring(both('Pip in the old cart.png', figure()), { profile: cart.profile });
  // Their eyes, found from a click on each pupil as on the page.
  const { width, height, point, eye } = inTheCart(figure());
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) pixels.set(point(x, y), (y * width + x) * 4);
  const eyes = [170, 230].map((x) => findEye({ data: pixels, width, height }, ...eye([x, 150])));
  assert.ok(eyes.every(Boolean), 'both eyes are found');
  await ok('PUT', `/api/library/${cart.profile}/files/${joined.asset}`, { name: 'Pip in the old cart', joined: { who: pip, in: cart, ...SEAT }, eyes: eyes.map(({ sure, ...e }) => e) });

  // Three videos of the same scene: one with these files, and two in which somebody else sits in the cart.
  const others = { right: figure(), 'a green shirt': figure({ coat: [52, 120, 60] }), 'a larger head': figure({ big: 1.25 }) };
  const films = {};
  for (const [name, who] of Object.entries(others)) {
    const { id } = await ok('POST', '/api/composites', { title: name, uses: [{ profile: cart.profile, asset: joined.asset }], seconds: 4 });
    const project = films[name] = getProject(id);
    const { layers, ...asset } = project.kit[joined.asset];
    const kit = path.join(projectDir(id), 'kit', joined.asset);
    if (name === 'right') continue;
    fs.copyFileSync(both(`${name}.png`, who), path.join(kit, asset.shown ?? asset.original[0].file));
    fs.copyFileSync(painted(`${name} alone.png`, 400, 800, solid(who)), path.join(kit, layers.who.file));
  }
  const { right } = films;
  const seenAs = (yaw, far, look) => {
    for (const project of Object.values(films)) {
      const [s] = project.scenes;
      s.composite = cleanScene({ ...s.composite, seconds: 4, background: { colour: '#b9a48e' }, camera: { kind: 'still' }, view: { horizon: 0.42, eye: 1.5, fov: 60 },
        things: [{ ...s.composite.things[0], tall: 1.9, turn: undefined, sway: undefined, keys: [{ t: 0, side: 0.1, far }], yaw, eyes: look }] });
    }
    return isTurned(planOf(right, right.scenes[0].composite), planOf(right, right.scenes[0].composite).things[0]);
  };
  let n = 0;
  const drawn = async (name) => { const file = path.join(dir, `aboard-${n += 1}.png`); await stillAt(films[name], 0, file, { width: 540, height: 960, sceneId: films[name].scenes[0].id }); return file; };
  // Always next to the files of the first video.
  const told = async (name) => (await besideScene(right, right.scenes[0], await drawn(name))).map((r) => [r.name, r.state, r.what]);

  // From the front they are in the picture as it is, and it is compared as a whole.
  assert.equal(seenAs(0, 4), false);
  assert.deepEqual(await told('right'), [['Pip in the old cart', 'same', null]]);
  assert.deepEqual((await told('a green shirt')).map(([name, state]) => [name, state]), [['Pip in the old cart', 'changed']]);
  // Beside it they are turned. The cart is still the same when somebody else sits in it, and they are not.
  assert.equal(seenAs(48, 2.9), true);
  const file = await drawn('right');
  const rows = await besideScene(right, right.scenes[0], file);
  assert.deepEqual(rows.map((r) => [r.name, r.sort, r.state]), [['Pip in the old cart', 'vehicle', 'same'], ['Pip', 'character', 'same']], JSON.stringify(rows));
  assert.match(rows[1].text, /^Pip looks like your picture: the same lines/);
  assert.deepEqual(await told('a green shirt'), [['Pip in the old cart', 'same', null], ['Pip', 'changed', 'colours']]);
  const [vehicle, head] = await told('a larger head');
  assert.deepEqual([vehicle, head.slice(0, 2)], [['Pip in the old cart', 'same', null], ['Pip', 'changed']]);
  // So close that most of the cart is outside of the picture.
  assert.equal(seenAs(0, 1.1), false);
  assert.deepEqual(await told('right'), [['Pip', 'same', null]]);
  assert.deepEqual((await told('a green shirt')).map(([name, state]) => [name, state]), [['Pip', 'changed']]);
  // Eyes that look to the side are seen there too, and they are no other face.
  seenAs(48, 2.9, { keys: [{ t: 0, x: 1, y: 0 }] });
  const aside = givenIn(right, [{ scene: right.scenes[0], from: 0, to: 1 }], { rate: 1 });
  const { alike } = (await measure([{ id: 'eyes', file: await drawn('right'), still: true, faces: false, alike: aside }])).get('eyes');
  const own = alike.find((a) => a.aboard === joined.asset);
  assert.deepEqual([own.name, own.asset, own.marked, own.moments[0][1].eyes < 0.72, wrongIn(own.moments[0][1])], ['Pip', pip.asset, true, true, null], JSON.stringify(own));
  assert.equal(alike.find((a) => a.asset === joined.asset).moments[0][1].eyes, null, 'in the picture of both nobody looks there');
  // Once their file was cut out anew, nobody knows any more what in the picture of both belongs to whom. Then it says so, and everything else is still compared.
  seenAs(48, 2.9);
  const layer = path.join(projectDir(right.id), 'kit', joined.asset, right.kit[joined.asset].layers.who.file);
  const kept = fs.readFileSync(layer);
  fs.copyFileSync(path.join(dir, 'a green shirt alone.png'), layer);
  try { assert.deepEqual((await besideScene(right, right.scenes[0], file)).map((r) => [r.name, r.state]), [['Pip in the old cart', 'same'], ['Pip', 'unsure']]); } finally { fs.writeFileSync(layer, kept); }
});

// ---------- A whole film ----------
test('A finished film out of own files is compared with these files, and the report says so', { skip: noBrowser || noPython }, async () => {
  const who = await add('wren', 'hill');
  const made = await ok('POST', '/api/composites', { title: 'Wren waits', uses: [{ profile: who.wren }], background: { profile: who.hill }, seconds: 5 });
  const start = getProject(made.id);
  const [s] = start.scenes;
  Object.assign(s.composite.things[0], { keys: [{ t: 0, side: 0, far: 3.4 }], tall: 1.7, eyes: { keys: [{ t: 1.9, x: -0.9, y: 0 }, { t: 3.4 }] } });
  s.composite = cleanScene({ ...s.composite, camera: { kind: 'still' } });
  // Somebody has decided a few things about this film. Only one place in it is taken so far.
  start.direction = { id: 'stranded', driver: s.composite.things[0].asset, vehicle: null, fuel: null };
  saveProject(start);
  const filmed = async () => {
    await ok('POST', `/api/projects/${made.id}/runs`, { kind: 'video' });
    for (let i = 0; i < 1200; i += 1) { const mine = (await ok('GET', '/api/status')).runs.find((x) => x.projectId === made.id); if (!mine || !['queued', 'running'].includes(mine.status)) { assert.ok(!mine?.error, mine?.error); return; } await new Promise((r) => { setTimeout(r, 50); }); }
  };
  await filmed();
  if (await sayYes(made.id)) await filmed(); // first it shows the picture beside the originals
  const p = getProject(made.id);
  const [film] = p.exports;
  const compared = async () => nextToGiven(p, film, plannedFor(p, film));
  const all = await compared();
  assert.deepEqual(all.map((a) => [a.name, a.sort, a.made, a.marked]), [['Wren', 'character', false, true]], 'a place is no picture of somebody');
  const [one] = all;
  assert.deepEqual([readAlike(one).state, readAlike(one).kept], ['same', one.moments.length], JSON.stringify(one.moments.slice(3, 9)));
  assert.ok(one.moments.length >= 9 && one.moments.every(([, n]) => n.away < 0.003), 'to a hair where the scene has it');
  const looks = looksIn(one);
  assert.equal(looks.length, 1, JSON.stringify(looks));
  assert.ok(looks[0].from >= 1.5 && looks[0].from <= 2.5 && looks[0].to >= 2.5 && looks[0].to <= 3.5, JSON.stringify(looks));
  // One picture of the scene next to the originals, before anything is filmed.
  const still = path.join(dir, 'still.png');
  await stillAt(p, 0.5, still, { width: 540, height: 960 });
  const beside = await besideScene(p, s, still, 0.5);
  assert.deepEqual(beside.map((r) => [r.name, r.state, r.text]), [['Wren', 'same', 'Wren looks like your picture: the same lines, proportions and colours.']]);
  assert.deepEqual(await besideScene(p, { composite: null }, still), []);
  // The whole film of it, as for the versions of the movement test that the app has drawn or laid their files over.
  const over8 = await besideScene(p, s, path.join(projectDir(made.id), 'exports', film.file), 0, { seconds: film.durationSec });
  assert.deepEqual(over8.map((r) => [r.name, r.state, r.kept === r.of && r.of >= 9]), [['Wren', 'same', true]], JSON.stringify(over8));
  const report = async () => { const { job } = await ok('POST', `/api/projects/${made.id}/inspect`, {}); const { state, error, result } = await over(job.id); assert.equal(state, 'done', error); return inspectionOf(result.inspection); };
  const first = await report();
  assert.equal(first.report.findings.alike.state, 'fine');
  assert.match(first.report.findings.alike.how, /^Wren looks like your picture: the same lines, proportions and colours at all \d+ moments that were compared\.$/);
  assert.ok(first.report.score.parts.find((x) => x.id === 'character').points > 0, 'there are points for it');
  // Whoever directs a film has set its words, and no AI judges it by reading them.
  assert.deepEqual(['story', 'ending'].map((id) => [first.report.findings[id].state, first.report.findings[id].how]), Array(2).fill(['open', 'The pictures tell the story, so it is for you to judge.']));
  // The report says rule by rule what became of the direction, and the page of the scenes gets what is left to do.
  const rules = Object.fromEntries(first.report.direction.rules.map((r) => [r.id, r]));
  assert.deepEqual(['alike', 'still', 'silent', 'cuts', 'zoom', 'can', 'drives'].map((id) => `${id} ${rules[id].state}`), ['alike fine', 'still fine', 'silent fine', 'cuts fine', 'zoom fine', 'can open', 'drives open']);
  assert.match(rules.alike.how, /^Wren looks like your picture/);
  const now = await ok('GET', `/api/projects/${made.id}/direction`);
  assert.deepEqual([now.film, now.direction.rules.map((r) => r.state)], [film.file, first.report.direction.rules.map((r) => r.state)]);
  assert.ok(now.open.length && now.open.every((f) => f.text && f.state !== 'fine') && !now.open.some((f) => f.id === 'old' || f.id === 'alike'), JSON.stringify(now.open));
  // The same film, when the picture in the library is another one than the one that was filmed.
  const file = givenIn(p, [{ scene: { composite: p.media[s.id].clips[0].settings }, from: 0, to: 5 }]).all[0].file;
  const kept = fs.readFileSync(file);
  const [w, h] = [400, 800];
  const pixels = Buffer.from(spawnSync(FF, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 }).stdout);
  for (let i = 0; i < w * h; i += 1) if (pixels[i * 4] === 170 && pixels[i * 4 + 1] === 70) pixels.set([60, 120, 200], i * 4);
  save('another.png', pixels, 'rgba', w, h, [], ['-frames:v', '1']);
  fs.copyFileSync(path.join(dir, 'another.png'), file);
  try {
    const [then] = await compared();
    assert.deepEqual([readAlike(then).state, readAlike(then).what], ['changed', 'colours'], readAlike(then).text);
    const { report: { findings }, critical } = await report();
    assert.deepEqual([findings.alike.state, findings.alike.counted, findings.alike.stops], ['found', 'alike', true]);
    assert.match(findings.alike.items[0].text, /^At 0 seconds Wren has other colours than in your picture\.$/);
    assert.ok(critical, 'with that it does not pass, whatever its points are');
  } finally { fs.writeFileSync(file, kept); }
});
