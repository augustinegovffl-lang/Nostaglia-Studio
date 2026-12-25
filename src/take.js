// The pictures of one long take. Made one from the other, they drift: the face changes, grain adds up, and the hero is painted a
// second time next to the first. So every picture is put together from the same few parts, which are made once, together with the first picture. Another first picture
// means another place and hero, and new pictures after it. A picture that somebody chose for it decides instead, see makeMaster.
//   place  the place with nobody in it. Every scene shows it from its own distance
//   hero   the hero alone, in the chosen look, and the hero holding the full-size can
//   fist   the real-looking can in the viewer's hand, cut out of the first picture that has it
import fs from 'node:fs';
import path from 'node:path';
import { PICTURE } from './comfy.js';
import { boxOf, cutFist, layCanOver, layOver, referenceSheet, viewOf } from './film.js';
import { heroOf, nameIn, usedIn } from './library.js';
import { currentPicture, mediaDir, shotBefore, takeHead } from './media.js';
import { CAN, carriesCan, hasHero, heroAlonePrompt, heroHoldsCan, heroPicturePrompt, heroOnly, heroWithCanPrompt, intoPlacePrompt, noHeroPrompt, placeOnly, realCanPrompt, viewFor, withoutCan } from './nostalgia.js';
import { fingerprint, NO_TEXT } from './storyboard.js';

// One long take is two scenes or more that carry on from each other.
export function inTake(project, scene) {
  if (project.options.kind !== 'nostalgia') return false;
  const after = project.scenes[project.scenes.indexOf(scene) + 1];
  return !!shotBefore(project, scene) || !!(after && shotBefore(project, after) === scene);
}

