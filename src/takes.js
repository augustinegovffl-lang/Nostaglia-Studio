// Lines said by a voice from ElevenLabs, all in one take, so that the voice rises and falls with the story and every line answers the one
// before it. The take is cut into its lines, and each of them is kept with the time of every word. So after a change only the lines that
// are new are said again, and nothing is paid for twice.
import fs from 'node:fs';
import path from 'node:path';
import { matchWords, wordsOf } from '../public/film/timing.js';
import { MODEL, perform } from './elevenlabs.js';
import { quiet } from './film.js';
import { decode, RATE } from './mix.js';
import { cutsOf, findLines, laughsIn, level, onlyWritten, partOf, spokenOnly, wordsFromLetters, writeWav } from './narration.js';
import { canListen, hear } from './own.js';
import { fingerprint } from './storyboard.js';
import { FFMPEG, run } from './video.js';
import { soundFile } from './voice.js';

const REST = { quick: [0.06, 0.4], calm: [0.25, 1] }; // seconds of the voice's own pause after a line that stay in the video
const FASTER = 1.15; // a take can be played this much faster before it sounds hurried
const round = (n) => Math.round(n * 1000) / 1000;

// What decides how a line sounds. voice: options.voice of the video. say: a direction such as "whispering, a bit scared". take: how often
// somebody asked for the same line once more.
export const saidKey = (voice, { text, say = '', pieces = [], take = 0 }) => fingerprint('eleven line 1', voice, MODEL, say, text, ...(pieces.some((p) => p.sound) ? [pieces.map((p) => [p.text, p.sound])] : []), ...(take ? [take] : []));
const isKept = ({ file, notes }) => fs.existsSync(file) && fs.existsSync(notes);

