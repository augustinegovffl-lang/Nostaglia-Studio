// A video from an idea to a checked result, without anybody pressing a button in between:
//
//   research   what was made before, what somebody liked, what went wrong
//   ideas      a handful of ideas, laid next to each other. One is chosen
//   story      written, and checked before anything is painted. What is counted as wrong sends it back, at most three times. Then Gemma reads it as
//              somebody who scrolls through videos, and what nobody would watch makes room for one of the others or a new one. Of three such
//              stories the best is taken
//   pictures   painted and looked at, before the long filming begins
//   film       the voice, the clips and the cut
//   inspect, repair, compare   see jobs.js and mend.js
//   finish     what came out of it, in plain words, and what the next video learns from it
//
// In Copilot mode it waits for a yes after the idea, the story and the pictures. Nothing here says that a video is good: a person does.
//
// A video with somebody's own characters goes the same way. When their files are moved instead of painted, the first steps are the ones in own.js.
import { hasPreview, listModes, startIn, withSetup } from '../modes.js';
import { understand } from '../../public/understand.js';
import { copyAssets } from '../assets.js';
import { lasts, onlyBeginning, putRestBack, TEST_SECONDS } from '../beginning.js';
import { canDraw } from '../draw.js';
import { canPerform } from '../elevenlabs.js';
import { currentClip, currentPicture, filmKey, mediaDir } from '../media.js';
import { alike, list, plain } from '../production/words.js';
import { isStuck } from '../repair.js';
import { answer as noted, say, toFix } from '../review.js';
import { filmMinutes } from '../runs.js';
import * as store from '../storage.js';
import { isComposite, isFilm, isStage, sanitizeOptions } from '../storyboard.js';
import { isScenes } from '../direct.js';
import { needProfile } from '../library.js';
import { checkScript, forWriter, openingPrompt, outOf, points, rankOpenings, readOpenings } from '../story/index.js';
import { episodeSettings, lineCount } from '../town-episode.js';
import { TRIES } from '../tries.js';
import { isEleven, kindOf, nameOf, voiceFor } from '../voices.js';
import { othersOf, withWriter } from '../writer.js';
import { EARLIER, keepStory } from '../earlier.js';
import { writerModelDir } from '../local.js';
import { CHECKS } from '../inspect/catalogue.js';
import { wouldWatch } from '../inspect/exam.js';
import { inspectionOf, inWords, scriptIn } from '../inspect/index.js';
import { prefers, WHOLE } from '../inspect/judge.js';
import { BANDS, SURE } from '../inspect/score.js';
import { inFifties, lettersOf } from './credits.js';
import { register } from './engine.js';
import { CAN_MAKE, drawnHere, settings } from './guard.js';
import { finishedIdeas, finishedTurn, ideasPrompt, ownIdeas, rankIdeas, readIdeas, whyFirst } from './ideas.js';
import { draw } from './sparks.js';
import { REPAIR } from './jobs.js';
import { advice, finished, knownIdeas, nameOf as kindName, nextMode, opinion, recall, wishesFor } from './learning.js';
import { mend, seePictures } from './mend.js';
import { bring, chooseStar, isPut, moveAsBefore, OWN, putIdeas, putPictures, putStory, showThem, thingsFor } from './own.js';
import { mainIn, tasteFor } from './taste.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const projectOf = (me) => store.getProject(me.job.project ?? '') ?? (() => { throw me.final('This video is not there any more.'); })();
const change = (id, work) => { const p = store.getProject(id); if (!p) throw fail('This video is not there any more.', 404); work(p); return store.saveProject(p); };

// "A claymation short about a cat": somebody who says that wants to see clay, see understand.js. Nothing else is read out of an idea here, because
// "a clown must be silent until noon" is no wish for a video without a voice.
const lookIn = (idea, mode) => { const { look } = understand(idea, { modes: listModes().modes.filter((m) => m.id === mode) }).options; return look ? { look } : {}; };

// What this person likes, as settings for a new video, see taste.js. The usual settings that they saved themselves for this kind of video count more
// than what the app has counted, and less than what they said about their taste.
const likedOptions = (mode, idea) => { const { options, how } = tasteFor(mode, { idea }); const own = listModes().modes.find((m) => m.id === mode)?.changed; return Object.fromEntries(Object.entries(options).filter(([id]) => !own || how[id] === 'said')); };
// How well an idea fits what they like: who it is about, and the look that it names.
const fits = (taste, mode) => ({ text }) => (taste.main && mainIn(text) === taste.main ? 1 : 0) + (taste.options.look && lookIn(text, mode).look === taste.options.look ? 1 : 0);

