// What somebody has decided about one film counts more than any taste of the app. When a video has a direction (project.direction), its rules are checked one
// by one: first in the scenes as they were put together, which is known before anything is drawn, and then in the finished film. Every rule gets one answer:
//   found   it is not kept, with the scene and the second
//   fine    it is kept, and how that is known
//   open    nobody can tell yet, or it is for a person to look at
// Nothing is changed or thrown away because of it. A person decides.
//
// "stranded": somebody sits in a vehicle that has run out of fuel. The viewer gets out of their own car, walks over, picks up a can and fills it up. The one in
// the vehicle never moves, except for one glance to the side, and drives off.
import { narrowInWords } from '../../public/composite/check.js';
import { toPictureFrom } from '../../public/composite/moves.js';
import { cleanScene } from '../../public/composite/plan.js';
import { coveredBy, eyesSeen, narrowAt } from '../../public/composite/seen.js';
import { faceOf } from '../../public/composite/towards.js';
import { endsOf, eyesOf, isSomebody, isYou, whereOf } from '../../public/composite/you.js';
import { boxOf } from '../animate/knows.js';
import { planNow } from '../approval/does.js';
import { hasOldBody, olderIn, secondsOf, showsBody } from '../composite/film.js';
import { fitsIn } from '../composite/words.js';
import { currentClip, currentSpeech } from '../media.js';
import { isOf, looksIn, looksThen, readAlike, saying } from '../sight/alike.js';
import { fingerprint, isComposite } from '../storyboard.js';
import { wrongIn } from './shown.js';
import { soundsHeard, soundsPlanned } from './sounding.js';

const once = (n) => Math.round(n * 10) / 10;
const large = (text) => text[0].toUpperCase() + text.slice(1);
const list = (all) => (all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0]);

// What is asked of the film. seconds: from, to, and up to where it may be a little longer.
export const DIRECTIONS = {
  stranded: {
    name: 'The stranded driver', seconds: [25, 35, 40], glance: { after: [0.5, 1.8], long: [0.9, 2.2] }, empty: 3, dark: 1.5, talks: 0.5, rest: 1.5,
    // away: for so many seconds in a row one may see neither the driver nor the vehicle nor the can, while one looks down. found: how tall the can is at least when one
    // looks at it for the first time, in parts of the height of the picture. Both were measured on one film: there one looked down for 3.3 seconds, which was far too
    // long for whoever saw it, and its can had 0.072, which was far too small. Nobody has counted how much is enough. The limits are only clearly better than that.
    away: 1.5, found: 0.1,
    rules: {
      still: 'The driver stays seated and does not move', face: 'The face of the driver keeps its shape', silent: 'Only you speak', away: 'Your eyes stay up, and go down to the ground only for a moment', glance: 'One glance to the side, and then forward again', can: 'One can, and it is not in your hand at the start', found: 'The can is large enough in the picture when you find it', cap: 'You open its fuel cap before you pour',
      joins: 'Every scene goes on exactly where the one before ended', shown: 'The film shows every scene the way you said yes to it', cuts: 'No cuts inside the film', zoom: 'No zoom', words: 'No words on the screen', long: '25 to 35 seconds',
      lines: 'Your lines, each one once', silence: 'Silence between the lines', sounds: 'The door, your steps and clothes, the can, the gasoline, the engine and the wind can be heard', quiet: 'In the end its engine fades away, and only the wind is left', drives: 'It drives away from left to right, up the hill', ending: 'The empty sunset stays, and then it fades to black',
      ground: 'The ground stands still, and only blades of grass sway', alike: 'Everybody and everything looks like your own pictures', same: 'Your can, your vehicle and the driver are the same files in every scene',
    },
  },
};
// Of a film whose scenes the video AI has taken over there are no scenes left in which somebody's files stand. What was planned in them came along, see takenOver().
const isPlayed = (project) => isComposite(project?.options ?? {});
export const directionOf = (project) => (Object.hasOwn(DIRECTIONS, project?.direction?.id ?? '') && (isPlayed(project) || project.direction.planned) ? project.direction : null);

const STEP = 0.25; // seconds between two looks at a scene
const times = (seconds) => Array.from({ length: Math.floor(seconds / STEP) + 1 }, (_, i) => Math.min(i * STEP, seconds - 0.01));
// A vehicle in which somebody was seated has the name of both, and that is only the name of the file.
const nameIn = (project, id) => { const asset = project.kit?.[id]; return (asset?.joined && asset.name) || (asset?.from?.name ?? asset?.name ?? project.direction?.names?.[id] ?? null); };

