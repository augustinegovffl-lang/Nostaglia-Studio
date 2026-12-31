// Which picture, clip and recording each shot uses right now.
import { MOMENT_SECONDS } from '../public/stage-words.js';
import fs from 'node:fs';
import path from 'node:path';
import { delivery, gently, magicWord } from './delivery.js';
import { PICTURE } from './comfy.js';
import { cropPicture, ENDING } from './film.js';
import { addVersion, fitting, keptOf, mediaDir, mediaOf, openAgain } from './shot-files.js';
import { assetsKey } from './assets.js';
import { compositeKey, olderIn } from './composite/film.js';
import { onlyForWords } from './composite/words.js';
import { clipKey, fingerprint, isComposite, isFilm, isShort, isStage, pictureKey, sanitizeOptions, stageKey } from './storyboard.js';
import { currentTake, isNarrated, needsTake } from './narration.js';
import { canPerform } from './elevenlabs.js';
import { saidKey } from './takes.js';
import { heightOf } from './voice.js';
import { isEleven, voiceNow } from './voices.js';
import { madeAnew, peopleOf, usedIn } from './library.js';
import { movesInTheEdit } from './production/camera.js';
import { isScenes } from './direct.js';
import { spoken } from '../public/scene-words.js';
import { castOf, sceneKey, showsSomebodyReal } from './scene-maker.js';
import { inTake, takeKey } from './parts.js';
import { hasCan } from './pixels.js';
import { describeEpisode, episodeKey } from './town-episode.js';

export { addVersion, mediaDir, mediaOf };

// The picture every shot copies the star from: the user's own one for the real life look,
// otherwise the star redrawn in the chosen style.
// What happens with that picture is up to them, see approval/ways.js. Without a word from them the shots of a real life video copy it as it is.
const starKey = ({ reference, options }) => fingerprint('star 1', reference.file, options.look, options.person, ...(reference.way === 'create' ? ['create', reference.words] : []));
export const starNeeded = (project) => project.options.kind === 'star' && !isStage(project.options) && !currentStar(project);
export function currentStar(project) {
  const { reference, star, options } = project;
  if (options.kind !== 'star' || !reference) return null;
  if (reference.way ? reference.way === 'preserve' : options.look === 'real') return reference;
  return star?.key === starKey(project) ? star : null;
}
// The same video as if whoever it is about had been drawn already, see asIfDrawn in assets.js.
export const asIfStarred = (project) => (starNeeded(project) ? { ...project, star: { file: 'later-star', key: starKey(project) } } : project);
// words: what the picture AI was told. No shot copies it before somebody has seen it beside their picture. The one they didn't like stays beside it so long.
export function setStar(project, file, made, words = '') {
  const { star, reference } = project;
  const keep = star && reference?.said ? star.file : null;
  for (const old of [star?.file, star?.before]) if (old && old !== keep) fs.rmSync(path.join(mediaDir(project.id), old), { force: true });
  project.star = { file, key: starKey(made), asks: true, ...(words && { words }), ...(keep && { before: keep }) };
}

// The clip that a shot carries on from, when both are part of one long take. A picture that is only zoomed has no last frame to use.
export function shotBefore(project, scene) {
  const before = scene.follows && !isStage(project.options) && project.scenes[project.scenes.indexOf(scene) - 1];
  if (!before || before.still) return null;
  if (isScenes(project.options)) return isStill(project, before) ? null : before;
  const { pictures, picture } = mediaOf(project, before.id);
  return pictures.find((v) => v.file === picture)?.person ? null : before;
}
// The first scene of the long take that a scene is part of.
export function takeHead(project, scene) {
  let head = scene;
  for (let before; (before = shotBefore(project, head)); ) head = before;
  return head;
}
export function keyOfPicture(project, scene) {
  if (project.parts && inTake(project, scene)) return takeKey(project, scene);
  return usualKey(project, scene);
}
function usualKey(project, scene) {
  const before = shotBefore(project, scene);
  // In gaming nostalgia, every scene has a picture of its own: what the film looks like when it gets there.
  if (project.options.kind === 'nostalgia') {
    const anew = madeAnew(project).map(({ name, words, way }) => ({ name, description: words, way, pictures: [] }));
    const key = pictureKey(scene, { ...project.options, people: peopleOf(project) }, null, [...usedIn(project, scene), ...anew], before && placeOf(project, takeHead(project, scene)));
    return project.masters || project.round ? fingerprint(key, project.masters, project.round) : key;
  }
  if (before) return fingerprint('last frame', currentClip(project, before)?.file);
  if (isScenes(project.options)) return sceneKey(project, scene);
  const [star, added] = [currentStar(project)?.file, assetsKey(project, scene)];
  return pictureKey(scene, project.options, added ? [star, added] : star);
}