const inShort = (idea) => (idea.length > 48 ? `${idea.slice(0, 45)}...` : idea);
// The settings that a new video of this kind gets here: { mode, options, setup, episode }, see startIn in modes.js. Its voice is "" when nobody
// speaks. On the page of a new video somebody picks the voice, and until then the town and the first person only show the words. Here nobody
// picks one, so the one that fits speaks, unless somebody saved their own usual settings for this kind without a voice.
export function settingsIn({ mode, options = {}, setup = {} }) {
  if (!Object.hasOwn(CAN_MAKE, mode)) throw fail('This kind of video can\'t be made alone yet.');
  const start = startIn({ mode, options, setup });
  start.options.look ||= CAN_MAKE[mode].look;
  if (!start.options.voice && !listModes().modes.find((m) => m.id === mode).changed) start.options.voice = 'first';
  const all = withSetup(sanitizeOptions(start.options), start.setup);
  if (all.voice === 'first') all.voice = voiceFor(kindOf({ options: all, setup: start.setup }));
  return { ...start, options: all };
}
// A new video with these settings and nothing in it yet. from: 'autopilot' or 'lab', so that the list of videos can tell.
export function newProject({ mode, idea, options, setup, title = null, from = 'autopilot' }) {
  const start = settingsIn({ mode, options, setup });
  return store.saveProject({
    id: store.newId(), title: title ?? inShort(idea), idea, options: start.options, ...(start.setup && { setup: start.setup }), scenes: [], cast: {}, mode: start.mode, ...(isFilm(start.options) && { episode: start.episode ?? episodeSettings().mine }), exports: [], from, createdAt: new Date().toISOString(),
  });
}

// The characters of another video, so that they look the same in a new one. Whoever the writer thought up for that video brings along the
// clean picture that was drawn of them, and counts as somebody's own from then on.
export function bringCast(project, from) {
  const who = (from?.assets ?? []).filter((a) => a.kind === 'character' && (a.file || a.made));
  if (who.length) project.assets = [...(project.assets ?? []), ...copyAssets(who.map(({ written, ...a }) => ({ ...a, file: a.file ?? a.made.file })), mediaDir(from.id), mediaDir(project.id))];
}

// ---------- The story, before anything is painted ----------
const spoken = (project) => project.scenes.map((s) => s.narration).filter((t) => t?.trim());
const longOf = (project) => Math.round(project.scenes.reduce((n, s) => n + lasts(project, s), 0));
// What the words of a story show, or null for a video in which nobody speaks.
export const scriptOf = (project) => (spoken(project).length ? checkScript({ mode: project.setup?.base ?? project.mode, lines: spoken(project), seconds: longOf(project) }) : null);
// Why this story is not good enough to be painted: [sentence for the writer]. Only what was counted sends it back. An impression is said, and
// a person decides.
export function whyNotStory(project, wrote = {}) {
  if (wrote?.short) return wrote.faults?.length ? wrote.faults : [`The story could not be used, because ${wrote.why ?? 'it was too short'}.`];
  // Whoever meets somebody doesn't have to say anything.
  if (isScenes(project.options) ? !project.scenes.some((s) => s.visual?.trim()) : !spoken(project).length) return ['Nothing was written.'];
  const check = scriptOf(project);
  return check?.stop ? [check.why, ...forWriter(check).map((f) => f.text)] : [];
}

// The writer itself fell over, or it is gone. That says nothing about the story, so it is tried again after a while, like every other error.
const FELL = /^the AI writer (stopped|\(Gemma 3\) was not found)/;

