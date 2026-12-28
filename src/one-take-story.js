// What happens in a film that is made in one take, see one-take.js, and how the video model is told, five seconds at a time.
//
// The model moves a picture, so its words are about movement: one flowing paragraph in the present tense, one small thing after the
// other, with the camera and the sounds. It paints whatever it reads about. So the viewer, their hand and what it holds are never
// mentioned: told about a "viewer" with a "can", it once let strangers with drink cans walk in.
import { NO_TEXT } from './storyboard.js';
import { heroOf, nameIn } from './library.js';
import { CAN, HERO, sitsIn, vehicleIn } from './nostalgia.js';

const capital = (t) => t[0].toUpperCase() + t.slice(1);

// ---------- Who it is about ----------
const KINDS = [
  [/\bgirl\b/i, 'girl', 'she'], [/\b(woman|lady|mother|mum|mom|grandma|grandmother|queen|princess|witch)\b/i, 'woman', 'she'],
  [/\b(boy|lad)\b/i, 'boy', 'he'], [/\b(man|guy|dad|father|grandpa|grandfather|farmer|king|dude)\b/i, 'man', 'he'],
];
const FORMS = { he: { he: 'he', him: 'him', his: 'his' }, she: { he: 'she', him: 'her', his: 'her' }, it: { he: 'it', him: 'it', his: 'its' } };
export function castOf(project) {
  const hero = heroOf(project);
  const told = [hero?.description, project.options.people, project.idea, ...project.scenes.flatMap((s) => [s.visual, s.motion])].filter(Boolean);
  // What is said about the character itself comes before the rest of the story.
  for (const text of told) {
    const [, kind, form] = KINDS.find(([words]) => words.test(text)) ?? [];
    if (kind) return { name: hero?.name ?? null, who: `the cartoon ${kind}`, ...FORMS[form] };
  }
  const count = (words) => told.join(' ').match(words)?.length ?? 0;
  const [men, women] = [count(/\b(he|him|his)\b/gi), count(/\b(she|her|hers)\b/gi)];
  if (men !== women) return { name: hero?.name ?? null, who: `the cartoon ${men > women ? 'man' : 'woman'}`, ...FORMS[men > women ? 'he' : 'she'] };
  return { name: hero?.name ?? null, who: 'the cartoon character', ...FORMS.it };
}

