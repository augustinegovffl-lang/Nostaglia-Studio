// How something on wheels drives away along a road: it starts gently, its wheels stay on the ground and turn exactly as far as they roll, and its body
// hangs on springs above them, so every hollow of the road is felt a moment later. Only numbers, no drawing, so the app, the page, the sound and the
// tests all go by the same ones. It is worked out once, and any moment of it comes out the same however often it is asked for.
//
// thing.drive: { from, line, axles, slope, yaw, pace, engine, top, stands }
//   from    the second in which it starts to roll. Until then it stands where its keys say
//   line    where it goes, from the spot where it stands: [[side, far, high, quick], ...] in metres. high: how much higher the ground is there than below
//           it now. quick: how many times as fast as usual it is there
//   axles   its two outermost wheels as { x, y, r }: how far to the right of the spot where it touches the ground, how high its lowest point is, and how
//           large it is, all in metres
//   slope   how it stands before, in degrees, as thing.slope. yaw: the same for how it is turned in depth, as thing.yaw
//   pace    metres in a second that it gets to on flat ground
//   engine  the second in which its engine is turned on
//   top     metres along the line after which the road goes down behind the top of a hill
//   stands  it goes nowhere, and only its body trembles while its engine runs
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const soft = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
const RAD = Math.PI / 180;

export const PACE = 3; // metres in a second
const PULL = 1.15; // so much faster it gets in every second, at most
const FELT = 1.1; // seconds after which it pulls as much as it can
const LEAST = 0.4; // times the usual pace, uphill as well
const EVERY = 0.02; // metres from one point of the ground to the next
const STEP = 1 / 240; // seconds from one step of the springs to the next
const KEPT = 2; // every so many of them are kept
const SWINGS = 1.45; // how often in a second its body would go up and down on its springs
const LOSES = 0.3; // how much of that is taken away again. 1 would be all of it at once
const REACH = 0.09; // metres that a spring gives way at most
const SQUATS = 0.011; // metres that its back goes down for every metre a second in a second, and its front up
const MOST = 40; // seconds
// How uneven a dirt road is: [metres from one hump to the next, metres up and down]
const HUMPS = [[2.6, 0.026], [0.95, 0.011], [0.38, 0.0035]];

// ---------- The road ----------
// A smooth line through a few points, as points that lie EVERY metres apart on the ground. It goes on straight before its first point and after its last one.
export function roadThrough(line) {
  const pts = line.map(([side, far, high = 0, quick = 1]) => [side, far, high, quick]).filter((p, i, all) => !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 0.05);
  if (pts.length < 2) pts.push([pts[0][0] + 1, ...pts[0].slice(1)]);
  // Through all of them, without a corner and without swinging out where two are close together.
  const at = [0];
  for (let i = 1; i < pts.length; i += 1) at.push(at[i - 1] + Math.sqrt(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])));
  const before = pts[0].map((v, k) => 2 * v - pts[1][k]);
  const after = pts.at(-1).map((v, k) => 2 * v - pts.at(-2)[k]);
  const all = [before, ...pts, after];
  const u = [at[0] - (at[1] - at[0]), ...at, at.at(-1) + (at.at(-1) - at.at(-2))];
  const fine = [];
  for (let i = 1; i < all.length - 2; i += 1) {
    const n = Math.max(8, Math.ceil(Math.hypot(all[i + 1][0] - all[i][0], all[i + 1][1] - all[i][1]) / 0.02));
    for (let j = 0; j < n; j += 1) {
      const t = u[i] + ((u[i + 1] - u[i]) * j) / n;
      const ab = (p, q, a, b) => p.map((v, k) => (v * (b - t) + q[k] * (t - a)) / (b - a));
      const [p, q, r] = [ab(all[i - 1], all[i], u[i - 1], u[i]), ab(all[i], all[i + 1], u[i], u[i + 1]), ab(all[i + 1], all[i + 2], u[i + 1], u[i + 2])];
      fine.push(ab(ab(p, q, u[i - 1], u[i + 1]), ab(q, r, u[i], u[i + 2]), u[i], u[i + 1]));
    }
  }
  fine.push(pts.at(-1));
  // The same, evenly.
  const gone = [0];
  for (let i = 1; i < fine.length; i += 1) gone.push(gone[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const long = gone.at(-1);
  const many = Math.max(2, Math.round(long / EVERY) + 1);
  const road = Array.from({ length: 4 }, () => new Float64Array(many));
  for (let i = 0, k = 0; i < many; i += 1) {
    const s = Math.min(long, (i * long) / (many - 1));
    while (k < gone.length - 2 && gone[k + 1] < s) k += 1;
    const w = clamp((s - gone[k]) / Math.max(1e-9, gone[k + 1] - gone[k]));
    for (let c = 0; c < 4; c += 1) road[c][i] = mix(fine[k][c], fine[k + 1][c], w);
  }
  const every = long / (many - 1);
  const read = (list, s) => {
    const x = s / every;
    if (x <= 0) return list[0] + x * (list[1] - list[0]);
    if (x >= many - 1) return list[many - 1] + (x - many + 1) * (list[many - 1] - list[many - 2]);
    const i = Math.min(many - 2, Math.floor(x));
    return mix(list[i], list[i + 1], x - i);
  };
  return { long, every, many, side: (s) => read(road[0], s), far: (s) => read(road[1], s), high: (s) => read(road[2], s), quick: (s) => clamp(read(road[3], clamp(s, 0, long)), 0.1, 6) };
}
// The humps and hollows, always the same ones, and seldom two alike.
const chance = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return 2 * (v - Math.floor(v)) - 1; };
export const humpsAt = (s) => HUMPS.reduce((sum, [long, high], k) => { const x = s / long + 7.3 * k; const i = Math.floor(x); return sum + high * mix(chance(i, k), chance(i + 1, k), soft(x - i)); }, 0);
// A wheel doesn't get down into a hole that is narrower than itself, and it comes onto a stone before its middle is there. So this is how high its lowest
// point is above the road, at every point of a list.
function rolledOver(list, every, r) {
  const n = Math.max(1, Math.floor((0.92 * r) / every));
  const up = Array.from({ length: n + 1 }, (_, i) => Math.sqrt(Math.max(0, r * r - (i * every) ** 2)) - r);
  return list.map((_, i) => { let most = -Infinity; for (let k = -n; k <= n; k += 1) most = Math.max(most, list[clamp(i + k, 0, list.length - 1)] + up[Math.abs(k)]); return most; });
}