// What Gemma wrote as other first or last lines, without the lines that the story has already. It likes to repeat them, also right behind or
// before its own.
export const newLines = (texts, story) => {
  const old = story.map((l) => l.trim()).filter(Boolean);
  const cut = (text) => old.reduce((t, line) => {
    const [all, one] = [t.toLowerCase(), line.toLowerCase()];
    return t.length <= line.length ? t : all.endsWith(` ${one}`) ? t.slice(0, -line.length).trim() : all.startsWith(`${one} `) ? t.slice(line.length).trim() : t;
  }, text.trim());
  return [...new Set(texts.map(cut))].filter((t) => t && !old.some((line) => plain(line) === plain(t) || alike(line, t) >= 0.8));
};
// Other first lines, when the one of the story does little of what a first line has to do. The rest of the story stays as it is.
// Gives { tried, took } or null when there was nothing to win.
async function betterOpening(me, project) {
  const script = { mode: project.setup?.base ?? project.mode, lines: spoken(project), seconds: longOf(project) };
  const [now] = rankOpenings(script, []);
  if (!writerModelDir() || project.script?.by === 'app' || !now.of || now.points >= now.of * 0.7) return null;
  return me.think('Trying other first lines', (run, letBy) => withWriter((stop) => { run.kill = stop; }, async (free) => {
    const others = newLines(readOpenings(await free.ask(openingPrompt(script))), script.lines.map((l) => l.text ?? l)).slice(0, 5);
    letBy();
    const ranked = rankOpenings(script, others);
    const [top] = ranked;
    if (top.now || top.points <= now.points) return { tried: ranked, took: null };
    // The points only count what is there. So Gemma is asked as well, and when it likes the old one better, that one stays.
    const liked = await prefers(free.ask, WHOLE.opening, `"${now.text}"`, `"${top.text}"`);
    return { tried: ranked, took: liked === 'a' ? null : top.text };
  }));
}

// Would anybody watch it to the end? Only a story of the free writer is asked about. The finished ones came with the app, Claude writes better than this
// judge reads, and what somebody wrote themselves is theirs. worth: null when nobody can say it, see exam.js. other: when nobody would watch this one,
// the first of the others that were written with it that somebody would watch. Then nothing has to be written again.
const isDull = (worth) => worth?.yes === false && worth.trust >= SURE;
async function readAsViewer(me, project) {
  if (!writerModelDir() || project.script?.by !== 'gemma' || project.script.lines) return { worth: null };
  return me.think('Reading the story like a viewer', (run, letBy) => withWriter((stop) => { run.kill = stop; }, async (free) => {
    const read = (lines) => wouldWatch(free.ask, lines, { check: letBy, say: (step) => { run.step = step; } });
    const worth = await read(spoken(project));
    if (!isDull(worth)) return { worth };
    for (const other of othersOf(project)) {
      if (checkScript({ mode: project.setup?.base ?? project.mode, lines: other.lines, seconds: longOf(project) }).stop) continue;
      const its = await read(other.lines);
      if (its?.yes) return { worth, other: { ...other, worth: its } };
    }
    return { worth };
  }));
}
// A story that was put aside, with everything that belongs to it, because nothing is painted yet.
const STAYS = ['id', 'createdAt', 'exports', 'tried', 'before'];
const without = (p) => Object.fromEntries(Object.entries(p).filter(([name]) => !STAYS.includes(name)));
function takeBack(p, copy) {
  for (const name of Object.keys(p)) if (!STAYS.includes(name) && !(name in copy)) delete p[name];
  Object.assign(p, copy);
}

// ---------- The steps ----------
// What somebody said about earlier videos with their own characters, for own.js: { [project]: from 0 to 1 }.
const likedOwn = () => Object.fromEntries(finished({ mode: OWN }).map((v) => [v.project, opinion(v)]).filter(([, o]) => o !== null));
export const research = {
  id: 'research', name: 'Look at what was made before', says: 'Looking at earlier videos',
  does(me) {
    const { mode, idea = '' } = me.job.wants;
    const own = mode === OWN ? chooseStar(me, settings()) : {};
    const { liked, failed, of } = recall({ mode, idea });
    const { wishes, because } = wishesFor(mode);
    const brief = (v) => ({ project: v.project, title: v.title, percent: v.percent, words: v.words, close: v.close });
    const taste = tasteFor(mode, { idea }).because.map((b) => ({ name: b.name, text: b.text }));
    if (because.length) me.note(`Taken along from earlier videos: ${because.join(' ')}`);
    if (taste.length) me.note(`From your taste: ${taste.map((t) => t.text).join(' ')}`);
    return { ...own, liked: liked.map(brief), failed: failed.map(brief), judged: of, wishes, because, taste, known: knownIdeas(mode), advice: advice(mode).map(({ text, because: why }) => ({ text, because: why })) };
  },
};