// A picture that decides for the whole video: 'place' for the place, the light and the camera, 'hero' for the character at a spot in
// it (x and y from 0 to 1). It is copied, so it stays when the picture it came from is deleted. Returns the name of the copy.
export async function makeMaster(project, kind, { file, x = 0.5, y = 0.5 }) {
  const fail = (status, message) => Object.assign(new Error(message), { status });
  if (project.options.kind !== 'nostalgia' || !['place', 'hero'].includes(kind)) throw fail(400, 'That can\'t be chosen for this video.');
  const from = Object.values(project.media ?? {}).flatMap((m) => m.pictures).find((v) => v.file === file);
  if (!from) throw fail(404, 'That picture no longer exists.');
  if (from.person) throw fail(400, 'This picture may show somebody real. Choose one that the app made.');
  const at = (f) => path.join(mediaDir(project.id), f);
  // The place that the picture was made from, before anybody was in it, needs no clearing, if it is really clear.
  const bare = kind === 'place' && (from.bare ?? from.place);
  const clear = bare && fs.existsSync(at(bare)) && !(await hasCan(at(bare)));
  const name = `master-${kind}-${clear ? 'bare-' : ''}${Date.now()}.png`;
  const [source, target] = [clear ? bare : file, name].map(at);
  if (kind === 'place') fs.copyFileSync(source, target);
  else {
    // Small enough to leave out somebody who stands beside.
    const part = 0.45;
    const start = (v) => Math.min(1, Math.max(0, ((Number(v) || 0) - part / 2) / (1 - part)));
    await cropPicture(source, target, { ...PICTURE, zoom: 1 / part, x: start(x), y: start(y) });
  }
  return name;
}

// What the later scenes of a take depend on: the place in the first picture.
const placeOf = (project, head) => { const first = currentPicture(project, head); return first ? first.place ?? first.file : 'none'; };

export function currentPicture(project, scene) {
  const kept = keptOf(project, scene.id, 'picture');
  if (kept) return kept;
  const m = mediaOf(project, scene.id);
  const key = keyOfPicture(project, scene);
  // A take from before the parts were kept with the project stays as it is until something about it changes.
  const old = project.parts && !scene.prompt && !scene.refs && m.pictures.some((v) => v.place) && inTake(project, scene) ? usualKey(project, scene) : key;
  return fitting(m.pictures, m.picture, (v) => (v.own && !isScenes(project.options)) || v.key === key || (!!v.place && v.key === old));
}

