// Clips that move as in stop motion get the missing pictures, and all others stay as they are.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';

const dir = sandbox();
process.env.NOSTALGIA_LOCAL_DIR = path.join(dir, 'local');
const { narratorPython } = await import('../src/local.js');
const { smoothClip, smoothInPlace } = await import('../src/smooth.js');
const { finishClip } = await import('../src/hand.js');
const { lastFrame, probe } = await import('../src/film.js');

const ff = (...args) => { const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
const W = 192;
const H = 320;
// A ball rolls to the right in front of a wall, `rate` times a second, and the clip has 24 pictures a second. It makes a sound too.
// at: where the ball is, when it doesn't roll evenly. fps: 48 for a rough film of the same, with a picture between each two.
function rolls(name, rate, speed = 60, at = `${speed}*t`, fps = 24) {
  const [ball, wall, clip] = [path.join(dir, 'ball.png'), path.join(dir, 'wall.png'), path.join(dir, `${name}.mp4`)];
  ff('-f', 'lavfi', '-i', 'color=black:s=256x256,format=rgba', '-vf', "geq=r=230:g='90+Y/2':b=60:a='255*lt(hypot(X-128,Y-128),120)'", '-frames:v', '1', ball);
  ff('-f', 'lavfi', '-i', `color=0x304050:s=${W * 4}x${H * 4}`, '-vf', "geq=lum='60+30*sin(X/36)*cos(Y/52)':cb=120:cr=130", '-frames:v', '1', wall);
  // Four times as large at first, because it can only be laid over at whole pixels.
  ff('-loop', '1', '-r', String(rate), '-i', wall, '-loop', '1', '-r', String(rate), '-i', ball, '-f', 'lavfi', '-i', 'sine=frequency=300:duration=2',
    '-filter_complex', `[0:v][1:v]overlay=x='40+4*(${at})':y=480,scale=${W}:${H}:flags=area,fps=${fps},format=yuv420p[v]`, '-map', '[v]', '-map', '2:a', '-t', '2', ...(fps > 24 ? ['-frames:v', String(fps * 2 - 1)] : []), '-crf', '12', '-c:a', 'aac', clip);
  return clip;
}
// Where the ball is in every picture.
function places(clip) {
  const { stdout } = spawnSync('ffmpeg', ['-v', 'error', '-i', clip, '-vf', `crop=${W}:20:0:142,scale=${W}:1:flags=area,format=rgb24`, '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 24 });
  return Array.from({ length: stdout.length / 3 / W }, (_, n) => {
    let [sum, weight] = [0, 0];
    for (let x = 0; x < W; x += 1) if (stdout[(n * W + x) * 3] > 150) { sum += x; weight += 1; }
    return sum / weight;
  });
}

test('without the part that can do it, a clip stays as it is', async () => {
  const clip = rolls('alone', 12);
  const before = fs.readFileSync(clip);
  assert.equal(await smoothInPlace(clip), null);
  assert.ok(before.equals(fs.readFileSync(clip)));
});

const able = spawnSync('python3', ['-c', 'import cv2; assert int(cv2.__version__.split(".")[0]) >= 5']).status === 0;
// From then on the app finds a Python that can do it, and does with it what is said here.
const python = (does = 'exec python3 "$@"') => { fs.mkdirSync(path.dirname(narratorPython()), { recursive: true }); fs.writeFileSync(narratorPython(), `#!/bin/sh\n${does}\n`, { mode: 0o755 }); };
test('every second picture that only repeats the one before is drawn anew, in between its neighbours', { skip: !able && 'this computer has no OpenCV 5' }, async () => {
  python();
  const clip = rolls('doubled', 12);
  const from = places(clip);
  assert.ok(from.filter((x, i) => i && x === from[i - 1]).length >= 20, 'it stutters');
  const found = await smoothInPlace(clip);
  assert.ok(found.repeated >= 20 && found.drawn === found.repeated && found.moving >= 40, JSON.stringify(found));
  const to = places(clip);
  assert.equal(to.length, from.length);
  const steps = to.slice(1, -1).map((x, i) => x - to[i]); // after the last picture nothing comes that it could be drawn towards
  assert.ok(steps.every((s) => s > 0.8 && s < 4.2), `it moves on in every picture: ${steps.map((s) => s.toFixed(1))}`);
  const same = to.filter((x, i) => Math.abs(x - from[i]) < 0.6).length;
  assert.ok(same >= from.length / 2 && Math.abs(to[0] - from[0]) < 0.6 && Math.abs(to.at(-1) - from.at(-1)) < 0.6, `the others are where they were, ${same} of ${from.length}`);
  assert.ok(found.uneven[0] > 1.5 && found.uneven[1] < 0.4, 'it knows how much better it got');
  const { audio, fps, seconds } = await probe(clip);
  assert.deepEqual([audio, fps, Math.round(seconds)], [true, 24, 2]);
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.startsWith('doubled')), ['doubled.mp4'], 'nothing is left lying around');

  // Smooth already, or nobody moves: not one byte is changed.
  for (const other of [rolls('smooth', 24), rolls('still', 12, 0)]) {
    const before = fs.readFileSync(other);
    assert.equal((await smoothInPlace(other)).drawn, 0);
    assert.ok(before.equals(fs.readFileSync(other)));
  }
});

test('steps that are large and small by turns get even too, and on request there are twice as many pictures a second', { skip: !able && 'this computer has no OpenCV 5' }, async () => {
  python();
  // It never stands still, but every second step is four times as long as the others.
  const clip = rolls('uneven', 24, 60, '60*(floor(t*12)/12+if(gte(mod(t*24+0.01,2),1),0.2/12,0))');
  const jerks = (list) => { const steps = list.slice(1, -1).map((x, i) => x - list[i]); return steps.slice(1).reduce((sum, s, i) => sum + Math.abs(s - steps[i]), 0) / steps.reduce((sum, s) => sum + s, 0); };
  const before = places(clip);
  assert.ok(jerks(before) > 0.8, `it jerks: ${jerks(before)}`);
  const target = path.join(dir, 'twice.mkv');
  const found = await smoothClip(clip, target, { times: 2 });
  const after = places(target);
  assert.ok(found.repeated >= 15 && found.uneven[1] < found.uneven[0] / 2, JSON.stringify(found));
  assert.deepEqual([(await probe(target)).fps, after.length], [48, before.length * 2 - 1]);
  assert.ok(jerks(after.filter((_, i) => i % 2 === 0)) < jerks(before) / 2, `it flows: ${jerks(after.filter((_, i) => i % 2 === 0))}`);
  // The camera stands still, so nothing comes closer.
  assert.ok(found.closer.length >= 11 && found.closer.every((z) => Math.abs(z - 1) < 0.02), JSON.stringify(found.closer));
});

// Four fingers swing to and fro in front of the wall, so quickly that each of them is where another one was a picture before.
const swing = (t, way = 1) => 64 + way * 56 * Math.sin(2 * Math.PI * 1.3 * t);
// light: how the evening changes meanwhile, as a filter.
function swings(name, fps, light = 'null') {
  const [hand, clip] = [path.join(dir, 'fingers.png'), path.join(dir, `${name}.mp4`)];
  rolls('wall', 24); // makes the wall
  ff('-f', 'lavfi', '-i', 'color=black:s=256x360,format=rgba', '-vf', "geq=r=225:g='110+Y/6':b=80:a='255*lt(mod(X,64),28)'", '-frames:v', '1', hand);
  ff('-loop', '1', '-r', String(fps), '-i', path.join(dir, 'wall.png'), '-loop', '1', '-r', String(fps), '-i', hand,
    '-filter_complex', `[0:v][1:v]overlay=x='4*(64+56*sin(2*PI*1.3*t))':y=460,scale=${W}:${H}:flags=area,${light},format=yuv420p`, '-frames:v', String(2 * fps + 1), '-crf', '6', clip);
  return clip;
}
const fingers = (x, y, at) => y > 115 && y < 205 && x > at && x < at + 64 && (x - at) % 16 < 7;
// What a 3D stage tells about it: where everything was in the picture before and in the one after each of those in between, written down as
// in public/encounter/ways.js. count: how many pictures the clip has. where(t): the place of what moves. covers(x, y, place): what it is on.
function tells(name, count, where, covers) {
  const film = path.join(dir, `${name}.mkv`);
  const told = Buffer.alloc((count - 1) * 2 * W * H * 3);
  let i = 0;
  for (let n = 0; n < count - 1; n += 1) for (const other of [n / 24, (n + 1) / 24]) {
    const [now, then] = [(n + 0.5) / 24, other].map((t) => Math.floor(where(t) * 4) / 4);
    for (let y = 0.5; y < H; y += 1) for (let x = 0.5; x < W; x += 1, i += 3) {
      const mine = covers(x, y, now);
      if (!mine && covers(x, y, then)) continue; // it was hidden then
      const far = 2048 + (mine ? Math.round((then - now) * 8) : 0);
      told.set([far >> 4, ((far & 15) << 4) | (2048 >> 8), 0], i);
    }
  }
  const made = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', '-c:v', 'ffv1', '-pix_fmt', 'bgr0', film], { input: told, encoding: 'utf8' });
  assert.equal(made.status, 0, made.stderr);
  return film;
}
const pixels = (clip) => { const { stdout } = spawnSync('ffmpeg', ['-v', 'error', '-i', clip, '-vf', 'format=rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 28 }); const n = W * H * 3; return Array.from({ length: stdout.length / n }, (_, i) => stdout.subarray(i * n, i * n + n)); };
// How much every picture in between differs from the one that it should be.
const wrong = (clip, truth) => { const [a, b] = [pixels(clip), pixels(truth)]; assert.equal(a.length, b.length); return a.map((x, n) => x.reduce((sum, v, i) => sum + Math.abs(v - b[n][i]), 0) / x.length).filter((_, n) => n % 2); };

test('a hand that swings past quickly is whole in every picture, once a 3D stage has told where it was', { skip: !able && 'this computer has no OpenCV 5' }, async () => {
  python();
  const [clip, truth, ways] = [swings('hand', 24), swings('hand-exact', 48), tells('hand-ways', 49, swing, fingers)];
  const target = path.join(dir, 'hand.mkv');
  const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;
  const smooth = async (more) => { fs.rmSync(target, { force: true }); const found = await smoothClip(clip, target, { times: 2, ...more }); return { found, off: wrong(target, truth) }; };
  const alone = await smooth({});
  const led = await smooth({ ways });
  assert.ok(mean(alone.off) > 5 && Math.max(...led.off) < 4 && mean(led.off) < mean(alone.off) / 3, `${alone.off.map((v) => v.toFixed(1))} | ${led.off.map((v) => v.toFixed(1))}`);
  // It swings unevenly, and that is meant like that: every picture that was filmed stays, and there is one between each two.
  assert.ok(led.found.repeated === 0 && led.found.drawn >= 46 && led.found.led === led.found.drawn, JSON.stringify({ ...led.found, closer: 0 }));
  // A stage on which something else happens, or one that told too little, doesn't make it worse.
  const other = await smooth({ ways: tells('other-ways', 49, (t) => swing(t, -1), fingers) });
  assert.ok(mean(other.off) < mean(alone.off) * 1.1, `${JSON.stringify({ ...other.found, closer: 0 })} ${other.off.map((v) => v.toFixed(1))}`);
  assert.equal((await smooth({ ways: tells('short-ways', 30, swing, fingers) })).found.led, 0);
});

test('a film made out of the stage itself follows it, whatever its light does', { skip: !able && 'this computer has no OpenCV 5' }, async () => {
  python();
  // From picture to picture it gets so much brighter that the two neighbours of a picture in between don't look alike any more.
  const light = "eq=brightness='0.16*sin(2*PI*3*t)':eval=frame";
  const [clip, truth, ways] = [swings('lit', 24, light), swings('lit-exact', 48, light), tells('lit-ways', 49, swing, fingers)];
  const target = path.join(dir, 'lit.mkv');
  const smooth = async (exact) => { fs.rmSync(target, { force: true }); const found = await smoothClip(clip, target, { times: 2, ways, exact }); return { found, off: wrong(target, truth) }; };
  const [doubts, trusts] = [await smooth(false), await smooth(true)];
  assert.ok(trusts.found.repeated === 0 && trusts.found.drawn >= 46 && trusts.found.led === trusts.found.drawn, JSON.stringify({ ...trusts.found, closer: 0 }));
  assert.ok(Math.max(...trusts.off) < 8 && Math.max(...trusts.off) < Math.max(...doubts.off) / 1.5, [doubts, trusts].map(({ found, off }) => `${found.led} ${off.map((v) => v.toFixed(1))}`).join(' | '));
});

test('a single picture that stands still although it goes on on the stage is drawn anew', { skip: !able && 'this computer has no OpenCV 5' }, async () => {
  python();
  const clip = rolls('rests', 24, 60, '60*(t-(eq(n,9)+eq(n,20)+eq(n,31))/24)');
  const target = path.join(dir, 'rests.mkv');
  assert.equal(places(clip).filter((x, i, all) => i && Math.abs(x - all[i - 1]) < 0.3).length, 3);
  const ways = tells('goes-on', 48, (t) => 10 + 60 * t, (x, y, at) => Math.hypot(x - at - 32, y - 152) < 30);
  assert.equal((await smoothClip(clip, target, { times: 2, ways })).repeated, 3);
  const [is, should] = [places(target), places(rolls('goes-on', 48, 60, '60*t', 48))];
  assert.ok(is.length === should.length && is.every((x, i) => Math.abs(x - should[i]) <= 1), `${is.map((x, i) => (x - should[i]).toFixed(1))}`);
});

test('a clip that is used the way it is can get twice as many pictures too, and keeps its sound and its length', { skip: !able && 'this computer has no OpenCV 5' }, async () => {
  python();
  const clip = rolls('more', 12);
  const from = places(clip);
  await smoothInPlace(clip, { times: 2 });
  const { audio, fps, seconds } = await probe(clip);
  assert.deepEqual([audio, fps, Math.round(seconds)], [true, 48, 2]);
  const to = places(clip);
  assert.equal(to.length, from.length * 2 - 1);
  const steps = to.slice(1, -3).map((x, i) => x - to[i]);
  assert.ok(steps.every((s) => s > 0.3 && s < 2.2), `half as far with every picture: ${steps.map((s) => s.toFixed(1))}`);
});

test('how much closer everything comes is measured, whatever else moves', { skip: !able && 'this computer has no OpenCV 5' }, async () => {
  python();
  const wall = path.join(dir, 'wall.png');
  ff('-f', 'lavfi', '-i', `color=0x808080:s=${W * 4}x${H * 4}`, '-vf', 'noise=alls=100:allf=u:all_seed=5,gblur=sigma=9,eq=contrast=12', '-frames:v', '1', wall);
  const clip = path.join(dir, 'walk.mp4');
  // Half as much again in two seconds, while something runs through the picture.
  ff('-loop', '1', '-r', '24', '-i', wall, '-f', 'lavfi', '-i', `color=0xd04020:s=${W / 4}x${H / 4}:r=24`, '-filter_complex', `[0:v]zoompan=z='1+0.5*on/47':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=${W}x${H}:fps=24[w];[w][1:v]overlay=x='-20+90*t':y=100:shortest=1,format=yuv420p[v]`, '-map', '[v]', '-t', '2', '-crf', '12', clip);
  const { closer } = await smoothClip(clip, path.join(dir, 'walk.mkv'));
  assert.ok(Math.abs(closer.at(-1) - 1.47) < 0.06 && closer.every((z, i) => !i || z > closer[i - 1]), JSON.stringify(closer));
});

test('a camera that hardly moves at first and rushes at the end walks at an even pace, in the same time', { skip: !able && 'this computer has no OpenCV 5' }, async () => {
  python();
  const [wall, clip, even] = [path.join(dir, 'way.png'), path.join(dir, 'walk.mp4'), path.join(dir, 'walk.mkv')];
  ff('-f', 'lavfi', '-i', `color=0x304050:s=${W * 4}x${H * 4}`, '-vf', "geq=lum='110+60*sin(X/23)*cos(Y/31)+30*sin(X/7+Y/11)':cb='120+20*sin(Y/90)':cr=140", '-frames:v', '1', wall);
  // For the first second nothing comes closer, and in the last half everything becomes nearly twice as large.
  const zoom = "(1+pow(max(0,n-24)/72,3))";
  ff('-loop', '1', '-r', '24', '-i', wall, '-vf', `scale=w='trunc(${W * 2}*${zoom}/2)*2':h='trunc(${H * 2}*${zoom}/2)*2':eval=frame,crop=${W * 2}:${H * 2},scale=${W}:${H}:flags=area,format=yuv420p`, '-frames:v', '97', '-crf', '10', clip);
  const closest = (list) => Math.max(...list.slice(1).map((v, i) => v / list[i]));
  const before = await smoothClip(clip, even, { times: 2 });
  const found = await smoothClip(clip, even, { times: 2, walks: true });
  assert.ok(before.closer.at(-1) > 1.75 && closest(before.closer) > 1.08, String(before.closer));
  assert.ok(found.closer.at(-1) > 1.75 && closest(found.closer) < 1.065, String(found.closer));
  // Somebody who walks comes to a stop, and is not cut off while still on the way.
  const last = found.closer.at(-1) / found.closer.at(-2);
  assert.ok(last - 1 < (closest(found.closer) - 1) * 0.4, `${last} at the end of ${found.closer}`);
  const { fps, seconds } = await probe(even);
  assert.deepEqual([fps, Math.round(seconds * fps)], [48, 193]);
  // It starts and ends on the same pictures as before, because the clips around it do too.
  const at = (file, n) => spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `select=eq(n\\,${n}),scale=48:80:flags=area,format=gray`, '-frames:v', '1', '-f', 'rawvideo', '-']).stdout;
  for (const [a, b] of [[0, 0], [96, 192]]) {
    const [one, other] = [at(clip, a), at(even, b)];
    assert.ok(one.length === 3840 && one.every((v, i) => Math.abs(v - other[i]) < 6), `picture ${b}`);
  }
  // A camera that stands still is left alone.
  assert.equal((await smoothClip(rolls('standing', 24), even, { walks: true })).drawn, 0);
});

test('when the drawing fails altogether, the clip stays as it is, and the page can still say that it stutters', { skip: !able && 'this computer has no OpenCV 5' }, async () => {
  python('job=$(cat)\ncase "$job" in *rife*) kill -9 $$ ;; esac\nprintf %s "$job" | python3 "$@"');
  const clip = rolls('crash', 12);
  const before = fs.readFileSync(clip);
  const { repeated, drawn } = await smoothInPlace(clip);
  assert.ok(repeated >= 20 && drawn === 0);
  assert.ok(before.equals(fs.readFileSync(clip)));
});

test('a clip without sound is finished with the sound of another, with or without a hand on top', async () => {
  const [clip, mute, hand, target] = [rolls('sound', 24), ...['mute.mkv', 'hand.png', 'done.mp4'].map((f) => path.join(dir, f))];
  ff('-i', clip, '-an', '-c:v', 'ffv1', '-pix_fmt', 'bgr0', mute);
  ff('-f', 'lavfi', '-i', 'color=0xb01010:s=60x80,format=rgba', '-frames:v', '1', hand);
  for (const on of [null, { width: W, height: H }]) {
    await finishClip(mute, target, { hand: on && { file: hand, x: 100, y: 200, width: 60 }, on, sound: clip });
    assert.equal((await probe(target)).audio, true);
    // The colours are those of the clip that was finished without the detour.
    const straight = path.join(dir, 'straight.mp4');
    await finishClip(clip, straight, { hand: on && { file: hand, x: 100, y: 200, width: 60 }, on });
    const [a, b] = await Promise.all([target, straight].map(async (f) => {
      await lastFrame(f, `${f}.png`, { width: 54, height: 96 });
      return spawnSync('ffmpeg', ['-v', 'error', '-i', `${f}.png`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout;
    }));
    assert.ok(a.every((v, i) => Math.abs(v - b[i]) <= 7), 'the same colours');
  }
});
