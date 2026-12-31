// A meeting at the roadside, seen with the viewer's own eyes: they sit in their car, and across the road somebody sits in a vehicle that has stopped. Who
// that is, the vehicle and what the viewer brings are files that somebody chose from their own library. When one of them is missing its place stays empty,
// and nothing is thought up for it. The place is one that came with the app, see public/composite/places.
//
// project.direction says what the whole video is about: { id: 'stranded', driver, vehicle, fuel }, each the id of a file in its kit, or null. Somebody who was
// put into the seat, see public/composite/aboard.js, is one picture with the vehicle, so both have the same id then. So have they when a file of somebody shows
// both from the start, and the app knows that as soon as their eyes are marked in it.
import fs from 'node:fs';
import { needProfile } from '../library.js';
import { getProject, listProjects, projectDir, saveProject, saveQuietly } from '../storage.js';
import { sanitizeScenes } from '../storyboard.js';
import { tankIn } from '../../public/composite/cap.js';
import { cleanScene, placeNew, planOf } from '../../public/composite/plan.js';
import { voiceBegins } from '../../public/composite/spoken.js';
import { planNow } from '../approval/does.js';
import { momentsOf, staysSaid } from '../approval/look.js';
import { bringAsset, bringPlace, createComposite, staysDrawn, usualAsset } from './film.js';
import { broughtAs, ownThing } from './things.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const LONG = 3.4; // metres that an ordinary small car with an open top is long
// Somebody looks out of the window of their car, for four seconds. After a moment they say something, if there are any words in this scene.
const LOOKS_OUT = [{ id: 'first', what: 'wait', seconds: 1.5 }, { id: 'near', what: 'closer' }, { id: 'words', what: 'say', wait: false }, { id: 'then', what: 'wait', seconds: 2.1 }];
// The same in the versions before this one. There they sat nearly still all the time, like in a photo.
const SAT_STILL = [{ id: 'first', what: 'wait', seconds: 1.9 }, { id: 'words', what: 'say', wait: false }, { id: 'then', what: 'wait', seconds: 2.1 }];

// Whether somebody sits in the picture of a vehicle: they were put into its seat, or somebody has shown the app their eyes in it, because they are drawn there.
export const someoneIn = (asset) => !!(asset?.joined || asset?.eyes?.length);

// How tall the whole picture is when the vehicle in it is so long. asset: as it is in the kit.
export function tallFor(asset, long) {
  const [, , w, h] = asset.box ?? [0, 0, 1, 1];
  return Math.round(((long * h * (asset.height || 1)) / Math.max(1e-6, w * (asset.width || 1))) * 1000) / 1000;
}
const picked = (project, one, what) => {
  if (!one?.profile) return null;
  const who = needProfile(one.profile);
  const id = one.asset ?? usualAsset(who)?.id;
  if (!id) throw fail(`${who.name} has no file for scenes yet. Choose ${what} once more.`);
  return { who, asset: bringAsset(project, who.id, id) };
};

// vehicle, fuel: { profile, asset } from the library. fuel can be left out, or { app } for one that comes with the app, see things.js. Gives the new video, with the
// opening as its only scene.
export async function createMeeting({ title, vehicle, fuel = null, place = 'evening-hill' }) {
  if (!vehicle?.profile) throw fail('Choose the vehicle first.');
  if (fuel?.app) { const { profile, asset } = await ownThing(fuel.app); fuel = { profile: profile.id, asset: asset.id }; }
  const project = await createComposite({ title: title || 'First-person meeting', background: { place } });
  try { return await fillIn(project, { vehicle, fuel, place }); } catch (err) {
    fs.rmSync(projectDir(project.id), { recursive: true, force: true }); // it has just been made, and nothing is in it yet
    throw err;
  }
}
async function fillIn(project, { vehicle, fuel, place }) {
  const { place: { spots } } = await bringPlace(project, place);
  const scene = project.scenes[0].composite;
  const [car, can] = [picked(project, vehicle, 'the vehicle'), picked(project, fuel, 'what you bring')];
  const { slope, ...there } = spots.vehicle;
  // Whoever is met stays exactly as they are in the picture. They neither sway nor blink nor turn to the viewer. That can be changed on the page.
  const { sway, eyes, ...first } = placeNew(scene, car.asset, { name: car.asset.joined ? car.asset.name : car.who.name });
  const things = [{ ...first, tall: tallFor(car.asset, LONG), keys: [{ t: 0, ...there }], ignores: true, ...(slope && { slope }) }];
  // Whoever fills it up opens its fuel cap first. The app lays a small one over the picture for that, and it is there from the first moment on, because nothing may
  // change about a vehicle that somebody has said yes to.
  if (can && car.asset.kind === 'picture') things[0].cap = tankIn(car.asset) ?? undefined;
  // It stands beside the road from the first moment, outside of what is seen out of the window, so later nothing has to appear.
  // Where grass grows, some of it is in front of its foot.
  const { grass, ...beside } = spots.fuel;
  if (can) things.push({ ...placeNew({ ...scene, things }, can.asset, { name: can.who.name }), ...broughtAs(can.asset, beside), ...(grass && { sink: grass, grass: true }), keys: [{ t: 0, ...beside }] });
  const opening = cleanScene({ ...scene, things, camera: { kind: 'you' }, you: { does: LOOKS_OUT, car: { side: 'right' } } });
  const { seconds, says } = planOf(project, opening).you;
  opening.seconds = Math.ceil(seconds * 10) / 10;
  project.scenes = sanitizeScenes([{ title: 'The opening', composite: opening, sayAt: Math.round((says + 0.1) * 100) / 100 }]);
  project.direction = { id: 'stranded', driver: someoneIn(car.asset) ? car.asset.id : null, vehicle: car.asset.id, fuel: can?.asset.id ?? null };
  return saveProject(project);
}

