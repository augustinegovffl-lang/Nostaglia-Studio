// The camera crew. A shot says how close, from which side and what the camera does; this works out where it stands.
// size: vast, wide, full, medium, close, tight, eyes. side: degrees around the person (0 looks them in the face, 90 is their left side,
// 180 is behind them). up: degrees above (+) or below (-) the face. move: still, push, pull, orbit, slide, rise, fall, track.
// then: [{ at, in, size, on, ... }] changes the framing during the shot: a crash zoom, a whip to somebody else, a reveal.
// A shot with "continues" goes on from the last view of the shot before it, without a cut: one long take over two lines.
import * as THREE from 'three';
import { clamp, drift, easeOut, inOut, mix, smooth } from './kit.js';

// How much of the world fits between the top and the bottom, the lens (degrees), where the face sits from the top, and how soft the background is.
export const SIZES = {
  vast: { tall: 58, lens: 40, face: 0.5, soft: 0 }, wide: { tall: 14, lens: 38, face: 0.42, soft: 0.02 }, full: { tall: 6.4, lens: 33, face: 0.3, soft: 0.05 }, medium: { tall: 4.5, lens: 31, face: 0.31, soft: 0.06 },
  close: { tall: 3.1, lens: 27, face: 0.36, soft: 0.06 }, tight: { tall: 2.15, lens: 23, face: 0.4, soft: 0.05 }, eyes: { tall: 1.35, lens: 21, face: 0.4, soft: 0.04 },
};
const RAD = Math.PI / 180; const HANDS = { still: 0, push: 0.16, pull: 0.18, orbit: 16, slide: 0.55, rise: 0.4, fall: 0.4, track: 0.05 };
// Fast, then settled: how a hand slams a zoom. glide: a calm move. cut: at once.
const EASE = { crash: (p) => (p >= 1 ? 1 : 1 - (1 - p) ** 4 * Math.cos(p * 5)), glide: inOut, soft: smooth, out: easeOut, cut: (p) => (p > 0 ? 1 : 0), line: clamp };

