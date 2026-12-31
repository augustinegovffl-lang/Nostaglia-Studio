// The versions of an experiment. Each is a whole video of its own, copied from the same one, with its pictures, clips and voice, and then one
// thing in it is changed. What stays the same is not made again. The video that it was copied from is never touched.
import fs from 'node:fs';
import path from 'node:path';
import { asksOf } from '../approval/index.js';
import { allHaveYes } from '../approval/look.js';
import { orders } from '../approval/redraw.js';
import { currentClip, currentPicture, chooseVersion, mediaDir } from '../media.js';
import * as store from '../storage.js';
import { isComposite } from '../storyboard.js';
import { applyChange } from './variables.js';

// On a Mac a copied file takes no room until one of the two is changed.
const copyFolder = (from, to) => { if (fs.existsSync(from)) fs.cpSync(from, to, { recursive: true, mode: fs.constants.COPYFILE_FICLONE }); };

// The finished videos, the review and what somebody said belong to the video from before.
// from: who made it, 'lab' or 'autopilot'.
export function copyOf(base, { title, change = {}, lab = null, from = 'lab' }) {
  const id = store.newId();
  const copy = structuredClone(base);
  for (const key of ['review', 'verdict', 'notice', 'waiting', 'approved', 'wishes']) delete copy[key];
  Object.assign(copy, { id, title: String(title).slice(0, 80), from, lab, exports: [], createdAt: new Date().toISOString() });
  copyFolder(mediaDir(base.id), mediaDir(id));
  // The lines that a voice from ElevenLabs has said come along as well. Otherwise every version would say all of them again, a little
  // differently each time, and more would be different than the one thing.
  for (const folder of ['episode', 'voice']) copyFolder(path.join(store.projectDir(base.id), folder), path.join(store.projectDir(id), folder));
  // A scene that somebody kept shows its picture and its clip also when the words changed since then. In the copy that has to stay so.
  for (const [i, s] of base.scenes.entries()) for (const [kind, now] of [['picture', currentPicture], ['clip', currentClip]]) {
    const file = now(base, s)?.file;
    if (file && now(copy, copy.scenes[i])?.file !== file) chooseVersion(copy, copy.scenes[i], kind, file);
  }
  applyChange(copy, change);
  // Somebody has seen it beside their originals and said yes, so nobody asks them once more for every version. See src/approval/look.js.
  copy.approval = { ...copy.approval, base: isComposite(base.options) ? allHaveYes(base) : !asksOf(base).length && !orders(base).length };
  // The files that a scene of somebody's own is put together from.
  if (isComposite(copy.options)) copyFolder(path.join(store.projectDir(base.id), 'kit'), path.join(store.projectDir(id), 'kit'));
  return store.saveProject(copy);
}
