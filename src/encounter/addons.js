// Two small free add-ons for the video model that is on the Mac already. They teach it to follow a rough film of the 3D stage: one makes it
// look real, the other reads how far away everything is. Nothing is fetched before somebody wants to film and has read how large it is.
// Each file is pinned to one version and checked, so it is always exactly the one that was agreed on.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { onlyHere } from '../alone.js';
import { comfyDir } from '../local.js';

export const ADDONS = {
  real: {
    from: 'fal/LTX-2.3-3DREAL-LoRA', version: 'ec65f04eb6cb0bac1bb66fe69a0b94aa8b30d979', file: '3DREAL-light.safetensors', bytes: 163708856,
    sha256: '7b9fcafef8d06002f24cc8616a21b73303275c76e729900d7702866ce8fa4c66', does: 'turns a rough 3D film into a real-looking one',
  },
  strong: {
    from: 'fal/LTX-2.3-3DREAL-LoRA', version: 'ec65f04eb6cb0bac1bb66fe69a0b94aa8b30d979', file: '3DREAL-strong-v2.safetensors', bytes: 327287352,
    sha256: '4390b938a82fcc3541954b307625f76fdd8beed484a0f4f2397ae4e5cdc6bb1f', does: 'does the same, but changes more',
  },
  depth: {
    from: 'Lightricks/LTX-2.3-22b-IC-LoRA-Union-Control', version: '20a580c8606c06a0988d40375a61309e0fe5893d', file: 'ltx-2.3-22b-ic-lora-union-control-ref0.5.safetensors', bytes: 654465352,
    sha256: 'a1b888a87f661d27f08b394ae559e8e1050be33900bcc36a5cdf659e48f88d18', does: 'follows how far away everything is',
  },
};
const place = () => path.join(comfyDir(), 'models', 'loras');
export const addonFile = (id) => path.join(place(), ADDONS[id].file);
export const hasAddon = (id) => { const f = addonFile(id); return fs.existsSync(f) && fs.statSync(f).size === ADDONS[id].bytes; };
export const megabytes = (id) => Math.round(ADDONS[id].bytes / 1e6);

async function sumOf(file, check) {
  const sum = createHash('sha256');
  for await (const part of fs.createReadStream(file, { highWaterMark: 4 << 20 })) { sum.update(part); check(); }
  return sum.digest('hex');
}
const say = (message) => Object.assign(new Error(message), { plain: true });

// Brings one add-on, unless it is there. A download that broke off goes on where it was. check throws to stop. onProgress gets 0 to 1.
export async function bringAddon(id, { check = () => {}, onProgress = () => {} } = {}) {
  const want = ADDONS[id];
  const target = addonFile(id);
  if (hasAddon(id)) return target;
  const size = `${megabytes(id)} MB`;
  if (onlyHere()) throw say(`For this, the video AI needs one free file of ${size}, once. "Only on this Mac" is switched on, so the app stays offline. Switch it off, press the button again, and switch it on again afterwards.`);
  fs.mkdirSync(place(), { recursive: true });
  const { bavail, bsize } = fs.statfsSync(place());
  if (bavail * bsize < want.bytes + 2e9) throw say(`There is not enough room on this Mac for a file of ${size}. Make some room and press the button again.`);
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
  throw say(`The free file for the video AI (${size}) could not be fetched: ${trouble?.message ?? 'the connection broke off'}. What arrived is kept, so press the button again when the Internet works.`);
}
