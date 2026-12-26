// The ways to make the picture of a scene. options.way says which one a video uses.
//   whole     the model paints the place, the hero and the vehicle together, and the can too unless it is laid
//   laid      the can that was approved is laid over the finished picture, in the light of the approved place
//   views     how many pictures of the hero go along at most. Two pictures of one hero can turn into two heads.
//   prepared  small pictures of the person's are enlarged, and one picture decides about the clothes
//   size, steps   for the picture model; without them the usual ones
const LARGE = { width: 1008, height: 1872 };
const mix = { prepared: true, whole: true, laid: true, views: 2, size: LARGE };
export const WAYS = {
  plain: { title: 'The place stays, the character is put in', about: 'Your pictures as they are. A small character can get lost.' },
  two: { ...mix, title: 'Painted together, your can on top', about: 'Character, vehicle and place are painted large in one go, from two pictures of your character. The can you approved is laid on top.' },
  mix: { ...mix, views: 1, title: 'With one picture of the character', about: 'The same, for a character that comes out twice.' },
  fine: { ...mix, steps: 8, title: 'With twice as many steps', about: 'The same, painted more slowly.' },
  whole: { title: 'Everything in one go', about: 'The can and your hand are painted too. Nothing is laid on top.', prepared: true, whole: true },
};
export const wayOf = (project) => WAYS[project.options.way] ?? WAYS.plain;
// What is put side by side: [{ id, way, title, about, again }]. again: how far the seed moves on.
export const COMPARED = [
  { id: 'two', way: 'two', again: 0, title: 'First try' },
  ...['Second try', 'Third try'].map((title, i) => ({ id: `two-${i + 2}`, way: 'two', again: i + 1, title, about: 'The same settings with another seed.' })),
  { id: 'fine', way: 'fine', again: 0 },
].map((c) => ({ title: WAYS[c.way].title, about: WAYS[c.way].about, ...c }));
