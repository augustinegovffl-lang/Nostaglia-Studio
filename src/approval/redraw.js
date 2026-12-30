// Somebody's own picture that the app would draw once more, for example because it may show a real person or because they want it in the style of the
// video. First they choose what happens with their picture, see ways.js, and nothing is drawn before that. Then the new picture stands beside theirs,
// and no scene uses it before their yes. After a no they choose again, and what they want to be different is put right in it.
//
// It covers what somebody added to one video (project.assets, see assets.js) and the picture that a whole video is about (project.reference, see
// currentStar in media.js). What they want to be drawn again is collected in project.approval.orders, until no question is open any more:
// [{ asset, star or scene, of, note }], with a note when only that is to be changed, and without one when a whole new picture is wanted.
import fs from 'node:fs';
import path from 'node:path';
import { answerMade, earlierLooks, isDrawnHere, isInShot, needsWay, pictureOf, setWay } from '../assets.js';
import { currentPicture, currentStar, starNeeded } from '../media.js';
import { mediaDir } from '../shot-files.js';
import { isDrawn, isStage, LOOKS, PERSON_LOOK } from '../storyboard.js';
import { becomesMade, comesFromFile, copiesFile, isWay, sortOf, WAY_NAMES } from './ways.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const inMedia = (project, file) => ({ file: path.join(mediaDir(project.id), file), url: `/files/${project.id}/media/${file}` });
const there = (project, file) => !!file && fs.existsSync(path.join(mediaDir(project.id), file));

// ---------- What was drawn, and who uses it ----------
// Whoever no scene shows needs no answer. As long as there are no scenes, everybody may be shown.
const inUse = (project, asset) => !project.scenes?.length || project.scenes.some((s) => isInShot(project, s, asset));
const own = (project) => (project.assets ?? []).filter((a) => ['character', 'place'].includes(a.kind));
const isMade = (asset, options) => !!asset.made && pictureOf(asset, options) === asset.made.file;
// The look in which something is drawn once more. Whoever may be real is never drawn as if they had been filmed.
const lookOf = (options, person) => (person && !isDrawn(options) ? PERSON_LOOK : options.look);
const inStyle = (options, made) => { const { label } = LOOKS[lookOf(options, made)]; return label.toLowerCase(); };

const isStar = (project) => project.options.kind === 'star' && !isStage(project.options) && !!project.reference;
// An order is over as soon as another picture has taken the place of the one that they did not want (of), for example an earlier one that they took back
// themselves. It is over as well when its scene is not in the video any more, and when they have chosen that their own picture stays as it is.
function isOpen(project, { asset, star, scene, of }) {
  if (star) return isStar(project) && project.reference.way !== 'preserve' && project.star?.file === of;
  if (scene) { const now = project.scenes?.find((s) => s.id === scene); return !!now && currentPicture(project, now)?.file === of; }
  if (!asset) return true; // one of the moments of an opening, see moments.js
  const now = project.assets?.find((a) => a.id === asset);
  return !!now && isDrawnHere(now) && now.made?.file === of && (!now.made || now.made.asks === true); // whoever takes one back says yes to it
}
export const orders = (project) => (project.approval?.orders ?? []).filter((o) => isOpen(project, o));
const isOrdered = (project, what) => orders(project).some((o) => Object.entries(what).every(([k, v]) => o[k] === v));
function order(project, what, note) {
  project.approval ??= {};
  const of = (what.star ? project.star : project.assets.find((a) => a.id === what.asset).made)?.file;
  project.approval.orders = [...orders(project).filter((o) => !Object.entries(what).every(([k, v]) => o[k] === v)), { ...what, of, ...(note && { note }) }];
}
export function orderDone(project, done) {
  const left = orders(project).filter((o) => JSON.stringify(o) !== JSON.stringify(done));
  if (left.length) project.approval.orders = left; else if (project.approval) delete project.approval.orders;
}

// ---------- The question before ----------
// made: they become a made character when they are drawn, see becomesMade() in ways.js.
const about = (name, options, person, words, sort = 'character', made = person) => ({
  preserve: `${person ? 'Nobody real is in it. ' : ''}Every scene copies your picture itself, as closely as the AI can.`,
  adapt: `The app draws ${name} once, in the look "${inStyle(options, made)}". You see that beside your picture, and no scene uses it before your yes.`,
  create: `Your picture stays out. The app draws ${sort === 'character' ? 'somebody' : 'something'} new from ${words ? 'the words about it' : 'your words'}, and you see that first.`,
});
const choicesOf = (says) => Object.entries(says).map(([id, text]) => ({ id, name: WAY_NAMES[id], says: text }));
const FACE = 'There may be a real person in this picture. Nobody real may ever look as if they had been filmed, so only you can say how it may be used.';

function askForWay(project, asset) {
  const says = about(asset.name, project.options, true, !!asset.description, sortOf(asset), becomesMade(asset));
  return { id: `way-${asset.id}`, about: 'way', sort: sortOf(asset), asset: asset.id, name: asset.name, made: null, says: FACE, originals: [{ name: asset.name, ...inMedia(project, asset.file) }], result: null, ways: choicesOf(says), choices: Object.keys(says), needsWords: !asset.description };
}
function askForStarWay(project) {
  const { options } = project;
  const says = about('whoever is in it', options, options.person);
  return { id: 'way-star', about: 'way', sort: 'character', name: 'Your picture', made: null, says: options.person ? FACE : 'This video is about your picture. Say how it may be used.', originals: [{ name: 'Your picture', ...inMedia(project, project.reference.file) }], result: null, ways: choicesOf(says), choices: Object.keys(says), needsWords: true };
}
export const starNeedsWay = (project) => isStar(project) && starNeeded(project) && !project.reference.way;

