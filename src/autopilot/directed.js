// The film that somebody has a direction for (project.direction, see src/inspect/direction.js) is made one scene after the other, and not all at once:
//
//   film       the scene is made the way it stands there, unless that has happened already
//   look       it is laid next to their own pictures and next to the scene before it, see src/inspect/scene.js
//   scene-ok   they see it, with what was measured. In every mode, because nobody else can say whether it is right
//   keep       their yes is written down as in the review, so it counts everywhere and only for exactly this clip
//
// After a no nothing is guessed. The scene waits until they have changed it. Only when every scene has a yes, the whole film is joined and checked.
//
// As long as the setting "only" says 'film', this is all that the Autopilot begins by itself, see whatNext in index.js.
import fs from 'node:fs';
import path from 'node:path';
import { whatIsNext } from '../../public/composite/stories.js';
import { stepsOf } from '../composite/steps.js';
import { directionOf, DIRECTIONS, hasItsEnd } from '../inspect/direction.js';
import { checkScene, scenesNow } from '../inspect/scene.js';
import { currentClip } from '../media.js';
import { say, stateOf } from '../review.js';
import * as store from '../storage.js';
import { all, isThere, one } from './db.js';
import { addJob, answer, goOn, heldBy, minute, register } from './engine.js';
import { MAKING, projectOf } from './making.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const sceneOf = (me) => projectOf(me).scenes.find((s) => s.id === me.job.wants.scene) ?? (() => { throw me.final('This scene is not there any more.'); })();
const numberOf = (project, id) => project.scenes.findIndex((s) => s.id === id) + 1;

// ---------- Which film ----------
// Every open page asks for it every two seconds, so a video is only read again after it was changed.
const known = new Map(); // id: { at, is }
export function directedFilms() {
  const root = path.join(store.dataDir(), 'projects');
  if (!fs.existsSync(root)) return [];
  const films = [];
  for (const id of fs.readdirSync(root)) {
    let at;
    try { at = fs.statSync(path.join(root, id, 'project.json')).mtimeMs; } catch { known.delete(id); continue; }
    let row = known.get(id);
    if (row?.at !== at) {
      const project = store.getProject(id);
      known.set(id, row = { at, is: !!project && !project.from && !!directionOf(project) });
    }
    if (row.is) films.push({ id, at });
  }
  return films.sort((a, b) => b.at - a.at).map(({ id }) => id);
}
// The one that is worked on: whichever was changed last.
export const theFilm = () => store.getProject(directedFilms()[0] ?? '');

const LIVE = "('working', 'waiting', 'asking', 'paused', 'failed')";
const jobsOf = (id) => (isThere() ? all(`SELECT * FROM jobs WHERE project = ? AND kind IN ('scene', 'joined') AND state IN ${LIVE} ORDER BY made DESC`, id) : []);
// Why no scene may be made yet, in one sentence, or null: the opening picture comes first, and then the way in which it moves, see src/composite/steps.js.
// When the video AI has taken the scenes over, somebody has decided that already.
export function whyNotYet(project) {
  const steps = stepsOf(project);
  if (!steps || steps.ready) return null;
  return steps.opening ? 'First it needs your choice in the movement test.' : 'First it needs your yes to the opening picture.';
}

