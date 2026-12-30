// Joints for a flat picture. Somebody puts points on the head, the shoulders, elbows, hands, hips, knees and feet of the one picture that they have, and
// then that picture itself can walk, wave and take something. Nothing is drawn anew: every point that is seen comes out of the picture. Only what was
// hidden behind an arm, and is seen once the arm has gone away, is filled with the colours around it.
//
// This file finds out which part of the picture belongs to which limb, what lies behind it, and how each part bends around its joints. How they move is
// in puppet.js. Only numbers in and out, no page, so tests can look at it.
//
// asset.joints: { turn, top, neck, hips, left: { arm, leg }, right: { arm, leg }, behind, more }
//   turn: which way it looks in the picture, 0 to the viewer, 90 to the right side of the picture, -90 to the left one, 45 halfway
//   top, neck, hips: [x, y], in parts of the picture: the top of the head, where the head turns, and the middle between the legs
//   arm: [shoulder, elbow, hand].  leg: [hip, knee, foot], the foot at the ankle. Whoever has a limb that can't be seen doesn't have it here
//   left, right: of whoever it is, so with turn 0 the left arm is on the right side of the picture
//   behind: ['left arm', …], what lies behind the body and not in front of it.  more: there is something else in the picture, such as a car, that stays as it is
import { clamp, mix, RAD, soft } from './moves.js';

export const SIDES = ['left', 'right'];
export const LIMBS = ['left arm', 'right arm', 'left leg', 'right leg'];
export const PARTS = ['torso', 'head', ...LIMBS, 'rest']; // the number of a part is its place in here
export const TURNS = [0, 45, 90, -45, -90];
// Every part that turns by itself. A limb has three: the upper and the lower one, and the hand or the foot.
export const BONES = ['pelvis', 'torso', 'head', ...LIMBS.flatMap((l) => [0, 1, 2].map((i) => `${l} ${i}`))];
// What somebody with joints does as long as nobody has chosen anything: they stay as they were drawn, and only breathe a little.
export const DRAWN = 'As in the picture';
export const boneOf = (limb, i) => 3 + LIMBS.indexOf(limb) * 3 + i;
const limbIn = (joints, limb) => { const [side, what] = limb.split(' '); return joints?.[side]?.[what] ?? null; };
const V = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const long = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const l = long(a) || 1; return [a[0] / l, a[1] / l]; };
const between = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k)];

// ---------- What is saved ----------
export function cleanJoints(j) {
  const point = (p) => (Array.isArray(p) && [0, 1].every((i) => Number.isFinite(p[i])) ? [0, 1].map((i) => Math.round(clamp(p[i], -0.2, 1.2) * 1e5) / 1e5) : null);
  const chain = (c) => { const all = (Array.isArray(c) ? c : []).slice(0, 3).map(point); return all.length === 3 && all.every(Boolean) ? all : null; };
  if (!j || typeof j !== 'object') return null;
  const [top, neck, hips] = [point(j.top), point(j.neck), point(j.hips)];
  if (!top || !neck || !hips) return null;
  const side = (s) => Object.fromEntries(['arm', 'leg'].map((what) => [what, chain(j[s]?.[what])]).filter(([, c]) => c));
  const behind = LIMBS.filter((l) => Array.isArray(j.behind) && j.behind.includes(l));
  return { turn: TURNS.includes(j.turn) ? j.turn : 0, top, neck, hips, left: side('left'), right: side('right'), ...(behind.length && { behind }), ...(j.more === true && { more: true }) };
}
// The same joints in a part of the picture, [x, y, w, h] in points of the whole, which has W times H of them. In heights of that part, from its top left.
export function jointsWithin(joints, [x, y, , h], [W, H]) {
  const at = ([px, py]) => [(px * W - x) / h, (py * H - y) / h];
  const all = Object.fromEntries(LIMBS.map((l) => [l, limbIn(joints, l)?.map(at)]).filter(([, c]) => c));
  return { turn: joints.turn, behind: joints.behind ?? [], more: !!joints.more, top: at(joints.top), neck: at(joints.neck), hips: at(joints.hips), limbs: all };
}
// Which limbs it really has. Somebody who is seen from the side often shows only one arm and one leg, because the other one is right behind it. That one
// is the same picture a second time.
export const twinOf = (limb) => limb.replace(/^\w+/, (s) => (s === 'left' ? 'right' : 'left'));
export const isAside = (turn) => Math.abs(turn) > 60;
// What a flat picture with joints can do, said the way a 3D file says it, see figures3d.js. null for everything else. Somebody who is seen from the front
// neither sits nor kneels: their legs would have to come out of the picture, and nobody has drawn how that looks.
export function doesOf(asset) {
  const { joints } = asset ?? {};
  if (asset?.kind !== 'picture' || !joints) return null;
  const [arms, legs] = ['arm', 'leg'].map((what) => SIDES.some((s) => joints[s]?.[what]));
  const moves = [arms && 'Stands', legs && 'Walks', arms && 'Waves goodbye', arms && 'Reaches forward', ...(legs && isAside(joints.turn) ? ['Sits', arms && 'Sits at a steering wheel', 'Kneels down'] : [])];
  return { clips: [{ name: DRAWN, label: DRAWN, seconds: 12, made: true }], moves: moves.filter(Boolean), can: { move: true, reach: arms, walk: legs } };
}

// ---------- Which way it looks, and with which hand it takes something ----------
const QUICK = 0.26; // seconds
// Somebody who is drawn from the side looks where they go. When that is the other way, the picture is turned over around its own middle, as quickly as
// somebody turns around. Gives when: [{ at, to }], with 1 for as it was drawn and -1 for turned over. first: how it is shown in the beginning.
export function turnsOver(thing, turn) {
  let is = thing.turn ? -1 : 1;
  const list = [];
  if (Math.abs(turn) >= 45 && !thing.glides) {
    thing.keys.slice(1).forEach((b, i) => {
      const a = thing.keys[i];
      const [side, far] = [b.side - a.side, Math.abs(b.far - a.far)];
      if (Math.abs(side) < 0.12 || Math.abs(side) < 0.2 * far) return; // it only comes closer or goes away
      const to = Math.sign(side) * Math.sign(turn);
      if (to !== is) list.push({ at: a.t, to });
      is = to;
    });
  }
  // Whoever goes right from the first moment on has turned around before.
  const first = list[0]?.at < QUICK ? list.shift().to : thing.turn ? -1 : 1;
  return { first, list };
}
// How it is turned at a moment, from -1 to 1. In between it is seen from its edge.
export function flippedAt({ first, list }, t) {
  let is = first;
  for (const { at, to } of list) {
    if (t <= at - QUICK / 2) break;
    is = t < at + QUICK / 2 ? is * Math.cos(((t - at) / QUICK + 0.5) * Math.PI) : to;
  }
  return Math.abs(is) < 0.04 ? 0.04 * (Math.sign(is) || 1) : is;
}

// The arm of the picture that takes something, and the hand that this is for the movements: { limb, hand }. across: on which side of the picture, as it was
// drawn, it gets it. Seen from the side that is always the nearer hand, and that one is the right one of the movements, see puppet.js.
export function handFor(joints, across = 1) {
  const arms = SIDES.filter((s) => joints[s]?.arm);
  if (!arms.length) return null;
  if (Math.abs(joints.turn) >= 45) { const near = joints.turn > 0 ? 'right' : 'left'; return { limb: `${arms.includes(near) ? near : arms[0]} arm`, hand: arms.includes(near) || isAside(joints.turn) ? 'right' : 'left' }; }
  const there = arms.find((s) => (joints[s].arm[0][0] - joints.neck[0]) * across > 0) ?? arms[0];
  return { limb: `${there} arm`, hand: there };
}
// Where a hand is that hangs beside the body with something in it: [across, up] from the point where the picture touches the ground. arm: its three points.
// All of it in the same unit, so not in parts of the picture.
export function hangingAt(arm, { neck, turn }, foot) {
  const reach = long(V(arm[1], arm[0])) + long(V(arm[2], arm[1]));
  const out = Math.abs(turn) >= 45 ? 0.3 * Math.sign(turn) : 0.2 * (Math.sign(arm[0][0] - neck[0]) || 1);
  return [arm[0][0] + out * reach - foot[0], foot[1] - arm[0][1] - 0.95 * reach];
}

// ---------- Which part is which ----------
const EDGE = 4.5; // what it costs to go over a line in the picture, compared with going as far as half a limb is thick
const SEEN = 40; // from this much of its colour on, a point of the picture is there

const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;
const middleOf = (list) => { const all = [...list].sort((a, b) => a - b); return all[all.length >> 1]; };
// How thick a limb is, from its middle to its side, in points. to the end: how far it is from the bone to where the picture ends. Next to the body that is
// only known on the other side, so the nearer one counts, and over all of its length the middle of that. to the line: how far it is to the first line.
// free: half of how wide it is, where nothing is on either side of it for most of its length, otherwise null. uneven: so much further it may be to the one
// side than to the other for that.
function thickness({ there, light, a, b }, w, h, from, to, most, uneven = 1.7) {
  const way = unit(V(to, from));
  const side = [-way[1], way[0]];
  const [ends, lines, wide] = [[], [], []];
  for (let i = 1; i < 14; i += 1) {
    const p = between(from, to, i / 14);
    const go = (s) => {
      let [first, line] = [0, 0]; // where the first line begins, and where it ends
      for (let r = 0.5; r <= most; r += 0.5) {
        const [x, y] = [Math.floor(p[0] + side[0] * r * s), Math.floor(p[1] + side[1] * r * s)];
        const k = y * w + x;
        if (x < 0 || y < 0 || x >= w || y >= h || !there[k]) return [r, first ? line : r];
        const before = Math.max(0, r - 1.5);
        const was = Math.floor(p[1] + side[1] * before * s) * w + Math.floor(p[0] + side[0] * before * s);
        if ((!first || r < first + Math.max(4, 0.35 * first)) && Math.hypot(light[k] - light[was], a[k] - a[was], b[k] - b[was]) > 0.16) { first ||= r; line = r; }
      }
      return [most, first ? line : most];
    };
    const [one, two] = [go(1), go(-1)];
    ends.push(Math.min(one[0], two[0]));
    lines.push(one[1], two[1]);
    const [near, far] = [Math.min(one[0], two[0]), Math.max(one[0], two[0])];
    if (far < most && far < uneven * near + 0.02 * most) wide.push((near + far) / 2);
  }
  return { end: middleOf(ends), line: middleOf(lines), free: wide.length > 6 ? middleOf(wide) : null };
}
const farFrom = (p, a, b) => { const [ab, ap] = [V(b, a), V(p, a)]; const k = clamp(dot(ap, ab) / (dot(ab, ab) || 1)); return Math.hypot(ap[0] - ab[0] * k, ap[1] - ab[1] * k); };
const FLAT = 0.75; // a foot is as much thinner than its leg
const farFromAll = (p, points) => { let far = Infinity; for (let i = 1; i < points.length; i += 1) far = Math.min(far, farFrom(p, points[i - 1], points[i]) / (i > 2 ? FLAT : 1)); return far; };

