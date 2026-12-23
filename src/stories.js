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

const OWN = "- All characters, places and creatures are your own inventions with their own names. Never use names, characters, logos or places from existing games, shows, films or brands. If the idea names one, invent something new instead.";

const numbered = (lines) => `The ${lines.length} lines:\n${lines.map((l, i) => `${i + 1}. ${l}`).join('\n')}`;

// The narration of a story is written on its own first. A small model tells much better jokes
// when it doesn't have to think about pictures at the same time.
const EXAMPLES = [
  ['every time you say "huss," a new kid pops out of thin air', ['In this town, every time you say "huss," a new kid pops out of thin air.', 'So nobody runs.', 'Nobody plays sports.', 'The gym teacher just whispers.', 'The mayor said it once in 1998.', 'He now has a very full minivan.', "Then there's me.", 'I have basketball tryouts today.', 'I take one shot.', '"Huss."', 'A kid lands on the hoop.', 'I panic. "Huss, huss, huss."', "Now there's a full team.", 'And they all call me Coach.', 'By lunch, the school is out of chairs.', 'By dinner, the town is out of pizza.', 'The mayor yells, "Nobody breathe!"', 'The whole town holds its breath.', 'Then one of the new kids looks up at me.', 'And goes... "Huss."']],
  ['if you sit down, your chair starts telling everyone your secrets', ['In this town, if you sit down, your chair tells everyone your secrets.', 'So nobody sits.', 'We eat soup standing up.', 'The bus has no seats and one very tired driver.', 'The mayor sat down once, in 2004.', "That's how we know about the wig.", 'Then came my big maths test.', 'Three hours. Standing.', 'My legs went first.', 'I sat down for one second.', 'My chair said, "He eats the glue."', 'The whole class turned around.', 'I grabbed another chair to hide behind.', 'It said, "He also eats the chalk."', 'So I ran home and fell on the sofa.', 'The sofa has known me for nine years.', 'By dinner, it had a microphone.', 'The mayor yelled, "Everybody stay standing!"', 'The whole town stood very still.', 'Then my grandma said, "My knees hurt."']],
];

// A one-minute story has a whole second act: the problem comes home, and every fix fails.
const LONG_EXAMPLE = ['every time you say "huss, huss, huss," a new kid pops out of thin air', ['In this town, every time you say "huss, huss, huss," a new kid pops out of thin air.', 'So nobody runs.', 'Nobody plays sports.', 'The gym teacher just whispers.', 'The mayor said it once in 1998.', 'He now has a very full minivan.', "Then there's me.", 'I have basketball tryouts today.', 'I take one shot.', '"Huss, huss, huss."', 'A kid lands on the hoop.', 'I panic. "Huss, huss, huss!"', "Now there's a full team.", 'And they all call me Coach.', 'So I take them home.', 'My mom opens the door.', 'She closes the door.', 'I make one rule. "Nobody say huss, huss, huss!"', 'A kid lands in the soup.', 'He asks for seconds.', 'So we go to bed.', 'My bed is up fourteen stairs.', '"Huss, huss, huss."', "Now there's a line for my bed.", 'By lunch, the school is out of chairs.', 'The teacher is still calling names on Thursday.', 'By dinner, the town is out of pizza.', 'We all share one olive.', 'The mayor needs a second minivan.', 'So he yells, "Nobody breathe!"', 'The whole town holds its breath.', 'Ten seconds.', 'Twenty seconds.', 'The gym teacher turns purple.', "It's actually working.", 'Then one of the new kids looks up at me.', 'He takes a deep breath.', 'And goes... "Huss, huss, huss."']];

