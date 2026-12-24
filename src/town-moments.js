// The big moments of a story, staged once and for all: somebody falls out of the sky, a chase, a wall, a door that slams.
// Each one gets the line and the place and gives a whole shot back: people, animals, things, sounds and the camera, all timed on
// a word. Places are given the way the camera sees them: [right, near], in steps of half a metre from where the star stands.
//
// c.at(x, z), c.at3(x, y, z)  a spot in this place          c.face(degrees)      0 looks into the camera
// c.put(id, spec)             somebody, person or animal    c.word               the moment the thing happens, as a plan writes it
// c.last                      the end of the line           c.turn               how often this moment was used before in this story

const HANDFUL = ['cabbage', 'pizza', 'newspaper', 'bag', 'balloon', 'briefcase', 'umbrella', 'pineapple', 'soup', 'phone'];
const CREAM = [['chips', '#fff6ee', 60, 0.16], ['chips', '#ff8fb6', 26, 0.14]];

export const STAGED = {
  // Somebody falls from very high and lands sitting, as if that was the plan.
  crash(c) {
    const who = c.falling; const hit = c.last; const others = c.others.filter((id) => id !== who).slice(0, 2); c.hold(0.85, 1.7);
    c.sound('whistle-fall', 0.02, { lasts: hit, gain: -17, fall: [1.12, 0.62], in: 0.1, out: 0.02, swell: [-9, 0] }); c.sound('impact-low', hit, { gain: -7 });
    const land = (at, extra = {}) => c.put(who, { at, face: c.face(-13), do: 'sky-fall', o: { hit, height: c.inside ? 8 : 30, land: 'sit' }, feel: 'deadpan', look: 'camera', steady: undefined, blink: [[`${hit}+0.52`, 0.2]], since: -0.2, ...extra });
    if (c.cake) {
      c.thing('cake', { at: c.at3(0, 0, 0), squashAt: hit }); land(c.at3(0.1, 0.62, 0.3)); c.sound('slime', hit, { gain: -8, hit: false }); c.sound('splash-2', hit, { gain: -9 });
      others.forEach((id, i) => c.put(id, { at: c.at(i ? 3.7 : -3.5, i ? 0.3 : 1), face: who, do: 'stand', feel: 'calm', look: who, beats: [{ at: `${hit}+0.03`, do: 'flinch', feel: 'shocked', ease: 0.06 }] })); c.guests(9, { party: true, near: -2.6, beats: [{ at: `${hit}+0.05`, do: 'gasp', feel: 'shocked' }] });
      for (const [kind, tint, count, size] of CREAM) c.effect(kind, { at: c.at3(0, 1.6, 0.2), from: hit, count, tint, size, speed: 7, up: 7, floor: 0.02 }); c.effect('dust', { at: c.at3(0, 0.8, 0.2), from: hit, count: 20, reach: 4, tint: '#fff6ee' }); c.sound('crowd-gasp', `${hit}+0.1`, { gain: -13 });
      return c.film({ eye: c.at3(-2.2, 3.3, 13.2), aim: c.at3(0, 2.3, 0), eyeTo: c.at3(-1.6, 3.1, 12), aimTo: c.at3(0, 2.3, 0), lens: 41, focus: who, soft: 0.02, shake: [[hit, 0.5]], then: [{ at: `${hit}+0.32`, in: 0.14, on: who, size: 'medium', from: c.face(-10), up: 7 }] });
    }
    if (c.road && c.turn === 0 && who !== 'chad' && !c.others.includes('chad')) { // on the car of somebody who loves it very much
      c.car({ kind: 'sport', tint: '#e23b2f', at: c.at(2.35, -0.2), face: c.face(-10), squash: hit, alarm: `${hit}+0.13`, as: 'chads-car' }); land(c.at3(1.93, 1.0, 2.2));
      c.put('chad', { at: c.at(-1.75, 3.4), face: c.face(0), do: 'flex', o: { pace: 4.2 }, feel: 'smug', beats: [{ at: `${hit}+0.02`, do: 'flinch', feel: 'scream', look: 'chads-car', ease: 0.05 }] }); others.slice(0, 1).forEach((id) => c.put(id, { at: c.at(-4.7, 0.6), face: who, do: 'stand', feel: 'deadpan', look: who }));
      c.effect('dust', { at: c.at3(1.95, 0.9, 1.9), from: hit, count: 26, reach: 5.4, size: 1.15, up: 1.2 }); c.effect('chips', { at: c.at3(1.95, 2, 1.9), from: hit, count: 64, tint: '#d6f0fa', size: 0.11, speed: 6.5, up: 6, floor: 0.02 }); c.effect('chips', { at: c.at3(1.95, 1.6, 1.9), from: hit, count: 8, tint: '#e23b2f', size: 0.36, speed: 5, up: 6, floor: 0.02 });
      c.sound('car-hit', hit, { gain: -1, over: 0.35 }); c.sound('glass-3', `${hit}+0.03`, { gain: -9, over: 0.3 }); c.sound('scream-2', `${hit}+0.09`, { gain: -13, pitch: 1.25 }); c.sound('car-alarm', `${hit}+0.17`, { lasts: 'end', gain: -15, far: 0.15, in: 0.01, out: 0.02 });
      return c.film({ eye: c.at3(-1.4, 3.9, 16.9), aim: c.at3(0.1, 2.35, 1.4), eyeTo: c.at3(-1.1, 3.7, 15.2), aimTo: c.at3(0.22, 2.35, 1.4), lens: 43, ease: 'line', focus: 'chad', soft: 0.02, shake: [[hit, 0.6]], hand: 0.6, then: [{ at: `${hit}+0.24`, in: 0.13, on: who, size: 'medium', tall: 3.7, from: c.face(-14), up: 7, face: 0.37, soft: 0.03 }] }, [[hit, 0.35]]);
    }
    land(c.at3(0.2, 0, 1)); others.forEach((id, i) => c.put(id, { at: c.at(i ? 3.2 : -3, i ? 0.2 : 0.4), face: who, do: 'stand', feel: 'calm', look: who, beats: [{ at: `${hit}+0.03`, do: 'flinch', feel: 'shocked', ease: 0.06 }] })); if (!others.length) c.guests(5, { near: -3, beats: [{ at: `${hit}+0.04`, do: 'flinch', feel: 'shocked' }] });
    c.effect('dust', { at: c.at3(0.2, 0.1, 1), from: hit, count: 26, reach: 4.6, size: 1.1, up: 1.1 }); c.effect('chips', { at: c.at3(0.2, 0.3, 1), from: hit, count: 26, tint: c.inside ? '#e9dcc3' : '#5a5f6b', size: 0.2, speed: 6, up: 6, floor: 0.02 }); if (c.inside) c.effect('chips', { at: c.at3(0.2, 5.6, 1), from: `${hit}-0.16`, count: 22, tint: '#f1ead9', size: 0.26, speed: 2.4, up: 0, floor: 0.02 }); c.sound('thud-1', hit, { gain: -5 }); c.sound('rattle-2', `${hit}+0.05`, { gain: -13 });
    return c.film({ eye: c.at3(2.6, 1.5, 11.6), aim: c.at3(0.1, 2.6, 0.6), eyeTo: c.at3(2.2, 1.5, 10.8), aimTo: c.at3(0.1, 2.3, 0.6), lens: 44, focus: others[0] || who, soft: 0.03, shake: [[hit, 0.5]], then: [{ at: `${hit}+0.3`, in: 0.14, on: who, size: 'close', from: c.face(12), up: 3 }] });
  },

  // One runs, the other runs faster. Every time from another side, with somebody jumping out of the way.
  chase(c) {
    const { by, of } = c.chase; const speed = 7.4; const n = c.turn % 4; const line = c.inside ? c.lane : [[0, -10], [0, 26]]; const [a, b] = line; const long = Math.hypot(b[0] - a[0], b[1] - a[1]); const dir = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]; const spot = (d, side = 0) => c.at(a[0] + dir[0] * d + dir[1] * side, a[1] + dir[1] * d - dir[0] * side); const runs = (d, side) => ({ at: spot(d, side), to: spot(long + d, side), speed, face: c.face((Math.atan2(dir[0], dir[1]) * 180) / Math.PI) });
    const lead = c.crowdOf(of) ? null : of; const after = [by, ...c.others.filter((id) => id !== by && id !== of).slice(0, 1)]; const gap = 3.1; const start = c.inside ? 1.6 : 3; c.hold(0.12, 1.15);
    if (lead) c.put(lead, { ...runs(start + gap, -0.5), do: 'run', hold: c.isBeast(lead) && c.item ? { kind: c.item, size: 0.72 } : undefined, feel: c.isBeast(lead) ? undefined : 'panic', look: c.isBeast(lead) ? undefined : 'nothing' }); after.forEach((id, i) => { if (!c.crowdOf(id)) c.put(id, { ...runs(start - i * 1.7, i ? 1.3 : 0.5), do: 'run', o: { skip: i * 0.13 }, feel: i ? 'happy' : c.isBeast(by) ? undefined : 'yell', look: lead || undefined }); });
    if (c.many(by) || c.many(of)) for (let i = 0; i < 5; i += 1) c.put(c.kindOf(c.many(by) ? by : of), { as: `more-${i}`, ...runs(start - 1.6 - i * 0.9 + (c.many(of) && !c.many(by) ? gap + 3 : 0), (i % 3 - 1) * 1.7), do: 'run', o: { skip: i * 0.21 } }); if (c.cake) c.thing('cake', { at: [...spot(long * 0.42, 3.1)].reduce((q, v, i) => (i ? [q[0], c.floor, v] : [v]), []) });
    // People see them coming a little too late.
    const pass = (d) => Math.max(0.05, (d - start - gap) / speed); (c.inside ? [0.35, 0.6, 0.8] : [0.24, 0.32, 0.44, 0.5, 0.62, 0.72]).forEach((part, i) => { const d = long * part; const side = (i % 2 ? -1 : 1) * (c.inside ? 2.6 : 3.7 + 0.5 * (i % 3)); const t = pass(d); c.extra(i, { at: spot(d, side), face: c.face(side > 0 ? 120 : 240), do: i % 3 ? 'stand' : 'phone', feel: 'calm', look: lead || by, beats: [{ at: t, do: ['flinch', 'jump', 'gasp'][i % 3], feel: 'shocked' }] });
      if (i % 2 === 0) { const kind = c.pick(HANDFUL); const p = spot(d, side * 0.8); const q = spot(d + 3.5, side * 0.3); c.thing(kind, { at: [p[0], 1.9, p[1]], size: 1.3, fly: { at: t, in: 0.85, height: 2.6, to: [q[0], c.floor + 0.05, q[1]], flip: 1.5, hidden: true } }); c.sound(['rattle-2', 'bonk-3', 'pop'][i % 3], t, { gain: -14 }); } });
    if (c.isBeast(lead) && c.kindOf(lead) === 'goose') c.sound('goose', 0.08, { gain: -9 }); c.sound(n % 2 ? 'scream-2' : 'crowd-gasp', 0.3, { gain: -20 }); const on = lead && !c.crowdOf(by) ? [by, lead] : lead || by; const hero = lead && (!c.isBeast(lead) || c.crowdOf(by)) ? lead : by; /* the one with a face that says it all */ const turn = (Math.atan2(dir[0], dir[1]) * 180) / Math.PI;
    if (c.inside) return c.film([{ on, size: 'full', tall: 7.6, from: c.face(turn - 74), up: 5, follow: true, move: 'track', soft: 0.02, lens: 38 }, { on: hero, size: 'full', tall: 6.8, from: c.face(turn - 34), up: -2, follow: true, move: 'track', soft: 0.02, lens: 42 }][n % 2]);
    return c.film([
      { on: hero, size: 'full', tall: 8.2, from: c.face(turn + 24), up: 5, follow: true, move: 'track', by: 0.1, soft: 0.02, lens: 40 }, { on: on, size: 'full', tall: 7.4, from: c.face(turn + 82), up: 6, follow: true, move: 'track', soft: 0.02, lens: 36 },
      { on: hero, size: 'full', tall: 7.4, from: c.face(turn - 40), up: 11, follow: true, move: 'track', by: 0.12, soft: 0.02, lens: 44 }, { on: hero, size: 'medium', tall: 6.2, from: c.face(turn - 20), up: -5, follow: true, move: 'track', soft: 0.02, lens: 46 },
    ][n]);
  },

  // Straight through the bricks. The holes have the shape of whoever made them.
  wall(c) {
    const { by, of } = c.chase; const lead = c.crowdOf(of) ? null : of; const [first, second] = lead && lead !== by ? [lead, by] : [by, c.others.find((id) => id !== by)]; const hit = c.last; const size = (id) => (c.isBeast(id) ? { w: 1.7, h: 2 } : { w: 2.2, h: 3.5 }); c.hold(0.7, 1.7);
    const go = (id, x, late) => c.put(id, { at: c.at(x, -8.6 - late * 8), face: c.face(0), do: 'run', to: c.at(x, -0.5), arrive: `${hit}+${late}`, feel: c.isBeast(id) ? undefined : 'yell', hold: c.isBeast(id) && c.item ? { kind: c.item, size: 0.72 } : undefined, beats: [{ at: `${hit}+${late}`, do: 'run', to: c.at(x + 0.4, 15), speed: 8.2 }] }); go(first, -1.9, 0); if (second && !c.crowdOf(second)) go(second, 1.5, 0.16);
    c.thing('brickwall', { at: c.at3(0, 0, 0), turn: c.face(0), hitAt: hit, wide: 22, holes: [{ x: -1.9, ...size(first) }, ...(second && !c.crowdOf(second) ? [{ x: 1.5, ...size(second), late: 0.16 }] : [])], seed: 3 + c.turn }); c.effect('dust', { at: c.at3(-0.4, 1, 0.5), from: hit, count: 30, reach: 4.4, size: 1.2, up: 1.6, tint: '#c98d7c' }); c.effect('chips', { at: c.at3(-0.4, 2, 0.5), from: hit, count: 40, tint: '#b5604a', size: 0.17, speed: 8, up: 6, floor: 0.02 });
    c.sound('impact-low', hit, { gain: -5 }); c.sound('crunch-2', hit, { gain: -5, pitch: 0.7 }); c.sound('rattle-2', `${hit}+0.12`, { gain: -8, pitch: 0.7 }); c.sound('thud-1', `${hit}+0.16`, { gain: -6 }); if (c.kindOf(first) === 'goose') c.sound('goose', `${hit}+0.2`, { gain: -11 });
    return c.film({ eye: c.at3(5.4, 2.4, 13), aim: c.at3(0, 3.1, 0), eyeTo: c.at3(4.6, 2.2, 12.2), aimTo: c.at3(-0.1, 2.8, 0), lens: 50, focus: c.at3(0, 2, 0), see: [c.at3(-1.9, 1.2, 1), c.at3(-1.9, 2.6, 1), c.at3(1.5, 1.6, 1), c.at3(3.6, 2.2, 1), c.at3(-3.8, 2.2, 1), c.at3(0, 4.4, 1)], soft: 0.01, shake: [[hit, 0.7]], hand: 0.7 });
  },

  // It rains people, or geese, or whatever this town deserves.
  rain(c) {
    const drops = c.drops(); const first = 0.55; const step = Math.max(0.17, Math.min(0.32, (c.seconds + 0.6) / drops.length)); const spots = [[-2.7, 1.6], [2.9, 0.4], [-4.4, -2.4], [1.6, -3.6], [4.9, 2.4], [-1.7, -6], [-5.2, 3.8], [4.4, -5.6], [0.2, -8.6], [-3.9, -8.4], [3.1, -10.4], [6.2, -1.6]]; c.hold(0.75, 2.6);
    c.put(c.star, { at: c.at(0.2, 0), face: c.face(6), do: 'look-up', feel: 'worried', beats: [{ at: first, do: c.turn ? 'slump' : 'hands-on-head', feel: c.turn ? 'deadpan' : 'panic' }], look: 'camera' });
    drops.forEach((id, i) => { const [x, z] = spots[i % spots.length]; const hit = first + i * step; c.drop(id, i, { at: c.at3(x, 0, z), face: c.face((i * 47) % 90 - 45), do: 'sky-fall', o: { hit, height: 30 * hit, land: i % 3 ? 'sit' : 'flat' }, feel: ['deadpan', 'happy', 'laugh', 'bored', 'shocked'][i % 5], look: i % 2 ? 'camera' : undefined }); c.effect('dust', { at: c.at3(x, 0.05, z), from: hit, count: 12, reach: 2.2, size: 0.8 }); if (i < 9) c.sound(['thud-1', 'thud-2', 'bonk-1', 'thud-2', 'bonk-3'][i % 5], hit, { gain: i % 5 === 2 ? -13 : -9, pan: x / 9 }); });
    c.sound('whistle-fall', 0, { lasts: first, gain: -20, fall: [1.1, 0.7], in: 0.05, out: 0.02 }); c.sound('kids-woah', 0.5, { gain: -16, hit: false });
    return c.film({ eye: c.at3(-1.6, 1.3, 13.4), aim: c.at3(0.2, 4.6, 0), eyeTo: c.at3(-1.2, 1.5, 12), aimTo: c.at3(0.2, 3.3, 0), lens: 55, focus: c.star, soft: 0.008, shake: [[first, 0.2], [first + 3 * step, 0.2]] });
  },

  // A thief that does not even slow down.
  grab(c) {
    const thief = c.thief; const victim = c.star === thief ? 'kevin' : c.star; const T = c.word; const item = c.item || 'sandwich'; c.hold(0.55, 1.7); const animal = c.isBeast(thief);
    c.put(victim, { at: c.at(-0.2, 0), face: c.face(24), do: 'offer', feel: 'sweet', look: c.witness || 'camera', hold: { kind: item, hand: 'R', until: T }, beats: [{ at: `${T}+0.05`, do: 'flinch', feel: 'shocked', look: thief, ease: 0.06 }, { at: `${T}+0.5`, do: 'stand', feel: 'scream', look: 'camera' }] });
    c.put(thief, { at: c.at(9.5, -0.6), face: c.face(270), do: 'run', to: c.at(1.0, 0.95), arrive: T, hold: { kind: item, from: T, ...(animal ? { size: 0.72 } : { hand: 'L' }) }, feel: animal ? undefined : 'smug', beats: [{ at: T, do: 'run', to: c.at(-10, 4.4), speed: 8 }] }); if (c.witness) c.put(c.witness, { at: c.at(1.9, -0.5), face: c.face(-30), do: 'stand', feel: 'bored' });
    c.sound(c.kindOf(thief) === 'goose' ? 'goose' : 'whoosh-1', T, { gain: -7 }); c.sound('rip-2', T, { gain: -13 }); c.sound('record-scratch', `${T}+0.12`, { gain: -14 });
    return c.film({ eye: c.at3(2.2, 2.7, 10.6), aim: c.at3(0.4, 1.9, 0.2), eyeTo: c.at3(1.7, 2.6, 10), aimTo: c.at3(0.3, 1.9, 0.2), lens: 39, focus: victim, see: [victim, c.at3(1.4, 1.2, 1.2), c.at3(2.6, 1.2, 1)], soft: 0.025, then: [{ at: `${T}+0.34`, in: 0.13, on: victim, size: 'close', from: c.face(8), up: -3 }] });
  },

  // Two steps, a leap, and everything under it is flat.
  dive(c) {
    const T = c.word; const prey = c.prey; c.hold(0.75, 1.9); const from = Math.max(0.05, 0);
    c.put(c.star, { at: c.at(-6.4, 0.2), face: c.face(90), do: 'run', to: c.at(-1.3, 0.2), arrive: `${T}-0.55`, feel: 'yell', beats: [{ at: `${T}-0.55`, do: 'dive', o: { hit: T, far: 4.2 }, ease: 0.1 }, { at: `${T}+0.55`, feel: 'grin', look: 'camera' }], since: from });
    if (prey) c.put(prey, { at: c.at(3.3, 0.35), face: c.face(-40), do: 'stand', look: c.star, hold: c.item && c.isBeast(prey) ? { kind: c.item, size: 0.72 } : undefined, beats: [{ at: `${T}-0.22`, do: c.isBeast(prey) ? 'startled' : 'cower', feel: c.isBeast(prey) ? undefined : 'scream' }], ...(c.isBeast(prey) ? {} : {}) }); c.guests(6, { near: -4, beats: [{ at: T, do: 'gasp', feel: 'shocked' }] });
    c.effect('dust', { at: c.at3(3.2, 0.1, 0.4), from: T, count: 26, reach: 4, size: 1.1, up: 1.2 }); if (prey && c.isBeast(prey)) { c.effect('chips', { at: c.at3(3.2, 1.2, 0.4), from: T, count: 46, tint: c.kindOf(prey) === 'rabbit' ? '#d9c2a0' : '#ffffff', size: 0.16, speed: 4, up: 7, floor: 0.02 }); if (c.kindOf(prey) === 'goose') c.sound('goose', `${T}+0.04`, { gain: -5, pitch: 1.15 }); } c.sound('whoosh-low', `${T}-0.4`, { gain: -9 }); c.sound('thud-1', T, { gain: -4 }); c.sound('impact-low', T, { gain: -10 });
    return c.film({ eye: c.at3(-1.8, 1.7, 12.4), aim: c.at3(0.6, 2.2, 0), eyeTo: c.at3(0.4, 1.6, 11.4), aimTo: c.at3(1.9, 1.7, 0), lens: 44, focus: c.at3(1, 2, 0.2), see: [c.at3(-2.4, 2, 0.4), c.at3(-0.4, 1.8, 0.4), c.at3(1.4, 1.6, 0.4), c.at3(3.2, 1.4, 0.8), c.at3(3.2, 0.7, 0.8)], soft: 0.015, shake: [[T, 0.45]] });
  },

  // Up, and away, and very small.
  launch(c) {
    const T = c.word; const washing = /washing|machine|laundry/i.test(c.text); const who = washing ? null : c.star; const bang = /explod|blew|blows/i.test(c.text); const others = c.others.filter((id) => id !== who).slice(0, 2); c.hold(0.7, 2.1); if (who) c.put(who, { at: c.at(0, 0), face: c.face(10), do: 'launch', o: { hit: T }, feel: 'scream', steady: undefined }); else c.thing('washing', { at: c.at3(0, 0, 0), turn: c.face(12), fly: { at: T, in: 1.7, height: 9, to: c.at3(-1.5, 34, -8), flip: 2.4 } });
    others.forEach((id, i) => c.put(id, { at: c.at(i ? -3.4 : 3.2, -1.2), face: c.face(i ? 20 : -20), do: 'stand', feel: 'calm', look: who || 'camera', beats: [{ at: T, do: 'look-up', feel: 'shocked' }] })); if (!others.length) c.guests(4, { near: -3, beats: [{ at: T, do: 'look-up', feel: 'shocked' }] });
    c.effect('dust', { at: c.at3(0, 0.2, 0), from: T, count: 30, reach: 5, size: 1.4, up: 1.6, tint: bang ? '#6b6470' : '#d9cfbf' }); c.effect('chips', { at: c.at3(0, 0.6, 0), from: T, count: 46, tint: bang ? '#ff9a3c' : '#5a5f6b', size: 0.2, speed: 8, up: 10, floor: 0.02 }); c.sound('impact-low', T, { gain: -3 }); c.sound('metal-smash', T, { gain: bang ? -9 : -18, over: 0.4 }); c.sound('whistle-fall', `${T}+0.1`, { lasts: 'end', gain: -17, fall: [0.7, 1.2], in: 0.05, out: 0.1 }); c.sound('scream-2', `${T}+0.06`, { gain: -12, pitch: 1.2 });
    return c.film({ eye: c.at3(1.6, 1.3, 9.6), aim: c.at3(0.6, 2.6, 0), lens: 50, focus: who || c.at3(0, 2, 0), see: who || c.at3(0, 1.6, 1.5), soft: 0.01, shake: [[T, 0.8]], then: [{ at: `${T}+0.02`, in: 0.55, ease: 'glide', aim: c.at3(0, 14, 0), eye: c.at3(1.6, 1.3, 10.4), lens: 62, soft: 0 }] }, bang ? [[T, 0.7]] : []);
  },

  // The door opens. Everybody looks. The door closes.
  door(c) {
    const open = c.find(/^open/i); const shut = c.find(/^(clos|slam|shut)/i, true); const inside = c.opener; const outside = c.others.filter((id) => id !== inside).slice(0, 2); if (!outside.length) outside.push(inside !== 'kevin' ? 'kevin' : c.before && c.before !== 'kevin' ? c.before : 'mike'); if (shut) c.hold(0.7, 2); else c.hold(0.5, 1.9);
    c.thing('doorway', { at: c.at3(0, 0, -3.4), turn: c.face(0), openAt: open ?? -2, shutAt: shut ?? 99 }); c.put(inside, { at: c.at(0.15, -5.0), face: c.face(4), do: 'stand', feel: 'calm', look: outside[0] || 'camera', beats: shut ? [{ at: `${shut}-0.35`, do: 'shake-head', feel: 'stern' }] : [{ at: open ? `${open}+0.3` : 0.3, feel: 'shocked' }] });
    outside.forEach((id, i) => c.put(id, { at: c.at(i ? 2.5 : -1.35, i ? 0.2 : -0.3), face: inside, do: 'wave', feel: 'happy', look: inside, beats: shut ? [{ at: `${shut}+0.04`, do: 'flinch', feel: 'shocked', ease: 0.05 }] : [] })); if (c.f.crowd || c.f.young) c.guests(10, { young: true, sides: true, do: ['wave', 'jump', 'cheer'], feel: ['happy', 'laugh'], beats: shut ? [{ at: `${shut}+0.05`, do: 'stand', feel: 'shocked' }] : [] });
    if (open) c.sound('squeak-2', open, { gain: -15 }); if (shut) { c.sound('impact-low', `${shut}+0.09`, { gain: -6 }); c.sound('thud-1', `${shut}+0.09`, { gain: -3 }); c.effect('dust', { at: c.at3(0, 0.3, -2.8), from: `${shut}+0.1`, count: 14, reach: 2.4, size: 0.7 }); }
    return c.film({ eye: c.at3(3.1, 3.9, 8.6), aim: c.at3(-0.75, 2.6, -3.2), eyeTo: c.at3(2.5, 3.7, 7.7), aimTo: c.at3(-0.7, 2.6, -3.2), lens: 45, focus: inside, see: [...(outside[0] ? [outside[0]] : []), c.at3(-0.5, 2.8, -2.9), c.at3(0.6, 3, -2.9), c.at3(0, 1.6, -2.9)], soft: 0.012, shake: shut ? [[`${shut}+0.09`, 0.55]] : [] });
  },

  // Out of thin air, and not impressed.
  appear(c) {
    const T = c.word; const kind = c.beast || 'goose'; const many = c.many(kind); const star = c.star && !c.isBeast(c.star) ? c.star : c.others.find((id) => !c.isBeast(id)) || (c.f.i < 3 ? 'mike' : 'kevin'); const spots = many ? [[1.8, 0.8], [-1.8, 0.6], [2.7, -1], [-2.8, -1.2], [0.8, 2.2]] : [[1.75, 0.75]]; c.hold(0.6, 1.5); const behind = /behind/i.test(c.text);
    c.put(star, { at: c.at(0, 0), face: c.face(8), do: 'stand', feel: 'calm', look: 'camera', beats: [{ at: `${T}+0.05`, do: 'flinch', feel: 'shocked', look: kind, ease: 0.06 }, { at: `${T}+0.75`, do: 'stand', feel: 'deadpan', look: 'camera' }] }); const spot = c.inside && c.bed && /\bbed\b/i.test(c.text) ? c.bed : null;
    spots.forEach(([x, z], i) => { const at = spot ? spot : c.at3(behind ? -1.6 : x, 0, behind ? -1.4 : z); c.put(kind, { as: i ? `${kind}-${i}` : kind, at, face: c.face(x > 0 ? -28 : 28), do: 'stand', appear: `${T}+${(i * 0.11).toFixed(2)}`, look: 'camera' }); c.effect('dust', { at: [at[0], at[1] + 0.8, at[2]], from: `${T}+${(i * 0.11).toFixed(2)}`, count: 16, reach: 1.7, size: 0.75, tint: '#ffffff', life: 0.8 }); c.sound('pop', `${T}+${(i * 0.11).toFixed(2)}`, { gain: -6, pitch: 1 - i * 0.06 }); }); if (kind === 'goose') c.sound('goose', `${T}+0.24`, { gain: -9 });
    return c.film({ on: [star, kind], size: 'full', from: c.face(c.turn % 2 ? 18 : -14), up: 4, tall: many ? 7 : 5.4, move: 'push', by: 0.08, soft: 0.03, then: [{ at: `${T}+0.42`, in: 0.13, on: kind, size: 'close', from: c.face(-6), up: 1 }] });
  },

  // Everybody. At the same time. Nobody knows why.
  'six-seven'(c) {
    c.hold(0.5, 1.6); const star = c.star && !c.isBeast(c.star) ? c.star : 'kevin'; c.put(star, { at: c.at(0, 0.6), face: c.face(0), do: 'six-seven', feel: 'grin', look: 'camera' }); c.others.filter((id) => id !== star && !c.isBeast(id)).slice(0, 2).forEach((id, i) => c.put(id, { at: c.at(i ? 2.9 : -2.8, -0.4), face: c.face(i ? -14 : 14), do: 'six-seven', feel: ['happy', 'laugh'][i], look: 'camera' }));
    c.guests(14, { near: -2.6, young: true, do: 'six-seven', arms: 'six-seven', feel: ['happy', 'laugh', 'grin'], spread: 0, face: 0 }); c.sound('kids-woah', 0.05, { gain: -9, hit: false }); [0, 1, 2, 3].forEach((i) => c.sound('bonk-2', 0.16 + i * 0.323, { gain: -17, pitch: i % 2 ? 1.12 : 0.94 }));
    if (c.f1.name === 'classroom') { const p = c.out.people.find((q) => q.who === star); Object.assign(p, { at: c.at(-0.5, 1.3), face: 172 }); return c.film({ eye: c.at3(-1.6, 3.9, -3.9), aim: c.at3(-0.2, 1.7, 5), eyeTo: c.at3(-1.1, 3.6, -3.2), aimTo: c.at3(-0.2, 1.7, 5), lens: 58, focus: star, soft: 0.004 }); }
    return c.film({ eye: c.at3(-1.2, 2.6, 13.5), aim: c.at3(0, 2.6, -1), eyeTo: c.at3(-0.5, 2.7, 10.5), aimTo: c.at3(0, 2.6, -1), lens: 44, focus: star, soft: 0.006 });
  },

  // The bus leaves, and nobody runs. Everybody waits in the rain, with dignity.
  bus(c) {
    const T = c.last; c.hold(0.55, 1.9); c.out.mood = 'night'; c.out.near = [8, 0, 24]; const wait = ['kevin', 'mom', 'mike'].filter((id) => !c.isBeast(id)); c.car({ kind: 'bus', tint: '#f2b01e', at: [3.2, 15.4], to: [3.2, -60], speed: 15.5, start: -0.05, beams: true, as: 'bus' });
    [[7.2, 22.3, 225, 'slow-no', 'scream', 'camera'], [9.5, 22.5, 225, 'folded', 'stern', 'kevin'], [7.5, 25.2, 215, 'wave', 'happy', [1, 3, 8]]].forEach(([x, z, face, does, feel, look], i) => c.put(wait[i], { at: [x, z], face, do: does, feel, look: typeof look === 'string' && look !== 'camera' && !wait.includes(look) ? 'camera' : look, ...(i ? {} : { o: { skip: 1.1 } }) }));
    c.effect('rain', {}); c.effect('splash', { at: [6.1, 0.15, 21.4], from: `${T}-0.04`, dir: [0.94, 0.34], speed: 5.2, up: 10.5, wide: 3 }); c.out.lights = [{ at: [2.4, 7.4, 17.6], tint: '#fff3ea', power: 60, reach: 26 }, { at: [9.2, 5.6, 23.4], tint: '#e6efff', power: 26, reach: 14 }]; c.out.ambience = [['rain-heavy', -12], ['rain-soft', -14]];
    c.sound('bus-pass', 0.12, { gain: -15, pan: -0.1 }); c.sound('splash-1', T, { gain: -5 }); c.sound('thunder', 0.2, { gain: -18 }); c.out.captionAt = 0.71; return c.film({ eye: [-8.6, 4.4, 11.9], aim: [7.6, 1.95, 22.9], eyeTo: [-7.8, 4.2, 12.5], aimTo: [7.6, 1.95, 22.9], lens: 23.5, ease: 'line', focus: wait[0], soft: 0.02, fixed: true });
  },
};
