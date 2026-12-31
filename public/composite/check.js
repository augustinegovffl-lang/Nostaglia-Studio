// What can go wrong when somebody puts a scene together, worked out from where everything is and not from the finished picture. So nobody has to
// guess it, and the page can say it while somebody is still moving things around. Nothing here changes a scene.
//
// Every find: { kind, who, at, times, bad, text }. at: the second of the clip in which it begins. times: for how many looked-at moments.
// bad: from 0 to 1.
import { clamp, highAt, RAD, seenAt, toPicture, toPictureFrom } from './moves.js';
import { widthOf } from './plan.js';
import { cornersOf } from './seat.js';
import { narrowAt } from './seen.js';
import { carAt, eyesOf, goesAlong, isSomebody, isYou, whereOf } from './you.js';

const EVERY = 1 / 12; // seconds between two looks
const LIMITS = { hover: 0.04, slide: 0.12, jump: 14, still: 3, soft: 1.6 }; // metres, metres a second, metres a second, seconds, times enlarged

export const nameOf = (thing) => thing.name || 'Something';
const hasIt = (where) => (where.by ?? where.hold?.then?.by ?? where.hold?.stood?.by)?.who; // who has it in their hand, gets it, or had it
// Whether the feet, the wheels or the whole movement go along with the way.
const steps = (thing, asset) => (thing.play?.stride > 0) || (asset?.kind === 'model' && !!thing.acts?.walk) || (asset?.wheels?.length && thing.rolls) || (asset?.kind === 'model' && asset.figure?.can.roll) || thing.glides;
const WALKS = 1.35; // metres a second for each metre that somebody is tall: faster than that nobody walks
// A flat picture that is seen from the side makes a face in it narrow. much: how much narrower, see narrowAt in seen.js.
export function narrowInWords(who, much, thing, asset) {
  const how = asset.layers ? 'Under "Perspective" you can let whoever sits in it keep the shape of their face.' : isSomebody(asset) ? `Let ${who} react to you, and it keeps its shape.`
    : 'Give the app the vehicle and whoever sits in it as two pictures, and it turns them towards you there.';
  return `You see ${who} from the side in this scene, and there the face looks up to ${Math.round(much * 20) * 5} percent narrower than you drew it. ${how}`;
}
const LEAST = { narrow: 6 }; // so many of the looked-at moments, or nobody notices it

