// What the app learns from videos that were made before: which stories and settings somebody liked, and what they did not like.
// A verdict is kept in its own video: { liked, why, at }. Nothing here goes anywhere by itself. When Claude writes the story,
// the lines of liked stories are part of the question; with the free writer they stay on this Mac.
import { evidence, tasteFor } from './autopilot/taste.js';
import { MODES } from './modes.js';
import { getProject, listProjects } from './storage.js';

const MODE = { story: 'town', star: 'cartoon', nostalgia: 'gaming' };
const modeIn = (p) => p.mode || MODE[p.options?.kind] || 'pov';
const newest = () => listProjects().map(({ id }) => getProject(id)).filter((p) => p?.options && p.options.kind !== 'own');
const secondsOf = (p) => p.setup?.seconds || p.episode?.length?.ideal || null;

export function judge(project, { liked, why = '' }) {
  if (liked === null || liked === undefined) delete project.verdict;
  else project.verdict = { liked: liked === true, why: String(why).replace(/\s+/g, ' ').trim().slice(0, 300), at: new Date().toISOString() };
}

const tell = (p) => p.scenes.map((s) => s.narration?.trim() || s.visual?.trim()).filter(Boolean).join('\n').slice(0, 2500);

// Wishes for the writer, from the videos of the same mode.
export function lessons(project, most = 2) {
  const mine = newest().filter((p) => p.id !== project.id && p.verdict && modeIn(p) === modeIn(project)).sort((a, b) => b.verdict.at.localeCompare(a.verdict.at));
  const liked = mine.filter((p) => p.verdict.liked && p.scenes?.length).slice(0, most);
  const reasons = (which) => mine.filter((p) => p.verdict.liked === which && p.verdict.why).slice(0, 5).map((p) => p.verdict.why);
  const [good, bad] = [reasons(true), reasons(false)];
  return [
    ...(liked.length ? [`This person liked the ${liked.length > 1 ? 'stories' : 'story'} below. Learn from the rhythm, the humour and the way of telling. Never use the same events, people or jokes again.\n${liked.map((p) => `<liked>\n${tell(p)}\n</liked>`).join('\n')}`] : []),
    ...(good.length ? [`What they liked before: ${good.join('; ')}.`] : []),
    ...(bad.length ? [`What they did not like before, so do not do it: ${bad.join('; ')}.`] : []),
  ];
}

// For the start page: the length and the look that worked before in each mode. A liked video counts before the newest one, and what the app knows
// about somebody's taste counts before a single video: what they said themselves, or what they liked again and again.
export function usualChoices() {
  const found = {};
  const all = newest().filter((p) => p.verdict?.liked !== false && (p.exports || []).some((x) => x.film));
  for (const p of [...all.filter((x) => x.verdict?.liked), ...all]) found[modeIn(p)] ??= { seconds: secondsOf(p), look: p.verdict?.liked ? p.options.look : null };
  const from = evidence();
  for (const mode of Object.keys(MODES)) {
    const { options, how } = tasteFor(mode, { from });
    if (options.look && (how.look !== 'hint' || !found[mode]?.look)) found[mode] = { seconds: null, ...found[mode], look: options.look };
  }
  return found;
}
