// The newest version of this app, with one press and without the Terminal. Nothing is asked of the Internet before somebody presses.
//
// lookForUpdate(): asks GitHub which commit the app's own branch stands on, and compares every file of it with the one that is here, by the number that git gives to its
// content. So it knows what is new without getting it, also after the app was installed in another way.
// getUpdate(): puts a whole new folder together beside the one that runs. What is the same is copied, only what differs is fetched, and every file has to have its number.
// Then the new version is started once on another door of this Mac, with an empty folder for its data. Only when it answers, it is ready.
// changeNow(): the app closes itself, both folders change places, and the new one opens, see scripts/swap-app.mjs. When that one doesn't answer after all, the version
// from before comes back. The page asks for it only while its window is open, so the app never closes under the hands of somebody who works in it.
//
// Films, pictures, keys, voices and models lie in other folders and are never touched. The line for the Terminal (mac/install.sh) stays as it is, and does more: it
// also brings voices and tools that are missing.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { onlyHere } from './alone.js';
import { inShort } from './autopilot/index.js';
import { listRuns, looking } from './runs.js';
import * as store from './storage.js';

const OWN = 'augustinegovffl-lang/nostaglia-studio';
const BRANCH = 'claude/project-thread-dzglg4'; // the one that the line for the Terminal names
const API = process.env.NOSTALGIA_GITHUB_API || 'https://api.github.com';
const FILES = process.env.NOSTALGIA_GITHUB_FILES || 'https://raw.githubusercontent.com';
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const NAMED = 'src/version.txt'; // which version this is: written when somebody gets the app, so it never has the number of the one in git
const NEVER = /(^|\/)(node_modules|\.git|\.DS_Store|__pycache__)(\/|$)/;
const AT_ONCE = 6;
const ROOM = 500e6; // so much has to be free
const [TRY, LATE] = [45000, 20000]; // milliseconds: until a new version has to answer, and until GitHub has to
const NODE = () => (fs.existsSync(process.execPath) ? process.execPath : 'node'); // another one may have been installed since this app was opened

const say = (message, status = 409) => Object.assign(new Error(message), { plain: true, status });
export const numberOf = (bytes) => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
const stateFile = () => path.join(store.dataDir(), 'update.json');

let now = { step: 'idle' }; // looking, same, newer, getting, trying, ready, closing, failed
let found = null; // what was found: { commit, at, tree, files, gone }

// For the page. last: how the last update ended, { step: 'done' or 'back', commit, at }, until somebody has read it.
export const describeUpdate = () => ({ ...now, last: store.readJson(stateFile(), null) });
export const readUpdate = () => fs.rmSync(stateFile(), { force: true });
// What the app is making right now, in words, or nothing.
function making() {
  const run = listRuns().find((r) => ['running', 'queued'].includes(r.status));
  const title = inShort()?.working ?? run?.title;
  return title ? `"${title}"` : run ? 'a video' : looking() ? 'your pictures' : '';
}

// bytes: how large it is, so that a slow line gets its time.
async function ask(url, bytes = 0) {
  let [status, body] = [0, null];
  const signal = AbortSignal.timeout(LATE + Math.round(bytes / 20));
  try {
    const res = await fetch(url, { headers: { 'user-agent': 'node' }, signal });
    [status, body] = [res.status, Buffer.from(await res.arrayBuffer())];
  } catch { throw say('GitHub, where the app comes from, can\'t be reached. Is this Mac on the Internet? Then try again in a moment.'); }
  if ([403, 429].includes(status)) throw say('GitHub, where the app comes from, wants a break after so many questions. Try again in an hour.');
  if (status !== 200) throw say(`GitHub, where the app comes from, didn't give an answer (${status}). Try again in a few minutes.`);
  return body;
}
const askFor = async (url) => JSON.parse(await ask(url));
// Every file of a folder, as git names it.
function filesIn(folder) {
  return fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
    .map((e) => path.relative(folder, path.join(e.parentPath ?? e.path, e.name)).split(path.sep).join('/')).filter((f) => !NEVER.test(f) && !f.startsWith('data/'));
}
// tree: [{ path, sha, size }] of the newest version. Gives { files: what has to be fetched, gone: what isn't there any more }.
export function whatDiffers(root, tree) {
  const here = new Set(filesIn(root));
  const files = tree.filter((f) => f.path !== NAMED && !(here.has(f.path) && numberOf(fs.readFileSync(path.join(root, f.path))) === f.sha));
  const there = new Set(tree.map((f) => f.path));
  return { files, gone: [...here].filter((f) => !there.has(f)) };
}

