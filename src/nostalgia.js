// Cinematic Gaming Nostalgia: an original cartoon hero from a childhood game, met in a world that
// looks filmed, through the viewer's own eyes. Only wording lives here; src/runs.js does the work.
//
// Scenes write HERO where the hero is in the picture. The word is swapped for the hero's description
// only there, because a picture model paints everybody it reads about.
import { madeAs, staysFlat, staysSame } from './approval/ways.js';
import { FLAT } from './approval/words.js';
import { NARRATOR_RULES } from './narration.js';

export const HERO = 'HERO';
const heroWord = /(\bthe )?\bHERO\b/g;
export const hasHero = (text) => /\bHERO\b/.test(text);

export const LIGHTS = {
  red: { label: 'Red sunset', prompt: 'A breathtaking, once-in-a-lifetime sunset fills the whole upper half of the picture: towering layered clouds burn in deep crimson, blood red and blazing orange, lit from below, with molten gold edges and dark violet between them. The glowing orange-red sun, as small as in a real photograph, sits half behind the hills on the left and sends rays through the clouds. Rich, saturated colours and strong contrast. Red-orange light pours over the grass and everything on it, with long dark shadows falling to the right.' },
  golden: { label: 'Golden hour', prompt: 'Golden hour: a low golden sun on the left, a clear pale gold sky, long soft shadows falling to the right, warm haze in the air.' },
  dusk: { label: 'Blue dusk', prompt: 'Blue dusk just after sunset: a deep blue sky without clouds, the last orange strip on the horizon on the left, soft dim light.' },
  misty: { label: 'Misty morning', prompt: 'Misty early morning: a pale sun on the left through low fog, a white sky, dew on the grass, soft cool light.' },
};
export const DEFAULT_LIGHT = 'red';

export const PLAIN_HERO = 'a cartoon adventurer with a big round nose, a colourful jacket and an oversized backpack';

const FIGURE = 'Show it as a three-dimensional figure, as in a modern 3D animated film: smooth sculpted shapes, real cloth and hair, soft shading.';
const DRAWN = 'It is a flat, hand-drawn 2D cartoon, with thick black ink outlines around every shape and flat colours.';
// Somebody whose look stays as it is, see madeAs in src/approval/ways.js. FLUX needs to hear in which picture that look is, and nothing about 3D: with "as in
// a 3D animated film" beside "exactly the same face", it made another face.
// flat: their picture is a flat drawing, which it has to be told as well, see FLAT in src/approval/words.js.
const AS_THERE = (where, flat = false) => `made in exactly the same style as in ${where}: the same lines, the same surfaces and the same colours${flat ? `. It is ${FLAT}` : ''}`;
const madeLike = (one, where, none = FIGURE) => ({ same: `It is ${AS_THERE(where, staysFlat(one))}.`, flat: `It is ${AS_THERE(where)}. ${DRAWN}`, drawn: DRAWN }[where ? madeAs(one) : one?.drawn ? 'drawn' : 'real'] ?? none);
// How big a thing really is, because in a reference picture a fuel can is as large as a jeep. Said by the person, or known.
const SIZES = [
  [/\b(fuel|gas|petrol|jerry) ?(can|canister)\b/i, 'a full-size 20 litre can, half a metre tall, as high as a grown man\'s knee, of old painted steel with scratches and a little rust'],
  [/\btool ?box\b/i, 'full size, half a metre long, wider than two hands'],
  [/\b(jeep|car|buggy|truck|van)\b/i, 'full size, about four metres long, its bonnet as high as a grown man\'s chest'],
  [/\b(motor|dirt) ?bike|motorcycle\b/i, 'full size, about two metres long, its seat as high as a grown man\'s hips'],
];
const sizeOf = ({ size, name, type }) => (size ? `life-sized, ${size}` : SIZES.find(([word]) => word.test(name))?.[1] ?? (type === 'vehicle' ? 'a full-size vehicle that a grown man can drive' : 'life-sized, as big as in real life'));
const SAME_HERO = 'The cartoon hero is made in exactly the same style as there, but in a new pose.';
const COUNTS = ['', '', 'two views', 'three views', 'four views'];
const PLACES = ['first', 'second', 'third', 'fourth'];
const capital = (t) => t[0].toUpperCase() + t.slice(1);
const HAS_THE = /\b(the|a|an|this|that|my|your|his|her|its|their)\s+([\p{L}-]+\s+)?$/iu;

