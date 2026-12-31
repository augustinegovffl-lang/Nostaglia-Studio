// The film that somebody has a direction for (project.direction, see src/inspect/direction.js) is made one scene after the other, and not all at once:
//
//   film       the scene is made the way it stands there, unless that has happened already
//   look       it is laid next to their own pictures and next to the scene before it, see src/inspect/scene.js
//   scene-ok   they see it, with what was measured. In every mode, because nobody else can say whether it is right
//   keep       their yes is written down as in the review, so it counts everywhere and only for exactly this clip
//
// After a no nothing is guessed. The scene waits until they have changed it. When every scene has a yes, the words in them get a voice, see lines.js, and they hear
// every line. Then the video AI can film the scenes in the way that was chosen in the movement test, and they pick between the two versions of each, see along.js.
// Both are theirs to begin. Then the whole film is joined and checked.
//
// As long as the setting "only" says 'film', this is all that the Autopilot begins by itself, see whatNext in index.js.
import fs from 'node:fs';
import path from 'node:path';
import { momentsToSpeak, whatIsNext } from '../../public/composite/stories.js';
import { whatIsBetter } from '../../public/older.js';
import { anyway } from '../anyway.js';
import { asksOf } from '../approval/index.js';
import { asBefore } from '../composite/before.js';
import { olderIn } from '../composite/film.js';
import { useTake } from '../composite/line-takes.js';
import { filesIn } from '../composite/made.js';
import { stepsOf } from '../composite/steps.js';
import { putNext } from '../composite/next.js';
import { onlyForWords } from '../composite/words.js';
import { directionOf, DIRECTIONS, hasItsEnd } from '../inspect/direction.js';
import { soundsSince } from '../inspect/index.js';
import { checkScene, scenesNow } from '../inspect/scene.js';
import { currentClip, currentSpeech, hasWords, mediaOf } from '../media.js';
import { say, stateOf } from '../review.js';
import { activeRun, alongMinutes, joinUpTo } from '../runs.js';
import * as store from '../storage.js';
import { all, edit, isThere, note, one } from './db.js';
import { filmToSee, tookOf, whyNotAlong } from '../animate/along.js';
import { filming, lacksToFilm, numberOf, sceneOf, whyNotFilmed } from './along.js';
import { addJob, answer, asksAnew, asksNoMore, closeJob, emergency, goOn, jobFirst, minute, OVER, register, saidIn, stopJob, whyItWaits } from './engine.js';
import { chooseVoice, letGo, linesOf, saysAgain, saysNothing, voiceOf } from './lines.js';
import { MAKING, projectOf } from './making.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });

// ---------- Which film ----------
// Every open page asks for it every two seconds, so a video is only read again after it was changed.
const known = new Map(); // id: { at, is }
export function directedFilms() {
  const root = path.join(store.dataDir(), 'projects');
  if (!fs.existsSync(root)) return [];
  const films = [];
  for (const id of fs.readdirSync(root)) {
    let at;
    try { at = fs.statSync(path.join(root, id, 'project.json')).mtimeMs; } catch { known.delete(id); continue; }
    let row = known.get(id);
    if (row?.at !== at) {
      const project = store.getProject(id);
      known.set(id, row = { at, is: !!project && !project.from && !!directionOf(project) });
    }
    if (row.is) films.push({ id, at });
  }
  return films.sort((a, b) => b.at - a.at).map(({ id }) => id);
}
// The one that is worked on: whichever was changed last.
export const theFilm = () => store.getProject(directedFilms()[0] ?? '');
// Somebody has pressed something on the page of a film. That one is worked on from now on, also when another one was changed since. of: its id.
// looks: nothing is made, they only want to see how far it is. The page of a video without a direction leads to the same window, and then the film stays the one it was.
export function worksOn(of, { looks = false } = {}) {
  const films = of ? directedFilms() : [];
  if (!of || films[0] === of) return;
  const there = store.getProject(of);
  if (films.includes(of)) store.saveProject(there);
  else if (!there) throw fail('This film is not there any more.', 404);
  else if (!looks) throw fail('This is only a version of your film. Open the film itself to go on with it.', 409);
}
// The film that somebody is in the middle of, for the window that begins a new one: { id, title } from the yes to its opening picture on until it is joined, or null.
// of: the film on whose page that window was opened.
export function filmBegun(of = null) {
  const film = (of && store.getProject(of)) || theFilm();
  return film && stepsOf(film)?.opening && !isWhole(film) ? { id: film.id, title: film.title } : null;
}

