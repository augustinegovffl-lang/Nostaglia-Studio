// A scene that somebody has put together from their own files, told in words, so that the video model can film it. Everything that is said here is
// read off from where everything stands and how it goes, see public/composite/plan.js. Nothing is made up, and what the app doesn't know, such as the
// look on a face in a flat picture, is left to the picture: "as in the first picture".
//
// It gives what the scene editor needs for a scene, see src/direct.js: visual (the first picture, with the names of the library), motion (what
// happens, in words that a video model knows) and direct (how it is acted, and what the viewer does).
import { facingAt, focal, seenAt, thingAt, toPictureFrom, highAt, widthOf } from '../../public/composite/moves.js';
import { planOf } from '../../public/composite/plan.js';
import { eyesOf, isYou, whereOf } from '../../public/composite/you.js';
import { cleanDirect } from '../../public/scene-words.js';
import { OPENS, stepsOf } from './steps.js';

const ASPECT = 9 / 16;
const WENT = 0.3; // metres: whoever goes less than that stays where they are
const TALL = 1.35; // metres a second for each metre that somebody is tall: faster than that nobody walks, see check.js

const kindOf = (kit, thing) => kit?.[thing.asset]?.from?.type ?? 'prop';
export const nameOf = (kit, thing) => kit?.[thing.asset]?.from?.name ?? thing.name;
const capital = (t) => t[0].toUpperCase() + t.slice(1);

// ---------- What somebody does ----------
// What a movement of a 3D file is called says what it shows, when it is one of these. Anything else, such as "Take 001", says nothing.
//   [the name, what is said about it, the choice of the scene editor that means the same]
const DOES = [
  [/\bwav(e|es|ing)\b/i, 'waves with one hand', 'wave'], [/\bnod/i, 'nods slowly', 'nod'], [/\breach/i, 'reaches one hand out towards the camera', 'reach'], [/\bpoint/i, 'points at something further away', 'points'],
  [/\bjump/i, 'jumps', 'jumps'], [/\bkneel|crouch/i, 'kneels down', null], [/\bdanc/i, 'dances', null], [/\bclap/i, 'claps', null], [/\bbow(s|ing)?\b/i, 'bows', null], [/\bcheer/i, 'cheers with both arms up', null],
  [/\bsteering wheel|\bdriv(e|es|ing)\b/i, 'sits with both hands on the steering wheel', 'sits there'], [/\bsit/i, 'sits there and breathes', 'sits there'], [/\bsleep|\blying|\blies\b/i, 'lies there and breathes', 'sits there'],
];
const doing = (label) => DOES.find(([is]) => is.test(label ?? '')) ?? null;
const RUNS = /\brun|jog|sprint/i;
// The part of its acts that counts at a moment. Every later one says all that is done from then on, see doingAt() in public/composite/figures.js, and only
// how it walks is said once.
const actsAt = (thing, t) => { const now = (thing.acts?.then ?? []).findLast((k) => k.t <= t + 1e-6); return now ? { walk: thing.acts.walk, turns: thing.acts.turns, ...now } : thing.acts ?? {}; };
const labelOf = (kit, thing, clip) => kit?.[thing.asset]?.figure?.clips?.find((c) => c.name === clip)?.label ?? clip;
// Since when somebody looks at the viewer: with the head of a 3D file, or with the eyes that somebody has marked in a flat picture. Null when they look
// somewhere else at t.
function seesSince(kit, thing, t) {
  const { figure, eyes } = kit?.[thing.asset] ?? {};
  const all = figure ? [{ ...thing.acts, t: 0 }, ...(thing.acts?.then ?? [])].map((k) => ({ t: k.t, sees: !!k.watch }))
    : eyes?.length ? (thing.eyes?.keys ?? []).map((k) => ({ t: k.t, sees: k.x !== undefined && Math.hypot(k.x, k.y ?? 0) < 0.25 })) : [];
  const until = all.filter((k) => k.t <= t + 1e-6);
  return until.at(-1)?.sees ? until[until.findLastIndex((k) => !k.sees) + 1].t : null;
}
// A feeling out of a 3D file as the scene editor calls it.
const FEELS = { happy: 'happy', sad: 'sad', surprised: 'surprised', scared: 'worried' };
function feelingAt(thing, t) {
  const [top] = Object.entries(actsAt(thing, t).feeling ?? {}).filter(([, much]) => much > 0.25).sort((a, b) => b[1] - a[1]);
  return FEELS[top?.[0]] ?? 'same';
}

