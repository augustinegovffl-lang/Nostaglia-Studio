// How the 100 points are given, as somebody has set it: how much each of the nine parts counts for one kind of video, and what a number of
// points means. What nobody has changed stays as it came with the app. After a change every report is worked out again from what was gathered
// for it, so that an older number and a new one always mean the same.
import { all, setting, setSetting } from '../autopilot/db.js';
import { MODES } from '../modes.js';
import { limitsOf, RULES, weightsOf, workOut } from './index.js';
import { PARTS } from './rules.js';
import { BANDS, USUAL_LIMITS } from './score.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const USUAL = Object.fromEntries(Object.entries(PARTS).map(([id, { most }]) => [id, most]));
const STEPS = ['top', 'small', 'scenes']; // from the best to the weakest that isn't "too weak"
const without = (all, id) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== id));

export function describePoints() {
  const limits = limitsOf();
  return {
    parts: Object.entries(PARTS).map(([id, { name }]) => ({ id, name })),
    kinds: Object.entries(MODES).map(([id, { name }]) => ({ id, name, points: weightsOf(id) ?? USUAL, own: !!weightsOf(id) })), usual: USUAL,
    limits: STEPS.map((id) => ({ id, name: BANDS[id].name, about: BANDS[id].about, from: limits[id], usual: USUAL_LIMITS[id] })), weak: BANDS.weak,
  };
}

const whole = (value, from, to, what) => {
  const n = Number(value);
  if (value === null || value === '' || !Number.isInteger(n) || n < from || n > to) throw fail(`${what} has to be a whole number from ${from} to ${to}.`);
  return n;
};
// mode with points: { hook: 15, … }, or null for the usual ones again. limits: { top: 90, small: 80, scenes: 70 }, or null as well.
export function changePoints({ mode, points, limits }) {
  if (points !== undefined) {
    if (!Object.hasOwn(MODES, mode)) throw fail('Choose what kind of video it is.');
    if (points === null) setSetting('weights', without(setting('weights', {}), mode));
    else {
      const own = Object.fromEntries(Object.entries(PARTS).map(([id, { name }]) => [id, whole(points[id], 0, 60, name)]));
      const sum = Object.values(own).reduce((n, x) => n + x, 0);
      if (sum !== 100) throw fail(`Together the nine parts have to be 100 points. Now they are ${sum}.`);
      setSetting('weights', { ...setting('weights', {}), [mode]: own });
    }
  }
  if (limits !== undefined) {
    const { top, small, scenes, ...rest } = setting('limits', {});
    if (limits === null) setSetting('limits', rest);
    else {
      const [a, b, c] = STEPS.map((id) => whole(limits[id], 1, 100, `"${BANDS[id].name}"`));
      if (!(a > b && b > c)) throw fail('Each number has to be smaller than the one before it.');
      setSetting('limits', { ...rest, top: a, small: b, scenes: c });
    }
  }
  for (const { id } of all(`SELECT id FROM inspections WHERE by_rules = ?${limits === undefined ? ' AND mode = ?' : ''}`, RULES, ...(limits === undefined ? [mode] : []))) workOut(id);
}
