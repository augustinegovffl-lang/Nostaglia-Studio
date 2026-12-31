// The film that somebody has a direction for, in the AI Lab: one of its finished scenes in two or three versions, and the one that they like best goes into
// the film when they press the button for it.
//
// An experiment never touches the film. Its versions are copies that have only this one scene in them. Only what somebody does and sees themselves in a scene
// is compared like this (eyes in variables.js). Everything else is decided once for all scenes: the light in the opening picture, and in the movement test
// how all of it moves.
import fs from 'node:fs';
import path from 'node:path';
import { cleanScene } from '../../public/composite/plan.js';
import { note } from '../autopilot/db.js';
import { showsAnother, theFilm } from '../autopilot/directed.js';
import { comesAfter } from '../composite/begins.js';
import { checkVersion } from '../inspect/scene.js';
import { chooseVersion, currentClip, currentSpeech } from '../media.js';
import { stateOf } from '../review.js';
import { addVersion, mediaDir, mediaOf, openAgain } from '../shot-files.js';
import * as store from '../storage.js';
import { neededFiles } from '../versions.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const nameOf = (scene, i) => scene.title || `Scene ${i + 1}`;
const GONE = 'This scene is not in your film any more.';

// Why the versions of a scene can't be compared now, in one sentence, or null.
export function whyNotScene(project, id) {
  const scene = project?.scenes.find((s) => s.id === id);
  if (!scene) return GONE;
  const clip = currentClip(project, scene);
  if (!clip) return 'This scene is not made yet. As soon as it is, you can compare versions of it.';
  return clip.along ? 'You took the film of the video AI for this scene. The versions are drawn by the app, so more than one thing would be different.' : null;
}
// The film with nothing but this scene in it. Its direction stays away, because that is about the whole film. So do words that no voice has said yet: the scene
// was made without them, and a voice that steps in would be a second difference. comes: where the scene after it has to be met, when that one goes on from here.
export function oneScene(project, id) {
  const { direction, along, ...film } = project;
  const i = film.scenes.findIndex((s) => s.id === id);
  const scene = structuredClone(film.scenes[i]);
  if (scene.narration?.trim() && !currentSpeech(project, scene)) scene.narration = '';
  const comes = comesAfter(project, i);
  return { ...film, scenes: [scene], exports: [], ...(comes && { comes }) };
}

// For the page: { id, title, scenes: [{ scene, n, name, why }], at }, or null as long as there is no film. at: the scene to begin with, which is the one that
// waits for a yes, or else the last one that is finished.
export function filmToCompare(project = theFilm()) {
  if (!project) return null;
  const scenes = project.scenes.map((s, i) => ({ scene: s.id, n: i + 1, name: nameOf(s, i), why: whyNotScene(project, s.id) }));
  const can = scenes.filter((s) => !s.why);
  const waits = can.find((s) => stateOf(project, project.scenes[s.n - 1]).state !== 'kept');
  return { id: project.id, title: project.title, scenes, at: (waits ?? can.at(-1))?.scene ?? null };
}

// ---------- What the app can say about the versions ----------
// The 100 points are for a whole video: how it opens, its story, how often the picture changes. In one scene of a film that is one long look they would only
// mislead. So every version is looked at as if it stood in the film already, the way every scene of it is: next to their own pictures, next to the scene before
// it and the one after it, and next to the rules of the film. Gives [{ id, state: 'found' | 'fine' | 'open', text, at }], see src/inspect/scene.js.
export function checksFor({ wants }, version, { onChild } = {}) {
  const [film, made] = [store.getProject(wants.base), store.getProject(version.project)];
  const [scene, clip] = [made.scenes[0], currentClip(made, made.scenes[0])];
  if (!film?.scenes.some((s) => s.id === wants.scene) || !clip) return [];
  const { beside, ...rest } = clip;
  const scenes = film.scenes.map((s) => (s.id === wants.scene ? { ...s, composite: scene.composite, durationSec: scene.durationSec } : s));
  return checkVersion({ ...film, scenes, media: { ...film.media, [wants.scene]: { clips: [{ ...rest, in: mediaDir(made.id) }], clip: clip.file } } }, wants.scene, { onChild });
}
// A version that breaks fewer of them is the better one. When nothing sets them apart the app has no choice of its own, because how it feels only they can tell.
export function votesOfChecks(one, two) {
  const [a, b] = [one, two].map((v) => (v.checks ?? []).filter((r) => r.state === 'found'));
  if (a.length === b.length) return [];
  const [better, worse, few, all] = a.length < b.length ? [one, two, a, b] : [two, one, b, a];
  const only = all.find((r) => !few.some((f) => f.id === r.id)) ?? all[0];
  return [{ aspect: 'film', by: 'app', chose: better.id, weight: 1, why: `In version ${worse.letter} something is not right: ${only.text}` }];
}

