// Would anybody want to watch this story to the end? An AI that is asked that says yes to almost everything. But how sure it is of its yes is
// different from story to story, and that can be laid next to stories that somebody knows: seventeen finished ones, and ones in which nobody wants
// anything and nothing follows from anything. Between the two lies a limit. It was found with stories, so every story is judged with the limit that
// the other ones give when it is counted how often this is right.
//
// These three are the best of ten questions that the real Gemma answered about 66 stories on 29 December 2026: with them it finds 9 of 10 bad ones and
// calls none of 17 good ones bad. The tenth is the first moon video, a story with a plot whose jokes don't work. That is beyond this judge: it
// tells a list of pictures from a story, and hardly a weak story from a good one. "Does one thing lead to the next?" told nothing, it said yes to all.
import { sureOf } from './judge.js';

const SCROLLS = 'You scroll through short videos on your phone, and you swipe away as soon as something is boring. You hear the words of one video.';
// good: the answer that a story worth watching gets. why: what is said to a person when it gets the other one. wish: what the writer is told then.
export const QUESTIONS = {
  list: {
    ask: 'Is it only a list of things that can be seen, without a story?', good: 'no', why: 'it is only a list of things that can be seen',
    wish: 'The last one was only a list of things that can be seen. Somebody has to want one thing, and what they do about it has to go wrong.',
  },
  friend: {
    ask: 'Would you show this video to a friend?', good: 'yes', why: 'it would not show it to a friend',
    wish: 'Nobody would have shown the last one to a friend. One thing in it has to be so odd, so funny or so touching that somebody wants to tell it to others.',
  },
  watch: {
    ask: 'Would you watch this video to the end?', good: 'yes', why: 'it would swipe on',
    wish: 'Nobody would have watched the last one to its end. Something has to happen that nobody expects, and that still makes sense.',
  },
};
// The question as it is asked. The story stands first, so that a writer which keeps what it has read has to read it only once.
export const questionFor = (id, lines) => ({ system: SCROLLS, user: `The video:\n${lines.map((l) => `- ${l}`).join('\n')}\n\n${QUESTIONS[id].ask} Answer with one word, yes or no.`, temp: 0 });

// How sure it is of the good answer to each question: { list: 3.5, … }. Above zero is likelier than not. Null from a writer that can't say it,
// because its word alone is worth nothing here.
export async function askAbout(ask, lines, { only = Object.keys(QUESTIONS), check = () => {} } = {}) {
  const sure = {};
  for (const id of only) {
    check();
    const said = await sureOf(ask, questionFor(id, lines), ['Yes', 'yes', 'No', 'no']);
    if (!said) return null;
    const yes = Math.max(said[0], said[1]) - Math.max(said[2], said[3]);
    sure[id] = Math.round((QUESTIONS[id].good === 'yes' ? yes : -yes) * 100) / 100;
  }
  return sure;
}

// ---------- The limit between the two ----------
const middle = (list) => { const l = [...list].sort((a, b) => a - b); return l.length % 2 ? l[(l.length - 1) / 2] : (l[l.length / 2 - 1] + l[l.length / 2]) / 2; };
// Where one number tells the good stories from the bad ones best: { limit, half }, or null when it doesn't tell them apart. half: how far a usual
// one of either kind is away from it.
const TELLS = 1.6; // of the good ones and of the bad ones, the shares that it gets right. 1 is by chance and 2 is always
function between(good, bad) {
  const all = [...new Set([...good, ...bad])].sort((a, b) => a - b);
  let best = { right: -1 };
  for (let i = 1; i < all.length; i += 1) {
    const limit = (all[i] + all[i - 1]) / 2;
    const right = good.filter((n) => n > limit).length / good.length + bad.filter((n) => n < limit).length / bad.length;
    // With several that are equally good the widest gap wins, because the next story will not lie exactly where these did.
    if (right > best.right + 1e-9 || (right > best.right - 1e-9 && all[i] - all[i - 1] > best.gap)) best = { right, limit, gap: all[i] - all[i - 1] };
  }
  // A question that hardly tells the two apart would only disturb the others.
  return best.right < TELLS ? null : { limit: best.limit, half: Math.max(0.5, Math.abs(middle(good) - middle(bad)) / 2) };
}
const rulesFrom = (stories, ids) => Object.fromEntries(ids.map((id) => [id, between(...[true, false].map((is) => stories.filter((s) => s.good === is).map((s) => s.sure[id])))]).filter(([, r]) => r));
// From -1 for a list of pictures to 1 for a story that is worth watching: the average of the questions, and none of them can drown the others.
const totalOf = (sure, rules) => { const all = Object.entries(rules).map(([id, { limit, half }]) => Math.max(-1, Math.min(1, (sure[id] - limit) / half))); return all.reduce((n, x) => n + x, 0) / all.length; };

// stories: [{ good: true or false, sure, times }], what askAbout gave for stories that somebody knows. times: as how many stories one counts, 1 when
// left out. Gives { rules, counted, right }: the limits, how many of the bad ones were found and how many of the good ones were called bad, and
// for each story whether it was judged right with the limits of the others.
export function learnFrom(stories, ids = Object.keys(QUESTIONS)) {
  const each = (list) => list.flatMap((s) => Array(s.times ?? 1).fill(s));
  const said = stories.map((s) => { const rules = rulesFrom(each(stories.filter((other) => other !== s)), ids); return Object.keys(rules).length > 0 && totalOf(s.sure, rules) > 0; });
  const right = stories.map((s, i) => s.good === said[i]);
  const rules = rulesFrom(each(stories), ids);
  return { rules: Object.fromEntries(Object.entries(rules).map(([id, r]) => [id, { limit: Math.round(r.limit * 100) / 100, half: Math.round(r.half * 100) / 100 }])), counted: count(stories.map((s, i) => ({ ...s, right: right[i] }))), right };
}
export function count(judged) {
  const many = (list) => list.reduce((n, s) => n + (s.times ?? 1), 0);
  const [good, bad] = [judged.filter((s) => s.good), judged.filter((s) => !s.good)];
  return { found: many(bad.filter((s) => s.right)), bad: many(bad), wrong: many(good.filter((s) => !s.right)), good: many(good) };
}

// ---------- A story that nobody knows yet ----------
// { yes, points, why, wish, sure } or null when it can't be said. points: from 0 to 1, where 0.5 is the limit and 1 a finished story of the usual kind.
export function worthOf(sure, { rules }) {
  if (!sure || !Object.keys(rules).length) return null;
  const total = totalOf(sure, rules);
  // The question that speaks against it most, for the sentence and for the writer.
  const [worst] = Object.entries(rules).sort(([a, x], [b, y]) => (sure[a] - x.limit) / x.half - (sure[b] - y.limit) / y.half)[0];
  return { yes: total > 0, points: Math.round((total + 1) * 50) / 100, ...(total <= 0 && { why: QUESTIONS[worst].why, wish: QUESTIONS[worst].wish }), sure };
}
