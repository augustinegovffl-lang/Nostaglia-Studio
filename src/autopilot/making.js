// A video from an idea to a checked result, without anybody pressing a button in between:
//
//   research   what was made before, what somebody liked, what went wrong
//   ideas      a handful of ideas, laid next to each other. One is chosen
//   story      written, and checked before anything is painted. What is counted as wrong sends it back, at most three times
//   pictures   painted and looked at, before the long filming begins
//   film       the voice, the clips and the cut
//   inspect, repair, compare   see jobs.js and mend.js
//   finish     what came out of it, in plain words, and what the next video learns from it
//
// In Copilot mode it waits for a yes after the idea, the story and the pictures. Nothing here says that a video is good: a person does.
import { hasPreview, listModes, MODES, startIn, withSetup } from '../modes.js';
import { copyAssets } from '../assets.js';
import { pageIsOpen } from '../draw.js';
import { canPerform } from '../elevenlabs.js';
import { currentClip, currentPicture, filmKey, mediaDir } from '../media.js';
import { lengthFor } from '../production/editor.js';
import { alike, howMany, list, plain } from '../production/words.js';
import { isStuck } from '../repair.js';
import { answer as noted, say, toFix } from '../review.js';
import { filmMinutes } from '../runs.js';
import * as store from '../storage.js';
import { isFilm, isQuick, isStage, sanitizeOptions } from '../storyboard.js';
import { checkScript, forWriter, KINDS, openingPrompt, outOf, points, rankOpenings, readOpenings } from '../story/index.js';
import { episodeSettings, lineCount } from '../town-episode.js';
import { TRIES } from '../tries.js';
import { isEleven, kindOf, nameOf, voiceFor } from '../voices.js';
import { withWriter } from '../writer.js';
import { writerModelDir } from '../local.js';
import { CHECKS } from '../inspect/catalogue.js';
import { inspectionOf, inWords } from '../inspect/index.js';
import { prefers, WHOLE } from '../inspect/judge.js';
import { BANDS } from '../inspect/score.js';
import { inFifties, lettersOf } from './credits.js';
import { register } from './engine.js';
import { CAN_MAKE, TEST_SECONDS } from './guard.js';
import { ideasPrompt, ownIdeas, rankIdeas, readIdeas, whyFirst } from './ideas.js';
import { draw } from './sparks.js';
import { REPAIR } from './jobs.js';
import { advice, knownIdeas, nextMode, recall, wishesFor } from './learning.js';
import { mend, seePictures } from './mend.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const projectOf = (me) => store.getProject(me.job.project ?? '') ?? (() => { throw me.final('This video is not there any more.'); })();
const change = (id, work) => { const p = store.getProject(id); if (!p) throw fail('This video is not there any more.', 404); work(p); return store.saveProject(p); };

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
// How long a scene was planned. In the town every picture stays exactly as long as its line.
const lasts = (project, s) => (isFilm(project.options) ? howMany(s.narration) / 2.9 + 0.1 : s.durationSec);
const longOf = (project) => Math.round(project.scenes.reduce((n, s) => n + lasts(project, s), 0));
// What the words of a story show, or null for a video in which nobody speaks.
export const scriptOf = (project) => (spoken(project).length ? checkScript({ mode: project.setup?.base ?? project.mode, lines: spoken(project), seconds: longOf(project) }) : null);
// Why this story is not good enough to be painted: [sentence for the writer]. Only what was counted sends it back. An impression is said, and
// a person decides.
export function whyNotStory(project, wrote = {}) {
  if (wrote?.short) return wrote.faults?.length ? wrote.faults : [`The story could not be used, because ${wrote.why ?? 'it was too short'}.`];
  if (!spoken(project).length) return ['Nothing was written.'];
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
  if (!writerModelDir() || !now.of || now.points >= now.of * 0.7) return null;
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

// How long it will be once it is cut. A quick video follows the voice, whatever was planned, see cutOf in production/editor.js.
const cutTo = (project, s) => {
  const { options, setup, mode } = project;
  if (isFilm(options) || !isQuick(options) || !(options.voice || options.narrator) || !s.narration?.trim()) return lasts(project, s);
  return lengthFor(howMany(s.narration) / (KINDS[setup?.base ?? mode] ?? KINDS.custom).speaks);
};
// A test only shows the first seconds of a story. The rest of it is kept with the video, and is made when somebody asks for it.
// least: how many scenes there are in any case.
export function onlyBeginning(project, seconds, { least = 1 } = {}) {
  let at = 0;
  const off = project.scenes.map((s) => { at += cutTo(project, s); return Math.abs(at - seconds); });
  const n = Math.min(project.scenes.length, Math.max(least, off.indexOf(Math.min(...off)) + 1)); // so many scenes come closest to it
  if (!n || n === project.scenes.length) return;
  project.later = project.scenes.slice(n);
  project.scenes = project.scenes.slice(0, n);
}
// How long the finished video is, or about how long it will be.
export const secondsOf = (project) => project.exports?.find((x) => x.film && !x.preview)?.durationSec ?? project.scenes.reduce((n, s) => n + cutTo(project, s), 0);
export function putRestBack(project) {
  if (!project.later?.length) throw fail('This video is whole already.', 409);
  project.scenes = [...project.scenes, ...project.later];
  delete project.later;
}

// ---------- The steps ----------
export const research = {
  id: 'research', name: 'Look at what was made before', says: 'Looking at earlier videos',
  does(me) {
    const { mode, idea = '' } = me.job.wants;
    const { liked, failed, of } = recall({ mode, idea });
    const { wishes, because } = wishesFor(mode);
    const brief = (v) => ({ project: v.project, title: v.title, percent: v.percent, words: v.words, close: v.close });
    if (because.length) me.note(`Taken along from earlier videos: ${because.join(' ')}`);
    return { liked: liked.map(brief), failed: failed.map(brief), judged: of, wishes, because, known: knownIdeas(mode), advice: advice(mode).map(({ text, because: why }) => ({ text, because: why })) };
  },
};

export const ideas = {
  id: 'ideas', name: 'Find an idea', says: 'Thinking up ideas',
  async does(me) {
    const { mode, idea, wish = '' } = me.job.wants;
    if (idea) return { idea, ideas: [{ text: idea, by: 'you' }], why: 'It is your idea.' };
    const { known } = me.gave('research');
    const mine = me.wishes('ideas', 'person');
    const used = me.job.wants.used ?? [];
    // An idea that no good story came out of makes room for the next one in the list.
    const next = !mine.length || me.turns() > mine.length ? (me.job.wants.ranked ?? []).filter((i) => !used.includes(i.text)) : [];
    let ranked = next;
    let left = [];
    if (!ranked.length) {
      const all = [...known, ...used];
      const own = (more) => ownIdeas(mode, all, { from: known.length + me.turns(), ...more });
      ({ ranked, left } = !writerModelDir() ? { ranked: own(), left: [] } : await me.think(`Thinking up ideas for ${MODES[mode].name}`, (run, letBy) => withWriter((stop) => { run.kill = stop; }, async (free) => {
        // When nobody has asked for something special, the app draws a few words, and the writer thinks up what goes wrong with them.
        const asked = [wish, ...mine].filter(Boolean).join('. ');
        const { good, bad } = readIdeas(await free.ask(ideasPrompt(mode, { wish: asked, given: asked ? null : draw(mode, 6, { known: all }) })), { mode, known: all });
        letBy();
        // Two that came with the app take part as well, so there is always something good to compare with. But not when somebody asked for something.
        const some = good.length >= 3 ? [...good, ...(asked ? [] : own({ count: 2, again: false }))] : [...good, ...own({ count: 3 })];
        return { ranked: await rankIdeas(some, free.ask, { check: letBy }), left: bad };
      })));
    }
    const [first] = ranked;
    me.set({ wants: { ...me.job.wants, ranked, used: [...used, first.text] } });
    me.note(`The idea: ${first.text}`);
    return { idea: first.text, ideas: ranked, left, why: whyFirst(first) };
  },
};
export const ideaOk = {
  id: 'idea-ok', name: 'Your OK for the idea', back: 'ideas',
  skip: (me) => !!me.job.wants.idea, // nobody has to say yes to their own idea
  asks: (me) => { const { idea, why } = me.gave('ideas'); return `Shall this one be made? ${idea} ${why}`; },
};

// Somebody may choose another idea of the list instead.
const chosen = (me) => { const { pick } = me.gave('idea-ok') ?? {}; const { idea, ideas: all } = me.gave('ideas'); return pick && all.some((i) => i.text === pick) ? pick : idea; };

export const story = {
  id: 'story', name: 'Write the story', says: 'Writing the story',
  async does(me) {
    const { mode, options, setup, wish, seconds = TEST_SECONDS } = me.job.wants;
    const idea = chosen(me);
    const old = store.getProject(me.job.project ?? '');
    // Another idea after one that gave no story: nothing was painted for it yet, so the same video simply gets the new idea.
    if (old && old.idea !== idea && !old.exports?.length) change(old.id, (p) => { Object.assign(p, { idea, title: inShort(idea), scenes: [] }); delete p.story; delete p.later; });
    else if (!old || old.idea !== idea) {
      // Longer than a test, it is as long as somebody asked for. A test is the beginning of a story of the usual length.
      const { id, title } = newProject({ mode, idea, options, setup: { ...setup, ...(seconds > TEST_SECONDS && { seconds }) } });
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
    // Somebody read the other stories as well and took one of them. A person decides, so it is not judged again, and its first line stays.
    const liked = Number(me.sentBack()?.pick ?? NaN);
    if (!my.done && store.getProject(id).drafts?.all[liked]) {
      change(id, (p) => { delete p.later; });
      await writes({ draft: liked });
      me.heard();
      my = me.keep({ ...my, done: true, taken: true, opening: { tried: [], took: null } });
    }
    while (!my.done) {
      change(id, (p) => { p.wishes = [...(wish ? [`The person who watches it asked for this: ${wish}`] : []), ...wishes, ...me.wishes('story'), ...my.told]; delete p.later; });
      const project = store.getProject(id);
      const wrote = await writes({ count: isFilm(project.options) ? lineCount(project.episode) : 6 });
      const faults = whyNotStory(store.getProject(id), wrote);
      if (!faults.length) { my = me.keep({ ...my, done: true }); break; }
      me.note(`Story ${my.round + 1} does not hold up: ${faults.slice(0, 3).join(' ')}`, { level: 'warn' });
      if (my.round + 1 >= TRIES) {
        if (me.job.wants.idea || !me.canGoBack('ideas')) throw me.final(`Three stories from this idea did not hold up. The last time: ${faults[0]} Say the idea in other words, or try another one.`);
        me.back('ideas', `No good story came out of "${idea}", so the next idea gets its turn.`);
      }
      my = me.keep({ round: my.round + 1, told: faults, done: false });
    }
    me.set({ title: store.getProject(id).title });
    me.say('Looking at the first line');
    const opening = my.opening ?? await betterOpening(me, store.getProject(id)) ?? { tried: [], took: null };
    me.keep({ ...my, opening });
    const check = scriptOf(store.getProject(id));
    change(id, (p) => {
      if (opening.took) {
        const first = p.scenes.find((s) => s.narration?.trim());
        me.note(`Another first line: "${opening.took}" instead of "${first.narration}"`);
        first.narration = opening.took;
      }
      if (seconds <= TEST_SECONDS && !p.later) onlyBeginning(p, seconds);
    });
    const now = store.getProject(id);
    const after = opening.took ? scriptOf({ ...now, scenes: [...now.scenes, ...(now.later ?? [])] }) : check;
    return { tries: my.round + 1, ...(my.taken && { taken: true }), opening: opening.took, openings: opening.tried, script: after && { points: points(after), of: outOf(after), findings: after.findings.map((f) => f.text), unverified: after.unverified }, scenes: now.scenes.length, whole: now.scenes.length + (now.later?.length ?? 0) };
  },
};
// Who speaks it, when that is a voice of somebody's plan. It stands at every story that is written, because a new one is said from its first line on.
const speaker = (me, project) => (me.may('voice') && canPerform() && isEleven(project.options.voice) && !project.spare
  ? ` ${nameOf(project.options.voice)} from your ElevenLabs plan speaks it. That takes about ${inFifties(lettersOf(project.scenes.filter((s) => s.narration.trim())))} of the credits it includes, and no money.` : '');
export const storyOk = {
  id: 'story-ok', name: 'Your OK for the story', back: 'story',
  asks: (me) => {
    const project = projectOf(me);
    const next = !painted(project) ? 'it is drawn small, and you see and hear it before it is drawn in full size'
      : `the pictures are painted, and you see ${hasPreview(project) ? 'and hear a quick preview' : 'them'} before anything is filmed`;
    return `After your yes ${next}.${speaker(me, project)}`;
  },
};

export const painted = (project) => !isFilm(project.options) && !isStage(project.options);
const pictures = {
  id: 'pictures', name: 'Paint the pictures', says: 'Painting the pictures',
  async does(me) {
    const { id } = projectOf(me);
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

// From here on what Gemma thinks is trusted enough to have the whole story written again. It is worked out from tests with stories whose
// faults are known, see catalogue.js. Below that a weakness is only said, because an app that throws away good stories is worse than one that asks.
const SURE = 0.75;
const STORY = ['hook', 'story', 'ending'];
export const weakStory = (row) => Object.values(row.report.findings).filter((f) => STORY.includes(f.id) && f.state === 'found');
const finish = {
  id: 'finish', name: 'Sum it up', says: 'Summing it up',
  does(me) {
    const last = me.gave('compare');
    const row = inspectionOf(last.inspection);
    const weak = weakStory(row);
    const sure = weak.filter((f) => (f.sure ?? 0) >= SURE);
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
export function nextVideo({ makes, wish, seconds, long }) {
  const can = makes.filter((mode) => !CAN_MAKE[mode]?.page || pageIsOpen());
  if (!can.length) return null;
  const { mode, why } = nextMode(can);
  return { kind: 'video', title: `A new video: ${MODES[mode].name}`, wants: { mode, wish, seconds: long ? seconds : TEST_SECONDS, why } };
}
