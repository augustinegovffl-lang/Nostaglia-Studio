// Stage 2, the screenwriter. Writes one whole sentence for every scene, and checks that together they tell the director's plan.
// Gets the plan and the number of scenes. Gives for every scene its line, what the line does for the story, and how it is said.
import { exampleFor } from './examples.js';
import { planRules, readStory } from './director.js';
import { alike, content, fault, howMany, list, plain, shared } from './words.js';

// What a line has to do for the story, by its place: the last ones always are the lowest point, the turn and the ending.
export function jobsFor(count) {
  if (count < 2) return ['hook'].slice(0, count);
  const middle = [[], ['obstacle'], ['obstacle', 'turn'], ['want', 'obstacle', 'turn']][count - 2]
    ?? ['want', 'obstacle', ...Array.from({ length: count - 5 }, (_, i) => ((count - 5 - i) % 2 ? 'worse' : 'try')), 'turn'];
  return ['hook', ...middle, 'ending'];
}
export const JOBS = {
  hook: 'the hook', want: 'what they want', obstacle: 'what stops them', try: 'a try to solve it', worse: 'how it gets worse', turn: 'the turn', ending: 'the ending',
};
const tellJobs = (count) => {
  const jobs = jobsFor(count);
  const tries = jobs.map((job, i) => (['try', 'worse'].includes(job) ? i + 1 : 0)).filter(Boolean);
  const at = (job) => jobs.indexOf(job) + 1;
  return [
    'Line 1 is the hook.',
    at('want') && `Line ${at('want')} says what they want.`,
    at('obstacle') && `Line ${at('obstacle')} says what stops them.`,
    tries.length === 1 ? `Line ${tries[0]} is a try that makes it worse.` : tries.length > 1 && `Lines ${tries[0]} to ${tries.at(-1)} are tries, and each one makes it worse.`,
    at('turn') && `Line ${at('turn')} is the turn.`,
    count > 1 && `Line ${count} is the ending.`,
  ].filter(Boolean).join(' ');
};

// brief: see writerBrief in modes.js.
export function storyPrompt({ idea, count, firstPerson, quick, brief }) {
  const { what, remembers, seconds, least, most, silent, voice, wishes } = brief;
  const example = exampleFor({ remembers, firstPerson, quick });
  const system = `You are the creative director and the screenwriter of short vertical ${what}. People scroll on after one second, unless the first line makes them need to know what happens next. You think up one small story and write ${silent ? 'what happens in every scene' : 'what the narrator says'}. Somebody else makes the pictures later.

${wishes.length ? `What this video needs. This counts more than your own ideas, but the idea counts more than this:\n${wishes.join('\n')}\n\n` : ''}A finished example for another idea.

Idea: ${example.idea}

${example.answer}

Why it works: somebody wants one small thing, and we know it from the start. Every line happens because of the line before it, so you could put "so" or "but" between them, and never "and then". Their own try makes it worse. The turn uses something that was already there. The last line could not have been guessed.

${planRules({ firstPerson })}

The lines:
- ${tellJobs(count)}
- Every line is one whole sentence of ${least} to ${most} words, the way somebody tells it to a friend. Never a fragment, a title or a list.
- The hook starts in the middle of the strangest moment, so that people ask "why?". It never greets, never introduces anybody and never asks the viewer something.
- Every line happens because of the line before it.
- Say who does what, with exact things, names and numbers. Never say what somebody feels, and never use big empty words such as "chaos", "magical", "suddenly" or "little did they know".
- The last line shows what is different now. It is no lesson and no question.
- ${silent ? 'Nobody speaks in this video, so the line says what we see happen.' : `In front of every line stands, in square brackets, how the narrator says it, in one to three words. It follows the story and is never the same twice in a row.${voice ? ` How the narrator sounds: ${voice}` : ''}`}
- No famous people, and no characters, brands or places from existing films, shows or games.

Write a new story for the user's idea, built the same way, but with none of the people, things or events of the example. Answer in exactly the form of the example, and with nothing else.`;
  return { system, user: `Idea: ${idea}\n\nWrite the plan, and then exactly ${count} lines.` };
}

