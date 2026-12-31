// Stories in which somebody is the moon. They hang over the crossing by the belly, somebody switches them on every night, and whoever
// forgets is the next one. The reader (town-reader.js) says who hangs up there in every line; these scenes show it. They are written like
// the big moments in town-moments.js, see there for what c can do.
import { wordTime } from './town-reader.js';

const round = (v) => Math.round(v * 100) / 100;

const wordAt = (c, n, end) => wordTime(c.words, n, end);
const BALL = { size: 1.16, at: [0, -0.2, -0.14] }; // the moon around a belly, measured from the chest: the mouth stays free
// Where they hang and where the switch stands, seen from the place where somebody stands to press it.
const HIGH = [0.35, 6.75, -2.2];
const POST = [-0.95, 0, 0.75];
const BY = [0.55, -0.2]; // with the right hand on the lever, so the face stays free
const TO_IT = -46; // the way they face then

// Somebody up there, with the light that comes out of them. on: when they are switched on, true when they are on already, false when not yet.
function hang(c, who, { at = c.at3(...HIGH), on = true, pop, light = 1, hold: packed, ...more } = {}) {
  c.put(who, { at, face: c.face(-6), do: 'dangle', feel: 'bored', look: 'camera', ...more });
  // In front of the moon, so that nobody can miss it.
  if (packed) c.thing('suitcase', { size: 1.12, stick: { to: who, bone: 'chest', at: [-0.34, -1.5, 1.08], tip: [0, -0.08, 0.05] } });
  c.thing('moon', {
    worn: true,
    size: BALL.size,
    stick: { to: who, bone: 'chest', at: BALL.at },
    onAt: on === true ? -9 : on === false ? 99 : on,
    ...(pop && { popAt: pop, onAt: pop }),
  });
  c.out.sky = { disc: 0 }; // the other one has the night off
  const [x, y, z] = at;
  // As long as they are off, a little blue light says who it is.
  if (on !== true) c.out.lights = [...(c.out.lights || []), { at: [x - 1.8, y + 2.4, z + 3], tint: '#a9c0ff', power: 11, reach: 9 }];
  if (on === false) return;
  const from = on === true ? undefined : on;
  // One lamp for the face, and one that lights the street below, like a moon does.
  c.out.lights = [
    ...(c.out.lights || []),
    { at: [x + 0.3, y + 1.6, z + 3.4], tint: '#ffefc2', power: 15 * light, reach: 9, from, rest: 15 * light },
    { at: [x, y - 1, z + 1.2], tint: '#ffefc2', power: 46 * light, reach: 17, from, rest: 46 * light },
  ];
}
const lever = (c, at, more = {}) => {
  const { bare, left } = c.f.moment;
  c.thing('switch', {
    at: c.at3(...POST),
    turn: c.face(12),
    post: true,
    text: 'MOON',
    note: "DON'T FORGET",
    ...(at && { onAt: at }),
    ...(left && { left }),
    ...(bare && { goneAt: -9 }),
    ...more,
  });
};
// Somebody below and somebody above, in one picture. A phone is held upright, so there is room for both.
const both = (c, near = 0) => ({
  eye: c.at3(-0.9, 2.5, 12.4 - near),
  aim: c.at3(0.12, 5.05, -1.2),
  eyeTo: c.at3(-0.8, 2.5, 11.7 - near),
  aimTo: c.at3(0.12, 5.1, -1.2),
  lens: 44,
  soft: 0,
  fixed: true,
});
const upThere = (c, who, more) => ({ on: who, size: 'medium', tall: 5.2, from: c.face(10), up: 7, soft: 0.03, fixed: true, ...more });

// ---------- The pigeon that took the switch ----------
const LOOT = { kind: 'switch', size: 0.62 };
const onPost = (c) => {
  const [x, y, z] = c.at3(...POST);
  return [x, round(y + 2.62), z];
};
const pigeon = (c, spec) => c.animal({ kind: 'pigeon', as: 'pigeon', size: 1.2, do: 'stand', ...spec });
// It sits on the head of whoever looks for it. Everybody can see that, except for them.
export function rider(c) {
  const rides = c.f.moment?.rides || c.f.rides;
  if (!rides || c.inside || !c.out.people.some((p) => (p.as || p.who) === rides) || c.has('pigeon')) return;
  pigeon(c, { at: c.at(0, 0), stick: { to: rides, turn: 24 }, size: 0.95, hold: LOOT });
  c.out.captionAt ??= 0.74; // nothing in front of the one thing that everybody should see
}
const wordOf = (c, sign, otherwise = c.word) => c.find(sign) || otherwise;

