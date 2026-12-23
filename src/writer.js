// Turns an idea into shots with the Gemma 3 model that is already on this Mac.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localEnv, pythonPath, writerModelDir } from './local.js';
import { newSeed } from './comfy.js';
import { cleanYear, LIMITS, LOOKS, sanitizeScenes } from './storyboard.js';
import { cleanCast } from '../public/stage-words.js';
import { STAR, storyPrompt } from './stories.js';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'write_shots.py');

export function writerPrompt({ idea, count, firstPerson, year, look = 'film' }) {
  const words = Math.floor(LIMITS.maxDuration * 2.2);
  const system = `You write short vertical nostalgia videos. A video is a row of separate ${LIMITS.maxDuration} second AI clips. For each clip, a picture model first makes the opening picture, then a video model makes it move.

Rules for "year":
- ${year ? `It is ${year}.` : 'The year the memory happens. If the idea gives no year or age to work it out from, choose one between 1988 and 2002 that suits it.'} Every object, piece of clothing and piece of furniture must fit that year.

Rules for "picture":
- Show the memory's main activity happening right now, with the objects it needs in plain view and in use. For a memory of playing a video game, that is the switched-on television, the console and the controllers in people's hands. Never show people just sitting there.
- Two or three plain sentences about one frozen moment: the place, the objects, the light, and who is where.
- The picture model sees one shot at a time and remembers nothing, so describe the place and people in full every time.
- Describe every period object by how it looks, because the picture model draws modern ones otherwise: "a bulky tube television with a small curved screen", not "a TV". Avoid vague words like "nostalgic".
- No readable words, logos or brand names. No famous people. Use original characters and designs, never ones from existing films, shows or games.
${firstPerson ? "- Everything is seen through the viewer's own eyes. In each shot, either the viewer's two hands hold or touch one named object in the lower middle of the picture, or leave the viewer's hands out completely. Never mention the viewer's legs or feet. Never show the viewer's face or body from outside." : '- The camera watches the scene from close by, like a film.'}
${LOOKS[look].drawn ? `- The style is ${LOOKS[look].writer ?? LOOKS[look].prompt}. Do not describe any other style.` : ''}

Rules for "motion":
- One or two sentences with one small, simple movement that fits in ${LIMITS.maxDuration} seconds, then the natural sounds. No speech and no cuts.

Rules for "line" (the narration):
- At most ${words} words, spoken by an adult remembering. Plain, specific and honest, never like an advert.
- Read in order, the lines tell one small story: a first line that makes people stop scrolling, a turn near the end, and a quiet last line.

Rules for "same":
- One or two sentences on what must look identical in every shot: the main people's age, hair and clothing, or the main object. Leave it empty if nothing repeats.

Answer with JSON only, in exactly this form:
{"title": "...", "year": 1996, "same": "...", "shots": [{"title": "...", "picture": "...", "motion": "...", "line": "..."}]}`;
  return { system, user: `Write exactly ${count} shots for this idea:\n${idea}` };
}

const slug = (v) => String(v ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 31);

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
    .filter((s) => (typeof s?.picture === 'string' && s.picture.trim()) || typeof s?.set === 'string')
    .slice(0, count);
  // Long stories can come out a little short, and that's fine.
  if (shots.length < Math.ceil(count * (count > 12 ? 0.6 : 1))) return null;
  const title = typeof data.title === 'string' ? data.title.trim().slice(0, 80) : '';
  if (shots.every((s) => s.set)) {
    const cast = Object.entries(data.cast && typeof data.cast === 'object' ? data.cast : {}).map(([who, look]) => [slug(who), look]);
    return {
      title, year: null, people: '', cast: cleanCast({ narrator: STAR, ...Object.fromEntries(cast.filter(([who]) => who !== 'narrator')) }),
      scenes: sanitizeScenes(shots.map((s) => ({
        title: s.title, narration: s.line,
        stage: {
          ...s,
          actors: (Array.isArray(s.actors) ? s.actors : []).map((a) => ({ ...a, who: slug(a?.who) })),
          crowd: typeof s.crowd === 'object' ? s.crowd : { count: s.crowd, do: s.actors?.[0]?.do, face: s.actors?.[0]?.face },
        },
      }))),
    };
  }
  const narrator = typeof data.narrator === 'string' && data.narrator.trim() ? data.narrator.trim() : 'the narrator kid';
  return {
    title,
    year: cleanYear(data.year),
    people: typeof data.same === 'string' ? data.same.trim() : '',
    scenes: sanitizeScenes(shots.map((s) => ({ title: s.title, visual: String(s.picture ?? '').replace(/\bNARRATOR\b/g, () => narrator), motion: s.motion, narration: s.line }))),
  };
}

export async function writeShots({ idea, count, options }, onChild) {
  const model = writerModelDir();
  if (!model) throw new Error('the AI writer (Gemma 3) was not found');
  const prompt = options.kind === 'story' ? storyPrompt({ idea, count, look: options.look }) : writerPrompt({ idea, count, ...options });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const answer = await ask({ model, ...prompt, max_tokens: 600 + count * 350, seed: newSeed() }, onChild);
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
