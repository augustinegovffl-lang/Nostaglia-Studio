// You in a scene: what the viewer does there, one thing after the other, with a real body. Walk over to something, look down at it, pick it up, carry
// it, hand it over. Only numbers, so the page, the server and the tests mean the same. What it looks like is in body.js.
//
// scene.you: { does: [{ id, what, ... }], wait, stay, start, has, car, until, lands, ground }, and scene.camera.kind 'you'
//   wait, stay: seconds before the first of it, and how many more than the usual 0.6 after the last.  start, has: how the scene before has ended, see endsOf
//   car: { side }, when the viewer sits in their own car in the beginning, at its right or left door. With out they have already left it, and it stands there
//   until: the second of the film at which the scene after it begins, when that one is there already and this one has become longer or shorter since then
//   lands: where the viewer looks when that one begins, and how much their eyes are used to the dark then: { yaw, pitch, used }, when they would look a little
//     elsewhere at the end of this one by themselves. In its last second they get there, see landing() here and meets() in stories.js
//   ground: { from, to }: where the eyes were when they began the way with which this scene begins, and where it leads when the next scene goes on with it, so
//     that the ground stays the same one over both, see steady.js
//   what the viewer does: walk, back, look, take, give, pour, put, wave, touch, wait, say, and out: they open the door of their car and get out
//   what happens to a thing in between: starts, drives, looks, comes, goes
//   thing: with what, or to what it happens.  to: where or to whom.  spot: which point of that, from 0 to 1 from its top left
//   near: how many metres are kept.  seconds: how long, when it isn't the time that it usually takes.  hand: right or left
//   way: where it drives. road: along the road of the place, up to the top of the hill, see drive.js.  still: the viewer doesn't look after it
//   early: so many seconds before the step before it is over it begins, for what happens by itself or is said or looked at
//   runs: what is said waits for the next step, in which something is filled up, until it runs
// What is filled up and has a cap (thing.cap, see cap.js) is opened first, with the free hand, and closed again afterwards.
//
// Nobody can carry what still stands on the ground, or give what somebody else has. tell() plays the list through once and puts in the small steps
// that somebody would simply do (go there, pick it up first). What can't happen is said in plain words, and nothing else gets lost by it. A thing is
// always in one place only: where it stood, in one hand, or where it was handed to.
import { clamp, eyesAt, facingAt, FAR, filmTime, focal, mix, pointOf, RAD, seenAt, spotOf, thingAt, widthOf } from './moves.js';
import { BODY, postureOf } from '../encounter/posture.js';
import { evenEase, pathOf, planLooks, planWalk, reachEase } from '../encounter/walk.js';
import { flippedAt, handFor, hangingAt, turnsOver } from './joints.js';
import { blocksOf, HEARD, inTheDoor, LONG, leverAt, OPEN, outside, parked, rideOf } from './seat.js';
import { ledBody, ledEyes } from './led.js';
import { driveOf, goneAt, roadFrom, wayFrom } from './drive.js';
import { BACK, capOn, handOnCap, tankIn, TAKE, TURNS } from './cap.js';
import { findWay, within } from './ways.js';
import { layersIn } from './towards.js';

const round = (v) => Math.round(v * 1000) / 1000;
const V = (list) => list.map(round);
const gently = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
// Everything that can be in the list, in the words of the page. things: it happens to a thing, and the viewer watches.
export const DOES = {
  walk: 'Walk to', look: 'Look at', take: 'Pick up', give: 'Give', pour: 'Fill up', put: 'Put down', touch: 'Touch', wave: 'Wave', back: 'Step back', wait: 'Wait', say: 'Say my words', out: 'Get out of my car', closer: 'Lean closer',
  starts: 'Its engine starts', drives: 'It drives away', looks: 'It looks', comes: 'It appears', goes: 'It disappears',
};
const PICTURE = 9 / 16; // its width for one height
export const TIMES = { grab: 1.15, take: 2.5, hang: 1.3, given: 1.3, give: 2.3, lifted: 0.95, tipped: 1.5, laid: 1.5, put: 2.9 }; // seconds after which something has happened
const CLOSE = 1.5; // metres from where one stands after getting out, up to which the own car is shown
// Coming closer with the head: seconds until what follows begins, seconds to go back, and how far the upper body bends, in degrees: to the front for whoever
// stands, and to the window for whoever sits in their car.
const CLOSER = { first: 0.4, back: 1.2, lean: 9, tilt: 4.5, twist: -4 };
const SWINGS = 1.35; // how much further up empty hands swing while somebody walks with the eyes up, so that half of each hand comes into the lower corner in turn
// They are only seen there when the lower edge of the picture is so far below straight ahead. down and aside: nobody looks further past the face of whoever they
// walk to than that, all in degrees. goes and back: seconds until the eyes rest there, with the first steps, and until they are on the face again, with the last ones.
// slow and more: whoever walks slower than that, in metres a second, bends the arms less, and nobody would see the hands any more. So they swing further up, by that
// much for every part of the pace that is missing.
const HANDS = { edge: 38, down: 8, aside: 5, goes: 1.2, back: 1, slow: 1, more: 0.75 };
const GLANCE = 0.95; // seconds that somebody looks at the handle of their door who doesn't look at the ground: until the hand has it
const FEET = new Set(['walk', 'back', 'take', 'give', 'pour', 'put', 'touch']); // what nobody can do from a car
const REACH = 0.86; // metres from the middle of the body to what a hand can take, bending over a little
const ARM = 0.535; // from the shoulder to the wrist of an arm that is almost straight, see encounter/body.js
const OUT = 0.5; // how far in front of the body a hand puts something into something
const TIPPED = 58; // degrees: so far something is tipped that somebody pours out of
const SPOUT = { x: 0.95, y: 0.3 }; // where most cans have it, on the side that goes down, in parts of what is seen of the picture. The import finds it, see imports.js
const ROOM = 0.058; // metres that a fist needs between what it holds and what is behind that
const OVER = 0.62; // and how far it holds something out to somebody, who reaches for it as far as 0.3 of their height
const PACE = 1.35; // metres in a second, a calm walk
const CARRIES = 42; // degrees to the side: there one sees the own hand and what hangs from it
const CORNERS = 0.6; // so many metres before a corner one begins to turn
const SMALL = 0.8; // metres: what is not taller is picked up, and one stands right before it
const RAN = -3; // seconds: when an engine that already runs was turned on, long enough ago that nothing shakes from that any more
const NEVER = 1e6;

// ---------- How tall somebody is, and where they stand in the beginning ----------
// In the first moment everything is seen as the background was. So the eyes have to be exactly where they were then, and the rest of the body follows.
const centre = (view) => Math.atan((view.horizon - 0.5) / focal(view)); // how far down the middle of the picture looks, less than 0 is down
export function bodyFor(view) {
  const still = planWalk({ walks: [], seconds: 1 }).at(0);
  const { eye } = postureOf({ walk: still, look: { yaw: 0, pitch: centre(view) } });
  const size = clamp(view.eye, 1.25, 2) / eye[1];
  return { size, tall: BODY.tall * size, start: [-eye[0] * size, -eye[2] * size] };
}

// How far somebody bends down so that a hand gets to a point: as little as it takes. Gives { crouch, lean }. at: where they stand, [x, z].
const still = { bob: 0, sway: 0, settle: 0, speed: 0, twist: 0, roll: 0, yaw: 0, nod: 0 };
// point: [x, y, z], or how to get it from where the eyes are then.
export function bendFor(point, at, turn, hand, size) {
  const out = hand === 'right' ? 1 : -1;
  for (let u = 0; u <= 1.7; u += 0.05) {
    const [crouch, lean] = [Math.max(0, u - 0.25), 10 * Math.min(1, u / 0.25) * (1 - 0.45 * Math.min(1, u))];
    const { body, eye } = postureOf({ walk: { ...still, x: at[0], z: at[1], turn }, look: { yaw: turn, pitch: -1.25 * Math.min(1, u * 2) }, crouch, lean, size });
    const from = body([out * 0.183 * size, (BODY.shoulder - 0.01) * size, 0.006]);
    const to = typeof point === 'function' ? point(eye) : point;
    // The wrist is a little above and before what the hand holds.
    const back = Math.hypot(to[0] - at[0], to[2] - at[1]) || 1;
    if (Math.hypot(to[0] - (0.04 * size * (to[0] - at[0])) / back - from[0], to[1] + 0.07 * size - from[1], to[2] - (0.04 * size * (to[2] - at[1])) / back - from[2]) < ARM * size) return { crouch: round(crouch), lean: round(lean) };
  }
  return { crouch: 1.45, lean: 6 };
}

// ---------- Seen from above ----------
// A flat picture that somebody looks down at would be a thin strip. So what is small, and near to a viewer who walks around, turns towards them and leans
// back a part of the way. What hangs from their hand does as well. Gives { turn, lean } in radians: turn as walk.turn, lean 0 stands upright.
// where: { side, above, far, tall } as it would stand upright. taken: from 0, on the ground, to 1, in the hand. eye: [x, y, z]. at: { x, z, turn } of the
// viewer's body. What is almost as tall as the viewer stands upright, as everything large does, but somebody turns to the viewer (who, see turnsTo).
export function leansBack(where, eye, at, taken = 0) {
  const [dx, dz] = [where.side - at.x, -where.far - at.z];
  const away = Math.hypot(dx, dz);
  const near = clamp((4.2 - away) / 2.6);
  const much = mix(near * near * (3 - 2 * near) * (1 - gently((where.tall - 0.4) / 0.8)), 1, taken);
  const to = away > 0.05 ? Math.atan2(dx, -dz) : at.turn;
  const turn = to + shortest(at.turn - to) * taken; // what is in the hand is turned as the body is
  const ahead = (where.side - eye[0]) * Math.sin(turn) + (-where.far - eye[2]) * -Math.cos(turn);
  const down = clamp(Math.atan2(eye[1] - where.above - 0.5 * where.tall, Math.max(ahead, 0.02)) - 0.2, 0, 1.35);
  // Whoever walks past it sees that it is flat when it turns along with them all the way. Right before it nobody does, and there it shows them its front.
  const less = mix(0.4 * gently((away - 0.75) / 1.2), 0.1, taken);
  return { turn: mix(where.who ? turnsTo(where, [at.x, 0, at.z]) : -(where.faces ?? 0), turn - less * Math.sin(turn), much), lean: down * (0.36 + 0.26 * taken) * much };
}
const shortest = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
// A flat picture of somebody never shows its edge. Whoever comes to its side sees it turn along, as somebody does who keeps an eye on them, and its own
// eyes do the rest of the way. In radians, as walk.turn.
// faces: the direction to which it shows its front by itself, see facesOf in along.js.
export function turnsTo({ side, far, faces = 0 }, [x, , z]) {
  const a = shortest(Math.atan2(x - side, z + far) - faces); // where the viewer is, 0 is right in front of it
  return -faces - a * mix(0.6, 1, gently((Math.abs(a) - 0.7) / 1.1));
}
export const isSomebody = (asset) => asset?.kind !== 'model' && asset?.from?.type === 'character' && widthOf(asset, 1) < 1.1;
// The same, as long as nobody has said that they don't react to the viewer (thing.ignores). Then they stay as they stand, like everything else.
export const turnsAlong = (thing, asset) => !thing?.ignores && isSomebody(asset);
// Where a point of it is then: side and above from where it touches the ground.
export const leaned = ({ side, above }, { turn, lean }) => { const [y, back] = [above * Math.cos(lean), above * Math.sin(lean)]; return [Math.cos(turn) * side + Math.sin(turn) * back, y, Math.sin(turn) * side - Math.cos(turn) * back]; };

// How much of its way from the ground into the hand a thing has come, from 0 to 1, and when it is put down, how much of its way back. Something wide stays as it
// stood until it is off the ground, and has turned before it comes past the knee.
export const takenAt = (h, t) => [h.wide ? gently((t - h.from - 0.15) / 0.55) : gently(t - h.from), h.then ? 1 - gently((h.to - t) / 0.9) : 0];
// How it leans at any moment. where: where it is, with hold when the hand has it. From where it stood to where it hangs, and to where it is laid down,
// it goes without a jump in the moment in which the hand closes or opens.
export function leansAt(where, t, eye, at) {
  const { hold } = where;
  if (!hold) return leansBack(where, eye, at);
  const [up, down] = takenAt(hold, t);
  const between = (a, b, k) => ({ tall: where.tall, who: where.who, ...Object.fromEntries(['side', 'above', 'far'].map((key) => [key, mix(a[key] ?? 0, b[key] ?? 0, k)])) });
  const now = leansBack(between(between(hold.stood, where, up), hold.then ?? where, down), eye, at, up * (1 - down));
  // Right before what it is emptied into, it stands as that does. Otherwise a part of it would be inside of that.
  const much = tracked(hold.acts, t, 'along');
  const faces = much && hold.acts.findLast((a) => a.faces && t >= a.at).faces;
  return much ? { turn: now.turn + shortest(faces.turn - now.turn) * much, lean: mix(now.lean, faces.lean, much) } : now;
}
// A 3D thing hangs from a hand with its long side along the leg. In degrees, as look.facing, and without the turn of the body.
const hangsAt = (asset, own, turn) => { const { x = 1, z = 1 } = asset?.figure?.size ?? {}; const a = (x >= z ? 90 : 180); return a + 180 * Math.round((own + turn / RAD - a) / 180); };

// Half of how wide such a thing is from one leg to the other, and half of how long it is, in metres.
const sidesOf = (asset, tall) => { const { x = 0, y = 1, z = 0 } = asset?.figure?.size ?? {}; const [wide, long] = [Math.min(x, z), Math.max(x, z)].map((v) => round((v / Math.max(1e-6, y)) * tall / 2)); return { wide, long, ...(z > x && { across: true }) }; };
// How far from the middle of the body it hangs then: beside the leg, with a finger's width between them. Nothing for a flat picture.
export const besideLeg = (hold, size) => (hold.wide ? 0.172 * size + hold.wide + 0.012 : 0);

