// From a scene of somebody's own files to clips of the video model. The app draws the pictures between which it films, exactly as they are in the
// scene, and says in words what happens, see words.js. What comes out is an ordinary video of the scene editor, so everything that can be done with
// one of those can be done with it as well: the review, one clip once more, another movement.
//
// The scene that it was made from is never touched, because this only ever works on a copy.
import fs from 'node:fs';
import path from 'node:path';
import { cleanScene, planOf } from '../../public/composite/plan.js';
import { tonesOf } from '../checks.js';
import { secondsOf, stillAt } from '../composite/film.js';
import { withItsFilm } from '../composite/follow.js';
import { layScenes } from '../composite/sound.js';
import { placeAsSet } from '../direct.js';
import { knownKey } from '../expected.js';
import { listProfiles, useProfile } from '../library.js';
import { lookAtPicture } from '../look.js';
import { currentSpeech, mediaDir, mediaOf, speechKey } from '../media.js';
import { startIn } from '../modes.js';
import { takenOver } from '../inspect/direction.js';
import { cleanFrame, setBase } from '../scene-maker.js';
import { newId } from '../storage.js';
import { isComposite, LIMITS, sanitizeOptions, sanitizeScenes } from '../storyboard.js';
import { givenAtFirst } from '../sight/given.js';
import { throughOwnEyes, whoIsIn } from './knows.js';
import { makeLooks } from './looks.js';
import { doneBy } from './steps.js';
import { drawTwin } from './twin.js';
import { inWords } from './words.js';

const round = (n) => Math.round(n * 100) / 100;
const short = (id) => id.replaceAll('-', '').slice(0, 8);

// ---------- How long ----------
// A clip can only be so long, so a longer scene becomes several that go on from each other: [{ from, to }].
export const cutIn = (seconds, most = LIMITS.maxDuration) => { const n = Math.max(1, Math.ceil(seconds / most - 0.02)); return Array.from({ length: n }, (_, i) => ({ from: round((seconds * i) / n), to: round((seconds * (i + 1)) / n) })); };
// Leaves only the first seconds of a video of own files. A walk of the viewer goes on at the same speed, and not the whole way in less time. Of a list of
// what they do, only that stays for which there is time, see steps.js.
const LEAST = 2; // seconds: less of a scene than that is no scene
export function shorten(project, seconds) {
  let left = seconds;
  const keeps = [];
  for (const s of project.scenes) {
    const long = secondsOf(s);
    if (left < LEAST && keeps.length) break;
    if (long > left + 0.05) {
      const c = cleanScene(s.composite);
      const { camera } = c;
      const go = camera.go ?? { walk: 1.5, push: 1 }[camera.kind];
      if (go !== undefined) camera.go = round((go * left) / long);
      if (camera.kind === 'you' && c.you?.does.length) {
        const does = doneBy(planOf(project, c), c.you.does, left);
        if (!does.length && keeps.length) break; // no time for anything
        c.you.does = does.length ? does : c.you.does.slice(0, 1);
      }
      if (camera.kind === 'turn') camera.b = round((camera.a ?? -8) + (((camera.b ?? 8) - (camera.a ?? -8)) * left) / long);
      s.composite = cleanScene({ ...c, seconds: left });
      s.durationSec = left;
    }
    keeps.push(s);
    left = round(left - secondsOf(s));
  }
  if (keeps.length < project.scenes.length) project.later = project.scenes.slice(keeps.length);
  project.scenes = keeps;
  return project;
}

// ---------- What it needs ----------
const profilesIn = (project) => { const all = new Map(listProfiles().map((p) => [p.id, p])); return [...new Set(project.scenes.flatMap((s) => (s.composite?.things ?? []).map((t) => t.asset)))].map((asset) => ({ asset, profile: all.get(project.kit?.[asset]?.from?.id) })).filter((x) => x.profile); };
export const realIn = (project) => profilesIn(project).find((x) => x.profile.person)?.profile ?? null;
const placeOf = (project, scene) => { const from = project.kit?.[scene.composite.background.asset]?.from; const p = from && listProfiles().find((x) => x.id === from.id); return p ? p.description || p.name : ''; };