// ---------- All of it, worked out once ----------
const known = new Map(); // the last ones, by everything that is known about them
const mine = new WeakMap(); // and the same by the very object that somebody asked with
export function driveOf(drive) {
  if (mine.has(drive)) return mine.get(drive);
  const all = known.get(JSON.stringify(drive)) ?? workedOut(drive);
  mine.set(drive, all);
  return all;
}
function workedOut(drive) {
  const key = JSON.stringify(drive);
  const road = roadThrough(drive.line);
  const to = road.side(road.long * 0.5) >= road.side(0) ? 1 : -1; // to the right, or to the left
  // Seen along the way: where its back and its front wheels are.
  const own = (drive.axles?.length > 1 ? drive.axles : [{ x: -0.5, y: 0, r: 0.3 }, { x: 0.5, y: 0, r: 0.3 }]).map((w) => ({ ...w, x: w.x * to })).sort((a, b) => a.x - b.x);
  const [back, front] = [own[0], own.at(-1)];
  const apart = Math.max(0.2, front.x - back.x);
  const usual = Math.atan2(front.y - back.y, apart); // its wheels may not be on one line in the picture
  // The ground below each of them, from a little before its own first spot to a little behind the end. The humps begin where it starts, so that it stands
  // there as it stood before.
  const [first, last] = [back.x - 1.5, road.long + Math.max(0, front.x) + 12];
  const many = Math.ceil((last - first) / EVERY) + 1;
  const ground = own.length && [back, front].map((w) => {
    const usual_ = humpsAt(w.x);
    const list = Float64Array.from({ length: many }, (_, i) => { const s = first + i * EVERY; return road.high(s) + humpsAt(s) - usual_ * (1 - soft((s - w.x) / 3)); });
    const over = rolledOver(list, EVERY, w.r);
    return (s) => { const x = clamp((s - first) / EVERY, 0, many - 1.001); const i = Math.floor(x); return mix(over[i], over[i + 1], x - i); };
  });
  const steep = (s) => (road.high(s + 0.4) - road.high(s - 0.4)) / 0.8;

  const begins = Math.min(drive.from, drive.engine ?? drive.from);
  const rows = { s: [], v: [], a: [], rolled: [], up: [[], []], gives: [[], []] };
  const [w, much] = [2 * Math.PI * SWINGS, 2 * LOSES * 2 * Math.PI * SWINGS];
  let [s, v, a, rolled, lies] = [0, 0, 0, 0, (drive.slope ?? 0) * RAD * to];
  const below = () => [back, front].map((x, i) => ground[i](s + x.x * Math.cos(lies)));
  let low = below();
  const u = [...low]; // how high the body is above each axle, seen as if its springs were at rest
  // The engine shakes it when it is turned on.
  const du = [-0.045, 0.045];
  if (drive.engine === undefined) du.fill(0);
  let t = begins;
  for (let k = 0; t < begins + MOST && s < road.long + 4; k += 1, t += STEP) {
    if (k % KEPT === 0) { rows.s.push(s); rows.v.push(v); rows.a.push(a); rows.rolled.push(rolled); for (const i of [0, 1]) { rows.up[i].push(low[i]); rows.gives[i].push(u[i] - low[i]); } }
    if (t >= drive.from) {
      const hill = Math.atan(steep(s));
      const wants = (drive.pace ?? PACE) * road.quick(s) * clamp(1 - 1.1 * Math.sin(hill), LEAST, 1.25);
      const pulls = clamp((wants - v) / 0.8, -1.4, PULL * Math.max(1, road.quick(s)) * soft((t - drive.from) / FELT));
      a += (pulls - a) * (1 - Math.exp(-STEP / 0.18));
      v = Math.max(0, v + a * STEP);
      s += v * Math.cos(hill) * STEP;
      rolled += v * STEP;
    }
    const now = below();
    lies = Math.asin(clamp((now[1] - now[0]) / apart, -0.8, 0.8));
    for (const i of [0, 1]) {
      const rests = now[i] + SQUATS * a * (i ? 1 : -1);
      du[i] += (-w * w * (u[i] - rests) - much * (du[i] - (now[i] - low[i]) / STEP)) * STEP;
      u[i] += du[i] * STEP;
      const far = u[i] - now[i];
      if (Math.abs(far) > REACH) { u[i] = now[i] + Math.sign(far) * REACH; du[i] = (now[i] - low[i]) / STEP; }
    }
    low = now;
  }
  const ends = begins + (rows.s.length - 1) * STEP * KEPT;
  const read = (list, x) => { const i = Math.min(list.length - 2, Math.floor(x)); return mix(list[i], list[i + 1], x - i); };
  // How it lies on its wheels, with its spot, for two heights of the ground.
  const lying = ([p, q]) => { const angle = Math.asin(clamp((q - p) / Math.hypot(apart, front.y - back.y), -0.9, 0.9)) - usual; return { angle, high: p - back.x * Math.sin(angle) - back.y * Math.cos(angle) }; };
  const stood = lying(rows.up.map((list) => list[0]));
  const off = { angle: (drive.slope ?? 0) * RAD * to - stood.angle, high: -stood.high };
  // Where its spot is after so many metres, and which way it points, with its wheels on the middle of the road.
  const k = -back.x / apart; // where between its axles the spot is that touches the ground
  const onRoad = (way, lean) => {
    const [p, q] = [back, front].map((x) => { const m = way + x.x * Math.cos(lean); return [road.side(m), road.far(m)]; });
    return [mix(p[0], q[0], k), mix(p[1], q[1], k), Math.atan2((q[1] - p[1]) * to, (q[0] - p[0]) * to) / RAD];
  };
  // The road may turn already where its front wheels stand. It begins exactly as it stood all the same, and gets onto the road within its first metres.
  const beside = onRoad(0, (drive.slope ?? 0) * RAD * to).map((v, i) => [drive.line[0][0], drive.line[0][1], drive.yaw ?? 0][i] - v);
  // t: seconds of the scene.
  const at = (time) => {
    const x = clamp((time - begins) / (STEP * KEPT), 0, rows.s.length - 1.001);
    const way = read(rows.s, x);
    const { angle, high } = lying(rows.up.map((list) => read(list, x)));
    const lean = angle + off.angle;
    const [side, far, yaw] = onRoad(way, lean).map((v, i) => v + beside[i] * (1 - soft(way / 2)));
    const [ga, gb] = rows.gives.map((list) => read(list, x));
    // The engine runs unevenly as long as it stands.
    const runs = drive.engine === undefined || time < drive.engine + 0.45 ? 0 : 0.0011 * (1 - 0.6 * clamp(read(rows.v, x) / 2)) * soft((time - drive.engine - 0.45) / 0.3);
    const shakes = runs * (Math.sin(time * 55) + 0.6 * Math.sin(time * 71.3 + 1));
    return {
      way, speed: read(rows.v, x), faster: read(rows.a, x), rolled: read(rows.rolled, x) * to,
      side, far, ground: high + off.high, slope: (lean * to) / RAD, yaw,
      body: { up: mix(ga, gb, k) + shakes, turn: Math.atan2(gb - ga, apart) * to + 0.4 * shakes },
    };
  };
  // When it has come so far, in seconds of the scene, or null when it never does.
  const when = (far) => { const i = rows.s.findIndex((x) => x >= far); return i < 0 ? null : begins + (i - (i ? (rows.s[i] - far) / Math.max(1e-9, rows.s[i] - rows.s[i - 1]) : 0)) * STEP * KEPT; };
  const all = { to, road, back, front, at, when, begins, ends, long: road.long, wheel: (i, m) => { const k = [back, front][i]; const x = m + k.x; return { side: road.side(x), far: road.far(x), high: ground[i](x) + off.high }; } };
  if (known.size > 11) known.delete(known.keys().next().value);
  known.set(key, all);
  return all;
}

