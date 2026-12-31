// What the page asks for when somebody puts scenes together from their own files, see src/composite/film.js.
//   POST /api/composites                       a new video: { title, uses: [{ profile, asset }], background: { profile, asset } or { colour }, seconds },
//                                              or a meeting at the roadside: { title, meeting: { vehicle, fuel } }, see meeting.js
//   GET  /api/composites                       who was together the last time, for the window where somebody chooses them
//   POST /api/projects/<id>/composite/<what>   a change in one, what is below
//   POST /api/projects/<id>/composite/follow   { asset, horizon }: how the camera of a film moves, asked again until it is known, see follow.js
//   GET  /api/projects/<id>/composite/sound?scene=<id>   what is heard in a scene as it is now: { url, place, seconds }
import * as store from '../storage.js';
import { needProfile } from '../library.js';
import { bringAsset, bringVersionBack, createComposite, isComposite, needPlace, paintFront, usualAsset } from './film.js';
import { cameraFor, followFilm } from './follow.js';
import { createMeeting, someoneIn } from './meeting.js';
import { putNext } from './next.js';
import { listenTo } from './sound.js';
import { currentSpeech } from '../media.js';
import { capAgain } from '../../public/composite/cap.js';
import { onwardFrom } from '../../public/composite/onward.js';
import { cleanScene, placeNew, usualActs } from '../../public/composite/plan.js';
import { goOnAgain } from '../../public/composite/stories.js';
import { sanitizeScenes } from '../storyboard.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const sceneIn = (project, id) => { const s = project.scenes.find((x) => x.id === id); if (!s) throw fail('That scene no longer exists.', 404); return s; };
const picked = (body) => { const who = needProfile(body.profile); const asset = body.asset ?? usualAsset(who)?.id; if (!asset) throw fail(`${who.name} has no file for scenes yet. Add one in the library first.`); return { who, asset }; };

const CHANGES = {
  // Somebody or something new in a scene. Gives it back under its own id, so the page can mark it.
  things(project, body) {
    const scene = sceneIn(project, body.scene);
    const { who, asset } = picked(body);
    const kit = bringAsset(project, who.id, asset);
    // Whoever stood in an earlier scene of this video looks the same again: as tall, and with the same settings of its look.
    const last = project.scenes.flatMap((s) => s.composite.things).findLast((t) => t.asset === asset);
    const thing = placeNew(scene.composite, { ...kit, ...(last && { tall: last.tall, last: { ...(last.look && { look: last.look }), ...(last.play && { play: last.play }), ...(last.turn && { turn: true }), ...(last.cap && { cap: last.cap }), ...(kit.eyes && last.eyes?.blinks && { eyes: { blinks: true } }) } }) }, { name: who.name, film: project.kit[scene.composite.background.asset] });
    scene.composite = cleanScene({ ...scene.composite, things: [...scene.composite.things, thing] });
    return { added: thing.id };
  },
  background(project, body) {
    const scene = sceneIn(project, body.scene);
    if (body.colour) scene.composite = cleanScene({ ...scene.composite, background: { colour: body.colour } });
    else {
      const { who, asset } = picked(body);
      needPlace(who, asset);
      const kit = bringAsset(project, who.id, asset);
      // A place that was used in this video before keeps its light, its horizon, its sound and what stands in front.
      const same = project.scenes.find((s) => s !== scene && s.composite.background.asset === asset)?.composite;
      scene.composite = cleanScene({ ...scene.composite, background: { ...(same?.background ?? {}), asset }, front: same?.front ?? [], camera: cameraFor(kit, scene.composite.camera, { same: same?.camera, empty: !scene.composite.things.length }), ...(same ? { view: same.view, light: same.light } : { light: { ...scene.composite.light, car: undefined } }), sound: { ...scene.composite.sound, place: same?.sound?.place }, ...(kit.seconds && !scene.composite.things.length && { seconds: kit.seconds }) });
    }
    return {};
  },
  // Changed in the library since then: the copy in this video is brought up to date.
  fresh(project, body) {
    const before = { ...project.kit?.[body.asset] };
    if (!before.from) throw fail('That file is not from your library.', 404);
    const now = bringAsset(project, before.from.id, body.asset, { again: true });
    // When more or less of it is seen now, its cap stays at the same spot of it.
    for (const { composite } of project.scenes) for (const t of composite.things) if (t.asset === body.asset && t.cap) t.cap = capAgain(t.cap, before, now);
    // Somebody is drawn in the vehicle already, and now the app knows where their eyes are.
    if (project.direction && !project.direction.driver && project.direction.vehicle === body.asset && someoneIn(now)) project.direction.driver = body.asset;
    return {};
  },
  // Another file of the same character at the same place, for example another movement.
  swap(project, body) {
    const scene = sceneIn(project, body.scene);
    const { who, asset } = picked(body);
    const now = bringAsset(project, who.id, asset);
    const { figure, wheels } = now;
    // Its movements are other ones now. What it looks at and what its face does stays.
    const acts = (t) => (figure ? { ...(t.acts ?? {}), ...usualActs(figure), then: undefined } : undefined);
    scene.composite = cleanScene({ ...scene.composite, things: scene.composite.things.map((t) => (t.id === body.thing ? { ...t, asset, cap: capAgain(t.cap, project.kit[t.asset], now), play: undefined, acts: acts(t), rolls: wheels?.length || figure?.can.roll ? 1 : undefined } : t)) });
    return {};
  },
  // Somebody was put into the seat of a vehicle in another way. It is another picture of the same vehicle, so that stays as large as it was, in all scenes.
  seat(project, body) {
    const before = project.kit?.[body.from];
    if (!before) throw fail('That picture is not in this video any more.', 404);
    const { who, asset } = picked(body);
    const now = bringAsset(project, who.id, asset);
    // How many metres the whole picture of the vehicle alone is tall.
    const unit = ({ box, joined }) => (box?.[3] ?? 1) * (joined?.high ?? 1);
    const f = unit(now) / unit(before);
    const called = now.joined ? now.name : who.name;
    for (const s of project.scenes) s.composite = cleanScene({ ...s.composite, things: s.composite.things.map((t) => (t.asset === before.id ? { ...t, asset, name: t.name === before.name ? called : t.name, cap: capAgain(t.cap, before, now), tall: t.tall * f, keys: t.keys.map((k) => ({ ...k, ...(k.tall && { tall: k.tall * f }) })) } : t)) });
    if (project.direction) for (const k of ['driver', 'vehicle']) if (project.direction[k] === before.id) project.direction[k] = asset;
    // They were taken out of it again. Whoever is drawn in the picture of the vehicle itself is only known when their eyes are.
    if (project.direction?.driver === asset && !someoneIn(now)) project.direction.driver = null;
    return {};
  },
  scene(project, body) {
    // The next one of a film that somebody has a direction for, with everything that happens in it.
    if (body.story === true) {
      const next = putNext(project);
      if (!next) throw fail('All scenes of this film are there already.', 409);
      return { added: next.id };
    }
    const from = project.scenes.find((s) => s.id === body.after) ?? project.scenes.at(-1);
    const at = project.scenes.indexOf(from) + 1;
    const added = sanitizeScenes([{ title: `Scene ${project.scenes.length + 1}`, composite: onwardFrom(project, from.composite) }])[0];
    project.scenes = [...project.scenes.slice(0, at), added, ...project.scenes.slice(at)];
    return { added: added.id };
  },
  // The scene before it was changed, so it doesn't begin any more where that one ends. Everything in it stays, only from there.
  again(project, body) {
    const i = project.scenes.indexOf(sceneIn(project, body.scene));
    if (!i || !project.scenes[i].composite.you) throw fail('This scene doesn\'t go on from another one.');
    project.scenes[i].composite = goOnAgain(project, i);
    return {};
  },
  back(project, body) {
    bringVersionBack(project, sceneIn(project, body.scene), String(body.file));
    return {};
  },
};

