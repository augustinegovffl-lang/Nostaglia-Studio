// What happens in a film that somebody has a direction for (project.direction), one scene after the other, see src/composite/meeting.js. Nothing in here knows
// who is in it: the direction says which of their files is the one they meet, what that one sits in, and what is brought to them.
//
// The next scene always goes on exactly where the last one ended, with everything that somebody has changed there. Its steps are only a beginning: on the
// page they can be changed like those of any other scene. Only numbers, no page and no server.
import { usedTo } from './dark.js';
import { RAD } from './moves.js';
import { onwardFrom, spotOf } from './onward.js';
import { cleanScene, MOST_SECONDS, planOf } from './plan.js';
import { isShort, turnsOf } from './steady.js';
import { endsOf, eyesOf, youOf } from './you.js';

// key: the step without which it isn't this scene. does: its steps, for { who, can, road }: who is met, what is brought to them, and whether the place has a road.
// A scene that needs something which isn't there gives none. Nobody dawdles in it: each of these scenes is over as soon as everything in it has happened, and
// the next one begins from there, so all of them together are one single movement.
//
// say: here the words of the viewer have their place, if there are any in this scene. As long as somebody has written none, it takes no time. upTo: what comes
// next begins when so much of them has been said, usually the first sentence, see firstPart in public/composer-you.js. when: what that moment is called when somebody
// is asked for their words. two: something else happens between two sentences there, so somebody may have two lines for it, see shareOut.
const REST = 0.1; // seconds before the first step, and after the last one
const USUAL_REST = 0.6; // what a scene has after its last step otherwise, see you.js
const SLOW = 1; // metres in a second, for somebody who can hardly believe whom they see there
const BRISK = 1.55; // metres in a second, for somebody who is on their way to help
const POURS = 2.4; // seconds that the can is held tipped, long enough to look up at who sits there
const SAY = { what: 'say', wait: false };
// The eyes are on whoever is met, from the car on and all the way. They only go down for a moment where a hand needs it: to the handle of the door, to what is
// picked up, and once to what one carries. On the way over they rest a little below the face, so that one sees the own empty hands swing.
const UP = { glance: false };
const GETS_OUT = 4.2; // seconds
const STORIES = {
  stranded: [
    { name: 'Getting out', key: 'out', does: ({ sits }) => sits && [{ what: 'out', seconds: GETS_OUT, ...UP }] },
    { name: 'Walking over', key: 'walk', when: 'On your way over', does: ({ who, near }) => who && [SAY, { what: 'walk', to: who, near, pace: SLOW, ...UP, sees: 'hands' }] },
    // First they ask, then the head turns to what stands in the grass, and with the rest of the words they are on their way to it.
    { name: 'The can', key: 'take', when: 'When you see what is missing, and what stands in the grass', two: true, does: ({ can }) => can && [{ ...SAY, upTo: 0.4 }, { what: 'look', to: can, seconds: 0.8 }, { what: 'take', thing: can, ...UP }] },
    { name: 'Filling it up', key: 'pour', when: 'While it runs into the tank', does: ({ who, can }) => who && can && [{ what: 'say', runs: true }, { what: 'pour', thing: can, to: who, pace: BRISK, seconds: POURS, glance: 0.8 }] },
    // First a step back, because right before a vehicle one sees its side and not who sits in it. Meanwhile the engine starts. There is a moment in which
    // nothing happens, and then the one glance. Everybody else keeps completely still. The empty can stays in the hand of the viewer.
    {
      name: 'The engine', key: 'starts',
      does: ({ who, back }) => who && [
        { what: 'back', to: back, thing: who, pace: 1.15 }, { what: 'starts', thing: who, seconds: 1.1, early: 0.6 },
        { what: 'looks', thing: who, at: 'you', seconds: 1.4 }, { what: 'looks', thing: who, at: 'ahead', seconds: 0.6 },
      ],
    },
    // Up the hill and over its top, then three seconds of the empty place, and two in which it gets dark.
    { name: 'It drives away', key: 'drives', does: ({ who, road }) => who && [{ what: 'drives', thing: who, ...(road ? { way: 'road', pace: 4.5 } : { way: 'right' }) }, { what: 'wait', seconds: 5.2 }], fade: { out: 2 } },
  ],
};