// The words of a shot as they will be heard: their own recording, or a made voice that still fits the text.
export function speechPlan(project, scene) {
  const pitch = heightOf(voiceNow(project), project.options.pitch);
  if (!isShort(project.options)) {
    const how = gently(sayOf(scene), scene.say !== undefined);
    const [text, pace] = isScenes(project.options) ? [spoken(scene.narration), 0.92] : [scene.narration, 1];
    return [{ text, pitch: pitch * how.pitch, speed: pace * how.speed, gain: how.gain, pause: 0, swing: how.swing, lift: how.lift }];
  }
  return delivery({ text: scene.narration, stage: isStage(project.options) ? scene.stage : null, say: sayOf(scene) },
    { at: project.scenes.indexOf(scene), count: project.scenes.length, magic: magicWord(project.scenes[0].narration), pitch });
}
// How the voice should say a line, in a few words. What somebody chose in the review counts more than the plan of the writer.
export const sayOf = (scene) => scene.say ?? scene.plan?.say ?? '';
// A line as a voice from ElevenLabs gets it, see takes.js. It acts by itself, so the plan above only says where the app's own sounds go.
export const spokenLine = (project, scene) => ({ text: scene.narration.trim(), say: sayOf(scene), take: scene.edit?.take, pieces: speechPlan(project, scene).filter((p, _, all) => all.some((x) => x.sound)) });
export function speechKey(project, scene) {
  const { recording } = mediaOf(project, scene.id);
  if (recording) return fingerprint('speech 7', recording.file, project.options.pitch);
  const voice = voiceNow(project);
  return isEleven(voice) ? saidKey(voice, spokenLine(project, scene)) : fingerprint('speech 7', voice, speechPlan(project, scene));
}
// A free voice used to read all lines of a planned story alike. What it said that way stays until the line, or how it is said, is changed.
const isOlder = (project, scene, speech) => !isShort(project.options) && !isEleven(voiceNow(project)) && scene.say === undefined && !!scene.plan?.say
  && speech.key === speechKey(project, { ...scene, plan: { ...scene.plan, say: '' } });
export function currentSpeech(project, scene) {
  const { recording, speech } = mediaOf(project, scene.id);
  if (isNarrated(project.options)) return recording ?? currentTake(project, scene);
  if (recording && project.options.pitch === 1) return recording;
  return speech && (speech.key === speechKey(project, scene) || isOlder(project, scene, speech)) ? speech : null;
}
export const hasWords = (scene) => /[a-z0-9]/i.test(scene.narration);
export const needsSpeech = (project, scene) => !isNarrated(project.options) && !currentSpeech(project, scene)
  && !!(mediaOf(project, scene.id).recording || (voiceNow(project) && hasWords(scene)));
// A free voice stepped in, and the chosen one can be asked again.
export const couldSpeakBetter = (project) => isEleven(project.options.voice) && !!project.spare && canPerform();
// needed: files that the review still plays, see versions.js. In a film with a direction the one from before may be a take to choose, see composite/line-takes.js.
export function setSpeech(project, sceneId, speech, needed = new Set()) {
  const m = mediaOf(project, sceneId);
  if (m.speech && !needed.has(m.speech.file) && !m.takes?.some((t) => t.file === m.speech.file)) fs.rmSync(path.join(mediaDir(project.id), m.speech.file), { force: true });
  m.speech = speech;
}

// 3D shots last as long as their words, with a little to spare. The last one stays a moment longer.
export function stageSeconds(project, scene) {
  const spoken = currentSpeech(project, scene)?.seconds;
  const words = spoken ? spoken + 0.15 : scene.durationSec;
  return Math.max(words, MOMENT_SECONDS[scene.stage?.moment] || 0, scene === project.scenes.at(-1) ? ENDING : 0);
}
const drawnKey = (project, scene) => stageKey(scene, project.options, project.cast, stageSeconds(project, scene));
const keyOfDrawn = (project, scene) => (isComposite(project.options) ? compositeKey(project, scene) : drawnKey(project, scene));

// A still shot is a picture that the app zooms. 3D shots always move. A photo of a real person is
// only ever zoomed, so nobody is shown doing something they never did.
export const isStill = (project, scene) => !isStage(project.options) && !isComposite(project.options) && (scene.still || (isScenes(project.options) ? showsSomebodyReal(project, scene) : currentPicture(project, scene)?.person === true));