export const ideas = {
  id: 'ideas', name: 'Find an idea', says: 'Thinking up ideas',
  async does(me) {
    const { mode, idea, wish = '' } = me.job.wants;
    if (isPut(me.job.wants)) { me.say('Looking for a meeting that was not there yet'); return putIdeas(me, { who: settings().who, liked: likedOwn() }); }
    if (idea) return { idea, ideas: [{ text: idea, by: 'you' }], why: 'It is your idea.' };
    const star = starOf(me);
    const { name = '' } = star ?? {};
    const { known } = me.gave('research');
    const mine = me.wishes('ideas', 'person');
    const used = me.job.wants.used ?? [];
    // An idea that no good story came out of makes room for the next one in the list.
    const next = !mine.length || me.turns() > mine.length ? (me.job.wants.ranked ?? []).filter((i) => !used.includes(i.text)) : [];
    let ranked = next;
    let left = [];
    if (!ranked.length) {
      const all = [...known, ...used];
      const own = (more) => ownIdeas(mode, all, { from: known.length + me.turns(), name, ...more });
      // Without a writer only the stories that are finished already can be made.
      // What this person likes decides between those that are equally good, but not when they asked for something themselves.
      const like = wish || mine.length ? () => 0 : fits(tasteFor(mode), mode);
      const finished = wish || mine.length ? [] : finishedIdeas(mode, all).sort((a, b) => like(b) - like(a));
      ({ ranked, left } = !writerModelDir() ? { ranked: [...finished, ...own()], left: [] } : await me.think(`Thinking up ideas for ${kindName(mode)}`, (run, letBy) => withWriter((stop) => { run.kill = stop; }, async (free) => {
        // When nobody has asked for something special, the app draws a few words, and the writer thinks up what goes wrong with them.
        const asked = [wish, ...mine].filter(Boolean).join('. ');
        const given = asked ? null : draw(mode, 6, { known: all, own: star ? thingsFor(star) : [] });
        const { good, bad } = readIdeas(await free.ask(ideasPrompt(mode, { wish: asked, given, name, looks: star?.description })), { mode, known: all, name });
        letBy();
        // Two that came with the app take part as well, so there is always something good to compare with. But not when somebody asked for something.
        const some = good.length >= 3 ? [...good, ...(asked ? [] : own({ count: 2, again: false }))] : [...good, ...own({ count: 3 })];
        const by = (i) => i.won + (i.many ? 0 : like(i));
        return { ranked: (await rankIdeas(some, free.ask, { check: letBy })).sort((a, b) => (b.of > 0) - (a.of > 0) || by(b) - by(a)), left: bad };
      })));
      if (finished.length && writerModelDir() && finishedTurn(mode, all)) ranked = [finished[0], ...ranked];
    }
    const [first] = ranked;
    me.set({ wants: { ...me.job.wants, ranked, used: [...used, first.text], took: undefined } });
    me.note(`The idea: ${first.text}`);
    return { idea: first.text, ideas: ranked, left, why: whyFirst(first) };
  },
};
// Whoever plays in a video that the AI thinks up with somebody's own character, see own.js. In every other kind nobody is given.
const starOf = (me) => (me.job.wants.mode === OWN ? needProfile(me.job.wants.star) : null);
export const ideaOk = {
  id: 'idea-ok', name: 'Your OK for the idea', back: 'ideas',
  skip: (me) => !!me.job.wants.idea, // nobody has to say yes to their own idea
  asks: (me) => { const { idea, why } = me.gave('ideas'); return `Shall this one be made? ${idea} ${why}`; },
};

// Somebody may choose another idea of the list instead. took: the idea of a story that was put aside first, and then was the best after all.
const chosen = (me) => { if (me.job.wants.took) return me.job.wants.took; const { pick } = me.gave('idea-ok') ?? {}; const { idea, ideas: all } = me.gave('ideas'); return pick && all.some((i) => i.text === pick) ? pick : idea; };