// A flat picture shows its side and nothing else. From further and further behind it would get as thin as a strip, so then it turns along a little with
// whoever looks at it, and never by more than TURNED away from them. where: as at() gives it. eye: [x, y, z]. Gives the yaw to show it with, in degrees.
const TURNED = 35 * RAD;
export function shownFrom({ side, far, yaw, way }, [x, , z]) {
  const off = Math.atan2(-z - far, x - side) + Math.PI / 2 - yaw * RAD;
  const is = off - 2 * Math.PI * Math.round(off / (2 * Math.PI));
  return yaw + ((is - TURNED * Math.tanh(is / TURNED)) / RAD) * soft(way / 1.5);
}

// ---------- The dust behind its wheels ----------
const LASTS = 2.6; // seconds
const APART = [0.17, 0.3]; // metres that a back and a front wheel roll from one puff to the next
// What hangs in the air at a moment, as { side, far, high, low, wide, much, turn, seed, near }: where the middle of each puff is, how high the ground is below
// it, how wide it is in metres, how much of it is seen, from 0 to 1, how it is turned, and whether it is between the viewer and the wheels. wind: metres a second to the right.
export function dustOf(drive, time, { wind = 0.35, most = 90 } = {}) {
  const all = driveOf(drive);
  const now = all.at(time);
  const puffs = [];
  for (const [i, every] of APART.entries()) {
    for (let n = Math.floor(now.way / every); n >= 1 && puffs.length < most; n -= 1) {
      const born = all.when(n * every);
      if (born === null) continue;
      const age = time - born;
      if (age > LASTS) break;
      const then = all.at(born);
      const r = (k) => chance(n * 3 + i * 1009, 11 + k);
      // It rises where a wheel turns quickly or pulls, and dies down in the grass behind the hill.
      const strong = clamp((then.speed - 0.25) / 1.8) * (0.55 + 0.45 * clamp(then.faster)) * (i ? 0.4 : 1) * (0.7 + 0.3 * r(0));
      if (strong < 0.02) continue;
      const from = all.wheel(i ? 1 : 0, then.way - 0.1);
      const thrown = 1 - Math.exp(-age / 0.5);
      const [dx, dz] = [Math.cos(then.yaw * RAD) * all.to, Math.sin(then.yaw * RAD) * all.to];
      const behind = -thrown * (0.1 + 0.16 * then.speed) * (1 + 0.4 * r(1));
      const aside = 0.3 * thrown * r(2);
      puffs.push({
        side: from.side + dx * behind - dz * aside + wind * age * (0.6 + 0.4 * r(3)), far: from.far + dz * behind + dx * aside,
        low: from.high, high: from.high + 0.05 + thrown * (0.16 + 0.12 * r(4)) * (0.5 + 0.25 * then.speed) + 0.07 * age,
        wide: 0.16 + 0.5 * (1 - Math.exp(-age / 1.1)) * (1 + 0.3 * r(5)) + 0.07 * age,
        much: strong * (1 - Math.exp(-age / 0.09)) * (1 - age / LASTS) ** 1.7, turn: Math.PI * r(6), seed: (n * 7 + i * 3) % 61, near: aside * all.to < 0,
      });
    }
  }
  return puffs;
}

