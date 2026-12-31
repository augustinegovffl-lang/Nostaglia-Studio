// Turns a finished story into a plan for the film engine: places, light, people, moves, cameras, sounds and jokes in the
// background. Nothing here is left to luck: the same story always gives the same plan, and a plan can still be changed by hand.
import { dice, hash, pick } from '../public/film/chance.js';
import { tooAlike } from '../public/film/framing.js';
import { CAST, neighbour } from '../public/film/cast.js';
import { DOES, PLACE } from '../public/film/choices.js';
import { OUTSIDE, PARKED, ROOMS, ground, inCar, onDeck } from '../public/film/places.js';
import { SPEED, wordsOf } from '../public/film/timing.js';
import { STAGED } from './town-moments.js';
import { AT_THE_COUNTER, POSTS, readStory, wordTime } from './town-reader.js';
import { SCENES, decorate, possible, queue, stamp } from './town-scenes.js';
import { moonPlace, rider } from './town-moon.js';
import { withShows } from './ready-stories.js';

const RAD = Math.PI / 180;
const round = (v) => Math.round(v * 100) / 100;
const BEASTS = ['rabbit', 'goose', 'pigeon', 'dog', 'cat', 'cow', 'snail', 'stairs', 'toilet'];
const BUILDINGS = ['school', 'square', 'police', 'hospital', 'home'];
const LOW = new Set(['dog', 'cat']); // on four legs, and lower than everybody they talk to
// What they carry between their teeth, and how high above its middle they hold it.
const BY_THE_HANDLE = { briefcase: 0.94, moneybag: 1.02, ball: 1.05 };
const FURNITURE = new Set(['stairs', 'toilet']); // alive, and playing along like a person: with a place of their own, feelings, and somebody on top
const tidy = (value) => JSON.parse(JSON.stringify(value)); // drops everything that is undefined
// About how long the narrator needs, in seconds. Measured on a whole recorded story at speed 1.1: long words take longer.
export const saidIn = (text, rate = 1.1) => ((0.26 + 0.047 * String(text).replace(/[^\p{L}\p{N}]/gu, '').length) * 1.1) / rate;

// ---------- Cutting the text ----------
// A line is one breath for the narrator, but not always one picture: a long one is cut at a comma, a full stop or a quote.
const wordsIn = (text) => String(text).replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().split(' ');
export function cutLine(text, long = 8) {
  const words = wordsIn(text);
  const parts = [];
  let part = [];
  let quoted = false;
  // "He owns the school, the hospital, and the moon": one picture for each of them.
  const least = /^(\S+ ){1,2}(owns|owned|bought|sold|stole) /i.test(text) && words.filter((w) => /,$/.test(w)).length > 1 ? 1 : 2;
  words.forEach((w, i) => {
    const opens = /^"/.test(w);
    const soThat = /^that$/i.test(w) && /^so$/i.test(words[i - 2]); // "Mom screamed so loud | that Officer Greg arrested the canoe."
    if ((opens || soThat) && !quoted && part.length > 2 && words.length > long) {
      parts.push(part);
      part = [];
    }
    if (opens) quoted = true;
    part.push(w);
    const closes = quoted && /"[.,!?]*$/.test(w) && w.length > 1;
    if (closes) quoted = false;
    const more = words.length - i - 1;
    if (!more || quoted) return;
    const stop = /[.!?]"?$/.test(w) && !/^(Mr|Mrs|Dr)\.$/.test(w);
    const comma = /,"?$/.test(w) || closes;
    if (
      (stop && (part.length > 2 || words.length > 5)) ||
      (comma && words.length > long && part.length > least && more > 1 && !/^in this town,?$/i.test(part.join(' ')))
    ) {
      parts.push(part);
      part = [];
    }
  });
  if (part.length) parts.push(part);
  return parts.map((p) => p.join(' '));
}
// Where somebody tells a secret, it is cut in two: who tells it, and what they tell. The second half gets a picture of its own.
function tellTale(text) {
  const words = wordsIn(text);
  const quote = words.findIndex((w) => /^"/.test(w));
  const long = words.length;
  const cut = (n) => [words.slice(0, n).join(' '), words.slice(n).join(' ')];
  if (quote > 0)
    return /^(whispered|admitted|confessed|revealed)[,:]?$/i.test(words[quote - 1]) &&
      long - quote > 3 &&
      /^"(I|I'm|I've|my|we|our)$/i.test(words[quote])
      ? cut(quote)
      : null;
  const n = words.findIndex((w, i) => i && /^(said|admitted|revealed|whispered)$/i.test(w));
  return n > 0 && long - n > 4 && /^([A-Z][a-z]+|that|he|she|his|her|my|the)$/.test(words[n + 1]) ? cut(n + 1) : null;
}
function linesFor(story) {
  const scenes = withShows(story.scenes || []);
  const secrets = /\bsecrets?\b/i.test(scenes.map((scene) => scene.narration).join(' '));
  return scenes.flatMap((scene, line) => {
    const text = String(scene.narration || '').trim();
    if (!wordsOf(text).length) return [];
    const { stage, notes, shows } = scene;
    const tale = secrets && !stage?.moment ? tellTale(text) : null;
    const parts = tale || (stage?.moment === 'door' || /\bdoor\b.*\bdoor\b/i.test(text) ? [text] : cutLine(text));
    // What the writer staged belongs to the part where it is said.
    const big =
      stage?.moment && parts.length > 1
        ? parts.findIndex((p) =>
            (
              ({ crash: /fall|fell|land|crash/i, 'six-seven': /six|67/i, grab: /stole|took|snatch/i, dive: /jump|got|caught|dive/i })[
                stage.moment
              ] || /./
            ).test(p),
          )
        : 0;
    return parts.map((narration, k) => ({
      narration,
      line,
      notes,
      shows: [shows || []].flat()[k], // a scene that was made for this very line, see ready-stories.js
      part: k,
      parts: parts.length,
      aside: !!tale && k === 1,
      stage: stage?.moment && parts.length > 1 && k !== Math.max(0, big) ? { set: stage.set } : stage,
    }));
  });
}

// ---------- People ----------
const HAIR = {
  messy: 'messy',
  short: 'short',
  curly: 'curly',
  bob: 'bob',
  plaits: 'plaits',
  mohican: 'mohawk',
  fringe: 'bob',
  bun: 'bun',
  none: 'none',
};
// Somebody from the story writer's list, in clothes of the new wardrobe.
function dressed(id, c) {
  const has = (x) => (c.extras || []).includes(x);
  const grown = c.grown;
  const extras = [
    ...(has('glasses') ? ['glasses'] : []),
    ...(has('bowtie') ? ['bow'] : []),
    ...(has('headband') ? ['band'] : []),
    ...(has('whistle') ? ['whistle'] : []),
  ];
  return tidy({
    name: id.replace(/-/g, ' '),
    size: grown ? 1.08 : 0.92,
    tall: grown ? 1.12 : 0.96,
    wide: c.wide ? 1.26 : 1,
    belly: c.wide ? 0.7 : 0,
    skin: c.skin,
    face: {
      eyes: 'big',
      eyeSize: grown ? [46, 72] : [48, 78],
      gap: 84,
      brow: c.hair === 'none' ? '#4a3426' : c.hairColour,
      buck: c.silly === 'teeth' || undefined,
      mouthWide: 72,
      stubble: (grown && has('headband')) || undefined,
    },
    hair: { style: HAIR[c.hair] || 'short', colour: c.hairColour },
    hat: has('tiny-hat')
      ? { kind: 'tiny', colour: '#5a2d94' }
      : has('crown')
        ? { kind: 'crown', colour: '#f2c23a' }
        : has('cap')
          ? { kind: 'cap', colour: c.topColour }
          : has('chef-hat')
            ? { kind: 'beanie', colour: '#ffffff' }
            : undefined,
    beard: has('moustache') ? { kind: 'moustache', colour: c.hairColour } : undefined,
    top: {
      kind:
        {
          plain: has('bowtie') ? 'shirt' : 'tee',
          stripes: 'stripes',
          hoodie: 'hoodie',
          coat: grown ? 'cardigan' : 'coat',
          dungarees: 'dungarees',
        }[c.top] || 'tee',
      colour: c.topColour,
      second: '#fff6e6',
      shirt: '#fffaf0',
    },
    legs: { kind: grown ? 'trousers' : 'shorts', colour: c.legs, on: 'denim', socks: ['#ffffff', '#ffffff'] },
    shoes: '#f2f0ea',
    bow: '#3cb371',
    extras,
  });
}
// People the words bring in, with one thing that says at once who they are.
export const KNOWN = {
  teacher: {
    kid: false,
    look: {
      top: { kind: 'cardigan', colour: '#5f9e6e', shirt: '#fff6e6', on: 'knit' },
      extras: ['round-glasses', 'pencil'],
      hair: { style: 'bun', colour: '#8b8b96' },
      hat: undefined,
      beard: undefined,
    },
  },
  doctor: {
    kid: false,
    look: { top: { kind: 'coat', colour: '#f7fafc', shirt: '#7fc4e8', long: 0.6 }, extras: ['glasses', 'whistle'], hat: undefined },
  },
  king: {
    kid: false,
    lady: false,
    look: {
      hat: { kind: 'crown', colour: '#f2c23a' },
      top: { kind: 'coat', colour: '#b3202c', shirt: '#fff6e6', buttons: '#ffce45', long: 0.6 },
      extras: ['sash'],
      sash: 'KING',
      beard: { kind: 'brush', colour: '#8d8f99' },
    },
  },
  judge: {
    kid: false,
    look: {
      top: { kind: 'coat', colour: '#23262e', shirt: '#ffffff', long: 0.6 },
      extras: ['round-glasses'],
      hair: { style: 'curls', colour: '#f4f4f7' },
    },
  },
  lawyer: {
    kid: false,
    look: {
      top: { kind: 'blazer', colour: '#3b3f58', shirt: '#ffffff', buttons: '#e8c45a' },
      hair: { style: 'slick', colour: '#3b2418' },
      extras: ['glasses'],
      hat: undefined,
      beard: undefined,
    },
  },
  // He has seen everything, and he has time.
  oldman: {
    kid: false,
    lady: false,
    look: {
      top: { kind: 'cardigan', colour: '#8a6f52', shirt: '#fff6e6', on: 'knit' },
      hair: { style: 'short', colour: '#f4f4f7' },
      beard: { kind: 'brush', colour: '#f4f4f7' },
      extras: ['round-glasses'],
      hat: undefined,
    },
  },
  baker: {
    kid: false,
    lady: false,
    look: {
      hat: { kind: 'beanie', colour: '#ffffff' },
      top: { kind: 'shirt', colour: '#ffffff' },
      beard: { kind: 'moustache', colour: '#5a3a26' },
      extras: [],
    },
  },
  uncle: {
    kid: false,
    lady: false,
    look: {
      top: { kind: 'vest', colour: '#8a5a3c', shirt: '#f4d35e' },
      hat: { kind: 'cap', colour: '#5f7f52' },
      beard: { kind: 'moustache', colour: '#8b8b96' },
    },
  },
  cashier: {
    kid: false,
    look: {
      size: 1.06,
      tall: 1.1,
      wide: 0.96,
      belly: 0,
      skin: '#dfa678',
      face: { eyes: 'big', eyeSize: [46, 72], gap: 84, brow: '#2b1d18', lashes: true, mouthWide: 66 },
      hair: { style: 'ponytail', colour: '#2b1d18' },
      hat: { kind: 'cap', colour: '#2f9e5b' },
      top: { kind: 'shirt', colour: '#fff3d6' },
      print: { text: 'SLOW MART', ink: '#ffffff', size: [0.92, 0.24], y: 0.84 },
      legs: { kind: 'trousers', colour: '#3b3f58', on: 'denim' },
      shoes: '#f2f0ea',
      extras: ['apron', 'earrings'],
      beard: undefined,
    },
  },
  banker: {
    kid: false,
    look: {
      size: 1.08,
      tall: 1.16,
      wide: 0.96,
      belly: 0,
      skin: '#f0c39a',
      face: { eyes: 'big', eyeSize: [40, 62], gap: 82, brow: '#1c1c24', mouthWide: 60 },
      hair: { style: 'slick', colour: '#1c1c24' },
      top: { kind: 'blazer', colour: '#2b3350', shirt: '#ffffff', buttons: '#e8c45a' },
      legs: { kind: 'trousers', colour: '#2b3350', on: 'fabric', crease: true },
      shoes: '#14161c',
      shoe: 'smart',
      hat: undefined,
      beard: { kind: 'moustache', colour: '#1c1c24' },
      bow: '#c8261f',
      extras: ['round-glasses', 'bow'],
    },
  },
  driver: {
    kid: false,
    look: {
      size: 1.08,
      tall: 1.08,
      wide: 1.16,
      belly: 0.7,
      skin: '#c98a5c',
      face: { eyes: 'big', eyeSize: [42, 64], gap: 84, brow: '#8b8b96', browThick: 17, mouthWide: 78 },
      hair: { style: 'short', colour: '#8b8b96' },
      hat: { kind: 'driver', colour: '#2f5fae' },
      top: { kind: 'shirt', colour: '#a9cdf0', tie: ['#2f5fae', '#2f5fae'] },
      legs: { kind: 'trousers', colour: '#2b3350', on: 'fabric' },
      beard: { kind: 'brush', colour: '#a9abb5' },
      extras: [],
    },
  },
  man: { kid: false, lady: false, look: { beard: undefined } },
  woman: { kid: false, lady: true, look: { hair: { style: 'long', colour: '#7a4a2b' }, beard: undefined, hat: undefined } },
  aunt: { kid: false, lady: true, look: { hair: { style: 'bun', colour: '#c9562c' }, extras: ['pearls'], beard: undefined } },
  neighbour: { kid: false, look: {} },
  kid: { kid: true, look: { top: { kind: 'shirt', colour: '#f7f7f2' }, bow: '#3cb371', extras: ['bow'], hat: undefined } },
  girl: {
    kid: true,
    lady: true,
    look: { hair: { style: 'plaits', colour: '#c4381f' }, top: { kind: 'dungarees', colour: '#2f8fe0' }, hat: undefined },
  },
};
const number = (text) => [...text].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 9973, 7);
function peopleFor(story, facts) {
  const people = {};
  const striped = facts.some((f) => /\bin stripes\b|\bsocks?\b/i.test(f.text));
  const need = new Set(facts.flatMap((f) => f.who));
  for (const [id, c] of Object.entries(story.cast || {})) if (!CAST[id] && id !== 'narrator' && c?.skin) people[id] = dressed(id, c);
  for (const id of need)
    if (!CAST[id] && !people[id] && !BEASTS.includes(id)) {
      const known = KNOWN[id] || KNOWN.man;
      const base = neighbour(100 + (number(id + (story.title || '')) % 800), { kid: known.kid, lady: known.lady });
      people[id] = tidy({
        ...base,
        ...known.look,
        name: id,
        top:
          striped && id === 'man'
            ? { kind: 'stripes', colour: '#e94b3c', second: '#ffffff', sleeve: true }
            : { ...base.top, ...known.look.top },
        ...(id === 'man' && { tall: 1.24 }),
      });
    }
  for (let i = 0; i < 12; i += 1) people[`kid-${i + 1}`] = tidy(neighbour(300 + i * 7, { kid: true })); // kids for classrooms, crowds and rain
  if (facts.some((f) => f.moment?.what === 'grown'))
    for (let i = 0; i < 10; i += 1) {
      const base = neighbour(620 + i * 3, { kid: false });
      people[`grown-${i + 1}`] = tidy(
        striped
          ? {
              ...base,
              top: {
                kind: 'stripes',
                colour: pick(['#e94b3c', '#3aa0ff', '#23262e', '#5ac48a'], hash(i)),
                second: '#ffffff',
                sleeve: true,
              },
            }
          : { ...base, extras: ['glasses'] },
      );
    }
  return people;
}

