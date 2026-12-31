// The AI tools installed on this Mac (~/NostalgiaLocal): where they are, whether
// they are ready, and starting or stopping ComfyUI so nobody has to use Terminal.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { endAll, familyIn, programs } from './ends.js';
import { dataDir } from './storage.js';
import { ffmpegCaps } from './video.js';

export const comfyUrl = () => process.env.COMFY_URL || 'http://127.0.0.1:8188';
const base = () => path.resolve(process.env.NOSTALGIA_LOCAL_DIR || path.join(os.homedir(), 'NostalgiaLocal'));
export const comfyDir = () => path.join(base(), 'ComfyUI');
export const pythonPath = () => path.join(base(), 'venv', 'bin', 'python');
export const ltxDir = () => path.join(comfyDir(), 'models', 'mlx', 'LTX-2.3-Q8');
// The town narrator has its own Python, so adding it can never break the picture tools.
export const narratorPython = () => path.join(base(), 'voice', 'venv', 'bin', 'python');
export const listenerModel = () => path.join(base(), 'voice', 'parakeet-110m-en');
export const narratorModel = () => path.join(base(), 'voice', 'kokoro-multi-lang-v1_0');
export const feelingModel = () => path.join(base(), 'voice', 'maya1');
// What measures faces, things and steps, see src/sight/tools.js. Each of the three is only here when somebody wanted it.
export const sightDir = () => path.join(base(), 'sight');
const kleinDir = () => path.join(comfyDir(), 'models', 'mlx', 'FLUX.2-klein-4B-Q8');

// Gemma 3 was downloaded as the video model's text reader. It also writes the shots.
export function writerModelDir() {
  const snapshots = path.join(base(), 'huggingface', 'hub', 'models--mlx-community--gemma-3-12b-it-4bit', 'snapshots');
  if (!fs.existsSync(snapshots)) return null;
  return fs.readdirSync(snapshots)
    .map((name) => path.join(snapshots, name))
    .find((dir) => fs.existsSync(path.join(dir, 'config.json'))
      && fs.readdirSync(dir).some((f) => f.endsWith('.safetensors'))) || null;
}

export async function comfyRunning() {
  try {
    return (await fetch(`${comfyUrl()}/system_stats`, { signal: AbortSignal.timeout(4000) })).ok;
  } catch {
    return false;
  }
}

let child = null; // ComfyUI, when this app started it
export const ownsComfy = () => child !== null;

export async function engineStatus() {
  const installed = fs.existsSync(path.join(comfyDir(), 'main.py')) && fs.existsSync(pythonPath());
  const running = await comfyRunning();
  const missing = [];
  if (!(await ffmpegCaps()).available) missing.push('FFmpeg');
  if (!installed && !running) missing.push('ComfyUI');
  // A ComfyUI at another address keeps its models there, so these can't be checked.
  if (!process.env.COMFY_URL) {
    if (!fs.existsSync(kleinDir())) missing.push('the picture model (FLUX.2 klein)');
    if (!fs.existsSync(path.join(ltxDir(), 'transformer-distilled-1.1.safetensors'))) missing.push('the video model (LTX-2.3)');
  }
  // The 3D looks are drawn by the page and only need FFmpeg.
  return { ready: missing.length === 0, ready3d: !missing.includes('FFmpeg'), missing, running, writer: !!writerModelDir() && fs.existsSync(pythonPath()) };
}

// The app's own nodes, which let a clip end on a chosen picture, and a picture be copied from four others.
const SCRIPTS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts');
function addNode() {
  const dir = path.join(comfyDir(), 'custom_nodes', 'nostalgia-studio');
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(SCRIPTS, 'nostalgia_worker.py'), path.join(dir, 'nostalgia_worker.py'));
  fs.copyFileSync(path.join(SCRIPTS, 'nostalgia_take.py'), path.join(dir, '__init__.py'));
}

// Start ComfyUI if it isn't answering yet, and wait until it does.
export async function ensureComfy(checkStopped = () => {}) {
  if (await comfyRunning()) return;
  if (!child) {
    if (!fs.existsSync(path.join(comfyDir(), 'main.py'))) throw new Error('ComfyUI is not installed on this Mac.');
    fs.mkdirSync(dataDir(), { recursive: true });
    addNode();
    await endOrphans(); // two picture models at once would be too much for the memory
    checkStopped(); // whoever pressed Stop in the meantime wants nothing to begin any more
    const log = fs.openSync(LOG(), 'w');
    // Same options as the local kit: this Mac only, and no downloads or online services.
    const started = spawn(
      pythonPath(),
      ['main.py', '--cpu', '--listen', '127.0.0.1', '--port', new URL(comfyUrl()).port || '8188', '--offline'],
      { cwd: comfyDir(), env: localEnv(), stdio: ['ignore', log, log] },
    );
    fs.closeSync(log);
    child = started;
    if (started.pid) fs.writeFileSync(PID(), String(started.pid));
    const gone = () => { if (child === started) { child = null; fs.rmSync(PID(), { force: true }); } };
    started.on('exit', gone);
    started.on('error', gone);
  }
  const deadline = Date.now() + 5 * 60 * 1000;
  while (Date.now() < deadline) {
    checkStopped();
    if (await comfyRunning()) return;
    if (!child) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`The AI engine (ComfyUI) did not start. Its last words: ${logTail()}`);
}

