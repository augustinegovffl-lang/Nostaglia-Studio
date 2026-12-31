// The parts that all scenes of one long take share, and what each scene is copied from. A part is made once, checked, and approved by
// the person before the scenes are made from it:
//   place-…  the place with nobody in it, one for each take
//   hero     the hero redrawn alone. Only when somebody asks for it, or when there are no pictures that may be used directly
//   hand     the real-looking can in the viewer's hand, cut out
// Nothing is painted here. src/take.js does that, and the page shows the same plan before anything is made.
import fs from 'node:fs';
import path from 'node:path';
import { REFERENCES } from './comfy.js';
import { plainReference, referenceSheet, sizeGuide, topOf } from './film.js';
import { heroOf, tellAnew, madeAnew, nameIn, peopleOf, usedIn, usesOf } from './library.js';
import { shotBefore, takeHead } from './media.js';
import { CAN, carriesCan, emptyPrompt, hasHero, heroHoldsCan, heroOnly, placeOnly, scenePieces, sitsIn, viewFor, withoutCan } from './nostalgia.js';
import { bringCloser, cutOut, matchLight, peel, sizeOf } from './pixels.js';
import { mediaDir } from './shot-files.js';
import { fingerprint, NO_TEXT } from './storyboard.js';
import { wayOf } from './ways.js';
import { staysFlat, staysSame } from './approval/ways.js';

const file = (project, name) => path.join(mediaDir(project.id), name);
const has = (project, name) => !!name && fs.existsSync(file(project, name));

// Somebody's own flat drawings that stay as they are, in a scene.
export const drawnIn = (project, scene) => usedIn(project, scene).filter((u) => !['place', 'style'].includes(u.type) && u.pictures?.length && staysFlat(u));
// One long take is two scenes or more that carry on from each other.
export function inTake(project, scene) {
  if (project.options.kind !== 'nostalgia') return false;
  if (project.options.place === true) return true; // one place for all scenes was asked for
  if (drawnIn(project, scene).length) return true; // painted in one go with them, the place would become a drawing as well, see emptyPlace in nostalgia.js
  const after = project.scenes[project.scenes.indexOf(scene) + 1];
  return !!shotBefore(project, scene) || !!(after && shotBefore(project, after) === scene);
}

// The scene that a scene's place is made for: the first of its take, or of the whole video when one place was asked for.
const headOf = (project, scene) => (project.options.place === true ? project.scenes[0] : takeHead(project, scene));

// ---------- Which parts there are ----------
export const placeName = (head) => `place-${head.id.replaceAll('-', '').slice(0, 8)}`;
// Somebody real only ever appears as the made character. Without any picture, one is made too, or the hero would change.
export const mustRedraw = (project) => { const star = heroOf(project); return !star || !!star.person; };
export const redraws = (project) => mustRedraw(project) || project.options.redraw === true || !!project.masters?.hero;
export const canOf = (project) => usesOf(project).find((u) => u.type === 'prop' && CAN.test(u.name)) ?? null;
export const stylesOf = (project) => usesOf(project).filter((u) => u.type === 'style');
const look = (u) => u && [u.id, u.description, !!u.person, !!u.drawn, u.size, u.pictures, ...(u.way ? [u.way] : [])];
const anew = (project) => { const all = madeAnew(project).map((u) => [u.name, u.words]); return all.length ? [all] : []; }; // noted only when there is somebody, so that older pictures stay
const own = (project, name) => project.prompts?.[name.split('-')[0]] || null;

// What the place is made from: the words about it, and the pictures of the land, the vehicle and the look.
export function placeUses(project, head) {
  const words = head.visual;
  return [...usedIn(project, head).filter((u) => u.type === 'place'), ...usesOf(project).filter((u) => u.type === 'vehicle' && nameIn(u.name).test(words)), ...stylesOf(project).slice(0, 1)];
}
export function partKey(project, name, head) {
  const { masters = {}, options } = project;
  const prompt = own(project, name);
  if (name === 'hero') return fingerprint('hero 3', masters.hero, look(heroOf(project)), heroOf(project) ? null : peopleOf(project), prompt);
  if (name === 'hand') return fingerprint('hand 2', options.light, look(canOf(project)), prompt, ...anew(project));
  const uses = placeUses(project, head).map(look);
  if (masters.place) return fingerprint('place 1', masters.place, uses.filter((u) => u), prompt, ...anew(project));
  const words = placeOnly(head.visual, project.uses);
  return fingerprint('place 1', words || heroOnly(head.visual), uses, options.light, words ? null : peopleOf(project), prompt, ...anew(project));
}

