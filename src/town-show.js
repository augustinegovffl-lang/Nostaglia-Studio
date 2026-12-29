// Scenes for a line that is about a thing: it turns up on its word, and whoever the line is about has feelings about it. What there
// is, and how much room it needs, is in town-stock.js. They are written like the big moments in town-moments.js (see there for what
// c can do).
import { wordTime } from './town-reader.js';

const RAD = Math.PI / 180;
const FALL = 0.34; // seconds from the sky to the ground, as in public/film/director.js
const round = (v) => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const spoken = (c) => c.f.quotes.map((q) => [wordTime(c.words, q.from), wordTime(c.words, q.to, true)]);
const early = (c) => (c.f.moment.at ?? 0) < 2;
// The second half of a line is about whoever the first half was about: "It was the mayor, in his pajamas, with a teddy bear."
function main(c) {
  for (let i = c.f.i; i >= 0; i -= 1) {
    const { star, part } = c.facts[i];
    if (star || !part) return star || 'kevin';
  }
  return 'kevin';
}
// What they do until the thing is there. They stay where they are, so whoever goes somewhere in the line stands here: on the spot
// their feet would slide.
const before = ({ f: { act } }) => (act.do && act.do !== 'transform' && !act.go ? act.do : 'stand');
// Everything about the thing itself: its colour, its letter, which hat it is.
const lookOf = ({ kind, at, to, what, way, wide, tall, count, out, of, size, ...look }) => look;

// A camera that has all of this in its picture: from left to right, and up to top. There is less space in a room, so there it stands
// closer and sees wider. side: how far it steps to the left. closer: the same a little later.
function wideShot(c, { left, right, top, side = -0.8, back = 0 }) {
  const lens = c.inside ? 50 : 40;
  const sees = 2 * Math.tan((lens / 2) * RAD);
  const far = clamp(Math.max((right - left + 0.5) / (sees * 0.5625), (top + 1.9) / sees) + back, 7, c.inside ? 10.5 : 30);
  const x = (left + right) / 2;
  const aim = c.at3(round(x), round(Math.max(2.7, top / 2 - 0.1)), 0);
  return {
    now: { eye: c.at3(round(x + side), 2.5, round(far)), aim, lens },
    closer: { eye: c.at3(round(x + side * 0.6), 2.7, round(far * 0.94)), aim, lens },
  };
}
// The floor notices when something lands on it.
function thump(c, [x, y, z], at, wide, n = 0) {
  c.effect('dust', {
    from: at,
    at: [x, round(y + 0.15), z],
    count: 20,
    size: 0.7,
    reach: round(1.4 + wide),
    tint: c.inside ? '#e9e2d4' : '#d6cdbb',
  });
  if (n < 5) c.sound(['impact-low', 'thud-2', 'thud-1'][n && 1 + (n % 2)], at, { gain: -6 - n * 1.2 });
}

// Long things are shown from the side, a little, and everything else looks at us.
const SIDEWAYS = {
  tank: -38,
  bed: 42,
  bathtub: 30,
  horse: -44,
  shark: -40,
  cannon: -46,
  bike: 52,
  cart: 44,
  dinosaur: -30,
  piano: -18,
  tent: -26,
};
const NOISY = {
  tank: ['metal-smash', -13],
  robot: ['metal-smash', -14],
  fridge: ['metal-smash', -15],
  vending: ['metal-smash', -13],
  cart: ['rattle-1', -9],
  bike: ['rattle-2', -9],
  television: ['glass-2', -15],
  bathtub: ['splash-2', -9],
  chest: ['coins', -8],
  baby: ['laugh-kid', -9],
  present: ['ding', -12],
};
// Whoever bought it is proud of it. Everybody else has just seen it fall out of the sky.
const MINE =
  /\b(bought|buys?|got|gets?|has|have|had|owns?|built|builds?|made|makes?|brought|brings?|won|wins?|stole|steals?|chose|picked)\b/i;