// ---------- The question after ----------
const before = (project, said, file) => said && { said: said.answer, ...(said.note && { note: said.note }), ...(there(project, file) && { url: inMedia(project, file).url }) };
const PARTS = { character: 'the face, the shape, the clothes and the colours', vehicle: 'the shape, the windows, the wheels and the colours', prop: 'the shape, its parts and the colours', clothing: 'the cut, the buttons and pockets, and the colours', place: 'the land, the things in it, the light and the colours' };
const fromYours = (sort) => `The AI has newly painted this from your picture. It is not your picture itself, so look closely at ${PARTS[sort]}.`;
function askAboutMade(project, asset) {
  const [last] = earlierLooks(asset, project.options);
  const mine = comesFromFile(asset);
  return {
    id: `master-${asset.id}`, about: asset.file ? 'redraw' : 'master', sort: sortOf(asset), asset: asset.id, name: asset.name, made: 'generated', mine,
    says: [
      mine ? fromYours(sortOf(asset))
        : `The AI has newly painted this from these words: "${asset.description}"${asset.file ? ' Your picture is not used.' : ''}`,
      ...(asset.made.light ? ['The AI had changed the light. The app has put the light and the colours of your picture back, by numbers and without AI.'] : []),
      'Every scene copies it from then on, so that it stays the same.',
    ],
    originals: asset.file ? [{ name: 'Your picture', ...inMedia(project, asset.file) }] : [], words: asset.made.words ?? null,
    result: { ...inMedia(project, asset.made.file), kind: 'picture' }, ...(asset.said && { before: before(project, asset.said, last?.file) }),
    choices: ['yes', 'change', 'again', ...(mine ? ['no'] : [])],
  };
}
function askAboutStar(project) {
  const { star, reference } = project;
  const mine = reference.way !== 'create';
  return {
    id: 'master-star', about: 'redraw', sort: 'character', name: 'Whoever your video is about', made: 'generated', mine,
    says: [mine ? fromYours('character') : `The AI has newly painted this from your words: "${reference.words}" Your picture is not used.`, 'Every scene copies it from then on, so that it stays the same.'],
    originals: [{ name: 'Your picture', ...inMedia(project, reference.file) }], words: star.words ?? null, result: { ...inMedia(project, star.file), kind: 'picture' },
    ...(reference.said && { before: before(project, reference.said, star.before) }), choices: ['yes', 'change', 'again', 'no'],
  };
}

// Whether they see it before a scene uses it: always when it comes out of their picture, or takes its place, and for whoever is new when they want that.
export const asksAfter = (project, asset) => !!asset.file || project.approval?.fresh === true;

// Everything about somebody's own pictures that waits for their answer. What they have ordered already doesn't.
export function openRedraws(project) {
  const { options } = project;
  const ways = own(project).filter((a) => needsWay(a, options) && inUse(project, a)).map((a) => askForWay(project, a));
  const made = own(project).filter((a) => a.made?.asks && isMade(a, options) && inUse(project, a) && !isOrdered(project, { asset: a.id })).map((a) => askAboutMade(project, a));
  const star = starNeedsWay(project) ? [askForStarWay(project)] : isStar(project) && project.star?.asks && currentStar(project) === project.star && !isOrdered(project, { star: true }) ? [askAboutStar(project)] : [];
  return [...star, ...ways, ...made];
}

// ---------- Their answer ----------
export function answerRedraw(project, ask, { answer, note }) {
  const asset = ask.asset && project.assets.find((a) => a.id === ask.asset);
  if (ask.about === 'way') {
    if (!isWay(answer)) throw fail('Choose Preserve, Adapt or Create.');
    return asset ? setWay(project, asset.id, answer, note) : setStarWay(project, answer, note);
  }
  if (answer === 'yes') {
    if (asset) { answerMade(project, asset.id, true); delete asset.said; return; }
    if (project.star.before && project.star.before !== project.star.file) fs.rmSync(path.join(mediaDir(project.id), project.star.before), { force: true });
    delete project.star.asks;
    delete project.star.before;
    delete project.reference.said;
    return;
  }
  const what = asset ? { asset: asset.id } : { star: true };
  const said = asset ?? project.reference;
  said.said = { answer, ...(note && { note }) };
  if (answer === 'change') return order(project, what, note);
  if (answer === 'again' || !ask.choices.includes('no')) {
    if (asset) answerMade(project, asset.id, false);
    return order(project, what);
  }
  // They don't want this at all: their picture stays as it is, or they choose once more when nobody real may be seen in it.
  if (asset) { answerMade(project, asset.id, false); delete asset.way; delete asset.said; return; }
  setStarWay(project, null);
}

// The same for the picture that a whole video is about.
export function setStarWay(project, way, words = '') {
  const { reference, options } = project;
  const looks = String(words ?? '').replace(/\s+/g, ' ').trim().slice(0, 300) || reference.words || '';
  if (way === 'create' && !looks) throw fail('Write who the video is about then.');
  delete reference.said;
  if (!way) { delete reference.way; if (project.star) { fs.rmSync(path.join(mediaDir(project.id), project.star.file), { force: true }); delete project.star; } return; }
  reference.way = way;
  if (way === 'create') reference.words = looks;
  if (way === 'preserve') options.person = false; // they have said that nobody real is in it
}
// Whether what the scenes copy of somebody is their own picture itself.
export const keepsPicture = copiesFile;
