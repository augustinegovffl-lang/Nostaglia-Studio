// Makes the movement in the clips of the video model smooth. It often moves a cartoon character as in stop motion, with only twelve
// different pictures a second and each of them shown twice. That looks as if the film was stuttering. The missing pictures are drawn on
// this computer in a few seconds, see scripts/smooth_clip.py.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXACT, FILM, output, probe, quiet, videoCodec } from './film.js';
import { narratorPython } from './local.js';
import { FFMPEG, run } from './video.js';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(here, 'scripts', 'smooth_clip.py');
const MODEL = path.join(here, 'models', 'rife-4.25.onnx');

// Whether this computer has what it takes.
export const canSmooth = () => fs.existsSync(narratorPython());

// Returns { moving, repeated, drawn, led, uneven, closer, pace }: how many pictures should show something new, how many of them come too
// early or too late, how many were drawn, how uneven the movement was and is, how much closer everything has come, and how much moves by
// itself at any time, see the script. target, a clip
// without sound, is only written when some were drawn. times: how many times as many pictures a second it gets. walks: the camera walks in
// it, and does so at an even pace afterwards. ways: a film of where everything was in the pictures around those in between, when a 3D stage
// can tell that. exact: the clip was made out of that stage itself. Null when nothing here can do it.
export async function smoothClip(clip, target, { times = 1, walks = false, ways = null, exact = false } = {}) {
  if (!canSmooth()) return null;
  const look = async (model) => {
    const { width, height, fps } = await probe(clip);
    const told = ways && fs.existsSync(ways) ? { file: ways, ...await probe(ways) } : null;
    return JSON.parse((await output(narratorPython(), [SCRIPT], JSON.stringify({ clip, target, times, walks, ways: told, exact, width, height, fps, model, ffmpeg: FFMPEG() }))).trim().split('\n').pop());
  };
  try {
    return await look(MODEL);
  } catch (err) {
    console.error(err);
    fs.rmSync(target, { force: true });
    // Without the drawing it can still be told that the movement stutters, so that somebody can read it next to the clip.
    return look(null).catch(() => null);
  }
}

// How many pictures a second a film gets: twice as many as the video model makes, as soon as one of its clips has them. A video from
// before that stays as it was. rates: how many every clip has, or null for a painted picture.
export const filmRate = (rates) => (rates.some((r) => r > FILM.fps * 1.5) ? FILM.fps * 2 : FILM.fps);

// The same for a clip that is used the way it is, with its sound. The colours stay in the system of the video model, see NEWER in film.js.
export async function smoothInPlace(clip, { times = 1 } = {}) {
  const [even, done] = [`${clip}.mkv`, `${clip}.smooth.mp4`];
  try {
    const found = await smoothClip(clip, even, { times });
    if (!found?.drawn) return found;
    await run(FFMPEG(), [...quiet, '-i', even, '-i', clip, '-map', '0:v', '-map', '1:a?', '-vf', `scale=out_color_matrix=bt601:out_range=tv:${EXACT},format=yuv420p`, ...await videoCodec('master'), '-c:a', 'copy', '-movflags', '+faststart', done], { timeoutMs: 600000 });
    fs.renameSync(done, clip);
    return found;
  } catch (err) {
    console.error(err); // the clip as it was filmed is still there
    return null;
  } finally {
    for (const file of [even, done]) fs.rmSync(file, { force: true });
  }
}
