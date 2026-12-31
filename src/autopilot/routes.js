// What the pages of the Autopilot, the AI Lab and the report of a video ask the server for. Every one of these gives something that can be
// sent as it is, or throws an error with a sentence for the page. Where there is nothing under an address it gives undefined.
import { WAYS } from '../animate/index.js';
import { TEST_SECONDS } from '../beginning.js';
import { listModes, MODES, saveUsual } from '../modes.js';
import { canPerform } from '../elevenlabs.js';
import { measuredByScene } from '../inspect/by-scene.js';
import { canInspect, describeInspection, directionNow, filmIn, inspectionOf, lookAtScene, newestFor, workOutAgain } from '../inspect/index.js';
import { changePoints, describePoints } from '../inspect/points.js';
import { needProfile } from '../library.js';
import { filmToCompare } from '../lab/film.js';
import { chooseVersion, describeExperiment, describeLab, firstExperiment, keepVersion, MOST, putIntoFilm, showChoice, startExperiment, variablesFor } from '../lab/index.js';
import { describeChanges, makeOtherwise } from '../lab/otherwise.js';
import { describeTest, startTest, stopTest, testInShort, testRuns } from '../mactest/index.js';
import { reportText } from '../mactest/report.js';
import { list } from '../production/words.js';
import { describeSight } from '../sight/table.js';
import { bringTool, stopBringing } from '../sight/tools.js';
import * as store from '../storage.js';
import { LOOKS } from '../storyboard.js';
import { isEleven, nameOf as voiceName, voiceNow } from '../voices.js';
import { inFifties, lettersOf } from './credits.js';
import { all, isThere, one } from './db.js';
import { makeBetter, makeNext, takeLine, worksOn } from './directed.js';
import { addJob, answer, emergency, goOn, jobFirst, pauseJob, startAgain, stopEverything, stopJob, turnOn } from './engine.js';
import { partsAsked, tell } from './feedback.js';
import { describeFilmed, startFilmed } from './filmed.js';
import { goingOn } from './going-on.js';
import { CAN_MAKE, changeSettings, needsPage, settings, whyNotHere } from './guard.js';
import { describeAutopilot, describeJob, describeLearned, describeVideos, planVoice } from './index.js';
import { nameOf, report } from './learning.js';
import { filmLetter, letter } from './letter.js';
import { canMend, faultsOf, toMend } from './mend.js';
import { describePlayers, isPut, OWN, whyNotThis } from './own.js';
import { deleteSpare, describeRoom } from './room.js';
import { catchUp, countVideo, describeTaste, state } from './taste.js';
import { describeTeam } from './team.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const text = (value, most) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, most);
const number = (value, from, to) => (value === undefined || value === null || value === '' ? undefined : Math.min(to, Math.max(from, Math.round(Number(value)) || from)));

