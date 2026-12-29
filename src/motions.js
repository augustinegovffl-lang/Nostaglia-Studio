// Movements that guide a scene: the ten that come with the app (src/motion-library.js), and those read out of somebody's own video. Of a
// video only numbers are kept for guiding: how the camera goes, the rhythm of the steps, when something happens. Who and what is in it never
// gets to a model.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FINISH, output, probe, quiet, videoCodec } from './film.js';
import { LIBRARY } from './motion-library.js';
import { narratorPython } from './local.js';
import { workedFor } from './motions-worked.js';
import * as store from './storage.js';
import { FFMPEG, run } from './video.js';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FACES = path.join(here, 'models', 'face_detection_yunet_2023mar.onnx');
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const FPS = 24;
export const MOST = 20; // seconds of a video that are read
const SHAPE = 1.75; // how tall the pictures of the app are for their width
const FOCUS = (SHAPE / 2) / Math.tan((65 / 2) * (Math.PI / 180)); // in widths, the same eye as in scripts/guide_film.py
const round = (v, by = 1000) => Math.round(v * by) / by;
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
const mean = (list) => list.reduce((n, v) => n + v, 0) / Math.max(1, list.length);

// ---------- Reading a video ----------
export const canRead = () => fs.existsSync(narratorPython());
export async function readMotion(file, { most = MOST, faces = true, track = false } = {}) {
  if (!canRead()) throw fail('The part that looks at pictures is missing on this Mac. Paste the install line once more to add it.');
  const { width, height } = await probe(file);
  return JSON.parse((await output(narratorPython(), [path.join(here, 'scripts', 'read_motion.py')], JSON.stringify({ file, ffmpeg: FFMPEG(), width, height, model: faces ? FACES : null, most, track }))).trim().split('\n').pop());
}

// Everything added up from the first picture on: how far the picture has moved, in widths, how much closer it is, and how far it is tilted.
export function pathOf(camera) {
  let [x, y, zoom, roll] = [0, 0, 1, 0];
  return camera.map(([dx, dy, dz, dr]) => {
    [x, y, zoom, roll] = [x + dx, y + dy, zoom * dz, roll + dr];
    return [x, y, zoom, roll];
  });
}
// Without what is faster than about a second, so that steps are left out.
function slow(list, width = 9) {
  const weights = Array.from({ length: width * 6 + 1 }, (_, i) => Math.exp(-(((i - width * 3) / width) ** 2) / 2));
  return list.map((_, i) => { let [sum, all] = [0, 0]; weights.forEach((w, k) => { const at = i + k - width * 3; if (at >= 0 && at < list.length) { sum += w * list[at]; all += w; } }); return sum / all; });
}
// The rhythm in which the head goes up and down: { perSecond, much } with much in widths, or null when nobody seems to walk.
export function stepsIn(walk) {
  const ups = walk.map((p) => p[1]);
  if (ups.length < FPS * 1.5) return null;
  const smooth = slow(ups, 6);
  const fast = ups.map((v, i) => v - smooth[i]);
  const power = (f) => { let [a, b] = [0, 0]; fast.forEach((v, i) => { a += v * Math.cos((2 * Math.PI * f * i) / FPS); b += v * Math.sin((2 * Math.PI * f * i) / FPS); }); return (Math.hypot(a, b) * 2) / fast.length; };
  const all = [];
  for (let f = 1.1; f <= 3.6; f += 0.05) all.push([f, power(f)]);
  const [perSecond, much] = all.reduce((a, b) => (b[1] > a[1] ? b : a));
  // A real rhythm stands out from the rest, and it can be seen.
  return much > 0.0012 && much > 2.2 * middle(all.map((x) => x[1])) && perSecond > 1.15 && perSecond < 3.55 ? { perSecond: round(perSecond, 100), much: round(much, 10000) } : null;
}