// ---------- What somebody picks ----------
const sceneOf = (version) => store.getProject(version.project ?? '')?.scenes[0] ?? null;
const same = (a, b) => !!a && !!b && JSON.stringify(cleanScene(a.composite)) === JSON.stringify(cleanScene(b.composite));
// How an experiment with a scene of the film stands to it, for the page: { id, title, scene, n, name, has, kept, why }. has: the version that is in the film now, or
// null when none of them is. kept: whether the scene has their yes. why: when none of them fits any more, and so can't be put in, one sentence that says so.
export function inTheFilm({ wants }, versions) {
  const film = store.getProject(wants.base);
  const i = film ? film.scenes.findIndex((s) => s.id === wants.scene) : -1;
  const of = { id: film?.id ?? null, title: film?.title ?? null, scene: wants.scene };
  if (i < 0) return { ...of, n: null, name: null, has: null, kept: false, why: GONE };
  const has = versions.find((v) => same(sceneOf(v), film.scenes[i]))?.id ?? null;
  return { ...of, n: i + 1, name: nameOf(film.scenes[i], i), has, kept: stateOf(film, film.scenes[i]).state === 'kept', why: has ? null : 'You have changed this scene in your film since then, so these versions don\'t fit it any more.' };
}
// The clip of a version that they have watched. After an update the app may draw such a scene in another way, and it is still this one that they choose.
function watched(made) {
  const { clips, clip } = mediaOf(made, made.scenes[0].id);
  return currentClip(made, made.scenes[0]) ?? clips.find((c) => c.file === clip) ?? null;
}
// Puts a version into the film: from now on the scene is the way it is there, with the very clip that they have watched. Everything else in the film stays. Their
// yes was for another clip, so this one is laid next to their own pictures and waits for a new one, see showsAnother() in src/autopilot/directed.js.
export function takeIntoFilm(x, versions, id) {
  const version = versions.find((v) => v.id === id && !v.error);
  const made = version && store.getProject(version.project ?? '');
  const clip = made && watched(made);
  if (!clip) throw fail('This version is not there any more.', 404);
  const { n, has, why } = inTheFilm(x, versions);
  if (why) throw fail(why, 409);
  if (has === id) return;
  const film = store.getProject(x.wants.base);
  const [scene, [from]] = [film.scenes[n - 1], made.scenes];
  openAgain(film, scene.id);
  Object.assign(scene, { composite: structuredClone(from.composite), durationSec: from.durationSec }, from.sayAt !== undefined && { sayAt: from.sayAt });
  const [there, here] = [made, film].map(({ id: video }) => (file) => path.join(mediaDir(video), file));
  const shots = mediaOf(film, scene.id);
  if (!shots.clips.some((v) => v.file === clip.file) || !fs.existsSync(here(clip.file))) { // the one from before the experiment is there already
    const { beside, seen, ...rest } = clip; // what was measured beside it belongs to the scenes around it
    const strip = seen?.moments; // its moments side by side, for the review
    fs.mkdirSync(mediaDir(film.id), { recursive: true });
    for (const file of [clip.file, strip].filter((f) => f && fs.existsSync(there(f)))) fs.copyFileSync(there(file), here(file), fs.constants.COPYFILE_FICLONE);
    addVersion(film, scene.id, 'clip', structuredClone({ ...rest, ...(strip && fs.existsSync(here(strip)) && { seen }) }), neededFiles(film));
  }
  chooseVersion(film, scene, 'clip', clip.file);
  store.saveProject(film);
  note(`Scene ${n} of "${film.title}" is version ${version.letter} of "${x.title}" now. It waits for your yes.`, { level: 'good' });
  showsAnother(film, scene.id);
}
