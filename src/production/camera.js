// Stage 5, the cinematography director. Decides how close every scene is and how the camera moves, and why.
// Gets the scenes. Gives a size, a movement and a reason for each. Two neighbours in one place are never equally close, because that
// cut looks like a mistake.
import { fault, howMany, list } from './words.js';

export const SIZES = { wide: 'from further away', medium: 'from a few steps away', close: 'from very close' };
const SEEN = {
  wide: (who) => `Wide shot from further away: the whole place is in view${who ? `, and ${who} ${/ and /.test(who) ? 'take' : 'takes'} up about a third of the height of the picture` : ''}.`,
  medium: (who) => (who ? `Medium shot: ${who} ${/ and /.test(who) ? 'take' : 'takes'} up about two thirds of the height of the picture.` : 'Medium shot from a few steps away.'),
  close: (who) => (who ? `Close-up of ${who}, whose face is large and easy to read.` : 'Close-up, so that the one thing that matters is large.'),
};
export const MOVES = {
  still: 'The camera stands still.',
  'push in': 'The camera slowly moves closer.',
  'pull back': 'The camera slowly moves back and shows more of the place.',
  'pan left': 'The camera slowly turns to the left.',
  'pan right': 'The camera slowly turns to the right.',
  'tilt up': 'The camera slowly tilts up.',
  'tilt down': 'The camera slowly tilts down.',
  follow: 'The camera moves along with them.',
};
const OPPOSITE = { 'push in': 'pull back', 'pull back': 'push in', 'pan left': 'pan right', 'pan right': 'pan left', 'tilt up': 'tilt down', 'tilt down': 'tilt up' };

// What a writer calls these, in the words that the app knows.
export function cleanSize(word) {
  const w = String(word ?? '').toLowerCase();
  return /wide|long|full|establish/.test(w) ? 'wide' : /medium|mid|waist|knee/.test(w) ? 'medium' : /close|macro|face|detail/.test(w) ? 'close' : 'medium';
}
export function cleanMove(word) {
  const w = String(word ?? '').toLowerCase();
  if (/follow|track|along/.test(w)) return 'follow';
  if (/(push|zoom|dolly|move|come|creep)\w*[ -]?(slowly )?(in|closer|forward)/.test(w)) return 'push in';
  if (/(pull|zoom|dolly|move)\w*[ -]?(slowly )?(back|out|away)/.test(w)) return 'pull back';
  if (/pan|turn/.test(w)) return /left/.test(w) ? 'pan left' : 'pan right';
  if (/tilt|look|rise|crane/.test(w)) return /down/.test(w) ? 'tilt down' : 'tilt up';
  return 'still';
}

export const framing = ({ size, who = [] }) => SEEN[size ?? 'medium'](list(who));
// Through the viewer's own eyes there is no camera, only a head that turns.
export const moving = ({ camera }, firstPerson) => (firstPerson ? (camera === 'still' ? '' : MOVES[camera].replace('The camera', 'The view')) : MOVES[camera] ?? MOVES.still);

const together = (a, b) => a && b && a.place === b.place && a.who.join() === b.who.join();
const OTHER = { wide: 'medium', medium: 'close', close: 'medium' };
// Puts right what a small model often gets wrong, so that nobody has to ask it again.
export function direct(scenes) {
  scenes.forEach((s, i) => {
    const [before, one] = [scenes[i - 1], scenes[i - 2]];
    if (together(before, s) && before.size === s.size) s.size = OTHER[s.size];
    if (before && one && before.size === s.size && one.size === s.size) s.size = s.size === 'medium' ? (s.who.length > 1 ? 'wide' : 'close') : 'medium';
    if (before?.place === s.place && s.camera !== 'still' && OPPOSITE[s.camera] === before.camera) s.camera = 'still';
    if (s.camera === 'follow' && !s.who.length) s.camera = 'still';
  });
  return scenes;
}

export default {
  id: 'camera',
  name: 'Cinematography director',
  gets: 'the storyboard',
  gives: 'how close every scene is, how the camera moves, and why',
  input: (project) => ({ scenes: project.scenes.map((s) => s.plan).filter(Boolean) }),
  output: (project) => (project.scenes.length && project.scenes.every((s) => s.plan) ? project.scenes.map(({ plan: { size, camera, why } }) => ({ size, camera, why })) : null),
  check({ scenes }, shots) {
    const found = [];
    shots.forEach(({ size, camera, why }, i) => {
      if (!SIZES[size]) found.push(fault(`Scene ${i + 1} does not say how close it is.`, { at: i }));
      if (camera !== 'still' && howMany(why) < 2) found.push(fault(`The camera moves in scene ${i + 1}, but nobody said why. Say what the movement shows, or let it stand still.`, { at: i }));
      if (together(scenes[i - 1], scenes[i]) && shots[i - 1].size === size) found.push(fault(`Scenes ${i} and ${i + 1} show the same characters in the same place from the same distance, so the cut looks like a mistake. Come closer or go further away.`, { at: i }));
      if (i > 1 && shots[i - 1].size === size && shots[i - 2].size === size) found.push(fault(`Scenes ${i - 1} to ${i + 1} are all equally close. Change one of them.`, { at: i }));
      if (shots[i - 1] && OPPOSITE[camera] === shots[i - 1].camera && scenes[i - 1]?.place === scenes[i]?.place) found.push(fault(`The camera goes one way in scene ${i} and straight back in scene ${i + 1}.`, { at: i }));
    });
    if (shots.length > 5 && shots.every((s) => s.camera !== 'still')) found.push(fault('The camera moves in every scene, so no movement means anything. Let it stand still in most of them.'));
    return found;
  },
  tell: ({ size, camera, why }) => `${size[0].toUpperCase()}${size.slice(1)}, ${camera === 'still' ? 'the camera stands still' : camera}${why ? `, ${why}` : ''}`,
};
