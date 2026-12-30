// A film is made over days, and the app gets better meanwhile. In a newer version the head of the viewer may move a little otherwise, or their eyes are used to the
// dark sooner. What is finished stays as it is. But a scene that is only put together was worked out for the older movement: where it begins, and how long it is.
// So both are worked out once more right before it is drawn. What happens in it, and everything that somebody has set there, stays.
import { usedThen } from '../../public/composite/dark.js';
import { onwardFrom } from '../../public/composite/onward.js';
import { cleanScene, planOf } from '../../public/composite/plan.js';
import { voiceBegins } from '../../public/composite/spoken.js';
import { goesOn, meets, nextStart, restsAt } from '../../public/composite/stories.js';
import { staysSaid } from '../approval/look.js';
import { currentClip } from '../media.js';

// Where the scene before it ends: where the viewer stands and looks, at which second of the film, and how much their eyes are used to the dark. Clips of the versions
// before this one don't say it, so it is worked out in the way in which they were drawn.
const asOfToday = (start) => ({ ...start, used: usedThen(start.used) });
function endOf(project, before) {
  const clip = currentClip(project, before);
  if (clip?.ended) return clip.ended;
  const { start } = onwardFrom(project, cleanScene(before.composite), { older: !!clip }).you;
  return clip ? asOfToday(start) : start; // without a clip it is going to be drawn by this version too
}
// Where the scene after scene i has to be met, see meets() in stories.js. When that one is finished too, exactly as its clip begins. Otherwise only the second of the
// film counts: it is going to begin wherever this one ends.
export function comesAfter(project, i) {
  const start = nextStart(project, i);
  const clip = start && currentClip(project, project.scenes[i + 1]);
  return !start ? null : !clip ? { since: start.since } : clip.ended ? start : asOfToday(start);
}
// Gives whether the scene is another one now.
export function beginAgain(project, scene) {
  const own = cleanScene(scene.composite);
  if (!project.direction || own.camera.kind !== 'you' || !own.you) return false;
  const i = project.scenes.indexOf(scene);
  const before = project.scenes[i - 1];
  const now = structuredClone(own);
  // At another place it is meant as a cut. And where it is far off somebody has changed the scene before it, so the page says that, and they decide.
  if (before?.composite?.you && own.background.asset === before.composite.background.asset && goesOn(project, i)) now.you.start = endOf(project, before);
  // Only when it is as long as what happens in it, and not when somebody has chosen another length.
  const { seconds } = planOf(project, now).you;
  if (now.seconds > seconds - 0.01 && now.seconds < seconds + 0.11) now.seconds = Math.max(now.seconds, Math.ceil(restsAt(project, now) * 20) / 20);
  const anew = meets(project, cleanScene(now), comesAfter(project, i));
  if (JSON.stringify(anew) === JSON.stringify(own)) return false;
  staysSaid(project, scene, () => { Object.assign(scene, { composite: anew, durationSec: anew.seconds }); });
  const at = voiceBegins(project, scene.composite);
  if (at !== undefined) scene.sayAt = at;
  return true;
}