// ---------- Where somebody goes ----------
// The way of a thing during a part of the scene, seen by the viewer who stands there: { side, far, long, speed, starts, stops }.
function wayOf(thing, from, to) {
  const [a, b] = [thingAt(thing, from), thingAt(thing, to)];
  const [side, far] = [b.side - a.side, b.far - a.far];
  const long = b.gone - a.gone;
  let [starts, stops] = [from, to];
  const steps = 24;
  const at = (i) => from + ((to - from) * i) / steps;
  const moving = Array.from({ length: steps }, (_, i) => thingAt(thing, at(i + 1)).gone - thingAt(thing, at(i)).gone > long / steps / 6);
  if (moving.includes(true)) { starts = at(moving.indexOf(true)); stops = at(moving.lastIndexOf(true) + 1); }
  return { side, far, long, goes: Math.hypot(side, far) >= WENT, speed: stops > starts ? long / (stops - starts) : 0, starts, stops };
}
// Which way that looks to whoever stands there and watches.
function whither({ side, far }) {
  const across = side > 0 ? 'from the left to the right' : 'from the right to the left';
  const along = far < 0 ? 'towards the camera' : 'away from the camera';
  if (Math.abs(side) > 1.6 * Math.abs(far)) return across;
  if (Math.abs(far) > 1.6 * Math.abs(side)) return along;
  return `${across}, ${far < 0 ? 'coming closer' : 'getting smaller'}`;
}
const goes = (kit, thing, way) => {
  const kind = kindOf(kit, thing);
  if (kind === 'vehicle') return 'drives';
  if (kit?.[thing.asset]?.wheels?.length || kit?.[thing.asset]?.figure?.can?.roll) return 'rolls';
  if (kind !== 'character') return 'moves';
  return RUNS.test(labelOf(kit, thing, actsAt(thing, way.starts + 0.05).walk) ?? '') || way.speed > TALL * thing.tall ? 'runs' : 'walks';
};

// Everything that one of them does between two moments, as the parts of a sentence without its subject: ["walks towards the camera", "stops"].
// gone: at the end of it nothing of it is in the picture any more.
function deeds(kit, thing, from, to, gone = false) {
  const all = [];
  const way = wayOf(thing, from, to);
  const clips = [{ t: from, clip: actsAt(thing, from).clip }, ...(thing.acts?.then ?? []).filter((k) => k.t > from + 0.05 && k.t < to - 0.2 && k.clip).map(({ t, clip }) => ({ t, clip }))];
  if (way.goes) {
    all.push({ t: way.starts, text: `${goes(kit, thing, way)} ${whither(way)}${gone ? ' and out of the picture' : ''}` });
    if (way.stops < to - 0.4 && !gone) all.push({ t: way.stops, text: 'stops' });
  }
  for (const { t, clip } of clips) {
    const what = doing(labelOf(kit, thing, clip));
    // While it goes somewhere it walks, whatever else it was told to do.
    if (what && !(way.goes && t >= way.starts - 0.05 && t < way.stops - 0.2)) all.push({ t, text: what[1], body: what[2] });
  }
  return { way, all: all.sort((a, b) => a.t - b.t).filter((d, i, list) => d.text !== list[i - 1]?.text) };
}
const listed = (parts) => (parts.length < 2 ? parts[0] : `${parts.slice(0, -1).join(', ')} and then ${parts.at(-1)}`);

