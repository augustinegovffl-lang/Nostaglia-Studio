// The AI Lab: the same video in two or three versions in which exactly one thing is different, looked at one by one, and then laid next to
// each other. Everything stays on this Mac.
//
//   research, ideas, story   like every video, or left out when a finished video is taken
//   shared     what is the same in all versions is made once. The other first lines are written before that, so that the clips are long enough
//              for the longest of them
//   versions   the copies, each with its one change
//   make       what the change needs is made again
//   look       every version is inspected on its own
//   compare    all pairs in a random order, see compare.js
//   tidy       the strongest one is repaired and saved
//
// In the film that somebody has a direction for it is always one finished scene that is compared, see film.js.
//
// The person who watches them chooses before they see what the app thinks. When the two do not agree, that is kept, and those votes of the
// app that were wrong count less the next time.
import { allHaveYes } from '../approval/look.js';
import { inFifties, lettersOf } from '../autopilot/credits.js';
import { add, all, change, edit, isThere, newId, note, now, one } from '../autopilot/db.js';
import { addJob, register, stepsOf } from '../autopilot/engine.js';
import { CAN_MAKE, limitsFor, settings, whyNotHere } from '../autopilot/guard.js';
import { newLines, projectOf, research, ideas, ideaOk, story, storyOk, weakStory } from '../autopilot/making.js';
import { lacksForAi, shorten } from '../animate/index.js';
import { onlyBeginning, secondsOf, TEST_SECONDS } from '../beginning.js';
import { nameOf as modeName } from '../autopilot/learning.js';
import { faultsOf, mend, seeFilm, seePictures, settle } from '../autopilot/mend.js';
import { OWN, readyForAi, whyNotOwn, whyNotThis } from '../autopilot/own.js';
import { evidence, leastKnown, tasteVote } from '../autopilot/taste.js';
import { canDraw } from '../draw.js';
import { canPerform } from '../elevenlabs.js';
import { CHECKS } from '../inspect/catalogue.js';
import { inspectionOf, inspectVideo, inWords } from '../inspect/index.js';
import { BANDS } from '../inspect/score.js';
import { writerModelDir } from '../local.js';
import { currentClip, currentPicture, currentSpeech } from '../media.js';
import { modeOf, startIn } from '../modes.js';
import { isNarrated } from '../narration.js';
import { lengthFor } from '../production/editor.js';
import { howMany, list } from '../production/words.js';
import { modeIn } from '../record.js';
import * as store from '../storage.js';
import { roughMinutes } from '../runs.js';
import { isComposite, isFilm, isStage, LIMITS, sanitizeOptions } from '../storyboard.js';
import { openingPrompt, rankOpenings, readOpenings } from '../story/index.js';
import { isEleven, kindOf, nameOf, spareVoice, VOICED, voiceChoices, voiceNow, whyNot } from '../voices.js';
import { withWriter } from '../writer.js';
import { aspectName, BY_WORDS, decide, pairsOf, trustIn, votesOf, wordsVote } from './compare.js';
import { copyOf } from './copies.js';
import { checksFor, inTheFilm, oneScene, takeIntoFilm, votesOfChecks, whyNotScene } from './film.js';
import { FIRST, openingsFor, storyName } from './first.js';
import { choicesFor, differences, roomFor, VARIABLES, voicesInOrder, whyNotVary } from './variables.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const LETTERS = ['A', 'B', 'C', 'D'];
export const MOST = 3; // versions, because each of them can take half an hour
const rowOf = (id) => one('SELECT * FROM experiments WHERE id = ?', String(id)) ?? (() => { throw fail('This experiment is not there any more.', 404); })();
const versionsOf = (id) => all('SELECT * FROM versions WHERE experiment = ? ORDER BY letter', id);
const mine = (me) => rowOf(me.job.experiment);