// The same in the way of the eyes in metres, where a step lifts the head by two to five centimetres.
const stepsInWay = (way, metres) => { const found = metres && stepsIn(way.map((e) => [0, e[1]])); return found && found.much > 0.006 ? found : null; };
// For a picture of somebody else's: how much of the way to the figure is walked, when it stands three metres away, see guide_film.py.
const seenFrom = (way) => way.map(([, up, forward, yaw, pitch, roll]) => [round(Math.max(-0.6, (forward - way[0][2]) / 3)), round(yaw - way[0][3], 100), round(way[0][4] - pitch, 100), round(up - way[0][1]), round(roll - way[0][5], 100)]);
// How the head goes: when it turns, looks down or walks, how fast at most, how long it takes to get there and to come to rest.
function headOf(way, metres) {
  const smooth = way[0].map((_, k) => slow(way.map((e) => e[k]), 4));
  const rate = (list) => list.map((v, i) => (i ? (v - list[i - 1]) * FPS : 0));
  const [vx, vz, turn, nod] = [0, 2, 3, 4].map((k) => rate(smooth[k]));
  const walk = vx.map((v, i) => Math.hypot(v, vz[i]));
  const moves = (speed, least, value, name) => spans(speed.map(Math.abs), (v) => v > least, 5).map(([p, q]) => {
    const part = speed.slice(p, q).map(Math.abs);
    const top = Math.max(...part);
    const peak = p + part.indexOf(top);
    return { what: name(value[q - 1] - value[p]), from: round(p / FPS, 10), to: round(q / FPS, 10), by: round(value[q - 1] - value[p], 10), top: round(top, 10), speedsUp: round((peak - p) / FPS, 10), slowsDown: round((q - peak) / FPS, 10) };
  });
  const far = walk.map(((n) => (v) => (n += v / FPS))(0));
  const list = [
    ...moves(turn, 14, smooth[3], (v) => (v > 0 ? 'turns right' : 'turns left')).filter((m) => Math.abs(m.by) > 4),
    ...moves(nod, 10, smooth[4], (v) => (v > 0 ? 'looks up' : 'looks down')).filter((m) => Math.abs(m.by) > 4),
    ...(metres ? moves(walk, 0.25, far, () => 'walks').filter((m) => m.by > 0.15) : []),
  ].sort((p, q) => p.from - q.from);
  const quiet = spans(way.map((_, i) => [Math.abs(turn[i]), Math.abs(nod[i]), walk[i]]), ([t, n, w]) => t < 14 && n < 10 && (!metres || w < 0.25), FPS * 0.5).map(([p, q]) => ({ from: round(p / FPS, 10), to: round(q / FPS, 10) }));
  const [low, high] = [Math.min(...smooth[1]), Math.max(...smooth[1])];
  return { moves: list, rests: quiet, walked: metres ? round(far.at(-1), 10) : null, sinks: metres ? Math.round((smooth[1][0] - low) * 100) : null, rises: metres ? Math.round((high - smooth[1][0]) * 100) : null, widest: Math.round(Math.max(...smooth[3]) - Math.min(...smooth[3])), deepest: Math.round(Math.min(...smooth[4])) };
}

