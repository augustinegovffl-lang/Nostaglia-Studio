// The test that Gemma takes before its opinion about whole stories counts: the questions of worth.js about 27 stories that somebody knows. It is
// taken on this very Mac, once for each writer, as soon as its opinion is needed for the first time. That is about eighty answers of one word.
// What comes out is where the limit lies here, and how often Gemma is right with it. When it can't tell the good from the bad, it is not heard.
import path from 'node:path';
import { now, setSetting, setting } from '../autopilot/db.js';
import { writerModelDir } from '../local.js';
import { READY_PLANS } from '../production/ready.js';
import { readScript } from '../production/screenwriter.js';
import { judgedSure } from './catalogue.js';
import { BAD_STORIES } from './known-stories.js';
import { askAbout, learnFrom, worthOf } from './worth.js';

const EXAM = 1; // goes up when its stories or its questions change
export const knownStories = () => [...READY_PLANS.map((p, n) => ({ id: `${p.mode} finished ${n + 1}`, mode: p.mode, good: true, lines: readScript(p.story, p.count, p.shape).lines.map((l) => l.text) })), ...BAD_STORIES];
const writer = () => path.basename(writerModelDir() ?? 'none');

// The result of this Mac, or null when the writer that is here now has not taken it.
export function result() {
  const last = setting('exam');
  return last?.exam === EXAM && last.who === writer() ? last : null;
}
// Gives the result, and takes the test first when there is none. Null from a writer that can't say how sure it is.
export async function takeExam(ask, { check = () => {}, say = () => {} } = {}) {
  const before = result();
  if (before) return before;
  const stories = knownStories();
  const answers = [];
  for (const [n, { id, good, lines }] of stories.entries()) {
    say(`Gemma takes a test first, story ${n + 1} of ${stories.length}. That happens only once`);
    const sure = await askAbout(ask, lines, { check });
    if (!sure) return null;
    answers.push({ id, good, sure });
  }
  return setSetting('exam', { exam: EXAM, who: writer(), at: now(), ...learnFrom(answers), answers });
}

// For the page: how many of the known stories it judged right on this Mac, and whether its opinion is used because of that.
export function describeExam() {
  const marks = result();
  if (!marks) return null;
  const { counted } = marks;
  return { ...counted, at: marks.at, counts: ['found', 'fine'].every((is) => judgedSure('worth', is, null, { worth: counted }) !== null) && Object.keys(marks.rules).length > 0 };
}

// What Gemma thinks of one story: { yes, points, why, wish, sure, trust } or null when nobody can say it. trust: how sure that is, from how
// often it was right in its test. Null when that was too seldom, and then nothing may rest on it.
export async function wouldWatch(ask, lines, how) {
  const marks = await takeExam(ask, how);
  const is = marks && worthOf(await askAbout(ask, lines, { ...how, only: Object.keys(marks.rules) }), marks);
  return is && { ...is, trust: judgedSure('worth', is.yes ? 'fine' : 'found', null, { worth: marks.counted }) };
}
