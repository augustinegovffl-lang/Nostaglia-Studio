// Who says the words: one of the free Kokoro voices that the installer adds, a voice
// built into the Mac, or the person's own recording. Each shot's words are made before its
// picture moves, so a 3D shot can last exactly as long as they do.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { output, probe } from './film.js';
import { narratorModel, narratorPython } from './local.js';
import { FFMPEG, run } from './video.js';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'narrator.py');
const SAYING = 120000; // one line takes a second or two
const SOUNDS = path.join(path.dirname(SCRIPT), 'sounds');
export const soundFile = (name) => path.join(SOUNDS, `${name}.wav`);
const SAY = () => process.env.SAY_PATH || 'say';
export const NARRATOR = 'Town narrator';
// The free voices in the file that the installer adds, with their number in there. Their maker grades how well each was trained: Heart A,
// Bella A-, Michael C+, and the one of the town F+ (VOICES.md of hexgrad/Kokoro-82M). That one was chosen by ear, because he is played
// higher, and sounds close and bright like the voices of such shorts. The others stay as they are.
// high: how much of "How high the voice is" arrives, because a woman's voice is high by itself. range: her lowest and highest note, in Hz.
const WOMAN = { high: 0.25, range: [110, 450] };
export const FREE = {
  [NARRATOR]: { speaker: 11, high: 1, bright: true },
  'Heart (free)': { speaker: 3, like: 'a warm woman', ...WOMAN },
  'Bella (free)': { speaker: 2, like: 'a lively woman', ...WOMAN },
  'Michael (free)': { speaker: 16, like: 'a calm man', high: 0.5 },
};
export const heightOf = (voice, pitch) => (FREE[voice] ? Math.round((1 + (pitch - 1) * FREE[voice].high) * 1000) / 1000 : pitch);
const WORDS_PER_MINUTE = 255; // how fast "In this town" shorts talk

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
  return [...(narratorReady() ? Object.entries(FREE).map(([name, { like }]) => ({ name, label: like ? `${name.split(' ')[0]}, ${like}` : name })) : []), ...macVoices];
}

// lines: [{ pieces, target, recording }]; pieces come from delivery.js. Makes one sound file per
// line, and returns its length and when each piece is heard.
export async function speakLines(lines, { voice, pitch, story, rate = 1, workDir }, onChild = () => {}) {
  fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(workDir, { recursive: true });
  try {
    const free = FREE[voice];
    const ending = free ? 'wav' : 'aiff';
    const piece = (p, name) => (p.sound
      ? { ...p, tape: 1, out: soundFile(p.sound) }
      : { ...p, tape: free ? 1 : p.pitch, out: path.join(workDir, `${name}.${ending}`) });
    const jobs = lines.map((line, i) => (line.recording
      ? [{ out: line.recording, tape: pitch }]
      : line.pieces.map((p, n) => piece(p, `${i}-${n}`))));
    const said = jobs.flat().filter((j) => j.text && !j.sound);
    if (free && said.length) {
      // Raising a voice also speeds it up, so a higher one starts out slower.
      const pace = (j) => (story ? (1.21 / j.pitch) ** 0.72 : 1) * j.speed * rate;
      await output(narratorPython(), [SCRIPT], JSON.stringify({
        model: narratorModel(), speaker: free.speaker, bright: !!free.bright, range: free.range ?? [65, 280], lines: said.map(({ text, out, pitch: height, swing, lift, ...j }) => ({ text, out, pitch: height, swing, lift, speed: pace({ ...j, pitch: height }) })),
      }), onChild);
    } else {
      for (const j of said) {
        const speed = story ? ['-r', String(Math.round((j.pitch > 1 ? WORDS_PER_MINUTE / j.pitch : 198) * j.speed * rate))] : [];
        await output(SAY(), ['-v', voice, ...speed, '-o', j.out, '-f', '-'], j.text, onChild, { timeoutMs: SAYING });
      }
    }
    const made = [];
    for (const [i, { target }] of lines.entries()) {
      // Played faster, like a tape, a voice gets higher too.
      const inputs = jobs[i].flatMap((j) => ['-i', j.out]);
      const parts = [];
      let at = 0;
      for (const j of jobs[i]) {
        const pause = j.pause || 0;
        const seconds = (await probe(j.out)).seconds / j.tape;
        if (j.text) parts.push({ text: j.text, start: at + pause, end: at + pause + seconds, ...(j.magic && { magic: true }) });
        at += pause + seconds;
      }
      const raised = jobs[i].map((j, n) => `[${n}:a]aresample=48000,aformat=channel_layouts=mono,asetrate=${Math.round(48000 * j.tape)},aresample=48000,`
        + `highpass=f=70,volume=${j.gain || 0}dB,alimiter=limit=0.95:level=false,adelay=${Math.round((j.pause || 0) * 1000)}[a${n}]`);
      const all = jobs[i].map((_, n) => `[a${n}]`).join('');
      await run(FFMPEG(), ['-y', '-hide_banner', '-loglevel', 'error', ...inputs, '-filter_complex',
        `${raised.join(';')};${all}concat=n=${jobs[i].length}:v=0:a=1[a]`, '-map', '[a]', '-ar', '48000', target]);
      made.push({ seconds: (await probe(target)).seconds, parts });
    }
    return made;
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}
