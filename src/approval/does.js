// What a scene of somebody's own files makes of each of them: how it stands there, and what changes in the drawing while the scene goes on, such as its
// eyes. No AI has any part in it, so everything can be said exactly. It is read off the plan, in which all that the list of the viewer brings about is worked
// in already, see planOf in public/composite/plan.js. So nobody is told that wheels turn on something that stands still, and no look to the side is left out.
import { eyesAtTime, seedOf } from '../../public/composite/eyes.js';
import { cleanScene, planOf } from '../../public/composite/plan.js';
import { isTurned } from '../../public/composite/seen.js';
import { eyesOf, goesAlong, isYou, turnsAlong, whereOf } from '../../public/composite/you.js';
import { fingerprint } from '../storyboard.js';

// The plan of a scene as it is now. The page asks again and again while somebody looks at a question, and working it out takes a moment. So it is kept for
// as long as nothing that it is made of is another one: the scene itself, and all that is known about its files, such as the way of a camera, which is only
// measured later.
const plans = new Map();
export function planNow(project, scene) {
  const c = cleanScene(scene.composite);
  const kit = Object.fromEntries([c.background.asset, ...c.things.map((t) => t.asset)].filter((id) => project.kit?.[id]).map((id) => [id, project.kit[id]]));
  const key = fingerprint(project.id, c, kit);
  if (!plans.has(key)) plans.set(key, planOf(structuredClone({ id: project.id, kit }), c));
  if (plans.size > 40) plans.delete(plans.keys().next().value);
  return plans.get(key);
}

// The pictures of the place that an AI has painted once more for this video, each from another spot, see public/composite/nearer.js. The ones that came with a
// place of the app are left out: nothing of somebody's own is in them, and they belong to it like its first picture.
export const paintedHere = (plan) => (plan.background?.nearer ?? []).filter((n) => n.url.includes('/media/'));

const metres = (v) => (v < 0.95 ? `${Math.round(v * 100)} cm` : `${Math.round(v * 10) / 10} m`);
const degrees = (v) => `${Math.round(Math.abs(v) * 10) / 10}°`;
export const listed = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] ?? '');
export const KIND = { picture: 'picture', sheet: 'sheet of pictures', sequence: 'row of pictures', clip: 'film', model: '3D file' };

// ---------- The eyes ----------
// How far the eyes of a drawing are from how they are in its file at a moment. 0: as they were drawn. 1: the pupils have moved by half of their own width, or
// the lids are closed. Blinking doesn't count.
export function eyesAway(thing, asset, t) {
  const keys = thing.eyes?.keys;
  if (asset?.kind !== 'picture' || !asset.eyes?.length || !keys?.length) return 0;
  const now = eyesAtTime({ keys }, asset.eyes, t, { aspect: (asset.width || 1) / (asset.height || 1) });
  return Math.max(...now.map((e, i) => Math.max(e.on > 0.1 ? Math.hypot(e.x, e.y) / asset.eyes[i].rx : 0, e.lid > 0.05 ? e.lid : 0)));
}
// Whether somebody blinks right then. In a picture of such a moment nobody would see how they look.
export const blinksThen = (plan, t) => plan.things.some((x) => {
  const { kind, eyes } = plan.assets[x.asset] ?? {};
  if (kind !== 'picture' || !eyes?.length || !x.eyes?.blinks) return false;
  const lid = (acts, at) => eyesAtTime(acts, eyes, at, { seed: seedOf(x.id) })[0].lid;
  return [t - 0.05, t, t + 0.05].some((at) => lid(x.eyes, at) > lid({ keys: x.eyes.keys }, at) + 0.02);
});
// Whether they look elsewhere at any moment, without working out when: thing as it is saved in the scene, and what the list of the viewer says.
export function looksAway({ camera, you }, thing, asset) {
  if (asset?.kind !== 'picture' || !asset.eyes?.length) return false;
  return (thing.eyes?.keys ?? []).some((k) => k.x !== undefined || k.y !== undefined || k.lid)
    || (camera.kind === 'you' && (you?.does ?? []).some((a) => a.what === 'looks' && a.thing === thing.id && (['you', 'left', 'right'].includes(a.at ?? 'you') || a.lid)));
}

