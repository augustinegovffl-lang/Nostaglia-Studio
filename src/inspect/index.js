// The inspector. It looks at a finished video in four steps, and never at how it was meant to be until the end:
//   1. every scene that nobody has looked at yet is measured and shown to Gemma, see src/sight/index.js and src/eyes.js
//   2. the finished file is measured, see gather.js
//   3. Gemma hears the story once, from the words that are really heard, see judge.js
//   4. all of it is laid next to the plan: what was found, how sure that is, and the 100 points, see findings.js and score.js
// Everything that the report is made from is kept with it. So it is worked out again when somebody says what they think of the video, and
// nothing has to be measured twice.
import path from 'node:path';
import { anyway } from '../anyway.js';
import { add, all, edit, isThere, newId, now, one, setting } from '../autopilot/db.js';
import { howFar, opinionOf, saidAbout } from '../autopilot/feedback.js';
import { isForEyes, leftToSee } from '../eyes.js';
import { writerModelDir } from '../local.js';
import { takeTurn } from '../runs.js';
import { hasTool } from '../sight/tools.js';
import * as store from '../storage.js';
import { checkScript, talksIn, VERSION as SCRIPT_RULES } from '../story/index.js';
import { asItWas } from '../versions.js';
import { withWriter } from '../writer.js';
import { CHECKS, countedFor } from './catalogue.js';
import { checkDirection, directionOf, inOneGo, openFindings } from './direction.js';
import { wouldWatch } from './exam.js';
import { findingsIn, opening } from './findings.js';
import { canInspect, fileOf, lookAtFile, nextToGiven, plannedFor } from './gather.js';
import { heardLines, judgeStory } from './judge.js';
import { PARTS, rulesFor } from './rules.js';
import { checkScene, scenesNow } from './scene.js';
import { asYou, BANDS, inWords, scoreOf, USUAL_LIMITS } from './score.js';
import { asApproved } from './shown.js';
import { newSounds, soundsIn } from './sounding.js';

export { canInspect };
// Goes up whenever a rule or a number changes, here or in src/story, so that old points are never laid next to new ones as if they were the same.
const OWN_RULES = 8;
export const RULES = OWN_RULES * 1e8 + Number(SCRIPT_RULES.replace(/\D/g, ''));
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

// The finished video that is looked at: the one with this name, or the newest that is no quick preview.
export function filmIn(project, name = null) {
  const film = (project?.exports ?? []).find((x) => x.film && !x.preview && (!name || x.file === name));
  if (!film || !fileOf(project, film)) throw fail('There is no finished video to look at yet.', 409);
  return film;
}
export const limitsOf = () => ({ ...USUAL_LIMITS, ...setting('limits', {}) });
export const weightsOf = (mode) => setting('weights', {})[mode] ?? null;