const LIVE = "('working', 'waiting', 'asking', 'paused', 'failed')";
const jobsOf = (id, kinds = "'scene', 'lines', 'joined'") => (isThere() ? all(`SELECT * FROM jobs WHERE project = ? AND kind IN (${kinds}) AND state IN ${LIVE} ORDER BY made DESC`, id) : []);
const filmsOf = (project) => filming(project, jobsOf(project.id, "'along'"));
// What somebody wrote when they sent a scene back, the newest of it: { text }, or null.
const wishIn = (job) => (job.wants.wishes ?? []).findLast((w) => w.step === 'film' && w.by === 'person') ?? null;
// Whether the scene has another clip by now than the one that they said it about. An older version of the app didn't write down which one that was.
const isAnother = (wish, file) => !!file && !!wish?.about && wish.about !== file;
// The clip from before they wanted something else in this scene, for whoever sees the new one and likes that one better after all: { about, was, then }, or null. One that had their yes comes
// first, also when they have tried several others since then. then: the scenes and the review with it, see asBefore.
export function clipBefore(project, job) {
  const mine = (job.wants.wishes ?? []).filter((w) => w.step === 'film' && w.by === 'person' && w.about && w.pick !== 'better');
  const wish = mine.findLast((w) => w.was) ?? mine.at(-1);
  const then = wish && currentClip(project, project.scenes.find((s) => s.id === job.wants.scene))?.file !== wish.about && asBefore(project, job.wants.scene, wish);
  return then ? { ...wish, then } : null;
}
// What a scene waits for that they have sent back, or null. Once they have changed it and have had it made again, that is over. file: its clip right now.
const waitsFor = (job, file) => {
  const wish = job?.step === 'film' && job.state === 'paused' && job.note !== OVER ? wishIn(job) : null;
  return !wish || wish.pick === 'better' || isAnother(wish, file) ? null : wish;
};
// The scene that waits because of what they wrote, as long as it is still the one that they saw, for the page of the film: { scene, text }, or null.
export function wishOf(project) {
  for (const job of project.direction ? jobsOf(project.id, "'scene'") : []) {
    const scene = project.scenes.find((s) => s.id === job.wants.scene);
    const file = scene && currentClip(project, scene)?.file;
    const wish = file && stateOf(project, scene).state !== 'kept' && waitsFor(job, file);
    if (wish) return { scene: scene.id, text: wish.text };
  }
  return null;
}
// Whether somebody has said yes to the scene of this job already, or chosen one of its two versions. It is only written down when the app has finished what it is at work on, and nothing is made again for it.
export const saidYes = (job) => !!(job.kind === 'scene' ? saidIn(job, 'scene-ok') : job.kind === 'along' ? saidIn(job, 'film-ok') : null);
// Whether a voice has said their lines, and they still have to listen to them, for the page of the film.
export const linesWait = (project) => !!project.direction && jobsOf(project.id, "'lines'").some((job) => job.state === 'asking');
// The scene whose question stands in the window of the Autopilot right now, for the page of the film: its id, or null.
export const askingOf = (project) => (project.direction ? jobsOf(project.id, "'scene'") : []).find((j) => j.state === 'asking' && j.step === 'scene-ok')?.wants.scene ?? null;
// Why no scene may be made yet, in one sentence, or null: the opening picture comes first, and then the way in which it moves, see src/composite/steps.js.
// When the video AI has taken the scenes over, somebody has decided that already.
export function whyNotYet(project) {
  const steps = stepsOf(project);
  if (!steps || steps.ready) return null;
  return steps.opening ? 'First it needs your choice in the movement test.' : 'First it needs your yes to the opening picture.';
}

// The moments in which they can say something in their film, [{ key, when, two }], or null once they have written a line, have recorded one, or have said that nobody speaks. Whoever only follows the
// bright buttons would never come by the box for them on the page of the film. And a line that comes later makes its scene longer, so that scene would have to be made and looked at once more.
function asksWords(project) {
  if (project.direction.words || project.scenes.some((s) => hasWords(s) || mediaOf(project, s.id).recording)) return null;
  const moments = momentsToSpeak(project).map(({ key, when, two }) => ({ key, when, ...(two && { two }) }));
  return moments.length ? moments : null;
}

