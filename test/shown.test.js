// Whether a finished film shows every scene the way somebody said yes to it. The mistakes in here are the ones that films really had: a little too dark, and a last
// picture that was missing.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-test-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
process.env.NOSTALGIA_DATA_DIR = path.join(dir, 'data');
const { asApproved, nextToEachOther, wrongIn } = await import('../src/inspect/shown.js');
const { joinFilm } = await import('../src/film.js');
const { mediaDir } = await import('../src/shot-files.js');
const { FFMPEG } = await import('../src/video.js');

const [WIDE, HIGH] = [36, 64];
// A clip in which a light square goes over a dark field, two points further in every picture.
const clip = (count, begins = 0) => Array.from({ length: count }, (_, n) => {
  const one = Buffer.alloc(3 * WIDE * HIGH, 40);
  for (let y = 20; y < 32; y += 1) for (let x = 0; x < 10; x += 1) one.fill(200, 3 * (y * WIDE + ((x + 2 * (n + begins)) % WIDE)), 3 * (y * WIDE + ((x + 2 * (n + begins)) % WIDE)) + 3);
  return one;
});
const read = (list) => ({ count: list.length, get: (i) => list[i] });
const twice = (list) => list.flatMap((x) => [x, x]); // a film with twice as many pictures a second
const told = (seen, n = 1) => wrongIn([{ id: 'a', n, ...seen, worst: { much: seen.worst.much, at: seen.worst.i / 48 }, held: seen.held / 48, late: seen.late && seen.late / 24 }]).map((x) => x.text);

test('a scene that is in the film as it is has nothing wrong', () => {
  const own = clip(24);
  const seen = nextToEachOther(read(twice(own)), read(own), { from: 0, to: 48, each: 2 });
  assert.deepEqual(seen, { count: 48, left: 0, usual: 0, worst: { much: 0, i: 0 }, light: [0, 0, 0], late: 0, held: 0 });
  assert.deepEqual(told(seen), []);
});

test('it is noticed when a scene is a little darker, has other colours, or shows something else', () => {
  const own = clip(24);
  const darker = twice(own).map((x) => Buffer.from(x.map((v) => v - 3)));
  assert.deepEqual(told(nextToEachOther(read(darker), read(own), { from: 0, to: 48, each: 2 }), 3), ['Scene 3 is a little darker in the film than the scene that you said yes to, by 3 of 255.']);
  const redder = twice(own).map((x) => Buffer.from(x.map((v, i) => (i % 3 ? v - 1 : v + 3))));
  assert.deepEqual(told(nextToEachOther(read(redder), read(own), { from: 0, to: 48, each: 2 })), ['Scene 1 has other colours in the film than the scene that you said yes to.']);
  const other = twice(own).map((x, i) => (i === 30 ? Buffer.alloc(x.length, 90) : x));
  const seen = nextToEachOther(read(other), read(own), { from: 0, to: 48, each: 2 });
  assert.equal(seen.worst.i, 30);
  assert.deepEqual(told(seen), ['Scene 1 looks different in the film from the scene that you said yes to.']);
  // Unless something is meant to lie over it just then.
  const left = nextToEachOther(read(other), read(own), { from: 0, to: 48, each: 2, skip: (i) => i >= 28 && i < 33 });
  assert.deepEqual([left.count, left.left, told(left)], [43, 5, []]);
});

test('it is noticed when a scene comes too late, stops before its end, or stays when it is over', () => {
  const own = clip(24);
  const late = twice([own[0], own[0], ...own.slice(0, -2)]);
  assert.deepEqual(told(nextToEachOther(read(late), read(own), { from: 0, to: 48, each: 2 })), ['The pictures of scene 1 come 0.08 seconds too late in the film.']);
  const short = twice(own).slice(0, -4);
  assert.deepEqual(told(nextToEachOther(read(short), read(own), { from: 0, to: 44, each: 2 })), ['The last 0.08 seconds of scene 1 are missing in the film.']);
  const stays = [...twice(own), ...Array.from({ length: 4 }, () => own.at(-1))];
  assert.deepEqual(told(nextToEachOther(read(stays), read(own), { from: 0, to: 52, each: 2 })), ['At the end of scene 1 nothing moves in the film for 0.08 seconds.']);
  // One picture more is known, but nobody sees that.
  const one = nextToEachOther(read(stays.slice(0, 50)), read(own), { from: 0, to: 50, each: 2 });
  assert.deepEqual([one.held, told(one)], [2, []]);
  // In a scene in which hardly anything moves nobody can tell its moments apart, so nothing is said about them.
  const still = Array.from({ length: 24 }, () => own[0]);
  assert.equal(nextToEachOther(read(twice(still)), read(still), { from: 0, to: 48, each: 2 }).late, null);
});