// Something big lands next to somebody, and the camera has to step back to get it into the picture. When there are more of them, the
// others land behind the first, one after the other.
function beside(c, m) {
  const who = main(c);
  const T = c.word;
  const { wide: W, tall } = m;
  const happy = MINE.test(c.text) || c.f.quotes.length > 0;
  const mine = round(-0.75 - 0.16 * W);
  const [x, z] = [round(0.6 + 0.27 * W), round(-0.5 - 0.6 * W)];
  const spots = [
    [x, z],
    [-x - 0.5, z - 1.4 - W],
    [x + 0.7 + W, z - 2 - W],
    [0.2, z - 2.6 - 2 * W],
    [-x - 1.6 - W, z - 4 - 2 * W],
    [x + 1.5 + W, z - 5 - 3 * W],
    [-0.9, z - 6 - 3 * W],
    [-x - 2.4 - W, z - 7.4 - 4 * W],
  ].slice(0, clamp(m.count, 1, W > 2 ? 5 : 8));
  spots.forEach(([a, b], i) => {
    const at = c.at3(a, 0, b);
    const lands = i ? `${T}+${(0.13 * i).toFixed(2)}` : T;
    const turn = c.face((SIDEWAYS[m.what] ?? -16) + [0, 9, -7, 5, -12, 8, 3, -5][i]);
    c.thing(m.what, { ...lookOf(m), at, turn, enter: { at: lands, high: 14 + i } });
    thump(c, at, lands, W, i);
  });
  c.put(who, {
    at: c.at(mine, 1.3),
    face: c.face(8),
    do: before(c),
    feel: c.f.act.feel || (happy ? 'happy' : 'calm'),
    look: 'camera',
    talk: spoken(c),
    beats: [
      { at: `${T}-0.02`, do: 'flinch', feel: 'shocked', look: c.at3(x, tall * 0.6, z), ease: 0.05 },
      { at: `${T}+0.62`, do: happy ? 'hands-on-hips' : 'stiff', feel: happy ? 'proud' : 'shocked', look: 'camera', ease: 0.16 },
    ],
  });
  c.sound('whistle-fall', `${T}-0.5`, { gain: -17, lasts: 0.5, out: 0.04 });
  if (NOISY[m.what]) c.sound(NOISY[m.what][0], `${T}+0.02`, { gain: NOISY[m.what][1], lasts: 1.1, out: 0.3 });
  c.hold(0.35, 1.8);
  const more = spots.length > 1 ? 1 : 0;
  const { now, closer } = wideShot(c, {
    left: mine - 1.35 - more * W * 0.3,
    right: x + W * (0.95 + more * 0.5),
    top: Math.max(5.4, tall),
    back: more ? 0 : z * 0.3,
  });
  if (early(c)) return c.film({ ...now, eyeTo: closer.eye, aimTo: closer.aim, focus: who, soft: 0.008, shake: [[T, 0.6]] });
  return c.film({
    eye: c.at3(mine + 0.5, 3.5, 7.6),
    aim: c.at3(mine + 0.12, 3.05, 1.3),
    eyeTo: c.at3(mine + 0.4, 3.5, 7.2),
    aimTo: c.at3(mine + 0.12, 3.1, 1.3),
    lens: 40,
    focus: who,
    soft: 0.012,
    shake: [[T, 0.6]],
    then: [
      { at: `${T}-${FALL - 0.04}`, in: 0.26, ...now },
      { at: `${T}+0.1`, in: 2.4, ...closer },
    ],
  });
}

// What a room has already doesn't fall out of the sky a second time. at: the middle of its front.
const STANDS_THERE = { kitchen: { fridge: { at: [-5.4, -4], tall: 4.6 } } };
function inFront(c, { at: [x, z], tall }) {
  const who = main(c);
  const small = c.isBeast(who);
  const spot = { at: [round(x + (small ? 0.1 : 0.7)), round(z + 1.3)], face: 16 };
  c.put(who, {
    ...spot,
    do: 'stand',
    feel: c.f.act.feel || 'deadpan',
    look: small ? 'camera' : [x, round(tall * 0.6), z],
    talk: spoken(c),
    ...(!small && { beats: [{ at: `${c.word}+0.3`, look: 'camera' }] }),
  });
  c.scene.left = { things: [], cars: [], crowds: [], stays: new Map([[who, spot]]) };
  c.hold(0.35, 1.6);
  const eye = [round(x + 2.3), 2.7, round(z + 8)];
  const aim = [round(x + 0.35), round(tall * 0.5), z];
  return c.film({
    eye,
    aim,
    eyeTo: [round(x + 1.7), 2.4, round(z + 6.4)],
    aimTo: [round(x + 0.2), round(tall * 0.45), z],
    lens: 38,
    focus: who,
    soft: 0.012,
    fixed: true,
  });
}

