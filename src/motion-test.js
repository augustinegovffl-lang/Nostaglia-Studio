// The first test of movement: the same eight seconds three times. The picture they begin with, the words, the place, the one who stands
// there and what happens are the same. Only how the movement gets to the video model is different:
//   A  the words alone
//   B  a film of how far away everything is, moved along the camera of the reference video
//   C  a rough 3D film with the same camera, and with the viewer's own legs and hands
// The place is a roadside in a red sunset, see roadside.js, with the person's own character, vehicle and thing in it, or with nobody. Of the reference
// video only the way of its camera is used, as numbers. Nothing is filmed before the person has said yes to the first picture, which stands beside
// their originals. Afterwards every film is measured like the reference, so nobody has to guess what was followed.
import fs from 'node:fs';
import path from 'node:path';
import { measure, clipProblems } from './checks.js';
import { canFollow, clipGraph, CLIP_SIZES, followGraph, framesFor, uploadImage } from './comfy.js';
import { ADDONS, addonFile, bringAddon, hasAddon, megabytes } from './encounter/addons.js';
import { joinPieces } from './encounter/film.js';
import { COLOUR_TAGS, EXACT, fitPicture, lastFrame, quiet, videoCodec } from './film.js';
import { listProfiles } from './library.js';
import { canRead, compareWays, FPS, needMotion, readMotion } from './motions.js';
import { keepWorked } from './motions-worked.js';
import { lookKey } from './approval/look.js';
import { approvedOpening, createFromOpening, createRoadside, depthFilm, firstPicture, lookOf, roughFilm, seenIn, SLOTS } from './roadside.js';
import { usualAsset } from './composite/film.js';
import { openings } from '../public/composite/seen.js';
import { kitDir } from './shelf.js';
import { besideOriginals } from './sight/beside.js';
import * as store from './storage.js';
import { FFMPEG, run as execute } from './video.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const MOTION = 'step-down';
export const FRAMES = 193; // 8 seconds
const SIZES = [{ id: 'sharp', ...CLIP_SIZES.sharp }, { id: 'full', ...CLIP_SIZES.full }];
const PIECES = [{ id: 'part-1', from: 0, to: 96, carry: 0 }, { id: 'part-2', from: 88, to: 192, carry: 9 }];
const SEED = 4100;

// scenes: what somebody gets for the scenes of their film when they choose this one, see src/animate/along.js.
export const VERSIONS = {
  a: { letter: 'A', name: 'Only words', addon: null, how: 'The video AI gets the first picture and a text that describes the movement.', guide: null,
    scenes: 'With it your scenes stay as the app draws them. The video AI moves its camera as it likes there, so nobody knows where your files belong in its film.' },
  b: { letter: 'B', name: 'Depth film with the camera of your video', addon: 'depth', guide: 'depth',
    how: 'The video AI also gets a film of how far away everything is, moved along the camera path that was measured in your reference video. Your legs and hands are not in it, because nothing on this Mac can read them out of a video.',
    scenes: 'With it your scenes stay as the app draws them. On open ground everything stays equally far away while you walk, so the video AI can\'t see how fast you go, and your files would slide over its film.' },
  c: { letter: 'C', name: 'Hybrid with 3D movement', addon: 'real', guide: 'rough',
    how: 'The video AI also gets the whole scene as the app draws it: your own files at the roadside, the same camera path, and your own legs, shoes and hands, which walk along with it.',
    scenes: 'With it the video AI can film your scenes too, one after the other, and only when you say so. It never sees your files there. They are laid over its film exactly as they are.' },
};

