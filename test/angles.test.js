// The five ways to tell an idea, from which the free writer's stories are made.
import test from 'node:test';
import assert from 'node:assert/strict';
import { anglesPrompt, readAngles, waysToTell } from '../src/production/angles.js';
import { exampleFor } from '../src/production/examples.js';
import { planVideo } from '../src/production/produce.js';
import { startIn, writerBrief } from '../src/modes.js';

const briefOf = (mode, more = {}) => { const { setup, options } = startIn({ mode, options: {} }); return { brief: writerBrief({ ...setup, ...more }, options), options }; };
const FIVE = [
  'The cat believes that the teeth are a toy, and carries them to bingo night.', 'By an old rule of the house, whoever finds the teeth may keep them for a week.',
  'A man from the lost property office follows the paw prints with a magnifying glass.', 'Grandma was once a spy, and the teeth still send her secret letters.',
  'The cat steals nothing, he builds a tiny grandma who finally has time to play.',
];
const numbered = (list) => list.map((t, i) => `${i + 1}. ${t}`).join('\n');

test('the five ways are read from whatever a small model makes of the form', () => {
  assert.deepEqual(readAngles(numbered(FIVE)), FIVE);
  assert.deepEqual(readAngles(`Here are five ways:\n\n${FIVE.map((t, i) => `**${i + 1})** "${t}"`).join('\n\n')}\n\nWhich one do you like?`), FIVE);
  assert.deepEqual(readAngles(numbered([FIVE[0], 'A strange reason.', FIVE[0], FIVE[4]])), [FIVE[0], FIVE[4]], 'too short, or twice');
  assert.equal(readAngles('I have no idea.'), null);
});

test('every kind of video asks for ways of its own, about exactly this idea', () => {
  const ask = (mode, more) => { const { brief, options } = briefOf(mode, more); return anglesPrompt({ idea: 'My cat steals teeth', brief, firstPerson: options.firstPerson }); };
  const [cartoon, cinematic, pov] = ['cartoon', 'cinematic', 'pov'].map((mode) => ask(mode));
  for (const { system, user } of [cartoon, cinematic, pov]) {
    assert.match(user, /^Idea: My cat steals teeth\n/);
    assert.equal(user.match(/^\d\. /gm).length, 5);
    assert.equal(system.match(/^- /gm).length, 3);
  }
  assert.equal(new Set([cartoon, cinematic, pov].map((p) => p.system)).size, 3);
  assert.equal(new Set([cartoon, cinematic, pov].map((p) => p.user)).size, 3);
  assert.match(pov.system, /remembers something from their childhood/);
  assert.doesNotMatch(cinematic.system + cinematic.user, /funny cartoon|far too seriously/);
  assert.match(ask('cartoon', { places: 'only in the kitchen' }).user, /What this video needs:\n- The places: only in the kitchen/);
});

test('the way that is liked best comes first, and those that nobody likes are left out', async () => {
  const ask = async (prompt, read) => ({ story: read(numbered(FIVE)), found: [] });
  const points = [1, -3, -5, 0.5, 9];
  // It always names the one that it reads first, and is only a little less sure when the other one is better.
  const listen = async ({ which, user }) => {
    assert.deepEqual(which, ['A', 'B']);
    const [a, b] = /^Video A: (.*)\nVideo B: (.*)$/.exec(user).slice(1).map((t) => points[FIVE.indexOf(t)]);
    return [-0.1, -12 - a + b];
  };
  const { brief } = briefOf('cartoon');
  assert.deepEqual(await waysToTell({ idea: 'x', brief }, { ask, listen }), [FIVE[4], FIVE[0]]);
  points[4] = 40;
  assert.deepEqual(await waysToTell({ idea: 'x', brief }, { ask, listen }), [FIVE[4], FIVE[0]], 'one that beats all the others is not the only one that is told');
  assert.deepEqual(await waysToTell({ idea: 'x', brief }, { ask, listen: async () => 'A' }), [], 'a writer that can only say A knows nothing');
  assert.deepEqual(await waysToTell({ idea: 'x', brief }, { ask, listen: async () => null }), []);
});

const { idea, answer } = exampleFor({});
const board = JSON.stringify({ scenes: Array.from({ length: 8 }, (_, i) => ({ line: i + 1, place: 'the hill', who: ['Otto'], start: `Otto sits on step ${i}.`, action: 'Otto slides down.', end: `Otto sits ${i} steps lower.` })) });
async function plan({ ways = numbered(FIVE), likes = [4, 0], drafts = 3, idea: about = idea, stopped, job = {} } = {}) {
  const [asked, steps] = [[], []];
  const ask = async (prompt, read) => {
    asked.push(prompt);
    if (/storyboard/.test(prompt.user)) return { story: read(board), found: [] };
    if (!/five different ways/.test(prompt.user)) return { story: read(answer), found: [] };
    if (ways instanceof Error) throw ways;
    return { story: read(ways), found: [] };
  };
  const listen = async ({ user }) => {
    const [a, b] = (/^Video A: (.*)\nVideo B: (.*)$/.exec(user) ?? []).slice(1).map((t) => { const at = likes.indexOf(FIVE.indexOf(t)); return at < 0 ? -5 : 5 - at; });
    return a === undefined ? [-1, -1] : [-0.1, -12 - a + b];
  };
  const { brief, options } = briefOf('cartoon');
  const made = await planVideo({ idea: about, count: 8, options, brief, ...job }, { ask, listen, drafts, stopped, onStep: (s) => steps.push(s) });
  return { made, steps, stories: asked.filter((p) => /Write the plan, and then/.test(p.user)).map((p) => /^Idea: (.*)/.exec(p.user)[1]), ways: asked.filter((p) => /five different ways/.test(p.user)).length };
}

test('every draft of the free writer tells the idea in another of the good ways', async () => {
  const { stories, steps, ways } = await plan();
  assert.deepEqual(stories, [`${idea}. ${FIVE[4]}`, `${idea}. ${FIVE[0]}`, `${idea}. ${FIVE[4]}`]);
  assert.deepEqual(steps.slice(0, 2), ['Thinking of five ways to tell it', 'Writing story 1 of 3']);
  assert.equal(ways, 1);
});

test('without a good way, and for a writer that needs none, a story is written from the idea alone', async () => {
  const quiet = console.error;
  console.error = () => {};
  try {
    const alone = [idea, idea, idea];
    assert.deepEqual((await plan({ ways: 'I have no idea.', likes: [] })).stories, alone);
    assert.deepEqual((await plan({ ways: new Error('not enough memory') })).stories, alone);
    await assert.rejects(plan({ ways: new Error('it was stopped'), stopped: () => true }), /it was stopped/);
  } finally { console.error = quiet; }
  const one = await plan({ drafts: 1 });
  assert.deepEqual([one.stories, one.ways], [[idea], 0], 'a paid writer writes one story, and finds its way by itself');
  const long = Array.from({ length: 45 }, (_, i) => `word${i}`).join(' ');
  assert.equal((await plan({ idea: long })).ways, 0, 'whoever wrote that much knows how it goes');
});
