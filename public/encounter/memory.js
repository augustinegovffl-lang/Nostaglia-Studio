// The memory of a scene: where the viewer stands and looks, what is in the left hand and in the right one, where the character is, whom he
// notices and how he feels, where every thing is and who has it, how the car is, and what has already happened.
//
// A story is a list of small physical actions. Each of them needs something before it can happen, and leaves something behind. Nobody can
// carry a can that was never found, pour before the fuel cap is open, or hold with one hand what still stands in the grass. direct() plays
// the whole list through in time, puts in the small steps that somebody would simply do (go there, look, bend down), and says in plain words
// what can't happen. Only numbers and words in here, so the page, the server and the tests use the same memory.
import { CAR, carPoint, TURN } from './where.js';
import { clamp, mix, pathOf } from './walk.js';

const RAD = Math.PI / 180;
const REACH = 0.86; // from the middle of the body to what a hand can take, leaning forward a little
const SEES = 40; // metres, on open land
const HEARS = { quiet: 4.5, normal: 9, loud: 22 }; // how far a word carries outdoors
const PACE = 1.36; // a calm walk
export const BEATS = ['discovery', 'approach', 'recognition', 'interaction', 'problem', 'solution', 'help', 'connection', 'farewell'];

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const round = (v) => Math.round(v * 1000) / 1000;
const flat = ([x, , z]) => [x, z];

// ---------- What is there when the story begins ----------
export function newScene({ viewer = {}, someone = null, car = null, things = {}, time = 'sunset', wind = 0.4 } = {}) {
  return {
    viewer: { at: viewer.at || [0, 9], facing: 0, posture: 'standing', moving: false, hands: { right: null, left: null }, looksAt: 'path' },
    someone: someone && {
      name: someone.name || 'the character',
      in: someone.in === 'car' && car ? 'car' : null,
      at: someone.in === 'car' && car ? null : someone.at || [0, 0],
      posture: someone.in === 'car' && car ? 'sitting' : someone.posture || 'standing',
      attention: 'his own trouble',
      feeling: someone.feeling || 'tired',
      hands: { right: car && someone.in === 'car' ? 'wheel' : null, left: car && someone.in === 'car' ? 'wheel' : null },
      heard: false,
      knows: false,
    },
    car: car && { at: car.at || [0, 0], turn: car.turn ?? TURN, fuel: car.fuel ?? 0, cap: 'closed', engine: 'off', driver: someone?.in === 'car' ? 'someone' : null },
    things: Object.fromEntries(
      Object.entries(things).map(([id, t]) => [id, { called: t.called || id, kind: t.kind || id, at: t.at || [2.6, 3.4], heldBy: null, owner: t.owner || 'nobody', found: false, full: t.full ?? 1, heavy: t.heavy ?? 9 }]),
    ),
    around: { time, wind },
    done: [],
  };
}

