// How a person walks, from the inside: where each foot is, how the hips and the head move, how the arms swing.
// Plain numbers only, so the page can draw it, the server can put a footstep on every landing, and a test can measure it.
// Everything is worked out from the time alone. Lengths in metres, times in seconds, angles in radians.

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, p) => a + (b - a) * p;
export const ease = (t) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
// The way a hand or a head really moves from one place to the other: no jump in speed, and none in the push behind it either.
export const reachEase = (t) => {
  const x = clamp(t);
  return x * x * x * (10 - 15 * x + 6 * x * x);
};
// Whoever looks after something turns at one speed, with a soft beginning and a soft end. soft: which part of the time each of them takes, up to half of it.
export const evenEase = (t, soft = 0.3) => {
  const x = clamp(t);
  if (x > 0.5) return 1 - evenEase(1 - x, soft);
  const k = Math.min(1, x / soft);
  return (soft * k * k * k * (1 - k / 2) + Math.max(0, x - soft)) / (1 - soft);
};
const TAU = Math.PI * 2;
const RAD = Math.PI / 180;

const EVERY = 1 / 240;
// Slow, never repeating movement around zero, for breath, balance and a head that is never quite still.
export const drift = (t, seed = 0) =>
  0.5 * Math.sin(t * 0.83 + seed * 1.7) + 0.3 * Math.sin(t * 1.37 + seed * 4.1 + 1.3) + 0.2 * Math.sin(t * 2.31 + seed * 2.9 + 0.4);

// ---------- The way that is walked ----------
// points: [[x, z], ...]. Corners are rounded, so nobody turns on the spot while walking.
// corners: the way is straight from one point to the next, and only this many metres before a corner it begins to bend. Without it, it swings through
// all points in one curve.
export function pathOf(points, { corners = 0 } = {}) {
  const dense = [];
  const P = points.length > 1 ? points : [points[0], points[0]];
  const at = (i) => P[clamp(i, 0, P.length - 1)];
  if (corners && P.length > 2) dense.push(...bent(P, corners));
  else for (let i = 0; i < P.length - 1; i += 1) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.05));
    for (let k = i ? 1 : 0; k <= n; k += 1) {
      const u = k / n;
      const one = (j) =>
        0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u ** 3);
      dense.push(P.length === 2 ? [mix(b[0], c[0], u), mix(b[1], c[1], u)] : [one(0), one(1)]);
    }
  }
  const long = [0];
  for (let i = 1; i < dense.length; i += 1) long.push(long[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const length = long[long.length - 1];
  // Which way it goes at every point, without a jump from one side of the circle to the other: 0 looks along -z, to the right is more.
  let turnAt = [];
  for (let i = 0; i < dense.length; i += 1) {
    const a = dense[Math.max(0, i - 3)];
    const b = dense[Math.min(dense.length - 1, i + 3)];
    const turn = Math.atan2(b[0] - a[0], -(b[1] - a[1]));
    turnAt.push(i ? turn + TAU * Math.round((turnAt[i - 1] - turn) / TAU) : turn);
  }
  if (corners && P.length > 2) turnAt = calmer(turnAt, 11); // around a corner the body turns a little before the feet do, and not all at once
  return {
    length,
    at(s) {
      if (length === 0) return { x: dense[0][0], z: dense[0][1], turn: 0 };
      let lo = 0;
      let hi = long.length - 1;
      const v = clamp(s, 0, length);
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (long[m] <= v) lo = m;
        else hi = m;
      }
      const u = (v - long[lo]) / Math.max(1e-9, long[hi] - long[lo]);
      const more = s - v; // past the end, straight on
      const turn = mix(turnAt[lo], turnAt[hi], u);
      return { x: mix(dense[lo][0], dense[hi][0], u) + Math.sin(turn) * more, z: mix(dense[lo][1], dense[hi][1], u) - Math.cos(turn) * more, turn };
    },
  };
}

