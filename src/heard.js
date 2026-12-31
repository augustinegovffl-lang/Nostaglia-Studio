// What is heard in a planned scene besides the voice: recordings of real things, in the place of the sound that the video model makes up.
// That one clicks and hisses, and nobody knows beforehand where. The recordings lie in town/sounds, and all of them were given away by
// their makers, see library.json there. A sound that nobody recorded stays the one of the clip, only quiet.
import path from 'node:path';
import { decode, library, loudness, RATE, SOUNDS } from './mix.js';
import { NOISE } from './production/words.js';
import { dull } from './recorded.js';

let kept = null;
const known = () => (kept ??= library());
export const inWords = (names) => names.map((name) => known()[name]?.what).filter(Boolean); // "a wall clock ticks"

// ---------- Which recording fits ----------
const any = (words) => new RegExp(`\\b(?:${words})\\b`, 'i');
const GLASS = 'glass(?:es)?|vases?|windows?|mirrors?|bottles?|jars?|mugs?|cups?|(?:light ?)?bulbs?|panes?|globes?|lamps?';
const DISHES = 'plates?|dish(?:es)?|crockery|bowls?|saucers?|teacups?|cutlery|spoons?|forks?';
const METAL = 'metal|tin|cans?|bins?|buckets?|tools?|pipes?|chains?';
const BREAKS = 'shatter\\w*|breaks?|breaking|smash\\w*|splinter\\w*|bursts?|crash\\w*';
const TOUCHES = 'clinks?|clinking|chinks?|tinkl\\w*|clatter\\w*|rattl\\w*|clang\\w*|clank\\w*';
const SLIDES = 'slides?|sliding|scrap\\w*|drags?|dragging|pushe?s?|pushed|pushing';
const STEPS = '(?:foot)?steps?|footfalls?|walks?|walking|feet';
const LAUGHS = 'laugh\\w*|giggl\\w*|chuckl\\w*';
const CARS = 'cars?|vans?|trucks?|jeeps?|engines?|motors?';
// Whose voice it is. A man must never sigh with the voice of a woman, so "any" is only there where nobody can tell.
const WHO = {
  child: any('child|kid|boy|girl|toddler|baby|son|daughter'),
  woman: any('wom[ae]n|lady|ladies|mother|mom|mum|grandma\\w*|grandmother|granny|aunt|queen|wife|witch|she|her|hers'),
  man: any('m[ae]n|father|dad|grandpa\\w*|grandfather|uncle|king|husband|guy|wizard|he|his|him'),
};
// The words for the sound count first, then what happens in the scene, then who is in it. What names two of them says nothing.
const whose = (...texts) => texts.map((text) => Object.keys(WHO).filter((k) => WHO[k].test(text))).find((found) => found.length === 1)?.[0] ?? 'any';
// [the word for the sound, the recordings], or [the thing that sounds, the word for its sound, the recordings]. In one part of a sentence the
// first line that fits counts, so the special ones stand before the usual ones. Of several recordings, every scene takes another one.
const LIST = [
  [GLASS, BREAKS, 'glass-1 glass-3 glass-2'], [DISHES, BREAKS, 'glass-2'], [GLASS, SLIDES, 'slide-glass'],
  [DISHES, `${TOUCHES}|stack\\w*|puts?|sets?|placed?`, 'dishes'], [`${GLASS}|toast`, TOUCHES, 'clink'], ['chains?', TOUCHES, 'keys'], [METAL, `${BREAKS}|${TOUCHES}|falls?`, 'metal-smash'],
  ['thunder\\w*|lightning', 'thunder'],
  ['heavy|heavily|hard|storm\\w*|pouring|lash\\w*|hammer\\w*|pound\\w*', 'rain|raining|downpour|rainstorm', 'rain-heavy'], ['rain|rains|raining|rainfall|raindrops?|drizzl\\w*', 'rain-soft'],
  ['leaves|leaf|foliage', STEPS, 'steps-leaves'], ['leaves|leaf|trees?|foliage|branches', 'rustl\\w*|swish\\w*|wind|breeze', 'leaves'],
  ['strong|howl\\w*|storm\\w*|roar\\w*|loud|heavy', 'winds?|gusts?', 'wind'], ['winds?|breeze|gusts?', 'wind-soft'], ['storms?|gales?|blizzards?|hurricanes?', 'wind'],
  ['laps?|lapping', 'water-lap'], ['water|waves?|boat|hull', 'slosh\\w*|slaps?|slapping', 'water-lap'], ['waves?|surf|the sea|ocean', 'waves'], ['brook|creek|babbl\\w*|streams?|river', 'stream'],
  ['toilets?|flush(?:es|ing)?', 'toilet'], ['drips?|dripping|drops? of water|water ?drops?', 'drip'], ['taps?|faucets?|sinks?', 'water|runs?|running', 'tap'], ['pours?|pouring', 'pour'],
  ['big|heavy|loud|huge|jumps?|falls?', 'splash\\w*', 'splash-1 splash-3'], ['splash\\w*|plops?', 'splash-2'],
  ['doors?|gates?|hinges?|lids?|cupboards?', 'creak\\w*|squeak\\w*|groan\\w*', 'creak-door'], ['creak\\w*', 'creak-wood'], ['drawers?', 'drawer'],
  // When the words count the knocks, exactly so many are heard, because a story can depend on it.
  ['(?:one|a single|single) knock|knocks? once', 'knock-one'], ['two knocks|knocks? (?:twice|two times)', 'knock-two'], ['three knocks|knocks? three times', 'knock-three'],
  ['doors?|gates?', 'slam\\w*|bangs?|shuts?|closes?', 'door-slam'], ['knocks?|knocking', 'knock'], ['doors?|locks?', 'opens?|opening|unlock\\w*|clicks?', 'door-open'],
  ['snow', STEPS, 'steps-snow'], ['stairs|staircase', STEPS, 'steps-stairs'], ['stone|streets?|concrete|pavement|sidewalk|asphalt|tiles?|hallway|corridor', STEPS, 'steps-street'],
  ['dirt|gravel|path|track|ground|sand|grass', STEPS, 'steps-dirt'], ['(?:foot)?steps|footfalls?', 'steps-wood'],
  ['fireworks?|firecrackers?', 'fireworks'], ['camp ?fires?|fireplace|flames?|fire', 'fire'], ['ticks?|ticking|tick-?tock', 'clock'],
  ['church|chapel|tolls?|tolling', 'bells?|tolls?|tolling', 'church-bell'], ['school|hand|alarm|fire', 'bells?', 'hand-bell'], ['doorbell|bells?|dings?|chimes?', 'ding'],
  // Whoever lifts the receiver stops the ringing, and a phone of today does not ring like one with a dial, unless somebody says so.
  ['(?:tele)?phones?|receivers?|handsets?', 'clicks?|clicking|lifts?|lifted|picked up|picks up|hangs? up|hung up', 'switch'], ['mobiles?|mobile phones?|cell ?phones?|smart ?phones?', 'buzz\\w*|vibrat\\w*|pings?|pinging', 'ding'], ['(?:tele|cell|smart)?phones?', 'phone'],
  ['belts?|buckles?|latch\\w*|buttons?|pens?', 'clicks?|clicking|snaps?|snapping', 'switch'], ['rubber|toys?', 'squeak\\w*|squeal\\w*', 'squeak-2 squeak-1'],
  ['typewriters?', 'typewriter'], ['typing|types|keyboard', 'typing'], ['camera|shutter', 'camera'],
  ['paper|pages?|letters?|cardboard|envelopes?|cloth|fabric', 'rips?|ripping|tears|tearing', 'rip-1 rip-2'], ['paper|pages?|newspapers?|crumpl\\w*|wrapp\\w*', 'paper'],
  ['scribbl\\w*|pencils?|writing|chalk', 'pencil-1 pencil-2'], ['keys', 'keys'], ['zips?|zippers?|unzip\\w*|zipping', 'zipper'], ['scrub\\w*|brush(?:es|ing)?', 'scrub'], ['scrap(?:es?|ing)|dragging|drags?', 'scrape'],
  ['sizzl\\w*|frying|fries', 'frying'], ['gulps?|gulping|swallow\\w*|slurp\\w*|drinks|drinking|sips?', 'gulp'], ['crunch\\w*|chew\\w*|munch\\w*|bites?|biting', 'crunch-1 crunch-2 crunch-3'],
  ['crowds?|audience|people|everybody|hall', 'clap\\w*', 'applause'], ['applau\\w*|ovation', 'applause'], ['claps?|clapping', 'claps'], ['cheers?|cheering', 'crowd-cheer'],
  ['crowds?|audience|people|everybody|everyone|children|kids', 'gasps?', 'crowd-gasp'], ['gasps?|gasping', { man: 'gasp-man', child: 'gasp-girl' }],
  ['children|kids', LAUGHS, 'kids-laugh'], [LAUGHS, { child: 'laugh-kid', woman: 'laugh-woman', man: 'laugh-man' }],
  ['children|kids', 'play\\w*|shout\\w*|voices|noise', 'kids-play'], ['baby|infant|newborn', 'cr(?:y|ies|ying)|wail\\w*|scream\\w*', 'baby'],
  ['murmur\\w*|chatter\\w*|conversations?|crowds?|(?:many|distant|quiet|humming|muffled|people\'s) voices', 'murmur'],
  [CARS, 'starts?|starting|roars? to life|coughs? to life', 'engine-start'], ['screams?|screaming', { man: 'scream-2 scream-1' }], ['sighs?|sighing', { man: 'sigh-man', woman: 'sigh-woman', any: 'sigh' }],
  ['snor(?:e|es|ing)', 'snore'], ['coughs?|coughing', { man: 'cough', woman: 'cough-woman' }], ['breath\\w*|panting|pants', 'breath'],
  ['sea ?gulls?|gulls?', 'gulls'], ['roosters?|cockerels?', 'rooster'], ['ducks?|quack\\w*', 'duck'], ['goose|geese', 'goose'], ['pigeons?|doves?|coos?|cooing', 'pigeon'],
  ['birds?|birdsong|chirp\\w*|sparrows?|robins?', 'birds'], ['crickets?|cicadas?|grasshoppers?', 'crickets'], ['frogs?|croak\\w*|toads?', 'frog'], ['whinn\\w*|neigh\\w*', 'whinny'], ['moos?|mooing', 'cow'],
  ['bark(?:s|ing)?|woof', 'dog'], ['cats?|kittens?', 'hiss\\w*|spits?', 'cat-hiss'], ['purr\\w*', 'purr'], ['meow\\w*|miaow\\w*|mew\\w*', 'cat'],
  ['motor(?:cycle|bike)s?|mopeds?|scooters?', 'motorbike'], ['tractors?', 'tractor'], ['trains?|locomotives?|railway', 'train'], ['(?:air)?planes?|jets?|aircraft', 'plane'],
  ['bus|buses', 'stops?|brakes?|braking|arrives?', 'bus-stop'], ['bus|buses', 'bus-pass'], ['cars?', 'alarms?', 'car-alarm'], ['sirens?|police car|ambulance', 'siren'], ['honk\\w*|horns?', 'car-horn'],
  ['cars?|vans?|trucks?', 'pass\\w*|drives? (?:by|past|away)', 'car-pass'], ['engines?|motors?', 'engine'], ['traffic', 'street'],
  ['vacuum\\w*', 'vacuum'], ['sewing', 'sewing'], ['hammers?|hammering', 'hammer'], ['saws|sawing', 'saw'], ['coins?|pennies', 'coins'], ['cash register|the till', 'cash-register'],
  ['balloons?|bubble\\w*|(?:bubble ?)?gum', 'pops?|popping|bursts?', 'balloon-pop'], ['pops?|popping', 'pop'], ['slaps?|slapping|smacks?', 'slap'], ['pans?|pots?|skillets?', `${TOUCHES}|hits?|bangs?`, 'bonk-3 bonk-1'],
  ['thuds?|thumps?|thumping|thudding', 'thud-1 thud-2'], ['whoosh\\w*|swoosh\\w*|swish\\w*', 'whoosh-3 whoosh-2'], ['squelch\\w*|squish\\w*', 'slime'], ['switch\\w*|lamps?|lights?', 'clicks?|clicking|flips?|switch\\w*', 'switch'],
].map((line) => ({ thing: line.length > 2 ? any(line[0]) : null, sound: any(line.at(-2)), names: line.at(-1) }));
const split = (names) => (names ?? '').split(' ').filter(Boolean);

