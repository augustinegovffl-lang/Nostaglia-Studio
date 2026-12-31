// Scenes about shops, secrets and being laughed at: somebody whispers over a counter, buys a soda with what they know about
// their best friend, drives a canoe through a street, or finds out who sold the pictures. They are written like the big moments in
// town-moments.js (see there for what c can do), and they know who works in a shop and what everything costs.
import { MOON } from './town-moon.js';
import { AT_THE_COUNTER, POSTS, wordTime } from './town-reader.js';
import { SHOWS } from './town-show.js';

const RAD = Math.PI / 180;
const TOP = 2.05; // how high every counter is
const round = (v) => Math.round(v * 100) / 100;
const wordAt = (c, n, end) => wordTime(c.words, n, end);
const ahead = (deg) => [Math.sin(deg * RAD), Math.cos(deg * RAD)];
const SUN = 312; // where it stands on a normal day
const ROADS = ['street', 'shops', 'crossing', 'home'];
const ALONG = ['police', 'school', 'hospital', 'mansion']; // these are on the other road

// The counter, seen from whoever pays: along goes towards the seller, across to the side of the camera.
function deskOf(c) {
  const { till, boss } = c.f1.spots;
  const far = Math.hypot(boss.at[0] - till.at[0], boss.at[1] - till.at[1]);
  const [x, z] = [(boss.at[0] - till.at[0]) / far, (boss.at[1] - till.at[1]) / far];
  const at = (along, across = 0) => [round(till.at[0] + x * along - z * across), round(till.at[1] + z * along + x * across)];
  return {
    far,
    at,
    at3: (along, y, across = 0) => {
      const [a, b] = at(along, across);
      return [a, y, b];
    },
    buyer: till.face,
    seller: boss.face,
  };
}
// Somebody at the counter, and whoever sells there.
const buyer = (c, D, who, more = {}) => c.put(who, { at: D.at(0.3), face: D.buyer, do: 'stand', look: c.seller, ...more });
const seller = (c, D, more = {}) => c.put(c.seller, { at: D.at(D.far), face: D.seller, do: 'stand', feel: 'bored', ...more });
// Two heads over the counter, and a hand in front of the mouth so that nobody else hears it. Everybody hears it.
function telling(c, D, who, { feel = 'suspicious', talk, from, how = 'lean-in', then = [], heard = [] } = {}) {
  const near = { at: D.at(0.5), face: D.buyer, look: c.seller, feel };
  if (from === undefined) c.put(who, { ...near, do: how, o: { side: 'L' }, talk, beats: then });
  else c.put(who, { ...near, ...from, talk, beats: [...(from.beats || []), ...then] });
  c.put(c.seller, { at: D.at(D.far - 0.28), face: D.seller, do: 'listen', o: { side: 'R' }, feel: 'bored', look: 'nothing', beats: heard });
}
// The same for somebody whose face we want to see: the hand is on the far side of the mouth, and the ear comes in from the side.
function whispering(c, D, who, { feel, talk, from = {}, heard = [], ear = true }) {
  buyer(c, D, who, { feel, do: 'whisper', o: { side: 'L' }, talk, ...from });
  if (ear) seller(c, D, { at: D.at(D.far + 0.1, -0.7), do: 'listen', o: { side: 'R' }, look: 'nothing', beats: heard });
  else seller(c, D, { look: who });
}
// The two cameras at every counter: both heads from the side, and the customer over the shoulder of whoever sells.
const heads = (D) => ({
  eye: D.at3(3.5, 3.7, 5.3),
  aim: D.at3(1.45, 2.62, 0.1),
  eyeTo: D.at3(3.2, 3.5, 4.8),
  aimTo: D.at3(1.4, 2.66, 0.1),
  lens: 41,
});
const overCounter = (D, who) => ({
  eye: D.at3(4.3, 3.5, 2.8),
  aim: D.at3(0.4, 2.55, 0.12),
  eyeTo: D.at3(4.05, 3.4, 2.62),
  aimTo: D.at3(0.4, 2.6, 0.12),
  lens: 34,
  fixed: true,
  focus: who,
  see: [who],
  soft: 0.012,
});
const secretly = (D, who, near = 0) => ({
  eye: D.at3(4.5 - near, 3.6, 2.9 - near / 2),
  aim: D.at3(1.1, 2.5, -0.1),
  eyeTo: D.at3(4.25 - near, 3.5, 2.75 - near / 2),
  aimTo: D.at3(1.1, 2.55, -0.1),
  lens: 41,
  fixed: true,
  focus: who,
  see: [who],
  soft: 0.012,
});
// How large things are on a counter, so that everybody can see what they are and nobody disappears behind them.
const BIG = { sandwich: 0.95, soda: 0.82, crisps: 0.72, hotdog: 0.72, pizza: 0.8, cabbage: 0.9, balloon: 0.7 };
// People who came to buy something and stay for the show. They stand on the side of the shop that the seller looks at.
const SHOPPERS = [
  [-2.2, 1.9],
  [-2.4, -1.3],
  [-3.9, 0.7],
  [-4.2, 2.6],
  [-5.4, -0.7],
  [-6.2, 1.1],
  [-7.6, -0.5],
  [-7.6, 2.6],
];
const NAMED = ['grandma', 'dad', 'mom', 'mike', 'greg', 'chad', 'mayor'];
// Regulars first, and then neighbours without a name.
function onlookers(c, spots, make, names = NAMED) {
  const free = names.filter((id) => !c.f.who.includes(id) && !c.has(id) && !c.isBeast(id));
  spots.forEach((at, i) => (i < free.length ? c.put(free[i], { at, ...make(i) }) : c.extra(i, { at, ...make(i) })));
}

// Where a car stops for somebody: { from, to, face }. No road, no car.
function curb(c) {
  const [x, z] = c.f1.o;
  if (ALONG.includes(c.f1.name)) return { from: [round(x - 42), -3.4], to: [round(x - 1.6), -3.4], on: [round(x + 44), -3.4], face: 90 };
  if (ROADS.includes(c.f1.name)) return { from: [-3.3, round(z - 42)], to: [-3.3, round(z - 0.6)], on: [-3.3, round(z + 44)], face: 0 };
  return null;
}
// The box that Dave sits on. He has a better chair, but he owns that one too.
const BOX = 1.06;
const SITTING = { do: 'sit', o: { seat: BOX, from: 'seat' } }; // he does not get up for anybody
const HAT = 3.62; // the top of a hat when somebody sits on it
function throne(c) {
  const at = c.at(3.9, 2.2);
  const face = c.face(-32);
  return { at, face, spec: { at, face, ...SITTING }, box: { kind: 'crate', at: [at[0], c.height(at), at[1]], turn: face } };
}
function sitting(c, who, more = {}) {
  const t = throne(c);
  c.thing('crate', { at: t.box.at, turn: t.box.turn });
  c.put(who, { ...t.spec, feel: 'wise', arms: 'hold-up', hold: { kind: 'cup', hand: 'R' }, ...more });
  // a street lamp somewhere above him, because he only comes out when it gets dark
  c.out.lights = [...(c.out.lights || []), { at: around(c, t, 24, 5.4, 6), tint: '#ffd9a6', power: 62, reach: 18 }];
  // and from now on that is where he sits
  c.scene.left = { things: [t.box], cars: [], crowds: [], stays: new Map([[who, { at: t.at, face: t.face, do: 'sit', o: t.spec.o }]]) };
  return t;
}
// A place around his box: how many degrees from where he looks, how far away, how high, and how much to his left.
function around(c, t, deg, far, y, side = 0) {
  const [x, z] = ahead(t.face + deg);
  const [a, b] = ahead(t.face + 90);
  return [round(t.at[0] + x * far + a * side), round(c.height(t.at) + y), round(t.at[1] + z * far + b * side)];
}
// Whoever wants something from him is on the ground in front of the box.
function kneel(t) {
  const [x, z] = ahead(t.face);
  return [round(t.at[0] + x * 2.7 + z * 1.1), round(t.at[1] + z * 2.7 - x * 1.1)];
}
const secretsOf = (c, who) => c.facts.filter((f) => f.aside && f.i < c.f.i && (!who || f.star === who)).map((f) => f.name);

