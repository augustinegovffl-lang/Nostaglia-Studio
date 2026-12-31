// Puts together what is heard in scenes of somebody's own files, see public/composite/sound.js: recordings of the place, the viewer's own steps,
// an engine that comes closer and goes by, and the sound of the film in the background. Nothing in it is made by an AI model.
import fs from 'node:fs';
import path from 'node:path';
import { isSilent, soundsOf, wordsOf } from '../../public/composite/sound.js';
import { cleanScene, planOf } from '../../public/composite/plan.js';
import { around } from '../around.js';
import { decode, library, RATE, SOUNDS, writeWav } from '../mix.js';
import { layRecordings } from '../recorded.js';
import { mediaDir } from '../shot-files.js';
import { kitDir } from '../shelf.js';
import { dataDir, projectDir } from '../storage.js';
import { fingerprint } from '../storyboard.js';
import { FFMPEG, run } from '../video.js';

const FADE = 0.12; // seconds in which an engine comes and goes
const smooth = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
let kept = null;
const known = () => (kept ??= library());

// Everything that is heard in one scene, as numbers. Recordings that the app doesn't have are left out. plan: of that scene, when somebody has it already.
export function heardIn(project, scene, plan = null) {
  const c = cleanScene(scene.composite);
  const back = project.kit?.[c.background.asset];
  const all = known();
  const sounds = soundsOf(plan ?? planOf(project, c), { words: wordsOf(back), talks: !!c.you?.does.some((d) => d.what === 'say' && d.seconds) });
  const goesOn = (h) => all[h.name]?.kind === 'loop';
  return { ...sounds, ...(c.fade && { fade: c.fade }), loops: [...sounds.loops.filter((l) => all[l.name]), ...sounds.hits.filter(goesOn).map(({ name, at, gain, to = c.seconds }) => ({ name, at, to: Math.max(at + 0.3, Math.min(to, c.seconds)), gain, wide: false }))], hits: sounds.hits.filter((h) => all[h.name] && !goesOn(h)), moving: sounds.moving.filter((m) => all[m.name] || m.asset).map((m) => (m.asset ? { ...m, file: project.kit?.[m.asset]?.original[0].file } : m)), ...(sounds.film && { film: { ...sounds.film, file: back?.original[0].file, asset: back?.id } }) };
}
// Every page that is open asks for it again and again, for every scene of the film, and it takes a moment to work out all that the viewer does in one. So the last
// answers are kept, by everything that they come from: the scene as it is set, and what the app knows about its files.
const answers = new Map();
const MOST_ANSWERS = 200;
export function soundKey(project, scene) {
  const c = scene.composite;
  const asked = fingerprint(project.id, c, [c.background?.asset, ...(c.things ?? []).map((t) => t.asset)].map((id) => project.kit?.[id] ?? null));
  let key = answers.get(asked);
  if (key === undefined) { const s = heardIn(project, scene); key = isSilent(s) ? null : fingerprint('sound 1', s, c.seconds); }
  answers.delete(asked); // the ones that were asked for last stay
  answers.set(asked, key);
  if (answers.size > MOST_ANSWERS) answers.delete(answers.keys().next().value);
  return key;
}

