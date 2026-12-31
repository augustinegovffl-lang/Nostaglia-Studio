// Videos with somebody's own characters, out of their library. There are three ways to bring them to life, see src/animate/index.js, and somebody
// chooses one of them in the settings of the Autopilot:
//
//   manual   their files are put into a scene and moved, see src/animate/meetings.js. No AI has any part in it
//   hybrid   the same scene says where everybody is at the beginning and at the end of each clip, and the video AI films the way between the two
//   ai       the writer thinks up what happens, and the AI models paint and film it after the pictures of the library, as in the scene editor
//
// The app thinks nobody up here. Whoever plays looks as in the files and pictures that somebody gave of them. Somebody out of a game, or a real person,
// only plays in a video that starts by itself when they were ticked for it. And a real person is never animated by the AI.
import fs from 'node:fs';
import path from 'node:path';
import { letTheAi, prepare, WAYS } from '../animate/index.js';
import { canShow, showLooks } from '../animate/looks.js';
import { canStand, meetingsWith, putTogether, whyNoMeeting } from '../animate/meetings.js';
import { createComposite, secondsOf, stillAt, usualAsset } from '../composite/film.js';
import { whyNotGuide } from '../guide.js';
import { heroOf, listProfiles, mentioned, nameIn, needProfile, useProfile } from '../library.js';
import { mediaDir, needsSpeech } from '../media.js';
import { FOLLOWED } from '../motions.js';
import { LIBRARY } from '../motion-library.js';
import { allWorked } from '../motions-worked.js';
import { list } from '../production/words.js';
import { modeIn } from '../record.js';
import * as store from '../storage.js';
import { isComposite, sanitizeOptions } from '../storyboard.js';

export const OWN = 'scenes';
// Whether a video is put together from files, and not thought up and painted. wants: of a job. Its way is written down when it begins, so another choice in
// the settings changes nothing in the middle of it.
export const isPut = ({ mode, way }) => mode === OWN && way !== 'ai';

// ---------- Who plays ----------
const REAL = (p) => `${p.name} is a real person. The video AI never animates a real person.`;
export const everybody = () => listProfiles().filter((p) => (p.type === 'character' && (p.pictures.length || canStand(p))) || (p.type === 'vehicle' && canStand(p)));
// Why somebody can't play in this way, in one sentence, or null.
export function whyNotPlay(p, way) {
  if (way !== 'manual' && p.person) return REAL(p);
  if (way !== 'ai') return whyNoMeeting(p);
  if (p.type !== 'character') return 'In a video that the AI thinks up, only a character can play.';
  return p.pictures.length || canShow(p) ? null : `${p.name} has no picture yet. The AI needs one or two to see how ${p.name} looks.`;
}
export const needsTick = (p) => !!(p.game || p.person);
// who: the ids of those that somebody ticked, or null as long as nobody was asked. Then everybody plays who needs no tick. A vehicle only when nobody else can.
export function mayPlay({ who = null, way = 'manual' } = {}) {
  const can = everybody().filter((p) => (who ? who.includes(p.id) : !needsTick(p)) && !whyNotPlay(p, way));
  const characters = can.filter((p) => p.type === 'character');
  return who || !characters.length ? can : characters;
}
// Why no video with somebody's own characters can be made right now, in one sentence, or null. star: somebody who was chosen for it.
export function whyNotOwn({ who = null, way = 'manual', madeUp = false, star = null } = {}) {
  if (way === 'hybrid' && !madeUp) return 'Say first in the settings of the Autopilot that none of your characters is a real person. The video AI never animates a real person.';
  if (star) return whyNotPlay(needProfile(star), way);
  if (mayPlay({ who, way }).length) return null;
  const all = everybody();
  if (!all.length) return 'There is no character in your library yet. Add one first.';
  const ticked = all.filter((p) => (who ? who.includes(p.id) : !needsTick(p)));
  if (ticked.length) return whyNotPlay(ticked[0], way);
  return who?.length || !all.every(needsTick) ? 'None of your characters is chosen for it. Tick one in the settings of the Autopilot.' : 'Your characters come from a game or show a real person, so the app asks before it uses them. Tick the ones that may play in the settings of the Autopilot.';
}
// A flat picture can only look at the viewer when somebody has marked its eyes.
const stares = (p) => { const file = p.type === 'character' ? usualAsset(p) : null; return file?.kind === 'picture' && !file.eyes?.length; };
// For the settings: everybody there is, whether they play, and why not.
export const describePlayers = ({ who = null } = {}) => everybody().map((p) => ({ id: p.id, name: p.name, type: p.type, game: p.game || null, person: !!p.person, plays: who ? who.includes(p.id) : !needsTick(p), stares: stares(p), why: Object.fromEntries(Object.keys(WAYS).map((way) => [way, whyNotPlay(p, way)])) }));
const ABOUT = {
  manual: 'A small meeting is put together from your files, and they are moved exactly as it says. No AI, so nobody changes.',
  ai: 'The app thinks up a small story with your character, paints it after your pictures, and the video AI films it. It can surprise you.',
  hybrid: 'The same small meeting out of your files, and the video AI films the way from the first picture of each clip to the last.',
};
export const describeWays = () => Object.entries(WAYS).map(([id, { name }]) => ({ id, name, about: ABOUT[id] }));

