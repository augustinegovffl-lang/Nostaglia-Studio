// Turns an idea into shots, with the Gemma 3 model that is already on this Mac or with Claude when somebody chose that.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localEnv, pythonPath, writerModelDir } from './local.js';
import { newSeed } from './comfy.js';
import { cleanYear, isShort, LIMITS, LOOKS, sanitizeScenes, styleWords } from './storyboard.js';
import { cleanCast, WORDS } from '../public/stage-words.js';
import { content, root, unnamed, whatIs, wordsIn } from './production/words.js';
import { READY_PLANS, readyPlan, readyWriter } from './production/ready.js';
import { bestOf, checkListener, listenerPrompt, readListener } from './production/screenwriter.js';
import { READY, readyScenes } from './ready-stories.js';
import { claudeFor, claudeWrites } from './claude.js';
import { nameIn } from './library.js';
import { isScenes, sceneWriterPrompt } from './direct.js';
import { broughtBy, heroWriterPrompt, inTakes } from './nostalgia.js';
import { arcFor } from './arc.js';
import { again, checkLines, checkShots } from './story-check.js';
import { hears, linesPrompt, readTones, STAR, storyPrompt, ruleOf, tonePrompt } from './stories.js';
import { blockEnd, readJson } from './answers.js';
import { planAgain, planVideo } from './production/produce.js';
import { openingPrompt, readOpenings } from './story/index.js';
import { wouldWatch } from './inspect/exam.js';
import { SURE } from './inspect/score.js';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'write_shots.py');

// What the oldest kind of video, a memory, is told. A mode brings its own, see writerBrief in modes.js.
const MEMORY = { what: 'nostalgia videos', remembers: true, seconds: LIMITS.maxDuration, words: Math.floor(LIMITS.maxDuration * 2.2), silent: false, voice: '', wishes: [] };

export function writerPrompt({ idea, count, firstPerson, year, look = 'film', brief = MEMORY }) {
  const { what, remembers, seconds, words, silent, voice, wishes } = brief;
  const own = brief !== MEMORY;
  const system = `You write short vertical ${what}. A video is a row of separate ${seconds} second AI clips. For each clip, a picture model first makes the opening picture, then a video model makes it move.

${wishes.length ? `What this video needs. This counts more than your own ideas, but the idea counts more than this:\n${wishes.join('\n')}\n\n` : ''}Rules for "year":
- ${year ? `It is ${year}.` : !remembers ? 'The year it happens, if the idea names one. Otherwise null.' : 'The year the memory happens. If the idea gives no year or age to work it out from, choose one between 1988 and 2002 that suits it.'} Every object, piece of clothing and piece of furniture must fit that year.

Rules for "picture":
- Show ${remembers ? "the memory's" : "the shot's"} main activity happening right now, with the objects it needs in plain view and in use. For ${remembers ? 'a memory' : 'a scene'} of playing a video game, that is the switched-on television, the console and the controllers in people's hands. Never show people just sitting there.
- Two or three plain sentences about one frozen moment: the place, the objects, the light, and who is where.
- The picture model sees one shot at a time and remembers nothing, so describe the place and people in full every time.
- Describe every period object by how it looks, because the picture model draws modern ones otherwise: "a bulky tube television with a small curved screen", not "a TV". Avoid vague words like "${remembers ? 'nostalgic' : 'beautiful'}".
- No readable words, logos or brand names. No famous people. Use original characters and designs, never ones from existing films, shows or games.
${firstPerson ? "- Everything is seen through the viewer's own eyes. In each shot, either the viewer's two hands hold or touch one named object in the lower middle of the picture, or leave the viewer's hands out completely. Never mention the viewer's legs or feet. Never show the viewer's face or body from outside." : '- The camera watches the scene from close by, like a film.'}
${LOOKS[look].drawn ? `- The style is ${styleWords(look)}. Do not describe any other style.` : ''}

Rules for "motion":
- One or two sentences with one small, simple movement that fits in ${seconds} seconds, then the natural sounds. No speech and no cuts.

Rules for "line" (the narration):
${silent ? `- Always leave it empty. Nobody speaks and there are no words on the screen, so the pictures alone tell the story, one step at a time.` : own ? `- At most ${words} words.${voice ? ` How it sounds: ${voice}` : ''}
- Read in order, the lines tell one small story, and each follows from the one before it.` : `- At most ${words} words, spoken by an adult remembering. Plain, specific and honest, never like an advert.
- Read in order, the lines tell one small story: a first line that makes people stop scrolling, a turn near the end, and a quiet last line.`}

Rules for "same":
- One or two sentences on what must look identical in every shot: the main people's age, hair and clothing, or the main object. Leave it empty if nothing repeats.

Answer with JSON only, in exactly this form:
{"title": "...", "year": ${remembers ? 1996 : null}, "same": "...", "shots": [{"title": "...", "picture": "...", "motion": "...", "line": "..."}]}`;
  return { system, user: `Write exactly ${count} shots for this idea:\n${idea}` };
}