// Something small, held up next to the face so that everybody can see what it is.
function inHand(c, m) {
  const who = main(c);
  const T = c.word;
  const from = early(c) ? undefined : `${T}-0.1`;
  const wide = { eye: c.at3(-1.1, 3.4, 8), aim: c.at3(-0.35, 3.2, 0), lens: 38 };
  const near = { eye: c.at3(-0.9, 3.3, 6.7), aim: c.at3(-0.52, 3.4, 0), lens: 38 };
  c.hold(0.25, 1.5);
  c.put(who, {
    at: c.at(0, 0),
    face: c.face(0),
    do: from ? before(c) : 'present',
    feel: c.f.act.feel || 'happy',
    look: 'camera',
    talk: spoken(c),
    hold: { kind: m.what, ...lookOf(m), hand: 'R', size: m.size || 1.05, from },
    beats: from
      ? [{ at: `${T}-0.12`, do: 'present', feel: ['happy', 'proud', 'smug', 'grin'][c.f.i % 4], look: 'camera', ease: 0.08 }]
      : [],
  });
  c.sound('whoosh-1', from || 0.02, { gain: -14 });
  c.sound('ding', T, { gain: -11, pitch: 1.1 });
  if (!from) return c.film({ ...wide, eyeTo: near.eye, aimTo: near.aim, focus: who, soft: 0.014 });
  return c.film({ ...wide, focus: who, soft: 0.014, then: [{ at: `${T}-0.12`, in: 0.16, ...near }] });
}

// A lot of something small: it rains down all around whoever asked for it.
function heap(c, m) {
  const who = main(c);
  const T = c.word;
  const size = m.size ? m.size * 2 : 1.45;
  const n = clamp(m.count, 7, 16);
  for (let i = 0; i < n; i += 1) {
    // A ring around the feet, low enough to see a face behind it, and then more on both sides.
    const [turn, far] = i < 11 ? [(i / 11) * 360 + 16, 2.1] : [[62, -62, 100, -100, 81][i - 11], 1.75];
    const at = c.at3(
      round(Math.sin(turn * RAD) * far * 1.1),
      i < 11 ? 0 : round(size * 0.7),
      round(0.5 + Math.cos(turn * RAD) * far * 0.8),
    );
    c.thing(m.what, { ...lookOf(m), size, at, turn: c.face((i * 47) % 360), enter: { at: `${T}+${(0.045 * i).toFixed(2)}`, high: 10 } });
  }
  c.put(who, {
    at: c.at(0, 0),
    face: c.face(0),
    do: 'stand',
    feel: c.f.act.feel || 'happy',
    look: 'camera',
    talk: spoken(c),
    beats: [
      { at: `${T}-0.1`, do: 'look-up', feel: 'shocked', ease: 0.08 },
      { at: `${T}+${(0.045 * n + 0.15).toFixed(2)}`, do: 'cheer', feel: 'laugh', look: 'camera' },
    ],
  });
  c.hold(0.4, 1.9);
  c.sound('whistle-fall', `${T}-0.4`, { gain: -18, lasts: 0.5, out: 0.05 });
  c.sound('rattle-1', T, { gain: -8, lasts: round(0.045 * n + 0.4), out: 0.2 });
  c.sound('thud-2', `${T}+0.05`, { gain: -10 });
  c.sound('thud-1', `${T}+0.3`, { gain: -11 });
  const { now, closer } = wideShot(c, { left: -2.7, right: 2.7, top: 6 });
  return c.film({ ...now, eyeTo: closer.eye, aimTo: closer.aim, focus: who, soft: 0.008, shake: [[T, 0.3]] });
}

