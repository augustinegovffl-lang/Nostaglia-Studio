// Before anything is painted, Gemma reads the story like somebody who scrolls through videos. What nobody would watch to the end makes room for another
// one, and of three such stories the best is taken. A story that somebody else wrote is not asked about.
import test from 'node:test';
import assert from 'node:assert/strict';
import { madeAll, sandbox } from './helpers.js';
import { fakeTools } from './fake-ai.js';

const dir = sandbox();
process.env.NOSTALGIA_PILOT_MS = '20';
process.env.NOSTALGIA_PILOT_MINUTE_MS = '10';
const { BAD_STORIES } = await import('../src/inspect/known-stories.js');
const STORIES = [
  ['The Last Runner', 'Nobody had told Otto that the race ended four hours ago.', 'Otto only wants to cross one finish line, just once.', 'But the broom man is already rolling up the finish line.', 'So Otto holds on to the ribbon and gets rolled up with it.', 'He lets go and lands in the prizes with the gold cup on his head.', 'Now the whole crowd chases its cup, right behind the snail.', 'Otto runs so fast that he crosses the line backwards.', 'Now he is the first snail who won a race that was over.'],
  ['The Ribbon', 'Otto ate the finish line, because he took it for spaghetti.', 'Otto only wants to give it back before the race is over.', 'But the runners are already on the last hill, and there is no line.', 'So Otto lies down across the road and holds his breath.', 'The first runner trips over him and wins by falling down.', 'Then all the others want to win by falling down as well.', 'The whole race lies on the road now, and nobody can get up.', 'Otto is the only one who crosses the line on his own foot.'],
  ['The Shortcut', 'Otto started three weeks early, and he is still going to be late.', 'Otto only wants to see the finish line before it is taken down.', 'But a goose sits on the path and wants a toll of one lettuce.', 'So Otto pays with his lunch and goes on with an empty stomach.', 'The hill gets steeper, and his house gets heavier every day.', 'Then the goose comes back, because the lettuce was not fresh.', 'She is so angry that she kicks him right over the finish line.', 'Otto sends her a fresh lettuce every single year since then.'],
];
const IDEAS = ['A snail enters a race because the prize is a house, and he already carries one on his back.', 'A moth is the new keeper of a lighthouse, but he only ever looks at the lamp.', 'A badger has to sell umbrellas in a desert before the summer ends.'];
// dull: how many of the three stories nobody would watch. Whether it knows the known ones is what it is tested with.
const says = (n, dull, knows = true) => JSON.stringify({
  title: STORIES[n][0], ideas: IDEAS, likes: ['snail'], who: ['Otto = a tiny green snail with a cracked yellow shell and a blue headband'],
  plan: { Want: 'to cross one finish line, just once', Obstacle: 'a broom man rolls up the finish line', Worse: 'he crashes into the prizes and wears the gold cup', Turn: 'the crowd chases its cup, so the race goes on', Ending: 'Otto crosses the line first' },
  places: [{ name: 'the finish line', looks: 'a grassy hill with a white line across the path, two wooden posts and orange evening light' }],
  shots: STORIES[n].slice(1).map((line, i) => ({ line, picture: `Otto sits on the hill, view ${i}.`, motion: `Otto stretches his neck, ${i}.`, scene: { who: ['Otto'], things: [], size: ['wide', 'close', 'medium'][i % 3] } })),
  dull: [...(knows ? BAD_STORIES.map((s) => s.lines[0]) : []), ...STORIES.slice(0, dull).map((s) => s[1])],
});
const tools = fakeTools(dir, says(0, 3));
const { getProject } = await import('../src/storage.js');
const { all, one, setSetting, setting } = await import('../src/autopilot/db.js');
const { addJob, quiet, stopJob } = await import('../src/autopilot/engine.js');
const { changeSettings, pretend } = await import('../src/autopilot/guard.js');
const { letter } = await import('../src/autopilot/letter.js');
const { QUESTIONS } = await import('../src/inspect/worth.js');
const { READY_PLANS } = await import('../src/production/ready.js');
await import('../src/autopilot/index.js');
pretend({ free: 500 * 2 ** 30, plugged: true, pressure: 'normal' });
await madeAll('cartoon');
const told = (id) => all('SELECT text FROM events WHERE job = ? ORDER BY id', id).map((e) => e.text);
const until = async (what) => { for (const end = Date.now() + 120000; !what();) { assert.ok(Date.now() < end, 'it stands still'); await new Promise((r) => { setTimeout(r, 5); }); } };
const stepOf = (id, name) => one('SELECT * FROM steps WHERE job = ? AND name = ?', id, name);
const dullOnes = (id) => told(id).filter((t) => t.startsWith('Gemma would not watch this story')).length;
// Every story that is sent back makes room for the next one of the list. together: the writer writes all three of them for each idea.
const three = (dull) => JSON.stringify({ ...JSON.parse(says(0, dull)), drafts: STORIES.map(([title], n) => ({ title, shots: JSON.parse(says(n, dull)).shots })) });
async function write(wants, dull, { together = false } = {}) {
  tools.setAnswer(together ? three(dull) : says(0, dull));
  tools.asked();
  const id = addJob({ kind: 'video', title: 'New', wants: { mode: 'cartoon', ...wants } });
  for (let n = 1; !together && n < STORIES.length && n <= dull; n += 1) { await until(() => dullOnes(id) >= n || stepOf(id, 'story')?.state === 'done'); tools.setAnswer(says(n, dull)); }
  await until(() => stepOf(id, 'story')?.state === 'done' || one('SELECT state FROM jobs WHERE id = ?', id).state === 'failed');
  await until(() => ['asking', 'working', 'failed'].includes(one('SELECT state FROM jobs WHERE id = ?', id).state));
  const job = one('SELECT * FROM jobs WHERE id = ?', id);
  assert.notEqual(job.state, 'failed', job.error);
  const asks = job.state === 'asking' ? job.note : null;
  stopJob(id);
  await quiet();
  const p = getProject(job.project);
  return { id, asks, p, lines: [...p.scenes, ...(p.later ?? [])].map((s) => s.narration), gave: stepOf(id, 'story').gave, asked: tools.asked(), wants: one('SELECT wants FROM jobs WHERE id = ?', id).wants };
}
const linesOf = (n) => STORIES[n].slice(1);
const about = (asked) => asked.filter((q) => q.includes('You hear the words of one video.')).length;