// ---------- What can be varied right now ----------
async function around(project, mode, wants = {}) {
  const { but } = limitsFor(wants);
  const paid = but.includes('voice') && canPerform();
  const kind = project ? kindOf(project) : mode;
  const [{ voices }, spare] = [await voiceChoices(), await spareVoice(kind)];
  const asVoice = (v) => ({ name: v.label.split(',')[0].replace(/^Mac voice: /, ''), voice: v.name });
  // Those from ElevenLabs that fit this kind of video when they are allowed, and otherwise the free ones of this Mac. The one that speaks
  // now comes first.
  const can = (paid ? (VOICED[kind] ?? VOICED.custom).fits.map((name) => voices.find((v) => isEleven(v.name) && v.label.startsWith(`${name},`))).filter(Boolean) : voices.filter((v) => !isEleven(v.name))).map(asVoice);
  const now = project ? voiceNow(project) : null;
  const speaks = can.find((v) => v.voice === now) ?? (now && (paid || !isEleven(now)) ? { name: nameOf(now), voice: now } : can.find((v) => v.voice === spare));
  return { gemma: !!writerModelDir() || !!openingsFor(project ? { idea: project.idea, first: spokenIn(project)[0]?.narration } : wants), acts: paid && (project ? isEleven(now) : true), voices: voicesInOrder(can, speaks, kind), looks: modeOf(mode)?.looks ?? [], kind, look: wants.options?.look || CAN_MAKE[mode]?.look,
    own: !project && mode === OWN ? { why: whyNotOwn({ who: settings().who, way: 'hybrid', madeUp: true, star: wants.star }) } : null, lacks: project ? isComposite(project.options) && await lacksForAi() : mode === OWN && await lacksForAi() };
}
// A finished video can be a minute long, and filming that three times would take hours. So its versions only have its first scenes, unless
// its end is what is different. A film in one take is one piece, and somebody has said yes to each of its pictures, so it stays whole.
const onlyBegins = (project, id) => !VARIABLES[id].whole && project.options.kind !== 'nostalgia' && secondsOf(project) > TEST_SECONDS * 1.6;
const FEWEST = 2; // scenes, or there would be no cut to compare
function begins(project, id) {
  if (!isComposite(project.options)) { onlyBeginning(project, TEST_SECONDS, { least: FEWEST }); return project; }
  // What is compared has to be in it, such as somebody who walks. So it begins with the scene in which that happens.
  const { scene = 0, until = 0 } = VARIABLES[id].shows?.(project) ?? {};
  project.scenes = project.scenes.slice(scene);
  return shorten(project, Math.max(TEST_SECONDS, until));
}
// What it takes: { many: how many versions there can be, labels: what they are called when the video is there already, seconds: how long each of them is, part:
// whether that is only the beginning, minutes: about how long this Mac works on all of them, or null where nobody knows }.
const TYPICAL = { pictures: 6, seconds: 10 }; // two characters, a place and three scenes, and what is filmed of them
function whatItTakes(id, { project, mode, look, many: wanted, scene = null, more = {} }) {
  const { shares, choices } = VARIABLES[id];
  const labels = project && choices ? choicesFor(id, project, more).slice(0, wanted).map((c) => c.label) : null;
  const many = labels?.length ?? wanted;
  const part = !!project && !scene && onlyBegins(project, id);
  const p = part ? begins(structuredClone(project), id) : project;
  const { options } = p ?? { options: sanitizeOptions(startIn({ mode, options: { look: look || CAN_MAKE[mode]?.look } }).options) };
  // Of a finished video one version is there already.
  const [again, needs] = p ? [many - 1, { pictures: p.scenes.length, seconds: p.scenes.reduce((n, s) => n + s.durationSec, 0) }] : [many, TYPICAL];
  const once = p ? 0 : 1;
  // Drawing somebody's own files takes a few minutes at most, and nobody has counted them. Filming them takes long.
  const minutes = id === 'way' ? roughMinutes({ pictures: 0, seconds: (p ? needs.seconds : TEST_SECONDS) * (many - 1), quality: options.quality }) : isFilm(options) || isStage(options) || isComposite(options) ? null : roughMinutes({ pictures: needs.pictures * (shares ? once : again), seconds: needs.seconds * (shares === 'film' ? once : again), quality: options.quality });
  return { many, labels, seconds: p ? Math.round(secondsOf(part ? { ...p, exports: [] } : p)) : TEST_SECONDS, part, minutes: minutes && minutes + AROUND };
}
const AROUND = 5; // minutes for the voice, joining the versions and looking at them
// What a voice of somebody's plan would have to say for the versions of one of their videos: { name, credits }, or null when no word is new or
// a free voice speaks. This doesn't ask whether she may, because the page asks exactly that.
const LINE = 90; // letters of another first or last line, with the direction for the voice
function saysAgain(id, project, many) {
  const { writes, part } = VARIABLES[id];
  const eleven = isEleven(voiceNow(project));
  if (!canPerform() || !spokenIn(project).length || !(writes || part === 'voice') || (id !== 'voice' && !eleven)) return null;
  const p = onlyBegins(project, id) ? begins(structuredClone(project), id) : project;
  return { name: eleven ? nameOf(voiceNow(project)) : null, credits: inFifties((many - 1) * (writes ? LINE : lettersOf(spokenIn(p)))) };
}
// look: the style that somebody chose for a new idea. many: how many versions there will be. scene: the only one of the video that is compared, when it is the film
// that has a direction.
export async function variablesFor({ mode, project: video = null, scene = null, voice = false, look = '', many = MOST, star = null }) {
  const why = scene && whyNotScene(video, scene);
  if (why) throw fail(why, 409);
  const project = scene ? oneScene(video, scene) : video;
  const more = await around(project, mode, { voice, options: { look }, star });
  return Object.entries(VARIABLES).filter(([, v]) => !scene || v.eyes).map(([id, { name, about, part }]) => { const not = whyNotVary(id, project, more); return { id, name, about, part, not, takes: not ? null : whatItTakes(id, { project, mode, look, many, scene, more }), says: project && saysAgain(id, project, many) }; });
}

