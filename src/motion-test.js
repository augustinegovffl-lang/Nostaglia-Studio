// The first test of movement: the same eight seconds three times. The picture they begin with, the words, the place, the one who stands
// there and what happens are the same. Only how the movement gets to the video model is different:
//   A  the words alone
//   B  a film of how far away everything is, moved along the camera of the reference video
//   C  a rough 3D film with the same camera, and with the viewer's own legs and hands. The person's files are not in it. They are laid over what comes out,
//      exactly as they are, just like in the scenes of their film, see src/animate/laid.js. So nobody chooses C for something that they wouldn't get there
// The place is a roadside in a red sunset, see roadside.js, with the person's own character, vehicle and thing in it, or with nobody. Of the reference
// video only the way of its camera is used, as numbers. Nothing is filmed before the person has said yes to the first picture, which stands beside
// their originals. Afterwards every film is measured like the reference, so nobody has to guess what was followed.
//
// Whoever has said yes to the opening picture of a film gets another test: the short one. It is the beginning of that film, from exactly that picture on, and the
// viewer looks, gets out, walks and picks something up as in its scenes, see shortOf in public/composite/stories.js. The app draws it first (D). Whoever wants to
// can have it filmed by the video AI along that drawing as well (C), and choose between the two. A and B can't be used for a film, so they are not in it.
import fs from 'node:fs';
import path from 'node:path';
import { piecesFor, wordsAlong } from './animate/along.js';
import { FOLLOWS, lay, needLaying, UNDER } from './animate/laid.js';
import { measure, clipProblems } from './checks.js';
import { canFollow, clipGraph, CLIP_SIZES, followGraph, framesFor, uploadImage } from './comfy.js';
import { ADDONS, addonFile, bringAddon, hasAddon, megabytes } from './encounter/addons.js';
import { joinPieces } from './encounter/film.js';
import { COLOUR_TAGS, EXACT, fitPicture, lastFrame, quiet, videoCodec } from './film.js';
import { listProfiles } from './library.js';
import { canRead, compareWays, FPS, needMotion, readMotion } from './motions.js';
import { keepWorked } from './motions-worked.js';
import { lookKey, staysSaid } from './approval/look.js';
import { originalsOf } from './approval/pieces.js';
import { approvedOpening, createRoadside, createShort, depthFilm, firstPicture, lookOf, ownFilm, placesIn, roughFilm, sceneOf, seenIn, SLOTS, wholeFilm } from './roadside.js';
import { newerPlaces, usualAsset, withNewer } from './composite/film.js';
import { bringInstead } from './composite/meeting.js';
import { layScenes, putUnder } from './composite/sound.js';
import { aboutThing, GAS_CAN, ownThing } from './composite/things.js';
import { besideScene } from './sight/beside.js';
import * as store from './storage.js';
import { TRIES } from './tries.js';
import { FFMPEG, run as execute } from './video.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const MOTION = 'step-down';
export const FRAMES = 193; // 8 seconds
const [wide, high] = (process.env.NOSTALGIA_MOVE_SIZE ?? '').split('x').map(Number); // for the tests
const SIZES = ['sharp', 'full'].map((id) => ({ id, ...(high ? { width: wide, height: high } : CLIP_SIZES[id]) }));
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
    how: 'The video AI also gets a rough 3D film of the place, with the same camera path, and with your own legs, shoes and hands, which walk along with it. It never sees your own files. The app lays them over its film exactly as they are.',
    scenes: 'With it the video AI can film your scenes in the same way, one after the other, and only when you say so.' },
  // This one is no way of the video AI. It stands beside the other three, so that somebody can see and choose how their film looks when none of those is good enough.
  d: { letter: 'D', name: 'Drawn by the app alone', addon: null, guide: null, drawn: true,
    how: 'No video AI. The app draws every picture itself, along the camera path that was measured in your reference video: the place, your own legs, shoes and hands, and your files exactly as they are.',
    scenes: 'With it your scenes stay as the app draws them.' },
};
const DRAWN = 'd';
const ORDER = ['c', 'a', 'b']; // the one that the scenes can use is there first
const orderOf = (t) => (t.short ? ['c'] : ORDER);
// How many pictures a film of the test has, and in which pieces the video AI makes them. It only makes 8k + 1 at a time.
const framesOf = (t, project) => (t.short ? 8 * Math.floor((Math.round(sceneOf(project).composite.seconds * FPS) - 1) / 8) + 1 : FRAMES);
const longOf = ({ from, to }) => to - from + 1;

