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
const GOES_ON = / (?:(?:lit|\w+(?:ing|ed)) )?(?:with|of|in|into|on|onto|at|by|beside|behind|between|near|next|along|around|under|over|above|inside|outside|across|through|up|down|where|that|which|full|from|to|and|overlooking) /i;
export const whatIs = (looks) => (String(looks ?? '').split(/[,.;:]/).map((p) => p.trim().replace(/^(an?|the) /i, '')).find((p) => !ONLY_HOW.test(p)) ?? '').split(GOES_ON)[0];

// "the broom man" without his article, for "exactly one broom man".
export const bare = (name) => String(name).replace(/^(the|a|an|my) /i, '');

// What a video model makes a noise of, and what nobody misses: "a humming light, rain" is only rain.
export const NOISE = /\b(static|hiss\w*|hum(s|ming)?|buzz\w*|whirr?\w*|crackl\w*|dron(e|es|ing)|electric\w*|fluorescent|noise)\b/i;
export const withoutNoise = (sound) => String(sound ?? '').split(/\s*[,;]\s*(?:and )?|\s+and\s+/i).filter((p) => p && !NOISE.test(p)).join(', ');

// "scene 3", or "scenes 1, 2 and 5". at: the numbers from 0.
export const scenesAt = (at) => `scene${at.length > 1 ? 's' : ''} ${list(at.map((i) => String(i + 1)))}`;

// One thing that a stage found. at: the number of the scene, from 0. short: not worth filming like this. soft: only the words were
// compared, so somebody who understands them may know better. lines: only the words of these lines are wrong, from 0.
export const fault = (text, { at = null, short = false, soft = false, lines = null } = {}) => ({ text, short, ...(soft && { soft }), ...(lines && { lines }), ...(at !== null && { at }) });
