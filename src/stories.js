// "In this town" stories: a town with one strange rule, told fast and funny by a kid.
import { cleanCast, WORDS } from '../public/stage-words.js';
import { howItSounds } from './delivery.js';
import { READY } from './ready-stories.js';
import { LIMITS, LOOKS, sanitizeScenes, styleWords } from './storyboard.js';

export const RULES = [
  'every time somebody goes "huss, huss, huss," a kid falls out of the sky',
  'everyone has to dance before opening a door',
  'the police are pigeons',
  'you can only whisper on Tuesdays, or your hat grows',
  'every sandwich has to be introduced by name before you eat it',
  'every time you lie, a goose appears',
  'the mayor is a goose, and nobody is allowed to mention it',
  'if you sneeze, you swap shoes with the nearest person',
  'homework is delivered by a very tired ghost',
  'the pavement moves backwards after lunch',
  'you have to wave at every cloud, and they remember if you forget',
  'all the furniture goes for a walk at midnight',
  'birthdays are handed out by lottery',
  'everybody shares one umbrella, and it has opinions',
  'the school bell is a man called Gary, and he takes days off',
  'soup is illegal after dark',
  'your shadow can call in sick',
  'stairs only work if you compliment them',
  'every dog in town has a job',
  'whoever laughs last has to be the bus driver',
  'lost socks come back a year later as adults',
  'the moon has to be switched on by hand, and today it is your turn',
];

const seconds = (words) => words / 2.9;

const OWN = "- All characters, places and creatures are your own inventions with their own names. Never use names, characters, logos or places from existing games, shows, films or brands. If the idea names one, invent something new instead.";

const numbered = (lines) => `The ${lines.length} lines:\n${lines.map((l, i) => `${i + 1}. ${l}`).join('\n')}`;

// The narration of a story is written on its own first. A small model tells much better jokes
// when it doesn't have to think about pictures at the same time.
export const HUSS = 'every time somebody goes "huss, huss, huss," a kid falls out of the sky';
const GOOSE = 'every time you lie, a goose appears';
const EXAMPLES = [
  [HUSS, ['In this town, every time somebody goes "huss, huss, huss," a kid falls out of the sky.', 'So nobody runs.', 'Not even for the bus.', 'The last man who jogged has forty-one sons.', 'I just wanted to feed my rabbit.', '"Patriiick."', 'Patrick did not care.', 'Then a goose stole the cabbage.', 'So I chased it.', 'Through the gym.', 'Through a wedding.', 'Through a wall.', 'And I ran out of breath. "Huss, huss, huss."', 'A kid landed in the wedding cake.', 'He looked at me and said, "Dad?"', 'I said, "I\'m nine."', 'So he helped me chase the goose.', 'And he ran out of breath. "Huss, huss, huss."', 'It rained kids until lunch.', 'The teacher counted them. "Sixty-five... sixty-six..."', '"SIX SEVEN!"', 'The mayor yelled, "Stop doing that!"', 'Then the mayor did it.', 'But I got the cabbage back.', 'The whole town went quiet.', '"Patriiick."', 'Patrick opened his mouth. "Huss, huss, huss."', 'Now we have a rabbit problem.']],
  ['if you sit down, the chair tells everybody your secrets', ['In this town, if you sit down, the chair tells everybody your secrets.', 'So nobody sits.', 'We eat soup standing up.', "The mayor sat down once. That's how we know about the wig.", 'I just wanted to pass my maths test.', 'It was three hours long.', 'My legs started shaking.', 'So I sat down for one second.', 'The chair yelled, "He eats glue!"', 'I said, "It\'s lying."', 'The chair said, "Tuesday. Behind the gym. A whole stick."', 'So I grabbed the chair and ran.', 'Down the hallway.', 'Through the canteen.', 'Through a wall.', 'It kept yelling. "He says goodnight to his shoes!"', 'My teacher ran after me until his legs gave up.', 'He fell on a bench.', 'The bench said, "He can\'t do maths either."', 'The whole school exploded.', 'The mayor yelled, "Everybody stand still!"', 'Nobody moved.', 'Then my grandma said, "My knees hurt."', 'We all yelled, "Grandma, no!"', 'Grandma sat down.', 'The chair said nothing for a very long time.', 'Then it whispered, "She stole the moon."', "And that's why it's so dark here."]],
];