// ---------- The words ----------
// How somebody's own files are called for the video model, which doesn't know names: as they are described in the library, or only as what they are.
const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '').slice(0, 260);
const CALLED = { vehicle: 'the stranded vehicle', who: 'the driver', thing: 'the gas can' };
// hidden: the video AI doesn't get to see their files, so it isn't told about them either. Whatever is named would be painted, also after a "no".
export function wordsFor(cast = {}, { hidden = false } = {}) {
  const { vehicle, who, thing } = hidden ? {} : cast;
  const main = vehicle ? CALLED.vehicle : who ? CALLED.who : null;
  const both = vehicle && who ? `${CALLED.vehicle} with ${CALLED.who} in it` : main;
  const looks = Object.entries(CALLED).filter(([k]) => !hidden && cast[k] && clean(cast[k].description)).map(([k, name]) => `${name[0].toUpperCase()}${name.slice(1)}: ${clean(cast[k].description)}.`);
  const own = Object.keys(CALLED).filter((k) => !hidden && cast[k] && cast[k].first !== false).map((k) => CALLED[k]);
  const there = [vehicle, who].some((x) => x && x.last !== false); // whether they are in the picture at the end as well
  const world = [
    ...looks,
    ...(hidden ? [] : own.length ? [`${own.join(' and ').replace(/^t/, 'T')} ${own.length > 1 ? 'look' : 'looks'} exactly as in the first picture from beginning to end, with the same shape, the same colours and the same lines.`] : vehicle || who || thing ? [] : ['Nobody else is there, and no vehicle.']),
    ...(vehicle || who ? ['Whoever sits there doesn\'t move at all, doesn\'t speak and keeps the same sad face.'] : []),
    'Everything around is real: dark green grass that moves a little in the wind, a dirt road that goes uphill, rolling hills, and a deep red and orange sunset. The camera moves like the head of a real person, with soft starts and soft stops. Sharp and full of fine detail.',
  ].join(' ');
  return [
    `A single continuous first-person shot through the eyes of somebody who has just got out of a car beside a dirt road at sunset. For one second the viewer stands still and looks ${both ? `at ${both} on the other side` : hidden ? 'across the road' : 'at the empty road'}. Then the viewer walks forward to the left and looks down at the own steps. The viewer's own legs in blue jeans, the dark shoes and the empty hands, which swing along, come into view in the grass.`,
    `A single continuous first-person shot through the eyes of somebody who stands in the grass beside a dirt road at sunset and looks down at the own legs in blue jeans and dark shoes. For a good second hardly anything moves. Then the viewer lifts the head and turns it to the right. ${thing ? `There ${CALLED.thing} stands in the grass` : 'There is only the grass'}${main && there ? `, with ${both} at the left behind it` : ', with the hills behind it'}. The viewer looks at it for two seconds and stands still.`,
  ].map((happens) => `${happens} ${world}`);
}
export const filmWords = (id, piece, cast = {}, hidden = id === 'c' && Object.values(cast).some(Boolean)) => `${id === 'c' ? '3DREAL. Make it photorealistic. ' : ''}${wordsFor(cast, { hidden })[piece]}`;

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
// The opening that somebody has said yes to, and whether the scene of the test was made out of it as it is now. fuel: what they bring there in the film, { name,
// real }, or null when nothing is brought.
function openingNow(t) {
  const opening = approvedOpening();
  if (!opening) return null;
  const fuel = opening.kit[opening.direction.fuel];
  return {
    id: opening.id, title: opening.title, taken: !!t.project && !!t.short && t.from?.id === opening.id && t.from.look === lookKey(opening, opening.scenes[0]),
    fuel: fuel ? { name: fuel.from?.name ?? fuel.name, real: fuel.app === GAS_CAN } : null,
  };
}
// Whether the first picture still shows the scene, and whether somebody has said yes to exactly this one. The short test begins with the opening picture itself, as long
// as nobody has changed the scene. So the yes to that one counts for it too, and nobody is asked the same twice.
function stateOf(t, project, opening = openingNow(t)) {
  const now = project && lookOf(project);
  const fresh = !!now && has(t.start?.file) && t.start.look === now;
  return { fresh, approved: fresh && (t.approved === now || (!!opening?.taken && t.from.made === now)) };
}
// Who can stand there: everybody of that kind in the library who has a file for scenes.
const choices = (type) => listProfiles().filter((p) => p.type === type).map((p) => ({ id: p.id, name: p.name, ready: !!usualAsset(p) }));
// Everything that somebody brought for this scene, as it came. Of somebody who was put into the seat of a vehicle both are shown, not only the vehicle.
function originals(project, t) {
  const profiles = listProfiles();
  return (project?.scenes[0].composite.things ?? []).flatMap((x) => {
    const kit = project.kit[x.asset];
    const slot = Object.keys(SLOTS).find((s) => t.uses?.[s]?.profile === kit.from?.id) ?? null;
    const came = originalsOf(project, kit, { profiles });
    const by = kit.app && aboutThing(kit.app)?.from; // it comes with the app, so its maker is named wherever it is shown
    return came.length ? came.map(({ name, url }) => ({ name, slot, url, ...(by && { by }) })) : [{ name: x.name, slot, url: null, ...(by && { by }) }];
  });
}
const filmsIn = (versions = {}) => Object.entries(VERSIONS).filter(([id]) => has(versions[id]?.film)).map(([id, v]) => ({ letter: v.letter, name: v.name, film: url(versions[id].film) }));
// Somebody has an opening, and a test of it from before there was the short one. That one isn't made yet then, and what was filmed stays below it to be looked at.
const beforeShort = (t, opening) => !!opening && !t.short && (!t.project || !!t.from);
export function describeMotionTest() {
  const all = load();
  const opening = openingNow(all);
  const t = beforeShort(all, opening) ? { ...all, short: {}, project: null, start: null, versions: {}, guides: null, earlier: [...(all.earlier ?? []), { versions: all.versions }] } : all;
  const project = sceneNow(t);
  const order = orderOf(t);
  const versions = Object.entries(VERSIONS).filter(([id]) => order.includes(id) || id === DRAWN).map(([id, v]) => {
    const made = t.versions[id];
    const older = v.guide === 'rough' && made?.film && !made.laid && !!project?.scenes[0].composite.things.length;
    return {
      id, letter: v.letter, name: v.name, how: (t.short && SHORT[id]?.how) || v.how, scenes: v.scenes, film: url(made?.film), addon: v.addon && { id: v.addon, have: hasAddon(v.addon), megabytes: megabytes(v.addon), does: ADDONS[v.addon].does },
      measured: made?.measured ?? null, size: made?.size ?? null, problems: [...(older ? [OLDER] : []), ...(made?.problems ?? [])], laid: made?.laid ?? null, motion: made?.motion ?? null, rated: made?.rated ?? {}, alike: made?.rated?.same ? made.alike ?? null : null, limits: (t.short && SHORT[id]?.limits) || LIMITS[id], // what was measured is only told after somebody has said what they think
      cost: 0, begun: made && !made.film ? Object.keys(made.pieces ?? {}).length : 0, ...(v.drawn && { drawn: true }),
    };
  });
  return {
    running: active && { ...active }, start: url(t.start?.file), opening, ...stateOf(t, project, opening), project: project?.id ?? null,
    short: t.short ? { seconds: project ? Math.round(framesOf(t, project) / FPS) : null, real: !!project && Object.values(project.kit ?? {}).some((a) => a.app === GAS_CAN), better: t.short.better === true } : null,
    slots: Object.entries(SLOTS).map(([id, s]) => ({ id, name: s.name, hint: s.hint, chosen: t.uses?.[id]?.profile ?? null, choices: choices(s.type) })), originals: originals(project, t),
    earlier: [...(t.earlier ?? []).flatMap((e) => filmsIn(e.versions)), ...filmsIn(store.readJson(GARDEN(), {}).versions)],
    failed: t.failed ?? null, can: canRead(),
    guides: { rough: url(t.guides?.rough), depth: url(t.guides?.depth) },
    versions: versions.filter((v) => !v.drawn), drawn: versions.find((v) => v.drawn),
    saved: t.saved ?? null,
  };
}
const ANEW = 'The video AI paints every picture anew, also your own files. How well a face stays the same needs your eyes.';
const LIMITS = {
  a: ['Nothing holds the camera. How far it turns and when is only suggested.', 'The second half begins with the last picture of the first, so what was out of view is made up again.', ANEW],
  b: ['Your legs and hands are only suggested, because they are not in the depth film.', 'It needs a free file for the video AI once.', 'Colours and faces are not held by it, only shapes and distances.', ANEW],
  c: ['The legs and hands are worked out by the app so that they fit the measured camera. They were not copied out of your video.', 'It needs a free file for the video AI once.', 'No film follows a drawing exactly. The app measures how far the ground around your files has moved, and moves them along. Whether they stand firmly on it needs your eyes.'],
  d: ['The legs and hands are worked out by the app so that they fit the measured camera. They were not copied out of your video.', 'The place is made of paintings that the app moves in depth. Nothing new is thought up, so nothing can change on the way, and nothing gets more real than it was painted.'],
};
// What is said about them in the short test, where nobody follows the camera of another video.
const SHORT = {
  c: {
    how: 'The video AI gets the same film as in D, but without your own files, and films the place and your hands anew, so that they look more real. Then the app lays your files over its film exactly as they are.',
    limits: ['The video AI paints every picture of the place anew. In quick turns the grass can get blurry, and the colours can drift a little.', 'No film follows a drawing exactly. The app measures how far the ground around your files has moved, and moves them along. Whether they stand firmly on it needs your eyes.', 'It needs a free file for the video AI once.'],
  },
  d: {
    how: 'No video AI. The app draws every picture itself: the place, your car, your own legs, shoes and hands, and your files exactly as they are.',
    limits: ['The place is made of paintings that the app moves in depth. Nothing new is thought up, so nothing can change on the way, and nothing gets more real than it was painted.'],
  },
};
const OLDER = { id: 'older', what: 'made before your own files were laid over it, so the video AI has painted them anew. Film it again to see them exactly as they are' };

