// Nothing that somebody brought is drawn again, changed in its style or put into a film before they have seen it beside their originals and said yes.
// This is the one place that knows what waits for such a yes, in every kind of video, and what goes into a scene.
//
// A question: { id, about, sort, name, scene, why, says, made, originals, result, words, pieces, checks, before, choices }.
//   about: 'way'    how a picture of theirs may be used at all, before anything is drawn from it. choices are the three ways, see ways.js
//          'redraw' what was drawn from their picture, and every scene would copy from then on, see redraw.js
//          'master' the same for somebody or some place that only comes from words
//          'look'   the first picture of a scene, before it is filmed, see look.js for their own files and painted.js for what an AI paints
//          'left'   something of theirs that can't be used in a scene, and why
//   why: why somebody is asked once more after a yes, in one line.
//   made: 'imported' the file as it is, 'composited' put into a scene, with light and shadow, or 'generated' newly painted. Null as long as nothing was made.
//   originals: [{ name, url, file }], the pictures as they came.   result: { url, file, kind, at, more }.   words: what the picture AI was told.
//   mine: whether it was made from their picture, and not only from words.   measured: [{ name, state, text }], what was measured beside it, see measured.js.
//   before: { url, said, note }, one they didn't like.
//   choices: 'yes', 'no', 'change' with a note, 'again' for another one, or the three ways.
//
// What goes into a scene, whatGoesIn(): { pieces, left, words, result, asks }.
//   pieces: [{ sort, name, way, made, says, originals, sent }].   sent: what the app really works with or sends, [{ name, url, file, says }].
//   left: [{ sort, name, url, why }], what stays out of it.   words: the instructions for the picture model, or null where no AI paints.
//   first and sent, where an AI paints: what is drawn once before this scene, and all pictures that go along, in their order, see gets.js.
import { setWay } from '../assets.js';
import { currentClip, currentPicture } from '../media.js';
import { picturesAtOnce } from '../plan.js';
import { mediaDir } from '../shot-files.js';
import { isComposite } from '../storyboard.js';
import { getsFor } from './gets.js';
import { answerLook, currentLook, isVersion, oddIn, openLooks, whyAgain } from './look.js';
import { answerLeft, answerPicture, askAboutLeft, askAboutPicture, broughtTo, isPainted, openLeft, openPictures, pieceOf, STAR } from './painted.js';
import { keepMeasured, keepWithYes, measureAsks, measuredOf } from './measured.js';
import { leftOfFiles, piecesOfFiles, wordsOfFilm } from './pieces.js';
import { answerRedraw, inMedia, openRedraws, orders, setStarWay } from './redraw.js';
import { askAboutMoment, answerMoment, isMeeting, momentsGet, openMoments } from './moments.js';
import { lookAtTheirs } from './profile.js';
import { isWay, SORTS, sortOf, WAYS, waysOf } from './ways.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const ANSWERS = ['yes', 'no', 'change'];

// ---------- What waits for a yes ----------
function askAboutLook(project, scene) {
  const look = currentLook(project, scene);
  const pieces = piecesOfFiles(project, scene);
  const [first, ...more] = look.pictures;
  const why = whyAgain(look);
  return {
    id: `look-${scene.id}`, about: 'look', sort: 'scene', scene: scene.id, name: scene.title, made: 'composited', ...(why && { why }),
    says: pieces.some((p) => p.made === 'generated' && p.by !== 'app') ? 'Your files stand in it as they are. What was newly made is marked.' : 'It is put together from your own files. No AI has painted anything in it.',
    originals: pieces.flatMap((p) => p.originals.map(({ name, url, file }) => ({ name, url, file, made: p.made }))),
    result: { ...inMedia(project, first.file), kind: 'still', at: first.at, more: more.map((p) => ({ ...inMedia(project, p.file), at: p.at, shows: p.shows, ...(p.looks && { looks: p.looks }), ...(p.anew && { anew: true }) })) },
    pieces, checks: oddIn(project, scene),
    ...((look.last || look.before) && { before: { ...(look.before && { url: inMedia(project, look.before.file).url }), ...(look.last ?? { said: look.before.said, note: look.before.note }) } }),
    choices: ANSWERS,
  };
}
// Everything that somebody has to look at before it goes on. An empty list means that nothing waits for them.
// measured: what stands beside it was measured when it was made, see measured.js.
const measured = (project, asks) => asks.map((a) => { const rows = a.result ? measuredOf(project, a.result.file) : []; return rows.length ? { ...a, measured: rows } : a; });
export const asksOf = (project) => measured(project, openAsks(project));
function openAsks(project) {
  if (isComposite(project.options)) return openLooks(project).map((s) => askAboutLook(project, s));
  if (!isPainted(project)) return [];
  // The versions of an experiment are there to be compared, so only what is drawn from their pictures is asked about, for example in another style.
  if (isVersion(project)) return openRedraws(project);
  if (isMeeting(project)) return openMoments(project).map((p) => askAboutMoment(project, p));
  return [...openRedraws(project), ...openLeft(project).map((l) => askAboutLeft(project, l)), ...openPictures(project).map((s) => askAboutPicture(project, s))];
}
// Measures what was made just now beside their originals, before anybody is asked. Gives what is to be kept with keepMeasured(), or null.
export const measureOpen = (project) => measureAsks(project, openAsks(project));
export { keepMeasured };
// What has to be answered before a scene, or all of them, may be painted (then 'painted'), or before it is filmed ('filmed').
export const asksBefore = (project, what, sceneId = null) => asksOf(project).filter((a) => (a.about === 'look' ? what === 'filmed' && (!sceneId || a.scene === sceneId) : a.about === 'left' ? !sceneId || a.scene === sceneId : !sceneId || usedThere(project, a, sceneId)));
const usedThere = (project, ask, sceneId) => { const scene = project.scenes.find((s) => s.id === sceneId); return !scene || ask.id.endsWith('-star') || broughtTo(project, scene).some((b) => b.id === ask.asset) || ask.about === 'master'; };

