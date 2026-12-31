// What happened on this Mac, as one text to paste into the chat with Claude. So nobody has to describe a fault in their own words or look for
// a number. Only what the app wrote down itself is in it: times, faults, who chose what, the words that are spoken in a video, and what somebody
// said about it. No key, no picture, and no name of a folder.
// As on the page, it doesn't say what the app would choose before a person has chosen.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { planNow } from '../approval/does.js';
import { describeDrawer } from '../drawer.js';
import { result as examResult } from '../inspect/exam.js';
import { describeInspection, inspectionOf } from '../inspect/index.js';
import { describeExperiment } from '../lab/index.js';
import { writerModelDir } from '../local.js';
import { currentClip } from '../media.js';
import { entries } from '../record.js';
import { listRuns } from '../runs.js';
import * as store from '../storage.js';
import { nameOf as voiceName, voiceNow } from '../voices.js';
import { all, canRemember, isThere, one } from './db.js';
import { describeEngine, nameOfKind, stepsOf } from './engine.js';
import { GB, macNow, MODES, settings, spentThisMonth } from './guard.js';
import { nameOf } from './learning.js';
import { notesOn } from './notes.js';
import { tasteLines } from './taste.js';

const MOST = 16000; // letters, so that it fits into one message
const mins = (s) => (s < 90 ? `${Math.round(s)} s` : `${(s / 60).toFixed(1)} min`);
const when = (at) => new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const percent = (n) => `${Math.round(n * 100)}% sure`;

// Which version of the app this is. GitHub writes it into this file when somebody downloads the app, see .gitattributes.
export function versionIn(text) {
  const [, commit, day] = /^([0-9a-f]{7,40}) (\d{4}-\d{2}-\d{2})\s*$/.exec(text) ?? [];
  return commit ? `${commit} of ${day}` : 'not known';
}
export const version = () => { try { return versionIn(fs.readFileSync(new URL('../version.txt', import.meta.url), 'utf8')); } catch { return 'not known'; } };
const systemName = () => new Promise((resolve) => {
  if (process.platform !== 'darwin') { resolve(`${os.type()} ${os.release()}`); return; }
  execFile('/usr/bin/sw_vers', ['-productVersion'], { timeout: 4000 }, (err, out) => resolve(`macOS ${err ? os.release() : out.trim()}`));
});

const numbers = (list) => Object.entries(list).map(([id, n]) => `${id} ${n}`).join(', ');
// How Gemma did in its test with known stories, and the limits that came out of it. With them somebody can tell from far away whether it judges well here.
const testOf = () => { const t = canRemember() && isThere() && examResult(); return t ? ` In its test with known stories it noticed ${t.counted.found} of ${t.counted.bad} bad ones and was wrong about ${t.counted.wrong} of ${t.counted.good} good ones${t.answers.some((a) => a.times) ? `, with ${t.answers.filter((a) => a.times && a.right).length} of ${t.answers.filter((a) => a.times).length} that were judged here right, each counted ${t.answers.find((a) => a.times).times} times` : ''} (limits: ${numbers(Object.fromEntries(Object.entries(t.rules).map(([id, r]) => [id, r.limit]))) || 'none'}).` : ''; };
// Whether In This Town can be drawn here while no page is open, and by which browser.
const drawing = () => {
  const tried = describeDrawer().filter((w) => w.at);
  return tried.length ? `The town without an open page: ${tried.map((w) => `${w.name} ${w.drew ? `can, ${w.drew.each} pictures a second in ${w.drew.width}x${w.drew.height}` : w.ok ? 'was opened, and has not finished a scene yet' : `can't (${w.why})`}`).join('; ')}.` : '';
};
async function aboutHere() {
  const mac = await macNow();
  const pilot = () => {
    const { on, emergency } = describeEngine();
    const spent = spentThisMonth();
    return `Autopilot: ${MODES[settings().mode].name}, ${emergency ? 'emergency stop' : on ? 'on' : 'off'}. This month: $${spent.dollars.toFixed(2)} and ${Math.round(spent.credits)} credits.`;
  };
  const took =Object.entries(store.readJson(path.join(store.dataDir(), 'timings.json'), {})).filter(([, list]) => Array.isArray(list) && list.length)
    .map(([name, list]) => `${name} ${mins(list.reduce((n, s) => n + s, 0) / list.length)}`);
  return [
    `Nostalgia Studio, what happened on this Mac. ${when(Date.now())}, version ${version()}.`,
    `${os.cpus()[0]?.model.trim() ?? os.arch()}, ${Math.round(mac.total / GB)} GB, ${await systemName()}, Node ${process.versions.node}. Memory: ${(mac.used / GB).toFixed(1)} GB in use${mac.pressure ? ` (${mac.pressure})` : ''}${mac.swap ? `, ${(mac.swap / GB).toFixed(1)} GB swapped out` : ''}. Disk: ${Math.floor(mac.free / GB)} GB free.${mac.plugged === false ? ' On battery.' : ''}`,
    `${canRemember() ? pilot() : 'The Autopilot needs a newer version of Node.'} ${writerModelDir() ? `Gemma is there.${testOf()}` : 'Gemma is not there.'}`,
    took.length ? `Usual times here: ${took.join(', ')}.` : 'Nothing was painted or filmed here yet.',
    drawing(),
  ];
}

