// Reads a finished story line by line, the way a director does before the first rehearsal: who is in it, what happens and on
// which word, where it is and when. What the story writer filled in for a scene ("stage") comes first; the words say the rest.
import { wordsOf } from '../public/film/timing.js';
import { banned, inStock, twins } from './town-stock.js';

const plain = (w) =>
  w
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, '');

// The regulars, and the words that stand for them.
const REGULARS = [
  ['mayor', /\b(the |our )?mayor\b/i],
  ['mom', /\b(my |his |her |the )?(mom|mother|mum|mama)\b/i],
  ['dad', /\b(my |his |her |the )?(dad|father|papa)\b/i],
  ['grandma', /\b(my |his |her |the )?(grandma|granny|grandmother|nana)\b/i],
  ['greg', /\b(the |his |a )?(police(man)?|officers?|cops?|guards?|sheriff)\b/i],
  ['mike', /\b(my |his )?(best friend|friend mike|mike)\b|\b(somebody|someone|anybody)\b|\b(every time|when|if) you\b/i],
  ['chad', /\bchad\b|\b(a|the) rich (man|guy|kid)\b|\bmillionaire\b/i],
  ['dave', /\bdave\b|\bhomeless man\b/i],
  ['kevin', /\b[Kk]evin\b|\b(I|I'm|I'd|I'll|I've|me|We|we|us)\b/],
];
// Everybody else a story can talk about. look: what makes them easy to recognise (see peopleFor in town-director.js).
const OTHERS = [
  ['teacher', /\b(teacher|headmaster|principal)\b/i],
  ['doctor', /\b(doctor|nurse|dentist)\b/i],
  ['king', /\b(king|queen)\b/i],
  ['uncle', /\b(uncle|grandpa|grandfather)\b/i],
  ['aunt', /\baunt\b/i],
  ['neighbour', /\bneighbou?r\b/i],
  ['judge', /\bjudge\b/i],
  ['lawyer', /\blawyers?\b/i],
  ['baker', /\b(baker|chef|waiter)\b|\b(a|an|the|my|our|his|her|this|new|old) cook\b/i],
  ['cashier', /\b(cashier|clerk|shopkeeper|sales(man|woman))\b/i],
  ['banker', /\bbankers?\b|\bbank (manager|teller)\b/i],
  ['driver', /\bdriver\b/i],
  ['girl', /\b(a|the|one|this|my|new|little) (girl|sister)\b/i],
  ['kid', /\b(a|the|one|this|my|new|little|another) (new )?(kid|boy|child|brother|student)\b/i],
  ['woman', /\b(woman|lady|bride)\b/i],
  ['oldman', /\bold (man|guy)\b/i],
  ['man', /(?<!\bold )\b(man|guy|stranger|groom)\b/i],
];
const BEASTS = [
  ['rabbit', /\b(rabbits?|bunny|bunnies|patri+ck)\b/i, /\b(rabbits|bunnies)\b/i],
  ['goose', /\b(goose|geese|ducks?|swans?)\b/i, /\b(geese|ducks|swans)\b/i],
  ['pigeon', /\b(pigeons?|birds?|seagulls?|crows?)\b/i, /\b(pigeons|birds|seagulls|crows)\b/i],
  ['dog', /(?<!\bhot[ -]?)\b(dogs?|pupp(y|ies)|wolf)\b/i, /(?<!\bhot[ -]?)\b(dogs|puppies)\b/i],
  ['cow', /\b(cows?|bull)\b/i, /\bcows\b/i],
  ['cat', /\b(cats?|kittens?)\b/i, /\b(cats|kittens)\b/i],
  ['snail', /\bsnails?\b/i, /\bsnails\b/i],
];
// Furniture is only somebody in a story that lets it do or say something: "The stairs said", but not "I fell down the stairs".
// "To the toilet" is always a place to go to.
const ALIVE = [
  [
    'stairs',
    /\b(stairs|staircases?|escalators?)\b/i,
    /\b(all|every|other|many|hundreds of) (the |of the )?(other )?(stairs|staircases|escalators)\b/i,
  ],
  ['toilet', /(?<!\bto (?:the|my|a|his|her) )\btoilets?\b/i, /\btoilets\b/i],
];
const DEEDS =
  '(said|says?|asked|asks?|yell|yelled|whispered|told|answered|laughed|cried|ran|runs?|walked|left|came|threw|chased|followed|hates?|hated|loves?|loved|wants?|wanted|refused?|(only |never |always )?works?|(is|are|was|were) (sad|angry|happy|jealous|lonely|scared|alive))';
// Whatever talks without being one of those two: a fridge, a tree, a sign. Nobody else moves their lips then.
const TALKING_THING =
  /\b(door|fridge|oven|toaster|microwave|kettle|car|bus|taxi|truck|train|tree|plant|flower|grass|house|building|wall|floor|roof|window|mirror|chair|table|sofa|couch|bed|lamp|light|clock|phone|tv|television|radio|computer|printer|machine|robot|voice|speaker|sign|statue|bench|bin|lift|elevator|bridge|road|street|letter|book|newspaper|homework|sandwich|cheese|pizza|bread|banana|apple|potato|cabbage|egg|cake|soup|shoe|sock|hat|umbrella|ball|balloon|pillow|spoon|fork|sun|cloud|sky|wind|rain|snow|snowman|sea|lake|river|town|shop|school|bank|box|parcel)s?\b/i;
// Things somebody can hold, with the words for them.
const ITEMS = [
  ['switch', /\b(switch|button|lever)\b(?! (on|off)\b)/i],
  ['hotdog', /\bhot[ -]?dogs?\b/i],
  ['soda', /\b(sodas?|cola|lemonade)\b/i],
  ['crisps', /\b(chips|crisps)\b/i],
  ['mop', /\bmops?\b/i],
  ['photo', /\b(photos?|photographs?|pictures?)\b/i],
  ['microphone', /\b(microphone|mic)\b/i],
  ['nightlight', /\bnight[ -]?lights?\b/i],
  ['canoe', /\b(canoe|kayak|rowing boat|boat)\b/i],
  ['cabbage', /\b(cabbages?|lettuce|salad)\b/i],
  ['sandwich', /\b(sandwich(es)?|bread|burger|toast)\b/i],
  ['pizza', /\bpizzas?\b/i],
  ['pineapple', /\bpineapples?\b/i],
  ['umbrella', /\bumbrellas?\b/i],
  ['phone', /\b(phones?|text|(?<!\ban? (?:\w+ )?\w+ )called(?! it\b))\b/i],
  ['cup', /\b(coffee|tea|cup)\b/i],
  ['soup', /\bsoups?\b/i],
  ['cereal', /\bcereal\b/i],
  ['spoon', /\bspoons?\b/i],
  ['cash', /\b(money|cash|dollars?|bucks|pay|paid|pays|bribe\w*|tax(es)?|rent)\b/i],
  ['moneybag', /\b(bank|rich|treasure)\b/i],
  ['briefcase', /\b(briefcase|suitcase|job|office|(to|at|from|for|after|my|his|her) work)\b/i],
  ['ball', /\b(ball|football|basketball)\b/i],
  ['balloon', /\b(balloons?|party|birthday)\b/i],
  ['newspaper', /\b(newspaper|news|homework|paper|book|contract|letter)\b/i],
  ['megaphone', /\b(speech|announced|megaphone)\b/i],
  ['clipboard', /\b(list|inspector|inspection|test|exam)\b/i],
  ['tickets', /\b(tickets?|fines?|fined)\b/i],
  ['stopsign', /\bstop sign\b/i],
  ['bag', /\b(bag|shopping|groceries)\b/i],
];

// "Somebody was already there." Nobody knows who yet, so the picture is the face of whoever found out.
const LURKS =
  /\b(?:somebody|someone|something) (?:else )?was (?:already |still |also )?(?:there|inside|home|waiting|sleeping|in there|under there|behind \w+|in (?:his|her|my|the) \w+)\b/i;
