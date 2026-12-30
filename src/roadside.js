// The place of the movement test: a red sunset beside a dirt road, seen through somebody's own eyes. It is an ordinary scene of somebody's own files,
// see src/composite/film.js, whose camera goes the measured way of a movement. Who stands there, what broke down and what lies on the ground comes out
// of the person's own library, and is shown as it is in their file. Whoever leaves a slot empty gets an empty spot. Nothing takes its place.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bringAsset, createComposite, drawnKey, drawScene, finely, stillAt, usualAsset } from './composite/film.js';
import { LED_FPS, ledEyes } from '../public/composite/led.js';
import { toPictureFrom } from '../public/composite/moves.js';
import { cleanScene, placeNew, planOf } from '../public/composite/plan.js';
import { output } from './film.js';
import { needProfile } from './library.js';
import { narratorPython } from './local.js';
import { kitDir } from './shelf.js';
import { mediaDir } from './shot-files.js';
import { stepsOf } from './composite/steps.js';
import { getProject, listProjects, projectDir, saveProject } from './storage.js';
import { outside } from '../public/composite/seat.js';
import { eyesOf, whereOf } from '../public/composite/you.js';
import { FFMPEG } from './video.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const PICTURE = new URL('../public/motion/roadside.jpg', import.meta.url);
export const ROADSIDE = 'roadside'; // its name in the kit of a video
// Where each of them is, in metres from the viewer. In the beginning all of them are seen. At the end, after the look down at the own steps and the
// turn to the right, the thing in the grass is in the middle and the vehicle at the left edge.
const PARKED = { side: 1.1, far: 6 };
export const SLOTS = {
  vehicle: { type: 'vehicle', name: 'The stranded vehicle', hint: 'Best is one picture with the driver already sitting in it.', ...PARKED },
  who: { type: 'character', name: 'The driver', hint: 'Leave this empty when the driver is already in the picture of the vehicle.', ...PARKED },
  thing: { type: 'prop', name: 'The gas can in the grass', hint: 'It lies at the right, where you look at the end.', side: 1.15, far: 3.2 },
};
const VIEW = { horizon: 0.405, eye: 1.6, fov: 76 };
const LIGHT = { side: 70, high: 9, shadow: 0.45, blur: 0.8, much: 0.7, bright: 0, warm: 0, haze: 0.12, grain: 1 };

// uses: { who, vehicle, thing }, each { profile, asset } or nothing. eyes: the way, 24 a second.
export async function createRoadside({ uses = {}, eyes, title = 'Movement test at the roadside' }) {
  const chosen = Object.entries(SLOTS).filter(([slot]) => uses[slot]?.profile).map(([slot, at]) => {
    const who = needProfile(uses[slot].profile);
    if (who.type !== at.type) throw fail(`${who.name} doesn't fit there.`);
    const asset = uses[slot].asset ?? usualAsset(who)?.id;
    if (!asset) throw fail(`${who.name} has no cut-out picture or 3D file yet. Add one in the library first.`);
    return { at, who, asset };
  });
  const project = await createComposite({ title });
  const dir = kitDir(projectDir(project.id), ROADSIDE);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(PICTURE, path.join(dir, 'original-roadside.jpg'));
  project.kit = { [ROADSIDE]: { id: ROADSIDE, kind: 'picture', name: 'Roadside in a red sunset', original: [{ file: 'original-roadside.jpg', name: 'roadside.jpg', bytes: fs.statSync(PICTURE).size }], width: 832, height: 1472, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1, from: 0.3, to: 0.7 }, alpha: false, thumb: 'original-roadside.jpg' } };
  const seconds = eyes.length / LED_FPS;
  const scene = { seconds, background: { asset: ROADSIDE }, view: VIEW, light: LIGHT, camera: { kind: 'led', eyes }, things: [], front: [] };
  for (const { at, who, asset } of chosen) {
    const thing = placeNew(scene, bringAsset(project, who.id, asset), { name: who.name });
    // Nobody in this scene moves by themselves: the driver sits still. Somebody who comes as a file of their own sits behind the side of the vehicle.
    const inside = at === SLOTS.who && !!uses.vehicle?.profile;
    scene.things.push({ ...thing, acts: thing.acts && { ...thing.acts, alive: false }, eyes: undefined, keys: [{ t: 0, side: at.side, far: at.far + (inside ? 0.15 : 0), ...(inside && { above: 0.55 }) }] });
  }
  project.scenes[0].composite = cleanScene(scene);
  project.scenes[0].title = 'Out of the car, and a look at the can';
  return saveProject(project);
}

