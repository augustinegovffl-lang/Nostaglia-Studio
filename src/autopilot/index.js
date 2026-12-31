// The Autopilot as a whole: every kind of work that it knows, what it does next by itself, and what its page shows. The server only talks to
// this file and to routes.js.
import fs from 'node:fs';
import path from 'node:path';
import { drawnClip, filmToSee } from '../animate/along.js';
import { anyway } from '../anyway.js';
import { originalsOf } from '../approval/pieces.js';
import { claudeStatus } from '../claude.js';
import { pageAsks } from '../draw.js';
import { canPerform, elevenStatus } from '../elevenlabs.js';
import { hintsIn } from '../eyes.js';
import { describeExam } from '../inspect/exam.js';
import { limitsOf, RULES } from '../inspect/index.js';
import { whatIsBetter } from '../../public/older.js';
import { filmRows, scenesNow } from '../inspect/scene.js';
import { BANDS } from '../inspect/score.js';
import { whyNotScene } from '../lab/film.js';
import { describeLab, nextExperiment, startExperiment } from '../lab/index.js';
import { listProfiles } from '../library.js';
import { currentPicture, mediaDir } from '../media.js';
import { alongMinutes } from '../runs.js';
import { list } from '../production/words.js';
import * as store from '../storage.js';
import { isEleven, nameOf as voiceName } from '../voices.js';
import { earlierOf } from '../earlier.js';
import { othersOf } from '../writer.js';
import { all, canRemember, isThere, note, one } from './db.js';
import * as engine from './engine.js';
import { clipBefore, answeredElsewhere, comesNext, describeFilm, filmForPage, isSettled, isWhole, nextJobOf, onlyJoins, QUIET, saidYes, soFar, theFilm } from './directed.js';
import { canAgain } from './along.js';
import { agreement, howFar } from './feedback.js';
import { CAN_MAKE, GB, macNow, madeToday, MODES, needsPage, settings, spentThisMonth, whyNotHere } from './guard.js';
import './jobs.js';
import { voiceBack } from './lines.js';
import { advice, finished, helped, history, nameOf, recurring, sameStories, won } from './learning.js';
import { nextVideo, painted, previewOf, settingsIn } from './making.js';
import { notDone } from './mend.js';
import { describePlayers, describeWays, isPut, whyNotOwn } from './own.js';
import { sentBack, TEAM } from './team.js';

// ---------- What it does next when nobody asked for anything ----------
// The film that somebody has a direction for comes first, one scene after the other. As long as they want only that, everything else rests: no other kind of
// video is thought up, and nothing is tried out.
//
// Otherwise first a video, and then it tries something out with it: one thing is changed in the part that was weakest, and both are laid next to each
// other. In Copilot mode it starts no experiments, because there a person says what is made.
export async function whatNext(now, { held = false } = {}) {
  answeredElsewhere();
  const film = theFilm();
  const next = film && nextJobOf(film);
  if (next) return isSettled(film) ? next : { lacks: `${next.wants.scene ? next.title : 'Joining the scenes'} begins by itself when nothing was changed in the film for ${QUIET} minutes.` };
  if (now.only === 'film') return { lacks: whyItRests(film) };
  if (held) return null; // everything else needs an AI model, and this Mac has no room for one right now
  const last = one("SELECT kind FROM jobs WHERE origin = 'pilot' ORDER BY made DESC, place DESC LIMIT 1")?.kind;
  if (now.lab && now.mode === 'internal' && last === 'video') {
    const next = await nextExperiment();
    if (next) {
      try { return (await startExperiment(next, { origin: 'pilot' })).job; } catch (err) { if (!err.status) throw err; note(`No experiment right now: ${err.message}`); }
    }
  }
  const makes = [];
  let lacks = null;
  for (const mode of now.makes) { const why = await whyNotHere(mode); if (why) lacks ??= why; else makes.push(mode); }
  return makes.length ? nextVideo({ ...now, makes }) : { lacks };
}
engine.whenIdle(whatNext);
const REST = 'It works only on your film, and everything else rests.';
function whyItRests(film) {
  if (!film) return `${REST} The film has no scenes yet.`;
  const { why, scenes, whole, ends, comes, next, voice } = describeFilm();
  const at = scenes.find((s) => s.state !== 'kept');
  return `${REST} ${why ?? (at ? `Scene ${at.n} waits for you.` : whole ? 'Every scene has your yes, and the film is joined.' : next?.does === 'film' ? 'Every scene has your yes. Say whether the video AI films them, or whether they are joined as they are.' : voice?.open.length ? 'Every scene has your yes. Say who says your lines.' : voice?.job ? 'Your lines have a voice, and wait for your OK.' : ends ? 'Every scene has your yes.' : soFar(comes))}`;
}

