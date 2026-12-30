// Where two scenes of one movement meet in the finished video, and their pictures were not made in the same way. Nothing jumps there, because one begins where
// the other ends, but the grass, the light and everybody's colours are other ones at once, and that is seen like a cut. So one goes over into the other softly:
//   a film of the video AI   the app has drawn that scene too, with the same movement to the same moment. So shortly before it meets a drawn scene the film
//                            changes over into its own drawing, or comes out of it shortly after. The same where a film goes on from another one than the one
//                            that comes before it now
//   two drawn scenes         they only differ when an older version of the app has drawn the first one. Then its last picture melts into the second one
import fs from 'node:fs';
import path from 'node:path';
import { secondsOf } from '../composite/film.js';
import { LIMITS, meets } from '../inspect/joints.js';
import { mediaDir } from '../shot-files.js';
import { drawnClip, goesOnFrom, goesRightOn } from './along.js';

const CHANGES = 0.8; // seconds in which a film goes over into its drawing. Both show the same moment, so nothing is seen twice
const MELTS = 0.25; // seconds in which a last picture melts away. That one stands still, so it has to be gone before anything has moved far
const CUT = 30; // in thousandths of the width: what jumps further is another picture, and nothing makes that one movement, see meetingOf in src/inspect/scene.js

// clips: the one of every scene that comes into the video. Gives what lies over each of them for a moment, for joinFilm in src/film.js.
export async function softly(project, clips) {
  const file = (clip) => path.join(mediaDir(project.id), clip.file);
  const over = clips.map(() => []);
  for (let i = 1; i < clips.length; i += 1) {
    const [a, b] = [clips[i - 1], clips[i]];
    if (!a || !b || !goesRightOn(project, i) || (b.along && goesOnFrom(b, a))) continue;
    const films = [[i - 1, a], [i, b]].filter(([, clip]) => clip.along).map(([n]) => ({ n, drawn: drawnClip(project, project.scenes[n]) }));
    if (films.length && films.every(({ drawn }) => drawn && fs.existsSync(file(drawn)))) {
      for (const { n, drawn } of films) {
        const long = secondsOf(project.scenes[n]);
        const lasts = Math.min(CHANGES, long / 2);
        over[n].push({ file: file(drawn), lasts, ...(n < i ? { from: long - lasts, comes: true } : { from: 0 }) });
      }
      continue;
    }
    const { jump, light } = await meets(file(a), file(b));
    if ((jump > LIMITS.jump[0] || light > LIMITS.light[0]) && !(jump > CUT)) over[i].push({ last: file(a), lasts: MELTS });
  }
  return over;
}
