// The first eight seconds of a gaming video that is seen through the viewer's own eyes. The app draws them as a rough 3D film, and the picture AI paints five
// moments of it, see src/encounter/film.js. In four of them stand somebody's own character and vehicle, painted anew by the AI. So each of these is shown
// beside their originals first, and nothing is filmed before their yes. A yes belongs to that very painting, as in painted.js.
import fs from 'node:fs';
import path from 'node:path';
import { isOn, jobFor, picturesOf } from '../encounter/film.js';
import { KEPT } from '../encounter/layout.js';
import { meetingOf } from '../encounter/story.js';
import { wantsCar, wishFor } from '../encounter/words.js';
import { heroOf, usesOf } from '../library.js';
import { mediaDir } from '../shot-files.js';
import { inMedia, orders } from './redraw.js';
import { wayOfUse } from './ways.js';

export const isMeeting = (project) => project.options?.kind === 'nostalgia' && isOn(project);
const there = (project, file) => !!file && fs.existsSync(path.join(mediaDir(project.id), file));
const saidTo = (project, file) => project.approval?.pictures?.[file] ?? null;

// Whoever and whatever of theirs is in one of the five: [{ id, sort, name, way, pictures, made }].
function theirsIn(project, id) {
  if (!wantsCar(id)) return []; // the look at the own shoes
  const me = meetingOf(project);
  return [heroOf(project), me?.profile].filter((u) => u && u.way !== 'create' && u.pictures?.some((f) => there(project, f)))
    .map((u) => ({ id: u.id, sort: u.type, name: u.name, way: wayOfUse(u), pictures: u.pictures.filter((f) => there(project, f)) }));
}
// Filmed before there was this question, or by somebody who had said yes to it.
const wasFilmed = (project, p) => (project.meeting?.takes ?? []).some((t) => t.film && t.pictures?.[p.id] === p.version.id);
const waitsFor = (project, p) => !!p.version && theirsIn(project, p.id).length > 0 && saidTo(project, p.version.file)?.said !== 'yes' && !wasFilmed(project, p) && !orders(project).some((o) => o.moment === p.id);
export const openMoments = (project) => (isMeeting(project) ? picturesOf(project).filter((p) => waitsFor(project, p)) : []);

export function askAboutMoment(project, p) {
  const theirs = theirsIn(project, p.id);
  const last = (project.meeting?.keys?.[p.id]?.versions ?? []).findLast((v) => v.file !== p.version.file && ['change', 'again'].includes(saidTo(project, v.file)?.said));
  const car = theirs.find((t) => t.sort === 'vehicle');
  const said = last && saidTo(project, last.file);
  return {
    id: `moment-${p.id}`, about: 'look', sort: 'scene', moment: p.id, name: p.title, made: 'generated',
    says: [
      `The AI has painted this whole picture anew, with ${theirs.length > 1 ? 'your pictures' : 'your picture'} as the example. Nothing in it is your file itself, so compare the face, the shape, the clothes and the colours.`,
      ...(car ? [p.version.of?.car ? `The outline of ${car.name} is the one of the app's own 3D scene. Only its colours and parts come from your picture.` : `Your picture of ${car.name} was not used here, only the words about it. Choose "Draw it again" to use it.`] : []),
    ],
    originals: theirs.flatMap((t) => t.pictures.slice(0, theirs.length > 1 ? 1 : 2).map((file, i) => ({ name: i ? `${t.name}, another side` : t.name, ...inMedia(project, file) }))),
    result: { ...inMedia(project, p.file), kind: 'picture', at: p.frame }, words: p.version.made?.prompt ?? null,
    checks: p.version.like < KEPT ? [{ level: 'warn', text: 'The view may have moved here. Look closely.' }] : [],
    ...(last && { before: { said: said.said, ...(said.note && { note: said.note }), ...(there(project, last.file) && { url: inMedia(project, last.file).url }) } }),
    choices: ['yes', 'change', 'again'], moves: true,
  };
}
// What they want to be different is told to that one picture, also when it is painted once more later.
export function answerMoment(project, id, { answer, note }) {
  const p = picturesOf(project).find((x) => x.id === id);
  project.approval ??= {};
  const kept = Object.entries(project.approval.pictures ?? {}).filter(([f]) => there(project, f));
  project.approval.pictures = { ...Object.fromEntries(kept), [p.version.file]: { said: answer, ...(note && { note }), at: new Date().toISOString() } };
  if (answer === 'yes') return;
  if (answer === 'change' && note) {
    const m = (project.meeting ??= {});
    const before = m.notes?.[id] || wishFor(id, m.note, meetingOf(project)?.name);
    m.notes = { ...m.notes, [id]: [before, note].filter(Boolean).map((t) => t.trim().replace(/[.!?]*$/, '')).join('. ').slice(0, 400) };
  }
  project.approval.orders = [...orders(project).filter((o) => o.moment !== id), { moment: id, ...(note && { note }) }];
}

// What each of the five gets, before it is painted, see gets.js: [{ id, title, first, sent, left, words, done }].
export async function momentsGet(project, limit) {
  const all = [];
  const place = usesOf(project).filter((u) => ['place', 'prop'].includes(u.type) && there(project, u.pictures?.[0]));
  for (const p of picturesOf(project)) {
    const job = await jobFor(project, p.id, { limit });
    all.push({
      id: `moment-${p.id}`, title: p.title, first: [], words: job.prompt, done: !!p.version,
      sent: job.gets.map(({ file, name, sort, says, made }) => ({ name, sort, says, made, of: [], ...(there(project, file) ? inMedia(project, file) : { file: null, url: null, later: true }) })),
      left: [
        ...job.left.map((l) => ({ ...l, ...inMedia(project, l.file), named: l.why !== 'It is not in view here.' })),
        ...place.map((u) => ({ name: u.name, sort: u.type, ...inMedia(project, u.pictures[0]), named: false, why: u.type === 'place' ? 'The 3D scene has hills of its own, and the paintings are laid onto them.' : 'It is not in view in the first eight seconds.' })),
      ],
    });
  }
  return all;
}