// ---------- Where and when ----------
const STREETS = ['street', 'shops', 'crossing', 'park', 'school', 'street', 'shops', 'crossing'];
const FRONT = { home: 90, 'bus stop': 270, 'forty-one house': 270 };
const ROADS = ['street', 'shops', 'crossing'];
const FAMILY = ['mom', 'dad', 'grandma', 'uncle', 'aunt'];
function frameOf(name, inside) {
  const p = inside ? ROOMS[name] : OUTSIDE[name];
  const star = p.spots.star.at;
  const o = star.length > 2 ? [star[0], star[2]] : star;
  const turn = inside ? 0 : FRONT[name] || 0;
  const [c, s] = [Math.cos(turn * RAD), Math.sin(turn * RAD)];
  const at = (x, z) => {
    const q = [o[0] + x * c + z * s, o[1] - x * s + z * c];
    return (p.deck ? onDeck(...q) : q).map(round);
  };
  const height = (q) => (inside ? 0 : ground(q[0], q[1]));
  return {
    ...p,
    name,
    inside,
    turn,
    o,
    at,
    at3: (x, y, z) => {
      const q = at(x, z);
      return [q[0], round(y + height(q)), q[1]];
    },
    face: (deg) => (((deg + turn) % 360) + 360) % 360,
    height,
    road: !inside && ROADS.includes(name),
  };
}
// The same building from the inside and from the outside.
const WITHIN = { school: 'classroom', shops: 'shop', police: 'police', hospital: 'hospital', home: 'home', square: 'office' };
const OUTSIDE_OF = {
  classroom: 'school',
  canteen: 'school',
  hallway: 'school',
  gym: 'school',
  shop: 'shops',
  diner: 'shops',
  club: 'shops',
  police: 'police',
  hospital: 'hospital',
  office: 'square',
  home: 'home',
  kitchen: 'home',
  bedroom: 'home',
};
function settle(facts) {
  let now = null;
  let street = 0;
  let stayed = 0;
  const used = {};
  const n = facts.length;
  const order = ['morning', 'day', 'golden', 'dusk', 'night'];
  const next = () => {
    const name = STREETS[street % STREETS.length];
    street += 1;
    return { name, inside: false };
  };
  const same = (a, b) => a && b && a.name === b.name && a.inside === b.inside;
  const road = () => (now && !now.inside && ROADS.includes(now.name) ? now : { name: ROADS[street % ROADS.length], inside: false });
  let scenes = 0;
  let scene = -1;
  let light = 'morning';
  let said = null; // the last time of day in the text
  let met = null; // "It was the mayor." Whoever turned out to be here stays here.
  const always = facts
    .slice(0, 2)
    .map((f) => f.light)
    .find((l) => l && l !== 'rain');
  let away = false; // a rule about the night is a story at night
  let asleep = false; // "The whole town fell asleep." Out in the street nobody gets up again before somebody wakes them.
  const open = (w) => (w?.inside ? { name: OUTSIDE_OF[w.name] || 'street', inside: false } : w);
  return facts.map((f, i) => {
    let want =
      f.place &&
      (f.place.name === '*'
        ? now && !now.inside && !['square', 'forty-one house'].includes(now.name) && f.moment?.kind !== 'chase' && stayed < 5
          ? now
          : next()
        : f.place);
    const kind = f.moment?.kind;
    // A secret that somebody tells, or a building that belongs to somebody, is a quick look at somewhere else. After that the
    // story goes on where it was.
    if (f.aside || kind === 'owns') {
      const there = !want || (want.inside ? !ROOMS[want.name] : !OUTSIDE[want.name]) ? { name: 'street', inside: false } : want;
      if (kind === 'owns') light = f.light || light;
      return { place: there, light: f.light || (there.inside && light !== 'night' ? 'day' : light), scene: (scenes += 1) - 1, moved: true };
    }
    if (want?.name === 'outside') want = now?.inside ? open(now) : now || next();
    const family =
      f.who.find((id) => FAMILY.includes(id)) || (f.beasts.some((b) => b.kind === 'rabbit') && f.item === 'cabbage' && !f.place);
    if (f.here || kind === 'sleep') met = f.star;
    if (!want && (f.part || f.here)) want = now; // the second half of a line stays where the first half was, and so does a surprise
    // "At three o'clock, the whole classroom was ready." It is three o'clock in there.
    const rest = facts[i + 1]?.part && facts[i + 1].place;
    if (!want && rest && rest.name !== '*' && !f.star && !f.crowd && !f.beasts.length) want = rest;
    if (kind === 'door') want = { name: 'home', inside: false };
    else if (kind === 'ram')
      want = want?.inside ? want : WITHIN[want?.name] ? { name: WITHIN[want.name], inside: true } : { name: 'shop', inside: true };
    else if (kind === 'climb') want = { name: 'water tower', inside: false };
    else if (kind === 'stuck')
      want = now && !now.inside && ROADS.includes(now.name) ? now : { name: ROADS[street % ROADS.length], inside: false };
    else if (kind === 'drive') want = f.byHand ? want : { name: ROADS[street % ROADS.length], inside: false };
    else if (moonPlace(kind)) want = moonPlace(kind); // the crossing, because that is where the switch stands
    else if (kind === 'moon')
      want = [want, now].find((p) => p && !p.inside && (ROADS.includes(p.name) || ['park', 'square', 'water tower'].includes(p.name))) || {
        name: ROADS[street % 3],
        inside: false,
      };
    else if (['lights', 'bump'].includes(kind)) want = (want || now)?.inside ? next() : want || now;
    else if (kind === 'press') want = want || now;
    else if (AT_THE_COUNTER.has(kind)) want = want || (now?.inside && POSTS[now.name] ? now : { name: 'shop', inside: true });
    else if (['dry', 'stop-for', 'swerve'].includes(kind)) want = f.byHand ? want : road();
    else if (kind === 'trade') want = want || { name: 'home', inside: false };
    else if (kind === 'jail') want = want || { name: 'police', inside: true };
    else if (kind in SCENES) want = want || now;
    else if (!want && facts[i + 1]?.moment?.by === 'crowd')
      want = { name: 'square', inside: false }; // "Who is it?" And everybody points.
    else if (kind === 'bus') want = { name: 'bus stop', inside: false };
    else if (['wall', 'slow'].includes(kind))
      want = f.byHand ? want : { name: now?.name === 'street' && !now.inside ? 'crossing' : 'street', inside: false };
    else if (!want && kind === 'chase') want = next();
    else if (kind === 'launch' && want?.inside) want = open(want);
    else if (['launch', 'rain'].includes(kind) && !want && now?.inside) want = next();
    else if (kind === 'rain' && want?.inside) want = next();
    else if (kind === 'dive' && (want || now)?.inside && !want) want = { name: 'park', inside: false };
    const [last, then] = [facts[i - 1], facts[i + 1]];
    // "Then my grandma got out on the street. She said, "I'll walk."" She says that on the street, and not at home.
    const named = last?.place && last.place.name !== '*' && last.who.includes(family);
    if (!want && family && !named && !(now && ['home', 'kitchen', 'bedroom'].includes(now.name)))
      want = { name: used.home ? 'kitchen' : 'home', inside: true };
    // Somebody new who does something somewhere in the next line is there already. Whoever runs away starts from here.
    if (!want && f.star && !f.act.go && last && !last.who.includes(f.star) && then?.star === f.star && then.place?.name !== '*')
      want = then.place;
    if (!want && f.star === 'mayor' && met !== 'mayor' && !['square', 'office'].includes(now?.name))
      want = used.square ? { name: 'office', inside: true } : { name: 'square', inside: false };
    if (!want) want = now && !(stayed >= 7 && !f.quotes.length) ? now : next();
    if (
      want.name === 'water tower' &&
      ((kind && !['stare', 'climb', 'moon', 'press', 'grab', 'appear', 'crash', 'six-seven'].includes(kind)) ||
        (f.crowd && !f.crowd.none) ||
        f.act.go)
    )
      want = next();
    if (want.inside && !ROOMS[want.name]) want = { name: 'street', inside: false };
    if (!want.inside && !OUTSIDE[want.name]) want = next();
    const before = now;
    const moved = away || !same(want, now);
    away = false;
    if (moved) {
      scene = scenes;
      scenes += 1;
      stayed = 0;
      now = want;
      used[want.name] = (used[want.name] || 0) + 1;
    }
    stayed += 1;
    // The day goes by while the story does. The light only changes when the place does.
    const f1 = i / Math.max(1, n - 1);
    const base = order[f1 < 0.14 ? 0 : f1 < 0.42 ? 1 : f1 < 0.6 ? 2 : f1 < 0.78 ? 3 : 4];
    if (f.light) said = { light: f.light, i, lasts: /\b(one|that|the same) night\b/i.test(f.told) ? 16 : 8 }; // "One night, Kevin yawned."
    if (moved || f.light)
      light =
        f.light ||
        always ||
        (['dry', 'shriek', 'self-drive'].includes(kind) && light) || // still the same afternoon
        (said && i - said.i < said.lasts && said.light !== 'rain' ? said.light : null) ||
        (['night', 'dusk'].includes(light) && order.indexOf(base) < 3 && !moved ? light : base);
    if (kind === 'ram' && before) {
      now = before;
      away = true; // a quick look at somewhere else
    }
    if (kind === 'asleep') asleep = /\b(fell|fall|were|was) (fast )?asleep\b/i.test(f.told);
    else if (['morning', 'day'].includes(f.light) || /\b(woke|wakes?|got up|alarm)\b/i.test(f.told)) asleep = false;
    return { place: want, light, scene, moved, asleep: asleep && kind !== 'asleep' && !want.inside };
  });
}

// ---------- Life in the background ----------
const POOL = Array.from({ length: 40 }, (_, i) => `n${201 + i * 3}`);
const IDLE = ['stand', 'phone', 'stand', 'whisper', 'stand', 'folded', 'think', 'stand', 'point', 'drink'];
const QUIRKS = { runs: 'creep', lies: 'hold-breath', talks: 'hold-breath', breathes: 'hold-breath', moves: 'stiff' };

// Jokes that nobody mentions. Each one is used once. side: left (-1) or right (1) behind the star, where only one of them fits.
const GAGS = [
  {
    who: 'grandma',
    where: 'outside',
    play: (c) => {
      const [a, b] = [c.at(-7.5, -7.5), c.at(9, -7.5)];
      c.put('grandma', { at: a, face: c.face(90), do: 'walk', arms: 'hands-up', to: b, speed: 2.4, feel: 'sweet', look: 'nothing' });
      c.car({
        kind: 'hatch',
        tint: '#5ac48a',
        at: a,
        y: 3.35 + c.height(a),
        face: c.face(90),
        to: b,
        speed: 2.4,
        start: 0,
        as: 'grandmas-car',
      });
    },
  },
  {
    who: 'greg',
    where: 'outside',
    instead: 'slow',
    play: (c) => {
      const q = c.at3(3.7, 0, -4.4);
      c.put('greg', {
        at: c.at(4.9, -5.4),
        face: c.face(-50),
        do: 'write',
        hold: [
          { kind: 'tickets', hand: 'L' },
          { kind: 'pen', hand: 'R' },
        ],
        feel: 'stern',
        look: q,
      });
      c.thing('snail', { at: q, turn: c.face(60), size: 0.9, ticket: 'TOO\nFAST', ticketAt: 0.6 });
    },
  },
  {
    who: 'dave',
    where: 'any',
    side: 1,
    play: (c) => {
      c.put('dave', {
        at: c.back(3.9),
        face: c.face(-16),
        do: 'hold-up',
        hold: { kind: 'cardboard', hand: 'R', text: c.soon },
        feel: 'wise',
        look: 'camera',
      });
    },
  },
  {
    who: 'chad',
    where: 'any',
    side: -1,
    play: (c) => {
      c.put('chad', { at: c.back(-4), face: c.face(20), do: 'flex', feel: 'smug', look: 'nothing' });
    },
  },
  {
    who: 'dad',
    where: 'any',
    side: -1,
    play: (c) => {
      const q = c.back(-3.8);
      c.put('dad', { at: q, face: c.face(24), do: 'rain-money', hold: { kind: 'cash', hand: 'L' }, feel: 'proud', look: 'nothing' });
      c.effect('bills', {
        at: [q[0], 2.7, q[1]],
        from: 0,
        count: 26,
        spread: 2.4,
        rate: 11,
        up: 3,
        dir: [Math.sin(c.face(24) * RAD), 0, Math.cos(c.face(24) * RAD)],
      });
    },
  },
  {
    who: 'mike',
    where: 'any',
    side: 1,
    play: (c) => {
      c.put('mike', { at: c.back(3.7), face: c.face(150), do: 'wave', feel: 'happy', look: 'nothing' });
    },
  },
  {
    who: 'dog',
    where: 'outside',
    play: (c) => {
      c.animal({
        kind: 'dog',
        as: 'busy-dog',
        at: c.at(-6.5, -4.6),
        face: c.face(90),
        do: 'walk',
        to: c.at(9, -4.6),
        speed: 2.6,
        hold: { kind: 'briefcase', at: [0, -0.62, 0.34], size: 0.8 },
      });
    },
  },
  {
    who: 'mom',
    where: 'any',
    side: -1,
    play: (c) => {
      c.put('mom', { at: c.back(-3.9), face: c.face(28), do: 'stop', feel: 'stern', look: 'camera' });
    },
  },
  {
    who: 'pigeon',
    where: 'any',
    side: 1,
    play: (c) => {
      const q = c.back(3.4);
      for (let i = 0; i < 3; i += 1)
        c.animal({
          kind: 'pigeon',
          as: `queue-${i}`,
          at: [round(q[0] - i * 0.95 * Math.cos(c.f1.turn * RAD)), round(q[1] + i * 0.95 * Math.sin(c.f1.turn * RAD))],
          face: c.face(-90),
          do: 'stand',
        });
    },
  },
];

// ---------- One shot at a time ----------
const REST = {
  kevin: 'deadpan',
  mike: 'happy',
  mom: 'stern',
  dad: 'smile',
  grandma: 'sweet',
  mayor: 'smug',
  greg: 'stern',
  chad: 'smug',
  dave: 'wise',
};
const REACT = {
  kevin: ['shocked', null],
  mike: ['grin', 'shrug'],
  mom: ['stern', 'folded'],
  dad: ['worried', 'hands-on-head'],
  grandma: ['sweet', null],
  mayor: ['suspicious', null],
  greg: ['stern', 'write'],
  chad: ['smug', null],
  dave: ['wise', 'nod'],
};
const TRICK = {
  dance: 'dance',
  cheer: 'jump',
  faint: 'faint',
  trip: 'faint',
  slip: 'faint',
  rofl: 'faint',
  run: 'run',
  walk: 'walk',
  creep: 'walk',
  march: 'walk',
  stand: 'stand',
  'sky-fall': 'sky-fall',
  'look-up': 'look-up',
  sit: 'sit',
  slump: 'sleep',
  flinch: 'startled',
  gasp: 'startled',
  startled: 'startled',
  jump: 'jump',
  drive: 'drive',
  eat: 'peck',
  'chew-slowly': 'chew-slowly',
};
const NOISE = {
  goose: 'honk',
  pigeon: 'peck',
  rabbit: 'huss',
  dog: 'bark',
  cat: 'bark',
  cow: 'bark',
  snail: 'bark',
  stairs: 'bark',
  toilet: 'bark',
};
const WOODS = ['#8a5a3a', '#d9a86a', '#6f7f8f', '#a5532f']; // no two staircases are the same
// A thing to hold: its name, or everything the storeroom knows about it.
const heldAs = (o) => {
  if (typeof o === 'string') return { kind: o };
  const { what, way, words, index, end, count, wide, tall, out, ...look } = o;
  return { kind: what, ...look };
};
const TWO_HANDS = new Set([
  'clap',
  'write',
  'offer',
  'hands-on-head',
  'hands-up',
  'carry',
  'folded',
  'cheer',
  'six-seven',
  'pant',
  'shrug',
  'rain-money',
  'argue',
  'wail',
  'cower',
  'hands-on-hips',
  'cuffed',
  'run',
  'flinch',
  'hug',
  'beg',
  'row',
  'lean-in',
  'listen',
]);
const DOWN = new Set(['sit', 'slump', 'sky-fall', 'trip', 'slip', 'faint', 'lie-flat', 'lie-back', 'rofl', 'beg', 'row']); // off their feet
const HATTED = {
  mayor: { kind: 'tiny', colour: '#5a2d94' },
  king: { kind: 'crown', colour: '#f2c23a' },
  greg: { kind: 'police', colour: '#27324f' },
  doctor: { kind: 'cap', colour: '#ffffff' },
  teacher: { kind: 'party', colour: '#5f9e6e' },
  judge: { kind: 'hard', colour: '#23262e' },
  driver: { kind: 'driver', colour: '#27324f' },
  lawyer: { kind: 'hard', colour: '#3b3f58' },
};