export const SCENES = {
  ...SHOWS,
  ...MOON,
  // The rule itself: somebody pays with it, and the queue behind them is long.
  pay(c) {
    const D = deskOf(c);
    const who = c.star && !c.isBeast(c.star) && c.star !== c.seller ? c.star : 'mom';
    const T = c.find(new RegExp(c.f.coin, 'i'), true) || c.last;
    const pay = c.find(/^pa(y|ys|id)$/i) || 0.8;
    c.hold(0.5, 2.4);
    telling(c, D, who, { talk: [[0, T]], heard: [{ at: T, do: 'gasp', feel: 'shocked', look: 'camera', ease: 0.08 }] });
    onlookers(
      c,
      [D.at(-1.9, 0.1), D.at(-3.8, -0.3), D.at(-5.7, 0.2)],
      (i) => ({
        face: D.buyer,
        do: ['think', 'folded', 'whisper'][i],
        feel: ['worried', 'stern', 'suspicious'][i],
        look: i ? 'nothing' : who,
      }),
      ['dad', 'greg', 'grandma'],
    );
    c.sound('whoosh-1', pay, { gain: -13 });
    c.sound('crowd-gasp', `${T}+0.5`, { gain: -11 });
    c.sound('ding', T, { gain: -15 });
    return c.film({
      eye: D.at3(0.7, 3.4, 5.7),
      aim: D.at3(1.6, 2.8, 0),
      eyeTo: D.at3(0.8, 3.3, 5.2),
      aimTo: D.at3(1.6, 2.8, 0),
      lens: 37,
      fixed: true,
      focus: who,
      soft: 0.02,
      then: [
        { at: pay, in: 0.34, ease: 'glide', eye: D.at3(-1.2, 4.1, 9.2), aim: D.at3(0.9, 3.25, 0), lens: 50 },
        { at: T, in: 0.13, on: c.seller, size: 'close', side: 30, up: 2 },
      ],
    });
  },
  // What somebody wants is in front of them, and it costs one secret. Seen over the shoulder of whoever sells it.
  want(c) {
    const D = deskOf(c);
    const who = c.star;
    const T = c.word;
    c.hold(0.12, 1.4);
    c.thing(c.item, { at: D.at3(1.34, TOP, 0.42), turn: D.buyer + 138, size: BIG[c.item] || 1 });
    c.thing('pricetag', { at: D.at3(1.12, TOP, 1.04), turn: D.buyer - 4, size: 0.44, text: `1 ${c.price}` });
    buyer(c, D, who, { look: D.at3(1.34, TOP + 0.3, 0.42), feel: 'hopeful', beats: [{ at: T, do: 'hungry', feel: 'happy' }] });
    seller(c, D, { look: who });
    onlookers(
      c,
      [D.at(-2.4, -0.9), D.at(-3.4, 1), D.at(-4.8, -0.4)],
      (n) => ({ face: D.buyer, do: ['stand', 'phone', 'think'][n], feel: 'calm' }),
      [],
    );
    c.sound('ding', T, { gain: -13 });
    return c.film({
      eye: D.at3(4.3, 3.6, 3),
      aim: D.at3(0.45, 2.52, 0.16),
      eyeTo: D.at3(4.12, 3.5, 2.87),
      aimTo: D.at3(0.45, 2.55, 0.16),
      lens: 34,
      fixed: true,
      focus: who,
      see: [who],
      soft: 0.012,
    });
  },
  // What it costs, from the one who has heard everything already.
  price(c) {
    const D = deskOf(c);
    const to = c.f.moment.of && c.f.moment.of !== c.seller ? c.f.moment.of : 'kevin';
    const said = c.f.quotes[0];
    const T = c.find(new RegExp(c.f.coin.replace(/s$/, ''), 'i'), true) || c.last;
    c.f.on = c.earlier?.moment?.kind === 'want';
    c.hold(0.2, 1.7);
    seller(c, D, {
      look: to,
      talk: [[wordAt(c, said.from), wordAt(c, said.to, true)]],
      beats: [{ at: wordAt(c, said.from), do: 'offer', feel: 'bored' }],
    });
    buyer(c, D, to, { feel: 'hopeful', beats: [{ at: `${T}+0.1`, feel: 'shocked', look: 'camera', ease: 0.07 }] });
    c.sound('ding', T, { gain: -14 });
    return c.film({
      eye: D.at3(-0.9, 3.3, 1.75),
      aim: D.at3(2.9, 2.62, 0.12),
      eyeTo: D.at3(-0.66, 3.25, 1.63),
      aimTo: D.at3(2.9, 2.68, 0.12),
      lens: 36,
      fixed: true,
      focus: c.seller,
      soft: 0.012,
      then: [{ at: `${T}+0.06`, in: 0.14, ...overCounter(D, to), eyeTo: undefined, aimTo: undefined }],
    });
  },
  // Nothing left to pay with, not even something embarrassing.
  broke(c) {
    const D = deskOf(c);
    const T = c.word;
    c.hold(0.05, 1.2);
    buyer(c, D, c.star, {
      feel: 'hopeful',
      beats: [
        { at: T, do: 'shrug', feel: 'worried', look: 'camera' },
        { at: `${c.last}-0.15`, do: 'think', feel: 'suspicious', look: 'camera' },
      ],
    });
    seller(c, D, { do: 'folded', look: c.star });
    c.sound('crickets', T, { gain: -16, lasts: 'end', out: 0.05 });
    return c.film(overCounter(D, c.star));
  },
  // Somebody leans over the counter and whispers. When they had to come in first, they do that too.
  whisper(c) {
    const D = deskOf(c);
    const who = c.star;
    const T = c.word;
    const comes = c.f.moment.at > 3;
    c.f.on = !comes; // straight from the price to the whisper
    const told = `${c.last}-0.1`;
    c.hold(comes ? 0.55 : 0.05, comes ? 2.4 : 0.9);
    const heard = comes ? [{ at: told, do: 'gasp', feel: 'shocked', look: 'camera', ease: 0.08 }] : [];
    if (comes)
      whispering(c, D, who, {
        feel: 'sweet',
        talk: [[T, c.last]],
        from: {
          at: D.at(-5.4, 0.7),
          do: 'walk',
          o: undefined,
          to: D.at(0.3),
          arrive: `${T}-0.25`,
          beats: [{ at: `${T}-0.12`, do: 'whisper', o: { side: 'L' } }],
        },
        heard,
      });
    else whispering(c, D, who, { feel: 'worried', talk: [[T, 'end']], ear: false }); // the cap would be in front of their face
    if (comes) {
      c.f1.standing
        .slice(0, 3)
        .forEach((q, i) => c.extra(i, { at: q, face: 180 + 30 * i, do: ['stand', 'phone', 'folded'][i], feel: 'calm', look: who }));
      c.sound('ding', 0.05, { gain: -14 });
      c.sound('crowd-gasp', `${told}+0.35`, { gain: -13 });
      c.out.captionAt = 0.74; // the face that matters comes last, high in the picture
      c.out.lamps = [
        { at: D.at3(1.4, 6, 4.4), tint: '#ffe4bf', power: 42, reach: 14 },
        { at: D.at3(3.4, 5.6, -3.6), tint: '#ffd9a6', power: 28, reach: 12 },
      ];
      return c.film({
        eye: D.at3(4.7, 3.7, 1.5),
        eyeTo: D.at3(4.4, 3.5, 1.5),
        aimAt: who,
        aim: [0, -0.34, 0],
        lens: 36,
        fixed: true,
        focus: who,
        soft: 0.015,
        then: [
          { at: `${T}-0.32`, in: 0.3, ease: 'glide', aimAt: null, ...secretly(D, who) },
          { at: told, in: 0.13, on: c.seller, size: 'close', side: 18, up: 3 },
        ],
      });
    }
    return c.film(secretly(D, who));
  },
  // Every secret is safe, until somebody finds the microphone.
  announce(c) {
    const D = deskOf(c);
    const who = c.star;
    const T = c.word;
    const mic = c.find(/^(microphone|mic|megaphone|loudspeaker)/i) || T;
    const all = c.find(/^(told|entire|whole|every)/i) || `${c.last}-0.6`;
    const poor = [c.earlier?.star, 'kevin'].find((id) => id && id !== who && !c.isBeast(id));
    const kind = /megaphone/i.test(c.text) ? 'megaphone' : 'microphone';
    c.hold(0.6, 2.6);
    c.put(who, {
      at: D.at(D.far),
      face: D.seller,
      do: 'stand',
      feel: 'smug',
      hold: { kind, hand: 'R', from: T },
      talk: [[all, c.last]],
      beats: [
        { at: T, do: 'announce', feel: 'yell', ease: 0.1 },
        { at: mic, do: 'announce', feel: 'yell' },
      ],
      look: 'nothing',
    });
    const bought = c.facts
      .slice(0, c.f.i)
      .reverse()
      .find((f) => f.moment?.kind === 'want')?.item;
    c.put(poor, {
      at: D.at(-0.4, 0.2),
      face: D.buyer,
      do: 'stand',
      hold: bought && { kind: bought, hand: 'R' },
      arms: bought && 'hold-up',
      feel: 'calm',
      look: who,
      beats: [{ at: `${all}+0.25`, feel: 'shocked', look: 'camera' }],
    });
    onlookers(
      c,
      SHOPPERS.map((q) => D.at(...q)),
      (i) => ({
        face: poor,
        do: 'stand',
        feel: 'calm',
        look: who,
        beats: [
          { at: `${all}+${(0.05 + 0.05 * (i % 4)).toFixed(2)}`, do: ['point', 'laugh', 'laugh', 'rofl'][i % 4], feel: 'laugh', look: poor },
        ],
      }),
      ['grandma', 'greg', 'mom', 'dad'],
    );
    c.sound('squeak-1', T, { gain: -13 });
    c.sound('lights-on', mic, { gain: -14 });
    c.sound('kids-laugh', `${all}+0.15`, { gain: -9, swell: [-7, 1], lasts: 'end', in: 0.05, out: 0.1 });
    c.sound('crowd-cheer', `${all}+0.2`, { gain: -19, lasts: 'end', in: 0.05, out: 0.1 });
    return c.film({
      eye: D.at3(0.5, 2.5, 2.2),
      aim: D.at3(2.75, 2.95, 0),
      eyeTo: D.at3(0.7, 2.45, 1.95),
      aimTo: D.at3(2.8, 3, 0),
      lens: 46,
      fixed: true,
      focus: who,
      soft: 0.02,
      then: [
        {
          at: all,
          in: 0.16,
          eye: D.at3(4.7, 5, 2.5),
          aim: D.at3(-2.4, 1.95, 0.25),
          eyeTo: D.at3(4.3, 4.8, 2.35),
          aimTo: D.at3(-2, 2.05, 0.25),
          lens: 50,
          focus: poor,
        },
      ],
    });
  },
  // For a soda. For some chips. The goods pile up on the counter, and the camera comes a little closer every time.
  buy(c) {
    const D = deskOf(c);
    const who = c.star;
    const { what } = c.f.moment;
    const had = c.facts.filter((f) => f.i < c.f.i && f.moment?.kind === 'buy' && f.star === who).map((f) => f.moment.what);
    const T = c.beat(0.16, c.f.moment.to + 1);
    const n = had.length;
    const secrets = secretsOf(c);
    const proof = /\b(pictures?|photos?|photographs?)\b/i.test(c.text) && secrets.length > 0;
    const row = proof
      ? [
          [1.72, 0.95],
          [1.24, 1.3],
          [2.12, 1.5],
        ]
      : [
          [1.9, 1.32],
          [2.3, 0.34],
          [2.4, 1.2],
        ];
    const spot = (i) => D.at3(row[i % 3][0], TOP, row[i % 3][1]);
    // Everything on the counter has its label towards the camera, nearly.
    const [x, z] = proof ? [4.3, 1.15] : [4.4, 2.85];
    const turn = (i) => Math.round(D.buyer - Math.atan2(z - row[i % 3][1], x - row[i % 3][0]) / RAD + [-7, 9, -4][i % 3]);
    had.forEach((kind, i) => c.thing(kind, { at: spot(i), turn: turn(i), size: BIG[kind] || 1 }));
    c.thing(what, {
      at: D.at3(D.far - 0.5, 2.7, -0.5),
      turn: turn(n),
      size: BIG[what] || 1,
      fly: { at: `${T}-0.14`, in: 0.18, height: 0.3, to: spot(n), flip: 0, hidden: true },
    });
    c.sound('cash-register', T, { gain: -13 });
    c.sound('thud-2', `${T}+0.02`, { gain: -12, pitch: 1.2 });
    if (proof) {
      // This time there is proof.
      const P = c.find(/^(picture|photo)/i, true);
      c.hold(0.75, 2.6);
      buyer(c, D, who, {
        feel: 'smug',
        hold: { kind: 'photo', hand: 'R', of: secrets.at(-1), crop: [0.04, 0.1, 0.92], from: `${P}-0.2`, size: 0.9 },
        beats: [{ at: `${P}-0.2`, do: 'offer', feel: 'grin', look: 'camera' }],
      });
      seller(c, D, {
        at: D.at(D.far + 0.1, -0.8),
        feel: 'suspicious',
        look: who,
        beats: [{ at: `${P}+0.62`, do: 'laugh', feel: 'laugh', face: D.seller + 46, look: 'camera', ease: 0.08 }],
      });
      c.sound('whoosh-1', `${P}-0.2`, { gain: -13 });
      c.sound('laugh-kid', `${P}+0.5`, { gain: -10, pitch: 0.78, lasts: 'end', out: 0.1 });
      return c.film({
        eye: D.at3(4.3, 3.5, 1.15),
        aim: D.at3(0.6, 2.6, 0.05),
        eyeTo: D.at3(3.9, 3.4, 1),
        aimTo: D.at3(0.6, 2.7, 0.05),
        lens: 38,
        fixed: true,
        focus: who,
        soft: 0.015,
        then: [
          { at: `${P}-0.05`, in: 0.16, eye: D.at3(3.8, 3.15, 0.75), aim: D.at3(0.9, 2.45, 0.12), lens: 36 },
          { at: `${P}+0.55`, in: 0.13, eye: D.at3(1.6, 2.6, 2.6), aim: D.at3(2.95, 2.9, -0.75), lens: 38, focus: c.seller },
        ],
      });
    }
    c.hold(0.05, 1);
    whispering(c, D, who, { feel: 'smug', talk: [[`${T}+0.1`, 'end']] });
    return c.film(secretly(D, who, 0.25 * n));
  },
  // Somebody new comes in through the door, straight at the camera.
  enter(c) {
    const { door } = c.f1.spots;
    const who = c.star;
    const [x, z] = ahead(door.face);
    const T = c.f.moment.to + 1 < c.words.length ? c.beat(0.75, c.f.moment.to + 1) : `${c.last}-0.2`;
    const to = [round(door.at[0] + x * 5), round(door.at[1] + z * 5)];
    c.hold(0.35, 1.5);
    c.put(who, {
      at: [round(door.at[0] - x * 0.6), round(door.at[1] - z * 0.6)],
      face: door.face,
      do: 'strut',
      to,
      speed: 2.6,
      feel: REST[who] || 'happy',
      look: 'camera',
      ...(c.f.act.do && c.f.act.do !== 'walk' && { beats: [{ at: T, do: c.f.act.do, feel: c.f.act.feel, look: 'nothing' }] }),
    });
    c.f1.standing
      .slice(0, 4)
      .forEach((q, i) => c.extra(i, { at: q, face: 60 + 40 * i, do: ['whisper', 'stand', 'think', 'stand'][i], feel: 'calm', look: who }));
    c.sound('ding', 0.04, { gain: -11 });
    if (c.f.moment.kick) {
      c.sound('impact-low', 0.03, { gain: -5 });
      c.sound('metal-smash', 0.05, { gain: -12, lasts: 0.9, out: 0.4 });
      c.effect('chips', {
        from: 0.03,
        at: [door.at[0], 2.6, door.at[1]],
        count: 40,
        spread: 2.4,
        tints: ['#8a5a3a', '#a9724a', '#6b4630'],
      });
    }
    c.sound('door-slam', 0.3, { gain: -20 });
    return c.film({
      ...(c.f.moment.kick && { shake: [[0.03, 0.7]] }),
      on: who,
      size: 'full',
      from: door.face + 24,
      up: 1,
      follow: true,
      move: 'track',
      by: 0.12,
      soft: 0.02,
      or: [{ from: door.face + 40 }, { from: door.face - 20, up: 6 }],
      ...(c.f.act.do && { then: [{ at: T, in: 0.14, on: who, size: 'medium', from: door.face + 12, up: 2 }] }),
    });
  },
  // Out of the door, as far away from the counter as possible.
  out(c) {
    const before =
      c.facts
        .slice(0, c.f.i)
        .reverse()
        .find((f) => f.place?.inside)?.place.name ||
      (c.f.coin && 'shop');
    const door = (before === 'shop' && c.f1.spots.mart) || c.f1.spots.door;
    const who = c.star;
    const [x, z] = ahead(door.face);
    const go = (n, side = 0) => [round(door.at[0] + x * n + z * side), round(door.at[1] + z * n - x * side)];
    const [from, to, eye, aim] = [go(-0.2), go(2.7), go(10.8, 2.4), go(1)];
    c.hold(0.12, 1.1);
    c.put(who, {
      at: from,
      face: door.face,
      do: 'panic',
      to,
      speed: 4.4,
      feel: 'cry',
      look: 'nothing',
      beats: [{ at: c.last, do: 'stand', feel: 'scared', look: 'camera' }],
    });
    c.scene.here = { at: to, face: door.face };
    const up = c.height(to);
    c.effect('dust', { at: [from[0], up + 0.4, from[1]], from: 0.1, count: 12, reach: 2.4, size: 0.7 });
    c.sound('door-slam', 0.02, { gain: -6 });
    c.sound('ding', 0.05, { gain: -16 });
    return c.film({
      eye: [eye[0], round(up + 2.6), eye[1]],
      aim: [aim[0], round(up + 2.6), aim[1]],
      lens: 46,
      focus: who,
      see: [who],
      soft: 0.015,
      then: [{ at: 0.55, in: 0.3, ease: 'glide', on: who, size: 'medium', from: door.face + 10, up: 2, follow: true }],
    });
  },
  // Nobody asked everybody, but everybody knows.
  'laugh-at'(c) {
    const who = c.f.moment.of;
    c.f.on = !!c.scene.here;
    const V = c.scene.here?.at || c.at(0, 0.6);
    const face = c.scene.here?.face ?? c.face(0);
    const T = c.find(/^(laugh|giggl)/i, true) || c.last;
    const up = c.inside ? 0 : c.height(V);
    // Whoever ran out of a door has a house behind them, so the crowd is to the left and the right of it. The sun is on its faces.
    const turn = !c.scene.here ? 0 : Math.cos((face + 75 - SUN) * RAD) > Math.cos((face - 75 - SUN) * RAD) ? 75 : -75;
    const at = (deg, far) => {
      const [x, z] = ahead(face + turn + deg);
      return [round(V[0] + x * far), round(V[1] + z * far)];
    };
    const [fx, fz] = ahead(face);
    const free = ([x, z]) => {
      const ahead1 = (x - V[0]) * fx + (z - V[1]) * fz; // how far in front of the door
      const aside = Math.abs((x - V[0]) * fz - (z - V[1]) * fx);
      return !c.blocked(x, z, 0.3) && (!turn || (ahead1 > -1.9 && aside > Math.max(1.6, ahead1 * 0.8)));
    };
    c.hold(0.7, 2.2);
    c.put(who, {
      at: V,
      face,
      do: 'stand',
      feel: 'worried',
      look: 'nothing',
      beats: [
        { at: 0.12, do: 'stand', face: face + turn, feel: 'worried', look: 'nothing', quick: true },
        { at: `${T}+0.3`, do: 'stiff', feel: 'deadpan', look: 'camera' },
      ],
    });
    const ring = [2.5, 4.3, 6.2, 8.1].flatMap((far, row) =>
      [90, 128, 164, 54, 107, 146, 180].slice(0, row ? 7 : 4).flatMap((deg) =>
        deg === 180
          ? [[deg, far]]
          : [
              [deg, far],
              [-deg, far],
            ],
      ),
    );
    onlookers(
      c,
      ring
        .map(([deg, far]) => at(deg + far * 3, far + 0.25 * Math.sin(deg)))
        .filter(free)
        .slice(0, 24),
      (i) => ({ face: who, do: ['laugh', 'point', 'laugh', 'laugh', 'point', 'laugh', 'laugh', 'rofl'][i % 8], feel: 'laugh', look: who }),
      ['mom', 'greg', 'grandma', 'mayor', 'dad'],
    );
    c.sound('kids-laugh', 0, { gain: -7, swell: [-9, 1], lasts: 'end', in: 0.03, out: 0.1 });
    c.sound('crowd-cheer', 0, { gain: -20, lasts: 'end', in: 0.05, out: 0.1 });
    c.sound('laugh-kid', `${T}+0.35`, { gain: -11 });
    const [eye, near] = [at(8, 9.8), at(4, 8.8)];
    return c.film({
      eye: [eye[0], round(up + 8.4), eye[1]],
      aim: [V[0], round(up + 2.1), V[1]],
      eyeTo: [near[0], round(up + 7.8), near[1]],
      aimTo: [V[0], round(up + 2.2), V[1]],
      lens: 46,
      focus: who,
      see: [who],
      soft: 0.006,
      then: [{ at: `${T}+0.16`, in: 0.14, on: who, size: 'close', from: face + turn + 6, up: 3 }],
    });
  },
  // A question to the whole town. They have all known the answer for years.
  ask(c) {
    const who = c.star;
    const said = c.f.quotes.at(-1);
    const [from, to] = [wordAt(c, said.from), wordAt(c, said.to, true)];
    c.hold(0.35, 1.8);
    c.put(who, {
      at: c.at(0, 0),
      face: c.face(4),
      do: 'stand',
      feel: 'sad',
      look: 'camera',
      talk: [[from, to]],
      beats: [{ at: from, do: 'shrug', feel: 'hopeful' }],
    });
    // Seen from a little above, so that their faces are next to his and nobody's hair grows out of his head.
    const there = [
      [-1.95, -4.2],
      [2.1, -4.5],
      [-3.4, -7.4],
      [3.7, -7.8],
      [-1.35, -9.8],
      [1.6, -10.2],
    ];
    onlookers(
      c,
      there.map(([x, z]) => c.at(x, z)),
      (i) => ({
        face: c.face(0),
        do: ['folded', 'stand', 'stand'][i % 3],
        feel: ['stern', 'calm', 'bored'][i % 3],
        look: who,
        beats: [{ at: `${to}+${(0.05 + 0.04 * i).toFixed(2)}`, feel: 'deadpan', look: c.at3(8, 2.2, 3) }],
      }),
      ['mom', 'greg', 'chad', 'mayor', 'dad', 'grandma'].filter((id) => ![who, c.f.moment.of].includes(id)),
    );
    c.out.lights = [{ at: c.at3(-4.4, 6.4, 6.4), tint: '#ffdcae', power: 110, reach: 26 }];
    return c.film({
      eye: c.at3(0.5, 4.9, 9.6),
      aim: c.at3(0.03, 2.12, -0.4),
      eyeTo: c.at3(0.4, 4.6, 8.4),
      aimTo: c.at3(0.03, 2.2, -0.4),
      lens: 36,
      fixed: true,
      focus: who,
      soft: 0.008,
    });
  },
  // One points at the other, or everybody does.
  'point-at'(c) {
    const { of, by } = c.f.moment;
    if (by === 'crowd') {
      const T = `${c.word}-0.22`; // a finger is faster than the word for it
      const near = c.find(/^(homeless|dave)/i, true) || c.last;
      const t = sitting(c, of, { feel: 'calm', look: 'nothing', beats: [{ at: near, feel: 'wise', look: 'camera' }] });
      const round3 = (deg, far, y, side = 0) => around(c, t, deg, far, y, side);
      c.hold(0.6, 1.9);
      onlookers(
        c,
        [
          [-88, 2.6],
          [88, 2.6],
          [-124, 2.7],
          [124, 2.7],
          [-160, 3.1],
          [160, 3.1],
          [-52, 3.4],
          [52, 3.4],
          [-107, 4.5],
          [107, 4.5],
          [-136, 4.7],
          [136, 4.7],
          [-164, 5.1],
          [164, 5.1],
        ].map(([deg, far]) => {
          const [x, , z] = round3(deg, far, 0);
          return [x, z];
        }),
        (i) => ({
          face: of,
          do: ['stand', 'folded', 'stand', 'think'][i % 4],
          feel: 'calm',
          look: 'camera',
          beats: [
            {
              at: `${c.word}-${(0.22 - 0.05 * (i % 4)).toFixed(2)}`,
              do: 'point',
              o: { side: i % 2 ? 'L' : 'R' },
              feel: ['deadpan', 'shocked', 'stern'][i % 3],
              look: of,
              quick: true,
            },
          ],
        }),
        ['mom', 'chad', 'grandma', 'mayor', 'dad', 'greg', 'mike'],
      );
      c.sound('whoosh-2', T, { gain: -8 });
      c.sound('crowd-gasp', c.word, { gain: -12 });
      return c.film({
        eye: round3(5, 10.6, 9.4),
        aim: round3(0, -0.9, 1.7),
        eyeTo: round3(3, 9.6, 8.6),
        aimTo: round3(0, -0.8, 1.8),
        lens: 44,
        fixed: true,
        focus: of,
        soft: 0,
        then: [{ at: `${near}-0.12`, in: 0.18, on: of, size: 'medium', tall: 5.6, from: t.face + 8, up: 3, soft: 0.01 }],
      });
    }
    // Look, that one there. His secrets are better than mine.
    const T = c.word;
    c.f.on = true;
    const desk = c.inside && c.f1.spots.till && deskOf(c);
    const [me, him] = desk ? [desk.at(0.3), desk.at(-3.1, 1.2)] : [c.at(0, 0), c.at(-3.4, -2)];
    const front = desk ? desk.seller : c.face(0);
    c.hold(0.7, 1.8);
    const last = c.facts[c.f.i - 1];
    const thinks = desk && last?.moment?.kind === 'broke' && last.star === by; // still looking for something to pay with
    c.put(by, {
      at: me,
      face: desk ? desk.buyer : c.face(0),
      ...(thinks
        ? { do: 'think', feel: 'suspicious', look: 'camera' }
        : { do: 'stand', feel: 'confused', look: desk ? c.seller : 'camera' }),
      beats: [{ at: T, do: 'point', face: of, feel: 'grin', look: of }],
    });
    const food = c.facts
      .slice(0, c.f.i)
      .reverse()
      .find((f) => f.moment?.kind === 'want' && f.star === of)?.item;
    c.put(of, {
      at: him,
      face: desk ? desk.buyer : by,
      do: food ? 'eat' : 'stand',
      hold: food && { kind: food, hand: 'R' },
      feel: 'happy',
      look: food ? 'nothing' : by,
      beats: [{ at: `${T}+0.35`, do: 'stand', ...(food && { arms: 'hold-up' }), feel: 'shocked', look: 'camera', ease: 0.07 }],
    });
    if (desk) seller(c, desk, { do: 'folded', feel: 'suspicious', look: by });
    c.sound('whoosh-2', T, { gain: -16 });
    c.sound('record-scratch', `${c.last}+0.12`, { gain: -13 });
    const [x, z] = ahead(front + 180);
    const eye = [me[0] - x * -6.4 - z * 1.7, me[1] - z * -6.4 + x * 1.7];
    return c.film({
      ...(desk
        ? overCounter(desk, by)
        : {
            eye: [round(eye[0]), round(c.floor + 3), round(eye[1])],
            aim: [me[0], round(c.floor + 2.4), me[1]],
            lens: 34,
            focus: by,
            soft: 0.015,
          }),
      then: [{ at: `${T}+0.28`, in: 0.14, on: of, size: 'close', from: (desk ? desk.buyer : c.face(0)) + 10, up: 2 }],
    });
  },
  // The bus has forty people in it and a timetable. All of that can wait.
  'stop-for'(c) {
    const who = c.f.moment.of;
    const driver = c.star && c.star !== who ? c.star : 'driver';
    const z = round((c.scene.here?.at || c.f1.o)[1]);
    const V = [8.2, z];
    const stops = wordAt(c, c.f.moment.to, true);
    const P = c.find(/^(point|laugh|wave|look|star|yell)/i) || `${stops}+0.2`;
    const front = z - 3.1; // its first side window is next to them
    const bus = [3.1, round(front + 8.9)];
    c.hold(0.75, 2.8);
    c.car({
      kind: 'bus',
      tint: '#f2b01e',
      at: [3.1, round(bus[1] + 30)],
      face: 180,
      to: bus,
      start: -0.2,
      arrive: stops,
      beams: true,
      as: 'bus',
    });
    c.put(who, {
      at: V,
      face: 176,
      do: 'stand',
      feel: 'sad',
      look: 'nothing',
      beats: [{ at: `${P}+0.5`, do: 'stiff', feel: 'deadpan', look: 'camera' }],
    });
    c.put(driver, {
      at: [5.45, round(c.floor + 2.3), round(front + 2.85)],
      face: 126,
      do: 'lean-out',
      feel: 'laugh',
      look: 'camera', // the finger says who it is about
      appear: `${P}-0.25`,
    });
    onlookers(
      c,
      [
        [9.6, z + 3.6],
        [8, z + 5.2],
        [10, z + 6.6],
      ],
      (i) => ({ face: who, do: ['laugh', 'point', 'laugh'][i], feel: 'laugh', look: who }),
      ['mom', 'dad', 'grandma'],
    );
    c.sound('bus-pass', 0, { gain: -16, lasts: stops, out: 0.1 });
    c.sound('air-brake', `${stops}-0.25`, { gain: -13 });
    c.sound('squeak-2', `${stops}-0.3`, { gain: -14 });
    c.sound('laugh-kid', P, { gain: -9, swell: [-6, 2], pitch: 0.78 });
    c.sound('kids-laugh', `${P}+0.2`, { gain: -19, lasts: 'end', out: 0.1 });
    c.effect('dust', { at: [5.6, c.floor + 0.3, front + 1], from: `${stops}-0.15`, count: 16, reach: 3, size: 0.8 });
    const y = c.floor;
    c.out.lights = [{ at: [10.7, round(y + 3.6), round(z - 8)], tint: '#fff1d8', power: 46, reach: 16 }];
    return c.film({
      eye: [10.4, round(y + 2.5), round(z - 8.4)],
      aim: [6.9, round(y + 3), z],
      eyeTo: [10.3, round(y + 2.4), round(z - 7.9)],
      aimTo: [6.9, round(y + 3.1), z],
      lens: 47,
      focus: who,
      see: [who],
      soft: 0.01,
      shake: [[stops, 0.3]],
      then: [
        { at: `${P}-0.1`, in: 0.18, eye: [10.2, round(y + 2.4), round(z - 6.4)], aim: [6.7, round(y + 3.45), round(z + 0.2)], lens: 48 },
        { at: `${P}+0.72`, in: 0.13, on: who, size: 'close', from: 172, up: 1 },
      ],
    });
  },
  // Cars go round whoever is in the middle of the road, one on each side. The one in the middle never finds out.
  swerve(c) {
    const { of: who, asleep } = c.f.moment;
    const [x, z] = c.f1.o;
    const spot = (dx, dz) => [round(x + dx), round(z + dz)];
    const passes = [0.72, 1.5];
    const speed = 24;
    c.hold(0.55, 2.3);
    c.put(who, {
      at: spot(0, 0),
      face: 0,
      do: asleep ? 'slump' : 'stand',
      feel: asleep ? 'asleep' : 'deadpan',
      look: asleep ? 'nothing' : 'camera',
    });
    passes.forEach((t, i) => {
      const side = i ? 1 : -1;
      c.car({
        kind: 'hatch',
        tint: i ? '#3aa0ff' : '#f2b01e',
        at: spot(0.3 * side, -46),
        to: [spot(0.3 * side, -15), spot(3.7 * side, -6), spot(3.9 * side, 4), spot(3.9 * side, 60)],
        speed,
        start: round(t - 47 / speed),
        beams: true,
        as: `passing-${i + 1}`,
      });
      c.sound('car-pass', Math.max(0, t - 0.55), { gain: -15, pitch: i ? 1.12 : 0.96 });
      c.sound('car-horn', Math.max(0, t - 0.3), { gain: -19, pitch: i ? 1.2 : 0.9 });
      c.sound('whoosh-low', t - 0.05, { gain: -16 });
    });
    const y = c.floor;
    return c.film({
      eye: [round(x + 0.5), round(y + 1.7), round(z + 13)],
      aim: [round(x), round(y + 3), round(z)],
      eyeTo: [round(x + 0.3), round(y + 1.8), round(z + 11.6)],
      aimTo: [round(x), round(y + 3), round(z)],
      lens: 44,
      focus: who,
      see: [who],
      soft: 0.008,
      shake: passes.map((t) => [t, 0.25]),
      then: [{ at: passes[1] - 0.12, in: 0.16, on: who, size: 'close', from: 12, up: -16 }], // from below: under a cap, a sleeping face is hidden
    });
  },
  // Somebody rich stops in front of something expensive.
  'pull-up'(c) {
    const road = curb(c);
    const who = c.star;
    const what = c.f.moment.what;
    const stops = `${wordAt(c, c.f.moment.to, true)}+0.1`;
    const car = { kind: 'open', tint: '#e23b2f', as: 'their-car' };
    c.hold(0.45, 2.4);
    c.car({ ...car, at: road.from, face: road.face, to: road.to, start: -0.6, arrive: stops, engine: true });
    c.put(who, {
      rides: 'their-car',
      at: road.from,
      face: road.face,
      do: 'drive',
      feel: 'smug',
      look: 'camera',
      beats: [{ at: `${stops}+0.15`, do: 'drive', top: 'flex', feel: 'smug' }],
    });
    const things = [];
    if (what) {
      const q = c.at(2.65, -1.5);
      things.push({
        kind: 'forsale',
        at: [q[0], round(c.height(q)), q[1]],
        turn: c.face(-12),
        text: 'FOR SALE',
        price: c.price ? `5 ${c.price}S` : undefined,
      });
      c.thing('forsale', things[0]);
      const m = c.at(5.7, 0.5);
      c.put('mayor', { at: m, face: c.face(-40), do: 'offer', feel: 'smug', look: who });
    }
    c.scene.left = { things, cars: [{ ...car, at: road.to, face: road.face }], crowds: [], stays: new Map() };
    c.scene.car = { ...car, at: road.to, face: road.face, on: road.on };
    c.sound('engine-start', 0, { gain: -12 });
    c.sound('car-pass', 0, { gain: -12, lasts: stops, out: 0.1 });
    c.sound('squeak-2', `${stops}-0.2`, { gain: -10 });
    c.sound('ding', `${stops}+0.3`, { gain: -14 });
    const B = c.find(/^(buy|bought|mansion|villa|castle|palace|house)/i, true);
    const wide = c.f1.wide;
    return c.film({
      on: who,
      size: 'full',
      from: c.face(28),
      up: 7,
      tall: 6.4,
      follow: true,
      move: 'track',
      by: 0.06,
      soft: 0.012,
      then: what
        ? [
            {
              at: B || `${stops}+0.4`,
              in: 0.3,
              ease: 'glide',
              eye: [wide.eye[0] - 3.7, ...wide.eye.slice(1)],
              aim: [wide.aim[0] + 0.2, ...wide.aim.slice(1)],
              lens: wide.lens,
              soft: 0,
            },
          ]
        : undefined,
    });
  },
  // Behind a hand, to whoever decides about it. The price is right.
  confess(c) {
    const who = c.star;
    const to = c.f.moment.of && c.f.moment.of !== who ? c.f.moment.of : 'mayor';
    const said = c.f.quotes[0];
    const [from, end] = [wordAt(c, said.from), wordAt(c, said.to, true)];
    const desk = counter(c) && deskOf(c);
    c.hold(0.3, 1.9);
    if (desk) {
      telling(c, desk, who, {
        feel: 'worried',
        talk: [[from, end]],
        heard: [{ at: `${end}-0.15`, do: 'gasp', feel: 'shocked', look: 'camera', ease: 0.08 }],
      });
      return c.film({
        ...heads(desk),
        fixed: true,
        focus: who,
        soft: 0.02,
        then: [{ at: `${end}-0.15`, in: 0.13, on: c.seller, size: 'close', side: 18, up: 3 }],
      });
    }
    const [a, b] = [c.at(1.25, 0.9), c.at(3.15, 0.8)];
    c.put(who, {
      at: a,
      face: to,
      do: 'stand',
      feel: 'smug',
      look: 'nothing',
      talk: [[from, end]],
      beats: [{ at: `${from}-0.2`, do: 'whisper', o: { side: 'L', open: true }, feel: 'worried' }],
    });
    c.put(to, {
      at: b,
      face: who,
      do: 'folded',
      feel: 'smug',
      look: who,
      beats: [
        { at: `${from}-0.1`, do: 'listen', o: { side: 'R' }, feel: 'suspicious' },
        { at: `${end}-0.12`, do: 'laugh', feel: 'laugh', look: 'camera', face: c.face(8) },
      ],
    });
    if (c.scene.left) for (const key of ['things', 'cars']) c.out[key].push(...c.scene.left[key]);
    c.sound('kids-woah', `${end}-0.05`, { gain: -16 });
    return c.film({
      eye: c.at3(3.0, 4.2, 9.8),
      aim: c.at3(2.2, 2.55, 0.8),
      eyeTo: c.at3(2.9, 4.1, 9.2),
      aimTo: c.at3(2.2, 2.6, 0.8),
      lens: 37,
      fixed: true,
      focus: who,
      soft: 0.01,
      then: [{ at: `${end}-0.14`, in: 0.13, on: to, size: 'close', from: c.face(14), up: 2 }],
    });
  },
  // Nobody at the wheel. It knows the way.
  'self-drive'(c) {
    const road = curb(c);
    const was = c.scene.car || { kind: 'open', tint: '#e23b2f', as: 'their-car', at: road.to, face: road.face, on: road.on };
    const { on, ...car } = was;
    const who = c.f.moment.of;
    const T = c.word;
    const [x, z] = ahead(car.face);
    const side = c.at(1.25, 0.9);
    c.f.on = c.earlier?.moment?.kind === 'confess';
    c.hold(0.7, 2.2);
    c.car({ ...car, to: on, start: T, speed: 7, engine: true });
    c.put(who, {
      at: side,
      face: c.face(20),
      do: 'stand',
      feel: 'smug',
      look: 'their-car',
      beats: [
        { at: T, do: 'flinch', feel: 'shocked', ease: 0.06 },
        { at: `${T}+0.5`, do: 'slow-no', feel: 'scream' },
      ],
    });
    if (c.scene.left) for (const o of c.scene.left.things) c.out.things.push(o);
    c.put('mayor', {
      at: c.at(3.15, 0.8),
      face: c.face(-12),
      do: 'stand',
      feel: 'smug',
      look: who,
      beats: [{ at: `${T}+0.5`, do: 'laugh', feel: 'laugh' }],
    });
    c.scene.left = null;
    c.sound('engine-start', `${T}-0.3`, { gain: -14 });
    c.sound('car-pass', `${T}+0.1`, { gain: -14 });
    c.sound('car-horn', `${c.last}+0.3`, { gain: -16, far: 0.4 });
    const eye = [car.at[0] + x * 11.5 + z * 4.2, car.at[1] + z * 11.5 + x * 4.2];
    return c.film({
      eye: [round(eye[0]), 3.3, round(eye[1])],
      aim: [round(car.at[0] + x * 0.4), 1.9, round(car.at[1] + z * 0.4 - x * 1.6)],
      lens: 42,
      focus: who,
      soft: 0.008,
      then: [{ at: `${c.last}-0.42`, in: 0.16, on: who, size: 'medium', from: c.face(16), up: 3 }],
    });
  },
  // Everything they had, for this. The tag tells the rest.
  trade(c) {
    const who = c.star;
    const { what, state } = c.f.moment;
    const T = c.find(/^(used|stolen|rented|broken|fake|cursed|haunted|free|tiny|giant|wet)$/i) || `${c.last}-0.4`;
    const big = what === 'canoe';
    c.hold(0.6, 2.2);
    // Something that long stands next to him like a trophy, and somebody behind it has seen the bill.
    if (big) c.thing('canoe', { at: c.at3(1.3, 0.02, 1.1), turn: c.face(-8), size: 0.7, stand: true, tag: state || 'NEW' });
    else c.thing(what, { at: c.at3(1.4, 0, 1.8), turn: c.face(-16), size: 2.6 });
    c.put(who, {
      at: c.at(-1.2, 1.3),
      face: c.face(22),
      do: 'offer',
      feel: 'proud',
      look: 'camera',
      beats: [{ at: T, do: 'hands-on-hips', feel: 'proud' }],
    });
    const others = ['mom', 'kevin', 'grandma'].filter((id) => id !== who);
    c.put(others[0], {
      at: c.at(0.02, -2.2),
      face: c.face(-10),
      do: 'folded',
      feel: 'stern',
      look: who,
      beats: [{ at: T, feel: 'stern', look: 'camera' }],
    });
    c.put(others[1], { at: c.at(3.1, -1.6), face: c.face(-24), do: 'stand', feel: 'deadpan', look: 'camera' });
    c.out.lights = [{ at: c.at3(-3.4, 6.4, 9), tint: '#ffdcae', power: 150, reach: 30 }];
    c.sound('cash-register', 0.1, { gain: -14 });
    c.sound('thud-1', T, { gain: -8 });
    c.sound('rattle-1', `${T}+0.06`, { gain: -14 });
    // First only how proud he is. What he got for it is a surprise.
    const bargain = { eye: c.at3(0.2, 3.3, 10.6), aim: c.at3(0.34, 2.85, 1), lens: 33, focus: c.at3(1.3, 3, 1.4) };
    const swap = big && c.find(/^for$/i);
    if (swap)
      return c.film({
        eye: c.at3(-0.8, 3.2, 8.5),
        aim: c.at3(-0.82, 2.62, 1),
        eyeTo: c.at3(-0.8, 3.15, 7.9),
        aimTo: c.at3(-0.84, 2.66, 1),
        lens: 34,
        focus: who,
        soft: 0.012,
        then: [{ at: `${swap}.end`, in: 0.2, ...bargain }],
      });
    return c.film({
      eye: c.at3(-0.5, 3.1, 13.2),
      aim: c.at3(0.02, 2.55, 0.8),
      eyeTo: c.at3(-0.4, 3, 12.5),
      aimTo: c.at3(0.02, 2.55, 0.8),
      lens: 37,
      focus: who,
      soft: 0.008,
      then: big ? [{ at: T, in: 0.18, ...bargain }] : undefined,
    });
  },
  // From close by it is a lovely day on the lake.
  dry(c) {
    const who = c.f.moment.of;
    const T = c.last;
    const B = canoeAt(c);
    const far = c.find(/^(even|a|any|lake|sea|river|ocean|pool|beach|water)$/i) || `${T}-0.4`;
    c.hold(0.75, 2.4);
    paddling(c, who, B);
    const [x, z] = ahead(B.face);
    const behind = (n) => [round(B.at[0] - x * n), round(B.at[1] - z * n)];
    c.car({ kind: 'hatch', tint: '#3aa0ff', at: behind(8.6), face: B.face, as: 'first-in-line' });
    c.car({ kind: 'hatch', tint: '#f2b01e', at: behind(15.4), face: B.face, as: 'second-in-line' });
    const lane = [round(B.at[0] + z * 2.5 + x * 1.2), round(B.at[1] - x * 2.5 + z * 1.2)];
    c.animal({
      kind: 'snail',
      as: 'racer',
      at: lane,
      face: B.face,
      do: 'walk',
      to: [round(lane[0] + x * 4), round(lane[1] + z * 4)],
      speed: 0.9,
      appear: far,
    });
    c.f1.standing
      .slice(0, 5)
      .forEach((q, i) =>
        c.extra(i, {
          at: q,
          face: 90 - (q[0] > 0 ? 180 : 0),
          do: ['stand', 'phone', 'point', 'folded', 'stand'][i],
          feel: ['deadpan', 'confused'][i % 2],
          look: who,
        }),
      );
    c.sound('splash-2', 0.05, { gain: -11 });
    c.sound('birds', 0, { gain: -18, lasts: far });
    c.sound('record-scratch', far, { gain: -13 });
    c.sound('car-horn', `${T}+0.32`, { gain: -10 });
    c.sound('car-horn', `${T}+0.8`, { gain: -12, pitch: 0.84 });
    const eye = [B.at[0] + x * 12.4 + z * 4.6, B.at[1] + z * 12.4 - x * 4.6];
    return c.film({
      on: who,
      size: 'medium',
      from: B.face + 26,
      up: -4,
      soft: 0.03,
      then: [
        {
          at: far,
          in: 0.2,
          eye: [round(eye[0]), round(c.floor + 7.4), round(eye[1])],
          aim: [round(B.at[0] - x * 2.4), round(c.floor + 1), round(B.at[1] - z * 2.4)],
          lens: 50,
          soft: 0.004,
        },
      ],
    });
  },
  // Every window in the street has an opinion about it.
  shriek(c) {
    const who = c.star;
    const T = c.word;
    const boat = c.facts
      .slice(0, c.f.i)
      .reverse()
      .find((f) => f.moment?.kind === 'dry' || f.moment?.what === 'canoe');
    const B = canoeAt(c);
    c.hold(0.25, 1.6);
    if (boat && boat.star !== who) paddling(c, boat.star, B, { do: 'stand', feel: 'scared' });
    const at = boat ? c.at(4.3, 1.8) : c.at(0, 0.6);
    c.put(who, {
      at,
      face: boat ? c.face(-24) : c.face(0),
      do: 'hands-on-hips',
      feel: 'furious',
      look: 'camera',
      beats: [{ at: `${T}-0.05`, do: 'scream', feel: 'scream', ease: 0.05 }],
    });
    c.f.on = !!boat;
    for (const [x, y, z, n] of [
      [-7, 5, -3, 0],
      [8.6, 5.4, -5, 0.07],
      [-6, 3.6, 3, 0.15],
      [9.4, 3.4, 2, 0.22],
    ]) {
      c.effect('chips', {
        at: c.at3(x, y, z),
        from: `${T}+${(0.12 + n).toFixed(2)}`,
        count: 34,
        tint: '#cfeaf5',
        size: 0.2,
        speed: 7,
        up: 5,
        floor: 0.02,
      });
      c.sound(`glass-${1 + (Math.round(n * 100) % 3)}`, `${T}+${(0.12 + n).toFixed(2)}`, { gain: -9, pan: x / 12 });
    }
    c.sound('scream-1', T, { gain: -10 });
    c.sound('car-alarm', `${T}+0.4`, { gain: -17, lasts: 'end', far: 0.3, in: 0.02, out: 0.04 });
    c.sound('pigeon', `${T}+0.2`, { gain: -20 });
    return c.film({
      on: who,
      size: 'medium',
      from: c.face(boat ? -14 : 8),
      up: -4,
      soft: 0.02,
      shake: [
        [T, 0.7],
        [`${T}+0.3`, 0.5],
        [`${T}+0.6`, 0.35],
      ],
      then: [{ at: T, in: 0.12, on: who, size: 'close', from: c.face(boat ? -18 : 4), up: -2 }],
    });
  },
  // It had the right to remain silent, and it does.
  jail(c) {
    const { what, who, term } = c.f.moment;
    const greg = !who && c.star && !c.isBeast(c.star) ? c.star : 'greg';
    const lost = c.facts
      .slice(0, c.f.i)
      .reverse()
      .find((f) => f.item === what && f.star !== greg && !c.isBeast(f.star));
    const poor = who ? who !== 'baby' && who : lost?.star || 'dad';
    const T = c.word;
    const cell = c.f1.spots.cell.at;
    c.hold(0.75, 2.2);
    if (what === 'canoe')
      c.thing('canoe', { at: [cell[0] - 0.24, 0.05, cell[1] + 0.2], turn: 6, size: 0.62, stand: true, tag: lost?.moment?.state || 'USED' });
    else if (who === 'baby') c.thing('baby', { at: [cell[0] + 0.5, 0, cell[1] + 0.9], turn: -12, size: 1.35 });
    else if (what) c.thing(what, { at: [cell[0], 0, cell[1]], size: 2.6 });
    c.put(greg, {
      at: [0.1, 0.4],
      face: 12,
      do: 'write',
      hold: [
        { kind: 'tickets', hand: 'L' },
        { kind: 'pen', hand: 'R' },
      ],
      feel: 'stern',
      look: 'camera',
    });
    c.out.stamps = [{ text: term?.toUpperCase() || 'GUILTY', at: `${c.last}+0.2`, y: 0.34 }];
    c.out.captionAt = 0.66;
    c.out.lamps = [
      { at: [1.7, 4.9, 4.4], tint: '#ffe6c4', power: 46, reach: 13 },
      { at: [3.4, 5.4, 1.8], tint: '#fff1da', power: 15, reach: 12 },
    ];
    if (poor && poor !== greg)
      c.put(poor, { at: [cell[0] + (what ? 1.18 : 0.45), -0.5], face: 312, do: 'wail', feel: 'cry', look: 'nothing' });
    c.sound('metal-smash', T, { gain: -18 });
    c.sound('rattle-1', `${T}+0.1`, { gain: -11 });
    c.sound('thud-2', `${c.last}+0.2`, { gain: -5 });
    c.sound('metal-smash', `${c.last}+0.22`, { gain: -12, pitch: 0.9 });
    c.sound('siren', 0, { gain: -24, lasts: 'end', far: 0.6 });
    // First only how serious this is, then who sits in there.
    return c.film({
      eye: [0.3, 3.2, 7.4],
      aim: [0.2, 2.8, 0.4],
      eyeTo: [0.3, 3.1, 6.6],
      aimTo: [0.2, 2.86, 0.4],
      lens: 34,
      fixed: true,
      focus: greg,
      soft: 0.012,
      then: [
        {
          at: `${c.last.replace(/\.end$/, '')}-0.12`,
          in: 0.18,
          eye: [4.55, 3.4, 6.6],
          aim: [5.26, 3.15, -3.2],
          lens: 42,
          focus: [4.55, 3, -3.2],
          soft: 0.006,
        },
      ],
    });
  },
  // What Grandma said to the bank, we will never know.
  swoon(c) {
    const D = deskOf(c);
    const other = [c.earlier?.star, 'grandma'].find((id) => id && id !== c.star && !c.isBeast(id));
    const T = c.word;
    c.f.on = true;
    c.hold(0.1, 1.3);
    buyer(c, D, other, { feel: 'sweet', look: c.star });
    c.put(c.star, { at: D.at(D.far), face: D.seller, do: 'faint', o: { skip: 0.2 }, feel: 'dizzy', look: 'nothing' });
    c.sound('sigh', 0.05, { gain: -18 });
    c.sound('thud-1', `${T}+0.25`, { gain: -4 });
    c.sound('coins', `${T}+0.35`, { gain: -11 });
    return c.film({
      eye: D.at3(-3.3, 3.6, 4.4),
      aim: D.at3(1.6, 2.7, -0.2),
      eyeTo: D.at3(-3.1, 3.6, 4.1),
      aimTo: D.at3(1.6, 2.6, -0.2),
      lens: 42,
      fixed: true,
      focus: c.star,
      soft: 0.012,
    });
  },
  // And with that it is theirs. The new sign was ready.
  gets(c) {
    const { of: who, what } = c.f.moment;
    const T = c.find(new RegExp(`^${what.split(' ')[0]}`, 'i'), true) || c.last;
    const name = `${who.toUpperCase()}'S\n${what.toUpperCase()}`;
    c.f.on = c.earlier?.moment?.kind === 'swoon';
    const desk = c.inside && c.f1.spots.till && deskOf(c);
    c.hold(0.8, 2.2);
    c.out.captionAt = 0.47; // not over the new sign
    const at = desk ? desk.at(0.3) : c.at(0, 0);
    c.put(who, {
      at,
      face: desk ? desk.seller + 14 : c.face(0),
      do: 'stand',
      feel: 'sweet',
      look: 'camera',
      beats: [{ at: T, do: 'rain-money', feel: 'smug', look: 'camera' }],
      hold: { kind: 'cash', hand: 'L' },
    });
    if (desk)
      c.thing('banner', {
        at: desk.at3(1.3, 7.1, 0),
        turn: desk.seller,
        text: name,
        wide: 6,
        high: 1.9,
        back: '#c23b6d',
        ink: '#ffe08a',
        dropAt: T,
      });
    else
      c.thing('banner', {
        at: c.at3(0, 0, -3),
        turn: c.face(0),
        text: name,
        wide: 6,
        high: 2,
        back: '#c23b6d',
        ink: '#ffe08a',
        posts: true,
        dropAt: T,
      });
    const over = desk ? desk.at3(0.2, 6.6, 0) : c.at3(0, 8, 0);
    c.effect('confetti', { from: T, at: over, count: 170, spread: 9, tints: ['#8fd09a', '#6fb87c', '#cfe8c9'] });
    c.sound('drum-roll', 0, { gain: -20, lasts: T, out: 0.05 });
    c.sound('cash-register', T, { gain: -6 });
    c.sound('crowd-cheer', `${T}+0.05`, { gain: -13, lasts: 'end', in: 0.04, out: 0.1 });
    c.sound('whoosh-low', T, { gain: -9 });
    const see = desk ? (along, y, across) => desk.at3(along, y, across) : (along, y, across) => c.at3(across, y, -along);
    return c.film({
      eye: see(-6.2, 3.4, 2.6),
      aim: see(1.2, 3.1, 0),
      eyeTo: see(-7.6, 3.2, 2.2),
      aimTo: see(1.2, 4.1, 0),
      lens: 50,
      fixed: !!desk,
      focus: who,
      soft: 0.008,
    });
  },
  // Dave on his box, and somebody who tells him everything.
  knows(c) {
    const who = c.star;
    c.f.on = c.earlier?.moment?.by === 'crowd';
    const t = sitting(c, who, {
      feel: 'wise',
      look: 'nothing',
      beats: [{ at: c.last, ...SITTING, top: 'nod', arms: 'hold-up', feel: 'wise', look: 'camera' }],
    });
    const [x, z] = ahead(t.face);
    const h = c.height(t.at);
    c.hold(0.7, 1.9);
    c.animal({
      kind: 'pigeon',
      as: 'spy',
      at: [round(t.at[0] - x * 0.1), round(h + HAT), round(t.at[1] - z * 0.1)],
      face: t.face + 24,
      do: 'peck',
      size: 0.95,
    });
    c.sound('pigeon', 0.02, { gain: -17 });
    c.sound('pigeon', `${c.last}+0.55`, { gain: -9, pitch: 1.1 });
    return c.film({
      on: who,
      size: 'medium',
      tall: 5.2,
      from: t.face - 16,
      up: 1,
      move: 'push',
      by: 0.16,
      soft: 0.02,
      or: [{ from: t.face + 14 }, { from: t.face, up: 6 }],
    });
  },
  // The same face with the same coffee, in front of everything there is.
  owns(c) {
    const { of: who, what } = c.f.moment;
    const T = c.find(new RegExp(`^${what.split(' ')[0]}`, 'i'), true) || c.last;
    const name = who.toUpperCase();
    c.hold(what === 'moon' ? 0.6 : 0.06, what === 'moon' ? 1.7 : 1);
    c.put(who, {
      at: c.at(-1.1, 1.4),
      face: c.face(6),
      do: 'stand',
      arms: 'hold-up',
      hold: { kind: 'cup', hand: 'R' },
      feel: 'wise',
      look: 'camera',
    });
    c.sound('whoosh-low', T, { gain: -14 });
    c.sound('thud-1', `${T}+0.05`, { gain: -11 });
    if (what === 'moon') {
      // He moved in this morning. The moon was not asked.
      const [size, up] = [3.7, 46];
      const [x, z] = c.at(0, 0);
      const at = (dx, y, dz) => [round(x + dx), round(up + y), round(z + dz)];
      const face = 12;
      c.out.mood = 'night';
      c.out.sky = { disc: 0 };
      c.out.lights = [{ at: at(1.5, size + 1.2, 5), tint: '#ffefc2', power: 60, reach: 16 }];
      c.out.people.pop();
      const top = (deg, y = 0) => at(Math.sin(deg * RAD) * size, Math.cos(deg * RAD) * size - 0.06 + y, 0);
      c.out.captionAt = 0.53; // on its forehead, where it can read it too
      c.thing('moon', {
        at: at(0, 0, 0),
        size,
        bob: 0,
        flag: `${name}'S`,
        pole: [0.36, 0.9, -0.1, 0.6],
        feel: 'bored',
        wakeAt: T,
        wake: 'stern',
        gaze: { from: [0, 0.1], to: [-0.2, 0.7], at: `${T}-0.1`, in: 0.3 },
      });
      c.thing('crate', { at: top(-13), turn: face });
      c.put(who, {
        at: top(-13),
        face,
        do: 'sit',
        o: { seat: BOX, from: 'seat' },
        arms: 'hold-up',
        hold: { kind: 'cup', hand: 'R' },
        feel: 'wise',
        look: 'camera',
      });
      c.animal({ kind: 'pigeon', as: 'spy', at: top(-13, HAT), face: face + 30, do: 'peck', size: 0.95 });
      c.sound('pigeon', `${T}+0.55`, { gain: -11 });
      return c.film({
        eye: at(0.4, 3.4, 19.5),
        aim: at(0.1, 2.2, 0),
        eyeTo: at(0.2, 3.6, 18.2),
        aimTo: at(0.1, 2.4, 0),
        lens: 45,
        fixed: true,
        focus: who,
        soft: 0,
      });
    }
    c.thing('banner', {
      at: c.at3(0.8, c.inside ? 6.6 : 8.6, c.inside ? -3 : -4.6),
      turn: c.face(0),
      text: `${name}'S`,
      wide: 5.4,
      high: 1.9,
      back: '#5f7f52',
      ink: '#fff3c4',
      dropAt: `${T}-0.1`,
    });
    c.out.lights = [{ at: c.at3(-5, 7, 6.4), tint: '#ffdcae', power: 120, reach: 26 }];
    return c.film({
      eye: c.at3(-1.5, 2.5, 10.2),
      aim: c.at3(-0.1, 4, -2),
      eyeTo: c.at3(-1.4, 2.5, 9.6),
      aimTo: c.at3(-0.1, 4.05, -2),
      lens: 52,
      fixed: c.inside,
      focus: who,
      soft: 0.004,
    });
  },
  // On both knees, in front of the only one who can help.
  beg(c) {
    const who = c.star;
    const of = c.f.moment.of && c.f.moment.of !== who ? c.f.moment.of : 'dave';
    const said = c.f.quotes[0];
    const [from, to] = [wordAt(c, said.from), wordAt(c, said.to, true)];
    const t = sitting(c, of, { look: who, feel: 'calm' });
    const at = kneel(t);
    c.hold(0.45, 2.2);
    c.put(who, { at, face: of, do: 'beg', feel: 'sad', look: of, talk: [[from, to]], beats: [{ at: from, feel: 'cry' }] });
    c.scene.left.stays.set(who, { at, face: of, do: 'beg' });
    c.sound('thud-2', 0.06, { gain: -10 });
    c.sound('crickets', 0, { gain: -20, lasts: 'end' });
    return c.film({
      on: [of, who],
      size: 'full',
      tall: 6.4,
      from: t.face + 58,
      up: 5,
      move: 'push',
      by: 0.08,
      soft: 0.012,
      or: [{ from: t.face - 58 }, { from: t.face + 74, up: 9 }],
      then: [{ at: from, in: 0.16, on: who, size: 'medium', from: t.face + 192, up: 20 }],
    });
  },
  // He has waited for that question all evening.
  answer(c) {
    const who = c.star;
    const { of } = c.f.moment;
    const t = sitting(c, who, { feel: 'wise', look: of, beats: [{ at: c.word, feel: 'sweet', look: 'camera', ease: 0.16 }] });
    c.f.on = true;
    c.hold(0.3, 1.3);
    c.put(of, { at: kneel(t), face: who, do: 'beg', feel: 'hopeful', look: who });
    c.sound('ding', c.word, { gain: -12, pitch: 1.3 });
    return c.film({ on: who, size: 'close', from: t.face - 20, up: 0, move: 'push', by: 0.08, soft: 0.02 });
  },
  // It was him all along. The last picture of the evening is of whoever just found out.
  reveal(c) {
    const who = c.star;
    c.f.on = true;
    const of = c.f.moment.of && c.f.moment.of !== who ? c.f.moment.of : 'kevin';
    const said = c.f.quotes[0];
    const [from, to] = [wordAt(c, said.from), wordAt(c, said.to, true)];
    const shows = c.find(/^(sold|did|took|told|wrote|gave|made)/i) || c.word;
    const names = [...new Set(secretsOf(c))].slice(-5);
    const click = `${to}+0.5`;
    const t = sitting(c, who, {
      feel: 'sweet',
      look: of,
      talk: [[from, to]],
      hold: [
        { kind: 'cup', hand: 'R', until: `${shows}-0.1` },
        ...(names.length ? [{ kind: 'photos', hand: 'R', of: names, from: `${shows}-0.1`, size: 0.8 }] : []),
        { kind: 'photocamera', hand: 'L', from: `${to}+0.1` },
      ],
      beats: [{ at: `${shows}-0.1`, ...SITTING, arms: 'hold-low', feel: 'sweet', look: 'camera' }],
    });
    const at = kneel(t);
    const away = t.face + 180 + 38; // past his box, so that nothing is in front of the last face of the evening
    const see = (deg, far, y, side = 0) => around(c, t, deg, far, y, side);
    c.put(of, {
      at,
      face: who,
      do: 'beg',
      feel: 'hopeful',
      look: who,
      beats: [
        { at: `${shows}+0.1`, do: 'stand', feel: 'confused' },
        { at: `${to}-0.2`, do: 'stand', face: away - 6, feel: 'shocked', look: 'camera' },
      ],
    });
    c.hold(1.9, 3);
    c.out.quiet = true; // every word of the last joke counts
    c.sound('whoosh-1', `${shows}-0.1`, { gain: -23 });
    c.sound('record-scratch', to, { gain: -13 });
    c.sound('switch', click, { gain: -2, pitch: 1.3 });
    c.sound('thud-2', `${click}+0.62`, { gain: -3 });
    c.sound('cash-register', `${click}+0.66`, { gain: -8 });
    // the flash of his camera
    const [fx, fz] = ahead(away - 12);
    c.out.lights.push({
      at: [round(at[0] + fx * 3.6), round(c.height(at) + 3.6), round(at[1] + fz * 3.6)],
      tint: '#fff6e6',
      power: 46,
      reach: 14,
      from: `${click}-0.03`,
    });
    c.out.still = { at: click, note: `${of.toUpperCase()}, JUST NOW` };
    c.out.stamps = [{ text: 'SOLD', at: `${click}+0.62`, y: 0.5 }];
    return c.film({
      on: who,
      size: 'close',
      from: t.face - 22,
      up: -3,
      move: 'push',
      by: 0.08,
      soft: 0.02,
      then: [
        { at: `${shows}-0.12`, in: 0.16, eye: see(-14, 6.6, 3.8), aim: see(0, 0.3, 2.2), lens: 41, fixed: true },
        { at: `${to}-0.12`, in: 0.14, on: of, size: 'close', from: away, up: 1 },
      ],
    });
  },
  // Big enough for the dark, not big enough to sleep in it alone.
  sleep(c) {
    const who = c.star;
    const { what, size = what === 'nightlight' ? 0.86 : 1.2 } = c.f.moment;
    const T = c.find(/^(night|light|lamp|duck|with)/i) || c.word;
    const [x, y, z] = c.bed;
    const cap = who !== 'kevin' && !c.f.aside; // it needs room between the head and the end of the bed
    const down = cap ? 0.8 : 0;
    const lies = { at: [x - 0.42, y, round(z + down)], face: 0, do: 'lie-back' };
    c.out.mood = 'night';
    c.put(who, {
      ...lies,
      look: 'nothing',
      ...(c.f.moment.now ? { feel: 'asleep', snores: -1 } : { feel: 'sleepy', beats: [{ at: `${T}+0.35`, feel: 'happy' }] }),
    });
    if (what) c.thing(what, { at: [x + 0.72, 1.5, z - 1.35], turn: 6, size, ...(what === 'nightlight' && { power: 2.6 }) });
    c.thing('blanket', { at: [x, 1.66, z + 1.35 + down] });
    const head = z - 1.6 + down;
    if (!c.f.aside) {
      // The story goes on right here, so whoever is in the bed stays in it. Nobody wears a top hat to bed.
      const view = { who, eye: [x + 0.6, 6, head + 2.9], aim: [x - 0.12, 1.9, head + 0.1], lens: 38, fixed: true, focus: who, soft: 0.012 };
      c.scene.left = { things: [...c.out.things], cars: [], crowds: [], stays: new Map([[who, lies]]), view };
      if (cap) c.scene.worn = new Map([...(c.scene.worn || []), [who, { kind: 'hat', at: [0, 1.02, 0], look: { hat: 'nightcap' } }]]);
    }
    if (what) c.sound('switch', T, { gain: -9 });
    c.sound('sigh', `${c.last}+0.2`, { gain: -14 });
    if (cap) {
      const { who: lying, ...view } = c.scene.left.view;
      const aim = [x - 0.32, 2, head + 0.1];
      return c.film({ ...view, eye: [x + 0.6, 7.2, z + 4.2], eyeTo: [x + 0.4, 6.7, z + 3.4], aim, aimTo: aim, lens: 45 });
    }
    return c.film({
      eye: [x + 0.9, 5.7, z + 3.9],
      aim: [x + 0.06, 1.8, z - 0.9],
      eyeTo: [x + 0.7, 5.3, z + 3.2],
      aimTo: [x + 0.06, 1.8, z - 0.95],
      lens: 40,
      fixed: true,
      focus: who,
      soft: 0.012,
    });
  },
  // Practice makes perfect. Until somebody opens the door.
  hug(c) {
    const who = c.star;
    const { what, of } = c.f.moment;
    const at = c.inside ? [-0.35, 0.8] : c.at(-0.35, 0);
    const face = c.face(66);
    const [x, z] = ahead(face);
    const with3 = [round(at[0] + x * 0.86), round(at[1] + z * 0.86)];
    c.hold(0.3, 1.4);
    c.put(who, {
      at,
      face,
      do: 'hug',
      feel: 'sweet',
      look: 'camera',
      blink: [[0, c.last]],
      beats: [{ at: c.last, feel: 'shocked', look: 'camera', ease: 0.06 }],
    });
    if (what === 'mop') c.thing('mop', { at: [with3[0], c.floor, with3[1]], head: 'up', dressed: true, turn: c.face(14) });
    else if (what) c.thing(what, { at: [with3[0], c.floor + 1.2, with3[1]], turn: face, size: 1.6 });
    else c.put(of, { at: with3, face: who, do: 'hug', feel: 'shocked', look: 'camera' });
    c.sound('squeak-2', 0.3, { gain: -18 });
    return c.film({
      on: who,
      size: 'medium',
      tall: 4.2,
      from: c.face(8),
      up: 3,
      shift: [0.15, 0],
      move: 'push',
      by: 0.1,
      soft: 0.02,
      or: [{ from: c.face(-4) }, { from: c.face(18), up: 5 }],
    });
  },
  // Nobody can see that you are crying in here. That was the idea.
  wash(c) {
    const who = c.star;
    const T = c.word;
    const at = [0, -1];
    c.hold(0.3, 1.5);
    c.car({ kind: 'open', tint: '#5ac48a', at, face: 0, as: 'wet-car' });
    c.put(who, {
      rides: 'wet-car',
      at,
      face: 0,
      do: 'drive',
      feel: c.f.act.feel || 'cry',
      look: 'camera',
      beats: [{ at: T, do: c.f.act.do || 'wail', feel: c.f.act.feel || 'cry' }],
    });
    c.thing('foam', { at: [0, 0, 0], size: 1, stick: { to: who, bone: 'head', at: [0, 0.74, 0] } });
    c.thing('washbrush', { at: [-3.2, 0, -1.6] });
    c.thing('washbrush', { at: [3.2, 0, -1.6], tint: '#e23b2f' });
    c.thing('washbrush', { at: [0, 5.6, -3.6], flat: true, tall: 5 });
    c.sound('splash-1', 0.05, { gain: -13 });
    c.sound('rain-heavy', 0, { gain: -19, lasts: 'end' });
    return c.film({
      on: who,
      size: 'medium',
      tall: 4.4,
      from: 34,
      up: 15,
      move: 'push',
      by: 0.12,
      soft: 0.015,
      or: [
        { from: 44, up: 20 },
        { from: -40, up: 18 },
      ],
    });
  },
};
const REST = { mike: 'happy', chad: 'smug', mom: 'stern', grandma: 'sweet', greg: 'stern', mayor: 'smug' };

