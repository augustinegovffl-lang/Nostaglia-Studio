// A scene that the picture AI paints after somebody's own pictures. It copies them as well as it can, but it paints every one of them anew, so what comes
// out is never their picture itself. Before such a picture is animated or used in a finished video it stands beside their originals, and they say yes.
//
// Kept in project.approval.pictures[file]: { said, note, at }, so a yes stays with that very picture, also when another one was tried in between.
//   project.approval.left[id of the scene]: { key, left: [{ sort, name, file, why }], said }, what the engine has no room for, see pausesFor().
import fs from 'node:fs';
import path from 'node:path';
import { broughtInto, pictureOf, styleAsset } from '../assets.js';
import { isScenes } from '../direct.js';
import { heroOf, usedIn } from '../library.js';
import { currentPicture, currentStar, isStill, shotBefore } from '../media.js';
import { baseOf, castOf } from '../scene-maker.js';
import { mediaDir, mediaOf } from '../shot-files.js';
import { fingerprint, isComposite, isDrawn, isFilm, isStage } from '../storyboard.js';
import { madeOf } from '../versions.js';
import { inMedia, orders } from './redraw.js';
import { SORTS, sortOf, wayNow, wayOfUse } from './ways.js';

export const STAR = 'Whoever your video is about'; // what the picture of a star is called on the page
// Whether the picture AI paints the scenes of this video.
export const isPainted = ({ options }) => !isComposite(options) && !isStage(options) && !isFilm(options) && options.kind !== 'own';
const there = (project, file) => !!file && fs.existsSync(path.join(mediaDir(project.id), file));

// What becomes of somebody or something from the library when it doesn't stay as it is. Null: it is told in the usual words, see DONE.
function isMadeInto(u, options) {
  if (wayOfUse(u) !== 'adapt') return null;
  if (u.person) return 'There is a real person in your picture, so a made character is painted after it.';
  if (u.type === 'place') return options.kind === 'nostalgia' ? 'Only the shapes of the land are taken from it. It is painted as real land in the light of the video.' : 'Its shapes, buildings and ground are used, in the style of the video.';
  if (u.type !== 'character') return 'It becomes a real thing of real materials, with the shape and the colours from your picture.';
  return u.drawn ? 'It is painted as a flat drawing with black outlines.' : 'It becomes a three-dimensional figure, as in an animated film. Choose Preserve if it should stay as it is in your picture.';
}

// For the page: the way of one of them, and what that means for it. A picture for the style has none.
export function howUsed(project, u) {
  if (!SORTS.includes(u.type)) return {};
  const how = wayOfUse(u);
  return { how, means: isMadeInto(u, project.options) ?? (how === 'preserve' ? 'Every scene copies your picture in its own style, as closely as the AI can.' : `Your picture stays out. It is made from these words: ${u.words || u.description}`) };
}

// ---------- Whose pictures a scene shows ----------
// Everybody and everything in it that somebody brought a picture of: [{ id, sort, name, way, pictures, drawn, style }]. drawn: what the app has drawn from it,
// which the scene copies instead. style: only its light and colours are used.
export function broughtTo(project, scene) {
  if (!isPainted(project)) return [];
  const { options } = project;
  const list = [];
  const use = (u, more = {}) => list.push({ id: u.id, sort: SORTS.includes(u.type) ? u.type : 'style', name: u.name, way: wayOfUse(u), says: isMadeInto(u, options), pictures: u.pictures.filter((f) => there(project, f)), drawn: null, ...(u.type === 'style' && { style: true }), ...more });
  if (isScenes(options)) {
    const base = baseOf(project, scene);
    if (base) list.push({ id: 'base', sort: 'place', name: 'Your picture', way: 'preserve', pictures: [base.crop], drawn: null });
    if (scene.start === 'mine') return list;
    for (const u of castOf(project, scene)) use(u);
    if (!base) for (const u of project.uses ?? []) if ((u.type === 'place' && !scene.direct.elsewhere && options.sameLook) || u.type === 'style') use(u);
    return list;
  }
  if (options.kind === 'nostalgia') {
    for (const u of usedIn(project, scene)) use(u, u === heroOf(project) && project.parts?.hero && { drawn: project.parts.hero.file });
    return list;
  }
  if (options.kind === 'star' && project.reference) {
    const star = currentStar(project);
    list.push({ id: 'star', sort: 'character', name: 'Your picture', way: project.reference.way ?? (star && star !== project.reference ? 'adapt' : 'preserve'), pictures: [project.reference.file], drawn: star && star !== project.reference ? star.file : null });
  }
  for (const a of broughtInto(project, scene)) { const now = pictureOf(a, options); list.push({ id: a.id, sort: sortOf(a), name: a.name, way: wayNow(a), pictures: [a.file], drawn: now && now !== a.file ? now : null }); }
  const style = styleAsset(project);
  if (style) list.push({ id: style.id, sort: 'style', name: style.name, way: 'preserve', pictures: [style.use], drawn: null, style: true });
  return list;
}

