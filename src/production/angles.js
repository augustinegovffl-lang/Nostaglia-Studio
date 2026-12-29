// The first step of the creative director: five ways to tell an idea, before one of them becomes a story. A small model that is asked for a
// story right away writes down the first thing that comes to its mind, and that is what everybody expects. Of five ways that have to be
// different, one is nearly always good, and somebody who reads them two at a time finds it, see inPairs in screenwriter.js.
import { inPairs } from './screenwriter.js';

// What is different in each of the five. Without a task for each, they are the same joke in other words. Three finished ones for another
// idea show how long and how exact they are.
const WAYS = {
  cartoon: {
    what: 'very short funny cartoon videos',
    from: 'The surprise comes from somebody in the story: from what they believe, want, hide or have promised. Everything else is as it is in real life.',
    tasks: ['with a strange reason why somebody does it', 'with a rule that nobody there may break', 'with somebody who takes it as a job, far too seriously', 'with a secret that comes out', 'the other way round from what everybody expects'],
    idea: 'A snail wants to win a race',
    three: [
      'The race ended four hours ago, and nobody has the heart to tell the snail, so the broom man rolls the finish line back out.',
      'The snail starts one day early to be on time, falls asleep on the finish line, and wins the race without moving.',
      'The snail wins every race, because the judge is his grandmother, and she only starts the clock when he arrives.',
    ],
  },
  cinematic: {
    what: 'very short quiet cinema videos',
    from: 'The surprise comes from somebody in the story: from what they remember, hide, miss or have promised. All of it could really have happened, and whoever sees it thinks of somebody they know.',
    tasks: ['with a reason that only one person knows', 'with a promise that somebody has kept for far too long', 'with one object that means something else at the end', 'with a secret that comes out', 'the other way round from what everybody expects'],
    idea: 'A snail wants to win a race',
    three: [
      'The snail always comes last, because he carries the lamp for everybody who runs in the dark.',
      'The snail finishes the race that his father began, and the line is still where his father stopped.',
      'Everybody has gone home, and one child still holds the finish line, because she promised.',
    ],
  },
  memory: {
    what: 'very short videos in which somebody remembers something from their childhood,',
    from: 'The surprise comes from somebody in the story: from what they believed, hid, wanted or had promised. All of it could really have happened, and whoever hears it thinks of their own childhood.',
    tasks: ['with a rule that every child there knew', 'with something that we believed, and that was not true', 'with a secret that a grown-up kept, and that I only found out later', 'with the one thing that we lost by it', 'the other way round from what everybody expects'],
    idea: 'The den that we built in the woods',
    three: [
      'Our den had one rule, whoever was inside was nobody\'s little brother, so mine never wanted to come out again.',
      'Every morning the den was a little bigger than we had left it, until we found out that my grandfather could not sleep.',
      'We guarded the den all summer against the boys from the next street, and they had been guarding it for us against the farmer.',
    ],
  },
};
const wayFor = ({ mode, remembers }, firstPerson) => WAYS[remembers || firstPerson ? 'memory' : mode === 'cinematic' ? 'cinematic' : 'cartoon'];

export function anglesPrompt({ idea, brief, firstPerson }) {
  const { what, from, tasks, idea: other, three } = wayFor(brief, firstPerson);
  return {
    max_tokens: 330, temp: 0.9,
    system: `You think up what happens in ${what} that people send to their friends. Somebody gives you an idea, and you find five very different ways to make a story out of it.

Each way is one sentence of 15 to 30 words. It says who wants what, and what comes of it. In each one there is exactly one thing that nobody would expect, and it makes sense as soon as one hears it. Say exact things that somebody could film.

${from}

Three ways for the idea "${other}":
${three.map((t) => `- ${t}`).join('\n')}`,
    user: `Idea: ${idea}${brief.own?.length ? `\n\nWhat this video needs:\n${brief.own.join('\n')}` : ''}

Write five different ways to tell exactly this idea, numbered 1 to 5, and nothing else:
${tasks.map((t, i) => `${i + 1}. ${t}`).join('\n')}`,
  };
}

// The ways in an answer, or null when there are none. One that only repeats its task, or says next to nothing, doesn't count.
export function readAngles(answer) {
  const all = [...answer.matchAll(/^[ \t>*#-]*\d+[.)][ \t]*(.+)$/gm)].map(([, text]) => text.replace(/\*+/g, '').trim().replace(/^["“](.*)["”]$/, '$1'));
  const ways = [...new Set(all)].filter((text) => { const n = text.split(/\s+/).length; return n >= 8 && n <= 60; }).slice(0, 5);
  return ways.length ? ways : null;
}

// Which one of two, for somebody who scrolls through short videos.
const pairOf = (a, b) => ({
  which: ['A', 'B'], max_tokens: 1, temp: 0, user: `Video A: ${a}\nVideo B: ${b}`,
  system: `You scroll through short videos on your phone. Somebody tells you what happens in two videos, and only one of them is made.

Which one would you watch to the end and send to a friend? Nobody would have expected it, it is funny or touching, and it still makes sense.

Answer with one letter, A or B, and nothing else.`,
});

// The ways that are worth a story, the best one first: those that are liked more than the others on the whole, and always two. One way that beats
// all the others would leave none beside it, and three stories that tell the same thing are one story. [] when the writer gave none, or
// when nobody can say which is the best one, because then a story from the idea alone is just as good.
// ask and listen: as in produce.js.
export async function waysToTell({ idea, brief, firstPerson }, { ask, listen }) {
  const { story: ways } = await ask(anglesPrompt({ idea, brief, firstPerson }), readAngles, () => [], 1);
  if (ways.length < 2) return ways;
  const points = await inPairs(ways, listen, pairOf);
  return points ? points.map((p, i) => [p, ways[i]]).sort(([a], [b]) => b - a).filter(([p], i) => p > 0 || i < 2).map(([, way]) => way) : [];
}
