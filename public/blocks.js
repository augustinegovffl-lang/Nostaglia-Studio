// The 3D side of the page: small pictures of each shot, and drawing shots for the finished video.
import { MOMENT_TIMES } from './stage-words.js';
import { createStage } from './stage.js';

const wait = (ms = 0) => new Promise((resolve) => { setTimeout(resolve, ms); });
// The graphics chip lets go of everything when it is reset, for example as the Mac wakes up. The browser gives an empty canvas back a moment later, and most comes into it
// again by itself. But what was painted only once, such as the light that a 3D figure stands in, is missing from then on, and nothing says so: their clothes are dark. So
// it counts that this has happened, and not how it is now.
const letGo = new WeakSet(); // the canvases that this has happened to
const newCanvas = () => { const canvas = document.createElement('canvas'); canvas.addEventListener('webglcontextlost', () => letGo.add(canvas)); return canvas; };
const isWhole = (canvas) => !letGo.has(canvas) && !canvas.getContext('webgl2')?.isContextLost();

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

// ---------- The film look ----------
// Its engine builds a whole town, so it is only loaded when somebody uses it.
const LESS = { sunMap: 1024, skyMap: 512, tufts: 2500 }; // small pictures don't show finer shadows and grass
async function openEpisode(plan, { width, height }) {
  const { createEpisode } = await import('./film/director.js');
  const canvas = newCanvas();
  return { canvas, episode: await createEpisode(canvas, plan, { width, height, ...(height < 1200 && LESS) }) };
}

// One picture for every cut of a line, so a story can be looked at before anything is filmed.
const stills = new Map(); // what is in the line -> its pictures
let table = null; // the episode they are taken from
export const readyStills = (key) => stills.get(key);
// film: { key, episode, lines } from the server. wanted() says if somebody is still waiting for them.
export function takeStills(film, id, wanted) {
  const { key, stills: frames } = film.lines[id];
  line = line.then(async () => {
    if (stills.has(key) || drawing || !wanted()) return;
    if (table?.key !== film.key) {
      clearTable();
      table = { key: film.key, ...(await openEpisode(film.episode, { width: 360, height: 640 })) };
    }
    const pictures = [];
    for (const frame of frames) {
      await wait();
      if (drawing) return clearTable(); // a video goes first, and these pictures come when it is done
      table.episode.draw(frame, { passes: 6, captions: false });
      pictures.push(table.canvas.toDataURL('image/jpeg', 0.88));
    }
    if (stills.size > 400) stills.clear();
    stills.set(key, pictures);
  }).catch((err) => { console.error(err); stills.set(key, []); clearTable(); });
  return line.then(() => stills.get(key));
}
function clearTable() {
  table?.episode.close();
  table = null;
}

// ---------- Drawing for the video ----------
const BATCH = 8;
const page = crypto.randomUUID();
let drawing = false;
// When the page is closed or loaded again, the next one can take over right away.
window.addEventListener('pagehide', () => { if (drawing) navigator.sendBeacon(`/api/draw/left?page=${page}`, new Blob(['{}'], { type: 'application/json' })); });

