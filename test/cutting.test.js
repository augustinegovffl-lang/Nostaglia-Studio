// How a directed video is cut: how long scenes stay, how they give way to each other, which words are seen when and where, even colours
// and even sound. The film at the end is really cut by FFmpeg, from clips that FFmpeg paints.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { sandbox } from './helpers.js';
import { fakeTools } from './fake-ai.js';

const dir = sandbox();
fakeTools(dir, '{}');
const { cutOf, SHORTEST, spreadWords, wordsOnScreen } = await import('../src/production/editor.js');
const { DIRECTIONS } = await import('../src/production/direction.js');
const { cutFilm, evenWhites, heightFor, moveOf, whiteOf } = await import('../src/cutting.js');
const { joinFilm, loudnessOf, probe } = await import('../src/film.js');
const { filmProblems, loudnessDuring, measure } = await import('../src/checks.js');
const { decode, RATE } = await import('../src/mix.js');
const rules = (mode) => DIRECTIONS[mode].edit;
const near = (a, b, by, why) => assert.ok(Math.abs(a - b) <= by, `${why ?? ''} ${a} is not ${b}`);

// ---------- When ----------
const line = (spoken, more = {}) => ({ clip: 5, spoken, place: 'the hill', ...more });

test('every kind of video is cut by its own rules', () => {
  const same = [line(2.4), line(2.4), line(2.4, { place: 'the harbour' }), line(2.4, { place: 'the harbour' })];
  const [cartoon, cinematic, pov] = ['cartoon', 'cinematic', 'pov'].map((m) => cutOf(same, rules(m), { quick: m === 'cartoon' }));
  const all = (cuts) => cuts.reduce((n, c) => n + c.seconds, 0);
  assert.ok(all(cartoon) < all(pov) * 0.75, 'a cartoon is much quicker');
  assert.ok(all(cinematic) >= all(pov), 'a small film takes the most time');
  assert.deepEqual([cartoon, cinematic, pov].map((c) => c[2].into), ['cut', 'melt', 'blink']);
  // A quick video is over as soon as its line is, a calm one lets the scene go on for a moment.
  near(cartoon[0].seconds, 0.05 + 2.4 + 0.1, 0.05);
  near(cinematic[0].seconds, 0.45 + 2.4 + 0.55 + 1.6, 0.05);
  // The last picture stays, and the last line gets a breath before it.
  for (const cuts of [cartoon, cinematic, pov]) {
    const last = cuts.at(-1);
    assert.ok(last.voiceAt > cuts[0].voiceAt + 0.2);
    assert.ok(last.seconds - last.voiceAt - 2.4 >= 1);
  }
});

test('no line is ever cut off, and no scene is too short to be seen', () => {
  for (const mode of Object.keys(DIRECTIONS)) for (const quick of [true, false]) for (const nudge of [-3, 0, 3]) {
    const shots = [0.3, 2, 4.9, 7.5, 0, 1].map((spoken, i) => line(spoken, { nudge, stands: 1, rest: i / 5, clip: 2 + i / 2 }));
    let at = 0;
    for (const [i, c] of cutOf(shots, rules(mode), { quick }).entries()) {
      near(c.start, at, 0.002);
      at += c.seconds;
      assert.ok(c.seconds >= SHORTEST - 0.001);
      if (shots[i].spoken) assert.ok(c.voiceAt + shots[i].spoken <= c.seconds + 0.001, `${mode}: line ${i + 1}`);
      assert.ok(c.from + c.seconds - c.held <= shots[i].clip + 0.05, 'nothing is played that the clip does not have');
    }
  }
});

test('what somebody wants longer gets longer, and the voice\'s own pause is kept', () => {
  const [usual, longer, shorter] = [0, 1, -1].map((nudge) => cutOf([line(2, { nudge }), line(2)], rules('cartoon'), { quick: true })[0]);
  near(longer.seconds - usual.seconds, 0.4, 0.05);
  assert.ok(shorter.seconds < usual.seconds);
  assert.deepEqual([usual.why, longer.why], ['line', 'you']);
  const [paused] = cutOf([line(2, { rest: 0.8 }), line(2)], rules('cartoon'), { quick: true });
  near(paused.seconds, 0.05 + 2 + 0.75, 0.05, 'the pause between two lines is the one of the voice');
});

