// From a plan to a timed episode. The narration is made first and measured; the cuts, the moves, the camera and the
// captions then follow the words, so a faster or slower narrator never breaks anything.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cutsOf, markWords, matchWords, wordsOf } from '../public/film/timing.js';
import { delivery, magicWord } from './delivery.js';
import { probe, quiet } from './film.js';
import { hear } from './own.js';
import { saidIn } from './town-director.js';
import { pulseOf, saidKey, sayLines, tidyLines } from './takes.js';
import { FFMPEG, run } from './video.js';
import { heightOf, NARRATOR, speakLines } from './voice.js';
import { isEleven } from './voices.js';

// ---------- Settings ----------
const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'town', 'settings.json');
const isGroup = (v) => v && typeof v === 'object' && !Array.isArray(v);
export function merge(a, b) {
  const out = { ...a };
  for (const [key, value] of Object.entries(b || {})) out[key] = isGroup(value) ? merge(a?.[key] || {}, value) : value;
  return out;
}
let numbers = null;
export const standard = () => structuredClone((numbers ||= JSON.parse(fs.readFileSync(FILE, 'utf8'))));

// Measured on recorded stories: speed 1.1 with pauses of 0.27 seconds comes out at 210 words a minute.
const MEASURED = { wordsAMinute: 210, rate: 1.1, pause: 0.27 };
const round = (v, n = 3) => Math.round(v * 10 ** n) / 10 ** n;
// The settings for every episode, with the changes one episode asks for.
export function settingsOf(plan = {}) {
  const settings = merge(standard(), plan.settings);
  const speed = settings.narrator.wordsAMinute / MEASURED.wordsAMinute;
  settings.narrator = { rate: round(MEASURED.rate * speed), pause: round(MEASURED.pause / speed), ...settings.narrator };
  return settings;
}