// An old engine never runs quite evenly, so nobody hears that its recording is a short one. t: seconds of the film, so it goes on in the next scene.
const uneven = (t) => 1 + 0.012 * Math.sin(1.9 * t + 0.7) + 0.008 * Math.sin(4.7 * t);
// Something that moves through the scene, for both ears. Its engine turns faster and slower along the way.
async function goesBy({ name, file, from, to, way, once = false, skip = 0 }) {
  const x = await decode(file);
  const n = Math.round((to - from) * RATE);
  const out = new Float32Array(n);
  let p = skip * RATE;
  let k = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / RATE;
    while (k < way.length - 2 && way[k + 1].at <= t) k += 1;
    const [a, b] = [way[k], way[k + 1] ?? way[k]];
    const w = b.at > a.at ? Math.min(1, Math.max(0, (t - a.at) / (b.at - a.at))) : 0;
    const at = Math.floor(p);
    if (once && at >= x.length - 1) break;
    const edge = Math.min(once ? 1 : smooth(t / FADE), smooth((to - from - t) / FADE));
    out[i] = (x[at % x.length] * (1 - (p - at)) + x[(at + 1) % x.length] * (p - at)) * (a.much + (b.much - a.much) * w) * edge;
    p += (a.rate + (b.rate - a.rate) * w) * (name === 'engine' ? uneven(from + t) : 1);
  }
  return around(out, { path: way });
}
// The sound of a film in the background, from the moment on at which it begins, and as fast as it is shown.
async function ofFilm(file, { from, speed, loop }, seconds) {
  const x = await decode(file, { channels: 2 });
  const long = x.length / 2;
  const n = Math.round(seconds * RATE);
  const sides = [new Float32Array(n), new Float32Array(n)];
  if (long < 2) return sides;
  for (let i = 0; i < n; i += 1) {
    let p = from * RATE + i * speed;
    if (p >= long - 1) { if (loop === 'once') break; p %= long - 1; }
    const k = Math.floor(p);
    for (const c of [0, 1]) sides[c][i] = x[k * 2 + c] * (k + 1 - p) + x[(k + 1) * 2 + c] * (p - k);
  }
  return sides;
}

// Everything that is heard in one or several scenes, one after the other, in seconds of all of them together. Where the same wind blows in two of them, it goes on
// without a gap. last: how long the last scene stays, when its words need longer than it.
export function heardInAll(project, scenes, { last = 0 } = {}) {
  const [loops, hits, films, inside, fades, moving] = [[], [], [], [], [], []];
  let begins = 0;
  for (const scene of scenes) {
    const seconds = Math.max(scene.composite.seconds, scene === scenes.at(-1) ? last : 0);
    const s = heardIn(project, scene);
    for (const l of s.loops) {
      const [at, to] = [begins + (l.at ?? 0), begins + (l.to ?? seconds)];
      const before = l.at === undefined && loops.find((x) => x.name === l.name && x.gain === l.gain && Math.abs(x.to - at) < 1e-6);
      if (before) before.to = to; else loops.push({ ...l, at, to });
    }
    for (const h of s.hits) hits.push({ ...h, at: begins + h.at, ...(h.back && { back: { ...h.back, from: begins + h.back.from, to: begins + h.back.to } }) });
    // An engine that still runs in the next scene is one sound, without a gap where the two meet.
    for (const m of s.moving) {
      const at = begins + m.from;
      const before = !m.once && !m.asset && m.from < 0.01 && moving.find((x) => x.id === m.id && x.name === m.name && x.gain === m.gain && Math.abs(x.to - at) < 0.02);
      if (!before) { moving.push({ ...m, from: at, to: begins + m.to }); continue; }
      const late = at - before.from;
      before.way = [...before.way.filter((w) => w.at < late), ...m.way.map((w) => ({ ...w, at: w.at + late }))];
      before.to = begins + m.to;
    }
    inside.push(...(s.inside ?? [[0, 1]]).map(([t, much]) => [begins + t, much]));
    if (s.film) films.push({ ...s.film, at: begins, seconds });
    // It gets dark, and quiet with it.
    if (s.fade?.in) fades.push({ from: begins, to: begins + s.fade.in, comes: true });
    if (s.fade?.out) fades.push({ from: begins + seconds - s.fade.out, to: begins + seconds });
    begins += seconds;
  }
  return { seconds: begins, loops, hits, moving, films, fades, ...(inside.some(([, much]) => much < 1) && { inside }) };
}
export const nameOf = (m) => (m.asset ? 'own' : m.name); // what drives and has a sound of its own, which somebody has brought along
// One of those that move, for both ears.
export const movingBy = (project, m) => goesBy({ ...m, file: m.asset ? path.join(kitDir(projectDir(project.id), m.asset), m.file) : path.join(SOUNDS, known()[m.name].file) });

