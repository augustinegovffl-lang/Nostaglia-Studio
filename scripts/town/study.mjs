// Measures a video, to learn from it: how often it cuts, how much the camera moves, how bright it is, how loud, how fast
// somebody talks and how high. Works the same on a reference and on our own episodes, so the two can be laid side by side.
// Nothing of the video is kept except numbers and one sheet of small pictures.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { output, probe, quiet } from '../../src/film.js';
import { hear } from '../../src/own.js';
import { FFMPEG, run } from '../../src/video.js';

const [WIDE, HIGH] = [48, 84]; // small enough that noise and captions hardly count
const FPS = 30;
const RATE = 16000;
const mean = (list) => list.reduce((n, v) => n + v, 0) / Math.max(1, list.length);
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;
const round = (v, n = 1) => Math.round(v * 10 ** n) / 10 ** n;

function raw(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG(), ['-hide_banner', '-loglevel', 'error', ...args, '-'], { stdio: ['ignore', 'pipe', 'inherit'] });
    const parts = [];
    child.stdout.on('data', (d) => parts.push(d));
    child.on('error', reject);
    child.on('close', (code) => (code ? reject(new Error('FFmpeg could not read this video.')) : resolve(Buffer.concat(parts))));
  });
}

// One number for the change between two pictures, and one for how light each of them is.
async function pictures(file) {
  const data = await raw(['-i', file, '-vf', `fps=${FPS},scale=${WIDE}:${HIGH}:flags=area,format=gray`, '-f', 'rawvideo']);
  const size = WIDE * HIGH;
  const count = Math.floor(data.length / size);
  const light = [];
  const change = [0];
  const alike = [1];
  for (let i = 0; i < count; i += 1) {
    let sum = 0;
    let moved = 0;
    for (let p = 0; p < size; p += 1) {
      const v = data[i * size + p];
      sum += v;
      if (i) moved += Math.abs(v - data[(i - 1) * size + p]);
    }
    light.push(sum / size);
    if (!i) continue;
    change.push(moved / size);
    // How alike the two pictures are when the brightness doesn't count, so that a flash or a party lamp is no cut.
    let [both, a2, b2] = [0, 0, 0];
    for (let p = 0; p < size; p += 1) {
      const a = data[i * size + p] - light[i];
      const b = data[(i - 1) * size + p] - light[i - 1];
      both += a * b;
      a2 += a * a;
      b2 += b * b;
    }
    alike.push(both / Math.sqrt(a2 * b2 + 1e-9));
  }
  return { light, change, alike };
}

// A cut is one sudden jump. A crash zoom or a whip is a few big changes in a row.
function cutsIn(change, alike) {
  const cuts = [];
  const slams = [];
  for (let i = 1; i < change.length; i += 1) {
    const around = [...change.slice(Math.max(1, i - 6), i), ...change.slice(i + 1, i + 7)];
    const calm = median(around);
    const next = Math.max(change[i - 1] ?? 0, change[i + 1] ?? 0);
    const last = cuts.at(-1) ?? -99;
    if (alike[i] < 0.72 && change[i] > calm * 3 + 3 && change[i] > next * 1.8 && i - last > 4) cuts.push(i);
    else if (alike[i] < 0.86 && change[i] > 9 && next > 7 && i - Math.max(last, slams.at(-1) ?? -99) > 12) slams.push(i);
  }
  return { cuts, slams };
}

// The pitch of a voice, from how well the sound fits on itself a moment later.
function pitchOf(sound, words) {
  const found = [];
  const long = Math.round(RATE * 0.04);
  for (const w of words) {
    for (let at = w.start; at + 0.06 < w.end; at += 0.03) {
      const from = Math.round(at * RATE);
      let power = 0;
      for (let i = 0; i < long; i += 1) power += (sound[from + i] || 0) ** 2;
      if (power / long < 0.0008) continue;
      let best = 0;
      let lag = 0;
      for (let d = Math.round(RATE / 480); d < RATE / 75; d += 1) {
        let same = 0;
        let other = 0;
        for (let i = 0; i < long; i += 1) {
          same += (sound[from + i] || 0) * (sound[from + i + d] || 0);
          other += (sound[from + i + d] || 0) ** 2;
        }
        const fit = same / Math.sqrt(power * other + 1e-9);
        if (fit > best * 1.03) {
          best = fit;
          lag = d;
        }
      }
      if (best > 0.6) found.push(RATE / lag);
    }
  }
  found.sort((a, b) => a - b);
  return found.length < 10
    ? null
    : { usual: found[found.length >> 1], low: found[Math.floor(found.length * 0.1)], high: found[Math.floor(found.length * 0.9)] };
}