// The one that comes finished with the app, for the page. minutes: about how long this Mac takes, or null before its first picture and clip.
export function firstExperiment() {
  const { needs, ...first } = FIRST;
  const { quality } = sanitizeOptions(startIn({ mode: first.mode, options: { look: first.look } }).options);
  const minutes = roughMinutes({ ...needs, quality });
  return { ...first, minutes: minutes && minutes + AROUND };
}

// ---------- Starting one ----------
// wants: { mode, variable, idea, base: the id of a finished video, scene: of the film with a direction, many: 2 or 3, wish, niche, audience, feeling, options, cast,
// minutes, tries }
export async function startExperiment(asked, { origin = 'person' } = {}) {
  // A new meeting is put together so that it can be animated in all three ways, see autopilot/own.js.
  const wants = !asked.base && asked.mode === OWN ? { ...asked, way: 'hybrid', madeUp: asked.madeUp === true || settings().madeUp } : asked;
  const { variable, base = null, scene = null, many = 3 } = wants;
  if (variable === 'way' && wants.madeUp !== true) throw fail('Say first that nobody in this scene is a real person. The video AI never animates a real person.');
  const video = base && (store.getProject(base) ?? (() => { throw fail('This video is not there any more.', 404); })());
  const open = scene && (whyNotScene(video, scene) ?? (VARIABLES[variable]?.eyes ? null : 'This is the same in every scene of your film, so it can\'t be compared in one of them.'));
  if (open) throw fail(open, 409);
  const from = scene ? oneScene(video, scene) : video;
  const mode = from ? modeIn(from) : wants.mode;
  if (!from && !Object.hasOwn(CAN_MAKE, mode)) throw fail('Choose what kind of video it is.');
  if (from && !from.scenes?.length) throw fail('This video has no scenes yet.');
  const why = whyNotVary(variable, from, await around(from, mode, wants));
  if (why) throw fail(why, 409);
  const lacks = from ? null : await whyNotHere(mode, { written: !!openingsFor(wants), wants }) ?? (mode === OWN ? whyNotThis({ ...wants, who: settings().who }) : null);
  if (lacks) throw fail(lacks, 409);
  const id = newId();
  const { name } = VARIABLES[variable];
  const title = `${name}: ${scene ? `${video.title}, scene ${video.scenes.findIndex((s) => s.id === scene) + 1}` : from ? from.title : wants.idea ? storyName(wants.idea) ?? short(wants.idea) : modeName(mode)}`;
  const wish = [wants.niche && `It is about ${plain(wants.niche)}.`, wants.audience && `It is for ${plain(wants.audience)}.`, wants.feeling && `At the end it should feel ${plain(wants.feeling)}.`, wants.wish].filter(Boolean).join(' ').slice(0, 600);
  const kept = { ...wants, mode, wish, many: Math.min(MOST, Math.max(2, Math.round(Number(many)) || 2)), seconds: TEST_SECONDS };
  add('experiments', { id, at: now(), title, wants: kept, variable, state: 'making' });
  const job = addJob({ kind: 'experiment', title, wants: kept, experiment: id, origin });
  return { id, job };
}
const plain = (text) => String(text).replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '').slice(0, 160);
const short = (text) => (text.length > 60 ? `${text.slice(0, 57)}...` : text);

// ---------- The steps ----------
const given = (me) => !!me.job.wants.base;
const unlessGiven = (step) => ({ ...step, skip: (me) => given(me) || !!step.skip?.(me) });
const drawn = (project) => isFilm(project.options) || isStage(project.options) || isComposite(project.options);
const spokenIn = (project) => project.scenes.filter((s) => s.narration?.trim());

const WORDS = 2.6; // a second, for a voice that hasn't said the line yet
const AIR = 0.35;
// The clips are filmed long enough for the longest version, or its picture would stand still while the voice goes on. Where somebody knows
// already how long the voice takes, runs.js counts with the seconds. This is for all others.
function makeRoom(p, room) {
  for (const s of p.scenes) if (room[s.id] > 1 && !drawn(p) && !currentClip(p, s)) s.durationSec = Math.max(s.durationSec, lengthFor(howMany(s.narration) * room[s.id] / WORDS, { most: LIMITS.maxDuration }));
}
// How many words the scene of this line has time for: until its clip is over, or as long as a clip can be.
function timeFor(project, scene) {
  if (isComposite(project.options)) return Math.max(1, scene.durationSec - (scene.sayAt ?? 0.5) - AIR) * WORDS;
  if (drawn(project)) return Infinity;
  const said = currentSpeech(project, scene)?.seconds;
  return ((currentClip(project, scene) ? scene.durationSec : LIMITS.maxDuration) - AIR) * (said ? howMany(scene.narration) / said : WORDS);
}