// Changes the project, which the caller saves. answer: one of the choices of the question. note: what should be different, or who is wanted instead.
// Gives { start, rests }. start: what is to be made now. That is the work that waited for the last answer, or first what they want to have drawn again
// ('redo'), and then they are asked about that. rests: nothing goes on by itself, because they change something in the video themselves first.
export function answerAsk(project, id, { answer, note = '' }) {
  const ask = asksOf(project).find((a) => a.id === id);
  if (!ask && ![...ANSWERS, 'again', ...WAYS].includes(answer)) throw fail('Say yes, no, or what should be different.');
  if (!ask) throw fail('That question is not open any more.', 409);
  if (!ask.choices.includes(answer) && !(answer === 'no' && ask.choices.includes('again'))) throw fail(ask.about === 'way' ? 'Choose Preserve, Adapt or Create.' : 'Say yes, no, or what should be different.');
  const said = text(note, 500);
  if (answer === 'change' && !said) throw fail('Write what should be different.');
  const scene = ask.scene && project.scenes.find((s) => s.id === ask.scene);
  if (isComposite(project.options)) {
    answerLook(project, ask.scene, { answer, note: said });
    // What should be different in it, they change in the scene themselves.
    if (answer !== 'yes') { delete project.waiting; return { start: null, rests: true }; }
  } else if (ask.moment) answerMoment(project, ask.moment, { answer: answer === 'no' ? 'again' : answer, note: said });
  else if (ask.about === 'look') answerPicture(project, scene, { answer: answer === 'no' ? 'again' : answer, note: said });
  else if (ask.about === 'left') {
    answerLeft(project, scene, answer);
    if (answer !== 'yes') { delete project.waiting; return { start: null, rests: true }; }
  } else answerRedraw(project, ask, { answer, note: said });
  if (answer === 'yes') keepWithYes(project, ask);
  return { start: goesOn(project), rests: false };
}
// What starts by itself once nothing is open any more, or null.
export function goesOn(project) {
  if (asksOf(project).length) return null;
  if (orders(project).length) return { kind: 'redo' };
  const { waiting } = project;
  if (waiting?.for !== 'yes') return null;
  delete project.waiting;
  const { for: _, ...start } = waiting;
  return start;
}
// Yes to everything that waits, except for questions that a yes doesn't answer.
export function yesToAll(project) {
  let start = null;
  for (const ask of asksOf(project)) if (ask.choices.includes('yes')) ({ start } = answerAsk(project, ask.id, { answer: 'yes' }));
  return { start, rests: false };
}

