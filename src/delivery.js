// How a story line is said by a voice that can't act by itself. A narrator who reads every line the same way is dull, so each line
// gets a mood from its direction, or else from what happens in its shot and from its words, and the story's magic word always bursts out.
//
// Every piece of a line has: pitch (how much higher it is played), speed (1 is the narrator's
// normal pace), gain (dB), pause (seconds of quiet before it), swing (how much the melody of the
// voice is exaggerated) and lift (how far the end goes up or down, in semitones).
const MOODS = {
  plain: {},
  happy: { pitch: 1.07, speed: 1.03, gain: 1, swing: 0.66, lift: 1.4 },
  panic: { pitch: 1.15, speed: 1.14, gain: 3, swing: 0.72, lift: 2.1 },
  hurry: { pitch: 1.05, speed: 1.12, gain: 1, swing: 0.72, lift: 1.4 },
  shout: { pitch: 1.12, speed: 1, gain: 5, swing: 0.77, lift: 1.4 },
  shock: { pitch: 1.1, speed: 0.95, gain: 2, swing: 0.77, lift: 2.1 },
  hush: { pitch: 0.92, speed: 0.84, gain: -4, swing: 0.39, lift: -0.7 },
  sad: { pitch: 0.92, speed: 0.86, gain: -2, swing: 0.66, lift: -2.8 },
  // Calling somebody very, very sweetly: "Patriiick."
  sweet: { pitch: 1.16, speed: 0.66, gain: 1, swing: 1, lift: 3.5 },
  smug: { pitch: 0.96, speed: 0.92, gain: 0, swing: 0.72, lift: -2.1 },
  calm: { pitch: 0.98, speed: 0.94, gain: -1, swing: 0.55, lift: -1.4 },
};
const NORMAL = { pitch: 1, speed: 1, gain: 0, pause: 0, swing: 0.75, lift: 0 };
// Lines without a mood still differ a little from the one before.
const TURNS = [{ pitch: 1, lift: 0.7 }, { pitch: 1.05, speed: 1.05, lift: -1.4 }, { pitch: 0.96, speed: 0.96, lift: 1.4 }, { pitch: 1.03, speed: 1.08, lift: -2.1 }];
const MAGIC = { pitch: 1.42, speed: 1.3, gain: 11, swing: 0.55, lift: 2.1 };
// "Huss" is a quick, excited shout. The narrator reads it too flatly, so it is a sound of its own, made from the narrator's voice.
// Each of the three in a row is a little higher and more excited than the one before.
const SOUNDS = { huss: ['huss-1', 'huss-2', 'huss-3'] };
const PANT = { pitch: 1, speed: 1, gain: 0, swing: 0, lift: 0 };
const SPOKEN = 1.15; // somebody speaking is this much higher than the narrator

const BY_WORDS = [
  [/\b(yell|scream|shout|roar)\w*/i, 'shout'],
  [/\b(whisper|quiet|silen|secret|tiptoe|shh)\w*/i, 'hush'],
  [/\b(panic|chaos|run for|explode|emergency)\w*/i, 'panic'],
];
const BY_ACTION = {
  shout: 'shout', panic: 'panic', run: 'panic', whisper: 'hush', tiptoe: 'hush', 'breathe-in': 'hush', 'hold-breath': 'hush', sleep: 'hush',
  cry: 'sad', cheer: 'happy', dance: 'happy', jump: 'happy',
};
const BY_FACE = { happy: 'happy', shocked: 'shock', scared: 'panic', sad: 'sad', angry: 'shout', smug: 'smug', sleepy: 'hush' };

// What a direction such as "whispering, horrified" asks of a voice that can't act by itself. The word that comes first counts.
const BY_DIRECTION = {
  hush: /whisper|quiet|hush|secret|soft|gentl|sleep/i,
  shout: /yell|shout|scream|loud|calling|angr|furious|strict|fed up|betray/i,
  panic: /panic|out of breath|breathless|panting|desperate|frantic|scared|afraid|terrif/i,
  shock: /shock|surpris|startl|horrif|stunned|disbelie|amaz/i,
  hurry: /fast|quick|hurr|rush|urgent|nervous|worr|speeding/i,
  sweet: /sweetly/i,
  sad: /\bsad|hurt|tear|\bcry|asham|guilt|lonely|weak|disappoint|sorry|tired|offend|moved/i,
  happy: /happy|cheer|excit|eager|proud|warm|hopeful|relie|satisf|joy|friend|charm|interest|fond|laugh|sweet|delight|impressed/i,
  smug: /\bdry|deadpan|flat|smug|pompous|deep|official|bored|annoyed|suspicious|sarcas|sly|slow|threat/i,
  calm: /calm|relax|serious|matter.of.fact|wise|polite|respectful/i,
};
const moodIn = (say) => Object.entries(BY_DIRECTION).map(([mood, words]) => ({ mood, at: say.search(words) })).filter(({ at }) => at >= 0).sort((a, b) => a.at - b.at)[0]?.mood;

