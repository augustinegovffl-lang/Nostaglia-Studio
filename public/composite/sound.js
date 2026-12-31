// What is heard in a scene, worked out from what is in it: the place around the viewer, the viewer's own steps, and the engine of what drives
// through it. Only numbers, so the page and the server mean the same. The recordings are real ones, see town/sounds/library.json. Nothing is made up
// by a computer.
//
// scene.sound: { place, loud, steps, hits }
//   place  what is heard all around: 'own' for the sound of the film in the background, or one of PLACES. Without it: what fits the place
//   loud   how loud all of it is, 1 as it is meant
//   steps  on what the viewer walks, one of GROUNDS
//   hits   [{ id, t, name, who, loud, to }]  recordings that somebody has chosen, at a moment and at somebody. Without who they are right in front
//          of the viewer. to: when one that goes on and on ends
// thing.gone: the moment from which on what drives away is out of sight behind the top of a hill
// thing.sound: false when what drives or has a sound in its own film stays silent, true when its engine also runs while it only stands there
import { clamp, eyesAt, goingAt, mix, RAD, seenAt, soft, STEP } from './moves.js';
import { clothesOf, STEPS, underFoot } from './own-sounds.js';
import { eyesOf, isCan, isYou, whereOf, youOf } from './you.js';

// loops: [recording, how much louder or quieter in dB]. Each place comes out about as loud as the others.
export const PLACES = {
  wind: { label: 'Soft wind over open land', loops: [['wind-soft', -5]] },
  storm: { label: 'Strong wind', loops: [['wind', -3]] },
  night: { label: 'Crickets at night', loops: [['crickets', -14], ['wind-soft', -9]] },
  birds: { label: 'Birds in the morning', loops: [['birds', -16], ['wind-soft', -9]] },
  leaves: { label: 'Trees in the wind', loops: [['leaves', -9], ['wind-soft', -9]] },
  rain: { label: 'Rain', loops: [['rain-soft', -6]] },
  downpour: { label: 'Heavy rain', loops: [['rain-heavy', -3]] },
  street: { label: 'A quiet street', loops: [['street', -5]] },
  town: { label: 'A small town in the morning', loops: [['town-morning', -4]] },
  playground: { label: 'A playground', loops: [['playground', -10]] },
  sea: { label: 'Waves on a beach', loops: [['waves', -6]] },
  lake: { label: 'Water against stones', loops: [['water-lap', -6]] },
  stream: { label: 'A small stream', loops: [['stream', -7]] },
  fire: { label: 'A fire', loops: [['fire', -5, 2500]] },
  people: { label: 'Many people in a room', loops: [['murmur', -8]] },
  none: { label: 'Nothing', loops: [] },
};
// What each of them sounds like is in own-sounds.js. In the grass the steps still sound like earth where the place says that a road is.
export const GROUNDS = { grass: { label: 'On grass, and on earth where a road is' }, stones: { label: 'On small stones' }, none: { label: 'Not heard' } };

// The place that fits a word for it, and otherwise the wind, which is never wrong outdoors.
const WORDS = [
  [/\b(downpour|thunder\w*)\b/i, 'downpour'], [/\brain\w*\b/i, 'rain'], [/\b(storm\w*|blizzard)\b/i, 'storm'],
  [/\b(room|kitchen|cellar|attic|hall|hallway|corridor|classroom|office|cabin|garage|bathroom|bedroom|inside|indoors)\b/i, 'none'],
  [/\b(beach|sea|seaside|ocean|coast)\b/i, 'sea'], [/\b(lake|pond|harbou?r|pier|dock)\b/i, 'lake'], [/\b(stream|creek|brook|river)\b/i, 'stream'],
  [/\b(playground|schoolyard)\b/i, 'playground'], [/\b(night|midnight|moonlight|stars)\b/i, 'night'], [/\b(forest|woods|trees|jungle)\b/i, 'leaves'],
  [/\b(street|city|crossing|parking lot|sidewalk)\b/i, 'street'], [/\b(town|village)\b/i, 'town'], [/\b(morning|garden|park|orchard)\b/i, 'birds'],
];
export const wordsOf = (asset) => [asset?.from?.name, asset?.name, asset?.from?.about].filter(Boolean).join('. ');
export const placeFor = (words) => WORDS.find(([what]) => what.test(words ?? ''))?.[1] ?? 'wind';

