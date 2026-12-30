// What the picture AI is told about a picture that somebody brought, for each of the three ways and for every kind of thing, see ways.js. It knows nobody by
// name and does what it is told in simple sentences: how it should look, never what should not be there.
import { isDrawn, lookWords, NO_TEXT, PERSON_LOOK, starPrompt } from '../storyboard.js';
import { becomesMade, sortOf } from './ways.js';

// What a figure is made of once it is no drawing any more. Tried with the real picture AI on 30 December 2026: told "real cloth, hair and skin or fur", it gave
// a drawn man a face full of fur. So only whoever has fur in the words about them is told so.
const FURRY = /\b(fur|furry|fuzzy|shaggy|wool+y|fluffy|cats?|kitt(en|y)s?|tabby|dogs?|pupp(y|ies)|bears?|fox(es)?|wol(f|ves)|rabbits?|bunn(y|ies)|hares?|mouse|mice|rats?|raccoons?|squirrels?|chipmunks?|hamsters?|badgers?|beavers?|otters?|hedgehogs?|monkeys?|apes?|gorillas?|lions?|tigers?|leopards?|sloths?|koalas?|pandas?|deer|goats?|sheep|lambs?|horses?|pon(y|ies)|donkeys?)\b/i;
// Shaggy hair or a woolly hat makes nobody an animal.
const WORN = /\b(fur|furry|fuzzy|shaggy|wool+y|fluffy)([ ,-]+\w+){0,2}?[ -](hair|beard|stubbles?|mou?stache|sideburns|eyebrows|brows|hat|cap|beanie|coat|collar|jacket|vest|sweater|jumper|cardigan|pullover|hoodie|scarf|shawl|gloves|mittens|slippers|boots|socks|hood|trim|lining|robe|blanket)\b/gi;
export const madeOf = ({ name = '', description = '' }) => (FURRY.test(`${name} ${description}`.replace(WORN, ' ')) ? 'with real cloth and real fur' : 'with real cloth and real hair');
// Drawn once more in the style of the video. real: what it is made of when the video looks like real life. empty: when somebody is seen in their picture.
const ADAPT = {
  character: { again: 'Show the character in image 1 again, easy to recognise: the same head shape, the same face with the same eyes, eyebrows and mouth and the same mood in it, the same body proportions, the same colours and markings and the same clothes.', real: (a) => `It is now a real, three-dimensional figure ${madeOf(a)}.`,
    alone: 'Only this one figure, seen once, whole from top to bottom, in the middle, in the same pose as in image 1, on a plain light grey background with nothing else.' },
  vehicle: { again: 'Show the vehicle in image 1 again, easy to recognise: the same shape and proportions, the same parts in the same places, the same colours and markings.', real: 'It is now a real vehicle of metal, glass and rubber.',
    alone: 'Only this one vehicle, seen once, the whole of it, from the same side as in image 1, in the middle, on a plain light grey background with nothing else.', empty: 'All its seats are empty.' },
  prop: { again: 'Show the thing in image 1 again, easy to recognise: the same shape and proportions, the same parts in the same places, the same colours.', real: 'It is now a real, solid thing of real materials.',
    alone: 'Only this one thing, seen once, the whole of it, from the same side as in image 1, in the middle, on a plain light grey background with nothing else.', empty: 'It stands there by itself.' },
  clothing: { again: 'Show the clothes in image 1 again, easy to recognise: the same cut, the same colours, the same patterns and the same buttons and pockets.', real: 'They are now real clothes of real cloth.',
    alone: 'Only these clothes, seen once from the front, whole, hanging in the middle in front of a plain light grey background with nothing else.' },
  place: { again: 'Show the place in image 1 again, easy to recognise: the same shapes of the land, the same buildings and things in the same places, seen from the same spot. It is the same time of day, with the same sky, the same light and the same colours, just as dark or as bright as in image 1.', real: 'It is now a real place, with real ground, real plants and a real sky.', alone: 'The place is deserted.' },
};
export function adaptPrompt(asset, options) {
  // Whoever may be real becomes a made character, whatever the video looks like.
  if (becomesMade(asset)) return starPrompt({ ...options, look: isDrawn(options) ? options.look : PERSON_LOOK, person: true });
  const sort = sortOf(asset);
  const { again, real, alone, empty } = ADAPT[sort];
  return [again, !isDrawn(options) && (typeof real === 'function' ? real(asset) : real), alone, asset.person && empty, lookWords(options.look, '', { empty: sort !== 'character', sheet: sort !== 'place' }), options.style, NO_TEXT].filter(Boolean).join(' ');
}

