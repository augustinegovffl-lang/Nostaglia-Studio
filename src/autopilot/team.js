// The team: thirteen roles, each a real part of the app with something that goes in, something that comes out, and a check that can send
// work back. They are no thirteen AI models. Most of them only count and compare, and those that need a model share the one that is on this
// Mac, one after the other.
//
// Ten of them are the stages in src/production, which every planned video goes through, also when a person makes it. The researcher, the
// inspector and the analyst only work for the Autopilot and the AI Lab.
import * as stages from '../production/index.js';
import { CHECKS } from '../inspect/catalogue.js';
import { describeStages } from '../review.js';
import { all, isThere } from './db.js';

// step: the step of a job in making.js in which this role works. back: the step that work goes back to when something of this role is wrong.
// with: the AI model that it asks, when it needs one.
const role = (id, name, { stage = null, gets, gives, step, back, model = null }) => ({ id, name, stage, gets: gets ?? stage.gets, gives: gives ?? stage.gives, step, back, model });
export const TEAM = [
  role('researcher', 'Content researcher', { gets: 'every video that was made before, and what you said about them', gives: 'what was liked, what went wrong, and which ideas were used already', step: 'research', back: 'research' }),
  role('director', 'Creative director', { stage: stages.director, step: 'ideas', back: 'ideas', model: 'Gemma' }),
  role('writer', 'Screenwriter', { stage: stages.screenwriter, step: 'story', back: 'story', model: 'Gemma' }),
  role('storyboard', 'Storyboard director', { stage: stages.planner, step: 'story', back: 'story', model: 'Gemma' }),
  role('characters', 'Character consistency manager', { stage: stages.consistency, step: 'pictures', back: 'pictures', model: 'FLUX' }),
  role('camera', 'Cinematography director', { stage: stages.camera, step: 'story', back: 'pictures' }),
  role('animation', 'Animation director', { stage: stages.animation, step: 'film', back: 'film', model: 'LTX' }),
  role('sound', 'Voice and sound director', { stage: stages.sound, step: 'film', back: 'film', model: 'the chosen voice' }),
  role('editor', 'Video editor', { stage: stages.editor, step: 'film', back: 'film' }),
  role('continuity', 'Continuity supervisor', { stage: stages.continuity, step: 'story', back: 'pictures' }),
  role('inspector', 'Visual quality inspector', { gets: 'the finished video, and nothing about how it was meant to be until the end', gives: '32 checks, how sure each of them is, and points only for what was looked at', step: 'inspect', back: 'film', model: 'Gemma' }),
  role('analyst', 'Performance analyst', { gets: 'the points, the repairs, the time it took and what you said', gives: 'what works and what goes wrong again and again, for the next video', step: 'finish', back: 'research' }),
  role('final', 'Final production supervisor', { stage: stages.final, step: 'finish', back: 'story' }),
];
const byId = Object.fromEntries(TEAM.map((r) => [r.id, r]));
export const roleOf = (check) => byId[CHECKS[check]?.role] ?? byId.final;

// What each of them has done for one video and what is wrong with it. row: the newest inspection of it, or null. steps: { step: state } of
// the job, or null for a video that a person made.
// Gives [{ id, name, gets, gives, model, state, problems: [{ text, at, back }] }]. state: 'done', 'wrong', 'working' or 'waiting'.
export function describeTeam(project, { row = null, steps = null } = {}) {
  // What the stages see in the plan itself. Older videos and the town have no plan of this kind.
  const planned = (project && describeStages(project)) ?? [];
  const found = Object.values(row?.report?.findings ?? {}).filter((f) => f.state === 'found');
  return TEAM.map(({ stage, step, back, ...r }) => {
    const seen = stage && planned.find((s) => s.id === stage.id);
    const problems = [
      ...(seen?.problems ?? []).map(({ text, at }) => ({ text, at: at === null ? null : at + 1, back })),
      ...found.filter((f) => roleOf(f.id).id === r.id).flatMap((f) => f.items.slice(0, 4).map((i) => ({ text: `${f.name}: ${i.text}`, at: i.n ?? null, back }))),
    ];
    const at = steps?.[step];
    return { id: r.id, name: r.name, gets: r.gets, gives: r.gives, model: r.model, step, problems, state: at === 'working' ? 'working' : at === 'done' || (!steps && (seen?.ready || (r.id === 'inspector' && row))) ? (problems.length ? 'wrong' : 'done') : 'waiting' };
  });
}
// How often work went back to each step, over all jobs. For whoever wants to see that this really happens.
export function sentBack() {
  if (!isThere()) return {};
  const count = {};
  for (const { wants } of all('SELECT wants FROM jobs')) for (const [step, n] of Object.entries(wants?.turns ?? {})) count[step] = (count[step] ?? 0) + n;
  return count;
}