// ---------- When the app starts and closes ----------
// The app has to open, whatever is wrong with the memory of the Autopilot.
export function begin() {
  try {
    for (const { id } of store.listProjects()) anyway('Whether a film has lost its voice', () => { const project = store.getProject(id); if (voiceBack(project)) store.saveQuietly(project); });
    engine.begin();
    if (canRemember() && isThere()) notDone();
  } catch (err) {
    console.error('The Autopilot could not start:', err);
  }
}
export const end = () => { try { engine.end(); } catch (err) { console.error(err); } };

// ---------- One job, for the page ----------
const urlOf = (project, file) => (file && fs.existsSync(path.join(mediaDir(project), file)) ? `/files/${project}/media/${file}` : null);
// How long each step of a kind of work usually takes on this Mac, from the last ten times.
const usually = (kind) => {
  const took = {};
  for (const { step, seconds } of all('SELECT step, seconds FROM usage WHERE step LIKE ? ORDER BY id DESC LIMIT 200', `${kind}/%`)) (took[step.slice(kind.length + 1)] ??= []).push(seconds);
  return Object.fromEntries(Object.entries(took).map(([step, list]) => { const last = list.slice(0, 10); return [step, last.reduce((n, s) => n + s, 0) / last.length]; }));
};
// What the steps are called when somebody's own files are put together, because nothing is written or painted then.
const PUT = { story: 'Put the scenes together', 'story-ok': 'Your OK for the scenes', pictures: 'Draw the first pictures', film: 'Make the film' };
const HEAVY = ['story', 'pictures', 'film', 'make']; // without a number for these there is no honest guess
export function describeJob(job) {
  const rows = new Map(all('SELECT * FROM steps WHERE job = ?', job.id).map((s) => [s.name, s]));
  const copilot = settings().mode === 'copilot';
  const put = job.kind === 'video' && isPut(job.wants ?? {});
  const steps = engine.stepsOf(job.kind).filter(({ id, asks, always }) => {
    const gave = rows.get(id)?.gave;
    return !gave?.left && !(asks && !always && (gave ? gave.by !== 'person' : !copilot && job.step !== id));
  }).map(({ id, name, asks }) => ({ id, name: (put && PUT[id]) || name, asks, state: job.state === 'asking' && job.step === id ? 'asking' : rows.get(id)?.state ?? 'waiting', tries: rows.get(id)?.tries ?? 0 }));
  const at = steps.findIndex((s) => s.id === job.step);
  // What is left: the usual time of every step that is not done, without what the one that is running has used already.
  let left = null;
  if (['working', 'waiting', 'asking'].includes(job.state)) {
    const usual = usually(job.kind);
    const open = steps.filter((s) => !s.asks && s.state !== 'done');
    if (open.length && open.every((s) => usual[s.id] !== undefined || !HEAVY.includes(s.id))) {
      const running = rows.get(job.step);
      const gone = running?.state === 'working' ? (Date.now() - Date.parse(running.began)) / 1000 : 0;
      left = Math.max(30, Math.round(open.reduce((n, s) => n + (s.id === job.step ? Math.max(0, (usual[s.id] ?? 0) - gone) : usual[s.id] ?? 0), 0)));
    }
  }
  return {
    id: job.id, kind: job.kind, kindName: engine.nameOfKind(job.kind), title: job.title, state: job.state, origin: job.origin, note: (job.state === 'waiting' && engine.heldBy(job.id)?.text) || job.note, error: job.error, steps, at: at < 0 ? null : at + 1, stepName: steps[at]?.name ?? null, left,
    idle: job.state === 'waiting' && engine.sleeps(job), // it is one of the Autopilot's own, and the Autopilot is off
    answered: saidYes(job), // it only has to be written down, so it doesn't stand among the work that could be taken out
    made: job.made, began: job.began, ended: job.ended, worked: Math.round(job.worked), later: job.later, project: job.project && store.getProject(job.project) ? job.project : null, experiment: job.experiment, result: job.result, asks: anyway('What a question shows', () => asksOf(job)), // without that, its words are still there
  };
}
// Everything that somebody needs to answer, so that they don't have to look for it.
// What can be seen in a scene, for somebody who reads a story: what is there and what happens. All the words of the picture model are much longer.
const seenIn = ({ plan, visual }) => (plan?.start ? [plan.start, plan.action].filter(Boolean).join(' ') : visual) ?? '';
// The files that somebody gave of everybody and everything in one scene, the way they came, each one once: [{ name, url }]. Of a picture that the app has put
// together out of two of them, such as somebody in a vehicle, these are both.
function givenFor(project, id) {
  const things = project.scenes.find((s) => s.id === id)?.composite?.things ?? [];
  const profiles = listProfiles();
  const files = [...new Set(things.map((t) => t.asset))].map((asset) => project.kit?.[asset]).filter(Boolean).flatMap((asset) => originalsOf(project, asset, { profiles }));
  return [...new Map(files.map(({ name, url }) => [url, { name, url }])).values()];
}
function asksOf(job) {
  if (job.state !== 'asking') return null;
  const gave = (name) => one('SELECT gave FROM steps WHERE job = ? AND name = ?', job.id, name)?.gave ?? {};
  const project = job.project && store.getProject(job.project);
  const asks = { step: job.step, text: job.note };
  const put = isPut(job.wants ?? {}) && (job.wants.way ?? 'manual');
  if (job.step === 'idea-ok') {
    const { idea, ideas = [], why } = gave('ideas');
    const five = ideas.slice(0, 5);
    return { ...asks, idea, why, ideas: five.map(({ text }) => text), finished: five.filter((i) => i.finished).map(({ text }) => text), put };
  }
  if (!project) return asks;
  // A scene of the film: its clip, everything that was measured in it, and the pictures that somebody gave of everybody in it.
  if (job.step === 'scene-ok') {
    const film = scenesNow(project);
    const at = film.find((s) => s.scene === job.wants.scene);
    const left = film.find((s) => s.state !== 'kept' && s.scene !== at?.scene);
    const byAi = !project.scenes.find((s) => s.id === at?.scene)?.composite;
    const comes = comesNext(project, left);
    // What was joined to look at belongs to exactly this clip: the scene with its words in it, and the film up to here.
    const { file, alone, upTo } = gave('look');
    const joined = (x) => (x && file === at?.file ? urlOf(project.id, x.file) : null);
    return at ? { ...asks, ...at, ...(at.older && { better: whatIsBetter(film) }), compares: !whyNotScene(project, at.scene), before: urlOf(project.id, clipBefore(project, job)?.about), url: joined(alone) ?? urlOf(project.id, at.file), upTo: joined(upTo) && { url: joined(upTo), seconds: upTo.seconds }, given: givenFor(project, at.scene), then: left ? { n: left.n, ...(left.state === 'look' && { look: true }) } : onlyJoins(project) ? { join: true } : comes ? { n: comes.n, name: comes.name } : null, byAi } : asks;
  }
  // The two versions of a scene to choose from: the one that the app has drawn, and the film of the video AI with their own files on it.
  if (job.step === 'film-ok') {
    const i = project.scenes.findIndex((s) => s.id === job.wants.scene);
    const scene = project.scenes[i];
    const [film, drawn] = scene ? [filmToSee(project, scene), drawnClip(project, scene)] : [];
    return film && drawn ? { ...asks, n: i + 1, name: scene.title || `Scene ${i + 1}`, film: urlOf(project.id, film.file), drawn: urlOf(project.id, drawn.file), given: givenFor(project, scene.id), rows: filmRows(project, scene.id), again: canAgain(project, scene), minutes: alongMinutes(project, [scene]) } : asks;
  }
  // Every line of the film as the voice has said it, and what comes after their yes.
  if (job.step === 'lines-ok') {
    const { voice, next } = describeFilm(project, { but: job.id });
    return voice ? { ...asks, ...voice, then: next?.does === 'join' ? { join: true } : ['make', 'look'].includes(next?.does) ? { n: next.n } : null } : asks;
  }
  if (job.step === 'story-ok') return { ...asks, lines: [...project.scenes, ...(project.later ?? [])].map((s, i) => ({ n: i + 1, says: s.narration ?? '', shows: seenIn(s), later: i >= project.scenes.length })), others: othersOf(project), earlier: earlierOf(project), script: gave('story').script ?? null, paints: painted(project), put };
  if (job.step === 'pictures-ok') {
    // Of files that are only moved there is nothing painted, so a picture of every scene was drawn for this question.
    const stills = new Map((gave('pictures').stills ?? []).map((s) => [s.scene, s]));
    const pictures = project.scenes.map((s, i) => { const p = stills.get(s.id) ?? currentPicture(project, s); return { id: s.id, n: i + 1, url: urlOf(project.id, p?.file), says: s.narration ?? '', hints: hintsIn(p).map((h) => h.text) }; });
    return { ...asks, preview: previewOf(project)?.url ?? null, pictures: pictures.some((p) => p.url) ? pictures : [], put }; // the town has none
  }
  return asks;
}