// The recordings in groups, to choose one. What stands in none of them comes last.
export const GROUPS = Object.entries({
  'Cars and machines': 'starter engine-start engine tyres-dirt car-horn car-pass car-alarm car-hit car-handle car-door-open car-door-stop belt-off motorbike tractor bus-stop bus-pass air-brake siren train plane vacuum sewing hammer saw',
  'Cans, metal and glass': 'can-handle can-touch slosh-1 slosh-2 slosh-3 canister-1 canister-2 pour flap cap-off nozzle-in nozzle-out cap-on metal-smash keys coins clink dishes glass-1 glass-2 glass-3 slide-glass bonk-1 bonk-2 bonk-3',
  'Doors and the house': 'door-open door-slam creak-door creak-wood drawer knock knock-one knock-two knock-three switch lights-on phone clock typewriter typing paper rip-1 rip-2 pencil-1 pencil-2 zipper camera scrape scrub tap drip toilet frying cash-register',
  People: 'sigh sigh-man sigh-woman gasp-man gasp-girl laugh-man laugh-woman laugh-kid kids-laugh kids-woah cough cough-woman breath snore gulp baby scream-1 scream-2 claps applause crowd-cheer crowd-gasp murmur kids-play playground',
  Steps: 'steps-dirt steps-leaves steps-street steps-wood steps-stairs steps-snow',
  'Animals': 'birds gulls pigeon rooster duck goose crickets frog dog cat cat-hiss purr cow whinny',
  'Wind, water and weather': 'wind-soft wind leaves rain-soft rain-heavy thunder waves water-lap stream splash-1 splash-2 splash-3 fire fireworks',
  'Bells and signals': 'ding hand-bell church-bell',
  'Hits and falls': 'thud-1 thud-2 impact-low slap rattle-1 rattle-2 crunch-1 crunch-2 crunch-3 pop balloon-pop slime squeak-1 squeak-2',
  'For cartoons': 'whoosh-1 whoosh-2 whoosh-3 whoosh-low whip whistle-fall record-scratch drum-roll',
}).map(([name, list]) => [name, list.split(' ')]);

// ---------- The viewer's own steps ----------
// The head is lowest when the foot in front has come down, in the middle of every step, see eyesAt. When they stop, the other foot comes beside it.
export function stepsOf(camera, seconds) {
  if (camera?.kind !== 'walk') return [];
  const found = [];
  let last = 0;
  const every = 1 / 240;
  for (let t = every; t <= seconds; t += every) {
    const far = Math.abs(eyesAt(camera, t, seconds).z);
    if (Math.floor(far / STEP + 0.5) > Math.floor(last / STEP + 0.5)) found.push({ t, right: found.length % 2 === 0 });
    last = far;
  }
  const end = camera.to ?? Math.max(1, seconds - 0.4);
  if (found.length && end + 0.05 < seconds) found.push({ t: Math.max(found.at(-1).t + 0.35, end), right: !found.at(-1).right, last: true });
  return found.filter((s) => s.t < seconds);
}

