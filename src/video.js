// Free, local test-video export with FFmpeg.
// 1. Draw one placeholder PNG per scene (scene color + text).
// 2. Join the PNGs into a silent vertical MP4 with short fades.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { projectDir } from './storage.js';

export const WIDTH = 720;
export const HEIGHT = 1280;
const FPS = 30;
const FADE = 0.3;

export const FFMPEG = () => process.env.FFMPEG_PATH || 'ffmpeg';

export function run(cmd, args, { cwd, timeoutMs = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (d) => {
      stderr = (stderr + d).slice(-4000);
    });
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err.code === 'ENOENT' ? new Error(`${cmd} not found. Install FFmpeg (see README).`) : err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited with code ${code}: ${stderr.trim().split('\n').slice(-3).join(' | ')}`));
    });
  });
}

let capsCache;
export async function ffmpegCaps() {
  if (capsCache) return capsCache;
  const out = await capture(FFMPEG(), ['-hide_banner', '-filters']).catch(() => null);
  const enc = await capture(FFMPEG(), ['-hide_banner', '-encoders']).catch(() => null);
  capsCache = {
    available: out !== null,
    drawtext: !!out && /\bdrawtext\b/.test(out),
    libx264: !!enc && /\blibx264\b/.test(enc),
  };
  return capsCache;
}

function capture(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`exit ${code}`))));
  });
}

// Greedy word wrap; drawtext has no wrapping of its own.
export function wrap(text, width) {
  const lines = [];
  let line = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    if (!line) line = word;
    else if ((line + ' ' + word).length <= width) line += ' ' + word;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.join('\n');
}

function placeholderFilter(scene, index, total, withText) {
  const color = scene.color.replace('#', '0x');
  const parts = [
    `drawbox=x=40:y=40:w=iw-80:h=ih-80:color=black@0.08:t=fill`,
    `drawbox=x=40:y=40:w=iw-80:h=ih-80:color=white@0.35:t=4`,
  ];
  if (withText) {
    // Text goes through files (textfile=) so user text never needs filter escaping.
    const common = `font=Sans:fontcolor=white:shadowcolor=black@0.6:shadowx=2:shadowy=2`;
    parts.push(
      `drawtext=${common}:textfile=label.txt:fontsize=30:x=(w-text_w)/2:y=110`,
      `drawtext=${common}:textfile=title.txt:fontsize=64:line_spacing=10:x=(w-text_w)/2:y=h*0.30`,
      `drawtext=${common}:textfile=narration.txt:fontsize=40:line_spacing=14:x=(w-text_w)/2:y=h*0.48`,
      `drawtext=${common}:textfile=footer.txt:fontsize=24:fontcolor=white@0.8:x=(w-text_w)/2:y=h-120`,
    );
  }
  return { color, vf: parts.join(',') };
}

async function drawPlaceholder(scene, index, total, dir, withText) {
  const files = {
    'label.txt': `SCENE ${index + 1} / ${total}`,
    'title.txt': wrap(scene.title, 18),
    'narration.txt': wrap(scene.narration || ' ', 26),
    'footer.txt': 'TEST RENDER - local placeholder',
  };
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), content);
  const { color, vf } = placeholderFilter(scene, index, total, withText);
  const out = `scene-${String(index + 1).padStart(2, '0')}.png`;
  await run(
    FFMPEG(),
    ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=${color}:s=${WIDTH}x${HEIGHT}`,
      '-vf', vf, '-frames:v', '1', out],
    { cwd: dir },
  );
  return out;
}

const locks = new Set();

export async function renderTestVideo(project) {
  if (!project.scenes?.length) throw new Error('Storyboard has no scenes.');
  if (locks.has(project.id)) throw new Error('A render for this project is already running.');
  locks.add(project.id);
  try {
    const caps = await ffmpegCaps();
    if (!caps.available) throw new Error('FFmpeg not found. Install FFmpeg (see README).');

    const base = projectDir(project.id);
    const frameDir = path.join(base, 'frames');
    const exportDir = path.join(base, 'exports');
    fs.rmSync(frameDir, { recursive: true, force: true });
    fs.mkdirSync(frameDir, { recursive: true });
    fs.mkdirSync(exportDir, { recursive: true });

    let withText = caps.drawtext;
    const frames = [];
    for (let i = 0; i < project.scenes.length; i++) {
      try {
        frames.push(await drawPlaceholder(project.scenes[i], i, project.scenes.length, frameDir, withText));
      } catch (err) {
        if (!withText) throw err;
        // Most often a missing font/fontconfig. Fall back to plain colour cards.
        withText = false;
        frames.push(await drawPlaceholder(project.scenes[i], i, project.scenes.length, frameDir, false));
      }
    }

    const args = ['-y', '-hide_banner', '-loglevel', 'error'];
    const chains = [];
    project.scenes.forEach((scene, i) => {
      const d = scene.durationSec;
      args.push('-loop', '1', '-framerate', String(FPS), '-t', String(d), '-i', frames[i]);
      const fade = Math.min(FADE, d / 3);
      chains.push(
        `[${i}:v]format=yuv420p,fade=t=in:st=0:d=${fade},fade=t=out:st=${(d - fade).toFixed(2)}:d=${fade}[v${i}]`,
      );
    });
    const n = project.scenes.length;
    const filter = `${chains.join(';')};${frames.map((_, i) => `[v${i}]`).join('')}concat=n=${n}:v=1:a=0[out]`;
    const name = `test-${new Date().toISOString().replace(/[:.]/g, '-')}.mp4`;
    const outPath = path.join(exportDir, name);
    args.push('-filter_complex', filter, '-map', '[out]', '-r', String(FPS));
    if (caps.libx264) args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23');
    else args.push('-c:v', 'mpeg4', '-q:v', '3');
    args.push('-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.relative(frameDir, outPath));
    await run(FFMPEG(), args, { cwd: frameDir, timeoutMs: 300000 });

    return {
      file: name,
      url: `/files/${project.id}/exports/${name}`,
      bytes: fs.statSync(outPath).size,
      width: WIDTH,
      height: HEIGHT,
      durationSec: project.scenes.reduce((s, x) => s + x.durationSec, 0),
      textOverlay: withText,
      costUsd: 0,
      createdAt: new Date().toISOString(),
    };
  } finally {
    locks.delete(project.id);
  }
}
