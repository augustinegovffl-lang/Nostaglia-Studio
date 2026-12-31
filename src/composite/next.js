// The next scene of a film that somebody has a direction for, see public/composite/stories.js, with what the viewer says in it.
//
// Their words are written once for the whole film, each line for its moment. A scene that is there has its words itself. For one that isn't there yet they wait in
// project.direction.words. When it is put together it gets them, with the time that they take, so nobody has to make it a second time for them.
import { momentsToSpeak, nextOfStory, SPOKEN } from '../../public/composite/stories.js';
import { sanitizeScenes } from '../storyboard.js';
import { giveTime } from './words.js';

// Puts the next scene of the story behind the others, with everything that happens in it. Gives it, or null when all of them are there.
export function putNext(project) {
  const told = nextOfStory(project);
  if (!told) return null;
  project.scenes.push(...sanitizeScenes([told]));
  const added = project.scenes.at(-1);
  const key = momentsToSpeak(project).find((m) => m.scene === added)?.key;
  const words = project.direction.words?.[key]?.trim();
  if (words) { added.narration = words; giveTime(project, added); }
  return added;
}
// What the page sends of them: { key: text }. A line is never longer than the words of a scene can be, see sanitizeScenes() in src/storyboard.js.
const LONGEST = 400;
export const cleanWords = (words) => Object.fromEntries(SPOKEN.filter((key) => typeof words?.[key] === 'string').map((key) => [key, words[key].slice(0, LONGEST)]));
// Lines that somebody has just written, only the new ones. Each belongs to the scene of its moment, also when that one was put together while they were still
// writing and their page didn't know of it yet.
export function takeWords(project, words) {
  const fresh = cleanWords(words);
  if (!Object.keys(fresh).length) return;
  project.direction.words = { ...project.direction.words, ...fresh };
  for (const { key, scene } of momentsToSpeak(project)) if (scene && fresh[key] !== undefined) scene.narration = fresh[key].trim();
}
