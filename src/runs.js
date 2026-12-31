// The work queue. One job runs at a time, because one AI model fills a 24 GB Mac.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './storage.js';
import { canCopyFour, canEndOnPicture, canFollow, CLIP_SIZES, clipGraph, followGraph, newSeed, PICTURE, pictureGraph, REFERENCES, runJob, SHARP_TIME, uploadImage, framesFor } from './comfy.js';
import { onlyBeginning, TEST_SECONDS } from './beginning.js';
import { watchMemory } from './memory.js';
import { comfyRunning, ensureComfy, keepAwake, logSize, ownsComfy, stepsDone, stopComfy, workClock } from './local.js';
import { drawClip } from './draw.js';
import { handingOver } from './ends.js';
import { speakLines } from './voice.js';
import { elevenVoice, isEleven, kindOf, nameOf, spareVoice, VOICED, voiceNow, whyNot } from './voices.js';
import { asked, sayLines, tidyLines } from './takes.js';
import { inTodaysWords, movedItself, movesInTheEdit, ranAway } from './production/camera.js';
import { lengthFor } from './production/editor.js';
import { whatIs } from './production/words.js';
import { allToRedraw, broughtInto, cleanPicture, cutNear, isDrawnHere, isInShot, needAsset, needsWay, pictureBefore, referencesFor as addedTo, sameAgain, setRedrawn, setWritten, sheetLook, sheetPrompt, toRedraw, whoIsIn } from './assets.js';
import { filmAlong, framesAlong, piecesFor, whyNotAlong } from './animate/along.js';
import { softly } from './animate/soft.js';
import { bringMore, compositeKey, drawnKey, drawScene, dropUnusedKit, keepClip, olderIn, secondsOf, whyNotHere } from './composite/film.js';
import { withItsFilm } from './composite/follow.js';
import { soundAround } from './around.js';
import { layScenes, putUnder, soundKey } from './composite/sound.js';
import { giveNotes } from './composite/how-said.js';
import { beginAgain } from './composite/begins.js';
import { givesTime, noteTake } from './composite/line-takes.js';
import { filesIn } from './composite/made.js';
import { giveTime, staysAsDrawn } from './composite/words.js';
import { soundOfScene } from './animate/index.js';
import { addVersion, clipEnds, couldSpeakBetter, currentClip, currentPicture, currentSpeech, currentStar, dropUnusedMedia, filmKey, hasWords, isStill, keyOfPicture, mediaDir, mediaOf, needsSpeech, setSpeech, setStar, shotBefore, speechKey, speechPlan, spokenLine, stageSeconds, starNeeded } from './media.js';
import { openAgain } from './shot-files.js';
import { filmRate, smoothInPlace } from './smooth.js';
import { canMeasure, measure as measureScenes } from './sight/index.js';
import { toolsHere } from './sight/tools.js';
import { keepSizes, measureSizes } from './sizes.js';
import { drawGuide, WAYS, whyNotGuide } from './guide.js';
import { compareMotion, readMotion } from './motions.js';
import { keepWorked } from './motions-worked.js';
import { blankStoryboard, clipKey, clipPrompt, editPrompt, fingerprint, generateStoryboard, isComposite, isDrawn, isFilm, isQuick, isShort, isStage, LIMITS, NO_TEXT, picturePrompt, sanitizeScenes, stageKey, starPrompt, touchPrompt, wipePrompt, yearIn } from './storyboard.js';
import { addClip, clipCodec, filmJob, joinEpisode, linesToFilm, needsVoice, partsOf, pictureOf, recordVoice, timesOf } from './town-episode.js';
import { paceStory, storyTemplate, templateCast } from './stories.js';
import { tasteFor } from './autopilot/taste.js';
import { lessons } from './learn.js';
import { cleanSpots, cover, layIn, whereIs } from './wipe.js';
import { addLooks, changeLooks, changeMotion, changePicture, changePlan, linesOnly, oneThing, plainShots, tonesFor, writeShots } from './writer.js';
import { beforeOf, lookAt, putRight, toFix } from './review.js';
import { causeOf, hardFaults, stepsOf } from './repair.js';
import { TRIES } from './tries.js';
import { clipProblems, fadesOf, filmProblems, loudnessDuring, measure } from './checks.js';
import { EARLIER, keepStory, takeEarlier } from './earlier.js';
import { filesNow, forgetVersion, keepVersion, neededFiles, neededScenes, sameFiles } from './versions.js';
import { cutFilm } from './cutting.js';
import { canLook, leftToSee, lookThroughScenes, unmeasured, unseen } from './eyes.js';
import { directionOf, hasPreview, isSilent, planShots, writerBrief } from './modes.js';
import { JOBS, shapeFor } from './production/direction.js';
import { COMPARED, wayOf } from './ways.js';
import { FILM, fitPicture, joinFilm, lastFrame, probe, referenceSheet, skyOf } from './film.js';
import { heroOf, nameIn, peopleOf, tellAnew, usedIn, usesOf } from './library.js';
import { broughtBy, callHero, carriesCan, hasHero, HERO, heroTemplate, inTakes, ownScenes, putRight as tidyScenes, withoutCan } from './nostalgia.js';
import { arcFor, handsOver, tellArc } from './arc.js';
import { countPeople } from './clip-check.js';
import { addAim, addTake, changeTake, checkTake, filmPart, finishOlder, inOneTake, joinSoFar, joinTake, nextPart, paintAims, partsOf as partsOfTake, setFilm, takeKey, toDress, unpainted } from './one-take.js';
import { finishPicture, layHeld, makePart, SECOND, seedFor, takePicture, TIDY } from './take.js';
import { currentPart, inTake, missingParts, neededParts, partNamed, partsFor, prepareRefs, setPart, toApprove } from './parts.js';
import { matchLight } from './pixels.js';
import { isNarrated, needsTake, placeLines, narrators, recordHere, recordSpare, recordTake, setTake, spokenOnly, spreadLines, wordsFromLetters } from './narration.js';
import { soundsOf } from './sounds.js';
import { soundsIn } from './heard.js';
import { asksBefore, keepMeasured, measureOpen } from './approval/index.js';
import { isMeeting, mayMove } from './approval/moments.js';
import { askAgain, currentLook, drawLook, hasYes, keepLook, staysAsItIs } from './approval/look.js';
import { isPainted, pausesFor, STAR, stayOut } from './approval/painted.js';
import { asksAfter, orderDone, orders, starNeedsWay } from './approval/redraw.js';
import { comesFromFile } from './approval/ways.js';
import { keepLooked, lookAtTheirs } from './approval/profile.js';
import { keepLight } from './approval/own-light.js';
import { adaptPrompt, keepWords } from './approval/words.js';
import { isScenes, placeAsSet, placeByReaction, setStarts } from './direct.js';
import { finishOf, matchedPicture, scenePicture, useBase } from './scene-maker.js';
import { readDirection, reactionAt } from '../public/scene-words.js';
import { inWords } from '../public/review-words.js';
import { canListen, dressClip, hear, listen, ownKey } from './own.js';
import { canPerform, perform as sayWith } from './elevenlabs.js';
import { bringAddon, megabytes, addonFile } from './encounter/addons.js';
import { checkMeeting, filmMeeting, missingPictures, paintMeeting, SIZES, soundMeeting } from './encounter/film.js';
import { onlyWords } from './encounter/sound.js';
import { piecesOf } from './encounter/story.js';
import { freeBecause, onlyHere, withLimits } from './alone.js';
import { corrected, made as writeDown, modeIn, toldTo } from './record.js';

class Stopped extends Error {}
class MadeRoom extends Error {}
class Waits extends Error {} // for somebody's answer, see src/approval

// preview: a quick version of the whole video to judge the story by, see hasPreview in modes.js. take: one part of a film in one take, see src/one-take.js,
// whose id comes as sceneId. fix: everything that somebody noted in the review, and then the video once more. sheet: the clean picture of
// a character or a place, whose id comes as sceneId. look: the second pair of eyes goes through the scenes, see src/eyes.js.
// meeting: one step of a meeting that is seen through the viewer's own eyes, see src/encounter/film.js. The step comes as sceneId.
// layers: a scene of somebody's own files as two films, everybody with transparency and the background alone, for another program.
// redo: what somebody wanted to be different, or once more, after they had seen it beside their originals, see src/approval/redraw.js.
// along: a scene of somebody's own files, filmed by the video AI along its drawing, with their files laid over it, see src/animate/along.js.
const KINDS = ['along', 'redo', 'write', 'star', 'pictures', 'preview', 'video', 'picture', 'clip', 'join', 'own', 'voice', 'take', 'fix', 'sheet', 'sizes', 'look', 'meeting', 'layers'];
const runs = []; // oldest first; finished ones stay until the same project starts again
let working = false;

const active = (r) => r.status === 'queued' || r.status === 'running';
export const activeRun = (projectId) => runs.find((r) => r.projectId === projectId && active(r));

// auto: which job of the Autopilot this belongs to, see src/autopilot. A person always comes first: such a run makes room for whatever
// somebody starts, as soon as the picture or the clip that is being made is finished, and goes on afterwards. limits: what may be spent on
// it, see alone.js. over: called once, when nothing more happens with it.
const newRun = (what) => {
  let over;
  const waits = new Promise((resolve) => { over = resolve; });
  return endable({ sceneId: null, status: 'queued', step: 'Waiting for its turn', done: 0, total: 0, secondsLeft: null, error: null, workingOn: null, stopping: false, auto: null, limits: null, rests: false, waits, over, ...what });
};
// kill: how the program that is at work right now is ended, or null. Whoever presses Stop in the very moment before one begins has it ended as
// soon as it is there.
function endable(run) {
  let kill = null;
  return Object.defineProperty(run, 'kill', { get: () => kill, set(how) { kill = how; if (run.stopping) how?.(); } });
}

// ---------- The line survives closing the app ----------
// Everything that waits or runs is kept in a file. After opening the app again it is not started by itself, because that can take the
// whole Mac for hours. It is offered instead.
const lineFile = () => path.join(store.dataDir(), 'queue.json');
let left = []; // what was not finished when the app closed
let closing = false;

// What is still to be done of a run. A change that is already worked in must not be made twice.
function stillToDo({ projectId, kind, sceneId, then, count, again, match, ask, compare, only, draft, tries, done, instruction, spots, anew, rest, redoes }) {
  if (redoes) return { projectId, kind: 'redo' };
  if (rest !== undefined) return rest && { projectId, ...rest };
  return { projectId, kind, sceneId, then, count, again, match, ask, compare, only, ...(draft != null && { draft }), instruction, ...(spots && { spots }), ...(anew && { anew }), tries: kind === 'picture' ? Math.max(1, tries - done) : tries };
}
function keepLine() {
  if (!closing) store.writeJson(lineFile(), [...left, ...runs.filter((r) => active(r) && !r.stopping && !r.auto && r.projectId).map(stillToDo).filter(Boolean)]);
}
// Called when the app starts.
export function openLine() {
  const kept = store.readJson(lineFile(), []);
  left = (Array.isArray(kept) ? kept : []).filter((job) => !activeRun(job.projectId));
}
// Called when the app closes, so that stopping the work doesn't empty the line.
export function closeLine() {
  keepLine();
  closing = true;
}
export const listLeft = () => left.map(({ projectId }) => ({ projectId, title: store.getProject(projectId)?.title })).filter((job) => job.title !== undefined);
export function carryOn() {
  for (const { projectId, ...job } of left.splice(0)) {
    try {
      startRun(projectId, job);
    } catch (err) {
      console.error(`Could not carry on with ${projectId}: ${err.message}`); // deleted, or already started again
    }
  }
  keepLine();
}
export function forgetLeft() {
  left = [];
  keepLine();
}
// Make a waiting video the next one.
export function putFirst(projectId) {
  const from = runs.findIndex((r) => r.projectId === projectId && r.status === 'queued');
  if (from < 0) return;
  const [run] = runs.splice(from, 1);
  const first = runs.findIndex((r) => r.status === 'queued');
  runs.splice(first < 0 ? runs.length : first, 0, run);
  keepLine();
}

// tries: how many versions to make of every missing picture. again: the file of a picture or clip to make once more,
// from its saved recipe. ask: one scene to try things out. It stops for a yes to the parts, and the seed that is set stays.
// compare: that one scene in every way there is, see src/ways.js. only: just this part of a film in one take, also when the rest would
// follow by itself. With 'look': only the pictures, before they are filmed. draft: the number of one of the stories that were written the last
// time, which is told instead of a new one, or of one that was replaced, see earlier.js. chosen: only the voice that somebody has chosen may speak. When it can't,
// nobody does, and what is wrong is said. anew: a finished scene of somebody's own files is drawn once more with the hands that the app draws better now.
export function startRun(projectId, { kind, sceneId = null, instruction = '', then = null, count = 0, tries = 1, again = null, match = false, ask = false, compare = false, only = false, draft = null, spots: drawn = null, chosen = false, anew = false, auto = null, limits = null }) {
  if (!KINDS.includes(kind)) throw Object.assign(new Error('unknown job'), { status: 400 });
  if (!['video', 'preview', 'pictures'].includes(then)) then = null;
  if (activeRun(projectId)) throw Object.assign(new Error(activeRun(projectId).auto && !auto ? 'The Autopilot is working on this video right now. Wait until it is done with it, or pause that job on the Autopilot page.' : 'This video is already being worked on.'), { status: 409 });
  const project = store.getProject(projectId);
  if (draft !== null && !(kind === 'write' && Number.isInteger(draft) && (project.drafts?.all[draft] || project.before?.[draft - EARLIER]))) throw Object.assign(new Error('That story is not there any more.'), { status: 409 });
  if (kind === 'redo' && !orders(project).length) throw Object.assign(new Error('There is nothing left to draw again.'), { status: 409 });
  if (kind === 'own' && !project.clip) throw Object.assign(new Error('Add your clip first.'), { status: 400 });
  if (!['write', 'own'].includes(kind) && !project.scenes.length) throw Object.assign(new Error('Write the shots first.'), { status: 400 });
  if (['picture', 'clip', 'layers', 'along'].includes(kind) && !project.scenes.some((s) => s.id === sceneId)) {
    throw Object.assign(new Error('That shot no longer exists.'), { status: 404 });
  }
  if (kind === 'take') checkTake(project, sceneId);
  if (kind === 'meeting') checkMeeting(project, sceneId);
  if (kind === 'look' && !leftToSee(project, { pictures: only === true }).size) throw Object.assign(new Error(canLook() || canMeasure() ? 'The app has looked at every scene already.' : 'The free writer is not on this Mac, and its eyes are what looks at the scenes.'), { status: 409 });
  if (isComposite(project.options)) {
    if (!['pictures', 'video', 'preview', 'clip', 'join', 'voice', 'fix', 'layers', 'along'].includes(kind)) throw Object.assign(new Error('Nothing in this video is painted or written by the app, so there is nothing to make again. Change it in the scene itself.'), { status: 409 });
    for (const s of project.scenes.filter((x) => !['clip', 'layers', 'along'].includes(kind) || x.id === sceneId)) { const why = whyNotHere(project, s) ?? (kind === 'along' ? whyNotAlong(project, s) : null); if (why) throw Object.assign(new Error(project.scenes.length > 1 ? `Scene ${project.scenes.indexOf(s) + 1}: ${why}` : why), { status: 409 }); }
  } else if (kind === 'layers') throw Object.assign(new Error('This video has no separate layers.'), { status: 409 });
  else if (kind === 'along') throw Object.assign(new Error('This only works for a scene that you put together from your own files.'), { status: 409 });
  if (kind === 'fix' && !toFix(project).length) throw Object.assign(new Error('Nothing is noted in the review yet.'), { status: 409 });
  if (kind === 'star' && !(project.options.kind === 'star' && project.reference)) throw Object.assign(new Error('This video is not about a picture of yours, so there is nothing to draw first.'), { status: 409 });
  if (kind === 'sheet' && !isDrawnHere(needAsset(project, sceneId))) throw Object.assign(new Error('This is your own picture, so the app doesn\'t draw it.'), { status: 400 });
  const spots = kind === 'sheet' && drawn?.length ? cleanSpots(drawn) : null;
  if (kind === 'sheet' && drawn?.length && !spots) throw Object.assign(new Error('Draw over a smaller part of the picture, only over what has to go away.'), { status: 400 });
  if (kind === 'sheet' && (spots || String(instruction).trim()) && !cleanPicture(needAsset(project, sceneId), project.options)) throw Object.assign(new Error('There is no picture yet in which that could be changed.'), { status: 409 });
  if (!hasPreview(project)) {
    if (kind === 'preview') kind = 'video';
    if (then === 'preview') then = 'video';
  }
  if (again !== null && !recipeOf(project, kind, sceneId, again)) throw Object.assign(new Error('How that one was made was not saved.'), { status: 404 });
  for (let i = runs.length - 1; i >= 0; i -= 1) if (runs[i].projectId === projectId) runs.splice(i, 1);
  const run = newRun({
    projectId, kind, sceneId, then, count, again, tries: Math.min(4, Math.max(1, Math.trunc(Number(tries)) || 1)), match: match === true, ask: ask === true, compare: compare === true && kind === 'picture' && project.options.kind === 'nostalgia', only: only === true, draft,
    instruction: String(instruction).trim().slice(0, 500), ...(spots && { spots }), ...(chosen === true && { chosen }), ...(anew === true && kind === 'clip' && { anew }), auto, limits,
  });
  left = left.filter((job) => job.projectId !== projectId);
  runs.push(run);
  keepLine();
  next();
  return publicRun(run);
}

// Something heavy that belongs to no video, such as Gemma thinking up ideas. It waits in the same line as everything else, so two AI
// models are never in the memory together. work(run, letBy) does it, and what that gives is what this gives. alone: whether it needs all
// of the memory. letBy() makes room for a person, and then work starts once more from its beginning. about: the video that is only looked at, or null.
export async function takeTurn({ title, about = null, auto = null, limits = null, alone = true }, work) {
  const run = newRun({ projectId: null, about, kind: 'think', title, auto, limits, alone, work });
  runs.push(run);
  next();
  await run.waits;
  return outcome(run);
}
// Has a video worked on, and waits until that is over. For the Autopilot.
export async function runFor(projectId, job) {
  startRun(projectId, job);
  const run = activeRun(projectId);
  await run.waits;
  return outcome(run);
}
function outcome(run) {
  if (run.status === 'failed') throw Object.assign(new Error(run.error), { failed: true, ...(run.final && { final: true }), ...(run.noPage && { page: true }) }); // final: trying it again would not help. page: it goes on when the app is open in a browser again
  if (run.status === 'stopped') throw Object.assign(new Error('It was stopped.'), { stopped: true });
  return run.gave;
}

export function stopRun(projectId) {
  const run = activeRun(projectId);
  if (run) stopThis(run);
}
function stopThis(run) {
  run.stopping = true;
  if (run.status === 'queued') {
    run.status = 'stopped';
    run.over();
    if (!run.projectId) runs.splice(runs.indexOf(run), 1);
  } else {
    run.step = 'Stopping';
    run.kill?.();
  }
  keepLine();
}
export function stopAll() {
  for (const run of runs.filter(active)) stopThis(run);
  stepAside();
}
// The Autopilot is told to stop. Now: right away, and what is being made is lost. Otherwise after the picture or clip that is being made.
export function restAuto({ atOnce = false } = {}) {
  for (const run of runs.filter((r) => r.auto && active(r))) {
    if (atOnce || run.status === 'queued' || !run.projectId) stopThis(run);
    else Object.assign(run, { rests: true });
  }
}

export function publicRun(run) {
  const { projectId, kind, sceneId, status, step, total, error, workingOn } = run;
  const done = run.done + (run.part || 0);
  // Count down between updates, but never promise that it's over.
  const passed = run.estimatedAt ? (Date.now() - run.estimatedAt) / 1000 : 0;
  const secondsLeft = run.secondsLeft === null ? null : Math.max(5, Math.round(run.secondsLeft - passed));
  return { projectId, kind, sceneId, status, step, done, total, error, workingOn, secondsLeft, ...(run.about && { about: run.about }), ...(run.draws && { draws: true }), ...(run.auto && { auto: true }) };
}
export const listRuns = () => runs.map((run) => ({ ...publicRun(run), title: run.projectId ? store.getProject(run.projectId)?.title : run.title }));

