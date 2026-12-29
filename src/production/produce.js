// The stages that work before anything is drawn, one after the other: the creative director and the screenwriter think up a small
// story, somebody who has not seen the plan listens to it, and then the storyboard planner, the character and place keeper, the
// cinematography director, the animation director and the continuity supervisor turn its lines into scenes. Whatever a check finds goes
// back to the writer in plain words.
import { jsonIn, objectsOf } from '../answers.js';
import { cleanYear, sanitizeScenes, styleWords, yearIn } from '../storyboard.js';
import { animation, camera, consistency, continuity, director, planner, screenwriter } from './index.js';
import { waysToTell } from './angles.js';
import { aboutPrompt, OFF } from './director.js';
import { motionOf } from './animation.js';
import { direct } from './camera.js';
import { carryOn } from './continuity.js';
import { againPrompt, boardPrompt, endToday, pictureOf, readAgain, readBoard } from './planner.js';
import { JOBS, looksBack } from './direction.js';
import { betterEnding } from './ending.js';
import { bestOf, checkListener, listenerPrompt, readListener, readScript, storyPrompt } from './screenwriter.js';
import { fault, list, onlyPictured, sentence } from './words.js';

const same = (a, b) => a.toLowerCase().includes(b.toLowerCase());
const everybody = (story) => [story.who, ...story.others].filter(Boolean);

// ask(prompt, read, check, tries): asks the writer until the check finds nothing, and gives the best { story, found }.
// spare: the same, with the free writer, for when the one who wrote the story can't do the storyboard as well. Can be left out.
// listen(prompt): asks somebody else once and gives the answer as text, or null. Can be left out.
// drafts: how many stories are written before one is chosen. One when left out.
// watch(lines): whether anybody would hear a story to its end, see bestOf. Can be left out.
// stopped(): whether somebody pressed Stop. onStep(text): what is done now. Both can be left out.
// way: one of the ways to tell the idea, see angles.js. Can be left out.
async function writeStory({ idea, count, options, brief, people, learned, shape, way }, { ask, listen, drafts = 1 }) {
  const { firstPerson } = options;
  const prompt = storyPrompt({ idea: way ? `${sentence(idea)} ${way}` : idea, count, firstPerson, brief, shape });
  if (learned.length) prompt.user = `${learned.join('\n')}\n\n${prompt.user}`;
  return ask({ ...prompt, max_tokens: 500 + count * 60 }, (answer) => readScript(answer, count, shape), async (story) => {
    const lost = people.filter((name) => ![...everybody(story).map((p) => p.name), ...story.lines.map((l) => l.text)].some((text) => same(text, name)));
    const found = [
      ...director.check({ idea, firstPerson }, story), ...screenwriter.check({ idea, story, count, firstPerson, ...brief }, story.lines),
      ...(lost.length ? [fault(`${list(lost)} ${lost.length > 1 ? 'are' : 'is'} not in the story. Use ${lost.length > 1 ? 'these names' : 'this name'} exactly as written.`)] : []),
    ];
    // Only a story that the app has nothing else against is told to somebody.
    if (found.some((f) => !f.soft) || !listen) return found;
    if (found.some((f) => f.text === OFF)) {
      if (!/^\W*yes\b/i.test(await listen(aboutPrompt(idea, story)) ?? '')) return [fault(OFF)];
      story.about = idea;
    }
    const answer = await listen(listenerPrompt(story.lines, story));
    story.heard = answer ? readListener(answer, story.lines, story) : null;
    return story.heard ? checkListener(story.heard, story.lines, story) : found.filter((f) => f.text !== OFF);
  }, drafts > 1 ? 2 : undefined); // With more stories to come, one that falls short is written again only once.
}

// Only for a writer that writes several stories anyway, because a good one finds its way by itself. An idea of many words has one already.
async function waysFor({ idea, brief, options: { firstPerson } }, { ask, listen, drafts = 1, stopped = () => false, onStep }) {
  if (drafts < 2 || !listen || idea.trim().split(/\s+/).length > LONG) return [];
  onStep?.('Thinking of five ways to tell it');
  try {
    return await waysToTell({ idea, brief, firstPerson }, { ask, listen });
  } catch (err) {
    if (stopped()) throw err;
    console.error(`No ways to tell it: ${err.message}`);
    return []; // then the stories are written from the idea alone
  }
}
const LONG = 40; // words

