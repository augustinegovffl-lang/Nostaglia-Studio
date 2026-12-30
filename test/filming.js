// For the tests in which the video AI films a scene along the app's own drawing of it, see src/animate/along.js: the add-on of version C of the movement test, a
// Python that can measure, and a stand-in for the video AI. It does what it is shown, only a little closer, a little to the side and a little brighter, as if it
// had drifted.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ffmpeg } from './fake-ai.js';

// What the stand-in makes of a drawing: 1.03 times as large around the middle, and 5 points to the left and 4 down where the picture is 576 wide.
const FAR = { grows: 1.03, left: 5, down: 4 };
// Where something of the drawing is in that film. Both from 0 to 1.
export const goneAlong = ({ x, y }) => ({ x: 0.5 + (x - 0.5) * FAR.grows - FAR.left / 576, y: 0.5 + (y - 0.5) * FAR.grows + FAR.down / 1024 });
// Where the red can is in a picture of a clip, from 0 to 1. The road is a little red as well, but it is higher up.
export function canIn(file, n, { width, height }) {
  const raw = spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-v', 'error', '-i', file, '-vf', `select='eq(n\\,${n})'`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 }).stdout;
  let [sx, sy, many] = [0, 0, 0];
  for (let y = Math.round(height * 0.72); y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const i = (y * width + x) * 3;
    if (raw[i] > 45 && raw[i + 1] < raw[i] * 0.42 && raw[i + 2] < raw[i] * 0.42) { sx += x + 0.5; sy += y + 0.5; many += 1; }
  }
  return { x: sx / many / width, y: sy / many / height, many };
}

// How bright a picture of a clip is on average, in red, green and blue.
export function lightOf(file, n) {
  const raw = spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-v', 'error', '-i', file, '-vf', `select='eq(n\\,${n})',scale=flags=accurate_rnd+full_chroma_int,format=rgb24`, '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 }).stdout;
  const sum = [0, 0, 0];
  for (let i = 0; i < raw.length; i += 1) sum[i % 3] += raw[i];
  return sum.map((v) => v / (raw.length / 3));
}
// How far the colours of a film are from each other, of 255, when somebody goes by what it says about them, and when somebody takes every film for one in the
// older system, as the library did until its version 16 with which the video AI reads what it is shown.
export function readTwice(file) {
  const [says, older] = ['', 'in_color_matrix=bt601:'].map((as) => spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=36:64:${as}flags=area+accurate_rnd+full_chroma_int,format=rgb24`, '-frames:v', '1', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 24 }).stdout);
  return says.reduce((most, v, i) => Math.max(most, Math.abs(v - older[i])), 0);
}

// comfy: the stand-in for ComfyUI, see fake-ai.js. Gives { noPython, asked, addonFile, pretend, choose }. asked: what the video AI was shown, and in twice how
// far apart its colours are, see above. comfy.astray: how often in a row it films something else entirely.
export async function filming(comfy) {
  const { ADDONS, addonFile } = await import('../src/encounter/addons.js');
  const { dataDir, writeJson } = await import('../src/storage.js');
  const { narratorPython } = await import('../src/local.js');
  const python = spawnSync('python3', ['-c', 'import cv2, numpy, sys; print(sys.executable)'], { encoding: 'utf8' });
  const noPython = python.status !== 0 && 'Python with OpenCV is not here';
  if (!noPython) { fs.mkdirSync(path.dirname(narratorPython()), { recursive: true }); fs.writeFileSync(narratorPython(), `#!/bin/sh\nexec '${python.stdout.trim()}' "$@"\n`, { mode: 0o755 }); }
  const asked = [];
  comfy.film = (inputs, target) => {
    const plan = JSON.parse(inputs.plan);
    const [w, h] = [inputs.width, inputs.height];
    asked.push({ ...plan, prompt: inputs.prompt, frames: inputs.num_frames, width: w, height: h, twice: readTwice(plan.guides[0][0]) });
    if (comfy.astray) { comfy.astray -= 1; ffmpeg('-f', 'lavfi', '-i', `testsrc2=s=${w}x${h}:r=24`, '-frames:v', String(inputs.num_frames), '-pix_fmt', 'yuv420p', target); return true; }
    const bright = ['r', 'g', 'b'].map((c) => `${c}='min(val*1.12,255)'`).join(':');
    const [wide, high] = [w, h].map((x) => Math.round(x * FAR.grows));
    ffmpeg('-i', plan.guides[0][0], '-vf', `lutrgb=${bright},scale=${wide}:${high}:flags=lanczos,crop=${w}:${h}:${Math.round((wide - w) / 2 + (FAR.left * w) / 576)}:${Math.round((high - h) / 2 - (FAR.down * h) / 1024)},scale=out_color_matrix=bt601:out_range=tv,format=yuv420p`,
      '-frames:v', String(inputs.num_frames), '-r', '24', target);
    return true;
  };
  return {
    noPython, asked, addonFile,
    pretend: (id) => { fs.mkdirSync(path.dirname(addonFile(id)), { recursive: true }); fs.writeFileSync(addonFile(id), ''); fs.truncateSync(addonFile(id), ADDONS[id].bytes); },
    choose: (id) => writeJson(path.join(dataDir(), 'motion-test', 'roadside.json'), { saved: { id, way: 'manual' } }),
  };
}
