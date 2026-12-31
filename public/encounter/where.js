// The measures of everything on the stage and where its parts are in the world. Plain numbers, so that the page can build it, the server can
// put its sounds in the right place, and a test can check it. Metres and degrees. On the ground: x to the right, z towards the viewer.
import { clamp, mix, planLooks, planWalk, reachEase } from './walk.js';

const RAD = Math.PI / 180;
export const CAR = { long: 3.5, wide: 1.5, seat: [0.2, 0.86, 0.36], wheel: 0.375, cap: [1.38, 0.9, 0.765], door: [0.05, 0.75, 0.76], lean: [0.02, 1.07, 0.77], bonnet: [-1.1, 1.0, 0.2] };
export const CAN = { wide: 0.3, tall: 0.36, deep: 0.135, grip: 0.425 };
export const TURN = 18; // how a car stands to the road, if the plan says nothing

// A point of the car, given in its own measures, in the world.
export function carPoint({ at = [0, 0], turn = TURN } = {}, p) {
  const [x, y, z] = typeof p === 'string' ? CAR[p] : p;
  const a = turn * RAD;
  return [at[0] + x * Math.cos(a) + z * Math.sin(a), y, at[1] - x * Math.sin(a) + z * Math.cos(a)];
}

// Where the car is when it drives: it speeds up, and turns from where it stood onto the road. acts: { at, over, drives: metres }.
const ROAD = 2; // the direction of the road beside it, in degrees
export function carAt(car, t) {
  const go = (car.acts ?? []).find((a) => a.drives);
  const [at, turn] = [car.at ?? [0, 0], car.turn ?? TURN];
  if (!go || t <= go.at) return { at, turn, rolled: 0, steer: 0, leans: 0 };
  const u = clamp((t - go.at) / go.over);
  const rolled = go.drives * u ** 1.9;
  // Added up in short pieces of the way, with a turn that is spread over its first metres.
  const long = 7;
  let [x, z] = at;
  const n = 40;
  const way = (r) => (turn + (ROAD - turn) * reachEase(r / long)) * RAD;
  for (let i = 0; i < n; i += 1) {
    const a = way(((i + 0.5) / n) * rolled);
    x -= (Math.cos(a) * rolled) / n;
    z += (Math.sin(a) * rolled) / n;
  }
  const speed = (go.drives * 1.9 * u ** 0.9) / go.over;
  return { at: [x, z], turn: way(rolled) / RAD, rolled, speed, steer: rolled < long ? Math.sign(ROAD - turn) * 60 * Math.sin((Math.PI * rolled) / long) : 0, leans: u < 1 ? 1 - u : 0 };
}

// A number that moves from one wanted value to the next: list is [{ at, over, [key]: value }].
export function track(list, t, key, start = 0) {
  let v = start;
  for (const a of list || []) if (a[key] !== undefined && t >= a.at) v = mix(v, a[key], a.over === 0 ? 1 : reachEase((t - a.at) / (a.over ?? 0.5)));
  return v;
}

// Where everybody and everything is, and where the viewer looks. Close enough for sounds and for judging a plan: the ground is flat here.
export function whereabouts(plan) {
  const walk = planWalk({ walks: plan.viewer.walks || [], turns: plan.viewer.turns, seconds: plan.seconds, tall: plan.viewer.look?.tall });
  // Where the can is: on the ground, at the hand that holds it, or at the car while it is poured from.
  const can = (t) => {
    let now = plan.can?.at ? [plan.can.at[0], 0.2, plan.can.at[1]] : null;
    for (const a of plan.can?.acts || []) {
      if (t < a.at) break;
      if (a.held) now = a.held === 'someone' ? 'someone' : 'held';
      else if (a.to === 'pour') now = 'cap';
      else if (a.to === 'hang') now = 'held';
      else if (Array.isArray(a.to)) now = [a.to[0], 0.2, a.to[1]];
    }
    return now;
  };
  const car = (t) => ({ ...plan.car, ...carAt(plan.car, t) });
  const place = (name, t = 0) => {
    if (Array.isArray(name)) return name.length > 2 ? name : [name[0], 1, name[1]];
    if (name === 'someone') return plan.car ? carPoint(car(t), [CAR.seat[0] - 0.03, 1.52, CAR.seat[2]]) : [...(plan.someone?.at || [0, 0])].flatMap((v, i) => (i ? [1.6, v] : [v]));
    if (name === 'car') return carPoint(car(t), [-0.2, 1.05, 0.5]);
    if (name === 'engine') return carPoint(car(t), 'bonnet');
    if (name === 'can') {
      const c = can(t);
      if (!c) return null; // there is none in this part of the story
      if (Array.isArray(c)) return c;
      if (c !== 'held') return place(c, t);
      const w = walk.at(t);
      return [w.x + 0.2 * Math.cos(w.turn), 0.7, w.z + 0.2 * Math.sin(w.turn)];
    }
    if (CAR[name] && Array.isArray(CAR[name])) return carPoint(car(t), name);
    return [0, 1.4, 0];
  };
  const look = planLooks(plan.viewer.looks || [{ at: -1, to: 'path' }], place);
  const eye = (t) => {
    const w = walk.at(t);
    return [w.x, 1.64, w.z];
  };
  return {
    walk,
    place,
    eye,
    look: (t) => look(t, eye(t), walk.at(t).turn),
    // How something is heard: how many metres away, and on which side of the face (0 ahead, 90 right).
    heard(name, t) {
      const [x, y, z] = place(name, t);
      const [ex, ey, ez] = eye(t);
      const yaw = Math.atan2(x - ex, -(z - ez)) - look(t, [ex, ey, ez], walk.at(t).turn).yaw;
      return { metres: Math.max(0.3, Math.hypot(x - ex, y - ey, z - ez)), angle: ((((yaw / RAD) % 360) + 540) % 360) - 180, high: clamp(y, 0, 4) };
    },
  };
}
