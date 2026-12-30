// Puts a video right without a person. For every scene with a fault it looks for the earliest step that went wrong, has only that step and
// the ones after it made again, looks at the new version, and keeps whichever of the two is better, see src/repair.js for the reasons.
//
//   - a scene that a person kept is never touched
//   - a scene is made again at most three times. Then it is put aside, and waits for a person (its best version stays on screen)
//   - a scene of somebody's own files that the video AI did not get right in all its tries gets the clip that is only moved from those files, if
//     less is wrong with that one, see src/animate/twin.js. Nothing has to be filmed for it
//   - the version before stays next to every new one, so a person can still take it back
//   - nothing here ever says "Keep". And what the Autopilot notes is nobody's opinion, so nothing is learned from it as if it were
//
// It works the same way on pictures before they are filmed, and on a finished video: see() says what is wrong with every scene right now.
import { showsTwin, twinOf } from '../animate/twin.js';
import { CHECKS, SEEN_AS, sureOf } from '../inspect/catalogue.js';
import { filmIn, inspectionOf, inspectVideo } from '../inspect/index.js';
import { hintsIn, isForEyes, leftToSee } from '../eyes.js';
import { currentPicture, isStill } from '../media.js';
import { inOneTake } from '../one-take.js';
import { modeIn } from '../record.js';
import { beforeOf, canBeWrong, say, stateOf, takeBack, toFix } from '../review.js';
import { fixMinutes } from '../runs.js';
import * as store from '../storage.js';
import { TRIES } from '../tries.js';
import { isComposite } from '../storyboard.js';
import { bringBack, filesNow, madeOf, sameFiles, whyGone } from '../versions.js';
import { add, change, edit, newId, now } from './db.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
// What making a scene again would not change, or what is not worth the minutes. It stays in the report, for a person or for another step.
export const NOT_HERE = {
  robot: 'The voice stays the same until another one is chosen.', said: 'The voice stays the same until another one is chosen.', mute: 'Without a voice there is nothing to make again.',
  owner: 'That has to change in the story.', hook: 'That has to change in the story.', story: 'That has to change in the story.', ending: 'That has to change in the story.',
  mix: 'The app mixes every video in the same way, so making it again would not help.', light: 'The light changes a little in many good clips, so that alone is no reason.',
};
const helps = (f) => !NOT_HERE[f.id];
// A scene of somebody's own files comes out the same every time, so making it again helps nothing. What is wrong with it is where things stand.
export const canMend = (project) => project.scenes.length > 0 && !inOneTake(project) && project.options.kind !== 'own' && !isComposite(project.options);

// ---------- What is wrong with each scene ----------
// { [scene id]: [{ id, text, since, wants, as, sure, stops }] }. as: what it is noted as, when that is something else than usual
export function faultsOf(row) {
  const by = {};
  for (const f of Object.values(row.report.findings)) {
    if (f.state !== 'found') continue;
    for (const i of f.items) if (i.scene) (by[i.scene] ??= []).push({ id: f.id, text: i.text, since: i.since ?? null, wants: i.wants ?? null, ...(i.as && { as: i.as }), sure: f.sure, stops: CHECKS[f.id].stops === true });
  }
  return by;
}
// The finished video, looked at closely. like: how it was before some of its scenes were made again.
export const seeFilm = (projectId, hands, more = {}) => async (like) => {
  const id = await inspectVideo(projectId, hands, { ...more, like: like?.id ?? null });
  const row = inspectionOf(id);
  // Here the points only have to tell two versions of the same video apart, so they also count when little could be checked.
  return { id, file: row.file, percent: row.report.score.percent, stops: row.critical, band: row.band, faults: faultsOf(row) };
};
// Only the pictures, before anything is filmed. That takes much less time than a clip, and a clip can only be as good as its picture.
export const seePictures = (projectId, hands) => async () => {
  const look = () => store.getProject(projectId) ?? (() => { throw fail('This video is not there any more.', 404); })();
  if (leftToSee(look(), { pictures: true }).size) await hands.run(projectId, { kind: 'look', only: true });
  const project = look();
  const faults = {};
  for (const s of isForEyes(project) ? project.scenes : []) {
    const hints = hintsIn(currentPicture(project, s));
    if (hints.length) faults[s.id] = hints.map((h) => ({ id: SEEN_AS[h.what], text: h.text, since: 'start', wants: null, sure: sureOf(SEEN_AS[h.what], 'found', { one: true, by: h.by }), stops: CHECKS[SEEN_AS[h.what]].stops === true }));
  }
  return { id: null, faults };
};

