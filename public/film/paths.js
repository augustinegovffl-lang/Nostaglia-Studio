// Where somebody is while they walk, run or drive: a list of legs, each with a start time and a speed.
import { clamp, mix } from './kit.js';

export const RAD = Math.PI / 180;
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // the short way round
export const turnTo = (a, b, p) => a + wrap(b - a) * p;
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

// steps: [{ start, to: [x, z] or a list of them, speed, accel }]. at(k) gives the place, the way they face and the distance gone.
export function route(from, steps) {
  const legs = [];
  let here = from.slice(0, 2);
  for (const s of steps) {
    const points = [here, ...(Array.isArray(s.to[0]) ? s.to : [s.to])];
    const long = [0];
    for (let i = 1; i < points.length; i += 1)
      long.push(long[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    const all = long[long.length - 1];
    legs.push({ ...s, points, long, all, end: s.start + all / Math.max(0.01, s.speed) + (s.accel ? s.speed / s.accel / 2 : 0) });
    here = points[points.length - 1];
  }
  const along = (leg, d) => {
    let i = 1;
    while (i < leg.long.length - 1 && d > leg.long[i]) i += 1;
    const f = (d - leg.long[i - 1]) / Math.max(1e-6, leg.long[i] - leg.long[i - 1]);
    return [mix(leg.points[i - 1][0], leg.points[i][0], f), mix(leg.points[i - 1][1], leg.points[i][1], f)];
  };
  const gone = (leg, k) => {
    const t = k - leg.start;
    if (!leg.accel) return leg.speed * t;
    const up = leg.speed / leg.accel;
    return t < up ? 0.5 * leg.accel * t * t : leg.speed * t - 0.5 * leg.speed * up;
  };
  return {
    legs,
    at(k) {
      let leg = null;
      for (const l of legs) if (k >= l.start || (l === legs[0] && l.start <= 0)) leg = l;
      if (!leg) return { x: from[0], z: from[1], d: 0, heading: null, moving: false };
      const d = clamp(gone(leg, k), leg.start <= 0 ? -99 : 0, leg.all);
      const [x, z] = along(leg, d);
      const [a, b] = [along(leg, Math.max(0, d - 0.5)), along(leg, Math.min(leg.all, d + 0.5))]; // corners are taken wide
      return { x, z, d, heading: Math.atan2(b[0] - a[0], b[1] - a[1]), moving: d < leg.all, leg };
    },
  };
}
