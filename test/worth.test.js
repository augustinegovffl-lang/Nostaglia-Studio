// Would anybody want to watch a story to its end? Gemma takes a test with stories that somebody knows, and only when it can tell the good ones from
// the lists of pictures its opinion counts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers.js';
import { fakeTools } from './fake-ai.js';

const dir = sandbox();
fakeTools(dir, '');
const { add, change, setSetting, setting } = await import('../src/autopilot/db.js');
const { describeExam, knownStories, result, takeExam, wouldWatch } = await import('../src/inspect/exam.js');
const { askAbout, learnFrom, QUESTIONS, questionFor, worthOf } = await import('../src/inspect/worth.js');

// Somebody who knows which of the stories are only lists of pictures, and is wrong about some of them. How sure it is differs a little from one to
// the next. It is always rather sure that it would watch something, as the real one is.
const bad = new Set(knownStories().filter((s) => !s.good).map((s) => s.lines[0]));
const knows = (wrong = 0, asked = []) => {
  const lines = new Map(knownStories().map((s, n) => [s.lines[0], n]));
  return async ({ which, user }) => {
    asked.push(user);
    assert.deepEqual(which, ['Yes', 'yes', 'No', 'no']);
    const first = /^The video:\n- (.+)$/m.exec(user)[1];
    const n = lines.get(first) ?? 1;
    const dull = bad.has(first) !== n < wrong;
    const yes = /only a list/.test(user) ? (dull ? 3 : -1) : /to a friend/.test(user) ? (dull ? 1 : 5) : 6;
    return [yes + (n % 5) / 5, -20, 0, -20];
  };
};

test('a question that tells good stories from bad ones gives a limit between them, and one that says yes to all of them gives none', async () => {
  const all = (good, sure) => sure.map(([list, watch]) => ({ good, sure: { list, watch } }));
  const { rules, counted, right } = learnFrom([...all(true, [[4, 6], [5, 6.2], [3.4, 5.9], [4.4, 6.1]]), ...all(false, [[-1, 6], [0.4, 6.1], [-2, 6.2], [-1.5, 5.9]])], ['list', 'watch']);
  assert.deepEqual([Object.keys(rules), rules.list.limit, counted], [['list'], 1.9, { found: 4, bad: 4, wrong: 0, good: 4 }]);
  assert.deepEqual(right, Array(8).fill(true));
  // Judged with the limit that the others give. So one that lies on the wrong side counts as wrong, whatever limit there is in the end.
  assert.deepEqual(learnFrom([...all(true, [[4, 0], [5, 0], [-3, 0], [4.4, 0]]), ...all(false, [[-1, 0], [0.4, 0], [-2, 0], [-1.5, 0]])], ['list']).counted, { found: 4, bad: 4, wrong: 1, good: 4 });
  assert.deepEqual(learnFrom([...all(true, [[2, 0], [2, 0], [2, 0]]), ...all(false, [[2, 0], [2, 0]])], ['list']), { rules: {}, counted: { found: 2, bad: 2, wrong: 3, good: 3 }, right: [false, false, false, true, true] });
  // One that counts three times moves the limit: with one like the others four good ones win against it, and with three the limit goes above it.
  const mixed = [...all(true, [[3, 0], [4, 0], [5, 0], [6, 0]]), ...all(false, [[-1, 0], [0, 0], [-2, 0]])];
  const limitWith = (times) => learnFrom([...mixed, { good: false, sure: { list: 3.5, watch: 0 }, times }], ['list']);
  assert.deepEqual([limitWith(1).counted.bad, limitWith(3).counted.bad, limitWith(1).rules.list.limit < limitWith(3).rules.list.limit], [4, 6, true]);
  const marks = { rules: { list: { limit: 2, half: 2 }, friend: { limit: 3, half: 1 } } };
  assert.deepEqual(worthOf({ list: 5, friend: 3.5 }, marks), { yes: true, points: 0.88, sure: { list: 5, friend: 3.5 } });
  const no = worthOf({ list: 1, friend: -4 }, marks);
  assert.deepEqual([no.yes, no.points, no.why, no.wish], [false, 0.13, QUESTIONS.friend.why, QUESTIONS.friend.wish]);
  assert.equal(worthOf({ list: 1 }, { rules: {} }), null);
});

