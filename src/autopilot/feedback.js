// What a person says about finished videos: thumbs up or down, a number from 1 to 10, a few words, and one press for what was good or bad
// in it. It counts more than anything that the app works out itself. It goes into the 100 points of that video, it shows how far the app
// is usually off, and the next stories and settings are chosen with it.
//
// Nothing here trains an AI model. The app keeps what was said and counts it.
import { judge } from '../learn.js';
import { judged, modeIn } from '../record.js';
import { howFarOff } from '../inspect/score.js';
import * as store from '../storage.js';
import { add, all, canRemember, change, isThere, now, one, together } from './db.js';
import { ASPECTS, heardIn, writeLikeness } from './taste.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
// What somebody can say about a part of a video with one press: the ten things of their taste, see taste.js, and the beginning and the sound. The
// first ones are what people talk about most, and the page shows the others when somebody asks for them.
const FIRST = ['hook', 'story', 'feeling', 'voice', 'look', 'movement'];
export const partsAsked = () => {
  const names = { hook: 'The beginning', sound: 'The sound', ...Object.fromEntries(Object.entries(ASPECTS).map(([id, { part }]) => [id, part])) };
  return [...FIRST, ...Object.keys(names).filter((id) => !FIRST.includes(id))].map((id) => ({ id, name: names[id], ...(!FIRST.includes(id) && { more: true }) }));
};
const tidy = (text, most = 600) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, most);

// body: { file, liked, rating, words, parts }. Whatever is left out stays as it was, and null takes it back.
//   liked   true or false      rating   1 to 10      words   somebody's own words      parts   { hook: true, voice: false, sound: null }
export function tell(project, { file, liked, rating, words, parts }) {
  const film = (project.exports ?? []).find((x) => x.film && x.file === file);
  if (!film) throw fail('That video is not there any more.', 404);
  if (rating !== undefined && rating !== null && !(Number.isFinite(rating) && rating >= 1 && rating <= 10)) throw fail('Choose a number from 1 to 10.');
  if (parts !== undefined && Object.entries(parts ?? {}).some(([id, v]) => !partsAsked().some((p) => p.id === id) || ![true, false, null].includes(v))) throw fail('That can\'t be judged.');
  const mode = modeIn(project);
  const score = one('SELECT percent FROM inspections WHERE project = ? AND file = ? ORDER BY at DESC', project.id, file)?.percent ?? null;
  const put = (kind, value, more = {}) => {
    change('DELETE FROM feedback WHERE project = ? AND file = ? AND kind = ? AND about IS ?', project.id, file, kind, more.about ?? null);
    if (value !== null) add('feedback', { at: now(), project: project.id, file, mode, kind, value: typeof value === 'boolean' ? Number(value) : value, score, ...more });
  };
  together(() => {
    if (liked !== undefined) put('thumb', liked === null ? null : liked === true);
    if (rating !== undefined) put('rating', rating);
    if (words !== undefined) { put('words', tidy(words) ? 1 : null, { words: tidy(words) }); listen(project.id, film.file, mode, tidy(words)); }
    for (const [part, good] of Object.entries(parts ?? {})) put('part', good, { about: part });
    writeLikeness(project, film);
  });
  // The writer of the next story learns from the same verdict that the page of the video shows, see learn.js.
  if ((liked !== undefined || words !== undefined) && film === (project.exports ?? []).find((x) => x.film)) {
    const said = saidAbout(project.id, file);
    judge(project, { liked: said.liked, why: said.words });
    if (typeof liked === 'boolean') judged(project, { liked, why: said.words });
    store.saveProject(project);
  }
  return saidAbout(project.id, file);
}
// What is clear in somebody's own words counts like a press for that part, until they press something else for it.
function listen(project, file, mode, words) {
  change("DELETE FROM feedback WHERE project = ? AND file = ? AND kind = 'heard'", project, file);
  for (const [part, good] of Object.entries(heardIn(words))) add('feedback', { at: now(), project, file, mode, kind: 'heard', value: Number(good), about: part });
}
// Somebody pressed "like" on the page of a video, which is the same thing.
export function heardVerdict(project, { liked, why = '' }) {
  if (!canRemember() || !isThere()) return;
  const film = (project.exports ?? []).find((x) => x.film);
  if (!film) return;
  const score = one('SELECT percent FROM inspections WHERE project = ? AND file = ? ORDER BY at DESC', project.id, film.file)?.percent ?? null;
  change("DELETE FROM feedback WHERE project = ? AND file = ? AND kind IN ('thumb', 'words')", project.id, film.file);
  if (typeof liked !== 'boolean') return;
  add('feedback', { at: now(), project: project.id, file: film.file, mode: modeIn(project), kind: 'thumb', value: Number(liked), score });
  if (tidy(why)) add('feedback', { at: now(), project: project.id, file: film.file, mode: modeIn(project), kind: 'words', value: 1, words: tidy(why), score });
  listen(project.id, film.file, modeIn(project), tidy(why));
  writeLikeness(project, film);
}

// What somebody said about one finished video: { liked, rating, words, parts, heard }. heard: which of the parts come from their own words only.
export function saidAbout(project, file) {
  const rows = isThere() ? all('SELECT * FROM feedback WHERE project = ? AND file = ?', project, file) : [];
  const last = (kind) => rows.filter((r) => r.kind === kind).at(-1);
  const [pressed, heard] = ['part', 'heard'].map((kind) => Object.fromEntries(rows.filter((r) => r.kind === kind).map((r) => [r.about, r.value === 1])));
  return { liked: last('thumb') ? last('thumb').value === 1 : null, rating: last('rating')?.value ?? null, words: last('words')?.words ?? '', parts: { ...heard, ...pressed }, heard: Object.keys(heard).filter((id) => !(id in pressed)) };
}
// The same for the 100 points, from 0 to 1 for each part. Somebody who only gave a number for the whole video says nothing about its parts.
export const opinionOf = (project, file) => Object.fromEntries(Object.entries(saidAbout(project, file).parts).map(([part, good]) => [part, good ? 1 : 0]));

// ---------- How far the app is off ----------
// The points of the app next to somebody's own numbers, for one kind of video. As long as there are fewer than three of a kind, all kinds
// count together, and the page says so.
const LEAST = 3;
export function howFar(mode = null) {
  const rows = isThere() ? all("SELECT mode, value, score FROM feedback WHERE kind = 'rating' AND score IS NOT NULL ORDER BY at") : [];
  const pairs = (list) => list.map((r) => ({ app: r.score, you: r.value * 10 }));
  const own = rows.filter((r) => r.mode === mode);
  const [from, of] = mode && own.length >= LEAST ? [own, mode] : [rows, null];
  return { ...howFarOff(pairs(from)), of, enough: from.length >= LEAST };
}
// How often the thumb of a person and the points of the app went the same way. A video passes for the app from "good" points on.
export function agreement(good = 80) {
  const rows = isThere() ? all("SELECT value, score FROM feedback WHERE kind = 'thumb' AND score IS NOT NULL") : [];
  return { of: rows.length, same: rows.filter((r) => (r.score >= good) === (r.value === 1)).length };
}