test('a clip that stands for a moment starts later, but only when there is time', () => {
  const of = (spoken, stands) => cutOf([line(spoken, { stands }), line(2)], rules('cartoon'), { quick: true })[0];
  near(of(2, 0.4).from, 0.4, 0.001);
  near(of(2, 3).from, 0.6, 0.001);
  assert.equal(of(4.9, 0.4).from, 0);
  assert.ok(of(6, 0).held > 0.9, 'a line that is longer than the clip');
});

test('soft changes only come with a new place, and never two in a row', () => {
  const into = (places) => cutOf(places.map((place) => line(2, { place })), rules('cinematic')).map((c) => c.into);
  assert.deepEqual(into(['a', 'a', 'b', 'c', 'd', 'd']), ['cut', 'cut', 'melt', 'cut', 'melt', 'cut']);
  assert.deepEqual(into([undefined, 'a', undefined]), ['cut', 'cut', 'cut']);
});

// ---------- Words ----------
test('words are shown when they are said, and never torn apart', () => {
  const text = 'Nobody opens, because the bell is broken and has been since March.';
  const words = spreadWords(text, 0.5, 4.5);
  const lines = wordsOnScreen(words, 'line', 6);
  assert.deepEqual(lines.map((l) => l.text), ['Nobody opens,', 'because the bell is broken', 'and has been since March.']);
  assert.equal(lines.map((l) => l.text).join(' '), text);
  lines.forEach((l, i) => {
    near(l.start, words.find((w) => l.text.startsWith(w.text)).start, 0.1);
    if (i) assert.ok(l.start >= lines[i - 1].end - 0.001);
  });
  assert.ok(lines.at(-1).end < 6, 'they go away when the voice has been quiet for a while');
  const beats = wordsOnScreen(words, 'beat', 6);
  assert.ok(beats.every((b) => b.text.split(' ').length <= 2));
  assert.equal(beats.map((b) => b.text).join(' '), text);
  for (const list of [lines, beats]) list.forEach((b, i) => {
    near((b.start * 24) % 1, 0, 0.001, 'starts with a picture');
    if (i) assert.ok(b.start >= list[i - 1].end, 'two never stand on top of each other');
  });
  assert.deepEqual(wordsOnScreen([], 'line', 3), []);
  // A pause in the middle of a line empties the screen.
  const [first] = wordsOnScreen([{ text: 'And', start: 0, end: 0.2 }, { text: 'then.', start: 0.25, end: 0.6 }, { text: 'Nothing.', start: 3, end: 3.5 }], 'line', 5);
  assert.ok(first.end < 1.5);
});

test('words leave faces alone', () => {
  const face = (y, x = 0.4) => ({ x, y, w: 0.2, h: 0.12 });
  assert.equal(heightFor([], 'line'), 0.7);
  assert.equal(heightFor([face(0.3)], 'line'), 0.7);
  assert.equal(heightFor([face(0.58)], 'line'), 0.78);
  assert.equal(heightFor([face(0.68)], 'beat'), 0.24);
  assert.equal(heightFor([face(0.2)], 'line', { higher: true }), 0.32);
  assert.equal(heightFor([face(0.66, 0.9)], 'line'), 0.7); // at the edge, next to the words
});

// ---------- Colours and movement ----------
test('white is the same in all scenes of one place, and nothing changes much', () => {
  const picture = (u, v, grey = 0.5) => { const size = 1000; const p = new Uint8Array(3 * size); for (let i = 0; i < size; i += 1) { p[i] = 120; [p[size + i], p[2 * size + i]] = i < size * grey ? [u, v] : [60, 200]; } return whiteOf(p, size); };
  assert.deepEqual(picture(128, 128), { u: 128, v: 128 });
  assert.equal(picture(128, 128, 0.02), null); // a sunset has no white
  const tints = evenWhites([picture(128, 128), picture(120, 136), picture(128, 129), picture(120, 136), null], ['a', 'a', 'a', 'b', 'a']);
  assert.deepEqual([tints[0], tints[3], tints[4]], [null, null, null]);
  assert.ok(tints[1].u >= 3 && tints[1].u <= 5 && tints[1].v < 0);
});