const spans = (list, is, least) => {
  const found = [];
  let from = null;
  for (let i = 0; i <= list.length; i += 1) {
    if (i < list.length && is(list[i], i)) from ??= i;
    else if (from !== null) { if (i - from >= least) found.push([from, i]); from = null; }
  }
  return found;
};
// What a reading says about one stretch of a video, in the form of a motion. from and to in seconds.
export function motionFrom(reading, { from = 0, to = reading.frames / FPS } = {}) {
  const [a, b] = [Math.max(0, Math.round(from * FPS)), Math.min(reading.frames, Math.round(to * FPS))];
  if (b - a < FPS) throw fail('Choose a part of at least one second.');
  const camera = reading.camera.slice(a, b).map((step, i) => (i ? step : [0, 0, 1, 0, 1]));
  const own = reading.own.slice(a, b);
  const walk = pathOf(camera);
  const deg = 180 / Math.PI;
  const flat = walk.map(([x, y, zoom, roll]) => [round(Math.max(-0.6, 1 - 1 / zoom)), round(Math.atan(-x / FOCUS) * deg, 100), round(Math.atan(-y / FOCUS) * deg, 100), 0, round(-roll, 100)]);
  // Better than the move of the picture: where the eyes really were, when that could be worked out for this part.
  const real = reading.way && reading.way.sure >= 0.7 && a >= reading.way.from && b <= reading.way.from + reading.way.eyes.length ? calm(reading.way.eyes.slice(a - reading.way.from, b - reading.way.from)) : null;
  const eyes = real ? seenFrom(real) : flat;
  // How fast everything goes, in widths a second, the steps left out.
  const [sx, sy, sz] = [0, 1, 2].map((k) => slow(walk.map((p) => (k === 2 ? Math.log(p[2]) : p[k]))));
  const speed = walk.map((_, i) => (i ? Math.hypot(sx[i] - sx[i - 1], sy[i] - sy[i - 1], 0.35 * (sz[i] - sz[i - 1])) * FPS : 0));
  const busy = slow(own, 4);
  const often = middle(busy);
  // When something happens: more moves by itself than usual, and more than just before and after.
  const beats = [];
  busy.forEach((v, i) => { if (v > Math.max(2, often * 1.5) && v === Math.max(...busy.slice(Math.max(0, i - 10), i + 11)) && (!beats.length || i - beats.at(-1).i > 12)) beats.push({ i, at: round(i / FPS, 10), much: round(v, 10), where: reading.where[a + i] }); });
  const pauses = spans(speed.map((v, i) => [v, busy[i]]), ([v, o]) => v < 0.03 && o < Math.max(1.2, often * 0.7), FPS * 0.5).map(([p, q]) => ({ from: round(p / FPS, 10), to: round(q / FPS, 10) }));
  const top = Math.max(...speed);
  const reached = speed.findIndex((v) => v >= top * 0.8);
  const ends = speed.findLastIndex((v) => v >= top * 0.8);
  const still = speed.findIndex((v, i) => i > ends && v < Math.max(0.02, top * 0.25));
  const faces = reading.faces.filter((f) => f.at >= a && f.at < b);
  const heights = faces.map((f) => f.h);
  const cuts = reading.cuts.filter((c) => c > a && c < b).map((c) => round((c - a) / FPS, 10));
  const seconds = round((b - a) / FPS, 100);
  const sounds = (reading.sounds ?? []).filter((s) => s >= from && s < to).map((s) => round(s - from, 100));
  const moments = [...beats.map((x) => x.at), ...cuts];
  const together = sounds.filter((s) => moments.some((m) => Math.abs(m - s) <= 0.15)).length;
  return {
    seconds, eyes, ...(real && { path: real, view: reading.way.view, metres: reading.way.floor }), sure: real ? reading.way.sure : round(mean(camera.map((s) => s[4])), 100), steps: real ? stepsInWay(real, reading.way.floor) : stepsIn(walk),
    found: {
      ...(real && { head: headOf(real, reading.way.floor) }),
      closer: round(walk.at(-1)[2], 100), turn: Math.round(Math.atan(-walk.at(-1)[0] / FOCUS) * deg), widest: Math.round(Math.max(...eyes.map((e) => e[1])) - Math.min(...eyes.map((e) => e[1]))), nod: Math.round(Math.max(...eyes.map((e) => e[2])) - Math.min(...eyes.map((e) => e[2]))),
      speed: top < 0.03 ? null : { speedsUp: round(reached / FPS, 10), slowsDown: still < 0 ? null : round((still - ends) / FPS, 10), top: round(top, 100) },
      beats: beats.map(({ at, much, where }) => ({ at, much, where })), pauses, cuts, pace: cuts.length ? round(seconds / (cuts.length + 1), 10) : null,
      face: faces.length ? { seen: round(faces.length / Math.max(1, Math.ceil((b - a) / 6)), 100), from: heights[0], to: heights.at(-1), x: round(middle(faces.map((f) => f.x + f.w / 2)), 100), y: round(middle(faces.map((f) => f.y + f.h / 2)), 100) } : null,
      sounds: sounds.length ? { many: sounds.length, together } : null,
    },
  };
}
// The longest part without a cut, at most as long as a clip.
export function bestPart(reading, most = 5) {
  const edges = [0, ...reading.cuts, reading.frames];
  const parts = edges.slice(1).map((to, i) => [edges[i], to]).sort((p, q) => q[1] - q[0] - (p[1] - p[0]));
  const [from, to] = parts[0];
  return { from: round(from / FPS, 100), to: round(Math.min(to, from + most * FPS) / FPS, 100) };
}