// ---------- Making it ----------
export function eyesOf(frames = FRAMES) {
  const { path: way } = needMotion(MOTION);
  return Array.from({ length: frames }, (_, i) => way[Math.min(i, way.length - 1)]);
}
// The first picture: the scene is put together out of what somebody has chosen, and nothing is filmed yet. Films of an earlier scene are kept.
// opening: true takes the opening that somebody has said yes to, for the short test. real: whether the real gas can that comes with the app is brought there, or their
// own one. The film gets it only when they choose how it is made, see keepMotionTest.
async function canFor({ kit, direction }, real) {
  const mine = kit[direction.fuel];
  if (!mine || (mine.app === GAS_CAN) === real) return null;
  if (!real) return direction.before ?? null;
  const { profile, asset } = await ownThing(GAS_CAN);
  return { profile: profile.id, asset: asset.id };
}
export async function prepareMotionTest({ uses: chosen = null, opening = false, real = false }, { check, step }) {
  const base = opening ? approvedOpening() : null;
  if (opening && !base) throw fail('Say yes to the opening picture first.', 409);
  let uses = base ? null : chosen;
  fs.mkdirSync(testDir(), { recursive: true });
  active = { id: null, step: 'Making the first picture' };
  step(active.step);
  change((t) => { delete t.failed; });
  try {
    const before = load();
    let project = base || uses ? null : sceneNow(before);
    let short = project ? before.short : null;
    if (base) { const fuel = await canFor(base, real); const made = await createShort(base, { fuel }); ({ project, uses } = made); short = { fuel, better: made.better }; }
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
      if (short) t.short = short; else delete t.short;
      if (base) t.from = { id: base.id, look: lookKey(base, base.scenes[0]), made: look }; else if (!short) delete t.from;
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
// What the app draws for B and C, see roadside.js. rough: for C, and nothing of the person's own is in it. first, files: its first picture, and their files for
// laying them over it, or null when the place is empty. depth: for B, so the short test has none.
const DRAWS = 2; // goes up when the app draws them better. 2: whoever looks down gets used to the dark, as in the scenes, so grass, shoes and hands can be seen
async function guides(tell, check, project) {
  const { guides: had, short } = load();
  const own = project.scenes[0].composite.things.length > 0;
  if (had?.draws === DRAWS && [had.rough, ...(short ? [] : [had.depth]), ...(own ? [had.first, had.files] : [])].every(has)) return;
  const stamp = Date.now();
  const name = (end) => `scene-${stamp}-${end}`;
  const names = { rough: name('rough.mp4'), depth: short ? null : name('depth.mp4'), first: own ? name('first.png') : null, files: own ? name('files.mov') : null };
  const part = (f) => at(`making-${f}`);
  const { width, height } = SIZES[0];
  const more = (words) => ({ width, height, check, onProgress: (p) => tell(`${words}: ${Math.round(p * 100)} of 100`) });
  for (const f of fs.readdirSync(testDir())) if (f.startsWith('making-scene-')) fs.rmSync(at(f), { force: true }); // somebody has stopped it in between
  await roughFilm(project, part(names.rough), more(short ? 'Drawing the place without your files' : 'Drawing the place along the camera of your video'));
  if (own) {
    await firstPicture(project, part(names.first), { width, height, check, only: UNDER });
    await ownFilm(project, part(names.files), more('Drawing your own files alone'));
  }
  if (names.depth) await depthFilm(project, part(names.depth), more('Drawing how far away everything is'));
  for (const f of Object.values(names).filter(Boolean)) fs.renameSync(part(f), at(f));
  change((t) => {
    t.guides = { ...names, draws: DRAWS };
    for (const [id, v] of Object.entries(t.versions)) if (VERSIONS[id].guide && !v.film) t.versions[id] = { tries: (v.tries ?? 1) + 1 }; // begun along another drawing
  });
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
    // What the app draws alone takes only a minute or two, so somebody can look at it while the others are filmed. When it doesn't work out, they are filmed all the same.
    if (only === DRAWN || !has(load().versions[DRAWN]?.film)) {
      active.id = DRAWN;
      try { await drawVersion(project, { check, tell }); } catch (err) { if (err.stopped || only === DRAWN) throw err; console.error(err); }
      if (only === DRAWN) return;
      active.id = null;
    }
    for (const id of bring) if (!hasAddon(id)) await bringAddon(id, { check, onProgress: (p) => { active.step = `Fetching the free file that ${ADDONS[id].does}: ${Math.round(p * 100)} of 100`; step(active.step); } });
    await guides(tell, check, project);
    const cast = castOf(project);
    for (const id of orderOf(load())) {
      const v = VERSIONS[id];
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
// The same seconds without the video AI, as large and as smooth as the app draws every scene.
async function drawVersion(project, { check, tell }) {
  const { letter } = VERSIONS[DRAWN];
  const film = `version-${DRAWN}-${Date.now()}.mp4`;
  const began = Date.now();
  const raw = at(`making-${film}`);
  try {
    const { width, height, fps } = await wholeFilm(project, raw, { check, onProgress: (p) => tell(`Version ${letter}: drawing it, ${Math.round(p * 100)} of 100`) });
    if (load().short) await soundUnder(project, raw, { check, tell: () => tell(`Version ${letter}: putting the sound under it`) });
    const seconds = (Date.now() - began) / 1000;
    tell(`Version ${letter}: looking at it once`);
    const seen = await measure(raw).catch(() => null);
    check();
    fs.renameSync(raw, at(film));
    change((t) => { t.versions[DRAWN] = { film, size: { width, height, fps }, problems: seen ? clipProblems(seen, { seconds: framesOf(t, project) / FPS }) : [], measured: { seconds, memory: null, swap: null, at: new Date().toISOString() } }; });
  } finally { fs.rmSync(raw, { force: true }); }
}
// The wind, the door, the steps and whatever else is heard in this scene, as in every scene of a film.
async function soundUnder(project, file, { check, tell }) {
  tell();
  const [sound, whole] = [`${file}.wav`, `${file}-with-sound.mp4`];
  try {
    const heard = await layScenes(project, [sceneOf(project)], sound);
    check();
    await putUnder(file, heard?.file, whole);
    fs.renameSync(whole, file);
  } finally { for (const f of [sound, whole]) fs.rmSync(f, { force: true }); }
}
async function makeVersion(id, { generate, follows, check, tell, patience, cast, project }) {
  const v = VERSIONS[id];
  const { start, guides: g, short } = load();
  const frames = framesOf({ short }, project);
  const tries = load().versions[id]?.tries ?? 1;
  // All three in one size, or the comparison would be about the size. It gets smaller when this Mac can't do the large one.
  let size = SIZES.find((s) => s.id === (load().versions[id]?.size?.id ?? load().size)) ?? SIZES[0];
  const seed = (n) => SEED + 10 * tries + n;
  const over = v.guide === 'rough' && !!g.files; // whether the files of the person are laid over this one
  let astray = 0; // how often a film of it had nothing to do with the drawing
  if (over) await needLaying();
  const pieces = short ? piecesFor(frames) : v.guide ? PIECES : [{ id: 'part-1', from: 0, to: 96, carry: 0 }, { id: 'part-2', from: 96, to: 192, carry: 1 }];
  const making = [];
  for (const [i, piece] of pieces.entries()) {
    const kept = load().versions[id]?.pieces?.[piece.id];
    if (kept && has(kept.file)) continue;
    const before = i ? load().versions[id].pieces[pieces[i - 1].id].file : null;
    const words = short ? wordsAlong(project, sceneOf(project), { from: piece.from / FPS, to: piece.to / FPS }) : over ? filmWords(id, i, cast, true) : filmWords(id, i, cast);
    for (;;) {
      const file = `film-${id}-${piece.id}-${Date.now()}.mp4`;
      const label = `Version ${v.letter}: filming seconds ${Math.round((piece.from + piece.carry) / FPS)} to ${Math.round(piece.to / FPS)}`;
      let job;
      const temporary = [];
      const temp = (name) => { const f = at(`making-${id}-${name}`); temporary.push(f); return f; };
      try {
        const first = temp('first.png');
        await fitPicture(at(over ? g.first : start.file), first, size);
        if (v.guide) {
          const [cut, end] = [temp('guide.mp4'), temp('end.mkv')];
          await pieceOf(at(g[v.guide]), cut, piece, size);
          if (before) await execute(FFMPEG(), [...quiet, '-i', at(before), '-vf', `select='gte(n\\,${longOf(pieces[i - 1]) - piece.carry})',setpts=N/${FPS}/TB`, '-r', String(FPS), '-an', '-c:v', 'ffv1', end]);
          await follows();
          const long = longOf(piece);
          const plan = { loras: [[addonFile(v.addon), 1]], guides: [[cut, 1]], pictures: i ? [] : [[first, 0, 1]], before: before ? end : null, passes: 1 };
          await generate(async () => ({ label, job: (job = followGraph({ prompt: words, seed: seed(i) + 2 * astray, plan, width: size.width, height: size.height, frames: long })) }), at(file), { risky: size === SIZES[0] ? patience(long, size) : null });
          if (over) {
            tell(`Version ${v.letter}: looking whether the film follows the drawing`);
            const { follows: well } = await lay({ film: at(file), guide: cut });
            check();
            if (well < FOLLOWS) {
              fs.rmSync(at(file), { force: true });
              astray += 1;
              if (astray < TRIES) continue;
              change((t) => { t.versions[id] = { tries: tries + 1 }; }); // whoever presses the button once more gets films that begin from other seeds
              throw Object.assign(fail(`The video AI didn't follow the drawing in ${TRIES} tries, so your own files would lie in the wrong places. You can film version ${v.letter} again.`, 409), { final: true });
            }
          }
        } else {
          if (before) await lastFrame(at(before), first, size);
          await generate(async () => ({ label, job: (job = clipGraph({ prompt: words, seed: seed(i), image: await uploadImage(first), seconds: 4, quality: size.id })) }), at(file), { risky: size === SIZES[0] ? patience(framesFor(4), size) : null });
        }
        const { seconds, mac } = job.measured;
        change((t) => { t.size = size.id; const mine = (t.versions[id] ??= {}); mine.size = size; mine.tries = tries; (mine.pieces ??= {})[piece.id] = { file, seconds, memory: mac?.most ?? null, swap: mac ? (mac.swapMost ?? 0) - (mac.swapBefore ?? 0) : null, seed: seed(i) + 2 * astray, prompt: words }; });
        break;
      } catch (err) {
        check();
        if (err.final || size !== SIZES[0] || i) throw err;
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
  const [raw, whole] = [at(`raw-${film}`), at(`whole-${film}`)];
  let laid = null;
  try {
    await joinPieces(pieces.map((p) => ({ ...p, file: at(made[p.id].file) })), raw);
    await execute(FFMPEG(), [...quiet, '-i', raw, '-an', '-vf', `scale=out_color_matrix=bt709:out_range=tv:${EXACT},format=yuv420p`, ...await videoCodec('master'), ...COLOUR_TAGS, '-movflags', '+faststart', over ? whole : at(film)], { timeoutMs: 600000 });
    if (over) {
      check();
      tell(`Version ${v.letter}: laying your own files over it`);
      const { width, height } = size;
      const { follows: well, least, things } = await lay({ film: whole, guide: at(g.rough), layer: at(g.files), things: placesIn(project), base: whole, pace: FPS, width, height, fps: FPS, codec: [...await videoCodec('master'), '-pix_fmt', 'yuv420p'], target: at(film) });
      laid = { follows: well, least, things };
      if (short) await soundUnder(project, at(film), { check, tell: () => tell(`Version ${v.letter}: putting the sound under it`) });
    }
  } finally { for (const f of [raw, whole]) fs.rmSync(f, { force: true }); }
  tell(`Version ${v.letter}: ${short ? 'looking at it once' : 'measuring how it really moves'}`);
  const [motion, seen] = [short ? null : await lookAt(id, at(film)), await measure(at(film)).catch(() => null)]; // the short one follows its drawing, and that was measured already
  const alike = await likeOriginals(project, at(film), frames / FPS);
  const all = Object.values(made);
  const memory = Math.max(...all.map((p) => p.memory ?? 0));
  change((t) => Object.assign(t.versions[id], { film, laid, motion, alike, problems: seen ? clipProblems(seen, { seconds: frames / FPS }) : [], measured: { seconds: all.reduce((n, p) => n + p.seconds, 0), memory: memory || null, swap: Math.max(...all.map((p) => p.swap ?? 0)), at: new Date().toISOString() } }));
  if (motion) keepWorked({ clip: film, motion: MOTION, way: { a: 'words', b: 'depth', c: 'real' }[id], score: motion.score, seed: seed(0) });
}
// Whether the flat pictures of the person still look like themselves in a film: a sentence for each. It is known where every one of them should be in every picture, see
// besideScene in src/sight/beside.js. A 3D file can't be compared like this.
async function likeOriginals(project, file, seconds) {
  const rows = await besideScene(project, sceneOf(project), file, 0, { seconds }).catch((err) => { console.error(err); return null; });
  return rows?.length ? rows.map(({ name, state, text }) => ({ name, state, text })) : null;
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
export async function keepMotionTest(id) {
  const made = load().versions[id];
  if (!has(made?.film)) throw fail('That version is not made yet.', 409);
  const way = { a: 'words', b: 'depth', c: 'real' }[id] ?? null;
  const { short } = load();
  if (short) await bringToFilm(short);
  if (way && !short) keepWorked({ clip: made.film, motion: MOTION, way, score: made.motion?.score ?? null, liked: true, seed: made.pieces['part-1'].seed, size: made.size.id });
  change((t) => { t.saved = { id, way }; });
  return describeMotionTest();
}
// What they have seen in the short test, and said yes to, comes into their film as well, in every scene of it: what is brought there, and the better picture of the
// place. The test begins with the very picture of the opening, so what they have said about that one still counts.
async function bringToFilm({ fuel, better }) {
  const { from } = load();
  const list = better && store.getProject(from.id) ? await newerPlaces(store.getProject(from.id)) : [];
  const film = approvedOpening();
  if (film?.id !== from.id || from.look !== lookKey(film, film.scenes[0])) return; // it is another opening by now, and they haven't seen that one in the test
  if (fuel) bringInstead(film, fuel);
  if (list.length) film.scenes.reduce((change_, s) => () => staysSaid(film, s, change_), () => withNewer(film, list))();
  store.saveProject(film);
  change((t) => { t.from.look = lookKey(film, film.scenes[0]); });
}
export function whyNoMotionTest() {
  if (!canRead()) return 'The part that measures videos is missing on this Mac. Paste the install line once more to add it.';
  return null;
}
export { canFollow };