test('the camera moves the way the storyboard says', () => {
  assert.match(moveOf('push in', 96), /W\/\(1\+0\.12/);
  assert.match(moveOf('pull back', 96), /W\/\(1\.1200-/);
  assert.notEqual(moveOf('pan left', 96), moveOf('pan right', 96));
  assert.match(moveOf('still', 96), /W\/\(1\+0\.03/); // never quite still
  assert.match(moveOf('push in', 96, { focus: { x: 0.3, y: 0.2 } }), /x0='\(W-W\/[^']+\*0\.300':y0='\(H-H\/[^']+\*0\.200'/);
  // As far in the same time, however many pictures there are for it.
  assert.equal(moveOf('push in', 192, { fps: 48 }).match(/1\+0\.\d+/)[0], moveOf('push in', 96).match(/1\+0\.\d+/)[0]);
});

// ---------- A real film ----------
const ff = (...args) => { const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args]); assert.equal(r.status, 0, String(r.stderr)); };
const at = (name) => path.join(dir, name);
const lightAt = (file, second, box = '') => {
  const p = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(second), '-i', file, '-frames:v', '1', '-vf', `${box}scale=1:1:flags=area,format=gray`, '-f', 'rawvideo', '-']);
  return p[0];
};
// The brightest point, which is white where there are words.
const brightest = (file, second, box) => Math.max(...execFileSync('ffmpeg', ['-v', 'error', '-ss', String(second), '-i', file, '-frames:v', '1', '-vf', `${box}scale=iw/2:-2:flags=area,format=gray`, '-f', 'rawvideo', '-']));
// Clips that move, each with its own colour and a quiet hum, and lines that are as loud as a voice.
const clip = (name, colour, seconds, volume) => ff('-f', 'lavfi', '-i', `color=${colour}:s=448x832:r=24:d=${seconds}`, '-f', 'lavfi', '-i', `testsrc2=s=200x200:r=24:d=${seconds}`, '-f', 'lavfi', '-i', `anoisesrc=color=pink:a=${volume}:d=${seconds}`,
  '-filter_complex', '[0:v][1:v]overlay=x=100+60*sin(t*3):y=200[v]', '-map', '[v]', '-map', '2:a', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', at(name));
const voice = (name, seconds) => ff('-f', 'lavfi', '-i', `sine=frequency=220:d=${seconds}`, '-af', 'tremolo=f=4:d=0.8,volume=0dB', '-ar', '44100', '-ac', '1', at(name));

test('one film: words, soft changes, a held picture and even sound', { timeout: 240000 }, async () => {
  clip('a.mp4', '0x607080', 4, 0.3);
  clip('b.mp4', '0x607080', 2, 0.01);
  clip('c.mp4', '0xb0a070', 4, 0.05);
  ff('-i', at('a.mp4'), '-frames:v', '1', at('still.png'));
  voice('one.wav', 2);
  voice('two.wav', 2.6);
  const said = (text, spoken) => ({ text, spoken, words: spreadWords(text, 0.05, spoken - 0.05) });
  const target = at('film.mp4');
  const steps = [];
  const made = await cutFilm({
    edit: rules('cinematic'), workDir: at('cut'), target, onStep: (i) => steps.push(i),
    shots: [
      { file: at('a.mp4'), voice: at('one.wav'), ...said('He waits.', 2), place: 'hill' },
      { file: at('b.mp4'), voice: at('two.wav'), ...said('And waits, the whole night long.', 2.6), place: 'hill' },
      { file: at('still.png'), still: true, seconds: 2, text: '', place: 'hill', camera: 'pan left' },
      { file: at('c.mp4'), voice: at('one.wav'), ...said('Then it rings.', 2), place: 'house', show: 'off' },
    ],
  });
  assert.deepEqual(made.warnings, []);
  assert.deepEqual(steps, [0, 1, 2, 3, 4]);
  assert.deepEqual(made.cuts.map((c) => c.into), ['cut', 'cut', 'cut', 'melt']);
  assert.ok(made.cuts[1].held > 1);
  assert.ok(!fs.existsSync(at('cut')));
  const seen = await measure(target, { cuts: made.starts.slice(1) });
  assert.deepEqual([seen.width, seen.height], [1080, 1920]);
  near(seen.seconds, made.seconds, 0.1);
  near(seen.sound.loudness, -14, 1.2, 'as loud as other videos');
  assert.ok(seen.sound.peak < -0.3);
  assert.deepEqual(seen.frozen, [], 'a picture whose clip is over still moves');
  assert.deepEqual(filmProblems(seen, { speaks: false, seconds: made.seconds }).map((p) => p.what), []);
  // The first picture is not black, because it is also the cover. The last one goes into black.
  assert.ok(lightAt(target, 0) > 60);
  assert.ok(lightAt(target, seen.seconds - 0.05) < 30);
  // The words are there while they are said, low in the picture, and not in the scene whose words were switched off.
  const low = 'crop=800:200:140:1244,';
  const words = made.cuts[0].voiceAt + 1;
  assert.ok(brightest(target, words, low) > 215 && brightest(target, 0.1, low) < 160);
  assert.ok(brightest(target, made.starts[3] + 1.8, low) < 215);
  // One place melts into the next: half way through, the colour is between both.
  const [before, half, after] = [made.starts[3] - 0.1, made.starts[3] + 0.25, made.starts[3] + 0.7].map((t) => lightAt(target, t, 'crop=200:200:800:1600,'));
  assert.ok(half > before + 5 && half < after - 5, `${before} ${half} ${after}`);
  // What is heard of a clip before its line begins stays far below the voice.
  const early = at('early.wav');
  ff('-ss', String(made.starts[3] + 0.3), '-t', '0.5', '-i', target, '-vn', early);
  assert.ok(made.cuts[3].voiceAt > 0.8 && await loudnessOf(early) < -24);
});

// FFmpeg writes a very small number as 1.73611e-05. Read as 1.7, a film that stands still seems to move whenever a single dot of it becomes a little lighter.
test('a film that stands still is noticed, also when one dot in it flickers', async () => {
  const [w, h, many] = [180, 320, 72];
  const pictures = Buffer.alloc(((w * h * 3) / 2) * many, 128);
  for (let i = 0; i < many; i += 1) { const from = i * ((w * h * 3) / 2); pictures.fill(90, from, from + w * h); if (i % 8 > 3) pictures[from + w * 100 + 60] = 91; }
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', `${w}x${h}`, '-r', '24', '-i', '-', '-c:v', 'libx264', '-qp', '0', at('dot.mp4')], { input: pictures });
  assert.deepEqual((await measure(at('dot.mp4'))).frozen, [{ from: 0, to: 3 }]);
});

// Cut out by whole pixels, a slow move is one pixel now and two then, and that looks as if the film was stuttering.
// One soft light, whose middle can be found to a fraction of a pixel, and how far it goes from each picture to the next, to the right and
// down. rate: how many pictures a second come out of the filters.
const light = () => { if (!fs.existsSync(at('light.png'))) ff('-f', 'lavfi', '-i', "nullsrc=s=1080x1920,format=gray,geq=lum='16+200*exp(-((X-400)*(X-400)+(Y-900)*(Y-900))/1800)'", '-frames:v', '1', at('light.png')); return at('light.png'); };
function stepsIn(file, filters, rate, many) {
  const [wide, high] = [400, 300];
  const seen = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `${filters},trim=end_frame=${many},crop=${wide}:${high}:200:750,format=gray`, '-r', String(rate), '-f', 'rawvideo', '-'], { maxBuffer: 1e8 });
  assert.equal(seen.length, wide * high * many);
  const middles = Array.from({ length: many }, (_, n) => {
    let [x, y, all] = [0, 0, 0];
    for (let i = 0; i < wide * high; i += 1) { const v = Math.max(0, seen[n * wide * high + i] - 30); x += v * (i % wide); y += v * Math.floor(i / wide); all += v; }
    return [x / all, y / all];
  });
  return [0, 1].map((k) => middles.slice(1).map((m, i) => m[k] - middles[i][k]));
}