// Jokes that everybody knows right now, retold with our own characters. A story gets offered two of them.
const MEMES = [
  'somebody calls an animal very sweetly, stretching its name, as in "Patriiick", and the animal does not care at all',
  'somebody counts something out loud, it comes to sixty-seven, and everybody yells "SIX SEVEN!"',
  'somebody says "According to a study I just made up," followed by something that helps only them',
  'something enormous happens, and somebody answers with two bored words',
];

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

// The film town has regulars that viewers get to know, so stories should be about them.
const REGULARS = `The town has people that viewers know. Two to five of them are in the story, by name, and each stays who they are:
- Kevin is the kid who tells the story, so he is "I". Everything goes wrong for him.
- Mike is his best friend. He is ridiculously stupid and very sure of himself.
- Dad makes terrible decisions with money.
- Mom takes everything extremely seriously.
- Grandma is sweet, and far too powerful.
- The mayor is corrupt and makes the strange laws.
- Officer Greg gives everybody a ticket for breaking the rule.
- Chad is rich and always showing off.
- Homeless Dave knows everything before it happens, and nobody listens.
The town also has a goose, a rabbit, a dog, a cat, a cow, pigeons and a snail, stairs and a toilet that walk and talk when the rule is about them, a school with a gym and a canteen, a supermarket, a diner, a nightclub, a hospital, a police station, the mayor's office, a park, a town square and a water tower. Let things happen there.
`;

// What somebody is asked who hears only the lines of a finished story, see listenerPrompt in production/screenwriter.js: what the answer is
// kept as, its name, the question, and what is missing when they can't say it.
const HEARS = {
  story: [
    ['rule', 'Rule', 'what is strange in this town?', 'what is strange in this town'], ['want', 'Want', 'what does the kid want?', 'what the kid wants'],
    ['trouble', 'Trouble', 'what goes wrong?', 'what goes wrong'], ['change', 'Change', 'what is different at the end?', 'what is different at the end'],
  ],
  star: [
    ['who', 'Who', 'who tells the story?', 'who tells the story'], ['did', 'Did', 'what do they do?', 'what they do'],
    ['trouble', 'Trouble', 'what goes wrong?', 'what goes wrong'], ['change', 'Change', 'what is different at the end?', 'what is different at the end'],
  ],
};
export const hears = (kind) => HEARS[kind] ?? HEARS.story;