// The scenes of a video with where they begin in the whole film, and what is played in them. Somebody who has no file yet has an empty place, and nothing can
// be said about them.
function playedIn(project) {
  let from = 0;
  return project.scenes.filter((s) => s.composite).map((scene) => {
    const plan = planNow(project, scene);
    const one = { scene, n: project.scenes.indexOf(scene) + 1, plan, from, seconds: plan.seconds };
    from += plan.seconds;
    return one;
  });
}
const thingsOf = ({ plan }, asset) => (asset ? plan.things.filter((x) => x.asset === asset) : []);
// What happens in the scenes, one after the other, with when it really does: the list says what and with whom, and the plan has worked out the seconds.
const doesIn = (scenes, ...what) => scenes.flatMap((s) => (isYou(s.plan) ? s.plan.you.does : []).filter((d) => what.includes(d.what)).map((d) => ({ ...s.scene.composite.you?.does?.find((x) => x.id === d.id), ...d, s })));
// What takes the longest in the whole film, in words: whoever wants a shorter one has to know that. A scene that stands still after its last step counts too.
const TAKES = { walk: 'your ways on foot', drives: 'the way it drives off', pour: 'the pouring', out: 'getting out of your car', take: 'picking it up' };
function longestParts(scenes) {
  const all = Object.entries(TAKES).map(([what, name]) => [name, doesIn(scenes, what).reduce((n, d) => n + d.to - d.from, 0)]);
  const ends = scenes.filter((s) => isYou(s.plan) && s.plan.you.does.length).map((s) => [`the still end of scene ${s.n}`, s.seconds - Math.max(...s.plan.you.does.map((d) => d.to))]);
  const parts = [...all, ...ends].filter(([, takes]) => takes >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return parts.length ? `The longest ${parts.length > 1 ? 'parts are' : 'part is'} ${list(parts.map(([name, takes]) => `${name} (${once(takes)} seconds)`))}.` : '';
}

// ---------- In the scenes as they were put together ----------
function planned(project, direction, rule) {
  const scenes = playedIn(project);
  const { driver = null, vehicle = null, fuel = null } = direction;
  const say = (s, at, text) => ({ text, scene: s.scene.id, n: s.n, at: at === null ? null : once(s.from + at) });
  const [who, what, can] = [driver, vehicle, fuel].map((id) => id && (nameIn(project, id) ?? 'it'));
  const answers = {};
  const answer = (id, items, how) => { answers[id] = items.length ? { state: 'found', items, by: 'plan' } : { state: 'fine', items: [], how, by: 'plan' }; };
  const open = (id, how) => { answers[id] = { state: 'open', items: [], how, by: 'plan' }; };
  if (!scenes.length) return {};
  const starts = doesIn(scenes, 'starts')[0] ?? null;
  const drives = doesIn(scenes, 'drives')[0] ?? null;
  const when = (d, key = 'from') => (d ? d.s.from + d[key] : null);

  // The driver, next to the vehicle when that is another file, and in the place otherwise until it drives off.
  if (!driver) open('still', 'The place of the driver is still empty.');
  else {
    const items = [];
    for (const s of scenes) for (const thing of thingsOf(s, driver)) {
      const { acts, sway, turn, lean } = thing;
      if (acts && ['walk', 'turns', 'watch', 'look', 'clip', 'then', 'speak', 'gesture'].some((k) => acts[k] !== undefined && acts[k] !== null && !(Array.isArray(acts[k]) && !acts[k].length))) items.push(say(s, 0, `${who} does something in scene ${s.n}. Take away what ${who} does there.`));
      if (sway) items.push(say(s, 0, `${who} sways in scene ${s.n}.`));
      const beside = driver === vehicle ? null : thingsOf(s, vehicle)[0];
      const place = (t) => { const [a, b] = [whereOf(s.plan, thing, t), beside && whereOf(s.plan, beside, t)]; return [a.side - (b?.side ?? 0), a.far - (b?.far ?? 0), (a.above ?? 0) - (b?.above ?? 0), (a.facing ?? 0) / 30]; };
      const until = !beside && drives?.s === s ? drives.from : Infinity;
      if (!beside && drives && s.from > drives.s.from) continue;
      const first = place(0);
      const moved = times(s.seconds).filter((t) => t <= until).find((t) => place(t).some((v, i) => Math.abs(v - first[i]) > 0.04));
      if (moved !== undefined) items.push(say(s, moved, beside ? `${who} moves in the ${what} at ${once(moved)} seconds of scene ${s.n}.` : `${who} moves at ${once(moved)} seconds of scene ${s.n}, before the engine has started.`));
      // Somebody flat who stands in a scene turns to the viewer who walks around them.
      if (turnsAlong(s, thing)) items.push(say(s, 0, `${who} turns along with you in scene ${s.n}.`));
    }
    answer('still', items, `Worked out four times a second in ${scenes.length === 1 ? 'the scene' : `all ${scenes.length} scenes`}: ${who} stays in the same place and does nothing.`);
  }

  // Their face, when the viewer stands beside the flat picture. Somebody who is drawn into the vehicle itself is looked at as well, once their eyes are marked.
  const drawn = driver ?? vehicle;
  if (!drawn) open('face', 'The place of the driver is still empty.');
  else if (!faceOf(project.kit?.[drawn])) open('face', project.kit?.[drawn]?.kind === 'picture' ? `The eyes in ${driver ? who : what} are not marked, so the app doesn't know where the face is.` : 'That can only be told about a flat picture.');
  else {
    const items = scenes.flatMap((s) => thingsOf(s, drawn).flatMap((thing) => {
      const all = times(s.seconds).map((t) => ({ t, much: narrowAt(s.plan, thing, t) })).filter((x) => x.much);
      return all.length < 2 ? [] : [say(s, all[0].t, narrowInWords(driver ? who : what, Math.max(...all.map((x) => x.much)), thing, project.kit[drawn]))];
    }));
    answer('face', items, `Worked out four times a second: from where you stand it never looks clearly narrower than it was drawn.`);
  }

  answer('silent', [], 'All words belong to the viewer. Nobody else has a voice in these scenes.');

  // Where one looks: at whoever is met, or at what one is about to take. The eyes may go down for a moment, to the handle of a door or to where one steps.
  if (!driver && !vehicle) open('away', 'The place of the driver is still empty.');
  else {
    const { away } = DIRECTIONS[direction.id];
    const all = scenes.flatMap((s) => looksDown(s, [driver, vehicle, fuel]).map((d) => ({ s, ...d, long: d.to - d.from }))).sort((a, b) => b.long - a.long);
    const tick = (d) => ({ out: ' Take away the tick "You look where you put your foot" there.', walk: ' Take away the tick "On a longer way you glance down at your feet" there.' })[doesAt(d.s.plan, (d.from + d.to) / 2)?.what] ?? ' Look up again sooner.';
    answer('away', all.filter((d) => d.long > away).sort((a, b) => a.s.n - b.s.n || a.from - b.from).map((d) => say(d.s, d.from, `In scene ${d.s.n} you look down for ${once(d.long)} seconds in a row, and don't see ${who ?? what} for so long.${tick(d)}`)),
      all.length ? `Worked out four times a second: when you look down, you see ${who ?? what} or what you take again after ${once(all[0].long)} seconds at the latest.` : `Worked out four times a second: ${who ?? what} or what you take is in the picture whenever you look down.`);
  }

  // The glance: out to the side once, and back again before it drives off.
  const joined = driver ? glancesOf(scenes, driver) : [];
  if (!driver) open('glance', 'The place of the driver is still empty.');
  else if (!starts && !joined.length) open('glance', 'It comes after the engine starts, and that scene is not there yet.');
  else {
    const { after, long } = DIRECTIONS[direction.id].glance;
    const items = [];
    const [l, ...more] = joined;
    const at = (x) => x.from - x.s.from;
    if (!l) items.push(say(starts.s, starts.to, `${who} never looks to the side after the engine has started.`));
    for (const m of more) items.push(say(m.s, at(m), `${who} looks to the side a second time.`));
    if (l && !starts) items.push(say(l.s, at(l), `${who} looks to the side before the engine starts.`));
    if (l && starts) {
      const waits = l.from - when(starts);
      if (waits < after[0] || waits > after[1]) items.push(say(l.s, at(l), waits < 0 ? `${who} looks to the side before the engine starts.` : `${who} looks to the side ${once(waits)} seconds after the engine has started. It should be about one second.`));
    }
    if (l && (l.to - l.from < long[0] || l.to - l.from > long[1])) items.push(say(l.s, at(l), `The glance takes ${once(l.to - l.from)} seconds. It should be one to two.`));
    if (l && !l.back) items.push(say(l.s, at(l), `${who} doesn't look forward again.`));
    if (l && drives && l.to > when(drives) + 0.05) items.push(say(l.s, at(l), `${who} is still looking to the side when it drives off.`));
    const seen = l && glanceSeen(l.s.plan, l.thing, { from: at(l), to: l.to - l.s.from });
    if (seen === 'away') items.push(say(l.s, at(l), `Nobody can see the glance, because ${who} is not in the picture at that moment. Step back, and look there before the engine starts.`));
    if (seen === 'small') items.push(say(l.s, at(l), `Nobody can see the glance, because the eyes of ${who} are too small in the picture. Go closer before the engine starts.`));
    const waited = once(l ? l.from - when(starts) : 0);
    answer('glance', items, l && `From ${once(l.from)} to ${once(l.to)} seconds, ${waited === 1 ? 'one second' : `${waited} seconds`} after the engine has started.`);
  }

  // The can: one, on the ground at first, and picked up once.
  if (!fuel) open('can', 'The place of the can is still empty.');
  else {
    const items = [];
    const [first] = scenes;
    const has = ({ scene }) => Object.values(scene.composite.you?.has ?? {}).filter(Boolean); // from the scene before
    for (const s of scenes) if (thingsOf(s, fuel).length > 1) items.push(say(s, 0, `There are ${thingsOf(s, fuel).length} of them in scene ${s.n}.`));
    if (thingsOf(first, fuel).some((x) => has(first).includes(x.id) || x.by)) items.push(say(first, 0, `The ${can} is in a hand at the very beginning.`));
    const taken = doesIn(scenes, 'take').filter((d) => thingsOf(d.s, fuel).some((x) => x.id === d.thing));
    for (const d of taken.slice(1)) items.push(say(d.s, d.from, `The ${can} is picked up a second time.`));
    const pours = doesIn(scenes, 'pour');
    if (pours.length && !taken.length && !doesIn(scenes, 'pour').some((d) => has(d.s).length)) items.push(say(pours[0].s, pours[0].from, `You fill up without having picked up the ${can}.`));
    const lifted = taken[0]?.s.plan.you.holds.find((h) => h.thing === taken[0].thing); // when the hand has it, and not when one begins to bend down
    if (items.length || taken.length) answer('can', items, `It stands on the ground until ${taken.length ? once(lifted ? taken[0].s.from + lifted.from : when(taken[0])) : ''} seconds, and is picked up once.`);
    else open('can', `So far there is one ${can}, and it is not in your hand. The scene in which you pick it up is not there yet.`);
  }

  // Whether one can tell what it is as soon as one looks at it.
  if (!fuel) open('found', 'The place of the can is still empty.');
  else {
    const first = scenes.flatMap((s) => thingsOf(s, fuel).map((x) => ({ s, ...firstLook(s, x) }))).find((f) => f.tall);
    const parts = first && `${once(first.tall * 100)} percent of the height of the picture`;
    if (!first) open('found', `You have not looked at the ${can} yet.`);
    else answer('found', first.tall < DIRECTIONS[direction.id].found ? [say(first.s, first.at, `The ${can} is very small when you look at it for the first time in scene ${first.s.n}: ${parts}. Let it stand closer to where you are then.`)] : [], `When you look at it for the first time, ${once(first.s.from + first.at)} seconds into the film, it takes ${parts}.`);
  }

  // The cap of its tank: off before anything runs out of the can, and on again after that. The app can only lay one over a flat picture, see cap.js.
  const into = (d) => d.s.scene.composite.you.does.find((x) => x.id === d.id)?.to; // in what doesIn gives, "to" is the second in which it is over
  const fills = doesIn(scenes, 'pour').filter((d) => thingsOf(d.s, vehicle).some((x) => x.id === into(d)));
  if (!fills.length) open('cap', vehicle ? `The scene in which you fill up ${what} is not there yet.` : 'The place of the vehicle is still empty.');
  else if (project.kit?.[vehicle]?.kind !== 'picture') open('cap', `${what} is a 3D file, and there the app can't open a cap. Look whether it seems right without one.`);
  else {
    const opened = fills.map((d) => [d, d.s.plan.you.caps?.find((c) => c.thing === into(d) && c.run.at >= d.from && c.run.at <= d.to)]);
    const items = opened.filter(([, c]) => !c || c.off > c.run.at || c.on < c.run.to).map(([d]) => say(d.s, d.from, `You fill up ${what} without opening its fuel cap. Choose ${what} in the scene, and give it one there under "Its fuel cap".`));
    const [d, c] = opened[0];
    answer('cap', items, c && `Your hand takes it off at ${once(d.s.from + c.off)} seconds, before anything runs out of the can, and puts it back at ${once(d.s.from + c.on)}.`);
  }

  // Where two scenes meet, everything is where it was.
  if (scenes.length < 2) open('joins', 'There is only one scene so far.');
  else answer('joins', scenes.slice(1).flatMap((s, i) => apart(scenes[i], s).map((text) => say(s, 0, text))), `${scenes.length - 1 === 1 ? 'Both scenes' : `All ${scenes.length} scenes`} meet in the same place: you stand where you stood, and so does everything else.`);

  // The same eyes in every scene, and no camera that comes closer by itself.
  const lens = scenes.map((s) => s.plan.view);
  const zooms = scenes.flatMap((s, i) => [
    ...(!isYou(s.plan) && !['still', 'breath'].includes(s.plan.camera.kind) ? [say(s, 0, `In scene ${s.n} the camera moves by itself. It should be your own eyes.`)] : []),
    ...(i && Math.abs((lens[i].fov ?? lens[i].focal ?? 1) / (lens[0].fov ?? lens[0].focal ?? 1) - 1) > 0.02 ? [say(s, 0, `Scene ${s.n} is seen through another lens than the first one.`)] : []),
  ]);
  answer('zoom', zooms, 'Everything is seen with the same eyes, and things only get larger because you walk up to them.');
  answer('words', project.options.captions ? [{ text: 'Words on the screen are switched on for this video.', scene: null, n: null, at: null }] : [], 'They are switched off for this video.');
  same(answers, project, scenes, direction, answer, open);

  const seconds = scenes.at(-1).from + scenes.at(-1).seconds;
  const [least, most, longest] = DIRECTIONS[direction.id].seconds;
  if (!drives) open('long', `The scenes so far take ${once(seconds)} seconds.`);
  else answer('long', seconds < least || seconds > longest ? [{ text: `All scenes together take ${once(seconds)} seconds.${seconds > longest ? ` ${longestParts(scenes)}`.trimEnd() : ''}`, scene: null, n: null, at: null }] : [], `All scenes together take ${once(seconds)} seconds${seconds > most ? ', a little more than planned' : ''}.`);

  // The way it drives off.
  if (!drives) { open('drives', 'That scene is not there yet.'); open('ending', 'The last scene is not there yet.'); }
  else {
    const s = drives.s;
    const thing = s.plan.things.find((x) => x.id === drives.thing);
    // Out of sight behind the top of a hill, or wherever its way ends.
    const gone = thing?.gone ?? drives.to;
    const [a, b] = [drives.from, gone].map((t) => whereOf(s.plan, thing, Math.min(t, s.seconds)));
    const items = [];
    if (vehicle && thing?.asset !== vehicle) items.push(say(s, drives.from, 'Something else drives away, and not your vehicle.'));
    if (b.side - a.side < 1) items.push(say(s, drives.from, 'It does not drive from the left to the right.'));
    const flat = s.plan.assets[thing?.asset]?.kind === 'picture';
    if (flat && s.plan.background?.road && (!thing.drive || thing.drive.stands)) items.push(say(s, drives.from, 'It is pushed to the side like a picture. Let it drive along the road.'));
    if (flat && !(s.plan.assets[thing.asset].wheels?.length > 1)) items.push(say(s, drives.from, 'Its wheels don\'t turn, because the app doesn\'t know where they are in its picture.'));
    items.push(...looksAfter(s, drives.from, Math.min(gone, s.seconds)).map((text) => say(s, drives.from, text)));
    const up = thing?.drive ? Math.max(0, ...thing.drive.line.map(([, , high = 0]) => high)) : null;
    answer('drives', items, `It drives from the left to the right${up > 0.3 ? `, ${once(up)} metres up the hill` : ''}, and the picture stands still when it goes out of sight.${up > 0.3 ? '' : ' Whether its way goes up the hill is for you to see.'}`);

    // Then the place is empty for a while, and it slowly gets dark.
    const { empty, dark } = DIRECTIONS[direction.id];
    const last = scenes.at(-1);
    const out = last.plan.fade?.out ?? 0;
    const left = seconds - out - (s.from + gone);
    const end = [];
    if (left < empty - 0.05) end.push(say(s, Math.min(gone, s.seconds), left <= 0 ? `The film ${out ? 'gets dark' : 'is over'} before it is gone.` : `After it is gone, the empty sunset stays for only ${once(left)} seconds. It should stay for three.`));
    if (!out) end.push(say(last, last.seconds, 'The film simply ends. It should slowly get dark.'));
    else if (out < dark) end.push(say(last, last.seconds - out, `It gets dark within only ${once(out)} seconds. It should be slow.`));
    answer('ending', end, `The empty sunset stays for ${once(left)} seconds, and then it gets dark within ${once(out)} seconds.`);
  }

  const { sounds, quiet } = soundsPlanned(project, scenes, say);
  answers.sounds = { ...sounds, by: 'plan' };
  // When the film gets dark too early, its engine can still be heard then. That is the same mistake, and it is told once.
  if (quiet.state === 'found' && answers.ending.state === 'found') open('quiet', 'First its end has to be long enough.'); else answers.quiet = { ...quiet, by: 'plan' };

  // The words, in the order of the scenes.
  const lines = scenes.map((s) => ({ s, text: (s.scene.narration ?? '').trim() })).filter((l) => l.text);
  const twice = lines.filter((l, i) => lines.findIndex((x) => plain(x.text) === plain(l.text)) < i);
  const hurried = lines.filter((l) => fitsIn(project, l.s.scene) === false); // the voice still speaks while the next thing happens, see composite/words.js
  if (!lines.length) for (const id of ['lines', 'silence']) open(id, 'There are no words yet.');
  else answer('lines', [...twice.map((l) => say(l.s, 0, `You say "${l.text}" a second time.`)), ...hurried.map((l) => say(l.s, 0, `Your words in scene ${l.s.n} take longer than the time they have there.`))], `${lines.length === 1 ? 'One scene has' : `${lines.length} scenes have`} words, and no line comes twice.`);
  return Object.fromEntries(Object.entries(answers).filter(([id]) => rule[id]));
}
const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// What the viewer does at a moment.
const doesAt = (plan, t) => (isYou(plan) ? plan.you.does : []).findLast((d) => d.from <= t && t <= d.to + 0.3) ?? null;
// What is seen of something in the picture: { left, right, top, bottom }, from 0 to 1, or null when it is outside of it.
function partSeen(plan, thing, t) {
  const box = coveredBy(plan, thing, t) ?? boxOf(plan, thing, t);
  if (!box) return null;
  const [left, right, top, bottom] = [box.left, box.right, box.top, box.bottom].map((v) => Math.min(1, Math.max(0, v)));
  return right > left && bottom > top ? { left, right, top, bottom } : null;
}
const EDGE = 0.004; // of the picture. Less than that is only an edge of something
// Whether the place is seen up to where the sky begins. Whoever looks down steeply sees only the ground, or their own car.
function seesFar(plan, t) {
  const e = eyesOf(plan, t);
  const yaw = ((e.yaw ?? 0) * Math.PI) / 180;
  return toPictureFrom(plan.view, e, { side: (e.x ?? 0) + 1000 * Math.sin(yaw), far: (e.z ?? 0) + 1000 * Math.cos(yaw), above: plan.view.eye + (e.y ?? 0) }, 9 / 16).y > 0;
}
// When one looks down and sees none of the files that count: [{ from, to }] in seconds of the scene.
function looksDown(s, files) {
  const mine = s.plan.things.filter((x) => files.includes(x.asset));
  const all = [];
  for (const t of times(s.seconds)) {
    if (seesFar(s.plan, t) || mine.some((x) => { const p = partSeen(s.plan, x, t); return p && (p.right - p.left) * (p.bottom - p.top) > EDGE; })) continue;
    if (all.length && t - all.at(-1).to < 0.01) all.at(-1).to = t + STEP; else all.push({ from: t, to: t + STEP });
  }
  return all;
}
// When the viewer turns to something for the first time, before they have it, and how much of the height of the picture it takes within that second: { at, tall }, or {}.
function firstLook(s, thing) {
  if (!isYou(s.plan)) return {};
  const { looks, holds } = s.plan.you;
  const turns = looks.find((l) => l.to === `thing:${thing.id}`)?.at ?? Infinity;
  const taken = Math.min(...holds.filter((h) => h.thing === thing.id).map((h) => h.from), s.seconds);
  const middle = (p) => p && Math.abs((p.left + p.right) / 2 - 0.5) < 0.3 && Math.abs((p.top + p.bottom) / 2 - 0.5) < 0.35;
  const at = times(s.seconds).find((t) => t >= turns && t < taken && middle(partSeen(s.plan, thing, t)));
  if (at === undefined) return {};
  return { at, tall: Math.max(...times(s.seconds).filter((t) => t >= at && t <= at + 1 && t < taken).map((t) => partSeen(s.plan, thing, t)).map((p) => (p ? p.bottom - p.top : 0))) };
}
// Whether a flat figure turns to the viewer who walks around it.
const turnsAlong = (s, thing) => isYou(s.plan) && isSomebody(s.plan.assets[thing.asset]) && s.plan.assets[thing.asset]?.kind === 'picture' && thing.faces === undefined && !thing.fixed && !thing.by
  && times(s.seconds).some((t, _, all) => { const [a, b] = [0, t].map((x) => { const e = eyesOf(s.plan, x); const w = whereOf(s.plan, thing, x); return Math.atan2(w.side - e.x, w.far - e.z); }); return all.length > 1 && Math.abs(a - b) > 0.35; });
// What isn't calm about the look of the viewer while something drives away, from one second to another: sentences. Their head may turn after it once, and then the
// picture stands still, until it is gone. Standing there and breathing moves it by less than half a degree.
const RESTS = 2.5; // so many seconds at least
function looksAfter(s, from, to) {
  const at = Array.from({ length: Math.floor((to - from) / 0.1) + 1 }, (_, i) => from + i * 0.1);
  let turned = 0;
  const yaws = at.map((t, i) => { const now = eyesOf(s.plan, t).yaw; if (i) turned += ((now - eyesOf(s.plan, at[i - 1]).yaw + 540) % 360) - 180; return turned; });
  const spread = (list) => (list.length ? Math.max(...list) - Math.min(...list) : 0);
  const late = spread(yaws.filter((_, i) => at[i] >= to - RESTS));
  if (late > 2) return [`Your head still turns by ${Math.round(late)} degrees right before it is gone. The picture should stand still then.`];
  // Each time that it turns, and how far. Shorter rests than half a second belong to the same one.
  const turns = [];
  yaws.forEach((y, i) => { if (!i) return; const v = (y - yaws[i - 1]) / 0.1; if (Math.abs(v) < 1.5) return; const last = turns.at(-1); if (last && at[i] - last.to < 0.5 && Math.sign(last.far) === Math.sign(v)) { last.to = at[i]; last.far += v * 0.1; } else turns.push({ to: at[i], far: v * 0.1 }); });
  const real = turns.filter((t) => Math.abs(t.far) > 3);
  return real.length > 1 ? [`Your head turns ${real.length === 2 ? 'twice' : `${real.length} times`} while it drives away. It should follow it once, and then rest.`] : [];
}
// When somebody's eyes look to the side: [{ from, to, back }]. back: whether they look forward again after it.
function asideIn(thing, seconds) {
  const keys = thing.eyes?.keys ?? [];
  const all = [];
  keys.forEach((k, i) => {
    if (k.t >= seconds) return;
    const next = keys.slice(i + 1).find((n) => n.t < seconds);
    if (Math.abs(k.x ?? 0) < 0.15) return;
    const last = all.at(-1);
    if (last && !last.back) Object.assign(last, { to: next?.t ?? seconds, back: !!next && Math.abs(next.x ?? 0) < 0.15 });
    else all.push({ from: k.t, to: next?.t ?? seconds, back: !!next && Math.abs(next.x ?? 0) < 0.15 });
  });
  return all;
}
// The same in all scenes, in seconds of the whole film: [{ from, to, back, s, thing }]. One that goes on in the next scene is one.
function glancesOf(scenes, driver) {
  const looks = scenes.flatMap((s) => thingsOf(s, driver).flatMap((thing) => asideIn(thing, s.seconds).map((l) => ({ ...l, s, thing, from: s.from + l.from, to: s.from + l.to }))));
  return looks.reduce((all, l) => { const last = all.at(-1); if (last && !last.back && Math.abs(l.from - last.to) < 0.3) Object.assign(last, { to: l.to, back: l.back }); else all.push(l); return all; }, []);
}
// Whether whoever looks at the picture can see a glance: 'away' when the eyes are outside of the picture for a third of it or longer, 'small' when they are too
// small, 'seen', or null when the eyes are not marked. In seconds of the scene. A picture is about seven centimetres wide on a phone, and there the pupils
// of an eye of this width move by less than half a millimetre. That is worked out and not tried with anybody.
const WIDE = 0.025; // of the width of the picture
export function glanceSeen(plan, thing, { from, to }) {
  const all = times(plan.seconds).filter((t) => t >= from && t <= to).map((t) => eyesSeen(plan, thing, t));
  if (!all.length || all.some((e) => !e)) return null;
  const there = all.filter((e) => e.seen === e.eyes).map((e) => e.wide).sort((a, b) => a - b);
  return there.length < all.length * 0.67 ? 'away' : there[Math.floor(there.length / 2)] < WIDE ? 'small' : 'seen';
}
// When the driver looks to the side in one scene, the way it is played: [{ from, to, back, seen }] in seconds of that scene. seen: see glanceSeen.
export function glancesIn(project, scene) {
  const direction = directionOf(project);
  if (!direction?.driver || !scene.composite) return [];
  const plan = planNow(project, scene);
  return plan.things.filter((x) => x.asset === direction.driver).flatMap((thing) => asideIn(thing, plan.seconds).map((l) => ({ ...l, seen: glanceSeen(plan, thing, l) })));
}
// What is not where it was when one scene goes over into the next: sentences.
function apart(before, now) {
  const said = [];
  const end = before.seconds - 0.001;
  const [a, b] = [eyesOf(before.plan, end), eyesOf(now.plan, 0)];
  if (isYou(before.plan) || isYou(now.plan)) {
    const [far, turn] = [Math.hypot(a.x - b.x, a.z - b.z, (a.y ?? 0) - (b.y ?? 0)), Math.max(Math.abs((((a.yaw - b.yaw) % 360) + 540) % 360 - 180), Math.abs(a.pitch - b.pitch))];
    if (far > 0.12) said.push(`Scene ${now.n} begins ${once(far)} metres away from where you stood.`);
    if (turn > 4) said.push(`Scene ${now.n} begins with a look somewhere else, ${Math.round(turn)} degrees away.`);
  }
  if (before.plan.background?.asset !== now.plan.background?.asset) said.push(`Scene ${now.n} has another place behind it.`);
  const [was, is] = [before, now].map((s) => cleanScene(s.scene.composite).light ?? {});
  if (Object.keys(is).some((k) => typeof is[k] === 'number' && Math.abs(is[k] - (was[k] ?? is[k])) > (['side', 'high'].includes(k) ? 2 : 0.05))) said.push(`The light on your pictures is another one when scene ${now.n} begins.`);
  for (const x of before.plan.things) {
    if ((whereOf(before.plan, x, end).seen ?? 1) < 0.5) continue;
    const y = now.plan.things.find((t) => t.id === x.id) ?? now.plan.things.find((t) => t.asset === x.asset);
    const name = x.name ?? 'Something';
    if (!y) { said.push(`${large(name)} is not there any more when scene ${now.n} begins.`); continue; }
    const [p, q] = [whereOf(before.plan, x, end), whereOf(now.plan, y, 0)];
    if (Math.hypot(p.side - q.side, p.far - q.far, (p.above ?? 0) - (q.above ?? 0)) > 0.15) said.push(`${large(name)} jumps by ${once(Math.hypot(p.side - q.side, p.far - q.far, (p.above ?? 0) - (q.above ?? 0)))} metres when scene ${now.n} begins.`);
    if (Math.abs(p.tall / q.tall - 1) > 0.02) said.push(`${large(name)} is suddenly ${p.tall < q.tall ? 'larger' : 'smaller'} when scene ${now.n} begins.`);
  }
  for (const y of now.plan.things) if (!before.plan.things.some((x) => x.id === y.id || x.asset === y.asset) && (whereOf(now.plan, y, 0).seen ?? 1) > 0.5) said.push(`${large(y.name ?? 'Something')} is suddenly there when scene ${now.n} begins.`);
  return said;
}
// Whether a film is one long look through your own eyes: every scene goes on exactly where the one before ended. Then no picture takes turns with another one, so
// nobody may count how long one stays.
export function inOneGo(project) {
  const scenes = playedIn(project);
  return scenes.length > 0 && scenes.every((s, i) => isYou(s.plan) && !(i && apart(scenes[i - 1], s).length));
}
// The same files from the first scene to the last. Somebody else with the same part would be another character.
function same(answers, project, scenes, { driver, vehicle, fuel }, answer, open) {
  const known = [...new Set([driver, vehicle, fuel].filter(Boolean))];
  if (!known.length) return open('same', 'The places of the driver, the vehicle and the can are still empty.');
  const missing = known.filter((id) => !project.kit?.[id]);
  const others = [];
  for (const s of scenes) for (const x of s.plan.things) {
    const asset = s.plan.assets[x.asset];
    if (known.includes(x.asset) || !asset) continue;
    const twin = known.find((id) => project.kit?.[id]?.from?.type === asset.from?.type && asset.from?.type !== 'prop');
    if (twin) others.push({ text: `In scene ${s.n} there is ${asset.from?.name ?? x.name} as well as ${nameIn(project, twin)}.`, scene: s.scene.id, n: s.n, at: once(s.from) });
  }
  const items = [...missing.map(() => ({ text: 'A file that this video needs is not there any more.', scene: null, n: null, at: null })), ...others];
  return answer('same', items, `Every scene uses the same ${known.length === 1 ? 'file' : `${known.length} files`} of yours: ${list(known.map((id) => nameIn(project, id)))}.`);
}

// The same as planned(). It takes about a tenth of a second for seven scenes, and the page asks again and again. So what came out of it last is kept for a video,
// for as long as nothing that it is made of is another one: its scenes, its files, its words with the voice that says them, and its direction.
const worked = new Map(); // id of the video: { of, answers }
function plannedNow(project, direction) {
  const of = fingerprint(direction, project.kit, project.options.captions, project.scenes.map((s) => [s.id, s.composite, s.narration, currentSpeech(project, s)?.seconds]));
  const last = worked.get(project.id);
  const answers = last?.of === of ? last.answers : planned(project, direction, DIRECTIONS[direction.id].rules);
  worked.delete(project.id);
  worked.set(project.id, { of, answers });
  if (worked.size > 8) worked.delete(worked.keys().next().value); // the one that nobody has asked about for the longest time
  return structuredClone(answers);
}

// Whether its last scene is there, so that all of them can be joined: the one in which it drives away.
export function hasItsEnd(project) {
  const direction = directionOf(project);
  if (!direction) return false;
  return ((isPlayed(project) ? plannedNow(project, direction) : direction.planned).drives?.state ?? 'open') !== 'open';
}

// ---------- In the finished film ----------
// e: the evidence of a report, see gather.js. findings: what findingsIn made of it. Gives answers for the rules that a finished film can tell better.
function seenIn(project, direction, e, findings) {
  const rules = DIRECTIONS[direction.id];
  const answers = {};
  const total = e.seen.seconds;
  const who = nameIn(project, direction.driver);
  const at = (t, text) => { const s = e.scenes.findLast((x) => x.from <= t + 0.02); return { text, at: once(t), scene: s?.id ?? null, n: s?.n ?? null }; };
  const answer = (id, items, how) => { answers[id] = items.length ? { state: 'found', items, by: 'film' } : { state: 'fine', items: [], how, by: 'film' }; };
  answer('long', total < rules.seconds[0] || total > rules.seconds[2] ? [{ text: `The film takes ${once(total)} seconds.`, scene: null, n: null, at: null }] : [], `The film takes ${once(total)} seconds${total > rules.seconds[1] ? ', a little more than planned' : ''}.`);
  for (const [id, from] of [['cuts', 'jump'], ['zoom', 'zoom']]) {
    const f = findings?.[from];
    if (f && f.state !== 'open') answer(id, f.state === 'found' ? f.items : [], id === 'cuts' ? 'The finished film was looked at picture by picture: it never jumps.' : 'Nothing in the finished film comes closer like a still picture.');
  }
  const words = (e.moments ?? []).filter((m) => m.words.some((w) => w.letters >= 3 && w.w > 0.12));
  if (e.moments) answer('words', words.length > 1 ? [at(words[0].at, 'Words can be seen on the screen.')] : [], 'No words were found in the finished film.');
  // Everybody next to the picture that they were given as. Clips of the video AI were compared one by one, right after they were filmed.
  const all = [...(e.alike ?? []).map((a) => ({ a, from: 0, n: null })), ...e.scenes.flatMap((s) => (s.sight?.alike ?? []).map((a) => ({ a, from: s.from, n: s.n })))].map((x) => ({ ...x, r: readAlike(x.a, { sure: !x.a.made, still: isOf(x.a, direction.driver) }) }));
  // A 3D file looks different from every side, so there is no picture that it could be laid next to.
  const solid = isPlayed(project) ? [direction.driver, direction.vehicle, direction.fuel].filter((id, i, ids) => project.kit?.[id]?.kind === 'model' && ids.indexOf(id) === i).map((id) => `${nameIn(project, id)} is a 3D file: the app draws it anew in every picture and can't compare it.`) : [];
  if (all.length) {
    const told = saying(all);
    const [wrong, unsure] = ['changed', 'unsure'].map((state) => told.filter(({ r }) => r.state === state));
    const text = ({ r, n }) => (n === null ? r.text : `Scene ${n}: ${r.text}`);
    answers.alike = wrong.length ? { state: 'found', items: wrong.map((x) => at(x.from + (x.r.at ?? 0), text(x))), by: 'film' } : { state: unsure.length ? 'open' : 'fine', items: [], how: [...(unsure.length ? unsure : told).map(text), ...solid].join(' '), by: 'film' };
    // His eyes in the finished film.
    const mine = all.filter(({ a }) => isOf(a, direction.driver)).map(({ a, from }) => looksIn(a)?.map((l) => ({ from: from + l.from, to: from + l.to })));
    const looks = mine.some(Boolean) ? mine.flatMap((l) => l ?? []) : null;
    const never = { text: `${who} never looks to the side in the finished film.`, scene: null, n: null, at: null };
    if (looks && isPlayed(project)) {
      // The app has drawn these eyes itself, so a look at any other time can only be a slip of what measures it, such as when it drives off over rough ground.
      const [should] = glancesOf(playedIn(project), direction.driver);
      const then = should ? all.filter(({ a }) => isOf(a, direction.driver)).map(({ a, from }) => { const l = looksThen(a, { from: should.from - from, to: should.to - from }); return l && { from: from + l.from, to: from + l.to }; }) : [];
      const there = then.find(Boolean);
      if (there) answer('glance', [], `Seen in the finished film from ${once(there.from)} to ${once(there.to)} seconds.`);
      else if (then.includes(false)) answer('glance', [at(should.from, `The glance can't be seen in the finished film.`)], null);
    } else if (looks) answer('glance', looks.length === 1 ? [] : looks.length ? looks.slice(1).map((l) => at(l.from, `${who} looks to the side again.`)) : [never], looks.length === 1 ? `Seen in the finished film from ${once(looks[0].from)} to ${once(looks[0].to)} seconds.` : null);
  }
  // Every scene in the film next to the clip that somebody said yes to.
  if (e.shown) {
    const wrong = wrongIn(e.shown, (id) => e.scenes.find((x) => x.id === id)?.from ?? 0).map((x) => at(x.at, x.text));
    const [many, left] = ['count', 'left'].map((k) => e.shown.reduce((n, s) => n + (s[k] ?? 0), 0));
    answer('shown', wrong, `${many.toLocaleString('en')} pictures of the film were laid next to your scenes, one by one. All of them are there, at their moment, and their colours differ by ${once(Math.max(...e.shown.map((s) => s.usual)))} of 255, which nobody sees.${left ? ` Only the ${left} pictures were left out in which one scene goes over softly into the next.` : ''}`);
  } else answers.shown = { state: 'open', items: [], how: e.own ? 'This film was checked before the app could tell. Check it once more.' : 'The app can only tell that for films out of your own files. Look at it from the beginning to the end.', by: 'film' };
  // How long nobody speaks. The app has laid every line there itself, so it knows when each of them begins and ends. In a film that doesn't say so, it goes by
  // the words that were heard. One line alone has no silence between two of them.
  const said = e.spoken ?? (e.words ?? []).map((w) => [w.start, w.end]);
  if (said.length) {
    const talks = said.reduce((n, [from, to]) => n + to - from, 0);
    const longest = Math.max(0, ...said.slice(1).map(([from], i) => from - said[i][1]));
    const none = said.length > 1 && longest < rules.rest;
    answer('silence', [...(talks > total * rules.talks ? [{ text: `Somebody speaks ${Math.round((talks / total) * 100)} of 100 seconds.`, scene: null, n: null, at: null }] : []), ...(none ? [{ text: 'There is no real pause between the lines.', scene: null, n: null, at: null }] : [])],
      `You speak for ${once(talks)} of ${once(total)} seconds${said.length > 1 ? `, and the longest silence between two lines takes ${once(longest)}` : ''}.`);
  }
  // The plan only knows that the words are written. Where nobody says them, the film is silent there, and only whoever has left them out wants that (leftOut).
  const mute = e.leftOut || (!e.spoken && e.speaks !== false) ? [] : e.scenes.filter((s) => plain(s.line ?? '') && !(e.spoken ?? []).some(([from, to]) => from < s.to && to > s.from));
  if (mute.length) answers.lines = { state: 'found', items: mute.map((s) => at(s.from, `Nobody says "${s.line}" in the finished film.`)), by: 'film' };
  // Every sound that was laid under the scenes, looked for in the film.
  if (e.sounds) for (const [id, a] of Object.entries(soundsHeard(e.sounds, (t, text) => (t === null ? { text, scene: null, n: null, at: null } : at(t, text)), (n) => e.scenes.find((x) => x.n === n)?.line))) answers[id] = { ...a, by: 'film' };
  // Black at the end, and slowly.
  const dark = e.seen.dark?.at(-1);
  if (e.seen.dark) answers.ending = dark && dark.to > total - 0.3 ? { state: 'fine', items: [], how: `It is black at the end, from ${once(dark.from)} seconds on.`, by: 'film' } : { state: 'found', items: [at(total - 0.1, 'The film does not end in black.')], by: 'film' };
  return answers;
}

// ---------- In the clips ----------
// Whether the soil stands still, as it was measured in the clip of every scene right after that was drawn, see ground.js. Neither the plan nor the finished film
// tells that. Null for a film that the video AI has made out of these scenes: it goes its own ways.
const inScenes = (list) => `scene${list.length > 1 ? `s ${list.slice(0, -1).join(', ')} and` : ''} ${list.at(-1)}`;
function groundNow(project) {
  let from = 0;
  const all = project.scenes.flatMap((scene, i) => {
    const clip = scene.composite ? currentClip(project, scene) : null;
    const one = { scene, n: i + 1, from, clip, row: clip?.beside?.rows?.find((r) => r.id === 'ground') ?? null };
    from += secondsOf(scene) ?? 0;
    return clip && !clip.along ? [one] : [];
  });
  if (!isPlayed(project)) return null;
  const answer = (state, how, items = []) => ({ state, items, how, by: 'clips' });
  if (!all.length) return answer('open', 'The app measures it in every scene that it draws, as soon as that is made.');
  const has = (state) => all.filter((x) => x.row?.state === state);
  const moves = has('found');
  if (moves.length) return answer('found', null, moves.map(({ scene, n, from: begins, row }) => ({ text: row.text, scene: scene.id, n, at: row.at === null ? null : once(begins + row.at) })));
  // Drawn before the ground stood still. Whoever has scenes like that is offered to have them made once more, see makeBetter() in src/autopilot/directed.js.
  const old = all.filter(({ scene, clip }) => olderIn(project, scene, clip)?.includes('ground'));
  if (old.length) return { ...answer('open', `In ${inScenes(old.map((x) => x.n))} it still moves in the wind, as the app drew it before. Have ${old.length > 1 ? 'them' : 'it'} made once more.`), old: true };
  const [still, rest] = [has('fine'), all.filter((x) => x.row?.state !== 'fine')];
  if (!still.length) return answer('open', 'The app could not measure it. Look at the grass and the soil yourself.');
  return answer('fine', `Measured in ${inScenes(still.map((x) => x.n))}, right after ${still.length > 1 ? 'they were' : 'it was'} drawn: no piece of the soil moves.${rest.length ? ` In ${inScenes(rest.map((x) => x.n))} that could not be measured.` : ''}`);
}

// What goes along with a film when the video AI takes its scenes over: what was planned in them, and what everybody is called. direction: of the film as it is now.
export function takenOver(project) {
  const direction = directionOf(project);
  if (!direction || !isPlayed(project)) return direction;
  const all = [direction.driver, direction.vehicle, direction.fuel].filter(Boolean);
  return { ...direction, names: Object.fromEntries(all.map((id) => [id, nameIn(project, id)])), planned: plannedNow(project, direction) };
}
// The app moves somebody's files exactly as planned. The video AI may do something else, so what was right in the plan is for a person to look at. The words,
// the voice and all sounds are still laid over it by the app itself.
const LAID = new Set(['silent', 'words', 'lines', 'long', 'sounds', 'quiet']);
const asPlanned = (answers) => Object.fromEntries(Object.entries(answers).map(([id, a]) => [id, a.state === 'fine' && !LAID.has(id) ? { state: 'open', items: [], how: 'It was so in the scenes that you put together. The video AI has filmed them since then, so look whether it still is.', by: 'plan' } : a]));

// Everything about the direction of a video: { id, name, rules: [{ id, name, state, items, how, by }] }, or null when it has none.
//   report   the newest report of its finished film, { evidence, findings }, when there is one that still fits
export function checkDirection(project, report = null) {
  const direction = directionOf(project);
  if (!direction) return null;
  const { name, rules } = DIRECTIONS[direction.id];
  const now = isPlayed(project) ? plannedNow(project, direction) : asPlanned(direction.planned);
  const ground = groundNow(project);
  if (ground) now.ground = ground;
  const then = report ? seenIn(project, direction, report.evidence, report.findings) : {};
  return { id: direction.id, name, rules: Object.entries(rules).map(([id, text]) => {
    // What is wrong in the scenes is wrong, also when the film was made before that.
    const [a, b] = [now[id], then[id]];
    const best = a?.state === 'found' ? a : b?.state === 'found' ? b : [b, a].find((x) => x?.state === 'fine') ?? b ?? a ?? { state: 'open', items: [], how: report ? 'The app could not tell that from the finished film. Watch it with this in mind.' : 'It can be told once the film is made.', by: 'film' };
    return { id, name: text, how: null, ...best };
  }) };
}

// Everything of a video that is still open or not right, for the page of its scenes: [{ id, name, state: 'found' | 'open', text, scene, n, at, from }]. from:
// 'direction' for its own rules, 'report' for what the report of its newest film found, 'scenes' for a scene that isn't filmed yet, or not the way it is now.
// An empty list: nothing is left.
//   report   the newest one of its finished film, { evidence, findings }, or null
export function openFindings(project, report = null) {
  const direction = checkDirection(project, report);
  const rules = (direction?.rules ?? []).filter((r) => r.state !== 'fine' && !r.old).flatMap(({ id, name, state, items, how }) => (items.length ? items : [{ text: how, scene: null, n: null, at: null }]).map((i) => ({ id, name, state, text: i.text, scene: i.scene ?? null, n: i.n ?? null, at: i.at ?? null, from: 'direction' })));
  // What the direction says itself isn't said a second time.
  const TOLD = { jump: 'cuts', zoom: 'zoom', alike: 'alike' };
  const found = Object.values(report?.findings ?? {}).filter((f) => f.state === 'found' && !(direction && TOLD[f.id])).flatMap((f) => f.items.slice(0, 5).map((i) => ({ id: f.id, name: f.name, state: 'found', text: i.text, scene: i.scene ?? null, n: i.n ?? null, at: i.at ?? null, from: 'report' })));
  const old = isComposite(project.options ?? {}) ? project.scenes.flatMap((s, i) => (!s.composite || currentClip(project, s) ? [] : [{
    id: 'old', name: 'Filmed the way it is now', state: 'open', text: project.media?.[s.id]?.clips?.length ? `Scene ${i + 1} was changed after it was filmed. Film it again, and then check it again.` : `Scene ${i + 1} is not filmed yet.`, scene: s.id, n: i + 1, at: null, from: 'scenes',
  }])) : [];
  // Two kinds of sleeves in one film: some of its scenes were drawn before the app had learned to draw them better, and others after that.
  const seen = project.scenes.map((s, i) => ({ s, n: i + 1, clip: currentClip(project, s) })).filter(({ s, clip }) => clip && showsBody(s));
  const before = seen.filter(({ s, clip }) => hasOldBody(s, clip));
  const hands = before.length < seen.length ? before.map(({ s, n }) => ({
    id: 'hands', name: 'Your hands and clothes look the same in every scene', state: 'found', text: `Scene ${n} still shows your hands, sleeves and shoes as they were before an update of the app. Other scenes show the new ones. Open it, and have it made with the new hands.`, scene: s.id, n, at: null, from: 'scenes',
  })) : [];
  // And the same for the ground: in some of them it still moves in the wind, in others it stands still. That is said here, and not with the rules (old).
  const made = project.scenes.map((s, i) => ({ s, n: i + 1, clip: currentClip(project, s) })).filter(({ s, clip }) => clip && s.composite);
  const moves = made.filter(({ s, clip }) => olderIn(project, s, clip)?.includes('ground'));
  const ground = moves.length < made.length ? moves.map(({ s, n }) => ({
    id: 'ground', name: 'The ground looks the same in every scene', state: 'found', text: `In scene ${n} the ground still moves in the wind, as the app drew it before. In other scenes it stands still. Have scene ${n} made once more.`, scene: s.id, n, at: null, from: 'scenes',
  })) : [];
  return [...rules, ...found, ...hands, ...ground, ...old].sort((a, b) => (a.state === 'found' ? 0 : 1) - (b.state === 'found' ? 0 : 1));
}
