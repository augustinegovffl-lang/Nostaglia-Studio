// What can be measured in a clip or a finished video, without any AI: is it black, does it stand still, does the picture jump where no
// cut was planned, does it flash, do the colours run away, is it loud enough. It takes a second or two.
//
// Whether a scene is good can't be measured. Who is in it, whether they look right and whether the movement makes sense is for somebody
// to look at, and nothing here ever counts as a yes.
import { spawn } from 'node:child_process';
import { atMost, lateBy } from './ends.js';
import { LIKE_OTHERS, ONLY_WORLD, probe } from './film.js';
import { FFMPEG } from './video.js';

const WIDE = 180; // the pictures are looked at this small
const CUT = 10; // how different two neighbours are at a cut. Movement stays below 6, every cut in the finished videos was above 15.
const DARK = { all: 42, brightest: 62 }; // from 0 to 255. A good night scene has 49 and 77, one in which nobody saw anything had 35 and 48.
const LONG = 15 * 60000; // nothing here takes that long, so whatever does hangs
const round = (n, by = 100) => Math.round(n * by) / by;

const say = (args) => new Promise((resolve, reject) => {
  const child = atMost(spawn(FFMPEG(), args, { stdio: ['ignore', 'pipe', 'pipe'] }), LONG);
  let [out, err] = ['', ''];
  child.stdout.setEncoding('utf8').on('data', (d) => (out += d));
  child.stderr.setEncoding('utf8').on('data', (d) => (err += d));
  child.on('error', reject);
  child.on('close', (code) => (code !== 0 ? reject(new Error(child.late ? lateBy('Looking at it', LONG) : err.trim().split('\n').pop() || 'the video could not be read')) : resolve({ out, err })));
});

// One line for every picture: when, how different from the one before, how light, which colour.
function framesIn(text) {
  const frames = [];
  for (const line of text.split('\n')) {
    const time = line.match(/pts_time:([\d.]+)/);
    if (time) { frames.push({ at: Number(time[1]) }); continue; }
    // A number close to nothing comes as 5.2e-05. That is a picture that stands still, and not one that moves by 5.2.
    const [, key, value] = line.match(/^lavfi\.(?:signalstats|scd)\.(\w+)=([-\d.]+(?:e[-+]?\d+)?)/) ?? [];
    if (key) frames.at(-1)[{ score: 'jump', YAVG: 'light', YHIGH: 'bright', UAVG: 'u', VAVG: 'v', YDIF: 'moves' }[key] ?? key] = Number(value);
  }
  return frames;
}
// Stretches of at least so many seconds in which something is true for every picture.
function stretches(frames, is, least) {
  const found = [];
  let from = null;
  const step = frames.length > 1 ? (frames.at(-1).at - frames[0].at) / (frames.length - 1) : 0;
  frames.forEach((f, i) => {
    if (is(f, i)) from ??= f.at;
    const over = from !== null && (!is(f, i) || i === frames.length - 1);
    if (!over) return;
    const to = is(f, i) ? f.at + step : f.at;
    if (to - from >= least) found.push({ from: round(from), to: round(to) });
    from = null;
  });
  return found;
}
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
const mean = (list) => list.reduce((n, v) => n + v, 0) / Math.max(1, list.length);

