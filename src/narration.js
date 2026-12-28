// The emotional narrator of Cinematic Gaming Nostalgia: the grown-up player talks to the hero, who answers only with face and body.
// All lines are said in one take. The take is cut into its lines, and each line is put on the moment of its scene. The clips are
// never made again for a new line or a new take, because the voice is only mixed over them at the end.
import fs from 'node:fs';
import path from 'node:path';
import { RATE, decode } from './mix.js';
import { mediaDir, mediaOf } from './shot-files.js';
import { fingerprint } from './storyboard.js';
import { canPerform, MODEL, perform } from './elevenlabs.js';
import { BETWEEN, FEELING, canFeel, feel } from './feeling.js';
import { canListen, hear } from './own.js';
import { listVoices, speakLines } from './voice.js';
import { narratorVoice } from './voices.js';

export const isNarrated = (options) => ['nostalgia', 'scenes'].includes(options.kind) && options.narrator === true;

// Words in square brackets are for the actor: "[swallows] I stopped."
export const spokenOnly = (line) => line.replace(/\[[^\]]*\]/g, ' ').replace(/\s+([.,!?])/g, '$1').replace(/\s+/g, ' ').trim();
const speaks = (scene) => /[\p{L}\p{N}]/u.test(spokenOnly(scene.narration));

// ---------- What the writer is told ----------
export const NARRATOR_RULES = (seconds) => `Rules for "line" (the narrator):
- The narrator is the viewer, now a grown man in his twenties, who played this game as a child. He speaks softly to HERO, as "you", and may call the hero by name. He never explains the scene and never talks to an audience.
- He is trying not to cry. He holds back, stops in the middle of a thought, says less than he feels. Plain, short words. One true small detail from childhood is worth more than big words such as "childhood", "memories" or "nostalgia".
- At most ${Math.max(5, Math.round(seconds * 1.7))} words for one scene, so silence is left. In a longer video, about one scene in four has an empty line, above all after something that hurts.
- Read in order, the lines are one thing said to one friend: a careful hello, what they used to do together, the day he stopped coming, and something small and kind at the end.
- Put acting cues in square brackets just before the words they belong to, one or two in a line, such as [quiet, voice unsteady], [soft nervous laugh], [shaky breath], [hesitant], [swallows], [voice cracking, almost whispering], [shaky exhale], [small tearful chuckle]. Never sobbing, never shouting. At most two chuckles in the whole video.

Rules for the hero's reaction:
- HERO listens and answers only with the face and the body, with the mouth closed. In every "motion", after the line has had time to land, HERO reacts to exactly that line with one small thing: the eyes widen, the head tilts, the shoulders sink, a slow nod, a hand goes to the heart, HERO looks down and up again.
- Never write the narrator's words or the narrator himself in "picture" or "motion".`;

// ---------- One take for the whole video ----------
export const script = (project) => project.scenes.filter(speaks).map((s) => s.narration.trim()).join(' [long pause]\n');
const takeKey = (project, by) => (by === 'here' ? fingerprint('take 1', script(project), FEELING) : fingerprint('take 1', script(project), narratorVoice().id, MODEL));
const lineKey = (scene) => fingerprint('take line 1', scene.narration);

export const currentTake = (project, scene) => {
  const { take } = mediaOf(project, scene.id);
  return take && speaks(scene) && take.key === lineKey(scene) ? take : null;
};
// One changed line means a new take, because the feeling runs through all of it. A line with somebody's own recording needs none.
// Who can say the lines, the best first: Sean from ElevenLabs, the voice with feeling on this Mac, or any voice this computer has.
export const narrators = () => [...(canPerform() ? ['sean'] : []), ...(canFeel() ? ['here'] : []), 'spare'];
const RANK = ['sean', 'here', 'spare'];
const couldBeBetter = (take) => RANK.indexOf(narrators()[0]) < RANK.indexOf(take.by || 'sean');
// Lines are said again as soon as somebody better can say them, unless he was just tried (better: false).
export const needsTake = (project, { better = true } = {}) => isNarrated(project.options)
  && project.scenes.some((s) => speaks(s) && !mediaOf(project, s.id).recording && (!currentTake(project, s) || (better && couldBeBetter(currentTake(project, s)))));

