// The pictures, clips and recordings of every shot. They are kept in project.media, apart from the
// scenes, so saving text in the page can never lose a finished clip.
import fs from 'node:fs';
import path from 'node:path';
import { projectDir } from './storage.js';

// Versions kept per shot, so a worse redo can be undone. Pictures are small, and are often made in threes.
const KEEP = { picture: 12, clip: 4 };

export const mediaDir = (projectId) => path.join(projectDir(projectId), 'media');

export function mediaOf(project, sceneId) {
  project.media ??= {};
  project.media[sceneId] ??= { pictures: [], clips: [] };
  return project.media[sceneId];
}

// The chosen version if it still fits the text, otherwise the newest one that does.
export function fitting(versions, chosen, fits) {
  const picked = versions.find((v) => v.file === chosen);
  return picked && fits(picked) ? picked : versions.findLast(fits) || null;
}

// needed: the names of files that a finished video or the review still needs, see versions.js. They stay, however old they are.
export function addVersion(project, sceneId, kind, version, needed = new Set()) {
  const m = mediaOf(project, sceneId);
  const list = `${kind}s`;
  m[list].push(version);
  m[kind] = version.file;
  const old = m[list].filter((v) => v !== version && !needed.has(v.file));
  for (const v of old.slice(0, Math.max(0, m[list].length - KEEP[kind]))) {
    fs.rmSync(path.join(mediaDir(project.id), v.file), { force: true });
    if (v.seen?.moments) fs.rmSync(path.join(mediaDir(project.id), v.seen.moments), { force: true });
    if (v.raw && !m[list].some((x) => x !== v && x.raw === v.raw)) fs.rmSync(path.join(mediaDir(project.id), v.raw), { force: true }); // what was filmed before the own files came over it, see src/animate/along.js
    m[list].splice(m[list].indexOf(v), 1);
  }
}

// Somebody who brings or chooses another picture or clip no longer keeps the one before.
export function openAgain(project, sceneId) {
  if (project.review?.[sceneId]?.state === 'kept') delete project.review[sceneId];
}
// What somebody kept in the review: exactly this picture and exactly this clip, whatever changes around the scene. Null when the scene
// is still open.
export function keptOf(project, sceneId, kind) {
  const said = project.review?.[sceneId];
  return said?.state === 'kept' && said[kind] ? project.media?.[sceneId]?.[`${kind}s`].find((v) => v.file === said[kind]) ?? null : null;
}
