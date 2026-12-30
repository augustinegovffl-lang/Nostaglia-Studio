// Three free tools that measure in a clip what Gemma can't see or has to guess: whether somebody is still the same person, whether a thing is
// there, and whether feet slide over the ground. The app does without them. Each is fetched only when somebody presses its button, after
// reading how large it is, and each file is pinned to one version and checked.
//
// Their numbers were counted on 29 December 2026, on an online computer, before any of them was recommended. How that was done is in the
// README, and what a number means for a scene is decided in index.js.
import path from 'node:path';
import { bringFile, inMegabytes, isWhole, mayBring } from '../bring.js';
import { sightDir } from '../local.js';

export const TOOLS = {
  faces: {
    name: 'Faces', does: 'Tells whether somebody still has their own face, through a whole clip and from one scene to the next',
    files: {
      same: { from: 'opencv/face_recognition_sface', version: '3d7082438a6e4551e840c9b2bb60b71e8da4b524', file: 'face_recognition_sface_2021dec.onnx', bytes: 38696353, sha256: '0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79', by: 'SFace', licence: 'Apache 2.0' },
      looks: { from: 'onnx-community/dinov2-small', version: '8b1f705a3a7f6f062f6bdd21986c1583d3ef105d', file: 'onnx/model_quantized.onnx', bytes: 24446700, sha256: 'c179f8f7f592449c4c1bca4cd124a7538021428c5ffb89afde9503935b197efb', by: 'DINOv2 of Meta', licence: 'Apache 2.0' },
    },
  },
  things: {
    name: 'Things', does: 'Looks for whatever the plan of a scene names, such as "a red fuel can", and counts who is there when the video AI films your own characters',
    files: {
      things: { from: 'onnx-community/owlv2-base-patch16-ensemble-ONNX', version: '7516a13d8548c538079085d51907b8921e490dc8', file: 'onnx/model.onnx', bytes: 614219112, sha256: 'ca3ea10811d55cd8763058c6eaddec514bbb91cc07ab774a0db0775346aef732', by: 'OWLv2 of Google', licence: 'Apache 2.0' },
      words: { from: 'onnx-community/owlv2-base-patch16-ensemble-ONNX', version: '7516a13d8548c538079085d51907b8921e490dc8', file: 'tokenizer.json', bytes: 3642208, sha256: 'e277946093d72c7748281a6a344d6c79a5226c48954d6797dc36984aea23ac60', by: 'OWLv2 of Google', licence: 'Apache 2.0' },
    },
  },
  body: {
    name: 'Steps', does: 'Follows arms, legs and feet, and tells whether a foot on the ground slides and whether the legs take turns',
    files: {
      people: { from: 'SceneWorks/dwpose-onnx', version: 'c330a9609201343576b8b69d222e38c1486d2854', file: 'yolox_m_8xb8-300e_humanart-c2c7a14a.onnx', bytes: 101400344, sha256: '3dea6513388889f0fff4b77bf7a26013600321b9eb9ceb0e9a400a82572f5f23', by: 'YOLOX', licence: 'Apache 2.0' },
      points: { from: 'SceneWorks/dwpose-onnx', version: 'c330a9609201343576b8b69d222e38c1486d2854', file: 'rtmw-dw-x-l_simcc-cocktail14_270e-384x288_20231122.onnx', bytes: 229320930, sha256: 'bd033156e5104c4f5d2edfe0453e02661e30a2f3da453ec93c8764d561b83054', by: 'RTMW', licence: 'Apache 2.0' },
    },
  },
};
const files = (id) => Object.values(TOOLS[id].files);
export const placeOf = (id, key) => path.join(sightDir(), id, path.basename(TOOLS[id].files[key].file));
export const bytesOf = (id) => files(id).reduce((n, f) => n + f.bytes, 0);
export const hasTool = (id) => Object.entries(TOOLS[id].files).every(([key, f]) => isWhole(placeOf(id, key), f.bytes));
export const toolsHere = () => Object.keys(TOOLS).filter(hasTool);
// What scripts/sight/measure.py is told: where each file is, or null when its tool is not here.
export const filesHere = () => Object.fromEntries(Object.keys(TOOLS).flatMap((id) => Object.keys(TOOLS[id].files).map((key) => [key, hasTool(id) ? placeOf(id, key) : null])));

// ---------- Fetching one ----------
// This needs no turn in the queue, because no AI model runs meanwhile. Only one is fetched at a time.
let now = null; // { id, share, stopping, error }
const who = (id) => `the tool "${TOOLS[id].name}"`;
export const bringing = () => (now ? { id: now.id, share: Math.round(now.share * 1000) / 1000, error: now.error } : null);
export function bringTool(id) {
  const fail = (message, status) => Object.assign(new Error(message), { status });
  if (!Object.hasOwn(TOOLS, id)) throw fail('This tool is not known.', 404);
  if (now && !now.error) { if (now.id === id) return bringing(); throw fail(`${TOOLS[now.id].name} is being fetched. The next one can come after it.`, 409); }
  const left = Object.keys(TOOLS[id].files).filter((key) => !isWhole(placeOf(id, key), TOOLS[id].files[key].bytes));
  const bytes = left.reduce((n, key) => n + TOOLS[id].files[key].bytes, 0);
  if (!left.length) return null;
  mayBring(bytes, path.join(sightDir(), id), { who: who(id), files: left.length });
  const me = { id, share: 0, stopping: false, error: null };
  now = me;
  me.over = (async () => {
    let done = 0;
    for (const key of left) {
      const file = TOOLS[id].files[key];
      await bringFile(file, placeOf(id, key), { who: who(id), check: () => { if (me.stopping) throw new Error('stopped'); }, onProgress: (share) => { me.share = (done + share * file.bytes) / bytes; } });
      done += file.bytes;
    }
    now = null;
  })().catch((err) => { if (me.stopping) now = null; else me.error = err.message; });
  return bringing();
}
export async function stopBringing() {
  if (!now) return;
  now.stopping = true;
  if (now.error) now = null; else await now.over;
}
export const afterBringing = () => now?.over ?? Promise.resolve();

export const describeTools = () => Object.entries(TOOLS).map(([id, { name, does }]) => ({ id, name, does, size: inMegabytes(bytesOf(id)), here: hasTool(id), by: [...new Set(files(id).map((f) => f.by))], licence: [...new Set(files(id).map((f) => f.licence))] }));
