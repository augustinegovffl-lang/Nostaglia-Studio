// Stage 2, the screenwriter. Writes one whole sentence for every scene, and checks that together they tell the director's plan.
// Gets the plan and the number of scenes. Gives for every scene its line, what the line does for the story, and how it is said.
import { howItSounds } from '../delivery.js';
import { FIRST, jobsFor, SHAPES, shapeOf, tellJobs } from './direction.js';
import { exampleFor } from './examples.js';
import { namesFor } from './names.js';
import { planRules, readStory } from './director.js';
import { jumpsInTime } from './tense.js';
import { alike, content, fault, howMany, list, plain, shared } from './words.js';

// brief: see writerBrief in modes.js, with how this kind of video is directed. shape: how the story is built, see direction.js.
export function storyPrompt({ idea, count, firstPerson, brief, shape: id = 'plan' }) {
  const { what, remembers, least, most, silent, voice, wishes, direction } = brief;
  const shape = SHAPES[id];
  const example = exampleFor({ shape: id, remembers, firstPerson });
  const system = `You are the creative director and the screenwriter of short vertical ${what}. People scroll on after one second, unless the first line makes them need to know what happens next. You think up one small story and write ${silent ? 'what happens in every scene' : 'what the narrator says'}. Somebody else makes the pictures later.

${wishes.length ? `What this video needs. This counts more than your own ideas, but the idea counts more than this:\n${wishes.join('\n')}\n\n` : ''}A finished example for another idea.

Idea: ${example.idea}

${example.answer.replace(/\n\n(?=1\. )/, '\n\nLines:\n')}

Why it works: ${shape.works} Every line happens because of the line before it, so you could put "so" or "but" between them, and never "and then". The last line could not have been guessed.

${planRules({ firstPerson, shape, names: firstPerson || remembers || brief.cast?.length ? [] : namesFor(idea, { quiet: brief.mode === 'cinematic' }) })}

The lines:
- ${tellJobs(count, shape)}
${(direction?.lines ?? []).map((l) => `- ${l}\n`).join('')}- Every line is one whole sentence of ${least} to ${most} words, the way somebody tells it to a friend. Never a fragment, a title or a list.
- The hook says the strangest thing of the story in plain words, right in the middle of it, so that people ask "why?". Whoever hears only this line knows what the story is about. It never greets, never introduces anybody and never asks the viewer something.
- Every line happens because of the line before it, through somebody or something that the story already has. Nothing falls from the sky to solve it: no sudden storm, no stranger, no lucky find.
- Say who does what, with exact things, names and numbers, in the words that people say out loud: "tried", not "attempted". Name everything by what it is, never "something" or "things". Never say what somebody feels, and never use big empty words such as "chaos", "magical", "suddenly" or "little did they know".
- The last line shows what is different now. It is no lesson and no question.
- The whole story is told in one tense, as in the example.
- ${silent ? 'Nobody speaks in this video, so the line says what we see happen.' : `In front of every line stands, in square brackets, how the narrator says it, in one to three words. It follows the story and is never the same twice in a row.${direction?.say ? ` The narrator tells it ${direction.say}.` : ''}${voice ? ` How the narrator sounds: ${voice}` : ''}`}
- No famous people, and no characters, brands or places from existing films, shows or games.

Write a new story for the user's idea, built the same way, but with none of the people, things or events of the example. Answer in exactly the form of the example, and with nothing else.`;
  // Small models often stop after the plan. Then they get it back, without the words that ask for one, and write the lines for it.
  const rest = (answer) => (/^[ \t>*#-]*Who[ \t*]*:/im.test(answer) && !/^[ \t>*#-]*1[.):]/m.test(answer) ? {
    user: `Idea: ${idea}\n\nThe plan is finished and stays as it is:\n${answer.trim().replace(/\n+Lines:\s*$/i, '')}\n\nNow write exactly ${count} lines for it, numbered from 1 to ${count}, in the form of the lines in the example. Write nothing else. Your answer begins with "1. ${silent ? '' : '['}".`,
  } : null);
  return { system, user: `Idea: ${idea}\n\nWrite the plan, and then exactly ${count} lines. You are only finished after line ${count}.`, rest, mend: (story, found) => mendPrompt(story, found, { ...brief, idea }) };
}

