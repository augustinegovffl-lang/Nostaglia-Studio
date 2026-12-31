// The place of the movement test: a red sunset beside a dirt road, seen through somebody's own eyes. It is an ordinary scene of somebody's own files,
// see src/composite/film.js, whose camera goes the measured way of a movement. Who stands there, what broke down and what lies on the ground comes out
// of the person's own library, and is shown as it is in their file. Whoever leaves a slot empty gets an empty spot. Nothing takes its place.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { boxesOf, OVER, UNDER } from './animate/laid.js';
import { bringAsset, bringPlace, createComposite, drawnKey, drawScene, dropUnusedKit, finely, newerPlaces, stillAt, usualAsset, withNewer } from './composite/film.js';
import { bringInstead, LONG, tallFor } from './composite/meeting.js';
import { LED_FPS, ledEyes } from '../public/composite/led.js';
import { toPictureFrom } from '../public/composite/moves.js';
import { cleanScene, placeNew, planOf } from '../public/composite/plan.js';
import { shortOf } from '../public/composite/stories.js';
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
const PLACE = 'evening-hill'; // the same one as in a first-person meeting, see composite/meeting.js
export const ROADSIDE = 'roadside'; // what the place was called in the kit of a video before that
// Who can be there, and at which spot of the place. In the beginning whoever is met is seen. At the end, after the look down at the own steps and the turn to
// the right, the thing in the grass is in the middle and the vehicle at the left edge.
export const SLOTS = {
  vehicle: { type: 'vehicle', name: 'The stranded vehicle', hint: 'Best is one picture with the driver already sitting in it.', spot: 'vehicle' },
  who: { type: 'character', name: 'The driver', hint: 'Leave this empty when the driver is already in the picture of the vehicle.', spot: 'vehicle' },
  thing: { type: 'prop', name: 'The gas can in the grass', hint: 'It lies at the right, where you look at the end.', spot: 'fuel' },
};
// The measured way begins where somebody stands who has just got out of their car. scene: one whose viewer sits in it.
function besideTheCar(project, scene, eyes) {
  const car = planOf(project, scene).you?.car;
  const [side, back] = car ? outside(car) : [0, 0];
  return { kind: 'led', eyes: eyes.map(([x, y, z, ...turns]) => [x + side, y, z - back, ...turns]) };
}