export const story = {
  id: 'story', name: 'Write the story', says: 'Writing the story',
  async does(me) {
    const { mode, options, setup, wish, seconds = TEST_SECONDS } = me.job.wants;
    const idea = chosen(me);
    if (isPut(me.job.wants)) {
      me.say('Putting the scenes together');
      return putStory(me, { text: idea, options: settingsIn({ mode, options: { ...likedOptions(mode, idea), ...options }, setup }).options, who: settings().who, liked: likedOwn() });
    }
    const old = store.getProject(me.job.project ?? '');
    // Another idea after one that gave no story: nothing was painted for it yet, so the same video simply gets the new idea.
    const star = starOf(me);
    const theirs = { theirs: !!me.job.wants.idea };
    if (star) await showThem(me, star.id, idea, theirs);
    if (old && old.idea !== idea && !old.exports?.length) change(old.id, (p) => { Object.assign(p, { idea, title: inShort(idea), scenes: [] }); delete p.story; delete p.later; delete p.before; if (star) bring(p, star.id, theirs); });
    else if (!old || old.idea !== idea) {
      // Longer than a test, it is as long as somebody asked for. A test is the beginning of a story of the usual length. Only a meeting with somebody's own
      // character is so short that all of it fits into the test.
      const { id, title } = newProject({ mode, idea, options: { ...likedOptions(mode, idea), ...lookIn(idea, mode), ...options }, setup: { ...setup, ...((star || seconds > TEST_SECONDS) && { seconds }) } });
      if (star) change(id, (p) => bring(p, star.id, theirs));
      if (me.job.wants.cast) change(id, (p) => bringCast(p, store.getProject(me.job.wants.cast)));
      me.set({ project: id, title });
    }
    const { project: id } = me.job;
    const { wishes = [] } = me.gave('research') ?? {};
    const writes = async (job) => {
      const wrote = await me.run(id, { kind: 'write', ...job });
      if (wrote?.short && FELL.test(wrote.why ?? '')) throw Object.assign(new Error(`The story could not be written, because ${wrote.why}.`), { final: !writerModelDir() });
      return wrote;
    };
    let my = me.kept ?? { round: 0, told: [], done: false };
    // Somebody read the other stories as well and took one of them, or one that they had sent back before. A person decides, so it is not judged
    // again, and its first line stays. The one that they send back stays beside the new one.
    const sent = me.sentBack();
    const liked = Number(sent?.pick ?? NaN);
    const has = store.getProject(id);
    if (!my.done && (has.drafts?.all[liked] || has.before?.[liked - EARLIER])) {
      if (liked < EARLIER) change(id, (p) => { delete p.later; });
      await writes({ draft: liked });
      me.heard();
      my = me.keep({ ...my, done: true, taken: true, opening: { tried: [], took: null } });
    } else if (!me.kept && sent) change(id, keepStory);
    const tried = () => store.getProject(id).tried ?? [];
    // As far as Gemma can tell nobody would watch any of them. So it is the best of them, and a person sees what was said about it.
    const takeBest = () => {
      const { worth, copy } = tried().reduce((one, other) => (other.worth.points > one.worth.points ? other : one));
      const of = tried().length;
      change(id, (p) => takeBack(p, copy));
      me.set({ wants: { ...me.job.wants, took: copy.idea } });
      return me.keep({ ...my, done: true, worth: { ...worth, of } });
    };
    while (!my.done) {
      if (!my.wrote) {
        change(id, (p) => { p.wishes = [...(wish ? [`The person who watches it asked for this: ${wish}`] : []), ...wishes, ...me.wishes('story'), ...my.told]; delete p.later; });
        const project = store.getProject(id);
        const wrote = await writes({ count: isFilm(project.options) ? lineCount(project.episode) : 6 });
        const faults = whyNotStory(store.getProject(id), wrote);
        if (faults.length) {
          me.note(`Story ${my.round + 1} does not hold up: ${faults.slice(0, 3).join(' ')}`, { level: 'warn' });
          if (my.round + 1 < TRIES) { my = me.keep({ round: my.round + 1, told: faults, done: false }); continue; }
          if (tried().length) { my = takeBest(); break; }
          if (me.job.wants.idea || !me.canGoBack('ideas')) throw me.final(`Three stories from this idea did not hold up. The last time: ${faults[0]} Say the idea in other words, or try another one.`);
          me.back('ideas', `No good story came out of "${idea}", so the next idea gets its turn.`);
        }
        my = me.keep({ ...my, wrote: true });
      }
      const { worth, other } = star ? { worth: null } : await readAsViewer(me, store.getProject(id)); // what I say to somebody is no story that could be read aloud
      if (!isDull(worth)) { my = me.keep({ ...my, done: true, worth }); break; }
      if (other) {
        const before = store.getProject(id);
        const wrote = await writes({ draft: other.n });
        const now = store.getProject(id);
        if (!whyNotStory(now, wrote).length) {
          me.note(`Gemma would not watch "${before.title}" to the end, because ${worth.why}. It would watch "${now.title}", which was written for the same idea, so that one is made.`);
          my = me.keep({ ...my, done: true, worth: other.worth });
          break;
        }
        change(id, (p) => takeBack(p, without(before)));
      }
      change(id, (p) => { p.tried = [...(p.tried ?? []), { worth, copy: without(p) }]; });
      me.note(`Gemma would not watch this story to the end, because ${worth.why}. ${tried().length < TRIES ? 'So another one is written.' : `The best of the ${TRIES} is taken.`}`, { level: 'warn' });
      if (tried().length >= TRIES) { my = takeBest(); break; }
      // First the same idea once more, told in another way. Then another idea, unless a person wanted this one.
      if (tried().length > 1 && !me.job.wants.idea && me.gave('idea-ok')?.by !== 'person' && me.canGoBack('ideas')) me.back('ideas', `Nobody would watch a story from "${idea}" to the end, so the next idea gets its turn.`);
      my = me.keep({ round: my.round, told: [worth.wish], done: false });
    }
    me.set({ title: store.getProject(id).title });
    me.say('Looking at the first line');
    const opening = my.opening ?? (star ? null : await betterOpening(me, store.getProject(id))) ?? { tried: [], took: null };
    me.keep({ ...my, opening });
    const check = scriptOf(store.getProject(id));
    change(id, (p) => {
      if (opening.took) {
        const first = p.scenes.find((s) => s.narration?.trim());
        me.note(`Another first line: "${opening.took}" instead of "${first.narration}"`);
        first.narration = opening.took;
      }
      delete p.tried;
      if (seconds <= TEST_SECONDS && !p.later) onlyBeginning(p, seconds);
      // Every scene gets a picture of its own, painted after the pictures of whoever plays, so that they look right again at the beginning of each clip.
      if (star) for (const s of p.scenes) if (s.start === 'follow') Object.assign(s, { start: 'words', follows: false });
      const moves = star ? moveAsBefore(p) : [];
      if (moves.length) me.note(`${list(moves.map((m) => `Scene ${m.n} follows the movement "${m.name}"`))}, because that worked on this Mac before.`);
    });
    const now = store.getProject(id);
    const after = opening.took ? scriptOf({ ...now, scenes: [...now.scenes, ...(now.later ?? [])] }) : check;
    return { tries: my.round + 1, ...(my.taken && { taken: true }), ...(my.worth && { worth: my.worth }), opening: opening.took, openings: opening.tried, script: after && { points: points(after), of: outOf(after), findings: after.findings.map((f) => f.text), unverified: after.unverified }, scenes: now.scenes.length, whole: now.scenes.length + (now.later?.length ?? 0) };
  },
};
// Who speaks it, when that is a voice of somebody's plan. It stands at every story that is written, because a new one is said from its first line on.
const speaker = (me, project) => (me.may('voice') && canPerform() && isEleven(project.options.voice) && !project.spare
  ? ` ${nameOf(project.options.voice)} from your ElevenLabs plan speaks it. That takes about ${inFifties(lettersOf(project.scenes.filter((s) => s.narration.trim())))} of the credits it includes, and no money.` : '');