const starOf = (project) => project.put?.star ?? heroOf(project)?.id ?? null;
// How often everybody has played already, and when the last time was: { [id]: { n, last } }. Versions of an experiment are one video.
function played() {
  const count = {};
  for (const { id } of store.listProjects()) {
    const project = store.getProject(id);
    const star = project && project.from !== 'lab' && ['scenes', 'composite'].includes(modeIn(project)) && starOf(project);
    if (!star) continue;
    const c = (count[star] ??= { n: 0, last: '' });
    c.n += 1;
    if (project.createdAt > c.last) c.last = project.createdAt;
  }
  return count;
}
// The one that somebody chose, the one that their own idea is about, or whoever has played least until now. Null when there is nobody.
export function whoPlays({ star = null, idea = '', who = null, way = 'manual' } = {}) {
  if (star) return needProfile(star);
  const at = (p) => idea.search(nameIn(p.name));
  const [named] = idea ? everybody().filter((p) => at(p) >= 0 && !whyNotPlay(p, way)).sort((a, b) => at(a) - at(b)) : [];
  if (named) return named;
  const count = played();
  const by = (p) => count[p.id] ?? { n: 0, last: '' };
  return mayPlay({ who, way }).sort((a, b) => by(a).n - by(b).n || by(a).last.localeCompare(by(b).last) || a.name.localeCompare(b.name))[0] ?? null;
}
// Who else can stand beside them: whoever may play as well, and whoever somebody has named.
const castFor = (star, { who, way, idea = '' }) => everybody().filter((p) => p.id !== star.id && (way === 'manual' || !p.person) && (nameIn(p.name).test(idea) || (who ? who.includes(p.id) : !needsTick(p))));

// ---------- Beginning ----------
// Writes down who plays and in which way, before anything is thought up. Gives { star, way } for the page.
export function chooseStar(me, { who, way, madeUp }) {
  const wants = { ...me.job.wants, way: me.job.wants.way ?? way };
  const why = whyNotOwn({ who, way: wants.way, madeUp: madeUp || wants.madeUp === true, star: wants.star });
  const star = why ? null : whoPlays({ star: wants.star, idea: wants.idea, who, way: wants.way });
  if (!star) throw me.final(why ?? 'There is nobody who could play.');
  me.set({ wants: { ...wants, star: star.id } });
  me.note(`${star.name} plays. ${WAYS[wants.way].name}: ${ABOUT[wants.way]}`);
  return { star: { id: star.id, name: star.name }, way: wants.way };
}

