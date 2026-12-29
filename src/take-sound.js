// What is heard in a film in one take, see one-take.js: the wind, the viewer's own steps while they walk, and the can in their hand. All
// of it is recorded. The sound of the video model is never used, because it crackles, above all where somebody breathes or laughs.
import { layRecordings } from './recorded.js';

// How often a second the smoothing tells how close the picture has come, see scripts/smooth_clip.py.
const RATE = 6;
const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;
const near = (v, least, most) => Math.min(most, Math.max(least, v));

// When the viewer walks in a clip: { from, to, every } in seconds, or null while they stand. closer: how many times as large everything
// is as at the beginning. every: how long one step takes. Whoever only leans in a little doesn't walk.
export function walkOf(closer) {
  const speed = (closer ?? []).slice(1).map((zoom, i) => Math.log(zoom / closer[i]) * RATE);
  if (speed.length < RATE) return null;
  const even = speed.map((_, i) => Math.abs(mean(speed.slice(Math.max(0, i - 1), i + 2))));
  const going = Math.max(0.03, Math.max(...even) * 0.3);
  let best = null;
  for (let i = 0; i < even.length; i += 1) {
    const start = i;
    while (i < even.length && even[i] >= going) i += 1;
    if (i - start > (best ? best.to - best.from : 0)) best = { from: start, to: i };
  }
  const far = best ? Math.abs(Math.log(closer[best.to] / closer[best.from])) : 0;
  if (far < 0.14) return null;
  const [from, to] = [best.from / RATE, best.to / RATE];
  return { from, to, every: Math.round(near(0.78 - (0.7 * far) / (to - from), 0.6, 0.76) * 1000) / 1000 };
}
// The moments at which a foot touches the ground. The last one is the other foot, which comes to stand next to it.
export function stepsOf({ from, to, every }) {
  const steps = [];
  for (let t = from + every * 0.35; t < to - every * 0.15; t += every) steps.push(t);
  return [...steps, steps.at(-1) + every * 0.92];
}

// In dB. The recordings of single sounds are all as loud as they can be.
const GAIN = { wind: -5, step: -4, slosh: -19, handle: -14, pour: -11 };
// What is above that many Hz gets quieter. The steps were recorded on small stones, and their crunch sounds like crackling. Without it,
// somebody walks through grass. The metal of the handle is not to click either.
const SOFT = { step: 1600, handle: 3500 };
// parts: [{ seconds, skip, walk, carries, gives }]   seconds: how long it is heard. skip: how much of it is left out at its beginning
//                                                    carries: the viewer has the full can in the hand when it begins
//                                                    gives: the second at which the hero has taken it
// from: how much of the film is over before the first of them.
export function soundOf(parts, from = 0) {
  const hits = [];
  let begins = 0;
  for (const { seconds, skip = 0, walk = null, carries = false, gives = null } of parts) {
    const at = (t) => begins + t - skip;
    // The same choice every time the same second of the film is heard, on its own or as a part of the whole.
    const turn = Math.round((from + begins) * 2);
    const own = (n, much) => (((turn + n) * 7919) % 101) / 50 * much - much;
    const steps = walk ? stepsOf(walk) : [];
    for (const [n, t] of steps.entries()) {
      const last = n === steps.length - 1;
      const side = n % 2 ? 0.12 : -0.12;
      hits.push({ name: `step-dirt-${((turn + n * 2) % 5) + 1}`, at: at(t), gain: GAIN.step + own(n, 1.5) - (last ? 5 : 0), soft: SOFT.step, pan: side, pitch: 1 + own(n + 3, 0.04) });
      if (carries && n % 2 === 1 && !(gives !== null && t > gives)) hits.push({ name: `slosh-${((turn + n) % 3) + 1}`, at: at(t + 0.17), gain: GAIN.slosh + own(n + 5, 2), pan: 0.15, pitch: 1 + own(n + 7, 0.05) });
    }
    if (gives !== null) {
      hits.push({ name: 'can-handle', at: at(Math.max(0.1, gives - 0.25)), gain: GAIN.handle, soft: SOFT.handle, pan: 0.08 });
      hits.push({ name: 'slosh-2', at: at(gives + 0.12), gain: GAIN.pour, pan: 0.05 });
      hits.push({ name: 'slosh-1', at: at(gives + 0.75), gain: GAIN.pour - 5, pan: 0 });
    }
    begins += seconds;
  }
  return { seconds: begins, loops: [{ name: 'wind-soft', gain: GAIN.wind, from }], hits: hits.filter((h) => h.at < begins) };
}
export const takeSound = (parts, target, from = 0) => layRecordings({ ...soundOf(parts, from), target });
