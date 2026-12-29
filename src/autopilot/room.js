// How much room the videos take on this Mac. Nothing is ever deleted by itself. The app only says which versions of finished experiments
// nobody needs any more, and a person presses the button.
import fs from 'node:fs';
import path from 'node:path';
import * as store from '../storage.js';
import { all, isThere, note } from './db.js';
import { macNow } from './guard.js';

function sizeOf(dir) {
  let bytes = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    // Something that is just being made may be gone again.
    if (entry.isDirectory()) bytes += sizeOf(file); else bytes += fs.statSync(file, { throwIfNoEntry: false })?.size ?? 0;
  }
  return bytes;
}
const sum = (projects) => ({ many: projects.length, bytes: projects.reduce((n, { id }) => n + sizeOf(store.projectDir(id)), 0) });

// In experiments where somebody has chosen: the versions that neither they nor the app would take, and the video that all versions were
// copied from. Whatever somebody has put among their own videos is not in here, and neither is anything that a job still needs.
function spareIn(projects) {
  if (!isThere()) return [];
  const needed = new Set(all("SELECT project, wants FROM jobs WHERE state NOT IN ('done', 'stopped')").flatMap((j) => [j.project, j.wants?.base]));
  const spare = new Set();
  for (const x of all("SELECT id, mine, picked FROM experiments WHERE state = 'done' AND mine IS NOT NULL")) {
    const versions = all('SELECT id, project FROM versions WHERE experiment = ? ORDER BY letter', x.id);
    const chosen = versions.filter((v) => v.id === x.mine || v.id === x.picked);
    for (const v of versions) if (!(chosen.length ? chosen : versions.slice(0, 1)).includes(v)) spare.add(v.project);
    for (const { project } of all("SELECT project FROM jobs WHERE experiment = ? AND state = 'done'", x.id)) spare.add(project);
  }
  return projects.filter((p) => p.from === 'lab' && spare.has(p.id) && !needed.has(p.id));
}

export async function describeRoom() {
  const projects = store.listProjects();
  const { free, disk } = await macNow();
  return { videos: sum(projects.filter((p) => p.from !== 'lab')), lab: sum(projects.filter((p) => p.from === 'lab')), spare: sum(spareIn(projects)), free, disk };
}
export function deleteSpare() {
  const gone = spareIn(store.listProjects());
  for (const { id } of gone) store.deleteProject(id);
  if (gone.length) note(`You deleted ${gone.length === 1 ? 'one version' : `${gone.length} versions`} of experiments that nobody chose. What was learned from them stays.`);
  return describeRoom();
}
