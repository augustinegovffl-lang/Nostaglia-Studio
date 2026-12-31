// Whether a line is told as if it happens now ("Otto wants to finish one race") or as something that happened ("Otto lost the race").
// Small models jump between the two, and whoever listens notices it at once. Works without an AI model, so it only says what is clear.
import { wordsIn } from './words.js';

const set = (words) => new Set(words.split(/\s+/));
const THEN = set(`was were wasn't weren't did didn't went came became ran saw gave took ate drank sang swam began broke spoke wrote drove stole woke wore flew grew threw
  knew fell shook rang sank bit chose froze forgot rode rose tore hid`);
// These are also something that is done to somebody: "the cup made of gold", "a lost dog". So somebody has to stand before them.
const THEN_TOO = set(`got made said thought found told stood sat kept held heard built sent spent slept brought bought caught taught fought met paid led left lost felt won
  meant hung dug stuck struck swung spun shot shone lent bent crept swept wept leapt knelt lit laid lay slid fed`);
const NOW = set(`is isn't are aren't am has hasn't have haven't does doesn't don't i'm we're they're you're he's she's it's there's that's who's we've i've they've you've`);
const SAME = set('put let set cut hit shut hurt cost quit spread read beat bet split burst cast');
const HELPERS = set(`would could should might must may will can can't won't couldn't wouldn't shouldn't i'd he'd she'd we'd they'd you'd it'd i'll he'll she'll we'll they'll you'll it'll to`);
const BETWEEN = set('never always just only still already even finally also once soon then now both all almost really simply suddenly again often sometimes later');
const NO_VERB = set(`his its as this always perhaps sometimes besides across towards backwards forwards upwards downwards upstairs downstairs yes less plus us thus indoors outdoors afterwards
  besides bus gas glass grass dress boss kiss loss class was has is does`);
const HE = set('he she it who nobody everybody somebody everyone someone that this');
const WE = set('i we they');
const HOW = set(`a an the my our his her their your its some any no every each one two three four five six seven eight nine ten old new small little big large tiny tall short long young
  red blue green yellow orange pink purple black white grey gray brown golden silver warm cold hot empty full same other first last next only own of in on at by from for with
  without and or but so because as than to into onto over under behind beside between near very so too more most less least not very`);

// What stands before something that was done to somebody: "nobody has mentioned", "the cup is made of gold".
const DONE = set(`has have had hasn't haven't hadn't having is isn't are aren't am was wasn't were weren't be been being get gets got getting i'm i've we're we've you've they're they've
  he's she's it's that's who's there's`);

// "Now the bakery sells" and "but the old clock strikes", and not "the police cars drove".
const BEGINS = set('so but then now and when while because until if as today tonight finally suddenly still yet');
const ONE_THING = /^(the|an?|my|our|his|her|their|one|every|each|no|this|that|[\w-]+'s)$/;
function doesNow(words, at, next) {
  let k = 0;
  while (k < at && BEGINS.has(words[k])) k += 1;
  return k < at && ONE_THING.test(words[k]) && words.slice(k + 1, at).every((w) => HOW.has(w)) && !(THEN.has(next) || THEN_TOO.has(next) || NOW.has(next) || HELPERS.has(next) || /ed$|^had$/.test(next));
}

const between = (w) => BETWEEN.has(w) || /ly$/.test(w);
// 'now', 'then', or null when a line has both or when nobody can say. names: who is in the story, because "Rose" is also what a sun did.
export function toldWhen(text, names = []) {
  const people = new Set(names.flatMap(wordsIn).map((w) => w.toLowerCase()).filter((w) => !HOW.has(w)));
  // What somebody says inside a line has a time of its own.
  const said = String(text).replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/"[^"]*"?/g, ' , ');
  const found = new Set();
  let back = false;
  for (const part of said.split(/[,.;:!?–—]+/)) {
    const words = wordsIn(part);
    const small = words.map((w) => w.toLowerCase());
    words.forEach((word, i) => {
      const w = word.toLowerCase();
      if (people.has(w) || (i > 0 && /^\p{Lu}/u.test(word) && w !== 'i')) return;
      let k = i - 1;
      while (k > 0 && between(words[k].toLowerCase())) k -= 1;
      const before = words[k]?.toLowerCase();
      if (i > 0 && HELPERS.has(before)) return;
      if (w === 'had') {
        // "Nobody had told Otto that the race ended" looks back from now as well as from then.
        const next = words.slice(i + 1).find((x) => !between(x.toLowerCase()))?.toLowerCase() ?? '';
        if (/(ed|en|wn|ne)$/.test(next) || THEN_TOO.has(next) || SAME.has(next) || /^(been|gone|done|come|begun|run|sung|not)$/.test(next)) back = true;
        else found.add('then');
        return;
      }
      if (NOW.has(w)) return void found.add('now');
      if (THEN.has(w)) return void found.add('then');
      if (i === 0) return;
      const name = people.has(before) || (/^\p{Lu}/u.test(words[k]) && !/'s$/.test(before) && !HOW.has(before) && !between(before) && before !== 'i');
      const somebody = HE.has(before) || WE.has(before) || name || !(HOW.has(before) || between(before));
      if (!somebody || DONE.has(before) || w.length < 3) return;
      if (THEN_TOO.has(w) || (/[^e]ed$/.test(w) && w.length > 4)) return void found.add('then');
      if (SAME.has(w)) return void ((HE.has(before) || name) && found.add('then'));
      if (/[^s'u]s$/.test(w) && !NO_VERB.has(w) && (HE.has(before) || name || doesNow(small, k, small[i + 1] ?? ''))) return void found.add('now');
      if (WE.has(before) && !HELPERS.has(w) && !HOW.has(w) && !between(w) && !/s$/.test(w)) found.add('now');
    });
  }
  return found.size === 1 && !back ? [...found][0] : null;
}

// Where a story jumps between now and long ago: { to: the time of most lines, lines: the others }, or null. A look back in one line or an
// end that is about today is no jump: "My daughter has moved out now."
export function jumpsInTime(texts, names = []) {
  const times = texts.map((t) => toldWhen(t, names));
  const clear = times.flatMap((t, i) => (t ? [i] : []));
  if (clear.filter((i, n) => n && times[i] !== times[clear[n - 1]]).length < 3) return null;
  const now = clear.filter((i) => times[i] === 'now').length * 2 - clear.length;
  const to = now ? (now > 0 ? 'now' : 'then') : times[clear.at(-1)];
  const end = to === 'then' ? times.lastIndexOf('then') : texts.length;
  return { to, lines: clear.filter((i) => times[i] !== to && i < end) };
}