// picture: { data, width, height }, four numbers from 0 to 255 for every point, the colour without its transparency multiplied in. skin: from
// jointsWithin. Gives { width, height, of, thick }: of says for every point which part it belongs to (its number and one more, 0 for nothing), and thick
// how thick every part is, in heights of the picture.
export function partsOf({ data, width: w, height: h }, skin) {
  const n = w * h;
  const there = new Uint8Array(n);
  const [light, a, b] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i += 1) {
    const k = i * 4;
    there[i] = data[k + 3] > SEEN ? 1 : 0;
    const [r, g, u] = [data[k] / 255, data[k + 1] / 255, data[k + 2] / 255];
    light[i] = 0.3 * r + 0.59 * g + 0.11 * u;
    a[i] = 0.7 * (r - light[i]);
    b[i] = 0.7 * (u - light[i]);
  }
  const points = { there, light, a, b };
  const at = (p) => [p[0] * h, p[1] * h];
  const [top, neck, hips] = [skin.top, skin.neck, skin.hips].map(at);
  const limbs = Object.fromEntries(Object.entries(skin.limbs).map(([l, c]) => [l, c.map(at)]));
  const body = long(V(neck, hips));
  // ---------- How thick everything is ----------
  const thick = {};
  for (const [l, c] of Object.entries(limbs)) {
    const all = long(V(c[1], c[0])) + long(V(c[2], c[1]));
    const [least, usual, most] = l.endsWith('arm') ? [0.06, 0.13, 0.3] : [0.08, 0.17, 0.42];
    const [one, two] = [[c[0], c[1]], [c[1], c[2]]].map(([from, to]) => thickness(points, w, h, from, to, all, l.endsWith('arm') ? 2.6 : 1.7));
    // The first line counts unless it comes so early that it must be a pattern on the limb.
    const line = middleOf([one.line, two.line, Math.min(one.line, two.line)]);
    // An arm in front of the body has the sides of the body on both sides, and a leg in front of the other one those of that. So that doesn't count.
    const apart = (i) => mean([0.25, 0.5, 0.75].map((k) => { const p = between(c[i], c[i + 1], k); const [ab, ap] = [V(neck, hips), V(p, hips)]; return Math.abs(ab[0] * ap[1] - ab[1] * ap[0]) / body; }));
    const alone = (v, i) => v !== null && (l.endsWith('arm') ? v < 0.6 * apart(i) : !isAside(skin.turn) || !limbs[twinOf(l)]);
    const free = [one.free, two.free].filter(alone);
    const known = free.length > 1 ? (free[0] + free[1]) / 2 : free.length ? free[0] * 1.1 : null;
    thick[l] = clamp(known ?? Math.min(one.end, two.end * 1.25, line > 0.55 * usual * all ? line : usual * all), Math.max(1.5, least * all), Math.max(2, most * all));
  }
  thick.head = clamp(thickness(points, w, h, neck, top, 3 * long(V(top, neck))).end, 0.25 * long(V(top, neck)), 1.6 * long(V(top, neck)));
  const [ls, rs] = [limbs['left arm']?.[0], limbs['right arm']?.[0]];
  const own = thickness(points, w, h, between(hips, neck, 0.15), between(hips, neck, 0.85), 2 * body).end;
  const shoulders = ls && rs && !isAside(skin.turn) ? Math.max(0.22 * body, 0.5 * long(V(ls, rs))) : Infinity;
  thick.torso = Math.max(2, Math.min(own, shoulders, 1.6 * body));
  // ---------- From where they grow ----------
  // Each part begins along its bones and grows from there. It goes slower where it leaves the shape that such a part has, and over a line it only gets at a
  // price. Where two of them meet is the border. What lies in front gets the line between the two.
  const order = orderOf(skin);
  const up = unit(V(neck, hips));
  const kinds = PARTS.map((name, part) => {
    const all = { part, rank: order.indexOf(name) };
    if (LIMBS.includes(name)) return limbs[name] && { ...all, bones: [between(limbs[name][0], limbs[name][1], 0.12), ...limbs[name].slice(1), ...footOf(name, limbs[name][2], thick[name], skin.turn)], thick: thick[name], inside: 0.5, line: 0.6, slow: 3 };
    if (name === 'torso') return { ...all, bones: [hips, between(hips, neck, 0.97)], thick: thick.torso, inside: 0.6, line: 1, slow: 0.4 };
    if (name === 'head') return { ...all, bones: [between(neck, top, 0.32), between(neck, top, 0.93)], thick: thick.head, inside: 0.55, line: 0.85, slow: 0.6 };
    return null;
  }).filter(Boolean);
  const dist = new Float32Array(n).fill(Infinity);
  const of = new Uint8Array(n);
  const done = new Uint8Array(n);
  // What was reached is kept in a row of baskets, one for every small step of the cost, so the next one is always found at once.
  const [STEP, MANY] = [0.02, 1024];
  const baskets = Array.from({ length: MANY }, () => []);
  const push = (i, much, part) => { const cost = Math.fround(much); if (cost >= dist[i]) return; dist[i] = cost; of[i] = part + 1; baskets[Math.floor(cost / STEP) % MANY].push(i, cost); };
  // How far every point is from the bones of each part, in how thick that is.
  const legs = !!(limbs['left leg'] || limbs['right leg']);
  const near = kinds.map((k) => {
    const f = new Float32Array(n).fill(4.5);
    const r = k.thick * 4.5;
    const [xs, ys] = [0, 1].map((c) => k.bones.map((p) => p[c]));
    const [x0, y0, x1, y1] = [Math.max(0, Math.floor(Math.min(...xs) - r)), Math.max(0, Math.floor(Math.min(...ys) - r)), Math.min(w, Math.ceil(Math.max(...xs) + r)), Math.min(h, Math.ceil(Math.max(...ys) + r))];
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) f[y * w + x] = Math.min(4.5, farFromAll([x + 0.5, y + 0.5], k.bones) / k.thick);
    // The body ends at the neck and at the legs. What is above that belongs to the head, or it is hair.
    if (k.part === 0) for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) { const p = [x + 0.5, y + 0.5]; const over = Math.max(dot(V(p, neck), up), legs ? -dot(V(p, hips), up) : 0); if (over > 0) f[y * w + x] = Math.min(4.5, Math.max(f[y * w + x], 1 + (6 * over) / body)); }
    // And the head ends where it sits on the neck. A beard goes on below that, but slowly.
    if (k.part === 1) for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) { const over = -dot(V([x + 0.5, y + 0.5], neck), up); if (over > 0) f[y * w + x] = Math.min(4.5, Math.max(f[y * w + x], 1.1) + (12 * over) / k.thick); }
    return f;
  });
  const limb = kinds.map((k) => LIMBS.includes(PARTS[k.part]));
  const isBody = kinds.map((k) => k.part === 0);
  const isHead = kinds.map((k) => k.part === 1);
  // Where the head sits on the body, and a little below that, neither of the two begins. So they meet at the line of a chin, or at a collar.
  const atNeck = (i) => dot([(i % w) + 0.5 - neck[0], ((i / w) | 0) + 0.5 - neck[1]], up) > -0.1 * body;
  // Nothing begins where something else lies in front of it, so not in the round end either with which an arm begins in the shoulder. That a head lies in front
  // of the neck doesn't count, because the neck is the body's.
  const hides = (i, q) => {
    const p = [(i % w) + 0.5, ((i / w) | 0) + 0.5];
    return kinds.some((o, m) => o.rank > kinds[q].rank && ((near[m][i] < 1.15 && !(isBody[q] && isHead[m])) || (limb[m] && !limb[q] && long(V(p, limbs[PARTS[o.part]][0])) < 1.25 * o.thick)));
  };
  // How far down a shirt or a coat goes over the legs nobody knows, so a leg begins further down and grows up to there.
  const covered = (i, q) => { if (!legs || !PARTS[kinds[q].part].endsWith('leg')) return false; const [hip, knee] = limbs[PARTS[kinds[q].part]]; const [ab, ap] = [V(knee, hip), [(i % w) + 0.5 - hip[0], ((i / w) | 0) + 0.5 - hip[1]]]; return dot(ap, ab) < 0.45 * dot(ab, ab); };
  for (let i = 0; i < n; i += 1) if (there[i]) kinds.forEach((k, q) => { if (near[q][i] <= k.inside && !(isBody[q] && atNeck(i)) && !hides(i, q) && !covered(i, q)) push(i, near[q][i] * 0.1, k.part); });
  // The body and the head are large, and an arm can lie right across them. So they also begin on both sides of it, wherever nothing else can be.
  for (const [q, k] of kinds.entries()) if (!limb[q]) for (let i = 0; i < n; i += 1) if (there[i] && near[q][i] < 0.95 && !(isBody[q] && atNeck(i)) && !kinds.some((o, m) => m !== q && near[m][i] < (limb[m] ? (isBody[q] && near[q][i] < 0.75 ? 1.35 : 1.7) : 1.05))) push(i, 0.25, k.part);
  // Somebody seen from the side has the arm over most of the body. Then it begins at what is left of it beside the arm.
  if (!of.some((v) => v === 1)) { const q = kinds.findIndex((k) => k.part === 0); for (let i = 0; i < n; i += 1) if (there[i] && near[q][i] < 1.5 && !kinds.some((o, m) => o.rank > kinds[q].rank && near[m][i] < 1.4)) push(i, 0.4, 0); }
  // A rucksack, a wide skirt, long hair or a lamp in the hand: what is far from all bones belongs to what it touches.
  for (const { points, part } of leftOver({ there, near, kinds, limbs, neck, up, more: skin.more }, w, h)) for (const i of points) push(i, 0.3, part);
  // What else is in the picture begins where nobody is.
  if (skin.more) for (let i = 0; i < n; i += 1) if (there[i] && kinds.every((k, q) => near[q][i] > (limb[q] ? 2.2 : 1.7))) push(i, 0, 6);
  const byPart = PARTS.map((_, part) => kinds.findIndex((k) => k.part === part));
  // Which limb is at home where: closer to its bones than it is thick. Others only get in there slowly, for example along the bright edge that the sun makes on
  // a sleeve, unless it is within their own shape as well.
  const home = new Int8Array(n).fill(-1);
  for (let i = 0; i < n; i += 1) if (there[i]) { let least = 1.15; for (let q = 0; q < kinds.length; q += 1) if (limb[q] && near[q][i] < least) { least = near[q][i]; home[i] = q; } }
  const usual = { thick: Math.max(3, 0.03 * h), line: 1, slow: 0 };
  for (let turn = 0, empty = 0; empty < MANY; turn = (turn + 1) % MANY) {
    const basket = baskets[turn];
    if (!basket.length) { empty += 1; continue; }
    empty = 0;
    for (let e = 0; e < basket.length; e += 2) {
      const [i, cost] = [basket[e], basket[e + 1]];
      if (done[i] || cost > dist[i]) continue;
      done[i] = 1;
      const part = of[i] - 1;
      const q = byPart[part];
      const { thick: r, line, slow } = q < 0 ? usual : kinds[q];
      const [x, y] = [i % w, (i / w) | 0];
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const [u, v] = [x + dx, y + dy];
        if ((!dx && !dy) || u < 0 || v < 0 || u >= w || v >= h) continue;
        const o = v * w + u;
        if (done[o]) continue;
        let step = (dx && dy ? 1.414 : 1) / r;
        if (!there[o]) step *= 7; else {
          if (q >= 0) step *= (1 + slow * Math.max(0, near[q][o] - 1.1) * 2) * (home[o] >= 0 && home[o] !== q && near[q][o] > 1.1 ? 5 : 1);
          if (there[i]) step += EDGE * line * Math.hypot(light[o] - light[i], a[o] - a[i], b[o] - b[i]);
        }
        push(o, cost + Math.min(step, STEP * (MANY - 2)), part);
      }
    }
    basket.length = 0;
  }
  for (let i = 0; i < n; i += 1) if (!there[i]) of[i] = 0;
  const outline = lineOf({ data, width: w, height: h }, of);
  // The lines are shared out by themselves, because all of them hang together, and whoever got to one first would have them all. A limb that is only a
  // line itself stays as it is.
  const lines = outline && linesOf({ data, of, outline }, w, h, (i) => limb[byPart[of[i] - 1]] && kinds[byPart[of[i] - 1]].thick < 0.8 * outline.thick + 2);
  const was = of.slice();
  if (lines) for (let i = 0; i < n; i += 1) if (lines[i]) of[i] = 0;
  if (lines) byCells({ of, lines, light, a, b, near, kinds, hides, thick: outline.thick }, w, h);
  withoutSlivers({ of, near, byPart, kinds }, w, h);
  withoutIslands({ of, light, a, b, near, byPart, lines }, w, h);
  // The line between an arm and what it comes out of, such as a collar or a scarf, stays there when the arm goes away.
  const begins = (name, i) => { if (!name.endsWith('arm')) return false; const [c, v] = [limbs[name], [(i % w) + 0.5, ((i / w) | 0) + 0.5]]; const from = V(v, c[0]); return long(from) < 1.6 * thick[name] && dot(from, unit(V(c[1], c[0]))) < 0.35 * thick[name]; };
  if (lines) sharedOut({ of, was, lines, outline, order, begins }, w, h);
  // Now that one knows what belongs to a limb, one can see how thick it really is.
  for (const [l, c] of Object.entries(limbs)) {
    const me = PARTS.indexOf(l) + 1;
    let many = 0;
    for (let i = 0; i < n; i += 1) if (of[i] === me) {
      const p = [(i % w) + 0.5, ((i / w) | 0) + 0.5];
      const k = farFrom(p, c[0], c[1]) < farFrom(p, c[1], c[2]) ? 0 : 1;
      const [ab, ap] = [V(c[k + 1], c[k]), V(p, c[k])];
      const along = dot(ap, ab) / (dot(ab, ab) || 1);
      if (along > 0.15 && along < 0.85 && farFrom(p, c[k], c[k + 1]) < 3 * thick[l]) many += 1;
    }
    if (many) thick[l] = clamp(many / (1.4 * (long(V(c[1], c[0])) + long(V(c[2], c[1])))), 0.75 * thick[l], 1.8 * thick[l]);
  }
  // An arm begins with a round end in the shoulder. What lies past that belongs to the body, otherwise a corner of it would stick out when the arm turns.
  for (const [l, c] of Object.entries(limbs)) {
    if (!l.endsWith('arm')) continue;
    const [me, way, r] = [PARTS.indexOf(l) + 1, unit(V(c[1], c[0])), 1.2 * thick[l] + (outline?.thick ?? 0)];
    for (let i = 0; i < n; i += 1) if (of[i] === me) {
      const v = [(i % w) + 0.5 - c[0][0], ((i / w) | 0) + 0.5 - c[0][1]];
      if (dot(v, way) < 0 && long(v) > r) of[i] = 1;
    }
  }
  withoutIslands({ of, light, a, b, near, byPart, lines }, w, h);
  smoothed(of, w, h);
  for (const key of Object.keys(thick)) thick[key] /= h;
  // Where each shoe ends.
  const soles = {};
  for (const l of Object.keys(limbs)) if (l.endsWith('leg')) { const me = PARTS.indexOf(l) + 1; for (let y = h - 1; y >= 0 && !soles[l]; y -= 1) { let many = 0; for (let x = 0; x < w; x += 1) if (of[y * w + x] === me) many += 1; if (many > 2) soles[l] = (y + 1) / h; } }
  return { width: w, height: h, of, thick, outline, soles };
}
// The pieces of the picture that are far from all bones, and which part each of them goes with: [{ points, part }]. What a hand holds is past its end. What
// is only beside an arm hangs on the body, unless it touches nothing but the arm. So does what touches the head, but lies below it, such as a rucksack.
function leftOver({ there, near, kinds, limbs, neck, up, more }, w, h) {
  if (more) return []; // then it can be something else altogether
  const reach = kinds.map((k) => (LIMBS.includes(PARTS[k.part]) ? 1.5 : 1.2));
  const free = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) free[i] = there[i] && near.every((f, q) => f[i] > reach[q]) ? 1 : 0;
  const least = (0.025 * h) ** 2;
  const seen = new Uint8Array(w * h);
  const out = [];
  for (let first = 0; first < w * h; first += 1) {
    if (seen[first] || !free[first]) continue;
    const points = [first];
    seen[first] = 1;
    const beside = new Array(PARTS.length).fill(0);
    for (let k = 0; k < points.length; k += 1) {
      const [x, y] = [points[k] % w, (points[k] / w) | 0];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [u, v] = [x + dx, y + dy];
        const o = v * w + u;
        if (u < 0 || v < 0 || u >= w || v >= h || !there[o]) continue;
        if (free[o]) { if (!seen[o]) { seen[o] = 1; points.push(o); } continue; }
        let q = 0;
        for (let m = 1; m < near.length; m += 1) if (near[m][o] / reach[m] < near[q][o] / reach[q]) q = m;
        const name = PARTS[kinds[q].part];
        // Below a hand and past its end is what it holds.
        const [, elbow, hand] = limbs[name] ?? [];
        const held = name.endsWith('arm') && (dot(V([u, v], hand), unit(V(hand, elbow))) > 0.3 * kinds[q].thick || v - hand[1] > Math.max(0.3 * kinds[q].thick, 0.6 * Math.abs(u - hand[0])));
        beside[kinds[q].part] += held ? 3 : 1;
        if (held) beside.held = kinds[q].part;
      }
    }
    if (points.length < least) continue;
    const all = beside.reduce((sum, v) => sum + v, 0);
    let best = beside.reduce((b, v, part) => (v > beside[b] ? part : b), 0);
    const arm = PARTS[best].endsWith('arm');
    if (best === 1 || (arm && beside.held !== best && beside[0] + beside[1] > 0.12 * beside[best])) {
      const [x, y] = [mean(points.map((i) => i % w)), mean(points.map((i) => (i / w) | 0))];
      const low = dot(V([x, y], neck), up) < 0;
      if (low ? all > 1.1 * beside[1] : arm) best = low ? 0 : beside[1] > beside[0] ? 1 : 0;
    }
    out.push({ points, part: best });
  }
  return out;
}
// Which points belong to the lines of a drawing: those with their colour, but not where all of a shoe or the hair is as dark as that.
function linesOf({ data, of, outline: { thick, colour } }, w, h, stays) {
  const n = w * h;
  const [dark, not] = [new Uint8Array(n), new Uint8Array(n)];
  for (let i = 0; i < n; i += 1) { dark[i] = of[i] && !stays(i) && (data[i * 4] - colour[0]) ** 2 + (data[i * 4 + 1] - colour[1]) ** 2 + (data[i * 4 + 2] - colour[2]) ** 2 < 1600 ? 1 : 0; not[i] = 1 - dark[i]; }
  const most = 1.1 * thick + 1; // two lines side by side are still lines
  const inner = spread(not, w, h, most + 1);
  const core = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) core[i] = dark[i] && inner[i] > most ? 1 : 0;
  const large = spread(core, w, h, most + 1, dark);
  for (let i = 0; i < n; i += 1) if (large[i] <= most + 1) dark[i] = 0;
  return dark;
}
// The line between two parts is drawn around the one in front, so that gets it, as far as such a line is thick. What is left then goes to the next one.
function sharedOut({ of, was, lines, outline: { thick }, order, begins }, w, h) {
  const n = w * h;
  const inside = new Uint8Array(n);
  // What lies right beside a line, on its other side: the body and the head.
  for (let i = 0; i < n; i += 1) inside[i] = (of[i] === 1 || of[i] === 2) && !lines[i] ? 1 : 0;
  const body = spread(inside, w, h, thick + 0.8, lines);
  for (const name of [...order].reverse()) {
    const me = PARTS.indexOf(name) + 1;
    for (let i = 0; i < n; i += 1) inside[i] = of[i] === me && !lines[i] ? 1 : 0;
    const far = spread(inside, w, h, thick + 0.8, lines);
    for (let i = 0; i < n; i += 1) if (lines[i] && !of[i] && far[i] <= thick + 0.8 && !(body[i] <= thick + 0.8 && begins(name, i))) of[i] = me;
  }
  // A piece of a line that is still left belongs to what lies further behind, because whoever is in front already has its own. And a hair that is only a
  // line belongs to what it grows out of.
  for (const { points, beside } of piecesOf(of, w, h, (i) => lines[i] && !of[i])) {
    const all = beside.reduce((sum, v) => sum + v, 0);
    const next = order.find((name) => beside[PARTS.indexOf(name) + 1] > 0.15 * all);
    for (const i of points) of[i] = next === undefined ? was[i] : PARTS.indexOf(next) + 1;
  }
}
// All pieces that hang together, out of the points for which is(i) says yes. beside: for each part, how many of its points lie right beside the piece.
function piecesOf(of, w, h, is) {
  const [seen, out] = [new Uint8Array(w * h), []];
  for (let first = 0; first < w * h; first += 1) {
    if (seen[first] || !is(first)) continue;
    const [points, beside] = [[first], new Array(PARTS.length + 1).fill(0)];
    seen[first] = 1;
    for (let k = 0; k < points.length; k += 1) {
      const [x, y] = [points[k] % w, (points[k] / w) | 0];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [u, v] = [x + dx, y + dy];
        if (u < 0 || v < 0 || u >= w || v >= h) continue;
        const o = v * w + u;
        if (is(o)) { if (!seen[o]) { seen[o] = 1; points.push(o); } } else if (of[o]) beside[of[o]] += 1;
      }
    }
    out.push({ points, beside });
  }
  return out;
}
// A drawing is made of cells: what lies between its lines. A cell in which only one part has its bones belongs to that part as a whole, however crooked the
// bones were put. Where several have theirs in the same one, everything stays as it was found. One without any bones goes with most of what was found for
// it, and a small one with what has the same colour across the line: the end of a scarf that looks out from behind a chin is not the head's.
function byCells({ of, lines, light, a, b, near, kinds, hides, thick }, w, h) {
  const n = w * h;
  const id = new Int32Array(n).fill(-1);
  const cells = [];
  // A thin line can be so light that it isn't one of the lines, but one doesn't get over it without a step in the colour.
  const step = (i, o) => Math.hypot(light[o] - light[i], a[o] - a[i], b[o] - b[i]) < 0.09;
  for (let first = 0; first < n; first += 1) {
    if (id[first] !== -1 || !of[first] || lines[first]) continue;
    const points = [first];
    id[first] = cells.length;
    for (let k = 0; k < points.length; k += 1) { const i = points[k]; for (const o of [i - 1, i + 1, i - w, i + w]) if (o >= 0 && o < n && id[o] === -1 && of[o] && !lines[o] && step(i, o)) { id[o] = cells.length; points.push(o); } }
    if (points.length > 5) cells.push({ points }); else for (const i of points) id[i] = -2;
  }
  const all = cells.reduce((sum, c) => sum + c.points.length, 0);
  for (const cell of cells) {
    const { points } = cell;
    const [found, core, close] = [new Array(PARTS.length + 1).fill(0), kinds.map(() => 0), kinds.map(() => 0)];
    cell.colour = [0, 0, 0];
    for (const i of points) {
      found[of[i]] += 1;
      [light, a, b].forEach((v, c) => { cell.colour[c] += v[i] / points.length; });
      kinds.forEach((kind, q) => { if (near[q][i] < 0.35 && !hides(i, q)) core[q] += 1; if (near[q][i] < 2.1) close[q] += 1; });
    }
    const cores = core.reduce((sum, v) => sum + v, 0);
    const q = core.indexOf(Math.max(...core));
    const most = found.indexOf(Math.max(...found));
    cell.bones = cores > 0;
    if (cores && core[q] >= 0.9 * cores && close[q] > 0.9 * points.length) cell.part = kinds[q].part + 1;
    else if (!cores && found[most] > 0.6 * points.length) cell.part = most;
    if (cell.part) for (const i of points) of[i] = cell.part;
  }
  for (const cell of cells) {
    if (cell.bones || !cell.part || cell.points.length > 0.03 * all) continue;
    // Over the line, to what lies on its other side.
    const [touched, seen] = [new Map(), new Set(cell.points)];
    let list = cell.points;
    let right = 0; // how much of the same part is right beside it, without a line: then it is the pattern of a shirt
    for (let d = 0; d < thick + 3 && list.length; d += 1) {
      const next = [];
      for (const i of list) for (const o of [i - 1, i + 1, i - w, i + w]) {
        if (o < 0 || o >= n || seen.has(o)) continue;
        seen.add(o);
        if (lines[o] || id[o] === -2) next.push(o); else if (id[o] >= 0) { touched.set(id[o], (touched.get(id[o]) ?? 0) + 1); if (!d && of[o] === cell.part) right += 1; }
      }
      list = next;
    }
    const total = [...touched.values()].reduce((sum, v) => sum + v, 0);
    const like = [...touched].filter(([k, many]) => cells[k].part && many > 0.08 * total).map(([k]) => ({ part: cells[k].part, off: Math.hypot(...cells[k].colour.map((v, c) => v - cell.colour[c])) })).sort((x, y) => x.off - y.off);
    const own = like.find((l) => l.part === cell.part)?.off ?? Infinity;
    if (!like.length || right > 0.1 * total || like[0].part === cell.part || like[0].off > 0.1 || own < like[0].off + 0.1) continue;
    cell.part = like[0].part;
    for (const i of cell.points) of[i] = cell.part;
  }
  // The soft edges of the lines go with the cell that they belong to.
  const free = Uint8Array.from(id, (v) => (v === -2 ? 1 : 0));
  onward(of, free, w, h);
}
// Gives every point in free to the part that is the closest one, from point to point.
function onward(of, free, w, h) {
  let list = [];
  for (let i = 0; i < w * h; i += 1) if (of[i] && !free[i]) list.push(i);
  while (list.length) {
    const next = [];
    for (const i of list) {
      const [x, y] = [i % w, (i / w) | 0];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [u, v] = [x + dx, y + dy];
        const o = v * w + u;
        if (u < 0 || v < 0 || u >= w || v >= h || !free[o]) continue;
        free[o] = 0;
        of[o] = of[i];
        next.push(o);
      }
    }
    list = next;
  }
}
// The foot goes on from the ankle to where they look. Of somebody who looks at the viewer it is below it.
function footOf(name, [x, y], r, turn) {
  if (!name.endsWith('leg')) return [];
  return [[x + 1.6 * r * Math.sin(turn * RAD), y + 0.5 * r]];
}
// A line that goes all the way around somebody is one colour, so a part can run along it far around the others. Whatever is only as thin as a line, and not
// where that part has its bones, goes to what is right beside it.
function withoutSlivers({ of, near, byPart, kinds }, w, h) {
  const n = w * h;
  const thin = Math.max(1.5, 0.0055 * h);
  const loose = new Uint8Array(n);
  for (const { part, thick } of kinds) {
    const [mine, not] = [new Uint8Array(n), new Uint8Array(n)];
    for (let i = 0; i < n; i += 1) { mine[i] = of[i] === part + 1 ? 1 : 0; not[i] = 1 - mine[i]; }
    const inner = spread(not, w, h, thin + 1);
    const core = new Uint8Array(n);
    for (let i = 0; i < n; i += 1) core[i] = mine[i] && inner[i] > thin ? 1 : 0;
    const kept = spread(core, w, h, thin + 1, mine);
    const own = near[byPart[part]];
    // Somebody whose arms are as thin as a line keeps them.
    for (let i = 0; i < n; i += 1) if (mine[i] && !(kept[i] <= thin + 1) && (own[i] > 1.12 || thick > 3 * thin)) loose[i] = 1;
  }
  onward(of, loose, w, h);
}
// A piece that hangs together with something else, without a line or a change of colour between the two, belongs to that and not to the part from whose
// other pieces it is cut off. When there are several such, it is shared between them: the top of the trousers below a coat goes half to each leg. In a
// picture without lines the body has the same colour as the arm in front of it, so there a piece stays where it is as long as it is inside of its own shape.
function withoutIslands({ of, light, a, b, near, byPart, lines }, w, h) {
  for (let part = 1; part <= PARTS.length; part += 1) {
    const pieces = piecesOf(of, w, h, (i) => of[i] === part);
    const most = Math.max(...pieces.map((p) => p.points.length));
    for (const { points } of pieces) {
      if (points.length === most) continue;
      if (!lines) {
        // Without lines the shapes decide: it goes to the one beside it in whose shape it is.
        const off = (q) => (q < 0 ? Infinity : points.reduce((sum, i) => sum + near[q][i], 0) / points.length);
        const own = off(byPart[part - 1]);
        if (own < 1.1) continue;
        const touched = new Array(PARTS.length + 1).fill(0);
        for (const i of points) for (const o of [i - 1, i + 1, i - w, i + w]) if (of[o] && of[o] !== part) touched[of[o]] += 1;
        const all = touched.reduce((sum, v) => sum + v, 0);
        const [best] = touched.map((v, k) => ({ k, off: v > 0.12 * all ? off(byPart[k - 1] ?? -1) : Infinity })).sort((p, q) => p.off - q.off);
        if (best.off < own - 0.15) for (const i of points) of[i] = best.k;
        continue;
      }
      // calm: how often the colour goes on where the two meet.
      const beside = Array.from({ length: PARTS.length + 1 }, () => ({ many: 0, calm: 0 }));
      for (const i of points) for (const o of [i - 1, i + 1, i - w, i + w]) if (of[o] && of[o] !== part) { beside[of[o]].many += 1; if (Math.hypot(light[o] - light[i], a[o] - a[i], b[o] - b[i]) < 0.05) beside[of[o]].calm += 1; }
      const open = beside.map(({ many, calm }) => calm > 0.1 * Math.sqrt(points.length) && calm > 0.4 * many);
      if (beside.reduce((sum, v, k) => sum + (open[k] ? v.calm : 0), 0) < 0.5 * Math.sqrt(points.length)) continue;
      const left = new Set(points);
      let list = [];
      for (const i of points) { const o = [i - 1, i + 1, i - w, i + w].find((k) => of[k] !== part && open[of[k]]); if (o !== undefined) list.push([i, of[o]]); }
      while (list.length) {
        const next = [];
        for (const [i, to] of list) if (left.delete(i)) { of[i] = to; for (const o of [i - 1, i + 1, i - w, i + w]) if (left.has(o)) next.push([o, to]); }
        list = next;
      }
    }
  }
}
// Takes away single points and teeth along the borders: each point goes with most of those around it.
function smoothed(of, w, h) {
  const count = new Uint8Array(PARTS.length + 1);
  for (let round = 0; round < 2; round += 1) {
    const was = of.slice();
    for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      if (!was[i]) continue;
      count.fill(0);
      let [best, most] = [was[i], 0];
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const v = was[i + dy * w + dx]; if (v) count[v] += 1; }
      count[was[i]] += 1;
      for (let v = 1; v < count.length; v += 1) if (count[v] > most) [best, most] = [v, count[v]];
      of[i] = best;
    }
  }
}