// What the viewer sees of themselves. A picture model paints whatever it reads about, also after "no" or "never", so the words
// for legs, knees or a body are left out completely instead of forbidden.
const BODY = /\b(viewer|photographer)('s)?\b[^.]*\b(knees?|legs?|lap|feet|foot|boots|shoes|thighs?|body|chest)\b/i;
const HANDS = /\b(the )?viewer's (own )?(two )?(bare )?hands?(, in [^,.]*sleeves,)?/gi;
const sentences = (text) => text.match(/[^.!?]+[.!?]*\s*/g) || [];
// Something large with a handle is carried by it. Told only a size in centimetres, FLUX makes it fit between two palms, so its
// size is given as a part of the picture.
const CARRIED = /\b((fuel|gas|petrol|jerry) ?(can|canister)|bucket|suitcase)\b/i;
const HOLDS = /\b(hold|holds|holding|carry|carries|carrying|grip|grips|grasp|lift|lifts)\b(?! (it |the [\p{L} ]+ )?(out|towards|over|up to)\b)/iu;
const WIDE = 'Beside it, a hand looks small.';
function inHand(sentence, plain) {
  const [thing] = CARRIED.exec(sentence) || [];
  if (!thing) return [capital(plain(sentence)), 'These two hands reach in from the bottom edge, close to the camera and in sharp focus, complete and natural, with bare forearms.'];
  if (HOLDS.test(sentence)) {
    return [`The photographer's own bare right arm reaches down into the picture from the lower right, and its fist is closed around the handle on top of the ${thing}, knuckles up.`,
      `It hangs heavily from this one fist, large and close to the camera: it is almost half as wide as the whole picture, fills the lower right part of it, and its bottom is cut off by the edge of the picture. ${WIDE}`];
  }
  return [capital(plain(sentence)), `The ${thing} is large and close to the camera: it is half as wide as the whole picture and fills the lower third of it. ${WIDE}`];
}
// A fuel can that the viewer carries is the exception: whatever the words say about its size, FLUX paints one that fits in a hand.
// So the scene is made without it, our own drawing of a full-size one in a fist is laid over that, and FLUX makes it real.
export const CAN = /\b((the|a|an|his|her) ([\p{L}-]+ ){0,2})?(fuel|gas|gasoline|petrol|jerry)[ -]?(can|canister|container|tank)\b/iu;
const VIEWER_HOLDS = /\bviewer\b[^.!?]*\b(hold|carr(y|ies)|grip|grasp|lift|bring)/i;
const USES_IT = /\b(pour|tilt|tip|empt|unscrew|put|set|place)/i;
const holdsCan = (sentence) => VIEWER_HOLDS.test(sentence) && CAN.test(sentence) && !USES_IT.test(sentence);
export const carriesCan = (visual) => sentences(visual).some(holdsCan);
export function withoutCan(visual) {
  const rest = sentences(visual).filter((s) => !holdsCan(s) && (!CAN.test(s) || hasHero(s)))
    // The hero still looks at it or reaches for it, which is towards the camera.
    .map((s) => s.replace(new RegExp(CAN, 'giu'), 'the camera').replace(/\b(at|for|towards) it\b/gi, '$1 the camera')).join('').trim();
  return hasHero(visual) && !hasHero(rest) ? `${rest} HERO stands about two metres away.`.trim() : rest;
}
const GLOW = { red: 'deep red-orange sunset light from the left', golden: 'warm golden light from the left', dusk: 'dim blue evening light', misty: 'soft, cool morning light' };
// own: image 1 shows the person's own can in the fist. Shown the can a second time, the model painted a second hand, and its lid as a watch.
// same: their drawing of the can stays as it is, and only the hand becomes real.
export const realCanPrompt = ({ light, about, own, same = false, noText }) => [
  own && same ? 'Image 1 is a drawing of a can that hangs from a fist. Make the fist and the forearm look real, as in a photograph. The can looks exactly as in image 1, made in exactly the same style as there: the same shape, the same parts, the same lines and the same colours.' : own ? 'Image 1 is a drawing of a can that hangs from a fist. Make the can, the fist and the forearm look real, as in a photograph. The can keeps exactly its shape, its parts and its colours, and becomes a solid thing of painted metal.'
    : 'Make the big fuel can, the fist and the forearm in image 1 look real, as in a photograph.',
  own ? about && `The can is ${about}.` : `The can is heavy old painted steel with worn paint, scratches, small dents and a little rust${about ? `. It is ${about}` : ''}.`,
  'The fist and the forearm are those of a real adult, with natural skin, knuckles, fingernails and fine hairs, and the fingers are closed around the handle. The wrist is bare.',
  `They are lit by ${GLOW[light]}, with soft reflections on the metal and darker shadows on the other side.`,
  'Keep the can exactly as large as in image 1, more than half as wide as the picture, in exactly the same place and held in the same way.',
  'There is one can and one hand. The background stays the same plain light grey, without any shadow on it.',
  noText,
].filter(Boolean).join(' ');

const SKY = /^\s*(the |a |an )?([\p{L}-]+ ){0,3}(sky|sun|sunset|sunrise|sunlight|light|clouds?|dusk|golden hour)\b/iu;
function throughTheirEyes(visual) {
  // The chosen light says what the sky looks like, so a sentence that is only about the sky would work against it.
  const kept = sentences(visual).filter((s) => !BODY.test(s) && (!SKY.test(s) || hasHero(s) || s.search(HANDS) >= 0));
  const hands = kept.filter((s) => s.search(HANDS) >= 0).map((s) => s.trim());
  const rest = kept.filter((s) => s.search(HANDS) < 0).join('').trim();
  const plain = (t) => t.replace(HANDS, 'the photographer\'s own two bare hands').replace(/\bthe viewer\b/gi, 'the camera').replace(/\bviewer\b/gi, 'camera');
  return {
    view: ['A tall photograph taken by somebody standing upright, with the camera at eye level, looking straight ahead.',
      ...(hands.length ? [
        ...new Set(hands.flatMap((h) => inHand(h, plain))),
      ] : ['Open ground fills the bottom of the picture.'])].join(' '),
    rest: plain(rest),
  };
}

// ---------- The parts of one long take, see take.js ----------
// Where the camera is in a scene, from how far away the words say the hero is. It is always the same place, seen from closer by or
// turned a little, like somebody who walks up with a camera. So the scenes differ, and one clip can still flow into the next.
const DISTANCES = [
  [/\bclose-up\b/i, 1.9], [/\b(one and a half|1[.,]5) (metres?|meters?|steps?)\b/i, 1.5], [/\b(one|1|half a) (metre|meter|step)\b/i, 1.65],
  [/\b(two|2) (metres|meters|steps)\b/i, 1.35], [/\b(three|3) (metres|meters|steps)\b/i, 1.18],
];
export function viewFor(visual, i = 0) {
  const near = DISTANCES.find(([words]) => words.test(visual))?.[1] ?? 1.03;
  // A vehicle that the scene is about has to stay in the picture.
  const zoom = !hasHero(visual) || anyVehicle([]).test(visual) ? Math.min(near, 1.08) : near;
  return {
    zoom, x: [0.5, 0.25, 0.75, 0.4, 0.6][i % 5], y: zoom > 1.3 ? 0.42 : 0.5, blur: zoom > 1.3 ? (zoom - 1) * 4 : 0,
    words: zoom > 1.8 ? 'It is an intimate close-up at eye level: the head and shoulders of the hero fill most of the picture, and the place behind is softly out of focus.'
      : zoom > 1.3 ? 'The hero is close to the camera, seen at eye level from the hips up and large in the picture, and the place behind is slightly out of focus.'
        : sitsIn(visual) ? 'The hero and the whole vehicle are seen at eye level.'
          : 'The whole hero is seen at eye level, from the head to the shoes, firmly on the ground.',
  };
}
// What the camera does on the way to the next picture.
const steps = (from, to) => (to > from + 0.1 ? 'The viewer slowly walks closer, with the small sway of real steps.' : to < from - 0.1 ? 'The viewer slowly takes a few steps back, with the small sway of real steps.' : 'The camera stays where it is and sways a little, like somebody breathing.');
// FLUX makes a drink out of a "fuel can". This is what it is.
const JERRY = 'big red metal jerry can with a handle on top';
const jerry = (text) => text.replace(new RegExp(CAN, 'giu'), (all) => `${/^(a|an) /i.test(all) ? 'a' : 'the'} ${JERRY}`);
export const heroHoldsCan = (visual) => /\bHERO\b[^.]*\b(hold|hug|carr|clutch|cradle|tilt|lift)/i.test(visual) && sentences(visual).some((s) => hasHero(s) && CAN.test(s) && !/\b(on the (grass|ground|track)|beside HERO)\b/.test(s));

// The words of a scene that are about the place, or nothing when it is only told together with the hero.
export function placeOnly(visual, uses = []) {
  const all = sentences(visual).filter((s) => !BODY.test(s) && s.search(HANDS) < 0 && !CAN.test(s));
  const rest = all.filter((s) => !hasHero(s)).join('').trim();
  const [vehicle] = anyVehicle(uses).exec(visual) ?? [];
  if (hasHero(visual) && !rest) return '';
  const place = rest || visual;
  const missing = [...(vehicle ? [vehicle] : []), ...uses.filter((u) => u.type === 'place').map((u) => u.name)].filter((name) => new RegExp(`\\b${name.replace(/[^\p{L}\d ]/gu, '.')}\\b`, 'iu').test(visual) && !place.toLowerCase().includes(name.toLowerCase()));
  return [place, ...missing.map((name) => (name === vehicle ? `The ${name} stands there, seen from the side.` : `Behind it are the ${name}.`))].join(' ');
}
// How large something of theirs is, and how it looks, for putIntoPrompt below.
export const lifeSize = (u) => sizeOf(u);
export const lookOf = (u, where) => (staysSame(u) ? AS_THERE(where, staysFlat(u)) : 'as a real, solid object');
// The place by itself, for flat drawings that are put into it afterwards. Painted together with them, a red evening became a drawing as well, five times out of
// five and whatever the words said (FLUX.2 klein, 30 December 2026). Painted first and without them it is a photograph, and it stays one.
// nameIn: finds a name in a text, see library.js.
const WHERE = /\b(?:in front of|next to|on|in|at|beside|near|along|across|by|under|behind|outside|inside|through|over|up|down)\s+((?:(?:a|an|the|some|two|several)\s+)?[^,.;:!?]+?)(?=\s+(?:and|with|while|as|who|that|which|on|in|at|by|beside|near|along|across|behind|under|next|holding|looks?|looking|waiting|waits?|about|until|so|where|to|toward|towards|for|from)\b|[,.;:!?]|\s*$)/giu;
const NO_PLACE = /\b(HERO|viewer|camera|me|my|his|her|its|their|it|him|them|hands?|arms?|laps?|knees?|hood|bonnet|roof|wheel|seat|door|window|face|head|shoulders?|chest|ground|air|distance|middle|front|side|back|background|foreground|picture|left|right|met(?:re|er)s?|steps?|light|sun|sunset|sky|clouds?|evening|morning|night|moment|feet|foot|close-up)\b/iu;
export const PLAIN_PLACE = 'A grassy hillside with a dirt track, far away from everything.';
const SOMEBODY = /\b(he|she|they|him|her|his|hers|them|their|theirs)\b/i; // "He looks sad" would bring somebody into it
export function emptyPlace(visual, uses = [], nameIn = null) {
  const things = uses.filter((u) => !['place', 'style'].includes(u.type) && u.name);
  const theirs = (t) => hasHero(t) || SOMEBODY.test(t) || t.search(HANDS) >= 0 || CAN.test(t) || BODY.test(t) || anyVehicle(uses).test(t) || (!!nameIn && things.some((u) => nameIn(u.name).test(t)));
  const all = sentences(visual);
  const told = all.filter((s) => !theirs(s) && !SKY.test(s)).map((s) => s.trim());
  const bare = (t) => t.replace(/^(a|an|the|some)\s+/i, '').toLowerCase();
  const more = [];
  for (const s of all.filter(theirs)) for (const [, where] of s.matchAll(WHERE)) if (!theirs(where) && !NO_PLACE.test(where) && ![...told, ...more].some((t) => t.toLowerCase().includes(bare(where)))) more.push(where.trim());
  return [...told, ...more.map((t) => `${capital(t)}.`)].join(' ') || PLAIN_PLACE;
}
// Puts things of theirs into a finished photograph of the place. things: [{ name, where, words, size, looks }], where: in which picture each is, looks: how it is made.
export const putIntoPrompt = ({ things, words = '', noText }) => {
  const names = listed(things.map((t) => `the ${t.name}`));
  const many = things.length > 1;
  return [
    `Image 1 is a photograph of a place with nobody in it. Put ${listed(things.map((t) => `the ${t.name} from ${t.where}`))} into it, ${many ? 'each ' : ''}exactly once, standing firmly on the ground.`,
    words,
    ...things.map((t) => `${capital(t.where)} shows the ${t.name}${t.words ? ` (${t.words})` : ''}. It is ${t.size}. Keep its exact shape, parts and colours, ${t.looks}. Leave out everybody in it.`),
    `Leave out the background${many ? 's' : ''} of ${listed(things.map((t) => t.where))}.`,
    things.some((t) => t.flat) && `${capital(many ? listed(things.filter((t) => t.flat).map((t) => `the ${t.name}`)) : names)} ${things.filter((t) => t.flat).length > 1 ? 'are flat 2D drawings, exactly as they are drawn in their own pictures, and stand' : 'is a flat 2D drawing, exactly as it is drawn in its own picture, and it stands'} in that photograph, at full size.`,
    'The photograph in image 1 stays exactly the same: the ground, the grass, the hills, the sky, the clouds, the sun and the strong colours, in the same positions.',
    'The light of the place falls on what stands there, with a bright edge on the side of the sun and dark contact shadows on the ground.',
    `A clean, sharp photograph with fine natural detail. ${noText}`,
  ].filter(Boolean).join(' ').trim();
};
// What the place shows already isn't told again, or it is painted twice.
export const heroOnly = (visual) => (hasHero(visual) ? sentences(visual).filter((s) => hasHero(s) || s.search(HANDS) >= 0).join('').trim() : visual);
export const noHeroPrompt = (noText) => `Remove every person, cartoon character, hand and can from image 1. What was behind them is seen instead: the same ground, grass, hills and sky, and the whole vehicle with its open seats if there is one. Everything else stays exactly the same: the light, the strong colours, the clouds and the camera. It is a clean, sharp photograph of a real place, with fine natural detail in the grass, the dirt and the clouds. ${noText}`;

export const emptyPrompt = (vehicle, noText) => `Remove the ${vehicle} from image 1. Where it was, the same ground, grass and hills go on, empty. Everything else stays exactly the same: the ground, the hills, the sky, the clouds, the sun, the strong colours and the camera. ${noText}`;

// "Image 2", or "the second picture from the left in image 2" when several had to share one.
const listed = (all) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
const KEEP = 'the same face, headwear worn the same way round, hair, body proportions, clothes and colours, with nothing added and nothing left out';

// The hero alone, for videos that copy a redrawn hero. refs: [{ role: 'master' | 'character', where }].
export const heroAlonePrompt = ({ star, refs = [], people, noText }) => {
  const master = refs.find((r) => r.role === 'master');
  const own = refs.filter((r) => r.role === 'character').map((r) => r.where);
  return [
    master && `${capital(master.where)} is the master for the look of the character in its middle. Copy this one character from it, and leave out everything else in it.`,
    own.length && `${capital(listed(own))} ${own.length > 1 ? 'show' : 'shows'} ${master ? 'the same character' : star?.person ? 'a person' : 'a cartoon character'}${own.length > 1 ? ' from different sides' : ''}${star?.description ? ` (${star.description})` : ''}.`,
    !master && star?.person ? 'Turn this person into a clearly made-up cartoon character with exaggerated, simple shapes, never a lifelike human, and keep the hairstyle, colours and clothes.'
      : refs.length ? `Keep this character exactly: ${KEEP}.` : `A cartoon character: ${people || PLAIN_HERO}.`,
    'Show the character once, alone, the whole body from the top of the head to the shoes, standing upright in the middle, turned a little to the side so that the headwear is seen from the front and the side, with both arms hanging down and a calm face, on a plain light grey background.',
    madeLike(star, own.length ? listed(own) : null, `${FIGURE} There are no drawn outlines.`),
    noText,
  ].filter(Boolean).join(' ');
};

const SITS = /\bHERO\b[^.]*\b(sits?|sitting|wheel|seat|drives|driving|rides|riding|handlebars?)\b/i;
export const sitsIn = (visual) => SITS.test(visual) && anyVehicle([]).test(visual);
const LEFT_OUT = [
  [(s) => BODY.test(s), 'The model paints legs and knees as soon as it reads about them.'],
  [(s) => SKY.test(s) && !hasHero(s) && s.search(HANDS) < 0, 'The sky and the light come from the place, so that they stay the same in every scene.'],
];
// The words for one scene, in pieces, so that somebody can see which ones are their own. refs: what images 2 to 4 show:
// whole: everything is painted together, the can in the viewer's hand too unless it is laid in afterwards, and image 1 only shows the place and the light. closer: the vehicle in
// image 1 was moved closer by the app. oneLook: the first picture of the hero decides about the clothes.
//   { role: 'hero' (redrawn) | 'character' | 'guide' (the hero with the can, for its size) | 'other' | 'thing', name, description, where }
// Returns { pieces: [{ text, by: 'you' | 'app', why }], dropped: [{ text, why }] }.
// star: whose way decides how the hero is made.   same: this thing stays as it is in its own picture
export function scenePieces({ visual, first = false, camera, refs = [], star, nameIn, empty = true, uses = [], whole = false, laid = false, closer = false, oneLook = false, noText }) {
  const dropped = [];
  let words = visual;
  const carried = whole && !laid && carriesCan(visual);
  if (carriesCan(visual) && !carried) {
    words = withoutCan(visual);
    for (const s of sentences(visual)) if (holdsCan(s)) dropped.push({ text: s.trim(), why: 'The can in your hand is laid into the finished picture, so that it is always full size and only there once.' });
  }
  if (first && !whole) {
    const told = heroOnly(words);
    for (const s of sentences(words)) if (!told.includes(s.trim())) dropped.push({ text: s.trim(), why: 'The place shows this already. Told twice, it is painted twice.' });
    words = told;
  }
  const kept = sentences(words).filter((s) => {
    const why = LEFT_OUT.find(([test]) => test(s))?.[1];
    if (why) dropped.push({ text: s.trim(), why });
    return !why;
  }).join('');
  const can = refs.find((r) => r.role === 'thing' && CAN.test(r.name));
  const named = (text) => refs.filter((r) => r.role === 'other').reduce((t, r) => t.replace(nameIn(r.name), `the other cartoon character from ${r.where}`), text.replace(/(^|[.!?]\s+)(?:the )?HERO\b/g, '$1The cartoon hero').replace(heroWord, 'the cartoon hero'));
  const { rest, view } = throughTheirEyes(kept);
  const seen = kept.search(HANDS) >= 0 ? view.replace(/^.*?straight ahead\.\s*/, '') : '';
  const hands = !carried ? seen : can ? seen.replace(new RegExp(CAN, 'giu'), (all) => `${/^(a|an|the) /i.test(all) ? 'the ' : ''}big metal can from image ${can.image}`) : jerry(seen);
  const theirs = named(can ? rest.replace(new RegExp(CAN, 'giu'), `the big metal can from ${can.where}`) : jerry(rest));
  const shown = hasHero(kept);
  const stays = staysSame(star);
  const [vehicle] = anyVehicle(uses).exec(kept) ?? [];
  const sits = shown && sitsIn(kept);
  const holds = shown && heroHoldsCan(kept);
  const guide = refs.find((r) => r.role === 'guide');
  const things = refs.filter((r) => r.role === 'thing');
  const made = refs.find((r) => r.role === 'hero');
  const own = refs.filter((r) => r.role === 'character').map((r) => r.where);
  const looks = made?.where ?? own[0] ?? guide?.where;
  const about = refs.find((r) => ['character', 'guide', 'hero'].includes(r.role) && r.description)?.description;
  const app = (text, why) => ({ text, by: 'app', why });
  const pieces = [
    whole ? app(`Make one new photograph with everything in it. Image 1 shows ${closer ? `the place, the light and the ${vehicle.toLowerCase()}, seen from where the camera is: keep the same camera, and the same ${vehicle.toLowerCase()}, as large and in the same spot, standing firmly on the ground. Keep` : 'the place and the light:'} the same ground, hills, sky, clouds, sun and strong colours.${shown ? ' The cartoon hero is in it exactly once.' : ''}`, 'Everything is painted together, in the approved place and light.')
      : app(`Image 1 is a photograph of a place${empty ? ' with nobody in it' : ''}.${shown ? ` Put the cartoon hero into it, exactly once${holds ? ', together with the can' : ''}.` : ' Make the same photograph again, with this:'}`, 'Puts the hero into the approved place, once.'),
    shown && made && app(`${capital(made.where)} shows the cartoon hero.${own.length ? ` ${capital(listed(own))} ${own.length > 1 ? 'show' : 'shows'} the same hero in the original pictures, which decide about the face, the headwear and the clothes.` : ''}${about ? ` It is ${about}.` : ''}`, 'Says which picture shows your character.'),
    shown && !made && own.length > 0 && app(`${capital(listed(own))} ${own.length > 1 ? 'show the cartoon hero from different sides' : 'shows the cartoon hero'}${about ? ` (${about})` : ''}.`, 'Says which picture shows your character.'),
    shown && !made && oneLook && own.length > 1 && app(`The clothes and the headwear are exactly those in ${own[0]}.`, 'Your pictures may show different clothes, and mixed they look like nobody.'),
    guide && app(`${capital(guide.where)} shows how large the can is next to the hero: as wide as the whole chest, with a handle on top.`, 'Words alone make the can too small.'),
    { text: capital(theirs || ''), by: 'you' },
    laid && holds && app('The can that the hero holds is as wide as the whole chest, with a handle on top.', 'Otherwise the can comes out too small.'),
    hands && app(hands, carried ? 'The can in your hand, painted with everything else.' : 'How your own hands are seen.'),
    laid && shown && camera && camera.zoom <= 1.3 && !sits && app('The hero is close to the camera and large, a little left of the middle, with the whole face clearly seen. Open grass fills the lower right.', 'Leaves room for the can in your hand, which is laid in afterwards.'),
    shown && camera && !(laid && camera.zoom <= 1.3) && app(camera.words, 'How close the camera is, from the distance in your description.'),
    sits && app(`The hero sits low inside the ${vehicle.toLowerCase()}, down in its driver's seat, between the windshield and the seat back, with both hands on its own steering wheel. The ${vehicle.toLowerCase()} is a full-size, real one, much larger than the hero: the head is only about as wide as half the windshield, and the door hides everything below the chest. The only steering wheel is the one that belongs to the ${vehicle.toLowerCase()}.`, 'Somebody who sits at the wheel is smaller than the vehicle, and can\'t stand on the ground as well.'),
    shown && vehicle && !sits && !new RegExp(`\\b(in|inside|into|on|onto|under|behind) (the |his |her )?([\\p{L}-]+ ){0,2}${vehicle}\\b`, 'iu').test(kept) && app(`The hero is outside, on the ground beside the ${vehicle.toLowerCase()}, and its seats are empty.`, 'Otherwise the model likes to put somebody behind the wheel.'),
    shown && !whole && app('The feeling is subtle and believable, and shows mostly in the eyes and the brows.', 'Quiet feelings, as you asked.'),
    shown && app(`${looks ? `The hero looks exactly as in ${looks}: ${KEEP}. ${/\bcap\b/i.test(about ?? '') ? 'The cap has one single brim. ' : ''}Only the pose and the expression are new. ` : ''}${madeLike(star, looks, `${FIGURE} There are no drawn outlines.`)}${looks && staysFlat(star) ? ` The hero is a flat 2D drawing, exactly as drawn in ${looks}, and stands in a real photograph. Everything around the hero is that real photograph.` : ''}`, stays ? 'Keeps your character as it is in your picture.' : 'Keeps your character the same, in the look you chose (3D or drawn).'),
    ...(whole ? [things.length > 0 && app(`${capital(listed(things.map((r) => `${r.where} shows the ${CAN.test(r.name) ? 'can' : r.name.toLowerCase()}`)))}. Keep ${things.length > 1 ? 'their' : 'its'} exact shape, parts and colours, ${things.every((r) => r.same) ? AS_THERE(things.length > 1 ? 'those pictures' : things[0].where, things.length === 1 && things[0].flat) : `made of real metal, glass and paint${things.some((r) => r.same) ? `, but the ${listed(things.filter((r) => r.same).map((r) => (CAN.test(r.name) ? 'can' : r.name.toLowerCase())))} ${AS_THERE('its own picture')}` : ''}`}.`, 'Uses your own pictures of the things.')] : things.map((r) => app(`${capital(r.where)} shows the ${CAN.test(r.name) ? 'can' : r.name.toLowerCase()}${r.description ? ` (${r.description})` : ''}. Keep its exact shape, parts and colours, ${r.same ? AS_THERE(r.where, r.flat) : 'as a real, solid object'}.`, `Uses your picture of ${r.name}.`))),
    ...refs.filter((r) => r.role === 'other').map((r) => app(`${capital(r.where)} shows the other cartoon character${r.description ? ` (${r.description})` : ''}. Keep the same face, clothes and colours${r.same ? `, ${AS_THERE(r.where, r.flat)}` : ''}.`, `Uses your picture of ${r.name}.`)),
    vehicle && app(`There is exactly one ${vehicle.toLowerCase()}, the one from image 1${whole ? '' : ', and it stays where it is'}.`, 'Prevents a second one.'),
    !whole && app('The place in image 1 stays exactly the same: the ground, the hills, the sky, the clouds, the sun and the strong colours, in the same positions.', 'Keeps the place and the light the same in every scene.'),
    refs.length > 0 && app(`Leave out the backgrounds of ${refs.length > 1 ? 'the other images' : refs[0].where}.`, 'Only the character and the things are copied from your pictures.'),
    shown && app(whole ? `The same sunlight falls on the hero${laid ? ' and the things' : ', the things and the hand'}, with a bright edge on the side of the sun and dark contact shadows.` : `${stays ? 'The hero stands right there in the place, tinted by the same light' : 'The hero is really there, photographed together with the place: the same light and colours on the skin and the cloth'}, a bright edge on the side of the sun, soft reflections, and dark contact shadows where something touches something else.`, 'Makes the hero belong in the place.'),
    app(`A clean, sharp photograph ${whole ? 'of a real place: uneven grass, dirt, and haze in the distance' : 'with fine natural detail'}. ${noText}`.trim(), 'No grain, no painted look, no writing.'),
  ].filter((p) => p && p.text);
  return { pieces, dropped };
}

// The hero faces the camera, unless the scene says otherwise.
const TURNED = /\bHERO\b[^.]*\b(walks? away|drives?|leaves|runs? away|from behind|his back|her back|over one shoulder|back turned)\b/i;
const BUSY = /\bHERO\b[^.]*\blook(s|ing)? (at|into|down|under|for|up at)\b(?! the viewer)/i;
const facing = (visual) => (!hasHero(visual) || TURNED.test(visual) ? ''
  : `The cartoon hero is turned towards the camera, seen from the front, with the whole face visible${BUSY.test(visual) ? '' : ', and looks straight into the lens'}.`);

// sheets: what the one or two pictures that FLUX copies from show, see referencesFor in runs.js.
//   { kind: 'characters' | 'things', shows: [{ type, name, description, person, drawn, size, views, hero }] } or { kind: 'scene', hero }
export function heroPicturePrompt({ visual, hero, light, sheets = [], noText, nameIn }) {
  const supplied = sheets.flatMap((sheet, n) => (sheet.shows || []).map((s, k) => {
    const where = sheet.shows.length === 1 ? `image ${n + 1}` : `the ${PLACES[k]} picture from the left in image ${n + 1}`;
    return { ...s, where, called: s.hero ? 'cartoon hero' : `${{ character: 'cartoon character', place: 'place', scene: 'scene', style: 'look' }[s.type] ?? s.name.toLowerCase()} from ${where}` };
  }));
  const characters = supplied.filter((s) => s.type === 'character');
  const copied = characters.some((s) => s.hero); // the hero comes from pictures, so words about the looks would only disagree

  // Names of people and places are swapped for what they are, because a picture model likes to paint names.
  const swap = (text) => {
    let words = text.replace(heroWord, 'the cartoon hero');
    for (const [i, s] of supplied.entries()) if (s.name) words = words.replace(nameIn(s.name), `\u0000${i}\u0000`);
    return words.replace(/\u0000(\d+)\u0000/g, (_, i, at, all) => `${HAS_THE.test(all.slice(0, at)) ? '' : 'the '}${supplied[i].called}`);
  };
  const { view, rest } = throughTheirEyes(visual);

  const about = supplied.map((s) => {
    if (s.type === 'scene') return `${capital(s.where)} shows the same place a moment earlier. Use its sky, clouds, sun, light and hills, seen from a new camera position. ${copied && s.withHero ? SAME_HERO : 'Leave out everybody in it.'}`;
    if (s.again) return `${capital(s.where)} shows the same ${s.hero ? 'cartoon hero' : s.type === 'character' ? 'character' : 'thing'} from another side.`;
    const shows = `${capital(s.where)} shows ${s.hero ? 'the cartoon hero' : s.type === 'character' ? 'another cartoon character' : `the ${s.type === 'place' ? 'place' : s.name.toLowerCase()}`}${s.views > 1 ? `, the same one in ${COUNTS[s.views]}` : ''}${s.description ? ` (${s.description})` : ''}.`;
    if (s.person) return `${shows} Turn this person into a clearly made-up cartoon character with exaggerated, simple shapes, never a lifelike human, and keep the hairstyle, colours and clothes. ${madeLike(s, s.where)}`;
    if (s.type === 'character') return `${shows} Keep this character exactly: the same face, head shape, body proportions, clothes and colours. ${madeLike(s, s.where)}`;
    if (s.type === 'style') return `${capital(s.where)} shows only the look: take the light, the colours and the mood from it, and none of the things or people in it.`;
    if (s.type === 'place' && s.way === 'preserve') return `${shows} The place in the new picture is exactly this one: the same land, the same things in the same places and the same colours, ${AS_THERE(s.where)}. Leave out everybody in it.`;
    if (s.type === 'place') return `${shows} Take only the shapes of the land from it, as real, photographed land under the sky described above. Leave out everybody in it.`;
    if (staysSame(s)) return `${shows} It is ${sizeOf(s).replace(/, of old painted steel.*$/, '')}. Keep its exact shape, parts and colours, ${AS_THERE(s.where, staysFlat(s))}. Leave out everybody in it.`;
    return `${shows} It is ${sizeOf(s)}. Keep its exact shape, parts and colours, but make it a real, solid object of real materials, as in a photograph. The black lines around it are only the ink of the drawing. Leave out everybody in it.`;
  });
  for (const [n, sheet] of sheets.entries()) {
    if (sheet.kind !== 'scene') continue;
    about.push(sheet.hero && !copied && hasHero(visual)
      ? `Image ${n + 1} shows the cartoon hero, the place and the light. Keep the hero exactly the same: the same face, hair, clothes, colours, style and proportions, but in a new pose.`
      : `Image ${n + 1} shows the same place a moment earlier. Use its sky, clouds, sun, light and hills, seen from a new camera position. ${copied && sheet.hero ? SAME_HERO : `Leave out the cartoon hero and everybody else in image ${n + 1}.`}`);
  }
  const shown = hasHero(visual) || characters.length > 0;
  const drawn = characters.some((c) => c.drawn);
  const asIs = characters.length > 0 && characters.every(staysSame);
  // Flat drawings that stay as they are, the vehicle and the things too, see FLAT in src/approval/words.js.
  const flat = supplied.filter((s) => s.type !== 'place' && staysFlat(s));
  const [heroes, others] = [flat.filter((s) => s.type === 'character'), flat.filter((s) => s.type !== 'character').map((s) => `the ${s.name.toLowerCase()}`)];
  const flats = listed([...(heroes.length ? [`the cartoon ${heroes.length > 1 ? 'characters' : heroes[0].hero ? 'hero' : 'character'}`] : []), ...others]);
  // What is where comes first, because a picture model listens best to the beginning.
  return [
    swap(view),
    // A picture that shows the look decides about the light too.
    `${supplied.some((s) => s.type === 'style') ? '' : LIGHTS[light].prompt} The same light and colour fall on everything, with natural shadows where things touch the ground.`.trim(),
    swap(rest),
    facing(visual),
    ...about,
    supplied.length && 'Leave out the backgrounds, buttons, numbers and writing of the reference pictures.',
    sheets.length && 'Create one completely new picture with a new camera position.',
    flat.length > 0 && `${capital(flats)} ${heroes.length > 1 || heroes.length + others.length > 1 ? 'are flat 2D drawings, exactly as they are drawn in their own pictures, and they stand' : 'is a flat 2D drawing, exactly as it is drawn in its own picture, and it stands'} in a real photograph, at full size. The ground, the grass, the hills and the whole sky with its clouds are that real photograph of a real place.`,
    shown && !heroes.length && (characters.length
      ? `Only the cartoon characters look ${asIs ? 'exactly as in their own pictures' : drawn ? 'drawn, like a cartoon cel standing in a real photograph' : 'like figures from a 3D animated film'}, at full size and really there. Everything else is a real photograph of a real place.`
      : `The cartoon hero is ${hero || PLAIN_HERO}. ${FIGURE.replace('Show it as', 'The hero is')} The hero is the only made-up thing in the photograph, at full size and really there.`),
    shown && (drawn ? 'The flat colours of the hero are tinted by this light, with one bright edge on the side of the sun, and the hero throws a real shadow on the ground.'
      : 'The light falls on the hero too, with a bright edge on the side of the sun.'),
    'Shot on location with a full-frame camera: real grass, dirt, hills and clouds with fine natural detail, clean and sharp.',
    noText,
  ].filter(Boolean).join(' ');
}

// ---------- Scenes that somebody wrote themselves ----------
// "Scene 1: … Scene 2: …" is filmed as it stands. Only the hero is called HERO, so that the right pictures are used.
// Returns null when the idea isn't written like that, and otherwise { scenes: [text], before }: before is what comes ahead of the first.
export function ownScenes(idea) {
  const parts = String(idea).split(/(?:^|\s)(?:scene|shot)\s*\d+\s*[:.)–-]\s*/i);
  const scenes = parts.slice(1).map((t) => t.trim()).filter(Boolean);
  return scenes.length > 1 ? { scenes, before: parts[0].trim() } : null;
}
export function callHero(text, name, nameIn) {
  const words = text.replace(/\b(the|my) (hero|(main )?character)\b/gi, 'HERO');
  const named = name ? words.replace(nameIn(name), 'HERO') : words;
  return hasHero(named) ? named : named.replace(/\b(he|she|they|him|her|them)\b/i, 'HERO');
}

