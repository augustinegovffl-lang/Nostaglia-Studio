// The stages that work before anything is drawn, one after the other: the creative director and the screenwriter think up a small
// story, somebody who has not seen the plan listens to it, and then the storyboard planner, the character and place keeper, the
// cinematography director, the animation director and the continuity supervisor turn its lines into scenes. Whatever a check finds goes
// back to the writer in plain words.
import { jsonIn, objectsOf } from '../answers.js';
import { cleanYear, LOOKS, sanitizeScenes, yearIn } from '../storyboard.js';
import { animation, camera, consistency, continuity, director, planner, screenwriter } from './index.js';
import { aboutPrompt, OFF } from './director.js';
import { motionOf } from './animation.js';
import { direct } from './camera.js';
import { carryOn } from './continuity.js';
import { againPrompt, boardPrompt, endToday, pictureOf, readAgain, readBoard } from './planner.js';
import { JOBS, looksBack } from './direction.js';
import { checkListener, choicePrompt, listenerPrompt, readChoice, readListener, readScript, storyPrompt } from './screenwriter.js';
import { fault, list, sentence } from './words.js';

const same = (a, b) => a.toLowerCase().includes(b.toLowerCase());
const everybody = (story) => [story.who, ...story.others].filter(Boolean);

// ask(prompt, read, check, tries): asks the writer until the check finds nothing, and gives the best { story, found }.
// spare: the same, with the free writer, for when the one who wrote the story can't do the storyboard as well. Can be left out.
// listen(prompt): asks somebody else once and gives the answer as text, or null. Can be left out.
// drafts: how many stories are written before one is chosen. One when left out.
// stopped(): whether somebody pressed Stop. onStep(text): what is done now. Both can be left out.
async function writeStory({ idea, count, options, brief, people, learned, shape }, { ask, listen, drafts = 1 }) {
  const { firstPerson } = options;
  const prompt = storyPrompt({ idea, count, firstPerson, brief, shape });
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

// A small model writes a good story and a dull one from the same question. So it writes a few, and somebody who has not seen the plans says
// which one to make. Whoever is read first is easily liked best, so they are read once more in the other order.
async function bestStory(job, tools) {
  const { drafts = 1, listen, stopped = () => false, onStep = () => {} } = tools;
  const all = [];
  while (all.length < drafts) {
    onStep(drafts > 1 ? `Writing story ${all.length + 1} of ${drafts}` : 'Writing the story');
    try {
      all.push(await writeStory(job, tools));
    } catch (err) {
      if (!all.length || stopped()) throw err;
      break; // What is there is enough.
    }
  }
  const least = Math.min(...all.map((d) => d.found.length));
  const good = all.filter((d) => d.found.length === least);
  if (good.length < 2 || !listen) return good[0];
  onStep('Choosing the best story');
  const places = good.map(() => 0);
  for (const order of [good.map((_, i) => i), good.map((_, i) => i).reverse()]) {
    const answer = await listen(choicePrompt(good.map((d) => d.story), order));
    const said = answer && readChoice(answer, order);
    if (said) places.forEach((_, i) => { places[i] += said.includes(i) ? said.indexOf(i) : good.length; });
  }
  return good[places.indexOf(Math.min(...places))];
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
      ...planner.check({ lines, places, people: firstPerson ? [] : everybody(story).map((p) => p.name), back: looksBack(story) }, plans), ...consistency.check({ scenes: plans }, all), ...camera.check({ scenes: plans, direction: brief.direction }, plans),
      ...animation.check({ seconds: plans.map(() => brief.seconds) }, plans), ...continuity.check({ lines }, plans),
    ];
  };
  const style = LOOKS[look].writer ?? LOOKS[look].prompt.replace(/[.\s]+$/, '');
  const prompt = { ...boardPrompt({ story, brief, firstPerson, style, careful, year }), max_tokens: 800 + lines.length * 260 };
  for (const writer of [ask, spare].filter(Boolean)) {
    try {
      const made = await writer(prompt, (answer) => read(boardIn(answer)), check, 2);
      if (!looksBack(story)) return made;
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

// job: { idea, count, options, brief, people, learned, careful, shape }, see writeShots in src/writer.js. shape: how the story is built. Gives the story, its characters and places,
// its scenes, and what the checks still found: found in the story, notes in the storyboard.
export async function planVideo(job, tools) {
  const { idea, options: { firstPerson, captions, year: set }, brief } = job;
  const { story, found } = await bestStory({ people: [], learned: [], shape: 'plan', ...job }, tools);
  tools.onStep?.('Planning the scenes');
  // Somebody's own words about their character count more than what the writer made of them.
  for (const p of everybody(story)) p.looks = (brief.cast ?? []).find((c) => same(p.name, c.name))?.looks || p.looks;
  // The planner of the scenes only sees the lines, and would choose a year of its own.
  const year = set ?? yearIn(idea);
  const { story: { plans, places, others, year: chosen }, found: notes } = await planScenes({ ...job, story, year }, tools);
  const seen = [...everybody(story), ...others].filter((p) => plans.some((s) => s.who.includes(p.name)));
  const names = seen.map((p) => p.name);
  const { lines, ...plan } = story;
  const title = (job) => JOBS[job].name[0].toUpperCase() + JOBS[job].name.slice(1);
  return {
    title: story.title, year: year ?? cleanYear(chosen), people: '', story: plan, found, notes,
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
  const style = LOOKS[look].writer ?? LOOKS[look].prompt.replace(/[.\s]+$/, '');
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
