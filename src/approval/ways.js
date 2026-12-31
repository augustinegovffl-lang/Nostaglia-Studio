// What happens with a picture that somebody brought. They choose one of three ways, for every kind of thing by itself:
//   preserve  it stays as it is. A scene of own files shows the file itself. Where an AI paints the scene, it copies their picture as closely as it can.
//   adapt     it is drawn once in the style of the video. They see that beside their picture, and no scene uses it before their yes.
//   create    it stays out. Something new is drawn from their words, and they see it first as well.
// Nothing is painted here, and nothing here decides for them: without a word from them a picture stays as it is.
export const WAYS = ['preserve', 'adapt', 'create'];
export const WAY_NAMES = { preserve: 'Preserve', adapt: 'Adapt', create: 'Create' };
// The kinds that a way can be chosen for.
export const SORTS = ['character', 'vehicle', 'place', 'clothing', 'prop'];
export const SORT_NAMES = { character: 'Characters', vehicle: 'Vehicles', place: 'Places', clothing: 'Clothes', prop: 'Things' };
export const isWay = (v) => WAYS.includes(v);

// What somebody added to one video, see assets.js: a character can also be a vehicle, a thing or a piece of clothing.
export const sortOf = (asset) => (asset.kind === 'place' ? 'place' : asset.kind === 'character' ? (SORTS.includes(asset.sort) ? asset.sort : 'character') : 'style');
// Somebody who may be real becomes a made character when they are drawn. A vehicle, a thing or a coat stays one, also when somebody is seen with it.
export const becomesMade = (asset) => asset.person === true && sortOf(asset) === 'character';
// Whether the scenes copy the very picture that somebody brought. A picture that may show a real person is not copied before they have said that
// nobody in it is real, because nobody real ever appears as if they had been filmed.
export const copiesFile = (asset) => !!asset.file && (asset.way ? asset.way === 'preserve' : !asset.person);
// Whether what the scenes copy comes out of that picture at all.
export const comesFromFile = (asset) => !!asset.file && asset.way !== 'create';
// What they chose, or what happens without a word from them. Null: nothing happens before they have chosen.
export const wayNow = (asset) => asset.way ?? (!asset.file ? 'create' : asset.person ? null : 'preserve');

// ---------- Somebody or something from the library, in one video ----------
// u: the copy in project.uses, see useProfile in library.js. Before there were three ways, everybody without the tick "stays a flat drawing" became a
// three-dimensional figure, and every thing a real one. Videos from then stay as they are, and this says what happens in them: they are adapted.
export const wayOfUse = (u) => u.way ?? (u.person || (u.type === 'character' ? !u.drawn : u.type !== 'style') ? 'adapt' : 'preserve');
// How they are made in a picture: 'same', exactly as in their own picture, 'flat', the same for a drawing with ink outlines, 'drawn', turned into such a
// drawing, or 'real', a three-dimensional figure, or a thing that is really there.
export const madeAs = (u) => (u?.way === 'preserve' && !u.person ? (u.drawn ? 'flat' : 'same') : u?.drawn ? 'drawn' : 'real');
export const staysSame = (u) => ['same', 'flat'].includes(madeAs(u));
// Whether their picture is a flat drawing that stays one. It was measured, see lookAtTheirs in profile.js, or they have said so themselves.
export const staysFlat = (u) => staysSame(u) && (u.drawn === true || u.seen?.flat === true);

// ---------- For a whole video ----------
// Cinematic Gaming Nostalgia is about drawn characters in a real place, so there only the land is taken from a picture of a place, until they want it otherwise.
const usual = (project, sort) => (sort === 'place' && project.options?.kind === 'nostalgia' ? 'adapt' : 'preserve');
export const waysOf = (project) => Object.fromEntries(SORTS.map((s) => [s, project.approval?.ways?.[s] ?? usual(project, s)]));
// A new picture follows what was chosen for its kind. Whether somebody real is in it, only a person can say.
export function followWays(project, asset) {
  const way = project.approval?.ways?.[sortOf(asset)];
  if (asset.file && way && !asset.way && !(way === 'preserve' && asset.person)) asset.way = way;
  return asset;
}