// ---------- The words ----------
// How somebody's own files are called for the video model, which doesn't know names: as they are described in the library, or only as what they are.
const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '').slice(0, 260);
const CALLED = { vehicle: 'the stranded vehicle', who: 'the driver', thing: 'the gas can' };
export function wordsFor(cast = {}) {
  const { vehicle, who, thing } = cast;
  const main = vehicle ? CALLED.vehicle : who ? CALLED.who : null;
  const both = vehicle && who ? `${CALLED.vehicle} with ${CALLED.who} in it` : main;
  const looks = Object.entries(CALLED).filter(([k]) => cast[k] && clean(cast[k].description)).map(([k, name]) => `${name[0].toUpperCase()}${name.slice(1)}: ${clean(cast[k].description)}.`);
  const own = Object.keys(CALLED).filter((k) => cast[k] && cast[k].first !== false).map((k) => CALLED[k]);
  const there = [vehicle, who].some((x) => x && x.last !== false); // whether they are in the picture at the end as well
  const world = [
    ...looks,
    ...(own.length ? [`${own.join(' and ').replace(/^t/, 'T')} ${own.length > 1 ? 'look' : 'looks'} exactly as in the first picture from beginning to end, with the same shape, the same colours and the same lines.`] : vehicle || who || thing ? [] : ['Nobody else is there, and no vehicle.']),
    ...(vehicle || who ? ['Whoever sits there doesn\'t move at all, doesn\'t speak and keeps the same sad face.'] : []),
    'Everything around is real: dark green grass that moves a little in the wind, a dirt road that goes uphill, rolling hills, and a deep red and orange sunset. The camera moves like the head of a real person, with soft starts and soft stops. Sharp and full of fine detail.',
  ].join(' ');
  return [
    `A single continuous first-person shot through the eyes of somebody who has just got out of a car beside a dirt road at sunset. For one second the viewer stands still and looks ${both ? `at ${both} on the other side` : 'at the empty road'}. Then the viewer walks forward to the left and looks down at the own steps. The viewer's own legs in blue jeans, the dark shoes and the empty hands, which swing along, come into view in the grass.`,
    `A single continuous first-person shot through the eyes of somebody who stands in the grass beside a dirt road at sunset and looks down at the own legs in blue jeans and dark shoes. For a good second hardly anything moves. Then the viewer lifts the head and turns it to the right. ${thing ? `There ${CALLED.thing} stands in the grass` : 'There is only the grass'}${main && there ? `, with ${both} at the left behind it` : ', with the hills behind it'}. The viewer looks at it for two seconds and stands still.`,
  ].map((happens) => `${happens} ${world}`);
}
export const filmWords = (id, piece, cast = {}) => `${id === 'c' ? '3DREAL. Make it photorealistic. ' : ''}${wordsFor(cast)[piece]}`;

// ---------- What is there ----------
export const testDir = () => path.join(store.dataDir(), 'motion-test');
const at = (file) => path.join(testDir(), file);
const FILE = () => at('roadside.json');
const GARDEN = () => at('test.json'); // the test before this one, in a garden. What was filmed there can still be seen.
const load = () => store.readJson(FILE(), { versions: {} });
const change = (edit) => { const t = load(); edit(t); store.writeJson(FILE(), t); return t; };
const has = (file) => !!file && fs.existsSync(at(file));
let active = null; // { id, step } while it is made
export const shownIn = (file) => at(path.basename(file));

