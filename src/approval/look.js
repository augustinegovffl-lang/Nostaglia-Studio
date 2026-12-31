// The first picture of a scene that somebody put together from their own files, shown beside those files, and their yes to it. Nothing of such a scene
// is filmed before that, whoever asks for it: the page, the Autopilot or the AI Lab.
//
// The yes belongs to the composition: which files, how large, where they stand, the light and the view. When one of these is another one, the app asks
// again. What moves, what is heard and what is said can be changed without being asked once more, with one exception: when the eyes of a drawing are to look
// elsewhere than in its file, its face is another one for that moment. So that is shown too, and belongs to the yes. When it happens doesn't.
//
// In a film that follows a plan, a scene that only goes on from the one before needs no yes of its own beforehand, see onlyGoesOn. Whoever or whatever was seen in the
// short test of that film counts as seen there, once somebody has said yes to the test.
//
// Kept in project.approval.looks[id of the scene]: { key, eyes, parts, pictures: [{ at, file, shows, looks, anew }], madeAt, said, note, saidAt, before }.
//   eyes: whose eyes look elsewhere, if anybody's do.   pictures: the first one of the scene, and more only for whoever is not in that one yet, or looks
//   elsewhere.   said: 'yes', 'no', 'change', or null while it is open.
//   before: { file, said, note }, the one that somebody didn't like.   last: { said, note }, when the very same picture was not liked before.
//   parts: what is in it, see partsOf.   agreed: the parts of the one that they said yes to before this one, see whyAgain.
import fs from 'node:fs';
import path from 'node:path';
import { whatIsNewer } from '../../public/composite/aboard.js';
import { checkPlan } from '../../public/composite/check.js';
import { highAt, seenAt, toPicture, toPictureFrom, widthOf } from '../../public/composite/moves.js';
import { onwardFrom } from '../../public/composite/onward.js';
import { cleanScene } from '../../public/composite/plan.js';
import { eyesSeen, rootedAt } from '../../public/composite/seen.js';
import { goesOn } from '../../public/composite/stories.js';
import { eyesOf, goesAlong, isYou, whereOf } from '../../public/composite/you.js';
import { drawnKey, finely, stillAt } from '../composite/film.js';
import { FILM } from '../film.js';
import { stateOf } from '../review.js';
import { showKit } from '../shelf.js';
import { mediaDir } from '../shot-files.js';
import { dataDir, getProject, newId, readJson } from '../storage.js';
import { fingerprint } from '../storyboard.js';
import { blinksThen, eyesAway, listed, looksAway, paintedHere, planNow } from './does.js';

const ASPECT = FILM.width / FILM.height;
const MOST_MORE = 3; // pictures of later moments
// As large as the finished video. NOSTALGIA_SCENES, for the tests: smaller ones.
const size = () => { const [width, height] = (process.env.NOSTALGIA_SCENES || `${FILM.width}x${FILM.height}`).split('x').map(Number); return { width, height }; };
const looksOf = (project) => project.approval?.looks ?? {};