// ---------- Places ----------
// The point on the ground that belongs to a name.
export function placeOf(s, name) {
  if (Array.isArray(name)) return name.length > 2 ? flat(name) : name;
  if (name === 'someone') return s.someone ? (s.someone.in === 'car' ? flat(carPoint(s.car, CAR.seat)) : s.someone.at) : null;
  if (name === 'car') return s.car && s.car.at;
  if (CAR[name] && Array.isArray(CAR[name])) return s.car && flat(carPoint(s.car, name));
  const t = s.things[name];
  if (!t) return null;
  if (t.heldBy?.startsWith('viewer')) return s.viewer.at;
  if (t.heldBy === 'someone') return placeOf(s, 'someone');
  return t.at;
}
// Where the viewer stands to deal with it, coming from somewhere.
function standFor(s, name, from, near) {
  if (name === 'someone' && s.someone?.in === 'car') return flat(carPoint(s.car, [-0.72, 0, CAR.door[2] + (near ?? 1.24)])); // beside the door, a little ahead, where his face can be seen
  if (name === 'door' || name === 'lean') return flat(carPoint(s.car, [0.0, 0, CAR.door[2] + (near ?? 0.5)]));
  if (name === 'cap') return flat(carPoint(s.car, [CAR.cap[0] - 0.12, 0, CAR.cap[2] + (near ?? 0.5)]));
  const p = placeOf(s, name);
  if (!p) return null;
  if (Array.isArray(name)) return p;
  const d = far(from, p);
  const keep = near ?? (name === 'someone' ? 1.1 : 0.46);
  if (d <= keep) return from;
  return [p[0] + ((from[0] - p[0]) / d) * keep, p[1] + ((from[1] - p[1]) / d) * keep];
}
// The car is in the way: does the straight line go through it?
const inCar = (car, p) => {
  const a = -car.turn * RAD;
  const [dx, dz] = [p[0] - car.at[0], p[1] - car.at[1]];
  return [dx * Math.cos(a) + dz * Math.sin(a), -dx * Math.sin(a) + dz * Math.cos(a)];
};
function crosses(car, a, b, wide = 0.24) {
  if (!car) return false;
  const [p, q] = [inCar(car, a), inCar(car, b)];
  for (let i = 1; i < 40; i += 1) {
    const u = i / 40;
    if (Math.abs(mix(p[0], q[0], u)) < CAR.long / 2 + wide && Math.abs(mix(p[1], q[1], u)) < CAR.wide / 2 + wide) return true;
  }
  return false;
}
// The way there on foot: straight, or around the corners of the car.
function wayTo(s, from, to) {
  if (!crosses(s.car, from, to, 0.18)) return [from, to];
  const [x, z] = [CAR.long / 2 + 0.55, CAR.wide / 2 + 0.55];
  const corner = (i) => flat(carPoint(s.car, [[-x, 0, z], [x, 0, z], [x, 0, -z], [-x, 0, -z]][((i % 4) + 4) % 4]));
  let best = null;
  for (const first of [0, 1, 2, 3])
    for (const step of [1, -1])
      for (const count of [1, 2, 3]) {
        const way = [from, ...Array.from({ length: count }, (_, i) => corner(first + i * step)), to];
        if (way.some((p, i) => i && crosses(s.car, way[i - 1], p, 0.12))) continue;
        const long = way.reduce((sum, p, i) => sum + (i ? far(way[i - 1], p) : 0), 0);
        if (!best || long < best.long) best = { way, long };
      }
  return best ? best.way : [from, to];
}

// Whoever deals with a part of the car comes the last bit straight towards its side, and so stands facing it.
function facing(s, name, points) {
  const atCar = s.car && (['cap', 'door', 'lean'].includes(name) || (name === 'someone' && s.someone?.in === 'car'));
  if (!atCar || points.length < 2) return points;
  const [from, to] = [points.at(-2), points.at(-1)];
  const out = flat(carPoint({ ...s.car, at: [0, 0] }, [0, 0, 1]));
  const long = Math.min(0.55, far(from, to) * 0.3);
  return long < 0.12 ? points : [...points.slice(0, -1), [to[0] + out[0] * long, to[1] + out[1] * long], to];
}

// ---------- The actions ----------
const he = (s) => s.someone?.name || 'the character';
const The = (text) => text[0].toUpperCase() + text.slice(1);
const the = (s, id) => (s.things[id] ? `the ${s.things[id].called}` : id === 'cap' ? 'the fuel cap' : id === 'someone' ? he(s) : `the ${id}`);
const holding = (s, id) => ['right', 'left'].filter((h) => s.viewer.hands[h] === id);
const freeHand = (s, wish = 'right') => [wish, wish === 'right' ? 'left' : 'right'].find((h) => !s.viewer.hands[h]);
const words = (text) => String(text || '').replace(/\[[^\]]*\]/g, ' ').trim();
// About how long it takes to say something, with its pauses.
export const spoken = (text) => {
  const plain = words(text);
  const count = plain.split(/\s+/).filter(Boolean).length;
  return round(0.18 + count * 0.31 + (plain.match(/\.\.\.|…/g) || []).length * 0.32 + (plain.match(/[,;]/g) || []).length * 0.16 + (plain.match(/[.!?](\s|$)/g) || []).length * 0.1);
};
const goTo = (to, near) => ({ who: 'viewer', what: 'walk', to, ...(near ? { near } : {}) });
const tooFar = (s, at, id, more = 0) => {
  const p = placeOf(s, id);
  return p && far(at, p) > REACH + more;
};