const plain = (word) => word.toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, '');

// The words with their times, from the time of every letter. Cues in brackets are left out.
export function wordsFromLetters({ characters = [], character_start_times_seconds: starts = [], character_end_times_seconds: ends = [] } = {}) {
  const words = [];
  let word = null;
  let cue = false;
  characters.forEach((letter, i) => {
    if (letter === '[') cue = true;
    if (!cue && /\S/.test(letter)) {
      word ??= { text: '', start: starts[i], end: ends[i] };
      word.text += letter;
      word.end = ends[i];
    } else if (word) {
      words.push(word);
      word = null;
    }
    if (letter === ']') cue = false;
  });
  if (word) words.push(word);
  return words.filter((w) => plain(w.text) && Number.isFinite(w.start) && Number.isFinite(w.end));
}

// When each line begins and ends in a take, or null for a line that can't be found. The words that were heard can differ a little from
// the ones that were written, so both rows are laid side by side in the way that matches most.
export function findLines(lines, heard) {
  const wanted = lines.flatMap((line, n) => spokenOnly(line).split(' ').map(plain).filter(Boolean).map((text) => ({ text, n })));
  const said = heard.map((w) => plain(w.text));
  const best = Array.from({ length: wanted.length + 1 }, () => new Uint16Array(said.length + 1));
  for (let i = wanted.length - 1; i >= 0; i -= 1) {
    for (let j = said.length - 1; j >= 0; j -= 1) best[i][j] = wanted[i].text === said[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  }
  const found = lines.map(() => null);
  for (let i = 0, j = 0; i < wanted.length && j < said.length;) {
    if (wanted[i].text === said[j] && best[i][j] === best[i + 1][j + 1] + 1) {
      const { n } = wanted[i];
      found[n] = { start: found[n]?.start ?? heard[j].start, end: heard[j].end, count: (found[n]?.count || 0) + 1 };
      i += 1;
      j += 1;
    } else if (best[i + 1][j] >= best[i][j + 1]) i += 1;
    else j += 1;
  }
  return found.map((f, n) => (f && f.count >= wanted.filter((w) => w.n === n).length / 2 ? { start: f.start, end: f.end } : null));
}

const STEP = RATE / 100;
// Where each line of a take begins and ends, in samples: [{ from, to }]. A breath, a swallow or a laugh between two lines belongs to the
// line after it, so the cut comes as soon as the line before has faded out. The silences around a line are left out.
export function cutsOf(sound, times) {
  const loud = Array.from({ length: Math.ceil(sound.length / STEP) }, (_, i) => {
    let sum = 0;
    for (let k = i * STEP; k < Math.min(sound.length, (i + 1) * STEP); k += 1) sum += sound[k] ** 2;
    return Math.sqrt(sum / STEP);
  });
  const quiet = Math.max(0.0008, Math.max(...loud) * 0.006);
  const silent = (i) => (loud[i] ?? 0) < quiet;
  const cuts = [0];
  for (let n = 1; n < times.length; n += 1) {
    const from = Math.round(times[n - 1].end * 100);
    const to = Math.max(from + 1, Math.round(times[n].start * 100));
    let at = -1;
    for (let i = from; i < to && at < 0; i += 1) if ([0, 1, 2, 3, 4, 5, 6, 7].every((k) => silent(i + k))) at = i + 4;
    if (at < 0) at = loud.slice(from, to).reduce((low, v, i, all) => (v < all[low] ? i : low), 0) + from;
    cuts.push(at);
  }
  cuts.push(loud.length);
  return times.map((_, n) => {
    let [from, to] = [cuts[n], cuts[n + 1]];
    while (from < to && silent(from)) from += 1;
    while (to > from && silent(to - 1)) to -= 1;
    return { from: Math.max(0, from - 4) * STEP, to: Math.min(sound.length, (to + 12) * STEP) };
  });
}
// One line of a take, with soft edges.
export function partOf(sound, { from, to }) {
  const part = sound.slice(from, to);
  const fade = Math.min(RATE / 50, Math.floor(part.length / 2));
  for (let i = 0; i < fade; i += 1) {
    part[i] *= i / fade;
    part[part.length - 1 - i] *= i / fade;
  }
  return part;
}
// Cut a take into lines. The silences around a line go, because the scenes decide how long they are.
export const cutTake = (sound, times) => cutsOf(sound, times).map((cut) => partOf(sound, cut));

// The same loudness for every take, with one step for all of it, so a whisper stays a whisper.
export function level(sound) {
  const all = Float32Array.from(sound);
  let sum = 0;
  let count = 0;
  let peak = 0;
  for (const v of all) {
    peak = Math.max(peak, Math.abs(v));
    if (Math.abs(v) > 0.01) { sum += v * v; count += 1; }
  }
  if (!count) throw new Error('the take is silent');
  const gain = Math.min(0.09 / Math.sqrt(sum / count), 0.85 / peak);
  return all.map((v) => v * gain);
}

export function writeWav(file, sound) {
  const data = Buffer.alloc(44 + sound.length * 2);
  data.write('RIFF', 0); data.writeUInt32LE(36 + sound.length * 2, 4); data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(sound.length * 2, 40);
  sound.forEach((v, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  fs.writeFileSync(file, data);
}

// Record all lines, and give each scene its own. Gives [{ sceneId, file, seconds, key }]. The take itself is kept, so when only the
// cutting went wrong it isn't paid for twice.
export async function recordTake(project, { workDir, onStop = () => {} }) {
  const scenes = project.scenes.filter(speaks);
  const lines = scenes.map((s) => s.narration);
  const dir = mediaDir(project.id);
  const key = takeKey(project, 'sean');
  const file = path.join(dir, `take-${key}.mp3`);
  const notes = path.join(dir, `take-${key}.json`);
  if (!fs.existsSync(file) || !fs.existsSync(notes)) fs.writeFileSync(notes, JSON.stringify((await perform(script(project), file, onStop, narratorVoice())) || {}));
  let times = findLines(lines, wordsFromLetters(JSON.parse(fs.readFileSync(notes, 'utf8'))));
  if (times.some((t) => !t) && canListen()) times = findLines(lines, await hear(file, workDir, (child) => onStop(() => child.kill('SIGKILL'))));
  const missing = times.findIndex((t) => !t);
  if (missing >= 0) throw new Error(`the line "${spokenOnly(lines[missing])}" could not be found in the recording. Change a word in it, and he says it again`);
  return shareOut(project, scenes, cutTake(level(await decode(file)), times));
}
// Every scene gets its own part of the take.
const shareOut = (project, scenes, parts, by) => scenes.map((scene, i) => {
  const name = `line-${scene.id.replaceAll('-', '').slice(0, 8)}-${Date.now()}.wav`;
  writeWav(path.join(mediaDir(project.id), name), parts[i]);
  return { sceneId: scene.id, file: name, seconds: parts[i].length / RATE, key: lineKey(scene), ...(by && { by }) };
});

// The same, said on this Mac. The take is kept too, because saying it takes minutes.
export async function recordHere(project, { workDir, onStop = () => {} }) {
  const scenes = project.scenes.filter(speaks);
  const dir = mediaDir(project.id);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `take-${takeKey(project, 'here')}.wav`);
  const notes = file.replace(/wav$/, 'json');
  if (!fs.existsSync(file) || !fs.existsSync(notes)) {
    const times = [];
    const sounds = [];
    let at = 0;
    for (const part of await feel(scenes.map((s) => s.narration), { workDir, find: findLines, onStop })) {
      const sound = await decode(part.file);
      times.push(...part.times.map((t) => ({ start: t.start + at, end: t.end + at })));
      sounds.push(sound, new Float32Array(Math.round(BETWEEN * RATE)));
      at += sound.length / RATE + BETWEEN;
    }
    const all = new Float32Array(sounds.reduce((n, s) => n + s.length, 0));
    sounds.reduce((n, s) => { all.set(s, n); return n + s.length; }, 0);
    writeWav(file, all);
    fs.writeFileSync(notes, JSON.stringify(times));
    fs.rmSync(workDir, { recursive: true, force: true });
  }
  return shareOut(project, scenes, cutTake(level(await decode(file)), JSON.parse(fs.readFileSync(notes, 'utf8'))), 'here');
}

// The same lines in a free voice of this Mac, for when ElevenLabs can't or may not be asked. It can't act, so the cues are left out.
export async function recordSpare(project, { workDir, onStop = () => {} }) {
  const [voice] = await listVoices();
  if (!voice) throw new Error('this computer has no voice of its own either');
  const dir = mediaDir(project.id);
  fs.mkdirSync(dir, { recursive: true });
  const lines = project.scenes.filter(speaks).map((scene) => {
    const file = `line-${scene.id.replaceAll('-', '').slice(0, 8)}-${Date.now()}.wav`;
    return { scene, file, target: path.join(dir, file), pieces: [{ text: spokenOnly(scene.narration), pitch: 1, speed: 0.85, gain: 0, pause: 0, swing: 0, lift: 0 }] };
  });
  await speakLines(lines, { voice: voice.name, pitch: 1, workDir }, (child) => onStop(() => child.kill('SIGKILL')));
  const takes = [];
  for (const { scene, file, target } of lines) {
    const sound = level(await decode(target));
    writeWav(target, sound);
    takes.push({ sceneId: scene.id, file, seconds: sound.length / RATE, key: lineKey(scene), by: 'spare' });
  }
  return takes;
}

export function setTake(project, sceneId, take) {
  const m = mediaOf(project, sceneId);
  if (m.take && m.take.file !== take.file) fs.rmSync(path.join(mediaDir(project.id), m.take.file), { force: true });
  m.take = take;
}

// ---------- On the moment ----------
const FIRST = 1; // seconds to take in the first picture
const LEAD = 0.5; // seconds from the start of a scene to its line
const REST = 0.7; // at least this much silence between two lines
const AFTER = 1.6; // seconds of only wind after the last word
// lines: seconds of the voice in each scene, or 0. clips: seconds of each clip. A line may run on into the next scene, which then speaks
// a little later. Gives when each line starts, and how long the last scene has to stay.
export function placeLines(lines, clips) {
  let scene = 0;
  let free = FIRST;
  const at = lines.map((seconds, i) => {
    const start = seconds ? Math.max(scene + (i ? LEAD : FIRST), free) : null;
    if (seconds) free = start + seconds + REST;
    scene += clips[i];
    return start;
  });
  const spokenUntil = Math.max(0, ...at.map((start, i) => (start === null ? 0 : start + lines[i])));
  const beforeLast = clips.slice(0, -1).reduce((n, s) => n + s, 0);
  return { at, last: spokenUntil ? Math.max(clips.at(-1), spokenUntil + AFTER - beforeLast) : clips.at(-1) };
}
// The same for a film in one take, whose parts have nothing to do with the lines: they are spread over all of it.
export function spreadLines(lines, clips) {
  const film = clips.reduce((n, s) => n + s, 0);
  const said = lines.filter(Boolean);
  const pause = Math.max(REST, (film - FIRST - AFTER - said.reduce((n, s) => n + s, 0)) / Math.max(1, said.length - 1));
  let free = FIRST;
  const at = lines.map((seconds) => {
    if (!seconds) return null;
    const start = free;
    free += seconds + pause;
    return start;
  });
  return { at, last: clips.at(-1) + (said.length ? Math.max(0, free - pause + AFTER - film) : 0) };
}
