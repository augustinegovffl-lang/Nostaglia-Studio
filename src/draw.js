// 3D shots are drawn by a page of the app, because the browser can use the Mac's graphics chip: by one that the app opens itself in a browser
// without a window, see drawer.js, or by the one that somebody has open.
// The page asks for a shot, sends its frames as JPEGs, or as PNGs when every colour has to stay exactly as it is, and FFmpeg turns them
// into a clip here.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { closeDrawer, drawerDrew, drawerFailed, drawerIsOpen, drawsAlone, isDrawer, knowsDrawing, openDrawer } from './drawer.js';
import { after, atMost } from './ends.js';
import { newId } from './storage.js';
import { FILM, videoCodec } from './film.js';
import { workClock } from './local.js';
import { FFMPEG } from './video.js';

const WAIT_MS = 20000; // how long the page's question stays open when there is nothing to draw
const HANDOVER_MS = 8000; // another page may take over a shot after this much silence
const FILM_HANDOVER_MS = 90000; // building the whole town for the film look takes a while
const GIVE_UP_MS = () => Number(process.env.NOSTALGIA_DRAW_WAIT_MS) || 5 * 60 * 1000;

const SAVING = () => Number(process.env.NOSTALGIA_SAVE_MS) || 60000; // more than FFmpeg ever needs for the pictures that it was given

// job.seen is a time of workClock(), which stands still while the Mac sleeps. With its lid closed the page sleeps too, and draws on afterwards.
let job = null;
let waiting = []; // pages asking for work
let asked = 0; // when a page last wanted something from the app

const problem = (status, message) => Object.assign(new Error(message), { status });

// Whether the app is open in a browser right now. A page that is in the background asks less often.
const GONE_MS = 5 * 60 * 1000;
export const pageAsks = () => { asked = Date.now(); };
export const pageIsOpen = () => Date.now() - asked < GONE_MS;
// Whether a 3D film can be made right now.
export const canDraw = () => pageIsOpen() || drawsAlone() !== 'no';
const ALONE_MS = () => Number(process.env.NOSTALGIA_DRAWER_AFTER_MS) || 6000; // an open page takes a shot right away

// Draw one shot. shot: { stage, cast, look, seconds }, or for the film look { episode, first, frames, width, height, fps, ... }
// from src/town-episode.js, for a meeting { encounter, encounterKey, frames, width, height, fps, ... } from src/encounter/film.js, or for a scene of
// somebody's own files { composition, compositionKey, frames, width, height, fps, ... } from src/composite/film.js.
// png: whether the pictures come as PNGs. codec: how FFmpeg saves it. onProgress gets a number from 0 to 1. measured: gets what the page
// measured in the 3D scene of this shot, when it did.
export async function drawClip({ measured = null, ...shot }, target, { check, onProgress, codec }) {
  codec ||= [...await videoCodec(), '-pix_fmt', 'yuv420p'];
  const whole = { ...FILM, ...shot };
  const frames = whole.frames ??= Math.ceil(shot.seconds * whole.fps);
  try {
    await new Promise((resolve, reject) => {
      job = {
        id: newId(), public: whole, target, codec, frames, got: 0, page: null, seen: workClock(), handover: shot.episode || shot.encounter || shot.composition ? FILM_HANDOVER_MS : HANDOVER_MS, ffmpeg: null, onProgress, measured, resolve, reject,
      };
      job.timer = setInterval(() => {
        try {
          check();
          const quiet = workClock() - job.seen;
          if (!drawerIsOpen() && (job.page ? quiet > job.handover : drawsAlone() === 'yes' || quiet > ALONE_MS())) openDrawer(); // the page may have fallen asleep in the middle of it
          if (quiet > GIVE_UP_MS()) throw Object.assign(new Error('The shots are drawn by this page, so it has to stay open.'), { page: true });
        } catch (err) {
          reject(err);
        }
      }, 250);
      for (const wake of waiting.splice(0)) wake();
    });
  } catch (err) {
    fs.rmSync(target, { force: true });
    throw err;
  } finally {
    clearInterval(job.timer);
    job.ffmpeg?.kill('SIGKILL');
    job = null;
  }
}

function offer(page, alone) {
  if (job?.got === job?.frames) return null; // nothing to draw, or FFmpeg is saving the last frames
  if (alone && !isDrawer(page)) return null; // it was closed while it waited
  if (!alone && (!job.page || isDrawer(job.page)) && drawsAlone() === 'yes') return null; // the app does it itself, and the open page has its hands free
  if ((job.page && job.page !== page && workClock() - job.seen < job.handover)) return null;
  Object.assign(job, { page, seen: workClock(), got: 0, first: null });
  // Always from the first frame, also when a page was reloaded halfway.
  job.ffmpeg?.kill('SIGKILL');
  const fps = String(job.public.fps);
  const ffmpeg = spawn(FFMPEG(), ['-y', '-hide_banner', '-loglevel', 'error', ...(job.public.png ? ['-f', 'image2pipe', '-c:v', 'png'] : ['-f', 'mjpeg']), '-framerate', fps, '-i', '-',
    ...job.codec, '-r', fps, job.target], { stdio: ['pipe', 'ignore', 'pipe'] });
  const mine = job;
  let err = '';
  ffmpeg.stderr.on('data', (d) => { err = (err + d).slice(-1000); });
  ffmpeg.stdin.on('error', () => {}); // the close handler reports what went wrong
  ffmpeg.on('error', mine.reject);
  ffmpeg.on('close', (code) => {
    if (mine.ffmpeg !== ffmpeg) return;
    if (code === 0 && mine.got === mine.frames) {
      if (mine.first && mine.got > mine.first.got) drawerDrew(mine.page, { pictures: mine.got - mine.first.got, seconds: (mine.seen - mine.first.at) / 1000, width: mine.public.width, height: mine.public.height });
      mine.resolve();
    }
    else if (ffmpeg.late && !mine.again) onceMore(mine); // it hung, which happens once in a few thousand times
    else mine.reject(new Error(err.trim().split('\n').pop() || 'FFmpeg could not save the drawn shot.'));
  });
  job.ffmpeg = ffmpeg;
  return { id: job.id, ...job.public };
}

