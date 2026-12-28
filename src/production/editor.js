// Stage 7, the video editor. Decides how long every scene stays, how one scene gives way to the next, and when which words are seen.
// Gets the scenes, their voices and the cutting rules of this kind of video. Gives a list of cuts, which src/cutting.js carries out.
import { fault, list } from './words.js';

export const SHORTEST = 1.2; // seconds; less than this is a flash and not a scene
const AIR = 0.35; // seconds that a line needs around it
const FPS = 24;
const STEP = 0.4; // seconds of one "a little longer" or "a little shorter", see the review
const STANDS = 0.6; // at most so much is left out while a clip still stands
const LATER = 0.6; // at most so much later a line begins, when there is time to look at the picture first
const round = (n, by = 10) => Math.round(n * by) / by;

// How long a scene has to be for its line: as long as the voice and a little air, within what a clip can be.
export const lengthFor = (spoken, { least = 2, most = 5 } = {}) => Math.min(most, Math.max(least, Math.ceil((spoken + AIR) * 10) / 10));

// How the finished scenes are cut. edit: the rules of this kind of video, see direction.js. shots, in their order:
//   clip    how many seconds there are of it    still   it is a picture, which can stay as long as it likes
//   spoken  how long its line takes             rest    the pause that the voice itself made after the line
//   place   where it is                         stands  how long the clip stands before something moves in it
//   nudge   how much longer or shorter somebody wants it, in steps
// Gives for every scene:
//   start   when it begins                      seconds how long it stays
//   from    from which second of its clip       held    how long the picture stays after its clip is over
//   voiceAt when its line begins, counted from the start of the scene
//   into    how it begins: "cut", "blink" or "melt"
//   why     what decided how long it stays: "line", "clip", "held" or "you"
export function cutOf(shots, edit, { quick = false } = {}) {
  let start = 0;
  let soft = false;
  return shots.map((shot, i) => {
    const { clip = 0, still = false, spoken = 0, rest = 0, stands = 0, nudge = 0 } = shot;
    const last = i === shots.length - 1;
    // The last line gets a moment of quiet before it, and its picture stays, so that it can sink in.
    const lead = edit.lead + (last && i ? edit.breath : 0);
    // The pause of the voice itself counts when it is longer, because that is how somebody tells it.
    const tail = last ? Math.max(edit.hold, edit.close) : Math.max(edit.tail, rest - edit.lead);
    const need = lead + spoken + tail;
    // A quick video follows the voice. In a calm one, what happens may go on for a moment after the line, but never for long.
    let seconds = !spoken ? clip : quick ? need : Math.max(need, Math.min(clip, need + edit.air));
    const why = nudge ? 'you' : !spoken || seconds > need + 0.05 ? 'clip' : seconds > clip + 0.05 && !still ? 'held' : 'line';
    seconds = Math.max(spoken ? lead + spoken + 0.04 : 0, SHORTEST, seconds + nudge * STEP);
    seconds = Math.ceil(seconds * FPS - 0.01) / FPS;
    const spare = still ? 0 : Math.max(0, clip - seconds);
    const from = round(Math.min(stands, STANDS, spare), 1000);
    // First the picture, then the words about it. The first line of a video doesn't wait.
    const voiceAt = spoken ? round(lead + (i && !last && !quick ? Math.min(LATER, Math.max(0, seconds - need) * 0.35) : 0), 1000) : 0;
    const before = shots[i - 1]?.place;
    // Two soft changes in a row make a video slow, so after one there is always a hard cut.
    const other = i > 0 && !!before && !!shot.place && before !== shot.place && !soft;
    const into = other ? edit.places : 'cut';
    soft = into !== 'cut';
    const cut = { start: round(start, 1000), seconds, from, voiceAt, held: still ? 0 : round(Math.max(0, seconds - (clip - from)), 1000), into, why };
    start += seconds;
    return cut;
  });
}

