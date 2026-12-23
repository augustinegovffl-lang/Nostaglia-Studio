// Joins the finished clips into one 1080x1920 video with narration, captions, natural
// sound and optional music. Everything runs in FFmpeg on this computer.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pythonPath } from './local.js';
import { writeTune, writeWhoosh } from './sounds.js';
import { FFMPEG, ffmpegCaps, run } from './video.js';

export const FILM = { width: 1080, height: 1920, fps: 24 };
const CAPTION = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'caption.py');
const SAY = () => process.env.SAY_PATH || 'say';
// Seconds of quiet before and after the narration in each shot.
const PACE = { memory: { lead: 0.25, tail: 0.35 }, story: { lead: 0.04, tail: 0.08 } };
const ZOOM = 0.14;
export const ENDING = 2.6;
const quiet = ['-y', '-hide_banner', '-loglevel', 'error'];

// ffprobe sits next to ffmpeg.
const ffprobe = () => {
  const ffmpeg = FFMPEG();
  return ffmpeg.includes('/') ? path.join(path.dirname(ffmpeg), 'ffprobe') : 'ffprobe';
};

export function output(cmd, args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err = (err + d).slice(-2000)));
    child.stdin.on('error', () => {});
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(err.trim().split('\n').pop() || `exit ${code}`))));
    child.stdin.end(input);
  });
}

