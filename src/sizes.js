// How large can this Mac film? The same two seconds are filmed in one size after the other, from the usual one up to the largest one the
// video model was made for. Everything is measured on the way: the time, the memory, how much more there is to see, and whether the
// picture stays steady. It stops before the Mac gets into trouble, and the best size has to prove itself with a clip of normal length.
// Nothing is downloaded, and nothing changes until somebody chooses another size.
import fs from 'node:fs';
import path from 'node:path';
import { measure } from './checks.js';
import { CLIP_SIZES } from './comfy.js';
import { output } from './film.js';
import * as store from './storage.js';
import { FFMPEG } from './video.js';

export const LADDER = ['full', 'crisp', 'sharp', 'fine', 'finest'];
export const SHORT = 2; // seconds
const LONG = 5; // as long as the clips in a video
const GB = 2 ** 30;
const TOO_LONG = 12 * 60; // seconds for one short clip
const PATIENT = 2.6; // how many times as long as in the usual size is still fine for 2 or 3 videos a day
const round = (n, by = 100) => Math.round(n * by) / by;

// ---------- What was found on this Mac ----------
const FILE = () => path.join(store.dataDir(), 'sizes.json');
// { sizes, best, proof, use, at }. use: the size that somebody chose for new videos.
export const sizesHere = () => store.readJson(FILE(), {});
export const keepSizes = (found) => store.writeJson(FILE(), { ...found, use: sizesHere().use ?? null, at: new Date().toISOString() });
// The sizes that somebody can choose: the usual one, and every one that this Mac has proved it can film.
export function provedSizes() {
  const { sizes = [], best, proof } = sizesHere();
  const usual = sizes.find((s) => s.quality === 'full')?.seconds;
  const good = proof && !proof.error && !proof.strained ? sizes.slice(0, sizes.findIndex((s) => s.quality === best) + 1) : [];
  return ['full', ...good.map((s) => s.quality).filter((q) => q !== 'full')].map((id) => ({ id, ...CLIP_SIZES[id], times: round((sizes.find((s) => s.quality === id)?.seconds ?? usual) / usual, 10) || 1 }));
}
export function chooseSize(quality) {
  if (!provedSizes().some((s) => s.id === quality)) throw Object.assign(new Error('This Mac has not proved yet that it can film in this size.'), { status: 400 });
  store.writeJson(FILE(), { ...sizesHere(), use: quality });
}
// What new videos are filmed in, or null for the usual size.
export const sizeForNew = () => { const { use } = sizesHere(); return use && use !== 'full' ? use : null; };

// ---------- Measuring ----------
// How much fine detail is in the pictures: what is left of them when everything smooth is taken away. Every size is looked at as large as
// it is in the finished video, or the numbers could not be compared.
export async function detailIn(file) {
  const lines = await output(FFMPEG(), ['-v', 'error', '-i', file, '-an', '-vf', 'scale=1080:1920:flags=lanczos,format=gray,convolution=0 -1 0 -1 4 -1 0 -1 0:0 -1 0 -1 4 -1 0 -1 0:0 -1 0 -1 4 -1 0 -1 0:0 -1 0 -1 4 -1 0 -1 0,signalstats,metadata=mode=print:key=lavfi.signalstats.YAVG:file=-', '-f', 'null', '-']);
  const all = [...lines.matchAll(/YAVG=([\d.]+(?:e[-+]?\d+)?)/g)].map((m) => Number(m[1]));
  return all.length ? all.reduce((n, v) => n + v, 0) / all.length : 0;
}

// Whether the Mac was in trouble: it ran out of memory and moved a good part of the work to the disk.
export const strained = (mac) => !!mac && ((mac.swapMost ?? 0) - (mac.swapBefore ?? 0) > 1.5 * GB || mac.most > 0.96 * mac.total);
const unsteady = ({ flashes, jumps, drift }) => flashes.length > 0 || jumps.length > 0 || drift.colour > 5 || Math.abs(drift.light) > 25;

// sizes: what was measured, from small to large. Gives the largest one that is worth it, or null.
export function bestOf(sizes) {
  const [usual] = sizes;
  if (!usual?.seconds) return null;
  return sizes.filter((s) => s.seconds && !s.strained && !s.unsteady && s.seconds <= usual.seconds * PATIENT && s.detail >= usual.detail * 0.98).at(-1)?.quality ?? null;
}

// film(quality, seconds, target) films one clip and gives its recipe with what was measured. tell(words), keep(result so far).
// Gives { sizes: [{ quality, width, height, seconds, detail, strained, unsteady, mac, file, error }], best, proof }.
export async function measureSizes({ dir, film, tell, keep, stopped = () => false }) {
  fs.mkdirSync(dir, { recursive: true });
  const found = { sizes: [], best: null, proof: null, short: SHORT };
  const one = async (quality, seconds, file) => {
    const target = path.join(dir, file);
    const { measured } = await film(quality, seconds, target);
    const seen = await measure(target);
    const { mac } = measured;
    return {
      quality, ...CLIP_SIZES[quality], file, seconds: round(measured.seconds, 10), detail: round(await detailIn(target)), mac, strained: strained(mac), unsteady: unsteady(seen),
      seen: { flashes: seen.flashes.length, jumps: seen.jumps.length, light: seen.drift.light, colour: seen.drift.colour },
    };
  };
  // The first clip after a start also loads the model, so it is filmed once without counting.
  tell('Warming up the video model');
  await film('draft', 1, path.join(dir, 'warm.mp4'));
  fs.rmSync(path.join(dir, 'warm.mp4'), { force: true });
  for (const quality of LADDER) {
    const { width, height } = CLIP_SIZES[quality];
    tell(`Filming ${SHORT} seconds in ${width}x${height}, size ${LADDER.indexOf(quality) + 1} of ${LADDER.length}`);
    let result;
    try {
      result = await one(quality, SHORT, `size-${width}.mp4`);
    } catch (err) {
      if (stopped()) throw err;
      found.sizes.push({ quality, width, height, error: err.message });
      keep(found);
      break; // a larger one would fail as well
    }
    found.sizes.push(result);
    found.best = bestOf(found.sizes);
    keep(found);
    if (result.strained || result.seconds > TOO_LONG) break;
  }
  // The best one, once more, as long as the clips in a video are.
  while (found.best && found.best !== 'full') {
    const { width, height } = CLIP_SIZES[found.best];
    tell(`Filming ${LONG} seconds in ${width}x${height}, to be sure`);
    try {
      found.proof = { ...await one(found.best, LONG, `proof-${width}.mp4`), long: LONG };
    } catch (err) {
      if (stopped()) throw err;
      found.proof = { quality: found.best, width, height, long: LONG, error: err.message };
    }
    if (!found.proof.error && !found.proof.strained && !found.proof.unsteady) break;
    // It was too much after all, so the next smaller one has to do.
    Object.assign(found.sizes.find((s) => s.quality === found.best), { tooLong: true });
    found.best = bestOf(found.sizes.filter((s) => !s.tooLong));
    keep(found);
  }
  keep(found);
  return found;
}