// "It was the mayor." So the mayor is right here.
const REVEALS = /^(?:and |but )?(?:it|that) was (?:only |just )?(?:the |my |his |her |our |a )?/i;
// What somebody does when a word is said. The first one that fits counts.
const VERBS = [
  [LURKS, { do: 'gasp', feel: 'shocked' }],
  [/\bgot (the \w+|it|them) back\b/i, { do: 'hold-up', feel: 'proud', sound: ['ding', -10] }],
  [/\b(did(n't| not) have|had no|ran out of) (any|a|an|money|time|more)\b/i, { do: 'shrug', feel: 'worried' }],
  [/\bbeg(s|ged|ging)?\b/i, { do: 'beg', feel: 'sad' }],
  [/\bhug(s|ged|ging)?\b/i, { do: 'hug', feel: 'sweet' }],
  [/\b(hungry|starving)\b/i, { do: 'hungry', feel: 'hopeful' }],
  [/(?<!\b(?:\w+n't|not|never|nobody) )\bsneez(es|ed|e|ing)\b/i, { do: 'sneeze', feel: 'sneeze', sound: ['slap', -9] }],
  [/(?<!\b(?:\w+n't|not|never|nobody) )\byawn\w*\b/i, { do: 'yawn', feel: 'yawn', sound: ['sigh', -9] }],
  [/\b(vibrat\w+|shiver\w*|trembl\w+|shak(es|ing)|freez(es|ing)|froze to)\b/i, { do: 'shiver', feel: 'panic', sound: ['rattle-2', -14] }],
  [/\bh(eld|olds?|olding) (his|her|their|my|your|its) (breath|nose)s?\b/i, { do: 'hold-breath', feel: 'puffed' }],
  [/\b(out of breath|breathless|panted|panting)\b/i, { do: 'pant', feel: 'huss' }], // "I ran out of breath." Nobody runs any more
  [/\bknock\w*\b/i, { do: 'flinch', feel: 'suspicious', sound: ['thud-2', -7], times: 3 }],
  [/\b(bell|phone|alarm) (rang|rings)\b/i, { feel: 'shocked', sound: ['ding', -8], times: 2 }],
  [/\b(danc\w+)\b/i, { do: 'dance', feel: 'laugh' }],
  [/\bsalut\w+\b/i, { do: 'salute', feel: 'stern' }],
  [/\b(waves?|waved|waving|goodbye|hello)\b/i, { do: 'wave', feel: 'happy' }],
  [/\b(clap\w*|applau\w+)\b/i, { do: 'clap', feel: 'happy', sound: ['crowd-cheer', -20] }],
  [/\b(compliment\w*|prais\w+|flatter\w*|thank(s|ed)?)\b/i, { do: 'clap', feel: 'sweet' }],
  [/\b(cheer\w*|celebrat\w+|won|wins|winner|proud)\b/i, { do: 'cheer', feel: 'proud' }],
  [/\b(laugh\w*|giggl\w+|funny)\b/i, { do: 'laugh', feel: 'laugh', sound: ['laugh-kid', -14] }],
  [/\b(cries|cried|cry|crying|sobb\w+|tears)\b/i, { do: 'wail', feel: 'cry' }],
  [/\b(scream\w*|yell\w*|shout\w*)\b/i, { do: 'scream', feel: 'yell' }],
  [/\bwhisper\w*\b/i, { do: 'whisper', feel: 'suspicious' }],
  [/\b(drinks?|drank|drinking|sips?|sipped)\b/i, { do: 'drink', feel: 'calm', hold: 'cup' }],
  [/\b(bit|bites|licks|licked) (me|him|her|us|you|your|my|his|the|everybody|somebody)\b/i, { do: 'argue', feel: 'angry' }], // that is no meal
  [/\b(eats?|ate|eating|chew\w*|bit|bites?)\b/i, { do: 'eat', feel: 'happy', hold: 'sandwich', sound: ['crunch-1', -14] }],
  [
    /\b((went|goes?|going) to sleep|(?<!\bto )sleeps?|slept|asleep|snor\w+|nap\w*)\b/i,
    { do: 'slump', feel: 'asleep', sound: ['sigh', -16] },
  ],
  [/\btired\b/i, { do: 'slump', feel: 'sleepy', sound: ['sigh', -16] }],
  [/\b(faint\w*|passed out|collaps\w+)\b/i, { do: 'faint', feel: 'dizzy', sound: ['thud-1', -9] }],
  [/\b(trip|trips|tripped|stumbl\w+)\b/i, { do: 'trip', feel: 'shocked', sound: ['thud-2', -8] }],
  [/\b(slip|slips|slipped)\b/i, { do: 'slip', feel: 'shocked', sound: ['bonk-2', -9] }],
  [/\b(arrest\w*|handcuff\w*)\b/i, { do: 'cuffed', feel: 'scared', arrest: true, sound: ['rattle-1', -14] }],
  [/\b(jump(s|ed|ing)?|hop(s|ped)?)\b/i, { do: 'jump', feel: 'laugh' }],
  [/\b(argu\w+|fight\w*|fought|complain\w*)\b/i, { do: 'argue', feel: 'angry' }],
  [/\b(shrug\w*|did not care|didn't care|whatever|nobody knows|nobody knew)\b/i, { do: 'shrug', feel: 'bored' }],
  [/\b(think\w*|thought|wonder\w*|idea|remember\w*|forgot|forget)\b/i, { do: 'think', feel: 'confused' }],
  [/\b(nod(s|ded)?|agreed|agrees)\b/i, { do: 'nod', feel: 'stern' }],
  [/\b(refus\w+|illegal|not allowed|forbidden|banned)\b/i, { do: 'stop', feel: 'stern' }],
  [
    /\b(sign(s|ed)|wrote|writes?|writing|fined|fines?)\b/i,
    { do: 'write', feel: 'stern', hold: ['tickets', 'pen'], sound: ['pencil-1', -18] },
  ],
  [/\b(count(s|ed|ing)?|point(s|ed|ing)?|that one)\b/i, { do: 'point', feel: 'stern' }],
  // "A man called Gary" and "the diner calls it wet lunch" are no phone calls, "a man called the police" is one.
  [
    /\b((?<!\ban? (?:\w+ )?\w+ )call(s|ed)?(?! it\b)|call(s|ed)?(?= (?:the|my|our|his|her|me|us|him|for|somebody|everybody)\b)|phone[ds]?|text(s|ed)?)\b/i,
    { do: 'phone', feel: 'worried', hold: 'phone' },
  ],
  [/\b(pay(s|ing)?|paid|dollars?|rich|bought|buys?|tax(es)?)\b/i, { do: 'rain-money', feel: 'smug', sound: ['cash-register', -12] }],
  [/\b(carr(y|ies|ied)|lift(s|ed)?)\b/i, { do: 'carry', feel: 'worried' }],
  [/\b(hid|hides?|hiding|ducked)\b/i, { do: 'cower', feel: 'scared' }],
  [/\b(gasp\w*|shock\w*|surpris\w+)\b/i, { do: 'gasp', feel: 'shocked', sound: ['crowd-gasp', -14] }],
  [/(?<!\b(?:in|last|next|since|until|every|of|by) )\bmarch(es|ed|ing)?\b/i, { do: 'march', feel: 'stern', go: true }],
  [/\b(tiptoe\w*|sneak\w*|snuck|crept|creep\w*)\b/i, { do: 'creep', feel: 'scared', go: true }],
  [/\b(ran|run|runs|running|rush\w*|sprint\w*)\b/i, { do: 'run', feel: 'panic', go: true }],
  [/\b(turned into|became|transform\w*|changed into)\b/i, { do: 'transform', feel: 'shocked', sound: ['ding', -10] }],
  [/\b(out of breath|breath\w*|huss)\b/i, { do: 'pant', feel: 'huss' }],
  [/\b(push(ed|es)?|press(ed|es)?)\b/i, { do: 'press', feel: 'hopeful', sound: ['switch', -4] }],
  [/\b(sat|sits?|sitting)\b/i, { do: 'sit', feel: 'calm', seat: true }],
  [/\b(looked up|look up|the sky|the moon)\b/i, { do: 'look-up', feel: 'shocked' }],
  [/\b(looked (under|for|everywhere)|search\w*|find|found)\b/i, { do: 'think', feel: 'worried' }],
  [
    /\b(walk\w*|went (?!(?:very |so |completely )?(?:quiet|silent|dark))|goes|left the|came home|home)\b/i,
    { do: 'walk', feel: 'calm', go: true },
  ],
  [
    /\b(he|she|they|it|I|we|every(body|one)|mom|dad|mayor|stairs|toilet) (just |all |then )?left\b(?! (hand|foot|side|shoe|sock|leg|arm)\b)/i,
    { do: 'walk', feel: 'sad', go: true },
  ],
  // Nothing happens, but it says how somebody feels.
  [/\bnobody had ever\b|\bfor the first time\b/i, { feel: 'sweet' }],
  [/\b(sad|unhappy|lonely|heartbroken|disappointed|jealous)\b/i, { feel: 'sad' }],
  [/\brude\b/i, { do: 'argue', feel: 'angry' }],
  [/\bpolite\b/i, { do: 'wave', feel: 'happy' }],
  [/\b(angry|furious|mad|annoyed)\b/i, { feel: 'angry' }],
  [/\b(happy|glad|excited|delighted)\b/i, { feel: 'happy' }],
  [/\b(smil(ed|es|ing)|grin(ned|s|ning))\b/i, { feel: 'smug' }],
  [/\b(scared|afraid|terrified|nervous|worried)\b/i, { feel: 'scared' }],
  [/\bheard (about|of|that|it)\b/i, { feel: 'shocked' }],
  [/\b(bored|boring)\b/i, { feel: 'bored' }],
  [/\b(confused|puzzled)\b/i, { feel: 'confused' }],
];
// The words the story writer uses for what people do, in the words of the new moves.
const DID = {
  walk: { do: 'walk', go: true },
  tiptoe: { do: 'creep', go: true },
  run: { do: 'run', go: true },
  jump: { do: 'jump' },
  dance: { do: 'dance' },
  wave: { do: 'wave' },
  point: { do: 'point' },
  panic: { do: 'hands-on-head' },
  cry: { do: 'wail' },
  shout: { do: 'argue' },
  whisper: { do: 'whisper' },
  cheer: { do: 'cheer' },
  salute: { do: 'salute' },
  throw: { do: 'toss-money' },
  pop: { do: 'jump' },
  fall: { do: 'trip' },
  sit: { do: 'sit', seat: true },
  sleep: { do: 'slump' },
  shrug: { do: 'shrug' },
  look: { do: 'stand' },
  'breathe-in': { do: 'hold-breath' },
  'breathe-out': { do: 'pant' },
  'hold-breath': { do: 'hold-breath' },
  offer: { do: 'offer' },
  pant: { do: 'pant' },
  'six-seven': { do: 'six-seven' },
};
const FELT = {
  happy: 'happy',
  calm: 'calm',
  shocked: 'shocked',
  scared: 'scared',
  sad: 'sad',
  angry: 'angry',
  smug: 'smug',
  puffed: 'puffed',
  sleepy: 'sleepy',
};

// Whoever you can run into.
const BODY = `(each other|one another|every(?:body|one)|some(?:body|one)|(?:(?:the|a|an|my|our|his|her|another) )?(?:mayor|mom|mother|dad|father|grandma|police(?:man)?|officer(?: greg)?|teacher|doctor|king|queen|judge|uncle|aunt|neighbou?r|kid|boy|girl|man|woman|guy|stranger|friend|mike|chad|dave|goose|cow|dog|cat|rabbit|pigeon|snail|stairs|toilet))`;

// The big moments, in the order in which they win.
const MOMENTS = [
  [
    'bump',
    new RegExp(`\\b(?:ran|runs?|walk(?:ed|s)?|bump(?:ed|s)?|crash(?:ed|es)?|smash(?:ed|es)?) (?:right |straight )?into ${BODY}\\b`, 'i'),
  ],
  ['ram', /\b(drove|drives?|driving|crashed|rode) (right |straight )?(into|through)\b/i],
  [
    'moon',
    /\bthe moon (came|comes|went|goes|said|says|asked|asks|told|yelled|whispered|laughed|laughs|smiled|smiles|looked|looks|checked|checks|waved|waves|watched|watches|turned|fell asleep)\b/i,
  ],
  ['lights', /\b(turn(ed|s)|switch(ed|es)|put) on (a|the|every|all|his|her|my|their)\b|\blights? (came|went|comes|goes) on\b/i],
  ['climb', /\bclimb(ed|s|ing)?\b/i],
  ['stuck', /\b(liv(e|es|ed|ing)|sle(ep|eps|pt|eping)|stuck|wait(s|ed|ing)?|s[ai]ts?|sitting) in (the|a|our|his|her|my|their|this) (\w+ )?(car|traffic)\b|\bthe next car\b|\btraffic jam\b/i],
  ['drive', /(?<!\b(?:cars?|traffic|they) )\b(drove|drives?|driving)\b/i],
  ['door', /\b(open\w*|clos\w+|slam\w*|shut)\s+(the|her|his|my|their)\s+(front\s+)?door\b/i],
  ['wall', /\bthrough\s+(a|the|two|three|every|another|his|her)\s+(\w+\s+)?(wall|fence|window)s?\b/i],
  ['wedding', /\bthrough\s+(a|the|another|my|his|her|somebody's|someone's)\s+(\w+\s+)?wedding\b/i],
  ['rain', /\brain(ed|ing|s)\s+(?!all|every|again|on\b|for\b|until\b)/i],
  ['launch', /\b(explod\w*|blew up|blows up|into the (sky|air|clouds)|to the moon|flew (away|off)|threw (me|him|her|them))\b/i],
  [
    'chase',
    /\b(chas\w+|ran after|runs? after|ran away|runs? away|got away)\b|^(then |so |and )?(through|down|past|across|over|around)\s+(a|an|the|my)\b/i,
  ],
  ['grab', /\b(stole|steals?|snatch\w*|grabbed|took)\s+(my|the|his|her|a|our)\b/i],
  ['dive', /\b(dived?|dove|tackl\w+|jumped on|caught)\b/i],
  [
    'crash',
    /\b(crash\w*|(?:fell|falls|falling)(?! (?:asleep|in love|silent|quiet|for|behind|sick|apart)\b)|lands|landed|drops? (out|from|on|in)|dropped (out|from|on|in))\b/i,
  ],
  ['appear', /\bappear(s|ed)?\b|\bpop(s|ped) (up|out)\b/i],
  ['stare', /\b(did not care|didn't care|said nothing|did(n't| not) blink|stared|stares)\b/i],
  ['bus', /\b(for|the|a|my|last) (school )?bus\b(?! stop)/i],
  [
    'slow',
    /\b(nobody|no one) (ever |here |dares? to |may |can |is allowed to )*runs?\b|\b(running|speeding|speed limit)\b.*\b(illegal|forbidden|against the law|banned|not allowed)\b|\b(illegal|forbidden|against the law|not allowed) to run\b/i,
  ],
];
const NEEDS_BEAST = ['grab', 'dive'];
// What somebody does while they show us something. Everything else is worth a picture of its own.
const AWAY = /\b(go|goes|went|walk\w*|ran|runs?|running|rush\w*) (?:right |straight |all |back )*(in|inside|into|away)\b/i;
const WEAK = new Set([
  undefined,
  null,
  'rain-money',
  'think',
  'walk',
  'point',
  'press',
  'hold-up',
  'carry',
  'transform',
  'shrug',
  'offer',
  'sit',
  'wave',
]);
const OWNS = /\b(owns?|has|have|had|bought|buys|got|gets|built|builds|brought|won|stole|made)\b(\W+[\w']+){0,3}\W*$/i;
// Things that somebody holds without the storeroom. They are only half as good.
const PLAIN = new Set([null, 'cash', 'moneybag', 'newspaper', 'sandwich', 'briefcase', 'bag', 'balloon', 'cup']);

// Shops, secrets and pointing fingers. These win from the list above, and they know more than a word: who it is about, or what
// changes hands. m: the match, x: what is known about the line. Nothing comes back when the words mean something else.
const PLOT = '(bank|school|hospital|moon|town|shop|store|police station|mansion|park)';
const DEALS = [
  ['pay', /\bpa(?:y|ys|id)\b.*\bwith\b/i, (m, x) => x.coin && x.i < 2 && {}],
  ['announce', /\b(?:grabbed|took|picked up|got) (?:a|the|his|her) (?:microphone|mic|megaphone|loudspeaker)\b/i, (m, x) => x.person && {}],
  ['stop-for', /\bstopped (?:the|his|her|a|their) (bus|car|taxi|truck|tractor)\b/i, (m, x) => ({ of: x.victim })],
  [
    'swerve',
    /\b(?:cars?|taxis?|trucks?|bus(?:es)?|traffic|everybody) (?:just |all |ha[ds] to |have to )*(?:drives?|drove|goes|go|went|swerves?|swerved|steers?|steered) (?:right )?around (\w+)\b/i,
    (m, x) => x.whom(m[1]) && { of: x.whom(m[1]), asleep: x.asleep },
  ],
  [
    'pull-up',
    /\bpulled up\b/i,
    (m, x) => {
      const what = new RegExp(`\\b${PLOT}\\b`, 'i').exec(x.told)?.[1].toLowerCase();
      return x.person && { what, of: what && x.star !== 'mayor' ? 'mayor' : undefined }; // everything that is for sale is his
    },
  ],
  ['self-drive', /\bdr(?:ove|ives|iving) (?:itself|away by itself|away alone)\b/i, (m, x) => ({ of: x.victim })],
  [
    'trade',
    /\b(?:sold|traded|swapped)\b.+?\bfor (?:a|an|one|two|his|her|the|some)\b(.*)$/i,
    (m, x) => x.person && first(ITEMS, m[1]) && { what: first(ITEMS, m[1]).name, state: OLD.exec(m[1])?.[0].toUpperCase() },
  ],
  [
    'dry',
    /\b(?:is(?:n't| not| no)|was(?:n't| not| no)|has no|have no)\b (?:even )?(?:a |any |one )?(?:lake|sea|river|ocean|pool|beach|water)\b/i,
    (m, x) => x.boat && { of: x.boat },
  ],
  ['shriek', /\bscream(?:ed|s)? so (?:loud|hard|much)\w*/i, (m, x) => x.person && {}],
  ['jail', /\barrest(?:ed|s)\b (.+)$/i, (m, x) => !x.whom(m[1]) && first(ITEMS, m[1]) && { what: first(ITEMS, m[1]).name }],
  [
    'gets',
    new RegExp(`\\b(?:gave|handed) (\\w+) (?:the|a|his|her|their) (?:whole |entire )?${PLOT}\\b`, 'i'),
    (m, x) => x.whom(m[1]) && { of: x.whom(m[1]), what: m[2].toLowerCase() },
  ],
  [
    'owns',
    new RegExp(`(?:\\bowns? (?:the|a|this)|^(?:and )?(?:the|a)) (?:whole |entire )?${PLOT}\\b`, 'i'),
    (m, x) =>
      (/\bowns?\b/i.test(m[0]) ? x.person : x.owner) && { of: /\bowns?\b/i.test(m[0]) ? x.star : x.owner, what: m[1].toLowerCase() },
  ],
  ['knows', /\bknows? everything\b/i, (m, x) => x.person && {}],
  [
    'point-at',
    /\bpoint(?:ed|s|ing)? (?:right |straight )?at (.+)$/i,
    (m, x) => x.whom(m[1]) && { of: x.whom(m[1]), by: x.crowd ? 'crowd' : x.star !== x.whom(m[1]) ? x.star : 'kevin' },
  ],
  [
    'point-at',
    /\b(?:used|spent|sold) (\w+)'s(?: secrets?)?(?=[.,!?]|$)/i,
    (m, x) => x.coin && x.whom(m[1]) && { of: x.whom(m[1]), by: x.star, spends: true },
  ],
  [
    'laugh-at',
    /\b(?:the (?:whole|entire) \w+|every(?:body|one)|they all) (?:was|were) (?:already )?laughing\b/i,
    (m, x) => ({ of: x.victim }),
  ],
  [
    'enter',
    /\b(?:walked|came|ran|marched|strolled|burst|stormed) in\b(?! (?:the|a|an|my|his|her|our|their|front|circles|line|love|on|to|with)\b)/i,
    (m, x) => x.person && {},
  ],
  [
    'enter',
    /\b(?:kick(?:ed|s)|br(?:oke|eaks)|smash(?:ed|es)) (?:down |in |open )?(?:the|his|her|my|their) (?:front )?door\b/i,
    (m, x) => x.person && { kick: true },
  ],
  [
    'jail',
    /\b(?:got|gets|sentenced to|for) (\w+(?: hundred| thousand)?) years?\b(?! (?:old|ago|later))|\b(?:went|goes|sent|sentenced|dragged|thrown) (?:\w+ )?(?:to|in|into) (?:jail|prison)\b/i,
    (m, x) =>
      (!m[1] || /^(got|gets|sent)/i.test(m[0])) && (x.person || x.stock) && { who: x.stock || x.star, term: m[1] && `${m[1]} years` },
  ],
  [
    'broke',
    /\b(?:(?:did|does)(?:n't| not) have|had no|has no|ran out of) (?:any |a |enough |more )?([a-z]+)\b/i,
    (m, x) => x.coin && x.person && m[1].toLowerCase().replace(/s$/, '') === x.coin.replace(/s$/, '') && {},
  ],
  ['out', /\b(?:ran|rushed|stormed|walked) (?:right |straight )?out(?:side)?\b(?! of)/i, (m, x) => x.person && {}],
  ['want', /\b(?:want|need)(?:ed|s)? (?:a|an|some|one)\b/i, (m, x) => x.coin && x.person && x.item && {}],
  [
    'buy',
    /^(?:and |then |but )*for (?:a|an|some|one|two|three|the|another)\b/i,
    (m, x) => x.coin && x.person && x.item && { what: x.item },
  ],
  ['whisper', /\bwhisper(?:ed|s)\b/i, (m, x) => x.coin && x.person && {}],
  [
    'sleep',
    /\b(?:sleeps?|slept|sleeping)\b.* with (?:a|an|the|his|her|my)\b/i,
    (m, x) =>
      x.person &&
      (x.item || x.toy) && { what: x.item || x.toy.what, size: x.toy?.size, now: /\b(?:is|was) (?:still )?sleeping\b/i.test(x.told) },
  ],
  ['sleep', /\b(?:sleeps?|slept|sleeping|asleep)\b.* in (?:my|his|her|a|the) (?:own |new )?bed\b/i, (m, x) => x.person && { now: true }],
  ['hug', /\bhug(?:s|ged|ging)?\b/i, (m, x) => x.person && (x.item || x.others[0]) && { what: x.item, of: x.others[0] }],
  ['wash', /\bcar ?wash\b/i, (m, x) => x.person && {}],
  ['swoon', /\bfaint(?:ed|s)\b/i, (m, x) => Object.values(POSTS).includes(x.star) && {}],
];
// The same for what somebody says out loud.
const SAYINGS = [
  ['beg', /\bbeg(?:s|ged)\b/i, (x) => x.told],
  ['reveal', /\bI(?:'m| am) the (?:one|guy|man|person) (?:who|that)\b|\bit was me\b/i, (x) => x.spoken],
  [
    'price',
    /\S/,
    (x) => (x.coin && Object.values(POSTS).includes(x.star) && x.spoken.toLowerCase().includes(x.coin.replace(/s$/, '')) ? x.spoken : ''),
  ],
  ['confess', /^["']?(?:I|I'm|I've|my|we|our)\b/i, (x) => (x.coin ? x.spoken : '')],
];
const OLD = /\b(used|stolen|rented|broken|fake|cursed|haunted|free|tiny|giant|wet)\b/i;
export const AT_THE_COUNTER = new Set(['pay', 'announce', 'want', 'price', 'buy', 'whisper', 'broke']);
// "You pay for everything with secrets": from now on that is what everything costs.
const COIN = /\bpa(?:y|ys|id)\b[^.]*?\bwith (?:your |their |a |an |the )?(?!money|cash|cards?|coins?)([a-z]+)\b/i;
// What a building that belongs to somebody looks like.
const OWNED = {
  bank: ['bank', true],
  school: ['school', false],
  hospital: ['hospital', false],
  town: ['square', false],
  shop: ['shops', false],
  store: ['shops', false],
  'police station': ['police', false],
  mansion: ['mansion', false],
  park: ['park', false],
  moon: ['square', false],
};
const SHE = new Set(['mom', 'grandma', 'aunt', 'girl', 'woman', 'cashier']);
const HE = new Set(['mike', 'dad', 'mayor', 'greg', 'chad', 'dave', 'uncle', 'king']);
// Who works where. They stand behind the counter, and everybody else in front of it.
export const POSTS = { shop: 'cashier', bank: 'banker' };

// Inside or outside, and where. The first that fits counts.
const PLACES = [
  ['street', false, /\b(on|onto|in|into) (the middle of )?the (street|road)\b/i],
  ['car wash', true, /\bcar ?wash\b/i],
  ['bank', true, /\b(in|into|to|at|inside|from) (the|a|my|our|his|her) bank\b|\bbankers?\b/i],
  ['mansion', false, /\b(mansion|villa|castle|palace)\b/i],
  ['water tower', false, /\b(water tower|the tower)\b/i],
  [
    'home',
    false,
    /\b(be|go|goes|went|came|comes|walk(ed)?|ran|get|got|drove|(took|brought|led|carried|walked|drove|followed) (me|him|her|it|us|them|everybody|everyone)( all)?) (straight |back )?home\b/i,
  ],
  ['police', true, /\b(police station|jail|prison|cell|arrested|locked (me|him|her|them|us) up)\b/i],
  ['hospital', true, /\b(hospital|doctors?|nurse|surgery)\b/i],
  ['hallway', true, /\b(hallway|corridor|(is|was|go|going|went|ran|run|get|got) upstairs|to (the|a|my) (toilet|bathroom))\b/i],
  ['office', true, /\b(mayor'?s office|town hall|city hall|court|judge|election|meeting|the king)\b/i],
  ['club', true, /\b(night ?club|disco|dance floor|birthday party)\b/i],
  ['kitchen', true, /\b(kitchen|fridge|breakfast|oven|dishes|laundry|washing machine)\b/i],
  ['bedroom', true, /\b((my|his|her|their) (own )?bed|(to|in|into|under) (the )?bed|bedroom|pillow|woke up)\b/i],
  ['diner', true, /\b(diner|restaurant|caf[eé]|waiter)\b/i],
  ['classroom', true, /\b(teacher|classroom|homework|headmaster|exam)\b/i],
  ['gym', true, /\bgym\b/i],
  ['canteen', true, /\bcanteen\b/i],
  ['shop', true, /\b(shop|store|supermarket|bakery)\b/i],
  ['home', true, /\b(sofa|living room|my uncle|my grandma|feed my|knock\w* on (the|my|our) door)\b/i],
  ['bus stop', false, /\b(bus|bus stop)\b/i],
  ['park', false, /\b(park|lawn|pond|bench|field|tree)\b/i],
  ['square', false, /\b(square|wedding|speech|statue|fountain|on (the|his|her|a|our) roof)\b/i],
  ['school', false, /\bschool\b/i],
  ['forty-one house', false, /\bsons\b/i],
  ['street', false, /\b(street|road|sidewalk|crosswalk|neighbou?rs?|sky)\b/i],
];
// The places of the story writer, in the places of the town. "*" is any street that was not used yet.
const SETS = {
  street: ['*', false],
  square: ['square', false],
  gym: ['gym', true],
  field: ['park', false],
  hallway: ['hallway', true],
  classroom: ['classroom', true],
  canteen: ['canteen', true],
  shop: ['shop', true],
  home: ['home', true],
  town: ['*', false],
};
const LIGHTS = [
  ['night', /\b(night|midnight|dark|moon|asleep|stars)\b/i],
  ['snow', /\b(snow(s|ed|ing|y|man|men|balls?|flakes?|storm)?|blizzard|winter|christmas|santa)\b/i],
  ['rain', /\b(storm|thunder|umbrella|rainy|raining|rain(s|ed)?(?=[.,!?]|$| (all|every|again|on|for|until)\b))\b/i],
  ['dusk', /\b(evening|sunset|after dinner)\b/i],
  ['morning', /\b(morning|breakfast|woke up|sunrise)\b/i],
  ['day', /\b(lunch|noon|afternoon|sunny|sun (came|comes) out|melt(s|ed))\b/i],
];
// What people drive. Everything else is a car without a roof, so the driver can be seen.
const WHEELS = [
  ['tractor', /\btractors?\b/i],
  ['bus', /\bbus(es)?\b/i],
  ['police', /\bpolice cars?\b/i],
  ['open', /\b(cars?|taxis?|trucks?|vans?|limo(usine)?|convertible)\b/i],
];
const ASLEEP =
  /\b(?:the (?:whole|entire) (?:town|school|class|street|city)|every(?:body|one)|all of them|they all)\b.*\b(?:asleep|slept|sleeps?|sleeping|snor\w+)\b/i;
const WHOLE_TOWN = /^\W*(?:(?:and|but|so|then|suddenly|soon),? )?the (?:whole|entire) (?:town|city|street)\b/i; // they don't fit in a room
const FOR_ALL = /\bfor (everybody|everyone|all of us|the (whole|entire) (town|school|class|street))\b/i;
const CROWDS =
  /\b(everybody|everyone|the whole (town|school|class|street|restaurant|diner|bank|bus|store|shop|room)|people|guests|guards|kids|children|students|teachers|sons|men|women|neighbou?rs|they all|all of them|nobody|crowd|class)\b/i;
const YOUNG = /\b(kids|children|students|sons|class|brothers|sisters|boys|girls)\b/i;
const IS_NOW =
  /\b(?:the|my|our|his|her|their|officer|[a-z]+'s) (?:new |old |bus |school )*(mayor|doctor|king|teacher|judge|lawyer|driver|police|greg) (?:is|are|was|were|became|turned into) (?:now |also )?(?:an? |all )?(goose|geese|pigeons?|rabbits?|dogs?|cats?)\b/i;
const QUIET = /\b(quiet|silent|silence|froze|stopped|nobody (moved|said|breathed|talked)|the end)\b/i;

const first = (list, text) => {
  let best = null;
  for (const [name, words, more] of list) {
    const m = words.exec(text);
    if (m && (!best || m.index < best.index)) best = { name, index: m.index, length: m[0].length, more };
  }
  return best;
};
const every = (list, text) =>
  list
    .map(([name, words]) => ({ name, m: words.exec(text) }))
    .filter((x) => x.m)
    .sort((a, b) => a.m.index - b.m.index)
    .map((x) => x.name);

// ---------- Somebody is the moon ----------
// "If you forget, you become the moon. That's my dad. He forgot." And at the end: "I was one second late. It's very quiet up here."
// up: who hangs over the town in every line. lit: whether they are switched on. turns: the lines in which somebody goes up, and who
// comes down for it. Nothing comes back for a story without such a rule.
const IS_THE_MOON = /\b(?:be|becomes?|became|turn(?:s|ed)? into|is|are|am|was|[a-z]+'(?:re|m|s)) (?:now )?the moon\b/i;
const IF = /\b(if|when|unless|whoever|every time)\b/i;
const LATE = /\b(late|forgot|forget|missed|too slow)\b/i;
const MOON_ON = /\b(?:switch|turn|put)(?:ed|es|s)? (?:on the moon|the moon on)\b/i;
const LEFT = ['9:00', '8:12', '7:05', '6:20', '5:14', '4:31', '3:02', '2:16', '1:20', '0:41', '0:09', '0:01'];
const unquoted = (text) => text.replace(/[“”]/g, '"').replace(/"[^"]*"?/g, ' ');
const personIn = (text) =>
  first(
    [...REGULARS, ...OTHERS],
    text.replace(/\b(somebody|someone|anybody|whoever|(every time|when|if) you|you)\b/gi, ' '),
  )?.name;
function moonFolk(scenes) {
  const lines = scenes.map((scene) => String(scene.narration || ''));
  const claims = lines.map((line, i) => {
    // "Because if I'm late, I'm the moon." can be two pictures, and it is still only what would happen.
    const text = i && /,$/.test(lines[i - 1].trim()) ? `${lines[i - 1]} ${line}` : line;
    const m = IS_THE_MOON.exec(unquoted(text));
    if (!m) return null;
    const said = `${unquoted(text).slice(0, m.index).split(/[.!?]/).at(-1)}${m[0]}`;
    const who = personIn(said);
    if (!who && !/\b(you|he|she|they|somebody|someone|whoever)\b/i.test(said)) return null; // "Where is the moon?"
    return { who: IF.test(said) || !who ? null : who, dreamt: who, rule: IF.test(said) || /\byou\b/i.test(said) };
  });
  const start = claims.findIndex(Boolean);
  if (start < 0) return null;
  // Whoever the story names right after the rule is the one it happened to.
  const named = claims[start].who || lines.slice(start + 1, start + 5).map((text) => personIn(unquoted(text))).find((id) => id && id !== 'kevin');
  if (!named) return null;
  const up = lines.map((_, i) => (start < 5 || i >= start ? named : null));
  const turns = new Map([[start, { who: named }]]);
  const dreams = new Map(); // what would happen: nobody goes up in this line, we only see it
  lines.forEach((text, i) => {
    if (i <= start) return;
    if (claims[i]?.rule && claims[i].dreamt && claims[i].dreamt !== up[i]) dreams.set(i, { who: claims[i].dreamt });
    const told = unquoted(text);
    const claimed = claims[i]?.who;
    const next = /\bup here\b/i.test(told) ? 'kevin' : claimed;
    if (!next || next === up[i]) return;
    // "I was one second late." is where it happens, even when we only hear about it a line later.
    const from = [i, i - 1, i - 2, i - 3].find((n) => n > start && LATE.test(unquoted(lines[n])) && !IF.test(lines[n])) ?? i;
    turns.set(from, { who: next, falls: up[from] });
    up.fill(next, from);
  });
  // Until somebody has pressed the switch tonight, the moon is dark.
  let on = true;
  const lit = lines.map((text, i) => {
    const told = unquoted(text);
    if (turns.get(i)?.falls || /\b(push|press|flip|hit)\w* (it|the (switch|button|lever))\b/i.test(told)) on = true;
    else if (/\bturn\b(?! (on|off|the))/i.test(told) && i > start) on = false;
    return on;
  });
  // Who took the switch, on whose head it sits, and how much time is left. This only shows in scenes that were made for their line.
  const shows = scenes.map((scene) => scene.shows);
  const clock = shows.indexOf('clock');
  const end = shows.indexOf('push');
  const state = { bare: false, rides: false, packed: false };
  const trail = shows.map((show, i) => {
    if (show === 'push') state.bare = false;
    if (show === 'lost') state.rides = true;
    if (show === 'got-it') state.rides = false;
    if (/\b(suitcase|briefcase)\b/i.test(unquoted(lines[i]))) state.packed = true;
    if (turns.get(i)?.falls) state.packed = false;
    const part = clock >= 0 && end > clock && i < end ? (i - clock) / (end - clock) : 0;
    const now = { ...state, left: state.bare || show === 'theft' ? LEFT[Math.max(0, Math.min(LEFT.length - 1, Math.floor(part * LEFT.length)))] : undefined };
    if (show === 'theft') Object.assign(state, { bare: true, rides: i > end && end >= 0 }); // the second time we know where to look
    return now;
  });
  return { up, lit, turns, dreams, start, trail };
}

// A moment in a plan, by the number of the word in the line: "sky#1", "sky#1.end".
export function wordTime(words, i, end = false) {
  const n = Math.min(words.length - 1, Math.max(0, i));
  const name = plain(words[n]);
  if (name === 'end' || name === 'start') return n ? wordTime(words, n - 1, true) : 0; // these two mean something else in a plan
  return `${name}#${words.slice(0, n + 1).filter((w) => plain(w) === name).length}${end ? '.end' : ''}`;
}

// The word that gets the colour. A small word is never the important one.
const keyOf = (words, n, strong) =>
  /^(the|a|an|my|his|her|our|it|and|then|so|to|on|in|of|is|was)$/.test(plain(words[n] || ''))
    ? (strong.find((k) => k >= n) ?? strong.at(-1) ?? n)
    : n;
const regular = (id) =>
  ({
    narrator: 'kevin',
    kevin: 'kevin',
    mayor: 'mayor',
    mom: 'mom',
    mother: 'mom',
    mum: 'mom',
    dad: 'dad',
    father: 'dad',
    grandma: 'grandma',
    granny: 'grandma',
    police: 'greg',
    officer: 'greg',
    policeman: 'greg',
    cop: 'greg',
    guard: 'greg',
    friend: 'mike',
    'best-friend': 'mike',
    mike: 'mike',
    chad: 'chad',
    dave: 'dave',
    greg: 'greg',
  })[id] || id;

export function readStory({ scenes = [], cast = {} }) {
  const memory = { other: null, beast: null, talked: null, goose: null, they: null, spot: null, shown: new Set(), at: {} }; // at: the line in which somebody was last talked about
  const known = new Set(Object.keys(cast || {}).map(regular));
  const whole = scenes.map((scene) => scene.narration || '').join(' ');
  // "The school bell is a man called Gary." "I have a goose named Peter." From then on, Gary is the man and Peter is the goose.
  const called = [...whole.matchAll(/\b(\p{Ll}+),? (?:(?:who )?(?:is|was) )?(?:called|named) (\p{Lu}\p{Ll}+)\b/gu)]
    .map(([, kind, name]) => ({ kind: `the ${kind}`, name }))
    .filter(({ kind, name }) => every([...OTHERS, ...BEASTS], kind).length && !every([...REGULARS, ...OTHERS, ...BEASTS], name).length);
  const byKind = (text) => called.reduce((t, { kind, name }) => t.replace(new RegExp(`\\b${name}\\b`, 'g'), kind), text);
  const byName = /\bkevin\b/i.test(whole); // Kevin is "Kevin" in this story, and not "I"
  const beings = [...BEASTS, ...ALIVE.filter(([, any]) => new RegExp(`${any.source} ${DEEDS}\\b`, 'i').test(whole))];
  const sky = moonFolk(scenes);
  const opening = scenes.slice(0, 4).map((s) => s.narration || '').join(' '); // the rule can be in several parts
  const skyTown = /\b(?:falls?|drops?|comes?|jumps?|rains?)\b[^.!?]*\b(?:sky|clouds?)\b/i.test(opening);
  const facts = scenes.map((scene, i) => {
    const kept = scene.aside ? structuredClone(memory) : null; // a secret that somebody tells is a story of its own
    const text = String(scene.narration || '')
      .replace(/[“”]/g, '"')
      .replace(/\s+/g, ' ')
      .trim();
    const words = wordsOf(text);
    const stage = scene.stage || {};
    // What is said between quotes, by the numbers of its words.
    const quotes = [];
    let open = null;
    words.forEach((w, n) => {
      if (scene.aside) return;
      if (open === null && /^["]/.test(w)) open = n;
      if (open !== null && /["][.,!?]*$/.test(w) && !(open === n && w.length < 2)) {
        quotes.push({ from: open, to: n, text: words.slice(open, n + 1).join(' ') });
        open = null;
      }
    });
    const inside = (n) => quotes.some((q) => n >= q.from && n <= q.to);
    const told = words
      .map((w, n) => (inside(n) ? '' : scene.aside ? w.replace(/"/g, '') : w))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    const where = (match) => {
      if (!match) return null;
      const before = told.slice(0, match.index).split(' ').filter(Boolean).length;
      let seen = -1;
      for (let n = 0; n < words.length; n += 1)
        if (!inside(n)) {
          seen += 1;
          if (seen === before) return n;
        }
      return null;
    };
    const actors = (stage.actors || []).map((a) => ({
      who: regular(a.who),
      ...DID[a.do],
      was: a.do,
      feel: FELT[a.face],
      hold: a.hold === 'book' ? 'newspaper' : a.hold === 'cake' ? 'sandwich' : a.hold,
      high: a.spot === 'balcony',
    }));

    // Who. "He" and "she" are whoever was talked about last.
    const teller = scene.aside ? memory.subject : 'kevin';
    const named = byKind(told)
      .replace(
        /\b(my|our)\b(?= (mom|mother|mum|dad|father|grandma|granny|best friend|uncle|aunt|teacher|neighbou?r|sister|brother))/gi,
        'the',
      )
      .replace(/\b(?:the |my |our )?\w+'s (?=(?:new |old )?lawyers?\b)/gi, 'the ') // his lawyer, and not himself
      .replace(LURKS, (it) => it.replace(/^\w+/, 'it'))
      .replace(/\b(I|me)\b/g, (word) => (teller === 'kevin' ? word : { greg: 'the officer' }[teller] || `the ${teller}`));
    const loose = new Set(['kid', 'man', 'woman', 'girl']);
    const mentions = [...every(REGULARS, named), ...every(OTHERS, named).filter((id) => !(actors.length && loose.has(id)))];
    const subject = first([...REGULARS, ...OTHERS], named);
    const pronoun = /\b(he|she|him|her)\b/i.exec(named);
    const here = mentions.find((id) => id !== 'kevin');
    // "Mom put a bucket on Kevin's head. He bought a burger." That is not Mom.
    const him = pronoun && /^h(e|im)$/i.test(pronoun[1]);
    const mixedUp = pronoun && !here && (him ? SHE : HE).has(memory.other);
    const rather = mixedUp && memory[him ? 'he' : 'she'];
    const lately = rather && (rather !== 'kevin' || byName) ? rather : memory.other;
    if (pronoun && !here && lately) mentions.push(lately);
    const other = here || lately;
    const knocks = /\bknock\w*\b/i.test(told);
    let star = knocks
      ? 'kevin'
      : actors[0]?.who ||
        (pronoun && other && (!subject || pronoun.index < subject.index)
          ? /^h?e$|^she$/i.test(pronoun[1]) && lately && lately !== here && here ? lately : other // "He bit the judge." The judge didn't.
          : subject && !(actors.length && loose.has(subject.name))
            ? subject.name
            : null) ||
        null;
    const beasts = beings
      .filter(([, any]) => any.test(byKind(told)))
      .map(([kind, any, many]) => ({
        kind,
        many:
          many.test(told) ||
          /\b(hundred|thousand|dozens|all the)\b/i.test(told) ||
          new RegExp(`\\bevery ${any.source}|${any.source} problem\\b`, 'i').test(told), // "Now we have a rabbit problem."
      }));
    for (const p of stage.props || [])
      if (beings.some(([k]) => k === p) && !beasts.some((b) => b.kind === p)) beasts.push({ kind: p, many: false });
    // "The mayor is a goose." "The police are dogs." "My new teacher is a cat." From now on they are.
    const goose = IS_NOW.exec(text);
    if (goose) {
      const [one, kind] = [goose[1].toLowerCase(), goose[2].toLowerCase().replace(/^geese$/, 'goose').replace(/s$/, '')];
      memory.goose = { ...memory.goose, [/^(police|greg)$/.test(one) ? 'greg' : one]: kind };
      for (let n = beasts.length - 1; n >= 0; n -= 1) if (beasts[n].kind === kind && !beasts[n].many) beasts.splice(n, 1);
    }
    // "They" are the stairs or the pigeons of a moment ago, as long as no other people have come along.
    if (/\b(they|them)\b/i.test(told) && !beasts.length && !here && memory.they && i - memory.they.i < 4)
      beasts.push({ kind: memory.they.kind, many: memory.they.many, it: true });
    if (
      /\bit\b(?! (rain|was|is|went|took|got|has))/i.test(told) &&
      !/\b(did|like|knew|heard) it\b/i.test(told) &&
      !beasts.length &&
      memory.beast
    )
      beasts.push({ kind: memory.beast, many: false, it: true });

    // A sentence that begins with the stairs is about the stairs, unless somebody flies out of the window.
    const alive = first(
      beings.filter(([kind]) => ALIVE.some(([k]) => k === kind)),
      named,
    );
    if (alive && !quotes.length && !actors.length && !(subject?.index < alive.index) && !/\bthrew\b/i.test(told)) star = alive.name;
    // "The pigeon looked at me." I only stand there. "That means stop." Whoever was on the picture means it.
    const looks = /^(?:(?:and|but|so|then) )?(?:the|a|one|this|that) (?:\w+ )?looked at (?:me|us)\b/i.test(told);
    const itself = looks && !quotes.length && !actors.length && beasts[0] && !beasts[0].it;
    if (itself && first(beings, named)?.index < subject?.index) star = beasts[0].kind;
    if (/^that means\b/i.test(told) && !beasts.length && memory.beast && memory.at[memory.beast] === i - 1) {
      beasts.push({ kind: memory.beast, many: !!memory.they?.many && memory.they.kind === memory.beast });
      star = memory.beast;
    }

    // "They carried me": the one who does it is the star, and somebody else sits on top.
    const lifted = /\b(carried|carries|gave|gives) (me|us|him|her)\b/i.exec(told);
    const ride = lifted && beasts[0] && /\b(they|it|the \w+)\b/i.test(told.slice(0, lifted.index)) ? { on: beasts[0].kind } : null;
    if (ride) {
      ride.who = /me|us/i.test(lifted[2]) ? 'kevin' : other || 'kevin';
      star = beasts[0].kind;
    }

    // Who talks to whom.
    let speaker = null;
    let thing = false; // a fridge that talks: nobody here moves their lips
    if (quotes.length) {
      // "He looked at me and said": whoever the sentence with "said" begins with. A quote on its own belongs to whoever the line before was about.
      const says = /\b(said|says|yelled|yells|asked|asks|whispered|shouted|screamed|told|replied|announced|counted|goes)\b/i.exec(named);
      const before = says ? named.slice(0, says.index).split(/[.!?]/).at(-1) : '';
      const by = first(
        [['he', /\b(he|she)\b/i], ['they', /\bthey\b/i], ['kevin', /\bI\b/], ['moon', /\bthe moon\b/i], ...REGULARS, ...OTHERS, ...beings],
        before,
      )?.name;
      speaker = by === 'he' ? other : by === 'they' ? beasts[0]?.kind : by;
      thing = !by && TALKING_THING.test(before);
      if (!speaker && !told && stage.actors && !actors.length && beasts.length) speaker = beasts[0].kind;
      if (!speaker && !thing) speaker = actors[0]?.who || (told ? star : memory.subject) || 'kevin';
    }
    const moonTalks = speaker === 'moon';
    if (moonTalks) {
      speaker = null;
      star = 'kevin';
    }
    if (speaker) star = speaker; // Whoever is called by name in the quote is the one it is said to. Panting is not said to anybody.
    const spoken = quotes.map((q) => q.text).join(' ');
    const called = speaker && (first([...beings, ...REGULARS.filter(([id]) => !['kevin', 'mike'].includes(id))], spoken)?.name || null);
    const sure = [called, ...mentions, ...actors.map((a) => a.who)].some((id) => id && id !== speaker && id !== 'man'); // the text says who
    const toMe = speaker !== 'kevin' && /\b(at|to|told|asked|tells|asks) me\b/i.test(told); // then a name in the quote is only a word
    const listener =
      !speaker || /\bhuss\b/i.test(spoken)
        ? null
        : [
            toMe && 'kevin',
            called,
            ...mentions,
            ...actors.map((a) => a.who),
            ...(speaker === 'kevin' &&
            memory.beast &&
            i - (memory.at[memory.beast] ?? -9) < 3 &&
            beings.some(([k]) => k === memory.subject || k === memory.facing)
              ? [memory.beast]
              : []),
            ...(i - (memory.at.talk ?? -9) < 3 ? [memory.talked, memory.other] : []),
            'kevin',
            'mike',
          ].find((id) => id && id !== speaker && id !== 'man') || null;

    const item =
      first(ITEMS, told)?.name ||
      (stage.props || []).find((p) => p === 'cabbage' || p === 'olive') ||
      actors.find((a) => a.hold)?.hold ||
      null;

    // What happens, and on which word.
    let moment = null;
    if (i < 3) memory.coin ??= COIN.exec(told)?.[1].toLowerCase();
    const isPerson = (id) => !!id && id !== 'moon' && !beings.some(([k]) => k === id);
    const whom = (part) => {
      const id = first(
        [['her', /\b(her|she)\b/i], ['him', /\b(him|he)\b/i], ['me', /\bme\b/i], ...REGULARS, ...OTHERS, ...beings],
        part,
      )?.name;
      return { her: memory.she || other, him: memory.he || other, me: 'kevin' }[id] || id || null;
    };
    const about = {
      i,
      told,
      spoken,
      star,
      person: isPerson(star),
      others: mentions.filter((id) => id !== star),
      crowd: CROWDS.test(told),
      item,
      coin: scene.aside ? null : memory.coin,
      whom,
      victim: [memory.subject, memory.he, memory.other, 'kevin'].find((id) => isPerson(id) && id !== star),
      owner: memory.owns && memory.owns.line === scene.line ? memory.owns.who : null,
      boat: memory.boat && i - memory.boat.i < 5 ? memory.boat.who : null,
      asleep: memory.did?.feel === 'asleep',
      toy: inStock(told),
      stock: /\bbab(y|ies)\b/i.test(told.split(' ').slice(0, 3).join(' ')) ? 'baby' : null, // the only thing in the storeroom that can go to jail
    };
    // Somebody hangs over the town: who it is, and what they and the ones below have to do with each other in this line.
    const up = sky?.up[i];
    if (up) {
      const at = (sign) => words.findIndex((w) => sign.test(plain(w)));
      const change = sky.turns.get(i);
      const on = MOON_ON.exec(told);
      const mine = /\b(my|his|her|[a-z]+'s) turn\b/i.exec(told);
      // Below them is whoever talks to them, or whoever the line names: "My dad had a suitcase" is only about him.
      const by =
        (quotes.length || !scene.shows
          ? [speaker, listener, star, ...mentions]
          : every([...REGULARS, ...OTHERS], told.replace(/\bmy\b/gi, ' '))
        ).find((id) => isPerson(id) && id !== up) || null;
      // Whoever has to press the switch tonight is also the one who runs after it.
      const theirs = mine && !/^my/i.test(mine[0]) ? personIn(mine[0].replace(/'s turn/i, '')) : null;
      if (memory.above !== up) Object.assign(memory, { above: up, runner: null });
      memory.runner = up !== 'kevin' ? 'kevin' : theirs || memory.runner || 'mike';
      const parcel = /\b(sends?|sent|throws?|threw|brings?|brought|hands?|handed)\b.*\bup\b/i.exec(told);
      const about = parcel || [speaker, listener, star, ...mentions].includes(up) || /\b(the moon|up here|looked up)\b/i.test(told);
      const dream = sky.dreams.get(i);
      const person = (id) => isPerson(id) && id !== memory.runner && id !== up;
      // These four are always read from the words, so that they fit the story when lines around them are changed.
      const read = ['become', 'moon-on', 'turn', 'aloft'].includes(scene.shows);
      if (scene.shows && !read)
        moment = {
          kind: scene.shows,
          of: up,
          who: mentions.find((id) => isPerson(id) && id !== 'kevin') || up,
          by: memory.runner,
          to: [speaker, ...mentions].find(person) || memory.asked || 'dave',
          at: 0,
        };
      if (scene.shows) memory.asked = [speaker, ...mentions].find(person) || memory.asked;
      // Nobody chases what sits on their own head.
      if (scene.shows && sky.trail[i].rides) {
        memory.chase = { by: memory.runner, of: null };
        for (let n = beasts.length - 1; n >= 0; n -= 1) if (beasts[n].kind === 'pigeon') beasts.splice(n, 1);
      }
      if (moment) {
        // everything it needs is there already
      } else if (dream) moment = { kind: 'become', of: dream.who, dream: true, at: Math.max(0, at(/^(is|am|\w+'(m|re|s))$/)), to: Math.max(0, at(/^moon$/)) };
      else if (change) moment = { kind: 'become', of: change.who, falls: change.falls, at: Math.max(0, at(change.falls ? LATE : /^(be\w*|turn\w*|is|are|was|\w+'(re|m|s))$/)), to: Math.max(0, at(/^moon$/)) };
      else if (on) moment = { kind: 'moon-on', of: up, by: personIn(told.slice(0, on.index)) || (up === 'grandma' ? 'mom' : 'grandma'), at: where(on) };
      else if (mine && i > sky.start) moment = { kind: 'turn', of: up, by: /^my/i.test(mine[0]) ? 'kevin' : personIn(mine[0].replace(/'s turn/i, '')) || by || 'kevin', at: where(mine) };
      else if (about || scene.shows === 'aloft')
        moment = {
          kind: 'aloft',
          of: up,
          by,
          at: parcel ? where(parcel) : Math.max(0, quotes[0]?.from ?? at(/^(up|moon)$/)),
          brings: parcel ? item || 'pizza' : undefined,
        };
      if (moment) {
        Object.assign(moment, sky.trail[i], { lit: sky.lit[i], made: !!scene.shows, rides: (sky.trail[i].rides && memory.runner) || null });
        star = moment.kind === 'aloft' ? speaker || (star === up || !by ? up : by) : moment.by || moment.of;
      }
    }
    for (const [kind, sign, fits] of moonTalks || moment ? [] : DEALS) {
      const m = !quotes.length && sign.exec(told);
      const more = m && fits(m, about);
      if (!more) continue;
      moment = { kind, at: where(m), to: where({ index: m.index + m[0].length - 1 }), ...more };
      if (['dry', 'gets', 'owns', 'swerve'].includes(kind) || more.by === 'crowd' || !star) star = more.of || star;
      break;
    }
    for (const [kind, sign, source] of quotes.length && speaker ? SAYINGS : []) {
      const m = !moment && sign.exec(source(about));
      if (m)
        moment = {
          kind,
          at: Math.max(
            0,
            words.findIndex((w) => plain(w) === plain(m[0].split(' ')[0])),
          ),
          of: listener,
        };
    }
    for (const [kind, sign] of moment ? [] : MOMENTS) {
      const m = sign.exec(told);
      if (m && !(NEEDS_BEAST.includes(kind) && !beasts.length && !memory.beast && !(kind === 'grab' && star && star !== 'kevin'))) {
        moment = { kind, at: where(m), to: where({ index: m.index + m[0].length - 1 }) };
        break;
      }
    }
    if (/\b(tower|ladder)\b/i.test(text)) memory.tower = i;
    if (moment?.kind === 'climb' && !(i - (memory.tower ?? -99) < 9)) moment = null; // without a tower there is nothing to climb
    const sixSeven = /\bsix[ ,.-]*seven\b|\b67\b/i.exec(text);
    if (sixSeven)
      moment = {
        kind: 'six-seven',
        at: Math.max(
          0,
          words.findIndex((w) => /six|67/i.test(w)),
        ),
      };
    if (!moment && stage.moment)
      moment = {
        kind: stage.moment,
        at: Math.floor(words.length / 2),
        what: stage.moment === 'rain' ? beasts[0]?.kind || 'kids' : undefined,
      };
    // Where kids fall out of the sky, a rabbit problem falls out of it too.
    const problem = !moment && skyTown && beasts.find(({ kind }) => new RegExp(`\\b${kind} problem\\b`, 'i').test(told));
    if (problem) moment = { kind: 'rain', at: Math.max(0, words.length - 1), what: problem.kind };
    if (moment?.kind === 'rain' && !moment.what) {
      const what = /\brain(?:ed|ing|s)\s+(.+?)(\s+(for|until|all|in|on|from)\b|[.,!?]|$)/i.exec(told)?.[1] || '';
      moment.what =
        beings.find(([, any]) => any.test(what))?.[0] ||
        (/feather/i.test(what)
          ? 'feathers'
          : /money|cash|bills|taxes/i.test(what)
            ? 'money'
            : /men|teachers|people|women|dads|moms/i.test(what)
              ? 'grown'
              : 'kids');
      moment.striped = /stripes/i.test(what);
    }
    // "The mayor yelled, "Stop doing that!" Then the mayor did it." He does what everybody else did a moment ago.
    const { deed } = memory;
    if (!moment && star && !quotes.length && deed && i - deed.i < 6 && /\b(did|does) (it|that|the same)\b/i.test(told))
      moment = { kind: deed.kind, at: words.length - 1 };
    if (moment?.kind === 'six-seven') memory.deed = { kind: 'six-seven', i };
    if (moonTalks) moment = { kind: 'moon', at: quotes[0].from, says: { from: quotes[0].from, to: quotes.at(-1).to } };
    else if (moment?.kind === 'bump') moment.crowd = /\b(each other|one another|every(body|one))\b/i.test(told);
    else if (moment?.kind === 'moon') moment.on = /\bthe moon (came|comes) (on|out|back)\b/i.test(told);
    if (!moment && memory.gadget !== undefined && i - memory.gadget < 14 && !quotes.length) {
      const m = /\b(push(ed|es)?|press(ed|es)?|flip(ped|s)?|hit) (it|the (switch|button|lever))\b/i.exec(told);
      if (m) moment = { kind: 'press', at: where(m) };
    }
    const wheels = WHEELS.find(([, sign]) => sign.test(told))?.[0] || (['ram', 'drive'].includes(moment?.kind) ? 'open' : null);
    const verb = VERBS.map(([sign, act]) => ({ m: sign.exec(told), act })).find((x) => x.m);
    const act = { ...(verb && !quotes.length ? { ...verb.act, at: where(verb.m) } : {}) };
    // Nothing big happens. Then something forbidden gets a sign, a name in the plural gets a whole crowd, and whatever the storeroom
    // has turns up on its word.
    const stock = !scene.aside && !stage.moment && !thing && inStock(quotes.length ? spoken : told);
    if (!moment && !scene.aside && !stage.moment) {
      const signs = quotes.length ? [] : banned(told).map((x) => ({ text: x.text, at: where(x) }));
      const same = twins(told);
      // Whoever makes the law: "The cat banned Mondays", and the cat is the mayor these days.
      const lawmaker = (line, or) => {
        const id = whom(line.split(/\b(?:made|declared|banned|outlawed|forbade)\b/i)[0]);
        const named2 = Object.entries(memory.goose || {}).find(([, kind]) => kind === id)?.[0];
        return /\b(somebody|someone|nobody|they)\b/i.test(line) ? null : named2 || id || or;
      };
      const nap = !quotes.length && ASLEEP.exec(told);
      if (nap) moment = { kind: 'asleep', at: where({ index: nap.index + nap[0].length - 1 }) };
      else if (signs.length) moment = { kind: 'ban', at: signs[0].at, signs, by: lawmaker(told, star) };
      else if (same) moment = { kind: 'twins', at: where(same), of: same.who, count: same.count };
    }
    // What somebody owns is worth more than whatever else happens in the line: "Nobody argued, because Grandma owns a tank."
    const owns = stock?.way === 'large' && !quotes.length && OWNS.test(told.slice(0, stock.index));
    if (!moment && stock && PLAIN.has(item) && (owns || WEAK.has(quotes.length ? undefined : verb?.act.do))) {
      const { index, end, ...what } = stock;
      const last = (quotes.length ? spoken : told).slice(index, end).split(' ').at(-1);
      const on = /\bon (his|her|my|their|[\w']+(?: \w+'s)?) head\b/i.exec(told)?.[1];
      moment = {
        kind: 'show',
        at: quotes.length ? words.findIndex((w, n) => inside(n) && plain(w) === plain(last)) : where({ index: end - last.length }),
        ...what,
        of: what.way === 'worn' && on ? whom({ his: 'him', her: 'her', my: 'me', their: 'him' }[on.toLowerCase()] || on) : undefined,
      };
      // The same thing is only a surprise once.
      const name = `${what.what} ${what.count > 3}`;
      if (moment.at < 0 || memory.shown.has(name)) moment = null;
      else memory.shown.add(name);
    } else if (stock?.way === 'small' && ['eat', 'drink'].includes(verb?.act.do)) act.hold = stock;
    const given = actors.find((a) => a.who === star);
    if (given && given.was && !['stand', 'look'].includes(given.was) && given.do !== act.do) {
      act.do = given.do;
      act.go = given.go;
      act.seat = given.seat;
      delete act.sound;
    }
    if (given?.feel && given.feel !== 'calm') act.feel = given.feel;
    if (given?.hold) act.hold = given.hold;
    if (thing) Object.assign(act, { do: null, feel: 'shocked' });
    else if (quotes.some((q) => /\bhuss\b/i.test(q.text)))
      Object.assign(act, { do: 'pant', feel: 'huss', beats: [...words.keys()].filter((n) => /huss/i.test(words[n])) });
    else if (quotes.length && !moment)
      Object.assign(act, {
        do: /\b(yell|shout|scream)/i.test(told) ? 'argue' : /whisper/i.test(told) ? 'whisper' : null,
        feel: act.feel || (/\b(yell|shout|scream)/i.test(told) ? 'yell' : /\?"?$/.test(quotes.at(-1).text) ? 'hopeful' : 'deadpan'),
      });

    // Who runs after whom. "Down the street." goes on with the chase of the line before.
    const chased = /\b(chas\w+|ran after|runs? after)\b/i.exec(told);
    const fled = /\b(ran|runs?|got) away\b/i.exec(told);
    const animal = beasts[0]?.kind || memory.beast;
    if (chased) {
      const by = first([['he', /\b(he|she|they)\b/i], ...REGULARS, ...OTHERS, ...beings], named.slice(0, chased.index))?.name;
      const of = first(
        [['he', /\b(him|her|them)\b/i], ['it', /\bit\b/i], ...REGULARS, ...OTHERS, ...beings],
        named.slice(chased.index + chased[0].length),
      )?.name;
      const them = beasts[0]?.it ? beasts[0].kind : other || animal;
      memory.chase = {
        by: by === 'he' || !by ? other || animal || 'kevin' : by,
        of: of === 'he' ? them : of === 'it' || !of ? animal || other : of,
      };
    } else if (fled) {
      const of =
        first([...REGULARS, ...OTHERS, ...beings], named.slice(0, fled.index))?.name || (beasts[0]?.it ? beasts[0].kind : other || animal);
      memory.chase = of === 'kevin' ? { by: animal || other, of } : { by: 'kevin', of };
      if (of && beings.some(([k]) => k === of)) star = of;
    } else if (/\b(I|we) ran\b/i.test(told))
      memory.chase = {
        by: (memory.at[memory.beast] ?? -1) > (memory.at[other] ?? -1) || beasts.length ? animal || other : other || animal,
        of: 'kevin',
      };
    const chase = moment?.kind === 'chase' || moment?.kind === 'wall' ? { by: 'kevin', of: animal || other, ...memory.chase } : null;
    // Whoever is chased runs through the wedding, or else whoever was running just now.
    if (moment?.kind === 'wedding') {
      const fast = (id) => isPerson(id) || ['dog', 'cat', 'cow', 'rabbit'].includes(id);
      const runs = [memory.chase?.of, memory.chase?.by, memory.subject, 'kevin'].find(fast);
      if (runs === 'mayor' || memory.goose?.mayor) moment = null; // he is the groom
      else Object.assign(moment, { by: runs, many: memory.they?.kind === runs && memory.they.many });
      star = runs;
    }
    if (chase && !star) star = chase.by === 'kevin' || chase.of === 'kevin' ? 'kevin' : chase.by;

    // "We looked at the doctor." is a picture of the doctor.
    const seen = /\b(?:look(?:ed|s)? at|saw|found|there was) (.+)$/i.exec(named);
    const target = seen && !quotes.length && first([...REGULARS.filter(([id]) => id !== 'kevin'), ...OTHERS, ...beings], seen[1])?.name;
    if (target) {
      star = target;
      if (!moment) moment = { kind: 'stare', at: words.length - 1 };
    }

    // The people around it.
    const loud = !/\bnobody had ever\b/i.test(told) && CROWDS.exec(told); // that is about one person, not about a crowd
    let crowd = stage.crowd ? { count: stage.crowd.count, ...DID[stage.crowd.do], feel: FELT[stage.crowd.face] } : null;
    if (!crowd && loud && !quotes.length)
      crowd = {
        count: 12,
        do: /nobody/i.test(loud[0]) ? 'shake-head' : verb?.act.do || 'stand',
        go: verb?.act.go,
        away: AWAY.test(told), // "Everybody goes in." Their backs are what we see.
        feel: verb?.act.feel || 'calm',
        none: /nobody/i.test(loud[0]),
      };
    // "So I took them all home." That is everybody who fell out of the sky a moment ago.
    if (!crowd && /\bthem all\b/i.test(told) && !quotes.length && !moment && !beasts.length && i - (memory.folk ?? -99) < 12) {
      crowd = { count: 12, do: act.go ? act.do : 'stand', go: act.go, feel: 'happy' };
      star = star || 'kevin';
    }
    if (crowd && FOR_ALL.test(told) && !moment) {
      const gift = stock?.way === 'small' ? stock : PLAIN.has(item) ? null : item;
      if (gift) Object.assign(crowd, { do: 'present', feel: 'happy', hold: gift, gift: true }); // and everybody gets one
    }
    if (crowd) {
      crowd.young = YOUNG.test(told) || (known.size > 3 && !loud) || (!loud && !stage.crowd);
      crowd.sons = /\bsons\b/i.test(told);
    }
    // After hard words the picture is of whoever heard them.
    const heard = QUIET.test(told) && !quotes.length && !crowd && !subject && memory.heard?.i === i - 1 ? memory.heard.who : null;
    if (!star && !moment && !beasts.length && !crowd) {
      // "Mike sleeps standing up, in the middle of the road." The second half goes on with the same person, who is still doing it.
      const same = byName && scene.part && !scene.aside && !quotes.length && isPerson(memory.subject) && !(other && pronoun);
      if (same && !heard && !act.do && memory.did?.do && /^(in|on|at|under|behind|inside|outside|next to|near)\b/i.test(told))
        Object.assign(act, memory.did, act.feel && { feel: act.feel });
      // "The dream was about his car." "His tail moved."
      const theirs = !quotes.length && isPerson(memory.subject) && (byName ? /\b(his|her)\b/i : /^(?:(?:and|but|so|then) )?(?:his|her) /i).test(told);
      star = scene.aside ? teller : heard || (other && pronoun ? other : same || theirs ? memory.subject : 'kevin');
    }
    // Whoever is asleep stays asleep until somebody says something else: "Cars drive around him."
    if (
      byName &&
      star === memory.subject &&
      memory.did?.do === 'slump' &&
      !act.do &&
      !moment &&
      !quotes.length &&
      !/\b(a?wake|woke)\b/i.test(told)
    )
      Object.assign(act, memory.did);
    // "Greg was snoring standing up, just like Mike." So Mike does it too.
    if (byName && scene.part && !act.do && !moment && !quotes.length && memory.did?.do && /^(just |exactly )?like \S+$/i.test(told.trim()))
      Object.assign(act, memory.did);
    if (speaker && listener) memory.heard = { who: listener, i };

    const set = stage.set && SETS[stage.set];
    const spot =
      PLACES.find(([, , sign]) => sign.test(told)) ||
      PLACES.find(([name, , sign]) => ['classroom', 'office', 'hospital'].includes(name) && speaker && sign.test(told));
    // "So I ran back": to whoever I was talking to, and where that was.
    const back =
      /\b(ran|run|went|came|walked|rushed) (straight |all the way )?back\b/i.test(told) && !beasts.length && i - (memory.chat?.i ?? -99) < 9
        ? memory.chat
        : null;
    const owned = moment?.kind === 'owns' && (OWNED[moment.what] || ['*', false]);
    const place = owned
      ? { name: owned[0], inside: owned[1] }
      : moment?.kind === 'self-drive'
        ? null // the shop is only where it goes to
        : set && !(set[0] === '*' && spot && !spot[1])
          ? { name: set[0], inside: set[1] }
          : spot
            ? { name: spot[0], inside: spot[1] }
            : moment?.kind === 'out' || moment?.out || (!moment && memory.place?.inside && WHOLE_TOWN.test(told))
              ? { name: 'outside', inside: false }
              : back?.place || (scene.aside ? { name: 'bedroom', inside: true } : null);
    if (place) memory.place = place;
    const light = LIGHTS.find(([, sign]) => sign.test(told))?.[0] || null;
    // Whatever was stolen is still in the hands (or the beak) of the thief in the next lines, until somebody gets it back.
    if (item === 'switch') memory.gadget = i;
    const loot = memory.loot;
    if (moment?.kind === 'grab' && item) memory.loot = item;
    else if (/\b(got|gave|took) (the \w+|it|them) back\b/i.test(told)) memory.loot = null;
    // Remember for the next line.
    const last = [star, ...mentions].find((id) => id && id !== 'kevin' && !beings.some(([k]) => k === id));
    if (last) memory.other = last;
    for (const id of [last, ...beasts.map((b) => b.kind)]) if (id) memory.at[id] = i;
    memory.facing = speaker === 'kevin' && listener ? listener : null;
    if (beings.some(([k]) => k === speaker)) memory.chat = { who: speaker, place: memory.place, i };
    if (back) {
      memory.beast = back.who;
      memory.facing = back.who;
      memory.at[back.who] = i;
    }
    if (moment?.kind === 'rain' && moment.what === 'kids') memory.folk = i;
    const group = beasts.find((b) => b.many || b.kind === 'stairs');
    if (group) memory.they = { ...group, i };
    else if (loud) memory.they = null;
    memory.subject = moment?.kind === 'moon' ? 'moon' : star || beasts[0]?.kind || memory.subject;
    memory.did = { do: act.do, feel: act.feel };
    if (beasts.length) memory.beast = beasts[0].kind;
    if (speaker || moment?.kind === 'pull-up') {
      memory.talked = speaker || moment.of;
      memory.at.talk = i;
    }
    for (const id of [...mentions.slice().reverse(), star]) if (isPerson(id)) memory[SHE.has(id) ? 'she' : 'he'] = id;
    if (moment?.kind === 'owns') memory.owns = { who: moment.of, line: scene.line };
    if (item === 'canoe' && isPerson(star) && star !== 'greg') memory.boat = { who: star, i };
    const { coin } = memory;
    if (kept) {
      for (const key of Object.keys(memory)) delete memory[key];
      Object.assign(memory, kept);
    }
    const strong = [...words.keys()].filter(
      (n) =>
        plain(words[n]).length > 3 &&
        !/^(this|that|then|than|with|they|them|have|from|just|want|wanted|every|time|were|been|about|there|their|what|when|said|very|into|also|much|always|somebody|everybody|because|before|after|only|like|your|goes)$/.test(
          plain(words[n]),
        ),
    );
    return {
      sure,
      i,
      text,
      words,
      told,
      quotes,
      star,
      chase,
      who: [
        ...new Set([star, ...mentions, ...actors.map((a) => a.who), moment?.of, moment?.by].filter((id) => id && id !== 'crowd')),
        ...(coin && AT_THE_COUNTER.has(moment?.kind) ? Object.values(POSTS).filter((id) => id === POSTS[place?.name || 'shop']) : []),
      ].filter((id, n, all) => all.indexOf(id) === n),
      coin,
      aside: !!scene.aside,
      spent: scene.aside ? (star === teller ? 'PAID' : 'SOLD') : null,
      speaker,
      listener,
      act,
      actors,
      moment,
      beasts,
      item,
      loot: loot || null,
      ride: wheels,
      rider: ride,
      rides: (sky?.trail[i]?.rides && memory.runner) || null, // on whose head the pigeon sits
      crowd,
      place,
      light,
      mayorIs: { ...memory.goose },
      cake: /\b(cake|wedding)\b/i.test(told) || (stage.props || []).includes('big-cake'),
      quiet: QUIET.test(told),
      roof: /\bon (the|his|her|a|our) roof\b/i.test(told),
      dark: /\b(completely|totally|pitch|very|so|all) (dark|black)\b|\bno light\b|\bcould ?n[o']t see\b/i.test(told),
      bright: /\b(bright(er|est)?|on fire|burning)\b/i.test(told),
      perch:
        beasts.length && /\b(sitting|sat|sits|standing|stood|stands|asleep|sleeping|sleeps) on (it|the|top|my|his|her)\b/i.test(told)
          ? beasts[0].kind
          : null,
      turn: /^(but|then|turns out|suddenly)\b/i.test(told),
      here: !quotes.length && REVEALS.test(told) && first([...REGULARS, ...OTHERS, ...beings], named.replace(REVEALS, ''))?.index === 0,
      key: keyOf(
        words,
        moment?.kind === 'moon' && !moonTalks ? moment.to : (moment?.at ?? act.at ?? strong.at(-1) ?? words.length - 1),
        strong,
      ),
      strong,
      once: /^in this town/i.test(text),
    };
  });
  // Whoever answers is who it was said to, and whoever speaks first when a door opens was standing behind it.
  return facts.map(({ sure, ...f }, i) => {
    const next = facts[i + 1];
    const stranger = next?.moment || /^(and |then |but |so )?(a|an|one|some\w*) /i.test(next?.told || ''); // "One kid yelled": nobody was talking to them
    const answer = next?.speaker && next.speaker !== f.speaker && !stranger ? next.speaker : null;
    if (answer && f.speaker && f.listener && !sure) f.listener = answer;
    if (answer && f.moment?.kind === 'door' && answer !== f.star) f.behind = answer;
    // "Mike sleeps standing up, in the middle of the road." The first half happens there too. "Kevin yawned. The whole restaurant screamed."
    const there = scenes[i + 1]?.part ? /^(in|on|at|behind|under|outside|next to)\b/i.test(next.told) : next?.crowd && !next.star && f.star;
    if (byName && !f.place && !f.act.go && next?.place && there) f.place = next.place;
    return f;
  });
}
