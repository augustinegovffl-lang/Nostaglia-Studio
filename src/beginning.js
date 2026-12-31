// A test only shows the first seconds of a story. The rest of it is kept with the video (later), and is made when somebody asks for it.
import { lengthFor } from './production/editor.js';
import { howMany } from './production/words.js';
import { isFilm, isQuick } from './storyboard.js';
import { KINDS } from './story/index.js';

export const TEST_SECONDS = 8;
// How long a scene was planned. In the town every picture stays exactly as long as its line.
export const lasts = (project, s) => (isFilm(project.options) ? howMany(s.narration) / 2.9 + 0.1 : s.durationSec);
// How long it will be once it is cut. A quick video follows the voice, whatever was planned, see cutOf in production/editor.js.
const cutTo = (project, s) => {
  const { options, setup, mode } = project;
  if (isFilm(options) || !isQuick(options) || !(options.voice || options.narrator) || !s.narration?.trim()) return lasts(project, s);
  return lengthFor(howMany(s.narration) / (KINDS[setup?.base ?? mode] ?? KINDS.custom).speaks);
};
// How long the finished video is, or about how long it will be.
export const secondsOf = (project) => project.exports?.find((x) => x.film && !x.preview)?.durationSec ?? project.scenes.reduce((n, s) => n + cutTo(project, s), 0);
// Leaves only the scenes that come closest to so many seconds. least: how many scenes there are in any case.
export function onlyBeginning(project, seconds, { least = 1 } = {}) {
  let at = 0;
  const off = project.scenes.map((s) => { at += cutTo(project, s); return Math.abs(at - seconds); });
  const n = Math.min(project.scenes.length, Math.max(least, off.indexOf(Math.min(...off)) + 1));
  if (!n || n === project.scenes.length) return;
  project.later = project.scenes.slice(n);
  project.scenes = project.scenes.slice(0, n);
}
export function putRestBack(project) {
  if (!project.later?.length) throw Object.assign(new Error('This video is whole already.'), { status: 409 });
  project.scenes = [...project.scenes, ...project.later];
  delete project.later;
}