async function next() {
  if (working) return;
  const run = runs.find((r) => r.status === 'queued' && !r.auto) ?? runs.find((r) => r.status === 'queued');
  if (!run) {
    keepAwake(false);
    return lookSoon();
  }
  working = true;
  keepAwake(true);
  run.status = 'running';
  try {
    await stepAside();
    run.gave = await withLimits(run.limits, () => (run.projectId ? perform : think)(run));
    run.status = run.stopping ? 'stopped' : 'done';
    // The Autopilot has its videos looked at itself, see src/inspect.
    if (run.status === 'done' && ['video', 'preview'].includes(run.kind) && !run.auto && !toSee.includes(run.projectId)) toSee.push(run.projectId);
  } catch (err) {
    run.status = run.stopping || err instanceof Stopped ? 'stopped' : err instanceof Waits ? 'done' : err instanceof MadeRoom ? (run.rests ? 'stopped' : 'queued') : 'failed';
    if (run.status === 'failed') {
      console.error(err);
      run.error = err.message;
      run.final = err.final === true;
      run.noPage = err.page === true;
    }
  }
  Object.assign(run, { kill: null, workingOn: null, secondsLeft: null, ...(run.status === 'queued' && { step: 'Goes on after your video', done: 0, total: 0 }) });
  if (!active(run)) {
    run.over();
    if (!run.projectId) runs.splice(runs.indexOf(run), 1);
  }
  keepLine();
  working = false;
  next();
}
async function think(run) {
  run.step = run.title;
  if (run.alone && ownsComfy()) await stopComfy();
  return run.work(run, () => letBy(run));
}
// Called where nothing is lost, between two pictures or two clips.
const letBy = (run) => {
  check(run)();
  if (run.auto && (run.rests || runs.some((r) => r.status === 'queued' && !r.auto))) throw new MadeRoom();
};

// ---------- Gemma looks by itself ----------
// When a video is finished and nothing waits, Gemma goes through its scenes, see src/eyes.js. This is no work on the video: nobody has to
// wait for it, nothing is locked meanwhile, and it makes room for whatever somebody starts. It goes on when that is done.
const toSee = []; // the videos that were finished and not looked at yet
let aside = null; // like a run, but nobody started it
let soon = null;
let resting = false;
export const looking = () => (aside && !aside.stopping ? { projectId: aside.projectId, done: aside.done, total: aside.total } : null);

// Somebody who goes on right away is not disturbed, so it waits until it was quiet for a minute.
function lookSoon() {
  clearTimeout(soon);
  if (!toSee.length || resting) return;
  soon = setTimeout(lookAside, Number(process.env.NOSTALGIA_CALM ?? 60000));
  soon.unref();
}
async function lookAside() {
  if (working || aside || resting) return;
  const seen = (id) => { const project = store.getProject(id); return !project || !leftToSee(project).size; };
  while (toSee.length && seen(toSee[0])) toSee.shift();
  if (!toSee.length) return keepAwake(false);
  let over;
  const me = endable({ projectId: toSee[0], kind: 'look', done: 0, total: 0, stopping: false, goes: false, over: new Promise((r) => { over = r; }) });
  aside = me;
  keepAwake(true);
  try {
    await lookCloser(me);
  } catch (err) {
    if (!me.stopping) console.error(err.message); // the button in the review is still there
  }
  aside = null;
  over();
  if (me.goes) return;
  toSee.shift();
  lookAside();
}
async function stepAside() {
  clearTimeout(soon);
  if (!aside) return;
  Object.assign(aside, { goes: true, stopping: true });
  aside.kill?.();
  await aside.over;
}
// The emergency stop of the Autopilot: nothing begins by itself any more. The button in the review is still there.
export async function endLook() {
  toSee.length = 0;
  await stepAside();
  if (!working) keepAwake(false);
}
// Whoever measures the memory wants nobody else in it.
export async function restEyes(on) {
  resting = on;
  if (on) await stepAside();
  else lookSoon();
}

export const check = (run) => () => {
  if (run.stopping) throw new Stopped();
};

// Change the saved project in one go, so edits made in the page meanwhile are never lost.
function change(run, edit) {
  const project = store.getProject(run.projectId);
  if (!project) throw new Stopped();
  edit(project);
  return store.saveProject(project);
}

// Somebody who has one scene made once more wants to see both, so what was there before is remembered for the review.
async function perform(run) {
  await lookFirst(run);
  const compare = ['picture', 'clip'].includes(run.kind) && !run.compare && !run.ask ? toCompare(run) : null;
  try {
    const gave = await work(run);
    await besideTheirs(run);
    return gave;
  } catch (err) {
    if (err instanceof Waits) await besideTheirs(run);
    throw err;
  } finally {
    compare?.();
  }
}
// Whether somebody's own picture is a flat drawing is measured once, because the picture AI has to be told so.
async function lookFirst(run) {
  const project = store.getProject(run.projectId);
  if (project && isPainted(project) && await lookAtTheirs(project, mediaDir(project.id))) change(run, (p) => keepLooked(p, project));
}
// Whatever was made out of somebody's own pictures, and waits for their yes, is measured beside those pictures first, see src/approval/measured.js.
async function besideTheirs(run) {
  const project = store.getProject(run.projectId);
  if (!project) return;
  run.step = 'Comparing it with your pictures';
  const found = await measureOpen(project);
  if (found) change(run, (p) => keepMeasured(p, found));
}
function toCompare({ projectId, sceneId }) {
  const project = store.getProject(projectId);
  const scene = project?.scenes.find((s) => s.id === sceneId);
  if (!scene || inOneTake(project)) return null;
  const before = beforeOf(project, scene);
  const said = project.review?.[sceneId];
  // A scene that was kept is open again from here on, or the new version would never be shown.
  if (said?.state === 'kept') { delete project.review[sceneId]; store.saveProject(project); }
  return () => {
    const p = store.getProject(projectId);
    const now = p?.scenes.find((s) => s.id === sceneId);
    if (!now) return;
    const made = (before.clip || before.picture) && !sameFiles(before, filesNow(p, now));
    if (!made && !said) return;
    p.review = { ...p.review, [sceneId]: made ? { state: 'again', before, at: new Date().toISOString() } : said };
    store.saveProject(p);
  };
}

// Nothing goes on before somebody has answered. What is left to do then starts by itself after their last answer, see goesOn in src/approval.
function pause(run) {
  if (run.redoes) throw new Waits(); // what waited for them before still does
  const { projectId, then, count, ...job } = stillToDo(run) ?? {};
  const left = Object.fromEntries(Object.entries({ ...job, ...(['write', 'picture', 'clip'].includes(job.kind) && { then }), ...(job.kind === 'write' && { count }) }).filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false && v !== 0));
  change(run, (p) => { p.waiting = { ...left, for: 'yes' }; });
  throw new Waits();
}
const waits = (run, what, sceneId = null) => asksBefore(store.getProject(run.projectId), what, sceneId).length > 0;
// Whoever is drawn from somebody's own picture is drawn before the scenes, all of them at once, and so is whoever is new when they want to see them. Then
// it waits for their answers. sceneId: only for this scene.
async function drawnFirst(run, sceneId = null) {
  const look = () => store.getProject(run.projectId);
  if (!isPainted(look())) return;
  if (asksBefore(look(), 'painted', sceneId).some((a) => a.about === 'way')) pause(run);
  if (starNeeded(look())) await makeStar(run);
  for (;;) {
    letBy(run);
    const project = look();
    const next = project.scenes.filter((s) => !sceneId || s.id === sceneId).flatMap((s) => allToRedraw(project, s)).find((a) => asksAfter(project, a));
    if (!next) break;
    await redrawCharacter(run, next);
  }
  if (waits(run, 'painted', sceneId)) pause(run);
}
// What somebody wanted to be different, or once more, after they had seen it. Afterwards they are asked about the new ones. Whoever the scenes copy comes
// before the scenes.
async function redo(run) {
  const { kind, sceneId, instruction } = run;
  const itself = () => Object.assign(run, { kind, sceneId, instruction });
  for (;;) {
    letBy(run);
    const project = change(run, (p) => { for (const o of orders(p)) if (o.moment && !isMeeting(p)) orderDone(p, o); });
    const next = orders(project).find((o) => o.star || o.asset) ?? orders(project)[0];
    run.total = run.done + orders(project).length;
    if (!next) return;
    const { note = '' } = next;
    if (next.star) await makeStar(run, note);
    else if (next.asset) await redrawCharacter(run, needAsset(project, next.asset), { wish: note, anew: true });
    else if (next.moment) {
      Object.assign(run, { kind: 'meeting', sceneId: `again-${next.moment}` });
      try { await meet(run); } finally { itself(); }
    } else {
      const scene = project.scenes.find((s) => s.id === next.scene);
      if (note) corrected(project, scene.id, { files: filesNow(project, scene), field: 'visual', wish: note });
      Object.assign(run, { kind: 'picture', sceneId: scene.id, instruction: note });
      try { await makePicture(run, scene.id, { ordered: true }); } finally { itself(); }
    }
    change(run, (p) => orderDone(p, next));
    run.done += 1;
  }
}
// The same comes before everything that would copy, film or show the one they did not want. That is needed when the work on it was stopped, or the app was
// closed, and they press another button afterwards. Gives true when nothing else is left to do for that button.
const SHOWS = ['pictures', 'preview', 'video', 'picture', 'clip', 'join', 'take', 'fix', 'sizes', 'meeting'];
async function orderedFirst(run) {
  const { kind, sceneId } = run;
  const look = () => orders(store.getProject(run.projectId));
  const same = look().find((o) => (kind === 'star' ? o.star : kind === 'sheet' ? o.asset === sceneId : kind === 'picture' ? o.scene === sceneId : kind === 'meeting' && sceneId === `again-${o.moment}`));
  // What they want now for that very picture takes the place of what they wanted before.
  const newer = same && (run.instruction || run.spots || run.again || kind === 'meeting');
  if (newer) change(run, (p) => orderDone(p, same));
  if (!look().length || !(SHOWS.includes(kind) || (same && !newer)) || (kind === 'take' && ['join', 'finish', 'smooth'].includes(sceneId))) return false;
  run.rest = stillToDo(run); // when the app is closed meanwhile, the whole job begins once more
  try { await redo(run); } finally { Object.assign(run, { rest: undefined, done: 0, total: 0 }); }
  return !!same && !newer && !run.ask && !run.compare && run.tries === 1;
}

async function work(run) {
  if (run.kind === 'redo') { run.redoes = true; return redo(run); }
  if (run.kind === 'own') return dress(run);
  if (run.kind === 'write') {
    const wrote = await write(run);
    if (!run.then) return wrote;
    run.kind = run.then;
    keepLine();
  }
  if (await orderedFirst(run)) return;
  if (run.kind === 'fix') await fix(run);
  if (isFilm(store.getProject(run.projectId).options)) return makeEpisode(run);
  if (isComposite(store.getProject(run.projectId).options)) return makeComposite(run);
  if (run.kind === 'take') return filmTake(run);
  if (run.kind === 'meeting') return meet(run);
  if (run.kind === 'sizes') return trySizes(run);
  if (run.kind === 'look') return lookCloser(run);
  if (run.kind === 'sheet') return redrawCharacter(run, needAsset(store.getProject(run.projectId), run.sceneId), { wish: run.instruction, spots: run.spots, anew: true });
  if (run.kind === 'star') return makeStar(run);
  if (run.kind === 'voice') {
    await speak(run);
    if (run.mute) throw new Error(run.unspoken || 'The voice did not work.');
    return;
  }
  if (run.instruction && ['picture', 'clip'].includes(run.kind) && !isStage(store.getProject(run.projectId).options)) {
    await changeShot(run);
    if (!['video', 'preview'].includes(run.then)) return;
    Object.assign(run, { kind: run.then, instruction: '', rest: undefined });
    keepLine();
  }
  if (run.kind === 'clip' && !run.again && inScenes(store.getProject(run.projectId).options)) return makeScene(run, run.sceneId);
  if (run.kind === 'picture') {
    if (!run.again) await drawnFirst(run, run.sceneId);
    if (run.compare) return compareWays(run);
    if (!run.again && await waitsForYes(run)) return;
    run.total = run.again ? 1 : run.tries;
    for (; run.done < run.total; run.done += 1) await makePicture(run, run.sceneId);
    return;
  }
  if (run.kind === 'clip') {
    const project = store.getProject(run.projectId);
    if (isStage(project.options)) {
      await speak(run);
      return drawShot(run, run.sceneId);
    }
    if (!currentPicture(project, project.scenes.find((s) => s.id === run.sceneId))) {
      if (await waitsForYes(run)) return;
      await drawnFirst(run, run.sceneId);
      await makePicture(run, run.sceneId);
    }
    return makeClip(run, run.sceneId);
  }
  // Somebody who asks for the pictures first wants to see every scene, so every scene starts from its own picture and what they
  // approve is what moves. Straight to the video, scenes carry on from the clip before. In gaming nostalgia the approved pictures
  // are the moments that one long take passes through, so nothing has to be cut.
  if (['pictures', 'preview'].includes(run.kind) && store.getProject(run.projectId).options.kind !== 'nostalgia' && !isScenes(store.getProject(run.projectId).options)) {
    change(run, (p) => { for (const s of p.scenes) if (shotBefore(p, s) && !currentClip(p, shotBefore(p, s))) s.follows = false; });
  }
  // A film in one take grows out of its first picture. So only that one is made, and then somebody decides, see src/one-take.js.
  const onlyFirst = run.kind === 'video' && firstPictureMissing(store.getProject(run.projectId));
  // Look again after every job, so text changed in the page along the way is picked up.
  while (run.kind !== 'join') {
    letBy(run);
    if (['video', 'preview'].includes(run.kind) && !onlyFirst) await speak(run);
    const project = change(run, () => {});
    const stage = isStage(project.options);
    // A shot that carries on from the one before has no picture until that one moves.
    const canStart = (s) => ownPicture(project, s) || currentClip(project, shotBefore(project, s));
    const pictures = stage ? [] : project.scenes.filter((s, i) => !currentPicture(project, s) && !(onlyFirst && i > 0));
    const clips = ['pictures', 'preview'].includes(run.kind) || onlyFirst ? [] : project.scenes.filter((s) => !isStill(project, s) && !currentClip(project, s));
    // The parts that all pictures of a take are made from come first, and wait for a yes.
    const parts = pictures.some((s) => partsFor(project, s).length) ? missingParts(project) : [];
    estimate(run, project, pictures, clips, parts);
    if (parts.length) {
      await makeParts(run, parts[0]);
      run.done += 1;
      continue;
    }
    if (pictures.some((s) => partsFor(project, s).some((x) => toApprove(project).some((a) => a.name === x.name)))) {
      change(run, (p) => { p.waiting = { kind: run.kind, tries: run.tries }; });
      return;
    }
    if (project.waiting) change(run, (p) => { delete p.waiting; });
    const next = pictures.find(canStart);
    if (next) await drawnFirst(run);
    if (next) for (let n = 0; n < (ownPicture(project, next) ? run.tries : 1); n += 1) await makePicture(run, next.id);
    // All pictures stand beside the originals before the first of them moves, and before any of them comes into the finished video.
    else if (run.kind === 'video' && !onlyFirst && waits(run, 'filmed')) pause(run);
    else if (clips.length) await (stage ? drawShot : makeClip)(run, clips[0].id);
    else break;
    run.done += 1;
  }
  if (run.kind === 'pictures' || onlyFirst) return;
  await speak(run);
  await join(run);
}
const firstPictureMissing = (project) => inOneTake(project) && !currentPicture(project, project.scenes[0]) && !project.media?.[project.scenes[0].id]?.pictures.length;

// One scene to try things out: only the parts that it needs, and those wait for a yes too. Nothing else is made.
async function waitsForYes(run) {
  const look = () => { const project = store.getProject(run.projectId); return [project, partsFor(project, project.scenes[position(project, run.sceneId)])]; };
  for (;;) {
    const [project, parts] = look();
    const missing = parts.filter((p) => !currentPart(project, p));
    run.total = run.done + missing.length + 1;
    if (!missing.length) break;
    await makeParts(run, missing[0]);
    run.done += 1;
  }
  const [project, parts] = look();
  const asks = toApprove(project);
  run.done = 0;
  if (!parts.some((p) => asks.some((a) => a.name === p.name))) return false;
  change(run, (p) => { p.waiting = { kind: run.kind, sceneId: run.sceneId, tries: run.tries, ...(run.ask && { ask: true }), ...(run.compare && { compare: true }) }; });
  return true;
}

// ---------- What somebody noted in the review ----------
// First the likely cause is looked for, and the words are changed so that the mistake can't easily happen again. Then only the step that
// went wrong and the ones after it are made again, see src/repair.js. What was there before stays, to compare with. The steps are kept
// with the note, so a fix that was interrupted goes on where it was.
async function fix(run) {
  const noted = (p, id) => p.scenes.some((s) => s.id === id) && p.review?.[id]?.state === 'wrong'; // or somebody changed their mind meanwhile
  const look = (id) => { const project = store.getProject(run.projectId); return noted(project, id) ? { project, scene: project.scenes[position(project, id)], said: project.review[id] } : null; };
  const which = { free: freeBecause('voice') !== null };
  const ids = toFix(store.getProject(run.projectId), which).map((s) => s.id);
  const left = () => { const p = store.getProject(run.projectId); return toFix(p, which).flatMap((s) => todoOf(p, s)).length; };
  const all = left();
  const tell = () => { [run.total, run.done] = [all, Math.max(0, all - left())]; run.secondsLeft = fixSeconds(store.getProject(run.projectId)); run.estimatedAt = Date.now(); };
  const stoppable = (stop) => { run.kill = stop; };
  for (const id of ids) {
    letBy(run);
    const { project, scene, said } = look(id) ?? {};
    if (!said || said.steps) continue;
    run.workingOn = { sceneId: id, what: 'picture' };
    run.step = `Finding out why scene ${position(project, id) + 1} went wrong`;
    const { cause, steps, words, touch } = await putRight(project, scene, said, {
      change: (text, wish, what) => (what === 'picture' ? changePicture : changeMotion)(text, wish, stoppable),
      plan: (wrong, keeps) => changePlan({ project, scene, wrong, keeps, brief: writerBrief(project.setup ?? {}, project.options, project.assets) }, stoppable),
      one: (text, note) => oneThing(text, note, whoIsIn(project, scene), stoppable),
    });
    run.kill = null;
    check(run)();
    change(run, (p) => {
      if (!noted(p, id)) return;
      const s = p.scenes[position(p, id)];
      const before = beforeOf(p, s);
      // A scene that has no clip yet only gets its picture again.
      const todo = isStage(p.options) ? [] : [...steps].filter((x) => ['picture', 'clip'].includes(x) && before[x]);
      if (cause.step === 'sheet' && todo.length) todo.unshift('sheet');
      const { tried = [] } = p.review[id];
      p.review[id] = { ...p.review[id], steps: todo, before, cause, tried: [...tried, cause.step], ...(touch && { touch }) };
      for (const [key, value] of Object.entries(words)) s[key] = typeof value === 'string' ? value.slice(0, LIMITS.maxText) : value;
    });
  }
  const done = (id, step) => {
    change(run, (p) => { if (p.review?.[id]?.steps) p.review[id].steps = p.review[id].steps.filter((x) => x !== step); });
    tell();
  };
  tell();
  // The clean picture of a character comes first, once for all scenes that need it.
  const drawn = new Set();
  for (const id of ids) {
    const { project, said } = look(id) ?? {};
    if (!said?.steps.includes('sheet')) continue;
    const asset = project.assets?.find((a) => a.id === said.cause.asset);
    if (asset && !drawn.has(asset.id)) {
      drawn.add(asset.id);
      // What a person wrote about these scenes is put right in it. Without a word about it, it is painted from its description once more.
      const notes = ids.map((x) => look(x)?.said).filter((r) => r?.steps.includes('sheet') && r.cause.asset === asset.id && !r.by).map((r) => r.note?.trim()).filter(Boolean);
      await redrawCharacter(run, asset, { wish: [...new Set(notes)].join(' ').slice(0, 500), anew: true });
    }
    done(id, 'sheet');
  }
  if (waits(run, 'painted')) pause(run);
  // All pictures before the first clip, because the picture model and the video model don't fit into the memory together.
  for (const id of ids) if (look(id)?.said.steps.includes('picture')) { letBy(run); await makePicture(run, id, look(id).said.touch); done(id, 'picture'); }
  for (const id of ids) {
    letBy(run);
    const { project, scene, said } = look(id) ?? {};
    if (said?.steps.includes('clip')) {
      if (!isStill(project, scene)) {
        if (inScenes(project.options)) await makeScene(run, id);
        else {
          if (!currentPicture(project, scene)) await makePicture(run, id); // it carries on from a scene that was made again just now
          await makeClip(run, id);
        }
      }
      done(id, 'clip');
    }
    change(run, (p) => {
      if (!noted(p, id)) return;
      const { steps, edited, touch, ...rest } = p.review[id];
      p.review[id] = { ...rest, state: 'again', at: new Date().toISOString() };
    });
  }
  // Then the same again as before: the pictures, the quick preview or the whole video.
  const { exports: films = [], options } = store.getProject(run.projectId);
  const last = films.find((x) => x.film);
  Object.assign(run, { kind: !last ? 'pictures' : last.preview ? 'preview' : 'video', sceneId: null, done: 0, total: 0, workingOn: null });
  keepLine();
}
// What is still to be made for a noted scene.
function todoOf(project, scene) {
  const said = project.review[scene.id];
  if (said.steps) return said.steps;
  const cause = causeOf(project, scene, said);
  return [...(cause.step === 'sheet' ? ['sheet'] : []), ...stepsOf(cause, said)];
}
// How long that takes, in seconds. NaN before the first picture and the first clip on this Mac.
function fixSeconds(project) {
  const noted = toFix(project);
  const parts = noted.length && isFilm(project.options) ? partsOf(project) : {};
  return noted.reduce((n, scene) => {
    if (isFilm(project.options)) return n + (parts[scene.id]?.frames ?? 0) * usual('film');
    if (isStage(project.options)) return n;
    const steps = todoOf(project, scene);
    return n + steps.filter((x) => ['sheet', 'picture'].includes(x)).length * usual('picture') + (steps.includes('clip') && !isStill(project, scene) && currentClip(project, scene) ? scene.durationSec * usualClip(project.options.quality) : 0);
  }, 0);
}
// How long one picture and one second of a clip take on this Mac, in seconds. NaN before the first ones.
export const takesNow = (project) => ({ picture: usual('picture'), second: usualClip(project.options.quality) });
export function fixMinutes(project) {
  const seconds = fixSeconds(project) + 20; // and joining the video
  return Number.isFinite(seconds) ? Math.max(1, Math.round(seconds / 60)) : null;
}