// ---------- One over the other ----------
// In which order the parts lie, the furthest one first. From the side the far arm and leg come first and the near arm last, and to which side somebody
// looks says which ones those are.
export function orderOf(skin) {
  const has = (l) => !!skin.limbs[l];
  const behind = (l) => skin.behind.includes(l);
  const near = skin.turn > 0 ? 'right' : 'left';
  const far = twinOf(`${near} arm`).split(' ')[0];
  const aside = isAside(skin.turn);
  const [arms, legs] = ['arm', 'leg'].map((what) => (aside ? [`${far} ${what}`, `${near} ${what}`] : [`${far} ${what}`, `${near} ${what}`]).filter(has));
  const back = aside ? (l) => behind(l) || (l === `${far} arm` && has(`${near} arm`)) : behind;
  // Somebody whose legs aren't seen sits in what else is in the picture, so that hides their body and not the other way round.
  const within = !legs.length;
  // Seen from the front, an arm behind the body still hangs in front of the legs.
  const [below, above] = Math.abs(skin.turn) < 45 ? [[], arms.filter(back)] : [arms.filter(back), []];
  return [...(within ? [] : ['rest']), ...below, ...legs, ...above, 'torso', ...(within ? ['rest'] : []), 'head', ...arms.filter((l) => !back(l))].filter((p) => p !== 'rest' || skin.more);
}
// Where a limb is joined to the rest of the body, bends, and where its hand or foot begins.
export const jointOf = (skin, limb, i) => { const c = skin.limbs[limb]; return i < 2 || limb.endsWith('leg') ? c[i] : between(c[1], c[2], 0.8); };