// ---------- What the yes belongs to ----------
const fileOf = (a) => a && [a.shown ?? a.made?.file ?? a.whole ?? a.original[0].file, a.box, a.foot, a.wheels, a.eyes];
// How something stands there in the beginning. Only what it does later is left out, so whatever else a thing can have one day belongs to the yes too.
function standing({ name, keys: [{ t, ...first }], way, sway, play, from, to, sound, rolls, glides, eyes, loose, acts, ...rest }) {
  return { ...rest, first, comesLater: from > 0, face: acts && [acts.feeling, acts.expression] };
}
const mineIn = ({ camera, you }) => (camera.kind === 'you' && you ? { car: you.car, start: you.start, has: you.has } : camera.kind === 'led' ? { eyes: camera.eyes[0], body: camera.body !== false } : null);
export function lookKey(project, scene) {
  const c = cleanScene(scene.composite);
  const { background, view, light, camera, things, front } = c;
  // In place are also its pictures from other spots (nearer): an AI has painted them, so nobody uses them in a film without having shown them.
  const { from, speed, loop, ...place } = background;
  return fingerprint('look 1', {
    place, starts: from, view, light, front, tip: camera.tip, mine: mineIn(c), things: things.map(standing),
    files: [background.asset, ...things.map((t) => t.asset)].filter(Boolean).map((id) => [id, fileOf(project.kit?.[id])]),
  });
}
// The same in parts that have a name, so that the app can say what has changed when it asks for a yes once more, see whyAgain.
export function partsOf(project, scene) {
  const c = cleanScene(scene.composite);
  const { speed, loop, ...place } = c.background;
  const print = (...what) => fingerprint(...what).slice(0, 8);
  const away = eyesTold(project, scene);
  return {
    background: print(place, fileOf(project.kit?.[place.asset])), view: print(c.view, c.camera.tip, mineIn(c)), light: print(c.light), front: print(c.front),
    things: Object.fromEntries(c.things.map((t) => {
      const a = project.kit?.[t.asset];
      const [file, , , wheels, eyes] = fileOf(a) ?? [];
      // Two that are put together once more can have a picture of another height. How large they are doesn't change by that, see seat in src/composite/routes.js.
      const { asset, tall, cap, first: { tall: _, ...spot }, ...look } = standing(t);
      const size = Math.round((200 * tall) / ((a?.box?.[3] ?? 1) * (a?.joined?.high ?? 1)));
      return [t.id, { name: t.name, picture: `${asset} ${file}`, size, place: print(spot), look: print(look), cap: print(cap), eyes: print(eyes), wheels: print(wheels), glance: away.includes(t.id) }];
    })),
  };
}
// Why somebody is asked although they said yes to this scene before, in one line, or null. Of a yes from an older version nobody knows any more what it was for.
const OF_THING = { size: 'size', place: 'place', look: 'look', cap: 'fuel cap', eyes: 'eyes', wheels: 'wheels', glance: 'glance' };
const OF_SCENE = { background: 'the background', view: 'the view', light: 'the light', front: 'what stands in front' };
export function whyAgain({ agreed, parts }) {
  if (!agreed) return null;
  const before = 'You said yes to this scene before';
  if (!agreed.things || !parts) return `${before}, and something in it has changed since then.`;
  // Its cap, its eyes and its wheels are at other places of another picture, and nobody has done anything to them.
  const differs = (now, was) => Object.keys(OF_THING).filter((key) => (key === 'size' ? Math.abs(now.size - was.size) > 1 : now[key] !== was[key]) && (now.picture === was.picture || !['cap', 'eyes', 'wheels'].includes(key))).map((key) => OF_THING[key]);
  const all = Object.entries(parts.things);
  const known = all.filter(([id]) => agreed.things[id]).map(([id, now]) => [now, [...(now.picture === agreed.things[id].picture ? [] : ['picture']), ...differs(now, agreed.things[id])]]).filter(([, what]) => what.length);
  const changed = [...known.map(([now, what]) => `${listed(what.map((w) => `the ${w}`))} of ${now.name}`), ...Object.entries(OF_SCENE).filter(([key]) => parts[key] !== agreed[key]).map(([, name]) => name)];
  const isOne = changed.length === 1 && !(known[0]?.[1].length > 1 || ['eyes', 'wheels'].includes(known[0]?.[1][0]));
  const [added, gone] = [all.filter(([id]) => !agreed.things[id]), Object.entries(agreed.things).filter(([id]) => !parts.things[id])].map((list) => list.map(([, t]) => t.name));
  const are = (list) => `${listed(list)} ${list.length > 1 ? 'are' : 'is'}`;
  const said = [changed.length && `${listed(changed)} ${isOne ? 'has' : 'have'} changed`, added.length && `${are(added)} new in it`, gone.length && `${are(gone)} not in it any more`].filter(Boolean);
  return said.length ? `${before}. Since then ${listed(said)}.` : `${before}, and now it is as it was then.`;
}
// Whose eyes are to look elsewhere than in their file at some moment: ids.
function eyesTold(project, scene) {
  const c = cleanScene(scene.composite);
  return c.things.filter((t) => looksAway(c, t, project.kit?.[t.asset])).map((t) => t.id);
}
// A yes to a face that looks elsewhere is also one to the face as it is in the file, but not the other way round.
const isCovered = (look, project, scene) => look?.key === lookKey(project, scene) && eyesTold(project, scene).every((id) => look.eyes?.includes(id));
// A yes that was given somewhere else: the motion test asks for the same scene itself, see src/motion-test.js.
const motionTest = () => readJson(path.join(dataDir(), 'motion-test', 'roadside.json'), null);
function yesFromTest(project, scene) {
  const test = motionTest();
  return test?.project === project.id && !!test.approved && test.approved === drawnKey(project, scene);
}
// In the AI Lab somebody has said yes to the scene that all versions come from, see copyOf in src/lab/copies.js. The versions are there to be compared.
export const isVersion = (project) => project.from === 'lab' && project.approval?.base === true;
// What was filmed already with exactly these pictures is not filmed again, for example when only the sound is another one.
const isFilmed = (project, scene) => { const key = drawnKey(project, scene); return !!project.media?.[scene.id]?.clips.some((v) => v.drawn === key && fs.existsSync(path.join(mediaDir(project.id), v.file))); };
// Whoever is being asked about a scene, or wanted something else in it, has the last word. Then nothing that they know from elsewhere stands for their yes.
export function hasYes(project, scene) {
  const look = looksOf(project)[scene.id];
  if (look?.said === 'yes' && isCovered(look, project, scene)) return true;
  return isVersion(project) || isFilmed(project, scene) || yesFromTest(project, scene) || ((!look || look.said === 'yes') && onlyGoesOn(project, scene));
}
// A finished scene with a yes stays as it is, also when a file in it becomes another one after that, for example because the pupils are marked a little better. Nothing
// of it is drawn again, so there is no picture of it to ask about. The next scene that is drawn shows what has changed. Whoever changes something in the scene
// itself, or wants it made once more, has taken that yes back.
export function staysAsItIs(project, scene) {
  const { state, files } = stateOf(project, scene);
  return state === 'kept' && !!files.clip;
}
// For the versions of the AI Lab, see copyOf in src/lab/copies.js. All of them are drawn anew, a finished scene too, so what has become another one since then is shown first.
export const allHaveYes = (project) => project.scenes.every((s) => !s.composite || hasYes(project, s));
// The app has worked out once more where a scene begins, because a newer version of it moves the viewer a little otherwise, see src/composite/begins.js. Nobody can
// see that, and everybody in it looks as before. So what somebody has said about it still counts.
export function staysSaid(project, scene, change) {
  const look = looksOf(project)[scene.id];
  const holds = isCovered(look, project, scene);
  change();
  if (holds) Object.assign(look, { key: lookKey(project, scene), parts: partsOf(project, scene) });
}
// The picture that fits the scene as it is now, whatever was said about it. Null when there is none.
export function currentLook(project, scene) {
  const look = looksOf(project)[scene.id];
  return isCovered(look, project, scene) && eyesTold(project, scene).length === (look.eyes?.length ?? 0) && look.pictures.every((p) => fs.existsSync(path.join(mediaDir(project.id), p.file))) ? look : null;
}

