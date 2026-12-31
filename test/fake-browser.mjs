// A stand-in for a browser without a window, see drawer.test.js. It opens the page only as far as the app can notice: it says hello, asks for the
// next shot and sends pictures, on which something goes from left to right.
// node fake-browser.mjs <what it does> <folder for its pictures> <list of all that were opened> … <address>
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [how, folder, opened, ...rest] = process.argv.slice(2);
const address = new URL(rest.at(-1));
const key = address.searchParams.get('key');
fs.appendFileSync(opened, `${how}\n`);
const nth = fs.readFileSync(opened, 'utf8').split('\n').filter((line) => line === how).length;
// Like Chrome it doesn't open a folder that is locked by one on another computer.
const own = rest.find((x) => x.startsWith('--user-data-dir='))?.split('=')[1];
if (own && fs.readdirSync(own).includes('SingletonLock')) { console.error('The profile appears to be in use by another process on another computer.'); process.exit(21); }
setInterval(() => {}, 1000); // like a real one it stays open until somebody ends it
const [what, times = Infinity] = how.split(':');
const ask = async (path, body, type = 'application/json') => (await fetch(`${address.origin}${path}${path.includes('?') ? '&' : '?'}drawer=${key}`, { method: body ? 'POST' : 'GET', headers: { 'content-type': type }, body })).json();

const MANY = 24;
function pictures({ width, height, png }) {
  const file = (n) => path.join(folder, `drawn-${width}x${height}-${n}.${png ? 'png' : 'jpg'}`);
  if (!fs.existsSync(file(MANY))) spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `testsrc2=s=${width}x${height}:r=${MANY}[a];color=0xf4a261:s=${width / 2}x${height / 2}:r=${MANY}[b];[a][b]overlay=x='(W-w)*n/${MANY}':y=H/4`, '-frames:v', String(MANY), ...(png ? [] : ['-q:v', '6']), file('%d')]);
  return Array.from({ length: MANY }, (_, i) => fs.readFileSync(file(i + 1)));
}

if (what !== 'silent') {
  const { open } = await ask('/api/draw/hello', JSON.stringify({ chip: what === 'flat' ? null : what === 'slow' ? 'Google SwiftShader' : 'Apple M5 Pro', agent: 'a stand-in' }));
  if (open) {
    for (;;) {
      const { drawing: job, over } = await ask('/api/draw?page=alone');
      if (over) break;
      if (!job) continue;
      if (what === 'fails') { await ask(`/api/draw/${job.id}/failed?page=alone`, JSON.stringify({ message: 'no such thing' })); continue; }
      if (what === 'stuck') await new Promise(() => {});
      const all = pictures(job);
      for (let from = 0; from < job.frames; from += 8) {
        const some = Array.from({ length: Math.min(8, job.frames - from) }, (_, i) => all[((job.first ?? 0) + from + i) % MANY]);
        await ask(`/api/draw/${job.id}/frames?page=alone&from=${from}&count=${some.length}`, Buffer.concat(some), job.png ? 'image/png' : 'image/jpeg');
        if (what === 'falls' && nth <= Number(times)) process.exit(3);
        // The graphics chip lets go in the middle of a shot, every time that it is opened except the first, until it was opened so often.
        if (what === 'loses' && nth > 1 && nth <= Number(times)) { await ask(`/api/draw/${job.id}/failed?page=alone`, JSON.stringify({ message: 'the graphics chip has let go of it' })); break; }
        if (what === 'calm') await new Promise((r) => { setTimeout(r, 300); });
      }
    }
  }
}
