// Stage 6, the animation director. Turns the action of every scene into what the video model is told: one movement with a beginning
// and an end, in words that only say what does happen.
// Gets the storyboard and the camera. Gives scene.motion.
import { moving } from './camera.js';
import { content, fault, howMany, sentence, withoutNoise } from './words.js';

const LONGEST = { action: 38, each: 5 }; // words for a scene of five seconds
const small = (text) => (/^(I|(Mr|Mrs|Ms|Miss|Dr|Uncle|Aunt|Grandma|Grandpa)\.? [A-Z]\w*|[A-Z][a-z]+'s|[A-Z]{2,})\b/.test(text) ? text : text[0].toLowerCase() + text.slice(1));
export function motionOf(plan, { firstPerson = false, names = [] } = {}) {
  const end = sentence(plan.end);
  const kept = names.some((n) => end.startsWith(n)) ? end : end && small(end);
  return [sentence(plan.action), moving(plan, firstPerson), end && `At the end, ${kept}`, sentence(withoutNoise(plan.sound))].filter(Boolean).join(' ');
}

// A video model shows what it reads, so "she does not fall" makes her fall.
const NEGATIVE = /\b(no|not|never|without|don't|doesn't|didn't|isn't|aren't|won't|can't|cannot|nobody|nothing|stops? \w+ing)\b/i;
// What today's video models often get wrong. The scene is still made, but somebody has to look at it closely.
const HARD = [
  [/\b(hugs?|hugging|embrac\w+|wrestl\w+|carries (him|her|them))\b/i, 'two bodies that hold each other can melt together'],
  [/\b(writes?|writing|types?|typing|reads? (out|the)|signs? (his|her|their|the))\b/i, 'letters come out as scribbles'],
  [/\b(juggl\w+|shuffl\w+|plays? the (piano|guitar|drums|violin)|ties?|knits?|braids?)\b/i, 'fingers that do small things come out wrong'],
  [/\b(turns? into|transforms?|morphs?|shrinks?|grows? (bigger|taller|into))\b/i, 'something that turns into something else looks unreal'],
  [/\b(crowd|dozens|hundreds|everybody|all of them|army)\b/i, 'faces in a crowd fall apart'],
  [/\b(flips?|somersaults?|cartwheels?|spins? around|backflips?)\b/i, 'arms and legs get lost in a flip'],
  [/\b(opens?|closes?|shuts?|slams?) [^.]*\bdoors?\b/i, 'a door can vanish while it moves'],
  [/\b(passes?|hands?|gives?|throws?) (it|him|her|them|the|a|his|their)\b.*\bto\b/i, 'things can vanish on the way from one hand to another'],
];
export const risksOf = (text) => HARD.filter(([words]) => words.test(text)).map(([, why]) => why);
// Filmed on a Mac: a man opened the door of his jeep, climbed out and walked up in five seconds. The door was gone, and he moved in jerks.
const RIDE = '(car|truck|jeep|van|bus|taxi|pickup|wagon|tractor|train|boat)';
const CLIMBS = new RegExp(`\\b(climbs?|gets?|steps?|jumps?) (in|into|out|off)\\b[^.]*\\b${RIDE}\\b|\\b(doors?|${RIDE})\\b[^.]*\\b(climbs?|gets?|steps?|jumps?) (in|out|off)\\b`, 'i');
const steps = (text) => (text.match(/\b(and then|then|after that|before|while|and)\b|[;,]/gi) ?? []).length + 1;
// How many of them fit. In two seconds, two small things that a cat did one after the other became three poses with a jump between them, and its
// face melted in each jump (the third test on the Mac). One movement in the same time went evenly.
const room = (seconds) => (seconds < 2.6 ? 2 : seconds < 3.6 ? 3 : 4);

export default {
  id: 'animation',
  name: 'Animation director',
  gets: 'the storyboard and the camera',
  gives: 'one movement with a beginning and an end for every scene',
  input: (project) => ({ seconds: project.scenes.map((s) => s.durationSec), moves: project.scenes.map((s) => !s.still) }),
  output: (project) => (project.scenes.length && project.scenes.every((s) => s.plan) ? project.scenes.map(({ plan, motion }) => ({ action: plan.action, end: plan.end, motion })) : null),
  check({ seconds = [], moves = [] }, scenes) {
    const found = [];
    scenes.forEach(({ action, end }, i) => {
      if (moves[i] === false) return;
      if (howMany(action) < 3) return found.push(fault(`Nothing moves in scene ${i + 1}. Say in "action" who does what.`, { at: i }));
      const most = Math.round(LONGEST.action * Math.max(0.6, (seconds[i] ?? LONGEST.each) / LONGEST.each));
      if (howMany(action) > most || steps(action) > room(seconds[i] ?? LONGEST.each)) found.push(fault(`Too much happens in scene ${i + 1} for ${seconds[i] ?? LONGEST.each} seconds. Keep the one movement that matters most.`, { at: i }));
      if (CLIMBS.test(action)) found.push(fault(`In scene ${i + 1} somebody climbs in or out, and a video model loses the door and the legs on the way. Let the scene begin when that has already happened.`, { at: i }));
      const no = action.match(NEGATIVE)?.[0] ?? end.match(NEGATIVE)?.[0];
      if (no) found.push(fault(`Scene ${i + 1} says what does not happen ("${no}"), and a video model shows exactly that. Say what happens instead.`, { at: i }));
      if (content(end).size && [...content(end)].every((w) => content(action).has(w))) found.push(fault(`Scene ${i + 1} ends the way it moves. Say in "end" what looks different when the movement is over.`, { at: i }));
      return found;
    });
    return found;
  },
  // Not a mistake, but where somebody has to look twice.
  risks: (scenes) => scenes.flatMap(({ action }, i) => risksOf(action).map((why) => ({ at: i, why }))),
};