// Whether a scene gets a picture of its own, and not the last frame of the clip before.
const ownPicture = (project, scene) => project.options.kind === 'nostalgia' || !shotBefore(project, scene);

// The change is saved. All that can be left is moving the scene again, or the whole video when that was asked for.
function changed(run, moves) {
  run.instruction = '';
  run.rest = run.then === 'video' ? { kind: 'video' } : moves ? { kind: 'clip', sceneId: run.sceneId } : null;
  keepLine();
}

// What somebody typed at a finished picture or clip. A changed picture moves again when it moved before.
async function changeShot(run) {
  const look = () => { const project = store.getProject(run.projectId); return [project, project.scenes[position(project, run.sceneId)]]; };
  let [project, scene] = look();
  corrected(project, scene.id, { files: filesNow(project, scene), field: run.kind === 'picture' ? 'visual' : 'motion', wish: run.instruction });
  if (run.kind === 'picture') {
    const moved = !!currentClip(project, scene);
    run.total = moved ? 2 : 1;
    await makePicture(run, run.sceneId);
    run.done = 1;
    changed(run, moved);
    [project, scene] = look();
    if (moved && !isStill(project, scene)) await (inScenes(project.options) ? makeScene : makeClip)(run, run.sceneId);
    return;
  }
  run.step = 'Working your change in';
  const motion = await changeMotion(scene.motion, run.instruction, (stop) => { run.kill = stop; });
  run.kill = null;
  check(run)();
  change(run, (p) => {
    const s = p.scenes[position(p, run.sceneId)];
    s.motion = motion.slice(0, LIMITS.maxText);
    if (s.direct) Object.assign(s.direct, readDirection(run.instruction));
  });
  changed(run, true);
  [project, scene] = look();
  if (inScenes(project.options)) return makeScene(run, run.sceneId);
  if (!currentPicture(project, scene)) await makePicture(run, run.sceneId);
  return makeClip(run, run.sceneId);
}
// The supplied pictures of a thing or character that a wish names, so that it comes out as it should.
const plainWords = (t) => t.toLowerCase().replace(/\b(gas|gasoline|petrol|jerry)\b/g, 'fuel');
function namedIn(project, wish) {
  const words = plainWords(wish);
  return usesOf(project).find((u) => !['place', 'style'].includes(u.type) && !u.person && (nameIn(u.name).test(wish) || plainWords(u.name).split(/\s+/).some((w) => w.length > 3 && words.includes(w))));
}

// One scene of the scene editor or of one long take, with every scene before it that it carries on from.
const inScenes = (options) => isScenes(options) || options.kind === 'nostalgia';
async function makeScene(run, sceneId, last = true) {
  const look = () => { const project = store.getProject(run.projectId); return { project, scene: project.scenes[position(project, sceneId)] }; };
  let { project, scene } = look();
  if (project.options.kind === 'nostalgia') {
    // The clip ends on the next picture, and every picture needs the place of the first one.
    const upTo = project.scenes.indexOf(scene) + 2;
    for (let missing; (missing = project.scenes.slice(0, upTo).find((s) => !currentPicture(project, s))); ({ project, scene } = look())) await makePicture(run, missing.id);
  }
  const before = shotBefore(project, scene);
  if (before && !currentClip(project, before)) await makeScene(run, before.id, false);
  ({ project, scene } = look());
  if (!currentPicture(project, scene)) await makePicture(run, sceneId);
  ({ project, scene } = look());
  if (!isStill(project, scene) && (last || !currentClip(project, scene))) await makeClip(run, sceneId);
}

// The lines that somebody pasted to be said word for word. They come as a list, and are kept beside who thought up the pictures for them.
const ownLines = ({ script }) => (Array.isArray(script) ? script : script?.lines);

async function write(run) {
  const project = store.getProject(run.projectId);
  // One that was replaced before is there word for word, with everything that was thought up for its pictures.
  if (run.draft >= EARLIER) {
    run.step = 'Taking the earlier story again';
    change(run, (p) => { takeEarlier(p, run.draft); dropUnusedMedia(p, neededScenes(p)); delete p.review; delete p.spare; });
    return { short: false, faults: [], why: null };
  }
  const { idea, options, episode, setup, uses, assets = [] } = project;
  const script = ownLines(project);
  const told = project.drafts?.all[run.draft ?? -1]; // somebody read the stories that were not chosen, and likes this one more
  run.step = isFilm(options) ? 'Writing the story' : 'Writing the shots';
  const count = setup ? planShots(setup, options).count : run.count;
  const story = isShort(options);
  const hero = options.kind === 'nostalgia';
  let written;
  const started = Date.now();
  let notice = null;
  let reason = 'the writer left too much out';
  let short = false;
  const mine = hero && ownScenes(idea);
  try {
    written = mine ? { title: '', people: options.people, scenes: sanitizeScenes(mine.scenes.slice(0, LIMITS.maxScenes).map((t, i) => ({ title: `Scene ${i + 1}`, visual: callHero(t, heroOf(project)?.name, nameIn), motion: callHero(t, heroOf(project)?.name, nameIn), follows: i > 0, mine: true }))) } : script && isFilm(options) ? linesOnly(script) : await writeShots({
      again: project.scenes.length > 0,
      id: project.id, idea, count, options, episode, script, told, uses, opening: !!project.opening, ...(setup && { brief: writerBrief(setup, options, assets) }), shape: newShape(project), first: !project.story,
      people: assets.filter((a) => a.kind === 'character').map((a) => a.name), learned: [...(project.wishes ?? []), ...(script || mine ? [] : tasteFor(modeIn(project), { idea }).wishes), ...lessons(project), ...toldTo('story', modeIn(project))], careful: toldTo('scenes', modeIn(project)),
      watched: !run.auto, // the Autopilot reads its stories itself, and writes down what it thought of them, see autopilot/making.js
    }, { onStop: (stop) => { run.kill = stop; }, stopped: () => run.stopping, onStep: (step) => { if (!run.stopping) run.step = step; } });
    // It was written again when something was missing. Whatever is still wrong is said, and a story that is far too short isn't filmed.
    short = !script && written.found?.some((f) => f.short);
    notice = [
      written.ready && `This story came with the app. "${isFilm(options) ? 'Write a new story from the idea' : 'Write new shots from the idea'}" gives you a new one.`,
      written.instead && `Claude could not write this one, because ${written.instead}. The free writer on this Mac did it.`,
      short && (written.story ? `This story has no real plot yet, so nothing was made from it: ${written.found.filter((f) => f.short).map((f) => f.text).join(' ')} Write a new story from the idea, or change the lines yourself.`
        : 'The story came out much too short, so nothing was made from it yet. Write a new story from the idea, or add to it yourself.'),
    ].filter(Boolean).join(' ') || null;
  } catch (err) {
    if (err.costUsd) change(run, (p) => { p.script = { by: 'template', costUsd: (p.script?.costUsd || 0) + err.costUsd, ...(script && { lines: script }) }; });
    check(run)();
    console.error(err);
    // Somebody only wanted another story of those that are there, so the present one is not thrown away for nothing.
    if (told) throw new Error(`The other story could not be taken, because ${err.message}. Nothing was changed.`);
    written = script ? plainShots(script, options.look) : { title: '', people: '', year: yearIn(idea), cast: story ? templateCast() : undefined, scenes: story ? storyTemplate(idea, count) : hero ? sanitizeScenes(heroTemplate(count)) : setup ? blankStoryboard(idea, count) : generateStoryboard(idea, count) };
    short = true;
    const why = err.instead ? `Claude could not write it (${err.instead}) and ${err.message}` : err.message;
    reason = why;
    notice = script ? `Your lines are all here, but the pictures are very plain, because ${why}. Write the shots again before making the video.`
      : setup && !story && !hero ? `The story could not be written, because ${why}. Fill in the shots yourself, or write new shots from the idea.`
      : `These shots come from a simple built-in template, because ${why}. Edit the text before making the video.`;
  }
  run.kill = null;
  check(run)();
  if (written.by) writeDown({ ...project, title: written.title || project.title }, { kind: 'script', by: written.by, prompt: [idea, ...written.scenes.map((s) => s.narration)].filter(Boolean).join('\n'), dollars: written.costUsd || undefined, seconds: (Date.now() - started) / 1000, faults: written.found?.length });
  change(run, (p) => {
    const before = p.scenes;
    // The Autopilot has a dull story written again by itself. What a person has replaced stays beside the new one.
    if (!run.auto && !told && !hero) keepStory(p);
    // The rest of the old story doesn't belong to this one. A video that was only the beginning of its story stays one.
    const test = !!p.later?.length;
    delete p.later;
    p.scenes = story ? paceStory(written.scenes, options.movement) : setup ? paceShots(written.scenes, setup, options) : written.scenes;
    p.notice = notice;
    if (isScenes(options)) {
      p.scenes = setStarts(p.scenes, p.opening, !!heroOf(p));
      if (p.opening && p.scenes[0]) {
        mediaOf(p, p.scenes[0].id).base = p.opening;
        useBase(p, p.scenes[0]);
        delete p.opening;
      }
      p.options.place ||= written.people;
      written.people = '';
    }
    if (written.by || written.ready) p.script = { by: written.by ?? 'app', costUsd: (p.script?.costUsd || 0) + (written.costUsd ?? 0), ...(script && { lines: script }) };
    if (story) p.toned = false;
    delete p.spare; // nobody has said a word of it, so the best free voice may step in
    if (told && written.by) p.drafts.is = run.draft; else if (written.drafts?.length > 1) p.drafts = { is: 0, all: written.drafts }; else if (!told) delete p.drafts;
    if (written.title) p.title = written.title;
    // Who and where a planned story is about, and what its checks still found, see src/production.
    delete p.story;
    if (written.story) {
      p.story = { ...written.story, found: [...written.found, ...written.notes].map(({ text }) => text) };
      setWritten(p, written.written);
    } else if (p.assets?.some((a) => a.written)) setWritten(p, []);
    p.options.people = written.people;
    if (written.cast) p.cast = options.kind === 'star' ? { ...written.cast, narrator: { ...written.cast.narrator, ...p.looks } } : written.cast;
    // The writer may call the hero by name.
    const { name } = (hero && heroOf(p)) || {};
    if (name) for (const s of p.scenes) for (const key of ['visual', 'motion']) s[key] = s[key].replace(nameIn(name), HERO);
    if (hero) {
      const brought = broughtBy(idea, p.uses ?? [], nameIn);
      const arc = options.guided && !mine && arcFor({ idea, brought, uses: p.uses ?? [], count });
      // The handover is what the story is about, so it is never left to chance.
      const own = written.by === 'claude' && brought && handsOver(p.scenes, brought);
      if (arc && !own) p.scenes = sanitizeScenes(inTakes(tellArc(p.scenes, arc), options.narrator));
      if (!mine && (written.by || arc)) tidyScenes(p.scenes, p.uses ?? [], brought, nameIn);
      if (arc && short && !options.narrator) {
        short = false;
        p.notice = `The app told the story in its own way, because ${reason}.`;
      }
      // What somebody wrote or changed themselves stays word for word.
      if (!mine) before.forEach((s, i) => { if (s.mine && i < p.scenes.length) p.scenes[i] = { ...s, follows: i > 0 && s.follows }; });
      if (mine?.before) p.notice = `Your scenes are used word for word. What you wrote before "Scene 1" is not in any picture: "${mine.before.slice(0, 120)}${mine.before.length > 120 ? '…' : ''}"`;
      // Written again, everything is made new, and the pictures from before stay as older versions to compare with.
      p.round = (p.round ?? 0) + 1;
      before.forEach(({ id }, i) => {
        const m = p.media?.[id];
        if (p.scenes[i] && m?.pictures.length && !m.recording && !m.pictures.some((v) => v.own)) p.scenes[i].id = id;
      });
    }
    if (!story && !hero) p.options.year ??= written.year ?? yearIn(idea) ?? (setup && setup.base !== 'pov' ? null : 1996);
    if (test) onlyBeginning(p, TEST_SECONDS);
    dropUnusedMedia(p, neededScenes(p));
    delete p.review;
  });
  // A template or half a story is only a starting point, so don't spend an hour turning it into a video.
  if (short) run.then = null;
  // For the Autopilot, which has it written again then: what is wrong with it.
  return { short, faults: (written.found ?? []).filter((f) => f.short).map((f) => f.text), why: short ? reason : null };
}

// How the story of a video is built. Two videos of one kind in a row are not built alike, and somebody who asks for a new story gets one
// that is built in another way, see production/direction.js.
function newShape(project) {
  const direction = directionOf(project);
  if (!direction) return undefined;
  const others = store.listProjects().slice(0, 40).filter((p) => p.id !== project.id).map((p) => store.getProject(p.id));
  return shapeFor(project.idea, direction, { used: others.filter((p) => p?.story && p.setup?.base === project.setup.base).map((p) => p.story.shape ?? 'plan'), not: project.story ? project.story.shape ?? 'plan' : null });
}

// The length and movement that the settings ask for, and no words in a video without any. When only a few scenes move, it is those in
// which the story turns.
function paceShots(scenes, setup, options) {
  const { each } = planShots(setup, options);
  return scenes.map((s, i) => ({
    ...s, durationSec: each, narration: isSilent(options) ? '' : s.narration,
    still: options.movement === 'none' || (options.movement === 'few' && (s.plan ? !JOBS[s.plan.job]?.moves : i % 3 !== 0)),
  }));
}

// A voice may fail once for no good reason, so it is asked twice.
async function twice(run, ask) {
  try {
    return await ask();
  } catch (err) {
    check(run)();
    console.error(err.message);
    return ask();
  }
}
// After that, a video that somebody makes goes on without its words and says so. At night nobody would see that, and a story without its words
// is nothing, so there the whole step has failed and is tried again later.
function staysMute(run, err) {
  check(run)();
  console.error(err);
  if (run.auto) throw new Error(`The voice did not work. ${err.message}`);
  run.mute = true;
}

// Make the voice for every shot whose words changed. A voice that fails is left out, with a warning.
async function speak(run) {
  if (run.mute) return;
  let project = store.getProject(run.projectId);
  if (needsTake(project, { better: !run.tried })) return recordLines(run, project);
  project = backToBest(run, project);
  const waiting = () => project.scenes.filter((s) => needsSpeech(project, s));
  if (waiting().some((s) => !mediaOf(project, s.id).recording)) {
    project = await giveTones(run, project);
    if (isEleven(voiceNow(project))) project = await actLines(run, project);
  }
  const { options } = project;
  const scenes = waiting();
  if (!scenes.length) return;
  run.step = 'Recording the voice';
  const dir = mediaDir(project.id);
  fs.mkdirSync(dir, { recursive: true });
  const lines = scenes.map((s) => {
    const { recording } = mediaOf(project, s.id);
    const file = `speech-${shortId(s.id)}-${Date.now()}.wav`;
    return { pieces: speechPlan(project, s), file, key: speechKey(project, s), target: path.join(dir, file), recording: recording && path.join(dir, recording.file) };
  });
  let made;
  try {
    made = await twice(run, () => speakLines(lines, { voice: voiceNow(project), pitch: options.pitch, story: isQuick(options), workDir: path.join(store.projectDir(project.id), 'speech') },
      (child) => { run.kill = () => child.kill('SIGKILL'); }));
  } catch (err) {
    return staysMute(run, err);
  } finally {
    run.kill = null;
  }
  check(run)();
  change(run, (p) => {
    scenes.forEach(({ id }, i) => {
      if (p.scenes.some((s) => s.id === id)) setSpeech(p, id, { file: lines[i].file, ...made[i], key: lines[i].key }, neededFiles(p));
      else fs.rmSync(lines[i].target, { force: true });
    });
    followVoice(p, scenes);
  });
}

// ---------- A voice from ElevenLabs ----------
// When it can't be asked, a free voice of this Mac steps in for the whole video, so no video changes its voice halfway, and the video
// says why. As soon as the chosen one can be asked again, it speaks again.
const ELEVEN = 'eleven';
const backToBest = (run, project) => (couldSpeakBetter(project) && !run.tried?.includes(ELEVEN) ? change(run, (p) => { delete p.spare; }) : project);
async function stepIn(run, why) {
  // In the film that somebody has a direction for, the Autopilot never lets another voice speak. They say who does, and one press is one try, see autopilot/lines.js.
  if (run.chosen || (run.auto && store.getProject(run.projectId).direction)) throw Object.assign(new Error(`Nobody has said your lines yet, because ${why}.`), { final: true });
  run.tried = [...(run.tried || []), ELEVEN];
  const voice = await spareVoice(kindOf(store.getProject(run.projectId)));
  return change(run, (p) => { p.spare = { voice, why }; });
}
const howToAct = (project, run) => {
  const { lively, pace } = VOICED[kindOf(project)];
  return { voice: elevenVoice(project.options.voice), lively, pace, calm: !isQuick(project.options), onStop: (stop) => { run.kill = stop; } };
};

// Every line of a town story is told how to say it, once, before a voice speaks in it for the first time. A voice that acts does just that,
// and a free one says at least a whisper more quietly and a chase faster, see delivery.js. A planned story has this from its writer, and a
// finished one brings it along. toned: false as soon as a new story is there, true once it was asked about.
async function giveTones(run, project) {
  const { options, scenes, toned } = project;
  const voice = voiceNow(project);
  // In a film that somebody has a direction for, the moment of its story says how, see composite/how-said.js.
  if (project.direction && isEleven(voice)) return change(run, (p) => giveNotes(p, p.scenes.filter((s) => needsSpeech(p, s) && !mediaOf(p, s.id).recording)));
  const made = scenes.some((s) => mediaOf(project, s.id).speech || mediaOf(project, s.id).clips.length);
  // What this voice has said already stays as it is, also in a version that was brought back.
  const spoken = isEleven(voice) ? project.voiceCredits && (toned === undefined || made) : made;
  if (!isShort(options) || !voice || toned || spoken || scenes.some((s) => s.say)) return project;
  run.step = 'Thinking about how to say every line';
  const tones = await tonesFor(scenes.map((s) => s.narration), options.kind, (stop) => { run.kill = stop; });
  run.kill = null;
  check(run)();
  return change(run, (p) => {
    p.toned = true;
    if (tones) for (const s of p.scenes) s.say = tones[scenes.findIndex(({ id }) => id === s.id)] || '';
  });
}

