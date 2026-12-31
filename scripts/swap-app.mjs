// Puts a new version of the app in the place of the one that runs, see src/update.js, which has fetched and tried it already. It runs on its own, from a copy in another
// folder, because it closes the app that has started it.
//
//   node swap-app.mjs '{ "root": the folder of the app, "next": the new one, "port": where the app listens, "state": the file that says how it ended, "commit", "at" }'
//
// The version from before stays beside it until the new one answers. When that one doesn't, both change places again, so there is always an app that opens.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { root, next, port, state, commit, at } = JSON.parse(process.argv[2]);
const before = `${root}-before`;
const address = `http://127.0.0.1:${port}`;
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const say = (line) => console.log(`${new Date().toISOString()} ${line}`);
const answers = () => fetch(`${address}/api/status`, { signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false);
const quit = () => fetch(`${address}/api/quit`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(5000) }).catch(() => {});
// The turns are counted and not the time, because a Mac that sleeps in the middle of it loses none.
async function until(is, ms) { for (let left = ms / 250; left > 0; left -= 1, await wait(250)) if (await is()) return true; return false; }
const gone = () => until(async () => !(await answers()), 30000);
// With the starter of the version itself, the same one that its icon uses. The page is open already.
let started = null;
async function opens() {
  const child = started = spawn('/bin/bash', [path.join(root, 'mac', 'launch.sh')], { cwd: path.dirname(root), env: { ...process.env, PORT: String(port), NOSTALGIA_NO_OPEN: '1' }, detached: true, stdio: ['ignore', 'inherit', 'inherit'] });
  child.once('error', (err) => say(err.message)).unref();
  return until(answers, 45000);
}
// The folder that this program was put into for itself.
const own = path.dirname(fileURLToPath(import.meta.url));
process.once('exit', () => { if (path.basename(own).startsWith('nostalgia-swap-')) fs.rmSync(own, { recursive: true, force: true }); });
const ends = (step) => { fs.writeFileSync(`${state}.new`, JSON.stringify({ step, commit, at })); fs.renameSync(`${state}.new`, state); say(step); };

await quit();
if (!await gone()) { // it still runs, and nothing was changed
  say('the app did not close');
  fs.rmSync(next, { recursive: true, force: true });
  process.exit(1);
}
await wait(500); // the door is closed a moment before the app has ended
fs.rmSync(before, { recursive: true, force: true });
fs.renameSync(root, before);
try { fs.renameSync(next, root); } catch (err) { say(err.message); fs.renameSync(before, root); await opens(); ends('back'); process.exit(1); }
if (await opens()) {
  ends('done');
  fs.rmSync(before, { recursive: true, force: true });
} else {
  try { process.kill(-started.pid, 'SIGKILL'); } catch { /* it has ended by itself */ } // everything that its starter began, or it would hold the door
  await wait(500);
  fs.rmSync(next, { recursive: true, force: true });
  fs.renameSync(root, next);
  fs.renameSync(before, root);
  ends('back');
  say(await opens() ? 'the version from before is open again' : 'the version from before does not open either');
  fs.rmSync(next, { recursive: true, force: true });
}
