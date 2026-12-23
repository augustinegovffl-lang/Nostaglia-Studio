// Who says the words: the town narrator (a free Kokoro voice the installer adds), a voice
// built into the Mac, or the person's own recording. Each shot's words are made before its
// picture moves, so a 3D shot can last exactly as long as they do.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { output, probe } from './film.js';
import { narratorModel, narratorPython } from './local.js';
import { FFMPEG, run } from './video.js';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'narrator.py');
const SAY = () => process.env.SAY_PATH || 'say';
export const NARRATOR = 'Town narrator';
const ADAM = 11; // speaker number in Kokoro
const WORDS_PER_MINUTE = 265; // how fast "In this town" shorts talk
const SPOKEN = 1.15; // lines that somebody says out loud are this much higher than the narrator
const SAID_SPEED = 0.8; // and take a little longer, so the joke lands

const narratorReady = () => fs.existsSync(path.join(narratorModel(), 'model.onnx')) && fs.existsSync(narratorPython());

// English voices, better-sounding ones first.
let macVoices;
export async function listVoices() {
  if (!macVoices) {
    const text = await output(SAY(), ['-v', '?']).catch(() => '');
    macVoices = text.split('\n')
      .map((line) => line.match(/^(.+?)\s+(en[_-]\w+)\s+#/))
      .filter(Boolean)
      .map(([, name]) => ({ name: name.trim(), label: `Mac voice: ${name.trim()}` }))
      .sort((a, b) => /premium|enhanced/i.test(b.name) - /premium|enhanced/i.test(a.name));
  }
  return [...(narratorReady() ? [{ name: NARRATOR, label: 'Town narrator' }] : []), ...macVoices];
}

// Split a line into what the narrator tells and what somebody says out loud. Quotes in the
// middle of a sentence only name a word, so they stay with the narrator.
export function speechPieces(text) {
  const [, before, said, after] = text.match(/^([^"“”]*)["“]([^"“”]+)["”]([^"“”]*)$/) || [];
  if (!said || (/\w/.test(before) && /\w/.test(after))) return [{ text, said: false }];
  return [{ text: before, said: false }, { text: said, said: true }, { text: after, said: false }]
    .map((p) => ({ ...p, text: p.text.trim() }))
    .filter((p) => /\w/.test(p.text));
}

// lines: [{ text, target, recording }]. Makes one sound file per line and returns their lengths.
export async function speakLines(lines, { voice, pitch, story, workDir }, onChild = () => {}) {
  fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(workDir, { recursive: true });
  try {
    const jobs = lines.map((line, i) => {
      if (line.recording) return [{ out: line.recording, pitch }];
      const pieces = story && pitch > 1 ? speechPieces(line.text) : [{ text: line.text, said: false }];
      return pieces.map((p, n) => ({
        text: p.text, said: p.said, pitch: p.said ? pitch * SPOKEN : pitch, out: path.join(workDir, `${i}-${n}.${voice === NARRATOR ? 'wav' : 'aiff'}`),
      }));
    });
    const said = jobs.flat().filter((j) => j.text);
    if (voice === NARRATOR && said.length) {
      // Raising a voice also speeds it up, so a higher one starts out slower.
      const speed = (p) => (story ? Math.round((1.3 / p) ** 0.72 * 100) / 100 : 1);
      await output(narratorPython(), [SCRIPT], JSON.stringify({
        model: narratorModel(), speaker: ADAM, lines: said.map((j) => ({ text: j.text, out: j.out, speed: speed(j.pitch) * (j.said ? SAID_SPEED : 1) })),
      }), onChild);
    } else {
      for (const j of said) {
        const rate = story ? ['-r', String(Math.round(j.pitch > 1 ? WORDS_PER_MINUTE / j.pitch : 205))] : [];
        await output(SAY(), ['-v', voice, ...rate, '-o', j.out, '-f', '-'], j.text, onChild);
      }
    }
    const lengths = [];
    for (const [i, { target }] of lines.entries()) {
      // Played faster, like a tape, a voice gets higher too.
      const inputs = jobs[i].flatMap((j) => ['-i', j.out]);
      const raised = jobs[i].map((j, n) => `[${n}:a]aresample=48000,aformat=channel_layouts=mono,asetrate=${Math.round(48000 * j.pitch)},aresample=48000[a${n}]`);
      const all = jobs[i].map((_, n) => `[a${n}]`).join('');
      await run(FFMPEG(), ['-y', '-hide_banner', '-loglevel', 'error', ...inputs, '-filter_complex',
        `${raised.join(';')};${all}concat=n=${jobs[i].length}:v=0:a=1[a]`, '-map', '[a]', '-ar', '48000', target]);
      lengths.push((await probe(target)).seconds);
    }
    return lengths;
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}
