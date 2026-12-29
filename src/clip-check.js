// Watches a finished clip the way somebody would who knows how it should be: is a stranger in it, does the place jump, and is the
// hero still the same and still there at the end? Only then is it shown as good. It runs on this computer and takes a second or two.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { output, quiet } from './film.js';
import { narratorPython } from './local.js';
import { FFMPEG, run } from './video.js';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODEL = path.join(here, 'models', 'face_detection_yunet_2023mar.onnx');
const SCRIPT = path.join(here, 'scripts', 'look_at_clip.py');
const RATE = 6; // pictures a second that are looked at
const SIZE = { width: 576, height: 1024 };

export const canWatch = () => fs.existsSync(narratorPython());
// What is in the pictures of a clip, see scripts/look_at_clip.py, or null when nothing can look at them here.
//   hero   a picture that shows the hero as it should look
//   last   how the clip should end, when something new comes into it
//   ends   the picture that it was filmed towards. Then the camera may move a little, and everything but the hero has to look as in the
//          first picture or as in this one
//   walks  the camera goes from one view to quite another one
//   without    a picture from before the hero had what is in the hero's arms, when that has to stay there
//   covered    the clothes are new, or something is held in front of them, so only the face and what is on the head have to be the same
//   dressed    a picture of the same place with the hero in the right clothes
//   chest      whether the clothes on the chest can be compared with it, or only the lower legs
//   pictures   a few pictures instead of a clip
export async function watchClip({ clip, pictures = null, hero, last = null, ends = null, walks = false, without = null, covered = false, dressed = null, chest = !covered }) {
  if (!canWatch()) return null;
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-look-'));
  const fit = `scale=${SIZE.width}:${SIZE.height}:force_original_aspect_ratio=increase:flags=area,crop=${SIZE.width}:${SIZE.height}`;
  try {
    const still = async (file, name) => { await run(FFMPEG(), [...quiet, '-i', file, '-vf', fit, '-frames:v', '1', path.join(workDir, name)]); return path.join(workDir, name); };
    if (pictures) for (const [i, file] of pictures.entries()) await still(file, `at-${i}.png`);
    else await run(FFMPEG(), [...quiet, '-i', clip, '-vf', `fps=${RATE},${fit}`, '-q:v', '2', path.join(workDir, 'at-%03d.jpg')]);
    const frames = fs.readdirSync(workDir).filter((f) => f.startsWith('at-')).sort().map((f) => path.join(workDir, f));
    const job = { model: MODEL, frames, hero: await still(hero, 'hero.png'), covered, chest, walks, second: RATE, still: !!pictures, ...(last && { last: await still(last, 'last.png') }), ...(ends && { ends: await still(ends, 'ends.png') }), ...(without && { without: await still(without, 'without.png') }), ...(dressed && { dressed: await still(dressed, 'dressed.png') }) };
    return JSON.parse((await output(narratorPython(), [SCRIPT], JSON.stringify(job))).trim().split('\n').pop());
  } catch (err) {
    console.error(err);
    return null;
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

// How far a face with everything around it may be from the hero's. In real clips the same hero was at 0.6 to 1.1, because the light and the
// side that is seen change, and somebody else at 1.2 to 1.5.
const SAME = 1.15;
// The limit for a picture that goes on from another one, in which the face was as far away as this.
export const asBefore = (far) => Math.max(SAME, (far ?? 0) * 1.1);
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const at = (i) => Math.round((i / RATE) * 10) / 10;
// Somebody's face, and not a fist or the front of a car: it has the skin of the hero, or at least something close to it. Without a face in
// the picture of the hero there is nothing to compare with, so the finder has to be very sure.
const isSomebody = (f) => (f.skin === undefined ? f.sure >= 0.85 : f.skin <= 0.72);
// Everybody in one of the pictures, the one that looks most like the hero first. Two heads are never closer than this, so a second face
// that touches the first is only a part of it, such as an ear or something on the back.
const apart = (a, b) => Math.hypot((a.x + a.w / 2 - b.x - b.w / 2) * SIZE.width, (a.y + a.h / 2 - b.y - b.h / 2) * SIZE.height) > 1.2 * SIZE.width * Math.max(a.w, b.w);
export const peopleIn = (frame) => frame.faces.filter(isSomebody).sort((a, b) => (a.other ?? 0) - (b.other ?? 0))
  .reduce((all, f) => (all.every((other) => apart(f, other)) ? [...all, f] : all), []);

// How many people are in a picture, or null when nothing can look at it here. The surest face counts, and whoever else has skin like it.
// A fist, a wheel or the front of a car often looks like a face to the finder, but never like that one.
export async function countPeople(picture) {
  const seen = await watchClip({ pictures: [picture], hero: picture });
  return seen && peopleIn(seen.frames[0]).length;
}

// What is wrong with a clip, the worst first: [{ what, at (second), weight }].
//   comes    the hero should end up closer to the camera than at the beginning
//   busy     the hero bends down, so the face may be hidden for a while
//   brings   something new should be there at the end
//   sits     the hero sits in a vehicle at first, so the clothes are only seen in the second half
//   goesOn   it starts where an earlier clip ends
//   walks    the camera goes to another view, so of the place only the end can be compared
// Wrong clothes only count while they can be seen well, so for somebody who bends down that is at the end. And whatever the clip starts
// with is no mistake of its own: somebody has looked at the clip before, and let it pass.
// meets: the second at which the viewer's hand has to be gone with the can, because the hero gets it, or null when that never happens.
export function judgeClip(seen, { comes = false, busy = false, brings = false, sits = false, goesOn = false, walks = false } = {}) {
  const found = [];
  const say = (what, weight, i = null) => found.push({ what, weight, ...(i !== null && { at: at(i) }) });
  const frames = seen.frames.map((f) => ({ ...f, people: peopleIn(f) }));
  const n = frames.length;
  // A jump is sudden. Slowly, the place may shift a little, as when the camera drifts, but it has to stay the same place.
  // While the camera walks, what is near and what is far move differently, so even neighbouring pictures differ more.
  const sudden = frames.findIndex((f, i) => i && f.step !== null && f.step < (walks ? 0.62 : 0.87));
  const drifts = frames.map((f, i) => middle(frames.slice(Math.max(0, i - 1), i + 2).map((x) => x.place ?? 1))).findIndex((p) => p < 0.78);
  if (sudden > 0) say('jump', 90, sudden);
  else if (drifts > 0 && !walks) say('jump', 60, drifts);
  const reached = frames.slice(-3).map((f) => f.end).filter((v) => v !== undefined && v !== null);
  if (reached.length && Math.max(...reached) < 0.7) say('misses', 50, n - 1);
  // Only a hint: something that moves in the picture can look like this too, so it is no reason to film the part again.
  const strange = frames.findIndex((f) => f.patch >= 6);
  if (strange >= 0) say('scene', 5, strange);
  // Something may look like a face for a moment, so a stranger has to be there for half a second.
  const [one, two = one] = frames;
  const usual = Math.max(1, Math.min(one.people.length, two.people.length));
  const crowd = frames.map((f, i) => (f.people.length > usual ? i : -1)).filter((i) => i >= 0);
  if (crowd.length >= RATE / 2) say('stranger', 100, crowd[0]);
  // The wind alone changes a few levels. When there is hardly ever more, it is a still picture.
  const moves = frames.map((f) => f.moves).filter((m) => m !== undefined).sort((a, b) => a - b);
  if (n > RATE && moves[Math.floor(moves.length * 0.8)] < 6) say('still', 45);

  // Without a face in the picture of the hero, such as an animal's, nothing can be said about the hero.
  if (!seen.hero) return { problems: found.sort((a, b) => b.weight - a.weight), face: null, meets: null };

  const heroes = frames.map((f) => f.people[0] ?? null);
  const faces = heroes.map((h, i) => h && { ...h, i }).filter(Boolean);
  // Who became somebody else stays that way, so it takes a second, or the last pictures, because the film goes on from those.
  const before = (what) => (goesOn ? middle(faces.filter((f) => f.i < 3 && f[what] !== undefined).map((f) => f[what])) ?? 0 : 0);
  const like = asBefore(before('other'));
  const other = faces.findIndex((_, k) => (k + RATE <= faces.length || k === faces.length - 3) && middle(faces.slice(k, k + RATE).map((f) => f.other ?? 0)) > like);
  if (other >= 0) say('changed', 80, faces[other].i);

  const seenFrom = busy ? 0.7 : sits ? 0.45 : 0;
  const worn = faces.filter((f) => f.wears !== undefined && f.i >= n * seenFrom);
  const right = Math.max(1, before('wears') * 1.2);
  for (let k = 0; k + 4 <= worn.length; k += 1) {
    if (middle(worn.slice(k, k + 4).map((f) => f.wears)) > right) { say('clothes', 35, worn[k].i); break; }
  }

  const [first, end] = [heroes.slice(0, 4).find(Boolean), heroes.slice(-4)];
  const last = end.filter(Boolean).at(-1);
  const aside = (h) => !!h && Math.abs(h.x + h.w / 2 - 0.5) > 0.33;
  // Without a face at the end of the part before, it may be one that the finder doesn't see.
  const shows = !!first || !goesOn;
  if (end.filter(Boolean).length < 2) { if (shows) say('gone', 70, n - 1); }
  else if (aside(last)) { if (!aside(first)) say('aside', 50, n - 1); }
  else {
    if (last.h > 0.34 && !(first?.h > 0.34)) say('near', 40, n - 1);
    if (comes && first && last.h < first.h * 1.2) say('stays', 30, n - 1);
  }
  if (!busy && shows && faces.length < n / 2) say('hidden', 30);

  // Somebody who bends down can look a little like the last picture too, so what counts is from when on it stays like that.
  const missing = frames.findLastIndex((f) => !(f.there > 0.5));
  const arrived = missing < n - 1 ? missing + 1 : -1;
  if (brings && frames.some((f) => f.there !== undefined) && arrived < 0) say('empty', 45, n - 1);
  // The viewer lets go before the can is seen in the clip, because otherwise there would be two. Should the hero bend down for it, the can
  // goes down with him, and is gone at the lowest point.
  const shown = frames.findIndex((f, i) => f.shows > 0.15 && (frames[i + 1]?.shows ?? 1) > 0.15);
  const down = heroes.slice(0, Math.max(0, arrived)).map((h) => (h && first ? (h.y - first.y) / first.h : 0));
  const lowest = down.findIndex((d) => d > 0.4 && d === Math.max(...down));
  // Whoever takes something bends down for it or reaches for it, and it comes from somewhere. When it is there from one moment to the next
  // while the hero just stands there, the model has only blended it in.
  const stood = down.length > 0 && Math.max(...down) < 0.25 && heroes.slice(0, arrived).filter((h) => !h).length < 2;
  if (stood && shown >= 0 && arrived - shown < 2) say('pops', 20, arrived);
  const meets = arrived < 0 ? null : at(Math.min(arrived, ...(shown >= 0 ? [Math.max(0, shown - 1)] : []), ...(lowest >= 0 ? [lowest] : [])));
  // Held, lowered or turned, more than 0.6 of it is seen, and next to nothing when it has gone. For a moment an arm may hide it.
  const lost = frames.findIndex((_, i) => i + RATE / 2 <= n && frames.slice(i, i + RATE / 2).every((f) => f.kept < 0.4));
  if (lost >= 0) say('lost', 45, lost);
  return { problems: found.sort((a, b) => b.weight - a.weight), face: last ? { x: last.x, y: last.y, w: last.w, h: last.h } : null, meets };
}

// The same in words, for the page. name: what the hero is called.
const seconds = (at) => (at === undefined ? '' : ` at ${at} seconds`);
const WORDS = {
  stranger: (p) => `somebody else comes into the picture${seconds(p.at)}`,
  changed: (p, name) => `${name} looks different${seconds(p.at)}`,
  jump: (p) => `the place changes${seconds(p.at)}`,
  misses: () => 'it does not end the way it should',
  scene: (p, name) => `something around ${name} may look different for a while${seconds(p.at)}`,
  still: () => 'hardly anything moves',
  gone: (p, name) => `${name} is not in the picture at the end`,
  aside: (p, name) => `${name} walks out at the side`,
  near: (p, name) => `${name} comes too close to the camera`,
  stays: (p, name) => `${name} doesn't come closer`,
  hidden: (p, name) => `${name}'s face can hardly be seen`,
  clothes: (p, name) => `${name} wears the wrong clothes`,
  empty: (p, name) => `the can never gets into ${name}'s arms`,
  pops: (p, name) => `the can suddenly appears in ${name}'s arms${seconds(p.at)}`,
  lost: (p, name) => `the can disappears from ${name}'s arms${seconds(p.at)}`,
  unsure: (p, name) => `the app could not check whether ${name} really gets the can`,
};
export const inWords = (problem, name) => WORDS[problem.what](problem, name);