// How far the film is, for the page: { project, title, name, why, scenes, next, comes, whole, ends }. next: { scene, n, does } or null when it waits for a
// person. does: 'make' a scene, 'look' at one that is there already, or 'join' all of them. comes: { name, n } of the scene that has to be put together next,
// when every scene so far has its yes, see public/composite/stories.js. whole: whether it is being joined, or is joined already. joins: { state, why } of its job as
// long as that isn't over. ends: whether its last scene is there. sent: what somebody wrote about a scene that they sent back. In a job and in joins, why: what this Mac has
// too little of right now, so that it doesn't go on.
export function describeFilm(project = theFilm()) {
  if (!project) return null;
  const jobs = jobsOf(project.id);
  const scenes = scenesNow(project).map((s) => {
    const job = jobs.find((j) => j.wants.scene === s.scene) ?? null;
    const sent = s.state === 'kept' ? null : (job?.wants.wishes ?? []).findLast((w) => w.step === 'film' && w.by === 'person') ?? null;
    return { ...s, url: s.file && `/files/${project.id}/media/${s.file}`, job: job && { id: job.id, state: job.state, why: whyItWaits(job) }, sent: sent && sent.text };
  });
  const [why, ends] = [whyNotYet(project), hasItsEnd(project)];
  const comes = !why && !ends && scenes.length && scenes.every((s) => s.state === 'kept') ? whatIsNext(project) : null;
  const joining = isJoined(project) ? null : jobs.find((j) => j.kind === 'joined');
  return { project: project.id, title: project.title, name: DIRECTIONS[project.direction.id].name, why, scenes, next: nextOf(project, scenes, jobs), comes: comes && { name: comes.name, n: comes.n }, whole: isJoined(project) || jobs.some((j) => j.kind === 'joined'), joins: joining ? { state: joining.state, why: whyItWaits(joining) } : null, ends };
}
// Why a scene that is in line doesn't go on, in one sentence, or null when it only waits for its turn.
const whyItWaits = (job) => (job.state === 'waiting' ? heldBy(job.id)?.text ?? (job.later ? job.note : null) : null);
// What is said when every scene so far has its yes, and the film isn't over yet.
export const soFar = (comes) => `Every scene so far has your yes. ${comes ? `The next one is "${comes.name}". It` : 'The next one'} has to be put together first.`;
function nextOf(project, scenes, jobs) {
  if (whyNotYet(project) || !scenes.length || jobs.some((j) => j.kind === 'joined')) return null;
  const at = scenes.find((s) => s.state !== 'kept');
  if (!at) return isJoined(project) || !hasItsEnd(project) ? null : { scene: null, n: null, does: 'join' };
  // A scene that is at work or waits for an answer comes first. One that somebody sent back waits until it was changed.
  if (at.job && at.job.state !== 'paused' && at.job.state !== 'failed') return null;
  if (at.sent !== null && at.state === 'look') return null;
  return { scene: at.scene, n: at.n, does: at.state === 'look' ? 'look' : 'make' };
}
const isJoined = (project) => { const film = (project.exports ?? []).find((x) => x.film && !x.preview); return !!film && project.scenes.every((s) => currentClip(project, s)) && film.scenes === clipsOf(project); };
const clipsOf = (project) => project.scenes.map((s) => currentClip(project, s)?.file ?? '').join(' ');

// ---------- One scene ----------
const film = {
  id: 'film', name: 'Make the scene', says: 'Making the scene',
  async does(me) {
    const said = me.sentBack();
    if (said) me.heard();
    const [project, scene] = [projectOf(me), sceneOf(me)];
    // The same scene once more would look the same, so after a no it has to be another one first.
    if (said && currentClip(project, scene)) me.pause(`You wanted something else in scene ${numberOf(project, scene.id)}${said.text ? `: "${said.text}"` : ''}. Change it in the scene, and then press "Go on".`);
    if (!currentClip(project, scene)) await me.run(project.id, { kind: 'clip', sceneId: scene.id });
    const made = currentClip(projectOf(me), sceneOf(me));
    if (!made) throw new Error('No clip came out of it that fits the scene.');
    return { file: made.file };
  },
};
const look = {
  id: 'look', name: 'Lay it next to your pictures', says: 'Comparing it with your own pictures',
  async does(me) {
    const { id } = projectOf(me);
    const clip = currentClip(projectOf(me), sceneOf(me));
    if (!clip) return me.back('film', 'The scene was changed meanwhile');
    if (!clip.beside) await me.think(`Comparing scene ${numberOf(projectOf(me), me.job.wants.scene)} with your pictures`, (run) => checkScene(store.getProject(id), me.job.wants.scene, { onChild: (child) => { run.kill = () => child.kill('SIGKILL'); if (run.stopping) run.kill(); } }), { alone: false });
    return { file: currentClip(projectOf(me), sceneOf(me))?.file ?? null };
  },
};
const sceneOk = {
  id: 'scene-ok', name: 'Your OK for the scene', back: 'film', always: true,
  asks(me) {
    const project = projectOf(me);
    const { n, rows } = scenesNow(project).find((s) => s.scene === me.job.wants.scene);
    const found = rows.filter((r) => r.state === 'found').length;
    return `Scene ${n} is made. ${found ? `The app has found ${found === 1 ? 'one thing' : `${found} things`} to look at.` : 'The app has found nothing wrong with it.'} Only you can say whether it is right.`;
  },
};
const keep = {
  id: 'keep', name: 'Keep it', says: 'Writing your yes down',
  does(me) {
    const [project, scene] = [projectOf(me), sceneOf(me)];
    if (me.gave('scene-ok')?.by !== 'person') throw me.final('Only you can say yes to a scene.');
    // The yes is for the clip that they saw.
    if (stateOf(project, scene).files.clip !== me.gave('look').file) return me.back('film', 'The scene was changed after you looked at it');
    if (stateOf(project, scene).state !== 'kept') { say(project, scene, { state: 'kept' }); store.saveProject(project); }
    me.set({ result: { scene: scene.id, n: numberOf(project, scene.id) } });
    // Whoever wants the next one right away has pressed that button.
    const next = me.gave('scene-ok').pick === 'next' && nextJobOf(store.getProject(project.id));
    if (next) addJob(next);
    return { kept: true };
  },
};
register('scene', { name: 'A scene of your film', light: true, steps: [film, look, sceneOk, keep] });