// The road of a place was measured in a picture that was painted from one spot, road.from: [side, far]. That picture lies on the flat ground, and further away on
// a wall all around the viewer. What is painted higher than the flat ground, such as a hill with the road over it, is therefore seen at another spot by somebody
// who stands somewhere else, and whoever drives there has to go along with it, or their wheels would leave the painted road. at: [side, far] of the viewer. eye:
// how high their eyes are. wall: how far away that wall is. Gives the road as it is seen from there. Behind its top it goes on as it is.
export function roadFrom(road, at, { eye, wall }) {
  const by = road?.from && [at[0] - road.from[0], at[1] - road.from[1]];
  if (!by || Math.hypot(...by) < 1e-3) return road;
  let k = 0;
  const line = road.line.map((p, i) => {
    if (i <= (road.top ?? Infinity)) {
      const [dx, dz] = [p[0] - road.from[0], p[1] - road.from[1]];
      const long = Math.max(1e-6, dx * dx + dz * dz);
      const aside = by[0] * dx + by[1] * dz;
      const [ground, far] = [p[2] < eye - 1e-3 ? eye / (eye - p[2]) : Infinity, (aside + Math.sqrt(Math.max(0, aside * aside - long * (by[0] ** 2 + by[1] ** 2 - wall * wall)))) / long];
      k = 1 - 1 / Math.max(0.3, Math.min(ground, far));
    }
    return [p[0] + by[0] * k, p[1] + by[1] * k, ...p.slice(2)];
  });
  return { ...road, line, ...(road.rest && { rest: [road.rest[0] + by[0], road.rest[1] + by[1], road.rest[2]] }) };
}

