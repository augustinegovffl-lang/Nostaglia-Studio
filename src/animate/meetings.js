// A whole scene out of the library, without anybody placing anything: somebody of it meets the viewer, see public/composite/meetings.js. This file
// knows who and what of the library can take part, which of the meetings would be something new, and how the light falls in the place where it happens.
//
// No AI has any part in it. Nobody does more than their own file can, and what comes out is an ordinary video of somebody's own files. So everything in
// it can still be moved by hand.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { checkPlan } from '../../public/composite/check.js';
import { guessHorizon, guessLight, readPlace } from '../../public/composite/light.js';
import { meet, MEETINGS, roomToTurn, saysAt, scenesOf, skillsOf, whyNotMeet } from '../../public/composite/meetings.js';
import { cropOf } from '../../public/composite/moves.js';
import { blankScene, placeNew, planOf } from '../../public/composite/plan.js';
import { bringAsset, dropUnusedKit, usualAsset } from '../composite/film.js';
import { SOON } from '../ends.js';
import { listProfiles, nameIn, needProfile } from '../library.js';
import { asInKit, kitDir } from '../shelf.js';
import * as store from '../storage.js';
import { sanitizeScenes } from '../storyboard.js';
import { FFMPEG } from '../video.js';

const ASPECT = 9 / 16;

// ---------- Who and what can take part ----------
// Whoever has a file that can stand in a scene. A place has to be a picture or a film.
export const canStand = (p) => { const file = usualAsset(p); return !!file && (p.type !== 'place' || file.kind !== 'model'); };
const fileOf = (p) => { const file = usualAsset(p); return file && asInKit(p, file); };
// What came with a game only meets others of that game. What has none goes with everybody.
const sameWorld = (p, star) => !p.game || p.game === star.game;
const sayIn = (name) => (/^\p{Lu}\p{Ll}/u.test(name) && !/\s\p{Lu}/u.test(name) ? name[0].toLowerCase() + name.slice(1) : name); // "my old lamp", but "my Red Rider"
const tell = (star, other) => ({ N: star.name, M: other && (other.type === 'prop' ? sayIn(other.name) : other.name) });
const named = (list, words) => list.filter((p) => nameIn(p.name).test(words));

// What was put together before, the newest first: [{ project, at, ...what is in it }]. Versions of an experiment are one video.
export const putBefore = () => store.listProjects().map(({ id }) => store.getProject(id)).filter((p) => p?.put && p.from !== 'lab').map((p) => ({ ...p.put, project: p.id, at: p.createdAt })).sort((a, b) => String(b.at).localeCompare(String(a.at)));