// What is new, in one sentence: how a version is called where it was put together. GitHub writes that below its own first line.
const newsIn = (message) => (/^Merge pull request /.test(message) ? message.split('\n\n')[1] ?? '' : message).split('\n')[0].trim().slice(0, 240);
function mayUpdate() {
  if (fs.existsSync(path.join(ROOT, '.git'))) throw say('This copy of the app comes from the workshop and not from the installer, so it isn\'t updated here.');
  if (!path.relative(ROOT, store.dataDir()).startsWith('..')) throw say('Your films lie in the folder of the app itself, so it can\'t be put aside. Get the new version with the line for the Terminal.');
  if (onlyHere()) throw say('"Only on this Mac" is switched on, so the app stays offline. Switch it off, press "Update" again, and switch it on again afterwards.');
}
const under = (step) => { if (['looking', 'getting', 'trying', 'closing'].includes(now.step)) throw say('It is at work already.'); now = { step }; };
// Whatever goes wrong is said on the page, and nothing has changed then.
const failed = (err) => { if (!err.plain) console.error(err); now = { step: 'failed', said: err.plain ? err.message : `Something went wrong (${err.message}).` }; };

export async function lookForUpdate() {
  mayUpdate();
  under('looking');
  try {
    const { sha, commit } = await askFor(`${API}/repos/${OWN}/commits/${BRANCH}`);
    const { tree, truncated } = await askFor(`${API}/repos/${OWN}/git/trees/${commit.tree.sha}?recursive=1`);
    if (truncated) throw say('GitHub, where the app comes from, didn\'t name all files of the new version. Tell Claude about it.'); // what it leaves out would be taken away here
    const all = tree.filter((f) => f.type === 'blob');
    const { files, gone } = whatDiffers(ROOT, all);
    found = { commit: sha, at: commit.committer.date, tree: all, files, gone };
    now = { step: files.length + gone.length ? 'newer' : 'same', at: found.at, commit: sha.slice(0, 7), files: files.length, bytes: files.reduce((sum, f) => sum + (f.size ?? 0), 0), news: newsIn(commit.message ?? '') };
  } catch (err) { failed(err); }
  return describeUpdate();
}

