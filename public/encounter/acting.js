// How it looks when somebody does it. memory.js knows what happens, one action after the other. Here that becomes movement: where the feet
// go, when the head turns, what the hands do, how the character's face changes, how the car shakes, and what is heard. Numbers and words
// only. The page draws the result, see encounter.js, and the server puts its sounds on the same moments.
import { planWalk } from './walk.js';
import { CAR, carPoint, whereabouts } from './where.js';

const RAD = Math.PI / 180;
const round = (v) => Math.round(v * 1000) / 1000;
const SOON = 0.35; // when the next action of the same person begins this soon, nobody goes back to rest in between

// A place or a direction, seen from somebody who stands at w and faces w.turn: [to the right, up, ahead].
const fromBody = (w, [side, up, ahead]) => [w.x + Math.cos(w.turn) * side + Math.sin(w.turn) * ahead, up, w.z + Math.sin(w.turn) * side - Math.cos(w.turn) * ahead].map(round);
const along = (w, v) => fromBody({ x: 0, z: 0, turn: w.turn }, v);

// ---------- The viewer ----------
// What a raised hand does, in the viewer's own measures.
const RAISED = {
  asking: { near: [0.192, 1.2, 0.54], back: [0.75, 0.45, -0.45], along: [-0.12, 0.62, 0.78], pose: 'asking' },
  wave: { near: [0.15, -0.1, 0.46], back: [0.15, 0.2, -0.97], along: [0.05, 0.99, 0.1], pose: 'open' }, // in the view, see encounter.js
  touch: { near: [0.12, 1.24, 0.62], back: [0.2, 0.9, -0.2], along: [-0.05, 0.1, 0.99], pose: 'loose' },
};
const DOWN = -66; // where the own shoes come into view
const GRAB = 1.15; // how long it takes to bend down to something, see take in memory.js
const LAY = 1.5; // and to turn aside and put it down, see put there
const down = (a) => a.from + (a.what === 'put' ? LAY : GRAB);

