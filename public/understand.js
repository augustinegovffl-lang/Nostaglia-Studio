// Reads what somebody typed in the one box, and works out what kind of video they want. Nothing has to be chosen by hand.
// It only decides what the words clearly say. Everything else stays as the mode has it.

const has = (text, words) => new RegExp(`(^|[^\\p{L}])(${words})($|[^\\p{L}])`, 'iu').test(text);
const count = (text, list) => list.reduce((n, [words, points]) => n + (has(text, words) ? points : 0), 0);

// What speaks for each mode, and how strongly.
const SIGNS = {
  gaming: [
    ['(video ?|computer |racing |arcade |platform |adventure |puzzle |mobile |old |childhood )games?|gaming|gamer|hill climb|minecraft|roblox|mario|sonic|pok[eé]mon|zelda|fireboy|watergirl|angry birds|subway surfers|temple run|crash bandicoot|spyro|pac-?man|tetris|nintendo|playstation|xbox|game ?boy|sega', 3],
    ['nostalgi\\p{L}*', 1], ['(cartoon|game|animated) (character|hero|driver)s?', 1], ['real (life|world)', 1],
    ['(runs?|running|ran) out of (gas|fuel|petrol|lives|coins|time)|power-?ups?|final boss|next level|level \\d+', 1],
  ],
  pov: [
    ["i remember|remember(ing)?|when i was|i used to|we used to|as a kid|growing up|back when|memory|memories|childhood home|grand(ma|pa|mother|father)'?s (house|kitchen|garden|radio|porch)", 4],
    ['(with|and) my (little |big |older |younger |best )?(brother|sister|mom|mum|dad|grandma|grandpa|cousin|friend|friends|family)', 2],
    ['pov|first[- ]person|through my (own )?eyes', 2], ['nostalgi\\p{L}*', 1], ["(19[5-9]\\d|200\\d)s?|(the )?('?[5-9]0s|nineties|eighties)", 1],
  ],
  cartoon: [
    ['cartoons?|anime|claymation|clay|stop[- ]motion|comic|pixel art|puppets?|animated', 3], ['funny|silly|hilarious|weird|joke|goofy', 2],
    ['talking (dog|cat|animal|bird|fish|toaster|\\p{L}+)|gets a job|first day as', 1],
  ],
  scenes: [
    ['image[- ]to[- ]video|scene editor|(starting|start|first|opening) (frame|picture|image)', 5],
    ['(bring|make|turn) (this|these|my|the|a) (\\p{L}+ )?(pictures?|photos?|images?|scenes?|drawings?) (to life|come alive|move|into a (video|clip))|animate (this|these|my|the) (\\p{L}+ )?(pictures?|photos?|images?|scenes?|drawings?|characters?)', 5],
  ],
  cinematic: [['cinematic|movie|short film|film|trailer|epic|dramatic|drama|thriller', 3], ['realistic|photorealistic|real life', 1]],
};

const ANIMALS = 'cat|kitten|dog|puppy|puppie|duck|goose|geese|frog|toad|sloth|penguin|hamster|guinea pig|mouse|mice|rat|pig|cow|horse|pony|ponie|donkey|sheep|goat|llama|chicken|hen|rooster|pigeon|parrot|owl|seagull|bear|fox(?:e)?|rabbit|bunny|bunnie|squirrel|raccoon|hedgehog|monkey|gorilla|lion|tiger|elephant|giraffe|camel|kangaroo|snail|turtle|tortoise|fish|goldfish|shark|octopus|crab|lobster|bee|ant|spider|worm';
const ANIMAL_FIRST = new RegExp(`^\\W*(?:[\\p{L}\\d'-]+[^\\p{L}\\d]+){0,3}?(?:${ANIMALS})s?(?![\\p{L}])`, 'iu'); // it is about the animal: "a very old dog runs a hotel", not "a man and his dog"

const LOOKS = [
  ['clay', 'claymation|clay|stop[- ]motion'], ['anime', 'anime|manga'], ['comic', 'comic( ?book)?'], ['pixel', 'pixel ?art|8-?bit|16-?bit'], ['puppet', 'puppets?|muppets?'],
  ['painting', 'painting|painted|watercolou?r|gouache|storybook'], ['super8', 'super ?8|8 ?mm'], ['camcorder', 'camcorder|vhs|home video'], ['disposable', 'disposable camera'],
  ['film3d', '3d (animated|animation|cartoon|film|movie)'], ['cartoon', 'cartoon'], ['real', 'photorealistic|realistic|real life'],
];