// What the hero looks like, in the person's own words. The models need them for whatever the first picture doesn't show, such as the
// clothes of somebody who sits in a car. The name, the can and the viewer mean nothing here, and too many words crowd out the movement.
// So when it is long, the clothes come first. How somebody feels, such as "sleepy eyes", is left out, because that changes in the film.
const ENOUGH = 32;
const FEELS = /\b(sleepy|half[- ]closed|tired|droopy|drowsy|sad|lonely|happy|cheerful|angry|worried|scared|surprised)\b.*\b(eyes?|eyelids?|mouth|face|expression|smile|look)\b|\b(smil|grin|frown|laugh|cry)(e|s|es|ing|ning)?\b/i;
const WORN = /\b(shirt|t-shirt|jumper|sweater|pullover|hoodie|jacket|coat|vest|waistcoat|suit|uniform|dress|skirt|blouse|top|overalls|dungarees|apron|jeans|trousers|pants|shorts|leggings|tights|socks|shoes|sneakers|trainers|boots|sandals|slippers|cap|hat|helmet|beanie|hood|scarf|gloves|tie|belt|glasses|goggles|backpack|cape|cloak|armou?r|robe|wears?|wearing|clothes|outfit)\b/i;
// The name next to another word for the same hero, as in "Gus, a man with a cap" and "a man named Gus". Said in both ways, it could be two.
const besides = (name) => { const its = nameIn(name).source; return new RegExp(`^${its}(?:,(?= an? )|:|$) ?|,? (?:named|called) ${its}|, ${its}(?=[,.;]|$)|(?:his|her|its) name is ${its}`, 'giu'); };
export function looksOf(project) {
  const hero = heroOf(project);
  const own = String((hero ? hero.description : project.options.people) || '').replace(/\s+/g, ' ').trim();
  const pieces = (hero ? own.replace(besides(hero.name), '').replace(nameIn(hero.name), castOf(project).who) : own).split(/(?<=[.;,])\s/)
    .filter((p) => /\p{L}/u.test(p) && p.search(ANY_CAN) < 0 && !/\b(viewer|you|your|me|my)\b/i.test(p) && (!FEELS.test(p) || WORN.test(p)));
  let room = ENOUGH;
  const kept = new Set();
  for (const piece of [...pieces.filter((p) => WORN.test(p)), ...pieces.filter((p) => !WORN.test(p))]) {
    const long = piece.split(' ').length;
    if (kept.size && long > room) continue;
    kept.add(piece);
    room -= long;
  }
  const words = pieces.filter((p) => kept.has(p)).join(' ').replace(/([.!?] )(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase());
  return words.split(' ').slice(0, ENOUGH).join(' ').replace(/[\s.;,]+$/, '') || null;
}

// ---------- Where ----------
const LIGHT = { red: 'under a deep red sunset sky', golden: 'in warm, golden evening light', dusk: 'in blue dusk light', misty: 'on a misty morning' };
const placeIn = (text) => (/\b(hill|hills|hillside|slope|mountain)\b/i.test(text) ? 'on a quiet hillside' : 'in a quiet place outdoors');

// How somebody leaves a vehicle.
function leaves(vehicle) {
  if (/\b(bike|motorbike|motorcycle|scooter|bicycle|quad)\b/i.test(vehicle)) return `gets off the parked ${vehicle}`;
  if (/\b(buggy|boat|kart|cart|tractor)\b/i.test(vehicle)) return `climbs out of the parked ${vehicle}`;
  return `opens the door and climbs out of the parked ${vehicle}`;
}

// The can as it is once the hero has it. "Can" alone is a drink for the video model.
const COLOURS = /\b(red|green|blue|yellow|orange|black|white|grey|gray|silver)\b/i;
const jerrycan = (project) => `big ${COLOURS.exec((project.uses ?? []).find((u) => u.type === 'prop' && CAN.test(u.name))?.description ?? '')?.[0].toLowerCase() ?? 'red'} metal jerrycan`;

// ---------- What happens ----------
// comes, busy, brings: what the finished clip is checked for, see judgeClip in clip-check.js. holds: the hero has the can.
// sits: the film begins with the hero in a vehicle.
// face: where the hero's face is in the picture that the part starts on, { y, h } as parts of the picture, or null.
// back: the same movement from its end to its beginning, for a clip that is turned around afterwards. Then the only sound may be the wind.
// Below the forehead, a cartoon hero is about four faces tall, a child less and a man more, so this tells whether the feet can be seen.
const seesFeet = (face) => !!face && face.y + 4 * face.h < 0.95;
const PARTS = {
  over: {
    comes: true,
    title: ({ vehicle, sits }) => (sits ? `Out of the ${vehicle}` : 'Comes over'),
    text: ({ name, vehicle, sits }) => (sits ? `${name} climbs out of the ${vehicle}, walks over and stops in front of you.` : `${name} sees you, walks over and stops in front of you.`),
    motion: ({ He, his, vehicle, sits }) => `${sits ? `${He} ${leaves(vehicle.toLowerCase())}.` : `${He} lifts ${his} head and looks over.`} ${He} walks slowly toward the camera with heavy, tired steps, ${his} arms hanging at ${his} sides. ${He} stops a little to the left of the middle of the picture, two steps away from the camera, and stands still. ${He} looks straight into the lens with tired eyes.`,
    sounds: ({ vehicle, sits }) => `soft wind, ${sits && /door/.test(leaves(vehicle)) ? 'the creak of a car door ' : ''}and slow footsteps on dirt`.replace(', and', ' and'),
  },
  see: {
    title: () => 'The big surprise',
    text: ({ name, brings }) => (brings ? `${name} looks down at the can, then up at you, and can't believe it.` : `${name} knows who you are, and can't believe it.`),
    motion: ({ He, his, face, brings }) => `${He} ${face?.h < 0.12 ? 'takes two slow steps closer and stops' : seesFeet(face) ? 'takes one slow step closer and stops' : face?.h > 0.24 ? 'takes one small step back and stops' : 'stays on the same spot'}. ${brings ? `${He} looks down at something just below the edge of the picture. Slowly ${He.toLowerCase()} lifts ${his} eyes to the lens again.` : `${He} tilts ${his} head a little and looks closely into the lens.`} ${capital(his)} eyebrows rise, ${his} eyes open wide and ${his} lips part a little. ${He} blinks twice and lets out a long, quiet breath.`,
    sounds: () => 'soft wind and one long breath',
  },
  take: {
    busy: true, brings: true, holds: true,
    title: () => 'The can',
    text: ({ name }) => `You hold out the can. ${name} takes it and hugs it.`,
    // Nobody whose feet are in the picture can reach below its edge.
    motion: ({ He, his, him, face, can }) => `${seesFeet(face)
      ? `${He} bends down and picks up a ${can} from the ground right in front of ${him} with both hands. ${He} straightens up again and pulls it against ${his} chest with both arms.`
      : `${He} leans forward and reaches down with both arms, below the bottom edge of the picture. ${He} straightens up again with a ${can} in both arms and pulls it against ${his} chest.`} ${capital(his)} shoulders drop, ${his} eyes close for a moment and a small smile begins.`,
    back: ({ He, his, him, face, can }) => `${He} hugs the ${can}, closes ${his} eyes for a moment and smiles a little. Then the smile fades. ${He} ${seesFeet(face) ? 'bends down' : 'leans forward'} and lowers the jerrycan in front of ${him} with both arms, until it is below the bottom edge of the picture. ${He} lets go of it, straightens up again with empty hands, lets ${his} arms hang at ${his} sides and looks straight into the lens with wide eyes.`,
    sounds: () => 'soft wind, the clink of a metal handle, liquid sloshing softly and a long breath',
  },
  thanks: {
    holds: true,
    title: () => 'Thank you',
    text: ({ name, his }) => `${name} laughs quietly, shakes ${his} head and smiles at you.`,
    motion: ({ He, his, can, brings }) => `${He} stays on the same spot${brings ? `, holding the ${can} tight against ${his} chest with both arms. ${He} looks down at it` : `. ${He} looks down`}, laughs quietly and slowly shakes ${his} head. Then ${He.toLowerCase()} looks up into the lens and smiles with ${his} whole face.`,
    sounds: () => 'soft wind and a quiet laugh',
  },
  bye: {
    holds: true,
    title: () => 'Goodbye',
    text: ({ name }) => `${name} waves goodbye and smiles.`,
    motion: ({ He, his, can, brings }) => `${He} stays on the same spot${brings ? `, holding the ${can} tight against ${his} chest with one arm` : ''}. ${He} lifts ${brings ? `${his} other hand` : 'one hand'} high and waves slowly three times. Then ${He.toLowerCase()} lowers the hand, stands still and smiles warmly into the lens.`,
    sounds: () => 'soft wind and a quiet, happy sigh',
  },
};

// What only ever goes one way, so that anybody would see that a clip was turned around.
const ONE_WAY = /\b(smok\w+|steam\w*|fires?|campfire|flames?|sparks?|rain\w*|snow\w*|waterfall|fountain|river|stream)\b/i;

// brings: whether the viewer holds something that the hero gets.
function about(project, brings) {
  const first = project.scenes[0]?.visual ?? '';
  const cast = castOf(project);
  const vehicle = vehicleIn(first, project.uses);
  return { ...cast, name: cast.name ?? 'Your hero', He: capital(cast.he), vehicle, sits: !!vehicle && sitsIn(first), brings, can: jerrycan(project), face: null, first };
}
export function storyOf(project, { brings = false } = {}) {
  const me = about(project, brings);
  return ['over', 'see', ...(brings ? ['take'] : []), 'thanks', 'bye'].map((id) => {
    const { title, text, comes = false, busy = false, brings: gets = false, holds = false } = PARTS[id];
    return { id, title: title(me), text: text(me), comes, busy, brings: gets, holds: holds && brings, sits: me.sits, turns: 'back' in PARTS[id] && !ONE_WAY.test(me.first) };
  });
}

// "The can", "your red can" and "a fuel can", but not "he can".
const ANY_CAN = new RegExp(`${CAN.source}|\\b((the|a|an|my|your|our|his|her|this|that|big|red|full|heavy|metal|old|huge|empty) )+(jerry ?)?can(ister)?\\b`, 'giu');
// Somebody's own words for a part, as the video model may read them. Names mean nothing to it, and as long as the viewer holds the can,
// the model must not know about it.
export function inItsWords(text, project, { holds }) {
  const { who, name, can } = about(project, true);
  const start = (t) => t.replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase());
  let words = text.trim().replace(/\s+(in|from|out of) (my|your|the viewer['’]s) hands?\b/gi, '').replace(new RegExp(`\\b(the )?${HERO}\\b`, 'g'), who);
  if (name) words = words.replace(nameIn(name), who);
  words = words.replace(ANY_CAN, holds ? `the ${can}` : 'something just below the edge of the picture')
    .replace(/\b((at|to|toward|towards|for|on|with) )?(the viewer|the camera|you|me|us)\b(?!['’])/gi, (all, before = '') => `${before}the camera`)
    .replace(/\b(the viewer|you|me)['’]s\b|\b(your|my|our)\b/gi, 'the');
  return start(/[.!?]$/.test(words) ? words : `${words}.`);
}

// What the video model is told for one part. say: somebody's own words, instead of what happens usually. named: whether the words tell
// what the hero wears. back: for a clip that is turned around, so it tells everything from the end.
export function wordsFor(project, id, { brings = false, say = null, face = null, named = true, back = false } = {}) {
  const me = { ...about(project, brings), face };
  const part = PARTS[id];
  const { He, he, his, who, vehicle, first } = me;
  const looks = named ? looksOf(project) : null;
  const motion = say ? inItsWords(say, project, { holds: brings && !!part.holds }) : (back ? part.back : part.motion)(me);
  return [
    `One continuous shot ${placeIn(first)} ${LIGHT[project.options.light] ?? 'in natural light'}, with the camera standing completely still at eye level.`,
    `${capital(who)} is all alone here.${looks ? ` From beginning to end ${he} looks like this: ${looks}.` : ''}`,
    motion,
    `${vehicle ? `The ${vehicle.toLowerCase()} stays parked where it is, with its wheels still, and the` : 'The'} grass moves a little in the wind.`,
    `${He} stays ${looks ? 'this' : 'the'} same ${heroOf(project)?.drawn ? 'hand-drawn' : 'three-dimensional'} character all the time${looks ? '' : `, with ${his} own face, hair, headwear and clothes`}, in a place that looks filmed for real.`,
    // Without this, it often moves a cartoon character as in stop motion.
    'Every movement is smooth, fluid and continuous, with natural motion blur, as filmed by a real camera.',
    `The only sounds are ${say ? 'soft wind and the small sounds of what happens' : back ? 'soft wind' : part.sounds(me)}.`,
  ].join(' ');
}

// How the picture model dresses the hero like in the person's own picture. Image 1 is the last picture of the first clip, image 2 the hero.
// alone: without image 2, only with the words, or null when they don't say what the hero wears.
export function dressPrompt(project, { alone = false } = {}) {
  const { He, he, his, who } = about(project, true);
  const looks = looksOf(project);
  if (alone && !WORN.test(looks ?? '')) return null;
  return [
    `Image 1 is a frame of a film. Change only one thing in it: ${alone
      ? `from head to feet, ${who} now looks exactly like this: ${looks}. That is everything ${he} wears.`
      : `${who} is now exactly the character from image 2, with the same clothes, shoes, headwear, hair, face and body shape${looks ? `: ${looks}` : ''}.`}`,
    `${He} stays ${heroOf(project)?.drawn ? 'a hand-drawn figure' : 'a three-dimensional figure as in image 1, with real cloth and hair and no drawn outlines'}. ${capital(his)} ${alone ? `face, ${his} ` : ''}pose, ${his} size, the spot where ${he} stands and the direction ${he} looks in are exactly those of image 1${alone ? '' : ', not those of image 2'}. ${capital(his)} hands are empty.`,
    'Everything else in image 1 stays exactly the same: the ground, the grass, the vehicle, the hills, the sky, the light, the strong colours and the camera. There is one character in the picture.',
    `${alone ? '' : 'Leave out the background of image 2. '}A clean, sharp picture. ${NO_TEXT}`,
  ].join(' ');
}

// How the picture model makes the picture that the handover ends on. Image 1 is the last picture of the part before, image 2 the can.
export function handoverPrompt(project) {
  const { He, he, his, who } = about(project, true);
  return [
    `Image 1 is a frame of a film. Change only one thing in it: ${who} now holds the big metal can from image 2 with both arms in front of ${his} chest, and hugs it. The can is as wide as ${his} whole chest, with its handle on top, and made of real painted metal.`,
    `${He} looks into the camera with a small, relieved smile. ${capital(his)} face, headwear, hair, size and everything ${he} wears stay exactly the same as in image 1, and ${he} stays on the same spot.`,
    'Everything else in image 1 stays exactly the same: the ground, the grass, the vehicle, the hills, the sky, the light, the strong colours and the camera. There is one character and one can in the picture.',
    `Leave out the background of image 2. A clean, sharp picture. ${NO_TEXT}`,
  ].join(' ');
}