test('the camera glides over a painted picture', { timeout: 240000 }, () => {
  const steps = stepsIn(light(), moveOf('pan right', 96, { fps: 48 }), 48, 40)[0].map((s) => -s);
  assert.ok(steps.every((s) => s > 0.2 && s < 1), `every picture is a little further: ${steps.map((s) => s.toFixed(2))}`);
  steps.slice(1).forEach((s, i) => assert.ok(Math.abs(s - steps[i]) < 0.06, `${steps[i]} and then ${s}`));
});

test('in all other videos, pictures and the hand of somebody who films glide too', { timeout: 240000 }, async () => {
  ff('-loop', '1', '-r', '24', '-i', light(), '-t', '1', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '8', '-pix_fmt', 'yuv420p', at('stands.mp4'));
  const target = at('others.mp4');
  await joinFilm({ shots: [{ clip: light(), still: true, seconds: 1 }, { clip: at('stands.mp4'), seconds: 1, finish: { sway: 'soft', kind: 'stand' } }], captions: false, fades: false, workDir: at('others'), target });
  const [closer] = stepsIn(target, 'null', 24, 23);
  const [, hand] = stepsIn(target, 'trim=start_frame=25,setpts=PTS-STARTPTS', 24, 20);
  assert.ok(closer.every((s) => s < -0.4) && Math.max(...hand.map(Math.abs)) > 0.3, 'both move');
  for (const steps of [closer, hand]) steps.slice(1).forEach((s, i) => assert.ok(Math.abs(s - steps[i]) < 0.3, `${steps.map((n) => n.toFixed(2))}`));
});