// Says the lines of a video that is told scene by scene. Every line is kept, so a change that is taken back costs nothing.
async function actLines(run, project) {
  if (!canPerform()) return stepIn(run, freeBecause('voice') ?? whyNot());
  run.step = `Recording ${nameOf(project.options.voice)}`;
  const dir = path.join(store.projectDir(project.id), 'voice');
  const lines = project.scenes.filter((s) => hasWords(s) && !mediaOf(project, s.id).recording).map((s) => {
    const key = speechKey(project, s);
    return { id: s.id, key, ...spokenLine(project, s), file: path.join(dir, `${key}.wav`), notes: path.join(dir, `${key}.json`) };
  });
  try {
    fs.mkdirSync(dir, { recursive: true });
    const started = Date.now();
    const { credits, said } = await sayLines(lines, { ...howToAct(project, run), workDir: dir });
    if (said.length) writeDown(project, { kind: 'voice', by: nameOf(project.options.voice), prompt: said.map(asked).join('\n'), credits, seconds: (Date.now() - started) / 1000 });
    tidyLines(dir, new Set(lines.map((l) => l.key)));
    return change(run, (p) => {
      if (credits) p.voiceCredits = (p.voiceCredits || 0) + credits;
      const fresh = lines.filter((l) => p.scenes.some((s) => s.id === l.id) && (said.includes(l) || mediaOf(p, l.id).speech?.key !== l.key));
      fs.mkdirSync(mediaDir(p.id), { recursive: true });
      for (const { id, key, file, notes, text, say, take } of fresh) {
        const name = `speech-${shortId(id)}-${Date.now()}.wav`;
        fs.copyFileSync(file, path.join(mediaDir(p.id), name));
        setSpeech(p, id, { file: name, ...store.readJson(notes, {}), key, by: ELEVEN }, neededFiles(p));
        noteTake(p, id, { voice: project.options.voice, text, say, take }, neededFiles(p));
      }
      followVoice(p, fresh);
    });
  } catch (err) {
    check(run)();
    console.error(err.message);
    return stepIn(run, err.message);
  } finally {
    run.kill = null;
  }
}

// A planned scene is as long as its line needs, so the picture never waits for the voice. Clips that are finished stay as they are. room: in
// the AI Lab another version of this line may take longer, see lab/variables.js. A scene of own files gets its time in composite/words.js.
function followVoice(p, spoken) {
  const { each } = p.setup ? planShots(p.setup, p.options) : {};
  for (const scene of p.scenes) {
    if (scene.composite && spoken.some((s) => s.id === scene.id)) givesTime(p, scene);
    const { seconds } = (scene.plan && spoken.some((s) => s.id === scene.id) && !currentClip(p, scene) && currentSpeech(p, scene)) || {};
    if (seconds) scene.durationSec = lengthFor(seconds * (p.lab?.room?.[scene.id] ?? 1), { least: isQuick(p.options) ? 2 : each, most: LIMITS.maxDuration });
  }
}

const withoutSean = () => (canPerform() ? null : { why: freeBecause('voice') ?? (onlyHere() ? '"Only on this Mac" is switched on' : 'ElevenLabs is not connected'), chosen: true });

// The emotional narrator says all lines in one take. When he can't, a voice of this Mac says them, and the video says why.
async function takesOf(run, project) {
  const how = { workDir: path.join(store.projectDir(project.id), 'listen'), onStop: (stop) => { run.kill = stop; } };
  const makers = { sean: recordTake, here: recordHere, spare: recordSpare };
  // Not having ElevenLabs is a choice, so then nothing went wrong and the video counts as finished.
  run.instead ??= withoutSean();
  const [first, ...others] = narrators().filter((by) => !(run.tried || []).includes(by));
  let worse = null;
  for (const by of [first, ...others]) {
    if (by !== 'sean') run.step = by === 'here' ? 'Recording the voice on this Mac, which takes a few minutes' : 'Recording a free voice';
    try {
      return await makers[by](project, how);
    } catch (err) {
      check(run)();
      console.error(err.message);
      worse = err;
      run.tried = [...(run.tried || []), by];
      if (by !== 'spare') run.instead = { why: err.message, chosen: false };
    }
  }
  throw new Error(`${run.instead.why}, and ${worse.message}`);
}
async function recordLines(run, project) {
  run.step = 'Recording the narrator';
  try {
    const takes = await takesOf(run, project);
    check(run)();
    change(run, (p) => {
      for (const { sceneId, ...take } of takes) {
        if (p.scenes.some((s) => s.id === sceneId)) setTake(p, sceneId, take);
        else fs.rmSync(path.join(mediaDir(p.id), take.file), { force: true });
      }
    });
  } catch (err) {
    staysMute(run, err);
    run.unspoken = err.message;
  } finally {
    run.kill = null;
  }
}

// Whether a job of the engine stands still. A picture takes a minute or two on this Mac. A clip may take much longer, but the engine writes a
// line after every step of it, so half an hour without any is too long.
const PATIENCE = { picture: 20, clip: 90, line: 30 }; // minutes
function standsStill({ graph }) {
  const clip = Object.values(graph).some((node) => node.inputs?.num_frames);
  const most = (Number(process.env.NOSTALGIA_PATIENCE_MINUTES) || (!clip ? Math.max(PATIENCE.picture, (4 * (usual('picture') || 0)) / 60) : ownsComfy() ? PATIENCE.line : PATIENCE.clip)) * 60000;
  let [size, since] = [logSize(), workClock()];
  return () => {
    if (clip && ownsComfy() && logSize() !== size) [size, since] = [logSize(), workClock()];
    return workClock() - since > most;
  };
}

// Run one ComfyUI job. If the engine crashed or hangs and this app runs it, start it again and retry once. risky: a job that this Mac may be
// too small for. It has only one try, and that many seconds.
export async function generate(run, build, target, { risky = null } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    check(run)();
    if (!(await comfyRunning())) run.step = 'Starting the AI engine';
    await ensureComfy(check(run));
    const { label, job } = await build();
    check(run)();
    run.step = label;
    const stopWatching = watchMemory();
    const started = workClock();
    const stood = standsStill(job);
    const waiting = () => {
      check(run)();
      if (risky && workClock() - started > risky * 1000) throw new Error('It took far too long.');
      if (!risky && stood()) throw Object.assign(new Error(attempt ? 'The AI engine did not get any further, not even after it was started again. Restarting your Mac helps then.' : 'The AI engine did not get any further, so it is started again.'), { engineLost: true });
    };
    try {
      const report = await runJob(job, target, waiting);
      job.measured = { seconds: (workClock() - started) / 1000, mac: await stopWatching(), model: report?.memory ?? null, arrived: report?.pictures ?? null };
      return;
    } catch (err) {
      stopWatching();
      if (risky && !run.stopping) await stopComfy(); // or it would go on in the background
      if (risky || !err.engineLost || attempt > 0) throw err;
      console.error(err.message);
      await stopComfy();
    }
  }
}

const position = (project, sceneId) => {
  const i = project.scenes.findIndex((s) => s.id === sceneId);
  if (i < 0) throw new Error('That shot no longer exists.');
  return i;
};
const shortId = (id) => id.replaceAll('-', '').slice(0, 8);

// Redraw whoever is in the user's picture in the chosen style, once, so every shot can copy the same star.
// wish: what should be different in the one that is there. No shot copies it before somebody has seen it beside their picture, see src/approval.
async function makeStar(run, wish = '') {
  if (starNeedsWay(store.getProject(run.projectId))) pause(run);
  const file = `star-${Date.now()}.png`;
  const target = path.join(mediaDir(run.projectId), file);
  const started = Date.now();
  let made;
  let job;
  await generate(run, async () => {
    made = store.getProject(run.projectId);
    const { reference, options } = made;
    const from = wish && currentStar(made)?.file;
    const how = from ? { prompt: touchPrompt(wish, 0, sheetLook({ kind: 'character' }, options)), images: [await uploadFrom(made, from)] }
      : reference.way === 'create' ? { prompt: sheetPrompt({ kind: 'character', name: 'the main character', description: reference.words }, options) }
      : { prompt: starPrompt(options), image: await uploadFrom(made, reference.file) };
    job = { ...pictureGraph({ ...how, seed: newSeed() }), from: from ? [from] : reference.way === 'create' ? [] : [reference.file] };
    return { label: from ? 'Changing your star' : 'Drawing your star', job };
  }, target);
  remembered(run, 'sheet', file, job);
  remember('picture', (Date.now() - started) / 1000);
  change(run, (p) => setStar(p, file, made, job.recipe.prompt));
}

// A photo of a real person among the added characters becomes a made character first, once. Who or where a story is about is drawn from
// the description, alone, so that every scene can copy it. wish: what should be different in the picture that is there, or spots: what somebody
// drew over in it. Only that is changed then, and the rest of it stays. anew: a whole new one is wanted, also when the one from before would fit.
async function redrawCharacter(run, asset, { wish: said = '', spots = null, anew = false } = {}) {
  // Nothing is drawn from somebody's own picture before they have said how it may be used, see src/approval.
  if (needsWay(asset, store.getProject(run.projectId).options)) pause(run);
  const file = `${asset.kind}-${asset.id}-${Date.now()}.png`;
  let options;
  let job;
  const { options: chosen } = store.getProject(run.projectId);
  const now = said.trim() || spots ? cleanPicture(asset, chosen) : null;
  const wish = now ? said.trim().replace(/[^.!?]$/, '$&.') : '';
  const before = now || anew ? null : pictureBefore(asset, chosen); // somebody changed the words by hand
  let looks = null; // how they look then
  let order = before && `The ${whatIs(before.description)} is ${asset.description.replace(/^(An?|The) /, (w) => w.toLowerCase())}`;
  if (now && spots) looks = wish && addLooks(asset.description, wish);
  else if (now) {
    run.step = `Thinking about how ${asset.name} looks then`;
    const right = await oneThing(asset.description, wish, [], (stop) => { run.kill = stop; }, changeLooks);
    run.kill = null;
    check(run)();
    [order, looks] = right ? [right.order, right.visual] : [wish, await changeLooks(asset.description, wish)];
  }
  await generate(run, async () => {
    const project = store.getProject(run.projectId);
    ({ options } = project);
    const from = now ?? before?.file;
    if (from) {
      const image = await (spots ? uploadCovered(project, from, spots) : uploadFrom(project, from));
      job = { ...pictureGraph({ prompt: spots ? wipePrompt(wish, wish ? whereIs(spots) : '') : touchPrompt(order, 0, isDrawn(options) ? sheetLook(asset, options) : ''), images: [image], seed: newSeed() }), from: [from], ...(spots && { spots }) };
      return { label: `Changing the picture of ${asset.name}`, job };
    }
    const own = comesFromFile(asset);
    const how = own ? { prompt: adaptPrompt(asset, options), image: await uploadFrom(project, asset.file) } : { prompt: sheetPrompt(asset, options) };
    job = { ...pictureGraph({ ...how, seed: newSeed() }), from: own ? [asset.file] : [] };
    return { label: `Drawing ${asset.name}`, job };
  }, path.join(mediaDir(run.projectId), file));
  if (job.spots) await layOver(run.projectId, file, job);
  // Somebody's own place keeps its light. When that doesn't work, they see the picture as the AI has made it.
  const at = (f) => path.join(mediaDir(run.projectId), f);
  const light = asset.kind === 'place' && comesFromFile(asset) && !now && !before && await keepLight(at(asset.file), at(file), options).catch((err) => { console.error(`${asset.name} kept the light of the AI: ${err.message}`); return false; });
  remembered(run, 'sheet', file, job);
  change(run, (p) => setRedrawn(p, asset.id, file, options, asset.description && looks && looks.length <= 300 ? looks : null, { asks: asksAfter(p, asset), words: job.recipe.prompt, light }));
}
// Only what somebody drew over is taken from the new picture, and the rest of the old one stays pixel for pixel.
async function layOver(projectId, file, job) {
  const at = (f) => path.join(mediaDir(projectId), f);
  const raw = at(`raw-${file}`);
  fs.renameSync(at(file), raw);
  try { await layIn(at(job.from[0]), raw, job.spots, at(file)); } finally { fs.rmSync(raw, { force: true }); }
}

// Which finished picture a new one copies the people and style from: the star, or the first earlier picture. A cartoon hero is
// copied from the first picture that shows the hero.
function modelFor(project, i, now = currentPicture) {
  const star = currentStar(project);
  // A planned video has clean pictures of its characters and places instead, see assets.js. A whole scene would bring its people along.
  if (star || !project.options.sameLook || project.story) return star;
  // Somebody's own character goes along as a clean picture. Beside a finished scene with the same one in it, the AI painted them twice.
  const theirs = project.options.kind === 'nostalgia' ? [] : broughtInto(project, project.scenes[i]).filter((a) => a.kind === 'character');
  const earlier = project.scenes.slice(0, i).filter((s) => now(project, s) && !theirs.some((a) => isInShot(project, s, a)));
  const best = project.options.kind === 'nostalgia' && hasHero(project.scenes[i].visual) && earlier.find((s) => hasHero(s.visual));
  const scene = best || earlier[0];
  if (!scene) return null;
  const picture = now(project, scene);
  // The can in the viewer's hand belongs to that one scene only.
  return { ...picture, file: picture.without || picture.file, hero: hasHero(scene.visual) };
}

// The pictures a new one copies from, as many as the engine takes (limit), and what they show. Characters always come from the supplied pictures and never
// from an earlier scene, so they can't change a little more with every scene.
const VIEWS = 4;
async function referencesFor(project, i, scene, limit) {
  const model = modelFor(project, i);
  if (project.options.kind !== 'nostalgia') return { files: model ? [model.file] : [] };
  // An earlier scene already shows the place, with the same light, so it is the better reference for it.
  let used = usedIn(project, scene);
  if (model && heroOf(project)) {
    const sky = `sky-${model.file}`;
    const target = path.join(mediaDir(project.id), sky);
    if (!fs.existsSync(target)) await skyOf(path.join(mediaDir(project.id), model.file), target);
    model.file = sky;
  }
  if (model) {
    used = used.filter((u) => u.type !== 'place');
    const things = used.filter((u) => u.type !== 'character').length;
    // Without a free picture of its own, it stands beside the things.
    if (limit <= 2 && things && used.length > things) used = [...used.slice(0, VIEWS + used.length - things - 1), { type: 'scene', name: '', withHero: model.hero, pictures: [model.file] }];
  }
  if (scene.refs) used = used.filter((u) => u.type === 'scene' || u.pictures.some((f) => scene.refs.includes(f)));
  const sheets = [];
  const files = [];
  const about = (u, views, more) => ({ type: u.type, name: u.name, description: u.description, person: u.person, drawn: u.drawn, way: u.way, seen: u.seen, size: u.size, withHero: u.withHero, hero: u === heroOf(project), views, ...more });
  if (limit > 2) {
    // Every picture on its own, at its full size: one of each first, then more sides of the first character.
    const sort = (u) => ['character', 'vehicle', 'prop', 'place', 'scene', 'style'].indexOf(u.type);
    const chosen = (u) => (scene.refs && u.type !== 'scene' ? u.pictures.filter((f) => scene.refs.includes(f)) : u.pictures);
    const all = [...used].sort((a, b) => sort(a) - sort(b)).slice(0, limit);
    const spare = all[0]?.type === 'character' ? chosen(all[0]).slice(1, 1 + limit - all.length - (model && !all.some((u) => u.type === 'scene') ? 1 : 0)) : [];
    for (const [u, file, again] of all.flatMap((u, n) => [[u, chosen(u)[0]], ...(n ? [] : spare.map((f) => [u, f, true]))])) {
      files.push(file);
      sheets.push({ kind: u.type === 'character' ? 'characters' : 'things', shows: [about(u, 1, { again })] });
    }
    if (model && files.length < limit && !all.some((u) => u.type === 'scene')) {
      files.push(model.file);
      sheets.push({ kind: 'scene', hero: model.hero });
    }
    return { files, sheets };
  }
  for (const [kind, all] of [['characters', used.filter((u) => u.type === 'character')], ['things', used.filter((u) => u.type !== 'character')]]) {
    const shows = all.slice(0, VIEWS);
    if (!shows.length) continue;
    // One alone is shown from several sides. Several together get one picture each.
    const pictures = shows.length === 1 ? shows[0].pictures.slice(0, VIEWS) : shows.map((u) => u.pictures[0]);
    let [file] = pictures;
    if (pictures.length > 1) {
      file = `sheet-${fingerprint(pictures)}.png`;
      const target = path.join(mediaDir(project.id), file);
      if (!fs.existsSync(target)) await referenceSheet(pictures.map((f) => path.join(mediaDir(project.id), f)), target);
    }
    files.push(file);
    sheets.push({ kind, shows: shows.map((u) => about(u, shows.length === 1 ? pictures.length : 1)) });
  }
  if (model && files.length < 2) {
    files.push(model.file);
    sheets.push({ kind: 'scene', hero: model.hero });
  }
  return { files, sheets };
}

// The scene and the settings, with the words for whoever and whatever of the library is made anew, see tellAnew in library.js.
const toldAnew = (project, scene) => (project.options.kind === 'nostalgia' ? [{ ...scene, visual: tellAnew(project, scene.visual) }, { ...project.options, people: peopleOf(project) }] : [scene, project.options]);
// What a scene that isn't part of a take would send, for the page: see src/plan.js.
export async function planAlone(project, scene, limit) {
  const visual = inTwoSteps(project, scene) ? withoutCan(scene.visual) : scene.visual;
  const { files, sheets } = await referencesFor(project, project.scenes.indexOf(scene), { ...scene, visual }, limit);
  const written = picturePrompt(...toldAnew(project, { ...scene, visual }), files.length > 0, sheets);
  return { files, prompt: scene.prompt || written, written };
}

// Everything needed to make a picture or clip again: what the model was told, its settings and the seed. It stays with the
// version, and in a list for the whole video that is never cleaned up.
function keepRecipe(run, sceneId, kind, file, job) {
  const made = { ...job.recipe, from: job.from, ...(job.spots && { spots: job.spots }), madeAt: new Date().toISOString(), ...(job.measured && { measured: job.measured }) };
  fs.appendFileSync(path.join(store.projectDir(run.projectId), 'recipes.jsonl'), `${JSON.stringify({ file, kind, sceneId, ...made })}\n`);
  remembered(run, kind, file, job, sceneId);
  return made;
}
// The same for the record of all videos, which can be searched, see src/record.js.
const remembered = (run, kind, file, job, sceneId = null) => writeDown(store.getProject(run.projectId), { kind, file, sceneId, ...job.recipe, from: job.from, seconds: job.measured?.seconds, memory: job.measured?.mac?.most });
function recipeOf(project, kind, sceneId, file) {
  return ['picture', 'clip'].includes(kind) ? mediaOf(project, sceneId)[`${kind}s`].find((v) => v.file === file)?.made : null;
}
const stillThere = (project, file) => {
  const full = path.join(mediaDir(project.id), file);
  if (!fs.existsSync(full)) throw new Error('A picture that this one was made from has been deleted, so it cannot be made exactly again.');
  return full;
};
const uploadFrom = (project, file) => uploadImage(stillThere(project, file));
// The same without what somebody drew over, see wipe.js.
async function uploadCovered(project, file, spots) {
  const covered = path.join(mediaDir(project.id), `covered-${Date.now()}.png`);
  await cover(stillThere(project, file), spots, covered);
  try { return await uploadImage(covered); } finally { fs.rmSync(covered, { force: true }); }
}

// The pictures have the shape of the usual clips. For any other size they are cut to its shape first, so that nothing gets squeezed.
async function fitted(project, file, quality) {
  if (['full', 'draft'].includes(quality) || !Object.hasOwn(CLIP_SIZES, quality)) return file;
  const name = `fit-${quality}-${path.parse(file).name}.png`;
  const [from, target] = [file, name].map((f) => path.join(mediaDir(project.id), f));
  if (fs.existsSync(from) && !fs.existsSync(target)) await fitPicture(from, target, CLIP_SIZES[quality]);
  return name;
}

const inTwoSteps = (project, scene) => project.options.kind === 'nostalgia' && carriesCan(scene.visual);

