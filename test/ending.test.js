// The last line of a story: the free writer thinks up five others, and one that touches somebody clearly more takes the place of its own one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { betterEnding, endingPrompt, readEndings } from '../src/production/ending.js';
import { exampleFor } from '../src/production/examples.js';
import { planVideo } from '../src/production/produce.js';
import { readScript } from '../src/production/screenwriter.js';
import { startIn, writerBrief } from '../src/modes.js';

const jobOf = (mode, idea) => { const { setup, options } = startIn({ mode, options: {} }); return { idea, options, brief: writerBrief(setup, options) }; };
const { idea, answer } = exampleFor({});
const job = jobOf('cartoon', idea);
const story = () => readScript(answer, 8);
const OWN = story().lines.at(-1).text;
const FIVE = ['Now Otto starts one day early, and nobody asks why.', '"Same time tomorrow," says the broom man.', 'The finish line stays out all night now.', 'Everybody had known it the whole time.', 'On Monday, a tortoise asked for the way.'];
const numbered = (list) => list.map((t, i) => `${i + 1}. ${t}`).join('\n');

test('the last lines are read from whatever a small model makes of the form', () => {
  assert.deepEqual(readEndings(numbered(FIVE), ['x']), FIVE);
  const loose = `Here they are:\n\n1. What somebody does every day from now on: ${FIVE[0]}\n2) **"${FIVE[2]}"**\n3. What nobody knew all the time. ${FIVE[3]}\n4. ${FIVE[2]}\n5. ${OWN}`;
  assert.deepEqual(readEndings(loose, [OWN]), [FIVE[0], FIVE[2], FIVE[3]], 'without its task, not twice, and not the line that is there already');
  assert.deepEqual(readEndings('I like the story as it is.', ['x']), []);
  const quote = 'Grandma said, "Not again."';
  assert.deepEqual(readEndings(`1. ${quote}\n2. “No.”`, ['x']), [quote], 'one word is no last line');
});

test('a funny story and a quiet one each get an example of their own kind', () => {
  const [funny, quiet] = [false, true].map((q) => endingPrompt({ lines: ['One.', 'Two.', 'Three.'], quiet: q }));
  assert.match(funny.system, /goose/);
  assert.doesNotMatch(quiet.system, /goose/);
  assert.equal(funny.user, quiet.user);
  // The own last line is only quoted. It isn't told as a part of the story.
  assert.match(funny.user, /^This is another story without its last line:\n- One\.\n- Two\.\n\nSomebody ended it with "Three\."/);
  assert.equal(funny.user.match(/^\d\. /gm).length, 5);
});

// touches, follows: for each of the five lines, how sure somebody is of yes. The own one gets 10.
function tools({ touches = [], follows = [], ends = numbered(FIVE), heard = {} } = {}) {
  const asked = { ends: 0, touches: 0, follows: 0, listener: [] };
  return {
    asked,
    ask: async (prompt, read) => {
      asked.ends += 1;
      const made = read(ends);
      if (!made) throw new Error('unreadable');
      return { story: made, found: [] };
    },
    listen: async ({ user, system, which }) => {
      const last = (text) => FIVE.indexOf(text.split('\n\nDoes the last')[0].split('\n').at(-1).replace(/^(- |\d+\. )/, ''));
      if (!which) { asked.listener.push(last(user)); return `Who: Otto\nWant: ${heard[last(user)] ?? 'to win the race'}\nProblem: it is over\nChange: he sleeps\nBored: none`; }
      if (which.length === 2) return [-1, -1]; // which of two drafts it likes more
      assert.deepEqual(which, ['Yes', 'yes', 'No', 'no']);
      assert.match(system, /You hear the words of one video\./);
      const what = /make you smile/.test(user) ? 'touches' : 'follows';
      asked[what] += 1;
      const sure = ({ touches, follows }[what])[last(user)] ?? (what === 'touches' ? 10 : 5);
      return [sure - 20, -30, -20, -30];
    },
  };
}

