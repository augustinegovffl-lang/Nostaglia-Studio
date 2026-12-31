// Everything that is known about a finished video before anybody judges it: what is measured in the file itself, what the listener heard in
// it, and what was planned. It takes less than a minute, needs no AI model but the small listener, and nothing leaves this Mac.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { nameOf } from '../../public/composite/check.js';
import { planNow } from '../approval/does.js';
import { isLeftOut } from '../autopilot/lines.js';
import { loudnessDuring, measure } from '../checks.js';
import { isFilmed } from '../composite/follow.js';
import { knownOf } from '../expected.js';
import { output, quiet } from '../film.js';
import { narratorPython } from '../local.js';
import { currentClip, currentPicture, currentSpeech, hasWords, isStill } from '../media.js';
import { directionOf } from '../modes.js';
import { inOneTake } from '../one-take.js';
import { canListen, hear } from '../own.js';
import { movesInTheEdit } from '../production/camera.js';
import { givenIn } from '../sight/given.js';
import { measure as measureWith } from '../sight/index.js';
import { continuity } from '../production/index.js';
import { modeIn } from '../record.js';
import * as store from '../storage.js';
import { isComposite, isFilm } from '../storyboard.js';
import { clipOf } from '../town-episode.js';
import { FFMPEG, run } from '../video.js';
import { directionOf as itsRules } from './direction.js';
import { heldIn } from './held.js';
import { newIn } from './stage.js';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = path.join(here, 'scripts', 'inspect_video.py');
const FACES = path.join(here, 'models', 'face_detection_yunet_2023mar.onnx');
export const canInspect = () => fs.existsSync(narratorPython());

