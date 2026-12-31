// A scene that somebody has said yes to, filmed by the video AI in the way that they chose in the movement test, see src/animate/along.js:
//
//   film      the video AI films the place and the viewer's own body along the app's drawing, and their files are laid over that film as they are
//   look      it is laid next to their own pictures, and next to the film that it goes on from
//   film-ok   they see it beside the app's own drawing and take one of the two. In every mode, because nobody else can say which one is better
//   keep      what they took is the clip of the scene from now on, with their yes
//
// Their yes to the scene came before that, so what happens in it is no question here any more. Only a person begins this: it takes this Mac many minutes, and it
// decides what their film looks like. As long as a scene waits for its answer the next ones are filmed all the same, and each goes on from the film before it.
import { drawnClip, filmToSee, saidOf, sayWhich, tookOf, triesOf, whyNotAlong } from '../animate/along.js';
import { lacksForAi } from '../animate/index.js';
import { stepsOf } from '../composite/steps.js';
import { checkScene } from '../inspect/scene.js';
import { chooseVersion } from '../media.js';
import { VERSIONS } from '../motion-test.js';
import { say, stateOf } from '../review.js';
import * as store from '../storage.js';
import { TRIES } from '../tries.js';
import { register, saidIn, whyItWaits } from './engine.js';
import { projectOf } from './making.js';

export const sceneOf = (me) => projectOf(me).scenes.find((s) => s.id === me.job.wants.scene) ?? (() => { throw me.final('This scene is not there any more.'); })();
export const numberOf = (project, id) => project.scenes.findIndex((s) => s.id === id) + 1;

// Why this scene can't be filmed now, in one sentence, or null.
export const whyNotFilmed = (project, scene) => (stateOf(project, scene).state !== 'kept' ? `Scene ${numberOf(project, scene.id)} needs your yes first, the way the app draws it.` : whyNotAlong(project, scene));
// What is missing on this Mac for it, in one sentence, or null.
export async function lacksToFilm() { const lacks = await lacksForAi(); return lacks.length ? `The video AI can't work yet. Missing on this Mac: ${lacks.join(', ')}.` : null; }

const film = {
  id: 'film', name: 'Film it', says: 'The video AI films the scene',
  async does(me) {
    const [project, scene] = [projectOf(me), sceneOf(me)];
    const said = saidOf(project, scene);
    if (me.sentBack()) { // they want to see another one, also when the app is closed in the middle of that
      sayWhich(project, scene, 'again', filmToSee(project, scene)?.file ?? said?.file ?? null);
      store.saveProject(project);
      me.heard();
    } else if (said?.what === 'astray') { delete project.along[scene.id]; store.saveProject(project); }
    const why = whyNotFilmed(project, scene) ?? (filmToSee(project, scene) ? null : await lacksToFilm());
    if (why) throw me.final(why);
    const now = () => { const p = projectOf(me); return [p, sceneOf(me)]; };
    if (!filmToSee(...now())) {
      try { await me.run(project.id, { kind: 'along', sceneId: scene.id }); } catch (err) {
        if (!err.failed || saidOf(...now())?.what !== 'astray') throw err;
        me.note(err.message, { level: 'warn' }); // there is nothing to choose from, and the scene stays as it is
        return { file: null };
      }
    }
    const made = filmToSee(...now());
    if (!made) throw me.final('The scene was changed while it was being filmed, so the film doesn\'t fit it any more.');
    return { file: made.file };
  },
};
const nothing = (me) => !me.gave('film')?.file;
const look = {
  id: 'look', name: 'Lay it next to your pictures', says: 'Comparing the film with your own pictures', skip: nothing,
  async does(me) {
    const { file } = me.gave('film');
    const [project, scene] = [projectOf(me), sceneOf(me)];
    if (filmToSee(project, scene)?.file !== file) return me.back('film', 'The scene was changed meanwhile');
    if (!filmToSee(project, scene).beside) await me.think(`Comparing the film of scene ${numberOf(project, scene.id)} with your pictures`, (run) => checkScene(store.getProject(project.id), scene.id, { file, onChild: (child) => { run.kill = () => child.kill('SIGKILL'); if (run.stopping) run.kill(); } }), { alone: false });
    return { file };
  },
};
const filmOk = {
  id: 'film-ok', name: 'Your choice', back: 'film', always: true, skip: nothing, told: ({ yes, pick }) => (!yes ? 'You want to see another film of it.' : pick === 'film' ? 'You took the film of the video AI.' : 'You took the app\'s own drawing.'),
  asks: (me) => `Scene ${numberOf(projectOf(me), me.job.wants.scene)} is filmed. Both show the same, with your files as they are. Take the one you like better.`,
};
const keep = {
  id: 'keep', name: 'Take it', says: 'Writing your choice down', skip: nothing,
  does(me) {
    const [project, scene] = [projectOf(me), sceneOf(me)];
    const said = me.gave('film-ok');
    if (said?.by !== 'person') throw me.final('Only you can choose between the two.');
    const { file } = me.gave('film');
    const drawn = drawnClip(project, scene);
    if (!drawn || filmToSee(project, scene)?.file !== file) throw me.final('The scene was changed after you looked at it, so neither of the two fits it any more.');
    const what = said.pick === 'film' ? 'film' : 'drawn';
    chooseVersion(project, scene, 'clip', what === 'film' ? file : drawn.file);
    say(project, scene, { state: 'kept' });
    sayWhich(project, scene, what, file);
    store.saveProject(project);
    me.set({ result: { scene: scene.id, n: numberOf(project, scene.id), took: what } });
    return { kept: what };
  },
};
// Only filming needs the video AI. What comes after it needs little room, see whyWait in guard.js.
register('along', { name: 'A scene of your film, filmed by the video AI', light: ['look', 'film-ok', 'keep'], steps: [film, look, filmOk, keep] });