// hands: what the engine gives to a step, see engine.js: { run(projectId, job), think(title, work, more), say(text), check(), note(text) }.
// Gives the id of the inspection. like: the inspection of the same video before some scenes were made again. When the same words are said, its
// story is not judged a second time, so that only what was changed can make a difference.
export async function inspectVideo(projectId, hands, { file = null, job = null, experiment = null, like = null } = {}) {
  const began = Date.now();
  const took = {};
  const time = async (name, work) => { const from = Date.now(); const made = await work(); took[name] = Math.round((Date.now() - from) / 100) / 10; return made; };
  const think = (title, work, more) => hands.think(title, work, { ...more, about: projectId });
  const newest = () => { const project = store.getProject(projectId); if (!project) throw fail('This video is not there any more.', 404); return project; };
  const { file: name } = filmIn(newest(), file);

  if (leftToSee(newest()).size) await time('eyes', () => hands.run(projectId, { kind: 'look' }));
  // All of this takes minutes. What somebody changes meanwhile isn't in this film, so nothing in here goes by it.
  const look = () => asItWas(newest(), name);
  const film = filmIn(look(), name);
  const planned = plannedFor(look(), film);
  const measured = await time('measured', () => think(`Checking "${planned.title}"`, (run) => lookAtFile(fileOf(look(), film), {
    cuts: planned.cuts, spoken: film.spoken, say: (step) => { run.step = step; }, onChild: (child) => { run.kill = () => child.kill('SIGKILL'); if (run.stopping) run.kill(); },
  }), { alone: false }));
  // Nothing else is known when this can't be told, so it never holds up the report.
  const alike = await time('alike', () => think(`Comparing "${planned.title}" with your pictures`, (run) => nextToGiven(look(), film, planned, { onChild: (child) => { run.kill = () => child.kill('SIGKILL'); if (run.stopping) run.kill(); } }), { alone: false }))
    .catch((err) => { hands.check(); console.error(`Next to the given pictures: ${err.message}`); return null; });
  const shown = await time('shown', () => think(`Comparing "${planned.title}" with its scenes`, (run) => asApproved(look(), fileOf(look(), film), film, planned, { onChild: (child) => { run.kill = () => child.kill('SIGKILL'); if (run.stopping) run.kill(); } }), { alone: false }))
    .catch((err) => { hands.check(); console.error(`Next to its scenes: ${err.message}`); return null; });
  const sounds = await time('sounds', () => think(`Listening for every sound of "${planned.title}"`, (run, letBy) => soundsIn(look(), fileOf(look(), film), planned, { spoken: film.spoken, laid: laidIn(look(), film), check: letBy }), { alone: false }))
    .catch((err) => { hands.check(); console.error(`Every sound in the film: ${err.message}`); return null; });
  const e = { ...measured, ...planned, file: name, whole: !look().later?.length, oneGo: hasNoCut(look()), ...(alike && { alike }), ...(shown && { shown }), ...(sounds && { sounds }) };
  e.opening = opening(e);

  const project = look();
  const talked = (e.words ?? []).length >= 4;
  const wanted = { story: project.story ?? null, test: !!project.later?.length, feeling: project.story?.feeling ?? null, talks: talksIn(e.mode) };
  const before = like && inspectionOf(like)?.report;
  const lines = ({ scenes }) => scenes.map((s) => s.line).join('\n');
  // In a film that somebody directs the words are their own, and the pictures tell the story. What Gemma thinks of a line that it can only read says nothing about that.
  const theirs = directionOf(project) && { why: lines(e).trim() ? 'The words in it are yours, and the pictures tell the story. So it is for you to judge.' : 'The pictures tell the story, so it is for you to judge.' };
  const story = theirs || ((before?.story?.listener || (wanted.talks && before?.story?.curious)) && lines(before.evidence) === lines(e) ? before.story : !talked ? { why: e.words ? 'Nobody says enough in it to follow a story.' : 'Without the part that listens, nobody knows what is said in it.' }
    : !writerModelDir() ? { why: 'Gemma is not on this Mac, so nobody judged the story.' }
      : await time('story', () => think(`Gemma listens to "${planned.title}"`, (run, letBy) => withWriter((stop) => { run.kill = stop; }, (free) => judgeStory(e, free.ask, { ...wanted, check: letBy, watch: (lines) => wouldWatch(free.ask, lines, { check: letBy, say: (step) => { run.step = step; } }) })))));
  hands.check();
  const id = newId();
  add('inspections', { id, at: now(), job, project: projectId, experiment, file: name, mode: e.mode, title: planned.title, by_rules: RULES, seconds: (Date.now() - began) / 1000, report: { evidence: e, story, took }, band: 'open', critical: 0 });
  return workOut(id).id;
}

// A film without any cut, see inOneGo(). When that can't be told, its cuts count as in every other one.
const hasNoCut = (project) => anyway('Whether a film has no cuts', () => inOneGo(project), false);
// What the rules for scripts say about the words that can really be heard in the video, or null when hardly anybody speaks.
export const scriptIn = (e) => ((e.words ?? []).length >= 4 ? checkScript({ mode: e.mode, lines: heardLines(e), seconds: e.seen.seconds }) : null);