// ---------- A meeting that is put together: its idea, its scenes and its pictures ----------
// Why nothing that these files can do fits what somebody wrote, in one sentence, or null.
export function whyNotThis({ star: id = null, idea, who = null, way = 'manual' }) {
  if (!idea) return null;
  const star = whoPlays({ star: id, idea, who, way });
  if (!star) return null; // that is said somewhere else
  const all = meetingsWith(star, { cast: castFor(star, { who, way, idea }), idea, before: [] });
  if (!all.length || all[0].fits) return null;
  return `The file of ${star.name} can't do that. These are the meetings it can do: ${list([...new Set(all.map((m) => m.short))])}. For everything else choose "${WAYS.ai.name}", or put the scene together yourself.`;
}
// liked: { [project]: from 0 to 1 } what somebody said about earlier videos.
export function putIdeas(me, { who, liked }) {
  const { star: id, way, idea = '', wish = '', used = [] } = me.job.wants;
  const star = needProfile(id);
  const asked = [idea, ...me.wishes('ideas', 'person'), wish].filter(Boolean).join('. ');
  const all = meetingsWith(star, { cast: castFor(star, { who, way, idea: asked }), idea: asked, liked });
  if (!all.length) throw me.final(whyNoMeeting(star) ?? `The app knows no meeting that the file of ${star.name} can do.`);
  if (idea) { const why = whyNotThis({ star: id, idea, who, way }); if (why) throw me.final(why); }
  // What was there in this job already comes again only when nothing else is left.
  const fresh = all.filter((m) => !used.includes(m.text));
  const ranked = (fresh.length ? fresh : all).slice(0, 5).map(({ text, put, fits }) => ({ text, put, fits, by: 'app' }));
  const [first] = ranked;
  me.set({ wants: { ...me.job.wants, ranked, used: [...used, first.text], took: undefined } });
  me.note(`The idea: ${first.text}`);
  return { idea: first.text, ideas: ranked, left: [], why: first.fits ? 'It fits what you asked for.' : `Of what the file of ${star.name} can do, this was there least.` };
}

// Back to a video of own files, when somebody wants another meeting after the pictures for the video AI were drawn. Nothing is filmed then.
const BLANK = ['setup', 'uses', 'animated', 'animate', 'heard', 'review', 'spare', 'later'];
function clear(project, { voice, captions, pitch }) {
  for (const key of BLANK) delete project[key];
  Object.assign(project, { mode: 'composite', options: sanitizeOptions({ kind: 'composite', voice, captions, pitch }), kit: project.kit ?? {}, media: {}, cast: {} });
}
// text: the idea that was chosen. options: the voice and the captions that a new video of this kind gets.
export async function putStory(me, { text, options, who, liked }) {
  const { star: id, way } = me.job.wants;
  const star = needProfile(id);
  let { put } = me.gave('ideas').ideas.find((i) => i.text === text);
  let project = store.getProject(me.job.project ?? '');
  const sent = project?.put && me.sentBack();
  if (sent) {
    // Somebody wants it differently. What they wrote is looked for in what can be done, and otherwise it is simply another one.
    const { side, says, ...was } = project.put;
    const others = meetingsWith(star, { cast: castFor(star, { who, way, idea: sent.text ?? '' }), idea: sent.text ?? '', liked });
    const [first] = others;
    const only = sent.text && first && !first.fits && first.put.says; // only other words for the viewer
    put = only ? { ...project.put, says: first.put.says } : (others.find((o) => JSON.stringify({ ...was, words: 0 }) !== JSON.stringify({ ...o.put, words: 0, side: undefined, says: undefined })) ?? first).put;
    if (sent.text && !first?.fits && !only) me.note('Nothing that the files can do fits what you wrote, so this is another meeting.', { level: 'warn' });
  }
  if (!project) {
    project = Object.assign(await createComposite({ title: star.name }), { from: 'autopilot' });
    store.saveProject(project);
    me.set({ project: project.id });
  }
  clear(project, options);
  const { bad } = await putTogether(project, put);
  store.saveProject(project);
  if (sent) me.heard();
  me.set({ title: project.title });
  if (bad > 0.3) me.note('Somebody stands where it is not quite right. You see it in the scene itself.', { level: 'warn' });
  return { tries: 1, opening: null, openings: [], script: null, put: true, scenes: project.scenes.length, whole: project.scenes.length };
}