function viewerOf(all, seconds, { car, someone, things = {} }) {
  const mine = all.filter((a) => a.who === 'viewer');
  const walks = mine.filter((a) => a.points).map((a) => ({
    from: a.from, to: a.to, ...(a.already ? { running: true } : a.start === undefined ? {} : { start: a.start }), stop: a.on ? false : a.stop, ...(a.what === 'back' && { back: true }), points: a.points,
  }));
  let body = planWalk({ walks, seconds });
  // Where the viewer stands when a hand arrives. Somebody who is about to stop reaches from where that will be.
  const stand = (t) => { const soon = walks.find((w) => t > w.from && t < w.to && w.to - t < 1.5); return body.at(Math.min(seconds, soon ? soon.to : t)); };

  // ---------- The eyes ----------
  const looks = [{ at: -1, to: 'path', down: -15 }];
  const eyes = mine.filter((a) => ['glance', 'look', 'say', 'take', 'open', 'close', 'pour', 'give', 'touch', 'put'].includes(a.what));
  // The head turns before the feet go anywhere.
  for (const a of mine) if (a.what === 'walk' && !a.already && !eyes.some((e) => e.what === 'look' && e.from > a.from - 1.9 && e.from < a.from + 0.6)) eyes.push({ ...a, what: 'look', at: a.where, from: round(a.from - 0.3), to: a.from, over: undefined });
  // What was picked up is shown to the other one, or carried on, and what was put down is left alone: nobody goes on staring at it.
  for (const a of mine) if (['take', 'put'].includes(a.what) && someone) eyes.push({ what: 'look', at: 'someone', from: round(down(a) + 0.62), to: round(a.to + 0.4) });
  eyes.sort((a, b) => a.from - b.from);
  let target = { to: 'path', down: -15 };
  for (const [i, a] of eyes.entries()) {
    const next = eyes[i + 1];
    if (a.what === 'glance') {
      looks.push({ at: a.from, to: 'path', down: DOWN, over: round(Math.min(0.6, (a.to - a.from) * 0.46)) });
      if (!next || next.from > a.to + SOON) looks.push({ at: a.to, ...target, over: 0.85 });
      continue;
    }
    if (a.what === 'say' && mine.some((m) => m.what === 'look' && m.from < a.to && m.to > a.from - 1.2)) continue; // looks at something while saying it
    if (a.what === 'say' && mine.some((m) => ['take', 'walk'].includes(m.what) && !m.already && m.from < a.from && m.to > a.from)) continue; // says it on the way
    const to = { look: a.at === 'door' ? 'someone' : a.at, say: 'someone', give: 'someone', touch: 'someone', take: a.thing, put: a.thing, open: 'cap', close: 'cap', pour: 'cap' }[a.what];
    if (target.to === to) continue;
    target = to === 'path' ? { to, down: a.down ?? -15 } : { to };
    looks.push({ at: a.from, ...target, ...(a.over && { over: a.over }) });
  }

  // Nobody looks far over the own shoulder for long: who stands turns the whole body along.
  const turns = mine.filter((a) => a.what === 'put').map((a) => ({ at: a.from, to: a.facing, over: 1.1 }));
  if (turns.length) body = planWalk({ walks, turns, seconds });
  const at = (name) => {
    if (Array.isArray(name)) return [name[0], name.at(-1)];
    if (name === 'someone') { const p = someone?.in === 'car' && car ? carPoint(car, 'seat') : someone?.at; return p && [p[0], p.at(-1)]; }
    if (car && Array.isArray(CAR[name])) { const p = carPoint(car, name); return [p[0], p[2]]; }
    if (name === 'car') return car?.at;
    return things[name]?.at;
  };
  for (const l of looks.slice(1)) {
    const place = l.to === 'path' ? null : at(l.to);
    const moves = walks.some((w) => l.at > w.from - 0.7 && l.at < w.to - 0.2);
    // Whoever has both hands at something only turns the head.
    const busy = mine.some((a) => ['open', 'close', 'pour', 'put', 'give', 'touch'].includes(a.what) && a.from <= l.at + 0.05 && a.to > l.at + 0.05);
    if (!place || moves || busy) continue;
    const w = body.at(l.at);
    const wanted = Math.atan2(place[0] - w.x, -(place[1] - w.z));
    const by = wanted - w.turn - 2 * Math.PI * Math.round((wanted - w.turn) / (2 * Math.PI));
    if (Math.abs(by) < 58 * RAD) continue;
    turns.push({ at: round(l.at + 0.12), to: round(wanted - Math.sign(by) * 16 * RAD) });
    body = planWalk({ walks, turns, seconds });
  }

  // ---------- The hands and the back ----------
  const hands = { right: [], left: [] };
  const back = [];
  for (const a of mine) {
    if (a.what === 'raise' || a.what === 'touch') {
      const side = a.hand || 'right';
      const out = side === 'right' ? 1 : -1;
      const how = RAISED[a.what === 'touch' ? 'touch' : a.how] || RAISED.asking;
      const w = stand(a.from + 0.8);
      const mirrored = ([x, y, z]) => [x * out, y, z];
      // A hand on a shoulder or on the door lies on it, wherever that is.
      if (a.what === 'touch' && car) {
        const away = outOf(car);
        hands[side].push({ at: a.from, over: 0.9, to: a.at === 'door' ? 'lean' : 'shoulder', off: [away[0] * 0.075, 0.055, away[1] * 0.075].map(round), pose: 'loose', back: [0.12 * away[0], 0.98, 0.12 * away[1]].map(round), along: [-0.86 * away[0], -0.42, -0.86 * away[1]].map(round) }, { at: round(a.to - 0.85), over: 0.85, to: null });
        continue;
      }
      if (how === RAISED.wave) {
        // To and fro a few times, from the elbow. The hand goes along with the eyes, which follow whoever leaves.
        const held = (k, much) => ({ to: 'view', near: mirrored([how.near[0] + 0.05 * k, how.near[1], how.near[2]]), pose: how.pose, back: mirrored(how.back), along: mirrored([how.along[0] + 0.16 * k * much, how.along[1], how.along[2]]) });
        const many = Math.max(2, Math.floor((a.to - a.from - 1.5) / 0.34));
        hands[side].push({ at: a.from, over: 0.75, ...held(0.3, 0) },
          ...Array.from({ length: many }, (_, i) => ({ at: round(a.from + 0.62 + i * 0.34), over: 0.36, ...held(i % 2 ? 1 : -1, 1) })),
          { at: round(a.to - 0.8), over: 0.8, to: null });
        continue;
      }
      hands[side].push({ at: a.from, over: 0.8, to: fromBody(w, mirrored(how.near)), pose: how.pose, back: along(w, mirrored(how.back)), along: along(w, mirrored(how.along)) }, { at: round(a.to - 0.85), over: 0.85, to: null });
    }
    // Who asks somebody quietly leans a little towards them.
    if (a.what === 'say') back.push({ at: round(a.from - 0.2), lean: 6, over: 1.1 }, { at: round(a.to + 0.1), lean: 1, over: 0.8 });
    if (a.what === 'take' || a.what === 'put') back.push({ at: round(down(a) - GRAB), crouch: 1, over: 1 }, { at: round(down(a) + 0.15), crouch: 0, over: 1.1 });
    if (a.what === 'take') hands[a.hand].push({ at: round(a.from + 0.12), over: round(GRAB - 0.12), to: 'can' }, { at: round(a.from + GRAB + 1.4), over: 0, to: null });
    if (a.what === 'put') hands[a.hand].push({ at: a.from, over: 0, to: 'can' }, { at: round(down(a)), over: 0.8, to: null });
    if ((a.what === 'open' || a.what === 'close') && car) {
      // Two fingers and the thumb turn the cap, and take a new hold in between.
      const away = outOf(car);
      const at = { to: 'cap', off: [away[0] * 0.118, 0.012, away[1] * 0.118].map(round), pose: 'pinch', back: [0.1, 0.99, 0.1], along: [-0.97 * away[0], -0.2, -0.97 * away[1]].map(round) };
      const way = a.what === 'open' ? 1 : -1;
      hands[a.hand].push({ at: a.from, over: 0.7, ...at, twist: -24 * way }, { at: round(a.from + 0.7), over: 0.38, ...at, twist: 34 * way }, { at: round(a.from + 1.06), over: 0.2, ...at, twist: -8 * way }, { at: round(a.from + 1.24), over: 0.32, ...at, twist: 36 * way }, { at: round(a.to - (a.what === 'open' ? 0.42 : 0.2)), over: 0.75, to: null });
      back.push({ at: a.from, lean: 7, over: 0.7 }, { at: round(a.to - 0.2), lean: 1, over: 0.7 });
    }
    if (a.what === 'pour') back.push({ at: a.from, lean: 9, over: 1.1 }, { at: round(a.to - 0.9), lean: 1, over: 0.9 });
  }
  if (back.length) back.unshift({ at: 0, lean: 0 });
  return { walks, ...(turns.length && { turns }), looks, body: back, hands: Object.fromEntries(Object.entries(hands).filter(([, list]) => list.length)) };
}