// How many pictures the engine copies from at once. One that was open before the update still takes two.
async function engineLimit(run) {
  if (!(await comfyRunning())) run.step = 'Starting the AI engine';
  await ensureComfy(check(run));
  return (await canCopyFour()) ? REFERENCES : 2;
}
// Makes one picture with FLUX and keeps how, for src/take.js.
const painter = (run, sceneId) => {
  const paint = async (says, { prompt, from, seed, width, height, steps }, name) => {
    let job;
    const started = Date.now();
    await generate(run, async () => {
      const project = store.getProject(run.projectId);
      job = { ...pictureGraph({ prompt, seed, width, height, steps, images: await Promise.all(from.map((f) => uploadFrom(project, f))) }), from };
      return { label: says, job };
    }, path.join(mediaDir(run.projectId), name));
    remember('picture', (Date.now() - started) / 1000);
    return keepRecipe(run, sceneId, 'picture', name, job);
  };
  return paint;
};
async function makeParts(run, part) {
  run.workingOn = { sceneId: part.name, what: 'picture' };
  const limit = await engineLimit(run);
  const made = await makePart({ project: store.getProject(run.projectId), part, paint: painter(run, part.name), limit });
  check(run)();
  change(run, (p) => setPart(p, part.name, made));
}
// The same scene, words and seed in every way there is. One that fails, for example because the memory isn't enough, doesn't stop the others.
async function compareWays(run) {
  const { sceneId } = run;
  change(run, (p) => {
    const scene = p.scenes[position(p, sceneId)];
    p.options.approve = true;
    // The way stays, and with it every finished picture, until somebody chooses another one. Only a way without a can to approve can't.
    if (wayOf(p).whole && !wayOf(p).laid) p.options.way = 'plain';
    if (!inTake(p, scene)) p.options.place = true;
    scene.seed ??= p.options.seed ?? newSeed();
  });
  if (await waitsForYes(run)) return;
  const media = (f) => path.join(mediaDir(run.projectId), f);
  change(run, (p) => {
    for (const { file } of p.compared?.ways ?? []) if (file) fs.rmSync(media(file), { force: true });
    p.compared = { sceneId, ways: [] };
  });
  run.total = COMPARED.length;
  for (const [n, { id, way, again, title, about }] of COMPARED.entries()) {
    run.workingOn = { sceneId, what: 'picture' };
    const limit = await engineLimit(run);
    const saved = store.getProject(run.projectId);
    const project = { ...saved, options: { ...saved.options, way } };
    const file = `compare-${id}-${Date.now()}.png`;
    const paint = painter(run, sceneId);
    let result;
    try {
      const { made, checks, bare, without } = await takePicture({ project, scene: project.scenes[position(project, sceneId)], file, limit, tries: again, hand: partNamed(project, 'hand'), paint: (_, job, name) => paint(`Version ${n + 1} of ${COMPARED.length}: ${title}`, job, name) });
      result = { id, way, title, about, file, made, checks, bare, without };
    } catch (err) {
      check(run)();
      if (err instanceof Stopped) throw err;
      console.error(err);
      result = { id, way, title, about, error: err.message };
    }
    change(run, (p) => { p.compared.ways.push(result); });
    run.done += 1;
  }
}
// The version somebody likes best becomes the picture of its scene, and the way every scene is made from now on.
export async function chooseWay(project, id) {
  const chosen = project.compared?.ways.find((w) => w.id === id && w.file);
  const scene = project.scenes.find((s) => s.id === project.compared?.sceneId);
  if (!chosen || !scene) throw Object.assign(new Error('That version no longer exists.'), { status: 404 });
  project.options.way = chosen.way ?? id;
  project.compared.chosen = id;
  const { made, checks, bare, without } = chosen;
  // The other scenes begin with the same seed, so that the character comes out as much alike as it can.
  project.options.seed ??= made.seed;
  const file = `picture-${shortId(scene.id)}-${Date.now()}.png`;
  fs.copyFileSync(path.join(mediaDir(project.id), chosen.file), path.join(mediaDir(project.id), file));
  addVersion(project, scene.id, 'picture', { file, key: keyOfPicture(project, scene), made, checks, bare, without });
  await freshCans(project);
}
// Lays the can into the finished pictures once more, so that those from before an update get a clean one too. Nothing is painted, and
// a picture that moves already stays as it is.
export async function freshCans(project) {
  const at = (f) => path.join(mediaDir(project.id), f);
  let changed = false;
  for (const m of Object.values(project.media ?? {})) {
    for (const v of m.pictures ?? []) {
      if (v.file !== m.picture || !v.made?.over || !v.made.way || v.made.tidy === TIDY || !v.without || !fs.existsSync(at(v.without)) || !fs.existsSync(at(v.made.over.file)) || m.clips?.some((c) => c.picture === v.file)) continue;
      const file = v.file.replace(/(-t\d+)?\.png$/, `-t${TIDY}.png`);
      await layHeld(project, v.without, file, v.made.over);
      m.picture = file;
      Object.assign(v, { file, made: { ...v.made, tidy: TIDY } });
      changed = true;
    }
  }
  // Fists and headlights were once taken for faces, so what was said to show a second character is looked at once more. Somebody waits for
  // the video to open, so a few at a time.
  const twice = Object.values(project.media ?? {}).map((m) => m.pictures?.find((v) => v.file === m.picture && !v.counted && v.checks?.some((c) => c.text === SECOND))).filter(Boolean);
  for (let i = 0; i < twice.length; i += 6) {
    await Promise.all(twice.slice(i, i + 6).map(async (v) => {
      const people = await countPeople(at(v.without && fs.existsSync(at(v.without)) ? v.without : v.file));
      if (!Number.isFinite(people)) return;
      if (people < 2) v.checks = v.checks.filter((c) => c.text !== SECOND);
      v.counted = true;
      changed = true;
    }));
  }
  return changed;
}

// Something that is still to be drawn or painted first has no file yet, see asIfDrawn in assets.js.
export const isLater = (file) => file.startsWith('later-');
// What the picture AI gets for a scene that is painted anew: { prompt, from, gets, left }, its words and its pictures in their order. The page shows exactly
// the same before anything is made, see whatGoesIn in src/approval. gets: what each picture is, [{ name, sort, asset, of }]. left: whoever or whatever of
// somebody's own there is no room for at all, [{ sort, name, file, why }]. now: gives the picture of another scene.
export async function pictureJob(project, scene, limit, now = currentPicture) {
  const { options } = project;
  const i = project.scenes.findIndex((s) => s.id === scene.id);
  if (isScenes(options)) return scenePicture(project, scene, now, limit);
  // What was added to this video goes first: its characters, then the picture that sets the style.
  const star = currentStar(project);
  const model = modelFor(project, i, now);
  const whose = star ? { name: STAR, sort: 'character' } : { name: 'An earlier scene, for the place, the clothes and the colours', sort: 'place' };
  // Their picture itself, and nothing that was drawn from it.
  const kept = star && star === project.reference ? (n) => keepWords('the main character', n, 'character', false, star.seen?.flat) : null;
  const flat = kept && star.seen?.flat ? [{ name: 'the main character', image: 1, sort: 'character' }] : [];
  const added = options.kind !== 'nostalgia' && addedTo(project, scene, model && {
    file: model.file, ...whose,
    first: !!star,
    says: (n) => (kept ? kept(n) : star ? `Image ${n} shows the main character. Keep them exactly as recognisable as in image ${n}.` : `Use image ${n} only as the reference for the place, the clothing, the period and the colours.`),
  }, limit);
  if (added) {
    const from = await Promise.all(added.files.map((file, n) => (added.near[n] && !isLater(file) ? cutNear(project, file, added.near[n]) : file)));
    return { prompt: picturePrompt(scene, options, added.says, null, [...flat, ...added.flat]), from, gets: added.refs.map(({ name, sort, asset, near, file }) => ({ name, sort, asset, near, of: [file] })), ...stayOut(project, added.left, limit) };
  }
  const { files, sheets } = await referencesFor(project, i, scene, limit);
  return { prompt: scene.prompt || picturePrompt(...toldAnew(project, scene), kept ? `${kept(1)} Create a completely new picture:` : files.length > 0, sheets, flat), from: options.kind === 'nostalgia' ? await prepareRefs(project, files) : files, gets: files.map(() => whose), ...(options.kind === 'nostalgia' ? { left: [] } : stayOut(project, [], limit)) };
}

// touch: { order, file } when only one thing in that picture is wrong, see oneThing in writer.js, or { same, note, file } when somebody in it
// has to look as in their clean picture, or { spots, instead, file } when somebody has drawn over it.
async function makePicture(run, sceneId, touch = null) {
  for (;;) {
    const project = store.getProject(run.projectId);
    if (!run.again && waits(run, 'painted', sceneId)) pause(run);
    const asset = toRedraw(project, project.scenes[position(project, sceneId)]);
    if (!asset) break;
    await redrawCharacter(run, asset);
  }
  const file = `picture-${shortId(sceneId)}-${Date.now()}.png`;
  const target = path.join(mediaDir(run.projectId), file);
  const started = Date.now();
  run.workingOn = { sceneId, what: 'picture' };
  const project = store.getProject(run.projectId);
  const i = position(project, sceneId);
  const before = shotBefore(project, project.scenes[i]);
  if (!ownPicture(project, project.scenes[i]) && !run.instruction && !run.again && !run.match && !touch) {
    const clip = currentClip(project, before);
    if (!clip) throw new Error('This shot carries on from the one before, so that one has to move first.');
    run.step = `Carrying on from shot ${i}`;
    const key = keyOfPicture(project, project.scenes[i]);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    await lastFrame(path.join(mediaDir(project.id), clip.file), target, PICTURE);
    return savePicture(run, sceneId, target, { file, key });
  }
  const scene = project.scenes[i];
  const carried = !run.again && !run.instruction && inTwoSteps(project, scene);
  if (inTake(project, scene) && !run.again && !(run.instruction && currentPicture(project, scene))) {
    for (const part of partsFor(project, scene)) if (!currentPart(store.getProject(run.projectId), part)) await makeParts(run, part);
    run.workingOn = { sceneId, what: 'picture' };
    const limit = await engineLimit(run);
    const fresh = store.getProject(run.projectId);
    const now = fresh.scenes[position(fresh, sceneId)];
    const key = keyOfPicture(fresh, now);
    const made = await takePicture({ project: fresh, scene: now, file, paint: painter(run, sceneId), limit, hand: partNamed(fresh, 'hand'), tries: run.ask ? 0 : triesOf(fresh, sceneId, key) }); // a test keeps its seed
    return savePicture(run, sceneId, target, { file, key, ...made });
  }
  // The can in the viewer's hand is the same one everywhere, laid over the finished picture.
  const handOf = (p) => neededParts(p).find((x) => x.name === 'hand');
  if (carried && !currentPart(project, handOf(project))) await makeParts(run, handOf(project));
  run.workingOn = { sceneId, what: 'picture' };
  let key;
  let job;
  const inTwo = carried;
  let without = inTwo ? `without-${file}` : undefined;
  await generate(run, async () => {
    const project = store.getProject(run.projectId);
    const i = position(project, sceneId);
    const scene = inTwo ? { ...project.scenes[i], visual: withoutCan(project.scenes[i].visual) } : project.scenes[i];
    const { options } = project;
    key = keyOfPicture(project, project.scenes[i]);
    const current = currentPicture(project, scene);
    // spots: what somebody drew over in the first of them, so that the model doesn't see it.
    const make = async (label, { prompt, seed = seedFor(project, scene, triesOf(project, sceneId, key)), from = [], spots, width, height, steps }) => {
      job = { ...pictureGraph({ prompt, seed, width, height, steps, images: await Promise.all(from.map((f, n) => (spots && !n ? uploadCovered(project, f, spots) : uploadFrom(project, f)))) }), from, spots };
      return { label, job };
    };
    const limit = (await canCopyFour()) ? REFERENCES : 2;
    if (run.again) return make(`Making picture ${i + 1} exactly again`, recipeOf(project, 'picture', sceneId, run.again));
    if (touch?.spots) return make(`Painting what is behind the spot in picture ${i + 1}`, { prompt: wipePrompt(touch.instead, touch.instead ? whereIs(touch.spots) : ''), from: [touch.file], spots: touch.spots });
    const same = touch?.same && sameAgain(project, scene, touch.note, limit - 1);
    if (same || touch?.order) return make(`Putting one thing right in picture ${i + 1}`, { prompt: same ? touchPrompt(same.order, same.files.length) : touchPrompt(touch.order), from: [touch.file, ...(same?.files ?? [])] });
    if (run.kind === 'picture' && run.instruction && current) {
      const thing = namedIn(project, run.instruction);
      return make(`Changing picture ${i + 1}`, { prompt: editPrompt(run.instruction, thing?.name.toLowerCase()), from: [current.file, thing?.pictures[0]].filter(Boolean) });
    }
    if (run.match && run.kind === 'picture' && current) return make(`Putting the character right in picture ${i + 1}`, await matchedPicture(project, scene, current));
    // Later shots copy the people and style from the first picture that is ready.
    const label = i === 0 && inOneTake(project) ? 'Making the first picture' : `Making picture ${i + 1} of ${project.scenes.length}`;
    const { left, gets, ...how } = await pictureJob(project, scene, limit);
    // Something of theirs that can't be used stops this scene until they know, and know why.
    if (left.length && pausesFor(project, project.scenes[i], left)) { change(run, (p) => { p.approval = project.approval; }); pause(run); }
    return make(label, how);
  }, inTwo ? path.join(mediaDir(run.projectId), without) : target);
  const old = run.again && recipeOf(project, 'picture', sceneId, run.again);
  const at = (f) => path.join(mediaDir(run.projectId), f);
  let keep;
  let over;
  if (job.spots) await layOver(run.projectId, file, job);
  else if (inTwo) {
    const hand = partNamed(store.getProject(run.projectId), 'hand');
    over = { file: hand.file, x: 0, y: 0, width: PICTURE.width };
    await layHeld(project, without, file, over);
  } else if (old?.keep || old?.over) {
    // The last steps again, exactly as they were.
    ({ keep, over } = old);
    const raw = `raw-${file}`;
    fs.renameSync(target, at(raw));
    ({ without } = await finishPicture(project, raw, file, { keep, over }));
  } else if (isScenes(project.options) && scene.start === 'blend' && !old && !touch && !((run.instruction || run.match) && currentPicture(project, scene))) {
    // Around whoever was put into it, their own picture is itself again, point for point.
    keep = { place: job.from[0] };
    const raw = `raw-${file}`;
    fs.renameSync(target, at(raw));
    await finishPicture(project, raw, file, { keep });
  } else if (run.instruction && project.options.kind === 'nostalgia' && currentPicture(project, scene) && !ABOUT_LIGHT.test(run.instruction)) {
    // A picture model shifts the light a little with every change. Three changes later the sunset would be gone.
    const raw = `raw-${file}`;
    fs.renameSync(target, at(raw));
    await matchLight(at(raw), at(currentPicture(project, scene).file), target);
  }
  remember('picture', (Date.now() - started) / 1000);
  // A changed or repeated picture still belongs to the same place.
  const last = (run.again ? mediaOf(project, sceneId).pictures.find((v) => v.file === run.again) : run.instruction && currentPicture(project, project.scenes[i])) || null;
  const kept = last?.place && { place: last.place, ...(last.fist && !run.instruction && { fist: last.fist }) };
  const made = { ...keepRecipe(run, sceneId, 'picture', file, job), ...(keep && { keep }), ...(over && { over }), ...(old?.sent && { sent: old.sent }) };
  savePicture(run, sceneId, target, { file, key, without, ...kept, ...(last?.bare && { bare: last.bare }), made });
}
const ABOUT_LIGHT = /\b(light(ing|er)?|dark(er)?|bright(er)?|colou?rs?|sun(set)?|sky|clouds?|red(der)?|orange|golden?|warm(er)?|cool(er)?|contrast|night|day|evening|morning|fog|haze)\b/i;
// How many pictures there are of a scene as it is now. With a seed that is set, each of them takes the next one.
const triesOf = (project, sceneId, key) => mediaOf(project, sceneId).pictures.filter((v) => v.key === key).length;

function savePicture(run, sceneId, target, version) {
  change(run, (p) => {
    if (p.scenes.some((s) => s.id === sceneId)) addVersion(p, sceneId, 'picture', version, neededFiles(p));
    else fs.rmSync(target, { force: true });
  });
}

// What can be measured in a clip that was made just now, see src/checks.js. Without it, the review measures it later.
const watched = (file) => lookAt(file).catch((err) => { console.error(err); return undefined; });
// A clip that flashes, jumps or stands still is filmed again with another seed, and so is one whose camera runs away from the plan. After
// three tries the best one stays, and the review says what is wrong with it. Whether a clip without such a fault is good is for somebody to say.
async function makeClip(run, sceneId) {
  const made = [];
  for (let n = 0; n < TRIES; n += 1) {
    const clip = await filmClip(run, sceneId, made.at(-1)?.faults[0], n + 1);
    if (!clip) return; // the scene is gone
    made.push(clip);
    if (run.again || !clip.faults.length) return;
  }
  const wrong = ({ faults }) => faults.length + Math.max(0, ...faults.map((f) => f.times ?? 0)) / 100;
  const best = made.reduce((a, b) => (wrong(b) < wrong(a) ? b : a));
  change(run, (p) => { const m = p.media?.[sceneId]; if (m?.clips.some((v) => v.file === best.file)) { m.clip = best.file; m.clips.find((v) => v.file === best.file).tries = TRIES; } });
}
// The scene whose picture a clip ends on, when it is one long take.
const endsOn = (project, sceneId) => { const next = project.scenes[position(project, sceneId) + 1]; return project.options.kind === 'nostalgia' && next && shotBefore(project, next)?.id === sceneId ? next.id : null; };
async function filmClip(run, sceneId, fault, n) {
  const now = store.getProject(run.projectId);
  if (!run.again && [sceneId, endsOn(now, sceneId)].some((id) => id && waits(run, 'filmed', id))) pause(run);
  const older = run.again && mediaOf(now, sceneId).clips.find((v) => v.file === run.again); // made once more, exactly as it was
  const guide = isScenes(now.options) && (older ? older.guide : now.scenes[position(now, sceneId)].guide);
  if (guide && WAYS[guide.way].film) return filmGuided(run, sceneId, guide, older?.made.seed);
  const file = `clip-${shortId(sceneId)}-${Date.now()}.mp4`;
  const target = path.join(mediaDir(run.projectId), file);
  const started = Date.now();
  let key;
  let picture;
  let size;
  let job;
  let reacts;
  let told = null;
  run.workingOn = { sceneId, what: 'clip' };
  // The video model can't be interrupted, so stopping means stopping the engine that runs it.
  run.kill = () => { if (ownsComfy()) stopComfy(); };
  await generate(run, async () => {
    const project = store.getProject(run.projectId);
    const i = position(project, sceneId);
    const { options } = project;
    const scene = project.scenes[i];
    // Planned while the video AI still moved the camera by itself: from its next clip on the scene is told as today. Kept only with that clip.
    const now = run.again ? scene.motion : inTodaysWords(scene.motion, scene.plan, options.firstPerson);
    if (now !== scene.motion) [told, scene.motion] = [{ was: scene.motion, now }, now];
    picture = currentPicture(project, scene);
    const flow = options.kind === 'nostalgia';
    reacts = isScenes(options) ? reactionAt(scene) : null;
    const ends = clipEnds(project, scene);
    if (!ends && !run.again) throw new Error('This scene carries on from the one before, so that one has to move first.');
    key = ends && clipKey(scene, options, ends.start, ends.next);
    size = { quality: options.quality, seconds: scene.durationSec };
    const old = run.again && recipeOf(project, 'clip', sceneId, run.again);
    let from = [ends?.start, ends?.next].filter(Boolean);
    if (old) {
      from = old.from;
      if (!flow) picture = { file: from[0] };
      size = { quality: old.quality, seconds: old.seconds };
    } else if (ends.before) {
      from[0] = `end-${path.parse(ends.before).name}-${size.quality}.png`;
      const target = path.join(mediaDir(project.id), from[0]);
      if (!fs.existsSync(target)) await lastFrame(path.join(mediaDir(project.id), ends.before), target, CLIP_SIZES[size.quality] ?? CLIP_SIZES.full);
    }
    if (from[1] && !(await canEndOnPicture())) {
      throw new Error('The AI engine is still open from before the last update, and that one cannot film in one take. Restart your Mac, open the app again and press the button once more. Your pictures stay as they are.');
    }
    const [image, last] = await Promise.all(from.map(async (f) => uploadFrom(project, await fitted(project, f, size.quality))));
    const next = from[1] && project.scenes[i + 1];
    job = { ...clipGraph({ prompt: old ? old.prompt : clipPrompt(scene, options, next), seed: old ? old.seed : seedFor(project, scene, mediaOf(project, sceneId).clips.filter((v) => v.key === key).length), image, last, ...size }), from };
    return { label: `Making clip ${i + 1} of ${project.scenes.length}${old ? ' exactly again' : fault ? ` again, try ${n} of ${TRIES}. ${inWords(fault).replace(/\.$/, '')}` : ''}`, job };
  }, target);
  run.kill = null;
  run.step = 'Making the movement smooth';
  const smooth = await smoothInPlace(target, { times: 2 }); // slow movement looks jerky with only 24 pictures a second
  remember(`clip-${size.quality}`, (Date.now() - started) / 1000 / size.seconds);
  const made = keepRecipe(run, sceneId, 'clip', file, job);
  const seen = await watched(target);
  let there = false;
  let ran = null;
  change(run, (p) => {
    // From now on the reaction has its moment. New words move the voice, not the clip.
    const scene = p.scenes.find((s) => s.id === sceneId);
    if (scene?.direct && scene.direct.at === null) scene.direct.at = reacts;
    there = !!scene;
    ran = scene?.plan && ranAway(smooth?.closer, scene.plan, p.options.firstPerson);
    if (scene && told?.was === scene.motion) scene.motion = told.now;
    if (scene) addVersion(p, sceneId, 'clip', { file, key, picture: picture.file, made, seen, smooth }, neededFiles(p));
    else fs.rmSync(target, { force: true });
  });
  return there ? { file, faults: [...(seen ? hardFaults(clipProblems(seen, { seconds: size.seconds }), size.seconds) : []), ran].filter(Boolean) } : null;
}

