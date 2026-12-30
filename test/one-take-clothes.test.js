// A film in one take whose hero sits in a car at first: the clothes nobody can see yet, wrong ones in the clip, clips from before, and the
// same clothes until the end, also with a can in front of them.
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
const { dressPrompt, looksOf, storyOf, wordsFor } = await import('../src/one-take-story.js');
const { inWords, judgeClip } = await import('../src/clip-check.js');
const { keepHead, keepPlace } = await import('../src/pixels.js');
const { narratorPython } = await import('../src/local.js');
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
  ff('-f', 'lavfi', '-i', `color=${back}:s=${size}`, ...(boxes.length ? ['-vf', boxes.map(([c, x, y, w, h]) => `drawbox=${x}:${y}:${w}:${h}:${c}:fill`).join(',')] : []), '-frames:v', '1', file);
  return file;
};
const colourAt = (file, x, y) => [...spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `crop=20:20:${x}:${y},scale=1:1:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout];
const jobs = (from = 0) => comfy.log.slice(from).map((g) => Object.values(g).find((n) => /Runner(Generate|Edit)|NostalgiaEdit|LTX2MLXGenerate|NostalgiaTake/.test(n.class_type)));
const kinds = (from) => jobs(from).map((j) => j.class_type.replace(/RunnerEdit|NostalgiaEdit/, 'paint').replace('LTX2MLXGenerate', 'film').replace('NostalgiaTake', 'film to the end'));

const LOOKS = 'a cartoon man with a red cap, a green striped jumper, brown trousers and yellow boots';
const hill = {
  id: 'x', idea: 'Gus ran out of gas on a hill and I bring him the fuel can', options: { kind: 'nostalgia', light: 'red' },
  uses: [{ type: 'character', name: 'Gus', description: LOOKS, pictures: [] }, { type: 'vehicle', name: 'Old Truck' }],
  scenes: [{ visual: 'HERO sits at the steering wheel of the Old Truck, about four metres away on a hillside.', motion: '' }],
};

test('both models are told what the hero wears, in the person\'s own words', () => {
  assert.equal(looksOf(hill), LOOKS);
  const gus = (description) => ({ ...hill, uses: [{ ...hill.uses[0], description }] });
  assert.equal(looksOf(gus('Gus wears a blue coat. He carries the fuel can for you. Gus has a red nose.')), 'the cartoon man wears a blue coat. The cartoon man has a red nose');
  assert.ok(looksOf(gus('a very long story, '.repeat(40))).split(' ').length <= 32);
  assert.ok(looksOf(gus('a very long story without any end '.repeat(10))).split(' ').length <= 32);
  // It never ends in the middle of something, also when the name becomes longer.
  assert.match(looksOf(gus('Gus wears a green cap. Gus wears a blue coat. Gus wears red boots. Gus wears long white socks. Gus has a big beard.')), /^the cartoon man wears a green cap\. .* The cartoon man wears long white socks$/);
  // The clothes are never what is left out.
  const long = looksOf(gus(`${Array.from({ length: 12 }, (_, i) => `a small mark number ${i}`).join(', ')}, a green coat, yellow boots`));
  assert.match(long, /^a small mark number 0, .*, a green coat, yellow boots$/);
  assert.ok(long.split(' ').length <= 32);
  // A feeling changes in the film, and a big nose stays.
  assert.equal(looksOf(gus('red cap worn backwards, big round nose, sleepy half-closed eyes, blue eyes, a sad smile, a happy yellow scarf, blue jeans')), 'red cap worn backwards, big round nose, blue eyes, a happy yellow scarf, blue jeans');
  // One person never sounds like two.
  for (const said of ['a cartoon man, Gus, with a blue coat', 'Gus, a cartoon man, with a blue coat', 'a cartoon man named Gus, with a blue coat', 'Gus: a cartoon man, with a blue coat', 'a cartoon man, with a blue coat, his name is Gus']) {
    assert.equal(looksOf(gus(said)), 'a cartoon man, with a blue coat', said);
  }
  assert.equal(looksOf(gus('On his head, Gus wears a cap.')), 'On his head, the cartoon man wears a cap');
  assert.equal(looksOf(gus('')), null);
  assert.equal(looksOf(gus('Gus')), null);
  for (const { id, sits } of storyOf(hill, { brings: true, way: 'comes' })) {
    const words = wordsFor(hill, id, { brings: true });
    assert.ok(words.includes(`From beginning to end he looks like this: ${LOOKS}.`), id);
    assert.match(words, /smooth, fluid and continuous/);
    assert.ok(words.split(/\s+/).length < 200, `${id} has ${words.split(/\s+/).length} words`);
    assert.equal(sits, true);
  }
  assert.doesNotMatch(wordsFor(gus(''), 'over'), /looks like this|null|undefined/);
  const words = dressPrompt(hill);
  assert.match(words, /^Image 1 is a frame of a film\. Change only one thing in it: the cartoon man is now exactly the character from image 2/);
  assert.ok(words.includes(LOOKS));
  assert.doesNotMatch(words, /Gus|HERO|undefined|null/);
  // Without the picture of the hero, the words have to name the clothes.
  const alone = dressPrompt(hill, { alone: true });
  assert.ok(alone.includes(`Change only one thing in it: from head to feet, the cartoon man now looks exactly like this: ${LOOKS}. That is everything he wears.`));
  assert.doesNotMatch(alone, /image 2|Gus|HERO|undefined|null/);
  for (const without of ['', 'a big red nose and a beard']) assert.equal(dressPrompt(gus(without), { alone: true }), null);
});

test('wrong clothes are only seen once the hero has got out, and for a moment they are nothing', () => {
  const face = (wears) => ({ x: 0.4, y: 0.3, w: 0.12, h: 0.12, sure: 0.9, skin: 0.2, other: 0.6, wears });
  const seen = (wears) => ({ hero: face(), frames: Array.from({ length: 30 }, (_, i) => ({ faces: [face(wears(i))], place: 1, step: 1 })) });
  const problems = (wears, part = { sits: true }) => judgeClip(seen(wears), part).problems;
  assert.deepEqual(problems(() => 0.5), []);
  assert.deepEqual(problems(() => undefined), []);
  assert.deepEqual(problems((i) => (i < 12 ? 2 : 0.4)), [], 'behind the door');
  assert.deepEqual(problems((i) => (i < 12 ? 2 : 0.4), {}).map((p) => p.what), ['clothes']);
  assert.deepEqual(problems((i) => ([16, 20].includes(i) ? 1.5 : 0.4)), []);
  // Who bends down has the ground where the legs should be.
  assert.deepEqual(problems((i) => (i < 20 ? 2 : 0.4), { busy: true }), []);
  assert.deepEqual(problems(() => 1.4, { busy: true }).map((p) => p.what), ['clothes']);
  const [found] = problems((i) => (i > 15 ? 1.4 : 0.8));
  assert.equal(found.what, 'clothes');
  assert.equal(inWords(found, 'Gus'), 'Gus wears the wrong clothes');
});

test('a clip in which hardly anything moves is a still picture', () => {
  const face = { x: 0.4, y: 0.3, w: 0.12, h: 0.12, sure: 0.9, skin: 0.2, other: 0.6 };
  const seen = (moves) => ({ hero: face, frames: Array.from({ length: 30 }, (_, i) => ({ faces: [face], place: 1, step: 1, moves: moves(i) })) });
  assert.deepEqual(judgeClip(seen(() => 3)).problems, [{ what: 'still', weight: 45 }]);
  assert.deepEqual(judgeClip(seen((i) => (i > 20 ? 15 : 3))).problems, [], 'one movement is enough');
  assert.equal(inWords({ what: 'still' }, 'Gus'), 'hardly anything moves');
});

test('what the hero holds must not vanish, but for a moment an arm may hide it', () => {
  const face = { x: 0.4, y: 0.3, w: 0.12, h: 0.12, sure: 0.9, skin: 0.2, other: 0.6 };
  const problems = (kept) => judgeClip({ hero: face, frames: Array.from({ length: 30 }, (_, i) => ({ faces: [face], place: 1, step: 1, kept: kept(i) })) }).problems;
  assert.deepEqual(problems(() => 1), []);
  assert.deepEqual(problems((i) => ([9, 10].includes(i) ? 0.1 : 0.7)), []);
  assert.deepEqual(problems(() => undefined), []);
  const found = problems((i) => (i > 17 ? 0.2 : 0.7));
  assert.deepEqual(found, [{ what: 'lost', weight: 45, at: 3 }]);
  assert.equal(inWords(found[0], 'Gus'), 'the can disappears from Gus\'s arms at 3 seconds');
});

test('only the hero is taken from the newly painted picture, also where the clothes look the same', async () => {
  const size = { width: 504, height: 896 };
  const s = '504x896';
  // The place, the same with somebody in it, and that one painted again: another jumper, a bush and a second can that nobody asked for, and
  // more light.
  const body = [['0xe0b090', 200, 200, 100, 100], ['0x902020', 180, 300, 140, 200], ['0x806040', 190, 500, 120, 200]];
  const place = draw('p', s, '0x406020');
  const frame = draw('f', s, '0x406020', ...body);
  const painted = draw('d', s, '0x466626', ['0xe6b696', 200, 200, 100, 100], ['0x208040', 180, 300, 140, 200], ['0x866646', 190, 500, 120, 200], ['0x4a6a2a', 400, 600, 60, 60], ['0xe02020', 390, 740, 90, 110]);
  const target = path.join(dir, 'k.png');
  const { share, extra } = await keepPlace(painted, frame, target, { also: place, size });
  assert.ok(share > 0.15 && share < 0.6, String(share));
  assert.equal(extra, 1);
  const near = (x, y, want) => { const now = colourAt(target, x, y); assert.ok(now.every((v, i) => Math.abs(v - want[i]) < 14), `${x},${y}: ${now} is not ${want}`); };
  near(240, 390, [0x20, 0x80, 0x40]);
  near(240, 240, [0xe0, 0xb0, 0x90]);
  near(20, 20, [0x40, 0x60, 0x20]);
  near(420, 620, [0x40, 0x60, 0x20]);
  near(425, 785, [0x40, 0x60, 0x20]);
  const { stdout } = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', target], { encoding: 'utf8' });
  assert.equal(stdout.trim(), '504,896');
});

test('a head that was painted a few pixels further on is not seen twice, and the light around it stays', async () => {
  const size = { width: 1008, height: 1792 }; // the size of the pictures that a film is made from
  // The same driver behind the door, and once more with a can up to the chin, five pixels further on and with a slightly lighter sky.
  const driver = (to, sky, ...more) => draw(`driver-${to}`, '1008x1792', sky, ['0xe0b090', 400 + to, 500, 220, 260], ['0x2040c0', 380 + to, 430, 260, 90], ['0xf4f4f4', 440 + to, 610, 50, 50], ['0xf4f4f4', 530 + to, 610, 50, 50],
    ['0x208040', 350, 760, 320, 300], ['0xa02020', 0, 1000, 1008, 792], ...more);
  const before = driver(0, '0xe08030');
  const painted = driver(5, '0xe48434', ['0xc02060', 370, 700, 280, 330]);
  const [target, face] = [path.join(dir, 'can-in-arms.png'), { x: 395 / 1008, y: 520 / 1792, w: 230 / 1008, h: 240 / 1792 }];
  const { share } = await keepPlace(painted, before, target, { face, size });
  assert.ok(share > 0.1 && share < 0.4, String(share));
  const row = (y, from, to) => { const all = spawnSync('ffmpeg', ['-v', 'error', '-i', target, '-vf', `crop=${to - from}:1:${from}:${y}`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout; return Array.from({ length: to - from }, (_, i) => all[i * 3 + 2]); };
  // Blue tells the skin (144) from the white of the eye (244), and the cap (192) from the sky (48).
  for (let y = 612; y < 658; y += 5) {
    const line = row(y, 425, 465);
    assert.ok(line.filter((v) => Math.abs(v - 144) > 16 && Math.abs(v - 244) > 16).length < 2, `the eye has one edge, ${y}: ${line}`);
    assert.ok(Math.abs(line.findIndex((v) => v > 194) - 20) < 2, `it is where it was painted, ${y}: ${line}`);
  }
  for (const y of [440, 470, 500]) assert.ok(Math.abs(row(y, 360, 420).findIndex((v) => v > 120) - 25) < 2, `the cap comes along, ${y}`);
  const near = (x, y, want) => { const now = colourAt(target, x, y); assert.ok(now.every((v, i) => Math.abs(v - want[i]) < 8), `${x},${y}: ${now} is not ${want}`); };
  near(500, 850, [0xc0, 0x20, 0x60]);
  for (const [x, y] of [[20, 20], [960, 500], [500, 300], [100, 900]]) near(x, y, [0xe0, 0x80, 0x30]);
  near(500, 1400, [0xa0, 0x20, 0x20]);
});

test('in new clothes the hero keeps the face from the film, and nothing of the old clothes shows below it', async () => {
  const s = '504x896';
  const eye = (x, y) => ['0x101010', x, y, 14, 14];
  // The new head is a little larger and further up, with a blue cap, and the old collar begins right under the chin.
  const frame = draw('film-head', s, '0x406020', ['0xe0b090', 200, 200, 100, 100], eye(225, 235), eye(265, 235), ['0xc02020', 195, 170, 110, 40], ['0xf0f0f0', 180, 300, 140, 200]);
  const painted = draw('new-head', s, '0x406020', ['0xd8a888', 196, 192, 106, 106], eye(222, 224), eye(268, 224), ['0x2040c0', 190, 160, 118, 40], ['0x208040', 180, 298, 140, 202]);
  const target = path.join(dir, 'head.png');
  const [face, size] = [{ x: 200 / 504, y: 200 / 896, w: 100 / 504, h: 100 / 896 }, { width: 504, height: 896 }];
  assert.equal(await keepHead(painted, frame, target, face, size), true);
  const near = (x, y, want, why) => { const now = colourAt(target, x, y); assert.ok(now.every((v, i) => Math.abs(v - want[i]) < 16), `${why}: ${now} is not ${want}`); };
  near(240, 175, [0xc0, 0x20, 0x20], 'the cap');
  near(240, 262, [0xe0, 0xb0, 0x90], 'the face');
  near(222, 232, colourAt(frame, 222, 232), 'an eye');
  near(240, 304, [0x20, 0x80, 0x40], 'the new collar');
  near(240, 400, [0x20, 0x80, 0x40], 'the new jumper');
  near(240, 140, [0x40, 0x60, 0x20], 'nothing is left of the higher cap');
  near(20, 20, [0x40, 0x60, 0x20], 'the place');
  // Nothing fits when everything around the head is different too.
  const elsewhere = draw('elsewhere', s, '0xe0e0ff', ['0xd8a888', 196, 192, 106, 106]);
  assert.equal(await keepHead(elsewhere, frame, path.join(dir, 'none.png'), face, size), false);
  assert.equal(fs.existsSync(path.join(dir, 'none.png')), false);
});

test('no edge shows in the sky around a head that was put in, although that sky was a little lighter', async () => {
  const s = '504x896';
  const head = (skin) => [[skin, 200, 200, 100, 100], ['0x101010', 225, 235, 14, 14], ['0x101010', 265, 235, 14, 14], ['0xc02020', 195, 170, 110, 40], ['0x208040', 180, 300, 140, 200]];
  const film = draw('dusk', s, '0xd07028', ...head('0xe0b090'));
  // The cut goes around a tall hat that is new, and takes a little of its sky along.
  const other = draw('lighter-dusk', s, '0xd7772f', ...head('0xe8b898'), ['0x501010', 235, 272, 30, 14], ['0x3020a0', 195, 110, 110, 114]);
  const target = path.join(dir, 'no-edge.png');
  assert.equal(await keepHead(film, other, target, { x: 200 / 504, y: 200 / 896, w: 100 / 504, h: 100 / 896 }, { width: 504, height: 896 }), true);
  const { stdout } = spawnSync('ffmpeg', ['-v', 'error', '-i', target, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 24 });
  let [sky, off] = [0, 0];
  for (let y = 0; y < 296; y += 1) for (let x = 0; x < 504; x += 1) {
    if (x > 191 && x < 309 && y > 106) continue;
    sky += 1;
    if ([0xd0, 0x70, 0x28].some((v, c) => Math.abs(stdout[(y * 504 + x) * 3 + c] - v) > 3)) off += 1;
  }
  assert.ok(off < sky * 0.001, `${off} of ${sky} spots of the sky are lighter`);
  assert.ok(colourAt(target, 240, 268)[0] < 0xb0, 'the new mouth');
  assert.ok(colourAt(target, 240, 140)[2] > 0x80, 'the hat');
});

// ---------- Filming ----------
// A stand-in for the two parts that look at clips. For every look it takes the next answer: how far the clothes are from the right ones,
// 'two' for a second person, 'no can' for a painted picture without anything new in it, 'other' when the clothes become others in a clip,
// 'lost' when the can vanishes in it, 'new face' when somebody has another face in the painted picture and the clothes were wrong before, or
// 'broken' when nothing can be said about it.
const says = path.join(dir, 'says.json');
const log = path.join(dir, 'looked.json');
fs.mkdirSync(path.dirname(narratorPython()), { recursive: true });
fs.writeFileSync(narratorPython(), `#!/usr/bin/env node
const fs = require('node:fs');
const job = JSON.parse(fs.readFileSync(0, 'utf8'));
if (process.argv[2].endsWith('smooth_clip.py')) {
  require('node:child_process').execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', job.clip, '-an', '-c:v', 'ffv1', '-pix_fmt', 'bgr0', job.target]);
  console.log(JSON.stringify({ moving: 100, repeated: 50, drawn: 50 }));
  process.exit(0);
}
const [now, ...rest] = JSON.parse(fs.readFileSync(${JSON.stringify(says)}, 'utf8'));
fs.writeFileSync(${JSON.stringify(says)}, JSON.stringify(rest));
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ pictures: job.frames.length, dressed: !!job.dressed, chest: job.chest }) + '\\n');
if (now === 'broken') process.exit(1);
const face = (x, wears) => ({ x, y: 0.3, w: 0.12, h: 0.1, sure: 0.9, skin: 0.2, other: 0.6, ...(job.dressed && { wears }) });
const pair = job.frames.length === 2;
// In a pair one of the two is what the other is compared with: the new one shows the right clothes, or the one with the can has kept them.
const right = (i) => pair && (job.last ? !i : i);
const there = (i) => (job.last && now !== 'no can' ? { there: pair ? i : i > 12 ? 0.9 : 0.1 } : job.without ? { kept: i > 12 && now === 'lost' ? 0.2 : 0.95 } : {});
console.log(JSON.stringify({ hero: face(0.4), frames: job.frames.map((_, i) => ({
  faces: [{ ...face(0.4, right(i) ? 0 : typeof now === 'string' ? ((now === 'other' && i > 8) || (now === 'new face' && !job.last) ? 1.5 : 0.1) : now), ...(now === 'new face' && i && { other: 1.4 }), h: pair ? 0.1 : 0.08 + i * 0.002 }, ...(now === 'two' && i ? [face(0.8, 0)] : [])], place: 1, step: 1, ...there(i) })) }));