export const inspectionOf = (id) => one('SELECT * FROM inspections WHERE id = ?', id);
// Which sounds were put into a finished film: [[name, second], ...], or null when nobody knows it. A film that was joined before the app has kept that list was looked at
// right afterwards by the same version, and that one has looked for every sound that it had laid. So its first report says it.
function laidIn(project, film) {
  if (film.laid) return film.laid;
  const heard = isThere() && one('SELECT * FROM inspections WHERE project = ? AND file = ? ORDER BY at LIMIT 1', project.id, film.file)?.report.evidence?.sounds;
  return heard && heard.known === undefined ? [...heard.all.map((x) => [x.name, x.at]), ...heard.moving.map((m) => [m.name, m.planned[0]])] : null;
}
// How many sounds the app has for it by now that aren't in it, see newSounds() in sounding.js.
export const soundsSince = (project, film) => newSounds(project, film, () => laidIn(project, film));
export const newestFor = (project, file) => one('SELECT * FROM inspections WHERE project = ? AND file = ? ORDER BY at DESC', project, file);
// Works out what was found and the points from what was gathered, with what somebody said about the video and its scenes until now.
export function workOut(id) {
  const row = inspectionOf(id);
  const { evidence, story, took } = row.report;
  const project = store.getProject(row.project);
  const film = (project?.exports ?? []).find((x) => x.file === row.file);
  const was = film ? asItWas(project, film.file) : project;
  if (film) {
    const now = new Map(plannedFor(project, film).scenes.map((s) => [s.id, s]));
    // A scene that was made again since then is another one, so what is said about it now is not about this video.
    for (const s of evidence.scenes) { const is = now.get(s.id); if (is && is.file === s.file) { s.review = is.review; s.has ??= is.has; } }
  }
  const e = { ...evidence, oneGo: evidence.oneGo ?? (!!was && hasNoCut(was)), opinion: opinionOf(row.project, row.file), script: scriptIn(evidence) };
  const findings = findingsIn(e, { story });
  const score = scoreOf(e, findings, { story, weights: weightsOf(row.mode), limits: limitsOf() });
  // What somebody has decided about this film, rule by rule, see direction.js.
  const direction = was && checkDirection(was, { evidence: e, findings });
  edit('inspections', id, { report: { evidence, story, took, findings, score, ...(direction && { direction }) }, earned: score.points, possible: score.of, percent: score.of < limitsOf().enough ? null : score.percent, band: score.band, critical: score.stops.length });
  return inspectionOf(id);
}
// What is open or not right in a video as it is now: its direction rule by rule, and what the report of its newest film found, see openFindings(). scenes: how
// far every one of them is, see scenesNow(). looking: the scene that is being looked at right now, or null.
export function directionNow(project) {
  const film = (project.exports ?? []).find((x) => x.film && !x.preview);
  const row = film && isThere() ? newestFor(project.id, film.file) : null;
  return { direction: checkDirection(project, row?.report ?? null), open: openFindings(project, row?.report ?? null), film: film?.file ?? null, checked: row?.at ?? null, scenes: scenesNow(project), looking: looking.get(project.id) ?? null };
}
const looking = new Map();
// Looks at one scene, for a page that asks again after a while. Nobody waits for it here, because something else may be made first.
export function lookAtScene(projectId, sceneId) {
  if (looking.has(projectId)) return;
  looking.set(projectId, sceneId);
  const work = (run) => checkScene(store.getProject(projectId), sceneId, { onChild: (child) => { run.kill = () => child.kill('SIGKILL'); if (run.stopping) run.kill(); } });
  takeTurn({ title: 'Comparing a scene with your pictures', alone: false }, work).catch((err) => { if (!err.stopped) console.error(err); }).finally(() => looking.delete(projectId));
}
// After somebody said something about a video or a scene of it.
export function workOutAgain(projectId) {
  for (const { id } of all('SELECT id FROM inspections WHERE project = ? AND by_rules = ?', projectId, RULES)) workOut(id);
}

// ---------- For the page ----------
const GROUPS = { ruler: 'Measured in the finished video', eyes: 'Judged by Gemma', plan: 'Compared in the plan', person: 'Only you can tell' };
const KEEP = ({ id, name, state, sure, items, how, stops, part }) => ({ id, name, state, sure, items: items.slice(0, 12), how: how ?? null, stops, part });
export function describeInspection(row, { whole = true } = {}) {
  if (!row) return null;
  const { evidence, findings, score, story, took } = row.report;
  const usual = howFar(row.mode);
  const brief = {
    id: row.id, at: row.at, project: store.getProject(row.project) ? row.project : null, file: row.file, url: urlOf(row), title: row.title, mode: row.mode, points: score.points, of: score.of, percent: row.percent, sure: score.sure,
    band: { id: score.band, ...BANDS[score.band] }, stops: score.stops, parts: score.parts.map(({ id, name, most, points, of }) => ({ id, name, most, points, of })),
    // Somebody's own numbers were usually lower or higher than those of the app. That only counts when there are a few of them.
    asYou: usual.enough ? asYou(row.percent, usual) : null, ratings: usual.ratings, said: saidAbout(row.project, row.file), old: row.by_rules !== RULES,
  };
  if (!whole) return brief;
  return {
    ...brief, seconds: Math.round(row.seconds), took, long: evidence.seen.seconds, criteria: score.parts.map((p) => ({ id: p.id, name: p.name, most: p.most, points: p.points, of: p.of, sure: p.sure, all: p.criteria })), open: score.open,
    groups: Object.entries(GROUPS).map(([by, name]) => ({
      by, name, all: Object.values(findings).filter((f) => f.by === by).map((f) => { const c = (f.counted || f.by === 'eyes') && countedFor(f.id, { by: f.counted ?? null, like: f.like }); return { ...KEEP(f), ...(f.like && !c && { like: true }), tool: f.tool && !hasTool(f.tool) ? f.tool : null, counted: c ? { found: c.found, bad: c.bad, wrong: c.wrong, good: c.good } : null }; }),
    })),
    direction: row.report.direction ?? null, heard: story?.heard ?? null, needs: rulesFor(row.mode).needs, eyes: evidence.scenes.length ? evidence.scenes.filter((s) => s.eyes).length : null, scenes: evidence.scenes.length,
  };
}
function urlOf(row) {
  const project = store.getProject(row.project);
  const film = (project?.exports ?? []).find((x) => x.file === row.file);
  return film ? film.url ?? `/files/${row.project}/exports/${path.basename(row.file)}` : null;
}
export { CHECKS, inWords, PARTS, isForEyes };