// ---------- Which moments ----------
// How much of everybody can be seen at a moment: { id, name, inside, high, covers }, all in parts of 1. inside: how much of it is within the picture, and not
// behind something that stands at the place, such as a bush. covers: how much of the picture that fills.
function seenIn(plan, t) {
  const eyes = eyesOf(plan, t);
  const moved = isYou(plan) || goesAlong(plan);
  const see = (p) => (moved ? toPictureFrom(plan.view, eyes, p, ASPECT) : toPicture(plan.view, p, ASPECT));
  const rooted = rootedAt(plan, t, ASPECT).filter((r) => r.edges);
  return plan.things.filter((x) => seenAt(x, t) > 0.5).map((x) => {
    const at = whereOf(plan, x, t);
    const half = widthOf(plan.assets[x.asset], at.tall, x.look?.facing) / 2;
    const [left, right] = [see({ ...at, side: at.side - half }), see({ ...at, side: at.side + half })];
    const top = moved ? see({ ...at, above: at.above + at.tall }).y : left.y - highAt(plan.view, at.tall, at.far);
    const [wide, high] = [Math.abs(right.x - left.x), left.y - top];
    const shown = moved && see(at).away < 0.1 ? 0 : 1;
    const part = (a, b) => shown * Math.max(0, Math.min(1, b) - Math.max(0, a));
    const [from, to] = [Math.min(left.x, right.x), Math.max(left.x, right.x)];
    const away = moved ? see(at).away : at.far;
    const hidden = Math.max(0, ...rooted.filter((r) => r.away < away).map(({ edges: r }) => part(Math.max(from, r.left), Math.min(to, r.right)) * part(Math.max(top, r.top), Math.min(left.y, r.bottom))));
    const covers = part(from, to) * part(top, left.y) - hidden;
    return { id: x.id, name: x.name, inside: wide > 0 && high > 0 ? covers / (wide * high) : 0, high, covers };
  });
}
// A vehicle right in front of somebody reaches out of the picture on all sides, and nobody would say that it can't be seen.
const WELL = { inside: 0.5, high: 0.03, covers: 0.25 };
const isSeen = (x) => (x.inside >= WELL.inside && x.high >= WELL.high) || x.covers >= WELL.covers;
// How well the eyes of a drawing are seen at a moment, or 0 when they are outside of the picture.
const eyesIn = (plan, thing, t) => { const at = eyesSeen(plan, thing, t, ASPECT); return at ? (at.wide * at.seen) / at.eyes : 0; };
// The moment at which one sees best that somebody's eyes look elsewhere than in their file, or one that is shown anyway, when it is almost as good. shown: the
// seconds of those. Null when they never do so, and undefined when they do while nobody can see them.
function whenAway(plan, thing, shown) {
  const worth = (t) => Math.min(1.5, eyesAway(thing, plan.assets[thing.asset], t)) * eyesIn(plan, thing, t);
  const all = Array.from({ length: Math.max(1, Math.floor(plan.seconds / 0.125)) }, (_, i) => i * 0.125).filter((t) => eyesAway(thing, plan.assets[thing.asset], t) > 0);
  if (!all.length) return null;
  const bestOf = (times) => times.map((t) => [t, worth(t)]).reduce((a, b) => (b[1] > a[1] + 1e-6 ? b : a), [0, 0]);
  const open = bestOf(all.filter((t) => !blinksThen(plan, t)));
  const [at, best] = open[1] > 0 ? open : bestOf(all);
  return best > 0 ? shown.find((t) => worth(t) > 0.5 * best) ?? at : undefined;
}
// When the eyes are closest to the spot from which the place was painted once more, see paintedHere in does.js.
function whenNear(plan, spot) {
  const far = (t) => { const e = eyesOf(plan, t); return Math.hypot(e.x - spot.x, e.y - spot.y, e.z - spot.z) + Math.abs(e.yaw - spot.yaw) / 60; };
  const all = Array.from({ length: Math.floor(plan.seconds / 0.25) + 1 }, (_, i) => i * 0.25);
  return all.reduce((a, b) => (far(b) < far(a) ? b : a));
}
// How well each of them can be judged at a moment, from 0 to 1: at 1 all of it is in the picture, and at least three tenths as high as that.
const judgedAt = (plan, t) => Object.fromEntries(seenIn(plan, t).filter(isSeen).map((x) => [x.id, x.inside * Math.min(1, x.high / 0.3)]));
const ENOUGH = 0.35; // of how well it can be judged at its best moment. Whoever is seen worse than that has only been seen from far away, or in part
// The same in the whole scene: all [{ t, now: { id: 0 to 1 } }], and best { id: 0 to 1 }.
const judged = new WeakMap(); // plan -> that
function judgedIn(plan) {
  if (!judged.has(plan)) {
    const all = Array.from({ length: Math.max(1, Math.floor(plan.seconds / 0.25)) }, (_, i) => i * 0.25).map((t) => ({ t, now: judgedAt(plan, t) }));
    judged.set(plan, { all, best: Object.fromEntries(plan.things.map((x) => [x.id, Math.max(...all.map(({ now }) => now[x.id] ?? 0))])) });
  }
  return judged.get(plan);
}
// The first picture, and later ones for whoever isn't seen well in it, or looks elsewhere then: [{ at, shows: [names], looks: [names] }]. shows says who is
// seen in the first one, and in a later one whom it is there for, such as a can that stands far away in the beginning and is picked up in the end. looks
// says whose eyes are not as in their file. never: who is not seen in any of them. unseen: whose eyes look elsewhere when nobody can see them. anew: the
// place out of a picture that an AI has painted from there.
const told = new WeakMap(); // plan -> that
export function momentsOf(plan) {
  if (!told.has(plan)) told.set(plan, findMoments(plan));
  return told.get(plan);
}
function findMoments(plan) {
  const { all, best } = judgedIn(plan);
  let left = plan.things.filter((x) => best[x.id] > 0); // whom nobody has seen well yet
  const isWell = (now) => (x) => now[x.id] >= ENOUGH * best[x.id];
  const shownAt = (t) => { const fresh = left.filter(isWell(judgedAt(plan, t))); left = left.filter((x) => !fresh.includes(x)); return fresh.map((x) => x.name); };
  const inFirst = seenIn(plan, 0).filter(isSeen).map((x) => x.name);
  shownAt(0);
  const moments = [{ at: 0, shows: inFirst }];
  const unseen = [];
  for (const x of plan.things) {
    const when = whenAway(plan, x, moments.map((m) => m.at));
    if (when === undefined) unseen.push(x.name);
    if (typeof when !== 'number') continue;
    const at = Math.round(when * 100) / 100;
    let one = moments.find((m) => m.at === at);
    if (!one) moments.push(one = { at, shows: shownAt(at) });
    (one.looks ??= []).push(x.name);
  }
  const most = MOST_MORE + moments.length - 1;
  // The moment in which most of them are seen well, and of those the one that shows them best. Only when there is no other, one in which somebody blinks.
  const worth = ({ t, now }) => (left.filter(isWell(now)).length + left.reduce((n, x) => n + (now[x.id] ?? 0), 0) / 100) * (blinksThen(plan, t) ? 0.1 : 1);
  while (left.length && moments.length <= most) {
    const { t } = all.reduce((a, b) => (worth(b) > worth(a) + 1e-6 ? b : a));
    moments.push({ at: Math.round(t * 100) / 100, shows: shownAt(t) });
  }
  for (const spot of paintedHere(plan)) {
    const at = Math.round(whenNear(plan, spot) * 100) / 100;
    const same = moments.find((m) => Math.abs(m.at - at) < 0.3);
    if (same) same.anew = true; else moments.push({ at, shows: [], anew: true });
  }
  return { moments: moments.sort((a, b) => a.at - b.at), never: plan.things.filter((x) => !best[x.id]).map((x) => x.name), unseen };
}