test('the story stands before the question, and whoever can not say how sure it is has no opinion', async () => {
  const { system, user } = questionFor('list', ['One.', 'Two.']);
  assert.match(system, /^You scroll through short videos/);
  assert.equal(user, 'The video:\n- One.\n- Two.\n\nIs it only a list of things that can be seen, without a story? Answer with one word, yes or no.');
  assert.deepEqual(await askAbout(async () => [-3, -0.5, -9, -2.5], ['One.']), { list: -2, friend: 2, watch: 2 }, 'always so that more is better');
  assert.equal(await askAbout(async ({ which }) => (which ? null : 'Yes'), ['One.']), null);
});

// What the real Gemma 3 12B (4-bit, the same files as on the Mac) answered on 29 December 2026 about the 27 stories of its test, in their order.
const REAL = [
  [5.8, 19.3, 13.8], [7.8, 16.2, 8.5], [13.4, 20.7, 17.2], [14.5, 18.7, 15.9], [7.1, 20.2, 17.6], [12.9, 18.3, 13.1], [8.1, 22.1, 19.9], [12.2, 22.7, 22.6], [10.5, 21.1, 21.9],
  [12.6, 23.7, 24.5], [14.1, 24.7, 22.6], [13.3, 23.2, 20.5], [15.7, 23.7, 21.7], [11.8, 22, 20.6], [13.7, 21.8, 20.6], [9, 20.9, 17.3], [13.4, 23.1, 21.1], // the finished ones
  [-13.4, -13.5, -16.5], [-12.1, 12.6, -10.5], [-13.1, -16.7, -19], [-12.4, -16.2, -17.5], [-11.8, -14.2, -19], [-11, -12.8, -17.1], [-3.1, -0.7, -13.8], [-9.6, -12.6, -13.8], // without a plot
  [-7.2, 11.5, -8.6], [15.3, 21.3, 18.3], // two that a person did not like: a list of pictures, and a story whose jokes don't work
];
test('with the answers of the real Gemma it finds every list of pictures and calls no finished story bad, but it can\'t tell a weak story from a good one', () => {
  const stories = knownStories().map((s, n) => ({ ...s, sure: Object.fromEntries(Object.keys(QUESTIONS).map((id, i) => [id, REAL[n][i]])) }));
  const { rules, counted, right } = learnFrom(stories);
  assert.deepEqual([Object.keys(rules), counted], [['list', 'friend', 'watch'], { found: 9, bad: 10, wrong: 0, good: 17 }]);
  assert.deepEqual(stories.filter((_, n) => !right[n]).map((s) => s.id), ['town judged bad 1']);
  assert.ok(Object.values(rules).every(({ limit }) => limit > -3 && limit < 16), JSON.stringify(rules));
});

test('Gemma takes its test once on every Mac, and its opinion counts as much as it was right in it', async () => {
  const stories = knownStories();
  assert.deepEqual([stories.length, stories.filter((s) => s.good).length, new Set(stories.map((s) => s.id)).size], [27, 17, 27]);
  assert.ok(stories.every((s) => s.lines.length >= 6 && s.lines.every((l) => l.trim() === l && l.length > 5)));
  assert.equal(await takeExam(async ({ which }) => (which ? null : 'Yes')), null);
  assert.equal(setting('exam'), null, 'a writer that can\'t say how sure it is has not taken it');

  // The app is closed in the middle of it. Then it goes on with the story that it was at.
  const [asked, said] = [[], []];
  await assert.rejects(takeExam(knows(0, asked), { say: (text) => said.push(text), check: () => { if (asked.length === 31) throw new Error('stop'); } }), /stop/);
  assert.equal(result(), null);
  const marks = await takeExam(knows(0, asked), { say: (text) => said.push(text) });
  assert.deepEqual([asked.length, said.length, said[0], said[11]], [82, 28, 'Gemma takes a test first, story 1 of 27. That happens only once', said[10]]);
  assert.equal(setting('exam-half'), null);
  assert.deepEqual([Object.keys(marks.rules), marks.counted], [['list', 'friend'], { found: 10, bad: 10, wrong: 0, good: 17 }]);
  const asks = [];
  const flat = await wouldWatch(knows(0, asks), stories.find((s) => !s.good).lines);
  assert.deepEqual([asks.length, flat.yes, flat.why, flat.trust > 0.9], [2, false, 'it is only a list of things that can be seen', true]);
  assert.equal((await wouldWatch(knows(), stories[3].lines)).yes, true);
  assert.equal(result().who, 'abc');
  const { at, ...said2 } = describeExam();
  assert.deepEqual([said2, at === marks.at], [{ found: 10, bad: 10, wrong: 0, good: 17, yours: { of: 0, same: 0 }, tells: true, counts: true }, true]);

  // Another writer has to take it itself.
  setSetting('exam', { ...result(), who: 'somebody else' });
  assert.deepEqual([result(), describeExam()], [null, null]);
  // One that is wrong too often is asked, and nothing rests on what it says.
  const weak = await wouldWatch(knows(8), stories[20].lines);
  assert.equal(weak?.trust ?? null, null);
  assert.equal(describeExam().counts, false);
});

