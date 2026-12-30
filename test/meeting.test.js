// The first scene of a gaming nostalgia video, seen through the viewer's own eyes: a rough film from the 3D stage, five painted pictures, the
// film that follows both, and the sound. The page, the picture model and the video model are stand-ins here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeComfy, fakeTools } from './fake-ai.js';
import { fakeEleven, KEY } from './fake-eleven.js';

const dir = sandbox();
fakeTools(dir, '{}');
const comfy = await fakeComfy(dir);
const eleven = await fakeEleven(dir);
const { createServer } = await import('../server.js');
const { meetingOf, MOMENTS, ORDER, piecesOf, sceneOf, standIn } = await import('../src/encounter/story.js');
const { filmWords, paintWords, wantsHero, wishFor } = await import('../src/encounter/words.js');
const { actedLine, changeMeeting, describeMeeting, joinPieces, picturesOf } = await import('../src/encounter/film.js');
const { ADDONS, addonFile } = await import('../src/encounter/addons.js');
const { leftOvers, likePainted, match } = await import('../src/encounter/grade.js');
const { KEPT, sameView } = await import('../src/encounter/layout.js');
const { onlyWords } = await import('../src/encounter/sound.js');
const { logSize, stepsDone } = await import('../src/local.js');
const { spansOf } = await import('../public/encounter/memory.js');
const { inView } = await import('../public/encounter/acting.js');
const { whereabouts } = await import('../public/encounter/where.js');
const { fingerprint, sanitizeOptions } = await import('../src/storyboard.js');
const { mediaDir } = await import('../src/media.js');
const store = await import('../src/storage.js');
const server = createServer().listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); comfy.close(); eleven.close(); });

