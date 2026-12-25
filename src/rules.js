// The rules every "In this town" episode is held to, from town/settings.json. They look at the plan only: what is said,
// how long it lasts and how it is filmed. Faults in the pictures are found by public/film/check.js, faults in the sound by src/mix.js.
import { wordsOf } from '../public/film/timing.js';

// Sentences that sound like a machine wrote them. People stop watching at these.
const WORN_OUT =
  /\b(little did (we|i|they|he|she) know|chaos ensued|but that'?s not all|you won'?t believe|plot twist|buckle up|things (took|take) a turn|all hell broke loose|in a world where|and that'?s when (it|things) (got|went)|needless to say|to say the least|as if that wasn'?t enough|let'?s just say|spoiler alert)\b/i;

const between = (value, { least, most }) => (value < least ? -1 : value > most ? 1 : 0);
// The number of words is a rough aim: nobody should stretch a good story for two more words.
const roughly = ({ least, most }) => ({ least: Math.floor(least * 0.97), most: Math.ceil(most * 1.03) });

// plan: a recorded plan (with words, from and to), or one that is only written (then only the text is checked).
// A plan with "test": true may be as short as it likes.
export function checkRules(plan, settings) {
  const found = [];
  const say = (kind, text, shot = 0, at = 0) => found.push({ shot, at, kind, text });
  const { shots } = plan;
  const cuts = shots.filter((s) => !s.continues).length; // a line that goes on in the same take is not another shot
  const text = shots
    .map((s) => s.says || '')
    .join(' ')
    .trim();
  const count = wordsOf(text).length;
  const recorded = shots.every((s) => s.to !== undefined);

  if (!/^["“]?in this town\b/i.test(text)) say('opening', 'the first words have to be "In this town..."');
  for (const [i, s] of shots.entries()) {
    const worn = WORN_OUT.exec(s.says || '');
    if (worn) say('worn-out words', `"${worn[0]}" is something every video says. Say what happens instead.`, i + 1, s.from ?? 0);
  }
  if (recorded) {
    const first = plan.words?.[0];
    if (first && first.start > settings.hookWithin) say('hook', `the first word comes after ${first.start.toFixed(1)} seconds`);
    shots.forEach((s, i) => {
      const mine = (plan.words || []).filter((w) => w.shot === i);
      const quiet = s.to - (mine.at(-1)?.end ?? s.from);
      if (quiet > 2.4) say('slow', `${quiet.toFixed(1)} seconds without a word`, i + 1, s.to - quiet);
    });
  }
  if (plan.test) return found;

  if (between(count, roughly(settings.words))) say('words', `${count} words; ${settings.words.least} to ${settings.words.most} is the aim`);
  if (between(cuts, settings.shots)) say('shots', `${cuts} shots; ${settings.shots.least} to ${settings.shots.most} is the aim`);
  if (recorded) {
    const long = shots.at(-1).to;
    if (between(Math.round(long), settings.length))
      say('length', `${long.toFixed(1)} seconds; ${settings.length.least} to ${settings.length.most} is the aim`);
  }
  // The writer says which shots are the jokes and which one is the twist, so that nobody forgets to have them.
  const jokes = plan.jokes || [];
  if (between(jokes.length, settings.jokes))
    say('jokes', `${jokes.length} jokes are marked; ${settings.jokes.least} to ${settings.jokes.most} is the aim`);
  const twists = [plan.twist ?? []].flat();
  if (twists.length < settings.twists) say('twist', 'no shot is marked as the twist');
  else if (Math.max(...twists) < shots.length * 0.6)
    say('twist', 'the twist comes too early; the last part has nothing left to give away', Math.max(...twists));
  const holes = [0, ...jokes, shots.length].sort((a, b) => a - b);
  for (let i = 1; i < holes.length; i += 1)
    if (jokes.length && holes[i] - holes[i - 1] > shots.length / 2.4)
      say(
        'jokes',
        `nothing funny is marked between shot ${holes[i - 1] || 1} and shot ${holes[i]}`,
        holes[i - 1] || 1,
        shots[holes[i - 1]]?.from ?? 0,
      );
  const moods = new Set(shots.map((s) => s.mood || 'day'));
  if (moods.size < 2 && moods.has('day')) say('light', 'every shot has the same light; give the story another time of day or some weather');
  shots.forEach((s, i) => {
    const alone = (s.people || []).length + (s.animals || []).length + (s.things || []).length < 2 && !s.crowds?.length && !s.cars?.length;
    if (alone && ['wide', 'vast', 'full'].includes(s.camera?.size))
      say('empty', 'a wide picture with one person in it; put some life in the background', i + 1, s.from ?? 0);
  });
  return found;
}