async function one({ path: name, sha, size = 0 }, commit, to) {
  for (let turn = 1; ; turn += 1) {
    try {
      const bytes = await ask(`${FILES}/${OWN}/${commit}/${name.split('/').map(encodeURIComponent).join('/')}`, size);
      if (numberOf(bytes) !== sha) throw say('A file of the new version came broken. Try again in a moment.');
      fs.mkdirSync(path.dirname(path.join(to, name)), { recursive: true });
      fs.writeFileSync(path.join(to, name), bytes);
      return;
    } catch (err) { if (turn >= 3 || !err.plain) throw err; await new Promise((r) => { setTimeout(r, 500 * turn); }); }
  }
}
const run = (what, rest, cwd) => new Promise((good, bad) => {
  let said = '';
  const child = spawn(what, rest, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const pipe of [child.stdout, child.stderr]) pipe.on('data', (d) => { said = (said + d).slice(-2000); });
  child.once('error', bad).once('exit', (code) => (code ? bad(new Error(said.trim() || `it ended with ${code}`)) : good()));
});
const freeDoor = () => new Promise((good, bad) => { const s = net.createServer(); s.once('error', bad).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => good(port)); }); });
// Starts a version once, with nothing in its data folder, and ends it as soon as it answers.
async function tryIt(folder) {
  const [port, data] = [await freeDoor(), fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-new-'))];
  let said = '';
  const child = spawn(NODE(), ['server.js'], { cwd: folder, env: { ...process.env, PORT: String(port), NOSTALGIA_DATA_DIR: data }, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const pipe of [child.stdout, child.stderr]) pipe.on('data', (d) => { said = (said + d).slice(-2000); });
  const ended = new Promise((r) => { child.once('exit', r).once('error', r); });
  try {
    for (let left = TRY / 200; ; left -= 1) { // counted, because a Mac that sleeps in the middle of it loses no turn
      const { version } = await fetch(`http://127.0.0.1:${port}/api/status`, { signal: AbortSignal.timeout(3000) }).then((r) => r.json()).catch(() => ({}));
      if (version && (await fetch(`http://127.0.0.1:${port}/app.js`)).ok) return;
      if (child.exitCode !== null || child.signalCode !== null || left <= 0) { console.error(`The new version doesn't start: ${said}`); throw say('The new version doesn\'t start on this Mac, so it was left out. Tell Claude about it.'); }
      await new Promise((r) => { setTimeout(r, 200); });
    }
  } finally {
    child.kill();
    await Promise.race([ended, new Promise((r) => { setTimeout(r, 5000).unref(); })]);
    child.kill('SIGKILL');
    fs.rmSync(data, { recursive: true, force: true, maxRetries: 5 });
  }
}

const nextTo = () => path.join(path.dirname(ROOT), `${path.basename(ROOT)}-next`);
export function getUpdate() {
  mayUpdate();
  if (!found || now.step !== 'newer') throw say('Look for a newer version first.');
  if (making()) throw say(`The app is at work on ${making()} right now. Get the new version when that is done.`);
  const { bavail, bsize } = fs.statfsSync(path.dirname(ROOT));
  if (bavail * bsize < ROOM) throw say('There is too little free space on this Mac for a new version. It needs half a gigabyte for a moment.');
  const { commit, at, tree, files, gone } = found;
  const { bytes } = now;
  under('getting');
  readUpdate(); // how the one before has ended
  const next = nextTo();
  now = { step: 'getting', at, done: 0, files: files.length, bytes };
  (async () => {
    try {
      fs.rmSync(next, { recursive: true, force: true });
      await fs.promises.cp(ROOT, next, { recursive: true, verbatimSymlinks: true, mode: fs.constants.COPYFILE_FICLONE });
      for (const f of gone) fs.rmSync(path.join(next, f), { force: true });
      const left = [...files];
      await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (let f; (f = left.shift());) { await one(f, commit, next).catch((err) => { left.length = 0; throw err; }); now.done += 1; } }));
      fs.writeFileSync(path.join(next, NAMED), `${commit.slice(0, 7)} ${at.slice(0, 10)}\n`);
      const still = whatDiffers(next, tree); // it has to be that version to the last file, whatever has happened to the folder meanwhile
      if (still.files.length + still.gone.length) throw say('The new version isn\'t complete. Try again in a moment.');
      if (files.some((f) => f.path === 'package-lock.json')) {
        await run('npm', ['ci', '--omit=dev', '--no-audit', '--no-fund', '--loglevel=error'], next).catch((err) => { console.error(err); throw say('A part of the new version could not be fetched. Try again in a moment.'); });
      }
      now = { step: 'trying', at };
      await tryIt(next);
      now = { step: 'ready', at };
    } catch (err) {
      fs.rmSync(next, { recursive: true, force: true, maxRetries: 3 });
      failed(err);
    }
  })();
  return describeUpdate();
}

// port: the one that this app listens on.
export function changeNow(port) {
  if (now.step !== 'ready') throw say('The new version isn\'t here yet.');
  if (making()) throw say(`The new version is here, but the app is at work on ${making()} right now. Press "Update" once more when that is done.`);
  const { commit, at } = found;
  // It has to outlive this app and both folders, so it works from a place of its own.
  const own = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-swap-')), 'swap-app.mjs');
  fs.copyFileSync(path.join(ROOT, 'scripts', 'swap-app.mjs'), own);
  const log = fs.openSync(path.join(store.dataDir(), 'update.log'), 'w');
  spawn(NODE(), [own, JSON.stringify({ root: ROOT, next: nextTo(), port, state: stateFile(), commit: commit.slice(0, 7), at })], { cwd: os.tmpdir(), detached: true, stdio: ['ignore', log, log] }).on('error', failed).unref();
  fs.closeSync(log);
  now = { step: 'closing', at };
  // It closes this app within seconds. When it doesn't, something is wrong with it, and the page says so.
  setTimeout(() => { if (now.step === 'closing') failed(say('The app could not be closed for the new version. Try again.')); }, 60000).unref();
  return describeUpdate();
}
