// What somebody adds to one video: pictures, videos and characters. They are kept in project.assets, with their files in the
// video's own media folder, and are never used in another video.
import fs from 'node:fs';
import path from 'node:path';
import { cleanReference, output, probe, quiet } from './film.js';
import { lookAtPicture } from './look.js';
import { mediaDir } from './shot-files.js';
import { newId } from './storage.js';
import { fingerprint, isDrawn, PERSON_LOOK } from './storyboard.js';
import { FFMPEG, run } from './video.js';

export const KINDS = ['image', 'video', 'character'];
export const MOST = 12;
const STILLS = 4;
const LONGEST = 600;

const fail = (status, message) => Object.assign(new Error(message), { status });
const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// When nobody could check a picture, treat it as a person, to be on the safe side.
const showsPerson = async (file) => (await lookAtPicture(file))?.face !== false;

// ---------- Adding one ----------
// raw: the uploaded file. Makes what the app needs from it in dir, and returns the asset.
export async function makeAsset({ kind, name, description, raw, dir }) {
  const id = newId().slice(0, 8);
  const asset = { id, kind, name: clean(name, 60) || { image: 'Picture', video: 'Video', character: 'Character' }[kind], ...(kind === 'character' && { description: clean(description, 300) }) };
  if (!raw) return asset;
  if (kind !== 'video') {
    asset.file = `asset-${id}.png`;
    await cleanReference(raw, path.join(dir, asset.file));
    asset.person = await showsPerson(path.join(dir, asset.file));
    return asset;
  }
  const { seconds, video } = await probe(raw);
  if (!video || !seconds) throw new Error('no video in this file');
  if (seconds > LONGEST) throw fail(400, 'That video is longer than 10 minutes. Trim it first, then add it again.');
  asset.file = `asset-${id}.mp4`;
  asset.seconds = Math.round(seconds * 10) / 10;
  await run(FFMPEG(), [...quiet, '-i', raw, '-vf', "scale='min(720,iw)':-2", '-map', '0:v:0', '-map', '0:a:0?', '-r', '30', '-pix_fmt', 'yuv420p', '-b:v', '3M', '-c:a', 'aac', '-movflags', '+faststart', '-f', 'mp4', path.join(dir, asset.file)], { timeoutMs: 1800000 });
  asset.cuts = await countCuts(path.join(dir, asset.file));
  asset.stills = [];
  for (let i = 0; i < STILLS; i += 1) {
    const still = `asset-${id}-${i + 1}.png`;
    await run(FFMPEG(), [...quiet, '-ss', ((seconds * (i + 0.5)) / STILLS).toFixed(2), '-i', path.join(dir, asset.file), '-frames:v', '1', path.join(dir, still)]);
    asset.stills.push({ file: still, person: await showsPerson(path.join(dir, still)) });
  }
  return asset;
}
async function countCuts(file) {
  const found = await output(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-i', file, '-an', '-vf', "scale=160:-2,select='gt(scene,0.3)',metadata=print:file=-", '-f', 'null', '-']);
  return (found.match(/pts_time/g) || []).length;
}

// ---------- Changing and removing ----------
const filesOf = (a) => [a.file, a.made?.file, ...(a.stills || []).map((s) => s.file)].filter(Boolean);
export function changeAsset(project, id, { name, description, use }) {
  const asset = project.assets?.find((a) => a.id === id);
  if (!asset) throw fail(404, 'That file no longer exists.');
  if (name !== undefined) asset.name = clean(name, 60) || asset.name;
  if (description !== undefined && asset.kind === 'character') asset.description = clean(description, 300);
  if (use !== undefined && asset.kind !== 'character') {
    const file = use === true ? asset.file : use;
    const shown = asset.kind === 'image' ? asset : asset.stills.find((s) => s.file === file);
    if (use && !shown) throw fail(404, 'That picture no longer exists.');
    // A real person never appears as if filmed.
    if (use && shown.person && !isDrawn(project.options)) throw fail(400, 'There seems to be a person in that picture, so it can\'t set the style of a realistic video. Choose one without people, or add the person as a character.');
    for (const a of project.assets) delete a.use; // one picture sets the style
    if (use) asset.use = file;
  }
  return asset;
}
export function removeAsset(project, id) {
  const asset = project.assets?.find((a) => a.id === id);
  if (!asset) throw fail(404, 'That file no longer exists.');
  for (const file of filesOf(asset)) fs.rmSync(path.join(mediaDir(project.id), file), { force: true });
  project.assets = project.assets.filter((a) => a !== asset);
}
export function copyAssets(assets, from, to) {
  fs.mkdirSync(to, { recursive: true });
  return assets.map((asset) => {
    const { made, ...copy } = asset; // drawn again for the new video's style
    for (const file of filesOf(copy)) fs.copyFileSync(path.join(from, file), path.join(to, file));
    return structuredClone(copy);
  });
}

// ---------- Using them in a picture ----------
const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const named = (text, name) => new RegExp(`(^|[^\\p{L}\\p{N}])${escaped(name)}($|[^\\p{L}\\p{N}])`, 'iu').test(text);
const inShot = (project, scene) => (project.assets || []).filter((a) => a.kind === 'character' && named(scene.visual, a.name));

// A photo of a real person is redrawn once as a made character, in the style of the video or as an animated film.
const madeLook = (options) => (isDrawn(options) ? options.look : PERSON_LOOK);
const madeKey = (asset, options) => fingerprint('character 1', asset.file, madeLook(options));
const pictureOf = (asset, options) => (!asset.person ? asset.file : asset.made?.key === madeKey(asset, options) ? asset.made.file : null);
export const toRedraw = (project, scene) => inShot(project, scene).find((a) => a.file && !pictureOf(a, project.options));
export const redrawOptions = (options) => ({ ...options, look: madeLook(options), person: true });
export function setRedrawn(project, id, file, options) {
  const asset = project.assets?.find((a) => a.id === id);
  if (!asset) return fs.rmSync(path.join(mediaDir(project.id), file), { force: true });
  if (asset.made) fs.rmSync(path.join(mediaDir(project.id), asset.made.file), { force: true });
  asset.made = { file, key: madeKey(asset, options) };
  return asset;
}

const styleOf = (project) => {
  const asset = project.assets?.find((a) => a.use);
  if (!asset) return null;
  const { person } = asset.kind === 'image' ? asset : asset.stills.find((s) => s.file === asset.use);
  return person && !isDrawn(project.options) ? null : asset.use;
};
// Changes when a shot has to be drawn again because of what was added. Empty when nothing was, so older pictures stay valid.
export function assetsKey(project, scene) {
  const cast = inShot(project, scene);
  const style = styleOf(project);
  return cast.length || style ? fingerprint(cast.map((a) => [a.name, a.description, a.file, a.person && madeLook(project.options)]), style) : null;
}

// What a picture is copied from: up to two pictures, and a sentence for each. other: { file, says, first }, which comes last,
// when there is room, or first.
export function referencesFor(project, scene, other, limit = 2) {
  const cast = inShot(project, scene);
  const style = styleOf(project);
  const wanted = [
    ...cast.filter((a) => a.file).map((a) => ({
      file: pictureOf(a, project.options),
      says: (n) => `Image ${n} shows ${a.name}. Keep ${a.name} exactly as recognisable as in image ${n}: the same face, hair, colours, markings, clothes and proportions. Leave out the background of image ${n}.`,
    })),
    ...(style ? [{ file: style, says: (n) => `Use image ${n} only as the reference for the art style, the light and the colours. Leave out the people and things in image ${n}.` }] : []),
    ...(other && !other.first ? [other] : []),
  ].filter((r) => r.file);
  if (other?.first) wanted.unshift(other);
  wanted.splice(limit);
  const told = cast.filter((a) => a.description).map((a) => `${a.name}: ${a.description.replace(/[.!]*$/, '.')}`);
  if (!cast.length && !style) return null;
  return {
    files: wanted.map((r) => r.file),
    says: [...wanted.map((r, i) => r.says(i + 1)), ...told, wanted.length ? 'Create a completely new picture with a new camera position:' : ''].filter(Boolean).join(' '),
  };
}
