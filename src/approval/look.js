// The first picture of a scene that somebody put together from their own files, shown beside those files, and their yes to it. Nothing of such a scene
// is filmed before that, whoever asks for it: the page, the Autopilot or the AI Lab.
//
// The yes belongs to the composition: which files, how large, where they stand, the light and the view. When one of these is another one, the app asks
// again. What moves, what is heard and what is said can be changed without being asked once more, with one exception: when the eyes of a drawing are to look
// elsewhere than in its file, its face is another one for that moment. So that is shown too, and belongs to the yes. When it happens doesn't.
//
// Kept in project.approval.looks[id of the scene]: { key, eyes, pictures: [{ at, file, shows, looks, anew }], madeAt, said, note, saidAt, before }.
//   eyes: whose eyes look elsewhere, if anybody's do.   pictures: the first one of the scene, and more only for whoever is not in that one yet, or looks
//   elsewhere.   said: 'yes', 'no', 'change', or null while it is open.
//   before: { file, said, note }, the one that somebody didn't like.   last: { said, note }, when the very same picture was not liked before.
import fs from 'node:fs';
import path from 'node:path';
import { checkPlan } from '../../public/composite/check.js';
import { highAt, seenAt, toPicture, toPictureFrom, widthOf } from '../../public/composite/moves.js';
import { cleanScene, planOf } from '../../public/composite/plan.js';
import { eyesSeen } from '../../public/composite/seen.js';
import { eyesOf, goesAlong, isYou, whereOf } from '../../public/composite/you.js';
import { drawnKey, finely, stillAt } from '../composite/film.js';
import { FILM } from '../film.js';
import { mediaDir } from '../shot-files.js';
import { dataDir, newId, readJson } from '../storage.js';
import { fingerprint } from '../storyboard.js';
import { eyesAway, looksAway } from './does.js';

const ASPECT = FILM.width / FILM.height;
const MOST_MORE = 3; // pictures of later moments
// As large as the finished video. NOSTALGIA_SCENES, for the tests: smaller ones.
const size = () => { const [width, height] = (process.env.NOSTALGIA_SCENES || `${FILM.width}x${FILM.height}`).split('x').map(Number); return { width, height }; };
const looksOf = (project) => project.approval?.looks ?? {};

// ---------- What the yes belongs to ----------
const fileOf = (a) => a && [a.shown ?? a.made?.file ?? a.whole ?? a.original[0].file, a.box, a.foot, a.wheels, a.eyes];
// How something stands there in the beginning. Only what it does later is left out, so whatever else a thing can have one day belongs to the yes too.
function standing({ name, keys: [{ t, ...first }], way, sway, play, from, to, sound, rolls, glides, eyes, loose, acts, ...rest }) {
  return { ...rest, first, comesLater: from > 0, face: acts && [acts.feeling, acts.expression] };
}
export function lookKey(project, scene) {
  const { background, view, light, camera, things, front, you } = cleanScene(scene.composite);
  // In place are also its pictures from other spots (nearer): an AI has painted them, so nobody uses them in a film without having shown them.
  const { from, speed, loop, ...place } = background;
  const mine = camera.kind === 'you' && you ? { car: you.car, start: you.start, has: you.has } : camera.kind === 'led' ? { eyes: camera.eyes[0], body: camera.body !== false } : null;
  return fingerprint('look 1', {
    place, starts: from, view, light, front, tip: camera.tip, mine, things: things.map(standing),
    files: [background.asset, ...things.map((t) => t.asset)].filter(Boolean).map((id) => [id, fileOf(project.kit?.[id])]),
  });
}
// Whose eyes are to look elsewhere than in their file at some moment: ids.
function eyesTold(project, scene) {
  const c = cleanScene(scene.composite);
  return c.things.filter((t) => looksAway(c, t, project.kit?.[t.asset])).map((t) => t.id);
}
// A yes to a face that looks elsewhere is also one to the face as it is in the file, but not the other way round.
const isCovered = (look, project, scene) => look?.key === lookKey(project, scene) && eyesTold(project, scene).every((id) => look.eyes?.includes(id));
// A yes that was given somewhere else: the motion test asks for the same scene itself, see src/motion-test.js.
function yesFromTest(project, scene) {
  const test = readJson(path.join(dataDir(), 'motion-test', 'roadside.json'), null);
  return test?.project === project.id && !!test.approved && test.approved === drawnKey(project, scene);
}
// In the AI Lab somebody has said yes to the scene that all versions come from, see copyOf in src/lab/copies.js. The versions are there to be compared.
export const isVersion = (project) => project.from === 'lab' && project.approval?.base === true;
// What was filmed already with exactly these pictures is not filmed again, for example when only the sound is another one.
const isFilmed = (project, scene) => { const key = drawnKey(project, scene); return !!project.media?.[scene.id]?.clips.some((v) => v.drawn === key && fs.existsSync(path.join(mediaDir(project.id), v.file))); };
export const hasYes = (project, scene) => { const look = looksOf(project)[scene.id]; return (look?.said === 'yes' && isCovered(look, project, scene)) || isVersion(project) || isFilmed(project, scene) || yesFromTest(project, scene); };
export const allHaveYes = (project) => project.scenes.every((s) => !s.composite || hasYes(project, s));
// The picture that fits the scene as it is now, whatever was said about it. Null when there is none.
export function currentLook(project, scene) {
  const look = looksOf(project)[scene.id];
  return isCovered(look, project, scene) && eyesTold(project, scene).length === (look.eyes?.length ?? 0) && look.pictures.every((p) => fs.existsSync(path.join(mediaDir(project.id), p.file))) ? look : null;
}