export const MOON = {
  // "Somebody has to switch on the moon every night." First we wonder who sleeps up there. Then somebody pulls the lever.
  'moon-on'(c) {
    const { of: up, by } = c.f.moment;
    const T = wordAt(c, c.f.moment.at);
    c.hold(0.3);
    c.out.mood = 'night';
    hang(c, up, {
      on: T,
      feel: 'asleep',
      look: 'nothing',
      beats: [
        { at: `${T}+0.05`, feel: 'shocked', look: 'camera', ease: 0.05 },
        { at: `${T}+0.75`, feel: 'bored', look: by },
      ],
    });
    lever(c, T);
    c.put(by, {
      at: c.at(...BY),
      face: c.face(TO_IT),
      do: 'press',
      o: { when: `${T}-0.1` },
      feel: 'sweet',
      look: 'nothing',
      beats: [
        { at: `${T}+0.2`, feel: 'happy', look: 'camera' },
        { at: `${T}+1`, feel: 'smug' },
      ],
    });
    c.sound('crickets', 0, { gain: -20, lasts: 'end' });
    c.sound('switch', `${T}-0.02`, { gain: -3 });
    c.sound('lights-on', T, { gain: -5 });
    c.sound('ding', `${T}+0.28`, { gain: -16, pitch: 0.6 });
    return c.film({
      ...upThere(c, up, { from: c.face(16), up: -12, tall: 4.6 }),
      then: [{ at: 0.62, in: 0.42, ease: 'glide', ...both(c) }],
    });
  },

  // "If you forget, you become the moon." This is how it happened to somebody: he stood right next to the switch.
  become(c) {
    const { of: who, falls, dream, at, to } = c.f.moment;
    const pop = wordAt(c, at);
    const off = falls ? `${pop}+0.42` : wordAt(c, Math.max(to, at + 1));
    c.hold(falls ? 0.9 : 0.34, falls ? 2.2 : undefined);
    c.out.mood = 'night';
    lever(c);
    c.put(who, {
      at: c.at(0.75, 0.5),
      face: c.face(6),
      do: falls ? 'pant' : dream ? 'stand' : 'phone',
      feel: falls || dream ? 'worried' : 'happy',
      hold: falls || dream ? undefined : 'phone',
      look: falls || dream ? 'camera' : undefined,
      beats: [
        ...(falls || dream ? [] : [{ at: 0.5, feel: 'laugh' }]), // the board next to him is easy to read
        { at: pop, do: 'stand', arms: 'hands-up', feel: 'shocked', look: 'camera', ease: 0.05 },
        { at: off, do: 'dangle', o: { hit: 0, height: falls ? 24 : 9.5 }, feel: 'scream', ease: 0.03 },
      ],
    });
    c.thing('moon', { worn: true, size: BALL.size, stick: { to: who, bone: 'chest', at: BALL.at }, popAt: pop, onAt: pop });
    c.out.sky = { disc: 0 };
    const [x, y, z] = c.at3(0.75, 0, 0.5);
    c.out.lights = [{ at: [x + 0.6, y + 2.6, z + 4], tint: '#ffefc2', power: 16, reach: 12, from: pop, rest: 12 }];
    c.effect('dust', { at: [x, y + 0.2, z], from: off, count: 22, reach: 3.6, size: 0.9, up: 1.2, tint: '#d9cfbf' });
    c.sound('ding', pop, { gain: -9, pitch: 1.5 });
    c.sound('slap', pop, { gain: -10, pitch: 0.7 });
    c.sound('whoosh-low', off, { gain: -5 });
    c.sound('scream-2', `${off}+0.05`, { gain: -13, pitch: 1.1 });
    // At the end of the story the one who was up there comes down, right where the other one stood.
    if (falls) {
      const hit = `${off}+0.72`;
      c.put(falls, {
        at: c.at3(-0.6, 0, 2.3),
        face: c.face(8),
        do: 'sky-fall',
        o: { hit, height: 26, land: 'sit' },
        feel: 'happy',
        look: 'camera',
        appear: `${off}+0.2`,
        steady: undefined,
      });
      c.effect('dust', { at: c.at3(-0.6, 0.1, 2.3), from: hit, count: 24, reach: 4, size: 1, up: 1.1 });
      c.sound('impact-low', hit, { gain: -7 });
    }
    return c.film({
      eye: c.at3(-0.7, 2.1, 9.8),
      aim: c.at3(0.12, 2.3, 0),
      eyeTo: c.at3(-0.6, 2.1, 9),
      aimTo: c.at3(0.12, 2.35, 0),
      lens: 43,
      soft: 0.015,
      fixed: true,
      focus: who,
      shake: [[off, 0.4]],
      ...(!falls && {
        then: [{ at: `${off}-0.03`, in: 0.42, ease: 'glide', eye: c.at3(-0.8, 1.9, 11.6), aim: c.at3(0.3, 8.6, 0), lens: 52, soft: 0, fixed: true }],
      }),
    });
  },

  // "Tonight it was my turn." One hand on the lever, and somebody who can't wait up there.
  turn(c) {
    const { of: up, by } = c.f.moment;
    c.hold(0.3);
    c.out.mood = 'night';
    hang(c, up, { on: false, feel: 'bored', look: by });
    lever(c);
    c.put(by, {
      at: c.at(...BY),
      face: c.face(TO_IT),
      do: 'stand',
      feel: 'worried',
      look: up,
      beats: [{ at: c.last, do: 'press', o: { at: 9 }, feel: 'worried', look: 'camera' }],
    });
    c.sound('crickets', 0, { gain: -20, lasts: 'end' });
    return c.film({ ...both(c, 1.4) });
  },

  // They see everything from up there, and they have opinions.
  aloft(c) {
    const { of: up, by, brings, lit, packed } = c.f.moment;
    const { speaker, act, item } = c.f;
    const [quote] = c.f.quotes;
    const talk = c.f.quotes.length ? c.f.quotes.map((q) => [wordAt(c, q.from), wordAt(c, q.to, true)]) : undefined;
    const hold = packed || item === 'briefcase';
    const T = c.word;
    c.out.mood = 'night';
    c.sound('crickets', 0, { gain: -20, lasts: 'end' });
    if (brings) return dinner(c, T);
    // "That's my dad. He forgot." is one look at him, and so is a talk between up there and down here.
    const { moment: past } = c.earlier || {};
    c.f.on = past?.kind === 'aloft' && past.of === up && !past.brings;
    if (!by) {
      // Nobody else. Only a face, two hands with nothing to do, and the town far below.
      const sorry = /\b(forgot|forget|late|sorry|missed)\b/i.test(c.text);
      hang(c, up, {
        on: lit,
        hold,
        feel: sorry ? 'worried' : act.feel || 'bored',
        look: 'camera',
        talk,
        // He knows what he did. He would rather look at something else.
        ...(sorry && { look: 'camera', beats: [{ at: c.last, look: c.at3(HIGH[0] + 7, HIGH[1] + 1.4, 3), much: 0.2 }] }),
      });
      c.hold(sorry ? 0.5 : 0.24);
      return c.film(upThere(c, up, sorry ? { from: c.face(-10), up: 2, tall: 3.7, move: 'push', by: 0.08 } : { from: c.face(12), up: 9, tall: 5.4, move: 'push', by: 0.1 }));
    }
    const above = speaker === up;
    const sells = /\b(love|quiet|nice|easy|fun)\b/i.test(quote?.text || ''); // somebody wants to go home
    hang(c, up, {
      on: lit,
      hold,
      feel: above ? (sells ? 'sweet' : /!/.test(quote?.text || '') ? 'yell' : 'smug') : 'bored',
      look: above ? by : 'camera',
      talk: above ? talk : undefined,
      ...(above && !sells && { arms: 'point' }),
    });
    lever(c);
    const angry = !above && /!/.test(quote?.text || '');
    c.put(by, {
      at: c.at(0.75, 0.15),
      face: c.face(-150),
      do: angry ? 'argue' : 'stand',
      feel: above ? 'worried' : angry ? 'yell' : act.feel || 'hopeful',
      look: up,
      talk: speaker === by ? talk : undefined,
      ...(speaker === by && { face: c.face(-28) }),
    });
    rider(c);
    c.hold(0.3);
    const near = upThere(c, up, { size: 'close', tall: hold ? 5 : 4.1, up: -8, from: c.face(c.f.i % 2 ? 10 : -14) });
    return c.film({
      ...both(c, 0.6),
      ...(above && quote && { then: [{ at: `${wordAt(c, quote.from)}-0.06`, in: 0.14, ...near }] }),
      ...(speaker === by && quote && { then: [{ at: `${wordAt(c, quote.from)}-0.06`, in: 0.13, on: by, size: 'medium', tall: 4.6, from: c.face(-20), up: 10, soft: 0.01 }] }),
    });
  },

  // "It's one switch." There it is, as large as a door, next to somebody who isn't worried at all.
  'one-switch'(c) {
    const { by } = c.f.moment;
    c.out.mood = 'night';
    lever(c);
    c.put(by, { at: c.at(0.62, -0.1), face: c.face(-14), do: 'folded', feel: 'smug', look: 'camera' });
    c.hold(0.3);
    return c.film({ eye: c.at3(-0.6, 1.75, 7), aim: c.at3(-0.22, 2, 0.3), eyeTo: c.at3(-0.62, 1.8, 6.5), aimTo: c.at3(-0.24, 2.02, 0.3), lens: 40, fixed: true, soft: 0.01 });
  },

  // "A baby did it on Tuesday." One hop, and the moon is on.
  'baby-did'(c) {
    const { of: up } = c.f.moment;
    const T = '0.62';
    c.out.mood = 'night';
    hang(c, up, { on: T, feel: 'bored', look: 'nothing', beats: [{ at: T, feel: 'shocked', look: 'camera', ease: 0.05 }] });
    lever(c, T);
    const [x, y, z] = c.at3(...POST);
    c.thing('crate', { at: [round(x + 0.75), y, round(z + 0.75)], turn: c.face(12) });
    c.thing('baby', {
      at: c.at3(1.9, 0, 1.9),
      turn: c.face(-6),
      size: 0.86,
      fly: { at: '0.14', in: 0.42, height: 1.1, flip: 0, to: [round(x + 0.75), round(y + 1.05), round(z + 0.75)] },
    });
    c.sound('squeak-1', 0.14, { gain: -10, pitch: 1.3 });
    c.sound('switch', T, { gain: -3 });
    c.sound('lights-on', `${T}+0.02`, { gain: -6 });
    c.hold(0.4);
    return c.film(both(c, 0.4));
  },

  // "But a pigeon was sitting on it." It was here first.
  perch(c) {
    const { of: up, by } = c.f.moment;
    c.out.mood = 'night';
    hang(c, up, { on: false, feel: 'bored', look: by });
    lever(c);
    c.put(by, { at: c.at(0.8, -0.35), face: c.face(TO_IT), do: 'stand', feel: 'deadpan', look: 'pigeon' });
    pigeon(c, { at: onPost(c), face: c.face(8), look: 'camera', do: 'stand' });
    c.sound('pigeon', '0.3', { gain: -12 });
    c.hold(0.35);
    const [x, y, z] = onPost(c);
    return c.film({
      eye: c.at3(-0.1, 2.5, 9),
      aim: c.at3(0.05, 2.35, 0),
      eyeTo: c.at3(-0.15, 2.55, 8.4),
      aimTo: c.at3(0, 2.4, 0),
      lens: 40,
      fixed: true,
      soft: 0.01,
      then: [{ at: `${c.last}+0.1`, in: 0.16, eye: [round(x + 0.5), round(y + 0.7), round(z + 4.6)], aim: [x, round(y + 0.55), z], lens: 34, soft: 0.02 }],
    });
  },

  // "Please move." The most polite voice there is, and no answer.
  please(c) {
    const { of: up, by } = c.f.moment;
    const [q] = c.f.quotes;
    c.f.on = true;
    c.out.mood = 'night';
    hang(c, up, { on: false, feel: 'bored', look: by });
    lever(c);
    c.put(by, {
      at: c.at(0.8, -0.35),
      face: c.face(TO_IT),
      do: 'lean-in',
      o: { side: 'L' },
      feel: 'sweet',
      look: 'pigeon',
      talk: q ? [[wordAt(c, q.from), wordAt(c, q.to, true)]] : undefined,
      beats: [{ at: `${c.last}+0.42`, feel: 'hopeful' }],
    });
    pigeon(c, { at: onPost(c), face: c.face(20), look: by, do: 'stand', beats: [{ at: `${c.last}+0.36`, look: 'camera' }] });
    c.sound('crickets', `${c.last}+0.3`, { gain: -13, lasts: 'end' });
    c.hold(0.75);
    return c.film({ eye: c.at3(-0.2, 3, 8), aim: c.at3(0, 2.75, 0.2), eyeTo: c.at3(-0.2, 3, 7.4), aimTo: c.at3(0, 2.8, 0.2), lens: 40, fixed: true, soft: 0.012 });
  },

  // It takes the whole thing. What is left is a post with a clock on it.
  theft(c) {
    const { of: up, by } = c.f.moment;
    const T = wordOf(c, /^(stole|took|takes|steals|grabbed)/i);
    c.f.on = ['turn', 'please', 'perch'].includes(c.earlier?.moment?.kind);
    c.out.mood = 'night';
    hang(c, up, { on: false, feel: 'bored', look: by, beats: [{ at: `${T}+0.3`, feel: 'happy' }] });
    lever(c, undefined, { goneAt: T });
    const top = onPost(c);
    c.put(by, {
      at: c.at(0.8, -0.35),
      face: c.face(TO_IT),
      do: 'stand',
      feel: 'hopeful',
      look: 'pigeon',
      beats: [
        { at: `${T}+0.05`, do: 'flinch', feel: 'shocked', look: 'pigeon', ease: 0.06 },
        { at: `${T}+0.55`, do: 'hands-on-head', face: c.face(-10), feel: 'scream', look: 'camera' },
      ],
    });
    pigeon(c, {
      at: top,
      face: c.face(-20),
      look: by,
      do: 'stand',
      hold: { ...LOOT, from: T },
      beats: [{ at: `${T}-0.12`, do: 'peck', look: 'nothing' }, { at: `${T}+0.12`, do: 'fly', to: c.at(-9, 16), speed: 12, look: 'nothing' }],
    });
    c.sound('rip-2', T, { gain: -7 });
    c.sound('pigeon', `${T}+0.05`, { gain: -8, pitch: 1.1 });
    c.sound('whoosh-1', `${T}+0.12`, { gain: -6 });
    c.sound('record-scratch', `${T}+0.2`, { gain: -14 });
    c.hold(0.5, 2);
    return c.film({
      eye: c.at3(-0.1, 2.5, 9),
      aim: c.at3(0.05, 2.35, 0),
      lens: 40,
      fixed: true,
      soft: 0.01,
      then: [{ at: `${T}+0.55`, in: 0.14, eye: c.at3(-0.5, 2.5, 5.6), aim: c.at3(0.1, 2.3, 0), lens: 38 }],
    });
  },

  // How much time is left. It stands on the post, where the switch was.
  clock(c) {
    const { of: up, by } = c.f.moment;
    c.f.on = c.earlier?.moment?.kind === 'theft';
    c.out.mood = 'night';
    hang(c, up, { on: false, feel: 'happy', look: 'camera' });
    lever(c);
    c.put(by, {
      at: c.at(0.8, -0.35),
      face: c.face(-24),
      do: 'stand',
      feel: 'worried',
      look: c.at3(-0.95, 1.7, 1),
      beats: [{ at: c.last, do: 'gasp', feel: 'panic', look: 'camera' }],
    });
    for (let i = 0; i < 4; i += 1) c.sound('switch', `${(0.1 + i * 0.42).toFixed(2)}`, { gain: -15, pitch: 1.7 });
    c.out.captionAt = 0.77;
    c.hold(0.3);
    return c.film({
      eye: c.at3(-0.75, 1.75, 4.6),
      aim: c.at3(-0.78, 1.34, 0.4),
      eyeTo: c.at3(-0.7, 1.8, 5),
      aimTo: c.at3(-0.62, 1.45, 0.4),
      lens: 38,
      fixed: true,
      soft: 0.01,
      then: [{ at: `${c.last}-0.04`, in: 0.2, ease: 'glide', eye: c.at3(-0.6, 2.2, 7), aim: c.at3(0, 2.25, 0.2), lens: 38 }],
    });
  },

  // One flies, one runs. The one who runs has seen better evenings.
  'after-it'(c) {
    const { by } = c.f.moment;
    const from = c.f1.name === 'crossing' ? [0.2, -9] : [0.2, -8];
    const speed = 7.6;
    const go = (x, d) => ({ at: c.at(x, from[1] + d), to: c.at(x, from[1] + d + 34), speed });
    c.put(by, { ...go(0.5, 0), face: c.face(0), do: 'run', feel: 'yell', look: 'pigeon' });
    const lead = go(-0.75, 1);
    pigeon(c, { at: [lead.at[0], round(c.floor + 3.3), lead.at[1]], size: 1.05, to: lead.to, speed, face: c.face(0), do: 'fly', look: 'nothing', hold: { ...LOOT, size: 0.8 } });
    [-3.6, 3.7, -3.9].forEach((x, i) =>
      c.extra(i, {
        at: c.at(x, from[1] + 9 + i * 4.2),
        face: c.face(x > 0 ? -80 : 80),
        do: 'phone',
        feel: 'calm',
        look: by,
        beats: [{ at: `${(0.5 + i * 0.35).toFixed(2)}`, do: ['jump', 'flinch', 'gasp'][i], feel: 'shocked' }],
      }),
    );
    c.sound('pigeon', 0.1, { gain: -12, pitch: 1.1 });
    c.sound('whoosh-2', 0.25, { gain: -14 });
    c.hold(0.14, 1.3);
    c.out.captionAt ??= 0.78;
    return c.film({ on: by, size: 'full', tall: 8.4, from: c.face(-14), up: -6, follow: true, move: 'track', by: 0.08, soft: 0.02, lens: 44 });
  },

  // "It did not go left." We see where it is long before he does.
  lost(c) {
    const { by } = c.f.moment;
    c.put(by, {
      at: c.at(0, 0),
      face: c.face(-34),
      do: 'stand',
      feel: 'confused',
      look: c.at3(-7, 2, 4),
      beats: [
        { at: '0.55', face: c.face(30), look: c.at3(7, 2, 4) },
        { at: `${c.last}+0.1`, face: c.face(0), do: 'shrug', feel: 'confused', look: 'camera' },
      ],
    });
    rider(c);
    c.sound('pigeon', `${c.last}+0.05`, { gain: -10 });
    c.hold(0.75);
    return c.film({
      on: by,
      size: 'close',
      from: c.face(4),
      up: -4,
      soft: 0.02,
      then: [{ at: `${c.last}-0.02`, in: 0.34, ease: 'glide', on: by, size: 'medium', tall: 6.4, from: c.face(6), up: 0, soft: 0.02 }],
    });
  },

  // Straight through the most beautiful day of somebody's life, and through the cake.
  wedding(c) {
    const { by } = c.f.moment;
    const T = wordOf(c, /^wedding/i, c.last);
    // The mayor has found somebody at last. Nobody says anything about her.
    c.put('mayor', { at: c.at(1.85, 1.2), face: c.face(-50), do: 'stand', feel: 'happy', look: 'goose', beats: [{ at: T, do: 'flinch', feel: 'shocked', look: by }] });
    c.animal({ kind: 'goose', as: 'goose', at: c.at(-1.7, 1.4), face: c.face(48), size: 1.5, do: 'stand', look: 'mayor', beats: [{ at: `${T}+0.05`, do: 'honk', look: by }] });
    c.thing('veil', { size: 0.62, stick: { to: 'goose', bone: 'head', at: [0, -0.36, -0.04] } });
    c.sound('goose', `${T}+0.2`, { gain: -9 });
    c.thing('cake', { at: c.at3(0, 0, -0.9), size: 0.86, squashAt: T });
    c.put(by, { at: c.at(0, -13), face: c.face(0), do: 'run', to: c.at(0, -0.4), arrive: T, feel: 'yell', look: 'nothing', beats: [{ at: T, do: 'run', to: c.at(0.5, 20), speed: 8 }] });
    // Nine hundred dogs don't fit into the picture. These come right behind the first one.
    if (c.f.moment.many)
      [[-1.5, 3], [1.1, 4.2], [-0.4, 6], [1.9, 7]].forEach(([x, late], n) =>
        c.put(by, { as: `more-${n}`, at: c.at(x, -13 - late), face: c.face(0), do: 'run', o: { skip: 0.2 + n * 0.2 }, to: c.at(x + 0.4, 20 - late), speed: 8 }),
      );
    rider(c);
    c.guests(8, { near: -4.6, do: ['clap', 'stand', 'clap'], feel: ['happy', 'sweet', 'cry'], look: 'mayor' });
    c.effect('chips', { at: c.at3(0, 1.6, 0), from: T, count: 70, tint: '#fff6ee', size: 0.2, speed: 8, up: 7, floor: 0.02 });
    c.effect('chips', { at: c.at3(0, 1.8, 0), from: T, count: 30, tint: '#ff8fb6', size: 0.16, speed: 7, up: 7, floor: 0.02 });
    c.sound('splash-2', T, { gain: -6, pitch: 0.8 });
    c.sound('crowd-gasp', `${T}+0.05`, { gain: -9 });
    c.sound('scream-1', `${T}+0.12`, { gain: -15 });
    c.hold(0.55, 1.8);
    return c.film({ eye: c.at3(0.3, 2.7, 11), aim: c.at3(0.05, 2.2, -0.4), eyeTo: c.at3(0.2, 2.6, 10.4), aimTo: c.at3(0.05, 2.2, -0.4), lens: 50, soft: 0.01, fixed: true, shake: [[T, 0.35]] });
  },

  // "It was not on the bus." Everybody on this pavement knows where it is.
  'bus-check'(c) {
    const { by } = c.f.moment;
    c.car({ kind: 'bus', tint: '#f2b01e', at: c.at(1.5, -5.2), face: c.face(90), as: 'bus' });
    const T = wordOf(c, /^bus/i, c.last);
    const knows = (id, x, z, turn) =>
      c.put(id, { at: c.at(x, z), face: c.face(turn), do: 'stand', feel: 'calm', look: by, beats: [{ at: '0.35', do: 'point', o: { side: x > 0 ? 'R' : 'L', high: 1.5 }, feel: 'shocked', look: by }] });
    c.put(by, {
      at: c.at(0, 0.3),
      face: c.face(150),
      do: 'stand',
      feel: 'worried',
      look: 'nothing',
      beats: [{ at: '0.4', face: c.face(2), look: 'camera' }, { at: T, do: 'shrug', feel: 'confused' }],
    });
    rider(c);
    knows('mom', -2.3, -0.5, 58);
    knows('mike', 2.3, -0.5, -58);
    c.sound('bus-stop', 0, { gain: -16 });
    c.sound('pigeon', `${T}+0.35`, { gain: -10 });
    c.hold(0.5);
    return c.film({ eye: c.at3(-0.2, 2.5, 9.2), aim: c.at3(0, 2.7, 0), eyeTo: c.at3(-0.15, 2.5, 8.6), aimTo: c.at3(0, 2.75, 0), lens: 42, soft: 0.012, fixed: true });
  },

  // And then it leaves, with him on it.
  'bus-away'(c) {
    const { by } = c.f.moment;
    c.car({ kind: 'bus', tint: '#f2b01e', at: c.at(1, -9), to: c.at(1, -70), speed: 4.4, start: -0.4, as: 'bus' });
    c.put(by, { at: c.at(1, 4), rides: 'bus', seat: 'roof', do: 'sit', o: { seat: 0.1 }, feel: 'worried', look: 'camera', beats: [{ at: `${c.last}-0.1`, arms: 'wave', do: 'sit', o: { seat: 0.1 }, feel: 'panic' }] });
    rider(c);
    c.thing('placard', { at: c.at3(-1.42, 0.6, 3.9), turn: c.face(8), size: 1.25, text: 'LEAVING\nTOWN.\nWHY?', back: '#2f7d4f', ink: '#ffffff' });
    c.sound('bus-pass', 0, { gain: -14 });
    c.hold(0.4);
    return c.film({ eye: c.at3(-0.7, 3.4, 14.5), aim: c.at3(0.35, 5.2, -3), eyeTo: c.at3(-0.7, 3.5, 13.8), aimTo: c.at3(0.4, 5.4, -6), lens: 44, soft: 0.002, fixed: true });
  },

  // The moment somebody works it out.
  dread(c) {
    const { by } = c.f.moment;
    c.out.mood = 'night';
    lever(c);
    c.put(by, {
      at: c.at(0.7, -0.2),
      face: c.face(-6),
      do: 'stand',
      feel: 'suspicious',
      look: 'camera',
      beats: [{ at: `${c.last}-0.25`, do: 'gasp', feel: 'shocked', look: 'camera', ease: 0.08 }],
    });
    rider(c);
    c.sound('whoosh-low', c.last, { gain: -12 });
    c.hold(0.1);
    return c.film({ eye: c.at3(0.1, 2.5, 6.2), aim: c.at3(0.25, 2.45, 0), eyeTo: c.at3(0.4, 2.6, 4.2), aimTo: c.at3(0.55, 2.6, 0), lens: 38, soft: 0.02, fixed: true });
  },

  // "And Dad goes home." He has thought about this a lot.
  'dream-home'(c) {
    const { who: up } = c.f.moment;
    c.out.mood = 'night';
    c.put(up, {
      at: c.at(-3.2, -2.4),
      to: c.at(2.4, 3.4),
      do: 'strut',
      speed: 2.6,
      face: c.face(44),
      feel: 'happy',
      look: 'camera',
      hold: { kind: 'suitcase', hand: 'R', size: 0.9 },
      beats: [{ at: `${c.last}-0.2`, feel: 'smug', look: 'camera' }],
    });
    c.guests(4, { near: -5, do: ['wave', 'stand', 'clap'], feel: ['happy', 'sweet'], look: up });
    c.sound('ding', 0.05, { gain: -14, pitch: 1.4 });
    c.hold(0.3);
    return c.film({ on: up, size: 'full', tall: 6.4, from: c.face(20), up: 4, follow: true, move: 'track', by: 0.06, soft: 0.02, lens: 42 });
  },

  // Dave sits where he always sits, and he sees it at once.
  'ask-him'(c) {
    const { by, to } = c.f.moment;
    c.thing('crate', { at: c.at3(-1.5, 0, 0.1), turn: c.face(30) });
    c.put(to, { at: c.at(-1.5, 0.1), face: c.face(38), do: 'sit', o: { seat: 1.05, from: 'seat' }, arms: 'hold-up', hold: { kind: 'cup', hand: 'R' }, feel: 'calm', look: 'camera', beats: [{ at: `${c.last}-0.2`, look: 'pigeon', feel: 'suspicious' }] });
    c.put(by, { at: c.at(5.4, -0.6), to: c.at(1.25, 0.15), do: 'run', speed: 6.5, face: c.face(-80), feel: 'panic', look: to, beats: [{ at: '0.72', do: 'pant', face: c.face(-52), feel: 'worried', look: to }] });
    rider(c);
    c.sound('squeak-2', 0.7, { gain: -12 });
    c.hold(0.35);
    return c.film({ eye: c.at3(0.3, 2.5, 9.4), aim: c.at3(-0.1, 2.35, 0), eyeTo: c.at3(0.2, 2.5, 8.7), aimTo: c.at3(-0.1, 2.4, 0), lens: 42, soft: 0.01, fixed: true });
  },
  'he-knows'(c) {
    const { by, to } = c.f.moment;
    c.f.on = true;
    c.thing('crate', { at: c.at3(-1.5, 0, 0.1), turn: c.face(30) });
    c.put(to, { at: c.at(-1.5, 0.1), face: c.face(38), do: 'sit', o: { seat: 1.05, from: 'seat' }, arms: 'hold-up', hold: { kind: 'cup', hand: 'R' }, feel: 'wise', look: 'camera', beats: [{ at: c.last, top: 'nod', do: 'sit', o: { seat: 1.05, from: 'seat' }, arms: 'hold-up', feel: 'wise', look: 'pigeon' }] });
    c.put(by, { at: c.at(1.25, 0.15), face: c.face(-52), do: 'pant', feel: 'hopeful', look: to });
    rider(c);
    c.hold(0.35);
    return c.film({ on: to, size: 'medium', tall: 5, from: c.face(26), up: 0, move: 'push', by: 0.12, soft: 0.02 });
  },
  // "It's on your head."
  told(c) {
    const { by, to } = c.f.moment;
    c.f.on = ['he-knows', 'ask-him'].includes(c.earlier?.moment?.kind);
    const [q] = c.f.quotes;
    const from = q ? wordAt(c, q.from) : c.word;
    const H = wordOf(c, /^head/i, c.last);
    c.thing('crate', { at: c.at3(-1.5, 0, 0.1), turn: c.face(30) });
    c.put(to, { at: c.at(-1.5, 0.1), face: c.face(56), do: 'sit', o: { seat: 1.05, from: 'seat' }, feel: 'wise', look: by, talk: q ? [[from, wordAt(c, q.to, true)]] : undefined, beats: [{ at: `${from}+0.05`, do: 'sit', o: { seat: 1.05, from: 'seat' }, arms: 'point', look: 'pigeon' }] });
    c.put(by, { at: c.at(1.25, 0.15), face: c.face(-40), do: 'stand', feel: 'hopeful', look: to, beats: [{ at: H, feel: 'shocked', look: 'camera', ease: 0.08 }] });
    rider(c);
    c.sound('record-scratch', `${H}+0.12`, { gain: -13 });
    c.hold(0.4);
    return c.film({ eye: c.at3(0.2, 2.6, 8.4), aim: c.at3(-0.05, 2.75, 0), eyeTo: c.at3(0.2, 2.65, 7.8), aimTo: c.at3(0, 2.8, 0), lens: 42, soft: 0.01, fixed: true });
  },

  // They look at each other for the first time.
  'on-head'(c) {
    const { by } = c.f.moment;
    c.put(by, { at: c.at(0, 0), face: c.face(0), do: 'stand', feel: 'deadpan', look: 'camera', beats: [{ at: c.last, feel: 'deadpan', look: c.at3(0, 9, 3), much: 1 }] });
    rider(c);
    c.sound('pigeon', `${c.last}+0.2`, { gain: -6 });
    c.hold(0.7);
    return c.film({ eye: c.at3(0, 3.6, 6), aim: c.at3(0, 3.45, 0), eyeTo: c.at3(0, 3.6, 5.2), aimTo: c.at3(0, 3.5, 0), lens: 40, soft: 0.02, fixed: true });
  },
  'got-it'(c) {
    const { by } = c.f.moment;
    const T = wordOf(c, /^(grabbed|took|got|caught)/i);
    c.f.on = true;
    c.put(by, {
      at: c.at(0, 0),
      face: c.face(0),
      do: 'stand',
      feel: 'angry',
      look: 'camera',
      hold: { kind: 'switch', hand: 'R', size: 0.72, from: `${T}+0.1` },
      beats: [{ at: `${T}-0.06`, do: 'hold-up', feel: 'happy', look: 'camera', ease: 0.08 }],
    });
    pigeon(c, { at: c.at3(0, 3.3, 0), stick: { to: by, turn: 24, until: `${T}+0.1` }, face: c.face(24), size: 0.95, do: 'stand', hold: { ...LOOT, until: `${T}+0.08` }, beats: [{ at: `${T}+0.1`, do: 'fly', to: c.at(12, 9), speed: 11, look: 'nothing' }] });
    c.sound('slap', T, { gain: -9 });
    c.sound('pigeon', `${T}+0.1`, { gain: -8, pitch: 1.2 });
    c.hold(0.2);
    c.out.captionAt ??= 0.76;
    return c.film({ eye: c.at3(0, 3, 8), aim: c.at3(0, 2.9, 0), eyeTo: c.at3(0, 2.9, 7.4), aimTo: c.at3(0, 2.8, 0), lens: 40, soft: 0.02, fixed: true });
  },
  'run-back'(c) {
    const { by } = c.f.moment;
    c.put(by, { at: c.at(0.2, -7), to: c.at(0.2, 22), speed: 9, face: c.face(0), do: 'run', feel: 'panic', look: 'nothing', hold: { kind: 'switch', hand: 'R' } });
    [-3.4, 3.5, -3.7].forEach((x, i) => c.extra(i, { at: c.at(x, -1 + i * 3.4), face: c.face(x > 0 ? -80 : 80), do: 'phone', feel: 'calm', look: by, beats: [{ at: `${(0.2 + i * 0.25).toFixed(2)}`, do: ['jump', 'flinch', 'gasp'][i], feel: 'shocked' }] }));
    c.sound('whoosh-2', 0.05, { gain: -9 });
    c.hold(0.16, 0.9);
    return c.film({ on: by, size: 'full', tall: 6.6, from: c.face(-14), up: 2, follow: true, move: 'track', by: 0.14, soft: 0.02, lens: 46 });
  },
  // He slams it onto the post. The clock says no time left.
  push(c) {
    const { of: up, by } = c.f.moment;
    const T = wordOf(c, /^(pushed|pressed|hit|flipped|it)/i);
    c.out.mood = 'night';
    hang(c, up, { on: false, feel: 'happy', look: by, hold: c.f.moment.packed });
    lever(c, `${T}+0.12`, { goneAt: undefined, left: undefined });
    c.put(by, { at: c.at(...BY), face: c.face(TO_IT), do: 'press', o: { when: `${T}+0.02` }, feel: 'yell', look: 'nothing', beats: [{ at: `${T}+0.3`, feel: 'hopeful', look: up }] });
    c.sound('switch', `${T}+0.1`, { gain: 0 });
    c.sound('impact-low', `${T}+0.1`, { gain: -10 });
    c.hold(0.35);
    return c.film({ ...both(c, 1.4), shake: [[`${T}+0.1`, 0.3]] });
  },

  // Somebody sleeps very well tonight, and it isn't their bed.
  'in-bed'(c) {
    const { who } = c.f.moment;
    const [x, y, z] = c.bed;
    c.out.mood = 'night';
    // Grown-ups are too long for it.
    const down = 0.8;
    const head = z - 1.6 + down;
    c.put(who, { at: [round(x - 0.42), y, round(z + down)], face: 0, do: 'lie-back', feel: 'asleep', look: 'nothing', snores: -1 });
    c.thing('blanket', { at: [x, 1.66, round(z + 1.5 + down)] });
    c.thing('suitcase', { at: [round(x + 0.62), 2.12, round(z + 1.9)], turn: -14, size: 0.82 });
    c.sound('sigh', 0.2, { gain: -10, pitch: 0.6 });
    c.hold(0.5);
    const aim = [round(x - 0.2), 2, round(head + 0.55)];
    return c.film({ eye: [round(x + 0.6), 7.2, round(z + 4.6)], aim, eyeTo: [round(x + 0.4), 6.8, round(z + 3.9)], aimTo: aim, lens: 47, fixed: true, focus: who, soft: 0.01 });
  },
};
// Where each of them is filmed: at the crossing with the switch, unless something else is needed.
const PLACES = { 'after-it': 'shops', lost: 'street', wedding: 'square', 'bus-check': 'shops', 'bus-away': 'street', 'dream-home': 'street', 'ask-him': 'shops', 'he-knows': 'shops', told: 'shops', 'on-head': 'shops', 'got-it': 'shops', 'run-back': 'street', 'in-bed': 'bedroom' };
export const moonPlace = (kind) => (Object.hasOwn(MOON, kind) ? { name: PLACES[kind] || 'crossing', inside: PLACES[kind] === 'bedroom' } : null);