// ---------- A scene that only goes on ----------
// Whether somebody has said yes to the finished scene, and it would be drawn in exactly the same way now. A clip that was kept stays when a file in it
// becomes another one, so the yes alone doesn't say that.
function isKept(project, scene) {
  const { state, files } = stateOf(project, scene);
  return state === 'kept' && !!project.media?.[scene.id]?.clips.some((v) => v.file === files.clip && v.drawn === drawnKey(project, scene));
}
// on: how scene n would begin when it was put together from the end of the one before it now. Another version of the app can have ended that one a little
// differently: the head turns more calmly since then, or the eyes get used to the dark faster. As long as nobody would see a jump there, this gives on with the
// numbers that the scene has itself. Without it everybody who gets a new version in the middle of a film would be asked about pictures that they know.
function asItBegins(project, n, on) {
  if (!on.you || !goesOn(project, n)) return on;
  const own = cleanScene(project.scenes[n].composite);
  const things = on.things.map((t) => {
    const mine = own.things.find((x) => x.id === t.id);
    if (!mine) return t;
    const { tall, slope, yaw, tip, lean, keys: [{ side, far, above }] } = mine;
    return { ...t, tall, slope, yaw, tip, lean, keys: [{ ...t.keys[0], side, far, above }, ...t.keys.slice(1)] };
  });
  return { ...on, you: { ...on.you, start: own.you?.start }, things };
}
// Whoever has looked at the short test of their film and said that it is made like that, see keepMotionTest in src/motion-test.js, knows everybody who was seen there,
// but only exactly as they were there: the same file, as large, at the same spot of the same place, in the same light. Gives those of scene, [{ plan, thing }] in the
// plan of the test. Nobody knows what stands in a test that was changed after it was drawn.
const THE_SAME = ['picture', 'size', 'place', 'look', 'cap', 'eyes', 'wheels'];
function knownFromTest(project, scene) {
  const test = motionTest();
  const made = test?.short && test.saved && test.from?.id === project.id ? getProject(test.project) : null;
  const shown = made?.scenes[0];
  if (!shown?.composite || test.start?.look !== drawnKey(made, shown)) return [];
  const [then, now] = [partsOf(made, shown), partsOf(project, scene)];
  if (then.light !== now.light || shown.composite.background.asset !== scene.composite.background.asset) return [];
  const plan = planNow(made, shown);
  return plan.things.filter(({ id }) => now.things[id] && THE_SAME.every((key) => then.things[id][key] === now.things[id][key])).map((thing) => ({ plan, thing }));
}
// In a film that follows a plan every scene waits for a yes once it is made, and stands beside their originals then. So when all scenes before this one have
// theirs, this one begins exactly with the picture on which the last of them ended, and everything of theirs in it was seen there already, or in the short test
// that they have said yes to, a picture of its beginning would show nothing new, and nobody is asked beforehand once more. What is seen for the first time is
// still shown before anything is filmed: one more file, or a look to the side.
export function onlyGoesOn(project, scene) {
  const n = project.scenes.findIndex((s) => s.id === scene.id);
  if (!project.direction || n < 1) return false;
  const before = project.scenes.slice(0, n);
  if (!before.every((s) => s.composite && staysAsItIs(project, s)) || !isKept(project, before.at(-1))) return false;
  const [key, on] = [lookKey(project, scene), onwardFrom(project, cleanScene(before.at(-1).composite))];
  if (key !== lookKey(project, { composite: on }) && key !== lookKey(project, { composite: asItBegins(project, n, on) })) return false;
  const seen = before.filter((s) => isKept(project, s)).map((s) => planNow(project, s)).flatMap((p) => p.things.map((thing) => ({ plan: p, thing })));
  const [plan, looks] = [planNow(project, scene), eyesTold(project, scene)];
  const { best } = judgedIn(plan);
  // Seen before, and not only as a small spot far away. Whose eyes look elsewhere here were seen looking elsewhere, too.
  const isKnownFrom = (all) => (x) => {
    const was = all.filter(({ thing }) => thing.asset === x.asset);
    return was.some(({ plan: p, thing }) => judgedIn(p).best[thing.id] >= ENOUGH * best[x.id]) && (!looks.includes(x.id) || was.some(({ plan: p, thing }) => typeof whenAway(p, thing, []) === 'number'));
  };
  const fresh = plan.things.filter((x) => best[x.id] > 0 || looks.includes(x.id)).filter((x) => !isKnownFrom(seen)(x));
  return !fresh.length || fresh.every(isKnownFrom([...seen, ...knownFromTest(project, scene)]));
}