// ---------- What the viewer does ----------
// Since when the door of the viewer's own car is open, and when they stand beside it: [opens, stands]. Null when they don't sit in one in the beginning.
export function leaves(plan) {
  const { car } = plan.you ?? {};
  if (!isYou(plan) || !car || car.out) return null;
  return car.leaves ? [car.leaves.at + OPENS * car.leaves.seconds, car.leaves.at + car.leaves.seconds] : [Infinity, Infinity];
}
// plan: a cleaned scene, or what planOf() says about one in which the viewer has hands, see public/composite/you.js.
export function cameraIn(plan, from, to) {
  const [a, b] = [eyesOf(plan, from), eyesOf(plan, to)];
  const [z, y, yaw] = [b.z - a.z, b.y - a.y, b.yaw - a.yaw];
  if (isYou(plan)) {
    // They may turn to every side while they walk, so it counts how long they walk, and whether that is backwards. Getting out of a car counts the same way.
    const [opens, stood] = leaves(plan) ?? [-Infinity, -Infinity];
    const ways = [{ is: 'out', from: opens, to: stood }, ...plan.you.walks.map((w) => ({ ...w, is: w.back ? 'back' : 'walk' }))].map((w) => ({ is: w.is, long: Math.min(to, w.to) - Math.max(from, w.from) })).filter((w) => w.long > 0.5).sort((p, q) => q.long - p.long);
    return ways[0]?.is ?? (Math.abs(yaw) >= 12 ? 'over' : from < opens ? 'seat' : 'stand');
  }
  if (z >= 0.35) return plan.camera.kind === 'push' ? 'lean' : 'walk';
  if (z <= -0.35) return 'back';
  if (y <= -0.3) return 'kneel';
  if (Math.abs(yaw) >= 6) return 'over';
  return 'stand';
}

// ---------- What is where ----------
const WHERE = [[0.36, 'on the left'], [0.64, 'in front of me'], [Infinity, 'on the right']];
const metres = (far) => (far < 1.3 ? 'an arm\'s length away' : far < 1.5 ? 'about a metre away' : `about ${Math.round(far)} metres away`);
function placed(plan, kit, thing, t) {
  const at = whereOf(plan, thing, t);
  const eyes = eyesOf(plan, t);
  const p = toPictureFrom(plan.view, eyes, at, ASPECT);
  const top = p.y - highAt(plan.view, at.tall, Math.max(0.35, p.away));
  // some: whether any of it is in the picture. Whoever walks up to a car has only a part of it before them, so for a viewer with legs that counts.
  const half = (focal(plan.view) * widthOf(kit?.[thing.asset], at.tall, at.facing ?? thing.look?.facing)) / (2 * Math.max(0.35, p.away) * ASPECT);
  const [left, right] = [Math.max(0, p.x - half), Math.min(1, p.x + half)];
  const some = seenAt(thing, t) > 0.5 && right - left > 0.02 && p.y > 0 && top < 1 && p.away > 0.05;
  const middle = seenAt(thing, t) > 0.5 && p.x > -0.05 && p.x < 1.05 && p.y > 0 && top < 1 && at.far - eyes.z > 0.2;
  return { ...at, x: isYou(plan) ? (left + right) / 2 : p.x, high: Math.min(1, p.y) - Math.max(0, top), away: Math.max(0.35, p.away), some, there: isYou(plan) ? some : middle };
}
const stands = (kit, thing, t) => (/sits/.test(doing(labelOf(kit, thing, actsAt(thing, t).clip))?.[1] ?? '') ? 'sits' : kindOf(kit, thing) === 'prop' ? 'is' : 'stands');

