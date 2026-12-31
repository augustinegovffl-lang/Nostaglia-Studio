// How a scene of somebody's own files goes on from the one before: the same place with the same sound and the same light, and everybody where they stood
// at the end. What the viewer has done there stays done: they stand where they ended, and everything is where they left it, or still in their hands. Only
// numbers, no page and no server.
import { usedTo } from './dark.js';
import { facingAt } from './moves.js';
import { cleanScene, planOf } from './plan.js';
import { turnsOf } from './steady.js';
import { endsOf, isYou, whereOf } from './you.js';

// Where the way began that the next scene goes on with, see leadsOn in stories.js, or undefined when this one ends it.
export const spotOf = (e) => Object.fromEntries(['x', 'y', 'z', 'yaw', 'pitch'].map((k) => [k, Math.round(e[k] * 1000) / 1000]));
const goesOnWith = (plan) => (plan.you.ground?.to && turnsOf(plan).length ? { from: spotOf(turnsOf(plan).at(-1).begins) } : undefined);
// video: { id, kit }. from: the scene before, as it stands in the video. how: see planOf. Gives the next one, in which nothing happens yet.
export function onwardFrom(video, from, how) {
  const c = structuredClone(from);
  const plan = planOf(video, cleanScene(c), how);
  const ends = isYou(plan) ? endsOf(plan) : null;
  if (ends) c.things = c.things.map((t) => {
    const { keys, to, from: begins, eyes, acts, engine } = plan.things.find((x) => x.id === t.id) ?? t;
    const { facing, by, ...moved } = ends.moved[t.id] ?? {};
    // Whoever got something still has it, and who gave it away or put it down doesn't.
    const has = ends.moved[t.id] ? by : Object.values(ends.has ?? {}).includes(t.id) ? undefined : t.by;
    const { side, far } = by ? whereOf(plan, plan.things.find((x) => x.id === t.id), plan.seconds) : moved;
    return { ...t, by: has, keys: ends.moved[t.id] ? [{ ...moved, side, far }] : keys, to, from: begins, eyes, acts, ...(engine !== undefined && { sound: t.sound ?? true }), ...(facing !== undefined && { look: { ...t.look, facing } }) };
  });
  const onward = ({ from: _, to: __, ...t }) => {
    const { then, ...acts } = t.acts ?? {};
    const looks = t.eyes?.keys?.filter((k) => k.t < c.seconds).at(-1); // where the eyes looked at the end
    return { ...t, ...(t.eyes && { eyes: { ...t.eyes, keys: looks && [{ ...looks, t: 0 }] } }), keys: [{ ...t.keys.at(-1), t: 0 }], ...(t.rolls && acts.turns && { look: { ...t.look, facing: facingAt(t, c.seconds) } }), ...(t.acts && { acts: then ? { ...then.at(-1), walk: acts.walk, turns: acts.turns, alive: acts.alive } : acts }) };
  };
  // A film that the scene goes along with runs on, as long as there is some of it left.
  const film = c.camera.kind === 'film' ? video.kit?.[c.background.asset] : null;
  const pace = c.background.speed ?? 1;
  const begins = (c.background.from ?? 0) + c.seconds * pace;
  const left = film ? (film.seconds - begins) / pace : 0;
  return cleanScene({ ...c, ...(left >= 1 && { seconds: Math.min(c.seconds, left) }), things: c.things.filter((t) => t.to === undefined || t.to >= c.seconds).map(onward), background: { ...c.background, from: left >= 1 ? begins : undefined }, camera: { kind: c.camera.kind, much: c.camera.much, hands: c.camera.hands, of: c.camera.of, tip: c.camera.tip }, sound: { ...c.sound, hits: [] }, fade: undefined, you: ends ? { does: [], start: { ...ends.start, used: Math.round(usedTo(plan, plan.seconds) * 100) / 100 }, has: ends.has, car: ends.car, ground: goesOnWith(plan) } : undefined });
}