// ---------- What there is ----------
const nameOf = (thing) => thing?.name || 'Something';
// The point by which a thing is held, in metres from where it touches the ground: to the right, and up. asset.grip: a point of its picture, from 0 to 1.
export function gripOf(thing, asset, tall) {
  const [bx, by, bw, bh] = asset?.box ?? [0, 0, 1, 1];
  const foot = asset?.foot ?? { x: bx + bw / 2, y: by + bh };
  const metre = tall / Math.max(1e-3, foot.y - by); // for the whole height of its picture
  const aspect = (asset?.width || 1) / (asset?.height || 1);
  const g = asset?.grip ?? { x: bx + bw / 2, y: by + bh * (tall < 0.16 ? 0.5 : 0.03) };
  if (asset?.kind === 'model') return { side: 0, above: tall * (tall < 0.16 ? 0.5 : 0.96) };
  return { side: (g.x - foot.x) * metre * aspect * (thing.turn ? -1 : 1), above: (foot.y - g.y) * metre };
}
// Where it runs out of a picture that is tipped, from 0 to 1 in the whole of its file. down: 1 when its right side goes down, -1 for the left one.
export function spoutOf(thing, asset, down) {
  const right = (down > 0) === !thing?.turn; // of its picture
  const [bx, by, bw, bh] = asset?.box ?? [0, 0, 1, 1];
  return asset?.spouts?.[right ? 'right' : 'left'] ?? { x: bx + (right ? SPOUT.x : 1 - SPOUT.x) * bw, y: by + SPOUT.y * bh };
}
// The same for a 3D thing that says where its spout is, asset.pours.spout: a point of its file. One pours with that on the side that goes down, and what is tipped
// is square to the one who tips it. Gives at: [to the right, up, ahead] from the middle of its foot, in metres and before it is tipped, and turn: how far it is
// turned for that from how it hangs in the hand, in degrees.
export function poursAt(asset, hold, down) {
  const { spout: [x, y, z] } = asset.pours;
  const k = hold.tall / Math.max(1e-3, asset.figure.size.y);
  const side = Math.round(Math.atan2(z, x) / (90 * RAD)) * 90; // which side of it the spout is on
  const [cos, sin] = [Math.cos(side * RAD), Math.sin(side * RAD)];
  const turn = Math.round(shortest((side + (down > 0 ? 0 : 180) - (hold.facing ?? 0)) * RAD) / RAD);
  return { at: [down * k * (x * cos + z * sin), k * y, down * k * (x * sin - z * cos)], turn };
}
// How far the lid of something in the hand is open at a moment, from 0 to 1.
export const lidAt = (hold, t) => tracked(hold?.lids ?? [], t, 'opens');
// What somebody would pick up with one hand.
export const isSmall = (asset, tall, facing) => tall < SMALL && widthOf(asset, tall, facing) < 1;
// Where one looks at somebody or something: into the eyes, when they were marked in the picture.
function faceOf(thing, asset, where) {
  const { tall } = where;
  if (asset?.eyes?.length && asset.kind !== 'model') {
    const n = asset.eyes.length;
    return pointOf(thing, asset, where, { x: asset.eyes.reduce((s, e) => s + e.x, 0) / n, y: asset.eyes.reduce((s, e) => s + e.y, 0) / n });
  }
  const person = asset?.figure?.moves?.length || asset?.from?.type === 'character';
  return [where.side, (where.ground ?? 0) + where.above + tall * (person ? 0.86 : tall > 1 ? 0.6 : 0.5), -where.far];
}

