// What the picture AI gets for a scene, before anything is made: what is drawn once before it, which pictures go along and what the app has prepared from
// them, what stays out and why, and the exact words. It comes from the same functions that make the pictures (pictureJob in runs.js, and plan.js for
// Cinematic Gaming Nostalgia), so it can't say anything else than what happens.
//
// gives { first, sent, left, words }:
//   first: [{ sort, name, way, says, originals, words }], whoever or whatever is drawn before this scene, and shown. words is null while a choice is open
//   sent:  [{ name, sort, file, url, later, of, says, made }], the pictures in their order. later: it is not drawn yet. of: what it was cut or put together
//          from. made: where it comes from, see comesFrom()
//   left:  [{ sort, name, file, url, why, named }], what stays out. named: the scene names it, so it is missing there
import { allToRedraw, asIfDrawn, needsWay, sheetPrompt } from '../assets.js';
import { isScenes } from '../direct.js';
import { asIfStarred, currentPicture, starNeeded } from '../media.js';
import { describePlan } from '../plan.js';
import { isLater, pictureJob } from '../runs.js';
import { starPrompt } from '../storyboard.js';
import { inMedia, starNeedsWay } from './redraw.js';
import { broughtTo, STAR } from './painted.js';
import { comesFromFile, sortOf, wayNow } from './ways.js';
import { adaptPrompt } from './words.js';

const starWords = ({ reference, options }) => (reference.way === 'create' ? sheetPrompt({ kind: 'character', name: 'the main character', description: reference.words }, options) : starPrompt(options));
const HOW = { adapt: 'Drawn once from your picture, in the style of the video.', create: 'Drawn once from words.' };

function drawnBefore(project, scene) {
  const { options } = project;
  const first = [];
  if (starNeeded(project)) {
    const open = starNeedsWay(project);
    const way = open ? null : project.reference.way ?? 'adapt';
    first.push({ id: 'star', sort: 'character', name: STAR, way, says: open ? 'It waits for you to choose how your picture may be used.' : HOW[way], originals: [{ name: 'Your picture', ...inMedia(project, project.reference.file) }], words: open ? null : starWords(project) });
  }
  for (const a of allToRedraw(project, scene)) {
    const open = needsWay(a, options);
    const own = comesFromFile(a);
    first.push({ id: a.id, sort: sortOf(a), name: a.name, way: open ? null : wayNow(a) ?? 'adapt', says: open ? 'It waits for you to choose how your picture may be used.' : HOW[own ? 'adapt' : 'create'], originals: a.file ? [{ name: 'Your picture', ...inMedia(project, a.file) }] : [], words: open ? null : own ? adaptPrompt(a, options) : sheetPrompt(a, options) });
  }
  return first;
}
// Whatever somebody brought and this scene doesn't use, because it doesn't name it.
function notNamed(project, scene, left) {
  const here = new Set([...broughtTo(project, scene).map((b) => b.name), ...left.map((l) => l.name)]);
  const all = project.uses?.length ? project.uses.filter((u) => u.pictures?.[0]).map((u) => ({ sort: u.type, name: u.name, file: u.pictures[0] }))
    : (project.assets ?? []).filter((a) => a.file && ['character', 'place'].includes(a.kind)).map((a) => ({ sort: sortOf(a), name: a.name, file: a.file }));
  const anew = new Set((project.uses ?? []).filter((u) => u.way === 'create').map((u) => u.name));
  return all.filter((x) => !here.has(x.name)).map((x) => ({ ...x, ...inMedia(project, x.file), named: false, why: anew.has(x.name) ? 'You chose Create, so your picture stays out, and it is made from words.' : `The description of this scene doesn't name "${x.name}".` }));
}

// Where a picture that goes along comes from: 'imported', somebody's own file as it is, 'prepared', a copy of it that the app has cut, turned or put beside
// others, 'generated', newly painted by an AI, or 'app', which comes with the app or is drawn by it.
function comesFrom(project, file, of = []) {
  const theirs = new Set([...(project.uses ?? []).flatMap((u) => u.pictures ?? []), ...(project.assets ?? []).flatMap((a) => [a.file, ...(a.stills ?? []).map((s) => s.file)]), project.reference?.file, ...Object.values(project.media ?? {}).flatMap((m) => [m.base?.whole])].filter(Boolean));
  if (theirs.has(file)) return 'imported';
  if (/^base-/.test(file) || (of.length > 0 && of.every((f) => theirs.has(f)))) return 'prepared';
  return 'generated';
}
const PART = { hero: 'generated', guide: 'app' };

export async function getsFor(project, scene, limit) {
  const { options } = project;
  if (options.kind === 'nostalgia') {
    const plan = (await describePlan(project)).scenes.find((s) => s.id === scene.id);
    const left = plan.left.map((l) => ({ sort: l.role ?? l.type ?? 'prop', name: l.name, ...(l.file && inMedia(project, l.file)), why: l.why ?? 'There is no room for it in this picture.', named: true }));
    return {
      first: [], words: plan.prompt, left: [...left, ...notNamed(project, scene, left)],
      sent: plan.refs.map((r) => ({ name: r.name, sort: r.role, made: r.by === 'you' ? (comesFrom(project, r.file ?? '') === 'imported' ? 'imported' : 'prepared') : PART[r.role] ?? 'generated', ...(r.file && r.file !== 'later' ? inMedia(project, r.file) : { file: null, url: null, later: true }), of: [], says: r.by === 'you' ? 'Your own picture.' : 'Made by the app before.' })),
    };
  }
  // As if everything before it was there already. The words are the same then, and only the pictures are missing.
  const job = await pictureJob(asIfStarred(asIfDrawn(project)), scene, limit, (_, s) => currentPicture(project, s) ?? { file: `later-${s.id}` });
  const left = [...job.left.map((l) => ({ ...l, ...inMedia(project, l.file), named: true })), ...(job.rest ?? []).map((l) => ({ ...l, ...(isLater(l.file) ? { file: null, url: null } : inMedia(project, l.file)), named: true }))];
  const paints = !(isScenes(options) && scene.start === 'mine');
  const first = drawnBefore(project, scene);
  const open = new Set(first.filter((f) => !f.words).map((f) => f.name));
  return {
    first, words: job.prompt, left: [...left, ...notNamed(project, scene, left)],
    sent: paints ? job.from.map((file, i) => {
      const { name, sort, of = [], near } = job.gets[i] ?? {};
      return { name, sort, made: isLater(file) ? 'generated' : comesFrom(project, file, of.length ? of : [file]), ...(isLater(file) ? { file: null, url: null, later: true } : inMedia(project, file)), of: of.filter((f) => f !== file && !isLater(f)).map((f) => inMedia(project, f)), says: open.has(name) ? 'It waits for your choice.' : near ? 'Cut closer by the app, because of the distance in this scene.' : of.length > 1 ? 'Several of your pictures, put side by side by the app.' : '' };
    }) : [],
  };
}