// paint(label, { prompt, from }, file) makes one picture with FLUX and keeps how. references() is what the first picture copies from.
// Returns what is saved with the version: { made, place, without, fist }.
export async function takePicture({ project, scene, file, paint, references }) {
  const dir = mediaDir(project.id);
  const has = (f) => fs.existsSync(path.join(dir, f));
  const at = (f) => path.join(dir, f);
  const { options } = project;
  const label = `picture ${project.scenes.indexOf(scene) + 1} of ${project.scenes.length}`;
  const part = async (name, says, job) => { if (!has(name)) await paint(says, job, name); return name; };

  const head = takeHead(project, scene);
  const carried = carriesCan(scene.visual);
  const visual = carried ? withoutCan(scene.visual) : scene.visual;

  // The place: written by itself for the first scene, or taken from a first picture that somebody chose, with the hero removed.
  const { masters = {} } = project;
  let place = head === scene ? null : currentPicture(project, head)?.place;
  if (head === scene && masters.place) {
    place = `place-${file}`;
    await paint('Making the place from the picture you chose', { prompt: noHeroPrompt(NO_TEXT), from: [masters.place] }, place);
  } else if (!place && head === scene) {
    const words = placeOnly(scene.visual, project.uses);
    const { files, sheets } = await references({ ...scene, visual: words || visual });
    place = `place-${file}`;
    const start = words ? place : `start-${file}`;
    await paint('Making the place', { prompt: heroPicturePrompt({ visual: words || visual, hero: options.people, light: options.light, sheets, nameIn, noText: NO_TEXT }), from: files }, start);
    if (!words) await paint('Clearing the place', { prompt: noHeroPrompt(NO_TEXT), from: [start] }, place);
  } else if (!place) {
    const first = currentPicture(project, head);
    if (!first) throw new Error('This scene carries on from the first one, so that one needs its picture first.');
    place = await part(`place-${first.file}`, 'Clearing the place', { prompt: noHeroPrompt(NO_TEXT), from: [first.file] });
  }

  // The hero, always the same picture. Others and new things stand beside the hero on one sheet.
  const uses = usedIn(project, { ...scene, visual });
  const star = heroOf(project);
  const inPlace = (u) => ['vehicle', 'place'].includes(u.type) && nameIn(u.name).test(head.visual);
  const others = uses.filter((u) => u !== star && !inPlace(u) && u.type !== 'place' && !CAN.test(u.name)).slice(0, 3);
  const tiles = [];
  const holds = hasHero(visual) && heroHoldsCan(visual);
  if (hasHero(visual)) {
    const looks = star ? star.pictures.slice(0, 4) : [];
    const id = fingerprint('hero 2', place, masters.hero, looks, star ? [star.description, star.person, star.drawn] : options.people);
    let sheet = looks[0];
    if (looks.length > 1) {
      sheet = `sheet-${fingerprint(looks)}.png`;
      if (!has(sheet)) await referenceSheet(looks.map(at), at(sheet));
    }
    if (masters.hero && star?.person) sheet = null; // the chosen picture is the made character already
    const hero = await part(`hero-${id}.png`, 'Making the hero', { prompt: heroAlonePrompt({ star, views: sheet ? looks.length : 0, people: options.people, master: !!masters.hero, noText: NO_TEXT }), from: [masters.hero, sheet].filter(Boolean) });
    if (holds) {
      const together = `hero-can-${id}.png`;
      if (!has(together)) {
        const laid = `laid-${id}.png`;
        await layOver(at(hero), at(laid), await chestOf(at(hero)));
        await paint('Giving the hero the can', { prompt: heroWithCanPrompt(NO_TEXT), from: [laid] }, together);
      }
      tiles.push(together);
    } else tiles.push(hero);
  }
  tiles.push(...others.map((u) => u.pictures[0]).filter(Boolean));
  let sheet = tiles[0];
  if (tiles.length > 1) {
    sheet = `sheet-${fingerprint(tiles)}.png`;
    if (!has(sheet)) await referenceSheet(tiles.map(at), at(sheet));
  }

  // The place from where the camera is now.
  const i = project.scenes.indexOf(scene);
  const camera = viewFor(visual, i);
  const view = `view-${file}`;
  await viewOf(at(place), at(view), { ...PICTURE, ...camera });

  const first = carried ? `without-${file}` : file;
  const made = await paint(`Making ${label}`, {
    prompt: intoPlacePrompt({ visual: head === scene ? heroOnly(visual) : visual, camera, holds, drawn: star?.drawn, others, nameIn, noText: NO_TEXT }), from: [view, sheet].filter(Boolean),
  }, first);
  if (!carried) return { made, place };

  // The can in the viewer's hand is made real once, then the very same one is laid over every picture.
  let fist = head === scene ? null : Object.values(project.media ?? {}).flatMap((m) => m.pictures ?? []).find((v) => v.place === place && v.fist && has(v.fist))?.fist;
  if (!fist) {
    const [held, real] = [`held-${file}`, `real-${file}`];
    fist = `fist-${file}`;
    await layCanOver(at(first), at(held), options.light);
    const can = (project.uses ?? []).find((u) => u.type === 'prop' && CAN.test(u.name));
    await paint(`Putting the full-size can in ${label}`, { prompt: realCanPrompt({ light: options.light, about: can?.description, noText: NO_TEXT }), from: [held] }, real);
    await cutFist(at(real), at(fist));
  }
  // Nobody holds a can equally high all the time. It always comes in from the right edge and the bottom, so the arm is never cut off.
  const width = Math.round(PICTURE.width * (1 + (i % 4) * 0.05));
  const spot = { x: PICTURE.width - width, y: Math.round(PICTURE.height * (1 - width / PICTURE.width)) + (i % 3) * 16, width };
  await layOver(at(first), at(file), { file: at(fist), ...spot });
  return { made: { ...made, over: { file: fist, ...spot } }, place, without: first, fist };
}

// Where the can goes on a picture of the hero alone: over the chest, as wide as the body, so its size never depends on words.
async function chestOf(file) {
  const { left, right, top, bottom } = await boxOf(file);
  const width = Math.round(Math.max((bottom - top) * 0.23, (right - left) * 0.5));
  return { x: Math.round((left + right) / 2 - width / 2), y: Math.round(top + (bottom - top) * 0.36), width };
}