export function checkPlan(plan, { aspect = 9 / 16, height = 1920 } = {}) {
  const found = new Map();
  const note = (kind, who, at, bad, text) => {
    const key = `${kind} ${who}`;
    const had = found.get(key);
    if (!had) found.set(key, { kind, who, at: Math.round(at * 100) / 100, times: 1, bad, text });
    else { had.times += 1; if (bad > had.bad) Object.assign(had, { bad, text }); }
  };
  const moments = Math.max(1, Math.round(plan.seconds / EVERY));
  let quiet = 0;
  let before = null;
  const seenOnce = new Set();
  // What the viewer can't do the way the list says it.
  const mine = isYou(plan);
  const along = goesAlong(plan);
  if (mine) {
    for (const [i, { text }] of plan.you.problems.entries()) note('impossible', `your list ${i + 1}`, 0, 0.9, text);
    if (plan.you.does.length && plan.you.seconds > plan.seconds + 0.7) note('cut off', 'your list', plan.seconds, 0.7, `What you do takes ${plan.you.seconds.toFixed(1)} seconds, and the scene ends after ${plan.seconds}. Make the scene longer, or leave something out.`);
  }
  if (along && plan.camera.cut !== undefined) note('cut in the film', 'your film', plan.camera.cut, 0.7, `Your film has a cut at ${plan.camera.cut.toFixed(1)} seconds. From there on it shows another place, and nobody can stay where they stood. End the scene before it.`);
  if (plan.background.moves && !along && plan.things.length) note('film moves', 'your film', 0, 0.55, 'The camera of your film moves, and this scene does not go along with it, so nobody stays in their place. Under "You", choose "Goes along with the camera of your film".');
  for (let i = 0; i < moments; i += 1) {
    const t = i * EVERY;
    const here = plan.things.filter((x) => seenAt(x, t) > 0.5).map((x) => ({ thing: x, asset: plan.assets[x.asset], ...whereOf(plan, x, t) }));
    const eyes = eyesOf(plan, t);
    const car = mine && carAt(plan, t);
    if (car && !car.near && cornersOf(car).some((p) => { const { x, y, away } = toPictureFrom(plan.view, eyes, p, aspect); return away > 0.3 && x > 0.02 && x < 0.98 && y > 0.02 && y < 0.98; })) note('own car', 'your own car', t, 0.35, 'Your own car would be in the picture here. It is only made to be seen from its seat and from right beside it, so from here it is left out.');
    let moves = plan.background.kind === 'film' || plan.background.wind > 0 || (before && ['x', 'y', 'z', 'yaw', 'pitch', 'roll'].some((k) => Math.abs(eyes[k] - before.eyes[k]) > 0.002));
    for (const a of here) {
      const { thing, asset } = a;
      const who = nameOf(thing);
      const wide = widthOf(asset, a.tall, thing.look?.facing);
      const see = (p) => (mine || along ? toPictureFrom(plan.view, eyes, p, aspect) : toPicture(plan.view, p, aspect));
      const stands = { ...a, above: (a.ground ?? 0) + a.above }; // the road below it may be higher than the ground of the picture
      const left = see({ ...stands, side: a.side - wide / 2 });
      const right = see({ ...stands, side: a.side + wide / 2 });
      const top = mine || along ? see({ ...stands, above: stands.above + a.tall }).y : left.y - highAt(plan.view, a.tall, a.far);
      const much = narrowAt(plan, thing, t, aspect);
      if (much) note('narrow', who, t, much, narrowInWords(who, much, thing, asset));
      const ahead = !(mine || along) || see(a).away > 0.1;
      if (ahead && right.x > 0.02 && left.x < 0.98 && left.y > 0.02 && top < 0.98) seenOnce.add(thing.id);
      if (asset?.frames > 1 || asset?.kind === 'model' || thing.sway) moves = true;
      const old = before?.here.find((x) => x.thing.id === thing.id);
      if (old) {
        const speed = Math.hypot(a.side - old.side, a.far - old.far) / EVERY;
        if (speed > 0.01 || Math.abs(a.above - old.above) > 0.002) moves = true;
        if (a.held || old.held || a.by) continue; // it goes along with the hand, or with whoever has it now
        if (thing.acts?.walk && speed > WALKS * a.tall && !/run|jog|sprint/i.test(thing.acts.walk) && speed <= LIMITS.jump) note('hurry', who, t, clamp((speed / (WALKS * a.tall) - 1) / 2), `${who} goes ${speed.toFixed(1)} metres in a second there. Somebody this tall walks about ${(0.8 * a.tall).toFixed(1)}. Give the way more time.`);
        if (speed > LIMITS.jump) note('sudden jump', who, t, clamp(speed / 40), `${who} is suddenly somewhere else. Give the way more time.`);
        else if (speed > LIMITS.slide && a.above < 0.02 && !steps(thing, asset)) {
          note('sliding', who, t, clamp(speed / 3), asset?.frames > 1 || asset?.kind === 'model' ? `${who} moves over the ground, but the steps are not matched to the way yet. Say how far one round of the movement goes, and the feet stay where they are.`
            : `${who} is one flat picture, so it slides over the ground when it goes somewhere. ${asset?.wheels?.length ? 'Switch on "The wheels turn".' : 'Mark its wheels, or use a movement such as a sprite sheet or a 3D file.'}`);
        }
      }
      // Nobody can stand where the viewer is, and what comes along there goes through them.
      const depth = (asset?.kind === 'model' ? 0 : thing.yaw ?? 0) * RAD; // how far a flat picture is turned in depth
      const [dx, dz] = [eyes.x - a.side, eyes.z - a.far];
      if ((mine || along) && !a.held && !a.by && Math.abs(dx * Math.cos(depth) + dz * Math.sin(depth)) < wide / 2 + 0.12 && Math.abs(dz * Math.cos(depth) - dx * Math.sin(depth)) < (asset?.kind === 'model' ? widthOf(asset, a.tall, (thing.look?.facing ?? 0) + 90) / 2 : 0) + 0.2 && a.above < plan.view.eye + eyes.y && a.above + a.tall > 0.6) note('through you', who, t, 0.8, old && Math.hypot(a.side - old.side, a.far - old.far) > 0.02 ? `${who} goes right through you there. Give it a way beside you.` : `${who} stands right in your way there, and you go through it. Put it beside your way.`);
      if (a.above > LIMITS.hover && !a.goes && !a.given && !a.by && old && Math.abs(a.above - old.above) < 0.002 && thing.shadow !== false) note('floating', who, t, clamp(a.above), `${who} hangs ${Math.round(a.above * 100)} cm above the ground. Put it down, or leave it if that is what you want.`);
      if (a.above < -LIMITS.hover) note('sinking', who, t, clamp(-a.above), `${who} is ${Math.round(-a.above * 100)} cm in the ground.`);
      // How many points the file has for each point of the finished video.
      if (asset && asset.kind !== 'model') {
        const has = (asset.box?.[3] ?? 1) * asset.height;
        const needs = highAt(plan.view, a.tall, Math.max(0.35, mine || along ? Math.hypot(a.far - eyes.z, a.side - eyes.x) : a.far - eyes.z)) * height;
        if (has > 0 && needs / has > LIMITS.soft && needs > 60) note('soft', who, t, clamp((needs / has - 1) / 4), `The file of ${who} is ${Math.round(has)} points high and is shown ${Math.round(needs)} high here. The lines of a drawing stay sharp, but small things in it get soft, and so does a photograph. A larger file, or a spot further away, keeps all of it sharp.`);
      }
      // Two at one spot. A small thing right in front of a large one is no accident, so only what stands inside something counts, and what is in a hand doesn't stand.
      for (const b of here) if (b.thing.id > thing.id && hasIt(a) !== b.thing.id && hasIt(b) !== thing.id) {
        const near = Math.abs(a.far - b.far) < 0.12 * Math.min(a.tall, b.tall);
        const other = widthOf(b.asset, b.tall, b.thing.look?.facing);
        const overlap = Math.min(a.side + wide / 2, b.side + other / 2) - Math.max(a.side - wide / 2, b.side - other / 2);
        if (near && !a.held && !b.held && overlap > 0.5 * Math.min(wide, other) && a.above < 0.5 * b.tall && b.above < 0.5 * a.tall) note('collision', `${who} and ${nameOf(b.thing)}`, t, 0.6, `${who} and ${nameOf(b.thing)} stand at the same spot, one inside the other.`);
      }
    }
    quiet = moves || !before ? 0 : quiet + EVERY;
    if (quiet > LIMITS.still) note('frozen', 'the picture', t - quiet, clamp(quiet / 8), 'Nothing moves for a while. A little breathing of the camera, a movement or a film as background brings it to life.');
    before = { here, eyes };
  }
  for (const x of plan.things) if (!seenOnce.has(x.id)) note('hidden', nameOf(x), x.from ?? 0, 0.8, `${nameOf(x)} is never in the picture.`);
  return { moments, found: [...found.values()].filter((f) => f.times >= (LEAST[f.kind] ?? 1)).sort((a, b) => b.bad - a.bad), doubles: [] };
}
// The same, for a clip that is being drawn.
export const checkScene = (_, { composition, width, height }) => checkPlan(composition, { aspect: width / height, height });