// ---------- Lines and words ----------
// Shots cut wherever the picture needs it, also in the middle of a sentence. The narrator says whole sentences.
// shot.own: a recording of somebody's own voice that says all the shots with that same file.
export function linesOf(shots) {
  const lines = [];
  let open = null;
  shots.forEach((shot, i) => {
    const text = (shot.says || '').trim();
    const count = wordsOf(text).length;
    if (!count) {
      // A shot without words follows the line before it, and lasts as long as it says.
      open = null;
      if (lines.length) lines.at(-1).hold = (lines.at(-1).hold ?? 0) + (shot.lasts ?? 1);
      return;
    }
    if (open && open.own !== shot.own) open = null;
    if (!open) lines.push((open = { text: '', shots: [], own: shot.own, say: shot.say ?? '', take: shot.take }));
    open.text = `${open.text} ${text}`.trim();
    open.shots.push(i);
    if (shot.hold !== undefined) open.hold = shot.hold;
    if (shot.least !== undefined) open.least = { seconds: shot.least, words: count }; // for the last part of the line
    const goesOn = shot.own && shots[i + 1]?.own === shot.own;
    if (!goesOn && (/[.!?…]["”']?$/.test(text) || shot.hold !== undefined)) open = null;
  });
  if (!lines.length) throw new Error('This story has no words to say yet.');
  return lines;
}

// Lays the lines one after another, with the pauses the plan asks for, and gives every word its moment in the film.
// lines: from linesOf, with seconds and words ({ text, start, end } from the start of the line), and the voice's own rest after it.
// Lines and cuts begin exactly on a picture. So when one line gets longer, all others move by whole pictures and look the same.
function timed(plan, lines, { narrator: { pause, before }, picture, captions }) {
  const { fps } = picture;
  const words = [];
  const spans = plan.shots.map(() => null);
  let at = before;
  for (const line of lines) {
    line.start = Math.ceil(at * fps - 1e-6) / fps;
    const written = line.shots.flatMap((shot) => wordsOf(plan.shots[shot].says).map((text) => ({ shot, text })));
    written.forEach(({ shot, text }, i) => {
      const said = line.words[Math.min(i, line.words.length - 1)];
      const word = {
        text,
        start: round(line.start + said.start, 4),
        end: round(line.start + said.end, 4),
        shot,
        ...(said.loud && { loud: true }),
      };
      words.push(word);
      // The first picture of a line comes with the line, not with the exact start of its first word. So a line that is said
      // anew doesn't make the one before it a picture longer or shorter. Somebody's own recording can begin with a silence.
      spans[shot] ||= { start: i ? word.start : line.start + Math.max(0, said.start - 0.12), end: word.end };
      spans[shot].end = word.end;
    });
    // A crash needs time to be seen, also when its line is short.
    const last = line.least ? line.seconds * (line.least.words / written.length) : 0;
    at = line.start + line.seconds + Math.max(line.hold ?? line.rest ?? pause, line.least ? line.least.seconds - last : 0);
  }
  // The words that a joke hangs on are yellow.
  markWords(words, plan);
  const onPicture = (t) => round(Math.round(t * fps - 0.1) / fps, 5); // a cut is often exactly between two pictures, and then always takes the first
  const cuts = cutsOf(plan.shots, spans).map(({ from, to }) => ({ from: onPicture(from), to: onPicture(to) }));
  return { ...plan, ...picture, captions, seconds: cuts.at(-1).to, words, shots: plan.shots.map((shot, i) => ({ ...shot, ...cuts[i] })) };
}

// ---------- Without a voice ----------
// About when every word of a line is said, from the number of its letters.
function guessWords(text, rate) {
  const list = wordsOf(text);
  const size = (w) => w.replace(/[^\p{L}\p{N}]/gu, '').length + 2.6;
  const all = list.reduce((sum, w) => sum + size(w), 0);
  const seconds = saidIn(text, rate);
  let at = 0;
  return {
    seconds,
    words: list.map((w) => {
      const start = at;
      at += (size(w) / all) * seconds;
      return { text: w, start: round(start), end: round(at) };
    }),
  };
}
// For a first look before the narrator has spoken, and for a video with only words on the screen.
export function guessEpisode(plan) {
  const settings = settingsOf(plan);
  return {
    ...timed(
      plan,
      linesOf(plan.shots).map((line) => ({ ...line, ...guessWords(line.text, settings.narrator.rate) })),
      settings,
    ),
    guessed: true,
  };
}

// ---------- Recording ----------
const keyOf = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 16);

// What the recording depends on. Everything else in a plan can change without saying a word again.
function spokenKey(plan, voice) {
  const { narrator, picture } = settingsOf(plan);
  return keyOf(
    'spoken 2',
    voice,
    narrator,
    picture.fps,
    plan.magic,
    plan.shots.map(({ says, hold, least, lasts, early, stage, own, say }) => [says, hold, least, lasts, early, stage, own, ...(say ? [say] : [])]),
  );
}
export const needsRecording = (plan, ready, voice = NARRATOR) =>
  ready.spoken !== spokenKey(plan, voice) || !fs.existsSync(ready.voice?.file || '');
// New pictures and sounds for words that are already recorded.
export function refreshEpisode(plan, { words, loud, voice, seconds, spoken, shots }) {
  const { picture, captions } = settingsOf(plan);
  const fresh = {
    ...plan,
    ...picture,
    captions,
    seconds,
    words: words.map((w) => ({ ...w })),
    loud,
    voice,
    spoken,
    shots: plan.shots.map((shot, i) => ({ ...shot, from: shots[i].from, to: shots[i].to })),
  };
  markWords(fresh.words, fresh);
  return fresh;
}

// How loud the voice is, thirty times a second, for mouths that move with the sound.
async function loudnessOf(sound, workDir) {
  const raw = path.join(workDir, 'loud.raw');
  await run(FFMPEG(), [...quiet, '-i', sound, '-ac', '1', '-ar', '6000', '-f', 's16le', raw]);
  const data = fs.readFileSync(raw);
  fs.rmSync(raw, { force: true });
  const samples = new Int16Array(data.buffer, data.byteOffset, data.length >> 1);
  const step = 200;
  const values = [];
  for (let i = 0; i + step / 2 < samples.length; i += step) {
    let sum = 0;
    let n = 0;
    for (let k = Math.max(0, i - 60); k < Math.min(samples.length, i + step + 60); k += 1) {
      sum += samples[k] ** 2;
      n += 1;
    }
    values.push(Math.sqrt(sum / n) / 32768);
  }
  const top = [...values].sort((a, b) => a - b)[Math.floor(values.length * 0.95)] || 1;
  return { fps: 30, values: values.map((v) => round(Math.min(1.1, (v / top) ** 0.8), 2)) };
}

// One sound from many, each at its own time. sounds: [{ file, start }].
const layTrack = (sounds, seconds, target) =>
  run(
    FFMPEG(),
    [
      ...quiet,
      ...sounds.flatMap((s) => ['-i', s.file]),
      '-filter_complex',
      `${sounds.map((s, i) => `[${i}:a]adelay=${Math.round(s.start * 1000)}[d${i}]`).join(';')};${sounds.map((_, i) => `[d${i}]`).join('')}amix=inputs=${sounds.length}:normalize=0,apad=whole_dur=${seconds.toFixed(3)}[a]`,
      '-map',
      '[a]',
      '-ar',
      '48000',
      '-ac',
      '1',
      target,
    ],
    { timeoutMs: 120000 },
  );

const LATE = 0.04; // the listener notices a word a little after it began

// The lines of a plan, how each of them is said, and the files that keep its recording and its words.
function spokenLines(plan, dir, voice) {
  const { rate, pitch } = settingsOf(plan).narrator;
  const height = heightOf(voice, pitch);
  const lines = linesOf(plan.shots);
  const magic = magicWord(lines[0].text) || plan.magic || null;
  lines.forEach((line, i) => {
    line.pieces = delivery({ text: line.text, stage: null, say: line.say }, { at: i, count: Math.max(lines.length, 12), magic, pitch: height });
    line.key = line.own
      ? keyOf('own line 1', line.own, fs.statSync(line.own).size, pitch, line.text)
      : isEleven(voice)
        ? saidKey(voice, line)
        : keyOf('line 1', voice, rate, line.pieces);
    line.file = path.join(dir, `${line.key}.wav`);
    line.notes = path.join(dir, `${line.key}.json`);
  });
  return lines;
}
const wasSpoken = (line) => fs.existsSync(line.file) && fs.existsSync(line.notes);
const linesDir = (workDir) => path.join(workDir, 'lines');

// The times of a plan after a change, without saying anything: from the lines that are recorded already, and a guess for new ones.
// So everything around the change stays the way it was. unmixed: the voice track still has to be put together again.
export function timeEpisode(plan, { workDir, voice = NARRATOR }) {
  const settings = settingsOf(plan);
  const lines = spokenLines(plan, linesDir(workDir), voice);
  const missing = lines.filter((line) => !wasSpoken(line));
  if (missing.length === lines.length) return guessEpisode(plan);
  for (const line of lines)
    Object.assign(
      line,
      missing.includes(line) ? guessWords(line.text, settings.narrator.rate) : JSON.parse(fs.readFileSync(line.notes, 'utf8')),
    );
  return { ...timed(plan, lines, settings), ...(missing.length && { guessed: true }), unmixed: true };
}

// Records the narration of a plan. Gives the plan back with words, cuts and the voice file.
// Every line is kept with its words, so after a change only the lines that are new are spoken and listened to.
// acts: how a voice from ElevenLabs says them, see sayLines in takes.js.
export async function recordEpisode(plan, { workDir, voice = NARRATOR, acts = null, onChild = () => {}, onStep = () => {} }) {
  const settings = settingsOf(plan);
  const { rate, pitch } = settings.narrator;
  const dir = linesDir(workDir);
  fs.mkdirSync(dir, { recursive: true });
  const lines = spokenLines(plan, dir, voice);
  let credits = 0;
  if (isEleven(voice)) {
    onStep('voice');
    ({ credits } = await sayLines(
      lines.filter((line) => !line.own),
      { ...acts, workDir: dir },
    ));
  }

  const fresh = lines.filter((line, i) => !wasSpoken(line) && lines.findIndex((other) => other.key === line.key) === i);
  if (fresh.length) {
    onStep('voice');
    const spoken = await speakLines(
      fresh.map((line) => ({ pieces: line.pieces, target: line.file, recording: line.own })),
      { voice, pitch, rate, story: true, workDir: path.join(workDir, 'pieces') },
      onChild,
    );
    onStep('words');
    let at = 0.2;
    const placed = fresh.map((line, i) => {
      const start = at;
      at += spoken[i].seconds + 0.45;
      return { file: line.file, start };
    });
    const track = path.join(workDir, 'listen.wav');
    await layTrack(placed, at, track);
    const heard = await hear(track, path.join(workDir, 'hear'), onChild, 0.6).catch(() => []);
    fs.rmSync(track, { force: true });
    fresh.forEach((line, i) => {
      const mine = heard.map((w) => ({ ...w, start: w.start - LATE - placed[i].start, end: w.end - LATE - placed[i].start }));
      const words = spoken[i].parts.flatMap((part) => {
        const texts = wordsOf(part.text);
        if (part.magic) return texts.map((text) => ({ text, start: round(part.start), end: round(part.end), loud: true }));
        return matchWords(
          texts,
          mine.filter((w) => w.start > part.start - 0.12 && w.start < part.end - 0.02),
          part.start,
          part.end,
        );
      });
      // Somebody's own recording comes without parts.
      const all = words.length
        ? words
        : matchWords(
            wordsOf(line.text),
            mine.filter((w) => w.start > -0.12 && w.start < spoken[i].seconds),
            0,
            spoken[i].seconds,
          );
      fs.writeFileSync(line.notes, JSON.stringify({ seconds: spoken[i].seconds, words: all }));
    });
  }
  for (const line of lines) Object.assign(line, JSON.parse(fs.readFileSync(line.notes, 'utf8')));

  const ready = timed(plan, lines, settings);
  const end = lines.at(-1).start + lines.at(-1).seconds;
  const track = path.join(workDir, 'voice.wav');
  await layTrack(lines, end + 0.3, track);
  tidyLines(dir, new Set(lines.map((line) => line.key)));
  const count = ready.words.length;
  return {
    ...ready,
    spoken: spokenKey(plan, voice),
    credits,
    pulse: pulseOf(lines),
    loud: await loudnessOf(track, workDir),
    voice: {
      file: track,
      seconds: (await probe(track)).seconds,
      wordsAMinute: Math.round((count * 60) / (end - lines[0].start + settings.narrator.pause)),
      count,
    },
  };
}