// ---------- The way from where it stands ----------
const JOINS = 3.6; // metres until it is on the middle of the road
// at: { side, far } where it stands. slope and yaw: how, in degrees. road: { line, top }, line: [[side, far, high, quick], ...] of the place, high above the flat
// ground of the picture. to: 1 when it leaves to the right, -1 to the left. top and hidden are the numbers of points of that line: where the hill is highest,
// and between which two nobody can see what drives there. Gives the line of a drive, and how many metres along it these are.
export function wayFrom({ side, far }, { slope = 0, yaw = 0, to = 1, road = null, long = 16 } = {}) {
  const [c, s, up] = [Math.cos(yaw * RAD), Math.sin(yaw * RAD), Math.tan(slope * RAD)];
  const ahead = (m) => [side + c * m * to, far + s * m * to, up * m * to];
  if (!(road?.line?.length > 1)) return { line: [[side, far, 0], ahead(1.2), ahead(2.4), ahead(long * 0.5), ahead(long)], top: null, hidden: null };
  const points = to < 0 ? [...road.line].reverse() : road.line;
  // Which part of the road is right before it.
  let [best, at] = [Infinity, 0];
  let gone = 0;
  const along = points.map((p, i) => (gone += i ? Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0));
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1], points[i]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const k = clamp(((side - a[0]) * dx + (far - a[1]) * dz) / Math.max(1e-9, dx * dx + dz * dz));
    const away = Math.hypot(a[0] + dx * k - side, a[1] + dz * k - far);
    if (away < best - 1e-6) { best = away; at = mix(along[i - 1], along[i], k); }
  }
  const rest = points.filter((_, i) => along[i] > at + JOINS - 0.4);
  const line = [[side, far, 0], ahead(1.1), ...rest.map((p) => [...p])];
  const way = roadThrough(line);
  const metres = (i) => {
    const p = road.line[i];
    let [near, found] = [Infinity, 0];
    for (let m = 0; m <= way.long; m += 0.05) { const away = Math.hypot(way.side(m) - p[0], way.far(m) - p[1]); if (away < near - 1e-9) { near = away; found = m; } }
    return Math.round(found * 100) / 100;
  };
  return { line, top: road.top === undefined ? null : metres(road.top), hidden: road.hidden ? road.hidden.map(metres).sort((p, q) => p - q) : null };
}
// When all of it is out of sight behind the top of the hill for somebody whose eyes are at a spot, [x, y, z], in seconds of the scene. tall: how high it is,
// ends: how far it reaches to the left and to the right of its spot, in metres. Nothing when it never gets there.
export function goneAt(drive, [x, y, z], { tall, ends }) {
  const all = driveOf(drive);
  const from = drive.top === undefined ? null : all.when(drive.top);
  if (from === null) return null;
  const rises = (side, far, high) => (high - y) / Math.max(0.5, Math.hypot(side - x, far + z));
  const crest = rises(all.road.side(drive.top), all.road.far(drive.top), all.road.high(drive.top) - 0.15);
  for (let t = from; t <= all.ends; t += 0.02) {
    const { side, far, ground, slope, yaw } = all.at(t);
    const [c, s] = [Math.cos(slope * RAD), Math.sin(slope * RAD)];
    const over = ends.some((e) => { const m = c * e - s * tall; return rises(side + Math.cos(yaw * RAD) * m, far + Math.sin(yaw * RAD) * m, ground + s * e + c * tall) > crest; });
    if (!over) return t;
  }
  return all.ends;
}