// A scene that follows a movement, see src/guide.js. Afterwards it is measured whether it really did.
async function filmGuided(run, sceneId, guide, again) {
  const why = whyNotGuide(guide);
  if (why) throw new Error(why);
  const file = `clip-${shortId(sceneId)}-${Date.now()}.mp4`;
  const at = (f) => path.join(mediaDir(run.projectId), f);
  const project = store.getProject(run.projectId);
  const scene = project.scenes[position(project, sceneId)];
  const ends = clipEnds(project, scene);
  if (!ends) throw new Error('This scene carries on from the one before, so that one has to move first.');
  const picture = currentPicture(project, scene);
  const key = clipKey(scene, project.options, ends.start, ends.next);
  const frames = framesFor(scene.durationSec);
  const guided = `guide-${shortId(sceneId)}.mp4`;
  const seed = again ?? seedFor(project, scene, mediaOf(project, sceneId).clips.filter((v) => v.key === key).length);
  const temporary = [guided];
  try {
    const made = await follower(run)('Filming the scene along the movement', {
      id: sceneId, seed, frames, from: [ends.start, ends.next].filter(Boolean),
      prompt: `${guide.way === 'real' ? '3DREAL. Make it photorealistic. ' : ''}${clipPrompt(scene, project.options)}`,
      plan: async (size) => {
        const fit = async (f, name) => { temporary.push(name); await fitPicture(at(f), at(name), size); return at(name); };
        const first = await fit(ends.start, `first-${shortId(sceneId)}.png`);
        run.step = 'Drawing the movement';
        await drawGuide({ picture: first, guide, frames, ...size, target: at(guided) });
        return { loras: [[addonFile(WAYS[guide.way].addon), 1]], guides: [[at(guided), 1]], pictures: [[first, 0, 1], ...(ends.next ? [[await fit(ends.next, `last-${shortId(sceneId)}.png`), frames - 1, 1]] : [])], before: null, passes: 1 };
      },
    }, file);
    run.step = 'Measuring how well it followed';
    const [want, is] = await Promise.all([readMotion(at(guided), { faces: false }), readMotion(at(file), { faces: false })]).catch((err) => { console.error(err); return []; });
    const followed = want && is ? compareMotion(want, is) : null;
    if (followed) keepWorked({ clip: file, motion: guide.id, way: guide.way, score: followed.camera, much: guide.much, seed });
    run.step = 'Making the movement smooth';
    const smooth = await smoothInPlace(at(file), { times: 2 });
    const seen = await watched(at(file));
    let there = false;
    change(run, (p) => {
      const s = p.scenes.find((x) => x.id === sceneId);
      there = !!s;
      if (s?.direct && s.direct.at === null) s.direct.at = reactionAt(scene);
      if (s) addVersion(p, sceneId, 'clip', { file, key, picture: picture.file, made, seen, smooth, guide, followed }, neededFiles(p));
      else fs.rmSync(at(file), { force: true });
    });
    return there ? { file, faults: seen ? hardFaults(clipProblems(seen, { seconds: scene.durationSec }), scene.durationSec) : [] } : null;
  } finally {
    for (const f of temporary) fs.rmSync(at(f), { force: true });
  }
}

// ---------- How large this Mac can film ----------
// The same picture, words and seed in every size, see src/sizes.js. Nothing of the video changes.
const STILL_WORDS = 'The character breathes, blinks and slowly turns the head a little, and the clothes and the grass move in a light wind. Everything else stays exactly the same from the first moment to the last. The camera stands completely still. Quiet wind.';
async function trySizes(run) {
  if (waits(run, 'filmed')) pause(run);
  const project = store.getProject(run.projectId);
  const picture = inOneTake(project) ? partsOfTake(project)[0].after : project.scenes.map((s) => currentPicture(project, s)?.file).find(Boolean);
  if (!picture) throw new Error('This video has no picture yet that could be filmed.');
  const dir = path.join(store.dataDir(), 'tests');
  run.total = 7;
  run.kill = () => { if (ownsComfy()) stopComfy(); };
  await measureSizes({
    dir,
    film: async (quality, seconds, target) => {
      const started = Date.now();
      let job;
      await generate(run, async () => {
        const fit = path.join(dir, `from-${quality}.png`);
        await fitPicture(path.join(mediaDir(project.id), picture), fit, CLIP_SIZES[quality]);
        const image = await uploadImage(fit);
        fs.rmSync(fit, { force: true });
        job = clipGraph({ prompt: STILL_WORDS, seed: 7, image, seconds, quality });
        return { label: run.step, job };
      }, target);
      if (seconds >= 2) remember(`clip-${quality}`, (Date.now() - started) / 1000 / seconds);
      run.done += 1;
      return { ...job.recipe, measured: job.measured };
    },
    tell: (words) => { check(run)(); run.step = words; },
    keep: keepSizes,
    stopped: () => run.stopping,
  });
  run.kill = null;
}

// ---------- A film in one take, five seconds at a time ----------
// run.sceneId is the part to film. 'join' only puts what is there together again, 'finish' makes the finished video of it, and 'smooth'
// gives clips from before an update their smooth movement and their recorded sound. 'aims' paints the pictures that the rest of the parts
// end on, and 'aim-' with the name of a part paints that one once more.
const goesOn = (run, project) => !run.only && project.oneTake?.goOn === true; // whether the rest follows by itself
async function filmTake(run) {
  if (!['join', 'finish', 'smooth', 'aims'].includes(run.sceneId) && !run.sceneId.startsWith('aim-') && waits(run, 'filmed')) pause(run);
  const look = () => store.getProject(run.projectId);
  const soFar = async () => {
    run.step = 'Putting the parts together';
    const film = await joinSoFar(look());
    change(run, (p) => setFilm(p, film));
  };
  const tell = (words) => { check(run)(); run.step = words; };
  const painting = (sceneId) => ({ look, tell, paint: painter(run, sceneId), aimed: (id, aim) => change(run, (p) => addAim(p, id, aim)) });
  const again = /^aim-(.+)$/.exec(run.sceneId)?.[1];
  if (again) {
    run.workingOn = { sceneId: again, what: 'picture' };
    estimatePictures(run, 1);
    return paintAims({ ...painting(again), until: again, again: true });
  }
  // Before the rest is filmed in one go, somebody looks at the pictures that it goes through.
  const paintRest = async () => {
    const missing = unpainted(look());
    run.total = run.done + missing.length;
    for (const [i, { id }] of missing.entries()) {
      run.workingOn = { sceneId: id, what: 'picture' };
      estimatePictures(run, missing.length - i);
      await paintAims({ ...painting(id), until: id });
      run.done += 1;
    }
    run.workingOn = null;
    run.secondsLeft = null;
    return missing.length > 0;
  };
  if (run.sceneId === 'aims') return void await paintRest();
  if (['join', 'finish', 'smooth'].includes(run.sceneId)) {
    await finishOlder({ project: look(), tell, instead: (id, file, version) => change(run, (p) => addTake(p, id, version, file)) });
    if (run.sceneId === 'smooth') return soFar();
  }
  while (!['join', 'finish'].includes(run.sceneId)) {
    const id = run.sceneId;
    run.workingOn = { sceneId: id, what: 'clip' };
    tell('Getting the pictures ready');
    estimateTake(run, id, false);
    if (goesOn(run, look()) && await paintRest()) { run.sceneId = 'aims'; return; }
    const clean = await filmPart({
      ...painting(id), id, film: filmer(run, id),
      keep: (version) => change(run, (p) => addTake(p, id, version)),
      choose: (file) => change(run, (p) => changeTake(p, { id, file })),
      dressed: (found) => change(run, (p) => { p.oneTake.look = found; }),
    });
    run.done += 1;
    const next = nextPart(look());
    // Something that isn't right is for the person to look at first.
    if (clean && !next) run.sceneId = 'finish';
    else {
      await soFar();
      if (!clean || !goesOn(run, look())) return;
      run.sceneId = next.id;
    }
    keepLine();
  }
  if (run.sceneId === 'join') return soFar();
  check(run)();
  run.workingOn = null;
  run.secondsLeft = null;
  run.step = 'Finishing your film';
  await soFar();
  if (isNarrated(look().options)) await speak(run);
  const project = look();
  const { options, music } = project;
  const at = (v) => (v ? path.join(mediaDir(project.id), v.file) : null);
  const now = new Date().toISOString();
  const file = `video-${now.replace(/[:.]/g, '-')}.mp4`;
  const target = path.join(store.projectDir(project.id), 'exports', file);
  run.step = 'Finishing your film';
  const { warnings, seconds, plain, parts } = await joinTake(project, {
    ...(isNarrated(options) && { narrator: { voices: project.scenes.map((s) => currentSpeech(project, s)).map((v) => v && { file: at(v), seconds: v.seconds }), place: spreadLines, whispers: true } }),
    music: at(music), musicLevel: options.musicLevel, target, plain: withoutMusic(target), onStep: check(run),
  });
  warnings.push(...aboutVoice(run, project));
  await addFilm(run, { file, target, seconds, warnings, plain, key: notDone(run) ? null : takeKey(project), now, take: parts, cuts: [], alone: onlyWorld(project) });
}

// ---------- A meeting, seen through the viewer's own eyes ----------
// run.sceneId is the step: 'paint', 'again-' with the name of a picture, 'film' or 'sound'.
async function meet(run) {
  const step = run.sceneId;
  const look = () => store.getProject(run.projectId);
  const tell = (words) => { check(run)(); run.step = words; };
  const save = (edit) => { change(run, (p) => { edit(p.meeting ??= {}); }); };
  const before = look().meeting?.takes?.filter((t) => t.film).map((t) => t.film) ?? [];
  // The open page draws, so it says how far it is. Nobody can know how long that takes before it was done once.
  const draw = async (shot, target, says, codec) => {
    run.step = says;
    const started = workClock();
    Object.assign(run, { secondsLeft: null, draws: true, total: run.total || 1 });
    try {
      await drawClip(shot, target, { check: check(run), codec, onProgress: (part) => {
        run.part = part * 0.98;
        const passed = (workClock() - started) / 1000;
        if (part > 0.15) { run.secondsLeft = (passed / part) * (1 - part); run.estimatedAt = Date.now(); }
      } });
    } finally {
      Object.assign(run, { part: 0, secondsLeft: null, draws: false });
    }
  };
  const speak = async (text, name) => {
    const [heard, letters, words] = [`${name}.mp3`, `${name}.json`, `${name}-once.wav`].map((f) => path.join(mediaDir(run.projectId), f));
    try {
      if (!fs.existsSync(words)) {
        run.step = 'Recording the words';
        if (!fs.existsSync(heard)) await sayWith(text, heard, (stop) => { run.kill = stop; }, undefined, { lively: 0.6, notes: letters });
        // A voice that acts sometimes says the last word twice, so somebody listens before it goes into the film.
        const listened = canListen() ? await hear(heard, path.join(mediaDir(run.projectId), `${name}-hear`), (child) => { run.kill = () => child.kill('SIGKILL'); }).catch(() => []) : [];
        check(run)();
        await onlyWords(heard, words, { text, letters: wordsFromLetters(store.readJson(letters, {})), listened });
      }
      change(run, (p) => { delete p.meeting.unspoken; });
      return path.basename(words);
    } catch (err) {
      check(run)();
      console.error(err.message);
      change(run, (p) => { p.meeting.unspoken = err.message; }); // the film is made without the words, and the page says why
      return null;
    } finally {
      run.kill = null;
    }
  };
  const tools = { look, tell, draw, save, speak, check: check(run) };
  if (step === 'paint' || step.startsWith('again-')) {
    const again = step.startsWith('again-') ? step.slice(6) : null;
    let painted = 0;
    // First they see the five beside their own pictures. Laying them onto the moving film then starts by itself after their last yes.
    const moves = () => mayMove(look()) || (change(run, (p) => { p.waiting ??= { kind: 'meeting', sceneId: 'paint', tries: run.tries, for: 'yes' }; }), false);
    await paintMeeting({ ...tools, again, limit: () => engineLimit(run), mayMove: moves, paint: (says, job, name) => painter(run, run.workingOn?.sceneId ?? 'meeting')(says, job, name),
      // After the last one they are laid onto the 3D stage, which is a step of its own.
      next: (left, id) => { Object.assign(run, { part: 0, done: painted, total: painted + left + 1, workingOn: id && { sceneId: id, what: 'picture' }, secondsLeft: null }); painted += 1; if (id) estimatePictures(run, left); } });
    return;
  }
  if (step === 'film') {
    if (waits(run, 'filmed')) pause(run);
    const many = look().meeting.way === 'stage' ? 0 : piecesOf(SECONDS_8).length; // that one is without the video model
    run.total = many + 1;
    await filmMeeting({ ...tools,
      bring: async (id) => {
        run.step = `Getting the free add-on for the video AI (${megabytes(id)} MB, only once)`;
        await bringAddon(id, { check: check(run), onProgress: (part) => { run.part = part * 0.9; } });
        run.part = 0;
      },
      follow: follower(run),
      next: (i) => { run.part = 0; run.done = i; run.workingOn = null; estimateMeeting(run, many - i); } });
  } else await soundMeeting(tools);
  // It stands with the other finished videos too, so that it is found and looked through like them.
  const project = look();
  const take = project.meeting.takes.find((t) => t.id === project.meeting.now);
  if (!take || before.includes(take.film)) return;
  const now = new Date().toISOString();
  const file = `video-${now.replace(/[:.]/g, '-')}.mp4`;
  const target = path.join(store.projectDir(project.id), 'exports', file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(mediaDir(project.id), take.film), target);
  const speaks = !!project.meeting.voice?.file;
  await addFilm(run, { file, target, seconds: take.seconds, warnings: [], plain: null, key: null, now, meeting: take.id, cuts: [], alone: !speaks });
}
const SECONDS_8 = 193; // pictures in the first scene
const followed = ({ width }) => `follow-${width}`;
const usualFollow = () => { const known = SIZES.map((s) => usual(followed(s))).find(Number.isFinite); return known ?? NaN; };
const AFTER_MEETING = 60; // joining, smoothing and the sound, in seconds
function estimateMeeting(run, pieces) {
  const left = pieces * 101 * usualFollow() + AFTER_MEETING;
  run.secondsLeft = Number.isFinite(left) ? left : null;
  run.estimatedAt = Date.now();
}
// How long it takes to film scenes along their drawings, in minutes, or null as long as nobody can know that on this Mac.
export const alongMinutes = (project, scenes) => inMinutes(scenes.reduce((n, s) => n + framesAlong(project, s).all * usualFollow() + AFTER_MEETING, 0));
// For the page, in minutes, or null as long as nobody can know.
export const meetingMinutes = (project) => ({ paint: inMinutes(missingPictures(project) * usual('picture')), one: inMinutes(usual('picture')), film: inMinutes(SECONDS_8 * usualFollow() + AFTER_MEETING) });

// Films one piece that follows a rough film, and keeps how. plan(size) gives what the node needs in that size. size: when the piece before
// had one already.
const follower = (run) => async (says, { id, prompt, seed, frames, plan, size, from }, name) => {
  for (;;) {
    const wanted = size ?? SIZES[run.small || failures() >= 2 ? SIZES.length - 1 : 0];
    const largest = !size && wanted === SIZES[0];
    run.workingOn = { sceneId: id, what: 'clip' };
    const started = workClock();
    let job;
    let watching;
    run.kill = () => { if (ownsComfy()) stopComfy(); };
    try {
      const told = await plan(wanted);
      await engineThatFollows(run);
      watching = watchSteps(run, started);
      await generate(run, async () => {
        job = { ...followGraph({ prompt, seed, plan: told, ...wanted, frames }), from };
        return { label: run.small ? `${says}, a bit smaller because the full size was too much for this Mac` : says, job };
      }, path.join(mediaDir(run.projectId), name), { risky: largest ? followPatience(frames, wanted) : null });
      remember(followed(wanted), (workClock() - started) / 1000 / frames);
      return keepRecipe(run, id, 'clip', name, job);
    } catch (err) {
      check(run)();
      if (!largest) throw err;
      console.error(err);
      run.small = true;
    } finally {
      run.kill = null;
      clearInterval(watching);
    }
  }
};
// One piece can take ten minutes, and the first time nobody knows. The engine tells after every step how long it took, so the bar moves, and
// from the second step on the page can say how long the whole film still takes.
function watchSteps(run, started) {
  const since = logSize();
  let before = null; // how long it took until the first step
  return setInterval(() => {
    const now = stepsDone(since);
    if (!now || run.stopping) return;
    run.part = 0.04 + 0.88 * (now.step / now.of);
    before ??= (workClock() - started) / 1000 - now.step * now.perStep;
    if (now.step < 2) return;
    const rest = (now.of - now.step) * now.perStep + PICTURES_OUT;
    run.secondsLeft = rest + Math.max(0, run.total - run.done - 2) * (before + now.of * now.perStep + PICTURES_OUT) + AFTER_MEETING;
    run.estimatedAt = Date.now();
  }, 3000);
}
const PICTURES_OUT = 60; // turning what the model made into pictures, in seconds
// In seconds. The first time nobody knows how fast this Mac is.
export const followPatience = (frames, size) => { const usually = frames * usual(followed(size)); return Number.isFinite(usually) ? Math.min(45 * 60, 3 * usually + 180) : 40 * 60; };
// An AI engine that was open before the app was updated doesn't know how to follow a film yet.
export async function engineThatFollows(run) {
  if (!(await comfyRunning())) run.step = 'Starting the AI engine';
  await ensureComfy(check(run));
  if (await canFollow()) return;
  if (ownsComfy()) {
    run.step = 'Starting the AI engine again, so that it knows what is new';
    await stopComfy();
    await ensureComfy(check(run));
    if (await canFollow()) return;
  }
  throw new Error('The AI engine (ComfyUI) that is open doesn\'t know yet how to follow a film. Quit ComfyUI, and press the button again. The app then starts it by itself.');
}