export function linesPrompt({ idea, count, kind, film = false, words = null, memes = [...MEMES].sort(() => Math.random() - 0.5).slice(0, 2) }) {
  if (kind === 'star') return starLinesPrompt({ idea, count });
  // Whoever wants another story for the rule of an example would only get the example again.
  const examples = EXAMPLES.map((e) => (e[0] === ruleOf(idea) ? [GOOSE, READY[GOOSE]] : e));
  const system = `You write the narration of funny, weird short videos about a town with one strange rule. A bald kid who lives there tells the story quickly, with a straight face, as if all of it is completely normal. It is silly and surprising, never scary, cruel or sad.

Two finished stories:

${examples.map(([rule, lines]) => `Rule: In this town, ${rule}.\n${lines.map((l, i) => `${i + 1}. ${l}`).join('\n')}`).join('\n\n')}

Why they work:
- It is one story, not a list of jokes. Every line happens because of the line before it. You could join the lines with "so", "but" or "then".
- Line 1 gives the rule. Two or three lines show how people live with it. Then the kid says one small thing they want: "I just wanted to feed my rabbit."
- Something silly gets in the way, and the kid runs, chases, grabs or falls. That is how the rule gets broken, by accident.
- The first try to fix it makes it worse, and the next one makes it much worse. By the middle, the whole town is in it.
- People and things talk back. The funniest lines are short answers: "Dad?" "I'm nine."
- Most lines are something you can see move: things crash, break, fall from the sky, get stolen, explode or run away.
- At the end it goes quiet, the kid nearly gets the small thing from the start, and then somebody nobody expected breaks the rule. The last line is what the town has to live with now.

Write a new story for the new rule, built the same way but with none of the events, animals or jokes of these two.
- 2 to 9 words in most lines, easy to say out loud. Short lines are funnier.
- Say exact things that somebody does, never what people feel: "The last man who jogged has forty-one sons" is funny, "everybody was confused" is not. No explaining and no comments.
- What the rule makes happen must really happen in the story, at least three times, and bigger each time.
- At least four times somebody speaks, in double quotes at the end of the line. The line says who it is: The mayor yelled, "Stop doing that!" Nobody speaks to say what we already know.
- Everybody is somebody we can picture: the mayor, a teacher, my grandma, a bus driver, a goose. ${film ? 'No other names than the ones below' : 'No made-up names'} and no made-up noises.
- At least one chase, one crash and one thing that goes completely out of control.
- There is not much time, and one short line says what happens if the kid fails.
- Somebody in town hopes that the kid fails, because they get something out of it. They help it along once.
- The end is made of something small that was already there in the first lines, and that nobody thought about.
- If it fits, use one of these jokes in your own way: ${memes.join('; or ')}.
${words ? `- All lines together are ${words.least} to ${words.most} words.\n` : ''}${OWN}
${film ? `\n${REGULARS}` : ''}
First write a plan of nine short lines:
Want: the one small thing the kid wants, and until when.
Lose: what happens if it goes wrong. Something silly that we can see.
Rival: who hopes that the kid fails, and what they get out of it.
Hidden: one small thing that is there from the beginning, and that decides the end.
Trouble: who or what gets in the way, and where the kid runs or falls because of it.
Oops: how that makes the kid break the rule by accident, and what happens right then.
Worse: how the first fix breaks the rule again, bigger.
Chaos: how the whole town ends up in it, and what it looks like from far away.
End: how it goes quiet, how the hidden thing comes back, who breaks the rule last, somebody nobody expected, and the new problem.
Then write the numbered lines and nothing else.`;
  return { system, user: `Rule: In this town, ${ruleOf(idea)}.\nWrite a plan and exactly ${count} lines.` };
}

