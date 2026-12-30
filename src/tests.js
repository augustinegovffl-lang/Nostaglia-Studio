// Three short tests, one for each of three kinds of video. Each is made in the new way and shown next to the beginning of the
// video that somebody made before. One button makes what may be made now, one after the other, and measures the time, the memory and the
// credits on the way. The next test waits until somebody has looked at the one before or wants exactly that one, and nothing here ever says
// by itself that a result is good.
import fs from 'node:fs';
import path from 'node:path';
import { inWords } from '../public/review-words.js';
import { filmProblems, measure } from './checks.js';
import { canLook, hintsOf, unseen } from './eyes.js';
import { quiet, videoCodec } from './film.js';
import { watchMemory } from './memory.js';
import { startIn, withSetup } from './modes.js';
import { describeTake, inOneTake, wayOf } from './one-take.js';
import { READY_PLANS } from './production/ready.js';
import { readyScenes } from './ready-stories.js';
import { activeRun, listRuns, restEyes, startRun, stopRun } from './runs.js';
import { chooseSize, provedSizes, sizesHere } from './sizes.js';
import * as store from './storage.js';
import { fingerprint, sanitizeOptions, sanitizeScenes } from './storyboard.js';
import { episodeSettings } from './town-episode.js';
import { FFMPEG, run } from './video.js';
import { kindOf, voiceFor } from './voices.js';

const fail = (status, message) => Object.assign(new Error(message), { status });
const FILE = () => path.join(store.dataDir(), 'tests.json');
export const testsDir = () => path.join(store.dataDir(), 'tests');
const LONG = 8; // seconds
// Where a test ends in a film that goes on: with the scene that ends nearest to these 8 seconds, because nobody can judge half a sentence.
// ends: where every scene of it ends. In a film from before that was written down, it is 8 seconds.
export const endOfTest = (ends) => ends.filter((t) => Math.abs(t - LONG) <= 3).sort((a, b) => Math.abs(a - LONG) - Math.abs(b - LONG))[0] ?? LONG;
const saved = () => store.readJson(FILE(), {});
const save = (id, change) => { const all = saved(); store.writeJson(FILE(), { ...all, [id]: { ...all[id], ...change } }); };
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });

// ---------- What is tested ----------
const MOON = 'the moon has to be switched on by hand, and today it is your turn';
const CAT = 'A claymation short about a nervous cat on his first day as a delivery driver';
// waits: the test that somebody has to look at first.
export const TESTS = {
  town: { name: 'In This Town', about: 'The first seconds of the new moon story, with the new voice.', weak: ['Whether the voice sounds like a person is only for your ears.'] },
  gaming: {
    name: 'Cinematic Gaming Nostalgia', about: 'The first seconds of your film, filmed part by part from your picture.',
    weak: ['How he moves is up to the video model. If something looks wrong, film that part again under your video.'],
  },
  cartoon: {
    name: 'Cartoon Shorts', about: 'The cat\'s first day once more, from the same idea, but with a story that goes somewhere.', waits: 'gaming',
    weak: ['Whether it makes you want to see the rest is for you to say.', 'Glass that slides and falls is hard for the video model.'],
  },
};
// What else the button does on the way.
const EXTRA = { eyes: { name: 'What Gemma sees' }, sizes: { name: 'How sharp this Mac can film' } };
const ORDER = ['town', 'gaming', 'cartoon', 'eyes', 'sizes'];

// The oldest finished video of a project is from before.
const oldest = (project, is) => (project?.exports ?? []).filter((x) => is(x) && fs.existsSync(path.join(store.projectDir(project.id), 'exports', x.file))).at(-1);
const projects = () => store.listProjects().map((p) => store.getProject(p.id)).filter(Boolean);
// The one that was made before all others. The list has whatever was changed last at the top.
const madeFirst = (all) => [...all].sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))[0];
const aboutCat = (p) => p.mode === 'cartoon' && /\bcat\b/i.test(p.idea ?? '');

