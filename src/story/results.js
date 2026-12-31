// What came of finished videos. It counts what really happened and says so when that is too little. Nothing in here is ever estimated: as
// long as no video is online, there are no viewers and no numbers about them.
import { cleanLines } from './rules.js';

const ENOUGH = 4; // fewer than this is chance
const round = (n, by = 10) => Math.round(n * by) / by;
const middle = (list) => { const s = [...list].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// How far every video is above what is usual for its own kind, so a kind that always does well doesn't hide the rest.
// videos: [{ id, mode, value }], with value a number that somebody gave or that was measured: your rating now, one day views.
export function aboveUsual(videos) {
  const by = Map.groupBy ? Map.groupBy(videos.filter((v) => Number.isFinite(v.value)), (v) => v.mode) : group(videos.filter((v) => Number.isFinite(v.value)));
  const [found, tooFew] = [[], []];
  for (const [mode, all] of by) {
    const usual = middle(all.map((v) => v.value));
    if (all.length < ENOUGH || !usual) tooFew.push({ mode, have: all.length, need: ENOUGH });
    else for (const v of all) found.push({ ...v, usual, times: round(v.value / usual, 100) });
  }
  return { found: found.sort((a, b) => b.times - a.times), tooFew };
}
function group(all) { // Node 20 has no Map.groupBy
  const by = new Map();
  for (const v of all) by.set(v.mode, [...(by.get(v.mode) ?? []), v]);
  return by;
}

// Which choice was liked more often. tried: [{ choice, liked, weight }], for example the way an opening was built, or the voice. weight: how
// much this word says, 1 for a verdict on a whole video, less for a hint. It decides what is best, and the sentences only give whole numbers.
export function whatWorked(tried) {
  const by = new Map();
  for (const { choice, liked, weight = 1 } of tried) if (choice && typeof liked === 'boolean' && weight > 0) {
    const c = by.get(choice) ?? { choice, liked: 0, of: 0, good: 0, sum: 0 };
    c.of += 1;
    c.sum += weight;
    if (liked) { c.liked += 1; c.good += weight; }
    by.set(choice, c);
  }
  const all = [...by.values()].map(({ good, sum, ...c }) => ({ ...c, share: round(good / sum, 100), enough: sum >= ENOUGH - 1e-9, sum }));
  const sure = all.filter((c) => c.enough).sort((a, b) => b.share - a.share);
  const [best, next] = sure;
  // One video more or less must not turn it round.
  const clear = !!next && best.share - next.share > 1 / best.sum + 1 / next.sum;
  return { all: all.map(({ sum, ...c }) => c), best: clear ? best.choice : null, next: clear ? next.choice : null, why: clear ? `You liked ${best.liked} of ${best.of} with it, and ${next.liked} of ${next.of} with "${next.choice}".` : `Too little to say yet. Two choices with at least ${ENOUGH} judged videos each, and a clear difference, are needed.` };
}

// A chart of how many viewers were still there, from a file that the video platform gave out. source: the name of that file.
// points: [[second, percent still there]]. The windows fit a video of about a minute: its opening is three seconds long, not thirty.
export function readRetention({ points, source, lines = [], seconds }) {
  if (!source) return { ok: false, why: 'There is no file with real numbers. The app never makes them up.' };
  const all = (Array.isArray(points) ? points : []).filter((p) => Array.isArray(p) && p.every(Number.isFinite)).sort((a, b) => a[0] - b[0]);
  if (all.length < 8) return { ok: false, why: 'There are fewer than eight points in this file, so it shows nothing.' };
  const start = all[0][1];
  const opening = all.filter(([at]) => at <= all[0][0] + 3).at(-1)[1];
  const said = cleanLines(lines).map((l) => l);
  const drops = all.slice(1).map(([at, there], i) => ({ from: all[i][0], to: at, lost: round(all[i][1] - there), each: (all[i][1] - there) / Math.max(0.01, at - all[i][0]) }));
  const usual = middle(drops.map((d) => d.each));
  const cliffs = drops.filter((d) => d.from >= 3 && d.lost > 1 && d.each > Math.max(0.5, usual * 2.5)).sort((a, b) => b.each - a.each).slice(0, 3)
    .map(({ from, to, lost }) => ({ from, to, lost, line: said.findLast((l) => l.at !== undefined && l.at <= to)?.text ?? null }));
  return { ok: true, source, seconds: seconds ?? all.at(-1)[0], lostInOpening: round(start - opening), stayed: round(all.at(-1)[1]), cliffs };
}
