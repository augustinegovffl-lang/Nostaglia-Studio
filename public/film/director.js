// The director. It plays a plan: who is where, what they do and feel, what drives by, where the camera is and what is said.
// Every picture is worked out from the time alone, so any frame can be drawn at any moment, twice, or on another computer.
import * as THREE from 'three';
import { clamp, dice, drift, hash, mix, smooth, spring } from './kit.js';
import { createFilm, MOODS } from './light.js';
import { buildTown, drivable } from './town.js';
import { buildRoom } from './rooms.js';
import { ground, moodOf, slope, uneven } from './places.js';
import { Person, blend } from './people.js';
import { lookOf } from './cast.js';
import { MANNER, arms, layer, move } from './moves.js';
import { Animal, animalOf, eyesOf } from './animals.js';
import { blendFeelings, feeling, talking } from './faces.js';
import * as stuff from './things.js';
import { rain, snow, snowOver } from './weather.js';
import { cameraMan, pointCamera } from './camera.js';
import { createScout } from './scout.js';
import { JOIN, SPEED, clockOf } from './timing.js';
import { RAD, route, turnTo, wrap } from './paths.js';
import { drawCaption, groupWords, loadCaptionFont, placeCaption } from './captions.js';
import { drawPrint, drawStamp } from './overlay.js';

const TAU = Math.PI * 2;
// In these moves the head has its own job, so it does not turn to what somebody looks at. The eyes still do.
const BUSY = new Set([
  'pant',
  'laugh',
  'rofl',
  'cry',
  'wail',
  'sky-fall',
  'falling',
  'trip',
  'slip',
  'faint',
  'get-up',
  'lie-flat',
  'lie-back',
  'nod',
  'shake-head',
  'facepalm',
  'transform',
  'cower',
  'look-up',
  'listen',
]);
const FALLS = new Set(['sky-fall', 'falling', 'trip', 'slip', 'faint', 'lie-flat', 'lie-back', 'rofl', 'jump', 'cheer', 'dance']);

// Moves that begin on two feet and end somewhere else.
const DOWN = new Set(['sit', 'slump', 'beg', 'lie-flat', 'lie-back', 'faint', 'trip', 'slip', 'cower']);

// ---------- A thing that turns up ----------
// How a thing turns up on its word. drop: it falls out of the sky and hits the ground at that moment. pop: it is there, a bit too eagerly.
const FALL = 0.34;
function arrival({ how = 'drop', high = 15 }, at, size) {
  return (k) => {
    const d = k - at;
    if (how === 'pop') {
      const s = size * Math.max(0.001, spring(d, 20, 9));
      return { here: d > 0, up: 0, size: [s, s, s] };
    }
    const f = clamp(1 + d / FALL);
    const press = d > 0 ? 0.24 * Math.exp(-d * 9) * Math.cos(d * 25) : 0;
    const hop = d > 0 ? 0.4 * Math.abs(Math.sin(d * 12)) * Math.exp(-d * 8) : 0;
    return {
      here: d > -FALL,
      up: high * (1 - f * f) + hop,
      size: [size * (1 + press * 0.6), size * (1 - press), size * (1 + press * 0.6)],
    };
  };
}