// Whether the model paints the can in the viewer's hand along with the rest.
const paintsCan = (project) => wayOf(project).whole && !wayOf(project).laid;

// [{ name, kind, title, key, head }] in the order they are made.
export function neededParts(project) {
  const scenes = project.options.kind === 'nostalgia' ? project.scenes.filter((s) => inTake(project, s)) : [];
  const heads = [...new Set(scenes.map((s) => headOf(project, s)))];
  const list = heads.map((head) => ({ name: placeName(head), kind: 'place', title: 'Place and light', head }));
  // A single picture gets the same can.
  if (scenes.some((s) => hasHero(s.visual)) && redraws(project)) list.push({ name: 'hero', kind: 'hero', title: 'Character' });
  if (project.options.kind === 'nostalgia' && project.scenes.some((s) => carriesCan(s.visual) && !(paintsCan(project) && inTake(project, s)))) list.push({ name: 'hand', kind: 'hand', title: 'The can in your hand' });
  return list.map((p) => ({ ...p, key: partKey(project, p.name, p.head) }));
}
// Those that one scene is made from.
export const partsFor = (project, scene) => neededParts(project).filter((p) => (p.kind === 'place' ? inTake(project, scene) && p.head === headOf(project, scene) : p.kind === 'hero' ? inTake(project, scene) && hasHero(scene.visual) : carriesCan(scene.visual) && !(paintsCan(project) && inTake(project, scene))));
export function currentPart(project, part) {
  const saved = project.parts?.[part.name];
  // A place that somebody brought themselves is never replaced by a made one.
  return saved && (saved.own || saved.key === part.key) && has(project, saved.file) ? saved : null;
}
export const partNamed = (project, name) => { const part = neededParts(project).find((p) => p.name === name); return part ? currentPart(project, part) : null; };

export const missingParts = (project) => neededParts(project).filter((p) => !currentPart(project, p));

// Asked before pictures are made from them, unless somebody turned that off. A part that didn't come out right is always asked about.
export function toApprove(project) {
  return neededParts(project).filter((p) => {
    const now = currentPart(project, p);
    return now && !now.approved && (project.options.approve !== false || (p.kind !== 'hero' && now.checks.some((c) => c.level === 'warn')));
  });
}
const OLDER = 5;
export function setPart(project, name, part) {
  project.parts ??= {};
  const versions = [...(project.partVersions?.[name] ?? []).filter((v) => v.file !== part.file), part].slice(-OLDER);
  project.partVersions = { ...project.partVersions, [name]: versions };
  project.parts[name] = part;
}

// Changes when a scene has to be painted again. The scenes don't depend on each other, only on the parts.
export function takeKey(project, scene) {
  const parts = neededParts(project);
  const fileOf = (name) => { const part = parts.find((p) => p.name === name); return (part && currentPart(project, part)?.file) ?? null; };
  return fingerprint('take 3', scene.visual, scene.prompt || null, scene.refs || null, usedIn(project, scene).filter((u) => u.type !== 'style').map(look),
    fileOf(placeName(headOf(project, scene))), hasHero(scene.visual) && [redraws(project), fileOf('hero')], carriesCan(scene.visual) && fileOf('hand'), project.round ?? 0, ...(project.options.way && project.options.way !== 'plain' ? [project.options.way] : []), ...anew(project));
}

// ---------- What a scene is copied from ----------
// Every picture more makes a scene slower, so with several each of them is a little smaller. In pixels.
const DETAIL = { best: [1.05e6, 1.05e6, 0.8e6, 0.65e6], balanced: [1.05e6, 1.05e6, 0.6e6, 0.45e6], fast: [0.6e6, 0.45e6, 0.35e6, 0.35e6] };
const FEWER = { fast: 2 };
// Prepared: the model takes a million pixels of each picture, and small ones are enlarged, so that it looks at a face more closely.
const [MOST, LEAST] = [2 ** 20, 0.65e6];

// The person's pictures, as the model gets them. Returns the names of the copies.
// besides: how many others go along.
export async function prepareRefs(project, files, besides = 0) {
  const { prepared } = wayOf(project);
  const most = prepared ? MOST : (DETAIL[project.options.detail] ?? DETAIL.balanced)[Math.min(4, Math.max(1, files.length + besides)) - 1];
  return Promise.all(files.map(async (name) => {
    const size = await sizeOf(file(project, name));
    if (!size) return name;
    const area = size.width * size.height;
    const larger = prepared && area < LEAST ? Math.min(3, Math.sqrt(LEAST / area)) : 1;
    const scale = Math.min(larger, Math.sqrt(most / area));
    const [width, height] = [size.width, size.height].map((v) => Math.max(16, Math.floor((v * scale) / 16) * 16));
    const ready = `ref-${fingerprint(2, name, width, height)}.png`;
    if (!has(project, ready)) await plainReference(file(project, name), file(project, ready), { width, height, sharper: scale > 1 });
    return ready;
  }));
}

