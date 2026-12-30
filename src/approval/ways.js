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
// Whether the scenes copy the very picture that somebody brought. A picture that may show a real person is not copied before they have said that
// nobody in it is real, because nobody real ever appears as if they had been filmed.
export const copiesFile = (asset) => !!asset.file && (asset.way ? asset.way === 'preserve' : !asset.person);
// Whether what the scenes copy comes out of that picture at all.
export const comesFromFile = (asset) => !!asset.file && asset.way !== 'create';
// What they chose, or what happens without a word from them. Null: nothing happens before they have chosen.
export const wayNow = (asset) => asset.way ?? (!asset.file ? 'create' : asset.person ? null : 'preserve');

// ---------- For a whole video ----------
export const waysOf = (project) => Object.fromEntries(SORTS.map((s) => [s, project.approval?.ways?.[s] ?? 'preserve']));
// A new picture follows what was chosen for its kind. Whether somebody real is in it, only a person can say.
export function followWays(project, asset) {
  const way = project.approval?.ways?.[sortOf(asset)];
  if (asset.file && way && !asset.way && !(way === 'preserve' && asset.person)) asset.way = way;
  return asset;
}
