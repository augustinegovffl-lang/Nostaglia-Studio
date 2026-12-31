// Eyes that have the bright evening sky before them see little of the dark grass. As soon as they look down at it they get used to that, and within a second or
// so it gets brighter before them, and darker again when the sky comes back. Without it nobody would see what their own hand does in the grass in the evening.
//
// It changes while the head turns quickly, when nobody can see it: into the dark in the last part of a turn, when the sky has gone, and back into the light in the
// first one, before the sky is there again. While somebody looks at something calmly it stays as it is. Otherwise the meadow around a gas can would get brighter and
// brighter before their eyes, and whoever they look back at would get darker.
//
// Only numbers, so the app and the tests can ask for it too. The engine makes the whole picture brighter by it, and what is white already stays as it is. For
// somebody who still sits in their car with its door shut that is only the car and themselves, see behindDoor. By day the ground is bright enough, and nothing
// happens.
import { clamp, focal, RAD } from './moves.js';
import { endsDown, turnsOf } from './steady.js';
import { carAt, eyesOf, isYou, landing } from './you.js';

export const BRIGHTER = 2.4; // so much more light at most: 2.4 is a little more than three times as much, which looks about two thirds brighter
const SKY = 0.32; // with so much sky in the picture, in parts of its height, the eyes stay used to that
const TAKES = [0.2, 0.28]; // seconds until most of it is done when the head turns slowly: down into the dark, and back into the light
const PART = 0.6; // of a quick turn, in which it is done then: the last one down into the dark, and the first one back into the light
const LOW = 0.3; // as dark as that is it where they look after a turn, and they look at the ground on the way from there
// The same two before clips said where they end, see planOf in plan.js.
const OLDER = { brighter: 0.9, takes: [0.5, 0.28] };
const EVERY = 0.1; // seconds from one moment that is worked out to the next
const [SHUT, WIDE] = [15, 50]; // degrees that the door of the own car is open

const soft = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
// How dark it is where the eyes look, from 0 to 1: how little sky there is above the horizon.
const darkFor = (plan, eyes) => 1 - soft((plan.view.horizon + focal(plan.view) * Math.tan(clamp(eyes.pitch, -80, 80) * RAD)) / SKY);
const darkAt = (plan, t) => darkFor(plan, eyesOf(plan, t));
// How dark it is after a quick turn. Who looks at the ground then, and walks up to what lies there, has that before them until the next turn.
function leadsTo(plan, turn) {
  const dark = darkAt(plan, Math.min(turn.to, plan.seconds));
  return dark > LOW && endsDown(turn) ? { dark: Math.max(dark, darkFor(plan, turn.ends)), stays: true } : { dark };
}
// How much of it there is in a place, from 0 by day to 1 in the evening. ground: how bright its ground is on average, as an amount of light from 0 to 1.
// Dark grass at sunset has about 0.01 of it, a meadow or a street by day 0.1 to 0.3.
export const duskOf = (ground) => 1 - soft((ground - 0.02) / 0.06);
const known = new WeakMap(); // by what the viewer does in the scene
function workedOut(plan) {
  const [list, takes] = [[], plan.older ? OLDER.takes : TAKES];
  let now = plan.you.used ?? darkAt(plan, 0); // what the scene before ended with
  // At the middle of each step, or it would always come a step too late. That is how it was before.
  const mid = plan.older ? 0 : EVERY / 2;
  const turns = plan.older ? [] : turnsOf(plan).filter((x) => x.to > 0).map((x) => ({ ...x, ...leadsTo(plan, x) }));
  for (let t = 0; t <= plan.seconds + EVERY; t += EVERY) {
    list.push(now);
    const [next, turn] = [t + EVERY, turns.findLast((x) => x.from < t + EVERY)];
    if (turn && t < turn.to) {
      turn.begun ??= now;
      const k = clamp((next - turn.from) / (turn.to - turn.from));
      now = turn.begun + (turn.dark - turn.begun) * soft((turn.dark > turn.begun ? k - 1 + PART : k) / PART);
    } else {
      const to = turn?.stays ? turn.dark : darkAt(plan, t + mid);
      now += (to - now) * (1 - Math.exp(-EVERY / takes[to > now ? 0 : 1]));
    }
  }
  return list;
}
// How much the eyes of the viewer are used to the dark at a moment, from 0 to 1. A film as background was seen by a camera, and so was a place that is painted.
// On a measured way (led.js) somebody has said yes to the first picture as it is, before anything moves. So there the eyes begin in its light, and only get used
// to what is darker than that.
export function usedTo(plan, t) {
  if (!isYou(plan) || plan.seen) return 0;
  if (!known.has(plan.you)) known.set(plan.you, workedOut(plan));
  const list = known.get(plan.you);
  const by = (s) => { const x = clamp(s / EVERY, 0, list.length - 1); const i = Math.min(list.length - 2, Math.floor(x)); return list[i] + (list[i + 1] - list[i]) * (x - i); };
  if (plan.you.led) return clamp((by(t) - list[0]) / Math.max(0.01, 1 - list[0]));
  const { lands } = plan.you; // where the next scene begins, see you.js
  return lands ? clamp(by(t) + (lands.used - by(plan.seconds)) * landing(plan, t)) : by(t);
}
// Whoever still sits behind the shut door of their car has the bright evening in the window all the time. So what is out there stays exactly as it is, and only what is
// in the car with them gets brighter, such as the handle and their hand on it. From 1, for as long as the door is shut, to 0.
export function behindDoor(plan, t) {
  const car = isYou(plan) ? carAt(plan, t) : null;
  return car ? 1 - soft((car.open - SHUT) / (WIDE - SHUT)) : 0;
}
// How much they are used to it in numbers of today, when used is one of then: the same number stood for less light.
export const usedThen = (used) => ((used ?? 0) * OLDER.brighter) / BRIGHTER;
