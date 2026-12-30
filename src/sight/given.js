// Where somebody's own flat pictures should be seen in a scene, in a clip and in a finished film, so that alike.js can compare them with what is there. It is
// worked out from the scene, see public/composite/seen.js, and nothing is drawn or guessed for it.
//
//   a scene that the app draws      every moment is known
//   a clip of the video AI          only its first picture is known. From there on every picture is followed as long as it can be
//
// A 3D file is another thing from every side, and the pictures of a movement are many different ones, so those are left out. So is whatever somebody has in
// their hand: nobody knows to a hair where that is, and the hand is in front of it.
import path from 'node:path';
import { widthOf } from '../../public/composite/moves.js';
import { planOf } from '../../public/composite/plan.js';
import { cornersAt, openings, pointsAt, rootedAt, turnedPart, withinPicture } from '../../public/composite/seen.js';
import { layersIn } from '../../public/composite/towards.js';
import { holdAt, isYou, whereOf } from '../../public/composite/you.js';
import { boxOf } from '../animate/knows.js';
import { leaves } from '../animate/words.js';
import { listProfiles } from '../library.js';
import { kitDir } from '../shelf.js';
import * as store from '../storage.js';
import { FOLLOWED, RATE } from './alike.js';

const PART = 0.55; // how much of a picture has to be within the scene
const CLOSE = 0.4; // and of whoever sits in a vehicle, when the viewer stands so close that hardly anything else is seen
const HANDS = new Set(['take', 'give', 'open', 'pour', 'shut', 'put', 'touch', 'wave', 'back', 'out']); // while the viewer does this, a hand of theirs may be in front of it
const EDGE = 0.08; // seconds around the place where two scenes meet, in which it is not sure which of them is seen
const short = (corners) => corners.map((p) => p.map((v) => Math.round(v * 1e5) / 1e5));

const pictureOf = (asset) => asset.shown ?? asset.whole ?? asset.original?.[0]?.file ?? null;
// What it is called: like whoever it belongs to. A picture that the app has put together out of two of them has a name of its own, such as "Pip in the old cart".
const nameOf = (asset, thing) => (asset.joined && asset.name) || (asset.from?.name ?? thing.name);
// The flat pictures of a scene that can be compared: [{ thing, asset, file, eyes }].
function flatIn(project, plan) {
  return plan.things.flatMap((thing) => {
    const asset = plan.assets[thing.asset];
    const file = asset?.kind === 'picture' && pictureOf(asset);
    return file ? [{ thing, asset, file: path.join(kitDir(store.projectDir(project.id), asset.id), file), eyes: openings(asset) }] : [];
  });
}

// Whether somebody has it in their hand at that moment. A hold without an end lasts until the scene is over.
const inHand = (plan, thing, t) => { const hold = isYou(plan) && holdAt(plan.you, thing.id, t); return (!!hold && !(hold.to <= t)) || !!whereOf(plan, thing, t).by; };

// The wheels of what drives are no longer turned as in its picture, so they are left out, with a little of what is around them: the body moves up and down there.
const AROUND = Array.from({ length: 12 }, (_, i) => [Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)]);
function turned(plan, thing, t) {
  const { wheels, width, height } = plan.assets[thing.asset];
  if (!wheels?.length || !whereOf(plan, thing, t).rolled) return [];
  const each = wheels.map(({ x, y, r }) => pointsAt(plan, thing, t, AROUND.map(([a, b]) => [x + (1.2 * a * r * height) / width, y + 1.2 * b * r])));
  return each.filter((all) => all?.every(Boolean)).map((all) => all.map((p) => [p.x, p.y]));
}