// What a clip starts on and ends on: { start, before, next }. In one long take it starts on the last frame of the clip before and
// ends on the picture of the next scene, so there is no jump. Null while the clip before is missing.
export function clipEnds(project, scene) {
  const picture = currentPicture(project, scene);
  if (!picture) return null;
  if (project.options.kind !== 'nostalgia') return { start: picture.file, ...(isScenes(project.options) && scene.end === 'mine' && mediaOf(project, scene.id).goal && { next: mediaOf(project, scene.id).goal.file }) };
  const after = project.scenes[project.scenes.indexOf(scene) + 1];
  const next = after && shotBefore(project, after) === scene ? currentPicture(project, after)?.file : undefined;
  const before = shotBefore(project, scene);
  if (!before) return { start: picture.file, next };
  const clip = currentClip(project, before);
  return clip && { start: clip.file, before: clip.file, next };
}
const keyOfClip = (project, scene) => {
  const ends = clipEnds(project, scene);
  return ends && clipKey(scene, project.options, ends.start, ends.next);
};

export function currentClip(project, scene) {
  const kept = keptOf(project, scene.id, 'clip');
  if (kept) return kept;
  if (isStage(project.options) || isComposite(project.options)) {
    const m = mediaOf(project, scene.id);
    const key = keyOfDrawn(project, scene);
    return fitting(m.clips, m.clip, (v) => v.key === key);
  }
  const key = keyOfClip(project, scene);
  if (!key) return null;
  const m = mediaOf(project, scene.id);
  return fitting(m.clips, m.clip, (v) => v.key === key);
}

// Go back (or forward) to another version. It counts as right for the current text.
export function chooseVersion(project, scene, kind, file) {
  const m = mediaOf(project, scene.id);
  const version = m[`${kind}s`].find((v) => v.file === file);
  if (!version) return false;
  openAgain(project, scene.id);
  m[kind] = file;
  // A scene of somebody's own files goes back to how everything stood in it back then.
  if (isComposite(project.options)) scene.composite = structuredClone(version.settings);
  if (isStage(project.options) || isComposite(project.options)) version.key = keyOfDrawn(project, scene);
  else if (kind === 'picture') version.key = keyOfPicture(project, scene);
  else version.key = keyOfClip(project, scene);
  return true;
}

// Go on with a memory in Cinematic Gaming Nostalgia. The pictures on screen stay, so a hero who came out well can be kept.
export function turnIntoNostalgia(project) {
  const kept = project.scenes.map((scene) => [scene, currentPicture(project, scene)?.file]);
  project.options = sanitizeOptions({ kind: 'nostalgia', captions: false, voice: '', year: null }, project.options);
  for (const [scene, file] of kept) if (file) chooseVersion(project, scene, 'picture', file);
}

// Forget shots that were removed from the storyboard, with their files. needed: the ids of scenes that a finished video still has.
export function dropUnusedMedia(project, needed = new Set()) {
  const ids = new Set([...project.scenes.map((s) => s.id), ...needed]);
  for (const [id, m] of Object.entries(project.media || {})) {
    if (ids.has(id)) continue;
    for (const file of [...m.pictures, ...m.clips, ...m.clips.flatMap((v) => [{ file: v.seen?.moments }, { file: v.raw }]), m.recording, m.speech, ...(m.takes ?? []), m.take, m.goal, m.twin, { file: m.knows?.first }, ...(m.knows?.given ?? []).filter((g) => !Object.entries(project.media).some(([other, o]) => ids.has(other) && o.knows?.given?.some((x) => x.file === g.file))), { file: m.base?.whole }, { file: m.base?.crop }].map((v) => v?.file).filter(Boolean)) {
      fs.rmSync(path.join(mediaDir(project.id), file), { force: true });
    }
    delete project.media[id];
  }
}

