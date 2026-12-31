// How a story is built, in things that can be counted, and which of them somebody's liked videos have more often than the disliked ones. So
// the app can learn a taste in telling without asking an AI what it thinks. It counts what a person said, and with few videos it says so.
import { content, howMany, shared } from '../production/words.js';
import { cleanLines, KINDS, kindOf } from './rules.js';
import { whatWorked } from './results.js';

const TROUBLE = /\b(but|not|no|never|only|must|has to|had to|can't|cannot|won't|didn't|don't|nobody|wrong|lost|broke|broken|forgot|stole|stuck|fell|gone|illegal|forbidden|banned|allowed)\b/i;
const SPOKEN = /"[^"]+"/;
const EVERY_TOWN = /\b(in this )?town\b/gi;
const middle = (list) => { const s = [...list].sort((a, b) => a - b); return s[s.length >> 1]; };

// Every trait: what it is called, what a story has of it (null when that says nothing in this kind of video), how that is said to a person,
// and what the writer is told when somebody likes it better. No wish has an example in it, because Gemma copies examples.
export const TRAITS = {
  opening: {
    name: 'How it begins',
    of: ({ texts: [first] }) => (first.includes('?') ? 'a question' : /^"/.test(first) ? 'somebody speaks' : TROUBLE.test(first.replace(EVERY_TOWN, ' ')) ? 'something is wrong or forbidden' : 'something simply happens'),
    said: { 'a question': 'begin with a question', 'somebody speaks': 'begin with somebody who speaks', 'something is wrong or forbidden': 'begin with something wrong or forbidden', 'something simply happens': 'begin with something that simply happens' },
    wish: { 'a question': 'Let the first line be a question that somebody in the story asks.', 'somebody speaks': 'Begin with somebody who says something.', 'something is wrong or forbidden': 'Let the first line say what is wrong or forbidden.', 'something simply happens': 'Let the first line simply say the strange thing that happens, as if it were normal.' },
  },
  pace: {
    name: 'How fast it is told', part: 'editing',
    of({ kind, words, seconds }) {
      if (!seconds || !KINDS[kind].pace[0]) return null; // nobody narrates there
      const [least, most] = KINDS[kind].pace;
      const at = (words / seconds - least) / (most - least);
      return at < 1 / 3 ? 'calm' : at > 2 / 3 ? 'quick' : 'in between';
    },
    said: { 'calm': 'are told calmly', 'quick': 'are told quickly', 'in between': 'are told neither quickly nor slowly' },
    wish: { calm: 'Use few words, and leave room between the lines.', quick: 'Tell it quickly, with hardly a pause.', 'in between': 'Tell it neither quickly nor slowly.' },
  },
  length: {
    name: 'How long the lines are',
    of: ({ texts }) => { const n = middle(texts.map(howMany)); return n <= 6 ? 'short lines' : n >= 10 ? 'long lines' : 'medium lines'; },
    said: { 'short lines': 'have short lines', 'long lines': 'have long lines', 'medium lines': 'have lines of medium length' },
    wish: { 'short lines': 'Most lines have six words or fewer.', 'long lines': 'Let the lines be whole, flowing sentences.', 'medium lines': 'Most lines have seven to nine words.' },
  },
  talk: {
    name: 'Who tells it',
    of: ({ kind, texts }) => (KINDS[kind].talks ? null : texts.filter((t) => SPOKEN.test(t)).length >= texts.length / 5 ? 'the characters talk' : 'only the narrator tells'),
    said: { 'the characters talk': 'let the characters talk', 'only the narrator tells': 'leave the telling to the narrator' },
    wish: { 'the characters talk': 'Let the characters say something themselves in at least every fifth line.', 'only the narrator tells': 'Let the narrator tell nearly everything.' },
  },
  end: {
    name: 'How it ends',
    of({ texts }) {
      if (texts.length < 6) return null;
      const bare = (list) => list.join(' ').replace(EVERY_TOWN, ' ');
      return shared(bare(texts.slice(-2)), bare(texts.slice(0, Math.ceil(texts.length / 3)))).length ? 'with something from the beginning' : 'with something new';
    },
    said: { 'with something from the beginning': 'end with something from the beginning', 'with something new': 'end with something new' },
    wish: { 'with something from the beginning': 'Let something from the beginning come back in the last two lines.', 'with something new': 'End with something that nobody has seen before in the story.' },
  },
  last: {
    name: 'The last line',
    of: ({ texts }) => (texts.length < 4 ? null : howMany(texts.at(-1)) <= 6 ? 'very short' : 'a whole sentence'),
    said: { 'very short': 'have a very short last line', 'a whole sentence': 'end with a whole sentence' },
    wish: { 'very short': 'The last line has six words or fewer.', 'a whole sentence': 'Let the last line be a whole sentence.' },
  },
};

// { opening: 'a question', pace: 'calm', … } without the ones that say nothing here. Null for a video without words.
export function traitsOf({ mode, lines, seconds = 0 }) {
  const kind = kindOf(mode);
  const texts = cleanLines(lines).map((l) => l.text).filter((t) => content(t).size || howMany(t));
  if (!texts.length) return null;
  const story = { kind, texts, seconds, words: texts.reduce((n, t) => n + howMany(t), 0) };
  return Object.fromEntries(Object.entries(TRAITS).map(([id, t]) => [id, t.of(story)]).filter(([, choice]) => choice));
}

// judged: [{ liked: true or false, weight, traits }], with liked what a person said, how much that says (1 for a verdict on a whole video)
// and what traitsOf gave when they said it. Give it one kind of video at a time, because what is right for the town is wrong for a quiet
// film. Gives one entry for every trait that is known:
//   { id, name, part, best, says, wish, all: [{ choice, liked, of, share, enough }] }
// best and wish are null until two choices have enough judged videos and differ clearly. says is for the person, wish for the writer.
export function likedTraits(judged) {
  const known = judged.filter((v) => typeof v.liked === 'boolean' && v.traits);
  return Object.entries(TRAITS).map(([id, { name, part = 'story', said, wish }]) => {
    const { all, best, next } = whatWorked(known.map(({ liked, weight, traits }) => ({ choice: Object.hasOwn(said, traits[id] ?? '') ? traits[id] : null, liked, weight })));
    const count = (choice) => { const c = all.find((x) => x.choice === choice); return `${c.liked} of ${c.of}`; };
    const says = best ? `You liked ${count(best)} stories that ${said[best]}, and ${count(next)} that ${said[next]}.` : `${name}: too few judged videos to say yet.`;
    return { id, name, part, best, says, wish: best && wish[best], all };
  }).filter((t) => t.all.length);
}