// needs: what is missing, each as { says, fix }. fix: what somebody would simply do first.
// plays: { seconds, then: [[after how many seconds, (state) => change]] }. uses: what is busy meanwhile.
const VIEWER = {
  walk: {
    uses: ['legs'],
    about: 'walks to somebody, something or a place',
    needs: (s, a) => [
      !standFor(s, a.to, s.viewer.at, a.near) && { says: `There is no "${a.to}" to walk to.` },
      s.viewer.posture !== 'standing' && { says: 'Nobody walks while crouching.', fix: [{ who: 'viewer', what: 'rise' }] },
    ],
    plays(s, a, from) {
      const to = standFor(s, a.to, s.viewer.at, a.near);
      const points = a.points || facing(s, a.to, wayTo(s, s.viewer.at, to));
      const path = pathOf(points);
      const heavy = Object.values(s.viewer.hands).some((h) => s.things[h]?.heavy > 5 && s.things[h].full > 0.2);
      const pace = (a.pace ?? PACE) * (heavy ? 0.84 : 1);
      const [rise, fall] = [a.already ? 0 : a.start ?? 0.7, a.on ? 0 : a.stop ?? 1.6]; // already: walking when the film begins. on: goes straight on
      const seconds = path.length < 0.12 ? 0 : a.seconds ?? path.length / pace + (rise + fall) / 2;
      const end = path.at(path.length);
      return {
        seconds,
        points,
        stop: fall,
        way: { from, to: from + seconds, path, rise, fall },
        first: (n) => { n.viewer.moving = true; },
        then: [[seconds, (n) => { n.viewer.moving = false; n.viewer.at = [end.x, end.z].map(round); n.viewer.facing = round(end.turn / RAD); }]],
      };
    },
  },
  back: {
    uses: ['legs'],
    about: 'steps back',
    needs: () => [],
    plays(s, a, from) {
      const p = s.car ? inCar(s.car, s.viewer.at) : null;
      const away = s.car ? (() => { const n = flat(carPoint({ ...s.car, at: [0, 0] }, [0, 0, p[1] >= 0 ? 1 : -1])); return n; })() : [0, 1];
      const long = a.metres ?? 1.3;
      const points = [s.viewer.at, [s.viewer.at[0] + away[0] * long, s.viewer.at[1] + away[1] * long]];
      const path = pathOf(points);
      const seconds = path.length / 0.8 + 0.7;
      const end = path.at(path.length);
      return { seconds, points, way: { from, to: from + seconds, path, rise: 0.6, fall: 0.8, back: true }, first: (n) => { n.viewer.moving = true; }, then: [[seconds, (n) => { n.viewer.moving = false; n.viewer.at = [end.x, end.z].map(round); }]] };
    },
  },
  glance: {
    uses: ['eyes'],
    about: 'looks down at the own feet or hands for a moment',
    needs: () => [],
    plays: (s, a) => ({ seconds: a.seconds ?? 1.35, then: [] }),
  },
  look: {
    uses: ['eyes'],
    about: 'looks at somebody or something',
    needs(s, a, at) {
      if (a.at === 'path' || Array.isArray(a.at)) return [];
      const p = placeOf(s, a.at);
      if (!p) return [{ says: `There is no "${a.at}" to look at.` }];
      const thing = s.things[a.at];
      return [
        far(at, p) > SEES && { says: `${The(the(s, a.at))} is too far away to be seen.`, fix: [goTo(a.at, 12)] },
        thing && !thing.heldBy && crosses(s.car, at, p, -0.1) && { says: `${The(the(s, a.at))} can't be seen from here, the car is in between.`, fix: [goTo(a.at, 2.2)] },
      ];
    },
    plays: (s, a) => {
      const seconds = a.seconds ?? 0.75;
      return { seconds, then: [[seconds * 0.7, (n) => { n.viewer.looksAt = a.at; if (n.things[a.at]) n.things[a.at].found = true; }]] };
    },
  },
  say: {
    uses: ['voice'],
    about: 'says something to the character',
    needs(s, a, at) {
      if (!words(a.words)) return [{ says: 'There are no words to say.' }];
      if (!s.someone) return [{ says: 'Nobody is there to talk to.' }];
      const reach = HEARS[a.loud ? 'loud' : a.quiet ? 'quiet' : 'normal'];
      return [far(at, placeOf(s, 'someone')) > reach && { says: `${The(he(s))} can't hear that from so far away.`, fix: [goTo('someone')] }];
    },
    plays: (s, a) => {
      const seconds = a.seconds ?? spoken(a.words);
      return { seconds, then: [[Math.min(0.25, seconds), (n) => { n.someone.heard = true; }]] };
    },
  },
  raise: {
    uses: ['right'],
    about: 'half raises a hand, before a word or as a greeting',
    needs: (s) => [!freeHand(s) && { says: 'Both hands are full, none can be raised.' }],
    plays: (s, a) => ({ hand: freeHand(s, a.hand), seconds: a.seconds ?? (a.how === 'wave' ? 2.2 : 1.9), then: [[0.4, (n) => { if (n.someone && a.how === 'wave') n.someone.heard = true; }]] }),
  },
  take: {
    uses: ['right', 'left', 'body'],
    about: 'bends down and takes something',
    needs(s, a, at) {
      const t = s.things[a.thing];
      if (!t) return [{ says: `There is no "${a.thing}" to take.` }];
      if (t.heldBy?.startsWith('viewer')) return [{ says: `${The(the(s, a.thing))} is already in the viewer's hand.` }];
      if (t.heldBy) return [{ says: `${The(the(s, a.thing))} is not free, ${he(s)} has it.` }];
      return [
        s.viewer.moving && { says: 'Nobody bends down in the middle of a step.', wait: true },
        !t.found && { says: `The viewer has not found ${the(s, a.thing)} yet.`, fix: [{ who: 'viewer', what: 'look', at: a.thing }] },
        tooFar(s, at, a.thing) && { says: `${The(the(s, a.thing))} is out of reach.`, fix: [goTo(a.thing)] },
        !freeHand(s, a.hand) && { says: 'Both hands are already full.', fix: [{ who: 'viewer', what: 'put', thing: s.viewer.hands.right }] },
      ];
    },
    plays(s, a) {
      const hand = freeHand(s, a.hand);
      return {
        hand,
        seconds: 2.5,
        first: (n) => { n.viewer.posture = 'crouching'; },
        then: [
          [1.15, (n) => { n.viewer.hands[hand] = a.thing; Object.assign(n.things[a.thing], { heldBy: `viewer.${hand}`, at: null, owner: 'viewer' }); }],
          [2.5, (n) => { n.viewer.posture = 'standing'; }],
        ],
      };
    },
  },
  rise: { uses: ['body'], about: 'stands up', needs: () => [], plays: () => ({ seconds: 0.8, then: [[0.8, (n) => { n.viewer.posture = 'standing'; }]] }) },
  put: {
    uses: ['right', 'left', 'body'],
    about: 'puts down what is in the hand',
    needs: (s, a) => [!holding(s, a.thing).length && { says: `The viewer doesn't hold ${the(s, a.thing)}.` }, s.viewer.moving && { says: 'Nobody puts something down in the middle of a step.', wait: true }],
    plays: (s, a) => {
      // Not down at the own feet, where nobody sees it: half a turn to the side of the hand that holds it, then in front of the feet.
      const side = holding(s, a.thing)[0] === 'left' ? -1 : 1;
      const facing = s.viewer.facing + 50 * side;
      const turn = facing * RAD;
      const at = [s.viewer.at[0] + Math.sin(turn) * 0.62 + Math.cos(turn) * 0.2 * side, s.viewer.at[1] - Math.cos(turn) * 0.62 + Math.sin(turn) * 0.2 * side].map(round);
      return {
        hand: holding(s, a.thing)[0],
        at,
        facing: round(turn),
        seconds: 2.9,
        first: (n) => { n.viewer.posture = 'crouching'; },
        then: [[1.5, (n) => { for (const h of holding(n, a.thing)) n.viewer.hands[h] = null; Object.assign(n.things[a.thing], { heldBy: null, at }); }], [2.9, (n) => { Object.assign(n.viewer, { posture: 'standing', facing: round(facing) }); }]],
      };
    },
  },
  open: {
    uses: ['left'],
    about: 'opens the fuel cap of the car',
    needs: (s, a, at) => [
      !s.car && { says: 'There is no car with a fuel cap.' },
      s.car?.cap === 'open' && { says: 'The fuel cap is already open.' },
      s.car && tooFar(s, at, 'cap') && { says: 'The fuel cap is out of reach.', fix: [goTo('cap')] },
      !freeHand(s, 'left') && { says: 'No hand is free to open the fuel cap.', fix: [{ who: 'viewer', what: 'put', thing: s.viewer.hands.left }] },
    ],
    plays: (s) => ({ hand: freeHand(s, 'left'), seconds: 2, then: [[1.6, (n) => { n.car.cap = 'open'; }]] }),
  },
  close: {
    uses: ['left'],
    about: 'closes the fuel cap',
    needs: (s, a, at) => [
      (!s.car || s.car.cap !== 'open') && { says: 'The fuel cap is not open.' },
      s.car && tooFar(s, at, 'cap') && { says: 'The fuel cap is out of reach.', fix: [goTo('cap')] },
      !freeHand(s, 'left') && { says: 'No hand is free to close the fuel cap.', fix: [{ who: 'viewer', what: 'put', thing: s.viewer.hands.left }] },
    ],
    plays: (s) => ({ hand: freeHand(s, 'left'), seconds: 1.6, then: [[1.2, (n) => { n.car.cap = 'closed'; }]] }),
  },
  pour: {
    uses: ['right', 'left', 'body'],
    about: 'pours what is in the can into the car',
    needs(s, a, at) {
      const id = a.thing || 'can';
      const t = s.things[id];
      if (!t) return [{ says: `There is no "${id}" to pour from.` }];
      return [
        !s.car && { says: 'There is nothing to pour it into.' },
        !holding(s, id).length && { says: `The viewer doesn't hold ${the(s, id)}.`, fix: t.heldBy ? null : [{ who: 'viewer', what: 'take', thing: id }] },
        t.full <= 0.02 && { says: `${The(the(s, id))} is empty.` },
        s.car && tooFar(s, at, 'cap') && { says: 'The car is out of reach.', fix: [goTo('cap')] },
        s.car && s.car.cap !== 'open' && { says: 'The fuel cap is still closed.', fix: [{ who: 'viewer', what: 'open', thing: 'cap' }] },
      ];
    },
    plays(s, a) {
      const id = a.thing || 'can';
      const seconds = a.seconds ?? 4;
      const [had, was] = [s.things[id].full, s.car.fuel];
      return { thing: id, hand: holding(s, id)[0], seconds, then: [0.25, 0.5, 0.75, 1].map((u) => [seconds * (0.2 + 0.7 * u), (n) => { n.things[id].full = round(had * (1 - 0.95 * u)); n.car.fuel = round(clamp(was + 0.3 * had * u)); }]) };
    },
  },
  give: {
    uses: ['right', 'left'],
    about: 'gives something to the character',
    needs: (s, a, at) => [
      !s.someone && { says: 'Nobody is there to give it to.' },
      !holding(s, a.thing).length && { says: `The viewer doesn't hold ${the(s, a.thing)}.`, fix: s.things[a.thing] && !s.things[a.thing].heldBy ? [{ who: 'viewer', what: 'take', thing: a.thing }] : null },
      s.someone && far(at, placeOf(s, 'someone')) > 1.5 && { says: `${The(he(s))} is too far away to take it.`, fix: [goTo('someone', s.someone.in === 'car' ? 0.55 : 0.8)] },
      s.someone && s.someone.attention !== 'viewer' && { says: `${The(he(s))} is not looking.`, fix: [{ who: 'someone', what: 'notice' }] },
    ],
    plays: (s, a) => ({
      hand: holding(s, a.thing)[0],
      seconds: 2.2,
      then: [[1.3, (n) => { for (const h of holding(n, a.thing)) n.viewer.hands[h] = null; Object.assign(n.things[a.thing], { heldBy: 'someone', owner: 'someone', at: null }); n.someone.hands = { right: a.thing, left: a.thing }; }]],
    }),
  },
  touch: {
    uses: ['right'],
    about: 'touches the shoulder, takes the hand or leans on the door',
    needs: (s, a, at) => [
      !freeHand(s) && { says: 'No hand is free.' },
      a.at !== 'door' && !s.someone && { says: 'Nobody is there.' },
      far(at, placeOf(s, a.at === 'door' ? 'door' : 'someone') || [99, 99]) > (a.at === 'door' ? REACH : 1.4) && { says: `${a.at === 'door' ? 'The door' : The(he(s))} is out of reach.`, fix: [goTo('door')] },
      a.at !== 'door' && s.someone && s.someone.attention !== 'viewer' && { says: `${The(he(s))} has not noticed the viewer yet.`, fix: [{ who: 'someone', what: 'notice' }] },
    ],
    plays: (s, a) => ({ hand: freeHand(s), seconds: a.seconds ?? 2.2, then: [] }),
  },
  wait: { uses: [], about: 'waits, nothing is said', needs: () => [], plays: (s, a) => ({ seconds: a.seconds ?? 1, then: [] }) },
};