// ---------- The list, played through ----------
// plan: from planOf, before this has been worked in. Gives everything that is needed to show any moment, as plain data:
//   size, tall, start, walks, turns, looks, back, hands, holds   for the body, see youOf
//   does      [{ id, what, from, to, added }]  when each step happens. added: it was put in by itself
//   car       where the viewer's own car stands, see parked in seat.js, and leaves: { at, seconds }, when they get out of it
//   changes   { id of a thing: { keys, to, from, eyes, acts, engine } }  what happens to things
//   sounds    [{ t, name, who, loud }], or near and pan instead of who, for what is right beside the viewer
//   problems  [{ id, text }]
//   seconds   how long all of it takes, says: when the viewer's words begin
export function tell(plan) {
  const { size, tall, start: usual_ } = bodyFor(plan.view);
  const begins = plan.you?.start;
  const ride = plan.you?.car ? { ...parked(plan.view, size, plan.you.car.side), ...(plan.you.car.out && { out: true }) } : null;
  let seated = !!ride && !ride.out;
  const start = seated ? [0, 0] : begins ? [begins.side, -begins.far] : usual_;
  const down = (centre(plan.view) / RAD);
  const things = new Map(plan.things.map((x) => [x.id, x]));
  const assetOf = (id) => plan.assets[things.get(id)?.asset];
  const facing = seated ? 0 : (begins?.turn ?? 0) * RAD; // how the body stands when the scene begins. Whoever sits in their car sits straight
  const out = { size: round(size), tall: round(tall), start: V(start), walks: [], turns: [{ at: begins ? -0.001 : -1, to: 0, over: 0.01 }], looks: [{ at: -1, to: 'path', down: begins?.pitch ?? round(down), ...(begins?.yaw && { turn: begins.yaw, faced: round(facing) }) }], back: [{ at: 0, crouch: 0, lean: 0 }], swings: [], hands: { right: [], left: [] }, holds: [], does: [], changes: {}, sounds: [], problems: [], ...(ride && { car: ride }) };
  const state = { at: start, facing, hands: { right: null, left: null }, moved: {} };
  if (state.facing) out.turns[0].to = round(state.facing);
  if (begins?.since) out.since = begins.since;
  if (plan.you?.until !== undefined) out.runs = (plan.you.until - (begins?.since ?? 0)) / plan.seconds;
  if (begins?.used) out.used = begins.used;
  if (plan.you?.lands) out.lands = plan.you.lands;
  if (plan.you?.ground) out.ground = plan.you.ground;
  const watching = []; // who looks at the viewer, and from when to when
  const queue = (plan.you?.does ?? []).map((a) => ({ ...a }));
  let t = plan.you?.wait ?? 0.6;
  let end = 0;

  // Where something is at a moment: in a hand, where it was put, or where the scene has it.
  const where = (id, at) => {
    const thing = things.get(id);
    const now = { ...thingAt({ ...thing, ...out.changes[id] }, at), ...(turnsAlong(thing, assetOf(id)) && { who: true }) };
    const { since, ...moved } = state.moved[id] ?? { by: thing.by, since: 0 };
    return withThem({ ...now, ...moved }, since, at, (who) => things.has(who) && { ...things.get(who), ...out.changes[who] });
  };
  const inHand = (id) => ['right', 'left'].find((h) => state.hands[h] === id) ?? null;
  const freeHand = (wish = 'right') => [wish, wish === 'right' ? 'left' : 'right'].find((h) => !state.hands[h]) ?? null;
  const wide = (id, at) => widthOf(assetOf(id), at.tall, things.get(id).look?.facing);
  const small = (id, at) => isSmall(assetOf(id), at.tall, things.get(id).look?.facing);
  const say = (a, text) => { out.problems.push({ id: a.id, text }); };
  const missing = (id) => !things.has(id) || out.gone?.[id];
  // Which point of something is meant, in the world.
  const pointOn = (id, at, spot, usual) => {
    const s = spot ?? usual;
    if (assetOf(id)?.kind !== 'model') return spotOf(things.get(id), assetOf(id), at, s);
    return [at.side + (s.x - 0.5) * wide(id, at) * (things.get(id).turn ? -1 : 1), at.above + (1 - s.y) * at.tall, -at.far];
  };
  // What is meant for a vehicle goes into its tank, as long as nobody says another point of it.
  const tankOf = (id) => (assetOf(id)?.kind === 'model' ? undefined : tankIn(assetOf(id), !!things.get(id)?.turn) ?? undefined);
  const deepOf = (id, at) => (assetOf(id)?.kind === 'model' ? widthOf(assetOf(id), at.tall, (things.get(id).look?.facing ?? 0) + 90) / 2 : 0);
  // Where one stands to deal with it, coming from where one is, and which way one faces there. Right before what is small, and before the nearest part of
  // what is large. The background is only known in front, so one comes from there and looks that way. Whoever is close enough stays.
  // aside: for what is small, how far to the right it lies then, in metres.
  const standFor = (id, at, near, x, aside_ = 0) => {
    const from = state.at;
    const tiny = small(id, at);
    const spots = []; // { stand, arrive, worse }: where one could stand, and what is less good about it, in metres
    if (tiny || isSomebody(assetOf(id))) {
      const keep = near ?? (tiny ? 0.62 : 1.15) * size;
      const [dx, dz] = [from[0] - at.side, from[1] + at.far];
      const beside = Math.atan2(dx, dz); // 0 is right in front of it
      const away = Math.hypot(dx, dz);
      const facing = away < 0.25 ? null : Math.atan2(-dx, dz);
      if (tiny ? away <= keep : away < keep + 0.12 && away > 0.45 * size && Math.abs(beside) < 75 * RAD) return { stand: from, arrive: facing };
      const most = (tiny ? 180 : 30) * RAD;
      const step = (tiny ? 20 : 10) * RAD;
      for (const a of [clamp(beside, -most, most), ...Array.from({ length: Math.round((2 * most) / step) + 1 }, (_, i) => i * step - most)]) spots.push({ stand: [at.side + Math.sin(a) * keep - Math.cos(a) * aside_, -at.far + Math.cos(a) * keep + Math.sin(a) * aside_], arrive: -a, worse: 0.9 * Math.max(0, Math.abs(a) - 60 * RAD) });
    } else {
      const [half, deep] = [wide(id, at) / 2, deepOf(id, at)];
      const behind = from[1] < -at.far - deep - 0.8 * size; // whoever has already gone past it stays there
      const z = -at.far + (behind ? -1 : 1) * (deep + (near ?? (half > 0.7 ? 1.7 : 1.15) * size));
      const usual = x ?? clamp(from[0], at.side - half * 0.7, at.side + half * 0.7);
      const more = x !== undefined ? [] : Array.from({ length: 13 }, (_, i) => usual + (i - 6) * 0.3).filter((v) => Math.abs(v - at.side) <= half * 0.7);
      for (const side of [usual, ...more]) spots.push({ stand: [side, z], arrive: behind ? Math.PI : 0, worse: 0.3 * Math.abs(side - usual) });
    }
    // The one that is reached best, and not right beside something else.
    const blocks = inTheWay(t).map((b) => ({ ...b, own: b.id === id }));
    const tight = ([px, pz]) => blocks.reduce((sum, b) => sum + (b.own ? 0 : Math.max(0, Math.min(b.wide + b.room - Math.abs(px - b.x), b.deep + b.room - Math.abs(pz - b.z)))), 0);
    for (const s of spots) { s.worse += 6 * tight(s.stand); s.least = s.worse + Math.hypot(s.stand[0] - from[0], s.stand[1] - from[1]); }
    let best = null;
    for (const s of spots.sort((a, b) => a.least - b.least)) {
      if (best && s.least >= best.cost) break;
      const { points, cost } = findWay(from, s.stand, blocks);
      const [p, q] = points.slice(-2);
      const all = cost + s.worse + 0.25 * Math.abs(shortest(Math.atan2(q[0] - p[0], p[1] - q[1]) - s.arrive));
      if (!best || all < best.cost) best = { ...s, cost: all };
    }
    return best;
  };
  // Beside the middle of the own body, and the point of something that is right before a hand there, when no other point of it is meant.
  const aside = (hand, by) => { const k = hand === 'right' ? by : -by; return [state.at[0] + Math.cos(state.facing) * k, state.at[1] + Math.sin(state.facing) * k]; };
  const before = (id, at, hand, by, spot, usual) => {
    const p = pointOn(id, at, spot, usual);
    if (spot) return p;
    const half = wide(id, at) / 2;
    const k = clamp(hand === 'right' ? by : -by, -half, half);
    if (isSomebody(assetOf(id))) return [at.side + Math.cos(state.facing) * k, p[1], -at.far + Math.sin(state.facing) * k];
    return [clamp(aside(hand, by)[0], at.side - half, at.side + half), p[1], p[2]];
  };
  // How far a hand gets towards a point that is before it. The arm only reaches so far, the rest of the way it goes by itself. least: so much before
  // it the hand stops. Gives { to, inside: right at its surface, away: how far it is }.
  const upTo = (p, hand, reach, least = 0.08) => {
    const from = aside(hand, 0.14 * size);
    const [dx, dz] = [p[0] - from[0], p[2] - from[1]];
    const away = Math.hypot(dx, dz) || 1;
    const far = (away > reach + least * size ? reach : Math.max(0.05, away - least)) / away;
    const high = clamp(p[1], 0.35, 1.3 * size);
    return { to: [from[0] + dx * far, high, from[1] + dz * far], inside: [p[0] - (dx / away) * 0.06, high, p[2] - (dz / away) * 0.06], away };
  };
  // What stands in the way to something, with the room that somebody needs beside it.
  const inTheWay = (at) => plan.things.filter((x) => !inHand(x.id) && !missing(x.id)).map((x) => ({ id: x.id, ...where(x.id, at) })).filter((x) => x.seen > 0.5 && x.above < 1.2 && x.tall > 0.12)
    .map((x) => ({ id: x.id, x: x.side, z: -x.far, wide: wide(x.id, x) / 2, deep: deepOf(x.id, x) + 0.05, room: (small(x.id, x) ? 0.2 : 0.45) * size }))
    .concat(ride && !seated ? blocksOf(ride, OPEN) : []);
  const lookAt = (at, to, more = {}) => {
    const last = out.looks.at(-1);
    if (JSON.stringify(last.to) === JSON.stringify(to) && last.down === more.down) return;
    out.looks.push({ at: round(begins ? Math.max(0, at) : at), to, ...more }); // a scene that goes on begins with the look on which the one before ended
  };
  const ahead = (at, more = {}) => lookAt(at, 'path', { down: round(down), ...more });
  // Which way something is from where one stands, or nothing when it is right at the feet.
  const find = finder(plan, size, where);
  const wayOf = (to, at) => { const [x, , z] = find(to, at, { x: state.at[0], z: state.at[1], turn: state.facing }); return Math.hypot(x - state.at[0], z - state.at[1]) < 0.25 ? null : Math.atan2(x - state.at[0], state.at[1] - z); };
  // Turning on the spot. Gives how long it takes.
  const turnTo = (to, at) => { const by = shortest(to - state.facing); state.facing += by; out.turns.push({ at: round(at), to: round(state.facing) }); return 0.45 + 0.42 * Math.abs(by); };
  // Nobody looks far over the own shoulder for long: who stands turns the whole body along.
  const watch = (at, to) => {
    lookAt(at, to);
    if (seated) return;
    const way = wayOf(to, at);
    const by = way === null ? 0 : shortest(way - state.facing);
    if (Math.abs(by) > 58 * RAD) turnTo(state.facing + by - Math.sign(by) * 16 * RAD, at + 0.12);
  };
  // And the hands only do something with what is right before one.
  const face = (to) => { const way = wayOf(to, t); if (way !== null && Math.abs(shortest(way - state.facing)) > 30 * RAD) t += 0.8 * turnTo(way, t); };
  // What the next step is about, so that the head can already turn there.
  // The moment from which on nothing is seen any more of what drives away, for whoever stands where the viewer does by then.
  const outOfSight = (thing, asset, from, long) => {
    const [half, reach] = [widthOf(asset, where(thing.id, from).tall, thing.look?.facing) / 2, ASIDE + Math.atan((0.5 * PICTURE) / focal(plan.view)) + 2 * RAD];
    for (let s = 0.3; s < long; s += 0.1) {
      const p = thingAt(thing, from + s);
      const [x, z] = [p.side - state.at[0], p.far + state.at[1]];
      const ends = [-half, half].map((h) => shortest(Math.atan2(x + h, z) - state.facing));
      if (ends.every((b) => b > reach) || ends.every((b) => b < -reach)) return from + s;
    }
    return from + long;
  };
  // Something drives along the road of the place, as a car does: gently at first, its wheels on the ground and its body on its springs. The head of the viewer
  // turns along once, until the look rests where it will be gone, and from then on nothing moves any more but what drives away.
  const alongRoad = (a, from) => {
    const [thing, asset, at] = [things.get(a.thing), assetOf(a.thing), where(a.thing, from)];
    const road = roadFrom(plan.background?.road ?? null, [state.at[0], -state.at[1]], { eye: plan.view.eye, wall: FAR });
    const { line, top, hidden } = wayFrom(at, { slope: thing.slope, yaw: thing.yaw, road });
    const drive = { from: round(from), line, axles: axlesOf(thing, asset, at.tall), slope: thing.slope ?? 0, ...(thing.yaw && { yaw: thing.yaw }), engine: runsSince(a.thing), ...(a.pace && { pace: a.pace }), ...(top !== null && { top }) };
    const all = driveOf(drive);
    const [bx, , bw] = asset?.box ?? [0, 0, 1, 1];
    const foot = asset?.foot?.x ?? bx + bw / 2;
    const [wide_, left] = [wide(a.thing, at), clamp((thing.turn ? bx + bw - foot : foot - bx) / bw)];
    const eye = [state.at[0], plan.view.eye, state.at[1]];
    const over = top === null ? null : goneAt(drive, eye, { tall: at.tall, ends: [-left * wide_, (1 - left) * wide_] });
    const gone = over ?? Math.min(all.ends, all.when(all.long) ?? all.ends);
    change(a.thing, { keys: [...keysOf(a.thing).filter((k) => k.t < from - 0.01), { ...only(at), t: round(from) }], drive, drives: true, to: round(gone + 0.4), ...(over !== null && { gone: round(gone) }) });
    delete state.moved[a.thing];
    if (!a.still) {
      watch(t, `thing:${a.thing}`);
      const here = find(`thing:${a.thing}`, from, { x: eye[0], z: eye[2], turn: state.facing });
      const wayTo = ([x, , z]) => Math.atan2(x - eye[0], eye[2] - z);
      const seenAt_ = (s) => { const p = all.at(s); return wayTo([p.side, 0, -p.far]); };
      const half = Math.atan((0.5 * PICTURE) / focal(plan.view));
      const last = top === null ? gone : Math.min(gone, all.when(top + 0.4) ?? gone);
      // It rests where the top of the hill is well within the picture, or where the place says so.
      const usual_ = seenAt_(last) - Math.sign(shortest(seenAt_(last) - wayTo(here))) * 0.42 * half;
      const rest = road?.rest ? V([road.rest[0], road.rest[2], -road.rest[1]]) : V([eye[0] + 40 * Math.sin(usual_), eye[1] + 40 * Math.tan(centre(plan.view)), eye[2] - 40 * Math.cos(usual_)]);
      const [begin, by] = [wayTo(here), shortest(wayTo(rest) - wayTo(here))];
      // One single calm turn of the head, from here to there. Of all that keep it in the picture the one that is slow and doesn't let it get to the edge,
      // and that is over when it comes into the picture that is seen from there. From then on the picture stands still, and it drives through it. While
      // nobody can see it, for example behind a hedge, the look goes ahead to where it will come out.
      const way_ = [];
      for (let s = from; s < last; s += 0.1) way_.push([s, seenAt_(s)]);
      const enters = way_.findLast(([, b]) => Math.abs(shortest(b - begin - by)) > 0.9 * half)?.[0] ?? from;
      const behind = hidden && [all.when(hidden[0] + left * wide_) ?? gone, Math.max(enters, all.when(hidden[1] - (1 - left) * wide_) ?? 0)];
      const seen = way_.filter(([s]) => !behind || s < behind[0] || s > behind[1]);
      let best = null;
      const moves = all.when(0.05) ?? from; // nobody looks after it before it moves
      for (const even of [0.5, 0.4, 0.3]) for (let long = 2; long <= 10; long += 0.25) for (let s = moves; s < Math.max(last - 0.5, moves + 0.1); s += 0.1) {
        let most = 0;
        for (const [u, b] of seen) most = Math.max(most, Math.abs(shortest(b - begin - by * evenEase((u - s) / long, even))));
        const late = Math.max(0, s + 0.92 * long - enters);
        const costs = (most / half) ** 2 + (Math.abs(by) / (1 - even) / long / (45 * RAD)) ** 2 + (most > 0.85 * half ? 4 : 0) + 0.8 * late ** 2;
        if (!best || costs < best.costs) best = { s, long, even, costs };
      }
      lookAt(from - 0.45, V(here));
      lookAt(best.s, rest, { over: round(best.long), even: best.even });
      if (Math.abs(shortest(begin + by - state.facing)) > 40 * RAD) { turnTo(begin + by - Math.sign(by) * 12 * RAD, best.s + 0.25 * best.long); out.turns.at(-1).over = round(clamp(0.45 * best.long, 1.2, 3)); }
    }
    note(a, t, gone);
    t = gone;
    return undefined;
  };
  // Whom one has met: what is large and near and more or less before one, the closest to where one looks. Nobody steps back from it without keeping an eye on it.
  const met = (at) => {
    const { to, turn = 0 } = out.looks.at(-1);
    const [own] = typeof to === 'string' && to.startsWith('thing:') ? [to.slice(6)] : [];
    const looks = to === 'path' ? state.facing + turn * RAD : wayOf(to, at) ?? state.facing;
    const all = plan.things.filter((x) => !inHand(x.id) && !missing(x.id)).map((x) => ({ id: x.id, way: wayOf(`thing:${x.id}`, at), ...where(x.id, at) }))
      .filter((x) => x.way !== null && x.seen > 0.5 && x.tall > 0.8 && Math.hypot(x.side - state.at[0], x.far + state.at[1]) < 7 && Math.abs(shortest(x.way - state.facing)) < 100 * RAD);
    return (all.find((x) => x.id === own) ?? all.sort((p, q) => Math.abs(shortest(p.way - looks)) - Math.abs(shortest(q.way - looks)))[0])?.id ?? null;
  };
  const nextGoal = () => { const a = queue.find((x) => x.what !== 'wait' && x.what !== 'say'); if (a?.what === 'back') return met(t); const id = a && (['give', 'pour', 'walk', 'look'].includes(a.what) ? a.to ?? a.thing : a.thing); return typeof id === 'string' && things.has(id) && !missing(id) && !inHand(id) ? id : null; };
  // Whoever stands large in the middle of the picture when the scene begins, or was looked at last in it. After what is done with something small the eyes
  // go back to them, also when nothing else follows. Nobody stares at a bush then.
  const large = (id) => things.has(id) && !inHand(id) && !missing(id) && where(id, t).seen > 0.5 && where(id, t).tall > 0.8;
  const faced = plan.things.filter((x) => large(x.id)).map((x) => ({ id: x.id, off: Math.abs(shortest((wayOf(`thing:${x.id}`, 0) ?? 9) - state.facing - (out.looks[0].turn ?? 0) * RAD)) })).sort((a, b) => a.off - b.off).find((x) => x.off < 20 * RAD)?.id;
  const company = () => [...out.looks.map(({ to }) => (typeof to === 'string' && to.startsWith('thing:') ? to.slice(6) : null)).reverse(), faced].find((id) => id && large(id)) ?? null;
  const onTo = (at, more = {}) => { const next = nextGoal() ?? company(); if (next) lookAt(at, `thing:${next}`, more); else ahead(at, more); };
  const note = (a, from, to, more = {}) => { out.does.push({ id: a.id, what: a.what, from: round(from), to: round(to), ...(a.added && { added: true }), ...more }); end = Math.max(end, to); };
  const spoken = (a, at) => { out.says ??= round(at); note(a, at, at + (a.seconds ?? 1.5)); };
  // How long something is held tipped, and what is said while it runs, from at on: when the eyes are on their way up from it to whoever is there.
  const heldFor = (a) => Math.max(a.seconds ?? 1.1, state.words?.seconds ? state.words.seconds + 0.85 : 0);
  const saidWhile = (at) => { if (state.words) spoken(state.words, at + 0.95); state.words = null; };
  const LONG_RUN = 2.2; // seconds that something has to run, so that there is time to look up from it
  // The one to look up to then: the face of whoever was seated in it, also when nobody has marked their eyes.
  const seatedIn = (id) => {
    const [thing, asset] = [things.get(id), assetOf(id)];
    const face = asset?.eyes?.length ? null : layersIn(asset)?.face;
    return face ? V(pointOf(thing, asset, where(id, t + 1), { x: face[0], y: face[1] })) : `thing:${id}`;
  };
  const change = (id, more) => { out.changes[id] = { ...out.changes[id], ...more }; };
  const keysOf = (id) => [...(out.changes[id]?.keys ?? things.get(id).keys)];
  // Since when its engine runs. sound: true says that it did so already before this scene. Then it isn't turned on a second time.
  const runsSince = (id) => out.changes[id]?.engine ?? (things.get(id)?.sound === true ? RAN : undefined);
  // It trembles on its wheels while it stands, and a little more when it is turned on, see thingAt in moves.js.
  const trembles = (id, since) => { const [thing, asset] = [things.get(id), assetOf(id)]; if (asset?.kind !== 'model' && asset?.wheels?.length > 1) change(id, { drive: { stands: true, from: NEVER, line: [[0, 0]], axles: axlesOf(thing, asset, where(id, Math.max(0, since)).tall), slope: thing.slope ?? 0, engine: round(since) } }); };
  const heavy = () => ['right', 'left'].some((h) => state.hands[h] && where(state.hands[h], t).tall > 0.25);

  // On foot to a place. arrive: which way one faces there. A step or two aside or back is taken without turning around for it. back: backwards, however
  // far it is, straight on or with arrive to a certain spot, and then one faces that way from the first step on.
  function walk(a, to, { back = false, arrive = null } = {}) {
    let { points } = back && arrive === null ? { points: [state.at, to] } : findWay(state.at, to, inTheWay(t));
    const long = pathOf(points, { corners: CORNERS }).length;
    if (long < 0.12) return null;
    const part = back && arrive === null ? { back } : { corners: CORNERS };
    if (arrive !== null) {
      const from = points.at(-2);
      const off = Math.abs(shortest(Math.atan2(to[0] - from[0], from[1] - to[1]) - arrive));
      const last = Math.min(0.5, long * 0.3);
      const straight = [to[0] - Math.sin(arrive) * last, to[1] + Math.cos(arrive) * last];
      const whole = Math.abs(shortest(Math.atan2(to[0] - state.at[0], state.at[1] - to[1]) - arrive));
      if (back || (long < 2.4 * size && whole > 62 * RAD)) Object.assign(part, { face: round(state.facing + shortest(arrive - state.facing)), short: back ? 0.85 : 0.72 });
      // The last bit goes straight to what one came for, so one stands facing it.
      else if (off > 10 * RAD && (straight[0] - from[0]) * Math.sin(arrive) - (straight[1] - from[1]) * Math.cos(arrive) > 0.1) points = [...points.slice(0, -1), straight, to];
    }
    const path = pathOf(points, part);
    const sideways_ = back || part.face !== undefined;
    const pace = (sideways_ ? a.pace ?? clamp(0.5 + 0.2 * path.length, 0.75, 0.95) : a.pace ?? Math.min(PACE, 0.45 + 0.5 * path.length)) * (heavy() ? 0.88 : 1) * size;
    let [rise, fall] = sideways_ ? [0.6, 0.8] : [0.6, 1.25];
    const room = Math.min(1, (2 * path.length) / pace / (rise + fall)); // a short way has no time to get fast
    [rise, fall] = [rise * room, fall * room];
    const usual = path.length / pace + (rise + fall) / 2;
    const seconds = Math.max(usual * 0.5, a.seconds ?? usual);
    out.walks.push({ from: round(t), to: round(t + seconds), points: points.map(V), start: round(rise), stop: round(fall), ...part });
    const last = path.at(path.length);
    state.at = [last.x, last.z];
    if (!part.back) state.facing += shortest((part.face ?? last.turn) - state.facing);
    // Whoever has come from the side turns to it.
    const turns = !back && arrive !== null && Math.abs(shortest(arrive - state.facing)) > 20 * RAD ? 0.7 * turnTo(arrive, t + seconds) : 0;
    return { from: t, to: t + seconds + turns, long: path.length };
  }

  // Where a hand has to be so that the spout of what it has tipped is at a point. down: 1 when its right side goes down, -1 for the left one. faces: how it
  // stands then, { turn, lean }.
  const tippedTo = (point, hold, down, faces) => {
    const [thing, asset] = [things.get(hold.thing), assetOf(hold.thing)];
    const { x = 1, y = 1, z = 1 } = asset?.figure?.size ?? {};
    // From the ground below it to the spout, to the right and up, while it hangs. And then from the grip, and tipped.
    const [px, py, ahead = 0] = asset?.pours ? poursAt(asset, hold, down).at : hold.flat ? pointOf({ turn: thing.turn }, asset, { side: 0, far: 0, tall: hold.tall }, spoutOf(thing, asset, down)) : [0.42 * down * (Math.max(x, z) / y) * hold.tall, 0.86 * hold.tall];
    const [sx, sy, a] = [px - hold.grip.side, py - hold.grip.above, down * TIPPED * RAD];
    const p = leaned({ side: sx * Math.cos(a) + sy * Math.sin(a), above: sy * Math.cos(a) - sx * Math.sin(a) }, faces);
    return point.map((v, i) => v - p[i] - ahead * [Math.sin(faces.turn), 0, -Math.cos(faces.turn)][i]);
  };
  // A 3D thing is turned in the hand for that, a moment before it comes up, so that no sleeve gets into its handles. When nothing is known about it, that shows its side.
  const turned = (hold, hand, down, lifts, back) => {
    const asset = assetOf(hold.thing);
    if (asset?.kind !== 'model') return;
    // It turns when it is past the knee, and back again before it comes there.
    (hold.turns ??= []).push({ at: round(lifts + 0.2), over: 0.72, turn: asset.pours ? poursAt(asset, hold, down).turn : hand === 'right' ? -90 : 90 }, { at: round(back), over: 0.6, turn: 0 });
  };
  // A can with a lid is opened on the last steps to where it is needed, when nobody looks down at it any more, and shut when it hangs at the side again. Neither
  // is seen, both are heard.
  const lidOf = (hold, opens, shuts) => {
    if (!assetOf(hold.thing)?.pours?.opens) return;
    const shown = hold.shows?.at(-1);
    (hold.lids ??= []).push({ at: round(Math.max(0.05, opens, hold.from + 0.9, shown ? shown.at + 0.8 * shown.over : 0)), over: 0.5, opens: 1 }, { at: round(shuts), over: 0.45, opens: 0 });
    out.sounds.push(...hold.lids.slice(-2).map(({ at, opens: open_ }) => ({ t: round(at + (open_ ? 0 : 0.35)), name: 'can-handle', who: hold.thing, loud: open_ ? 0.26 : 0.2 })));
  };
  // Fills up what has a cap, see cap.js. The viewer stands right before it, as far away as both hands get there. The free one takes the cap off and keeps it,
  // the other one brings the spout exactly to the opening, and then the cap goes on again.
  const open = (a, thing, hand) => {
    const [who, cap] = [nameOf(things.get(a.to)), capOn(things.get(a.to), assetOf(a.to), where(a.to, t + 1))];
    const free = hand === 'right' ? 'left' : 'right';
    if (state.hands[free]) return say(a, `Both of your hands are full. One of them has to be free to take the cap of ${who} off.`);
    if (cap.at[1] < 0.2 || cap.at[1] > 1.85 * size) return say(a, `The cap of ${who} is ${Math.max(0, cap.at[1]).toFixed(1)} metres above the ground. Nobody gets there with their hands.`);
    const [ox, , oz] = cap.out;
    const turn = state.facing + shortest(Math.atan2(-ox, oz) - state.facing);
    const hold = out.holds.findLast((h) => h.thing === thing);
    const down = { right: 1, left: -1 }[a.way] ?? (hand === 'right' ? 1 : -1);
    // The can stands as the picture does into which it is emptied, and so far before it that there is room for the hand.
    const flat = Math.hypot(ox, oz);
    const faces = hold.flat ? { turn: Math.atan2(cap.right[2], cap.right[0]), lean: Math.asin(clamp(-(cap.up[0] * ox + cap.up[2] * oz) / flat, -1, 1)) } : { turn, lean: 0 };
    const before_ = Math.max(ROOM * size, hold.flat ? 0 : Math.min(...[0, 90].map((a_) => widthOf(assetOf(thing), hold.tall, a_))) / 2);
    // Somebody who bends down like this at a spot: where the hand with the can is then, and what is bad about it. The spout is seen right above the opening, and
    // what runs out of it falls into that. Both hands have to get there, the eyes don't come too close, and they don't look down along the vehicle.
    const wrists = [0, TURNS].map((turned) => handOnCap(cap, free, { turned }, size).at);
    const apart = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    const like = (bend, [x, z], facing) => {
      const { body, eye } = postureOf({ walk: { ...still, x, z, turn: facing }, look: { yaw: facing, pitch: -0.7 }, ...bend, size });
      const way = eye.map((v, k) => v - cap.at[k]);
      const k = Math.min(0.35, before_ / Math.max(0.1, way.reduce((sum, v, n) => sum + v * cap.out[n], 0)));
      const to = tippedTo(cap.at.map((v, n) => v + way[n] * k + 0.05 * size * cap.up[n] - 0.014 * size * down * cap.right[n]), hold, down, hold.flat ? faces : { turn: facing, lean: 0 });
      const short = (h, p) => Math.max(0, apart(p, body([(h === 'right' ? 0.183 : -0.183) * size, (BODY.shoulder - 0.01) * size, 0.006])) - (ARM - 0.012) * size);
      const over = (v) => Math.max(0, v) ** 2;
      const steep = Math.atan2(way[1], Math.hypot(way[0], way[2])) / RAD;
      const bad = 60 * Math.max(...wrists.map((p) => short(free, p)), short(hand, [to[0] + cap.out[0] * 0.04 * size, to[1] + 0.07 * size, to[2] + cap.out[2] * 0.04 * size]))
        + over((steep - 42) / 14) + over((0.46 * size - apart(eye, to)) / 0.1) + over((0.62 * size - apart(eye, cap.at)) / 0.12) + 0.5 * bend.crouch + Math.abs(bend.lean - 4) / 40;
      return { to, bad, bend };
    };
    if (!a.tried) {
      const spotAt = (near) => [cap.at[0] + (ox / flat) * near, cap.at[2] + (oz / flat) * near];
      let best = null;
      for (const near of a.near ? [a.near] : [0.56, 0.62, 0.68, 0.74, 0.8, 0.86].map((v) => v * size)) for (let crouch = 0; crouch < 1.25; crouch += 0.1) for (const lean of [-16, -8, 0, 8]) {
        const { bad, bend } = like({ crouch, lean }, spotAt(near), turn);
        if (!best || bad < best.bad) best = { bad, bend, stand: spotAt(near) };
      }
      a.bend = { crouch: round(best.bend.crouch), lean: best.bend.lean };
      if (Math.hypot(best.stand[0] - state.at[0], best.stand[1] - state.at[1]) > 0.12) { queue.unshift({ what: 'walk', to: a.to, stand: best.stand, arrive: turn, id: a.id, added: true, glance: a.glance, pace: a.pace }, { ...a, tried: true }); return undefined; }
    }
    if (Math.abs(shortest(turn - state.facing)) > 12 * RAD) t += 0.8 * turnTo(turn, t);
    const { to, bend } = like(a.bend, state.at, state.facing);
    const from = t;
    const lifts = from + TAKE.out - 0.25; // it comes while the other hand goes
    const tips = lifts + TIMES.lifted;
    const ends = lifts + TIMES.tipped + heldFor(a);
    const back = ends + 0.55;
    const run = { from: thing, down, at: round(tips + 0.55 * (TIMES.tipped - TIMES.lifted)), to: round(ends + 0.16) };
    (out.caps ??= []).push({ thing: a.to, hand: free, off: round(from), on: round(back), run, ...Object.fromEntries(Object.entries(cap).map(([key, v]) => [key, v.map((n) => Math.round(n * 1e4) / 1e4)])) });
    hold.acts.push(
      { at: round(lifts), over: TIMES.lifted, to: V(to), easy: 1, along: 1, faces }, { at: round(tips), over: round(TIMES.tipped - TIMES.lifted), to: V(to), tilt: down * TIPPED },
      { at: round(ends), over: 0.55, to: V(to), tilt: 0 }, { at: round(ends + 0.3), over: TIMES.hang, to: 'hang', easy: 0, along: 0 },
    );
    turned(hold, hand, down, lifts, ends + 0.3);
    lidOf(hold, from - 0.9, ends + 1.5);
    // The eyes are on the cap, then between what the other hand brings and the opening, and on the cap again. While it runs for a while they go up to
    // whoever is there, and come back before the can is tipped back.
    const eyesOn = (at, aside) => lookAt(at, V(cap.at.map((v, i) => v + 0.05 * cap.up[i] - aside * size * down * cap.right[i])));
    eyesOn(from - 0.1, 0);
    eyesOn(lifts + 0.15, 0.12);
    if (run.to - run.at > LONG_RUN) { lookAt(run.at + 0.55, seatedIn(a.to)); eyesOn(ends - 0.15, 0.06); }
    eyesOn(back - 0.2, 0);
    saidWhile(run.at);
    out.back.push({ at: round(from + 0.02), ...bend, over: 1.05 }, { at: round(back + BACK.tight), crouch: 0, lean: 0, over: 1.1 });
    const heard = (at, name, loud, by = a.to) => out.sounds.push({ t: round(at), name, who: by, loud });
    heard(from + TAKE.loose - 0.02, 'cap-off', 0.4);
    heard(tips - 0.1, 'nozzle-in', 0.22); // it gets there with the first knock, and is loudest when it begins to run
    out.sounds.push(...soundsWith(things.get(thing), assetOf(thing), 'pour', run.at, run.to).filter((x) => x.name === 'pour'));
    heard(ends + 0.12, 'nozzle-out', 0.25);
    heard(back + BACK.tight - 0.06, 'cap-on', 0.4);
    const done = back + BACK.free + 0.1;
    lookAt(back + BACK.on + 0.1, `thing:${a.to}`); // nobody has to look at their hand while it is turned tight
    note({ ...a, what: 'open', added: true }, from, lifts, { hand: free });
    note(a, lifts, ends + 0.3 + TIMES.hang, { hand });
    note({ ...a, what: 'shut', added: true }, back, back + BACK.hangs, { hand: free });
    t = done;
    return undefined;
  };

  const DO = {
    walk(a) {
      const to = typeof a.to === 'string' ? a.to : a.thing;
      if (!a.to?.far && missing(to)) return say(a, 'What you should walk to is not in the scene any more.');
      if (a.to?.far === undefined && inHand(to)) return say(a, `You already have ${nameOf(things.get(to))} in your hand.`);
      const goal = a.to?.far !== undefined ? [a.to.side, -a.to.far] : null;
      const at = goal ? null : where(to, t);
      const { stand, arrive } = goal ? { stand: goal, arrive: null } : a.stand ? a : standFor(to, at, a.near, a.x ?? (a.spot ? pointOn(to, at, a.spot)[0] : undefined), a.aside);
      const from = state.at;
      const went = walk(a, stand, { arrive });
      if (!went) { if (!goal) { watch(t, `thing:${to}`); face(`thing:${to}`); } note(a, t, t + 0.3); t += 0.3; return; }
      if (goal) ahead(t - 0.3, { down: round(down - 5) }); else lookAt(t - 0.35, `thing:${to}`);
      // On a longer way one looks where one steps, and sees the own feet and hands. And whoever carries something looks at that. glance: false keeps the eyes up
      // all the way, and a number says for how many seconds they go down. Then the empty hands swing so high that one sees them in the lower corners.
      if (went.long > 2.2 && a.glance !== false) {
        const [part, long] = plan.older ? [0.28, 1.2] : [0.22, a.glance || 1.5]; // of the way, and seconds
        const at_ = went.from + part * (went.to - went.from);
        const full = ['right', 'left'].find((h) => state.hands[h] && where(state.hands[h], t).tall > 0.2);
        out.looks.push({ at: round(at_), to: 'path', down: full ? -63 : -60, over: 0.65, ...(full && { turn: (full === 'right' ? 1 : -1) * CARRIES }) });
        if (full) (out.holds.findLast((h) => h.thing === state.hands[full]).shows ??= []).push({ at: round(at_ - 0.1), shows: 1, over: 0.8 }, { at: round(at_ + long - 0.05), shows: 0, over: 0.9 });
        if (goal) ahead(at_ + long, { down: round(down - 5), over: 0.8 }); else out.looks.push({ at: round(at_ + long), to: `thing:${to}`, over: 0.8 });
      } else if (went.long > 2.2) {
        const further = a.sees === 'hands' && a.pace < HANDS.slow ? 1 + HANDS.more * (1 - a.pace / HANDS.slow) : 1;
        out.swings.push({ at: round(went.from), shows: round(SWINGS * further), over: 0.9 }, { at: round(went.to - 0.7), shows: 0, over: 0.9 });
        // sees: 'hands': on the way the eyes rest a little below the face and go along with the way, so both hands come into the picture in turn. That is about how one
        // sees somebody from the car, whole and not only the face. In the end they are on the face as always, so what comes next begins the same way.
        if (a.sees === 'hands' && !goal && !state.hands.right && !state.hands.left) {
          const way = Math.atan2(state.at[0] - from[0], from[1] - state.at[1]);
          const [x, z] = [(from[0] + state.at[0]) / 2, (from[1] + state.at[1]) / 2];
          const [fx, fy, fz] = find(`thing:${to}`, (went.from + went.to) / 2, { x, z, turn: way });
          const high = Math.atan2(fy - BODY.eye * size, Math.hypot(fx - x, fz - z)) / RAD;
          const up = -clamp(high + HANDS.edge - Math.atan(0.5 / focal(plan.view)) / RAD, 0, HANDS.down);
          const turn = clamp(shortest(way - Math.atan2(fx - x, z - fz)) / RAD, -HANDS.aside, HANDS.aside);
          if (up < -1) out.looks.push({ at: round(went.from + 0.05), to: `thing:${to}`, up: round(up), turn: round(turn), over: HANDS.goes }, { at: round(went.to - HANDS.back), to: `thing:${to}`, over: HANDS.back });
        }
      }
      note(a, went.from, went.to);
      t = went.to;
    },
    back(a) {
      const turn = state.facing;
      // To a certain spot, with the eyes on what is meant, or else on whatever one has faced so far.
      if (a.to?.far !== undefined) {
        const at = a.thing && !missing(a.thing) ? where(a.thing, t) : null;
        if (at) watch(t, `thing:${a.thing}`);
        const went = walk(a, [a.to.side, -a.to.far], { back: true, arrive: at ? Math.atan2(at.side - a.to.side, at.far - a.to.far) : turn });
        if (went) { note(a, went.from, went.to); t = went.to; }
        return undefined;
      }
      // Not into what stands behind.
      const behind = inTheWay(t).map(({ x, z, wide: w, deep }) => [x - w, x + w, z - deep, z + deep].map((v, i) => v + (i % 2 ? 0.3 : -0.3) * size));
      const to = (far) => [state.at[0] - Math.sin(turn) * far, state.at[1] + Math.cos(turn) * far];
      let long = a.near ?? 1.6;
      while (long > 0.3 && behind.some((b) => within(to(0.05), to(long), b) > 0)) long -= 0.1;
      if (long <= 0.3) return say(a, 'Something stands right behind you, so you can\'t step back there.');
      const from = met(t);
      if (from) watch(t, `thing:${from}`);
      const went = walk(a, to(long), { back: true });
      note(a, went.from, went.to);
      t = went.to;
      return undefined;
    },
    look(a) {
      const long = a.seconds ?? 1.2;
      if (a.at === 'feet') lookAt(t, 'path', { down: -62 });
      else if (a.at === 'ahead') ahead(t);
      else if (missing(a.to ?? a.thing)) return say(a, 'What you should look at is not in the scene any more.');
      else watch(t, `thing:${a.to ?? a.thing}`);
      note(a, t, t + long);
      t += long;
    },
    take(a) {
      if (missing(a.thing)) return say(a, 'What you should pick up is not in the scene any more.');
      if (inHand(a.thing)) return say(a, `You already have ${nameOf(things.get(a.thing))} in your hand.`);
      const at = where(a.thing, t + 1);
      const name = nameOf(things.get(a.thing));
      if (at.seen < 0.5) return say(a, `${name} can't be seen at that moment, so nobody can pick it up.`);
      if (at.tall > 1.3) return say(a, `${name} is ${at.tall.toFixed(1)} metres tall. Nobody can pick that up with one hand.`);
      const hand = freeHand(a.hand);
      if (!hand) return say(a, 'Both of your hands are full. Put something down first.');
      const grip = gripOf(things.get(a.thing), assetOf(a.thing), at.tall);
      const spot = [at.side + grip.side, at.above + grip.above, -at.far];
      if (Math.hypot(spot[0] - state.at[0], spot[2] - state.at[1]) > REACH * size) { queue.unshift({ what: 'walk', to: a.thing, id: a.id, added: true, aside: (hand === 'right' ? 0.025 : -0.025) * size, glance: a.glance, pace: a.pace }, a); if (!a.tried) { a.tried = true; return undefined; } queue.shift(); queue.shift(); return say(a, `${name} is out of your reach.`); }
      face(`thing:${a.thing}`);
      // Bending down one turns to it completely, otherwise the hand takes it at the edge of the picture.
      const askew = wayOf(`thing:${a.thing}`, t);
      if (askew !== null && Math.abs(shortest(askew - state.facing)) > 6 * RAD) turnTo(askew, t - 0.1);
      const from = t;
      const grab = from + TIMES.grab;
      lookAt(from - 0.15, `thing:${a.thing}`);
      const body = { x: state.at[0], z: state.at[1], turn: state.facing };
      const flat = assetOf(a.thing)?.kind !== 'model';
      const handle = (eye, above = grip.above) => { const p = leaned({ side: grip.side, above }, flat ? leansBack(at, eye, body) : { turn: 0, lean: 0 }); return [at.side + p[0], at.above + p[1], -at.far + p[2]]; };
      const bend = bendFor(handle, state.at, state.facing, hand, size);
      out.back.push({ at: round(from + 0.02), ...bend, over: 1.05 }, { at: round(grab + 0.12), crouch: 0, lean: 0, over: 1.15 });
      // While one bends down to it, the eyes go to where the hand takes it. From up there it is only seen as a whole, and from close by the hand would be beside the picture.
      const { eye } = postureOf({ walk: { ...still, x: body.x, z: body.z, turn: body.turn }, look: { yaw: body.turn, pitch: -1.2 }, ...bend, size });
      lookAt(from + 0.3, V(handle(eye).map((v, i) => mix(v, handle(eye, 0.45 * at.tall)[i], 0.4))), { over: 0.8 });
      out.holds.push({ thing: a.thing, hand, reach: round(from + 0.1), from: round(grab), stood: { ...only(at), ...(at.by && { by: at.by }) }, ...(flat ? { flat } : { facing: round(hangsAt(assetOf(a.thing), at.facing ?? things.get(a.thing).look?.facing ?? 0, state.facing)), own: at.facing ?? things.get(a.thing).look?.facing ?? 0, ...sidesOf(assetOf(a.thing), at.tall) }), spot: V(spot), grip: { side: round(grip.side), above: round(grip.above) }, tall: at.tall, ...(turnsAlong(things.get(a.thing), assetOf(a.thing)) && { who: true }), acts: [{ at: round(grab + 0.05), over: TIMES.hang, to: 'hang' }] });
      state.hands[hand] = a.thing;
      if (state.moved[a.thing]?.by) { const { by, since, ...moved } = state.moved[a.thing]; state.moved[a.thing] = moved; } // taken back
      out.sounds.push(...soundsWith(things.get(a.thing), assetOf(a.thing), 'take', grab));
      onTo(grab + 0.6);
      note(a, from, from + TIMES.take, { hand });
      t = from + TIMES.take - 0.3;
    },
    give(a) {
      const hand = a.thing ? inHand(a.thing) : ['right', 'left'].find((h) => state.hands[h]);
      const thing = a.thing ?? state.hands[hand];
      if (!hand && thing && !missing(thing) && !a.fetched) { queue.unshift({ what: 'take', thing, id: a.id, added: true }, { ...a, fetched: true }); return undefined; }
      if (!hand) return say(a, 'There is nothing in your hand that you could give.');
      if (missing(a.to)) return say(a, 'The one you should give it to is not in the scene any more.');
      const at = where(a.to, t + 1);
      const spot = a.spot ?? (a.then === 'stays' ? undefined : tankOf(a.to));
      // Somebody with a hand gets it into that hand, at the height at which they would take it. Everything else gets it somewhere at the front.
      const takes = a.then === 'stays' && hasHands(assetOf(a.to));
      const usual = { x: 0.5, y: clamp(1 - (takes ? Math.min((1.12 * size - at.above) / at.tall, 0.68) : (1.02 * size - at.above) / at.tall), 0.08, 0.9) };
      const reach = (takes ? OVER : OUT) * size;
      const near = a.near ?? (takes && assetOf(a.to).kind === 'model' ? reach + 0.3 * at.tall - deepOf(a.to, at) : 0.95 * size);
      const x = spot ? pointOn(a.to, at, spot)[0] - 0.14 * size * (hand === 'right' ? 1 : -1) : undefined;
      const { stand } = standFor(a.to, at, near, x);
      if (!a.tried && Math.hypot(stand[0] - state.at[0], stand[1] - state.at[1]) > 0.3) { queue.unshift({ what: 'walk', to: a.to, near, x, id: a.id, added: true, glance: a.glance, pace: a.pace }, { ...a, tried: true }); return undefined; }
      face(before(a.to, at, hand, 0.14 * size, spot, usual));
      const p = before(a.to, at, hand, 0.14 * size, spot, usual);
      const { to, inside, away } = upTo(p, hand, reach);
      const from = t;
      const given = from + TIMES.given;
      const hold = out.holds.findLast((h) => h.thing === thing);
      // One looks at one's own hand, or at the one who takes it, a little below the hands. So both are seen.
      lookAt(from, V(takes ? [mix(inside[0], at.side, 0.2), Math.max(0.1, to[1] - 0.4 * hold.grip.above), mix(inside[2], -at.far, 0.2)] : to));
      hold.acts.push({ at: round(from), over: TIMES.given, to: V(to) });
      const bend = bendFor(to, state.at, state.facing, hand, size);
      out.back.push({ at: round(from), ...bend, lean: Math.max(6, bend.lean), over: 1.2 }, { at: round(given + 0.2), crouch: 0, lean: 0, over: 1 });
      state.hands[hand] = null;
      let sees = `thing:${a.to}`;
      if (takes) {
        // They take it to their side, and one sees both their face and what they have now.
        const has = atTheirSide(things.get(a.to), assetOf(a.to), at, { grip: hold.grip, flat: assetOf(thing).kind !== 'model', from: to, hand, spot: a.spot && p, t: given, eye: [state.at[0], 0, state.at[1]] });
        hold.to = round(given + 0.5);
        hold.acts.push({ at: round(given), over: 0.5, to: V(has.at), opens: true });
        state.moved[thing] = { side: round(has.at[0] - hold.grip.side), above: round(Math.max(0, has.at[1] - hold.grip.above)), far: round(-has.at[2]), tall: hold.tall, given: true, by: { who: a.to, hand: has.hand }, since: hold.to, ...(hold.facing !== undefined && { facing: round(hold.facing - state.facing / RAD) }) };
        sees = V(bothOf([state.at[0], BODY.eye * size, state.at[1]], faceOf(things.get(a.to), assetOf(a.to), at), [has.at[0], has.at[1] - 0.5 * hold.grip.above, has.at[2]]));
      } else if (a.then === 'stays') {
        // It stays where it was handed to, right in front of who has it now.
        hold.to = round(given);
        const [side, above, z] = [to[0] - hold.grip.side, Math.max(0, to[1] - hold.grip.above), to[2]];
        state.moved[thing] = { side: round(side), above: round(above), far: round(-z), tall: hold.tall, given: true, ...(hold.facing !== undefined && { facing: round(hold.facing - state.facing / RAD) }) };
      } else {
        // It goes into it, and is gone.
        hold.to = round(given + 0.3);
        hold.acts.push({ at: round(given), over: 0.32, to: V(away > 0.14 ? inside : to), opens: true });
        change(thing, { to: round(given + 0.24) });
        (out.gone ??= {})[thing] = true;
      }
      out.sounds.push(...soundsWith(things.get(thing), assetOf(thing), 'give', given));
      lookAt(given + 0.35, sees);
      note(a, from, from + TIMES.give, { hand });
      t = from + TIMES.give - 0.2;
    },
    // Fills something up: the hand holds it up to that, tips it, and takes it back again. way: which side of it goes down, and that is the one on which the
    // hand is when nobody says it. A 3D thing is turned for that, so that one sees it from the side: the end that has pointed away goes down then.
    pour(a) {
      const hand = a.thing ? inHand(a.thing) : ['right', 'left'].find((h) => state.hands[h]);
      const thing = a.thing ?? state.hands[hand];
      if (!hand && thing && !missing(thing) && !a.fetched) { queue.unshift({ what: 'take', thing, id: a.id, added: true }, { ...a, fetched: true }); return undefined; }
      if (!hand) return say(a, 'There is nothing in your hand that you could fill it up with.');
      if (missing(a.to)) return say(a, 'What you should fill up is not in the scene any more.');
      if (things.get(a.to).cap && assetOf(a.to)?.kind !== 'model') return open(a, thing, hand);
      const at = where(a.to, t + 1);
      const spot = a.spot ?? tankOf(a.to);
      const usual = { x: 0.5, y: clamp(1 - (1.02 * size - at.above) / at.tall, 0.08, 0.9) };
      const near = a.near ?? 0.8 * size;
      const x = spot ? pointOn(a.to, at, spot)[0] - 0.14 * size * (hand === 'right' ? 1 : -1) : undefined;
      const { stand } = standFor(a.to, at, near, x);
      if (!a.tried && Math.hypot(stand[0] - state.at[0], stand[1] - state.at[1]) > 0.3) { queue.unshift({ what: 'walk', to: a.to, near, x, id: a.id, added: true, glance: a.glance, pace: a.pace }, { ...a, tried: true }); return undefined; }
      face(before(a.to, at, hand, 0.14 * size, spot, usual));
      const p = before(a.to, at, hand, 0.14 * size, spot, usual);
      const hold = out.holds.findLast((h) => h.thing === thing);
      const { to } = upTo(p, hand, OVER * size, 0.1 + (hold.flat ? 0 : Math.min(...[0, 90].map((a_) => widthOf(assetOf(thing), hold.tall, a_))) / 2));
      const from = t;
      const tips = from + TIMES.lifted;
      const ends = from + TIMES.tipped + heldFor(a);
      const own = hand === 'right' ? 1 : -1;
      const down = { right: 1, left: -1 }[a.way] ?? own;
      hold.acts.push({ at: round(from), over: TIMES.lifted, to: V(to) }, { at: round(tips), over: round(TIMES.tipped - TIMES.lifted), to: V(to), tilt: down * TIPPED }, { at: round(ends), over: 0.55, to: V(to), tilt: 0 }, { at: round(ends + 0.3), over: TIMES.hang, to: 'hang' });
      turned(hold, hand, down, from, ends + 0.3);
      // One looks at where it runs out, and while it runs for a while at whoever is there.
      lookAt(from, V([to[0] + Math.cos(state.facing) * 0.12 * down, to[1] - 0.3 * hold.grip.above, to[2] + Math.sin(state.facing) * 0.12 * down]));
      const bend = bendFor(to, state.at, state.facing, hand, size);
      out.back.push({ at: round(from), ...bend, lean: Math.max(6, bend.lean), over: 1.1 }, { at: round(ends + 0.3), crouch: 0, lean: 0, over: 1 });
      out.sounds.push(...soundsWith(things.get(thing), assetOf(thing), 'pour', tips + 0.3, ends + 0.2));
      lidOf(hold, from - 0.9, ends + 1.5);
      lookAt(ends + 0.2 - tips - 0.3 > LONG_RUN ? tips + 0.85 : ends + 0.25, seatedIn(a.to));
      saidWhile(tips + 0.3);
      note(a, from, ends + 0.3 + TIMES.hang, { hand });
      t = ends; // what happens because of it can already begin
    },
    put(a) {
      const hand = a.thing ? inHand(a.thing) : ['right', 'left'].find((h) => state.hands[h]);
      if (!hand) return say(a, 'There is nothing in your hand that you could put down.');
      const thing = state.hands[hand];
      const hold = out.holds.findLast((h) => h.thing === thing);
      const side = hand === 'right' ? 1 : -1;
      // Right before one, a little to the side of the hand. When something stands there, or would drive over it, one turns until there is room.
      const beside = (turn) => { const [cos, sin] = [Math.cos(turn), Math.sin(turn)]; return [state.at[0] + sin * 0.7 * size + cos * 0.08 * size * side, state.at[1] - cos * 0.7 * size + sin * 0.08 * size * side]; };
      const room = 0.12 + widthOf(assetOf(thing), hold.tall) / 2;
      const taken = ([x, z]) => inTheWay(t + 1).some((b) => Math.abs(x - b.x) < b.wide + room && Math.abs(z - b.z) < b.deep + room);
      const turn = [0, 30, -30, 60, -60, 90, -90, 120].map((v) => state.facing + v * side * RAD).find((v) => !taken(beside(v))) ?? state.facing;
      if (turn !== state.facing) t += 0.8 * turnTo(turn, t);
      const from = t;
      const laid = from + TIMES.laid;
      const spot = beside(state.facing);
      const to = [spot[0], hold.grip.above, spot[1]];
      const body = { x: state.at[0], z: state.at[1], turn: state.facing };
      const at = { side: round(to[0] - hold.grip.side), above: 0, far: round(-to[2]), tall: hold.tall, ...(hold.facing !== undefined && { facing: round(hold.facing - state.facing / RAD) }) };
      const handle = (eye) => { const p = leaned(hold.grip, hold.flat ? leansBack(at, eye, body) : { turn: 0, lean: 0 }); return [at.side + p[0], p[1], -at.far + p[2]]; };
      lookAt(from, V([to[0], to[1] * 0.6, to[2]]));
      hold.acts.push({ at: round(from + 0.25), over: round(TIMES.laid - 0.28), to: V(to) });
      hold.to = round(laid);
      state.hands[hand] = null;
      state.moved[thing] = at;
      out.back.push({ at: round(from + 0.3), ...bendFor(handle, state.at, state.facing, hand, size), over: 1.05 }, { at: round(laid + 0.15), crouch: 0, lean: 0, over: 1.1 });
      out.sounds.push(...soundsWith(things.get(thing), assetOf(thing), 'put', laid));
      onTo(laid + 0.6);
      note(a, from, from + TIMES.put, { hand });
      t = from + TIMES.put - 0.3;
    },
    wave(a) {
      const hand = freeHand(a.hand);
      if (!hand) return say(a, 'Both of your hands are full, so none of them can wave.');
      const long = clamp(a.seconds ?? 2.2, 1.4, 8);
      if (a.to && !missing(a.to)) watch(t - 0.1, `thing:${a.to}`);
      out.hands[hand].push({ at: round(t), to: round(t + long), how: 'wave' });
      note(a, t, t + long, { hand });
      t += long;
    },
    touch(a) {
      const hand = freeHand(a.hand);
      if (!hand) return say(a, 'Both of your hands are full.');
      if (missing(a.to)) return say(a, 'What you should touch is not in the scene any more.');
      const at = where(a.to, t + 1);
      const side = hand === 'right' ? 1 : -1;
      const near = a.near ?? 0.52 * size;
      const x = a.spot ? pointOn(a.to, at, a.spot)[0] - 0.12 * size * side : undefined;
      const { stand } = standFor(a.to, at, near, x);
      if (!a.tried && Math.hypot(stand[0] - state.at[0], stand[1] - state.at[1]) > 0.25) { queue.unshift({ what: 'walk', to: a.to, near, x, id: a.id, added: true, glance: a.glance, pace: a.pace }, { ...a, tried: true }); return undefined; }
      const usual = { x: 0.5, y: clamp(1 - (1.15 * size - at.above) / at.tall, 0.05, 0.95) };
      face(before(a.to, at, hand, 0.12 * size, a.spot, usual));
      const p = before(a.to, at, hand, 0.12 * size, a.spot, usual);
      const [dx, dz] = [state.at[0] - p[0], state.at[1] - p[2]];
      const away = Math.hypot(dx, dz) || 1;
      const long = clamp(a.seconds ?? 2.4, 1.6, 10);
      lookAt(t, V(p));
      out.hands[hand].push({ at: round(t), to: round(t + long), how: 'touch', spot: V([p[0] + (dx / away) * 0.03, clamp(p[1], 0.3, 1.6 * size), p[2] + (dz / away) * 0.03]) });
      out.back.push({ at: round(t), ...bendFor(p, state.at, state.facing, hand, size), over: 1 }, { at: round(t + long - 0.8), crouch: 0, lean: 0, over: 0.9 });
      note(a, t, t + long, { hand });
      t += long;
    },
    out(a) {
      if (!seated) return say(a, ride ? 'You have already got out of your car.' : 'You don\'t sit in a car in this scene.');
      const k = clamp((a.seconds ?? LONG) / LONG, 0.7, 2);
      const from = t;
      const at = outside(ride);
      for (const b of inTheWay(from + 2 * k)) {
        const far = inTheDoor(ride, [b.x, b.z], Math.max(b.wide, b.deep));
        if (far > 0.05) say(a, `${nameOf(things.get(b.id))} stands where the door of your car opens. Move it about ${Math.max(0.1, far).toFixed(1)} metres further away.`);
      }
      out.car.leaves = { at: round(from), seconds: round(LONG * k) };
      for (const [name, u, loud] of HEARD) out.sounds.push({ t: round(from + u * k), name, near: true, loud, pan: ride.mirrored ? -0.4 : 0.4 });
      seated = false;
      state.at = at;
      out.start = V(at);
      // First to the handle, then to where the foot goes, and then to what one gets out for. glance: false leaves the ground out: as soon as the hand has the
      // handle, the eyes are on that again, and stay there while the door opens and one gets out.
      lookAt(from, V(leverAt(ride)));
      if (a.glance === false) onTo(from + GLANCE * k, { over: 0.8 * k });
      else {
        lookAt(from + 1.55 * k, V([at[0], 0, at[1] - 0.7 * size]), { over: 0.9 * k });
        onTo(from + 3.25 * k, { over: 1.2 * k });
      }
      note(a, from, from + LONG * k);
      t = from + (LONG - 0.3) * k;
      return undefined;
    },
    // Whoever wants to see something better comes a little closer with the head, and goes back when that, or what is said meanwhile, is over.
    closer(a) {
      const next = queue[0];
      const words = next?.what === 'say' && !next.runs ? next.seconds ?? 0 : 0;
      const back = t + Math.max(a.seconds ?? 1.7, words && CLOSER.first + words + 0.2);
      const [to, from] = seated ? [{ near: 1 }, { near: 0 }] : [{ lean: CLOSER.lean }, { lean: 0 }];
      out.back.push({ at: round(t), ...to, over: 1.1 }, { at: round(back), ...from, over: CLOSER.back });
      note(a, t, back + CLOSER.back - 0.6);
      t = ['say', 'wait'].includes(next?.what) || !next ? t + CLOSER.first : back + CLOSER.back - 0.2;
    },
    wait(a) { const long = a.seconds ?? 1; note(a, t, t + long); t += long; },
    say(a) {
      // Words for the moment in which something is filled up wait until it runs, and it runs as long as they last.
      if (a.runs && queue[0]?.what === 'pour') { state.words = a; return; }
      const long = a.seconds ?? 1.5;
      spoken(a, t);
      if (a.wait !== false && !a.runs) t += long;
      else if (a.upTo && a.seconds) t += a.upTo * a.seconds; // the rest of them is said during the next thing. Without any words it takes no time
    },
    // ---------- What the things do ----------
    starts(a) {
      if (missing(a.thing)) return say(a, 'What should start is not in the scene any more.');
      change(a.thing, { engine: round(t) });
      trembles(a.thing, t);
      watch(t, `thing:${a.thing}`);
      const long = a.seconds ?? 1.5;
      note(a, t, t + long);
      if (a.wait !== false) t += long;
    },
    drives(a) {
      if (missing(a.thing) || inHand(a.thing)) return say(a, 'What should drive away is not in the scene any more.');
      const runs = runsSince(a.thing);
      const from = Math.max(t, runs === undefined ? t + 0.9 : runs + 0.9);
      if (runs === undefined) change(a.thing, { engine: round(t) });
      if (a.way === 'road' && assetOf(a.thing)?.kind !== 'model') return alongRoad(a, from); // a 3D file still goes straight on
      const long = clamp(a.seconds ?? 4.5, 1, 20);
      const at = where(a.thing, t);
      const way = { left: [-1, 0], away: [0.25, 1], closer: [0.3, -0.5] }[a.way] ?? [1, 0];
      const metres = a.near ?? 5.2 * long;
      const goal = { side: clamp(at.side + way[0] * metres, -60, 60), far: clamp(at.far + way[1] * metres, 0.5, 78) };
      const keys = keysOf(a.thing).filter((k) => k.t < from - 0.01);
      change(a.thing, { keys: [...keys, { ...only(at), t: round(from) }, { ...only(at), ...goal, t: round(from + long) }], drives: true });
      watch(t, `thing:${a.thing}`);
      delete state.moved[a.thing];
      // One looks after it, but doesn't turn around with it: in the end it leaves the picture at the side. Nobody has to wait much longer than that.
      lookAt(from, `gone:${a.thing}`);
      const away = outOfSight({ ...things.get(a.thing), ...out.changes[a.thing] }, assetOf(a.thing), from, long);
      note(a, t, Math.min(from + long, away + 0.5));
      t = Math.min(from + long * 0.6, away);
    },
    looks(a) {
      if (missing(a.thing)) return say(a, 'Who should look is not in the scene any more.');
      const thing = things.get(a.thing);
      const asset = assetOf(a.thing);
      const long = a.seconds ?? 1.6;
      const at = where(a.thing, t);
      const x = { you: sideways({ ...at, who: turnsAlong(things.get(a.thing), asset) }, state.at), left: -1, right: 1 }[a.at ?? 'you'];
      for (const w of watching) if (w.id === a.thing) w.to ??= t;
      if (asset?.kind === 'model') {
        const acts = out.changes[a.thing]?.acts ?? thing.acts ?? {};
        const { t: _, ...now } = acts.then?.filter((k) => k.t <= t).at(-1) ?? { ...acts, then: undefined, walk: undefined, turns: undefined, alive: undefined };
        const next = { ...now, t: round(t), watch: (a.at ?? 'you') === 'you' || undefined, look: ['left', 'right'].includes(a.at) ? { yaw: 40 * x, pitch: 0, much: 1 } : undefined };
        change(a.thing, { acts: { ...acts, then: [...(acts.then ?? []).filter((k) => Math.abs(k.t - next.t) > 0.01), next].sort((p, q) => p.t - q.t) } });
      } else if (asset?.eyes?.length) {
        const eyes = out.changes[a.thing]?.eyes ?? thing.eyes ?? {};
        const lid = a.lid ? { lid: a.lid } : {};
        change(a.thing, { eyes: { ...eyes, keys: [...(eyes.keys?.length ? eyes.keys : [{ t: 0 }]).filter((k) => Math.abs(k.t - t) > 0.01), { t: round(t), ...(x === undefined ? {} : { x: round(x), y: 0 }), ...lid }].sort((p, q) => p.t - q.t) } });
        if ((a.at ?? 'you') === 'you') watching.push({ id: a.thing, from: t, lid });
      } else return say(a, `${nameOf(thing)} is a picture without marked eyes. Open it in "My characters and things" and choose "Make its eyes move".`);
      watch(t, `thing:${a.thing}`);
      note(a, t, t + long);
      t += long;
      return undefined;
    },
    comes(a) { if (missing(a.thing)) return say(a, 'What should appear is not in the scene any more.'); change(a.thing, { from: round(t + 0.1) }); note(a, t, t + 0.3); t += a.seconds ?? 0.3; return undefined; },
    goes(a) { if (missing(a.thing)) return say(a, 'What should disappear is not in the scene any more.'); change(a.thing, { to: round(t + 0.1) }); (out.gone ??= {})[a.thing] = true; note(a, t, t + 0.3); t += a.seconds ?? 0.3; return undefined; },
  };
  // What was in a hand when the scene before ended is still in it.
  for (const hand of ['right', 'left']) {
    const id = plan.you?.has?.[hand];
    if (!id || missing(id)) continue;
    const at = where(id, 0);
    const grip = gripOf(things.get(id), assetOf(id), at.tall);
    state.hands[hand] = id;
    out.holds.push({ thing: id, hand, reach: -9, from: -9, stood: only(at), ...(turnsAlong(things.get(id), assetOf(id)) && { who: true }), ...(assetOf(id)?.kind !== 'model' && { flat: true }), spot: V([at.side + grip.side, at.above + grip.above, -at.far]), grip: { side: round(grip.side), above: round(grip.above) }, tall: at.tall, acts: [{ at: -9, over: 0.01, to: 'hang' }], ...(assetOf(id)?.kind === 'model' && { facing: round(hangsAt(assetOf(id), things.get(id).look?.facing ?? 0, state.facing)), own: things.get(id).look?.facing ?? 0, ...sidesOf(assetOf(id), at.tall) }) });
  }
  for (const { id } of plan.things) if (runsSince(id) === RAN) trembles(id, RAN);
  let many = 0;
  while (queue.length && many < 400) {
    many += 1;
    const a = queue.shift();
    // Whoever wants to do something out there gets out first.
    if (seated && FEET.has(a.what)) { queue.unshift({ what: 'out', id: a.id, added: true }, a); continue; }
    // What happens by itself doesn't have to wait until the viewer has finished.
    const over = t;
    if (a.early && !FEET.has(a.what) && a.what !== 'out') t = Math.max(plan.you?.wait ?? 0.6, t - a.early);
    DO[a.what]?.(a);
    t = Math.max(t, over);
  }
  if (state.words) spoken(state.words, t); // nothing was filled up after all
  delete out.gone;
  out.ends = { has: Object.fromEntries(Object.entries(state.hands).filter(([, v]) => v)), moved: state.moved };
  // What was put down or handed over stays where it is now. In the hand it is wherever the hand is, see youOf.
  for (const h of out.holds) if (state.moved[h.thing] && h === out.holds.findLast((x) => x.thing === h.thing)) h.then = state.moved[h.thing];
  out.looks.sort((a, b) => a.at - b.at);
  out.back.sort((a, b) => a.at - b.at);
  out.seconds = round(end + 0.6 + (plan.you?.stay ?? 0));
  if (watching.length) keepWatching(out, plan, watching);
  return out;
}
// How far the pupils of somebody at a spot go to the side to look at the viewer, from -1 to 1. Who turns along looks less far aside.
const sideways = (at, [x, z]) => clamp(1.6 * Math.tan(clamp(Math.atan2(x - at.side, z + at.far) + (at.who ? turnsTo(at, [x, 0, z]) : 0), -1.3, 1.3)), -1, 1);
// Whoever looks at the viewer goes on doing so while one of them moves.
function keepWatching(out, plan, watching) {
  const walk = planWalk({ walks: out.walks, turns: out.turns, seconds: out.seconds + 1, tall: out.tall, gentle: true });
  for (const { id, from, to = out.seconds, lid } of watching) {
    const thing = plan.things.find((x) => x.id === id);
    const who = turnsAlong(thing, plan.assets[thing.asset]);
    const { eyes } = out.changes[id];
    let last = eyes.keys.find((k) => Math.abs(k.t - from) < 0.01)?.x ?? 0;
    for (let t = from + 0.35; t < to - 0.2 && eyes.keys.length < 60; t += 0.35) {
      const w = walk.at(t);
      const x = round(sideways({ ...thingAt({ ...thing, ...out.changes[id] }, t), who }, out.car && !out.car.out && t < (out.car.leaves?.at ?? Infinity) + 3 ? [0, 0] : out.walks.length ? [w.x, w.z] : out.start));
      if (Math.abs(x - last) < 0.07) continue;
      eyes.keys.push({ t: round(t), x, y: 0, ...lid });
      last = x;
    }
    eyes.keys.sort((a, b) => a.t - b.t);
  }
}
const only = ({ side, far, above, tall, facing }) => ({ side: round(side), far: round(far), ...(above && { above: round(above) }), ...(tall && { tall: round(tall) }), ...(facing !== undefined && { facing }) });