// file: the finished video. onChild gets every helper program, so that it can be stopped. cuts: when the picture is supposed to change, or
// null when nobody knows. spoken: when somebody says something in it, as [from, to] in seconds. Without it, that is when words are heard.
export async function lookAtFile(file, { cuts = null, spoken = null, onChild = () => {}, say = () => {} } = {}) {
  say('Measuring the picture and the sound');
  const seen = await measure(file, { cuts: cuts ?? [] });
  if (!cuts) seen.jumps = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-inspect-'));
  try {
    let words = null;
    const sound = seen.sound ? path.join(dir, 'sound.wav') : null;
    if (sound) await run(FFMPEG(), [...quiet, '-i', file, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', sound]);
    if (sound && canListen()) {
      say('Listening to every word');
      words = (await hear(file, path.join(dir, 'words'), onChild)).map((w) => ({ text: w.text ?? w.word, start: w.start, end: w.end }));
    }
    const said = spoken ?? words?.map((w) => [w.start, w.end]) ?? [];
    if (seen.sound && said.length) seen.sound.words = await loudnessDuring(file, said);
    let closer = null;
    if (canInspect()) {
      say('Following the camera, the faces and the words on screen');
      const job = { file: path.resolve(file), ffmpeg: FFMPEG(), width: seen.width, height: seen.height, cuts: cuts ?? seen.cuts, faces: fs.existsSync(FACES) ? FACES : null, sound, said: words?.map((w) => [w.start, w.end]) ?? null };
      closer = JSON.parse((await output(narratorPython(), [SCRIPT], JSON.stringify(job), onChild)).trim().split('\n').pop());
    }
    return { file, seen, words, cutsKnown: cuts !== null, ...(closer ?? { shots: null, moments: null, changes: null, voice: null }) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Whether a voice says the words of a finished video, or they only stand on the screen. In a film of one's own nobody knows it before the words were heard.
const isSaid = (project, film) => project.scenes.some(hasWords) && !!(film.meeting ? project.meeting?.voice?.file
  : film.voice || film.unspoken?.length || project.options.kind === 'own' || project.scenes.some((s) => currentSpeech(project, s)));

// What was planned for a finished video of the app: when each scene begins, what is said and who is there. film: one of project.exports.
// Nothing in here has the name of something that lookAtFile measures, so that both can be put together. spoken: when somebody says something in it. A film whose sounds were written down
// when it was joined (laid) has none only when nobody does.
export function plannedFor(project, film) {
  const starts = film.starts ?? film.begins ?? null;
  const plans = continuity.output(project);
  const at = new Map((starts ?? []).map((s) => [s.id, s.at]));
  const scenes = starts ? project.scenes.filter((s) => Number.isFinite(at.get(s.id))) : [];
  return {
    project: project.id, mode: modeIn(project), title: project.title, oneTake: inOneTake(project), town: isFilm(project.options), ...(isComposite(project.options) && { own: true }),
    captions: !!project.options.captions && project.scenes.some(hasWords), speaks: isSaid(project, film), unspoken: film.unspoken ?? [], ...((film.spoken?.length || film.laid) && { spoken: film.spoken ?? [] }), ...(isLeftOut(project) && { leftOut: true }), hushed: film.hushed === true, speaker: film.voice ? { name: film.voice.name, free: film.voice.free === true } : null, warnings: film.warnings ?? [],
    // Who holds what, compared from one planned scene to the next. A story that somebody wrote themselves has no plan.
    plan: plans && !project.scenes.some((s) => s.mine) ? continuity.check(continuity.input(project), plans).map(({ text, at }) => ({ text, n: at + 1 })) : null,
    // In scenes out of somebody's own files the plan of each scene knows it. told: the direction of the film says itself when something is not where it was, and once is enough.
    ...(isComposite(project.options) && { held: { ...heldIn(scenes.filter((s) => s.composite).map((s) => ({ n: project.scenes.indexOf(s) + 1, from: at.get(s.id), plan: planNow(project, s) }))), told: !!itsRules(project) } }),
    melts: directionOf(project)?.edit?.places === 'melt',
    // The town cuts more often than its lines change, so there nobody knows every cut.
    cuts: film.take ? [] : film.starts ? scenes.slice(1).map((s) => at.get(s.id)) : null, asked: project.options.seconds ?? project.setup?.seconds ?? null,
    scenes: scenes.map((s, i) => {
      const [clip, picture] = [currentClip(project, s), currentPicture(project, s)];
      const shown = isStill(project, s) ? picture : clip ?? picture;
      return {
        id: s.id, n: project.scenes.indexOf(s) + 1, from: at.get(s.id), to: scenes[i + 1] ? at.get(scenes[i + 1].id) : film.durationSec, line: s.narration.trim(), still: isStill(project, s), plan: s.plan ?? null,
        ...(shown && shown === clip && movesInTheEdit(s.plan ?? {}, s.motion) && { edited: true }), // the app came closer itself, over a clip whose camera stood still
        file: shown?.file ?? null, seen: shown?.seen ?? null, eyes: shown?.eyes ?? null, sight: shown?.sight ?? null, ...(shown !== picture && (picture?.eyes || picture?.sight) && { began: { hints: [], ...picture.eyes, sight: picture.sight ?? null } }), spoken: currentSpeech(project, s)?.seconds ?? null, review: project.review?.[s.id] ?? null,
        // How the light changes in it because the camera looks somewhere else, see src/animate/knows.js.
        ...(clip && { turns: knownOf(project, s)?.turns }),
        // What the page measured in the 3D scene while it drew this scene, see stage.js. A clip from before that has none.
        ...(isFilm(project.options) && { measured: clipOf(project, s, false)?.measured ?? null }), ...(isComposite(project.options) && { measured: clip?.measured ?? null, has: (s.composite?.things ?? []).map(nameOf), begins: newIn(s.composite, project), fade: s.composite?.fade ?? null, filmBehind: isFilmed(project.kit?.[s.composite?.background?.asset]) }),
      };
    }),
  };
}
// Everybody and everything of somebody's own next to the pictures that they gave, in the finished film itself, see src/sight/alike.js. planned: what
// plannedFor gives. Gives null for a video that wasn't put together out of such files. What the video AI filmed is compared clip by clip, in src/eyes.js.
export async function nextToGiven(project, film, planned, { onChild = () => {} } = {}) {
  const file = fileOf(project, film);
  if (!file || !canInspect() || !isComposite(project.options)) return null;
  const drawn = planned.scenes.flatMap((s) => {
    const scene = project.scenes.find((x) => x.id === s.id);
    const composite = currentClip(project, scene)?.settings; // the way it was when the film was made
    return composite ? [{ scene: { ...scene, composite }, from: s.from, to: s.to }] : [];
  });
  const alike = givenIn(project, drawn);
  return alike && ((await measureWith([{ id: 'film', file, faces: false, alike }], { onChild })).get('film').alike ?? null);
}
// The file of an export, or null when it is gone.
export function fileOf(project, film) {
  const file = path.join(store.projectDir(project.id), 'exports', path.basename(film.file));
  return fs.existsSync(file) ? file : null;
}