export const USED = [...new Set(LIST.flatMap(({ names }) => (typeof names === 'string' ? [names] : Object.values(names)).flatMap(split)))];

// What belongs to one moment that everybody sees. In a clip it only plays when the clip lets hear where that moment is, see hitIn.
const SEEN = new Set(('glass-1 glass-2 glass-3 slide-glass dishes clink metal-smash splash-1 splash-2 splash-3 door-slam door-open drawer knock knock-one knock-two knock-three camera rip-1 rip-2 zipper crunch-1 crunch-2 crunch-3 '
  + 'hammer coins cash-register balloon-pop pop slap bonk-1 bonk-3 thud-1 thud-2 whoosh-2 whoosh-3 slime switch claps').split(' '));
const AFTER = new Set('sigh sigh-man sigh-woman laugh-man laugh-woman laugh-kid kids-laugh gasp-man gasp-girl crowd-gasp crowd-cheer applause cough cough-woman'.split(' ')); // an answer to the line, so it comes after it

const NOTHING = /^\W*(an? |the )?((complete|total|dead|sudden|deep|perfect|almost|awkward|long) )*((silen(ce|t)|nothing|none|no sounds?|stillness)\b(?! (but|except))|quiet\W*$)/i;
const FAR = /\b(far|distant|distance|faint|faintly|muffled|outside|next door)\b/i;
const SOFT = /\b(soft|softly|gentle|gently|quiet|quietly|small|slight|light|lightly|tiny|low|slow)\b/i;
const HARD = /\b(loud|loudly|huge|big|heavy|hard|sharp|sudden)\b/i;
// Nobody sees where it comes from, so it needs no moment in the clip, and it answers the line: "Nothing. And then, two knocks."
const HIDDEN = /\b(behind|through|from inside) (the|a|an|my|our|his|her|their) (\w+ )?(wall|door|ceiling|floor)\b|\bnext door\b/i;
const TWICE = /\b(twice|two times|two (rings|barks|dings|chimes))\b/i;
const HOW = /\b(an?|the|his|her|its|their|of|on|in|at|to|from|that|which|is|are|it|he|she|they|very|sounds?|noise|far|away|distant|distance|faint\w*|muffled|outside|soft\w*|gent\w*|quiet\w*|small|slight\w*|light\w*|loud\w*|low|slow\w*|big|sudden\w*|again|once|twice|still)\b/gi;

