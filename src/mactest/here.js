// What is on this Mac: the system, the chip, the tools and the AI models. Nothing here changes, installs or starts anything, and nothing says whose
// Mac it is.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GB, macNow } from '../autopilot/guard.js';
import { SOON } from '../ends.js';
import { comfyDir, engineStatus, feelingModel, listenerModel, localEnv, ltxDir, narratorModel, narratorPython, pythonPath, writerModelDir } from '../local.js';
import { FFMPEG, ffmpegCaps } from '../video.js';

const ask = (command, args = [], more = {}) => new Promise((resolve) => { execFile(command, args, { ...SOON, timeout: 40000, ...more }, (err, out) => resolve(err ? '' : String(out).trim())); });
const isMac = process.platform === 'darwin';
// "~" for the home folder, so that nobody's name is in it.
export const plainPath = (text) => String(text ?? '').split(os.homedir()).join('~').replace(/\/(Users|home)\/[^/\s"']+/g, '~');

function sizeOf(dir) {
  try {
    if (!fs.statSync(dir).isDirectory()) return fs.statSync(dir).size;
    return fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() || f.isSymbolicLink()).reduce((n, f) => { try { return n + fs.statSync(path.join(f.parentPath ?? f.path, f.name)).size; } catch { return n; } }, 0);
  } catch { return null; }
}
const PACKAGES = ['numpy', 'opencv-python', 'opencv-python-headless', 'mlx', 'mlx-metal', 'mlx-lm', 'mlx-vlm', 'torch', 'transformers', 'sherpa-onnx', 'onnxruntime', 'pillow', 'safetensors'];
const packagesOf = async (python) => {
  if (!fs.existsSync(python)) return null;
  const said = await ask(python, ['-I', '-c', `import json,sys\nfrom importlib.metadata import version\nout={"python": sys.version.split()[0]}\nfor name in ${JSON.stringify(PACKAGES)}:\n  try: out[name]=version(name)\n  except Exception: pass\nprint(json.dumps(out))`], { env: localEnv() });
  try { return JSON.parse(said.split('\n').pop()); } catch { return {}; }
};
const BROWSERS = ['Safari', 'Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser', 'Arc', 'Vivaldi', 'Opera', 'Firefox'];
export const browsers = () => ['/Applications', path.join(os.homedir(), 'Applications')].flatMap((dir) => BROWSERS.map((name) => ({ name, dir: path.join(dir, `${name}.app`) }))).filter(({ dir }) => fs.existsSync(dir));
const versionOf = async ({ name, dir }) => `${name} ${await ask('/usr/bin/defaults', ['read', path.join(dir, 'Contents', 'Info'), 'CFBundleShortVersionString'])}`.trim();

export async function aboutHere() {
  const now = await macNow();
  const [system, build, model, chip, screen, ffmpeg, caps, engine, painter, voice, apps] = await Promise.all([
    isMac ? ask('/usr/bin/sw_vers', ['-productVersion']) : `${os.type()} ${os.release()}`, isMac ? ask('/usr/bin/sw_vers', ['-buildVersion']) : '', isMac ? ask('/usr/sbin/sysctl', ['-n', 'hw.model']) : '',
    isMac ? ask('/usr/sbin/sysctl', ['-n', 'machdep.cpu.brand_string']) : os.cpus()[0]?.model.trim() ?? '', isMac ? ask('/usr/sbin/system_profiler', ['SPDisplaysDataType']) : '',
    ask(FFMPEG(), ['-hide_banner', '-version']), ffmpegCaps(), engineStatus(), packagesOf(pythonPath()), packagesOf(narratorPython()), Promise.all(browsers().map(versionOf)),
  ]);
  return {
    mac: now,
    engine,
    can: { ffmpeg: caps, sqlite: !!process.getBuiltinModule?.('node:sqlite') },
    facts: {
      system: `${isMac ? 'macOS ' : ''}${system}${build ? ` (${build})` : ''}`, model, chip, cores: os.cpus().length, graphics: /Total Number of Cores: (\d+)/.exec(screen)?.[1] ? `${/Total Number of Cores: (\d+)/.exec(screen)[1]} cores` : null,
      memory: `${Math.round(now.total / GB)} GB`, disk: `${Math.round(now.free / GB)} GB of ${Math.round(now.disk / GB)} GB are free`, power: now.plugged === null ? null : now.plugged ? 'plugged in' : `on battery, ${now.charge}%`,
      node: process.versions.node, ffmpeg: /version (\S+)/.exec(ffmpeg)?.[1] ?? null, painter, voice, browsers: apps,
      tools: Object.fromEntries(Object.entries({ osascript: '/usr/bin/osascript', swift: '/Library/Developer/CommandLineTools/usr/bin/swift', xcode: '/Applications/Xcode.app' }).map(([name, file]) => [name, fs.existsSync(file)])),
    },
    models: Object.entries({ 'FLUX.2 klein (pictures)': path.join(comfyDir(), 'models', 'mlx', 'FLUX.2-klein-4B-Q8'), 'LTX-2.3 (video)': ltxDir(), 'Gemma 3 12B (writer and eyes)': writerModelDir(), 'Kokoro (voices)': narratorModel(), 'Maya1 (voice with feeling)': feelingModel(), 'Parakeet (listener)': listenerModel() })
      .map(([name, dir]) => ({ name, size: dir && fs.existsSync(dir) ? sizeOf(dir) : null })),
  };
}