// How something is called for the video model, which doesn't know the names of the library. described: { [profile id]: its description }.
const RIDES = /\b(car|van|bus|truck|jeep|lorry|tractor|boat|ship|train|tram|plane|bike|bicycle|scooter|motorbike|motorcycle|cart|wagon|taxi|sled|sledge|rocket|balloon|carriage|trailer)\b/i;
const NTH = ['the character', 'the second character', 'the third character', 'the other character'];
function callers(kit, things, described) {
  let n = 0;
  return new Map(things.map((thing) => {
    if (kindOf(kit, thing) === 'character') return [thing.id, NTH[Math.min(n++, NTH.length - 1)]];
    // "An old blue van with a dent, about as long as two cars" is the old blue van.
    const words = (described[kit?.[thing.asset]?.from?.id] ?? '').split(/[.,;:]|\s(?:with|that|which|in|on|from|of|for|about)\s/i)[0].trim().replace(/^(an?|the|my|one)\s+/i, '').split(/\s+/).slice(0, 6).join(' ');
    // Many things are called what they are, such as "Oil lamp". A vehicle often has a name that only its owner knows.
    const name = nameOf(kit, thing);
    return [thing.id, `the ${(words || (kindOf(kit, thing) === 'vehicle' && !RIDES.test(name) ? 'vehicle' : name)).toLowerCase()}`];
  }));
}

// ---------- What the hands of the viewer do ----------
// Who else has something in their hand at a moment: the thing that is them, or null.
const keeperOf = (plan, thing, t) => plan.things.find((x) => x.id === whereOf(plan, thing, t).by?.who) ?? null;
// The steps of the viewer that fall into a part of the scene, as sentences: [{ t, text }]. name: how something is called, or nothing for a spot on the
// ground. The one moment of a step that counts is the one in which the hand closes or opens. A step that only begins at the end of this part is begun, and
// the next clip goes on with it.
const CUT = 0.1; // seconds
function handsIn(plan, name, from, to) {
  const said = [];
  for (const { what, from: begins, to: ends, hand: which = 'right', a, thing, goal, at } of stepsOf(plan, plan.list ?? [])) {
    if (ends <= from + 0.15 || begins >= to - 0.3) continue;
    const [is, where, hand] = [name(thing), name(goal), `The viewer's ${which} hand`];
    const say = (text) => { said.push({ t: Math.max(from, begins), text }); };
    // The moment that counts. Right at the end of this part it is only begun here, and the next part tells it. That one has to count from the same time on,
    // otherwise nobody would ever tell it.
    const [soon, done] = [at >= to - CUT, at < from - CUT];
    if (what === 'walk') say(where ? `The viewer walks up to ${where}.` : 'The viewer walks a few steps forward.');
    else if (what === 'back') say('The viewer takes a slow step back.');
    else if (what === 'closer') say(`The viewer leans a little closer${begins < (leaves(plan)?.[0] ?? -Infinity) ? ' to the car window' : ''} to see better, and then leans back again.`);
    else if (what === 'look' && a.at === 'feet') say('The viewer looks down at the own shoes.');
    else if (what === 'look' && where) say(`The viewer looks at ${where}.`);
    else if (what === 'wave') say(`${hand} waves${where ? ` at ${where}` : ''} at the edge of the picture.`);
    else if (what === 'touch') say(`${hand} comes to rest softly on ${where}.`);
    else if (what === 'starts') say(`The engine of ${is} starts.`);
    else if (what === 'out') {
      const [door, out] = [`The viewer's ${plan.you.car?.mirrored ? 'left' : 'right'} hand`, ends <= to + 0.6 ? 'gets out of the car and stands up' : 'begins to get out of the car'];
      say(done ? `The viewer ${out}.` : soon ? `${door} reaches for the handle of the car door.` : `${door} pulls the handle of the car door and pushes the door open. Then the viewer ${out}.`);
    }
    else if (what === 'pour') { if (!done) say(soon ? `${hand} lifts ${is} up to ${where}.` : `${hand} lifts ${is} up to ${where}, tips it so that it runs in, and lowers it again, still in the hand.`); }
    else if (what === 'open') { if (!done) say(`${hand} ${soon ? 'reaches for' : 'unscrews and takes off'} the fuel cap of ${where}.`); }
    else if (what === 'shut') { if (!done) say(soon ? `${hand} brings the fuel cap back to ${where}.` : `${hand} screws the fuel cap of ${where} back on.`); }
    else if (!['take', 'put', 'give'].includes(what) || done) continue; // the others do it, or it was done before
    else if (what === 'take') {
      const has = keeperOf(plan, plan.things.find((x) => x.id === thing), begins);
      if (has) say(soon ? `${hand} reaches for ${is} in the hand of ${name(has.id)}.` : `${hand} takes ${is} out of the hand of ${name(has.id)}.`);
      else say(`${hand} reaches down to ${is}${soon ? '' : ', closes around it and lifts it up'}.`);
    }
    else if (what === 'put') say(soon ? `${hand} goes down to the ground with ${is}.` : `${hand} sets ${is} down on the ground and lets go of it.`);
    else if (soon) say(`${hand} holds ${is} out to ${where}.`);
    else if (plan.you.holds.some((h) => h.thing === thing && h.then?.by?.who === goal)) say(`${hand} holds ${is} out to ${where}, who takes it with one hand and keeps it there.`);
    else say(a.then === 'stays' ? `${hand} puts ${is} down right at ${where} and lets go of it.` : `${hand} puts ${is} into ${where}, and then the hand is empty.`);
  }
  return said;
}