// ---------- Which moments ----------
// How much of everybody can be seen at a moment: { id, name, inside, high, covers }, all in parts of 1. inside: how much of it is within the picture. covers:
// how much of the picture it fills.
function seenIn(plan, t) {
  const eyes = eyesOf(plan, t);
  const moved = isYou(plan) || goesAlong(plan);
  const see = (p) => (moved ? toPictureFrom(plan.view, eyes, p, ASPECT) : toPicture(plan.view, p, ASPECT));
  return plan.things.filter((x) => seenAt(x, t) > 0.5).map((x) => {
    const at = whereOf(plan, x, t);
    const half = widthOf(plan.assets[x.asset], at.tall, x.look?.facing) / 2;
    const [left, right] = [see({ ...at, side: at.side - half }), see({ ...at, side: at.side + half })];
    const top = moved ? see({ ...at, above: at.above + at.tall }).y : left.y - highAt(plan.view, at.tall, at.far);
    const [wide, high] = [Math.abs(right.x - left.x), left.y - top];
    const shown = moved && see(at).away < 0.1 ? 0 : 1;
    const part = (a, b) => shown * Math.max(0, Math.min(1, b) - Math.max(0, a));
    const covers = part(Math.min(left.x, right.x), Math.max(left.x, right.x)) * part(top, left.y);
    return { id: x.id, name: x.name, inside: wide > 0 && high > 0 ? covers / (wide * high) : 0, high, covers };
  });
}
// A vehicle right in front of somebody reaches out of the picture on all sides, and nobody would say that it can't be seen.
const WELL = { inside: 0.5, high: 0.03, covers: 0.25 };
const isSeen = (x) => (x.inside >= WELL.inside && x.high >= WELL.high) || x.covers >= WELL.covers;
// How well the eyes of a drawing are seen at a moment, or 0 when they are outside of the picture.
const eyesIn = (plan, thing, t) => { const at = eyesSeen(plan, thing, t, ASPECT); return at ? (at.wide * at.seen) / at.eyes : 0; };
// The moment at which one sees best that somebody's eyes look elsewhere than in their file, or one that is shown anyway, when it is almost as good. shown: the
// seconds of those. Null when they never do so, and undefined when they do while nobody can see them.
function whenAway(plan, thing, shown) {
  const worth = (t) => Math.min(1.5, eyesAway(thing, plan.assets[thing.asset], t)) * eyesIn(plan, thing, t);
  const all = Array.from({ length: Math.max(1, Math.floor(plan.seconds / 0.125)) }, (_, i) => i * 0.125).filter((t) => eyesAway(thing, plan.assets[thing.asset], t) > 0).map((t) => [t, worth(t)]);
  if (!all.length) return null;
  const [at, best] = all.reduce((a, b) => (b[1] > a[1] + 1e-6 ? b : a));
  return best > 0 ? shown.find((t) => worth(t) > 0.5 * best) ?? at : undefined;
}
// When the eyes are closest to the spot from which the place was painted once more, see public/composite/nearer.js.
function whenNear(plan, spot) {
  const far = (t) => { const e = eyesOf(plan, t); return Math.hypot(e.x - spot.x, e.y - spot.y, e.z - spot.z) + Math.abs(e.yaw - spot.yaw) / 60; };
  const all = Array.from({ length: Math.floor(plan.seconds / 0.25) + 1 }, (_, i) => i * 0.25);
  return all.reduce((a, b) => (far(b) < far(a) ? b : a));
}
// The first picture, and later ones only for whoever is not seen in it, or looks elsewhere then: [{ at, shows: [names], looks: [names] }]. shows says who is
// new in it, and looks whose eyes are not as in their file. never: who is not seen in any of them. unseen: whose eyes look elsewhere when nobody can see
// them. anew: the place out of a picture that an AI has painted from there.
export function momentsOf(plan) {
  const first = seenIn(plan, 0).filter(isSeen);
  let left = plan.things.filter((x) => !first.some((f) => f.id === x.id));
  const moments = [{ at: 0, shows: first.map((x) => x.name) }];
  const unseen = [];
  for (const x of plan.things) {
    const when = whenAway(plan, x, moments.map((m) => m.at));
    if (when === undefined) unseen.push(x.name);
    if (typeof when !== 'number') continue;
    const at = Math.round(when * 100) / 100;
    let one = moments.find((m) => m.at === at);
    if (!one) {
      const fresh = seenIn(plan, at).filter(isSeen).filter((s) => left.some((l) => l.id === s.id));
      left = left.filter((l) => !fresh.some((s) => s.id === l.id));
      moments.push(one = { at, shows: fresh.map((s) => s.name) });
    }
    (one.looks ??= []).push(x.name);
  }
  const all = left.length ? Array.from({ length: Math.max(1, Math.floor(plan.seconds / 0.25)) }, (_, i) => i * 0.25).map((t) => ({ t, seen: seenIn(plan, t).filter(isSeen) })) : [];
  const most = MOST_MORE + moments.length - 1;
  while (left.length && moments.length <= most) {
    const worth = ({ seen }) => seen.filter((x) => left.some((l) => l.id === x.id)).reduce((n, x) => n + x.inside * Math.min(1, x.high / 0.3), 0);
    const best = all.reduce((a, b) => (worth(b) > worth(a) + 1e-6 ? b : a), all[0]);
    if (!best || worth(best) <= 0) break;
    const fresh = best.seen.filter((x) => left.some((l) => l.id === x.id));
    moments.push({ at: Math.round(best.t * 100) / 100, shows: fresh.map((x) => x.name) });
    left = left.filter((l) => !fresh.some((x) => x.id === l.id));
  }
  for (const spot of (plan.background?.nearer ?? []).slice(0, MOST_MORE)) {
    const at = Math.round(whenNear(plan, spot) * 100) / 100;
    const same = moments.find((m) => Math.abs(m.at - at) < 0.3);
    if (same) same.anew = true; else moments.push({ at, shows: [], anew: true });
  }
  return { moments: moments.sort((a, b) => a.at - b.at), never: left.map((x) => x.name), unseen };
}