// What stands in front of it at that moment: { front, unsure }. front: the corners of everything of which the app knows where it is. unsure: whether there may
// be something else as well, such as a hand of the viewer, the door of their car, or a piece of the place that stands in front. alone: this is about whoever sits
// in it, see sitting().
function inFront(plan, thing, t, corners, { alone = false } = {}) {
  const own = boxOf(plan, thing, t);
  const edges = (all) => [0, 1].flatMap((k) => [Math.min(...all.map((p) => p[k])), Math.max(...all.map((p) => p[k]))]);
  const [left, right, top, bottom] = edges(corners);
  const meets = (all) => { const [a, b, c, d] = edges(all); return a < right && b > left && c < bottom && d > top; };
  // And whoever sits in it is turned towards a viewer who stands beside it, so there it isn't as in the picture either.
  const aside = alone ? null : turnedPart(plan, thing, t);
  const front = [...(alone ? [] : turned(plan, thing, t)), ...(aside ? [aside] : [])];
  for (const x of plan.things) {
    const box = x.id !== thing.id && boxOf(plan, x, t);
    if (!box || (own && box.away > own.away - 0.02)) continue;
    const held = inHand(plan, x, t);
    const [wide, high] = [box.right - box.left, box.bottom - box.top];
    const by = held ? 0.4 : 0.15; // nobody knows to a hair how a 3D file stands there, or what is in a hand
    const around = [[box.left - by * wide, box.top - by * high], [box.right + by * wide, box.top - by * high], [box.right + by * wide, box.bottom + by * high], [box.left - by * wide, box.bottom + by * high]];
    const its = cornersAt(plan, x, t); // some of them are behind a viewer who stands right before it
    front.push(held ? [...around.slice(0, 2), [box.right + by * wide, 2], [box.left - by * wide, 2]] : its?.every(Boolean) ? its : around); // the arm is below it
  }
  // What stands at the place by itself, such as a bush beside the road.
  const rooted = rootedAt(plan, t).filter((x) => !own || x.away < own.away);
  front.push(...rooted.flatMap((x) => (x.corners ? [x.corners] : [])));
  // Behind the top of the hill the ground comes in front of it, from its front end on.
  const where = whereOf(plan, thing, t);
  const over = typeof thing.drive?.top === 'number' && where.way > thing.drive.top - widthOf(plan.assets[thing.asset], where.tall) / 2;
  const [, stands] = leaves(plan) ?? [];
  const busy = plan.you?.does?.some((d) => HANDS.has(d.what) && t > d.from - 0.3 && t < d.to + 0.3);
  return { front: front.filter((c) => c.every(Boolean) && meets(c)).map(short), unsure: !!(busy || over || t < stands || own?.near || rooted.some((x) => !x.corners) || plan.front?.some((f) => own && f.far < own.away)) };
}

// Whoever sits in a vehicle is compared as a part of the picture of both of them, as long as that is seen and they are in it as it shows them. A viewer who stands
// beside it sees them turned, see towards.js, or so large that most of the vehicle is outside of the picture. Then they are compared on their own.
// Gives { who, in, cut, front, face, neck, box }, all of it in parts of the picture of both, or null when nobody sits in it:
//   who, in   their file and the one of the vehicle, each { file, rows }, and cut, front and neck, see layersIn       box   the part in which they are seen
//   face      how far to the right the middle of their face is
function sitting(project, asset) {
  const at = layersIn(asset);
  if (!at) return null;
  const [who, ride] = ['who', 'in'].map((part) => ({ file: path.join(kitDir(store.projectDir(project.id), asset.id), asset.layers[part].file), rows: at[part] }));
  return { who, in: ride, cut: at.cut, front: at.front, face: at.face[0], neck: at.neck, box: at.box };
}
const outline = ([left, top, right, bottom]) => [[left, top], [right, top], [right, bottom], [left, bottom]];

