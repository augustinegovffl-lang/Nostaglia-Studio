// The emotional narrator without the internet: Maya1, a free voice model that can sigh, swallow and nearly cry. The description below was
// chosen by ear from four takes. The installer adds it, and only after asking, because it is a large download.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { output } from './film.js';
import { feelingModel, narratorPython, pythonPath } from './local.js';
import { canListen, hear } from './own.js';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'feeling.py');
const ABOUT = 'Realistic male voice in the 20s age with an american accent. High pitch, raspy timbre, conversational pacing, sad tone delivery at high intensity, voice breaking and close to crying, casual register.';
export const FEELING = 'maya1 1'; // changes when it would say the same words in another way
const MOST_WORDS = 60; // said in one go; more than about half a minute wanders off
const TRIES = 3;
export const BETWEEN = 0.6; // seconds of silence between two parts

const decoder = () => path.join(feelingModel(), 'decoder.onnx');
// It hears itself back, to know where every line is and that no word is missing, so the listener is needed too.
export const canFeel = () => canListen() && [pythonPath(), decoder(), path.join(feelingModel(), 'model.safetensors')].every((file) => fs.existsSync(file));

// What the writer puts in square brackets, as the sounds Maya1 knows. A cue with two things in it gets the first that is a sound.
const SOUNDS = [
  [/chuckl|laugh|giggl/i, 'chuckle'], [/swallow|gulp/i, 'gulp'], [/sigh/i, 'sigh'], [/exhal|breath out|shaky breath/i, 'exhale'], [/gasp|breath/i, 'gasp'],
  [/crack|cry|sob|tear/i, 'cry'], [/whisper/i, 'whisper'],
];
export const cued = (line) => line
  .replace(/\[([^\]]*)\]/g, (_, cue) => {
    const sound = SOUNDS.find(([about]) => about.test(cue));
    return sound ? ` <${sound[1]}> ` : /pause|silence/i.test(cue) ? ' ... ' : ' ';
  })
  .replace(/\s+/g, ' ').trim();

const wordsIn = (line) => line.replace(/\[[^\]]*\]/g, ' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
// Lines that are said in one go: as few parts as fit, and about equally long.
export function partsOf(lines) {
  const total = lines.reduce((n, l) => n + wordsIn(l), 0);
  const fair = total / Math.ceil(total / MOST_WORDS);
  const parts = [[]];
  let count = 0;
  for (const line of lines) {
    const words = wordsIn(line);
    if (parts.at(-1).length && count + words / 2 > fair * parts.length) parts.push([]);
    parts.at(-1).push(line);
    count += words;
  }
  return parts;
}

// Says all lines. Gives [{ file, times }], one for each part, with when each of its lines is heard. find(lines, heard) places them.
export async function feel(lines, { workDir, find, onStop = () => {} }) {
  const child = (c) => onStop(() => c.kill('SIGKILL'));
  const before = [];
  const said = [];
  fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(workDir, { recursive: true });
  for (const [n, part] of partsOf(lines).entries()) {
    const text = part.map(cued).join(' ');
    const most = 700 + part.reduce((sum, l) => sum + wordsIn(l), 0) * 55; // tokens; slow speech needs about 45 for a word
    let done = null;
    for (let seed = 1; !done; seed += 1) {
      if (seed > TRIES) throw new Error('the voice on this Mac left out words, three times in a row. Change a word in his lines, and he tries again');
      const answer = await output(pythonPath(), [SCRIPT, 'say'], JSON.stringify({ model: feelingModel(), about: ABOUT, text, seed: seed + n * TRIES, most, before }), child);
      const { codes, whole } = JSON.parse(answer.split('<<<ANSWER>>>').pop());
      if (!whole || codes.length < 7) continue;
      const file = path.join(workDir, `part-${n}-${seed}.wav`);
      await output(narratorPython(), [SCRIPT, 'sound'], JSON.stringify({ decoder: decoder(), codes, out: file }), child);
      const times = find(part, await hear(file, path.join(workDir, 'heard'), child));
      if (times.every(Boolean)) done = { file, times, codes, text };
    }
    // Only the part just before is remembered, which is enough to keep the voice and leaves room to speak.
    before.splice(0, 1, { text: done.text, codes: done.codes });
    said.push({ file: done.file, times: done.times });
  }
  return said;
}
