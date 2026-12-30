// Small tools to compare sentences, so that a stage can check a story without asking an AI model.
export const wordsIn = (text) => String(text ?? '').match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
export const howMany = (text) => wordsIn(text).length;

const EMPTY = new Set(`a an the this that these those and or but so because then than as at by for from in into of off on onto out over to up down with without
  is are was were be been being am do does did done has have had having will would can could may might must should shall
  i me my mine we us our you your he him his she her hers it its they them their who whom whose which what when where why how
  not no nor only just very too also again still even ever all any some every each both one two there here now today
  get gets got go goes going gone went come comes came make makes made take takes took let lets want wants wanted wanting need needs
  something somebody someone anything anybody everything everybody nothing nobody thing things`.split(/\s+/));

// The same root for "rolls", "rolled" and "rolling". Rough, but always the same for both sides of a comparison.
export function root(word) {
  const w = word.toLowerCase().replace(/’/g, "'").replace(/'s?$/, '');
  if (w.length < 4) return w;
  const bare = w.replace(/(ies|ied)$/, 'y').replace(/(ing|ed|es|s)$/, (end) => (w.length - end.length >= 3 ? '' : end));
  return bare.replace(/([b-df-hj-np-tv-z])\1$/, '$1').replace(/e$/, '');
}

// The words that say something, by their roots.
export const content = (text) => new Set(wordsIn(text).filter((w) => w.length > 2 && !EMPTY.has(w.toLowerCase())).map(root));
// The words of a that b has too. "fish", "fishing" and "fisherman" count as one.
export function shared(a, b) {
  const other = [...content(b)];
  const kin = (one, two) => two.length > 3 && one.startsWith(two);
  return [...content(a)].filter((w) => other.some((o) => o === w || kin(o, w) || kin(w, o)));
}
// How much of the shorter text is also in the other one, from 0 to 1. Two or three words prove nothing.
export function alike(a, b) {
  const least = Math.min(content(a).size, content(b).size);
  return least > 2 ? shared(a, b).length / least : 0;
}
export const plain = (text) => wordsIn(text).join(' ').toLowerCase();
export const sentence = (text) => {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().replace(/[,;:–-]+$/, '');
  return t && t[0].toUpperCase() + t.slice(1) + (/[.!?…"”]$/.test(t) ? '' : '.');
};
export const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

// What a place or a thing is, without what is said about it: "a small, old wooden dock jutting into a grey lake, tall reeds" is an "old
// wooden dock". "Dark, plush cinema" starts with a word that only says how it is.
const ONLY_HOW = /^((dark|bright|small|large|big|old|quiet|empty|dusty|tiny|long|narrow|wide|warm|cold|co[sz]y|sunny|busy|simple|worn|weathered)\s*)*$/i;
// "Standing with" goes on. A king, a building and a bed only end like it.
const GOES_ON = / (?:(?:lit|(?!(?:king|viking|ring|earring|wing|string|spring|swing|sling|thing|ceiling|building|painting|clearing|crossing|landing|railing|awning|clothing|pudding|duckling|gosling|sibling|bed|shed|sled|seed|weed|reed|moped)\b)\w+(?:ing|ed)) )?(?:with|of|in|into|on|onto|at|by|beside|behind|between|near|next|along|around|under|over|above|inside|outside|across|through|up|down|where|that|which|full|from|to|and|overlooking) /i;
export const whatIs = (looks) => (String(looks ?? '').split(/[,.;:]/).map((p) => p.trim().replace(/^(an?|the) /i, '')).find((p) => !ONLY_HOW.test(p)) ?? '').split(GOES_ON)[0];

// How many a name of a story stands for: 0 for one single figure, 3 for "the three pigs", and Infinity for a crowd that nobody counts, such as
// "the neighbours". Whoever draws or counts them has to know. looks: how they look, which often says it better than the name.
const NUMBERS = { two: 2, both: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100, several: Infinity, many: Infinity, some: Infinity, few: Infinity };
const NUMBER = `(${Object.keys(NUMBERS).join('|')}|\\d+)`;
const TOGETHER = 'crowd|group|queue|bunch|gang|herd|flock|swarm|litter|family|team|crew|choir|audience|police|couple|duo|trio';
// A few more that are also something else: "the finish line", "the rubber band".
const OR_THINGS = 'row|line|class|band|club|pack|pair';
const PLURAL = /^(people|men|women|children|kids|boys|girls|folks?|parents|grandparents|neighbou?rs|guests|customers|passengers|visitors|strangers|others|twins|triplets|siblings|mice|geese|police)$/i;
// These end like several and are one thing.
const ALONE = /(ss|us|is|os|glasses|scissors|trousers|pants|jeans|shorts|headphones|binoculars|stairs|lens)$/;
const FAMILY = '(?:mom|mum|mother|dad|father|grandma|grandpa|grandmother|grandfather|granny|brother|sister|aunt|uncle|son|daughter|wife|husband)';
const ONE = `(?:(?:the |a |an |my )?[A-Z][\\w'’]*|(?:the|a|an|my|his|her) [\\w'’]+|${FAMILY})`;
const TWO = new RegExp(`^(?:my |our )?${ONE} and ${ONE}$`);
// The part of a name that says what it is: "the boys" of "the boys next door".
const head = (name) => name.split(/ (?:next|in|on|at|from|with|without|of|who|that|behind|under|named|called)(?= )/i)[0];
const several = (word) => PLURAL.test(word) || (/^[a-z][a-z'’-]*[a-z]s$/.test(word) && !ALONE.test(word));
export function howManyAre(name, looks = '') {
  const said = String(name).trim();
  const last = wordsIn(head(said)).at(-1) ?? '';
  const first = String(looks).split(/[,.;:(]/)[0].trim();
  const group = new RegExp(`^(?:${TOGETHER})$`, 'i').test(last) || (new RegExp(`^(?:${OR_THINGS})$`, 'i').test(last) && !/^(an?|one|the) /i.test(first) && wordsIn(first).some(several));
  const counted = (text) => {
    const m = new RegExp(`^(?:(?:the|my|our|his|her|their|all|about|around|a|exactly|another|group|family|gang|row|of) )*${NUMBER} (?:of )?(.+)$`, 'i').exec(text);
    // "Two metres tall" and "three years old" are one single figure.
    return m && !/^(\w+ )?(met(re|er)s?|feet|foot|inch(es)?|years?|times|cent\w+|storeys?|stories)\b/i.test(m[2]) && wordsIn(m[2]).some(several) ? NUMBERS[m[1].toLowerCase()] ?? Number(m[1]) : 0;
  };
  const article = /^(the|an?|my|our|his|her|their|all|some|[\w.]+['’]s?) /i.test(said);
  // Otto is one, and so is "the snowman", also when he is "three snowballs with a carrot nose".
  if (!several(last) && !group && !TWO.test(said) && !counted(said) && (!article || /^[a-z]/.test(last))) return 0;
  const number = counted(first) || counted(said);
  if (number > 1) return number;
  if (group || new RegExp(`^(?:the |an? )?(?:[\\w-]+ ){0,2}(?:${TOGETHER}|${OR_THINGS})(?: of (?!(?:one|a|an|old|new)\\b)|$)`, 'i').test(first)) return /\b(couple|pair|duo)\b/i.test(`${first} ${last}`) ? 2 : /\btrio\b/i.test(`${first} ${last}`) ? 3 : Infinity;
  if (TWO.test(said)) return 2;
  if (PLURAL.test(last)) return Infinity;
  return article && several(last) && !/^(an?|one) /i.test(first) ? Infinity : 0;
}
export const areSeveral = (names) => names.length > 1 || names.some((n) => howManyAre(n) > 0);
// More than fit side by side into one picture. Nobody compares their faces.
export const isCrowd = (name, looks) => howManyAre(name, looks) > 4;
// What tells a picture model, or somebody who looks at the picture, how often each of them is there: "There is exactly one Otto and one cook in
// the picture. The three pigs are there just once."
export function onceEach(names, where = '') {
  const one = names.filter((n) => !howManyAre(n));
  return [one.length && sentence(`There is exactly ${list(one.map((n) => `one ${bare(n)}`))} ${where}`.trim()), ...names.filter((n) => howManyAre(n)).map((n) => sentence(`${n} are ${(!one.length && where) || 'there'} just once`))].filter(Boolean).join(' ');
}

// What somebody has to count in a picture: "three tall blue vases", and not "three hours", "three of them" or "he tried it eleven times". One
// and two are painted right, and nobody counts more than twelve.
const UNSEEN = /^(seconds|minutes|hours|days|nights|mornings|evenings|weeks|weekends|months|years|summers|winters|times|tries|dollars|cents|euros|pounds|miles|met(re|er)s|feet|inches|steps|words|percent|degrees|pieces|others|things)$/;
const NO_THING = /^(of|in|at|on|to|for|from|with|and|or|than|more|less|past|who|that|which|is|was|has|does|his|its|this|the|an?|o'clock)$/;
export function countedIn(text) {
  for (const part of String(text ?? '').split(/[.;:!?\u2013\u2014]+/)) {
    const words = wordsIn(part.toLowerCase());
    for (let i = 0; i < words.length; i += 1) {
      const n = words[i] === 'dozen' ? 0 : NUMBERS[words[i]] ?? Number(words[i]);
      if (!(n > 2 && n < 13)) continue;
      for (let k = i + 1; k < words.length && k < i + 6 && !NO_THING.test(words[k]); k += 1) {
        if (!several(words[k])) continue;
        if (!UNSEEN.test(words[k])) return words.slice(i, k + 1).join(' ');
        break;
      }
    }
  }
  return null;
}

// "the broom man" without his article, for "exactly one broom man".
export const bare = (name) => String(name).replace(/^(the|a|an|my) /i, '');

const escaped = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const whole = (name, flags) => new RegExp(`(^|[^\\p{L}\\p{N}])${escaped(name)}(?![\\p{L}\\p{N}])`, flags);
// Whether a text names somebody. names: everybody and every place there is, because "Strawberry Carl" and "Carl's kitchen" don't name Carl.
export const isNamed = (name, text, names = []) => whole(name, 'iu').test(names.filter((n) => n.length > name.length && whole(name, 'iu').test(n)).reduce((left, n) => left.replace(whole(n, 'giu'), '$1…'), String(text ?? '')));
// The same words for somebody who knows nobody by name, such as the picture model: "Otto's headband" becomes "the snail's headband".
// who: [{ name, is }], is: "snail".
export const unnamed = (text, who) => [...who].filter((w) => w.is).sort((a, b) => b.name.length - a.name.length)
  .reduce((t, { name, is }) => t.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:(?:[Tt]he|[Aa]n?|[Mm]y|his|her|our) )?${escaped(bare(name))}(?![\\p{L}\\p{N}])`, /^\p{Lu}/u.test(bare(name)) ? 'gu' : 'giu'), `the ${is}`), String(text ?? ''))
  .replace(/(^|[.!?:]\s+)the (?=\p{Ll})/gu, '$1The ');
const BODY = 'faces?|heads?|eyes?|hands?|paws?|arms?|legs?|feet|foot|back|ears?|noses?|mouths?|tails?|wings?|beaks?|shoulders?';
// Whoever is looked for, waited for or thought of isn't there, and neither is whoever wrote a letter.
const AWAY = '(?:(?:look|search|wait|listen|long|hop|ask|call|shout)(?:s|e|es|ed|ing)?(?: (?!for\\b)[\\w-]+){0,3} for|(?:think|dream)(?:s|ing)? (?:of|about)|thought of|miss(?:es|ed|ing)?|without|no sign of|(?:letter|note|card|present|gift)s? (?:from|for|to))';
// Whether these words show somebody. "Otto's empty chair" is only a chair, and "Otto's paw" is a part of him.
export function isShown(name, text) {
  const own = escaped(bare(name));
  const there = String(text ?? '').replace(new RegExp(`\\b${AWAY} (?:(?:the|my|our|his|her|their|a|an|old|little|poor) )*${own}(?!['’])\\b`, 'gi'), ' ');
  return new RegExp(`\\b${own}(?:\\b(?!['’])|['’]s? (?:[\\w-]+ ){0,2}(?:${BODY}))\\b`, 'i').test(there);
}

// Seen from behind, or with a pot over the whole head: nobody can see the face of whoever the picture is about, who[0].
const HIDES = "\\b(?:hides?|bury|buries|covers?) (?:his|her|its|their) (?:whole |entire )?(?:face|head)s?\\b";
const FACELESS = new RegExp(`\\bseen (?:\\w+ )?from behind\\b|\\bbacks? (?:is |are )?(?:turned )?(?:to|towards?) (?:us|me|the viewer|the camera)\\b|\\bover (?:his|her|its|their) (?:whole|entire) (?:head|face)s?\\b|${HIDES}`, 'i');
export function isFaceless(who, start) {
  const says = String(start ?? '').split(/(?<=[.!?])\s+/).find((s) => FACELESS.test(s));
  if (!says || who.length < 2 || /^(both|they)\b/i.test(says)) return !!says;
  // Of several it is the one whom the sentence is about, and "Otto pulls at the dog, who hides its face" is about the dog at its end.
  const hides = says.search(new RegExp(HIDES, 'i'));
  const at = who.map((w) => [...(hides < 0 ? says : says.slice(0, hides)).matchAll(whole(bare(w), 'giu'))].map((m) => m.index)).map((l) => (l.length ? (hides < 0 ? l[0] : -l.at(-1)) : Infinity));
  return at[0] < Infinity && at[0] === Math.min(...at);
}

// Those of several who stand far behind the others: "Grandma stands far away on the right", "On the other side of the river stands the boy". They
// have to stand there themselves. In "Otto points at a light that is far away" and "Otto's house is far away" he is near.
const POSED = '(?:stands?|sits?|kneels?|lies|waits?|walks?|runs?|waves?|leans?|is|are)';
const SO = '(?:,? (?:very|all|still|there|alone|small|tiny|standing|sitting|waiting|walking|running|waving|lying|asleep))';
const WAY_OFF = '(?:far (?:away|behind|off|back)|in the (?:far )?(?:background|distance)|on the other side of the (?:river|street|road|lake|valley|bridge|field|meadow|sea|water))';
const THERE = "(?: (?:them|him|her|it|me|us|the others))?(?: (?:on|at|in|by|under|near|behind|beside) [\\w'’-]+(?: [\\w'’-]+){0,3}?)?";
export function farOff(who, start) {
  const says = String(start ?? '').split(/(?<=[.!?])\s+/);
  const far = who.filter((w) => {
    const name = `(?:(?:the|a|an|my) )?${escaped(bare(w))}`;
    const is = new RegExp(`(?:^|[,;:] |\\b(?:and|while|but|where) )${name}(?: and (?:(?:the|a|an|my|his|her) )?[\\w'’-]+)? ${POSED}${SO}{0,2},? ${WAY_OFF}\\b|(?:^|[,;:] )${WAY_OFF}${THERE},? (?:${POSED} ${name}(?![\\w'’-])|${name} ${POSED}\\b)`, 'i');
    return says.some((s) => is.test(s));
  });
  return far.length < who.length ? far : [];
}

// What somebody is in who is only to be seen in a photograph or a painting, or "": "a small framed photograph of Grandma", "It shows
// Grandma, who laughs." They hang on the wall then, and nobody stands in the room.
const PICTURES = '(?:photo(?:graph)?|picture|portrait|painting|drawing|poster|snapshot|polaroid)s?';
export function onlyPictured(name, text) {
  const own = `${escaped(bare(name))}(?![\\p{L}\\p{N}])`;
  const said = String(text ?? '');
  const seen = (t) => new RegExp(`(?<![\\p{L}\\p{N}])${own}`, 'iu').test(t);
  const what = new RegExp(`\\b${PICTURES}\\b`, 'i').exec(said)?.[0].toLowerCase();
  if (!what || !seen(said)) return '';
  const close = `(?:(?:my|our|the|a|an|his|her|their|young|old|small|little|smiling|laughing|happy|late) |\\p{L}+(?:,| and) )*${own}`;
  const there = seen(said.replace(new RegExp(`\\b${PICTURES}(?: [\\p{L}-]+){0,4}? (?:of|shows?|showing|with) ${close}`, 'giu'), ' ').replace(new RegExp(`\\b(?:it|which|that|they) shows? ${close}`, 'giu'), ' '));
  return there ? '' : what;
}

// What a video model makes a noise of, and what nobody misses: "a humming light, rain" is only rain.
export const NOISE = /\b(static|hiss\w*|hum(s|ming)?|buzz\w*|whirr?\w*|crackl\w*|dron(e|es|ing)|electric\w*|fluorescent|noise)\b/i;
export const withoutNoise = (sound) => String(sound ?? '').split(/\s*[,;]\s*(?:and )?|\s+and\s+/i).filter((p) => p && !NOISE.test(p)).join(', ');

// "scene 3", or "scenes 1, 2 and 5". at: the numbers from 0.
export const scenesAt = (at) => `scene${at.length > 1 ? 's' : ''} ${list(at.map((i) => String(i + 1)))}`;

// One thing that a stage found. at: the number of the scene, from 0. short: not worth filming like this. soft: only the words were
// compared, so somebody who understands them may know better. lines: only the words of these lines are wrong, from 0.
export const fault = (text, { at = null, short = false, soft = false, lines = null } = {}) => ({ text, short, ...(soft && { soft }), ...(lines && { lines }), ...(at !== null && { at }) });
