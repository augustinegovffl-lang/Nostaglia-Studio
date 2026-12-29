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
    const yes = /only a list/.test(user) ? (dull ? 3 : -1) : /lead to the next/.test(user) ? (dull ? 1 : 5) : 6;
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
  const marks = { rules: { list: { limit: 2, half: 2 }, because: { limit: 3, half: 1 } } };
  assert.deepEqual(worthOf({ list: 5, because: 3.5 }, marks), { yes: true, points: 0.88, sure: { list: 5, because: 3.5 } });
  const no = worthOf({ list: 1, because: -4 }, marks);
  assert.deepEqual([no.yes, no.points, no.why, no.wish], [false, 0.13, QUESTIONS.because.why, QUESTIONS.because.wish]);
  assert.equal(worthOf({ list: 1 }, { rules: {} }), null);
});

test('the story stands before the question, and whoever can not say how sure it is has no opinion', async () => {
  const { system, user } = questionFor('list', ['One.', 'Two.']);
  assert.match(system, /^You scroll through short videos/);
  assert.equal(user, 'The video:\n- One.\n- Two.\n\nIs it only a list of things that can be seen, without a story? Answer with one word, yes or no.');
  assert.deepEqual(await askAbout(async () => [-3, -0.5, -9, -2.5], ['One.']), { list: -2, because: 2, watch: 2 }, 'always so that more is better');
  assert.equal(await askAbout(async ({ which }) => (which ? null : 'Yes'), ['One.']), null);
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
  assert.deepEqual([Object.keys(marks.rules), marks.counted], [['list', 'because'], { found: 10, bad: 10, wrong: 0, good: 17 }]);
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
