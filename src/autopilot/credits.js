// What a voice from ElevenLabs will take, for the page, before anybody presses anything. A letter is one credit, also in what the voice is told
// about how to say a line. When most lines of a video are new, all of them are said again, see takes.js.
import { sayOf } from '../media.js';

const lettersIn = (scene) => scene.narration.trim().length + (sayOf(scene) ? sayOf(scene).length + 3 : 0) + 1;
export const inFifties = (n) => Math.ceil(n / 50) * 50;
// scenes: all that speak. fresh: those whose line has not been said yet.
export const lettersOf = (scenes, fresh = scenes) => (fresh.length > scenes.length / 2 ? scenes : fresh).reduce((n, s) => n + lettersIn(s), 0);
