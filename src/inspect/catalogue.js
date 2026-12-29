// What is looked for in a finished video, one entry for each kind of fault, and how far the app can tell it at all.
//
//   by       'ruler'    measured in the finished file. Whoever measures it again gets the same number
//            'eyes'     judged by Gemma, which is asked one small question at a time. It can be wrong, and how often was counted
//            'plan'     compared in the plan and in the words, not in the picture
//            'person'   nothing on this Mac can tell it reliably, which was tried. It stays open until somebody has looked
//   part     which of the nine parts of the 100 points it belongs to, see score.js
//   stops    a video that has this does not pass, whatever its points are
//   mistake  what it is noted as when it is made again, see public/review-words.js
//   role     who on the team has to put it right, see src/autopilot/team.js
export const CHECKS = {
  twice: { name: 'Somebody is there twice', by: 'eyes', part: 'character', stops: true, mistake: 'twice', role: 'characters' },
  stranger: { name: 'Somebody nobody planned', by: 'eyes', part: 'character', stops: true, mistake: 'twice', role: 'characters' },
  face: { name: 'The face changes', by: 'eyes', part: 'character', mistake: 'look', role: 'characters' },
  clothes: { name: 'The clothes change', by: 'eyes', part: 'character', mistake: 'look', role: 'characters' },
  proportions: { name: 'Wrong proportions', by: 'person', part: 'animation', mistake: 'look', role: 'characters' },
  hands: { name: 'Deformed hands', by: 'person', part: 'animation', mistake: 'move', role: 'animation' },
  fingers: { name: 'Too many fingers', by: 'person', part: 'animation', mistake: 'move', role: 'animation' },
  limbs: { name: 'Missing arms or legs', by: 'person', part: 'animation', mistake: 'move', role: 'animation' },
  floating: { name: 'Things that float', by: 'person', part: 'animation', mistake: 'move', role: 'animation' },
  gone: { name: 'Something planned is not there', by: 'eyes', part: 'character', mistake: 'twice', role: 'continuity' },
  owner: { name: 'The wrong one has a thing', by: 'plan', part: 'story', mistake: 'twice', role: 'continuity' },
  walking: { name: 'Unnatural walking', by: 'person', part: 'animation', mistake: 'move', role: 'animation' },
  feet: { name: 'Feet that slide', by: 'person', part: 'animation', mistake: 'move', role: 'animation' },
  touch: { name: 'Hands and things that do not really touch', by: 'person', part: 'animation', stops: true, mistake: 'move', role: 'animation' },
  morph: { name: 'Somebody turns into somebody else', by: 'person', part: 'character', stops: true, mistake: 'look', role: 'characters' },
  place: { name: 'The place changes', by: 'person', part: 'look', mistake: 'place', role: 'storyboard' },
  light: { name: 'The light jumps', by: 'ruler', part: 'look', mistake: 'place', role: 'camera' },
  jump: { name: 'The picture jumps or melts away', by: 'ruler', part: 'editing', mistake: 'move', role: 'editor' },
  frozen: { name: 'It stands still or stutters', by: 'ruler', part: 'animation', mistake: 'move', role: 'animation' },
  zoom: { name: 'Only a still picture that gets larger', by: 'ruler', part: 'animation', mistake: 'move', role: 'camera' },
  black: { name: 'Black pictures', by: 'ruler', part: 'look', stops: true, mistake: 'place', role: 'camera' },
  flash: { name: 'Flashing', by: 'ruler', part: 'look', mistake: 'move', role: 'animation' },
  small: { name: 'Words on screen that are hard to read', by: 'ruler', part: 'look', mistake: 'words', role: 'editor' },
  covers: { name: 'Words on top of a face', by: 'ruler', part: 'look', mistake: 'words', role: 'editor' },
  robot: { name: 'A voice like a robot', by: 'ruler', part: 'voice', mistake: 'voice', role: 'sound' },
  said: { name: 'Words that are said wrong', by: 'ruler', part: 'voice', mistake: 'voice', role: 'sound' },
  timing: { name: 'The voice does not fit the pictures', by: 'ruler', part: 'voice', mistake: 'cut', role: 'editor' },
  mix: { name: 'The sound is mixed badly', by: 'ruler', part: 'sound', mistake: 'sound', role: 'sound' },
  mute: { name: 'No sound where somebody should speak', by: 'ruler', part: 'sound', stops: true, mistake: 'voice', role: 'sound' },
  hook: { name: 'A weak first moment', by: 'eyes', part: 'hook', mistake: null, role: 'writer' },
  story: { name: 'A story that is hard to follow', by: 'eyes', part: 'story', mistake: null, role: 'writer' },
  ending: { name: 'An ending that does not satisfy', by: 'eyes', part: 'story', mistake: null, role: 'writer' },
};

// What Gemma's hints are called here, see hintsFrom in src/eyes.js.
export const SEEN_AS = { twice: 'twice', stranger: 'stranger', face: 'face', look: 'clothes', thing: 'gone', gone: 'gone' };

// How often a check was right on scenes that somebody had looked at before: of those with the fault it found "found" of "bad", and of
// those without it it still said something in "wrong" of "good". Counted with known.js on 39 scenes of three finished videos of December
// 2026, with what the real Gemma 3 12B of this Mac answered about three moments of each. "face" was counted earlier, on other pictures.
// Some of these scenes were used to find the right questions, so on new videos it will be a little worse. What is not in here was never
// counted.
export const COUNTED = {
  who: { found: 17, bad: 18, wrong: 1, good: 18 }, // twice and stranger together
  gone: { found: 10, bad: 15, wrong: 1, good: 24 },
  clothes: { found: 2, bad: 7, wrong: 0, good: 19 },
  face: { found: 5, bad: 7, wrong: 0, good: 15 },
};
// The same for one single picture instead of three moments of a clip, which is how a scene is looked at before it is filmed. It finds about
// as much, and it is wrong more often.
export const COUNTED_ONE = { who: { found: 20, bad: 22, wrong: 4, good: 24 }, gone: { found: 12, bad: 17, wrong: 1, good: 36 } };
export const countedFor = (id, { one = false } = {}) => { const name = ['twice', 'stranger'].includes(id) ? 'who' : id; return (one && COUNTED_ONE[name]) || (COUNTED[name] ?? null); };
// How sure an answer of a counted check is, from 0 to 1, for an even mix of good and bad scenes. One more of each is added, so that a small
// number of scenes never makes it certain.
export function sureOf(id, state, how) {
  const c = countedFor(id, how);
  if (!c) return null;
  const [hit, slip] = [(c.found + 1) / (c.bad + 2), (c.wrong + 1) / (c.good + 2)];
  return Math.round((state === 'found' ? hit / (hit + slip) : (1 - slip) / (1 - slip + 1 - hit)) * 100) / 100;
}
