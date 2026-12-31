// Sends picture and video jobs to the local ComfyUI and saves the results.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { comfyDir, comfyUrl, ltxDir } from './local.js';

export const PICTURE = { width: 672, height: 1248 };
// Sides must divide by 64, because the video model works at half size first. full is what every video used so far, sharp has exactly the
// shape of the finished video. It takes about 1.7 times as long, and no more memory: at the end, both are worked out in pieces that fit
// into half of the Mac's. crisp, fine and finest are only offered once this Mac has proved that it can film them, see src/sizes.js.
export const CLIP_SIZES = {
  draft: { width: 320, height: 576 }, full: { width: 448, height: 832 }, crisp: { width: 512, height: 896 }, sharp: { width: 576, height: 1024 },
  fine: { width: 640, height: 1152 }, finest: { width: 704, height: 1280 },
};
export const SHARP_TIME = 1.7;
const FPS = 24;
const PREFIX = 'nostalgia-studio';

// How many pictures FLUX.2 klein copies from at once.
export const REFERENCES = 4;
export const newSeed = () => crypto.randomInt(2 ** 31);

// The video model only makes 8k+1 frames.
export const framesFor = (seconds) => Math.max(1, Math.round((seconds * FPS) / 8)) * 8 + 1;

// width, height, steps: only when they differ from the usual ones.
// images: what the picture is copied from, up to four. More than two need the app's own node, see scripts/nostalgia_take.py.
export function pictureGraph({ prompt, seed, width = PICTURE.width, height = PICTURE.height, steps = 4, image, reference, images = [image, reference].filter(Boolean) }) {
  const inputs = { pipeline: ['1', 0], prompt, width, height, steps, seed };
  const graph = {
    1: { class_type: 'RunnerKleinQ8', inputs: { model: 'FLUX.2-klein-4B-Q8' } },
    3: { class_type: 'RunnerGenerate', inputs: { ...inputs, image_strength: 0.3 } },
    4: { class_type: 'SaveImage', inputs: { images: ['3', 0], filename_prefix: `${PREFIX}/picture` } },
  };
  if (images.length) {
    const own = images.length > 2;
    graph[3] = { class_type: own ? 'NostalgiaEdit' : 'RunnerEdit', inputs };
    for (const [i, name] of images.slice(0, REFERENCES).entries()) {
      const node = i ? String(4 + i) : '2';
      graph[node] = { class_type: 'LoadImage', inputs: { image: name } };
      inputs[i === 0 ? 'image' : own ? `image_${i + 1}` : 'reference'] = [node, 0];
    }
  }
  return { graph, node: '4', recipe: { model: graph[1].inputs.model, width, height, steps, seed, prompt } };
}

// last: the picture that the clip ends on. It needs the app's own node, see scripts/nostalgia_take.py.
export function clipGraph({ prompt, seed, image, last, seconds, quality }) {
  const settings = { ...(CLIP_SIZES[quality] || CLIP_SIZES.full), num_frames: framesFor(seconds), seed, cfg_scale: 3.0, frame_rate: FPS };
  return {
    graph: {
      1: { class_type: 'LoadImage', inputs: { image } },
      2: {
        class_type: 'LTX2MLXModelLoader',
        inputs: { model_dir: 'dgrauet/ltx-2.3-mlx-q8', pipeline_type: 'distilled', low_ram: true, custom_model_dir: ltxDir() },
      },
      ...(last && { 4: { class_type: 'LoadImage', inputs: { image: last } } }),
      3: {
        class_type: last ? 'NostalgiaTake' : 'LTX2MLXGenerate',
        inputs: {
          pipeline: ['2', 0], prompt, image: ['1', 0], ...(last && { last: ['4', 0] }), ...settings, filename_prefix: `${PREFIX}/clip`,
        },
      },
    },
    node: '3',
    recipe: { model: 'LTX-2.3 distilled, 8-bit', ...settings, seconds, quality, prompt },
  };
}

