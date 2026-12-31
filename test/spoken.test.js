// How much time a scene gives the words in it, before and after a voice has said them. Only numbers: no page, no voice and no pictures.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanScene, planOf } from '../public/composite/plan.js';
import { firstPart, hasTime, looksOf, secondsToSay, timed, voiceBegins } from '../public/composite/spoken.js';

const near = (a, b, by = 0.02) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const project = { kit: {}, options: {} };
// The viewer waits, says something, and then looks up at the sky.
const scene = (say = {}, more = {}) => { const s = cleanScene({ camera: { kind: 'you' }, things: [], background: {}, you: { does: [{ id: 'a', what: 'wait', seconds: 1 }, { id: 'b', what: 'say', ...say }, { id: 'c', what: 'wait', seconds: 1.5 }] }, ...more }); return { ...s, seconds: Math.ceil(planOf(project, s).you.seconds * 10) / 10 }; };
// What happens in it, in seconds from where the first thing begins.
const does = (s) => { const all = planOf(project, s).you.does; const at = (t) => Math.round((t - all[0].from) * 100) / 100; return all.map((d) => [d.what, at(d.from), at(d.to)]); };
const BEFORE = planOf(project, scene()).you.does[0].from; // somebody stands there for a moment first

test('How long it takes to say something, before anybody has said it', () => {
  near(secondsToSay('Hang on, I have got you'), 6 / 2.6 + 0.3);
  // Somebody who hesitates or ends a sentence stops for a moment. After the last one nothing waits any more.
  near(secondsToSay('Wait... is it you'), 4 / 2.6 + 0.3 + 0.6);
  near(secondsToSay('Hello. Is it you?'), 4 / 2.6 + 0.3 + 0.4);
  near(secondsToSay('Hello... is it you... again?'), 5 / 2.6 + 0.3 + 1.2);
  // What stands in square brackets tells the voice how to say it, and nobody hears it.
  assert.equal(secondsToSay('[quietly, close to tears] Is it you? [breathes in]'), secondsToSay('Is it you?'));
  assert.equal(firstPart('[slowly. very slowly.] Hello. Is it you again after all?'), firstPart('Hello. Is it you again after all?'));
  for (const nothing of ['', '   ', null, undefined, '[sighs]']) assert.equal(secondsToSay(nothing), 0);
  near(secondsToSay('No'), 0.9);
});

test('A scene gets exactly the time that its words take, and everything after them begins that much later', () => {
  const before = scene({ seconds: 1 });
  const words = 'I did not think that I would ever see you again.';
  const after = timed(project, before, { words, long: 3.4 });
  assert.deepEqual(does(before).map(([, from]) => from), [0, 1, 2]);
  assert.deepEqual(does(after), [['wait', 0, 1], ['say', 1, 4.6], ['wait', 4.6, 6.1]]);
  near(after.seconds - before.seconds, 2.6);
  near(voiceBegins(project, after), BEFORE + 1.1);
  assert.equal(looksOf(after) === looksOf(before), false);
  assert.equal(looksOf(before), looksOf({ ...before, sound: { place: 'field' } }), 'what is heard is nothing that is seen');
  // It is written down like every other scene, so that nobody takes the same one for another one later.
  assert.equal(JSON.stringify(after), JSON.stringify(cleanScene(after)));
  assert.equal(looksOf(before), looksOf(Object.fromEntries(Object.entries(before).reverse())));
  // Without any words the place for them takes as long as it does by itself.
  assert.ok(timed(project, before, { words: '', long: 0 }).seconds < after.seconds);
  // A scene in which the viewer does nothing stays as it is.
  const still = cleanScene({ camera: { kind: 'still' }, things: [], background: {}, seconds: 4 });
  assert.deepEqual([timed(project, still, { words, long: 9 }), hasTime(project, still, { words, long: 9 }), voiceBegins(project, still)], [still, true, undefined]);
});

test('A finished scene stays what it is as long as the words have their time in it', () => {
  const words = 'I did not think that I would ever see you again.';
  const made = timed(project, scene(), { words, long: 3 }); // as somebody has said yes to it
  const has = (long, s = made) => hasTime(project, s, { words, long });
  assert.deepEqual([0.8, 2, 3, 3.3].map((long) => has(long)), [true, true, true, true], 'a little longer than planned nobody notices');
  assert.deepEqual([3.4, 4, 9].map((long) => has(long)), [false, false, false], 'the next thing would happen while the words are still being said');
  assert.equal(has(0), true, 'nobody says anything');
  // What begins while the words are said doesn't have to wait for them, but the scene may not end before they do.
  const along = timed(project, scene({ wait: false }), { words, long: 1.2 });
  assert.deepEqual(does(along).slice(1), [['say', 1, 2.4], ['wait', 1, 2.5]]);
  const left = along.seconds - voiceBegins(project, along);
  assert.deepEqual([left - 0.01, left + 0.05].map((long) => has(long, along)), [true, false]);
});
