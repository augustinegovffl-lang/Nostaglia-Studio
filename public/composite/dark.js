// Eyes that have the bright evening sky before them see little of the dark grass. As soon as they look down at it they get used to that, and within a second or
// so it gets brighter before them, and darker again when the sky comes back. Without it nobody would see what their own hand does in the grass in the evening.
//
// Only numbers, so the app and the tests can ask for it too. The engine makes the whole picture brighter by it, and what is white already stays as it is. By
// day the ground is bright enough, and nothing happens.
import { clamp, focal, RAD } from './moves.js';
import { eyesOf, isYou } from './you.js';

export const BRIGHTER = 2.2; // so much more light at most: 2.2 is three times as much, which looks about two thirds brighter
const SKY = 0.32; // with so much sky in the picture, in parts of its height, the eyes stay used to that
const TAKES = [0.3, 0.28]; // seconds until most of it is done: down into the dark, and back into the light
const EVERY = 0.1; // seconds from one moment that is worked out to the next
const GETS = 1; // seconds in which they get to where the next scene begins, see dims in you.js

const soft = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
// How dark it is where the eyes look, from 0 to 1: how little sky there is above the horizon.
const darkAt = (plan, t) => 1 - soft((plan.view.horizon + focal(plan.view) * Math.tan(clamp(eyesOf(plan, t).pitch, -80, 80) * RAD)) / SKY);
// How much of it there is in a place, from 0 by day to 1 in the evening. ground: how bright its ground is on average, as an amount of light from 0 to 1.
// Dark grass at sunset has about 0.01 of it, a meadow or a street by day 0.1 to 0.3.
export const duskOf = (ground) => 1 - soft((ground - 0.02) / 0.06);
const known = new WeakMap(); // by what the viewer does in the scene
function workedOut(plan) {
  const list = [];
  let now = plan.you.used ?? darkAt(plan, 0); // what the scene before ended with
  for (let t = 0; t <= plan.seconds + EVERY; t += EVERY) { list.push(now); const to = darkAt(plan, t); now += (to - now) * (1 - Math.exp(-EVERY / TAKES[to > now ? 0 : 1])); }
  return list;
}
// How much the eyes of the viewer are used to the dark at a moment, from 0 to 1. A film as background was seen by a camera, and so was a place that is painted.
export function usedTo(plan, t) {
  if (!isYou(plan) || plan.you.led || plan.seen) return 0;
  if (!known.has(plan.you)) known.set(plan.you, workedOut(plan));
  const list = known.get(plan.you);
  const by = (s) => { const x = clamp(s / EVERY, 0, list.length - 1); const i = Math.min(list.length - 2, Math.floor(x)); return list[i] + (list[i + 1] - list[i]) * (x - i); };
  const { dims } = plan.you;
  if (dims === undefined) return by(t);
  const long = Math.min(GETS, plan.seconds / 2);
  return clamp(by(t) + (dims - by(plan.seconds)) * soft((t - plan.seconds) / long + 1));
}