// How far the film is, for the page: { project, title, name, why, scenes, next, comes, whole, joins, sounds, ends, voice, films, asksWords }. next: { scene, n, does } or null when it
// waits for a person. does: 'make' a scene, 'look' at one that is there already, let a 'voice' say the words, 'film' a scene with the video AI, with many for how
// many of them and minutes, or 'join' all of them. comes: { name, n } of the scene that has to be put together next, when every scene so far has its yes, see
// public/composite/stories.js. whole: whether it is being joined, or is joined already. joins: { state, why } of its job as long as that isn't over. sounds: { many, kinds }
// of the ones that the app has for a finished film by now, and that aren't in it, see soundsSince in src/inspect/index.js. ends: whether
// its last scene is there. Of a scene, sent: what somebody wrote when they sent it back. longer: that it has to be made again only because its words need more
// time. In a job and in joins, why: what this Mac has too little of right now, so that it doesn't go on. said: somebody has said yes to it already, and that is only
// written down when the app has finished what it is at work on. voice: who says the words, see linesOf() in lines.js, with
// the job in which that happens. films: how far the scenes are with the video AI, see filming() in along.js.
// but: the id of a job that doesn't count, because it is just coming to its end.
export function describeFilm(project = theFilm(), { but = null } = {}) {
  if (!project) return null;
  const jobs = jobsOf(project.id).filter((j) => j.id !== but);
  const scenes = scenesNow(project).map((s) => {
    const job = jobs.find((j) => j.wants.scene === s.scene) ?? null;
    const sent = s.state === 'kept' ? null : waitsFor(job, s.file);
    const longer = s.state === 'changed' && onlyForWords(project, project.scenes.find((x) => x.id === s.scene));
    return { ...s, url: s.file && `/files/${project.id}/media/${s.file}`, job: job && { id: job.id, state: job.state, why: whyItWaits(job), ...(saidYes(job) && { said: true }) }, sent: sent && sent.text, ...(longer && { longer }) };
  });
  const [why, ends, voice] = [whyNotYet(project), hasItsEnd(project), linesOf(project)];
  const comes = scenes.length ? comesNext(project, scenes.some((s) => s.state !== 'kept')) : null;
  const films = filmsOf(project);
  const next = nextOf(project, scenes, jobs, films, voice);
  // About how long the video AI takes for it, in minutes, or null as long as nobody can know that on this Mac.
  if (next?.does === 'film') next.minutes = alongMinutes(project, next.many > 1 ? films.open.map((n) => project.scenes[n - 1]) : [project.scenes[next.n - 1]]);
  const whole = isWhole(project, voice);
  // A film that is there already can be joined once more, with new sounds. And when they have changed something while the app still looks at it, nothing is being joined.
  const [joining, speaking] = [jobs.find(isJoining), jobs.find((j) => j.kind === 'lines')];
  return {
    project: project.id, title: project.title, name: DIRECTIONS[project.direction.id].name, why, scenes, better: why ? null : whatIsBetter(scenes), next, comes: comes && { name: comes.name, n: comes.n }, whole: whole || !!joining, joins: joining ? { state: joining.state, why: whyItWaits(joining) } : null,
    sounds: whole && !joining ? soundsSince(project, filmIn(project)) : null,
    ends, voice: voice && { ...voice, job: speaking ? { id: speaking.id, state: speaking.state, why: whyItWaits(speaking), error: speaking.error } : null }, films, asksWords: why || whole ? null : asksWords(project),
  };
}
// The same for a page. When something in there breaks, the window still opens, and it leads into the film.
const LOST = 'The app can\'t tell right now how far it is. Everything that you have made is still there.';
export function filmForPage() {
  const project = theFilm();
  const { id, title } = project ?? {};
  return anyway('How far the film is', () => describeFilm(project), () => ({ project: id, title, name: null, why: LOST, scenes: [], better: null, next: null, comes: null, whole: false, joins: null, sounds: null, ends: false, voice: null, films: null, asksWords: null }));
}
// The scene that has to be put together next: { name, n }, or null. open: whether one that is there still waits for a yes.
export const comesNext = (project, open) => (open || whyNotYet(project) || hasItsEnd(project) ? null : whatIsNext(project));
// What is said when every scene so far has its yes, and the film isn't over yet.
export const soFar = (comes) => `Every scene so far has your yes. ${comes ? `The next one is "${comes.name}". It` : 'The next one'} has to be put together first.`;
const AT_IT = ['working', 'waiting', 'asking'];
function nextOf(project, scenes, jobs, films, voice) {
  if (whyNotYet(project) || !scenes.length || jobs.some((j) => isJoining(j) || (j.kind === 'lines' && AT_IT.includes(j.state)))) return null;
  const at = scenes.find((s) => s.state !== 'kept');
  if (!at) {
    if (!hasItsEnd(project) || films?.busy) return null;
    // The voice comes before the video AI: when a line takes longer than its scene, that scene is made again, and only then it is worth filming it.
    if (voice?.open.length) return { scene: null, n: null, does: 'voice' };
    return isJoined(project) ? null : filmsNext(films) ?? { scene: null, n: null, does: 'join' };
  }
  // A scene that is at work or waits for an answer comes first. One that somebody sent back waits until it was changed.
  if (at.job && at.job.state !== 'paused' && at.job.state !== 'failed') return null;
  if (at.sent !== null && at.state === 'look') return null;
  return { scene: at.scene, n: at.n, does: at.state === 'look' ? 'look' : 'make' };
}
// One scene is filmed first, so that they see what comes out of it before this Mac works on it for hours. When they like it better than what the app has drawn,
// all the others follow. When they don't, the film is joined as it is.
function filmsNext(films) {
  if (!films?.open.length || (films.took.drawn && !films.took.film)) return null;
  const one = films.scenes.find((s) => s.n === films.open[0]);
  return { scene: one.scene, n: one.n, does: 'film', many: films.took.film ? films.open.length : 1 };
}
const JOINS = ['whole', 'film']; // the steps until the film is there, see below. After them the same job looks at it, and may wait long for the room that an AI model needs.
const isJoining = (job) => job.kind === 'joined' && (!job.step || JOINS.includes(job.step));
const filmIn = (project) => (project.exports ?? []).find((x) => x.film && !x.preview);
// It can also be joined from the check scene by scene, after a line was said once more there. They choose between the two takes of that line when the film is there already.
const isJoined = (project) => { const film = filmIn(project); return !!film && project.scenes.every((s) => currentClip(project, s) && stateOf(project, s).state === 'kept') && film.scenes === filesIn(project); };
// Whether that film is all of it, as it is now. As soon as somebody changes a scene or writes another line, it isn't.
export const isWhole = (project, voice = linesOf(project)) => isJoined(project) && !voice?.open.length;
// Whether there is no use any more in looking at the film that a piece of work has joined: something in it was changed meanwhile, or it was joined once more. The next one gets its own look.
const isOver = (project, file) => !isWhole(project) || (!!file && filmIn(project).file !== file);

