// What the app remembers about everything it made: the words and settings it was made with, its seed, the pictures it was copied from,
// how long it took and what it cost, and what somebody said about it. It is one file on this Mac, <data>/record.jsonl, with one line for
// everything that happened. Lines are only added, so what was learned stays when a video is deleted.
//
// It can be searched, and the app counts in it what came out right and what went wrong, to suggest better settings and to keep away from
// what went wrong again and again. That is counting and not training: the AI models stay exactly as they are.
import fs from 'node:fs';
import path from 'node:path';
import { MISTAKES } from '../public/review-words.js';
import { risksOf } from './production/animation.js';
import { content, list, sentence, wordsIn } from './production/words.js';
import { mediaDir } from './shot-files.js';
import { dataDir, getProject, listProjects, projectDir, readJson, writeJson } from './storage.js';

const file = () => path.join(dataDir(), 'record.jsonl');
const offFile = () => path.join(dataDir(), 'record-off.json');
const MODE = { story: 'town', star: 'cartoon', nostalgia: 'gaming', scenes: 'scenes' };
export const modeIn = (p) => p.setup?.base || (p.mode && !p.mode.startsWith('my-') ? p.mode : null) || MODE[p.options?.kind] || 'pov';
// The same for what somebody likes and what is learned: a scene that they put together from their own files, and one that the AI models made of the same
// characters, are one kind there.
export const kindIn = (p) => { const mode = modeIn(p); return mode === 'composite' ? 'scenes' : mode; };

// ---------- Writing it down ----------
let known = null; // { from, size, events }, what was read last
function events() {
  const from = file();
  if (!fs.existsSync(from)) {
    known = { from, size: 0, events: [] };
    const all = listProjects().map(({ id }) => getProject(id)).filter(Boolean).flatMap(fromBefore);
    if (all.length) add(all);
    return known.events;
  }
  const { size } = fs.statSync(from);
  if (known?.from !== from || known.size !== size) {
    const lines = fs.readFileSync(from, 'utf8').split('\n').filter(Boolean);
    known = { from, size, events: lines.map((line) => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean) }; // a line may be cut off by a crash
  }
  return known.events;
}
function add(all) {
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.appendFileSync(file(), all.map((e) => `${JSON.stringify(e)}\n`).join(''));
  known.events.push(...all);
  known.size = fs.statSync(file()).size;
}
// Remembering must never stop the work itself.
const note = (event) => { try { events(); add([{ at: new Date().toISOString(), ...event }]); } catch (err) { console.error(`Not written down: ${err.message}`); } };

const about = (project) => ({ project: project.id, title: project.title, mode: modeIn(project), look: project.options?.look });
function aboutScene(project, sceneId) {
  if (!sceneId) return {};
  const n = (project.scenes ?? []).findIndex((s) => s.id === sceneId);
  const scene = project.scenes?.[n];
  if (!scene) return { scene: sceneId };
  const { plan } = scene;
  return {
    scene: sceneId, n: n + 1, line: scene.narration || plan?.tells || '', long: scene.durationSec,
    ...(plan && { plan: { size: plan.size, camera: plan.camera, people: plan.who.length, who: plan.who, place: plan.place, things: plan.things.map((t) => t.what), action: plan.action } }),
  };
}