// ---------- The pictures ----------
// They are drawn exactly like the finished video. Gives what keepLook() saves.
export async function drawLook(project, scene, { check = () => {} } = {}) {
  const [key, eyes] = [lookKey(project, scene), eyesTold(project, scene)];
  const { moments } = momentsOf(planNow(project, scene));
  // The first one is shown large. When a scene begins with an empty view, that is the moment in which somebody comes into it.
  const large = moments.find((m) => m.shows.length) ?? moments[0];
  const name = `look-${scene.id.slice(0, 8)}-${newId().slice(0, 8)}`;
  const pictures = [];
  try {
    for (const [i, { at, shows, looks, anew }] of [large, ...moments.filter((m) => m !== large)].entries()) {
      check();
      const file = `${name}-${i + 1}.png`;
      pictures.push({ at, file, shows, ...(looks && { looks }), ...(anew && { anew }) });
      await stillAt(project, at, path.join(mediaDir(project.id), file), { ...size(), ...finely(), check, sceneId: scene.id });
    }
  } catch (err) {
    for (const { file } of pictures) fs.rmSync(path.join(mediaDir(project.id), file), { force: true });
    throw err;
  }
  return { key, ...(eyes.length && { eyes }), parts: partsOf(project, scene), pictures, madeAt: new Date().toISOString(), said: null };
}
const drop = (project, files) => { for (const file of files) if (/^look-[\w-]+\.png$/.test(file ?? '')) fs.rmSync(path.join(mediaDir(project.id), file), { force: true }); };
const filesIn = (look) => [...(look?.pictures ?? []).map((p) => p.file), look?.before?.file].filter(Boolean);
// The one before stays beside it when somebody didn't like it, so they can see what has changed. What belongs to scenes that are gone is cleared away.
export function keepLook(project, sceneId, look) {
  project.approval ??= {};
  const looks = (project.approval.looks ??= {});
  const old = looks[sceneId];
  if (!project.scenes.some((s) => s.id === sceneId)) return drop(project, filesIn(look));
  const said = ['no', 'change'].includes(old?.said) ? old : old?.last;
  const before = said ? { file: old.pictures[0].file, said: said.said, ...(said.note && { note: said.note }) } : old?.said === null ? old.before : undefined;
  const agreed = old?.said === 'yes' ? old.parts ?? {} : old?.agreed;
  looks[sceneId] = { ...look, ...(before && { before }), ...(agreed && { agreed }) };
  const keeps = new Set(filesIn(looks[sceneId]));
  drop(project, filesIn(old).filter((f) => !keeps.has(f)));
  for (const id of Object.keys(looks)) if (!project.scenes.some((s) => s.id === id)) { drop(project, filesIn(looks[id])); delete looks[id]; }
  return looks[sceneId];
}

