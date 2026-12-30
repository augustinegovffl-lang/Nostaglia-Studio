// A film is made over days, and the app gets better meanwhile. In a newer version the head of the viewer may move a little otherwise, or their eyes are used to the
// dark sooner. What is finished stays as it is. But a scene that is only put together was worked out for the older movement: where it begins, and how long it is.
// So both are worked out once more right before it is drawn. What happens in it, and everything that somebody has set there, stays.
import { BRIGHTER } from '../../public/composite/dark.js';
import { onwardFrom } from '../../public/composite/onward.js';
import { cleanScene, planOf } from '../../public/composite/plan.js';
import { voiceBegins } from '../../public/composite/spoken.js';
import { goesOn, inTime, restsAt } from '../../public/composite/stories.js';
import { staysSaid } from '../approval/look.js';
import { currentClip } from '../media.js';

// Where the scene before it ends: where the viewer stands and looks, at which second of the film, and how much their eyes are used to the dark.
function endOf(project, before, start) {
  const clip = currentClip(project, before);
  if (!clip) return onwardFrom(project, cleanScene(before.composite)).you.start; // it is going to be drawn by this version too
  if (clip.ended) return clip.ended;
  // The versions before this one didn't write it down. They have put this scene together too, so it begins in the right spot. Only the same number of how much the
  // eyes are used to the dark stood for less light then.
  return { ...start, used: ((start?.used ?? 0) * 0.9) / BRIGHTER };
}
// Gives whether the scene is another one now.
export function beginAgain(project, scene) {
  const own = cleanScene(scene.composite);
  if (!project.direction || own.camera.kind !== 'you' || !own.you) return false;
  const i = project.scenes.indexOf(scene);
  const before = project.scenes[i - 1];
  const now = structuredClone(own);
  // At another place it is meant as a cut. And where it is far off somebody has changed the scene before it, so the page says that, and they decide.
  if (before?.composite?.you && own.background.asset === before.composite.background.asset && goesOn(project, i)) now.you.start = endOf(project, before, own.you.start);
  // Only when it is as long as what happens in it, and not when somebody has chosen another length.
  const { seconds } = planOf(project, now).you;
  if (now.seconds > seconds - 0.01 && now.seconds < seconds + 0.11) now.seconds = Math.max(now.seconds, Math.ceil(restsAt(project, now) * 20) / 20);
  const anew = cleanScene(now);
  if (JSON.stringify(anew) === JSON.stringify(own)) return false;
  staysSaid(project, scene, () => { Object.assign(scene, { composite: inTime(project, i, anew), durationSec: anew.seconds }); });
  const at = voiceBegins(project, scene.composite);
  if (at !== undefined) scene.sayAt = at;
  return true;
}
