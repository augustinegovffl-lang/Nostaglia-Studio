// What the app is about to send to the picture model, before it sends it: which pictures, the exact words, and what was changed on the
// way. It comes from the same functions that make the pictures, so it can't say anything else than what happens.
import { lookAtTheirs } from './approval/profile.js';
import { canCopyFour, REFERENCES } from './comfy.js';
import { comfyRunning } from './local.js';
import { currentPart, inTake, missingFor, neededParts, planScene, setPart, toApprove, tooLong } from './parts.js';
import { planAlone } from './runs.js';
import { planPart } from './take.js';
import { withoutCan, carriesCan } from './nostalgia.js';
import { mediaDir } from './shot-files.js';
import { WAYS } from './ways.js';

const fail = (status, message) => Object.assign(new Error(message), { status });

// How many pictures the engine takes at once. One that isn't open yet starts with the newest version of the app's part.
export const picturesAtOnce = async () => (!(await comfyRunning()) || await canCopyFour() ? REFERENCES : 2);
export async function describePlan(project) {
  if (project.options.kind !== 'nostalgia') throw fail(400, 'Only Cinematic Gaming Nostalgia has a plan like this.');
  await lookAtTheirs(project, mediaDir(project.id));
  const limit = await picturesAtOnce();
  const url = (file) => (file ? `/files/${project.id}/media/${file}` : null);
  const show = (r) => ({ role: r.role, name: r.name, by: r.by, file: r.file ?? null, where: r.where, url: r.file && r.file !== 'later' ? url(r.file) : null });
  const asks = new Set(toApprove(project).map((p) => p.name));
  const parts = [];
  for (const part of neededParts(project)) {
    const now = currentPart(project, part);
    const steps = now?.own ? [] : await planPart(project, part, limit);
    parts.push({
      name: part.name, kind: part.kind, title: part.title, asks: asks.has(part.name), changed: !!project.prompts?.[part.kind],
      now: now && { file: now.file, url: url(now.shown ?? now.file), approved: now.approved === true, own: now.own === true, checks: now.checks, seed: now.made?.seed },
      versions: (project.partVersions?.[part.name] ?? []).map((v) => ({ file: v.file, url: url(v.shown ?? v.file) })),
      steps: steps.map(({ says, prompt, refs, yours }) => ({ says, prompt, refs: refs.map(show), ...(yours && { yours }) })),
    });
  }
  const scenes = [];
  for (const scene of project.scenes) {
    if (inTake(project, scene)) {
      const plan = await planScene(project, scene, { limit });
      scenes.push({
        id: scene.id, prompt: plan.prompt, written: plan.written, changed: !!scene.prompt, chosen: !!scene.refs, long: tooLong(plan.prompt), pieces: plan.pieces, dropped: plan.dropped,
        refs: [{ role: 'place', name: 'Place and light', by: plan.place?.own ? 'you' : 'app', file: plan.place?.file ?? null, url: url(plan.place?.file), where: 'image 1' }, ...plan.refs.map(show)],
        left: plan.left.map((l) => ({ ...l, url: url(l.file) })),
      });
    } else {
      const { files, prompt, written } = await planAlone(project, scene, limit);
      const owner = (f) => (project.uses ?? []).find((u) => u.pictures.includes(f));
      scenes.push({
        id: scene.id, prompt, written, changed: !!scene.prompt, chosen: !!scene.refs, long: tooLong(prompt), pieces: [{ text: written, by: 'app', why: 'Your description, with the light and what your pictures show.' }],
        dropped: carriesCan(scene.visual) ? [{ text: scene.visual.replace(withoutCan(scene.visual), '').trim(), why: 'The can in your hand is laid into the finished picture, so that it is always full size and only there once.' }].filter((d) => d.text) : [],
        refs: files.map((f, i) => ({ role: 'thing', name: owner(f)?.name ?? (/^sheet-/.test(f) ? 'Several of your pictures side by side' : 'An earlier scene, for the same place'), by: owner(f) || /^sheet-/.test(f) ? 'you' : 'app', file: f, url: url(f), where: `image ${i + 1}` })), left: [],
      });
    }
  }
  return { limit, parts, scenes, missing: await missingFor(project), waiting: project.waiting ?? null, asks: [...asks], ways: Object.entries(WAYS).map(([id, { title, about }]) => ({ id, title, about })) };
}

// ---------- Approving, choosing and replacing the shared parts ----------
const need = (project, name) => neededParts(project).find((p) => p.name === name) ?? (() => { throw fail(404, 'That is not needed for this video any more.'); })();

// Returns what the person was waiting for, when nothing is left to look at.
export function approveParts(project, names) {
  for (const part of toApprove(project)) if (!names || names.includes(part.name)) project.parts[part.name].approved = true;
  if (toApprove(project).length) return null;
  const { waiting } = project;
  delete project.waiting;
  return waiting ?? null;
}
export function chooseVersion(project, name, file) {
  const part = need(project, name);
  const version = project.partVersions?.[name]?.find((v) => v.file === file);
  if (!version) throw fail(404, 'That version no longer exists.');
  setPart(project, name, { ...version, key: part.key, approved: true });
}
export function forgetPart(project, name) {
  need(project, name);
  delete project.parts?.[name];
}
export function bringPlace(project, name, file) {
  const part = need(project, name);
  if (part.kind !== 'place') throw fail(400, 'Only the place can be your own picture here. Add pictures of characters and objects under References.');
  setPart(project, name, { file, key: part.key, kind: 'place', title: part.title, own: true, approved: true, checks: [] });
}
export function setPartPrompt(project, kind, prompt) {
  if (!['place', 'hero', 'hand'].includes(kind)) throw fail(404, 'That is not something with a text of its own.');
  const { [kind]: _, ...rest } = project.prompts ?? {};
  const text = String(prompt ?? '').trim().slice(0, 4000);
  project.prompts = text ? { ...rest, [kind]: text } : rest;
}