// Funny shorts about whoever is in the user's picture. The star tells it.
const STAR_EXAMPLE = ['my cat Biscuit gets a job at a bank', ['I am a cat, and today I start work at the bank.', 'They gave me a tie.', 'I ate the tie.', 'My first customer wanted some money.', 'I pushed it off the counter.', 'She said, "That was mine."', 'I pushed her pen off too.', 'By ten, I was employee of the month.', 'By noon, I was the manager.', 'I sat on every important paper.', 'Nobody dared to move me.', 'Then a robber ran in.', 'He yelled, "Give me everything!"', 'I looked him straight in the eye.', 'And slowly pushed his bag off the counter.', 'He cried. He apologised. He left.', 'The whole bank cheered.', 'They gave me the key to the vault.', 'I have been asleep in there since Tuesday.', 'Nobody has any money.']];
function starLinesPrompt({ idea, count }) {
  const [wish, lines] = STAR_EXAMPLE;
  const system = `You write the narration of funny, weird short videos about one star, who comes from a picture the user has added. The user says who it is and what should happen. The star tells the story as "I", quickly, with a straight face, as if all of it is completely normal. It is silly and surprising, never cruel or sad.

A finished story:

What should happen: ${wish}
${lines.map((l, i) => `${i + 1}. ${l}`).join('\n')}

Why it works:
- Line 1 says who the star is and what is going on. What the user asked for happens in the first lines, not at the end.
- It works out, in a sillier way than anyone expected. Then something new goes wrong, and the star handles it in the same silly way.
- Every line is caused by the line before it. It keeps getting bigger.
- The last line is a joke that follows from the whole story.

Write a new story for what the user asks, with the same rhythm but with none of the events or jokes of this one.
- 3 to 10 words in a line, easy to say out loud. Short lines are funnier.
- Say exact things that somebody does, never what people feel. No explaining and no comments.
- When somebody else speaks, put their words in double quotes at the end of the line.
- Never use names, characters or places from existing games, shows, films or brands, unless the user named them as the star.

First write one line that starts with "Plan:" and says, in under 50 words, what the star does, how it gets bigger, and what the last joke is. Then write the numbered lines and nothing else.`;
  return { system, user: `What should happen: ${idea}.\nWrite a plan and exactly ${count} lines.` };
}

export function linesPrompt({ idea, count, kind }) {
  if (kind === 'star') return starLinesPrompt({ idea, count });
  const long = count > 28;
  const examples = long ? [LONG_EXAMPLE, EXAMPLES[1]] : EXAMPLES;
  const system = `You write the narration of funny, weird short videos about a town with one strange rule. A bald kid who lives there tells the story quickly, with a straight face, as if all of it is completely normal. It is silly and surprising, never scary, cruel or sad.

Two finished stories:

${examples.map(([rule, lines]) => `Rule: In this town, ${rule}.\n${lines.map((l, i) => `${i + 1}. ${l}`).join('\n')}`).join('\n\n')}

Why they work:
- Line 1 gives the rule. Lines 2 to 6 show exactly how people live with it: what they stopped doing, and what once happened to the mayor.
- Then the kid has one ordinary problem on an ordinary day, and breaks the rule by accident.
- Trying to fix it makes it worse. Every line is caused by the line before it. It grows from one person, to the school, to the whole town.${long ? '\n- The first story is long, so it has a second act: the kid takes the trouble home, and two clever fixes go wrong in two new ways, each with its own joke. Small things from the start come back later, bigger.' : ''}
- The mayor shouts an order that ought to end it, and everybody obeys.
- The last line breaks the rule one more time, in the quietest moment, because of the last person you expect.

Write a new story for the new rule, with the same shape and rhythm but with none of the events or jokes of these two.
- 3 to 10 words in a line, easy to say out loud. Short lines are funnier.
- Say exact things that somebody does, never what people feel: "He now has a very full minivan" is funny, "everybody was confused" is not. No explaining and no comments.
- What the rule makes happen must really happen in the story, again and again, and more each time.
- When somebody speaks, put their words in double quotes at the end of the line.
${OWN}

First write one line that starts with "Plan:" and says, in under 50 words, what the kid's ordinary problem is, how the kid breaks the rule, how the fix makes it worse, and who breaks it in the last line. Then write the numbered lines and nothing else.`;
  return { system, user: `Rule: In this town, ${ruleOf(idea)}.\nWrite a plan and exactly ${count} lines.` };
}