// The opening that somebody has said yes to, in a video that follows a plan, see composite/steps.js: the newest one, or null.
export function approvedOpening() {
  for (const { id } of listProjects().slice(0, 80)) {
    const project = getProject(id);
    if (stepsOf(project)?.opening) return project;
  }
  return null;
}
// The same place, light, vehicle and thing as in that opening, all where they stand there. Only the viewer is no longer in their car: the measured way
// begins where somebody stands who has just got out of it.
export async function createFromOpening(opening, { eyes, title = 'Movement test at the roadside' }) {
  const from = cleanScene(opening.scenes[0].composite);
  const { you, things, front, background, sound, ...rest } = from;
  const car = planOf(opening, from).you?.car;
  const [side, back] = car ? outside(car) : [0, 0];
  const project = await createComposite({ title });
  const dir = projectDir(project.id);
  try {
    project.kit = {};
    for (const id of new Set([background.asset, ...things.map((t) => t.asset)].filter(Boolean))) {
      project.kit[id] = structuredClone(opening.kit[id]);
      fs.cpSync(kitDir(projectDir(opening.id), id), kitDir(dir, id), { recursive: true, mode: fs.constants.COPYFILE_FICLONE });
    }
    for (const { file } of front) { fs.mkdirSync(mediaDir(project.id), { recursive: true }); fs.copyFileSync(path.join(mediaDir(opening.id), file), path.join(mediaDir(project.id), file)); }
    const { nearer, ...place } = background; // painted for another way through it
    const still = things.map(({ from: comes, to: goes, ...t }) => ({ ...t, keys: t.keys.slice(0, 1) }));
    project.scenes[0].composite = cleanScene({ ...rest, background: place, front, things: still, seconds: eyes.length / LED_FPS, camera: { kind: 'led', eyes: eyes.map(([x, y, z, ...turns]) => [x + side, y, z - back, ...turns]) } });
    project.scenes[0].title = 'Out of the car, and a look at the can';
    return saveProject(project);
  } catch (err) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw err;
  }
}
// Who is in the picture at the first and at the last moment, by the ids of their files: { first, last }.
export function seenIn(project) {
  const plan = planOf(project, cleanScene(sceneOf(project).composite));
  const at = (t) => plan.things.filter((x) => { const p = toPictureFrom(plan.view, eyesOf(plan, t), { ...whereOf(plan, x, t), above: x.tall / 2 }, 9 / 16); return p.away > 0.1 && p.x > 0.02 && p.x < 0.98 && p.y > 0 && p.y < 1; }).map((x) => x.asset);
  return { first: at(0), last: at(plan.seconds) };
}

export const sceneOf = (project) => project.scenes[0];
export const lookOf = (project) => drawnKey(project, sceneOf(project)); // another one as soon as anything in the picture is another one
export const firstPicture = (project, target, { width, height, check }) => stillAt(project, 0, target, { width, height, check, sceneId: sceneOf(project).id, ...finely() });

// The two films that the video model is shown. rough: the scene as it is, along the way, with the own hands and legs. depth: only how far away
// everything is, without them. small: for the tests.
const MASK = ['-vf', 'alphaextract,format=yuv420p', '-c:v', 'libx264', '-crf', '10', '-preset', 'veryfast', '-pix_fmt', 'yuv420p'];
const small = () => (process.env.NOSTALGIA_SCENES ? {} : { passes: 3 });
export async function roughFilm(project, target, { width, height, check, onProgress }) {
  await drawScene(project, sceneOf(project), target, { width, height, fps: LED_FPS, ...small(), check, onProgress });
}
export async function depthFilm(project, target, { width, height, check, onProgress = () => {} }) {
  const scene = sceneOf(project);
  const { view, camera, things } = cleanScene(scene.composite);
  const eyes = camera.eyes.map((_, i) => { const e = ledEyes({ camera, view }, i / LED_FPS); return { ...e, list: [e.x, e.y, e.z, e.yaw, e.pitch, e.roll] }; });
  const masks = [];
  try {
    for (const [i, thing] of things.entries()) {
      const mask = `${target}-${thing.id}.mkv`;
      masks.push(mask);
      const alone = { ...scene, composite: { ...scene.composite, camera: { ...camera, body: false }, things: [{ ...thing, shadow: false, mirror: 0 }] } };
      await drawScene(project, alone, mask, { width: width / 2, height: height / 2, fps: LED_FPS, passes: 1, only: 'things', codec: MASK, check, onProgress: (p) => onProgress((i + p) / things.length) });
    }
    const awayOf = ({ keys: [k], tall }) => eyes.map((e) => toPictureFrom(view, e, { side: k.side, far: k.far, above: (k.above ?? 0) + tall / 2 }, width / height).away);
    await output(narratorPython(), [fileURLToPath(new URL('../scripts/depth_film.py', import.meta.url))], JSON.stringify({ width, height, fps: LED_FPS, ffmpeg: FFMPEG(), target, view, eyes: eyes.map((e) => e.list), things: things.map((t, i) => ({ mask: masks[i], away: awayOf(t) })) }));
  } finally {
    for (const f of masks) fs.rmSync(f, { force: true });
  }
}