// m: GET, POST or PUT. parts: what stands after /api/autopilot. query: what stands behind the question mark. read(): the body.
// Everything that the page shows, and how far the test of this Mac is.
const everything = async () => ({ ...await describeAutopilot(), test: testInShort() });
export async function autopilotRoute(m, [a, b], query, read) {
  if (!a && m === 'GET') return everything();
  if (a === 'settings' && m === 'PUT') { changeSettings(await read()); return everything(); }
  if (a === 'on' && m === 'PUT') {
    const { on } = await read();
    if (on === true && settings().mode === 'manual') {
      if (!emergency()) throw fail('Choose Copilot or Internal Autopilot first. In Manual mode it starts nothing by itself.', 409);
      startAgain(); // only what the emergency stop has put aside goes on, and it still starts nothing by itself
    } else turnOn(on === true);
    return everything();
  }
  if (a === 'emergency' && m === 'POST') { if (testRuns()) stopTest(); await stopEverything(); return everything(); }
  // One video right now, from somebody's own idea or without one. This works in every mode.
  if (a === 'jobs' && !b && m === 'POST') {
    const { mode, idea, wish, free, voice, way, star } = await read();
    if (!Object.hasOwn(CAN_MAKE, mode)) throw fail('Choose what kind of video it is.');
    const own = text(idea, 600);
    // With somebody's own characters: who plays, and how they are brought to life.
    const who = mode === OWN ? { way: Object.hasOwn(WAYS, way) ? way : settings().way, ...(star && { star: needProfile(String(star)).id }) } : {};
    const lacks = await whyNotHere(mode, { wants: { free: free === true, ...who } }) ?? (isPut({ mode, ...who }) ? whyNotThis({ ...who, idea: own, who: settings().who }) : null);
    if (lacks) throw fail(lacks, 409);
    addJob({ kind: 'video', title: own ? (own.length > 60 ? `${own.slice(0, 57)}...` : own) : `A new video: ${nameOf(mode)}`, wants: { mode, ...who, idea: own || undefined, wish: text(wish, 500) || settings().wish, seconds: settings().seconds, free: free === true, voice: voice === true } });
    return everything();
  }
  // What the app can change by itself in a scene that somebody isn't content with, see src/lab/otherwise.js.
  if (a === 'film' && m === 'GET') return { changes: describeChanges(query.get('scene'), query.get('of')) };
  // The next scene of the film that somebody has a direction for, or a certain one of them, see directed.js.
  // film: the scene that the video AI shall film, or 'all'. join: all scenes are joined as they are. voice: the voice that the page has named says their lines.
  // hear: what was said is heard once more, and a line can be said in another way. take: the line of a scene as it was said in this file, when it was said several times. silent: the film is made without them, and false takes that back.
  // change: one of the changes above, and the scene is made again with it.
  // better: every scene in which the app draws something better by now is made once more.
  // of: the film on whose page it was pressed. show: nothing is made, somebody only wants to see how far that one is.
  if (a === 'film' && m === 'POST') {
    const { of, show, scene, film, join, voice, hear, take, silent, change, better } = await read();
    worksOn(of ? String(of) : null, { looks: show === true });
    if (show === true) return everything();
    if (better === true) makeBetter();
    else if (change) makeOtherwise(String(scene ?? ''), String(change));
    else if (take) takeLine(String(scene ?? ''), String(take));
    else await makeNext({ scene: scene ? String(scene) : null, film: film ? String(film) : null, join: join === true, voice: voice === true, hear: hear === true, silent: typeof silent === 'boolean' ? silent : null });
    return everything();
  }
  if (a === 'jobs' && b && m === 'PUT') {
    const { what, yes, words, pick, read: seen, scenes } = await read();
    const about = Array.isArray(scenes) ? scenes.slice(0, 100).map(String) : [];
    const does = { pause: pauseJob, 'go-on': goOn, stop: stopJob, first: jobFirst, answer: (id) => answer(id, { yes: yes === true, words, pick: pick === undefined || pick === null || pick === '' ? null : String(pick), read: seen === true, scenes: about }) }[what];
    if (!does) throw fail('unknown change');
    does(b);
    return everything();
  }
  if (a === 'videos' && m === 'GET') return describeVideos();
  if (a === 'next' && m === 'GET') return goingOn();
  if (a === 'learned' && m === 'GET') return describeLearned();
  if (a === 'taste' && m === 'GET') { catchUp(); return describeTaste(query.get('mode')); }
  // What somebody says about their taste themselves, or a video that should not count for it.
  if (a === 'taste' && m === 'PUT') {
    const { mode, aspect, choice = null, project, file, counts } = await read();
    if (project) countVideo(String(project), String(file ?? ''), counts === true); else state(String(mode), String(aspect), choice === null ? null : String(choice));
    return describeTaste(mode);
  }
  if (a === 'points' && m === 'GET') return describePoints();
  if (a === 'points' && m === 'PUT') { changePoints(await read()); return describePoints(); }
  if (a === 'room' && m === 'GET') return describeRoom();
  if (a === 'room' && b === 'spare' && m === 'DELETE') return deleteSpare();
  // A suggestion that somebody wants for every new video of this kind. Nothing else in its settings is touched.
  if (a === 'advice' && m === 'PUT') {
    const { mode, change } = await read();
    if (mode === OWN && Object.hasOwn(WAYS, change?.way)) { changeSettings({ way: change.way }); return describeLearned(); }
    const now = listModes().modes.find((x) => x.id === mode)?.settings;
    if (!now || !change || typeof change !== 'object') throw fail('This suggestion can\'t be used here.');
    saveUsual(mode, { setup: now.setup, options: { ...now.options, ...change } });
    return describeLearned();
  }
  if (a === 'report' && m === 'GET') {
    const day = query.get('day');
    const at = /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') ? new Date(`${day}T12:00:00`) : new Date();
    if (Number.isNaN(at.getTime())) throw fail('This day is not in the calendar.');
    return report(at);
  }
  // The test of this Mac, see src/mactest. Its report is a file, see server.js.
  if (a === 'test' && m === 'GET') return b === 'text' ? { text: reportText() } : describeTest();
  if (a === 'test' && m === 'POST') {
    const { what } = await read();
    if (what === 'stop') stopTest();
    else if (what === 'start' || what === 'again') startTest({ fresh: what === 'again' });
    else throw fail('unknown change');
    return describeTest();
  }
  // What the app can notice about movement, faces and things, and the three free tools for it, see src/sight. One is fetched only after a press.
  if (a === 'sight' && m === 'GET') return describeSight();
  if (a === 'sight' && m === 'POST') {
    const { what, tool } = await read();
    if (what === 'stop') await stopBringing(); else if (what === 'get') bringTool(String(tool)); else throw fail('unknown change');
    return describeSight();
  }
  if (a === 'letter' && m === 'GET') return { text: await letter({ experiment: query.get('experiment') }) };
  if (a === 'inspections' && b && m === 'GET') return describeInspection(isThere() ? inspectionOf(b) : null) ?? (() => { throw fail('This report is not there any more.', 404); })();
  return undefined;
}