// What Gemma said when it read the story like somebody who scrolls through videos. Said only when it can tell a good story from a list of pictures.
const aboutWorth = (worth) => (!worth?.trust ? '' : worth.yes ? ' Gemma read it like somebody who scrolls through videos, and would watch it to the end.'
  : ` Gemma read it like somebody who scrolls through videos, and would swipe on, because ${worth.why}.${worth.of > 1 ? ` It is the best of ${worth.of} that were written.` : ''}`);
export const storyOk = {
  id: 'story-ok', name: 'Your OK for the story', back: 'story',
  asks: (me) => {
    const project = projectOf(me);
    if (isPut(me.job.wants)) return `Your files are put together like this. After your yes ${me.job.kind === 'experiment' ? 'it is animated in different ways' : me.job.wants.way === 'hybrid' ? 'the first and the last picture of every clip are drawn from them, and you see those before anything is filmed' : 'you see a picture of every scene before all of it is drawn'}.${speaker(me, project)}`;
    const next = !painted(project) ? 'it is drawn small, and you see and hear it before it is drawn in full size'
      : `the pictures are painted, and you see ${hasPreview(project) ? 'and hear a quick preview' : 'them'} before anything is filmed`;
    return `After your yes ${next}.${speaker(me, project)}${aboutWorth(me.gave('story')?.worth)}`;
  },
};