// The outermost wheels of a picture, for a drive: metres to the right of the spot where it touches the ground, how high their lowest point is, and how large
// they are. Without marked wheels it rolls on two that nobody sees.
export function axlesOf(thing, asset, tall) {
  const [bx, by, bw, bh] = asset?.box ?? [0, 0, 1, 1];
  const [W, H] = [asset?.width || 1, asset?.height || 1];
  const foot = asset?.foot ?? { x: bx + bw / 2, y: by + bh };
  const metre = tall / Math.max(1e-3, (foot.y - by) * H);
  const flip = thing.turn ? -1 : 1;
  const wheels = (asset?.wheels ?? []).map((w) => ({ x: round((w.x - foot.x) * W * metre * flip), y: round((foot.y - w.y - w.r) * H * metre), r: round(w.r * H * metre) })).sort((a, b) => a.x - b.x);
  if (wheels.length > 1) return [wheels[0], wheels.at(-1)];
  const half = 0.3 * bw * W * metre;
  const middle = (bx + bw / 2 - foot.x) * W * metre * flip;
  return [middle - half, middle + half].map((x) => ({ x: round(x), y: 0, r: round(0.18 * tall) }));
}

// Where the eyes find what they look at: a point in the world, or something, wherever it is by then. whereIs: (id, t, w) -> where it is.
const ASIDE = 38 * RAD; // so far they follow what drives away, to each side
const finder = (plan, size, whereIs) => (to, t, w) => {
  if (Array.isArray(to)) return to;
  const [how, id] = to.split(':');
  const thing = plan.things.find((x) => x.id === id);
  if (!thing) return [w.x + Math.sin(w.turn) * 5, 1.4, w.z - Math.cos(w.turn) * 5];
  const asset = plan.assets[thing.asset];
  const where = whereIs(id, t, w);
  const face = faceOf(thing, asset, where);
  if (how === 'gone') {
    const [dx, dz] = [face[0] - w.x, face[2] - w.z];
    const far = Math.max(1, Math.hypot(dx, dz));
    const by = ASIDE * Math.tanh(Math.atan2(dx, Math.max(0.8, -dz)) / ASIDE);
    return [w.x + Math.sin(by) * far, face[1], w.z - Math.cos(by) * far];
  }
  // Whoever stands right in front of something wide looks at the part that is before them, and not along it to its middle.
  const half = widthOf(asset, where.tall, thing.look?.facing) / 2;
  const near = clamp((1.5 * half + 0.8 - Math.hypot(face[0] - w.x, face[2] - w.z)) / (half + 0.3));
  if (half < 0.6 || near <= 0 || asset?.eyes?.length) return face; // but whoever sits in it is what one looks at
  const k = near * near * (3 - 2 * near);
  return [mix(face[0], clamp(w.x, where.side - half * 0.9, where.side + half * 0.9), k), mix(face[1], clamp(1.05 * size, where.above, where.above + where.tall), k * 0.7), face[2]];
};
// Nobody bends the head further down than this, the eyes do the rest, and what is right below is seen in the lower part of the picture. There is no
// direction any more to what is right below the eyes, so there the body says where ahead is. And nobody has eyes at the back: what is behind the own
// shoulder isn't followed any further.
const LOWEST = 76 * RAD;
// close: what is right before somebody who sits, such as the handle of the door, is beside them all the same.
const steady = ([x, y, z], [ex, ey, ez], turn, close) => {
  const [dx, dz] = [x - ex, z - ez];
  const flat = Math.hypot(dx, dz);
  const by = flat > 1e-6 ? shortest(Math.atan2(dx, -dz) - turn) : 0;
  const a = turn + beforeOne(Math.abs(by)) * Math.sign(by) * (close ? gently((flat - 0.04) / 0.16) : gently((flat - 0.12) / 0.5));
  const far = Math.max(flat, (ey - y) / Math.tan(LOWEST), 0.05);
  return [ex + Math.sin(a) * far, y, ez - Math.cos(a) * far];
};
// How far the head goes to the side for something that is this far around: all the way up to 80 degrees, and for what is right behind not at all.
const beforeOne = (by) => { const most = 80 * RAD; return by < most ? by : most * (1 - gently((by - most) / (Math.PI - most))); };
// Which recordings belong to dealing with a thing. Only what fits its name, because a wrong sound is worse than none.
const named = (thing, asset) => { const words = [thing?.name, asset?.name, asset?.from?.name, asset?.from?.about].filter(Boolean).join(' '); return (list) => new RegExp(`\\b(${list})`, 'i').test(words); };
export const isCan = (thing, asset) => named(thing, asset)('can\\b|canister|jerry|bucket|gas|fuel|petrol|watering');
function soundsWith(thing, asset, what, t, until) {
  const is = named(thing, asset);
  const can = isCan(thing, asset);
  const list = can ? { take: [['can-handle', 0, 0.36], ['slosh-1', 0.62, 0.36]], give: [['can-touch', -0.05, 0.3], ['slosh-2', 0.1, 0.25]], put: [['can-touch', -0.02, 0.3]] }
    : is('key') ? { take: [['keys', 0, 0.3]], give: [['keys', 0, 0.25]], put: [['keys', 0, 0.25]] }
      : is('letter|paper|map\\b|photo|book|note|card') ? { take: [['paper', 0, 0.35]], give: [['paper', 0, 0.3]], put: [['paper', 0, 0.3]] }
        : is('bottle|glass|jar|cup|mug') ? { take: [['clink', 0, 0.25]], give: [['clink', 0, 0.2]], put: [['clink', 0, 0.25]] } : { put: [['thud-1', 0, 0.16]] };
  // Whatever runs out of something sounds the same, and only as long as it is tipped.
  if (what === 'pour') return [...(can ? [{ t: round(t - 0.45), name: 'can-touch', who: thing.id, loud: 0.3 }] : []), { t: round(t), name: 'pour', who: thing.id, loud: 0.35, lasts: round(until - t) }];
  return (list[what] ?? []).map(([name, after, loud]) => ({ t: round(t + after), name, who: thing.id, loud }));
}