// Something else is brought in a whole film: it stands where the one before stood, in every scene. Where nobody sees it, such as in the opening, a yes still counts, and
// so does a finished clip. other: { profile, asset } from the library, and stood, when it stood there before. The one before stays in the library, and direction.before
// says which it was and how it stood there, so that it can come back exactly like that.
const ITS = ['tall', 'sink', 'grass', 'look', 'turn', 'yaw', 'tip', 'lean', 'flat', 'sway'];
const only = (t, keys) => Object.fromEntries(keys.map((k) => [k, t[k]]));
export function bringInstead(project, other) {
  const { direction } = project;
  const was = project.kit?.[direction?.fuel];
  if (!was) throw fail('Nothing is brought in this film.');
  const now = bringAsset(project, other.profile, other.asset);
  if (now.id === was.id) return project;
  let stood = {};
  for (const s of project.scenes) {
    const mine = s.composite?.things.find((t) => t.asset === was.id);
    if (!mine) continue;
    if (s === project.scenes[0]) stood = only(mine, ITS);
    const change = () => { s.composite = cleanScene({ ...s.composite, things: s.composite.things.map((t) => (t.asset === was.id ? { ...t, asset: now.id, name: now.from?.name ?? now.name, ...only({}, ITS), ...(other.stood ?? broughtAs(now, t.keys[0])) } : t)) }); };
    const { never } = momentsOf(planNow(project, s));
    if (never.includes(mine.name)) staysDrawn(project, s, () => staysSaid(project, s, change)); else change();
  }
  Object.assign(direction, { fuel: now.id, ...(was.from && { before: { profile: was.from.id, asset: was.id, stood } }) });
  return project;
}

// Films that somebody has begun with such a version get the newer opening, too, as long as it was never drawn and nothing that happens in it was changed. Its first
// picture stays the one that they have said yes to, their words keep their moment, and it ends as before.
const asBegun = (does) => does.map(({ id, what, ...d }) => (what === 'say' ? [id, what] : [id, what, d]));
export function leanCloser() {
  for (const { id } of listProjects()) {
    const project = getProject(id);
    const scene = project?.scenes?.[0];
    if (!project?.direction || project.from === 'lab' || !scene?.composite?.you || project.media?.[scene.id]?.clips?.length) continue;
    const own = cleanScene(scene.composite);
    const { does } = cleanScene({ ...own, you: { ...own.you, does: SAT_STILL } }).you;
    const { seconds } = planOf(project, own).you;
    if (JSON.stringify(asBegun(own.you.does)) !== JSON.stringify(asBegun(does)) || own.seconds < seconds - 0.01 || own.seconds > seconds + 0.11) continue;
    const says = own.you.does.find((d) => d.what === 'say');
    const now = cleanScene({ ...own, you: { ...own.you, does: LOOKS_OUT.map((d) => (d.what === 'say' ? says : d)) } });
    now.seconds = Math.max(own.seconds, Math.ceil(planOf(project, now).you.seconds * 10) / 10);
    Object.assign(scene, { composite: now, durationSec: now.seconds, sayAt: voiceBegins(project, now) });
    saveQuietly(project);
  }
}

// Who was in a video together the last time, so that nobody has to look for them: { who, vehicle, fuel }, each the id of a profile that is still there. app: what they
// brought came with the app, and this is its name there, see things.js. Only then it is chosen by itself.
export function lastTogether() {
  const there = (id) => { try { return needProfile(id).id; } catch { return null; } };
  for (const { id } of listProjects().slice(0, 80)) {
    const project = getProject(id);
    const kit = project?.kit ?? {};
    const { vehicle, fuel } = project?.direction ?? {};
    if (kit[vehicle]?.from) return { who: there(kit[vehicle].joined?.who.profile), vehicle: there(kit[vehicle].from.id), fuel: there(kit[fuel]?.from?.id), ...(kit[fuel]?.app && { app: kit[fuel].app }) };
    const one = (type) => there((project?.uses ?? []).find((u) => u.type === type)?.id);
    if (one('character') && one('vehicle')) return { who: one('character'), vehicle: one('vehicle'), fuel: one('prop') };
  }
  return { who: null, vehicle: null, fuel: null };
}