// ---------- What waits for a person ----------
const DAY = 86400000;
function needs(jobs) {
  const since = new Date(Date.now() - 14 * DAY).toISOString();
  const needed = [];
  for (const j of jobs.filter((x) => x.state === 'asking')) needed.push({ what: 'answer', job: j.id, project: j.project, title: j.title, text: j.note });
  for (const x of all("SELECT id, title FROM experiments WHERE state = 'done' AND mine IS NULL AND at >= ? ORDER BY at DESC", since)) needed.push({ what: 'choose', experiment: x.id, title: x.title, text: 'The versions are ready. Which one do you like best?' });
  for (const j of jobs.filter((x) => x.state === 'failed' && x.ended >= since)) needed.push({ what: 'failed', job: j.id, title: j.title, text: j.error });
  const seen = new Set();
  for (const j of all("SELECT id, project, title, kind, result FROM jobs WHERE state = 'done' AND project IS NOT NULL AND ended >= ? ORDER BY ended DESC LIMIT 30", since)) {
    if (seen.has(j.project)) continue;
    seen.add(j.project);
    const project = store.getProject(j.project);
    if (!project) continue;
    const stuck = project.scenes.flatMap((s, i) => (project.review?.[s.id]?.by === 'autopilot' && project.review[s.id].state === 'wrong' ? [i + 1] : []));
    if (stuck.length && j.result?.stuck?.length) needed.push({ what: 'stuck', project: j.project, title: project.title, text: `${stuck.length === 1 ? 'Scene' : 'Scenes'} ${list(stuck.map(String))} ${stuck.length === 1 ? 'was' : 'were'} made again three times and ${stuck.length === 1 ? 'is' : 'are'} still not right.` });
    // A film in which something is another one since then isn't finished any more, and its next step comes first.
    else if (['video', 'filmed', 'joined'].includes(j.kind) && (j.kind !== 'joined' || anyway('Whether a film is finished', () => isWhole(project), true)) && !one("SELECT 1 AS yes FROM feedback WHERE project = ? AND kind <> 'note'", j.project) && project.verdict?.liked === undefined) needed.push({ what: 'judge', project: j.project, title: project.title, text: `${j.kind === 'joined' ? 'All its scenes are joined now. ' : ''}Is it any good? What you say counts for the next one.` });
  }
  return needed;
}