// Something that can draw any picture of a job: the whole episode in the film look, a meeting seen through the viewer's own eyes, a scene of
// somebody's own files, or the stage of the older 3D looks.
async function openStudio(job) {
  if (job.composition) {
    const { createComposition } = await import('./composite/engine.js');
    const canvas = newCanvas();
    const scene = await createComposition(canvas, { width: job.width, height: job.height, clear: job.clear === true });
    return {
      canvas,
      begin: (now) => scene.lay(now.composition),
      measure: async (now) => (await import('./composite/check.js')).checkScene(scene, now),
      async draw(i, { first = 0, fps, passes, only }) {
        const t = (first + i) / fps;
        await scene.ready(t);
        scene.draw(t, { passes, fps, only, seed: first + i });
        scene.soon(t + 1 / fps, 6);
      },
      close: () => scene.close(),
    };
  }
  if (job.encounter) {
    const { createEncounter } = await import('./encounter/encounter.js');
    const canvas = newCanvas();
    const meeting = await createEncounter(canvas, job.encounter, { width: job.width, height: job.height });
    let laid = ''; // which painted pictures are laid onto the stage
    return {
      canvas,
      async begin({ paintings }) {
        const wanted = JSON.stringify(paintings ?? '');
        if (!paintings || wanted === laid) return;
        await meeting.bring(paintings);
        laid = wanted;
      },
      draw: (i, { times, others, fps, mode, passes, shutter, glass }) => meeting.draw(times ? times[i] : i / fps, { mode, passes, shutter, glass, other: others?.[i] }),
      close: () => meeting.close(),
    };
  }
  if (job.episode) {
    const { canvas, episode } = await openEpisode(job.episode, job);
    return { canvas, measure: (now) => measured(episode, now), draw: (i, now) => episode.draw(now.first + i, now), close: () => episode.close() };
  }
  const canvas = newCanvas();
  const stage = createStage(canvas, { theme: job.look, width: job.width, height: job.height });
  return { canvas, begin: (now) => stage.show(now.stage, now.cast, now.seconds), draw: (i, now) => stage.draw(i / now.fps), close: () => stage.close() };
}
// The town knows where every foot, every head and every word is, so nobody has to guess that from the finished picture. Without it the video
// is made all the same, and its report says that nobody measured this.
async function measured(episode, { first, frames, fps }) {
  try {
    const { measurePart } = await import('./film/check.js');
    return measurePart(episode, { from: first / fps, to: (first + frames) / fps });
  } catch (err) {
    console.error(err);
    return null;
  }
}
const studioKey = (job) => (job.composition ? `${job.compositionKey} ${job.width} ${job.clear === true}` : job.encounter ? `${job.encounterKey} ${job.width}` : job.episode ? `${job.episodeKey} ${job.width}` : job.look);

// Runs while a video is being made. Waiting happens on the server, because browsers slow down timers in hidden tabs.
export async function drawWhile(busy, api) {
  if (drawing) return;
  drawing = true;
  let big = null;
  clearTable(); // one town at a time
  try {
    while (await busy()) {
      const { drawing: job } = await api(`/api/draw?page=${page}`);
      if (!job) continue;
      try {
        if (big?.key !== studioKey(job) || !isWhole(big.canvas)) {
          big?.close();
          big = null;
          big = { key: studioKey(job), ...(await openStudio(job)) };
        }
        await drawShot(big, job, api);
      } catch (err) {
        if (err.fromServer) continue; // stopped, or another page took over
        console.error(err);
        big?.close(); // whatever is wrong with it, the next shot gets a new one
        big = null;
        await api(`/api/draw/${job.id}/failed?page=${page}`, { method: 'POST', body: { message: err.message } });
      }
    }
  } catch { /* the app was closed; the banner says so */ } finally {
    big?.close();
    drawing = false;
  }
}

async function drawShot({ canvas, begin, measure, draw }, job, api) {
  await begin?.(job);
  const facts = await measure?.(job);
  if (facts) await api(`/api/draw/${job.id}/measured?page=${page}`, { method: 'POST', body: facts });
  const type = job.png ? 'image/png' : 'image/jpeg';
  let sending = null;
  for (let from = 0; from < job.frames; from += BATCH) {
    const pictures = [];
    for (let i = from; i < Math.min(job.frames, from + BATCH); i += 1) {
      await draw(i, job);
      const picture = await new Promise((resolve) => { canvas.toBlob(resolve, type, 0.95); });
      if (!isWhole(canvas)) throw new Error('the graphics chip has let go of it'); // the picture is black, or not all of it is there
      if (!picture) throw new Error('no picture came out');
      pictures.push(picture);
    }
    await sending; // send one batch while drawing the next
    sending = api(`/api/draw/${job.id}/frames?page=${page}&from=${from}&count=${pictures.length}`, { method: 'POST', raw: new Blob(pictures), type });
    sending.catch(() => {}); // reported by the await above or below
  }
  await sending;
}
