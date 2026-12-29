// What Gemma thinks of a story after hearing only the finished video: whether it would stay after the first line, whether it understood who
// wanted what, and whether the end is one. It is asked about what was really heard, never about the script, and never what it thinks of
// its own work. These are opinions of a small model, so they count as judged and not as measured, and how sure they are is said.
//
// Whatever it reads first it likes more, so everything that is compared is asked in both orders. And it says yes to most questions, so it is
// never asked whether something is good, but which of two it would rather go on with. Whatever it reads last it goes on with: after the lines
// of a story it writes more of them. So every question stands behind what it is about, once more.
import { linesOf } from '../own.js';
import { shapeOf } from '../production/direction.js';
import { listenerPrompt, pairPrompt, readListener } from '../production/screenwriter.js';
import { nextToEachOther } from './findings.js';
import { ladderFor } from './rules.js';

const YES = /\byes\b/i;
const NO = /\bno\b/i;
export const yesOrNo = (answer) => { const text = String(answer ?? '').trim(); const [y, n] = [text.search(YES), text.search(NO)]; return y < 0 && n < 0 ? null : n < 0 || (y >= 0 && y < n); };
const SCROLLS = 'You scroll through short videos on your phone, and you swipe away as soon as something is boring.';
// What it is asked about two sentences, here and in the AI Lab.
export const WHOLE = {
  opening: `${SCROLLS} Two videos begin with these words. Which one do you go on watching?`,
  idea: `${SCROLLS} Two videos are about these things. Which one do you want to see?`,
};

// What was said, sentence by sentence, or scene by scene when it is known when they begin. A line of the script that was heard nearly word for word is
// taken as it is written, because then the rest are slips of the listener ("a littleittle nudge") and would make a good story sound like nonsense.
const NEARLY = 0.7;
export function heardLines(e) {
  if (!e.words?.length) return [];
  if (!e.scenes?.length) return linesOf(e.words).map((l) => l.text);
  return e.scenes.map((s) => {
    const words = e.words.filter((w) => w.start >= s.from - 0.25 && w.start < s.to - 0.25);
    const pairs = s.line && words.length ? nextToEachOther(s.line, words) : [];
    return pairs.length && pairs.filter((p) => p.right).length / pairs.length >= NEARLY ? s.line : words.map((w) => w.text).join(' ');
  }).filter(Boolean);
}

// How likely it is that the answer begins with each of these words, as logarithms, or null from a writer that can't say it. Such a writer is asked
// for that only once, and for the word after that. See which in scripts/write_shots.py.
const onlyWords = new WeakSet();
export async function sureOf(ask, question, words) {
  if (onlyWords.has(ask)) return null;
  const said = await ask({ ...question, which: words, max_tokens: 1 });
  if (Array.isArray(said) && said.length === words.length && said.every(Number.isFinite)) return said;
  onlyWords.add(ask);
  return null;
}

// Which of two it would rather go on with: 'a', 'b', or null when it makes no difference to it. Asked in both orders, because it nearly always
// names whatever it reads first. How likely each answer is tells more than the word: with both orders added up it was right about 41 of 46 pairs of
// whole stories, by its word alone about 20. The word of a writer that can't say how sure it is counts when it is the same in both orders.
// ab, ba: the same question in both orders. names: what it calls the first and the second one.
const LEAST = 1; // how much surer it has to be of one of them
async function chooses(ask, ab, ba, names, most) {
  const first = await sureOf(ask, ab, names);
  const second = first && await sureOf(ask, ba, names);
  if (second) {
    const more = first[0] - first[1] - (second[0] - second[1]);
    return Math.abs(more) < LEAST ? null : more > 0 ? 'a' : 'b';
  }
  const word = async (question) => names.indexOf(new RegExp(`\\b(${names.join('|')})\\b`).exec(String(await ask({ ...question, which: undefined, max_tokens: most }) ?? ''))?.[1]);
  const [x, y] = [await word(ab), await word(ba)];
  return x === 0 && y === 1 ? 'a' : x === 1 && y === 0 ? 'b' : null;
}
// Two first lines, two ideas, or whatever else is said in a sentence.
export function prefers(ask, system, a, b, { name = 'Video', most = 4 } = {}) {
  const asks = /[^.?!]+\?\s*$/.exec(system)?.[0].trim() ?? 'Which one is it?';
  const question = (first, second) => ({ system: `${system}\nAnswer with one number, 1 or 2.`, user: `${name} 1: ${first}\n${name} 2: ${second}\n\n${asks} Answer with one number, 1 or 2.`, temp: 0 });
  return chooses(ask, question(a, b), question(b, a), ['1', '2'], most);
}
// Two whole stories, as lists of lines. With the very words that the writer's own drafts are chosen with, because those were counted.
export function prefersStory(ask, a, b) {
  const [x, y] = [a, b].map((lines) => ({ lines: lines.map((text) => ({ text })) }));
  return chooses(ask, pairPrompt(x, y), pairPrompt(y, x), ['A', 'B'], 4);
}

// A question for yes or no: { yes, sure }. yes: null when it says neither. sure: how much more likely yes is than no, or null when it can't say that.
async function yesNo(ask, question) {
  const said = await sureOf(ask, question, ['Yes', 'yes', 'No', 'no']);
  const sure = said && Math.round((Math.max(said[0], said[1]) - Math.max(said[2], said[3])) * 100) / 100;
  return said ? { yes: sure > 0, sure } : { yes: yesOrNo(await ask({ ...question, max_tokens: 4 })), sure: null };
}

