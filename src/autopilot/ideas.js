// Where the ideas for new videos come from. Gemma writes a handful for one kind of video, the app throws out what can't be filmed, what was
// made before and what belongs to somebody else, and then the ideas are laid next to each other, two at a time. The one that is chosen most
// often is made first, as long as nobody has counted that Gemma can't tell a good idea from a dull one. The others stay in the list, for when
// no good story comes out of it.
//
// Gemma copies whatever stands in a question as an example. So there is none in it, and it is not told what was made before either: that is
// taken out afterwards. The ideas below came with the app, and some of them always take part, so that a good one is there even when Gemma had a
// dull day. And some stories are finished already, with every scene. Every second video is one of those, as long as there are some left.
import { choiceCounts, CHOSE } from '../inspect/catalogue.js';
import { kindOf, kindsIn } from '../living.js';
import { prefers, WHOLE } from '../inspect/judge.js';
import { READY_PLANS } from '../production/ready.js';
import { alike, content, howMany, plain, sentence } from '../production/words.js';
import { READY } from '../ready-stories.js';
import { RULES } from '../stories.js';

export const OWN_IDEAS = {
  cartoon: [
    'A hedgehog starts his first day in a balloon shop, and he really needs this job.',
    'A night guard in a toy shop has to keep the toys quiet, because the owner sleeps right upstairs.',
    'A lighthouse has hired a moth as its new keeper, and the lamp is all he can think about.',
    'A scarecrow is so lonely that he starts to pay the crows to stay.',
    'A dentist for crocodiles has lost his glasses, and the next patient has already sat down.',
    'A little cloud who is afraid of heights has to rain on the top of a mountain before noon.',
    'A chameleon needs a picture for his passport, and in every photo he looks exactly like the wall behind him.',
    'A baker mouse has ten minutes to finish a wedding cake, and the cat has come early to pick it up.',
    'A mouse has bought a cat costume, and on the very first evening a cat falls in love with him.',
    'A small dragon works in a library, and he is allergic to dust.',
    'A firefly has to share a tent with a bear who can only sleep when it is dark.',
    'A mole starts his first day as a window cleaner on a glass house, and he can hardly see his own hand.',
    'A spider has knitted a scarf as a present for a neighbour who is terribly afraid of spiders.',
    'A sloth delivers his first pizza, and the customer opens the door with a stopwatch in her hand.',
    'A snowman starts his first day in a bakery, and the only free place is next to the oven.',
    'An octopus has to play all the instruments of the town band alone, and the concert starts in one minute.',
    'A vampire wants to give blood for the first time in his life, and the nurse turns around for one second.',
    'An owl works on the day shift for the first time, and his boss is a rooster who checks every hour if he is awake.',
    'An elephant has to wrap one very small present, and the birthday begins in five minutes.',
    'A parrot is the only one who has seen a robbery, and he can only repeat the last word that somebody says.',
  ],
  cinematic: [
    'A watchmaker gets the same broken watch every year on the same day, and this year somebody else brings it.',
    'A ferry captain makes his last crossing with one single passenger, who has not bought a ticket back.',
    'A woman finds her own name on a suitcase that has stood in the lost property office for thirty years.',
    'A radio operator on an island answers a call for help that was sent twenty years ago.',
    'A fisherman pulls his own door key out of the sea, and when he comes home the door is already open.',
    'A piano tuner finds a folded note inside an old piano, written to whoever repairs it.',
    'A night train stops at a station that is on no map, and one man gets off as if he lived there.',
    'A cinema shows its last film to one old woman, and she knows every word of it by heart.',
    'A night watchman finds a burning candle in a house that has been empty for fifty years, and tonight he brings a second one.',
    'An old man plays the violin under the same dark window every evening, and tonight the light goes on.',
    'A bus driver sees the same passenger at every stop, each time with a little more snow on his coat.',
    'A piano in a closed hotel plays one single note every night, and tonight the cleaning lady answers it with a second one.',
    'A swing in an empty park moves every day at four, and today a boy sits down on the one beside it.',
    'A woman rents a room by the sea, and a photograph on the wall shows her at this very window.',
    'A clockmaker sets the town clock every night, and every morning it is four minutes slow again.',
    'A lift stops at a floor that the house does not have, and somebody waits there with a suitcase.',
    'An old man waters one plastic flower every day, until one morning it has a new leaf.',
    'A lighthouse keeper writes down every ship, and tonight one passes that he wrote down forty years ago.',
    'A girl throws a letter in a bottle into the sea, and the next morning there is an answer in the same bottle.',
    'A projectionist finds a roll of film with the date of tomorrow on it.',
  ],
  pov: [
    'My grandfather let me steer the tractor every summer, and one evening he did not put his hands back on the wheel.',
    'Every Friday my sister and I rented the same film, until one Friday somebody else had it.',
    'My father and I fixed the same bicycle every spring, and the spring it did not break, I broke it myself.',
    'We hid our treasure under the third stair, and thirty years later the new owner of the house called me.',
    'Every night I talked to the boy across the street with a torch, two flashes for yes, until one night there were three.',
    'My father whistled the same three notes whenever he came home, and last night I heard them from my own son.',
    'The ice cream van came at four o\'clock every day, and on the last day of summer it stopped in front of our house.',
    'My sister and I buried a cookie tin in the garden in 1989, and last week there was something new in it.',
    'My brother and I had one pair of skates, so each of us learned to skate on one leg.',
    'Every Sunday my grandfather cut one apple into four pieces, also when there were only three of us.',
    'Our neighbour let us ring his doorbell and run away every day, and one day he opened before we had pressed it.',
    'Our neighbour played the trumpet on her balcony every evening, always wrong, and on the day we moved away she played it right.',
    'My father always let the telephone ring three times, and one night he ran.',
    'We raced our bikes to the red letter box every day, and on the last day my best friend let me win.',
    'My sister and I built a tent out of the same blue blanket every winter, until she took the blanket with her.',
    'My uncle could repair every radio in our street, except the one in his own kitchen.',
    'My grandmother counted the stairs out loud every evening, and one evening she stopped one number early.',
    'We filled a jar with coins for a trip to the sea, and when it was full my father put it on the counter of a garage.',
    'My mother hummed one song whenever she drove us home, and last week it played in a supermarket.',
    'Every summer I drew my shadow on the same wall, and one year somebody else had drawn theirs beside it.',
  ],
  town: RULES.map((rule) => `In this town, ${rule}.`),
};

