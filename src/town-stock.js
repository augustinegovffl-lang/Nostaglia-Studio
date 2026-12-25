// The words for everything in the storeroom (public/film/stock.js), so that a thing turns up in the picture when a script says its name.
// way: in a hand (small), on a head (worn) or next to somebody (large). wide, tall: how much room it needs, in units of about half a
// metre. out: too big for a living room. The rest goes to the thing itself, such as its colour.
const large = (what, wide, tall, words, more) => ({ what, way: 'large', wide, tall, words, ...more });
const small = (what, words, more) => ({ what, way: 'small', words, ...more });
const worn = (what, words, more) => ({ what, way: 'worn', words, ...more });
const OUT = { out: true };

export const STOCK = [
  large('tank', 3.2, 4.4, /\btanks?\b(?! top)/i, OUT),
  large('rocket', 1.9, 8.4, /\b(rockets?|space ?ships?)\b/i, OUT),
  large('ufo', 2.8, 4, /\b(ufos?|flying saucers?|aliens?)\b/i, OUT),
  large('horse', 2, 6.4, /\b(horses?|pony|ponies|donkeys?)\b/i, OUT),
  large('shark', 2.2, 4, /\bsharks?\b/i),
  large('dinosaur', 2.1, 6.4, /\b(dinosaurs?|t-rex|dragons?|crocodiles?|alligators?)\b/i, OUT),
  large('cannon', 1.9, 3.6, /\bcannons?\b/i, OUT),
  large('tent', 2.9, 3.6, /\btents?\b/i, OUT),
  large('snowman', 1.6, 5.5, /\bsnowm[ae]n\b/i, OUT),
  large('bike', 2.3, 3, /\b(bikes?|bicycles?)\b/i, OUT),
  large('bed', 2.6, 3.2, /\b(beds|mattress(es)?|(?<!\b(his|her|my|their|the|to|in|into|under) )bed)\b/i),
  large('vacuum', 1.1, 4.6, /\b(vacuums?( cleaners?)?|hoovers?)\b/i),
  large('fridge', 1.5, 5, /\b(fridges?|refrigerators?|freezers?)\b/i),
  large('television', 1.9, 4.5, /\b(tvs?|televisions?)\b/i),
  large('piano', 2.6, 3.8, /\bpianos?\b/i),
  large('throne', 1.7, 6.4, /\bthrones?\b/i),
  large('bathtub', 2.6, 3.4, /\b((bath|hot) ?tubs?|jacuzzis?)\b/i),
  large('robot', 1.8, 5.9, /\brobots?\b/i),
  large('chest', 1.8, 3.2, /\btreasures?( chests?)?\b/i),
  large('cactus', 1.4, 5.1, /\bcact(us|uses|i)\b/i),
  large('trashcan', 1.2, 2.9, /\b((trash|garbage)( ?cans?| bins?)?|dumpsters?)\b/i),
  large('parcel', 1.6, 2.3, /\b(parcels?|packages?|(cardboard |mystery )?box(es)?)\b/i),
  large('safe', 1.7, 3.5, /\b(a|the|his|her|my|their) (\w+ )?safe\b(?! (place|space|distance|side))/i),
  large('vending', 1.8, 5.9, /\bvending machines?\b/i),
  large('cart', 1.9, 3.7, /\b(shopping )?carts?\b/i),
  large('baby', 1, 2.7, /\b(bab(y|ies)|toddlers?)\b/i),
  large('ghost', 1.4, 5, /\bghosts?\b/i),
  large('mirror', 1.4, 5.3, /\bmirrors?\b/i),
  large('present', 1.3, 2.7, /\b(gifts?|(a|the|his|her|my|one|birthday|christmas) (\w+ )?presents?)\b/i),
  large('bomb', 1.2, 2.9, /\bbombs?\b/i),
  small('teddy', /\bteddy( bears?)?\b/i, { size: 0.42 }),
  small('shaker', /\bpepper\b(?! spray)/i),
  small('shaker', /\bsalt\b/i, { tint: '#f4f6f8', letter: 'S' }),
  small('burger', /\b(ham|cheese)?burgers?\b/i),
  small('donut', /\bdo(ugh)?nuts?\b/i),
  small('cookie', /\bcookies?\b/i),
  small('icecream', /\bice[ -]?creams?\b/i),
  small('banana', /\bbananas?\b/i),
  small('apple', /\bapples?\b/i),
  small('egg', /\beggs?\b/i),
  small('cheese', /\bcheese\b/i),
  small('loaf', /\b(loaf|loaves|bread|toast)\b/i),
  small('fish', /\b(fish(es)?|tuna|salmon)\b(?!ing)/i),
  small('milk', /\bmilk\b/i),
  small('drumstick', /\b(chicken (leg|wing|nugget)s?|fried chicken|drumsticks?)\b/i),
  small('pills', /\b(pills?|medicines?|vitamins?)\b/i),
  small('candle', /\bcandles?\b/i),
  small('key', /\b(a|the|his|her|my|their|our|one|house|car) (\w+ )?keys?\b/i),
  small('letter', /\b(letters?|envelopes?|invitations?|postcards?)\b/i),
  small('book', /\b(books?|diary|diaries)\b/i),
  small('trophy', /\b(trophy|trophies)\b/i),
  small('medal', /\bmedals?\b/i),
  small('gold', /\bgold( bars?)?\b(?! (car|watch|medal|chain|tooth|teeth|fish|toilet|ring)s?\b)/i),
  small('diamond', /\bdiamonds?\b(?! ring)/i),
  small('jewel', /\b(jewel(s|ry|lery)?|(wedding|engagement|diamond|gold) rings?)\b/i),
  small('alarmclock', /\b(alarm )?clocks?\b/i),
  small('hammer', /\bhammers?\b/i),
  small('sword', /\bswords?\b/i),
  small('guitar', /\bguitars?\b/i),
  small('pillow', /\bpillows?\b/i),
  small('sock', /\bsocks?\b/i),
  small('shoe', /\b(shoes?|sneakers?|boots?|slippers?)\b/i),
  small('remote', /\bremotes?( controls?)?\b(?! (place|village|island|town))/i),
  small('flower', /\b(flowers?|roses?|tulips?)\b/i),
  small('rock', /\b(a|the|this|his|her|my|one|pet|some|\w+s) (\w+ )?(rocks?|stones?)\b/i),
  small('toothbrush', /\btoothbrush(es)?\b/i),
  small('soap', /\b(soap|shampoo)\b/i),
  small('paperroll', /\btoilet paper\b/i),
  small('magnet', /\bmagnets?\b/i),
  small('bell', /\b(a|the|his|her|this) (\w+ )?bell\b(?! (rang|rings|pepper))/i),
  worn('hat', /\bcrowns?\b/i, { hat: 'crown' }),
  worn('hat', /\bhelmets?\b/i, { hat: 'hard' }),
  worn('hat', /\bparty hats?\b/i, { hat: 'party' }),
  worn('hat', /\b(pajamas|pyjamas|night ?caps?)\b/i, { hat: 'nightcap' }),
  worn('bucket', /\bbuckets?\b/i),
  worn('wig', /\bwigs?\b/i),
];