// ---------- The pictures ----------
// They are drawn exactly like the finished video. Gives what keepLook() saves.
export async function drawLook(project, scene, { check = () => {} } = {}) {
  const [key, eyes] = [lookKey(project, scene), eyesTold(project, scene)];
  const { moments } = momentsOf(planOf(project, cleanScene(scene.composite)));
  const name = `look-${scene.id.slice(0, 8)}-${newId().slice(0, 8)}`;
  const pictures = [];
  try {
    for (const [i, { at, shows, looks, anew }] of moments.entries()) {
      check();
      const file = `${name}-${i + 1}.png`;
      pictures.push({ at, file, shows, ...(looks && { looks }), ...(anew && { anew }) });
      await stillAt(project, at, path.join(mediaDir(project.id), file), { ...size(), ...finely(), check, sceneId: scene.id });
    }
  } catch (err) {
    for (const { file } of pictures) fs.rmSync(path.join(mediaDir(project.id), file), { force: true });
    throw err;
  }
  return { key, ...(eyes.length && { eyes }), pictures, madeAt: new Date().toISOString(), said: null };
}
const drop = (project, files) => { for (const file of files) if (/^look-[\w-]+\.png$/.test(file ?? '')) fs.rmSync(path.join(mediaDir(project.id), file), { force: true }); };
const filesIn = (look) => [...(look?.pictures ?? []).map((p) => p.file), look?.before?.file].filter(Boolean);
// The one before stays beside it when somebody didn't like it, so they can see what has changed. What belongs to scenes that are gone is cleared away.
export function keepLook(project, sceneId, look) {
  project.approval ??= {};
  const looks = (project.approval.looks ??= {});
  const old = looks[sceneId];
  if (!project.scenes.some((s) => s.id === sceneId)) return drop(project, filesIn(look));
  const said = ['no', 'change'].includes(old?.said) ? old : old?.last;
  const before = said ? { file: old.pictures[0].file, said: said.said, ...(said.note && { note: said.note }) } : old?.said === null ? old.before : undefined;
  looks[sceneId] = { ...look, ...(before && { before }) };
  const keeps = new Set(filesIn(looks[sceneId]));
  drop(project, filesIn(old).filter((f) => !keeps.has(f)));
  for (const id of Object.keys(looks)) if (!project.scenes.some((s) => s.id === id)) { drop(project, filesIn(looks[id])); delete looks[id]; }
  return looks[sceneId];
}