// ---------- One scene ----------
const film = {
  id: 'film', name: 'Make the scene', says: 'Making the scene',
  async does(me) {
    const said = me.sentBack();
    if (said) me.heard();
    const [project, scene] = [projectOf(me), sceneOf(me)];
    const there = currentClip(project, scene);
    // The same scene once more would look the same, so after a no it has to be another one first. Unless they have pressed what is different: it may look like an earlier one again.
    // Or the app draws something in it better now, and they want that.
    const better = said?.pick === 'better' && !!olderIn(project, scene, there);
    if (said && !['changed', 'better'].includes(said.pick) && there && !isAnother(said, there.file)) me.pause(`You wanted something else in scene ${numberOf(project, scene.id)}${said.text ? `: "${said.text}"` : ''}. Change it in the scene, and then press "Go on".`);
    if (better || !there) await me.run(project.id, { kind: 'clip', sceneId: scene.id, ...(better && { anew: true }) });
    const made = currentClip(projectOf(me), sceneOf(me));
    if (made) return { file: made.file };
    if (JSON.stringify(sceneOf(me).composite) !== JSON.stringify(scene.composite)) return me.back('film', 'The scene was changed while it was being made');
    throw new Error('No clip came out of it that fits the scene.');
  },
};
const look = {
  id: 'look', name: 'Lay it next to your pictures', says: 'Comparing it with your own pictures',
  async does(me) {
    const { id } = projectOf(me);
    const clip = currentClip(projectOf(me), sceneOf(me));
    if (!clip) return me.back('film', 'The scene was changed meanwhile');
    if (!clip.beside) await me.think(`Comparing scene ${numberOf(projectOf(me), me.job.wants.scene)} with your pictures`, (run) => checkScene(store.getProject(id), me.job.wants.scene, { onChild: (child) => { run.kill = () => child.kill('SIGKILL'); if (run.stopping) run.kill(); } }), { alone: false });
    // A scene alone doesn't say how it follows the one before it, and its words come in only when the scenes are joined. So whoever is asked can see it that way too.
    const scene = sceneOf(me);
    const [said, later] = [currentSpeech(projectOf(me), scene), numberOf(projectOf(me), scene.id) > 1];
    const joined = said || later ? await me.think('Putting your film together as far as it is', async (run) => {
      const now = store.getProject(id);
      const join = (says, how) => { me.say(says); return joinUpTo(run, now, scene.id, how); };
      try {
        return { alone: said && await join('Putting your words into it', { alone: true }), upTo: later ? await join('Putting your film together up to this scene') : null };
      } catch (err) {
        me.check();
        if (run.stopping) throw err;
        console.error(`Only the scene alone is shown: ${err.message}`);
        return {};
      }
    }, { alone: false }) : {};
    return { file: currentClip(projectOf(me), sceneOf(me))?.file ?? null, ...joined };
  },
};
const sceneOk = {
  id: 'scene-ok', name: 'Your OK for the scene', back: 'film', always: true, about: (gave) => gave('look')?.file,
  told: ({ yes, pick, said }) => (yes ? (pick === 'before' ? 'You took the one from before back.' : 'Your OK: the scene.') : pick === 'better' ? 'You want it the way the app draws it now.' : pick ? `You want it another way: "${said}"` : `You sent it back.${said ? ` You wrote: "${said}"` : ''}`),
  asks(me) {
    const project = projectOf(me);
    const { n, rows } = scenesNow(project).find((s) => s.scene === me.job.wants.scene);
    const found = rows.filter((r) => r.state === 'found').length;
    const scene = sceneOf(me);
    const { text, after } = wishIn(me.job) ?? {}; // whoever wanted something else looks for exactly that
    const wish = [after, text].filter(Boolean).join('", and then "');
    // Whoever has written something for it would wait for it, and think that it is missing. And whoever sees a scene once more only for its words wants to know that.
    const words = !hasWords(scene) || linesOf(project)?.out ? '' : !currentSpeech(project, scene) ? ' Your words can\'t be heard in it yet: they get their voice when every scene has your yes.' : me.gave('look')?.alone && !wish ? ' Your words can be heard in it now.' : '';
    return `Scene ${n} is made${mediaOf(project, scene.id).clips.length > 1 ? ' again' : ''}.${wish ? ` Last time you said: "${wish}".` : ''} ${found ? `The app has found ${found === 1 ? 'one thing' : `${found} things`} to look at.` : 'The app has found nothing wrong with it.'}${words} Only you can say whether it is right.`;
  },
};
const keep = {
  id: 'keep', name: 'Keep it', says: 'Writing your yes down',
  does(me) {
    const [project, scene] = [projectOf(me), sceneOf(me)];
    if (me.gave('scene-ok')?.by !== 'person') throw me.final('Only you can say yes to a scene.');
    // The yes is for the clip that they saw, or for the one from before.
    const { pick } = me.gave('scene-ok');
    const before = pick === 'before' ? clipBefore(project, me.job) : null;
    if (pick === 'before' && !before) return me.back('look', 'The one from before can\'t come back any more');
    if (before) Object.assign(project, before.then);
    else if (stateOf(project, scene).files.clip !== me.gave('look').file) return me.back('film', 'The scene was changed after you looked at it');
    const now = project.scenes.find((s) => s.id === scene.id);
    const isKept = stateOf(project, now).state === 'kept';
    if (!isKept) say(project, now, { state: 'kept' });
    if (before || !isKept) store.saveProject(project);
    if (before) looksAtIt(project);
    me.set({ result: { scene: scene.id, n: numberOf(project, scene.id) } });
    // Whoever wants the next one right away has pressed that button. When it isn't there yet, it is put together first, the same way as on the page of the film.
    // Nobody has said yes to that one by it: they see it as soon as it is made.
    const goes = pick === 'next';
    if (goes && comesNext(project, scenesNow(project).some((s) => s.state !== 'kept'))) { putNext(project); store.saveProject(project); }
    const next = goes && nextJobOf(store.getProject(project.id));
    if (next) addJob(next);
    return { kept: true };
  },
};
register('scene', { name: 'A scene of your film', light: true, steps: [film, look, sceneOk, keep] });