export const painted = (project) => !isFilm(project.options) && !isStage(project.options) && !isComposite(project.options);
const pictures = {
  id: 'pictures', name: 'Paint the pictures', says: 'Painting the pictures',
  async does(me) {
    const { id } = projectOf(me);
    if (isPut(me.job.wants)) return putPictures(me, { ask: settings().mode === 'copilot' });
    if (!painted(projectOf(me))) return { rounds: 0, stuck: [], painted: false };
    await paintAgain(me, id);
    const missing = (p) => p.scenes.some((s) => !currentPicture(p, s));
    if (missing(projectOf(me))) await me.run(id, { kind: 'pictures' });
    // A wrong picture costs a minute now, and ten minutes once it is filmed.
    const { rounds, stuck } = await mend(id, me, { see: seePictures(id, me), most: 2, job: me.job.id, aside: false });
    return { rounds, stuck, painted: true };
  },
};
// What somebody said about the pictures in Copilot mode. Their words go into the review of those scenes, as if they had written them there, so
// the cause is looked for and the scene gets other words before it is painted again. Without words it is one more try with the same ones.
async function paintAgain(me, id) {
  const said = me.sentBack();
  if (!said) return;
  const about = projectOf(me).scenes.filter((s) => !said.scenes?.length || said.scenes.includes(s.id)).map((s) => s.id);
  if (said.text) {
    change(id, (p) => {
      for (const s of p.scenes.filter((x) => about.includes(x.id))) {
        if (isStuck(p.review?.[s.id])) say(p, s, { state: 'more' }); // three tries are for the app, and here a person asks for it
        noted(p, s, { state: 'wrong', note: said.text, from: 'start' });
      }
    });
  } else for (const sceneId of about) await me.run(id, { kind: 'picture', sceneId });
  me.heard();
}
const picturesOk = {
  id: 'pictures-ok', name: 'Your OK for the pictures',
  // In the town there is nothing that could be painted again, so there it is the story that is written once more.
  back: (gave) => (gave('pictures')?.painted ? 'pictures' : 'story'),
  // With the voice, the sounds and the words over the pictures somebody hears a weak story before the long filming. The finished video takes
  // the same pictures and the same voice, so nothing is made twice.
  async asks(me) {
    const { stuck, painted: are } = me.gave('pictures');
    const { id } = projectOf(me);
    if (isPut(me.job.wants)) {
      const long = me.job.wants.way === 'hybrid' ? filmMinutes(projectOf(me)) : null;
      return me.job.wants.way === 'hybrid' ? `With these pictures the clips begin. They are drawn from your files. Shall the video AI film them?${long ? ` That takes about ${long === 1 ? 'a minute' : `${long} minutes`}.` : ''}` : 'This is how both scenes look. Shall all of it be drawn? That needs no AI and takes a few minutes.';
    }
    const now = previewOf(projectOf(me));
    if (hasPreview(projectOf(me)) && now?.key !== filmKey(projectOf(me), { preview: true })) {
      me.say('Making a quick preview for you');
      await me.run(id, { kind: 'preview' });
    }
    const seen = previewOf(projectOf(me));
    const minutes = are ? filmMinutes(projectOf(me)) : null;
    return [
      seen ? `This is a quick preview${are ? ': the painted pictures with the voice and the words. Nothing is filmed yet.' : ', drawn small.'}` : are ? 'The pictures are painted.' : 'The pictures of this kind of video are drawn while it is made.',
      stuck.length ? `The app is not happy with ${stuck.length === 1 ? 'scene' : 'scenes'} ${list(stuck.map(String))}.` : '',
      are ? `Shall ${stuck.length || !seen ? 'they' : 'it'} be filmed?` : seen ? 'Shall it be drawn in full size?' : 'Shall it go on?',
      minutes ? `That takes about ${minutes === 1 ? 'a minute' : `${minutes} minutes`}.` : '',
    ].filter(Boolean).join(' ');
  },
};
// The newest quick preview, as long as no finished video came after it.
export const previewOf = (project) => { const film = (project.exports ?? []).find((x) => x.film); return film?.preview ? film : null; };
const film = {
  id: 'film', name: 'Film it', says: 'Filming',
  async does(me) {
    const { id } = projectOf(me);
    if (me.gave('pictures-ok')?.by === 'person' && painted(projectOf(me))) {
      // A new picture that somebody asked for, saw and had filmed is the one they want. What they only noted in the review is put right first.
      const theirs = (p, s, state) => p.review?.[s.id]?.state === state && p.review[s.id].by !== 'autopilot';
      change(id, (p) => { for (const s of p.scenes) if (theirs(p, s, 'again') && !currentClip(p, s)) noted(p, s, { state: 'kept' }); });
      if (toFix(projectOf(me)).some((s) => theirs(projectOf(me), s, 'wrong'))) await me.run(id, { kind: 'fix' });
    }
    await me.run(id, { kind: 'video' });
    const made = projectOf(me).exports.find((x) => x.film && !x.preview);
    if (!made) throw new Error('No finished video came out of it.');
    return { file: made.file, seconds: made.durationSec, warnings: made.warnings ?? [] };
  },
};