// Something for a head. It comes from above, it fits, and it stays on as long as the scene goes on (decorate in town-scenes.js).
const FITS = { hat: 1.02, bucket: 0.98, wig: 0.98 };
function onHead(c, m) {
  const who = m.of || main(c);
  const T = c.word;
  const by = c.star !== who && c.star; // "Mom put a bucket on his head"
  const x = by ? 0.95 : 0;
  const [a, y, b] = c.at3(x, 13, 0);
  const fits = [0, FITS[m.what] || 1, 0];
  c.put(who, {
    at: [a, b],
    face: c.face(by ? -10 : 0),
    do: 'stand',
    feel: by ? 'worried' : 'happy',
    look: 'camera',
    look2: { hat: null },
    talk: spoken(c),
    beats: [
      { at: T, do: 'flinch', feel: 'shocked', ease: 0.04 },
      { at: `${T}+0.45`, do: by ? 'slump' : 'hands-on-hips', feel: by ? 'deadpan' : 'proud', look: 'camera', ease: 0.14 },
    ],
  });
  if (by)
    c.put(by, {
      at: c.at(-1.35, 0.2),
      face: c.face(32),
      do: 'offer',
      feel: 'stern',
      look: who,
      beats: [{ at: `${T}+0.35`, do: 'hands-on-hips', feel: 'proud', look: who }],
    });
  c.thing(m.what, {
    ...lookOf(m),
    at: [a, y, b],
    turn: c.face(0),
    stick: { to: who, bone: 'head', at: fits, fit: true },
    fly: { at: `${T}-0.3`, in: 0.3, height: 0, flip: 0, hidden: true },
  });
  c.scene.worn = new Map([...(c.scene.worn || []), [who, { kind: m.what, at: fits, look: lookOf(m) }]]);
  c.hold(0.35, 1.6);
  c.sound('whistle-fall', `${T}-0.45`, { gain: -18, lasts: 0.45, out: 0.03 });
  c.sound('bonk-1', T, { gain: -8 });
  if (m.hat === 'crown') c.sound('ding', `${T}+0.4`, { gain: -10, pitch: 1.2 });
  const { now, closer } = wideShot(c, { left: by ? -2.7 : -1.6, right: by ? 2.2 : 1.6, top: 6.2 });
  return c.film({
    ...now,
    eyeTo: closer.eye,
    aimTo: closer.aim,
    focus: who,
    soft: 0.012,
    then: [{ at: `${T}+0.42`, in: 0.18, eye: c.at3(x - 0.3, 3.5, 6.2), aim: c.at3(x - 0.05, 3.75, 0), lens: 38 }],
  });
}

