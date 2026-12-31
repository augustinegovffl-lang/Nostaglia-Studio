// A scene as it was before somebody wanted something else in it. When they see the new one and the one before was better after all, one press takes that one back, with the yes that it had.
// A finished film in which nothing else is different is finished again then, and nothing has to be joined once more.
import { cleanScene } from '../../public/composite/plan.js';
import { voiceBegins } from '../../public/composite/spoken.js';
import { goesOn } from '../../public/composite/stories.js';
import { currentClip } from '../media.js';
import { fitsIn } from './words.js';

// The scenes of the video with that one as it was, and what somebody has said about them: { scenes, review }. Null when that can't be any more: its clip is gone, what is said in it takes
// longer by now, or it wouldn't begin where the scene before it ends, or the one after it wouldn't go on from it.
//   about: the file of that clip.   was: the yes that it had, or null.
export function asBefore(project, id, { about, was = null }) {
  const i = project.scenes.findIndex((s) => s.id === id);
  const clip = project.media?.[id]?.clips?.find((c) => c.file === about);
  if (i < 0 || !clip?.settings) return null;
  const composite = cleanScene(clip.settings);
  const says = voiceBegins(project, composite);
  const scene = { ...project.scenes[i], composite, durationSec: composite.seconds, ...(says !== undefined && { sayAt: says }) };
  const { [id]: _, ...review } = project.review ?? {};
  const then = { ...project, scenes: project.scenes.with(i, scene), review: { ...review, ...(was && { [id]: was }) } };
  const joins = [i, i + 1].every((n) => !n || !then.scenes[n] || goesOn(then, n) || !goesOn(project, n)); // one that somebody has kept as it is stays like that
  return currentClip(then, scene)?.file === about && fitsIn(then, scene) !== false && joins ? { scenes: then.scenes, review: then.review } : null;
}
