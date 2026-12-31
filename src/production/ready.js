// Finished stories that come with the app. They are written in exactly the form in which the writer answers, so they go through the same
// stages and the same checks as every other story. Somebody who asks for a new story gets one from the writer.
import cartoon from './ready-cartoon.js';
import moreCartoons from './ready-cartoon-2.js';
import cinematic from './ready-cinematic.js';
import moreFilms from './ready-cinematic-2.js';
import pov from './ready-pov.js';
import moreMemories from './ready-pov-2.js';
import { plain } from './words.js';

const of = (mode, plans) => plans.map((plan) => ({ mode, ...plan }));
// The first ones are also the good stories of the test that Gemma takes, see src/inspect/exam.js. So that list stays as it is, or the test has to
// be counted again.
export const FIRST_PLANS = [...of('cartoon', cartoon), ...of('cinematic', cinematic), ...of('pov', pov)];
export const READY_PLANS = [...FIRST_PLANS, ...of('cartoon', moreCartoons), ...of('cinematic', moreFilms), ...of('pov', moreMemories)];

// Stories for other places than the start page, such as the first experiment of the AI Lab.
const MORE = [];
export const bringPlan = (plan) => { MORE.push(plan); return plan; };

// The finished story for an idea, when it has as many scenes as the video needs and is of the same kind. Told as a memory, everything is
// seen through somebody's own eyes, so it doesn't fit into any other kind.
export const readyPlan = (idea, count, mode) => [...READY_PLANS, ...MORE].find((p) => plain(p.idea) === plain(idea) && p.count === count && (!mode || !p.mode || p.mode === mode)) ?? null;
// Answers in the place of the writer: first the story, and then its storyboard.
export function readyWriter({ story, board }) {
  const answers = [story, JSON.stringify(board)];
  return async (prompt, read, look) => {
    const made = read(answers.shift());
    return { story: made, found: await look(made) };
  };
}
