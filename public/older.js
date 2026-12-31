// What the app draws better now than when it made a scene, see olderIn() in src/composite/film.js. It is said with the same words wherever somebody can have such scenes made
// once more: at the top of the first page, in the question about a scene, on the page of the film, and in the window of the Autopilot.
const BETTER = [
  ['ground', 'The ground stands still now, and only the blades of grass move a little in the wind.'],
  ['body', 'The app draws your own hands, sleeves and shoes better now.'],
];
const inWords = (n) => (n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : `${n[0]}`);
// scenes: [{ n, older }], every scene of the film.   Gives { n, says, button }, or null when none of them is older. says: what is better, and which scenes were made before.
export function whatIsBetter(scenes) {
  const old = scenes.filter((s) => s.older?.length);
  if (!old.length) return null;
  const n = old.map((s) => s.n);
  const what = BETTER.filter(([id]) => old.some((s) => s.older.includes(id))).map(([, says]) => says).join(' ');
  return { n, says: `${what} ${n.length > 1 ? `Scenes ${inWords(n)} were` : `Scene ${n[0]} was`} made before that.`, button: `Make scene${n.length > 1 ? 's' : ''} ${inWords(n)} once more` };
}
// The short test of a film may be from before that, too. Nobody has to make it again: they have said yes to it, and their scenes are drawn with what is better.
export const TEST_BEFORE = `${BETTER[0][1]} This test was made before that. Your film doesn't need a new one.`;
export const STAYS = 'Everything else stays, and you see each scene before anything goes on. It costs nothing.';
