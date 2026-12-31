// Every program that the app starts ends one day. A single one that hangs would hold up a whole night.
import { AsyncLocalStorage } from 'node:async_hooks';
import { execFile } from 'node:child_process';

// For a program that is asked with execFile and has only one picture to read or write.
export const SOON = { timeout: 120000, killSignal: 'SIGKILL' };

const inWords = (ms) => { const [n, word] = ms < 90000 ? [Math.round(ms / 1000), 'second'] : [Math.round(ms / 60000), 'minute']; return `${n} ${word}${n === 1 ? '' : 's'}`; };
export const lateBy = (name, ms) => `${name} was not done after ${inWords(ms)}, so it was ended.`;

// Ends a program that is not done in this time, and notes in child.late that it did. SIGKILL, because an FFmpeg that hangs does not hear the
// friendly signal: on 29 December 2026 two of about six thousand ran on at the end of a file, each on one whole core.
// When the Mac slept meanwhile, it gets its time once more, see after().
export function atMost(child, ms) {
  taking.getStore()?.(child);
  const inTime = after(ms, () => { child.late = true; child.kill('SIGKILL'); });
  child.once('close', inTime).once('error', inTime);
  return child;
}
// Does this after so many ms, unless the function that it gives back is called before.
export function after(ms, late) {
  let timer;
  const wait = () => {
    const began = Date.now();
    timer = setTimeout(() => (Date.now() - began > ms + 20000 ? wait() : late()), ms);
  };
  wait();
  return () => clearTimeout(timer);
}

// Every program that this work starts, however deep inside, is handed to take(child), so that a stop can end them all.
const taking = new AsyncLocalStorage();
export const handingOver = (take, work) => taking.run(take, work);

// Everything that runs on this Mac: [{ pid, parent, command }].
export const programs = () => new Promise((resolve) => {
  execFile('/bin/ps', ['-axww', '-o', 'pid=,ppid=,command='], { timeout: 5000, maxBuffer: 2 ** 25 }, (err, out) => {
    resolve(String(err ? '' : out).split('\n').map((line) => line.match(/^\s*(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean).map(([, pid, parent, command]) => ({ pid: Number(pid), parent: Number(parent), command })));
  });
});
// The programs that a program started itself, and what those started: their numbers, without its own.
export function familyIn(all, pid) {
  const found = [pid];
  for (let i = 0; i < found.length; i += 1) found.push(...all.filter((p) => p.parent === found[i] && !found.includes(p.pid)).map((p) => p.pid));
  return found.slice(1);
}
export function endAll(pids) {
  for (const pid of pids) { try { process.kill(pid, 'SIGKILL'); } catch { /* it has ended already */ } }
}
