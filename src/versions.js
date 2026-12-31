// Every finished video remembers what it was made of: the words, the settings, and which picture and clip each scene had. So an earlier
// one can come back whole, and no file that it needs is thrown away before the video itself is.
//
// The notes are in <video's folder>/versions/<file>.json. The page only gets what differs from the video before.
import fs from 'node:fs';
import path from 'node:path';
import { chooseVersion, currentClip, currentPicture, currentSpeech, isStill, mediaDir } from './media.js';
import { inOneTake } from './one-take.js';
import { projectDir, readJson, writeJson } from './storage.js';
import { isFilm } from './storyboard.js';
import { lineNow } from './town-episode.js';
import { nameOf, voiceNow } from './voices.js';

const fileOf = (project, name) => path.join(projectDir(project.id), 'versions', `${path.basename(name)}.json`);
export const madeOf = (project, name) => readJson(fileOf(project, name), null);
const PARTS = ['title', 'options', 'kit', 'setup', 'story', 'cast', 'episode', 'assets', 'uses', 'spare', 'script'];

// What a scene shows right now. key: in the town, what the director decided about it, because its clips are drawn in two sizes.
export function filesNow(project, scene) {
  if (isFilm(project.options)) {
    const { clip, key } = lineNow(project, scene);
    return { picture: null, clip: clip?.file ?? null, key };
  }
  return { picture: currentPicture(project, scene)?.file ?? null, clip: isStill(project, scene) ? null : currentClip(project, scene)?.file ?? null };
}
export const sameFiles = (a, b) => (a.key || b.key ? a.key === b.key : a.picture === b.picture && a.clip === b.clip);

// made: the video as it was when its scenes began to be joined. Whatever somebody has changed since then isn't in this one.
export function keepVersion(project, name, made = project) {
  const parts = Object.fromEntries(PARTS.filter((k) => made[k] !== undefined).map((k) => [k, made[k]]));
  const kept = (scene) => made.review?.[scene.id]?.state === 'kept';
  const said = (scene) => made.direction && { speech: currentSpeech(made, scene)?.file ?? null };
  const { exports: _, ...plan } = made;
  writeJson(fileOf(project, name), { ...parts, scenes: made.scenes.map((scene) => ({ scene, ...filesNow(made, scene), ...(kept(scene) && { kept: true }), ...said(scene) })), ...(made.direction && { plan }) });
}
// The video as it was when this film of it was joined. In a film with a direction the app looks whether it is the way somebody wanted it, see src/inspect, and that goes by what they wanted
// back then: another take of a line, or a scene that they have changed since then, is for the next one. Only what was measured in its clips since then counts as well. A film that was joined
// before the app kept all of this is looked at by what the video is now.
export function asItWas(project, name) {
  const plan = project.direction && madeOf(project, name)?.plan;
  if (!plan) return project;
  const newest = (id, clip) => project.media?.[id]?.clips?.find((c) => c.file === clip.file) ?? clip;
  const media = Object.fromEntries(Object.entries(plan.media ?? {}).map(([id, m]) => [id, { ...m, clips: (m.clips ?? []).map((c) => newest(id, c)) }]));
  return { ...plan, media, exports: project.exports };
}
export function forgetVersion(project, name) {
  fs.rmSync(fileOf(project, name), { force: true });
}
const allMade = (project) => (project.exports ?? []).flatMap((x) => madeOf(project, x.file)?.scenes ?? []);

// The names of all pictures, clips and spoken lines that a finished video, the review or somebody's yes still needs. The town draws its clips again
// from the same words, so there only the review keeps some.
export function neededFiles(project) {
  const said = Object.values(project.review ?? {}).flatMap((r) => [r.picture, r.clip, r.before?.picture, r.before?.clip, r.before?.speech?.file]);
  const made = isFilm(project.options) ? [] : allMade(project).flatMap((s) => [s.picture, s.clip, s.speech]);
  return new Set([...said, ...made].filter(Boolean));
}
// The same for whole scenes, also those that are no longer in the story.
export const neededScenes = (project) => new Set(isFilm(project.options) ? [] : allMade(project).map((s) => s.scene.id));