const NUMBERS = { a: 1, an: 1, one: 1, two: 2, three: 3, half: 0.5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, sixty: 60, ninety: 90 };
// Words that go on with a story don't stand between a length and the video: "he had ten minutes to finish the film" says nothing about ours.
const VIDEO = '(?:(?!(?:for|to|of|in|on|at|before|after|until|till|and|with|from|the|this|that|his|her|their|my|he|she|it|they|we|i|later|while|as|who|which)[ -])[\\p{L}-]+[ -]+){0,4}?(?:videos?|shorts?|clips?|films?|movies?|episodes?|reels?|tiktoks?|cartoons?|animations?|stor(?:y|ies)|skits?|trailers?|long)';
const NUMBER = `(\\d+(?:[.,]\\d+)?|${Object.keys(NUMBERS).join('|')})`;
const UNIT = '(s|secs?|seconds?|m|mins?|minutes?)';
// A length on its own, before or after the wish: "a cat robs a bank, 30 seconds". The s and the m have to be written out there: "a street, 90s".
const ALONE = `(?:(?:about|around|maybe|roughly) )?${NUMBER}(?: a)?[ -]*(secs?|seconds?|mins?|minutes?)(?: and a half)?(?: (?:long|please|max|or so|total))*`;
const AT_END = new RegExp(`(?:^|[,.;:!?(\\n–-])\\s*${ALONE}\\s*[).!]*\\s*$`, 'iu');
const AT_START = new RegExp(`^\\s*\\(?${ALONE}\\s*[,.;:!)\\n–-]\\s*`, 'iu');
// The same as somebody says it out loud: "30 seconds of a cat", and at the end without a comma, unless the words before it lead to the number, as
// in "he counts to 30 seconds".
const LEADS_TO_IT = `${Object.keys(NUMBERS).join('|')}|hundred|\\d+|about|around|maybe|roughly|the|to|in|for|of|at|by|on|after|before|until|till|since|within|under|over|than|every|each|last|first|final|only|just|next|another|exactly|almost|nearly|these|those|his|her|their|its|my|our|your|with|and|or|but|is|are|was|were|be|has|have|had|got|gets?|needs?|takes?|took|lasts?|lasted|counts?|counted|waits?|waited|holds?|held|sleeps?|slept|stays?|stayed|stands?|stood|runs?|ran|goes|went`;
const SAID_FIRST = new RegExp(`^\\s*(?:(?:make|give|show|film|i want|i need)(?: me)? )?${ALONE}\\s+(?:about|of(?= (?:an?|the|my|our|your|two|three|some(?:body|one)?)(?![\\p{L}])))\\s+`, 'iu');
const SAID_LAST = new RegExp(`(?<!(?:^|[^\\p{L}\\d])(?:${LEADS_TO_IT}))\\s+${ALONE}\\s*[.!]*\\s*$`, 'iu');
const lengthOf = (found) => {
  if (!found) return null;
  const n = NUMBERS[found[1].toLowerCase()] ?? Number(found[1].replace(',', '.'));
  const half = /and a half/i.test(found[0]) ? 0.5 : 0;
  return Math.round((n + half) * (/^m/i.test(found[2]) ? 60 : 1)) || null;
};
// "He waits at the stop, ten minutes" is no length for a short.
const find = (text, ways) => ways.map((way) => way.exec(text)).find((found) => found && lengthOf(found) >= 5 && lengthOf(found) <= 180) ?? null;
const alone = (text) => find(text, [AT_END, AT_START, SAID_FIRST]);
// Only a time that is about the video counts, not "he waits ten minutes".
export function secondsIn(text) {
  return lengthOf(new RegExp(`(?:^|[^\\p{L}\\d])${NUMBER}(?: a)?[ -]*${UNIT}(?: and a half)?[ -]+${VIDEO}(?![\\p{L}])`, 'iu').exec(text)
    || new RegExp(`(?:make it|keep it|length:?|lasts?|lasting|(?:videos?|shorts?|clips?|films?|movies?|cartoons?)(?: (?:of|for|that is|that's))?)(?: about| around)? ${NUMBER}(?: a)?[ -]*${UNIT}(?![\\p{L}])`, 'iu').exec(text)
    || alone(text) || find(text, [SAID_LAST]));
}

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// modes: [{ id, name, base, looks, own }]. presets: [{ id, name, mode }]. people: names of saved characters.
// Gives { mode, sure, preset, seconds, options } with only what the words decide. sure is false when the mode is a guess.
export function understand(text, { modes, presets = [], people = [] }) {
  const said = String(text || '');
  const preset = presets.find((p) => has(said, escaped(p.name)));
  const own = modes.find((m) => m.own && has(said, escaped(m.name)));
  const named = modes.find((m) => !m.own && has(said, escaped(m.name)));
  let sure = true;
  let id = preset?.mode || own?.id || (has(said, 'in this town|town (where|with one)') ? 'town' : named?.id);
  if (!id) {
    const points = Object.fromEntries(Object.entries(SIGNS).map(([mode, signs]) => [mode, count(said, signs)]));
    if (people.some((name) => has(said, escaped(name)))) points.gaming += points.scenes ? 0 : 4;
    // A cartoon character in the real world is not a cartoon.
    if (points.cartoon && has(said, 'real (life|world)|photorealistic|realistic') && has(said, '(cartoon|game) (character|hero|driver)s?')) points.gaming += 3;
    const [best, most] = Object.entries(points).reduce((a, b) => (b[1] > a[1] ? b : a));
    // The page asks what kind it is, and this is what "You choose" means: "a cat robs a bank" is more fun as a cartoon than as a film.
    id = most ? best : ANIMAL_FIRST.test(said) ? 'cartoon' : 'cinematic';
    sure = most > 1;
  }
  const mode = modes.find((m) => m.id === id) || modes[0];
  const options = {};
  const look = LOOKS.find(([name, words]) => mode.looks.includes(name) && has(said, words))?.[0];
  if (look && mode.base !== 'town') options.look = look;
  if (has(said, 'pov|first[- ]person|through my (own )?eyes')) options.firstPerson = true;
  if (has(said, 'third[- ]person')) options.firstPerson = false;
  const quiet = has(said, '(no|without( a| any)?) (narrat(or|ion)|voice ?over|voice|talking|speaking|words)|silent');
  // In a game hero's world the narrator is the grown-up player, who talks to the hero.
  if (mode.base === 'gaming') {
    if (quiet) options.narrator = false;
    else if (has(said, "narrat(or|ed|ion|es)|voice ?over|emotional voice|i('m| am)? (talk|speak)(ing)? to|i tell (him|her|them)|(talks|speaks|talking|speaking) to (him|her|them|the (hero|character))")) options.narrator = true;
  } else if (quiet) options.voice = '';
  else if (has(said, 'narrat(or|ed|ion)|voice ?over')) options.voice = 'first';
  if (has(said, '(no|without( any)?) (captions?|subtitles?|words|text)|silent')) options.captions = false;
  else if (has(said, 'captions?|subtitles?')) options.captions = true;
  if (has(said, 'fast[- ]paced|quick cuts')) options.pace = 'quick';
  if (has(said, 'slow[- ]paced|calm|peaceful')) options.pace = 'calm';
  return { mode: mode.id, sure, preset: preset?.id || '', seconds: secondsIn(said), options };
}

