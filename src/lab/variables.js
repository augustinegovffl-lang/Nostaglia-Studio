// What can be varied in an experiment. Each time it is exactly one thing, so that whatever is better or worse in the end comes from it.
//
//   shares   what is made once and is the same in every version: 'film' (every picture and clip, so only the voice and the cut are made
//            again), 'pictures', or null when every version needs pictures of its own
//   room     how much longer the clips are filmed than the voice needs that is there now, because another version may take longer: 1.2 is a fifth
//   part     the part of the 100 points that it should change
//   choices(project, more)   the versions: [{ label, change }], and the first one is always the video as it is
//
//   eyes     it is about what somebody does and sees in a scene with their own eyes, so it can also be compared in one scene of the film that has a
//            direction, see film.js. Everything else in such a film is decided for all of its scenes at once
//
// change: { options, first, last, camera, walks, guide, way, seconds, cut, sound, say, steps, gaze, pause, glance, drive, light }, see applyChange.
import { letTheAi, WAYS, whyNotByAi } from '../animate/index.js';
import { isScenes } from '../direct.js';
import { directionOf, isSilent } from '../modes.js';
import { motionOf } from '../production/animation.js';
import { howMany } from '../production/words.js';
import { isComposite, LIMITS, LOOKS } from '../storyboard.js';
import { NARRATOR } from '../voice.js';
import { whyNotGuide } from '../guide.js';
import { CAMERAS } from '../../public/composite/moves.js';
import { PACE } from '../../public/composite/drive.js';
import { cleanScene, planOf } from '../../public/composite/plan.js';
import { meets, restsAt } from '../../public/composite/stories.js';
import { SAID } from '../../public/review-words.js';

const AS_IT_IS = { label: 'As it is', change: {} };
const round = (n, by = 10) => Math.round(n * by) / by;
// The looks that are furthest apart come first, because two that are nearly the same show nothing.
const LOOK_ORDER = ['film3d', 'clay', 'cartoon', 'anime', 'comic', 'painting', 'puppet', 'pixel', 'real', 'film', 'super8', 'camcorder', 'disposable'];
const GUIDES = { words: 'Only words', depth: 'Shown as a depth film', real: 'Shown as a rough 3D film' };
const CAMERA = { still: 'The camera stands still', 'push in': 'The camera comes closer', follow: 'The camera moves along', 'pull back': 'The camera moves back' };
// The same in the scene editor, where the camera is the eyes of somebody.
const EYES = { still: 'stand', 'push in': 'walk', follow: 'follow', 'pull back': 'back' };
// In a scene of somebody's own files the viewer walks or leans in only as far as there is room in front of whoever stands nearest.
const WALKS = ['walk', 'breath', 'push', 'turn', 'still'];
const ROOM = 1.3; // metres
function cameraFor({ things }, kind) {
  const near = Math.min(8, ...things.flatMap((t) => t.keys.map((k) => k.far)));
  const most = { walk: 1.5, push: 1 }[kind];
  return { kind, much: 1, ...(most && { go: Math.round(Math.min(most, Math.max(0.3, near - ROOM)) * 100) / 100 }) };
}