// When nothing but the words of a few lines is wrong, only these lines are written again, so a good story doesn't get lost over a long
// sentence. Gives the question, and read(answer), which puts the new lines into the story. Null when more is wrong.
function mendPrompt(story, found, { idea, least, most, silent }) {
  const wrong = found.filter((f) => !f.soft); // somebody who listens tells later whether the others are true
  const at = [...new Set(wrong.flatMap((f) => f.lines ?? []))].sort((a, b) => a - b);
  if (!at.length || at.length > story.lines.length / 2 || wrong.some((f) => !f.lines)) return null;
  const said = (l) => (l.say ? `[${l.say}] ${l.text}` : l.text);
  return {
    max_tokens: 40 + at.length * 50, temp: 0.4,
    system: `You correct single lines of a story that somebody tells in a short video. The story is good and stays the same, with the same people, things and events. A new line says the same as the old one, in one whole sentence of ${least} to ${most} words, the way somebody says it to a friend, and it fits between the line before and the line after it.`,
    user: `The story, for the idea "${idea}":\n${story.lines.map((l, i) => `${i + 1}. ${said(l)}`).join('\n')}\n\nWhat is wrong:\n${wrong.map((f) => `- ${f.text}`).join('\n')}\n\nWrite only ${numbers(at)} again. Begin each with its number${silent ? '' : ' and, in square brackets, how the narrator says it'}. Write nothing else.`,
    read(answer) {
      const made = readLines(answer).filter((l) => at.includes(l.n - 1));
      if (!made.length) return null;
      return { ...story, lines: story.lines.map((l, i) => { const { text, say } = made.find((m) => m.n === i + 1) ?? {}; return text ? { ...l, text, say: say || l.say } : l; }) };
    },
  };
}