// The page's question "is there anything to draw?". It is answered as soon as there is.
// gone: a signal for when the page closes while it waits, so that no shot is given to a page that isn't there. alone: it is the page that
// the app has opened itself, so nobody looks at it.
export async function nextDrawing(page, gone, { alone = false } = {}) {
  if (!alone) pageAsks();
  const found = offer(page, alone);
  if (found) return found;
  await new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      gone?.removeEventListener('abort', done);
      waiting = waiting.filter((wake) => wake !== done);
      resolve();
    };
    const timer = setTimeout(done, WAIT_MS);
    timer.unref();
    gone?.addEventListener('abort', done);
    waiting.push(done);
  });
  return gone?.aborted ? null : offer(page, alone);
}

export async function takeFrames({ id, page, from, count, bytes }) {
  if (!job || job.id !== id || job.page !== page || job.got !== from || from + count > job.frames || !(count > 0)) throw problem(409, 'That shot is no longer being drawn.');
  job.got += count;
  job.seen = workClock();
  job.first ??= { at: job.seen, got: job.got }; // how fast it draws is counted from here on, without the time that the town takes to stand
  job.onProgress(job.got / job.frames);
  const { ffmpeg, frames, got } = job;
  if (!ffmpeg.stdin.write(bytes)) {
    await new Promise((resolve) => {
      const inTime = after(SAVING(), () => { ffmpeg.late = true; ffmpeg.kill('SIGKILL'); });
      const done = () => {
        inTime();
        ffmpeg.stdin.off('drain', done);
        ffmpeg.off('close', done);
        resolve();
      };
      ffmpeg.stdin.on('drain', done);
      ffmpeg.on('close', done);
    });
  }
  if (got === frames) atMost(ffmpeg, SAVING()).stdin.end();
}

// What the page found out about the positions in the 3D scene, see measurePart in public/film/check.js. Only what is needed is kept.
export function takeMeasured({ id, page, facts }) {
  if (!job || job.id !== id || job.page !== page) throw problem(409, 'That shot is no longer being drawn.');
  job.seen = workClock();
  const number = (v) => (Number.isFinite(v) ? v : 0);
  const word = (v) => String(v ?? '').slice(0, 160);
  const list = (v, most) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').slice(0, most) : []);
  job.measured?.({
    moments: number(facts?.moments),
    found: list(facts?.found, 40).map((x) => ({ at: number(x.at), kind: word(x.kind), who: word(x.who), text: word(x.text), bad: number(x.bad), times: number(x.times) })),
    doubles: list(facts?.doubles, 12).map((x) => ({ at: number(x.at), who: word(x.who), times: number(x.times) })),
  });
}

export function drawingFailed({ id, page, message }) {
  if (job?.id !== id || job.page !== page || drawerFailed(page, String(message).slice(0, 200))) return;
  // Something came in between. The graphics chip lets go of everything when it is reset, for example as the Mac wakes up, and can draw again a moment later. A browser
  // that saw this may not be allowed to draw for a while, so the app opens a new one.
  if (!job.again) {
    if (isDrawer(page)) closeDrawer();
    onceMore(job);
    return;
  }
  job.reject(new Error(`The browser could not draw this shot (${String(message).slice(0, 200)}). Try opening the app in Chrome or Safari.`));
}
// A shot is drawn one more time, from its first picture. A second time in the same shot is no accident any more, and somebody hears of it.
function onceMore(mine) {
  mine.ffmpeg?.kill('SIGKILL');
  Object.assign(mine, { again: true, got: 0, page: null, ffmpeg: null, seen: workClock() });
  for (const wake of waiting.splice(0)) wake();
}

// The page was closed or reloaded, so another one can go on right away.
export function pageLeft(page, { alone = false } = {}) {
  if (!alone) asked = 0; // another one that is still open says so in a moment
  if (job?.page !== page) return;
  job.page = null;
  for (const wake of waiting.splice(0)) wake();
}
knowsDrawing({
  // The next browser gets its own time, and an open page may take the shot when there is none.
  gone: (page) => { if (!job) return; if (drawsAlone() !== 'no') job.seen = workClock(); if (page && job.page === page) job.page = null; for (const wake of waiting.splice(0)) wake(); },
  seen: (page) => (page !== null && job?.page === page && job.got < job.frames ? job.seen : null),
});