// What somebody does with their own eyes in a scene: they walk, and before that they look at what they see for a moment.
const byMyself = (project) => project.scenes.map((s) => s.composite).filter((c) => c?.camera?.kind === 'you' && c.you?.does.length);
const planFor = (project, composite) => planOf(project, cleanScene(composite));
// The ways that they walk. A step or two aside or back is taken at its own pace.
const walksOf = (project, composite) => planFor(project, composite).you.walks.filter((w) => !w.back && w.face === undefined);
const waysIn = (project) => byMyself(project).flatMap((c) => walksOf(project, c));
// On a longer way they look down once, at their own feet or at what they carry. Whether a way is that long only the plan says, so both are planned.
// long: for how many seconds, true for as long as usual, or false when the eyes stay up, see glance in public/composite/you.js.
const GOES = new Set(['walk', 'take', 'give', 'pour', 'put', 'touch']);
const A_MOMENT = 0.8; // seconds: enough to see the own feet, and nobody feels that they only see the ground
const looksDown = (long) => (you) => { for (const a of you.does) if (GOES.has(a.what)) { if (long === true) delete a.glance; else a.glance = long; } };
function looksIn(project, c, edit = () => {}) { const you = structuredClone(c.you); edit(you); return JSON.stringify(planFor(project, { ...c, you }).you.looks); }
const withGaze = (project) => byMyself(project).filter((c) => looksIn(project, c, looksDown(true)) !== looksIn(project, c, looksDown(false)));
// The steps of a certain kind that really happen, because what can't happen is left out of the plan.
const stepsIn = (project, is) => byMyself(project).flatMap((c) => { const plan = planFor(project, c); return c.you.does.filter((a) => is(a, plan) && plan.you.does.some((d) => d.id === a.id && d.what === a.what)); });
const looksAtMe = (a) => a.what === 'looks' && (a.at ?? 'you') === 'you'; // somebody whom they meet
const drivesOff = (a, { things }) => a.what === 'drives' && !!things.find((t) => t.id === a.thing)?.drive; // along the road of the place, see public/composite/drive.js
// Where that is seen for the first time: { scene: its number, until: when they have arrived there }.
function firstWay(project) {
  for (const [scene, s] of project.scenes.entries()) {
    const [way] = byMyself({ scenes: [s] }).flatMap((c) => walksOf(project, c));
    if (way) return { scene, until: way.to + 0.6 };
  }
  return null;
}
// The same for a step of a certain kind.
function firstOf(project, is) {
  for (const [scene, s] of project.scenes.entries()) {
    const [a] = stepsIn({ ...project, scenes: [s] }, is);
    if (a) return { scene, until: planFor(project, s.composite).you.does.find((d) => d.id === a.id).to + 0.6 };
  }
  return null;
}
// How long they look before they do the first thing that isn't waiting: the wait at the beginning, or the first thing in the list when that is a wait.
const firstWait = (c) => (c.you.does[0].what === 'wait' ? c.you.does[0].seconds ?? 1 : c.you.wait ?? 0.6);
// A calm walk, and on a short way a slower one, as in public/composite/you.js.
const usualPace = ({ points }) => Math.min(1.35, 0.45 + 0.5 * points.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0));
// Everything after it comes sooner or later, so the scene gets that much shorter or longer. What has a time of its own, such as a glance or the sound of a
// bird, stays with whatever happens around it.
function changeDoes(project, scene, edit, { first = false } = {}) { // first: the change is at the very beginning, so everything else is only sooner or later
  const before = planFor(project, scene.composite).you;
  const you = structuredClone(scene.composite.you);
  edit(you, before);
  const after = planFor(project, { ...scene.composite, you }).you;
  // Where the head was at rest at the end it is at rest in every version. Somebody who walks faster has less time to look up again, and would stop at once.
  const turnsOn = (composite) => { const c = cleanScene(composite); return restsAt(project, c) - planOf(project, c).you.seconds; };
  const longer = after.seconds - before.seconds + (turnsOn(scene.composite) ? 0 : turnsOn({ ...scene.composite, you }));
  const seconds = round(Math.max(1, scene.composite.seconds + longer), 100);
  const to = first ? (t) => (t ? round(Math.max(0, t + longer), 100) : 0) : timesFrom(before, after);
  // In one scene of a film the one after it may be there already. That one stays as it is, so wind, breath and light have to be as they are at its beginning.
  Object.assign(scene, { composite: meets(project, { ...atTimes(scene.composite, to), you, seconds }, project.comes), durationSec: seconds });
  // The words of the viewer begin where their step says so, as on the page of the scene. Without such a step they come sooner or later like everything else.
  if (scene.narration?.trim() || scene.sayAt !== undefined) {
    const at = after.says !== undefined ? round(after.says + 0.1, 100) : scene.sayAt === undefined ? undefined : to(scene.sayAt);
    if (at !== undefined) scene.sayAt = at;
  }
}
// From the time of something in one version to its time in the other one.
function timesFrom(before, after) {
  const marks = [[0, 0]];
  const mark = (was, is) => { if (was > marks.at(-1)[0] && is >= marks.at(-1)[1]) marks.push([was, is]); };
  before.does.forEach((d, i) => { const o = after.does[i]; if (o?.id === d.id && o.what === d.what) { mark(d.from, o.from); mark(d.to, o.to); } });
  mark(before.seconds, after.seconds);
  return (t) => {
    const next = marks.findIndex(([was]) => was >= t);
    if (next < 1) return next ? round(t + marks.at(-1)[1] - marks.at(-1)[0], 100) : t;
    const [[a, x], [b, y]] = [marks[next - 1], marks[next]];
    return round(x + ((t - a) / (b - a)) * (y - x), 100);
  };
}
function atTimes(composite, to) {
  const later = (list) => list?.map((k) => ({ ...k, t: to(k.t) }));
  const put = (o, key, value) => (o?.[key] === undefined ? {} : { [key]: value(o[key]) });
  const things = composite.things.map((x) => ({
    ...x, keys: later(x.keys), ...put(x, 'from', to), ...put(x, 'to', to), ...(x.play?.wait !== undefined && { play: { ...x.play, wait: to(x.play.wait) } }),
    ...(x.eyes?.keys && { eyes: { ...x.eyes, keys: later(x.eyes.keys) } }), ...(x.acts?.then && { acts: { ...x.acts, then: later(x.acts.then) } }),
  }));
  return { ...composite, things, ...(composite.sound?.hits && { sound: { ...composite.sound, hits: later(composite.sound.hits) } }) };
}
const walksAt = (by) => (you, plan) => {
  for (const a of you.does) {
    const way = plan.walks.find((w) => !w.back && w.face === undefined && plan.does.some((d) => d.id === a.id && d.what === 'walk' && Math.abs(d.from - w.from) < 0.02));
    if (way) a.pace = Math.min(3, Math.max(0.4, round((a.pace ?? usualPace(way)) * by, 100)));
  }
};
const looksFor = (seconds) => (you) => { if (you.does[0].what === 'wait') you.does[0].seconds = seconds; else you.wait = seconds; };
const glancesFor = (seconds) => (you) => { for (const a of you.does) if (looksAtMe(a)) a.seconds = seconds; };
const drivesAt = (by) => (you) => { for (const a of you.does) if (a.what === 'drives' && a.way === 'road') a.pace = Math.min(12, Math.max(0.4, round((a.pace ?? PACE) * by, 100))); };
const inSeconds = (n) => (n < 0.35 ? 'At once' : n === 1 ? '1 second' : `${n} seconds`);
const GLANCES = [1, 1.5, 2]; // seconds: shorter nobody would be sure that it happened, and longer it is a stare

