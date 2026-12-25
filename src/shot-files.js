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

export function addVersion(project, sceneId, kind, version) {
  const m = mediaOf(project, sceneId);
  const list = `${kind}s`;
  m[list].push(version);
  m[kind] = version.file;
  for (const old of m[list].splice(0, Math.max(0, m[list].length - KEEP[kind]))) {
    fs.rmSync(path.join(mediaDir(project.id), old.file), { force: true });
  }
}
