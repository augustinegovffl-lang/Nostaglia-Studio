// Paints the pictures of one long take. Made one from the other, pictures drift: the face changes, grain adds up, and the hero is
// painted a second time next to the first. So every scene is put together from the same few parts (src/parts.js) and from the
// person's own pictures, and afterwards everything but the hero is the approved place itself, pixel for pixel.
import fs from 'node:fs';
import path from 'node:path';
import { countPeople } from './clip-check.js';
import { newSeed, PICTURE, REFERENCES } from './comfy.js';
import { holdCan, layCanOver, layOver, plainCanvas, viewOf } from './film.js';
import { heroOf, tellAnew, madeAnew, nameIn, peopleOf, usedIn, usesOf } from './library.js';
import { lookAtPicture } from './look.js';
import { mediaDir } from './shot-files.js';
import { CAN, carriesCan, emptyPlace, heroAlonePrompt, heroOnly, heroPicturePrompt, lifeSize, lookOf, noHeroPrompt, placeOnly, putIntoPrompt, realCanPrompt } from './nostalgia.js';
import { canAlone, canOf, closerPlace, drawnIn, filesOf, placeRefs, placeUses, planScene, tooLong } from './parts.js';
import { cutHeld, cutOut, difference, hasCan, keepPlace, matchLight, matchMood, peel, tidyHeld, uncover } from './pixels.js';
import { fingerprint, NO_TEXT } from './storyboard.js';
import { TRIES } from './tries.js'; // how often a can is painted until one can be cut out
import { wayOf } from './ways.js';
import { staysFlat, staysSame } from './approval/ways.js';
import { FLAT } from './approval/words.js';

export const SECOND = 'There may be a second character in this picture. If so, press "Try a different picture".';
const warn = (text) => ({ level: 'warn', text });
const note = (text) => ({ level: 'note', text });
const listed = (all) => (all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0]);

// The seed somebody set for a scene or for the whole video. n: which try it is, so that three tries are three pictures.
export function seedFor(project, scene, n = 0) {
  const set = scene?.seed ?? project.options.seed;
  return set == null ? newSeed() : (set + n) % 2 ** 31;
}

const sheetOf = (refs, uses, project) => [...new Set(refs.map((r) => r.image))].map((n) => {
  const shows = refs.filter((r) => r.image === n).map((r) => { const u = uses.find((x) => x.id === r.id); return { type: u.type, name: u.name, description: u.description, person: u.person, drawn: u.drawn, way: u.way, seen: u.seen, size: u.size, hero: u === heroOf(project), views: 1 }; });
  return { kind: shows[0].type === 'character' ? 'characters' : 'things', shows };
});
// One picture of everything in a scene that isn't part of a take, or in a place: characters first, then things, the look last.
export function ownRefs(project, uses, limit) {
  const order = ['character', 'vehicle', 'prop', 'place', 'style'];
  const all = uses.filter((u) => u.pictures?.length).sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type)).slice(0, 4);
  const refs = placeRefs(all.map((u) => ({ id: u.id, file: u.pictures[0] })), limit);
  return { refs, sheets: sheetOf(refs, all, project) };
}