export const VARIABLES = {
  hook: { name: 'The first line', about: 'The same story and the same pictures. Only the first sentence is another one.', part: 'hook', shares: 'film', writes: 'openings' },
  voice: { name: 'The voice', about: 'The same words, said by somebody else.', part: 'voice', shares: 'film', room: 1.2, choices: (project, { voices = [] }) => voices.map((v) => ({ label: v.name, change: { options: { voice: v.voice } } })) },
  delivery: {
    name: 'How it is said', about: 'The same voice and the same words, in another mood.', part: 'voice', shares: 'film', needs: 'acts', room: 1.25,
    choices: () => [{ ...AS_IT_IS, label: 'As it was planned' }, { label: 'More lively', change: { say: SAID.livelier } }, { label: 'Calm and warm', change: { say: SAID.calmer } }],
  },
  pace: {
    name: 'The cutting', about: 'The same pictures and the same voice, cut faster or with more air.', part: 'editing', shares: 'film', notFilm: true, cutter: true, room: 1.2,
    choices: () => [{ ...AS_IT_IS, label: 'As it was cut' }, { label: 'Faster cuts', change: { cut: -1 } }, { label: 'More air', change: { cut: 1 } }],
  },
  sound: {
    name: 'The sounds', about: 'The same pictures and the same voice, with other sounds around them.', part: 'sound', shares: 'film', notFilm: true, cutter: true,
    choices: () => [{ ...AS_IT_IS, label: 'All sounds' }, { label: 'Only real recordings', change: { sound: 'real' } }, { label: 'Only the voice', change: { sound: 'off' } }],
  },
  way: {
    name: 'How it is animated', about: 'The same scene with your own characters: your files moved, animated by the video AI, and both together. All three begin with the same picture and have the same sound, so that only the movement counts.', part: 'animation', shares: null, own: true,
    choices: () => Object.entries(WAYS).map(([way, { name }]) => (way === 'manual' ? { ...AS_IT_IS, label: name } : { label: name, change: { way } })),
  },
  camera: {
    name: 'The camera', about: 'The same scenes, and another movement of the camera.', part: 'animation', shares: 'pictures', moves: true,
    choices: (project) => {
      if (isComposite(project.options)) { const now = project.scenes[0].composite.camera.kind; return [{ ...AS_IT_IS, label: CAMERAS[now] }, ...WALKS.filter((kind) => kind !== now).map((walks) => ({ label: CAMERAS[walks], change: { walks } }))]; }
      const may = directionOf(project)?.moves ?? Object.keys(CAMERA); return [{ ...AS_IT_IS, label: 'As it was planned' }, ...['still', 'push in', 'follow', 'pull back'].filter((c) => may.includes(c)).map((c) => ({ label: CAMERA[c], change: { camera: c } }))];
    },
  },
  steps: {
    name: 'How fast you walk', about: 'The same scenes with your own eyes. You walk the same way, only slower or faster.', part: 'animation', shares: 'pictures', eyes: true, shows: firstWay,
    choices: (project) => (waysIn(project).length ? [{ ...AS_IT_IS, label: 'As it is' }, { label: 'Slower', change: { steps: 0.75 } }, { label: 'Faster', change: { steps: 1.3 } }] : []),
  },
  gaze: {
    name: 'Where you look while you walk', about: 'The same way at the same pace. Either you look down once, at your own feet or at what you carry, or you keep your eyes on where you go.', part: 'animation', shares: 'pictures', eyes: true, shows: firstWay,
    choices: (project) => {
      const [c] = withGaze(project);
      if (!c) return [];
      const up = looksIn(project, c) === looksIn(project, c, looksDown(false));
      return up
        ? [{ ...AS_IT_IS, label: 'You keep looking ahead' }, { label: 'You look down for a moment', change: { gaze: A_MOMENT } }]
        : [{ ...AS_IT_IS, label: 'You look down on the way' }, { label: 'You keep looking ahead', change: { gaze: false } }];
    },
  },
  glance: {
    name: 'How long the look at you lasts', about: 'Somebody looks at you once, out of the corner of their eyes. Only how long that lasts is different.', part: 'animation', shares: 'pictures', eyes: true, shows: (project) => firstOf(project, looksAtMe),
    choices: (project) => {
      const [a] = stepsIn(project, looksAtMe);
      if (!a) return [];
      const now = round(a.seconds ?? 1.6);
      return [{ ...AS_IT_IS, label: inSeconds(now) }, ...GLANCES.filter((n) => Math.abs(n - now) >= 0.3).sort((x, y) => Math.abs(y - now) - Math.abs(x - now)).map((glance) => ({ label: inSeconds(glance), change: { glance } }))];
    },
  },
  drive: {
    name: 'How fast it drives away', about: 'The same way along the road and the same quiet end, only slower or faster.', part: 'animation', shares: 'pictures', eyes: true, shows: (project) => firstOf(project, drivesOff),
    // It pulls away gently in any case, so much faster is only a little sooner. How soon it is gone says more than a word.
    choices: (project) => {
      const gone = (p) => { const [way] = byMyself(p).flatMap((c) => { const plan = planFor(p, c); return stepsIn({ ...p, scenes: [{ composite: c }] }, drivesOff).map((a) => plan.you.does.find((d) => d.id === a.id && d.what === 'drives')); }); return way && `gone after ${inSeconds(round(way.to - way.from))}`; };
      if (!gone(project)) return [];
      return [{ ...AS_IT_IS, label: `As it is, ${gone(project)}` }, ...[['Slower', 0.7], ['Faster', 1.6]].map(([word, drive]) => ({ label: `${word}, ${gone(applyChange(structuredClone(project), { drive }))}`, change: { drive } }))];
    },
  },
  pause: {
    name: 'How long you look first', about: 'The same scene with your own eyes. You only look for a shorter or a longer moment before you do anything.', part: 'editing', shares: 'pictures', eyes: true,
    choices: (project) => {
      const [c] = byMyself(project);
      if (!c) return [];
      const now = round(firstWait(c));
      // Not so short that a glance, or whatever else has a time of its own, would be cut off.
      const own = Math.min(...c.things.flatMap((x) => [...x.keys, ...(x.eyes?.keys ?? []), ...(x.acts?.then ?? [])]).map((k) => k.t).filter(Boolean), Infinity);
      const less = Math.min(1.5, now - 0.3, own - 0.3);
      const other = less >= 0.5 ? round(now - less) : round(now + 0.8); // when it can't be shorter, a third one lies between the two
      return [{ ...AS_IT_IS, label: inSeconds(now) }, ...[round(now + 1.5), other].map((pause) => ({ label: inSeconds(pause), change: { pause } }))];
    },
  },
  light: {
    name: 'The light on your pictures', about: 'The same scenes. Only more or less of the light of the place lies on everybody in them, and less keeps more of their own colours.', part: 'look', shares: 'pictures', put: true,
    choices: (project) => { const now = project.scenes[0]?.composite?.light.much; return now === undefined ? [] : [{ ...AS_IT_IS, label: 'As it is' }, { label: 'More of it', change: { light: Math.min(1, round(now + 0.3, 100)) } }, { label: 'Less of it', change: { light: Math.max(0, round(now - 0.3, 100)) } }]; },
  },
  guide: {
    name: 'How the movement is given', about: 'The same pictures and the same movement: only told in words, or shown to the video AI as a film.', part: 'animation', shares: 'pictures', guided: true,
    choices: (project) => { const now = project.scenes.find((s) => s.guide)?.guide; return [{ ...AS_IT_IS, label: GUIDES[now?.way] ?? 'As it is' }, ...Object.keys(GUIDES).filter((w) => now && w !== now.way && !whyNotGuide({ ...now, way: w })).map((w) => ({ label: GUIDES[w], change: { guide: w } }))]; },
  },
  length: {
    name: 'How long a scene is', about: 'The same scenes, filmed shorter or longer.', part: 'editing', shares: 'pictures', silent: true,
    choices: (project) => { const now = round(project.scenes.reduce((n, s) => n + s.durationSec, 0) / Math.max(1, project.scenes.length)); return [{ ...AS_IT_IS, label: `${now} seconds` }, ...[Math.max(2, round(now - 1.5)), Math.min(LIMITS.maxDuration, round(now + 1))].filter((n) => Math.abs(n - now) >= 0.5).map((n) => ({ label: `${n} seconds`, change: { seconds: n } }))]; },
  },
  style: {
    name: 'The style', about: 'The same story, painted and filmed in another look.', part: 'look', shares: null, notFilm: true,
    choices: (project, { looks = [] }) => [{ ...AS_IT_IS, label: LOOKS[project.options.look].label }, ...LOOK_ORDER.filter((id) => id !== project.options.look && looks.includes(id)).map((id) => ({ label: LOOKS[id].label, change: { options: { look: id } } }))],
  },
  reference: {
    name: 'How characters stay the same', about: 'Every scene copies one clean picture of the character, or only reads how they look.', part: 'character', shares: null, planned: true, notFilm: true,
    choices: () => [{ label: 'Copied from one clean picture', change: { options: { sameLook: true } } }, { label: 'Only described in words', change: { options: { sameLook: false } } }],
  },
  // These two only show in a whole story, and whole stories are not made yet.
  ending: { name: 'The ending', about: 'The same story with another last line.', part: 'story', shares: 'film', writes: 'endings', whole: true },
  structure: { name: 'How the story is built', about: 'The same idea, told in another way.', part: 'story', shares: null, whole: true, locked: true },
};