// ---------- Its words ----------
// Begun only by a person, who has read whose voice it is and what it takes, see lines.js. All lines that nobody has said yet are said in one go, so that the feeling
// runs through. Then they hear every one of them, and can have one said once more, in another way.
const speak = {
  id: 'speak', name: 'Say your lines', says: 'Saying your lines',
  async does(me) {
    const said = me.sentBack();
    const all = linesOf(projectOf(me));
    if (!said && all && !all.open.length) return { by: all.by }; // they only want to hear them once more
    const had = projectOf(me).options.voice;
    const project = chooseVoice(projectOf(me), said ? { again: said.scenes, how: said.text } : {});
    if (said) me.heard();
    me.set({ wants: { ...me.job.wants, asked: project.options.voice } }); // whose voice it was, see answeredElsewhere()
    try { await me.run(project.id, { kind: 'voice', chosen: true }); } catch (err) { if (!had) letGo(projectOf(me)); throw err; }
    return { by: linesOf(projectOf(me))?.by ?? null };
  },
};
// What stands above the lines while somebody listens to them. It goes by what is in the film now, because they may take another one that was said before.
function aboutLines(project, job) {
  const { lines, by } = linesOf(project);
  const longer = describeFilm(project, { but: job }).scenes.filter((s) => s.longer).map((s) => s.n);
  const [one, scenes] = [longer.length === 1, longer.length > 1 ? `${longer.slice(0, -1).join(', ')} and ${longer.at(-1)}` : longer[0]];
  return `${by} has said ${lines.length === 1 ? 'your line. Listen to it.' : `your ${lines.length} lines. Listen to them.`}${longer.length ? ` In scene${one ? '' : 's'} ${scenes} the words need more time than there was, so ${one ? 'that scene is made again, and you see it' : 'these scenes are made again, and you see them'} once more. ${longer.length < project.scenes.length ? 'The others stay as you said yes to them.' : ''}` : ''}`.trim();
}
// A line was said several times, and they take one of them. It is in the film from now on, and takes no credits. When their scenes were joined with another one, they are joined again after their
// yes to the lines.
export function takeLine(scene, file) {
  const project = theFilm();
  if (!project || !useTake(project, scene, file)) throw fail('This one is not there any more.', 404);
  store.saveProject(project);
  for (const { id } of all("SELECT id FROM jobs WHERE kind = 'lines' AND project = ? AND state = 'asking' AND step = 'lines-ok'", project.id)) edit('jobs', id, { note: aboutLines(project, id) });
}
const linesOk = {
  id: 'lines-ok', name: 'Your OK for the voice', back: 'speak', always: true, skip: (me) => !linesOf(projectOf(me)),
  told: ({ yes }) => (yes ? 'You like how your lines sound.' : 'You want to hear a line in another way.'),
  asks: (me) => aboutLines(projectOf(me), me.job.id),
};
const heard = {
  id: 'heard', name: 'Go on with the film', says: 'Writing your yes down',
  does(me) {
    const next = me.gave('lines-ok')?.pick === 'next' && nextJobOf(projectOf(me), { but: me.job.id });
    if (next) addJob(next); else looksAtIt(projectOf(me));
    return { next: next ? next.kind : null };
  },
};
register('lines', { name: 'The lines of your film', light: true, steps: [speak, linesOk, heard] });

