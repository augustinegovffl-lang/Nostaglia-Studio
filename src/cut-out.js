// Takes the background away from the pictures and films that somebody brings along, so that whoever is in them can stand in a scene. The file
// itself is never changed: what comes out is a new one beside it, see src/shelf.js. Nothing is fetched for this, and nothing leaves the Mac.
//
// A background of one colour is worked out point by point. For any other the Mac itself can say what stands out, as in Photos, and where that
// is wrong, somebody paints roughly over what belongs to it. How each of these works is in scripts/cut_out.py and scripts/cut_out.swift.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { atMost } from './ends.js';
import { output } from './film.js';
import { narratorPython } from './local.js';
import { dataDir, newId } from './storage.js';
import { FFMPEG } from './video.js';

const scripts = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts');
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

export const canCut = () => fs.existsSync(narratorPython());
async function ask(job, minutes = 3) {
  if (!canCut()) throw fail('A part of the app is missing for this. Run the line that installs the app once more, and it is added.', 409);
  try {
    return JSON.parse((await output(narratorPython(), ['-I', path.join(scripts, 'cut_out.py')], JSON.stringify({ ffmpeg: FFMPEG(), ...job }), undefined, undefined, { timeoutMs: minutes * 60000 })).trim().split('\n').pop());
  } catch (err) {
    console.error(err);
    throw fail('That could not be cut out. The file itself is unchanged.');
  }
}

// ---------- What the Mac finds by itself ----------
const BUILDERS = [
  ['/Library/Developer/CommandLineTools/usr/bin/swiftc', '/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk'],
  ['/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/swiftc', '/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk'],
];
let finder = null; // the small program, as soon as it has been built, or why that didn't work
const go = (command, args, more = {}) => new Promise((resolve) => {
  const child = atMost(spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'], ...more }), 180000);
  let said = '';
  child.stderr.setEncoding('utf8').on('data', (d) => { said = (said + d).slice(-4000); });
  child.on('error', (err) => resolve({ code: -1, said: err.message }));
  child.on('close', (code) => resolve({ code, said: said.trim() }));
});
// It is built once, with what Homebrew has brought along anyway, which takes a few seconds.
async function buildFinder() {
  if (process.env.NOSTALGIA_FINDER) return { program: process.env.NOSTALGIA_FINDER };
  if (process.platform !== 'darwin') return { why: 'This is only part of a Mac.' };
  const source = path.join(scripts, 'cut_out.swift');
  const program = path.join(dataDir(), 'tools', `cut-out-${createHash('sha256').update(fs.readFileSync(source)).digest('hex').slice(0, 12)}`);
  if (fs.existsSync(program)) return { program };
  const [swiftc, sdk] = BUILDERS.find(([file]) => fs.existsSync(file)) ?? [];
  if (!swiftc) return { why: 'The command line tools of Apple are not on this Mac.' };
  fs.mkdirSync(path.dirname(program), { recursive: true });
  const fresh = `${program}-${process.pid}`;
  const { code, said } = await go(swiftc, ['-O', source, '-o', fresh], { env: { ...process.env, ...(fs.existsSync(sdk) && { SDKROOT: sdk }) } });
  if (code !== 0) { fs.rmSync(fresh, { force: true }); console.error(said); return { why: `It could not be built: ${said.split('\n').find((l) => /error/.test(l)) ?? `it ended with ${code}`}` }; }
  fs.renameSync(fresh, program);
  return { program };
}
export async function finderHere() {
  finder ??= buildFinder();
  return finder;
}
// Gives the file of a mask, or null when nothing stands out or this Mac can't tell.
async function whatStandsOut(file, dir) {
  const { program } = await finderHere();
  if (!program) return null;
  const mask = path.join(dir, `found-${newId().slice(0, 8)}.pgm`);
  const { code, said } = await go(program, [file, mask]);
  if (code === 0 && fs.existsSync(mask)) return mask;
  fs.rmSync(mask, { force: true });
  if (code !== 3) console.error(`cut-out: ${code} ${said}`);
  return null;
}

// ---------- Pictures and films ----------
export const cutName = (end) => `cut-${Date.now().toString(36)}${newId().slice(0, 3)}${end}`; // it says when it was made, see pictureIn in public/composite/aboard.js
// file: an upright picture. inside, taken, handle: see the script. Gives { file, way, ... } or null when somebody has to help by painting.
export async function cutPicture(file, dir, { inside = null, taken = [], handle = false } = {}) {
  const target = cutName('.png');
  const job = { file, target: path.join(dir, target), inside, taken, ...(handle && { handle }) };
  let said = await ask({ ...job, ways: ['plain'] });
  if (!said.way) {
    const upright = path.join(dir, `${target}-in.png`);
    let subject = null;
    try {
      if ((await finderHere()).program) {
        // The Mac gets it as this app sees it: upright, and in a kind of file that it surely reads.
        const { code } = await go(FFMPEG(), ['-y', '-v', 'error', '-nostdin', '-i', file, '-frames:v', '1', '-pix_fmt', 'rgb24', upright]);
        subject = code === 0 ? await whatStandsOut(upright, dir) : null;
      }
      if (subject) said = await ask({ ...job, ways: ['subject'], subject });
    } finally {
      for (const f of [upright, subject]) if (f) fs.rmSync(f, { force: true });
    }
  }
  return said.way ? { file: target, ...said } : null;
}
// keep, away: pictures (PNG, as bytes) of what somebody has painted over. old: the file that came out until now.
export async function cutByMarks(file, dir, { old = null, keep = null, away = null }) {
  const target = cutName('.png');
  const marks = Object.entries({ keep, away }).filter(([, bytes]) => bytes?.length).map(([key, bytes]) => { const to = path.join(dir, `${target}-${key}.png`); fs.writeFileSync(to, bytes); return [key, to]; });
  if (!marks.length) throw fail('Paint over something first.');
  try {
    const said = await ask({ file, target: path.join(dir, target), old: old && path.join(dir, old), ...Object.fromEntries(marks) });
    if (!said.share) { fs.rmSync(path.join(dir, target), { force: true }); throw fail('Then nothing would be left of it. Paint over what belongs to it first.'); }
    return { file: target, ...said };
  } finally {
    for (const [, to] of marks) fs.rmSync(to, { force: true });
  }
}
// before: how FFmpeg opens the film. Only in front of a plain background, such as a green or a white wall.
export async function cutFilm(before, dir, { inside = null, rate = 24 } = {}) {
  const target = cutName('.mov');
  try {
    const said = await ask({ film: before, target: path.join(dir, target), inside, rate }, 40);
    if (said.way) return { file: target, ...said };
  } catch (err) {
    fs.rmSync(path.join(dir, target), { force: true });
    throw err;
  }
  fs.rmSync(path.join(dir, target), { force: true });
  return null;
}
