// "In this town" stories: a town with one strange rule, told fast and funny by a kid.
import { LIMITS, LOOKS, sanitizeScenes } from './storyboard.js';

export const RULES = [
  'everyone has to dance before opening a door',
  'the pigeons are in charge of the traffic',
  'you can only whisper on Tuesdays, or your hat grows',
  'every sandwich has to be introduced by name before you eat it',
  'the mayor is a goose, and nobody is allowed to mention it',
  'if you sneeze, you swap shoes with the nearest person',
  'homework is delivered by a very tired ghost',
  'the pavement moves backwards after lunch',
  'you have to wave at every cloud, and they remember if you forget',
  'all the furniture goes for a walk at midnight',
  'birthdays are handed out by lottery',
  'everybody shares one umbrella, and it has opinions',
  'the school bell is a man called Gary, and he takes days off',
  'you must never say the word "soup" after dark',
  'your shadow can call in sick',
  'stairs only work if you compliment them',
  'every dog has a job, and one of them is your teacher',
  'whoever laughs last has to be the bus driver',
  'lost socks come back a year later as adults',
  'the moon has to be switched on by hand, and today it is your turn',
];

const seconds = (words) => words / 2.9;

export function storyPrompt({ idea, count, look }) {
  const system = `You write funny, weird short videos about a town with one strange rule. A kid who lives there tells the story quickly, as if all of it is completely normal. It is silly and surprising, never scary, cruel or sad.

A video is a row of ${count} very short shots. Every shot has one sentence of narration and one picture.

The story, in this order:
1. The first line starts with "In this town," and says the strange rule.
2. Three or four quick, sillier and sillier examples of people living with the rule.
3. One kid the rule goes wrong for.
4. It gets out of hand, and the whole town is in chaos because of the rule.
5. A twist that uses the rule in a way nobody saw coming, and a last line that is a joke or a cliffhanger.

Rules for "line":
- 5 to 10 words, one sentence, easy to say out loud. Exact, odd details are funnier than general ones.

An example of the right tone, for another town. Do not reuse its rule or its jokes:
"In this town, every time you say huss, a new kid pops out of thin air. So nobody runs. The gym teacher just whispers. The mayor said it once in 1998. He now has a very full minivan."

Rules for "picture":
- One or two sentences: who is there, what they are doing, their expression, and the place. Make the joke visible.
- The picture model remembers nothing between shots, so repeat how a character looks every time, in the same words. Give every character their own hair, skin colour and clothes.
- When the narrator kid is in the picture, write the word NARRATOR instead of describing them. Leave the narrator out of most pictures.
- The style is: ${LOOKS[look].writer}. Do not describe any other style.
- All characters, places and creatures are your own inventions with their own names. Never use names, characters, logos or places from existing games, shows, films or brands. If the idea names one, invent something new instead.
- No readable words in the picture.

Rules for "motion": one short sentence with one simple, bouncy movement and its sound.

Rules for "narrator": one phrase with the kid's hair, skin colour and clothes, such as "a small girl with two black plaits, brown skin and red dungarees".

Rules for "same": one sentence with only what the town looks like. No people.

Answer with JSON only, in exactly this form:
{"title": "...", "narrator": "...", "same": "...", "shots": [{"title": "...", "picture": "...", "motion": "...", "line": "..."}]}`;
  return { system, user: `Write exactly ${count} shots for this strange rule:\nIn this town, ${ruleOf(idea)}` };
}

export const ruleOf = (idea) => idea.replace(/^in this town[,:]?\s*/i, '').replace(/[.!?]+$/, '');

// Used only when the AI writer isn't available.
const BEATS = [
  [(rule) => `In this town, ${rule}.`, 'the main street of the odd little town, with everyone obeying the rule'],
  [() => 'Nobody knows why. We stopped asking.', 'a crowd shrugging together in the town square'],
  [() => 'My teacher does it before every lesson.', 'a very serious teacher obeying the rule in front of a class'],
  [() => 'Even the dogs are really good at it.', 'three proud dogs obeying the rule'],
  [() => 'Then a new kid moved in next door.', 'a cheerful new kid with a huge suitcase outside a crooked house'],
  [() => 'And nobody told him about the rule.', 'neighbours staring from their windows in horror at the new kid'],
  [() => 'So he broke it. Before breakfast.', 'the new kid breaking the rule while everyone gasps'],
  [() => 'The whole town went completely silent.', 'a frozen street, with a cup of tea stopped in mid air'],
  [() => 'Then everything started going wrong at once.', 'total silly chaos in the main street'],
  [() => 'The mayor hid inside a bin.', 'a small mayor peeking out of a bin'],
  [() => 'But the new kid just smiled.', 'the new kid smiling calmly in the middle of the chaos'],
  [() => 'Because in his town, it was our rule that was illegal.', 'the new kid holding up an enormous blank rule book, and everyone fainting'],
];

export function storyTemplate(idea, count) {
  const beats = count >= BEATS.length ? BEATS : [...BEATS.slice(0, count - 1), BEATS.at(-1)];
  return paceStory(sanitizeScenes(beats.map(([line, visual], i) => ({
    title: `Shot ${i + 1}`,
    narration: line(ruleOf(idea)),
    visual: `In a funny little town where ${ruleOf(idea)}: ${visual}.`,
    motion: 'Everyone bounces a little. A silly boing.',
  }))));
}

// Short shots. Most are pictures the app moves itself, and only a few use the slow video model.
export function paceStory(scenes, movement = 'few') {
  return scenes.map((s, i) => {
    const words = s.narration.split(/\s+/).filter(Boolean).length;
    return {
      ...s,
      durationSec: Math.min(LIMITS.maxDuration, Math.max(2, Math.ceil(seconds(words)))),
      still: movement === 'none' || (movement === 'few' && i % 6 !== 0),
    };
  });
}
