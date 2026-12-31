// The title and the words on the cover, as one pair: together they make somebody press play. On a phone little of it is seen.
import { content, howMany, shared, wordsIn } from '../production/words.js';
import { cleanLines, kindOf, KINDS, VERSION } from './rules.js';

const SEEN = 40; // letters of a title that a phone shows without a tap. A rough number, it changes with the app.
const ON_COVER = 4; // words that can be read on a small cover
const BIG = /\b(amazing|incredible|insane|crazy|unbelievable|epic|ultimate|best|perfect|shocking|viral|must watch|you won't believe|wait for it|gone wrong)\b/i;

// lines: the story, when it is there, to see whether the title is true for it and keeps the ending to itself.
export function checkTitle({ mode, title: given, cover = '', lines: story = [] }) {
  const title = String(given ?? '').trim();
  const texts = cleanLines(story).map((l) => l.text);
  const kind = kindOf(mode);
  const found = [];
  const good = [];
  const look = (ok, yes, text, fix) => (ok ? good.push(yes) : found.push({ text, fix }));
  if (!title) return { rules: VERSION, mode: kind, points: 0, of: 0, findings: [{ text: 'There is no title yet.', fix: 'Write one that names the strangest thing in the story.' }], good };
  look(title.length <= SEEN, `${title.length} letters, short enough for a phone.`, `${title.length} letters. A phone shows about "${title.slice(0, SEEN).replace(/\s+\S*$/, '')}".`, `Keep what matters in the first ${SEEN} letters.`);
  look(!BIG.test(title), 'No empty shouting.', 'It promises something big and says nothing.', 'Name the strange thing itself.');
  look(wordsIn(title).filter((w) => w.length > 2 && w === w.toUpperCase() && /\p{L}/u.test(w)).length < 3, 'Easy to read.', 'Too many words in capital letters.', 'Use capital letters for one word at most.');
  look(content(title).size >= 2, 'It names something exact.', 'It could belong to any video.', 'Name who or what it is about.');
  if (texts.length > 3) {
    const early = texts.slice(0, Math.ceil(texts.length / 2)).join(' ');
    look(shared(title.replace(/\btown\b/gi, ''), texts.join(' ')).length > 0, 'It is about this story.', 'Nothing of the title is in the story.', 'Use a word that the story really has.');
    const known = shared(title, `${early} town`);
    const secret = wordsIn(title).filter((w) => shared(w, texts.slice(-2).join(' ')).some((root) => !known.includes(root)));
    look(!secret.length, 'It keeps the ending to itself.', `It gives away the ending: "${secret.join(', ')}".`, 'Take that word out.');
  }
  if (cover) {
    look(!shared(title, cover).length, 'Title and cover say different things.', `The cover repeats the title: "${shared(title, cover).join(', ')}".`, 'Let the cover say what the title does not.');
    look(howMany(cover) <= ON_COVER, 'The cover can be read at a glance.', `${howMany(cover)} words on the cover are too small to read.`, `Use ${ON_COVER} words or fewer.`);
  }
  if (KINDS[kind].talks) look(!/\b(childhood|nostalgi\w*|memories)\b/i.test(title), 'It shows the feeling and does not name it.', 'It names the feeling.', 'Say who is met, or what they need.');
  return { rules: VERSION, mode: kind, points: good.length, of: good.length + found.length, findings: found, good };
}