// The same for the last line: a good writer needs no other ones, and a story that somebody took stays word for word.
async function endWell(best, job, tools) {
  const { ask, listen, drafts = 1, stopped = () => false, onStep } = tools;
  if (drafts < 2 || !listen) return best;
  onStep?.('Looking for a better last line');
  try {
    const story = await betterEnding(best.story, job, { ask, listen });
    const last = story.lines.length - 1;
    return story === best.story ? best : { ...best, story, found: best.found.filter((f) => !(f.lines?.length === 1 && f.lines[0] === last)) };
  } catch (err) {
    if (stopped()) throw err;
    console.error(`No other last line: ${err.message}`);
    return best;
  }
}

// The storyboard as the model wrote it. One slip in a long answer doesn't cost the other scenes.
const boardIn = (answer) => jsonIn(answer) ?? {
  year: answer.match(/"year"\s*:\s*(\d{4})/)?.[1], places: objectsOf(answer, 'places', 'others'), others: objectsOf(answer, 'others', 'scenes'), scenes: objectsOf(answer, 'scenes'),
};
async function planScenes({ options, brief, story, careful, year }, { ask, spare, stopped = () => false }) {
  const { firstPerson, look } = options;
  const lines = story.lines.map((l) => l.text);
  const mine = (brief.cast ?? []).map((c) => c.name.toLowerCase());
  const read = (data) => {
    const board = data && readBoard(data, story, { firstPerson });
    // What a small model often gets wrong is put right here, so that nobody has to ask it again.
    if (board) carryOn(direct(board.plans, brief.direction));
    return board;
  };
  const check = ({ plans, places, others }) => {
    const all = [...[...everybody(story), ...others].map((p) => ({ kind: 'character', own: mine.includes(p.name.toLowerCase()), ...p })), ...places.map((p) => ({ kind: 'place', ...p }))];
    return [
      ...planner.check({ lines, places, people: firstPerson ? [] : everybody(story).map((p) => p.name), back: looksBack(story) && plans.at(-1).today === true }, plans), ...consistency.check({ scenes: plans }, all), ...camera.check({ scenes: plans, direction: brief.direction }, plans),
      ...animation.check({ seconds: plans.map(() => brief.seconds) }, plans), ...continuity.check({ lines }, plans),
    ];
  };
  const style = styleWords(look);
  const prompt = { ...boardPrompt({ story, brief, firstPerson, style, careful, year }), max_tokens: 800 + lines.length * 260 };
  for (const writer of [ask, spare].filter(Boolean)) {
    try {
      const made = await writer(prompt, (answer) => read(boardIn(answer)), check, 2);
      if (!looksBack(story) || !made.story.plans.at(-1).today) return made;
      const board = endToday(made.story);
      return { ...made, story: board, found: check(board) };
    } catch (err) {
      if (stopped()) throw err;
      console.error(`No storyboard: ${err.message}`);
    }
  }
  // The story is good, so it isn't thrown away. Its pictures show what the lines say.
  return { story: read({ scenes: lines.map((text, i) => ({ line: i + 1, start: text, action: text })) }), found: [fault('The storyboard could not be written, so every picture is described with the words of its line. Say in the scenes below what you want to see.')] };
}

