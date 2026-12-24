// Which picture, clip and recording each shot uses. Kept in project.media, apart from the
// scenes, so saving text in the page can never lose a finished clip.
import { MOMENT_SECONDS } from '../public/stage-words.js';
import fs from 'node:fs';
import path from 'node:path';
import { projectDir } from './storage.js';
import { delivery, magicWord } from './delivery.js';
import { ENDING } from './film.js';
import { clipKey, fingerprint, isStage, pictureKey, stageKey } from './storyboard.js';

const KEEP = 4; // earlier versions kept per shot, so a worse redo can be undone

export const mediaDir = (projectId) => path.join(projectDir(projectId), 'media');

export function mediaOf(project, sceneId) {
  project.media ??= {};
  project.media[sceneId] ??= { pictures: [], clips: [] };
  return project.media[sceneId];
}

// The chosen version if it still fits the text, otherwise the newest one that does.
function fitting(versions, chosen, fits) {
  const picked = versions.find((v) => v.file === chosen);
  return picked && fits(picked) ? picked : versions.findLast(fits) || null;
}

// The picture every shot copies the star from: the user's own one for the real life look,
// otherwise the star redrawn in the chosen style.
const starKey = (project) => fingerprint('star 1', project.reference.file, project.options.look, project.options.person);
export const starNeeded = (project) => project.options.kind === 'star' && !isStage(project.options) && !currentStar(project);
export function currentStar(project) {
  const { reference, star, options } = project;
  if (options.kind !== 'star' || !reference) return null;
  if (options.look === 'real') return reference;
  return star?.key === starKey(project) ? star : null;
}
export function setStar(project, file, made) {
  if (project.star) fs.rmSync(path.join(mediaDir(project.id), project.star.file), { force: true });
  project.star = { file, key: starKey(made) };
}
const keyOfPicture = (project, scene) => pictureKey(scene, project.options, currentStar(project)?.file);

export function currentPicture(project, scene) {
  const m = mediaOf(project, scene.id);
  const key = keyOfPicture(project, scene);
  return fitting(m.pictures, m.picture, (v) => v.own || v.key === key);
}

// The words of a shot as they will be heard: their own recording, or a made voice that still fits the text.
export function speechPlan(project, scene) {
  const { kind, pitch } = project.options;
  if (kind === 'memory') return [{ text: scene.narration, pitch, speed: 1, gain: 0, pause: 0, swing: 0, lift: 0 }];
  return delivery({ text: scene.narration, stage: isStage(project.options) ? scene.stage : null },
    { at: project.scenes.indexOf(scene), count: project.scenes.length, magic: magicWord(project.scenes[0].narration), pitch });
}
export function speechKey(project, scene) {
  const { recording } = mediaOf(project, scene.id);
  return recording ? fingerprint('speech 7', recording.file, project.options.pitch) : fingerprint('speech 7', project.options.voice, speechPlan(project, scene));
}
export function currentSpeech(project, scene) {
  const { recording, speech } = mediaOf(project, scene.id);
  if (recording && project.options.pitch === 1) return recording;
  return speech?.key === speechKey(project, scene) ? speech : null;
}
export const needsSpeech = (project, scene) => !currentSpeech(project, scene)
  && !!(mediaOf(project, scene.id).recording || (project.options.voice && /[a-z0-9]/i.test(scene.narration)));
export function setSpeech(project, sceneId, speech) {
  const m = mediaOf(project, sceneId);
  if (m.speech) fs.rmSync(path.join(mediaDir(project.id), m.speech.file), { force: true });
  m.speech = speech;
}

// 3D shots last as long as their words, with a little to spare. The last one stays a moment longer.
export function stageSeconds(project, scene) {
  const spoken = currentSpeech(project, scene)?.seconds;
  const words = spoken ? spoken + 0.15 : scene.durationSec;
  return Math.max(words, MOMENT_SECONDS[scene.stage?.moment] || 0, scene === project.scenes.at(-1) ? ENDING : 0);
}
const drawnKey = (project, scene) => stageKey(scene, project.options, project.cast, stageSeconds(project, scene));

// A still shot is a picture that the app zooms. 3D shots always move. A photo of a real person is
// only ever zoomed, so nobody is shown doing something they never did.
export const isStill = (project, scene) => !isStage(project.options) && (scene.still || currentPicture(project, scene)?.person === true);

export function currentClip(project, scene) {
  if (isStage(project.options)) {
    const m = mediaOf(project, scene.id);
    const key = drawnKey(project, scene);
    return fitting(m.clips, m.clip, (v) => v.key === key);
  }
  const picture = currentPicture(project, scene);
  if (!picture) return null;
  const m = mediaOf(project, scene.id);
  const key = clipKey(scene, project.options, picture.file);
  return fitting(m.clips, m.clip, (v) => v.key === key);
}

export function addVersion(project, sceneId, kind, version) {
  const m = mediaOf(project, sceneId);
  const list = `${kind}s`;
  m[list].push(version);
  m[kind] = version.file;
  for (const old of m[list].splice(0, Math.max(0, m[list].length - KEEP))) {
    fs.rmSync(path.join(mediaDir(project.id), old.file), { force: true });
  }
}

// Go back (or forward) to another version. It counts as right for the current text.
export function chooseVersion(project, scene, kind, file) {
  const m = mediaOf(project, scene.id);
  const version = m[`${kind}s`].find((v) => v.file === file);
  if (!version) return false;
  m[kind] = file;
  if (isStage(project.options)) version.key = drawnKey(project, scene);
  else if (kind === 'picture') version.key = keyOfPicture(project, scene);
  else version.key = clipKey(scene, project.options, currentPicture(project, scene)?.file);
  return true;
}

// Forget shots that were removed from the storyboard, with their files.
export function dropUnusedMedia(project) {
  const ids = new Set(project.scenes.map((s) => s.id));
  for (const [id, m] of Object.entries(project.media || {})) {
    if (ids.has(id)) continue;
    for (const file of [...m.pictures, ...m.clips, m.recording, m.speech].map((v) => v?.file).filter(Boolean)) {
      fs.rmSync(path.join(mediaDir(project.id), file), { force: true });
    }
    delete project.media[id];
  }
}

// Changes whenever a new video would come out different from the last one.
export const filmKey = (project) => fingerprint(
  project.scenes.map((s) => [(isStill(project, s) ? currentPicture : currentClip)(project, s)?.file, isStill(project, s) && s.durationSec, s.narration, mediaOf(project, s.id).recording?.file]),
  project.options.voice, project.options.pitch, project.options.captions, project.options.effects, !project.music && project.options.tune, project.options.musicLevel, project.music?.file,
);

// What the page needs to show for each shot.
export function describeMedia(project) {
  return Object.fromEntries(project.scenes.map((scene) => {
    const m = mediaOf(project, scene.id);
    const url = (v) => v && `/files/${project.id}/media/${v.file}`;
    const stage = isStage(project.options);
    const still = isStill(project, scene);
    const picture = stage ? null : currentPicture(project, scene);
    const clip = currentClip(project, scene);
    return [scene.id, {
      picture: url(picture),
      clip: still ? null : url(clip),
      ready: !!(still ? picture : clip),
      // Shown greyed out while a changed shot waits to be made again.
      oldPicture: picture || stage ? null : url(m.pictures.at(-1)),
      pictures: stage ? [] : m.pictures.map((v) => ({ file: v.file, current: v === picture })),
      clips: stage ? [] : m.clips.filter((v) => picture && v.picture === picture.file).map((v) => ({ file: v.file, current: v === clip })),
      recording: url(m.recording),
    }];
  }));
}