const spokenIn = (project) => project.scenes.filter((s) => s.narration?.trim());
const speaks = (project) => !isSilent(project.options) && spokenIn(project).length > 0;
// How much longer each scene is filmed than its own line needs: { id of the scene: 1.4 }. lines: the other first or last lines. Without this
// the clip would be over before the longest version has finished speaking, and its picture would stand still.
export function roomFor(id, project, lines = []) {
  const { writes, room } = VARIABLES[id];
  const spoken = spokenIn(project);
  if (!spoken.length || (!writes && !room)) return {};
  if (!writes) return Object.fromEntries(spoken.map((s) => [s.id, room]));
  const scene = writes === 'openings' ? spoken[0] : spoken.at(-1);
  return { [scene.id]: Math.max(1, round(Math.max(0, ...lines.map(howMany)) / howMany(scene.narration), 100)) };
}

// The voices in the order in which they are tried: the one that speaks now, then the others. The older narrator was chosen for the town and
// sounds like a robot anywhere else, so there he is the last one.
export const voicesInOrder = (voices, now, kind) => {
  const last = (v) => kind !== 'town' && v !== now && v.voice === NARRATOR;
  return [now, ...voices.filter((v) => v !== now)].filter(Boolean).sort((a, b) => last(a) - last(b));
};

