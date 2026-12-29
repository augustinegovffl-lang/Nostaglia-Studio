#!/usr/bin/env node
// The whole production line for an "In this town" episode, one step at a time:
//
//   node scripts/town/town.mjs draft   town/episodes/x.json   a whole plan from a story: places, acting, cameras, sounds   --story story.txt (or 1 to 10, or huss)
//   node scripts/town/town.mjs record  town/episodes/x.json   the narration, the time of every word and the cuts
//   node scripts/town/town.mjs check   town/episodes/x.json   the rules of an episode, and faults such as floating feet
//   node scripts/town/town.mjs sheet   town/episodes/x.json   a sheet of moments from every shot        --shots 3,4 --parts 0.1,0.5,0.9
//   node scripts/town/town.mjs sound   town/episodes/x.json   the finished sound, measured
//   node scripts/town/town.mjs preview town/episodes/x.json   a small video with sound, to judge the movement
//   node scripts/town/town.mjs motion  town/episodes/x.json   many small pictures in a row from the preview --shots 3 --every 3
//   node scripts/town/town.mjs render  town/episodes/x.json   the video in full size
//
//   node scripts/town/town.mjs study   video.mp4              measures any video, to compare a reference with ours
//   node scripts/town/town.mjs names                          every move, face, thing, animal, car, place and sound there is
//
// Everything goes into town/work/<name of the plan>/. A step does the steps it needs first, and only what changed:
// the narration is recorded again when words or pauses change, and only the changed shots are drawn again.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hussStory } from '../../src/huss.js';
import { READY } from '../../src/ready-stories.js';
import { checkRules } from '../../src/rules.js';
import { directTown } from '../../src/town-director.js';
import { needsRecording, recordEpisode, refreshEpisode, settingsOf } from '../../src/episode.js';
import { mixEpisode } from '../../src/mix.js';
import { FFMPEG, run } from '../../src/video.js';
import { COLOURS, probe, quiet } from '../../src/film.js';
import { openPage } from './browser.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ME = fileURLToPath(import.meta.url);

const [step, file, ...rest] = process.argv.slice(2);
const flags = {};
for (let i = 0; i < rest.length; i += 1)
  if (rest[i].startsWith('--')) flags[rest[i].slice(2)] = rest[i + 1]?.startsWith('--') ? true : (rest[(i += 1)] ?? true);
const numbers = (text) => String(text).split(',').map(Number);
const only = flags.shots ? numbers(flags.shots) : null;
const say = (...words) => console.log(...words);

if (step === 'names') {
  const { names } = await import('./names.mjs');
  for (const [what, list] of Object.entries(await names())) say(`${what}: ${list.join(', ')}\n`);
  process.exit(0);
}
if (!step || !file) {
  say(
    fs
      .readFileSync(ME, 'utf8')
      .split('\n')
      .slice(1, 18)
      .map((l) => l.replace(/^\/\/ ?/, ''))
      .join('\n'),
  );
  process.exit(step ? 1 : 0);
}
if (step === 'study') {
  const { report, study } = await import('./study.mjs');
  say(
    report(
      await study(
        path.resolve(file),
        path.resolve(flags.work || path.join(ROOT, 'town', 'work', 'study', path.basename(file).replace(/\.\w+$/, ''))),
      ),
    ),
  );
  process.exit(0);
}