// ---------- Making one ----------
let now = null; // { ids, id, step, secondsLeft, stopping, works: the video that is worked on for a test }

const stopped = () => Object.assign(new Error('It was stopped.'), { stopped: true });
// Something else may still be going on with a video, such as an older clip that is being made smooth, or what somebody started just before.
async function over(projectId) {
  while (activeRun(projectId)) {
    if (now.stopping) throw stopped();
    Object.assign(now, { step: 'Finishing what was started before', secondsLeft: null });
    await pause(400);
  }
}
// Has a video worked on, and waits until that is over.
async function work(projectId, job) {
  await over(projectId);
  startRun(projectId, job);
  now.works = projectId;
  for (;;) {
    const mine = listRuns().find((r) => r.projectId === projectId);
    if (now.stopping || mine?.status === 'stopped') throw stopped();
    if (mine?.status === 'failed') throw new Error(mine.error);
    if (!mine || mine.status === 'done') { now.works = null; return; }
    Object.assign(now, { step: mine.step, secondsLeft: mine.secondsLeft });
    await pause(400);
  }
}
// seconds: only so much of it, from the beginning. The whole film when left out.
async function cut(file, name, seconds = null) {
  fs.mkdirSync(testsDir(), { recursive: true });
  const target = path.join(testsDir(), name);
  await run(FFMPEG(), [...quiet, '-i', file, ...(seconds ? ['-t', seconds.toFixed(3)] : []), '-map', '0:v:0', '-map', '0:a:0?', ...await videoCodec(), '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', target], { timeoutMs: 300000 });
  return name;
}
const exportOf = (project, x) => path.join(store.projectDir(project.id), 'exports', x.file);
// The same seconds of a video from before.
const cutBefore = (project, x, name) => cut(exportOf(project, x), name, endOfTest([...(x.starts ?? []).slice(1).map((s) => s.at), ...(x.durationSec ? [x.durationSec] : [])]));
// The finished test: the file, and what can be measured in it. seconds: as above.
async function result(file, name, { speaks, seconds = null }) {
  const after = await cut(file, name, seconds);
  const seen = await measure(path.join(testsDir(), after));
  // It is only the beginning of a film, so only what is wrong inside of these seconds counts.
  const problems = filmProblems(seen, { speaks, alone: !speaks }).filter((p) => !['short', 'small'].includes(p.what)).map(inWords);
  return { after, length: seen.seconds, width: seen.width, height: seen.height, problems };
}

function townProject() {
  const id = saved().town?.project;
  const scenes = sanitizeScenes(readyScenes(MOON).slice(0, 3));
  const old = id && store.getProject(id);
  if (old && old.scenes.map((s) => s.narration).join() === scenes.map((s) => s.narration).join()) return old;
  const start = startIn({ mode: 'town', options: { look: 'town' } }); // drawn by the film engine, like every story in this town
  const options = withSetup(sanitizeOptions(start.options), start.setup);
  if (options.voice === 'first') options.voice = voiceFor(kindOf({ options, setup: start.setup }));
  const project = store.saveProject({
    id: store.newId(), title: 'Test 1: In This Town, the first three scenes', idea: `In this town, ${MOON}`, options, scenes, cast: {}, mode: start.mode, episode: start.episode ?? episodeSettings().mine, exports: [], createdAt: new Date().toISOString(),
  });
  save('town', { project: project.id });
  return project;
}
async function makeTown() {
  const { id, voiceCredits: before = 0 } = townProject();
  const was = projects().find((p) => p.id !== id && /^in this town, the moon has to be switched on by hand/i.test(p.scenes[0]?.narration ?? '') && oldest(p, (x) => x.film));
  if (was) save('town', { before: await cutBefore(was, oldest(was, (x) => x.film), 'town-before.mp4') });
  await work(id, { kind: 'video' });
  const project = store.getProject(id);
  const film = project.exports.find((x) => x.film && !x.preview);
  return { ...await result(exportOf(project, film), 'town-after.mp4', { speaks: true }), credits: (project.voiceCredits ?? 0) - before, voice: film.voice ?? null, notes: film.warnings ?? [] };
}

