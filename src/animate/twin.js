// The twin of a clip. When the video AI films a scene of somebody's own files, the app draws the same seconds itself as well, moved exactly as the
// scene says. The AI can get a face or an arm wrong, and the twin can't, because it is as exact as the files. So it takes the clip's place when the AI
// did not get a scene right in all its tries, and a person can choose it at any time. Both clips stay, and nothing here says which one is better.
//
// A scene that is longer than one clip has none. It is one single shot, and a part of it that comes from somewhere else would be seen as a jump.
import fs from 'node:fs';
import path from 'node:path';
import { drawScene } from '../composite/film.js';
import { addVersion, chooseVersion, currentClip, currentPicture, mediaDir } from '../media.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });

// Draws it. project: the scenes of own files, before they are turned into a video of the scene editor. Gives the name of the file, or null when it
// could not be drawn, because everything goes on without it as well.
export async function drawTwin(project, { scene, from, to }, { check = () => {} } = {}) {
  const file = `twin-${scene.replaceAll('-', '').slice(0, 8)}.mp4`;
  const [target, half] = [file, `half-${file}`].map((f) => path.join(mediaDir(project.id), f));
  if (fs.existsSync(target)) return file;
  try {
    await drawScene(project, project.scenes.find((s) => s.id === scene), half, { from, to, check });
    fs.renameSync(half, target);
    return file;
  } catch (err) {
    fs.rmSync(half, { force: true });
    check(); // somebody stopped it
    console.error(err);
    return null;
  }
}

// The twin of a scene, or null: there is none, its file is gone, or the scene has another length or begins with another picture by now.
export function twinOf(project, scene) {
  const { twin, base } = project.media?.[scene.id] ?? {};
  if (!twin || scene.start !== 'mine' || base?.crop !== twin.begins || Math.abs(twin.seconds - scene.durationSec) > 0.01) return null;
  return fs.existsSync(path.join(mediaDir(project.id), twin.file)) ? twin : null;
}
export const showsTwin = (project, scene) => currentClip(project, scene)?.twin === true;

// It becomes the newest version of the clip. needed: files that a finished video or the review still needs, see versions.js.
export function takeTwin(project, scene, needed) {
  const twin = twinOf(project, scene);
  if (!twin) throw fail('There is no clip of this scene that was moved from your files.', 404);
  if (showsTwin(project, scene)) throw fail('This scene is moved from your files already.', 409);
  const picture = currentPicture(project, scene);
  if (!picture) throw fail('Make your video first. Then you can compare the two.', 409);
  const file = `clip-${scene.id.replaceAll('-', '').slice(0, 8)}-${Date.now()}.mp4`;
  fs.copyFileSync(path.join(mediaDir(project.id), twin.file), path.join(mediaDir(project.id), file), fs.constants.COPYFILE_FICLONE);
  addVersion(project, scene.id, 'clip', { file, key: null, picture: picture.file, twin: true, createdAt: new Date().toISOString() }, needed);
  chooseVersion(project, scene, 'clip', file);
  return file;
}