// What pulls people into a video of this kind, what one sentence has to say, and what it must not do. given: with words that the app has drawn
// (sparks.js). free: without them, because somebody asked for something of their own. two: in two sentences. Asked for one, Gemma left out
// what this person has to do now, in five of six ideas, and then it is a picture and no story.
const SAYS = {
  cartoon: {
    film: 'You think up very short vertical videos, as cartoons. In each of them somebody has a job or a task today that is almost impossible for them, because of what they are. People stay and watch because they want to see how this one manages it all the same.',
    given: 'You get a list of heroes. For each of them write one sentence', free: 'Each sentence is about another hero, an animal, a person or a thing that is alive. It says',
    says: 'who it is, which job or task this one has today, and what is already going wrong because of what they are.',
    rules: ['Take the job or the task that this hero fits worst of all. It is a surprise, and never something that such an animal does anyway, such as looking for food.', 'It has to work out today, and the sentence says until when or for whom.'],
  },
  cinematic: {
    film: 'You think up very short vertical videos, as quiet little films. In each of them an object is somewhere where it can\'t be, or comes back when it should be long gone. People stay and watch because they want to know why. It could really happen, or nearly.',
    given: 'You get a list, each time with an object and a place. For each of them write two short sentences', free: 'Each idea is about another object in another place, and has two short sentences:',
    says: 'the first says who finds or brings the object there, and what about it can\'t be true. The second says what this person has to do now, and until when.', rules: [], two: true,
  },
  pov: {
    film: 'You think up very short vertical videos in which somebody remembers their childhood, as "I", "my" or "we". People stay and listen because it sounds as if it had really happened, and because one day everything was different.',
    given: 'You get a list, each time with a person and a thing. For each of them write one sentence', free: 'Each sentence is about another person and another thing. It says',
    says: 'what the child and this person did with the thing again and again, and what was different on one single day.', rules: ['What was different is something that somebody did or that was gone, and it makes people want to know why.'],
  },
  town: {
    film: 'You think up very short vertical videos about the strange rules of a small town. Everybody who lives there thinks the rule is completely normal. People stay and watch because they want to see what happens when somebody forgets it.',
    given: 'You get a list of small things that people do without thinking. For each of them write one sentence that begins with "In this town," and says', free: 'Each sentence begins with "In this town," and is about another small thing that people do without thinking. It says',
    says: 'what happens every time somebody does it.', rules: ['What happens has nothing to do with the small thing. It is odd and funny, it is big enough to be in the way, and everybody can see it.', 'It gets more or bigger every time, so after a day the whole town is full of it.'],
  },
};
// The real Gemma goes on with whatever it reads last. So what it is asked to do always comes behind the list.
export function ideasPrompt(mode, { count = 6, wish = '', given = null } = {}) {
  const { film, given: from, free, says, rules, two = false } = SAYS[mode] ?? SAYS.cartoon;
  const each = two ? 'two sentences on one line' : 'one sentence';
  // The picture model draws somebody twice or puts strangers into a group far more often than anywhere else. In the town a crowd is no trouble.
  const few = mode === 'town' ? [] : ['At most two are seen in it, and never a whole group.'];
  return {
    max_tokens: 60 + count * 60, temp: 0.9,
    system: `${film}

${given ? `${from}${/ says$/.test(from) ? '' : ':'}` : free} ${says}
${[...rules, ...few, two ? 'Two plain sentences for each, together with at most 30 words, in simple words.' : 'One plain sentence for each, with at most 26 words, in simple words.', 'Say exact, small things that a camera can show. Never write about feelings, lessons, friendship or dreams.',
    'Everything is your own invention. No famous people, nobody from films, shows or games, and no brands.', 'Give nobody a name.'].map((r) => `- ${r}`).join('\n')}`,
    user: given ? `The list:\n${given.map((g, i) => `${i + 1}. ${g}`).join('\n')}\n\nNow write ${each} for each of these, numbered from 1 to ${given.length}, and nothing else.`
      : `${wish ? `The person who will watch them asked for this: ${wish}\nEvery idea has to fit this wish, and names one exact thing that shows it.\n\n` : ''}Now write ${count} ideas, ${each} each, numbered from 1 to ${count}, and nothing else.`,
  };
}