// ---------- For the page ----------
const BUSY = ['working', 'waiting', 'asking'];
// How far the scenes of a film are with it: null as long as no way is chosen, otherwise { letter, why, scenes, open, busy, took }. jobs: the ones of this kind that
// are not over yet. scenes: of each { scene, n, state, job, why }, where state is null as long as nothing is to be said about it, or 'open', 'film', 'drawn',
// 'astray', or what its job does, and why is what this Mac has too little of when that job doesn't go on. said: what they have chosen already, 'film' or 'drawn', until that is written down. open: the numbers of those that could be filmed now. took: how often somebody has taken a film so far, and how often the app's own
// drawing. why: why none of them can be filmed, in one sentence, when that is so.
export function filming(project, jobs) {
  const way = stepsOf(project)?.movement;
  if (!way) return null;
  const whys = [];
  const scenes = project.scenes.map((scene, i) => {
    const job = jobs.find((j) => j.wants.scene === scene.id) ?? null;
    const took = tookOf(project, scene);
    const why = whyNotFilmed(project, scene);
    if (why && stateOf(project, scene).state === 'kept') whys.push(why);
    const state = job ? job.state : took === 'film' ? 'film' : why ? null : took && took !== 'again' ? took : 'open';
    const chosen = job && saidIn(job, 'film-ok');
    return { scene: scene.id, n: i + 1, state, job: job?.id ?? null, why: job && !chosen ? whyItWaits(job) : null, ...(chosen && { said: chosen.pick === 'film' ? 'film' : 'drawn' }) };
  });
  const many = (what) => scenes.filter((s) => s.state === what).length;
  const open = scenes.filter((s) => ['open', 'paused', 'failed'].includes(s.state)).map((s) => s.n);
  return { letter: VERSIONS[way].letter, why: whys.length === scenes.length ? whys[0] : null, scenes, open, busy: scenes.some((s) => BUSY.includes(s.state)), took: { film: many('film'), drawn: many('drawn') + many('astray') } };
}
// Whether somebody can have a scene filmed once more: three times at most.
export const canAgain = (project, scene) => triesOf(project, scene) < TRIES;