// More words for how somebody sounds. A small model also writes there what is seen in the picture, "wet", "rummaging" or "blocked", and a voice
// that acts out its notes would make a noise of its own for that.
const WAYS = new RegExp(`\\b(?:${[
  'curious|confus|puzzl|realis|realiz|uneas|wonder|thoughtful|unsure|hesita|doubt|uncertain|remember|dream|nostalg|wist|melanchol|mourn|regret|resign|defeat|crush|let down|hollow|numb',
  'determin|daring|brave|bold|confiden|convinc|stubborn|firm|stern|command|insist|warning|solemn|grave|gravel|dark|myster|ominous|eerie|creep|dramatic|epic|heroic|trium|victor|grand',
  'careful|cautio|wary|alarm|alert|concern|troubl|tense|tight|strain|frustrat|impatien|irrita|grump|grumbl|moan|groan|bitter|cold|icy|disgust|revolt|outrag|jealous|envious|offend',
  'playful|teas|mischiev|sneak|cheek|amus|iron|wry|mock|innocen|casual|nonchalan|bright|light|jolly|merry|silly|giddy|enthus|thrill|ecstat|elat|bliss|grateful|thank|content',
  'patien|kind|tender|loving|lov(?:e|ing|ingly)|car(?:ing|ingly)|sooth|reassur|comfort|encourag|helpful|agree|intima|close|dear|mild|touch|emotion|heartfelt|earnest|sincer|honest|frank|humble|sheepish|embarrass|apolog|plead|begg|guilt|danger|shy|timid|meek|awkward|aw(?:e|ed)|reveren',
  'businesslike|practical|focus|routine|busy|neutral|normal|natural|ordinary|conversation|simple|plain|clear|steady|even|crisp|sharp|short|brief|clipped|abrupt|factual|narrat|storytell|tempted|impress',
  'low|lower|high|higher|deep|deeper|small|smaller|tiny|big|heav|hoarse|rough|raspy|husky|nasal|shak|trembl|quiver|slur|sing|humm|murmur|mutter|mumbl|stutter|stammer|drawl|rising|falling|fad(?:e|ing)',
  'breath|sigh|gasp|gulp|swallow|chuckl|giggl|snicker|smil|grin|smirk|winc|yawn|sniff|sob|weep|pause|beat|awake|awak|asleep|drows|groggy|exhaust|dazed|like|as if|imitat|voice|tone|accent|whin(?:e|y|ing)|boast|bragg|pretend|ask(?:s|ing)|answer|remark|aside|himself|herself|themsel|old|older|young|younger|child|unimpress|incredul|skeptic|sceptic|unbeliev|astonish|fright|bewilder|dumbfound|speechless|flust|gentle|resolute|resolv|hopeless|lost|lone|eager|keen|expect|anticip|relish|gloat|taunt|scold|accus|whimper|wail|recit|read(?:s|ing)',
].join('|')})`, 'i');
// The note, or '' when nothing in it tells how somebody sounds.
export const howItSounds = (say = '') => (WAYS.test(say) || moodIn(say) ? say : '');

// say: how the writer wants the line said, if there is a direction for it.
export function moodOf(text, stage, say = '') {
  const asked = moodIn(say);
  if (asked) return asked;
  const told = BY_WORDS.find(([words]) => words.test(text));
  if (told) return told[1];
  const who = stage?.actors?.[0] || stage?.crowd;
  return BY_ACTION[who?.do] || BY_FACE[who?.face] || 'plain';
}

// A story told at its own pace gets the same feeling half as strong, and the voice keeps its own melody. wished: somebody asked for just
// this in the review, so it has to be heard.
export function gently(say = '', wished = false) {
  const { pitch = 1, speed = 1, gain = 0, swing = 0, lift = 0 } = MOODS[moodIn(say)] ?? {};
  if (wished) return { pitch, speed, gain, swing: swing / 2, lift: lift / 2 };
  const half = (n) => Math.round((1 + (n - 1) / 2) * 1000) / 1000;
  return { pitch: half(pitch), speed: half(speed), gain: gain / 2, swing: 0, lift: 0 };
}

