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

const LOOKS = [
  ['clay', 'claymation|clay|stop[- ]motion'], ['anime', 'anime|manga'], ['comic', 'comic( ?book)?'], ['pixel', 'pixel ?art|8-?bit|16-?bit'], ['puppet', 'puppets?|muppets?'],
  ['painting', 'painting|painted|watercolou?r|gouache|storybook'], ['super8', 'super ?8|8 ?mm'], ['camcorder', 'camcorder|vhs|home video'], ['disposable', 'disposable camera'],
  ['film3d', '3d (animated|animation|cartoon|film|movie)'], ['cartoon', 'cartoon'], ['real', 'photorealistic|realistic|real life'],
];

const NUMBERS = { a: 1, an: 1, one: 1, two: 2, three: 3, half: 0.5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, sixty: 60, ninety: 90 };
const VIDEO = '(?:[\\p{L}-]+[ -]+){0,4}?(?:videos?|shorts?|clips?|films?|movies?|episodes?|reels?|tiktoks?|long)';
// Only a time that is about the video counts, not "he waits ten minutes".
export function secondsIn(text) {
  const number = `(\\d+(?:[.,]\\d+)?|${Object.keys(NUMBERS).join('|')})`;
  const unit = '(s|secs?|seconds?|m|mins?|minutes?)';
  const found = new RegExp(`(?:^|[^\\p{L}\\d])${number}(?: a)?[ -]*${unit}(?: and a half)?[ -]+${VIDEO}(?![\\p{L}])`, 'iu').exec(text)
    || new RegExp(`(?:make it|keep it|length:?|lasts?|lasting)(?: about| around)? ${number}(?: a)?[ -]*${unit}(?![\\p{L}])`, 'iu').exec(text);
  if (!found) return null;
  const n = NUMBERS[found[1].toLowerCase()] ?? Number(found[1].replace(',', '.'));
  const half = /and a half/i.test(found[0]) ? 0.5 : 0;
  return Math.round((n + half) * (/^m/i.test(found[2]) ? 60 : 1)) || null;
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
    id = most ? best : 'cinematic';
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

// What the writer gets: the wish itself, without "hey, can you make me".
export const wishOf = (text) => {
  const plain = String(text || '').trim().replace(/^((hey|hi|hello|ok(ay)?|yo|please|so)[,!. ]+)+/i, '').replace(/^(can|could|would) you (please )?/i, '').replace(/^please /i, '');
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
