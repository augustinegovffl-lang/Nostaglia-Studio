// The 3D side of the page: small previews of each shot, and drawing shots for the finished video.
import { MOMENT_TIMES } from './stage-words.js';
import { createStage } from './stage.js';

const wait = (ms = 0) => new Promise((resolve) => { setTimeout(resolve, ms); });
const newCanvas = () => document.createElement('canvas');

// ---------- Previews ----------
const previews = new Map(); // what is in the shot -> picture
let small = null; // the stage that draws them, for one look at a time
let line = Promise.resolve();

const keyOf = (shot, cast, look) => JSON.stringify([shot, cast, look]);
export const readyPreview = (shot, cast, look) => previews.get(keyOf(shot, cast, look));

// Previews are drawn one after the other, so the page keeps responding.
export function preview(shot, cast, look) {
  const key = keyOf(shot, cast, look);
  const [frozenShot, frozenCast] = JSON.parse(key);
  line = line.then(async () => {
    if (previews.has(key)) return;
    await wait();
    if (small?.look !== look) {
      small?.stage.close();
      const canvas = newCanvas();
      small = { look, canvas, stage: createStage(canvas, { theme: look, width: 360, height: 640 }) };
    }
    small.stage.show(frozenShot, frozenCast);
    small.stage.draw(shot.moment ? (MOMENT_TIMES[shot.moment](2).at(-1) ?? 0.9) + 0.25 : 1, { blinks: false });
    if (previews.size > 300) previews.clear();
    previews.set(key, small.canvas.toDataURL('image/jpeg', 0.85));
  }).catch((err) => { console.error(err); previews.set(key, null); });
  return line.then(() => previews.get(key));
}

// ---------- Drawing for the video ----------
const BATCH = 8;
const page = crypto.randomUUID();
let drawing = false;

// Runs while a video is being made. Waiting happens on the server, because browsers slow down timers in hidden tabs.
export async function drawWhile(busy, api) {
  if (drawing) return;
  drawing = true;
  let big = null;
  try {
    while (await busy()) {
      const { drawing: job } = await api(`/api/draw?page=${page}`);
      if (!job) continue;
      try {
        if (big?.look !== job.look) {
          big?.stage.close();
          const canvas = newCanvas();
          big = { look: job.look, canvas, stage: createStage(canvas, { theme: job.look, width: job.width, height: job.height }) };
        }
        await drawShot(big, job, api);
      } catch (err) {
        if (err.fromServer) continue; // stopped, or another page took over
        console.error(err);
        await api(`/api/draw/${job.id}/failed?page=${page}`, { method: 'POST', body: { message: err.message } });
      }
    }
  } catch { /* the app was closed; the banner says so */ } finally {
    big?.stage.close();
    drawing = false;
  }
}

async function drawShot({ canvas, stage }, job, api) {
  stage.show(job.stage, job.cast, job.seconds);
  let sending = null;
  for (let from = 0; from < job.frames; from += BATCH) {
    const pictures = [];
    for (let i = from; i < Math.min(job.frames, from + BATCH); i += 1) {
      stage.draw(i / job.fps);
      pictures.push(await new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no picture came out'))), 'image/jpeg', 0.93);
      }));
    }
    await sending; // send one batch while drawing the next
    sending = api(`/api/draw/${job.id}/frames?page=${page}&from=${from}&count=${pictures.length}`, { method: 'POST', raw: new Blob(pictures), type: 'image/jpeg' });
    sending.catch(() => {}); // reported by the await above or below
  }
  await sending;
}
