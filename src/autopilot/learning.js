// What the app learns from everything it has made, checked, repaired and compared, and from what somebody said about it. Before something new
// is made, it looks here for videos that were like it, for mistakes that come back, and for what helped against them.
//
// All of it is counting. No AI model is trained, and nothing in the app is rewritten: what comes out of it are words for the writer, a
// suggestion with the numbers behind it, and which kind of video is made next. As long as there are only a few videos it says so.
import { MODES } from '../modes.js';
import { alike } from '../production/words.js';
import { kindIn } from '../record.js';
import * as store from '../storage.js';
import { CHECKS } from '../inspect/catalogue.js';
import { all, isThere, one } from './db.js';
import { saidAbout } from './feedback.js';
import { CAN_MAKE, settings } from './guard.js';

const LEAST = 3; // From how many videos on something is more than chance.
const nameOf = (mode) => CAN_MAKE[mode === 'composite' ? 'scenes' : mode]?.name ?? MODES[mode]?.name ?? 'Other videos';
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const round = (n, by = 10) => Math.round(n * by) / by;

// Between which two numbers a share really is, when it was seen "hit" times out of "of". With three videos that is nearly everything, and
// that is the point (Wilson's interval, 90 of 100 times right).
export function between(hit, of, z = 1.645) {
  if (!of) return { low: 0, high: 1 };
  const p = hit / of;
  const base = 1 + (z * z) / of;
  const middle = (p + (z * z) / (2 * of)) / base;
  const wide = (z / base) * Math.sqrt((p * (1 - p)) / of + (z * z) / (4 * of * of));
  return { low: Math.max(0, middle - wide), high: Math.min(1, middle + wide) };
}

