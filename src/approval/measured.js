// What was measured when something new was made out of somebody's own pictures, so that clear differences stand beside both pictures before their yes. It is
// done once, right after it was made, and stays with that very picture:
//   project.approval.measured[file] = [{ asset, name, state, text }, ...]     state: 'same', 'changed', or 'unsure' where it can't be told
// Nothing here decides for them, and no AI model has a part in it. There are two measures:
//   profile.js           for whoever was drawn once more and stands alone: their colours, their proportions, and whether they are flat or shaded
//   ../sight/beside.js   for whoever is in a scene: whether the lines and colours of their picture are found there again
import fs from 'node:fs';
import path from 'node:path';
import { mediaDir } from '../shot-files.js';
import { compareLooks, numbersOf } from './profile.js';

const nameOf = (file) => path.basename(file);
export const measuredOf = (project, file) => project.approval?.measured?.[nameOf(file ?? '')] ?? [];

// Which one of two counts when the same thing was looked at twice: a difference is never hidden by another picture in which all is well.
const WORSE = { unsure: 0, same: 1, changed: 2 };
const merge = (rows) => [...rows.reduce((all, r) => { const had = all.get(r.asset ?? r.name); return !had || WORSE[r.state] > WORSE[had.state] ? all.set(r.asset ?? r.name, r) : all; }, new Map()).values()];
const brief = ({ asset, name, state, text }) => ({ ...(asset && { asset }), name, state, text });

async function rowsFor(project, ask, beside) {
  const { file, at = 0, more = [] } = ask.result;
  if (ask.about === 'redraw') {
    const [mine] = ask.originals;
    if (!ask.mine || !mine?.file) return null;
    const rows = compareLooks(await numbersOf(mine.file), await numbersOf(file), { name: ask.name, way: 'adapt', sort: ask.sort });
    return rows.map(({ state, text }) => ({ asset: ask.asset, name: ask.name, state: state === 'wanted' ? 'same' : state, text }));
  }
  if (ask.about !== 'look' || !beside) return null;
  if (ask.made === 'composited') {
    const scene = project.scenes.find((s) => s.id === ask.scene);
    const all = [];
    for (const p of [{ file, at }, ...more]) all.push(...await beside.besideScene(project, scene, p.file, p.at) ?? []);
    return merge(all).map(brief);
  }
  // One picture of each of them. Whoever was adapted is held against the picture that they said yes to.
  const originals = ask.originals.filter((o, i, all) => o.asset && o.sort !== 'place' && all.findIndex((x) => x.asset === o.asset) === i).map((o) => ({ asset: o.asset, name: o.who ?? o.name, sort: o.sort, file: o.file }));
  return (originals.length && (await beside.besideOriginals({ file, originals }))?.map(brief)) || null;
}

// Measures whatever waits for a yes and was not measured yet. asks: from asksOf(). Gives { file: rows } to be kept, or null when there is nothing new.
export async function measureAsks(project, asks) {
  const open = asks.filter((a) => a.result?.file && a.result.kind !== 'clip' && !project.approval?.measured?.[nameOf(a.result.file)]);
  if (!open.length) return null;
  const beside = await import('../sight/beside.js').catch((err) => { if (err.code !== 'ERR_MODULE_NOT_FOUND') throw err; return null; });
  const found = {};
  for (const ask of open) {
    try {
      const rows = await rowsFor(project, ask, beside);
      if (rows?.length) found[nameOf(ask.result.file)] = rows;
    } catch (err) {
      console.error(`${ask.name} could not be compared with the original: ${err.message}`); // they see both, and they decide
    }
  }
  return Object.keys(found).length ? found : null;
}
// Changes the project, which the caller saves. What belongs to pictures that are gone is cleared away.
export function keepMeasured(project, found) {
  project.approval ??= {};
  project.approval.measured = { ...Object.fromEntries(Object.entries(project.approval.measured ?? {}).filter(([f]) => fs.existsSync(path.join(mediaDir(project.id), f)))), ...found };
}
// What stood beside the pictures when they said yes stays with that yes.
export function keepWithYes(project, { result, measured }) {
  const file = nameOf(result?.file ?? '');
  const { pictures = {}, looks = {} } = project.approval ?? {};
  const yes = pictures[file] ?? Object.values(looks).find((l) => l.pictures[0]?.file === file) ?? project.assets?.find((a) => a.made?.file === file)?.made ?? (project.star?.file === file ? project.star : null);
  if (yes && measured) yes.measured = measured;
}