// Straight away from the side of the car at which the driver sits, on the ground.
const outOf = (car) => { const [x, , z] = carPoint({ ...car, at: [0, 0] }, [0, 0, 1]); return [x, z]; };

// ---------- The can ----------
// Where it stands, who has it and what is done with it. null when nobody deals with it in this part of the story.
function canOf(all, setting) {
  const mine = all.filter((a) => a.who === 'viewer' && ['take', 'put', 'pour'].includes(a.what));
  const [id, thing] = Object.entries(setting.things ?? {}).find(([name, t]) => name === 'can' || t.kind === 'can') ?? [];
  if (!thing?.at || !(mine.some((a) => (a.thing ?? 'can') === id) || all.some((a) => a.what === 'look' && a.at === id))) return null;
  const taken = mine.find((a) => a.what === 'take');
  const from = taken && all.filter((a) => a.points && a.to <= taken.from + 0.1).at(-1)?.points[0];
  const acts = [];
  for (const a of mine) {
    if (a.what === 'take') acts.push({ at: round(a.from + GRAB), held: a.hand }, { at: round(a.from + GRAB + 0.06), over: 1.3, to: 'hang' });
    if (a.what === 'pour') acts.push({ at: a.from, over: 1.2, to: 'pour' }, { at: round(a.to - 1), over: 1, to: 'hang' });
    if (a.what === 'put') acts.push({ at: round(down(a) - GRAB), over: round(GRAB - 0.04), to: a.at, turn: round(Math.PI / 2 - (a.facing ?? 0)) }, { at: round(down(a)), held: null });
  }
  // Its long side looks half towards whoever comes for it, as if somebody had just put it there.
  const turn = from ? round(Math.atan2(from[1] - thing.at[1], thing.at[0] - from[0]) + 0.5) : 0.6;
  return { at: thing.at, turn, acts };
}