// job: { idea, count, options, brief, people, learned, careful, shape, told }, see writeShots in src/writer.js. shape: how the story is built. told: a story that is
// written already, so only its scenes are planned. Gives the story, its characters and places, its scenes, and what the checks still found: found in
// the story, notes in the storyboard. drafts: this story and the others that were written with it, as they can be told again.
export async function planVideo(job, tools) {
  const { idea, options: { firstPerson, captions, year: set }, brief } = job;
  const ways = job.told ? [] : await waysFor(job, tools);
  let n = -1; // Every draft tells the idea in another way, as far as there are good ones.
  const write = (wish) => { n += 1; return writeStory({ people: [], shape: 'plan', ...job, learned: [...(job.learned ?? []), wish].filter(Boolean), way: ways[n % ways.length] }, tools); };
  const { story, found, others: rest = [] } = job.told ? { story: structuredClone(job.told), found: [] } : await endWell(await bestOf(write, tools), job, tools);
  const drafts = job.told ? undefined : [structuredClone(story), ...rest];
  tools.onStep?.('Planning the scenes');
  // Somebody's own words about their character count more than what the writer made of them.
  for (const p of everybody(story)) p.looks = (brief.cast ?? []).find((c) => same(p.name, c.name))?.looks || p.looks;
  // The planner of the scenes only sees the lines, and would choose a year of its own.
  const year = set ?? yearIn(idea);
  const { story: { plans, places, others, year: chosen }, found: notes } = await planScenes({ ...job, story, year }, tools);
  // Whoever is only in a photograph needs a clean picture too, when that photograph is seen again: it has to be the same face.
  const seen = [...everybody(story), ...others].filter((p) => plans.some((s) => s.who.includes(p.name)) || plans.filter((s) => onlyPictured(p.name, s.start)).length > 1);
  const names = seen.map((p) => p.name);
  const { lines, ...plan } = story;
  const title = (job) => JOBS[job].name[0].toUpperCase() + JOBS[job].name.slice(1);
  return {
    title: story.title, year: year ?? cleanYear(chosen), people: '', story: plan, found, notes, drafts,
    written: [
      ...seen.map((p) => ({ kind: 'character', name: p.name, description: p.looks })),
      ...places.filter((p) => plans.some((s) => s.place === p.name)).map((p) => ({ kind: 'place', name: p.name, description: sentence(p.looks), past: plans.some((s) => s.place === p.name && !s.today) })),
    ],
    scenes: sanitizeScenes(plans.map((p, i) => ({
      title: title(lines[i].job), narration: brief.silent ? '' : lines[i].text,
      visual: pictureOf(p, { captions, firstPerson }), motion: motionOf(p, { firstPerson, names }), plan: p,
    }))),
  };
}

// One scene of a finished plan, planned again because of what somebody saw in it. The other scenes stay as they are.
// ask: as above. keeps: its picture is right, so only what moves is planned again. Gives { plan, visual, motion }.
const MOVES_ONLY = ['action', 'end', 'camera', 'why', 'sound'];
export async function planAgain({ project, scene, wrong, brief, keeps = false }, ask) {
  const { options: { firstPerson, captions, look } } = project;
  const i = project.scenes.indexOf(scene);
  const plans = project.scenes.map((s) => s.plan);
  const of = (kind) => (project.assets ?? []).filter((a) => a.kind === kind).map((a) => ({ kind, name: a.name, looks: a.description ?? '', own: !a.written }));
  const known = { people: of('character'), places: of('place') };
  const lines = project.scenes.map((s) => s.narration.trim() || s.plan.tells);
  const seconds = project.scenes.map((s) => s.durationSec);
  // Only what the new plan of this scene breaks counts, here or where the next one goes on from it.
  const near = (list) => [
    ...planner.check({ lines }, list), ...consistency.check({ scenes: list }, [...known.people, ...known.places]), ...camera.check({ scenes: list, direction: brief.direction }, list),
    ...animation.check({ seconds }, list), ...continuity.check({ lines }, list),
  ].filter((p) => p.at === i || p.at === i + 1);
  const style = styleWords(look);
  const { story: plan } = await ask({ ...againPrompt({ plans, i, known, wrong, brief: { ...brief, seconds: scene.durationSec }, firstPerson, style }) }, (answer) => {
    const read = readAgain(jsonIn(answer), { plans, i, known });
    if (!read) return null;
    const next = keeps ? { ...plans[i], ...Object.fromEntries(MOVES_ONLY.map((k) => [k, read[k]])) } : read;
    // Two equal distances in a row are put right here, as in a new storyboard.
    const { size, camera: move } = direct(structuredClone(plans.map((p, n) => (n === i ? next : p))), brief.direction)[i];
    return { ...next, ...(!keeps && { size }), camera: move };
  }, (next) => near(plans.map((p, n) => (n === i ? next : p))), 2);
  return { plan, visual: keeps ? scene.visual : pictureOf(plan, { captions, firstPerson }), motion: motionOf(plan, { firstPerson, names: known.people.map((p) => p.name) }) };
}