// ---------- The library ----------
const root = () => path.join(store.dataDir(), 'motions');
const dirOf = (id) => { if (!store.isValidId(id)) throw fail('That movement does not exist.', 404); return path.join(root(), id); };
const fileOf = (id) => path.join(dirOf(id), 'motion.json');
export const motionVideo = (id) => path.join(dirOf(id), 'small.mp4');
const mine = () => (fs.existsSync(root()) ? fs.readdirSync(root()).filter(store.isValidId).map((id) => store.readJson(fileOf(id), null)).filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : []);
export function needMotion(id) {
  const found = LIBRARY[id] && Object.hasOwn(LIBRARY, id) ? LIBRARY[id] : store.isValidId(id) ? store.readJson(fileOf(id), null) : null;
  if (!found) throw fail('That movement does not exist any more.', 404);
  return found;
}
const cleanName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);

// Reads somebody's video, keeps its numbers, and a small copy that only the person looks at, to compare.
export async function addMotion(raw, name) {
  const { video, audio, seconds } = await probe(raw).catch(() => ({}));
  if (!video) throw fail('That is not a video the app can read.');
  if (seconds < 1) throw fail('The video is too short. It needs at least one second.');
  const id = store.newId();
  fs.mkdirSync(dirOf(id), { recursive: true });
  try {
    const reading = await readMotion(raw, { track: true });
    reading.sounds = audio ? await soundsIn(raw) : [];
    await run(FFMPEG(), [...quiet, '-t', String(MOST), '-i', raw, '-vf', "scale='min(480,iw)':-2", ...(await videoCodec()), ...FINISH.slice(2), motionVideo(id)]);
    store.writeJson(path.join(dirOf(id), 'reading.json'), reading);
    const part = bestPart(reading);
    const motion = { id, from: 'video', name: cleanName(name) || 'My movement', part, whole: round(reading.frames / FPS, 100), ...motionFrom(reading, part), hand: null, direct: {}, createdAt: new Date().toISOString() };
    motion.can = canOf(motion);
    motion.says = inWords(motion);
    store.writeJson(fileOf(id), motion);
    return motion;
  } catch (err) {
    fs.rmSync(dirOf(id), { recursive: true, force: true });
    throw err;
  }
}
const canOf = (m) => ['camera', ...(m.steps ? ['steps'] : []), ...(m.hand ? ['hand'] : [])];
// hand: a hand of the library that does what the hand in the video does, because nothing here can read a hand out of a video.
export function changeMotion(id, { name, part, hand } = {}) {
  if (Object.hasOwn(LIBRARY, id)) throw fail('The movements that came with the app stay as they are.');
  const motion = needMotion(id);
  if (name !== undefined) motion.name = cleanName(name) || motion.name;
  if (part) {
    const [from, to] = [Number(part.from), Number(part.to)];
    if (!(from >= 0 && to > from)) throw fail('Choose where the part begins and ends.');
    const reading = store.readJson(path.join(dirOf(id), 'reading.json'), null);
    Object.assign(motion, { part: { from: round(from, 100), to: round(Math.min(to, reading.frames / FPS), 100) } }, motionFrom(reading, { from, to }));
  }
  if (hand !== undefined) motion.hand = Object.hasOwn(LIBRARY, hand) && LIBRARY[hand].hand ? { ...LIBRARY[hand].hand } : null;
  motion.can = canOf(motion);
  motion.says = inWords(motion);
  store.writeJson(fileOf(id), motion);
  return motion;
}
export function removeMotion(id) {
  if (Object.hasOwn(LIBRARY, id)) throw fail('The movements that came with the app stay.');
  needMotion(id);
  fs.rmSync(dirOf(id), { recursive: true, force: true });
}

