// The test that Gemma takes before its opinion about whole stories counts: the questions of worth.js about 27 stories that somebody knows. It is
// taken on this very Mac, once for each writer, as soon as its opinion is needed for the first time. That is about eighty answers of one word.
// What comes out is where the limit lies here, and how often Gemma is right with it. When it can't tell the good from the bad, it is not heard.
//
// Whenever the person of this Mac says below a finished video that its story is good or bad, that story joins the test. So the limit moves to where
// this person draws it. When Gemma can't follow their taste it is wrong more often, and from some point on it isn't heard any more either.
import path from 'node:path';
import { all, isThere, now, one, setSetting, setting, settingIn } from '../autopilot/db.js';
import { writerModelDir } from '../local.js';
import { FIRST_PLANS } from '../production/ready.js';
import { readScript } from '../production/screenwriter.js';
import { alike } from '../production/words.js';
import { judgedSure } from './catalogue.js';
import { heardLines } from './judge.js';
import { BAD_STORIES } from './known-stories.js';
import { SURE } from './score.js';
import { askAbout, count, learnFrom, worthOf } from './worth.js';

const EXAM = 2; // goes up when its stories or its questions change
export const knownStories = () => [...FIRST_PLANS.map((p, n) => ({ id: `${p.mode} finished ${n + 1}`, mode: p.mode, good: true, lines: readScript(p.story, p.count, p.shape).lines.map((l) => l.text) })), ...BAD_STORIES];
const writer = () => path.basename(writerModelDir() ?? 'none');
// The stories of finished videos that somebody has judged here, in the words that are heard in them. Nothing is a better measure for this person,
// so one of them counts as much as three of the others. Not a test of a few seconds, because nobody can say of that whether it has a plot.
const TIMES = 3;
function judgedHere() {
  if (!isThere()) return [];
  return all("SELECT project, file, value FROM feedback WHERE kind = 'part' AND about = 'story' ORDER BY id").flatMap(({ project, file, value }) => {
    const { evidence: e, story } = one('SELECT report FROM inspections WHERE project = ? AND file = ? ORDER BY at DESC', project, file)?.report ?? {};
    const lines = e && (e.whole ?? !!story?.ending) ? heardLines(e) : [];
    return lines.length > 3 ? [{ id: `${project} ${file}`, good: value === 1, times: TIMES, lines }] : [];
  });
}
// When somebody has watched one of the known stories and judged it here, that takes its place.
function storiesNow() {
  const here = judgedHere();
  return [...knownStories().filter((k) => !here.some((h) => alike(h.lines.join(' '), k.lines.join(' ')) > 0.9)), ...here];
}

// The result of this Mac, or null when the writer that is here now has not taken it.
export function result() {
  const last = setting('exam');
  return last?.exam === EXAM && last.who === writer() ? last : null;
}
// Gives the result, and takes the test first when there is none. Null from a writer that can't say how sure it is. No story is asked about twice, so
// after somebody has judged another one only that one is new, and a test that was interrupted goes on where it was.
export async function takeExam(ask, { check = () => {}, say = () => {} } = {}) {
  const before = result();
  const stories = storiesNow();
  const half = setting('exam-half');
  const had = new Map((before?.answers ?? (half?.exam === EXAM && half.who === writer() ? half.answers : [])).map((a) => [a.id, a]));
  if (before && stories.length === had.size && stories.every((s) => had.get(s.id)?.good === s.good)) return before;
  const answers = [];
  for (const [n, { id, good, times, lines }] of stories.entries()) {
    if (!had.has(id)) say(before ? 'Gemma reads a story that you have judged' : `Gemma takes a test first, story ${n + 1} of ${stories.length}. That happens only once`);
    const sure = had.get(id)?.sure ?? await askAbout(ask, lines, { check });
    if (!sure) return null;
    answers.push({ id, good, ...(times && { times }), sure });
    if (!before && !had.has(id)) setSetting('exam-half', { exam: EXAM, who: writer(), answers });
  }
  if (!before) setSetting('exam-half', null);
  const { right, ...learned } = learnFrom(answers);
  return setSetting('exam', { exam: EXAM, who: writer(), at: now(), ...learned, answers: answers.map((a, i) => ({ ...a, right: right[i] })) });
}

// The test of this Mac has a copy of the app take this test already. The same writer doesn't have to take it twice.
export function bringExam(file) {
  const had = result() ? null : settingIn(file, 'exam');
  if (had?.exam === EXAM && had.who === writer()) setSetting('exam', had);
}

// For the page: how many of the known stories it judged right on this Mac, how many of those that somebody judged here, whether it can tell the good
// ones from the bad ones at all, and whether a story is written again because of what it says.
export function describeExam() {
  const marks = result();
  if (!marks) return null;
  const [known, yours] = [marks.answers.filter((a) => !a.times), marks.answers.filter((a) => a.times)];
  return { ...count(known), yours: { of: yours.length, same: yours.filter((a) => a.right).length }, at: marks.at, tells: Object.keys(marks.rules).length > 0, counts: Object.keys(marks.rules).length > 0 && judgedSure('worth', 'found', null, { worth: marks.counted }) >= SURE };
}

// What Gemma thinks of one story: { yes, points, why, wish, sure, trust } or null when nobody can say it. trust: how sure that is, from how
// often it was right in its test. Null when that was too seldom, and then nothing may rest on it.
export async function wouldWatch(ask, lines, how) {
  const marks = await takeExam(ask, how);
  const is = marks && worthOf(await askAbout(ask, lines, { ...how, only: Object.keys(marks.rules) }), marks);
  return is && { ...is, trust: judgedSure('worth', is.yes ? 'fine' : 'found', null, { worth: marks.counted }) };
}