// ---------- The page ----------
let mac = { at: 0, now: null };
async function macSoon() {
  if (Date.now() - mac.at > 4000) mac = { at: Date.now(), now: await macNow() };
  return mac.now;
}
// Whether there is a voice of somebody's own ElevenLabs plan, and how many credits it has left. names: which one speaks in a new video of every
// kind, or null when somebody chose a free one or none at all in their own settings for it. silent: the kinds in which nobody speaks.
export function planVoice() {
  const ready = canPerform();
  const voices = Object.keys(CAN_MAKE).map((id) => [id, settingsIn({ mode: id }).options.voice]);
  return { ready, left: ready ? elevenStatus().credits?.left ?? null : null, names: Object.fromEntries(voices.map(([id, v]) => [id, ready && isEleven(v) ? voiceName(v) : null])), silent: voices.filter(([, v]) => !v).map(([id]) => id) };
}
const lookOf = (id) => { const row = one('SELECT percent, band FROM inspections WHERE id = ?', id); return { percent: row?.percent ?? null, band: BANDS[row?.band]?.name ?? null }; };
const LIVE = "('working', 'asking', 'waiting', 'paused', 'failed')";
export async function describeAutopilot() {
  if (canRemember()) answeredElsewhere();
  const modes = Object.entries(MODES).map(([id, m]) => ({ id, name: m.name, about: m.about, locked: m.locked === true }));
  if (!canRemember()) return { can: false, why: 'The Autopilot needs a newer version of Node. Paste the install line once more to get it.', modes };
  const there = isThere();
  if (there) engine.lookAgain();
  const live = there ? all(`SELECT * FROM jobs WHERE state IN ${LIVE} ORDER BY state = 'working' DESC, state = 'asking' DESC, state = 'waiting' DESC, (origin = 'person') DESC, place`) : [];
  const now = settings();
  const spent = spentThisMonth();
  const claude = claudeStatus();
  const eleven = elevenStatus();
  const biggest = there ? one('SELECT max(memory) AS memory FROM (SELECT memory FROM usage ORDER BY id DESC LIMIT 60)').memory : null;
  return {
    can: true, modes, settings: now, ...engine.describeEngine(), made: madeToday(), film: filmForPage(), jobs: live.map(describeJob), needs: there ? needs(live) : [],
    done: there ? all("SELECT * FROM jobs WHERE state IN ('done', 'stopped') ORDER BY ended DESC LIMIT 12").map((j) => ({ id: j.id, kind: j.kind, kindName: engine.nameOfKind(j.kind), title: j.title, state: j.state, origin: j.origin, ended: j.ended, worked: Math.round(j.worked), project: j.project && store.getProject(j.project) ? j.project : null, experiment: j.experiment, ...(j.result?.inspection ? lookOf(j.result.inspection) : { percent: null, band: null }) })) : [],
    events: there ? all('SELECT e.id, e.at, e.level, e.text, e.job, j.title FROM events e LEFT JOIN jobs j ON j.id = e.job ORDER BY e.id DESC LIMIT 80') : [],
    mac: { ...await macSoon(), biggest }, kinds: Object.keys(CAN_MAKE).map((id) => ({ id, name: nameOf(id), page: needsPage(id), ...(CAN_MAKE[id].own && { own: true }) })), own: { ways: describeWays().map((w) => ({ ...w, why: whyNotOwn({ ...now, way: w.id, star: null }) })), players: describePlayers(now) },
    budget: { dollars: spent.dollars, most: now.claude ? now.dollars : 0, credits: Math.round(spent.credits), plan: eleven.credits, claude: { ready: claude.hasKey, each: claude.usualUsd, most: claude.mostUsd }, voice: planVoice(), onlyHere: claude.onlyHere },
  };
}
// The few words about it that stand beside the list of videos. Every open page asks for them every two seconds, so the app knows that it is open.
export function inShort() {
  pageAsks();
  if (!canRemember() || !isThere()) return null;
  answeredElsewhere(); // whoever changes or keeps a scene on its page reads right there that nobody asks about it any more
  const { on, emergency, working } = engine.describeEngine();
  const waits = one("SELECT count(*) AS n FROM jobs WHERE state = 'asking'").n + one("SELECT count(*) AS n FROM experiments WHERE state = 'done' AND mine IS NULL AND at >= ?", new Date(Date.now() - 14 * DAY).toISOString()).n;
  return { on: on && settings().mode !== 'manual', emergency: !!emergency, working: working ? one('SELECT title FROM jobs WHERE id = ?', working.id)?.title ?? null : null, waits };
}

