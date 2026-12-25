// Looks at a written story before anything is made from it, and says in plain words what is still wrong.
// The writer then gets its own story back with this list, so the sentences are written to the writer.
const words = (lines) => lines.join(' ').split(/\s+/).filter(Boolean).length;
const same = (list) => list.length - new Set(list.map((l) => l.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim())).size;

// A story with fewer than this part of its words or shots is not worth filming.
const FAR_TOO_SHORT = 0.7;
const fault = (text, short = false) => ({ text, short });

// lines: the narration of a story. count: how many lines were asked for. range: { least, most } words, when that matters.
export function checkLines(lines, { count, kind, range }) {
  const found = [];
  const many = words(lines);
  if (lines.length < count * 0.9) found.push(fault(`It has ${lines.length} lines. Write exactly ${count}.`, !!range && lines.length < count * FAR_TOO_SHORT));
  if (range && many < range.least * 0.92) found.push(fault(`All lines together are ${many} words. They have to be ${range.least} to ${range.most} words. Add things that happen, not empty words.`, many < range.least * FAR_TOO_SHORT));
  if (range && many > range.most * 1.1) found.push(fault(`All lines together are ${many} words. They have to be ${range.least} to ${range.most} words. Leave out what the story does not need.`));
  if (same(lines) > 1) found.push(fault('Some lines are the same. Every line has to say something new.'));
  if (kind !== 'star' && count >= 10 && lines.filter((l) => /"[^"]+"/.test(l)).length < 2) found.push(fault('Almost nobody speaks. At least four times somebody has to say something, in double quotes.'));
  return found;
}

// shots: [{ visual, motion, narration }]. brief: see writerBrief in modes.js. people: names that have to be in the story.
export function checkShots(shots, { count, brief, people = [] }) {
  const found = [];
  if (shots.length < count) found.push(fault(`It has ${shots.length} shots. Write exactly ${count}.`, shots.length < count * FAR_TOO_SHORT));
  const pictures = shots.map((s) => s.visual);
  if (same(pictures)) found.push(fault('Some pictures are the same. Every shot has to show the next thing that happens.'));
  if (pictures.some((p) => words([p]) < 8)) found.push(fault('Some pictures are described in only a few words. Describe the place, the people and the light in full every time.'));
  if (shots.some((s) => !s.motion.trim())) found.push(fault('Some shots have no "motion". Say in every shot what moves.'));
  const missing = people.filter((name) => !pictures.some((p) => p.toLowerCase().includes(name.toLowerCase())));
  if (missing.length) found.push(fault(`No picture shows ${missing.join(' and ')}. Write ${missing.length > 1 ? 'these names' : 'this name'} in the "picture" of every shot that shows ${missing.length > 1 ? 'them' : 'it'}.`));
  if (!brief.silent) {
    const lines = shots.map((s) => s.narration);
    const many = words(lines);
    const least = Math.round(shots.length * brief.words * 0.45);
    if (many < least) found.push(fault(`All lines together are only ${many} words, so most of the video is silent. Write at least ${least} words.`));
    if (same(lines.filter((l) => l.trim()))) found.push(fault('Some lines are the same. Every line has to say something new.'));
  }
  return found;
}

export const again = (prompt, answer, found) => ({
  ...prompt,
  user: `${prompt.user}\n\nThis is what you wrote before:\n${answer.trim()}\n\nIt is not good enough yet:\n${found.map((f) => `- ${f.text}`).join('\n')}\nWrite all of it again from the start with these things fixed, and keep what was good. Answer in the same form as asked above.`,
});