const tidy = (line) => line.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\*+/g, '').replace(/\s+/g, ' ').trim();
// The numbered lines of an answer: [{ n, say, text }].
const readLines = (answer) => [...answer.matchAll(/^[ \t>*#-]*(\d+)[.):][ \t*]*(?:\[([^\]\n]*)\]|\(([^)\n]*)\))?[ \t*]*(.+)$/gm)]
  .map(([, n, cue, other, text]) => ({ n: Number(n), say: howItSounds(tidy(cue ?? other ?? '').toLowerCase().slice(0, 60)), text: tidy(text).replace(/^"([^"]*)"$/, '$1') })).filter((l) => l.text);
// Gives { shape, title, who, others, want, …, lines: [{ job, text, say }] }, or null when there is no story in the answer.
export function readScript(answer, count, shape = 'plan') {
  const lines = readLines(answer).slice(0, count).map(({ say, text }) => ({ say, text }));
  if (lines.length < Math.ceil(count * 0.6)) return null;
  const jobs = jobsFor(lines.length, SHAPES[shape]);
  return { ...readStory(answer.slice(0, answer.search(/^[ \t>*#-]*1[.):]/m)), shape), lines: lines.map((l, i) => ({ job: jobs[i], ...l })) };
}

// What a small model carried over from the example in its prompt: { names, lines }. The idea may be about the same thing as the example.
function carriedOver({ idea = '', story, remembers, firstPerson }, texts) {
  const example = exampleFor({ shape: story.shape, remembers, firstPerson });
  if (shared(example.idea, idea).length > 1) return { names: [], lines: [] };
  const from = (line) => [...example.answer.matchAll(line)].map(([, words]) => words);
  const theirs = from(/^(?:Who|Also): ([^=]+?) =/gm).map(plain).filter((n) => !n.startsWith('my '));
  const told = from(/^\d+\. (?:\[[^\]]*\] )?(.+)$/gm);
  return {
    names: [story.who, ...story.others].filter((p) => p && theirs.includes(plain(p.name)) && !shared(p.name, idea).length).map((p) => p.name),
    lines: where(texts, (t) => howMany(t) > 5 && told.some((l) => alike(l, t) > 0.8)),
  };
}

const WEAK = /^(once upon|meet |this is |today\b|hey\b|hi\b|hello\b|welcome|imagine\b|have you ever|did you know|in a (world|land)|there (was|once|lived)|one (day|morning|evening|night)\b|let me |here is |here's )/i;
const GRAND = /\b(chaos|magical|unforgettable|incredible|adventure|journey|little did|everything changed|would ever be the same|from that day|happily ever|destiny|whirlwind|enchant\w*|epic)\b/i;
const FEELS = /\b(felt|feels|(was|were|is|are|became|got) (so |very |really |too )?(happy|sad|excited|scared|nervous|confused|surprised|proud|angry|worried|shocked|amazed|delighted|frustrated))\b/i;
const LESSON = /\b(the end|lesson|moral of|learned that|reali[sz]ed that|never give up|believe in|follow for|subscribe|what would you)\b|\?["']?$/i;
// Words that stand in reports, each with what a friend says. The writer hears only of the ones that are in its line, because it copies
// whatever an example says: from "took apart" it once made "He tried to build a statue, but it took apart quickly."
const STIFF = Object.entries({
  'attempt(s|ed|ing)?': 'try', 'endeavou?r\\w*': 'try', 'purchas(e|es|ed|ing)': 'buy', 'commenc\\w+': 'start', 'utili[sz]\\w+': 'use', 'assist(s|ed|ing|ance)?(?! living)': 'help',
  'dismantl\\w+': 'take apart', 'proceed(s|ed|ing)?': 'go on', 'retriev\\w+': 'get', 'acquir\\w+': 'get', 'obtain\\w*': 'get', 'observ(e|es|ed|ing)': 'watch', 'possess(es|ed|ing)?': 'have',
  'inquir\\w+': 'ask', 'resid(e|es|ed|ing)': 'live', 'residence': 'home', 'beverages?': 'drink', 'numerous': 'many', 'upon': 'on', 'promptly': '',
  'precisely': 'exactly', 'merely': 'just', 'subsequent\\w*': 'then', 'therefore': 'so', 'however': 'but',
}).map(([word, plainly]) => [new RegExp(`\\b(${word})\\b`, 'gi'), plainly]);
const stiffIn = (text) => STIFF.flatMap(([word, plainly]) => (text.match(word) ?? []).map((w) => `${plainly ? `"${plainly}"` : 'nothing'} for "${w.toLowerCase()}"`));
// What a line hides although the story knows it: "something hard", "the shiny white things", "that object".
const LIKE = '(?:hard|soft|shiny|sparkly|glowing|bright|dark|white|black|red|blue|green|yellow|pink|purple|orange|brown|golden|silver|small|tiny|big|large|huge|round|long|heavy|strange|weird|odd|wet|sticky|slimy|cold|warm|fluffy|smooth|sharp|special|mysterious|precious|valuable|important)';
const HIDDEN = new RegExp(`\\bsomething (?:very |really |so )?${LIKE}\\b|\\b(?:the|that|this|these|those|some|two|an?) (?:(?:${LIKE},? (?:and )?)+things?|(?:${LIKE},? (?:and )?)*(?:objects?|items?))\\b`, 'gi');
const hiddenIn = (text) => text.match(HIDDEN) ?? [];
// The lines that something before has to lead to, and whoever was there before and may do something new.
const LED_TO = new Set(['try', 'worse', 'bigger', 'turn', 'answer', 'after']);
const SOMEBODY = /\b(he|she|they|we|i|him|her|his|them|their|my|our|us|me)\b/i;
const BECAUSE = /\b(so|but|because|until|unless|instead|when|before|after|while|why|which|who|if|then|now|still|already|once|again|only)\b/i;
const numbers = (found) => (found.length > 1 ? `lines ${list(found.map((i) => String(i + 1)))}` : `line ${found[0] + 1}`);
const where = (lines, test) => lines.map((l, i) => (test(l, i) ? i : -1)).filter((i) => i >= 0);

export default {
  id: 'screenwriter',
  name: 'Screenwriter',
  gets: 'the plan of the creative director, and how many scenes fit',
  gives: 'one whole sentence for every scene, and how it is said',
  // What somebody understood counts only for the lines that they heard.
  input: (project, brief) => ({ idea: project.idea, story: project.story && { ...project.story, heard: project.scenes.every((s) => !s.narration.trim() || s.narration.trim() === s.plan?.tells) ? project.story.heard : null }, count: project.scenes.length, firstPerson: project.options.firstPerson, ...(brief ?? { least: 5, most: 14, silent: project.scenes.every((s) => !s.narration.trim()) }) }),
  output: (project) => (project.story ? project.scenes.map((s) => ({ job: s.plan?.job, text: s.narration.trim() || s.plan?.tells || '', say: s.plan?.say ?? '' })) : null),
  check({ idea, story, count, least, most, silent, firstPerson, remembers }, lines) {
    const found = [];
    // what: ends so that "line 3" or "lines 3 and 4" can follow it.
    const say = (at, what, fix) => at.length && found.push(fault(`${what} ${numbers(at)}. ${fix}`, { at: at[0], lines: at }));
    const texts = lines.map((l) => l.text);
    const all = texts.join(' ');
    if (lines.length < count) found.push(fault(`It has ${lines.length} lines. Write exactly ${count}.`, { short: lines.length < count * 0.7 }));
    say(where(texts, (t) => howMany(t) < Math.max(3, least - 1)), 'Too short to be a whole sentence:', `Say who does what, in ${least} to ${most} words.`);
    say(where(texts, (t) => howMany(t) > most + 2), 'Too long to be said in the time of one scene:', `Use at most ${most} words.`);
    if (texts[0] && WEAK.test(texts[0])) found.push(fault(`Line 1 makes nobody curious: "${texts[0]}" Start in the middle of the strangest moment of the story.`, { at: 0, lines: [0] }));
    say(where(texts, (t) => GRAND.test(t)), 'There are big empty words in', 'Say exactly what happens instead.');
    say(where(texts, (t) => stiffIn(t).length), 'Words that nobody says out loud are in', `A friend would say ${list([...new Set(texts.flatMap(stiffIn))])}.`);
    const hides = [...new Set(texts.flatMap(hiddenIn).map((w) => w.toLowerCase()))];
    say(where(texts, (t) => hiddenIn(t).length), 'Nobody learns what it is in', `Say exactly what ${list(hides.map((w) => `"${w}"`))} ${hides.length > 1 || /s$/i.test(hides[0]) ? 'are' : 'is'}.`);
    const names = story ? [story.who, ...story.others].filter(Boolean).map((p) => p.name) : [];
    const jump = jumpsInTime(texts, names);
    if (jump) say(jump.lines, `The story is told in the ${jump.to === 'now' ? 'present' : 'past'} tense, but not in`, `Write ${jump.lines.length > 1 ? 'them' : 'it'} in the ${jump.to === 'now' ? 'present' : 'past'} tense too.`);
    const told = where(texts, (t) => FEELS.test(t));
    if (told.length > 1) say(told, 'Feelings are only named in', 'Show them with something that somebody does.');
    if (texts.length > 1 && LESSON.test(texts.at(-1))) found.push(fault(`The last line is a lesson or a question: "${texts.at(-1)}" Say what is different now.`, { at: texts.length - 1, lines: [texts.length - 1] }));
    const starts = texts.map((t) => plain(t).split(' ')[0]);
    const usual = starts.find((w) => starts.filter((x) => x === w).length > Math.max(2, texts.length / 2));
    if (usual) found.push(fault(`More than half of the lines begin with "${usual}". Begin them differently.`));
    if (texts.length > 4 && texts.slice(1).filter((t) => BECAUSE.test(t)).length < (texts.length - 1) / 4) found.push(fault('The lines stand next to each other like a list. Every line has to happen because of the line before it, so use words such as "so", "but", "because" and "until".'));
    say(where(texts, (t, i) => texts.slice(0, i).some((b) => plain(b) === plain(t) || (howMany(t) > 5 && alike(b, t) > 0.8))), 'Something that was said before comes again in', 'Every line has to say something new.');
    if (story) {
      const copied = carriedOver({ idea, story, remembers, firstPerson }, texts);
      if (copied.names.length) found.push(fault(`${list(copied.names)} ${copied.names.length > 1 ? 'are' : 'is'} from the example. This is another story, with somebody else in it.`));
      say(copied.lines, 'Something from the example is in', 'Tell what happens in this story.');
    }
    // What nobody and nothing in the story leads to is luck, and luck is no story.
    say(where(texts, (t, i) => LED_TO.has(lines[i].job) && !SOMEBODY.test(t) && !shared(t, [...names, ...texts.slice(0, i)].join(' ')).length), 'Something falls from the sky, because nobody and nothing in it was there before, in', 'Let it come from somebody or something that the lines before have named.');
    // Whoever only hears the lines has to get the whole plan.
    if (story && texts.length > 3) {
      const enough = (part) => Math.min(2, Math.floor(content(part).size / 3)) || 1; // one word in common can be chance
      const hidden = Object.entries(shapeOf(story).heard).filter(([part]) => story[part] && shared(story[part], all).length < enough(story[part]));
      // A friend can also be called a companion, so somebody who heard the lines knows better.
      if (!story.heard) for (const [part, what] of hidden) found.push(fault(`Nobody who hears the lines learns ${what}: "${story[part]}" Say it in line ${lines.findIndex((l) => l.job === (FIRST[part] ?? part)) + 1 || 1}.`, { soft: true }));
      const name = story.who?.name;
      if (firstPerson ? !/\b(i|we|my|me|us|our)\b/i.test(all) : name && !shared(name, texts.slice(0, 3).join(' ')).length) found.push(fault(firstPerson ? 'The lines do not sound like somebody who was there. Tell it as "I" or "we".' : `The first three lines do not say who it is about. Use the name ${name}.`));
    }
    if (!silent) {
      const cues = lines.map((l) => l.say);
      if (cues.filter(Boolean).length < lines.length / 2) found.push(fault('Most lines do not say how the narrator sounds. Put it in square brackets in front of every line.'));
      else if (cues.some((c, i) => i > 1 && c && c === cues[i - 1] && c === cues[i - 2])) found.push(fault('The narrator sounds the same three times in a row. Let the voice follow the story.'));
    }
    return found;
  },
};

// ---------- Fresh eyes: somebody who has not seen the plan hears only the lines ----------
// story: how it is built decides what somebody has to get, see direction.js. A story of the town brings its own questions, see stories.js.
const asked = (story) => story?.ask ?? shapeOf(story).ask;
export const listenerPrompt = (lines, story) => ({
  max_tokens: 220, temp: 0,
  system: `You scroll through short videos on your phone. You have never heard of this one, and you only hear what the narrator says. Answer from these lines alone. When the lines do not say it, write "not said".

Answer in exactly this form, with a few words each:
${asked(story).map(([, name, question]) => `${name}: ${question}`).join('\n')}
Bored: the numbers of the lines where you would scroll on, or "none".`,
  user: lines.map((l, i) => `${i + 1}. ${l.text}`).join('\n'),
});
const UNKNOWN = /^(["'(]*)(not (said|clear|stated|mentioned|known|given)|unclear|unknown|nothing|n\/a|none|-|\?)/i;
export function readListener(answer, lines, story) {
  const get = (name) => answer.match(new RegExp(`^[ \\t>*#-]*${name}[ \\t*]*:[ \\t*]*(.+)$`, 'im'))?.[1].replace(/\*+/g, '').trim() ?? '';
  const heard = Object.fromEntries(asked(story).map(([key, name]) => [key, get(name)]));
  if (Object.values(heard).filter(Boolean).length < 3) return null; // it did not answer, so it proves nothing
  const bored = [...new Set((get('Bored').match(/\d+/g) ?? []).map(Number))].filter((n) => n > 0 && n <= lines.length);
  return { ...heard, bored };
}
export function checkListener(heard, lines, story) {
  if (!heard || lines.length < 4) return [];
  const missing = asked(story).filter(([key]) => !heard[key] || UNKNOWN.test(heard[key])).map(([, , , what]) => what);
  return [
    ...(missing.length ? [fault(`Somebody who heard only the lines could not say ${list(missing)}. Make that clear in the lines.`)] : []),
    ...(heard.bored.length > lines.length / 3 ? [fault(`Somebody who heard only the lines wanted to scroll on at ${numbers(heard.bored.map((n) => n - 1))}. Let something new happen there.`, { at: heard.bored[0] - 1 })] : []),
  ];
}

// ---------- Which of several stories ----------
// Somebody who has not seen the plans reads the lines.
const LETTERS = 'ABCDEFGH';
const chooser = (many, form) => `You scroll through short videos on your phone. Somebody tells you ${many} stories for a video, and only one of them is made.

Which one would you watch to the end and send to a friend? Its first line makes you curious, every line happens because of the one before it, and its end surprises you and still makes sense.

${form}`;
const toChoose = (stories) => stories.map((s, n) => `Story ${LETTERS[n]}\n${s.lines.map((l, k) => `${k + 1}. ${l.text}`).join('\n')}`).join('\n\n');

// Two of them at a time. A small model nearly always names the one that it reads first, so its word alone says nothing. How sure it is
// says a lot, see which in scripts/write_shots.py: every two are read in both orders, and what is left of its liking then counts. With 46
// pairs of stories, one of them clearly better, Gemma found the better one 41 times this way. Its word alone was the same in both orders
// for 22 of them, and right for 20.
export const pairPrompt = (a, b) => ({ which: ['A', 'B'], max_tokens: 1, temp: 0, system: chooser('two', 'Answer with one letter, A or B, and nothing else.'), user: toChoose([a, b]) });
// How much each of them is liked next to all the others, or null when the writer can't say how sure it is. of(a, b): the question about two.
export async function inPairs(all, listen, of = pairPrompt) {
  const points = all.map(() => 0);
  for (let a = 0; a < all.length; a += 1) {
    for (let b = a + 1; b < all.length; b += 1) {
      for (const [x, y] of [[a, b], [b, a]]) {
        const sure = await listen(of(all[x], all[y]));
        if (!Array.isArray(sure) || sure.length !== 2 || !sure.every(Number.isFinite)) return null;
        points[x] += sure[0] - sure[1];
        points[y] += sure[1] - sure[0];
      }
    }
  }
  return points;
}

// All of them at once, for a writer that can't say how sure it is. order: the numbers of the stories, in the order they are read.
export const choicePrompt = (stories, order) => ({
  max_tokens: 60, temp: 0, user: toChoose(order.map((i) => stories[i])),
  system: chooser(stories.length, `Answer in exactly this form:
Order: the letters of the stories from the best to the worst
Why: one short sentence about the best one`),
});
// The numbers of the stories from the best to the worst, or null when that can't be read.
export function readChoice(answer, order) {
  const letters = [...new Set((answer.match(/Order\W*:(.+)/i)?.[1] ?? '').match(/\b[A-H]\b/g) ?? [])].filter((l) => LETTERS.indexOf(l) < order.length);
  return letters.length ? letters.map((l) => order[LETTERS.indexOf(l)]) : null;
}
// Whoever is read first is easily liked best, so they are read once more in the other order.
async function inOrder(stories, listen) {
  const points = stories.map(() => 0);
  for (const order of [stories.map((_, i) => i), stories.map((_, i) => i).reverse()]) {
    const answer = await listen(choicePrompt(stories, order));
    const said = answer && readChoice(answer, order);
    if (said) points.forEach((_, i) => { points[i] -= said.includes(i) ? said.indexOf(i) : stories.length; });
  }
  return points;
}

// A small model writes a good story and a dull one from the same question. So it writes a few, and somebody who has not seen the plans says
// which one to make.
// write(wish): one story as { story, found }. wish: what the ones before it lacked, or nothing. lines(story): its lines, each with its words in
// "text". watch(texts): whether anybody would hear a story to its end, as { yes, points, wish }, or null when nobody can say it, see inspect/exam.js.
// When nobody would watch any of them, up to MORE others are written. Can be left out.
// Gives that story as { story, found, others }. others: the ones that were not chosen, the better ones first, because somebody may like one of
// them more. One that is far too short or says the same is left out.
const MORE = 2;
export async function bestOf(write, { drafts = 1, listen, watch, lines = (story) => story.lines, stopped = () => false, onStep = () => {} }) {
  const all = [];
  const another = async (step, wish) => {
    onStep(step);
    try {
      all.push(await write(wish));
      return true;
    } catch (err) {
      if (!all.length || stopped()) throw err;
      return false; // What is there is enough.
    }
  };
  while (all.length < drafts && await another(drafts > 1 ? `Writing story ${all.length + 1} of ${drafts}` : 'Writing the story'));
  const texts = ({ story }) => lines(story).map((l) => l.text);
  const isShort = (d) => d.found.some((f) => f.short);
  const isDull = (d) => d.worth?.yes === false;
  if (watch && drafts > 1) {
    const see = async (d) => { if (!isShort(d)) d.worth = await watch(texts(d)); };
    onStep('Reading the stories like a viewer');
    for (const d of all) await see(d);
    for (let n = 1; n <= MORE && all.some(isDull) && all.every((d) => isShort(d) || isDull(d)); n += 1) {
      const [best] = all.filter(isDull).sort((x, y) => y.worth.points - x.worth.points);
      if (!await another('Writing another one, because nobody would watch these to the end', best.worth.wish)) break;
      await see(all.at(-1));
    }
  }
  // One that can't be filmed, or that nobody would watch, only counts when there is no other one.
  const whole = all.filter((d) => !isShort(d));
  const some = [whole.filter((d) => !isDull(d)), whole, all].find((l) => l.length);
  const least = Math.min(...some.map((d) => d.found.length));
  const good = some.filter((d) => d.found.length === least);
  const words = (d) => texts(d).join('\n');
  const give = (best, order) => {
    const others = [];
    for (const d of [...order, ...some, ...whole]) if (!isShort(d) && ![best, ...others].some((o) => words(o) === words(d))) others.push(d);
    const { worth, ...rest } = best;
    return { ...rest, others: others.map((d) => d.story) };
  };
  if (good.length < 2 || !listen) return give(good[0], good);
  onStep('Choosing the best story');
  const told = good.map((d) => ({ lines: lines(d.story) }));
  const points = await inPairs(told, listen) ?? await inOrder(told, listen);
  const order = [...good.keys()].sort((x, y) => points[y] - points[x]).map((i) => good[i]);
  return give(order[0], order);
}
