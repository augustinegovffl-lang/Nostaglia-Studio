// Stage 7, the video editor. Decides how long every scene stays, so that the voice has time and the picture never waits for it.
// Gets the scenes, their voices and the wanted length. Gives when every scene starts and how long it lasts.
import { fault, list } from './words.js';

export const SHORTEST = 1.2; // seconds; less than this is a flash and not a scene
const AIR = 0.35; // seconds that a line needs around it
const round = (n) => Math.round(n * 10) / 10;

// How long a scene has to be for its line: as long as the voice and a little air, within what a clip can be.
export const lengthFor = (spoken, { least = 2, most = 5 } = {}) => Math.min(most, Math.max(least, Math.ceil((spoken + AIR) * 10) / 10));

export default {
  id: 'editor',
  name: 'Video editor',
  gets: 'the scenes, the recorded lines and the length you asked for',
  gives: 'when every scene starts and how long it stays',
  input: (project) => ({ wanted: project.setup?.seconds ?? null, quick: project.options.pace === 'quick' }),
  output: (project, { voices = [] } = {}) => {
    if (!project.scenes.length) return null;
    let at = 0;
    return project.scenes.map((s, i) => {
      const spoken = voices[i] ?? 0;
      // In a quick video a scene is over when its line is. In a calm one the clip plays to its end.
      const seconds = project.options.pace === 'quick' && spoken ? Math.min(s.durationSec, spoken + AIR) : s.durationSec;
      const row = { start: round(at), seconds: round(seconds), spoken: round(spoken), clip: s.durationSec };
      at += seconds;
      return row;
    });
  },
  check({ wanted }, rows) {
    const found = [];
    const late = rows.map((r, i) => (r.spoken > r.clip + 0.05 ? i : -1)).filter((i) => i >= 0);
    if (late.length) found.push(fault(`The voice is longer than the clip in scene ${list(late.map((i) => String(i + 1)))}, so the picture would stand still at the end. Shorten the line, or make the scene longer.`, { at: late[0] }));
    rows.forEach((r, i) => { if (r.seconds < SHORTEST) found.push(fault(`Scene ${i + 1} is only ${r.seconds} seconds long, which is too short to see what happens.`, { at: i })); });
    const all = round(rows.reduce((n, r) => n + r.seconds, 0));
    if (wanted && rows.every((r) => r.spoken) && Math.abs(all - wanted) > Math.max(4, wanted * 0.25)) found.push(fault(`The video is ${all} seconds long, and you asked for about ${wanted}.`));
    return found;
  },
};
