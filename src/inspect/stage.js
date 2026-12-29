// In This Town is drawn out of a 3D scene, so where every foot, every head and every word is at every moment is known, and nobody has to guess
// it from the finished picture. The page measures it right before it draws a scene, see measurePart in public/film/check.js, and it is kept
// with the clip. Here it becomes the same kind of answers as in findings.js.
//
// Only what was right when somebody looked at the pictures is used. What check.js says about cameras with something in front of them, faces
// outside of the picture and shots that look alike was wrong most of the time, so it is left out.
//
// kind in check.js: [the check in catalogue.js, how large it has to be, at how many of the moments it has to be there (ten in a second), what is
// said about it]. The words of a video of the town can't be moved by themselves, so there the director is asked for another idea ("as").
const s = (many) => (many ? '' : 's');
const AS = { covers: 'move', small: 'move', gone: 'move' };
const KINDS = {
  sliding: ['feet', 0.2, 3, (who, many) => `${who} slide${s(many)} over the ground without walking`],
  floating: ['floating', 0.1, 3, (who, many) => `${who} float${s(many)} above the ground`],
  sinking: ['floating', 0.15, 3, (who, many) => `${who} sink${s(many)} into the ground`],
  collision: ['touch', 0.25, 3, (who) => `${who} stand in each other`],
  'in a car': ['touch', 1, 3, (who, many) => `${who} stand${s(many)} inside a car`],
  frozen: ['frozen', 0.7, 1, (who, many) => `${who} ${many ? 'are' : 'is'} as still as a photo`],
  'sudden jump': ['walking', 1, 1, (who, many) => `${who} ${many ? 'are' : 'is'} suddenly somewhere else`],
  take: ['walking', 1, 1, (who, many) => `${who} jump${s(many)} in the middle of a shot`],
  'caption over face': ['covers', 0.5, 3, (who) => `The words cover the face of ${who}`],
  'caption outside': ['small', 0.6, 1, () => 'Words are so far up or down that the buttons of YouTube, Instagram or TikTok would cover them'],
  'unknown name': ['gone', 0, 1, (who, many, text) => `Something is missing in the picture: ${text}`],
};
// What every scene of a video says together, when each of them was measured. Otherwise null.
export const wasMeasured = (e) => !!e.town && !!e.scenes?.length && e.scenes.every((x) => x.measured?.moments > 0);

const NAMES = new Set(['kevin', 'mike', 'dad', 'mom', 'grandma', 'grandpa', 'greg', 'chad', 'dave']);
const BEHIND = /^(guests?|extra|seat|crowd|kid|flock)/; // whoever is only there so that the street is not empty
const large = (text) => text[0].toUpperCase() + text.slice(1);
const nameOf = (id) => { const name = id.replace(/-\d+$/, '').replaceAll('-', ' '); return NAMES.has(name) ? large(name) : `the ${name}`; };
function together(ids) {
  const names = [...new Set(ids.filter((id) => !BEHIND.test(id)).map(nameOf))];
  const more = new Set(ids.filter((id) => BEHIND.test(id))).size + Math.max(0, names.length - 3);
  const all = [...names.slice(0, 3), ...(more ? [names.length ? `${more} other${more > 1 ? 's' : ''}` : more > 1 ? `${more} people in the background` : 'somebody in the background'] : [])];
  return { who: all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0], many: all.length > 1 || (!names.length && more > 1) };
}

// { [check]: { state, sure, items, how, by } } for everything that the 3D scene can tell, or {} when it was not measured.
//   item(at, text, more)   one moment of the video, see findings.js
export function measuredIn(e, item) {
  if (!wasMeasured(e)) return {};
  const moments = e.scenes.reduce((n, x) => n + x.measured.moments, 0);
  const bad = {};
  for (const scene of e.scenes) {
    for (const [kind, [id, least, times, say]] of Object.entries(KINDS)) {
      const all = scene.measured.found.filter((f) => f.kind === kind && f.bad >= least && f.times >= times);
      if (!all.length) continue;
      const at = Math.min(...all.map((f) => f.at));
      const { who, many } = together(all.flatMap((f) => (kind === 'collision' ? f.who.split('+') : [f.who.split('+')[0]])));
      (bad[id] ??= []).push(item(at, `${large(say(who, many, all[0].text))} at ${Math.round(at * 10) / 10} seconds.`, AS[id] && { as: AS[id] }));
    }
  }
  // sure: it is measured, but only with ten looks a second, and what still looks right to somebody is decided by a limit.
  const answer = (id, how, sure = 0.9) => [id, bad[id] ? { state: 'found', sure, items: bad[id], how: null, by: 'ruler' } : { state: 'fine', sure, items: [], how, by: 'ruler' }];
  const built = (id, how) => [id, { state: 'fine', sure: 0.95, items: [], how, by: 'ruler' }];
  const twice = e.scenes.flatMap((x) => x.measured.doubles.map((d) => ({ ...d, n: x.n })));
  return Object.fromEntries([
    answer('feet', `Measured in the 3D scene at ${moments} moments: whenever a foot is on the ground, it stays where it is.`),
    answer('floating', `Measured in the 3D scene at ${moments} moments: everybody stands on the ground. Only people were measured, no things.`),
    answer('touch', 'Nobody stands in somebody else or inside a car, and what somebody holds is fixed to the hand.', 0.8),
    answer('covers', 'Measured in the 3D scene: no word lies on a face.'),
    answer('gone', 'Everything that the plan of this video names is in the 3D scene. Whether it can be seen well was not checked.', 0.7),
    ...(bad.walking ? [answer('walking')] : []), ...(bad.frozen ? [answer('frozen')] : []), ...(bad.small ? [answer('small')] : []),
    // Everybody is built once and is the same in every picture. That is so by the way it is drawn.
    ...['hands', 'fingers', 'limbs', 'proportions'].map((id) => built(id, 'The people are built once, so their hands, arms and legs are the same in every picture.')),
    ...['face', 'clothes', 'morph'].map((id) => built(id, 'The people are built once, so they look the same in every picture.')),
    ['twice', twice.length ? { state: 'open', sure: null, items: [], how: `${large(nameOf(twice[0].who))} is there ${twice[0].times} times in scene ${twice[0].n}. When the story wants it like that, it is right.`, by: 'ruler' }
      : { state: 'fine', sure: 0.95, items: [], how: 'Counted in the 3D scene: everybody is there once.', by: 'ruler' }],
    built('stranger', 'Only people from the plan of this video are in it.'),
  ]);
}
