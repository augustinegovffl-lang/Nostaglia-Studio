// The first line: does it make somebody stay? Every kind of video is asked other questions about it.
import { content, howMany, shared } from '../production/words.js';
import { KINDS } from './rules.js';

const GREETS = /^(hi|hey|hello|welcome|today\b|this is (a|the|my) (story|video)|let me |here is |have you ever|did you know|imagine\b|once upon|there (was|once|lived)|one (day|morning|evening|night)\b|meet )/i;
const EXPLAINS = /\b(because|so that|which means|that is why|that's why|the reason)\b/i;
const EMPTY = /\b(amazing|incredible|insane|crazy|unbelievable|magical|epic|nice|great|beautiful|special|something|things?|stuff|wonderful)\b/i;
const LOOKS_BACK = /\b(i (still )?remember|back then|years ago|when i was|when we were|used to|those days|my childhood|as a (kid|child)|takes me back|growing up)\b/i;
const HAPPENS_TO = /\b(i|we|he|she|they|my|our|his|her|mom|mum|dad|grandma|grandpa|mayor|officer|teacher|police|nobody|everybody|somebody|\w+(man|woman)|the (whole )?town)\b|(?<!^)(?<![.!?"] )\b[A-Z][a-z]+/;
const TROUBLE = /\b(but|not|no|never|only|must|has to|had to|can't|cannot|won't|didn't|don't|rule|wrong|lost|broke|broken|forgot|stole|until|without|too|last|first|except|alone|stuck|fell|gone|costs?)\b/i;
const EXACT = /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|june|july|august|september|october|november|december|christmas)\b|(?<!^)(?<![.!?"] )\b[A-Z][a-z]+/;
export const isNarration = (text) => LOOKS_BACK.test(text);

const seconds = (text, kind) => howMany(text) / KINDS[kind].speaks;

// One question: points it is worth, whether it was measured or is only an impression, and what to do when the answer is no.
//   ask({ first, texts, lines, kind }) gives true, false, or null when that can't be known from here
const ask = {
  soon: (points) => ({
    points, sort: 'measured', ask: ({ first, kind }) => seconds(first, kind) <= KINDS[kind].opening,
    yes: ({ first, kind }) => `The first line is said in about ${seconds(first, kind).toFixed(1)} seconds.`,
    no: ({ first, kind }) => `The first line takes about ${seconds(first, kind).toFixed(1)} seconds. That is long for an opening.`,
    fix: ({ kind }) => `Say it in ${Math.floor(KINDS[kind].opening * KINDS[kind].speaks)} words or fewer.`,
  }),
  atOnce: (points) => ({
    points, sort: 'measured', serious: true, known: true, ask: ({ first }) => !GREETS.test(first.replace(/^["']/, '')),
    yes: 'It starts right in the story, without a greeting.', no: 'It warms up before anything happens.', fix: 'Cut the introduction and start with the strangest thing.',
  }),
  open: (points) => ({
    points, sort: 'judged', ask: ({ first }) => !EXPLAINS.test(first) && !GREETS.test(first),
    yes: 'It leaves a question open.', no: ({ first }) => (GREETS.test(first) ? 'It greets, and nobody has to stay for that.' : 'It explains itself, so nobody has to stay for the answer.'), fix: 'Say the strange thing itself, and give the reason later.',
  }),
  exact: (points) => ({
    points, sort: 'judged', ask: ({ first }) => content(first).size >= 2 && !EMPTY.test(first) && !GREETS.test(first),
    yes: 'It says something exact that can be filmed.', no: 'It uses words that show nothing.', fix: 'Name one thing that a camera could see.',
  }),
};

export const QUESTIONS = {
  // One strange rule, told as if it were normal, and then somebody it hits.
  town: [
    {
      points: 2, sort: 'measured', serious: true, ask: ({ first }) => /^in this town\b/i.test(first) && howMany(first) > 5,
      yes: 'The rule of the town comes in the very first line.', no: 'The first line does not give the rule of the town.', fix: 'Begin with "In this town," and the one strange rule.',
    },
    ask.soon(1), ask.open(1), ask.exact(1),
    {
      points: 1, sort: 'judged', ask: ({ texts }) => texts.length < 2 || texts.slice(1, 3).some((t) => HAPPENS_TO.test(t)),
      yes: 'Right after it we see what the rule does to somebody.', no: 'After the rule, nobody lives with it yet.', fix: 'Let the second or third line show what the rule did to one person.',
    },
  ],
  // Somebody we can like, already in trouble.
  cartoon: [
    ask.atOnce(2), ask.soon(1), ask.exact(1), ask.open(1),
    {
      points: 1, sort: 'judged', ask: ({ texts }) => texts.slice(0, 3).some((t) => TROUBLE.test(t)),
      yes: 'Within three lines we know what can go wrong.', no: 'After three lines nothing can go wrong yet.', fix: 'Give the character a rule, a limit or a mistake in line 2 or 3.',
    },
  ],
  // Nobody narrates. The viewer is there, looks first, and then says very little.
  gaming: [
    {
      points: 2, sort: 'measured', serious: true, ask: ({ first }) => !isNarration(first) && !GREETS.test(first),
      yes: 'It is said to somebody who is there.', no: 'It sounds like a narrator who looks back.', fix: 'Let the viewer speak to the character, here and now.',
    },
    {
      points: 2, sort: 'judged', ask: ({ first }) => /\?|\.\.\.|…|—/.test(first),
      yes: 'It hesitates or asks, like somebody who is not sure of their eyes.', no: 'It is said like a finished sentence, so the surprise is missing.', fix: 'Let them stop in the middle or ask: a half name is stronger than a full greeting.',
    },
    {
      points: 1, sort: 'measured', ask: ({ first }) => howMany(first) <= 6,
      yes: 'It is only a few words.', no: 'It is a long sentence for somebody who is surprised.', fix: 'Use six words or fewer.',
    },
    {
      points: 1, sort: 'measured', ask: ({ lines }) => (lines[0]?.at === undefined ? null : lines[0].at >= 2),
      yes: 'There is time to walk and look before anybody speaks.', no: 'Somebody speaks before the viewer has arrived.', fix: 'Let the first two seconds be steps, hands and the place.',
      open: 'when the first words come',
    },
  ],
  // Somebody who was there, with one exact thing.
  pov: [
    ask.atOnce(2), ask.soon(1),
    { points: 1, sort: 'measured', ask: ({ texts }) => /\b(i|we|my|our|me|us)\b/i.test(texts.slice(0, 2).join(' ')), yes: 'Somebody who was there tells it.', no: 'Nobody says "I" or "we" at the start.', fix: 'Tell it as "I" or "we" from the first line.' },
    { points: 1, sort: 'judged', ask: ({ texts }) => texts.slice(0, 2).some((t) => EXACT.test(t)), yes: 'It has an exact detail: a name, a number or a day.', no: 'It could be anybody\'s memory.', fix: 'Add a name, a price, a day or a street in the first two lines.' },
    ask.open(1),
  ],
  // One thing to look at, and a question nobody answers yet.
  cinematic: [
    ask.atOnce(2), ask.soon(1), ask.open(1), ask.exact(1),
    {
      points: 1, sort: 'judged', ask: ({ texts }) => texts.length < 5 || shared(texts.slice(0, 2).join(' '), texts.slice(-Math.ceil(texts.length / 3)).join(' ')).length > 0,
      yes: 'Something from the opening comes back near the end.', no: 'Nothing from the opening comes back near the end.', fix: 'Choose one object for the first line and let it return in the last lines.',
    },
  ],
  custom: [ask.atOnce(2), ask.soon(1), ask.open(2), ask.exact(1)],
};
QUESTIONS.scenes = QUESTIONS.gaming;

// ---------- Other openings for the same story ----------
// The shapes an opening can have in each kind of video, for the writer. Only the first line changes, so that two versions of a video can
// be compared: everything after it stays.
export const SHAPES = {
  town: ['a law that forbids something everybody does', 'who or what somebody turns into when they do a small everyday thing', 'a chore that has to be done by hand, though nobody ever thinks of it', 'a thing or an animal that has a job or an opinion', 'what happens every time somebody does one small thing'],
  cartoon: ['somebody gets exactly the job that they are worst at', 'one rule that they will surely break', 'the moment right after it went wrong, told calmly', 'a number that is far too big or far too small'],
  gaming: ['a half name, because they do not trust their eyes', 'a very short question', 'one small thing that they recognise first', 'two words, and then nothing'],
  pov: ['a price, a street or a day that only somebody who was there knows', 'what they did every single time', 'the one thing nobody was allowed to do', 'the second right before it happened'],
  cinematic: ['one object that is where it should not be', 'something that somebody does for the last time', 'something that happens at the same hour every day', 'a door, a light or a letter, and nobody knows who it is from'],
  custom: ['the strangest moment, without the reason', 'somebody who does the wrong thing at the wrong time', 'one exact number or name that makes people ask why', 'a rule that is about to be broken'],
};
SHAPES.scenes = SHAPES.gaming;
const TELLS = {
  town: 'It begins with "In this town," and gives the same rule as now, dead serious, as if it were normal.',
  gaming: 'The viewer says it out loud to the character in front of them. Six words or fewer. Never a narrator, never a memory.',
};
TELLS.scenes = TELLS.gaming;

// The question for whoever writes: Gemma on this Mac, or Claude where somebody switched it on.
export function openingPrompt({ mode, lines, count = 5 }) {
  const { opening, speaks, name } = KINDS[mode];
  return {
    max_tokens: 60 + count * 40, temp: 0.9,
    system: `You write the first line of short vertical videos of the kind "${name}". People scroll on after a second or two, unless the first line makes them need to know what happens next.

You get a finished story. Write ${count} other first lines for it. Everything after the first line stays exactly as it is, so a new first line has to lead to line 2 and must be true for this story.
- ${TELLS[mode] ?? 'It starts in the middle of the story. It never greets, never introduces anybody and never explains the reason.'}
- At most ${Math.floor(opening * speaks)} words, easy to say out loud.
- Each of them is built in another way: ${SHAPES[mode].join('; ')}.
- Never give away how the story ends. Never use big empty words such as "amazing" or "crazy". No numbers or facts that are not in the story.

Answer with the numbered lines and nothing else.`,
    user: `The story:\n${lines.map((l, i) => `${i + 1}. ${l.text ?? l}`).join('\n')}`,
  };
}
export const readOpenings = (answer, most = 8) => [...new Set([...String(answer ?? '').matchAll(/^[ \t>*#-]*\d+[.):][ \t*]*(.+)$/gm)]
  .map(([, line]) => line.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\*+/g, '').trim().replace(/^"([^"]*)"$/, '$1')).filter((l) => howMany(l) > 0))].slice(0, most);