// The sharp size may be too much for a Mac that has a lot open. Then the clip is made in the usual size, and after two such times in a row
// always. No Mac that is large enough needs longer than this for one sharp clip, in seconds.
const patience = (seconds) => {
  const usually = seconds * usualClip('sharp');
  return Math.min(15 * 60, Number.isFinite(usually) ? 3 * usually + 120 : Infinity);
};
const TOO_MUCH = () => path.join(store.dataDir(), 'sharp-failed.json');
const failures = () => store.readJson(TOO_MUCH(), { times: 0 }).times;
const bestSize = (run) => (run?.small || failures() >= 2 ? 'full' : 'sharp');
// Films one clip with LTX and keeps how, for src/one-take.js. image and last give the picture to start and to end on for a size.
const filmer = (run, partId) => async (says, { prompt, seed, seconds, image, last }, name) => {
  for (;;) {
    const quality = bestSize(run);
    estimateTake(run, partId);
    const started = workClock();
    let job;
    // The video model can't be interrupted, so stopping means stopping the engine that runs it.
    run.kill = () => { if (ownsComfy()) stopComfy(); };
    try {
      await generate(run, async () => {
        const project = store.getProject(run.projectId);
        const from = [await image(quality), ...(last && await canEndOnPicture() ? [await last(quality)] : [])];
        const [first, end] = await Promise.all(from.map((f) => uploadFrom(project, f)));
        job = { ...clipGraph({ prompt, seed, image: first, last: end, seconds, quality }), from };
        return { label: run.small ? `${says}, a bit smaller because the sharp size was too much for this Mac` : says, job };
      }, path.join(mediaDir(run.projectId), name), { risky: quality === 'sharp' ? patience(seconds) : null });
      remember(`clip-${quality}`, (workClock() - started) / 1000 / seconds);
      if (quality === 'sharp' && failures()) store.writeJson(TOO_MUCH(), { times: 0 });
      return keepRecipe(run, partId, 'clip', name, job);
    } catch (err) {
      check(run)();
      if (quality !== 'sharp') throw err;
      console.error(err);
      run.small = true;
      store.writeJson(TOO_MUCH(), { times: failures() + 1 });
    } finally {
      run.kill = null;
    }
  }
};
// For one second of a clip. The first one in a new size is guessed from the usual size.
const LONGER = { crisp: 1.3, sharp: SHARP_TIME, fine: 2.3, finest: 3 };
const usualClip = (quality) => { const known = usual(`clip-${quality}`); return LONGER[quality] && !Number.isFinite(known) ? usual('clip-full') * LONGER[quality] : known; };
// Watching it, making it smooth, laying in the hand and joining, in seconds.
const AFTER_CLIP = 75;
// painted: whether the picture that the handover ends on is there already.
function estimateTake(run, id, painted = true) {
  const project = store.getProject(run.projectId);
  const parts = partsOfTake(project);
  const at = parts.findIndex((p) => p.id === id);
  const todo = goesOn(run, project) ? parts.filter((p, i) => i === at || (i > at && !p.version)) : [parts[at]];
  run.total = run.done + todo.length;
  const clip = 5 * usualClip(bestSize(run)) + AFTER_CLIP;
  const pictures = todo.filter((p, i) => (p.ends ? !p.aim.version : p.brings && !(painted && i === 0))).length;
  const left = todo.length * clip + (pictures ? pictures * usual('picture') : 0) + (toDress(project, id) ? usual('picture') + (parts[at].version ? 0 : clip) : 0);
  run.secondsLeft = Number.isFinite(left) ? left : null;
  run.estimatedAt = Date.now();
}
function estimatePictures(run, many) {
  const left = many * usual('picture');
  run.secondsLeft = Number.isFinite(left) ? left : null;
  run.estimatedAt = Date.now();
}
// How long it takes to film the scenes that have no clip yet, in minutes. Null while nothing was filmed on this Mac.
export const filmMinutes = (project) => inMinutes(project.scenes.filter((s) => !isStill(project, s) && !currentClip(project, s)).reduce((n, s) => n + s.durationSec, 0) * usualClip(project.options.quality));
const inMinutes = (seconds) => (Number.isFinite(seconds) ? Math.max(1, Math.round(seconds / 60)) : null);
// How long the pictures take that the film still needs, in minutes, for the page.
export const paintMinutes = (project) => inMinutes(unpainted(project).length * usual('picture'));
// How long so many pictures and seconds of clips take, for something that isn't there yet.
export const roughMinutes = ({ pictures, seconds, quality }) => inMinutes(pictures * usual('picture') + seconds * usualClip(quality));
// How long the next part takes when nothing goes wrong, in minutes, for the page. Null before the first clip on this Mac.
export function takeMinutes(project) {
  const clip = 5 * usualClip(bestSize()) + AFTER_CLIP;
  const first = partsOfTake(project).find((p) => !p.version);
  const seconds = clip + ((first?.ends ? !first.aim.version : first?.brings) ? usual('picture') : 0) + (first && toDress(project, first.id) ? usual('picture') + clip : 0);
  return inMinutes(seconds);
}

