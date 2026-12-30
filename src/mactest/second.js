// A second copy of this app, for the test of this Mac. It has a data folder and an AI engine of its own, so the test can end it in the middle
// of its work, as a crash would, and nothing that somebody has made or set here is touched. The keys of the paid services lie in the
// folder of the first one, so the copy can't spend anything, whatever it is told to make.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { endAll, familyIn, programs } from '../ends.js';
import { dataDir, readJson, writeJson } from '../storage.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const testDir = () => path.join(dataDir(), 'mac-test');
export const copyDir = () => path.join(testDir(), 'app');
const PID = () => path.join(testDir(), 'app.pid');
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer().once('error', reject).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

let child = null;
export const isOpen = () => child !== null;

// Everything that belongs to the copy: itself, and the AI programs that it has started.
const family = async () => (child ? [child.pid, ...familyIn(await programs(), child.pid)] : []);
// What it has started, with the names of these programs. One that has ended and is only still in the list doesn't count.
const isOver = ({ command }) => /<defunct>|^\(.*\)$/.test(command);
async function whatRuns() {
  if (!child) return [];
  const all = await programs();
  const mine = new Set(familyIn(all, child.pid));
  return all.filter((p) => mine.has(p.pid) && !isOver(p)).map(({ pid, command }) => ({ pid, name: path.basename(command.split(' ')[0]) }));
}
// What does the heavy work, so everything but the one that only keeps the Mac awake.
export const itsPrograms = async () => (await whatRuns()).filter(({ name }) => name !== 'caffeinate').map(({ pid }) => pid);
export const itsNames = async () => [...new Set((await whatRuns()).map(({ name }) => name))];
export async function stillThere(pids) {
  const all = await programs();
  return pids.filter((pid) => all.some((p) => p.pid === pid && !isOver(p)));
}

// The doors of the copy stay the same for a whole test. After a crash the old engine would still stand in the door of the new one, and that is
// just what has to be tried out.
async function doors() {
  const file = path.join(testDir(), 'doors.json');
  const had = readJson(file, null);
  if (had?.app && had.engine) return had;
  const now = { app: await freePort(), engine: await freePort() };
  writeJson(file, now);
  return now;
}

// more: what it is told on top, for as long as it is open.
export async function open(check = () => {}, more = {}) {
  if (child) return;
  fs.mkdirSync(copyDir(), { recursive: true });
  const { app, engine } = await doors();
  const log = fs.openSync(path.join(testDir(), 'app.log'), 'a');
  const env = { ...process.env, PORT: String(app), HOST: '127.0.0.1', NOSTALGIA_DATA_DIR: copyDir(), COMFY_URL: `http://127.0.0.1:${engine}`, ...more };
  const mine = spawn(process.execPath, [path.join(ROOT, 'server.js')], { cwd: ROOT, env, stdio: ['ignore', log, log] });
  fs.closeSync(log);
  child = mine;
  const gone = () => { if (child === mine) child = null; };
  mine.once('exit', gone).once('error', gone);
  if (mine.pid) fs.writeFileSync(PID(), String(mine.pid));
  const until = Date.now() + 60000;
  while (Date.now() < until) {
    check();
    if (!child) break;
    try { await call('GET', '/api/health'); return; } catch { await wait(200); }
  }
  throw new Error(`The second copy of the app did not start. Its last words: ${lastWords()}`);
}
export const lastWords = (most = 600) => { try { return fs.readFileSync(path.join(testDir(), 'app.log'), 'utf8').trim().split('\n').slice(-6).join(' | ').slice(-most) || 'nothing'; } catch { return 'nothing'; } };

// body: what is sent as JSON, or the bytes of a file.
export async function call(method, url, body) {
  const { app } = await doors();
  const file = body instanceof Uint8Array;
  const res = await fetch(`http://127.0.0.1:${app}${url}`, { method, headers: { 'content-type': file ? 'application/octet-stream' : 'application/json' }, body: file ? body : body && JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  const said = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(said.error || `The second copy answered with ${res.status}.`), { status: res.status });
  return said;
}

// One file into the library of the copy, as somebody drops it there. to: { type } for somebody new, or { profile } for who is there already. Gives { profile, asset }.
export async function bring(name, bytes, to) {
  const { id } = await call('POST', '/api/library/trays', {});
  await call('POST', `/api/library/trays/${id}?name=${encodeURIComponent(name)}`, bytes);
  return (await call('PUT', `/api/library/trays/${id}`, to)).added[0];
}

// Nothing of somebody's own is filmed before they have seen it beside their originals and said yes, see src/approval. In this test everybody is a plain figure
// of the test itself, so the test says that yes. project: its id. Without one: to whatever the Autopilot of the copy waits with. Gives how many there were.
export async function sayYes(project = null) {
  const waits = project ? [project] : (await call('GET', '/api/autopilot')).jobs.filter((j) => j.state === 'asking' && j.project).map((j) => j.project);
  let many = 0;
  for (const id of new Set(waits)) for (const { id: ask, choices = ['yes'] } of (await call('GET', `/api/projects/${id}`)).asks ?? []) { await call('POST', `/api/projects/${id}/approval/${ask}`, { answer: choices.includes('yes') ? 'yes' : choices[0] }); many += 1; }
  return many;
}

// As when the app falls over: nothing can be saved or cleaned up. Gives the programs that were at work for it.
export async function crash() {
  const left = await itsPrograms();
  const mine = child;
  if (!mine) return left;
  const over = new Promise((r) => { mine.once('exit', r); });
  mine.kill('SIGKILL');
  await over;
  return left;
}
// As somebody closes it. Gives false when it had to be ended.
export async function close() {
  const mine = child;
  if (!mine) return true;
  const all = await family();
  const over = new Promise((r) => { mine.once('exit', () => r(true)); });
  await call('POST', '/api/quit', {}).catch(() => {});
  const closed = await Promise.race([over, wait(20000).then(() => false)]);
  if (!closed) endAll(all);
  await over;
  fs.rmSync(PID(), { force: true });
  return closed;
}
// Right away, with everything that it has started.
export async function end() {
  const mine = child;
  if (!mine) return;
  const all = await family();
  endAll(all.length ? all : [mine.pid]);
  fs.rmSync(PID(), { force: true });
}
// The app fell over during a test. Then the copy has nobody who stops it, so it is ended when the app is opened the next time.
export async function endForgotten() {
  if (child || !fs.existsSync(PID())) return;
  const pid = Number(fs.readFileSync(PID(), 'utf8'));
  const all = await programs();
  if (pid > 1 && all.some((p) => p.pid === pid && p.command.includes('server.js'))) endAll([pid, ...familyIn(all, pid)]);
  fs.rmSync(PID(), { force: true });
}