// ---------- Any moment of it ----------
const tracked = (list, t, key) => { let v = 0; for (const a of list) if (a[key] !== undefined && t >= a.at) v = mix(v, a[key], a.over ? reachEase((t - a.at) / a.over) : 1); return v; };
// Where a hand that hangs has what it holds, about. The body knows it exactly, see body.js.
const hanging = (you, hand, w, shown = 0, beside = 0) => { const s = you.size; const out = hand === 'right' ? 1 : -1; const [ahead, side] = [(0.1 + 0.2 * shown) * s + 0.1 * (out > 0 ? w.armRight : w.armLeft), Math.max((0.27 + 0.05 * shown) * s, beside) * out]; return [w.x + Math.cos(w.turn) * side + Math.sin(w.turn) * ahead, 0.72 * s + w.bob, w.z + Math.sin(w.turn) * side - Math.cos(w.turn) * ahead]; };
// How far something is tipped in the hand that has it, in degrees, to its right with more than 0. And how far a 3D thing is turned there, as look.facing.
export const tiltAt = (hold, t) => tracked(hold.acts, t, 'tilt');
export const turnedAt = (hold, t) => tracked(hold.turns ?? [], t, 'turn');
// How much the hand gives way to the arm, from 0 to 1, so the wrist isn't bent too far, see encounter/body.js.
export const easedAt = (hold, t) => tracked(hold.acts, t, 'easy');
// How much it is held to the front while it hangs from the hand, so the one who carries it sees it.
export const shownAt = (hold, t) => tracked(hold.shows ?? [], t, 'shows');
// How much empty hands swing up to the front while somebody walks and doesn't look down.
export const swingsAt = (you, t) => tracked(you.swings ?? [], t, 'shows');
// Something wide between the front and the side of whoever has it in the hand: it goes around the knee and not through it. To the side that is up, away from the
// legs, and only then back, and to the front it is the other way round. front, side: [x, y, z]. k: how far it is on its way to the side, in time. out: 1 for the
// right hand and -1 for the left one. Each of these is [begins, how long it takes].
const PAST = { up: [0, 0.8], aside: [0, 0.48], back: [0.22, 0.75] };
function pastTheKnee(front, side, k, w, { size, out }) {
  const [up, aside, back] = [PAST.up, PAST.aside, PAST.back].map(([begins, takes]) => gently((k - begins) / takes));
  const [cos, sin, arc] = [Math.cos(w.turn), Math.sin(w.turn), Math.sin(Math.PI * clamp(k))];
  const [x, z] = [side[0] - front[0], side[2] - front[2]];
  const [right, ahead] = [(x * cos + z * sin) * aside + 0.02 * size * arc * out, (x * sin - z * cos) * back];
  // From the ground it comes up a little sooner than the body does, or it would be pulled through the grass.
  const low = clamp((0.6 * size - front[1]) / (0.15 * size));
  return [front[0] + cos * right + sin * ahead, mix(front[1], low ? Math.max(front[1], side[1]) : side[1], up) + 0.06 * size * low * arc, front[2] + sin * right - cos * ahead];
}
// How a 3D thing is turned in the hand of somebody whose body looks there, as look.facing. It turns with the hand, and back only when nobody has it any more.
export const facesAt = (hold, t, turn) => hold.own + (hold.facing + turnedAt(hold, t) - turn / RAD - hold.own) * takenAt(hold, t)[0];
// How much of its way beside the legs it has come: { beside, before }. As long as it is before them it is 0 and 0, and when it hangs 1 and 0. On the way there it
// stays before the knee at first, and it is beside the leg before it comes back.
export function besideAt(hold, t) {
  const i = hold.acts.findLastIndex((a) => t >= a.at);
  if (i < 0) return { beside: 0, before: 0 };
  const [was, now] = [hold.acts[i - 1]?.to === 'hang', hold.acts[i].to === 'hang'];
  if (was === now) return { beside: now ? 1 : 0, before: 0 };
  const k = clamp((t - hold.acts[i].at) / hold.acts[i].over);
  const way = now ? k : 1 - k;
  return { beside: gently(way / 0.3), before: gently(way / 0.1) * (1 - gently((way - 0.22) / 0.2)) };
}
// The hold of a thing at a moment, and where its grip is by then. free: the point of the hand that it hangs from, when somebody knows it better.
export function holdAt(you, id, t) { return you.holds.findLast((h) => h.thing === id && t >= h.from) ?? null; }
export function gripAt(you, hold, t, w, free = hanging(you, hold.hand, w, shownAt(hold, t), besideLeg(hold, you.size))) {
  let p = hold.spot;
  let was = null;
  for (const a of hold.acts) {
    if (t < a.at) break;
    const u = reachEase((t - a.at) / a.over);
    const goal = a.to === 'hang' ? free : a.to;
    const hung = was === 'hang';
    was = a.to;
    if (hold.wide && hung !== (a.to === 'hang')) { const k = (t - a.at) / a.over; const it = { size: you.size, out: hold.hand === 'right' ? 1 : -1 }; p = hung ? pastTheKnee(goal, p, 1 - k, w, it) : pastTheKnee(p, goal, k, w, it); continue; }
    p = p.map((v, i) => mix(v, goal[i], u));
    // Out of the front to the side it goes around the own knee.
    const aside = a.to === 'hang' ? 0.13 * you.size * Math.sin(Math.PI * u) * (hold.hand === 'right' ? 1 : -1) : 0;
    if (aside) p = [p[0] + Math.cos(w.turn) * aside, p[1], p[2] + Math.sin(w.turn) * aside];
  }
  return p;
}
// Where a thing is while it is held, and after that: { side, far, above, held }. Nothing when the scene has it where it always was.
function heldAt(you, id, t, w, things) {
  const h = holdAt(you, id, t);
  if (!h) return null;
  if (h.to !== undefined && t >= h.to && h.then) { const { since, ...then } = h.then; return withThem(then, since, t, (who) => things.find((x) => x.id === who)); }
  const [x, y, z] = gripAt(you, h, h.to === undefined ? t : Math.min(t, h.to), w);
  return { side: x - h.grip.side, above: y - h.grip.above, far: -z, held: h.hand, hold: h };
}

