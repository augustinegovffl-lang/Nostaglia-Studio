// The first test of movement: the same eight seconds three times. The picture they begin with, the words, the place, the one who stands
// there and what happens are the same. Only how the movement gets to the video model is different:
//   A  the words alone
//   B  a film of how far away everything is, moved along the camera of the reference video
//   C  a rough 3D film with the same camera, and with the viewer's own legs and hands
// The place is a garden made up for this, see scripts/stage_film.py. Of the reference video only the way of its camera is used, as numbers,
// and when its steps and gestures happen. Afterwards every film is measured like the reference, so nobody has to guess what was followed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { measure, clipProblems } from './checks.js';
import { canFollow, clipGraph, CLIP_SIZES, followGraph, framesFor, uploadImage } from './comfy.js';
import { ADDONS, addonFile, bringAddon, hasAddon, megabytes } from './encounter/addons.js';
import { joinPieces } from './encounter/film.js';
import { COLOUR_TAGS, EXACT, fitPicture, lastFrame, output, quiet, videoCodec } from './film.js';
import { narratorPython } from './local.js';
import { canRead, compareWays, FPS, needMotion, readMotion } from './motions.js';
import { keepWorked } from './motions-worked.js';
import * as store from './storage.js';
import { FFMPEG, run as execute } from './video.js';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const MOTION = 'step-down';
export const FRAMES = 193; // 8 seconds
const SIZES = [{ id: 'sharp', ...CLIP_SIZES.sharp }, { id: 'full', ...CLIP_SIZES.full }];
const PIECES = [{ id: 'part-1', from: 0, to: 96, carry: 0 }, { id: 'part-2', from: 88, to: 192, carry: 9 }];
const SEED = 4100;
const START = path.join(here, 'public', 'motion', 'garden-start.jpg');
const DRAWN = 'garden-3'; // changes when the garden is drawn anew

export const VERSIONS = {
  a: { letter: 'A', name: 'Only words', addon: null, how: 'The video AI gets the first picture and a text that describes the movement.', guide: null },
  b: { letter: 'B', name: 'Depth film with the camera of your video', addon: 'depth', guide: 'depth',
    how: 'The video AI also gets a film of how far away everything is, moved along the camera path that was measured in your reference video. Legs and hands are not in it, because nothing on this Mac can read them out of a video.' },
  c: { letter: 'C', name: 'Hybrid with 3D movement', addon: 'real', guide: 'rough',
    how: 'The video AI also gets a rough 3D film with the same camera path, and with legs and hands of its own that step, stop and wave at the moments seen in your reference video.' },
};

// ---------- The words ----------
export const START_WORDS = [
  'Image 1 is a rough 3D layout of a film frame, seen through the eyes of somebody who is there. Keep its camera, the place and the size of everything in it, and paint it as a real photograph with real materials, sharp and full of fine detail.',
  'The figure in image 1 is only a placeholder. In its place, on the same spot, just as large and in the same pose, stands Moss, a small round creature made of real, thick, green knitted wool, as in a big animation film: a round woollen head and a round woollen body, two small brown felt ears, a small red cap with white dots between the ears, big white eyes with dark pupils, worried brows, a small pink nose, a small closed mouth, an orange knitted scarf, thin green arms, brown felt boots, and a small glowing lantern in one hand.',
  'Around Moss is a real garden in autumn: real, short, dark green grass, a wide heap of real dry maple leaves in orange, red and yellow at the lower left with a shiny red rubber ball with a white stripe lying on it, an old low wall of grey field stones at the back, the trunk of a tree with orange leaves at the left, and a plain brown wooden bench behind Moss at the right edge.',
  'The evening sky is a smooth, warm orange that goes over into soft violet at the top. Low, warm orange light falls in from the right side and rolls over everything it touches, and the shadows are long and soft. No film grain, no blur. A clean, sharp picture without any writing.',
].join(' ');
const WORLD = 'Moss is a three-dimensional animation film character made of thick green wool, with brown felt ears, a small red cap with white dots, big white eyes, an orange scarf and a small glowing lantern. Everything around is real: short dark grass, dry maple leaves, a shiny red ball with a white stripe, an old stone wall, a wooden bench, warm orange evening light with long soft shadows. The camera moves like the head of a real person, with soft starts and soft stops. Sharp and full of fine detail.';
// The same for all three. The add-on of C only begins to work with two words of its own.
const HAPPENS = [
  'A single continuous first-person shot through the eyes of somebody who stands in front of Moss in a garden. For almost two seconds the viewer stands still and looks at Moss. Then the viewer walks past Moss to the left, swings the head down to the left, and steps down with the right foot into a wide heap of dry leaves. The viewer\'s own legs in dark blue jeans, dark shoes and one bare hand come into view, and the leaves fly up.',
  'A single continuous first-person shot through the eyes of somebody who stands in a wide heap of dry leaves and looks down at the own legs in dark blue jeans. For one second nothing moves. Then the right foot rises and comes to rest on a red ball. Then the viewer lifts the head, swings it to the right, and finds Moss beside a wooden bench. Both look at each other for one second without moving. At the very end the viewer\'s own open left hand rises at the left and waves Moss over.',
];
export const filmWords = (id, piece) => `${id === 'c' ? '3DREAL. Make it photorealistic. ' : ''}${HAPPENS[piece]} ${WORLD}`;