// Every meeting that is possible with this one, the best first: [{ text, short, put, fits }]. short: "comes up to you". put: what putTogether() needs.
//   cast     who else may be in it: profiles of characters
//   idea     words of somebody who wants something special. What fits them comes first, with fits: true. Words in "quotes" are what the viewer says
//   before   see putBefore(). Whatever was there lately has to wait
//   liked    { [project]: from 0 to 1 } what somebody said about those videos
// Every meeting comes once for each other character or thing, with the place and the words that were there least.
export function meetingsWith(star, { cast = [], idea = '', before = putBefore(), liked = {} } = {}) {
  const file = fileOf(star);
  if (!file) return [];
  const all = listProfiles().filter((p) => canStand(p) && p.id !== star.id && sameWorld(p, star));
  // Whatever somebody names is what they mean.
  const only = (list) => { const said = idea ? named(list, idea) : []; return said.length ? said : list; };
  const places = only(all.filter((p) => p.type === 'place'));
  const others = { prop: only(all.filter((p) => p.type === 'prop')), character: only(cast.filter((p) => p.type === 'character' && p.id !== star.id && canStand(p) && sameWorld(p, star))) };
  const quotes = [...idea.matchAll(/["“]([^"“”]{2,120})["”]/g)].map((m) => m[1].trim()).slice(0, 2);
  const theirs = idea.replace(/["“][^"“”]*["”]/g, ' ');
  // How much there was of something lately. The last time counts most.
  const lately = (is) => before.reduce((n, b, i) => n + (is(b) ? 1 / (1 + i * 0.4) : 0), 0);
  const found = [];
  Object.entries(MEETINGS).forEach(([id, m], nr) => {
    const judged = before.filter((b) => b.meeting === id && liked[b.project] !== undefined).map((b) => liked[b.project] - 0.5);
    const taste = judged.reduce((n, v) => n + v, 0) / (judged.length + 1);
    for (const other of m.with ? others[m.with] : [null]) {
      if (whyNotMeet(id, { star: file, other: other && fileOf(other), type: star.type })) continue;
      const told = { ...tell(star, other), looks: skillsOf(file).looks };
      const place = [...places].sort((a, b) => lately((x) => x.place === a.id) - lately((x) => x.place === b.id))[0];
      const words = m.words.map((_, i) => i).sort((a, b) => lately((x) => x.meeting === id && x.words === a) - lately((x) => x.meeting === id && x.words === b))[0];
      if (!place) continue;
      // What happens counts more than with what: "I give Moss my old lamp" is not somebody who kneels beside it.
      const [happens, is] = theirs.trim() ? [m.fits.test(theirs), !!other && named([other], theirs).length > 0] : [quotes.length > 0, false];
      const fits = happens || is;
      const cost = 3 * lately((x) => x.meeting === id && x.star === star.id) + lately((x) => x.meeting === id) + (other ? lately((x) => x.other === other.id) : 0) - 3 * taste - (happens ? 100 : 0) - (is ? 50 : 0) + nr * 0.01;
      found.push({ cost, fits, short: `${m.name[0].toLowerCase()}${m.name.slice(1)}`, text: `${m.says(told)} It happens here: ${place.name}.`, put: { meeting: id, star: star.id, other: other?.id ?? null, place: place.id, words, side: before.length % 2 ? -1 : 1, ...(quotes.length && { says: quotes }) } });
    }
  });
  return found.sort((a, b) => a.cost - b.cost).map(({ cost, ...m }) => m);
}
// Why nothing can be put together with this one, in one sentence, or null.
export function whyNoMeeting(star) {
  if (!canStand(star)) return `${star.name} has no file for scenes yet. Add a picture without a background or a 3D file in the library first.`;
  if (!listProfiles().some((p) => p.type === 'place' && canStand(p) && sameWorld(p, star))) return 'There is no place yet in which it could happen. Add a picture of one in the library first.';
  return meetingsWith(star, { before: [] }).length ? null : `The app knows no meeting that the file of ${star.name} can do.`;
}

// ---------- The place, and the can ----------
// A small copy of a part of a picture: { data, width, height }, or null. part: its left and upper edge, its width and its height, from 0 to 1.
async function smallCopy(project, kit, [x, y, w, h], width, height) {
  const dir = kitDir(store.projectDir(project.id), kit.id);
  const file = [kit.shown, kit.made ? kit.thumb : kit.original?.[0]?.file, kit.thumb].filter(Boolean).map((f) => path.join(dir, f)).find((f) => fs.existsSync(f));
  if (!file) return null;
  const { stdout } = await promisify(execFile)(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-i', file, '-frames:v', '1', '-vf', `crop=iw*${w}:ih*${h}:iw*${x}:ih*${y},scale=${width}:${height}:flags=area,format=rgba`, '-f', 'rawvideo', '-'], { ...SOON, encoding: 'buffer', maxBuffer: 2 ** 22 });
  return stdout.length < width * height * 4 ? null : { data: stdout, width, height };
}
// Where the ground ends in the part of it that is seen, and where its light comes from. The page finds both in the same way, from a copy as small as this.
async function lookAtPlace(project, scene) {
  const kit = project.kit[scene.background.asset];
  const seen = await smallCopy(project, kit, cropOf(scene.background, [kit.width, kit.height], ASPECT), 48, Math.round(48 / ASPECT));
  if (!seen) return;
  const found = guessHorizon(seen);
  if (found.sure > 0.3) scene.view.horizon = found.at;
  Object.assign(scene.light, guessLight(readPlace(seen), scene.view));
}

// On which side a flat can has its spout. It stands out at the top, beside the handle, so there is more of the picture in that corner. Most have it on the
// right, and so it is when nobody can tell.
async function spoutOf(project, kit) {
  if (kit.kind === 'model') return undefined;
  const seen = await smallCopy(project, kit, kit.box ?? [0, 0, 1, 1], 20, 20);
  if (!seen) return undefined;
  const much = (from) => { let sum = 0; for (let y = 0; y < 5; y += 1) for (let x = from; x < from + 4; x += 1) sum += seen.data[(y * 20 + x) * 4 + 3] / 255; return sum / 20; };
  return much(0) - much(16) > 0.15 ? 'left' : 'right';
}

// ---------- Putting it together ----------
const FIRST_WORDS = [0.6, 0.45]; // seconds after a shot begins, when the viewer says something in it, unless the meeting says when
// Fills a video of own files with one of these meetings. put: from meetingsWith(). What was in the video before is gone, so this is for one in which nothing
// is made yet. Gives how good the places are in which everybody stands: 0 when nothing is wrong with them.
export async function putTogether(project, put) {
  const m = MEETINGS[put.meeting];
  const [star, other, place] = [put.star, put.other, put.place].map((id) => id && needProfile(id));
  const [me, it, back] = [star, other, place].map((p) => p && bringAsset(project, p.id, usualAsset(p).id));
  const base = blankScene();
  base.background = { asset: back.id };
  await lookAtPlace(project, base);
  for (const kit of [me, it]) if (kit) base.things.push(placeNew(base, kit));
  const { background, ...room } = roomToTurn(base.background, [back.width, back.height], base.view);
  const spout = it && skillsOf(it).pours ? await spoutOf(project, it) : undefined;
  const shotsOf = (side) => scenesOf(project, base, meet(put.meeting, { star: { asset: me }, other: it && { asset: it, spout }, side, view: base.view, turns: room.turns }), { background });
  const faults = (shots) => shots.reduce((n, c) => n + checkPlan(planOf(project, c)).found.reduce((k, f) => k + f.bad, 0), 0);
  // It can also happen the other way around, and whichever of the two has less wrong with it is taken.
  const [one, two] = [put.side, -put.side].map((side) => { const shots = shotsOf(side); return { side, shots, bad: faults(shots) }; });
  const best = two.bad < one.bad - 0.05 ? two : one;
  const told = { ...tell(star, other), looks: skillsOf(me).looks };
  const words = m.words[put.words].map((text, i) => (put.says?.length ? put.says[i] ?? '' : text.replaceAll('{M}', told.M ?? '')));
  const shows = m.shows(told);
  project.scenes = sanitizeScenes(best.shots.map((composite, i) => ({ title: `Scene ${i + 1}`, visual: shows[i], composite, narration: words[i], sayAt: saysAt(project, composite) ?? FIRST_WORDS[i] })));
  Object.assign(project, { title: `${star.name} ${m.name[0].toLowerCase()}${m.name.slice(1)}`.slice(0, 80), idea: m.says(told), put: { ...put, side: best.side } });
  dropUnusedKit(project);
  return { bad: best.bad };
}