// Another first or last line has to be said. When the voice of this video may not be asked for it, a free one would say all of that version,
// and the one that stays as it is would keep the better voice. So then a free one says everything in all of them. Gives whether that is so.
const ONE_VOICE = 'Two voices would be a second difference.';
// Why no voice from ElevenLabs may be asked here, or null.
const notAsked = (wants) => { const { but, why } = limitsFor(wants); return !canPerform() ? whyNot() : but.includes('voice') ? null : why; };
const steppedIn = (p) => (isEleven(p.options.voice) ? p.spare ?? null : null);
async function speaksFree(p, wants) {
  const why = notAsked(wants);
  if (!why) return false;
  if (isNarrated(p.options)) {
    const by = p.scenes.map((s) => p.media?.[s.id]?.take).filter(Boolean).map((t) => t.by || 'sean');
    if (!by.includes('sean')) return false;
    for (const s of p.scenes) delete p.media?.[s.id]?.take;
    return true;
  }
  if (!isEleven(voiceNow(p))) return false;
  p.spare = { voice: await spareVoice(), why };
  return true;
}

const shared = {
  id: 'shared', name: 'Make what stays the same', says: 'Making what is the same in every version',
  async does(me) {
    const { wants } = me.job;
    const x = mine(me);
    // A video of somebody's own is copied first, so that nothing in it is touched.
    if (wants.base && !me.job.project) {
      const video = store.getProject(wants.base);
      if (!video) throw me.final('The video for this experiment is not there any more.');
      const gone = wants.scene && whyNotScene(video, wants.scene);
      if (gone) throw me.final(gone);
      const base = wants.scene ? oneScene(video, wants.scene) : video;
      const copy = copyOf(base, { title: 'What the versions have in common', lab: { experiment: x.id } });
      if (!wants.scene && onlyBegins(base, x.variable)) {
        store.saveProject(begins(copy, x.variable));
        const { scene = 0 } = VARIABLES[x.variable].shows?.(base) ?? {};
        if (isComposite(copy.options)) me.note(`Only ${scene ? '' : 'the first '}${Math.round(secondsOf({ ...copy, exports: [] }))} seconds of "${base.title}" are compared${scene ? `, from scene ${scene + 1} on` : ''}.`);
        else if (copy.later) me.note(`Only the beginning of "${base.title}" is compared, its first ${copy.scenes.length} scenes.`);
      }
      me.set({ project: copy.id });
    }
    const { id } = projectOf(me);
    const { shares, writes } = VARIABLES[x.variable];
    // What can't be compared in this story is said before anything is painted, and not after an hour.
    const why = whyNotVary(x.variable, projectOf(me), await around(projectOf(me), modeIn(projectOf(me)), wants));
    if (why) throw me.final(why);
    const { lines } = me.kept ?? me.keep({ lines: writes ? await writeLines(me, projectOf(me), writes, x.wants.many - 1) : [] });
    if (writes && !lines.length) throw me.final('Gemma did not write another line that could be used. Start it once more.');
    const ours = projectOf(me);
    if (writes && wants.base && await speaksFree(ours, wants)) me.note(`Every version is spoken by a free voice, because ${notAsked(wants)}. ${ONE_VOICE}`);
    const room = roomFor(x.variable, ours, lines.slice(0, x.wants.many - 1));
    makeRoom(ours, room);
    store.saveProject({ ...ours, from: 'lab', lab: { experiment: x.id, room } });
    // Their own scenes are shown beside their originals once, and not again for every version.
    if (shares && isComposite(ours.options) && !allHaveYes(projectOf(me))) await me.run(id, { kind: 'pictures' });
    if (shares && !drawn(projectOf(me))) {
      if (projectOf(me).scenes.some((s) => !currentPicture(projectOf(me), s))) await me.run(id, { kind: 'pictures' });
      // A mistake in here would be in every version.
      await mend(id, me, { see: seePictures(id, me), most: Math.min(2, wants.tries ?? 2), job: me.job.id, aside: false });
    }
    if (shares === 'film') await me.run(id, { kind: 'video' });
    if (x.variable === 'way') await readyForAi(id, me, { madeUp: wants.madeUp === true, twins: false });
    return { shares, lines };
  },
};