// ---------- What is there ----------
export const testDir = () => path.join(store.dataDir(), 'motion-test');
const at = (file) => path.join(testDir(), file);
const FILE = () => at('test.json');
const load = () => store.readJson(FILE(), { versions: {} });
const change = (edit) => { const t = load(); edit(t); store.writeJson(FILE(), t); return t; };
const has = (file) => !!file && fs.existsSync(at(file));
let active = null; // { id, step } while it is made
export const shownIn = (file) => at(path.basename(file));

const url = (file) => (has(file) ? `/files/motion-test/${file}` : null);
export function describeMotionTest() {
  const t = load();
  return {
    running: active && { ...active }, start: url(t.start?.file) ?? '/motion/garden-start.jpg', failed: t.failed ?? null, can: canRead(),
    guides: { rough: url(t.guides?.rough), depth: url(t.guides?.depth) },
    versions: Object.entries(VERSIONS).map(([id, v]) => {
      const made = t.versions[id];
      return {
        id, letter: v.letter, name: v.name, how: v.how, film: url(made?.film), addon: v.addon && { id: v.addon, have: hasAddon(v.addon), megabytes: megabytes(v.addon), does: ADDONS[v.addon].does },
        measured: made?.measured ?? null, size: made?.size ?? null, problems: made?.problems ?? [], motion: made?.motion ?? null, rated: made?.rated ?? {}, limits: LIMITS[id], cost: 0, begun: made && !made.film ? Object.keys(made.pieces ?? {}).length : 0,
      };
    }),
    saved: t.saved ?? null,
  };
}
const LIMITS = {
  a: ['Nothing holds the camera. How far it turns and when is only suggested.', 'The second half begins with the last picture of the first, so what was out of view is made up again.'],
  b: ['Your legs and hands are only suggested, because they are not in the depth film.', 'It needs a free file for the video AI once.', 'Colours and faces are not held by it, only shapes and distances.'],
  c: ['The movements of legs and hands are ours, set to the moments of your video. They were not copied out of it.', 'It needs a free file for the video AI once.', 'Moss looks as the video AI makes it out of a rough figure, so its face can change.'],
};

// ---------- Making it ----------
async function film(job) {
  await output(narratorPython(), [path.join(here, 'scripts', 'stage_film.py')], JSON.stringify({ fps: FPS, ffmpeg: FFMPEG(), view: needMotion(MOTION).view, eyes: eyesOf(), hands: Object.fromEntries(['swing', 'wave'].map((k) => [k, path.join(here, 'public', 'motion', `hand-${k}.webp`)])), ...job }));
}
export function eyesOf(frames = FRAMES) {
  const { path: way } = needMotion(MOTION);
  return Array.from({ length: frames }, (_, i) => way[Math.min(i, way.length - 1)]);
}
async function guides(tell) {
  const names = { rough: `${DRAWN}-rough.mp4`, depth: `${DRAWN}-depth.mp4` };
  if (!Object.values(names).every(has)) {
    tell('Drawing the garden in 3D, along the camera of your video');
    const part = (f) => at(`making-${f}`);
    const { width, height } = SIZES[0];
    await film({ width, height, body: true, rough: part(names.rough) });
    tell('Drawing how far away everything is');
    await film({ width, height, body: false, depth: part(names.depth) });
    for (const f of Object.values(names)) fs.renameSync(part(f), at(f));
  }
  change((t) => { t.guides = names; });
  return names;
}
const pieceOf = async (source, target, { from, to }, { width, height }) => execute(FFMPEG(), [...quiet, '-i', source, '-vf', `select='between(n\\,${from}\\,${to})',setpts=N/${FPS}/TB,scale=${width}:${height}:${EXACT}:in_color_matrix=bt709:out_color_matrix=bt709,format=yuv420p`, '-r', String(FPS), '-an', ...await videoCodec('master'), ...COLOUR_TAGS, target], { timeoutMs: 600000 });