// What making a part would send, before it is made: [{ says, prompt, refs, … }]. Shown in the page too. yours: the step whose words somebody can change on the
// page, if it isn't the last one.
export async function planPart(project, part, limit) {
  const { options, masters = {}, uses = [] } = project;
  const star = heroOf(project);
  const mine = project.prompts?.[part.kind];
  const from = (list) => placeRefs(list.filter((r) => r.file).map((r) => ({ by: 'you', ...r })), limit);
  if (part.kind === 'hero') {
    const refs = from([masters.hero && { role: 'master', name: 'The picture you chose', file: masters.hero, by: 'app' }, ...(star && !(masters.hero && star.person) ? star.pictures : []).map((file) => ({ role: 'character', name: star.name, file }))].filter(Boolean).slice(0, 4));
    return [{ says: 'Making the character', refs, prompt: mine || heroAlonePrompt({ star, refs, people: peopleOf(project), noText: NO_TEXT }) }];
  }
  if (part.kind === 'hand') {
    const can = canOf(project);
    const own = await canAlone(project);
    const refs = placeRefs([own ? { role: 'thing', name: `Your ${can.name}, cut out and put into a drawn hand`, file: own.file, by: 'you' } : { role: 'guide', name: 'A drawing by the app, for the size and the grip', file: null, by: 'app' }], limit);
    return [{ says: 'Making the can in your hand', refs, prompt: mine || realCanPrompt({ light: options.light, about: can?.description ?? madeAnew(project).find((u) => u.type === 'prop' && CAN.test(u.name))?.words, own: !!own, same: staysSame(can), noText: NO_TEXT }) }];
  }
  const { head } = part;
  const vehicle = placeUses(project, head).find((u) => u.type === 'vehicle');
  const clear = (file, by, name) => {
    const refs = from([{ role: 'place', name, file: file ?? 'later', by }, vehicle && { role: 'thing', name: vehicle.name, file: vehicle.pictures[0] }].filter(Boolean));
    return { says: 'Clearing the place', clears: true, refs, prompt: mine || [noHeroPrompt(''), vehicle && `Image 2 shows the ${vehicle.name.toLowerCase()}. The vehicle in image 1 is exactly this one, with the same shape and colours, in the same spot, whole and empty${staysSame(vehicle) ? ', made in exactly the same style as in image 2: the same lines and the same surfaces' : ''}.${staysFlat(vehicle) ? ` It is ${FLAT}, and everything around it is a real photograph.` : ''}`, NO_TEXT].filter(Boolean).join(' ') };
  };
  if (masters.place) return /^master-place-bare-/.test(masters.place) ? [] : [clear(masters.place, 'app', 'The picture you chose')];
  // The place is photographed by itself first when flat drawings of theirs belong in it, see emptyPlace in nostalgia.js.
  if (drawnIn(project, head).length) {
    const all = placeUses(project, head);
    const [cars, land] = [all.filter((u) => u.type === 'vehicle' && u.pictures?.length), all.filter((u) => u.type !== 'vehicle')];
    const { refs, sheets } = ownRefs(project, land, limit);
    const visual = `${emptyPlace(tellAnew(project, head.visual), uses, nameIn)} The place is deserted.`;
    const empty = { says: 'Making the empty place', yours: true, refs: refs.map((r) => ({ ...r, by: 'you', name: uses.find((u) => u.id === r.id).name })), prompt: mine || heroPicturePrompt({ visual, hero: null, light: options.light, sheets, nameIn, noText: NO_TEXT }) };
    if (!cars.length) return [empty];
    const cast = from([{ role: 'place', name: 'The picture before', file: 'later', by: 'app' }, ...cars.map((u) => ({ role: 'thing', name: u.name, file: u.pictures[0], id: u.id }))]);
    const things = cars.map((u) => { const { where } = cast.find((r) => r.id === u.id); return { name: u.name.toLowerCase(), where, words: u.description, size: lifeSize(u), looks: lookOf(u, where), flat: staysFlat(u) }; });
    // What the scene says about it, such as where it stands, without anybody.
    const told = cars.reduce((t, u) => t.replace(nameIn(u.name), (_, at, whole) => `${/\b(the|a|an) $/i.test(whole.slice(0, at)) ? '' : 'the '}${u.name.toLowerCase()}`), (placeOnly(head.visual, uses).match(/[^.!?]+[.!?]*\s*/g) ?? []).filter((t) => cars.some((u) => nameIn(u.name).test(t))).join('').trim());
    return [empty, { says: `Putting ${cars.length > 1 ? listed(cars.map((u) => u.name)) : cars[0].name} into it`, puts: cars.length, refs: cast, prompt: putIntoPrompt({ things, words: told || `It stands there${cars.length > 1 ? ' beside the other one' : ''}, seen from the side, about four metres away.`, noText: NO_TEXT }) }];
  }
  const words = placeOnly(head.visual, uses);
  const { refs, sheets } = ownRefs(project, words ? placeUses(project, head) : [...usedIn(project, head)].filter((u) => !CAN.test(u.name)), limit);
  const prompt = heroPicturePrompt({ visual: tellAnew(project, words || heroOnly(head.visual)), hero: peopleOf(project), light: options.light, sheets, nameIn, noText: NO_TEXT });
  const first = { says: 'Making the place', refs: refs.map((r) => ({ ...r, by: 'you', name: uses.find((u) => u.id === r.id).name })), prompt: words && mine ? mine : prompt };
  return words ? [first] : [first, clear(null, 'app', 'The picture before')];
}

