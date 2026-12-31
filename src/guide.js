// How a movement gets to the video model, for a scene of the scene editor. The app moves simple 3D eyes through the scene's own first picture
// and films that, see scripts/guide_film.py. The video model then follows that film, or it only reads about the movement.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasAddon, megabytes } from './encounter/addons.js';
import { output } from './film.js';
import { narratorPython } from './local.js';
import { findFaces } from './look.js';
import { canRead, fitMotion, FPS, FOLLOWED, needMotion, PARTLY } from './motions.js';
import { workedFor } from './motions-worked.js';
import { FFMPEG } from './video.js';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// followed: what the video model is really shown. suggested: what it only reads.
export const WAYS = {
  depth: { name: 'Follow it by distance', addon: 'depth', film: 'depth', says: 'The video AI is shown how far away everything is in every picture, while the camera moves.', firm: true },
  real: { name: 'Follow a rough 3D film', addon: 'real', film: 'rough', says: 'The video AI is shown your own picture with the movement in it, roughly, and makes it look real.', firm: true },
  words: { name: 'Only say it', addon: null, film: null, says: 'The video AI only reads a description. It does as it likes.', firm: false },
};

// What is really shown to the model and what is only told, in one list for the page.
export function whatIsFollowed(motion, way) {
  const shown = WAYS[way].firm;
  const has = (what) => motion.can.includes(what);
  return [
    { what: 'How the camera goes and turns', how: shown ? 'shown' : 'told' },
    ...(has('steps') || motion.steps ? [{ what: 'The bob of the steps', how: shown ? 'shown' : 'told' }] : []),
    ...(motion.hand || has('hand') ? [{ what: 'Your own hand', how: shown ? 'shown' : 'told' }] : []),
    { what: 'When it speeds up, slows down and rests', how: shown ? 'shown' : 'told' },
    { what: 'What the character does, and the face', how: 'told' },
  ];
}
export const waysHere = (id) => Object.entries(WAYS).map(([way, w]) => ({ id: way, name: w.name, says: w.says, addon: w.addon && { id: w.addon, have: hasAddon(w.addon), megabytes: megabytes(w.addon) }, worked: workedFor(id)[way] ?? null, holds: whatIsFollowed(needMotion(id), way) }));

// Why a scene can't follow a movement right now, or null.
export function whyNotGuide({ id, way }) {
  try { needMotion(id); } catch (err) { return err.message; }
  const w = WAYS[way];
  if (!w.film) return null;
  if (!canRead()) return 'The part that draws the movement is missing on this Mac. Paste the install line once more to add it.';
  if (!hasAddon(w.addon)) return `For this, the video AI needs one free file of ${megabytes(w.addon)} MB, once. Fetch it under "Animate something", or choose "Only say it".`;
  return null;
}

// Where somebody stands in a picture, from the face, or null when there is none.
async function figureIn(file) {
  const [faces] = await findFaces([file]).catch(() => [[]]);
  const f = faces?.[0];
  if (!f) return null;
  const x = Math.max(0, f.x - f.w * 0.9);
  const y = Math.max(0, f.y - f.h * 0.6);
  return [x, y, Math.min(1 - x, f.w * 2.8), Math.min(1 - y, f.h * 5)];
}
export async function drawGuide({ picture, guide, frames, width, height, target }) {
  const motion = needMotion(guide.id);
  const { film } = WAYS[guide.way];
  const { eyes, hand } = fitMotion(motion, frames, guide.much);
  const said = await output(narratorPython(), [path.join(here, 'scripts', 'guide_film.py')], JSON.stringify({ picture, width, height, fps: FPS, eyes, horizon: 0.45, figure: await figureIn(picture), hand, ffmpeg: FFMPEG(), rough: film === 'rough' ? target : null, depth: film === 'depth' ? target : null, moments: [] }));
  return JSON.parse(said.trim().split('\n').pop());
}
// For the page: what became of the movement in a clip.
export const verdict = (score) => (score === null || score === undefined ? null : score >= FOLLOWED ? 'followed' : score >= PARTLY ? 'partly' : 'not');