// ---------- The question ----------
const saidTo = (project, file) => project.approval?.pictures?.[file] ?? null;
const inFilm = (project, file) => (project.exports ?? []).some((x) => !x.preview && madeOf(project, x.file)?.scenes.some((s) => s.picture === file));
// A film in one take has its clips with its parts, and the first of them begins with the picture, or with the same one without the viewer's hand.
const inOneShot = (project, { file, without }) => Object.values(project.oneTake?.parts ?? {}).some((p) => (p.versions ?? []).some((v) => v.after && [file, without].includes(v.after)));
// Whatever was filmed or shown in a finished video before there was this question is not asked about any more, and neither is what somebody kept in the review.
const isSettled = (project, scene, picture) => saidTo(project, picture.file)?.said === 'yes' || project.review?.[scene.id]?.state === 'kept'
  || mediaOf(project, scene.id).clips.some((c) => c.picture === picture.file) || inOneShot(project, picture) || inFilm(project, picture.file);
const showsOwn = (project, scene) => broughtTo(project, scene).filter((b) => !b.style);

// The scenes whose picture waits for a yes.
export function openPictures(project) {
  if (!isPainted(project)) return [];
  return (project.scenes ?? []).filter((scene) => {
    const picture = currentPicture(project, scene);
    if (!picture || picture.own || !there(project, picture.file) || orders(project).some((o) => o.scene === scene.id)) return false;
    if (project.options.kind !== 'nostalgia' && shotBefore(project, scene)) return false; // the last moment of the clip before
    return showsOwn(project, scene).length > 0 && !isSettled(project, scene, picture);
  });
}
// Beside a scene stands what it copied. Whoever was drawn once more comes first as they said yes to it, and then the way they came.
export function theirsOf(project, b, most) {
  const all = [...(b.drawn ? [[b.drawn, `${b.name}, drawn and approved`]] : []), ...b.pictures.map((file, i) => [file, i ? `${b.name}, another side` : b.drawn ? `${b.name}, your picture` : b.name])];
  return all.slice(0, b.drawn ? 2 : most).map(([file, name]) => ({ asset: b.id, sort: b.sort, who: b.name, name, ...(file === b.drawn && { made: 'generated' }), ...inMedia(project, file) }));
}
export function askAboutPicture(project, scene) {
  const picture = currentPicture(project, scene);
  const mine = showsOwn(project, scene);
  const last = mediaOf(project, scene.id).pictures.findLast((v) => v.file !== picture.file && ['change', 'again'].includes(saidTo(project, v.file)?.said));
  const n = project.scenes.indexOf(scene) + 1;
  return {
    id: `look-${scene.id}`, about: 'look', sort: 'scene', scene: scene.id, name: scene.title || `Scene ${n}`, made: 'generated',
    says: [`The AI has painted this whole picture anew, with ${mine.length > 1 ? 'your pictures' : 'your picture'} as the example. Nothing in it is your file itself, so compare the face, the shape, the clothes and the colours.`],
    originals: mine.flatMap((b) => theirsOf(project, b, mine.length > 2 ? 1 : 2)),
    result: { ...inMedia(project, picture.file), kind: 'picture' }, words: picture.made?.prompt ?? null,
    pieces: mine.map((b) => pieceOf(project, b)), checks: (picture.checks ?? []).map(({ level, text }) => ({ level, text })),
    ...(last && { before: { said: saidTo(project, last.file).said, ...(saidTo(project, last.file).note && { note: saidTo(project, last.file).note }), ...(there(project, last.file) && { url: inMedia(project, last.file).url }) } }),
    choices: ['yes', 'change', 'again'], moves: !isStill(project, scene),
  };
}
export function answerPicture(project, scene, { answer, note }) {
  const { file } = currentPicture(project, scene);
  project.approval ??= {};
  const kept = Object.entries(project.approval.pictures ?? {}).filter(([f]) => there(project, f));
  project.approval.pictures = { ...Object.fromEntries(kept), [file]: { said: answer, ...(note && { note }), at: new Date().toISOString() } };
  if (answer !== 'yes') project.approval.orders = [...orders(project).filter((o) => o.scene !== scene.id), { scene: scene.id, of: file, ...(answer === 'change' && note && { note }) }];
}

