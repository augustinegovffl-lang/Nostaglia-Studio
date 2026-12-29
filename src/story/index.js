// Looks at a script before anything is made from it. This is what Autopilot, the AI Lab and the page call.
//   checkScript({ mode, lines, seconds })   what the words show, in points and in plain sentences
//   rankOpenings({ mode, lines, seconds }, openings)   which first line does the most of what an opening has to do
//   compareScripts([{ id, mode, lines, … }])   what is different between versions, and which one is stronger
// The points say how much of the craft is there. They never say how many people will watch: nobody has watched it yet.
import { alike, content, howMany, plain, shared } from '../production/words.js';
import { isNarration, QUESTIONS, realOpenings } from './opening.js';
import { cleanLines, KINDS, kindOf, VERSION, WHOLE } from './rules.js';

export { KINDS, MOST, talksIn, VERSION } from './rules.js';
export { openingPrompt, readOpenings, SHAPES } from './opening.js';
export { checkTitle } from './title.js';
export { cutList } from './cuts.js';
export { aboveUsual, readRetention, whatWorked } from './results.js';
export { likedTraits, TRAITS, traitsOf } from './traits.js';

const round = (n, by = 10) => Math.round(n * by) / by;
const say = (text, about) => (typeof text === 'function' ? text(about) : text);
const HOW_SURE = { measured: 0.8, judged: 0.4 }; // an impression counts half as much as something that can be counted

// ---------- The story ----------
// Only four points, because comparing words shows little of a story. Tried on seven good town stories that were damaged on purpose: a dull
// or explained opening was noticed 7 times out of 7, a length that is far off nearly always, but lines in the wrong order only 2 times and
// lines out of another story 1 time. Whether a story makes sense needs somebody who understands it, see the listener in
// src/production/screenwriter.js.
const LINKS = /\b(he|she|they|we|it|him|her|his|them|their|my|our|its|this|that|these|those|so|but|then|because|until|instead|when|before|after|while|now|still|again|also|even|too|another|other|same|both|there)\b/i;
// What is said in every town, and in every opening, comes back by itself.
const USUAL = new Set(['town', 'said', 'yell', 'ask', 'whisper', 'look', 'whole']);
const told = (text) => [...content(text)].filter((w) => !USUAL.has(w)).join(' ');

