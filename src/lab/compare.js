// Which version is stronger. Every version was inspected on its own, without knowing about the others. Here they are laid next to each other,
// two at a time and in a random order, and each thing that could be told gives a vote:
//
//   what was measured in the files, and what Gemma saw in the scenes, wherever the two differ clearly
//   which words Gemma would rather go on listening to, asked in both orders
//
// A vote counts as much as it is sure, and as often as it agreed with the person before. When there is no clear difference it says so.
import { all, isThere } from '../autopilot/db.js';
import { PARTS } from '../inspect/rules.js';
import { CHECKS, choiceCounts } from '../inspect/catalogue.js';
import { heardLines, prefers, prefersStory, WHOLE } from '../inspect/judge.js';

const round = (n, by = 100) => Math.round(n * by) / by;
const CLEAR = 0.12; // of a criterion. Less than that is no difference
const MARGIN = 0.3; // by how much the votes have to be apart, so that one of them wins
export const BY_WORDS = 'words';
export const aspectName = (id) => (id === BY_WORDS ? 'What Gemma would go on listening to' : id === 'stops' ? 'Mistakes that no points make up for' : id === 'you' ? 'Your choice' : id === 'taste' ? 'What you liked before' : id === 'film' ? 'What was decided about the film' : PARTS[id]?.name ?? id);

// How much the votes on this aspect agreed with what the person chose later, from 0 to 1. Without any experience it counts half.
export function trustIn(aspect) {
  const rows = isThere() ? all("SELECT c.chose, c.first, c.second, x.mine FROM comparisons c JOIN experiments x ON x.id = c.experiment WHERE c.aspect = ? AND c.by_whom <> 'you' AND c.chose IS NOT NULL AND x.mine IS NOT NULL AND x.mine <> 'none'", aspect) : [];
  // Only pairs that the choice of the person says something about.
  const told = rows.filter((r) => [r.first, r.second].includes(r.mine));
  const same = told.filter((r) => r.chose === r.mine).length;
  return { of: told.length, same, trust: round((same + 1) / (told.length + 2)) };
}

// The votes that follow from two inspections. Only what was looked at in both versions counts, and never what a person said about one.
// one, two: { id, row }. Gives [{ aspect, chose, weight, why }].
export function votesOf(one, two) {
  const [a, b] = [one, two].map((v) => v.row.report.score);
  const votes = [];
  const [x, y] = [a.stops.length, b.stops.length];
  if (x !== y) {
    const worse = (x > y ? one : two).row;
    votes.push({ aspect: 'stops', by: 'app', chose: x < y ? one.id : two.id, weight: 2, why: `The other one has something that must not happen: ${[...new Set(worse.report.score.stops.map((s) => (CHECKS[s.id ?? s]?.name ?? s.name ?? '').toLowerCase()))].filter(Boolean).join(', ')}.` });
  }
  for (const part of a.parts) {
    const other = b.parts.find((p) => p.id === part.id);
    if (!other) continue;
    const both = part.criteria.map((c) => [c, other.criteria.find((o) => o.id === c.id)]).filter(([c, o]) => o && c.of > 0 && o.of > 0 && c.id !== 'person');
    const of = both.reduce((n, [c]) => n + c.of, 0);
    if (!of) continue;
    const apart = both.reduce((n, [c, o]) => n + (c.points / c.of - o.points / o.of) * c.of, 0) / of;
    if (Math.abs(apart) < CLEAR) continue;
    // The criterion that makes the difference says why.
    const [c, o] = both.sort(([c1, o1], [c2, o2]) => Math.abs(c2.points - o2.points) - Math.abs(c1.points - o1.points))[0];
    const [better, worse] = apart > 0 ? [c, o] : [o, c];
    const sure = both.reduce((n, [k]) => n + (k.sure ?? 0.5) * k.of, 0) / of;
    votes.push({ aspect: part.id, by: 'app', chose: apart > 0 ? one.id : two.id, weight: round(Math.min(1, Math.abs(apart) * 1.5) * sure * (part.most / 10)), why: `${better.name}: ${tidy(better.why)}${worse.why && worse.why !== better.why ? ` The other one: ${tidy(worse.why)}` : ''}` });
  }
  return votes;
}
const tidy = (text) => String(text ?? '').replace(/^./u, (c) => c.toUpperCase()).replace(/[^.!?]$/, '$&.');

// Which of two sets of words Gemma would rather go on with. what: 'opening' for the first line, 'story' for all of them.
export async function wordsVote(one, two, ask, what) {
  // The words that are really heard, or those that were to be said when nothing on this Mac can listen.
  const [a, b] = [one, two].map(({ row: { report: { evidence: e } } }) => (heardLines(e).length ? heardLines(e) : (e.scenes ?? []).map((s) => s.line).filter(Boolean)));
  const text = (lines) => (what === 'opening' ? `"${lines[0] ?? ''}"` : lines.join(' '));
  if (!a.length || !b.length || text(a) === text(b)) return null;
  const better = what === 'story' ? await prefersStory(ask, a, b) : await prefers(ask, WHOLE[what], text(a), text(b));
  return { aspect: BY_WORDS, by: 'gemma', chose: better === 'a' ? one.id : better === 'b' ? two.id : null, weight: better ? round(0.6 * choiceCounts(what)) : 0, why: better ? `Gemma would rather go on with ${text(better === 'a' ? a : b).slice(0, 160)}, whichever it hears first.` : 'Gemma only likes better what it hears first, so it can\'t tell.' };
}

// Every pair once, in a random order and with a random one first. chance: gives numbers from 0 to 1.
export function pairsOf(list, chance = Math.random) {
  const pairs = list.flatMap((a, i) => list.slice(i + 1).map((b) => (chance() < 0.5 ? [a, b] : [b, a])));
  return pairs.map((p) => ({ p, at: chance() })).sort((x, y) => x.at - y.at).map(({ p }) => p);
}

// Adds the votes up. votes: [{ first, second, aspect, chose, weight, why }]. Gives { picked, sure, points: { id: number }, reasons }.
export function decide(ids, votes, trust = (aspect) => trustIn(aspect).trust) {
  const points = Object.fromEntries(ids.map((id) => [id, 0]));
  const counted = votes.filter((v) => v.chose && v.weight).map((v) => ({ ...v, counts: v.weight * 2 * trust(v.aspect) }));
  for (const v of counted) points[v.chose] += v.counts / Math.max(1, ids.length - 1);
  const [first, second] = [...ids].sort((a, b) => points[b] - points[a]);
  const lead = points[first] - (second === undefined ? 0 : points[second]);
  if (lead < MARGIN) return { picked: null, sure: 0, points, reasons: [{ aspect: null, text: counted.length ? 'There are differences, but they do not point the same way. Only you can tell.' : 'Nothing that the app can tell is clearly different. Only you can tell.' }] };
  // The strongest reasons for it, one for each aspect, and what speaks against it.
  const best = (list) => [...new Map([...list].sort((a, b) => a.counts - b.counts).map((v) => [v.aspect, v])).values()].sort((a, b) => b.counts - a.counts);
  return {
    picked: first, sure: round(lead / (lead + 1)), points,
    reasons: [...best(counted.filter((v) => v.chose === first)).slice(0, 4).map((v) => ({ aspect: v.aspect, text: v.why, for: true })), ...best(counted.filter((v) => v.chose !== first && [v.first, v.second].includes(first))).slice(0, 2).map((v) => ({ aspect: v.aspect, text: v.why, for: false }))],
  };
}
