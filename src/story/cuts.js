// Where a recorded voice could be tighter: silences that are too long, words that only fill, and sentences that were begun twice. It only
// suggests. How a video is cut is decided in src/production/editor.js.
//
// A silence is not always a mistake. A quiet film lives from it, a joke needs a moment before it, and the last line needs one too.
import { howMany, plain } from '../production/words.js';
import { cleanLines, KINDS, kindOf } from './rules.js';

const FILLS = /^((u+h*m+|u+h+|e+r+m*|so yeah|you know|i mean|let me see|hold on|okay|ok|basically)[\s,.…-]*)+$/i;
const BEFORE_JOKE = 0.8; // seconds that may be quiet before a very short line
const BEFORE_END = 1.3;
const round = (n) => Math.round(n * 1000) / 1000;

// said: [{ text, start, end }] in seconds, one for every line. Gives { cuts: [{ kind, from, to, why }], kept, seconds, after }. A silence
// also has line, the number of the line after it from 0, and the whole of it: since and until.
export function cutList({ mode, said, quiet = null }) {
  const kind = kindOf(mode);
  const lines = (said ?? []).filter((l) => Number.isFinite(l?.start) && l.end > l.start).map((l) => ({ ...cleanLines([l])[0], start: l.start, end: l.end })).filter((l) => l.text).sort((a, b) => a.start - b.start);
  const rest = quiet ?? KINDS[kind].rest;
  const [cuts, kept] = [[], []];
  let before = null; // the last line that was no filler
  lines.forEach((line, i) => {
    const last = i === lines.length - 1;
    if (i) {
      const from = lines[i - 1].end;
      const long = line.start - from;
      const may = last ? Math.max(rest, BEFORE_END) : howMany(line.text) <= 4 ? Math.max(rest, BEFORE_JOKE) : rest;
      // The middle is taken out, so that both sides keep a breath.
      if (long > may + 0.05) cuts.push({ kind: 'silence', from: round(from + may / 2), to: round(line.start - may / 2), why: `${long.toFixed(1)} seconds of silence`, line: i, since: round(from), until: round(line.start) });
      else if (long > rest) kept.push({ from: round(from), to: round(line.start), why: last ? 'the moment before the last line' : 'the moment before a short line' });
    }
    if (FILLS.test(line.text)) return void cuts.push({ kind: 'filler', from: round(line.start), to: round(line.end), why: `only "${line.text}"` });
    const [a, b] = [before, line].map((l) => plain(l?.text).split(' ').slice(0, 4).join(' '));
    // Whoever says the same start again right away began twice. Later in a story it is a joke that comes back.
    if (before && howMany(b) === 4 && a === b && line.start - before.end < 3) cuts.push({ kind: 'again', from: round(before.start), to: round(before.end), why: `"${b}…" is said twice` });
    before = line;
  });
  cuts.sort((a, b) => a.from - b.from);
  const seconds = lines.at(-1)?.end ?? 0;
  return { mode: kind, cuts, kept, seconds: round(seconds), after: round(seconds - cuts.reduce((n, c) => n + c.to - c.from, 0)) };
}