// Everything that was measured. cuts: when the picture is supposed to change, in seconds.
export async function measure(file, { cuts = [] } = {}) {
  const { seconds, video, audio, width, height, fps } = await probe(file);
  if (!video) throw new Error('there is no picture in this file');
  // With twice as many pictures a second, only half as much moves from one to the next. So of those, every other one is looked at.
  const some = fps > 36 ? `fps=${Math.round(fps) / 2},` : '';
  const { out, err } = await say([
    '-hide_banner', '-nostats', '-i', file,
    '-map', '0:v:0', '-vf', `${some}scale=${WIDE}:-2,scdet=t=100,signalstats,metadata=mode=print:file=-`, '-f', 'null', '-',
    ...(audio ? ['-map', '0:a:0', '-af', 'silencedetect=noise=-42dB:d=1,ebur128=peak=true:framelog=quiet', '-f', 'null', '-'] : []),
  ]);
  const frames = framesIn(out);
  if (!frames.length) throw new Error('there is no picture in this file');
  const planned = (at) => cuts.some((c) => Math.abs(c - at) < 0.15);
  const jumps = frames.filter((f) => f.jump >= CUT).map((f) => f.at);
  const isJump = new Set(jumps);
  // A flash is light and gone again within a tenth of a second or two.
  const flashes = frames.filter((f, i) => {
    const [a, b] = [frames[i - 1], frames.slice(i + 1, i + 5)];
    return a && b.length && Math.abs(f.light - a.light) > 20 && b.some((x) => Math.abs(x.light - a.light) < 8) && b.some((x) => Math.sign(x.light - f.light) === -Math.sign(f.light - a.light));
  }).map((f) => round(f.at));
  const [first, last] = [frames.slice(0, 6), frames.slice(-6)];
  // Many clips stand for a moment before anything in them moves.
  const usual = middle(frames.slice(1).map((f) => f.moves));
  const wakes = usual < 0.35 ? 0 : frames[Math.max(0, frames.findIndex((f, i) => i > 0 && f.moves > usual * 0.35) - 1)].at;
  // Pictures that only repeat the one before, while everything around them moves. A movement with many of them looks like it stutters.
  const between = frames.filter((f, i) => i > 0 && i < frames.length - 1 && !isJump.has(f.at) && !isJump.has(frames[i + 1].at) && frames[i + 1].moves > 0.4 && !(i > 1 && isJump.has(frames[i - 1].at)));
  const twice = between.filter((f) => f.moves < 0.25 * frames[frames.indexOf(f) + 1].moves).length;
  const away = (key) => mean(last.map((f) => f[key])) - mean(first.map((f) => f[key]));
  const colour = (some) => Object.fromEntries(['light', 'u', 'v'].map((key) => [key, round(mean(some.map((f) => f[key])), 10)]));
  const number = (name) => { const m = [...err.matchAll(new RegExp(`${name}:\\s+(-?[\\d.]+|-inf) (?:LUFS|dBFS)`, 'g'))].at(-1)?.[1]; return m === undefined ? null : Number(m.replace('-inf', '-99')); };
  const quiet = [...err.matchAll(/silence_start: (-?[\d.]+(?:e[-+]?\d+)?)[\s\S]*?silence_end: ([\d.]+)/g)].map(([, from, to]) => ({ from: round(Math.max(0, Number(from))), to: round(Number(to)) }));
  return {
    seconds: round(seconds), width, height, cuts: jumps.map((at) => round(at)),
    dark: stretches(frames, (f) => f.light < DARK.all && f.bright < DARK.brightest, 0.25),
    frozen: stretches(frames, (f, i) => (i ? f.moves < 0.06 : frames[1]?.moves < 0.06) && !isJump.has(f.at), 0.7),
    jumps: jumps.filter((at) => !planned(at)).map((at) => round(at)),
    missing: cuts.filter((c) => !jumps.some((at) => Math.abs(c - at) < 0.15)).map((c) => round(c)),
    flashes, wakes: round(wakes), repeats: between.length > 12 ? round(twice / between.length) : 0, moves: round(usual), light: round(mean(frames.map((f) => f.light)), 10),
    drift: { light: round(away('light'), 10), colour: round(Math.hypot(away('u'), away('v')), 10) }, starts: colour(first), ends: colour(last),
    sound: audio ? { loudness: number('I'), peak: number('Peak'), silent: quiet } : null,
  };
}

// The light and the colours of a single picture, in the numbers that measure() has for the beginning and the end of a clip: { light, u, v }.
export async function tonesOf(file) {
  const { out } = await say(['-hide_banner', '-nostats', '-i', file, '-frames:v', '1', '-vf', `scale=${WIDE}:-2:out_color_matrix=bt709:out_range=tv,format=yuv420p,signalstats,metadata=mode=print:file=-`, '-f', 'null', '-']);
  const [{ light, u, v }] = framesIn(out);
  return { light, u, v };
}

// How loud some parts of a file are for people, in LUFS: [[from, to], ...] in seconds, such as the words of somebody who only says something now and then. It is
// worked out as for a whole file, so neither the pauses in them count nor what is heard between them. Null when nothing is heard there.
export async function loudnessDuring(file, parts) {
  const { err } = await say(['-hide_banner', '-nostats', '-i', file, '-map', '0:a:0', '-af', 'ebur128=framelog=info', '-f', 'null', '-']);
  // One line for every tenth of a second. It tells how loud the 0.4 seconds before it were.
  const all = [...err.matchAll(/ t: *([\d.]+) .*? M: *(-?[\d.]+) /g)].map(([, at, is]) => ({ at: Number(at) - 0.2, power: 10 ** (Number(is) / 10) }));
  const mean = (list) => list.reduce((n, x) => n + x.power, 0) / list.length;
  const heard = all.filter(({ at, power }) => power > 1e-7 && parts.some(([from, to]) => at >= from && at <= to));
  return heard.length ? round(10 * Math.log10(mean(heard.filter((x) => x.power > mean(heard) / 10))), 10) : null;
}

