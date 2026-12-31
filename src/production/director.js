// Stage 1, the creative director. Decides what the video is about and how its story is built before anybody writes or draws. Every kind
// of video has its own ways to build one, see direction.js.
// Gets the idea and the kind of video. Gives project.story: { shape, title, who, others, feeling, and one text for every part of the
// shape, such as want, obstacle, worse, turn and ending }.
import { shapeOf, SHAPES } from './direction.js';
import { alike, content, fault, howMany, list, sentence, shared } from './words.js';

// What the writer is asked for in the plan. The person in the story is "I" when everything is seen through their eyes.
// names: a few for whoever needs one, see names.js.
export const planRules = ({ firstPerson, shape = SHAPES.plan, names = [] }) => `The plan is one line for each part. Say exact things that somebody could film, never feelings or themes:
- Title: two to five words.
- Who: ${firstPerson ? 'the one other person or animal that matters most, because the viewer is "I" and is never seen. Write a name or a word such as "my brother"' : `the main character, only one. Write a name${names.length ? `, for example ${list(names).replace(' and ', ' or ')}` : ''}`}, then "=", then how they look: what they are, their size, their colours, and one piece of clothing or one mark that nobody else has.
- Also: the same for anybody else who is seen more than once. Leave this line out when there is nobody, and never add more than two.
${Object.values(shape.parts).map(([name, what]) => `- ${name}: ${what}.`).join('\n')}
- Feeling: what the viewer feels at the end, in two or three words.`;

const field = (answer, name) => answer.match(new RegExp(`^[ \\t>*#-]*${name}[ \\t*]*:[ \\t*]*(.+)$`, 'im'))?.[1].replace(/\*+/g, '').trim() ?? '';
const fields = (answer, name) => [...answer.matchAll(new RegExp(`^[ \\t>*#-]*${name}[ \\t*]*:[ \\t*]*(.+)$`, 'gim'))].map((m) => m[1].replace(/\*+/g, '').trim());

// "Otto = a tiny green snail with a blue scarf". Small models also write a dash, a comma or brackets there, or two names at once: "My
// sister = Sarah, = twelve, with a pink swimsuit". Then the lines say Sarah.
export function readPerson(line) {
  const [, kin, called, rest] = line.match(/^([^=]{1,40}?)\s*=\s*(\p{Lu}[\p{L}'’-]+),?\s*=\s*(.+)$/u) ?? [];
  const [, name = '', looks = ''] = called ? [line, called, `${kin[0].toLowerCase()}${kin.slice(1)}, ${rest}`]
    : line.match(/^([^=(,–—:]{1,60}?)\s*(?:=|\(|,|–|—|:|\s-\s)\s*(.+?)\)?$/) ?? [];
  const tidy = { name: name.replace(/^["'“]|["'”]$/g, '').trim(), looks: looks.replace(/[.\s]+$/, '').trim() };
  return tidy.name && tidy.looks && !/^(none|nobody|no one|-)$/i.test(tidy.name) ? tidy : null;
}

export function readStory(answer, shape = 'plan') {
  const [who, ...more] = [...fields(answer, 'Who'), ...fields(answer, 'Also')].map(readPerson).filter(Boolean);
  const parts = Object.fromEntries(Object.entries(SHAPES[shape].parts).map(([key, [name]]) => [key, field(answer, name)]));
  return { shape, title: field(answer, 'Title').replace(/^["“]|["”.]$/g, '').slice(0, 80), who: who ?? null, others: more.slice(0, 2), ...parts, feeling: field(answer, 'Feeling') };
}

const VAGUE = /\b(something|somehow|an? (adventure|journey|challenge|lesson|obstacle|problem|struggle)|various|obstacles|challenges|their (goal|dream|fears?)|learns? (that|to|the)|the (power|importance|meaning|value) of|friendship|true self)\b/i;

// A story about a cinema can also say films, screen and projector. So where the plan shares no word with the idea, somebody who understands
// both is asked. story.about: the idea that it was found to be about.
export const OFF = 'The plan is not about the idea any more. The story has to be about what the user asked for.';
export const aboutPrompt = (idea, { title, lines }) => ({
  max_tokens: 5, temp: 0,
  system: 'Somebody asked for a short video, and somebody else wrote a story for it. Is it a story about what was asked for, maybe in other words? Answer with one word, yes or no.',
  user: `Asked for: ${idea}\n\nThe story: ${title}\n${lines.map((l, i) => `${i + 1}. ${l.text}`).join('\n')}`,
});

export default {
  id: 'director',
  name: 'Creative director',
  gets: 'your idea, the kind of video and your own characters',
  gives: 'who it is about, how the story is built, what turns it round and how it ends',
  input: (project) => ({ idea: project.idea, firstPerson: project.options.firstPerson }),
  output: (project) => project.story ?? null,
  check({ idea, firstPerson }, story) {
    const found = [];
    const { parts, heard } = shapeOf(story);
    if (!story.who && !firstPerson) found.push(fault('The plan has no main character. Write a "Who" line with a name and how they look.', { short: true }));
    for (const [key, [name, what]] of Object.entries(parts)) {
      if (howMany(story[key]) < 4) found.push(fault(`"${name}" is missing or too short. Say in one whole sentence ${what}.`, { short: !!heard[key] }));
      else if (VAGUE.test(story[key])) found.push(fault(`"${name}" is too vague: "${story[key]}" Say exactly who does what, with a thing that can be filmed.`));
    }
    const all = [story.title, story.who?.name, story.who?.looks, ...story.others.flatMap((o) => [o.name, o.looks]), ...Object.keys(parts).map((k) => story[k])].join(' ');
    if (content(idea).size && story.about !== idea && !shared(idea, all).length) found.push(fault(OFF, { soft: true }));
    if (story.want && alike(story.want, story.ending) > 0.85 && howMany(story.want) > 4) found.push(fault('The ending only says that they got what they wanted. Let something else have changed as well.'));
    const [first] = Object.keys(parts);
    if (first !== 'want' && alike(story[first], story.ending) > 0.9 && howMany(story.ending) > 4) found.push(fault('It ends exactly as it begins. Say what is different at the end.'));
    return found;
  },
  // For the page, in the order somebody reads it.
  tell: (story) => [
    ['How it is built', shapeOf(story).name],
    ...(story.who ? [['Who', `${story.who.name}, ${story.who.looks}`]] : []),
    ...Object.entries(shapeOf(story).parts).map(([key, [name]]) => [name, sentence(story[key])]),
    ['The feeling at the end', story.feeling],
  ].filter(([, text]) => text),
};