export async function newComposite(body) {
  if (body.meeting) return createMeeting({ title: body.title, vehicle: body.meeting.vehicle, fuel: body.meeting.fuel });
  return createComposite({ title: body.title, uses: Array.isArray(body.uses) ? body.uses.slice(0, 12) : [], background: body.background?.profile ? { profile: body.background.profile, asset: body.background.asset } : body.background?.colour ? { colour: body.background.colour } : null, seconds: body.seconds });
}
export function changeComposite(id, what, body) {
  const project = store.getProject(id);
  if (!isComposite(project.options)) throw fail('Only scenes of your own files can be changed like this.');
  if (!Object.hasOwn(CHANGES, what)) throw fail('unknown endpoint', 404);
  const more = CHANGES[what](project, body);
  return { project: store.saveProject(project), more };
}
// What stands in front: the page sends what somebody has painted over, as a picture, and gets back what that is. Only when they are done, it puts
// it into the scene itself, together with everything else that it saves.
export async function whatStandsInFront(id, sceneId, bytes, { marks, old }) {
  const project = store.getProject(id);
  if (!isComposite(project.options)) throw fail('Only scenes of your own files can be changed like this.');
  return paintFront(project, sceneIn(project, sceneId), { old, [marks === 'away' ? 'away' : 'keep']: bytes });
}
// How the camera of the film behind a scene moves: { at } as long as the app works it out, from 0 to 1, and then { way }.
export async function followNow(id, { asset, horizon }) {
  const project = store.getProject(id);
  if (!isComposite(project.options)) throw fail('Only scenes of your own files can be changed like this.');
  return followFilm(project, String(asset), { horizon });
}
// What is heard in a scene as it is saved now, for the preview.
export async function soundNow(id, sceneId) {
  const project = store.getProject(id);
  if (!isComposite(project.options)) throw fail('Only scenes of your own files can be heard like this.');
  const scene = sceneIn(project, sceneId);
  return listenTo(project, scene, currentSpeech(project, scene)?.file);
}