// ---------- What is wrong with it ----------
// Whether the light or the colours of a clip run away from its beginning to its end. turns: how much they change by themselves, because the camera looks
// somewhere else: { light, u, v }. A clip may do as much of that as it likes.
const TURNS = { light: 25, colour: 5 };
export function runsAway({ drift, starts, ends }, turns = null) {
  if (!turns || !starts || !ends) return drift.colour > TURNS.colour || Math.abs(drift.light) > TURNS.light;
  const [light, u, v] = ['light', 'u', 'v'].map((key) => ends[key] - starts[key]);
  const long = turns.u ** 2 + turns.v ** 2;
  const share = long ? Math.min(1, Math.max(0, (u * turns.u + v * turns.v) / long)) : 0;
  return Math.hypot(u - share * turns.u, v - share * turns.v) > TURNS.colour || light > Math.max(0, turns.light) + TURNS.light || light < Math.min(0, turns.light) - TURNS.light;
}
// A strong flash looks like a sudden cut to FFmpeg. After a cut the new picture stays, after a flash the old one is back.
const noFlash = (seen) => seen.jumps.filter((at) => !seen.flashes.some((f) => Math.abs(f - at) < 0.15));
// Light that comes and goes three times within a second. That is no camera and no lightning any more, and it hurts to look at.
export const flickers = (flashes) => flashes.filter((at) => flashes.filter((b) => Math.abs(b - at) <= 1).length > 2);
// What a measured clip has that nobody asked for: [{ what, ... }], in words with inWords() of public/review-words.js.
//   seconds   how long it should be
//   moves     whether something is supposed to move
//   drawn     a clip that the page drew. It may cut inside, nothing in it runs away, and it flashes once when a photo is taken.
//   turns     how much its light and its colours are supposed to change, see runsAway
export function clipProblems(seen, { seconds = 0, moves = true, drawn = false, turns = null } = {}) {
  const found = [
    ...seen.dark.map((p) => ({ what: 'dark', ...p })),
    ...seen.frozen.filter(() => moves).map((p) => ({ what: 'frozen', ...p })),
    ...(drawn ? [] : noFlash(seen).map((at) => ({ what: 'jump', at }))),
    ...(drawn ? flickers(seen.flashes) : seen.flashes).map((at) => ({ what: 'flash', at })),
  ];
  if (moves && !seen.frozen.length && seen.moves < 0.35) found.push({ what: 'still' });
  if (!drawn && runsAway(seen, turns)) found.push({ what: 'colours' });
  if (seen.seconds < seconds - 0.3) found.push({ what: 'short', is: seen.seconds, should: seconds });
  return found;
}
// When a video is meant to be dark, as [from, to] in seconds: a scene may come up out of the dark, or slowly go into it. scenes: { from, to, fade: { in, out } }.
export const fadesOf = (scenes) => scenes.flatMap(({ from, to, fade }) => [...(fade?.in ? [[from, from + fade.in]] : []), ...(fade?.out ? [[to - fade.out, to]] : [])]);
// The same for a finished video. cuts: when its scenes start. size and seconds: what it should be. speaks: whether somebody talks all the
// time. alone: whether only the wind, the steps and the waves are heard, without a voice and without music. drawn: whether the page drew it.
// There a photo is taken with one bright flash, and only a picture that flickers is wrong. faded: when it is meant to be dark, see fadesOf.
export function filmProblems(seen, { size = null, seconds = 0, speaks = true, alone = false, drawn = false, faded = [] } = {}) {
  const { sound } = seen;
  const bright = seen.flashes.filter((at) => !seen.cuts.some((c) => Math.abs(c - at) < 0.15 && !seen.jumps.includes(c))); // at a planned cut the light may change
  const found = [
    // A video may come up out of the dark in a moment.
    ...seen.dark.filter((p) => p.to > 0.4 && !faded.some(([from, to]) => p.from > from - 0.3 && p.to < to + 0.3)).map((p) => ({ what: 'dark', ...p })), ...seen.frozen.map((p) => ({ what: 'frozen', ...p })),
    ...noFlash(seen).map((at) => ({ what: 'jump', at })), ...(drawn ? flickers(bright) : bright).map((at) => ({ what: 'flash', at })),
  ];
  if (size && (seen.width !== size.width || seen.height !== size.height)) found.push({ what: 'small', width: seen.width, height: seen.height, size: `${size.width}x${size.height}` });
  if (seconds && Math.abs(seen.seconds - seconds) > 0.5) found.push({ what: 'short', is: seen.seconds, should: seconds });
  if (!sound || sound.loudness === null || sound.loudness < -50) return [...found, { what: 'mute' }];
  // The sound of the clips alone may be quiet, see WORLD in cutting.js. Where somebody only says something now and then, their words are as loud as in other
  // videos, and everything around them may be as quiet as it likes. words: how loud they are, see loudnessDuring.
  const byWords = !alone && Number.isFinite(sound.words) && sound.loudness < LIKE_OTHERS;
  const off = (byWords ? sound.words : sound.loudness) - (alone ? ONLY_WORLD : LIKE_OTHERS);
  if (alone ? off > 6 : Math.abs(off) > 2) found.push({ what: 'loud', is: Math.round(byWords ? sound.words : sound.loudness), should: alone ? ONLY_WORLD : LIKE_OTHERS, ...(byWords && { words: true }) });
  if (sound.peak > -0.3) found.push({ what: 'clips' });
  // The last moment may be silent.
  if (speaks) found.push(...sound.silent.filter((p) => p.to < seen.seconds - 0.3).map((p) => ({ what: 'quiet', ...p })));
  return found;
}
// How far the end of one clip and the start of the next are apart in light and colour, when both are in the same place.
export const farApart = (before, after) => Math.abs(before.ends.light - after.starts.light) > 34 || Math.hypot(before.ends.u - after.starts.u, before.ends.v - after.starts.v) > 11;
