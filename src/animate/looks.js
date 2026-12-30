// How somebody looks, for the AI models, made out of the file that stands in the scenes. So one file of somebody is enough for all three ways to animate them.
//
// A flat picture is laid on plain grey, because a picture model can't see through anything. A 3D file is drawn large, from the front and from a little to
// the side, in even light. The pictures stand in the library from then on, like the ones that somebody gave, and can be taken away there.
import fs from 'node:fs';
import path from 'node:path';
import { focal } from '../../public/composite/moves.js';
import { blankScene, cleanScene, placeNew, widthOf } from '../../public/composite/plan.js';
import { bringAsset, stillAt, usualAsset } from '../composite/film.js';
import { canDraw } from '../draw.js';
import { addPicture, needProfile, profileDir } from '../library.js';
import { asReference } from '../shelf.js';
import { newId, projectDir } from '../storage.js';
import { FFMPEG, run } from '../video.js';

const SIZE = { width: 896, height: 1152 };
const FROM = { character: [0, 35], vehicle: [35, 90], prop: [25] }; // degrees to the side
// From far away through a long lens, so that a nose isn't too large. Everybody is drawn as if they were equally tall, because no size can be seen here.
const TALL = 1.7;
const VIEW = { fov: 24, horizon: 0.5, eye: TALL / 2 };
const EVEN = { side: 25, high: 45, shadow: 0, blur: 0, much: 0.35, bright: -0.1, warm: 0, haze: 0, grain: 0 };

// Whether the app can make such a picture right now. A 3D file needs a page that draws it, or the small picture that the library has of it.
export function canShow(profile) {
  const file = usualAsset(profile);
  return !!file && (file.kind !== 'model' || canDraw() || !!file.thumb);
}

async function draw(profile, file, targets, check) {
  const project = { id: newId(), kit: {}, scenes: [] }; // never saved, only its folder is needed for a moment
  try {
    const kit = bringAsset(project, profile.id, file.id);
    for (const [facing, target] of targets) {
      const base = { ...blankScene(), background: { colour: '#808080' }, view: VIEW, light: EVEN, camera: { kind: 'still' } };
      const { acts, rolls, ...thing } = placeNew(base, { ...kit, tall: TALL });
      const wide = kit.figure?.moves?.length ? TALL * 0.6 : widthOf(kit, TALL, facing); // with room for the arms
      const far = Math.max(focal(VIEW) * TALL, (focal(VIEW) * wide * SIZE.height) / SIZE.width) / 0.88 + widthOf(kit, TALL, facing + 90) / 2;
      const scene = { id: 'look', composite: cleanScene({ ...base, things: [{ ...thing, keys: [{ t: 0, side: 0, far }], look: { facing }, ...(acts && { acts: { clip: acts.clip, alive: false } }) }] }) };
      project.scenes = [scene];
      await stillAt(project, 0, target, { ...SIZE, sceneId: scene.id, check });
    }
  } finally { fs.rmSync(projectDir(project.id), { recursive: true, force: true }); }
}

// A place fills the whole picture, so there the grey around it goes away again.
async function place(id, file, target) {
  const framed = `${target}.framed.png`;
  try {
    await asReference(id, file.id, framed);
    await run(FFMPEG(), ['-y', '-hide_banner', '-loglevel', 'error', '-i', framed, '-vf', 'crop=iw/1.12:ih/1.12', '-frames:v', '1', target]);
  } finally { fs.rmSync(framed, { force: true }); }
}

// Makes the pictures out of one file of somebody, into a folder. Gives their names.
export async function makeLooks(profile, file, dir, { check = () => {} } = {}) {
  const drawn = file.kind === 'model' && canDraw();
  const views = (drawn ? FROM[profile.type] ?? FROM.prop : [0]).map((facing) => ({ facing, name: `ref-${newId()}.png` }));
  const at = ({ name }) => path.join(dir, name);
  try {
    if (drawn) await draw(profile, file, views.map((v) => [v.facing, at(v)]), check);
    else if (profile.type === 'place') await place(profile.id, file, at(views[0]));
    else await asReference(profile.id, file.id, at(views[0]));
  } catch (err) {
    for (const v of views) fs.rmSync(at(v), { force: true });
    throw err;
  }
  return views.map((v) => v.name);
}
// The same for somebody in the library who has none. Gives how many there are now that were not there before.
export async function showLooks(id, more) {
  const profile = needProfile(id);
  const file = usualAsset(profile);
  if (profile.pictures.length || !file) return 0;
  const made = await makeLooks(profile, file, profileDir(id), more);
  for (const name of made) addPicture(id, name);
  return made.length;
}