// Why an earlier video can only be watched, or null when all of it is still there.
export function whyGone(project, name) {
  if (inOneTake(project)) return 'A film in one take keeps its versions with its parts.';
  const old = madeOf(project, name);
  if (!old) return 'It is from before the app remembered how a video was made.';
  if (isFilm(old.options)) return null;
  const has = (id, kind, file) => !file || (project.media?.[id]?.[`${kind}s`]?.some((v) => v.file === file) && fs.existsSync(path.join(mediaDir(project.id), file)));
  return old.scenes.every((s) => has(s.scene.id, 'picture', s.picture) && has(s.scene.id, 'clip', s.clip)) ? null : 'Some of its scenes were deleted since then.';
}
// The words, settings, pictures and clips of an earlier video become the ones of now. What was there is still in its own finished video.
export function bringBack(project, name) {
  const video = (project.exports ?? []).find((x) => x.file === name);
  const gone = video ? whyGone(project, name) : 'That video no longer exists.';
  if (gone) throw Object.assign(new Error(`This one can only be watched. ${gone}`), { status: 409 });
  const old = madeOf(project, name);
  for (const k of PARTS) if (old[k] === undefined) delete project[k]; else project[k] = old[k];
  // A clean picture of somebody that was drawn again since then is gone. Nothing needs it until a scene is made again.
  const lost = (file) => !!file && !fs.existsSync(path.join(mediaDir(project.id), file));
  project.assets = (project.assets ?? []).map((a) => {
    const now = structuredClone(a);
    if (lost(now.made?.file)) delete now.made;
    if (now.earlier) now.earlier = now.earlier.filter((e) => !lost(e.file) && !lost(e.made?.file));
    return now;
  });
  project.scenes = old.scenes.map((s) => s.scene);
  delete project.review;
  if (!isFilm(project.options)) {
    for (const { scene, picture, clip } of old.scenes) {
      const now = project.scenes.find((s) => s.id === scene.id);
      if (picture) chooseVersion(project, now, 'picture', picture);
      if (clip) chooseVersion(project, now, 'clip', clip);
    }
  }
  // What somebody kept back then is kept again.
  const kept = old.scenes.filter((s) => s.kept).map(({ scene, picture, clip, key }) => [scene.id, { state: 'kept', picture, clip, ...(key && { key }), at: new Date().toISOString() }]);
  if (kept.length) project.review = Object.fromEntries(kept);
  project.exports = [video, ...project.exports.filter((x) => x !== video)]; // the first one is the one on the page
  return project;
}

// What is different from the video before, in a few words.
export function whatChanged(project, name) {
  const all = (project.exports ?? []).filter((x) => x.film).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const at = all.findIndex((x) => x.file === name);
  const [now, before] = [madeOf(project, name), all[at + 1] && madeOf(project, all[at + 1].file)];
  if (!now || !before) return [];
  const old = new Map(before.scenes.map((s) => [s.scene.id, s]));
  const numbers = (is) => now.scenes.map((s, i) => (old.has(s.scene.id) && is(s, old.get(s.scene.id)) ? i + 1 : 0)).filter(Boolean);
  const words = numbers((a, b) => a.scene.narration !== b.scene.narration);
  const again = numbers((a, b) => !sameFiles(a, b) && a.scene.narration === b.scene.narration);
  const cut = numbers((a, b) => JSON.stringify([a.scene.edit, a.scene.say]) !== JSON.stringify([b.scene.edit, b.scene.say]) && sameFiles(a, b));
  const scenes = (list) => (list.length > 1 ? `Scenes ${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : `Scene ${list[0]}`);
  const [voice, then] = [voiceNow(now), voiceNow(before)];
  const fresh = now.scenes.every((s) => !old.has(s.scene.id));
  return [
    fresh && 'A new story',
    !fresh && now.scenes.length !== before.scenes.length && `${now.scenes.length} scenes instead of ${before.scenes.length}`,
    again.length > 0 && `${scenes(again)} made again`, words.length > 0 && `${scenes(words)} with other words`, cut.length > 0 && `${scenes(cut)} with another voice, length or place for the words`,
    voice !== then && (voice ? `${nameOf(voice)} speaks` : 'Nobody speaks'),
  ].filter(Boolean);
}