export async function probe(file) {
  const info = JSON.parse(await output(ffprobe(), ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', file]));
  return { seconds: Number(info.format?.duration) || 0, audio: (info.streams || []).some((s) => s.codec_type === 'audio') };
}

// English voices built into the Mac, better-sounding ones first.
let voices;
export async function listVoices() {
  if (voices) return voices;
  const text = await output(SAY(), ['-v', '?']).catch(() => '');
  voices = text.split('\n')
    .map((line) => line.match(/^(.+?)\s+(en[_-]\w+)\s+#/))
    .filter(Boolean)
    .map(([, name, locale]) => ({ name: name.trim(), locale }))
    .sort((a, b) => /premium|enhanced/i.test(b.name) - /premium|enhanced/i.test(a.name));
  return voices;
}

// Words per minute. A voice that is raised afterwards also gets faster, so it starts out slower.
const storyRate = (pitch) => Math.round(pitch > 1 ? 265 / pitch : 205);
export const speak = (text, voice, target, rate) => output(SAY(), ['-v', voice, ...(rate ? ['-r', String(rate)] : []), '-o', target, '-f', '-'], text);

// Play the voice faster, like a tape, which also makes it higher.
const raiseVoice = (source, target, pitch) =>
  run(FFMPEG(), [...quiet, '-i', source, '-vn', '-af', `aresample=48000,asetrate=${Math.round(48000 * pitch)},aresample=48000`, '-ac', '1', target]);

// Turn any recording the browser or phone makes into a clean, even voice track.
export const cleanVoice = (source, target) =>
  run(FFMPEG(), [...quiet, '-i', source, '-vn', '-af', 'highpass=f=80,loudnorm=I=-16:TP=-2', '-ar', '48000', '-ac', '1', target]);

export const cleanMusic = (source, target) =>
  run(FFMPEG(), [...quiet, '-i', source, '-vn', '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', target]);

// Crop any photo to the tall shape the models use.
export async function cleanPicture(source, target, { width, height }) {
  const fit = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`;
  const convert = (file) => run(FFMPEG(), [...quiet, '-i', file, '-vf', fit, '-frames:v', '1', target]);
  if (process.platform !== 'darwin') return convert(source);
  // sips reads every photo format the Mac knows, including iPhone HEIC, and FFmpeg may not.
  const png = `${source}.png`;
  try {
    await run('sips', ['-s', 'format', 'png', source, '--out', png]);
    await convert(png);
  } finally {
    fs.rmSync(png, { force: true });
  }
}

const drawCaption = (text, out, big) =>
  output(pythonPath(), [CAPTION], JSON.stringify({ text, out, width: FILM.width, height: FILM.height, big }));

// Stories show one or two words at a time. Each gets a share of the time by its length.
export function captionPieces(text, from, to) {
  const words = text.split(/\s+/).filter(Boolean);
  const pieces = [];
  while (words.length) {
    const first = words.shift();
    const pair = words.length && (first + words[0]).length <= 9 && !/[.,!?]$/.test(first);
    pieces.push(pair ? `${first} ${words.shift()}` : first);
  }
  const total = pieces.reduce((n, p) => n + p.length + 2, 0);
  let at = from;
  return pieces.map((piece) => {
    const start = at;
    at += ((piece.length + 2) / total) * (to - from);
    return { text: piece, start, end: at };
  });
}

// Slowly zoom in or out of a picture, a different way each time. Working at double size keeps it smooth.
function moveStill(i, frames) {
  const { width, height, fps } = FILM;
  const p = `on/${Math.max(1, frames - 1)}`;
  const zoom = i % 2 ? `${1 + ZOOM}-${ZOOM}*${p}` : `1+${ZOOM}*${p}`;
  const side = ['0.5', '0.25', '0.75'][i % 3];
  return `scale=${width * 2}:${height * 2}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width * 2}:${height * 2},`
    + `zoompan=z='${zoom}':x='(iw-iw/zoom)*${side}':y='(ih-ih/zoom)*0.4':d=${frames}:s=${width}x${height}:fps=${fps}`;
}

export async function videoCodec() {
  if ((await ffmpegCaps()).libx264) return ['-c:v', 'libx264', '-preset', 'medium', '-crf', '18'];
  if (process.platform === 'darwin') return ['-c:v', 'h264_videotoolbox', '-b:v', '14M'];
  return ['-c:v', 'mpeg4', '-q:v', '2'];
}

// shots: [{ clip, still, seconds, voice, narration }]; for a still, clip is a picture. Returns warnings for parts that had to be left out.
export async function joinFilm({ shots, story = false, effects = false, captions, voice, pitch = 1, music, workDir, target, onStep = () => {} }) {
  fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(workDir, { recursive: true });
  const warnings = new Set();
  const { width, height, fps } = FILM;
  const codec = await videoCodec();
  const pace = story ? PACE.story : PACE.memory;
  const whoosh = story && effects ? path.join(workDir, 'whoosh.wav') : null;
  if (whoosh) writeWhoosh(whoosh);
  let tune = music;
  if (!tune && story && effects) {
    tune = path.join(workDir, 'tune.wav');
    writeTune(tune);
  }
  const parts = [];
  let total = 0;
  try {
    for (const [i, shot] of shots.entries()) {
      onStep(i);
      const clip = shot.still ? { seconds: 0, audio: false } : await probe(shot.clip);
      let speech = shot.voice;
      if (!speech && voice && shot.narration) {
        speech = path.join(workDir, `voice-${i}.aiff`);
        await speak(shot.narration, voice, speech, story && storyRate(pitch)).catch(() => {
          speech = null;
          warnings.add('The Mac voice did not work, so there is no spoken narration in some shots.');
        });
      }
      if (speech && pitch > 1) {
        const high = path.join(workDir, `high-${i}.wav`);
        await raiseVoice(speech, high, pitch);
        speech = high;
      }
      const spoken = speech ? pace.lead + (await probe(speech)).seconds + pace.tail : 0;
      // Memories hold the last frame when the words are longer than the clip. Stories follow the voice,
      // so there are no pauses between the sentences.
      // The last picture stays a moment, so the ending lands.
      const length = story && speech ? Math.max(spoken, i === shots.length - 1 ? ENDING : 0) : Math.max(shot.still ? shot.seconds : clip.seconds, spoken);
      const frames = Math.ceil(length * fps);
      const seconds = frames / fps;
      total += seconds;

      let words = [];
      if (captions && shot.narration) {
        words = story
          ? captionPieces(shot.narration, speech ? pace.lead : 0, speech ? spoken - pace.tail : seconds)
          : [{ text: shot.narration, start: 0, end: seconds }];
        words.at(-1).end = seconds;
        try {
          for (const [n, w] of words.entries()) {
            w.file = path.join(workDir, `caption-${i}-${n}.png`);
            await drawCaption(w.text, w.file, story);
          }
        } catch {
          words = [];
          warnings.add('Captions could not be drawn, so some shots have none.');
        }
      }

      const inputs = ['-i', shot.clip];
      const add = (...args) => { inputs.push(...args); return inputs.filter((a) => a === '-i').length - 1; };
      const fades = story ? [] : [i === 0 && 'fade=t=in:d=0.4', i === shots.length - 1 && `fade=t=out:st=${(seconds - 0.6).toFixed(3)}:d=0.6`].filter(Boolean);
      let picture = shot.still
        ? `[0:v]${moveStill(i, frames)},setsar=1`
        : `[0:v]fps=${fps},scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width}:${height},setsar=1,tpad=stop=-1:stop_mode=clone`;
      words.forEach((w, n) => {
        picture += `[b${n}];[b${n}][${add('-i', w.file)}:v]overlay=0:0:enable='gte(t,${w.start.toFixed(3)})*lt(t,${w.end.toFixed(3)})'`;
      });
      const filters = [`${picture},trim=duration=${seconds},${[...fades, 'format=yuv420p'].join(',')}[v]`];
      const natural = clip.audio ? '0:a' : `${add('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo')}:a`;
      const fadeOut = clip.audio ? `,afade=t=out:st=${Math.max(0, Math.min(clip.seconds, seconds) - 0.08).toFixed(3)}:d=0.08` : '';
      filters.push(`[${natural}]aresample=48000,aformat=channel_layouts=stereo,volume=${speech ? 0.3 : 0.9},afade=t=in:d=0.05${fadeOut},apad,atrim=duration=${seconds}[n]`);
      const mix = ['[n]'];
      if (speech) {
        filters.push(`[${add('-i', speech)}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${pace.lead * 1000}:all=1,apad,atrim=duration=${seconds}[s]`);
        mix.push('[s]');
      }
      if (whoosh && i > 0 && i % 2 === 0) {
        filters.push(`[${add('-i', whoosh)}:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.35,apad,atrim=duration=${seconds}[w]`);
        mix.push('[w]');
      }
      filters.push(`${mix.join('')}amix=inputs=${mix.length}:normalize=0:duration=first[a]`);
      const part = `part-${i}.mkv`;
      await run(FFMPEG(), [...quiet, ...inputs, '-filter_complex', filters.join(';'), '-map', '[v]', '-map', '[a]',
        ...codec, '-r', String(fps), '-c:a', 'pcm_s16le', part], { cwd: workDir, timeoutMs: 600000 });
      parts.push(part);
    }

    onStep(shots.length);
    fs.writeFileSync(path.join(workDir, 'parts.txt'), parts.map((p) => `file '${p}'`).join('\n'));
    const even = 'loudnorm=I=-15:TP=-1.5:LRA=11,aresample=48000';
    const args = [...quiet, '-f', 'concat', '-i', 'parts.txt'];
    if (tune) {
      args.push('-stream_loop', '-1', '-i', tune, '-filter_complex',
        `[1:a]volume=${music ? 0.22 : 0.14},atrim=duration=${total},afade=t=in:d=1,afade=t=out:st=${Math.max(0, total - 2).toFixed(3)}:d=2[m];[0:a][m]amix=inputs=2:normalize=0:duration=first,${even}[a]`,
        '-map', '0:v', '-map', '[a]');
    } else {
      args.push('-map', '0:v', '-map', '0:a', '-af', even);
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    await run(FFMPEG(), [...args, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', target], { cwd: workDir, timeoutMs: 600000 });
    return { warnings: [...warnings], seconds: Math.round(total * 10) / 10 };
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}