// ---------- All of it ----------
// video: { id, kit }. scene: a cleaned composite. from, to: the part of it that one clip shows, in seconds. described: see callers.
export function inWords({ id = '', kit }, scene, { from = 0, to = scene.seconds, described = {}, place = '' } = {}) {
  // What the viewer does to things is worked into them, so everything below reads it off the same way.
  const plan = ['you', 'film'].includes(scene.camera?.kind) ? { ...planOf({ id, kit }, scene), list: scene.you?.does ?? [] } : scene;
  const middle = (from + to) / 2;
  // In which hand of the viewer it is.
  const held = (thing, t) => (isYou(plan) && plan.you.holds.some((h) => h.thing === thing.id && t >= h.from && t < (h.to ?? Infinity)) ? whereOf(plan, thing, t).held : null);
  const keeper = (thing, t) => keeperOf(plan, thing, t);
  const there = plan.things.map((thing) => ({ thing, at: placed(plan, kit, thing, from), later: placed(plan, kit, thing, middle), end: placed(plan, kit, thing, to - 0.01) })).filter(({ thing, at, later, end }) => at.there || later.there || end.there || held(thing, from));
  // Whoever is largest in the picture is the one that it is about.
  const large = (x) => Math.max(x.at.there ? x.at.high : 0, x.later.there ? x.later.high : 0, x.end.there ? x.end.high : 0);
  const characters = there.filter(({ thing }) => kindOf(kit, thing) === 'character').sort((a, b) => large(b) - large(a));
  const others = there.filter(({ thing }) => kindOf(kit, thing) !== 'character').sort((a, b) => large(b) - large(a));
  const [main] = characters;
  const seenHere = [...characters, ...others].map((x) => x.thing);
  const called = callers(kit, [...seenHere, ...(isYou(plan) ? plan.things.filter((x) => !seenHere.includes(x)) : [])], described);

  const seen = [...characters, ...others].filter((x) => x.at.there || held(x.thing, from)).map(({ thing, at }) => {
    const where = WHERE.find(([most]) => at.x < most)[1];
    if (held(thing, from)) return `${capital(nameOf(kit, thing))} is in my ${held(thing, from)} hand${at.there ? '' : ', below the edge of the picture'}.`;
    if (keeper(thing, from)) return `${capital(nameOf(kit, thing))} is in the hand of ${nameOf(kit, keeper(thing, from))}.`;
    return `${capital(nameOf(kit, thing))} ${stands(kit, thing, from)} ${where}, ${metres(at.away)}.`;
  });
  // The first picture is seen out of the window of the viewer's own car, or over its open door.
  const [opens, stood] = leaves(plan) ?? [-Infinity, -Infinity];
  const sits = from < opens ? 'I sit in my car and look out of its open side window.' : from < stood - 0.6 ? 'I am getting out of my car, and its door is open.' : null;
  const visual = [sits, ...(seen.length ? seen : ['Nobody is in the picture yet.']), place && `The place: ${place.replace(/[.\s]+$/, '')}.`].filter(Boolean).join(' ');

  const said = [];
  const mine = handsIn(plan, (id) => called.get(id) ?? null, from, to);
  let direct = { who: main ? kit?.[main.thing.asset]?.from?.id ?? '' : 'nobody', face: 'calm', then: 'calm', body: 'still' };
  for (const { thing, end } of [...characters, ...others]) {
    const who = called.get(thing.id);
    if (isYou(plan) && plan.you.holds.some((h) => h.thing === thing.id)) {
      // What the hands of the viewer do with it is said there. In between it only has to stay in the hand.
      if (held(thing, from) && held(thing, to - 0.01) && !mine.some((m) => m.text.includes(who))) mine.push({ t: from, text: `The viewer's ${held(thing, from)} hand holds ${who} the whole time.` });
      if (!keeper(thing, from)) continue;
    }
    const has = keeper(thing, from);
    if (has) {
      // Whoever was given something doesn't lose it, wherever they go.
      if (keeper(thing, to - 0.01) === has && called.has(has.id)) said.push(`${capital(called.get(has.id))} holds ${who} in one hand the whole time.`);
      continue;
    }
    const { way, all } = deeds(kit, thing, from, to, !end.some);
    const sees = seesSince(kit, thing, to - 0.05);
    const notices = sees > from + 0.05 && seesSince(kit, thing, from) === null;
    if (thing !== main?.thing) {
      if (notices) all.push({ t: sees, text: 'looks straight into the camera' });
      if (all.length) said.push(`${capital(who)} ${listed(all.map((d) => d.text))}.`);
      else if (kindOf(kit, thing) === 'character') said.push(`${capital(who)} stays where it is and breathes.`);
      continue;
    }
    // One simple thing that the scene editor has its own words for, or else exactly what happens, one after the other.
    const [only] = all;
    const walksUp = way.goes && Math.abs(way.far) > 1.6 * Math.abs(way.side) && all.every((d) => d.t <= way.stops + 0.01);
    if (!all.length) direct.body = 'still';
    else if (walksUp) direct.body = way.far > 0 ? 'leaves' : goes(kit, thing, way) === 'runs' ? 'runs' : 'closer';
    else if (all.length === 1 && only.body && only.body !== 'sits there') direct.body = only.body;
    else { direct.body = 'told'; said.unshift(`${capital(who)} ${listed(all.map((d) => d.text))}.`); }
    const [face, then] = [feelingAt(thing, from), feelingAt(thing, to - 0.05)];
    const changes = (thing.acts?.then ?? []).find((k) => k.feeling && k.t > from + 0.05 && k.t < to);
    direct = { ...direct, face, then, eyes: notices ? 'notices' : seesSince(kit, thing, from) !== null ? 'me' : 'same', ...(changes && face !== then && { at: changes.t - from }) };
    // Somebody who isn't told to look anywhere looks where the figure is turned: towards the viewer, unless it is turned away.
    if (direct.eyes === 'same' && kit?.[thing.asset]?.figure && Math.abs(facingAt(thing, from)) < 25 && !way.goes) direct.eyes = 'me';
  }
  // late: who only comes into the picture later. A video model that sees the first picture alone can't know how they look.
  const late = there.filter((x) => !x.at.there && !held(x.thing, from)).map(({ thing }) => nameOf(kit, thing));
  const motion = [...mine.sort((a, b) => a.t - b.t).map((m) => m.text), ...said].join(' ');
  return { visual, motion, direct: cleanDirect({ ...direct, camera: cameraIn(plan, from, to) }), late };
}
