// Movements for a figure with a skeleton that has none of its own: it stands with its arms down, walks, waves, reaches out, sits and kneels. They are
// worked out from the length of its arms and legs, so they fit a giant as well as a dwarf, and nothing has to be downloaded. A foot that stands on the
// ground stays exactly there while the body goes on.
import * as THREE from 'three';
import { STEPS } from './file3d.js';

const { seconds: STRIDE, far: STEP, down: STANCE } = STEPS;
const BEHIND = 0.05; // a foot goes a little further back than to the front

const RAD = Math.PI / 180;
const TURN = Math.PI * 2;
const SIDES = ['left', 'right'];
const OUT = { left: 1, right: -1 }; // its left is +x
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tilt = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * RAD, y * RAD, z * RAD, 'YXZ'));
const smooth = (x) => { const c = Math.min(1, Math.max(0, x)); return c * c * c * (c * (c * 6 - 15) + 10); };
const lerp = (a, b, x) => a + (b - a) * x;
// A closed curve through [when, value], with when from 0 to 1.
function curve(points, x) {
  const n = points.length;
  let i = points.findLastIndex(([at]) => at <= x);
  if (i < 0) i = n - 1;
  const point = (k) => { const m = ((k % n) + n) % n; return [points[m][0] + Math.floor(k / n), points[m][1]]; };
  const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map(point);
  const at = x < b[0] ? x + 1 : x;
  const u = (at - b[0]) / (c[0] - b[0]);
  const [m0, m1] = [((c[1] - a[1]) / (c[0] - a[0])) * (c[0] - b[0]), ((d[1] - b[1]) / (d[0] - b[0])) * (c[0] - b[0])];
  return (2 * u ** 3 - 3 * u ** 2 + 1) * b[1] + (u ** 3 - 2 * u ** 2 + u) * m0 + (-2 * u ** 3 + 3 * u ** 2) * c[1] + (u ** 3 - u ** 2) * m1;
}
// The foot while it walks: toes up when the heel comes down, flat, then the heel goes up and it pushes off. In degrees, toes up is more than 0.
const FOOT = [[0, 16], [0.09, 1], [0.34, -1], [0.5, -16], [0.62, -40], [0.74, -36], [0.88, 2], [0.95, 14]];

