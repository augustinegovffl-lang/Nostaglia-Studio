// Dresses up a clip the person filmed: a higher voice, captions of what they say, and music.
// Their picture is only fitted to the tall shape, never changed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILM, drawCaption, output, probe, quiet, underVoice, videoCodec } from './film.js';
import { listenerModel, narratorPython } from './local.js';
import { writeTune } from './sounds.js';
import { fingerprint } from './storyboard.js';
import { FFMPEG, run } from './video.js';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'listen.py');
export const LONGEST = 180;
const FPS = 30;
const SLOW = { timeoutMs: 1800000 };

// A clip that isn't tall gets a blurred copy of itself above and below.
export async function cleanClip(source, target) {
  const { width: w, height: h } = FILM;
  const { seconds, video } = await probe(source);
  if (!video || !seconds) throw new Error('no video in this file');
  if (seconds > LONGEST) throw Object.assign(new Error('That clip is longer than 3 minutes. Trim it in Photos first, then add it again.'), { status: 400 });
  const filter = `[0:v]fps=${FPS},split[a][b];[a]scale=${w / 4}:${h / 4}:force_original_aspect_ratio=increase,crop=${w / 4}:${h / 4},boxblur=8:2,scale=${w}:${h}[back];`
    + `[b]scale=${w}:${h}:force_original_aspect_ratio=decrease:flags=lanczos[front];[back][front]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p[v]`;
  await run(FFMPEG(), [...quiet, '-i', source, '-filter_complex', filter, '-map', '[v]', '-map', '0:a:0?', ...await videoCodec(),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', '-f', 'mp4', target], SLOW);
}

// Short lines that are easy to correct, each with the moments its words are said.
export function linesOf(words) {
  const lines = [];
  let line = [];
  words.forEach((word, i) => {
    line.push(word);
    const next = words[i + 1];
    if (!next || /[.!?]$/.test(word.text) || next.start - word.end > 0.7 || line.length >= 10) {
      lines.push({ text: line.map((w) => w.text).join(' '), words: line });
      line = [];
    }
  });
  return lines;
}

// Keep the moments when a line is corrected. With more or fewer words, share out the line's time.
export function correctLine(line, text) {
  const said = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (said === line.text) return line;
  const list = said ? said.split(' ') : [];
  if (list.length === line.words.length) return { text: said, words: line.words.map((w, i) => ({ ...w, text: list[i] })), from: line.from, to: line.to };
  const from = line.from ?? line.words[0].start;
  const to = line.to ?? line.words.at(-1).end;
  const total = list.reduce((n, w) => n + w.length + 2, 0);
  let at = from;
  return { text: said, from, to, words: list.map((w) => ({ text: w, start: at, end: (at += ((w.length + 2) / total) * (to - from)) })) };
}

// One or two words on the screen at a time. They stay until the next ones when there is no real pause.
export function captionsOf(lines) {
  const shown = [];
  for (const { words } of lines) {
    for (let i = 0; i < words.length; i += 1) {
      const pair = words[i + 1] && (words[i].text + words[i + 1].text).length <= 9 && !/[.,!?]$/.test(words[i].text);
      shown.push({ text: pair ? `${words[i].text} ${words[i + 1].text}` : words[i].text, start: words[i].start, end: words[i + (pair ? 1 : 0)].end });
      if (pair) i += 1;
    }
  }
  shown.sort((a, b) => a.start - b.start);
  shown.forEach((c, i) => {
    const next = shown[i + 1]?.start ?? c.end + 0.3;
    c.end = next - c.end < 0.5 ? next : c.end;
  });
  return shown.filter((c) => c.end > c.start);
}

export const canListen = () => fs.existsSync(path.join(listenerModel(), 'model.int8.onnx')) && fs.existsSync(narratorPython());
// Every word in a recording and when it is said. A fast talker is played slower to the listener, which makes the moments much more exact.
export async function hear(clip, workDir, onChild, tempo = 1) {
  if (!(await probe(clip)).audio) return [];
  fs.mkdirSync(workDir, { recursive: true });
  try {
    const sound = path.join(workDir, 'heard.wav');
    await run(FFMPEG(), [...quiet, '-i', clip, '-vn', ...(tempo === 1 ? [] : ['-af', `atempo=${tempo}`]), '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', sound]);
    const words = JSON.parse(await output(narratorPython(), [SCRIPT], JSON.stringify({ model: listenerModel(), sound }), onChild));
    return words.map((w) => ({ ...w, start: w.start * tempo, end: w.end * tempo }));
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

export const listen = async (clip, workDir, onChild) => linesOf(await hear(clip, workDir, onChild));

export const ownKey = ({ clip, lines, options, music }) => fingerprint(
  'own 1', clip?.file, options.captions && (lines || []).map((l) => l.text), options.pitch, !music && options.tune, options.musicLevel, music?.file,
);

export async function dressClip({ clip, lines, options, music, workDir, target, plain }) {
  fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(workDir, { recursive: true });
  const warnings = [];
  try {
    const { seconds, audio } = await probe(clip);
    const args = ['-i', clip];
    const filters = [];
    let inputs = 1;
    let picture = '0:v';
    let codec = ['-c:v', 'copy'];
    const captions = options.captions ? captionsOf(lines || []) : [];
    if (captions.length) {
      try {
        // The captions are one stream of see-through pictures, so a long clip needs no more memory than a short one.
        await drawCaption('', path.join(workDir, 'none.png'), 'low');
        const list = [];
        let at = 0;
        const show = (file, until) => {
          const frames = Math.round(until * FPS) - Math.round(at * FPS);
          if (frames > 0) list.push(`file '${file}'\nduration ${(frames / FPS).toFixed(5)}`);
          at = Math.max(at, until);
        };
        for (const [i, c] of captions.entries()) {
          await drawCaption(c.text, path.join(workDir, `c${i}.png`), 'low');
          show('none.png', c.start);
          show(`c${i}.png`, c.end);
        }
        list.push("file 'none.png'\nduration 0.1\nfile 'none.png'");
        fs.writeFileSync(path.join(workDir, 'captions.txt'), list.join('\n'));
        args.push('-f', 'concat', '-i', 'captions.txt');
        filters.push(`[1:v]fps=${FPS},format=rgba[c];[0:v][c]overlay=0:0:eof_action=repeat,format=yuv420p[v]`);
        picture = '[v]';
        codec = await videoCodec();
        inputs += 1;
      } catch (err) {
        console.error(err);
        warnings.push('The captions could not be drawn.');
      }
    }
    // The voice gets higher but keeps its speed, so lips still match.
    const p = options.pitch;
    const voice = audio
      ? `[0:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=70,${p > 1 ? `asetrate=${Math.round(48000 * p)},aresample=48000,atempo=${(1 / p).toFixed(5)},` : ''}loudnorm=I=-16:TP=-2:LRA=9,aresample=48000,apad,atrim=duration=${seconds}`
      : `anullsrc=r=48000:cl=stereo,atrim=duration=${seconds}`;
    let tune = music;
    if (!tune && options.tune !== 'none') {
      tune = path.join(workDir, 'tune.wav');
      writeTune(tune);
    }
    if (tune) {
      args.push('-stream_loop', '-1', '-i', tune);
      filters.push(`${voice}[s];${underVoice({ voice: '[s]', music: `[${inputs}:a]`, level: options.musicLevel, seconds })},alimiter=limit=0.85:level=false[a]`);
    } else filters.push(`${voice}[a]`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    await run(FFMPEG(), [...quiet, ...args, '-filter_complex', filters.join(';'), '-map', picture, '-map', '[a]', ...codec, '-t', String(seconds),
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', target], { cwd: workDir, ...SLOW });
    if (tune && plain) {
      await run(FFMPEG(), [...quiet, '-i', target, '-i', clip, '-filter_complex', `${voice.replace('[0:a]', '[1:a]')}[a]`, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-t', String(seconds),
        '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', plain], { cwd: workDir, ...SLOW });
    }
    return { seconds: Math.round(seconds * 10) / 10, warnings, plain: !!(tune && plain) };
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}
