// The stand-in for ComfyUI in a program of its own, for tests in which the app has to start and to end it: main.py becomes this one.
// node fake-engine.mjs <folder> <how long a job takes, in ms> main.py … --port <port>
import { fakeComfy, ffmpeg } from './fake-ai.js';

const [dir, delay, ...rest] = process.argv.slice(2);
process.env.FAKE_COMFY_PORT = rest[rest.indexOf('--port') + 1];
const state = await fakeComfy(dir, { delay: Number(delay) });
// Every scene looks different, and one that is filmed again looks the same as before.
state.film = ({ width, height, num_frames: frames, frame_rate: rate, prompt = '', image, last }, file, given) => {
  const n = [...String(prompt)].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 7);
  const seconds = frames / rate;
  // With a picture for its end as well, it goes from the one to the other.
  if (image && last) {
    const still = (node) => ['-loop', '1', '-framerate', String(rate), '-t', String(seconds), '-i', given(node)];
    ffmpeg(...still(image), ...still(last), '-f', 'lavfi', '-i', `sine=frequency=200:duration=${seconds}`,
      '-filter_complex', `[0:v]scale=${width}:${height},setsar=1[a];[1:v]scale=${width}:${height},setsar=1[b];[a][b]xfade=duration=${(seconds * 0.9).toFixed(3)}:offset=0.05[v]`,
      '-map', '[v]', '-map', '2:a', '-frames:v', String(frames), '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', file);
    return true;
  }
  ffmpeg('-f', 'lavfi', '-i', `testsrc2=s=${width}x${height}:r=24:d=${seconds},hue=h=${(n * 67) % 360}:s=${0.3 + (n % 5) * 0.17}:b=${((n % 7) - 3) * 0.7}${n % 2 ? ',hflip' : ''}`, '-f', 'lavfi', '-i', `sine=frequency=200:duration=${seconds}`,
    '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', file);
  return true;
};