// ---------- What the viewer brings ----------
const FUEL = /\b(gas|gasoline|petrol|jerry|fuel)[ -]?(can|canister|container)\b/gi;
const BRINGS = /\bI\b[^.!?]*\b(bring|give|carry|hand|deliver|hold|help|come|show up|arrive|have|refuel|fill)/i;
const GOES_TO_GET = /\bI\b[^.!?]*\b(find|look for|search|pick(ing)? up|go and get|fetch)/i;
// The prop that the viewer has in their hands from the start: "he runs out of gas and I bring him the fuel can".
export function broughtBy(idea, uses, nameIn) {
  // Without a saved prop, the words are enough.
  const said = CARRIED.exec(idea)?.[0].toLowerCase() ?? (/\bout of (gas|fuel|petrol)\b|\b(bring|give|carry|hand|deliver|hold)\w*\b[^.!?]*\b(gas|fuel|petrol) tank\b/i.test(idea) ? 'fuel can' : null);
  const saved = uses.filter((u) => u.type === 'prop');
  const props = saved.length || !said ? saved : [{ type: 'prop', name: said }];
  const empty = /\bout of (gas|fuel|petrol)\b/i.test(idea) && props.find((p) => p.name.search(FUEL) >= 0);
  if (GOES_TO_GET.test(idea)) return null;
  if (empty) return empty;
  if (!BRINGS.test(idea)) return null;
  return props.find((p) => nameIn(p.name).test(idea)) || (props.length === 1 ? props[0] : null);
}
// A small writer model forgets such things, so they are put right here: the hero is in every scene, and what the viewer brings
// is in their hands in the first one.
export function putRight(scenes, uses, brought, nameIn) {
  const can = [...uses, ...(brought ? [brought] : [])].find((u) => u.type === 'prop' && u.name.search(FUEL) >= 0);
  if (can) for (const s of scenes) for (const key of ['visual', 'motion']) s[key] = s[key].replace(FUEL, can.name);
  if (uses.some((u) => u.type === 'character')) {
    for (const s of scenes) if (!hasHero(s.visual) && !uses.some((u) => u.type === 'character' && nameIn(u.name).test(s.visual))) s.visual += ' HERO waits about four metres away in the background and looks at the viewer.';
  }
  const [first] = scenes;
  nobodyDrives(scenes, uses);
  if (!brought || !first) return;
  const has = (t) => nameIn(brought.name).test(t);
  const without = (t) => {
    if (!has(t) || t.search(HANDS) >= 0) return has(t) ? '' : t;
    // Only the part about the prop goes, when the sentence is about more: "HERO stands by the Jeep, with the Fuel can beside him."
    const left = t.replace(/\s*(next to|beside|near|by) (him|her|it|them)(?=[.!?]*\s*$)/, '').replace(/[.!?]*\s*$/, '').split(/,\s*|\s+(?=and\b|with\b|next to\b|beside\b|near\b)/).filter((part) => !has(part));
    return left.length && /\p{Lu}/u.test(left[0]) ? `${left.join(' ')}. ` : '';
  };
  const rest = sentences(first.visual).filter((t) => t.search(HANDS) < 0 || has(t)).map(without).join('').trim();
  first.visual = `${rest || 'HERO stands on a grassy hillside, about four metres away.'} The viewer's two hands hold the ${brought.name} ${/can|canister|box|bucket|bag|case|lantern/i.test(brought.name) ? 'by its handle' : 'firmly'}.`;
}