// kind: 'picture', 'clip', 'sheet' (the clean picture of a character or a place), 'voice', 'script' or 'video'.
// made: { prompt, seed, model, …settings, from, seconds (it took), credits, dollars, by }
export function made(project, { kind, file: name = null, sceneId = null, ...made }) {
  const { prompt, seed, model, from, seconds, memory, credits, dollars, by, ...settings } = made;
  note({ what: 'made', kind, file: name, ...about(project), ...aboutScene(project, sceneId), prompt, seed, model, by, settings, from, took: seconds && Math.round(seconds), memory, credits, dollars });
}
// verdict: 'kept', 'wrong', or 'worse' for the new version when somebody took the old one back. files: { picture, clip, voice }, those that
// it is about. cause: why it was wrong, see repair.js.
export function said(project, sceneId, { verdict, files, mistakes, choices, note: words, cause, eyes }) {
  note({ what: 'said', verdict, files: Object.values(files).filter(Boolean), ...about(project), ...aboutScene(project, sceneId), ...(mistakes?.length && { mistakes }), ...(choices && Object.keys(choices).length && { choices }), ...(words && { note: words }), ...(cause && { step: cause.step, why: cause.why }), ...(eyes && { eyes }) });
}
// What somebody changed by hand, or asked for in their own words (wish). files: what it was about.
export function corrected(project, sceneId, { files = {}, field, was, is, wish }) {
  note({ what: 'changed', files: Object.values(files).filter(Boolean), ...about(project), ...aboutScene(project, sceneId), field, was, is, wish });
}
// The finished video, when somebody said whether they like it.
export function judged(project, { liked, why = '' }) {
  const film = (project.exports ?? []).find((x) => x.film);
  if (film && typeof liked === 'boolean') said(project, null, { verdict: liked ? 'kept' : 'wrong', files: { film: film.file }, note: why });
}

// Videos from before there was a record: what their own lists still know.
function fromBefore(project) {
  const lines = path.join(projectDir(project.id), 'recipes.jsonl');
  const films = (project.exports ?? []).filter((x) => x.film);
  const recipes = fs.existsSync(lines) ? fs.readFileSync(lines, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean) : [];
  return [
    ...recipes.map(({ file: name, kind, sceneId, prompt, seed, model, from, madeAt, measured, ...settings }) => ({ at: madeAt ?? project.createdAt, what: 'made', kind, file: name, ...about(project), ...aboutScene(project, sceneId), prompt, seed, model, settings, from, took: measured?.seconds && Math.round(measured.seconds), memory: measured?.mac?.most })),
    ...Object.entries(project.review ?? {}).filter(([, r]) => ['kept', 'wrong'].includes(r.state)).map(([id, r]) => ({ at: r.at, what: 'said', verdict: r.state, files: [r.picture, r.clip].filter(Boolean), ...about(project), ...aboutScene(project, id), mistakes: r.mistakes, choices: r.choices, note: r.note })),
    ...films.map((x) => ({ at: x.createdAt, what: 'made', kind: 'video', file: x.file, ...about(project), settings: { seconds: x.durationSec } })),
    ...(project.verdict && films.length ? [{ at: project.verdict.at, what: 'said', verdict: project.verdict.liked ? 'kept' : 'wrong', files: [films[0].file], ...about(project), note: project.verdict.why }] : []),
  ];
}

// ---------- Reading it ----------
// Everything that was made, the oldest first, each with what somebody said about it: verdict 'kept', 'wrong' or 'open'.
export function entries() {
  const [all, byFile] = [[], new Map()];
  const start = (e) => { const entry = { verdict: 'open', changes: [], ...e }; all.push(entry); for (const f of [e.file, ...(e.files ?? [])]) if (f) byFile.set(f, entry); return entry; };
  for (const e of [...events()].sort((a, b) => String(a.at).localeCompare(String(b.at)))) {
    if (e.what === 'made') start(e);
    else if (e.what === 'said') {
      const found = e.files.map((f) => byFile.get(f)).filter(Boolean);
      // The scenes that the page draws are only known by what was said about them.
      for (const entry of found.length ? new Set(found) : [start({ ...e, kind: 'scene' })]) Object.assign(entry, { verdict: e.verdict === 'kept' ? 'kept' : 'wrong', worse: e.verdict === 'worse', judgedAt: e.at, mistakes: e.mistakes, choices: e.choices, note: e.note, why: e.why });
    } else if (e.what === 'changed') {
      const found = (e.files ?? []).map((f) => byFile.get(f)).filter(Boolean);
      for (const entry of found.length ? new Set(found) : [start({ ...e, kind: 'change', files: [] })]) entry.changes.push({ at: e.at, field: e.field, was: e.was, is: e.is, wish: e.wish });
    }
  }
  return all;
}