// ---------- The three ways ----------
// all: { character: 'adapt', ... } for whole kinds of things. Every picture of that kind follows, except for those that a way was chosen for by itself.
// of: one picture, the id of an asset or of somebody from the library, or 'star', with way and words. fresh: whether they also want to see whoever
// and wherever the app makes up for its own story before a scene uses it.
export function chooseWays(project, { all = null, of = null, way = null, words = '', fresh = null }) {
  project.approval ??= {};
  if (typeof fresh === 'boolean') project.approval.fresh = fresh;
  if (all) {
    const had = waysOf(project);
    const next = { ...had };
    for (const [sort, w] of Object.entries(all)) { if (!SORTS.includes(sort) || !isWay(w)) throw fail('Choose Preserve, Adapt or Create.'); next[sort] = w; }
    project.approval.ways = next;
    for (const a of project.assets ?? []) if (a.file && ['character', 'place'].includes(a.kind) && next[sortOf(a)] !== had[sortOf(a)] && (!a.way || a.way === had[sortOf(a)])) { if (a.person && next[sortOf(a)] === 'preserve') delete a.way; else if (next[sortOf(a)] !== 'create' || a.description) setWay(project, a.id, next[sortOf(a)]); }
    // Whoever may be real can't stay as they are, and nothing can be made from words when there are none.
    for (const u of project.uses ?? []) if (SORTS.includes(u.type) && next[u.type] !== had[u.type] && [undefined, had[u.type]].includes(u.way)) { const w = u.person && next[u.type] === 'preserve' ? 'adapt' : next[u.type]; if (w !== 'create' || u.words || u.description) u.way = w; }
  }
  if (of === 'star') setStarWay(project, way, words);
  else if (of) {
    const use = project.uses?.find((u) => u.id === of);
    if (use) setWayOfUse(use, way, words); else setWay(project, of, way, words);
  }
  return project;
}
// Somebody or something from the library, in this video only.
function setWayOfUse(use, way, words) {
  if (!isWay(way)) throw fail('Choose Preserve, Adapt or Create.');
  if (way === 'preserve' && use.person) throw fail(`${use.name} is marked as a real person, and nobody real may look as if they had been filmed. Choose Adapt for a made character. If nobody real is in the pictures, add ${use.name} to the library again without that tick.`);
  const said = text(words, 300);
  if (way === 'create' && !said && !use.words && !use.description) throw fail(`Write what should be made instead of ${use.name}.`);
  use.way = way;
  if (said && way === 'create') use.words = said;
}

// ---------- What goes into a scene ----------
export async function whatGoesIn(project, sceneId) {
  const scene = project.scenes.find((s) => s.id === sceneId);
  if (!scene) throw fail('That scene no longer exists.', 404);
  await lookAtTheirs(project, mediaDir(project.id));
  const asks = asksBefore(project, 'filmed', scene.id).map((a) => a.id);
  if (isComposite(project.options)) {
    const [clip, look] = [currentClip(project, scene), currentLook(project, scene)];
    return { pieces: piecesOfFiles(project, scene), left: leftOfFiles(project, scene), words: wordsOfFilm(project, scene), result: clip ? { ...inMedia(project, clip.file), kind: 'clip' } : look ? { ...inMedia(project, look.pictures[0].file), kind: 'still' } : null, asks };
  }
  if (!isPainted(project)) return { pieces: [], left: [], words: null, result: null, asks };
  const [clip, picture] = [currentClip(project, scene), currentPicture(project, scene)];
  // Seen through the viewer's own eyes, the first scene is painted in five moments. The one that shows the most of theirs stands for all of them.
  const gets = isMeeting(project) ? (await momentsGet(project, await picturesAtOnce())).find((m) => m.id === 'moment-know') : await getsFor(project, scene, await picturesAtOnce());
  const pieces = broughtTo(project, scene).map((b) => pieceOf(project, b));
  // Every picture that goes along belongs to one of them, and what the app has made for its own story is a piece of its own.
  for (const s of gets.sent) {
    const piece = pieces.find((p) => s.name.split(' and ').includes(p.name) || (p.id === 'star' && s.name === STAR));
    if (piece) piece.sent.push(s); else pieces.push({ sort: s.sort, name: s.name, way: 'create', made: 'generated', says: ['The app has made this for the video, or is going to.'], originals: [], sent: [s] });
  }
  return { pieces, first: gets.first, sent: gets.sent, left: gets.left, words: gets.words, result: clip ? { ...inMedia(project, clip.file), kind: 'clip' } : picture ? { ...inMedia(project, picture.file), kind: 'picture' } : null, asks };
}
// The same for every scene, before anything is made: { limit, scenes: [{ id, title, first, sent, left, words, done }] }. done: its picture is painted already.
// For scenes of somebody's own files { files: true, scenes: [{ id, title, pieces, left, words, done }] }, because no AI gets any of them. words: what the video AI
// was told, when they have taken its film of the scene, or null. done: they said yes to it.
export async function whatEveryoneGets(project) {
  if (isComposite(project.options)) return { files: true, scenes: project.scenes.map((s, i) => ({ id: s.id, title: s.title || `Scene ${i + 1}`, pieces: piecesOfFiles(project, s), left: leftOfFiles(project, s), words: wordsOfFilm(project, s), done: !openLooks(project).includes(s) && !!currentLook(project, s) })) };
  await lookAtTheirs(project, mediaDir(project.id));
  const limit = await picturesAtOnce();
  const scenes = [];
  if (isMeeting(project)) return { limit, scenes: await momentsGet(project, limit) };
  if (isPainted(project)) for (const [i, scene] of project.scenes.entries()) scenes.push({ id: scene.id, title: scene.title || `Scene ${i + 1}`, ...await getsFor(project, scene, limit), done: !!currentPicture(project, scene) });
  return { limit, scenes };
}