const SOMEONE = {
  try: {
    uses: ['hands', 'engine'],
    about: 'turns the key',
    needs: (s) => [s.someone.in !== 'car' && { says: `${The(he(s))} is not in the car.` }, s.car?.engine === 'running' && { says: 'The engine is already running.' }],
    plays: (s, a) => {
      const starts = s.car.fuel > 0.05;
      return { starts, seconds: a.seconds ?? (starts ? 1.5 : 1.15), first: (n) => { n.car.engine = 'cranking'; }, then: [[a.seconds ?? (starts ? 1.1 : 1.15), (n) => { n.car.engine = starts ? 'running' : 'off'; if (!starts && !n.someone.knows) n.someone.feeling = 'tired'; }]] };
    },
  },
  sink: { uses: ['head'], about: 'lets the head sink, sighs', needs: () => [], plays: () => ({ seconds: 1.2, then: [[0.9, (n) => { n.someone.feeling = 'sad'; n.someone.attention = 'his own trouble'; }]] }) },
  notice: {
    uses: ['head'],
    about: 'notices the viewer: listens, turns the head, looks into the eyes',
    needs: (s, a, at) => [!s.someone.heard && !(far(at, placeOf(s, 'someone')) < 3.2) && { says: `${The(he(s))} can't know yet that somebody is there.`, fix: [{ who: 'viewer', what: 'say', words: a.call || 'Hey...' }] }],
    plays: () => ({ seconds: 0.85, first: (n) => { n.someone.feeling = 'listening'; }, then: [[0.7, (n) => { n.someone.attention = 'viewer'; n.someone.feeling = 'surprised'; }]] }),
  },
  recognize: {
    uses: ['head'],
    about: 'recognizes an old friend',
    needs: (s) => [s.someone.attention !== 'viewer' && { says: `${The(he(s))} is not looking at the viewer yet.`, fix: [{ who: 'someone', what: 'notice' }] }],
    plays: (s, a) => ({ seconds: a.seconds ?? 1.1, then: [[0.4, (n) => { n.someone.knows = true; n.someone.feeling = 'moved'; }]] }),
  },
  feel: { uses: ['face'], about: 'shows a feeling on the face', needs: () => [], plays: (s, a) => ({ seconds: a.seconds ?? 0.8, then: [[0.4, (n) => { n.someone.feeling = a.mood || 'calm'; }]] }) },
  answer: {
    uses: ['head'],
    about: 'answers without words: nods, shakes the head, points at something',
    needs: (s) => [!s.someone.heard && { says: `${The(he(s))} has not been asked anything.` }, s.someone.attention !== 'viewer' && { says: `${The(he(s))} is not looking at the viewer.`, fix: [{ who: 'someone', what: 'notice' }] }],
    plays: (s, a) => ({ seconds: a.seconds ?? 1.2, then: [] }),
  },
  put: {
    uses: ['hands'],
    about: 'puts away what was given',
    needs: (s, a) => [s.things[a.thing]?.heldBy !== 'someone' && { says: `${The(he(s))} doesn't have ${the(s, a.thing)}.` }],
    plays: (s, a) => ({ seconds: 1.4, then: [[1, (n) => { const w = n.someone.in === 'car' ? 'wheel' : null; n.someone.hands = { right: w, left: w }; Object.assign(n.things[a.thing], { heldBy: n.someone.in === 'car' ? 'car' : null, at: placeOf(n, 'someone') }); }]] }),
  },
  drive: {
    uses: ['engine', 'hands'],
    about: 'drives away',
    needs: (s, a, at) => [
      s.someone.in !== 'car' && { says: `${The(he(s))} is not in the car.` },
      s.car?.engine !== 'running' && { says: 'The engine is not running.', fix: s.car?.fuel > 0.05 ? [{ who: 'someone', what: 'try', thing: 'engine' }] : null },
      s.car?.cap === 'open' && { says: 'The fuel cap is still open.', fix: [{ who: 'viewer', what: 'close', thing: 'cap' }] },
      Object.values(s.someone.hands).some((h) => s.things[h]) && { says: `${The(he(s))} has no hand free for the wheel.`, fix: [{ who: 'someone', what: 'put', thing: Object.values(s.someone.hands).find((h) => s.things[h]) }] },
      s.car && Math.abs(inCar(s.car, at)[1]) < CAR.wide / 2 + 0.75 && Math.abs(inCar(s.car, at)[0]) < CAR.long / 2 + 0.6 && { says: 'The viewer stands too close to the car.', fix: [{ who: 'viewer', what: 'back' }] },
    ],
    plays: (s, a) => ({ seconds: a.seconds ?? 5, then: [[a.seconds ?? 5, (n) => { n.car.gone = true; n.someone.attention = 'the road'; }]] }),
  },
  wave: { uses: ['hands'], about: 'waves', needs: (s) => [Object.values(s.someone.hands).every((h) => s.things[h]) && { says: `${The(he(s))} has no hand free.` }], plays: () => ({ seconds: 2, then: [] }) },
};
export const VERBS = { viewer: VIEWER, someone: SOMEONE };

