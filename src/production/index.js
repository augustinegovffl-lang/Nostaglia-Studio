// The ten stages that make a video, in the order they work. Every stage is a real step with something that goes in, something that
// comes out, and a check that says in plain words what is wrong with it:
//   input(project)  what the stage works from
//   output(project) what it made, or null when it hasn't worked yet
//   check(in, out)  what is wrong, as [{ text, at }], with at the number of the scene
// The writer is asked again with the same words until the checks have nothing left to say, see writePlanned in src/writer.js.
import director from './director.js';
import screenwriter from './screenwriter.js';
import planner from './planner.js';
import consistency from './consistency.js';
import camera from './camera.js';
import animation from './animation.js';
import editor from './editor.js';
import sound from './sound.js';
import continuity from './continuity.js';
import final from './final.js';

export const STAGES = [director, screenwriter, planner, consistency, camera, animation, editor, sound, continuity, final];
export { director, screenwriter, planner, consistency, camera, animation, editor, sound, continuity, final };

// Scenes that somebody changed by hand no longer follow the plan, so the plan can't say what is wrong with them.
const FROM_PLAN = ['planner', 'camera', 'animation', 'continuity'];

// Every stage of a video with what it found. more: what the project alone doesn't know, see src/review.js: { brief, voices, takes,
// scenes, film, changed }, with changed the numbers of the scenes that somebody wrote themselves.
export function inspect(project, more = {}) {
  return STAGES.map((stage) => {
    const output = stage.output(project, more);
    const problems = output ? stage.check(stage.input(project, more.brief), output) : [];
    return {
      id: stage.id, name: stage.name, gets: stage.gets, gives: stage.gives, ready: !!output,
      problems: problems.filter((p) => !(FROM_PLAN.includes(stage.id) && more.changed?.includes(p.at))).map(({ text, at = null }) => ({ text, at })),
    };
  });
}