const reasons = (e) => [...(e.mistakes ?? []).map((id) => { const { label, choices } = MISTAKES[id] ?? {}; const more = choices?.[e.choices?.[id]]; return more ? `${label}: ${more.toLowerCase()}` : label; }).filter(Boolean), ...(e.worse ? ['The one before was better'] : [])];
const textOf = (e) => [e.title, e.line, e.prompt, e.note, e.why, e.model, e.seed, e.look, e.mode, e.kind, ...reasons(e), ...e.changes.flatMap((c) => [c.wish, c.is])].filter(Boolean).join(' ').toLowerCase();
const PAGE = 30;
// The things that were made and fit, the newest first. words: all of them have to be there. verdict: 'kept', 'wrong', 'open' or 'changed'.
export function search({ words = '', verdict = '', kind = '', mode = '', from = 0 } = {}) {
  const wanted = String(words).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const found = entries().filter((e) => (!kind || e.kind === kind) && (!mode || e.mode === mode) && (!verdict || (verdict === 'changed' ? e.changes.length : e.verdict === verdict)) && (!wanted.length || (() => { const text = textOf(e); return wanted.every((w) => text.includes(w)); })()));
  const start = Math.max(0, Math.trunc(Number(from)) || 0);
  return { count: found.length, more: found.length > start + PAGE, found: found.reverse().slice(start, start + PAGE).map(show) };
}
const SETTINGS = ['width', 'height', 'steps', 'num_frames', 'seconds', 'quality', 'cfg_scale'];
function show(e) {
  const there = (name) => name && fs.existsSync(path.join(mediaDir(e.project), name));
  const url = (name) => (there(name) ? `/files/${e.project}/media/${name}` : null);
  const moments = e.kind === 'clip' && e.file ? url(`${path.parse(e.file).name}-moments.jpg`) : null;
  return {
    at: e.at, kind: e.kind, verdict: e.verdict, project: getProject(e.project) ? e.project : null, title: e.title, mode: e.mode, n: e.n ?? null, line: e.line ?? '', reasons: reasons(e), note: e.note ?? '', why: e.why ?? '',
    prompt: e.prompt ?? '', model: e.model ?? '', by: e.by ?? '', seed: e.seed ?? null, settings: Object.fromEntries(SETTINGS.filter((k) => e.settings?.[k] !== undefined).map((k) => [k, e.settings[k]])),
    from: (e.from ?? []).filter(Boolean).map((f) => url(f)).filter(Boolean), copied: (e.from ?? []).length, took: e.took ?? null, memory: e.memory ?? null, credits: e.credits ?? null, dollars: e.dollars ?? null,
    picture: ['picture', 'sheet'].includes(e.kind) ? url(e.file) : null, moments, clip: e.kind === 'clip' ? url(e.file) : null, changes: e.changes,
  };
}
export function totals() {
  const all = entries();
  const sum = (key) => all.reduce((n, e) => n + (e[key] || 0), 0);
  const made = all.filter((e) => ['picture', 'clip'].includes(e.kind));
  return { all: all.length, made: made.length, kept: made.filter((e) => e.verdict === 'kept').length, wrong: made.filter((e) => e.verdict === 'wrong').length, took: sum('took'), credits: sum('credits'), dollars: Math.round(sum('dollars') * 100) / 100 };
}

// How often the second pair of eyes was right, see src/eyes.js: { twice: { right, false, missed, clean }, look: … }. Whoever changes their mind
// about a scene counts once.
export function eyesSoFar() {
  const last = new Map();
  for (const e of events()) if (e.what === 'said' && e.eyes) last.set(e.eyes.of, e.eyes);
  const count = {};
  for (const { of, ...eyes } of last.values()) for (const [kind, how] of Object.entries(eyes)) { const c = (count[kind] ??= { right: 0, false: 0, missed: 0, clean: 0 }); c[how] += 1; }
  return count;
}

