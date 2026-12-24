// From a plan to a timed episode. The narration is made first and measured; the cuts, the moves, the camera and the
// captions then follow the words, so a faster or slower narrator never breaks anything.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cutsOf, markWords, matchWords, wordsOf } from '../public/film/timing.js';
import { delivery, magicWord } from './delivery.js';
import { quiet, probe } from './film.js';
import { hear } from './own.js';
import { FFMPEG, run } from './video.js';
import { NARRATOR, speakLines } from './voice.js';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'town', 'settings.json');
const merge = (a, b) => { const out = { ...a }; for (const [k, v] of Object.entries(b || {})) out[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(a?.[k] || {}, v) : v; return out; };
// The settings for every episode, with the changes one episode asks for.
export const settingsOf = (plan = {}) => merge(JSON.parse(fs.readFileSync(FILE, 'utf8')), plan.settings);

// Shots cut wherever the picture needs it, also in the middle of a sentence. The narrator says whole sentences.
export function linesOf(shots) {
  const lines = []; let open = null;
  shots.forEach((shot, i) => {
    const text = (shot.says || '').trim(); if (!text) { open = null; if (lines.length) lines[lines.length - 1].hold = (lines[lines.length - 1].hold ?? 0) + (shot.lasts ?? 1); return; }
    if (!open) { open = { text: '', shots: [] }; lines.push(open); }
    open.text = `${open.text} ${text}`.trim(); open.shots.push([i, wordsOf(text).length]);
    if (shot.hold !== undefined) open.hold = shot.hold;
    if (shot.least !== undefined) open.least = [shot.least, wordsOf(text).length]; // the last part of the line, and how many words it has
    if (/[.!?…]["”']?$/.test(text) || shot.hold !== undefined) open = null;
  });
  return lines;
}

// How loud the voice is, thirty times a second, for mouths that move with the sound.
async function loudnessOf(sound, workDir) {
  const raw = path.join(workDir, 'loud.raw'); await run(FFMPEG(), [...quiet, '-i', sound, '-ac', '1', '-ar', '6000', '-f', 's16le', raw]);
  const data = fs.readFileSync(raw); const samples = new Int16Array(data.buffer, data.byteOffset, data.length >> 1); const step = 200; const values = [];
  for (let i = 0; i + step / 2 < samples.length; i += step) { let sum = 0; let n = 0; for (let k = Math.max(0, i - 60); k < Math.min(samples.length, i + step + 60); k += 1) { sum += samples[k] ** 2; n += 1; } values.push(Math.sqrt(sum / n) / 32768); }
  const top = [...values].sort((a, b) => a - b)[Math.floor(values.length * 0.95)] || 1; return { fps: 30, values: values.map((v) => Math.round(Math.min(1.1, (v / top) ** 0.8) * 100) / 100) };
}

// What the recording depends on. Everything else in a plan can change without saying a word again.
const spokenKey = (plan) => JSON.stringify([plan.shots.map(({ says, hold, least, lasts, early, stage }) => [says, hold, least, lasts, early, stage]), settingsOf(plan).narrator, plan.magic]);
export const needsRecording = (plan, ready) => ready.spoken !== spokenKey(plan) || !fs.existsSync(ready.voice?.file || '');
// New pictures and sounds for words that are already recorded.
export function refreshEpisode(plan, ready) {
  const { words, loud, voice, seconds, spoken } = ready; const fresh = { ...plan, ...settingsOf(plan).picture, seconds, words, loud, voice, spoken, shots: plan.shots.map((s, i) => ({ ...s, from: ready.shots[i].from, to: ready.shots[i].to })) };
  markWords(words, fresh); return fresh;
}

// Record the narration of a plan. Gives the plan back with words, cuts and the voice file.
export async function recordEpisode(plan, { workDir, voice = NARRATOR, onChild, onStep = () => {} }) {
  const settings = settingsOf(plan); const { rate, pitch, pause, before } = settings.narrator; const lines = linesOf(plan.shots); if (!lines.length) throw new Error('This plan has no words to say.');
  fs.mkdirSync(workDir, { recursive: true }); const magic = magicWord(lines[0].text) || plan.magic || null; const sounds = lines.map((_, i) => path.join(workDir, `line-${i}.wav`)); onStep('voice');
  const spoken = await speakLines(lines.map((line, i) => ({ pieces: delivery({ text: line.text, stage: line.stage }, { at: i, count: Math.max(lines.length, 12), magic, pitch }), target: sounds[i] })), { voice, pitch, rate, story: true, workDir: path.join(workDir, 'pieces') }, onChild);
  // Lay the lines one after another, with the pauses the plan asks for.
  let at = before; for (const [i, line] of lines.entries()) { line.start = at; line.end = at + spoken[i].seconds; line.parts = spoken[i].parts.map((p) => ({ ...p, start: p.start + at, end: p.end + at })); const mine = line.least ? spoken[i].seconds * (line.least[1] / wordsOf(line.text).length) : 0; // a crash needs time to be seen, also when its line is short
    line.wait = Math.max(line.hold ?? pause, line.least ? line.least[0] - mine : 0); at = line.end + line.wait; }
  const end = lines[lines.length - 1].end; const track = path.join(workDir, 'voice.wav');
  await run(FFMPEG(), [...quiet, ...sounds.flatMap((s) => ['-i', s]), '-filter_complex', `${sounds.map((_, i) => `[${i}:a]adelay=${Math.round(lines[i].start * 1000)}[d${i}]`).join(';')};${sounds.map((_, i) => `[d${i}]`).join('')}amix=inputs=${sounds.length}:normalize=0,apad=whole_dur=${(end + 0.3).toFixed(3)}[a]`, '-map', '[a]', '-ar', '48000', '-ac', '1', track]);
  onStep('words'); const LATE = 0.04; // the listener notices a word a little after it began
  const heard = (await hear(track, path.join(workDir, 'hear'), onChild, 0.6).catch(() => [])).map((w) => ({ ...w, start: w.start - LATE, end: w.end - LATE }));
  const words = []; const spans = plan.shots.map(() => null);
  for (const line of lines) {
    const all = []; for (const part of line.parts) { const mine = wordsOf(part.text); const near = heard.filter((w) => w.start > part.start - 0.12 && w.start < part.end - 0.02); all.push(...(part.magic ? mine.map((text) => ({ text, start: part.start, end: part.end, loud: true })) : matchWords(mine, near, part.start, part.end))); }
    const written = line.shots.flatMap(([shot, n]) => { const texts = wordsOf(plan.shots[shot].says); return Array.from({ length: n }, (_, k) => ({ shot, text: texts[k] })); });
    written.forEach((w, i) => { const t = all[Math.min(i, all.length - 1)]; const word = { text: w.text, start: t.start, end: t.end, shot: w.shot, ...(t.loud && { loud: true }) }; words.push(word); const s = (spans[w.shot] ||= { start: word.start, end: word.end }); s.end = word.end; });
  }
  // The words that a joke hangs on are yellow.
  markWords(words, plan);
  const cuts = cutsOf(plan.shots, spans); const seconds = cuts[cuts.length - 1].to; const count = words.length;
  return { ...plan, ...settings.picture, spoken: spokenKey(plan), seconds, words, loud: await loudnessOf(track, workDir), shots: plan.shots.map((s, i) => ({ ...s, ...cuts[i] })), voice: { file: track, seconds: (await probe(track)).seconds, wordsAMinute: Math.round((count * 60) / (end - lines[0].start + pause)), count } };
}
