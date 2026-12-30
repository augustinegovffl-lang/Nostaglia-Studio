// Nothing that somebody brought is drawn again, changed in its style or put into a film before they have seen it beside their originals and said yes.
// This is the one place that knows what waits for such a yes, in every kind of video, and what goes into a scene.
//
// A question: { id, about, sort, name, scene, says, made, originals, result, pieces, checks, before, choices }.
//   about: 'look' the first picture of a scene of somebody's own files, see look.js.
//   made: 'imported' the file as it is, 'composited' put into a scene, with light and shadow, or 'generated' newly painted.
//   originals: [{ name, url, file }], the pictures as they came.   result: { url, file, kind, at, more }.   before: { url, said, note }, one they didn't like.
//
// What goes into a scene, whatGoesIn(): { pieces, left, words, result, asks }.
//   pieces: [{ sort, name, way, made, says, originals, sent }].   sent: what the app really works with or sends, [{ name, url, file, says }].
//   left: [{ sort, name, url, why }], what stays out of it.   words: the instructions for the picture model, or null where no AI paints.
import path from 'node:path';
import { currentClip } from '../media.js';
import { mediaDir } from '../shot-files.js';
import { isComposite } from '../storyboard.js';
import { answerLook, currentLook, oddIn, openLooks } from './look.js';
import { leftOfFiles, piecesOfFiles } from './pieces.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const ANSWERS = ['yes', 'no', 'change'];
const inMedia = (project, file) => ({ file: path.join(mediaDir(project.id), file), url: `/files/${project.id}/media/${file}` });

// ---------- What waits for a yes ----------
function askAboutLook(project, scene) {
  const look = currentLook(project, scene);
  const pieces = piecesOfFiles(project, scene);
  const [first, ...more] = look.pictures;
  return {
    id: `look-${scene.id}`, about: 'look', sort: 'scene', scene: scene.id, name: scene.title, made: 'composited',
    says: pieces.some((p) => p.made === 'generated' && p.by !== 'app') ? 'Your files stand in it as they are. What was newly made is marked.' : 'It is put together from your own files. No AI has painted anything in it.',
    originals: pieces.flatMap((p) => p.originals.map(({ name, url, file }) => ({ name, url, file, made: p.made }))),
    result: { ...inMedia(project, first.file), kind: 'still', at: first.at, more: more.map((p) => ({ ...inMedia(project, p.file), at: p.at, shows: p.shows })) },
    pieces, checks: oddIn(project, scene),
    ...((look.last || look.before) && { before: { ...(look.before && { url: inMedia(project, look.before.file).url }), ...(look.last ?? { said: look.before.said, note: look.before.note }) } }),
    choices: ANSWERS,
  };
}
// Everything that somebody has to look at before it goes on. An empty list means that nothing waits for them.
export function asksOf(project) {
  if (isComposite(project.options)) return openLooks(project).map((s) => askAboutLook(project, s));
  return [];
}

// answer: yes, no, or change with a note that says what should be different. Changes the project, which the caller saves. Gives { start }: the work that
// waited for this answer and may go on now, or null.
export function answerAsk(project, id, { answer, note = '' }) {
  if (!ANSWERS.includes(answer)) throw fail('Say yes, no, or what should be different.');
  const ask = asksOf(project).find((a) => a.id === id);
  if (!ask) throw fail('That question is not open any more.', 409);
  const said = text(note, 500);
  if (answer === 'change' && !said) throw fail('Write what should be different.');
  answerLook(project, ask.scene, { answer, note: said });
  const { waiting } = project;
  if (answer !== 'yes') { delete project.waiting; return { start: null }; }
  if (asksOf(project).length || waiting?.for !== 'yes') return { start: null };
  delete project.waiting;
  const { for: _, ...start } = waiting;
  return { start };
}

// ---------- What goes into a scene ----------
export async function whatGoesIn(project, sceneId) {
  const scene = project.scenes.find((s) => s.id === sceneId);
  if (!scene) throw fail('That scene no longer exists.', 404);
  const asks = asksOf(project).filter((a) => a.scene === scene.id).map((a) => a.id);
  if (isComposite(project.options)) {
    const [clip, look] = [currentClip(project, scene), currentLook(project, scene)];
    return { pieces: piecesOfFiles(project, scene), left: leftOfFiles(project, scene), words: null, result: clip ? { ...inMedia(project, clip.file), kind: 'clip' } : look ? { ...inMedia(project, look.pictures[0].file), kind: 'still' } : null, asks };
  }
  return { pieces: [], left: [], words: null, result: null, asks };
}