const gamingProject = () => projects().find((p) => p.options?.kind === 'nostalgia' && inOneTake(p) && describeTake(p));
async function makeGaming() {
  const { id } = gamingProject() ?? {};
  if (!id) throw new Error('There is no gaming video with a first picture on this Mac yet. Make one under "New video" first.');
  const look = () => store.getProject(id);
  save('gaming', { project: id });
  const was = oldest(look(), (x) => x.film && !x.take);
  if (was) save('gaming', { before: await cutBefore(look(), was, 'gaming-before.mp4') });
  // What was filmed before the test does not count for its numbers.
  await over(id);
  const versionsOf = (part) => look().oneTake?.parts?.[part.id]?.versions ?? [];
  const old = new Set(describeTake(look()).parts.flatMap(versionsOf).map((v) => v.file));
  const triesOf = (part) => versionsOf(part).filter((v) => !old.has(v.file));
  // The first two parts are 10 seconds. What was filmed already is not filmed again, unless the hero wears the wrong clothes in it, or
  // somebody saw both of them and was not happy.
  const firstTwo = () => describeTake(look()).parts.slice(0, 2);
  const needed = (p) => !p.clip || p.undressed;
  if (saved().gaming.anew === true) save('gaming', { anew: firstTwo().some(needed) ? [] : firstTwo().map((p) => p.id) });
  const missing = async () => { await over(id); return firstTwo().find((p) => needed(p) || saved().gaming.anew?.includes(p.id)); };
  const filmed = [];
  for (let part; (part = await missing());) {
    if (filmed.includes(part.id)) throw new Error('One part could not be filmed.');
    filmed.push(part.id);
    await work(id, { kind: 'take', sceneId: part.id, only: true });
    save('gaming', { anew: (saved().gaming.anew || []).filter((p) => p !== part.id) });
    // The next part would only go on with what is wrong, so a person decides first.
    const { note } = describeTake(look()).parts.find((p) => p.id === part.id);
    if (note) throw Object.assign(new Error(`The part "${part.title}" is not right after ${triesOf(part).length} tries. ${note} Look at it under your video. You can film it again there, or go on with it as it is.`), { doubt: true });
  }
  if (!describeTake(look()).film) await work(id, { kind: 'take', sceneId: 'join' });
  const project = look();
  const { film, parts } = describeTake(project);
  const made = await result(path.join(store.projectDir(id), 'media', film.url.split('/').pop()), 'gaming-after.mp4', { speaks: false, seconds: LONG });
  const versions = parts.slice(0, 2).map(triesOf);
  const measured = versions.flat().map((v) => v.made?.measured).filter(Boolean);
  return {
    ...made, way: wayOf(project), notes: parts.slice(0, 2).flatMap((p) => [p.note, p.unchecked && 'The app could not check the clothes in the first part, so look at them closely.']).filter(Boolean), tries: versions.map((v) => v.length),
    filming: Math.round(measured.reduce((n, m) => n + m.seconds, 0)), ...(measured.some((m) => m.mac) && { filmingMac: measured.map((m) => m.mac).filter(Boolean).sort((a, b) => b.most - a.most)[0] }),
    clip: ((v) => `${v?.width}x${v?.height}`)(versionsOf(parts[1]).at(-1).made), earlier: !filmed.length,
  };
}