test('over a clip whose camera stood still, the edit makes the planned move', { timeout: 240000 }, async () => {
  ff('-loop', '1', '-r', '48', '-i', light(), '-t', '2', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '8', '-pix_fmt', 'yuv420p', at('stood.mp4'));
  const film = async (name, more) => {
    const target = at(`${name}.mp4`);
    await cutFilm({ edit: rules('cartoon'), captions: false, workDir: at(name), target, shots: [{ file: at('stood.mp4'), seconds: 2, text: '', camera: 'push in', ...more }] });
    return stepsIn(target, 'null', 48, 90)[0].map((s) => -s);
  };
  const far = (steps) => steps.reduce((n, s) => n + s, 0);
  assert.ok(Math.abs(far(await film('as-filmed', {}))) < 0.5, 'a clip from before that moved by itself is not moved twice');
  const steps = await film('travels', { travels: true });
  assert.ok(far(steps) > 6, `${far(steps)} pixels`); // the light is 140 of 540 pixels away from the middle, and comes 6 percent closer
  assert.ok(steps.every((s) => s > -0.02 && s < 0.4), `a little in every picture: ${steps.map((s) => s.toFixed(2))}`);
});

test('a film has as many pictures a second as its clips', { timeout: 240000 }, async () => {
  const film = async (name, ...files) => {
    const target = at(`${name}.mp4`);
    await cutFilm({ edit: rules('cartoon'), captions: false, workDir: at(name), target, shots: files.map((f) => ({ file: at(f), still: f.endsWith('.png'), seconds: 1, text: '', camera: 'push in' })) });
    return Math.round((await probe(target)).fps);
  };
  const short = (name, rate) => ff('-f', 'lavfi', '-i', `testsrc2=s=224x416:r=${rate}:d=1`, '-c:v', 'libx264', '-preset', 'ultrafast', at(name));
  short('usual.mp4', 24);
  short('twice.mp4', 48);
  ff('-i', at('usual.mp4'), '-frames:v', '1', at('painted.png'));
  assert.equal(await film('before', 'usual.mp4', 'painted.png'), 24, 'a video from before that stays as it was');
  assert.equal(await film('mixed', 'usual.mp4', 'twice.mp4'), 48);
  assert.equal(await film('all-painted', 'painted.png'), 48);
  // What is measured doesn't depend on it.
  ff('-i', at('twice.mp4'), '-vf', 'fps=24', '-c:v', 'libx264', '-preset', 'ultrafast', at('half.mp4'));
  const [much, same] = [await measure(at('twice.mp4')), await measure(at('half.mp4'))];
  near(much.moves / same.moves, 1, 0.1);
});