// ---------- The character ----------
const FEELS = {
  trying: { mood: 'trying', lean: 9, head: { yaw: 4, pitch: -14, roll: 0 }, eyes: { yaw: 4, pitch: -12 } },
  tired: { mood: 'tired', lean: 6, head: { yaw: -3, pitch: -14, roll: -2 }, eyes: { yaw: 0, pitch: -10 } },
  // Mostly the eyes are cast down. A head that is bowed deeper than this hides the face.
  sad: { mood: 'sad', lean: 12, head: { yaw: -3, pitch: -16, roll: -3 }, eyes: { yaw: 0, pitch: -20 } },
};
function someoneOf(all, setting) {
  const his = all.filter((a) => a.who === 'someone');
  const first = his[0];
  // What he does when nobody is there yet: his life goes on before the viewer comes.
  const begins = first?.what === 'try' && first.from < 2 ? 'trying' : setting.someone.feeling;
  const acts = [{ at: 0, ...(FEELS[begins] || { ...FEELS.tired, mood: begins || 'calm' }) }];
  for (const [i, a] of his.entries()) {
    const next = his[i + 1];
    const goesOn = next && next.from - a.to < SOON;
    if (a.what === 'try') {
      if (i || begins !== 'trying') acts.push({ at: round(a.from - 0.15), over: 0.35, mood: 'trying', lean: 10, head: { pitch: -15 }, eyes: { pitch: -12 } });
      if (a.starts) acts.push({ at: a.to, over: 0.5, mood: 'happy', lean: 3, head: { yaw: 0, pitch: 0 }, eyes: { pitch: 0 } });
      else if (!goesOn) acts.push({ at: a.to, over: 0.6, mood: 'tired', lean: 2, head: { yaw: 0, pitch: -4 }, eyes: { pitch: -6 } });
    } else if (a.what === 'sink') acts.push({ at: a.from, over: 0.95, mood: 'sad', lean: 12, head: { yaw: -3, pitch: -16, roll: -3 }, eyes: { pitch: -20 }, sigh: 1 }, { at: round(a.from + 0.75), over: 0.9, sigh: 0 });
    // First the ears, then the eyes, then the head, and the face comes last.
    else if (a.what === 'notice') acts.push({ at: a.from, over: 0.22, mood: 'listening', lean: 10, head: { pitch: -12 }, eyes: { yaw: -10, pitch: -4 } }, { at: round(a.from + 0.21), over: 0.62, mood: 'surprised', lean: 2, head: 'viewer', eyes: 'viewer', faceOver: 0.4, late: 0.2 });
    else if (a.what === 'recognize') acts.push({ at: a.from, over: 0.6, mood: 'recognizing', lean: 3, faceOver: 0.45 }, { at: round(a.from + 0.43), over: 0.7, mood: 'moved', lean: 4, faceOver: 0.7 });
    else if (a.what === 'feel') acts.push({ at: a.from, over: 0.6, mood: a.mood || 'calm', faceOver: 0.6 });
    else if (a.what === 'answer') {
      const swing = a.how === 'no' ? ['yaw', 11] : ['pitch', -9];
      for (const [k, part] of [1, -0.5, 0.8, 0].entries()) acts.push({ at: round(a.from + k * 0.24), over: 0.26, head: { viewer: true, [swing[0]]: swing[1] * part }, eyes: 'viewer' });
    } else if (a.what === 'wave') {
      // The hand on the viewer's side comes up over the door, to and fro, and goes back to the wheel.
      const hand = (k, more = {}) => ({ left: { at: [-0.37 - 0.05 * k, 0.6, -0.16], pose: 'open', back: [0.25, 0.1, 0.96], pole: [-0.7, -0.7, 0.3], ...more } });
      acts.push({ at: a.from, over: 0.55, mood: 'happy', head: 'viewer', eyes: 'viewer', hands: hand(-0.5) }, ...[1, -1, 1, -1].map((k, n) => ({ at: round(a.from + 0.5 + n * 0.27), over: 0.28, hands: hand(k) })), { at: round(a.to - 0.45), over: 0.6, hands: hand(0, { much: 0, pose: 'grip' }) });
    } else if (a.what === 'drive') acts.push({ at: a.from, over: 0.8, lean: 3, head: { yaw: 0, pitch: -2, roll: 0 }, eyes: { yaw: 0, pitch: 0 } });
  }
  return acts;
}

