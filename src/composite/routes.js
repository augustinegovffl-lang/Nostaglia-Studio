// What the page asks for when somebody puts scenes together from their own files, see src/composite/film.js.
//   POST /api/composites                       a new video: { title, uses: [{ profile, asset }], background: { profile, asset } or { colour }, seconds }
//   POST /api/projects/<id>/composite/<what>   a change in one, what is below
//   GET  /api/projects/<id>/composite/sound?scene=<id>   what is heard in a scene as it is now: { url, place, seconds }
import * as store from '../storage.js';
import { needProfile } from '../library.js';
import { bringAsset, bringVersionBack, createComposite, isComposite, paintFront, usualAsset } from './film.js';
import { listenTo } from './sound.js';
import { currentSpeech } from '../media.js';
import { facingAt } from '../../public/composite/moves.js';
import { cleanScene, placeNew, planOf, usualActs } from '../../public/composite/plan.js';
import { endsOf, isYou } from '../../public/composite/you.js';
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
    const thing = placeNew(scene.composite, { ...kit, ...(last && { tall: last.tall, last: { ...(last.look && { look: last.look }), ...(last.play && { play: last.play }), ...(last.turn && { turn: true }), ...(kit.eyes && last.eyes?.blinks && { eyes: { blinks: true } }) } }) }, { name: who.name });
    scene.composite = cleanScene({ ...scene.composite, things: [...scene.composite.things, thing] });
    return { added: thing.id };
  },
  background(project, body) {
    const scene = sceneIn(project, body.scene);
    if (body.colour) scene.composite = cleanScene({ ...scene.composite, background: { colour: body.colour } });
    else {
      const { who, asset } = picked(body);
      const kit = bringAsset(project, who.id, asset);
      // A place that was used in this video before keeps its light, its horizon, its sound and what stands in front.
      const same = project.scenes.find((s) => s !== scene && s.composite.background.asset === asset)?.composite;
      scene.composite = cleanScene({ ...scene.composite, background: { ...(same?.background ?? {}), asset }, front: same?.front ?? [], ...(same && { view: same.view, light: same.light }), sound: { ...scene.composite.sound, place: same?.sound?.place }, ...(kit.seconds && !scene.composite.things.length && { seconds: kit.seconds }) });
    }
    return {};
  },
  // Changed in the library since then: the copy in this video is brought up to date.
  fresh(project, body) {
    const kit = project.kit?.[body.asset];
    if (!kit?.from) throw fail('That file is not from your library.', 404);
    bringAsset(project, kit.from.id, body.asset, { again: true });
    return {};
  },
  // Another file of the same character at the same place, for example another movement.
  swap(project, body) {
    const scene = sceneIn(project, body.scene);
    const { who, asset } = picked(body);
    const { figure, wheels } = bringAsset(project, who.id, asset);
    // Its movements are other ones now. What it looks at and what its face does stays.
    const acts = (t) => (figure ? { ...(t.acts ?? {}), ...usualActs(figure), then: undefined } : undefined);
    scene.composite = cleanScene({ ...scene.composite, things: scene.composite.things.map((t) => (t.id === body.thing ? { ...t, asset, play: undefined, acts: acts(t), rolls: wheels?.length || figure?.can.roll ? 1 : undefined } : t)) });
    return {};
  },
  scene(project, body) {
    const from = project.scenes.find((s) => s.id === body.after) ?? project.scenes.at(-1);
    // It goes on where the last one ended: the same place with the same sound, the same light, and everybody where they stood at the end.
    const c = structuredClone(from.composite);
    // What the viewer has done there stays done: they stand where they ended, and everything is where they left it.
    const plan = planOf(project, cleanScene(c));
    const ends = isYou(plan) ? endsOf(plan) : null;
    if (ends) c.things = c.things.map((t) => {
      const { keys, to, from: begins, eyes, acts, engine } = plan.things.find((x) => x.id === t.id) ?? t;
      const { facing, ...moved } = ends.moved[t.id] ?? {};
      return { ...t, keys: ends.moved[t.id] ? [moved] : keys, to, from: begins, eyes, acts, ...(engine !== undefined && { sound: t.sound ?? true }), ...(facing !== undefined && { look: { ...t.look, facing } }) };
    });
    const onward = ({ from: _, to: __, ...t }) => {
      const { then, ...acts } = t.acts ?? {};
      const looks = t.eyes?.keys?.filter((k) => k.t < c.seconds).at(-1); // where the eyes looked at the end
      return { ...t, ...(t.eyes && { eyes: { ...t.eyes, keys: looks && [{ ...looks, t: 0 }] } }), keys: [{ ...t.keys.at(-1), t: 0 }], ...(t.rolls && acts.turns && { look: { ...t.look, facing: facingAt(t, c.seconds) } }), ...(t.acts && { acts: then ? { walk: acts.walk, turns: acts.turns, alive: acts.alive, ...then.at(-1) } : acts }) };
    };
    const next = cleanScene({ ...c, things: c.things.filter((t) => t.to === undefined || t.to >= c.seconds).map(onward), background: { ...c.background, from: undefined }, camera: { kind: c.camera.kind, much: c.camera.much }, sound: { ...c.sound, hits: [] }, you: ends ? { does: [], start: ends.start, has: ends.has } : undefined });
    const at = project.scenes.indexOf(from) + 1;
    const added = sanitizeScenes([{ title: `Scene ${project.scenes.length + 1}`, composite: next }])[0];
    project.scenes = [...project.scenes.slice(0, at), added, ...project.scenes.slice(at)];
    return { added: added.id };
  },
  back(project, body) {
    bringVersionBack(project, sceneIn(project, body.scene), String(body.file));
    return {};
  },
};

export async function newComposite(body) {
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
// What is heard in a scene as it is saved now, for the preview.
export async function soundNow(id, sceneId) {
  const project = store.getProject(id);
  if (!isComposite(project.options)) throw fail('Only scenes of your own files can be heard like this.');
  const scene = sceneIn(project, sceneId);
  return listenTo(project, scene, currentSpeech(project, scene)?.file);
}
