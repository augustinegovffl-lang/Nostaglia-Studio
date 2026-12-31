// What the app knows about a clip that the video AI films out of a scene of somebody's own files: who can be seen in it, and when. It is worked out
// from where everybody stands, so the clip can be compared with the scene, see src/expected.js and src/eyes.js. Nobody else could tell that somebody
// is there twice, or not any more: about a picture that somebody brings, nobody knows who is in it.
//
// It counts as long as the clip is about the same seconds of the same scene. Whoever writes another movement for it knows more than the app does.
import { focal, seenAt, toPictureFrom, widthOf } from '../../public/composite/moves.js';
import { planOf } from '../../public/composite/plan.js';
import { coveredBy, rootedAt } from '../../public/composite/seen.js';
import { eyesOf, isYou, whereOf } from '../../public/composite/you.js';
import { leaves } from './words.js';

const ASPECT = 9 / 16;
const TENTHS = 10; // it is looked up at the beginning of a clip and after every tenth of it
const EDGE = 0.04; // whoever is this close to the edge of the picture may be in it as well, because no video model takes it that exactly
const LARGE = { character: 0.1, other: 0.05 }; // how much of the height of the picture somebody or something has at least who is clearly there
const WINDOW = { left: 0.1, right: 0.9, top: 0.08, bottom: 0.8 }; // the part of the picture in which the side window of the viewer's own car is

const typeOf = (plan, thing) => plan.assets[thing.asset]?.from?.type ?? 'prop';
// Where somebody is in the picture, all of them, also what is outside of it: { left, right, top, bottom, away }, or null for whoever is behind the viewer.
export function boxOf(plan, thing, t) {
  if (seenAt(thing, t) < 0.05) return null;
  const [at, eyes] = [whereOf(plan, thing, t), eyesOf(plan, t)];
  const [foot, head] = [0, at.tall].map((more) => toPictureFrom(plan.view, eyes, { ...at, above: (at.above ?? 0) + more }, ASPECT));
  const [away, wide] = [(foot.away + head.away) / 2, widthOf(plan.assets[thing.asset], at.tall, at.facing ?? thing.look?.facing)];
  // From its middle nobody can tell where something is that is wider than it is far away, such as the vehicle that is being filled up.
  const covered = away < wide ? coveredBy(plan, thing, t, ASPECT) : null;
  if (covered) return covered;
  if (Math.max(foot.away, head.away) < 0.1) return null;
  const [x, half] = [(foot.x + head.x) / 2, (focal(plan.view) * wide) / (2 * Math.max(0.2, away) * ASPECT)];
  return { left: x - half, right: x + half, top: Math.min(foot.y, head.y), bottom: Math.max(foot.y, head.y), away, near: Math.min(foot.away, head.away) < 0.3 };
}
const inside = (from, to, least = 0, most = 1) => Math.min(to, most) - Math.max(from, least);

// 2: clearly in the picture. 1: perhaps, because only a part of them is in it, they are small, or something is in front of them. 0: not at all.
function howWell(plan, thing, t, boxes) {
  const box = boxes.get(thing.id);
  if (!box) return 0;
  const [w, h] = [inside(box.left, box.right), inside(box.top, box.bottom)];
  if (w < -EDGE || h < -EDGE) return 0;
  const [wide, high, someone] = [box.right - box.left, box.bottom - box.top, typeOf(plan, thing) === 'character'];
  // What somebody is told by: the upper half of a character, and all of a thing.
  const part = { ...box, bottom: someone ? box.top + high / 2 : box.bottom };
  const shown = Math.max(0, inside(part.left, part.right)) * Math.max(0, inside(part.top, part.bottom));
  const enough = someone ? box.top > -0.03 && shown > 0.7 * wide * (part.bottom - part.top) : shown > 0.5 * wide * high || shown > 0.2;
  if (box.near || seenAt(thing, t) < 0.95 || !enough || h < LARGE[someone ? 'character' : 'other']) return 1;
  // Whatever is nearer hides what is behind it. Of a piece of the background that stands in front, nobody knows here how much of it is there.
  const hides = (b) => b.away < box.away - 0.05 && Math.max(0, inside(b.left, b.right, part.left, part.right)) * Math.max(0, inside(b.top, b.bottom, part.top, part.bottom)) > 0.35 * wide * (part.bottom - part.top);
  if (plan.things.some((x) => x.id !== thing.id && boxes.get(x.id) && hides(boxes.get(x.id))) || plan.front?.some((f) => f.far < box.away) || rootedAt(plan, t).some((x) => x.edges && hides({ ...x.edges, away: x.away }))) return 1;
  // Out of the window of a car only a part of the picture shows what is outside, and while somebody gets out, their door is in the way.
  const [opens, stands] = leaves(plan) ?? [-Infinity, -Infinity];
  if (t < stands) return t < opens && part.left > WINDOW.left && part.right < WINDOW.right && part.top > WINDOW.top && part.bottom < WINDOW.bottom ? 2 : 1;
  return 2;
}

// video: { id, kit }. scene: a cleaned composite. from, to: the seconds of it that the clip shows. Gives [{ profile, name, type, seen }] for everybody who
// is in it at any time. seen: one number for the beginning and one after every tenth of the clip, see howWell, such as "22222211000".
export function whoIsIn({ id = '', kit }, scene, { from = 0, to = scene.seconds } = {}) {
  const plan = planOf({ id, kit }, scene);
  const times = Array.from({ length: TENTHS + 1 }, (_, i) => Math.min(from + ((to - from) * i) / TENTHS, to - 0.02));
  const all = times.map((t) => new Map(plan.things.map((x) => [x.id, boxOf(plan, x, t)])));
  return plan.things.map((x) => ({ profile: plan.assets[x.asset]?.from?.id ?? null, name: plan.assets[x.asset]?.from?.name ?? x.name, type: typeOf(plan, x), seen: times.map((t, i) => howWell(plan, x, t, all[i])).join('') })).filter((w) => /[12]/.test(w.seen));
}
// Whether it is seen through the viewer's own eyes, with their own hands and legs in it, or their car. Nobody has to stand there for that.
export const throughOwnEyes = ({ id = '', kit }, scene) => { const plan = planOf({ id, kit }, scene); return isYou(plan) || !!plan.you?.car; };
