// The files that a joined film is made of: the clip of every scene, and the voice in it. It is written down with every film whose scenes were made one by one, so
// the app knows later whether that is still the film as it is now, whichever button has joined it.
import { currentClip, currentSpeech } from '../media.js';

export const filesIn = (project) => project.scenes.map((s) => { const voice = currentSpeech(project, s)?.file; return `${currentClip(project, s)?.file ?? ''}${voice ? `+${voice}` : ''}`; }).join(' ');
