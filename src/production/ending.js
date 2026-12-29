// The last line of a story. It is what people remember, and the reason why they send a video to somebody. A small model writes a good story and
// then lets it run out. So it thinks up five other last lines, each in another way, and somebody who hears the whole story says of every one of
// them whether it makes them smile, or touches them. Of ten short questions about 66 stories this was the only one that told the finished ones from
// those that Gemma had written itself.
import screenwriter, { checkListener, listenerPrompt, readListener } from './screenwriter.js';
import { alike, howMany } from './words.js';

// What each of the five does, with one for each in a finished example. Without a task of its own all of them are the same line in other words.
const TASKS = [
  'What somebody does every day from now on.', 'What somebody says, in a few words, and nobody expects it.', 'Something from the beginning of the story, and how it is different now.',
  'What nobody knew all the time.', 'It begins once more, in another way.',
];
const EXAMPLES = {
  funny: {
    story: ['Every morning, a goose steals Mr. Bell\'s newspaper.', 'He tries a lock, a dog, and a bigger dog.', 'The goose takes the dogs\' breakfast too.', 'So one night, Mr. Bell hides behind the hedge.', 'The goose carries the paper to the old lady next door, who can\'t walk.'],
    ends: ['Now he orders two papers, and the goose gets breakfast.', 'The old lady says, "Tell him the goose prefers rye."', 'The lock is gone. There\'s a small gate for geese.', 'She had paid the goose in bread since March.', 'This morning, his slippers were gone too.'],
  },
  quiet: {
    story: ['My grandfather kept one chair free at every dinner.', 'We asked who it was for. He said, "Somebody who is late."', 'After he died, we carried the chair to the attic.', 'Under the seat was a train ticket from 1951. Nobody had ever used it.'],
    ends: ['On Sundays, we set one plate too many now.', 'My daughter asked who sits there. I said, "Somebody who is late."', 'The chair is back at the table.', 'The ticket was his own. He was the one who never came.', 'Last Sunday, somebody knocked.'],
  },
};
const said = (lines) => lines.map((l) => `- ${l}`).join('\n');

export function endingPrompt({ lines, most = 12, quiet = false }) {
  const { story, ends } = EXAMPLES[quiet ? 'quiet' : 'funny'];
  return {
    max_tokens: 60 + TASKS.length * 40, temp: 0.9,
    system: `You write the last line of short videos. It is the line that people remember, and the reason why they send the video to a friend.

This is a story without its last line:
${said(story)}

Five last lines for it, each in another way:
${ends.map((l, i) => `${i + 1}. ${TASKS[i]} "${l}"`).join('\n')}`,
    user: `This is another story without its last line:
${said(lines.slice(0, -1))}

Somebody ended it with "${lines.at(-1)}" That is too weak. Write five better last lines for this story, in the same five ways:
${TASKS.map((t, i) => `${i + 1}. ${t}`).join('\n')}
Each shows one thing that can be seen or heard, and never says what it means. At most ${most} words. It has to be true for this story, with nobody in it whom the story does not have.

Answer with 5 lines, numbered 1 to 5, each with nothing but the last line itself.`,
  };
}
// The lines in an answer. A small model likes to write the task in front of its line once more.
const TASK = new RegExp(`^["']?(?:${TASKS.map((t) => t.replace(/\.$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})[.:]? *`, 'i');
export function readEndings(answer, lines) {
  const all = [...String(answer ?? '').matchAll(/^[ \t>*#-]*\d+[.):][ \t*]*(.+)$/gm)].map(([, line]) => line.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\*+/g, '').trim().replace(TASK, '').replace(/^"([^"]*)"$/, '$1').trim());
  return [...new Set(all)].filter((text) => howMany(text) > 1 && !lines.some((l) => alike(l, text) > 0.8)).slice(0, TASKS.length);
}

const SCROLLS = 'You scroll through short videos on your phone, and you swipe away as soon as something is boring. You hear the words of one video.';
// How much surer somebody is of yes than of no, or null when the writer can't say how sure it is. The story stands first, so that a writer which
// keeps what it has read only reads the new last line.
async function sureOfYes(listen, lines, question) {
  const sure = await listen({ which: ['Yes', 'yes', 'No', 'no'], max_tokens: 1, temp: 0, system: SCROLLS, user: `The video:\n${said(lines)}\n\n${question} Answer with one word, yes or no.` });
  return Array.isArray(sure) && sure.length === 4 && sure.every(Number.isFinite) ? Math.max(sure[0], sure[1]) - Math.max(sure[2], sure[3]) : null;
}
const touches = (listen, lines) => sureOfYes(listen, lines, 'Does the last sentence make you smile, or touch you?');
const follows = (listen, lines) => sureOfYes(listen, lines, 'Does the last sentence follow from what happened, and is it true for this story?');

const BETTER = 2; // how much more another last line has to touch somebody
// story: { lines, … } as in screenwriter.js, with what somebody understood of it in "heard". job: what its checks need, see produce.js.
// Gives the same story, with another last line where one is clearly better, and with that as its ending. Nothing else in it changes.
export async function betterEnding(story, job, { ask, listen }) {
  const texts = story.lines.map((l) => l.text);
  const own = listen && texts.length > 3 ? await touches(listen, texts) : null;
  if (own === null) return story;
  const { idea, options: { firstPerson }, brief } = job;
  const { story: ends } = await ask(endingPrompt({ lines: texts, most: Math.min(14, brief.most + 1), quiet: firstPerson || brief.remembers || brief.mode === 'cinematic' }), (answer) => { const l = readEndings(answer, texts); return l.length ? l : null; }, () => [], 1);
  const told = (text) => ({ ...story, ...(story.ending && { ending: text }), heard: null, lines: [...story.lines.slice(0, -1), { ...story.lines.at(-1), text }] });
  const against = (s) => screenwriter.check({ idea, story: s, count: s.lines.length, firstPerson, ...brief }, s.lines).filter((f) => !f.soft).length;
  const least = against(story);
  const others = [];
  for (const text of ends) {
    const next = told(text);
    if (against(next) > least) continue;
    const more = await touches(listen, next.lines.map((l) => l.text));
    if (more !== null && more - own >= BETTER) others.push({ next, more });
  }
  for (const { next } of others.sort((a, b) => b.more - a.more)) {
    const lines = next.lines.map((l) => l.text);
    if (!((await follows(listen, lines)) > 0)) continue;
    // Whoever hears only the lines still has to get the whole story.
    const answer = await listen(listenerPrompt(next.lines, next));
    next.heard = answer ? readListener(answer, next.lines, next) : null;
    if (!checkListener(next.heard, next.lines, next).length) return next;
  }
  return story;
}
