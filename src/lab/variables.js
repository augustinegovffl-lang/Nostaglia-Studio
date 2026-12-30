// What can be varied in an experiment. Each time it is exactly one thing, so that whatever is better or worse in the end comes from it.
//
//   shares   what is made once and is the same in every version: 'film' (every picture and clip, so only the voice and the cut are made
//            again), 'pictures', or null when every version needs pictures of its own
//   room     how much longer the clips are filmed than the voice needs that is there now, because another version may take longer: 1.2 is a fifth
//   part     the part of the 100 points that it should change
//   choices(project, more)   the versions: [{ label, change }], and the first one is always the video as it is
//
// change: { options, first, last, camera, guide, way, seconds, cut, sound, say }, see applyChange.
import { letTheAi, WAYS, whyNotByAi } from '../animate/index.js';
import { isScenes } from '../direct.js';
import { directionOf, isSilent } from '../modes.js';
import { motionOf } from '../production/animation.js';
import { howMany } from '../production/words.js';
import { isComposite, LIMITS, LOOKS } from '../storyboard.js';
import { NARRATOR } from '../voice.js';
import { whyNotGuide } from '../guide.js';
import { CAMERAS } from '../../public/composite/moves.js';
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
  if (v.guided && !project?.scenes.some((s) => s.guide)) return 'This only works for scenes that follow a movement. Choose one for a scene in the scene editor first.';
  if (!project) return null;
  // Only the newer way to put a video together knows a scene that is cut faster, or without its sounds.
  if (v.cutter && !directionOf(project)) return 'This video is put together in an older way, where this can\'t be changed.';
  if (['voice', 'delivery', 'hook', 'ending'].includes(id) && !speaks(project)) return 'Nobody says anything in this video.';
  if (v.choices && choicesFor(id, project, more).length < 2) return 'There is nothing to compare in this video, because it is like that already.';
  return null;
}
const ONE_PIECE = 'This film was made in one piece, along a 3D film, so the Lab can\'t change only one thing in it.';

// Makes the one change in a copy of the video. dry: only to see what would be different, so no file is touched.
export function applyChange(project, change, { dry = false } = {}) {
  const { options, first, last, camera, walks, guide, way, seconds, cut, sound, say } = change;
  if (way) letTheAi(project, way, { dry });
  if (options) Object.assign(project.options, options);
  const spoken = project.scenes.filter((s) => s.narration?.trim());
  if (first !== undefined) spoken[0].narration = first;
  if (last !== undefined) spoken.at(-1).narration = last;
  // Also in the scenes that wait for a whole video, or it would go back to the old way in the middle.
  for (const s of [...project.scenes, ...(project.later ?? [])]) {
    if (camera !== undefined && s.plan) {
      s.plan = { ...s.plan, camera, why: 'the experiment asks for it' };
      s.motion = motionOf(s.plan, { firstPerson: project.options.firstPerson, names: s.plan.who });
    } else if (camera !== undefined && s.direct) s.direct = { ...s.direct, camera: EYES[camera] };
    if (walks !== undefined && s.composite) s.composite = { ...s.composite, camera: cameraFor(s.composite, walks) };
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
  way: 'how it is animated', first: 'the first line', last: 'the last line', words: 'the words', pictures: 'what is painted', movement: 'the movement', seconds: 'how long the scenes are', cut: 'the cutting', sound: 'the sounds', say: 'how it is said', look: 'the style', voice: 'the voice', sameLook: 'how characters stay the same', scenes: 'the number of scenes',
};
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
    if (x.motion !== y.motion || x.still !== y.still || (x.plan?.camera ?? null) !== (y.plan?.camera ?? null) || ['guide', 'direct', 'composite'].some((key) => JSON.stringify(x[key]) !== JSON.stringify(y[key]))) found.add(WHAT.movement);
    if (x.end !== y.end) found.add(WHAT.way);
    if (x.durationSec !== y.durationSec) found.add(WHAT.seconds);
    if ((x.edit?.cut ?? 0) !== (y.edit?.cut ?? 0)) found.add(WHAT.cut);
    if ((x.edit?.sound ?? null) !== (y.edit?.sound ?? null)) found.add(WHAT.sound);
    if ((x.say ?? null) !== (y.say ?? null)) found.add(WHAT.say);
  });
  return [...found];
}