// Two sharp clicks in a wind that is hardly heard, as in the clips of the video model.
const clicking = () => {
  clip('wind.mp4', '0x607080', 3, 0.02);
  ff('-i', at('wind.mp4'), '-f', 'lavfi', '-i', 'aevalsrc=0.9*lt(abs(mod(t\\,1.5)-0.7)\\,0.0004):s=48000:d=3', '-filter_complex', '[0:a][1:a]amix=inputs=2:normalize=0[a]', '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'pcm_s16le', at('clicks.mkv'));
  fs.renameSync(at('clicks.mkv'), at('clicks.mp4'));
};

// The video model makes the sound of the clips, and made louder it crackles.
test('the sound of the clips is never made louder, only quieter', { timeout: 240000 }, async () => {
  const film = async (name) => {
    const target = at(`${name}-film.mp4`);
    const made = await cutFilm({ edit: rules('pov'), workDir: at('cut'), target, shots: [{ file: at(`${name}.mp4`), text: 'It rained.', place: 'a' }, { file: at(`${name}.mp4`), text: '', place: 'b' }] });
    assert.deepEqual(made.cuts.map((c) => c.into), ['cut', 'blink']);
    const seen = await measure(target, { cuts: made.starts.slice(1) });
    assert.deepEqual(filmProblems(seen, { speaks: false, alone: true }).map((p) => p.what), []);
    return { target, made, own: await loudnessOf(at(`${name}.mp4`)), ...seen.sound };
  };
  clip('wind.mp4', '0x607080', 3, 0.02);
  const { target, made, own, loudness } = await film('wind');
  assert.ok(own < -30);
  near(loudness, own, 1.5);
  assert.match(made.warnings.join(), /^This video is quiet\./);
  assert.ok(lightAt(target, made.starts[1]) < lightAt(target, made.starts[1] + 0.4) - 20, 'the eyes close for a moment');

  clip('storm.mp4', '0x607080', 3, 0.6);
  const storm = await film('storm');
  assert.ok(storm.own > -20);
  near(storm.loudness, -25, 2);
  assert.deepEqual(storm.made.warnings, []);

  clicking();
  assert.ok((await measure(at('clicks.mp4'))).sound.peak > -3);
  assert.ok((await film('clicks')).peak < -10);
});

// Scenes of the scene editor and of own files are joined in another way than planned stories. The voice there was 3 to 7 dB quieter than in other videos.
test('somebody who talks in a scene is as loud as in other videos, and only a narrator who whispers stays quiet', { timeout: 240000 }, async () => {
  clip('breeze.mp4', '0x607080', 2, 0.1);
  ff('-f', 'lavfi', '-i', 'sine=frequency=220:d=1.2', '-af', 'tremolo=f=4:d=0.8,volume=-6dB', '-ar', '44100', '-ac', '1', at('says.wav'));
  const film = async (whispers) => {
    const target = at('talks.mp4');
    const voices = [{ file: at('says.wav'), seconds: 1.2 }, null];
    await joinFilm({ shots: [0, 1].map(() => ({ clip: at('breeze.mp4'), seconds: 2, narration: '' })), narrator: { voices, place: () => ({ at: [0.4, null], last: 2 }), whispers }, captions: false, fades: false, workDir: at('join'), target });
    return measure(target, { cuts: [2] });
  };
  const loud = await film(false);
  near(loud.sound.loudness, -14, 1.5);
  assert.ok(loud.sound.peak < 0);
  assert.deepEqual(filmProblems(loud, { speaks: false }).map((p) => p.what).filter((w) => w === 'loud'), []);
  assert.ok((await film(true)).sound.loudness < loud.sound.loudness - 5);
});

// A few words, and long stretches in which only the wind is heard. All of it together is quieter than other videos, and that is how it should be.
test('in a long quiet film the words are as loud as in other videos, and the wind around them doesn\'t count', { timeout: 240000 }, async () => {
  clip('field.mp4', '0x607080', 12, 0.1);
  ff('-f', 'lavfi', '-i', 'anoisesrc=color=pink:a=0.1:d=24', '-ar', '48000', '-ac', '2', at('wind.wav'));
  ff('-f', 'lavfi', '-i', 'sine=frequency=220:d=1.2', '-af', 'tremolo=f=4:d=0.8,volume=-6dB', '-ar', '44100', '-ac', '1', at('says.wav'));
  const target = at('quiet.mp4');
  const voices = [0, 1].map(() => ({ file: at('says.wav'), seconds: 1.2 }));
  const { spoken } = await joinFilm({ shots: voices.map(() => ({ clip: at('field.mp4'), seconds: 12, narration: '' })), narrator: { voices, place: () => ({ at: [3, 17], last: 12 }) }, captions: false, fades: false, soundtrack: at('wind.wav'), workDir: at('join'), target });
  assert.deepEqual(spoken, [[3, 4.2], [17, 18.2]]);
  const seen = await measure(target, { cuts: [12] });
  assert.ok(seen.sound.loudness < -17, `${seen.sound.loudness}`);
  const loud = (sound) => filmProblems({ ...seen, sound: { ...seen.sound, ...sound } }, { speaks: false }).filter((p) => p.what === 'loud');
  assert.equal(loud({}).length, 1, 'when nobody knows when something is said, only the whole of it can be judged');
  const words = await loudnessDuring(target, spoken);
  near(words, -14, 1.5);
  assert.deepEqual(loud({ words }), []);
  assert.deepEqual(loud({ words: -20 }), [{ what: 'loud', is: -20, should: -14, words: true }]);
  assert.deepEqual(loud({ words, loudness: -9 }), [{ what: 'loud', is: -9, should: -14 }], 'an engine that is louder than any video is still found');
  assert.ok(await loudnessDuring(target, [[7, 11]]) < -22, 'the wind alone');
  assert.equal(await loudnessDuring(target, [[60, 70]]), null);
});

test('a quiet voice gets louder at the end, and the sound of the clip under it does not', { timeout: 240000 }, async () => {
  clicking();
  ff('-f', 'lavfi', '-i', 'sine=frequency=220:d=1.2', '-af', 'tremolo=f=4:d=0.8,volume=-14dB', '-ar', '44100', '-ac', '1', at('soft.wav'));
  const target = at('soft-film.mp4');
  const { cuts } = await cutFilm({ edit: rules('pov'), workDir: at('cut'), target, captions: false, shots: [{ file: at('clicks.mp4'), text: '', place: 'a' }, { file: at('clicks.mp4'), voice: at('soft.wav'), spoken: 1.2, text: 'It rained.', place: 'a' }] });
  const [film, own] = await Promise.all([target, at('clicks.mp4')].map((f) => decode(f, { channels: 2 })));
  const part = (x, from, to) => x.subarray(2 * Math.round(from * RATE), 2 * Math.round(to * RATE));
  const top = (...where) => 20 * Math.log10(part(...where).reduce((most, v) => Math.max(most, Math.abs(v)), 1e-6));
  const level = (...where) => { const x = part(...where); return 10 * Math.log10(x.reduce((sum, v) => sum + v * v, 1e-12) / x.length); };
  const { start, voiceAt, from } = cuts[1];
  assert.ok(top(film, start + voiceAt, start + voiceAt + 1.2) > -13, 'the voice is as loud as in other videos');
  assert.ok(top(own, 2.1, 2.3) > -6, 'there is a click in the clip');
  const click = start + 2.2 - from;
  assert.ok(click > start + voiceAt + 1.3, 'and it comes after the voice');
  assert.ok(top(film, click - 0.05, click + 0.05) < -27, `the click: ${top(film, click - 0.05, click + 0.05)}`);
  assert.ok(level(film, click + 0.1, click + 0.4) < level(own, 2.3, 2.6) + 0.5, 'the wind is not louder than in the clip');
  assert.ok(level(film, click + 0.1, click + 0.4) > -70, 'and still there');
});

test('a scene whose sound is wrong goes on without it, and it does not come in from the scene before either', { timeout: 240000 }, async () => {
  clip('rain.mp4', '0x607080', 3, 0.3);
  const target = at('hushed.mp4');
  const shot = { file: at('rain.mp4'), text: '', place: 'a' };
  const { starts, seconds } = await cutFilm({ edit: rules('pov'), workDir: at('cut'), target, shots: [{ ...shot, hush: 'all' }, shot, { ...shot, hush: 'clip' }] });
  const { sound } = await measure(target, { cuts: starts.slice(1) });
  // Nothing is heard in the first and in the last scene, but the one in the middle may fade out into the last.
  assert.equal(sound.silent.length, 2, JSON.stringify(sound.silent));
  near(sound.silent[0].to, starts[1], 0.1);
  near(sound.silent[1].from, starts[2] + 0.15, 0.2);
  near(sound.silent[1].to, seconds, 0.1);
});

test('a real recording takes the place of the sound of a clip, at the moment that is heard in it', { timeout: 240000 }, async () => {
  // Hiss, one click after 0.7 seconds, and something that breaks after 1.5 seconds.
  clip('hiss.mp4', '0x607080', 3, 0.01);
  ff('-i', at('hiss.mp4'), '-f', 'lavfi', '-i', 'aevalsrc=0.9*between(t\\,0.7\\,0.7015):s=48000:d=3', '-f', 'lavfi', '-i', 'anoisesrc=d=0.25:a=0.3:r=48000', '-filter_complex', '[2:a]adelay=1500:all=1[h];[0:a][1:a][h]amix=inputs=3:normalize=0:duration=first[a]',
    '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'pcm_s16le', at('breaks.mkv'));
  const target = at('recorded.mp4');
  const shot = { file: at('breaks.mkv'), text: '', place: 'a' };
  const sounds = { names: 'glass that shatters', does: 'The cup falls.', looks: 'the kitchen. a small kitchen' };
  const made = await cutFilm({ edit: rules('pov'), workDir: at('cut'), target, shots: [{ ...shot, sounds }, shot] });
  assert.deepEqual([made.warnings, made.sounds], [[], [{ own: false, play: ['glass-1'] }, { own: true, play: [] }]]);
  const heard = await decode(target);
  const peak = (from, seconds = 0.5) => 20 * Math.log10(heard.subarray(from * RATE, (from + seconds) * RATE).reduce((most, v) => Math.max(most, Math.abs(v)), 1e-6));
  assert.ok(peak(0.5) < -60, `the click is gone with the sound of the clip: ${peak(0.5)}`);
  assert.ok(peak(1.4) > -22 && peak(1.4) < -4, `the glass breaks: ${peak(1.4)}`);
  assert.ok(peak(made.starts[1] + 0.5) > -30, `the next scene has no plan, so its clip is still heard: ${peak(made.starts[1] + 0.5)}`);
});

test('a video that lost its sound is noticed, whether somebody speaks in it or not', async () => {
  const [silent, still] = ['no-track.mp4', 'nothing-to-hear.mp4'].map((f) => path.join(dir, f));
  const picture = ['-f', 'lavfi', '-i', 'testsrc2=s=108x192:r=30:d=3'];
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...picture, '-pix_fmt', 'yuv420p', silent]);
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...picture, '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-shortest', '-pix_fmt', 'yuv420p', still]);
  for (const file of [silent, still]) for (const speaks of [true, false]) {
    const found = filmProblems(await measure(file), { speaks, alone: !speaks }).map((p) => p.what);
    assert.ok(found.includes('mute'), `${path.basename(file)}, ${speaks ? 'with' : 'without'} a voice: ${found}`);
  }
});

test('one flash in a film of the town is a photo that is taken, and only a picture that flickers is a fault', () => {
  const seen = (flashes) => ({ dark: [], frozen: [], jumps: [], cuts: [3], flashes, seconds: 9, sound: { loudness: -14, peak: -2, silent: [] } });
  const flash = (flashes, drawn) => filmProblems(seen(flashes), { drawn }).filter((p) => p.what === 'flash').length;
  assert.deepEqual([flash([4.2], true), flash([2, 4.2, 6.4], true), flash([4.1, 4.3, 4.5], true)], [0, 0, 3]);
  assert.deepEqual([flash([4.2], false), flash([3.05], false)], [1, 0], 'everywhere else one is wrong already, unless it is a cut');
  // A strong flash looks like a sudden cut too, and is told once, as what it is. A photo in the town is neither.
  const strong = { ...seen([4.2]), cuts: [3, 4.2, 4.3], jumps: [4.2, 4.3] };
  assert.deepEqual([false, true].map((drawn) => filmProblems(strong, { drawn }).map((p) => p.what)), [['flash'], []]);
  assert.deepEqual(filmProblems({ ...seen([]), cuts: [3, 4.2], jumps: [4.2] }, {}).map((p) => p.what), ['jump']);
});
