// Mistakes that are put into copies of a finished video on purpose. So the test of this Mac can say how many mistakes the app finds here, and not
// only that it looks. Every one is something that the picture or the video AI really does wrong, or that went wrong in an earlier video.
import path from 'node:path';
import { FFMPEG, run } from '../video.js';

const n = (v) => v.toFixed(3);
const during = (a, b) => `enable='between(t,${n(a)},${n(b)})'`;

// scenes: [{ from, to, line }]. Everything happens in the longest scene, away from its first and last moment. fps: of the finished video.
// Each gives the options for FFmpeg, or null where this video has no room for it.
const FAULTS = {
  // The app lets a short moment in the dark pass, because in a story a light may go on there.
  black: { name: 'A second of black', make: ({ mid }) => ['-vf', `drawbox=t=fill:color=black:${during(mid - 0.55, mid + 0.55)}`] },
  flash: { name: 'Three white flashes', make: ({ mid, fps }) => ['-vf', [-0.4, 0, 0.4].map((at) => `drawbox=t=fill:color=white:${during(mid + at, mid + at + 1.4 / fps)}`).join(',')] },
  frozen: { name: 'The picture stands still for two seconds', make: ({ from, to, fps }) => { const a = Math.max(from + 0.3, (from + to) / 2 - 1); return ['-vf', `select='not(between(t,${n(a)},${n(Math.min(to - 0.1, a + 2))}))',fps=${fps}`]; } },
  jump: {
    name: 'A piece of another scene in the middle of this one',
    make: ({ mid, other }) => other && ['-filter_complex', `[0:v]split[a][b];[b]trim=${n(other.from + 0.2)}:${n(other.from + 0.9)},setpts=PTS-STARTPTS+${n(mid - 0.35)}/TB[c];[a][c]overlay=eof_action=pass:${during(mid - 0.35, mid + 0.33)}[v]`, '-map', '[v]', '-map', '0:a?'],
  },
  zoom: {
    name: 'A still picture that only gets larger, in place of the filmed scene',
    make: ({ from, to, fps, width, height }) => {
      const frames = Math.round((to - from) * fps);
      return ['-filter_complex', `[0:v]split[a][b];[b]trim=start=${n(from + 0.05)},trim=end_frame=1,scale=${width * 2}:${height * 2},zoompan=z='1+0.18*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=${fps},setpts=PTS-STARTPTS+${n(from)}/TB[c];[a][c]overlay=eof_action=pass:${during(from, to - 0.5 / fps)}[v]`, '-map', '[v]', '-map', '0:a?'];
    },
  },
  mute: { name: 'The voice is missing', make: ({ scenes }) => (scenes.some((s) => s.line) ? ['-an'] : null) },
  mix: { name: 'Far too quiet', make: () => ['-af', 'volume=-20dB'] },
};

// Gives { file, name } for a copy with this mistake, or null.
export async function withFault(id, { file, dir, scenes, fps, width, height }) {
  const long = [...scenes].sort((a, b) => (b.to - b.from) - (a.to - a.from))[0];
  const other = scenes.find((s) => s !== long && s.to - s.from > 1);
  const how = FAULTS[id].make({ ...long, mid: (long.from + long.to) / 2, scenes, other, fps, width, height });
  if (!how) return null;
  const out = path.join(dir, `with-${id}.mp4`);
  const sound = how.includes('-an') ? [] : how.includes('-af') ? ['-c:a', 'aac'] : ['-c:a', 'copy'];
  await run(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', file, ...how, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', ...sound, out]);
  return { file: out, name: FAULTS[id].name };
}
export const FAULT_IDS = Object.keys(FAULTS);
export const faultName = (id) => FAULTS[id].name;

// Two pictures for the second pair of eyes: the same person twice, and the picture as it was painted.
export async function twiceIn(picture, out) {
  await run(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', picture, '-filter_complex', '[0:v]crop=iw/2:ih:iw/4:0,split[a][b];[b]hflip[c];[a][c]hstack', '-frames:v', '1', out]);
  return out;
}
