// What the picture AI is told about a picture that somebody brought, for each of the three ways and for every kind of thing, see ways.js. It knows nobody by
// name and does what it is told in simple sentences: how it should look, never what should not be there.
import { isDrawn, lookWords, NO_TEXT, PERSON_LOOK, starPrompt } from '../storyboard.js';
import { sortOf } from './ways.js';

// Drawn once more in the style of the video. real: what it is made of when the video looks like real life.
const ADAPT = {
  character: { again: 'Show the character in image 1 again, easy to recognise: the same head shape, the same face, the same body proportions, the same colours and markings and the same clothes.', real: 'It is now a real, three-dimensional figure with real cloth, hair and skin or fur.',
    alone: 'Only this one figure, seen once, whole from top to bottom, in the middle, in the same pose as in image 1, on a plain light grey background with nothing else.' },
  vehicle: { again: 'Show the vehicle in image 1 again, easy to recognise: the same shape and proportions, the same parts in the same places, the same colours and markings.', real: 'It is now a real vehicle of metal, glass and rubber.',
    alone: 'Only this one vehicle, seen once, the whole of it, from the same side as in image 1, in the middle, on a plain light grey background with nothing else.' },
  prop: { again: 'Show the thing in image 1 again, easy to recognise: the same shape and proportions, the same parts in the same places, the same colours.', real: 'It is now a real, solid thing of real materials.',
    alone: 'Only this one thing, seen once, the whole of it, from the same side as in image 1, in the middle, on a plain light grey background with nothing else.' },
  clothing: { again: 'Show the clothes in image 1 again, easy to recognise: the same cut, the same colours, the same patterns and the same buttons and pockets.', real: 'They are now real clothes of real cloth.',
    alone: 'Only these clothes, seen once from the front, whole, hanging in the middle in front of a plain light grey background with nothing else.' },
  place: { again: 'Show the place in image 1 again, easy to recognise: the same shapes of the land, the same buildings and things in the same places, the same colours, seen from the same spot.', real: 'It is now a real place, with real ground, real plants and a real sky.', alone: 'The place is deserted.' },
};
export function adaptPrompt(asset, options) {
  // Whoever may be real becomes a made character, whatever the video looks like.
  if (asset.person) return starPrompt({ ...options, look: isDrawn(options) ? options.look : PERSON_LOOK, person: true });
  const sort = sortOf(asset);
  const { again, real, alone } = ADAPT[sort];
  return [again, !isDrawn(options) && real, alone, sort === 'place' ? lookWords(options.look, '', { empty: true }) : lookWords(options.look, '', { sheet: true }), options.style, NO_TEXT].filter(Boolean).join(' ');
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
const same = (sort, dressed) => (sort === 'character' && dressed ? SAME.character.replace(', clothes and ', ' and ') : SAME[sort] ?? SAME.prop);
export const keepWords = (name, n, sort = 'character', dressed = false) => `Image ${n} shows ${name}. In the new picture ${name} looks exactly as in image ${n}, made in exactly the same style as there: the same lines, the same surfaces, ${same(sort, dressed)}. Leave out the background of image ${n}.`;
// What was drawn from it once, in the style of the video, is copied like whoever the app has made up.
export const copyWords = (name, n, sort = 'character', dressed = false) => `Image ${n} shows ${name}. Keep ${name} exactly as recognisable as in image ${n}: ${same(sort, dressed)}. Leave out the background of image ${n}.`;
