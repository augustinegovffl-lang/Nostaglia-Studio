// How the words of the viewer sound in a film that somebody has a direction for (project.direction). Its voice direction asks for a person who talks, and not for
// a storyteller: quiet and restrained, hesitant, a little out of breath on the way over, and with a slight crack in the voice only once. The words themselves are
// theirs and stand in no file of the app.
//
// A voice that acts does what a note right before the words tells it. So the app writes one for every moment of the story, unless they have written their own. The
// page shows these notes before the voice says anything, and afterwards every line can be said again in another way.
import { sayOf } from '../media.js';

// The step without which a scene isn't that moment, as in public/composite/stories.js. "then" is for what comes after the first sentence, see asked() in takes.js.
const OPENING = 'opening'; // it is the first scene, and has no such step
const NOTES = {
  stranded: {
    [OPENING]: 'quiet, hesitant voice, hardly believing it',
    walk: 'soft, slightly breathless voice, bittersweet, meeting an old friend again',
    take: 'gentle, knowing voice, faintly amused, then warm, low and reassuring',
    pour: 'very quiet, restrained, trembling voice, cracking slightly',
  },
};
// The note for the words of a scene that nobody has said yet, or '' when the story asks for nothing special there. Whoever has heard a line and wants it once more
// tells how, or leaves it to the voice, so nothing is written for that one any more.
export function noteFor(project, scene) {
  const notes = NOTES[project.direction?.id];
  if (sayOf(scene) || scene.edit?.take || !notes || !scene.composite) return sayOf(scene);
  const step = scene.composite.you?.does?.find(({ what }) => Object.hasOwn(notes, what))?.what;
  return notes[step ?? (scene.id === project.scenes[0].id ? OPENING : '')] ?? '';
}
// Writes them into the scenes whose words the voice is going to say now.
export const giveNotes = (project, scenes) => { for (const s of scenes) if (!sayOf(s) && noteFor(project, s)) s.say = noteFor(project, s); };
