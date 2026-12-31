// In This Town is drawn out of a 3D scene, so where every foot, every head and every word is at every moment is known, and nobody has to guess
// it from the finished picture. The page measures it right before it draws a scene, see measurePart in public/film/check.js, and it is kept
// with the clip. Here it becomes the same kind of answers as in findings.js.
//
// Only what was right when somebody looked at the pictures is used. What check.js says about cameras with something in front of them, faces
// outside of the picture and shots that look alike was wrong most of the time, so it is left out.
import { cleanScene, planOf } from '../../public/composite/plan.js';
import { isYou } from '../../public/composite/you.js';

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
// What every scene of a video says together, when each of them was measured. Otherwise null. own: scenes of somebody's own files, see src/composite.
export const wasMeasured = (e) => !!(e.town || e.own) && !!e.scenes?.length && e.scenes.every((x) => x.measured?.moments > 0);

// The same for scenes that somebody has put together from their own files. The app draws them out of what stands where, so that is known as well, see
// checkPlan in public/composite/check.js, and it says itself what is wrong, in a whole sentence.
//   [the check in catalogue.js, how large it has to be, at how many of the moments it has to be there (twelve in a second), how sure it is a fault]
const OWN = {
  sliding: ['feet', 0.06, 3, 0.9], hurry: ['walking', 0.05, 3, 0.8], 'sudden jump': ['walking', 0, 1, 0.9], floating: ['floating', 0.05, 6, 0.6], sinking: ['floating', 0.05, 6, 0.8],
  collision: ['touch', 0.5, 3, 0.8], hidden: ['gone', 0, 1, 0.95], frozen: ['frozen', 0, 1, 0.9],
  // What the viewer should do and can't, or what the scene has no time for any more.
  impossible: ['gone', 0, 1, 0.95], 'cut off': ['gone', 0, 1, 0.9],
  'own car': ['gone', 0, 1, 0.9], // it is left out when somebody looks back at it from further away
  narrow: ['proportions', 0.2, 6, 0.9], // a face in a flat picture that is seen from the side
};
// When something new begins in such a scene, in seconds: somebody sets off, does something else, or looks different, or the viewer does something. video: whose
// scene it is, because what the viewer does has to be played through first, see public/composite/you.js.
export function newIn(scene, video = null) {
  const plan = ['you', 'film'].includes(scene.camera?.kind) && video ? planOf(video, cleanScene(scene)) : scene;
  const { things } = plan;
  const at = isYou(plan) ? plan.you.does.filter((d) => !['wait', 'say'].includes(d.what)).map((d) => d.from) : [];
  for (const { keys, acts, from = 0 } of things) {
    if (from > 0) at.push(from);
    keys.forEach((k, i) => { const next = keys[i + 1]; if (next && Math.hypot(next.side - k.side, next.far - k.far) > 0.3) at.push(k.t); });
    let was = acts;
    for (const a of acts?.then ?? []) { if (['clip', 'feeling'].some((k) => JSON.stringify(a[k]) !== JSON.stringify(was[k]))) at.push(a.t); was = a; }
  }
  return at.sort((a, b) => a - b);
}
function ownMeasured(e, item) {
  const moments = e.scenes.reduce((n, x) => n + x.measured.moments, 0);
  const bad = {};
  // Whoever looks around sees one thing now and another one later, and everything stays where it is. So in a film without cuts, what is out of sight in one scene is only
  // missing when no other scene shows it either.
  const isOut = (scene, who) => scene.measured.found.some((f) => f.kind === 'hidden' && f.who === who);
  const isSeen = (who) => !!e.oneGo && e.scenes.some((x) => x.has?.includes(who) && !isOut(x, who));
  for (const scene of e.scenes) for (const f of scene.measured.found) {
    if (f.kind === 'hidden' && isSeen(f.who)) continue;
    const [id, least, times, sure] = OWN[f.kind] ?? [];
    if (id && f.bad >= least && f.times >= times) (bad[id] ??= []).push({ ...item(scene.from + f.at, f.text), sure });
  }
  const answer = (id, sure, how) => [id, bad[id] ? { state: 'found', sure: Math.max(...bad[id].map((b) => b.sure)), items: bad[id].map(({ sure: _, ...b }) => b), how: null, by: 'ruler' } : { state: 'fine', sure, items: [], how, by: 'ruler' }];
  const built = (id, how) => [id, { state: 'fine', sure: 0.95, items: [], how, by: 'ruler' }];
  const SAME = 'Your own files are shown as they are, so nobody looks different from one picture to the next.';
  return Object.fromEntries([
    answer('feet', 0.9, `Worked out from where everybody stands at ${moments} moments: nobody slides over the ground.`),
    answer('floating', 0.9, `Worked out at ${moments} moments: everybody stands on the ground.`),
    answer('touch', 0.6, 'Nobody stands in somebody else. Whether a hand really holds a thing was not measured.'),
    answer('gone', 0.9, 'Everybody and everything that you put into it is in the picture.'),
    ...(bad.walking ? [answer('walking')] : []), ...(bad.frozen ? [answer('frozen')] : []),
    ...['face', 'clothes', 'morph', 'proportions', 'hands', 'fingers', 'limbs'].map((id) => (bad[id] ? answer(id) : built(id, SAME))),
    built('twice', 'Everybody is there as often as you put them there.'), built('stranger', 'Nobody is in it whom you did not put there.'),
    built('place', 'The place is shown as it was painted, and nothing in it is made anew from one picture to the next.'),
  ]);
}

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
  if (e.own) return ownMeasured(e, item);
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
