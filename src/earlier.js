// A story that is replaced by a new one stays beside it, the newest first, so that nothing is lost when the new one is worse. Its pictures and
// clips are not kept, only its words: who says what, what is to be seen, who belongs to it.
import { setWritten } from './assets.js';

const PARTS = ['title', 'scenes', 'later', 'story', 'script', 'drafts', 'notice', 'cast', 'toned'];
const MOST = 3;
export const EARLIER = 100; // the number of the first of them, behind those of the stories that were written together, see othersOf in writer.js
const linesOf = (p) => [...p.scenes, ...(p.later ?? [])].map((s) => s.narration ?? '').filter(Boolean);
const same = (a, b) => linesOf(a).join('\n') === linesOf(b).join('\n');
function storyOf(p) {
  const { people = '', year } = p.options;
  const written = (p.assets ?? []).filter((a) => a.written).map(({ kind, name, description, past }) => ({ kind, name, description, past }));
  return structuredClone({ ...Object.fromEntries(PARTS.filter((name) => name in p).map((name) => [name, p[name]])), options: { people, year }, written });
}

// [{ n, title, lines }], for whoever wants to read them. n is their number for startRun in runs.js.
export const earlierOf = ({ before = [] }) => before.map((s, i) => ({ n: EARLIER + i, title: s.title ?? '', lines: linesOf(s) }));
export function keepStory(p) {
  if (linesOf(p).length) p.before = [storyOf(p), ...(p.before ?? []).filter((s) => !same(s, p))].slice(0, MOST);
}
// Takes one of them again, and the story that is there changes places with it.
export function takeEarlier(p, n) {
  const { options, written, ...story } = p.before[n - EARLIER];
  p.before[n - EARLIER] = storyOf(p);
  for (const name of PARTS) delete p[name];
  Object.assign(p, structuredClone(story));
  Object.assign(p.options, options);
  setWritten(p, written);
}