// Every value as the middle of those around it, the nearest ones the most. far: how many to each side. The first and the last one stay as they are.
const softened = (list, far) => list.map((_, i) => { const n = Math.min(far, i, list.length - 1 - i); let [sum, all] = [0, 0]; for (let k = -n; k <= n; k += 1) { const share = (1 + Math.cos((Math.PI * k) / (far + 1))) / 2; sum += list[i + k] * share; all += share; } return sum / all; });
// Where somebody looks, without any jerk of the head: every moment is the middle of the third of a second around it, and where the head would fly
// around it is the middle of more than a second. It is worked out once, 30 times a second, and what lies between is read from there.
function calmLooks(lookAt, seconds, ends, older) { // older: see planOf
  const EVERY = 1 / 30;
  const FAST = (older ? 150 : 60) * RAD * EVERY; // so far somebody turns the head from one of these moments to the next
  const MOST = 126 * RAD * EVERY; // and never further than that. For more than a quarter of a circle the head takes its time, also when the feet are quicker
  const REST = 5 * RAD; // in a second
  const n = Math.ceil(seconds / EVERY) + 2;
  let lists = null;
  const work = () => {
    const [yaw, pitch] = [new Float64Array(n), new Float64Array(n)];
    for (let i = 0; i < n; i += 1) { const l = lookAt(i * EVERY); yaw[i] = i ? yaw[i - 1] + shortest(l.yaw - yaw[i - 1]) : l.yaw; pitch[i] = l.pitch; }
    const [near, wide] = [5, 20].map((far) => [yaw, pitch].map((list) => softened(list, far)));
    const fast = yaw.map((_, i) => (i ? gently((Math.hypot(near[0][i] - near[0][i - 1], near[1][i] - near[1][i - 1]) - FAST) / FAST) : 0));
    const much = softened(fast.map((_, i) => { let most = 0; for (let k = Math.max(0, i - 18); k <= Math.min(n - 1, i + 18); k += 1) most = Math.max(most, fast[k]); return most; }), 14);
    much[0] = 0;
    const both = (calm) => near.map((list, q) => list.map((v, i) => mix(v, calm[q][i], much[i])));
    // Where that is still too fast, because somebody looks at what stands behind their shoulder, the head comes after it as fast as it may, and is there later.
    const slowly = (all) => {
      const held = all.map((list) => Float64Array.from(list));
      const late = new Float64Array(n);
      for (let i = 1; i < n; i += 1) {
        const by = held.map((list, q) => all[q][i] - list[i - 1]);
        const k = Math.min(1, MOST / Math.max(1e-9, Math.hypot(...by)));
        if (k < 1) held.forEach((list, q) => { list[i] = list[i - 1] + by[q] * k; });
        late[i] = k < 1 ? 1 : 0;
      }
      if (!late.includes(1)) return all;
      const there = softened(late.map((_, i) => (late.subarray(Math.max(0, i - 12), i + 13).includes(1) ? 1 : 0)), 8);
      there[0] = 0;
      return held.map((list, q) => { const round = softened(list, 10); return all[q].map((v, i) => mix(v, mix(list[i], round[i], Math.min(1, i / 10)), there[i])); });
    };
    const atRest = (all) => Math.hypot(...all.map((list) => list[end] - list[end - 1])) < REST * EVERY;
    const all = both(wide);
    // The next scene begins with the look in which this one ends. When its length was set before, and the head would still turn there, it is at rest by then.
    const end = Math.min(n - 1, Math.round(ends / EVERY));
    if (older) return all;
    const calm = atRest(all) ? all : both([yaw, pitch].map((list) => [...softened(list.slice(0, end + 1), 20), ...list.slice(end + 1)]));
    const slow = slowly(calm);
    return atRest(slow) ? slow : calm;
  };
  return (t) => {
    lists ??= work();
    const x = clamp(t / EVERY, 0, n - 1.001);
    const i = Math.floor(x);
    const u = x - i;
    const [yaw, pitch] = lists.map((l) => { const [a, b, c, d] = [l[Math.max(0, i - 1)], l[i], l[i + 1], l[Math.min(n - 1, i + 2)]]; return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a))); });
    return { yaw, pitch };
  };
}