// Makes one part. paint(says, { prompt, from, seed }, file) makes one picture with FLUX. Returns what is saved in project.parts.
export async function makePart({ project, part, paint, limit }) {
  // With a seed that is set, every new try of the same part takes the next one.
  const tries = (project.partVersions?.[part.name] ?? []).filter((v) => v.key === part.key).length;
  const at = (f) => path.join(mediaDir(project.id), f);
  const stamp = `${part.name}-${Date.now()}`;
  const done = (more) => ({ key: part.key, kind: part.kind, title: part.title, approved: false, checks: [], ...more });
  const steps = await planPart(project, part, limit);

  if (part.kind === 'hero') {
    const file = `${stamp}.png`;
    const made = await paint(steps[0].says, { prompt: steps[0].prompt, from: await filesOf(project, steps[0].refs), seed: seedFor(project, null, tries) }, file);
    const alone = await cutOut(at(file), at(`cut-${stamp}.png`));
    fs.rmSync(at(`cut-${stamp}.png`), { force: true });
    return done({ file, made, checks: alone ? [] : [warn('The background is not plain, so parts of it can end up in the scenes. Make it again if you see that.')] });
  }

  if (part.kind === 'hand') {
    const [base, drawn, real, file] = [`canvas-${stamp}.png`, `drawn-${stamp}.png`, `real-${stamp}.png`, `${stamp}.png`];
    await plainCanvas(at(base), PICTURE);
    const own = await canAlone(project);
    if (own) await holdCan({ ...own, file: at(own.file) }, at(base), at(drawn), project.options.light);
    else await layCanOver(at(base), at(drawn), project.options.light);
    const from = [drawn];
    const checks = [];
    // The drawing, cut out: it says where the can belongs, and it is what is left when no painted one can be cut out.
    const want = await cutOut(at(drawn), at(file), { holes: true });
    let made;
    let box = null;
    for (let n = 0; n < TRIES && !box; n += 1) {
      made = await paint(n ? 'The can did not come out clean, making it once more' : steps[0].says, { prompt: steps[0].prompt, from, seed: seedFor(project, null, tries + n) }, real);
      box = await cutHeld(at(real), at(file), want);
    }
    if (!box) checks.push(warn('None of the painted cans could be cut out cleanly, so this is the drawing they were made from. Press "Make another one" to try again.'));
    // What is approved is what goes into the scenes, not the picture it was cut from.
    const shown = `held-${stamp}.png`;
    await layOver(at(base), at(shown), { file: at(file), x: 0, y: 0, width: PICTURE.width });
    fs.rmSync(at(base), { force: true });
    if (!canOf(project)) checks.push(note('Drawn by the app, because you have no picture of a can. Add one under Objects to use yours.'));
    return done({ file, shown, made, checks });
  }

  const file = `${stamp}.png`;
  const chosen = project.masters?.place;
  if (!steps.length) {
    fs.copyFileSync(at(chosen), at(file));
    return done({ file, checks: await emptyChecks(at(file)) });
  }
  let made;
  let source = null;
  if (chosen) {
    source = `uncovered-${stamp}.png`;
    await uncover(at(chosen), at(source));
  }
  for (const step of steps) {
    const last = step === steps.at(-1);
    if (step.puts) {
      const [first, ...others] = step.refs;
      const raw = `raw-${stamp}.png`;
      made = await paint(step.says, { prompt: step.prompt, from: await filesOf(project, [{ ...first, file: source }, ...others]), seed: seedFor(project, null, tries) }, raw);
      // Around what was put in, the photograph is itself again, down to the last blade of grass.
      const { share } = await keepPlace(at(raw), at(source), at(file), { most: step.puts });
      if (share > 0.9) await matchLight(at(raw), at(source), at(file));
      const checks = await emptyChecks(at(file));
      if (share < 0.002) checks.push(warn(`${others.map((r) => r.name).join(' and ')} did not get into the place. Make it again.`));
      return done({ file, made, from: source, ...(step.puts === 1 && { put: true }), checks });
    }
    if (!step.clears) {
      const name = last ? file : `start-${stamp}.png`;
      made = await paint(step.says, { prompt: step.prompt, from: await filesOf(project, step.refs), seed: seedFor(project, null, tries) }, name);
      source = name;
      continue;
    }
    // Whether everybody is really gone is looked at, and one more try is made by itself.
    for (let n = 0; n < 2; n += 1) {
      const [first, ...others] = step.refs;
      const raw = `raw-${n}-${stamp}.png`;
      made = await paint(n ? 'Somebody is still there, clearing the place once more' : step.says, { prompt: step.prompt, from: await filesOf(project, [{ ...first, file: source }, ...others]), seed: seedFor(project, null, tries + n) }, raw);
      await matchLight(at(raw), at(source), at(file));
      const checks = await emptyChecks(at(file));
      if (!chosen && await difference(at(raw), at(source)) < 1.5) checks.push(warn('Nothing was taken out of the picture, so somebody may still be there.'));
      if (!checks.length || n) return done({ file, made, from: source, checks });
    }
  }
  return done({ file, made, checks: await emptyChecks(at(file)) });
}
async function emptyChecks(file) {
  return [
    await hasCan(file) && warn('There is still a can or a hand in the place. Every scene would show it too.'),
    (await lookAtPicture(file))?.face && warn('There still seems to be somebody in the place.'),
  ].filter(Boolean);
}

