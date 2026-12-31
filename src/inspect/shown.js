// Whether a finished film shows every scene the way somebody said yes to it. Its part of the film is laid next to its own clip, picture by picture. In a film out
// of somebody's own files nothing is written on the pictures and nothing is changed in them afterwards, so both have to be the same. The first film that was looked
// at like this was a little darker than its scenes, and in some of them the last picture was missing.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { probe, quiet } from '../film.js';
import { mediaDir } from '../shot-files.js';
import { FFMPEG } from '../video.js';

const SIZE = { wide: 36, high: 64 }; // small, and still enough to tell another picture, another light and another moment
const ONE = SIZE.wide * SIZE.high * 3;
const AROUND = 3; // so many pictures of a scene too early or too late can be told

// FFmpeg's quick way would read one of them a little darker than the other, because the page and the film count their colours in different ways.
async function pictures(file, onChild) {
  const work = promisify(execFile)(FFMPEG(), [...quiet, '-i', file, '-map', '0:v:0', '-vf', `scale=${SIZE.wide}:${SIZE.high}:flags=area+accurate_rnd+full_chroma_int,format=rgb24`, '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 2 ** 30 });
  onChild(work.child);
  const { stdout } = await work;
  return { count: Math.floor(stdout.length / ONE), get: (i) => stdout.subarray(i * ONE, (i + 1) * ONE) };
}
const apart = (a, b) => { let sum = 0; for (let i = 0; i < ONE; i += 1) sum += Math.abs(a[i] - b[i]); return sum / ONE; };
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const round = (v) => Math.round(v * 100) / 100;

// One scene. film, clip: from pictures(). from, to: which pictures of the film belong to it. each: how many of them every picture of the clip lasts, such as 2 for
// a clip with 24 a second in a film with 48. skip: (i) => whether something else lies over picture i of the film just then. Gives
//   count   so many pictures were laid next to each other, and left: so many were left out
//   usual   how far they are apart, of 255, and worst: { much, i } where they are furthest apart
//   light   how much more red, green and blue there is in the film, of 255
//   late    by how many pictures of the clip it comes too late (or too early, below 0), or null when hardly anything moves in it
//   held    how many pictures of the film show nothing new at the end, or are missing there (below 0)
export function nextToEachOther(film, clip, { from, to, each, skip = () => false }) {
  const own = (i) => Math.min(clip.count - 1, Math.floor((i - from) / each + 1e-6));
  const all = [];
  const light = [0, 0, 0];
  const moved = Array.from({ length: 2 * AROUND + 1 }, () => 0);
  let left = 0;
  for (let i = from; i < Math.min(to, film.count); i += 1) {
    if (skip(i)) { left += 1; continue; }
    const [a, b] = [film.get(i), clip.get(own(i))];
    all.push({ i, much: apart(a, b) });
    for (let k = 0; k < ONE; k += 1) light[k % 3] += (a[k] - b[k]) / (ONE / 3);
    for (let by = -AROUND; by <= AROUND; by += 1) moved[by + AROUND] += by ? apart(a, clip.get(Math.max(0, Math.min(clip.count - 1, own(i) + by)))) : all.at(-1).much;
  }
  if (!all.length) return null;
  const least = Math.min(...moved);
  const best = moved[AROUND] - least > 0.15 * all.length ? moved.indexOf(least) : AROUND;
  const still = Math.max(...moved) - least < 0.1 * all.length; // one moment looks like the next one
  const worst = all.reduce((a, b) => (b.much > a.much ? b : a));
  return {
    count: all.length, left, usual: round(middle(all.map((x) => x.much))), worst: { much: round(worst.much), i: worst.i }, light: light.map((v) => round(v / all.length)),
    late: still ? null : AROUND - best, held: Math.min(to, film.count) - from - Math.round(clip.count * each),
  };
}

// project, film: one of its exports. planned: what plannedFor in gather.js gives. Gives [{ id, n, ... }], or null when it can't be told.
export async function asApproved(project, file, film, planned, { onChild = () => {} } = {}) {
  const at = (s) => (s.file ? path.join(mediaDir(project.id), s.file) : null);
  if (!planned.own || planned.captions || !film.starts || !planned.scenes.length || !planned.scenes.every((s) => at(s) && fs.existsSync(at(s)))) return null;
  const { fps } = await probe(file);
  const whole = await pictures(file, onChild);
  const soft = (film.soft ?? []).map(([from, to]) => [Math.floor(from * fps + 0.01) - 1, Math.ceil(to * fps - 0.01) + 1]);
  const skip = (i) => soft.some(([from, to]) => i >= from && i < to);
  const found = [];
  for (const [k, s] of planned.scenes.entries()) {
    const clip = await pictures(at(s), onChild);
    const { fps: own } = await probe(at(s));
    if (!clip.count || !own) return null;
    const next = planned.scenes[k + 1];
    const seen = nextToEachOther(whole, clip, { from: Math.round(s.from * fps), to: next ? Math.round(next.from * fps) : whole.count, each: fps / own, skip });
    // Words that need longer than the last scene let its last picture stay, and that is meant.
    if (seen) found.push({ id: s.id, n: s.n, ...seen, worst: { much: seen.worst.much, at: round(seen.worst.i / fps) }, held: round((next || seen.held < 0 ? seen.held : 0) / fps), late: seen.late === null ? null : round(seen.late / own) });
  }
  return found;
}

// ---------- In words ----------
// Up to here nobody sees it. light, worst: of 255. The whole test film was apart from its scenes by 0.3, and by 0.4 at most. held: seconds. Scenes that were drawn
// by an older version of the app have lost their last picture. Then the one before it stays for a 24th of a second at most.
export const LIMITS = { light: 1.5, worst: 5, held: 0.045 };
const once = (v) => String(Math.round(v * 10) / 10);
const list = (all) => all.length < 2 ? `scene ${all[0]}` : `scenes ${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
// What is wrong in a film: [{ at, text }]. shown: from asApproved. begins: (id) => when a scene begins in the film. at: in seconds of the film.
export function wrongIn(shown, begins = () => 0) {
  const said = [];
  const say = (s, text, at = begins(s.id)) => said.push({ at, text });
  const light = (s) => s.light.reduce((a, b) => a + b, 0) / 3;
  const other = shown.filter((s) => Math.abs(light(s)) > LIMITS.light);
  const [least, most] = [Math.min(...other.map((s) => Math.abs(light(s)))), Math.max(...other.map((s) => Math.abs(light(s))))];
  // The same everywhere is one mistake, and it was made when the scenes were joined.
  if (shown.length > 1 && other.length === shown.length && most - least < 1 && other.every((s) => light(s) < 0 === light(other[0]) < 0)) say(shown[0], `The whole film is a little ${light(other[0]) < 0 ? 'darker' : 'lighter'} than the scenes that you said yes to, by ${once(most)} of 255. Join them once more.`);
  else for (const s of other) say(s, `Scene ${s.n} is a little ${light(s) < 0 ? 'darker' : 'lighter'} in the film than the scene that you said yes to, by ${once(Math.abs(light(s)))} of 255.`);
  for (const s of shown) {
    if (!other.includes(s) && s.light.some((v) => Math.abs(v - light(s)) > LIMITS.light)) say(s, `Scene ${s.n} has other colours in the film than the scene that you said yes to.`);
    if (s.late) say(s, `The pictures of scene ${s.n} come ${Math.abs(s.late).toFixed(2)} seconds too ${s.late > 0 ? 'late' : 'early'} in the film.`);
    else if (s.worst.much - Math.abs(light(s)) > LIMITS.worst) say(s, `Scene ${s.n} looks different in the film from the scene that you said yes to.`, s.worst.at);
  }
  const [stays, gone] = [shown.filter((s) => s.held > LIMITS.held), shown.filter((s) => s.held < -LIMITS.held)];
  if (stays.length) say(stays[0], `At the end of ${list(stays.map((s) => s.n))} nothing moves in the film for ${Math.max(...stays.map((s) => s.held)).toFixed(2)} seconds.`);
  if (gone.length) say(gone[0], `The last ${Math.max(...gone.map((s) => -s.held)).toFixed(2)} seconds of ${list(gone.map((s) => s.n))} are missing in the film.`);
  return said;
}