// How far every point of a mask is from the next one that is in it, in points, up to a limit.
function spread(inside, w, h, most, through = null) {
  const far = new Float32Array(w * h).fill(Infinity);
  let list = [];
  for (let i = 0; i < w * h; i += 1) if (inside[i]) { far[i] = 0; list.push(i); }
  for (let d = 0; list.length && d < most * 1.5; d += 1) {
    const next = [];
    for (const i of list) {
      const [x, y] = [i % w, (i / w) | 0];
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const [u, v] = [x + dx, y + dy];
        if ((!dx && !dy) || u < 0 || v < 0 || u >= w || v >= h) continue;
        const o = v * w + u;
        const f = far[i] + (dx && dy ? 1.414 : 1);
        if (f >= far[o] - 1e-6 || f > most || (through && !through[o])) continue;
        far[o] = f;
        next.push(o);
      }
    }
    list = next;
  }
  return far;
}
// Colours for the points that have none, out of those around them: smaller and smaller copies are made, and every gap takes the colour of the largest one
// that has some there. colour: three numbers for each point. known: 0 to 1.
export function filled(colour, known, w, h) {
  if (w <= 1 && h <= 1) return colour;
  const [hw, hh] = [Math.max(1, (w + 1) >> 1), Math.max(1, (h + 1) >> 1)];
  const [small, share] = [new Float32Array(hw * hh * 3), new Float32Array(hw * hh)];
  let gaps = false;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const [i, o] = [y * w + x, (y >> 1) * hw + (x >> 1)];
    if (known[i] < 1) gaps = true;
    share[o] += known[i];
    for (let c = 0; c < 3; c += 1) small[o * 3 + c] += colour[i * 3 + c] * known[i];
  }
  if (!gaps) return colour;
  for (let o = 0; o < hw * hh; o += 1) if (share[o] > 0) { for (let c = 0; c < 3; c += 1) small[o * 3 + c] /= share[o]; share[o] = Math.min(1, share[o]); }
  const below = filled(small, share, hw, hh);
  const out = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const i = y * w + x;
    const [fx, fy] = [clamp((x + 0.5) / 2 - 0.5, 0, hw - 1), clamp((y + 0.5) / 2 - 0.5, 0, hh - 1)];
    const [x0, y0] = [Math.min(hw - 1, Math.floor(fx)), Math.min(hh - 1, Math.floor(fy))];
    const [x1, y1, u, v] = [Math.min(hw - 1, x0 + 1), Math.min(hh - 1, y0 + 1), fx - x0, fy - y0];
    for (let c = 0; c < 3; c += 1) {
      const g = (below[(y0 * hw + x0) * 3 + c] * (1 - u) + below[(y0 * hw + x1) * 3 + c] * u) * (1 - v) + (below[(y1 * hw + x0) * 3 + c] * (1 - u) + below[(y1 * hw + x1) * 3 + c] * u) * v;
      out[i * 3 + c] = mix(g, colour[i * 3 + c], known[i]);
    }
  }
  return out;
}
// The same for a limb. A sleeve goes on as a sleeve and a shoe as a shoe, so it is laid out straight for that: what is hidden takes its colours from
// beside it, and only then from further along. The foot is laid out by itself. bones: where it goes along, r: how thick it is, both in points.
function laidOut(colour, known, bones, r, w, h) {
  const [LONG, WIDE] = [16, 12]; // points for one bone, and across
  const many = bones.length - 1;
  const at = (x, y) => {
    let best = null;
    for (let s = 0; s < many; s += 1) {
      const [ab, ap] = [V(bones[s + 1], bones[s]), [x - bones[s][0], y - bones[s][1]]];
      const k = dot(ap, ab) / (dot(ab, ab) || 1);
      const c = clamp(k);
      const far = Math.hypot(ap[0] - ab[0] * c, ap[1] - ab[1] * c);
      // Whatever is past the ankle belongs to the foot, the heel as well.
      if (s === 2 && best.s === 1) { if (best.k > 1) best = null; else continue; }
      if (!best || far < best.far) best = { far, s, k, c, side: Math.sign(ab[0] * ap[1] - ab[1] * ap[0]) };
    }
    return [best.s, best.c, clamp((0.5 + (0.5 * best.side * best.far) / r) * WIDE, 0.01, WIDE - 0.01)];
  };
  const zones = (many > 2 ? [2, 1] : [many]).map((n) => ({ long: n * LONG, small: new Float32Array(n * LONG * WIDE * 3), share: new Float32Array(n * LONG * WIDE) }));
  const [xs, ys] = [0, 1].map((c) => bones.map((p) => p[c]));
  const [x0, y0, x1, y1] = [Math.max(0, Math.floor(Math.min(...xs) - 3.2 * r)), Math.max(0, Math.floor(Math.min(...ys) - 3.2 * r)), Math.min(w, Math.ceil(Math.max(...xs) + 3.2 * r)), Math.min(h, Math.ceil(Math.max(...ys) + 3.2 * r))];
  const places = new Float32Array((x1 - x0) * (y1 - y0) * 3);
  for (let y = y0, n = 0; y < y1; y += 1) for (let x = x0; x < x1; x += 1, n += 3) {
    const [s, c, v] = at(x + 0.5, y + 0.5);
    const zone = s > 1 ? 1 : 0;
    const u = clamp((s - 2 * zone + c) * LONG, 0.01, zones[zone].long - 0.01);
    places[n] = zone;
    places[n + 1] = u;
    places[n + 2] = v;
    const i = y * w + x;
    if (known[i] < 1) continue;
    const { small, share, long: wide } = zones[zone];
    const o = Math.floor(v) * wide + Math.floor(u);
    share[o] += 1;
    for (let k = 0; k < 3; k += 1) small[o * 3 + k] += colour[i * 3 + k];
  }
  for (const zone of zones) {
    for (let o = 0; o < zone.share.length; o += 1) if (zone.share[o]) { for (let c = 0; c < 3; c += 1) zone.small[o * 3 + c] /= zone.share[o]; zone.share[o] = 1; zone.any = true; }
    if (zone.any) zone.all = filled(zone.small, zone.share, zone.long, WIDE);
  }
  const out = colour.slice();
  for (let y = y0, n = 0; y < y1; y += 1) for (let x = x0; x < x1; x += 1, n += 3) {
    const i = y * w + x;
    if (known[i] >= 1) continue;
    // A foot of which nothing is seen has the colour of what is above it.
    const { long: wide, all, instead = zones[1 - places[n]] } = zones[places[n]];
    const [own, u, v] = all ? [all, clamp(places[n + 1] - 0.5, 0, wide - 1), clamp(places[n + 2] - 0.5, 0, WIDE - 1)] : [instead?.all, places[n] ? instead.long - 1 : 0, clamp(places[n + 2] - 0.5, 0, WIDE - 1)];
    if (!own) continue;
    const across = all ? wide : instead.long;
    const [u0, v0] = [Math.floor(u), Math.floor(v)];
    const [u1, v1, fu, fv] = [Math.min(across - 1, u0 + 1), Math.min(WIDE - 1, v0 + 1), u - u0, v - v0];
    for (let c = 0; c < 3; c += 1) out[i * 3 + c] = (own[(v0 * across + u0) * 3 + c] * (1 - fu) + own[(v0 * across + u1) * 3 + c] * fu) * (1 - fv) + (own[(v1 * across + u0) * 3 + c] * (1 - fu) + own[(v1 * across + u1) * 3 + c] * fu) * fv;
  }
  return out;
}
// A mask with soft borders, so that a line through it is smooth and not made of steps.
function softly(mask, w, h) {
  const out = new Float32Array(w * h);
  const one = new Float32Array(w * h);
  const W = [0.25, 0.5, 0.25];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { let s = 0; for (let k = -1; k <= 1; k += 1) s += mask[y * w + clamp(x + k, 0, w - 1)] * W[k + 1]; one[y * w + x] = s; }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { let s = 0; for (let k = -1; k <= 1; k += 1) s += one[clamp(y + k, 0, h - 1) * w + x] * W[k + 1]; out[y * w + x] = s; }
  return out;
}