// ---------- How the kid says every line ----------
// Asked when the story is finished, so that the writer had nothing but the story to think about. A voice from ElevenLabs acts what stands
// in square brackets in front of a line, see takes.js. Every letter of it takes a credit, so it is short.
const TOLD = [
  ['In this town, if you sit down, the chair tells everybody your secrets.', 'calm, as if normal'], ['So nobody sits.', 'dry'], ['I just wanted to pass my maths test.', 'hopeful'],
  ['It was three hours long.', 'tired'], ['So I sat down for one second.', 'whispering'], ['The chair yelled, "He eats glue!"', 'yelling, delighted'], ['I said, "It\'s lying."', 'much too quickly'],
  ['So I grabbed the chair and ran.', 'fast, panicking'], ['Through the canteen.', 'out of breath'], ['Then my grandma said, "My knees hurt."', 'a sweet old lady'], ['The chair said nothing for a very long time.', 'very quiet'],
  ["And that's why it's so dark here.", 'flat'],
];
const LONGEST = 28; // letters of one direction
const short = (say) => (say.length <= LONGEST ? say : say.slice(0, LONGEST + 1).replace(/\s*\S*$/, '').replace(/([,;]|\s+(and|but|or|of|a|an|the|as|if|like|with|to|in|very))+$/, ''));
export const tonePrompt = (lines, kind) => ({
  max_tokens: 40 + lines.length * 12, temp: 0.3,
  system: `You direct the actor who reads a funny story out loud for a short video. He is ${kind === 'star' ? 'the star of the story' : 'a kid who lives in a strange town'}, and tells everything quickly and with a straight face, as if it were completely normal.

For every line, write how he says it, in one to three words:
- The voice rises and falls with the story: hopeful at first, nervous before something goes wrong, out of breath in a chase, very quiet when everybody stops, flat in the last line.
- When somebody else speaks in the line, write how that one sounds.
- Two lines in a row never sound the same. Never write what happens, only how it sounds.

An example. The story:
${TOLD.map(([line], i) => `${i + 1}. ${line}`).join('\n')}

The answer:
${TOLD.map(([, say], i) => `${i + 1}. ${say}`).join('\n')}

Answer in the same form, with one numbered row for every line of the new story, and with nothing else.`,
  user: `The new story:\n${lines.map((l, i) => `${i + 1}. ${l}`).join('\n')}`,
});
// How every line is said, '' for one without a direction. Null when that can't be read.
export function readTones(answer, lines) {
  const tones = lines.map(() => '');
  const letters = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  for (const [, n, text] of String(answer ?? '').matchAll(/^[ \t>*#-]*(\d+)[.):][ \t*]*(.+)$/gm)) {
    const say = howItSounds(short(text.replace(/[[\](){}"“”*_]/g, '').replace(/[.;:]+\s*$/, '').replace(/\s+/g, ' ').trim().toLowerCase()));
    // Some answers only say the line once more.
    if (lines[n - 1] && say && !letters(lines[n - 1]).startsWith(letters(say))) tones[n - 1] = say;
  }
  return tones.filter(Boolean).length < lines.length * 0.6 ? null : tones;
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
- "moment": a big moment that takes over the shot. Give one to every line where something falls, runs, breaks, gets stolen or goes wrong, and to at least a third of all lines. Leave it out for the others.
  crash: the first actor falls out of the sky and hits the ground, or the "big-cake" when that is in props.
  chase: the actors run after the first animal in props and knock everything over.
  wall: the actors burst through a brick wall.
  rain: it rains people, or the first animal in props, until the whole place is full.
  grab: an animal in props snatches what the first actor holds.
  dive: the first actor dives through the air and lands on the animal in props.
  stare: silence, and the camera creeps up to one bored face, of the first animal in props or of the first actor.
  six-seven: everybody does the "six, seven" hands.
  appear: the animals in props pop out of thin air next to the actors.
  door: the first actor opens their front door, sees who is there, and slams it shut.
  launch: an explosion throws the actors high into the sky.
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
{"line": 1, "set": "street", "camera": "medium", "actors": [{"who": "narrator", "do": "wave", "face": "happy"}], "crowd": 6, "props": []},
{"line": 2, "set": "street", "camera": "medium", "moment": "chase", "actors": [{"who": "narrator", "do": "run", "face": "angry"}], "crowd": 0, "props": ["goose"]}]}`;
  return { system, user: numbered(lines) };
}

function starPrompt({ look, lines }) {
  const system = `You choose the pictures for a funny short video about one star, who comes from a picture the user has added. The narration is finished. For every numbered line you describe one picture that shows it. The star tells the story: "I" and "me" in the lines are the star.

Rules for "picture":
- One or two sentences: what the star is doing, their expression, who else is there, and the place. Make the joke visible.
- Write STAR for the star, every time, and never describe how the star looks. The picture model copies that from the user's picture.
- The star is in almost every picture. The picture model remembers nothing between shots, so describe the place and everybody else in full every time.
- The style is: ${styleWords(look)}. Do not describe any other style.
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
- The style is: ${styleWords(look)}. Do not describe any other style.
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
