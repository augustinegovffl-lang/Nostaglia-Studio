// The work queue. One job runs at a time, because one AI model fills a 24 GB Mac.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './storage.js';
import { canEndOnPicture, CLIP_SIZES, clipGraph, newSeed, PICTURE, pictureGraph, runJob, uploadImage } from './comfy.js';
import { comfyRunning, ensureComfy, keepAwake, ownsComfy, stopComfy } from './local.js';
import { drawClip } from './draw.js';
import { speakLines } from './voice.js';
import { redrawOptions, referencesFor as addedTo, setRedrawn, toRedraw } from './assets.js';
import { addVersion, clipEnds, currentClip, currentPicture, currentSpeech, currentStar, dropUnusedMedia, filmKey, isStill, keyOfPicture, mediaDir, mediaOf, needsSpeech, setSpeech, setStar, shotBefore, speechKey, speechPlan, stageSeconds, starNeeded } from './media.js';
import { blankStoryboard, clipKey, clipPrompt, editPrompt, fingerprint, generateStoryboard, isFilm, isQuick, isShort, isStage, LIMITS, NO_TEXT, picturePrompt, sanitizeScenes, stageKey, starPrompt, yearIn } from './storyboard.js';
import { addClip, clipCodec, filmJob, joinEpisode, linesToFilm, needsVoice, partsOf, pictureOf, recordVoice } from './town-episode.js';
import { paceStory, storyTemplate, templateCast } from './stories.js';
import { lessons } from './learn.js';
import { changeMotion, linesOnly, plainShots, writeShots } from './writer.js';
import { isSilent, planShots, writerBrief } from './modes.js';
import { FILM, joinFilm, lastFrame, layCanOver, layOver, referenceSheet, skyOf } from './film.js';
import { heroOf, nameIn, usedIn } from './library.js';
import { broughtBy, carriesCan, hasHero, HERO, heroTemplate, inTakes, putRight, realCanPrompt, withoutCan } from './nostalgia.js';
import { arcFor, handsOver, tellArc } from './arc.js';
import { inTake, takePicture } from './take.js';
import { isNarrated, needsTake, placeLines, narrators, recordHere, recordSpare, recordTake, setTake, spokenOnly } from './narration.js';
import { soundsOf } from './sounds.js';
import { isScenes, placeByReaction, setStarts } from './direct.js';
import { finishOf, matchedPicture, scenePicture, useBase } from './scene-maker.js';
import { readDirection, reactionAt } from '../public/scene-words.js';
import { canListen, dressClip, listen, ownKey } from './own.js';
import { canPerform } from './elevenlabs.js';
import { onlyHere } from './alone.js';

class Stopped extends Error {}

// preview: a small, quick version of the whole video, for the film look only.
const KINDS = ['write', 'star', 'pictures', 'preview', 'video', 'picture', 'clip', 'join', 'own', 'voice'];
const runs = []; // oldest first; finished ones stay until the same project starts again
let working = false;

const active = (r) => r.status === 'queued' || r.status === 'running';
export const activeRun = (projectId) => runs.find((r) => r.projectId === projectId && active(r));

// ---------- The line survives closing the app ----------
// Everything that waits or runs is kept in a file. After opening the app again it is not started by itself, because that can take the
// whole Mac for hours. It is offered instead.
const lineFile = () => path.join(store.dataDir(), 'queue.json');
let left = []; // what was not finished when the app closed
let closing = false;

