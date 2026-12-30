// A scene that somebody put together from their own files, filmed by the video AI: between the pictures that the scene gives, or only after its first one,
// see src/animate. It becomes a video of its own, so theirs stays as it is. Only a person starts this, and the page says before how long it takes. The AI Lab
// lays all the ways next to each other, and this makes only the one that somebody wants.
import { lacksForAi, letTheAi, WAYS, whyNotByAi } from '../animate/index.js';
import { copyOf } from '../lab/copies.js';
import { needsSpeech } from '../media.js';
import { roughMinutes } from '../runs.js';
import * as store from '../storage.js';
import { all } from './db.js';
import { addJob, register } from './engine.js';
import { MAKING, projectOf } from './making.js';
import { OWN, putPictures } from './own.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
// The first one is the better one to begin with: whoever is in it ends up where the scene says.
const BY_AI = ['hybrid', 'ai'];
const TITLES = { hybrid: 'both together', ai: 'animated by the AI' };

async function whyNotFilmed(project) {
  const why = whyNotByAi(project);
  if (why) return why;
  if (project.scenes.some((s) => needsSpeech(project, s))) return 'Make your video first. The words are said there, and the video AI needs them.';
  const lacks = await lacksForAi();
  return lacks.length ? `The video AI can't work yet. Missing on this Mac: ${lacks.join(', ')}.` : null;
}
// For the page: { why } when it can't be done, or how many clips it takes, about how many minutes (null before the first clip on this Mac), and the ways.
export async function describeFilmed(project) {
  const why = await whyNotFilmed(project);
  if (why) return { why };
  const { scenes, options } = letTheAi(structuredClone(project), 'hybrid', { dry: true });
  return { why: null, clips: scenes.length, minutes: roughMinutes({ pictures: 0, seconds: scenes.reduce((n, s) => n + s.durationSec, 0), quality: options.quality }), ways: BY_AI.map((id) => ({ id, ...WAYS[id] })) };
}
export async function startFilmed(project, { way, madeUp }) {
  if (!BY_AI.includes(way)) throw fail('Choose first how the video AI should film it.');
  if (madeUp !== true) throw fail('Say first that nobody in this scene is a real person. The video AI never animates a real person.');
  const why = await whyNotFilmed(project);
  if (why) throw fail(why, 409);
  const same = all("SELECT wants FROM jobs WHERE kind = 'filmed' AND state IN ('working', 'waiting', 'paused')").some(({ wants }) => wants.base === project.id && wants.way === way);
  if (same) throw fail('The Autopilot is at work on this already.', 409);
  return addJob({ kind: 'filmed', title: `${project.title.slice(0, 60)}, ${TITLES[way]}`, wants: { mode: OWN, way, madeUp: true, base: project.id } });
}

const turn = {
  id: 'turn', name: 'Draw the first pictures', says: 'Taking your scene over',
  async does(me) {
    if (!me.job.project) {
      const base = store.getProject(me.job.wants.base);
      if (!base) throw me.final('Your scene is not there any more.');
      me.set({ project: copyOf(base, { title: me.job.title, from: 'autopilot' }).id });
    }
    const { scenes } = projectOf(me);
    const gave = await putPictures(me, { ask: false });
    return { ...gave, scenes: scenes.length, clips: projectOf(me).scenes.length };
  },
};
register('filmed', { name: 'Your scene, filmed by the AI', steps: [turn, ...MAKING.filter((s) => !['pictures', 'pictures-ok'].includes(s.id))] });