// ---------- Finished videos ----------
export function describeVideos() {
  const videos = finished().map((v) => {
    const project = store.getProject(v.project);
    const film = project.exports.find((x) => x.file === v.file);
    const row = v.inspection ? one('SELECT band, by_rules FROM inspections WHERE id = ?', v.inspection) : null;
    const picture = project.scenes?.[0] && currentPicture(project, project.scenes[0])?.file;
    return { ...v, modeName: nameOf(v.mode), from: project.from ?? null, vary: !project.meeting, url: film.url, picture: urlOf(v.project, picture), seconds: film.durationSec, band: row ? { id: row.band, name: BANDS[row.band].name } : null, old: !!row && row.by_rules !== RULES, begun: !!project.later?.length };
  });
  return { videos, history: history(RULES).map((h) => ({ ...h, modeName: nameOf(h.mode) })), good: limitsOf().small, changed: beforeAndAfter() };
}
// Scenes that were made again and got better, next to how they were.
export function beforeAndAfter(most = 12) {
  if (!isThere()) return [];
  const side = (project, files) => { const clip = urlOf(project, files?.clip); const picture = urlOf(project, files?.picture); return clip || picture ? { clip, picture } : null; };
  return all("SELECT * FROM repairs WHERE outcome IN ('fixed', 'better') ORDER BY at DESC LIMIT 60").flatMap((r) => {
    const project = store.getProject(r.project);
    const [before, after] = project ? [side(r.project, r.before), side(r.project, r.after)] : [];
    return before && after ? [{ id: r.id, at: r.at, project: r.project, title: project.title, n: r.n, what: r.what, why: r.why, outcome: r.outcome, try: r.try, ...(r.step === 'files' && { files: true }), before, after }] : [];
  }).slice(0, most);
}

// ---------- What it has learned ----------
export function describeLearned() {
  const lab = describeLab();
  const few = finished();
  return {
    advice: Object.keys(CAN_MAKE).flatMap((mode) => advice(mode).map((a) => ({ ...a, mode, modeName: nameOf(mode) }))),
    faults: recurring(), helped: helped().slice(0, 8), won: won().slice(0, 8), judged: few.filter((v) => v.liked !== null || v.rating !== null).length, videos: few.length,
    agreement: agreement(), far: howFar(), lab: { agreement: lab.agreement, trust: lab.trust, disagreements: lab.disagreements }, stories: sameStories(), test: describeExam(), sentBack: sentBack(),
    team: TEAM.map(({ id, name, gets, gives, model }) => ({ id, name, gets, gives, model })),
  };
}
export { GB };