// What the plan of a scene says about what is heard in it: { names, does, who, looks }, the words for the sound, what happens, who is there
// and how the place looks. Null for a scene that nobody planned, or that the person changed so much that its plan isn't true any more.
export function soundsIn(project, { plan, mine }) {
  if (!plan || mine) return null;
  const { sound, action, things = [], who = [], place } = plan;
  const looks = (kind, name) => (project.assets ?? []).find((a) => a.kind === kind && a.name.toLowerCase() === name?.toLowerCase())?.description;
  const all = (list) => list.filter(Boolean).join('. ');
  return { names: sound, does: all([action, ...things.map((t) => t.what)]), who: all(who.flatMap((name) => [name, looks('character', name)])), looks: all([place, looks('place', place)]) };
}

// The recordings for that. does is for a word such as "pop" that doesn't say what pops, and who for "a sigh".
// Gives { play: [{ names, louder }], silent, all }, with all: whether nothing is left for the sound of the clip.
export function recordingsFor(sounds) {
  const { names: text, does = '', who = '' } = sounds ?? {};
  const said = String(text ?? '').trim();
  if (NOTHING.test(said)) return { play: [], silent: true, all: true };
  // "A car horn, far away" is one part, because the second half only says how it sounds.
  const parts = said.split(/[,;:.]+|\b(?:and|then|while|as|before|after|with)\b/i).map((p) => p.trim()).filter(Boolean)
    .reduce((all, p) => { if (all.length && !p.replace(HOW, ' ').trim()) all[all.length - 1] += ` ${p}`; else all.push(p); return all; }, []);
  const play = [];
  let left = false;
  parts.forEach((part, i) => {
    const alone = part.replace(HOW, ' ').trim().split(/\s+/).length < 2; // "and then shatters" is about the thing before it
    const about = alone ? [parts.slice(0, i).join(' '), does].join(' ') : '';
    const line = LIST.find(({ thing, sound }) => sound.test(part) && (!thing || thing.test(part) || thing.test(about)));
    const names = split(typeof line?.names === 'object' ? line.names[whose(part, does, who)] ?? line.names.any : line?.names).filter((n) => known()[n]);
    if (names.length) {
      if (!play.some((p) => p.names[0] === names[0])) play.push({ names, louder: FAR.test(part) ? -8 : SOFT.test(part) ? -4 : HARD.test(part) ? 2 : 0, ...(TWICE.test(part) && !names[0].startsWith('knock-') && { twice: true }), ...(HIDDEN.test(part) && { hidden: true }) });
    } else if (!NOISE.test(part) && !NOTHING.test(part) && part.replace(HOW, ' ').trim()) left = true;
  });
  return { play: play.slice(0, 2), silent: false, all: !left && play.length < 3 };
}