// The boat that nobody can use, in the middle of the road.
function canoeAt(c) {
  const road = curb(c);
  const at = road.face === 90 ? [road.to[0], road.to[1] + 1.6] : [round(road.to[0] + 1.9), round(road.to[1] - 0.6)];
  return { at, face: road.face };
}
function paddling(c, who, B, more = {}) {
  const [x, z] = ahead(B.face);
  const y = c.height(B.at);
  c.thing('canoe', { at: [B.at[0], y + 0.03, B.at[1]], turn: B.face, tag: c.facts.find((f) => f.moment?.kind === 'trade')?.moment.state });
  c.put(who, {
    at: [round(B.at[0] - x * 1.9), round(y + 0.03), round(B.at[1] - z * 1.9)],
    face: B.face,
    do: 'row',
    feel: 'happy',
    hold: { kind: 'paddle', hand: 'R' },
    look: 'nothing',
    ...more,
  });
}

// ---------- What a place needs before a scene can happen there ----------
const counter = (c) => !!(c.inside && POSTS[c.f1.name]);
const open = (c) => !c.inside && !c.f1.deck;
const NEEDS = {
  swoon: (c) => counter(c) && c.star === POSTS[c.f1.name],
  sleep: (c) => !!c.bed,
  wash: (c) => c.f1.name === 'car wash',
  jail: (c) => c.inside && c.f1.name === 'police',
  enter: (c) => c.inside && !!c.f1.spots.door,
  out: (c) => open(c) && !['bus stop', 'square', 'park', 'forty-one house'].includes(c.f1.name),
  'stop-for': (c) => open(c) && ['street', 'shops', 'crossing'].includes(c.f1.name),
  swerve: (c) => open(c) && ['street', 'shops', 'crossing'].includes(c.f1.name),
  'pull-up': (c) => open(c) && !!curb(c),
  'self-drive': (c) => open(c) && !!curb(c),
  trade: (c) => open(c) && c.star,
  dry: (c) => open(c) && !!curb(c),
  shriek: (c) => open(c) && !!curb(c),
  'laugh-at': (c) => !c.f1.deck,
  ask: open,
  'point-at': (c) => (c.f.moment.by === 'crowd' ? open(c) : !c.f1.deck),
  gets: (c) => !c.f1.deck,
  owns: (c) => open(c) || c.f.moment.what === 'moon',
  ...Object.fromEntries(Object.keys(MOON).map((kind) => [kind, kind === 'in-bed' ? (c) => !!c.bed : open])),
  knows: open,
  beg: open,
  answer: open,
  reveal: open,
  hug: (c) => !c.f1.deck,
  show: (c) => !c.f1.deck,
  ban: (c) => !c.f1.deck,
  twins: (c) => !c.f1.deck,
  asleep: (c) => !c.f1.deck,
};
export function possible(c) {
  const { kind } = c.f.moment;
  if (AT_THE_COUNTER.has(kind)) return counter(c);
  return !NEEDS[kind] || !!NEEDS[kind](c);
}

