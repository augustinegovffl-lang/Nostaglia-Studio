// A picture or a clip next to the pictures that somebody gave of their own characters, vehicles and things, for whoever shows both side by side and waits
// for a yes. What is in it was measured, see alike.js, and it is no opinion of an AI model. It says what it can tell and what it can't, and decides nothing.
import path from 'node:path';
import { FOLLOWED, readAlike } from './alike.js';
import { givenIn } from './given.js';
import { canMeasure, measure } from './index.js';

// Every row: { asset, name, sort, state: 'same' | 'changed' | 'unsure', what, at, kept, of, text }, see readAlike.
const rowsOf = (numbers, single, still) => (numbers?.alike ?? []).map((one) => ({ asset: one.asset, sort: one.sort, ...readAlike(one, { single, still }) }));

// Something that the picture AI or the video AI has made, in which nobody knows where anything is. file: the picture or the clip. seconds: of a clip, or null
// for a picture. originals: [{ name, sort, file, eyes }], eyes as openings() in public/composite/seen.js gives them, or none. Gives a row for each of them, or
// null when nothing here can measure.
export async function besideOriginals({ file, seconds = null, originals }, { onChild } = {}) {
  if (!canMeasure() || !originals?.length) return null;
  const many = seconds ? Math.max(1, Math.floor(seconds * FOLLOWED)) : 1;
  const all = originals.map(({ asset = null, name, sort = 'prop', eyes, file: own }) => ({ asset, name, sort, made: true, file: path.resolve(own), eyes: eyes ?? [], at: Array.from({ length: many }, (_, n) => [n, null]) }));
  const numbers = await measure([{ id: 'result', file, still: !seconds, seconds, faces: false, alike: { rate: seconds ? FOLLOWED : 1, all } }], { onChild });
  return rowsOf(numbers.get('result'), !seconds, false);
}

// A picture or a film of a scene that is put together from somebody's own files. There it is known to a hair where each of them should be: the app has drawn it
// itself, or has laid the files over it, see src/animate/laid.js. When one of them is out of the picture nothing is compared, so nothing is said about it
// either. scene: with its composite. at: the second of the scene that the picture shows, or with which the film begins. seconds: of a film, or null.
export async function besideScene(project, scene, file, at = 0, { seconds = null, onChild } = {}) {
  if (!canMeasure()) return null;
  const alike = givenIn(project, [{ scene, from: 0, to: seconds ?? 1, begins: at }], seconds ? {} : { rate: 1 });
  if (!alike) return [];
  const numbers = await measure([{ id: 'result', file, still: !seconds, seconds, faces: false, alike }], { onChild });
  return rowsOf(numbers.get('result'), !seconds, !seconds);
}