test('one mistake of the whole film is told once', () => {
  const scene = (n, more = {}) => ({ id: `s${n}`, n, count: 48, left: 0, usual: 0.3, worst: { much: 0.9, at: n }, light: [0.1, 0, -0.1], late: 0, held: 0, ...more });
  assert.deepEqual(wrongIn([1, 2, 3].map((n) => scene(n))), []);
  assert.deepEqual(wrongIn([1, 2, 3].map((n) => scene(n, { light: [-2.6, -1.7, -2.8 - n / 100] }))).map((x) => x.text), ['The whole film is a little darker than the scenes that you said yes to, by 2.4 of 255. Join them once more.']);
  assert.deepEqual(wrongIn([scene(1, { held: 0.08 }), scene(2), scene(3, { held: 0.06 }), scene(4, { held: 0.08 }), scene(5, { held: 0.04 })], (id) => Number(id.slice(1)) * 10), [{ at: 10, text: 'At the end of scenes 1, 3 and 4 nothing moves in the film for 0.08 seconds.' }]);
});

test('the scenes of a film that the app has joined are in it exactly as they are', async () => {
  const project = { id: 'film', options: { kind: 'own' }, scenes: [] };
  const media = mediaDir(project.id);
  fs.mkdirSync(media, { recursive: true });
  // As the page draws them: in the older system of colours, and one that doesn't last for a whole number of pictures of the film.
  const draw = (name, from, count) => execFileSync(FFMPEG(), ['-y', '-v', 'error', '-f', 'lavfi', '-i', `testsrc2=s=108x192:r=24:d=3,format=gbrp,lutrgb=r='val*0.5':g='val*0.3':b='val*0.35'`, '-vf', `trim=start_frame=${from},setpts=PTS-STARTPTS,scale=out_color_matrix=bt601:out_range=tv,format=yuv420p`,
    '-frames:v', String(count), '-c:v', 'libx264', '-crf', '10', '-color_range', 'tv', '-colorspace', 'bt470bg', path.join(media, name)]);
  draw('one.mp4', 0, 29);
  draw('two.mp4', 29, 24);
  const target = path.join(dir, 'film.mp4');
  const { starts } = await joinFilm({ shots: [{ clip: path.join(media, 'one.mp4'), seconds: 1.2, frames: 58, narration: '' }, { clip: path.join(media, 'two.mp4'), seconds: 1, frames: 48, narration: '' }], captions: false, fades: false, fps: 48, workDir: path.join(dir, 'join'), target });
  const planned = { own: true, captions: false, scenes: [{ id: 'a', n: 1, from: starts[0], file: 'one.mp4' }, { id: 'b', n: 2, from: starts[1], file: 'two.mp4' }] };
  const film = { starts: [{ id: 'a', at: starts[0] }, { id: 'b', at: starts[1] }] };
  const shown = await asApproved(project, target, film, planned);
  assert.deepEqual(shown.map((s) => [s.id, s.count, s.late, s.held]), [['a', 58, 0, 0], ['b', 48, 0, 0]]);
  assert.deepEqual(wrongIn(shown), [], JSON.stringify(shown));
  // The other way round it is another film.
  const wrong = await asApproved(project, target, film, { ...planned, scenes: planned.scenes.map((s, i) => ({ ...s, file: ['two.mp4', 'one.mp4'][i] })) });
  assert.ok(wrongIn(wrong).length >= 2, JSON.stringify(wrong));
  // Nothing is said when words stand on the pictures, or when a clip is gone.
  assert.equal(await asApproved(project, target, film, { ...planned, captions: true }), null);
  assert.equal(await asApproved(project, target, film, { ...planned, scenes: [{ ...planned.scenes[0], file: 'gone.mp4' }] }), null);
});