// ---------- What is heard behind a place ----------
const INSIDE = /\b(inside|indoors|rooms?|\w+room|kitchen|cinema|theat(re|er)|shop|store|office|garage|cellar|attic|hall|hallway|corridor|classroom|library|museum|cabin|cab|laborator\w*|lab|studio|ceiling|walls?|wallpaper|carpet|desk|sofa|couch|bakery|restaurant|diner|bar|supermarket|elevator)\b|\bcaf[eé]/i;
const NIGHT = /\b(night|midnight|moon\w*|stars|starry|dusk|twilight|after sunset|late evening)\b/i;
const EMPTY = /\b(empty|deserted|closed|abandoned|nobody|alone|quiet|lonely)\b/i;
const PLACES = [
  // [the words for it, what is heard by day, what is heard at night]
  [/\b(beach|sea|seaside|ocean|shore|coast|harbou?r)\b/i, 'waves', 'waves'],
  [/\b(lake|pond|dock|pier|jetty|boathouse)\b/i, 'water-lap birds', 'water-lap crickets'],
  [/\b(brook|creek|stream|river\w*)\b/i, 'stream birds', 'stream'],
  [/\b(snow\w*|winter|ic[ey]|glacier|mountains?|summit|desert|cliff|moor)\b/i, 'wind-soft', 'wind-soft'],
  [/\b(forest|woods|park|garden|meadow|fields?|hills?|hillside|farm|yard|backyard|orchard|grass|lawn|camp\w*|playground|treehouse|country\w*|village)\b/i, 'birds', 'crickets'],
  [/\b(street|road|town|city|square|sidewalk|pavement|alley|parking|driveway|bus stop|market)\b/i, 'street birds', 'street crickets'],
];
const PEOPLE = /\bcaf[eé]|\b(restaurant|diner|bar|party|market|fair|station|airport|canteen|cafeteria|wedding|supermarket)\b/i;
export function behind(looks) {
  const text = String(looks ?? '');
  const wet = /\b(rain|raining|rainy|downpour)\b/i.test(text) ? ['rain-soft'] : [];
  const people = PEOPLE.test(text) && !EMPTY.test(text) ? ['murmur'] : [];
  // What is named first is where it is: "a kitchen with a window to the garden" is inside, "a street beside a shop" is not.
  const first = (words) => words.exec(text)?.index ?? Infinity;
  const place = PLACES.reduce((best, p) => (first(p[0]) < first(best[0]) ? p : best));
  if (first(INSIDE) <= first(place[0])) return [...wet, ...people];
  // Nothing chirps on a dock in the open sea.
  const [, day, night] = place[0].test('dock') && /\b(sea|ocean)\b/i.test(text) ? PLACES[0] : place;
  const heard = wet.length ? [] : (NIGHT.test(text) ? night : day).split(' ');
  return [...wet, ...people, ...heard].slice(0, 2).filter((n) => known()[n]);
}