// Every value as the middle of those around it, the nearest ones the most. Beyond both ends it goes on as it is there.
const calmer = (list, far) => list.map((_, i) => { let [sum, all] = [0, 0]; for (let k = -far; k <= far; k += 1) { const share = 1 + Math.cos((Math.PI * k) / (far + 1)); sum += share * list[clamp(i + k, 0, list.length - 1)]; all += share; } return sum / all; });
// Straight lines with round corners, as points that are 5 cm apart.
function bent(P, most) {
  const out = [P[0]];
  for (let i = 1; i < P.length - 1; i += 1) {
    const [a, b, c] = [P[i - 1], P[i], P[i + 1]];
    const [before, after] = [Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, Math.hypot(c[0] - b[0], c[1] - b[1]) || 1e-6];
    const cut = Math.min(most, before / 2, after / 2);
    const [from, to] = [[mix(b[0], a[0], cut / before), mix(b[1], a[1], cut / before)], [mix(b[0], c[0], cut / after), mix(b[1], c[1], cut / after)]];
    for (let k = 0; k <= 12; k += 1) { const u = k / 12; out.push([0, 1].map((j) => (1 - u) ** 2 * from[j] + 2 * u * (1 - u) * b[j] + u * u * to[j])); }
  }
  out.push(P.at(-1));
  // The same line again, with its points all equally far apart.
  const long = [0];
  for (let i = 1; i < out.length; i += 1) long.push(long[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  const n = Math.max(2, Math.ceil(long.at(-1) / 0.05));
  let i = 0;
  return Array.from({ length: n + 1 }, (_, k) => {
    const s = (long.at(-1) * k) / n;
    while (i < out.length - 2 && long[i + 1] < s) i += 1;
    const u = clamp((s - long[i]) / Math.max(1e-9, long[i + 1] - long[i]));
    return [mix(out[i][0], out[i + 1][0], u), mix(out[i][1], out[i + 1][1], u)];
  });
}

// ---------- The walk ----------
// legs of the way: [{ from, to, points, pace }]. Somebody can walk, stand, and walk on.
// pace: metres per second. A calm walk is 1.3.
// corners: see pathOf.
// face: somebody who only takes a step or two aside or back keeps looking this way meanwhile. short: how long the steps are, compared with usual ones.
// turns: [{ at, to, over }]: somebody who stands turns on the spot, to a direction in radians, one foot after the other.
// gentle: the arms begin and end to swing without any jerk. since: seconds that somebody has already been there, so the breathing just goes on. runs: how fast it goes.
const stepLong = (v) => 0.3 + 0.32 * v;
export function planWalk({ walks = [], turns = [], seconds, tall = 1.76, gentle = false, since = 0, runs = 1 } = {}) {
  const size = tall / 1.76;
  const n = Math.ceil(seconds / EVERY) + 1;
  const parts = walks.map((w) => {
    const path = pathOf(w.points, w);
    const pace = w.pace ?? 1.3;
    const rise = w.running ? 0 : (w.start ?? 0.7); // running: it is already going when the film begins
    const fall = w.stop === false ? 0 : (w.stop ?? 1.5);
    // The top speed that covers the way in time, or the pace with the time that it takes.
    const full = path.length / pace + rise / 2 + fall / 2;
    const time = w.to !== undefined ? w.to - w.from : full;
    const top = path.length / Math.max(0.2, time - rise / 2 - fall / 2);
    return { ...w, path, rise, fall, time, top, end: w.from + time };
  });
  const speedAt = (t) => {
    for (const p of parts) {
      if (t < p.from || t > p.end) continue;
      const a = p.rise ? ease((t - p.from) / p.rise) : 1;
      const b = p.fall ? ease((p.end - t) / p.fall) : 1;
      return p.top * Math.min(a, b);
    }
    return 0;
  };
  const shortAt = (t) => parts.find((p) => p.short && t >= p.from && t <= p.end)?.short ?? 1;
  // Way and steps added up in small pieces of time.
  const way = new Float64Array(n);
  const phase = new Float64Array(n);
  const speed = new Float64Array(n);
  for (let i = 1; i < n; i += 1) {
    const v = speedAt((i - 0.5) * EVERY);
    way[i] = way[i - 1] + v * EVERY;
    phase[i] = phase[i - 1] + (v / stepLong(v) / size / shortAt((i - 0.5) * EVERY)) * EVERY;
    speed[i] = speedAt(i * EVERY);
  }
  speed[0] = speedAt(0);
  const read = (table, t) => {
    const x = clamp(t / EVERY, 0, n - 1.0001);
    const i = Math.floor(x);
    return mix(table[i], table[i + 1], x - i);
  };
  // Every walk ends with both feet on the ground. The last step is a quick, small one that comes up beside the other foot, while the body
  // is still arriving over it. Nobody lets a foot hang in the air until the body has come to rest.
  for (const p of parts) {
    const at = (t) => Math.min(n - 1, Math.max(0, Math.round(t / EVERY)));
    const [from, to] = [at(p.from), at(p.end)];
    if (!p.fall || to <= from || p.end > seconds) continue;
    // Moved a little, so that the way ends with a whole number of steps.
    const whole = Math.max(phase[from] + 1, Math.ceil(phase[to] - 0.35));
    const more = whole - phase[to];
    if (from === 0) for (let i = 0; i <= to; i += 1) phase[i] += more;
    else for (let i = from; i <= to; i += 1) phase[i] += more * ease((i - from) / Math.max(1, to - from));
    for (let i = to + 1; i < n; i += 1) phase[i] += more;
    let a = to;
    while (a > from && phase[a] > whole - 1) a -= 1;
    const long = Math.min((to - a) * EVERY, 0.66);
    const slope = clamp(((phase[a] - phase[Math.max(0, a - 6)]) / (6 * EVERY)) * long, 0.2, 2.6);
    const begin = phase[a];
    for (let i = a; i <= to; i += 1) {
      const u = clamp(((i - a) * EVERY) / long);
      const [h, m0, m1] = [u * u * (3 - 2 * u), u * (1 - u) ** 2, u * u * (u - 1)];
      phase[i] = begin + (whole - begin) * h + slope * m0 + 0.35 * m1;
    }
    p.lands = (a * EVERY) + long; // when the last foot is down
  }
  const count = (t) => read(phase, t);
  // Where on the way somebody is: which part, and how far along.
  const starts = parts.map((p) => read(way, p.from));
  // Which way the body faces: along the way that is walked, or where it turned while standing. Who steps back doesn't turn around for it.
  // Before a walk in another direction the whole body turns, a little before the first step and during it. A big turn takes longer.
  const near = (a, b) => b - a - TAU * Math.round((b - a) / TAU);
  const along = (k, t, more = 0) => parts[k].path.at(clamp(read(way, t) - starts[k], 0, parts[k].path.length) + more);
  const heading = (k, t, more) => parts[k].face ?? along(k, t, more).turn + (parts[k].back ? Math.PI : 0);
  const events = [...parts.map((p, k) => ({ k, at: p.from })), ...turns.map((x) => ({ ...x, spin: true }))].sort((a, b) => a.at - b.at);
  const facingBy = (list, t, more = 0) => {
    let turn = null;
    for (const e of list) {
      if (turn !== null && t < e.begin) break;
      const goal = (e.spin ? e.to : heading(e.k, Math.max(t, e.at), t < e.at ? 0 : more)) + (e.round ?? 0);
      turn = turn === null ? goal : turn + (goal - turn) * reachEase((t - e.begin) / e.over);
    }
    return turn ?? 0;
  };
  for (const [i, e] of events.entries()) {
    const before = i ? facingBy(events.slice(0, i), e.at) : 0;
    const goal = e.spin ? e.to : heading(e.k, e.at);
    e.by = i ? near(before, goal) : 0;
    e.round = i ? TAU * Math.round((before + e.by - goal) / TAU) : 0; // which way round is decided once, and stays so
    e.over ??= 0.45 + 0.42 * Math.abs(e.by);
    e.begin = Math.max(e.spin ? e.at : e.at - e.over * 0.4, i ? events[i - 1].begin : -Infinity); // one turn after the other
  }
  const spot = (t, more = 0) => {
    let k = 0;
    while (k < parts.length - 1 && t >= parts[k + 1].from) k += 1;
    if (!parts[k]) return { x: 0, z: 0, turn: facingBy(events, t) };
    return { ...along(k, t, more), turn: events.length > 1 ? facingBy(events, t, more) : heading(k, t, more) };
  };
  // Every landing of a foot: when, which foot, where. Even: right, odd: left.
  const landings = [];
  const first = Math.floor(phase[0]);
  const land = (i, t) => {
    const v = read(speed, clamp(t, 0, seconds));
    const reach = 0.5 * stepLong(v) * size * shortAt(t);
    const right = ((i % 2) + 2) % 2 === 0;
    const c = spot(clamp(t, 0, seconds), reach + (t < 0 ? t * v : 0));
    const wide = (right ? 1 : -1) * mix(0.115, 0.085, clamp(v / 1.2)) * size;
    return { n: i, time: t, right, v, x: c.x + Math.cos(c.turn) * wide, z: c.z + Math.sin(c.turn) * wide, turn: c.turn + (right ? 1 : -1) * 6 * RAD };
  };
  const pace0 = speed[0] / Math.max(0.2, stepLong(speed[0]) * size); // steps per second when the film begins
  for (let i = first - 2; i <= first; i += 1) landings.push(land(i, pace0 ? Math.min(0, (i - phase[0]) / pace0) : -0.001 * (first + 1 - i)));
  for (let i = 1; i < n; i += 1) {
    for (let k = Math.floor(phase[i - 1]) + 1; k <= Math.floor(phase[i] + 1e-9); k += 1) landings.push(land(k, i * EVERY));
  }
  // The step after the last one, for the foot that is in the air when the film ends.
  const last = landings[landings.length - 1].n;
  for (let i = last + 1; i <= last + 2; i += 1) {
    const v = speed[n - 1];
    landings.push(land(i, seconds));
    const l = landings[landings.length - 1];
    if (v > 0.05) {
      const c = spot(seconds, (i - phase[n - 1] + 0.5) * stepLong(v) * size);
      const wide = (l.right ? 1 : -1) * 0.085 * size;
      Object.assign(l, { x: c.x + Math.cos(c.turn) * wide, z: c.z + Math.sin(c.turn) * wide, after: true });
    } else l.after = true;
  }
  const landed = new Map(landings.map((l) => [l.n, l]));

  // A foot that stands is set anew when the body turns on the spot, around its middle. The one on the side of the turn goes first.
  const spun = (l, right, t) => {
    let now = l;
    for (const e of events) {
      if (!e.spin || t <= e.at || l.time > e.at) continue;
      const first = e.by > 0 === right;
      const u = clamp((t - e.at) / (e.over * 0.52) - (first ? 0 : 1)); // the second one only leaves the ground when the first one stands
      const a = e.by * ease(u);
      const c = spot(e.at);
      const [dx, dz] = [now.x - c.x, now.z - c.z];
      now = { ...now, x: c.x + dx * Math.cos(a) - dz * Math.sin(a), z: c.z + dx * Math.sin(a) + dz * Math.cos(a), turn: now.turn + a, up: (now.up ?? 0) + 0.05 * size * Math.sin(Math.PI * u) };
    }
    return now;
  };

  // One foot at a moment: { x, z, up, pitch (heel up is more), turn, down }
  const LIFT = 1.22; // how many steps after its landing a foot leaves the ground
  const foot = (right, t) => {
    const p = count(t);
    const v = read(speed, t);
    const go = clamp(v / 0.55);
    let k = Math.floor(p);
    if ((((k % 2) + 2) % 2 === 0) !== right) k -= 1;
    const a = spun(landed.get(k) || landings[0], right, t);
    const b = landed.get(k + 2) || a;
    const q = p - k; // 0 when it lands, 2 when it lands again
    if (q < LIFT) {
      // on the ground: heel first, then flat, then the heel comes up
      const strike = (1 - ease(q / 0.2)) * 17 * RAD * go;
      const heel = ease((q - 0.72) / (LIFT - 0.72)) * 46 * RAD * go;
      return { x: a.x, z: a.z, up: a.up ?? 0, pitch: heel - strike, turn: a.turn, down: !(a.up > 0.004), roll: heel };
    }
    const u = (q - LIFT) / (2 - LIFT);
    const e = u * u * (3 - 2 * u) * 0.35 + 0.65 * u; // a swinging foot is quick in the middle and never stops
    const up = Math.sin(Math.PI * Math.min(1, u * 1.04)) * 0.075 * size * mix(0.35, 1, go) + Math.sin(Math.PI * clamp(u * 1.9)) * 0.05 * size * go;
    const pitch = (mix(46, -17, ease(u * 1.12)) + 10 * Math.sin(Math.PI * clamp(u * 2.1))) * RAD * go;
    return { x: mix(a.x, b.x, e), z: mix(a.z, b.z, e), up, pitch, turn: mix(a.turn, b.turn, e), down: false, roll: Math.max(0, pitch) };
  };

  return {
    seconds,
    parts,
    tall,
    speed: (t) => read(speed, t),
    count,
    landings: landings.filter((l) => l.time > 0 && l.time < seconds && !l.after),
    // Everything about the body at a moment.
    at(t) {
      const p = count(t);
      const v = read(speed, t);
      const c = spot(t);
      const go = clamp(v / 1.3, 0, 1.4);
      const still = 1 - (gentle ? ease(v / 0.75) : clamp(v / 0.5));
      // The hips are lowest just after a landing, when both feet are on the ground, and highest over the standing leg.
      const bob = -0.021 * size * go * Math.cos(TAU * (p - 0.06));
      const sway = 0.021 * size * Math.min(1, go * 1.3) * Math.sin(Math.PI * p);
      // Every landing goes through the body as a small, short jolt.
      const ago = (p - Math.floor(p)) / Math.max(0.3, v / stepLong(v) / size);
      const jolt = -0.0045 * go * go * Math.exp(-ago * 26) * Math.sin(ago * 60);
      const all = since + t * runs;
      const breath = 0.5 - 0.5 * Math.cos((TAU * all) / 3.6);
      // When a walk ends, the weight goes a little further than the feet and comes back.
      let settle = 0;
      for (const q of parts) if (q.lands !== undefined && t > q.lands - 0.12) {
        const u = t - q.lands + 0.12;
        settle += 0.016 * size * clamp(q.top / 1.4) * ease(u / 0.35) * Math.exp(-u * 2.6) * Math.cos((u - 0.35) * 4.4);
      }
      return {
        x: c.x,
        z: c.z,
        turn: c.turn,
        speed: v,
        steps: p,
        bob: bob + jolt + breath * 0.004,
        sway: sway + still * 0.014 * drift(all * 0.55, 3), // standing: the weight goes from one leg to the other
        breath,
        still,
        settle,
        // Small turns of the head that the eyes don't take away.
        nod: (0.32 * go * Math.cos(TAU * p + 0.7) + 0.22 * drift(all, 1)) * RAD,
        yaw: (0.4 * go * Math.sin(Math.PI * p + 0.5) + 0.35 * drift(all * 0.8, 5)) * RAD,
        roll: (-0.45 * go * Math.sin(Math.PI * p) + 0.18 * drift(all * 0.7, 9)) * RAD,
        // The shoulders turn against the hips. More is: the right shoulder in front.
        twist: 5 * go * RAD * -Math.cos(Math.PI * (p - 0.04)),
        right: foot(true, t),
        left: foot(false, t),
        // -1: the arm is as far behind as it goes, 1: as far in front. The arm goes with the other leg.
        armRight: -Math.cos(Math.PI * (p - 0.07)) * Math.min(1.15, go) * (1 - still * 0.9),
        armLeft: Math.cos(Math.PI * (p - 0.07)) * Math.min(1.15, go) * (1 - still * 0.9),
      };
    },
  };
}

// ---------- Where the eyes go ----------
// looks: [{ at, to: name or [x, y, z], over: seconds, turn, down }], in order. find(name, t) gives a place in the world. faced: how the body stands when a scene goes on from
// another one, for the look that it begins with. When the body turns then, the eyes stay where they are, as everybody's do, and go along with it only after a while.
// The answer is a direction: yaw (0 looks along -z, to the right is more) and pitch (down is less than 0).
const STAYS = 1.2; // seconds
export function planLooks(looks, find) {
  const list = [...looks].sort((a, b) => a.at - b.at);
  const direction = (l, eye, t, turn) => {
    if (l.to === 'path') return { yaw: turn + (l.turn || 0) * RAD + (l.faced === undefined ? 0 : near(turn, l.faced) * (1 - ease(t / STAYS))), pitch: (l.down ?? -13) * RAD };
    const [x, y, z] = Array.isArray(l.to) ? l.to : find(l.to, t);
    const [dx, dy, dz] = [x - eye[0], y - eye[1], z - eye[2]];
    return { yaw: Math.atan2(dx, -dz) + (l.turn || 0) * RAD, pitch: Math.atan2(dy, Math.hypot(dx, dz)) + (l.up || 0) * RAD };
  };
  const near = (a, b) => {
    let d = b - a;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    return d;
  };
  return (t, eye, turn) => {
    let now = direction(list[0], eye, t, turn);
    for (let i = 1; i < list.length; i += 1) {
      const l = list[i];
      if (t <= l.at) break;
      const next = direction(l, eye, t, turn);
      let by = near(now.yaw, next.yaw);
      const front = near(turn, next.yaw) - near(turn, now.yaw);
      if (Math.abs(front) > Math.PI) by = front; // past the own chest, a head can't go around the back
      const far = Math.hypot(by, next.pitch - now.pitch);
      // A big turn of the head takes longer than a small one.
      const over = l.over ?? 0.34 + far * 0.42;
      const u = l.even ? evenEase((t - l.at) / over, l.even) : reachEase((t - l.at) / over);
      now = { yaw: now.yaw + by * u, pitch: mix(now.pitch, next.pitch, u) };
    }
    return now;
  };
}