// ask(prompt): the answer of the free writer as text. test: a few seconds of a longer story, which has no end yet. feeling: the feeling that
// it should leave behind, in one word. watch(lines): whether anybody would watch it to the end, see exam.js. talks: the words are only what
// the viewer says to somebody in the picture, so nobody can follow the story by hearing them. only: some of the questions, for whoever counts how
// good the answers are.
export async function judgeStory(e, ask, { story = null, test = false, feeling = null, watch = null, check = () => {}, talks = false, only = talks ? ['curious', 'feeling'] : ['curious', 'listener', 'ending', 'feeling'] } = {}) {
  const lines = heardLines(e);
  if (!lines.length) return { why: 'Nobody says anything in it, so there was no story to hear.' };
  const said = { heard: lines, ...(talks && { why: 'The words are only what the viewer says to somebody. The pictures tell the story, so it is for you to judge.' }) };

  // The first line next to four others, from dull to strong.
  const ladder = only.includes('curious') ? ladderFor(e.mode) : [];
  let points = 0;
  const lost = [];
  for (const other of ladder) {
    check();
    const better = await prefers(ask, WHOLE.opening, `"${lines[0]}"`, `"${other}"`);
    points += better === 'a' ? 1 : better === null ? 0.5 : 0;
    if (better === 'b') lost.push(other);
  }
  if (ladder.length) said.curious = { points, of: ladder.length, yes: points >= ladder.length / 2, why: lost.length ? `it would rather go on with "${lost[0]}"` : `it stays for "${lines[0]}"` };

  check();
  const heard = only.includes('listener') && readListener(await ask(listenerPrompt(lines.map((text) => ({ text })), story)), lines, story);
  if (heard) {
    const { ask: asks } = shapeOf(story);
    // A few seconds can't say how it ends.
    const counts = asks.filter(([key]) => !(test && key === 'change'));
    const unknown = /^(["'(]*)(not (said|clear|stated|mentioned|known|given)|unclear|unknown|nothing|n\/a|none|-|\?)/i;
    said.listener = { answers: heard, of: counts.length, missing: counts.filter(([key]) => !heard[key] || unknown.test(heard[key])).map(([, , , what]) => what), bored: heard.bored };
  } else if (only.includes('listener')) said.why = 'Gemma did not answer the questions about the story.';
  // Of a whole story only. A few seconds of one are a list of pictures for everybody.
  if (watch && !test && !talks && lines.length > 3) said.worth = await watch(lines);

  if (only.includes('ending') && !test && lines.length > 2) {
    check();
    const about = (question) => yesNo(ask, { system: `You hear a short story. ${question} Answer with one word, yes or no.`, user: `The story:\n${lines.map((l) => `- ${l}`).join('\n')}\n\n${question} Answer with one word, yes or no.`, temp: 0 });
    const ends = await about('Is something different at the end than it was at the beginning, because of what happened in between?');
    const stops = await about('Does it just stop in the middle, so that the end is missing?');
    // Only when both answers say the same it counts.
    if (ends.yes !== null && stops.yes !== null && ends.yes !== stops.yes) said.ending = { yes: ends.yes, why: ends.yes ? 'something is different at the end' : 'it just stops, and nothing has changed' };
    if (ends.sure !== null && stops.sure !== null) said.sure = { ends: ends.sure, stops: stops.sure }; // for whoever counts how good these answers are
  }
  if (feeling && only.includes('feeling')) {
    check();
    const left = String(await ask({ system: 'You hear a short story. Which feeling does it leave behind in you? Answer with one word.', user: `The story:\n${lines.join('\n')}\n\nWhich feeling does it leave behind in you? Answer with one word.`, max_tokens: 6, temp: 0 })).toLowerCase().match(/[a-z]+/)?.[0] ?? null;
    said.feeling = left && { wanted: feeling, left, same: sameFeeling(left, feeling) };
  }
  return said;
}

// Words for one feeling. "Warm" and "tender" are close enough.
const FEELINGS = [
  ['funny', 'amused', 'amusement', 'humor', 'humour', 'silly', 'laughter', 'comedy', 'comic', 'hilarious', 'playful'], ['warm', 'warmth', 'tender', 'tenderness', 'love', 'loved', 'cozy', 'comfort', 'touched', 'touching', 'affection', 'kindness', 'heartwarming'],
  ['nostalgic', 'nostalgia', 'wistful', 'longing', 'bittersweet', 'memory', 'melancholy', 'melancholic'], ['sad', 'sadness', 'grief', 'lonely', 'loneliness', 'loss', 'sorrow'],
  ['tense', 'tension', 'suspense', 'suspenseful', 'nervous', 'anxious', 'anxiety', 'fear', 'scared', 'scary', 'dread', 'unease', 'uneasy'], ['curious', 'curiosity', 'mystery', 'mysterious', 'intrigued', 'wonder', 'awe', 'magic', 'magical'],
  ['happy', 'happiness', 'joy', 'joyful', 'cheerful', 'delight', 'hope', 'hopeful', 'relief', 'relieved', 'proud', 'pride', 'triumph', 'triumphant'],
];
export const feelingOf = (word) => FEELINGS.find((all) => all.includes(String(word).toLowerCase()))?.[0] ?? null;
export function sameFeeling(a, b) {
  const [x, y] = [a, ...[b]].map((w) => String(w).toLowerCase().match(/[a-z]+/g)?.map(feelingOf).find(Boolean) ?? null);
  return x && y ? x === y : null;
}
