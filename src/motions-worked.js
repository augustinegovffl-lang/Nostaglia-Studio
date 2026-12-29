// Which movements this Mac's video model really followed, and in which way, so the next clip begins with what worked.
import path from 'node:path';
import * as store from './storage.js';

const mean = (list) => list.reduce((n, v) => n + v, 0) / Math.max(1, list.length);
const round = (v, by) => Math.round(v * by) / by;
// How well clips really followed a movement, for every way: [{ motion, way, score, much, seed, at, liked }]. So the next clip begins with
// what worked on this Mac.
const WORKED = () => path.join(store.dataDir(), 'motions-worked.json');
export const allWorked = () => store.readJson(WORKED(), []);
export function keepWorked(entry) {
  const all = allWorked().filter((x) => x.clip !== entry.clip);
  store.writeJson(WORKED(), [...all, { ...entry, at: new Date().toISOString() }].slice(-400));
}
export function workedFor(id) {
  const all = allWorked().filter((x) => x.motion === id && Number.isFinite(x.score));
  return Object.fromEntries([...new Set(all.map((x) => x.way))].map((way) => { const some = all.filter((x) => x.way === way); return [way, { times: some.length, score: round(mean(some.map((x) => x.score)), 100), liked: some.filter((x) => x.liked).length }]; }));
}