// ---------- When it is heard, and how loud ----------
const inDb = (power) => 10 * Math.log10(power + 1e-12);
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
// The moment at which something hits in the sound of a clip, in seconds, or null. The video model clicks as well, but a click is over
// after a few milliseconds, and something that falls or breaks is not.
const STEP = 0.01; // seconds
const HIT = { over: 9, least: -50, after: 8, before: 30 }; // dB over what was there before, dB, and how many steps after and before are compared
export async function hitIn(file, { from = 0, seconds = Infinity } = {}) {
  const x = await decode(file);
  const n = Math.round(RATE * STEP);
  const power = [];
  for (let i = Math.round(from * RATE); i + n <= Math.min(x.length, (from + seconds) * RATE); i += n) {
    let sum = 0;
    for (let k = i; k < i + n; k += 1) sum += x[k] * x[k];
    power.push(sum / n);
  }
  let best = null;
  for (let i = 5; i + HIT.after <= power.length; i += 1) {
    const now = power.slice(i, i + HIT.after);
    // Both halves have to be loud, or it is a click.
    const loud = inDb(Math.min(...[now.slice(0, HIT.after / 2), now.slice(HIT.after / 2)].map((h) => h.reduce((a, b) => a + b, 0) / h.length)));
    const over = loud - Math.max(-60, inDb(middle(power.slice(Math.max(0, i - HIT.before), i))));
    if (over < HIT.over || loud < HIT.least) continue;
    if (!best || over + loud > best.much + 1) best = { much: over + loud, at: i * STEP };
  }
  return best && Math.round((best.at) * 1000) / 1000;
}