// Other first or last lines, by Gemma, or the ones that came with the first experiment. The best ones on paper take part, and the one that is
// there now is always version A. Lines that the scene has no time for only come when there are no others.
// The real Gemma goes on with whatever it reads last. With the numbered story there it wrote the whole story once more, 4 of 4 times. With the
// story first and what is wanted behind it, it wrote what was asked for, 6 of 6 times.
const ENDINGS = (lines, count) => ({
  max_tokens: 60 + count * 40, temp: 0.9,
  system: `You write the last line of very short stories.

A finished story goes like this:
${lines.slice(0, -1).map((l) => `- ${l}`).join('\n')}

It ends with this line:
"${lines.at(-1)}"`,
  user: `Write ${count} other last lines for this story. Each of them takes the place of "${lines.at(-1)}", and right before it comes "${lines.at(-2) ?? lines[0]}" So it has to be true for this story, with nobody and nothing in it that the story does not have.
- Each shows what is different now, as one thing that can be seen or heard. Never say what it means.
- Each uses something that was there from the beginning.
- At most 14 words, easy to say out loud.

Answer with ${count} lines, numbered 1 to ${count}, and nothing else. Do not write the rest of the story again.`,
});
async function writeLines(me, project, what, many) {
  const scenes = spokenIn(project);
  const ready = what === 'openings' && openingsFor({ idea: project.idea, first: scenes[0].narration });
  if (ready) return ready;
  const most = timeFor(project, what === 'openings' ? scenes[0] : scenes.at(-1));
  const fitting = (texts) => [...texts.filter((t) => howMany(t) <= most), ...texts.filter((t) => howMany(t) > most)];
  const whole = [...scenes, ...(project.later ?? [])].map((s) => s.narration).filter((t) => t?.trim());
  const script = { mode: modeIn(project), lines: whole, seconds: project.scenes.reduce((n, s) => n + s.durationSec, 0) + (project.later ?? []).reduce((n, s) => n + s.durationSec, 0) };
  return me.think(what === 'openings' ? 'Writing other first lines' : 'Writing other last lines', (run, letBy) => withWriter((stop) => { run.kill = stop; }, async (free) => {
    let found = [];
    // It is asked once more when there are too few of them that can be used.
    for (let n = 0; n < 2 && found.length < many; n += 1) {
      if (n) letBy();
      const fresh = newLines([...found, ...readOpenings(await free.ask(what === 'openings' ? openingPrompt({ ...script, count: 6 }) : ENDINGS(whole, 6)), 8)], whole);
      found = what === 'openings' ? rankOpenings(script, fresh).filter((o) => !o.now).map((o) => o.text) : fresh;
    }
    return fitting(found);
  }));
}
const versions = {
  id: 'versions', name: 'Change one thing', says: 'Making the versions',
  async does(me) {
    const x = mine(me);
    if (versionsOf(x.id).length) return { many: versionsOf(x.id).length };
    const project = projectOf(me);
    const variable = VARIABLES[x.variable];
    const more = await around(project, modeIn(project), me.job.wants);
    const choices = variable.writes
      ? [{ label: `"${spokenIn(project).at(variable.writes === 'openings' ? 0 : -1).narration}"`, change: {} }, ...me.gave('shared').lines.map((text) => ({ label: `"${text}"`, change: variable.writes === 'openings' ? { first: text } : { last: text } }))]
      : choicesFor(x.variable, project, more);
    const some = choices.slice(0, x.wants.many);
    if (some.length < 2) throw me.final('There is nothing to compare in this video, because it is like that already.');
    me.check();
    for (const [i, { label, change: what }] of some.entries()) {
      const copy = copyOf(project, { title: `${x.title}, version ${LETTERS[i]}`, change: what, lab: { experiment: x.id, letter: LETTERS[i] } });
      add('versions', { id: newId(), experiment: x.id, letter: LETTERS[i], label, change: { ...what, differs: differences(project, copy) }, project: copy.id });
    }
    edit('experiments', x.id, { story: { title: store.getProject(x.wants.base ?? '')?.title ?? project.title, idea: project.idea, lines: project.scenes.map((s) => s.narration) } });
    return { many: some.length };
  },
};
const make = {
  id: 'make', name: 'Make every version', says: 'Making the versions',
  async does(me) {
    const x = mine(me);
    const save = (part) => me.keep({ ...me.kept, ...part });
    let done = me.kept?.done ?? [];
    const work = async (what, does) => {
      for (const v of versionsOf(x.id)) {
        if (v.error || done.includes(`${what} ${v.id}`)) continue;
        me.say(`Making version ${v.letter}: ${v.label}`);
        try {
          await does(v);
        } catch (err) {
          me.check();
          if (!err.failed) throw err;
          // One version that doesn't work is no reason to lose the others.
          edit('versions', v.id, { error: err.message });
          me.note(`Version ${v.letter} could not be made: ${err.message}`, { level: 'warn' });
        }
        done = save({ done: [...done, `${what} ${v.id}`] }).done;
      }
    };
    // First all pictures and then all clips, so the big models are loaded as seldom as possible.
    if (!VARIABLES[x.variable].shares && !drawn(projectOf(me))) await work('pictures', (v) => me.run(v.project, { kind: 'pictures' }));
    await work('film', async (v) => {
      await me.run(v.project, { kind: 'video' });
      const other = VARIABLES[x.variable].part === 'voice' && steppedIn(store.getProject(v.project));
      if (other) throw Object.assign(new Error(`Another voice had to step in, because ${other.why}.`), { failed: true });
    });
    // The voice of a plan can fall out in the middle, for example when its credits are used up. Then the free one that stepped in speaks in
    // every version, or the voice would be a second difference.
    const there = () => versionsOf(x.id).filter((v) => !v.error).map((v) => store.getProject(v.project));
    let fell = me.kept?.fell;
    if (!fell && there().some((p) => !steppedIn(p)) && (fell = there().map(steppedIn).find(Boolean))) {
      save({ fell });
      me.note(`Every version is spoken by a free voice now, because ${fell.why}. ${ONE_VOICE}`, { level: 'warn' });
    }
    if (fell) {
      for (const { spare, ...p } of there()) if (p.options.voice !== fell.voice) store.saveProject({ ...p, options: { ...p.options, voice: fell.voice } });
      await work('voice', (v) => me.run(v.project, { kind: 'video' }));
    }
    const left = versionsOf(x.id).filter((v) => !v.error);
    if (left.length < 2) throw me.final('Fewer than two versions could be made, so there is nothing to compare.');
    for (const v of left) edit('versions', v.id, { file: store.getProject(v.project).exports[0].file });
    return { made: left.length };
  },
};
const look = {
  id: 'look', name: 'Check every version', says: 'Looking at the versions',
  async does(me) {
    const x = mine(me);
    const all4 = versionsOf(x.id).filter((v) => !v.error);
    if (x.wants.scene) {
      for (const v of all4.filter((o) => !o.checks)) {
        const checks = await me.think(`Comparing version ${v.letter} with your pictures`, (run) => checksFor(x, v, { onChild: (child) => { run.kill = () => child.kill('SIGKILL'); if (run.stopping) run.kill(); } }), { alone: false });
        edit('versions', v.id, { checks });
      }
      return { looked: all4.length };
    }
    // When the words are the same, the story is only judged once, so that only what was changed can make a difference.
    let like = null;
    for (const v of all4) {
      if (v.inspection) { like ??= v.inspection; continue; }
      me.say(`Looking at version ${v.letter}`);
      const id = await inspectVideo(v.project, me, { file: v.file, job: me.job.id, experiment: x.id, like });
      like ??= id;
      const row = inspectionOf(id);
      const { report } = row;
      const weak = Object.values(report.findings).filter((f) => f.state === 'found').map((f) => ({ id: f.id, name: CHECKS[f.id].name, text: f.items[0]?.text ?? '', sure: f.sure, at: f.items.map((i) => i.n).filter(Boolean) }));
      edit('versions', v.id, { inspection: id, weak });
      me.note(`Version ${v.letter}: ${inWords(row).toLowerCase()}${weak.length ? `, and ${weak.length === 1 ? 'one thing' : `${weak.length} things`} to look at: ${list(weak.map((w) => w.name.toLowerCase()))}` : ''}.`);
    }
    return { looked: all4.length };
  },
};
const compare = {
  id: 'compare', name: 'Lay them next to each other', says: 'Comparing the versions',
  async does(me) {
    const x = mine(me);
    const there = versionsOf(x.id).filter((v) => !v.error).map((v) => ({ ...v, row: v.inspection && inspectionOf(v.inspection) }));
    const pairs = pairsOf(there);
    const what = { hook: 'opening', ending: 'story' }[x.variable] ?? null;
    const liked = evidence();
    const votes = pairs.flatMap(([a, b]) => [...(x.wants.scene ? votesOfChecks(a, b) : votesOf(a, b)), tasteVote(x.variable, x.wants.mode, a, b, { from: liked })].filter(Boolean).map((v) => ({ ...v, first: a.id, second: b.id })));
    if (what && writerModelDir()) {
      await me.think('Gemma compares the versions', (run, letBy) => withWriter((stop) => { run.kill = stop; }, async (free) => {
        const said = [];
        for (const [a, b] of pairs) { letBy(); const v = await wordsVote(a, b, free.ask, what); if (v) said.push({ ...v, first: a.id, second: b.id }); }
        return said;
      })).then((said) => votes.push(...said));
    }
    change("DELETE FROM comparisons WHERE experiment = ? AND by_whom <> 'you'", x.id);
    for (const v of votes) add('comparisons', { at: now(), experiment: x.id, aspect: v.aspect, by_whom: v.by, first: v.first, second: v.second, chose: v.chose, sure: v.weight, why: v.why });
    const { picked, sure, points, reasons } = decide(there.map((v) => v.id), votes);
    edit('experiments', x.id, { picked, sure, reasons: { points, reasons } });
    return { picked, sure };
  },
};
const tidy = {
  id: 'tidy', name: 'Repair and save the strongest', says: 'Saving the strongest version',
  async does(me) {
    const x = mine(me);
    const v = versionsOf(x.id).find((o) => o.id === x.picked);
    let repaired = null;
    if (v) change('UPDATE versions SET kept = (id = ?) WHERE experiment = ?', v.id, x.id);
    // In a scene of the film nothing is repaired, because then more than the one thing would be different.
    if (v && !x.wants.scene) {
      const row = inspectionOf(v.inspection);
      const first = { id: row.id, file: row.file, percent: row.report.score.percent, stops: row.critical, band: row.band, faults: faultsOf(row) };
      const see = seeFilm(v.project, me, { job: me.job.id, experiment: x.id });
      const after = await mend(v.project, me, { see, first, most: Math.min(3, me.job.wants.tries ?? 3), job: me.job.id, twins: false });
      if (after.rounds) { const final = await settle(v.project, me, { see, last: after, first }); repaired = { file: final.file, percent: final.percent, before: first.percent, stuck: after.stuck }; }
    }
    edit('experiments', x.id, { state: 'done' });
    me.set({ result: { experiment: x.id, picked: x.picked, repaired, stuck: repaired?.stuck ?? [] } });
    // What the app chose is not said here, because the person chooses first.
    me.note('The versions are ready. Watch them and choose the one that you like best.', { level: 'good' });
  },
};
const TOLD = [research, ideas, ideaOk, story, storyOk]; // what a story needs that isn't there yet
register('experiment', { name: 'Experiment', steps: [...TOLD.map(unlessGiven), shared, versions, make, look, compare, tidy] });