// ---------- What drives ----------
const START = 0.9; // seconds from the engine that is turned on to the wheels that turn
const RUNS = 0.5; // seconds after which it runs
const idle = 0.82;
// An engine is clearly louder than the wind while it is near, and gets lost in it when it is about forty metres away. How loud each of its recordings is, in dB.
const [ENGINE, STARTS, TYRES] = [10, -1, 4];
// The starter turns it over a few times first. In the recording of the start that is as quiet as the wind, so it has a recording of its own: the same strokes,
// one after the other, and the last of them lies on those in the other one. In seconds: how long one lasts, how many come before it, and where they fit.
const [STROKE, STROKES, FITS, STARTER] = [0.3733, 3, 0.08, 1.52];
const FADES = 3.4; // seconds in which an engine fades away behind the top of a hill. The empty place is seen for a little longer, with only the wind in it
// When an engine is heard: { from, to, starts }. starts: the moment at which it is turned on, when it stood there before.
export function engineOf(thing, asset, seconds) {
  if (thing.sound === false) return null;
  // Started in the middle of the scene, see starts and drives in you.js.
  if (thing.engine !== undefined) return { from: thing.engine + RUNS, to: Math.min(seconds, thing.gone + FADES || (thing.to ?? seconds)), starts: thing.engine };
  const drives = asset?.from?.type === 'vehicle' || asset?.figure?.can.roll || !!thing.rolls;
  const legs = thing.keys.slice(1).map((b, i) => ({ a: thing.keys[i], b })).filter(({ a, b }) => Math.hypot(b.side - a.side, b.far - a.far) > 0.3);
  if (thing.sound !== true && !(drives && legs.length)) return null;
  const [begin, end] = [thing.from ?? 0, Math.min(seconds, thing.gone + FADES || (thing.to ?? seconds))];
  const go = legs[0]?.a.t ?? null;
  const starts = thing.sound !== true && go !== null && go - begin >= START + 0.2 ? go - START : null;
  return { from: starts === null ? begin : starts + RUNS, to: end, starts };
}
// Where it is for the ears of the viewer: how many metres away, at which angle, and how high.
const heardFrom = (plan, thing, t) => {
  const [at, e] = [whereOf(plan, thing, t), eyesOf(plan, t)];
  const [x, z] = [at.side - e.x, at.far - e.z];
  return { metres: Math.max(0.6, Math.hypot(x, z)), angle: Math.atan2(x, z) / RAD - e.yaw, high: (at.ground ?? 0) + at.above + at.tall * 0.4 };
};

const HANDS = 4; // dB that what the viewer does with their hands is louder than its recording
const SLOSH = 0.24; // how loud what is in a can is at a step, against 0.36 when it is picked up. Much quieter, and it is lost in the wind
const WHILE_TALKING = 9; // dB that what runs on in their hands steps back while they say something, so that quiet words are heard too

// ---------- In the viewer's own car ----------
// How much of what is out there gets in, from 0 with the door closed to 1: [[t, much], ...]. The first gap of the door lets most of it in.
function letIn(plan) {
  if (!isYou(plan) || !plan.you.car || plan.you.car.out) return null;
  const keys = [[0, 0]];
  const you = youOf(plan);
  for (let t = plan.you.car.leaves?.at ?? Infinity; t < plan.seconds && keys.at(-1)[1] < 1; t += 0.04) {
    const much = 1 - Math.exp(-you.car(t).open / 8);
    if (much > 0) keys.push([round(t), much > 0.99 ? 1 : round(much)]);
  }
  return keys;
}