// ---------- The car, and what is heard ----------
function carOf(all) {
  const acts = [];
  // Every try takes a little more out of the battery.
  for (const [n, a] of all.filter((x) => x.what === 'try').entries()) {
    const weak = Math.min(n, 3);
    acts.push({ at: a.from, shake: [1, 0.8, 0.65, 0.5][weak], light: [0.35, 0.3, 0.25, 0.2][weak], over: 0.08 });
    acts.push(a.starts ? { at: a.to, shake: 0.2, light: 1, over: 0.4 } : { at: a.to, shake: 0, light: [0.7, 0.6, 0.5, 0.45][weak], over: [0.15, 0.2, 0.2, 0.2][weak] });
  }
  for (const a of all) {
    if (a.what === 'open') acts.push({ at: round(a.from + 0.7), over: 0.95, capOff: 1 });
    if (a.what === 'close') acts.push({ at: round(a.from + 0.3), over: 0.95, capOff: 0 });
    // The needle rises while it runs in, and the can has to be tipped further and further.
    if (a.what === 'pour') acts.push({ at: round(a.from + 1.2), over: round(a.to - a.from - 2.2), fuel: 0.3, poured: 1 });
    if (a.what === 'drive') acts.push({ at: a.from, over: round(a.to - a.from), drives: 34, shake: 0.35 });
  }
  return acts.sort((a, b) => a.at - b.at);
}
function soundsOf(all) {
  const out = [];
  let tries = 0;
  for (const a of all) {
    if (a.what === 'try') { out.push({ name: 'starter', at: a.from, to: a.to, on: 'engine', gain: Math.max(1, 5 - 2 * tries) }); tries += 1; }
    if (a.what === 'sink') out.push({ name: 'sigh-man', at: round(a.from + 0.4), on: 'someone', gain: -13 });
    if (a.what === 'take') out.push({ name: 'can-handle', at: round(a.from + GRAB), on: 'can', gain: -9 }, { name: 'slosh-1', at: round(a.from + GRAB + 0.62), on: 'can', gain: -9 });
    if (a.what === 'put') out.push({ name: 'can-touch', at: round(down(a) - 0.02), on: 'can', gain: -11, pitch: 0.9 });
    if (a.what === 'open' || a.what === 'close') out.push({ name: 'can-handle', at: round(a.from + 0.82), on: 'cap', gain: -15, pitch: 1.25 }, { name: 'can-handle', at: round(a.from + 1.36), on: 'cap', gain: -14, pitch: 1.12 });
    if (a.what === 'pour') out.push({ name: 'can-touch', at: round(a.from + 1.05), on: 'cap', gain: -13 }, { name: 'pour', at: round(a.from + 1.25), to: round(a.to - 0.85), on: 'cap', gain: -12, pitch: 0.86, fall: 0.35 });
    if (a.what === 'drive') out.push({ name: 'engine', at: a.from, to: round(a.to + 2), on: 'engine', gain: 1, rise: 0.7, fall: 1.2 });
  }
  // An engine that started runs until somebody drives away, and then it is heard going.
  for (const a of all) if (a.what === 'try' && a.starts) {
    const goes = all.find((x) => x.what === 'drive' && x.from >= a.to);
    out.splice(out.findIndex((x) => x.name === 'starter' && x.at === a.from), 1, { name: 'engine-start', at: round(a.from + 0.64), on: 'engine', gain: -7, lasts: 2.35, fall: 1.1 });
    out.push({ name: 'engine', at: round(a.from + 1.1), to: goes ? round(goes.from + 0.7) : round(a.to + 6), on: 'engine', gain: -4, rise: 1, fall: 0.7 });
  }
  return out;
}