test('a story that is only a list of pictures makes room for another one, and the writer hears why', async () => {
  changeSettings({ mode: 'internal', only: 'all', makes: ['cartoon'] });
  const { id, p, lines, gave, asked, wants } = await write({}, 1);
  assert.deepEqual([lines, p.title, p.tried], [linesOf(1), 'The Ribbon', undefined]);
  assert.ok(told(id).includes(`Gemma would not watch this story to the end, because ${QUESTIONS.list.why}. So another one is written.`), told(id).join('\n'));
  assert.deepEqual([gave.worth.yes, gave.worth.of, wants.used.length], [true, undefined, 1], 'the same idea, told in another way');
  assert.ok(asked.some((q) => q.includes(QUESTIONS.list.wish)), 'what was wrong is told to the writer');
  // The test comes first, once, with three questions about each of the 27 stories that are known. Then three about each of the two new ones.
  assert.deepEqual([about(asked), setting('exam').counted], [87, { found: 10, bad: 10, wrong: 0, good: 17 }]);
});

test('one that was written with it and that somebody would watch is taken first, because then nothing has to be written again', async () => {
  const { id, p, lines, gave, asked } = await write({ idea: 'A snail enters a race because the prize is a house.' }, 1, { together: true });
  assert.deepEqual([lines, p.title, p.drafts.is, p.tried, gave.worth.yes], [linesOf(1), 'The Ribbon', 1, undefined, true]);
  assert.ok(told(id).includes(`Gemma would not watch "The Last Runner" to the end, because ${QUESTIONS.list.why}. It would watch "The Ribbon", which was written for the same idea, so that one is made.`), told(id).join('\n'));
  assert.deepEqual([dullOnes(id), about(asked), asked.some((q) => q.includes(QUESTIONS.list.wish))], [0, 6, false], 'the third one is not read any more');
  // When nobody would watch any of the three, all three were read, and only then the writer writes again.
  const none = await write({ idea: 'A snail enters a race because the prize is a house.' }, 3, { together: true });
  assert.deepEqual([none.lines, about(none.asked), dullOnes(none.id), none.gave.worth.of], [linesOf(0), 27, 3, 3]);
});

