// "In this town" stories: a town with one strange rule, told fast and funny by a kid.
import { cleanCast, WORDS } from '../public/stage-words.js';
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

const TONE = (count, shows) => `You write funny, weird short videos about a town with one strange rule. A bald kid who lives there tells the story quickly, with a straight face, as if all of it is completely normal. It is silly and surprising, never scary, cruel or sad.

A video is a row of ${count} very short shots. Every shot has one sentence of narration and ${shows}.

This is a finished story for another town. Yours has the same shape and rhythm, but never its rule, its events or its jokes:
"In this town, every time you say \\"huss,\\" a new kid pops out of thin air. / So nobody runs. / Nobody plays sports. / The gym teacher just whispers. / The mayor said it once in 1998. / He now has a very full minivan. / Then there's me. / I have basketball tryouts today. / I take one shot. / \\"Huss.\\" / A kid lands on the hoop. / I panic. \\"Huss, huss, huss.\\" / Now there's a full team. / And they all call me Coach. / By lunch, the school is out of chairs. / By dinner, the town is out of pizza. / The mayor yells, \\"Nobody breathe!\\" / The whole town holds its breath. / Then one of the new kids looks up at me. / Takes a deep breath... / And goes... \\"Huss.\\""

Why it works:
- The first line starts with "In this town," and gives the rule: what you do, and the silly thing that then really happens, where everyone can see it.
- The next few lines show how people live with the rule. Each one follows from the rule, and one is about the mayor.
- Then the narrator has an ordinary problem on an ordinary day, and makes one small mistake with the rule.
- Trying to fix it makes it worse. Every line is caused by the line before it. It grows from one person, to the school, to the whole town.
- The mayor shouts an order that ought to end it.
- The last line breaks the rule once more, in the quietest moment, in the worst possible way.

Rules for "line":
- 3 to 10 words, one sentence, easy to say out loud. Short lines are funnier. No explaining, no comments such as "it was chaos".
- Say exact things that somebody does: "He now has a very full minivan" is funny, "everybody was confused" is not.
- When somebody says something out loud, put their words in double quotes at the end of the line. Do this in two to four lines.
- If the rule is about one special word or sound, put it in double quotes every time, starting in the first line.`;
const OWN = "- All characters, places and creatures are your own inventions with their own names. Never use names, characters, logos or places from existing games, shows, films or brands. If the idea names one, invent something new instead.";
const request = (idea, count) => `Write exactly ${count} shots for this strange rule:\nIn this town, ${ruleOf(idea)}`;

// For the 3D looks the writer picks from what the 3D stage can show.
function stagePrompt({ idea, count }) {
  const choices = (key, list) => `- "${key}": ${list.join(', ')}`;
  const system = `${TONE(count, 'one 3D scene that shows the joke')}

You build every scene from these choices. Use only words from the lists, spelled exactly the same.
${choices('set', WORDS.set)}
${choices('camera', WORDS.camera)}
${choices('do', WORDS.do)}
${choices('face', WORDS.face)}
${choices('hold', WORDS.hold)}
${choices('props', WORDS.prop)}

Rules for the scenes:
- "actors": the one, two or three people the line is about, and what each is doing. Their names come from "cast". At most 3.
- "crowd": how many other people are in the background, 0 to 20. Use it when the line is about everybody.
- The scene shows exactly what the line says: the person in the line is an actor, and does that. There are no other things, animals or effects than the ones listed, so write lines that these can show. Never leave a scene empty.
- When the line is about something that is not in the lists, show the person it happens to, with the right face.
- Change the place, camera and action often. Use "close" for a funny face.
- "hold" and "props" are optional. Leave them out when nothing fits.

Rules for "cast":
- First "narrator", the bald kid with two big front teeth and a teal hoodie who tells the story, exactly as below. Then 3 to 6 others. Names are one or two lowercase words with a dash, such as "bus-driver".
- Everyone looks clearly different. Colours are written like "#e8413c".
${choices('hair', WORDS.hair)}
${choices('top', WORDS.top)}
${choices('extras', WORDS.extra)} (none, one or two)
${choices('silly', WORDS.silly)} (a funny face, for the narrator and at most one other)
- "grown" is true for adults.
${OWN}

Answer with JSON only, in exactly this form:
{"title": "...", "mistake": "what the narrator does wrong", "twist": "how the last line breaks the rule again", "cast": {"narrator": {"skin": "#f3c9a2", "hair": "none", "top": "hoodie", "topColour": "#12a5a0", "legs": "#3b3f58", "silly": "teeth", "extras": []}, "bus-driver": {"skin": "#75462c", "hair": "mohican", "hairColour": "#e8413c", "top": "coat", "topColour": "#f2b632", "legs": "#34406b", "extras": ["whistle"], "grown": true}}, "shots": [{"line": "...", "set": "street", "camera": "medium", "actors": [{"who": "narrator", "do": "wave", "face": "happy", "hold": "cake"}], "crowd": 0, "props": ["pigeon"]}]}`;
  return { system, user: request(idea, count) };
}