// A video model likes to let a vehicle drive off by itself. It moves only when the hero is at the wheel, also in the picture.
const VEHICLE = 'jeep|pick-?up|truck|car|van|bus|buggy|tractor|motorbike|motorcycle|scooter|boat|rover|vehicle';
const DRIVES = /\b(drives?|driving|rolls?|rolling|pulls? (away|off|out)|speeds?|races?|rides?|sets? off|moves? off|takes? off)\b/i;
const AT_THE_WHEEL = /\bHERO\b[^.]*\b(wheel|sits in|seat|drives|driving|rides|riding|handlebars?)\b/i;
const anyVehicle = (uses) => new RegExp(`\\b(${[...uses.filter((u) => u.type === 'vehicle').map((u) => u.name.replace(/[^\p{L}\d ]/gu, '.')), VEHICLE].join('|')})\\b`, 'iu');
// The vehicle that a text is about, as it is called there.
export const vehicleIn = (text, uses = []) => anyVehicle(uses ?? []).exec(text)?.[0] ?? null;
export function nobodyDrives(scenes, uses = []) {
  const vehicle = anyVehicle(uses);
  for (const s of scenes) {
    let moves = false;
    for (const key of ['visual', 'motion']) {
      s[key] = sentences(s[key]).map((t) => {
        if (!DRIVES.test(t) || !vehicle.test(t)) return t;
        if (hasHero(t)) { moves = true; return t; }
        return `The ${vehicle.exec(t)[0]} stands still. `;
      }).join('').trim();
    }
    if (moves && !AT_THE_WHEEL.test(s.visual)) s.visual += ` HERO sits at the wheel of the ${vehicle.exec(`${s.motion} ${s.visual}`)[0]}.`;
  }
}