const BY = { ruler: 'measured', eyes: 'Gemma', plan: 'plan', person: 'you' };
const quoted = (text) => (/^["\u201c]/.test(text) ? text : `"${text}"`);
// told: what stood in the text already. Nearly every report says the same about what nobody could check.
function reportOf(row, told) {
  const r = describeInspection(row);
  if (!r) return [];
  const checks = r.groups.flatMap((g) => g.all.map((f) => ({ ...f, by: g.by })));
  const names = checks.filter((f) => f.state === 'open').map((f) => f.name.toLowerCase());
  const open = names.join(', ');
  const again = told.has(open);
  told.add(open);
  return [
    `  Report: ${Math.round(r.points)} of the ${Math.round(r.of)} points that could be checked, "${r.band.name}"${r.stops.length ? ', stopped by a mistake that no points make up for' : ''}. It took ${mins(r.seconds)}.`,
    ...checks.filter((f) => f.state === 'found').map((f) => `  - ${f.name} (${BY[f.by]}${f.sure === null ? '' : `, ${percent(f.sure)}`}): ${f.items.slice(0, 3).map((i) => `${i.n ? `scene ${i.n}: ` : ''}${i.text}`).join(' ')}`),
    names.length ? `  Nobody could check ${again ? `the same ${names.length} things` : `${names.length} things: ${open}`}.` : '',
  ];
}
// Every step with the time of all its tries. That is what tells how long a video really takes on this Mac.
function stepsIn(job) {
  const names = new Map(stepsOf(job.kind).map((s) => [`${job.kind}/${s.id}`, s.name]));
  const took = all('SELECT step, count(*) AS n, sum(seconds) AS seconds, max(memory) AS memory FROM usage WHERE job = ? GROUP BY step ORDER BY min(id)', job.id);
  const most = Math.max(0, ...took.map((t) => t.memory ?? 0));
  return [
    took.length ? `  Steps: ${took.map((t) => `${names.get(t.step) ?? t.step} ${mins(t.seconds)}${t.n > 1 ? ` (${t.n} times)` : ''}`).join(', ')}.${most ? ` At most ${(most / GB).toFixed(1)} GB of memory.` : ''}` : '',
    job.error ? `  It stopped: ${job.error}` : job.state === 'asking' ? `  It waits for an answer: ${job.note}` : '',
  ];
}
function mendedIn(project) {
  const list = project ? all('SELECT n, what, try, outcome, seconds FROM repairs WHERE project = ? ORDER BY at DESC LIMIT 8', project).reverse() : [];
  return list.map((r) => `  Scene ${r.n}, ${r.what}: try ${r.try}, ${r.outcome}${r.seconds ? `, ${mins(r.seconds)}` : ''}.`);
}
const saidOf = (project) => (project ? all("SELECT kind, value, words, about FROM feedback WHERE project = ? AND kind <> 'note' ORDER BY id LIMIT 10", project) : [])
  .map((f) => `  You said: ${f.kind}${f.value === null ? '' : ` ${f.value}`}${f.words ? ` "${f.words}"` : ''}.`);

// Whom Gemma saw in the clips in which something was odd to it, next to the picture that each of them began with. How steady its counting is, nobody knows yet.
function sawIn(project) {
  const p = project && store.getProject(project);
  const odd = (p?.scenes ?? []).flatMap((s, i) => (p.media?.[s.id]?.clips ?? []).filter((c) => c.eyes?.saw && c.eyes.hints?.length).map((c) => ({ n: i + 1, saw: c.eyes.saw })));
  return odd.slice(-6).map(({ n, saw }) => `  Gemma saw in a clip of scene ${n}: ${saw.map((who, k) => `${k ? `in moment ${k}` : 'in its first picture'} ${who.join(' and ') || 'nobody'}`).join(', ')}.`);
}

// What was said in it, and by whom. For a fault of the story that is what somebody has to read.
function wordsIn(project) {
  const p = project && store.getProject(project);
  if (!p) return [];
  const lines = p.scenes.map((s) => s.narration?.trim()).filter(Boolean);
  const voice = voiceNow(p);
  return [lines.length ? `  Said${voice ? ` by ${voiceName(voice)}` : ' only on the screen'}: ${lines.join(' / ')}${p.later?.length ? ` (${p.later.length} more scenes are only written)` : ''}` : ''];
}

function experimentPart(id, told) {
  const x = describeExperiment(id);
  const jobs = all('SELECT * FROM jobs WHERE experiment = ? ORDER BY made', id);
  return [
    `EXPERIMENT "${x.title}" (${x.variable.name}), ${nameOf(x.mode)}, ${when(x.at)}, ${x.state}`,
    ...x.versions.flatMap((v) => [`  ${v.letter}: ${quoted(v.label)}${v.error ? ` could not be made: ${v.error}` : ''}`, ...wordsIn(v.project), ...(v.inspection ? reportOf(inspectionOf(v.inspection), told) : []), ...(v.checks ?? []).map((c) => `    ${{ found: 'Not right', fine: 'Right', open: 'Not known' }[c.state]}: ${c.text}`)]),
    x.state !== 'done' ? '' : !x.told ? '  Nobody has chosen yet, so the app says nothing about its own choice.'
      : `  You chose ${x.mine === null ? 'nothing' : x.minesLetter ?? 'that there is no difference'}. The app chose ${x.pickedLetter ?? 'none, because it saw no clear winner'}${x.sure ? ` (${percent(x.sure)})` : ''}.${(x.reasons ?? []).map((r) => ` ${r.for ? 'For it' : 'Against it'}: ${r.text}`).join('')}`,
    x.note ? `  You wrote: "${x.note}"` : '',
    ...jobs.flatMap(stepsIn),
  ];
}
// What Gemma thought of the story before anything was painted, with the numbers behind it.
function asViewer(job) {
  const worth = one("SELECT gave FROM steps WHERE job = ? AND name = 'story'", job.id)?.gave?.worth;
  return worth ? [`  Gemma as a viewer: ${worth.yes ? 'it would watch the story to the end' : `it would swipe on, because ${worth.why}`} (${worth.points} of 1, ${numbers(worth.sure)}).${worth.of > 1 ? ` The best of ${worth.of} stories.` : ''}`] : [];
}
const jobPart = (job, told) => [
  `${nameOfKind(job.kind).toUpperCase()} "${job.title}"${job.wants?.mode ? `, ${nameOf(job.wants.mode)}` : ''}, ${when(job.ended ?? job.made)}, ${job.state}, ${mins(job.worked)} of work`,
  ...wordsIn(job.project), ...asViewer(job), ...stepsIn(job), ...(job.result?.inspection ? reportOf(inspectionOf(job.result.inspection), told) : []), ...mendedIn(job.project), ...sawIn(job.project), ...saidOf(job.project),
];
// The rest of the app, also what somebody made by hand: how long this Mac needs for one of each kind, and what did not work.
function byHand() {
  const since = new Date(Date.now() - 86400000).toISOString();
  const kinds = new Map();
  for (const e of entries()) {
    if (!(e.at >= since) || typeof e.took !== 'number') continue;
    const name = `${e.kind}${e.model ? ` (${e.model})` : ''}`;
    kinds.set(name, [...(kinds.get(name) ?? []), e]);
  }
  const made = [...kinds].map(([name, list]) => { const most = Math.max(0, ...list.map((e) => e.memory ?? 0)); return `  ${name}: ${list.length}, ${mins(list.reduce((n, e) => n + e.took, 0) / list.length)} each${most ? `, at most ${(most / GB).toFixed(1)} GB of memory` : ''}`; });
  const runs = listRuns().filter((r) => !r.auto && r.projectId).slice(-8).map((r) => `  "${r.title}", ${r.kind}: ${r.status}${r.error ? `, ${r.error}` : ''}`);
  return ['IN THE WHOLE APP, in the last day', ...made, ...(runs.length ? ['  What somebody pressed since the app was opened:', ...runs] : [])];
}
// The end of what the app and the picture and video models wrote down while they worked, see mac/launch.sh and local.js. The real reason of a
// fault often stands only there. Of everything that counts up while it works only the end is kept, with the time it took.
export function lastLines(text, most) {
  const lines = text.split(/[\r\n]+/).map((l) => l.trimEnd()).filter((l) => l.trim() && !(/\d+%\|/.test(l) && !/100%\|/.test(l)) && !/ExperimentalWarning|--trace-warnings/.test(l));
  return lines.slice(-most).map((l) => `  ${l.length > 220 ? `${l.slice(0, 220)}\u2026` : l}`);
}
function logOf(name, file, most) {
  let from;
  try { from = fs.openSync(path.join(store.dataDir(), file)); } catch { return []; } // there is none, for example outside a Mac
  try {
    const { size } = fs.fstatSync(from);
    const last = Buffer.alloc(Math.min(size, 60000));
    fs.readSync(from, last, 0, last.length, size - last.length);
    return [name, ...lastLines(last.toString('utf8'), most)];
  } finally { fs.closeSync(from); }
}
const LEVELS = { warn: '! ', bad: '!! ' };
const eventLine = (e) => `${when(e.at)} ${LEVELS[e.level] ?? ''}${e.text}${e.more ? ` ${JSON.stringify(e.more).slice(0, 300)}` : ''}`;

// Nothing in it that belongs only to this Mac or to its owner: the folder of a user carries their name, and a key could stand in the answer of a service.
export const withoutPrivate = (text, home = os.homedir()) => text.split(home).join('~').replace(/\b(?:sk|xi|key|token)[-_][\w-]{8,}/gi, '(a key)').replace(/\b[0-9a-f]{32,}\b/g, '(a key)');

// This text is there for the day when something is broken. So one thing that can't be read doesn't take the others with it.
const safely = (what, make) => { try { return make(); } catch (err) { return [`${what} could not be read:`, `  ${err.message}`]; } };

// What somebody has written down about their finished film, see notes.js, each with its moment.
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const filmOf = (project) => (project.exports ?? []).find((x) => x.film && !x.preview);
const noteLines = (project, notes) => notes.map(({ scene, at, words }, i) => {
  const [n, begins] = [project.scenes.findIndex((s) => s.id === scene), filmOf(project).starts?.find((s) => s.id === scene)?.at ?? 0];
  return `${i + 1}. Scene ${n + 1}, "${project.scenes[n].title}"${at === null ? '' : `, at ${clock(begins + at)} of the film (${at} s into the scene)`}: ${quoted(words)}`;
});
// There is a letter of its own for that beside the film. Whoever copies this one instead means these words as well.
function notesPart(id) {
  const project = store.getProject(id);
  const notes = project && filmOf(project) ? notesOn(project) : [];
  return notes.length ? [`WHAT SHOULD BE DIFFERENT in the film "${project.title}"`, ...noteLines(project, notes).map((l) => `  ${l}`)] : [];
}

// experiment: the one that somebody is looking at. It comes first then.
export async function letter({ experiment = null } = {}) {
  const know = canRemember() && isThere() ? all : () => []; // somebody can need this without ever having used the Autopilot
  const tests = know('SELECT id FROM experiments ORDER BY at DESC LIMIT 3').map((x) => x.id);
  const first = experiment && know('SELECT id FROM experiments WHERE id = ?', experiment).length ? [experiment] : [];
  const jobs = know("SELECT * FROM jobs WHERE experiment IS NULL AND state <> 'waiting' ORDER BY coalesce(ended, made) DESC LIMIT 6");
  const told = new Set();
  const parts = [
    await aboutHere(),
    ...know("SELECT DISTINCT project FROM feedback WHERE kind = 'note'").map((x) => safely('WHAT SHOULD BE DIFFERENT IN A FILM', () => notesPart(x.project))),
    ...[...new Set([...first, ...tests])].map((id) => safely('AN EXPERIMENT', () => experimentPart(id, told))),
    safely('THE WHOLE APP', byHand),
    safely('YOUR TASTE', () => ['WHAT YOU LIKE, as the app has counted it', ...tasteLines()]),
    ...jobs.map((job) => safely(`"${job.title}"`, () => jobPart(job, told))),
    ['WHAT WENT WRONG, the newest first', ...know("SELECT at, level, text, more FROM events WHERE level IN ('warn', 'bad') ORDER BY id DESC LIMIT 15").map(eventLine)],
    safely('THE LOG OF THE APP', () => logOf('THE LOG OF THE APP, its end', 'app.log', 12)),
    safely('THE LOG OF THE LAST UPDATE', () => logOf('THE LOG OF THE LAST UPDATE, its end', 'update.log', 6)), // when a new version didn't open in its place, only this one says why
    safely('THE LOG OF THE MODELS', () => logOf('THE LOG OF THE PICTURE AND VIDEO MODELS, its end', 'comfyui.log', 30)),
    ['WHAT HAPPENED, the newest first', ...know("SELECT at, level, text, more FROM events WHERE level NOT IN ('warn', 'bad') ORDER BY id DESC LIMIT 25").map(eventLine)],
  ];
  // What is at the end can be left out most easily.
  return withoutPrivate(parts.map((p) => p.filter(Boolean)).filter((p) => p.length > 1).map((p) => p.join('\n')).join('\n\n')).slice(0, MOST);
}

// The same alone, with everything that is needed to see these moments again: the version of the app, when each of these scenes was made, what happens in it, and how it is set. The film
// itself isn't in it.
export function filmLetter(project) {
  const [film, notes] = [filmOf(project), notesOn(project)];
  if (!film || !notes.length) throw Object.assign(new Error('Nothing is written down about this film yet.'), { status: 409 });
  const numberOf = (id) => project.scenes.findIndex((s) => s.id === id) + 1;
  const facts = [...new Set(notes.map((n) => n.scene))].flatMap((id) => {
    const scene = project.scenes[numberOf(id) - 1];
    const clip = currentClip(project, scene);
    const [set, rows] = [clip?.settings ?? scene.composite, clip?.beside?.rows ?? []];
    const does = planNow(project, { ...scene, composite: set }).you?.does ?? [];
    return [
      `Scene ${numberOf(id)}: ${scene.durationSec} s, made ${clip ? when(clip.createdAt) : 'not at all'}, ground ${clip?.ground ?? 0}, body ${clip?.body ?? 0}. ${does.map((d) => `${d.what} ${d.from.toFixed(1)} to ${d.to.toFixed(1)}`).join(', ')}.`,
      ...rows.filter((r) => r.state === 'found').map((r) => `  Found by the app: ${r.text}`), `  ${JSON.stringify(set)}`,
    ];
  });
  return withoutPrivate([
    `What should be different in my film "${project.title}", made with Nostalgia Studio:`,
    ...noteLines(project, notes),
    '', `For whoever looks into it: version ${version()}, the film was joined ${when(film.createdAt)} and lasts ${Math.round(film.durationSec * 10) / 10} s, ${film.width}x${film.height}.`, ...facts,
  ].join('\n')).slice(0, MOST);
}