// ---------- One person in one shot ----------
// was: the same person in the line before, when both lines are one take. They never jump from one pose into another.
function actorOf(spec, { person, id, when, seconds, seed, find, eye, plan, from, flat, seatOf, was }) {
  const first = { at: 0 };
  for (const key of ['do', 'feel', 'look', 'to', 'speed', 'arrive', 'top', 'arms', 'o', 'f'])
    if (spec[key] !== undefined) first[key] = spec[key];
  const beats = [first, ...(spec.beats || [])]
    .map((b, i) => ({ ...b, start: i ? when(b.at, 0) : Math.min(0, spec.since ?? 0) }))
    .sort((a, b) => a.start - b.start);
  const home = spec.at || [0, 0];
  const [x0, z0] = home.length > 2 ? [home[0], home[2]] : home;
  const fixedY = home.length > 2 ? home[1] : null;
  const faceOf = (f) =>
    typeof f === 'number'
      ? () => f * RAD
      : (k, p) => {
          const to = f === 'camera' ? eye(k) : find(f, k).at;
          return Math.atan2(to[0] - p.x, to[2] - p.z);
        };
  const travel = [];
  const moves = [];
  const feels = [];
  const looks = [];
  const faces = [{ start: -99, of: faceOf(spec.face ?? 0) }];
  let doing = 'stand';
  const timed = (o, start) => {
    const out = { seed, ...o };
    for (const key of ['hit', 'pop']) if (out[key] !== undefined) out[key] = when(out[key]) - start;
    if (out.beats) out.beats = out.beats.map((b) => when(b) - start);
    if (out.when !== undefined) out.at = when(out.when) - start;
    return out;
  };
  for (const b of beats) {
    const go = b.do || (b.to && !SPEED[doing] ? plan.habit || 'walk' : null);
    if (b.to) {
      const speed = b.arrive !== undefined ? null : (b.speed ?? SPEED[go || doing] ?? 1.75);
      const before = travel[travel.length - 1];
      const here = before ? before.points[before.points.length - 1] : [x0, z0];
      const points = Array.isArray(b.to[0]) ? b.to : [b.to];
      let long = 0;
      let p = here;
      for (const q of points) {
        long += Math.hypot(q[0] - p[0], q[1] - p[1]);
        p = q;
      }
      travel.push({ start: b.start, to: points, points, speed: speed ?? long / Math.max(0.1, when(b.arrive) - b.start) });
      faces.push({ start: b.start, path: true });
    }
    if (b.face !== undefined) faces.push({ start: b.start, of: faceOf(b.face), quick: b.quick });
    if (go) {
      const last = moves.at(-1);
      const o = timed(b.o || {}, b.start);
      // Whoever sits or kneels already does not get up to do it again.
      if (last?.name === go && DOWN.has(go) && b.o?.skip === undefined)
        moves.push({
          ...last,
          start: b.start,
          o: { ...last.o, ...o, skip: b.start - last.start + (last.o.skip || 0) },
          top: b.top,
          arms: b.arms,
          ease: b.ease,
        });
      else moves.push({ start: b.start, name: go, o, top: b.top, arms: b.arms, ease: b.ease, moving: !!b.to });
      doing = go;
      if (b.to) {
        const t = travel[travel.length - 1];
        const p = points2(t, [x0, z0], travel);
        const end = b.start + p / Math.max(0.01, t.speed);
        if (end < seconds && go !== 'drive' && !beats.some((c) => c.do && c.start > b.start && c.start <= end + 0.05)) {
          moves.push({ start: end, name: 'stand', o: { seed }, ease: 0.24 });
          doing = 'stand';
        }
      }
    }
    if (b.feel || b.f) feels.push({ start: b.start, f: { name: b.feel, more: b.f }, ease: b.ease ?? 0.12 });
    if (b.look !== undefined) looks.push({ start: b.start, to: b.look, quick: b.quick, much: b.much });
  }
  moves.sort((a, b) => a.start - b.start);
  if (!moves.length) moves.push({ start: 0, name: 'stand', o: { seed } });
  const path = route([x0, z0], travel);
  const nameOf = (n) => (n === 'stand' ? (MANNER[spec.who] && !spec.plain ? spec.who : 'stand') : n);
  const own = (m, k, where) => {
    const o = m.moving || SPEED[m.name] ? { ...m.o, ...(m.moving ? { d: where.d } : {}) } : m.o;
    const kk = k - m.start + (m.o.skip || 0);
    let p = move(nameOf(m.name), kk, o);
    if (m.top) p = layer(p, move(m.top, kk, m.o));
    if (m.arms) p = arms(p, move(m.arms, kk, m.o));
    return p;
  };
  const poseAt = (k, where) => {
    let p = own(moves[0], k, where);
    for (let i = 1; i < moves.length && k >= moves[i].start; i += 1) {
      const e = moves[i].ease ?? 0.17;
      const f = (k - moves[i].start) / Math.max(0.001, e);
      p = f >= 1 ? own(moves[i], k, where) : blend(p, own(moves[i], k, where), smooth(f));
    }
    return p;
  };
  // Everybody breathes and shifts a little, also in the middle of a pose. It goes by the time of the episode, so a cut never shows.
  const phase = 40 * hash([...id].reduce((n, c) => n * 1.7 + c.charCodeAt(0), 0));
  const alive = (p, t) => {
    const breath = Math.sin(t * 2.4 + phase);
    p.bend += 0.011 * breath;
    p.uR += 0.01 * breath;
    p.uL += 0.01 * breath;
    p.sway += 0.016 * drift(t * 0.6 + phase, 31);
    p.twist += 0.022 * drift(t * 0.5 + phase, 32);
    p.tip += 0.022 * drift(t * 0.7 + phase, 33);
    return p;
  };
  const nowDoing = (k) => {
    let n = moves[0];
    for (const m of moves) if (k >= m.start) n = m;
    return n.name;
  };
  const facing = (k, where) => {
    if (spec.rides) return [where.heading, 0];
    let a = null;
    let turning = 0;
    for (const f of faces) {
      if (k < f.start) break;
      const b = f.path ? (where.heading ?? a) : f.of(k, where);
      const e = f.quick ? 0.16 : 0.3;
      const p = f.start < -1 || (f.start <= 0 && f.path) ? 1 : clamp((k - f.start) / e);
      if (a !== null && p < 1) turning = Math.abs(wrap(b - a)) * Math.sin(p * Math.PI);
      a = a === null ? b : turnTo(a, b, smooth(p));
    }
    return [a ?? 0, turning];
  };
  const style = person.look.face || {};
  const feelAt = (e) => {
    const { name = 'calm', more } = e.f;
    return feeling(name, { ...(name === 'calm' ? style.rest : null), ...more });
  };
  const faceAt = (k) => {
    let f = feels.length ? feelAt(feels[0]) : feeling('calm', style.rest);
    for (const e of feels.slice(1)) {
      if (k < e.start) break;
      f = blendFeelings(f, feelAt(e), smooth((k - e.start) / e.ease));
    }
    return { ...f };
  };
  const talk = (spec.talk || []).map(([a, b]) => [when(a), when(b)]);
  const chew = (spec.chew || []).map(([a, b]) => [when(a), when(b)]);
  const winks = (spec.blink || []).map((b) => (Array.isArray(b) ? [when(b[0]), b[1]] : [when(b), 0.13]));
  const s = person.S;
  const size = 0.98 * (person.look.size ?? 1);
  const headAt = (s.hip + 1.2 + 0.66 * s.head) * size;
  // Eyes go first, the head follows, with a little dip on the way, like a real glance.
  const gaze = (k, p, spot, turn) => {
    const chest = turn + p.turn + p.ht + p.twist;
    const free = { yaw: p.look, pitch: p.nod };
    const aim = (to) => {
      if (!to || to === 'nothing') return free;
      const at = to === 'camera' ? eye(k) : Array.isArray(to) ? to : find(to, k).at;
      const [dx, dy, dz] = [at[0] - spot[0], at[1] - spot[1], at[2] - spot[2]];
      return {
        yaw: clamp(wrap(Math.atan2(dx, dz) - chest), -1.5, 1.5),
        pitch: clamp(-Math.atan2(dy, Math.hypot(dx, dz)) - p.bend * 0.8, -0.9, 0.8),
        set: true,
      };
    };
    let [head, eyes] = [free, free];
    let dip = 0;
    let on = 0;
    looks.forEach((l, i) => {
      if (k < l.start && !(i === 0 && l.start <= 0)) return;
      const goal = aim(l.to);
      const d = k - l.start;
      const h = i === 0 && l.start <= 0 ? 1 : smooth((d - 0.05) / (l.quick ? 0.13 : 0.26));
      const e = i === 0 && l.start <= 0 ? 1 : smooth(d / 0.07);
      const amount = l.much ?? (l.eyes ? 0.12 : 0.8);
      const hg = goal.set ? { yaw: clamp(goal.yaw * amount, -1.15, 1.15), pitch: Math.min(goal.pitch * amount, 0.36) + p.nod * 0.3 } : goal;
      dip = Math.abs(hg.yaw - head.yaw) * Math.sin(h * Math.PI) * 0.12;
      head = { yaw: mix(head.yaw, hg.yaw, h), pitch: mix(head.pitch, hg.pitch, h) };
      eyes = { yaw: mix(eyes.yaw, goal.yaw, e), pitch: mix(eyes.pitch, goal.set ? goal.pitch + p.nod * 0.3 : goal.pitch, e) };
      on = mix(on, goal.set ? 1 : 0, e);
    });
    return { head, eyes, dip, on };
  };
  const heads = new Map();
  const V = new THREE.Vector3();
  // Where the middle of the face is during a move, measured from the feet. Averaged over the move, so the camera never bobs along with every step.
  const headIn = (i) => {
    if (!heads.has(i)) {
      const m = moves[i];
      const stop = moves[i + 1]?.start ?? seconds;
      const sum = [0, 0, 0];
      const N = 5;
      for (let n = 0; n < N; n += 1) {
        const k = mix(Math.max(0, m.start + 0.2), Math.max(m.start + 0.25, stop - 0.05), n / (N - 1));
        person.root.position.set(0, 0, 0);
        person.root.rotation.y = 0;
        const p = { ...own(m, k, path.at(k)) };
        if (spec.steady !== false) {
          /* a jump or a fall has no lasting place of its own */ if (FALLS.has(m.name)) {
            p.y = Math.min(p.y, 0.4);
          }
        } else p.y = 0;
        person.show(p, {});
        person.J.head.localToWorld(V.set(0, 0.66 * s.head, 0));
        sum[0] += V.x / N;
        sum[1] += V.y / N;
        sum[2] += V.z / N;
      }
      heads.set(i, sum);
    }
    return heads.get(i);
  };
  const headBy = (k) => {
    let at = headIn(0);
    for (let i = 1; i < moves.length && k >= moves[i].start; i += 1) {
      const f = smooth((k - moves[i].start) / 0.35);
      const b = headIn(i);
      at = at.map((v, n) => mix(v, b[n], f));
    }
    return at;
  };
  const placeAt = (k) => {
    if (spec.rides) return seatOf(spec, k);
    const w = path.at(k);
    const y = fixedY ?? (flat ? 0 : slope(w.x, w.z));
    return { ...w, y };
  };
  // On the edge of a pavement every foot finds its own height, and the body stays low until the second foot is up too.
  // Gives the height under both feet, or null where the ground is flat.
  const turned = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - x * Math.sin(a)];
  const footing = (p, w, turn) => {
    if (fixedY !== null || flat || spec.rides || !uneven(w.x, w.z)) return null;
    if (p.loose > 0.5 || Math.abs(p.lean) > 0.4 || Math.abs(p.roll) > 0.4) return null;
    return [-1, 1].map((s) => {
      const q = s < 0 ? 'R' : 'L';
      const under = (...spot) => {
        const [dx, dz] = turned(...spot, s * p[`f${q}t`]);
        const [a, b] = turned((s * person.S.leg + p[`f${q}x`] + dx) * size, (p[`f${q}z`] + dz) * size, p.turn);
        const [x, z] = turned(a + p.x, b + p.z, turn);
        return ground(w.x + x, w.z + z);
      };
      const [toes, heel] = [0.48, -0.34];
      const down = Math.max(...[-0.3, 0.3].flatMap((x) => [under(x, toes), under(x, heel)]));
      // A foot in the air rises before the curb and comes down after it.
      const mean = (from, by) => [0, 1, 2, 3, 4].reduce((sum, i) => sum + under(0, from + i * by) / 5, 0);
      return mix(down, Math.max(down, mean(toes, 0.2), mean(heel, -0.2)), smooth(p[`f${q}y`] / 0.12));
    });
  };
  const climb = (p, w, turn, k) => {
    const feet = footing(p, w, turn);
    if (!feet) return w.y;
    const times = [-0.1, -0.05, 0, 0.05, 0.1];
    const y = times.reduce((sum, d) => {
      const there = placeAt(k + d);
      const under = d ? footing(poseAt(k + d, there), there, facing(k + d, there)[0]) : feet;
      return sum + Math.min(there.y, ...(under || [there.y])) / times.length;
    }, 0);
    p.fRy += (feet[0] - y) / size;
    p.fLy += (feet[1] - y) / size;
    return y;
  };
  // Whoever turns on the spot lifts their feet.
  const step = (p, k, turning) => {
    if (turning < 0.25) return;
    const f = Math.sin(k * 26);
    p.fRy += 0.09 * Math.max(0, f);
    p.fLy += 0.09 * Math.max(0, -f);
  };
  const poseOf = (k) => {
    const w = placeAt(k);
    const [turn, turning] = facing(k, w);
    const p = alive({ ...poseAt(k, w) }, from + k);
    w.y = climb(p, w, turn, k);
    if (!w.moving) step(p, k, turning);
    const g = gaze(k, p, [w.x, w.y + headAt, w.z], turn);
    if (g.on > 0.01 && !BUSY.has(nowDoing(k))) {
      p.look = g.head.yaw;
      p.nod = g.head.pitch + g.dip;
    }
    const look =
      g.on > 0.01 ? [clamp((g.eyes.yaw - p.look) / 0.5, -1.15, 1.15) * g.on, clamp((g.eyes.pitch - p.nod) / 0.6, -1, 1) * g.on] : [0, 0];
    return { p, w, turn, look };
  };
  // Where a foot stands in the town, and which way it points.
  const footOf = ({ p, w, turn }, s, q) => {
    const [a, b] = turned((s * person.S.leg + p[`f${q}x`]) * size, p[`f${q}z`] * size, p.turn);
    const [x, z] = turned(a + p.x, b + p.z, turn);
    return [w.x + x, w.z + z, turn + p.turn + s * p[`f${q}t`]];
  };
  // Every foot stays where it is until it takes its step, first the right one and then the left one. So nobody turns like a statue.
  const stepOver = (now, old, mine, part) => {
    const { p, w, turn } = now;
    for (const [s, q, from] of [
      [-1, 'R', 0],
      [1, 'L', 0.4],
    ]) {
      const f = smooth((part - from) / 0.6);
      const [a, b] = [footOf(old, s, q), footOf(mine, s, q)];
      const [x, z] = turned(mix(a[0], b[0], f) - w.x, mix(a[1], b[1], f) - w.z, -turn);
      const [u, v] = turned(x - p.x, z - p.z, -p.turn);
      const far = Math.hypot(a[0] - b[0], a[1] - b[1]);
      p[`f${q}x`] = u / size - s * person.S.leg;
      p[`f${q}z`] = v / size;
      p[`f${q}t`] = s * wrap(turnTo(a[2], b[2], f) - turn - p.turn);
      p[`f${q}y`] = mix(old.p[`f${q}y`], mine.p[`f${q}y`], f) + (far > 0.05 ? Math.sin(f * Math.PI) * Math.min(0.2, 0.05 + far * 0.3) : 0);
    }
  };
  let join = null; // a big turn takes a little longer
  const joinOf = () => (join ??= JOIN + 0.24 * Math.min(1, Math.abs(wrap(poseOf(0).turn - was.actor.pose(was.long).turn)) / 2.4));
  const poseAll = (k) => {
    if (!was || k >= joinOf()) return poseOf(k);
    const [mine, old] = [poseOf(k), was.actor.pose(was.long + k)];
    const part = Math.max(0, k / joinOf());
    const f = smooth(part);
    const now = { p: { ...blend(old.p, mine.p, f) }, w: { ...mine.w }, turn: turnTo(old.turn, mine.turn, f) };
    for (const n of ['x', 'y', 'z']) now.w[n] = mix(old.w[n], mine.w[n], f);
    if (!old.w.moving && !mine.w.moving && Math.max(old.p.loose, mine.p.loose) < 0.5) stepOver(now, old, mine, part);
    return { ...now, look: mine.look.map((v, i) => mix(old.look[i], v, f)) };
  };
  const moodAt = (k) => (was && k < JOIN ? blendFeelings(was.actor.feels(was.long + k), faceAt(k), smooth(k / JOIN)) : faceAt(k));
  return {
    id,
    spec,
    seed,
    person,
    moves,
    path,
    placeAt,
    doing: nowDoing,
    clock(k) {
      let m = moves[0];
      for (const x of moves) if (k >= x.start) m = x;
      return { name: m.name, k: k - m.start + (m.o.skip || 0) };
    },
    // The middle of the face without the bobbing, for the camera and for people who look at this person.
    spot(k) {
      if (was && k < 0) return was.actor.spot(was.long + k);
      const w = placeAt(k);
      const [turn] = facing(k, w);
      const p = spec.steady === false ? poseAt(k, w) : null;
      const [hx, hy, hz] = headBy(k);
      const [c, q] = [Math.cos(turn), Math.sin(turn)];
      return { at: [w.x + hx * c + hz * q, w.y + hy + (p ? p.y : 0) + (spec.lift || 0), w.z - hx * q + hz * c], turn, size };
    },
    feels: moodAt,
    pose: poseAll,
    show(k, faceK) {
      const { p, w, turn } = poseAll(k);
      person.root.position.set(w.x, w.y, w.z);
      person.root.rotation.y = turn;
      person.show(p, { t: k + from, before: poseAll(k - 0.07).p });
      if (faceK === null) return p;
      const { look } = poseAll(faceK);
      const f = moodAt(faceK);
      const T = from + faceK;
      if (!f.lookX) f.lookX = look[0];
      if (!f.lookY) f.lookY = look[1];
      const blink = (d, long = 0.13) => (d > 0 && d < long ? Math.min(1, Math.min(d, long - d) / 0.035) : 0);
      let shut = 0;
      if (f.eye < 1.24)
        for (let n = 0, t = 0.5 + 2 * hash(seed * 3.1); t < T + 0.2; n += 1, t += 1.5 + 2.6 * hash(n * 7.7 + seed * 1.9))
          if (t - from > 0.2) shut = Math.max(shut, blink(T - t));
      for (const [t, long] of winks) shut = Math.max(shut, blink(faceK - t, long));
      f.lid = Math.max(f.lid, shut);
      for (const [a, b] of talk)
        if (faceK >= a && faceK <= b) {
          const loud = plan.loudAt?.(T);
          const m = talking(T, seed);
          f.open = Math.max(0.04, loud === undefined ? m.open : loud * (f.round > 0.5 ? 0.8 : 1.1));
          if (loud === undefined) f.round = Math.max(f.round, m.round);
          f.clench = 0;
        }
      for (const [a, b] of chew)
        if (faceK >= a && faceK <= b) {
          const m = Math.sin((faceK - a) * 15);
          f.skew = 0.75 * m;
          f.open = 0.05 + 0.07 * Math.max(0, m);
          f.wide = 0.62;
          f.smile = -0.12;
          f.blush = Math.max(f.blush, 0.25);
        }
      if (f.tears > 0.05) f.flow = (T * 1.8) % 1;
      person.face.show(f);
      person.curl(f.smile);
      return p;
    },
  };
}
const points2 = (leg, start, all) => {
  const i = all.indexOf(leg);
  let p = i ? all[i - 1].points[all[i - 1].points.length - 1] : start;
  let long = 0;
  for (const q of leg.points) {
    long += Math.hypot(q[0] - p[0], q[1] - p[1]);
    p = q;
  }
  return long;
};