// The pictures that every version of a scene of own files begins with, whoever animates it, and the voice, which is the same recording in all of them. Also
// for the AI Lab, where the version that is only moved stands next to the others anyway, so nothing needs a twin. madeUp: somebody has said that nobody in it
// is a real person.
export async function readyForAi(id, me, { madeUp, twins = true }) {
  const now = () => store.getProject(id);
  // Before the video AI gets a picture of somebody's own files, they see it beside their originals and say yes, see src/approval.
  if (isComposite(now().options)) await me.run(id, { kind: 'pictures' });
  if (now().scenes.some((s) => needsSpeech(now(), s))) {
    try {
      await me.run(id, { kind: 'voice' });
    } catch (err) {
      me.check();
      if (!err.failed) throw err;
      const { options, ...p } = now();
      store.saveProject({ ...p, options: { ...options, voice: '' } });
      me.note('The voice did not work, so nobody speaks in it.', { level: 'warn' });
    }
  }
  if (now().animate) return;
  const made = await me.think('Drawing the first pictures for the video AI', async (run, letBy) => {
    const project = now();
    await prepare(project, { check: letBy, say: (step) => { run.step = step; }, made: madeUp === true, twins });
    return project.animate;
  });
  store.saveProject({ ...now(), animate: made });
  const late = [...new Set(made.parts.filter((p) => !p.n).flatMap((p) => p.words.late))];
  if (late.length) me.note(`${list(late)} ${late.length === 1 ? 'is' : 'are'} not in the first picture. So the video AI alone has to guess what ${late.length === 1 ? 'that' : 'they'} should look like.`, { level: 'warn' });
}
// ask: somebody wants to see it before the whole of it is made. Then a picture of every scene is drawn for them.
export async function putPictures(me, { ask }) {
  const { project: id, wants } = me.job;
  if (['hybrid', 'ai'].includes(wants.way)) {
    if (isComposite(store.getProject(id).options)) {
      await readyForAi(id, me, { madeUp: true });
      store.saveProject(letTheAi(store.getProject(id), wants.way));
    }
    return { rounds: 0, stuck: [], painted: false };
  }
  if (!ask) return { rounds: 0, stuck: [], painted: false };
  const stills = await me.think('Drawing a picture of every scene', async (run, letBy) => {
    const project = store.getProject(id);
    fs.mkdirSync(mediaDir(id), { recursive: true });
    const done = [];
    for (const s of project.scenes) {
      const file = `still-${s.id.replaceAll('-', '').slice(0, 8)}-${Date.now()}.png`;
      await stillAt(project, secondsOf(s) * MIDDLE, path.join(mediaDir(id), file), { sceneId: s.id, check: letBy });
      done.push({ scene: s.id, file });
    }
    return done;
  });
  return { rounds: 0, stuck: [], painted: false, stills };
}
const MIDDLE = 0.62; // how far into a scene: by then whoever is in it has arrived