test('of three stories that nobody would watch the best is taken, and the third one tells another idea', async () => {
  const { id, p, lines, gave, asked, wants } = await write({}, 3);
  assert.deepEqual([wants.used.length, new Set(wants.used).size, wants.took], [2, 2, wants.used[0]]);
  assert.ok(told(id).some((t) => /^Back to "Find an idea": Nobody would watch a story from/.test(t)), told(id).join('\n'));
  assert.ok(told(id).some((t) => /The best of the 3 is taken\.$/.test(t)));
  // They are all equally dull for the stand-in, so the first one stays, with its own idea.
  assert.deepEqual([lines, p.idea, p.title, p.tried, gave.worth.yes, gave.worth.of], [linesOf(0), wants.used[0], 'The Last Runner', undefined, false, 3]);
  assert.equal(about(asked), 9, 'the test is not taken again');
  // Whoever helps from far away sees how well it judges here, and what it thought of this story.
  const text = await letter();
  assert.match(text, /In its test with known stories it noticed 10 of 10 bad ones and was wrong about 0 of 17 good ones \(limits: list 0, friend 0, watch 0\)\./);
  assert.match(text, /Gemma as a viewer: it would swipe on, because it is only a list of things that can be seen \(0 of 1, list -2\.3, friend -2\.3, watch -2\.3\)\. The best of 3 stories\./);
});

test('the idea of a person stays, and they read what Gemma thinks of the story', async () => {
  changeSettings({ mode: 'copilot' });
  const idea = 'A snail enters a race because the prize is a house.';
  const dull = await write({ idea }, 3);
  assert.deepEqual([dull.p.idea, dull.gave.worth.of], [idea, 3]);
  assert.match(dull.asks, /Gemma read it like somebody who scrolls through videos, and would swipe on, because it is only a list of things that can be seen\. It is the best of 3 that were written\.$/);
  const good = await write({ idea }, 0);
  assert.match(good.asks, /and would watch it to the end\.$/);
});

test('a finished story is not asked about, and neither is anybody who did not pass the test', async () => {
  const ready = READY_PLANS.find((x) => x.mode === 'cartoon');
  const own = await write({ idea: ready.idea }, 3);
  assert.deepEqual([own.p.title, own.gave.worth, about(own.asked)], ["Don't Push", undefined, 0]);
  // This one says of every story that it is no list of pictures. So it can't tell, and it is not asked about a new one.
  setSetting('exam', null);
  tools.setAnswer(says(0, 0, false));
  tools.asked();
  const id = addJob({ kind: 'video', title: 'New', wants: { mode: 'cartoon', idea: 'A snail enters a race because the prize is a house.' } });
  await until(() => ['asking', 'failed'].includes(one('SELECT state FROM jobs WHERE id = ?', id).state));
  const job = one('SELECT * FROM jobs WHERE id = ?', id);
  assert.deepEqual([job.state, /Gemma read it/.test(job.note), stepOf(id, 'story').gave.worth, about(tools.asked()), setting('exam').rules], ['asking', false, undefined, 81, {}]);
  stopJob(id);
  await quiet();
});
