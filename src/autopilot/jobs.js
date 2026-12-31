// The work that the Autopilot and the AI Lab do, one step after the other. What every step gives is kept, so nothing is done twice after a
// break, see engine.js. Each kind of work here is small, and the thinking behind it is in the modules that it calls.
import { inspectVideo } from '../inspect/index.js';
import * as store from '../storage.js';
import { register } from './engine.js';
import { canMend, mend, seeFilm, settle } from './mend.js';

const videoOf = (me) => store.getProject(me.job.project) ?? (() => { throw me.final('This video is not there any more.'); })();

// Somebody wants to know what is wrong with a finished video. Nothing in it is changed.
register('inspect', {
  name: 'Check', looks: true,
  steps: [{
    id: 'look', name: 'Check the video', says: 'Looking at the finished video',
    async does(me) {
      const { id, project, experiment, wants } = me.job;
      videoOf(me);
      const inspection = await inspectVideo(project, me, { file: wants.file ?? null, job: id, experiment });
      me.set({ result: { inspection } });
      return { inspection };
    },
  }],
});

// The three steps that put a finished video right. They are the same whether somebody pressed "Repair" or the Autopilot made the video.
export const REPAIR = [
  {
    id: 'inspect', name: 'Check the video', says: 'Looking at the finished video',
    does: (me) => { videoOf(me); return see(me)(null); },
  },
  {
    id: 'repair', name: 'Repair what is wrong', says: 'Looking for what can be repaired',
    does: (me) => (canMend(videoOf(me)) ? mend(me.job.project, me, { see: see(me), first: me.gave('inspect'), job: me.job.id }) : { ...me.gave('inspect'), rounds: 0, stuck: [], first: me.gave('inspect') }),
  },
  {
    id: 'compare', name: 'Keep the best version', says: 'Laying both versions side by side',
    async does(me) {
      const { first, stuck, rounds, ...last } = me.gave('repair');
      const final = rounds ? await settle(me.job.project, me, { see: see(me), last, first }) : last;
      return { inspection: final.id, file: final.file, percent: final.percent, stops: final.stops, band: final.band, before: { inspection: first.id, percent: first.percent, stops: first.stops }, rounds, stuck };
    },
  },
];
const see = (me) => seeFilm(me.job.project, me, { job: me.job.id, experiment: me.job.experiment });

register('repair', { name: 'Repair', steps: [...REPAIR, { id: 'done', name: 'Done', does: (me) => { me.set({ result: me.gave('compare') }); } }] });