const url = (file) => (has(file) ? `/files/motion-test/${file}` : null);
// The scene as it is now. Somebody can change it in the scene builder like any other, and can delete it.
function sceneNow(t = load()) {
  if (!t.project) return null;
  try { return store.getProject(t.project); } catch { return null; }
}
function castOf(project) {
  const { uses } = load();
  const seen = seenIn(project);
  return Object.fromEntries(Object.keys(SLOTS).map((slot) => {
    const from = uses?.[slot]?.profile;
    const thing = from && project.scenes[0].composite.things.find((x) => project.kit[x.asset]?.from?.id === from);
    return [slot, thing ? { description: listProfiles().find((p) => p.id === from)?.description, first: seen.first.includes(thing.asset), last: seen.last.includes(thing.asset) } : null];
  }));
}
// The opening that somebody has said yes to, and whether the scene of the test was made out of it as it is now.
function openingNow(t) {
  const opening = approvedOpening();
  return opening && { id: opening.id, title: opening.title, taken: !!t.project && t.from?.id === opening.id && t.from.look === lookKey(opening, opening.scenes[0]) };
}
const usesIn = ({ kit, direction }) => Object.fromEntries([['vehicle', direction.vehicle], ['thing', direction.fuel]].filter(([, id]) => kit[id]?.from).map(([slot, id]) => [slot, { profile: kit[id].from.id, asset: id }]));
// Whether the first picture still shows the scene, and whether somebody has said yes to exactly this one.
function stateOf(t, project) {
  const now = project && lookOf(project);
  const fresh = !!now && has(t.start?.file) && t.start.look === now;
  return { fresh, approved: fresh && t.approved === now };
}
// Who can stand there: everybody of that kind in the library who has a file for scenes.
const choices = (type) => listProfiles().filter((p) => p.type === type).map((p) => ({ id: p.id, name: p.name, ready: !!usualAsset(p) }));
function originals(project, t) {
  const files = `/files/${project?.id}/kit`;
  return (project?.scenes[0].composite.things ?? []).map((x) => {
    const kit = project.kit[x.asset];
    const p = listProfiles().find((q) => q.id === kit.from?.id);
    const file = kit.kind === 'picture' ? kit.shown ?? kit.whole ?? kit.original[0].file : kit.thumb;
    return { name: x.name, slot: Object.keys(SLOTS).find((s) => t.uses?.[s]?.profile === kit.from?.id) ?? null, url: file ? `${files}/${kit.id}/${file}` : null, pictures: (p?.pictures ?? []).slice(0, 2).map((f) => `/files/${p.id}/library/${f}`) };
  });
}
function gardenFilms() {
  const { versions = {} } = store.readJson(GARDEN(), {});
  return Object.entries(VERSIONS).filter(([id]) => has(versions[id]?.film)).map(([id, v]) => ({ letter: v.letter, name: v.name, film: url(versions[id].film) }));
}
export function describeMotionTest() {
  const t = load();
  const project = sceneNow(t);
  return {
    running: active && { ...active }, start: url(t.start?.file), opening: openingNow(t), ...stateOf(t, project), project: project?.id ?? null,
    slots: Object.entries(SLOTS).map(([id, s]) => ({ id, name: s.name, hint: s.hint, chosen: t.uses?.[id]?.profile ?? null, choices: choices(s.type) })), originals: originals(project, t),
    earlier: [...(t.earlier ?? []).flatMap((e) => Object.entries(e.versions).filter(([, v]) => has(v.film)).map(([id, v]) => ({ letter: VERSIONS[id].letter, name: VERSIONS[id].name, film: url(v.film) }))), ...gardenFilms()],
    failed: t.failed ?? null, can: canRead(),
    guides: { rough: url(t.guides?.rough), depth: url(t.guides?.depth) },
    versions: Object.entries(VERSIONS).map(([id, v]) => {
      const made = t.versions[id];
      return {
        id, letter: v.letter, name: v.name, how: v.how, scenes: v.scenes, film: url(made?.film), addon: v.addon && { id: v.addon, have: hasAddon(v.addon), megabytes: megabytes(v.addon), does: ADDONS[v.addon].does },
        measured: made?.measured ?? null, size: made?.size ?? null, problems: made?.problems ?? [], motion: made?.motion ?? null, rated: made?.rated ?? {}, alike: made?.rated?.same ? made.alike ?? null : null, limits: LIMITS[id], // what was measured is only told after somebody has said what they think
        cost: 0, begun: made && !made.film ? Object.keys(made.pieces ?? {}).length : 0,
      };
    }),
    saved: t.saved ?? null,
  };
}
const LIMITS = {
  a: ['Nothing holds the camera. How far it turns and when is only suggested.', 'The second half begins with the last picture of the first, so what was out of view is made up again.'],
  b: ['Your legs and hands are only suggested, because they are not in the depth film.', 'It needs a free file for the video AI once.', 'Colours and faces are not held by it, only shapes and distances.'],
  c: ['The legs and hands are worked out by the app so that they fit the measured camera. They were not copied out of your video.', 'It needs a free file for the video AI once.', 'The video AI paints every picture anew, also your own files. How well a face stays the same needs your eyes.'],
};

