// The flat pictures with joints in a scene. How such a picture is cut into its parts is in joints.js, and how these move is in puppet.js. Here all of it is
// told in the metres of the scene: which way it goes, from where it is seen, and what its hands reach for. The movements are the ones of a 3D figure,
// see figures.js: steps by the metre, so that a foot stays where it touches the ground, and an arm that takes what the viewer gives it.
import * as THREE from 'three';
import { standing } from './figures.js';
import { flippedAt, hangingAt, isAside, shortest, turnsOver, twinOf } from './joints.js';
import { clamp, facingAt, RAD } from './moves.js';
import { makePuppet } from './puppet.js';
import { gripOf, takesAt } from './you.js';

// Between the world and the plane on which a card stands: [across, up, near], from the point where it touches the ground, in heights of the picture.
// Across is to the right of the picture as it was drawn, and near is towards the viewer. card: its numbers for the shader, see engine.js, which says there
// how a card is laid into the world. This is the same, and the way back. above: metres from the ground. unit: metres for one height of the picture.
export function planeOf(card, above, unit) {
  const [spot, hold, tip] = [card.spot.value, card.hold.value, card.tip.value];
  const back = tip.clone().invert();
  const [c, s] = [Math.cos(card.yaw.value), Math.sin(card.yaw.value)];
  const [lc, ls] = [Math.cos(card.lean.value), Math.sin(card.lean.value)];
  const wide = unit * (Math.abs(card.flip.value) < 0.05 ? 0.05 * (Math.sign(card.flip.value) || 1) : card.flip.value);
  const p = new THREE.Vector3();
  return {
    to(x, y, z) {
      p.set(x, y, z).sub(hold).applyMatrix3(back);
      const [side, up, near] = [hold.x + c * p.x - s * p.z - spot.x, hold.y + p.y - above, hold.z + s * p.x + c * p.z - spot.z];
      return [(lc * side + ls * up) / wide, (lc * up - ls * side) / unit, near / unit];
    },
    from(across, up, near) {
      const [x, y] = [across * wide, up * unit];
      const [side, high] = [lc * x - ls * y, ls * x + lc * y + above];
      const [dx, dz] = [spot.x + side - hold.x, spot.z + near * unit - hold.z];
      return p.set(c * dx + s * dz, high - hold.y, c * dz - s * dx).applyMatrix3(tip).add(hold).clone();
    },
  };
}

export function jointedIn({ renderer, height }) {
  const all = new Map(); // thing id -> { puppet, cut, seed, … }
  let high = height;
  const nobody = new THREE.Object3D(); // where a 3D figure would stand

  // cut: from cutUp in puppet.js, the same for everybody who has this picture.
  async function bring(thing, { cut, texture, points }) {
    const had = all.get(thing.id);
    if (had?.cut === cut) return;
    const puppet = await makePuppet(cut, { renderer, map: texture, points, high });
    had?.puppet.dispose();
    all.set(thing.id, { puppet, cut, seed: 1 + all.size * 7.3, hands: {} });
  }
  function keepOnly(ids) { for (const [id, x] of all) if (!ids.has(id)) { x.puppet.dispose(); all.delete(id); } }
  // What it does when nobody has said anything: it stands there as it was drawn, and walks when it goes somewhere.
  function ownOf(x, thing) {
    if (x.thing === thing) return x;
    const { measures: { grounded }, skin: { turn } } = x.puppet;
    return Object.assign(x, { thing, own: { ...thing, acts: { ...(grounded && !thing.glides && { walk: 'Walks' }), ...thing.acts } }, over: turnsOver(thing, turn) });
  }
  function flip(thing, t) { return flippedAt(ownOf(all.get(thing.id), thing).over, t); }
  // Which way it goes, seen in its picture: 0 to the viewer, 90 to its right side as it was drawn. Standing it looks the way it was drawn. From the side
  // the legs always swing in the picture.
  function wayOf({ puppet: { skin: { turn } } }, thing, t, card) {
    if (isAside(turn)) return turn;
    const side = Math.sign(card.flip.value) || 1;
    const yaw = card.yaw.value / RAD;
    const facing = facingAt({ keys: thing.keys, way: thing.way, acts: { turns: true }, look: { facing: yaw + side * turn } }, t);
    const off = shortest((side * (facing - yaw) - turn) * RAD) / RAD;
    return turn + (turn ? clamp(off, -70, 70) : off);
  }
  // Puts somebody into the pose of this moment. card: the numbers of its card, with how that is turned. unit: metres for one height of the picture.
  function stand(thing, where, t, plan, eyes, card, unit) {
    const x = ownOf(all.get(thing.id), thing);
    const { puppet, own, seed } = x;
    const plane = planeOf(card, where.above, unit);
    const eye = plane.to(eyes.x, plan.view.eye + eyes.y, -eyes.z);
    const way = wayOf(x, thing, t, card);
    puppet.turnTo(way);
    const { size } = puppet.figure;
    // What it has it carries with its arm beside its body, as long as that arm is, and never so low that the thing would touch the ground.
    const carry = (hand, id) => {
      const limb = puppet.armOf(hand);
      if (!limb) return null;
      const what = plan.things.find((other) => other.id === id);
      const [across, up] = hangingAt(puppet.skin.limbs[limb] ?? puppet.skin.limbs[twinOf(limb)], puppet.skin, puppet.foot);
      return puppet.toFigure([across, Math.max(up, what ? gripOf(what, plan.assets[what.asset], what.tall).above / unit : 0), 0]);
    };
    const figure = { object: nobody, size, info: puppet.info, toward: null, here: (...p) => puppet.toFigure(plane.to(...p)), carry, set: (at, state) => puppet.set(at, state, { way, eye, acts: own.acts }) };
    standing(figure, own, { ...where, tall: size.y * unit }, t, plan, eyes, { alive: puppet.alive, seed });
    // What it has in its hand is right in front of the picture, and before that as far in front as the hand of the viewer who gives it.
    const hands = Object.entries(takesAt(plan, thing.id, t)).map(([hand, { much, to, has, thing: what }]) => [hand, { what, has, near: (much > 0 ? much * plane.to(...to)[2] : 0) + (puppet.before(hand) ? 0.012 : -0.02) / unit }]);
    Object.assign(x, { plane, eye, hands: Object.fromEntries(hands) });
  }
  // Where the palm of its hand is in the scene: on the line from the eyes of the viewer through the hand in the picture.
  function palm(id, hand) {
    const x = all.get(id);
    const at = x?.plane && x.puppet.hand(hand);
    if (!at) return null;
    const near = x.hands[hand]?.near ?? 0;
    const k = 1 - near / Math.max(0.1, x.eye[2]);
    return x.plane.from(x.eye[0] + (at[0] - x.eye[0]) * k, x.eye[1] + (at[1] - x.eye[1]) * k, near);
  }
  return {
    bring, keepOnly, stand, palm, flip,
    of: (id) => all.get(id)?.puppet ?? null,
    // Whose hand closes around something: { hand, has, what }, as soon as the arm goes down with it.
    holds(id) { const x = all.get(id); return Object.entries(x?.hands ?? {}).filter(([hand, { has }]) => has > 0 && x.puppet.before(hand)).map(([hand, h]) => ({ hand, ...h }))[0] ?? null; },
    fit(points) { high = points; for (const { puppet } of all.values()) puppet.fit(points); },
    close() { keepOnly(new Set()); },
  };
}
