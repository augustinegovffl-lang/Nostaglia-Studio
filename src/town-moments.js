// The big moments of a story, staged once and for all: somebody falls out of the sky, a chase, a wall, a door that slams.
// Each one gets the line and the place and gives a whole shot back: people, animals, things, sounds and the camera, all timed on
// a word. Places are given the way the camera sees them: [right, near], in steps of half a metre from where the star stands.
//
// c.at(x, z), c.at3(x, y, z)  a spot in this place          c.face(degrees)      0 looks into the camera
// c.put(id, spec)             somebody, person or animal    c.word               the moment the thing happens, as a plan writes it
// c.last                      the end of the line           c.turn               how often this moment was used before in this story

import { wordTime } from './town-reader.js';

const round = (v) => Math.round(v * 100) / 100;
const wordAt = (c, n, end) => wordTime(c.words, n, end);
const HANDFUL = ['cabbage', 'pizza', 'newspaper', 'bag', 'balloon', 'briefcase', 'umbrella', 'pineapple', 'soup', 'phone'];
const CREAM = [
  ['chips', '#fff6ee', 60, 0.16],
  ['chips', '#ff8fb6', 26, 0.14],
];

export const STAGED = {
  // Somebody falls from very high and lands sitting, as if that was the plan.
  crash(c) {
    const who = c.falling;
    const hit = c.last;
    const others = c.others.filter((id) => id !== who).slice(0, 2);
    c.hold(0.85, 1.7);
    c.sound('whistle-fall', 0.02, { lasts: hit, gain: -17, fall: [1.12, 0.62], in: 0.1, out: 0.02, swell: [-9, 0] });
    c.sound('impact-low', hit, { gain: -7 });
    const land = (at, extra = {}) =>
      c.put(who, {
        at,
        face: c.face(-13),
        do: 'sky-fall',
        o: { hit, height: c.inside ? 8 : 30, land: 'sit' },
        feel: 'deadpan',
        look: 'camera',
        steady: undefined,
        blink: [[`${hit}+0.52`, 0.2]],
        since: -0.2,
        ...extra,
      });
    // The rest of the flock, one after the other, all around.
    if (c.isBeast(who) && c.many(who))
      [
        [-3.7, 1],
        [0.1, -2.8],
        [5, 1.6],
        [-2.3, -4.6],
        [3.5, -4.8],
        [-5.4, -2.4],
        [0.4, 4.4],
        [6.2, -2.2],
      ].forEach(([x, z], i) =>
        c.put(who, {
          as: `more-${i}`,
          at: c.at(x, z),
          face: c.face((i * 67) % 50 - 25),
          do: 'sky-fall',
          o: { hit: `${hit}${i % 2 ? '+' : '-'}${(0.1 + 0.07 * i).toFixed(2)}`, height: c.inside ? 8 : 26 + i, seed: i + 2 },
          look: 'camera',
        }),
      );
    if (c.cake) {
      c.thing('cake', { at: c.at3(0, 0, 0), squashAt: hit });
      land(c.at3(0.1, 0.62, 0.3));
      c.sound('slime', hit, { gain: -8, hit: false });
      c.sound('splash-2', hit, { gain: -9 });
      others.forEach((id, i) =>
        c.put(id, {
          at: c.at(i ? 3.7 : -3.5, i ? 0.3 : 1),
          face: who,
          do: 'stand',
          feel: 'calm',
          look: who,
          beats: [{ at: `${hit}+0.03`, do: 'flinch', feel: 'shocked', ease: 0.06 }],
        }),
      );
      c.guests(9, { near: -2.6, beats: [{ at: `${hit}+0.05`, do: 'gasp', feel: 'shocked' }] });
      for (const [kind, tint, count, size] of CREAM)
        c.effect(kind, { at: c.at3(0, 1.6, 0.2), from: hit, count, tint, size, speed: 7, up: 7, floor: 0.02 });
      c.effect('dust', { at: c.at3(0, 0.8, 0.2), from: hit, count: 20, reach: 4, tint: '#fff6ee' });
      c.sound('crowd-gasp', `${hit}+0.1`, { gain: -13 });
      return c.film({
        eye: c.at3(-2.2, 3.3, 13.2),
        aim: c.at3(0, 2.3, 0),
        eyeTo: c.at3(-1.6, 3.1, 12),
        aimTo: c.at3(0, 2.3, 0),
        lens: 41,
        focus: who,
        soft: 0.02,
        shake: [[hit, 0.5]],
        then: [{ at: `${hit}+0.32`, in: 0.14, on: who, size: 'medium', from: c.face(-10), up: 7 }],
      });
    }
    if (c.road && c.turn === 0 && who !== 'chad' && !c.others.includes('chad')) {
      // on the car of somebody who loves it very much
      c.car({
        kind: 'sport',
        tint: '#e23b2f',
        at: c.at(2.35, -0.2),
        face: c.face(-10),
        squash: hit,
        alarm: `${hit}+0.13`,
        as: 'chads-car',
      });
      land(c.at3(1.93, 1.0, 2.2));
      c.put('chad', {
        at: c.at(-1.75, 3.4),
        face: c.face(0),
        do: 'flex',
        o: { pace: 4.2 },
        feel: 'smug',
        beats: [{ at: `${hit}+0.02`, do: 'flinch', feel: 'scream', look: 'chads-car', ease: 0.05 }],
      });
      others.slice(0, 1).forEach((id) => c.put(id, { at: c.at(-4.7, 0.6), face: who, do: 'stand', feel: 'deadpan', look: who }));
      c.effect('dust', { at: c.at3(1.95, 0.9, 1.9), from: hit, count: 26, reach: 5.4, size: 1.15, up: 1.2 });
      c.effect('chips', { at: c.at3(1.95, 2, 1.9), from: hit, count: 64, tint: '#d6f0fa', size: 0.11, speed: 6.5, up: 6, floor: 0.02 });
      c.effect('chips', { at: c.at3(1.95, 1.6, 1.9), from: hit, count: 8, tint: '#e23b2f', size: 0.36, speed: 5, up: 6, floor: 0.02 });
      c.sound('car-hit', hit, { gain: -1, over: 0.35 });
      c.sound('glass-3', `${hit}+0.03`, { gain: -9, over: 0.3 });
      c.sound('scream-2', `${hit}+0.09`, { gain: -13, pitch: 1.25 });
      c.sound('car-alarm', `${hit}+0.17`, { lasts: 'end', gain: -15, far: 0.15, in: 0.01, out: 0.02 });
      return c.film(
        {
          eye: c.at3(-1.4, 3.9, 16.9),
          aim: c.at3(0.1, 2.35, 1.4),
          eyeTo: c.at3(-1.1, 3.7, 15.2),
          aimTo: c.at3(0.22, 2.35, 1.4),
          lens: 43,
          ease: 'line',
          focus: 'chad',
          soft: 0.02,
          shake: [[hit, 0.6]],
          hand: 0.6,
          then: [{ at: `${hit}+0.24`, in: 0.13, on: who, size: 'medium', tall: 3.7, from: c.face(-14), up: 7, face: 0.37, soft: 0.03 }],
        },
        [[hit, 0.35]],
      );
    }
    land(c.at3(0.2, 0, 1));
    others.forEach((id, i) =>
      c.put(id, {
        at: c.at(i ? 3.2 : -3, i ? 0.2 : 0.4),
        face: who,
        do: 'stand',
        feel: 'calm',
        look: who,
        beats: [{ at: `${hit}+0.03`, do: 'flinch', feel: 'shocked', ease: 0.06 }],
      }),
    );
    if (!others.length) c.guests(5, { near: -3, beats: [{ at: `${hit}+0.04`, do: 'flinch', feel: 'shocked' }] });
    c.effect('dust', { at: c.at3(0.2, 0.1, 1), from: hit, count: 26, reach: 4.6, size: 1.1, up: 1.1 });
    c.effect('chips', {
      at: c.at3(0.2, 0.3, 1),
      from: hit,
      count: 26,
      tint: c.inside ? '#e9dcc3' : '#5a5f6b',
      size: 0.2,
      speed: 6,
      up: 6,
      floor: 0.02,
    });
    if (c.inside)
      c.effect('chips', {
        at: c.at3(0.2, 5.6, 1),
        from: `${hit}-0.16`,
        count: 22,
        tint: '#f1ead9',
        size: 0.26,
        speed: 2.4,
        up: 0,
        floor: 0.02,
      });
    c.sound('thud-1', hit, { gain: -5 });
    c.sound('rattle-2', `${hit}+0.05`, { gain: -13 });
    return c.film({
      eye: c.at3(2.6, 1.5, 11.6),
      aim: c.at3(0.1, 2.6, 0.6),
      eyeTo: c.at3(2.2, 1.5, 10.8),
      aimTo: c.at3(0.1, 2.3, 0.6),
      lens: 44,
      focus: others[0] || who,
      soft: 0.03,
      shake: [[hit, 0.5]],
      then: [{ at: `${hit}+0.3`, in: 0.14, on: who, size: 'close', from: c.face(12), up: 3 }],
    });
  },

  // One runs, the other runs faster. Every time from another side, with somebody jumping out of the way.
  chase(c) {
    const { by, of } = c.chase;
    const speed = 7.4;
    const n = c.turn % 4;
    const line = c.inside
      ? c.lane
      : [
          [0, -10],
          [0, 26],
        ];
    const [a, b] = line;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dir = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const spot = (d, side = 0) => c.at(a[0] + dir[0] * d + dir[1] * side, a[1] + dir[1] * d - dir[0] * side);
    const runs = (d, side) => ({
      at: spot(d, side),
      to: spot(long + d, side),
      speed,
      face: c.face((Math.atan2(dir[0], dir[1]) * 180) / Math.PI),
    });
    const lead = c.crowdOf(of) ? null : of;
    const after = [by, ...c.others.filter((id) => id !== by && id !== of).slice(0, 1)];
    const gap = 3.1;
    const start = c.inside ? 1.6 : 3;
    c.hold(0.12, 1.15);
    if (lead)
      c.put(lead, {
        ...runs(start + gap, -0.5),
        do: 'run',
        hold: c.isBeast(lead) && c.item ? { kind: c.item, size: 0.72 } : undefined,
        feel: 'panic',
        look: c.isBeast(lead) ? undefined : 'nothing',
      });
    after.forEach((id, i) => {
      if (!c.crowdOf(id))
        c.put(id, {
          ...runs(start - i * 1.7, i ? 1.3 : 0.5),
          do: 'run',
          o: { skip: i * 0.13 },
          feel: i ? 'happy' : c.isBeast(by) ? undefined : 'yell',
          look: lead || undefined,
        });
    });
    if (c.many(by) || c.many(of))
      for (let i = 0; i < 5; i += 1)
        c.put(c.kindOf(c.many(by) ? by : of), {
          as: i || lead || !c.crowdOf(by) ? `more-${i}` : by, // when only a crowd runs, the camera follows the first of them
          ...runs(start - 1.6 - i * 0.9 + (c.many(of) && !c.many(by) ? gap + 3 : 0), ((i % 3) - 1) * 1.7),
          do: 'run',
          o: { skip: i * 0.21 },
        });
    if (c.cake) c.thing('cake', { at: [...spot(long * 0.42, 3.1)].reduce((q, v, i) => (i ? [q[0], c.floor, v] : [v]), []) });
    // People see them coming a little too late.
    const pass = (d) => Math.max(0.05, (d - start - gap) / speed);
    (c.inside ? [0.35, 0.6, 0.8] : [0.24, 0.32, 0.44, 0.5, 0.62, 0.72]).forEach((part, i) => {
      const d = long * part;
      const side = (c.inside ? 1 : [-1, -1, 1, 1][n]) * (c.inside ? 2.6 : [3.5, 5.2, 4.3][i % 3]);
      const t = pass(d);
      c.extra(i, {
        at: spot(d, side),
        face: c.face(side > 0 ? 120 : 240),
        do: i % 3 ? 'stand' : 'phone',
        feel: 'calm',
        look: lead || by,
        beats: [{ at: t, do: ['flinch', 'jump', 'gasp'][i % 3], feel: 'shocked' }],
      });
      if (i % 2 === 0) {
        const kind = c.pick(HANDFUL);
        const p = spot(d, side * 0.8);
        const q = spot(d + 3.5, side * 0.3);
        c.thing(kind, {
          at: [p[0], 1.9, p[1]],
          size: 1.3,
          fly: { at: t, in: 0.85, height: 2.6, to: [q[0], c.floor + 0.05, q[1]], flip: 1.5, hidden: true },
        });
        c.sound(['rattle-2', 'bonk-3', 'pop'][i % 3], t, { gain: -14 });
      }
    });
    if (c.isBeast(lead) && c.kindOf(lead) === 'goose') c.sound('goose', 0.08, { gain: -12 });
    c.sound(n % 2 ? 'scream-2' : 'crowd-gasp', 0.3, { gain: -20 });
    const on = lead && !c.crowdOf(by) ? [by, lead] : lead || by;
    const hero = lead && (!c.isBeast(lead) || c.crowdOf(by) || c.star === lead) ? lead : by;
    /* the one with a face that says it all */ const turn = (Math.atan2(dir[0], dir[1]) * 180) / Math.PI;
    if (lead && hero === by && !c.canCarry(lead)) {
      // A goose runs in front of somebody bigger. From the front both of them are in the picture, one above the other.
      const [side, up, tall, lens] = (
        c.inside
          ? [
              [-28, 5, 7.4, 42],
              [-50, 9, 7.8, 40],
            ]
          : [
              [-18, 9, 7, 40],
              [44, 6, 8.6, 38],
              [21, 5, 7.6, 44],
              [-32, 3, 7.4, 46],
            ]
      )[n % (c.inside ? 2 : 4)];
      return c.film({ on, size: 'full', tall, from: c.face(turn + side), up, follow: true, move: 'track', by: 0.1, soft: 0.02, lens });
    }
    if (c.inside)
      return c.film(
        [
          {
            on,
            size: 'full',
            tall: 7.6,
            from: c.face(turn - (c.canCarry(lead) ? 32 : 74)),
            up: 5,
            follow: true,
            move: 'track',
            soft: 0.02,
            lens: 38,
          },
          { on: hero, size: 'full', tall: 6.8, from: c.face(turn - 34), up: -2, follow: true, move: 'track', soft: 0.02, lens: 42 },
        ][n % 2],
      );
    return c.film(
      [
        { on: hero, size: 'full', tall: 8.2, from: c.face(turn + 24), up: 5, follow: true, move: 'track', by: 0.1, soft: 0.02, lens: 40 },
        { on: on, size: 'full', tall: 7.4, from: c.face(turn + 82), up: 6, follow: true, move: 'track', soft: 0.02, lens: 36 },
        { on: hero, size: 'full', tall: 7.4, from: c.face(turn - 40), up: 11, follow: true, move: 'track', by: 0.12, soft: 0.02, lens: 44 },
        { on: hero, size: 'medium', tall: 6.2, from: c.face(turn - 20), up: -5, follow: true, move: 'track', soft: 0.02, lens: 46 },
      ][n],
    );
  },

  // Straight through the bricks. The holes have the shape of whoever made them.
  wall(c) {
    const { by, of } = c.chase;
    const lead = c.crowdOf(of) ? null : of;
    const [first, second] = lead && lead !== by ? [lead, by] : [by, c.others.find((id) => id !== by)];
    const hit = c.last;
    const size = (id) => (c.canCarry(id) ? { w: 2.9, h: 4 } : c.isBeast(id) ? { w: 1.7, h: 2 } : { w: 2.2, h: 3.5 });
    c.hold(0.7, 1.7);
    // The first thing that touches the bricks is a nose, or a beak with a cabbage in it.
    const reach = (id) => (c.canCarry(id) ? 1.9 : c.isBeast(id) ? 2.3 : 1);
    const go = (id, x, late) =>
      c.put(id, {
        at: c.at(x, -8.6 - late * 8),
        face: c.face(0),
        do: 'run',
        to: c.at(x, -reach(id)),
        arrive: `${hit}+${late}`,
        feel: c.isBeast(id) ? 'panic' : 'yell',
        hold: c.isBeast(id) && c.item ? { kind: c.item, size: 0.72 } : undefined,
        beats: [{ at: `${hit}+${late}`, do: 'run', to: c.at(x + 0.4, 15), speed: 8.2 }],
      });
    go(first, -1.9, 0);
    if (second && !c.crowdOf(second)) go(second, 1.5, 0.16);
    c.thing('brickwall', {
      at: c.at3(0, 0, 0),
      turn: c.face(0),
      hitAt: hit,
      wide: 22,
      holes: [{ x: -1.9, ...size(first) }, ...(second && !c.crowdOf(second) ? [{ x: 1.5, ...size(second), late: 0.16 }] : [])],
      seed: 3 + c.turn,
    });
    c.effect('dust', { at: c.at3(-0.4, 1, 0.5), from: hit, count: 30, reach: 4.4, size: 1.2, up: 1.6, tint: '#c98d7c' });
    c.effect('chips', { at: c.at3(-0.4, 2, 0.5), from: hit, count: 40, tint: '#b5604a', size: 0.17, speed: 8, up: 6, floor: 0.02 });
    c.sound('impact-low', hit, { gain: -5 });
    c.sound('crunch-2', hit, { gain: -5, pitch: 0.7 });
    c.sound('rattle-2', `${hit}+0.12`, { gain: -8, pitch: 0.7 });
    c.sound('thud-1', `${hit}+0.16`, { gain: -6 });
    if (c.kindOf(first) === 'goose') c.sound('goose', `${hit}+0.2`, { gain: -11 });
    return c.film({
      eye: c.at3(5.4, 2.4, 13),
      aim: c.at3(0, 3.1, 0),
      eyeTo: c.at3(4.6, 2.2, 12.2),
      aimTo: c.at3(-0.1, 2.8, 0),
      lens: 50,
      focus: c.at3(0, 2, 0),
      see: [c.at3(-1.9, 1.2, 1), c.at3(-1.9, 2.6, 1), c.at3(1.5, 1.6, 1), c.at3(3.6, 2.2, 1), c.at3(-3.8, 2.2, 1), c.at3(0, 4.4, 1)],
      soft: 0.01,
      shake: [[hit, 0.7]],
      hand: 0.7,
      // They come straight at us, and the camera turns along to keep their faces.
      then: [
        { at: `${hit}+0.2`, in: 0.3, ease: 'glide', on: first, size: 'full', tall: 8.4, from: c.face(26), up: 3, follow: true, lens: 44 },
      ],
    });
  },

  // It rains people, or geese, or whatever this town deserves.
  rain(c) {
    const drops = c.drops();
    const first = 0.55;
    const step = Math.max(0.17, Math.min(0.32, (c.seconds + 0.6) / drops.length));
    const spots = [
      [-2.7, 1.6],
      [2.9, 0.4],
      [-4.4, -2.4],
      [1.6, -3.6],
      [4.9, 2.4],
      [-1.7, -6],
      [-5.2, 3.8],
      [4.4, -5.6],
      [0.2, -8.6],
      [-3.9, -8.4],
      [3.1, -10.4],
      [6.2, -1.6],
    ];
    c.hold(0.75, 2.6);
    c.put(c.star, {
      at: c.at(0.2, 0),
      face: c.face(6),
      do: 'look-up',
      feel: 'worried',
      beats: [{ at: first, do: c.turn ? 'slump' : 'hands-on-head', feel: c.turn ? 'deadpan' : 'panic' }],
      look: 'camera',
    });
    drops.forEach((id, i) => {
      const [x, z] = spots[i % spots.length];
      const hit = first + i * step;
      c.drop(id, i, {
        at: c.at3(x, 0, z),
        face: c.face(((i * 47) % 90) - 45),
        do: 'sky-fall',
        o: { hit, height: 30 * hit, land: i % 3 ? 'sit' : 'flat' },
        feel: ['deadpan', 'happy', 'laugh', 'bored', 'shocked'][i % 5],
        look: i % 2 ? 'camera' : undefined,
      });
      c.effect('dust', { at: c.at3(x, 0.05, z), from: hit, count: 12, reach: 2.2, size: 0.8 });
      if (i < 9) c.sound(['thud-1', 'thud-2', 'bonk-1', 'thud-2', 'bonk-3'][i % 5], hit, { gain: i % 5 === 2 ? -13 : -9, pan: x / 9 });
    });
    c.sound('whistle-fall', 0, { lasts: first, gain: -20, fall: [1.1, 0.7], in: 0.05, out: 0.02 });
    c.sound('kids-woah', 0.5, { gain: -16, hit: false });
    return c.film({
      eye: c.at3(-1.6, 1.3, 13.4),
      aim: c.at3(0.2, 4.6, 0),
      eyeTo: c.at3(-1.2, 1.5, 12),
      aimTo: c.at3(0.2, 3.3, 0),
      lens: 55,
      focus: c.star,
      soft: 0.008,
      shake: [
        [first, 0.2],
        [first + 3 * step, 0.2],
      ],
    });
  },

  // A thief that does not even slow down.
  grab(c) {
    const thief = c.thief;
    const victim = !c.star || c.star === thief ? 'kevin' : c.star;
    const T = c.beat(0.45);
    const item = c.item || 'sandwich';
    c.hold(0.55, 1.7);
    const animal = c.isBeast(thief);
    const bird = ['goose', 'pigeon'].includes(c.kindOf(thief));
    if (c.f1.deck && bird) {
      const post = c.post();
      const from = [post[0], post[1] + 2.62, post[2]];
      if (item === 'switch') c.thing('switch', { at: post, turn: c.f1.spots.switch.face, post: true, text: c.label, goneAt: T });
      c.put(victim, {
        at: c.at(-0.2, 0),
        face: c.face(34),
        do: 'offer',
        feel: 'sweet',
        look: thief,
        ...(item !== 'switch' && { hold: { kind: item, hand: 'R', until: T } }),
        beats: [
          { at: `${T}+0.05`, do: 'flinch', feel: 'shocked', look: thief, ease: 0.06 },
          { at: `${T}+0.5`, do: 'slow-no', feel: 'scream', look: thief },
        ],
      });
      c.animal({
        kind: c.kindOf(thief),
        as: thief,
        at: from,
        face: c.face(-60),
        do: 'stand',
        look: victim,
        hold: { kind: item, from: T, size: 0.6 },
        beats: [{ at: `${T}+0.06`, do: 'fly', to: [round(from[0] + 30), round(from[2] + 22)], speed: 11, look: 'nothing' }],
      });
      c.sound('pigeon', 0.05, { gain: -10 });
      c.sound('rip-2', T, { gain: -8 });
      c.sound('whoosh-1', `${T}+0.05`, { gain: -6 });
      c.sound('record-scratch', `${T}+0.12`, { gain: -14 });
      const [ox, oz] = c.f1.o;
      const up = c.floor;
      return c.film({
        eye: [round(ox - 0.9), up + 3.1, round(oz + 9.4)],
        aim: [round(ox + 1), up + 2.5, round(oz + 0.3)],
        eyeTo: [round(ox - 0.7), up + 3, round(oz + 8.8)],
        aimTo: [round(ox + 1.1), up + 2.5, round(oz + 0.3)],
        lens: 40,
        focus: victim,
        soft: 0.012,
        fixed: true,
        then: [{ at: `${T}+0.5`, in: 0.13, on: victim, size: 'close', from: c.face(6), up: -3 }],
      });
    }
    c.put(victim, {
      at: c.at(-0.2, 0),
      face: c.face(24),
      do: 'offer',
      feel: 'sweet',
      look: c.witness || 'camera',
      hold: { kind: item, hand: 'R', until: T },
      beats: [
        { at: `${T}+0.05`, do: 'flinch', feel: 'shocked', look: thief, ease: 0.06 },
        { at: `${T}+0.5`, do: 'stand', feel: 'scream', look: 'camera' },
      ],
    });
    c.put(thief, {
      at: c.at(9.5, -0.6),
      face: c.face(270),
      do: 'run',
      to: c.at(1.0, 0.95),
      arrive: T,
      hold: { kind: item, from: T, ...(animal ? { size: 0.72 } : { hand: 'L' }) },
      feel: animal ? undefined : 'smug',
      beats: [{ at: T, do: 'run', to: c.at(-10, 4.4), speed: 8 }],
    });
    if (c.witness) c.put(c.witness, { at: c.at(1.9, -0.5), face: c.face(-30), do: 'stand', feel: 'bored' });
    c.sound(c.kindOf(thief) === 'goose' ? 'goose' : 'whoosh-1', T, { gain: -7 });
    c.sound('rip-2', T, { gain: -13 });
    c.sound('record-scratch', `${T}+0.12`, { gain: -14 });
    return c.film({
      eye: c.at3(2.2, 2.7, 10.6),
      aim: c.at3(0.4, 1.9, 0.2),
      eyeTo: c.at3(1.7, 2.6, 10),
      aimTo: c.at3(0.3, 1.9, 0.2),
      lens: 39,
      focus: victim,
      see: [victim, c.at3(1.4, 1.2, 1.2), c.at3(2.6, 1.2, 1)],
      soft: 0.025,
      then: [{ at: `${T}+0.34`, in: 0.13, on: victim, size: 'close', from: c.face(8), up: -3 }],
    });
  },

  // Two steps, a leap, and everything under it is flat.
  dive(c) {
    const T = c.beat(0.95);
    const prey = c.prey;
    c.hold(0.8, 2);
    const from = Math.max(0.05, 0);
    c.put(c.star || 'kevin', {
      at: c.at(-4.6, 0.2),
      face: c.face(90),
      do: 'run',
      to: c.at(-1.3, 0.2),
      arrive: `${T}-0.55`,
      feel: 'yell',
      beats: [
        { at: `${T}-0.55`, do: 'dive', o: { hit: T, far: 4.2 }, ease: 0.1 },
        { at: `${T}+0.55`, feel: 'grin', look: 'camera' },
      ],
      since: from,
    });
    if (prey)
      c.put(prey, {
        at: c.at(3.3, 0.35),
        face: c.face(-40),
        do: 'stand',
        look: c.star,
        hold: c.item && c.isBeast(prey) ? { kind: c.item, size: 0.72 } : undefined,
        beats: [{ at: `${T}-0.22`, do: c.isBeast(prey) ? 'startled' : 'cower', feel: c.isBeast(prey) ? undefined : 'scream' }],
        ...(c.isBeast(prey) ? {} : {}),
      });
    c.guests(6, { near: -4, beats: [{ at: T, do: 'gasp', feel: 'shocked' }] });
    c.effect('dust', { at: c.at3(3.2, 0.1, 0.4), from: T, count: 26, reach: 4, size: 1.1, up: 1.2 });
    if (prey && c.isBeast(prey)) {
      c.effect('chips', {
        at: c.at3(3.2, 1.2, 0.4),
        from: T,
        count: 46,
        tint: c.kindOf(prey) === 'rabbit' ? '#d9c2a0' : '#ffffff',
        size: 0.16,
        speed: 4,
        up: 7,
        floor: 0.02,
      });
      if (c.kindOf(prey) === 'goose') c.sound('goose', `${T}+0.04`, { gain: -5, pitch: 1.15 });
    }
    c.sound('whoosh-low', `${T}-0.4`, { gain: -9 });
    c.sound('thud-1', T, { gain: -4 });
    c.sound('impact-low', T, { gain: -10 });
    return c.film({
      eye: c.at3(-1.8, 1.7, 12.4),
      aim: c.at3(0.6, 2.2, 0),
      eyeTo: c.at3(0.4, 1.6, 11.4),
      aimTo: c.at3(1.9, 1.7, 0),
      lens: 44,
      focus: c.at3(1, 2, 0.2),
      see: [c.at3(-2.4, 2, 0.4), c.at3(-0.4, 1.8, 0.4), c.at3(1.4, 1.6, 0.4), c.at3(3.2, 1.4, 0.8), c.at3(3.2, 0.7, 0.8)],
      soft: 0.015,
      shake: [[T, 0.45]],
    });
  },

  // Up, and away, and very small. Without a person it is a washing machine, or whatever was in that shop.
  launch(c) {
    const T = c.beat(0.35);
    const washing = /washing|machine|laundry/i.test(c.text);
    const bang = /explod|blew|blows/i.test(c.text);
    const shop = /bakery|shop|store|bank|school|house|kitchen/i.exec(c.text)?.[0].toLowerCase();
    const who = washing || shop ? null : c.star;
    // Whoever does the throwing stands underneath, and bucks like a horse.
    const by = who && /\bthrew\b/i.test(c.text) && c.beast !== who && c.canCarry(c.beast) ? c.beast : null;
    const others = c.others.filter((id) => id !== who && id !== by).slice(0, 2);
    c.hold(0.7, 2.1);
    if (by) c.put(by, { at: c.at(0, 0.9), face: c.face(10), do: 'stand', feel: 'angry', beats: [{ at: `${T}-0.08`, do: 'jump' }] });
    if (who)
      c.put(who, {
        at: by ? c.at3(-0.16, 2.92, 0) : c.at(0, 0),
        face: c.face(10),
        do: 'launch',
        o: { hit: T },
        feel: 'scream',
        steady: false,
      });
    else if (washing)
      c.thing('washing', { at: c.at3(0, 0, 0), turn: c.face(12), fly: { at: T, in: 1.7, height: 9, to: c.at3(-1.5, 34, -8), flip: 2.4 } });
    else {
      // what comes out of a bakery that explodes: everything it had
      const goods = {
        bakery: ['sandwich', 'sandwich', 'pizza', 'bag'],
        shop: ['cabbage', 'pineapple', 'bag', 'soup'],
        store: ['cabbage', 'pineapple', 'bag', 'soup'],
        bank: ['moneybag', 'cash', 'briefcase', 'moneybag'],
        school: ['newspaper', 'ball', 'chair', 'clipboard'],
        house: ['chair', 'sofa', 'umbrella', 'cup'],
        kitchen: ['soup', 'pizza', 'cereal', 'chair'],
      }[shop] || ['bag', 'umbrella', 'chair', 'ball'];
      for (let i = 0; i < 14; i += 1) {
        const a = i * 2.4;
        const far = 3 + (i % 5) * 1.3;
        const at = c.at3(-6.4, 2.4, -4);
        const to = c.at3(-2 + Math.cos(a) * far, 0, 1.5 + Math.sin(a) * far * 0.8);
        c.thing(goods[i % goods.length], {
          at,
          size: 1.5,
          fly: {
            at: `${T}+${(0.02 * (i % 4)).toFixed(2)}`,
            in: 1 + 0.06 * (i % 6),
            height: 7 + (i % 4) * 1.6,
            to: [to[0], to[1] + 0.05, to[2]],
            flip: 2 + (i % 3),
            hidden: true,
          },
        });
      }
      c.effect('dust', { at: c.at3(-7.2, 2.2, -4), from: T, count: 34, reach: 7, size: 2.4, up: 3, tint: '#ffb066', life: 0.8 });
      c.effect('dust', { at: c.at3(-7.2, 1.2, -4), from: `${T}+0.12`, count: 30, reach: 8, size: 2.6, up: 4, tint: '#4d4650', life: 1.8 });
      c.out.lights = [...(c.out.lights || []), { at: c.at3(-5, 4, -2), tint: '#ff9a3c', power: 420, rest: 70, reach: 40, from: T }];
      c.guests(4, { near: 1.2, beats: [{ at: T, do: 'cower', feel: 'scream' }] });
      c.sound('impact-low', T, { gain: -2 });
      c.sound('glass-3', `${T}+0.03`, { gain: -7 });
      c.sound('metal-smash', `${T}+0.05`, { gain: -11 });
      c.sound('rattle-1', `${T}+0.7`, { gain: -10 });
      return c.film(
        {
          eye: c.at3(3.4, 2.4, 15),
          aim: c.at3(-2.4, 3.4, 0),
          eyeTo: c.at3(3.1, 2.3, 14.2),
          aimTo: c.at3(-2, 3.2, 0),
          lens: 52,
          focus: c.at3(-1, 2, 0),
          see: [c.at3(-5, 3, -1), c.at3(-2, 1.4, 1)],
          soft: 0.006,
          shake: [[T, 0.9]],
        },
        [[T, 0.75]],
      );
    }
    others.forEach((id, i) =>
      c.put(id, {
        at: c.at(i ? -3.4 : 3.2, -1.2),
        face: c.face(i ? 20 : -20),
        do: 'stand',
        feel: 'calm',
        look: who || 'camera',
        beats: [{ at: T, do: 'look-up', feel: 'shocked' }],
      }),
    );
    if (!others.length) c.guests(4, { near: -3, beats: [{ at: T, do: 'look-up', feel: 'shocked' }] });
    c.effect('dust', { at: c.at3(0, 0.2, 0), from: T, count: 30, reach: 5, size: 1.4, up: 1.6, tint: bang ? '#6b6470' : '#d9cfbf' });
    c.effect('chips', {
      at: c.at3(0, 0.6, 0),
      from: T,
      count: 46,
      tint: bang ? '#ff9a3c' : '#5a5f6b',
      size: 0.2,
      speed: 8,
      up: 10,
      floor: 0.02,
    });
    c.sound('impact-low', T, { gain: -3 });
    c.sound('metal-smash', T, { gain: bang ? -9 : -18, over: 0.4 });
    c.sound('whistle-fall', `${T}+0.1`, { lasts: 'end', gain: -17, fall: [0.7, 1.2], in: 0.05, out: 0.1 });
    c.sound('scream-2', `${T}+0.06`, { gain: -12, pitch: 1.2 });
    if (/\bwindow\b/i.test(c.text)) {
      c.sound('glass-3', `${T}+0.05`, { gain: -6 });
      c.effect('chips', { at: c.at3(0, 4, 0), from: T, count: 40, tint: '#cfeaf5', size: 0.2, speed: 7, up: 8, floor: 0.02 });
    }
    // The camera goes up with whoever is flying, so the face stays big enough to read; the town gets small below.
    const start = {
      eye: c.at3(1.6, 1.3, by ? 12.4 : 9.6),
      aim: c.at3(0.6, by ? 3.4 : 2.6, 0),
      lens: 50,
      focus: who || c.at3(0, 2, 0),
      see: who || c.at3(0, 1.6, 1.5),
      soft: 0.01,
      shake: [[T, 0.8]],
    };
    if (who)
      return c.film(
        {
          ...start,
          then: [
            {
              at: `${T}+0.16`,
              in: 0.3,
              ease: 'glide',
              on: who,
              size: 'full',
              tall: 8.6,
              face: 0.56,
              shift: [0.1, 0],
              from: c.face(18),
              up: 24,
              lens: 46,
              soft: 0,
              follow: true,
              fixed: true,
            },
          ],
        },
        bang ? [[T, 0.7]] : [],
      );
    return c.film(
      {
        ...start,
        then: [
          { at: `${T}+0.02`, in: 0.55, ease: 'glide', aim: c.at3(0, 14, 0), eye: c.at3(1.6, 1.3, 10.4), lens: 62, soft: 0, fixed: true },
        ],
      },
      bang ? [[T, 0.7]] : [],
    );
  },

  // The door opens. Everybody looks. The door closes.
  door(c) {
    const open = c.find(/^open/i);
    const shut = c.find(/^(clos|slam|shut)/i, true);
    // Mostly somebody opens up for a visitor. Whoever answers from behind a door that I open was there already.
    const behind = c.f.behind;
    const inside = behind || c.opener;
    const outside = behind ? [c.opener] : c.others.filter((id) => id !== inside).slice(0, 2);
    if (!outside.length) outside.push(inside !== 'kevin' ? 'kevin' : c.before && c.before !== 'kevin' ? c.before : 'mike');
    if (shut) c.hold(0.7, 2);
    else c.hold(0.5, 1.9);
    c.thing('doorway', { at: c.at3(0, 0, -3.4), turn: c.face(0), openAt: open ?? -2, shutAt: shut ?? 99 });
    c.put(inside, {
      at: c.at(0.15, behind ? -5.8 : -5.0),
      face: c.face(4),
      do: 'stand',
      feel: 'calm',
      look: behind ? 'camera' : outside[0] || 'camera',
      beats: shut
        ? [{ at: `${shut}-0.35`, do: 'shake-head', feel: 'stern' }]
        : behind
          ? []
          : [{ at: open ? `${open}+0.3` : 0.3, feel: 'shocked' }],
    });
    outside.forEach((id, i) =>
      c.put(id, {
        at: c.at(i ? 2.5 : behind ? -1.5 : -1.35, i ? 0.2 : -0.3),
        face: behind ? c.face(150) : inside,
        do: behind ? 'stand' : 'wave',
        feel: 'happy',
        look: inside,
        beats: shut
          ? [{ at: `${shut}+0.04`, do: 'flinch', feel: 'shocked', ease: 0.05 }]
          : behind
            ? [{ at: open ? `${open}+0.34` : 0.4, feel: 'confused' }]
            : [],
      }),
    );
    if (c.f.crowd || c.f.young)
      c.guests(10, {
        young: true,
        sides: true,
        do: ['wave', 'jump', 'cheer'],
        feel: ['happy', 'laugh'],
        beats: shut ? [{ at: `${shut}+0.05`, do: 'stand', feel: 'shocked' }] : [],
      });
    if (open) c.sound('squeak-2', open, { gain: -15 });
    if (shut) {
      c.sound('impact-low', `${shut}+0.09`, { gain: -6 });
      c.sound('thud-1', `${shut}+0.09`, { gain: -3 });
      c.effect('dust', { at: c.at3(0, 0.3, -2.8), from: `${shut}+0.1`, count: 14, reach: 2.4, size: 0.7 });
    }
    return c.film({
      eye: c.at3(3.1, 3.9, 8.6),
      aim: c.at3(-0.75, 2.6, -3.2),
      eyeTo: c.at3(2.5, 3.7, 7.7),
      aimTo: c.at3(-0.7, 2.6, -3.2),
      lens: 45,
      focus: inside,
      see: [...(outside[0] && !behind ? [outside[0]] : []), c.at3(-0.5, 2.8, -2.9), c.at3(0.6, 3, -2.9), c.at3(0, 1.6, -2.9)],
      soft: 0.012,
      shake: shut ? [[`${shut}+0.09`, 0.55]] : [],
    });
  },

  // Out of thin air, and not impressed.
  appear(c) {
    const T = c.word;
    const kind = c.beast || 'goose';
    const many = c.many(kind);
    const star = c.star && !c.isBeast(c.star) ? c.star : c.others.find((id) => !c.isBeast(id)) || (c.f.i < 3 ? 'mike' : 'kevin');
    const spots = many
      ? [
          [1.8, 0.8],
          [-1.8, 0.6],
          [2.7, -1],
          [-2.8, -1.2],
          [0.8, 2.2],
        ]
      : [[1.75, 0.75]];
    c.hold(0.6, 1.5);
    const behind = /behind/i.test(c.text);
    c.put(star, {
      at: c.at(0, 0),
      face: c.face(8),
      do: 'stand',
      feel: 'calm',
      look: 'camera',
      beats: [
        { at: `${T}+0.05`, do: 'flinch', feel: 'shocked', look: kind, ease: 0.06 },
        { at: `${T}+0.75`, do: 'stand', feel: 'deadpan', look: 'camera' },
      ],
    });
    const spot = c.inside && c.bed && /\bbed\b/i.test(c.text) ? c.bed : null;
    spots.forEach(([x, z], i) => {
      const at = spot ? spot : c.at3(behind ? -1.6 : x, 0, behind ? -1.4 : z);
      c.put(kind, {
        as: i ? `${kind}-${i}` : kind,
        at,
        face: c.face(x > 0 ? -28 : 28),
        do: 'stand',
        appear: `${T}+${(i * 0.11).toFixed(2)}`,
        look: 'camera',
      });
      c.effect('dust', {
        at: [at[0], at[1] + 0.8, at[2]],
        from: `${T}+${(i * 0.11).toFixed(2)}`,
        count: 16,
        reach: 1.7,
        size: 0.75,
        tint: '#ffffff',
        life: 0.8,
      });
      c.sound('pop', `${T}+${(i * 0.11).toFixed(2)}`, { gain: -6, pitch: 1 - i * 0.06 });
    });
    if (kind === 'goose') c.sound('goose', `${T}+0.24`, { gain: -9 });
    return c.film({
      on: [star, kind],
      size: 'full',
      from: c.face(c.turn % 2 ? 18 : -14),
      up: 4,
      tall: many ? 7 : 5.4,
      move: 'push',
      by: 0.08,
      soft: 0.03,
      then: [{ at: `${T}+0.42`, in: 0.13, on: kind, size: 'close', from: c.face(-6), up: 1 }],
    });
  },

  // Straight into the building, by somebody who takes driving very seriously. Until then it is a perfectly normal lesson.
  ram(c) {
    const who = c.driver;
    const beast = c.isBeast(who);
    const tractor = c.f.ride === 'tractor';
    const hit = c.beat(0.7, c.f.moment.to);
    const [w, d, h] = c.inside ? c.f1.size : [22, 16, 9];
    const [mx, mz] = c.inside ? [0, 0] : c.f1.o;
    const back = c.inside ? -d / 2 + 0.5 : mz - 6;
    const x = mx - w * 0.12;
    const nose = tractor ? 4.2 : 4.5;
    const tint = c.inside ? '#c9a27c' : '#b5604a';
    c.hold(1, 2.5);
    c.thing('brickwall', {
      at: [mx, c.floor, back],
      turn: 0,
      hitAt: hit,
      wide: w,
      tall: h,
      tint,
      dark: true,
      sudden: true,
      holes: [{ x: round(x - mx), w: 5, h: 4.6 }],
      seed: 5 + c.turn,
    });
    c.car({
      kind: tractor ? 'tractor' : 'open',
      tint: beast ? '#3aa0ff' : '#e23b2f',
      at: [x, back - nose - 15],
      y: c.floor,
      face: 0,
      start: 0,
      to: [x, back - nose],
      arrive: hit,
      beats: [{ at: hit, to: [round(x + 0.4), round(back + 4)], speed: 13 }],
      beams: true,
      engine: true,
      as: 'their-car',
    });
    c.put(who, {
      rides: 'their-car',
      at: [x, back - nose],
      face: 0,
      do: 'drive',
      feel: beast ? undefined : 'proud',
      look: beast ? undefined : 'nothing',
      appear: `${hit}-0.03`,
      beats: [{ at: `${hit}+0.6`, feel: 'deadpan', look: 'camera' }],
    });
    if (c.f1.name === 'classroom')
      c.put('teacher', {
        at: [3.6, -4.4],
        face: -24,
        do: 'point',
        feel: 'stern',
        look: 'nothing',
        beats: [{ at: `${hit}+0.03`, do: 'gasp', feel: 'shocked', look: 'their-car' }],
      });
    c.guests(15, { do: 'stand', feel: 'calm', beats: [{ at: `${hit}+0.02`, do: 'flinch', feel: 'shocked' }] });
    c.effect('dust', { at: [x, 1, back + 1], from: hit, count: 26, reach: 5.4, size: 1.3, up: 2.4, tint: '#d9c0a0', life: 0.7 });
    c.effect('chips', { at: [x, 2, back + 0.6], from: hit, count: 44, tint, size: 0.2, speed: 8, up: 7, floor: 0.02 });
    c.sound('engine-start', 0, { gain: -12, lasts: hit });
    c.sound('car-hit', hit, { gain: -2 });
    c.sound('impact-low', hit, { gain: -5 });
    c.sound('crunch-2', hit, { gain: -7, pitch: 0.7 });
    if (beast) c.sound({ cow: 'cow', goose: 'goose', cat: 'cat', pigeon: 'pigeon' }[c.kindOf(who)] || 'dog', `${hit}+0.75`, { gain: -4 });
    // First over the heads of the class, then only the face of the driver.
    const seat = [round(x + (tractor ? 0.4 : 1.32)), tractor ? 4.6 : 3.2, round(back + (tractor ? 2.8 : 3.2))];
    const top = c.inside ? h - 0.7 : 6.4;
    return c.film(
      {
        eye: [round(x + 4.4), top, round(back + 13.6)],
        aim: [round(x + 0.7), 1.9, round(back + 1.6)],
        eyeTo: [round(x + 4), top - 0.2, round(back + 13)],
        aimTo: [round(x + 0.7), 2, round(back + 1.8)],
        lens: 52,
        focus: [x, 2, back + 3],
        soft: 0.008,
        fixed: true,
        shake: [[hit, 0.9]],
        then: [
          {
            at: `${hit}+0.72`,
            in: 0.14,
            eye: [round(seat[0] + 1.5), round(seat[1] + 1.1), round(seat[2] + 6.4)],
            aim: seat,
            eyeTo: [round(seat[0] + 1.4), round(seat[1] + 1), round(seat[2] + 5.8)],
            lens: 28,
            focus: seat,
            soft: 0.02,
          },
        ],
      },
      [[hit, 0.4]],
    );
  },

  // A calm drive through town with the family. The camera is on the bonnet.
  drive(c) {
    const who = c.driver;
    const kind = c.f.ride === 'tractor' ? 'tractor' : 'open';
    const speed = 8.5;
    const [a, b] = c.inside
      ? [
          [0, -6],
          [0, 20],
        ]
      : [c.at(c.road ? -3.3 : -10, c.road ? -16 : 1), c.at(c.road ? -3.3 : 34, c.road ? 40 : 1)];
    const face = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
    c.hold(0.35, 1.6);
    const some = c.pick(['#e23b2f', '#3aa0ff', '#f2b01e', '#5ac48a']);
    c.car({
      kind,
      tint: kind === 'open' && /\b(my|our|his|her|their|\w+'s) car\b/i.test(c.f.told) ? '#e23b2f' : some, // everybody's car is red, whoever drives it
      at: a,
      y: c.floor,
      start: 0,
      to: b,
      speed,
      engine: true,
      as: 'their-car',
    });
    c.put(who, {
      rides: 'their-car',
      at: a,
      face,
      do: 'drive',
      feel: c.isBeast(who) ? undefined : c.f.act.feel || 'proud',
      look: 'nothing',
    });
    const next = c.others.find((id) => id !== who);
    if (next && kind !== 'tractor')
      c.put(next, { rides: 'their-car', seat: 1, at: a, face, do: 'sit', o: { seat: 1.3, from: 'seat' }, feel: 'worried', look: who });
    c.sound('car-pass', 0, { gain: -15 });
    c.sound('engine-start', 0, { gain: -14 });
    if (c.kindOf(who) === 'cow') c.sound('cow', c.word, { gain: -8 });
    [0.3, 0.45, 0.62, 0.8].forEach((f, i) =>
      c.extra(i, {
        at: [round(a[0] + (b[0] - a[0]) * f + (i % 2 ? 12 : -5.6) * Math.cos((face * Math.PI) / 180)), round(a[1] + (b[1] - a[1]) * f)],
        face: face + (i % 2 ? -90 : 90),
        do: ['wave', 'point', 'stand', 'phone'][i],
        feel: 'calm',
        look: who,
      }),
    );
    return c.film({
      on: who,
      size: 'medium',
      from: face + [34, -38, 20][c.turn % 3],
      up: 6,
      tall: 5,
      follow: true,
      move: 'track',
      by: 0.1,
      soft: 0.02,
      lens: 42,
    });
  },

  // Nothing moves any more, so the car is where they live now. Everybody else has moved into theirs.
  stuck(c) {
    const next = c.star && !c.isBeast(c.star) && !['kevin', 'dad', 'mom'].includes(c.star) ? c.star : 'man';
    const about = c.star === next;
    const [at, beside] = [c.at(-2, 0), c.at(2.5, -0.5)];
    const face = c.face(0);
    [
      { kind: 'open', tint: '#e23b2f', at, as: 'their-car' },
      { kind: 'open', tint: '#3aa0ff', at: beside, as: 'next-car' },
      { kind: 'hatch', tint: '#f2b01e', at: c.at(-2, -7.6), as: 'car-3' },
      { kind: 'bus', tint: '#f2b01e', at: c.at(2.7, -11.5), as: 'car-4' },
      { kind: 'sport', tint: '#5ac48a', at: c.at(-2, -14.6), as: 'car-5' },
    ].forEach((car) => c.car({ ...car, y: c.floor, face }));
    c.put('dad', { rides: 'their-car', at, face, do: 'drive', feel: 'sleepy', look: 'nothing' });
    c.put('kevin', {
      rides: 'their-car',
      seat: 1,
      at,
      face,
      do: 'sit',
      o: { seat: 1.3, from: 'seat' },
      feel: 'bored',
      look: about ? next : 'camera',
    });
    c.put(next, {
      rides: 'next-car',
      at: beside,
      face,
      do: 'drive',
      feel: about ? 'happy' : 'bored',
      look: about ? 'kevin' : 'nothing',
      ...(about && { beats: [{ at: c.word, do: 'drive', arms: 'wave', look: 'kevin' }] }),
    });
    c.thing('television', { at: c.at3(-1.35, 1.42, 2.6), turn: c.face(172), size: 0.4 });
    c.thing('placard', {
      at: c.at3(-3.75, 0.4, 3.1),
      turn: c.face(12),
      size: 0.8,
      text: 'HOME\nSWEET\nCAR',
      back: '#2f7d4f',
      ink: '#ffffff',
    });
    // Whoever is to blame for it stands in front of them.
    const law = c.f.mayorIs.greg ? 'greg' : c.f.beasts[0]?.kind || c.before?.beasts?.[0]?.kind;
    if (law && c.isBeast(law)) c.put(law, { at: c.at(-0.05, 4.1), face: c.face(-14), do: 'stand', look: 'camera' });
    c.sound('car-horn', 0.25, { gain: -17 });
    c.hold(0.45, 1.8);
    // Whoever sits in the next car, with theirs behind.
    if (about) return c.film({ on: next, size: 'full', tall: 5.4, from: c.face(24), up: 17, move: 'push', by: 0.1, soft: 0.02, lens: 42 });
    return c.film({
      eye: c.at3(-1.2, 5.4, 12.6),
      aim: c.at3(-1.75, 2, 0.6),
      eyeTo: c.at3(-1.7, 5, 11.4),
      aimTo: c.at3(-1.9, 2.1, 0.4),
      lens: 42,
      soft: 0.012,
      fixed: true,
    });
  },

  // Up a very long ladder. The camera is above, and it is a long way down.
  climb(c) {
    const who = c.star && !c.isBeast(c.star) ? c.star : 'kevin';
    c.hold(0.35, 1.5);
    const [x, z] = [63, -75.25];
    c.put(who, {
      at: [x, 19.2, z],
      face: 180,
      do: 'climb',
      o: { speed: 1.9 },
      feel: 'worried',
      look: 'nothing',
      steady: false,
      beats: [{ at: 'end-0.5', look: 'camera', feel: 'scared' }],
    });
    c.out.near = [58, 0, -74];
    c.sound('wind', 0, { gain: -13, lasts: 'end' });
    c.sound('rattle-2', 0.2, { gain: -20 });
    c.sound('squeak-2', 0.55, { gain: -19, pitch: 0.7 });
    return c.film({
      eye: [x + 1.5, 29.6, z + 3.6],
      aim: [x - 0.5, 18, z + 0.6],
      eyeTo: [x + 1.2, 29.9, z + 3.4],
      aimTo: [x - 0.5, 20.2, z + 0.6],
      lens: 58,
      focus: who,
      see: who,
      back: true,
      soft: 0,
      hand: 0.8,
      fixed: true,
    });
  },

  // Somebody finds the switch. Until then there is nothing to see.
  lights(c) {
    const T = c.beat(0.35);
    const who = c.star && !c.isBeast(c.star) ? c.star : 'mike';
    const tractor = c.f.ride === 'tractor';
    c.hold(0.7, 2);
    c.out.mood = 'night';
    c.out.dark = { until: T, how: 0.78 };
    if (c.f.ride) {
      const at = c.at(-3.5, -2.6);
      c.car({ kind: tractor ? 'tractor' : 'open', at, y: c.floor, face: c.face(64), beamsAt: T, engine: true, as: 'their-car' });
      c.put(who, { rides: 'their-car', at, face: c.face(64), do: 'drive', feel: 'happy', look: 'camera' });
      c.sound('switch', T, { gain: -4 });
      c.sound('tractor', T, { gain: -7, lasts: 'end' });
      c.out.lights = [
        { at: c.at3(1.6, 3.6, 2.2), tint: '#fff1c8', power: 70, reach: 24, from: T },
        { at: c.at3(-3, 6.4, 1.6), tint: '#ffe2b0', power: 30, reach: 14, from: T },
      ];
      [
        [1.4, -1.7, 268],
        [2.9, -0.2, 262],
        [4.3, -1.9, 272],
        [5.4, 0.3, 266],
        [3.1, -3.4, 276],
      ].forEach(([x, z, face], i) =>
        c.extra(i, {
          at: c.at(x, z),
          face: c.face(face + 38),
          do: 'stand',
          feel: 'worried',
          beats: [{ at: `${T}+${(0.05 + i * 0.03).toFixed(2)}`, do: i % 2 ? 'flinch' : 'salute', feel: 'shocked', look: 'their-car' }],
        }),
      ); // a hand over the eyes looks like a salute, and in this town it may well be one
    } else {
      c.put(who, {
        at: c.at(0.3, 0.4),
        face: c.face(6),
        do: 'press',
        o: { when: T },
        feel: 'worried',
        beats: [{ at: `${T}+0.3`, feel: 'proud', look: 'camera' }],
      });
      c.sound('lights-on', T, { gain: -3 });
      c.out.lights = [{ at: c.at3(0, 7, 3), tint: '#fff1c8', power: 110, reach: 30, from: T }];
      c.guests(6, { near: -2.2, do: 'stand', feel: 'worried', beats: [{ at: `${T}+0.06`, do: 'flinch', feel: 'shocked' }] });
    }
    return c.film(
      {
        eye: c.at3(-0.4, 2.9, 13),
        aim: c.at3(-0.5, 2.5, -1),
        eyeTo: c.at3(-0.8, 2.8, 12),
        aimTo: c.at3(-0.8, 2.6, -1),
        lens: 46,
        focus: who,
        see: [who, c.at3(2.4, 2.4, -0.4)],
        soft: 0.008,
      },
      [[T, 0.25]],
    );
  },

  // One finger, one button, and everybody holds their breath.
  press(c) {
    const T = c.beat(0.5);
    const who = c.star && !c.isBeast(c.star) ? c.star : 'kevin';
    const plate = c.at3(0.66, 0, 0.36);
    c.hold(0.55, 1.6);
    c.put(who, {
      at: c.at(-0.64, 0),
      face: c.face(74),
      do: 'press',
      o: { when: T },
      feel: 'worried',
      look: [plate[0], plate[1] + 1.7, plate[2]],
      beats: [{ at: `${T}+0.22`, feel: 'hopeful', look: 'camera' }],
    });
    c.thing('switch', { at: plate, turn: c.face(296), post: true, onAt: T, text: c.label });
    if (!c.f1.deck)
      c.guests(9, { near: -3.4, do: ['hold-breath', 'stand', 'hands-on-head'], feel: ['worried', 'puffed', 'scared'], look: who });
    c.sound('drum-roll', 0, { lasts: T, gain: -15, in: 0.1, out: 0.03 });
    c.sound('switch', T, { gain: -1 });
    return c.film({
      eye: c.at3(0.7, 2.5, 7.4),
      aim: c.at3(0.05, 2.15, 0),
      eyeTo: c.at3(0.55, 2.4, 6.4),
      aimTo: c.at3(0.05, 2.2, 0),
      lens: 36,
      focus: who,
      see: [who, [plate[0], plate[1] + 1.7, plate[2]]],
      soft: 0.03,
    });
  },

  // Two people, one spot. Or the whole town, one spot.
  bump(c) {
    const T = c.beat(0.8, c.f.moment.to);
    c.hold(0.75, 1.9);
    if (c.f.moment.crowd) {
      [
        [-0.9, 1.9, 0],
        [3.1, -0.2, 0.13],
        [-4.1, -1.2, 0.22],
        [5.6, -3.2, 0.3],
        [0.4, -4.4, 0.36],
        [-7.2, 2.4, 0.44],
      ].forEach(([x, z, late], n) => {
        for (const s of [-1, 1])
          c.extra(n * 2 + (s > 0 ? 1 : 0), {
            at: c.at(x + s * (5 + (n % 3)), z + s * 0.12),
            face: c.face(-90 * s),
            do: 'run',
            feel: 'panic',
            look: 'nothing',
            to: c.at(x + s * 0.72, z + s * 0.12),
            arrive: `${T}+${late}`,
            beats: [{ at: `${T}+${late}`, do: 'slip', o: { at: 0 }, feel: 'dizzy', ease: 0.05 }],
          });
        c.sound(`bonk-${(n % 3) + 1}`, `${T}+${late}`, { gain: -8 - n, pan: x / 8, pitch: 0.9 + 0.08 * n });
        c.effect('dust', { at: c.at3(x, 1.6, z), from: `${T}+${late}`, count: 9, reach: 1.7, size: 0.6 });
      });
      if (!c.f.who.includes('dave'))
        c.put('dave', {
          at: c.at(1.1, 3.3),
          face: c.face(-8),
          do: 'hold-up',
          hold: { kind: 'cardboard', hand: 'R', text: 'I TOLD\nYOU' },
          feel: 'wise',
          look: 'camera',
        });
      c.sound('crowd-gasp', `${T}+0.1`, { gain: -13 });
      c.sound('thud-1', `${T}+0.5`, { gain: -9 });
      return c.film({
        eye: c.at3(-2.4, 5.4, 14),
        aim: c.at3(0.4, 1.5, -0.6),
        eyeTo: c.at3(-1.8, 5, 12.8),
        aimTo: c.at3(0.4, 1.5, -0.4),
        lens: 50,
        focus: c.at3(0, 1.6, 0),
        see: [c.at3(-0.9, 1.5, 1.7), c.at3(2.7, 1.5, -0.5), c.at3(1.1, 2.4, 3.3)],
        soft: 0.006,
        shake: [[T, 0.35]],
      });
    }
    const who = c.star || 'kevin';
    const other =
      c.others.find((id) => id !== who) || c.f.beasts.map((b) => b.kind).find((id) => id !== who) || (who === 'greg' ? 'mike' : 'greg');
    const boss = ['mayor', 'greg', 'grandma', 'mom', 'king', 'teacher'].includes(other);
    c.put(who, {
      at: c.at(-6.2, 0.35),
      face: c.face(90),
      do: 'run',
      to: c.at(-0.72, 0.35),
      arrive: T,
      feel: 'panic',
      look: 'nothing',
      beats: [{ at: T, do: 'slip', o: { at: 0 }, feel: 'dizzy', ease: 0.05 }],
    });
    c.put(other, {
      at: c.at(0.8, 0.3),
      face: c.face(-34),
      do: 'stand',
      feel: 'calm',
      look: 'nothing',
      beats: boss
        ? [{ at: `${T}+0.3`, do: 'hands-on-hips', feel: 'stern', look: who }]
        : [{ at: T, do: 'slip', o: { at: 0 }, feel: 'dizzy', ease: 0.05 }],
    }); // the important ones do not even move
    c.sound('bonk-2', T, { gain: -4 });
    c.sound('thud-1', `${T}+0.5`, { gain: -6 });
    c.effect('dust', { at: c.at3(-0.1, 1.8, 0.4), from: T, count: 12, reach: 2, size: 0.7 });
    return c.film({
      eye: c.at3(-0.7, 2.6, 10.6),
      aim: c.at3(-0.5, 2, 0.2),
      eyeTo: c.at3(-0.4, 2.5, 9.8),
      aimTo: c.at3(-0.2, 1.9, 0.2),
      lens: 43,
      focus: other,
      see: [other, c.at3(-1.4, 1.4, 0.5), c.at3(-3.4, 2, 0.5)],
      soft: 0.015,
      shake: [[T, 0.35]],
      then: [{ at: `${T}+0.62`, in: 0.14, on: other, size: 'close', from: c.face(-12), up: -9 }],
    });
  },

  // The moon has a face, and an opinion.
  moon(c) {
    const { on, says } = c.f.moment;
    const who = c.star && !c.isBeast(c.star) ? c.star : 'kevin';
    const T = on ? c.beat(0.5, c.f.moment.to) : c.beat(0.3, c.f.moment.to);
    c.out.mood = 'night';
    const deck = !!c.f1.deck;
    const high = c.f1.name === 'home' ? 30 : deck ? 15 : 24;
    const size = deck ? 10.5 : 12;
    const [mx, mz] = c.road ? c.at(-2.5, -54) : c.at(deck ? -21 : -13, -52);
    const moon = [mx, round(c.floor + high), mz];
    const [ox, oz] = c.f1.o;
    const turn = Math.round((Math.atan2(ox - mx, oz - mz) * 180) / Math.PI);
    const soon = !says && !on && /,$/.test(c.text.trim()); // "And then the moon said," and the words come with the next picture
    c.out.captionAt = 0.72;
    c.out.sky = { disc: 0, sun: { from: [moon[0] - ox, 34, moon[2] - oz].map((v) => Math.round(v) / 50), power: 2.1 } };
    c.sound('crickets', 0, { gain: -20, lasts: 'end' });
    const side = c.road ? 1.5 : 2.6;
    const drop = (moon[1] - c.floor - 1.5) / 3.45;
    const low = {
      eye: c.at3(side, 1.5, 6.4),
      aim: c.at3(side - (c.road ? 1.5 : 6), drop, -12),
      eyeTo: c.at3(side - 0.2, 1.5, 6),
      aimTo: c.at3(side - (c.road ? 1.5 : 6), drop + 0.2, -12),
      lens: 54,
      focus: moon,
      see: [moon],
      soft: 0,
      fixed: true,
    };
    if (on) {
      // it flickers like an old lamp, and it is still asleep
      const again = c.earlier?.moment?.kind === 'press';
      c.hold(0.75, 1.9);
      c.thing('moon', { at: moon, size, turn, onAt: T, asleep: true });
      c.out.dark = { until: T, how: 0.7 };
      c.sound('lights-on', T, { gain: -4 });
      c.sound('ding', `${T}+0.3`, { gain: -16, pitch: 0.6 });
      c.put(who, {
        at: c.at(0.4, 0),
        face: c.face(again ? 172 : 200),
        do: again ? 'stand' : 'press',
        o: again ? undefined : { when: `${T}-0.12` },
        feel: 'worried',
        look: moon,
        beats: [{ at: `${T}+0.12`, do: 'look-up', feel: 'shocked' }],
      });
      c.thing('switch', { at: c.at3(1.2, 0, -1.1), turn: c.face(200), post: true, text: c.label, ...(again ? {} : { onAt: `${T}-0.12` }) });
      if (!again) c.sound('switch', `${T}-0.12`, { gain: -3 });
      return c.film(low, [[T, 0.4]]);
    }
    if (says) {
      // and then a face that would rather not have asked
      const end = wordAt(c, says.to, true);
      c.hold(0.9, 2);
      c.thing('moon', {
        at: moon,
        size,
        turn,
        talkAt: wordAt(c, says.from),
        hushAt: end,
        feel: 'stern',
        gaze: { from: [0.25, 0.75], to: [0.25, 0.75] },
      });
      c.put(who, {
        at: c.at(0.4, 0),
        face: c.face(172),
        do: 'stand',
        feel: 'worried',
        look: moon,
        beats: [{ at: `${end}+0.05`, do: 'stand', feel: 'scared' }],
      });
      return c.film({ ...low, then: [{ at: `${end}+0.22`, in: 0.14, on: who, size: 'close', from: c.face(182), up: 6 }] });
    }
    if (soon) {
      c.hold(0.3, 1.5);
      c.thing('moon', { at: moon, size, turn, asleep: true, wakeAt: T, wake: 'stern', gaze: { from: [0.25, 0.75], to: [0.25, 0.75] } });
      c.put(who, { at: c.at(0.4, 0), face: c.face(172), do: 'stand', feel: 'shocked', look: moon });
      c.sound('ding', T, { gain: -14, pitch: 0.55 });
      c.sound('record-scratch', `${T}+0.05`, { gain: -17 });
      return c.film({ ...low, eyeTo: c.at3(side - 0.4, 1.5, 5), lensTo: 46 });
    }
    // It only watches. Somebody goes home on tiptoe, and the eyes go with them.
    c.hold(0.95, 2);
    c.thing('moon', {
      at: moon,
      size,
      turn,
      feel: 'suspicious',
      wakeAt: `${T}+0.1`,
      wake: 'stern',
      gaze: { from: [-0.85, 0.8], to: [0.55, 0.8], in: 1.4 },
    });
    c.put(who, {
      at: c.at(side - 1.9, -1.6),
      face: c.face(90),
      do: 'creep',
      to: c.at(side - 0.3, -1.6),
      arrive: `${T}+0.15`,
      feel: 'scared',
      look: 'nothing',
      beats: [{ at: `${T}+0.15`, do: 'stiff', feel: 'scared', look: 'camera' }],
    });
    c.sound('drum-roll', 0, { lasts: T, gain: -19, out: 0.05 });
    return c.film({ ...low, then: [{ at: `${T}+0.34`, in: 0.16, eye: c.at3(side - 0.2, 1.5, 6), aim: moon, lens: 21, soft: 0 }] });
  },

  // Everybody. At the same time. Nobody knows why.
  'six-seven'(c) {
    c.hold(0.5, 1.6);
    const star = c.star && !c.isBeast(c.star) ? c.star : 'kevin';
    c.put(star, { at: c.at(0, 0.6), face: c.face(0), do: 'six-seven', feel: 'grin', look: 'camera' });
    c.others
      .filter((id) => id !== star && !c.isBeast(id))
      .slice(0, 2)
      .forEach((id, i) =>
        c.put(id, {
          at: c.at(i ? 2.9 : -2.8, -0.4),
          face: c.face(i ? -14 : 14),
          do: 'six-seven',
          feel: ['happy', 'laugh'][i],
          look: 'camera',
        }),
      );
    c.guests(14, { near: -2.6, young: true, do: 'six-seven', arms: 'six-seven', feel: ['happy', 'laugh', 'grin'], spread: 0, face: 0 });
    c.sound('kids-woah', 0.05, { gain: -9, hit: false });
    [0, 1, 2, 3].forEach((i) => c.sound('bonk-2', 0.16 + i * 0.323, { gain: -17, pitch: i % 2 ? 1.12 : 0.94 }));
    if (c.f1.name === 'classroom') {
      const p = c.out.people.find((q) => q.who === star);
      Object.assign(p, { at: c.at(-0.5, 1.3), face: 172 });
      return c.film({
        eye: c.at3(-1.6, 3.9, -3.9),
        aim: c.at3(-0.2, 1.7, 5),
        eyeTo: c.at3(-1.1, 3.6, -3.2),
        aimTo: c.at3(-0.2, 1.7, 5),
        lens: 58,
        focus: star,
        soft: 0.004,
      });
    }
    return c.film({
      eye: c.at3(-1.2, 2.6, 13.5),
      aim: c.at3(0, 2.6, -1),
      eyeTo: c.at3(-0.5, 2.7, 10.5),
      aimTo: c.at3(0, 2.6, -1),
      lens: 44,
      focus: star,
      soft: 0.006,
    });
  },

  // Nobody runs. The police have just stopped somebody who went too fast.
  slow(c) {
    const T = c.word;
    const [stop, stare] = [`${T}+0.12`, `${T}+0.5`];
    c.hold(0.4, 1.4);
    c.put('greg', {
      at: c.at(0.9, -1),
      face: c.face(-35),
      do: 'write',
      hold: [
        { kind: 'tickets', hand: 'L' },
        { kind: 'pen', hand: 'R' },
      ],
      feel: 'stern',
      look: c.at3(-1, 1.2, 1.8),
      beats: [
        { at: stop, do: 'hands-on-hips', ease: 0.22 },
        { at: stare, do: 'shake-head', top: 'hands-on-hips', ease: 0.2 },
      ],
    });
    c.thing('snail', {
      at: c.at3(-0.75, 0, 1.7),
      turn: c.face(78),
      size: 0.92,
      slide: [0.22, 0, 0.05],
      ticket: c.turn % 2 ? 'TOO FAST\nAGAIN' : 'TOO\nFAST',
      ticketAt: `${T}+0.05`,
    });
    c.thing('ticket', {
      at: c.at3(0.65, 2.35, -0.05),
      size: 0.9,
      fly: { at: `${T}-0.1`, in: 0.15, to: c.at3(-1, 0.95, 2.35), height: 0.25, flip: 1, hidden: true, gone: true },
    });
    // Everybody else crosses the road as slowly as they can.
    const walkers = [...new Set([c.star, ...c.others, 'dave', 'n4', 'mike'])].filter((id) => id && id !== 'greg' && !c.isBeast(id));
    [
      [-2.7, -3.8, 'scared', 'greg'],
      [-1.3, -4.8, 'worried', 'camera'],
      [3, -4.4, 'panic', 'greg'],
    ].forEach(([x, z, feel, look], i) =>
      c.put(walkers[i], { at: c.at(x, z), face: c.face(90), do: 'creep', to: c.at(x + 8, z), feel, look }),
    );
    c.sound('pencil-1', 0.1, { gain: -19, pan: 0.35 });
    c.sound('slime', 0.05, { gain: -20, pan: -0.35, hit: false });
    c.sound('rip-1', `${T}-0.12`, { gain: -13, pan: 0.3 });
    c.sound('slap', `${T}+0.05`, { gain: -14, pan: -0.2 });
    c.sound('squeak-1', `${T}+0.45`, { gain: -20, pan: -0.3 });
    c.out.captionAt = 0.73;
    return c.film({
      eye: c.at3(1.2, 2.9, 11.9),
      aim: c.at3(-0.28, 0.9, 0.2),
      eyeTo: c.at3(0.5, 2.8, 11.2),
      aimTo: c.at3(-0.23, 0.9, 0.2),
      lens: 38,
      ease: 'line',
      focus: 'greg',
      soft: 0.02,
    });
  },

  // The bus leaves, and nobody runs. Everybody waits in the rain, with dignity.
  bus(c) {
    const T = c.last;
    c.hold(0.55, 1.9);
    c.out.mood = 'night';
    c.out.near = [8, 0, 24];
    const wait = ['kevin', 'mom', 'mike'].filter((id) => !c.isBeast(id));
    c.car({ kind: 'bus', tint: '#f2b01e', at: [3.2, 15.4], to: [3.2, -60], speed: 15.5, start: -0.05, beams: true, as: 'bus' });
    [
      [7.2, 22.3, 225, 'slow-no', 'scream', 'camera'],
      [9.5, 22.5, 225, 'folded', 'stern', 'kevin'],
      [7.5, 25.2, 215, 'wave', 'happy', [1, 3, 8]],
    ].forEach(([x, z, face, does, feel, look], i) =>
      c.put(wait[i], {
        at: [x, z],
        face,
        do: does,
        feel,
        look: typeof look === 'string' && look !== 'camera' && !wait.includes(look) ? 'camera' : look,
        ...(i ? {} : { o: { skip: 1.1 } }),
      }),
    );
    c.effect('rain', {});
    c.effect('splash', { at: [6.1, 0.15, 21.4], from: `${T}-0.04`, dir: [0.94, 0.34], speed: 5.2, up: 10.5, wide: 3 });
    c.out.lights = [
      { at: [2.4, 7.4, 17.6], tint: '#fff3ea', power: 60, reach: 26 },
      { at: [9.2, 5.6, 23.4], tint: '#e6efff', power: 26, reach: 14 },
    ];
    c.out.ambience = [
      ['rain-heavy', -12],
      ['rain-soft', -14],
    ];
    c.sound('bus-pass', 0.12, { gain: -15, pan: -0.1 });
    c.sound('splash-1', T, { gain: -5 });
    c.sound('thunder', 0.2, { gain: -18 });
    c.out.captionAt = 0.71;
    return c.film({
      eye: [-8.6, 4.4, 11.9],
      aim: [7.6, 1.95, 22.9],
      eyeTo: [-7.8, 4.2, 12.5],
      aimTo: [7.6, 1.95, 22.9],
      lens: 23.5,
      ease: 'line',
      focus: wait[0],
      soft: 0.02,
      fixed: true,
    });
  },
};