// body: the parts of the figure (see figure3d.js), in the pose of the file. Everything is said as seen from the figure: x to its left, y up, z ahead.
export function movesFor({ body, hands: palms, close, wide, placeOf, spinOf, spin, still, stand }) {
  const home = stand.position.clone();
  const all = [body.hips, ...body.chest, body.neck, body.head, ...SIDES.flatMap((s) => ['upper', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe'].map((part) => body[s][part])), ...SIDES.flatMap((s) => palms[s]?.bones ?? [])].filter(Boolean);
  const usual = all.map((n) => [n, n.quaternion.clone()]);
  const top = new Set(all.filter((n) => { for (let p = n; p; p = p.parent) if (body.chest.includes(p)) return true; return false; }));
  const limb = (from, to, otherwise) => { const way = to ? placeOf(to).sub(placeOf(from)) : otherwise.clone(); return { node: from, long: way.length(), way: way.normalize() }; };
  const limbs = Object.fromEntries(SIDES.map((s) => {
    const { upper, fore, hand, thigh, shin, foot, toe } = body[s];
    const arm = placeOf(fore).sub(placeOf(upper));
    const ankle = placeOf(foot);
    const long = toe ? placeOf(toe).sub(ankle).setY(0).length() : 0;
    return [s, { upper: limb(upper, fore), fore: limb(fore, hand, arm), thigh: limb(thigh, shin), shin: limb(shin, foot), foot, toe, ankle, ball: long }];
  }));
  const legOf = (s) => limbs[s].thigh.long + limbs[s].shin.long;
  const armOf = (s) => limbs[s].upper.long + limbs[s].fore.long;
  const leg = (legOf('left') + legOf('right')) / 2;
  for (const s of SIDES) limbs[s].ball = Math.min(Math.max(limbs[s].ball, 0.1 * leg), 0.35 * leg);
  const upright = (placeOf(body.left.thigh).y + placeOf(body.right.thigh).y) / 2;

  // How far an arm has to hang away from the body so that it isn't inside of it, as an angle, and how far to the side a waving hand is beside the head.
  const arm = (armOf('left') + armOf('right')) / 2;
  const [shoulder, aside] = [(placeOf(body.left.upper).y + placeOf(body.right.upper).y) / 2, (placeOf(body.left.upper).x - placeOf(body.right.upper).x) / 2];
  let away = 0;
  for (let down = 0.55; down <= 1.1; down += 0.1) away = Math.max(away, Math.atan2(wide(shoulder - (down + 0.05) * arm, shoulder - (down - 0.05) * arm) + 0.09 * arm - aside, down * arm));
  away = Math.min(away, 0.95);
  const beside = Math.min(0.78, Math.max(0.42, (wide(shoulder + 0.35 * arm, shoulder + arm) + 0.12 * arm - aside) / arm + 0.15));

  // Points a limb somewhere, from the way it lies now.
  const wayOf = ({ node, way }) => way.clone().applyQuaternion(spinOf(node).multiply(still.get(node).spin.clone().invert()));
  const aim = (one, to) => spin(one.node, new THREE.Quaternion().setFromUnitVectors(wayOf(one), to.clone().normalize()));
  // Turns a part to exactly q, counted from how it is in the file.
  const keep = (node, q) => spin(node, q.clone().multiply(still.get(node).spin).multiply(spinOf(node).invert()));
  // Two bones reach for a point, and what is between them bends towards pole.
  function reach(first, second, to, pole) {
    const from = placeOf(first.node);
    const way = to.clone().sub(from);
    const far = Math.min(Math.max(way.length(), Math.abs(first.long - second.long) * 1.02 + 1e-6), (first.long + second.long) * 0.9995);
    way.normalize();
    const along = (far ** 2 + first.long ** 2 - second.long ** 2) / (2 * far);
    const aside = pole.clone().addScaledVector(way, -pole.dot(way)).normalize().multiplyScalar(Math.sqrt(Math.max(0, first.long ** 2 - along ** 2)));
    const bend = from.clone().addScaledVector(way, along).add(aside);
    aim(first, bend.clone().sub(from));
    aim(second, from.clone().addScaledVector(way, far).sub(bend));
  }

  // One pose. hip: { x, y, z } of the middle between the hips, y from the ground up. hips, chest, head: how they are turned. feet: { x, y, z, pitch } of
  // the ankle. hands: { to, pole, palm, grip }, to in lengths of its arm from the shoulder, palm: how far the forearm is turned around itself, grip: 0 for
  // open fingers up to 1 for a fist.
  function take({ hip, hips = tilt(), chest = tilt(), head = tilt(), feet, hands }) {
    spin(body.hips ?? stand, hips);
    const now = placeOf(body.left.thigh).add(placeOf(body.right.thigh)).multiplyScalar(0.5);
    stand.position.add(V(hip.x, hip.y, hip.z).sub(now));
    if (body.chest.length) {
      const part = new THREE.Quaternion().slerp(chest.clone().multiply(hips.clone().invert()), 1 / body.chest.length);
      for (const node of body.chest) spin(node, part);
    }
    if (body.head) {
      if (body.neck) keep(body.neck, new THREE.Quaternion().slerpQuaternions(chest, head, 0.5));
      keep(body.head, head);
    }
    for (const s of SIDES) {
      const [one, foot, hand] = [limbs[s], feet[s], hands[s]];
      reach(one.thigh, one.shin, V(foot.x, foot.y, foot.z), V(OUT[s] * 0.12, 0, 1));
      keep(one.foot, tilt(-foot.pitch));
      if (one.toe) keep(one.toe, tilt(-(foot.toes ?? foot.pitch)));
      const long = armOf(s);
      reach(one.upper, one.fore, placeOf(one.upper.node).addScaledVector(hand.to, long), hand.pole);
      // Half of it in the forearm and half of it in the wrist, or the sleeve would look wrung out.
      const around = wayOf(one.fore);
      if (hand.palm) for (const node of body[s].hand ? [one.fore.node, body[s].hand] : [one.fore.node]) spin(node, new THREE.Quaternion().setFromAxisAngle(around, (hand.palm * RAD) / (body[s].hand ? 2 : 1)));
      close(s, hand.grip ?? 0.2);
    }
  }

  const ground = (s) => limbs[s].ankle.y;
  const flat = (s) => ({ x: limbs[s].ankle.x, y: ground(s), z: 0, pitch: 0 });
  const out = Math.max(0.153, away);
  const hanging = (s, more = 0) => ({ to: V(OUT[s] * 0.984 * Math.sin(out), -0.984 * Math.cos(out), 0.08 + more), pole: V(OUT[s] * 0.35, 0, -1) });
  const mix = (a, b, x) => ({ to: a.to.clone().lerp(b.to, x), pole: a.pole.clone().lerp(b.pole, x), palm: lerp(a.palm ?? 0, b.palm ?? 0, x), grip: lerp(a.grip ?? 0.2, b.grip ?? 0.2, x) });
  const mixFeet = (a, b, x, up = 0) => Object.fromEntries(SIDES.map((s) => [s, { x: lerp(a[s].x, b[s].x, x), y: lerp(a[s].y, b[s].y, x) + (s === 'left' ? up : 0), z: lerp(a[s].z, b[s].z, x), pitch: lerp(a[s].pitch, b[s].pitch, x), toes: lerp(a[s].toes ?? 0, b[s].toes ?? 0, x) }]));
  const both = (make) => ({ left: make('left'), right: make('right') });
  const straight = Math.min(upright, leg * 0.9965 + (ground('left') + ground('right')) / 2);
  const breath = (t) => Math.sin((t / 4) * TURN);
  const sway = (t) => Math.sin((t / 12) * TURN) * 0.6 + Math.sin((t / 6) * TURN + 1) * 0.4;

  // Standing: he breathes, and his weight goes slowly from one leg to the other.
  const standing = (t) => ({
    hip: { x: sway(t) * 0.014 * leg, y: straight, z: 0 }, hips: tilt(0, 0, -sway(t) * 0.8), chest: tilt(0.8 - breath(t) * 0.7, sway(t + 2) * 1.2, sway(t) * 0.9), head: tilt(breath(t + 0.6) * 0.5, sway(t + 1) * 1.6, 0),
    feet: both(flat), hands: both((s) => hanging(s, breath(t) * 0.004)),
  });

  function walking(t) {
    const p = (((t / STRIDE) % 1) + 1) % 1;
    const feet = both((s) => {
      const one = limbs[s];
      const at = (p + (s === 'left' ? 0 : 0.5)) % 1;
      const pitch = curve(FOOT, at);
      let [z, up] = [0, 0];
      if (at < STANCE) z = STEP * (1 - (2 * at) / STANCE) - BEHIND;
      else {
        // It leaves the ground and comes down again as fast as the ground goes by, so nothing jerks.
        const u = (at - STANCE) / (1 - STANCE);
        const slope = (-2 * STEP * (1 - STANCE)) / STANCE;
        z = (2 * u ** 3 - 3 * u ** 2 + 1) * -STEP + (u ** 3 - 2 * u ** 2 + u) * slope + (-2 * u ** 3 + 3 * u ** 2) * STEP + (u ** 3 - u ** 2) * slope - BEHIND;
        up = 0.055 * Math.sin(Math.PI * u) ** 1.4;
      }
      // It rolls over its heel first and over the ball at the end. Exactly that point stays on the ground.
      const pivot = pitch < 0 ? V(0, -one.ankle.y, one.ball) : V(0, -one.ankle.y, -0.3 * one.ball);
      const rolled = pivot.clone().sub(pivot.clone().applyQuaternion(tilt(-pitch)));
      return { x: one.ankle.x * 0.75, y: one.ankle.y + up * leg + rolled.y, z: z * leg + rolled.z, pitch, toes: pitch < 0 && at < 0.68 ? pitch * 0.25 : pitch * 0.6 };
    });
    const [side, step] = [Math.cos((p - 0.3) * TURN), Math.cos(p * TURN)];
    const hands = both((s) => {
      const one = limbs[s];
      const [now, long] = [s === 'left' ? step : -step, armOf(s)];
      const swing = (2 - 19 * now) * RAD;
      const bend = swing + (15 - 7 * now) * RAD;
      const part = (angle, side) => V(OUT[s] * Math.sin(side), -Math.cos(angle) * Math.cos(side), Math.sin(angle) * Math.cos(side));
      return { to: part(swing, out).multiplyScalar(one.upper.long / long).addScaledVector(part(bend, Math.max(0.03, away)), one.fore.long / long), pole: V(OUT[s] * 0.25, 0, -1) };
    });
    return {
      hip: { x: 0.018 * side * leg, y: leg * (0.975 + 0.017 * Math.cos((p - 0.3) * 2 * TURN)) + (ground('left') + ground('right')) / 2, z: 0 },
      hips: tilt(2, -5 * step, 2.5 * side), chest: tilt(3.5, 6 * step, -1.2 * side), head: tilt(0.8 * Math.cos((p - 0.35) * 2 * TURN), 0.8 * step, 0), feet, hands,
    };
  }

  const once = (t, loop, long) => (loop ? 1 : smooth(t / long));
  function changed(t, share, { hip, chest, head, feet, hands }, up = 0) {
    const from = standing(t);
    return {
      ...from, hip: Object.fromEntries(['x', 'y', 'z'].map((k) => [k, lerp(from.hip[k], hip?.[k] ?? from.hip[k], share)])),
      chest: from.chest.clone().slerp(chest ?? from.chest, share), head: from.head.clone().slerp(head ?? from.head, share),
      feet: feet ? mixFeet(from.feet, feet, share, up * Math.sin(Math.PI * share)) : from.feet, hands: both((s) => (hands?.[s] ? mix(from.hands[s], hands[s], share) : from.hands[s])),
    };
  }
  const seat = () => ({
    hip: { x: 0, y: limbs.left.shin.long + ground('left'), z: 0 },
    feet: both((s) => ({ ...flat(s), z: limbs[s].thigh.long * 0.97 })),
  });
  const HOW = {
    Stands: standing,
    Walks: walking,
    'Waves goodbye': (t, loop) => changed(t, loop ? 1 : Math.min(smooth(t / 0.7), smooth((3.2 - t) / 0.7)), {
      chest: tilt(0, 2, 2), head: tilt(0, 0, 2.5),
      hands: { right: { to: V(-beside + 0.15 * Math.sin((t / 0.8) * TURN), Math.min(0.62, Math.sqrt(Math.max(0.09, 0.8 - (beside + 0.1) ** 2))), 0.28), pole: V(-1, -0.8, 0.05), palm: 80, grip: 0.04 } },
    }),
    'Reaches forward': (t, loop) => changed(t, once(t, loop, 1), { hip: { z: 0.02 * leg }, chest: tilt(9, 7, 0), head: tilt(6, 0, 0), hands: { right: { to: V(0.04, -0.22, 0.87), pole: V(-0.5, -1, -0.1), palm: 75, grip: 0.12 } } }),
    Sits: (t, loop) => changed(t, once(t, loop, 1.4), { ...seat(), chest: tilt(-3 - breath(t) * 0.6, 0, 0), hands: both((s) => ({ to: V(-OUT[s] * 0.02, -0.65, 0.5), pole: V(OUT[s], 0, -0.6), palm: OUT[s] * 75, grip: 0.15 })) }),
    'Sits at a steering wheel': (t, loop) => changed(t, once(t, loop, 1.4), {
      ...seat(), chest: tilt(-6 - breath(t) * 0.5, 0, 0), hands: both((s) => ({ to: V(-OUT[s] * 0.1, -0.26 + 0.03 * OUT[s] * Math.sin((t / 6) * TURN), 0.8), pole: V(OUT[s] * 0.7, -1, 0), palm: -OUT[s] * 50, grip: 0.8 })),
    }),
    'Kneels down': (t, loop) => changed(t, once(t, loop, 1.5), {
      hip: { x: 0, y: limbs.right.thigh.long + 0.06 * leg, z: 0 }, chest: tilt(5, 0, 0), head: tilt(8, 0, 0),
      feet: { left: { ...flat('left'), z: limbs.left.thigh.long * 0.98 }, right: { x: limbs.right.ankle.x, y: 0.1 * leg, z: -limbs.right.shin.long * 0.97, pitch: -80, toes: -5 } },
      hands: { left: { to: V(0.02, -0.62, 0.52), pole: V(1, 0, -0.6), palm: 75, grip: 0.15 }, right: { to: V(-0.1, -0.8, 0.42), pole: V(-0.6, 0, -1) } },
    }, 0.1 * leg),
  };

  // much: how much of it, over the pose that is there. only: 'top' for everything above the hips, 'legs' for the rest.
  function show(name, t, { loop = true, much = 1, only = null } = {}) {
    const [was, stood] = [all.map((n) => n.quaternion.clone()), stand.position.clone()];
    for (const [n, q] of usual) n.quaternion.copy(q);
    stand.position.copy(home);
    take(HOW[name](t, loop));
    const mine = (n) => !only || (only === 'top') === top.has(n);
    if (much < 1 || only) {
      all.forEach((n, i) => { const now = n.quaternion.clone(); n.quaternion.copy(was[i]); if (mine(n)) n.quaternion.slerp(now, much); });
      stand.position.lerpVectors(stood, stand.position.clone(), only === 'top' ? 0 : much);
    }
  }
  return { leg, show };
}
