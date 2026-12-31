// When a voice says the words of a scene that somebody has put together, the scene gets the time that they really take. How much that is, and when a finished
// scene may stay as it is, is worked out in public/composite/spoken.js, in the same way as on the page of the scene.
import { cleanScene } from '../../public/composite/plan.js';
import { hasTime, secondsToSay, timed, voiceBegins } from '../../public/composite/spoken.js';
import { inTime } from '../../public/composite/stories.js';
import { currentClip, currentSpeech, hasWords } from '../media.js';
import { openAgain } from '../shot-files.js';
import { compositeKey } from './film.js';

const said = (project, scene) => ({ words: scene.narration, long: currentSpeech(project, scene)?.seconds ?? secondsToSay(scene.narration) });
const says = (composite) => !!composite?.you?.does?.some((d) => d.what === 'say');
// Gives whether the scene is another one now. Then it has to be made again, and a yes to it is over. Words that have no place in what the viewer does are said
// from the beginning of the scene on, and it stays as long as it is.
export function giveTime(project, scene) {
  if (!says(scene.composite) || (currentClip(project, scene) && hasTime(project, scene.composite, said(project, scene)))) return false;
  const composite = timed(project, scene.composite, said(project, scene));
  if (JSON.stringify(composite) === JSON.stringify(cleanScene(scene.composite))) return false;
  openAgain(project, scene.id);
  becomes(project, scene, composite);
  return true;
}
function becomes(project, scene, composite) {
  Object.assign(scene, { composite: inTime(project, project.scenes.indexOf(scene), composite), durationSec: composite.seconds });
  const at = voiceBegins(project, scene.composite);
  if (at !== undefined) scene.sayAt = at;
}
// Whether the voice that says the words of a scene, or a recording of them, has its time in it. As long as there is none nobody can know that: null.
export const fitsIn = (project, scene) => { const voice = hasWords(scene) && scene.composite ? currentSpeech(project, scene) : null; return voice ? hasTime(project, scene.composite, { words: scene.narration, long: voice.seconds }) : null; };
// Whether a clip of it shows the scene as it is now, whatever somebody has said about it.
const fits = (project, scene) => !!project.media?.[scene.id]?.clips.some((c) => c.key === compositeKey(project, scene));
const lastOf = (project, scene) => { const { clips = [], clip } = project.media?.[scene.id] ?? {}; return (clips.find((c) => c.file === clip) ?? clips.at(-1))?.settings; };
// Whether the scene differs from its last clip in nothing but the time of its words, and in what is heard.
function onlyInWords(project, scene) {
  const last = lastOf(project, scene);
  if (!last || !scene.composite) return false;
  const [was, is] = [last, scene.composite].map((composite) => {
    const { seconds, sound, ...s } = cleanScene(composite);
    const { until, lands, does = [], ...you } = s.you ?? {};
    return JSON.stringify({ ...s, things: s.things.map(({ sound: _, ...t }) => t), you: { ...you, does: does.map(({ seconds: long, upTo, ...d }) => (d.what === 'say' ? { ...d, in: !!upTo } : { long, upTo, ...d })) } });
  });
  return was === is;
}
// Whether a scene that was finished has to be made again for nothing but the time of its words.
export const onlyForWords = (project, scene) => !currentClip(project, scene) && onlyInWords(project, scene);
// Nobody knows how long words take before a voice says them, so a scene that was drawn stays as it was drawn until then. Without this, words that somebody writes
// just while it is being drawn would make it another one, and it would be drawn a second time for nothing else. Gives whether a clip of it fits it now. What is
// heard in it is never changed here: somebody may want another sound.
export function staysAsDrawn(project, scene) {
  if (fits(project, scene)) return true;
  if (!says(scene.composite) || currentSpeech(project, scene) || !onlyInWords(project, scene)) return false;
  const { composite, durationSec, sayAt } = scene;
  const [{ sound, things }, was] = [composite, lastOf(project, scene)].map(cleanScene);
  becomes(project, scene, cleanScene({ ...was, sound, things: was.things.map((t, i) => ({ ...t, sound: things[i].sound })) }));
  if (fits(project, scene)) return true;
  Object.assign(scene, { composite, durationSec, sayAt });
  return false;
}