const NUMBERS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11 };
const LOTS =
  '(?:\\w+ )?(?:hundred|thousand|million)s?|dozens?|twelve|\\w*teen|\\w*ty(?:-\\w+)?|all the|so many|too many|a lot of|lots of|full of|a (?:pile|mountain|bag|truck) of';
const MANY = new RegExp(`\\b(?:${LOTS}|(${Object.keys(NUMBERS).join('|')})|(\\d+))\\s+(?:of\\s+)?(?:[\\w']+\\s+){0,3}$`, 'i');
// How many of them the words before it promise. Nobody counts further than sixteen.
export function howMany(before, plural) {
  const m = MANY.exec(before);
  if (!m) return plural ? 3 : 1;
  return Math.min(16, NUMBERS[m[1]?.toLowerCase()] || Number(m[2]) || 16);
}
// The last thing in the text that the storeroom has, because that is where the joke is.
export function inStock(text) {
  let best = null;
  for (const { words, ...thing } of STOCK) {
    const m = words.exec(text);
    if (!m || (best && m.index + m[0].length <= best.end)) continue;
    const noun = m[0].split(' ').at(-1);
    const plural = /[^su]s$/i.test(noun) || /(ies|men)$/i.test(noun);
    best = { ...thing, index: m.index, end: m.index + m[0].length, count: howMany(text.slice(0, m.index), plural && thing.way !== 'worn') };
  }
  return best;
}

