// A finished script, the way somebody pastes it, as the lines the narrator says. Everything that is said stays word for word.
// Only what nobody reads aloud goes: list numbers, time codes, "Narrator:", directions in brackets, hashtags and emojis.
// Used by the page and by the server.
export const MOST_LINES = 40;
const MOST_WORDS = 25; // in one line: more than one breath, so it is cut at the end of a sentence
const MOST_SIGNS = 400;

const TIME = String.raw`\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?`;
const TO = String.raw`\s*(?:-->|-|–|—|to)\s*`;
// What can stand in front of a line without being said.
const FRONT = [
  /^#+\s+/, // a heading
  /^[-–—•*+>]\s+/, // a bullet
  /^\d{1,2}\s*[.):]\s+(?=\S)/, // a list number
  new RegExp(`^[[(]?${TIME}(?:${TO}${TIME})?[\\])]?\\s*[:|–-]?\\s*`),
  new RegExp(`^[[(]?\\d+${TO}\\d+\\s*(?:s|secs?|seconds)\\b[\\])]?\\s*[:|–-]?\\s*`, 'i'),
  /^\([^)]*\)\s*/, // (whispering)
];
const DIRECTION =
  /^(visuals?|video|camera|cut to|sfx|sounds?( effects?)?|music|captions?|(on[- ]?screen )?text( on screen)?|title|hashtags?|duration|length|word count|words|notes?|thumbnail|description|style|characters?|cast|setting|location|props?)\s*\d*\s*(\([^)]*\))?\s*:/i;
const VOICE = /^(the )?(narrator|narration|voice[- ]?over|voice|v\.?o\.?|speaker)\s*(\([^)]*\))?\s*:\s*/i;
const PART =
  /^(the )?(line|hook|intro|opening|setup|rule|build[- ]?up|escalation|middle|turn|climax|twist|ending|end|outro|punch ?line|final line|part|beat|scene|shot|act)\s*\d*\s*(\([^)]*\))?\s*(:|\s[–-]\s)\s*/i;
const ENDED = /[.!?…]["')\]]*$/;

const words = (line) => line.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

const plainSigns = (text) =>
  String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[“”„«»]/g, '"')
    .replace(/[‘’`´]/g, "'")
    .replace(/(?:\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u200d\ufe0f\u20e3])+/gu, '')
    .replace(/[\u200b\u200c\ufeff]/g, '')
    .replace(/[^\S\n]+/g, ' ');

// One line of the page without everything around the words, or nothing when none of it is said.
function spoken(raw) {
  let line = raw.trim();
  if (/^(```|~~~|[-*_=\s]{3,}$)/.test(line) || /^#+\s/.test(line)) return '';
  line = line.replace(/\*\*|__/g, '').replace(/(^|\s)[*_](\S[^*_]*)[*_](?=\W|$)/g, '$1$2');
  for (let before = null; before !== line;) {
    before = line;
    for (const part of FRONT) line = line.replace(part, '');
    line = line.replace(VOICE, '').trim();
  }
  if (DIRECTION.test(line)) return '';
  const part = line.match(PART);
  if (part) {
    line = line.slice(part[0].length);
    // "Scene 3: The store" is a heading. "Hook: In this town, nobody can whisper." is said.
    if (!ENDED.test(line) && words(line) < 7) return '';
    for (const front of FRONT) line = line.replace(front, '');
  }
  line = line
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/(\s|^)#[\p{L}\p{N}_]+/gu, ' ')
    .replace(/ +/g, ' ')
    .replace(/ ([.,!?])/g, '$1')
    .trim();
  return words(line) ? line : '';
}

// The sentences of a longer piece. Whatever is between quote marks stays together.
function sentences(text) {
  const out = [];
  let from = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '"') quoted = !quoted;
    const said = text.slice(from, i + 1);
    if (quoted || text[i + 1] !== ' ' || !ENDED.test(said) || /\b(Mr|Mrs|Ms|Dr|St|Jr)\.$/.test(said)) continue;
    // "Huss." he said: the sentence goes on behind the quote.
    if (text[i] === '"' && /^ [a-z]/.test(text.slice(i + 1, i + 3))) continue;
    out.push(said.trim());
    from = i + 1;
  }
  out.push(text.slice(from).trim());
  return out.filter((s) => words(s));
}

// Cut in the middle, at a comma if there is one: only for a sentence that is longer than the app can keep in one line.
function halves(line) {
  if (line.length <= MOST_SIGNS) return [line];
  const cuts = [...line.matchAll(/, | /g)].filter((m) => m.index > 20 && m.index < line.length - 20);
  const middle = (m) => Math.abs(m.index - line.length / 2) + (m[0] === ', ' ? 0 : 90);
  const at = cuts.sort((a, b) => middle(a) - middle(b))[0]?.index ?? MOST_SIGNS - 1;
  return [line.slice(0, at + 1), line.slice(at + 1)].flatMap((half) => halves(half.trim()));
}

export function scriptLines(text) {
  let lines = plainSigns(text).split('\n').map(spoken).filter(Boolean);
  // A name above the story isn't part of it.
  const first = lines.findIndex((l) => /^"?in this town\b/i.test(l));
  if (first > 0 && first < 4 && lines.slice(0, first).every((l) => !/[.!?]"?$/.test(l))) lines = lines.slice(first);
  // Everything in quote marks: then those only mark what is said, and 'these' are the real quotes.
  if (lines.filter((l) => /^"[^"]*"$/.test(l)).length > lines.length / 2)
    lines = lines.map((l) => l.replace(/^"([^"]*)"$/, '$1').replace(/(^|\s)'(.+?[.,!?])'(?=\s|$)/g, '$1"$2"'));
  // A line that goes on in small letters was only broken off by the window it was copied from.
  let prose = lines.length === 1;
  if (lines.filter((l) => /[.!?]/.test(l)).length > lines.length / 3)
    lines = lines.reduce((all, l) => {
      const goesOn = all.length && /^\p{Ll}/u.test(l) && !ENDED.test(all.at(-1));
      prose ||= goesOn;
      return goesOn ? [...all.slice(0, -1), `${all.at(-1)} ${l}`] : [...all, l];
    }, []);
  lines = lines.flatMap((l) => (prose || words(l) > MOST_WORDS || l.length > MOST_SIGNS ? sentences(l) : [l])).flatMap(halves);
  while (lines.length > MOST_LINES) {
    const long = lines.slice(1).map((l, i) => (l.length + lines[i].length + 1 > MOST_SIGNS ? Infinity : words(l) + words(lines[i])));
    const i = long.indexOf(Math.min(...long));
    lines.splice(i, 2, `${lines[i]} ${lines[i + 1]}`);
  }
  return lines;
}

// Does somebody paste a story that is ready to be read aloud, or do they say what they would like to have?
export function isScript(text) {
  const lines = scriptLines(text);
  const told = lines.join(' ').replace(/"[^"]*"/g, '');
  if (/\b(make|write|create|want|need|like|about)\b[^.!?]*\b(video|story|script|episode|clip)\b/i.test(told)) return false;
  const [least, long] = /^in this town\b/i.test(lines[0] || '') ? [6, 60] : [8, 90];
  return lines.length >= least && words(told) >= long * 0.6 && words(lines.join(' ')) >= long;
}