const SOMEBODY_ELSES = /\b(mario|luigi|sonic|pikachu|pok[eé]mon|minecraft|roblox|fortnite|zelda|shrek|batman|superman|spider-?man|hulk|marvel|disney|pixar|harry potter|hogwarts|star wars|jedi|darth|barbie|lego|nintendo|playstation|xbox|coca-?cola|mcdonald'?s|netflix|youtube|tiktok|instagram|google|amazon|tesla|spongebob|peppa|bluey|garfield|mickey|elsa|simba|nemo|godzilla|king kong|elon|trump|biden|putin|beyonc[eé]|messi|ronaldo|hill climb)\b/i;
const VAGUE = /\b(adventure|journey|lesson|friendship|power of|importance of|true self|magical|dreams? (of|come)|follow(s|ing)? (his|her|their) (heart|dream)|learns? (that|to|the)|various|believe in)\b/i;
const TROUBLE = /\b(but|not|no|never|only|must|has to|have to|had to|can't|cannot|won't|didn't|don't|until|without|too|last|lost|broken?|forgot(ten)?|stolen?|stole|wrong|nobody|before|because|except|alone|stuck|fell|gone|missing|late|early|afraid|secret|while|every)\b/i;

// Why an idea is left out, in a few words, or null.
export function whyNotIdea(text, { mode, known = [] } = {}) {
  const words = howMany(text);
  if (words < 6 || words > 40) return words < 6 ? 'It says too little.' : 'It is too long for one idea.';
  if (SOMEBODY_ELSES.test(text)) return 'It uses a name that belongs to somebody else.';
  if (VAGUE.test(text)) return 'It is a theme, and nothing that a camera could show.';
  if (mode === 'town' && !/^in this town\b/i.test(text)) return 'It is no rule of the town.';
  if (known.some((k) => plain(k) === plain(text) || alike(k, text) >= 0.6)) return 'There is a video like this already.';
  return null;
}
// How much of a story is in one sentence: somebody, something that is in the way, and enough exact things. From 0 to 3.
export const pointsOf = (text, mode) => (mode === 'pov' ? /\b(i|my|we|our)\b/i.test(text) : mode === 'town' || kindsIn(text).length > 0 || /\b\w+(er|or|ist|man|woman)\b/i.test(text) ? 1 : 0) * 1
  + (TROUBLE.test(text) ? 1 : 0) + (content(text).size >= 6 ? 1 : 0);

// Whether a whole group has to be in the picture: an orchestra, a flock, "nine sellers". Those are hard to paint, so they wait behind the others.
const GROUP = /\b(orchestra|band|choir|crowds?|audience|parade|army|teams?|class|flock|herd|swarm|(hundreds?|dozens?|thousands?) of)\b/i;
const FROM_FOUR = /\b(?:four|five|six|seven|eight|nine|ten|twelve|twenty|thirty|forty|fifty|(?:a |one )?hundred|[4-9]|[1-9]\d+)((?: [\p{L}'-]+){1,3})/giu;
export const needsMany = (text, mode) => mode !== 'town' && !/\balone\b/i.test(text) && (GROUP.test(text) || [...String(text).matchAll(FROM_FOUR)].some(([, words]) => words.split(' ').some((w) => /(s|men|people|children|geese|mice|sheep)$/i.test(w) && kindOf(w.replace(/s$/, '')))));

export function readIdeas(answer, { mode, known = [] } = {}) {
  const [good, bad] = [[], []];
  // The second sentence of an idea may stand on a line of its own. What comes after an empty line is something else.
  const lines = String(answer ?? '').replace(/\r/g, '').replace(/([^\n])\n(?![ \t]*\n)(?![ \t*>-]*\d+[.):])/g, '$1 ');
  for (const [, line] of lines.matchAll(/^[ \t*>-]*\d+[.):][ \t]*(.+)$/gm)) {
    const text = sentence(line.replace(/[*_]+/g, '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/^["']|["']$/g, '').replace(/^idea:?\s*/i, '').trim());
    const why = whyNotIdea(text, { mode, known: [...known, ...good.map((g) => g.text)] });
    (why ? bad : good).push(why ? { text, why } : { text, points: pointsOf(text, mode), by: 'gemma', ...(needsMany(text, mode) && { many: true }) });
  }
  return { good, bad };
}

// Every idea against every other one, in both orders, because Gemma likes better whatever it reads first. ask: the free writer, or null.
// Gives the ideas with the best one first: [{ text, points, by, won, of }].
export async function rankIdeas(ideas, ask, { check = () => {}, most = 5, counted = CHOSE } = {}) {
  // The strongest on paper take part, and two that came with the app. More than a handful would take minutes and change little.
  const easy = ideas.filter((i) => !i.many);
  const fit = easy.length >= Math.min(3, most) ? easy : ideas;
  const own = fit.filter((i) => i.by === 'app').slice(0, 2);
  const all = [...own, ...fit.filter((i) => !own.includes(i)).sort((a, b) => b.points - a.points).slice(0, most - own.length)].map((i) => ({ ...i, won: 0, of: 0 }));
  if (ask && choiceCounts('idea', counted) > 0) {
    for (let a = 0; a < all.length; a += 1) for (let b = a + 1; b < all.length; b += 1) {
      check();
      const better = await prefers(ask, WHOLE.idea, all[a].text, all[b].text, { name: 'Video' });
      all[a].of += 1; all[b].of += 1;
      if (better === 'a') all[a].won += 1; else if (better === 'b') all[b].won += 1; else { all[a].won += 0.5; all[b].won += 0.5; }
    }
  }
  return [...all.sort((a, b) => b.won - a.won || b.points - a.points), ...ideas.filter((i) => !all.some((x) => x.text === i.text)).map((i) => ({ ...i, won: 0, of: 0 }))];
}
export const whyFirst = ({ won, of, points, by, finished }) => (finished ? 'Its story is finished already. It came with the app, and every second video is one of those, as long as there are some left.' : of ? `Gemma would rather watch it than the others ${won % 1 ? 'about ' : ''}${Math.floor(won)} of ${of} times. ${CHOSE.idea ? `In a test it chose the better one of two ideas ${CHOSE.idea.right} of ${CHOSE.idea.of} times.` : 'That is only an impression of a small model.'}`
  : by === 'app' ? 'It comes from the list of ideas that came with the app.' : `It says ${['little', 'one', 'two', 'all three'][points]} of the things that a story needs: somebody, something in the way, and what a camera can see.`);

const notMade = (list, known) => list.filter((text) => !known.some((k) => plain(k) === plain(text) || alike(k, text) >= 0.6));
// The stories that nobody has to write any more, and that were not made here yet: [{ text, points, by, finished }]. They need no writer.
const finishedFor = (mode) => (mode === 'town' ? Object.keys(READY).map((rule) => `In this town, ${rule}.`) : READY_PLANS.filter((p) => p.mode === mode).map((p) => p.idea));
export const finishedIdeas = (mode, known = []) => notMade(finishedFor(mode), known).map((text) => ({ text, points: 3, by: 'app', finished: true }));
// Whether the next video is one of them: as long as there are not more of them than of the others.
export const finishedTurn = (mode, known) => { const all = [...new Set(known.map(plain))]; const done = finishedFor(mode).filter((text) => all.includes(plain(text))).length; return done <= all.length - done; };

// Ideas that came with the app and were not made before. again: after all of them it starts over, for when there is nothing else.
export function ownIdeas(mode, known = [], { count = 5, from = 0, again = true } = {}) {
  const all = OWN_IDEAS[mode] ?? OWN_IDEAS.cartoon;
  const fresh = notMade(all, known);
  const list = fresh.length || !again ? fresh : all;
  return list.map((_, i) => list[(i + from) % list.length]).slice(0, count).map((text) => ({ text, points: 3, by: 'app', ...(needsMany(text, mode) && { many: true }) }));
}