// ---------- What is done about it ----------
// How bad it is with a scene. Whatever keeps a video from passing always counts more than everything else together, and what is only a hint
// counts least.
export const badness = (faults = []) => faults.reduce((n, f) => n + (f.stops ? 10 : helps(f) ? 1 : 0.2) * (f.sure ?? 0.5), 0);
// What would be noted for these faults if a person had seen them: { mistakes, choices, from }, or null when nothing here can help.
export function noteFor(project, scene, faults) {
  const can = canBeWrong(project, scene);
  const moves = isStill(project, scene) && !isStill(project, { ...scene, still: false }); // it was planned as a still picture, and could move
  const mistakes = new Set();
  const choices = {};
  const since = [];
  for (const f of faults) {
    const mistake = f.as ?? CHECKS[f.id].mistake;
    if (!helps(f) || !mistake || !can.includes(mistake)) continue;
    if (['words', 'cut'].includes(mistake)) {
      // Pressing the same button twice changes nothing.
      if (!f.wants || (mistake === 'words' && scene.edit?.words === f.wants)) continue;
      choices[mistake] = f.wants;
    } else if (isStill(project, scene) && !moves && mistake === 'move') continue; // a photo of a real person is never made to move
    else since.push(f.since);
    mistakes.add(mistake);
  }
  if (!mistakes.size) return null;
  const from = since.length && since.every((s) => s === 'later') ? 'later' : since.includes('start') ? 'start' : null;
  return { mistakes: [...mistakes], choices, from, film: moves && mistakes.has('move') };
}
const triesOf = (project, scene) => (['wrong', 'again'].includes(project.review?.[scene.id]?.state) ? project.review[scene.id].tried?.length ?? 0 : 0);
// What a person noted, or has to compare, is theirs. Nothing is written over it.
const isTheirs = (project, scene) => stateOf(project, scene).state === 'kept' || (['wrong', 'again'].includes(project.review?.[scene.id]?.state) && project.review[scene.id].by !== 'autopilot');
// The scenes that are made again now: [{ scene, faults, note }]. most: how often one may be made again altogether.
export function toMend(project, faults, most = TRIES) {
  if (!canMend(project)) return [];
  return project.scenes.flatMap((scene) => {
    const mine = faults[scene.id];
    if (!mine?.length || isTheirs(project, scene) || triesOf(project, scene) >= most) return [];
    const note = noteFor(project, scene, mine);
    return note ? [{ scene, faults: mine, note }] : [];
  });
}
// The scenes that the video AI could not get right, and that the app can move by itself. done: those for which that was tried already.
export const toMove = (project, faults, most = TRIES, done = []) => (canMend(project) ? project.scenes.filter((s) => !done.includes(s.id) && faults[s.id]?.some(helps) && triesOf(project, s) >= most && !isTheirs(project, s) && !showsTwin(project, s) && twinOf(project, s)) : []);
const inShort = (faults) => [...new Set(faults.filter(helps).map((f) => CHECKS[f.id].name.toLowerCase()))].join(', ');

