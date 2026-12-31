// Somebody's own files laid over a film that the video AI has made along the app's drawing of the same scene. The video AI was shown that scene without
// anything of theirs (UNDER). What it has never seen, it can't change. Their files are drawn alone, with their shadows (OVER, see draw() in
// public/composite/engine.js), and come over its film exactly as they are. No film follows a drawing exactly, so it is measured how far the ground around every
// file has moved, and the file goes along with that, see scripts/lay_over.py.
//
// The scenes of a film are made like this (along.js), and so is version C of the movement test (src/motion-test.js), so nobody chooses it for something that
// they would not get afterwards.
import { fileURLToPath } from 'node:url';
import { coveredBy } from '../../public/composite/seen.js';
import { EXACT, HANDED, output, quiet, videoCodec } from '../film.js';
import { narratorPython } from '../local.js';
import { FFMPEG, run } from '../video.js';
import { boxOf } from './knows.js';

export const [UNDER, OVER] = ['you', 'files'];
export const FOLLOWS = 0.1; // how well the lines of a film have to be those of the drawing. Films that have nothing to do with it had 0.02 at most, and the real ones of 29 and 30 December 2026 had 0.47 and 0.74
const LAY = fileURLToPath(new URL('../../scripts/lay_over.py', import.meta.url));

// Some pictures of a drawing, in the size that is filmed: what the video AI gets to follow.
export const cutOf = async (source, target, { from, to }, { width, height, fps = 24 }) => run(FFMPEG(), [...quiet, '-i', source, '-vf', `select='between(n\\,${from}\\,${to})',setpts=N/${fps}/TB,scale=${width}:${height}:${EXACT}:${HANDED.scale},format=yuv420p`, '-r', String(fps), '-an', ...await videoCodec('master'), ...HANDED.tags, target], { timeoutMs: 600000 });

// Where a file is in the drawing at each of these times, from 0 to 1: [[left, top, right, bottom] or null, …].
export function boxesOf(plan, id, times) {
  const thing = plan?.things.find((x) => x.id === id);
  return times.map((s) => {
    const t = Math.min(s, plan?.seconds ?? 0);
    const around = thing && boxOf(plan, thing, t);
    const b = around && (coveredBy(plan, thing, t) ?? around);
    return b ? [b.left, b.top, b.right, b.bottom] : null;
  });
}
// Whether the program that measures is there, with all that it takes. It is asked before anything is filmed, and not after half an hour of it.
export async function needLaying() {
  await output(narratorPython(), ['-c', 'import cv2, numpy'], '', undefined, { timeoutMs: 120000 }).catch((err) => {
    console.error(err);
    throw Object.assign(new Error('The part that measures videos is missing on this Mac, or not complete. Paste the install line once more to add it.'), { status: 409, final: true });
  });
}
// Runs the script that measures and lays over. told: { seen } and { laid } after every picture. child(program): it has to end when somebody stops it.
export async function lay(job, { child, told = () => {} } = {}) {
  let rest = '';
  const listen = (program) => { child?.(program); program.stderr?.on('data', (some) => { const lines = (rest + some).split('\n'); rest = lines.pop(); for (const line of lines) if (line.startsWith('{')) { try { told(JSON.parse(line)); } catch { /* a line of the program itself */ } } }); };
  return JSON.parse((await output(narratorPython(), [LAY], JSON.stringify({ ...job, ffmpeg: FFMPEG() }), listen, { timeoutMs: 3600000 })).trim().split('\n').pop());
}
