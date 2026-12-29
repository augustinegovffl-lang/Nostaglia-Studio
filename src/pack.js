// The original tools of the YouTube agent skill (.claude/skills/yt-*, MIT), asked by the app itself, so Claude Code doesn't have to be open.
// They only read what they are given: no internet, no account, nothing is published. Their numbers were made for people who give advice on
// camera, so the app shows them as a second opinion and never counts them, see src/story.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pythonPath } from './local.js';

const SKILLS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.claude', 'skills');
const TOOLS = { hook: 'yt-script/hookscore.py', title: 'yt-package/title.py', cuts: 'yt-edit/deadair.py', retention: 'yt-retention/retention.py' };

// -I: Python looks for nothing in the current folder. Without Python there is simply no second opinion.
const ask = (tool, args) => new Promise((resolve) => {
  const python = fs.existsSync(pythonPath()) ? pythonPath() : 'python3';
  execFile(python, ['-I', '-B', path.join(SKILLS, TOOLS[tool]), ...args, '--json'], { timeout: 15000, maxBuffer: 4e6 }, (err, out) => {
    if (err) return resolve(null);
    try { return resolve(JSON.parse(out)); } catch { return resolve(null); }
  });
});
async function withFile(name, text, work) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-script-'));
  try {
    const file = path.join(dir, name);
    fs.writeFileSync(file, text);
    return await work(file);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const oneLine = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 400);

// Each answer as the tool gives it, or null when it couldn't be asked.
export const packHooks = (hooks) => withFile('hooks.txt', hooks.map(oneLine).filter(Boolean).join('\n'), (file) => ask('hook', [file]));
export const packTitle = async (title, cover) => (oneLine(title) ? (await ask('title', ['--title', oneLine(title), ...(oneLine(cover) ? ['--thumb', oneLine(cover)] : [])]))?.[0] ?? null : null);
// said: [{ text, start, end }], in seconds
export const packCuts = (said) => withFile('said.json', JSON.stringify({ segments: said }), (file) => ask('cuts', [file]));
// text: the file with the chart, as the video platform gave it out
export const packRetention = (text, seconds) => withFile('chart.csv', text, (file) => ask('retention', [file, ...(seconds ? ['--duration', String(seconds)] : [])]));