// People who turn up more than once: "two hundred mayors".
const TWINS = [
  ['mayor', /\bmayors\b/i],
  ['greg', /\b(police(men| officers)?|officers|cops|guards|sheriffs)\b/i],
  ['kevin', /\bkevins\b/i],
  ['mike', /\bmikes\b/i],
  ['dad', /\b(dads|fathers)\b/i],
  ['mom', /\b(moms|mothers|mums)\b/i],
  ['grandma', /\b(grandmas|grannies|grandmothers)\b/i],
  ['chad', /\bchads\b/i],
  ['dave', /\bdaves\b/i],
];
export function twins(text) {
  for (const [who, words] of TWINS) {
    const m = words.exec(text);
    const count = m && howMany(text.slice(0, m.index), false);
    if (count > 1) return { who, count, index: m.index, end: m.index + m[0].length };
  }
  return null;
}

// What nobody is allowed to do or to have, in words that fit on a sign: "the moon" is NO MOON.
const short = (text) => {
  const words = text
    .replace(/^(in this town|somebody|the mayor|today|now)\b,?/i, '')
    .replace(/["'“”.,!?]/g, '')
    .replace(/\b(the|a|an|all|any|every|his|her|my|your|their|of)\b/gi, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const said = words.slice(-2).join(' ');
  return said.length > 15 ? words.at(-1) : said;
};
export function banned(text) {
  const is =
    /^(.*?)\b(?:is|are|was|were|been|became|gets|got) (?:now |completely |totally |strictly |officially )?(?:illegal|forbidden|banned|outlawed|against the law|not allowed)\b/i.exec(
      text,
    );
  const doing = /\b(?:illegal|forbidden|against the law|not allowed|a crime) to (\w+)([^,.!?]*)/i.exec(text);
  if (doing) {
    const ing = doing[1]
      .replace(/ie$/i, 'y') // die, dying
      .replace(/([^e])e$/i, '$1') // smile, smiling
      .replace(/^([^aeiou]*[aeiou])([bdgmnprt])$/i, '$1$2$2'); // run, running
    const both = short(`${ing}ing ${doing[2]}`);
    const index = text.indexOf(doing[1], doing.index + doing[0].length - doing[1].length - doing[2].length);
    return [{ text: (both.includes('ing') ? both : `${ing}ing`).toUpperCase(), index, end: index + doing[1].length }];
  }
  const made = /\b(?:made|declared) (.+?) (?:illegal|forbidden|against the law)\b/i.exec(text);
  const did = /\b(?:banned|outlawed|forbade) (.+?)(?: (?:again|forever|twice|(?:\w+ )?more times?|from .*|for .*))?(?:[.!?]|$)/i.exec(text);
  const list = is ? [is[1].split(',').at(-1)] : made ? [made[1]] : did ? did[1].split(/,\s*(?:and\s+)?|\s+and\s+/i) : [];
  return list
    .filter((part) => /\w/.test(part))
    .slice(0, 3)
    .map((part) => ({
      text: short(part).toUpperCase(),
      index: text.indexOf(part) + part.search(/\S/),
      end: text.indexOf(part) + part.trimEnd().length,
    }))
    .filter((x) => x.text && x.text.length < 17);
}