// A clip that follows a rough film picture by picture, see src/encounter/film.js. It needs the app's own node, which reads its files from
// this computer: the add-ons, the rough film, the painted pictures and the end of the clip before.
export function followGraph({ prompt, seed, plan, width, height, frames }) {
  const settings = { width, height, num_frames: frames, seed, frame_rate: FPS };
  return {
    graph: { 1: { class_type: 'NostalgiaFollow', inputs: { model_dir: ltxDir(), prompt, plan: JSON.stringify(plan), ...settings, filename_prefix: `${PREFIX}/clip` } } },
    node: '1',
    recipe: { model: 'LTX-2.3 distilled, 8-bit, follows a rough film', ...settings, seconds: frames / FPS, prompt, plan },
  };
}

async function call(route, options = {}) {
  // ComfyUI can be slow to answer while a model is loading.
  const res = await fetch(comfyUrl() + route, { signal: AbortSignal.timeout(60000), ...options });
  if (!res.ok) {
    const text = await res.text();
    throw Object.assign(new Error(`The AI engine refused the job: ${text.slice(0, 600)}`), { refused: true });
  }
  return res;
}

// A ComfyUI that was already open before an update doesn't have the app's node yet.
export const canEndOnPicture = () => hasNode('NostalgiaTake');
export const canCopyFour = () => hasNode('NostalgiaEdit');
export const canFollow = () => hasNode('NostalgiaFollow');
async function hasNode(name) {
  try {
    return name in await (await call(`/object_info/${name}`)).json();
  } catch {
    return false;
  }
}

const json = (body) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export async function uploadImage(file) {
  const form = new FormData();
  form.append('image', new Blob([fs.readFileSync(file)], { type: 'image/png' }), `${PREFIX}-${crypto.randomUUID()}.png`);
  return (await (await call('/upload/image', { method: 'POST', body: form })).json()).name;
}

// Queue one job, wait for it, and save its file as target. checkStopped throws to stop waiting. Returns what the app's own node noted
// about a picture: { pictures: the sizes that arrived, memory: the most the model used, in bytes }, or null.
export async function runJob({ graph, node }, target, checkStopped) {
  const { prompt_id: id } = await (await call('/prompt', json({ prompt: graph }))).json();
  let entry;
  let failures = 0;
  while (!entry) {
    try {
      checkStopped();
    } catch (err) {
      await call(`/api/jobs/${id}/cancel`, json({})).catch(() => {});
      throw err;
    }
    await new Promise((r) => setTimeout(r, Number(process.env.NOSTALGIA_POLL_MS) || 1500));
    try {
      // Read the queue before the history, so a job that finishes in between isn't taken for lost.
      const queue = await (await call('/queue')).json();
      const waiting = [...queue.queue_running, ...queue.queue_pending].some((item) => item[1] === id);
      entry = (await (await call(`/history/${id}`)).json())[id];
      if (!entry && !waiting) throw Object.assign(new Error('lost'), { lost: true });
      failures = 0;
    } catch (err) {
      failures += 1;
      if (err.lost || failures >= 5) {
        throw Object.assign(new Error('The AI engine stopped in the middle of the job. Your Mac may have run out of memory.'), { engineLost: true });
      }
    }
  }
  if (entry.status?.status_str === 'error') {
    const info = (entry.status.messages || []).find(([kind]) => kind === 'execution_error')?.[1];
    throw new Error(`The AI engine could not finish: ${(info?.exception_message || 'no reason given').trim().slice(0, 600)}`);
  }
  const file = entry.outputs?.[node]?.images?.[0];
  if (!file) throw new Error('The AI engine finished but returned no file.');
  const query = new URLSearchParams({ filename: file.filename, subfolder: file.subfolder || '', type: file.type || 'output' });
  const data = Buffer.from(await (await call(`/view?${query}`)).arrayBuffer());
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data);
  // The app now has its own copy, so remove ComfyUI's to save space.
  if (file.subfolder === PREFIX && file.type === 'output') {
    fs.rmSync(path.join(comfyDir(), 'output', PREFIX, path.basename(file.filename)), { force: true });
  }
  try {
    return JSON.parse(Object.values(entry.outputs).find((o) => o.report)?.report[0] || 'null');
  } catch {
    return null;
  }
}
