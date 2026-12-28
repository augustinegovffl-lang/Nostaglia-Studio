// Stage 10, the final quality control. What a machine can measure is measured, and everything else waits for a person: no scene
// ever counts as good because it was made without an error.
// Gets the pictures, the clips and the finished file. Gives what was measured, and which scenes somebody still has to look at.
import { fault, list } from './words.js';

export default {
  id: 'final',
  name: 'Final quality control',
  gets: 'every picture and clip, the finished video, and what you said about each scene',
  gives: 'what was measured, and which scenes still wait for you',
  input: (project) => ({ count: project.scenes.length }),
  output: (project, { scenes = null, film = null } = {}) => (scenes?.some((s) => s.made) ? { scenes, film } : null),
  check(_, { scenes, film }) {
    const found = [];
    scenes.forEach((s, i) => {
      for (const what of s.measured ?? []) found.push(fault(`Scene ${i + 1}: ${what}`, { at: i }));
    });
    const at = (state) => scenes.map((s, i) => (s.made && s.state === state ? i : -1)).filter((i) => i >= 0);
    const [wrong, open] = [at('wrong'), at('open')];
    if (wrong.length) found.push(fault(`You said that something is wrong in scene ${list(wrong.map((i) => String(i + 1)))}.`, { at: wrong[0] }));
    if (open.length) found.push(fault(`Nobody has looked at scene ${list(open.map((i) => String(i + 1)))} yet.`, { at: open[0] }));
    for (const what of film?.found ?? []) found.push(fault(`The finished video: ${what}`));
    return found;
  },
};