// Every clip that the video model will film: [{ scene, from, to, first, last, words }]. first and last: the files of its two pictures.
function partsOf(project) {
  const described = Object.fromEntries(listProfiles().map((p) => [p.id, p.description]));
  return project.scenes.flatMap((s) => {
    const c = cleanScene(s.composite);
    return cutIn(c.seconds).map(({ from, to }, i, all) => ({ scene: s.id, n: i, of: all.length, from, to, first: `whole-${short(s.id)}-${i}.png`, last: `whole-${short(s.id)}-${i + 1}.png`, words: inWords(project, c, { from, to, described, place: placeOf(project, s) }) }));
  });
}
// Draws the pictures, and brings along how everybody looks. It is kept with the video until that is turned into one for the video model. This needs
// the whole Mac, so whoever calls it has waited for their turn, see takeTurn in runs.js. made: somebody has said that nobody in it is a real person.
// twins: whether the app draws the clips itself as well, see twin.js.
export async function prepare(project, { check = () => {}, say = () => {}, made = false, twins = true } = {}) {
  const dir = mediaDir(project.id);
  fs.mkdirSync(dir, { recursive: true });
  // How the camera of a film moves has to be known first, because where everybody is in the picture depends on it.
  for (const s of project.scenes) { check(); await withItsFilm(project, s, { check }); }
  const parts = partsOf(project);
  const faces = {};
  const wanted = [...new Map(parts.flatMap((p) => [[p.first, { scene: p.scene, at: p.from }], [p.last, { scene: p.scene, at: p.to }]]))];
  for (const [i, [file, { scene, at }]] of wanted.entries()) {
    check();
    say(`Drawing picture ${i + 1} of ${wanted.length} for the video AI`);
    if (!fs.existsSync(path.join(dir, file))) {
      // Whoever stops it in the middle of a picture leaves no half of one behind.
      const half = path.join(dir, `half-${file}`);
      await stillAt(project, at, half, { sceneId: scene, check });
      fs.renameSync(half, path.join(dir, file));
    }
    // When nobody can look at the picture, it counts as one of somebody real, to be on the safe side.
    faces[file] = (await lookAtPicture(path.join(dir, file)))?.face !== false;
  }
  // Who can be seen in each clip, and how much its light changes because the viewer looks somewhere else. What the video AI makes is compared with that.
  for (const p of parts) {
    check();
    const [a, b] = await Promise.all([p.first, p.last].map((file) => tonesOf(path.join(dir, file)).catch((err) => { console.error(err.message); return null; })));
    const turns = a && b && Object.fromEntries(['light', 'u', 'v'].map((key) => [key, round(b[key] - a[key])]));
    const scene = cleanScene(project.scenes.find((s) => s.id === p.scene).composite);
    // And where everybody's own picture is in the beginning, with a copy of it, so that the clip can be laid next to it, see src/sight/alike.js.
    const given = givenAtFirst(project, scene, p.from).map(({ from, ...one }) => {
      const file = `given-${one.asset}${path.extname(from)}`;
      if (!fs.existsSync(path.join(dir, file))) fs.copyFileSync(from, path.join(dir, file), fs.constants.COPYFILE_FICLONE);
      return { ...one, file };
    });
    p.knows = { who: whoIsIn(project, scene, p), ...(throughOwnEyes(project, scene) && { own: true }), ...(turns && { turns }), ...(given.length && { given }) };
  }
  const alone = twins ? parts.filter((p) => p.of === 1) : [];
  for (const [i, p] of alone.entries()) {
    check();
    say(`Moving your files by themselves, scene ${i + 1} of ${alone.length}, in case the video AI gets it wrong`);
    p.twin = await drawTwin(project, p, { check });
  }
  // How everybody looks: the pictures of the library, or one out of the file that stands in the scene.
  const holder = { id: project.id, uses: [] };
  for (const { asset, profile } of profilesIn(project)) {
    if (holder.uses.some((u) => u.id === profile.id)) continue;
    if (profile.pictures.length) { useProfile(holder, profile.id); continue; }
    const own = profile.assets?.find((a) => a.id === asset);
    if (!own) continue; // it has left the library since
    let pictures;
    try { pictures = await makeLooks(profile, own, dir, { check }); } catch (err) { check(); if (!err.status) console.error(err); continue; } // a 3D file that can't be drawn right now has no picture
    const { id, type, name, description, person, drawn, size } = profile;
    holder.uses.push({ id, type, name, description, ...(person && { person }), ...(drawn && { drawn }), ...(size && { size }), pictures });
  }
  // What is heard in it: real recordings of the place, the steps of the viewer, an engine. The clips get the same, so it stays the same place.
  say('Putting the sound together');
  const sound = `heard-${newId().slice(0, 8)}.wav`;
  const spoken = project.scenes.map((s) => currentSpeech(project, s)?.seconds ?? 0);
  const heard = await layScenes(project, project.scenes, path.join(dir, sound), { last: placeAsSet(project.scenes)(spoken, project.scenes.map(secondsOf)).last });
  project.animate = { parts, faces, uses: holder.uses, made, sound: heard && sound };
  return project.animate;
}
// The recording that lies under clips that were filmed from such a scene: { file }, and file is null where somebody wants to hear nothing. Gives
// null for every other video, and when the clips are no longer the same ones in the same order. Then each clip is heard with its own sound.
const lengths = (project) => project.scenes.map((s) => `${s.id} ${s.durationSec}`).join(', ');
export function soundOfScene(project) {
  const { file, under } = project.heard ?? {};
  if (!under || under !== lengths(project)) return null;
  if (!file) return { file: null };
  const at = path.join(mediaDir(project.id), path.basename(file));
  return fs.existsSync(at) ? { file: at } : null;
}