// ---------- What a person chooses ----------
export const NONE = 'none'; // "I see no difference"
export function chooseVersion(id, version, { words = '' } = {}) {
  const x = rowOf(id);
  const there = versionsOf(id).filter((v) => !v.error);
  if (x.state !== 'done') throw fail('The versions are not ready yet.', 409);
  if (version !== null && version !== NONE && !there.some((v) => v.id === version)) throw fail('This version is not there any more.', 404);
  change("DELETE FROM comparisons WHERE experiment = ? AND by_whom = 'you'", id);
  change("DELETE FROM feedback WHERE experiment = ?", id);
  // Whoever has seen what the app thinks no longer chooses freely, and that stays written down.
  edit('experiments', id, { mine: version, mine_at: version && now(), blind: x.blind ?? (version ? 1 : null), note: String(words).replace(/\s+/g, ' ').trim().slice(0, 500) || null });
  if (!version) return describeExperiment(id);
  if (version !== NONE) for (const v of there) if (v.id !== version) add('comparisons', { at: now(), experiment: id, aspect: 'you', by_whom: 'you', first: version, second: v.id, chose: version, sure: 1, why: words || null });
  const { project, file } = there.find((v) => v.id === version) ?? {};
  add('feedback', { at: now(), project: project ?? null, file: file ?? null, experiment: id, mode: x.wants.mode, kind: 'version', value: 1, words: words || null, about: VARIABLES[x.variable].part });
  if (x.picked && x.picked !== version) note(`You and the app chose different versions in "${x.title}". Its reasons count a little less from now on.`);
  return describeExperiment(id);
}
export function showChoice(id) {
  const x = rowOf(id);
  if (x.blind === null && !x.mine) edit('experiments', id, { blind: 0 });
  return describeExperiment(id);
}