async function drawShot(run, sceneId) {
  const file = `clip-${shortId(sceneId)}-${Date.now()}.mp4`;
  const target = path.join(mediaDir(run.projectId), file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const project = store.getProject(run.projectId);
  const i = position(project, sceneId);
  const scene = project.scenes[i];
  const { options, cast = {} } = project;
  const seconds = stageSeconds(project, scene);
  const started = Date.now();
  run.workingOn = { sceneId, what: 'clip' };
  run.step = `Drawing shot ${i + 1} of ${project.scenes.length}`;
  await drawClip({ stage: scene.stage, cast, look: options.look, seconds }, target, { check: check(run), onProgress: (part) => { run.part = part; } });
  run.part = 0;
  remember('drawing', (Date.now() - started) / 1000 / seconds);
  const seen = await watched(target);
  change(run, (p) => {
    if (p.scenes.some((s) => s.id === sceneId)) addVersion(p, sceneId, 'clip', { file, key: stageKey(scene, options, project.cast, seconds), seen }, neededFiles(p));
    else fs.rmSync(target, { force: true });
  });
}

// ---------- Scenes of somebody's own files ----------
// The page draws every picture of them, see src/composite/film.js, so no AI model is needed. Only words are said by a voice, when there are any.
async function makeComposite(run) {
  if (run.kind === 'voice') { await speak(run); if (run.mute) throw new Error(run.unspoken || 'The voice did not work.'); return; }
  if (run.kind === 'layers') return makeLayers(run);
  if (run.kind === 'along') return makeAlong(run);
  const only = run.kind === 'clip' ? run.sceneId : null;
  let spoken = false;
  // Look again after every scene, so what somebody moves in the page along the way is picked up.
  while (run.kind !== 'join') {
    letBy(run);
    const project = change(run, (p) => { delete p.waiting; });
    const todo = project.scenes.filter((s) => (only ? s.id === only && !run.done : run.kind === 'pictures' ? !staysAsItIs(project, s) : !currentClip(project, s)));
    if (await asksFirst(run, todo) || run.kind === 'pictures') return;
    // A scene gets the time that its words take, so a voice says them before it is drawn, and in the end once more, when somebody has written others meanwhile.
    if (!only && (!spoken || !todo.length)) {
      await speak(run);
      const now = store.getProject(run.projectId);
      if (!spoken || now.scenes.some((s) => !currentClip(now, s))) { spoken = true; continue; }
    }
    run.total = run.done + todo.length;
    const left = todo.reduce((n, s) => n + secondsOf(s), 0) * usual('composite');
    Object.assign(run, { secondsLeft: Number.isFinite(left) ? left : null, estimatedAt: Date.now() });
    if (!todo.length) break;
    await composeScene(run, todo[0].id);
    run.done += 1;
  }
  if (only) return;
  if (run.kind === 'join') await speak(run);
  await join(run);
  change(run, dropUnusedKit);
}
// Nothing of it is filmed before somebody has seen the first picture beside their own files, and said yes, see src/approval/look.js. Gives true when
// the work waits for that.
async function asksFirst(run, scenes) {
  const ids = scenes.map((s) => s.id);
  let waits = false;
  for (const id of ids) {
    const look = () => { const project = store.getProject(run.projectId); return { project, scene: project?.scenes.find((s) => s.id === id) }; };
    if (!look().scene || hasYes(...Object.values(look()))) continue;
    check(run)();
    await alongItsFilm(run, id);
    const { project, scene } = look();
    if (!scene || hasYes(project, scene)) continue;
    waits = true;
    run.workingOn = { sceneId: id, what: 'picture' };
    run.step = ids.length > 1 ? `Drawing the first picture of scene ${position(project, id) + 1}, to show it to you` : 'Drawing the first picture, to show it to you';
    if (currentLook(project, scene)) change(run, (p) => { askAgain(p, id); });
    else { const drawn = await drawLook(project, scene, { check: check(run) }); change(run, (p) => { keepLook(p, id, drawn); }); }
  }
  if (waits) change(run, (p) => { p.waiting = { kind: run.kind, ...(run.sceneId && { sceneId: run.sceneId }), tries: run.tries, for: 'yes' }; });
  return waits;
}
async function composeScene(run, sceneId) {
  const file = `clip-${shortId(sceneId)}-${Date.now()}.mp4`;
  const target = path.join(mediaDir(run.projectId), file);
  run.workingOn = { sceneId, what: 'clip' };
  await alongItsFilm(run, sceneId);
  // Where only the sound has changed, the pictures of the clip before are taken as they are. Not when somebody wants what the app draws better now.
  const drawnAs = (p, s) => { const key = drawnKey(p, s); return p.media?.[sceneId]?.clips.findLast((v) => v.drawn === key && !(run.anew && olderIn(p, s, v)) && fs.existsSync(path.join(mediaDir(p.id), v.file))); };
  // What the app knows about its places by now comes along first, also when nobody has opened the film since it was updated.
  // And it is drawn once more anyway, so words that were written since the last time get their time in it now, and not only when a voice says them.
  change(run, (p) => { bringMore(p); const s = p.scenes.find((x) => x.id === sceneId); if (s?.composite && run.anew) giveTime(p, s); if (s && !drawnAs(p, s)) beginAgain(p, s); });
  const project = store.getProject(run.projectId);
  const scene = structuredClone(project.scenes[position(project, sceneId)]);
  // In a film that follows a plan the later scenes aren't put together yet, so "2 of 2" would sound like the last one.
  const n = position(project, sceneId) + 1;
  run.step = project.direction ? `Drawing scene ${n}, "${scene.title}"` : project.scenes.length > 1 ? `Drawing scene ${n} of ${project.scenes.length}` : 'Drawing your scene';
  const started = Date.now();
  let facts = null;
  const key = drawnKey(project, scene);
  const same = drawnAs(project, scene);
  const { seconds } = same ? { seconds: secondsOf(scene) } : await drawScene(project, scene, target, { check: check(run), onProgress: (part) => { run.part = part; }, measured: (found) => { facts = found; } });
  run.part = 0;
  if (!same) remember('composite', (Date.now() - started) / 1000 / seconds);
  facts ??= same?.measured ?? null;
  if (same || soundKey(project, scene)) await soundUnder(run, project, scene, same ? path.join(mediaDir(project.id), same.file) : target, target);
  const seen = await watched(target);
  change(run, (p) => {
    const now = p.scenes.find((s) => s.id === sceneId);
    // It is kept with exactly what it was made of, also when somebody has moved something meanwhile. Then it is one of the versions.
    // Somebody who wants new hands in it looks at it once more: the yes was for the scene with the ones from before.
    if (now && run.anew) openAgain(p, sceneId);
    // same: its pictures show the hands that they showed before, and end where they ended, also when an older version of the app has drawn them, see endOf in
    // src/composite/begins.js.
    if (now) keepClip(p, scene, { file, seconds, seen, ...(facts && { measured: facts }), ...(same && { body: same.body, ground: same.ground, eyes: same.eyes, ended: same.ended }), createdAt: new Date().toISOString() }, neededFiles(p));
    else fs.rmSync(target, { force: true });
    if (now) staysAsDrawn(p, now); // whoever has written its words meanwhile doesn't want it to be drawn a second time for them
  });
  // Somebody has chosen the film of the video AI for this scene, and only the sound is another one now. So that goes under the film too, and it stays chosen.
  const film = same && project.media[sceneId].clips.find((v) => v.file === project.media[sceneId].clip && v.along?.of === key);
  if (!film) return;
  const [again, from] = [`clip-${shortId(sceneId)}-${Date.now()}.mp4`, path.join(mediaDir(project.id), film.file)];
  await soundUnder(run, project, scene, from, path.join(mediaDir(project.id), again));
  change(run, (p) => {
    if (p.scenes.some((s) => s.id === sceneId)) addVersion(p, sceneId, 'clip', { ...film, file: again, settings: structuredClone(scene.composite), key: compositeKey(p, scene), beside: undefined, createdAt: new Date().toISOString() }, neededFiles(p));
    else fs.rmSync(path.join(mediaDir(p.id), again), { force: true });
  });
}
// The sound of a scene under a clip of it. clip and target may be the same file.
async function soundUnder(run, project, scene, clip, target) {
  run.step = 'Putting the sound under it';
  const [sound, whole] = [target.replace(/\.mp4$/, '.wav'), target.replace(/\.mp4$/, '-with-sound.mp4')];
  try {
    const heard = await layScenes(project, [scene], sound);
    check(run)();
    await putUnder(clip, heard?.file, whole);
    fs.renameSync(whole, target);
  } finally { for (const f of [sound, whole]) fs.rmSync(f, { force: true }); }
}
// The second clip of a scene to choose from: filmed by the video AI along the first one, see src/animate/along.js. That one stays as it is.
async function makeAlong(run) {
  if (await asksFirst(run, [{ id: run.sceneId }])) return;
  const now = () => store.getProject(run.projectId) ?? (() => { throw new Stopped(); })();
  const scene = now().scenes.find((s) => s.id === run.sceneId);
  const pieces = piecesFor(framesAlong(now(), scene).all).length;
  run.workingOn = { sceneId: run.sceneId, what: 'clip' };
  run.total = pieces + 2;
  estimateMeeting(run, pieces);
  await filmAlong({
    look: now, tell: (words) => { run.step = words; }, change: (edit) => change(run, edit), check: check(run), follow: follower(run), watch: watched,
    part: (n) => { run.part = n; }, next: () => { run.done += 1; run.part = 0; estimateMeeting(run, Math.max(0, pieces + 1 - run.done)); },
    child: (program) => { run.kill = () => program.kill('SIGKILL'); if (run.stopping) run.kill(); },
  }, run.sceneId);
  run.kill = null;
}
// A scene that goes along with the camera of its film has to know that way first. In the page that is there long before, and otherwise it is worked out now.
async function alongItsFilm(run, sceneId) {
  const project = store.getProject(run.projectId);
  const scene = project.scenes[position(project, sceneId)];
  const before = JSON.stringify(scene.composite);
  run.step = 'Working out how the camera of your film moves';
  if (!await withItsFilm(project, scene, { check: check(run), onProgress: (part) => { run.part = part; } })) return;
  run.part = 0;
  change(run, (p) => { const now = p.scenes.find((s) => s.id === sceneId); if (now && JSON.stringify(now.composite) === before) now.composite = scene.composite; });
}
// Two films of one scene that fit onto each other exactly: everybody alone, with transparency, and the background alone.
async function makeLayers(run) {
  if (await asksFirst(run, [{ id: run.sceneId }])) return;
  const project = store.getProject(run.projectId);
  const scene = project.scenes[position(project, run.sceneId)];
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.join(store.projectDir(project.id), 'exports');
  run.total = 2;
  const made = [];
  for (const [only, file, name] of [['things', `layer-${stamp}-characters.mov`, 'Characters and things, with transparency'], ['place', `layer-${stamp}-background.mp4`, 'Background']]) {
    run.step = only === 'things' ? 'Drawing everybody without the background' : 'Drawing the background alone';
    const { seconds } = await drawScene(project, scene, path.join(dir, file), { check: check(run), onProgress: (part) => { run.part = part; }, only });
    run.part = 0;
    run.done += 1;
    made.push({ file, name, url: `/files/${project.id}/exports/${file}`, bytes: fs.statSync(path.join(dir, file)).size, seconds });
  }
  change(run, (p) => {
    for (const old of p.layers?.files ?? []) fs.rmSync(path.join(dir, old.file), { force: true });
    p.layers = { sceneId: scene.id, files: made, createdAt: new Date().toISOString() };
  });
}

// The second pair of eyes goes through every scene that it has not seen yet. The picture and the video model are put away first, because
// this Mac's memory is not large enough for all of them.
// First whatever can be measured, see src/sight/index.js, and then Gemma is asked about the rest. Never both at once.
async function lookCloser(run) {
  const how = { pictures: run.only };
  const now = () => store.getProject(run.projectId) ?? (() => { throw new Stopped(); })();
  const few = new Set([...leftToSee(now(), how)].slice(0, run.count || undefined));
  const mine = (all) => all.filter((s) => s.only || few.has(s.scene.id));
  const eyes = canLook();
  const child = (program) => {
    run.kill = () => program.kill('SIGKILL');
    if (run.stopping) run.kill();
  };
  // Written down with the version that was looked at, which may be another one than the scene shows by now.
  const keep = (scene, file, work) => {
    if (!store.getProject(run.projectId)) run.stopping = true; // deleted while it looked
    if (run.stopping) return run.kill();
    change(run, (p) => { for (const v of [...(p.media?.[scene.id]?.clips ?? []), ...(p.media?.[scene.id]?.pictures ?? [])]) if (v.file === file) work(v); });
    return true;
  };
  const left = (each) => { run.secondsLeft = Number.isFinite(usual(each)) ? (run.total - run.done) * usual(each) : null; run.estimatedAt = Date.now(); };
  if (ownsComfy()) await stopComfy();
  const memory = watchMemory();
  try {
    const clips = mine(unmeasured(now(), how));
    const fresh = clips.filter((c) => !c.only);
    run.total = Math.max(fresh.length, eyes ? mine(unseen(now(), how)).length : 0);
    if (fresh.length) {
      run.step = fresh.length === 1 ? 'Measuring what can be measured in one scene' : `Measuring what can be measured in ${fresh.length} scenes`;
      left('measure');
      const began = Date.now();
      let some = 0;
      try {
        await measureScenes(clips.map((c) => ({ ...c, file: path.join(mediaDir(run.projectId), c.file) })), {
          onChild: child,
          told: (id, numbers) => {
            const c = clips.find((x) => x.id === id);
            // Whoever is only there to compare with keeps everything but how much their face looks like the others.
            keep(c.scene, c.file, (v) => { v.sight = c.only ? { ...v.sight, faces: numbers.faces ?? v.sight.faces } : { at: new Date().toISOString(), who: c.who, ...numbers }; });
            if (c.only) return;
            some += 1;
            if (!eyes) run.done += 1;
            run.step = `Measured ${some} of ${fresh.length} scenes`;
          },
        });
        if (some) remember('measure', (Date.now() - began) / 1000 / some);
      } catch (err) {
        check(run)();
        console.error(err.message); // then Gemma is asked, and the rest stays open
      }
      check(run)();
    }
    const project = now();
    const scenes = eyes ? mine(unseen(project, how)) : [];
    if (!scenes.length) return;
    Object.assign(run, { total: scenes.length, done: 0, step: 'Waking up Gemma' });
    left('look');
    let since = Date.now();
    await lookThroughScenes(project, scenes, {
      check: check(run),
      onChild: child,
      onScene: (scene) => { run.step = `Gemma looks at scene ${position(project, scene.id) + 1} of ${project.scenes.length}`; since = Date.now(); },
      found: (scene, file, seen) => {
        if (!keep(scene, file, (v) => { v.eyes = seen; })) return;
        if (run.done) remember('look', (Date.now() - since) / 1000); // the first one also waits for the model
        run.done += 1;
        left('look');
      },
    });
  } finally {
    run.measured = { mac: await memory() };
  }
}
// How long it takes for all scenes that nobody has looked at yet, in minutes. Before the first time that is a guess for a Mac with an M5 Pro.
const each = (what, guess) => (Number.isFinite(usual(what)) ? usual(what) : guess);
export const lookMinutes = (scenes) => Math.max(1, Math.round(((canLook() ? 15 + scenes * each('look', 20) : 0) + (canMeasure() ? scenes * each('measure', 3 + 12 * toolsHere().length) : 0)) / 60));

// ---------- The film look: the narrator first, then every line is filmed, then the sound ----------
async function makeEpisode(run) {
  // Its pictures are drawn by the page the moment somebody looks at them.
  if (!['preview', 'video', 'clip', 'join'].includes(run.kind)) return;
  const small = run.kind !== 'video';
  const only = run.kind === 'clip' ? run.sceneId : null;
  // Look again after every line, so text changed in the page along the way is picked up.
  while (run.kind !== 'join') {
    letBy(run);
    let project = backToBest(run, change(run, () => {}));
    for (let turn = 0; turn < 2 && !run.mute && needsVoice(project); turn += 1) { // the second turn is for a voice that steps in
      await narrate(run, await giveTones(run, project));
      project = store.getProject(run.projectId);
    }
    const todo = linesToFilm(project, small).filter((s) => !only || s.id === only);
    estimateFilm(run, project, todo, small);
    if (!todo.length) break;
    await filmLine(run, project, todo[0], small);
    run.done += 1;
  }
  if (only) return;
  check(run)();
  run.workingOn = null;
  run.secondsLeft = null;
  run.step = 'Mixing the sound';
  const project = store.getProject(run.projectId);
  const now = new Date().toISOString();
  const file = `${small ? 'preview' : 'video'}-${now.replace(/[:.]/g, '-')}.mp4`;
  const target = path.join(store.projectDir(project.id), 'exports', file);
  const key = filmKey(project);
  const { seconds, warnings } = await joinEpisode(project, { small, target, onChild: (child) => { run.kill = () => child.kill('SIGKILL'); } });
  run.kill = null;
  // With a warning it doesn't count as finished, so the button to try again stays there.
  const done = !warnings.length && !couldSpeakBetter(project);
  await addFilm(run, { file, target, seconds, warnings: [...warnings, ...steppedIn(project)], plain: false, key: done ? key : null, now, preview: small, size: pictureOf(project, small), voice: speakerIn(project), speaks: !!voiceNow(project) && !run.mute, unspoken: run.mute ? project.scenes.map((s) => s.id) : [], ...timesOf(project) });
}

// Nobody says anything and there is no music, so only the wind, the steps and the waves are heard.
const onlyWorld = (project) => !project.music && !(isQuick(project.options) && project.options.tune !== 'none') && !project.scenes.some((s) => currentSpeech(project, s));
// Who speaks in a finished video, and why it isn't the chosen voice.
const speakerIn = (project) => { const voice = voiceNow(project); return voice && { name: nameOf(voice), ...(isEleven(voice) ? { credits: project.voiceCredits || 0 } : { free: true }) }; };
function steppedIn({ spare, options }) {
  if (!spare || !isEleven(options.voice)) return [];
  const better = `${/connected/.test(spare.why) ? `Connect ElevenLabs under Voices at the top and make the video again to hear ${nameOf(options.voice)}` : `Make the video again later to hear ${nameOf(options.voice)}`}.`;
  return [spare.voice ? `A free voice on this Mac says the words, because ${spare.why}. It sounds flatter. ${better}` : `Nobody says the words, because ${spare.why}, and this computer has no voice of its own. ${better}`];
}

// A voice that fails is left out, with a warning, just like in the other looks. For one from ElevenLabs, a free one steps in.
async function narrate(run, project) {
  run.step = 'Recording the narrator';
  const acting = isEleven(voiceNow(project));
  if (acting && !canPerform()) return stepIn(run, freeBecause('voice') ?? whyNot());
  try {
    const record = () => recordVoice(project, { acts: acting ? howToAct(project, run) : null, onChild: (child) => { run.kill = () => child.kill('SIGKILL'); }, onStep: (step) => { run.step = step === 'voice' ? `Recording ${acting ? nameOf(voiceNow(project)) : 'the narrator'}` : 'Listening for the time of every word'; } });
    const credits = await (acting ? record() : twice(run, record)); // what is paid for is not asked twice here
    if (credits) {
      change(run, (p) => { p.voiceCredits = (p.voiceCredits || 0) + credits; });
      writeDown(project, { kind: 'voice', by: nameOf(voiceNow(project)), prompt: project.scenes.map((s) => `${s.say ? `[${s.say}] ` : ''}${s.narration}`).join('\n'), credits });
    }
  } catch (err) {
    check(run)();
    if (acting) { console.error(err); return stepIn(run, err.message); }
    staysMute(run, err);
  } finally {
    run.kill = null;
  }
  return check(run)();
}

async function filmLine(run, project, scene, small) {
  const file = `clip-${shortId(scene.id)}-${Date.now()}.mp4`;
  const target = path.join(mediaDir(project.id), file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const { shot, version } = filmJob(project, scene, small);
  const started = Date.now();
  run.workingOn = { sceneId: scene.id, what: 'clip' };
  run.step = `Filming line ${position(project, scene.id) + 1} of ${project.scenes.length}`;
  await drawClip(shot, target, { check: check(run), codec: await clipCodec(small), onProgress: (part) => { run.part = part; } });
  run.part = 0;
  remember(small ? 'film-preview' : 'film', (Date.now() - started) / 1000 / shot.frames);
  const seen = await watched(target);
  change(run, (p) => {
    if (p.scenes.some((s) => s.id === scene.id)) addClip(p, scene.id, { file, ...version, seen }, neededFiles(p));
    else fs.rmSync(target, { force: true });
  });
}

// What a finished video says about its narrator, and whether another try could bring a better voice.
function aboutVoice(run, project) {
  if (run.unspoken) return [`The narrator is not in this video, because ${run.unspoken}. When that is solved, make the video again. Your pictures and clips stay as they are.`];
  const speakers = isNarrated(project.options) ? project.scenes.map((s) => currentSpeech(project, s)?.by) : [];
  // The lines can be from an earlier run, for example when the shared pictures were looked at in between.
  const instead = run.instead ?? withoutSean();
  const because = instead ? `, because ${instead.why}` : '';
  if (speakers.includes('spare')) return [`A free voice on this Mac says the narrator's lines${because}. It sounds flatter than the emotional narrator.`];
  if (speakers.includes('here') && instead?.chosen === false) return [`The emotional voice on this Mac says the narrator's lines${because}.`];
  return [];
}
const notDone = (run) => !!run.unspoken || run.instead?.chosen === false;
// One scene for cutFilm: its clip or picture, its line, and what the storyboard and the review say about it. painted: in a preview, where
// nothing is filmed yet and the planned camera moves over the picture.
function shotOf(project, scene, file, painted) {
  const speech = currentSpeech(project, scene);
  const { seen, smooth } = (!painted && currentClip(project, scene)) || {};
  return {
    file, still: painted || isStill(project, scene), seconds: scene.durationSec, text: spokenOnly(scene.narration), place: scene.plan?.place, camera: scene.plan?.camera, travels: !!scene.plan && movesInTheEdit(scene.plan, scene.motion) && !movedItself(smooth?.closer),
    nudge: scene.edit?.cut, show: scene.edit?.words,
    hush: { real: 'clip', off: 'all' }[scene.edit?.sound], sounds: soundsIn(project, scene),
    ...(speech && { voice: path.join(mediaDir(project.id), speech.file), spoken: speech.seconds, words: speech.words, parts: speech.parts, rest: speech.rest }),
    ...(seen && !seen.failed && { stands: seen.wakes, loud: seen.sound?.loudness }),
  };
}
// Joining a film takes many programs, one after the other, and the last one may take a minute. Whoever presses Stop has the one that is at work ended right
// away. Nothing is lost with that, because it is always joined from the beginning, and no half film stays behind.
async function stopsAtOnce(run, files, work) {
  const programs = new Set();
  run.kill = () => { for (const child of programs) child.kill('SIGKILL'); };
  try {
    return await handingOver((child) => {
      programs.add(child.once('close', () => programs.delete(child)));
      if (run.stopping) child.kill('SIGKILL');
    }, work);
  } catch (err) {
    for (const file of files) if (file) fs.rmSync(file, { force: true });
    throw err;
  } finally {
    run.kill = null;
  }
}
async function join(run) {
  check(run)();
  run.workingOn = null;
  run.secondsLeft = null;
  run.step = 'Joining the video';
  const project = store.getProject(run.projectId);
  const { options } = project;
  const preview = run.kind === 'preview';
  const key = filmKey(project, { preview });
  const now = new Date().toISOString();
  const file = `${preview ? 'preview' : 'video'}-${now.replace(/[:.]/g, '-')}.mp4`;
  const target = path.join(store.projectDir(project.id), 'exports', file);
  const { warnings, seconds, plain, starts, sounds, spoken, faded, soft, laid, hushed } = await joinScenes(run, project, { target, preview, plain: preview ? null : withoutMusic(target), dir: store.projectDir(project.id) });
  const unspoken = project.scenes.filter((s) => needsSpeech(project, s)).map((s) => s.id);
  if (unspoken.length) warnings.push('The voice did not work, so some shots have no spoken words.');
  const narrated = isNarrated(options);
  warnings.push(...aboutVoice(run, project), ...(narrated ? [] : steppedIn(project)));
  await addFilm(run, { file, target, seconds, warnings, plain, preview, faded, soft, laid, made: project, ...(!preview && project.direction && { scenes: filesIn(project) }), key: notDone(run) || couldSpeakBetter(project) ? null : key, now, starts: project.scenes.map((s, i) => ({ id: s.id, at: starts[i], ...(sounds && { heard: { ...sounds[i], edit: s.edit?.sound } }) })), cuts: starts.slice(1), spoken, speaks: isQuick(options) && !!voiceNow(project) && !run.mute, alone: onlyWorld(project), hushed, voice: narrated ? null : speakerIn(project), unspoken });
  if (!preview && isComposite(options)) forgetJoined(project, 0); // it is all in there now
}
// The scenes of a project one after the other in one file, with everything that is heard in it. dir: the folder for what is only needed meanwhile. quick: only to look at for now.
// Gives what joinFilm gives, and where it gets dark (faded), where something else lies over a scene for a moment (soft), which sounds are in it (laid, see layScenes in
// src/composite/sound.js), and whether nothing is heard at all (hushed).
async function joinScenes(run, project, { target, preview = false, plain = null, dir, quick = false }) {
  const { options } = project;
  const at = (v) => (v ? path.join(mediaDir(project.id), v.file) : null);
  const clips = project.scenes.map((scene) => (preview || isStill(project, scene) ? currentPicture : currentClip)(project, scene));
  if (clips.some((c) => !c)) throw new Error('Some shots are not finished yet.');
  const narrated = isNarrated(options);
  const scened = isScenes(options);
  const looks = await finishOf(project, project.scenes.map((s) => currentPicture(project, s)));
  const edit = directionOf(project)?.edit;
  const how = {
    captions: options.captions,
    music: at(project.music),
    tune: options.tune,
    musicLevel: options.musicLevel,
    workDir: path.join(dir, 'join'),
    target,
    plain,
    onStep: (i) => {
      check(run)();
      run.step = i === clips.length || clips.length === 1 ? 'Finishing the sound' : `Joining ${isComposite(options) ? 'scene' : 'shot'} ${i + 1} of ${clips.length}`;
    },
  };
  const over = isComposite(options) && !preview ? await softly(project, clips).catch((err) => { console.error(`Where two scenes meet: ${err.message}`); return []; }) : [];
  const rates = edit || isStage(options) ? [] : await Promise.all(project.scenes.map(async (s, i) => (isStill(project, s) ? null : (await probe(at(clips[i]))).fps)));
  // A scene of own files that doesn't last for a whole number of pictures gets as many as were drawn, and none is held until the next scene begins.
  const picturesIn = (scene, rate) => Math.round((Math.max(1, Math.round(secondsOf(scene) * rate)) / rate) * filmRate(rates));
  // Clips that were filmed from somebody's own scene sound like that scene, see letTheAi in src/animate/convert.js.
  const filmed = soundOfScene(project);
  const own = isComposite(options) || !!filmed;
  // The place is heard through all scenes without a gap, so its sound is put together for the whole video at once. The viewer who speaks stands
  // in it too, and does not sit at a microphone.
  const said = project.scenes.map((s) => currentSpeech(project, s)).map((v) => v && { file: at(v), seconds: v.seconds });
  const here = (name) => path.join(dir, name);
  const heard = filmed ?? (own ? await layScenes(project, project.scenes.map((s) => ({ ...s, composite: currentClip(project, s)?.settings ?? s.composite })), here('heard.wav'), { last: placeAsSet(project.scenes)(said.map((v) => v?.seconds ?? 0), project.scenes.map(secondsOf)).last }) : null);
  if (own) for (const [i, v] of said.entries()) if (v) { const file = here(`said-${i}.wav`); await soundAround({ file: v.file, target: file, me: true }); v.file = file; }
  const made = await stopsAtOnce(run, [target, how.plain], () => (edit ? cutFilm({ ...how, edit, quick: isQuick(options), shots: project.scenes.map((s, i) => shotOf(project, s, at(clips[i]), preview)) }) : joinFilm({
    ...how,
    fps: filmRate(rates),
    ...((narrated || scened || own) && { narrator: { voices: said, place: own ? placeAsSet(project.scenes) : scened ? placeByReaction(project.scenes) : placeLines, captions: scened || own, whispers: narrated } }),
    shots: project.scenes.map((scene, i) => ({ clip: at(clips[i]), fps: rates[i], still: isStill(project, scene), over: over[i], ...(isComposite(options) && rates[i] && { frames: picturesIn(scene, rates[i]) }), mute: own && !heard?.file, ...(options.kind === 'nostalgia' && i > 0 && !isStill(project, scene) && shotBefore(project, scene) && { after: at(clips[i - 1]) }), seconds: scene.durationSec, finish: looks[i], voice: narrated || scened || own ? null : at(currentSpeech(project, scene)), parts: currentSpeech(project, scene)?.parts, narration: spokenOnly(scene.narration), ...(isStage(options) && { least: stageSeconds(project, scene), sounds: soundsOf(scene.stage, stageSeconds(project, scene)) }) })),
    story: isQuick(options),
    effects: options.effects,
    quick,
    ...(own && { fades: false, soundtrack: heard?.file ?? null }), // a short begins with its first picture, not with black
  })));
  if (own) for (const file of [!filmed && heard?.file, ...said.map((v) => v?.file)]) if (file) fs.rmSync(file, { force: true });
  const { starts, seconds } = made;
  const faded = own ? fadesOf(project.scenes.map((s, i) => ({ from: starts[i], to: starts[i + 1] ?? seconds, fade: (currentClip(project, s)?.settings ?? s.composite)?.fade }))) : [];
  // When something else lies over a scene for a moment, see src/animate/soft.js. There the film looks different from that scene, and is meant to.
  const soft = over.flatMap((all, i) => all.map((o) => [starts[i] + (o.from ?? 0), starts[i] + (o.from ?? 0) + o.lasts].map((t) => Math.round(t * 100) / 100)));
  return { ...made, faded, soft, laid: heard?.laid ?? null, hushed: own && !heard?.file };
}

// The film as far as it is finished, up to one of its scenes, or that scene alone once a voice says something in it: a clip has no words in it, they come in when all scenes are
// joined. So this is joined in the same way, only quickly, for somebody who is asked whether the scene is right. It is made once, and again when anything in it is another one.
// Gives { file, seconds, scenes }, or null as long as a scene of it is missing.
export async function joinUpTo(run, project, id, { alone = false } = {}) {
  const n = project.scenes.findIndex((s) => s.id === id);
  const part = { ...project, scenes: project.scenes.slice(alone ? n : 0, n + 1) };
  if (n < 0 || part.scenes.some((s) => !currentClip(project, s))) return null;
  const file = `so-far-${fingerprint(filmKey(part), part.scenes.map((s) => currentSpeech(project, s)?.file ?? null))}.mp4`;
  const target = path.join(mediaDir(project.id), file);
  if (!fs.existsSync(target)) {
    const dir = path.join(store.projectDir(project.id), 'so-far');
    fs.rmSync(dir, { recursive: true, force: true }); // of one that was broken off
    fs.mkdirSync(dir);
    try {
      await joinScenes(run, part, { target: path.join(dir, file), dir, quick: true });
      fs.renameSync(path.join(dir, file), target);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  forgetJoined(project, 6);
  return { file, seconds: (await probe(target)).seconds, scenes: part.scenes.length };
}
// The newest ones stay, because somebody may still be asked about them.
function forgetJoined(project, many) {
  const dir = mediaDir(project.id);
  const all = fs.readdirSync(dir).filter((f) => /^so-far-[\w-]+\.mp4$/.test(f)).map((f) => ({ f, at: fs.statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => b.at - a.at);
  for (const { f } of all.slice(many)) fs.rmSync(path.join(dir, f), { force: true });
}

// A clip the person filmed. Its words are heard once, and can be corrected before making it again.
async function dress(run) {
  const project = store.getProject(run.projectId);
  const dir = store.projectDir(project.id);
  const clip = path.join(mediaDir(project.id), project.clip.file);
  let { lines } = project;
  let warning = null;
  if (!lines && project.options.captions) {
    run.step = 'Listening to what you say';
    try {
      if (!canListen()) throw new Error('the listener is not installed');
      lines = await listen(clip, path.join(dir, 'listen'), (child) => { run.kill = () => child.kill('SIGKILL'); });
      if (!lines.length) warning = 'No words were heard, so there are no captions.';
    } catch (err) {
      check(run)();
      console.error(err);
      warning = 'The words could not be written down, so there are no captions. Paste the install line again to add the part that listens.';
    }
    run.kill = null;
    check(run)();
    if (lines) change(run, (p) => { if (p.clip.file === project.clip.file) p.lines = lines; });
  }
  run.step = 'Making your video';
  const now = new Date().toISOString();
  const file = `video-${now.replace(/[:.]/g, '-')}.mp4`;
  const target = path.join(dir, 'exports', file);
  const { options, music } = project;
  const { seconds, warnings, plain } = await dressClip({ clip, lines, options, music: music && path.join(mediaDir(project.id), music.file), workDir: path.join(dir, 'join'), target, plain: withoutMusic(target) });
  if (warning) warnings.push(warning);
  await addFilm(run, { file, target, seconds, warnings, plain, key: ownKey({ ...project, lines }), now });
}

const withoutMusic = (file) => file.replace(/\.mp4$/, '-no-music.mp4');
// What can be measured in the finished file, see src/checks.js. Nothing it finds keeps a video from being finished, and nothing it doesn't
// find makes one good. cuts: when the picture is supposed to change, or null when nobody knows. painted: nothing in it is filmed yet, so
// of course it stands still. hushed: somebody wants no sound in it. faded: when it is meant to be dark, see fadesOf in src/checks.js. spoken: when somebody says
// something in it, as [from, to] in seconds, or nothing when it isn't known.
async function watchFilm(run, file, { cuts = null, size, speaks, alone, painted, drawn, hushed = false, faded = [], spoken = [] }) {
  run.step = 'Checking the finished video';
  try {
    const seen = await measure(file, { cuts: cuts ?? [] });
    if (!cuts) seen.jumps = [];
    if (seen.sound && spoken.length) seen.sound.words = await loudnessDuring(file, spoken);
    return { problems: filmProblems(seen, { size, speaks, alone, drawn, faded }).filter((p) => !(painted && p.what === 'frozen') && !(hushed && p.what === 'mute')), cuts: seen.cuts.length, loudness: seen.sound?.loudness ?? null };
  } catch (err) {
    console.error(err);
    return undefined;
  }
}
// take: how many parts a film in one take is made of. meeting: which take of a meeting it is. starts, begins: when each scene begins; begins is for the town, whose lines are
// changed one by one below and not from the finished video. speaks: whether somebody talks all the time. unspoken: the scenes whose words nobody
// says, because the voice did not work. scenes: see filesIn in src/composite/made.js. made: the project as it was when its scenes began to be joined.
async function addFilm(run, { take, meeting, made, scenes, starts, begins, cuts, faded, soft, laid, spoken, speaks = false, alone = false, hushed = false, voice, unspoken = [], file, target, seconds, warnings, plain, key, now, preview = false, size = FILM }) {
  const drawn = isFilm(store.getProject(run.projectId).options);
  const seen = await watchFilm(run, target, { cuts, size, speaks, alone, drawn, hushed, faded, spoken, painted: preview && !drawn });
  if (!preview) writeDown(store.getProject(run.projectId), { kind: 'video', file, seconds: undefined, length: seconds, width: size.width, height: size.height });
  change(run, (p) => {
    // A preview is only there to be judged, so the newest one is enough.
    const old = preview ? (p.exports || []).filter((x) => x.preview) : [];
    for (const x of old) fs.rmSync(path.join(path.dirname(target), x.file), { force: true });
    p.exports = [
      { file, url: `/files/${p.id}/exports/${file}`, plainUrl: plain ? `/files/${p.id}/exports/${withoutMusic(file)}` : null, bytes: fs.statSync(target).size, width: size.width, height: size.height, durationSec: seconds, warnings, costUsd: p.script?.costUsd || 0, film: true, preview, key, ...(scenes && { scenes }), ...(starts && { starts }), ...(begins && { begins }), ...(voice && { voice }), ...(unspoken.length && { unspoken }), ...(hushed && { hushed }), ...(take && { take }), ...(meeting && { meeting }), ...(seen && { seen }), ...(spoken?.length && { spoken: spoken.map((p) => p.map((v) => Math.round(v * 100) / 100)) }), ...(soft?.length && { soft }), ...(laid && { laid }), createdAt: now },
      ...(p.exports || []).filter((x) => !old.includes(x)),
    ];
    for (const x of [...old, ...p.exports.splice(10)]) forgetVersion(p, x.file);
    if (p.options.kind !== 'own' && !take && !meeting) keepVersion(p, file, made);
  });
}

// ---------- Time left, learned from earlier jobs on this Mac ----------
const TIMINGS = () => path.join(store.dataDir(), 'timings.json');

function remember(name, seconds) {
  const all = store.readJson(TIMINGS(), {});
  all[name] = [...(all[name] || []), seconds].slice(-5);
  store.writeJson(TIMINGS(), all);
}

function usual(name) {
  const list = store.readJson(TIMINGS(), {})[name];
  return list ? [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] : NaN;
}
function estimateFilm(run, project, todo, small) {
  run.total = run.done + todo.length;
  const parts = partsOf(project);
  const left = todo.reduce((n, s) => n + parts[s.id].frames, 0) * usual(small ? 'film-preview' : 'film');
  run.secondsLeft = Number.isFinite(left) ? left : null;
  run.estimatedAt = Date.now();
}

function estimate(run, project, pictures, clips, parts = []) {
  run.total = run.done + parts.length + pictures.length + clips.length;
  const left = (pictures.length ? (parts.length + pictures.filter((s) => ownPicture(project, s)).length * run.tries) * usual('picture') : 0)
    + (clips.length ? clips.reduce((n, s) => n + s.durationSec, 0) * (isStage(project.options) ? usual('drawing') : usualClip(project.options.quality)) : 0);
  run.secondsLeft = Number.isFinite(left) ? left : null;
  run.estimatedAt = Date.now();
}