// When something can suddenly be heard: louder than just before by a clear step. In seconds.
export async function soundsIn(file) {
  const raw = await output(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-t', String(MOST), '-i', file, '-vn', '-ac', '1', '-ar', '8000', '-af', 'asetnsamples=n=400:p=0,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-', '-f', 'null', '-']);
  const loud = [...raw.matchAll(/RMS_level=(-?[\d.]+|-inf|nan)/g)].map(([, v]) => Math.max(-70, Number(v) || -70));
  const found = [];
  loud.forEach((v, i) => { const before = Math.max(...loud.slice(Math.max(0, i - 3), i)); if (i > 2 && v > -40 && v - before > 7 && (!found.length || i - found.at(-1) > 4)) found.push(i); });
  return found.map((i) => round((i * 400) / 8000, 100));
}

// ---------- In words ----------
const number = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);
// What the video model is told about a movement out of a video. Only ever a hint, see WAYS in guide.js.
export function inWords(m) {
  const { found: f, steps, seconds } = m;
  if (f.head) return wayInWords(f.head, steps);
  const walks = steps && f.closer > 1.06;
  const does = [
    walks ? `walks forward, about ${number(Math.max(2, Math.round(steps.perSecond * seconds)))} steps, with a light bob on every step` : f.closer > 1.08 ? 'moves slowly forward' : f.closer < 0.93 ? 'moves slowly backwards' : 'stands almost still',
    Math.abs(f.turn) > 5 ? `turns the head ${f.turn > 0 ? 'to the right' : 'to the left'}` : f.widest > 8 ? 'looks to one side and back again' : null,
    f.nod > 7 ? 'lowers and lifts the gaze' : null,
  ].filter(Boolean);
  const said = does.length > 1 ? `${does.slice(0, -1).join(', ')} and ${does.at(-1)}` : does[0];
  return `The camera is the eyes of somebody who ${said}.${f.speed?.slowsDown ? ' The movement gets slower and comes to rest.' : ''}`;
}

// The same when the way of the eyes is known, one thing after the other.
function wayInWords({ moves, sinks }, steps) {
  const says = [];
  for (const { what, by } of moves) {
    const word = what === 'walks' ? `walks ${steps ? 'on with a light bob on every step' : 'a few steps'}` : what === 'looks down' ? (Math.abs(by) > 20 ? 'looks down at the own feet' : 'lowers the gaze') : what === 'looks up' ? 'lifts the gaze again' : `${Math.abs(by) > 25 ? 'swings the head' : 'turns the head a little'} to the ${what.slice(6)}`;
    if (says.at(-1) !== word) says.push(word);
  }
  if (!says.length) return 'The camera is the eyes of somebody who stands almost still.';
  return `The camera is the eyes of somebody who ${says.slice(0, 7).join(', then ')}${sinks > 12 ? ', steps down a little on the way,' : ''} and comes to rest.`;
}

