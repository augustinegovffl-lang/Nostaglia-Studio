// The scene editor at work: who is in a scene, which pictures a new one is copied from, the person's own starting picture, and
// what is evened out when the clips are joined.
import fs from 'node:fs';
import path from 'node:path';
import { staysFlat } from './approval/ways.js';
import { aroundFlat } from './approval/words.js';
import { heroOf, tellAnew, madeAnew, nameIn, usesOf } from './library.js';
import { isScenes, matchPrompt, calledBy, poseKey, scenePicturePrompt } from './direct.js';
import { cropPicture, meanColour, referenceSheet } from './film.js';
import { addVersion, mediaDir, mediaOf } from './shot-files.js';
import { fingerprint, LOOKS, NO_TEXT } from './storyboard.js';
import { PICTURE } from './comfy.js';
import { CAMERAS } from '../public/scene-words.js';

const VIEWS = 4;
const USES_BASE = ['mine', 'blend'];
export const baseOf = (project, scene) => (USES_BASE.includes(scene.start) ? mediaOf(project, scene.id).base || null : null);

// A photo of a real person is only ever zoomed. The face finder also finds faces of made-up characters, so somebody can say that
// nobody in the picture is real.
export const showsSomebodyReal = (project, scene) => [baseOf(project, scene), scene.end === 'mine' && mediaOf(project, scene.id).goal].some((b) => b?.face && !b.made);

// The main character of a scene, when it is made from words and not from the pictures in the library.
const anewIn = (project, { direct: { who } }) => (who === 'nobody' ? null : madeAnew(project).find((u) => u.type === 'character' && (u.id === who || (!heroOf(project) && !usesOf(project).some((x) => x.id === who)))) ?? null);
// The characters and things in a scene, the main character first: the chosen one, and everything else that its text names.
export function castOf(project, scene) {
  const uses = usesOf(project).filter((u) => !['place', 'style'].includes(u.type));
  const { who } = scene.direct;
  const main = who === 'nobody' || anewIn(project, scene) ? null : uses.find((u) => u.id === who) || heroOf(project);
  const text = `${scene.visual} ${scene.motion}`;
  const others = uses.filter((u) => u !== main && (who !== 'nobody' || u.type !== 'character') && nameIn(u.name).test(text));
  return [main, ...others.filter((u) => u.type === 'character'), ...others.filter((u) => u.type !== 'character')].filter(Boolean).slice(0, VIEWS);
}

export function sceneKey(project, scene) {
  const base = baseOf(project, scene);
  if (scene.start === 'mine') return fingerprint('mine 1', base?.crop);
  const { options: o } = project;
  const cast = castOf(project, scene).map((u) => [u.name, u.description, !!u.person, !!u.drawn, u.size, u.pictures, ...(u.way ? [u.way] : [])]);
  const place = usesOf(project).find((u) => u.type === 'place');
  const anew = madeAnew(project).map((u) => [u.name, u.words]);
  return fingerprint('scene 1', scene.start, scene.visual, poseKey(scene), cast, base?.crop,
    base ? null : [o.lighting, scene.direct.elsewhere ? '' : o.place, o.look, o.style, o.sameLook, place?.pictures, ...(styleOf(project) ? [styleOf(project)] : []), ...(place?.way ? [place.way] : [])], ...(anew.length ? [anew] : []));
}

// The picture that shows the look, when somebody added one.
const styleOf = (project) => usesOf(project).find((u) => u.type === 'style')?.pictures[0];
const at = (project, file) => path.join(mediaDir(project.id), file);

// Up to four small pictures side by side. One character alone is shown from every side; with others, each gets fewer.
async function sheetOf(project, cast) {
  if (!cast.length) return null;
  const spare = VIEWS - cast.length;
  const shown = cast.map((c, i) => ({ ...c, pictures: c.pictures.slice(0, i ? 1 : 1 + spare) }));
  const pictures = shown.flatMap((c) => c.pictures);
  let [file] = pictures;
  if (pictures.length > 1) {
    file = `sheet-${fingerprint(pictures)}.png`;
    if (!fs.existsSync(at(project, file))) await referenceSheet(pictures.map((f) => at(project, f)), at(project, file));
  }
  return { file, of: pictures, cast: shown.map(({ pictures: p, ...c }) => ({ ...c, views: p.length })) };
}