const comesBack = {
  points: 2, sort: 'judged', serious: true, line: 'last',
  ask({ texts }) {
    const end = told(texts.slice(-2).join(' '));
    return shared(end, told(texts.slice(0, Math.ceil(texts.length * 0.6)).join(' '))).length > 0;
  },
  yes: 'The ending uses something that was there from the beginning.', no: 'Nothing in the last two lines was there before, so the ending comes out of nowhere.',
  fix: 'Build the last line from something small in the first half.',
};
const surprises = {
  points: 1, sort: 'judged', line: 'last', ask: ({ texts }) => alike(texts.at(-1), texts[0]) < 0.8 && !texts.slice(0, -1).some((t) => howMany(t) > 3 && alike(t, texts.at(-1)) > 0.8),
  yes: 'The last line says something new.', no: 'The last line only repeats what we know.', fix: 'Show what is different now.',
};
const loose = (texts) => texts.map((t, i) => (i > 0 && !LINKS.test(t) && !/"/.test(t) && howMany(t) > 3 && !shared(t, texts.slice(Math.max(0, i - 3), i).join(' ')).length ? i : -1)).filter((i) => i > 0);
const holds = {
  points: 1, sort: 'judged', ask: ({ texts }) => loose(texts).length <= Math.max(1, texts.length * 0.25), line: ({ texts }) => loose(texts)[0],
  yes: 'Nearly every line follows from the one before it.', no: ({ texts }) => `${loose(texts).length} lines have nothing to do with the lines before them, so it feels like a list.`, fix: 'Let somebody or something from the line before cause the next one.',
};
const noNarrator = {
  points: 2, sort: 'measured', serious: true, ask: ({ texts }) => !texts.some(isNarration), line: ({ texts }) => texts.findIndex(isNarration),
  yes: 'Nobody explains the feeling. Everything is said between two people.', no: 'One line sounds like a narrator who looks back.', fix: 'Turn it into something that one of them says or does right now.',
};
const STORY = { talk: [noNarrator, { ...comesBack, points: 1, serious: false }, surprises], told: [comesBack, surprises, holds] };

// ---------- The pace ----------
// About when every line is said, when the words are spread over the wanted length.
function times(lines, seconds) {
  const all = lines.reduce((n, l) => n + howMany(l.text) + 1, 0);
  let at = 0;
  return lines.map((l) => {
    const start = l.at ?? at;
    at = start + ((howMany(l.text) + 1) / all) * seconds;
    return round(start);
  });
}
// The lines that bring nothing that was not there before.
function stale(texts) {
  const seen = new Set();
  return texts.map((t, i) => {
    const fresh = [...content(t)].filter((w) => !seen.has(w));
    fresh.forEach((w) => seen.add(w));
    return i > 0 && !fresh.length && howMany(t) > 3;
  });
}
const longest = (list, is) => list.reduce((best, x, i) => {
  if (!is(x, i)) return best;
  let to = i;
  while (to + 1 < list.length && is(list[to + 1], to + 1)) to += 1;
  return to - i + 1 > best.many ? { from: i, many: to - i + 1 } : best;
}, { from: 0, many: 0 });
// Lines of nearly the same length, one after the other: that is what makes a voice sound like one tone.
const evenRun = (texts) => texts.reduce((best, _, i) => {
  let to = i;
  while (to + 1 < texts.length && Math.abs(howMany(texts[to + 1]) - howMany(texts[i])) <= 1) to += 1;
  return to - i + 1 > best.many ? { from: i, many: to - i + 1 } : best;
}, { from: 0, many: 0 });
const EVEN = 7; // The good town stories have up to six.
const lineSeconds = (text, kind) => howMany(text) / KINDS[kind].speaks;

const PACE = [
  {
    points: 2, sort: 'measured', ask: ({ rate, kind }) => rate >= KINDS[kind].pace[0] && rate <= KINDS[kind].pace[1],
    yes: ({ words, seconds }) => `${words} words fit into ${seconds} seconds.`,
    no: ({ words, seconds, kind }) => `${words} words are ${words / seconds < KINDS[kind].pace[0] ? 'too few' : 'too many'} for ${seconds} seconds.`,
    fix: ({ seconds, kind }) => `Aim for ${Math.round(KINDS[kind].pace[0] * seconds)} to ${Math.round(KINDS[kind].pace[1] * seconds)} words.`,
  },
  {
    points: 1, sort: 'measured', ask: ({ texts }) => evenRun(texts).many < EVEN, line: ({ texts }) => evenRun(texts).from,
    yes: 'Short and long lines take turns.', no: ({ texts }) => `${evenRun(texts).many} lines in a row are equally long. Any voice sounds like one tone there.`, fix: 'Break one of them into two or three words, and let another one run on.',
  },
  {
    points: 1, sort: 'measured', ask: ({ texts, kind }) => !texts.some((t) => lineSeconds(t, kind) > KINDS[kind].line), line: ({ texts, kind }) => texts.findIndex((t) => lineSeconds(t, kind) > KINDS[kind].line),
    yes: 'No line is too long to say in one breath.', no: 'One line is too long to say in one breath.', fix: 'Cut it in two.',
  },
  {
    points: 1, sort: 'judged', ask: ({ texts }) => longest(stale(texts), Boolean).many < 2, line: ({ texts }) => longest(stale(texts), Boolean).from,
    yes: 'Something new comes in all the time.', no: 'Two lines in a row bring nothing new.', fix: 'Cut one of them, or let something new happen in it.',
  },
];

// ---------- All of it ----------
function part(id, questions, about) {
  const seen = questions.map((q) => ({ q, is: q.ask(about) }));
  const asked = seen.filter(({ is }) => is !== null);
  const at = (q) => { const line = q.line === 'last' ? about.texts.length - 1 : q.line ? q.line(about) : id === 'hook' ? 0 : null; return line >= 0 ? line : null; };
  const of = asked.reduce((n, { q }) => n + q.points, 0);
  return {
    part: {
      id, points: asked.reduce((n, { q, is }) => n + (is ? q.points : 0), 0), of,
      sure: of ? round(asked.reduce((n, { q }) => n + q.points * HOW_SURE[q.sort], 0) / of, 100) : 0,
      evidence: asked.map(({ q, is }) => ({ text: say(is ? q.yes : q.no, about), line: is ? null : at(q), kind: q.sort, good: is })),
    },
    findings: asked.filter(({ q, is }) => !is && !(q.known && KINDS[about.kind].planned)).map(({ q }) => ({ part: id, text: say(q.no, about), line: at(q), fix: say(q.fix, about), serious: q.serious === true })),
    open: seen.filter(({ is }) => is === null).map(({ q }) => q.open),
  };
}
// Whatever these words can't show. Nobody may give points for it because the script is good.
const NOT_HERE = ['whether it is funny or touching', 'how the voice says it', 'how the pictures, the characters and the movement look', 'how it sounds', 'how many people will watch it'];

// mode: a kind of video, see modes.js. seconds: how long the video should be.
// Gives { rules, mode, seconds, words, parts: [{ id, points, of, sure, evidence }], findings: [{ part, text, line, fix, serious }], stop,
// why, slow, unverified }. stop: something that was counted and that no picture can repair, so nothing should be made from it yet.
export function checkScript({ mode, lines: given, seconds: wanted }) {
  const kind = kindOf(mode);
  const lines = cleanLines(given);
  const seconds = Math.min(180, Math.max(3, Number(wanted) || 70));
  const texts = lines.map((l) => l.text);
  const words = texts.reduce((n, t) => n + howMany(t), 0);
  const base = { rules: VERSION, mode: kind, seconds, words };
  if (!lines.length) return { ...base, parts: [], findings: [{ part: 'story', text: 'There are no words to look at.', line: null, fix: 'Write the story first.', serious: true }], stop: true, why: 'There are no words to look at.', slow: [], unverified: ['everything', ...NOT_HERE] };
  const about = { kind, lines, texts, first: texts[0], words, seconds, rate: words / seconds };
  const whole = seconds >= WHOLE && lines.length > 4;
  const seen = [part('hook', QUESTIONS[kind], about), ...(whole ? [part('story', KINDS[kind].talks ? STORY.talk : STORY.told, about)] : []), part('pacing', PACE, about)];
  const [least, most] = KINDS[kind].pace;
  const twice = texts.length - new Set(texts.map(plain)).size;
  const why = about.rate < least * 0.6 ? `Only ${words} words for ${seconds} seconds, so most of the video would be silent.`
    : about.rate > most * 1.4 ? `${words} words can not be said in ${seconds} seconds.`
      : twice > texts.length / 4 ? `${twice} lines are there twice.` : null;
  const at = times(lines, seconds);
  const old = stale(texts);
  return {
    ...base,
    parts: seen.map((s) => s.part),
    findings: seen.flatMap((s) => s.findings).sort((a, b) => b.serious - a.serious),
    stop: !!why, why,
    // Places where somebody could get bored, going by the words alone. It is a guess about the script and not something that viewers did.
    slow: texts.map((t, i) => (old[i] ? 'It brings nothing new.' : lineSeconds(t, kind) > KINDS[kind].line ? 'It is a long line.' : null)).map((text, i) => text && { line: i, at: at[i], text }).filter(Boolean),
    unverified: [...(whole ? [] : ['the story and its ending, because this is only a short piece']), ...seen.flatMap((s) => s.open), ...NOT_HERE],
  };
}
export const points = (check) => check.parts.reduce((n, p) => n + p.points, 0);
export const outOf = (check) => check.parts.reduce((n, p) => n + p.of, 0);
// For whoever writes it again, in the form that again() in src/story-check.js takes.
export const forWriter = (check) => check.findings.map((f) => ({ text: `${f.text}${f.line === null ? '' : ` (line ${f.line + 1})`} ${f.fix}`, short: false }));

// ---------- Which opening ----------
// The one that the story has now is among them, so a new one has to be at least two points better than that. What is no other first line for this story is left
// out, see realOpenings, so there can be fewer than were given.
export function rankOpenings({ lines: given, ...script }, openings) {
  const lines = cleanLines(given);
  const all = [{ text: lines[0]?.text ?? '', now: true }, ...realOpenings({ mode: script.mode, lines: lines.map((l) => l.text) }, openings).map((text) => ({ text, now: false }))];
  const ranked = all.map((o) => {
    const { parts, findings } = checkScript({ ...script, lines: [{ ...lines[0], text: o.text }, ...lines.slice(1)] });
    const hook = parts.find((p) => p.id === 'hook');
    return { ...o, points: hook?.points ?? 0, of: hook?.of ?? 0, missing: findings.filter((f) => f.part === 'hook').map((f) => f.text) };
  });
  // One point is an impression. Tried with the real Gemma, it once put a line that isn't true above a good one, so it takes two.
  const counts = (o) => o.points + (o.now ? 1.5 : 0);
  return ranked.sort((a, b) => counts(b) - counts(a));
}

// ---------- Versions next to each other ----------
const CLOSE = 0.08; // of all points. Less than that says nothing.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const FIELDS = { mode: 'the kind of video', seconds: 'the length', title: 'the title', cover: 'the words on the cover', voice: 'the voice', camera: 'the camera', look: 'the look', pace: 'the editing' };
export function difference(a, b) {
  const [x, y] = [cleanLines(a.lines).map((l) => l.text), cleanLines(b.lines).map((l) => l.text)];
  const changed = Object.entries(FIELDS).filter(([key]) => !same(a[key] ?? null, b[key] ?? null)).map(([, name]) => name);
  if (!same(x, y)) {
    const rest = same(x.slice(1), y.slice(1));
    const before = x.length > 2 && same(x.slice(0, -1), y.slice(0, -1));
    changed.push(rest ? 'the opening' : before ? 'the last line' : 'the story');
  }
  return changed;
}
// versions: [{ id, mode, lines, seconds, title, cover, … }], the first one is what the others are compared with.
// Gives { fair, changed, order: [{ id, points, of, check }], best, why }. best is null when the words don't show a real difference.
export function compareScripts(versions) {
  const [first, ...others] = versions;
  const changed = [...new Set(others.flatMap((v) => difference(first, v)))];
  const order = versions.map((v) => { const check = checkScript(v); return { id: v.id, points: points(check), of: outOf(check), check }; })
    .sort((a, b) => a.check.stop - b.check.stop || b.points / (b.of || 1) - a.points / (a.of || 1));
  const [top, next] = order;
  const apart = next ? top.points / (top.of || 1) - next.points / (next.of || 1) : 0;
  const inWords = changed.some((c) => ['the opening', 'the last line', 'the story'].includes(c));
  const clear = !!next && inWords && !top.check.stop && (next.check.stop || apart >= CLOSE);
  const lost = clear ? next.check.findings.filter((f) => !top.check.findings.some((g) => g.text === f.text)).map((f) => f.text) : [];
  return {
    rules: VERSION, fair: changed.length === 1, changed, order, best: clear ? top.id : null,
    why: clear ? (next.check.stop ? [next.check.why] : lost).join(' ') || 'It does more of what this kind of video needs.'
      : !next || !changed.length ? 'There is nothing to compare: they are the same.' : !inWords ? 'The words are the same, so only somebody who watches both can tell.' : 'The words do not show a clear difference. Watch both.',
  };
}