// ---------- Making it ----------
export function eyesOf(frames = FRAMES) {
  const { path: way } = needMotion(MOTION);
  return Array.from({ length: frames }, (_, i) => way[Math.min(i, way.length - 1)]);
}
// The first picture: the scene is put together out of what somebody has chosen, and nothing is filmed yet. Films of an earlier scene are kept.
// opening: true takes the scene of the opening that somebody has said yes to.
export async function prepareMotionTest({ uses: chosen = null, opening = false }, { check, step }) {
  const base = opening ? approvedOpening() : null;
  if (opening && !base) throw fail('Say yes to the opening picture first.', 409);
  const uses = base ? usesIn(base) : chosen;
  fs.mkdirSync(testDir(), { recursive: true });
  active = { id: null, step: 'Making the first picture' };
  step(active.step);
  change((t) => { delete t.failed; });
  try {
    const before = load();
    let project = uses ? null : sceneNow(before);
    if (base) project = await createFromOpening(base, { eyes: eyesOf() });
    if (!project) project = await createRoadside({ uses: uses ?? before.uses ?? {}, eyes: eyesOf() });
    const file = `start-${Date.now()}.png`;
    try {
      await firstPicture(project, at(file), { ...SIZES[0], check });
    } catch (err) {
      if (project.id !== before.project) store.deleteProject(project.id);
      throw err;
    }
    const look = lookOf(project);
    change((t) => {
      if (t.start?.look !== look && Object.keys(t.versions).length) { (t.earlier ??= []).push({ at: new Date().toISOString(), start: t.start, versions: t.versions }); t.versions = {}; delete t.guides; delete t.saved; }
      if (t.start?.look !== look) delete t.approved;
      Object.assign(t, { project: project.id, uses: uses ?? t.uses ?? {}, start: { file, look } });
      if (base) t.from = { id: base.id, look: lookKey(base, base.scenes[0]) }; else if (uses) delete t.from;
    });
    // The scene before this one is only thrown away when nothing was ever filmed in it and nobody has changed it.
    const old = before.project !== project.id && !Object.keys(before.versions).length && before.start && sceneNow(before);
    if (old && lookOf(old) === before.start.look) store.deleteProject(old.id);
  } catch (err) {
    if (!err.stopped) change((t) => { t.failed = { id: null, says: err.message }; });
    throw err;
  } finally {
    active = null;
  }
}
export function approveMotionTest() {
  const t = load();
  if (!stateOf(t, sceneNow(t)).fresh) throw fail('The scene has changed since that picture was made. Look at the new first picture before.', 409);
  change((x) => { x.approved = x.start.look; });
  return describeMotionTest();
}
async function guides(tell, check, project) {
  const had = load().guides;
  if (had && has(had.rough) && has(had.depth)) return;
  const names = { rough: `scene-${Date.now()}-rough.mp4`, depth: `scene-${Date.now()}-depth.mp4` };
  const part = (f) => at(`making-${f}`);
  const { width, height } = SIZES[0];
  const more = (words) => ({ width, height, check, onProgress: (p) => tell(`${words}: ${Math.round(p * 100)} of 100`) });
  await roughFilm(project, part(names.rough), more('Drawing the scene along the camera of your video'));
  await depthFilm(project, part(names.depth), more('Drawing how far away everything is'));
  for (const f of Object.values(names)) fs.renameSync(part(f), at(f));
  change((t) => { t.guides = names; });
}
const pieceOf = async (source, target, { from, to }, { width, height }) => execute(FFMPEG(), [...quiet, '-i', source, '-vf', `select='between(n\\,${from}\\,${to})',setpts=N/${FPS}/TB,scale=${width}:${height}:${EXACT}:in_color_matrix=bt709:out_color_matrix=bt709,format=yuv420p`, '-r', String(FPS), '-an', ...await videoCodec('master'), ...COLOUR_TAGS, target], { timeoutMs: 600000 });