// Works on a video until nothing can be put right any more. see: one of the two above. most: how often one scene may be made again,
// together with every time before. first: what see() said last, when somebody has just looked. aside: whether a scene that used up its tries
// waits for a person, or goes on as it is, because something else is still to come. twins: whether a clip that is only moved from somebody's own files
// may take the place of one that the video AI did not get right.
// Gives what see() says about the scenes that stay, with { rounds, stuck: the numbers of the scenes that are put aside, first }.
//
// Where it is gets saved after every step, see hands.keep in engine.js, so it goes on in the right place after a crash.
export async function mend(projectId, hands, { see, most = TRIES, first = null, job = null, aside = true, twins = aside }) {
  const look = () => store.getProject(projectId) ?? (() => { throw fail('This video is not there any more.', 404); })();
  const save = (work) => { const p = look(); work(p); store.saveProject(p); };
  const free = !hands.may('voice');
  let my = hands.kept ?? { seen: first, first, doing: null, rounds: 0 };
  const keep = (more) => { my = hands.keep({ ...my, ...more }); };
  if (!my.seen) { const seen = await see(null); keep({ seen, first: seen }); }
  for (;;) {
    if (!my.doing) {
      const project = look();
      const todo = toMend(project, my.seen.faults, most);
      // What a person noted is made again on the way. Whether it is better now is for them to say.
      const numbers = (which) => toFix(project, which).filter((s) => project.review[s.id].by !== 'autopilot').map((s) => project.scenes.indexOf(s) + 1);
      const theirs = numbers({ free });
      const waits = my.rounds ? [] : numbers().filter((n) => !theirs.includes(n));
      if (waits.length) hands.note(`You noted something about the voice in ${waits.length === 1 ? 'scene' : 'scenes'} ${waits.join(', ')}. Saying it again takes credits of your voice plan, so that waits for you in the review.`);
      // When every try was in vain, the scenes that can be moved without the video AI are.
      const moves = twins && !todo.length && !theirs.length ? toMove(project, my.seen.faults, most, my.moved) : [];
      if (!todo.length && !theirs.length && !moves.length) break;
      const at = Date.now();
      const rows = [...todo, ...moves.map((scene) => ({ scene, faults: my.seen.faults[scene.id] }))].map(({ scene, faults }) => ({ row: newId(), scene: scene.id, n: project.scenes.indexOf(scene) + 1, was: faults, try: triesOf(project, scene) + 1 }));
      save((p) => {
        for (const { scene: { id }, note: { film, ...note } } of todo) {
          const scene = p.scenes.find((s) => s.id === id);
          say(p, scene, { state: 'wrong', ...note, by: 'autopilot' });
          if (!film) continue;
          // It was only ever planned as a picture that gets larger, so the first thing to do is to film it.
          p.review[id] = { ...p.review[id], steps: ['clip'], before: beforeOf(p, scene), cause: { step: 'clip', why: 'It was planned as a still picture. Now it is filmed.' }, tried: [...(p.review[id].tried ?? []), 'clip'] };
          scene.still = false;
        }
      });
      for (const r of rows) add('repairs', { id: r.row, at: now(), job, project: projectId, scene: r.scene, n: r.n, mode: modeIn(project), what: inShort(r.was), try: r.try, outcome: 'working', before: { ...filesNow(project, project.scenes[r.n - 1]), faults: r.was } });
      if (moves.length) {
        const [which, is] = rows.length === 1 ? [`scene ${rows[0].n}`, 'it is'] : [`scenes ${rows.map((r) => r.n).join(', ')}`, 'they are'];
        hands.note(`The video AI did not get ${which} right in ${most} tries. So I look whether ${is} better when your files are only moved, without AI.`);
      } else {
        const minutes = fixMinutes(look());
        const reasons = [...rows.map((r) => `scene ${r.n} (${inShort(r.was)})`), ...theirs.map((n) => `scene ${n} (what you noted)`)];
        hands.note(`Made again now: ${reasons.join(', ')}.${minutes ? ` That takes about ${minutes === 1 ? 'a minute' : `${minutes} minutes`}, and costs nothing.` : ''}`);
      }
      keep({ doing: { rows, at, made: false, ...(moves.length && { own: true }) }, moved: [...(my.moved ?? []), ...moves.map((s) => s.id)], rounds: my.rounds + 1 });
    }
    const { rows, at } = my.doing;
    if (!my.doing.made) {
      if (my.doing.own) {
        save((p) => { for (const r of rows) { const scene = p.scenes.find((s) => s.id === r.scene); if (scene && twinOf(p, scene) && !showsTwin(p, scene)) say(p, scene, { state: 'files', by: 'autopilot' }); } });
        await hands.run(projectId, { kind: 'video' });
      } else if (toFix(look(), { free }).length) await hands.run(projectId, { kind: 'fix' });
      keep({ doing: { ...my.doing, made: true } });
    }
    const seen = await see(my.seen);
    hands.check();
    // Side by side: whichever version of a scene has less wrong with it stays. When both are as bad, it is the one from before, because
    // making it again brought nothing.
    const faults = { ...seen.faults };
    const told = [];
    save((p) => {
      for (const r of rows) {
        const scene = p.scenes.find((s) => s.id === r.scene);
        const said = p.review?.[r.scene];
        // Somebody has looked at it meanwhile, and what they decided counts.
        if (!scene || said?.by !== 'autopilot' || said.state !== 'again' || !said.before) { told.push({ ...r, outcome: 'left' }); continue; }
        const is = seen.faults[r.scene] ?? [];
        const [before, after] = [badness(r.was), badness(is)];
        const outcome = !is.some(helps) ? 'fixed' : after < before - 0.05 ? 'better' : after > before + 0.05 ? 'worse' : 'same';
        told.push({ ...r, outcome, cause: said.cause, after: { ...filesNow(p, scene), faults: is } });
        if (['fixed', 'better'].includes(outcome)) continue;
        const back = takeBack(p, scene, said.before);
        const { before: _, cause: __, ...rest } = said;
        p.review[r.scene] = { ...rest, state: 'wrong', ...filesNow(p, back), at: now() };
        if (r.was.length) faults[r.scene] = r.was; else delete faults[r.scene];
      }
    });
    const seconds = (Date.now() - at) / 1000 / Math.max(1, rows.length);
    for (const { row, n, outcome, cause, after } of told) {
      edit('repairs', row, { outcome, step: cause?.step ?? null, why: cause?.why ?? null, after: after ?? null, seconds });
      hands.note({
        fixed: `Scene ${n} is right now. ${cause?.why ?? ''}`, better: `Scene ${n} is better than before, but not right yet.`, same: `Scene ${n} did not get better, so the version from before is back.`,
        worse: `Scene ${n} got worse, so the version from before is back.`, left: `Somebody has decided about scene ${n} meanwhile, so it stays like that.`,
      }[outcome].trim(), { level: outcome === 'fixed' ? 'good' : 'info' });
    }
    keep({ seen: { ...seen, faults }, doing: null });
  }

  // What is still wrong after the last try is put aside for a person, with its best version on screen.
  const stuck = [];
  save((p) => {
    for (const scene of p.scenes) {
      const said = p.review?.[scene.id];
      if (said?.by !== 'autopilot' || !['wrong', 'again'].includes(said.state)) continue;
      const mine = (my.seen.faults[scene.id] ?? []).filter(helps);
      const note = mine.length ? noteFor(p, scene, mine) : null;
      if (note && triesOf(p, scene) >= most) {
        const { film, ...rest } = note;
        say(p, scene, { state: 'wrong', ...rest, by: 'autopilot' });
        stuck.push(p.scenes.indexOf(scene) + 1);
      } else if (!mine.length && said.state === 'wrong') say(p, scene, { state: 'open' });
    }
  });
  if (stuck.length) {
    const which = stuck.length === 1 ? `Scene ${stuck[0]} is` : `Scenes ${stuck.join(', ')} are`;
    hands.note(aside ? `${which} put aside after ${most} tries. Have a look at ${stuck.length === 1 ? 'it' : 'them'} in the review.` : `${which} not right yet after ${most} tries. ${stuck.length === 1 ? 'It goes' : 'They go'} on like that, and ${stuck.length === 1 ? 'it is' : 'they are'} looked at once more in the finished video.`, { level: 'warn' });
  }
  return { ...my.seen, rounds: my.rounds, stuck, first: my.first };
}