// Steps on small stones, dry leaves or a street are sharp, and behind a voice that sounds like crackling. A clock, a typewriter and a fire
// tick and crackle by nature, and keys, paper or a zipper do so for a moment. So what is above that many Hz gets quieter.
const SHARP = { clock: 1800, typewriter: 1800, fire: 2500, frying: 2500 };
const THROUGH = 1500; // a wall lets only the deep part of a sound through
const softOf = (name, spoken = false) => SHARP[name] ?? (name.startsWith('steps-') ? 1600 : spoken && known()[name].kind !== 'loop' && !SEEN.has(name) ? 3500 : null);

// How loud the loudest 0.4 seconds of a recording are, or all of one that goes on and on, in LUFS, and how high its highest peak is, in dB.
const measured = new Map();
async function loudOf(name, soft) {
  const { file, kind } = known()[name];
  const key = `${name} ${soft}`;
  if (!measured.has(key)) {
    const sharp = await decode(path.join(SOUNDS, file));
    const x = soft ? dull(sharp, 1, soft) : sharp;
    const long = Math.round(RATE * 0.4);
    let loud = -Infinity;
    if (kind === 'loop') loud = loudness([x]);
    else {
      const all = x.length > long ? x : Float32Array.from({ length: long }, (_, i) => x[i] ?? 0);
      for (let i = 0; i + long <= all.length; i += long / 4) loud = Math.max(loud, loudness([all.subarray(i, i + long)]));
    }
    measured.set(key, { loud, peak: 20 * Math.log10(x.reduce((most, v) => Math.max(most, Math.abs(v)), 1e-6)) });
  }
  return measured.get(key);
}

// What sounds from all around, and not from one spot.
const AROUND = new Set('rain-heavy rain-soft wind wind-soft leaves waves water-lap stream birds crickets gulls street kids-play murmur'.split(' '));
// Below the voice, in dB: what everybody sees happening, other sounds, what goes on and on, and what is only behind it all.
const BELOW = { seen: 5, hit: 8, loop: 14, behind: 19 };
// A tick, a step or a key that is pressed is so short that it hardly counts as loud. By its loudness alone its peak would come out higher
// than the voice, and that crackles beside somebody who speaks. So this is the highest that a peak may be over the loudness of the voice,
// in dB. The peaks of a voice are about 14 over it.
const PEAK = { seen: 9, hit: 5, loop: 0, behind: -5 };
const ALONE = 4; // so much louder where nobody speaks
const round = (v) => Math.round(v * 1000) / 1000;

