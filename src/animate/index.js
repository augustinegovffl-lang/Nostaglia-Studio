// The three ways to bring somebody's own characters to life, for the AI Lab and the Autopilot. They have the same names as in the window "Animate something".
//
//   manual   the files of the library are put into a scene and moved exactly as it says there, see src/composite. No AI has any part in it
//   ai       the video model films the first picture of that scene, and is told in words what happens, see convert.js
//   hybrid   both together: the scene says where everybody is at the beginning and at the end of every clip, and the video model films the way there
import { engineStatus } from '../local.js';
import { whyNotHere } from '../composite/film.js';
import { isComposite } from '../storyboard.js';
import { realIn } from './convert.js';

export const WAYS = {
  manual: { name: 'Your own files, moved', about: 'Your files are moved exactly as the scene says. No AI, so nobody changes and nothing is made up.' },
  ai: { name: 'Animated by the AI', about: 'The video AI gets the first picture of the scene and is told what happens. It moves everything, and can surprise you.' },
  hybrid: { name: 'Both together', about: 'Your scene says where everybody is at the beginning and at the end of each clip, and the video AI films the way between the two pictures.' },
};
// What the video AI needs on this Mac and doesn't find: ['the video model (LTX-2.3)'], or [].
export const lacksForAi = async () => (await engineStatus()).missing.filter((what) => !/picture model/.test(what));

// Why the video AI can't animate this video of own files, in one sentence, or null.
export function whyNotByAi(project) {
  if (!isComposite(project.options)) return 'This only works for a scene that you put together from your own files.';
  const why = project.scenes.map((s) => whyNotHere(project, s)).find(Boolean);
  if (why) return why;
  if (!project.scenes.some((s) => s.composite.things.length)) return 'There is nobody and nothing in this scene that could move.';
  const real = realIn(project);
  return real ? `${real.name} is a real person. The video AI never animates a real person, so only your own files can move here.` : null;
}
export { letTheAi, prepare, shorten, soundOfScene } from './convert.js';