// ---------- What was hidden ----------
// Many drawings have a dark line all around. How thick it is, in points, and which colour it has, or null when there is none like that.
export function lineOf({ data, width: w, height: h }, of) {
  const most = Math.max(4, Math.round(0.03 * h));
  const [thick, colours] = [[], []];
  const light = (i) => (0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2]) / 255;
  let looked = 0;
  const go = (first, step, count) => {
    for (let k = 1; k < count; k += 1) {
      const [i, was] = [first + k * step, first + (k - 1) * step];
      for (const [from, way] of [[i, 1], [was, -1]]) {
        if (!of[from] || of[from - way * step]) continue;
        // From where nothing is into the picture: past the soft edge, along the line, and out of it on the other side.
        looked += 1;
        const at = (n) => (k + (way > 0 ? n : -1 - n) >= 0 && k + (way > 0 ? n : -1 - n) < count ? from + way * step * n : -1);
        let dark = 1;
        let end = 0;
        for (let n = 1; n <= most; n += 1) { const o = at(n); if (o < 0 || !of[o]) break; const l = light(o); if (l > dark + 0.16) { end = n; break; } dark = Math.min(dark, l); }
        if (!end || dark > 0.45) continue;
        thick.push(end);
        colours.push(at(Math.max(1, end >> 1)));
      }
    }
  };
  for (let y = 1; y < h; y += 3) go(y * w, 1, w);
  for (let x = 1; x < w; x += 3) go(x, w, h);
  if (thick.length < 12 || thick.length < 0.5 * looked) return null;
  const colour = [0, 1, 2].map((c) => middleOf(colours.map((i) => data[i * 4 + c])));
  return { thick: middleOf(thick), colour };
}
// A shirt goes on behind an arm with its own pattern. This looks for the step by which the picture around the gap is most like itself, and takes what is
// missing from one step further. colour, known: what is there, gap: which points are missing, base: soft colours for them. Whatever has no pattern keeps
// those. Gives the colours of everything.
export function goesOn(colour, known, gap, base, w, h) {
  const missing = [];
  for (let i = 0; i < w * h; i += 1) if (gap[i]) missing.push(i);
  if (missing.length < 8) return base;
  const near = spread(gap, w, h, Math.max(6, 0.02 * h));
  const beside = [];
  for (let i = 0; i < w * h; i += 1) if (known[i] >= 1 && near[i] < Infinity && near[i] > 0) beside.push(i);
  if (beside.length < 24) return base;
  const some = (list, many) => { const step = Math.max(1, list.length / many); return Array.from({ length: Math.min(many, list.length) }, (_, k) => list[Math.floor(k * step)]); };
  const [ring, holes] = [some(beside, 420), some(missing, 160)];
  // How much there is of a pattern: how far the colours are from their soft surroundings.
  const soft_ = softer(colour, known, w, h, Math.max(3, Math.round(0.012 * h)));
  const apart = (a, x, b, y) => { let d = 0; for (let c = 0; c < 3; c += 1) d += (a[x * 3 + c] - b[y * 3 + c]) ** 2; return d; };
  const roughAt = ring.map((i) => apart(colour, i, soft_, i));
  const rough = roughAt.reduce((sum, v) => sum + v, 0) / ring.length;
  if (rough < 60) return base; // one plain colour, or a soft shade
  const far = Math.round(0.28 * h); // no step is longer than this
  const has = Uint8Array.from(known, (v) => (v >= 1 ? 1 : 0));
  const from = (i, dx, dy) => { const [x, y] = [(i % w) + dx, ((i / w) | 0) + dy]; if (x < 0 || y < 0 || x >= w || y >= h) return -1; const o = y * w + x; return has[o] ? o : -1; };
  // How far what is around the gap differs from what lies one step further, compared with how much of a pattern there is.
  const offAt = (dx, dy, every) => {
    let [sum, usual, many, looked] = [0, 0, 0, 0];
    for (let k = 0; k < ring.length; k += every) {
      looked += 1;
      const o = from(ring[k], dx, dy);
      if (o < 0) continue;
      sum += Math.min(apart(colour, ring[k], colour, o), 6 * rough);
      usual += roughAt[k];
      many += 1;
    }
    return many < 0.2 * looked || usual < 0.35 * many * rough ? Infinity : sum / usual;
  };
  const first = [];
  for (let dy = -far; dy <= far; dy += 2) for (let dx = -far; dx <= far; dx += 2) { const long_ = Math.hypot(dx, dy); if (long_ < 3 || long_ > far) continue; const off = offAt(dx, dy, 6); if (off < 0.9) first.push({ dx, dy, off }); }
  first.sort((p, q) => p.off - q.off);
  const fine = new Map();
  for (const { dx, dy } of first.slice(0, 260)) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const key = `${dx + a} ${dy + b}`; if (!fine.has(key)) fine.set(key, { dx: dx + a, dy: dy + b, off: offAt(dx + a, dy + b, 2) }); }
  const steps = [...fine.values()].sort((p, q) => p.off - q.off);
  if (!steps.length || steps[0].off > 0.32) return base; // it doesn't repeat itself
  const good = steps.filter((c) => c.off < Math.max(0.3, 1.6 * steps[0].off)).slice(0, 400);
  const out = base.slice();
  let left = missing;
  let some_ = holes;
  for (let round = 0; round < 16 && left.length; round += 1) {
    // Always the step that has something for most of what is still missing. A short one is better than a long one.
    let [best, most] = [null, 0];
    for (const c of good) { let covers = 0; for (const i of some_) if (from(i, c.dx, c.dy) >= 0) covers += 1; const worth = (covers * (1 - c.off)) / (1 + (0.4 * Math.hypot(c.dx, c.dy)) / far); if (worth > most) [best, most] = [c, worth]; }
    if (!best) break;
    const { dx, dy } = best;
    // What it brings is made as bright as what is around it.
    const [change, sure] = [new Float32Array(w * h * 3), new Float32Array(w * h)];
    for (const i of beside) { const o = from(i, dx, dy); if (o < 0) continue; sure[i] = 1; for (let c = 0; c < 3; c += 1) change[i * 3 + c] = clamp(colour[i * 3 + c] - out[o * 3 + c], -20, 20); }
    const more = filled(change, sure, w, h);
    const next = [];
    for (const i of left) { const o = from(i, dx, dy); if (o < 0) { next.push(i); continue; } for (let c = 0; c < 3; c += 1) out[i * 3 + c] = clamp(out[o * 3 + c] + more[i * 3 + c], 0, 255); }
    // What has just got its colours can give them on.
    const open = new Set(next);
    for (const i of left) if (!open.has(i)) has[i] = 1;
    left = next;
    some_ = some(left, 160);
  }
  return out;
}
// The mean of what is known in a square around every point.
function softer(colour, known, w, h, r) {
  const sums = new Float64Array((w + 1) * (h + 1) * 4);
  for (let y = 0; y < h; y += 1) {
    const row = [0, 0, 0, 0];
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const k = known[i] >= 1 ? 1 : 0;
      for (let c = 0; c < 3; c += 1) row[c] += k * colour[i * 3 + c];
      row[3] += k;
      for (let c = 0; c < 4; c += 1) sums[((y + 1) * (w + 1) + x + 1) * 4 + c] = sums[(y * (w + 1) + x + 1) * 4 + c] + row[c];
    }
  }
  const out = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const [x0, x1, y0, y1] = [Math.max(0, x - r), Math.min(w, x + r + 1), Math.max(0, y - r), Math.min(h, y + r + 1)];
    const of = (c) => sums[(y1 * (w + 1) + x1) * 4 + c] - sums[(y0 * (w + 1) + x1) * 4 + c] - sums[(y1 * (w + 1) + x0) * 4 + c] + sums[(y0 * (w + 1) + x0) * 4 + c];
    const many = of(3) || 1;
    for (let c = 0; c < 3; c += 1) out[(y * w + x) * 3 + c] = of(c) / many;
  }
  return out;
}
// A mask without its thin ends and notches: whatever is narrower than about r goes, and gaps as narrow as that are closed.
function rounded(mask, w, h, r) {
  let v = Float32Array.from(mask);
  const go = (step, line, count, lines) => {
    const out = new Float32Array(w * h);
    for (let l = 0; l < lines; l += 1) {
      let sum = 0;
      const at = (k) => (k < 0 || k >= count ? 0 : v[l * line + k * step]);
      for (let k = -r; k <= r; k += 1) sum += at(k);
      for (let k = 0; k < count; k += 1) { out[l * line + k * step] = sum / (2 * r + 1); sum += at(k + r + 1) - at(k - r); }
    }
    v = out;
  };
  for (let i = 0; i < 2; i += 1) { go(1, w, w, h); go(w, 1, h, w); }
  return v;
}