// The flat drawings that stay as they are, by the words that the prompt has for them.
const drawnIn = (sheet, called) => (sheet?.cast ?? []).filter(staysFlat).map((c) => ({ name: called(c.name).toLowerCase(), image: sheet.image }));
// What the picture model gets for a scene: a prompt, and a few pictures (limit). The character always comes from the supplied
// pictures and never from an earlier scene, so it can't change a little more with every scene. gets: what each of the pictures is, [{ name, sort, of }],
// with the files (of) that several of them side by side came from.
export async function scenePicture(project, scene, currentPicture, limit = 2) {
  const { options } = project;
  const base = baseOf(project, scene);
  if (USES_BASE.includes(scene.start) && !base) throw new Error(`Add your own picture to "${scene.title}" first, or let the app make one from your words.`);
  const cast = castOf(project, scene);
  const sheet = await sheetOf(project, cast);
  const called = calledBy(cast, nameIn);
  const says = (text) => called(tellAnew(project, text));
  const from = [];
  const gets = [];
  const add = (file, what) => { gets.push(what); return from.push(file); }; // gives its number in the prompt
  if (base) add(base.crop, { name: 'Your picture', sort: 'place', says: 'Around whoever is put into it, it stays exactly as it is.' });
  if (sheet) sheet.image = add(sheet.file, { name: sheet.cast.map((c) => c.name).join(' and '), sort: sheet.cast[0].type, of: sheet.of });
  let place = null;
  if (!base && !scene.direct.elsewhere && options.sameLook && from.length < 2) {
    const theirs = usesOf(project).find((u) => u.type === 'place');
    const saved = theirs?.pictures[0];
    // The nearest scene before it in the same place that starts from a picture of its own.
    let earlier = null;
    let whose = '';
    for (let i = project.scenes.indexOf(scene) - 1; i >= 0; i -= 1) {
      const s = project.scenes[i];
      const picture = currentPicture(project, s);
      if (picture && s.start !== 'follow') [earlier, whose] = [picture.file, `Scene ${i + 1}, for the same place`];
      if (s.direct.elsewhere) break;
    }
    const file = earlier || saved;
    if (file) place = { image: add(file, { name: whose || theirs.name, sort: 'place' }), saved: !earlier, same: !earlier && theirs.way === 'preserve' };
  }
  const style = !base && from.length < limit && styleOf(project) ? { image: add(styleOf(project), { name: usesOf(project).find((u) => u.type === 'style').name, sort: 'style' }) } : null;
  return { prompt: scenePicturePrompt({ scene, options, style, look: aroundFlat(drawnIn(sheet, called), options.look, LOOKS[options.look].prompt), base: base && 1, sheet, place, says, anew: anewIn(project, scene)?.words, noText: NO_TEXT, flat: base ? drawnIn(sheet, called).map((d) => d.name) : [] }), from, gets, left: leftOut(project, scene, { base, place, style, cast }) };
}

// Whoever or whatever the scene names, and no picture shows it to the model: [{ sort, name, file, why }].
function leftOut(project, scene, { base, place, style, cast }) {
  const { options } = project;
  const uses = usesOf(project);
  const text = `${scene.visual} ${scene.motion}`;
  const left = [];
  for (const u of uses.filter((x) => !['place', 'style'].includes(x.type) && x.pictures[0] && !cast.includes(x) && (scene.direct.who !== 'nobody' || x.type !== 'character') && nameIn(x.name).test(text))) left.push({ sort: u.type, name: u.name, file: u.pictures[0], why: `The AI copies at most ${VIEWS} characters and things in one scene.` });
  const land = uses.find((u) => u.type === 'place' && u.pictures[0]);
  const wanted = land && !base && !scene.direct.elsewhere && options.sameLook;
  if (wanted && !place) left.push({ sort: 'place', name: land.name, file: land.pictures[0], why: 'The AI engine that is open takes only two pictures at once.' });
  if (!base && styleOf(project) && !style) left.push({ sort: 'style', name: uses.find((u) => u.type === 'style').name, file: styleOf(project), why: 'The AI engine takes only so many pictures at once, and those of the character and of the place come first.' });
  return left;
}

