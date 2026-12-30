// Stage 5, the cinematography director. Decides how close every scene is and how the camera moves, and why.
// Gets the scenes. Gives a size, a movement and a reason for each. Two neighbours in one place are never equally close, because that
// cut looks like a mistake.
import { areSeveral, farOff, fault, howMany, isFaceless, list, scenesAt, sentence } from './words.js';

export const SIZES = { wide: 'from further away', medium: 'from a few steps away', close: 'from very close' };
const SEEN = {
  wide: (who, more) => `Wide shot from further away: the whole place is in view${who ? `, and ${who} ${more ? 'take' : 'takes'} up about a third of the height of the picture` : ''}.`,
  medium: (who, more) => (who ? `Medium shot: ${who} ${more ? 'take' : 'takes'} up about two thirds of the height of the picture.` : 'Medium shot from a few steps away.'),
  close: (who, more, faceless) => (faceless ? `Close-up of ${who}.` : who ? `Close-up of ${who}, whose ${more ? 'faces are' : 'face is'} large and easy to read.` : 'Close-up, so that the one thing that matters is large.'),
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
// How far the camera comes closer or goes back is decided in the edit, see moveOf in cutting.js: a little, with a soft beginning and a soft
// end, so that nothing slides out of the picture. The video AI then hears that the camera stands still. Told "slowly moves closer", it came
// more than twice as close in four seconds, and what the line spoke of was gone (measured in a clip from a Mac, 2026-12-30).
const IN_THE_EDIT = ['push in', 'pull back'];
// motion: what the video AI was told. In a clip from before that, the camera moves by itself.
export const movesInTheEdit = ({ camera }, motion) => IN_THE_EDIT.includes(camera) && String(motion ?? '').includes(MOVES.still);
// What it was told about the camera, in any of the ways there ever were.
const ANY = /\bThe (?:camera|view) (?:slowly |stands |moves |turns |tilts )[^.]*\./;
export const standStill = (motion) => (ANY.test(motion) ? motion.replace(ANY, MOVES.still) : motion);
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

// A picture model paints a room that is "completely dark" as a black picture. In films there is always some light left. Boats that sail
// "in the dark" only sail at night.
const ENDS = '(?=[.,;:!?]|$| (?:and|while|with|as|but|until|after|because|now|again|when|behind|around|next|beside|under|on|at) )';
const DARK = new RegExp(`\\b(?:(?:completely|totally|entirely|fully|utterly|pitch|almost|nearly) (?:dark(?! ?(?:blue|green|red|brown|gr[ae]y))|black${ENDS})|pitch-(?:dark|black)|(?:total|complete|utter|pitch) (?:darkness|blackness)|in (?:the )?darkness)`, 'i');
const LIGHT = /\b(lights?|lit|lamps?|glow\w*|shin\w+|gleam\w*|flicker\w*|moon\w*|stars?|candles?|lanterns?|flames?|fire\w*|torch\w*|flashlights?|headlights?|beams?|rays?|sparks?|sun\w*|dawn|dusk|neon)\b/i;
const OUT = /\b(lights?|lamps?|candles?|lanterns?|flames?|fire|torch\w*|flashlights?|sun)\b[^.,;]{0,24}\b(out|off|gone|dead|broken|dark|black)\b|\b(no|without( any)?|any) (lights?|lamps?|candles?|moon\w*|stars?)\b/gi;
export const isBlack = ({ start = '' }) => DARK.test(start) && !LIGHT.test(start.replace(OUT, ''));

// Who stands far behind the others is small, or the picture AI paints both of them equally large side by side.
export function framing({ size, who = [], start }) {
  const far = farOff(who, start);
  const near = who.filter((w) => !far.includes(w));
  return `${SEEN[size ?? 'medium'](list(near), areSeveral(near), near.length && isFaceless(near, start))}${far.length ? ` ${sentence(`${list(far)} ${areSeveral(far) ? 'are' : 'is'} far away and much smaller`)}` : ''}`;
}
// Through the viewer's own eyes there is no camera, only a head that turns, and somebody who takes one step.
const VIEW = { still: '', 'push in': 'The view moves only a little closer, as with one small step.' };
export const moving = ({ camera }, firstPerson) => (firstPerson ? VIEW[camera] ?? MOVES[camera].replace('The camera', 'The view') : IN_THE_EDIT.includes(camera) ? MOVES.still : MOVES[camera] ?? MOVES.still);

// The words of a scene that was planned while the video AI still made these moves, as it is told today. What somebody wrote themselves stays.
export function inTodaysWords(motion, plan, firstPerson) {
  if (!plan || !IN_THE_EDIT.includes(plan.camera) || !motion) return motion;
  return ['The camera', 'The view'].reduce((text, who) => text.replace(MOVES[plan.camera].replace('The camera', who), moving(plan, firstPerson)), motion);
}
// Whether the camera of a clip moved, whatever it was told. Then the edit adds nothing to it.
export const movedItself = (closer) => !!closer?.length && (Math.max(...closer) > 1.1 || Math.min(...closer) < 0.9);
// Whether the camera of a filmed clip ran somewhere else than planned: { what: 'closer' or 'further', times }, or null. closer: how much
// larger everything becomes from the beginning on, six times a second, see scripts/smooth_clip.py. Cameras that stand still measured between
// 1 and 1.05. Whoever walks along with somebody comes closer to what is behind them, so there nothing is said.
// Somebody who comes up to the viewer grows as well, and the camera has not moved.
const COMES_UP = /\b(?:up to|towards?|closer to|right (?:up )?to|into|straight at) (?:me|us|my face|the (?:camera|viewer|lens))\b/i;
export function ranAway(closer, { camera, action = '', end = '' }, firstPerson) {
  if (!closer?.length || camera === 'follow' || COMES_UP.test(`${action} ${end}`)) return null;
  const [near, far] = [Math.max(...closer), Math.min(...closer)];
  if (near > (firstPerson && camera === 'push in' ? 1.8 : 1.35)) return { what: 'closer', times: near };
  return far < 0.74 ? { what: 'further', times: 1 / far } : null;
}

// Whether somebody jumps from pose to pose instead of moving: nearly everything that moves does so in two or more quick jerks, and stands
// still between them. Gives how many. pace: how far the liveliest tenth of the picture moves by itself, twelve times a second, in thousandths
// of its width, see scripts/smooth_clip.py. In 41 scenes that the video AI has really filmed, this found the one in which a cat did that, and
// nothing else. One is little, so it is only said to somebody who looks, and nothing is filmed again for it.
export function inJerks(pace) {
  if (!(pace?.length > 8)) return 0;
  const [most, all] = [Math.max(...pace), pace.reduce((n, v) => n + v, 0)];
  const liveliest = [...pace].sort((a, b) => b - a).slice(0, Math.round(pace.length / 5)).reduce((n, v) => n + v, 0);
  if (most < 15 || liveliest < 0.7 * all) return 0;
  let [jerks, still] = [0, true];
  for (const v of pace) {
    if (still && v > 0.4 * most) { jerks += 1; still = false; }
    if (v < 0.12 * most) still = true;
  }
  return jerks > 1 ? jerks : 0;
}

const together = (a, b) => a && b && a.place === b.place && a.who.join() === b.who.join();
const OTHER = { wide: 'medium', medium: 'close', close: 'medium' };
const CLOSER = ['wide', 'medium', 'close'];
// Through somebody's own eyes nothing runs along, but a head can walk a step closer.
const INSTEAD = { follow: 'push in', 'pull back': 'still' };
const COUNTS = ['hook', 'turn', 'ending', 'answer', 'gift', 'price', 'worse', 'bigger', 'best']; // where a movement says the most
// Puts right what a small model often gets wrong, so that nobody has to ask it again. direction: how this kind of video is filmed, see
// direction.js. Without one, only what is wrong in every video is put right.
export function direct(scenes, direction = null) {
  const moves = (s) => s.camera !== 'still';
  if (direction) {
    const { moves: may, most, first, last } = direction;
    for (const s of scenes) if (!may.includes(s.camera)) s.camera = may.includes(INSTEAD[s.camera]) ? INSTEAD[s.camera] : 'still';
    // The first picture has to be read in half a second.
    if (scenes.length && CLOSER.indexOf(scenes[0].size) < CLOSER.indexOf(first)) scenes[0].size = first;
    if (scenes.length > 2 && last) {
      const end = scenes.at(-1);
      if (last === 'still') end.camera = 'still';
      else if (!moves(end)) Object.assign(end, { camera: last, why: 'to leave them alone with what is different now' });
    }
    // Where everything moves, no movement says anything. The ones that say the least stand still.
    const weight = (s) => (s === scenes.at(-1) ? 2 : COUNTS.includes(s.job) ? 1 : 0);
    const moving = scenes.filter(moves).sort((a, b) => weight(a) - weight(b) || scenes.indexOf(b) - scenes.indexOf(a));
    const many = Math.max(1, Math.round(scenes.length * most));
    for (const s of moving.slice(0, Math.max(0, moving.length - many))) s.camera = 'still';
  }
  scenes.forEach((s, i) => {
    const [before, one] = [scenes[i - 1], scenes[i - 2]];
    if (together(before, s) && before.size === s.size) s.size = OTHER[s.size];
    if (before && one && before.size === s.size && one.size === s.size) s.size = s.size === 'medium' ? (s.who.length > 1 ? 'wide' : 'close') : 'medium';
    if (before?.place === s.place && moves(s) && OPPOSITE[s.camera] === before.camera) s.camera = 'still';
    if (s.camera === 'follow' && !s.who.length) s.camera = 'still';
  });
  return scenes;
}

export default {
  id: 'camera',
  name: 'Cinematography director',
  gets: 'the storyboard',
  gives: 'how close every scene is, how the camera moves, and why',
  input: (project, brief) => ({ scenes: project.scenes.map((s) => s.plan).filter(Boolean), direction: brief?.direction ?? null }),
  output: (project) => (project.scenes.length && project.scenes.every((s) => s.plan) ? project.scenes.map(({ plan: { size, camera, why } }) => ({ size, camera, why })) : null),
  check({ scenes, direction = null }, shots) {
    const found = [];
    shots.forEach(({ size, camera, why }, i) => {
      if (!SIZES[size]) found.push(fault(`Scene ${i + 1} does not say how close it is.`, { at: i }));
      if (camera !== 'still' && howMany(why) < 2) found.push(fault(`The camera moves in scene ${i + 1}, but nobody said why. Say what the movement shows, or let it stand still.`, { at: i }));
      if (together(scenes[i - 1], scenes[i]) && shots[i - 1].size === size) found.push(fault(`Scenes ${i} and ${i + 1} show the same characters in the same place from the same distance, so the cut looks like a mistake. Come closer or go further away.`, { at: i }));
      if (i > 1 && shots[i - 1].size === size && shots[i - 2].size === size) found.push(fault(`Scenes ${i - 1} to ${i + 1} are all equally close. Change one of them.`, { at: i }));
      if (shots[i - 1] && OPPOSITE[camera] === shots[i - 1].camera && scenes[i - 1]?.place === scenes[i]?.place) found.push(fault(`The camera goes one way in scene ${i} and straight back in scene ${i + 1}.`, { at: i }));
      if (scenes[i] && isBlack(scenes[i])) found.push(fault(`Scene ${i + 1} is so dark that its picture would be black. Say what gives a little light there, and what it falls on.`, { at: i }));
    });
    const odd = direction ? shots.map((s, i) => (direction.moves.includes(s.camera) ? -1 : i)).filter((i) => i >= 0) : [];
    if (odd.length) found.push(fault(`In this kind of video the camera does not do "${shots[odd[0]].camera}", as in ${scenesAt(odd)}. Choose one of: ${direction.moves.join(', ')}.`, { at: odd[0] }));
    if (shots.length > 5 && shots.every((s) => s.camera !== 'still')) found.push(fault('The camera moves in every scene, so no movement means anything. Let it stand still in most of them.'));
    return found;
  },
  tell: ({ size, camera, why }) => `${size[0].toUpperCase()}${size.slice(1)}, ${camera === 'still' ? 'the camera stands still' : camera}${why ? `, ${why}` : ''}`,
};