// ---------- All of them ----------
// The same as for every other video that is finished, only that nothing is thought up, written or painted. What was joined is written down, so the page
// knows when a scene has changed since then.
const whole = {
  id: 'whole', name: 'Look at the scenes', says: 'Looking whether every scene has your yes',
  does(me) {
    const project = projectOf(me);
    const open = scenesNow(project).filter((s) => s.state !== 'kept').map((s) => s.n);
    if (open.length) throw me.final(`Scene ${open[0]} has no yes from you yet. The film is joined when every scene has one.`);
    const unsaid = linesOf(project)?.open ?? [];
    if (unsaid.length) throw me.final(`Nobody has said your words in scene ${unsaid[0]} yet. The film is joined when somebody has, or when you leave them out.`);
    return { scenes: project.scenes.length };
  },
};
const joined = {
  id: 'joined', name: 'Remember it', says: 'Writing down what the film is made of',
  does(me) {
    const project = projectOf(me);
    const made = filmIn(project);
    made.scenes ??= filesIn(project); // written down with the film itself, so whatever was changed while it was being joined isn't in it, see addFilm() in src/runs.js
    store.saveProject(project);
    return { file: made.file };
  },
};
const of = (id) => MAKING.find((s) => s.id === id);
// Only the look at the whole film may take an AI model. Everything before it puts files together, and nothing in such a film is repaired without its person, so the steps after it only write down what was seen.
const LOOKS = ['inspect', 'repair', 'compare', 'finish'].map(of).map((step) => ({ ...step, skip: (me) => isOver(projectOf(me), me.gave('joined')?.file) || !!step.skip?.(me) }));
register('joined', { name: 'Your whole film', light: ['whole', 'film', 'joined', 'repair', 'compare', 'finish'], looks: ['inspect'], steps: [whole, { ...of('film'), name: 'Join the scenes', says: 'Joining the scenes' }, joined, ...LOOKS] });
// The film is finished again as it was, because they took the scene from before back, or the take of a line that is in it. The app may have left the look at it out by then.
function looksAtIt(project) {
  if (!isWhole(project) || jobsOf(project.id, "'joined', 'inspect'").length || one('SELECT 1 FROM inspections WHERE project = ? AND file = ?', project.id, filmIn(project).file)) return;
  addJob({ kind: 'inspect', title: `Check: ${project.title}`, project: project.id, wants: { file: null } });
}

// ---------- What a person orders, and what is begun by itself ----------
const jobFor = (project, { scene, n, does }) => (does === 'voice' ? { kind: 'lines', title: `The lines of ${project.title}`, project: project.id, wants: { voice: true } } : does === 'join' ? { kind: 'joined', title: project.title, project: project.id, wants: { idea: project.idea || project.title } }
  : does === 'film' ? { kind: 'along', title: `Scene ${n} of ${project.title}, filmed`, project: project.id, wants: { scene } } : { kind: 'scene', title: `Scene ${n} of ${project.title}`, project: project.id, wants: { scene } });
