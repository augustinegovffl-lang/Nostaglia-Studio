// What the viewer says in a scene, and the time that the scene gives those words. The page and the server work it out in the same way, because a voice is often made
// for all scenes at once, and then only one of them is open on the page. Only numbers, no page and no server.
import { clamp } from './moves.js';
import { cleanScene, MOST_SECONDS, planOf } from './plan.js';
import { restsAt } from './stories.js';

const two = (v) => Math.round(v * 100) / 100;
const WORDS_A_SECOND = 2.6; // how fast somebody says a short sentence calmly
const [HESITATES, STOPS] = [0.6, 0.4]; // seconds for "..." in the middle of the words, and for the end of a sentence before the last one
const BEGINS = 0.1; // seconds from where the words have their place until the voice begins
const QUIET = 0.2; // seconds of silence after the last word, before whoever waits for it goes on
const LATE = 0.35; // seconds. Somebody who turns their head or reaches out that much before the end of a sentence still looks natural

// What is said, without the notes in square brackets that tell a voice how to say it.
const aloud = (words) => String(words ?? '').replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
// How long it takes to say something, when nobody has said it yet.
export function secondsToSay(words) {
  const all = aloud(words);
  const n = all.split(/\s+/).filter(Boolean).length;
  const [slow, stops] = [/(\.{3}|…)["'”’)]*\s/g, /[^.…\s](?:[!?]+|\.)["'”’)]*\s/g].map((x) => all.match(x)?.length ?? 0);
  return n ? Math.max(0.9, n / WORDS_A_SECOND + 0.3 + slow * HESITATES + stops * STOPS) : 0;
}
// Which part of the time for all words is over when their first sentence has been said. What happens next in the scene can begin there, and the rest is said during
// it. A stop counts as much as five letters, a comma as much as two. With only one sentence it begins while that one is still being said.
export function firstPart(words) {
  const all = aloud(words);
  const first = /^(.*?[^.…\s](?:[!?]+|\.)["'”’)]*)\s+\S/s.exec(all)?.[1]; // three dots are no end
  const long = (x) => x.replace(/[^\p{L}\p{N}]/gu, '').length + 5 * (x.match(/[.!?…]+/g)?.length ?? 0) + 2 * (x.match(/[,;:]/g)?.length ?? 0);
  return first ? Math.round(clamp((long(first) - 5) / Math.max(1, long(all) - 5), 0.2, 0.6) * 100) / 100 : 0.6;
}

// What is seen of a scene, without what is heard, to compare it with how it was before. In whatever order its parts were written down.
export const looksOf = (composite) => { const { sound, ...s } = cleanScene(composite); return JSON.stringify({ ...s, things: s.things.map(({ sound: _, ...t }) => t) }); };
// When the voice begins in a scene, in its seconds, or undefined when the words have no place in the list of what the viewer does.
export const voiceBegins = (project, composite) => { const says = planOf(project, composite).you?.says; return says === undefined ? undefined : two(says + BEGINS); };

// In the next two, words: what is said in the scene. long: how many seconds a voice takes for it, or as long as there is none about how many it will take.
// The same scene with just that time for them: what waits for the words begins as soon as they are over, something that runs while they are said runs as long as
// they last, and the scene ends when everything in it has happened. In a film whose scenes go on from each other the head is at rest by then, too.
export function timed(project, composite, { words, long }) {
  const s = cleanScene(composite);
  if (s.camera.kind !== 'you' || !s.you?.does.length) return s;
  for (const a of s.you.does) if (a.what === 'say') {
    if (long) a.seconds = two(long + QUIET); else delete a.seconds;
    if (a.upTo && words?.trim()) a.upTo = firstPart(words);
  }
  const over = project.direction ? restsAt(project, s) : planOf(project, s).you.seconds;
  return cleanScene({ ...s, seconds: clamp(Math.ceil(over * 10) / 10, 1, MOST_SECONDS) });
}
// Whether the words have their time in the scene as it is. Then a scene that is finished stays what it is, and nobody has to make it again and look at it again,
// only because a voice says them a little faster or slower than expected. Fewer or faster words always have it: afterwards it is quiet for a moment longer.
export function hasTime(project, composite, { words, long }) {
  const own = cleanScene(composite);
  const now = own.camera.kind === 'you' && own.you?.does.length ? planOf(project, own).you : null;
  if (!long || now?.says === undefined) return true;
  if (now.says + BEGINS + long > own.seconds) return false;
  const would = planOf(project, timed(project, own, { words, long })).you.does;
  return would.length === now.does.length && now.does.every((d, i) => d.what === 'say' || (would[i].what === d.what && would[i].from < d.from + LATE && would[i].to < d.to + LATE));
}
