// Whether the ground of a finished scene stands still, see src/inspect/ground.js. The meadow is painted by this test itself, the way the eyes of the viewer go in the scene:
// with soil that stands still, with blades that sway on it, and once so that all of it goes from side to side.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';

const dir = sandbox();
const { besideItself, carHides, groundIn, isShaking, LIMITS, momentsIn } = await import('../src/inspect/ground.js');
const { toGroundFrom, toPictureFrom } = await import('../public/composite/moves.js');
const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
const { carAt, eyesOf } = await import('../public/composite/you.js');
const { keepClip } = await import('../src/composite/film.js');
const { checkScene } = await import('../src/inspect/scene.js');
const { mediaDir } = await import('../src/media.js');
const { getProject, saveProject } = await import('../src/storage.js');
const { sanitizeOptions } = await import('../src/storyboard.js');
const FF = process.env.FFMPEG_PATH || 'ffmpeg';

const ASPECT = 9 / 16;
const VIEW = { horizon: 0.44, eye: 1.62, fov: 70 };
const video = { id: 'ground-test', kit: { hill: { id: 'hill', name: 'A hill', kind: 'picture', type: 'place', original: [{ file: 'hill.png' }], width: 720, height: 1280 } } };
const sceneOf = (more) => planOf(video, cleanScene({ ...blankScene(), background: { asset: 'hill' }, view: VIEW, seconds: 4, camera: { kind: 'you', much: 1 }, ...more }));
const stands = sceneOf({ seconds: 3, you: { does: [{ id: 'a', what: 'wait' }] } });
const walks = sceneOf({ seconds: 5, you: { does: [{ id: 'a', what: 'walk', to: { side: 0.6, far: 5 } }] } });