export async function stopComfy() {
  const running = child;
  if (!running) return;
  const exited = new Promise((r) => running.once('exit', r));
  // The picture model runs in a program that ComfyUI starts itself. On its own it would go on for a minute, with all its memory.
  const started = familyIn(await programs(), running.pid);
  running.kill('SIGTERM');
  const timer = setTimeout(() => running.kill('SIGKILL'), 5000);
  await exited;
  clearTimeout(timer);
  endAll(started);
}

// The picture model runs in a program that ComfyUI starts. When ComfyUI falls over, that one goes on alone for a while. When the app itself falls
// over, so does whoever was just writing, looking or speaking for it, and each of them holds the memory of a whole model until it is done.
const isOrphan = (p) => p.parent === 1 && [comfyDir(), SCRIPTS].some((dir) => p.command.includes(`${dir}${path.sep}`));
const endOrphans = async () => endAll((await programs()).filter(isOrphan).map((p) => p.pid));
// An app that was ended hard leaves its AI engine behind, with all the memory of the video model, and nobody owns it any more, so nobody could
// ever make room. The app writes down which one it started, and ends it when it is opened the next time, with everything else that is left.
const PID = () => path.join(dataDir(), 'comfyui.pid');
export const leftBehind = () => fs.existsSync(PID());
export async function endLeftovers() {
  const pid = leftBehind() ? Number(fs.readFileSync(PID(), 'utf8')) : 0;
  const all = await programs();
  if (pid > 1 && all.some((p) => p.pid === pid && /\bmain\.py\b.*--offline/.test(p.command))) endAll([pid, ...familyIn(all, pid)]);
  await endOrphans();
  fs.rmSync(PID(), { force: true });
}

export function localEnv() {
  return {
    ...process.env,
    HF_HOME: path.join(base(), 'huggingface'),
    HF_HUB_OFFLINE: '1',
    HF_HUB_DISABLE_TELEMETRY: '1',
  };
}

function logTail() {
  try {
    const text = fs.readFileSync(LOG(), 'utf8').trim();
    return text.split('\n').slice(-3).join(' | ').slice(-500) || 'nothing';
  } catch {
    return 'nothing';
  }
}

// How far the video model is with the clip that it makes right now, from the line that the engine writes after every step of it:
// { step, of, perStep }, with the seconds that a step takes, or null as long as there is nothing. since: how long the log was before.
const LOG = () => path.join(dataDir(), 'comfyui.log');
export const logSize = () => { try { return fs.statSync(LOG()).size; } catch { return 0; } };
export function stepsDone(since = 0) {
  let text;
  try { text = fs.readFileSync(LOG()).subarray(since).toString('utf8'); } catch { return null; }
  const last = [...text.matchAll(/Denoising[^\r\n|]*\|[^|\r\n]*\|\s*(\d+)\/(\d+)\s*\[[^\]\r\n]*?([\d.]+)(s\/it|it\/s)/g)].pop();
  if (!last) return null;
  const [, step, of, pace, unit] = last;
  return { step: Number(step), of: Number(of), perStep: unit === 's/it' ? Number(pace) : 1 / Number(pace) };
}

// The clock for how long something takes, in ms. It stands still while the Mac sleeps, because with its lid closed a clip stands still too.
// Otherwise a clip would seem far too slow for this Mac as soon as the lid is opened again.
let [asleep, heard] = [0, Date.now()];
export function workClock() {
  const now = Date.now();
  if (now - heard > 20_000) asleep += now - heard;
  heard = now;
  return now - asleep;
}
setInterval(workClock, 5000).unref();

// Long jobs stop if the Mac falls asleep, so hold it awake while work is running. who: the queue, or the Autopilot between two of its jobs.
let awake = null;
const needed = new Set();
export const staysAwake = () => needed.size > 0;
export function keepAwake(on, who = 'queue') {
  if (on) needed.add(who);
  else needed.delete(who);
  if (process.platform !== 'darwin') return;
  if (needed.size && !awake) {
    awake = spawn('caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' });
    awake.on('error', () => {});
  } else if (!needed.size && awake) {
    awake.kill();
    awake = null;
  }
}
