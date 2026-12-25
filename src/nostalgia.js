// Cinematic Gaming Nostalgia: an original cartoon hero from a childhood game, met in a world that
// looks filmed, through the viewer's own eyes. Only wording lives here; src/runs.js does the work.
//
// Scenes write HERO where the hero is in the picture. The word is swapped for the hero's description
// only there, because a picture model paints everybody it reads about.
import { NARRATOR_RULES } from './narration.js';

export const HERO = 'HERO';
const heroWord = /(\bthe )?\bHERO\b/g;
export const hasHero = (text) => /\bHERO\b/.test(text);

export const LIGHTS = {
  red: { label: 'Red sunset', prompt: 'A breathtaking, once-in-a-lifetime sunset fills the whole upper half of the picture: towering layered clouds burn in deep crimson, blood red and blazing orange, lit from below, with molten gold edges and dark violet between them. A huge glowing orange-red sun sits half behind the hills on the left and sends rays through the clouds. Rich, saturated colours and strong contrast. Red-orange light pours over the grass and everything on it, with long dark shadows falling to the right.' },
  golden: { label: 'Golden hour', prompt: 'Golden hour: a low golden sun on the left, a clear pale gold sky, long soft shadows falling to the right, warm haze in the air.' },
  dusk: { label: 'Blue dusk', prompt: 'Blue dusk just after sunset: a deep blue sky without clouds, the last orange strip on the horizon on the left, soft dim light.' },
  misty: { label: 'Misty morning', prompt: 'Misty early morning: a pale sun on the left through low fog, a white sky, dew on the grass, soft cool light.' },
};
export const DEFAULT_LIGHT = 'red';

export const PLAIN_HERO = 'a cartoon adventurer with a big round nose, a colourful jacket and an oversized backpack';