const lacking = ({ lacks }) => (lacks?.length ? `The video AI can't work yet. Missing on this Mac: ${lacks.join(', ')}.` : null);
// What makes no sense for a video, in one sentence, or null. more: { voices, acts, gemma, looks, kind, look }. project is null for a new idea:
// then the kind of video and the style that it will get say what is known already, so that nobody finds out after the story is written.
export function whyNotVary(id, project, more = {}) {
  const v = Object.hasOwn(VARIABLES, id) ? VARIABLES[id] : null;
  if (!v) return 'That can\'t be varied.';
  // A meeting with somebody's own character that the app puts together itself. own: { why } when nobody could play in it.
  if (!project && more.own) return id !== 'way' ? 'With a new meeting of your own characters only how it is animated is compared. For everything else take one of your finished videos.' : more.own.why ?? lacking(more);
  // The newer gaming film follows a 3D film that the page draws. It has no scenes of its own that could be changed.
  if (project?.meeting) return ONE_PIECE;
  if (v.whole && (v.locked || project?.later?.length)) return 'This only shows in a whole story, and for now the Lab makes tests of a few seconds.';
  if (v.whole && !project) return 'A new video here only has the first seconds of a story, and they have no ending. Take one of your finished videos.';
  if (v.writes && more.gemma === false) return 'The free writer (Gemma) is not on this Mac, and it would have to write the other lines.';
  if (id === 'voice' && (more.voices?.length ?? 2) < 2) return 'There is only one voice that may be used. Allow the ones from ElevenLabs that your plan includes, or install another one.';
  if (v.needs === 'acts' && !more.acts) return 'Only the voices from ElevenLabs can say a line in another mood. They are not allowed for the Autopilot right now.';
  // Everywhere else the cut follows the voice, so the versions would all look the same.
  if (v.silent && (!project || speaks(project))) return 'Where somebody speaks, every picture stays as long as its line. Try the cutting instead.';
  if (v.notFilm && LOOKS[project ? project.options.look : more.look]?.stage) return 'The page draws this kind of video itself, so this can\'t be varied.';
  if (v.own) {
    if (!project) return 'This is for your own characters. Choose them as the kind of video, or take a scene that you put together from your own files.';
    const why = whyNotByAi(project) ?? lacking(more);
    if (why) return why;
  }
  if (project && isComposite(project.options) && (id === 'style' || id === 'length')) return id === 'style' ? 'Your own files are shown as they are, so there is no other style of them.' : 'How long this scene is belongs to the movement in it. Change it where you put it together.';
  if (id === 'style' && project?.scenes.some((s) => s.start === 'mine')) return 'These scenes begin with a picture that is given, so there is no other style of them.';
  if (v.moves && project?.scenes.some((s) => s.end === 'mine')) return 'These scenes end on a picture that is given, so the camera has to go there.';
  if (v.moves && project?.scenes.some((s) => s.composite?.camera?.kind === 'you')) return 'In these scenes you do something yourself, and the camera is your own eyes. So there is no other one.';
  if (v.moves && project?.scenes.some((s) => s.composite?.camera?.kind === 'film')) return 'These scenes go along with the camera of your film. So there is no other one.';
  if (v.moves && project?.scenes.some((s) => s.guide)) return 'These scenes follow a movement, and the camera belongs to it. Compare how the movement is given instead.';
  if (v.moves && !(project ? project.scenes.every((s) => s.plan || s.composite || (isScenes(project.options) && s.direct)) : more.kind !== 'town')) return 'This only works for a story that the app planned scene by scene.';
  if (v.planned && !(project ? project.scenes.every((s) => s.plan) : more.kind !== 'town')) return 'This only works for a story that the app planned scene by scene.';
  if (v.put && !(project && isComposite(project.options))) return 'This is for scenes that you put together from your own files.';
  if (v.eyes && !(project && byMyself(project).length)) return 'This only works for a scene that you see with your own eyes and in which you do something, such as walking up to somebody.';
  if (['steps', 'gaze'].includes(id) && !waysIn(project).length) return 'Nobody walks here.';
  if (id === 'gaze' && !withGaze(project).length) return 'The way is so short that you look at where you go all the time.';
  if (id === 'glance' && !stepsIn(project, looksAtMe).length) return 'Nobody looks at you for a moment here.';
  if (id === 'drive' && !stepsIn(project, drivesOff).length) return 'Nothing drives away along a road here.';
  if (v.guided && !project?.scenes.some((s) => s.guide)) return 'This only works for scenes that follow a movement. Choose one for a scene in the scene editor first.';
  if (!project) return null;
  // Only the newer way to put a video together knows a scene that is cut faster, or without its sounds.
  if (v.cutter && !directionOf(project)) return 'This video is put together in an older way, where this can\'t be changed.';
  if (['voice', 'delivery', 'hook', 'ending'].includes(id) && !speaks(project)) return 'Nobody says anything in this video.';
  if (v.choices && choicesFor(id, project, more).length < 2) return v.eyes ? 'It would look the same in every version here.' : 'There is nothing to compare in this video, because it is like that already.';
  return null;
}
const ONE_PIECE = 'This film was made in one piece, along a 3D film, so the Lab can\'t change only one thing in it.';