// What stands after /api/lab.
export async function labRoute(m, [a, b], query, read) {
  if (!a && m === 'GET') {
    return { ...describeLab(), film: filmToCompare(), only: settings().only, first: firstExperiment(), most: MOST, seconds: TEST_SECONDS, kinds: Object.keys(CAN_MAKE).map((id) => ({ id, name: nameOf(id), page: needsPage(id), looks: CAN_MAKE[id].own ? [] : (MODES[id].looks ?? []).map((l) => ({ id: l, name: LOOKS[l]?.label ?? l })), ...(CAN_MAKE[id].own && { own: true }) })), own: { players: describePlayers(settings()).filter((p) => !p.why.hybrid).map(({ id, name }) => ({ id, name })), madeUp: settings().madeUp }, voice: planVoice(), claude: settings().claude && settings().dollars > 0 };
  }
  if (a === 'variables' && m === 'GET') {
    const base = query.get('base') && store.getProject(query.get('base'));
    const mode = query.get('mode');
    if (!base && !Object.hasOwn(CAN_MAKE, mode)) throw fail('Choose what kind of video it is.');
    return { variables: await variablesFor({ mode: base ? base.setup?.base ?? base.mode ?? mode : mode, star: query.get('star') || null, project: base || null, scene: base ? query.get('scene') : null, voice: query.get('voice') === '1', look: Object.hasOwn(LOOKS, query.get('look') ?? '') ? query.get('look') : '', many: number(query.get('many'), 2, MOST) ?? MOST }) };
  }
  if (!a && m === 'POST') {
    const body = await read();
    const base = body.base ? String(body.base) : null;
    const idea = text(body.idea, 600);
    const wants = {
      mode: String(body.mode ?? ''), variable: String(body.variable ?? ''), base, scene: base && body.scene ? String(body.scene) : undefined, idea: idea || undefined, many: number(body.many, 2, MOST) ?? MOST, niche: text(body.niche, 160), audience: text(body.audience, 160), feeling: text(body.feeling, 160),
      wish: text(body.wish, 400), tries: number(body.tries, 1, 3), minutes: number(body.minutes, 10, 720), free: body.paid !== true, voice: body.voice === true, cast: body.cast && store.getProject(String(body.cast)) ? String(body.cast) : undefined,
      madeUp: body.madeUp === true, star: body.star ? needProfile(String(body.star)).id : undefined, // for somebody's own characters
      options: Object.fromEntries(Object.entries({ look: body.look, quality: body.quality }).filter(([, v]) => typeof v === 'string' && v)),
    };
    // With the same idea or the same video every experiment would be the same one.
    const count = base || idea ? 1 : number(body.count, 1, 5) ?? 1;
    let first = null;
    for (let i = 0; i < count; i += 1) { const { id } = await startExperiment(wants); first ??= id; }
    return { ...describeExperiment(first), started: count };
  }
  if (a && !b && m === 'GET') return describeExperiment(a);
  if (a && !b && m === 'PUT') {
    const { choose, words, show, keep, film } = await read();
    if (show === true) return showChoice(a);
    if (keep !== undefined) return keepVersion(a, String(keep));
    if (film !== undefined) return putIntoFilm(a, String(film));
    if (choose === undefined) throw fail('unknown change');
    return chooseVersion(a, choose === null ? null : String(choose), { words: words ?? '' });
  }
  return undefined;
}