// tools: { generate, follows, check, step(words), patience } out of runs.js, which knows how the AI engine is started and stopped.
// only: one version once more. bring: whether somebody said yes to fetching what is missing, by its size, on the page.
export async function makeMotionTest({ generate, follows, check, step, patience }, { only = null, bring = [] } = {}) {
  const tell = (words) => { check(); step(words); if (active) active.step = words; };
  fs.mkdirSync(testDir(), { recursive: true });
  active = { id: null, step: 'Getting ready' };
  change((t) => { delete t.failed; });
  try {
    for (const id of bring) if (!hasAddon(id)) await bringAddon(id, { check, onProgress: (p) => { active.step = `Fetching the free file that ${ADDONS[id].does}: ${Math.round(p * 100)} of 100`; step(active.step); } });
    await guides(tell);
    if (!has(load().start?.file)) {
      // It comes with the app, painted once by the same FLUX.2 klein out of the rough garden (START_WORDS, seed 4102, 4 steps).
      const file = `start-${Date.now()}.png`;
      await execute(FFMPEG(), [...quiet, '-i', START, '-frames:v', '1', at(file)], { timeoutMs: 60000 });
      change((t) => { t.start = { file, seed: 4102 }; });
    }
    for (const [id, v] of Object.entries(VERSIONS)) {
      if (only && only !== id) continue;
      if (v.addon && !hasAddon(v.addon)) continue;
      if (only !== id && has(load().versions[id]?.film)) continue;
      if (only === id && load().versions[id]?.film) change((t) => { const n = (t.versions[id].tries ?? 1) + 1; t.versions[id] = { tries: n }; });
      active.id = id;
      await makeVersion(id, { generate, follows, check, tell, patience });
    }
  } catch (err) {
    if (!err.stopped) change((t) => { t.failed = { id: active?.id ?? null, says: err.message }; });
    throw err;
  } finally {
    active = null;
  }
}
async function makeVersion(id, { generate, follows, check, tell, patience }) {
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
          await generate(async () => ({ label, job: (job = followGraph({ prompt: filmWords(id, i), seed: seed(i), plan, width: size.width, height: size.height, frames })) }), at(file), { risky: size === SIZES[0] ? patience(frames, size) : null });
        } else {
          if (before) await lastFrame(at(before), first, size);
          await generate(async () => ({ label, job: (job = clipGraph({ prompt: filmWords(id, i), seed: seed(i), image: await uploadImage(first), seconds: 4, quality: size.id })) }), at(file), { risky: size === SIZES[0] ? patience(framesFor(4), size) : null });
        }
        const { seconds, mac } = job.measured;
        change((t) => { t.size = size.id; const mine = (t.versions[id] ??= {}); mine.size = size; mine.tries = tries; (mine.pieces ??= {})[piece.id] = { file, seconds, memory: mac?.most ?? null, swap: mac ? (mac.swapMost ?? 0) - (mac.swapBefore ?? 0) : null, seed: seed(i), prompt: filmWords(id, i) }; });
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
  const film = `version-${id}-${tries}.mp4`;
  const raw = at(`raw-${film}`);
  await joinPieces(pieces.map((p) => ({ ...p, file: at(made[p.id].file) })), raw);
  await execute(FFMPEG(), [...quiet, '-i', raw, '-an', '-vf', `scale=out_color_matrix=bt709:out_range=tv:${EXACT},format=yuv420p`, ...await videoCodec('master'), ...COLOUR_TAGS, '-movflags', '+faststart', at(film)], { timeoutMs: 600000 });
  fs.rmSync(raw, { force: true });
  tell(`Version ${v.letter}: measuring how it really moves`);
  const [motion, seen] = [await lookAt(id, at(film)), await measure(at(film)).catch(() => null)];
  const all = Object.values(made);
  const memory = Math.max(...all.map((p) => p.memory ?? 0));
  change((t) => Object.assign(t.versions[id], { film, motion, problems: seen ? clipProblems(seen, { seconds: 8 }) : [], measured: { seconds: all.reduce((n, p) => n + p.seconds, 0), memory: memory || null, swap: Math.max(...all.map((p) => p.swap ?? 0)), at: new Date().toISOString() } }));
  if (motion) keepWorked({ clip: film, motion: MOTION, way: { a: 'words', b: 'depth', c: 'real' }[id], score: motion.score, seed: seed(0) });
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