// Changes whenever a new video would come out different from the last one. preview: the one that is made of the painted pictures alone.
export const filmKey = (project, { preview = false } = {}) => (isFilm(project.options) ? episodeKey(project) : fingerprint(
  project.scenes.map((s) => [(preview || isStill(project, s) ? currentPicture : currentClip)(project, s)?.file, (preview || isStill(project, s)) && s.durationSec, s.narration, mediaOf(project, s.id).recording?.file, ...(isNarrated(project.options) ? [currentTake(project, s)?.file] : []),
    // How a line is said, what was wished for in the review, and how a planned scene begins and moves.
    ...(s.say || s.edit ? [s.say ?? '', s.edit ?? null] : []), ...(s.plan ? [s.plan.place, (preview || isStill(project, s) || movesInTheEdit(s.plan, s.motion)) && s.plan.camera] : []), ...(s.sayAt !== undefined ? [s.sayAt] : [])]),
  voiceNow(project), project.options.pitch, project.options.captions, project.options.effects, ...(couldSpeakBetter(project) ? ['a better voice'] : []),
  ...(isScenes(project.options) ? [project.options.even, project.options.sway, project.options.finish, project.scenes.map((s) => [s.direct.nudge, s.direct.when, s.direct.at, s.direct.elsewhere])] : []), ...(project.options.pace ? [project.options.pace] : []), !project.music && project.options.tune, project.options.musicLevel, project.music?.file, ...(needsTake(project) ? ['a better take'] : []),
));

const said = (voice, url) => voice && { url: url(voice), seconds: voice.seconds };
// What the scene editor shows on top of that: the person's own picture, who is copied, and the voice of the line.
function describeScene(project, scene, url) {
  const { base, goal } = mediaOf(project, scene.id);
  return {
    base: base ? { url: url({ file: base.whole }), frame: base.frame, face: base.face, made: base.made === true } : null,
    uses: castOf(project, scene).map((u) => ({ name: u.name, pictures: u.pictures.map((file) => url({ file })) })),
    voice: said(currentSpeech(project, scene), url),
    still: isStill(project, scene),
    goal: goal ? { url: url(goal), face: goal.face, made: goal.made === true } : null,
    followed: currentClip(project, scene)?.followed ?? null,
  };
}

// What the page needs to show for each shot.
export function describeMedia(project) {
  if (isFilm(project.options)) return describeEpisode(project);
  const composed = isComposite(project.options);
  return Object.fromEntries(project.scenes.map((scene) => {
    const m = mediaOf(project, scene.id);
    const url = (v) => v && `/files/${project.id}/media/${v.file}`;
    const stage = isStage(project.options) || composed;
    const still = isStill(project, scene);
    const picture = stage ? null : currentPicture(project, scene);
    const clip = currentClip(project, scene);
    return [scene.id, {
      picture: url(picture),
      checks: picture?.checks ?? [],
      clip: still ? null : url(clip),
      ready: !!(still ? picture : clip),
      // Shown greyed out while a changed shot waits to be made again.
      oldPicture: picture || stage ? null : url(m.pictures.at(-1)),
      made: { picture: picture?.made, clip: still ? undefined : clip?.made },
      uses: project.options.kind === 'nostalgia' ? usedIn(project, scene).map((u) => ({ name: u.name, pictures: u.pictures.map((file) => url({ file })) })) : [],
      ...(isScenes(project.options) && describeScene(project, scene, url)),
      ...(composed && { voice: said(currentSpeech(project, scene), url) }),
      ...(composed && olderIn(project, scene, clip) && { older: olderIn(project, scene, clip) }),
      ...(composed && onlyForWords(project, scene) && { longer: true }), // it was finished, and its words need more time than there was
      waits: project.options.kind !== 'nostalgia' && !!(shotBefore(project, scene) && !currentClip(project, shotBefore(project, scene))),
      pictures: stage ? [] : m.pictures.map((v) => ({ file: v.file, current: v === picture })),
      clips: composed ? m.clips.map((v) => ({ file: v.file, current: v === clip, url: url(v), createdAt: v.createdAt, ...(v.along && { filmed: true }) })) : stage ? [] : m.clips.filter((v) => picture && v.picture === picture.file).map((v) => ({ file: v.file, current: v === clip })),
      recording: url(m.recording),
      take: isNarrated(project.options) ? url(currentTake(project, scene)) : null,
    }];
  }));
}