test('the line that touches somebody most is taken, when it is true for the story', async () => {
  const t = tools({ touches: [15, 24, 21, 11, 3] });
  const best = await betterEnding(story(), job, t);
  assert.equal(best.lines.at(-1).text, FIVE[1]);
  assert.deepEqual([best.lines.slice(0, -1), best.lines.at(-1).say, best.who, best.title], [story().lines.slice(0, -1), story().lines.at(-1).say, story().who, story().title], 'nothing else changes');
  assert.deepEqual([t.asked.ends, t.asked.touches, t.asked.follows, t.asked.listener], [1, 6, 1, [1]]);
  assert.match(best.heard.want, /win the race/, 'what somebody understands is asked again, with the new line');
  assert.equal(best.ending, FIVE[1], 'its plan ends the same way');
  // The best one isn't true, and with the next one nobody gets what it is about.
  const other = tools({ touches: [15, 24, 21, 11, 3], follows: [5, -4], heard: { 2: 'not said' } });
  assert.equal((await betterEnding(story(), job, other)).lines.at(-1).text, FIVE[0]);
  assert.deepEqual(other.asked.listener, [2, 0]);
});

test('its own last line stays when no other one is clearly better', async () => {
  const same = async (more) => { const t = tools(more); const s = story(); assert.equal(await betterEnding(s, job, t), s); return t.asked; };
  await same({ touches: [11, 11.9, 4, 0, -3] });
  await same({ touches: [30, 30, 30, 30, 30], follows: [-1, -1, -1, -1, -1] });
  // A lesson and a line that is far too long are worse than what is there, however touching they are.
  FIVE.push('The lesson is that you should never give up.', `He sleeps ${'and sleeps '.repeat(12)}on.`);
  await same({ touches: [0, 0, 0, 0, 0, 30, 30], ends: numbered(FIVE.slice(5)) });
  FIVE.splice(5);
  const s = story();
  const word = { ask: async () => assert.fail('it asks for no other lines'), listen: async () => 'Yes' };
  assert.equal(await betterEnding(s, job, word), s, 'a writer that can only say yes knows nothing');
});

const board = JSON.stringify({ scenes: Array.from({ length: 8 }, (_, i) => ({ line: i + 1, place: 'the hill', who: ['Otto'], start: `Otto sits on step ${i}.`, action: 'Otto slides down.', end: `Otto sits ${i} steps lower.` })) });
test('the scenes are planned with the new last line, and only for the free writer', async () => {
  const made = async (more = {}, about = job) => {
    const [steps, boards] = [[], []];
    const t = tools({ touches: [15, 24], ends: more.ends });
    const ask = async (prompt, read, ...rest) => {
      if (/five better last lines/.test(prompt.user)) return t.ask(prompt, read, ...rest);
      if (!/storyboard/.test(prompt.user)) return { story: read(answer), found: [] };
      boards.push(prompt.user);
      return { story: read(board), found: [] };
    };
    const video = await planVideo({ count: 8, ...about }, { listen: t.listen, drafts: 3, onStep: (s) => steps.push(s), ...more, ask });
    return { last: video.scenes.at(-1).narration, first: video.drafts?.[0].lines.at(-1).text, steps, board: boards[0] };
  };
  const quiet = console.error;
  console.error = () => {};
  try {
    const free = await made();
    assert.deepEqual([free.last, free.first], [FIVE[1], FIVE[1]]);
    assert.match(free.board, new RegExp(`8\\. ${FIVE[1]}`));
    assert.ok(free.steps.indexOf('Looking for a better last line') < free.steps.indexOf('Planning the scenes') && free.steps.includes('Looking for a better last line'));
    assert.equal((await made({ drafts: 1 })).last, OWN, 'a paid writer ends its story itself');
    assert.equal((await made({}, { ...job, told: story() })).last, OWN, 'a story that somebody took stays word for word');
    assert.equal((await made({ ends: 'I like it as it is.' })).last, OWN);
    await assert.rejects(made({ ends: 'I like it as it is.', stopped: () => true }), /unreadable/);
  } finally { console.error = quiet; }
});