// ---------- In words ----------
// How far it is from the eyes of the viewer when the scene begins, as the scene builder says it too, or in whose hand it is.
function spotOf(plan, thing) {
  const away = (t) => { const [at, e] = [whereOf(plan, thing, t), eyesOf(plan, t)]; return { at, far: Math.hypot(at.far - e.z, isYou(plan) || goesAlong(plan) ? at.side - e.x : 0) }; };
  const { at, far } = away(0);
  if (at.held) return 'in your hand';
  if (at.by) return `in the hand of ${plan.things.find((x) => x.id === at.by.who)?.name ?? 'somebody'}`;
  const end = Math.max(0, (thing.to ?? plan.seconds) - 0.05);
  return `${metres(far)} away${Math.abs(away(Math.min(end, plan.seconds)).far - far) > 0.4 ? ' when the scene begins' : ''}`;
}
// What it does there. Gives { moves, inside }: inside is whether something in the drawing itself changes.
function doesIn(plan, scene, thing, asset) {
  const own = scene.things.find((x) => x.id === thing.id) ?? thing; // without what the viewer brings about
  const did = (what) => (scene.camera.kind === 'you' ? (scene.you?.does ?? []).filter((a) => a.what === what && a.thing === thing.id) : []);
  const flat = asset.kind === 'picture';
  const [first] = own.keys;
  const goes = own.keys.some((k) => Math.hypot(k.side - first.side, k.far - first.far) > 0.02);
  // An engine that runs while the vehicle stands there: nothing but a little trembling, see thingAt in moves.js.
  const shakes = !!thing.drive?.stands;
  const rides = !!thing.drive && !shakes;
  const wheels = flat && !!asset.wheels?.length && !!(rides || (thing.rolls && (thing.drives || goes)));
  const looks = looksAway(scene, thing, asset);
  const pupils = looks && !!thing.eyes?.keys?.some((k) => eyesAway({ eyes: { keys: [{ t: 0, x: k.x, y: k.y }] } }, asset, 1) > 0);
  const lids = looks && !!thing.eyes?.keys?.some((k) => k.lid > 0.05);
  const blinks = flat && !!asset.eyes?.length && !!thing.eyes?.blinks;
  const [drives] = did('drives');
  const moves = [
    asset.kind === 'model' && 'it moves as its 3D file can', ['clip', 'sequence', 'sheet'].includes(asset.kind) && 'it moves as in your file',
    (own.from > 0 || did('comes').length > 0) && 'it appears', did('take').length > 0 && 'you pick it up', did('pour').length > 0 && 'you tip it over', did('give').length > 0 && 'you give it away', did('put').length > 0 && 'you put it down',
    pupils && (did('looks').some((a) => (a.at ?? 'you') === 'you') ? 'its eyes look at you' : 'its eyes look somewhere else than in your file'), lids && 'its lids close a little', blinks && 'it blinks',
    drives ? (drives.way === 'closer' ? 'it drives closer' : 'it drives away') : goes && 'it goes to another spot', wheels && 'its wheels turn', rides && 'it rocks on its springs', shakes && 'it trembles a little while its engine runs', own.sway && 'it sways a little', isYou(plan) && plan.you.walks?.length > 0 && !drives && turnsAlong(thing, asset) && 'it keeps its front turned to you',
    thing.cap && flat && (scene.camera.kind === 'you' ? scene.you?.does ?? [] : []).some((a) => a.what === 'pour' && a.to === thing.id) && 'you take its fuel cap off and put it back',
    (did('goes').length > 0 || own.to < plan.seconds) && 'it disappears',
  ].filter(Boolean);
  return { moves, pupils, lids: lids || blinks, inside: wheels || pupils || lids || blinks };
}
// Everything that is done with somebody or something that stands in the scene, in sentences. thing: as it is in the plan. painted: an AI has made the file.
export function doneWith(plan, scene, thing, asset, { painted = false } = {}) {
  const { look = {} } = thing;
  const { moves, pupils, lids, inside } = doesIn(plan, scene, thing, asset);
  const more = [look.bright && `${look.bright > 0 ? 'brighter' : 'darker'}`, look.warm && `${look.warm > 0 ? 'warmer' : 'cooler'}`].filter(Boolean);
  return [
    painted ? `This ${KIND[asset.kind]} was newly painted by an AI. It is not your picture.` : asset.joined ? 'The app put it together out of two of your own pictures. Neither of them is painted again.'
      : asset.kind === 'model' ? 'Your 3D file, drawn from where the viewer stands.' : `Your own ${KIND[asset.kind]}. Nothing in it is painted again.`,
    asset.cut && 'The app took its background away.',
    `It is ${metres(thing.tall)} tall here and ${spotOf(plan, thing)}${thing.turn ? ', turned the other way round' : ''}.`,
    thing.slope && `It is tilted by ${degrees(thing.slope)}, because the ground rises there.`,
    thing.yaw && `It is turned in depth by ${degrees(thing.yaw)}, so it looks narrower than in your file.`,
    (thing.tip || thing.lean) && `It leans ${listed([thing.tip && `${degrees(thing.tip)} ${thing.tip > 0 ? 'back' : 'towards you'}`, thing.lean && `${degrees(thing.lean)} to the ${thing.lean > 0 ? 'right' : 'left'}`].filter(Boolean))}.`,
    look.asIs ? 'Its colours stay exactly as in your file.' : `The light of the place lies over it${more.length ? `, and you made it ${listed(more)}` : ''}${thing.shadow === false ? '.' : ', and it throws a shadow.'}`,
    look.soft > 0.04 && !look.asIs && 'It is a little softer than in your file.',
    thing.sink > 0.004 && `The ground hides its lowest ${metres(thing.sink)}.`,
    thing.mirror > 0.009 && 'It is mirrored in the wet ground.',
    // The one thing on it that isn't in the file, see cap.js.
    thing.cap && asset.kind === 'picture' && 'The app lays a small black fuel cap over it, for the moment when you fill it up. The cap is the one thing there that is not in your picture. Your file stays as it is.',
    asset.layers && !thing.flat && isTurned(plan, thing) && 'When you see it from the side, the app turns whoever sits in it towards you, so that their face keeps its shape. The vehicle stays as it is.',
    moves.length > 0 && `In this scene ${listed(moves)}.`,
    pupils && 'For its eyes the app moves the pupils of your own drawing, and fills the gap with the white around them.',
    lids && `Its lids get the colour ${asset.eyes.every((e) => e.lid) ? 'that you chose' : 'of the skin above its eyes'}.`,
    moves.length > 0 && asset.kind === 'picture' && (inside ? 'The rest of the drawing stays as it is.' : 'The drawing itself stays as it is.'),
  ].filter(Boolean);
}