// The recordings of a whole film. shots: its scenes as cutFilm gets them, each with "sounds" when a plan says what is heard in it:
// see soundsIn, and "silent" when its clip has no sound. cuts: from cutOf. voice: how loud the voice is, in LUFS, or null when nobody speaks in the whole film.
// Gives { loops, hits, scenes }: the lists for layRecordings in recorded.js, and for every scene { own, play }: whether the clip's own
// sound stays, and which recordings are heard.
export async function recordingsIn(shots, cuts, { voice = null } = {}) {
  const [loops, hits] = [[], []];
  const scenes = [];
  const level = voice ?? -10;
  const gain = async (name, how, louder, spoken, soft = softOf(name, !!spoken)) => {
    const { loud, peak } = await loudOf(name, soft);
    return Math.round((level + louder + (voice !== null && !spoken ? ALONE : 0) + Math.min(-BELOW[how] - loud, PEAK[how] - peak)) * 10) / 10;
  };
  // The same sound in two scenes, one after the other, goes on and doesn't start again.
  const go = async (name, how, louder, i) => {
    const { start, seconds } = cuts[i];
    const g = await gain(name, how, louder, shots[i].spoken);
    const before = loops.find((l) => l.name === name && Math.abs(l.to - start) < 0.01);
    if (before) Object.assign(before, { to: round(start + seconds), gain: Math.min(before.gain, g) });
    else loops.push({ name, gain: g, at: start, to: round(start + seconds), wide: AROUND.has(name), ...(softOf(name) && { soft: softOf(name) }) });
  };
  for (const [i, shot] of shots.entries()) {
    if (!shot.sounds || shot.hush === 'all') { scenes.push({ own: !shot.hush, play: [] }); continue; }
    const { play, silent, all } = recordingsFor(shot.sounds);
    const { start, seconds, from, voiceAt } = cuts[i];
    const spoken = shot.spoken ?? 0;
    const chosen = play.map(({ names, louder, twice, hidden }) => { const name = names[i % names.length]; return { name, louder, twice, hidden, seen: SEEN.has(name) && !hidden, ...known()[name] }; });
    const heard = [];
    let own = !all && !shot.hush;
    // What everybody sees plays at the moment that the clip lets hear, or not at all: at a wrong one it would be worse than quiet. Of two
    // such sounds the last one is the big one, and the other leads to it: "glass that slides, and then shatters".
    const big = chosen.findLast((c) => c.seen);
    const moment = big && !shot.still && shot.file && !shot.silent ? await hitIn(shot.file, { from, seconds }).catch(() => null) : null;
    for (const c of chosen) {
      if (c.kind === 'loop') { await go(c.name, 'loop', c.louder, i); heard.push(c.name); continue; }
      if (c.seen && moment === null && !shot.still) { own = !shot.hush; continue; }
      const answers = (AFTER.has(c.name) || c.hidden) && spoken && seconds - voiceAt - spoken > 0.5;
      // When it begins, counted from the start of the scene.
      const begins = c.seen && moment !== null ? moment - (c === big ? c.hit : c.seconds) : answers ? voiceAt + spoken + 0.05 : Math.min(0.15, seconds / 4);
      // What breaks may ring into the next scene. Everything else ends with its own.
      const lasts = c.seen && c !== big && moment !== null ? c.seconds : Math.min(c.seconds, seconds - begins + (c.seen ? 0.8 : 0.2));
      const soft = c.hidden ? THROUGH : softOf(c.name, spoken > 0);
      const hit = { name: c.name, at: round(start + begins + c.hit), gain: await gain(c.name, c.seen ? 'seen' : 'hit', c.louder, spoken, soft), lasts: round(lasts), pan: 0, ...(soft && { soft }) };
      // "A phone that rings twice" rings a second time before the scene is over.
      const again = Math.min(c.seconds * 0.6, (seconds - begins) / 2);
      if (c.twice && !c.seen && again > 0.4) hits.push({ ...hit, lasts: round(Math.min(lasts, again + 0.1)) }, { ...hit, at: round(hit.at + again), lasts: round(Math.min(c.seconds, seconds - begins - again + 0.2)) });
      else hits.push(hit);
      heard.push(c.name);
    }
    // No bird and no cricket sings while it pours or thunders.
    const storm = chosen.some((c) => /^(rain|thunder|wind$)/.test(c.name));
    const around = behind(shot.sounds.looks).filter((name) => !heard.includes(name) && !(storm && ['birds', 'crickets'].includes(name)));
    if (!silent) for (const name of around) { await go(name, 'behind', 0, i); heard.push(name); }
    // Without any of it the scene would be dead silent, and nobody asked for that.
    if (!heard.length && !silent && !spoken) own = !shot.hush;
    scenes.push({ own, play: heard });
  }
  return { loops, hits, scenes };
}
