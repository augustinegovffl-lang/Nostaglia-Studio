// The names a plan can use, straight from the engine, so they are never out of date.
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const THREE = pathToFileURL(path.join(ROOT, 'public', 'vendor', 'three', 'three.module.js')).href;

// In the page an import map says where "three" is. Node needs to be told as well.
export async function engine(...files) {
  // Written as an address, or version 20 of Node drops everything behind the question mark.
  register(`data:text/javascript,${encodeURIComponent(`export const resolve = (name, context, next) => name === 'three' ? { url: '${THREE}', shortCircuit: true } : next(name, context);`)}`);
  return Object.assign(
    {},
    ...(await Promise.all(files.map((f) => import(pathToFileURL(path.join(ROOT, 'public', 'film', `${f}.js`)).href)))),
  );
}

export async function names() {
  const e = await engine('moves', 'faces', 'things', 'animals', 'town', 'places', 'cast', 'light', 'framing', 'people');
  const { library } = await import('../../src/mix.js');
  return {
    moves: Object.keys(e.MOVES),
    dances: Object.keys(e.DANCES),
    feelings: Object.keys(e.FEELINGS),
    people: Object.keys(e.CAST),
    hats: Object.keys(e.HATS),
    hair: Object.keys(e.HAIR),
    things: e.THINGS,
    animals: e.ANIMALS,
    tricks: [...new Set(Object.values(e.TRICKS).flatMap((t) => Object.keys(t)))],
    cars: Object.keys(e.cars),
    rooms: Object.keys(e.ROOMS),
    outside: Object.keys(e.OUTSIDE),
    light: Object.keys(e.MOODS),
    sizes: Object.keys(e.SIZES),
    sounds: Object.keys(library()),
  };
}