// Goes up when tidyHeld gets better, so that the cans of finished pictures are laid in again, see freshCans in runs.js.
export const TIDY = 3;
// The hand with the can, without scraps of the wall it was painted in front of. Returns the name of the clean copy.
export async function tidyHand(project, file) {
  const at = (f) => path.join(mediaDir(project.id), f);
  const tidy = `tidy-${fingerprint(TIDY, file)}.png`;
  if (!fs.existsSync(at(tidy))) await tidyHeld(at(file), at(tidy));
  return tidy;
}
export async function layHeld(project, from, target, over) {
  const at = (f) => path.join(mediaDir(project.id), f);
  await layOver(at(from), at(target), { ...over, file: at(await tidyHand(project, over.file)) });
}

// The last steps of every scene, without any AI: the place comes back as it was, and the can is laid into the viewer's hand.
export async function finishPicture(project, raw, target, { keep, over }) {
  const at = (f) => path.join(mediaDir(project.id), f);
  let result = null;
  let from = raw;
  if (keep) {
    const kept = over ? `without-${target}` : target;
    // Painted new from another distance, only the light can be the same.
    if (keep.light) await matchMood(at(raw), at(keep.place), at(kept), keep.light);
    else {
      result = await keepPlace(at(raw), at(keep.place), at(kept), { most: keep.most ?? Infinity });
      // Painted all over, so there is nothing left to put back. The light is still the same.
      if (result.share > 0.9) await matchLight(at(raw), at(keep.place), at(kept));
    }
    from = kept;
  }
  if (over) await layHeld(project, from, target, over);
  else if (from !== target) fs.copyFileSync(at(from), at(target));
  return { ...result, without: over ? from : undefined };
}