// With an engine that takes fewer pictures, the last ones share one. Says in words where each of them is. from: the number of the
// first picture, 2 when the place is image 1.
const PLACES = ['first', 'second', 'third', 'fourth'];
export function placeRefs(refs, limit, from = 1) {
  const room = limit - from + 1;
  const alone = refs.length <= room ? refs.length : room - 1;
  return refs.map((r, i) => ({ ...r, image: Math.min(i, alone) + from, where: i < alone || refs.length - alone === 1 ? `image ${i + from}` : `the ${PLACES[i - alone]} picture from the left in image ${alone + from}` }));
}
export async function filesOf(project, refs, besides = 0) {
  const images = [...new Set(refs.map((r) => r.image))].map((n) => refs.filter((r) => r.image === n).map((r) => r.file));
  const files = await Promise.all(images.map(async (list) => {
    if (list.length === 1) return list[0];
    const sheet = `sheet-${fingerprint(list)}.png`;
    if (!has(project, sheet)) await referenceSheet(list.map((f) => file(project, f)), file(project, sheet));
    return sheet;
  }));
  return prepareRefs(project, files, besides);
}

// The hero with the can, put together from the two pictures without any AI. Null when one of them can't be cut out.
async function guideOf(project, pictures, can) {
  for (const picture of pictures) {
    const name = `guide-${fingerprint('1', picture, can)}.png`;
    if (has(project, name)) return name;
    const cut = async (from) => {
      const target = `cut-${fingerprint(from)}.png`;
      const box = await cutOut(file(project, from), file(project, target));
      return box && { ...box, file: file(project, target) };
    };
    const size = await sizeOf(file(project, picture));
    const hero = size && await cut(picture);
    // Only somebody who is seen from head to feet says anything about the size.
    if (!hero || hero.height * size.height < hero.width * size.width * 1.3) continue;
    await sizeGuide(hero, can && await cut(can), file(project, name));
    return name;
  }
  return null;
}

// The person's own can, cut out and without the thick black edge of a game picture: { file, width, height, grip, edge }. Null without one.
export async function canAlone(project) {
  const picture = canOf(project)?.pictures.find((f) => has(project, f));
  if (!picture) return null;
  const name = `alone-${fingerprint(1, picture)}`;
  const about = file(project, `${name}.json`);
  if (!fs.existsSync(about)) fs.writeFileSync(about, JSON.stringify(await peel(file(project, picture), file(project, `${name}.png`))));
  const found = JSON.parse(fs.readFileSync(about, 'utf8'));
  return found && { ...found, file: `${name}.png` };
}

// The hero from the hips up, out of the person's own picture. Shown the legs, the model puts somebody who sits in a car on top of it.
// Null when the picture can't be cut out, or doesn't show somebody from head to feet.
async function upperOf(project, picture) {
  const name = `upper-${fingerprint(1, picture)}.png`;
  if (has(project, name)) return name;
  const cut = file(project, `cut-${fingerprint(picture)}.png`);
  const box = has(project, picture) && await cutOut(file(project, picture), cut);
  const size = box && await sizeOf(file(project, picture));
  if (!box || box.height * size.height < box.width * size.width * 1.3) return null;
  await topOf(file(project, picture), file(project, name), box.top + box.height * 0.55);
  return name;
}

// The picture that shows the hero best from head to feet, ready for the model, or null when there is none. Of several it is the one
// with the arms closest to the body, because the model copies the pose along.
export async function wholeOf(project) {
  const star = heroOf(project);
  const made = redraws(project) ? partNamed(project, 'hero')?.file : null;
  const slim = await Promise.all((made ? [made] : star && !star.person ? star.pictures : []).filter((f) => has(project, f)).map(async (picture) => {
    const [box, size] = [await cutOut(file(project, picture), file(project, `cut-${fingerprint(picture)}.png`)), await sizeOf(file(project, picture))];
    return { picture, tall: box ? (box.height * size.height) / (box.width * size.width) : 0 };
  }));
  const [best] = slim.sort((a, b) => b.tall - a.tall);
  return best?.tall >= 1.3 ? (await prepareRefs(project, [best.picture], 1))[0] : null;
}