// next: the scene that this one flows into. The clip ends on its picture.
export const heroClipPrompt = ({ motion, visual }, next) => [
  `One continuous first-person shot, no cuts, no scene change. A natural handheld camera at eye level. ${next ? steps(viewFor(visual, 0).zoom, viewFor(next.visual, 0).zoom) : steps(1, 1)}`,
  capital((motion || 'Very small natural movement. Quiet outdoor sound.').replace(/(^|[.!?]\s+)(?:the )?HERO\b/g, '$1The cartoon hero').replace(heroWord, 'the cartoon hero')),
  next && `It flows without a break into this: ${throughTheirEyes(next.visual).rest.replace(/(^|[.!?]\s+)(?:the )?HERO\b/g, '$1The cartoon hero').replace(heroWord, 'the cartoon hero')}`,
  hasHero(`${visual} ${motion}`) && 'The cartoon hero stays in exactly the same art style, with the same face, clothes and proportions, while the world around stays photographic. The face shows every feeling, the hero blinks and breathes, and every step touches the ground.',
  !DRIVES.test(motion) && new RegExp(`\\b(${VEHICLE})\\b`, 'i').test(`${visual} ${motion}`) && 'The vehicle stays parked where it is, with its wheels still.',
  'Everything keeps the same shapes and colours from the first frame to the last.',
  'Natural sound only, no speech, no music.',
].filter(Boolean).join(' ');

