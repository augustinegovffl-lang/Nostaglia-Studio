// A film in one take: the words for every part, watching a clip, and filming part by part out of one picture.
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
const { inItsWords, storyOf, wordsFor } = await import('../src/one-take-story.js');
const { inWords, judgeClip } = await import('../src/clip-check.js');
const { spreadLines } = await import('../src/narration.js');
const { matchLight } = await import('../src/pixels.js');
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
const myRun = async (id) => (await call('GET', '/api/status')).body.runs.find((r) => r.projectId === id);
async function finished(id) {
  for (const until = Date.now() + 240000; Date.now() < until;) { // five parts take a while when the computer is busy
    const run = await myRun(id);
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
const colourAt = (file, second, x, y) => [...spawnSync('ffmpeg', ['-v', 'error', '-ss', String(second), '-i', file, '-vf', `crop=40:40:${x}:${y},scale=1:1:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout];
const mediaFile = (p, name) => path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', p.id, 'media', path.basename(name));
const jobs = (from = 0) => comfy.log.slice(from).map((g) => Object.values(g).find((n) => /Runner(Generate|Edit)|NostalgiaEdit|LTX2MLXGenerate|NostalgiaTake/.test(n.class_type)));
const clips = (from = 0) => jobs(from).filter((j) => j.inputs.num_frames);

// ---------- The words ----------
const hill = {
  idea: 'Gus ran out of gas on a hill and I bring him the fuel can', options: { kind: 'nostalgia', light: 'red' },
  uses: [{ type: 'character', name: 'Gus', description: 'a cartoon man with a green hat' }, { type: 'vehicle', name: 'Old Truck' }, { type: 'prop', name: 'Fuel can', description: '' }],
  scenes: [{ visual: 'A dirt track crosses a steep hillside. HERO sits at the steering wheel of the Old Truck, about four metres away. The viewer\'s two hands hold the Fuel can.', motion: '' }],
};

test('the video model is never told about somebody else, or about the can as long as the viewer has it', () => {
  const parts = storyOf(hill, { brings: true, way: 'comes' });
  assert.deepEqual(parts.map((p) => p.id), ['over', 'see', 'take', 'thanks', 'bye']);
  assert.match(parts[0].text, /^Gus climbs out of the Old Truck/);
  for (const { id } of parts) {
    const words = wordsFor(hill, id, { brings: true });
    assert.doesNotMatch(words, /viewer|\byou\b|\byour\b|HERO|Gus|fuel can|undefined|null/i, id);
    assert.match(words, /^One continuous shot on a quiet hillside under a deep red sunset sky, with the camera standing completely still/);
    assert.match(words, /The cartoon man is all alone here\..*The old truck stays parked where it is/);
    assert.ok(words.split(/\s+/).length < 200, `${id} is short enough`);
    assert.equal(/jerrycan/.test(words), ['take', 'thanks', 'bye'].includes(id), `${id} and the can`);
  }
  assert.match(wordsFor(hill, 'over', { brings: true }), /He opens the door and climbs out of the parked old truck\. He walks slowly toward the camera/);
  // How far away the hero ended up decides whether there is a step to go, and where the can comes from.
  const [far, whole, half, near] = [{ y: 0.3, h: 0.08 }, { y: 0.1, h: 0.16 }, { y: 0.1, h: 0.22 }, { y: 0.1, h: 0.28 }];
  const says = (id, face) => wordsFor(hill, id, { brings: true, face });
  assert.match(says('see', far), /takes two slow steps closer/);
  assert.match(says('see', whole), /takes one slow step closer/);
  for (const face of [half, null, undefined]) assert.match(says('see', face), /He stays on the same spot/);
  assert.match(says('see', near), /takes one small step back/);
  for (const face of [far, whole]) assert.match(says('take', face), /bends down and picks up a big red metal jerrycan from the ground right in front of him/);
  for (const face of [half, near, null]) assert.match(says('take', face), /reaches down with both arms, below the bottom edge/);
  // Without a can there is no handover, and nobody holds one.
  assert.deepEqual(storyOf(hill, { way: 'comes' }).map((p) => p.id), ['over', 'see', 'thanks', 'bye']);
  for (const { id } of storyOf(hill, { way: 'comes' })) assert.doesNotMatch(wordsFor(hill, id), /jerrycan|below the bottom edge/);
});

test('a handover that is filmed backwards is told from its end, unless smoke or water would give it away', () => {
  const back = (face) => wordsFor(hill, 'take', { brings: true, back: true, face });
  assert.match(back(), /He hugs the big red metal jerrycan.* lowers the jerrycan.* below the bottom edge of the picture\. .* empty hands/);
  assert.match(back({ y: 0.1, h: 0.16 }), /bends down and lowers the jerrycan/);
  assert.match(back(), /The only sounds are soft wind\.$/);
  assert.doesNotMatch(back(), /clink|picks up|viewer/);
  const turned = (visual) => storyOf({ ...hill, scenes: [{ visual, motion: '' }] }, { brings: true, way: 'comes' }).filter((p) => p.turns).map((p) => p.id);
  assert.deepEqual(turned(hill.scenes[0].visual), ['take']);
  assert.deepEqual(turned('HERO sits in the Old Truck, thin steam rising from it.'), []);
});

test('somebody\'s own words are put the way the video model understands them', () => {
  assert.equal(inItsWords('Gus looks at the can in my hand and waves at me', hill, { holds: false }), 'The cartoon man looks at something just below the edge of the picture and waves at the camera.');
  assert.equal(inItsWords('he hugs the red can', hill, { holds: true }), 'He hugs the big red metal jerrycan.');
  assert.equal(inItsWords('Gus says he can fix it.', hill, { holds: true }), 'The cartoon man says he can fix it.');
});

// ---------- Watching a clip ----------
const face = (more = {}) => ({ x: 0.4, y: 0.4, w: 0.12, h: 0.09, sure: 0.9, skin: 0.2, other: 0.6, ...more });
const seen = (change = () => ({}), n = 30) => ({ hero: face(), frames: Array.from({ length: n }, (_, i) => ({ faces: [face({ h: 0.09 + i * 0.002 })], place: 0.99, step: 0.99, ...change(i) })) });
const wrong = (s, part) => judgeClip(s, part).problems.map((p) => p.what);

test('a clip is only good when nobody else is in it, the place stays, and the hero is the same until the end', () => {
  assert.deepEqual(wrong(seen(), { comes: true }), []);
  const stranger = seen((i) => (i > 10 ? { faces: [face(), face({ x: 0.75, skin: 0.4, other: 1.3 })] } : {}));
  assert.deepEqual(judgeClip(stranger).problems, [{ what: 'stranger', weight: 100, at: 1.8 }]);
  assert.equal(inWords(judgeClip(stranger).problems[0], 'Gus'), 'somebody else comes into the picture at 1.8 seconds');
  // A fist that looks like a face for a moment, a second hit on the same head, and the front of a car are nobody.
  assert.deepEqual(wrong(seen((i) => (i === 7 || i === 9 ? { faces: [face(), face({ x: 0.75 })] } : {}))), []);
  assert.deepEqual(wrong(seen(() => ({ faces: [face(), face({ x: 0.47, w: 0.07 })] }))), []);
  assert.deepEqual(wrong(seen(() => ({ faces: [face(), face({ x: 0.75, skin: 0.95 })] }))), []);

  assert.deepEqual(judgeClip(seen((i) => (i >= 20 ? { place: 0.5, step: i === 20 ? 0.5 : 0.99 } : {}))).problems, [{ what: 'jump', weight: 90, at: 3.3 }]);
  assert.deepEqual(wrong(seen((i) => ({ place: 1 - i * 0.012 }))), ['jump'], 'also when it goes slowly');
  assert.deepEqual(wrong(seen((i) => (i > 15 ? { faces: [face({ other: 1.3 })] } : {}))), ['changed']);
  assert.deepEqual(wrong(seen((i) => (i > 22 ? { faces: [] } : {}))), ['gone']);
  assert.deepEqual(wrong(seen((i) => (i > 22 ? { faces: [face({ x: 0.85 })] } : {}))), ['aside']);
  assert.deepEqual(wrong(seen(() => ({ faces: [face()] })), { comes: true }), ['stays']);
  assert.deepEqual(wrong(seen((i) => (i > 5 && i < 25 ? { faces: [] } : {}))), ['hidden']);
  assert.deepEqual(wrong(seen((i) => (i > 5 && i < 25 ? { faces: [] } : {})), { busy: true }), [], 'who bends down has no face for a while');
  // The can has to arrive, and when it does, the viewer's hand lets go.
  assert.deepEqual(wrong(seen(() => ({ there: 0.1 })), { brings: true }), ['empty']);
  const meets = (change) => judgeClip(seen(change), { brings: true, busy: true }).meets;
  const comes = (i) => ({ there: i > 11 ? 0.9 : 0.1 });
  assert.equal(meets(comes), 2);
  // It lets go earlier when the can is seen before that, or when the hero bends down for it, and a bend alone is no can.
  assert.equal(meets((i) => ({ ...comes(i), shows: i > 8 ? 0.6 : 0.1 })), 1.3);
  assert.equal(meets((i) => ({ ...comes(i), faces: [face({ y: 0.4 + 0.1 * Math.sin((Math.PI * Math.min(i, 12)) / 12) })] })), 1);
  assert.equal(meets((i) => ({ there: i > 11 ? 0.9 : i === 5 || i === 6 ? 0.6 : 0.1 })), 2);
  assert.deepEqual(wrong(seen((i) => ({ there: i > 5 && i < 15 ? 0.6 : 0.1 })), { brings: true, busy: true }), ['empty']);
  // It has to come from somewhere: there from one moment to the next, while the hero just stands there, it was only blended in.
  const blended = (from) => (i) => ({ ...comes(i), shows: i >= from ? 1 : 0 });
  const [pop] = judgeClip(seen(blended(12)), { brings: true, busy: true }).problems;
  assert.deepEqual(pop, { what: 'pops', weight: 20, at: 2 });
  assert.equal(inWords(pop, 'Gus'), 'the can suddenly appears in Gus\'s arms at 2 seconds');
  assert.deepEqual(wrong(seen(blended(9)), { brings: true, busy: true }), [], 'lifted up into the arms');
  assert.deepEqual(wrong(seen((i) => ({ ...blended(12)(i), faces: [face({ y: 0.4 + 0.05 * Math.sin((Math.PI * Math.min(i, 12)) / 12) })] })), { brings: true, busy: true }), [], 'or picked up');
  assert.deepEqual(wrong(seen((i) => ({ ...blended(12)(i), ...(i > 6 && i < 11 && { faces: [] }) })), { brings: true, busy: true }), [], 'also when the face is hidden');
  // What was already so at the end of the part before has been let pass, so it is no mistake of this one. Only when it gets worse.
  const goesOn = (change) => wrong(seen(change), { goesOn: true });
  for (const [what, more] of [['changed', { other: 1.3 }], ['clothes', { wears: 1.4 }]]) {
    assert.deepEqual(wrong(seen(() => ({ faces: [face(more)] }))), [what]);
    assert.deepEqual(goesOn(() => ({ faces: [face(more)] })), []);
    assert.deepEqual(goesOn((i) => ({ faces: [face(i > 15 ? { [Object.keys(more)[0]]: 1.9 } : more)] })), [what]);
    assert.deepEqual(goesOn((i) => ({ faces: [face(i > 15 ? more : {})] })), [what], 'it was right at the beginning');
  }
  assert.deepEqual(wrong(seen((i) => ({ faces: [face({ h: i > 3 ? 0.36 : 0.2 })] }))), ['near']);
  assert.deepEqual(goesOn(() => ({ faces: [face({ h: 0.36 })] })), []);
  assert.deepEqual(goesOn(() => ({ faces: [face({ x: 0.85 })] })), []);
  assert.deepEqual(goesOn(() => ({ faces: [face(), face({ x: 0.75, skin: 0.4, other: 1.3 })] })), []);
  assert.deepEqual(goesOn(() => ({ faces: [] })), []);
  assert.deepEqual(wrong(seen(() => ({ faces: [] }))), ['gone', 'hidden']);
  // Without a face in the picture of the hero, only the place and very clear faces count.
  assert.deepEqual(wrong({ hero: null, frames: seen(() => ({ faces: [{ x: 0.1, y: 0.1, w: 0.1, h: 0.1, sure: 0.75 }] })).frames }), []);
});

test('the lines of a narrator are spread over a film whose parts have nothing to do with them', () => {
  const { at, last } = spreadLines([2, 0, 3, 2], [5, 5, 5, 5]);
  assert.deepEqual(at.map((v) => v && Math.round(v * 100) / 100), [1, null, 8.2, 16.4]);
  assert.ok(Math.abs(last - 5) < 1e-6);
  assert.ok(spreadLines([6, 6], [5, 5]).last > 9, 'the last picture stays until he is done');
  assert.deepEqual(spreadLines([0, 0], [5, 5]), { at: [null, null], last: 5 });
});

test('a picture that has the right light already stays as it is, down to the darkest spots', async () => {
  const [one, target] = ['light', 'matched'].map((f) => path.join(dir, `${f}.png`));
  ff('-f', 'lavfi', '-i', 'color=black:s=672x1248,format=rgb24', '-vf', "geq=r='255*X/W':g='255*Y/H':b='128+100*sin(X/60)*cos(Y/90)'", '-frames:v', '1', one);
  await matchLight(one, one, target);
  for (const [x, y] of [[4, 4], [620, 1200], [4, 1200], [330, 600]]) {
    const [a, b] = [one, target].map((f) => colourAt(f, 0, x, y));
    assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 3), `${a} became ${b}`);
  }
});

// ---------- Filming ----------
let id;
test('a new idea stops at its first picture, and the film starts from that one without the viewer\'s hand', async () => {
  const profile = async (type, name, file) => {
    const { body } = await call('POST', '/api/library', { type, name, description: type === 'character' ? 'a cartoon man with a green hat' : '' });
    await call('POST', `/api/library/${body.id}/pictures`, fs.readFileSync(file), 'image/png');
    return body.id;
  };
  const uses = [
    await profile('character', 'Gus', draw('gus', '600x1100', 'white', ['0x2040c0', 240, 300, 110, 330], ['0xe0b090', 260, 210, 70, 90])),
    await profile('vehicle', 'Old Truck', draw('truck', '900x600', 'white', ['0x705030', 100, 200, 700, 260])),
    await profile('prop', 'Fuel Can', draw('can', '500x700', 'white', ['0xb01010', 100, 150, 300, 450])),
  ];
  comfy.paint = (inputs, target) => { if (/the fist/.test(inputs.prompt)) return false; ff('-f', 'lavfi', '-i', `color=0x406020:s=${inputs.width}x${inputs.height}`, '-frames:v', '1', target); return true; };
  comfy.film = (inputs, target) => { ff('-f', 'lavfi', '-i', `color=0x3a5a1c:s=${inputs.width}x${inputs.height}:r=24:d=${inputs.num_frames / 24}`, '-f', 'lavfi', '-i', `anoisesrc=a=${/eyebrows rise/.test(inputs.prompt) ? 0.01 : 0.1}:d=${inputs.num_frames / 24}`, '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', target); return true; };
  tools.setAnswer(JSON.stringify({ title: 'Out of gas', same: '', shots: Array.from({ length: 4 }, (_, i) => ({ title: `${i}`, picture: 'HERO waits by the Old Truck.', motion: 'HERO waves.' })) }));
  const { body } = await call('POST', '/api/projects', { idea: 'Gus ran out of gas on a hill and I bring him the Fuel Can', sceneCount: 4, uses, then: 'video', options: { kind: 'nostalgia' } });
  id = body.id;
  assert.equal((await finished(id)).status, 'done');
  // These tests are about the way in which the hero comes over. For the other one see one-take-walk.test.js.
  await call('PUT', `/api/projects/${id}/take`, { way: 'comes' });
  const p = await get(id);
  assert.deepEqual(p.scenes.map((s) => !!p.shots[s.id].picture), [true, false, false, false], 'only the first picture');
  assert.equal(clips().length, 0);
  assert.equal(p.exports.length, 0);
  assert.equal(p.oneTake.next, 'over');
  assert.equal(p.oneTake.hand, true);
  assert.equal(p.oneTake.finished, null);

  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: 'see' })).status, 400, 'the first part comes first');
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: 'nonsense' })).status, 404);
  assert.equal((await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: 'finish' })).status, 400);

  await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: 'over' });
  assert.equal((await finished(id)).status, 'done');
  const [clip] = clips();
  assert.deepEqual([clip.class_type, clip.inputs.width, clip.inputs.height, clip.inputs.num_frames], ['LTX2MLXGenerate', 576, 1024, 121]);
  assert.equal(clip.inputs.prompt, wordsFor(p, 'over', { brings: true }));
  const now = await get(id);
  const [first] = now.oneTake.parts;
  assert.ok(first.clip && !first.note && !first.old);
  assert.equal(now.oneTake.next, 'see');
  // The can is in the finished clip, and was not in what the model got.
  const can = [540, 1500];
  assert.ok(colourAt(mediaFile(p, first.clip), 1, ...can)[0] > 120, 'red');
  const { media, oneTake } = JSON.parse(fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'project.json'), 'utf8'));
  const [version] = oneTake.parts.over.versions;
  assert.equal(version.after, media[p.scenes[0].id].pictures[0].without);
  assert.ok(colourAt(mediaFile(p, version.made.from[0]), 0, ...can)[0] < 100, 'only grass');
});

test('a picture that was filmed before there was the question about it isn\'t asked about, and one that comes after it is', async () => {
  const written = path.join(process.env.NOSTALGIA_DATA_DIR, 'projects', id, 'project.json');
  const now = fs.readFileSync(written, 'utf8');
  const asks = async (change) => {
    const project = JSON.parse(now);
    delete project.approval; // as an older version of the app has left it
    change(project);
    fs.writeFileSync(written, JSON.stringify(project));
    return (await get(id)).asks.map((a) => a.about);
  };
  assert.deepEqual(await asks(() => {}), [], 'filmed without the hand of the viewer');
  assert.deepEqual(await asks(({ scenes, media, oneTake }) => { const [picture] = media[scenes[0].id].pictures; delete picture.without; delete picture.made.over; oneTake.parts.over.versions[0].after = picture.file; }), [], 'filmed as it is');
  assert.deepEqual(await asks(({ oneTake }) => { delete oneTake.parts; }), ['look'], 'nothing is filmed yet');
  assert.deepEqual(await asks(({ oneTake }) => { oneTake.parts.over.versions[0].after = 'another.png'; }), ['look'], 'filmed from another picture');
  fs.writeFileSync(written, now);
  assert.deepEqual((await get(id)).asks, []);
});

test('a part goes on from the last picture of the one before, and the film so far has no seam', async () => {
  const from = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: 'see' });
  assert.equal((await finished(id)).status, 'done');
  const p = await get(id);
  assert.equal(clips(from).length, 1);
  assert.deepEqual(p.oneTake.film.starts, [0, 5.04].map((v) => p.oneTake.film.starts.find((s) => Math.abs(s - v) < 0.02)));
  const frames = Number(spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=nb_read_frames', '-select_streams', 'v', '-of', 'csv=p=0', mediaFile(p, p.oneTake.film.url)], { encoding: 'utf8' }).stdout);
  assert.equal(frames, 121 + 120, 'the picture that both parts share is there once');
  // No fading to black between or around the parts.
  assert.ok(colourAt(mediaFile(p, p.oneTake.film.url), 0, 100, 300)[1] > 60);
  // The model made both clips hiss, the first one loudly. Nobody hears that, and one wind blows over the place where they meet.
  const loud = (from, long, only = '') => Number(/mean_volume: (-?[\d.]+)/.exec(spawnSync('ffmpeg', ['-hide_banner', '-ss', String(from), '-t', String(long), '-i', mediaFile(p, p.oneTake.film.url), '-vn', '-af', `${only}volumedetect`, '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1]);
  const [before, after] = [loud(4.8, 0.24), loud(5.04, 0.24)];
  assert.ok(Math.abs(before - after) < 3 && before > -40, `${before}, ${after}`);
  for (const second of [1, 7]) assert.ok(loud(second, 2, 'highpass=f=10000,highpass=f=10000,') < -55, `the hiss in second ${second}: ${loud(second, 2, 'highpass=f=10000,highpass=f=10000,')}`);
});

test('a film can be finished early, and once more when the music changes, without a new clip', async () => {
  const count = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: 'finish' });
  assert.equal((await finished(id)).status, 'done');
  let p = await get(id);
  assert.deepEqual([p.exports.length, p.exports[0].take, p.exports[0].width, Math.round(p.exports[0].durationSec)], [1, 2, 1080, 10]);
  assert.equal(p.oneTake.finished, p.exports[0].file);
  assert.equal(p.oneTake.next, 'take', 'and it can go on');
  const sound = path.join(dir, 'song.mp3');
  ff('-f', 'lavfi', '-i', 'sine=frequency=300:duration=3', sound);
  await call('POST', `/api/projects/${id}/music?name=song.mp3`, fs.readFileSync(sound), 'audio/mpeg');
  assert.equal((await get(id)).oneTake.finished, null);
  await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: 'finish' });
  assert.equal((await finished(id)).status, 'done');
  p = await get(id);
  assert.equal(p.exports.length, 2);
  assert.equal(p.oneTake.finished, p.exports[0].file);
  assert.ok(p.exports[0].plainUrl);
  assert.equal(comfy.log.length, count);
});

test('a clip with a stranger is filmed again, and after three of them the best one is shown with what is wrong', async () => {
  // A stand-in for the watcher: it says what is in the file, one entry for every clip.
  const watcher = narratorPython();
  const says = path.join(dir, 'says.json');
  fs.mkdirSync(path.dirname(watcher), { recursive: true });
  fs.writeFileSync(watcher, `#!/usr/bin/env node
const fs = require('node:fs');
if (!process.argv[2].endsWith('look_at_clip.py')) process.exit(1);
const { frames } = JSON.parse(fs.readFileSync(0, 'utf8'));
const list = JSON.parse(fs.readFileSync(${JSON.stringify(says)}, 'utf8'));
const now = list.shift(); fs.writeFileSync(${JSON.stringify(says)}, JSON.stringify(list));
const face = (x) => ({ x, y: 0.4, w: 0.12, h: 0.09, sure: 0.9, skin: 0.2, other: 0.6 });
console.log(JSON.stringify({ hero: face(0.4), frames: frames.map((_, i) => ({ faces: now === 'stranger' && i > 3 ? [face(0.4), face(0.75)] : now === 'gone' && i > 20 ? [] : [face(0.4)], place: 1, step: 1 })) }));
`, { mode: 0o755 });
  try {
    const film = async (...list) => {
      fs.writeFileSync(says, JSON.stringify(list));
      const from = comfy.log.length;
      await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: 'see' });
      assert.equal((await finished(id)).status, 'done');
      const part = (await get(id)).oneTake.parts[1];
      return { part, seeds: clips(from).map((j) => j.inputs.seed) };
    };
    const good = await film('stranger', 'fine');
    assert.equal(good.seeds.length, 2);
    assert.equal(good.part.note, null);
    assert.equal(good.part.file, good.part.versions.at(-1));

    const bad = await film('stranger', 'gone', 'stranger');
    assert.equal(bad.seeds.length, 3);
    assert.equal(bad.part.note, 'Gus is not in the picture at the end.');
    assert.equal(bad.part.file, bad.part.versions.at(-2), 'the one with the smallest mistake');
    assert.equal(bad.part.versions.length, 1 + 2 + 3);
    assert.equal(new Set([...good.seeds, ...bad.seeds]).size, 5, 'never the same clip twice');
    assert.equal((await get(id)).oneTake.film.seconds, 10, 'and it stops there, so that somebody looks at it');
  } finally {
    fs.rmSync(watcher);
  }
});

test('when the sharp size is too much for the Mac, the part is filmed in the usual one', async () => {
  comfy.failNext = 'Metal ran out of memory';
  const from = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: 'over' });
  const run = await finished(id);
  assert.equal(run.status, 'done', run.error);
  assert.deepEqual(clips(from).map((j) => j.inputs.width), [576, 448]);
  const p = await get(id);
  assert.deepEqual(p.oneTake.parts.map((x) => x.versions.length), [2, 0, 0, 0, 0], 'what came after the other version is not lost, but doesn\'t fit this one');
  // Back to the first version, and everything after it is there again.
  const { body } = await call('PUT', `/api/projects/${id}/take`, { id: 'over', file: p.oneTake.parts[0].versions[0] });
  assert.equal(body.oneTake.next, 'take');
  assert.equal((await call('PUT', `/api/projects/${id}/take`, { id: 'over', file: 'video-1.mp4' })).status, 404);
});

test('the handover ends on a painted picture, then the rest is filmed and finished by itself', async () => {
  await call('PUT', `/api/projects/${id}/take`, { goOn: true });
  await call('PUT', `/api/projects/${id}/take`, { id: 'thanks', say: 'Gus nods at me' });
  const from = comfy.log.length;
  await call('POST', `/api/projects/${id}/runs`, { kind: 'take', sceneId: 'take' });
  const run = await finished(id);
  assert.equal(run.status, 'done', run.error);
  const [painted, ...filmed] = jobs(from);
  assert.match(painted.inputs.prompt, /^Image 1 is a frame of a film\. Change only one thing/);
  assert.deepEqual(filmed.map((j) => [j.class_type, !!j.inputs.last]), [['NostalgiaTake', true], ['LTX2MLXGenerate', false], ['LTX2MLXGenerate', false]]);
  assert.match(filmed[1].inputs.prompt, /The cartoon man nods at the camera\./);
  const p = await get(id);
  assert.equal(p.oneTake.next, null);
  assert.equal(p.exports[0].take, 5);
  assert.equal(p.oneTake.finished, p.exports[0].file);
  assert.ok(Math.abs(p.exports[0].durationSec - 25) < 0.2);
  // The hand is gone with the can, for good.
  const clip = (part) => mediaFile(p, p.oneTake.parts.find((x) => x.id === part).clip);
  assert.ok(colourAt(clip('take'), 0.2, 540, 1500)[0] > 120);
  assert.ok(colourAt(clip('take'), 4, 540, 1500)[0] < 100);
  assert.ok(colourAt(clip('bye'), 1, 540, 1500)[0] < 100);
  // One clip was too much for this Mac before. The sharp ones that came out since then say that it can do them.
  assert.deepEqual(filmed.map((j) => j.inputs.width), [576, 576, 576]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(process.env.NOSTALGIA_DATA_DIR, 'sharp-failed.json'), 'utf8')), { times: 0 });
});

test('stories that somebody tells scene by scene are made the way they were', async () => {
  tools.setAnswer('{}');
  const made = async (body) => { const { body: p } = await call('POST', '/api/projects', { then: 'write', ...body }); await finished(p.id); return get(p.id); };
  const own = await made({ idea: 'Scene 1: Gus waits on a hill. Scene 2: Gus waves.', options: { kind: 'nostalgia' } });
  assert.equal(own.inOneTake, false);
  assert.equal(own.oneTake, null);
  assert.equal((await made({ idea: 'A memory of a kite', sceneCount: 2, options: { kind: 'memory' } })).inOneTake, false);
  assert.equal((await call('POST', `/api/projects/${own.id}/runs`, { kind: 'take', sceneId: 'over' })).status, 400);
});