// Then the writer picks, for every line, from what the 3D stage can show.
function stagePrompt({ lines }) {
  const choices = (key, list) => `- "${key}": ${list.join(', ')}`;
  const system = `You choose the pictures for a funny short video about a strange town. The narration is finished. For every numbered line you build one simple 3D scene that shows it. A bald kid, called "narrator", tells the story: "I" and "me" in the lines are the narrator.

You build every scene from these choices. Use only words from the lists, spelled exactly the same.
${choices('set', WORDS.set)}
${choices('camera', WORDS.camera)}
${choices('do', WORDS.do)}
${choices('face', WORDS.face)}
${choices('hold', WORDS.hold)}
${choices('props', WORDS.prop)}

Rules for the scenes:
- "actors": the one, two or three people the line is about, and what each is doing. Their names come from "cast". At most 3.
- When a line is somebody's words, show the one who says them. An animal is never an actor, only a prop.
- "crowd": how many other people are in the background, 0 to 20. Use it when the line is about everybody.
- "props": animals and things that stand in the scene. When a line is about one of them, always put it in, once for each one there should be, up to 4: ["goose", "goose", "goose"].
- "hold": one thing in an actor's hands. Leave out "hold" and "props" when nothing fits.
- The scene shows exactly what the line says. When the line is about something that is not in the lists, show the person it happens to, with the right face. Never leave a scene empty.
- Stay in the same place while the story does, and change the camera and what people do. Use "close" for a funny face and "wide" for many people.

Rules for "cast":
- Everybody in the lines except the narrator, and nobody else: 2 to 6 people. Names are one or two lowercase words with a dash, such as "bus-driver".
- Everyone looks clearly different. Colours are written like "#e8413c".
${choices('hair', WORDS.hair)}
${choices('top', WORDS.top)}
${choices('extras', WORDS.extra)} (none, one or two)
- "grown" is true for adults.

Answer with JSON only, in exactly this form, with one shot for every line, in order, and each shot on one line of text:
{"title": "...", "cast": {"bus-driver": {"skin": "#75462c", "hair": "mohican", "hairColour": "#e8413c", "top": "coat", "topColour": "#f2b632", "legs": "#34406b", "extras": ["whistle"], "grown": true}}, "shots": [
{"line": 1, "set": "street", "camera": "medium", "actors": [{"who": "narrator", "do": "wave", "face": "happy", "hold": "cake"}], "crowd": 0, "props": ["pigeon"]}]}`;
  return { system, user: numbered(lines) };
}

function starPrompt({ look, lines }) {
  const system = `You choose the pictures for a funny short video about one star, who comes from a picture the user has added. The narration is finished. For every numbered line you describe one picture that shows it. The star tells the story: "I" and "me" in the lines are the star.

Rules for "picture":
- One or two sentences: what the star is doing, their expression, who else is there, and the place. Make the joke visible.
- Write STAR for the star, every time, and never describe how the star looks. The picture model copies that from the user's picture.
- The star is in almost every picture. The picture model remembers nothing between shots, so describe the place and everybody else in full every time.
- The style is: ${LOOKS[look].writer ?? LOOKS[look].prompt} Do not describe any other style.
- No readable words in the picture. No famous people, and no characters from existing games, shows, films or brands besides the star.

Rules for "motion": one short sentence with the one movement in this shot and its sound. The star does what the line says.

Rules for "same": one sentence with only what the place looks like. No people.

Answer with JSON only, in exactly this form, with one shot for every line, in order:
{"title": "...", "same": "...", "shots": [{"line": 1, "picture": "...", "motion": "..."}]}`;
  return { system, user: numbered(lines) };
}

export function storyPrompt({ look, lines, kind }) {
  if (LOOKS[look].stage) return stagePrompt({ lines });
  if (kind === 'star') return starPrompt({ look, lines });
  const system = `You choose the pictures for a funny short video about a strange town. The narration is finished. For every numbered line you describe one picture that shows it. A kid tells the story: "I" and "me" in the lines are that kid.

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

Answer with JSON only, in exactly this form, with one shot for every line, in order:
{"title": "...", "narrator": "...", "same": "...", "shots": [{"line": 1, "picture": "...", "motion": "..."}]}`;
  return { system, user: numbered(lines) };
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