// What every part looks like by itself, also where another one lies in front of it. picture and parts: from and to partsOf. Gives for each part, the
// furthest one first: { name, own, all, fill }, own: where the points of the picture are its own, 0 to 255, all: where it is at all, and fill: the
// colours for what is not its own, three numbers for each point.
export function layersOf(picture, { of, thick, outline }, skin) {
  const { data, width: w, height: h } = picture;
  const n = w * h;
  const order = orderOf(skin);
  const rank = new Map(order.map((name, i) => [PARTS.indexOf(name) + 1, i]));
  const solid = (i) => data[i * 4 + 3] > 200;
  const px = (v) => v * h;
  const nearest = closest(of, w, h, Math.max(3, 0.008 * h)); // around the picture, the part that is the closest one
  return order.map((name, at) => {
    const me = PARTS.indexOf(name) + 1;
    const mine = new Uint8Array(n);
    const before = new Uint8Array(n); // what lies in front of it
    for (let i = 0; i < n; i += 1) { mine[i] = of[i] === me ? 1 : 0; before[i] = of[i] && of[i] !== me && (rank.get(of[i]) ?? -1) > at ? 1 : 0; }
    const own = mine.slice();
    const limb = LIMBS.includes(name);
    // Behind what lies in front of it, it goes on a little, and where it is seen on both sides of that, all the way. Of a limb it is known how it goes on:
    // along its bones.
    const hidden = mine.slice();
    const share = (o) => (limb ? 0.2 * thick[name] : (PARTS[o - 1] === 'head' ? 0.3 : 0.5) * (thick[PARTS[o - 1]] ?? 0.5 * thick.torso));
    const most = Math.max(2, ...order.slice(at + 1).map((o) => px(share(PARTS.indexOf(o) + 1))));
    const reach = spread(mine, w, h, most, before);
    // What an arm leaves open where it begins is filled by its own round end.
    const ends = limb ? [] : order.slice(at + 1).filter((l) => l.endsWith('arm')).map((l) => ({ of: PARTS.indexOf(l) + 1, at: skin.limbs[l][0].map(px), r: 0.95 * px(thick[l]) }));
    const inEnd = (i) => ends.some((e) => of[i] === e.of && Math.hypot((i % w) + 0.5 - e.at[0], ((i / w) | 0) + 0.5 - e.at[1]) < e.r);
    for (let i = 0; i < n; i += 1) if (before[i] && reach[i] <= px(share(of[i])) && !inEnd(i)) hidden[i] = 1;
    // The body and the head go straight on from what is seen of them on both sides.
    if (!limb && name !== 'rest') { const whole = hullOf(withoutThin(mine, w, h, 0.22 * px(thick[name])), w, h); for (let i = 0; i < n; i += 1) if (before[i] && whole[i] && !inEnd(i)) hidden[i] = 1; }
    const front = Math.min(...order.slice(at + 1).map((o) => thick[o] ?? 1), thick[name] ?? 1);
    const round = rounded(hidden, w, h, Math.max(1, Math.round(0.4 * px(front))));
    const all = mine.slice();
    for (let i = 0; i < n; i += 1) if (before[i] && hidden[i] && round[i] > 0.42) all[i] = 1;
    const root = limb ? skin.limbs[name].map((p) => [p[0] * h, p[1] * h]) : null;
    if (limb) root.push(...footOf(name, root[2], px(thick[name]), skin.turn));
    if (limb) {
      const r = px(thick[name]);
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
        const i = y * w + x;
        if (!of[i] || mine[i]) continue;
        const p = [x + 0.5, y + 0.5];
        // A leg begins with a round end inside of the body, so nothing opens there when it turns. That of an arm is drawn by puppet.js, see capOf.
        if ((name.endsWith('leg') && long(V(p, root[0])) < r * 1.02 && of[i] !== 7) || (before[i] && farFromAll(p, root) < r * 0.95)) all[i] = 1;
      }
    }
    // A foot behind the other one looks like that one, so as much of it is there.
    const twin = name.endsWith('leg') ? skin.limbs[twinOf(name)]?.[2] : null;
    if (twin) {
      const [other, [ax, ay], [bx, by]] = [PARTS.indexOf(twinOf(name)) + 1, root[2], [twin[0] * h, twin[1] * h]];
      for (let i = Math.max(0, Math.floor(by) * w); i < n; i += 1) {
        if (of[i] !== other) continue;
        const [x, y] = [Math.round(ax + ((i % w) + 0.5 - bx) * (skin.turn ? 1 : -1) - 0.5), Math.round(ay + ((i / w) | 0) + 0.5 - by - 0.5)];
        if (x >= 0 && y >= 0 && x < w && y < h && before[y * w + x]) all[y * w + x] = 1;
      }
    }
    // Right beside what lies in front of it the picture still has some of the line around that. There it takes the colours from further inside.
    const edge = Math.max(1.5, Math.min(0.35 * px(thick[name] ?? 1), (outline?.thick ?? 0) * 0.6 + 0.004 * h));
    const close = spread(before, w, h, edge);
    const beside = [];
    for (let i = 0; i < n; i += 1) if (own[i] && close[i] <= edge) { own[i] = 0; beside.push(i); }
    // Those colours come from the inside, because many drawings have a dark line all around. Only what is thinner than that takes them from everywhere.
    const line = Math.max(2, Math.min(px(thick[name] ?? 1) * 0.35, outline ? outline.thick + 1 : 2));
    const not = mine.map((v) => 1 - v);
    const inner = spread(not, w, h, line + 1);
    const [colour, known] = [new Float32Array(n * 3), new Float32Array(n)];
    for (const least of [line, 0]) {
      for (let i = 0; i < n; i += 1) if (own[i] && mine[i] && solid(i) && inner[i] > least) { known[i] = 1; for (let k = 0; k < 3; k += 1) colour[i * 3 + k] = data[i * 4 + k]; }
      if (known.some(Boolean)) break;
    }
    const any = known.some(Boolean);
    const gap = new Uint8Array(n);
    for (let i = 0; i < n; i += 1) gap[i] = all[i] && !own[i] ? 1 : 0;
    const base = limb ? laidOut(colour, known, root, px(thick[name]), w, h) : filled(colour, known, w, h);
    // The pattern of a shirt isn't on the neck, and the neck has none.
    const shirt = gap.slice();
    if (name === 'torso') for (let i = 0; i < n; i += 1) { if (of[i] === 2) shirt[i] = 0; if ((known[i] || shirt[i]) && long(V([(i % w) + 0.5, ((i / w) | 0) + 0.5], [skin.neck[0] * h, skin.neck[1] * h])) < 0.45 * px(thick.head)) known[i] = shirt[i] = 0; }
    // Nor is that of a sleeve on the hand, or that of the trousers on the shoe.
    if (limb) {
      const [from, ab, least] = [root[1], V(root[2], root[1]), name.endsWith('leg') ? 1 : 0.8];
      for (let i = 0; i < n; i += 1) if ((known[i] || shirt[i]) && dot(V([(i % w) + 0.5, ((i / w) | 0) + 0.5], from), ab) > least * dot(ab, ab)) known[i] = shirt[i] = 0;
    }
    const fill = goesOn(colour, known, shirt, base, w, h);
    // And the line goes on around what was hidden, but not where something is joined to it.
    if (outline && name !== 'rest') {
      const out = all.map((v) => 1 - v);
      const inside = spread(out, w, h, outline.thick + 2);
      const joined = [skin.neck, ...(limb ? [skin.limbs[name][0]] : [])].map((p) => [p[0] * h, p[1] * h]);
      const free = (i) => { const p = [(i % w) + 0.5, ((i / w) | 0) + 0.5]; return of[i] !== 2 && joined.every((q, k) => long(V(p, q)) > px(k ? thick[name] * 1.25 : 0.35 * thick.head)); };
      for (let i = 0; i < n; i += 1) if (gap[i] && inside[i] < outline.thick + 1.5 && free(i)) { const much = clamp(outline.thick + 1 - inside[i]); for (let k = 0; k < 3; k += 1) fill[i * 3 + k] = mix(fill[i * 3 + k], outline.colour[k], much); }
    }
    // Most of what lies beside it is this part as it should be, so that somebody who stands still looks exactly like the picture. Only what is mixed with
    // the one in front isn't, and what is left there of its line.
    beside.sort((p, q) => close[p] - close[q]);
    for (const i of beside) {
      if (close[i] <= 1.5 && !outline) continue;
      if (outline) {
        let [much, all_] = [0, 0];
        for (let k = 0; k < 3; k += 1) { const to = outline.colour[k] - fill[i * 3 + k]; much += (data[i * 4 + k] - fill[i * 3 + k]) * to; all_ += to * to; }
        const dark = much > (close[i] <= 1.5 ? 0.12 : 0.3) * all_;
        if (dark && (close[i] <= 1.5 || [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1].some((o) => mine[o] && !own[o] && close[o] < close[i]))) continue;
      }
      own[i] = 1;
    }
    // The soft edge around the picture is its own too, so nothing of it is cut away.
    for (let i = 0; i < n; i += 1) if (!of[i] && nearest[i] === me) own[i] = all[i] = 1;
    return { name, own: softly(own, w, h), all: softly(all, w, h), fill, any };
  });
}
// The round end with which an arm begins in its shoulder: { at, r, fits }, in heights of the picture. r: how large it is when the arm has turned, half as wide
// as the arm is there. fits: how large it can be without being seen beside the picture as it was drawn.
function capOf({ of, thick, width: w, height: h }, skin, name) {
  const me = PARTS.indexOf(name) + 1;
  const [root, elbow] = skin.limbs[name].map((p) => p.map((v) => v * h));
  const ab = V(elbow, root);
  let [many, free] = [0, Infinity];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const [part, v] = [of[y * w + x], [x + 0.5 - root[0], y + 0.5 - root[1]]];
    if (part === me) { const k = dot(v, ab) / (dot(ab, ab) || 1); if (k > 0.12 && k < 0.42) many += 1; } else if (!part) free = Math.min(free, long(v));
  }
  const r = clamp(many / (0.6 * long(ab) || 1), 0.75 * thick[name] * h, 1.5 * thick[name] * h);
  return { at: skin.limbs[name][0], r: r / h, fits: clamp((free - 1.5) / h, 0, r / h) };
}
// The same joints, with each shoulder, elbow and knee in the middle of what was found of that limb there, so that nothing sticks out on one side when it
// bends. They move across the limb and never far.
function amidst({ of, thick, width: w, height: h }, skin) {
  const limbs = {};
  for (const [name, points] of Object.entries(skin.limbs)) {
    const me = PARTS.indexOf(name) + 1;
    const [a, b, c] = points.map((p) => p.map((v) => v * h));
    const r = thick[name] * h;
    const moved = (p, way, from, to) => {
      const across = [-way[1], way[0]];
      const all = [];
      for (let y = Math.max(0, Math.floor(p[1] - 3 * r)); y < Math.min(h, p[1] + 3 * r); y += 1) for (let x = Math.max(0, Math.floor(p[0] - 3 * r)); x < Math.min(w, p[0] + 3 * r); x += 1) {
        if (of[y * w + x] !== me) continue;
        const v = [x + 0.5 - p[0], y + 0.5 - p[1]];
        const [k, off] = [dot(v, way), dot(v, across)];
        if (k > from * r && k < to * r && Math.abs(off) < 2 * r) all.push(off);
      }
      if (all.length < r * r * (to - from)) return p; // hardly anything of it is seen there
      const off = clamp(mean(all), -0.5 * r, 0.5 * r);
      return [p[0] + across[0] * off, p[1] + across[1] * off];
    };
    const [one, two] = [unit(V(b, a)), unit(V(c, b))];
    const bend = unit([one[0] + two[0], one[1] + two[1]]);
    limbs[name] = [name.endsWith('arm') ? moved(a, one, 0.1, 0.9) : a, moved(b, bend, -0.4, 0.4), c].map((p) => p.map((v) => v / h));
  }
  return { ...skin, limbs };
}
// A mask without everything that is thinner than r to both sides.
function withoutThin(mask, w, h, r) {
  const not = mask.map((v) => 1 - v);
  // What lies beside the picture isn't in it either.
  for (let x = 0; x < w; x += 1) { not[x] = 1; not[(h - 1) * w + x] = 1; }
  for (let y = 0; y < h; y += 1) { not[y * w] = 1; not[y * w + w - 1] = 1; }
  const inner = spread(not, w, h, r + 1);
  const core = Uint8Array.from(mask, (v, i) => (v && inner[i] > r ? 1 : 0));
  if (!core.some(Boolean)) return mask;
  const back = spread(core, w, h, r + 1);
  return Uint8Array.from(mask, (v, i) => (v && back[i] <= r + 1 ? 1 : 0));
}
// The smallest shape without any dents that has the whole mask in it, as a mask.
function hullOf(mask, w, h) {
  const points = [];
  for (let y = 0; y < h; y += 1) {
    let [first, last] = [-1, -1];
    for (let x = 0; x < w; x += 1) if (mask[y * w + x]) { if (first < 0) first = x; last = x; }
    if (first >= 0) points.push([first, y], [last + 1, y], [first, y + 1], [last + 1, y + 1]);
  }
  const out = new Uint8Array(w * h);
  if (points.length < 3) return out;
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => { const line = []; for (const p of list) { while (line.length > 1 && (line.at(-1)[0] - line.at(-2)[0]) * (p[1] - line.at(-2)[1]) - (line.at(-1)[1] - line.at(-2)[1]) * (p[0] - line.at(-2)[0]) <= 0) line.pop(); line.push(p); } return line; };
  const ring = [...half(points).slice(0, -1), ...half(points.reverse()).slice(0, -1)];
  for (let y = 0; y < h; y += 1) {
    const cuts = [];
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; const at = y + 0.5; if ((a[1] <= at) !== (b[1] <= at)) cuts.push(a[0] + ((at - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); });
    if (cuts.length > 1) for (let x = Math.max(0, Math.round(Math.min(...cuts))); x < Math.min(w, Math.round(Math.max(...cuts))); x += 1) out[y * w + x] = 1;
  }
  return out;
}
// For the points right around the picture: which part is the closest one.
function closest(of, w, h, most) {
  const out = of.slice();
  let list = [];
  for (let i = 0; i < w * h; i += 1) if (of[i]) list.push(i);
  for (let d = 0; d < most; d += 1) {
    const next = [];
    for (const i of list) { const [x, y] = [i % w, (i / w) | 0]; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const [u, v] = [x + dx, y + dy]; const o = v * w + u; if (u < 0 || v < 0 || u >= w || v >= h || out[o]) continue; out[o] = out[i]; next.push(o); } }
    list = next;
  }
  return out;
}