// ---------- The question ----------
const isOpen = (project, scene) => { const look = currentLook(project, scene); return !!look && look.said === null && !hasYes(project, scene); };
export const openLooks = (project) => project.scenes.filter((s) => s.composite && isOpen(project, s));
export function answerLook(project, sceneId, { answer, note = '' }) {
  const look = project.approval.looks[sceneId];
  Object.assign(look, { said: answer, saidAt: new Date().toISOString() });
  if (note) look.note = note; else delete look.note;
  delete look.last;
  if (answer === 'yes') { drop(project, [look.before?.file]); delete look.before; }
}
// Somebody who asks for the video once more, without having changed anything after a no, is asked once more.
export function askAgain(project, sceneId) {
  const look = project.approval?.looks?.[sceneId];
  if (!look) return;
  if (look.said === 'no' || look.said === 'change') look.last = { said: look.said, ...(look.note && { note: look.note }) };
  look.said = null;
  delete look.note;
}
// What could go wrong in it, worked out from where everything stands. Only what is seen in the first picture, or never.
export function oddIn(project, scene) {
  const plan = planOf(project, cleanScene(scene.composite));
  const { never, unseen } = momentsOf(plan);
  const { found } = checkPlan(plan, { aspect: ASPECT, height: FILM.height });
  // In a video that follows a plan, what the viewer only finds later stands there from the beginning, outside of what is seen, see src/composite/meeting.js.
  const later = project.direction ? plan.things.find((x) => x.asset === project.direction.fuel)?.name : null;
  return [
    ...never.map((name) => (name === later ? { level: 'info', text: `${name} is there already, outside of this view. You find it in a later scene.` }
      : { level: 'warn', text: `${name} is hardly seen anywhere in this scene. Move it into the picture, or make it larger.` })),
    ...unseen.filter((name) => !never.includes(name)).map((name) => ({ level: 'warn', text: `The eyes of ${name} look elsewhere in this scene, but they are outside of the picture then, so nobody sees it.` })),
    ...found.filter((f) => ['soft', 'floating', 'sinking', 'collision'].includes(f.kind) && f.at < 0.5 && f.bad >= 0.3).slice(0, 3).map((f) => ({ level: 'warn', text: f.text })),
  ];
}