// Takes a version over into somebody's own videos, where it can be opened, changed and made longer. In its experiment it stays as well.
export function keepVersion(id, version) {
  const x = rowOf(id);
  const v = versionsOf(id).find((o) => o.id === version);
  const project = v && store.getProject(v.project);
  if (!project) throw fail('This version is not there any more.', 404);
  if (project.from === 'lab') {
    store.saveProject({ ...project, from: 'autopilot', title: x.story?.title ?? project.title });
    note(`Version ${v.letter} of "${x.title}" is one of your videos now.`, { level: 'good' });
  }
  return describeExperiment(id);
}

// Puts a version of a scene into the film that it comes from, see film.js.
export function putIntoFilm(id, version) {
  const x = rowOf(id);
  if (!x.wants.scene) throw fail('This experiment is not about a scene of your film.', 409);
  if (x.state !== 'done') throw fail('The versions are not ready yet.', 409);
  takeIntoFilm(x, versionsOf(id), version);
  return describeExperiment(id);
}

// ---------- For the page ----------
const urlOf = (v) => { const film = store.getProject(v.project)?.exports?.find((e) => e.file === v.file); return film?.url ?? null; };
export function describeExperiment(id, { whole = true } = {}) {
  const x = rowOf(id);
  const job = one('SELECT id, state, step, note, error, worked FROM jobs WHERE experiment = ? ORDER BY made DESC', id);
  const { name, about, part } = VARIABLES[x.variable];
  const ready = x.state === 'done';
  const told = ready && (x.mine !== null || x.blind === 0); // whether the app may say what it thinks
  const there = versionsOf(id);
  const letter = (v) => there.find((o) => o.id === v)?.letter ?? null;
  const base = { id, at: x.at, title: x.title, mode: x.wants.mode, variable: { id: x.variable, name, about, part }, state: job && ['failed', 'stopped', 'paused', 'asking'].includes(job.state) ? job.state : ready ? 'done' : 'making', job, mine: x.mine, minesLetter: letter(x.mine), told, picked: told ? x.picked : null, pickedLetter: told ? letter(x.picked) : null, blind: x.blind, note: x.note };
  if (!whole) return { ...base, many: there.length };
  return {
    ...base, film: ready && x.wants.scene ? inTheFilm(x, there) : null, story: x.story, wants: x.wants, steps: job ? stepsFor(job, !!x.wants.scene) : [], sure: told ? x.sure : null, reasons: told ? x.reasons?.reasons ?? [] : null, points: told ? x.reasons?.points ?? {} : null,
    versions: there.map((v) => {
      const row = told && v.inspection ? inspectionOf(v.inspection) : null;
      return { id: v.id, letter: v.letter, label: v.label, differs: v.change.differs ?? [], project: store.getProject(v.project) ? v.project : null, taken: (store.getProject(v.project)?.from ?? 'lab') !== 'lab', url: v.file ? urlOf(v) : null, error: v.error, kept: told && !!v.kept, weak: told ? v.weak ?? [] : null, inspection: told ? v.inspection : null, percent: row?.percent ?? null, points: row?.report.score.points ?? null, of: row?.report.score.of ?? null, band: row && { id: row.band, ...BANDS[row.band] }, ...(x.wants.scene && { checks: told ? v.checks ?? [] : null, seconds: store.getProject(v.project)?.scenes[0]?.durationSec ?? null }) };
    }),
    votes: told ? all("SELECT aspect, by_whom, first, second, chose, sure, why FROM comparisons WHERE experiment = ? AND by_whom <> 'you' ORDER BY id", id).map((v) => ({ aspect: aspectName(v.aspect), by: v.by_whom, first: letter(v.first), second: letter(v.second), chose: letter(v.chose), sure: v.sure, why: v.why })) : null,
  };
}
// scene: it is about one scene of the film, so there is no story to write and nothing to repair.
function stepsFor(job, scene) {
  const rows = new Map(all('SELECT name, state FROM steps WHERE job = ?', job.id).map((s) => [s.name, s.state]));
  return stepsOf('experiment').filter((s) => !scene || !TOLD.some((t) => t.id === s.id)).map((s) => ({ ...s, ...(scene && s.id === tidy.id && { name: 'Get them ready for you' }), state: rows.get(s.id) ?? 'waiting' }));
}