// tools: { generate, follows, check, step(words), patience } out of runs.js, which knows how the AI engine is started and stopped.
// only: one version once more. bring: whether somebody said yes to fetching what is missing, by its size, on the page.
export async function makeMotionTest({ generate, follows, check, step, patience }, { only = null, bring = [] } = {}) {
  const tell = (words) => { check(); step(words); if (active) active.step = words; };
  const project = sceneNow();
  if (!stateOf(load(), project).approved) throw fail('Say yes to the first picture before anything is filmed.', 409);
  fs.mkdirSync(testDir(), { recursive: true });
  active = { id: null, step: 'Getting ready' };
  change((t) => { delete t.failed; });
  try {
    for (const id of bring) if (!hasAddon(id)) await bringAddon(id, { check, onProgress: (p) => { active.step = `Fetching the free file that ${ADDONS[id].does}: ${Math.round(p * 100)} of 100`; step(active.step); } });
    await guides(tell, check, project);
    const cast = castOf(project);
    for (const [id, v] of Object.entries(VERSIONS)) {
      if (only && only !== id) continue;
      if (v.addon && !hasAddon(v.addon)) continue;
      if (only !== id && has(load().versions[id]?.film)) continue;
      if (only === id && load().versions[id]?.film) change((t) => { const n = (t.versions[id].tries ?? 1) + 1; t.versions[id] = { tries: n }; });
      active.id = id;
      await makeVersion(id, { generate, follows, check, tell, patience, cast, project });
    }
  } catch (err) {
    if (!err.stopped) change((t) => { t.failed = { id: active?.id ?? null, says: err.message }; });
    throw err;
  } finally {
    active = null;
  }
}
async function makeVersion(id, { generate, follows, check, tell, patience, cast, project }) {
  const v = VERSIONS[id];
  const { start, guides: g } = load();
  const tries = load().versions[id]?.tries ?? 1;
  // All three in one size, or the comparison would be about the size. It gets smaller when this Mac can't do the large one.
  let size = SIZES.find((s) => s.id === (load().versions[id]?.size?.id ?? load().size)) ?? SIZES[0];
  const seed = (n) => SEED + 10 * tries + n;
  const pieces = v.guide ? PIECES : [{ id: 'part-1', from: 0, to: 96, carry: 0 }, { id: 'part-2', from: 96, to: 192, carry: 1 }];
  const making = [];
  for (const [i, piece] of pieces.entries()) {
    const kept = load().versions[id]?.pieces?.[piece.id];
    if (kept && has(kept.file)) continue;
    const before = i ? load().versions[id].pieces[pieces[i - 1].id].file : null;
    for (;;) {
      const file = `film-${id}-${piece.id}-${Date.now()}.mp4`;
      const label = `Version ${v.letter}: filming seconds ${i * 4} to ${i * 4 + 4}`;
      let job;
      const temporary = [];
      const temp = (name) => { const f = at(`making-${id}-${name}`); temporary.push(f); return f; };
      try {
        const first = temp('first.png');
        await fitPicture(at(start.file), first, size);
        if (v.guide) {
          const [cut, end] = [temp('guide.mp4'), temp('end.mkv')];
          await pieceOf(at(g[v.guide]), cut, piece, size);
          if (before) await execute(FFMPEG(), [...quiet, '-i', at(before), '-vf', `select='gte(n\\,${97 - piece.carry})',setpts=N/${FPS}/TB`, '-r', String(FPS), '-an', '-c:v', 'ffv1', end]);
          await follows();
          const frames = piece.to - piece.from + 1;
          const plan = { loras: [[addonFile(v.addon), 1]], guides: [[cut, 1]], pictures: i ? [] : [[first, 0, 1]], before: before ? end : null, passes: 1 };
          await generate(async () => ({ label, job: (job = followGraph({ prompt: filmWords(id, i, cast), seed: seed(i), plan, width: size.width, height: size.height, frames })) }), at(file), { risky: size === SIZES[0] ? patience(frames, size) : null });
        } else {
          if (before) await lastFrame(at(before), first, size);
          await generate(async () => ({ label, job: (job = clipGraph({ prompt: filmWords(id, i, cast), seed: seed(i), image: await uploadImage(first), seconds: 4, quality: size.id })) }), at(file), { risky: size === SIZES[0] ? patience(framesFor(4), size) : null });
        }
        const { seconds, mac } = job.measured;
        change((t) => { t.size = size.id; const mine = (t.versions[id] ??= {}); mine.size = size; mine.tries = tries; (mine.pieces ??= {})[piece.id] = { file, seconds, memory: mac?.most ?? null, swap: mac ? (mac.swapMost ?? 0) - (mac.swapBefore ?? 0) : null, seed: seed(i), prompt: filmWords(id, i, cast) }; });
        break;
      } catch (err) {
        check();
        if (size !== SIZES[0] || i) throw err;
        console.error(err);
        size = SIZES[1]; // too large for this Mac
      } finally {
        for (const f of temporary) fs.rmSync(f, { force: true });
      }
    }
    making.push(piece.id);
  }
  tell(`Version ${v.letter}: joining it`);
  const { pieces: made } = load().versions[id];
  const film = `version-${id}-${tries}-${Date.now()}.mp4`;
  const raw = at(`raw-${film}`);
  await joinPieces(pieces.map((p) => ({ ...p, file: at(made[p.id].file) })), raw);
  await execute(FFMPEG(), [...quiet, '-i', raw, '-an', '-vf', `scale=out_color_matrix=bt709:out_range=tv:${EXACT},format=yuv420p`, ...await videoCodec('master'), ...COLOUR_TAGS, '-movflags', '+faststart', at(film)], { timeoutMs: 600000 });
  fs.rmSync(raw, { force: true });
  tell(`Version ${v.letter}: measuring how it really moves`);
  const [motion, seen] = [await lookAt(id, at(film)), await measure(at(film)).catch(() => null)];
  const alike = await likeOriginals(project, at(film));
  const all = Object.values(made);
  const memory = Math.max(...all.map((p) => p.memory ?? 0));
  change((t) => Object.assign(t.versions[id], { film, motion, alike, problems: seen ? clipProblems(seen, { seconds: 8 }) : [], measured: { seconds: all.reduce((n, p) => n + p.seconds, 0), memory: memory || null, swap: Math.max(...all.map((p) => p.swap ?? 0)), at: new Date().toISOString() } }));
  if (motion) keepWorked({ clip: film, motion: MOTION, way: { a: 'words', b: 'depth', c: 'real' }[id], score: motion.score, seed: seed(0) });
}
// Whether the flat pictures of the person still look like themselves in a film: a sentence for each. It is the same for all three ways, although the app
// would know more about C. A 3D file can't be compared like this.
async function likeOriginals(project, file) {
  const { composite } = project.scenes[0];
  const originals = composite.things.flatMap(({ asset, name }) => {
    const kit = project.kit[asset];
    const picture = kit?.kind === 'picture' && (kit.shown ?? kit.whole ?? kit.original[0].file);
    return picture ? [{ asset, name, sort: kit.from?.type, file: path.join(kitDir(store.projectDir(project.id), kit.id), picture), eyes: openings(kit) }] : [];
  });
  if (!originals.length) return null;
  const rows = await besideOriginals({ file, seconds: FRAMES / FPS, originals }).catch((err) => { console.error(err); return null; });
  return rows && rows.map(({ name, state, text }) => ({ name, state, text }));
}
async function lookAt(id, file) {
  if (!canRead()) return null;
  const read = await readMotion(file, { track: true, faces: false }).catch((err) => { console.error(err); return null; });
  return read && compareWays(eyesOf(), read, { guided: id !== 'a' });
}

// ---------- What somebody says about it ----------
const RATE = ['looks', 'same', 'moves'];
export function rateMotionTest(id, { what, stars }) {
  if (!Object.hasOwn(VERSIONS, id) || !RATE.includes(what) || !(Number.isInteger(stars) && stars >= 1 && stars <= 5)) throw fail('Give one to five stars.');
  if (!has(load().versions[id]?.film)) throw fail('That version is not made yet.', 409);
  change((t) => { (t.versions[id].rated ??= {})[what] = stars; });
  return describeMotionTest();
}
// How this movement is filmed from now on: with what this version did.
export function keepMotionTest(id) {
  const made = load().versions[id];
  if (!has(made?.film)) throw fail('That version is not made yet.', 409);
  const way = { a: 'words', b: 'depth', c: 'real' }[id];
  keepWorked({ clip: made.film, motion: MOTION, way, score: made.motion?.score ?? null, liked: true, seed: made.pieces['part-1'].seed, size: made.size.id });
  change((t) => { t.saved = { id, way }; });
  return describeMotionTest();
}
export function whyNoMotionTest() {
  if (!canRead()) return 'The part that measures videos is missing on this Mac. Paste the install line once more to add it.';
  return null;
}
export { canFollow };
