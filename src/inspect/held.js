// Who has what in a film out of somebody's own files, told from the plan of its scenes: when a hand of the viewer takes something, that it still has it when the next scene begins,
// and when it lets go of it. The app draws exactly what stands in that plan.
import { isYou } from '../../public/composite/you.js';

const once = (n) => Math.round(n * 10) / 10;

// scenes: those of the film, one after the other, [{ n, from, plan }]. from: the second of the film at which it begins.
// Gives { all: [{ name, hand, from, to, then }], lost: [{ n, at, text }] }.
//   from, to   when the hand has it and when it lets go of it, in seconds of the film. from null: since the first picture, to null: until the end.  then: 'give' or 'put'
//   lost       what was in a hand when a scene ended and is not in it when the next one begins, or the other way round
export function heldIn(scenes) {
  const [all, lost] = [[], []];
  let before = null; // what is still in a hand when the scene before ends
  for (const { n, from, plan } of scenes) {
    if (!isYou(plan)) { before = null; continue; } // nobody's hands are in it
    const now = plan.you.holds.map((h) => {
      const thing = plan.things.find((x) => x.id === h.thing);
      const ends = Number.isFinite(h.to) ? plan.you.does.find((d) => ['give', 'put'].includes(d.what) && d.hand === h.hand && d.from <= h.to && d.to >= h.to - 0.6) : null;
      return { asset: thing?.asset, name: thing?.name ?? 'thing', hand: h.hand, had: h.from < 0, from: once(from + h.from), to: Number.isFinite(h.to) ? once(from + h.to) : null, then: ends?.what ?? null };
    });
    const left = [];
    for (const h of now) {
      const was = h.had ? before?.find((b) => b.asset === h.asset && b.hand === h.hand) : null;
      if (h.had && before && !was) lost.push({ n, at: from, text: `The ${h.name} is suddenly in your ${h.hand} hand when scene ${n} begins.` });
      const one = was?.one ?? { name: h.name, hand: h.hand, from: h.had ? (before ? once(from) : null) : h.from, to: null, then: null };
      if (!was) all.push(one);
      Object.assign(one, { to: h.to, then: h.then });
      if (h.to === null) left.push({ ...h, one });
    }
    for (const b of before ?? []) if (!now.some((h) => h.had && h.asset === b.asset && h.hand === b.hand)) lost.push({ n, at: from, text: `The ${b.name} is no longer in your ${b.hand} hand when scene ${n} begins.` });
    before = left;
  }
  return { all, lost };
}

// The same in words: "Your right hand takes the gas can at 20.8 seconds, and has it until the end."
const THEN = { give: 'gives it away', put: 'puts it down' };
export const sayHeld = (all) => all.map(({ name, hand, from, to, then }) => `Your ${hand} hand ${from === null ? `has the ${name} from the beginning` : `takes the ${name} at ${from} seconds`}, and ${to === null ? 'has it until the end' : `${THEN[then] ?? 'lets go of it'} at ${to}`}.`).join(' ');
