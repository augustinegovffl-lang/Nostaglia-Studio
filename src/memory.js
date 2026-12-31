// How much memory a job needs: that of the whole Mac, looked at every two seconds while the job runs.
import { execFile } from 'node:child_process';
import os from 'node:os';

const ask = (command, args = []) => new Promise((resolve) => {
  execFile(command, args, { timeout: 5000 }, (err, out) => resolve(err ? '' : out));
});

// What the Activity Monitor calls "Memory Used", in bytes, from what vm_stat prints. Null when that can't be read.
export function usedMemory(text) {
  const page = Number(/page size of (\d+) bytes/.exec(text)?.[1]);
  const pages = (name) => Number(new RegExp(`^${name}:\\s+(\\d+)\\.`, 'm').exec(text)?.[1]);
  const used = (pages('Anonymous pages') - pages('Pages purgeable') + pages('Pages wired down') + pages('Pages occupied by compressor')) * page;
  return Number.isFinite(used) ? used : null;
}
// "total = 2048.00M  used = 512.25M  free = …", from sysctl. What doesn't fit is moved to the disk, which makes everything slow.
export function swapUsed(text) {
  const [, n, unit] = /used = ([\d.]+)([KMG])/.exec(text) ?? [];
  return n === undefined ? null : Number(n) * { K: 2 ** 10, M: 2 ** 20, G: 2 ** 30 }[unit];
}

// Starts looking. The function it returns stops that and says { before, most, total, swapBefore, swapMost }, or null on other computers.
export function watchMemory(every = 2000) {
  const seen = [];
  const look = async () => {
    const used = usedMemory(await ask('vm_stat'));
    if (used !== null) seen.push({ used, swap: swapUsed(await ask('/usr/sbin/sysctl', ['-n', 'vm.swapusage'])) });
  };
  let last = look();
  const timer = setInterval(() => { last = last.then(look); }, every);
  timer.unref();
  return async () => {
    clearInterval(timer);
    await last;
    if (!seen.length) return null;
    const swaps = seen.map((s) => s.swap).filter((v) => v !== null);
    return {
      before: seen[0].used, most: Math.max(...seen.map((s) => s.used)), total: os.totalmem(),
      ...(swaps.length && { swapBefore: swaps[0], swapMost: Math.max(...swaps) }),
    };
  };
}
