// When somebody has a line of their film said once more, the one from before stays. They can hear both and take either with one press. That takes no credits, because a voice has said
// them already. Only in a film with a direction, where every line is listened to before it goes into the film, see src/autopilot/lines.js.
import fs from 'node:fs';
import path from 'node:path';
import { currentClip, currentSpeech, spokenLine } from '../media.js';
import { mediaDir, mediaOf } from '../shot-files.js';
import { isEleven } from '../voices.js';
import { asBefore } from './before.js';
import { giveTime, onlyForWords } from './words.js';

// The voice has just said the line of a scene, and that is noted as one more take of it. asked: { voice, text, say, take }, what the voice was asked for. Takes of other words, or of
// another voice, are no choice any more. What a voice has said stays in its own folder anyway, see src/takes.js. needed: files that somebody still plays.
export function noteTake(project, id, asked, needed = new Set()) {
  const m = mediaOf(project, id);
  if (!project.direction || !m.speech) return;
  Object.assign(m.speech, { asked });
  const same = (t) => t.asked.voice === asked.voice && t.asked.text === asked.text;
  for (const { file } of (m.takes ?? []).filter((t) => !same(t) && !needed.has(t.file))) fs.rmSync(path.join(mediaDir(project.id), file), { force: true });
  m.takes = [...(m.takes ?? []).filter((t) => same(t) && t.file !== m.speech.file && isThere(project, t)), m.speech];
}
const isThere = (project, { file }) => fs.existsSync(path.join(mediaDir(project.id), file));
// The same for a line that was said before the app kept its takes, right before it is said once more: that one is the first of them.
export function noteFirst(project, scene) {
  const [{ voice }, now, { speech }] = [project.options, currentSpeech(project, scene), mediaOf(project, scene.id)];
  if (!now || now !== speech || now.asked || !isEleven(voice)) return;
  const { text, say, take } = spokenLine(project, scene);
  noteTake(project, scene.id, { voice, text, say, take });
}
// All takes of the line of a scene in the order in which they were said, [{ file, how, now }], or none as long as there is nothing to choose. how: how it should sound.
export function takesOf(project, scene) {
  const { speech, takes = [] } = mediaOf(project, scene.id);
  const now = currentSpeech(project, scene);
  if (!now?.asked || now !== speech) return []; // nobody has said these words yet, or it is a recording of their own
  const all = takes.filter((t) => t.file === now.file || isThere(project, t));
  return all.length > 1 ? all.map((t) => ({ file: t.file, how: t.asked.say ?? '', now: t.file === now.file })) : [];
}
// The number for the next one, so that it is never one that was said already.
export const nextTake = (project, scene) => 1 + Math.max(scene.edit?.take ?? 0, ...(mediaOf(project, scene.id).takes ?? []).map((t) => t.asked.take ?? 0));

// A longer line may need more time than its scene has. Then the scene is another one, and the yes to it is over, see giveTime(). was: the clip and the yes that it had until then. They come
// back when somebody takes a shorter one after all, so that no yes is lost by listening.
export function givesTime(project, scene) {
  const [clip, yes] = [currentClip(project, scene), project.review?.[scene.id]];
  if (!giveTime(project, scene) || !project.direction || yes?.state !== 'kept' || !clip) return;
  mediaOf(project, scene.id).fitted = { about: clip.file, was: structuredClone(yes) };
}
// This take is the one in the film from now on. Gives whether it could be done.
export function useTake(project, id, file) {
  const scene = project.scenes.find((s) => s.id === id);
  if (!scene || !takesOf(project, scene).some((t) => t.file === file)) return false;
  const m = mediaOf(project, id);
  m.speech = m.takes.find((t) => t.file === file);
  // It is the line as it was asked for back then. So the app knows it as this one, and nobody has to say it again.
  const { say, take } = m.speech.asked;
  if (say) scene.say = say; else delete scene.say;
  const { take: _, ...edit } = scene.edit ?? {};
  if (take || Object.keys(edit).length) scene.edit = { ...edit, ...(take && { take }) }; else delete scene.edit;
  const before = m.fitted && onlyForWords(project, scene) ? asBefore(project, id, m.fitted) : null;
  if (before) { Object.assign(project, before); delete m.fitted; } else givesTime(project, scene);
  return true;
}