// scenes: [{ scene, from, to, made }] in seconds of the file. made: whether the video AI filmed it, so that only its beginning is known. begins: the second of
// the scene with which the clip begins. Gives { rate, all: [{ asset, name, sort, made, file, eyes, at }] } for measure() in index.js, or null when there is
// nothing to compare. at: [[which moment, the four corners or null, the corners of whatever is in front of it, true when there may be more], ...], see look()
// in scripts/sight/alike.py. Whoever sits in a vehicle has a row of their own for the moments in which they are compared on their own. It says in aboard in which
// picture they sit, and in seated how. There the corners are those of its box, and after the others come the ones where that box is on the vehicle itself.
export function givenIn(project, scenes, { rate = RATE } = {}) {
  const all = new Map();
  for (const { scene, from = 0, to, made = false, begins = 0 } of scenes) {
    if (!scene.composite) continue;
    const plan = planOf(project, scene.composite);
    const moments = [];
    for (let n = Math.ceil((from + (from > 0 ? EDGE : 0)) * rate - 1e-6); n / rate < to - EDGE; n += 1) moments.push(n);
    for (const { thing, asset, file, eyes } of flatIn(project, plan)) {
      const key = `${asset.id} ${made}`;
      const one = all.get(key) ?? { asset: asset.id, name: nameOf(asset, thing), sort: asset.from?.type ?? 'prop', made, file, eyes, at: [] };
      moments.forEach((n, i) => {
        const t = begins + n / rate - from;
        if (made && i) { if (one.at.length) one.at.push([n, null]); return; }
        const corners = inHand(plan, thing, t) ? null : cornersAt(plan, thing, t);
        if (corners?.every(Boolean) && withinPicture(corners) >= PART) { const { front, unsure } = inFront(plan, thing, t, corners); one.at.push([n, short(corners), front, unsure]); }
      });
      if (one.at.length) all.set(key, one);
      const seated = made ? null : sitting(project, asset);
      if (!seated) continue;
      const { profile, asset: own } = asset.joined.who;
      const them = all.get(`${asset.id} who`) ?? { asset: own, name: listProfiles().find((p) => p.id === profile)?.name ?? `whoever sits in ${nameOf(asset, thing)}`, sort: 'character', made, aboard: asset.id, file, eyes, seated, at: [] };
      const both = new Set(one.at.map(([n]) => n));
      for (const n of moments) {
        const t = begins + n / rate - from;
        if (inHand(plan, thing, t) || (both.has(n) && !turnedPart(plan, thing, t))) continue;
        const [here, flat] = [true, false].map((is) => (pointsAt(plan, thing, t, outline(seated.box), 9 / 16, { seated: is }) ?? [null]).map((p) => p && [p.x, p.y]));
        if (![...here, ...flat].every(Boolean) || withinPicture(here) < CLOSE) continue;
        const { front, unsure } = inFront(plan, thing, t, here, { alone: true });
        them.at.push([n, short(here), front, unsure, short(flat)]);
      }
      if (them.at.length) all.set(`${asset.id} who`, them);
    }
  }
  return all.size ? { rate, all: [...all.values()] } : null;
}

// ---------- Clips of the video AI ----------
// What such a clip has to know about the scene that it begins with, because that scene is gone afterwards: { asset, name, sort, eyes, corners, front, unsure,
// from } for everybody and everything in its first picture. from: the file, which the caller brings along.
export function givenAtFirst(project, scene, at) {
  const plan = planOf(project, scene);
  return flatIn(project, plan).flatMap(({ thing, asset, file, eyes }) => {
    const corners = inHand(plan, thing, at) ? null : cornersAt(plan, thing, at);
    if (!corners?.every(Boolean) || withinPicture(corners) < PART) return [];
    const { front, unsure } = inFront(plan, thing, at, corners);
    return [{ asset: asset.id, name: nameOf(asset, thing), sort: asset.from?.type ?? 'prop', eyes, corners: short(corners), front, unsure, from: file }];
  });
}
// The same as givenIn, for one clip. given: what givenAtFirst gave, with file instead of from. dir: the folder of these files.
export function givenInClip(given, seconds, dir) {
  if (!given?.length || !(seconds > 0)) return null;
  const many = Math.max(1, Math.ceil((seconds - EDGE) * FOLLOWED));
  return { rate: FOLLOWED, all: given.map(({ asset, name, sort, eyes, corners, front, unsure, file }) => ({
    asset, name, sort, made: true, file: path.join(dir, file), eyes, at: Array.from({ length: many }, (_, n) => (n ? [n, null] : [0, corners, front, unsure])),
  })) };
}