const doneIn = (project) => new Set(project.scenes.flatMap((s) => (s.composite?.you?.does ?? []).map((d) => d.what)));
// Who and what it is about, in the last scene of a video.
function partsOf(project) {
  const { vehicle, driver, fuel } = project.direction;
  const last = project.scenes.at(-1).composite;
  const thing = (asset) => (asset ? last.things.find((t) => t.asset === asset)?.id ?? null : null);
  const { car } = last.you ?? {};
  return { who: thing(vehicle) ?? thing(driver), can: thing(fuel), road: !!project.kit?.[last.background?.asset]?.road, sits: !!car && !car.out };
}
// The moments of a story in which the viewer can say something, in the order of the film: { key, when, two, scene }. scene: the one that is this moment, or null as long
// as it isn't there. What was left out on the way isn't in it.
const OPENING = { key: 'opening', when: 'In your car, when you see who is over there' };
export const SPOKEN = [OPENING, ...Object.values(STORIES).flat()].filter((s) => s.when).map((s) => s.key);
export function momentsToSpeak(project) {
  const story = STORIES[project?.direction?.id];
  if (!story || !project.scenes?.at(-1)?.composite) return [];
  const next = whatIsNext(project)?.at ?? story.length;
  const is = (key) => project.scenes.find((s) => s.composite?.you?.does?.some((d) => d.what === key)) ?? null;
  return [{ ...OPENING, scene: project.scenes[0] }, ...story.map(({ key, when, two, does }, i) => ({ key, when, ...(two && { two }), scene: is(key), comes: i >= next && !!does({ ...partsOf(project), near: 3 }) })).filter((m) => m.when && (m.scene || m.comes)).map(({ comes, ...m }) => m)];
}
// Whoever has all their lines in one piece: each one goes to its moment, in the order of the film. When there are more lines than moments, a moment with two parts takes two of
// them. Gives the words for the first moments, or null when it is only one line, or when there are more than fit.
export function shareOut(lines, moments) {
  let more = lines.length - moments.length;
  if (lines.length < 2 || more > moments.filter((m) => m.two).length) return null;
  const left = [...lines];
  return moments.map((m) => left.splice(0, m.two && more-- > 0 ? 2 : 1).join(' ')).filter(Boolean);
}
// The same for a text that somebody has pasted: each of its lines, without a number, a sign or quotes around it. When every line has quotes, or when there is more in it than their lines,
// such as a description of the whole film, only what stands in quotes counts.
export function linesIn(text, moments) {
  const lines = text.split('\n').map((l) => l.trim().replace(/^(\d+[.)]|[-•*])\s+/, '')).filter(Boolean);
  const quoted = [...text.matchAll(/["“]([^"“”\n]+)["”]/g)].map(([, said]) => said.trim()).filter(Boolean);
  if (lines.every((l) => /["“][^"“”]+["”]/.test(l))) return shareOut(quoted, moments);
  return shareOut(lines.map((l) => l.replace(/^["“](.*)["”]$/, '$1')), moments) ?? shareOut(quoted, moments);
}
// The scene that comes next in the story of a video, or null when all of them are there: { name, n }.
export function whatIsNext(project) {
  const story = STORIES[project?.direction?.id];
  if (!story || !project.scenes?.at(-1)?.composite) return null;
  const [done, parts] = [doneIn(project), partsOf(project)];
  // What was left out on the way stays left out. Nobody walks over to somebody who has driven away.
  const last = story.findLastIndex((s) => done.has(s.key));
  const at = story.findIndex((s, i) => i > last && s.does({ ...parts, near: 3 }));
  return at < 0 ? null : { name: story[at].name, n: project.scenes.length + 1, at };
}
// The same scene with everything in it: { title, composite }. It is as long as what happens in it. alone: without a look at the scenes after it.
export function nextOfStory(project, alone = false) {
  const next = whatIsNext(project);
  if (!next) return null;
  const { does, fade } = STORIES[project.direction.id][next.at];
  const from = onwardFrom(project, project.scenes.at(-1).composite);
  const made = (more) => cleanScene({ ...from, seconds: 60, ...(fade && { fade }), camera: { ...from.camera, kind: 'you' }, you: { ...from.you, wait: REST, stay: (fade ? 0 : REST) - USUAL_REST, does: does({ ...partsOf(project), ...more }).map((d, i) => ({ id: `s${next.n}-${i + 1}`, ...d })) } });
  const near = STORIES[project.direction.id][next.at].key === 'walk' ? stopsAt(project, made) : undefined;
  const composite = made({ near, back: awayFrom(project, from) });
  composite.you.stay += turnsFor(planOf(project, composite));
  const { seconds, says } = planOf(project, composite).you;
  composite.seconds = Math.ceil(seconds * 20) / 20;
  return { title: next.name, composite: alone ? cleanScene(composite) : leadsOn(project, cleanScene(composite)), ...(says !== undefined && { sayAt: Math.round((says + 0.1) * 100) / 100 }) };
}
// The ground is shown the way it suits a whole calm way, see steady.js. When the scenes that come next go on with the one at the end of a scene, it has to know where
// that leads: up to their first quick turn, as long as all of it is short enough. composite: the scene that comes after all of the project.
function leadsOn(project, composite) {
  const from = turnsOf(planOf(project, composite)).at(-1)?.begins;
  let to;
  for (let scenes = [...project.scenes, { composite }]; from;) {
    const then = nextOfStory({ ...project, scenes }, true);
    if (!then) break;
    const plan = planOf(project, then.composite);
    const [turn] = turnsOf(plan);
    const there = eyesOf(plan, turn?.from ?? plan.seconds);
    if (!isShort(from, there)) break;
    to = there;
    if (turn) break;
    scenes = [...scenes, then];
  }
  const { ground, ...you } = composite.you;
  return cleanScene({ ...composite, you: { ...you, ground: { from: ground?.from, to: to && spotOf(to) } } });
}
// The beginning of a film in one short scene, played exactly like its scenes, so that somebody sees how everything moves before any of them is made, see
// src/motion-test.js. It begins with the opening picture: the viewer sits there for a moment, gets out, walks over, takes what stands in the grass, and looks back at
// whoever is met. Nobody speaks. fits(seconds): how long it may be, when not every length will do.
const SITS = 1.3; // seconds
const RESTS = 0.8; // for how long that last look stays before the film ends
export function shortOf(project, { fits = (s) => Math.ceil(s * 20) / 20 } = {}) {
  const opening = { ...project, scenes: project.scenes.slice(0, 1) };
  const from = cleanScene(opening.scenes[0].composite);
  const story = STORIES[project.direction.id];
  const steps = (key, more) => (story.find((s) => s.key === key).does({ ...partsOf(opening), ...more }) || []).filter((d) => d.what !== 'say');
  const made = (does, more = {}) => cleanScene({ ...from, seconds: 60, ...more, camera: { ...from.camera, kind: 'you' }, you: { ...from.you, does: does.map((d, i) => ({ id: `s${i + 1}`, ...d })) } });
  const first = [{ what: 'wait', seconds: SITS }, ...steps('out')];
  const walks = (near) => [...first, ...steps('walk', { near })];
  const does = [...walks(stopsAt(opening, ({ near }) => made(walks(near)))), ...steps('take'), { what: 'wait', seconds: RESTS }];
  return made(does, { seconds: fits(restsAt(opening, made(does))) });
}
// For how many seconds the head still turns when everything in a scene has happened. The next scene begins with a head that is at rest, so without these seconds
// what one sees would stand still for a moment in the middle of a look, and then start again.
const CALM = 4; // degrees in a second
function turnsFor(plan) {
  const { eyes } = youOf(plan);
  const turns = (t) => { const [a, b] = [eyes(t - 0.02, false), eyes(t + 0.02, false)]; return Math.hypot((b.yaw - a.yaw) * Math.cos(a.pitch * RAD), b.pitch - a.pitch) / 0.04; };
  let more = 0;
  while (more < 1 && turns(plan.you.seconds + more) > CALM) more = Math.round((more + 0.05) * 100) / 100;
  return more;
}
// The second at which a scene can end: everything in it has happened, and the head is at rest. In a scene that ends sooner the head stops at once instead.
export function restsAt(project, composite) {
  const { seconds } = planOf(project, composite).you;
  return seconds + turnsFor(planOf(project, { ...composite, seconds: Math.min(MOST_SECONDS, seconds + 2) }));
}
// ---------- When an earlier scene was changed afterwards ----------
const apart = (a, b, keys, most) => keys.some((k) => Math.abs((a?.[k] ?? 0) - (b?.[k] ?? 0)) > most);
// Whether the viewer stands and looks so much elsewhere that somebody would see a jump, or wind and breath would be at another moment.
const jumps = (a, b) => apart(a, b, ['side', 'far'], 0.03) || apart(a, b, ['turn', 'yaw', 'pitch'], 1.5) || (a?.since !== undefined && apart(a, b, ['since'], 0.05));
// Whether scene i still begins where the one before it ends now: true, or false when somebody would see a jump there. At another place it is meant as a cut.
export function goesOn(project, i) {
  const [before, own] = [project.scenes[i - 1]?.composite, project.scenes[i]?.composite];
  if (!before || !own?.you || own.background?.asset !== before.background?.asset) return true;
  const from = onwardFrom(project, before);
  const [a, b] = [own.you, from.you ?? {}];
  if (jumps(a.start, b.start)) return false;
  if (['right', 'left'].some((hand) => a.has?.[hand] !== b.has?.[hand]) || !!a.car?.out !== !!b.car?.out) return false;
  if (from.things.some((t) => !own.things.some((x) => x.id === t.id))) return false; // it was put into the scene before, or taken out of this one
  return own.things.every((t) => {
    const was = from.things.find((x) => x.id === t.id);
    return !was || !(apart(t.keys[0], was.keys[0], ['side', 'far', 'above'], 0.03) || apart(t, was, ['slope', 'yaw', 'tip', 'lean'], 1.5) || apart(t, was, ['tall'], 0.01 * was.tall));
  });
}
// The same scene once more, from where the one before it ends now. What happens in it stays: the steps of the viewer, what somebody does there by themselves,
// where they go, and whoever has only come in here. How everybody looks, and how large they are, comes from the scene before, so that nothing changes at once.
export function goOnAgain(project, i) {
  const [before, own] = [cleanScene(project.scenes[i - 1].composite), cleanScene(project.scenes[i].composite)];
  const from = onwardFrom(project, before);
  const here = from.things.map((was) => {
    const { keys = [], way, turn, play, sway, glides, from: comes, to, acts, eyes } = own.things.find((t) => t.id === was.id) ?? {};
    const [start, first] = [was.keys[0], keys[0]];
    const moved = keys.slice(1).map((k) => ({ ...k, side: k.side + start.side - first.side, far: k.far + start.far - first.far }));
    return { ...was, keys: [start, ...moved], ...Object.fromEntries(Object.entries({ way, turn, play, sway, glides, from: comes, to, acts, eyes }).filter(([, v]) => v !== undefined)) };
  });
  const { does, wait, stay } = own.you;
  const again = cleanScene({
    ...from, seconds: own.seconds, fade: own.fade, sound: own.sound, camera: own.camera,
    things: [...here, ...own.things.filter((t) => !before.things.some((x) => x.id === t.id))], you: { ...from.you, does, wait, stay },
  });
  // A scene after it that was made without knowing it begins with the ground as it is seen from there.
  const next = project.scenes[i + 1]?.composite;
  return inTime(project, i, next && !next.you?.ground?.from ? again : leadsOn({ ...project, scenes: project.scenes.slice(0, i) }, again));
}
// Where the scene after scene i begins, when that one is there already and goes on from it, or null: its start, see you.js.
export function nextStart(project, i) {
  const [own, next] = [project.scenes[i]?.composite, project.scenes[i + 1]?.composite];
  const start = own?.you && next?.you && own.background?.asset === next.background?.asset ? next.you.start : null;
  return start?.since === undefined ? null : start;
}
// Scene i after somebody has changed it: composite, or the way it stands in the video. When it has become longer or shorter, the one after it stays as it is. So
// wind and breath go a little slower or faster in here, and are at its end where that one begins, see until in you.js. Without this the whole picture would
// jump there by some points, because the head of somebody who only stands moves a little too. For the same reason their eyes get to where that one begins, see
// lands in you.js: they would be used to the dark more or less than there, and the whole meadow would be brighter or darker at once.
export const inTime = (project, i, composite = project.scenes[i].composite) => meets(project, composite, nextStart(project, i));
// next: where the scene after it begins, see nextStart(), or only { since } when that one can still begin wherever this one ends.
export function meets(project, composite, next) {
  if (!composite?.you || !next) return composite;
  const { until, lands, ...you } = composite.you;
  const timely = cleanScene({ ...composite, you: { ...you, until: next.since } });
  if (next.yaw === undefined || next.pitch === undefined) return timely;
  const plan = planOf(project, timely);
  const { start } = endsOf(plan);
  if (jumps(start, next)) return timely; // then the page says so, see goesOn(), and they decide
  const to = { yaw: (next.turn ?? 0) + next.yaw, pitch: next.pitch, used: next.used ?? 0 };
  const isThere = !apart({ yaw: start.turn + start.yaw, pitch: start.pitch }, to, ['yaw', 'pitch'], 0.005) && !apart({ used: usedTo(plan, plan.seconds) }, to, ['used'], 0.006);
  return isThere ? timely : cleanScene({ ...timely, you: { ...timely.you, lands: to } });
}

// Where one steps back to: towards the spot from which the hill with the road was painted, or else straight back to where one came from.
const BACK = 2.4; // metres
function awayFrom(project, { you, background }) {
  const { side = 0, far = 0 } = you?.start ?? {};
  const [x, z] = project.kit?.[background?.asset]?.road?.from ?? [side, far - BACK];
  const k = Math.min(1, BACK / Math.max(1e-6, Math.hypot(x - side, z - far)));
  return { side: Math.round((side + (x - side) * k) * 100) / 100, far: Math.round((far + (z - far) * k) * 100) / 100 };
}
// So far in front of somebody one stops first, in metres: where what is brought to them stands to the right, close enough to reach it in a few steps, and not
// yet behind oneself. Without anything to bring, it is a good distance to say something.
const [USUAL, SIDE] = [3.2, 55];
function stopsAt(project, made) {
  const { can } = partsOf(project);
  let best = { near: USUAL, worse: Infinity };
  if (can) for (let near = 2.4; near <= 9; near += 0.2) {
    const plan = planOf(project, made({ near }));
    const { start } = endsOf(plan);
    const at = plan.things.find((t) => t.id === can).keys[0];
    const [right, ahead] = [at.side - start.side, at.far - start.far];
    const turned = Math.atan2(right, ahead) / RAD - start.turn;
    const worse = Math.abs(((turned + 540) % 360) - 180 - SIDE) + 25 * Math.max(0, Math.hypot(right, ahead) - 2.4) + 40 * Math.max(0, 1 - Math.hypot(right, ahead)) + (plan.you.problems.length ? 1000 : 0);
    if (worse < best.worse) best = { near: Math.round(near * 10) / 10, worse };
  }
  return best.near;
}