// The current picture once more, with the character as it is in the supplied pictures.
export async function matchedPicture(project, scene, current) {
  const [main] = castOf(project, scene);
  if (main?.type !== 'character') throw new Error('Add the character to this video first.');
  const sheet = await sheetOf(project, [main]);
  return { prompt: matchPrompt(sheet.cast), from: [current.file, sheet.file] };
}

// ---------- The person's own picture ----------
const clamp = (v, least, most, usual) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.min(most, Math.max(least, Number(v))) : usual);
export const cleanFrame = (f = {}) => ({ x: clamp(f.x, 0, 1, 0.5), y: clamp(f.y, 0, 1, 0.5), zoom: clamp(f.zoom, 1, 3, 1) });

// Cuts the tall part out of somebody's picture. Gives the new file's name.
export async function cutBase(projectId, sceneId, whole, frame) {
  const crop = `base-${sceneId.replaceAll('-', '').slice(0, 8)}-${Date.now()}.png`;
  const dir = mediaDir(projectId);
  await cropPicture(path.join(dir, whole), path.join(dir, crop), { ...PICTURE, ...frame });
  return crop;
}
export function setBase(project, scene, base) {
  const m = mediaOf(project, scene.id);
  const old = m.base;
  if (old && old.whole !== base.whole) fs.rmSync(at(project, old.whole), { force: true });
  m.base = base;
  if (!USES_BASE.includes(scene.start)) scene.start = 'mine';
  scene.follows = false;
  useBase(project, scene);
}
// A scene that starts from the picture as it is needs nothing made. The version is a copy, because old versions are cleaned up.
export function useBase(project, scene) {
  const m = mediaOf(project, scene.id);
  const key = sceneKey(project, scene);
  if (scene.start !== 'mine' || !m.base || m.pictures.some((v) => v.key === key)) return;
  const file = m.base.crop.replace(/^base-/, 'picture-own-');
  fs.copyFileSync(at(project, m.base.crop), at(project, file));
  addVersion(project, scene.id, 'picture', { file, own: true, key });
}

// ---------- The same colours in every scene ----------
const MOST = 0.7; // how much of a difference is taken away
// One gain for each colour, from the picture that a scene starts with to the one the first scene in that place starts with. Scenes
// that carry on from each other get the same, so nothing jumps between them. Small, because different things have different colours.
export function evenOut(colours, scenes) {
  let first = null;
  let now = null;
  return scenes.map((scene, i) => {
    if (i && scene.start === 'follow' && !scene.direct.elsewhere) return now;
    if (!first || scene.direct.elsewhere) {
      first = colours[i];
      now = null;
      return now;
    }
    const gains = colours[i].map((v, k) => 1 + (Math.min(1.25, Math.max(0.8, (first[k] + 8) / (v + 8))) - 1) * MOST);
    now = gains.every((g) => Math.abs(g - 1) < 0.02) ? null : gains.map((g) => Math.round(g * 1000) / 1000);
    return now;
  });
}
export async function finishOf(project, pictures) {
  if (!isScenes(project.options)) return [];
  const { even, sway, finish } = project.options;
  const tones = even ? evenOut(await Promise.all(pictures.map((p) => meanColour(at(project, p.file)))), project.scenes) : [];
  return project.scenes.map((s, i) => ({ tone: tones[i] || null, sway, finish, kind: CAMERAS[s.direct.camera].sway }));
}