// find(id, k): where somebody is at second k of the shot: { at: [x, y, z] of the face, turn, size }.
export function cameraMan(plan = {}, { when = (v, d) => v ?? d, seconds = 2, find, seed = 1, before = null } = {}) {
  const framing = (o, from = 0) => {
    const size = SIZES[o.size] || SIZES.medium; const on = o.on === undefined ? [] : [o.on].flat(); const at0 = when(o.at, 0);
    return (k) => {
      const lens = o.lens ?? size.lens; const half = Math.tan((lens * RAD) / 2); const moment = o.follow || o.move === 'track' ? k : Math.max(0, at0);
      if (o.eye) { // a place given by hand, such as a drone over the roofs
        const p = EASE[o.ease || 'soft'](clamp((k - from) / Math.max(0.01, seconds - from))); const spot = o.aimAt ? find(o.aimAt, k).at : null; const to3 = (a, b) => a.map((v, i) => (b ? mix(v, b[i], p) : v)); const eye = to3(o.eye, o.eyeTo); const aim = spot ? spot.map((v, i) => v + (o.aim?.[i] || 0)) : to3(o.aim, o.aimTo);
        const d = new THREE.Vector3(...eye).sub(new THREE.Vector3(...aim)); const dist = d.length(); return { aim, dist, az: Math.atan2(d.x, d.z), el: Math.asin(clamp(d.y / dist, -1, 1)), lens: o.lensTo ? mix(lens, o.lensTo, p) : lens, soft: o.soft ?? 0, face: aim, focus: o.focus ? find(o.focus, k).at : spot || aim };
      }
      const seen = on.map((id) => (Array.isArray(id) ? { at: id, turn: 0, size: 1 } : find(id, moment))); if (!seen.length) seen.push({ at: [0, 2.5, 0], turn: 0, size: 1 });
      const mid = [0, 1, 2].map((i) => seen.reduce((n, s) => n + s.at[i], 0) / seen.length); const first = seen[0]; let tall = o.tall ?? size.tall * (seen.length > 1 ? 1 : mix(1, first.size, 0.7));
      const base = o.from !== undefined ? o.from * RAD : first.turn + (o.side ?? 24) * RAD; const across = [Math.cos(base), -Math.sin(base)]; // to the right of the picture
      if (seen.length > 1) { const side = seen.map((s) => (s.at[0] - mid[0]) * across[0] + (s.at[2] - mid[2]) * across[1]); const need = (Math.max(...side) - Math.min(...side) + 2.6) * (16 / 9); tall = Math.max(tall, need); }
      const p = clamp((k - from) / Math.max(0.01, seconds - from)); const by = o.by ?? HANDS[o.move] ?? 0; let [zoom, az, el, slide, lift] = [1, base, (o.up ?? 4) * RAD, o.shift?.[0] || 0, o.shift?.[1] || 0];
      if (o.move === 'push' || o.move === 'track') zoom = 1 - by * p; else if (o.move === 'pull') zoom = 1 - by * (1 - p); else if (o.move === 'orbit') az += by * RAD * (p - 0.5); else if (o.move === 'slide') slide += by * (p - 0.5); else if (o.move === 'rise') lift += by * (p - 0.5); else if (o.move === 'fall') lift -= by * (p - 0.5);
      tall *= zoom; const wide = (tall * 9) / 16; const dist = tall / 2 / half; const down = (o.face ?? size.face) - 0.5; // the aim sits below the face when the face is high in the picture
      const aim = [mid[0] + across[0] * slide * wide, mid[1] + down * tall * Math.cos(el) + lift * tall, mid[2] + across[1] * slide * wide];
      return { aim, dist, az, el, lens, soft: o.soft ?? size.soft, face: mid, focus: o.focus ? (Array.isArray(o.focus) ? o.focus : find(o.focus, k).at) : first.at };
    };
  };
  const steps = [{ start: 0, frame: framing(plan) }]; let last = plan; let passed = 0; if (before) { const held = before.man.frame(before.long); passed = before.man.passed + before.long; seed = before.man.seed; const own = steps[0].frame; steps[0].frame = () => held; if (!plan.then && (plan.on !== undefined || plan.eye)) steps.push({ start: 0, seconds: plan.in ?? 0.5, ease: EASE.glide, frame: own }); }
  for (const next of [plan.then || []].flat()) { const start = when(next.at, 0); last = { ...last, eye: undefined, eyeTo: undefined, then: undefined, move: 'still', shift: undefined, tall: undefined, lens: undefined, face: undefined, soft: undefined, focus: undefined, up: last.up, ...next }; steps.push({ start, seconds: next.in ?? 0.2, ease: EASE[next.ease || ((next.in ?? 0.2) < 0.3 ? 'crash' : 'glide')], frame: framing(last, start) }); }
  const shakes = (plan.shake || []).map(([at, power = 0.2]) => [when(at, 0), power]); const hand = plan.hand ?? 0.5;
  const near = (a, b) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)); // the short way round
  const frame = (k) => {
    let now = steps[0].frame(k);
    for (const s of steps.slice(1)) { if (k <= s.start) break; const p = s.ease(clamp((k - s.start) / Math.max(0.001, s.seconds))); const b = s.frame(k); const v3 = (x, y) => x.map((v, i) => mix(v, y[i], p)); now = { aim: v3(now.aim, b.aim), dist: Math.exp(mix(Math.log(now.dist), Math.log(b.dist), p)), az: mix(now.az, near(now.az, b.az), p), el: mix(now.el, b.el, p), lens: mix(now.lens, b.lens, p), soft: mix(now.soft, b.soft, p), face: v3(now.face, b.face), focus: v3(now.focus, b.focus) }; }
    return now;
  };
  const man = (k) => {
    const now = frame(k); const sway = 0.0045 * hand; const az = now.az + sway * drift((k + passed) * 0.7 + seed, 3); const el = now.el + sway * drift((k + passed) * 0.8 + seed, 4); let [dx, dy, roll] = [0, 0, (plan.roll || 0) * RAD];
    for (const [at, power] of shakes) { const d = k - at; if (d < 0 || d > 1) continue; const e = power * Math.exp(-d * 6.5); dx += e * Math.sin(d * 61 + 1) * 0.8; dy += e * Math.cos(d * 53); roll += e * 0.03 * Math.sin(d * 47); }
    const eye = [now.aim[0] + now.dist * Math.sin(az) * Math.cos(el), now.aim[1] + now.dist * Math.sin(el), now.aim[2] + now.dist * Math.cos(az) * Math.cos(el)]; const size = now.dist * Math.tan((now.lens * RAD) / 2); // half the height of the picture
    const [rx, rz] = [Math.cos(az), -Math.sin(az)]; const move = [rx * dx * size * 0.4, dy * size * 0.4, rz * dx * size * 0.4];
    return { eye: eye.map((v, i) => v + move[i]), aim: now.aim.map((v, i) => v + move[i] * 0.4), lens: now.lens, roll, soft: now.soft, focus: Math.max(0.5, Math.hypot(...now.focus.map((v, i) => v - eye[i]))), size };
  };
  return Object.assign(man, { frame, seed, passed });
}
export function pointCamera(camera, view) { camera.fov = view.lens; camera.position.set(...view.eye); camera.up.set(0, 1, 0); camera.lookAt(...view.aim); if (view.roll) camera.rotateZ(view.roll); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); return camera; }

// Is this view too much like the last one? Two shots of the same person need a clearly different size or side.
export function tooAlike(a, b) { const sizes = Object.keys(SIZES); if (!a || !b || a.eye || b.eye || JSON.stringify([a.on].flat()) !== JSON.stringify([b.on].flat())) return false; return Math.abs(sizes.indexOf(a.size) - sizes.indexOf(b.size)) < 2 && Math.abs((a.side ?? 24) - (b.side ?? 24)) < 30 && Math.abs((a.up ?? 4) - (b.up ?? 4)) < 14; }