const slug = (v) => String(v ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 31);

// In a long answer the model sometimes closes a bracket too many or too few. Then every
// shot is read on its own, so one slip does not cost the whole story.
function rescue(answer) {
  const block = (at) => (at < 0 || blockEnd(answer, at) < 0 ? null : readJson(answer.slice(at, blockEnd(answer, at))));
  const list = answer.search(/"shots"\s*:/);
  if (list < 0) return null;
  const data = { shots: [] };
  for (const key of ['title', 'same', 'narrator']) data[key] = readJson(answer.match(new RegExp(`"${key}"\\s*:\\s*("(?:[^"\\\\]|\\\\.)*")`))?.[1] || 'null') ?? undefined;
  const cast = answer.search(/"cast"\s*:\s*\{/);
  data.cast = cast < 0 ? null : block(answer.indexOf('{', cast));
  for (const start of answer.slice(list).matchAll(/\{\s*"(?:line|title|picture|set)"\s*:/g)) {
    const shot = block(list + start.index);
    if (shot) data.shots.push(shot);
  }
  return data;
}

// The model likes to dress everybody the same, and to make faces yellow.
const TOPS = ['#e8413c', '#f2b632', '#2f8fe0', '#e35aa0', '#7a3fc4', '#28b07a', '#ff8a3c', '#f7f7f2'];
const LEGS = ['#34406b', '#6b4a35', '#54505e', '#2f6b5c'];
const SKINS = ['#ffdcb8', '#f3c9a2', '#eab38c', '#d99a6c', '#a86b43', '#75462c'];
const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const apart = (a, b) => Math.hypot(...parts(a).map((v, i) => v - parts(b)[i]));
export function tellApart(cast) {
  const worn = [cast.narrator?.topColour].filter(Boolean);
  Object.entries(cast).forEach(([who, look], n) => {
    if (who === 'narrator') return;
    look.skin = SKINS.reduce((best, s) => (apart(s, look.skin) < apart(best, look.skin) ? s : best));
    if (worn.some((c) => apart(c, look.topColour) < 60) || apart(look.topColour, look.legs) < 40) look.topColour = TOPS.find((c) => worn.every((w) => apart(c, w) >= 60)) || TOPS[n % TOPS.length];
    if (apart(look.topColour, look.legs) < 40) look.legs = LEGS.find((c) => apart(c, look.topColour) >= 40);
    worn.push(look.topColour);
  });
  return cast;
}

// The big moment a line asks for.
const MOMENT_WORDS = [
  ['door', /\b(open\w*|clos\w+|slam\w*|shut) the door\b/i],
  ['six-seven', /\bsix[ ,-]*seven\b|\b67\b/i],
  ['wall', /\bthrough (a|the|two|three|every) (\w+ )?(wall|door|fence|window)s?\b/i],
  ['rain', /\b(rained|raining|rains|pours|poured|everywhere)\b/i],
  ['launch', /\b(explod\w*|blew up|blows up|into the (sky|air|clouds)|to the moon|flew (away|off))\b/i],
  ['chase', /\b(chas\w+|ran after|runs? after|ran away|runs? away|got away)\b|^(then )?(through|down|past|across) (a|the|my)\b/i],
  ['grab', /\b(stole|steals?|snatch\w*|grabbed|took) (my|the|his|her|a)\b/i],
  ['dive', /\b(dived?|dove|tackl\w+|jumped on|caught)\b/i],
  ['crash', /\b(crash\w*|fell|falls|lands|landed|dropped)\b/i],
  ['appear', /\bappear(s|ed)?\b|\bpop(s|ped) (up|out)\b/i],
  ['stare', /\b(did not care|didn't care|said nothing|didn't blink|did not blink|stared|stares)\b/i],
];
const ANIMALS = ['rabbit', 'goose', 'pigeon', 'dog', 'cat', 'snail'];
function momentOf(shot, actors, props) {
  const animal = props.some((p) => ANIMALS.includes(p));
  const told = String(shot.line ?? '').replace(/["“][^"”]*["”]/g, (said) => (/six/i.test(said) ? said : ''));
  // Some need an animal, and some need somebody they happen to.
  const fits = (m) => WORDS.moment.includes(m) && !(['grab', 'dive', 'appear'].includes(m) && !animal) && !(['crash', 'launch', 'door'].includes(m) && !actors.length);
  // What the line says counts more than what the model picked.
  const moment = [...MOMENT_WORDS.filter(([, words]) => words.test(told)).map(([m]) => m), shot.moment].find(fits);
  if (['chase', 'wall'].includes(moment) && !actors.length) actors.push({ who: 'narrator', do: 'run', face: 'scared' });
  return moment;
}

// The model sometimes puts a thing to hold among the props or an animal among the people, or leaves a scene empty.
function tidyStage(shot) {
  const named = (Array.isArray(shot.actors) ? shot.actors : []).map((a) => ({ ...a, who: slug(a?.who) })).filter((a) => a.who);
  // An animal is a thing on the stage, not somebody with clothes and hair.
  const actors = named.filter((a) => !WORDS.prop.includes(a.who));
  const animals = named.filter((a) => WORDS.prop.includes(a.who)).map((a) => a.who);
  const listed = Array.isArray(shot.props) ? shot.props : [];
  // What the line names has to be there to see.
  const spoken = String(shot.line ?? '').toLowerCase().match(/[a-z]+/g) || [];
  const mentioned = WORDS.prop.filter((p) => spoken.includes(p) || spoken.includes(p === 'goose' ? 'geese' : `${p}s`));
  const props = [...listed, ...[...new Set([...animals, ...mentioned])].filter((p) => !listed.includes(p))];
  const crowd = shot.crowd && typeof shot.crowd === 'object' ? shot.crowd : { count: Number(shot.crowd) || 0, do: actors[0]?.do, face: actors[0]?.face };
  const thing = props.find((p) => WORDS.hold.includes(p) && !WORDS.prop.includes(p));
  if (thing && actors.length && !actors.some((a) => a.hold)) actors[0].hold = thing;
  // The town from above only shows big crowds. Anybody else would be a dot.
  if (shot.set === 'town' && (props.length || !(crowd.count >= 12))) Object.assign(shot, { set: 'street', camera: shot.camera === 'wide' && !(crowd.count > 4) ? 'medium' : shot.camera });
  if (!actors.length && !(crowd.count > 0) && !props.some((p) => WORDS.prop.includes(p))) {
    if (['town', 'street', 'square'].includes(shot.set)) Object.assign(crowd, { count: 14, do: 'look', face: 'shocked' });
    else actors.push({ who: 'narrator', do: 'look', face: 'shocked' });
  }
  return { ...shot, actors, crowd, props, moment: momentOf(shot, actors, props) };
}

// Find the JSON in the model's answer and check it. Returns null when it can't be used.
export function parseShots(answer, count) {
  const start = answer.indexOf('{');
  if (start < 0) return null;
  const data = readJson(answer.slice(start, answer.lastIndexOf('}') + 1)) || rescue(answer);
  if (!data) return null;
  const shots = (Array.isArray(data.shots) ? data.shots : [])
    .filter((s) => (typeof s?.picture === 'string' && s.picture.trim()) || typeof s?.set === 'string')
    .slice(0, count);
  // Long stories can come out a little short, and that's fine.
  if (shots.length < Math.ceil(count * (count > 12 ? 0.6 : 1))) return null;
  const title = typeof data.title === 'string' ? data.title.trim().slice(0, 80) : '';
  if (shots.every((s) => s.set)) {
    const cast = Object.entries(data.cast && typeof data.cast === 'object' ? data.cast : {}).map(([who, look]) => [slug(who), look]);
    return {
      title, year: null, people: '', cast: tellApart(cleanCast({ narrator: STAR, ...Object.fromEntries(cast.filter(([who]) => who !== 'narrator')) })),
      scenes: sanitizeScenes(shots.map((s) => ({
        title: s.title, narration: s.line,
        stage: tidyStage(s),
      }))),
    };
  }
  const narrator = typeof data.narrator === 'string' && data.narrator.trim() ? data.narrator.trim() : 'the narrator kid';
  return {
    title,
    year: cleanYear(data.year),
    people: typeof data.same === 'string' ? data.same.trim() : '',
    scenes: sanitizeScenes(shots.map((s) => ({ title: s.title, visual: String(s.picture ?? '').replace(/\bNARRATOR\b/g, () => narrator), motion: s.motion, narration: s.line, ...(s.direct && { start: 'words', direct: s.direct }) }))),
  };
}

// Who can write: Claude when it is switched on, and always the free one after it. ask(prompt) gives the answer as text.
// tries: how often a story that falls short is written again. drafts: from how many stories the best one is chosen. The free writer has
// good and bad moments and costs nothing but a minute, see bestOf in production/screenwriter.js.
function writers(id, free, onStop) {
  const claude = claudeWrites() ? claudeFor(id, onStop) : null;
  return [
    claude && { name: 'claude', ask: claude.ask, more: claude.more, spent: claude.spent, tries: 2 },
    { name: 'gemma', tries: 3, drafts: 3, more: () => true, spent: () => 0, ask: free.ask },
  ].filter(Boolean);
}

// job: { id, idea, count, options, episode, brief, people, script, shape, learned, careful }. shape: how the story is built, see
// production/direction.js. learned and careful: what earlier videos taught about stories and about scenes, see learn.js and record.js.
// first: this video never had a planned story, so one that comes with the app may be used, see production/ready.js. again: it has a story,
// and somebody wants another, so a finished one of the town isn't used either. told: one of the drafts that this gave before, which somebody
// likes more. Only its scenes are planned then.
// watched: when nobody would watch any of the free writer's stories, it writes others, see bestOf in production/screenwriter.js.
// Gives the story, who wrote it, what it cost, and what is still wrong with it.
export const writeShots = (job, { onStop = () => {}, ...how } = {}) => withWriter(onStop, (free) => writeWith(free, job, { onStop, ...how }));
async function writeWith(free, { id, idea, count, options, episode, brief, people, uses, opening, script, told, shape, first = false, again = false, watched = false, learned = [], careful = [] }, { onStop, stopped = () => false, onStep }) {
  const film = LOOKS[options.look].film;
  // The film look needs no more than the lines, so a finished script works without the AI writer.
  if (film && !again && !told && readyLines(idea, count)) return { ...linesOnly([]), scenes: sanitizeScenes(readyScenes(ruleOf(idea))), ready: true };
  const plan = first && !told && brief?.direction && !people.length ? readyPlan(idea, count, brief.mode) : null;
  if (plan) return { ...await planVideo({ idea, count, options, brief, shape: plan.shape }, { ask: readyWriter(plan) }), ready: true };
  let costUsd = 0;
  let failed = null;
  // A story takes many questions, and none is asked after somebody pressed Stop.
  const going = (tell) => async (prompt) => { if (stopped()) throw new Error('it was stopped'); return tell(prompt); };
  // Somebody's own script only needs pictures, which the free writer thinks up.
  const all = writers(id, free, onStop).filter((w) => !script || w.name === 'gemma').map((w) => ({ ...w, ask: going(w.ask) }));
  const by = (writer) => (prompt, read, look, tries = writer.tries) => write(prompt, read, look, { ...writer, tries });
  const listen = listener(free, stopped);
  const watch = watched ? viewer(listen, { stopped, onStep }) : null;
  for (const [n, writer] of all.entries()) {
    try {
      const story = brief?.direction
        ? await planVideo({ idea, count, options, brief, people, learned, careful, shape, told }, { ask: by(writer), spare: all[n + 1] && by(all[n + 1]), listen, watch, stopped, onStep, drafts: writer.drafts })
        : !isShort(options)
        ? await writePictures({ idea, count, options, brief, people, uses, opening, learned: [...learned, ...careful] }, writer)
        : await writeStory({ idea, count, look: options.look, kind: options.kind, words: film && episode?.words, script, told, again, wishes: [...(brief?.wishes || []), ...learned] }, writer.ask, { ...writer, listen, watch, stopped, onStep });
      return { ...story, by: writer.name, costUsd: costUsd + writer.spent(), instead: failed?.message || null };
    } catch (err) {
      costUsd += writer.spent();
      if (stopped() || writer.name === 'gemma') throw Object.assign(err, { costUsd, instead: failed?.message });
      failed = err;
    }
  }
}

// What can't be filmed like this is worse than any number of small things.
const trouble = (found) => found.length + (found.some((f) => f.short) ? 100 : 0);
// Ask, look at what came back, and ask again with what is wrong. The best one counts.
async function write(prompt, read, look, { ask: tell, tries = 2, more = () => true }) {
  let best = null;
  let next = prompt;
  for (let attempt = 0; attempt < Math.max(2, tries); attempt += 1) {
    if (attempt && !more(next.system, next.user)) break;
    let answer;
    try {
      answer = await tell(next);
      // What only came halfway is finished before anybody looks at it, see storyPrompt in production/screenwriter.js.
      const rest = prompt.rest?.(answer);
      if (rest && more(next.system, rest.user)) answer = `${answer.trim()}\n\n${await tell({ ...next, ...rest })}`;
    } catch (err) {
      if (!best) throw err;
      break;
    }
    let story = read(answer);
    if (!story) continue;
    let found = await look(story);
    // Where only single lines are wrong, the rest stays as it is, see mendPrompt in production/screenwriter.js.
    for (let turn = 0; turn < 2; turn += 1) {
      const mend = prompt.mend?.(story, found);
      if (!mend || !more(mend.system, mend.user)) break;
      const better = mend.read(await tell(mend).catch(() => ''));
      const left = better && await look(better);
      if (!left || trouble(left) > trouble(found)) break;
      [story, found] = [better, left];
    }
    if (!best || trouble(found) < trouble(best.found)) best = { story, found };
    if (!found.length || attempt === tries - 1) break;
    next = again(prompt, answer, found);
  }
  if (!best) throw Object.assign(new Error(UNREADABLE), { unreadable: true });
  return best;
}

// Hears the lines of a story without knowing the plan. Always the free writer, whoever wrote them, so it costs nothing.
const listener = (free, stopped) => (free.there ? async (prompt) => {
  if (stopped()) return null;
  return free.ask(prompt).catch((err) => {
    console.error(err.message);
    return null;
  });
} : null);

// Whether anybody would watch a story to its end, as the free writer says it. Its opinion only counts where it was right often enough in its test on
// this Mac, see inspect/exam.js. The first time it takes that test here.
const viewer = (listen, { stopped, onStep }) => listen && (async (lines) => {
  const check = () => { if (stopped()) throw new Error('it was stopped'); };
  const is = await wouldWatch(listen, lines, { check, say: onStep });
  return is && is.trust >= SURE ? is : null;
});

async function writePictures({ idea, count, options, brief, people, uses = [], opening, learned }, writer) {
  const hero = options.kind === 'nostalgia'; // see nostalgia.js. Its scenes say HERO where the hero is.
  const scenes = isScenes(options);
  const brought = hero && broughtBy(idea, uses, nameIn);
  const prompt = scenes ? sceneWriterPrompt({ idea, count, seconds: LIMITS.maxDuration, uses, opening, words: brief && !brief.silent ? brief.words : 0, brief })
    : hero ? heroWriterPrompt({ idea, count, seconds: LIMITS.maxDuration, uses, brought, narrator: options.narrator, arc: arcFor({ idea, brought, uses, count }) }) : writerPrompt({ idea, count, ...options, brief });
  const extra = [...(hero && brief?.wishes.length ? ['What this video needs:', ...brief.wishes] : []), ...learned];
  if (extra.length) prompt.user += `\n\n${extra.join('\n')}`;
  const seen = hero ? ['HERO', ...(count > 2 ? uses.filter((u) => ['vehicle', 'prop'].includes(u.type)).map((u) => u.name) : [])] : scenes ? uses.filter((u) => u.type === 'character').slice(0, 1).map((u) => u.name) : people;
  const { story, found } = await write({ ...prompt, max_tokens: 600 + count * 350 }, (answer) => parseShots(answer, count),
    ({ scenes }) => (brief ? checkShots(scenes, { count, brief, people: seen }) : []), writer);
  return { ...story, ...(hero && { scenes: inTakes(story.scenes, options.narrator) }), found };
}

// One wish worked into the description of a movement, by the free writer. A video model does what a prompt forbids, so "no waving" has to
// become a description without waving. Without the writer the wish simply comes first.
export const changeMotion = (motion, wish, onStop) => workIn(motion, wish, {
  key: 'motion', most: 250, onStop,
  system: 'You rewrite the description of the movement in a 5 second video clip so that it follows a wish. The wish counts more than the description. Keep everything that the wish does not touch, also the sounds and the word HERO. Describe only what does happen, never what does not. One to three plain sentences. Answer with JSON only: {"motion": "..."}',
});
// The same for a picture. The remark says what is wrong ("he has two tails"), and the picture model has to read what is right ("he has
// one long tail").
export const changePicture = (visual, remark, onStop, free) => workIn(visual, remark, {
  key: 'picture', most: 420, onStop, free,
  system: 'You correct the description of one picture. Somebody looked at the picture and says what is wrong with it. Change the description so that this can not happen again. Write what is right instead of what was wrong: "he has two tails" becomes "he has exactly one tail". Never write what is not there. Keep every other sentence of the description word for word, with all names. Answer with JSON only: {"picture": "..."}',
});
// The words for how somebody or a place looks, with a wish worked in. They stand in every picture that shows them, and what somebody is comes
// first in them. When the free writer isn't there, or answers with somebody else, the wish is said at the end.
export const addLooks = (looks, more) => `${looks.trim().replace(/[.!]+$/, '')}, ${more.trim().replace(/[.!]+$/, '')}${/\.\s*$/.test(looks) ? '.' : ''}`;
export async function changeLooks(looks, wish, onStop, free) {
  const plain = addLooks(looks, wish);
  const made = await workIn(looks, wish, {
    key: 'looks', most: 160, onStop, free, plain,
    system: 'You correct the short description of how somebody or a place looks. Somebody says what should be different. Change only that, and keep every other word. Write what is there, never what is not there: for "a small brown dog with a red scarf and a long tail", "no scarf" gives "a small brown dog with a long tail", and "the scarf should be blue" gives "a small brown dog with a blue scarf and a long tail". Keep it as short as it is, without a full sentence. Answer with JSON only: {"looks": "..."}',
  });
  const [was, is] = [looks, made].map((t) => root(wordsIn(whatIs(t)).at(-1) ?? ''));
  const [begins, begun] = [looks, made].map((t) => /^(an?|the) /i.test(t.trim())); // "He has light stubble" says nothing about who he is
  return made.length <= 300 && made.length > looks.length / 3 && begins === begun && (was === is || content(wish).has(is)) ? made : plain;
}
// How the one thing that somebody means in a picture looks when it is right, as an order for the picture model, which leaves everything else
// as it is: { order, visual }, visual with the same in the description of the scene. Null when the free writer can't say it.
// who: everybody in it, see whoIsIn in assets.js. change: how the description is changed.
export const oneThing = (visual, remark, who = [], onStop = () => {}, change = changePicture) => withWriter(onStop, async (free) => {
  const order = free.there ? readOrder(await free.ask(orderPrompt(visual, remark, who))) : null;
  if (!order || takesAway(order, `${unnamed(visual, who)} ${who.map((w) => w.looks).join(' ')}`, unnamed(remark, who))) return null;
  return { order: unnamed(order, who), visual: await change(visual, remark, onStop, free) };
}).catch(() => null);
export const orderPrompt = (visual, remark, who = []) => ({
  max_tokens: 70, temp: 0.2,
  system: `A painter can change one thing in a finished picture and leaves everything else as it is. Somebody looked at the picture and says what is wrong with it. You write the order for the painter.

- Say how it looks when it is right, never what is wrong and never how it was before: the painter paints everything that you name.
- When something should not be there, begin with "Remove", say where it is, and say what is seen in its place. What the description names belongs there, so never remove that, unless the remark names it too.
- About a part of a body, say how many there are, where they are and how they end.
- Say exactly who or what it is, and where in the picture. Only this one thing, in one or two short sentences.

For a picture of a brown dog with a red scarf on a bench in a park:
Remark: "he has two tails"
Order: The dog has exactly one tail, short and brown.
Remark: "whats that thing on the left"
Order: Remove the object at the left edge of the picture. The grass of the park goes on there.
Remark: "something weird on his head"
Order: The dog's head is covered with smooth brown fur, and nothing else is on it.
Remark: "his paw is a mess"
Order: The dog's front paw is a clean brown paw with four round toes.
Remark: "legs look weird"
Order: The dog sits on the edge of the bench, and its two short brown hind legs hang down side by side, each with one paw at its end.
Remark: "scarf should be blue"
Order: The dog wears a blue scarf.
Remark: "can the bench be green"
Order: The bench is green.`,
  user: `The picture: ${unnamed(visual, who)}${who.map((w) => ` The ${w.is} is ${w.looks}.`).join('')}\nRemark: "${unnamed(remark, who)}"\nOrder:`,
});
// "There is something weird on his hand" once came back as "Remove the hay fork", and the scene is about a farmer with a hay fork. What
// belongs to a scene is only taken out of its picture when the remark names it.
export function takesAway(order, scene, remark) {
  const what = /^remove (.+?)(?=[.,;]| (?:from|at|in|on|of|under|over|above|behind|beside|next|near|between|that|which|who|leaning|standing|lying|hanging|held|with)\b|$)/i.exec(order)?.[1];
  const thing = what && root(wordsIn(what).at(-1) ?? '');
  return Boolean(thing) && content(scene).has(thing) && !content(remark).has(thing);
}
export function readOrder(answer) {
  const order = String(answer ?? '').split('\n').map((l) => l.replace(/^\s*(?:order\s*:)?\s*/i, '').replace(/^["“](.*)["”]$/, '$1').trim()).find(Boolean) ?? '';
  const words = order.split(/\s+/).filter(Boolean).length;
  return words >= 3 && words <= 60 && !/[{}[\]]/.test(order) ? order : null;
}
async function workIn(text, wish, { key, system, most, onStop = () => {}, free, plain = `${wish.trim().replace(/[^.!?]$/, '$&.')} ${text}`.trim() }) {
  if (!text.trim()) return plain;
  try {
    const user = `The description:\n${text}\n\nThe ${key === 'motion' ? 'wish' : 'remark'}:\n${wish}`;
    const ask = (writer) => writer.ask({ system, user, max_tokens: most });
    const answer = await (free ? ask(free) : withWriter(onStop, ask));
    const made = readJson(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1))?.[key];
    return typeof made === 'string' && made.trim() ? made.trim() : plain;
  } catch {
    return plain;
  }
}

// Other first lines for a finished story, by the free writer, so it costs nothing. The rest of the story stays as it is.
export const newOpenings = ({ mode, lines, count = 5 }, onStop = () => {}) => withWriter(onStop, async (free) => {
  if (!free.there) throw Object.assign(new Error('The free writer (Gemma 3) is not on this computer.'), { status: 409 });
  return readOpenings(await free.ask(openingPrompt({ mode, lines, count })), count);
});

// One scene of a planned video, planned again because of what is wrong with it. Always by the free writer, so it costs nothing. Null
// when it isn't there or didn't manage it.
export async function changePlan(job, onStop = () => {}) {
  try {
    return await withWriter(onStop, (free) => planAgain(job, (prompt, read, look, tries) => write(prompt, read, look, { ask: free.ask, tries })));
  } catch (err) {
    console.error(`The scene was not planned again: ${err.message}`);
    return null;
  }
}

// How the voice says every line of a story of the town, see tonePrompt in stories.js. Always by the free writer, so it costs nothing. Null
// when it isn't there or didn't manage it.
export async function tonesFor(lines, kind, onStop = () => {}) {
  try {
    return await withWriter(onStop, async (free) => readTones(await free.ask(tonePrompt(lines, kind)), lines));
  } catch (err) {
    console.error(`No directions for the voice: ${err.message}`);
    return null;
  }
}

const UNREADABLE = 'the AI writer gave an answer that could not be read';

// The lines of a story from the numbered list that the model wrote.
export function parseLines(answer, count, kind) {
  const lines = [...answer.matchAll(/^[ \t*]*\d+[.)][ \t]*(.+)$/gm)]
    .map(([, line]) => line.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\*/g, '').trim())
    .filter(Boolean).slice(0, count);
  return lines.length >= Math.ceil(count * 0.6) && (kind === 'star' || /^in this town/i.test(lines[0])) ? lines : null;
}

const spareShot = (look, kind) => (LOOKS[look].stage
  ? { set: 'street', camera: 'close', actors: [{ who: 'narrator', do: 'look', face: 'calm' }] }
  : { picture: `${kind === 'star' ? 'STAR' : 'NARRATOR'} looks straight at us with a calm face.`, motion: 'A slow blink.' });
// Somebody's own lines when nobody can think up pictures for them: not a word is lost.
export const plainShots = (lines, look, kind) => parseShots(JSON.stringify({ shots: lines.map((line) => ({ ...spareShot(look, kind), line })) }), lines.length);

// Put the finished lines back with their scenes, by number. A line without a scene shows the narrator.
export function matchShots(answer, lines, look, kind) {
  const start = answer.indexOf('{');
  if (start < 0) return null;
  const data = readJson(answer.slice(start, answer.lastIndexOf('}') + 1)) || rescue(answer);
  const shots = (Array.isArray(data?.shots) ? data.shots : []).filter((s) => s && typeof s === 'object');
  const numbered = shots.some((s) => Number(s.line) > 0);
  const matched = lines.map((line, i) => (numbered ? shots.find((s) => Number(s.line) === i + 1) : shots[i]));
  if (matched.filter(Boolean).length < lines.length * 0.6) return null;
  const spare = spareShot(look, kind);
  // "My snail, Pip" makes Pip a snail in every scene, not a person.
  const pets = Object.fromEntries([...lines.join(' ').matchAll(new RegExp(`\\b(${WORDS.prop.join('|')}),? (?:called |named )?([A-Z][a-z]+)`, 'g'))].map(([, animal, name]) => [slug(name), animal]));
  for (const shot of matched) for (const actor of Array.isArray(shot?.actors) ? shot.actors : []) if (actor) actor.who = pets[slug(actor.who)] ?? actor.who;
  for (const name of Object.keys(pets)) for (const who of Object.keys(data.cast ?? {})) if (slug(who) === name) delete data.cast[who];
  const story = parseShots(JSON.stringify({ ...data, shots: matched.map((s, i) => ({ ...(s ?? spare), line: lines[i] })) }), lines.length);
  // Whoever is being chased stays in the chase from one shot to the next.
  const runs = (shot) => ['grab', 'chase', 'wall'].includes(shot?.stage?.moment);
  story?.scenes.forEach((shot, i, all) => {
    if (!runs(shot) || !runs(all[i - 1]) || shot.stage.props.some((p) => ANIMALS.includes(p))) return;
    shot.stage.props = [...all[i - 1].stage.props.filter((p) => ANIMALS.includes(p) || p === 'cabbage'), ...shot.stage.props].slice(0, 4);
  });
  return story;
}

// The finished scripts, for a story that is long enough.
const FULL = 28; // a finished story of the town fills a whole minute
const readyLines = (idea, count) => (count >= FULL && READY[ruleOf(idea)]) || null;
// Every idea with a finished story, for the button "Give me an idea". count: the scenes that the video needs for it, in the town at least.
export const readyIdeas = () => [
  ...Object.keys(READY).map((rule) => ({ mode: 'town', idea: `In this town, ${rule}`, count: FULL })),
  ...READY_PLANS.map(({ mode, idea, count }) => ({ mode, idea, count })),
];
// In the film look a director works out the pictures (src/town-director.js).
export const linesOnly = (lines) => ({ title: '', year: null, people: '', cast: {}, scenes: sanitizeScenes(lines.map((narration) => ({ narration }))) });

// What is wrong with the lines of a story of the town. Only one that the app has nothing else against is told to somebody, who hears
// nothing but the lines.
const spoken = (lines) => lines.map((text) => ({ text }));
// The stories that were written with the one of this video and not chosen, for whoever wants to read them: [{ n, title, lines }]. n: its number, for
// startRun in runs.js.
export const othersOf = ({ drafts }) => (drafts?.all ?? []).map((d, n) => ({ n, title: d.title ?? '', lines: (Array.isArray(d) ? spoken(d) : d.lines).map((l) => l.text) })).filter(({ n }) => n !== drafts.is);
async function checkTale(lines, { count, kind, range, listen }) {
  const found = checkLines(lines, { count, kind, range });
  if (found.length || !listen) return found;
  const story = { ask: hears(kind) };
  return checkListener(readListener(await listen(listenerPrompt(spoken(lines), story)) ?? '', spoken(lines), story), lines, story);
}

export async function writeStory({ idea, count, look, kind, words, script, told, again = false, wishes = [] }, tell, { drafts = 1, listen, watch, stopped, onStep, ...writer } = {}) {
  const film = LOOKS[look].film;
  // What the person wants from this video, added to both questions.
  const wish = (prompt, more) => { const all = [...wishes, more].filter(Boolean); return all.length ? { ...prompt, user: `${prompt.user}\n\nWhat this video needs:\n${all.join('\n')}` } : prompt; };
  const ready = script || told || (!again && kind !== 'star' && readyLines(idea, count));
  const tale = (more) => write({ ...wish(linesPrompt({ idea, count, kind, film, words }), more), max_tokens: 300 + count * 40 }, (answer) => parseLines(answer, count, kind),
    (l) => checkTale(l, { count, kind, range: words || null, listen }), { ...writer, ask: tell, ...(drafts > 1 && { tries: 2 }) });
  const { story: lines, found, others = [] } = ready ? { story: ready, found: [] } : await bestOf(tale, { drafts, listen, watch, stopped, onStep, lines: spoken });
  const written = ready ? undefined : [lines, ...others];
  if (film) return { ...linesOnly(lines), found, drafts: written };
  onStep?.('Planning the scenes');
  const { story } = await write({ ...wish(storyPrompt({ look, lines, kind })), max_tokens: 900 + lines.length * 200 }, (answer) => matchShots(answer, lines, look, kind), () => [], { ...writer, ask: tell, tries: 2 });
  return { ...story, found, drafts: written };
}

// The free writer, for as long as one story takes. The model is loaded with the first question and stays until close(), because loading it
// takes longer than many of its answers. ask(prompt) gives the answer as text, and one question comes after the other.
function openWriter(onStop) {
  const model = writerModelDir();
  let child = null;
  let answered = null; // what happens with the answer to the question that is asked right now
  const start = () => {
    const mine = spawn(pythonPath(), [SCRIPT], { env: localEnv(), stdio: ['pipe', 'pipe', 'pipe'] });
    let [out, err] = ['', ''];
    const over = (problem) => {
      if (child !== mine) return;
      child = null;
      answered?.(problem);
    };
    mine.stdout.setEncoding('utf8').on('data', (d) => {
      const lines = (out + d).split('\n');
      out = lines.pop();
      for (const line of lines) if (line.startsWith(ANSWER)) answered?.(null, JSON.parse(line.slice(ANSWER.length)));
    });
    mine.stderr.setEncoding('utf8').on('data', (d) => (err = (err + d).slice(-2000)));
    mine.stdin.on('error', () => {}); // the close handler reports what went wrong
    mine.on('error', over);
    mine.on('close', (code) => over(new Error(`the AI writer stopped: ${err.trim().split('\n').pop() || `code ${code}`}`)));
    return mine;
  };
  const kill = () => child?.kill('SIGKILL');
  return {
    there: !!model,
    ask: (prompt) => new Promise((resolve, reject) => {
      if (!model) throw new Error('the AI writer (Gemma 3) was not found');
      child ??= start();
      onStop(kill);
      const timer = setTimeout(kill, 15 * 60 * 1000);
      answered = (problem, text) => {
        clearTimeout(timer);
        answered = null;
        if (problem) reject(problem); else resolve(text);
      };
      child.stdin.write(`${JSON.stringify({ model, ...prompt, seed: newSeed() })}\n`);
    }),
    // Its memory is free again when this is over, because the picture model needs it next.
    close: () => new Promise((resolve) => {
      if (!child) return resolve();
      child.on('close', resolve);
      return kill();
    }),
  };
}
const ANSWER = '<<<ANSWER>>>'; // see scripts/write_shots.py
// Has something done with the free writer and puts it away again afterwards.
export async function withWriter(onStop, work) {
  const free = openWriter(onStop);
  try {
    return await work(free);
  } finally {
    await free.close();
  }
}
