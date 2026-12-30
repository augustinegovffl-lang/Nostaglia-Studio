// A place that is drawn once more keeps the light and the colours of the picture that somebody brought.
//
// Words alone don't do it: on 30 December 2026 a dark red evening came back as a bright green day, twice, also when the picture AI was told to keep it just as
// dark. So the shapes and the lines come from what it has drawn, and how bright everything is, and which colour the light has, comes from their picture. That
// is done by numbers, see sameLight in ../composite/same-light.js. It fits places only: whoever stands in front of a plain background has no such light.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { sameLight } from '../composite/same-light.js';
import { sizeOf } from '../pixels.js';
import { isDrawn } from '../storyboard.js';
import { FFMPEG } from '../video.js';
import { numbersOf, surfaceOf } from './profile.js';

function pixels(args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG(), ['-hide_banner', '-v', 'error', '-y', ...args], { stdio: ['pipe', 'pipe', 'ignore'] });
    const parts = [];
    child.stdout.on('data', (d) => parts.push(d));
    child.stdin.on('error', () => {}); // the exit code says it
    child.on('error', reject);
    child.on('close', (code) => (code ? reject(new Error('The picture could not be read or saved.')) : resolve(Buffer.concat(parts))));
    child.stdin.end(input);
  });
}
// own: their picture. drawn: what was made of it, which is replaced. Gives true when that was done. A flat drawing that becomes a real place gets a light of
// its own, because the plain colours of a drawing would make real grass look painted.
export async function keepLight(own, drawn, options) {
  if (!isDrawn(options)) { const numbers = await numbersOf(own); if (!numbers || surfaceOf(numbers) === 'flat') return false; }
  const { width, height } = await sizeOf(drawn);
  // A wide picture is seen here as the picture AI saw it: the whole height of it, from its middle.
  const read = (file) => pixels(['-i', file, '-frames:v', '1', '-vf', `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=area,crop=${width}:${height},format=rgb24`, '-f', 'rawvideo', '-']);
  const [theirs, now] = [await read(own), await read(drawn)];
  if (theirs.length !== now.length || now.length !== width * height * 3) return false;
  const out = `${drawn}.light.png`;
  await pixels(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${width}x${height}`, '-i', '-', '-frames:v', '1', out], sameLight(theirs, now, width, height));
  fs.renameSync(out, drawn);
  return true;
}