// Makes the one change in a copy of the video. dry: only to see what would be different, so no file is touched.
export function applyChange(project, change, { dry = false } = {}) {
  const { options, first, last, camera, walks, guide, way, seconds, cut, sound, say, steps, gaze, pause, glance, drive, light } = change;
  if (way) letTheAi(project, way, { dry });
  if (options) Object.assign(project.options, options);
  const spoken = project.scenes.filter((s) => s.narration?.trim());
  if (first !== undefined) spoken[0].narration = first;
  if (last !== undefined) spoken.at(-1).narration = last;
  const mine = project.scenes.filter((s) => byMyself({ scenes: [s] }).length);
  if (steps !== undefined) for (const s of mine) changeDoes(project, s, walksAt(steps));
  if (gaze !== undefined) for (const s of mine) if (withGaze({ ...project, scenes: [s] }).length) changeDoes(project, s, looksDown(gaze));
  if (glance !== undefined) for (const s of mine) if (stepsIn({ ...project, scenes: [s] }, looksAtMe).length) changeDoes(project, s, glancesFor(glance));
  if (drive !== undefined) for (const s of mine) if (stepsIn({ ...project, scenes: [s] }, drivesOff).length) changeDoes(project, s, drivesAt(drive));
  if (pause !== undefined && mine[0]) changeDoes(project, mine[0], looksFor(pause), { first: true });
  // Also in the scenes that wait for a whole video, or it would go back to the old way in the middle.
  for (const s of [...project.scenes, ...(project.later ?? [])]) {
    if (camera !== undefined && s.plan) {
      s.plan = { ...s.plan, camera, why: 'the experiment asks for it' };
      s.motion = motionOf(s.plan, { firstPerson: project.options.firstPerson, names: s.plan.who });
    } else if (camera !== undefined && s.direct) s.direct = { ...s.direct, camera: EYES[camera] };
    if (walks !== undefined && s.composite) s.composite = { ...s.composite, camera: cameraFor(s.composite, walks) };
    if (light !== undefined && s.composite) s.composite = { ...s.composite, light: { ...s.composite.light, much: light } };
    if (guide !== undefined && s.guide) s.guide = { ...s.guide, way: guide };
    if (seconds !== undefined) s.durationSec = seconds;
    if (say !== undefined) s.say = say;
    if (cut !== undefined) s.edit = { ...s.edit, cut };
    if (sound !== undefined) s.edit = { ...s.edit, sound };
  }
  return project;
}

