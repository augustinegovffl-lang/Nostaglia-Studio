// Time. The narration is recorded first; everything else is hung on its words.
// A moment in a plan is a number (seconds since the shot began) or a word: "sky", "sky.end", "huss#2", "sky+0.1", "end-0.3".
// So the same plan still fits when the narrator talks faster, slower or in another voice. Works in Node and in the page.

// How fast everybody moves when a plan does not say so (units a second, about half a metre each).
export const SPEED = {
  walk: 1.75,
  run: 6.4,
  panic: 6,
  creep: 0.5,
  tiptoe: 1.15,
  strut: 1.7,
  march: 1.7,
  'sad-walk': 0.9,
  'led-away': 1.2,
  leading: 1.2,
};
// How long somebody takes to get from what they did in one line of a take to what they do in the next.
export const JOIN = 0.26;

const plain = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, '');
export const wordsOf = (text) =>
  String(text || '')
    .replace(/(\p{L})-(?=\p{L})/gu, '$1- ')
    .split(/\s+/)
    .filter((w) => plain(w));

// Which heard word belongs to which written word. Listening makes small mistakes ("us" for "huss"), so the two lists are
// laid next to each other with the fewest changes; written words nobody heard share the time that is left between their neighbours.
export function matchWords(written, heard, from, to) {
  const [n, m] = [written.length, heard.length];
  const [a, b] = [written.map(plain), heard.map((w) => plain(w.text))];
  const near = (x, y) => {
    if (x === y) return 0;
    const [s, l] = x.length < y.length ? [x, y] : [y, x];
    return s.length > 1 && l.includes(s) ? 0.4 : x[0] === y[0] ? 0.8 : 1.3;
  };
  const cost = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (__, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i += 1)
    for (let j = 1; j <= m; j += 1)
      cost[i][j] = Math.min(cost[i - 1][j - 1] + near(a[i - 1], b[j - 1]), cost[i - 1][j] + 1, cost[i][j - 1] + 1);
  const out = written.map((text) => ({ text, start: null, end: null }));
  for (let i = n, j = m; i > 0 && j > 0;) {
    if (cost[i][j] === cost[i - 1][j - 1] + near(a[i - 1], b[j - 1])) {
      Object.assign(out[i - 1], { start: heard[j - 1].start, end: heard[j - 1].end });
      i -= 1;
      j -= 1;
    } else if (cost[i][j] === cost[i - 1][j] + 1) i -= 1;
    else j -= 1;
  }
  for (let i = 0; i < n; i += 1) {
    if (out[i].start !== null) continue;
    let last = i;
    while (last + 1 < n && out[last + 1].start === null) last += 1;
    const begin = i ? out[i - 1].end : from;
    const stop = last + 1 < n ? out[last + 1].start : to;
    const size = (w) => plain(w.text).length + 1;
    const all = out.slice(i, last + 1).reduce((sum, w) => sum + size(w), 0);
    let at = Math.min(begin, stop);
    for (let k = i; k <= last; k += 1) {
      const long = (Math.max(0, stop - at) * size(out[k])) / all;
      Object.assign(out[k], { start: at, end: at + ((Math.max(0, stop - Math.min(begin, stop)) * size(out[k])) / all || long) });
      at = out[k].end;
    }
  }
  // Words follow each other, stay inside the recording, and none of them is shorter than anybody can say it.
  const least = (w) => 0.05 + 0.032 * Math.min(7, plain(w.text).length);
  let limit = to;
  for (const w of [...out].reverse()) {
    w.start = Math.min(w.start, limit - least(w));
    limit = w.start;
  }
  let at = from;
  for (const w of out) {
    w.start = Math.min(to, Math.max(at, w.start));
    w.end = Math.min(to, Math.max(w.start + 0.04, w.end));
    at = w.start + 0.04;
  }
  out.forEach((w, i) => {
    if (out[i + 1]) w.end = Math.min(w.end, out[i + 1].start);
    w.start = Math.round(w.start * 1000) / 1000;
    w.end = Math.round(w.end * 1000) / 1000;
  });
  return out;
}

// The moments of one shot. words: this shot's words with the time in the whole film.
export function clockOf({ from, to, words = [] }) {
  const find = (name, count) => {
    const goal = plain(name);
    let seen = 0;
    for (const w of words)
      if (plain(w.text) === goal) {
        seen += 1;
        if (seen === count) return w;
      }
    return null;
  };
  return function when(value, otherwise = 0) {
    if (value === undefined || value === null) return otherwise;
    if (typeof value === 'number') return value;
    if (/^\s*-?[\d.]+\s*$/.test(value)) return Number(value);
    const found = /^\s*(.+?)(?:#(\d+))?(\.end)?\s*((?:[+-]\s*\d*\.?\d+\s*)*)$/.exec(value);
    if (!found) throw new Error(`Cannot read the moment "${value}".`);
    const [, name, count, end, moves] = found;
    const move = (moves.match(/[+-]\s*[\d.]+/g) || []).reduce((n, m) => n + Number(m.replace(/\s/g, '')), 0); // "sky+0.4-0.1" is fine too
    if (name === 'start') return move;
    if (name === 'end') return to - from + move;
    if (/^-?[\d.]+$/.test(name)) return Number(name) + move; // "0.62+0.1", from a moment that is a number itself
    const w = find(name, Number(count) || 1);
    if (!w) throw new Error(`"${name}" is not said in this shot (${words.map((x) => x.text).join(' ')}).`);
    return (end ? w.end : w.start) - from + move;
  };
}

// The cuts. A picture changes a blink before its first word, and stays for its pause ("hold") after the last one.
// shots: [{ says, hold, early }], spoken: [{ start, end }] for every shot with words (null for a silent shot, which lasts `lasts` seconds).
export function cutsOf(shots, spoken, { early = 0.05, tail = 0.4 } = {}) {
  const cuts = [];
  let at = 0;
  shots.forEach((shot, i) => {
    const mine = spoken[i];
    const next = spoken.slice(i + 1).find(Boolean);
    const from = at;
    if (mine)
      at =
        i + 1 < shots.length && spoken[i + 1]
          ? Math.max(mine.end, spoken[i + 1].start - (shots[i + 1].early ?? early))
          : Math.max(mine.end + (shot.hold ?? tail), from + (shot.least ?? 0));
    else at = from + (shot.lasts ?? (next ? Math.max(0.5, next.start - from - early) : 1));
    cuts.push({ from: Math.round(from * 1000) / 1000, to: Math.round(at * 1000) / 1000 });
  });
  return cuts;
}

// Which words are yellow (keys, in the whole plan or in one shot), and which words start a new caption (alone: ['forty-one']).
export function markWords(words, plan) {
  const plain = (x) => x.toLowerCase().replace(/[^\p{L}\p{N}-]/gu, '');
  const has = (list, w) => list.some((k) => plain(k) === plain(w.text));
  words.forEach((w, i) => {
    const shot = plan.shots[w.shot] || {};
    w.key = has(
      [...(plan.keys || []), ...(shot.keys || [])].flatMap((k) => wordsOf(k)),
      w,
    );
    w.fresh = (shot.alone || []).some((k) => {
      const all = wordsOf(k);
      return all.every((part, n) => words[i + n]?.shot === w.shot && plain(part) === plain(words[i + n].text));
    });
  });
  return words;
}