export const SHOWS = {
  show(c) {
    const m = c.f.moment;
    if (m.way === 'worn') return onHead(c, m);
    const there = c.inside && STANDS_THERE[c.f1.name]?.[m.what];
    if (there && !m.of) return inFront(c, there);
    if (m.way === 'large') return beside(c, m);
    return m.count > 3 ? heap(c, m) : inHand(c, m);
  },
  // Something is not allowed any more, and there is a sign for it already. The next sign lands in front of the last one.
  ban(c) {
    const { signs, by } = c.f.moment;
    const who = by || 'greg';
    const small = c.isBeast(who);
    const me = signs.some((s) => s.text.toLowerCase().split(' ').at(-1) === who); // "Dad got banned", and Dad has to read it
    const size = c.inside ? 0.8 : 1;
    const x = c.inside ? 1.05 : 1.2;
    const times = signs.map((s, i) => {
      const t = wordTime(c.words, s.at);
      return typeof t === 'number' ? `${c.word}+${i * 0.35}` : t;
    });
    signs.forEach((s, i) => {
      const at = c.at3(x + [0, 0.35, -0.2][i], 0, -1.6 + i * 0.75);
      c.thing('nosign', { text: s.text, at, turn: c.face([-5, 4, -8][i]), size, enter: { at: times[i], high: 13 } });
      thump(c, at, times[i], 0.6, i);
      c.sound('metal-smash', times[i], { gain: -19, lasts: 0.5, out: 0.2 });
    });
    c.put(who, {
      at: c.at(-1.3, 0.5),
      face: c.face(10),
      do: 'stand',
      feel: me ? 'happy' : 'stern',
      look: 'camera',
      beats: me
        ? [
            { at: `${times[0]}+0.04`, do: 'gasp', feel: 'shocked', look: c.at3(x, 4.6, -1.6), ease: 0.08 },
            { at: `${times.at(-1)}+0.75`, do: 'stand', feel: 'deadpan', look: 'camera' },
          ]
        : [
            { at: `${times[0]}-0.02`, do: 'point', o: { side: 'L' }, feel: 'stern', look: c.at3(x, 4.6, -1.6), ease: 0.08 },
            { at: `${times.at(-1)}+0.6`, do: 'folded', feel: 'smug', look: 'camera' },
          ],
    });
    c.hold(0.4, 1.9);
    const { now, closer } = wideShot(c, {
      left: small ? -2 : -2.6,
      right: x + 1.95 * size + (signs.length > 1 ? 0.3 : 0),
      top: 6.4 * size + 0.4,
    });
    return c.film({ ...now, eyeTo: closer.eye, aimTo: closer.aim, focus: who, soft: 0.006, shake: times.map((t) => [t, 0.4]) });
  },
  // Everybody lies where they fell asleep, seen from above.
  asleep(c) {
    const known = ['grandma', 'dad', 'mom', 'mike', 'chad', 'mayor', 'greg'].filter((id) => !c.isBeast(id));
    const deep = c.inside ? 4.4 : 5.6;
    const spots = [-1, 0, 1].flatMap((row) => [-3.7, -1.3, 1.2, 3.6].map((x, i) => [x + row * 0.5, row * deep + (i % 2) * 1.5]));
    // The ones in the middle are those everybody knows.
    [5, 6, 4, 7, 9, 10, 1, 2, 8, 11, 0, 3].slice(0, c.inside ? 7 : 12).forEach((n, i) => {
      const [x, z] = spots[n];
      const spec = {
        at: c.at(x, z),
        face: c.face([4, -9, 12, -5][i % 4]),
        do: i % 4 === 3 ? 'lie-flat' : 'lie-back',
        feel: 'asleep',
        look: 'nothing',
      };
      if (i < known.length) c.put(known[i], spec);
      else c.extra(i, spec);
    });
    c.hold(0.5, 2);
    c.sound('sigh', 0.25, { gain: -12, pitch: 0.7 });
    c.sound('sigh', c.last, { gain: -10, pitch: 0.6 });
    return c.film({
      eye: c.at3(-1.4, c.inside ? 5.8 : 8.6, c.inside ? 7 : 8.4),
      aim: c.at3(0, 0.4, -0.6),
      eyeTo: c.at3(-0.4, c.inside ? 6 : 13.6, c.inside ? 7.6 : 9.4),
      aimTo: c.at3(0, 0.4, -0.8),
      lens: 46,
      soft: 0.004,
      fixed: true,
    });
  },
  // The same face again and again, as far as anybody can see. front: somebody else, who has no idea what is behind them.
  twins(c) {
    const { of: who, count } = c.f.moment;
    const T = c.word;
    const front = c.star && c.star !== who ? c.star : null;
    const n = clamp(count, 2, c.inside ? 7 : 13);
    const k = c.isBeast(who) ? 0.78 : 1; // a crowd of cats is smaller than a crowd of mayors
    const nose = /\b(a+h+|a+choo+|hatschi)\b/i.test(c.f.quotes[0]?.text);
    const rows = [
      [0, 0],
      [-1.75, -1.3],
      [1.75, -1.3],
      [-3.4, -2.9],
      [0, -2.9],
      [3.4, -2.9],
      [-1.75, -4.4],
      [1.75, -4.4],
      [-5, -4.6],
      [5, -4.6],
      [-3.4, -6],
      [0, -6],
      [3.4, -6],
    ].slice(front ? 1 : 0, front ? n + 1 : n);
    if (front)
      c.put(front, {
        at: c.at(0, 1.2),
        face: c.face(0),
        do: 'stand',
        feel: 'deadpan',
        look: 'camera',
        beats: [{ at: `${c.last}-0.1`, do: 'stiff', feel: 'panic', look: 'camera', ease: 0.08 }],
      });
    rows.forEach(([x, z], i) => {
      const comes = i || front ? `${T}+${(0.05 * i).toFixed(2)}` : 0;
      const [a, y, b] = c.at3(round(x * k), 0.1, round(z * k));
      c.put(who, {
        ...(i && { as: `${who}-${i + 1}` }),
        ...(comes && { appear: comes }),
        at: [a, b],
        face: c.face(-x * 3),
        do: nose ? 'sneeze' : i || front ? 'wave' : 'stand',
        ...(nose && { o: { hit: 9 } }), // they never get further than "ah"
        feel: nose ? 'sneeze' : i ? 'grin' : 'happy',
        look: front ? 'nothing' : 'camera',
        talk: nose || !front ? [] : spoken(c),
        beats: i || front ? [] : [{ at: T, do: 'hands-on-hips', feel: 'smug', look: 'camera' }],
      });
      if (comes) c.effect('dust', { from: comes, at: [a, y, b], count: 8, size: 0.5, reach: 1.2, tint: '#ffffff' });
      if (comes && i < 9) c.sound('bonk-2', comes, { gain: -14, pitch: round(0.9 + i * 0.07) });
    });
    c.hold(0.45, 1.9);
    const [near, high] = front ? [7.6, 3.3] : [7.6 * k, 3.1 * k];
    const far = (c.inside ? 9.6 : 13.4) * (front ? 0.92 : k);
    const all = { aim: c.at3(0, 2.7 * k, -1.6 * k), lens: c.inside ? 50 : 42 };
    return c.film({
      eye: c.at3(-0.7, high + 0.2, near),
      aim: c.at3(0, high, front ? 1.2 : 0),
      lens: 40,
      focus: front || who,
      soft: 0.006,
      then: [
        { at: `${T}-0.08`, in: 0.24, eye: c.at3(-0.6, 5 * k, far), ...all },
        { at: `${T}+0.2`, in: 2.2, eye: c.at3(-0.2, 5.4 * k, far + 0.8), ...all },
      ],
    });
  },
};