const tidy = (line) => line.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\*+/g, '').replace(/\s+/g, ' ').trim();
// Gives { title, who, others, want, …, lines: [{ job, text, say }] }, or null when there is no story in the answer.
export function readScript(answer, count) {
  const lines = [...answer.matchAll(/^[ \t>*#-]*\d+[.):][ \t*]*(?:\[([^\]\n]*)\]|\(([^)\n]*)\))?[ \t*]*(.+)$/gm)]
    .map(([, cue, other, text]) => ({ say: tidy(cue ?? other ?? '').toLowerCase().slice(0, 60), text: tidy(text).replace(/^"([^"]*)"$/, '$1') }))
    .filter((l) => l.text).slice(0, count);
  if (lines.length < Math.ceil(count * 0.6)) return null;
  const jobs = jobsFor(lines.length);
  return { ...readStory(answer.slice(0, answer.search(/^[ \t>*#-]*1[.):]/m))), lines: lines.map((l, i) => ({ job: jobs[i], ...l })) };
}

const WEAK = /^(once upon|meet |this is |today\b|hey\b|hi\b|hello\b|welcome|imagine\b|have you ever|did you know|in a (world|land)|there (was|once|lived)|one (day|morning|evening|night)\b|let me |here is |here's )/i;
const GRAND = /\b(chaos|magical|unforgettable|incredible|adventure|journey|little did|everything changed|would ever be the same|from that day|happily ever|destiny|whirlwind|enchant\w*|epic)\b/i;
const FEELS = /\b(felt|feels|(was|were|is|are|became|got) (so |very |really |too )?(happy|sad|excited|scared|nervous|confused|surprised|proud|angry|worried|shocked|amazed|delighted|frustrated))\b/i;
const LESSON = /\b(the end|lesson|moral of|learned that|reali[sz]ed that|never give up|believe in|follow for|subscribe|what would you)\b|\?["']?$/i;
const BECAUSE = /\b(so|but|because|until|unless|instead|when|before|after|while|why|which|who|if|then|now|still|already|once|again|only)\b/i;
const numbers = (found) => (found.length > 1 ? `lines ${list(found.map((i) => String(i + 1)))}` : `line ${found[0] + 1}`);
const where = (lines, test) => lines.map((l, i) => (test(l, i) ? i : -1)).filter((i) => i >= 0);

export default {
  id: 'screenwriter',
  name: 'Screenwriter',
  gets: 'the plan of the creative director, and how many scenes fit',
  gives: 'one whole sentence for every scene, and how it is said',
  input: (project, brief) => ({ story: project.story, count: project.scenes.length, firstPerson: project.options.firstPerson, ...(brief ?? { least: 5, most: 14, silent: project.scenes.every((s) => !s.narration.trim()) }) }),
  output: (project) => (project.story ? project.scenes.map((s) => ({ job: s.plan?.job, text: s.narration.trim() || s.plan?.tells || '', say: s.plan?.say ?? '' })) : null),
  check({ story, count, least, most, silent, firstPerson }, lines) {
    const found = [];
    // what: ends so that "line 3" or "lines 3 and 4" can follow it.
    const say = (at, what, fix) => at.length && found.push(fault(`${what} ${numbers(at)}. ${fix}`, { at: at[0] }));
    const texts = lines.map((l) => l.text);
    const all = texts.join(' ');
    if (lines.length < count) found.push(fault(`It has ${lines.length} lines. Write exactly ${count}.`, { short: lines.length < count * 0.7 }));
    say(where(texts, (t) => howMany(t) < Math.max(3, least - 1)), 'Too short to be a whole sentence:', `Say who does what, in ${least} to ${most} words.`);
    say(where(texts, (t) => howMany(t) > most + 2), 'Too long to be said in the time of one scene:', `Use at most ${most} words.`);
    if (texts[0] && WEAK.test(texts[0])) found.push(fault(`Line 1 makes nobody curious: "${texts[0]}" Start in the middle of the strangest moment of the story.`, { at: 0 }));
    say(where(texts, (t) => GRAND.test(t)), 'There are big empty words in', 'Say exactly what happens instead.');
    const told = where(texts, (t) => FEELS.test(t));
    if (told.length > 1) say(told, 'Feelings are only named in', 'Show them with something that somebody does.');
    if (texts.length > 1 && LESSON.test(texts.at(-1))) found.push(fault(`The last line is a lesson or a question: "${texts.at(-1)}" Say what is different now.`, { at: texts.length - 1 }));
    const starts = texts.map((t) => plain(t).split(' ')[0]);
    const usual = starts.find((w) => starts.filter((x) => x === w).length > Math.max(2, texts.length / 2));
    if (usual) found.push(fault(`More than half of the lines begin with "${usual}". Begin them differently.`));
    if (texts.length > 4 && texts.slice(1).filter((t) => BECAUSE.test(t)).length < (texts.length - 1) / 4) found.push(fault('The lines stand next to each other like a list. Every line has to happen because of the line before it, so use words such as "so", "but", "because" and "until".'));
    say(where(texts, (t, i) => texts.slice(0, i).some((b) => plain(b) === plain(t) || (howMany(t) > 5 && alike(b, t) > 0.8))), 'Something that was said before comes again in', 'Every line has to say something new.');
    // Whoever only hears the lines has to get the whole plan.
    if (story && texts.length > 3) {
      const enough = (part) => Math.min(2, Math.floor(content(part).size / 3)) || 1; // one word in common can be chance
      const hidden = [['want', 'what they want'], ['obstacle', 'what stops them'], ['ending', 'how it ends']].filter(([part]) => story[part] && shared(story[part], all).length < enough(story[part]));
      for (const [part, what] of hidden) found.push(fault(`Nobody who hears the lines learns ${what}: "${story[part]}" Say it in line ${lines.findIndex((l) => l.job === part) + 1 || 1}.`));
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
export const listenerPrompt = (lines) => ({
  max_tokens: 220,
  system: `You scroll through short videos on your phone. You have never heard of this one, and you only hear what the narrator says. Answer from these lines alone. When the lines do not say it, write "not said".

Answer in exactly this form, with a few words each:
Who: who is it about?
Want: what do they want?
Problem: what stops them?
Change: what is different at the end?
Bored: the numbers of the lines where you would scroll on, or "none".`,
  user: lines.map((l, i) => `${i + 1}. ${l.text}`).join('\n'),
});
const UNKNOWN = /^(["'(]*)(not (said|clear|stated|mentioned|known|given)|unclear|unknown|nothing|n\/a|none|-|\?)/i;
export function readListener(answer, lines) {
  const get = (name) => answer.match(new RegExp(`^[ \\t>*#-]*${name}[ \\t*]*:[ \\t*]*(.+)$`, 'im'))?.[1].replace(/\*+/g, '').trim() ?? '';
  const heard = { who: get('Who'), want: get('Want'), problem: get('Problem'), change: get('Change') };
  if (Object.values(heard).filter(Boolean).length < 3) return null; // it did not answer, so it proves nothing
  const bored = [...new Set((get('Bored').match(/\d+/g) ?? []).map(Number))].filter((n) => n > 0 && n <= lines.length);
  return { ...heard, bored };
}
export function checkListener(heard, lines) {
  if (!heard || lines.length < 4) return [];
  const missing = [['who', 'who the story is about'], ['want', 'what they want'], ['problem', 'what stops them'], ['change', 'what is different at the end']].filter(([key]) => !heard[key] || UNKNOWN.test(heard[key])).map(([, what]) => what);
  return [
    ...(missing.length ? [fault(`Somebody who heard only the lines could not say ${list(missing)}. Make that clear in the lines.`)] : []),
    ...(heard.bored.length > lines.length / 3 ? [fault(`Somebody who heard only the lines wanted to scroll on at ${numbers(heard.bored.map((n) => n - 1))}. Let something new happen there.`, { at: heard.bored[0] - 1 })] : []),
  ];
}