const FIGURE = 'Show it as a three-dimensional figure, as in a modern 3D animated film: smooth sculpted shapes, real cloth and hair, soft shading.';
const DRAWN = 'It is a flat, hand-drawn 2D cartoon, with thick black ink outlines around every shape and flat colours.';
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
export const realCanPrompt = ({ light, about, noText }) => [
  'Make the big fuel can, the fist and the forearm in the foreground of image 1 look real, as if they had been photographed together with the rest of the picture.',
  `The can is heavy old painted steel with worn paint, scratches, small dents and a little rust${about ? `. It is ${about}` : ''}.`,
  'The fist and the forearm are those of a real adult, with natural skin, knuckles, fingernails and fine hairs, and the fingers are closed around the handle.',
  `They are lit by the same ${GLOW[light]} as the place, with soft reflections on the metal and dark shadows on the other side.`,
  'Keep the can exactly as large as in image 1, more than half as wide as the picture, in exactly the same place and held in the same way.',
  'Keep everything behind it in image 1 exactly the same: the place, the sky, the light, the framing, and everybody there with the same face, clothes, colours and cartoon look.',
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
// What the place shows already isn't told again, or it is painted twice.
export const heroOnly = (visual) => (hasHero(visual) ? sentences(visual).filter((s) => hasHero(s) || s.search(HANDS) >= 0).join('').trim() : visual);
export const noHeroPrompt = (noText) => `Remove the cartoon character from image 1, and a can and a hand in the foreground if there are any. What was behind them is seen instead: the same ground, grass, hills and sky, and the whole vehicle if there is one. Everything else stays exactly the same: the light, the colours, the clouds and the camera. It is a clean, sharp photograph of a real place, with fine natural detail in the grass, the dirt and the clouds. ${noText}`;

// master: image 1 is cut out of a picture that somebody chose, with the hero in the middle, and image 2 shows the hero's own pictures.
export const heroAlonePrompt = ({ star, views, people, master, noText }) => [
  master && `Image 1 is the master for the character in its middle. Copy this one character from it: the same face, age, nose, beard, hair, headwear, clothes, colours and 3D look.${star && views ? ' Image 2 shows the same character from other sides.' : ''} It is ${star?.description || (star ? 'exactly this one' : people || 'exactly this one')}. Leave out everything else in both images.`,
  !master && star && `Image 1 shows ${star.person ? 'a person' : 'a cartoon character'}${views > 1 ? `, the same one in ${COUNTS[views]}` : ''}${star.description ? ` (${star.description})` : ''}.`,
  !master && (star?.person ? 'Turn this person into a clearly made-up cartoon character with exaggerated, simple shapes, never a lifelike human, and keep the hairstyle, colours and clothes.'
    : star ? 'Keep this character exactly: the same face, nose, beard, hair, headwear, body proportions, clothes and colours.' : `A cartoon character: ${people || PLAIN_HERO}.`),
  'Show the character once, alone, the whole body from the top of the head to the shoes, standing upright in the middle, seen from the front, with both arms hanging down and a calm face, on a plain light grey background.',
  star?.drawn ? DRAWN : `${FIGURE} There are no drawn outlines.`,
  noText,
].filter(Boolean).join(' ');
export const heroWithCanPrompt = (noText) => `The cartoon character in image 1 now holds the ${JERRY}: both arms are wrapped around it, and the hands and fingers lie on its front. The can stays exactly as large as in image 1, as wide as the whole chest, and in the same place in front of the body. It is old painted steel. The character is exactly the same: the same face, hair, headwear, clothes, colours and style, once, on the same plain light grey background. ${noText}`;

// image 1 is the empty place, image 2 the hero, with others beside the hero.
export function intoPlacePrompt({ visual, camera, holds, drawn, others = [], nameIn, noText }) {
  const named = (text) => others.reduce((t, s) => t.replace(nameIn(s.name), s.type === 'character' ? 'the other cartoon character from image 2' : s.name.toLowerCase()), text.replace(/(^|[.!?]\s+)(?:the )?HERO\b/g, '$1The cartoon hero').replace(heroWord, 'the cartoon hero'));
  const { rest, view } = throughTheirEyes(visual);
  const hands = visual.search(HANDS) >= 0 ? view.replace(/^.*?straight ahead\.\s*/, '') : '';
  const shown = hasHero(visual);
  const [vehicle] = anyVehicle([]).exec(visual) ?? [];
  return [
    `Image 1 is a photograph of a place with nobody in it.${shown ? ` Put the cartoon hero from image 2 into it, exactly once${holds ? ', together with the can' : ''}.` : ' Make the same photograph again, with this:'}`,
    jerry(named(rest)),
    hands,
    shown && camera?.words,
    shown && 'The feeling is subtle and believable, and shows mostly in the eyes and the brows.',
    shown && `The hero is exactly the one from image 2: the same face, nose, beard, hair, headwear, body proportions, clothes and colours. Only the pose and the expression are new. ${drawn ? DRAWN : `${FIGURE} There are no drawn outlines.`}`,
    vehicle && `There is exactly one ${vehicle.toLowerCase()}, the one from image 1.`,
    holds && 'The can is the one from image 2, just as large next to the hero as there: as wide as the whole chest, square, with a handle on top.',
    ...others.map((s) => `Image 2 also shows ${s.type === 'character' ? 'the other cartoon character' : `the ${s.name.toLowerCase()}`}. Keep the same shape and colours.`),
    'The place in image 1 stays exactly the same: the ground, the hills, the sky, the clouds, the sun, the colours and all things, in the same positions.',
    (shown || others.length > 0) && 'Leave out the grey background of image 2.',
    shown && 'The hero is really there, photographed together with the place: the same light and colours on the skin and the cloth, a bright edge on the side of the sun, soft reflections, and dark contact shadows where something touches something else.',
    'A clean, sharp photograph with fine natural detail.',
    noText,
  ].filter(Boolean).join(' ');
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
    return { ...s, where, called: s.hero ? 'cartoon hero' : `${{ character: 'cartoon character', place: 'place', scene: 'scene' }[s.type] ?? s.name.toLowerCase()} from ${where}` };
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
    const shows = `${capital(s.where)} shows ${s.hero ? 'the cartoon hero' : s.type === 'character' ? 'another cartoon character' : `the ${s.type === 'place' ? 'place' : s.name.toLowerCase()}`}${s.views > 1 ? `, the same one in ${COUNTS[s.views]}` : ''}${s.description ? ` (${s.description})` : ''}.`;
    if (s.person) return `${shows} Turn this person into a clearly made-up cartoon character with exaggerated, simple shapes, never a lifelike human, and keep the hairstyle, colours and clothes. ${s.drawn ? DRAWN : FIGURE}`;
    if (s.type === 'character') return `${shows} Keep this character exactly: the same face, head shape, body proportions, clothes and colours. ${s.drawn ? DRAWN : FIGURE}`;
    if (s.type === 'place') return `${shows} Take only the shapes of the land from it, as real, photographed land under the sky described above. Leave out everybody in it.`;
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
  // What is where comes first, because a picture model listens best to the beginning.
  return [
    swap(view),
    `${LIGHTS[light].prompt} The same light and colour fall on everything, with natural shadows where things touch the ground.`,
    swap(rest),
    facing(visual),
    ...about,
    supplied.length && 'Leave out the backgrounds, buttons, numbers and writing of the reference pictures.',
    sheets.length && 'Create one completely new picture with a new camera position.',
    shown && (characters.length
      ? `Only the cartoon characters look ${drawn ? 'drawn, like a cartoon cel standing in a real photograph' : 'like figures from a 3D animated film'}, at full size and really there. Everything else is a real photograph of a real place.`
      : `The cartoon hero is ${hero || PLAIN_HERO}. ${FIGURE.replace('Show it as', 'The hero is')} The hero is the only made-up thing in the photograph, at full size and really there.`),
    shown && (drawn ? 'The flat colours of the hero are tinted by this light, with one bright edge on the side of the sun, and the hero throws a real shadow on the ground.'
      : 'The light falls on the hero too, with a bright edge on the side of the sun.'),
    'Shot on location with a full-frame camera: real grass, dirt, hills and clouds with fine natural detail, clean and sharp.',
    noText,
  ].filter(Boolean).join(' ');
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
  const [hero, ...others] = [uses.find((u) => u.type === 'character'), ...uses].filter((u, i, all) => all.indexOf(u) === i && (u || i === 0));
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