// The place with its vehicle closer to the camera. The model takes the vehicle out once, and the app lays it back larger. Returns the
// name of the picture, or null when that didn't work out.
export async function closerPlace(project, place, vehicle, paint) {
  const name = `closer-${fingerprint(1, place)}.png`;
  if (has(project, name)) return name;
  // Put into a photograph of the place, it needn't be taken out: that photograph is still there.
  const bare = Object.values(project.partVersions ?? {}).flat().find((p) => p.file === place && p.put)?.from;
  if (has(project, bare) && await bringCloser(file(project, place), file(project, bare), file(project, name))) return name;
  for (const seed of [1, 2]) {
    const empty = `empty-${seed}-${fingerprint(1, place)}.png`;
    if (!has(project, empty)) await paint(`Moving the ${vehicle} closer`, { prompt: emptyPrompt(vehicle, NO_TEXT), from: [place], seed }, empty);
    const even = file(project, `even-${empty}`);
    await matchLight(file(project, empty), file(project, place), even);
    if (await bringCloser(file(project, place), even, file(project, name))) return name;
  }
  return null;
}

// Everything that a scene of a take is made from, and the exact words, before it is made:
//   refs     what images 2 to 4 show, with who made them
//   left     pictures that would belong in the scene, and why they aren't sent
//   pieces, dropped   see scenePieces
//   prompt   what is sent
// closer: whether the app may move the vehicle closer, see closerPlace.
export async function planScene(project, scene, { limit = REFERENCES, closer = true } = {}) {
  const head = headOf(project, scene);
  const place = partNamed(project, placeName(head));
  const star = heroOf(project);
  const { visual } = scene;
  const { prepared, whole, laid, views = Infinity } = wayOf(project);
  const carried = carriesCan(visual);
  const words = carried ? withoutCan(visual) : visual;
  const shown = hasHero(words);
  const holds = shown && heroHoldsCan(words);
  const can = canOf(project);
  const camera = viewFor(words, project.scenes.indexOf(scene));
  const named = usesOf(project).filter((u) => u !== star && nameIn(u.name).test(words));
  const wanted = [];
  const add = (role, u, picture, more = {}) => picture && wanted.push({ role, name: u?.name ?? 'Your hero', description: u?.description, file: picture, by: 'you', ...(staysSame(u) && { same: true }), ...(staysFlat(u) && { flat: true }), ...more });
  // Without its thick black edge, which the model would paint as a shell. The page says so.
  const addCan = async () => {
    const alone = whole ? await canAlone(project) : null;
    add('thing', can, alone?.edge ? alone.file : can?.pictures[0], alone?.edge ? { name: `${can.name}, without its black edge` } : {});
  };
  if (shown) {
    if (redraws(project)) {
      const made = partNamed(project, 'hero');
      wanted.push({ role: 'hero', name: star?.name ?? 'Your hero', description: star?.description, file: made?.file ?? null, by: 'app' });
    }
    // A photo of a real person is never sent to a picture that looks filmed.
    if (star && !star.person) {
      const upper = laid && sitsIn(words) ? await upperOf(project, star.pictures[0]) : null;
      add('character', star, upper ?? star.pictures[0], upper ? { name: `${star.name}, from the hips up` } : {});
    }
    if (holds) {
      const from = [...(redraws(project) ? [partNamed(project, 'hero')?.file] : []), ...(star && !star.person ? star.pictures : [])].filter((f) => has(project, f));
      // Painted all together, a third picture of the hero would bring a second one.
      const guide = laid ? null : await guideOf(project, from, can?.pictures[0] ?? null);
      if (guide) wanted.push({ role: 'guide', name: 'How large the can is', file: guide, by: 'app' });
      await addCan();
    }
  }
  for (const u of named.filter((x) => x.type === 'character')) add('other', u, u.person ? null : u.pictures[0]);
  for (const u of named.filter((x) => x.type === 'prop' && !(CAN.test(x.name) && (holds || carriesCan(visual))))) add('thing', u, u.pictures[0]);
  if (paintsCan(project) && carried) await addCan();
  // Painted anew, the vehicle needs its own picture. Otherwise it is there already, in the place.
  const moved = !!(closer && laid && shown && sitsIn(words) && named.some((x) => x.type === 'vehicle'));
  if (shown && !moved && (whole || sitsIn(words))) for (const u of named.filter((x) => x.type === 'vehicle')) add('thing', u, u.pictures[0]);
  if (shown && star && !star.person) for (const picture of star.pictures.slice(1)) add('character', star, picture, { spare: true });

  // Painted all at once, the can and the vehicle share a picture when there is no room for each.
  const slots = whole ? REFERENCES : Math.min(REFERENCES - 1, FEWER[project.options.detail] ?? REFERENCES - 1);
  const own = (w) => ['hero', 'character'].includes(w.role);
  let refs = wanted.filter((w) => !own(w) || wanted.filter(own).indexOf(w) < views).slice(0, slots);
  if (scene.refs) {
    // Chosen by hand, one by one.
    refs = scene.refs.map((f) => {
      const u = usesOf(project).find((x) => x.pictures.includes(f) && !x.person);
      return u && { role: u === star ? 'character' : u.type === 'character' ? 'other' : u.type === 'style' ? null : 'thing', name: u.name, description: u.description, file: f, by: 'you', ...(staysSame(u) && { same: true }), ...(staysFlat(u) && { flat: true }) };
    }).filter((r) => r?.role).slice(0, slots);
    if (shown && mustRedraw(project)) refs = [wanted[0], ...refs].slice(0, slots);
  }
  // The character comes first, and several views of one stand next to each other.
  const order = ['hero', 'character', 'guide', 'thing', 'other'];
  refs = placeRefs([...refs].sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role)), limit, 2);
  const left = wanted.filter((w) => !refs.some((r) => r.file === w.file)).map(({ name, file: f, spare }) => ({ name, file: f, why: scene.refs ? 'You chose others for this scene.' : spare && wanted.filter(own).length > views ? 'Several pictures of one character can turn into two characters.' : spare ? 'Another view of the same character. There is no room for more.' : 'There is no room for more pictures in this scene.' }));
  if (moved) for (const u of named.filter((x) => x.type === 'vehicle')) left.push({ name: u.name, file: u.pictures[0], why: 'It is in the approved place already. Shown twice, it is painted twice.' });

  const { pieces, dropped } = scenePieces({ visual: tellAnew(project, visual), first: head === scene, camera, refs, star, nameIn, empty: !place?.checks?.length, uses: project.uses ?? [], whole, laid, closer: moved, oneLook: prepared, noText: NO_TEXT });
  const written = pieces.map((p) => p.text).join(' ');
  return {
    head, place, camera, refs, left, unsized: holds && !laid && !refs.some((r) => r.role === 'guide'), pieces, dropped, written, prompt: scene.prompt || written,
    // How many separate new things the picture may have: the hero, and what is named with it.
    most: scene.prompt ? Infinity : Math.max(1, (shown ? 1 : 0) + refs.filter((r) => r.role === 'other').length + refs.filter((r) => r.role === 'thing' && !holds && !sitsIn(words)).length + (/\bon the (grass|ground|track)\b/.test(words) ? 1 : 0)),
    shown, whole, laid, closer: moved,
  };
}

