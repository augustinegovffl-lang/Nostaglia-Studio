// Stage 8, the sound and narration director. Every line gets a direction, all lines are said in one take, and the take is measured:
// a voice that never changes is the first thing that makes people leave.
// Gets the lines and the voice for this kind of video. Gives the recorded lines with the time of every word. What else is heard, real
// recordings of what the plan of a scene names, is chosen in src/heard.js when the film is joined.
import { fault, howMany, scenesAt } from './words.js';

const PACE = { slowest: 1.5, fastest: 4.4 }; // words a second that somebody can still follow
// Less movement than this, from line to line, sounds like reading out loud. Measured on recordings, see pulseOf in src/takes.js.
export const FLAT = { loudness: 1.2, pace: 0.09 };

export default {
  id: 'sound',
  name: 'Sound and narration director',
  gets: 'the lines, how each is said, the voice for this kind of video, and what should be heard in every scene',
  gives: 'every line in one natural take, with the time of every word, and real recordings of the other sounds',
  input: (project) => ({ lines: project.scenes.map((s) => s.narration.trim()) }),
  output: (project, { takes = [] } = {}) => (takes.some(Boolean) ? takes : null),
  check({ lines }, takes) {
    const found = [];
    const silent = lines.map((l, i) => (l && !takes[i] ? i : -1)).filter((i) => i >= 0);
    if (silent.length) found.push(fault(`The line of ${scenesAt(silent)} is not recorded yet.`, { at: silent[0] }));
    takes.forEach((t, i) => {
      if (!t || !lines[i] || howMany(lines[i]) < 4) return;
      const pace = howMany(lines[i]) / t.seconds;
      if (pace > PACE.fastest) found.push(fault(`Line ${i + 1} is said so fast that it is hard to follow.`, { at: i }));
      if (pace < PACE.slowest) found.push(fault(`Line ${i + 1} is said very slowly, with ${t.seconds.toFixed(1)} seconds for ${howMany(lines[i])} words.`, { at: i }));
    });
    const free = takes.filter((t) => t?.by === 'spare').length;
    if (free) found.push(fault(free === takes.filter(Boolean).length ? 'A free voice of this Mac says the lines, and it sounds flat.' : `A free voice of this Mac says ${free} of the lines, so the voice changes.`));
    const pulse = takes.find((t) => t?.pulse)?.pulse;
    if (pulse && pulse.lines > 4 && pulse.loudness < FLAT.loudness && pulse.pace < FLAT.pace) found.push(fault('The voice stays on one tone from the first line to the last. Give the lines directions that differ more, and record it again.'));
    return found;
  },
};