// ---------- All of them ----------
// The same as for every other video that is finished, only that nothing is thought up, written or painted. What was joined is written down, so the page
// knows when a scene has changed since then.
const whole = {
  id: 'whole', name: 'Look at the scenes', says: 'Looking whether every scene has your yes',
  does(me) {
    const project = projectOf(me);
    const open = scenesNow(project).filter((s) => s.state !== 'kept').map((s) => s.n);
    if (open.length) throw me.final(`Scene ${open[0]} has no yes from you yet. The film is joined when every scene has one.`);
    return { scenes: project.scenes.length };
  },
};
const joined = {
  id: 'joined', name: 'Remember it', says: 'Writing down what the film is made of',
  does(me) {
    const project = projectOf(me);
    const made = project.exports.find((x) => x.film && !x.preview);
    made.scenes = clipsOf(project);
    store.saveProject(project);
    return { file: made.file };
  },
};
const of = (id) => MAKING.find((s) => s.id === id);
// Looking at the whole film and repairing it may take an AI model, everything before that only puts files together.
register('joined', { name: 'Your whole film', light: ['whole', 'film', 'joined'], steps: [whole, { ...of('film'), name: 'Join the scenes', says: 'Joining the scenes' }, joined, ...['inspect', 'repair', 'compare', 'finish'].map(of)] });

// ---------- What a person orders, and what is begun by itself ----------
const jobFor = (project, { scene, n, does }) => (does === 'join' ? { kind: 'joined', title: project.title, project: project.id, wants: { idea: project.idea || project.title } }
  : { kind: 'scene', title: `Scene ${n} of ${project.title}`, project: project.id, wants: { scene } });
// The next step of the film as a job for the Autopilot: { kind, title, project, wants }, or null when it waits for a person. Something that rests already is
// only taken up again by them.
export function nextJobOf(project) {
  const { next, scenes } = describeFilm(project);
  return next && !scenes.find((s) => s.scene === next.scene)?.job ? jobFor(project, next) : null;
}
// Whoever is still changing a scene doesn't want to have it made with every change. So nothing begins by itself before the scenes have stayed the same for a
// while.
export const QUIET = 5; // minutes
let same = { key: '', since: 0 };
export function isSettled(project) {
  const key = JSON.stringify(project.scenes.map((s) => [s.id, s.composite, s.narration]));
  if (key !== same.key) same = { key, since: Date.now() };
  return Date.now() - same.since >= QUIET * minute();
}
// Somebody presses the button of the next scene, or the one of a certain scene. A job that waits for it already goes on.
export function makeNext({ scene = null } = {}) {
  const project = theFilm();
  if (!project) throw fail('There is no film with a direction yet.', 409);
  const why = whyNotYet(project);
  if (why) throw fail(why, 409);
  if (scene && !numberOf(project, scene)) throw fail('This scene is not there any more.', 404);
  const next = scene ? { scene, n: numberOf(project, scene), does: 'make' } : describeFilm(project).next;
  if (!next) throw fail(project.scenes.some((s) => stateOf(project, s).state !== 'kept') ? 'A scene waits for you already.' : hasItsEnd(project) ? 'Every scene has your yes, and the film is joined.' : soFar(describeFilm(project).comes), 409);
  const wants = jobFor(project, next);
  const there = jobsOf(project.id).find((j) => j.kind === wants.kind && j.wants.scene === wants.wants.scene);
  if (!there) return addJob(wants);
  if (there.state !== 'asking') goOn(there.id);
  return there.id;
}
// Somebody has said yes to a scene somewhere else, in its review or on the page of the film. Then nobody has to be asked for it again.
export function answeredElsewhere() {
  if (!isThere()) return;
  for (const { id, project, wants } of all("SELECT id, project, wants FROM jobs WHERE kind = 'scene' AND state = 'asking'")) {
    const video = store.getProject(project ?? '');
    const scene = video?.scenes.find((s) => s.id === wants.scene);
    const seen = one("SELECT gave FROM steps WHERE job = ? AND name = 'look'", id)?.gave?.file;
    if (scene && seen && stateOf(video, scene).state === 'kept' && currentClip(video, scene)?.file === seen) answer(id, { yes: true });
  }
}