// ---------- The words on screen ----------
// Words that belong to what comes next, so a line never ends with one of them, and words that begin something new.
const HANGS = new Set('a an the my your his her its our their to of in on at by for with from and but or so if as i you he she it we they is was no not very'.split(' '));
const BEGINS = new Set('and but so or because when while until before after that who which where with without to then than as if for from into like'.split(' '));
const bare = (word) => word.toLowerCase().replace(/[^\p{L}\p{N}']+/gu, '');
const joined = (words) => words.map((w) => w.text).join(' ');

// One or two short words at a time.
function beats(words) {
  const out = [];
  for (const word of words) {
    const now = out.at(-1);
    const fits = now?.length === 1 && (now[0].text + word.text).length <= 9 && !/[.,!?;:…]["”]?$/.test(now[0].text) && word.start - now[0].end < 0.25;
    if (fits) now.push(word);
    else out.push([word]);
  }
  return out;
}
// A few words that belong together, divided where somebody would breathe. The best way of all is chosen, so no single word is left over.
const [IDEAL, MOST] = [24, 36]; // letters
function phrases(words) {
  const best = [{ cost: 0, from: 0 }];
  for (let to = 1; to <= words.length; to += 1) {
    best[to] = { cost: Infinity, from: to - 1 };
    for (let from = to - 1; from >= 0; from -= 1) {
      const letters = joined(words.slice(from, to)).length;
      const pause = from < to - 1 && words[from + 1].start - words[from].end > 0.6;
      if (pause || (letters > MOST && from < to - 1)) break;
      const [end, next] = [words[to - 1], words[to]];
      const stop = !next || /[.!?…]["”]?$/.test(end.text) ? 0 : /[,;:–—]$/.test(end.text) || next.start - end.end > 0.25 ? 0.15 : BEGINS.has(bare(next.text)) ? 0.6 : 1.3;
      const cost = best[from].cost + ((letters - IDEAL) / 11) ** 2 + stop + (next && HANGS.has(bare(end.text)) ? 2 : 0);
      if (cost < best[to].cost) best[to] = { cost, from };
    }
  }
  const out = [];
  for (let to = words.length; to > 0; to = best[to].from) out.unshift(words.slice(best[to].from, to));
  return out;
}
// Words without times share the time by their letters.
export function spreadWords(text, from, to) {
  const words = text.split(/\s+/).filter(Boolean);
  const all = words.reduce((n, w) => n + w.length + 2, 0);
  let at = from;
  return words.map((word) => {
    const start = at;
    at += ((word.length + 2) / all) * (to - from);
    return { text: word, start, end: at };
  });
}
// When which words are seen, in seconds of the scene and always at the start of a picture, so that two never stand on top of each other.
// words: [{ text, start, end }], when each of them is said. how: "beat", one or two at a time, or "line", a few that belong together.
// until: when the scene is over.
const onPicture = (seconds) => Math.round(seconds * FPS) / FPS;
export function wordsOnScreen(words, how, until) {
  const parts = how === 'beat' ? beats(words) : phrases(words);
  const [early, stays, gap] = how === 'beat' ? [0.04, 0.3, 0.5] : [0.08, 0.7, 0.9];
  return parts.map((part, i) => {
    const next = parts[i + 1]?.[0].start - early;
    const over = part.at(-1).end + stays;
    // They stay until the next ones come, unless the voice rests for longer.
    const end = Math.min(until, next && next - part.at(-1).end < gap ? next : Math.min(over, next || until));
    return { text: joined(part), start: onPicture(Math.max(0, part[0].start - early)), end: onPicture(end) };
  }).filter((p) => p.end > p.start);
}

export default {
  id: 'editor',
  name: 'Video editor',
  gets: 'the scenes, the recorded lines and the length you asked for',
  gives: 'when every scene starts, how long it stays and how it begins',
  input: (project) => ({ wanted: project.setup?.seconds ?? null, quick: project.options.pace === 'quick' }),
  // edit: the cutting rules, or null for a video that has none. clips: how long the finished clips are.
  output: (project, { voices = [], edit = null, takes = [], clips = [] } = {}) => {
    if (!project.scenes.length) return null;
    const quick = project.options.pace === 'quick';
    const plain = { lead: AIR / 2, tail: AIR / 2, breath: 0, hold: 0, air: quick ? 0 : 60, close: 0, places: 'cut' };
    const shots = project.scenes.map((s, i) => ({ clip: clips[i] ?? s.durationSec, still: s.still === true, spoken: voices[i] ?? 0, rest: takes[i]?.rest, place: s.plan?.place, nudge: s.edit?.cut }));
    return cutOf(shots, edit ?? plain, { quick }).map((c, i) => ({ ...c, start: round(c.start), seconds: round(c.seconds), spoken: round(voices[i] ?? 0), clip: shots[i].clip, still: shots[i].still }));
  },
  check({ wanted }, rows) {
    const found = [];
    const late = rows.map((r, i) => (!r.still && r.spoken > r.clip + 0.05 ? i : -1)).filter((i) => i >= 0);
    if (late.length) found.push(fault(`The voice is longer than the clip in scene ${list(late.map((i) => String(i + 1)))}, so the picture would stand still at the end. Shorten the line, or make the scene longer.`, { at: late[0] }));
    const all = round(rows.reduce((n, r) => n + r.seconds, 0));
    if (wanted && rows.every((r) => r.spoken) && Math.abs(all - wanted) > Math.max(4, wanted * 0.25)) found.push(fault(`The video is ${all} seconds long, and you asked for about ${wanted}.`));
    return found;
  },
};
