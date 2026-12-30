// What happens in a film that is made in one take, see one-take.js, and how the video model is told, five seconds at a time.
//
// The model moves a picture, so its words are about movement: one flowing paragraph in the present tense, one small thing after the
// other, with the camera and the sounds. It paints whatever it reads about. So the viewer, their hand and what it holds are never
// mentioned: told about a "viewer" with a "can", it once let strangers with drink cans walk in.
import { NO_TEXT } from './storyboard.js';
import { heroOf, nameIn, peopleOf } from './library.js';
import { madeAs, staysFlat, staysSame } from './approval/ways.js';
import { FLAT } from './approval/words.js';
import { CAN, HERO, sitsIn, vehicleIn } from './nostalgia.js';

const capital = (t) => t[0].toUpperCase() + t.slice(1);

// ---------- Who it is about ----------
const KINDS = [
  [/\bgirl\b/i, 'girl', 'she'], [/\b(woman|lady|mother|mum|mom|grandma|grandmother|queen|princess|witch)\b/i, 'woman', 'she'],
  [/\b(boy|lad)\b/i, 'boy', 'he'], [/\b(man|guy|dad|father|grandpa|grandfather|farmer|king|dude|stubble|stubbly|unshaven|beard|bearded|moustache|mustache)\b/i, 'man', 'he'],
];
const FORMS = { he: { he: 'he', him: 'him', his: 'his' }, she: { he: 'she', him: 'her', his: 'her' }, it: { he: 'it', him: 'it', his: 'its' } };
export function castOf(project) {
  const hero = heroOf(project);
  const told = [hero?.description, peopleOf(project), project.idea, ...project.scenes.flatMap((s) => [s.visual, s.motion])].filter(Boolean);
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
// Whoever sits in a car has no legs in the picture. A model that reads about jeans and boots paints them anyway, hanging out over the door.
const BELOW = /\b(jeans|trousers|pants|shorts|leggings|tights|socks|shoes|sneakers|trainers|boots|sandals|slippers|belt|legs|feet)\b/i;
const HAS = /^(.*\b(?:wears|wearing|dressed in|in|has|having))\b/i;
// Takes back a sentence that has lost what it was about: "a man wearing" is still "a man", but nothing is left of "He wears".
const without = (text) => {
  const [, before, last] = /^(.*[.!?]\s+)?(.*)$/s.exec(text.replace(/\s*\b(wears|wearing|dressed in|in|has|having)$/i, ''));
  return (/\S\s+\S/.test(last) ? `${before ?? ''}${last}` : before ?? '').replace(/[\s.!?]+$/, '');
};
function fromTheWaistUp(text) {
  const [first, ...more] = text.split(/(\s*[,;]\s+|[.!?]\s+|\s+and\s+|\s+with\s+)/);
  let [said, left, open] = ['', null, false]; // left: how the last thing that was left out began
  for (const [between, thing] of [['', first], ...more.flatMap((_, i) => (i % 2 ? [] : [[more[i], more[i + 1]]]))]) {
    const ends = /[.!?]/.test(between);
    if (ends && open) [said, open] = [without(said), false];
    // What comes with it belongs to it, such as the holes in the jeans.
    if (BELOW.test(thing) || (left !== null && !open && /with/.test(between))) {
      left = said && (ends || /[.!?]/.test(left ?? '')) ? '. ' : between;
      const before = HAS.exec(thing)?.[1];
      if (before) [said, open] = [`${said}${said ? left : ''}${before}`, true];
      continue;
    }
    const joins = open ? ' ' : left !== null && /[.!?]/.test(left) ? left : between;
    said = `${said}${said ? joins : ''}${thing}`;
    [left, open] = [null, false];
  }
  return open ? without(said) : said;
}
// The name next to another word for the same hero, as in "Gus, a man with a cap" and "a man named Gus". Said in both ways, it could be two.
const besides = (name) => { const its = nameIn(name).source; return new RegExp(`^${its}(?:,(?= an? )|:|$) ?|,? (?:named|called) ${its}|, ${its}(?=[,.;]|$)|(?:his|her|its) name is ${its}`, 'giu'); };
// seated: only what is seen of somebody who sits in a car.
export function looksOf(project, { seated = false } = {}) {
  const hero = heroOf(project);
  const all = String((hero ? hero.description : peopleOf(project)) || '').replace(/\s+/g, ' ').trim();
  const own = seated ? fromTheWaistUp(all) : all;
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
// The same for the picture model, which likes to turn an evening into an afternoon when it paints a picture again.
const KEEPS = {
  red: 'It is a late evening under a deep red sunset sky: the clouds burn in crimson and orange, and everything below lies in dark red-orange light with deep shadows',
  golden: 'It is a late afternoon with a low sun: everything lies in warm, golden light with long shadows',
  dusk: 'It is dusk: everything lies in dim, blue light', misty: 'It is a misty morning: everything lies in soft, pale light',
};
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
// There are two ways to tell it. In "near" the hero stays where he is, for example at the wheel, and the viewer walks up. In "comes" he
// gets out and walks over to the viewer. That one is hard for the video model: doors vanish, legs jump, and it moves people who walk as
// in stop motion. When the camera moves instead, everything flows. So "near" is the usual way.
export const WAYS = ['near', 'comes'];
const ORDER = { near: ['near', 'wow', 'gets', 'glad', 'wave'], comes: ['over', 'see', 'take', 'thanks', 'bye'] };
// comes, busy, brings: what the finished clip is checked for, see judgeClip in clip-check.js. holds: the hero has the can.
// sits: the film begins with the hero in a vehicle.
// face: where the hero's face is in the picture that the part starts on, { y, h } as parts of the picture, or null.
// back: the same movement from its end to its beginning, for a clip that is turned around afterwards. Then the only sound may be the wind.
// camera: how the camera moves, when it doesn't stand still. walks: the viewer walks, so steps are heard.
// ends: the picture that the part ends on is painted before it is filmed, and this tells how, see key-pictures.js.
// Whoever can't be heard, because the sound of the clip isn't used, doesn't laugh or sigh either.
// Below the forehead, a cartoon hero is about four faces tall, a child less and a man more, so this tells whether the feet can be seen.
const seesFeet = (face) => !!face && face.y + 4 * face.h < 0.95;
const doors = (vehicle) => /door/.test(leaves(vehicle));
const PARTS = {
  near: {
    walks: true, ends: 'enlarged',
    title: () => 'You walk up',
    text: ({ whom, vehicle, sits }) => (sits ? `You walk up to ${whom}, who sits all alone in the ${vehicle} and looks down.` : `You walk up to ${whom}, who stands there all alone and looks down.`),
    camera: ({ him }) => `The camera dollies forward at eye level, straight toward ${him}, slowly and at the same pace from the first moment to the last, until it is right in front of ${him}.`,
    motion: ({ He, his, vehicle, sits }) => `${He} ${sits ? `sits at the wheel of the parked ${vehicle.toLowerCase()}` : 'stands on the same spot'} with ${his} head a little lowered and looks down, lost in thought. ${He} breathes slowly and blinks now and then, and ${his} shoulders sink a little.`,
  },
  wow: {
    ends: 'look',
    title: () => 'The big surprise',
    text: ({ name, brings }) => (brings ? `${name} looks up, sees you with the can and can't believe it.` : `${name} looks up, sees who you are and can't believe it.`),
    camera: () => 'The camera creeps a tiny bit closer, very slowly and evenly.',
    motion: ({ He, his }) => `Slowly ${He.toLowerCase()} lifts ${his} head and looks straight into the lens. ${capital(his)} eyebrows rise, ${his} eyes open wide and ${his} lips part a little. ${He} blinks twice and leans a tiny bit forward.`,
  },
  gets: {
    busy: true, brings: true, holds: true, ends: 'thing',
    title: () => 'The can',
    text: ({ name }) => `You hold out the can. ${name} takes it and hugs it.`,
    // Whoever sits in a car gets it over its side, because the bottom edge of the picture is out of reach there.
    motion: ({ He, his, can, sits, side }) => `${He} ${sits ? `leans out over the ${side} and reaches down in front of it with both arms` : 'leans forward and reaches down with both arms, below the bottom edge of the picture'}. ${He} straightens up again with a ${can} in both arms and pulls it ${sits ? `over the ${side} and ` : ''}against ${his} chest. ${capital(his)} shoulders drop, ${his} eyes close for a moment and a small smile begins.`,
    back: ({ He, his, him, can, sits, side }) => `${He} hugs the ${can}, closes ${his} eyes for a moment and smiles a little. Then the smile fades. ${He} ${sits ? `leans out over the ${side} and lets the jerrycan down in front of it with both arms, until it is out of the picture` : `leans forward and lowers the jerrycan in front of ${him} with both arms, until it is below the bottom edge of the picture`}. ${He} lets go of it, ${sits ? 'sits back' : 'straightens up'} again with empty hands and looks straight into the lens with wide eyes.`,
  },
  glad: {
    holds: true, ends: 'look',
    title: () => 'Thank you',
    text: ({ name, his, brings }) => (brings ? `${name} looks at the can, shakes ${his} head and smiles at you.` : `${name} shakes ${his} head and smiles at you.`),
    camera: () => 'The camera creeps a tiny bit closer, very slowly and evenly.',
    motion: ({ He, his, can, brings }) => `${brings ? `${He} holds the ${can} tight against ${his} chest with both arms. ${He} looks down at it` : `${He} looks down for a moment`} and slowly shakes ${his} head. Then ${He.toLowerCase()} looks up into the lens again and smiles with ${his} whole face, and ${his} eyes shine.`,
  },
  wave: {
    holds: true, walks: true, ends: 'first',
    title: () => 'Goodbye',
    text: ({ name, vehicle, sits }) => (sits ? `You go on your way. ${name} sits in the ${vehicle} and waves goodbye.` : `You go on your way. ${name} waves goodbye.`),
    camera: ({ he, him, vehicle, sits }) => `The camera dollies backward at eye level, away from ${him}, slowly and at the same pace from the first moment to the last, until ${sits ? `the whole ${vehicle.toLowerCase()} can be seen` : `${he} is seen from head to feet, with the whole place around ${him}`}.`,
    motion: ({ He, his, can, brings, sits }) => `${He} stays ${sits ? 'in the seat' : 'on the same spot'}${brings ? ` and holds the ${can} against ${his} chest with one arm` : ''}. ${He} lifts ${brings ? `${his} other hand` : 'one hand'} high and waves slowly, again and again, and smiles warmly into the lens.`,
  },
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
  const side = vehicle && (doors(vehicle) ? 'closed door' : `side of the ${vehicle.toLowerCase()}`);
  return { ...cast, name: cast.name ?? 'Your hero', whom: cast.name ?? 'your hero', He: capital(cast.he), vehicle, side, sits: !!vehicle && sitsIn(first), brings, can: jerrycan(project), face: null, first };
}
export function storyOf(project, { brings = false, way = 'near' } = {}) {
  const me = about(project, brings);
  return ORDER[way].filter((id) => brings || !PARTS[id].brings).map((id) => {
    const { title, text, comes = false, busy = false, brings: gets = false, holds = false, walks = false, ends = null } = PARTS[id];
    return { id, way, title: title(me), text: text(me), comes, busy, brings: gets, holds: holds && brings, walks, ends, seated: me.sits, sits: me.sits && way === 'comes', turns: 'back' in PARTS[id] && !ONE_WAY.test(me.first) };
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
// what the hero wears. back: for a clip that is turned around, so it tells everything from the end. free: it ends on no picture, so the
// camera had better not go where nobody knows how it looks.
export function wordsFor(project, id, { brings = false, say = null, face = null, named = true, back = false, free = false } = {}) {
  const me = { ...about(project, brings), face };
  const part = PARTS[id];
  const { He, he, his, who, vehicle, first, sits } = me;
  const near = ORDER.near.includes(id);
  const looks = named ? looksOf(project, { seated: near && sits }) : null;
  const motion = say ? inItsWords(say, project, { holds: brings && !!part.holds }) : (back ? part.back : part.motion)(me);
  const camera = free && part.ends !== 'enlarged' ? null : part.camera?.(me);
  const parked = near && sits && doors(vehicle) ? 'stands still on its spot, with its wheels still and its door closed,' : 'stays parked where it is, with its wheels still,';
  return [
    `One continuous shot ${placeIn(first)} ${LIGHT[project.options.light] ?? 'in natural light'}${camera ? '.' : ', with the camera standing completely still at eye level.'}`,
    `${capital(who)} is all alone here.${looks ? ` From beginning to end ${he} looks like this: ${looks}.` : ''}`,
    camera,
    motion,
    `${vehicle ? `The ${vehicle.toLowerCase()} ${parked} and the` : 'The'} grass moves a little in the wind.`,
    `${He} stays ${looks ? 'this' : 'the'} same${{ drawn: ' hand-drawn', flat: ' hand-drawn', same: staysFlat(heroOf(project)) ? ' flat, hand-drawn' : '', real: ' three-dimensional' }[madeAs(heroOf(project))]} character all the time${looks ? '' : `, with ${his} own face, hair, headwear and clothes`}, in a place that looks filmed for real.`,
    // Without this, it often moves a cartoon character as in stop motion.
    'Every movement is smooth, fluid and continuous, with natural motion blur, as filmed by a real camera.',
    near ? 'The only sound is soft wind.' : `The only sounds are ${say ? 'soft wind and the small sounds of what happens' : back ? 'soft wind' : part.sounds(me)}.`,
  ].filter(Boolean).join(' ');
}

// How somebody goes on being made, see src/approval/ways.js. n: the picture that shows it, their own one, or the frame of the film when that isn't there.
const staysAs = (hero, n) => (staysSame(hero) ? `${staysFlat(hero) ? `${FLAT}, ` : ''}made in exactly the same style as in image ${n}, with the same lines, the same surfaces and the same colours`
  : hero?.drawn ? 'a hand-drawn figure' : 'a three-dimensional figure as in image 1, with real cloth and hair and no drawn outlines');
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
    `${He} stays ${staysAs(heroOf(project), alone ? 1 : 2)}. ${capital(his)} ${alone ? `face, ${his} ` : ''}pose, ${his} size, the spot where ${he} stands and the direction ${he} looks in are exactly those of image 1${alone ? '' : ', not those of image 2'}. ${capital(his)} hands are empty.`,
    'Everything else in image 1 stays exactly the same: the ground, the grass, the vehicle, the hills, the sky, the light, the strong colours and the camera. There is one character in the picture.',
    `${alone ? '' : 'Leave out the background of image 2. '}A clean, sharp picture. ${NO_TEXT}`,
  ].join(' ');
}

// Seen a little from below, a can with round edges turned into a flask that is pointed at the bottom.
const THE_CAN = 'It is a tall, rectangular can of real painted metal, with straight sides, a flat bottom and its handle on top.';

// How the picture model makes the picture that the handover ends on. Image 1 is the last picture of the part before, image 2 the can.
export function handoverPrompt(project) {
  const { He, he, his, who } = about(project, true);
  return [
    `Image 1 is a frame of a film. Change only one thing in it: ${who} now holds the big metal can from image 2 with both arms in front of ${his} chest, and hugs it. ${THE_CAN} It is as wide as ${his} whole chest. ${He} holds it upright, with its large front toward the camera, and low, with the handle below ${his} chin, so that ${his} whole face can be seen.`,
    `${He} looks into the camera with a small, relieved smile. ${capital(his)} face, headwear, hair, size and everything ${he} wears stay exactly the same as in image 1, and ${he} stays on the same spot.`,
    'Everything else in image 1 stays exactly the same: the ground, the grass, the vehicle, the hills, the sky, the light, the strong colours and the camera. There is one character and one can in the picture.',
    `Leave out the background of image 2. A clean, sharp picture. ${NO_TEXT}`,
  ].join(' ');
}

// On a drawing, stubble is a grey jaw with dots. Asked for real hair, the picture model makes a thick beard of it, unless it reads that
// this is skin.
function jawOf(looks, his) {
  const found = /\b(?:(\w+) )?(?:stubbl\w*|unshaven)\b/i.exec(looks ?? '');
  if (!found) return null;
  const colour = /^(gr[ea]y|dark|black|brown|light|red|blond)$/i.test(found[1] ?? '') ? `${found[1].toLowerCase()} ` : '';
  return `${capital(his)} jaw is bare, smooth skin with only a thin ${colour}shadow on it and a few tiny dark dots, as two days after shaving.`;
}

// How the picture model makes the picture that a part of the "near" way ends on. Image 1 is what it goes on from: a part of the first
// picture, enlarged, or the picture of the part before.
//   hero   how many of the person's own pictures of the hero go along: 0, 1 or 2
//   after  whether another picture shows from close by how the hero holds the can
export function aimPrompt(project, id, { brings = false, hero = 0, after = false } = {}) {
  const { He, he, him, his, who, vehicle, sits } = about(project, brings);
  const looks = looksOf(project, { seated: sits });
  const [car, door] = [vehicle?.toLowerCase() ?? null, !!vehicle && sits && doors(vehicle)];
  const jaw = jawOf(heroOf(project)?.description ?? looks, his);
  const light = `${KEEPS[project.options.light] ?? 'The light is a special one'}, exactly as bright or dark as in image 1.`;
  const rest = `Everything else in image 1 stays exactly the same: ${car ? `the ${car}${door ? ' with its closed door, its windscreen and its seats' : ''}, ` : ''}the ground, the grass, the hills, the sky, the light, the strong colours and the camera. There is one character${brings && PARTS[id].holds ? ' and one can' : ''} in the picture.`;
  const clean = `A clean, sharp picture. ${NO_TEXT}`;
  const stays = `${sits ? 'sits' : 'stands'} on the same spot`;
  if (id === 'near') return [
    'Image 1 is a frame of a film, enlarged and therefore soft. Paint the same frame again, sharp and full of fine detail.',
    light,
    `${capital(who)} in it ${hero ? `is exactly the character from image 2${hero > 1 ? ' and image 3, which show him from different sides' : ''}, with the same face, hair, headwear, clothes and body shape${looks ? `: ${looks}` : ''}` : `keeps the same face, hair, headwear and clothes${looks ? `: ${looks}` : ''}`}.`,
    `${He} ${sits ? `sits in the ${car}${door ? ' behind its closed door' : ''}, ` : 'stands '}on the same spot as in image 1, as large as there and turned the same way, with ${his} arms where they are in image 1. ${He} is tired and lonely: ${his} head is a little lowered and ${his} eyes look down.`,
    `${He} stays ${staysAs(heroOf(project), hero ? 2 : 1)}.`,
    jaw, rest, `${hero ? `Leave out the background of image 2${hero > 1 ? ' and image 3' : ''}. ` : ''}${clean}`,
  ].filter(Boolean).join(' ');
  if (PARTS[id].ends === 'look') return [
    `Image 1 is a frame of a film. Change only one thing in it: the look on the face of ${who}.`,
    light,
    id === 'wow' ? `${He} lifts ${his} eyes and looks straight into the camera. ${capital(his)} eyes are wide open, ${his} eyebrows are raised high and ${his} lips are a little apart. ${He} sees something wonderful and can't believe it.`
      : `${He} looks straight into the camera and smiles with ${his} whole face, with raised cheeks and shining eyes.`,
    `${capital(his)} head, hair, headwear, everything ${he} wears${brings && id === 'glad' ? `, the big can in ${his} arms` : `, ${his} arms`}, ${his} size and the spot where ${he} ${sits ? 'sits' : 'stands'} stay exactly the same.`,
    rest, clean,
  ].join(' ');
  if (id === 'gets') return [
    `Image 1 is a frame of a film. Change only one thing in it: ${who} now holds the big metal can from image 2 with both arms in front of ${his} chest${door ? `, above the door of the ${car}` : ''}, and hugs it. ${THE_CAN} It is as wide as ${his} whole chest. ${He} holds it upright, with its large front toward the camera, and low, with the handle below ${his} chin, so that ${his} whole face can be seen.`,
    light,
    `${He} looks into the camera with a small, relieved smile. ${capital(his)} face, headwear, hair, size and everything ${he} wears stay exactly the same as in image 1, and ${he} ${stays}.`,
    rest, `Leave out the background of image 2. ${clean}`,
  ].join(' ');
  return [
    `Image 1 is a frame of a film. Change only one thing in it: ${who} is happy now. ${He} looks straight into the camera with a wide, warm smile and waves with one hand, raised high beside ${his} head.${brings ? ` With ${his} other arm ${he} still hugs the big metal can from image 2 in front of ${his} chest, right below ${his} chin${door ? `, above the closed door of the ${car}` : ''}. ${THE_CAN}` : ''}`,
    light,
    after ? `Image 3 shows ${him} from close by. ${capital(his)} face, ${his} hair, ${his} headwear, ${his} clothes with their sleeves${brings ? ' and the can' : ''} are exactly those of image 3, but ${he} is as small as in image 1 and ${stays}.`
      : `${capital(his)} face, headwear, hair, size and everything ${he} wears stay exactly the same as in image 1, and ${he} ${stays}. The sleeve of the raised arm is as long as in image 1.`,
    jaw, rest, `${brings ? `Leave out the background of image 2${after ? ' and image 3' : ''}. ` : ''}${clean}`,
  ].filter(Boolean).join(' ');
}
