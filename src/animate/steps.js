// What the viewer does in a scene of own files, step by step, see public/composite/you.js. There the list that somebody wrote is played through, and small
// steps are put in between. Here every step also says what it is about, so that it can be told in words or cut short.
import { HEARD, LONG } from '../../public/composite/seat.js';
import { BACK, TAKE } from '../../public/composite/cap.js';
import { isYou, TIMES } from '../../public/composite/you.js';

// After so many seconds the hand has closed or opened, or what it holds is tipped, which is the moment that counts.
const HAND = { take: TIMES.grab, give: TIMES.given, pour: TIMES.tipped, put: TIMES.laid, open: TAKE.loose, shut: BACK.on };
// After so much of the time that getting out of the car takes, its door opens.
export const OPENS = HEARD.find(([name]) => name === 'car-door-open')[1] / LONG;

// plan: from planOf. list: scene.you.does. Gives [{ id, what, from, to, hand, added, a, thing, goal, at }]. a: the step that it belongs to, as somebody wrote
// it. thing: what the hand has or takes. goal: to whom or to what it goes, or a spot on the ground. at: the moment that counts.
export function stepsOf(plan, list) {
  if (!isYou(plan)) return [];
  const { does, holds } = plan.you;
  const wrote = new Map(list.map((a) => [a.id, a]));
  const taken = (d) => holds.find((h) => h.from > d.from - 0.01 && h.from < d.to)?.thing;
  return does.map((d, i) => {
    const a = wrote.get(d.id) ?? {};
    const at = d.from + (d.what === 'out' ? OPENS * (d.to - d.from) : HAND[d.what] ?? 0);
    const next = does[i + 1];
    const thing = d.what === 'take' ? taken(d) : ['give', 'pour', 'put'].includes(d.what) ? holds.findLast((h) => h.hand === d.hand && h.from < at)?.thing : a.thing;
    // A way that was put in by itself goes to what is picked up next, or to whom it is brought.
    const goal = d.what === 'walk' && d.added && next?.what === 'take' ? taken(next) : a.to ?? a.thing;
    return { ...d, a, at, thing, goal };
  });
}
// The list for a scene that ends sooner: everything that is done by then, and of a step that isn't, what was put in before it. Somebody who should bring
// something and has no time for it at least picks it up. Nothing begins that would be cut off, see checkPlan in public/composite/check.js. So when there is
// no time for anything, it is empty.
export function doneBy(plan, list, seconds) {
  const steps = stepsOf(plan, list).filter((s) => s.to <= seconds + 0.1);
  const done = new Set(steps.filter((s) => !s.added).map((s) => s.id));
  const last = list.find((a) => !done.has(a.id));
  const begun = last ? steps.filter((s) => s.added && s.id === last.id && !['open', 'shut'].includes(s.what)).map((s, i) => ({ id: `${s.id}-${i + 1}`, what: s.what, ...(s.what === 'walk' ? { to: s.goal } : { thing: s.thing }) })) : [];
  // Walking to a thing and picking it up is one step.
  const own = begun.filter((s, i) => !(s.what === 'walk' && begun[i + 1]?.what === 'take'));
  return list.flatMap((a) => (done.has(a.id) ? [a] : a === last ? own : []));
}