class Shot {
  constructor({ f, place, story, facts, rate, again = 0 }) {
    this.before =
      facts
        .slice(Math.max(0, f.i - 3), f.i)
        .reverse()
        .map((x) => x.star)
        .find((id) => id && id !== f.star) || null;
    this.f = f;
    this.text = f.text;
    this.story = story;
    this.facts = facts;
    this.f1 = place;
    Object.assign(this, {
      at: place.at,
      at3: place.at3,
      face: place.face,
      inside: place.inside,
      road: place.road,
      floor: place.inside ? 0 : place.height(place.o),
      bed: place.spots.bed?.at,
    });
    this.out = { says: f.text, people: [], animals: [], things: [], cars: [], effects: [], sounds: [], crowds: [] };
    this.star = f.star;
    this.item = f.item || f.loot;
    this.cake = f.cake;
    this.chase = f.chase || { by: 'kevin', of: f.beasts[0]?.kind || 'mike' };
    this.words = f.words;
    const m = f.moment;
    this.word = wordTime(f.words, m?.at ?? f.key);
    this.last = wordTime(f.words, f.words.length - 1, true);
    this.rate = rate;
    this.again = again;
    this.seconds = saidIn(f.text, rate);
    this.beast = f.beasts[0]?.kind;
    this.r = dice(number(f.text) + f.i + again * 977);
    this.height = place.height;
    if (typeof this.word === 'number') this.word = '0.2';
    if (typeof this.last === 'number') this.last = 'end-0.8';
  }
  pick(list) {
    return pick(list, this.r());
  }
  // The first word from number n on that is not said before this many seconds have passed.
  beat(seconds, n = this.f.moment?.at ?? 0) {
    for (let i = Math.max(0, n); i < this.words.length; i += 1)
      if (saidIn(this.words.slice(0, i).join(''), this.rate) - 0.18 >= seconds) {
        const t = wordTime(this.words, i);
        return typeof t === 'number' ? '0.2' : t;
      }
    const late = seconds - this.seconds;
    return typeof this.last === 'string' && late > 0.02 && !this.last.startsWith('end') ? `${this.last}+${late.toFixed(2)}` : this.last;
  }
  // Where the switch stands on the deck of the water tower.
  post() {
    const q = this.f1.spots.switch?.at || this.at(2.4, 0.8);
    return [q[0], round(this.height(q)), q[1]];
  }
  get earlier() {
    return this.facts[this.f.i - 1];
  }
  isBeast(id) {
    return !!id && (BEASTS.includes(this.kindOf(id)) || !!this.f.mayorIs[id]);
  }
  kindOf(id) {
    return this.f.mayorIs[id] || String(id || '').replace(/-\d+$/, '');
  }
  canCarry(id) {
    return FURNITURE.has(this.kindOf(id));
  }
  many(id) {
    return this.f.beasts.some((b) => b.kind === id && b.many);
  }
  crowdOf(id) {
    return this.many(id);
  }
  has(id) {
    return this.out.people.some((p) => (p.as || p.who) === id) || this.out.animals.some((a) => (a.as || a.kind) === id);
  }
  back(x) {
    const deep = this.inside ? -2.4 : -4.8;
    const [a, b] = this.inside ? this.f1.standing[x > 0 ? 1 : 0] || this.f1.spots.third.at : this.at(x, deep);
    return [a, b];
  }
  hold(seconds, least) {
    this.out.hold = seconds;
    if (least) this.out.least = least;
  }
  thing(kind, o) {
    this.out.things.push({ kind, ...o });
  }
  effect(kind, o) {
    this.out.effects.push({ kind, ...o });
  }
  car(o) {
    this.out.cars.push(o);
  }
  sound(play, at, o = {}) {
    this.out.sounds.push({ play, at, ...o });
  }
  animal(o) {
    this.out.animals.push(o);
    return o;
  }
  find(sign, last = false) {
    const hits = [...this.words.keys()].filter((n) => sign.test(this.words[n].replace(/^["']/, '')));
    const n = last ? hits.at(-1) : hits[0];
    return n === undefined ? null : wordTime(this.words, n);
  }
  // Somebody, whether they are a person, a goose, or a mayor who is a goose.
  put(id, spec) {
    if (!id || this.has(spec.as || id)) return null;
    if (spec.room) {
      const { room, ...rest } = spec;
      spec = { ...rest, ...this.room(spec, room) };
    }
    if (!this.isBeast(id)) {
      const o = { who: id, ...spec };
      if (typeof o.face === 'string' && !this.known(o.face)) o.face = this.face(0);
      this.out.people.push(o);
      return o;
    }
    const kind = this.kindOf(id);
    const trick = (d) => (d === undefined ? undefined : TRICK[d] || (kind === 'rabbit' && d === 'pant' ? 'huss' : NOISE[kind]));
    const { feel, top, arms, blink, talk, since, steady, f, chew, ...o } = spec;
    const named = this.f.mayorIs[id];
    const acts = FURNITURE.has(kind);
    // It hangs from their mouth, so that the face stays free. Nobody on four legs reads the paper, or has what they only look at.
    if (LOW.has(kind) && o.hold && !this.f.loot) {
      const has = [o.hold].flat().map((h) => h.kind || h).find((it) => it in BY_THE_HANDLE);
      const size = has === 'ball' ? 0.42 : 0.6;
      if (has && !/\blook(s|ed)? at\b/i.test(this.f.text))
        o.hold = { kind: has, size, at: [0, round(-0.1 - size * BY_THE_HANDLE[has]), 0.56] };
      else delete o.hold;
    }
    return this.animal({
      kind,
      ...o,
      as: o.as || id,
      do: trick(o.do),
      ...(acts && { feel }),
      ...(talk && { talk }),
      ...(o.hold
        ? { hold: [o.hold].flat().map((h) => ({ size: 0.66, ...(typeof h === 'string' ? { kind: h } : h), hand: undefined })) }
        : {}),
      beats: (o.beats || [])
        .map(({ feel: mood, ease, ...b }) => ({ ...b, ...(b.do && { do: trick(b.do) }), ...(acts && mood && { feel: mood }) }))
        .filter((b) => b.do || b.to || b.look !== undefined || b.feel),
      ...(named && { hat: HATTED[id] || HATTED.mayor, size: kind === 'pigeon' ? 2.4 : 1.35 }),
    });
  }
  // Is this spot in a car, or in the way of one that drives?
  blocked(x, z, room = 0.7) {
    const near = (kind, at, turn) => inCar(x, z, kind, at, turn) > -room;
    if (!this.inside && PARKED.some(([kind, , a, b, face]) => near(kind, [a, b], face * RAD))) return true;
    return [...(this.wrecks || []), ...this.out.cars].some(({ kind = 'hatch', at, y = 0, face = 0, to, beats = [] }) => {
      if (y > 1.5 + this.height([x, z])) return false; // somebody carries it over their head
      if (near(kind, at, face * RAD)) return true;
      let here = at;
      return [to, ...beats.map((b) => b.to)].filter(Boolean).some((next) => {
        const [from, turn] = [here, Math.atan2(next[0] - here[0], next[1] - here[1])];
        here = next;
        const steps = Math.ceil(Math.hypot(next[0] - from[0], next[1] - from[1]) / 3);
        return Array.from({ length: steps }, (_, i) => (i + 1) / steps).some((n) =>
          near(kind, [from[0] + (next[0] - from[0]) * n, from[1] + (next[1] - from[1]) * n], turn),
        );
      });
    });
  }
  // Can somebody walk from here to there without going through a car?
  open([x, z], to) {
    const steps = Math.ceil(Math.hypot(to[0] - x, to[1] - z) / 1.2);
    return Array.from({ length: steps + 1 }, (_, i) => i / (steps || 1)).every(
      (n) => !this.blocked(x + (to[0] - x) * n, z + (to[1] - z) * n),
    );
  }
  // Everywhere somebody is during this shot: [x, z, how wide they are]. Those who walk are in more than one place.
  get taken() {
    return [...this.out.people, ...this.out.animals].flatMap(({ at, to, kind }) => {
      const [x, z] = at.length > 2 ? [at[0], at[2]] : at;
      const wide = FURNITURE.has(kind) ? 0.9 : 0;
      const steps = Array.isArray(to) && !Array.isArray(to[0]) ? Math.min(12, Math.ceil(Math.hypot(to[0] - x, to[1] - z) / 1.2)) : 0;
      return Array.from({ length: steps + 1 }, (_, i) =>
        steps ? [x + ((to[0] - x) * i) / steps, z + ((to[1] - z) * i) / steps, wide] : [x, z, wide],
      );
    });
  }
  // The nearest place where nobody stands yet, and no car. Somebody who walks gets a lane of their own.
  room({ at, to }, wide = 1.7) {
    const [c, s] = [Math.cos(this.f1.turn * RAD), Math.sin(this.f1.turn * RAD)];
    const { taken } = this;
    const [x0, z0] = at.length > 2 ? [at[0], at[2]] : at;
    const alone = (x, z, far) => taken.every((q) => Math.hypot(q[0] - x, q[1] - z) >= far + q[2]);
    const lane = (x, z) => {
      const [a, b] = [to[0] + x - x0, to[1] + z - z0];
      const steps = Math.ceil(Math.hypot(a - x, b - z) / 0.6) || 1;
      return (
        this.open([x, z], [a, b]) &&
        Array.from({ length: steps + 1 }, (_, i) => i / steps).every((n) => alone(x + (a - x) * n, z + (b - z) * n, 1.3))
      );
    };
    const free = to ? lane : (x, z) => alone(x, z, wide) && !this.blocked(x, z);
    for (const [a, b] of [
      [0, 0],
      ...(to
        ? [
            [0, 1.4],
            [0, -1.8],
            [0, 2.6],
            [0, 5.6],
            [0, 8],
          ]
        : []),
      [1.9, 0],
      [-1.9, 0],
      [1.6, -1.4],
      [-1.6, -1.4],
      [0, -2],
      [2.9, 0.4],
      [-2.9, 0.4],
      [3.6, -1],
      [-3.6, -1],
      [-5, 1],
      [5, 1],
    ]) {
      const [x, z] = [round(x0 + a * c + b * s), round(z0 - a * s + b * c)];
      if (free(x, z))
        return { at: at.length > 2 ? [x, at[1], z] : [x, z], ...(to && { to: [round(to[0] + x - x0), round(to[1] + z - z0)] }) };
    }
    return { at };
  }
  known(id) {
    return ['camera', 'nothing'].includes(id) || this.has(id) || this.will?.has(id);
  }
  extra(i, spec) {
    if (spec.at.length < 3 && this.blocked(...spec.at, 0.2)) return;
    this.out.people.push({ who: POOL[(this.f1.name.length * 5 + i) % POOL.length], as: `extra-${i}`, extra: true, ...spec });
  }
  // Whoever stands around: neighbours, a class, wedding guests.
  guests(count, { near = -2.4, young = this.f.crowd?.young, sides = false, ...more } = {}) {
    const p = this.f1;
    let spots;
    const { taken } = this;
    const far = more.go ? (more.speed ?? SPEED[[more.do].flat()[0]] ?? SPEED.walk) * (this.seconds + 0.6) : 0;
    const clear = (q) => taken.every((t) => Math.hypot(t[0] - q[0], t[1] - q[1]) > 1.35 + t[2]);
    const free = (q) =>
      clear(q) && (far ? this.open(q, [q[0] + more.go[0] * far, q[1] + more.go[1] * far]) : !this.blocked(...q));
    if (sides)
      spots = [
        [-4.3, -0.4],
        [4.4, -0.6],
        [-5.4, 1.2],
        [5.6, 1],
        [-3.9, 2.3],
        [4.6, 2.6],
        [-6.2, -1.6],
        [6.4, -1.8],
        [-6.8, 2.9],
        [7, 3.2],
      ].map(([x, z]) => this.at(x, z));
    else if (p.inside)
      spots = [
        ...p.standing,
        ...(p.standing.length < Math.min(6, count)
          ? ['third', 'second', 'boss', 'star'].map((id) => p.spots[id]?.at).filter((q) => q?.length === 2)
          : []),
      ];
    else {
      spots = [];
      for (let row = 0; spots.length < 60 && row < 9; row += 1)
        for (let n = 0; n < 6; n += 1) {
          const x = (n - 2.5) * 2.05 + (row % 2) * 0.9 + (this.r() - 0.5) * 0.5;
          spots.push(this.at(x, near - row * 1.75 + (this.r() - 0.5) * 0.5));
        }
    }
    const all = spots;
    spots = all.filter(free).slice(0, count);
    // There is no way out of here, or a wall behind them. They stay where they are, because nobody films an empty picture.
    if (far && !p.inside && !sides && spots.length < 4) {
      spots = all.filter((q) => clear(q) && !this.blocked(...q)).slice(0, count);
      more = { ...more, go: undefined, speed: undefined, ...(more.do === 'run' && { do: ['panic', 'scream', 'panic', 'cower'] }) };
    }
    const seated =
      p.inside && !sides
        ? p.seats.filter((s) => free(s.at.length > 2 ? [s.at[0], s.at[2]] : s.at)).slice(0, Math.max(0, count - spots.length))
        : [];
    const names = (from, n) =>
      Array.from({ length: n }, (_, i) =>
        young ? `kid-${((from + i) % 12) + 1}` : POOL[(from + i + this.f1.name.length * 5) % POOL.length],
      );
    const base = {
      do: 'stand',
      feel: 'calm',
      face: this.face(0),
      vary: 34,
      seed: 3,
      ...more,
      ...(more.face === 0 && { face: this.face(0), vary: 6 }),
    };
    if (spots.length) this.out.crowds.push({ of: names(0, spots.length), as: 'guests', spots, ...base });
    // Those who sit stay sitting, whatever their arms do.
    seated.forEach((s, i) =>
      this.out.people.push({
        who: names(spots.length + i, 1)[0],
        as: `seat-${i}`,
        extra: true,
        at: s.at,
        face: s.face,
        do: 'sit',
        o: { seat: s.seat, seed: i, skip: this.r() * 0.5 },
        arms: [more.arms || more.do || []]
          .flat()
          .filter((d) => ['six-seven', 'clap', 'wave', 'cheer', 'point', 'hands-up', 'salute'].includes(d))[0],
        feel: [more.feel || 'calm'].flat()[i % [more.feel || 'calm'].flat().length],
      }),
    );
  }
  // Everything that happened is still there in the next lines of the same scene: { people, things, cars } with their times in the past.
  leaves() {
    const past = (o) => {
      const { fly, stick, ...rest } = o;
      for (const key of Object.keys(rest))
        if ((/At$/.test(key) && rest[key] !== 99) || ['squash', 'alarm'].includes(key)) rest[key] = key === 'alarm' ? 0 : -5; // 99 is never
      return rest;
    };
    const stays = new Map();
    for (const p of this.out.people)
      if (!p.extra && p.do === 'sky-fall')
        stays.set(p.as || p.who, { at: p.at, face: p.face, do: 'sky-fall', o: { hit: -5, land: p.o.land } });
      else if (!p.extra && !p.to && !p.beats?.some((b) => b.to || b.do === 'dive')) stays.set(p.as || p.who, { at: p.at, face: p.face });
    for (const a of this.out.animals)
      if (!a.to && !a.beats?.some((b) => b.to)) stays.set(a.as, { at: a.at, face: a.face, ...(a.do === 'sky-fall' && { do: 'stand' }) });
    return {
      stays,
      things: this.out.things.filter((o) => !o.fly && o.kind !== 'brickwall').map(past),
      cars: this.out.cars.map(past),
      crowds: this.out.crowds.map(({ beats, ...x }) => ({ ...x, do: 'stand', feel: ['shocked', 'worried', 'deadpan'] })),
    };
  }
  // A place given by hand gets its mirror image as the second choice, for when a parked car or a tree is in the way.
  film(camera, flashes) {
    const turn = this.f1.turn * RAD;
    const flip = (q) => {
      const [x, z] = [q[0] - this.f1.o[0], q[2] - this.f1.o[1]];
      const right = x * Math.cos(turn) - z * Math.sin(turn);
      const near = x * Math.sin(turn) + z * Math.cos(turn);
      return this.at(-right, near).reduce((_, v, i, p) => (i ? [p[0], q[1], p[1]] : null), null);
    };
    if (camera.eye && !camera.or && !camera.fixed) {
      const far = (q, by) =>
        q ? [round(q[0] + (camera.aim[0] - q[0]) * by), round(q[1] + 1.2), round(q[2] + (camera.aim[2] - q[2]) * by)] : undefined;
      camera = {
        ...camera,
        or: [
          { eye: flip(camera.eye), ...(camera.eyeTo && { eyeTo: flip(camera.eyeTo) }) },
          { eye: far(camera.eye, 0.22), ...(camera.eyeTo && { eyeTo: far(camera.eyeTo, 0.22) }) },
        ],
      };
    }
    if (camera.fixed && camera.then) camera = { ...camera, then: camera.then.map((v) => (v.eye ? { fixed: true, ...v } : v)) };
    this.out.camera = camera;
    if (flashes?.length) this.out.flashes = flashes;
    return this.out;
  }
  // Who does what in the big moments.
  get others() {
    return this.with || this.f.who.filter((id) => id !== this.star && !['man', 'woman'].includes(id));
  }
  get falling() {
    const a = this.f.actors.find((x) => x.was === 'drop') || this.f.actors.find((x) => x.who !== 'kevin');
    return (
      a?.who ||
      (this.star && this.star !== 'kevin'
        ? this.star
        : /\bI (fell|landed|crashed|fall)\b/i.test(this.text)
          ? 'kevin'
          : this.f.crowd
            ? 'kid-3'
            : this.star || this.dropped || 'kid-3')
    );
  }
  // "Four thousand pigeons landed on the street." The animal in front of that word, and not the one that it lands on.
  get dropped() {
    const [before] = this.text.split(/\b(?:crash\w*|f[ae]ll\w*|land(?:s|ed)|drop(?:s|ped))\b/i);
    return this.f.beasts.find(({ kind }) => new RegExp(kind === 'goose' ? 'goose|geese' : kind, 'i').test(before))?.kind;
  }
  get thief() {
    const by = this.f.beasts.find((b) => b.kind !== 'rabbit')?.kind;
    return by || (this.star !== 'kevin' && this.star) || this.beast || 'goose';
  }
  get witness() {
    return this.f.beasts.find((b) => b.kind === 'rabbit' && b.kind !== this.thief)?.kind;
  }
  get prey() {
    return this.f.beasts[0]?.kind || this.story.beast || this.others[0] || null;
  }
  get driver() {
    return this.f.beasts[0] && (!this.star || this.star === 'kevin') ? this.f.beasts[0].kind : this.star || 'dad';
  }
  get opener() {
    return this.star || 'mom';
  }
  get lane() {
    const z = this.f1.name === 'hallway' ? null : 0.5;
    const w = this.f1.size?.[0] ?? 14;
    return z === null
      ? [
          [0, -11],
          [0, 6],
        ]
      : [
          [-w / 2 - this.f1.o[0] + 1.4, z],
          [w / 2 - this.f1.o[0] - 1.2, z],
        ];
  }
  drops() {
    const w = this.f.moment.what;
    const n = this.f.crowd?.count > 14 || w === 'kids' ? 11 : 9;
    if (w === 'feathers' || w === 'money') return [];
    return Array.from({ length: n }, (_, i) => (w === 'grown' ? `grown-${i + 1}` : w === 'kids' ? `kid-${i + 1}` : `${w}-${i + 1}`));
  }
  drop(id, i, spec) {
    this.put(id, spec);
  }
}

// The cameras for a quiet moment, for every job a picture can have. s: which side of the face (-1 or 1).
const VIEWS = {
  meet: (s) => [
    { size: 'full', side: 34 * s, up: 6, move: 'push', by: 0.12 },
    { size: 'full', side: -28 * s, up: -3, move: 'orbit', by: 13 },
    { size: 'medium', side: 26 * s, up: 9, move: 'slide', by: 0.4 },
    { size: 'full', side: 8 * s, up: 15, move: 'push', by: 0.16 },
    { size: 'medium', side: -38 * s, up: 3, move: 'push', by: 0.12 },
  ],
  act: (s) => [
    { size: 'full', side: -30 * s, up: 3, move: 'orbit', by: 16 },
    { size: 'medium', side: 22 * s, up: -5, move: 'push', by: 0.12 },
    { size: 'full', side: 46 * s, up: 8, move: 'slide', by: 0.5 },
    { size: 'medium', side: -16 * s, up: 7, move: 'orbit', by: 12 },
    { size: 'full', side: 10 * s, up: -7, move: 'rise', by: 0.14 },
  ],
  talk: (s) => [
    { size: 'close', side: 34 * s, up: 2, move: 'push', by: 0.07 },
    { size: 'medium', side: 46 * s, up: 5, move: 'slide', by: 0.25 },
    { size: 'close', side: 52 * s, up: -5, move: 'orbit', by: 8 },
    { size: 'tight', side: 28 * s, up: 1, move: 'push', by: 0.06 },
    { size: 'medium', side: 24 * s, up: 12, move: 'push', by: 0.08 },
  ],
  joke: (s) => [
    { size: 'tight', side: 9 * s, up: 2, move: 'push', by: 0.09 },
    { size: 'close', side: -20 * s, up: -8, move: 'push', by: 0.08 },
    { size: 'eyes', side: 5 * s, up: 0, move: 'push', by: 0.08 },
    { size: 'close', side: 30 * s, up: 9, move: 'orbit', by: 9 },
  ],
  beast: (s) => [
    { size: 'close', side: 22 * s, up: 0, move: 'push', by: 0.12 },
    { size: 'tight', side: -14 * s, up: -2, move: 'push', by: 0.1 },
    { size: 'close', side: 42 * s, up: 8, move: 'orbit', by: 12 },
  ],
  many: (s) => [
    { size: 'wide', side: 16 * s, up: 13, move: 'push', by: 0.14 },
    { size: 'wide', side: -24 * s, up: 5, move: 'orbit', by: 12 },
    { size: 'full', side: 12 * s, up: -4, move: 'pull', by: 0.2 },
  ],
};
const CLOSER = { wide: 'medium', full: 'close', medium: 'close', close: 'tight', tight: 'eyes', eyes: 'close' };

// The same view from closer by or further away. Close to a face, a sliding camera would push it out of the picture.
const SLIDE = { close: 0.2, tight: 0.12, eyes: 0.08 };
const sizedAs = (v, size) => ({
  ...v,
  size,
  ...(v.move === 'slide' && SLIDE[size] && { by: Math.sign(v.by) * Math.min(Math.abs(v.by), SLIDE[size]) }),
});

// The angle nobody has seen yet: not like the one before, and not used too often.
function angle(memory, role, on, s, r, { size, again = 0 } = {}) {
  const mark = (v) => `${v.size}|${Math.round(v.side / 22)}|${Math.round(v.up / 9)}`;
  const list = [...VIEWS[role](s), ...VIEWS[role](-s).map((v) => ({ ...v, far: 1 }))]
    .map((v) => (size ? sizedAs(v, size) : v))
    .map((v, i) => ({
      v: { on, ...v },
      cost:
        (memory.used.get(mark(v)) || 0) * 2 +
        (tooAlike(memory.last, { on, ...v }) ? 99 : 0) + // in a long story every angle was used often, and even then never this one
        (memory.last?.size === v.size ? 1.2 : 0) +
        (v.far ? 1.6 : 0) +
        i * 0.12 +
        r() * 0.5,
    }));
  list.sort((a, b) => a.cost - b.cost);
  const [chosen] = list.splice(again % list.length, 1);
  list.unshift(chosen);
  const { far, ...best } = chosen.v;
  memory.used.set(mark(best), (memory.used.get(mark(best)) || 0) + 1);
  memory.last = best;
  const rest = list.slice(1, 5).map((x) => ({ side: x.v.side, up: x.v.up, size: x.v.size }));
  return { ...best, or: rest };
}

// Everybody at once, from above their heads. Asked for another way, it looks from the other side, from low down or from the corner.
const OVER = [
  [-3, 3.4, 11, -1.6, 2.8, 9],
  [3.2, 5.4, 9.6, 1.8, 4.8, 8.2],
  [0.6, 1.4, 8.6, 0.3, 1.6, 7.2],
  [-5.4, 6.6, 8.6, -4, 5.8, 7.6],
];
const OVER_INSIDE = [
  [-3, 4.2, 8.5, -1.6, 3.8, 7.2],
  [3, 4.8, 7.8, 1.7, 4.3, 6.6],
  [0.6, 1.5, 7.4, 0.3, 1.7, 6.2],
  [-4, 5.2, 6.6, -3, 4.6, 5.8],
];
const SONS = [
  [-6.9, 7.2, 66.6, -3.6, 6, 65.8],
  [-1, 3, 60.5, 1.5, 3.2, 61.5],
  [-4.5, 11.5, 76, -2.5, 10, 74.5],
]; // the whole family in front of their house
function everybody(c, { size, again = 0 } = {}) {
  const [x, y, z, x2, y2, z2] = (c.inside ? OVER_INSIDE : OVER)[again % OVER.length];
  const aim = c.at3(0, 2.2, -2.5);
  return nearer({ eye: c.at3(x, y, z), aim, eyeTo: c.at3(x2, y2, z2), aimTo: aim, lens: 46 }, size);
}
// The same view from closer by, or from further off.
const DISTANCE = { eyes: 0.3, tight: 0.36, close: 0.48, medium: 0.66, full: 0.85, wide: 1.25 };
function nearer(camera, size, aim = camera.aim) {
  const f = DISTANCE[size];
  if (!f || !camera.eye || !Array.isArray(aim)) return camera;
  // Closer to what it looks at, but never under the ground.
  const to = (eye) => eye.map((v, i) => round(i === 1 ? Math.max(Math.min(v, 0.6), aim[i] + (v - aim[i]) * f) : aim[i] + (v - aim[i]) * f));
  return { ...camera, eye: to(camera.eye), ...(camera.eyeTo && { eyeTo: to(camera.eyeTo) }) };
}

const heading = (a, b) => (Math.atan2(b[0] - a[0], b[1] - a[1]) / RAD + 360) % 360;
const flat = (at) => (at.length > 2 ? [at[0], at[2]] : at);
const GESTURE = [
  [/\b(stop|don't|no\b|never)/i, 'stop'],
  [/\b(please|need|sorry|help)\b/i, 'offer'],
  [/\?/, 'shrug'],
  [/\b(you|that|he|she)\b/i, 'point'],
];

function quiet(c, scene, memory) {
  const { f } = c;
  const place = c.f1;
  const out = c.out;
  const star = f.star;
  const said = f.quotes[0];
  c.wrecks = scene.left?.cars; // what the lines before left in the street
  const names = ['star', 'second', 'third', 'boss'];
  const animal = star && c.isBeast(star) ? star : !star ? f.beasts[0]?.kind : null;
  const main = star || animal || null;
  // Everybody has a place in the room and keeps it while the scene lasts.
  const mine = [
    ...new Set([main, f.speaker, f.listener && said ? f.listener : null, ...f.who, ...f.beasts.map((b) => b.kind)].filter(Boolean)),
  ].filter((id) => id !== 'man' || id === main);
  for (const id of [...(scene.behind ? scene.left.stays : scene.spots).keys()])
    // nobody stands in front of the open door
    if (!mine.includes(id) && mine.length < (place.deck ? 1 : 4) && !(f.crowd && !c.isBeast(id)) && !(scene.asleep && id !== 'kevin'))
      mine.push(id);
  // A whole crowd of stairs needs all the room there is.
  const alone = FURNITURE.has(main) && c.many(main);
  const person = (id) => !c.isBeast(id) || f.mayorIs[id];
  const people = mine.filter((id) => person(id) && (!alone || f.who.includes(id))).slice(0, 4);
  const beasts = mine.filter((id) => !person(id)).slice(0, 2);
  c.will = new Set([...people, ...beasts]);
  const placed = [...people, ...beasts.filter((id) => FURNITURE.has(id))].sort((a, b) => (b === main) - (a === main)); // the star chooses first
  for (const id of placed)
    if (!scene.spots.has(id)) {
      const name = names.find((n) => ![...scene.spots.values()].includes(n)) || 'boss';
      scene.spots.set(id, name);
    }
  const placeOf = (id) => {
    const kept = scene.left?.stays.get(id);
    if (kept) return { at: kept.at, face: typeof kept.face === 'number' ? kept.face : c.face(0) };
    if (roof && id === main) return { at: roof, face: c.face(0) };
    if (id === perched) return { at: [post[0], round(post[1] + 2.62), post[2]], face: c.face(-24) };
    if (beasts.includes(id) && !FURNITURE.has(id)) {
      const n = beasts.indexOf(id);
      const near = main && main !== id && scene.spots.has(main) ? flat(place.spots[scene.spots.get(main)].at) : place.o;
      const q =
        main === id && !people.length
          ? place.o
          : [
              near[0] + (n ? -1.6 : 1.5) * Math.cos(place.turn * RAD) + 0.9 * Math.sin(place.turn * RAD),
              near[1] - (n ? -1.6 : 1.5) * Math.sin(place.turn * RAD) + 0.9 * Math.cos(place.turn * RAD),
            ];
      return { at: q.map(round), face: c.face(n ? 24 : -14) };
    }
    const s = place.spots[scene.spots.get(id)];
    return s || place.spots.star;
  };
  const post = place.deck && c.gadget && !f.loot ? c.post() : null;
  if (post) {
    c.thing('switch', { at: post, turn: place.spots.switch.face, post: true, text: c.label });
    if (f.perch) scene.perch = f.perch;
  }
  const perched = post && scene.perch;
  const act = f.act;
  const T = act.at !== undefined ? wordTime(f.words, act.at) : 0.12;
  const partner =
    said && f.listener && people.includes(f.listener) ? f.listener : said && f.listener && beasts.includes(f.listener) ? f.listener : null;
  const quoteAt = said ? [wordTime(f.words, said.from), wordTime(f.words, said.to, true)] : null;
  const pushy = /[!]/.test(said?.text || '');
  const seat = act.seat && place.inside ? (place.spots.boss.seat ? place.spots.boss : place.seats[0]) : null;
  const walk = () => {
    const [a, b] = c.inside
      ? [
          [-2.6, 0.4],
          [2.6, 0.4],
        ]
      : [
          [-4.4, 0.2],
          [5.6, 0.2],
        ];
    return { at: c.at(...a), face: c.face(90), to: c.at(...b) };
  };
  const rider = f.rider?.on === main && FURNITURE.has(main) ? f.rider.who : null;
  // "Stairs only work if you compliment them": the stairs are the star, and somebody else does what the line says.
  const doer = FURNITURE.has(main) && act.do && !act.go && !rider && !said ? people.find((id) => id !== 'greg') : null;
  c.doer = doer;
  const roof = f.roof && place.roof && main && !beasts.includes(main) && !said ? place.roof : null;

  for (const id of [...people].sort((a, b) => (scene.left?.stays.has(b) ? 1 : 0) - (scene.left?.stays.has(a) ? 1 : 0))) {
    const kept = scene.left?.stays.get(id);
    const spot = placeOf(id);
    const spec = { at: spot.at, face: spot.face, do: 'stand', feel: REST[id] || 'calm', look: 'camera', beats: [] };
    if (id === rider) continue;
    if (id === main) {
      if (partner) {
        spec.look = partner;
        spec.face = round(heading(flat(spot.at), flat(placeOf(partner).at)));
      } else if (beasts.length && !said) spec.look = beasts[0];
      if (said && id === f.speaker) {
        const gesture = act.do || GESTURE.find(([sign]) => sign.test(said.text))?.[1];
        spec.feel = REST[id] || 'calm';
        if (act.do === 'pant') {
          spec.do = 'pant';
          spec.o = { beats: act.beats.map((n) => wordTime(f.words, n)) };
          spec.feel = 'huss';
        } else if (gesture) spec.beats.push({ at: quoteAt[0], do: gesture, feel: act.feel || (pushy ? 'yell' : 'deadpan') });
        else spec.beats.push({ at: quoteAt[0], feel: act.feel || 'deadpan' });
        if (act.do !== 'pant' || !/huss/i.test(said.text)) spec.talk = [quoteAt];
        else spec.talk = act.beats.map((n) => [wordTime(f.words, n), wordTime(f.words, n, true)]);
      } else if (act.go && !f.crowd?.go) Object.assign(spec, walk(), { do: act.do, feel: act.feel || 'calm', look: undefined });
      else if (act.go) Object.assign(spec, { do: act.do, to: c.at(0, 26), face: c.face(0), feel: act.feel || 'calm', look: 'nothing' });
      else if (act.do) {
        const early = typeof T !== 'string' || act.at < 2 || ['sit', 'slump', 'offer'].includes(act.do);
        if (seat) Object.assign(spec, { at: seat.at, face: seat.face, do: 'sit', o: { seat: seat.seat } });
        else if (act.seat && early) Object.assign(spec, ON_THE_GROUND);
        else if (early) spec.do = act.do;
        else spec.beats.push({ at: T, do: act.do });
        if (act.feel) {
          if (early) spec.feel = act.feel;
          else spec.beats.push({ at: T, feel: act.feel });
        }
      } else if (act.feel) spec.feel = act.feel;
      if (post && f.item === 'switch') {
        spec.look = [post[0], post[1] + 1.8, post[2]];
        if (!said) spec.do = 'point';
        spec.face = c.face(30);
      }
      const held = act.hold || (f.item && !f.crowd && !(post && f.item === 'switch') ? f.item : null);
      if (held) {
        const list = [held].flat();
        spec.hold = list.map((kind, n) => ({ ...heldAs(kind), hand: n ? 'R' : list.length > 1 ? 'L' : 'R' }));
        const doing = spec.beats.find((b) => b.do)?.do || spec.do;
        if (list.length < 2 && TWO_HANDS.has(doing) && !['offer'].includes(doing)) spec.hold = undefined;
        else if (!act.do && spec.do === 'stand' && !said) spec.do = 'hold-up';
      }
    } else {
      const given = id === doer ? act : f.actors.find((a) => a.who === id);
      spec.look = main && c.will.has(main) ? main : 'camera';
      if (id === doer) spec.face = round(heading(flat(spot.at), flat(placeOf(main).at)));
      if (partner === id) {
        spec.face = round(heading(flat(spot.at), flat(placeOf(main).at)));
        const [feel, move] = REACT[id] || ['confused', null];
        spec.beats.push({ at: `${quoteAt[1]}+0.1`, feel, ...(move && move !== 'write' && { do: move }) });
      }
      if (given?.do && !['walk', 'run'].includes(given.do)) spec.do = given.do;
      if (given?.feel) spec.feel = given.feel;
      if (act.go && f.crowd?.go) Object.assign(spec, { do: act.do, at: c.at(-2, -1.6), to: c.at(-2, 24), face: c.face(0), feel: 'happy' });
    }
    if (f.act.arrest && id === main) {
      spec.do = 'cuffed';
      spec.feel = 'scared';
      if (!people.includes('greg') && main !== 'greg') {
        const p = c.at(-0.3, -1.25);
        c.put('greg', { at: p, face: c.face(12), do: 'cuffing', feel: 'stern', look: main });
      }
    }
    // Whoever landed in a cake says it from the cake.
    if (kept?.do) {
      if (scene.left.view) spec.face = kept.face; // nobody turns round in a bed
      spec.do = kept.do;
      spec.o = kept.o;
      delete spec.to;
      if (spec.hold && spec.hold.length > 1) delete spec.hold;
      spec.beats = spec.beats.map(({ do: gone, ...b }) => b).filter((b) => b.feel || b.look !== undefined);
    }
    if (!spec.beats.length) delete spec.beats;
    if (!c.has(id)) c.put(id, { ...spec, ...((spec.to || (!kept && !(seat && id === main))) && { room: 1.6 }) });
  }
  for (const id of beasts) {
    const many = c.many(id);
    const spot = placeOf(id);
    const acts = FURNITURE.has(id);
    const talks = f.speaker === id && !/\bhuss\b/i.test(said.text);
    const huss = f.speaker === id && !talks;
    const spec = {
      at: spot.at,
      face: spot.face,
      do: huss
        ? 'pant'
        : f.moment?.kind === 'stare' && id === 'rabbit'
          ? 'chew-slowly'
          : (id === main && f.hand?.does) || (LOW.has(id) && !said && ['sit', 'slump'].includes(act.do) ? act.do : 'stand'),
      look: huss || id === main ? 'camera' : main || 'camera',
    };
    if (huss) spec.o = { beats: (act.beats || [0]).map((n) => wordTime(f.words, n)) };
    if (talks) Object.assign(spec, { talk: [quoteAt], look: partner || 'camera' });
    // Behind the back of a person nobody would see that it talks.
    if (talks && LOW.has(c.kindOf(id))) Object.assign(spec, { look: 'camera', face: c.face(8) });
    const goes = id === main && !said && (act.go || rider);
    if (goes) Object.assign(spec, walk(), { do: act.go ? act.do : 'walk', look: undefined });
    if (acts) {
      // It turns to whoever it talks to, and shows what it thinks of what they say.
      const other = id === main ? partner : partner === id ? main : null;
      // Only half way, because they have their face on the front.
      if (other) {
        const turn = ((heading(flat(spot.at), flat(placeOf(other).at)) - spot.face + 540) % 360) - 180;
        Object.assign(spec, { look: other, ...(!scene.behind && { face: round(spot.face + turn * 0.45) }) });
      }
      const mood = act.feel === 'deadpan' ? 'suspicious' : act.feel;
      if (id === main) spec.feel = rider ? 'happy' : (f.quiet && scene.mood?.get(id)) || mood || (scene.mood?.get(id) ?? 'calm');
      else if (partner === id) {
        spec.feel = scene.mood?.get(id) ?? 'calm';
        const answer =
          act.feel === 'yell' ? 'shocked' : /\b(need|love|sorry|please|thank|miss)\b/i.test(said.text) ? 'sweet' : 'suspicious';
        spec.beats = [{ at: `${quoteAt[1]}+0.1`, feel: answer }];
      }
      scene.mood = new Map(scene.mood).set(id, spec.beats?.at(-1).feel || spec.feel);
    }
    if (!f.mayorIs[id] && (f.loot ? ['goose', 'pigeon', 'dog', 'cat', 'cow'].includes(c.kindOf(id)) : f.item && c.kindOf(id) === 'goose')) {
      spec.hold = { kind: f.loot || f.item, size: 0.66 };
      spec.look = undefined;
    } else if (LOW.has(c.kindOf(id)) && f.item in BY_THE_HANDLE && !said) spec.hold = f.item; // behind a cabbage nobody would see its face
    const free = acts || (id === main && scene.left?.cars?.length); // and nobody stands in the cars of the line before
    c.put(id, { ...spec, ...(free && !scene.left?.stays.has(id) && { room: 1.6 }) });
    if (many) {
      const wide = acts ? 1.6 : 1;
      const [x, z] = [spec.at[0], spec.at[1]];
      for (let i = 1; i < (acts ? 5 : 7); i += 1) {
        const a = i * 2.4;
        const [dx, dz] = [Math.cos(a) * (1.6 + 0.5 * i) * wide, -0.8 - Math.abs(Math.sin(a)) * (1 + 0.5 * i) * wide];
        c.put(id, {
          as: `${id}-${i}`,
          at: [round(x + dx), round(z + dz)],
          face: c.face(Math.round(c.r() * 80 - 40)),
          do: i % 3 ? 'stand' : 'peck',
          look: i % 2 ? 'camera' : undefined,
          ...(goes && { face: spec.face, do: spec.do, to: [round(spec.to[0] + dx), round(spec.to[1] + dz)], look: undefined }),
          ...(acts && { tint: WOODS[i % WOODS.length], feel: spec.feel }),
          ...(LOW.has(id) && spec.hold && { hold: spec.hold }),
        });
      }
    }
    if (rider) c.put(rider, { rides: id, at: spec.at, face: spec.face, do: 'cheer', feel: 'proud', look: 'camera', seat: 0 });
    // Whoever waits for the bus has packed.
    if (acts && place.name === 'bus stop' && id === main && !goes)
      c.thing('briefcase', { at: c.at3(flat(spot.at)[0] - place.o[0] > 0 ? -2 : 2, 0, 0.3), turn: c.face(24), size: 1.3 });
  }

  // The crowd does what the line says. Without one there are still neighbours with a life of their own.
  if (f.crowd?.sons)
    out.crowds.push({
      of: 'sons',
      as: 'sons',
      spots: [
        [14.6, 62.2],
        [14, 64.4],
        [14.8, 68],
        [14.3, 70.2],
        [16.2, 60],
        [16.8, 71.6],
        [16.8, 62.6],
        [17, 69.4],
        [18.4, 60.6],
        [18.2, 64.6],
        [18.6, 67.8],
        [18.6, 71.8],
        [15.2, 58],
        [15, 73.6],
        [16.4, 57.6],
        [16.6, 74.6],
        [19.8, 69.8],
        [19.9, 73.4],
        [17.4, 66.6],
        [21.2, 0.93, 60.6],
        [21, 0.93, 62.4],
        [21.3, 0.93, 64.4],
      ],
      do: ['cheer', 'dance', 'wave', 'jump'],
      feel: ['laugh', 'happy'],
      face: [245, 295],
      spread: 1.4,
    });
  else if (f.crowd) {
    // When nobody goes somewhere, they stand there. With both they would glide over the floor.
    const go = f.crowd.none || (c.inside && f.crowd.do === 'run') ? null : f.crowd.go;
    if (f.crowd.do === 'run' && !go)
      f.crowd = { ...f.crowd, do: ['panic', 'scream', 'panic', 'cower'], feel: ['panic', 'scream', 'scared'] };
    const quirk =
      f.crowd.none && Object.entries(QUIRKS).find(([w]) => new RegExp(`\\b(nobody|no one) (${w.slice(0, -1)})`, 'i').test(f.text))?.[1];
    const does =
      quirk ||
      (f.crowd.none
        ? ['shake-head', 'stand', 'folded', 'shake-head']
        : f.crowd.do === 'stand' || !f.crowd.do
          ? IDLE.slice(0, 5)
          : f.crowd.do === 'walk' && !go
            ? 'stand'
            : f.crowd.do);
    const count = Math.min(22, Math.max(9, f.crowd.count));
    // Whoever runs towards the camera begins so far away that they are still in the picture when the line ends.
    // The very last picture of a video stays a little longer.
    const away = go && f.crowd.away ? -1 : 1;
    const run = go && away > 0 && f.crowd.do === 'run' ? 3 - SPEED.run * (c.seconds + (f.i === c.facts.length - 1 ? 1.5 : 0.35)) : 9;
    // "Everybody ran back into the school." Behind them is a wall, except on a road, so they start close to us and take it slower.
    const wall = away < 0 && !c.inside && !ROADS.includes(place.name);
    c.guests(count, {
      near: wall ? 3.4 : Math.min(run, main || scene.spots.size ? -2.6 : 0.6),
      ...(wall && { speed: round(5.4 / (c.seconds + 0.35)) }),
      do: does,
      feel: f.crowd.none
        ? ['stern', 'worried', 'suspicious']
        : f.crowd.feel === 'happy'
          ? ['happy', 'laugh', 'happy']
          : f.crowd.feel || 'calm',
      ...(f.crowd.hold && { hold: { ...heldAs(f.crowd.hold), hand: 'R' } }),
      ...(f.crowd.o && { o: f.crowd.o }),
      ...(go || quirk === 'creep'
        ? {
            go: [away * Math.sin(place.turn * RAD), away * Math.cos(place.turn * RAD)],
            face: c.face(away > 0 ? 0 : 180),
            ...(quirk === 'creep' && { go: [Math.cos(place.turn * RAD), -Math.sin(place.turn * RAD)], face: c.face(90) }),
          }
        : { look: main || 'camera' }),
      spread: ['six-seven', 'hold-breath', 'salute'].includes(does) ? 0.05 : 1,
    });
  } else if (place.inside && ['home', 'kitchen', 'bedroom'].includes(place.name)) {
    const kin = ['dad', 'grandma', 'mom'].filter((id) => !people.includes(id) && !f.who.includes(id));
    const sits = place.seats.filter((q) =>
      people.every((id) => Math.hypot(flat(placeOf(id).at)[0] - flat(q.at)[0], flat(placeOf(id).at)[1] - flat(q.at)[1]) > 1.6),
    );
    if (sits.length && kin.length && place.name !== 'bedroom') {
      const q = sits[Math.min(1, sits.length - 1)];
      c.put(kin[0], {
        at: q.at,
        face: q.face,
        do: 'sit',
        o: { seat: q.seat },
        arms: kin[0] === 'dad' ? 'hold-up' : undefined,
        hold: kin[0] === 'dad' ? { kind: 'newspaper', hand: 'R' } : undefined,
        feel: REST[kin[0]],
        look: main || 'camera',
      });
    }
  } else if (!place.deck) {
    const rule = scene.rule;
    const n = c.inside ? 5 : 6;
    const list = [
      ...(place.inside ? place.standing : place.standing.filter((q) => Math.hypot(q[0] - place.o[0], q[1] - place.o[1]) > 3.4)),
    ].slice(0, n);
    const does = list.map((_, i) =>
      scene.asleep ? ['lie-back', 'lie-flat'][i % 2] : rule && i % 2 ? rule : IDLE[(i * 3 + place.name.length) % IDLE.length],
    );
    list.forEach((q, i) => {
      if (![...people].some((id) => Math.hypot(flat(placeOf(id).at)[0] - q[0], flat(placeOf(id).at)[1] - q[1]) < 1.5))
        c.extra(i, {
          at: q,
          face: Math.round(c.face(c.r() * 120 - 60)),
          do: does[i],
          feel: scene.asleep ? 'asleep' : 'calm',
          hold: does[i] === 'phone' ? 'phone' : does[i] === 'drink' ? 'cup' : undefined,
          look: scene.asleep ? 'nothing' : undefined,
        });
    });
    if (place.inside)
      place.seats
        .filter((s) =>
          people.every((id) => Math.hypot(flat(placeOf(id).at)[0] - flat(s.at)[0], flat(placeOf(id).at)[1] - flat(s.at)[1]) > 1.2),
        )
        .slice(0, 7)
        .forEach((s, i) => {
          if (seat === s) return;
          const young = ['classroom', 'canteen', 'gym'].includes(place.name);
          c.out.people.push({
            who: young ? `kid-${i + 1}` : POOL[(place.name.length * 5 + 9 + i) % POOL.length],
            as: `seat-${i}`,
            extra: true,
            at: s.at,
            face: s.face,
            do: 'sit',
            o: { seat: s.seat, seed: i },
            feel: i % 3 ? 'calm' : 'sleepy',
            look: i % 2 && main ? main : undefined,
          });
        });
  }

  if (scene.left) {
    for (const o of scene.left.things) c.out.things.push(o);
    for (const o of scene.left.cars) c.car(o);
    if (!f.crowd && scene.left.crowds.length) {
      const here = out.people.filter((p) => !p.extra).map((p) => flat(p.at));
      const free = (q) => here.every((k) => Math.hypot(k[0] - flat(q)[0], k[1] - flat(q)[1]) > 1.35);
      out.crowds.push(...scene.left.crowds.map((x) => (x.spots ? { ...x, spots: x.spots.filter(free) } : x)));
      out.people = out.people.filter((p) => !/^(extra|seat)-/.test(p.as || ''));
    }
  }

  // The camera.
  const row = out.crowds.findIndex((x) => x.as === 'guests');
  // From close by, one of them stands for all.
  const face =
    !main && row >= 0 && f.hand?.size && f.hand.size !== 'wide' ? `guests-${row}-${Math.min(2, out.crowds[row].spots.length - 1)}` : null;
  const on = main || face || (f.crowd ? null : people[0]);
  const body2 = act.do && !['nod', 'shake-head', 'think', 'whisper', 'sit', 'slump', 'shrug', 'stop'].includes(act.do);
  const role = !on
    ? 'many'
    : face || (f.hand?.does && beasts.includes(main))
      ? 'act'
      : !said && body2 && !act.go && main && !beasts.includes(main)
        ? 'act'
        : (animal || (main && beasts.includes(main))) && !FURNITURE.has(main)
          ? 'beast'
          : said
            ? 'talk'
            : f.moment?.kind === 'stare' || c.punch
              ? 'joke'
              : f.crowd && !f.crowd.sons
                ? 'many'
                : act.do
                  ? 'act'
                  : 'meet';
  const body = on && [...out.people, ...out.animals].find((p) => (p.as || p.who || p.kind) === on);
  const facing = typeof body?.face === 'number' ? body.face : c.face(0);
  let s = Math.sin((c.face(0) - facing) * RAD) >= 0 ? 1 : -1;
  if (Math.abs(Math.sin((c.face(0) - facing) * RAD)) < 0.35) s = c.r() < 0.5 ? -1 : 1;
  const seen = memory.last;
  let camera;
  const later = f.key > 1 ? wordTime(f.words, f.key) : null;
  const both = beasts.find((id) => FURNITURE.has(id) && id !== main); // somebody and the stairs, in one picture
  if (scene.behind === main && main) {
    // Straight through the open door.
    const from = (deg) => Math.round(c.face(deg));
    camera = {
      on: main,
      size: 'medium',
      from: from(7),
      up: 3,
      move: 'push',
      by: 0.12,
      or: [
        { from: from(12), up: 6 },
        { from: from(2), up: 4 },
      ],
    };
    camera.then = [
      { at: wordTime(f.words, said ? Math.max(said.from, said.to - 1) : f.key), in: 0.14, size: 'tight', from: from(6), up: 2 },
    ];
  } else if (roof) {
    // First the building, with somebody very small on top of it. Then close by.
    const [x, y, z] = roof;
    camera = {
      eye: [x - 5, y - 15, z + 35],
      aim: [x, y - 4, z],
      lens: 50,
      then: [{ at: later || 0.6, in: 0.2, on: main, size: 'full', from: Math.round(c.face(16)), up: -5 }],
    };
  } else if (alone && !act.go) {
    const aim = c.at3(0.4, 1.9, -2.2);
    camera = { eye: c.at3(3.6, 5, 11.4), aim, eyeTo: c.at3(2.2, 4.4, 9.8), aimTo: aim, lens: 44 };
  } else if (rider)
    camera = {
      on: rider,
      size: 'wide',
      from: Math.round(c.face(40)),
      up: 3,
      follow: true,
      move: 'orbit',
      by: 14,
      soft: 0.02,
      or: [{ from: Math.round(c.face(130)) }, { from: Math.round(c.face(62)), up: 9 }],
    };
  else if (f.crowd?.sons) {
    const [x, y, z, x2, y2, z2] = SONS[(f.hand?.again || 0) % SONS.length];
    camera = nearer({ eye: [x, y, z], aim: [18, 4.6, 66.1], eyeTo: [x2, y2, z2], aimTo: [18, 4.9, 66.1], lens: 53 }, f.hand?.size);
  } else if (!on) camera = everybody(c, f.hand);
  else if (f.crowd?.gift && !f.hand?.size)
    camera = { on, size: 'wide', from: c.face(-9), up: 8, move: 'push', by: 0.16, or: [{ from: c.face(16), up: 10 }] };
  else if (act.go && !said)
    camera = {
      on,
      size: 'full',
      from: Math.round(
        f.crowd?.go
          ? c.face([14, -20, 160][(f.hand?.again || 0) % 3])
          : c.face((FURNITURE.has(on) ? [54, 40, 64, 124] : [-26, 30, 152, 64])[((memory.used.size % 2) + (f.hand?.again || 0)) % 4]),
      ),
      // Whoever leads a crowd on foot is seen from above, or their own head hides everybody behind them.
      up: f.crowd?.go ? (act.do === 'walk' ? 26 : 12) : 5,
      tall: f.crowd?.go ? (act.do === 'walk' ? 9 : 10) : 6.8,
      follow: true,
      move: 'track',
      by: 0.08,
      soft: 0.02,
      ...(f.hand?.size && { size: f.hand.size, tall: undefined }),
    };
  else if (scene.left?.view?.who === on) {
    const { who, ...view } = scene.left.view; // somebody in a bed is seen from above
    camera = view;
  } else camera = angle(memory, role, on, s, c.r, f.hand);
  // What somebody holds up is in front of them, seen from the side of that hand. From the other side it leaves the picture.
  const shown = body?.do === 'hold-up' && [body.hold].flat()[0]?.hand;
  if (shown && camera.side !== undefined) {
    for (const v of [camera, ...camera.or]) if (Math.abs(v.side) > 15) v.side = Math.abs(v.side) * (shown === 'L' ? 1 : -1);
    // From that side it can be the view of the line before again.
    const other = tooAlike(seen, camera) ? camera.or.findIndex((v) => !tooAlike(seen, { on, ...v })) : -1;
    if (other >= 0) {
      const { side, up, size } = camera;
      Object.assign(camera, camera.or.splice(other, 1, { side, up, size })[0]);
    }
    memory.last = { ...memory.last, side: camera.side, up: camera.up, size: camera.size };
  }
  // A face that is painted on the front cannot be seen from the side.
  if (FURNITURE.has(camera.on) && camera.side !== undefined)
    for (const v of [camera, ...(camera.or || [])]) if (v.side !== undefined) v.side = Math.round(v.side * 0.6);
  if (camera.eye || act.go) memory.last = camera;
  // The camera runs along, so nobody in the background may stand where it comes to a stop.
  if (camera.follow && body?.to) {
    const way = [Math.sin(camera.from * RAD), Math.cos(camera.from * RAD)];
    out.people = out.people.filter((p) => {
      if (!p.extra) return true;
      const [x, z] = [flat(p.at)[0] - body.to[0], flat(p.at)[1] - body.to[1]];
      const near = Math.min(11, Math.max(0, x * way[0] + z * way[1]));
      return Math.hypot(x - near * way[0], z - near * way[1]) > 2.6;
    });
  }
  if (camera.size && !camera.follow && !camera.then && !f.hand?.size && !f.crowd?.gift) {
    const two = both &&
      !said &&
      people.includes(main) && { on: [main, both], size: 'full', tall: 9.6, from: Math.round(c.face(9 * s)), up: 4 };
    if (scene.fresh && !said && c.seconds > 1.25 && !(f.hand?.again % 2)) {
      const w = c.wideView();
      if (w)
        camera = { ...w, then: [{ at: later || 0.75, in: 0.2, ...(two || { on, size: 'medium', side: camera.side, up: camera.up }) }] };
    } else if (
      scene.fresh &&
      !said &&
      f.place &&
      BUILDINGS.includes(place.name) &&
      !c.isBeast(on) &&
      !act.do &&
      !f.hand?.size &&
      !(f.hand?.again % 2)
    )
      camera = c.wideView() || camera; // "My school has four floors": there it is
    else if (two && !f.hand?.size) camera = { ...two, move: 'push', by: 0.1, or: [{ from: Math.round(c.face(-14 * s)) }, { up: 12 }] };
    else if (partner && c.seconds > 1 && scene.whips < 3 && !c.isBeast(partner)) {
      scene.whips += 1;
      c.hold(0.62);
      const { who: lies, ...view } = scene.left?.view || {};
      camera.then = [
        { at: `${quoteAt[1]}+0.14`, in: 0.13, ...(lies === partner ? view : { on: partner, size: 'close', side: -14 * s, up: 2 }) },
      ];
    } else if (c.seconds > 2 && later)
      camera.then = [
        { at: later, in: 0.17, size: body2 ? 'medium' : CLOSER[camera.size], side: Math.round(camera.side * 0.6), up: camera.up },
      ];
    if (role === 'beast' && (f.loot ? on !== 'rabbit' : f.item && on === 'goose')) camera.side = camera.side < 0 ? -58 : 58;
  }
  if (['greg', 'chad'].includes(camera.on) && camera.size === 'eyes') camera.size = 'tight';
  for (const x of [...(camera.or || []), ...[camera.then || []].flat()])
    if (x.size === 'eyes' && ['greg', 'chad'].includes(x.on || camera.on)) x.size = 'tight'; // nobody can read a pair of sunglasses
  c.film(camera);
  if (act.sound)
    for (let i = 0; i < (act.times || 1); i += 1)
      c.sound(act.sound[0], typeof T === 'string' ? `${T}+${(0.05 + i * 0.19).toFixed(2)}` : T + i * 0.19, { gain: act.sound[1] });
  if (act.arrest) c.sound('siren', 0, { gain: -24, lasts: 'end', far: 0.6 });
  if (f.dark) {
    const n = f.words.findIndex((w) => /^(dark|black|see|light)/i.test(w));
    out.dark = { from: n > 0 ? wordTime(f.words, n) : 0.1, how: 0.76 };
    c.sound('switch', out.dark.from, { gain: -8, pitch: 0.8 });
    c.hold(0.7);
  }
  if (f.quiet) {
    out.ambience = [['wind', -14]];
    c.hold(0.7);
    c.sound('crickets', `${c.last}+0.02`, { gain: -16, lasts: 'end', in: 0.1, out: 0.05 });
  }
  return out;
}
Shot.prototype.wideView = function wideView() {
  const p = this.f1;
  if (p.inside) {
    const [w, d, h] = p.size;
    const [x, y, z] = [Math.min(w * 0.18, 3), Math.min(h * 0.66, 4.6), d / 2 + 2.6];
    return {
      eye: [round(x), round(y), round(z)],
      aim: [0, 2.2, -1.5],
      eyeTo: [round(x * 0.7), round(y * 0.95), round(z - 1)],
      aimTo: [0, 2.2, -1.5],
      lens: 56,
    };
  }
  const { eye, aim, lens } = p.wide;
  return { eye, aim, eyeTo: eye.map((v, i) => round(v + (aim[i] - v) * 0.07)), aimTo: aim, lens };
};

// ---------- What somebody chose by hand ----------
// Place and light count for the lines after it too, just like they do in the words. Everything else is for this line only.
const JUST_HERE = ['who', 'do', 'feel', 'hold', 'camera', 'moment', 'crowd', 'again'];
const isChanged = (line) => !!line.notes && JUST_HERE.some((key) => line.notes[key] !== undefined);
// Some big moments only work in some places. When somebody chooses another place, the moment makes way.
const OPEN = [...ROADS, 'park', 'square', 'school', 'police', 'hospital', 'home', 'bus stop'];
const ONLY = {
  door: ['home'],
  climb: ['water tower'],
  bus: ['bus stop'],
  drive: ROADS,
  wall: ROADS,
  slow: OPEN.filter((name) => name !== 'bus stop'), // the bench would hide half of it
  moon: [...ROADS, 'park', 'square', 'water tower'],
  lights: OPEN,
  bump: OPEN,
  launch: OPEN,
  rain: OPEN,
};
function setPlace(f, notes) {
  if (notes?.place) {
    const [name, inside] = PLACE[notes.place];
    Object.assign(f, { place: { name, inside }, byHand: true });
    if (ONLY[f.moment?.kind] && (inside || !ONLY[f.moment.kind].includes(name))) f.moment = null;
  }
  if (notes?.light) f.light = notes.light;
  return f;
}
// main: this is the part of the line where the big moment happens. there: who is around already.
const ON_THE_GROUND = { do: 'sky-fall', o: { hit: -5, land: 'sit' } };
function follow(f, { who, do: does, feel, hold, moment, crowd, camera, again = 0 }, main, there = 'kevin') {
  const out = { ...f, act: { ...f.act }, beasts: [...f.beasts], hand: { size: camera, again } };
  if (who && who !== f.star) {
    Object.assign(out, { star: who, actors: [], who: [who, ...f.who.filter((id) => id !== who && id !== f.star)] });
    if (f.speaker)
      Object.assign(out, {
        speaker: who,
        listener: f.listener === who ? [f.speaker, 'kevin', 'mike'].find((id) => id !== who) : f.listener,
      });
    if (f.chase) out.chase = { by: who, of: f.chase.of === who ? f.chase.by : f.chase.of };
    if (BEASTS.includes(who) && !f.beasts.some((b) => b.kind === who)) out.beasts.unshift({ kind: who, many: false });
  }
  if (does && !moment) out.moment = null;
  // A line about everybody is acted by everybody. One about nobody at all is acted by whoever is there.
  const together = !out.star && !f.beasts.length && f.crowd && crowd !== 0;
  if (!out.star && !together && !f.beasts.length) Object.assign(out, { star: there, who: [there, ...f.who.filter((id) => id !== there)] });
  const [, face, more = {}] = DOES[does] || [];
  if (together) {
    out.crowd = { ...f.crowd, ...((does || feel || hold) && { none: false }) };
    if (does)
      Object.assign(out.crowd, does === 'sit' ? ON_THE_GROUND : { do: does === 'cuffed' ? 'hands-up' : does, o: undefined }, {
        feel: face,
        go: !!more.go,
      });
    if (feel) out.crowd.feel = feel;
    if (hold || more.hold) out.crowd.hold = hold === 'none' ? undefined : hold || [more.hold].flat()[0];
  } else {
    if (does) {
      const beats = f.act.do === does ? f.act.beats : undefined;
      out.act = { do: does, feel: face, ...more, ...(does === 'pant' && { beats: beats || [0, 1, 2].filter((n) => n < f.words.length) }) };
      out.hand.does = does;
    }
    if (feel) out.act.feel = feel;
    if (hold) {
      out.item = hold === 'none' ? null : hold;
      out.act.hold = out.item || undefined;
    }
  }
  if (moment)
    out.moment =
      moment === 'none' || !main
        ? null
        : {
            at: f.key,
            ...(f.moment?.kind === moment ? f.moment : { kind: moment, ...(moment === 'rain' && { what: f.beasts[0]?.kind || 'kids' }) }),
          };
  if (crowd !== undefined) out.crowd = crowd ? { do: 'stand', feel: 'calm', ...(together && out.crowd), count: crowd } : null;
  return out;
}
// The big moments bring their own acting and cameras, so what was chosen is put in afterwards.
const starOf = (shot, f) =>
  [...shot.people, ...shot.animals].find((p) => (p.as || p.who || p.kind) === f.star) ||
  shot.people.find((p) => !p.extra) ||
  shot.animals[0];
function insist(shot, f, { feel, hold, crowd, camera, again }, staged) {
  const star = starOf(shot, f);
  if (star && feel) {
    star.feel = feel;
    star.beats = star.beats?.map(({ feel: before, ...beat }) => beat).filter((beat) => Object.keys(beat).length > 1);
  }
  if (star && hold) star.hold = hold === 'none' ? undefined : star.who ? [{ kind: hold, hand: 'R' }] : { kind: hold, size: 0.66 };
  if (crowd === 0) {
    shot.people = shot.people.filter((p) => !p.extra);
    shot.crowds = [];
  }
  if (!staged) return shot;
  if (crowd && !shot.crowds.length)
    shot.fact.c.guests(crowd, { sides: !shot.place, do: ['gasp', 'stand', 'point', 'whisper'], feel: ['shocked', 'worried', 'deadpan'] });
  else if (crowd)
    shot.crowds = shot.crowds.map((x) =>
      x.spots ? { ...x, spots: x.spots.slice(0, crowd), ...(Array.isArray(x.of) && { of: x.of.slice(0, crowd) }) } : { ...x, count: crowd },
    );
  const others = shot.camera.or || [];
  if (again && others.length) {
    const { or, ...now } = shot.camera;
    shot.camera = {
      ...now,
      ...others[(again - 1) % others.length],
      or: [{ eye: now.eye, eyeTo: now.eyeTo, side: now.side, up: now.up, size: now.size }],
    };
  }
  if (camera) {
    const { then, or, ...first } = shot.camera;
    const id = star && (star.as || star.who || star.kind);
    // A face is looked for anew. From further away it is the same view with more in it.
    const face = (side, up) => ({ on: id, size: camera, side, up });
    const near = ['eyes', 'tight', 'close'].includes(camera) && id;
    const sized = (v) =>
      !v.eye
        ? { ...sizedAs(v, camera), tall: undefined }
        : near
          ? { ...face(18, 2), at: v.at, in: v.in, move: 'push', by: 0.07 }
          : nearer(v, camera, v.aim || first.aim);
    // With a few views in one shot, the last one is what it is about.
    const steps = [then || []].flat();
    const others = near && (steps.at(-1) || first).eye ? [face(-24, 4), face(40, 5), face(-46, 3), face(4, -6)] : null;
    if (steps.length)
      shot.camera = { ...shot.camera, then: [...steps.slice(0, -1), { ...sized(steps.at(-1)), ...(others && { or: others }) }] };
    else shot.camera = { ...sized(first), or: others || or?.map(sized) };
  }
  return shot;
}
// Can everything that was chosen be seen? Another way of filming (again) shows as a difference with the first way.
function granted(shot, f, { who, feel, hold, again }, first) {
  const star = starOf(shot, f);
  const cast = [...shot.people, ...shot.animals];
  if (who && !cast.some((p) => [p.as, p.who, p.kind].includes(who))) return false;
  if ((feel || (hold && hold !== 'none')) && !star) return false;
  const seen = ({ people, animals, camera }) => JSON.stringify([people, animals, camera]);
  return !again || seen(shot) !== seen(first());
}

// ---------- The whole story ----------
const COURTESIES = ['dance', 'salute', 'clap', 'whisper', 'creep', 'hold-breath', 'six-seven', 'march', 'jump', 'wave', 'nod'];
const quietly = (f) =>
  !f.moment || f.moment.kind === 'stare' || (['appear', 'crash', 'door', 'dive', 'grab'].includes(f.moment.kind) && f.quotes.length > 0);

// One picture for every part of every line, in order. changed: the same for the lines that somebody changed by hand.
function shoot(story, lines, settings) {
  const facts = readStory({ scenes: lines, cast: story.cast }).map((f, i) =>
    setPlace({ ...f, line: lines[i].line, part: lines[i].part }, lines[i].notes),
  );
  facts.filter((f) => f.aside).forEach((f, i) => Object.assign(f, { name: `secret-${i + 1}` }));
  const mainPart = (line) => {
    const mine = facts.filter((f) => f.line === line);
    return (mine.find((f) => f.moment) || [...mine].sort((a, b) => b.words.length - a.words.length)[0]).i;
  };
  const name = story.title || facts[0].text;
  const rule =
    facts
      .slice(0, 3)
      .map((f) => f.act.do)
      .find((d) => COURTESIES.includes(d)) || null;
  // What a sign in the background can warn about.
  const nouns = facts
    .filter((f) => f.i > facts.length * 0.3 && f.moment)
    .map((f) => ({
      i: f.i,
      word: f.moment.kind === 'rain' ? f.moment.what : f.moment.kind === 'wall' ? 'a wall' : f.cake ? 'cake' : f.beasts[0]?.kind,
    }))
    .filter((x) => x.word);
  const gadget = facts.some((f) => f.item === 'switch');
  const label = /\bmoon\b/i.test(facts.map((f) => f.text).join(' ')) ? 'MOON' : 'ON / OFF';

  function picture(f, i, w, state) {
    const { memory, turns } = state;
    if (!state.scenes.has(w.scene)) state.scenes.set(w.scene, { id: w.scene, spots: new Map(), whips: 0, fresh: true, rule });
    const scene = state.scenes.get(w.scene);
    scene.asleep = w.asleep;
    state.scene = scene;
    const again = f.hand?.again || 0;
    const c = new Shot({
      f,
      place: frameOf(w.place.name, w.place.inside),
      facts,
      rate: settings.narrator.rate,
      again,
      story: {
        ...story,
        beast: facts
          .slice(0, i)
          .reverse()
          .find((x) => x.beasts.length)?.beasts[0].kind,
      },
    });
    const before = facts[i - 1];
    const soon = nouns.find((x) => x.i > i + 1);
    Object.assign(c, { scene, gadget, label, soon: soon ? `SOON:\n${soon.word.toUpperCase()}` : 'I TOLD\nYOU' });
    if (!f.moment && before?.moment?.kind === 'beg' && f.star === before.moment.of && f.act.feel)
      f.moment = { kind: 'answer', of: before.star };
    const next = facts[i + 1]?.moment;
    if (
      !f.moment &&
      f.star &&
      next?.kind === 'point-at' &&
      next.by === 'crowd' &&
      f.quotes.length &&
      f.words[f.quotes.at(-1).to].includes('?')
    )
      f.moment = { kind: 'ask', of: next.of };
    if (f.moment?.kind in SCENES && !possible(c)) f.moment = null; // not in this place, or not with these people
    const kind = f.moment?.kind;
    queue(c);
    c.punch = !f.quotes.length && f.words.length <= 5 && i > 0;
    if (c.punch && !(before.words.length > f.words.length + 3) && !f.quiet) c.punch = f.turn;

    if (kind === 'rain' && !c.drops().length) {
      f.crowd = { count: 14, do: 'look-up', feel: 'shocked' };
      c.effect('confetti', {
        from: 0,
        at: c.at3(0, 11, 0),
        count: 260,
        spread: 18,
        tints: f.moment.what === 'money' ? ['#8fd09a', '#6fb87c', '#cfe8c9'] : ['#ffffff', '#f1ede2', '#e4e6ea'],
      });
      quiet(c, scene, memory);
    } else if (quietly(f)) quiet(c, scene, memory);
    else {
      c.turn = (turns[kind] || 0) + again;
      turns[kind] = (turns[kind] || 0) + 1;
      (SCENES[kind] || STAGED[kind])(c);
      memory.last = c.out.camera;
      // Whoever was in it stays where they are for the next lines.
      if (['crash', 'appear', 'rain'].includes(kind) || f.behind) scene.left = c.leaves();
      if (f.behind) scene.behind = f.behind;
      const seat = (id) => {
        if ((!c.isBeast(id) || FURNITURE.has(id)) && !scene.spots.has(id) && scene.spots.size < 4)
          scene.spots.set(id, ['star', 'second', 'third', 'boss'][scene.spots.size]);
      };
      for (const id of scene.left?.stays.keys() || []) if (!/^(kid|grown)-/.test(id)) seat(id);
      if (kind === 'crash' && !scene.spots.size) scene.spots.set(c.falling, 'star');
      f.who.forEach(seat);
    }
    const { out } = c;
    decorate(c);
    rider(c);
    if (f.aside) {
      stamp(c);
      out.name = f.name; // a photo of this one can turn up later
    }
    Object.assign(out, {
      line: f.line,
      where: w.place.name,
      mood: out.mood || w.light,
      near: out.near || [Math.round(c.f1.o[0]), 0, Math.round(c.f1.o[1])],
      ...(w.place.inside && { place: w.place.name }),
      ...(kind && { moment: kind }),
      keys: [plainKey(f.words[f.key])].filter(Boolean),
    });
    scene.fresh = false;
    out.fact = { ...f, scene: w.scene, asleep: w.asleep, kind, big: !quietly(f) && kind !== 'six-seven', seconds: c.seconds, c };
    lamps(out, c, f, w, kind);
    return out;
  }

  const where = settle(facts);
  const state = { scenes: new Map(), scene: null, memory: { used: new Map(), last: null }, turns: {} };
  const changed = new Map();
  const shots = facts.map((f, i) => {
    if (isChanged(lines[i])) {
      const make = (notes) => {
        const there = state.scene?.id === where[i].scene ? [...state.scene.spots.keys()].find((id) => !BEASTS.includes(id)) : undefined;
        const mine = follow(f, notes, mainPart(f.line) === i, there);
        const shot = picture(mine, i, settle(facts.map((x, k) => (k === i ? mine : x)))[i], structuredClone(state));
        return insist(shot, mine, notes, !quietly(mine));
      };
      const { notes } = lines[i];
      let shot = make(notes);
      // A big moment without room for one of the wishes makes way for them.
      if (shot.fact.big && !notes.moment && !granted(shot, shot.fact, notes, () => make({ ...notes, again: undefined })))
        shot = make({ ...notes, moment: 'none' });
      changed.set(i, shot);
    }
    return picture(f, i, where[i], state);
  });
  // When the whole town answers in the next line, nobody else does.
  shots.forEach((s, i) => {
    if (shots[i + 1]?.fact.moment?.by === 'crowd') delete s.camera.then;
  });
  const everybody = [...facts, ...[...changed.values()].map((s) => s.fact)];
  const gags = [...GAGS.keys()].sort((a, b) => hash(a * 7.7 + number(name)) - hash(b * 7.7 + number(name)));
  return { shots, changed, people: peopleFor(story, everybody), gags };
}
// After dark a lamp travels with the camera, and a cold one behind everybody draws their outline.
function lamps(out, c, f, w, kind) {
  const dim = { golden: 0.9, dusk: 1.5, night: 1.2, rain: 0.8, snow: 0.6 }[out.mood];
  if (dim && !w.place.inside && kind !== 'bus') {
    out.fill = { power: dim, tint: out.mood === 'dusk' ? '#ffdcc0' : '#ffe6c8' };
    if (f.bright) {
      out.fill = { power: 2.4, tint: '#ffd6a0' };
      out.lights = [...(out.lights || []), { at: c.at3(-10, 8, 6), tint: '#ffa64d', power: 420, reach: 60 }];
    }
    if (out.mood !== 'golden')
      out.lights = [
        ...(out.lights || []),
        { at: c.f1.deck ? c.at3(-6, 4.5, 3) : c.at3(4.5, 5, -4.5), tint: '#8fb4ff', power: out.mood === 'night' ? 34 : 18, reach: 18 },
      ];
  } else if (w.place.inside && ['night', 'dusk'].includes(out.mood)) {
    out.fill = { power: 0.7, tint: '#ffe2bd' };
    if (out.lamps) out.lights = [...(out.lights || []), ...out.lamps]; // what a room switches on in the evening
  }
  delete out.lamps;
  // What falls from the sky, for the lights called rain and snow.
  if (['rain', 'snow'].includes(w.light) && !w.place.inside && kind !== 'bus') out.effects.push({ kind: w.light });
}
const plainKey = (w) => {
  const p = (w || '').replace(/[^\p{L}\p{N}'-]/gu, '');
  return p.length > 2 ? p.toLowerCase() : null;
};

// story: { title, cast, scenes: [{ narration, stage, notes }] }. Every shot of the plan says which scene it belongs to (line).
export function directTown(story, { settings: wanted } = {}) {
  const lines = linesFor(story);
  if (!lines.length) throw new Error('This story has no words yet.');
  const settings = {
    ...wanted,
    shots: { most: 25, ...wanted?.shots },
    jokes: { most: 6, ...wanted?.jokes },
    narrator: { rate: 1.1, pause: 0.27, ...wanted?.narrator },
  };
  const first = shoot(story, lines, settings);
  let { shots } = first;
  const told = joke(shots, first.gags);
  const joins = join(shots, settings.shots.most - 1);
  opening(shots);
  ending(shots);
  pace(shots, settings);
  if (first.changed.size) {
    // Lines that somebody changed become cuts of their own. All others stay exactly as they were, with the same pauses.
    const before = shots;
    const second = shoot(story, lines, settings);
    joke(second.shots, second.gags);
    joinAgain(second.shots, joins, second.changed);
    for (const [i, shot] of second.changed)
      if (told.has(i) && lines[i].notes.crowd !== 0 && fitsIn(shot, GAGS[told.get(i)])) play(shot, GAGS[told.get(i)]);
    shots = second.shots.map((shot, i) => second.changed.get(i) || shot);
    opening(shots);
    ending(shots);
    shots.forEach((shot, i) => {
      const mine = second.changed.has(i);
      if (!mine || shot.hold === undefined || before[i].hold === undefined) shot.hold = before[i].hold;
      if (!mine || (before[i].hold === undefined && !shot.fact.big)) shot.least = before[i].least;
    });
  }
  const jokes = pickJokes(shots, settings.jokes.most);
  const twist = Math.max(
    1,
    shots
      .map((s, i) => ({ i, good: i >= shots.length * 0.62 && (s.fact.turn || s.fact.big) }))
      .filter((x) => x.good)
      .at(-1)?.i + 1 || shots.length,
  );
  for (const s of shots) {
    delete s.fact;
    for (const key of ['people', 'animals', 'things', 'cars', 'effects', 'sounds', 'crowds', 'keys']) if (!s[key]?.length) delete s[key];
  }
  const seen = JSON.stringify(shots);
  return tidy({
    title: story.title || 'In this town',
    auto: true,
    scout: true,
    people: Object.fromEntries(Object.entries(first.people).filter(([id]) => seen.includes(`"${id}"`))),
    jokes,
    twist,
    shots,
  });
}

// One joke in the background of every wide enough picture, until they are used up. Gives back which joke is in which shot.
const sizeOf = (s) => (s.camera.eye ? 'wide' : s.camera.size);
function fitsIn(s, gag) {
  const { c, star, who, big, crowd, act, asleep } = s.fact;
  if (big || asleep || c.f1.deck || crowd || act.go || !['wide', 'full', 'medium'].includes(sizeOf(s))) return false;
  return !(gag.where === 'outside' && c.inside) && !who.includes(gag.who) && !c.has(gag.who) && star !== gag.who;
}
function play(s, gag) {
  const had = s.people.length;
  gag.play(s.fact.c);
  const now = s.people.slice(had).map((p) => flat(p.at));
  s.people = s.people.filter(
    (p, n) => n >= had || !p.extra || now.every((q) => Math.hypot(q[0] - flat(p.at)[0], q[1] - flat(p.at)[1]) > 1.7),
  );
}
function joke(shots, order) {
  // Somebody who already has a big moment of that kind doesn't do it again in the background.
  const left = order.filter((g) => !GAGS[g].instead || !shots.some((s) => s.fact.kind === GAGS[g].instead));
  const told = new Map();
  let last = -9;
  let where = null;
  let sides = new Set();
  shots.forEach((s, i) => {
    const place = `${s.place || ''} ${s.near}`;
    if (place !== where) sides = new Set();
    where = place;
    if (i - last < 2) return;
    const here = left.findIndex((g) => fitsIn(s, GAGS[g]) && !sides.has(GAGS[g].side));
    if (here < 0) return;
    const [g] = left.splice(here, 1);
    if (GAGS[g].side) sides.add(GAGS[g].side);
    play(s, GAGS[g]);
    told.set(i, g);
    last = i;
  });
  return told;
}
// Fewer cuts than lines: short lines in the same place are one take, and the camera moves instead of cutting. Gives back what was joined, in order.
function join(shots, most) {
  const joins = [];
  const tie = (a, b) => {
    joins.push([a, b]);
    together(shots, a, b);
  };
  const cuts = () => shots.filter((s) => !s.continues).length;
  const takeOf = (i) => {
    let a = i;
    while (shots[a].continues) a -= 1;
    let b = i;
    while (shots[b + 1]?.continues) b += 1;
    return [a, b];
  };
  const long = (a, b) => shots.slice(a, b + 1).reduce((n, s) => n + s.fact.seconds + (s.hold ?? 0.27), 0);
  const known = (a, b) => {
    const star = b.fact.star || b.camera.on;
    return (
      !star ||
      a.fact.line === b.fact.line ||
      [...a.people.filter((p) => !p.extra), ...a.animals].some((p) => (p.as || p.who || p.kind) === star)
    );
  }; // a new face deserves a cut of its own
  // So does somebody who has gone somewhere else, sat down, or has something else in their hands all of a sudden.
  const steady = (a, b) => {
    const hands = (p) => JSON.stringify([p.hold || []].flat().map((h) => h.kind || h));
    const old = new Map([...a.people, ...a.animals].map((p) => [p.as || p.who || p.kind, p]));
    return [...b.people, ...b.animals].every((p) => {
      const was = old.get(p.as || p.who || p.kind);
      if (!was || p.extra) return true;
      const [[x, z], [x0, z0]] = [flat(p.at), flat(was.at)];
      const near = Math.hypot(x - x0, z - z0) < (p.to || p.o?.seat !== was.o?.seat ? 0.3 : 2);
      return near && !was.to && (!p.hold || hands(p) === hands(was));
    });
  };
  // The cats that have the jobs of the dogs now are not in the picture of the dogs.
  const others = (i) =>
    shots[i].fact.beasts.some((b) => b.many && !shots[i - 1].animals.some((p) => p.kind === b.kind)) &&
    shots[i - 1].fact.beasts.length > 0;
  // Nobody looks away while the moon is talking. A scene that was made for its line says itself whether it goes on in the same take.
  const watched = (s) => ['moon', 'aloft'].includes(s.fact.kind) && !s.fact.moment.made;
  const same = (i) => shots[i].fact.scene === shots[i - 1].fact.scene;
  const fits = (i, strict) =>
    i &&
    !shots[i].fact.big &&
    !shots[i - 1].fact.big &&
    same(i) &&
    !others(i) &&
    shots[i].mood === shots[i - 1].mood &&
    !shots[i].fact.act.go &&
    !shots[i - 1].fact.act.go &&
    !shots[i].fact.crowd?.sons &&
    steady(shots[i - 1], shots[i]) &&
    (!strict || known(shots[i - 1], shots[i]));
  const cost = (i) => {
    const [a] = takeOf(i - 1);
    const [, b] = takeOf(i);
    return long(a, b) - (shots[i].fact.line === shots[i - 1].fact.line ? 3 : 0) + (b - a) * 0.8;
  };
  shots.forEach((s, i) => {
    if (!i || i === shots.length - 1 || !watched(s) || !watched(shots[i - 1]) || !same(i) || !steady(shots[i - 1], s)) return;
    const [a] = takeOf(i - 1);
    if (i - a > 2) return;
    s.continues = true;
    tie(a, i);
  });
  // Some moments are made to go on in one take: whoever just heard the secret faints, and so on.
  shots.forEach((s, i) => {
    if (!i || !s.fact.on || s.continues || !same(i) || s.mood !== shots[i - 1].mood) return;
    const [a] = takeOf(i - 1);
    if (long(a, i) > 10 || i - a > 3) return;
    s.continues = true;
    tie(a, i);
  });
  for (const [strict, lines, seconds] of [
    [true, 2, 7.4],
    [false, 2, 7.4],
    [false, 4, 9],
  ]) {
    let open = shots.map((s, i) => i).filter((i) => fits(i, strict));
    while (cuts() > most && open.length) {
      open = open.filter((i) => !shots[i].continues).sort((a, b) => cost(a) - cost(b));
      if (!open.length) break;
      const i = open.shift();
      const [a] = takeOf(i - 1);
      const [, b] = takeOf(i);
      if (long(a, b) > seconds || b - a > lines) continue;
      shots[i].continues = true;
      tie(a, b);
    }
  }
  // Still too many: after a crash or an explosion the camera stays, and the next line is about what is left of it.
  shots.forEach((s, i) => {
    if (cuts() <= most + 1 || !i || s.continues) return;
    const { fact, mood } = shots[i - 1];
    const loud = fact.kind === 'crash' || (fact.kind === 'launch' && !fact.star);
    if (!loud || s.fact.big || s.fact.act.go || s.fact.crowd?.sons || !same(i) || s.mood !== mood || !steady(shots[i - 1], s)) return;
    const [a] = takeOf(i - 1);
    const [, b] = takeOf(i);
    if (long(a, b) > 9) return;
    s.continues = true;
    tie(a, b);
  });
  return joins;
}
// The same joins once more, except around the lines that are cuts of their own now.
function joinAgain(shots, joins, alone) {
  for (const [a, b] of joins) {
    let from = a;
    for (let i = a; i <= b + 1; i += 1) {
      if (i <= b && !alone.has(i)) continue;
      if (i - from > 1) {
        for (let k = from + 1; k < i; k += 1) shots[k].continues = true;
        together(shots, from, i - 1);
      }
      from = i + 1;
    }
  }
}
// Somebody who only has something to do in a later line of a take. They are there from the start, and wait.
function waiting({ talk, beats, chew, blink, to, arrive, fly, slide, spin, alarm, ...rest }) {
  if (rest.appear !== undefined || fly?.hidden) return null; // nobody knows about this one yet
  const out = { ...rest };
  if (SPEED[out.do]) out.do = 'stand';
  for (const key of Object.keys(out)) if (/At$/.test(key)) out[key] = 99;
  // What they only get in that later line isn't in their hands yet, and what ends there goes on until then.
  if (out.hold) {
    const held = [out.hold].flat().filter((h) => h.from === undefined).map((h) => (h.until === undefined ? h : { ...h, until: 99 }));
    if (held.length) out.hold = held;
    else delete out.hold;
  }
  if (out.stick?.until !== undefined) out.stick = { ...out.stick, until: 99 };
  return out;
}
// What somebody had in their hands stays there in the next line, unless that line is about something else.
function carried(own, before, line) {
  const had = [before?.hold || []].flat().filter((h) => typeof h === 'string' || h.until === undefined);
  const fresh = [own.hold || []].flat().some((h) => h.from !== undefined); // they take something else out in this very line
  if (!had.length || fresh || (own.hold && line.item) || JSON.stringify([own.hold].flat()) === JSON.stringify(had)) return own;
  const busy = [own, ...(own.beats || [])].some((b) => TWO_HANDS.has(b.do) || TWO_HANDS.has(b.top) || TWO_HANDS.has(b.arms));
  if (busy && !own.hold) return own;
  const hold = had.map((h) => (typeof h === 'string' ? h : Object.fromEntries(Object.entries(h).filter(([key]) => key !== 'from'))));
  return { ...own, hold };
}
// Everybody and everything in one part of a take is in all of it, and the camera glides or snaps from one view to the next.
// Who has no part in a later line goes on with what they were doing: { began: 1 } means that it began one line earlier.
function together(shots, a, b) {
  const all = shots.slice(a, b + 1);
  const beasts = new Set(all.flatMap((s) => s.animals.map((p) => p.as || p.kind)));
  for (const s of all) s.people = s.people.filter((p) => !beasts.has(p.as || p.who)); // a mayor who turns out to be a goose is one all along
  const id = (p) => p.as || p.who || `${p.kind}|${p.at}`;
  for (const key of ['people', 'animals', 'things', 'cars', 'effects']) {
    const first = new Map();
    for (const s of all) for (const p of s[key]) if (!first.has(id(p))) first.set(id(p), p);
    all.forEach((s, n) => {
      const mine = new Map(s[key].map((p) => [id(p), p]));
      const past = new Map((n ? all[n - 1][key] : []).map((p) => [id(p), p]));
      s[key] = [...first]
        .map(([name, p]) => {
          const [own, before] = [mine.get(name), past.get(name)];
          const idle = own?.extra && !own.beats?.length && own.do === before?.do; // nobody turns round for no reason
          if (before && (!own || idle)) return { ...before, began: (before.began || 0) + 1 };
          if (own && (key === 'people' || key === 'animals')) {
            const still = before && (own.extra || DOWN.has(before.do)); // whoever sits only turns their head
            const at = before?.to ? own.at : before?.at || p.at; // whoever walked is where they went
            return carried({ ...own, at, ...(still && { face: before.face }) }, before, s.fact);
          }
          return own || (key === 'effects' ? null : waiting(p));
        })
        .filter(Boolean);
    });
  }
  // One light for the whole take: the fire of an explosion burns on, and a bright night begins with it.
  // A lamp that goes on in a later line is only there from that line on.
  const lights = (all[0].lights || []).map((l) => [l, 0]);
  const { from } = all[0].lights?.find((l) => l.from) || {};
  all.slice(1).forEach((s, n) => {
    for (const l of s.lights || [])
      if (lights.every(([old]) => String(old.at) !== String(l.at))) lights.push(l.from ? [l, n + 1] : [{ ...l, ...(from && { from }) }, 0]);
  });
  const { fill } = all.find((s) => s.fact.bright) || all[0];
  all.forEach((s, n) => {
    if (fill) s.fill = fill;
    const on = lights.filter(([, first]) => first <= n);
    if (on.length) s.lights = on.map(([l, first]) => (n > first && l.from ? { ...l, began: n - first } : l));
  });
  const known = all.flatMap((s) => s.people.filter((p) => !p.extra).map((p) => flat(p.at)));
  const since = all.findIndex((s) => s.crowds.length);
  const crowds = all[since]?.crowds.map((x) => {
    if (!x.spots) return x;
    const room = all[0].fact.big ? 2.6 : 1.6; // after the bang the camera goes close to one of them
    const spots = x.spots.filter((q) => known.every((k) => Math.hypot(k[0] - flat(q)[0], k[1] - flat(q)[1]) > room));
    return spots.length ? { ...x, spots, ...(Array.isArray(x.of) && { of: x.of.slice(0, spots.length) }) } : x;
  });
  if (crowds) {
    const full = crowds.flatMap((x) => x.spots || []).map(flat);
    for (const s of all) {
      s.crowds = crowds.map((x) => (since < all.indexOf(s) ? { ...x, began: all.indexOf(s) - since } : x));
      s.people = s.people.filter((p) => !p.extra || full.every((q) => Math.hypot(q[0] - flat(p.at)[0], q[1] - flat(p.at)[1]) > 1.4));
    }
  }
  for (const s of all)
    // A neighbour makes room for whoever has something to do.
    s.people = s.people.filter((p) => !p.extra || known.every((k) => Math.hypot(k[0] - flat(p.at)[0], k[1] - flat(p.at)[1]) > 1.5));
  for (const s of all.slice(1))
    if (s.camera.size) {
      const { then, or, move, by, ...view } = s.camera;
      s.camera = { then: [{ at: 0.02, in: view.on === all[0].camera.on ? 0.34 : 0.17, ...view }, ...[then || []].flat()], soft: 0.03 };
    } else if (s.camera.eye && s !== all[0]) {
      const { then, or, ...view } = s.camera;
      const [star] = [all[0].camera.on].flat();
      if (star && !view.see && !view.focus) view.see = [star]; // the camera that goes back keeps an eye on their face
      s.camera = { then: [{ at: 0.02, in: 0.4, ...view }, ...[then || []].flat()] };
    }
}
// The first second: down from the sky, straight to whoever this is about. The last one goes back up, so the video starts again by itself.
const SKY = { eye: [-46, 62, 96], aim: [0, 6, 8], lens: 48 };
function opening(shots) {
  const [s] = shots;
  if (s.fact.big) return;
  const c = s.fact.c;
  const inside = !!s.place;
  if (inside) return;
  const main = s.camera.on || s.camera.then?.[0]?.on || s.fact.star;
  const later = s.camera.then?.[0];
  const near =
    main && !Array.isArray(main)
      ? { on: main, size: 'full', side: s.camera.side ?? later?.side ?? 20, up: 5 }
      : { eye: c.at3(-3, 3.4, 11), aim: c.at3(0, 2.2, -2.5), lens: 46 };
  s.camera = {
    ...SKY,
    soft: 0,
    hand: 0,
    then: [
      { at: 0.05, in: 0.62, ease: 'glide', ...near },
      ...(s.fact.seconds > 1.7 && main
        ? [
            {
              at: s.fact.key > 3 ? wordTime(s.fact.words, s.fact.key) : 1.5,
              in: 0.18,
              ...(c.doer
                ? {
                    on: [c.doer, main],
                    size: 'full',
                    tall: 9.6,
                    from: Math.round(c.face(8)),
                    up: 3,
                    or: [{ from: Math.round(c.face(-12)) }, { from: Math.round(c.face(20)), up: 9 }],
                  }
                : { on: main, size: 'close', side: 14, up: 2 }),
            },
          ]
        : []),
    ],
  };
  s.reach = 60;
  s.sounds.push({ play: 'whoosh-low', at: 0.02, gain: -8 });
  s.loops = true;
}
function ending(shots) {
  const s = shots.at(-1);
  s.hold = Math.max(s.hold ?? 0, 1.05);
  if (s.place || !shots[0].loops) {
    delete shots[0].loops;
    return;
  }
  delete shots[0].loops;
  const then = [s.camera.then || []].flat();
  s.camera = { ...s.camera, then: [...then, { at: 'end-0.42', in: 0.42, ease: 'glide', ...SKY, soft: 0 }] };
  s.sounds.push({ play: 'whoosh-low', at: 'end-0.4', gain: -10 });
}
// Pauses before and after the jokes, as long as the length of the episode allows.
function pace(shots, settings) {
  const ideal = settings?.length?.ideal ?? 70;
  const pause = settings?.narrator?.pause ?? 0.27;
  shots.forEach((s, i) => {
    const next = shots[i + 1]?.fact;
    const same = next && next.line === s.fact.line;
    const stop = /[.!?]["”]?$/.test(s.says);
    if (!stop) {
      delete s.hold;
      if (!s.fact.big) delete s.least;
      return;
    }
    if (s.hold === undefined) s.hold = same ? 0.2 : next?.c.punch || next?.turn ? 0.46 : pause;
  });
  const total = () =>
    shots.reduce(
      (n, s) => n + s.fact.seconds + (/[.!?]["”]?$/.test(s.says) ? Math.max(s.hold ?? pause, (s.least ?? 0) - s.fact.seconds) : 0),
      0,
    );
  const long = total();
  const spare = shots.filter((s) => s.hold !== undefined);
  const sum = spare.reduce((n, s) => n + s.hold, 0);
  if (sum > 0) {
    const f = Math.min(1.35, Math.max(0.7, (sum + ideal - long) / sum));
    for (const s of spare) s.hold = Math.round(Math.max(0.14, s.hold * f) * 100) / 100;
  }
}
function pickJokes(shots, parts) {
  const good = shots.map((s, i) => ({
    i,
    v: (s.fact.big ? 2 : 0) + (s.fact.quotes.length ? 1.2 : 0) + (s.fact.c.punch ? 1.4 : 0) + (s.fact.quiet ? 0.8 : 0) + hash(i) * 0.4,
  }));
  const out = [];
  for (let p = 0; p < parts; p += 1) {
    const mine = good.filter((g) => Math.floor((g.i / shots.length) * parts) === p).sort((a, b) => b.v - a.v)[0];
    if (mine) out.push(mine.i + 1);
  }
  return out;
}