// Whether a finished video shows exactly the scenes that the project has now.
function shows(project, film) {
  const made = madeOf(project, film.file);
  const words = ({ narration, say: how, edit: cut }) => JSON.stringify([narration, how, cut]);
  return !!made && made.scenes.length === project.scenes.length && project.scenes.every((s, i) => made.scenes[i].scene.id === s.id && sameFiles(made.scenes[i], filesNow(project, s)) && words(made.scenes[i].scene) === words(s));
}
// After the last repair the video on screen has to be the one with the best scenes, and what the report says has to be about that one.
// Gives what see() says about the video that stays. first: how it was before anything was made again.
export async function settle(projectId, hands, { see, last, first }) {
  const look = () => store.getProject(projectId) ?? (() => { throw fail('This video is not there any more.', 404); })();
  let final = last;
  const film = () => filmIn(look());
  if (!shows(look(), film())) {
    // Exactly these scenes may be in an earlier video already, for example when nothing helped.
    const p = look();
    const same = p.exports.find((x) => x.film && !x.preview && shows(p, x));
    if (same) { p.exports = [same, ...p.exports.filter((x) => x !== same)]; store.saveProject(p); } else await hands.run(projectId, { kind: 'video' });
  }
  if (film().file !== final.file) final = film().file === first?.file ? first : await see(last);
  // Every scene is at least as good as before, but the whole is what counts.
  const worse = first && (final.stops > first.stops || (final.stops === first.stops && final.percent !== null && first.percent !== null && final.percent < first.percent - 1));
  if (worse && final.file !== first.file && !whyGone(look(), first.file)) {
    const p = look();
    const said = p.review;
    bringBack(p, first.file);
    for (const [id, r] of Object.entries(said ?? {})) if (r.state === 'wrong' && r.by === 'autopilot') { const scene = p.scenes.find((s) => s.id === id); if (scene) p.review = { ...p.review, [id]: { ...r, ...filesNow(p, scene) } }; }
    store.saveProject(p);
    hands.note(`As a whole the video was better before (${first.percent} instead of ${final.percent} of 100), so that one is back. The newer one is still in the list of finished videos.`);
    final = first;
  }
  return final;
}

// Repairs whose work was stopped for good in the middle are not counted as tries that failed.
export const notDone = () => change("UPDATE repairs SET outcome = 'left' WHERE outcome = 'working' AND job NOT IN (SELECT id FROM jobs WHERE state NOT IN ('done', 'failed', 'stopped'))");