// ---------- All of it ----------
const db = (v) => (v > 0 ? 20 * Math.log10(v) : -100);
const round = (v, by = 1000) => Math.round(v * by) / by;
// plan: from planOf. words: what is known about the place, for 'auto'. talks: whether the viewer says anything in it.
// Gives { loops, hits, moving, film, inside }: the lists for layRecordings in src/recorded.js, what goes by, whether the film itself is heard, and how
// much of all that gets into the car of the viewer. near: a hit that is right beside them, also in there.
export function soundsOf(plan, { words = '', talks = false } = {}) {
  const { place = 'auto', loud = 1, steps = 'grass', hits: own = [] } = plan.sound ?? {};
  const film = place === 'own' || (place === 'auto' && plan.background.speaks && !plan.background.hushed) ? { from: plan.background.from ?? 0, speed: plan.background.speed ?? 1, loop: plan.background.loop ?? 'once', gain: round(db(loud)) } : null;
  if (loud <= 0) return { loops: [], hits: [], moving: [], film: null, place };
  const chosen = film ? 'own' : PLACES[place] ? place : placeFor(words);
  const loops = film ? [] : PLACES[chosen].loops.map(([name, gain, soft_]) => ({ name, gain: round(gain + db(loud), 10), ...(soft_ && { soft: soft_ }) }));
  const hits = [];
  // The same choice every time, so nothing sounds different when a clip is made again.
  const vary = (n, much) => ((((n + 3) * 7919) % 101) / 50 - 1) * much;
  const mine = isYou(plan) ? youOf(plan).steps.filter((x) => x.t < plan.seconds) : stepsOf(plan.camera, plan.seconds);
  if (steps !== 'none') for (const [n, s] of mine.entries()) {
    const { names, gain, soft: muffled } = STEPS[underFoot(plan.background?.road, steps, s)];
    hits.push({ name: names[n % names.length], at: round(s.t), gain: round(gain + vary(n, 1.5) - (s.last ? 5 : 0) + db(loud), 10), pan: s.right ? 0.12 : -0.12, pitch: round(1 + vary(n + 3, 0.04)), ...(muffled && { soft: muffled }) });
  }
  // What is in a can sloshes softly at every second step of whoever carries it, until it is poured out. An empty one is silent.
  if (isYou(plan)) for (const { who, t: poured } of plan.you.sounds.filter((x) => x.name === 'pour')) {
    const can = plan.things.find((x) => x.id === who);
    if (!can || can.sound === false || !isCan(can, plan.assets[can.asset])) continue;
    const carried = mine.map((s) => ({ ...s, hand: s.t < poured && youOf(plan).where(who, s.t)?.held })).filter((s) => s.hand);
    for (const [n, s] of carried.entries()) if (n % 2) hits.push({ name: `slosh-${((n >> 1) % 3) + 1}`, at: round(s.t + 0.15), near: true, gain: round(HANDS + db(SLOSH) + vary(n + 5, 2) + db(loud), 10), pan: s.hand === 'left' ? -0.1 : 0.1 });
  }
  // Their clothes, when they get up, bend down or reach out.
  if (isYou(plan)) for (const c of clothesOf({ back: plan.you.back, leaves: plan.you.car?.leaves })) if (c.t < plan.seconds) hits.push({ name: c.name, at: c.t, near: true, gain: round(HANDS + db(c.loud) + db(loud), 10), pan: 0 });
  const moving = [];
  for (const thing of plan.things) {
    const asset = plan.assets[thing.asset];
    // Somebody whose own film has a sound is heard where they are.
    if (asset?.speaks && thing.sound !== false && !(thing.play?.stride > 0)) {
      const [from, to] = [Math.max(thing.from ?? 0, thing.play?.wait ?? 0), Math.min(plan.seconds, thing.to ?? plan.seconds)];
      const way = [];
      for (let t = from; t <= to + 0.1; t += 0.1) way.push({ at: round(t - from), rate: thing.play?.speed ?? 1, much: 1, ...Object.fromEntries(Object.entries(heardFrom(plan, thing, t)).map(([k, v]) => [k, round(v, 100)])) });
      if (to - from > 0.2) moving.push({ id: thing.id, asset: thing.asset, once: (thing.play?.loop ?? asset.loop ?? 'again') !== 'again', skip: thing.play?.from ?? 0, from: round(from), to: round(to), gain: round(db(loud), 10), way });
      continue;
    }
    const engine = engineOf(thing, asset, plan.seconds);
    if (!engine || engine.to - engine.from < 0.2) continue;
    const every = 0.05;
    const way = [];
    const rolls = []; // how fast the wheels turn at each of these moments
    let rate = idle;
    const last = thing.gone === undefined ? 0 : Math.max(...[0.1, 0.4, 0.8, 1.2].map((before) => goingAt(thing, thing.gone - before).speed)); // how fast it was when it was seen last
    for (let now = engine.from; now <= engine.to + every; now += every) {
      // thing.gone: from then on it is out of sight behind the top of a hill. It drives on there as fast as it was. The hill keeps what is bright in its
      // sound at once, and the rest gets quieter and quieter.
      const late = Math.max(0, now - thing.gone || 0);
      const t = now - late;
      const [behind, left] = thing.gone === undefined ? [0, 1] : [soft(clamp((now - thing.gone + 0.4) / 1.2)), Math.cos(clamp(late / FADES) * (Math.PI / 2)) ** 2];
      const speed = now > thing.gone - 1.2 ? Math.max(last, goingAt(thing, t).speed) : goingAt(thing, t).speed;
      const faster = now > thing.gone - 1.2 ? 0 : (goingAt(thing, t + 0.15).speed - goingAt(thing, Math.max(0, t - 0.15)).speed) / 0.3;
      // It turns faster the faster it goes, and under load, and it takes a moment for that.
      const wants = speed < 0.05 && Math.abs(faster) < 0.1 ? idle : 0.95 + 0.4 * clamp(speed / 9) + 0.22 * clamp(faster / 3);
      rate += (wants - rate) * (1 - Math.exp(-every / 0.18));
      const { metres, ...from } = heardFrom(plan, thing, t);
      const there = (thing.gone === undefined ? seenAt(thing, t) : 1) * left;
      rolls.push({ rate: round(0.8 + 0.35 * clamp(speed / 9)), much: round(clamp(speed / 6) ** 0.8 * there * (1 - 0.6 * behind)) });
      const much = mix(0.6, 1, soft(clamp((rate - idle) / 0.35))) * there * (1 - 0.4 * behind);
      way.push({ at: round(now - engine.from), rate: round(rate), much: round(much), ...Object.fromEntries(Object.entries({ metres: metres + speed * late, ...from }).map(([k, v]) => [k, round(v, 100)])), ...(behind && { behind: round(behind) }) });
    }
    moving.push({ id: thing.id, name: 'engine', from: round(engine.from), to: round(engine.to), gain: round(ENGINE + db(loud), 10), way });
    // Its tyres, where the place has a dirt road: nothing as long as it stands, and more and faster the faster it goes.
    if (plan.background?.road && rolls.some((r) => r.much > 0.05)) moving.push({ id: `${thing.id} tyres`, name: 'tyres-dirt', from: round(engine.from), to: round(engine.to), gain: round(TYRES + db(loud), 10), way: way.map((w, i) => ({ ...w, ...rolls[i] })) });
    if (engine.starts !== null) {
      const once = (from, to) => ({ once: true, from: round(from), to: round(Math.min(engine.to, to)), gain: round(STARTS + db(loud), 10), way: [{ at: 0, rate: 1, much: 1, ...Object.fromEntries(Object.entries(heardFrom(plan, thing, from)).map(([k, v]) => [k, round(v, 100)])) }] });
      const many = Math.min(STROKES, Math.floor((engine.starts + FITS) / STROKE));
      const skip = (STROKES - many) * STROKE;
      const turns = engine.starts + FITS - many * STROKE;
      if (many > 0) moving.push({ id: `${thing.id} turns over`, name: 'starter', ...once(turns, turns + STARTER - skip), ...(skip && { skip: round(skip) }) });
      moving.push({ id: `${thing.id} starts`, name: 'engine-start', ...once(engine.starts, engine.starts + 2.4) });
    }
  }
  // What the viewer does with things is heard as well.
  if (isYou(plan)) for (const x of plan.you.sounds) {
    const who = plan.things.find((y) => y.id === x.who);
    if (x.near && x.t < plan.seconds) hits.push({ name: x.name, at: x.t, near: true, gain: round(HANDS + db(x.loud) + db(loud), 10), pan: x.pan });
    if (!who || who.sound === false || x.t >= plan.seconds) continue;
    const at = heardFrom(plan, who, x.t);
    const says = talks && x.lasts && plan.you.does.find((d) => d.what === 'say' && d.from < x.t + x.lasts && d.to > x.t);
    hits.push({ name: x.name, at: x.t, ...(x.lasts && { lasts: x.lasts }), ...(says && { back: { from: round(says.from), to: round(says.to), by: WHILE_TALKING } }), gain: round(HANDS + db(x.loud) + db(loud), 10), pan: round(clamp(Math.sin(at.angle * RAD), -1, 1) * 0.45, 100) });
  }
  for (const h of own) {
    const who = plan.things.find((x) => x.id === h.who);
    const at = who ? heardFrom(plan, who, h.t) : { metres: 1, angle: 0 };
    hits.push({ own: h.id, name: h.name, at: h.t, ...(!who && { near: true }), ...(h.to !== undefined && { to: h.to }), gain: round(db(h.loud ?? 1) + db(loud) - 12 * Math.log10(Math.max(1, at.metres)), 10), pan: round(clamp(Math.sin(at.angle * RAD), -1, 1) * 0.7, 100) });
  }
  const inside = letIn(plan);
  return { loops, hits: hits.sort((a, b) => a.at - b.at), moving, film, place: chosen, ...(inside && { inside }) };
}
export const isSilent = ({ loops, hits, moving, film }) => !loops.length && !hits.length && !moving.length && !film;