// ---------- How they bend ----------
// The joints around which points turn: the hips, the neck, and three for each limb.
export const jointNumber = (limb, i) => 2 + LIMBS.indexOf(limb) * 3 + i;
const STILL = BONES.length; // a bone that never moves, for everything that is not somebody
// For a point of a part (in heights of the picture): around which joint it turns, and how much with the bone behind that joint instead of the one before it.
// Gives [joint, bone before, bone behind, how much].
export function hangsOn(name, skin, thick) {
  if (name === 'rest') return () => [0, STILL, STILL, 0];
  const up = unit(V(skin.neck, skin.hips));
  if (name === 'torso') { const r = long(V(skin.neck, skin.hips)); return (p) => [0, 0, 1, soft((dot(V(p, skin.hips), up) / r + 0.15) / 0.75)]; }
  if (name === 'head') {
    const way = unit(V(skin.top, skin.neck));
    const r = 0.4 * thick.head; // about as thick as a neck
    return (p) => { const v = V(p, skin.neck); const [along, aside] = [dot(v, way) / r, Math.abs(v[0] * -way[1] + v[1] * way[0]) / r]; return [1, 1, 2, 1 - (1 - soft((along + 0.5) / 1.2)) * (1 - soft((aside - 0.9) / 0.5))]; };
  }
  const J = [0, 1, 2].map((i) => jointOf(skin, name, i));
  const end = name.endsWith('arm') ? skin.limbs[name][2] : null;
  const u = [unit(V(J[1], J[0])), unit(V(J[2], J[1]))];
  const L = [long(V(J[1], J[0])), long(V(J[2], J[1]))];
  const r = thick[name];
  const at = [0, Math.min(r, L[0] * 0.5, L[1] * 0.5), Math.min(0.7 * r, L[1] * 0.5)];
  const turn = unit([u[0][0] + u[1][0], u[0][1] + u[1][1]]);
  const [first, bone] = [jointNumber(name, 0), boneOf(name, 0)];
  const root = name.endsWith('arm') ? 1 : 0;
  // A foot lies across its leg, so it begins below the ankle and not behind it.
  const down = end ? u[1] : unit([u[1][0] * 0.5, u[1][1] * 0.5 + 0.5]);
  return (p) => {
    const over = dot(V(p, J[1]), turn);
    if (over > 0) {
      const k = dot(V(p, J[1]), u[1]);
      if (k > L[1] * 0.55) return [first + 2, bone + 1, bone + 2, soft((dot(V(p, J[2]), down) / at[2] + (end ? 1.4 : 0.7)) / 1.4)] /* a hand is never bent across its middle */;
    } else if (dot(V(p, J[0]), u[0]) < L[0] * 0.5) return [first, root, bone, soft((dot(V(p, J[0]), u[0]) / r + 0.9) / 1.4)];
    return [first + 1, bone, bone + 1, soft((over / at[1] + 0.9) / 1.8)];
  };
}
// The net of small squares that a part is drawn on. Gives { at, hangs, index }: at two numbers for each corner (heights of the picture), hangs four, see
// hangsOn, and index three for each triangle. all: from layersOf. Squares in which nothing of it is are left out.
export function netOf(name, { all, cap }, skin, thick, w, h) {
  const hang = hangsOn(name, skin, thick);
  const cell = Math.max(3, Math.round(h * clamp((thick[name] ?? 0.2) * 0.35, 0.008, 0.03)));
  const [columns, rows] = [Math.ceil(w / cell) + 1, Math.ceil(h / cell) + 1];
  const full = new Uint8Array(columns * rows);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (all[y * w + x] > 0.02) full[Math.floor(y / cell) * columns + Math.floor(x / cell)] = 1;
  if (cap) for (let cy = 0; cy < rows; cy += 1) for (let cx = 0; cx < columns; cx += 1) if (Math.hypot(((cx + 0.5) * cell) / h - cap.at[0], ((cy + 0.5) * cell) / h - cap.at[1]) < cap.r + (0.75 * cell + 2) / h) full[cy * columns + cx] = 1;
  const used = new Map();
  const [at, hangs, index] = [[], [], []];
  const corner = (cx, cy) => {
    const key = cy * (columns + 1) + cx;
    if (!used.has(key)) { const p = [(cx * cell) / h, (cy * cell) / h]; used.set(key, at.length / 2); at.push(...p); hangs.push(...hang(p)); }
    return used.get(key);
  };
  for (let cy = 0; cy < rows; cy += 1) for (let cx = 0; cx < columns; cx += 1) {
    if (!full[cy * columns + cx]) continue;
    const [a, b, c, d] = [corner(cx, cy), corner(cx + 1, cy), corner(cx, cy + 1), corner(cx + 1, cy + 1)];
    index.push(a, c, b, b, c, d);
  }
  return { at: new Float32Array(at), hangs: new Float32Array(hangs), index: new Uint32Array(index) };
}