// Whoever works in a shop or a bank is behind the counter, and whoever has their turn is in front of it.
export function queue(c) {
  const id = counter(c) && POSTS[c.f1.name];
  if (!id || !(c.f.coin || c.facts.some((f) => f.star === id))) return;
  c.seller = id;
  c.price = c.f.coin?.replace(/s$/, '').toUpperCase();
  const { spots } = c.scene;
  if (!spots.has(id)) spots.set(id, 'boss');
  const turn = [c.f.moment?.by, c.star, c.f.listener].find((x) => x && x !== 'crowd' && x !== id && !c.isBeast(x));
  if (!turn || spots.get(turn) === 'till' || ['enter', 'announce'].includes(c.f.moment?.kind)) return;
  for (const [who, spot] of spots)
    if (spot === 'till')
      spots.set(
        who,
        ['star', 'third', 'second'].find((s) => ![...spots.values()].includes(s)),
      );
  spots.set(turn, 'till');
}
// What is always there, whatever happens: a sign over the counter that says what everything costs.
export function decorate(c) {
  // Whatever landed on somebody's head stays there until the story goes somewhere else.
  for (const [who, { kind, at, look }] of c.scene.worn || []) {
    const person = c.out.people.find((p) => p.who === who && !p.extra);
    if (!person || c.out.things.some((o) => o.stick?.to === who && o.stick.bone === 'head')) continue;
    person.look2 = { hat: null };
    c.thing(kind, { ...look, at: [0, 0, 0], stick: { to: person.as || who, bone: 'head', at, fit: true } });
  }
  if (!c.f.coin || !counter(c)) return;
  const D = deskOf(c);
  const high = c.f1.size[2];
  if (c.f1.name === 'shop')
    c.thing('banner', {
      at: D.at3(1.5, high - 0.45, 0.2),
      turn: 0,
      text: `WE TAKE\n${c.f.coin.toUpperCase()}`,
      wide: 3.3,
      high: 1.25,
      back: '#5a2d94',
      ink: '#ffe08a',
    });
}
// Spent is spent: PAID when it was their own secret, SOLD when it was not.
export function stamp(c) {
  if (!c.f.coin) return;
  const at = `${c.last}+0.1`;
  c.out.stamps = [{ text: c.f.spent, at, y: 0.52, tint: c.f.spent === 'PAID' ? '#2f9e58' : undefined }];
  c.sound('thud-2', at, { gain: -4 });
  c.sound('cash-register', `${c.last}+0.14`, { gain: -11 });
  c.hold(0.62);
}