// An app that throws away good stories is worse than one that asks, so only what Gemma is trusted with has the whole story written again.
const STORY = ['hook', 'story', 'ending'];
export const weakStory = (row) => Object.values(row.report.findings).filter((f) => STORY.includes(f.id) && f.state === 'found');
// What of it is the fault of the story. Nothing better comes after one that came with the app or that Claude wrote. And when too few words are
// heard in a video whose story has enough of them, that is the fault of the voice, or only its first seconds were made.
export function faultsOfStory(me, row, weak = weakStory(row)) {
  const p = projectOf(me);
  if (p.script?.by !== 'gemma') return [];
  const heard = scriptIn(row.report.evidence)?.why;
  const enough = heard && !whyNotStory({ ...p, scenes: [...p.scenes, ...(p.later ?? [])] }).length;
  return weak.filter((f) => (f.sure ?? 0) >= SURE && !(enough && f.items.every((i) => i.text === heard)));
}
const finish = {
  id: 'finish', name: 'Sum it up', says: 'Summing it up',
  does(me) {
    const last = me.gave('compare');
    const row = inspectionOf(last.inspection);
    const weak = weakStory(row);
    const sure = faultsOfStory(me, row, weak);
    if (sure.length && !me.job.wants.idea && !['top', 'made', 'small'].includes(last.band) && me.canGoBack('story')) me.back('story', sure.flatMap((f) => f.items.map((i) => i.text)).join(' '));
    const { name } = inspectionBand(last.band);
    const open = row.report.score.open?.length ?? 0;
    me.note(`${inWords(row)}. ${name}.${last.stuck.length ? ` ${last.stuck.length === 1 ? 'Scene' : 'Scenes'} ${list(last.stuck.map(String))} ${last.stuck.length === 1 ? 'waits' : 'wait'} for you.` : ''}`, { level: last.stops ? 'warn' : 'good' });
    me.set({ result: { ...last, weak: weak.map((f) => ({ id: f.id, name: CHECKS[f.id].name, text: f.items[0]?.text ?? '', sure: f.sure })), open, idea: projectOf(me).idea } });
    return { band: last.band };
  },
};
const inspectionBand = (id) => BANDS[id] ?? BANDS.open;

export const MAKING = [pictures, picturesOk, film, ...REPAIR, finish];
register('video', { name: 'New video', steps: [research, ideas, ideaOk, story, storyOk, ...MAKING] });
// The rest of a story whose beginning was made as a test. Only a person starts this.
register('whole', {
  name: 'The whole video',
  steps: [{ id: 'rest', name: 'Take the rest of the story', does: (me) => { const p = projectOf(me); if (p.later?.length) change(p.id, putRestBack); return { scenes: projectOf(me).scenes.length }; } }, ...MAKING],
});

// What the Autopilot makes next when nobody asked for anything, see index.js.
export function nextVideo({ makes, wish, seconds, long, way }) {
  const can = makes.filter((mode) => !drawnHere(mode, way) || canDraw());
  if (!can.length) return null;
  const { mode, why } = nextMode(can);
  return { kind: 'video', title: `A new video: ${kindName(mode)}`, wants: { mode, wish, seconds: long ? seconds : TEST_SECONDS, why, ...(mode === OWN && { way }) } };
}