// An update can tell the story of the cat better. Then a test from before that has another story, and is made anew. telling: the one of the
// video that is worked on. told: the one of the finished test.
const catStory = () => fingerprint(READY_PLANS.find((p) => p.idea === CAT));
async function cartoonProject() {
  const { project: id, anew, telling } = saved().cartoon ?? {};
  if (id && !anew && telling === catStory() && store.getProject(id)?.scenes.length) return id;
  const start = startIn({ mode: 'cartoon', options: { look: 'clay' } });
  const options = withSetup(sanitizeOptions(start.options), start.setup);
  if (options.voice === 'first') options.voice = voiceFor(kindOf({ options, setup: start.setup }));
  const title = 'Test 3: Cartoon Shorts, the first three scenes';
  const project = store.saveProject({ id: store.newId(), title, idea: CAT, options, setup: start.setup, scenes: [], cast: {}, mode: start.mode, exports: [], createdAt: new Date().toISOString() });
  // The story goes through every stage like any other. The first three scenes of it are the test.
  await work(project.id, { kind: 'write' });
  const written = store.getProject(project.id);
  store.saveProject({ ...written, title, notice: null, scenes: written.scenes.slice(0, 3) });
  save('cartoon', { project: project.id, anew: false, telling: catStory() });
  return project.id;
}
async function makeCartoon() {
  const id = await cartoonProject();
  const { voiceCredits: before = 0 } = store.getProject(id);
  const others = projects().filter((p) => p.id !== id && p.mode === 'cartoon' && oldest(p, (x) => x.film));
  const was = madeFirst(others.filter(aboutCat)) ?? madeFirst(others);
  if (was) save('cartoon', { before: await cutBefore(was, oldest(was, (x) => x.film), 'cartoon-before.mp4') });
  await work(id, { kind: 'video' });
  const project = store.getProject(id);
  const film = project.exports.find((x) => x.film && !x.preview);
  return { ...await result(exportOf(project, film), 'cartoon-after.mp4', { speaks: true }), told: catStory(), credits: (project.voiceCredits ?? 0) - before, voice: film.voice ?? null, notes: film.warnings ?? [] };
}

// Gemma goes through the scenes of an older video, best of all the one with the cat, whose mistakes are known.
const LOOKS_AT = 8; // scenes
const forEyes = () => { const all = projects().filter((p) => unseen(p).length); return madeFirst(all.filter(aboutCat)) ?? madeFirst(all); };
async function lookHere() {
  const project = forEyes();
  if (!project) throw new Error('There is no video with filmed scenes on this Mac yet that Gemma has not seen.');
  const files = new Set(unseen(project).slice(0, LOOKS_AT).map((s) => s.scene.id));
  await work(project.id, { kind: 'look', count: LOOKS_AT });
  const now = store.getProject(project.id);
  return { project: now.id, title: now.title, looked: files.size, hints: now.scenes.flatMap((s, i) => (files.has(s.id) ? hintsOf(now, s) ?? [] : []).map(({ text }) => ({ n: i + 1, text }))) };
}

async function measureHere() {
  const project = gamingProject() ?? projects().find((p) => Object.values(p.media ?? {}).some((m) => m.pictures?.length));
  if (!project) throw new Error('There is no picture on this Mac yet that could be filmed.');
  await work(project.id, { kind: 'sizes' });
  return {};
}

const MAKE = { town: makeTown, gaming: makeGaming, cartoon: makeCartoon, eyes: lookHere, sizes: measureHere };

// ---------- The button ----------
// An update can change how a film in one take or the story of the cat is told, and then a test from before it doesn't show the film any more.
function isOld(id) {
  const { at, way = 'comes', told, verdict } = saved()[id] ?? {};
  if (id === 'cartoon') return !!at && verdict !== 'better' && told !== catStory();
  const project = id === 'gaming' && at && gamingProject();
  return !!project && wayOf(project) !== way;
}
const isMade = (id) => (id === 'sizes' ? !!sizesHere().at : !!saved()[id]?.at && !isOld(id));
// What the button would make now: everything that is missing and may be made.
// A test that waits is made after somebody said what they think of the one before, whatever that is.
const waitsFor = (id) => (TESTS[id]?.waits && !saved()[TESTS[id].waits]?.verdict ? TESTS[id].waits : null);
// Without the free writer or a video with scenes there is nothing for Gemma to look at.
export const toMake = () => ORDER.filter((id) => !isMade(id) && !waitsFor(id) && (id !== 'eyes' || (canLook() && forEyes())));

