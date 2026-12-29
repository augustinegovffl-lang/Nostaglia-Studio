// Where the ideas for new videos come from. Gemma writes a handful for one kind of video, the app throws out what can't be filmed, what was
// made before and what belongs to somebody else, and then the ideas are laid next to each other, two at a time. The one that is chosen most
// often is made first. The others stay in the list, for when no good story comes out of it.
//
// Gemma copies whatever stands in a question as an example. So there is none in it, and it is not told what was made before either: that is
// taken out afterwards. When Gemma isn't there, or nothing useful came back, one of the ideas below is taken. They came with the app.
import { kindsIn } from '../living.js';
import { rulesFor } from '../inspect/rules.js';
import { prefers, WHOLE } from '../inspect/judge.js';
import { alike, content, howMany, plain, sentence } from '../production/words.js';
import { RULES } from '../stories.js';

export const OWN_IDEAS = {
  cartoon: [
    'A snail enters a race because the prize is a house, and he already carries one on his back.',
    'A night guard in a toy shop has to keep the toys quiet, because the owner sleeps right upstairs.',
    'A lighthouse has hired a moth as its new keeper, and the lamp is all he can think about.',
    'A scarecrow is so lonely that he starts to pay the crows to stay.',
    'A dentist for crocodiles has lost his glasses, and the next patient has already sat down.',
    'A little cloud who is afraid of heights has to rain on the top of a mountain before noon.',
    'A pigeon has to deliver a very important letter, but he can\'t read and is too proud to say so.',
    'A baker mouse has ten minutes to finish a wedding cake, and the cat has come early to pick it up.',
  ],
  cinematic: [
    'A watchmaker gets the same broken watch every year on the same day, and this year somebody else brings it.',
    'A ferry captain makes his last crossing with one single passenger, who has not bought a ticket back.',
    'A woman finds her own name on a suitcase that has stood in the lost property office for thirty years.',
    'A radio operator on an island answers a call for help that was sent twenty years ago.',
    'A postman has carried one letter for eleven years, because the house it belongs to is not built yet.',
    'A piano tuner finds a folded note inside an old piano, written to whoever repairs it.',
    'A night train stops at a station that is on no map, and one man gets off as if he lived there.',
    'A cinema shows its last film to one old woman, and she knows every word of it by heart.',
  ],
  pov: [
    'My grandfather let me steer the tractor every summer, and one evening he did not put his hands back on the wheel.',
    'Every Friday my sister and I rented the same film, until one Friday somebody else had it.',
    'My father and I fixed the same bicycle every spring, and the spring it did not break, I broke it myself.',
    'We hid our treasure under the third stair, and thirty years later the new owner of the house called me.',
    'Every night I talked to the boy across the street with a torch, two flashes for yes, until one night there were three.',
    'My brother always was the goalkeeper because he said he liked it, and at his wedding I found out why.',
    'The ice cream van came at four o\'clock every day, and on the last day of summer it stopped in front of our house.',
    'My mother marked our height on the kitchen door every birthday, and one year she had to stand on a chair.',
  ],
  town: RULES.map((rule) => `In this town, ${rule}.`),
};

// What every idea of a kind has to say. The rest of what this kind lives from comes from inspect/rules.js.
const SAYS = {
  town: 'Every idea is one strange rule of a small town and begins with "In this town,". It is a rule that somebody can break by accident, that can be seen in a picture, and that gets worse and worse. Everybody in the town thinks it is normal.',
  cartoon: 'Every sentence says who it is about, what this one wants or has to do today, and what is already going wrong with it. It is about animals, people or things that are alive.',
  cinematic: 'Every sentence says who it is about, which single object matters, and which question the viewer wants answered. It is quiet and serious, and could really happen, or nearly.',
  pov: 'Every sentence is told by somebody who remembers it, as "I", "my" or "we". It says what this child did again and again with somebody they loved, and what was different on one single day.',
};
export const ideasPrompt = (mode, { count = 6, wish = '' } = {}) => ({
  max_tokens: 60 + count * 60, temp: 0.9,
  system: `You think up very short vertical videos. ${SAYS[mode] ?? SAYS.cartoon}

What this kind of video needs: ${rulesFor(mode).needs.join('. ')}.

- One plain sentence for each idea, with at most 25 words.
- Every idea has somebody else in it, another place and another problem.
- Say exact, small things that a camera can show. Never write about feelings, lessons, friendship or dreams.
- Everything is your own invention. No famous people, nobody from films, shows or games, and no brands.
- Give nobody a name.

Write only the ${count} sentences, numbered from 1 to ${count}.`,
  user: `${wish ? `The person who will watch them asked for this: ${wish}\n\n` : ''}Write ${count} ideas.`,
});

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

export function readIdeas(answer, { mode, known = [] } = {}) {
  const [good, bad] = [[], []];
  for (const [, line] of String(answer ?? '').matchAll(/^[ \t*>-]*\d+[.):][ \t]*(.+)$/gm)) {
    const text = sentence(line.replace(/[*_]+/g, '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/^["']|["']$/g, '').replace(/^idea:?\s*/i, '').trim());
    const why = whyNotIdea(text, { mode, known: [...known, ...good.map((g) => g.text)] });
    (why ? bad : good).push(why ? { text, why } : { text, points: pointsOf(text, mode), by: 'gemma' });
  }
  return { good, bad };
}

// Every idea against every other one, in both orders, because Gemma likes better whatever it reads first. ask: the free writer, or null.
// Gives the ideas with the best one first: [{ text, points, by, won, of }].
export async function rankIdeas(ideas, ask, { check = () => {}, most = 5 } = {}) {
  // The strongest on paper take part. More than a handful would take minutes and change little.
  const all = [...ideas].sort((a, b) => b.points - a.points).slice(0, most).map((i) => ({ ...i, won: 0, of: 0 }));
  if (ask) {
    for (let a = 0; a < all.length; a += 1) for (let b = a + 1; b < all.length; b += 1) {
      check();
      const better = await prefers(ask, WHOLE.idea, all[a].text, all[b].text, { name: 'Video' });
      all[a].of += 1; all[b].of += 1;
      if (better === 'a') all[a].won += 1; else if (better === 'b') all[b].won += 1; else { all[a].won += 0.5; all[b].won += 0.5; }
    }
  }
  return [...all.sort((a, b) => b.won - a.won || b.points - a.points), ...ideas.filter((i) => !all.some((x) => x.text === i.text)).map((i) => ({ ...i, won: 0, of: 0 }))];
}
export const whyFirst = ({ won, of, points, by }) => (of ? `Gemma would rather watch it than the others ${won % 1 ? 'about ' : ''}${Math.floor(won)} of ${of} times. That is only an impression of a small model.`
  : by === 'app' ? 'It comes from the list of ideas that came with the app.' : `It says ${['little', 'one', 'two', 'all three'][points]} of the things that a story needs: somebody, something in the way, and what a camera can see.`);

// One of the ideas that came with the app, which was not made before. After all of them it starts over.
export function ownIdeas(mode, known = [], { count = 5, from = 0 } = {}) {
  const all = OWN_IDEAS[mode] ?? OWN_IDEAS.cartoon;
  const fresh = all.filter((text) => !known.some((k) => plain(k) === plain(text) || alike(k, text) >= 0.6));
  const list = fresh.length ? fresh : all;
  return list.map((_, i) => list[(i + from) % list.length]).slice(0, count).map((text) => ({ text, points: 3, by: 'app' }));
}