const rig = (actor) => actor.person || actor.animal; // what is moved: a body or a beast

// ---------- A crowd is a list of people with a small difference between all of them ----------
function crowdOf(c, n) {
  const r = dice((c.seed ?? 5) * 31 + String(n).length + (Number(String(n).replace(/\D/g, '')) || 0));
  const out = [];
  const count = c.spots ? c.spots.length : (c.count ?? 8);
  const taken = [];
  for (let i = 0; i < count; i += 1) {
    let at = c.spots?.[i];
    if (!at) {
      const [x0, z0, x1, z1] = c.area;
      let best = null;
      let room = -1;
      for (let k = 0; k < 14; k += 1) {
        const q = [mix(x0, x1, r()), mix(z0, z1, r())];
        const d = Math.min(99, ...taken.map((t) => Math.hypot(t[0] - q[0], t[1] - q[1])));
        if (d > room) {
          room = d;
          best = q;
        }
      }
      at = best;
    }
    taken.push(at.length > 2 ? [at[0], at[2]] : at);
    const list = Array.isArray(c.do) ? c.do : [c.do || 'stand'];
    const feel = Array.isArray(c.feel) ? c.feel : [c.feel];
    const who = c.of === 'sons' ? `son-${(c.first ?? 0) + i}` : Array.isArray(c.of) ? c.of[i % c.of.length] : `n${(c.seed ?? 5) * 10 + i}`;
    const face = Array.isArray(c.face)
      ? mix(c.face[0], c.face[1], r())
      : typeof c.face === 'number'
        ? c.face + (r() - 0.5) * (c.vary ?? 24)
        : (c.face ?? r() * 360);
    const go = c.go
      ? { to: [at[0] + c.go[0] * 40, at[at.length > 2 ? 2 : 1] + c.go[1] * 40], speed: c.speed ? c.speed * (0.9 + 0.2 * r()) : undefined }
      : {};
    out.push({
      ...c,
      id: `${c.as || c.of || 'n'}-${n}-${i}`,
      who,
      at,
      face,
      do: list[i % list.length],
      feel: feel[i % feel.length],
      o: { ...c.o, seed: i * 1.7 + (c.seed ?? 5), skip: r() * (c.spread ?? 0.4) },
      ...go,
      extra: true,
      beats: (c.beats || []).map((b) => ({ ...b, late: r() * (c.late ?? 0.12) })),
    });
  }
  return out;
}