// Everything that is needed to draw the parts, as plain lists, so that it can be worked out beside the page. picture: { data, width, height }. pages: which
// of its points belong to which part, four parts to a page. fill: the colours of what was hidden, and where each part is at all. skin: the joints, a little
// better than they came in. cap: see capOf. ink: the line around a drawing.
export function cutParts(picture, drawn) {
  const { width: w, height: h } = picture;
  const parts = partsOf(picture, drawn);
  const skin = amidst(parts, drawn);
  const layers = layersOf(picture, parts, skin);
  const ink = parts.outline && { thick: parts.outline.thick / h, colour: parts.outline.colour };
  const byte = (v) => Math.round(clamp(v, 0, 1) * 255);
  const pages = Array.from({ length: Math.ceil(layers.length / 4) }, () => new Uint8Array(w * h * 4));
  return {
    width: w, height: h, skin, thick: parts.thick, soles: parts.soles, ink, pages,
    layers: layers.map(({ name, own, all, fill }, k) => {
      const colours = new Uint8Array(w * h * 4);
      for (let i = 0; i < w * h; i += 1) { for (let c = 0; c < 3; c += 1) colours[i * 4 + c] = Math.round(clamp(fill[i * 3 + c], 0, 255)); colours[i * 4 + 3] = byte(all[i]); pages[k >> 2][i * 4 + (k % 4)] = byte(own[i]); }
      const cap = name.endsWith('arm') ? capOf(parts, skin, name) : null;
      return { name, fill: colours, page: k >> 2, place: k % 4, cap, net: netOf(name, { all, cap }, skin, parts.thick, w, h) };
    }),
  };
}

// ---------- A pose ----------
const turned = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
const shortest = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const angle = (v) => Math.atan2(v[1], v[0]);
const stretched = (v, way, along, across) => { const [a, c] = [dot(v, way), v[0] * -way[1] + v[1] * way[0]]; return [way[0] * a * along - way[1] * c * across, way[1] * a * along + way[0] * c * across]; };
// The direction in which each bone lies in the picture.
export function waysOf(skin) {
  const ways = Array.from({ length: BONES.length + 1 }, () => [0, 1]);
  ways[1] = unit(V(skin.neck, skin.hips));
  ways[2] = unit(V(skin.top, skin.neck));
  for (const l of Object.keys(skin.limbs)) { const J = [0, 1, 2].map((i) => jointOf(skin, l, i)); [ways[boneOf(l, 0)], ways[boneOf(l, 1)]] = [unit(V(J[1], J[0])), unit(V(J[2], J[1]))]; ways[boneOf(l, 2)] = l.endsWith('arm') ? ways[boneOf(l, 1)] : [0, 1]; }
  return ways;
}
// pose: { move: [x, y] how far the hips have moved, bones: [{ turn, along, across }] } with one for each of BONES: how far it has turned in all, in radians
// (more than 0 is clockwise in the picture), and how much longer and thicker it has become. Gives where every joint is then, in the order of jointNumber.
export function jointsAt(skin, { move = [0, 0], bones }) {
  const ways = waysOf(skin);
  const one = (b) => bones[b] ?? {};
  const along = (b, v) => { const { turn = 0, along: k = 1, across: g = 1 } = one(b); return turned(stretched(v, ways[b], k, g), turn); };
  const add = (p, v) => [p[0] + v[0], p[1] + v[1]];
  const hips = add(skin.hips, move);
  const out = [hips, add(hips, along(1, V(skin.neck, skin.hips)))];
  for (const l of LIMBS) {
    if (!skin.limbs[l]) { out.push([0, 0], [0, 0], [0, 0]); continue; }
    const J = [0, 1, 2].map((i) => jointOf(skin, l, i));
    const root = add(hips, along(l.endsWith('arm') ? 1 : 0, V(J[0], skin.hips)));
    const middle = add(root, along(boneOf(l, 0), V(J[1], J[0])));
    out.push(root, middle, add(middle, along(boneOf(l, 1), V(J[2], J[1]))));
  }
  return out;
}
export const restOf = (skin) => [skin.hips, skin.neck, ...LIMBS.flatMap((l) => (skin.limbs[l] ? [0, 1, 2].map((i) => jointOf(skin, l, i)) : [[0, 0], [0, 0], [0, 0]]))];
// Where a point of the picture is in a pose. The same as the shader in puppet.js does it.
export function movedTo(p, [joint, before, behind, much], { rest, now, ways, bones }) {
  const v = V(p, rest[joint]);
  const { turn: t0 = 0, along: a0 = 1, across: c0 = 1 } = bones[before] ?? {};
  const { turn: t1 = 0, along: a1 = 1, across: c1 = 1 } = bones[behind] ?? {};
  const [x, y] = [stretched(v, ways[before], a0, c0), stretched(v, ways[behind], a1, c1)];
  const q = turned(between(x, y, much), mix(t0, t1, much));
  return [now[joint][0] + q[0], now[joint][1] + q[1]];
}
export { angle, dot, long, shortest, turned, unit };
export const degrees = (a) => a / RAD;