const LANDS = 1; // seconds
// The scene after this one is there already, and begins a little elsewhere than this one would end by itself, see lands above. How much of the way there is done at
// a moment, from 0 to 1.
export const landing = (plan, t) => gently((t - plan.seconds) / Math.min(LANDS, plan.seconds / 2) + 1);

// How much the head sways while somebody walks and breathes. camera.much: 1 is as calm as somebody sees it who is there, because the eyes even most of it out. With
// more of it a film looks as if it came from a camera in the hand. It is the same in all scenes of a film, and it goes by the time of the film, so nothing
// jumps where one scene goes on from the other. In the first moment of a film the head is held as ever, so an opening picture that somebody said yes to stays.
// Gives by how much it turns further at a moment than a calm one, in radians, or null.
const HELD = planWalk({ walks: [], seconds: 1 }).at(0);
const STEADY = 1.5; // seconds
function swayOf(plan, walk) {
  const much = plan.camera.much ?? 1;
  if (much === 1) return () => null;
  // Whoever looks after somebody who drives away stands there quite still.
  const rests = much > 1 ? plan.things.find((x) => x.drive)?.drive.from ?? Infinity : Infinity;
  return (t) => {
    const by = (much - 1) * (1 - gently((t - rests) / STEADY));
    const w = walk.at(t);
    return by ? { yaw: by * (w.yaw - HELD.yaw), nod: by * (w.nod - HELD.nod), roll: by * (w.roll - HELD.roll) } : null;
  };
}