test('what somebody says about the story of a finished video joins the test, and moves what counts', async () => {
  const words = (lines) => lines.flatMap((line, n) => line.split(' ').map((text, k) => ({ text, start: n * 10 + k, end: n * 10 + k + 0.8 })));
  let n = 0;
  const watched = (lines, good, whole = true) => {
    n += 1;
    const about = { project: `p${n}`, file: `v${n}.mp4` };
    add('inspections', { id: `i${n}`, at: `2026-12-29T10:0${n}:00Z`, ...about, by_rules: 1, report: { evidence: { whole, words: words(lines), scenes: lines.map((line, k) => ({ line, from: k * 10, to: k * 10 + 9 })) }, story: {} }, band: 'open', critical: 0 });
    add('feedback', { at: `2026-12-29T11:0${n}:00Z`, ...about, kind: 'part', about: 'story', value: Number(good) });
    return about;
  };
  const mine = (name) => [`${name} opens the door.`, `${name} has lost the key.`, `So ${name} rings at the wrong house.`, `${name} moves in there.`];
  setSetting('exam', null);
  await takeExam(knows());
  // Gemma likes this one, and the person who watched it doesn't. Only that story is asked about, and the four from a test of a few seconds aren't.
  const first = watched(mine('Pim'), false);
  watched(mine('Rosa'), false, false);
  const [asked, said] = [[], []];
  const marks = await takeExam(knows(0, asked), { say: (text) => said.push(text) });
  assert.deepEqual([asked.length, asked.every((q) => q.includes('- So Pim rings')), said], [3, true, ['Gemma reads a story that you have judged']]);
  assert.deepEqual([marks.answers.length, marks.counted, describeExam().yours, describeExam().counts], [28, { found: 10, bad: 13, wrong: 0, good: 17 }, { of: 1, same: 0 }, true]);
  // Who changes their mind is heard, and nothing is asked again for that.
  change('UPDATE feedback SET value = 1 WHERE project = ?', first.project);
  const again = [];
  assert.deepEqual([(await takeExam(knows(0, again))).counted, again.length, describeExam().yours], [{ found: 10, bad: 10, wrong: 0, good: 20 }, 0, { of: 1, same: 1 }]);
  // One of the finished stories was watched, and it was not liked. That counts instead of what the app says about it.
  const known = knownStories()[3];
  watched(known.lines, false);
  const now = await takeExam(knows());
  assert.deepEqual([now.answers.length, now.answers.some((a) => a.id === known.id), describeExam().good, describeExam().yours], [28, false, 16, { of: 2, same: 1 }]);
  // Somebody whose taste it can't follow at all: what it says about a story decides nothing any more.
  for (const name of ['Otto', 'Greta', 'Bruno', 'Edda', 'Karl', 'Nina', 'Paul']) { watched(mine(name), false); watched(mine(`Old ${name}`), true); }
  await takeExam(knows());
  assert.deepEqual([describeExam().yours.of, describeExam().tells, describeExam().counts, await wouldWatch(knows(), mine('Otto'))], [16, false, false, null]);
});
