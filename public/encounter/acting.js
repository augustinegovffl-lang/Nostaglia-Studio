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
  wave: { near: [0.3, 1.52, 0.42], back: [0.15, 0.2, -0.97], along: [0.05, 0.99, 0.1], pose: 'open' },
  touch: { near: [0.12, 1.24, 0.62], back: [0.2, 0.9, -0.2], along: [-0.05, 0.1, 0.99], pose: 'loose' },
};
const DOWN = -66; // where the own shoes come into view

function viewerOf(all, seconds) {
  const mine = all.filter((a) => a.who === 'viewer');
  const walks = mine.filter((a) => a.points).map((a) => ({
    from: a.from, to: a.to, ...(a.already ? { running: true } : a.start === undefined ? {} : { start: a.start }), stop: a.on ? false : a.stop, ...(a.what === 'back' && { back: true }), points: a.points,
  }));
  const body = planWalk({ walks, seconds });
  // Where the viewer stands when a hand arrives. Somebody who is about to stop reaches from where that will be.
  const stand = (t) => { const soon = walks.find((w) => t > w.from && t < w.to && w.to - t < 1.5); return body.at(Math.min(seconds, soon ? soon.to : t)); };

  // ---------- The eyes ----------
  const looks = [{ at: -1, to: 'path', down: -15 }];
  const eyes = mine.filter((a) => ['glance', 'look', 'say', 'take', 'open', 'close', 'pour', 'give', 'touch', 'put'].includes(a.what));
  let target = { to: 'path', down: -15 };
  for (const [i, a] of eyes.entries()) {
    const next = eyes[i + 1];
    if (a.what === 'glance') {
      looks.push({ at: a.from, to: 'path', down: DOWN, over: round(Math.min(0.6, (a.to - a.from) * 0.46)) });
      if (!next || next.from > a.to + SOON) looks.push({ at: a.to, ...target, over: 0.85 });
      continue;
    }
    const to = { look: a.at, say: 'someone', give: 'someone', touch: 'someone', take: a.thing, put: 'path', open: 'cap', close: 'cap', pour: 'cap' }[a.what];
    if (target.to === to) continue;
    target = to === 'path' ? { to, down: a.what === 'put' ? DOWN : a.down ?? -15 } : { to };
    looks.push({ at: a.from, ...target, ...(a.over && { over: a.over }) });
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
      hands[side].push({ at: a.from, over: 0.8, to: fromBody(w, mirrored(how.near)), pose: how.pose, back: along(w, mirrored(how.back)), along: along(w, mirrored(how.along)) }, { at: round(a.to - 0.85), over: 0.85, to: null });
    }
    // Who asks somebody quietly leans a little towards them.
    if (a.what === 'say') back.push({ at: round(a.from - 0.2), lean: 6, over: 1.1 }, { at: round(a.to + 0.1), lean: 1, over: 0.8 });
    if (a.what === 'take' || a.what === 'put') back.push({ at: a.from, crouch: 1, over: 1 }, { at: round(a.from + 1.3), crouch: 0, over: 1.1 });
  }
  if (back.length) back.unshift({ at: 0, lean: 0 });
  return { walks, looks, body: back, hands: Object.fromEntries(Object.entries(hands).filter(([, list]) => list.length)) };
}

// ---------- The character ----------
const FEELS = {
  trying: { mood: 'trying', lean: 9, head: { yaw: 4, pitch: -14, roll: 0 }, eyes: { yaw: 4, pitch: -12 } },
  tired: { mood: 'tired', lean: 6, head: { yaw: -3, pitch: -14, roll: -2 }, eyes: { yaw: 0, pitch: -10 } },
  sad: { mood: 'sad', lean: 13, head: { yaw: -6, pitch: -24, roll: -3 }, eyes: { yaw: 0, pitch: -14 } },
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
    } else if (a.what === 'sink') acts.push({ at: a.from, over: 0.95, mood: 'sad', lean: 15, head: { yaw: -6, pitch: -27, roll: -3 }, eyes: { pitch: -14 }, sigh: 1 }, { at: round(a.from + 0.75), over: 0.9, sigh: 0 });
    // First the ears, then the eyes, then the head, and the face comes last.
    else if (a.what === 'notice') acts.push({ at: a.from, over: 0.22, mood: 'listening', lean: 11, head: { pitch: -20 }, eyes: { yaw: -10, pitch: -4 } }, { at: round(a.from + 0.21), over: 0.62, mood: 'surprised', lean: 2, head: 'viewer', eyes: 'viewer', faceOver: 0.4, late: 0.2 });
    else if (a.what === 'recognize') acts.push({ at: a.from, over: 0.6, mood: 'recognizing', lean: 3, faceOver: 0.45 }, { at: round(a.from + 0.43), over: 0.7, mood: 'moved', lean: 4, faceOver: 0.7 });
    else if (a.what === 'feel') acts.push({ at: a.from, over: 0.6, mood: a.mood || 'calm', faceOver: 0.6 });
    else if (a.what === 'answer') {
      const swing = a.how === 'no' ? ['yaw', 11] : ['pitch', -9];
      for (const [k, part] of [1, -0.5, 0.8, 0].entries()) acts.push({ at: round(a.from + k * 0.24), over: 0.26, head: { viewer: true, [swing[0]]: swing[1] * part }, eyes: 'viewer' });
    }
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
  return acts;
}
function soundsOf(all) {
  const out = [];
  let tries = 0;
  for (const a of all) {
    if (a.what === 'try') { out.push({ name: 'starter', at: a.from, to: a.to, on: 'engine', gain: Math.max(1, 5 - 2 * tries) }); tries += 1; }
    if (a.what === 'sink') out.push({ name: 'sigh-man', at: round(a.from + 0.4), on: 'someone', gain: -13 });
  }
  return out;
}

// directed: from direct() in memory.js. looks: how everything looks, { viewer, car, someone, can }, as the parts of the stage take it.
// Gives the timeline that encounter.js draws and that sound.js lays its recordings on.
export function actOut(directed, { looks = {}, fov = 78, seed = 7 } = {}) {
  const { timeline, setting, seconds } = directed;
  const all = [...timeline].sort((a, b) => a.from - b.from);
  return {
    seconds, seed,
    viewer: { fov, look: { brisk: 0.95, ...looks.viewer }, ...viewerOf(all, seconds) },
    ...(setting.car && { car: { at: setting.car.at, turn: setting.car.turn, light: 0.7, ...(looks.car && { look: looks.car }), acts: carOf(all) } }),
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
