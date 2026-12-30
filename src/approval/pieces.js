// What a scene of somebody's own files is made of, and what the app does with each file: the original as it came, the copy that it works with, and in
// plain words what is changed. No AI model has any part in such a scene, so nothing in it is painted again. See index.js for the form of a piece.
// Only when somebody has taken a film of the video AI for a scene, see src/animate/along.js, the place and the viewer's body come out of that one. It got none of
// these files, and they lie over it as they are.
//
// Two marks on a file say where it comes from: asset.painted 'ai', a picture that an AI has newly made, and asset.joined { who, in }, each of them
// { profile, asset }, a picture that the app has put together out of two of somebody's own files. Without a mark it is their own file.
import fs from 'node:fs';
import path from 'node:path';
import { cleanScene } from '../../public/composite/plan.js';
import { listProfiles } from '../library.js';
import { currentClip } from '../media.js';
import { ROADSIDE } from '../roadside.js';
import { assetDir, kitDir } from '../shelf.js';
import { mediaDir } from '../shot-files.js';
import { projectDir } from '../storage.js';
import { doneWith, KIND, listed, paintedHere, planNow } from './does.js';

// The kinds of the library, in the five that somebody chooses a way for. A look (style) has none.
export const SORT = { character: 'character', vehicle: 'vehicle', prop: 'prop', place: 'place', style: 'style' };
// The place of the movement test comes with the app, which has had it painted.
const isPainted = (asset) => !!asset.painted || (!asset.from && asset.id === ROADSIDE);

// The file as it came. It lies in the library, locked, and in the video when it is not there any more.
export function originalOf(project, asset, { profiles = listProfiles() } = {}) {
  const mine = profiles.find((p) => p.id === asset.from?.id);
  const there = mine?.assets?.find((a) => a.id === asset.id);
  const kit = kitDir(projectDir(project.id), asset.id);
  const inLibrary = there && (asset.kind === 'picture' || asset.kind === 'sheet' ? there.upright ?? there.original[0].file : there.thumb);
  if (inLibrary && fs.existsSync(path.join(assetDir(mine.id, asset.id), inLibrary))) return { name: asset.from.name, url: `/files/${mine.id}/shelf/${asset.id}/${inLibrary}`, file: path.join(assetDir(mine.id, asset.id), inLibrary), came: there.original[0].name };
  const file = [...(['picture', 'sheet'].includes(asset.kind) ? [asset.original[0].file] : []), asset.thumb].filter(Boolean).find((f) => fs.existsSync(path.join(kit, f)));
  return file ? { name: asset.from?.name ?? asset.name, url: `/files/${project.id}/kit/${asset.id}/${file}`, file: path.join(kit, file), came: asset.original[0].name } : null;
}
// Every file that it was made of: one, or the two that the app has put together. Of a joined one never the joined file, as long as the two are there.
export function originalsOf(project, asset, { profiles = listProfiles() } = {}) {
  const parts = Object.values(asset.joined ?? {}).map(({ profile, asset: id }) => {
    const mine = profiles.find((p) => p.id === profile);
    const there = mine?.assets?.find((a) => a.id === id);
    return there && originalOf(project, { ...there, from: { id: mine.id, name: mine.name, type: mine.type } }, { profiles });
  }).filter(Boolean);
  return parts.length ? parts : [originalOf(project, asset, { profiles })].filter(Boolean);
}
// The copy that the scene shows, when it is another one than the file: without its background, upright, or with colours that look the same everywhere.
function preparedOf(project, asset) {
  const kit = kitDir(projectDir(project.id), asset.id);
  if (asset.kind !== 'picture' || !asset.shown || !fs.existsSync(path.join(kit, asset.shown))) return null;
  const { cut, colours } = asset;
  const says = cut ? 'Only the background was taken away. What is left was not touched.' : colours ? 'The same picture.' : 'The same picture, saved so that every browser can open it.';
  return {
    name: cut ? 'Without its background' : colours ? 'With the same colours everywhere' : 'Turned upright', url: `/files/${project.id}/kit/${asset.id}/${asset.shown}`, file: path.join(kit, asset.shown),
    says: colours ? `${says} Your file was saved for the screen of a Mac or an iPhone. The app keeps the colours that you see there, also in programs that don't know such files.` : says,
  };
}