// The whole video is one take: every clip starts on the last frame of the one before and ends on the picture of the next scene,
// so nothing jumps, and small faults can't add up from clip to clip.
export const inTakes = (scenes, narrated = false) => scenes.map((s, i) => ({ ...s, narration: narrated ? s.narration : '', follows: i > 0 }));

export function heroWriterPrompt({ idea, count, seconds, uses = [], brought, narrator = false, arc }) {
  const [hero, ...others] = [uses.find((u) => u.type === 'character'), ...uses.filter((u) => u.type !== 'style')].filter((u, i, all) => all.indexOf(u) === i && (u || i === 0));
  const about = (u) => `${u.name}${u.description ? `, ${u.description}` : ''}`;
  const given = [
    hero && `- The hero is ready: ${about(hero)}. Still write HERO in the pictures.`,
    ...others.map((u) => `- A ${u.type} is ready: ${about(u)}. Write its name, ${u.name}, in every picture that shows it, and don't describe its looks.`),
    brought && `- The viewer arrives with the ${brought.name}. In the first picture, the viewer's two hands hold it. It is nowhere else until the viewer gives it to HERO.`,
  ].filter(Boolean);
  const system = `You write short vertical videos in which somebody meets a cartoon hero like those from their childhood games, out in the real world. The viewer sees everything through their own eyes. A video is a row of ${seconds} second AI clips. A picture model makes the opening picture of a clip, then a video model makes it move.

The story:
- ${narrator ? 'It is told with pictures and one narrator. Nobody in the pictures speaks, and there is no writing.' : 'It is told only with pictures. No narrator, no speech, no writing.'}
- It is one single take without cuts. It all happens in the same place. The viewer only walks closer or steps back, and what changes from scene to scene is what HERO does and feels. Say in every picture how far away HERO is, from four metres down to one, and make the most touching one "a close-up of HERO". Feelings are small and believable, mostly in the eyes.
- It is one meeting with one small problem, like a task in an old game. The first scene shows something wonderful and strange at once. Then the viewer walks up, finds the problem, helps with their own hands, and the hero is grateful. The last scene is a quiet, touching goodbye.
- With few scenes, tell less: with one scene, only the meeting.

${arc ? `What happens in each scene. HERO has waited for years for the viewer, a friend from childhood. The handover and the quiet change in HERO's face, from loneliness over disbelief and recognition to relief and happiness, are the heart of it. Keep this order:\n${arc.map((b, i) => `${i + 1}. ${b.title}: ${b.visual} ${b.motion}`).join('\n')}\nBegin the first picture with one sentence that is only about the place from the idea.\n\n` : ''}${given.length ? `What is ready, and belongs in the story:\n${given.join('\n')}\n\n` : ''}Rules for "same":
- One or two sentences that describe the hero's body, face, hair and clothes with colours. An original design, never a character from an existing game, film or show.${hero ? ' Leave it empty, because the hero is ready.' : ''}

Rules for "picture":
- Two or three plain sentences about one frozen moment: the place, the objects, how far away everything is, and what is where.
- Write HERO wherever the hero is in the picture, and never describe the hero's looks there.${hero ? '' : ' Leave the hero out of a scene that is only about an object.'}
- The picture model remembers nothing, so describe the place and the important object in full every time.
${hero ? '- HERO is in every picture. While the viewer handles an object, HERO waits a few metres away in the background.\n' : ''}- In a scene with the hero, say that HERO looks at the viewer, unless HERO is walking or driving away.
- An object is in one place only: in the viewer's hands, in HERO's hands, or on the ground.
- Either the viewer's two hands hold or touch one named object at the bottom of the picture, or leave hands out completely. Never mention the viewer's face, legs or feet.
- Leave out the sky, the sun, the weather and the colour of the light, because the app adds the same ones to every picture.
- Only the hero is a cartoon figure. Everything else is real, worn and ordinary.
- No readable words, logos or brand names.

Rules for "motion":
- One or two sentences with one simple movement that fits in ${seconds} seconds, such as walking three steps closer, reaching out, lifting an object or turning the head. Then what the hero does, written with HERO. Then the natural sounds.
- The movement ends exactly where the next picture begins, because the scenes flow into each other.
- A vehicle moves only while HERO sits at its wheel, and then its picture says so. Otherwise it stands still.
${narrator ? `\n${NARRATOR_RULES(seconds)}\n` : ''}
Answer with JSON only, in exactly this form:
{"title": "...", "same": "the hero's description", "shots": [{"title": "...", "picture": "...", "motion": "..."${narrator ? ', "line": "..."' : ''}}]}`;
  return { system, user: `Write exactly ${count} scenes for this idea:\n${idea}` };
}

const BEATS = [
  ['The meeting', 'HERO stands about ten metres away on a dirt track across a grassy hillside, beside something that has clearly gone wrong, and looks round in surprise.', 'The viewer walks three slow steps closer along the track. HERO lifts one arm and waves. Footsteps on gravel, soft wind.'],
  ['The problem', 'HERO is three metres away and points at the broken thing with a worried face.', 'The viewer stops. HERO points, then looks back up. Wind in the grass.'],
  ['What is needed', 'An old metal toolbox lies in the long grass beside the track, two metres away, with the evening light on its lid.', 'The viewer turns towards the toolbox and steps closer. Grass rustles.'],
  ['Picking it up', 'The viewer\'s two hands hold the handle of an old metal toolbox just above the long grass.', 'The hands lift the toolbox slowly. Metal rattles softly.'],
  ['Helping', 'The viewer\'s two hands hold out an old metal toolbox. HERO reaches for it with both arms, one metre away, eyes wide.', 'HERO takes hold of the toolbox and hugs it. A soft metal rattle.'],
  ['It works', 'HERO jumps for joy on the dirt track, two metres away, arms in the air.', 'HERO lands and laughs without a sound. Birds take off from the grass.'],
  ['Thank you', 'HERO stands one metre away, one hand on the heart, looking straight up at the viewer.', 'HERO slowly nods and smiles. The wind drops.'],
  ['Goodbye', 'HERO walks away along the ridge of the hill, small against the sky, and looks back over one shoulder.', 'HERO waves once more. The viewer stands still. Crickets, soft wind.'],
];
// For when the local writer can't be used. Fewer scenes keep the meeting, the help and the goodbye.
export function heroTemplate(count) {
  const order = [0, 7, 4, 1, 5, 2, 3, 6].slice(0, count).sort((a, b) => a - b);
  return inTakes(order.map((i) => BEATS[i]).map(([title, visual, motion]) => ({ title, visual, motion })));
}

// The first test: one scene that is written already, to judge the look before a story is made.
// With profiles of their own, the scene shows those instead of the van and the toolbox.
export function firstTest(uses, clean) {
  const name = (type) => uses.find((u) => u.type === type)?.name;
  const vehicle = name('vehicle');
  const prop = name('prop');
  return {
    title: 'First test: the hillside',
    people: 'a cartoon boy adventurer with a big round nose, tall orange hair, a teal explorer jacket, a yellow scarf, beige trousers, brown boots and a huge brown backpack',
    scenes: clean(inTakes([{
      title: 'Somebody needs help',
      visual: [
        vehicle ? `${vehicle} has stopped on a dirt track across a steep rural hillside, tilted on the slope, seen from the side.`
          : 'An old mint-green camper van has broken down on a dirt track across a steep rural hillside, the flap below its windscreen open on the engine, thin steam rising.',
        `HERO stands beside it, ${vehicle ? '' : 'as tall as the van\'s side mirror, '}about four metres away, looks straight at the viewer with worried eyes and waves for help.`,
        'Wind-bent grass, loose stones and tyre tracks in the dirt, dark hills behind.',
        prop ? `The viewer's two hands hold ${prop} firmly.`
          : 'The viewer\'s two hands hold an old metal toolbox firmly by its two short sides, fingers wrapped underneath.',
      ].join(' '),
      motion: `The viewer walks three slow steps closer along the dirt track, the view bobbing gently with every step. HERO waves one arm, then lets it sink and smiles with relief. ${vehicle ? 'The' : 'Steam drifts from the engine and the'} grass bends in the wind. Footsteps on gravel, soft wind${vehicle ? '' : ', a faint hiss of steam'}.`,
    }])),
  };
}