export function startTests(only = null) {
  if (now?.id) throw fail(409, 'The tests are being made already.');
  const ids = only ? [only].filter((id) => Object.hasOwn(MAKE, id)) : toMake(); // whoever asks for one by itself doesn't have to look at another first
  if (!ids.length) throw fail(409, 'Every test is made.');
  now = { ids, id: ids[0], step: 'Getting ready', secondsLeft: null, stopping: false };
  makeAll(ids).catch(console.error);
  return describeTests();
}
export function stopTests() {
  if (!now?.id) return;
  now.stopping = true;
  now.step = 'Stopping';
  // What somebody started before the tests goes on.
  if (now.works && activeRun(now.works)) stopRun(now.works);
}
// Made again, a test stands next to what somebody saw last time, and not next to the old video. Nothing that they were not happy with is
// used again, unless this round only goes on where it stopped with an error.
function lastTime(id) {
  const { after, verdict, error } = saved()[id] ?? {};
  if (!TESTS[id] || (verdict !== 'worse' && !isOld(id)) || !after || !fs.existsSync(path.join(testsDir(), after))) return null;
  if (!error && !isOld(id)) save(id, { anew: true });
  const last = `${id}-last.mp4`;
  fs.copyFileSync(path.join(testsDir(), after), path.join(testsDir(), last));
  return last;
}
async function makeAll(ids) {
  try {
    await restEyes(true);
    for (const id of ids) {
      if (now.stopping) return;
      Object.assign(now, { id, step: 'Getting ready', secondsLeft: null });
      const watch = watchMemory();
      const began = Date.now();
      try {
        const last = lastTime(id);
        const made = await MAKE[id]();
        save(id, { ...made, again: !!last, ...(last && { before: last }), error: null, doubt: false, took: Math.round((Date.now() - began) / 1000), mac: await watch(), at: new Date().toISOString(), verdict: null });
      } catch (err) {
        await watch();
        if (err.stopped) return;
        if (!err.doubt) console.error(err);
        save(id, { error: err.message, doubt: !!err.doubt });
      }
    }
  } finally {
    now = null;
    restEyes(false);
  }
}

// ---------- What somebody thinks of it ----------
export function judgeTest(id, { verdict, note = '' }) {
  if (!Object.hasOwn(TESTS, id) || !saved()[id]?.after) throw fail(404, 'This test is not made yet.');
  if (!['better', 'worse', null].includes(verdict)) throw fail(400, 'Say whether it is better.');
  save(id, { verdict, note: String(note).replace(/\s+/g, ' ').trim().slice(0, 500) });
  return describeTests();
}
export const useSize = (quality) => { chooseSize(quality); return describeTests(); };

// Everything the window shows.
export function describeTests() {
  const all = saved();
  const url = (file) => (file && fs.existsSync(path.join(testsDir(), file)) ? `/files/tests/${file}` : null);
  const next = toMake();
  return {
    running: now?.id ? { id: now.id, name: (TESTS[now.id] ?? EXTRA[now.id]).name, step: now.step, secondsLeft: now.secondsLeft, n: now.ids.indexOf(now.id) + 1, of: now.ids.length } : null,
    next, // what the button makes
    tests: Object.entries(TESTS).map(([id, { name, about, weak }], i) => {
      const { project, before, after, ...t } = all[id] ?? {};
      return { id, n: i + 1, name, about, weak, before: url(before), after: url(after), project: project && store.getProject(project) ? project : null, waits: waitsFor(id) && TESTS[waitsFor(id)].name, old: isOld(id), ...t };
    }),
    eyes: all.eyes ? { ...all.eyes, project: store.getProject(all.eyes.project ?? '') ? all.eyes.project : null } : null,
    sizes: { ...sizesHere(), sizes: sizesHere().sizes?.map((s) => ({ ...s, url: url(s.file) })), can: provedSizes(), error: all.sizes?.error ?? null },
  };
}