// ---------- Into a video of the scene editor ----------
// way: 'ai' begins with the first picture and is told the rest in words. 'hybrid' has to end every clip on the picture in which everybody stands
// where the scene says. dry: only what would be different, without touching a file.
export function letTheAi(project, way, { dry = false } = {}) {
  if (!isComposite(project.options)) return project;
  const { parts, faces, uses, made, sound } = project.animate ?? { parts: partsOf(project), faces: {}, uses: [], made: false };
  const old = new Map(project.scenes.map((s) => [s.id, s]));
  const spoke = project.media ?? {};
  const { options, setup } = startIn({ mode: 'scenes', options: { kind: 'scenes', look: 'real' } });
  const { voice, captions, pitch } = project.options;
  // The pictures come out of one scene, so nothing about their light has to be evened out, and no other camera is laid over it.
  project.options = sanitizeOptions({ ...options, voice, captions, pitch, even: false, sway: 'none', finish: false });
  if (project.direction) project.direction = takenOver(project) ?? project.direction; // the rules that somebody has set for this film still count
  Object.assign(project, { mode: 'scenes', setup, media: {}, uses, animated: way });
  project.scenes = sanitizeScenes(parts.map((p) => {
    const s = old.get(p.scene);
    const says = s.sayAt ?? 0.5;
    const speaks = s.narration?.trim() && says >= p.from && (says < p.to || p.n === p.of - 1);
    return {
      id: p.n ? undefined : s.id, title: p.n ? `${s.title}, part ${p.n + 1}` : s.title, narration: speaks ? s.narration : '', ...(speaks && { sayAt: round(says - p.from) }), say: s.say,
      visual: p.words.visual, motion: p.words.motion, direct: p.words.direct, durationSec: round(p.to - p.from), start: p.n ? 'follow' : 'mine', ...(way === 'hybrid' && { end: 'mine' }),
    };
  }));
  if (sound !== undefined) project.heard = { file: sound, under: lengths(project) };
  delete project.animate;
  delete project.kit;
  if (dry) return project;
  const dir = mediaDir(project.id);
  project.scenes.forEach((scene, i) => {
    const p = parts[i];
    const m = mediaOf(project, scene.id);
    if (!p.n) {
      const crop = p.first.replace('whole-', 'base-');
      fs.copyFileSync(path.join(dir, p.first), path.join(dir, crop));
      setBase(project, scene, { whole: p.first, crop, frame: cleanFrame(), face: faces[p.first] !== false, ...(made && { made: true }) });
    }
    if (p.twin) m.twin = { file: p.twin, seconds: scene.durationSec, begins: m.base.crop };
    if (way === 'hybrid') {
      const file = p.last.replace('whole-', 'goal-');
      fs.copyFileSync(path.join(dir, p.last), path.join(dir, file));
      m.goal = { file, face: faces[p.last] !== false, ...(made && { made: true }) };
    }
    if (p.knows) m.knows = { ...p.knows, first: p.first, motion: scene.motion, ...(p.n && { after: project.scenes[i - 1].id }), key: knownKey(project, scene) };
    // What was said for the scene is said by the same recording here.
    const { speech, recording } = spoke[p.scene] ?? {};
    if (scene.narration && recording) m.recording = recording;
    if (scene.narration && speech) m.speech = { ...speech, key: speechKey(project, scene) };
  });
  return project;
}
