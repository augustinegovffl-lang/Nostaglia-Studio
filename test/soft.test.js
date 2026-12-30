// Where two scenes of one movement meet that were not made in the same way, one goes over softly into the other in the finished video. Everything here is plain grey, so that
// in every picture of the joined video one can read how much of which clip is seen.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-test-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
process.env.NOSTALGIA_DATA_DIR = path.join(dir, 'data');
const { blankScene, cleanScene, planOf } = await import('../public/composite/plan.js');
const { onwardFrom } = await import('../public/composite/onward.js');
const { softly } = await import('../src/animate/soft.js');
const { drawnKey } = await import('../src/composite/film.js');
const { EXACT, joinFilm, probe } = await import('../src/film.js');
const { mediaDir } = await import('../src/shot-files.js');
const { putUnder } = await import('../src/composite/sound.js');
const { FFMPEG } = await import('../src/video.js');

const at = (name) => path.join(dir, name);
// A clip that is grey, and a little lighter in every second picture that a film of the video AI would have. sound: seconds of it, which are never quite as many as those of the pictures.
const clip = (name, grey, { seconds = 2, fps = 24, sound = seconds } = {}) => { execFileSync(FFMPEG(), ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=0x${grey.toString(16).repeat(3)}:s=108x192:r=${fps}:d=${seconds}`, '-f', 'lavfi', '-i', `anoisesrc=color=pink:a=0.1:d=${sound}`, '-c:v', 'libx264', '-preset', 'ultrafast', '-qp', '0', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-c:a', 'pcm_s16le', at(name)]); return at(name); };
// How light every picture of a video is, from 0 to 255.
const lightOf = (file) => [...execFileSync(FFMPEG(), ['-v', 'error', '-i', file, '-vf', 'scale=1:1:flags=area,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1e8 })];
const near = (a, b, by, why) => assert.ok(Math.abs(a - b) <= by, `${why ?? ''} ${a} instead of ${b}`);
const join = async (shots, fps = 24) => { const target = at('film.mp4'); await joinFilm({ shots, captions: false, fades: false, fps, workDir: at('join'), target }); const { seconds } = await probe(target); return { light: lightOf(target), seconds }; };

for (const [fps, name] of [[24, 'as many pictures a second as its clips'], [48, 'twice as many']]) test(`A film goes over into the other version of the same moments, in a video with ${name}`, async () => {
  // Its sound is a little longer than its pictures, so its last picture is held for one more.
  const [film, other, next] = [clip('film-a.mkv', 60, { sound: 2.03 }), clip('other-a.mkv', 180, { sound: 2.03 }), clip('next.mkv', 180)];
  const shot = (file, over) => ({ clip: file, seconds: 2, narration: '', ...(over && { over }) });
  const plain = await join([shot(film), shot(next)], fps);
  const { light, seconds } = await join([shot(film, [{ file: other, from: 1.2, lasts: 0.8, comes: true }]), shot(next)], fps);
  assert.deepEqual([light.length, seconds], [plain.light.length, plain.seconds], 'nothing gets longer or shorter');
  const joint = plain.light.findIndex((v) => v > 120);
  const [low, high] = [plain.light[2], plain.light.at(-2)];
  assert.ok(high - low > 100, 'without it everything changes at once');
  near(light[Math.round(1.1 * fps)], low, 1, 'before it begins');
  // To the picture: 1.2 seconds are the 29th of 24, and that is where it begins. Rounded down it would come one picture too early, and with it everything that moves.
  near(light[Math.round((29 / 24 + (0.8 - 3 / fps) / 2) * fps)], (low + high) / 2, 0.035 * (high - low), 'half of it');
  for (const i of [joint - 2, joint - 1, joint, joint + 3]) near(light[i], high, 1, `picture ${i}, where the two meet at ${joint}`);
  const steps = light.slice(1).map((v, i) => Math.abs(v - light[i]));
  assert.ok(Math.max(...steps) < 2.6 * ((high - low) / (0.8 * fps)), `never at once: ${Math.max(...steps)}`);
});

test('A film comes out of the other version of the same moments', async () => {
  const [before, film, other] = [clip('before.mkv', 180), clip('film-b.mkv', 60), clip('other-b.mkv', 180)];
  const { light } = await join([{ clip: before, seconds: 2, narration: '' }, { clip: film, seconds: 2, narration: '', over: [{ file: other, from: 0, lasts: 0.8 }] }]);
  assert.equal(light.length, 96);
  const [low, high] = [light.at(-2), light[2]];
  for (const i of [46, 47, 48]) near(light[i], high, 1, `picture ${i}`);
  near(light[48 + 10], (low + high) / 2, 0.08 * (high - low), 'half of it');
  near(light[48 + 20], low, 1, 'and then it is gone');
  assert.ok(Math.max(...light.slice(1).map((v, i) => Math.abs(v - light[i]))) < 2.6 * ((high - low) / 19));
});

test('The last picture of a clip melts away over the next one, and is not shown twice', async () => {
  const [before, after] = [clip('old.mkv', 180, { sound: 2.05 }), clip('new.mkv', 60)];
  const { light } = await join([{ clip: before, seconds: 2, narration: '' }, { clip: after, seconds: 2, narration: '', over: [{ last: before, lasts: 0.25 }] }], 48);
  const joint = light.findIndex((v) => v < light[2] - 2);
  const [low, high] = [light.at(-2), light[2]];
  const way = light.slice(joint - 1, joint + 13).map((v) => (v - low) / (high - low));
  near(way[0], 1, 0.02, 'right before');
  way.slice(1, 12).forEach((v, i) => near(v, 1 - (i + 1) / 12, 0.03, `picture ${i + 1}`));
  near(way[13], 0, 0.02, 'after a quarter of a second');
});

test('Every picture that was drawn of a scene comes into the video, and none is held until the next scene begins', async () => {
  // 4.7 seconds are 112.8 pictures, so 113 are drawn. Each of them is a good deal lighter or darker than the one before.
  const drawn = (name, seconds) => { execFileSync(FFMPEG(), ['-y', '-v', 'error', '-f', 'lavfi', '-i', `nullsrc=s=108x192:r=24:d=${(Math.round(seconds * 24) + 0.5) / 24},geq=lum='40+20*mod(N,8)':cb=128:cr=128`, '-frames:v', String(Math.round(seconds * 24)), '-c:v', 'libx264', '-qp', '0', '-pix_fmt', 'yuv420p', at(name)]); return at(name); };
  const clips = [];
  for (const [i, seconds] of [4.7, 4.6].entries()) {
    const sound = at(`sound-${i}.wav`);
    execFileSync(FFMPEG(), ['-y', '-v', 'error', '-f', 'lavfi', '-i', `anoisesrc=color=pink:a=0.1:d=${seconds}`, '-ar', '48000', '-ac', '2', sound]);
    clips.push(await putUnder(drawn(`plain-${i}.mp4`, seconds), sound, at(`heard-${i}.mp4`)));
    assert.equal(lightOf(clips[i]).length, Math.round(seconds * 24), `${seconds} seconds`);
  }
  const target = at('all.mp4');
  const { starts } = await joinFilm({ shots: [113, 110].map((frames, i) => ({ clip: clips[i], seconds: 5, narration: '', frames })), captions: false, fades: false, fps: 24, soundtrack: at('sound-0.wav'), workDir: at('join'), target });
  const light = lightOf(target);
  assert.deepEqual([light.length, starts], [223, [0, 4.71]]);
  assert.deepEqual(light.flatMap((v, i) => (i && i !== 113 && Math.abs(v - light[i - 1]) < 10 ? [i] : [])), [], 'none of them is there twice');
  assert.deepEqual([light[112], light[113]].map((v) => Math.round((v - light[0]) / 23)), [0, 0], 'the last one of the first scene, and then the first one of the second');
});

test('Colours stay as they are, also where one clip is in the older system of colours and the other in the newer one', async () => {
  const red = (name, matrix) => { execFileSync(FFMPEG(), ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=0xB43C1E:s=108x192:r=24:d=2,format=gbrp', '-vf', `scale=out_color_matrix=${matrix}:out_range=tv,format=yuv420p`, '-c:v', 'libx264', '-qp', '0', '-color_range', 'tv', '-colorspace', matrix === 'bt709' ? 'bt709' : 'bt470bg', at(name)]); return at(name); };
  const [film, other] = [red('film-c.mp4', 'bt709'), red('other-c.mp4', 'bt601')];
  const shot = (file, over) => ({ clip: file, seconds: 2, narration: '', over });
  for (const [name, shots] of [
    ['a film that goes over into its drawing', [shot(film, [{ file: other, from: 1.2, lasts: 0.8, comes: true }]), shot(other)]],
    ['a film that comes out of its drawing', [shot(other), shot(film, [{ file: other, from: 0, lasts: 0.8 }])]],
    ['a last picture that melts away', [shot(film), shot(other, [{ last: film, lasts: 0.25 }])]],
  ]) {
    const target = at('red.mp4');
    await joinFilm({ shots, captions: false, fades: false, fps: 24, workDir: at('join'), target });
    // One point out of the middle. FFmpeg mixes the two systems up itself when it makes a whole picture as small as one point at once.
    const raw = execFileSync(FFMPEG(), ['-v', 'error', '-i', target, '-vf', 'crop=2:2,format=gbrp,scale=1:1,format=rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 1e8 });
    assert.equal(raw.length, 3 * 96, name);
    for (let i = 0; i < raw.length / 3; i += 1) [180, 60, 30].forEach((should, c) => near(raw[3 * i + c], should, 3, `${name}, picture ${i}, ${['red', 'green', 'blue'][c]}`));
  }
});

test('A finished film is as light as the scenes that somebody said yes to', async () => {
  // Plain squares in the colours of an evening, as the page sends them: most are dark.
  const [across, down, size] = [9, 16, 12];
  const some = (n) => (n * 7919) % 97;
  const colours = Array.from({ length: across * down }, (_, i) => [0, 1, 2].map((c) => Math.round((some(3 * i + c) / 96) * (i % 4 ? 70 : 225)) + 8));
  const raw = Buffer.alloc(3 * across * down * size * size);
  for (let y = 0; y < down * size; y += 1) for (let x = 0; x < across * size; x += 1) colours[Math.floor(y / size) * across + Math.floor(x / size)].forEach((v, c) => { raw[3 * (y * across * size + x) + c] = v; });
  fs.writeFileSync(at('squares.rgb'), raw);
  const whole = `${across * size}x${down * size}`;
  execFileSync(FFMPEG(), ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', whole, '-i', at('squares.rgb'), '-q:v', '1', '-pix_fmt', 'yuvj444p', at('squares.jpg')]);
  execFileSync(FFMPEG(), ['-y', '-v', 'error', '-framerate', '24', '-loop', '1', '-t', '1', '-c:v', 'mjpeg', '-i', at('squares.jpg'), '-c:v', 'libx264', '-crf', '8', '-pix_fmt', 'yuv420p', '-r', '24', at('squares.mp4')]);
  await joinFilm({ shots: [{ clip: at('squares.mp4'), seconds: 1, narration: '' }], captions: false, fades: false, fps: 24, workDir: at('join'), target: at('light.mp4') });
  // The middle of every square, in green, blue and red, read in the same way from what the page has sent and from the film.
  const seenIn = (file, width, height) => {
    const planes = execFileSync(FFMPEG(), ['-v', 'error', '-i', at(file), '-frames:v', '1', '-vf', `scale=${EXACT},format=gbrp`, '-f', 'rawvideo', '-'], { maxBuffer: 1e8 });
    assert.equal(planes.length, 3 * width * height);
    return colours.map((_, i) => [2, 0, 1].map((plane) => planes[plane * width * height + Math.floor((Math.floor(i / across) + 0.5) * (height / down)) * width + Math.floor(((i % across) + 0.5) * (width / across))]));
  };
  const [sent, shown] = [seenIn('squares.jpg', across * size, down * size), seenIn('light.mp4', ...(({ width, height }) => [width, height])(await probe(at('light.mp4'))))];
  const off = [0, 1, 2].map((c) => shown.reduce((n, v, i) => n + v[c] - sent[i][c], 0) / colours.length);
  off.forEach((v, c) => assert.ok(Math.abs(v) < 0.8, `${['red', 'green', 'blue'][c]} is ${v.toFixed(2)} of 255 off on average`));
});

// ---------- Which of them ----------
// Three scenes of one movement: somebody stands there and looks.
const place = { id: 'hill', name: 'A hill', kind: 'picture', original: [{ file: 'hill.png' }], width: 1080, height: 1920, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, from: { id: 'p-hill', name: 'A hill', type: 'place' } };
const kit = { hill: place, field: { ...place, id: 'field', name: 'A field' } };
function film() {
  const long = (scene) => cleanScene({ ...scene, seconds: Math.ceil(planOf({ kit }, scene).you.seconds * 10) / 10 });
  const scenes = [long(cleanScene({ ...blankScene(), background: { asset: 'hill' }, camera: { kind: 'you' }, you: { start: { side: 0, far: 0, turn: 0 }, does: [{ id: 'a', what: 'wait', seconds: 2 }] } }))];
  for (const does of ['b', 'c'].map((id) => [{ id, what: 'wait', seconds: 3 }])) { const on = onwardFrom({ kit }, scenes.at(-1)); scenes.push(long(cleanScene({ ...on, seconds: 60, you: { ...on.you, does } }))); }
  return { id: 'some-film', kit, options: { kind: 'own' }, scenes: scenes.map((composite, i) => ({ id: `s${i + 1}`, composite })), media: {} };
}
// A picture full of lines. x: so many points further to the side. light: so much lighter.
function still(project, name, { x = 0, light = 0 } = {}) {
  const file = path.join(mediaDir(project.id), name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  execFileSync(FFMPEG(), ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=400x640:r=12:d=0.05', '-vf', `crop=360:640:${20 - x}:0,lutyuv=y=val+${light},loop=loop=11:size=1,setpts=N/12/TB`, '-r', '12', '-c:v', 'libx264', '-qp', '4', '-pix_fmt', 'yuv420p', file]);
  return name;
}
const base = (file) => path.basename(file);
const short = (over) => over.map((all) => all.map(({ file, last, from, lasts, comes }) => (last ? `melts out of ${base(last)} in ${lasts}` : `${comes ? 'into' : 'out of'} ${base(file)} from ${Math.round(from * 100) / 100} for ${lasts}`)));

test('It is only done where it helps: where a film of the video AI meets a drawn scene, and where the pictures of two drawn ones differ', async () => {
  const p = film();
  const [one, two, three] = p.scenes;
  assert.ok(p.scenes.every((s) => s.composite.seconds > 1.6), p.scenes.map((s) => s.composite.seconds).join(' '));
  const drawn = p.scenes.map((s, i) => ({ file: still(p, `drawn-${i + 1}.mp4`), drawn: drawnKey(p, s) }));
  const filmed = p.scenes.map((s, i) => ({ file: `film-${i + 1}.mp4`, raw: `raw-${i + 1}.mp4`, along: { of: drawnKey(p, s), from: i ? `film-${i}.mp4` : null, after: i ? `raw-${i}.mp4` : null } }));
  p.scenes.forEach((s, i) => { p.media[s.id] = { pictures: [], clips: [drawn[i], filmed[i]], clip: filmed[i].file }; });
  const over = async (...clips) => short(await softly(p, clips));

  assert.deepEqual(await over(...drawn), [[], [], []], 'the app has drawn all of them');
  assert.deepEqual(await over(...filmed), [[], [], []], 'each film goes on from the one before it');
  assert.deepEqual(await over(filmed[0], { ...filmed[1], file: 'film-2-other-sound.mp4' }, filmed[2]), [[], [], []], 'the same film with another sound under it');
  const ends = (scene) => Math.round((scene.composite.seconds - 0.8) * 100) / 100;
  assert.deepEqual(await over(drawn[0], filmed[1], drawn[2]), [[], ['out of drawn-2.mp4 from 0 for 0.8', `into drawn-2.mp4 from ${ends(two)} for 0.8`], []]);
  assert.deepEqual(await over(filmed[0], drawn[1], filmed[2]), [[`into drawn-1.mp4 from ${ends(one)} for 0.8`], [], ['out of drawn-3.mp4 from 0 for 0.8']]);
  const again = { ...filmed[0], file: 'film-1-again.mp4', raw: 'raw-1-again.mp4' };
  assert.deepEqual(await over(again, filmed[1], filmed[2]), [[`into drawn-1.mp4 from ${ends(one)} for 0.8`], ['out of drawn-2.mp4 from 0 for 0.8'], []], 'scene 1 was filmed once more after scene 2');

  // An older version of the app has drawn the first scene: its grass stands elsewhere, or the light is another one. What is somewhere else altogether stays a cut.
  const old = (name, how) => ({ file: still(p, name, how), drawn: drawn[0].drawn });
  assert.deepEqual(await over(old('grass.mp4', { x: 2 }), drawn[1], drawn[2]), [[], ['melts out of grass.mp4 in 0.25'], []]);
  assert.deepEqual(await over(old('light.mp4', { light: 5 }), drawn[1], drawn[2]), [[], ['melts out of light.mp4 in 0.25'], []]);

  // The drawing of a film is not there any more.
  fs.rmSync(path.join(mediaDir(p.id), drawn[0].file));
  still(p, filmed[0].file, { light: 6 });
  assert.deepEqual(await over(filmed[0], drawn[1], drawn[2]), [[], ['melts out of film-1.mp4 in 0.25'], []]);

  // A cut that somebody wants: at another place, or from another spot.
  three.composite.background.asset = 'field';
  two.composite.you.start.far += 1;
  assert.deepEqual(await over(filmed[0], drawn[1], filmed[2]), [[], [], []]);
});