// What is still to be done of a run. A change that is already worked in must not be made twice.
function stillToDo({ projectId, kind, sceneId, then, count, again, match, tries, done, instruction, rest }) {
  if (rest !== undefined) return rest && { projectId, ...rest };
  return { projectId, kind, sceneId, then, count, again, match, instruction, tries: kind === 'picture' ? Math.max(1, tries - done) : tries };
}
function keepLine() {
  if (!closing) store.writeJson(lineFile(), [...left, ...runs.filter((r) => active(r) && !r.stopping).map(stillToDo).filter(Boolean)]);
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
// from its saved recipe.
export function startRun(projectId, { kind, sceneId = null, instruction = '', then = null, count = 0, tries = 1, again = null, match = false }) {
  if (!KINDS.includes(kind)) throw Object.assign(new Error('unknown job'), { status: 400 });
  if (!['video', 'preview', 'pictures'].includes(then)) then = null;
  if (activeRun(projectId)) throw Object.assign(new Error('This video is already being worked on.'), { status: 409 });
  const project = store.getProject(projectId);
  if (kind === 'own' && !project.clip) throw Object.assign(new Error('Add your clip first.'), { status: 400 });
  if (!['write', 'own'].includes(kind) && !project.scenes.length) throw Object.assign(new Error('Write the shots first.'), { status: 400 });
  if (['picture', 'clip'].includes(kind) && !project.scenes.some((s) => s.id === sceneId)) {
    throw Object.assign(new Error('That shot no longer exists.'), { status: 404 });
  }
  if (!isFilm(project.options)) {
    if (kind === 'preview') kind = 'video';
    if (then === 'preview') then = 'video';
  }
  if (again !== null && !recipeOf(project, kind, sceneId, again)) throw Object.assign(new Error('How that one was made was not saved.'), { status: 404 });
  for (let i = runs.length - 1; i >= 0; i -= 1) if (runs[i].projectId === projectId) runs.splice(i, 1);
  const run = {
    projectId, kind, sceneId, then, count, again, tries: Math.min(4, Math.max(1, Math.trunc(Number(tries)) || 1)), match: match === true, status: 'queued', step: 'Waiting for its turn', done: 0, total: 0, secondsLeft: null, error: null,
    instruction: String(instruction).trim().slice(0, 500), workingOn: null, stopping: false, kill: null,
  };
  left = left.filter((job) => job.projectId !== projectId);
  runs.push(run);
  keepLine();
  next();
  return publicRun(run);
}

export function stopRun(projectId) {
  const run = activeRun(projectId);
  if (!run) return;
  run.stopping = true;
  if (run.status === 'queued') run.status = 'stopped';
  else {
    run.step = 'Stopping';
    run.kill?.();
  }
  keepLine();
}

export function stopAll() {
  for (const run of runs) stopRun(run.projectId);
}

export function publicRun(run) {
  const { projectId, kind, sceneId, status, step, total, error, workingOn } = run;
  const done = run.done + (run.part || 0);
  // Count down between updates, but never promise that it's over.
  const passed = run.estimatedAt ? (Date.now() - run.estimatedAt) / 1000 : 0;
  const secondsLeft = run.secondsLeft === null ? null : Math.max(5, Math.round(run.secondsLeft - passed));
  return { projectId, kind, sceneId, status, step, done, total, error, workingOn, secondsLeft };
}
export const listRuns = () => runs.map((run) => ({ ...publicRun(run), title: store.getProject(run.projectId)?.title }));

async function next() {
  if (working) return;
  const run = runs.find((r) => r.status === 'queued');
  if (!run) return keepAwake(false);
  working = true;
  keepAwake(true);
  run.status = 'running';
  try {
    await perform(run);
    run.status = run.stopping ? 'stopped' : 'done';
  } catch (err) {
    run.status = run.stopping || err instanceof Stopped ? 'stopped' : 'failed';
    if (run.status === 'failed') {
      console.error(err);
      run.error = err.message;
    }
  }
  run.kill = null;
  run.workingOn = null;
  run.secondsLeft = null;
  keepLine();
  working = false;
  next();
}

const check = (run) => () => {
  if (run.stopping) throw new Stopped();
};

// Change the saved project in one go, so edits made in the page meanwhile are never lost.
function change(run, edit) {
  const project = store.getProject(run.projectId);
  if (!project) throw new Stopped();
  edit(project);
  return store.saveProject(project);
}

async function perform(run) {
  if (run.kind === 'own') return dress(run);
  if (run.kind === 'write') {
    await write(run);
    if (!run.then) return;
    run.kind = run.then;
    keepLine();
  }
  if (isFilm(store.getProject(run.projectId).options)) return makeEpisode(run);
  if (run.kind === 'star') return makeStar(run);
  if (run.kind === 'voice') {
    await speak(run);
    if (run.mute) throw new Error(run.unspoken || 'The voice did not work.');
    return;
  }
  if (run.instruction && ['picture', 'clip'].includes(run.kind) && !isStage(store.getProject(run.projectId).options)) {
    await changeShot(run);
    if (run.then !== 'video') return;
    Object.assign(run, { kind: 'video', instruction: '', rest: undefined });
    keepLine();
  }
  if (run.kind === 'clip' && !run.again && inScenes(store.getProject(run.projectId).options)) return makeScene(run, run.sceneId);
  if (run.kind === 'picture') {
    if (starNeeded(store.getProject(run.projectId))) await makeStar(run);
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
    if (!currentPicture(project, project.scenes.find((s) => s.id === run.sceneId))) await makePicture(run, run.sceneId);
    return makeClip(run, run.sceneId);
  }
  // Somebody who asks for the pictures first wants to see every scene, so every scene starts from its own picture and what they
  // approve is what moves. Straight to the video, scenes carry on from the clip before. In gaming nostalgia the approved pictures
  // are the moments that one long take passes through, so nothing has to be cut.
  if (run.kind === 'pictures' && store.getProject(run.projectId).options.kind !== 'nostalgia' && !isScenes(store.getProject(run.projectId).options)) {
    change(run, (p) => { for (const s of p.scenes) if (shotBefore(p, s) && !currentClip(p, shotBefore(p, s))) s.follows = false; });
  }
  // Look again after every job, so text changed in the page along the way is picked up.
  while (run.kind !== 'join') {
    check(run)();
    if (run.kind === 'video') await speak(run);
    const project = change(run, () => {});
    const stage = isStage(project.options);
    // A shot that carries on from the one before has no picture until that one moves.
    const canStart = (s) => ownPicture(project, s) || currentClip(project, shotBefore(project, s));
    const pictures = stage ? [] : project.scenes.filter((s) => !currentPicture(project, s));
    const clips = run.kind === 'pictures' ? [] : project.scenes.filter((s) => !isStill(project, s) && !currentClip(project, s));
    estimate(run, project, pictures, clips);
    const next = pictures.find(canStart);
    if (next && starNeeded(project)) await makeStar(run);
    else if (next) for (let n = 0; n < (ownPicture(project, next) ? run.tries : 1); n += 1) await makePicture(run, next.id);
    else if (clips.length) await (stage ? drawShot : makeClip)(run, clips[0].id);
    else break;
    run.done += 1;
  }
  if (run.kind === 'pictures') return;
  await speak(run);
  await join(run);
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
  return (project.uses ?? []).find((u) => u.type !== 'place' && (nameIn(u.name).test(wish) || plainWords(u.name).split(/\s+/).some((w) => w.length > 3 && words.includes(w))));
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

async function write(run) {
  const project = store.getProject(run.projectId);
  const { idea, options, episode, setup, script, uses, assets = [] } = project;
  run.step = isFilm(options) ? 'Writing the story' : 'Writing the shots';
  const count = setup ? planShots(setup, options).count : run.count;
  const story = isShort(options);
  const hero = options.kind === 'nostalgia';
  let written;
  let notice = null;
  let reason = 'the writer left too much out';
  let short = false;
  try {
    written = script && isFilm(options) ? linesOnly(script) : await writeShots({
      id: project.id, idea, count, options, episode, script, uses, opening: !!project.opening, ...(setup && { brief: writerBrief(setup, options, assets) }),
      people: assets.filter((a) => a.kind === 'character').map((a) => a.name), learned: lessons(project),
    }, { onStop: (stop) => { run.kill = stop; }, stopped: () => run.stopping });
    // It was written again when something was missing. Whatever is still wrong is said, and a story that is far too short isn't filmed.
    short = !script && written.found?.some((f) => f.short);
    notice = [
      written.instead && `Claude could not write this one, because ${written.instead}. The free writer on this Mac did it.`,
      short && 'The story came out much too short, so nothing was made from it yet. Write a new story from the idea, or add to it yourself.',
    ].filter(Boolean).join(' ') || null;
  } catch (err) {
    if (err.costUsd) change(run, (p) => { p.script = { by: 'template', costUsd: (p.script?.costUsd || 0) + err.costUsd }; });
    check(run)();
    console.error(err);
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
  change(run, (p) => {
    const before = p.scenes;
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
    if (written.by) p.script = { by: written.by, costUsd: (p.script?.costUsd || 0) + written.costUsd };
    if (written.title) p.title = written.title;
    p.options.people = written.people;
    if (written.cast) p.cast = options.kind === 'star' ? { ...written.cast, narrator: { ...written.cast.narrator, ...p.looks } } : written.cast;
    // The writer may call the hero by name.
    const { name } = (hero && heroOf(p)) || {};
    if (name) for (const s of p.scenes) for (const key of ['visual', 'motion']) s[key] = s[key].replace(nameIn(name), HERO);
    if (hero) {
      const brought = broughtBy(idea, p.uses ?? [], nameIn);
      const arc = arcFor({ idea, brought, uses: p.uses ?? [], count });
      // The handover is what the story is about, so it is never left to chance.
      const own = written.by === 'claude' && brought && handsOver(p.scenes, brought);
      if (arc && !own) p.scenes = sanitizeScenes(inTakes(tellArc(p.scenes, arc), options.narrator));
      if (written.by || arc) putRight(p.scenes, p.uses ?? [], brought, nameIn);
      if (arc && short && !options.narrator) {
        short = false;
        p.notice = `The app told the story in its own way, because ${reason}.`;
      }
      // Written again, everything is made new, and the pictures from before stay as older versions to compare with.
      p.round = (p.round ?? 0) + 1;
      before.forEach(({ id }, i) => {
        const m = p.media?.[id];
        if (p.scenes[i] && m?.pictures.length && !m.recording && !m.pictures.some((v) => v.own)) p.scenes[i].id = id;
      });
    }
    if (!story && !hero) p.options.year ??= written.year ?? yearIn(idea) ?? (setup && setup.base !== 'pov' ? null : 1996);
    dropUnusedMedia(p);
  });
  // A template or half a story is only a starting point, so don't spend an hour turning it into a video.
  if (short) run.then = null;
}

// The length and movement that the settings ask for, and no words in a video without any.
function paceShots(scenes, setup, options) {
  const { each } = planShots(setup, options);
  return scenes.map((s, i) => ({
    ...s, durationSec: each, narration: isSilent(options) ? '' : s.narration,
    still: options.movement === 'none' || (options.movement === 'few' && i % 3 !== 0),
  }));
}

// Make the voice for every shot whose words changed. A voice that fails is left out, with a warning.
async function speak(run) {
  if (run.mute) return;
  const project = store.getProject(run.projectId);
  if (needsTake(project, { better: !run.tried })) return recordLines(run, project);
  const { options } = project;
  const scenes = project.scenes.filter((s) => needsSpeech(project, s));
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
    made = await speakLines(lines, { voice: options.voice, pitch: options.pitch, story: isQuick(options), workDir: path.join(store.projectDir(project.id), 'speech') },
      (child) => { run.kill = () => child.kill('SIGKILL'); });
  } catch (err) {
    check(run)();
    console.error(err);
    run.mute = true;
    return;
  } finally {
    run.kill = null;
  }
  check(run)();
  change(run, (p) => {
    scenes.forEach(({ id }, i) => {
      if (p.scenes.some((s) => s.id === id)) setSpeech(p, id, { file: lines[i].file, ...made[i], key: lines[i].key });
      else fs.rmSync(lines[i].target, { force: true });
    });
  });
}

// The emotional narrator says all lines in one take. When he can't, a voice of this Mac says them, and the video says why.
async function takesOf(run, project) {
  const how = { workDir: path.join(store.projectDir(project.id), 'listen'), onStop: (stop) => { run.kill = stop; } };
  const makers = { sean: recordTake, here: recordHere, spare: recordSpare };
  // Not having ElevenLabs is a choice, so then nothing went wrong and the video counts as finished.
  run.instead ??= canPerform() ? null : { why: onlyHere() ? '"Only on this Mac" is switched on' : 'ElevenLabs is not connected', chosen: true };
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
    check(run)();
    console.error(err.message);
    run.mute = true;
    run.unspoken = err.message;
  } finally {
    run.kill = null;
  }
}

// Run one ComfyUI job. If the engine crashed and this app runs it, start it again and retry once.
async function generate(run, build, target) {
  for (let attempt = 0; ; attempt += 1) {
    check(run)();
    if (!(await comfyRunning())) run.step = 'Starting the AI engine';
    await ensureComfy(check(run));
    const { label, job } = await build();
    check(run)();
    run.step = label;
    try {
      return await runJob(job, target, check(run));
    } catch (err) {
      if (!err.engineLost || attempt > 0) throw err;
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
async function makeStar(run) {
  const file = `star-${Date.now()}.png`;
  const target = path.join(mediaDir(run.projectId), file);
  const started = Date.now();
  let made;
  await generate(run, async () => {
    made = store.getProject(run.projectId);
    return {
      label: 'Drawing your star',
      job: pictureGraph({ prompt: starPrompt(made.options), seed: newSeed(), image: await uploadImage(path.join(mediaDir(made.id), made.reference.file)) }),
    };
  }, target);
  remember('picture', (Date.now() - started) / 1000);
  change(run, (p) => setStar(p, file, made));
}

// A photo of a real person among the added characters becomes a made character first, once.
async function redrawCharacter(run, asset) {
  const file = `character-${asset.id}-${Date.now()}.png`;
  let options;
  await generate(run, async () => {
    ({ options } = store.getProject(run.projectId));
    return { label: `Drawing ${asset.name}`, job: pictureGraph({ prompt: starPrompt(redrawOptions(options)), seed: newSeed(), image: await uploadImage(path.join(mediaDir(run.projectId), asset.file)) }) };
  }, path.join(mediaDir(run.projectId), file));
  change(run, (p) => setRedrawn(p, asset.id, file, options));
}

// Which finished picture a new one copies the people and style from: the star, or the first earlier picture. A cartoon hero is
// copied from the first picture that shows the hero.
function modelFor(project, i) {
  const star = currentStar(project);
  if (star || !project.options.sameLook) return star;
  const earlier = project.scenes.slice(0, i).filter((s) => currentPicture(project, s));
  const best = project.options.kind === 'nostalgia' && hasHero(project.scenes[i].visual) && earlier.find((s) => hasHero(s.visual));
  const scene = best || earlier[0];
  if (!scene) return null;
  const picture = currentPicture(project, scene);
  // The can in the viewer's hand belongs to that one scene only.
  return { ...picture, file: picture.without || picture.file, hero: hasHero(scene.visual) };
}

// The pictures a new one copies from, at most two, and what they show. Characters always come from the supplied pictures and never
// from an earlier scene, so they can't change a little more with every scene.
const VIEWS = 4;
async function referencesFor(project, i, scene = project.scenes[i]) {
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
    if (things && used.length > things) used = [...used.slice(0, VIEWS + used.length - things - 1), { type: 'scene', name: '', withHero: model.hero, pictures: [model.file] }];
  }
  const sheets = [];
  const files = [];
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
    sheets.push({ kind, shows: shows.map((u) => ({ type: u.type, name: u.name, description: u.description, person: u.person, drawn: u.drawn, size: u.size, withHero: u.withHero, hero: u === heroOf(project), views: shows.length === 1 ? pictures.length : 1 })) });
  }
  if (model && files.length < 2) {
    files.push(model.file);
    sheets.push({ kind: 'scene', hero: model.hero });
  }
  return { files, sheets };
}

// Everything needed to make a picture or clip again: what the model was told, its settings and the seed. It stays with the
// version, and in a list for the whole video that is never cleaned up.
function keepRecipe(run, sceneId, kind, file, job) {
  const made = { ...job.recipe, from: job.from, madeAt: new Date().toISOString() };
  fs.appendFileSync(path.join(store.projectDir(run.projectId), 'recipes.jsonl'), `${JSON.stringify({ file, kind, sceneId, ...made })}\n`);
  return made;
}
function recipeOf(project, kind, sceneId, file) {
  return ['picture', 'clip'].includes(kind) ? mediaOf(project, sceneId)[`${kind}s`].find((v) => v.file === file)?.made : null;
}
const uploadFrom = (project, file) => {
  const full = path.join(mediaDir(project.id), file);
  if (!fs.existsSync(full)) throw new Error('A picture that this one was made from has been deleted, so it cannot be made exactly again.');
  return uploadImage(full);
};

const inTwoSteps = (project, scene) => project.options.kind === 'nostalgia' && carriesCan(scene.visual);
async function makePicture(run, sceneId) {
  for (;;) {
    const project = store.getProject(run.projectId);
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
  if (!ownPicture(project, project.scenes[i]) && !run.instruction && !run.again && !run.match) {
    const clip = currentClip(project, before);
    if (!clip) throw new Error('This shot carries on from the one before, so that one has to move first.');
    run.step = `Carrying on from shot ${i}`;
    const key = keyOfPicture(project, project.scenes[i]);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    await lastFrame(path.join(mediaDir(project.id), clip.file), target, PICTURE);
    return savePicture(run, sceneId, target, { file, key });
  }
  if (inTake(project, project.scenes[i]) && !run.again && !(run.instruction && currentPicture(project, project.scenes[i]))) {
    let jobs = 0;
    const paint = async (says, { prompt, from }, name) => {
      let made;
      await generate(run, async () => {
        const [image, reference] = await Promise.all(from.map((f) => uploadFrom(project, f)));
        made = { ...pictureGraph({ prompt, seed: newSeed(), image, reference }), from };
        return { label: says, job: made };
      }, path.join(mediaDir(project.id), name));
      jobs += 1;
      return keepRecipe(run, sceneId, 'picture', name, made);
    };
    const parts = await takePicture({ project, scene: project.scenes[i], file, paint, references: (scene) => referencesFor(project, i, scene) });
    remember('picture', (Date.now() - started) / 1000 / jobs);
    return savePicture(run, sceneId, target, { file, key: keyOfPicture(project, project.scenes[i]), ...parts });
  }
  let key;
  let job;
  // A full-size can in the viewer's hand takes two steps: the scene without it, then the can laid over that and made real.
  const canStep = async () => {
    const project = store.getProject(run.projectId);
    const { options, scenes } = project;
    const scene = scenes[position(project, sceneId)];
    const saved = usedIn(project, scene).find((u) => u.type === 'prop' && carriesCan(`The viewer holds the ${u.name}.`));
    const from = [`held-${file}`];
    job = { ...pictureGraph({ prompt: realCanPrompt({ light: options.light, about: saved?.description, noText: NO_TEXT }), seed: newSeed(), image: await uploadFrom(project, from[0]) }), from };
    return { label: `Putting the full-size can in picture ${position(project, sceneId) + 1}`, job };
  };
  const inTwo = !run.again && !run.instruction && inTwoSteps(project, project.scenes[i]);
  const without = inTwo ? `without-${file}` : undefined;
  await generate(run, async () => {
    const project = store.getProject(run.projectId);
    const i = position(project, sceneId);
    const scene = inTwo ? { ...project.scenes[i], visual: withoutCan(project.scenes[i].visual) } : project.scenes[i];
    const { options } = project;
    key = keyOfPicture(project, project.scenes[i]);
    const current = currentPicture(project, scene);
    const make = async (label, { prompt, seed = newSeed(), from = [] }) => {
      const [image, reference] = await Promise.all(from.map((f) => uploadFrom(project, f)));
      job = { ...pictureGraph({ prompt, seed, image, reference }), from };
      return { label, job };
    };
    if (run.again) return make(`Making picture ${i + 1} exactly again`, recipeOf(project, 'picture', sceneId, run.again));
    if (run.kind === 'picture' && run.instruction && current) {
      const thing = namedIn(project, run.instruction);
      return make(`Changing picture ${i + 1}`, { prompt: editPrompt(run.instruction, thing?.name.toLowerCase()), from: [current.file, thing?.pictures[0]].filter(Boolean) });
    }
    if (run.match && run.kind === 'picture' && current) return make(`Putting the character right in picture ${i + 1}`, await matchedPicture(project, scene, current));
    if (isScenes(options)) return make(`Making picture ${i + 1} of ${project.scenes.length}`, await scenePicture(project, scene, currentPicture));
    // Later shots copy the people and style from the first picture that is ready.
    const label = `Making picture ${i + 1} of ${project.scenes.length}`;
    // What was added to this video goes first: its characters, then the picture that sets the style.
    const star = currentStar(project);
    const model = modelFor(project, i);
    const added = options.kind !== 'nostalgia' && addedTo(project, scene, model && {
      file: model.file,
      first: !!star,
      says: (n) => (star ? `Image ${n} shows the main character. Keep them exactly as recognisable as in image ${n}.` : `Use image ${n} only as the reference for the place, the clothing, the period and the colours.`),
    });
    if (added) return make(label, { prompt: picturePrompt(scene, options, added.says), from: added.files });
    const { files, sheets } = await referencesFor(project, i, scene);
    return make(label, { prompt: picturePrompt(scene, options, files.length > 0, sheets), from: files });
  }, inTwo ? path.join(mediaDir(run.projectId), without) : target);
  if (inTwo) {
    keepRecipe(run, sceneId, 'picture', without, job);
    await layCanOver(path.join(mediaDir(run.projectId), without), path.join(mediaDir(run.projectId), `held-${file}`), project.options.light);
    await generate(run, canStep, target);
  }
  const old = run.again && recipeOf(project, 'picture', sceneId, run.again);
  if (old?.over) {
    const bare = path.join(mediaDir(run.projectId), `without-${file}`);
    fs.renameSync(target, bare);
    await layOver(bare, target, { ...old.over, file: path.join(mediaDir(run.projectId), old.over.file) });
  }
  remember('picture', (Date.now() - started) / (inTwo ? 2000 : 1000));
  // A changed or repeated picture still belongs to the same place.
  const last = (run.again ? mediaOf(project, sceneId).pictures.find((v) => v.file === run.again) : run.instruction && currentPicture(project, project.scenes[i])) || null;
  const kept = last?.place && { place: last.place, ...(last.fist && !run.instruction && { fist: last.fist }) };
  const made = keepRecipe(run, sceneId, 'picture', file, job);
  savePicture(run, sceneId, target, { file, key, without, ...kept, made: old?.over ? { ...made, over: old.over } : made });
}

function savePicture(run, sceneId, target, version) {
  change(run, (p) => {
    if (p.scenes.some((s) => s.id === sceneId)) addVersion(p, sceneId, 'picture', version);
    else fs.rmSync(target, { force: true });
  });
}

async function makeClip(run, sceneId) {
  const file = `clip-${shortId(sceneId)}-${Date.now()}.mp4`;
  const target = path.join(mediaDir(run.projectId), file);
  const started = Date.now();
  let key;
  let picture;
  let size;
  let job;
  let reacts;
  run.workingOn = { sceneId, what: 'clip' };
  // The video model can't be interrupted, so stopping means stopping the engine that runs it.
  run.kill = () => { if (ownsComfy()) stopComfy(); };
  await generate(run, async () => {
    const project = store.getProject(run.projectId);
    const i = position(project, sceneId);
    const scene = project.scenes[i];
    const { options } = project;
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
    const [image, last] = await Promise.all(from.map((f) => uploadFrom(project, f)));
    const next = from[1] && project.scenes[i + 1];
    job = { ...clipGraph({ prompt: old ? old.prompt : clipPrompt(scene, options, next), seed: old ? old.seed : newSeed(), image, last, ...size }), from };
    return { label: `Making clip ${i + 1} of ${project.scenes.length}${old ? ' exactly again' : ''}`, job };
  }, target);
  run.kill = null;
  remember(`clip-${size.quality}`, (Date.now() - started) / 1000 / size.seconds);
  const made = keepRecipe(run, sceneId, 'clip', file, job);
  change(run, (p) => {
    // From now on the reaction has its moment. New words move the voice, not the clip.
    const scene = p.scenes.find((s) => s.id === sceneId);
    if (scene?.direct && scene.direct.at === null) scene.direct.at = reacts;
    if (scene) addVersion(p, sceneId, 'clip', { file, key, picture: picture.file, made });
    else fs.rmSync(target, { force: true });
  });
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
  change(run, (p) => {
    if (p.scenes.some((s) => s.id === sceneId)) addVersion(p, sceneId, 'clip', { file, key: stageKey(scene, options, project.cast, seconds) });
    else fs.rmSync(target, { force: true });
  });
}

// ---------- The film look: the narrator first, then every line is filmed, then the sound ----------
async function makeEpisode(run) {
  // Its pictures are drawn by the page the moment somebody looks at them.
  if (!['preview', 'video', 'clip', 'join'].includes(run.kind)) return;
  const small = run.kind !== 'video';
  const only = run.kind === 'clip' ? run.sceneId : null;
  // Look again after every line, so text changed in the page along the way is picked up.
  while (run.kind !== 'join') {
    check(run)();
    let project = change(run, () => {});
    if (!run.mute && needsVoice(project)) {
      await narrate(run, project);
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
  addFilm(run, { file, target, seconds, warnings, plain: false, key: warnings.length ? null : key, now, preview: small, size: pictureOf(project, small) });
}

// A voice that fails is left out, with a warning, just like in the other looks.
async function narrate(run, project) {
  run.step = 'Recording the narrator';
  try {
    await recordVoice(project, { onChild: (child) => { run.kill = () => child.kill('SIGKILL'); }, onStep: (step) => { run.step = step === 'voice' ? 'Recording the narrator' : 'Listening for the time of every word'; } });
  } catch (err) {
    check(run)();
    console.error(err);
    run.mute = true;
  } finally {
    run.kill = null;
  }
  check(run)();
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
  change(run, (p) => {
    if (p.scenes.some((s) => s.id === scene.id)) addClip(p, scene.id, { file, ...version });
    else fs.rmSync(target, { force: true });
  });
}

async function join(run) {
  check(run)();
  run.workingOn = null;
  run.secondsLeft = null;
  run.step = 'Joining the video';
  const project = store.getProject(run.projectId);
  const { options } = project;
  const at = (v) => (v ? path.join(mediaDir(project.id), v.file) : null);
  const clips = project.scenes.map((scene) => (isStill(project, scene) ? currentPicture : currentClip)(project, scene));
  const key = filmKey(project);
  if (clips.some((c) => !c)) throw new Error('Some shots are not finished yet.');
  const now = new Date().toISOString();
  const file = `video-${now.replace(/[:.]/g, '-')}.mp4`;
  const target = path.join(store.projectDir(project.id), 'exports', file);
  const narrated = isNarrated(options);
  const scened = isScenes(options);
  const looks = await finishOf(project, project.scenes.map((s) => currentPicture(project, s)));
  const { warnings, seconds, plain, starts } = await joinFilm({
    ...((narrated || scened) && { narrator: { voices: project.scenes.map((s) => currentSpeech(project, s)).map((v) => v && { file: at(v), seconds: v.seconds }), place: scened ? placeByReaction(project.scenes) : placeLines, captions: scened } }),
    shots: project.scenes.map((scene, i) => ({ clip: at(clips[i]), still: isStill(project, scene), ...(options.kind === 'nostalgia' && i > 0 && !isStill(project, scene) && shotBefore(project, scene) && { after: at(clips[i - 1]) }), seconds: scene.durationSec, finish: looks[i], voice: narrated || scened ? null : at(currentSpeech(project, scene)), parts: currentSpeech(project, scene)?.parts, narration: narrated || scened ? spokenOnly(scene.narration) : scene.narration, ...(isStage(options) && { least: stageSeconds(project, scene), sounds: soundsOf(scene.stage, stageSeconds(project, scene)) }) })),
    story: isQuick(options),
    effects: options.effects,
    captions: options.captions,
    music: at(project.music),
    tune: options.tune,
    musicLevel: options.musicLevel,
    workDir: path.join(store.projectDir(project.id), 'join'),
    target,
    plain: withoutMusic(target),
    onStep: (i) => {
      check(run)();
      run.step = i < clips.length ? `Joining shot ${i + 1} of ${clips.length}` : 'Finishing the sound';
    },
  });
  if (project.scenes.some((s) => needsSpeech(project, s))) warnings.push('The voice did not work, so some shots have no spoken words.');
  if (run.unspoken) warnings.push(`The narrator is not in this video, because ${run.unspoken}. When that is solved, make the video again. Your pictures and clips stay as they are.`);
  const speakers = narrated && !run.unspoken ? project.scenes.map((s) => currentSpeech(project, s)?.by) : [];
  const because = run.instead ? `, because ${run.instead.why}` : '';
  if (speakers.includes('spare')) warnings.push(`A free voice on this Mac says the narrator's lines${because}. It sounds flatter than the emotional narrator.`);
  else if (speakers.includes('here') && run.instead?.chosen === false) warnings.push(`The emotional voice on this Mac says the narrator's lines${because}.`);
  addFilm(run, { file, target, seconds, warnings, plain, key: run.unspoken || run.instead?.chosen === false ? null : key, now, starts: project.scenes.map((s, i) => ({ id: s.id, at: starts[i] })) });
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
  addFilm(run, { file, target, seconds, warnings, plain, key: ownKey({ ...project, lines }), now });
}

const withoutMusic = (file) => file.replace(/\.mp4$/, '-no-music.mp4');
function addFilm(run, { starts, file, target, seconds, warnings, plain, key, now, preview = false, size = FILM }) {
  change(run, (p) => {
    // A preview is only there to be judged, so the newest one is enough.
    const old = preview ? (p.exports || []).filter((x) => x.preview) : [];
    for (const x of old) fs.rmSync(path.join(path.dirname(target), x.file), { force: true });
    p.exports = [
      { file, url: `/files/${p.id}/exports/${file}`, plainUrl: plain ? `/files/${p.id}/exports/${withoutMusic(file)}` : null, bytes: fs.statSync(target).size, width: size.width, height: size.height, durationSec: seconds, warnings, costUsd: p.script?.costUsd || 0, film: true, preview, key, ...(starts && { starts }), createdAt: now },
      ...(p.exports || []).filter((x) => !old.includes(x)),
    ].slice(0, 10);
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

function estimate(run, project, pictures, clips) {
  run.total = run.done + pictures.length + clips.length;
  const left = (pictures.length ? pictures.filter((s) => ownPicture(project, s)).reduce((n, s) => n + (inTake(project, s) ? (shotBefore(project, s) ? 1 : 4) : inTwoSteps(project, s) ? 2 : 1), 0) * run.tries * usual('picture') : 0)
    + (clips.length ? clips.reduce((n, s) => n + s.durationSec, 0) * usual(isStage(project.options) ? 'drawing' : `clip-${project.options.quality}`) : 0);
  run.secondsLeft = Number.isFinite(left) ? left : null;
  run.estimatedAt = Date.now();
}