// ---------- What was made before ----------
// Every finished video with what is known about it, the newest first. Versions of an experiment are left out, or one story counts three times.
export function finished({ mode = null } = {}) {
  return store.listProjects().map(({ id }) => store.getProject(id)).filter((p) => p?.options && p.from !== 'lab' && (!mode || kindIn(p) === mode)).flatMap((p) => {
    const film = (p.exports ?? []).find((x) => x.film && !x.preview);
    if (!film) return [];
    const row = isThere() ? one('SELECT id, percent, band, critical FROM inspections WHERE project = ? AND file = ? ORDER BY at DESC', p.id, film.file) : null;
    const said = saidAbout(p.id, film.file);
    return [{
      project: p.id, file: film.file, title: p.title, idea: p.idea ?? '', mode: kindIn(p), at: film.createdAt ?? p.updatedAt, inspection: row?.id ?? null, percent: row?.percent ?? null, stops: row?.critical ?? null,
      liked: said.liked ?? p.verdict?.liked ?? null, rating: said.rating, words: said.words || p.verdict?.why || '', parts: said.parts, shape: p.story?.shape ?? null, look: p.options.look, pace: p.options.pace, voice: film.voice?.name ?? null,
    }];
  }).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
// How well somebody liked a video, from 0 to 1, or null when they said nothing. Their word counts, never the points of the app.
export const opinion = ({ liked, rating }) => (rating != null ? (rating - 1) / 9 : liked === null || liked === undefined ? null : liked ? 1 : 0);

// The videos of this kind that are closest to an idea: those that somebody liked, and those that they did not.
export function recall({ mode, idea = '', most = 3 }) {
  const mine = finished({ mode }).filter((v) => opinion(v) !== null).map((v) => ({ ...v, close: round(alike(idea, `${v.title} ${v.idea}`), 100) }));
  const best = (list) => list.sort((a, b) => b.close - a.close || String(b.at).localeCompare(String(a.at))).slice(0, most);
  return { liked: best(mine.filter((v) => opinion(v) >= 0.6)), failed: best(mine.filter((v) => opinion(v) < 0.45)), of: mine.length };
}
// Every idea that there is a video about, so that none is made twice.
export const knownIdeas = (mode) => store.listProjects().map(({ id }) => store.getProject(id)).filter((p) => p?.options && kindIn(p) === mode).map((p) => p.idea || p.title).filter(Boolean);

// ---------- What goes wrong again and again ----------
// Only the newest look at every video counts, and only what was found before anything was repaired says how often it happens. So for a video
// that was repaired it is the first look.
export function recurring({ mode = null } = {}) {
  if (!isThere()) return { of: 0, faults: [] };
  const rows = all('SELECT id, project, mode, report, at FROM inspections WHERE experiment IS NULL ORDER BY at').filter((r) => (!mode || r.mode === mode || (mode === 'scenes' && r.mode === 'composite')) && r.report?.findings);
  const first = new Map();
  for (const r of rows) if (!first.has(r.project)) first.set(r.project, r);
  const of = first.size;
  const count = {};
  for (const { report } of first.values()) for (const f of Object.values(report.findings)) {
    if (!['found', 'fine'].includes(f.state)) continue; // nobody looked for it
    const c = (count[f.id] ??= { n: 0, of: 0 });
    c.of += 1;
    if (f.state === 'found') c.n += 1;
  }
  return { of, faults: Object.entries(count).filter(([, c]) => c.n).map(([id, c]) => ({ id, name: CHECKS[id].name, ...c, ...between(c.n, c.of), by: CHECKS[id].by })).sort((a, b) => b.n / b.of - a.n / a.of || b.n - a.n) };
}
// What helped against a fault: how often a scene was right or better after this or that was made again.
export function helped({ mode = null } = {}) {
  if (!isThere()) return [];
  const count = {};
  for (const r of all("SELECT mode, step, outcome, before FROM repairs WHERE outcome IN ('fixed', 'better', 'same', 'worse') AND step IS NOT NULL")) {
    if (mode && r.mode !== mode) continue;
    for (const id of new Set((r.before?.faults ?? []).map((f) => f.id))) {
      const c = (count[`${id} ${r.step}`] ??= { id, step: r.step, n: 0, of: 0 });
      c.of += 1;
      if (['fixed', 'better'].includes(r.outcome)) c.n += 1;
    }
  }
  return Object.values(count).map((c) => ({ ...c, name: CHECKS[c.id]?.name ?? c.id, ...between(c.n, c.of) })).sort((a, b) => b.of - a.of);
}
const STEPS = { words: 'planning the scene in other words', touch: 'changing only that in the picture', picture: 'painting the picture again', clip: 'filming the scene again', sheet: 'drawing a clean picture of the character first', voice: 'recording the voice again', cut: 'cutting it again', files: 'moving your own files instead, without AI' };

// ---------- Which story somebody would make ----------
// Of the few stories that are written for one video, Gemma chooses one. How often a person who read them all made the same one: { of, same }.
// Not when they went back to a story that they had sent back before, see src/earlier.js.
export function sameStories() {
  if (!isThere()) return { of: 0, same: 0 };
  const took = all('SELECT id, wants FROM jobs').filter(({ wants }) => (wants?.wishes ?? []).some((w) => w.step === 'story' && w.by === 'person' && w.pick < 100)).map((j) => j.id);
  const same = all("SELECT job, gave FROM steps WHERE name = 'story-ok' AND state = 'done'").filter(({ job, gave }) => gave?.read && !took.includes(job)).length;
  return { of: took.length + same, same };
}

// ---------- What experiments showed ----------
// For every thing that was varied: how often each choice won, by the person where they chose, and otherwise by the app, which counts half.
export function won({ mode = null } = {}) {
  if (!isThere()) return [];
  const count = {};
  for (const x of all("SELECT * FROM experiments WHERE state = 'done' ORDER BY at")) {
    if (mode && x.wants?.mode !== mode && !(mode === 'scenes' && x.wants?.mode === 'composite')) continue;
    const best = x.mine ?? x.picked;
    if (!best) continue;
    for (const v of all('SELECT * FROM versions WHERE experiment = ?', x.id)) {
      const c = (count[`${x.variable} ${v.label}`] ??= { variable: x.variable, label: v.label, change: v.change, n: 0, of: 0, yours: 0 });
      const weight = x.mine ? 1 : 0.5;
      c.of += weight;
      if (v.id === best) { c.n += weight; if (x.mine) c.yours += 1; }
    }
  }
  return Object.values(count).map((c) => ({ ...c, ...between(c.n, c.of) })).sort((a, b) => b.low - a.low);
}

// ---------- What follows from it ----------
// What the writer is told because of it. These are only wishes for the next story, so nothing is lost when one of them is wrong.
const FOR_WRITER = {
  hook: 'The first line has to make somebody need to know what happens next. It starts in the middle of it, names one exact thing, and explains nothing.',
  story: 'Say early who it is about, what this one wants and what stops them. Every line follows from the one before it.',
  ending: 'The last line shows what is different now, and it uses something that was there from the beginning.',
  feeling: 'Let the feeling come from one small thing that somebody does. Never name a feeling.',
  twice: 'Never more than two living beings in one scene.', stranger: 'Never more than two living beings in one scene, and no crowds in the background.',
  gone: 'Only one object matters in a scene. Leave out things that do nothing.',
};
const WHY = { hook: 'the beginning', story: 'the story', feeling: 'the feeling' };
// { wishes: [sentence], because: [sentence] }
export function wishesFor(mode) {
  const from = {};
  // Somebody's own word about a part of a video, from two on.
  const mine = finished({ mode });
  for (const part of ['hook', 'story', 'feeling']) {
    const said = mine.map((v) => v.parts?.[part]).filter((v) => typeof v === 'boolean');
    const bad = said.filter((v) => !v).length;
    if (bad >= 2 && bad > said.length / 2) from[part] = `You said that ${WHY[part]} was weak in ${bad} of ${said.length} videos.`;
  }
  for (const f of recurring({ mode }).faults) if (FOR_WRITER[f.id] && !from[f.id] && f.n >= LEAST && f.n / f.of >= 0.4 && CHECKS[f.id].by !== 'plan') from[f.id] = `"${f.name}" was found in ${f.n} of ${f.of} videos of this kind.`;
  return { wishes: [...new Set(Object.keys(from).map((id) => FOR_WRITER[id]))], because: Object.values(from) };
}

// Suggestions for a person, each with the numbers behind it. change: settings of this kind of video that one press can change, see modes.js.
export function advice(mode = null) {
  const list = [];
  const { of, faults } = recurring({ mode });
  for (const f of faults.filter((x) => x.n >= LEAST && x.n / x.of >= 0.4).slice(0, 4)) {
    const best = helped({ mode }).filter((h) => h.id === f.id && h.of >= 2).sort((a, b) => b.low - a.low)[0];
    list.push({
      id: `fault-${f.id}`, text: `${f.name} comes back in this kind of video.`, because: `Found in ${f.n} of ${f.of} videos that were checked for it.${best && best.n ? ` What helped most was ${STEPS[best.step] ?? best.step}: ${best.n} of ${best.of} times.` : ''}`,
      ...(f.id === 'robot' && { tip: 'Allow the voices from ElevenLabs that your plan includes, or choose another voice.' }),
      ...(f.id === 'zoom' && { tip: 'Let every scene move.', change: { movement: 'all' } }),
      ...(['covers', 'small'].includes(f.id) && { tip: 'Look at the size and the place of the words in the settings of this kind of video.' }),
      ...(FOR_WRITER[f.id] && { tip: 'The writer is told about it from now on.' }),
    });
  }
  for (const w of won({ mode }).filter((x) => x.yours >= 2 && x.n / x.of >= 0.6).slice(0, 4)) {
    list.push({ id: `won-${w.variable}-${w.label}`, text: `"${w.label}" is what you choose most often.`, because: `It won ${round(w.n)} of ${round(w.of)} comparisons.`, ...(w.change?.options && { tip: 'Use it for every new video of this kind.', change: w.change.options }),
      ...(w.change?.way && w.change.way !== settings().way && { tip: 'Bring your own characters to life like this from now on.', change: { way: w.change.way } }) });
  }
  if (mode && of && of < LEAST) list.push({ id: 'few', text: `Only ${many(of, 'video')} of this kind ${of === 1 ? 'was' : 'were'} checked so far.`, because: 'That is too few to see a pattern.' });
  return list;
}

// Which kind is made next. Whatever somebody likes more often gets its turn more often. One time in ten it is simply the one that has waited
// longest, because what nobody makes any more can't show that it got better. chance: gives a number from 0 to 1.
const NOW_AND_THEN = 0.1;
export function nextMode(makes, chance = Math.random) {
  const videos = finished();
  const last = (mode) => videos.find((v) => v.mode === mode && v.at)?.at ?? '';
  const known = makes.map((mode) => { const said = videos.filter((v) => v.mode === mode).map(opinion).filter((o) => o !== null); return { mode, n: said.length, good: said.reduce((n, o) => n + o, 0) }; });
  if (known.every((k) => k.n < 2) || (makes.length > 1 && chance() < NOW_AND_THEN)) { const mode = [...makes].sort((a, b) => last(a).localeCompare(last(b)))[0]; return { mode, why: makes.length > 1 ? 'It is the turn of this kind of video.' : '' }; }
  const drawn = known.map((k) => { const { low, high } = between(k.good, k.n); return { ...k, value: low + (high - low) * chance() }; }).sort((a, b) => b.value - a.value)[0];
  return { mode: drawn.mode, why: drawn.n ? `You said something about ${many(drawn.n, 'video')} of this kind, and liked ${round(drawn.good)} of them.` : 'Nobody has judged a video of this kind yet.' };
}

// ---------- The report of a day ----------
const dayOf = (at = new Date()) => { const d = new Date(at); const from = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return { from: from.toISOString(), to: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).toISOString(), day: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}` }; };
const hours = (seconds) => (seconds < 90 * 60 ? many(Math.max(1, Math.round(seconds / 60)), 'minute') : `${round(seconds / 3600)} hours`);
export function report(at = new Date()) {
  const { from, to, day } = dayOf(at);
  if (!isThere()) return { day, lines: ['Nothing happened yet.'], numbers: null };
  const jobs = all('SELECT id, kind, title, state, error, project, result, worked FROM jobs WHERE ended >= ? AND ended < ? ORDER BY ended', from, to);
  const looks = all('SELECT id, project, title, percent, band, critical FROM inspections WHERE at >= ? AND at < ? ORDER BY at', from, to);
  const fixes = all("SELECT outcome FROM repairs WHERE at >= ? AND at < ? AND outcome IN ('fixed', 'better', 'same', 'worse')", from, to);
  const spent = one('SELECT coalesce(sum(seconds), 0) AS seconds, max(memory) AS memory, coalesce(sum(dollars), 0) AS dollars, coalesce(sum(credits), 0) AS credits FROM usage WHERE at >= ? AND at < ?', from, to);
  const said = one('SELECT count(*) AS n FROM feedback WHERE at >= ? AND at < ?', from, to).n;
  const tests = all("SELECT id, title, picked, mine, sure FROM experiments WHERE state = 'done' AND at >= ? AND at < ?", from, to);
  // A film that is made scene by scene is finished when its scenes are joined, and it is still one film when that happened twice on this day. The same goes for its scenes, and each of those has a yes.
  const over = (...kinds) => jobs.filter((j) => j.state === 'done' && kinds.includes(j.kind));
  const done = [...new Map(over('video', 'filmed', 'whole', 'joined').map((j) => [j.project ?? j.id, j])).values()];
  const kept = over('scene').filter((j) => j.result?.scene);
  const scenes = [...new Set(kept.map((j) => j.project))].map((id) => { const its = kept.filter((j) => j.project === id); return { n: new Set(its.map((j) => j.result.scene)).size, title: store.getProject(id ?? '')?.title ?? its[0].title.replace(/^Scene \d+ of /, '') }; });
  const failed = jobs.filter((j) => j.state === 'failed');
  const stuck = jobs.flatMap((j) => (j.result?.stuck ?? []).map((n) => ({ n, title: j.title })));
  const newest = [...new Map(looks.map((l) => [l.project, l])).values()].filter((l) => l.percent !== null);
  const best = [...newest].sort((a, b) => a.critical - b.critical || b.percent - a.percent)[0] ?? null;
  const differ = tests.filter((x) => x.mine && x.picked && x.mine !== x.picked);
  const good = fixes.filter((f) => ['fixed', 'better'].includes(f.outcome)).length;
  const lines = [
    done.length ? `${many(done.length, 'video was', 'videos were')} finished: ${done.map((j) => `"${j.title}"`).join(', ')}.` : !scenes.length && 'No video was finished.',
    ...scenes.map((f) => `You said yes to ${many(f.n, 'scene')} of "${f.title}".`),
    best && `The strongest one got ${Math.round(best.percent)} of 100${best.critical ? ', but it does not pass, because of a mistake that no points make up for' : ''}: "${best.title}".`,
    fixes.length && `${many(fixes.length, 'scene was', 'scenes were')} made again. ${fixes.length === 1 ? (good ? 'It got better.' : 'It did not get better, so the version from before stayed.') : good === fixes.length ? 'All of them got better.' : `${good} got better, and for the other${fixes.length - good === 1 ? '' : 's'} the version from before stayed.`}`,
    stuck.length && `${many(stuck.length, 'scene is', 'scenes are')} put aside for you: ${stuck.map((s) => `scene ${s.n} of "${s.title}"`).join(', ')}.`,
    failed.length && `${many(failed.length, 'job')} did not work: ${failed.map((j) => `"${j.title}" (${j.error})`).join(', ')}`,
    tests.length && `${many(tests.length, 'experiment was', 'experiments were')} finished.${differ.length ? ` ${many(differ.length, 'time')} you chose another version than the app.` : ''}`,
    said && 'What you said about videos today counts for the next ones.',
    spent.seconds > 60 && `The Mac worked ${hours(spent.seconds)} on it${spent.memory ? `, and used at most ${round(spent.memory / 2 ** 30)} GB of memory` : ''}.`,
    spent.dollars || spent.credits ? `It cost $${spent.dollars.toFixed(2)}${spent.credits ? ` and ${Math.round(spent.credits)} credits of your voice plan` : ''}.` : 'It cost nothing.',
  ].filter(Boolean);
  return { day, lines, numbers: { finished: done.length, failed: failed.length, scenes: fixes.length, better: good, stuck: stuck.length, experiments: tests.length, differ: differ.length, best: best && { percent: best.percent, title: best.title, project: best.project }, ...spent } };
}
// The points of every video over time, for the page. Only those that were worked out by the same rules can be compared.
export function history(rules, most = 60) {
  if (!isThere()) return [];
  const rows = all('SELECT id, at, project, file, title, mode, percent, band, critical, earned, possible FROM inspections WHERE experiment IS NULL AND by_rules = ? AND percent IS NOT NULL ORDER BY at', rules);
  return [...new Map(rows.map((r) => [`${r.project} ${r.file}`, r])).values()].slice(-most);
}
export { nameOf, dayOf };