async function call(method, url, body, type = 'application/json') {
  const res = await fetch(base + url, { method, headers: { 'content-type': type }, body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const get = async (id) => (await call('GET', `/api/projects/${id}`)).body;
const runOf = async (id) => (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
async function finished(id) {
  for (const until = Date.now() + 480000; Date.now() < until;) {
    const run = await runOf(id);
    if (!['queued', 'running'].includes(run.status)) return run;
    await new Promise((r) => setTimeout(r, 30));
  }
  throw new Error('the run never finished');
}
const work = async (id, sceneId) => { const r = await call('POST', `/api/projects/${id}/runs`, { kind: 'meeting', sceneId }); assert.equal(r.status, 202, r.body.error); return finished(id); };
const ff = (...args) => { const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
const raw = (file, filter = 'null', more = []) => spawnSync('ffmpeg', ['-v', 'error', ...more, '-i', file, '-vf', filter, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 30 }).stdout;
// The colour of a small spot in one picture of a film. x and y as parts of it.
const colourAt = (file, n, x, y) => [...raw(file, `select='eq(n\\,${n})',crop=iw/20:ih/20:iw*${x}-iw/40:ih*${y}-ih/40,scale=1:1:flags=area`, []).subarray(0, 3)];
const near = (a, b, off, what) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) <= off), `${what ?? 'colour'}: ${a} is not ${b}`);
const many = (file) => Number(ff('-i', file, '-map', '0:v', '-c', 'copy', '-f', 'framecrc', '-').trim().split('\n').filter((l) => !l.startsWith('#')).length);

const BILL = 'red cap worn backwards with a tuft of brown hair sticking out, big round nose, sleepy half-closed eyes, grey stubble, red plaid shirt, blue jeans, grey sneakers';
const hill = {
  id: 'x', idea: 'Bill ran out of gas on a hill', options: { kind: 'nostalgia', light: 'red' },
  uses: [{ id: 'a', type: 'character', name: 'Bill', description: BILL, pictures: ['bill.png'] }, { id: 'b', type: 'vehicle', name: 'Jeep', description: 'a small open red jeep without a roof', pictures: [] }],
  scenes: [{ id: 's', visual: 'HERO sits at the wheel of the parked Jeep on a grassy hillside.', motion: '' }],
};

// ---------- The story ----------
test('the first eight seconds are told by what happens, and the can is nowhere to be seen in them', () => {
  const s = sceneOf(hill);
  assert.deepEqual(s.problems, []);
  assert.equal(s.frames, 193);
  const spans = spansOf(s.directed);
  assert.ok(!spans.some((f) => /hand|holds/.test(f.what) && /can/.test(String(f.value))), 'nobody holds the can');
  const [x, z] = s.story.setting.things.can.at;
  assert.deepEqual([s.plan.can, inView(s.plan, 'can'), inView(s.plan, [x, 0.2, z])], [undefined, [], []], 'nothing of it is drawn, and nobody looks where it lies');
  const seen = inView(s.plan, 'someone');
  assert.ok(seen.some(({ from, to }) => from <= 2.4 && to >= 7.9), `Bill is in view from the look up to the end: ${JSON.stringify(seen)}`);
  // He is busy before anybody comes, hears the voice first, and only then looks up.
  const line = s.plan.lines.find((l) => l.who === 'viewer');
  assert.equal(line.words ?? line.text, 'Wait... Bill?');
  assert.ok(line.at >= 5 && line.at < 6);
  assert.ok(s.plan.someone.acts.some((a) => a.at < 3), 'he does something before the viewer is there');
  // The feet stand still before anything is said, and every landing has its time.
  const w = whereabouts(s.plan);
  assert.ok(w.walk.landings.length >= 8 && w.walk.landings.every((l, i, all) => !i || l.time > all[i - 1].time));
  assert.ok(w.walk.landings.at(-1).time < 6.2);
});
test('clothes and paint come out of somebody\'s own words', () => {
  const looks = standIn(BILL);
  assert.equal(looks.beard, 'stubble');
  assert.equal(looks.capBack, true);
  assert.deepEqual([looks.cap, looks.hair, looks.trousers], ['#a3201b', '#6b4227', '#2f5c96']);
  assert.equal(looks.shirt.check[0], '#a3201b');
  assert.equal(meetingOf(hill).looks.car.paint, '#a3201b');
  assert.deepEqual(standIn('a woman in a yellow raincoat with grey hair').cap, null);
  assert.deepEqual([BILL, 'a girl with a fringe', 'a man with a strand of grey hair', 'a man with a blue cap and ginger hair', 'a boy with curly hair'].map((d) => !!standIn(d).tuft), [true, true, true, false, false]);
});
test('only what the stage has is told like this', () => {
  const like = (visual, more = {}) => meetingOf({ ...hill, ...more, scenes: [{ ...hill.scenes[0], visual }] });
  assert.ok(like('HERO sits at the wheel of the parked Jeep.'));
  assert.equal(like('HERO stands beside the Jeep on a hillside.'), null, 'on foot');
  assert.equal(like('HERO sits on his Motorbike.', { uses: [hill.uses[0], { id: 'm', type: 'vehicle', name: 'Motorbike', pictures: [] }] }), null, 'no car');
  assert.equal(like('HERO sits at the wheel of the parked Jeep.', { options: { kind: 'nostalgia', light: 'gold' } }), null, 'another light');
});
test('the pieces of a film share a few pictures, and nothing is left out', () => {
  assert.deepEqual(piecesOf(193).map(({ from, to, carry }) => [from, to, carry]), [[0, 96, 0], [88, 192, 9]]);
  for (const { from, to } of piecesOf(193)) assert.equal((to - from) % 8, 0, 'a length that the video model can make');
});

// ---------- The words ----------
test('every picture is told only what is in it, and Bill has stubble and no beard', () => {
  const me = meetingOf(hill);
  for (const id of ORDER) {
    const words = paintWords(hill, me, id, { shown: true });
    assert.doesNotMatch(words, /undefined|null|\bbeard\b|grey stubble|gray stubble|HERO|viewer's left|image 3/i, id);
    assert.ok(words.length < 1960, `${id} is short enough, also with a long wish: ${words.length}`);
    assert.match(words, /^Image 1 is a rough 3D layout/);
    assert.equal(/sparse dark dots/.test(words), !['glance', 'walk'].includes(id), `${id} and the stubble`);
    assert.doesNotMatch(words, /\b(dust|dusty|old jeep|rust|worn paint)\b/i, `${id}: such words make rust and chipped paint`);
    assert.equal(/character from image 2/.test(words), wantsHero(id), `${id} and his picture`);
    assert.equal(/sky/.test(words), id !== 'glance', `${id} and the sky`);
    assert.doesNotMatch(words, /\bcan\b/, `${id} and the can`);
    assert.doesNotMatch(words, /glass|\bpane/i, `${id}: glass that is named becomes a white board`);
    assert.equal(/smooth, clean red paint/.test(words), id !== 'glance', `${id} and the colour of the car`);
  }
  assert.doesNotMatch(paintWords(hill, me, 'know'), /image 2/, 'without a picture of the hero');
  // His knees are seen over the door, and trousers that nobody names get any colour.
  assert.match(paintWords(hill, me, 'know'), /Over the door one sees a little of his blue jeans\./);
  // From far away nobody has a nose, or he is painted with a face as large as his door.
  const far = paintWords(hill, me, 'walk');
  assert.match(far, /A small man with red cap worn backwards with a tuft of brown hair sticking out and red plaid shirt sits in it at the wheel/);
  assert.doesNotMatch(far, /nose|half-closed|his eyes|jaw|jeans|sneakers/i);
  const other = (description) => { const p = { ...hill, uses: [{ ...hill.uses[0], description }, hill.uses[1]] }; return paintWords(p, meetingOf(p), 'walk'); };
  assert.match(other('a girl with two black braids, a yellow raincoat and freckles'), /A small girl with two black braids and a yellow raincoat sits/);
  assert.match(other('a robot'), /A small robot sits/);
  assert.match(paintWords(hill, me, 'know', { shown: true, note: 'his stubble is lighter' }), / His stubble is lighter\./);
  // A wish only goes to the pictures in which it can be seen.
  const seen = (note) => ORDER.filter((id) => wishFor(id, note, 'Bill'));
  assert.deepEqual(seen('his stubble is lighter'), ['know', 'ask', 'see']);
  assert.deepEqual(seen('Bill looks happier'), ['know', 'ask', 'see']);
  assert.deepEqual(seen('white shoes'), ['glance']);
  assert.deepEqual(seen('my hands are younger'), ['ask', 'walk', 'glance']);
  assert.deepEqual(seen('more orange in the sky'), ['know', 'ask', 'see', 'walk']);
  assert.deepEqual(seen('more dust everywhere'), ORDER);
  assert.deepEqual(seen('  '), []);
  const [one, two] = piecesOf(193).map((p) => filmWords(hill, me, p));
  assert.match(one, /^3DREAL\. .*glance|drops to the ground/);
  assert.match(two, /looks up straight into the camera/);
  assert.doesNotMatch(filmWords(hill, me, piecesOf(193)[0], { way: 'depth' }), /3DREAL/);
});
test('acting directions stay apart from the words', () => {
  assert.equal(actedLine('Wait... Bill?'), '[quietly, unsure] Wait... [softly, hopeful] Bill?');
  assert.equal(actedLine('Is that you?'), '[quietly, unsure] Is that you?');
});

// ---------- Colours and places ----------
const [RW, RH] = [576, 1024];
// Two parts that move against each other: the sky, id 0, above the path, id 1, and a red car, id 4.
const code = (n, blue = 0) => `0x${[((n & 7) * 32 + 16), ((n >> 3) * 32 + 16), blue].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const HEAD = 8; // the blue on everything that belongs to somebody's head
const layers = ({ sky, path: ground, car }, w = RW, h = RH) => ['-f', 'lavfi', '-i', `color=${sky}:s=${w}x${h}`, '-vf', `drawbox=0:${h * 0.55}:${w}:${h * 0.45}:${ground}:fill,drawbox=${w * 0.3}:${h * 0.4}:${w * 0.4}:${h * 0.3}:${car}:fill`];
const STAGE = { sky: '0x903030', path: '0x702010', car: '0x700404' };
const PAINTED = { sky: '0x501018', path: '0x504038', car: '0x601814' };
const rgb = (hex) => [2, 4, 6].map((i) => parseInt(hex.slice(i, i + 2), 16));

test('the rough film gets the colours of the paintings, part by part, and goes from one to the next', async () => {
  const at = (n) => path.join(dir, n);
  const film = (name, colours, frames, codec) => ff(...layers(colours).slice(0, 2), '-i', `${layers(colours)[3]}:r=24:d=${frames / 24}`, ...layers(colours).slice(4), ...codec, at(name));
  film('g-film.mkv', STAGE, 21, ['-c:v', 'ffv1', '-pix_fmt', 'bgr0']);
  film('g-flat.mkv', { sky: code(0), path: code(1), car: code(4) }, 21, ['-c:v', 'ffv1', '-pix_fmt', 'bgr0']);
  ff(...layers(PAINTED, 720, 1280), '-frames:v', '1', at('g-a.png'));
  ff(...layers({ ...PAINTED, car: '0x301060' }, 720, 1280), '-frames:v', '1', at('g-b.png'));
  await likePainted({ film: at('g-film.mkv'), flat: at('g-flat.mkv'), target: at('g-out.mp4'), width: RW, height: RH, fps: 24, frames: 21, moments: [{ frame: 20, painted: at('g-b.png') }, { frame: 4, painted: at('g-a.png') }] });
  assert.equal(many(at('g-out.mp4')), 21);
  near(colourAt(at('g-out.mp4'), 0, 0.5, 0.5), rgb(PAINTED.car), 5, 'the car, before the first painting');
  near(colourAt(at('g-out.mp4'), 4, 0.1, 0.1), rgb(PAINTED.sky), 5, 'the sky');
  near(colourAt(at('g-out.mp4'), 4, 0.1, 0.9), rgb(PAINTED.path), 5, 'the path');
  near(colourAt(at('g-out.mp4'), 12, 0.5, 0.5), rgb('0x48143a'), 6, 'halfway between two paintings');
  near(colourAt(at('g-out.mp4'), 20, 0.5, 0.5), rgb('0x301060'), 5, 'the car in the last painting');
});
test('an FFmpeg that hangs is stopped, wherever it hangs, and never holds up a night of work', async () => {
  const at = (n) => path.join(dir, n);
  ff(...layers(STAGE).slice(0, 2), '-i', `${layers(STAGE)[3]}:r=24:d=0.25`, ...layers(STAGE).slice(4), '-c:v', 'ffv1', '-pix_fmt', 'bgr0', at('h-film.mkv'));
  const codes = layers({ sky: code(0), path: code(1), car: code(4) });
  ff(...codes.slice(0, 2), '-i', `${codes[3]}:r=24:d=0.25`, ...codes.slice(4), '-c:v', 'ffv1', '-pix_fmt', 'bgr0', at('h-flat.mkv'));
  ff(...layers(PAINTED, 720, 1280), '-frames:v', '1', at('h-a.png'));
  // It works as always, only not for one kind of work. Then it sleeps, and doesn't care when it is asked to stop.
  fs.writeFileSync(at('hangs'), `#!/bin/sh\ncase "$*" in *"$HANGS_AT"*) trap '' TERM; exec sleep 60;; esac\nexec '${process.env.FFMPEG_PATH || 'ffmpeg'}' "$@"\n`, { mode: 0o755 });
  const before = process.env.FFMPEG_PATH;
  Object.assign(process.env, { FFMPEG_PATH: at('hangs'), NOSTALGIA_FFMPEG_MS: '1500' });
  try {
    const work = () => likePainted({ film: at('h-film.mkv'), flat: at('h-flat.mkv'), target: at('h-out.mp4'), width: RW, height: RH, fps: 24, frames: 6, moments: [{ frame: 2, painted: at('h-a.png') }] });
    for (const where of ['h-a.png', `-vf scale=${RW}:${RH}:flags=neighbor`, 'h-out.mp4']) {
      process.env.HANGS_AT = where;
      const from = Date.now();
      await assert.rejects(work, /FFmpeg stopped answering/, where);
      assert.ok(Date.now() - from < 15000, `${where}: it waited ${Date.now() - from} ms`);
    }
    process.env.HANGS_AT = 'nowhere';
    await work();
    assert.equal(many(at('h-out.mp4')), 6);
  } finally {
    if (before === undefined) delete process.env.FFMPEG_PATH; else process.env.FFMPEG_PATH = before;
    delete process.env.NOSTALGIA_FFMPEG_MS;
    delete process.env.HANGS_AT;
  }
});

test('what a painting has more than the stage is laid on, and only that', async () => {
  const at = (n) => path.join(dir, n);
  const [w, h] = [720, 1280];
  // Everything as in the test before, but the painter gave the car a scratch, and there is a pane of glass over a part of the sky.
  const flat = layers({ sky: code(0), path: code(1), car: code(4) });
  ff(...layers(STAGE).slice(0, 2), '-i', `${layers(STAGE)[3]}:r=24:d=1`, ...layers(STAGE).slice(4), '-c:v', 'ffv1', '-pix_fmt', 'bgr0', at('l-film.mkv'));
  ff(...flat.slice(0, 2), '-i', `${flat[3]}:r=24:d=1`, ...flat.slice(4, 5), `${flat[5]},drawbox=0:${RH * 0.6}:${RW * 0.2}:${RH * 0.2}:0x3010ff:fill`, '-c:v', 'ffv1', '-pix_fmt', 'bgr0', at('l-flat.mkv'));
  ff(...layers(STAGE, w, h), '-frames:v', '1', at('l-stage.png'));
  const scratch = `drawbox=${w * 0.45}:${h * 0.5}:${w * 0.1}:${h * 0.05}:0xa0a0a0:fill`;
  const painted = layers(PAINTED, w, h);
  ff(...painted.slice(0, 5), `${painted[5]},${scratch}`, '-frames:v', '1', at('l-painted.png'));
  const moments = [{ frame: 6, stage: at('l-stage.png'), painted: at('l-painted.png'), target: at('l-more.png') }];
  const stage = { film: at('l-film.mkv'), flat: at('l-flat.mkv'), width: RW, height: RH, moments };
  await leftOvers({ ...stage, large: { width: w, height: h } });
  // Six pictures beside each other: what to add, how sure that is, the ground softly, the things up to their edges, once more without the
  // viewer, and the fine folds of the viewer's own body.
  const spot = (n, x, y, file = 'l-more.png') => [...raw(at(file), `crop=8:8:${Math.round((n + x) * w) - 4}:${Math.round(y * h) - 4},scale=1:1:flags=area`).subarray(0, 3)];
  near(spot(0, 0.1, 0.1), [128, 128, 128], 1, 'nothing is added to the sky');
  near(spot(0, 0.35, 0.45), [126, 126, 126], 6, 'nearly nothing to the car');
  assert.ok(spot(0, 0.5, 0.525)[1] > 180, `but the scratch: ${spot(0, 0.5, 0.525)}`);
  assert.ok(spot(1, 0.5, 0.6)[0] > 240 && spot(1, 0.05, 0.7)[0] < 40, 'what is behind glass is doubted');
  assert.ok(Math.abs(spot(2, 0.5, 0.6)[1] - 128) < 8, 'the ground goes on behind the car, without its scratch');

  // The page lays it on, and here everything stands still, so the film gets the scratch where the painting has it.
  ff('-loop', '1', '-r', '24', '-t', '1', '-i', at('l-more.png'), '-vf', `crop=${w}:${h}:0:0`, '-c:v', 'ffv1', '-pix_fmt', 'bgr0', at('l-laid.mkv'));
  for (const [more, wanted] of [[at('l-laid.mkv'), rgb('0xa0a0a0')], [null, null]]) {
    await likePainted({ ...stage, more, target: at('l-out.mp4'), fps: 24, frames: 24 });
    const [car, scratched] = [colourAt(at('l-out.mp4'), 6, 0.35, 0.45), colourAt(at('l-out.mp4'), 6, 0.5, 0.525)];
    near(car, rgb(PAINTED.car), 8, 'the car');
    if (wanted) near(scratched, wanted, 6, 'the scratch');
    else near(scratched, car, 3, 'without the page only the colours come along');
  }

  // The viewer's hand, part 48, is in front of the car, and the painter gave it a dark shadow on the car beside it.
  const hand = (c, W, H) => `drawbox=${W * 0.45}:${H * 0.45}:${W * 0.1}:${H * 0.12}:${c}:fill`;
  // And somebody's cap, part 22, was painted a little to the right, so the sky lies on its left edge.
  const cap = (c, W, H, off = 0) => `drawbox=${W * 0.1 + off}:${H * 0.2}:${W * 0.1}:${H * 0.06}:${c}:fill`;
  ff(...flat.slice(0, 2), '-i', `${flat[3]}:r=24:d=1`, ...flat.slice(4, 5), `${flat[5]},${hand(code(48), RW, RH)},${cap(code(22), RW, RH)}`, '-c:v', 'ffv1', '-pix_fmt', 'bgr0', at('l-flat-2.mkv'));
  const rough = layers(STAGE, w, h);
  ff(...rough.slice(0, 5), `${rough[5]},${hand('0xb06040', w, h)},${cap('0x202060', w, h)}`, '-frames:v', '1', at('l-stage-2.png'));
  ff(...painted.slice(0, 5), `${painted[5]},${cap('0x3050b0', w, h, 10)},drawbox=${w * 0.38}:${h * 0.45}:${w * 0.07}:${h * 0.12}:0x080204:fill,${hand('0xe0c0a0', w, h)},drawbox=${w * 0.45}:${h * 0.55}:${w * 0.1}:3:0x906850:fill,drawbox=${w * 0.45}:${h * 0.45}:${w * 0.02}:${h * 0.08}:0x60ffd0:fill`, '-frames:v', '1', at('l-painted-2.png'));
  await leftOvers({ ...stage, flat: at('l-flat-2.mkv'), moments: [{ frame: 6, stage: at('l-stage-2.png'), painted: at('l-painted-2.png'), target: at('l-more-2.png') }], large: { width: w, height: h } });
  const usual = spot(0, 0.65, 0.65, 'l-more-2.png');
  near(spot(0, 0.41, 0.51, 'l-more-2.png'), usual, 4, 'no shadow of the hand stays on the car');
  near(spot(4, 0.5, 0.51, 'l-more-2.png'), usual, 4, 'and behind the hand it goes on as beside it');
  assert.ok(spot(1, 0.5, 0.51, 'l-more-2.png')[2] > 250 && spot(1, 0.65, 0.65, 'l-more-2.png')[2] < 5, 'and it is known where the hand is');
  const fold = [...raw(at('l-more-2.png'), `crop=20:1:${Math.round(5.5 * w) - 10}:${Math.round(h * 0.55) + 1},scale=1:1:flags=area`).subarray(0, 3)];
  assert.ok(fold[1] < 122, `a fold in the skin goes along with the hand: ${fold}`);
  const skin = raw(at('l-more-2.png'), `crop=${Math.round(w * 0.09)}:${Math.round(h * 0.1)}:${Math.round(5.455 * w)}:${Math.round(h * 0.46)}`);
  for (let i = 0; i < skin.length; i += 3) {
    const [r, g, b] = [0, 1, 2].map((c) => skin[i + c] - 128);
    assert.ok(Math.max(r, g, b) < 2 || Math.min(r, g, b) > -2, `its colour stays, also where green light lay on it: ${[r, g, b]}`);
  }
  near(spot(5, 0.5, 0.48, 'l-more-2.png'), [128, 128, 128], 3, 'but not the light that lay on it');
  near(spot(5, 0.65, 0.65, 'l-more-2.png'), [128, 128, 128], 1, 'and nothing of the car');
  const left = [...raw(at('l-more-2.png'), `crop=6:20:${3 * w + Math.round(w * 0.1) + 1}:${Math.round(h * 0.23)},scale=1:1:flags=area`).subarray(0, 3)];
  near(left, spot(3, 0.15, 0.23, 'l-more-2.png'), 4, 'the sky that was painted on the edge of the cap does not travel along on it');
});
test('small eyes get the painted colour too, and a painted eye that is larger leaves nothing on the skin beside it', async () => {
  const at = (n) => path.join(dir, n);
  const [w, h] = [720, 1280];
  const eye = (n) => `${code(n).slice(0, -2)}40`; // blue 64 is what moves around an eye
  // A face, part 21, a white eye in it, part 30, and its coloured middle, part 31, which is only ten points wide.
  const face = ([skin, white, iris], W, H, more = 0, ring = 0.018) => [`drawbox=${W * 0.3}:${H * 0.2}:${W * 0.4}:${H * 0.18}:${skin}:fill`, `drawbox=${W * 0.4}:${H * 0.26}:${W * 0.06 + more}:${H * 0.03}:${white}:fill`, `drawbox=${W * 0.42}:${H * 0.27}:${W * ring}:${H * 0.01}:${iris}:fill`].join(',');
  const flat = layers({ sky: code(0), path: code(1), car: code(4) });
  ff(...flat.slice(0, 2), '-i', `${flat[3]}:r=24:d=0.5`, ...flat.slice(4, 5), `${flat[5]},${face([code(21), eye(30), eye(31)], RW, RH)}`, '-c:v', 'ffv1', '-pix_fmt', 'bgr0', at('e-flat.mkv'));
  const rough = layers(STAGE);
  const stage = face(['0xa05030', '0xc09080', '0x503040'], RW, RH);
  ff(...rough.slice(0, 2), '-i', `${rough[3]}:r=24:d=0.5`, ...rough.slice(4, 5), `${rough[5]},${stage}`, '-c:v', 'ffv1', '-pix_fmt', 'bgr0', at('e-film.mkv'));
  const large = layers(STAGE, w, h);
  ff(...large.slice(0, 5), `${large[5]},${face(['0xa05030', '0xc09080', '0x503040'], w, h)}`, '-frames:v', '1', at('e-stage.png'));
  const painted = layers(PAINTED, w, h);
  for (const [name, wide] of [['e-painted.png', 0.018], ['e-small.png', 0.009]]) ff(...painted.slice(0, 5), `${painted[5]},${face(['0xd0a080', '0xf0f0f0', '0x2050c0'], w, h, 16, wide)}`, '-frames:v', '1', at(name));
  const moments = [{ frame: 6, stage: at('e-stage.png'), painted: at('e-painted.png'), target: at('e-more.png') }];
  const all = { film: at('e-film.mkv'), flat: at('e-flat.mkv'), width: RW, height: RH, moments };
  // Painted half as wide, what is beside it is the white of the eye, and that doesn't make the blue pale.
  const ring = async (name, painted) => {
    await likePainted({ ...all, moments: [{ ...moments[0], painted: at(painted) }], target: at(name), fps: 24, frames: 12 });
    return [...raw(at(name), `select='eq(n,3)',crop=4:4:${Math.round(RW * 0.429) - 2}:${Math.round(RH * 0.275) - 2},scale=1:1:flags=area`).subarray(0, 3)];
  };
  const [r, g, b] = await ring('e-out.mp4', 'e-painted.png');
  assert.ok(b > 140 && b > r + 60 && b > g + 40, `the eye is as blue as in the painting: ${[r, g, b]}`);
  near(await ring('e-out-2.mp4', 'e-small.png'), [r, g, b], 24, 'also when it is painted smaller');
  await leftOvers({ ...all, large: { width: w, height: h } });
  const spot = (n, x, y) => [...raw(at('e-more.png'), `crop=6:6:${Math.round((n + x) * w) - 3}:${Math.round(y * h) - 3},scale=1:1:flags=area`).subarray(0, 3)];
  assert.ok(spot(0, 0.473, 0.275)[2] > 150, 'the white of the painted eye lies on the skin in its own moment');
  near(spot(4, 0.473, 0.275), spot(4, 0.6, 0.275), 4, 'and is gone when he looks another way');
});
test('a brow keeps the hair of the painted one also when that lies higher, and leaves only skin where it was', async () => {
  const at = (n) => path.join(dir, n);
  const [w, h] = [720, 1280];
  // A face, part 21, with hair, part 22, and below it a brow of the same hair, which has blue 72 in the flat film. The painted one is higher.
  const face = ([skin, hair, brow], W, H, up = 0) => [`drawbox=${W * 0.3}:${H * 0.2}:${W * 0.4}:${H * 0.18}:${skin}:fill`, `drawbox=${W * 0.3}:${H * 0.2}:${W * 0.4}:${H * 0.02}:${hair}:fill`, `drawbox=${W * 0.4}:${H * 0.25 - up}:${W * 0.1}:${H * 0.0125}:${brow}:fill`].join(',');
  const one = (name, colours, how, size, ...more) => { const a = layers(colours, ...size); ff(...a.slice(0, 5), `${a[5]},${face(...how, ...size, ...more)}`, '-frames:v', '1', ...(/mkv/.test(name) ? ['-c:v', 'ffv1', '-pix_fmt', 'bgr0'] : []), at(name)); };
  const [skin, hair, brow] = ['0xd0a080', '0xb05818', '0xd07838'];
  one('w-flat.mkv', { sky: code(0), path: code(1), car: code(4) }, [[code(21), code(22), `${code(22).slice(0, -2)}48`]], [RW, RH]);
  one('w-film.mkv', STAGE, [['0xa05030', '0x402010', '0x402010']], [RW, RH]);
  one('w-stage.png', STAGE, [['0xa05030', '0x402010', '0x402010']], [w, h]);
  one('w-painted.png', PAINTED, [[skin, hair, brow]], [w, h], 7);
  await leftOvers({ film: at('w-film.mkv'), flat: at('w-flat.mkv'), width: RW, height: RH, moments: [{ frame: 0, stage: at('w-stage.png'), painted: at('w-painted.png'), target: at('w-more.png') }], large: { width: w, height: h } });
  const row = (n, y) => [...raw(at('w-more.png'), `crop=20:2:${Math.round((n + 0.45) * w) - 10}:${Math.round(0.25 * h) + y},scale=1:1:flags=area`).subarray(0, 3)];
  const far = (a, b) => Math.max(...a.map((v, c) => Math.abs(v - b[c])));
  assert.ok(far(row(0, 12), row(0, 3)) > 20, 'in its own moment there is skin on the lower half of the brow');
  near(row(5, 3), row(0, 3), 5, 'later it has the colour of the painted one');
  near(row(5, 12), row(5, 3), 3, 'up to its edge');
  assert.ok(far(row(0, -4), row(0, 60)) > 20, 'and the painted brow is above that of the stage');
  near(row(3, -4), row(3, 60), 3, 'later there is only skin');
  near(row(3, 8), row(3, 60), 3, 'behind the brow too');
});
test('a painted eye that lies beside that of the stage is brought to it, and a dark brow becomes that of the stage', async () => {
  const at = (n) => path.join(dir, n);
  const [w, h] = [720, 1280];
  const box = (x, y, wide, high, c) => `drawbox=${x}:${y}:${wide}:${high}:${c}:fill`;
  // A face, part 21, with hair, part 22. In it an eye with a coloured middle, and above it a brow of the same hair. off: how far to the right and
  // up the painter had them.
  const face = ([skin, hair, white, iris, brow], [x, y] = [0, 0]) => [box(216, 256, 288, 230, skin), box(216, 256, 288, 30, hair), box(300 + x, 370 - y, 60, 36, white), box(304 + x, 382 - y, 22, 22, iris), box(296 + x, 336 - y, 64, 12, brow)].join(',');
  const one = (name, colours, how, off) => { const a = layers(colours, w, h); ff(...a.slice(0, 5), `${a[5]},${face(how, off)}`, '-frames:v', '1', ...(/mkv/.test(name) ? ['-c:v', 'ffv1', '-pix_fmt', 'bgr0'] : []), at(name)); };
  const blue = (n, value) => `${code(n).slice(0, -2)}${value}`;
  one('b-flat.mkv', { sky: code(0), path: code(1), car: code(4) }, [code(21), code(22), blue(30, '40'), blue(31, '40'), blue(22, '48')]);
  one('b-stage.png', STAGE, ['0xa05030', '0x602010', '0xc09890', '0x503850', '0x602010']);
  const colours = ['0xd0a080', '0xc07828', '0xf0f0f0', '0x2050c0', '0x583018'];
  const done = async (name, off) => {
    one(`b-${name}.png`, PAINTED, colours, off);
    await match({ flat: at('b-flat.mkv'), width: w, height: h, pictures: [{ frame: 0, stage: at('b-stage.png'), painted: at(`b-${name}.png`), target: at(`b-${name}-out.png`) }] });
    return (x, y, file = `b-${name}-out.png`) => [...raw(at(file), `crop=4:4:${x - 2}:${y - 2},scale=1:1:flags=area`).subarray(0, 3)];
  };
  const skin = rgb(colours[0]);
  const beside = await done('beside', [30, 24]);
  near(beside(315, 393), rgb(colours[3]), 12, 'the iris is where the stage has it');
  near(beside(345, 380), rgb(colours[2]), 12, 'and the white of the eye');
  for (const [x, y, what] of [[375, 355, 'eye'], [335, 312, 'brow'], [380, 312, 'end of the brow']]) near(beside(x, y), skin, 6, `where the painted ${what} was, there is skin`);
  near(beside(325, 342), rgb(colours[1]), 8, 'the brow is where the stage has it, and has the colour of his hair');
  // One that lies where it belongs stays exactly as it was painted.
  const right = await done('right', [0, 0]);
  for (const [x, y] of [[315, 393], [345, 380], [325, 342], [335, 312], [250, 420]]) near(right(x, y), right(x, y, 'b-right.png'), 2, `nothing changes at ${x}, ${y}`);
});
test('a sleeve that is painted wider than on the stage leaves nothing on the car', async () => {
  const at = (n) => path.join(dir, n);
  const [w, h] = [720, 1280];
  const sleeve = (c, more = 0) => `drawbox=${340 - more}:${620 - more}:${90 + more}:${150 + more}:${c}:fill`;
  const one = (name, colours, more) => { const a = layers(colours, w, h); ff(...a.slice(0, 5), `${a[5]},${more}`, '-frames:v', '1', ...(/mkv/.test(name) ? ['-c:v', 'ffv1', '-pix_fmt', 'bgr0'] : []), at(name)); };
  one('s-flat.mkv', { sky: code(0), path: code(1), car: code(4) }, sleeve(code(48)));
  one('s-stage.png', STAGE, sleeve('0x504020'));
  one('s-film.mkv', STAGE, sleeve('0x504020'));
  one('s-painted.png', PAINTED, sleeve('0x90a040', 40));
  await leftOvers({ film: at('s-film.mkv'), flat: at('s-flat.mkv'), width: RW, height: RH, moments: [{ frame: 0, stage: at('s-stage.png'), painted: at('s-painted.png'), target: at('s-more.png') }], large: { width: w, height: h } });
  const spot = (n, x, y) => [...raw(at('s-more.png'), `crop=6:6:${n * w + x - 3}:${y - 3},scale=1:1:flags=area`).subarray(0, 3)];
  for (const [x, y] of [[306, 700], [320, 600], [400, 586], [380, 700]]) near(spot(4, x, y), spot(4, 500, 700), 3, `the car goes on at ${x}, ${y}`);
});
test('the light on somebody stays behind when he turns, what was painted in the wrong place is left out, and his skin never becomes white', async () => {
  const at = (n) => path.join(dir, n);
  const [w, h] = [720, 1280];
  const box = (x, y, wide, high, c) => `drawbox=${x}:${y}:${wide}:${high}:${c}:fill`;
  // A face, part 21, hair, part 22, and a cap, part 35. In front of the cap stands the frame of a window, part 5.
  const somebody = ([skin, hair, cap, frame], ...more) => [box(216, 286, 288, 200, skin), box(216, 226, 288, 60, hair), box(216, 120, 288, 106, cap), ...more, box(276, 100, 24, 124, frame)].join(',');
  const one = (name, colours, more) => { const a = layers(colours, w, h); ff(...a.slice(0, 5), `${a[5]},${more}`, '-frames:v', '1', ...(/mkv/.test(name) ? ['-c:v', 'ffv1', '-pix_fmt', 'bgr0'] : []), at(name)); };
  one('t-flat.mkv', { sky: code(0), path: code(1), car: code(4) }, somebody([code(21, HEAD), code(22, HEAD), code(35, HEAD), code(5)]));
  // The sun of the stage makes a part of his cheek white. The painter let the evening light fall onto the right half of the cap, and painted
  // the cap over the hair on the left.
  const rough = somebody(['0xa05030', '0x903010', '0x202060', '0x601008'], box(430, 380, 50, 60, '0xfff8f0'));
  for (const name of ['t-stage.png', 't-film.mkv']) one(name, STAGE, rough);
  one('t-painted.png', PAINTED, somebody(['0xd0a080', '0xc07828', '0x3050b0', '0xc04020'], box(360, 120, 144, 106, '0xa0a0b8'), box(216, 226, 100, 60, '0x3050b0')));
  const all = { film: at('t-film.mkv'), flat: at('t-flat.mkv'), width: w, height: h, moments: [{ frame: 0, stage: at('t-stage.png'), painted: at('t-painted.png'), target: at('t-more.png') }] };
  await leftOvers({ ...all, large: { width: w, height: h } });
  const spot = (n, x, y) => [...raw(at('t-more.png'), `crop=6:6:${n * w + x - 3}:${y - 3},scale=1:1:flags=area`).subarray(0, 3)];
  assert.ok(spot(4, 460, 170)[0] > spot(4, 250, 170)[0] + 40, 'the light on the cap is known');
  near(spot(6, 460, 170), spot(6, 250, 170), 3, 'but it does not travel along with him');
  near(spot(7, 288, 170), spot(4, 250, 170), 4, 'behind the frame his cap goes on as beside it');
  near(spot(4, 250, 256), spot(4, 460, 256), 8, 'no cap where his hair is');
  await likePainted({ ...all, target: at('t-out.mp4'), fps: 24, frames: 1 });
  near(colourAt(at('t-out.mp4'), 0, 455 / w, 410 / h), rgb('0xd0a080'), 12, 'his cheek in the sun');
});
test('the pattern of a painted shirt stays, although the stage draws another one, and so does a badge on a cap', async () => {
  const at = (n) => path.join(dir, n);
  const [w, h] = [720, 1280];
  const box = (x, y, wide, high, c) => `drawbox=${x}:${y}:${wide}:${high}:${c}:fill`;
  // A cap, part 35, a face, part 21, and a shirt, part 30. The stage has pale lines on the shirt too, but somewhere else.
  const somebody = ([skin, cap, shirt], ...more) => [box(216, 226, 288, 200, skin), box(216, 100, 288, 126, cap), box(180, 426, 360, 400, shirt), ...more].join(',');
  const one = (name, colours, more) => { const a = layers(colours, w, h); ff(...a.slice(0, 5), `${a[5]},${more}`, '-frames:v', '1', ...(/mkv/.test(name) ? ['-c:v', 'ffv1', '-pix_fmt', 'bgr0'] : []), at(name)); };
  one('p-flat.mkv', { sky: code(0), path: code(1), car: code(4) }, somebody([code(21, HEAD), code(35, HEAD), code(30)]));
  const lines = (from, c) => [0, 1, 2].map((n) => box(180, from + n * 120, 360, 16, c));
  for (const name of ['p-stage.png', 'p-film.mkv']) one(name, STAGE, somebody(['0xa05030', '0x801008', '0x801008'], ...lines(460, '0xc09078')));
  one('p-painted.png', PAINTED, somebody(['0xd0a080', '0xb01818', '0xb01818'], ...lines(520, '0xe8d8c0'), box(330, 140, 60, 50, '0xe8d8c0')));
  await leftOvers({ film: at('p-film.mkv'), flat: at('p-flat.mkv'), width: w, height: h, large: { width: w, height: h }, moments: [{ frame: 0, stage: at('p-stage.png'), painted: at('p-painted.png'), target: at('p-more.png') }] });
  const spot = (n, x, y) => [...raw(at('p-more.png'), `crop=6:6:${n * w + x - 3}:${y - 3},scale=1:1:flags=area`).subarray(0, 3)];
  const half = rgb('0xe8d8c0').map((v, c) => (v - rgb('0xb01818')[c]) / 2); // what the page adds is twice as much
  for (const [what, line, beside] of [['a pale line', [360, 528], [360, 560]], ['a badge', [360, 165], [270, 165]]]) {
    const [on, off] = [line, beside].map((place) => spot(3, ...place));
    near(on.map((v, c) => v - off[c]), half, 8, `${what} is as it was painted`);
    assert.ok(spot(1, ...line)[0] > 200, `${what} is trusted`);
  }
});
test('the same thing gets the same colour in all pictures, and what no other one shows goes along', async () => {
  const at = (n) => path.join(dir, n);
  // Pictures 0 and 4 of the flat film show the same parts. In the second painting everything is a third darker, and there is a hand, part 5.
  const flat = { sky: code(0), path: code(1), car: code(4) };
  ff(...layers(flat).slice(0, 2), '-i', `${layers(flat)[3]}:r=24:d=1`, ...layers(flat).slice(4, 5), `${layers(flat)[5]},drawbox=0:${RH * 0.8}:${RW / 3}:${RH * 0.2}:${code(5)}:fill:enable='gte(n\\,4)'`, '-c:v', 'ffv1', '-pix_fmt', 'bgr0', at('m-flat.mkv'));
  const less = (hex) => `0x${rgb(hex).map((v) => Math.round(v * 0.7).toString(16).padStart(2, '0')).join('')}`;
  const hand = (c) => `drawbox=0:${1280 * 0.8}:240:${1280 * 0.2}:${c}:fill`;
  const draw = (name, colours, more = 'null') => { const a = layers(colours, 720, 1280); ff(...a.slice(0, 5), `${a[5]},${more}`, '-frames:v', '1', at(name)); };
  draw('m-s0.png', STAGE);
  draw('m-s1.png', STAGE, hand('0xb06040'));
  draw('m-p0.png', PAINTED);
  draw('m-p1.png', Object.fromEntries(Object.entries(PAINTED).map(([k, v]) => [k, less(v)])), hand('0x806050'));
  const changed = await match({ flat: at('m-flat.mkv'), width: 720, height: 1280, pictures: [{ frame: 0, stage: at('m-s0.png'), painted: at('m-p0.png'), target: at('m-one.png') }, { frame: 4, stage: at('m-s1.png'), painted: at('m-p1.png'), target: at('m-two.png') }] });
  assert.ok(changed.every((v) => v > 0.1 && v < 0.25), `both change a little: ${changed}`);
  const half = (hex) => rgb(hex).map((v) => v * 0.85);
  for (const file of ['m-one.png', 'm-two.png']) {
    near(colourAt(at(file), 0, 0.5, 0.5), half(PAINTED.car), 4, 'the car in the middle between both');
    near(colourAt(at(file), 0, 0.1, 0.1), rgb(PAINTED.sky), 4, 'one sky');
  }
  near(colourAt(at('m-two.png'), 0, 0.15, 0.92), rgb('0x806050').map((v) => v * 1.2), 12, 'the hand');
});
test('every picture gets the sky of the stage in the colours of the painting, without the sun that nobody asked for', async () => {
  const at = (n) => path.join(dir, n);
  const [w, h] = [720, 1280];
  const things = (ground, car) => `drawbox=0:${h * 0.55}:${w}:${h * 0.45}:${ground}:fill,drawbox=${w * 0.3}:${h * 0.4}:${w * 0.4}:${h * 0.3}:${car}:fill`;
  const draw = (name, sky, ...more) => ff('-f', 'lavfi', '-i', `color=black:s=${w}x${h}`, '-vf', ['format=gbrp', `geq=${sky}`, ...more].join(','), '-frames:v', '1', at(name));
  ff(...layers({ sky: code(0), path: code(1), car: code(4) }, RW, RH), '-frames:v', '1', '-c:v', 'ffv1', '-pix_fmt', 'bgr0', at('k-flat.mkv'));
  // The lower, the brighter, on the stage and in the painting. The painting has a sun, and somebody's cap stands out a little over the car.
  draw('k-stage.png', "r='60+Y*0.15':g='30+Y*0.1':b=60", things(STAGE.path, STAGE.car));
  draw('k-painted.png', "r='30+Y*0.25':g='4+Y*0.06':b=16", 'drawbox=560:440:160:160:0xfff060:fill', things(PAINTED.path, PAINTED.car), `drawbox=${w * 0.45}:${h * 0.4 - 10}:${w * 0.1}:60:0x2040a0:fill`);
  await match({ flat: at('k-flat.mkv'), width: w, height: h, pictures: [{ frame: 0, stage: at('k-stage.png'), painted: at('k-painted.png'), target: at('k-out.png') }] });
  const sky = (y) => [30 + y * h * 0.25, 4 + y * h * 0.06, 16];
  near(colourAt(at('k-out.png'), 0, 0.9, 0.42), sky(0.42), 10, 'where the sun was');
  near(colourAt(at('k-out.png'), 0, 0.1, 0.42), sky(0.42), 10, 'on the other side');
  near(colourAt(at('k-out.png'), 0, 0.1, 0.1), sky(0.1), 10, 'far up');
  near([...raw(at('k-out.png'), `crop=4:4:${w / 2}:${h * 0.4 - 7},scale=1:1:flags=area`).subarray(0, 3)], rgb('0x2040a0'), 6, 'the cap');
  near(colourAt(at('k-out.png'), 0, 0.1, 0.8), rgb(PAINTED.path), 4, 'the ground');
});
test('a pane that was painted as a white board becomes clear again, and a clear one stays as it was painted', async () => {
  const at = (n) => path.join(dir, n);
  const [w, h] = [720, 1280];
  const pane = (c, W, H) => `drawbox=${W * 0.05}:${H * 0.7}:${W * 0.2}:${H * 0.12}:${c}:fill`;
  const draw = (name, colours, more, ...size) => { const a = layers(colours, ...size); ff(...a.slice(0, 5), `${a[5]},${more}`, '-frames:v', '1', ...(/mkv/.test(name) ? ['-c:v', 'ffv1', '-pix_fmt', 'bgr0'] : []), at(name)); };
  draw('b-flat.mkv', { sky: code(0), path: code(1), car: code(4) }, pane('0x3010ff', RW, RH), RW, RH); // the path, part 1, behind glass
  draw('b-stage.png', STAGE, 'null', w, h);
  for (const [glass, wanted, say] of [['0xe8e8f0', PAINTED.path, 'the board is gone'], ['0x605048', '0x605048', 'a little shine stays']]) {
    draw('b-painted.png', PAINTED, pane(glass, w, h), w, h);
    await match({ flat: at('b-flat.mkv'), width: w, height: h, pictures: [{ frame: 0, stage: at('b-stage.png'), painted: at('b-painted.png'), target: at('b-out.png') }] });
    near(colourAt(at('b-out.png'), 0, 0.15, 0.76), rgb(wanted), 6, say);
    near([...raw(at('b-out.png'), `crop=2:40:${w * 0.05 - 2}:${h * 0.74},scale=1:1:flags=area`).subarray(0, 3)], rgb(PAINTED.path), 6, `${say}, nothing of it beside the pane`);
    near(colourAt(at('b-out.png'), 0, 0.5, 0.5), rgb(PAINTED.car), 4, 'the car stays as it is');
  }
});
test('a picture that shows another view is told from one that kept it', async () => {
  const at = (n) => path.join(dir, n);
  ff(...layers(STAGE, 720, 1280), '-frames:v', '1', at('v-a.png'));
  ff(...layers(PAINTED, 720, 1280), '-frames:v', '1', at('v-b.png'));
  ff('-f', 'lavfi', '-i', 'color=0x503020:s=720x1280', '-vf', 'drawbox=100:200:200:700:0x203050:fill,drawbox=450:700:250:300:0xa0a020:fill', '-frames:v', '1', at('v-c.png'));
  const [kept, other] = [await sameView(at('v-a.png'), at('v-b.png')), await sameView(at('v-a.png'), at('v-c.png'))];
  assert.ok(kept > KEPT + 0.1 && other < KEPT - 0.1, `${kept} and ${other}`);
});
test('two pieces become one film without a jump, also when the second one came out darker', async () => {
  const at = (n) => path.join(dir, n);
  // Every picture has its own brightness, so that a missing or a doubled one is seen.
  const piece = (name, from, to, off) => ff('-f', 'lavfi', '-i', `color=black:s=64x64:r=24:d=${(to - from + 1) / 24}`, '-vf', `geq=lum='60+(N+${from})/2+${off}':cb=128:cr=128`, '-c:v', 'libx264', '-qp', '0', '-pix_fmt', 'yuv420p', at(name));
  piece('p1.mp4', 0, 96, 0);
  piece('p2.mp4', 88, 192, -5);
  await joinPieces(piecesOf(193).map((p, i) => ({ ...p, file: at(`p${i + 1}.mp4`) })), at('joined.mp4'));
  const all = raw(at('joined.mp4'), 'scale=1:1:flags=area');
  assert.equal(all.length, 193 * 3);
  const light = Array.from({ length: 193 }, (_, i) => all[i * 3]);
  const steps = light.slice(1).map((v, i) => v - light[i]);
  // Two steps of brightness in the film are 2.3 here, which FFmpeg 9 rounds up to 3. Eight pictures too many or too few would be 5.
  assert.ok(Math.max(...steps.map(Math.abs)) <= 3, `no jump: ${steps}`);
  assert.ok(Math.abs((light[192] - light[0]) - 192 / 2 * 1.164) < 5, `as bright as it should be: ${light[0]} to ${light[192]}`);
});

// ---------- The whole way ----------
const png = (args, file) => { ff(...args, '-frames:v', '1', file); return fs.readFileSync(file); };
const PAGE = {
  picture: (w, h, exact) => (exact ? png(layers(STAGE, w, h), path.join(dir, 'page.png')) : png([...layers(STAGE, w, h), '-q:v', '2'], path.join(dir, 'page.jpg'))),
  parts: (w, h) => png(layers({ sky: code(0), path: code(1), car: code(4) }, w, h), path.join(dir, 'parts.png')),
  depth: (w, h) => png(layers({ sky: '0x000000', path: '0x606060', car: '0xa0a0a0' }, w, h), path.join(dir, 'depth.png')),
  painted: (w, h) => png(['-f', 'lavfi', '-i', `color=0x808080:s=${w}x${h}`], path.join(dir, 'painted.png')),
};
let blank = false; // a page that can't lay the paintings on
let drawn = [];
const gone = new AbortController();
const page = (async () => {
  while (!gone.signal.aborted) {
    const { drawing } = await (await fetch(`${base}/api/draw?page=p`, { signal: gone.signal })).json();
    if (!drawing) continue;
    drawn.push(drawing);
    if (drawing.paintings) for (const p of drawing.paintings) p.bytes = (await (await fetch(base + p.url)).arrayBuffer()).byteLength;
    if (blank && drawing.paintings) { await call('POST', `/api/draw/${drawing.id}/failed?page=p`, { message: 'no graphics' }); continue; }
    const one = PAGE[drawing.mode](drawing.width, drawing.height, drawing.png);
    for (let from = 0; from < drawing.frames; from += 24) {
      const count = Math.min(24, drawing.frames - from);
      const r = await call('POST', `/api/draw/${drawing.id}/frames?page=p&from=${from}&count=${count}`, Buffer.concat(Array(count).fill(one)), drawing.png ? 'image/png' : 'image/jpeg');
      if (r.status !== 200) break;
    }
  }
})().catch((err) => { if (err.name !== 'AbortError') throw err; });
test.after(() => { gone.abort(); return page; });

// The picture model paints what the stage shows in other colours, and the video model gives back what it was told to follow.
let look = PAINTED;
comfy.paint = (inputs, target) => { ff(...layers(look, inputs.width, inputs.height), '-frames:v', '1', target); return true; };
let told = [];
comfy.film = (inputs, target) => {
  if (!inputs.plan) return false;
  const plan = JSON.parse(inputs.plan);
  told.push({ ...inputs, plan, before: plan.before && { frames: many(plan.before), colour: colourAt(plan.before, 0, 0.5, 0.5) }, guide: { frames: many(plan.guides[0][0]), size: ff('-i', plan.guides[0][0], '-frames:v', '1', '-f', 'null', '-') } });
  ff('-i', plan.guides[0][0], '-vf', 'scale=out_color_matrix=bt601:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '12', '-an', target);
  return true;
};
const addons = () => { for (const id of ['real', 'depth']) { const f = addonFile(id); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.closeSync(fs.openSync(f, 'w')); fs.truncateSync(f, ADDONS[id].bytes); } };
function create() {
  const now = new Date().toISOString();
  return store.saveProject({
    id: store.newId(), title: 'Out of gas', idea: hill.idea, mode: 'gaming', options: sanitizeOptions({ kind: 'nostalgia', light: 'red' }), cast: {}, exports: [], createdAt: now,
    uses: hill.uses.map((u) => ({ ...u, pictures: [] })), scenes: [{ ...hill.scenes[0], title: 'One', narration: '', durationSec: 5 }],
  }).id;
}
const fileOf = (id, url) => path.join(dir, 'data', 'projects', id, 'media', path.basename(url));

test('from the rough film to eight finished seconds', async () => {
  addons();
  const id = await create();
  let { meeting: m } = await get(id);
  assert.equal(m.on, true);
  assert.deepEqual([m.missing, m.rough, m.take, m.line, m.name], [5, null, null, 'Wait... Bill?', 'Bill']);
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'meeting', sceneId: 'film' })).status, 400, 'nothing is filmed before the pictures are there');

  // The stage draws, and five pictures are painted.
  let run = await work(id, 'paint');
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(drawn.map((d) => [d.mode, d.width, d.fps, d.frames, !!d.png]), [['picture', 720, 48, 385, true], ['parts', 720, 24, 193, true], ['picture', 720, 1, 5, true], ['painted', 720, 24, 193, true]]);
  assert.deepEqual(drawn[2].times, MOMENTS.map((x) => x.frame / 24));
  // The page lays the paintings onto the stage, each at its own moment, and they can be seen in motion before anything is filmed.
  assert.deepEqual(drawn[3].paintings.map((p) => Math.round(p.at * 24)), [0, 25, 70, 148, 192]);
  assert.ok(drawn[3].paintings.every((p) => p.bytes > 1000), 'the page can load them');
  ({ meeting: m } = await get(id));
  assert.equal(m.missing, 0);
  assert.ok(m.rough.url && m.pictures.every((p) => p.url && p.versions.length === 1 && !p.moved));
  near(colourAt(fileOf(id, m.moving.url), 100, 0.5, 0.5), rgb(PAINTED.car), 8, 'the car in the moving preview');
  const paints = comfy.log.map((g) => Object.values(g).find((n) => /Edit/.test(n.class_type)).inputs);
  assert.equal(paints.length, 5);
  assert.match(paints[0].prompt, /has just recognized an old friend/);
  assert.match(paints[4].prompt, /looks down at his own feet/);
  assert.ok(m.pictures.every((p) => /match-/.test(p.url)), 'they are matched to each other, and all have the same sky');

  // One of them once more. The others stay, but go by its colours now, and the way back is the same again.
  look = { ...PAINTED, car: '0x204060' };
  run = await work(id, 'again-know');
  assert.equal(run.status, 'done', run.error);
  const after = (await get(id)).meeting;
  assert.equal(comfy.log.length, 6, 'only this one is painted again');
  assert.ok(after.moving && after.moving.url !== m.moving.url);
  const moving = m.moving.url;
  assert.notEqual(after.pictures.find((p) => p.id === 'walk').url, m.pictures.find((p) => p.id === 'walk').url);
  assert.equal(after.pictures.find((p) => p.id === 'walk').now, m.pictures.find((p) => p.id === 'walk').now);
  const know = m.pictures.find((p) => p.id === 'know');
  ({ body: { meeting: m } } = await call('PUT', `/api/projects/${id}/meeting`, { picture: { id: 'know', version: know.now } }));
  assert.deepEqual([m.missing, m.pictures.find((p) => p.id === 'know').versions.length, m.moving.url], [0, 2, moving]);
  assert.ok(fs.existsSync(fileOf(id, m.pictures.find((p) => p.id === 'walk').url)));
  // A wish only takes the pictures with it that it has to do with, and without it they are all back.
  ({ body: { meeting: m } } = await call('PUT', `/api/projects/${id}/meeting`, { note: 'his stubble is lighter' }));
  assert.equal(m.missing, 3);
  ({ body: { meeting: m } } = await call('PUT', `/api/projects/${id}/meeting`, { note: '' }));
  assert.equal(m.missing, 0);
  look = PAINTED;

  // Filmed in two pieces, the second one going on from the end of the first.
  drawn = [];
  run = await work(id, 'film');
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(drawn, [], 'what the video model follows was there already');
  assert.deepEqual(told.map((t) => [t.width, t.height, t.num_frames, t.guide.frames, t.before?.frames ?? null]), [[576, 1024, 97, 97, null], [576, 1024, 105, 105, 9]]);
  assert.deepEqual(told.map((t) => t.plan.pictures.map(([, frame, firm]) => [frame, firm])), [[[0, 1], [25, 0.85], [70, 0.85]], [[60, 0.85], [104, 0.85]]]);
  assert.ok(told.every((t) => t.plan.loras[0][0] === addonFile('real') && /^3DREAL/.test(t.prompt)));
  near(told[1].before.colour, rgb(PAINTED.car), 8, 'the end that it goes on from');
  let p = await get(id);
  m = p.meeting;
  assert.ok(m.take.same && m.take.heard && Math.abs(m.take.seconds - 8) < 0.15, JSON.stringify(m.take));
  const film = fileOf(id, m.take.url);
  near(colourAt(film, 100, 0.5, 0.5), rgb(PAINTED.car), 8, 'the car has the colour of the paintings');
  const about = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', film]).stdout).streams;
  assert.deepEqual(about.map((s) => s.codec_type).sort(), ['audio', 'video']);
  assert.deepEqual([about.find((s) => s.width).width, about.find((s) => s.width).height], [1080, 1920]);
  assert.equal(p.exports[0].film, true);
  assert.ok(p.exports[0].meeting === m.take.id && p.exports[0].seen);
  assert.ok(!fs.readdirSync(path.dirname(film)).some((f) => /^(cut|end|air|sound|making|more|layer)-/.test(f)), 'nothing is left lying around');

  // Other words, in somebody's own voice: only the sound is made again.
  const wav = path.join(dir, 'me.wav');
  ff('-f', 'lavfi', '-i', 'sine=frequency=300:duration=1.4', '-af', 'adelay=900|900,apad=pad_dur=0.8', wav);
  let r = await call('POST', `/api/projects/${id}/meeting/voice`, fs.readFileSync(wav), 'audio/wav');
  assert.equal(r.status, 200, r.body.error);
  assert.deepEqual([r.body.meeting.voice.who, r.body.meeting.take.heard], ['own', false]);
  const filmed = comfy.log.length;
  run = await work(id, 'sound');
  assert.equal(run.status, 'done', run.error);
  assert.equal(comfy.log.length, filmed, 'nothing was filmed again');
  m = (await get(id)).meeting;
  assert.ok(m.take.heard);
  const loud = (from, to) => Number(/mean_volume: (-?[\d.]+)/.exec(spawnSync('ffmpeg', ['-hide_banner', '-ss', String(from), '-t', String(to - from), '-i', fileOf(id, m.take.url), '-af', 'bandpass=f=300:w=40,volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1]);
  assert.ok(loud(5.7, 6.7) > loud(2, 3) + 12, `the voice is heard where it belongs: ${loud(5.7, 6.7)} against ${loud(2, 3)}`);

  // Sean says them, with directions that nobody hears, and only once for the same words. When he can't, the film is there all the same.
  assert.equal((await call('PUT', '/api/voices', { key: KEY })).status, 200);
  ({ body: { meeting: m } } = await call('PUT', `/api/projects/${id}/meeting`, { who: 'sean' }));
  assert.equal(m.take.heard, false);
  assert.equal((await work(id, 'sound')).status, 'done');
  assert.deepEqual(eleven.asked.map((a) => [a.text, a.voice]), [['[quietly, unsure] Wait... [softly, hopeful] Bill?', 'v1']]);
  m = (await get(id)).meeting;
  assert.deepEqual([m.take.heard, m.voice.who, m.unspoken], [true, 'sean', null]);
  assert.ok(loud(5.4, 6.8) > loud(2, 3) + 12);
  await call('PUT', `/api/projects/${id}/meeting`, { who: 'none' });
  await work(id, 'sound');
  await call('PUT', `/api/projects/${id}/meeting`, { who: 'sean' });
  await work(id, 'sound');
  assert.equal(eleven.asked.length, 1);
  await call('PUT', `/api/projects/${id}/meeting`, { line: 'Hey... is that you?' });
  eleven.plan.refuse = 'something';
  run = await work(id, 'sound');
  eleven.plan.refuse = null;
  assert.equal(run.status, 'done', run.error);
  m = (await get(id)).meeting;
  assert.ok(m.unspoken && m.take && !m.take.heard, 'the page says that the words are missing');
  await work(id, 'sound');
  m = (await get(id)).meeting;
  assert.deepEqual([m.take.heard, m.unspoken, eleven.asked.at(-1).text], [true, null, '[quietly, unsure] Hey... [softly, hopeful] is that you?']);

  // The other way follows how far away everything is.
  await call('PUT', `/api/projects/${id}/meeting`, { way: 'depth' });
  assert.equal((await get(id)).meeting.take.same, false);
  [told, drawn] = [[], []];
  run = await work(id, 'film');
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(drawn.map((d) => [d.mode, d.frames]), [['depth', 193]]);
  assert.ok(told.every((t) => t.plan.loras[0][0] === addonFile('depth') && !/3DREAL/.test(t.prompt)));
  m = (await get(id)).meeting;
  assert.deepEqual([m.takes.length, m.take.way, m.take.same], [2, 'depth', true]);
  // The film from before is still there.
  ({ body: { meeting: m } } = await call('PUT', `/api/projects/${id}/meeting`, { take: m.takes[0] }));
  assert.equal(m.take.way, 'real');

  // Without the video model: the 3D film with the pictures on it, with the same sound.
  await call('PUT', `/api/projects/${id}/meeting`, { way: 'stage' });
  told = [];
  const jobs = comfy.log.length;
  run = await work(id, 'film');
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual([told.length, comfy.log.length - jobs], [0, 0]);
  m = (await get(id)).meeting;
  assert.ok(m.take.way === 'stage' && m.take.same && m.take.heard && Math.abs(m.take.seconds - 8) < 0.15 && m.takes.length === 3);
  near(colourAt(fileOf(id, m.take.url), 100, 0.5, 0.5), rgb(PAINTED.car), 8, 'the car in it');

  // The older way is one press away, and back.
  ({ body: { meeting: m } } = await call('PUT', `/api/projects/${id}/meeting`, { off: true }));
  assert.equal(m.on, false);
  ({ body: { meeting: m } } = await call('PUT', `/api/projects/${id}/meeting`, { off: false }));
  assert.ok(m.on && m.take);
});

test('the own picture of the vehicle goes along wherever it is in view, and nothing is filmed before a yes beside the originals', async () => {
  addons();
  told = [];
  look = PAINTED;
  const id = create();
  fs.mkdirSync(mediaDir(id), { recursive: true });
  for (const [name, colour, size] of [['own-hero.png', '0x8a5a2a', '400x800'], ['own-car.png', '0x2a8a5a', '800x500']]) ff('-f', 'lavfi', '-i', `color=${colour}:s=${size}`, '-frames:v', '1', path.join(mediaDir(id), name));
  const saved = store.getProject(id);
  store.saveProject({ ...saved, uses: saved.uses.map((u) => ({ ...u, way: 'preserve', pictures: [u.type === 'character' ? 'own-hero.png' : 'own-car.png'] })) });
  const jobs = (from) => comfy.log.slice(from).map((g) => ({ prompt: Object.values(g).find((n) => n.inputs.prompt).inputs.prompt, pictures: Object.values(g).filter((n) => n.class_type === 'LoadImage').length }));
  drawn = [];
  const laid = () => drawn.filter((d) => d.mode === 'painted').length;

  // Before anything is painted the page can say what each of the five gets, and why something stays out.
  const { scenes } = (await call('GET', `/api/projects/${id}/approval/gets`)).body;
  assert.deepEqual(scenes.map((s) => [s.id, s.sent.map((x) => x.sort).join(' '), s.done]), [['moment-walk', 'place vehicle', false], ['moment-glance', 'place', false], ['moment-see', 'place character vehicle', false], ['moment-ask', 'place character vehicle', false], ['moment-know', 'place character vehicle', false]]);
  assert.match(scenes[1].left.find((l) => l.name === 'Jeep').why, /not in view/);

  let from = comfy.log.length;
  let run = await work(id, 'paint');
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(jobs(from).map((j) => j.pictures), [3, 3, 3, 2, 1], 'the 3D film, the hero, and the vehicle where it is seen');
  assert.match(jobs(from)[0].prompt, /made in exactly the same style as in image 2.*Image 3 shows the jeep that stands there\. The jeep in image 1 becomes exactly this one.*in exactly the same style as in image 3/);
  assert.match(jobs(from)[3].prompt, /Image 2 shows the jeep that stands there/);
  assert.equal(jobs(from).at(-1).prompt, scenes[1].words, 'what the page said before is what was sent');

  // Four of them show somebody's own, and they stand beside the originals. The look at the shoes doesn't. None of them is set in motion before the yes.
  let video = await get(id);
  assert.deepEqual([video.waiting, video.meeting.moving, laid()], [{ kind: 'meeting', sceneId: 'paint', tries: 1, for: 'yes' }, null, 0]);
  assert.deepEqual(video.asks.map((a) => [a.id, a.made, a.originals.map((o) => o.name).join(' ')]), ['walk', 'see', 'ask', 'know'].map((m) => [`moment-${m}`, 'generated', 'Bill Jeep']));
  run = await work(id, 'film');
  assert.deepEqual([run.status, told.length], ['done', 0], 'nothing is filmed yet');
  assert.deepEqual((await get(id)).waiting, { kind: 'meeting', sceneId: 'film', tries: 1, for: 'yes' });

  // One of them should be different. Only that one is painted again, and only that one is told so.
  // Somebody presses Stop while that is painted, and then another button. It is painted first, whatever the button is, and they are asked about it.
  const stopped = async (says) => {
    const begun = comfy.log.length;
    comfy.delay = 5000;
    for (const [m, said] of says) assert.equal((await call('POST', `/api/projects/${id}/approval/moment-${m}`, said)).status, 200);
    for (let i = 0; i < 400 && comfy.log.length === begun; i += 1) await new Promise((r) => { setTimeout(r, 25); });
    await call('POST', `/api/projects/${id}/stop`);
    assert.equal((await finished(id)).status, 'stopped');
    comfy.delay = 30;
    video = await get(id);
    assert.deepEqual([video.asks, video.ordered], [[], 1]);
  };
  await stopped([['see', { answer: 'again' }], ...['walk', 'ask', 'know'].map((m) => [m, { answer: 'yes' }])]);
  from = comfy.log.length;
  run = await work(id, 'film');
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual([jobs(from).length, told.length, (await get(id)).asks.map((a) => a.id)], [1, 0, ['moment-see']], 'the one that they did not want is not filmed');
  await stopped([['see', { answer: 'change', note: 'The grass is higher' }]]);
  from = comfy.log.length;
  run = await work(id, 'paint');
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(jobs(from).map((j) => /The grass is higher\./.test(j.prompt)), [true]);
  video = await get(id);
  assert.deepEqual(video.asks.map((a) => [a.id, a.before?.said, a.before?.note]), [['moment-see', 'change', 'The grass is higher']]);
  assert.deepEqual([told.length, laid(), video.waiting.sceneId], [0, 0, 'film']);

  // After the last yes it films what had to wait.
  assert.equal((await call('POST', `/api/projects/${id}/approval/moment-see`, { answer: 'yes' })).status, 200);
  run = await finished(id);
  assert.equal(run.status, 'done', run.error);
  video = await get(id);
  assert.ok(told.length > 0 && video.meeting.take?.same, 'the film is there, made from the approved pictures');
  assert.deepEqual([video.asks, video.waiting], [[], undefined]);

  // One more try of a picture is asked about too. After the yes the five are laid onto the moving film by themselves, and nothing is filmed for it.
  [told, drawn] = [[], []];
  run = await work(id, 'again-know');
  assert.equal(run.status, 'done', run.error);
  video = await get(id);
  assert.deepEqual([video.asks.map((a) => a.id), video.waiting?.sceneId, video.meeting.moving, laid()], [['moment-know'], 'paint', null, 0]);
  assert.equal((await call('POST', `/api/projects/${id}/approval/moment-know`, { answer: 'yes' })).status, 200);
  run = await finished(id);
  assert.equal(run.status, 'done', run.error);
  video = await get(id);
  assert.deepEqual([!!video.meeting.moving, laid(), told.length, video.asks, video.waiting], [true, 1, 0, [], undefined]);

  // Pictures from before the vehicle went along are still theirs, and the page says that it is missing in them.
  const older = store.getProject(id);
  for (const k of Object.values(older.meeting.keys)) for (const v of k.versions) delete v.of.car;
  store.saveProject(older);
  video = await get(id);
  assert.equal(video.meeting.missing, 0);
  assert.deepEqual(video.meeting.pictures.map((x) => x.without), ['Jeep', null, 'Jeep', 'Jeep', 'Jeep']);
});

test('a film that was stopped goes on with the piece that is missing', async () => {
  addons();
  const id = await create();
  blank = true; // the page can't lay the pictures on, and their colours alone are enough to go on
  assert.equal((await work(id, 'paint')).status, 'done');
  told = [];
  const film = comfy.film;
  comfy.film = (inputs, target, given) => { film(inputs, target, given); if (told.length === 1) comfy.failNext = 'the Mac fell asleep'; return true; };
  let run = await work(id, 'film');
  comfy.film = film;
  blank = false;
  assert.equal(run.status, 'failed');
  assert.match(run.error, /fell asleep/);
  let { meeting: m } = await get(id);
  assert.deepEqual([m.begun, m.take, Math.round(m.first.seconds)], [1, null, 4], 'what was filmed can be looked at already');
  run = await work(id, 'film');
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(told.map((t) => t.num_frames), [97, 105], 'the first piece was not filmed again');
  ({ meeting: m } = await get(id));
  assert.deepEqual([m.begun, m.first, m.takes.length, m.tries], [0, null, 1, 1]);

  // An AI engine from before the update says what to do.
  comfy.oldEngine = true;
  run = await work(id, 'film');
  comfy.oldEngine = false;
  assert.equal(run.status, 'failed');
  assert.match(run.error, /Quit ComfyUI/);
});

test('a picture that lost its view is painted at most three times, and the best one stays', async () => {
  const id = await create();
  const paint = comfy.paint;
  const from = comfy.log.length;
  comfy.paint = (inputs, target) => { ff('-f', 'lavfi', '-i', `color=0x503020:s=${inputs.width}x${inputs.height}`, '-vf', 'drawbox=100:200:200:700:0x203050:fill,drawbox=450:700:250:300:0xa0a020:fill', '-frames:v', '1', target); return true; };
  const run = await work(id, 'paint');
  comfy.paint = paint;
  assert.equal(run.status, 'done', run.error);
  assert.equal(comfy.log.length - from, 15);
  const { meeting: m } = await get(id);
  assert.ok(m.pictures.every((p) => p.url && p.moved && p.versions.length === 1), 'they are shown, and the page says that the view may have moved');
});

test('an update never takes away what was painted, and a better 3D film is used when somebody wants it', () => {
  const [, newest, before] = /const DIRECTED = '([^']+)';\nconst EARLIER = \['([^']+)'/.exec(fs.readFileSync(new URL('../src/encounter/film.js', import.meta.url), 'utf8'));
  const project = { ...structuredClone(hill), id: 'painted-before' };
  const media = mediaDir(project.id);
  fs.mkdirSync(media, { recursive: true });
  const file = (name) => { fs.writeFileSync(path.join(media, name), 'x'); return name; };
  const ids = picturesOf(project).map((p) => p.id);
  const { looks } = meetingOf(project);
  assert.ok(looks.someone.tuft);
  const { tuft, ...someone } = looks.someone;
  const drawn = (directed) => {
    // The stage of before knew nothing of a tuft of hair.
    const key = fingerprint(directed, directed === newest ? looks : { someone, car: looks.car });
    project.meeting.roughs[key] = { plan: { seconds: 8 }, frames: 193, film: file(`rough-${key}.mp4`), flat: file(`parts-${key}.mkv`), stills: Object.fromEntries(ids.map((id) => [id, file(`rough-${key}-${id}.png`)])) };
    return key;
  };
  const stand = () => { const { missing, better, before: back, rough } = describeMeeting(project); return [missing, better, back, rough?.url.split('rough-')[1].split('.')[0] ?? null]; };
  project.meeting = { roughs: {}, keys: {} };
  const old = drawn(before);
  const painted = (rough, id) => { (project.meeting.keys[id] ??= { versions: [] }).versions.push({ id: `${id}-${rough}`, of: { ...picturesOf(project).find((p) => p.id === id).of, rough }, file: file(`${id}-${rough}.png`) }); };
  painted(old, 'walk');
  assert.deepEqual(stand(), [5, null, false, null], 'they were not all painted from the earlier one, so the newer one is drawn');
  for (const id of ids.filter((x) => x !== 'walk')) painted(old, id);
  assert.deepEqual(stand(), [0, 'new', false, old], 'all five are still there after the update');
  assert.throws(() => changeMeeting(structuredClone(hill), { stage: 'before' }), /no earlier/);

  changeMeeting(project, { stage: 'newest' });
  assert.deepEqual(stand(), [5, null, true, null], 'now a new rough film is to be drawn');
  const now = drawn(newest);
  assert.deepEqual(stand(), [5, null, true, now]);
  changeMeeting(project, { stage: 'before' });
  assert.deepEqual(stand(), [0, 'new', false, old], 'and the earlier ones can come back');
  for (const id of ids) painted(now, id);
  assert.deepEqual(stand(), [0, 'painted', false, old], 'now there are two sets');
  delete project.meeting.stage;
  assert.deepEqual(stand(), [0, null, true, now], 'who never chose sees what is newest');

  project.uses[0].description = 'blue cap, brown hair, white shirt';
  assert.deepEqual(stand(), [5, null, false, null], 'pictures of somebody who looked different are not his');
});

test('nonsense is refused', async () => {
  const id = await create();
  for (const body of [{ way: 'magic' }, { who: 'somebody' }, { who: 'own' }, { take: '1' }, { picture: { id: 'know', version: '1' } }]) assert.ok((await call('PUT', `/api/projects/${id}/meeting`, body)).status >= 400, JSON.stringify(body));
  for (const step of ['again-know', 'sound', 'dance']) assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'meeting', sceneId: step })).status, 400, step);
  const project = structuredClone(hill);
  changeMeeting(project, { line: '  Is that [shouting] you,   Bill?  ' });
  assert.equal(describeMeeting(project).line, 'Is that shouting you, Bill?');
  changeMeeting(project, { line: '' });
  assert.equal(describeMeeting(project).line, 'Wait... Bill?');
  assert.ok(picturesOf(project).every((p) => !p.ready));
});
test('while a piece is filmed, the engine tells how far it is and how long a step takes', () => {
  const log = path.join(dir, 'data', 'comfyui.log');
  fs.mkdirSync(path.dirname(log), { recursive: true });
  fs.writeFileSync(log, 'Starting server\nDenoising: 100%|##########| 8/8 [00:10<00:00,  1.25s/it]\n');
  const since = logSize();
  assert.equal(stepsDone(since), null, 'what was there before says nothing');
  fs.appendFileSync(log, '[phase] text\n\rDenoising:   0%|          | 0/8 [00:00<?, ?it/s]');
  assert.equal(stepsDone(since), null);
  fs.appendFileSync(log, '\rDenoising:  12%|█▎        | 1/8 [01:01<07:09, 61.42s/it]\n[estimate] denoising: ~7m remaining\n\rDenoising:  25%|██▌       | 2/8 [01:54<05:39, 56.60s/it]');
  assert.deepEqual(stepsDone(since), { step: 2, of: 8, perStep: 56.6 });
  fs.appendFileSync(log, '\rDenoising:  38%|###8      | 3/8 [00:02<00:01,  2.50it/s]');
  assert.deepEqual(stepsDone(since), { step: 3, of: 8, perStep: 0.4 });
  fs.rmSync(log);
});
test('a recording is cut down to its words', async () => {
  const [a, b] = ['w-in.wav', 'w-out.wav'].map((n) => path.join(dir, n));
  ff('-f', 'lavfi', '-i', 'sine=frequency=300:duration=1', '-af', 'adelay=1500|1500,apad=pad_dur=1.5', a);
  const long = await onlyWords(a, b);
  assert.ok(long > 1 && long < 1.35, String(long));
});
test('a name that the voice said twice is heard once', async () => {
  const [a, b] = ['twice-in.wav', 'twice-out.wav'].map((n) => path.join(dir, n));
  // "Wait", "Bill?" and once more "Bill?", as Sean said it in the film of 29 December 2026
  ff('-f', 'lavfi', '-i', "aevalsrc='0.4*sin(2*PI*220*t)*(between(t,0.4,0.7)+between(t,1.35,1.7)+between(t,2.4,2.8))':d=3.4", a);
  const text = '[quietly, unsure] Wait... [softly, hopeful] Bill?';
  const [as, once] = [await onlyWords(a, b), await onlyWords(a, b, { text })];
  assert.ok(as > 2.4 && once > 1.3 && once < 1.75, `${as} and ${once}`);
});