// Dinner comes up on a balloon. Slowly, and always just out of reach.
function dinner(c, T) {
  const { of: up, by, lit } = c.f.moment;
  const cook = by || 'mom';
  const [x, y, z] = c.at3(...HIGH);
  const from = c.at3(-1.5, 2.1, 1.1);
  const to = [round(x - 1.9), round(y + 0.7), round(z + 1.5)];
  const ride = { at: T, in: 1.35, height: 0, flip: 0 };
  const gone = `${T}+1.4`;
  hang(c, up, {
    on: lit,
    feel: 'hopeful',
    look: 'camera',
    beats: [
      { at: `${T}+0.35`, do: 'dangle', arms: 'offer', feel: 'hopeful', look: 'nothing' },
      { at: `${gone}+0.12`, do: 'dangle', feel: 'sad', look: 'camera' },
    ],
  });
  c.put(cook, { at: c.at(0.7, 0.4), face: c.face(-30), do: 'offer', feel: 'sweet', look: up, beats: [{ at: `${T}+0.2`, do: 'wave', feel: 'proud', look: up }] });
  c.thing('balloon', { at: from, size: 1.3, fly: { ...ride, to } });
  c.thing('pizza', { at: [from[0], round(from[1] - 0.9), from[2]], size: 1.5, fly: { ...ride, to: [to[0], round(to[1] - 0.9), to[2]], gone: true } });
  // The same pigeon as later. Somebody has to eat it.
  pigeon(c, {
    at: [round(to[0] - 7.5), round(to[1] - 0.5), to[2]],
    face: c.face(90),
    do: 'fly',
    to: [to[0], to[2]],
    arrive: gone,
    look: 'nothing',
    hold: { kind: 'pizza', size: 0.9, from: gone },
    beats: [{ at: gone, do: 'fly', to: [round(to[0] + 14), round(to[2] + 4)], speed: 9, look: 'nothing' }],
  });
  c.sound('whoosh-1', `${gone}-0.1`, { gain: -9 });
  c.sound('pigeon', gone, { gain: -11, pitch: 1.1 });
  c.hold(0.62);
  return c.film(both(c));
}
