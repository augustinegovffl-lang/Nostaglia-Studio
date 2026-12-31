// Brings one file from the Internet, for the few extras that the app offers. Every file is pinned to one version and checked, so it is always
// exactly the one that was agreed on. Nothing is fetched before somebody has read how large it is and pressed the button for it.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { onlyHere } from './alone.js';

async function sumOf(file, check) {
  const sum = createHash('sha256');
  for await (const part of fs.createReadStream(file, { highWaterMark: 4 << 20 })) { sum.update(part); check(); }
  return sum.digest('hex');
}
const say = (message) => Object.assign(new Error(message), { plain: true, status: 409 });
export const isWhole = (file, bytes) => fs.existsSync(file) && fs.statSync(file).size === bytes;
export const inMegabytes = (bytes) => `${bytes < 1e6 ? Math.round(bytes / 1e5) / 10 : Math.round(bytes / 1e6)} MB`;

// Says why some megabytes can't be fetched now, before anything is asked of the Internet. who: what needs them. folder: where they go.
// room: what has to stay free besides.
export function mayBring(bytes, folder, { who, files = 1, room = 2e9 }) {
  const what = files > 1 ? `${files} free files of ${inMegabytes(bytes)} together` : `one free file of ${inMegabytes(bytes)}`;
  if (onlyHere()) throw say(`For this, ${who} needs ${what}, once. "Only on this Mac" is switched on, so the app stays offline. Switch it off, press the button again, and switch it on again afterwards.`);
  fs.mkdirSync(folder, { recursive: true });
  const { bavail, bsize } = fs.statfsSync(folder);
  if (bavail * bsize < bytes + room) throw say(`There is not enough room on this Mac for ${files > 1 ? `${files} files` : 'a file'} of ${inMegabytes(bytes)}. Make some room and press the button again.`);
}

// want: { from, version, file, bytes, sha256 } of a repository on Hugging Face. A download that broke off goes on where it was. check throws
// to stop. onProgress gets 0 to 1.
export async function bringFile(want, target, { who, check = () => {}, onProgress = () => {} }) {
  if (isWhole(target, want.bytes)) return target;
  mayBring(want.bytes, path.dirname(target), { who });
  const part = `${target}.part`;
  const base = process.env.NOSTALGIA_ADDONS_URL || 'https://huggingface.co';
  let trouble = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    check();
    if (attempt) await new Promise((r) => setTimeout(r, Number(process.env.NOSTALGIA_POLL_MS) || 2000 * attempt));
    let have = fs.existsSync(part) ? fs.statSync(part).size : 0;
    if (have > want.bytes) { fs.rmSync(part, { force: true }); have = 0; }
    try {
      if (have < want.bytes) {
        const stop = new AbortController();
        const watch = setInterval(() => { try { check(); } catch (err) { stop.abort(err); } }, 300);
        try {
          const res = await fetch(`${base}/${want.from}/resolve/${want.version}/${want.file}`, { signal: stop.signal, headers: have ? { range: `bytes=${have}-` } : {} });
          if (!res.ok || !res.body) throw new Error(`the server answered ${res.status}`);
          if (res.status !== 206) have = 0; // it begins again
          let got = have;
          const body = Readable.fromWeb(res.body);
          body.on('data', (d) => { got += d.length; onProgress(Math.min(1, got / want.bytes)); });
          await pipeline(body, fs.createWriteStream(part, { flags: have ? 'a' : 'w' }));
        } finally {
          clearInterval(watch);
        }
        check();
      }
      if (fs.statSync(part).size < want.bytes) continue;
      if (await sumOf(part, check) === want.sha256) {
        fs.renameSync(part, target);
        return target;
      }
      fs.rmSync(part, { force: true });
      trouble = new Error('it arrived damaged');
    } catch (err) {
      check(); // somebody pressed Stop
      trouble = err;
    }
  }
  throw say(`The free file for ${who} (${inMegabytes(want.bytes)}) could not be fetched: ${trouble?.message ?? 'the connection broke off'}. What arrived is kept, so press the button again when the Internet works.`);
}