// ---------- What can be learned by counting ----------
const CAMERA = { follow: 'a camera that moves along with somebody', 'push in': 'a camera that moves closer', 'pull back': 'a camera that moves back', 'pan left': 'a camera that turns to the side', 'pan right': 'a camera that turns to the side', 'tilt up': 'a camera that tilts', 'tilt down': 'a camera that tilts' };
// What a scene had that others didn't: { id: words for it }.
function traitsOf(e) {
  const { plan } = e;
  const names = new Set([...(plan?.who ?? []), plan?.place ?? ''].flatMap((n) => [...content(n)]));
  const text = plan ? [plan.action, ...plan.things].join(' ') : '';
  const asWritten = Object.fromEntries(wordsIn(text).map((w) => [[...content(w)][0], w.toLowerCase()]));
  return {
    ...(plan?.camera && CAMERA[plan.camera] && { [`camera ${CAMERA[plan.camera]}`]: CAMERA[plan.camera] }),
    ...(plan?.people > 1 && { people: 'two or more characters at once' }),
    ...(plan?.things.length > 2 && { things: 'three or more objects' }),
    ...(e.long >= 5 && { long: 'five seconds or more in one scene' }),
    ...Object.fromEntries(risksOf(plan?.action ?? '').map((why) => [`risk ${why}`, why])),
    ...Object.fromEntries([...content(text)].filter((w) => !names.has(w)).map((w) => [`word ${w}`, `"${asWritten[w] ?? w}"`])),
  };
}
const SEEN = new Set(Object.keys(MISTAKES).filter((id) => ['picture', 'clip'].includes(MISTAKES[id].again)));
const LEAST = { judged: 4, wrong: 3, share: 0.6, more: 0.25, setting: 6 }; // before the app says that something goes wrong again and again
const WISHES = {
  closer: ['You often ask to come closer.', 'This person likes to be close: choose "medium" or "close", and "wide" at most once.'],
  further: ['You often ask to go further away.', 'This person likes to see more of the place: choose "wide" or "medium", and "close" at most once.'],
  livelier: ['You often ask for a livelier voice.', 'The narrator sounds lively and excited more often than calm.'],
  calmer: ['You often ask for a calmer voice.', 'The narrator sounds calm and warm more often than excited.'],
  slower: ['You often ask for a slower voice.', 'The narrator takes time, so the lines are short.'],
  quiet: ['You often ask for a quiet voice.', 'The narrator is quiet, almost whispering, in the important lines.'],
};
// Settings that came out right clearly more often than another one. The app only says so, because sharper takes longer.
const SETTING = { picture: ({ width, height, steps }) => width && steps && `Pictures of ${width}x${height} in ${steps} steps`, clip: ({ width, height }) => width && `Clips of ${width}x${height}` };
function betterSettings(scenes) {
  return Object.entries(SETTING).flatMap(([kind, of]) => {
    const count = new Map();
    for (const e of scenes) {
      const name = e.kind === kind && of(e.settings ?? {});
      if (!name) continue;
      const c = count.get(name) ?? { name, all: 0, right: 0 };
      c.all += 1;
      if (e.verdict === 'kept') c.right += 1;
      count.set(name, c);
    }
    const [best, ...others] = [...count.values()].filter((c) => c.all >= LEAST.setting).sort((a, b) => b.right / b.all - a.right / a.all);
    const other = others.at(-1);
    if (!other || best.right / best.all - other.right / other.all < LEAST.more) return [];
    return [{ id: `better ${best.name}`, for: 'you', text: `${best.name} came out right ${best.right} of ${best.all} times. ${other.name} did ${other.right} of ${other.all} times.`, does: 'Nothing changes by itself. You can choose it for your next video.' }];
  });
}
// [{ id, text, does, on, for }]: what the app noticed in the videos of one kind, and what it does about it. for: 'story' or 'scenes', who has to
// know, or 'you' for what only a person decides. Each of them can be switched off.
export function noticed(mode) {
  const off = readJson(offFile(), []);
  const scenes = entries().filter((e) => e.mode === mode && ['picture', 'clip', 'scene'].includes(e.kind) && ['kept', 'wrong'].includes(e.verdict));
  const said = scenes.filter((e) => e.verdict === 'wrong');
  // Every try at a scene counts once, by its clip when there is one.
  const tries = [...new Map(scenes.filter((e) => e.verdict === 'kept' || e.worse || (e.mistakes ?? []).some((id) => SEEN.has(id)) || (!e.mistakes?.length && e.note)).map((e) => [`${e.scene} ${e.judgedAt}`, e])).values()];
  const wrong = tries.filter((e) => e.verdict === 'wrong').length;
  const count = new Map();
  tries.forEach((e, i) => {
    for (const [id, words] of Object.entries(traitsOf(e))) {
      const c = count.get(id) ?? { ids: [id], words: [words], all: 0, wrong: 0, where: '' };
      c.all += 1;
      c.where += `${i} `;
      if (e.verdict === 'wrong') c.wrong += 1;
      count.set(id, c);
    }
  });
  // What was always there together can't be told apart.
  const apart = new Map();
  for (const c of count.values()) {
    const twin = apart.get(c.where);
    if (twin) { twin.ids.push(...c.ids); twin.words.push(...c.words); } else apart.set(c.where, c);
  }
  const bad = [...apart.values()].filter((c) => {
    const rest = tries.length - c.all;
    return c.all >= LEAST.judged && c.wrong >= LEAST.wrong && c.wrong / c.all >= LEAST.share && rest >= 3 && c.wrong / c.all - (wrong - c.wrong) / rest >= LEAST.more;
  }).sort((a, b) => b.wrong / b.all - a.wrong / a.all || b.all - a.all).slice(0, 6).map((c) => ({ ...c, id: c.ids.sort().join(', '), words: list(c.words.slice(0, 4)) }));
  const chosen = [...new Map(said.map((e) => [`${e.scene} ${e.judgedAt}`, e])).values()].flatMap((e) => Object.values(e.choices ?? {}));
  const wishes = Object.keys(WISHES).map((choice) => ({ choice, times: chosen.filter((c) => c === choice).length })).filter((w) => w.times >= 3);
  return [
    ...betterSettings(scenes),
    ...bad.map((c) => ({ id: `avoid ${c.id}`, for: 'scenes', text: `Scenes with ${c.words} came out wrong ${c.wrong} of ${c.all} times. All others did ${wrong - c.wrong} of ${tries.length - c.all} times.`, does: 'New stories plan around it when they can.', tells: `${c.words} (wrong ${c.wrong} of ${c.all} times)` })),
    ...wishes.map(({ choice, times }) => ({ id: `wish ${choice}`, for: ['closer', 'further'].includes(choice) ? 'scenes' : 'story', text: `${WISHES[choice][0]} That was ${times} times.`, does: 'New videos begin that way.', tells: WISHES[choice][1] })),
  ].map((l) => ({ ...l, on: !off.includes(`${mode} ${l.id}`) }));
}
export function switchNoticed(mode, id, on) {
  const off = readJson(offFile(), []).filter((x) => x !== `${mode} ${id}`);
  writeJson(offFile(), on ? off : [...off, `${mode} ${id}`]);
}
// The same as lines for the writer. who: 'story' or 'scenes'.
export function toldTo(who, mode) {
  let all = [];
  try { all = noticed(mode).filter((l) => l.on && l.for === who); } catch (err) { console.error(err); }
  const avoid = all.filter((l) => l.id.startsWith('avoid '));
  return [
    ...(avoid.length ? [`Earlier scenes with these came out wrong again and again, so plan around them unless the line needs them: ${avoid.map((l) => l.tells).join('; ')}.`] : []),
    ...all.filter((l) => !avoid.includes(l)).map((l) => sentence(l.tells)),
  ];
}