export function storyPrompt({ idea, count, look }) {
  if (LOOKS[look].stage) return stagePrompt({ idea, count });
  const system = `${TONE(count, 'one picture')}

Rules for "picture":
- One or two sentences: who is there, what they are doing, their expression, and the place. Make the joke visible.
- The picture model remembers nothing between shots, so repeat how a character looks every time, in the same words. Give every character their own hair, skin colour and clothes.
- When the narrator kid is in the picture, write the word NARRATOR instead of describing them. Leave the narrator out of most pictures.
- The style is: ${LOOKS[look].writer ?? LOOKS[look].prompt}. Do not describe any other style.
${OWN}
- No readable words in the picture.

Rules for "motion": one short sentence with one simple, bouncy movement and its sound.

Rules for "narrator": one phrase with the kid's hair, skin colour and clothes, such as "a small girl with two black plaits, brown skin and red dungarees".

Rules for "same": one sentence with only what the town looks like. No people.

Answer with JSON only, in exactly this form:
{"title": "...", "narrator": "...", "same": "...", "shots": [{"title": "...", "picture": "...", "motion": "...", "line": "..."}]}`;
  return { system, user: request(idea, count) };
}

export const ruleOf = (idea) => idea.replace(/^in this town[,:]?\s*/i, '').replace(/[.!?]+$/, '');

// Used only when the AI writer isn't available.
const as = (who, does, face, hold) => ({ who, do: does, face, hold });
const BEATS = [
  [(rule) => `In this town, ${rule}.`, 'the main street of the odd little town, with everyone obeying the rule',
    { set: 'street', camera: 'wide', actors: [as('narrator', 'point', 'calm')], crowd: { count: 12, do: 'dance', face: 'happy' } }],
  [() => 'Nobody knows why. We stopped asking.', 'a crowd shrugging together in the town square',
    { set: 'square', actors: [as('narrator', 'shrug', 'calm')], crowd: { count: 8, do: 'shrug', face: 'calm' } }],
  [() => 'My teacher does it before every lesson.', 'a very serious teacher obeying the rule in front of a class',
    { set: 'classroom', actors: [as('teacher', 'dance', 'calm')] }],
  [() => 'Even the dogs are really good at it.', 'three proud dogs obeying the rule',
    { set: 'street', props: ['dog', 'cat', 'dog'] }],
  [() => 'Then a new kid moved in next door.', 'a cheerful new kid with a huge suitcase outside a crooked house',
    { set: 'street', actors: [as('new-kid', 'wave', 'happy')] }],
  [() => 'And nobody told him about the rule.', 'neighbours staring from their windows in horror at the new kid',
    { set: 'square', crowd: { count: 12, do: 'stand', face: 'shocked' } }],
  [() => 'So he broke it. Before breakfast.', 'the new kid breaking the rule while everyone gasps',
    { set: 'home', actors: [as('new-kid', 'jump', 'happy', 'sandwich')] }],
  [() => 'The whole town went completely silent.', 'a frozen street, with a cup of tea stopped in mid air',
    { set: 'street', crowd: { count: 16, do: 'stand', face: 'shocked' } }],
  [() => 'Then everything started going wrong at once.', 'total silly chaos in the main street',
    { set: 'street', camera: 'high', actors: [as('teacher', 'run', 'scared')], crowd: { count: 16, do: 'panic', face: 'scared' }, props: ['goose'] }],
  [() => 'The mayor hid inside a bin.', 'a small mayor peeking out of a bin',
    { set: 'square', actors: [as('mayor', 'panic', 'scared')], props: ['bin'] }],
  [() => 'But the new kid just smiled.', 'the new kid smiling calmly in the middle of the chaos',
    { set: 'street', camera: 'close', actors: [as('new-kid', 'stand', 'smug')] }],
  [() => 'Because in his town, it was our rule that was illegal.', 'the new kid holding up an enormous blank rule book, and everyone fainting',
    { set: 'square', actors: [as('new-kid', 'cheer', 'smug', 'book')], crowd: { count: 10, do: 'fall', face: 'shocked' } }],
];

export function storyTemplate(idea, count) {
  const beats = count >= BEATS.length ? BEATS : [...BEATS.slice(0, count - 1), BEATS.at(-1)];
  return paceStory(sanitizeScenes(beats.map(([line, visual, stage], i) => ({
    stage,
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

// The kid who tells every story. He looks the same in all of them, so viewers get to know him.
export const STAR = { skin: '#f3c9a2', hair: 'none', top: 'hoodie', topColour: '#12a5a0', legs: '#3b3f58', silly: 'teeth' };
const TEMPLATE_CAST = {
  narrator: STAR,
  'new-kid': { skin: '#ffdcb8', hair: 'fringe', hairColour: '#e6b84f', top: 'stripes', topColour: '#28b07a', legs: '#34406b' },
  teacher: { skin: '#75462c', hair: 'bun', hairColour: '#2b211d', top: 'coat', topColour: '#2f8fe0', legs: '#54505e', extras: ['glasses'], grown: true },
  mayor: { skin: '#f3c9a2', hair: 'none', hairColour: '#8d8d99', top: 'coat', topColour: '#7a3fc4', legs: '#3a3050', extras: ['tiny-hat', 'moustache'], grown: true, wide: true },
};
export const templateCast = () => cleanCast(TEMPLATE_CAST);