// ---------- A video that the AI thinks up ----------
// The AI models copy everybody and everything from pictures. Whoever has only a file for scenes gets some out of it, see src/animate/looks.js.
export async function showThem(me, star, idea, { theirs = false } = {}) {
  const comes = (p) => p.id === star || ((theirs || p.type !== 'character') && nameIn(p.name).test(idea));
  for (const { id } of listProfiles().filter((p) => comes(p) && !p.pictures.length && !p.person && canShow(p))) {
    const { name } = needProfile(id);
    me.say(`Making a picture of ${name} for the AI`);
    const n = await me.think(`Making a picture of ${name} for the AI`, (run, letBy) => showLooks(id, { check: letBy }));
    if (n) me.note(`${name} had only a file for scenes, so I made ${n === 1 ? 'a picture' : 'two pictures'} of it for the AI. You find ${n === 1 ? 'it' : 'them'} in your library.`);
  }
}
// Puts whoever plays into a new video, and behind them everything of the library that its idea names: a van that is called Betsy, an oil lamp. Of
// somebody out of a game also its things. A place only comes along when the idea names it, because an idea has a place of its own.
// theirs: somebody wrote the idea themselves, so another character in it is no accident.
export function bring(project, star, { theirs = false } = {}) {
  delete project.uses;
  useProfile(project, star);
  for (const id of mentioned(project.idea)) {
    const { type, name, person } = needProfile(id);
    if (id === star || (type === 'character' && (!theirs || person)) || (type === 'place' && !nameIn(name).test(project.idea))) continue;
    useProfile(project, id);
  }
}
// The things of the library that a new idea can be about: { name, says }. Those of a game only for somebody out of it.
export const thingsFor = (star) => listProfiles().filter((p) => ['prop', 'vehicle'].includes(p.type) && (p.pictures.length || canShow(p)) && (p.game ?? '') === (star?.game ?? ''));

// ---------- How somebody moves in it ----------
// A movement can be shown to the video model as a film, or only be told, see src/guide.js. Which of the two is better on this Mac was never tried by
// anybody before it was made here. So a new video only gets a movement that a clip on this very Mac has followed well, or that somebody liked, in exactly
// the way in which it worked then. Everything else is told in words, as always.
// Gives { id, name, way, much, score } or null. The way of the camera in the first reference video is too special to stand for anything else.
export const usualMotions = () => Object.entries(LIBRARY).filter(([id, m]) => m.direct && id !== 'step-down').map(([id, { name, direct }]) => ({ id, name, direct }));
export function knownMove(scene, { motions = usualMotions(), worked = allWorked() } = {}) {
  const wants = scene.direct ?? {};
  const means = motions.filter((m) => m.direct && Object.keys(m.direct).length && Object.entries(m.direct).every(([key, value]) => wants[key] === value));
  const most = Math.max(0, ...means.map((m) => Object.keys(m.direct).length));
  const best = means.filter((m) => Object.keys(m.direct).length === most);
  // Reaching for something, picking it up and opening a door are the same few choices. Which of them is meant only a person can say.
  if (best.length !== 1) return null;
  const [{ id, name }] = best;
  const tried = {};
  for (const w of worked.filter((x) => x.motion === id && Number.isFinite(x.score))) (tried[w.way] ??= []).push(w);
  const good = Object.entries(tried).map(([way, all]) => ({ way, all, score: all.reduce((n, w) => n + w.score, 0) / all.length, top: [...all].sort((a, b) => !!b.liked - !!a.liked || b.score - a.score)[0] }))
    .filter(({ way, score, top }) => (score >= FOLLOWED || top.liked) && !whyNotGuide({ id, way })).sort((a, b) => b.score - a.score);
  return good.length ? { id, name, way: good[0].way, much: good[0].top.much ?? 1, score: Math.round(good[0].score * 100) / 100 } : null;
}
// Lets every scene follow such a movement. Gives what it chose: [{ n, name, score }]. A scene in which somebody chose one keeps it.
export function moveAsBefore(project, more) {
  return project.scenes.flatMap((scene, i) => {
    const move = scene.guide ? null : knownMove(scene, more);
    if (!move) return [];
    scene.guide = { id: move.id, way: move.way, much: move.much };
    return [{ n: i + 1, name: move.name, score: move.score }];
  });
}
