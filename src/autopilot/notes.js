// What somebody writes down about a moment of their finished film, because the app can't change that by itself. Nothing in the film is changed by it, and it stays finished. A note
// is over as soon as its scene is another one, or its line was said once more. All of them can be copied for Claude, see filmLetter() in letter.js.
import { filesIn } from '../composite/made.js';
import { modeIn } from '../record.js';
import { add, all, change, isThere, now } from './db.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const MOST = 300; // letters
const filmIn = (project) => (project.exports ?? []).find((x) => x.film && !x.preview);
const madeOf = (project, scene) => filesIn({ ...project, scenes: [scene] });

// at: how many seconds into the scene it is, or null when they mean all of it.
export function noteDown(project, scene, { at, note }) {
  const [film, words] = [filmIn(project), String(note ?? '').replace(/\s+/g, ' ').trim().slice(0, MOST)];
  if (!film) throw fail('There is no finished film yet.', 409);
  if (!words) throw fail('Write down first what is wrong.');
  add('feedback', { at: now(), project: project.id, file: film.file, scene: scene.id, mode: modeIn(project), kind: 'note', value: Number.isFinite(at) ? Math.round(Math.min(scene.durationSec, Math.max(0, at)) * 10) / 10 : null, words, about: madeOf(project, scene) });
}
// [{ id, scene, at, words }], in the order of the film.
export function notesOn(project) {
  if (!isThere()) return [];
  const place = new Map(project.scenes.map((s, i) => [s.id, i]));
  return all("SELECT id, scene, value, words, about FROM feedback WHERE project = ? AND kind = 'note' ORDER BY value, id", project.id)
    .filter((n) => place.has(n.scene) && n.about === madeOf(project, project.scenes[place.get(n.scene)]))
    .sort((a, b) => place.get(a.scene) - place.get(b.scene)).map(({ id, scene, value, words }) => ({ id, scene, at: value, words }));
}
export const forget = (project, id) => { change("DELETE FROM feedback WHERE project = ? AND kind = 'note' AND id = ?", project.id, Number(id)); };