// uses: { who, vehicle, thing }, each { profile, asset } or nothing. eyes: the way, 24 a second.
export async function createRoadside({ uses = {}, eyes, title = 'Movement test at the roadside' }) {
  const chosen = Object.entries(SLOTS).filter(([slot]) => uses[slot]?.profile).map(([slot, at]) => {
    const who = needProfile(uses[slot].profile);
    if (who.type !== at.type) throw fail(`${who.name} doesn't fit there.`);
    const asset = uses[slot].asset ?? usualAsset(who)?.id;
    if (!asset) throw fail(`${who.name} has no cut-out picture or 3D file yet. Add one in the library first.`);
    return { at, who, asset };
  });
  const project = await createComposite({ title, background: { place: PLACE } });
  const { place: { spots } } = await bringPlace(project, PLACE);
  const inTheCar = cleanScene({ ...project.scenes[0].composite, camera: { kind: 'you' }, you: { does: [{ id: 'first', what: 'wait' }], car: { side: 'right' } } });
  const { you, ...place } = inTheCar;
  const scene = { ...place, seconds: eyes.length / LED_FPS, camera: besideTheCar(project, inTheCar, eyes), things: [], front: [] };
  for (const { at, who, asset } of chosen) {
    const file = bringAsset(project, who.id, asset);
    const thing = placeNew(scene, file, { name: who.name });
    const { slope, side, far } = spots[at.spot];
    // Nobody in this scene moves by themselves: the driver sits still. Somebody who comes as a file of their own sits behind the side of the vehicle.
    const inside = at === SLOTS.who && !!uses.vehicle?.profile;
    scene.things.push({ ...thing, ...(at.type === 'vehicle' && { tall: tallFor(file, LONG), ...(slope && { slope }) }), acts: thing.acts && { ...thing.acts, alive: false }, eyes: undefined, keys: [{ t: 0, side, far: far + (inside ? 0.15 : 0), ...(inside && { above: 0.55 }) }] });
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
// The beginning of that film as one short scene, see shortOf in public/composite/stories.js: the same place, light, vehicle and thing, all where they stand there. It
// begins with exactly the picture of the opening, and plays like the scenes that come after it. fuel: { profile, asset } of what is brought there instead of the one
// in the film, or null. The film itself stays as it is. Gives { project, uses, better }: uses as in createRoadside, and whether the app has a better picture of the
// place by now, which is seen here first.
const whole = (seconds) => (8 * Math.ceil((seconds * LED_FPS - 1) / 8 - 1e-6) + 1) / LED_FPS; // the video AI only makes films of 8k + 1 pictures
export async function createShort(opening, { fuel = null } = {}) {
  const project = await createComposite({ title: `The short test of "${opening.title}"` });
  const dir = projectDir(project.id);
  try {
    const composite = cleanScene(opening.scenes[0].composite);
    const { things, front, background } = composite;
    project.kit = {};
    for (const id of new Set([background.asset, ...things.map((t) => t.asset)].filter(Boolean))) {
      project.kit[id] = structuredClone(opening.kit[id]);
      fs.cpSync(kitDir(projectDir(opening.id), id), kitDir(dir, id), { recursive: true, mode: fs.constants.COPYFILE_FICLONE });
    }
    fs.mkdirSync(mediaDir(project.id), { recursive: true });
    for (const file of [...front.map((f) => f.file), ...(background.nearer ?? []).flatMap((n) => [n.file, n.front?.file])].filter(Boolean)) fs.copyFileSync(path.join(mediaDir(opening.id), file), path.join(mediaDir(project.id), file), fs.constants.COPYFILE_FICLONE);
    const [scene] = project.scenes;
    scene.composite = composite;
    const film = { ...project, direction: structuredClone(opening.direction) };
    if (fuel) bringInstead(film, fuel);
    const better = await newerPlaces(project);
    withNewer(project, better);
    const uses = Object.fromEntries([['vehicle', film.direction.vehicle], ['thing', film.direction.fuel]].filter(([, id]) => film.kit[id]?.from).map(([slot, id]) => [slot, { profile: film.kit[id].from.id, asset: id }]));
    Object.assign(scene, { composite: shortOf(film, { fits: whole }), title: 'Out of your car, and over to the can' });
    dropUnusedKit(project);
    return { project: saveProject(project), uses, better: better.length > 0 };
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
export const firstPicture = (project, target, { width, height, check, only }) => stillAt(project, 0, target, { width, height, check, only, sceneId: sceneOf(project).id, ...finely() });

// The two films that the video model is shown. rough: the place along the way, with the own hands and legs, but without anything out of the library. depth: only
// how far away everything is, without hands and legs. small: for the tests.
const MASK = ['-vf', 'alphaextract,format=yuv420p', '-c:v', 'libx264', '-crf', '10', '-preset', 'veryfast', '-pix_fmt', 'yuv420p'];
const small = () => (process.env.NOSTALGIA_SCENES ? {} : { passes: 3 });
export async function roughFilm(project, target, { width, height, check, onProgress }) {
  await drawScene(project, sceneOf(project), target, { width, height, fps: LED_FPS, ...small(), only: UNDER, check, onProgress });
}
// The same seconds as the app draws every scene of a film, with everybody in them and without any video AI. Gives { width, height, fps }.
export const wholeFilm = (project, target, { check, onProgress }) => drawScene(project, sceneOf(project), target, { check, onProgress });
// The files out of the library alone, with their shadows, for laying them over the film that comes out of the rough one, see src/animate/laid.js. And where each
// of them is in every picture of it.
export async function ownFilm(project, target, { width, height, check, onProgress }) {
  await drawScene(project, sceneOf(project), target, { width, height, fps: LED_FPS, only: OVER, check, onProgress });
}
export function placesIn(project) {
  const plan = planOf(project, cleanScene(sceneOf(project).composite));
  const times = Array.from({ length: Math.round(plan.seconds * LED_FPS) }, (_, i) => i / LED_FPS);
  return plan.things.map(({ id }) => ({ id, at: boxesOf(plan, id, times) }));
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