// How many scenes a planned video of this length has. Each is long enough for one whole sentence and for something to happen: three seconds
// were not, they left room for six words.
export const scenesIn = (seconds, pace) => Math.max(1, Math.min(40, Math.ceil(seconds / (pace === 'quick' ? 4 : 5))));

// "A cat robs a bank, 30 seconds" is a wish and a length, and the length is no part of the story. Without the comma it stays, because
// "a man holds his breath 90 seconds" loses its point without it.
function withoutLength(text) {
  const [part] = alone(text) ?? [];
  if (!part) return text;
  const rest = text.startsWith(part) ? text.slice(part.length) : text.slice(0, -part.length) + (/^[.!?]/.test(part) ? part[0] : '');
  return rest.trim() || text;
}
// What the writer gets: the wish itself, without "hey, can you make me" and without its length.
export const wishOf = (text) => {
  const plain = withoutLength(String(text || '').trim()).replace(/^((hey|hi|hello|ok(ay)?|yo|please|so)[,!. ]+)+/i, '').replace(/^(can|could|would) you (please )?/i, '').replace(/^please /i, '');
  // The town's stories begin with their rule.
  const town = /^.{0,60}?\bin this town\b[ -]*(?:(?:video|short|story|episode)s?\b)?[\s:,-]*(?:(?:about|where|in which)\b)?[\s:,]*(.+)$/is.exec(plain);
  return town ? `In this town, ${town[1].trim()}` : plain;
};

// A name for whoever is in a dropped picture, so the story can mention them.
export function nameIn(text) {
  const words = String(text || '');
  const called = /\b(?:named|called)\s+([\p{L}][\p{L}'-]+)/iu.exec(words)?.[1] || /\bof\s+(\p{Lu}[\p{L}'-]+)(?=[\s,.!?]|$)/u.exec(words)?.[1];
  const other = [...words.matchAll(/(?<=[\p{L},]\s+)\p{Lu}[\p{Ll}'-]+/gu)].map(([w]) => w).find((w) => !/^(I|In|The|A|My|Hill|Nostalgia|He|She|They|It|Then|And|But|When)$/.test(w));
  const first = /^(\p{Lu}[\p{Ll}'-]+)\s+(?:is|gets|runs|goes|has|finds|from|and)\b/u.exec(words)?.[1];
  const found = called || first || other || 'Hero';
  return /^(he|she|it|they|this|that|someone|somebody|everyone)$/i.test(found) ? 'Hero' : found[0].toUpperCase() + found.slice(1);
}
