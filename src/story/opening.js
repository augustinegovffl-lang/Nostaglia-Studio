// The first line: does it make somebody stay? Every kind of video is asked other questions about it.
import { content, howMany, plain, sentence, shared, wordsIn } from '../production/words.js';
import { KINDS, kindOf } from './rules.js';

const GREETS = /^(hi|hey|hello|welcome|today\b|this is (a|the|my) (story|video)|let me |here is |have you ever|did you know|imagine\b|once upon|there (was|once|lived)|one (day|morning|evening|night)\b|meet )/i;
// The same where the viewer meets somebody. "Hey. Do I know you?" is said to whoever stands there, and "Hey guys" is not.
const TO_VIEWERS = /^((hi|hey|hello|welcome)\b[\s,!.]*(guys|everybody|everyone|folks|friends|viewers|all\b|back\b|to (my|the|another)\b)|today,? (i|we)\b|this is (a|the|my) (story|video)|let me (tell|show) you (a|the|about|how|why|what)\b|here is (a|the|my) (story|video)|here is (how|why|what)\b|have you ever|did you know|imagine\b|once upon|there (was|lived)|one (day|morning|evening|night)\b|meet )/i;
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
      points: 2, sort: 'measured', serious: true, ask: ({ first }) => !isNarration(first) && !TO_VIEWERS.test(first),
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
// The ways to say the same first line, in each kind of video, for the writer. Only the first line changes, so that two versions of a video
// can be compared: everything after it stays. The ways say nothing about what to tell: asked for "a law that forbids something", the real
// Gemma thought up a law that the story doesn't have.
export const SHAPES = {
  town: ['as a law that everybody keeps', 'as what happens to whoever does it', 'as what every child here learns first', 'as something that visitors never believe', 'in as few words as possible'],
  cartoon: ['who got which job', 'the one thing that somebody can never resist', 'what somebody should have known before', 'the calm right after the first mistake', 'in as few words as possible'],
  gaming: ['a half name, because they do not trust their eyes', 'a very short question', 'the one small thing that they recognise first', 'a word, a pause and another word', 'in as few words as possible'],
  pov: ['with the most exact thing that the story has', 'as what they did every single time', 'as what they did not know yet', 'as the second right before it happened', 'in as few words as possible'],
  cinematic: ['the one object that matters most', 'what somebody does with it', 'the place, and what is wrong with it', 'what is not the same as on other days', 'in as few words as possible'],
  custom: ['the strangest thing, without the reason', 'who does it', 'what somebody should have known before', 'the calm right before it goes wrong', 'in as few words as possible'],
};
SHAPES.scenes = SHAPES.gaming;
const TELLS = {
  town: 'Each of them begins with "In this town," and says the same rule as now, dead serious, as if it were normal.',
  gaming: 'The viewer says each of them out loud to the character in front of them. Six words or fewer. Never a narrator, never a memory.',
};
TELLS.scenes = TELLS.gaming;

// The question for whoever writes: Gemma on this Mac, or Claude where somebody switched it on. The story comes first, without numbers, and
// what is wanted comes after it. The other way round, the real Gemma wrote one first line and then the whole story again (4 times of 4).
export function openingPrompt({ mode, lines, count = 5 }) {
  const kind = kindOf(mode);
  const { opening, speaks, name } = KINDS[kind];
  const [first, second, ...rest] = lines.map((l) => String(l.text ?? l).trim());
  return {
    max_tokens: 60 + count * 40, temp: 0.9,
    system: `You write the first line of short vertical videos of the kind "${name}". People scroll on after a second or two, unless the first line makes them need to know what happens next.`,
    user: `A finished story begins with this line:
"${first}"
${second ? `\nAfter it, the story goes on like this:\n${[second, ...rest].map((l) => `- ${l}`).join('\n')}\n` : ''}
Write ${count} other first lines for this story. Each of them takes the place of "${first}"${second ? `, and right behind it comes "${second}"` : '.'} So it has to be true for this story, with nobody and nothing in it that the story does not have.
- ${TELLS[kind] ?? 'Each of them starts in the middle of the story. It never greets, never introduces anybody and never explains the reason.'}
- At most ${Math.floor(opening * speaks)} words, easy to say out loud.
- Each says it in another way: ${SHAPES[kind].join('; ')}.
- Never give away how the story ends. Never use big empty words such as "amazing" or "crazy". No numbers or facts that are not in the story.

Answer with ${count} lines, numbered 1 to ${count}, and nothing else. Do not write the rest of the story again.`,
  };
}
export const readOpenings = (answer, most = 8) => [...new Set([...String(answer ?? '').matchAll(/^[ \t>*#-]*\d+[.):][ \t*]*(.+)$/gm)]
  .map(([, line]) => line.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\*+/g, '').trim().replace(/^"([^"]*)"$/, '$1')).filter((l) => howMany(l) > 0))].slice(0, most);

// Names and numbers that only the last third of a story has. Whoever hears them in the first line knows too much.
const EXACTLY = /\d+|\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand)\b/gi;
const exactly = (text) => {
  const t = text.replace(/\b(Mrs?|Ms|Dr)\. */g, '');
  return new Set([...t.matchAll(EXACTLY), ...t.matchAll(/(?<=[\p{L}\p{N},;:'] )(?!I\b)\p{Lu}\p{L}+/gu)].map(([w]) => w.toLowerCase()));
};
function onlyLate(lines) {
  if (lines.length < 6) return new Set();
  const cut = lines.length - Math.ceil(lines.length / 3);
  const before = new Set(wordsIn(lines.slice(0, cut).join(' ').toLowerCase()));
  return new Set([...exactly(lines.slice(cut).join(' '))].filter((w) => !before.has(w)));
}

// What of the answers really is another first line for this story. The free writer hangs the second line on behind its own, hands back lines
// that the story already has, and sometimes thinks up another rule for the town. Left out: all of that, and what gives the ending away.
const SAID_IN_EVERY_TOWN = /\b(town|every(one|body)?|whoever|always|never|law|rule|illegal|against)\b/gi;
export function realOpenings({ mode, lines }, openings) {
  const tail = wordsIn(lines[1]);
  // Only behind the end of a sentence or a comma, so that no sentence loses its own last words.
  const hung = tail.length > 1 && new RegExp(`(?<=[.!?…,;:]["']?)\\s+["']?${tail.join('[^\\p{L}\\p{N}]+')}[^\\p{L}\\p{N}]*$`, 'iu');
  const late = onlyLate(lines);
  const told = lines.map(plain);
  const copied = (text) => told.includes(text) || (howMany(text) > 3 && told.slice(1).some((l) => ` ${l} `.includes(` ${text} `)));
  const seen = new Set();
  return openings.map((o) => (hung && hung.test(o) ? sentence(o.replace(hung, '').trim().replace(/^"([^"]*)"$/, '$1')) : o)).filter((o) => {
    const text = plain(o);
    if (!text || seen.has(text) || copied(text)) return false;
    seen.add(text);
    if (wordsIn(o.toLowerCase()).some((w) => late.has(w.replace(/'s$/, '')))) return false;
    // A town has one rule. A line without a single word of the story is about another one.
    const about = o.replace(SAID_IN_EVERY_TOWN, ' ');
    return mode !== 'town' || !/^in this town\b/i.test(o) || shared(about, lines.join(' ').replace(SAID_IN_EVERY_TOWN, ' ')).length > 0;
  });
}