// The versions that there can be of a video. One that would change nothing in it, such as a still camera where it stands still already, is
// left out.
export const choicesFor = (id, project, more = {}) => VARIABLES[id].choices(project, more).filter(({ change }, i) => i === 0 || differences(project, applyChange(structuredClone(project), change, { dry: true })).length > 0);

// Everything that is different between two versions, by name. Whoever compares them has to know that it is one thing and no more.
const WHAT = {
  way: 'how it is animated', first: 'the first line', last: 'the last line', words: 'the words', pictures: 'what is painted', movement: 'the movement', light: 'the light on the pictures', seconds: 'how long the scenes are', cut: 'the cutting', sound: 'the sounds', say: 'how it is said', look: 'the style', voice: 'the voice', sameLook: 'how characters stay the same', scenes: 'the number of scenes',
};
// With somebody's own eyes it is what comes out of their list of steps, because not everything that stands in it changes what happens.
function moves(project, composite) {
  const { light, you, ...rest } = composite ?? {};
  if (composite?.camera?.kind !== 'you') return JSON.stringify([rest, you]);
  const plan = planFor(project, composite);
  return JSON.stringify([rest, plan.you, plan.things]);
}
export function differences(a, b) {
  const found = new Set();
  if (isComposite(a.options) !== isComposite(b.options)) {
    // One is drawn and the other one filmed, so nothing in their scenes can be laid next to each other. What is said and how long it is has to be the same.
    const [words, long] = [(p) => p.scenes.map((s) => s.narration?.trim()).filter(Boolean).join(' '), (p) => p.scenes.reduce((n, s) => n + s.durationSec, 0)];
    return [WHAT.way, ...(words(a) !== words(b) ? [WHAT.words] : []), ...(Math.abs(long(a) - long(b)) > 0.1 ? [WHAT.seconds] : [])];
  }
  for (const key of new Set([...Object.keys(a.options), ...Object.keys(b.options)])) if (JSON.stringify(a.options[key] ?? null) !== JSON.stringify(b.options[key] ?? null)) found.add(WHAT[key] ?? key);
  if (a.scenes.length !== b.scenes.length) return [...found, WHAT.scenes];
  const spoken = a.scenes.map((s, i) => (s.narration?.trim() ? i : -1)).filter((i) => i >= 0);
  a.scenes.forEach((x, i) => {
    const y = b.scenes[i];
    if (x.narration !== y.narration) found.add(i === spoken[0] ? WHAT.first : i === spoken.at(-1) ? WHAT.last : WHAT.words);
    if (x.visual !== y.visual) found.add(WHAT.pictures);
    if (x.motion !== y.motion || x.still !== y.still || (x.plan?.camera ?? null) !== (y.plan?.camera ?? null) || ['guide', 'direct'].some((key) => JSON.stringify(x[key]) !== JSON.stringify(y[key])) || moves(a, x.composite) !== moves(b, y.composite)) found.add(WHAT.movement);
    if (JSON.stringify(x.composite?.light) !== JSON.stringify(y.composite?.light)) found.add(WHAT.light);
    if (x.end !== y.end) found.add(WHAT.way);
    if (x.durationSec !== y.durationSec) found.add(WHAT.seconds);
    if ((x.edit?.cut ?? 0) !== (y.edit?.cut ?? 0)) found.add(WHAT.cut);
    if ((x.edit?.sound ?? null) !== (y.edit?.sound ?? null)) found.add(WHAT.sound);
    if ((x.say ?? null) !== (y.say ?? null)) found.add(WHAT.say);
  });
  return [...found];
}