// The film of the video AI that somebody has taken for a scene, or null: { way, parts, … }. words: what the AI was told for it.
export const filmTaken = (project, scene) => currentClip(project, scene)?.along ?? null;
export const wordsOfFilm = (project, scene) => [...new Set((filmTaken(project, scene)?.parts ?? []).map((p) => p.words))].join('\n\n') || null;
const FILMED = 'In the version that you took, the video AI has filmed';
export function piecesOfFiles(project, scene) {
  const c = cleanScene(scene.composite);
  const plan = planNow(project, scene); // with everything that the list of the viewer brings about
  const film = filmTaken(project, scene);
  const profiles = listProfiles();
  const piece = (asset, more) => {
    const originals = originalsOf(project, asset, { profiles });
    const copy = preparedOf(project, asset);
    return { sort: SORT[asset.from?.type] ?? 'prop', name: asset.from?.name ?? asset.name, way: isPainted(asset) ? 'create' : 'preserve', originals, sent: copy ? [copy] : asset.joined ? [] : originals.map((o) => ({ ...o, says: 'The file itself, unchanged.' })), ...more };
  };
  const back = project.kit?.[c.background.asset];
  const pieces = [];
  if (back) {
    const nearer = (c.background.nearer ?? []).map((n, i) => ({ name: `From another spot, ${i + 1}`, url: `/files/${project.id}/media/${n.file}`, file: path.join(mediaDir(project.id), n.file), says: 'Newly painted by an AI after this place, for the moment in which the viewer comes there.' }));
    const came = (plan.background.nearer ?? []).length - paintedHere(plan).length;
    const place = piece(back, { sort: 'place', made: film || isPainted(back) ? 'generated' : 'imported', says: [
      film && `${FILMED} it along the app's own drawing. None of your files was in what it got.`,
      isPainted(back) ? `This ${KIND[back.kind]} was newly painted by an AI. It is not your picture.` : `Your own ${KIND[back.kind]}, shown as it is.`,
      c.background.zoom > 1.01 ? 'You see a part of it, larger.' : 'You see the part of it that fits an upright video.',
      ['you', 'walk', 'led'].includes(c.camera.kind) && 'Where the view goes beyond its edges, the app carries on its colours and its ground by itself.',
      c.front.length > 0 && `${listed(c.front.map((f) => f.name))} out of the same picture ${c.front.length > 1 ? 'stand' : 'stands'} in front.`,
      nearer.length > 0 && `Where the viewer walks on, ${nearer.length > 1 ? `${nearer.length} more pictures of the same place are used, which an AI has` : 'one more picture of the same place is used, which an AI has'} newly painted after this one.`,
      came > 0 && ['you', 'walk', 'led'].includes(c.camera.kind) && `Where the viewer walks on or turns their head, ${came > 1 ? `${came} more pictures of the same place are used. They came with it, and an AI has painted them too.` : 'one more picture of the same place is used. It came with it, and an AI has painted it too.'}`,
    ].filter(Boolean) });
    pieces.push({ ...place, ...(nearer.length && { made: 'generated', sent: [...place.sent, ...nearer] }) });
  }
  for (const t of c.things) {
    const asset = project.kit?.[t.asset];
    if (asset) pieces.push(piece(asset, { name: t.name, thing: t.id, made: isPainted(asset) ? 'generated' : 'composited', says: [...doneWith(plan, c, plan.things.find((x) => x.id === t.id) ?? t, asset, { painted: isPainted(asset) }), ...(film ? ['It lies over the film of the video AI as it is, and goes along with the ground there.'] : [])] }));
  }
  if (c.camera.kind === 'you' || (c.camera.kind === 'led' && c.camera.body !== false)) pieces.push({ sort: 'prop', name: c.you?.car ? 'Your car from inside, your hands and legs' : 'Your hands and legs', way: 'create', made: 'generated', ...(film?.way !== 'c' && { by: 'app' }), says: [film?.way === 'c' ? `${FILMED} them along the app's own drawing. They are not from your pictures.` : 'They come with the app and are drawn in 3D. Their skin and cloth were painted by an AI when the app was made. They are not from your pictures.'], originals: [], sent: [] });
  return pieces;
}
// What somebody has of the same characters and things that this scene doesn't use, and why.
export function leftOfFiles(project, scene) {
  const c = cleanScene(scene.composite);
  const used = new Set([c.background.asset, ...c.things.map((t) => t.asset)].filter(Boolean));
  const profiles = listProfiles();
  const seen = new Set();
  return [...used].flatMap((id) => {
    const asset = project.kit?.[id];
    const mine = profiles.find((p) => p.id === asset?.from?.id);
    if (!mine || seen.has(mine.id)) return [];
    seen.add(mine.id);
    const files = (mine.assets ?? []).filter((a) => !a.away && !used.has(a.id)).map((a) => ({ sort: SORT[mine.type], name: `${mine.name}: ${a.name}`, url: a.thumb ? `/files/${mine.id}/shelf/${a.id}/${a.thumb}` : null, why: 'Another file of the same one is in this scene. You can choose this one there instead.' }));
    const pictures = mine.pictures.map((file, i) => ({ sort: SORT[mine.type], name: `${mine.name}, picture ${i + 1}`, url: `/files/${mine.id}/library/${file}`, why: 'It is a picture for the picture AI. This scene moves your file itself, so no AI needs it.' }));
    return [...files, ...pictures];
  });
}