async function soundOf(file, workDir) {
  const report = await new Promise((resolve, reject) => {
    const child = spawn(FFMPEG(), ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], {
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let text = '';
    child.stderr.on('data', (d) => {
      text = (text + d).slice(-3000);
    });
    child.on('error', reject);
    child.on('close', () => resolve(text.slice(text.lastIndexOf('Summary:'))));
  });
  const number = (pattern) => Number(pattern.exec(report)?.[1]);
  const data = await raw(['-i', file, '-vn', '-ac', '1', '-ar', String(RATE), '-f', 'f32le']);
  const sound = new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + (data.length >> 2) * 4));
  const track = path.join(workDir, 'heard.wav');
  await run(FFMPEG(), [...quiet, '-i', file, '-vn', '-ac', '1', '-ar', '48000', track]);
  const words = await hear(track, path.join(workDir, 'hear')).catch(() => []);
  fs.rmSync(track, { force: true });
  const talking = words.length ? words.at(-1).end - words[0].start : 0;
  return {
    loudness: number(/I:\s+(-?[\d.]+) LUFS/),
    range: number(/LRA:\s+([\d.]+) LU/),
    peak: number(/Peak:\s+(-?[\d.]+) dBFS/),
    words: words.length,
    wordsAMinute: talking ? Math.round((words.length * 60) / talking) : null,
    pitch: pitchOf(sound, words),
    said: words.map((w) => w.text).join(' '),
  };
}

export async function study(file, workDir) {
  fs.mkdirSync(workDir, { recursive: true });
  const { seconds, audio } = await probe(file);
  const size = (
    await output(FFMPEG().includes('/') ? path.join(path.dirname(FFMPEG()), 'ffprobe') : 'ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height,avg_frame_rate',
      '-of',
      'csv=p=0',
      file,
    ])
  )
    .trim()
    .split(',');
  const [{ light, change, alike }, sound] = await Promise.all([pictures(file), audio ? soundOf(file, workDir) : null]);
  const { cuts, slams } = cutsIn(change, alike);
  const edges = [0, ...cuts, change.length];
  const shots = edges.slice(1).map((to, i) => ({ from: round(edges[i] / FPS, 2), to: round(to / FPS, 2) }));
  const lengths = shots.map((s) => s.to - s.from);
  const inside = change.filter((_, i) => i && !cuts.includes(i));
  const levels = [...light].sort((a, b) => a - b);
  // One picture out of the middle of every shot.
  const each = Math.max(1, Math.ceil(shots.length / 80));
  const wanted = shots.filter((_, i) => i % each === 0).map((s) => Math.round(((s.from + s.to) / 2) * FPS));
  const columns = Math.min(10, wanted.length);
  const sheet = path.join(workDir, 'sheet.jpg');
  await run(FFMPEG(), [
    ...quiet,
    '-i',
    file,
    '-vf',
    `fps=${FPS},select='${wanted.map((n) => `eq(n,${n})`).join('+')}',scale=200:-2,tile=${columns}x${Math.ceil(wanted.length / columns)}:padding=4:color=white`,
    '-frames:v',
    '1',
    '-fps_mode',
    'passthrough',
    '-q:v',
    '3',
    sheet,
  ]);
  const found = {
    seconds: round(seconds),
    size: `${size[0]}x${size[1]}`,
    fps: round(
      size[2].split('/').reduce((a, b) => a / b),
      2,
    ),
    cuts: cuts.length,
    slams: slams.length,
    shot: {
      usual: round(median(lengths), 2),
      average: round(mean(lengths), 2),
      shortest: round(Math.min(...lengths), 2),
      longest: round(Math.max(...lengths), 2),
    },
    newPictureEvery: round(seconds / (cuts.length + slams.length + 1), 2),
    movement: round(mean(inside), 2),
    still: Math.round((100 * inside.filter((v) => v < 0.25).length) / inside.length),
    light: {
      average: Math.round(mean(light)),
      darkest: Math.round(levels[Math.floor(levels.length * 0.05)]),
      brightest: Math.round(levels[Math.floor(levels.length * 0.95)]),
    },
    sound,
    shots,
    sheet,
  };
  fs.writeFileSync(path.join(workDir, 'study.json'), JSON.stringify(found, null, 1));
  return found;
}

export const report = (s) =>
  [
    `${s.seconds} seconds, ${s.size}, ${s.fps} pictures a second`,
    `Cuts: ${s.cuts}, fast camera moves: ${s.slams}. Something new to see every ${s.newPictureEvery} s. Shots: usually ${s.shot.usual} s, from ${s.shot.shortest} to ${s.shot.longest} s`,
    `Movement inside the shots: ${s.movement} (of 255). Standing quite still: ${s.still}% of the time`,
    `Light: ${s.light.average} of 255 on average, darkest shots ${s.light.darkest}, brightest ${s.light.brightest}`,
    ...(s.sound
      ? [
          `Sound: ${s.sound.loudness} LUFS, peak ${s.sound.peak} dB, range ${s.sound.range} LU`,
          s.sound.words
            ? `Voice: ${s.sound.words} words, ${s.sound.wordsAMinute} a minute${s.sound.pitch ? `, usually ${Math.round(s.sound.pitch.usual)} Hz (${Math.round(s.sound.pitch.low)} to ${Math.round(s.sound.pitch.high)})` : ''}`
            : 'Voice: no words heard',
        ]
      : ['No sound']),
    `One picture of every shot: ${s.sheet}`,
  ].join('\n');