// For the page.
export const showMotion = (m) => ({
  id: m.id, name: m.name, from: m.from, can: m.can, says: m.says, seconds: m.seconds ?? null, whole: m.whole ?? null, part: m.part ?? null, sure: m.sure ?? null, steps: m.from === 'library' ? (m.steps ? { perSecond: m.steps } : null) : m.steps, found: m.found ?? null,
  hand: m.hand ? { meets: m.hand.meets ?? null, sheet: m.hand.sheet } : null, measured: m.from === 'video' || !!m.measured, video: m.from === 'video' ? `/files/motions/${m.id}.mp4` : null, worked: workedFor(m.id),
});
export const listMotions = () => [...Object.values(LIBRARY), ...mine()].map(showMotion);

// ---------- On a clip ----------
// A movement for a clip of so many pictures: where the eyes are in every one, and which drawing of the hand it shows. much: how strongly,
// 1 as it is. A video keeps its own speed. Is it shorter than the clip, the eyes come to rest at its end.
const DRAWINGS = 40;
export function fitMotion(motion, frames, much = 1) {
  const long = frames / FPS;
  const strong = Math.min(1.5, Math.max(0.2, Number(much) || 1));
  const own = motion.from === 'library' ? Array.from({ length: frames }, (_, i) => LIBRARY[motion.id].eyes(i / Math.max(1, frames - 1), i / FPS, long)) : settle(motion.eyes, frames);
  const [first] = own;
  const eyes = own.map((e) => e.map((v, k) => round((v - first[k]) * strong, 10000))).map(([forward, ...more]) => [Math.min(0.72, Math.max(-0.6, forward)), ...more]);
  const { hand } = motion;
  const hands = !hand ? null : Array.from({ length: frames }, (_, i) => {
    const p = i / Math.max(1, frames - 1);
    if (p < hand.from || p > hand.to) return null;
    // Arms swing once in two steps, everything else goes once from its first drawing to its last.
    if (hand.steps) return Math.floor((((i / FPS) * (motion.steps?.perSecond ?? motion.steps ?? 1.8)) / 2 % 1) * DRAWINGS);
    return Math.min(DRAWINGS - 1, Math.floor(((p - hand.from) / (hand.to - hand.from)) * DRAWINGS));
  });
  return { eyes, hand: hands && { sheet: path.join(here, 'public', 'motion', `hand-${hand.sheet}.webp`), wide: 216, high: 384, rows: 5, columns: 8, frames: hands } };
}
// Many videos show some pictures twice, so a turn stands still for one picture and then jumps. No head does that.
export function calm(way) {
  const lines = way[0].map((_, k) => slow(way.map((e) => e[k]), 2));
  return way.map((_, i) => lines.map((l) => round(l[i], 1000)));
}
function settle(eyes, frames) {
  if (eyes.length >= frames) return eyes.slice(0, frames);
  const last = eyes.at(-1);
  const before = eyes.at(-7) ?? eyes[0];
  const go = last.map((v, k) => (v - before[k]) / 6);
  // It runs out within half a second instead of stopping dead.
  return [...eyes, ...Array.from({ length: frames - eyes.length }, (_, i) => last.map((v, k) => v + go[k] * 4 * (1 - Math.exp(-(i + 1) / 4))))];
}

// How well a clip did what its guide showed. Both were read in the same way. camera: 0 to 1. steps: whether the same rhythm can be seen.
export function compareMotion(guide, clip) {
  const count = Math.min(guide.frames, clip.frames);
  if (count < FPS) return null;
  const line = (r) => { const p = pathOf(r.camera.slice(0, count)); return [0, 1, 2].map((k) => slow(p.map((x) => (k === 2 ? 0.35 * Math.log(x[2]) : x[k])))); };
  const [want, is] = [line(guide), line(clip)];
  const at = Array.from({ length: Math.floor(count / 6) }, (_, i) => i * 6);
  const off = mean(at.map((i) => Math.hypot(...want.map((w, k) => w[i] - w[0] - (is[k][i] - is[k][0])))));
  const range = mean(at.map((i) => Math.hypot(...want.map((w) => w[i] - w[0]))));
  const sure = mean(clip.camera.slice(0, count).map((s) => s[4]));
  const [a, b] = [stepsIn(pathOf(guide.camera.slice(0, count))), stepsIn(pathOf(clip.camera.slice(0, count)))];
  return { camera: round(Math.max(0, 1 - off / Math.max(0.025, range)), 100), steps: !a ? null : !!b && Math.abs(b.perSecond / a.perSecond - 1) < 0.15, sure: round(sure, 100), jumped: clip.cuts.length > 0 };
}
export const FOLLOWED = 0.7;
export const PARTLY = 0.4;