// A story is a text file with one sentence or two on every line, a JSON file with { title, cast, scenes: [{ narration, stage }] },
// or one of the finished stories of the app: 1 to 10, or huss.
function storyOf(wanted) {
  if (wanted === 'huss') return hussStory('few', { film: true });
  if (/^\d+$/.test(wanted)) {
    const all = Object.entries(READY);
    const [title, lines] = all[Number(wanted) - 1] || [];
    if (!lines) throw new Error(`There are ${all.length} finished stories, so --story takes 1 to ${all.length}.`);
    return { title, cast: {}, scenes: lines.map((narration) => ({ narration })) };
  }
  const text = fs.readFileSync(wanted, 'utf8');
  if (wanted.endsWith('.json')) return JSON.parse(text);
  return {
    title: path.basename(wanted).replace(/\.\w+$/, ''),
    cast: {},
    scenes: text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((narration) => ({ narration })),
  };
}
if (step === 'draft') {
  if (!flags.story || flags.story === true) throw new Error('Say which story: --story story.txt, or 1 to 10, or huss.');
  if (fs.existsSync(file) && !flags.again) throw new Error(`${file} is already there. Give another name, or add --again to write over it.`);
  const plan = directTown(storyOf(String(flags.story)), { settings: settingsOf({}) });
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(plan, null, 1)}\n`);
  say(`${file}: ${plan.shots.length} lines, ${plan.shots.filter((s) => !s.continues).length} cuts. Next: record, check, sheet.`);
  process.exit(0);
}

const source = JSON.parse(fs.readFileSync(file, 'utf8'));
const settings = settingsOf(source);
const name = path.basename(file, '.json');
const work = path.resolve(flags.work || path.join(ROOT, 'town', 'work', name));
const readyFile = path.join(work, 'ready.json');
fs.mkdirSync(work, { recursive: true });

// The recorded plan, up to date with the plan file.
async function ready() {
  const old = fs.existsSync(readyFile) ? JSON.parse(fs.readFileSync(readyFile, 'utf8')) : null;
  const fresh =
    !old || flags.again || needsRecording(source, old)
      ? await recordEpisode(source, {
          workDir: path.join(work, 'voice'),
          onStep: (s) => say(s === 'voice' ? 'Recording the narration' : 'Listening for the time of every word'),
        })
      : refreshEpisode(source, old);
  fs.writeFileSync(readyFile, JSON.stringify(fresh));
  return fresh;
}

// ---------- Pictures, kept per shot ----------
const hash = (value) =>
  createHash('sha1')
    .update(typeof value === 'string' ? value : JSON.stringify(value))
    .digest('hex')
    .slice(0, 12);
const engine = () => {
  const dir = path.join(ROOT, 'public', 'film');
  return hash(
    fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.js') && f !== 'check.js')
      .sort()
      .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
      .join('\n'),
  );
};
const looks = ({ sounds, ambience, quiet: silent, ...shot }) => shot; // sounds don't change a picture
function framesOf(plan, look) {
  const made = engine();
  const list = [];
  plan.shots.forEach((shot, i) => {
    let first = i; // a line that goes on in the same take also depends on the lines before it
    while (first && plan.shots[first].continues) first -= 1;
    const take = plan.shots.slice(first, i + 1).map(looks);
    const words = plan.words.filter((w) => w.shot >= first && w.shot <= i);
    const key = hash([made, look, take, words, plan.people, plan.habit, plan.captions]);
    const dir = path.join(work, 'frames', key);
    const last = i === plan.shots.length - 1 ? Math.round(plan.seconds * plan.fps) : Math.ceil(shot.to * plan.fps - 1e-6);
    for (let n = Math.ceil(shot.from * plan.fps - 1e-6); n < last; n += 1)
      list.push({ n, shot: i + 1, file: path.join(dir, `${String(n).padStart(5, '0')}.jpg`) });
  });
  return list;
}

// Several hidden browsers draw side by side. Each one takes small groups of pictures, so a stop loses almost nothing.
const GROUP = 6;
async function draw(plan, look) {
  const all = framesOf(plan, look).filter((f) => !only || only.includes(f.shot));
  const todo = all.filter((f) => !fs.existsSync(f.file));
  if (!todo.length) return all;
  const workers = Math.min(Number(flags.workers) || Math.max(1, Math.floor(os.cpus().length / 2)), Math.ceil(todo.length / GROUP));
  say(`Drawing ${todo.length} of ${all.length} pictures at ${look.size.join('x')}, ${look.passes} passes`);
  const started = Date.now();
  let done = 0;
  await Promise.all(
    Array.from(
      { length: workers },
      (_, w) =>
        new Promise((resolve, reject) => {
          const child = spawn(
            process.execPath,
            [
              ME,
              'draw',
              file,
              '--work',
              work,
              '--look',
              JSON.stringify(look),
              '--part',
              `${w},${workers}`,
              ...(only ? ['--shots', only.join(',')] : []),
            ],
            { stdio: ['ignore', 'pipe', 'inherit'] },
          );
          child.stdout.on('data', (d) => {
            done += (String(d).match(/\./g) || []).length;
            const each = (Date.now() - started) / 1000 / done;
            if (done % 30 < workers) say(`${done} of ${todo.length}, about ${Math.ceil((each * (todo.length - done)) / 60)} min left`);
          });
          child.on('close', (code) =>
            code === 0 ? resolve() : reject(new Error('Drawing stopped. Run the same step again and it goes on where it was.')),
          );
        }),
    ),
  );
  return all;
}
async function drawPart(plan) {
  const look = JSON.parse(flags.look);
  const [me, workers] = numbers(flags.part);
  const todo = framesOf(plan, look)
    .filter((f) => (!only || only.includes(f.shot)) && !fs.existsSync(f.file))
    .filter((_, i) => Math.floor(i / GROUP) % workers === me);
  if (!todo.length) return;
  const page = await openPage(plan, look);
  for (const f of todo) {
    fs.mkdirSync(path.dirname(f.file), { recursive: true });
    await page.draw(f.n, f.file, { passes: look.passes, shutter: look.shutter, quality: look.quality });
    process.stdout.write('.');
  }
  await page.close();
}

// Pictures and sound become one video.
async function join(frames, fps, sound, target, crf) {
  const child = spawn(
    FFMPEG(),
    [
      ...quiet,
      '-f',
      'mjpeg',
      '-framerate',
      String(fps),
      '-i',
      '-',
      ...(sound ? ['-i', sound] : []),
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      String(crf),
      ...COLOURS,
      '-r',
      String(fps),
      ...(sound ? ['-c:a', 'aac', '-b:a', '256k', '-shortest'] : []),
      '-movflags',
      '+faststart',
      target,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const closed = new Promise((resolve, reject) => {
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error('FFmpeg could not join the pictures.'))));
  });
  for (const f of frames)
    if (!child.stdin.write(fs.readFileSync(f.file)))
      await new Promise((resolve) => {
        child.stdin.once('drain', resolve);
      });
  child.stdin.end();
  await closed;
  return probe(target);
}
// Old pictures of shots that have changed since are only in the way.
function tidy(plan, look) {
  const used = new Set(framesOf(plan, look).map((f) => path.dirname(f.file)));
  const notes = path.join(work, 'frames', `${look.size.join('x')}.json`);
  const before = fs.existsSync(notes) ? JSON.parse(fs.readFileSync(notes, 'utf8')) : [];
  for (const dir of before) if (!used.has(dir)) fs.rmSync(dir, { recursive: true, force: true });
  fs.writeFileSync(notes, JSON.stringify([...used]));
}

async function sheet(pictures, target, columns) {
  const list = path.join(work, 'sheet.txt');
  fs.writeFileSync(list, pictures.map((p) => `file '${p}'\nduration 1`).join('\n'));
  const wide = Math.min(columns, pictures.length);
  await run(FFMPEG(), [
    ...quiet,
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    list,
    '-vf',
    `tile=${wide}x${Math.ceil(pictures.length / wide)}:padding=6:color=white`,
    '-frames:v',
    '1',
    '-q:v',
    '3',
    target,
  ]);
  say(target, `(${pictures.length} pictures)`);
}

async function sound(plan) {
  const target = path.join(work, 'sound.wav');
  const made = await mixEpisode(plan, { out: target, settings, music: flags.music || null });
  say(
    `Sound: ${made.loudness} LUFS, peak ${made.peak} dB, ${made.cues} sounds${made.masked.length ? `. Hard to hear: ${made.masked.join(', ')}` : ', every word is clear'}`,
  );
  return target;
}

const PREVIEW = {
  size: [settings.preview.width, settings.preview.height],
  passes: settings.preview.passes,
  shutter: settings.picture.shutter,
  quality: 0.92,
  small: true,
};
const FULL = {
  size: [settings.picture.width, settings.picture.height],
  passes: settings.picture.passes,
  shutter: settings.picture.shutter,
  quality: 0.96,
};

const STEPS = {
  async record() {
    const plan = await ready();
    say(`${plan.seconds.toFixed(1)} seconds, ${plan.voice.count} words, ${plan.shots.length} shots`);
    plan.shots.forEach((s, i) =>
      say(
        String(i + 1).padStart(2),
        s.from.toFixed(2).padStart(6),
        `${(s.to - s.from).toFixed(2)} s`,
        plan.words
          .filter((w) => w.shot === i)
          .map((w) => `${w.text}@${(w.start - s.from).toFixed(2)}`)
          .join(' '),
      ),
    );
  },
  async check() {
    const plan = await ready();
    const page = await openPage(plan, { size: [270, 480], small: true });
    const found = [...checkRules(plan, settings), ...(await page.check({ only }))];
    await page.close();
    for (const f of found) say(`${f.shot ? `shot ${f.shot} at ${f.at.toFixed(2)}` : 'episode'}  ${f.kind}: ${f.text}`);
    say(found.length ? `${found.length} things to look at` : 'Nothing found');
  },
  async sheet() {
    const plan = await ready();
    const size = flags.size ? numbers(flags.size) : [360, 640];
    const page = await openPage(plan, { size, small: true });
    const dir = path.join(work, 'sheet');
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const pictures = [];
    for (const [i, [from, to]] of page.shots.entries()) {
      if (only && !only.includes(i + 1)) continue;
      for (const part of numbers(flags.parts || '0.1,0.5,0.9')) {
        const target = path.join(dir, `${String(pictures.length).padStart(3, '0')}.jpg`);
        await page.draw(Math.min(Math.ceil(to * page.fps) - 1, Math.ceil((from + part * (to - from)) * page.fps)), target, {
          passes: Number(flags.passes) || 3,
        });
        pictures.push(target);
      }
    }
    await page.close();
    await sheet(pictures, path.join(work, 'sheet.jpg'), Number(flags.columns) || 6);
  },
  async sound() {
    say(await sound(await ready()));
  },
  async preview() {
    const plan = await ready();
    const [frames, track] = await Promise.all([draw(plan, PREVIEW), sound(plan)]);
    const target = path.join(work, 'preview.mp4');
    say(target, await join(frames, plan.fps, only ? null : track, target, 23));
    if (!only) tidy(plan, PREVIEW);
  },
  async motion() {
    const plan = await ready();
    const frames = (await draw(plan, PREVIEW)).filter((_, i) => i % (Number(flags.every) || 3) === 0);
    await sheet(
      frames.map((f) => f.file),
      path.join(work, 'motion.jpg'),
      Number(flags.columns) || 10,
    );
  },
  async render() {
    const plan = await ready();
    const [frames, track] = await Promise.all([draw(plan, FULL), sound(plan)]);
    const target = path.join(work, `${name}.mp4`);
    say(target, await join(frames, plan.fps, only ? null : track, target, 16));
    if (!only) tidy(plan, FULL);
  },
  async draw() {
    await drawPart(JSON.parse(fs.readFileSync(readyFile, 'utf8')));
  },
};

if (!STEPS[step])
  throw new Error(
    `There is no step called "${step}". Steps: ${Object.keys(STEPS)
      .filter((s) => s !== 'draw')
      .join(', ')}.`,
  );
await STEPS[step]();