// What has to stay the same when a scene copies a picture, for every kind of thing.
export const SAME = {
  character: 'the same face, eyes, hair, colours, markings, clothes and proportions',
  vehicle: 'the same shape and proportions, the same windows, wheels and parts in the same places, and the same colours and markings',
  prop: 'the same shape and proportions, the same parts in the same places, and the same colours and markings',
  clothing: 'the same cut, the same colours and patterns, and the same buttons, pockets and edges',
};
// Preserve: the picture itself is copied, together with the way in which it is made. A drawing stays a drawing, also in a place that looks real.
// name: what it is called in the words of the scene. n: which picture it is for the picture AI. dressed: the scene has clothes of its own for them.
// A flat drawing in a picture that looks otherwise. Tried with the real picture AI on 30 December 2026: only told to keep the same style, it made a doll out
// of a drawn man and a real van out of a drawn one. Told that both are flat drawings, and that the place around them is the photograph, both stayed drawings.
export const FLAT = 'a flat, hand-drawn 2D cartoon with plain, even areas of colour';
const large = (t) => t[0].toUpperCase() + t.slice(1);
const listed = (all) => (all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0]);
// all: [{ name, image }], the flat drawings that go along. look: the look of the video, and style how it is told, see lookWords() in storyboard.js.
export function aroundFlat(all, look, style) {
  if (!all.length || ['cartoon', 'anime', 'comic'].includes(look)) return style;
  const many = all.length > 1;
  const who = `${large(listed(all.map((a) => a.name)))} ${many ? 'are flat 2D drawings' : 'is a flat 2D drawing'}, exactly as ${many ? 'they are' : 'it is'} drawn in ${listed([...new Set(all.map((a) => `image ${a.image}`))])}, and ${many ? 'they stand' : 'it stands'} in`;
  const them = many ? 'them' : 'it';
  if (/^A real photograph, /.test(style)) return `${who} a real photograph. Everything around ${them} is that real photograph, ${style.replace(/^A real photograph, /, '')}`;
  if (/^Photorealistic/.test(style)) return `${who} a real photograph. Everything around ${them} is that real photograph: p${style.slice(1)}`;
  if (/^Looks like /.test(style)) return `${who} a real place that was filmed. Everything around ${them} looks like ${style.slice(11)}`;
  return `${who} a place that is made in another way. Everything around ${them} is an ${style[0].toLowerCase()}${style.slice(1)}`;
}
const same = (sort, dressed) => (sort === 'character' && dressed ? SAME.character.replace(', clothes and ', ' and ') : SAME[sort] ?? SAME.prop);
// flat: their picture is a flat drawing.
export const keepWords = (name, n, sort = 'character', dressed = false, flat = false) => `Image ${n} shows ${name}. In the new picture ${name} looks exactly as in image ${n}, made in exactly the same style as there: the same lines, the same surfaces, ${same(sort, dressed)}.${flat ? ` ${large(name)} is ${FLAT}.` : ''} Leave out the background of image ${n}.`;
// What was drawn from it once, in the style of the video, is copied like whoever the app has made up.
export const copyWords = (name, n, sort = 'character', dressed = false) => `Image ${n} shows ${name}. Keep ${name} exactly as recognisable as in image ${n}: ${same(sort, dressed)}. Leave out the background of image ${n}.`;