// ---------- The question ----------
const isOpen = (project, scene) => { const look = currentLook(project, scene); return !!look && look.said === null && !hasYes(project, scene); };
export const openLooks = (project) => project.scenes.filter((s) => s.composite && isOpen(project, s));
export function answerLook(project, sceneId, { answer, note = '' }) {
  const look = project.approval.looks[sceneId];
  Object.assign(look, { said: answer, saidAt: new Date().toISOString() });
  if (note) look.note = note; else delete look.note;
  delete look.last;
  if (answer === 'yes') { drop(project, [look.before?.file]); delete look.before; delete look.agreed; }
}
// Somebody who asks for the video once more, without having changed anything after a no, is asked once more.
export function askAgain(project, sceneId) {
  const look = project.approval?.looks?.[sceneId];
  if (!look) return;
  if (look.said === 'no' || look.said === 'change') look.last = { said: look.said, ...(look.note && { note: look.note }) };
  look.said = null;
  delete look.note;
}
// In a video that follows a plan the viewer stands beside the vehicle in the end. A flat picture makes a face narrow there, and whoever sits in it can only be
// turned towards them when they are a file of their own. So that is said with the opening, as long as somebody can still choose other files.
function besideLater(project, scene, plan) {
  const { vehicle } = project.direction ?? {};
  const [thing, asset] = [plan.things.find((x) => x.asset === vehicle), plan.assets[vehicle]];
  if (!thing || project.scenes[0] !== scene || asset?.kind !== 'picture' || (asset.layers && !thing.flat)) return [];
  return [{ level: 'warn', text: `Later in this film you stand beside ${thing.name}. ${asset.layers ? 'You let whoever sits in it stay flat, so the face looks about half as wide there.'
    : 'Whoever is drawn into this picture looks about half as wide there. Give the app the vehicle and whoever sits in it as two pictures, and it turns them towards you, so that the face keeps its shape.'}` }];
}
// Whose cut-out was corrected in the library after it came into this video, see showKit in src/shelf.js. A scene never changes by that alone.
function olderIn(project, plan) {
  const kit = showKit(project.kit ?? {});
  return plan.things.filter((x) => kit[x.asset]?.touched).map((x) => ({ level: 'warn', text: `${whatIsNewer(kit[x.asset])} This scene still has the older one. To take the newest version, click on ${x.name} in the scene.` }));
}
// What could go wrong in it, worked out from where everything stands. Only what is seen in the first picture, or never.
export function oddIn(project, scene) {
  const plan = planNow(project, scene);
  const { never, unseen } = momentsOf(plan);
  const { found } = checkPlan(plan, { aspect: ASPECT, height: FILM.height });
  // In a video that follows a plan, what the viewer only finds later stands there from the beginning, outside of what is seen, see src/composite/meeting.js. Once
  // they have it, it goes with them, and nobody expects to see it in every scene.
  const later = project.direction ? plan.things.find((x) => x.asset === project.direction.fuel)?.name : null;
  const isTheirs = project.scenes.slice(0, Math.max(0, project.scenes.indexOf(scene))).some((s) => s.composite?.you?.does?.some((d) => d.what === 'take'));
  const narrow = found.filter((f) => f.kind === 'narrow').map((f) => ({ level: 'warn', text: f.text }));
  return [
    ...olderIn(project, plan),
    ...(narrow.length ? narrow : besideLater(project, scene, plan)),
    ...never.filter((name) => name !== later || !isTheirs).map((name) => (name === later ? { level: 'info', text: `${name} is there already, outside of this view. You find it in a later scene.` }
      : { level: 'warn', text: `${name} is hardly seen anywhere in this scene. Move it into the picture, or make it larger.` })),
    ...unseen.filter((name) => !never.includes(name)).map((name) => ({ level: 'warn', text: `The eyes of ${name} look elsewhere in this scene, but they are outside of the picture then, so nobody sees it.` })),
    ...found.filter((f) => ['soft', 'floating', 'sinking', 'collision'].includes(f.kind) && f.at < 0.5 && f.bad >= 0.3).slice(0, 3).map((f) => ({ level: 'warn', text: f.text })),
  ];
}