// ---------- Playing a story through ----------
// story: { setting, beats: [{ name, does: [action] }], seconds }
// An action begins when the one before it in the list is over. with: true begins together with it. wait: seconds more.
// when: 'slows' or 'stops' ties it to the walk that is going on.
// Gives the timeline with from and to for each action, the memory after everything that changed, and what could not happen.
export function direct(story) {
  const state = newScene(story.setting);
  const timeline = [];
  const problems = [];
  const states = [{ at: 0, state: structuredClone(state) }];
  const pending = [];
  const busy = {};
  let way = null; // the walk that is going on
  const settle = (t) => {
    pending.sort((a, b) => a.at - b.at || a.n - b.n);
    while (pending.length && pending[0].at <= t + 2e-3) {
      const p = pending.shift();
      p.run(state);
      states.push({ at: round(p.at), state: structuredClone(state) });
    }
  };
  const here = (t) => {
    if (!way || t >= way.to || way.path.length === 0) return state.viewer.at;
    const [u, total] = [t - way.from, way.to - way.from];
    const top = way.path.length / Math.max(0.2, total - (way.rise + way.fall) / 2);
    const gone = u < way.rise ? (top * u * u) / way.rise / 2 : u < total - way.fall ? top * (u - way.rise / 2) : way.path.length - (top * (total - u) ** 2) / way.fall / 2;
    const p = way.path.at(clamp(gone, 0, way.path.length));
    return [p.x, p.z];
  };
  const queue = (story.beats || []).flatMap((b) => (b.does || []).map((a) => ({ ...a, beat: b.name })));
  let last = { from: 0, to: 0 };
  let n = 0;
  while (queue.length) {
    const a = queue.shift();
    const verb = VERBS[a.who]?.[a.what];
    if (!verb) {
      problems.push({ at: round(last.to), action: a, says: `Nobody here knows how to "${a.what}".` });
      continue;
    }
    if (a.who === 'someone' && !state.someone) {
      problems.push({ at: round(last.to), action: a, says: 'There is no character in this scene.' });
      continue;
    }
    let from = a.with ? last.from : last.to;
    if (a.when && way) from = a.when === 'slows' ? way.to - way.fall * 0.62 : way.to - 0.3;
    from = Math.max(from + (a.wait || 0), a.earliest ?? 0, ...verb.uses.map((u) => busy[`${a.who}.${u}`] || 0));
    settle(from);
    const at = here(from);
    const bad = verb.needs(state, a, at).filter(Boolean);
    if (bad.length) {
      const [first] = bad;
      const tries = (a.tries || 0) + 1;
      if (first.wait && way && tries < 4) {
        queue.unshift({ ...a, with: false, when: undefined, wait: 0, earliest: way.to, tries });
        continue;
      }
      if (first.fix && tries < 9) {
        queue.unshift(...first.fix.map((f) => ({ ...f, beat: a.beat, added: true, with: a.with, wait: a.wait, when: a.when, tries })), { ...a, with: false, when: undefined, wait: 0, tries });
        continue;
      }
      problems.push({ at: round(from), action: a, says: first.says });
      continue;
    }
    const { seconds, then = [], first, ...more } = verb.plays(state, a, from);
    if (a.what === 'walk' && !seconds) continue; // already there
    const { tries, ...clean } = a;
    const one = { ...clean, ...more, ...(a.what === 'walk' && { where: a.to }), from: round(from), to: round(from + seconds) };
    if (more.way) {
      way = more.way;
      delete one.way;
    }
    if (first) {
      first(state);
      states.push({ at: round(from), state: structuredClone(state) });
    }
    timeline.push(one);
    state.done.push({ who: a.who, what: a.what, ...(a.thing ? { thing: a.thing } : {}), from: one.from, to: one.to });
    for (const [after, run] of then) pending.push({ at: from + after, run, n: (n += 1) });
    for (const u of verb.uses) busy[`${a.who}.${u}`] = from + seconds;
    last = one;
  }
  const end = Math.max(0, ...timeline.map((a) => a.to));
  const seconds = story.seconds ?? round(end + 0.6);
  settle(1e9);
  return { setting: story.setting, timeline, states, problems, seconds, whole: round(end) };
}