// ---------- What is missing or won't work ----------
// The model reads 512 word pieces of a prompt. About four letters are one.
export const tooLong = (prompt) => prompt.length > 512 * 4.3;
const THING = /\b(jeep|pick-?up|truck|car|van|bus|buggy|tractor|motorbike|motorcycle|scooter|boat)\b/i;
export async function missingFor(project) {
  const uses = project.uses ?? [];
  const all = project.scenes.map((s) => s.visual).join(' ');
  const list = [];
  const star = heroOf(project);
  if (hasHero(all) && !star && !madeAnew(project).some((u) => u.type === 'character')) list.push('You have no picture of the character, so the app makes one up from words.');
  if (star?.person) list.push(`${star.name} is marked as a real person, so the app redraws them as a made character. If this is a made-up character, add it again without that tick.`);
  if (THING.test(all) && !uses.some((u) => u.type === 'vehicle')) list.push('A vehicle is in the story, but you have no picture of one. It is made up.');
  if (CAN.test(all) && !canOf(project)) list.push('You have no picture of the can, so a red one drawn by the app is used.');
  if (!project.masters?.place && !uses.some((u) => u.type === 'place')) list.push('You have no picture of the environment, so it is made up from words.');
  for (const u of uses) {
    const sizes = await Promise.all(u.pictures.map((f) => (has(project, f) ? sizeOf(file(project, f)) : null)));
    if (sizes.some((v) => v === null)) list.push(`A picture of ${u.name} is missing. Add it again.`);
    else if (Math.max(...sizes.map((v) => Math.min(v.width, v.height))) < 300) list.push(`The pictures of ${u.name} are very small, so details such as the face can get lost. Larger ones work better.`);
  }
  return list;
}