// ---------- What the engine has no room for ----------
// out: what referencesFor in assets.js could not send, as it comes from there. Gives { left, rest }, both with the reason: left is somebody's own, and rest is
// what the app has drawn or painted for its own story, whose words are still there.
export function stayOut(project, out, limit) {
  const why = `The AI engine takes only ${limit > 2 ? 'four' : 'two'} pictures at once, and there are more than that in this scene. Whoever the scene names first comes first, then the place, then the picture for the style.`;
  const list = [];
  const rest = [];
  for (const l of out) {
    const asset = project.assets?.find((a) => a.id === l.asset);
    if (asset?.file) list.push({ sort: l.sort, name: l.name, file: l.sort === 'style' ? l.file : asset.file, why });
    else rest.push({ sort: l.sort, name: l.name, file: l.file, why: `${why} The words still describe it.` });
  }
  const style = styleAsset(project);
  const shown = style && (style.kind === 'image' ? style : style.stills.find((s) => s.file === style.use));
  if (shown?.person && !isDrawn(project.options)) list.push({ sort: 'style', name: style.name, file: style.use, why: 'There seems to be a person in it, and nobody real may set how a realistic video looks. Choose a picture without people for the style.' });
  return { left: list, rest };
}
const keyOf = (left) => fingerprint('left 1', left.map((l) => [l.sort, l.name, l.file]));
// Called right before a scene is painted. left: whoever or whatever of somebody's own would not be sent at all, [{ sort, name, file, why }]. Gives true when
// this has to wait for them. They are only asked once about the same ones.
export function pausesFor(project, scene, left) {
  if (!left.length) return false;
  const now = project.approval?.left?.[scene.id];
  const key = keyOf(left);
  if (now?.key === key) return now.said !== 'yes';
  project.approval = { ...project.approval, left: { ...project.approval?.left, [scene.id]: { key, left, said: null } } };
  return true;
}
export const openLeft = (project) => Object.entries(project.approval?.left ?? {}).flatMap(([id, l]) => { const scene = project.scenes?.find((s) => s.id === id); return scene && l.said === null ? [{ scene, ...l }] : []; });
export const askAboutLeft = (project, { scene, left }) => ({
  id: `left-${scene.id}`, about: 'left', sort: 'scene', scene: scene.id, name: scene.title || `Scene ${project.scenes.indexOf(scene) + 1}`, made: null,
  says: left.map((l) => `${l.name} can't be used in this scene. ${l.why}`), originals: left.map((l) => ({ name: l.name, ...inMedia(project, l.file) })), result: null, choices: ['yes', 'no'],
});
// yes: it is painted without them. no: they change the scene or their pictures themselves, and nothing goes on by itself.
export function answerLeft(project, scene, answer) {
  if (answer === 'yes') project.approval.left[scene.id].said = 'yes'; else delete project.approval.left[scene.id];
}

// ---------- What goes into a scene ----------
const DONE = {
  preserve: 'Its look is meant to stay as it is. The AI gets your picture and is told to copy it exactly, but it paints everything anew, so small differences can happen. Only in a scene of your own files does the file itself stay.',
  adapt: 'It is translated into the style of the video.',
  create: 'Your picture is not used. It is made from words.',
};
export function pieceOf(project, b) {
  return {
    id: b.id, sort: b.sort, name: b.name, way: b.way ?? 'preserve', made: 'generated',
    says: [b.style ? 'Only the light, the colours and the style are taken from it, nothing that can be seen in it.' : !b.way ? 'It waits for you to choose how it may be used.' : b.says ?? DONE[b.way]],
    originals: b.pictures.map((file, i) => ({ name: b.pictures.length > 1 ? `${b.name}, picture ${i + 1}` : b.name, ...inMedia(project, file) })),
    sent: [], ...(b.drawn && { drawn: { ...inMedia(project, b.drawn), says: 'Every scene copies this one.' } }),
  };
}