// How well a film did what was asked for, measured in the place itself. want: the way of the eyes, one entry for every picture. Every part of
// the movement gets a share from 0 to 1, or null when it could not be measured. guided: whether the video model was shown the movement.
export function compareWays(want, reading, { guided = true } = {}) {
  const way = reading.way?.sure >= 0.6 ? reading.way : null;
  const count = way ? Math.min(way.eyes.length, want.length - way.from) : 0;
  if (count < FPS * 2) return { score: null, whole: false, cuts: reading.cuts, parts: PARTS.map(([id, name]) => ({ id, name, share: null })), guided };
  const [a, b] = [want.slice(way.from, way.from + count), way.eyes.slice(0, count)];
  const line = (list, k) => slow(list.map((e) => e[k]), 3);
  const share = (k, least) => {
    const [w, i] = [line(a, k), line(b, k)];
    const [mw, mi] = [mean(w), mean(i)];
    return round(Math.max(0, 1 - mean(w.map((v, n) => Math.abs(v - mw - (i[n] - mi)))) / Math.max(least, mean(w.map((v) => Math.abs(v - mw))))), 100);
  };
  // Without a floor nobody knows how long a metre is, so the way is only compared in its shape.
  const spread = (list) => Math.sqrt(mean([0, 2].map((k) => { const l = list.map((e) => e[k]); const m = mean(l); return mean(l.map((v) => (v - m) ** 2)); })));
  const scale = spread(a) / Math.max(1e-6, spread(b));
  const even = b.map((e) => [e[0] * scale, e[1] * scale, e[2] * scale, ...e.slice(3)]);
  const apart = [0, 2].map((k) => { const [w, i] = [line(a, k), line(even, k)]; const [mw, mi] = [mean(w), mean(i)]; return w.map((v, n) => v - mw - (i[n] - mi)); });
  const walk = round(Math.max(0, 1 - mean(apart[0].map((v, n) => Math.hypot(v, apart[1][n]))) / Math.max(0.05, spread(a))), 100);
  // When it happens: the delay with which the turns of the head fit best.
  const rate = (list) => line(list, 3).map((v, n, l) => (n ? v - l[n - 1] : 0));
  const [ra, rb] = [rate(a), rate(b)];
  const fit = (d) => { let sum = 0; for (let n = Math.max(0, d); n < Math.min(count, count + d); n += 1) sum += ra[n - d] * rb[n]; return sum; };
  const size = Math.sqrt(ra.reduce((n, v) => n + v * v, 0) * rb.reduce((n, v) => n + v * v, 0)) || 1;
  let late = 0;
  for (let d = -36; d <= 36; d += 1) if (fit(d) > fit(late)) late = d;
  const clear = fit(late) / size > 0.35;
  const parts = { turn: share(3, 3), nod: share(4, 3), walk, time: clear ? round(Math.max(0, 1 - Math.abs(late) / FPS), 100) : 0 };
  return { score: round(mean(Object.values(parts)), 100), whole: true, sure: way.sure, late: clear ? round(late / FPS, 100) : null, cuts: reading.cuts, parts: PARTS.map(([id, name]) => ({ id, name, share: parts[id] ?? null })), guided };
}
const PARTS = [['turn', 'Head turns left and right'], ['nod', 'Looking down and up'], ['walk', 'The way of the steps'], ['time', 'When it happens'], ['body', 'Legs and hands']];