// The memory at one moment.
export function memoryAt(directed, t) {
  let now = directed.states[0].state;
  for (const s of directed.states) {
    if (s.at > t + 1e-6) break;
    now = s.state;
  }
  return now;
}

// The same for the checks, the prompts and the next clip: from which second to which something was the way it was.
// [{ from, to, viewer, someone, things, car }], one entry for every stretch in which nothing of it changes.
export function spansOf(directed) {
  const out = [];
  const pick = ({ viewer, someone, things, car }) => ({
    viewer: { at: viewer.at, posture: viewer.posture, hands: viewer.hands, looksAt: viewer.looksAt },
    someone: someone && { name: someone.name, in: someone.in, posture: someone.posture, attention: someone.attention, feeling: someone.feeling, hands: someone.hands },
    things: Object.fromEntries(Object.entries(things).map(([id, t]) => [id, { called: t.called, heldBy: t.heldBy, at: t.at, owner: t.owner, found: t.found, full: t.full }])),
    car: car && { fuel: car.fuel, cap: car.cap, engine: car.engine, gone: Boolean(car.gone) },
  });
  for (const { at, state } of directed.states) {
    if (at >= directed.seconds) break;
    const now = pick(state);
    const last = out[out.length - 1];
    if (last && JSON.stringify(last.is) === JSON.stringify(now)) continue;
    if (last && last.from === at) last.is = now;
    else {
      if (last) last.to = at;
      out.push({ from: at, to: directed.seconds, is: now });
    }
  }
  return out.map(({ from, to, is }) => ({ from, to, ...is }));
}