// A meadow: many waves of all sizes over each other, from a hand's breadth to a metre, and light tips of blades between them.
const WAVES = Array.from({ length: 14 }, (_, i) => { const long = 0.1 * 1.2 ** i; const a = i * 2.4; return [(Math.cos(a) * 6.283) / long, (Math.sin(a) * 6.283) / long, i * 1.7]; });
const soil = (x, y) => WAVES.reduce((n, [a, b, c]) => n + Math.sin(a * x + b * y + c), 0) * 9;
const tips = (x, y) => Math.max(0, Math.sin(x * 61 + 3 * Math.sin(y * 7)) * Math.sin(y * 47 + 2 * Math.sin(x * 9)) - 0.55) * 130;
const STILL = { all: () => [0, 0], blades: () => [0, 0] };
// Every hand's breadth goes up to six millimetres, in its own time and to its own side.
const SWAYS = { ...STILL, blades: (x, y, t) => [0.006 * Math.sin(4 * t + 9 * Math.sin(x * 11) + 7 * Math.sin(y * 13)), 0.004 * Math.sin(3 * t + 8 * Math.sin(x * 12 + 1))] };
// And here everything goes three centimetres to the side, and comes back.
const QUAKES = { ...STILL, all: (x, y, t) => [0.03 * Math.sin(4.5 * t), 0.008 * Math.sin(4.5 * t)] };
// Here patches of half a metre go to their own sides, a centimetre and a half: hardly to be seen in a single picture, and restless in a film.
const PATCHES = { ...STILL, all: (x, y, t) => [0.015 * Math.sin(4 * t + 2 * Math.sin(x * 4) + 2 * Math.sin(y * 3)), 0.006 * Math.sin(3 * t + 2 * Math.sin(x * 3 + 1))] };
// 4 pictures a second are enough: the app takes single ones out of the clip.
function filmed(plan, wind, name, { width = 304, fps = 4 } = {}) {
  const high = 2 * Math.round(width / ASPECT / 2);
  const many = Math.round(plan.seconds * fps);
  const all = Buffer.alloc(width * high * many);
  for (let n = 0; n < many; n += 1) {
    const [t, e] = [n / fps, eyesOf(plan, n / fps)];
    for (let y = 0; y < high; y += 1) for (let x = 0; x < width; x += 1) {
      const g = toGroundFrom(plan.view, e, (x + 0.5) / width, (y + 0.5) / high, ASPECT);
      if (g.far > 20) { all[(n * high + y) * width + x] = 150; continue; }
      const [ax, ay] = wind.all(g.side, g.far, t);
      const [bx, by] = wind.blades(g.side, g.far, t);
      all[(n * high + y) * width + x] = Math.max(0, Math.min(255, 90 + soil(g.side - ax, g.far - ay) + tips(g.side - ax - bx, g.far - ay - by)));
    }
  }
  const file = path.join(dir, `${name}.mp4`);
  const done = spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${width}x${high}`, '-r', String(fps), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p', file], { input: all, maxBuffer: 1e9 });
  assert.equal(done.status, 0, String(done.stderr));
  return file;
}

test('a piece of the ground that lies beside itself is found again, to a part of a point', () => {
  const [size, around] = [24, 8];
  const at = (dx, dy) => { const w = size + 2 * around; return Float32Array.from({ length: w * w }, (_, i) => 100 + soil(((i % w) - around - dx) / 40, (Math.floor(i / w) - around - dy) / 40)); };
  const of = Float32Array.from({ length: size * size }, (_, i) => 100 + soil((i % size) / 40, Math.floor(i / size) / 40));
  for (const [dx, dy] of [[0, 0], [3, -2], [2.4, 1.6], [-5.5, 0.3]]) {
    const s = besideItself(of, at(dx, dy), size, around);
    assert.ok(Math.abs(s.dx - dx) < 0.2 && Math.abs(s.dy - dy) < 0.2 && s.like > 0.9, `${dx}, ${dy}: ${JSON.stringify(s)}`);
  }
  assert.equal(besideItself(new Float32Array(size * size).fill(80), at(0, 0), size, around), null, 'there is nothing in it that could be found again');
  assert.equal(besideItself(of, at(20, 0), size, around)?.like > 0.9, false, 'further away than it is looked for');
});

test('it is looked at where ground is seen and nothing is in the way', () => {
  const moments = momentsIn(stands, { most: 4 });
  assert.ok(moments.length >= 3 && moments.length <= 4, `${moments.length} moments`);
  for (const m of moments) for (const p of m.parts) {
    const g = toGroundFrom(stands.view, eyesOf(stands, m.from), p.x, p.y, ASPECT);
    assert.ok(p.y > 0.5 && g.far > 1 && g.far < 9, `${p.x}, ${p.y}: ${g.far} metres`);
  }
  // Somebody walks and looks around: in moments in which everything goes by too fast nothing is asked.
  assert.ok(momentsIn(walks).length > 0);
  // Where one of somebody's own files stands, no ground is seen.
  const own = { ...video, kit: { ...video.kit, box: { id: 'box', name: 'A box', kind: 'picture', type: 'prop', original: [{ file: 'box.png' }], width: 400, height: 400, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 } } } };
  const before = planOf(own, cleanScene({ ...blankScene(), background: { asset: 'hill' }, view: VIEW, seconds: 4, camera: { kind: 'you', much: 1 }, you: { does: [{ id: 'a', what: 'wait' }] }, things: [{ id: 'b', asset: 'box', tall: 1, keys: [{ t: 0, side: 0, far: 3 }] }] }));
  assert.ok(momentsIn(before)[0].parts.every((p) => Math.abs(p.x - 0.5) > 0.12 || p.y > 0.8), 'the box stands there');
  assert.ok(momentsIn(before)[0].parts.length < moments[0].parts.length);
  // Hands are in the way while they do something, and without a viewer nobody knows where the eyes are.
  const pours = { ...stands, you: { ...stands.you, does: [{ id: 'a', what: 'pour', from: 0, to: 4 }] } };
  assert.deepEqual(momentsIn(pours), []);
  assert.deepEqual(momentsIn(planOf(video, cleanScene({ ...blankScene(), background: { asset: 'hill' }, view: VIEW }))), []);
});

test('the own car hides the ground below its window, and its open door what is behind it', () => {
  const sits = sceneOf({ you: { car: { side: 'right' }, does: [{ id: 'a', what: 'wait' }] } });
  const [car, e] = [carAt(sits, 1), eyesOf(sits, 1)];
  assert.equal(car.near, true);
  assert.equal(carHides(car, sits.view, e, { side: 0, far: 1 }), true, 'below the window is the door');
  assert.equal(carHides(car, sits.view, e, { side: 0, far: 6 }), false, 'the field is seen through the window');
  assert.equal(carHides(car, sits.view, e, { side: -7, far: 3 }), true, 'far to the side is the frame');
  const seen = (one, x) => !carHides(carAt(one, 1), one.view, eyesOf(one, 1), toGroundFrom(one.view, eyesOf(one, 1), x, 0.75, ASPECT));
  const other = sceneOf({ you: { car: { side: 'left' }, does: [{ id: 'a', what: 'wait' }] } });
  assert.deepEqual([sits, other].map((one) => [0.1, 0.5, 0.9].map((x) => seen(one, x))), [[false, true, true], [true, true, false]], 'the side mirror stands in one corner');
  // Standing beside it, with the door open.
  const stood = { x: 0.1, y: 0, z: 1 };
  assert.equal(carHides({ ...car, open: 68 }, sits.view, stood, { side: 0.4, far: 3 }), false, 'nothing is in between');
  const door = [0.2, 0.5, 0.8].some((far) => carHides({ ...car, open: 68 }, sits.view, stood, { side: -3, far }));
  assert.equal(door, true, 'the open door stands on one side');
  assert.equal(carHides({ ...car, open: 68, near: false }, sits.view, stood, { side: -3, far: 0.5 }), false, 'from further away the car isn\'t drawn');
});

test('soil that stands still is told from soil that goes from side to side, also while the viewer walks', async () => {
  const [still, sways, quakes, patches] = await Promise.all([[STILL, 'still'], [SWAYS, 'sways'], [QUAKES, 'quakes'], [PATCHES, 'patches']].map(([wind, name]) => groundIn(stands, filmed(stands, wind, name))));
  assert.ok(still && !isShaking(still) && still.moved === 0, JSON.stringify(still));
  assert.ok(sways && !isShaking(sways), `only blades move: ${JSON.stringify(sways)}`);
  assert.ok(isShaking(quakes) && quakes.moved > 0.8 * quakes.of && quakes.points > LIMITS.moved, JSON.stringify(quakes));
  assert.ok(isShaking(patches) && patches.points < quakes.points, `patches of it go to their own sides: ${JSON.stringify(patches)}`);
  const [calm, shakes] = await Promise.all([groundIn(walks, filmed(walks, STILL, 'walks')), groundIn(walks, filmed(walks, QUAKES, 'walks-quakes'))]);
  assert.ok(calm && !isShaking(calm) && calm.moved < 0.05 * calm.of, `the viewer walks, and the ground stands still: ${JSON.stringify(calm)}`);
  assert.ok(isShaking(shakes), JSON.stringify(shakes));
});

test('what can\'t be told is not said', async () => {
  assert.equal(await groundIn(stands, filmed(stands, QUAKES, 'small', { width: 180 })), null, 'too small to see single blades');
  assert.equal(await groundIn(planOf(video, cleanScene({ ...blankScene(), background: { asset: 'hill' }, view: VIEW })), path.join(dir, 'still.mp4')), null, 'nobody knows where the eyes are');
  const dark = path.join(dir, 'dark.mp4');
  assert.equal(spawnSync(FF, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=304x540:r=4:d=3', '-pix_fmt', 'yuv420p', dark]).status, 0);
  assert.equal(await groundIn(stands, dark), null, 'nothing is seen in the dark');
});

test('a clip that shows a scene from elsewhere than the app would draw it now is never told that its ground moves', async () => {
  const scene = { id: 'only', title: 'It waits', durationSec: 3, composite: cleanScene({ ...blankScene(), background: { asset: 'hill' }, view: VIEW, seconds: 3, camera: { kind: 'you', much: 1 }, you: { does: [{ id: 'a', what: 'wait' }] } }) };
  const project = { ...video, title: 'A meadow', options: sanitizeOptions({ kind: 'composite' }), scenes: [scene], media: {} };
  fs.mkdirSync(mediaDir(project.id), { recursive: true });
  fs.copyFileSync(filmed(stands, QUAKES, 'kept'), path.join(mediaDir(project.id), 'kept.mp4'));
  keepClip(project, scene, { file: 'kept.mp4', seconds: 3 }, new Set());
  const says = async (eyes) => {
    project.media[scene.id].clips[0].eyes = eyes;
    saveProject(project);
    return (await checkScene(getProject(project.id), scene.id, { keep: false })).filter((r) => r.id === 'ground').map((r) => r.state);
  };
  const now = project.media[scene.id].clips[0].eyes;
  assert.ok(now > 1, 'every clip keeps from where it was drawn');
  assert.deepEqual(await says(now), ['found']);
  // The plan tells where the viewer looks today. In a clip from before that every spot may lie somewhere else, although nothing in it moves.
  assert.deepEqual([await says(now - 1), await says(undefined)], [[], []]);
});