const known = new WeakMap(); // the told story -> its functions
// plan: from planOf, with camera.kind 'you'. Gives, for any moment:
//   eyes(t)     from where it is seen, as eyesAt in moves.js says it
//   body(t)     what body.js needs: { t, walk, look, crouch, lean, wave, touch }
//   where(id, t)  where a thing is that the viewer deals with, or nothing
export function youOf(plan) {
  const { you } = plan;
  if (known.has(you)) return known.get(you);
  if (you.led) { const all = ledBody(plan); known.set(you, all); return all; }
  const seconds = Math.max(plan.seconds, you.seconds) + 1;
  const walk = planWalk({ walks: you.walks, turns: you.turns, seconds, tall: you.tall, gentle: true, since: you.since, runs: you.runs });
  const start = you.walks.length ? [0, 0] : you.start; // without a way, the walk itself has no place
  const find = finder(plan, you.size, (id, t, w) => { const thing = plan.things.find((x) => x.id === id); return { ...placeOf(plan, thing, t), ...heldAt(you, id, t, w, plan.things) }; });
  let from = null; // for whom it is asked: where the eyes are, and how the body stands
  const looks = planLooks(you.looks.map((l, i) => (Array.isArray(l.to) ? { ...l, to: `at:${i}`, is: l.to } : l)), (to, t) => steady(find(to.startsWith('at:') ? you.looks[Number(to.slice(3))].to : to, t, from.walk), from.eye, from.walk.ahead ?? from.walk.turn, from.walk.sits));
  const stands = (t) => { const w = walk.at(t); return start[0] || start[1] ? { ...w, x: w.x + start[0], z: w.z + start[1], right: moved(w.right, start), left: moved(w.left, start) } : w; };
  const middle = centre(plan.view) / RAD;
  // In their own car they sit, until they have got out of it.
  const { car } = you;
  const ride = car && !car.out ? rideOf({ car, view: plan.view, look: { yaw: 0, pitch: centre(plan.view) }, life: stands(-(you.since ?? 0) / (you.runs ?? 1)), ...(car.leaves && { from: car.leaves.at, seconds: car.leaves.seconds, there: stands(car.leaves.at) }) }) : null;
  // Whoever sits there and wants to see something better bends to the window beside them, see closer above.
  const nears = you.back.some((b) => b.near) ? (t) => tracked(you.back, t, 'near') : null;
  const at0 = (t) => {
    if (!ride || t >= ride.until) return stands(t);
    const w = ride.at(t, stands(t));
    const by = (nears?.(t) ?? 0) * (car.mirrored ? -1 : 1);
    return by ? { ...w, tilt: w.tilt + CLOSER.tilt * RAD * by, twist: w.twist + CLOSER.twist * RAD * by } : w;
  };
  const bent = (t) => [tracked(you.back, t, 'crouch'), tracked(you.back, t, 'lean') + (ride?.lean(t) ?? 0)];
  // Where the eyes are depends on where they look, because the head turns around the neck. After three rounds nothing changes any more.
  const lookAt = (t) => {
    const [w, [crouch, lean]] = [at0(t), bent(t)];
    let [eye, look] = [[w.x, (BODY.eye - 0.5 * crouch) * you.size, w.z], null];
    for (let i = 0; i < 3; i += 1) { from = { eye, walk: w }; look = looks(t, eye, w.ahead ?? w.turn); eye = postureOf({ walk: w, look, crouch, lean, size: you.size }).eye; }
    return look;
  };
  const calm = calmLooks(lookAt, seconds, plan.seconds, plan.older);
  let further = null; // so much further they look at the end than by themselves
  const looksThen = (t) => {
    const look = calm(t);
    const much = you.lands ? landing(plan, t) : 0;
    if (!much) return look;
    if (!further) {
      const [end, w] = [calm(plan.seconds), at0(plan.seconds)];
      further = { yaw: shortest(you.lands.yaw * RAD - w.turn - (end.yaw - (w.ahead ?? w.turn))), pitch: you.lands.pitch * RAD - end.pitch };
    }
    return { yaw: look.yaw + further.yaw * much, pitch: look.pitch + further.pitch * much };
  };
  let last = null;
  const body = (t) => {
    if (last?.t === t) return last;
    const [crouch, lean] = bent(t);
    const w = at0(t);
    return (last = { t, walk: w, look: looksThen(t), crouch, lean, ...(ride && t < ride.until && { hands: ride.hands(t, w) }) });
  };
  const more = swayOf(plan, walk);
  // sways: false gives where they look, without how the head sways meanwhile.
  const eyes = (t, sways = true) => {
    const now = body(t);
    const by = sways ? more(t) : null;
    const { eye: [x, y, z], yaw, pitch, roll } = postureOf({ ...now, ...(by && { look: { yaw: now.look.yaw + by.yaw, pitch: now.look.pitch + by.nod } }), size: you.size });
    return { x, y: y - plan.view.eye, z: -z, yaw: yaw / RAD, pitch: pitch / RAD - middle, roll: -(roll + (by?.roll ?? 0)) / RAD };
  };
  // A flat thing leans back a little for whoever looks down at it, so its handle is where it is seen in the moment in which the hand gets there, and
  // in the moment in which the hand lets it go.
  const handle = (h, where, t) => {
    const b = body(t);
    const p = leaned(h.grip, leansBack({ above: 0, tall: h.tall, who: h.who, ...where }, postureOf({ ...b, size: you.size }).eye, b.walk));
    return [where.side + p[0], (where.above ?? 0) + p[1], -where.far + p[2]];
  };
  const holds = you.holds.map((h) => (!h.flat ? h : { ...h, ...(h.from >= 0 && { spot: handle(h, h.stood, h.from) }), ...(h.then && { acts: [...h.acts.slice(0, -1), { ...h.acts.at(-1), to: handle(h, h.then, h.to) }] }) }));
  const own = { ...you, holds };
  // Their car is built to be seen from its seat and from right beside it, so from further away only its shadow is there. near: whether they are that close.
  const beside = car && outside(car);
  const carOf = (t) => {
    if (!car) return null;
    const w = stands(t);
    return { at: car.at, size: car.size, mirrored: car.mirrored, open: ride ? ride.open(t) : OPEN, pull: ride ? ride.pull(t) : 0, near: (!!ride && t < ride.until) || Math.hypot(w.x - beside[0], w.z - beside[1]) < CLOSE * car.size };
  };
  const all = { you: own, walk, body, eyes, where: (id, t) => heldAt(own, id, t, body(t).walk, plan.things), steps: [...(ride?.steps ?? []).map((x) => ({ ...x, t: round(x.t) })), ...walk.landings.map(({ time, right, x, z }) => ({ t: round(time), right, side: round(x + start[0]), far: round(-z - start[1]) }))], car: carOf };
  known.set(you, all);
  return all;
}
const moved = (foot, [x, z]) => ({ ...foot, x: foot.x + x, z: foot.z + z });

// How a scene ends, for the one that goes on from there: where the viewer stands and looks, what is in their hands, and what they have moved.
export function endsOf(plan) {
  const { walk: w, look } = youOf(plan).body(plan.seconds);
  return { start: { side: round(w.x), far: round(-w.z), turn: round(shortest(w.turn) / RAD), yaw: round(shortest(look.yaw - (w.ahead ?? w.turn)) / RAD), pitch: round(look.pitch / RAD), since: round(filmTime(plan.you, plan.seconds)) }, ...plan.you.ends, ...(plan.you.car && { car: { side: plan.you.car.mirrored ? 'left' : 'right', ...((plan.you.car.out || plan.you.car.leaves) && { out: true }) } }) };
}

// ---------- For everybody who asks ----------
export const isYou = (plan) => ['you', 'led'].includes(plan?.camera?.kind) && !!plan.you?.looks;
// Where the viewer's own car stands at a moment, how far its door is open and its handle pulled, in degrees: { at, size, mirrored, open, pull }.
export const carAt = (plan, t) => (!plan?.you?.car ? null : isYou(plan) ? youOf(plan).car(t) : { open: 0, pull: 0, near: true, ...plan.you.car });
// From where everything is seen, whatever kind of camera it is.
export const eyesOf = (plan, t, shown = null) => (isYou(plan) ? youOf(plan).eyes(t) : plan.camera?.kind === 'led' ? ledEyes(plan, t) : eyesAt(plan.camera, t, plan.seconds, shown));
// Whether the scene goes along with the camera of a film, see along.js.
export const goesAlong = (plan) => plan?.camera?.kind === 'film' && !!plan.camera.eyes;
// Where a thing is, also while the viewer has it.
export function whereOf(plan, thing, t) {
  const where = placeOf(plan, thing, t);
  const more = isYou(plan) && plan.you.holds.some((h) => h.thing === thing.id) ? youOf(plan).where(thing.id, t) : null;
  if (!more) return where;
  const { by, ...own } = where; // who had it before
  return { ...own, goes: null, ...more };
}
// Where the scene has it: at its own spot, or with somebody who has it in their hand since the scene before.
const placeOf = (plan, thing, t) => { const where = thingAt(thing, t); return thing.by ? withThem({ ...where, by: thing.by }, 0, t, (who) => plan.things.find((x) => x.id === who)) : where; };

// ---------- Somebody who was given something ----------
// Only a character has a hand for it. A flat picture can't move its arm, so there it hangs right before the picture, where a hand would be. A 3D figure
// and a flat picture with joints take it with their own hand, see takesAt and figures.js, and the numbers here say about where that hand is afterwards.
const hasHands = (asset) => (asset?.kind === 'model' ? !!asset.figure?.can?.reach : asset?.from?.type === 'character');
// Where a 3D figure carries something: so far aside, high and, when that is a flat picture, in front of its leg, which would cut through it otherwise.
// Parts of its height.
export const CARRY = { aside: 0.155, high: 0.43, before: 0.12 };
// from: where it is handed over. hand: the one of the viewer. spot: the point of the picture that somebody has clicked. flat: what it gets is a picture.
// Gives { at, hand }: where its grip is then, and whether they have it in their own right or left hand.
function atTheirSide(thing, asset, where, { grip, flat, from, hand, spot, t, eye }) {
  const { side, far, above, tall } = where;
  const solid = asset.kind === 'model';
  // Sideways, to their own left for a 3D figure and to the right in the picture for a flat one, which turns to the viewer.
  const [x, z] = solid ? [Math.cos(facingAt(thing, t) * RAD), -Math.sin(facingAt(thing, t) * RAD)] : [Math.cos(turnsTo(where, eye)), Math.sin(turnsTo(where, eye))];
  const by = (from[0] - side) * x + (from[2] + far) * z;
  const joints = !solid && asset.joints;
  const flip = joints ? Math.sign(flippedAt(turnsOver(thing, joints.turn), t)) : 1;
  const arm = joints && handFor(joints, (Math.abs(by) > 0.04 * tall ? by : hand === 'right' ? 1 : -1) * flip);
  if (arm && !spot) {
    const [W, H] = [asset.width || 1, asset.height || 1];
    const inPoints = ([u, v]) => [u * W, v * H];
    const foot = asset.foot ?? { x: 0.5, y: 1 };
    const metre = tall / Math.max(1e-3, (foot.y - asset.box[1]) * H);
    const [s, l] = arm.limb.split(' ');
    const [across, up] = hangingAt(joints[s][l].map(inPoints), { neck: inPoints(joints.neck), turn: joints.turn }, inPoints([foot.x, foot.y]));
    return { at: [side + x * across * flip * metre, above + Math.max(up * metre, grip.above), -far + z * across * flip * metre], hand: arm.hand };
  }
  const out = Math.abs(by) > 0.04 * tall ? Math.sign(by) : solid ? -1 : hand === 'right' ? 1 : -1;
  const own = out > 0 ? 'left' : 'right'; // somebody who looks at the viewer has their left hand on the right
  if (spot && !solid) return { at: [spot[0], spot[1], spot[2] + 0.03], hand: own };
  // A flat one has it a little behind the picture, so its hand is seen in front of it, as when fingers are closed around something.
  const [aside, back] = [out * (solid ? CARRY.aside * tall : 0.42 * widthOf(asset, tall)), solid ? (flat ? -CARRY.before * tall : 0) : 0.03];
  return { at: [side + x * aside + z * back, Math.max(above + (solid ? CARRY.high : 0.45) * tall, grip.above), -far + z * aside - x * back], hand: own };
}
// Whoever has something takes it along wherever they go, and is not gone without it. where: with by, as it is at the moment since. whoIs: id -> them.
function withThem(where, since, t, whoIs) {
  const who = where.by && whoIs(where.by.who);
  if (!who) return where;
  const [a, b] = [thingAt(who, since), thingAt(who, t)];
  return { ...where, side: where.side + b.side - a.side, far: where.far + b.far - a.far, seen: Math.min(where.seen ?? 1, seenAt(who, t)) };
}
// A point to look at so that somebody's face and what they have in their hand are both in the picture. The face counts more. All of them [x, y, z].
function bothOf(eye, face, thing) {
  const away = Math.hypot(face[0] - eye[0], face[2] - eye[2]) || 1;
  const [high, low] = [face, thing].map((p) => Math.atan2(eye[1] - p[1], away));
  const down = Math.min(high + 0.4 * Math.max(0, low - high), high + 19 * RAD);
  return [mix(face[0], thing[0], 0.3), eye[1] - Math.tan(down) * away, mix(face[2], thing[2], 0.3)];
}
// What the hands of a 3D figure do at a moment because of what it was given: { left, right }, each { grip, much, to, has, flat, thing }. The arm goes out to
// the point to, as much as that says, the hand closes around the thing in the moment in which the viewer lets go, and then the arm goes down with it. has:
// how far it has it at its side.
export function takesAt(plan, id, t) {
  const hands = {};
  const flat = (thing) => plan.assets[plan.things.find((x) => x.id === thing)?.asset]?.kind !== 'model';
  for (const x of plan.things) if (x.by?.who === id) hands[x.by.hand] = { grip: 0.9, much: 0, has: 1, flat: flat(x.id), thing: x.id };
  for (const h of isYou(plan) ? plan.you.holds : []) {
    const had = Object.keys(hands).find((hand) => hands[hand].thing === h.thing);
    if (had && t >= h.from) hands[had] = { ...hands[had], grip: 0.9 * (1 - gently((t - h.from) / 0.3)), has: 1 - gently((t - h.from) / 0.8) }; // the viewer has taken it back
    if (h.then?.by?.who !== id) continue;
    const { at: given } = h.acts.at(-1);
    if (t < given - 1.05) continue;
    const has = gently((t - given - 0.25) / 1);
    hands[h.then.by.hand] = { grip: 0.9 * gently((t - given + 0.12) / 0.24), much: gently((t - given + 1.05) / 0.9) - has, to: h.acts.at(-2).to, has, flat: flat(h.thing), thing: h.thing };
  }
  return hands;
}