export function describeLab() {
  if (!isThere()) return { experiments: [], agreement: { of: 0, same: 0 }, trust: [], disagreements: [] };
  const rows = all('SELECT id, title, picked, mine, note, mine_at FROM experiments ORDER BY at DESC LIMIT 60');
  const both = rows.filter((r) => r.picked && r.mine && r.mine !== NONE);
  return {
    experiments: rows.map((r) => describeExperiment(r.id, { whole: false })),
    agreement: { of: both.length, same: both.filter((r) => r.picked === r.mine).length },
    trust: all("SELECT DISTINCT aspect FROM comparisons WHERE by_whom <> 'you'").map(({ aspect }) => ({ aspect: aspectName(aspect), ...trustIn(aspect) })).filter((t) => t.of),
    disagreements: both.filter((r) => r.picked !== r.mine).slice(0, 10).map((r) => { const v = versionsOf(r.id); const of = (id) => v.find((o) => o.id === id); return { id: r.id, title: r.title, yours: of(r.mine)?.label, its: of(r.picked)?.label, note: r.note }; }),
  };
}

// What the Autopilot tries out by itself: the weakest part of the newest video that nobody has tried anything with yet.
const TRY = { hook: 'hook', editing: 'pace', animation: 'camera', sound: 'sound', character: 'reference' };
export async function nextExperiment() {
  if (!isThere()) return null;
  const tried = new Set(all('SELECT wants FROM experiments').map((x) => x.wants?.base).filter(Boolean));
  const [last, before] = all('SELECT variable FROM experiments ORDER BY at DESC LIMIT 2').map((x) => x.variable);
  const enough = last === before ? last : null; // the same thing twice in a row, so another one gets its turn when it can
  for (const row of all('SELECT * FROM inspections WHERE experiment IS NULL ORDER BY at DESC LIMIT 6')) {
    const project = store.getProject(row.project);
    if (!project || tried.has(project.id) || project.from !== 'autopilot' || (isStage(project.options) && !canDraw())) continue;
    const weak = weakStory(row).some((f) => f.id === 'hook') ? 'hook' : null;
    const parts = row.report.score.parts.filter((p) => p.of > 0 && TRY[p.id]).sort((a, b) => a.points / a.of - b.points / b.of).map((p) => TRY[p.id]);
    const more = await around(project, modeIn(project));
    // What somebody has already said clearly needs no experiment, and where nothing is weak it is what is least known about their taste.
    const open = leastKnown(modeIn(project));
    const can = [...new Set([weak, ...parts.filter((v) => !['pace', 'camera', 'hook'].includes(v) || open.includes(v)), ...open])].filter((v) => v && !whyNotVary(v, project, more));
    const variable = can.find((v) => v !== enough) ?? can[0];
    if (variable) return { base: project.id, variable, many: 2 };
  }
  return null;
}
export { BY_WORDS };
