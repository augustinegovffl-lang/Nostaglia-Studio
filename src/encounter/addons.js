// Two small free add-ons for the video model that is on the Mac already. They teach it to follow a rough film of the 3D stage: one makes it
// look real, the other reads how far away everything is. Nothing is fetched before somebody wants to film and has read how large it is.
// Each file is pinned to one version and checked, so it is always exactly the one that was agreed on.
import path from 'node:path';
import { bringFile, isWhole } from '../bring.js';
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
export const hasAddon = (id) => isWhole(addonFile(id), ADDONS[id].bytes);
export const megabytes = (id) => Math.round(ADDONS[id].bytes / 1e6);

// Brings one add-on, unless it is there. A download that broke off goes on where it was. check throws to stop. onProgress gets 0 to 1.
export const bringAddon = (id, more = {}) => bringFile(ADDONS[id], addonFile(id), { ...more, who: 'the video AI' });