// The same as one file. voice: { file, at } what the viewer says in it. Gives { file, seconds, laid } or null when there is nothing to hear. laid: [its name, second]
// of every single sound and of everything that drives. A finished film keeps that, because a newer version of the app may lay more of them, see soundsIn in
// src/inspect/sounding.js.
export async function layScenes(project, scenes, target, { voice = null, last = 0 } = {}) {
  const { seconds, moving, films, ...rest } = heardInAll(project, scenes, { last });
  const ready = [];
  for (const f of films) ready.push({ sides: await ofFilm(path.join(kitDir(projectDir(project.id), f.asset), f.file), f, f.seconds), at: f.at, gain: f.gain });
  for (const m of moving) ready.push({ sides: await movingBy(project, m), at: m.from, gain: m.gain });
  if (voice) ready.push({ sides: around(await decode(voice.file), { me: true }), at: voice.at, gain: 3, near: true });
  if (!rest.loops.length && !rest.hits.length && !ready.length) return null;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  await layRecordings({ seconds, ...rest, ready, target });
  return { file: target, seconds, laid: [...rest.hits.map((h) => [h.name, h.at]), ...moving.map((m) => [nameOf(m), m.from])].map(([name, at]) => [name, Math.round(at * 100) / 100]) };
}
// Puts it under a clip. The pictures stay exactly as they are, all of them: with "-shortest" the last one was missing wherever a scene doesn't last for a whole
// number of them, and where two scenes meet nothing moved for a moment.
export async function putUnder(clip, sound, target) {
  await run(FFMPEG(), ['-y', '-hide_banner', '-loglevel', 'error', '-i', clip, ...(sound ? ['-i', sound] : []), '-map', '0:v', ...(sound ? ['-map', '1:a', '-c:a', 'aac', '-b:a', '256k'] : ['-an']), '-c:v', 'copy', '-movflags', '+faststart', target], { timeoutMs: 600000 });
  return target;
}
// The same for the page, which plays it while it shows the scene. It is made once, and stays for as long as nothing in it changes.
const making = new Map(); // file -> the promise of it
const LAST = 12; // so many of them stay
// said: the file with the words of the viewer, once a voice has said them. In a finished video they come in at the end, see joinFilm in src/film.js.
export async function listenTo(project, scene, said = null) {
  const voice = said && { file: path.join(mediaDir(project.id), said), at: scene.sayAt ?? 0.5 };
  const alone = soundKey(project, scene);
  const key = voice ? fingerprint(alone, said, voice.at) : alone;
  const { place } = heardIn(project, scene);
  if (!key) return { url: null, place, seconds: 0 };
  const file = `sound-${key}.wav`;
  const target = path.join(mediaDir(project.id), file);
  if (!fs.existsSync(target)) {
    if (!making.has(target)) making.set(target, layScenes(project, [scene], `${target}.part`, { voice }).then(() => { fs.renameSync(`${target}.part`, target); forgetOld(path.dirname(target)); }).finally(() => making.delete(target)));
    await making.get(target);
  }
  return { url: `/files/${project.id}/media/${file}`, place, seconds: scene.composite.seconds };
}
function forgetOld(dir) {
  const all = fs.readdirSync(dir).filter((f) => /^sound-[\w-]+\.wav$/.test(f)).map((f) => ({ f, at: fs.statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => b.at - a.at);
  for (const { f } of all.slice(LAST)) fs.rmSync(path.join(dir, f), { force: true });
}
// The recordings that somebody can put into a scene by hand.
export const recordings = () => Object.entries(known()).filter(([name]) => !name.startsWith('huss-')).map(([name, { what, kind, seconds }]) => ({ name, what, kind, seconds }));
// One of them in a form that every browser can play. It is made when somebody wants to hear it for the first time.
export async function playable(name) {
  const one = Object.hasOwn(known(), name) ? known()[name] : null;
  if (!one) throw Object.assign(new Error('That sound is not there.'), { status: 404 });
  const file = path.join(dataDir(), 'heard', `${name}.wav`);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const { channels = 1 } = one;
    const x = await decode(path.join(SOUNDS, one.file), { channels });
    const side = (c) => (channels > 1 ? Float32Array.from({ length: x.length / channels }, (_, i) => x[i * channels + c]) : x);
    writeWav(`${file}.part`, [side(0), side(channels > 1 ? 1 : 0)]);
    fs.renameSync(`${file}.part`, file);
  }
  return file;
}