// A line in the order it is heard. The app has sounds of its own for a word like "huss"; everything around them is said by the voice.
function inOrder({ text, pieces = [] }) {
  if (!pieces.some((p) => p.sound)) return [{ text }];
  return pieces.reduce((all, { text: t, sound, pause = 0 }) => {
    if (!sound && all.length && !all.at(-1).sound) all.at(-1).text += ` ${t}`;
    else all.push({ text: t, sound, pause });
    return all;
  }, []);
}
// What the voice gets for a line: the note about how to say it, right before the words. In "gentle, then warm" the second half is for what comes after the first
// sentence, because a note counts for the words that follow it.
const FIRST = /^(.*?[^.…\s](?:[!?]+|\.)["'”’)]*)\s+(\S.*)$/s; // three dots are no end of a sentence
export function asked({ say = '', text }) {
  const note = (how) => `[${how.replace(/[[\]]/g, '').trim()}] `;
  const [, now, later] = /^(.+?),? (?:and )?then (.+)$/is.exec(say) ?? [];
  const [, first, rest] = (later && FIRST.exec(text)) || [];
  return rest ? `${note(now)}${first} ${note(later)}${rest}` : say ? note(say) + text : text;
}

// lines: all lines of the video in order, [{ text, say, pieces, file, notes }], with pieces from delivery.js. Saves the sound of every
// line that is missing in its file, and { seconds, words, rest, db, pace } in its notes. voice: { id, name }. pace: words a second it
// should at least have. When most lines are new, all are said again, because then the feeling runs through. Gives the credits it took and
// the lines that were said.
export async function sayLines(lines, { voice, calm = false, lively, pace = 0, workDir, onStop = () => {} }) {
  const missing = lines.filter((line) => !isKept(line));
  if (!missing.length) return { credits: 0, said: [] };
  const said = missing.length > lines.length / 2 ? lines : missing;
  const all = said.map((line) => ({ line, parts: inOrder(line) }));
  const units = all.flatMap(({ line, parts }) => parts.filter((p) => !p.sound).map((part, i) => Object.assign(part, { say: i ? '' : line.say })));
  let credits = 0;
  let heard = [];
  let times = [];
  let sound = new Float32Array(0);
  const take = path.join(workDir, `take-${fingerprint(voice.id, MODEL, units.map((u) => [u.say, u.text]))}.mp3`);
  const letters = take.replace(/mp3$/, 'json');
  if (units.length) {
    // The take is kept until it is cut, so when only the cutting goes wrong it isn't paid for twice.
    if (!isKept({ file: take, notes: letters })) await perform(units.map(asked).join(calm ? '\n\n' : '\n'), take, onStop, voice, { lively, notes: letters });
    const made = JSON.parse(fs.readFileSync(letters, 'utf8'));
    credits = made.credits ?? 0; // also for one that was asked for before, and is only cut now
    const texts = units.map((u) => u.text);
    heard = wordsFromLetters(made);
    times = findLines(texts, heard);
    let laughs = laughsIn(made);
    if (times.some((t) => !t) && canListen()) {
      heard = await hear(take, path.join(workDir, 'hear'), (child) => onStop(() => child.kill('SIGKILL')));
      times = findLines(texts, heard);
      laughs = null; // these times come from listening, and the listener hears an echo of a word as a word
    }
    const lost = times.findIndex((t) => !t);
    if (lost >= 0) throw new Error(`the line "${spokenOnly(texts[lost])}" could not be found in the recording. Change a word in it, and ${voice.name} says it again`);
    // Somebody who takes their time is played a little faster, at the same height.
    const usual = texts.reduce((n, t) => n + wordsOf(spokenOnly(t)).length, 0) / times.reduce((n, t) => n + t.end - t.start, 0);
    const tempo = Math.min(FASTER, Math.max(1, pace / usual));
    const played = path.join(workDir, 'faster.wav');
    if (tempo > 1.02) {
      await run(FFMPEG(), [...quiet, '-i', take, '-af', `atempo=${tempo.toFixed(4)}`, '-ar', String(RATE), '-ac', '1', played]);
      const sooner = (t) => ({ ...t, start: t.start / tempo, end: t.end / tempo });
      [heard, times, laughs] = [heard.map(sooner), times.map(sooner), laughs?.map(sooner)];
    }
    sound = level(await decode(tempo > 1.02 ? played : take));
    if (laughs) ({ sound } = onlyWritten(sound, heard, laughs));
    fs.rmSync(played, { force: true });
  }
  const cuts = times.length ? cutsOf(sound, times) : [];
  const spoken = cuts.map((cut) => partOf(sound, cut));
  const heardOf = calm ? heardWell(spoken) : spoken;
  const [least, most] = REST[calm ? 'calm' : 'quick'];
  for (const { line, parts } of all) {
    const words = [];
    const sounds = [];
    let at = 0;
    let rest = least;
    for (const p of parts) {
      if (p.sound) {
        const own = await decode(soundFile(p.sound));
        sounds.push(new Float32Array(Math.round(p.pause * RATE)), own);
        at += p.pause;
        words.push(...wordsOf(p.text).map((text) => ({ text, start: round(at), end: round(at + own.length / RATE), loud: true })));
        at += own.length / RATE;
      } else {
        const i = units.indexOf(p);
        const long = (cuts[i].to - cuts[i].from) / RATE;
        const move = at - cuts[i].from / RATE;
        const mine = heard.filter((w) => w.start >= times[i].start - 0.001 && w.end <= times[i].end + 0.001).map((w) => ({ ...w, start: w.start + move, end: w.end + move }));
        words.push(...matchWords(wordsOf(spokenOnly(p.text)), mine, at, at + long));
        sounds.push(heardOf[i]);
        rest = cuts[i + 1] ? (cuts[i + 1].from - cuts[i].to) / RATE : most;
        at += long;
      }
    }
    const whole = new Float32Array(sounds.reduce((n, s) => n + s.length, 0));
    sounds.reduce((n, s) => { whole.set(s, n); return n + s.length; }, 0);
    fs.mkdirSync(path.dirname(line.file), { recursive: true });
    writeWav(line.file, whole);
    fs.writeFileSync(line.notes, JSON.stringify({ seconds: round(whole.length / RATE), words, rest: round(Math.min(most, Math.max(least, rest))), db: loudOf(whole), pace: round(words.length / (whole.length / RATE)) }));
  }
  for (const f of [take, letters]) fs.rmSync(f, { force: true });
  return { credits, said };
}

// Lines of earlier versions of the text are kept for a while, so a change can be taken back for free. used: the names of those in use.
const KEEP = 160;
export function tidyLines(dir, used) {
  const old = fs.readdirSync(dir).filter((f) => f.endsWith('.wav') && !used.has(f.slice(0, -4)))
    .map((f) => ({ f, at: fs.statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => b.at - a.at);
  for (const { f } of old.slice(Math.max(0, KEEP - used.size))) for (const ending of ['.wav', '.json']) fs.rmSync(path.join(dir, f.replace('.wav', ending)), { force: true });
}

// Somebody who tells a story calmly may say one line almost without a voice, and then the wind and whatever goes on around them is louder. So none is much softer
// than the usual one. It still sounds like a quiet one, because a voice is another one when it is held back.
const SOFTEST = 5; // dB
export function heardWell(lines) {
  const loud = lines.map(loudOf);
  const usual = [...loud].sort((a, b) => a - b)[Math.floor(loud.length / 2)];
  return lines.map((x, i) => {
    const more = usual - SOFTEST - loud[i];
    if (!(more > 0)) return x;
    const gain = Math.min(10 ** (more / 20), 0.85 / x.reduce((most, v) => Math.max(most, Math.abs(v)), 1e-6));
    return x.map((v) => v * gain);
  });
}

// How loud somebody speaks, in dB, without the silences.
function loudOf(sound) {
  let sum = 0;
  let count = 0;
  for (const v of sound) if (Math.abs(v) > 0.01) { sum += v * v; count += 1; }
  return count ? Math.round(100 * Math.log10(sum / count)) / 10 : -90;
}
// How much a voice changes from line to line: the loudness in dB, and the pace compared with its own average. Measured on recordings:
// the free narrator that "talks in one tone the whole time" 0.9 dB, Sean's approved take 2.5 dB. See the sound stage.
export function pulseOf(lines) {
  const spread = (list) => { const mean = list.reduce((n, v) => n + v, 0) / list.length; return { mean, by: Math.sqrt(list.reduce((n, v) => n + (v - mean) ** 2, 0) / list.length) }; };
  const all = lines.filter((l) => l && Number.isFinite(l.db) && l.pace);
  if (!all.length) return null;
  const pace = spread(all.map((l) => l.pace));
  return { lines: all.length, loudness: round(spread(all.map((l) => l.db)).by), pace: round(pace.by / pace.mean) };
}
