// Stage 1, the creative director. Decides what the video is about before anybody writes or draws: one main character wants one small
// thing, something stops them, their own try makes it worse, and something from the beginning turns it round.
// Gets the idea and the kind of video. Gives project.story: { title, who, others, want, obstacle, worse, turn, ending, feeling }.
import { alike, content, fault, howMany, sentence, shared } from './words.js';

export const PARTS = {
  want: ['Want', 'the one small thing they want today'],
  obstacle: ['Obstacle', 'who or what stops them'],
  worse: ['Worse', 'how their own try to solve it makes it worse'],
  turn: ['Turn', 'what turns it round near the end. It uses something that was there from the beginning'],
  ending: ['Ending', 'how it is now, which nobody could have guessed at the start'],
};

// What the writer is asked for in the plan. The person in the story is "I" when everything is seen through their eyes.
export const planRules = ({ firstPerson }) => `The plan is one line for each part. Say exact things that somebody could film, never feelings or themes:
- Title: two to five words.
- Who: ${firstPerson ? 'the one other person or animal that matters most, because the viewer is "I" and is never seen. Write a name or a word such as "my brother"' : 'the main character, only one. Write a name'}, then "=", then how they look: what they are, their size, their colours, and one piece of clothing or one mark that nobody else has.
- Also: the same for anybody else who is seen more than once. Leave this line out when there is nobody, and never add more than two.
${Object.values(PARTS).map(([name, what]) => `- ${name}: ${what}.`).join('\n')}
- Feeling: what the viewer feels at the end, in two or three words.`;

const field = (answer, name) => answer.match(new RegExp(`^[ \\t>*#-]*${name}[ \\t*]*:[ \\t*]*(.+)$`, 'im'))?.[1].replace(/\*+/g, '').trim() ?? '';
const fields = (answer, name) => [...answer.matchAll(new RegExp(`^[ \\t>*#-]*${name}[ \\t*]*:[ \\t*]*(.+)$`, 'gim'))].map((m) => m[1].replace(/\*+/g, '').trim());

// "Otto = a tiny green snail with a blue scarf". Small models also write a dash, a comma or brackets there.
export function readPerson(line) {
  const [, name = '', looks = ''] = line.match(/^([^=(,–—:]{1,60}?)\s*(?:=|\(|,|–|—|:|\s-\s)\s*(.+?)\)?$/) ?? [];
  const tidy = { name: name.replace(/^["'“]|["'”]$/g, '').trim(), looks: looks.replace(/[.\s]+$/, '').trim() };
  return tidy.name && tidy.looks && !/^(none|nobody|no one|-)$/i.test(tidy.name) ? tidy : null;
}

export function readStory(answer) {
  const [who, ...more] = [...fields(answer, 'Who'), ...fields(answer, 'Also')].map(readPerson).filter(Boolean);
  const parts = Object.fromEntries(Object.entries(PARTS).map(([key, [name]]) => [key, field(answer, name)]));
  return { title: field(answer, 'Title').replace(/^["“]|["”.]$/g, '').slice(0, 80), who: who ?? null, others: more.slice(0, 2), ...parts, feeling: field(answer, 'Feeling') };
}

const VAGUE = /\b(something|somehow|an? (adventure|journey|challenge|lesson|obstacle|problem|struggle)|various|obstacles|challenges|their (goal|dream|fears?)|learns? (that|to|the)|the (power|importance|meaning|value) of|friendship|true self)\b/i;

export default {
  id: 'director',
  name: 'Creative director',
  gets: 'your idea, the kind of video and your own characters',
  gives: 'who it is about, what they want, what stops them, what turns it round and how it ends',
  input: (project) => ({ idea: project.idea, firstPerson: project.options.firstPerson }),
  output: (project) => project.story ?? null,
  check({ idea, firstPerson }, story) {
    const found = [];
    if (!story.who && !firstPerson) found.push(fault('The plan has no main character. Write a "Who" line with a name and how they look.', { short: true }));
    for (const [key, [name, what]] of Object.entries(PARTS)) {
      if (howMany(story[key]) < 4) found.push(fault(`"${name}" is missing or too short. Say in one whole sentence ${what}.`, { short: ['want', 'obstacle', 'ending'].includes(key) }));
      else if (VAGUE.test(story[key])) found.push(fault(`"${name}" is too vague: "${story[key]}" Say exactly who does what, with a thing that can be filmed.`));
    }
    const all = [story.title, story.who?.name, story.who?.looks, ...story.others.flatMap((o) => [o.name, o.looks]), ...Object.keys(PARTS).map((k) => story[k])].join(' ');
    if (content(idea).size && !shared(idea, all).length) found.push(fault('The plan is not about the idea any more. The story has to be about what the user asked for.'));
    if (alike(story.want, story.ending) > 0.85 && howMany(story.want) > 4) found.push(fault('The ending only says that they got what they wanted. Let something else have changed as well.'));
    return found;
  },
  // For the page, in the order somebody reads it.
  tell: (story) => [
    ...(story.who ? [['Who', `${story.who.name}, ${story.who.looks}`]] : []),
    ...Object.entries(PARTS).map(([key, [name]]) => [name, sentence(story[key])]),
    ['The feeling at the end', story.feeling],
  ].filter(([, text]) => text),
};