// The next step of the film as a job for the Autopilot: { kind, title, project, wants }, or null when it waits for a person. Something that rests already is
// only taken up again by them. Who says their lines, and whether the video AI films their scenes, is theirs to say.
const THEIRS = ['voice', 'film'];
export function nextJobOf(project, how) {
  const { next, scenes } = describeFilm(project, how);
  return next && !THEIRS.includes(next.does) && !scenes.find((s) => s.scene === next.scene)?.job ? jobFor(project, next) : null;
}
// Whether nothing is left but joining the scenes, as soon as the last of them has its yes. Otherwise they have something to say before that.
export function onlyJoins(project) {
  if (!hasItsEnd(project) || linesOf(project)?.open.length) return false;
  const took = project.scenes.map((s) => tookOf(project, s));
  const drawn = took.some((t) => t === 'drawn' || t === 'astray');
  return (drawn && !took.includes('film')) || project.scenes.every((s, i) => ['film', 'drawn', 'astray'].includes(took[i]) || whyNotAlong(project, s));
}
// Whoever is still changing a scene doesn't want to have it made with every change. So nothing begins by itself before the scenes have stayed the same for a
// while.
export const QUIET = 5; // minutes
let same = { key: '', since: 0 };
export function isSettled(project) {
  const key = JSON.stringify(project.scenes.map((s) => [s.id, s.composite, s.narration]));
  if (key !== same.key) same = { key, since: Date.now() };
  return Date.now() - same.since >= QUIET * minute();
}
// Somebody presses the button of the next scene, or the one of a certain scene. film: the scene that the video AI shall film, or 'all' for every one that is
// left. join: the film is joined as it is, also when scenes could still be filmed, and once more when the app has new sounds for it. voice: the voice that the page
// has named says their lines. hear: they hear what was said once more, and can have one of the lines said in another way. That alone takes no credits. silent: the film is made without
// them, and false takes that back. A job that waits for it already goes on. Gives null when they have to say first who speaks, or whether the video AI films their scenes, and nothing is begun then.
export async function makeNext({ scene = null, film = null, join = false, voice = false, hear = false, silent = null } = {}) {
  const project = theFilm();
  if (!project) throw fail('There is no film with a direction yet.', 409);
  const why = whyNotYet(project);
  if (why) throw fail(why, 409);
  if ([scene, film !== 'all' && film].some((id) => id && !numberOf(project, id))) throw fail('This scene is not there any more.', 404);
  if (film) return haveFilmed(project, film);
  const now = describeFilm(project);
  if (silent === false) {
    if (!now.voice?.out) throw fail('Nobody has left your words out.', 409);
    saysAgain(project);
    return null;
  }
  if (hear) {
    if (!now.voice || now.voice.open.length) throw fail(now.voice ? 'Somebody has to say your words first.' : 'Nobody says anything in this film.', 409);
    return begin(project, { scene: null, n: null, does: 'voice' });
  }
  if (voice || silent) {
    if (now.next?.does !== 'voice') throw fail('There is nothing that a voice has to say right now.', 409);
    if (voice && now.voice.why) throw fail(`${now.voice.by} can't speak now, because ${now.voice.why}.`, 409);
    if (voice) return begin(project, now.next);
    for (const { id } of jobsOf(project.id, "'lines'")) stopJob(id);
    const { next } = describeFilm(saysNothing(project));
    return next?.does === 'join' ? begin(project, next) : null;
  }
  const next = scene ? { scene, n: numberOf(project, scene), does: 'make' } : join && (now.next?.does === 'film' || now.sounds) ? { scene: null, n: null, does: 'join' } : now.next;
  if (!next && (now.voice?.job || now.joins)) return null; // that waits for them already or is at work, and the window that opens now shows it
  if (!next) throw fail(now.scenes.some((s) => s.state !== 'kept') ? 'A scene waits for you already.' : now.films?.busy ? 'The video AI is still at work on a scene, or a scene waits for your choice.' : now.ends ? 'Every scene has your yes, and the film is joined.' : soFar(now.comes), 409);
  return THEIRS.includes(next.does) ? null : begin(project, next);
}
function begin(project, next) {
  const wants = jobFor(project, next);
  // One that has joined the film already and only looks at it is not the one that joins it again.
  const there = jobsOf(project.id, `'${wants.kind}'`).find((j) => j.wants.scene === wants.wants.scene && (j.kind !== 'joined' || isJoining(j)));
  if (!there) return addJob(wants);
  if (there.state !== 'asking') goOn(there.id);
  return there.id;
}
// A scene has another clip now that somebody has picked in the AI Lab, see src/lab/film.js. It is laid next to their pictures, and then they are asked about this one.
export function showsAnother(project, scene) {
  if (whyNotYet(project)) return;
  const job = jobsOf(project.id, "'scene'").find((j) => j.wants.scene === scene);
  if (job?.state === 'asking') asksAnew(job.id, 'look'); else begin(project, { scene, n: numberOf(project, scene), does: 'look' });
}
// Somebody has pressed what the app shall change in a scene, see src/lab/otherwise.js. It is another one now, so it is made again, and then they are asked about that one.
// before: { about, was }, the clip that it had until then, and the yes to it if there was one.
export function makesAgain(project, scene, says, before = {}) {
  const job = jobsOf(project.id, "'scene'").find((j) => j.wants.scene === scene);
  if (job?.state === 'asking') { answer(job.id, { yes: false, words: says, pick: 'changed' }); return; }
  // They have written something first, and found this on the page of the scene. The next question tells both.
  const after = waitsFor(job, currentClip(project, project.scenes.find((s) => s.id === scene))?.file)?.text;
  const id = begin(project, { scene, n: numberOf(project, scene), does: 'make' });
  const { wants } = one('SELECT * FROM jobs WHERE id = ?', id);
  edit('jobs', id, { wants: { ...wants, wishes: [...(wants.wishes ?? []), { step: 'film', text: says, by: 'person', pick: 'changed', ...before, ...(after && { after }) }] } });
  note(sceneOk.told({ pick: 'changed', said: says }), { job: id });
}
// The app draws something better now than when it made these scenes, see olderIn() in src/composite/film.js, and somebody wants that. All of them are made once more, the first
// one first, because the next one begins where it ends. Everything in them stays as it is, and then they are asked about each of them, also when they had said yes to it before.
export function makeBetter() {
  const project = theFilm();
  const why = project ? whyNotYet(project) : 'There is no film with a direction yet.';
  if (why) throw fail(why, 409);
  const old = scenesNow(project).filter((s) => s.older);
  if (!old.length) throw fail('Every scene is made the way the app draws it now.', 409);
  const jobs = old.map(({ scene, n }) => {
    const job = jobsOf(project.id, "'scene'").find((j) => j.wants.scene === scene);
    // That one is being made right now, or it waits for just this already, because somebody has pressed twice.
    if (job?.state === 'working' || (job?.state === 'waiting' && wishIn(job)?.pick === 'better')) return null;
    if (job?.state === 'asking') { answer(job.id, { yes: false, pick: 'better' }); return job.id; }
    const id = begin(project, { scene, n, does: 'make' });
    const { wants } = one('SELECT * FROM jobs WHERE id = ?', id);
    edit('jobs', id, { wants: { ...wants, wishes: [...(wants.wishes ?? []), { step: 'film', text: '', by: 'person', pick: 'better' }] } });
    note(sceneOk.told({ pick: 'better' }), { job: id });
    return id;
  }).filter(Boolean);
  // Whatever is begun comes first in the queue, see nextJob(). All of these are made from their beginning, so none of them is begun, or the second scene would come before the first.
  for (const id of jobs.reverse()) { edit('jobs', id, { began: null }); jobFirst(id); }
}
async function haveFilmed(project, which) {
  const { open } = filmsOf(project) ?? { open: [] };
  const scenes = which === 'all' ? open.map((n) => project.scenes[n - 1]) : project.scenes.filter((s) => s.id === which);
  const why = (which === 'all' ? null : whyNotFilmed(project, scenes[0])) ?? (scenes.length ? await lacksToFilm() : 'There is no scene left that the video AI could film.');
  if (why) throw fail(why, 409);
  return scenes.map((s) => begin(project, { scene: s.id, n: numberOf(project, s.id), does: 'film' }))[0];
}
// What became of a scene on the page of the film while its job waits for an answer, or rests until something is changed or tried again.
function sceneElsewhere(job) {
  const [video, asks] = [store.getProject(job.project ?? ''), job.state === 'asking'];
  if (!video) return;
  const scene = video.scenes.find((s) => s.id === job.wants.scene);
  if (!scene) { stopJob(job.id); return; }
  // Before it is made, it can only wait for a yes to its first picture. Whoever changes the scene meanwhile has made that picture an old one.
  if (asks && job.step === 'film') { if (!asksOf(video).length) asksNoMore(job.id); return; }
  const file = currentClip(video, scene)?.file;
  // Their yes counts for the clip that they saw there, also when it is another one than here. A yes from before this job was ordered is the one to the version that is made again.
  if (file && stateOf(video, scene).state === 'kept') {
    if (!asks && video.review[scene.id].at <= job.made) return;
    note(sceneOk.told({ yes: true }), { job: job.id });
    closeJob(job.id, { scene: scene.id, n: numberOf(video, scene.id) });
    return;
  }
  // It was changed, so the clip in the question is an old one. It isn't made again by itself, because whoever is still changing it doesn't want that with every change.
  if (asks && !file) { asksNoMore(job.id, 'film'); return; }
  // It was made again there. What has made it still looks at it for a moment, and after an emergency stop nothing goes on by itself.
  const [wish, seen] = [wishIn(job), asks && one("SELECT gave FROM steps WHERE job = ? AND name = 'look'", job.id)?.gave?.file];
  const made = asks ? !!seen && file !== seen : job.step === 'film' && !!file && (job.note === OVER || (wish?.pick !== 'better' && (job.state === 'failed' || isAnother(wish, file))));
  if (made && !activeRun(video.id) && !emergency()) asksAnew(job.id, asks ? 'look' : 'film');
}
// Somebody has said yes to a scene somewhere else, in its review or on the page of the film, or has changed it instead of answering. Then nobody has to be asked for it again,
// or they are asked about the one that is there now.
export function answeredElsewhere() {
  if (!isThere()) return;
  // One question of which that can't be told stays open, and the others don't have to wait for it.
  const each = (rows, work) => { for (const row of rows) anyway('Whether a question is answered already', () => work(row)); };
  each(all("SELECT * FROM jobs WHERE kind = 'scene' AND state IN ('asking', 'paused', 'failed')"), sceneElsewhere);
  // When there are no words left in the film, nobody has to listen to them. And when saying them has stopped, that is over as soon as every line has a voice in another way, or as soon as
  // somebody else is to say them than the voice that could not.
  each(all("SELECT id, project, step, state, wants FROM jobs WHERE kind = 'lines' AND state IN ('asking', 'paused', 'failed')"), ({ id, project, step, state, wants }) => {
    const video = store.getProject(project ?? '');
    const another = () => state === 'failed' && !!wants.asked && wants.asked !== voiceOf(video);
    if (state === 'asking' ? !video?.scenes.some(hasWords) : video && step !== 'lines-ok' && (!linesOf(video)?.open.length || another())) stopJob(id);
  });
  // The scenes were to be joined, and that has stopped. Since then one of them was changed, or has new words. So that comes first, and there is nothing to join yet. And whatever still waits for
  // its look at a film that is another one by now has nothing to do any more.
  each(all("SELECT id, project, kind, state, step FROM jobs WHERE kind = 'joined' AND state IN ('waiting', 'paused', 'failed')"), (job) => {
    const video = store.getProject(job.project ?? '');
    if (!video) return;
    if (!isJoining(job)) { if (isOver(video, one("SELECT gave FROM steps WHERE job = ? AND name = 'joined'", job.id)?.gave?.file)) closeJob(job.id, null); } else if (job.state !== 'waiting' && (scenesNow(video).some((s) => s.state !== 'kept') || linesOf(video)?.open.length)) stopJob(job.id);
  });
  // The same for a film of the video AI that somebody has taken in the review. When the scene is another one by now, there is nothing left to choose.
  each(all("SELECT id, project, wants FROM jobs WHERE kind = 'along' AND state = 'asking'"), ({ id, project, wants }) => {
    const video = store.getProject(project ?? '');
    const scene = video?.scenes.find((s) => s.id === wants.scene);
    const seen = one("SELECT gave FROM steps WHERE job = ? AND name = 'film'", id)?.gave?.file;
    if (!scene || filmToSee(video, scene)?.file !== seen) stopJob(id);
    else if (stateOf(video, scene).state === 'kept' && currentClip(video, scene)?.file === seen) answer(id, { yes: true, pick: 'film' });
  });
}