// directed: from direct() in memory.js. looks: how everything looks, { viewer, car, someone, can }, as the parts of the stage take it.
// Gives the timeline that encounter.js draws and that sound.js lays its recordings on.
export function actOut(directed, { looks = {}, fov = 78, seed = 7 } = {}) {
  const { timeline, setting, seconds } = directed;
  const all = [...timeline].sort((a, b) => a.from - b.from);
  const can = canOf(all, setting);
  // The footpath is the way that is walked first. Later ways lead through the grass and don't change the land.
  const first = all.find((a) => a.what === 'walk')?.points;
  const trail = first && all.filter((a) => a.points).length > 1 && [...first, [first.at(-1)[0], first.at(-1)[1] - 0.9]];
  return {
    seconds, seed,
    ...(trail && { land: { trail } }),
    viewer: { fov, look: { brisk: 0.95, ...looks.viewer }, ...viewerOf(all, seconds, setting) },
    ...(setting.car && { car: { at: setting.car.at, turn: setting.car.turn, light: 0.7, ...(looks.car && { look: looks.car }), acts: carOf(all) } }),
    ...(can && { can: { ...can, ...(looks.can && { look: looks.can }) } }),
    ...(setting.someone && { someone: { ...(setting.someone.in === 'car' ? {} : { at: setting.someone.at }), look: looks.someone || {}, acts: someoneOf(all, setting) } }),
    sounds: soundsOf(all),
    lines: all.filter((a) => a.what === 'say').map((a) => ({ at: a.from, to: a.to, who: a.who, words: a.words })),
  };
}

// ---------- What is in view ----------
// How wide something is around its middle, in metres.
const WIDE = { someone: 0.35, car: 1.6, can: 0.2 };
// From which second to which something can be seen: [{ from, to, metres }], where metres is how close it comes. Hidden things count as seen,
// so what is not in this list is certainly not in the picture. name: somebody, a thing, a part of the car, or a place [x, y, z].
export function inView(plan, name, { shape = 9 / 16, every = 1 / 12 } = {}) {
  const w = whereabouts(plan);
  const high = ((plan.viewer.fov ?? 78) / 2) * RAD;
  const wide = Math.atan(Math.tan(high) * shape);
  const out = [];
  for (let t = 0; t <= plan.seconds + 1e-6; t += every) {
    const [ex, ey, ez] = w.eye(t);
    const there = w.place(name, t);
    if (!there) continue;
    const [x, y, z] = there;
    const gaze = w.look(t);
    const [dx, dy, dz] = [x - ex, y - ey, z - ez];
    // Turned into the viewer's own directions: to the right, up, ahead.
    const [sin, cos] = [Math.sin(gaze.yaw), Math.cos(gaze.yaw)];
    const [right, flat] = [dx * cos + dz * sin, dx * sin - dz * cos];
    const [ahead, up] = [flat * Math.cos(gaze.pitch) + dy * Math.sin(gaze.pitch), -flat * Math.sin(gaze.pitch) + dy * Math.cos(gaze.pitch)];
    const far = Math.hypot(dx, dy, dz);
    const more = Math.atan((WIDE[name] ?? 0.3) / Math.max(0.3, far));
    const seen = ahead > 0.05 && Math.abs(Math.atan2(right, ahead)) < wide + more && Math.abs(Math.atan2(up, ahead)) < high + more;
    const last = out[out.length - 1];
    if (!seen) { if (last) last.over = true; continue; }
    if (last && !last.over) Object.assign(last, { to: round(t), metres: Math.min(last.metres, round(far)) });
    else out.push({ from: round(t), to: round(t), metres: round(far) });
  }
  return out.map(({ over, ...span }) => span);
}
export { CAR, carPoint };
