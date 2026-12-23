// Turns an idea into shots with the Gemma 3 model that is already on this Mac.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localEnv, pythonPath, writerModelDir } from './local.js';
import { newSeed } from './comfy.js';
import { LIMITS, sanitizeScenes } from './storyboard.js';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'write_shots.py');

export function writerPrompt({ idea, count, firstPerson }) {
  const words = Math.floor(LIMITS.maxDuration * 2.2);
  const system = `You write short vertical nostalgia videos. A video is a row of separate ${LIMITS.maxDuration} second AI clips. For each clip, a picture model first makes the opening picture, then a video model makes it move.

Rules for "picture":
- Two or three plain sentences about one frozen moment: the place, the objects, the light, and who is where.
- The picture model sees one shot at a time and remembers nothing, so describe the place and people in full every time.
- Name real, ordinary details of the period (materials, furniture, toys, weather). Avoid vague words like "nostalgic".
- No readable words, logos or brand names. No famous people. Use original characters and designs, never ones from existing films, shows or games.
${firstPerson ? "- Everything is seen through the viewer's own eyes. The viewer's hands may reach in from the bottom of the frame. Never show the viewer's face or body from outside." : '- The camera watches the scene from close by, like a film.'}

Rules for "motion":
- One or two sentences with one small, simple movement that fits in ${LIMITS.maxDuration} seconds, then the natural sounds. No speech and no cuts.

Rules for "line" (the narration):
- At most ${words} words, spoken by an adult remembering. Plain, specific and honest, never like an advert.
- Read in order, the lines tell one small story: a first line that makes people stop scrolling, a turn near the end, and a quiet last line.

Rules for "same":
- One or two sentences on what must look identical in every shot: the main people's age, hair and clothing, or the main object. Leave it empty if nothing repeats.

Answer with JSON only, in exactly this form:
{"title": "...", "same": "...", "shots": [{"title": "...", "picture": "...", "motion": "...", "line": "..."}]}`;
  return { system, user: `Write exactly ${count} shots for this idea:\n${idea}` };
}

// Find the JSON in the model's answer and check it. Returns null when it can't be used.
export function parseShots(answer, count) {
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let data;
  try {
    data = JSON.parse(answer.slice(start, end + 1).replace(/,(\s*[\]}])/g, '$1'));
  } catch {
    return null;
  }
  const shots = (Array.isArray(data.shots) ? data.shots : [])
    .filter((s) => typeof s?.picture === 'string' && s.picture.trim())
    .slice(0, count);
  if (shots.length < count) return null;
  return {
    title: typeof data.title === 'string' ? data.title.trim().slice(0, 80) : '',
    people: typeof data.same === 'string' ? data.same.trim() : '',
    scenes: sanitizeScenes(shots.map((s) => ({ title: s.title, visual: s.picture, motion: s.motion, narration: s.line }))),
  };
}

export async function writeShots({ idea, count, firstPerson }, onChild) {
  const model = writerModelDir();
  if (!model) throw new Error('the AI writer (Gemma 3) was not found');
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const answer = await ask({ model, ...writerPrompt({ idea, count, firstPerson }), max_tokens: 600 + count * 350, seed: newSeed() }, onChild);
    const shots = parseShots(answer, count);
    if (shots) return shots;
  }
  throw new Error('the AI writer gave an answer that could not be read');
}

function ask(job, onChild) {
  return new Promise((resolve, reject) => {
    const child = spawn(pythonPath(), [SCRIPT], { env: localEnv(), stdio: ['pipe', 'pipe', 'pipe'] });
    onChild(child);
    const timer = setTimeout(() => child.kill('SIGKILL'), 15 * 60 * 1000);
    let out = '';
    let err = '';
    child.stdout.setEncoding('utf8').on('data', (d) => (out += d));
    child.stderr.setEncoding('utf8').on('data', (d) => (err = (err + d).slice(-2000)));
    child.stdin.on('error', () => {}); // the close handler reports what went wrong
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) return resolve(out.split('<<<ANSWER>>>').pop());
      return reject(new Error(`the AI writer stopped: ${err.trim().split('\n').pop() || `code ${code}`}`));
    });
    child.stdin.end(JSON.stringify(job));
  });
}
