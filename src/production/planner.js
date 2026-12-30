// Stage 3, the storyboard planner. Gives every line one scene with a defined start, one action and an end, in one of a few places.
// Gets the story with its lines. Gives scene.plan for every scene, see cleanPlan, and the words that the picture model reads.
import { cleanMove, cleanSize, framing, MOVES } from './camera.js';
import { looksBack } from './direction.js';
import { alike, areSeveral, bare, content, fault, howMany, howManyAre, isFaceless, isNamed, isShown, list, onlyPictured, plain, sentence, shared, whatIs, wordsIn } from './words.js';

// Too long is cut between two words: the picture AI reads what is left ("a sunny street ou").
const text = (v, max) => {
  const all = String(v ?? '').replace(/\s+/g, ' ').trim();
  return all.length > max ? all.slice(0, max + 1).replace(/\s+\S*$/, '').slice(0, max).replace(/[\s,;:(]+$/, '') : all;
};
const MOST = { who: 3, things: 4 };
// A plan as it comes from the writer or the page, with only what the app knows.
export function cleanPlan(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  return {
    job: text(raw.job, 20), tells: text(raw.tells, 400), say: text(raw.say, 60),
    place: text(raw.place, 60),
    who: (Array.isArray(raw.who) ? raw.who : []).map((w) => text(w, 60)).filter(Boolean).slice(0, MOST.who),
    things: (Array.isArray(raw.things) ? raw.things : []).map((t) => ({ what: text(t?.what, 160), where: text(t?.where, 160) })).filter((t) => t.what).slice(0, MOST.things),
    start: text(raw.start, 400), action: text(raw.action, 300), end: text(raw.end, 300),
    size: cleanSize(raw.size), camera: cleanMove(raw.camera), why: text(raw.why, 120), feeling: text(raw.feeling, 60), sound: text(raw.sound, 120),
    // The end of a memory. The year of the video does not count for its picture.
    ...(raw.today === true && { today: true }),
    ...(raw.sleeve && { sleeve: text(raw.sleeve, 60) }), // what the viewer wears at the wrist, see sleeveOf
  };
}
// The viewer is never seen, only their own hands are. In every scene another sleeve would be another person. So they wear the same as long as
// the story lasts, nothing in summer, and what a grown-up wears in a scene of today.
export const BARE = 'bare';
const SUMMER = /\b(summers?|beach|swim\w*|swimming|heat ?wave|july|august)\b/i;
const sleeveOf = (own, words, today) => text(own, 60) || (today ? 'the cuff of a grey knitted sweater' : SUMMER.test(words) ? BARE : 'the cuff of a dark red knitted sweater');

// What the writer has to say about a scene.
const sceneRules = ({ seconds, firstPerson, moves = Object.keys(MOVES) }) => `- "place": the name of one of the places.
- "who": the names of everybody who is seen, written exactly as in the list, two at most.${firstPerson ? ' The viewer is "I", is never seen and is never in this list.' : ''} Empty when nobody is seen.
- "things": every object that the scene needs, three at most, each with "what" it is and "where" it is. One or two of a kind, or a whole heap of them: the picture model can't count to three.
- "start": what the picture shows before anything moves: who is where, doing what, with which face. One or two sentences. Everything that moves later is already there to see.
- "action": the one movement that shows what the line says, in one sentence. One person or thing does one thing that fits into ${seconds} seconds. Only say what does happen.
- "end": one sentence about what looks different when the movement is over. It is a picture that stands still, so nobody begins something new in it.
- "size": "wide", "medium" or "close".
- "camera": ${moves.map((m) => `"${m}"`).join(', ')}. Most scenes stand still.
- "why": why the scene is this close or why the camera moves, in a few words.
- "feeling": what the face shows at the start, in one or two words.
- "sound": the one thing in the scene that makes a sound, and what it does, in two to six words. No speech, no music, and no humming, buzzing or static.`;

// What the example in the prompt shows. A small model likes to carry it over into its own storyboard.
const EXAMPLE = { place: 'the finish line', looks: 'a grassy hill with a white line across the path, two wooden posts and low orange evening light from the left', thing: 'a folded white ribbon' };
// brief: see writerBrief in modes.js. story: from the screenwriter, with its lines. careful: what went wrong in earlier videos, see record.js.
// year: when it happens, if that is known already.
export function boardPrompt({ story, brief, firstPerson, style, careful = [], year = null }) {
  const { what, seconds, remembers, wishes, direction } = brief;
  const known = [story.who, ...story.others].filter(Boolean);
  const backs = !direction || direction.moves.includes('pull back');
  const system = `You are the storyboard artist and the director of photography of short vertical ${what}. The story is finished. For every numbered line you plan one scene of about ${seconds} seconds. A picture model draws how the scene starts, and then a video model moves that picture. Both see one scene at a time and remember nothing.

${wishes.length ? `What this video needs:\n${wishes.join('\n')}\n\n` : ''}"places": where it happens, one or two for most stories and never more than three. Each has a short "name" such as "the finish line", and "looks": what it is, what lies around it, its colours, two or three things that stand in it, and where the light comes from.
"others": anybody else who is seen and is not in the list of characters, each with a "name" and with "looks". Leave it empty when there is nobody.

"scenes": exactly one for every line, in the same order.
${sceneRules({ seconds, firstPerson, moves: direction?.moves })}
${direction?.film.length ? `\nHow this kind of video is filmed:\n${direction.film.map((f) => `- ${f}`).join('\n')}\n` : ''}
What makes it one film:
- A scene starts where the scene before it ended. Whoever fell still lies there, what broke stays broken, and what somebody carries stays with them until they put it down.
- The first scene already shows the strangest thing of the story, large and in plain view${firstPerson ? '' : ', with somebody from the list of characters in it'}.
${firstPerson ? '' : '- The last scene shows somebody from that list too, and what is different for them now.\n'}${looksBack(story) ? `- Line ${story.lines.length} is about today, many years later. It has a place of its own, where the viewer is now, with its own light.\n` : remembers ? '- A line about today, many years later, has a place of its own, where the viewer is now, with its own light.\n' : ''}- Show what the line says, never people who only stand and talk.
${careful.map((c) => `- ${c}\n`).join('')}${firstPerson ? `- Everything is seen through the viewer's own eyes. Only their two hands can be seen, and only when they hold or touch something.\n` : ''}${year ? `- It happens in ${year}. That is "year", and everything fits it.\n` : remembers ? '- "year" is when it happens, and everything fits that year. If the story does not say it, choose one between 1988 and 2002.\n' : ''}- The style is ${style}. Do not name any other style.
- No readable words, no logos, no famous people, and nobody from existing films, shows or games.

Answer with JSON only, with every scene on one line. This is the start of a storyboard for another story, about a snail who comes too late to a race. Take its form, and nothing that is in it:
{"year": ${year ?? (remembers ? 1996 : null)}, "places": [{"name": "${EXAMPLE.place}", "looks": "${EXAMPLE.looks}"}], "others": [], "scenes": [
{"line": 1, "place": "${EXAMPLE.place}", "who": ["Otto"], "things": [{"what": "${EXAMPLE.thing}", "where": "on the grass behind Otto"}], "start": "Otto sits alone at the bottom of the empty hill and looks up with wide hopeful eyes.", "action": "Otto stretches his neck towards the top of the hill.", "end": "Otto leans forward, ready to go.", "size": "close", "camera": ${backs ? '"pull back", "why": "to show that nobody else is left"' : '"push in", "why": "to see how much he hopes"'}, "feeling": "hopeful", "sound": "soft wind"}]}`;
  const user = `The characters:\n${known.map((c) => `- ${c.name}: ${c.looks}`).join('\n') || '- nobody yet'}\n\nThe ${story.lines.length} lines:\n${story.lines.map((l, i) => `${i + 1}. ${l.text}`).join('\n')}\n\nWrite the storyboard with exactly ${story.lines.length} scenes, in the places where these lines happen.`;
  return { system, user };
}

// One scene planned again, after somebody saw what is wrong with it. The scenes around it stay, so it begins where the one before ended.
//   plans     all scenes as they are now, and i the number of the one to plan again
//   known     everybody and every place in the story: { people, places }, each with a name and looks
//   wrong     what is wrong with it, in whole sentences
export function againPrompt({ plans, i, known, wrong, brief, firstPerson, style }) {
  const { what, seconds, direction } = brief;
  const now = plans[i];
  const { job, tells, say, ...plan } = now;
  const [before, after] = [plans[i - 1], plans[i + 1]];
  const system = `You are the storyboard artist and the director of photography of short vertical ${what}. One finished scene of about ${seconds} seconds came out wrong, and you plan it again. A picture model draws how the scene starts, and then a video model moves that picture. Both see only this scene.

${sceneRules({ seconds, firstPerson, moves: direction?.moves })}

- It still shows what its line says, with the same people in the same place, unless they are what is wrong.
- It has to be easier to draw and to film than before: fewer things, one clear movement, nobody hidden behind somebody else.
- It starts where the scene before it ended.
- Write what is right, never what was wrong and never what is not there.
- The style is ${style}. Do not name any other style.

Answer with JSON only, in exactly the form of the scene you get.`;
  const user = `The people:\n${known.people.map((c) => `- ${c.name}: ${c.looks}`).join('\n') || '- nobody'}\n\nThe places:\n${known.places.map((c) => `- ${c.name}: ${c.looks}`).join('\n') || `- ${now.place}`}\n${before ? `\nThe scene before is in ${before.place || 'the same place'} and ends like this: ${sentence(before.end || before.action)}` : ''}${after ? `\nThe scene after is in ${after.place || 'the same place'} and starts like this: ${sentence(after.start)}` : ''}\n\nThe line of the scene: ${tells}\n\nThe scene that came out wrong:\n${JSON.stringify(plan)}\n\nWhat is wrong with it: ${wrong}\n\nWrite the scene again.`;
  return { system, user, max_tokens: 420 };
}
// data: what the writer answered, already read as JSON. What it left out stays as it was. Null when there is no scene in it.
export function readAgain(data, { plans, i, known }) {
  const raw = Array.isArray(data?.scenes) ? data.scenes[0] : data;
  if (!raw || typeof raw !== 'object' || !(raw.start || raw.action)) return null;
  const now = plans[i];
  const next = cleanPlan({ ...now, ...raw, job: now.job, tells: now.tells, say: now.say });
  const people = known.people.map((p) => p.name);
  return { ...next, things: next.things.filter((t) => paintable(t, known.people)), place: called(next.place, known.places.map((p) => p.name)) ?? now.place, who: Array.isArray(raw.who) ? [...new Set(next.who.map((w) => called(w, people)).filter(Boolean))] : now.who };
}

// The name of somebody as it is written in the list, for "Otto the snail" or "broom man". Of two names in it the longer one counts:
// "Strawberry Carl on the wall" is not Carl.
function called(name, names) {
  const wanted = plain(name);
  if (!wanted) return null;
  const own = (n) => plain(n).replace(/^(the|my|a|an) /, '');
  const has = (text, part) => ` ${text} `.includes(` ${part} `);
  return names.find((n) => plain(n) === wanted) ?? names.filter((n) => has(wanted, own(n))).sort((x, y) => y.length - x.length)[0] ?? names.find((n) => has(own(n), own(wanted))) ?? null;
}

// A small model likes to give its own place the name from the example, such as "the finish line" to a dock, and then the picture would show
// a finish line. The first words about the place are a better name: "a small wooden dock, grey wood" is "the small wooden dock".
const RACE = /\b(finish line|races?|runners?)\b/i;
function ownNames(data, story) {
  const place = Array.isArray(data?.places) && data.places.find((p) => plain(p?.name) === EXAMPLE.place);
  if (!place || RACE.test([story.title, ...story.lines.map((l) => l.text)].join(' '))) return data;
  const name = wordsIn(whatIs(place.looks)).slice(-3).join(' ').toLowerCase();
  return name ? JSON.parse(JSON.stringify(data).replaceAll(new RegExp(EXAMPLE.place, 'gi'), `the ${name}`)) : data;
}

// Nobody can paint a smell, and a face is described on its own. "The smell of salt" is one, "a music box" is not.
const UNSEEN = /^(smells?|scents?|odou?rs?|sounds?|noises?|voices?|silence|hum(ming)?|music|melod(y|ies)|songs?|echo(es)?|laughter|whispers?|feelings?|memor(y|ies)|warmth|atmosphere|mood|darkness|emptiness|nothing|expressions?|smiles?|frowns?|gaze|look)$/i;
const WORN = /\b(worn|wear(s|ing)|on (his|her|their|its|.+['’]s?) (body|shoulders?|head|feet|chest|torso))\b/i;
// An object for the picture. What somebody always wears belongs to them, see their looks: as an object it would seem to get lost in
// the next scene.
function paintable({ what, where }, people) {
  if (UNSEEN.test(wordsIn(what.split(/ (?:of|from|with|in|on|at) /i)[0]).at(-1) ?? '')) return false;
  const bareThing = what.replace(/\b(worn|wearing)\b/gi, '');
  return !people.some((p) => (WORN.test(`${what} ${where}`) || plain(where) === `on ${plain(p.name)}`) && shared(bareThing, p.looks).length >= content(bareThing).size);
}

const NOW = /\b(today|nowadays|these days|to this day|years later)\b|\b(is|are)\b.{0,30}\bnow\b/i;
// answer: what the writer said, already read as JSON. Gives { year, places, others, plans }, or null when it can't be used.
export function readBoard(answer, story, { firstPerson = false } = {}) {
  const data = ownNames(answer, story);
  const raw = (Array.isArray(data?.scenes) ? data.scenes : []).filter((s) => s && typeof s === 'object');
  const { lines } = story;
  const numbered = raw.some((s) => Number(s.line) > 0);
  const rows = lines.map((_, i) => (numbered ? raw.find((s) => Number(s.line) === i + 1) : raw[i]));
  if (rows.filter(Boolean).length < lines.length * 0.6) return null;
  // A small model may describe one place again for every scene in it. The first time counts, or it would be painted several times.
  const somebody = (all) => (Array.isArray(all) ? all : []).map((p) => ({ name: text(p?.name, 60), looks: text(p?.looks, 300).replace(/[.\s]+$/, '') })).filter((p, i, list) => p.name && p.looks && list.findIndex((q) => plain(q.name) === plain(p.name)) === i);
  // Every one of them is painted once. Those that no scene uses don't count.
  const used = (all, most, isIn) => { const seen = all.filter((p) => rows.some((r) => r && isIn(r, p))); return (seen.length ? seen : all).slice(0, most); };
  const places = used(somebody(data.places), 6, (r, p) => called(text(r.place, 60), [p.name]));
  const known = [story.who, ...story.others].filter(Boolean);
  // "Otto the snail" is Otto once more, unless he looks like somebody else. "Strawberry Carl" of ice cream is not the Carl of snow, however
  // much they look alike: what his name has more is something that only he is made of.
  const isKnown = (o) => {
    const k = known.find((p) => p.name === called(o.name, known.map((p) => p.name)));
    if (!k || plain(k.name) === plain(o.name) || Math.min(howMany(k.looks), howMany(o.looks)) < 5) return !!k;
    const his = !plain(o.name).startsWith(plain(bare(k.name))) && [...content(o.name)].some((w) => !content(k.name).has(w) && content(o.looks).has(w) && !content(k.looks).has(w));
    return !his && alike(k.looks, o.looks) > 0.4;
  };
  const others = used(somebody(data.others).filter((o) => !isKnown(o) && !(firstPerson && /^(i|me|the viewer|viewer)$/i.test(o.name))), 5, (r, p) => [...(Array.isArray(r.who) ? r.who : []), r.start].some((t) => called(text(t, 400), [p.name])));
  const names = [...known, ...others].map((p) => p.name);
  // Whoever a line names, or else the one whom the story is about.
  const meant = (line) => { const named = names.filter((n) => shared(n, line).length).slice(0, 2); return named.length || !/\b(he|she|him|her|his|hers)\b/i.test(line) ? named : names.slice(0, story.who ? 1 : 0); };
  // Whoever the words of a picture name is in it, also when the list of the scene is empty. "Otto's empty chair" is only a chair.
  const seenIn = (start) => names.filter((n) => isShown(n, start) && isNamed(bare(n), start, names.map(bare))).slice(0, 2);
  let place = places[0]?.name ?? '';
  const plans = rows.map((row, i) => {
    const plan = cleanPlan({ ...row, job: lines[i].job, tells: lines[i].text, say: lines[i].say });
    plan.things = plan.things.filter((t) => paintable(t, [...known, ...others]));
    // A scene that got lost shows what the line says, in the same place as the one before.
    if (!row) plan.start = lines[i].text;
    if (!Array.isArray(row?.who)) plan.who = meant(lines[i].text);
    else if (!plan.who.length) plan.who = seenIn(plan.start);
    place = called(plan.place, places.map((p) => p.name)) ?? place;
    // Somebody in a photograph is not there, also when the writer put them on the list.
    return { ...plan, place, who: [...new Set(plan.who.map((w) => called(w, names)).filter((w) => w && !onlyPictured(w, plan.start)))].slice(0, MOST.who) };
  });
  // A memory may also end back then. Then its last scene says so.
  if ((looksBack(story) || NOW.test(lines.at(-1).text)) && rows.at(-1)?.today !== false) plans.at(-1).today = true;
  if (firstPerson) {
    const words = [...lines.map((l) => l.text), ...places.map((p) => p.looks)].join(' ');
    plans.forEach((p, i) => { p.sleeve = sleeveOf(rows[i]?.sleeve ?? (p.today ? '' : data.sleeve), words, p.today); });
  }
  return { year: Number(data.year) || null, places, others, plans };
}

// A memory ends today. Where its last scene is still in a place from back then, that one would be copied into it. So what stands in the
// scene makes a place of its own. A place that only scenes of today have seen is one of today already.
export function endToday(board) {
  const last = board.plans.at(-1);
  if (board.plans.length < 3 || !board.plans.slice(0, -1).some((p) => p.place === last.place && !p.today)) return board;
  const looks = text([last.things.map((t) => `${t.what} ${t.where}`).join(', '), !last.who.length && last.start.replace(/[.\s]+$/, '')].filter(Boolean).join('. '), 300);
  if (howMany(looks) < 6) return board;
  const name = 'the place today';
  return { ...board, places: [...board.places, { name, looks }], plans: board.plans.map((p) => (p === last ? { ...p, place: name } : p)) };
}

// More than the ones who are named may be there: a crowd, or all the cats of somebody.
export const MANY = /\b(crowds?|audience|queue|people|others|everybody|strangers|guests|neighbou?rs|customers|passengers|visitors|children|kids|boys|girls|men|women|animals|cats|kittens|dogs|puppies|birds|pigeons|geese|ducks|chickens|hens|mice|rats|rabbits|sheep|cows|pigs|horses|goats|bees|ants|frogs|fish|penguins|snails|toys|dolls|robots)\b/i;
// An object of a scene in a sentence of its own, or "" when the words of the picture name it already. One that they name without saying how it
// looks is the same one: "The small lantern is in his hand." After "He holds a lantern", a second "a lantern" would be a second lantern.
const OTHERS = /^(another|a second|some|more|many|several|a few|a couple|two|three|four|five|six|seven|eight|nine|ten|dozens)\b/i;
function alsoThere({ what, where }, start) {
  const words = content(what);
  const said = shared(what, start);
  const full = sentence(`${what} ${where}`);
  // Beside a suitcase that somebody carries, "two suitcases" are others. With "a bottle in each paw" both of them are there already.
  const [, others] = OTHERS.exec(what) ?? [];
  if (others && !isNamed(others, start) && !/\b(each|both|pair)\b/i.test(start)) return full;
  if (isNamed(bare(what), start) || said.length >= 2 || (words.size && said.length === words.size)) return '';
  if (!shared(wordsIn(whatIs(what)).at(-1) ?? what, start).length) return full;
  const it = what.replace(/^(an?|the) /i, '');
  return where && sentence(`${/^(my|his|her|its|their|your)\b|^\S+['’]s? /i.test(it) ? it : `the ${it}`} ${howManyAre(`the ${it}`) ? 'are' : 'is'} ${where}`);
}

// "A second vase" is the second one of the story. The picture AI sees this scene alone, and paints two. So the number goes, unless there
// is another one of them in the same scene.
const NUMBERED = '\\b(?:(?:a|the) (?:second|third|fourth|fifth|next)|another|one more) ';
// Up to four words that say what kind of thing it is, and no new thing: "a belt runs across the vase" is no other vase.
const ITS_KIND = '(?:(?!(?:the|an?|of|on|in|at|to|with|and|or|across|over|under|beside|behind|into|from|by|his|her|its|their|my|it|is|are|that|stands?|sits?|lies?|holds?|runs?|hangs?|goes|falls?|looks?)\\b)[\\p{L}-]+ ){0,4}';
const ANOTHER_ONE = `\\b(?:an?|one|first|other|two|three|four|five|six|some|more|many|several) ${ITS_KIND}`;
function byItself({ start, things }) {
  let words = start;
  const alone = things.map(({ what, where }, i) => {
    const noun = wordsIn(whatIs(what)).at(-1);
    if (!noun || !new RegExp(`^${NUMBERED}`, 'i').test(what)) return { what, where };
    const it = new RegExp(`${NUMBERED}(?=${ITS_KIND}${noun}\\b)`, 'giu');
    const rest = [words.replace(it, ''), ...things.filter((_, k) => k !== i).map((t) => t.what)].join('. ');
    if (new RegExp(`${ANOTHER_ONE}${noun}s?\\b`, 'iu').test(rest)) return { what, where };
    const one = (text) => text.replace(it, (all, at, whole) => `${/^[A-Z]/.test(all) ? 'A' : 'a'}${/^[aeiou]/i.test(whole.slice(at + all.length)) ? 'n' : ''} `);
    words = one(words);
    return { what: one(what), where };
  });
  return { start: words, things: alone };
}

// Through the viewer's own eyes everything is in front of them. Told so, the picture AI painted a phone at the very front, and once more on
// its table at the back. Where a hand reaches for it, or somebody stands there, the words are right.
const BEFORE_ME = /,? (?:right |directly |just )?in front of me(?: at (?:the height of my eyes|eye level))?(?=[ ,.;]|$)/gi;
const FIRST_BEFORE_ME = /(^|[.!?]\s+)(?:right |directly |just )?in front of me(?: at (?:the height of my eyes|eye level))?,?\s+(\p{L})/giu;
const MY_HAND = /\bmy\b[^.]*\b(hands?|fingers?|fists?|palms?|feet|foot|arms?|knees?)\b/i;
const seenByMe = (plan) => {
  if (plan.who.length || MY_HAND.test(plan.start)) return plan;
  const clean = (text) => text.replace(FIRST_BEFORE_ME, (_, before, letter) => before + letter.toUpperCase()).replace(BEFORE_ME, '');
  return { ...plan, start: clean(plan.start), things: plan.things.map((t) => ({ ...t, where: clean(t.where) })) };
};

// Boots that "stand on the mat beside the door" are worn, for the picture AI: somebody's legs grew out of every pair, also when it read that
// nobody is there. Boots that lie there empty stayed empty.
const LEFT_THERE = /\b(shoes|boots|sneakers|slippers|sandals|trainers) (?:(?:still|always) )?(stands?|sits?|waits?|(?:are|is)(?= (?:standing|sitting|waiting|on|in|at|by|beside|next|near|under|behind)\b))(?: (?:standing|sitting|waiting))?(?= [^.]*\b(mat|\w*doors?|rack|shel(?:f|ves)|porch|closet|wardrobe|corner|bench|dock|shore|fireplace|radiator|hallway)\b)/gi;
const SOMEBODY_IN = /\b(wear(s|ing)?|legs?|feet|foot|ankles|trousers|jeans|socks?|man|woman|men|women|boys?|girls?|child|children|kids?|somebody|someone|who|whose)\b/i;
const unworn = (plan) => (plan.who.length || SOMEBODY_IN.test(plan.start) ? plan
  : { ...plan, start: plan.start.replace(LEFT_THERE, (_, shoes, verb) => `${shoes} ${/s$/i.test(verb) ? 'lies' : 'lie'} empty`) });

// What the picture model reads about a scene. Who everybody is and how the place looks is added when the picture is made, so that it
// is the same in every scene, see assets.js.
export function pictureOf(plan, { captions = true, firstPerson = false } = {}) {
  const who = list(plan.who);
  const more = areSeveral(plan.who);
  const seen = byItself(unworn(firstPerson ? seenByMe(plan) : plan));
  const start = sentence(seen.start);
  const things = seen.things.map((t) => alsoThere(t, start)).filter(Boolean);
  // The picture AI turns somebody round who is seen from behind when it reads how the face looks.
  const faceless = plan.who.length && isFaceless(plan.who, start);
  return [
    start, ...things,
    MANY.test([start, ...things].join(' ')) ? plan.who.filter((w) => !howManyAre(w)).map((w) => `There is only one ${bare(w)}.`).join(' ')
      : plan.who.length ? `Only ${who} ${more ? 'are' : 'is'} in the picture, and nobody else.` : firstPerson ? '' : 'Nobody is in the picture.',
    plan.feeling && plan.who.length && !faceless && sentence(`the ${howManyAre(plan.who[0]) ? 'faces' : 'face'} ${plan.who.length > 1 ? `of ${plan.who[0]} ` : ''}${howManyAre(plan.who[0]) ? 'show' : 'shows'}: ${plan.feeling}`),
    plan.place && `The place is ${plan.place}.`,
    framing(plan),
    captions && plan.who.length && plan.size !== 'wide' && `The ${faceless ? 'head' : 'face'}${more ? 's are' : ' is'} in the upper half of the picture.`,
  ].filter(Boolean).join(' ').slice(0, 900);
}

const ANYBODY = /\b(they|them|their|both|together|each other|he|him|his|she|her|hers|two|everybody)\b/i;

export default {
  id: 'planner',
  name: 'Storyboard planner',
  gets: 'the finished lines and the characters',
  gives: 'for every scene a start, one action, an end, who is there, and where every object is',
  input: (project) => ({ lines: project.scenes.map((s) => s.narration.trim() || s.plan?.tells || ''), back: looksBack(project.story) && project.scenes.at(-1)?.plan?.today === true }),
  output: (project) => (project.scenes.length && project.scenes.every((s) => s.plan) ? project.scenes.map((s) => s.plan) : null),
  // back: whether the last line is about today and everything before it about another time.
  check({ lines, places = [], people = [], back = false }, plans) {
    const found = [];
    const last = plans.at(-1);
    if (back && plans.length > 2 && last.place && plans.slice(0, -1).some((p) => p.place === last.place && !p.today)) found.push(fault(`Line ${plans.length} is about today, but its scene is still in "${last.place}" from back then. Give it a place of its own, where the viewer is now.`, { at: plans.length - 1 }));
    // People stay for somebody and not for a room, and an ending is what has become of somebody.
    if (people.length && plans.length > 2) {
      if (!plans[0].who.length) found.push(fault(`Nobody is in the first scene. Show ${people[0]} at once, in the strangest moment of the story.`, { at: 0 }));
      if (!plans.at(-1).who.length) found.push(fault(`Nobody is in the last scene. Show ${people[0]} there, and what is different now.`, { at: plans.length - 1 }));
    }
    const copied = places.find((p) => alike(p.looks, EXAMPLE.looks) > 0.7 && !shared(p.name, lines.join(' ')).length);
    if (copied) found.push(fault(`The place "${copied.name}" is from the example and not from this story. Say where these lines happen, and how it looks there.`, { at: Math.max(0, plans.findIndex((p) => p.place === copied.name)) }));
    plans.forEach((p, i) => {
      const missing = [['start', p.start], ['action', p.action], ['end', p.end]].filter(([, t]) => howMany(t) < 3).map(([name]) => `"${name}"`);
      if (missing.length) found.push(fault(`Scene ${i + 1} has no ${list(missing)}. Every scene needs a start, one action and an end.`, { at: i }));
      if (!p.place) found.push(fault(`Scene ${i + 1} does not say where it is.`, { at: i }));
      if (!p.who.length && !p.things.length) found.push(fault(`Nobody and nothing is named in scene ${i + 1}. Say who or what we see.`, { at: i }));
      // The picture shows the start, so somebody who only comes up in the action has no place in it.
      const lost = p.who.length > 1 && !ANYBODY.test(p.start) ? p.who.filter((w) => !shared(w, p.start).length) : [];
      if (lost.length) found.push(fault(`Scene ${i + 1} does not say where ${list(lost)} ${lost.length > 1 ? 'are' : 'is'} when it starts. Everybody in a scene is there from its beginning.`, { at: i }));
      for (const t of p.things) if (!t.where) found.push(fault(`Scene ${i + 1} does not say where "${t.what}" is.`, { at: i }));
      if (howMany(p.end) > 3 && alike(p.start, p.end) > 0.9 && howMany(p.start) < howMany(p.end) * 1.5) found.push(fault(`Scene ${i + 1} ends exactly as it starts, so nothing happens in it.`, { at: i }));
    });
    // One picture may show what its line doesn't say. When it happens often, the scenes don't belong to their lines.
    const other = plans.map((p, i) => i).filter((i) => howMany(lines[i]) > 4 && !shared(lines[i], [plans[i].start, plans[i].action, plans[i].end, ...plans[i].who, ...plans[i].things.map((t) => t.what)].join(' ')).length);
    if (other.length > plans.length / 3) found.push(fault(`Scenes ${list(other.map((i) => String(i + 1)))} show something else than their lines say. Every scene shows what its own line tells.`, { at: other[0] }));
    const repeats = plans.map((p, i) => i).filter((i) => i && plans.slice(0, i).some((b) => howMany(b.start) > 5 && alike(b.start, plans[i].start) > 0.9 && alike(b.action, plans[i].action) > 0.9));
    for (const i of repeats) found.push(fault(`Scene ${i + 1} shows the same as an earlier scene. Every scene has to show the next thing that happens.`, { at: i }));
    return found;
  },
};