`, { mode: 0o755 });
const looked = () => { const list = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []; fs.rmSync(log, { force: true }); return list.map((l) => `${l.pictures === 2 ? 'the picture' : 'the clip'}${l.dressed ? ` and the ${l.chest ? 'clothes' : 'legs'}` : ''}`); };

let id;
const written = () => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'project.json');
const saved = () => JSON.parse(fs.readFileSync(written(), 'utf8'));
const begin = (oneTake) => fs.writeFileSync(written(), JSON.stringify({ ...saved(), oneTake: { parts: {}, ...oneTake, way: 'comes' } }));
const fresh = () => begin({});
const film = (...answers) => filmPart('over', ...answers);
async function filmPart(part, ...answers) {
  fs.writeFileSync(says, JSON.stringify(answers));
  const from = comfy.log.length;
  looked();
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: part })).status, 202);
  const run = await finished(id);
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(JSON.parse(fs.readFileSync(says, 'utf8')), [], 'every answer was needed');
  const p = await get(id);
  return { from, made: kinds(from), looked: looked(), part: p.oneTake.parts.find((x) => x.id === part), look: saved().oneTake.look };
}

test('when the clothes in the first clip are wrong, the hero is dressed in its last picture, and the clip is filmed again towards it', async () => {
  const profile = async (type, name, file, description = '') => {
    const { body } = await call('POST', '/api/library', { type, name, description });
    await call('POST', `/api/library/${body.id}/pictures`, fs.readFileSync(file), 'image/png');
    return body.id;
  };
  // Of two pictures with the whole hero, the one with the arms at the sides is better.
  const gus = await profile('character', 'Gus', draw('wide', '600x1100', 'white', ['0x2040c0', 240, 300, 110, 330], ['0xe0b090', 260, 210, 70, 90], ['0xe0b090', 120, 320, 180, 40]), LOOKS);
  await call('POST', `/api/library/${gus}/pictures`, fs.readFileSync(draw('slim', '600x1100', 'white', ['0x20c040', 240, 300, 110, 330], ['0xe0b090', 260, 210, 70, 90])), 'image/png');
  const truck = await profile('vehicle', 'Old Truck', draw('truck', '900x600', 'white', ['0x705030', 100, 200, 700, 260]));
  comfy.paint = (inputs, target) => { ff('-f', 'lavfi', '-i', `color=0x406020:s=${inputs.width}x${inputs.height}`, '-frames:v', '1', target); return true; };
  comfy.film = (inputs, target) => { ff('-f', 'lavfi', '-i', `color=0x3a5a1c:s=${inputs.width}x${inputs.height}:r=24:d=${inputs.num_frames / 24}`, '-f', 'lavfi', '-i', `anoisesrc=a=0.1:d=${inputs.num_frames / 24}`, '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', target); return true; };
  tools.setAnswer(JSON.stringify({ title: 'Out of gas', same: '', shots: Array.from({ length: 4 }, (_, i) => ({ title: `${i}`, picture: 'HERO sits at the steering wheel of the Old Truck.', motion: 'HERO waves.' })) }));
  fs.writeFileSync(says, '[]');
  const { body } = await call('POST', '/api/projects', { idea: 'Gus waits in the Old Truck on a hill', sceneCount: 4, uses: [gus, truck], then: 'video', options: { kind: 'nostalgia' } });
  id = body.id;
  assert.equal((await finished(id)).status, 'done');
  fresh();

  const { made, looked: seen, part, look, from } = await film(0, 1.6, 0.3);
  assert.deepEqual(made, ['film', 'paint', 'film to the end']);
  assert.deepEqual(seen, ['the clip', 'the picture and the clothes', 'the clip and the clothes']);
  assert.equal(part.note, null);
  assert.equal(part.versions.length, 2);
  assert.equal(part.file, part.versions[1]);
  assert.equal(part.undressed, false);
  assert.equal(look.needed, true);
  const [first, second] = saved().oneTake.parts.over.versions;
  assert.deepEqual(first.problems, [{ what: 'clothes', weight: 35 }]);
  assert.equal(second.last, look.file);
  assert.deepEqual([second.smooth.drawn, second.gives], [50, null]);
  // The model gets the last picture of the clip and the slim one of the two.
  const [, painting] = jobs(from);
  assert.match(painting.inputs.prompt, /^Image 1 is a frame of a film/);
  assert.ok(painting.inputs.prompt.includes(LOOKS));
  assert.deepEqual([painting.inputs.width, painting.inputs.height], [1008, 1792]);
  const names = Object.values(comfy.log[from + 1]).filter((n) => n.class_type === 'LoadImage').map((n) => path.join(dir, `up-${n.inputs.image}`));
  assert.equal(names.length, 2);
  const greens = spawnSync('ffmpeg', ['-v', 'error', '-i', names[1], '-vf', 'scale=60:110,format=rgb24', '-f', 'rawvideo', '-']).stdout;
  let green = 0;
  for (let i = 0; i < greens.length; i += 3) if (greens[i] < 80 && greens[i + 1] > 150) green += 1;
  assert.ok(green > 200, 'the one in green, without the arm');
  // Nothing big is left behind.
  assert.deepEqual(fs.readdirSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'media')).filter((f) => f.endsWith('.mkv')), []);
});

test('filmed once more, a clip that ended on the painted picture gets a new one, painted on the same moment', async () => {
  const before = saved().oneTake.look;
  const { made, part, look } = await film(1.6, 0.3);
  assert.deepEqual(made, ['paint', 'film to the end']);
  assert.notEqual(look.file, before.file);
  assert.equal(look.of, before.of);
  assert.equal(part.versions.length, 3);
  // Two people in every painting: the picture from before stays the one to end on. The second time, the model only got the words.
  const failed = await film('two', 'two', 'two', 0.3);
  assert.deepEqual(failed.made, ['paint', 'paint', 'paint', 'film to the end']);
  assert.equal(failed.look.file, look.file);
  const given = comfy.log.slice(failed.from, failed.from + 3).map((g) => Object.values(g).filter((n) => n.class_type === 'LoadImage').length);
  assert.deepEqual(given, [2, 1, 2]);
  assert.deepEqual(jobs(failed.from).slice(0, 3).map((j) => /image 2/.test(j.inputs.prompt)), [true, false, true]);
  assert.equal(new Set(jobs(failed.from).slice(0, 3).map((j) => j.inputs.seed)).size, 3);
});

test('a clip from before the update becomes smooth when the video is opened, and gets the right clothes when it is filmed again', async () => {
  const { over } = saved().oneTake.parts;
  over.versions = over.versions.slice(0, 1).map(({ smooth, gives, fps, carries, finished: _, ...v }) => ({ ...v, problems: [] }));
  over.now = over.versions[0].file;
  begin({ parts: { over } });
  let p = await get(id);
  assert.deepEqual([p.oneTake.rough, p.oneTake.parts[0].undressed, p.oneTake.parts[0].note], [true, true, null]);
  const count = comfy.log.length;
  const [old] = p.oneTake.parts[0].versions;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: 'smooth' });
  assert.equal((await finished(id)).status, 'done');
  p = await get(id);
  assert.equal(comfy.log.length, count, 'nothing is filmed for it');
  assert.equal(p.oneTake.rough, false);
  assert.equal(p.oneTake.parts[0].versions.length, 1);
  assert.notEqual(p.oneTake.parts[0].file, old);
  assert.equal(saved().oneTake.parts.over.versions[0].raw, over.versions[0].raw);

  const { made, part } = await film(1.6, 0.3);
  assert.deepEqual(made, ['paint', 'film to the end'], 'it is dressed first, so one clip is enough');
  assert.equal(part.undressed, false);
});

test('clothes that were right already need no second clip, and those that stay wrong are told', async () => {
  fresh();
  const fine = await film(0, 0.3);
  const filmed = saved().oneTake;
  assert.deepEqual(fine.made, ['film', 'paint']);
  assert.equal(fine.look.needed, false);
  assert.match(fine.look.file, /^frame-/);
  assert.equal(fine.part.note, null);
  // Another version has other clothes, so one of the two is wrong. A painting on the new one tells which: here those of the new one.
  const other = await film(1.5, 1.6, 0.3);
  assert.deepEqual(other.made, ['film', 'paint', 'film to the end']);
  assert.deepEqual([other.look.needed, other.part.note], [true, null]);
  assert.notEqual(other.look.of, fine.look.of);
  // And here those that the app had taken for the right ones. The new clip is never pulled back to them.
  begin(filmed);
  const righted = await film(1.5, 0.3);
  assert.deepEqual(righted.made, ['film', 'paint']);
  assert.deepEqual([righted.look.needed, righted.part.note, righted.part.file], [false, null, righted.part.versions[1]]);
  assert.equal(righted.look.of, saved().oneTake.parts.over.versions[1].raw);
  // The same when the clip that was there already had the wrong clothes, and the first painting changed nothing.
  begin({ ...filmed, look: undefined });
  const freed = await film(0.3, 1.5, 0.3);
  assert.deepEqual(freed.made, ['paint', 'film', 'paint']);
  assert.deepEqual([freed.look.needed, freed.part.note, freed.part.file], [false, null, freed.part.versions[1]]);
  // Nobody can tell when no painting comes out right. Then the clothes that were found right once are those to end on.
  begin(filmed);
  const doubtful = await film(1.5, 'two', 'two', 'two', 0.3);
  assert.deepEqual(doubtful.made, ['film', 'paint', 'paint', 'paint', 'film to the end']);
  assert.equal(doubtful.look.needed, false);
  // With something else wrong as well, the next one is looked at instead.
  begin(filmed);
  assert.deepEqual((await film('two', 0.3)).made, ['film', 'film']);
  fresh();
  const bad = await film(0, 1.6, 1.5, 1.5);
  assert.deepEqual(bad.made, ['film', 'paint', 'film to the end', 'film to the end']);
  assert.equal(bad.part.note, 'Gus wears the wrong clothes.');
  // Whoever goes on with that clip has let the clothes pass, so the next part isn't filmed three times because of them.
  const next = await filmPart('see', 1.5);
  assert.deepEqual([next.made, next.part.note], [['film'], null]);
  const said = (from) => jobs(from).at(-1).inputs.prompt;
  assert.doesNotMatch(said(next.from), /looks like this/, 'and the words don\'t change them back');
  // So it is with a clip from before the words named the clothes.
  begin(filmed);
  assert.ok(said((await filmPart('see', 0.3)).from).includes(LOOKS));
  const older = structuredClone(filmed);
  older.parts.over.versions[0].made.prompt = 'He gets out.';
  begin({ ...older, look: undefined });
  assert.match(said((await filmPart('see', 0.3)).from), /with his own face, hair, headwear and clothes/);
  // Never more than three clips, also when the clothes are only seen in the last one.
  fresh();
  const late = await film('two', 'two', 0, 1.6);
  assert.deepEqual(late.made, ['film', 'film', 'film', 'paint']);
  assert.equal(late.part.note, 'Gus wears the wrong clothes.');
  assert.equal(late.part.file, late.part.versions.at(-1));
  assert.deepEqual((await film(0.3)).made, ['film to the end'], 'and pressed once more, it ends on the painted picture');
  // Nobody can be dressed in a clip without the hero, so the next one is looked at instead. When no painting comes out right, the words have to do.
  fresh();
  await call('PUT', `/api/projects/${id}/take`, { goOn: true });
  const unlucky = await film('two', 0, 'two', 'two', 'two');
  assert.deepEqual(unlucky.made, ['film', 'film', 'paint', 'paint', 'paint'], 'and it stops there, because somebody has to look at the clothes');
  assert.deepEqual([unlucky.look.file, unlucky.part.note, unlucky.part.undressed, unlucky.part.unchecked], [null, null, false, true]);
  // Filmed again, the clothes are painted once more, and with a picture of them the app can tell.
  await call('PUT', `/api/projects/${id}/take`, { goOn: false });
  const better = await film(1.6, 0.3);
  assert.deepEqual(better.made, ['paint', 'film to the end']);
  assert.deepEqual([better.part.note, better.part.unchecked], [null, false]);
});

test('a new face in the painted picture is no reason to paint again, because the head of the film comes back', async () => {
  fresh();
  const { made, look } = await film(0, 'new face', 0.3);
  assert.deepEqual(made, ['film', 'paint', 'film to the end']);
  assert.deepEqual([look.needed, /^dressed-/.test(look.file)], [true, true]);
});

test('when nothing can look at the painted picture, the film goes on in its own clothes and says so', async () => {
  fresh();
  const { made, look, part } = await film(0, 'broken');
  assert.deepEqual(made, ['film', 'paint']);
  assert.deepEqual([look.file, look.failed, part.note, part.unchecked], [null, true, null, true]);
});

test('when the clothes cannot be painted, the film goes on without that picture and says so', async () => {
  fresh();
  const plain = comfy.film;
  comfy.film = (...args) => { comfy.failNext = 'MPS backend out of memory'; return plain(...args); };
  const { made, look, part } = await film(0);
  comfy.film = plain;
  assert.deepEqual(made, ['film', 'paint']);
  assert.deepEqual([look.file, look.failed, part.note, part.unchecked], [null, true, null, true]);
  // The next time it is tried again.
  const again = await film(0, 0.3);
  assert.deepEqual([again.made, again.part.unchecked], [['paint', 'film'], false]);
});

test('the clothes stay the same in every part, also behind the can, and the can stays with the hero', async () => {
  const first = await get(id);
  const { body: can } = await call('POST', '/api/library', { type: 'prop', name: 'Fuel Can', description: '' });
  await call('POST', `/api/library/${can.id}/pictures`, fs.readFileSync(draw('can', '500x700', 'white', ['0xb01010', 100, 150, 300, 450])), 'image/png');
  const plain = comfy.paint;
  comfy.paint = (inputs, target) => (/the fist/.test(inputs.prompt) ? false : plain(inputs, target));
  fs.writeFileSync(says, '[]');
  const { body } = await call('POST', '/api/projects', { idea: 'Gus ran out of gas on a hill and I bring him the Fuel Can', sceneCount: 4, uses: [...first.uses.map((u) => u.id), can.id], then: 'video', options: { kind: 'nostalgia' } });
  id = body.id;
  assert.equal((await finished(id)).status, 'done');
  const project = saved();
  project.scenes[0].visual = 'HERO sits at the steering wheel of the Old Truck. The viewer\'s two hands hold the Fuel Can.';
  fs.writeFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'project.json'), JSON.stringify(project));
  fresh();
  assert.deepEqual((await get(id)).oneTake.parts.map((p) => p.id), ['over', 'see', 'take', 'thanks', 'bye']);

  await film(0, 0.3);
  assert.deepEqual((await filmPart('see', 0.3)).looked, ['the clip and the clothes']);
  // The first painting has no can, in the second the trousers are new, the third is right.
  const { made, looked: seen, part } = await filmPart('take', 'no can', 1.4, 0.3, 0.3);
  assert.deepEqual(made, ['paint', 'paint', 'paint', 'film to the end']);
  assert.deepEqual(seen, [...Array(3).fill('the picture and the legs'), 'the clip and the legs']);
  assert.equal(part.note, null);
  const { gives, last } = saved().oneTake.parts.take.versions[0];
  assert.match(last, /^give-/);
  assert.ok(gives > 2 && gives < 2.5, String(gives));
  // When no painting comes out right, the words have to do. Then nobody but a person can tell, so it stops there.
  await call('PUT', `/api/projects/${id}/take`, { goOn: true });
  const alone = await filmPart('take', 'no can', 'no can', 'two', 0.3);
  assert.deepEqual(alone.made, ['paint', 'paint', 'paint', 'film']);
  assert.equal(alone.part.note, 'The app could not check whether Gus really gets the can.');
  assert.equal((await get(id)).oneTake.next, 'thanks');
  await call('PUT', `/api/projects/${id}/take`, { goOn: false });
  const thanks = await filmPart('thanks', 'other', 'lost', 0.3);
  assert.deepEqual(thanks.made, ['film', 'film', 'film']);
  assert.deepEqual(thanks.looked, Array(3).fill('the clip and the legs'));
  assert.equal(thanks.part.note, null);
  assert.deepEqual(saved().oneTake.parts.thanks.versions.map((v) => v.problems.map((p) => p.what)), [['clothes'], ['lost'], []]);
  const lost = await filmPart('bye', 'lost', 'lost', 'lost');
  assert.equal(lost.part.note, 'The can disappears from Gus\'s arms at 2.2 seconds.');
});

test('every other try films the handover backwards, and what is shown still goes on from the clip before', async () => {
  begin({ parts: { over: saved().oneTake.parts.over } });
  const usual = { ...comfy };
  const place = ({ width: w, height: h }, colour, much = '') => ['-f', 'lavfi', '-i', `color=0x3a5a1c:s=${w}x${h}${much}`, '-vf', `drawbox=${w * 0.35}:${h * 0.3}:${w * 0.3}:${h * 0.4}:${colour}:fill`];
  // The hero is a blue box, and with the can a red one.
  comfy.paint = (inputs, target) => { ff(...place(inputs, '0xb01010'), '-frames:v', '1', target); return true; };
  comfy.film = (inputs, target) => { ff(...place(inputs, '0x2040c0', `:r=24:d=${inputs.num_frames / 24}`), '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', target); return true; };
  await filmPart('see', 0.3);
  // These clips begin all in blue and end all in red.
  comfy.film = ({ width, height, num_frames: n }, target) => {
    const half = (colour) => ['-f', 'lavfi', '-i', `color=${colour}:s=${width}x${height}:r=24:d=${n / 48}`];
    ff(...half('0x2030a0'), ...half('0xa03020'), '-f', 'lavfi', '-i', `anoisesrc=a=0.1:d=${n / 24}`, '-filter_complex', '[0][1]concat=n=2[v]', '-map', '[v]', '-map', '2:a', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', target);
    return true;
  };
  const { made, from, part } = await filmPart('take', 0.3, 'two', 0.3);
  Object.assign(comfy, { paint: usual.paint, film: usual.film });
  assert.deepEqual([made, part.note], [['paint', 'film to the end', 'film to the end'], null]);
  const [first, second] = comfy.log.slice(from + 1).map((graph) => [graph[1], graph[4]].map((n) => colourAt(path.join(dir, `up-${n.inputs.image}`), 560, 1000)));
  const blue = ([r, , b]) => b > r + 60;
  assert.deepEqual([first.map(blue), second.map(blue)], [[true, false], [false, true]], 'the second one starts on the painted picture and ends on the last one of the clip before');
  const [there, back] = jobs(from).slice(1).map((j) => j.inputs.prompt);
  assert.match(there, /picks up|reaches down/);
  assert.match(back, /empty hands/);
  const [a, b] = saved().oneTake.parts.take.versions;
  const at = (name, second) => { const still = path.join(dir, 'moment.png'); ff('-ss', String(second), '-i', path.join(path.dirname(written()), 'media', name), '-frames:v', '1', still); return colourAt(still, 40, 40); };
  assert.deepEqual([a, b].map(({ raw }) => [1, 4].map((second) => blue(at(raw, second)))), [[true, false], [false, true]], 'the second one is turned around');
  // The green of the clip before melts into the red.
  const [start, soon] = [at(b.file, 0), at(b.file, 1)];
  assert.ok(start[1] > start[0], `green at first, not ${start}`);
  assert.ok(soon[0] > soon[1] + 60, `and then red, not ${soon}`);
});