// Makes the picture of one scene. Returns what is saved with the version.
export async function takePicture({ project, scene, file, paint, limit, hand, tries = 0 }) {
  const at = (f) => path.join(mediaDir(project.id), f);
  let plan = await planScene(project, scene, { limit });
  let bare = plan.place.file;
  const checks = [];
  if (plan.closer) {
    const vehicle = usesOf(project).find((u) => u.type === 'vehicle' && nameIn(u.name).test(scene.visual)).name.toLowerCase();
    const near = await closerPlace(project, bare, vehicle, paint);
    if (near) bare = near;
    else {
      plan = await planScene(project, scene, { limit, closer: false });
      checks.push(note(`The app could not move the ${vehicle} closer by itself, so its size is up to the model.`));
    }
  }
  const i = project.scenes.indexOf(scene);
  // The place from where the camera is now.
  const view = `view-${file}`;
  await viewOf(at(bare), at(view), { ...PICTURE, ...plan.camera });
  const refs = await filesOf(project, plan.refs, 1);
  const raw = `raw-${file}`;
  const made = await paint(`Making picture ${i + 1} of ${project.scenes.length}`, { prompt: plan.prompt, from: [view, ...refs], seed: seedFor(project, scene, tries), ...wayOf(project).size, steps: wayOf(project).steps }, raw);

  // Nobody holds a can equally high all the time. It always comes in from the right edge and the bottom, so the arm is never cut off.
  const { width: W, height: H } = (plan.whole && wayOf(project).size) || PICTURE;
  const width = Math.round(W * (1 + (i % 4) * 0.05));
  const over = carriesCan(scene.visual) && hand && (!plan.whole || plan.laid) ? { file: hand.file, x: W - width, y: Math.round(H * (1 - width / W)) + Math.round(((i % 3) * 16 * W) / PICTURE.width), width } : undefined;
  const keep = plan.laid ? { place: view, light: { width: W, height: H } } : plan.whole ? null : { place: view, ...(Number.isFinite(plan.most) && { most: plan.most }) };
  const { share, extra, beside, without } = await finishPicture(project, raw, file, { keep, over });

  if (plan.shown && !plan.whole && share < 0.01) checks.push(warn('The character does not seem to be in this picture. Try again.'));
  if (share > 0.9) checks.push(note('The model painted the whole picture new, so the place can differ a little here.'));
  if (plan.unsized) checks.push(note('None of the character\'s pictures shows the whole body on a plain background, so the size of the can comes from words only. Look whether it is large enough.'));
  if (extra) checks.push(note(`The model painted ${extra === 1 ? 'something' : `${extra} things`} that nobody asked for, such as a second character or can. The app took it out.`));
  const faces = await countPeople(at(without ?? file)) ?? 0;
  const others = plan.refs.filter((r) => r.role === 'other').length;
  if (plan.shown && (faces > 1 + others || (beside && !others && !scene.prompt && share <= 0.9))) checks.push(warn(SECOND));
  if (limit < REFERENCES && plan.refs.length >= limit) checks.push(note('The AI engine is still open from before the update, so several of your pictures shared one. Restart your Mac to send each of them at full size.'));
  if (tooLong(plan.prompt)) checks.push(warn('The text for the model is too long, so its end is not read. Make the description shorter.'));
  return {
    made: { ...made, detail: project.options.detail ?? 'balanced', redrawn: plan.refs.some((r) => r.role === 'hero'), way: project.options.way ?? 'plain', ...(keep && { keep }), ...(over && { over, tidy: TIDY }), sent: [{ role: 'place', name: plan.closer ? 'The approved place, with its vehicle closer' : 'The approved place', by: 'app', file: view }, ...plan.refs.map(({ role, name, by, file: f, where }) => ({ role, name, by, file: f, where }))] },
    raw, without, checks, bare: plan.place.file,
  };
}