// What stands after /api/projects/<id>: the report of one video, its repair, and what somebody says about it.
export const PROJECT_ROUTES = ['inspect', 'repair', 'feedback', 'whole', 'filmed', 'direction', 'seen', 'notes'];
const jobFor = (id, states = ['working', 'waiting', 'asking', 'paused']) => (isThere() ? one(`SELECT * FROM jobs WHERE project = ? AND state IN (${states.map(() => '?')}) ORDER BY state = 'working' DESC, made DESC`, id, ...states) : null);
// Who says the rest of a story whose beginning was made as a test, when that is a voice of somebody's plan.
function restBy(project) {
  if (!project.later?.length || !isEleven(project.options.voice) || !canPerform()) return null;
  const spoken = (scenes) => scenes.filter((s) => s.narration.trim());
  const all = spoken([...project.scenes, ...project.later]);
  return { name: voiceName(project.options.voice), credits: inFifties(lettersOf(all, project.spare ? all : spoken(project.later))) };
}
function describeFor(project, file = null) {
  const film = (project.exports ?? []).some((x) => x.film && !x.preview) ? filmIn(project, file) : null;
  const row = film && isThere() ? newestFor(project.id, film.file) : null;
  const job = jobFor(project.id);
  const steps = job ? Object.fromEntries(all('SELECT name, state FROM steps WHERE job = ?', job.id).map((s) => [s.name, s.state])) : null;
  return {
    can: !!film, helpers: canInspect(), file: film?.file ?? null, report: describeInspection(row), team: describeTeam(project, { row, steps: ['video', 'whole', 'filmed'].includes(job?.kind) ? steps : null }), job: job && describeJob(job), // How many scenes a repair would make again. What was found in the story or the voice is not among them.
    mend: row && project.from !== 'lab' ? toMend(project, faultsOf(row)).length : 0,
    asked: partsAsked(), later: project.later?.length ?? 0, long: settings().long, speaks: restBy(project),
  };
}
export async function projectRoute(m, project, what, query, read) {
  const { id, title } = project;
  if (what === 'inspect' && m === 'GET') return describeFor(project, query.get('file'));
  if (what === 'direction' && m === 'GET') return directionNow(project);
  if (what === 'notes' && m === 'GET') return { text: filmLetter(project) };
  if (what === 'seen' && m === 'GET') {
    const film = (project.exports ?? []).find((x) => x.film && !x.preview);
    return { scenes: measuredByScene(project, film && isThere() ? newestFor(id, film.file)?.report : null) };
  }
  if (what === 'direction' && m === 'POST') {
    const { scene: wanted } = await read();
    const scene = project.scenes.find((s) => s.id === wanted);
    if (!scene) throw fail('This scene is not there any more.', 404);
    lookAtScene(id, scene.id);
    return directionNow(project);
  }
  // One thing at a time for one video. A question waits for its person and is no work, so a look, which changes nothing in the video, needn't wait for the answer.
  const busy = (...states) => {
    const job = jobFor(id, ...states);
    if (job) throw fail(job.state === 'asking' ? 'The Autopilot has a question about this video. Answer that first.' : 'The Autopilot is at work on this video already.', 409);
  };
  if (what === 'inspect' && m === 'POST') {
    const { file } = await read();
    busy(['working', 'waiting']);
    filmIn(project, file ?? null);
    addJob({ kind: 'inspect', title: `Check: ${title}`, project: id, wants: { file: file ?? null } });
    return describeFor(store.getProject(id));
  }
  if (what === 'repair' && m === 'POST') {
    const { paid } = await read();
    busy();
    if (!canMend(project)) throw fail('This kind of video is repaired in its own review.', 409);
    // A line that a person noted is said again. Here the voice of their plan may not be asked for it, and then a free one would say all of them.
    const lines = project.scenes.flatMap((s, i) => { const r = project.review?.[s.id]; return r?.state === 'wrong' && r.by !== 'autopilot' && r.mistakes?.includes('voice') ? [String(i + 1)] : []; });
    if (lines.length && isEleven(voiceNow(project)) && !(paid && canPerform())) throw fail(`You noted the voice of ${lines.length > 1 ? 'scenes' : 'scene'} ${list(lines)}. ${voiceName(voiceNow(project))} from your ElevenLabs plan says it, so have that made again in the review first.`, 409);
    filmIn(project);
    addJob({ kind: 'repair', title: `Repair: ${title}`, project: id, wants: { free: paid !== true } });
    return describeFor(store.getProject(id));
  }
  // The rest of a story whose beginning was made as a test.
  if (what === 'whole' && m === 'POST') {
    const { voice } = await read();
    busy();
    if (!project.later?.length) throw fail('This video is whole already.', 409);
    if (!settings().long) throw fail('Longer videos are switched off. You can allow them in the settings of the Autopilot when you like the tests.', 409);
    addJob({ kind: 'whole', title, project: id, wants: voice === true ? { voice } : voice === false ? { free: true } : {} });
    return describeFor(store.getProject(id));
  }
  // A finished scene of somebody's own files, filmed by the video AI as a video of its own.
  if (what === 'filmed' && m === 'GET') return describeFilmed(project);
  if (what === 'filmed' && m === 'POST') return { job: await startFilmed(project, await read()) };
  if (what === 'feedback' && m === 'PUT') {
    const { file, liked, rating, words, parts } = await read();
    const fresh = store.getProject(id);
    tell(fresh, { file: file ?? filmIn(fresh).file, liked, rating, words, parts });
    workOutAgain(id);
    return describeFor(store.getProject(id), file ?? null);
  }
  return undefined;
}