// ---------- The whole episode ----------
export async function createEpisode(
  canvas,
  plan,
  { width = plan.width || 1080, height = plan.height || 1920, sunMap = 2048, skyMap = 1024, tufts = 6000 } = {},
) {
  await loadCaptionFont();
  const screen = canvas.getContext('2d', { willReadFrequently: true });
  canvas.width = width;
  canvas.height = height;
  const paper = document.createElement('canvas');
  const film = createFilm(paper, { width, height, sunMap, skyMap });
  const fps = plan.fps || 30;
  const shots = plan.shots;
  const seconds = plan.seconds ?? shots[shots.length - 1].to;
  const words = plan.words || [];
  const groups = groupWords(words, plan.captions);
  for (const g of groups) g.end = Math.min(g.end, shots[g.shot].to); // a new picture never starts with old words
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, width / height, 0.25, 900);
  const people = new Map();
  const towns = new Map();
  const lit = new Map();
  const sets = new Map();
  let now = null;
  const scout = createScout(film.renderer, scene);
  if (plan.loud)
    plan.loudAt = (t) => {
      const x = t * plan.loud.fps;
      const i = Math.floor(x);
      const v = plan.loud.values;
      return mix(v[i] ?? 0, v[i + 1] ?? 0, x - i);
    };
  // The same person is made once and kept for the whole video.
  const personOf = (spec, copy = 0) => {
    const key = `${spec.who}|${spec.look2 ? JSON.stringify(spec.look2) : ''}|${spec.extra ? `extra ${copy || ''}` : spec.as || ''}`;
    if (!people.has(key)) {
      const base = plan.people?.[spec.who] || lookOf(spec.who);
      people.set(
        key,
        new Person(
          scene,
          { ...base, ...spec.look2 },
          {
            seed: 1 + Math.floor(hash(key.length * 7.3 + key.charCodeAt(0) + key.charCodeAt(key.length - 2)) * 900),
            faceSize: spec.extra ? 256 : 512,
          },
        ),
      );
      people.get(key).root.visible = false;
    }
    return people.get(key);
  };
  const beastOf = (spec, id) => {
    const kind = spec.kind || spec.of || 'goose';
    const key = `animal|${kind}|${id}|${spec.size ?? 1}|${spec.tint || ''}|${spec.hat?.kind || ''}`;
    if (!people.has(key)) {
      const seed = 1 + Math.floor(hash(id.length * 5.1 + id.charCodeAt(id.length - 1)) * 60);
      people.set(key, new Animal(scene, kind, { size: spec.size, tint: spec.tint, hat: spec.hat, seed }));
      people.get(key).root.visible = false;
    }
    return people.get(key);
  };
  const townOf = (mood, near) => {
    const kind = { golden: 'warm', dusk: 'warm', night: 'night', club: 'night', rain: 'grey', snow: 'white' }[mood] || 'day';
    const key = `${kind}|${near.map((v) => Math.round(v / 30)).join()}`;
    if (!towns.has(key)) {
      const town = buildTown(scene, { mood, near, tufts });
      if (mood === 'snow') snowOver(town.root);
      town.root.visible = false;
      towns.set(key, town);
    }
    return towns.get(key);
  };

  // Rooms are kept as well. Each one comes in two versions: by day and after dark.
  const roomOf = (name, mood) => {
    const key = `room|${name}|${mood}`;
    if (!towns.has(key)) {
      towns.set(key, buildRoom(scene, name, { mood }));
      towns.get(key).root.visible = false;
    }
    return towns.get(key);
  };

  function setUp(shot, index) {
    const mood = shot.place ? moodOf(shot.place, shot.mood) : shot.mood || 'day';
    const flat = !!shot.place;
    const long = shot.to - shot.from;
    const when = clockOf({ from: shot.from, to: shot.to, words: words.filter((w) => w.shot === index) });
    const root = new THREE.Group();
    scene.add(root);
    const list = [...(shot.people || []), ...(shot.crowds || []).flatMap((c, n) => crowdOf(c, n))];
    const actors = new Map();
    let view = null;
    const updates = [];
    const cars = new Map();
    const old = shot.continues && index ? setOf(index - 1) : null;
    // { began: 1 }: this began one line earlier in the same take, and goes on from there. So it lives by the clock of that line.
    // k + ahead is the time on that clock, and all it finds and looks at is asked for the time of this shot.
    const clocks = new Map();
    const clockFor = ({ began = 0 }) => {
      if (!clocks.has(began)) {
        const { from, to } = shots[index - began];
        const ahead = shot.from - from;
        clocks.set(began, {
          ahead,
          from,
          when: began ? clockOf({ from, to, words: words.filter((w) => w.shot === index - began) }) : when,
          seconds: ahead + long,
          find: (id, k) => find(id, k - ahead),
          eye: (k) => eye(k - ahead),
          seatOf: (o, k) => seatOf(o, k - ahead),
        });
      }
      return clocks.get(began);
    };
    const onClock = (actor, { ahead }) => {
      if (!ahead) return actor;
      const out = { ...actor, show: (k, faceK) => actor.show(k + ahead, faceK === null ? null : faceK + ahead) };
      for (const name of ['doing', 'clock', 'placeAt', 'spot', 'pose', 'feels', 'back'])
        if (actor[name]) out[name] = (k) => actor[name](k + ahead);
      return out;
    };
    const find = (id, k) => {
      if (Array.isArray(id)) return { at: id, turn: 0, size: 1 };
      if (actors.has(id)) return actors.get(id).spot(k);
      if (cars.has(id)) return cars.get(id).spot(k);
      throw new Error(`Nobody called "${id}" is in shot ${index + 1}.`);
    };
    const eye = (k) => view(k).eye;
    // Somebody in a car goes where the car goes: { rides: 'their-car', seat: 1 } is the seat next to the driver.
    // It works with an animal that has a place to stand on, too: { rides: 'stairs' }.
    // A person sits down on the seat. An animal stands, and as high that everybody sees who drives: a cow deep in the car, a pigeon
    // on a pile of books.
    const standing = (spec, sy) => (spec.kind ? sy + 1.83 - eyesOf(spec) : sy - 1.3);
    const seatOf = ({ rides, seat = 0, ...rider }, k) => {
      const beast = actors.get(rides);
      if (beast?.back) return beast.back(k);
      const c = cars.get(rides);
      if (!c) throw new Error(`There is nothing called "${rides}" to ride on in shot ${index + 1}.`);
      const p = c.path.at(k);
      const turn = c.turnAt(p);
      const roof = seat === 'roof'; // at the very back, and looking back
      const [sx, sy, sz] = roof ? c.car.roof : c.car.seat;
      const x = seat && !roof ? -sx : sx;
      return {
        x: p.x + x * Math.cos(turn) + sz * Math.sin(turn),
        y: c.y + (roof ? sy : standing(rider, sy)) + c.car.body.position.y,
        z: p.z - x * Math.sin(turn) + sz * Math.cos(turn),
        heading: turn + (roof ? Math.PI : 0),
        moving: false,
        d: 0,
      };
    };
    // Something in a hand or a beak only for a while: { kind: 'cabbage', until: 'stole' }.
    const passing = (g, since, until, clock) => {
      if (since === undefined && until === undefined) return g;
      const [a, b] = [clock.when(since, -99), clock.when(until, 999)].map((v) => v - clock.ahead);
      updates.push((k) => {
        g.visible = k >= a && k < b;
      });
      return g;
    };
    const seen = new Map(); // how many times somebody is in this shot already
    // An episode is made on machines without a screen too, so everything that can go wrong says which shot it is.
    for (let [n, spec] of list.entries()) {
      const id = spec.id || spec.as || spec.who;
      const clock = clockFor(spec);
      const before = old?.actors.get(id);
      const did = before && !spec.began ? before.clock(old.long) : null;
      if (did?.name === (spec.do || 'stand')) spec = { ...spec, o: { ...spec.o, skip: did.k } };
      if (actors.has(id)) throw new Error(`"${id}" is twice in shot ${index + 1}. Give one of them another "as".`);
      const copy = seen.get(spec.who) || 0;
      seen.set(spec.who, copy + 1);
      const person = personOf(spec, copy);
      const beats = (spec.beats || []).map((b) => (b.late ? { ...b, at: clock.when(b.at) + b.late } : b));
      const seed = spec.seed ?? before?.seed ?? 1 + Math.floor(hash(n * 3.7 + id.length) * 60);
      person.held.forEach((h) => {
        h.thing.visible = false;
      });
      const mine = [spec.hold || []].flat().map((h) => {
        const { from: since, until, ...o } = typeof h === 'string' ? { kind: h } : h;
        const key = JSON.stringify(o);
        person.bag ||= new Map();
        if (!person.bag.has(key)) person.bag.set(key, stuff.give(person, o.kind, o));
        return passing(person.bag.get(key), since, until, clock);
      });
      const was = did && before.person === person ? { actor: before, long: old.long } : null;
      const actor = onClock(actorOf({ ...spec, beats }, { ...clock, person, id, seed, plan, flat, was }), clock);
      actor.things = mine;
      actors.set(id, actor);
    }
    for (const [n, spec] of [
      ...(shot.animals || []),
      ...(shot.flocks || []).flatMap((c, i) =>
        crowdOf({ ...c, of: c.of || 'goose' }, `flock${i}`).map((s) => ({ ...s, kind: c.of || 'goose' })),
      ),
    ].entries()) {
      const id = spec.id || spec.as || spec.kind;
      const clock = clockFor(spec);
      const before = old?.actors.get(id);
      if (actors.has(id)) throw new Error(`"${id}" is twice in shot ${index + 1}. Give one of them another "as".`);
      const animal = beastOf(spec, id);
      const beats = (spec.beats || []).map((b) => (b.late ? { ...b, at: clock.when(b.at) + b.late } : b));
      const seed = spec.seed ?? before?.seed ?? 1 + Math.floor(hash(n * 2.9 + id.length) * 40);
      const was = !spec.began && before?.animal === animal ? { actor: before, long: old.long } : null;
      const actor = onClock(animalOf({ ...spec, beats }, { ...clock, animal, id, seed, plan, flat, was }), clock);
      animal.bag ||= new Map();
      actor.things = [spec.hold || []].flat().map((h) => {
        const { from: since, until, ...o } = typeof h === 'string' ? { kind: h } : h;
        const name = JSON.stringify(o);
        if (!animal.bag.has(name)) animal.bag.set(name, animal.hold(stuff.thing(animal.J.head, o.kind, o), o.at));
        return passing(animal.bag.get(name), since, until, clock);
      });
      actors.set(id, actor);
    }
    // An animal on somebody's head goes wherever the head goes: { stick: { to: 'kevin', up: 0.98, until: 'grabbed' } }.
    for (const a of actors.values())
      if (a.spec.stick) {
        const { to, up = 0.98, turn: twist = 0, until } = a.spec.stick;
        const clock = clockFor(a.spec);
        const off = clock.when(until, 999) - clock.ahead;
        updates.push((k) => {
          if (k >= off) return;
          const { root: bird } = rig(a);
          const under = actors.get(to);
          bird.position.set(0, up, 0).applyMatrix4(rig(under).J.head.matrixWorld);
          bird.rotation.set(0, under.spot(k).turn + twist * RAD, 0);
          bird.updateMatrixWorld(true);
        });
      }
    // People and animals that turn up out of thin air (appear), or are gone all of a sudden (gone).
    for (const a of actors.values())
      if (a.spec.appear !== undefined || a.spec.gone !== undefined) {
        const clock = clockFor(a.spec);
        const [from, to] = [clock.when(a.spec.appear, -99), clock.when(a.spec.gone, 999)].map((v) => v - clock.ahead);
        updates.push((k) => {
          rig(a).root.visible = k >= from && k < to && !a.away;
        });
      }
    for (const [n, c] of (shot.cars || []).entries()) {
      const car = drivable(root, c.kind || 'hatch', c.tint);
      const { when, ahead } = clockFor(c);
      const start = when(c.start, -20);
      let here = c.at;
      const legs = [{ ...c, start }, ...(c.beats || []).map((b) => ({ ...b, start: when(b.at) }))]
        .filter((b) => b.to)
        .map((b) => {
          const long = Math.hypot(b.to[0] - here[0], b.to[1] - here[1]);
          here = b.to;
          return {
            start: b.start,
            to: b.to,
            speed: b.arrive !== undefined ? long / Math.max(0.1, when(b.arrive) - b.start) : (b.speed ?? 9),
            accel: b.accel,
          };
        });
      const way = route(c.at, legs);
      const path = { ...way, at: (k) => way.at(k + ahead) };
      const y = c.y ?? 0;
      const squash = c.squash !== undefined ? when(c.squash) : null;
      const alarm = c.alarm !== undefined ? when(c.alarm) : null;
      const panes = car.body.children.filter((m) => m.material?.name === 'glass');
      car.beams.visible = c.beams ?? MOODS[mood].lamps > 0.6;
      const beamsAt = c.beamsAt !== undefined ? when(c.beamsAt) : null;
      cars.set(c.as || `car-${n}`, {
        spec: c,
        car,
        path,
        y,
        turnAt: (p) => (c.face !== undefined && !p.moving && p.d <= 0 ? c.face * RAD : (p.heading ?? (c.face || 0) * RAD)),
        spot: (k) => {
          const p = path.at(k);
          return { at: [p.x, y + 2.4, p.z], turn: p.heading ?? (c.face || 0) * RAD, size: 1 };
        },
      });
      for (const { spec } of actors.values()) {
        if (!spec.kind || spec.seat === 'roof' || spec.rides !== (c.as || `car-${n}`)) continue;
        const [sx, sy, sz] = car.seat;
        const high = standing(spec, sy) - sy - 0.03;
        const books = Math.round(high / 0.2);
        for (let i = 0; i < books; i += 1)
          stuff.thing(car.body, 'lying-book', {
            tint: ['#a3282a', '#2f6f8f', '#d9a531', '#3f7f4f'][i % 4],
            at: [spec.seat ? -sx : sx, sy + 0.03 + (i * high) / books, sz],
            turn: [0.1, -0.16, 0.05, -0.08][i % 4],
            size: high / books / 0.2,
          });
      }
      updates.push((now) => {
        const p = path.at(now);
        const k = now + ahead;
        car.root.position.set(p.x, y, p.z);
        car.root.rotation.y = c.face !== undefined && !p.moving && p.d <= 0 ? c.face * RAD : (p.heading ?? (c.face || 0) * RAD);
        car.roll(p.d);
        const t = k - start;
        const nose = c.accel && t > 0 ? -0.035 * Math.exp(-t * 0.9) * Math.min(1, t * 6) : 0;
        car.body.rotation.x = nose;
        car.body.position.y = 0.03 * drift(k * 7 + n, 5) * (p.moving || c.engine ? 1 : 0);
        if (beamsAt !== null) car.beams.visible = k >= beamsAt;
        if (alarm !== null) car.beams.visible = k > alarm && Math.sin((k - alarm) * 21) > 0;
        if (squash !== null) {
          const d = k - squash;
          panes.forEach((m) => {
            m.visible = d < 0;
          });
          const s = d <= 0 ? 0 : 1 - Math.exp(-26 * d) * Math.cos(38 * d);
          car.body.scale.set(1 + 0.13 * s, 1 - 0.46 * s, 1 + 0.05 * s);
          car.wheels.forEach((w, i) => {
            w.rotation.z = (i % 2 ? 1 : -1) * -0.42 * s;
            w.position.y = car.r * (1 - 0.16 * s);
          });
          car.root.position.y = d > 0 && d < 0.3 ? 0.5 * Math.sin((d / 0.3) * Math.PI) * 0.35 : 0;
        }
      });
    }
    for (const o of shot.things || []) {
      const { kind, at = [0, 0, 0], turn = 0, size = 1, fly, stick, spin, slide, enter, began, ...more } = o;
      const { when, ahead } = clockFor(o);
      for (const key of Object.keys(more)) if (/At$/.test(key)) more[key] = when(more[key]);
      const g = stuff.thing(root, kind, { ...more, at, turn: turn * RAD, size });
      const base = new THREE.Vector3(...at);
      const hop = fly && { start: when(fly.at), seconds: fly.in ?? 0.7, height: fly.height ?? 2, to: fly.to };
      const come = enter && arrival(enter, when(enter.at), size);
      if (hop || stick || spin || slide || come || g.userData.live)
        updates.push((now, t) => {
          const k = now + ahead;
          if (slide) g.position.set(base.x + slide[0] * k, base.y + slide[1] * k, base.z + slide[2] * k);
          if (come) {
            const q = come(k);
            g.visible = q.here;
            g.position.y = base.y + q.up;
            g.scale.set(...q.size);
          }
          g.userData.live?.(t, k);
          if (spin) g.rotation.y = turn * RAD + k * spin;
          if (hop) {
            const q = stick ? find(stick.to, now) : null;
            const to = hop.to || [q.at[0], q.at[1] + 0.6, q.at[2]];
            const f = clamp((k - hop.start) / hop.seconds);
            g.position.set(mix(base.x, to[0], f), mix(base.y, to[1], f) + hop.height * 4 * f * (1 - f), mix(base.z, to[2], f));
            g.rotation.set((fly.flip ?? 1) * TAU * f * (f < 1 ? 1 : 0), turn * RAD, 0);
            g.visible = (k >= hop.start || !fly.hidden) && (k < hop.start + hop.seconds || !fly.gone);
          }
          if (stick) {
            const actor = actors.get(stick.to);
            const land = hop ? hop.start + hop.seconds : 0;
            if (k >= land || !hop) {
              const bone = rig(actor).J[stick.bone || 'head'];
              const fit = (stick.fit && actor.person?.S.head) || 1; // a hat is as large as the head it is on
              const d = k - land;
              const wob = 0.16 * Math.exp(-d * 7) * Math.sin(d * 34);
              g.matrix
                .compose(
                  new THREE.Vector3(...(stick.at || [0, 0.9, 0])).multiplyScalar(fit),
                  new THREE.Quaternion().setFromEuler(new THREE.Euler(...(stick.tip || [0, 0, 0]).map((v, i) => v + (i === 2 ? wob : 0)))),
                  new THREE.Vector3().setScalar(size * fit),
                )
                .premultiply(bone.matrixWorld);
              g.matrixAutoUpdate = false;
              g.matrixWorldNeedsUpdate = true;
            } else g.matrixAutoUpdate = true;
          }
        });
    }
    // Extra lamps of this shot only: { at, tint, power, reach, from: when it goes on, rest: what is left of it a moment later, like a fire }.
    for (const l of shot.lights || []) {
      const lamp = new THREE.PointLight(l.tint || '#ffd9a0', l.power ?? 30, l.reach ?? 30, l.fade ?? 1.8);
      lamp.position.set(...l.at);
      root.add(lamp);
      if (l.from !== undefined) {
        const clock = clockFor(l);
        const from = clock.when(l.from) - clock.ahead;
        const { power = 30, rest = power } = l;
        updates.push((k) => {
          lamp.intensity = k < from ? 0 : rest + (power - rest) * Math.exp((from - k) * 2.4);
        });
      }
    }
    const film1 = (camera1) =>
      cameraMan(camera1, { when, seconds: long, find, seed: index * 3.3 + 1, before: old && { man: old.view, long: old.long } });
    view = film1(shot.camera);
    // A soft lamp that travels with the camera, so faces stay easy to read after dark: { power, tint, side, up }.
    if (shot.fill) {
      const { power = 2, tint = '#ffe4c4', side = -40, up = 30 } = shot.fill;
      const lamp = new THREE.PointLight(tint, 1, 0, 2);
      root.add(lamp);
      updates.push((k) => {
        const now1 = view.frame(k);
        const far = clamp(now1.dist * 0.75, 3.4, 11);
        const [az, el] = [now1.az + side * RAD, Math.max(0.15, now1.el + up * RAD)];
        lamp.position.set(
          now1.focus[0] + far * Math.sin(az) * Math.cos(el),
          now1.focus[1] + far * Math.sin(el),
          now1.focus[2] + far * Math.cos(az) * Math.cos(el),
        );
        lamp.intensity = power * far * far;
        lamp.distance = far * 2.6;
      });
    }
    for (const e of shot.effects || []) {
      const { kind, who, began, ...o } = e;
      const { when, ahead, find } = clockFor(e);
      const add = (run) => updates.push(ahead ? (k, t) => run(k + ahead, t) : run);
      const from = when(o.from, 0);
      const facing = (k) => {
        const q = find(who, k);
        return [Math.sin(q.turn), Math.cos(q.turn)];
      };
      if (kind === 'floaters') {
        const actor = actors.get(who);
        add(stuff.floaters(root, { ...o, at: () => actor.person.J[o.near || 'handL'].getWorldPosition(new THREE.Vector3()).toArray() }));
      } else if (kind === 'breath') {
        const times = o.times.map((t) => when(t));
        const [fx, fz] = facing(times[0]);
        add(
          stuff.puffs(root, {
            ...o,
            times,
            dir: [fx, o.up ?? 0.12, fz],
            at: (k) => {
              const m = mouthOf(actors.get(who), k - ahead);
              return [m[0] + fx * 0.2, m[1], m[2] + fz * 0.2];
            },
          }),
        );
      } else if (kind === 'looming') {
        const sun = shot.sky?.sun?.from || MOODS[mood].sun.from;
        add(stuff.looming(root, { ...o, from, sun, at: (k) => find(who, k).at }));
      } else if (kind === 'rain') add(rain(root, { ...o, at: (k) => (o.low === 'air' ? view(k - ahead).eye : view(0).aim) }));
      else if (kind === 'snow') add(snow(root, { ...o, view: (k) => view(k - ahead) }));
      else if (stuff[kind]) add(stuff[kind](root, { ...o, from }));
      else throw new Error(`There is no effect called "${kind}" (shot ${index + 1}).`);
    }
    for (const p of shot.people || []) {
      const clock = clockFor(p);
      const moods = [
        { feel: p.feel, at: -99 },
        ...(p.beats || []).filter((b) => b.feel).map((b) => ({ feel: b.feel, at: clock.when(b.at) })),
      ];
      const actor = actors.get(p.as || p.who);
      moods.forEach(({ feel, at }, i) => {
        if (feel !== 'asleep' || !actor?.person) return;
        const head = new THREE.Vector3();
        const run = stuff.snores(root, {
          from: at,
          until: moods[i + 1]?.at,
          clock: clock.from,
          side: p.snores,
          at: () => actor.person.J.head.localToWorld(head.set(0, 0.66 * actor.person.S.head, 0)).toArray(),
          eye: (k) => view(k - clock.ahead).eye,
        });
        updates.push((k) => run(k + clock.ahead));
      });
    }
    const near = shot.near || view(long / 2).aim;
    const town = shot.place ? roomOf(shot.place, mood) : townOf(mood, near);
    const set = {
      shot,
      index,
      mood,
      long,
      when,
      root,
      actors,
      cars,
      updates,
      town,
      sky: shot.sky,
      wet: (shot.effects || []).some((e) => e.kind === 'rain'),
    };
    const settle = (man) => {
      view = man;
      set.view = man;
      set.mid = man(long / 2);
      set.reach = shot.reach ?? clamp(Math.max(man(0).size, man(long).size, set.mid.size) * 3.2 + 5, 9, 95);
    };
    settle(view);
    if ((plan.scout || shot.scout || shot.camera?.or) && shot.scout !== false && shot.camera) settle(scoutOut(set, film1, settle));
    root.visible = false;
    return set;
  }
  // Looks for a free view for every step of the camera, one after the other.
  function scoutOut(set, film1, settle) {
    const { shot, long, when } = set;
    let best = { ...shot.camera, or: undefined };
    const thens = [best.then || []].flat().map((s) => ({ ...s }));
    if (best.then) best.then = thens;
    let man = film1(best);
    set.scouted = [];
    settle(man);
    expose(set);
    const { or } = shot.camera;
    const steps = [{ start: 0, own: best }, ...thens.map((own) => ({ start: when(own.at, 0) + (own.in ?? 0.2), own }))];
    steps.forEach((s, i) => {
      s.end = i + 1 < steps.length ? Math.max(s.start, when(steps[i + 1].own.at, 0)) : long;
    });
    const look = (next, times, stars, points) => {
      settle(next);
      let bad = 0;
      for (const k of times) {
        for (const a of set.actors.values()) a.show(k, null);
        for (const u of set.updates) u(k, shot.from + k);
        const v = next(k);
        set.town.update(shot.from + k, { near: set.mid.aim, eye: v.eye });
        const there = stars.filter((star) => star.root.visible); // whoever turns up later cannot be seen yet
        bad += scout.rate(v, there, points) / times.length;
      }
      return bad;
    };
    scout.clear(() => {
      let full = {};
      steps.forEach((s, i) => {
        full = {
          ...full,
          ...(i ? { eye: undefined, eyeTo: undefined, aimTo: undefined, tall: undefined, see: undefined, back: undefined } : null),
          ...s.own,
        };
        const kept = shot.continues && set.index && !i && (thens.length || (best.on === undefined && !best.eye));
        if (kept || s.end - s.start < 0.05 || s.own.fixed) return;
        const see = full.see && [full.see].flat(full.see.every?.((v) => typeof v === 'number') ? 0 : 1);
        const points = (see || []).filter((q) => Array.isArray(q));
        const ids = [see || (full.eye ? (full.focus ?? full.aimAt ?? []) : (full.on ?? []))]
          .flat()
          .filter((id) => typeof id === 'string' && set.actors.has(id))
          .slice(0, 2);
        if (see) full.back = full.back ?? true;
        const stars = ids.map((id) => {
          const a = set.actors.get(id);
          const star = { root: rig(a).root, back: full.back };
          return a.person
            ? { ...star, meshes: [a.person.mask], head: a.person.headTop }
            : { ...star, meshes: a.animal.J.head.children.filter((m) => m.isMesh), head: a.animal.J.head, beast: !a.animal.make.whole };
        });
        const times = s.end - s.start < 0.5 ? [mix(s.start, s.end, 0.6)] : [0.12, 0.5, 0.88].map((f) => mix(s.start, s.end, f));
        const first = look(man, times, stars, points);
        let [lowest, chosen, tries] = [first, null, 0];
        if (first <= scout.GOOD) return;
        const apply = (other) => {
          if (!i) return { ...best, ...other, or: undefined };
          const then = thens.map((t, n) => (n === i - 1 ? { ...t, ...other, or: undefined } : t));
          return { ...best, then };
        };
        const walk = (list, enough) => {
          for (const other of list) {
            if (lowest <= enough) return;
            tries += 1;
            const next = film1(apply(other));
            const bad = look(next, times, stars, points) + 0.006 * tries;
            if (bad < lowest - 0.03) {
              lowest = bad;
              chosen = other;
            }
          }
        };
        walk((i ? s.own.or : or) || [], scout.GOOD);
        if (plan.scout || shot.scout) {
          walk(scout.around(full), scout.GOOD);
          walk(scout.beyond(full), scout.POOR);
        }
        if (chosen) {
          if (i) Object.assign(thens[i - 1], chosen, { or: undefined });
          else best = { ...apply(chosen), then: best.then };
          Object.assign(full, chosen);
          man = film1(best);
        }
        // Extras who still stand in front of the face are sent home, unless another shot of the same take shows them too.
        let away = [];
        if (lowest > scout.POOR && ids.length && !shot.continues && !shots[set.index + 1]?.continues) {
          const send = (home) => {
            for (const a of away) {
              a.away = home;
              rig(a).root.visible = !home;
            }
          };
          away = between(set, set.actors.get(ids[0]), man, times);
          send(true);
          const bad = away.length ? look(man, times, stars, points) : 1;
          if (bad < lowest - 0.05) lowest = bad;
          else {
            send(false);
            away = [];
          }
        }
        set.scouted.push({ step: i, before: first, after: lowest, tries, chosen, away: away.map((a) => a.id) });
      });
    });
    set.root.visible = false;
    set.town.root.visible = false;
    now = null;
    return man;
  }
  // The extras who stand between the camera and somebody, seen from above.
  const between = (set, star, man, times) =>
    [...set.actors.values()].filter(
      (a) =>
        a.spec.extra &&
        !a.away &&
        times.some((k) => {
          const [from, to, at] = [man(k).eye, star.spot(k).at, a.spot(k).at];
          const [x, z] = [to[0] - from[0], to[2] - from[2]];
          const [px, pz] = [at[0] - from[0], at[2] - from[2]];
          const along = (px * x + pz * z) / (x * x + z * z);
          return along > 0 && along < 0.97 && Math.hypot(px - x * along, pz - z * along) < 1.4;
        }),
    );
  const mouthOf = (actor, k) => {
    if (actor.animal) return actor.spot(k).at;
    actor.show(k, null);
    const v = new THREE.Vector3(0, 0.36, 0.72).multiplyScalar(actor.person.S.head);
    return actor.person.J.head.localToWorld(v).toArray();
  };
  const setOf = (i) => {
    if (!sets.has(i)) sets.set(i, setUp(shots[i], i));
    return sets.get(i);
  };
  // Photos are really taken: { kind: 'photo', of: 'mop', taken: 0.6 } is the shot called "mop" as it was a bit after its middle.
  // The first time somebody holds one up, that moment is drawn once more and put on the paper.
  function develop(set) {
    const photos = [];
    const look = (g) => g.traverse((m) => m.userData.photo && photos.push(m.userData.photo));
    look(set.root);
    for (const a of set.actors.values()) a.things.forEach(look);
    for (const photo of photos) {
      if (photo.done) continue;
      photo.done = true;
      const i = typeof photo.of === 'number' ? photo.of - 1 : shots.findIndex((s) => s.name === photo.of);
      if (!shots[i]) throw new Error(`There is no shot called "${photo.of}" for the photo in shot ${set.index + 1}.`);
      const { from, to } = shots[i];
      picture(enter(i), mix(from, to, photo.taken), { passes: 6 });
      photo.show(paper);
    }
  }
  // Shows the people, things and houses of one shot and hides everything else.
  function expose(set) {
    if (now) {
      now.root.visible = false;
      now.town.root.visible = false;
    }
    for (const p of people.values()) {
      p.root.visible = false;
      if (p.face)
        p.held.forEach((h) => {
          h.thing.visible = false;
        });
      else
        p.bag?.forEach((g) => {
          g.visible = false;
        });
    }
    set.root.visible = true;
    set.town.root.visible = true;
    for (const a of set.actors.values()) {
      rig(a).root.visible = !a.away;
      a.things.forEach((g) => {
        g.visible = true;
      });
    }
  }
  function enter(i) {
    if (now?.index === i) return now;
    const set = setOf(i);
    develop(set);
    expose(set);
    const key = `${set.mood}|${JSON.stringify(set.sky || '')}`;
    for (const l of lit.values()) l.show(false);
    if (!lit.has(key)) lit.set(key, film.lightUp(scene, set.mood, { reach: set.reach, target: set.mid.aim, change: set.sky }));
    set.lights = lit.get(key);
    set.lights.show(true);
    set.town.light(set.shot.lamps ?? set.lights.mood.lamps);
    wetness(set.wet);
    now = set;
    return set;
  }
  const shotAt = (t) => {
    let i = shots.findIndex((s) => t < s.to - 1e-6);
    if (i < 0) i = shots.length - 1;
    return i;
  };
  let view = null;
  // Faces are drawn once for every picture, everything else once for every pass.
  function act(set, t, faces = false) {
    const k = t - set.shot.from;
    for (const a of set.actors.values()) a.show(k, faces ? k : null);
    for (const u of set.updates) u(k, t);
    view = set.view(k);
    set.town.update(t, { near: set.mid.aim, eye: view.eye });
    pointCamera(camera, view);
    set.lights?.frame(set.shot.reach ? set.mid.aim : view.aim, set.reach);
  }

  // One drawing of a shot at time t, on the hidden paper.
  function picture(set, t, { passes = 12, shutter = 0.5 } = {}) {
    const k = t - set.shot.from;
    act(set, t, true);
    const g = set.shot.grade || {};
    const flash = (set.shot.flashes || []).reduce((n, [at, power = 0.6]) => {
      const d = k - set.when(at);
      return d >= 0 && d < 0.3 ? Math.max(n, power * Math.exp(-d * 22)) : n;
    }, 0);
    // The lights are out until somebody finds the switch: { until: 'on', how: 0.8 }. from: the other way round.
    const { dark } = set.shot;
    const out = dark
      ? (dark.until !== undefined ? 1 - smooth((k - set.when(dark.until)) / 0.1) : smooth((k - set.when(dark.from, 0)) / 0.1)) *
        (dark.how ?? 0.8)
      : 0;
    film.draw(t, {
      scene,
      camera,
      update: (time) => act(set, time),
      lights: set.lights,
      passes,
      shutter: passes > 1 ? shutter / fps : 0,
      aperture: passes > 1 ? view.soft : 0,
      focus: () => view.focus,
      grade: { ...g, flash, ...(dark && { fade: Math.max(g.fade || 0, out) }) },
    });
  }

  const episode = {
    // What the scout did: which views were in somebody's way, and how good the new ones are (0 is perfect, 1 is useless).
    scouted() {
      return shots.map((_, i) => ({ shot: i + 1, steps: sets.get(i)?.scouted || [] })).filter((s) => s.steps.length);
    },
    plan,
    fps,
    seconds,
    frames: Math.round(seconds * fps),
    groups,
    film,
    scene,
    camera,
    shots,
    setOf,
    shotAt,
    size: [width, height],
    // Where the captions of a shot go: the first height where they cover no face.
    captionAt(i) {
      const set = setOf(i);
      if (set.captionY !== undefined) return set.captionY;
      if (set.shot.captionAt !== undefined) {
        set.captionY = set.shot.captionAt;
        return set.captionY;
      }
      const faces = [];
      for (const f of [0.1, 0.5, 0.9]) faces.push(...episode.facesAt(set.shot.from + f * set.long));
      for (const { y = 0.27 } of set.shot.stamps || []) faces.push({ left: 0.2, right: 0.8, top: y - 0.07, bottom: y + 0.07, weight: 2 });
      set.captionY = placeCaption(faces);
      return set.captionY;
    },
    // The boxes of all faces that can be seen at time t, in parts of the picture. Extras count for less.
    facesAt(t) {
      const i = shotAt(t);
      const set = setOf(i);
      const k = t - set.shot.from;
      const cam = pointCamera(camera, set.view(k));
      cam.aspect = width / height;
      cam.updateProjectionMatrix();
      const out = [];
      for (const a of set.actors.values()) {
        if (a.away) continue;
        if (a.person) a.show(k, null);
        const [lift, half] = a.person ? [] : a.animal.make.head.map((v) => v * a.animal.size);
        const s = a.person ? ((0.46 * a.person.S.head) / 0.64) * (a.person.look.size ?? 1) : half;
        const at = a.person
          ? a.person.J.head.localToWorld(new THREE.Vector3(0, 0.66 * a.person.S.head, 0))
          : new THREE.Vector3(...a.spot(k).at).add(new THREE.Vector3(0, lift, 0));
        const depth = -at.clone().applyMatrix4(cam.matrixWorldInverse).z;
        if (depth < 0.5) continue;
        const p = at.clone().project(cam);
        const h = s / (depth * Math.tan((cam.fov * RAD) / 2)) / 2;
        const w = (h * height) / width;
        const box = {
          id: a.id,
          left: p.x / 2 + 0.5 - w,
          right: p.x / 2 + 0.5 + w,
          top: 0.5 - p.y / 2 - h,
          bottom: 0.5 - p.y / 2 + h,
          depth,
          weight: a.spec.extra ? 0.25 : 1,
        };
        if (box.right > 0 && box.left < 1 && box.bottom > 0 && box.top < 1 && box.bottom - box.top > 0.018) out.push(box);
      }
      return out;
    },
    // Draw one picture. passes: how many drawings are averaged (more is smoother). shutter: how long a frame is lit, for motion blur.
    draw(frame, { passes = 12, shutter = 0.5, captions = true } = {}) {
      const t = Math.min(seconds - 1e-4, frame / fps);
      const set = enter(shotAt(t));
      const { from, still, stamps = [] } = set.shot;
      const k = t - from;
      const size = { W: width, H: height };
      const y = captions && words.length ? episode.captionAt(set.index) : 0;
      // From here on nothing moves any more, because the picture has become a photo.
      const stop = still ? set.when(still.at) : Infinity;
      picture(set, from + Math.min(k, stop), { passes, shutter });
      if (k < stop) screen.drawImage(paper, 0, 0);
      else drawPrint(screen, paper, still, k - stop, size);
      for (const s of stamps) if (k < set.when(s.until, 999)) drawStamp(screen, s, k - set.when(s.at, 0), size);
      if (captions) drawCaption(screen, groups, t, { ...size, y });
      return { t, shot: set.index };
    },
    close() {
      scout.close();
      film.close();
    },
  };
  return episode;
}
// Wet streets shine: the same surfaces, darker and smoother.
function wetness(on) {
  rain.wet(on);
}