// The word the rule is about, such as "huss", is the one the first line puts in quotes.
export function magicWord(firstLine = '') {
  const word = firstLine.match(/["“]([^"“”]+)["”]/)?.[1].replace(/[.,!?…]+/g, ' ').trim().toLowerCase();
  if (!word) return null;
  const words = word.split(/[\s,]+/);
  if (words.every((w) => w === words[0])) return words[0]; // "huss, huss, huss" is one word
  return words.length <= 3 ? word : null;
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasWords = (s) => /[\p{L}\p{N}]/u.test(s);

// Split a line into what the narrator tells, what somebody says, and the magic word.
export function split(text, magic) {
  const parts = text.split(/(["“][^"“”]+["”])/).flatMap((part) => {
    if (/^["“]/.test(part)) {
      const words = part.toLowerCase().match(/[\p{L}\p{N}']+/gu) || [];
      const inside = SOUNDS[magic] && part.split(new RegExp(`((?:\\b${escape(magic)}\\b[\\s.,!?]*["”]?)+)`, 'iu'));
      // "Nobody say huss!" has a word with its own sound inside what somebody says.
      if (inside?.length > 1 && hasWords(inside[0] + inside.at(-1))) return inside.map((p, i) => ({ text: p, kind: i % 2 ? 'magic' : 'said' }));
      return [{ text: part, kind: magic && words.join(' ').replaceAll(magic, '').trim() === '' ? 'magic' : 'said' }];
    }
    const pieces = magic ? part.split(new RegExp(`(\\b${escape(magic)}\\b[.,!?]*)`, 'iu')) : [part];
    return pieces.map((p, i) => ({ text: p, kind: i % 2 ? 'magic' : 'told' }));
  });
  // Stray punctuation belongs to the words before it, so the captions stay complete.
  const lines = [];
  for (const p of parts) {
    if (hasWords(p.text)) lines.push({ ...p, text: p.text.trim() });
    else if (p.text.trim() && lines.length) lines.at(-1).text += p.text.trim();
  }
  // "I said, "I'm nine."" is said in one go. A couple of words on their own are hard to understand.
  const words = (p) => p.text.split(/\s+/).length;
  for (let i = lines.length - 1; i > 0; i -= 1) {
    const [before, said] = [lines[i - 1], lines[i]];
    if (said.kind === 'said' && before.kind === 'told' && words(before) < 3 && words(said) < 4 && /,$/.test(before.text)) lines.splice(i - 1, 2, { text: `${before.text} ${said.text}`, kind: 'told' });
  }
  return lines;
}

// line: { text, stage, say }, at: its place in the story, count: the number of lines.
export function delivery({ text, stage, say }, { at, count, magic, pitch }) {
  const mood = moodOf(text, stage, say);
  // Just before the end the voice goes slow and quiet, so the last line can surprise. A line with a direction is said as that asks.
  const secret = !say && count > 8 && (at === count - 2 || at === count - 3);
  const tone = { ...NORMAL, ...(mood === 'plain' ? TURNS[at % TURNS.length] : MOODS[mood]), ...(secret && MOODS.hush), ...(at === 0 && { speed: 1, gain: 1 }) };
  // "Huss, huss, huss" is three shouts, each higher than the last.
  const pieces = split(text, magic).flatMap((p) => (p.kind === 'magic' ? (p.text.match(/["“]?[\p{L}\p{N}' -]+[^\p{L}\p{N}]*/gu) || [p.text]).map((t, n) => ({ kind: 'magic', text: t.trim(), again: n })) : [p]));
  return pieces.map((p, i) => {
    const waits = i > 0 && /(\.\.\.|…)["”]?$/.test(pieces[i - 1].text);
    const row = p.kind === 'magic' && SOUNDS[magic];
    const sound = row && row[p.again % row.length];
    const sweet = p.kind === 'said' && /([a-z])\1{2,}/i.test(p.text);
    const how = sweet ? { ...NORMAL, ...MOODS.sweet } : sound ? { ...NORMAL, ...PANT } : p.kind === 'magic' ? { ...NORMAL, ...MAGIC, pitch: MAGIC.pitch * 1.08 ** p.again } : { ...tone };
    if (p.kind === 'said') {
      // The joke at the very end has to be understood, and a high or hurried voice swallows small words.
      if (mood === 'plain' && count > 8 && at === count - 1) Object.assign(how, { pitch: 1.08, speed: 0.8, lift: 0.7 });
      else how.pitch *= SPOKEN;
      how.gain += 2;
    }
    // Two shouted words get lost when they are very high.
    if (p.kind === 'said' && !sweet && p.text.trim().split(/\s+/).length === 2) how.pitch = Math.min(how.pitch, 1.07);
    if (waits) how.pause = 0.35;
    // Pants come in quick rows of three, with a breath before and after a row.
    else if (sound) how.pause = p.again % 3 ? 0.01 : 0.25;
    else if (i > 0) how.pause = SOUNDS[magic] && pieces[i - 1].kind === 'magic' ? 0.2 : 0.05;
    how.pitch = sound ? 1 : Math.round(how.pitch * pitch * 1000) / 1000;
    return { text: p.text, ...how, ...(p.kind === 'magic' && { magic: true, ...(sound && { sound }) }) };
  });
}
