// Nostalgia Studio: local-first server. The only paid services are Claude as the script writer (src/claude.js) and an ElevenLabs voice
// as the emotional narrator (src/elevenlabs.js), and each only with the user's own key.
import http from 'node:http';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';
import * as store from './src/storage.js';
import { sanitizeScenes, sanitizeOptions, cleanIdea, isDrawn, isFilm, isStage, isShort, sceneTotal, LOOKS } from './src/storyboard.js';
import { adjustSettings, episodeSettings, episodeView, hasOldShots, lineCount, planKey, saveEpisodeSettings } from './src/town-episode.js';
import { hussStory } from './src/huss.js';
import * as library from './src/library.js';
import * as shelf from './src/shelf.js';
import { firstTest, LIGHTS } from './src/nostalgia.js';
import { RULES, ruleOf } from './src/stories.js';
import { changeClaude, claudeStatus } from './src/claude.js';
import { judge, usualChoices } from './src/learn.js';
import * as budget from './src/budget.js';
import { broughtAssets, changeAsset, copyAssets, isDrawnHere, KINDS as ASSETS, makeAsset, MOST as MOST_ASSETS, needAsset, removeAsset, setOwnPicture, takeEarlier } from './src/assets.js';
import { cleanSetup, deletePreset, hasPreview, listModes, modeOf, savePreset, saveUsual, startIn, withSetup } from './src/modes.js';
import { renderTestVideo, ffmpegCaps } from './src/video.js';
import { endLeftovers, engineStatus, stopComfy } from './src/local.js';
import { activeRun, carryOn, chooseWay, closeLine, filmMinutes, fixMinutes, forgetLeft, freshCans, listLeft, listRuns, looking, lookMinutes, meetingMinutes, openLine, paintMinutes, putFirst, startRun, stopAll, stopRun, takeMinutes, takesNow } from './src/runs.js';
import { describeTests, judgeTest, startTests, stopTests, testsDir, useSize } from './src/tests.js';
import { earlierOf } from './src/earlier.js';
import { othersOf, readyIdeas } from './src/writer.js';
import { answer, approve, describeReview, describeStages, keepSeen, lookThrough } from './src/review.js';
import { byHand } from './src/repair.js';
import * as record from './src/record.js';
import { checkScript, checkTitle, KINDS as SCRIPTS, rankOpenings } from './src/story/index.js';
import { packHooks, packTitle } from './src/pack.js';
import { newOpenings } from './src/writer.js';
import { openAgain } from './src/shot-files.js';
import { bringBack, filesNow, neededFiles } from './src/versions.js';
import { onlyHere, setOnlyHere } from './src/alone.js';
import { changeTake, describeTake, inOneTake } from './src/one-take.js';
import { scriptLines } from './public/script-lines.js';
import { addVersion, chooseVersion, couldSpeakBetter, currentClip, currentStar, describeMedia, filmKey, makeMaster, mediaDir, mediaOf, turnIntoNostalgia } from './src/media.js';
import { cropPicture, cleanMusic, cleanPicture, cleanReference, cleanVoice, cleanWhole, probe } from './src/film.js';
import { beginWithTheirs, blankScene, isScenes } from './src/direct.js';
import { cleanFrame, cutBase, setBase, useBase } from './src/scene-maker.js';
import { changeVoices, heard, kindOf, listenTo, voiceChoices, voiceFor, voiceStatus } from './src/voices.js';
import { canFeel } from './src/feeling.js';
import { cleanClip, correctLine, ownKey } from './src/own.js';
import { lookAtPicture } from './src/look.js';
import { PICTURE } from './src/comfy.js';
import { approveParts, bringPlace, chooseVersion as choosePart, describePlan, forgetPart, setPartPrompt } from './src/plan.js';
import { toApprove } from './src/parts.js';
import { cleanCast } from './public/stage-words.js';
import { cleanScene } from './public/composite/plan.js';
import { looksOf } from './public/composite/spoken.js';
import { inTime } from './public/composite/stories.js';
import { bringMore, isComposite } from './src/composite/film.js';
import { changeComposite, followNow, newComposite, soundNow, whatStandsInFront } from './src/composite/routes.js';
import { lastTogether, leanCloser } from './src/composite/meeting.js';
import { showThings } from './src/composite/things.js';
import { takeWords } from './src/composite/next.js';
import { stepsOf } from './src/composite/steps.js';
import { playable, recordings } from './src/composite/sound.js';
import { giveTime, staysAsDrawn } from './src/composite/words.js';
import { changeMeeting, describeMeeting, matchPictures, ownVoice } from './src/encounter/film.js';
import { onlyWords } from './src/encounter/sound.js';
import { drawingFailed, nextDrawing, pageLeft, takeFrames, takeMeasured } from './src/draw.js';
import { closeDrawer, drawerAsks, drawsAlone, endForgottenDrawer, hello, setDoor } from './src/drawer.js';
import { begin, end, inShort } from './src/autopilot/index.js';
import { answerAsk, asksOf, chooseWays, whatEveryoneGets, whatGoesIn, yesToAll } from './src/approval/index.js';
import { orders } from './src/approval/redraw.js';
import { howUsed } from './src/approval/painted.js';
import { allWords, numbersOf, toldNumbers, TRAITS } from './src/approval/profile.js';
import { followWays, sortOf, wayNow, waysOf } from './src/approval/ways.js';
import { answered } from './src/autopilot/engine.js';
import { askingOf, filmBegun, linesWait, wishOf } from './src/autopilot/directed.js';
import { linesOf, takeSettings } from './src/autopilot/lines.js';
import { forget, noteDown } from './src/autopilot/notes.js';
import { autopilotRoute, labRoute, PROJECT_ROUTES, projectRoute } from './src/autopilot/routes.js';
import { reportSaved, shownFile, wakeTest } from './src/mactest/index.js';
import { motionRoute } from './src/motion-routes.js';
import { motionVideo } from './src/motions.js';
import { shownIn } from './src/motion-test.js';
import { reportName, reportPage } from './src/mactest/report.js';
import { heardVerdict } from './src/autopilot/feedback.js';
import { changeNow, describeUpdate, getUpdate, lookForUpdate, readUpdate } from './src/update.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT) || 5173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};
// What the page is made of. A page that was open while the app was updated sees that it is an older one, and loads itself again.
const VERSION = createHash('sha1').update(fs.readdirSync(PUBLIC, { recursive: true }).filter((f) => /\.(js|css|html)$/.test(f) && !f.startsWith('vendor')).sort()
  .map((f) => fs.readFileSync(path.join(PUBLIC, f), 'utf8')).join('\n')).digest('hex').slice(0, 12);
const MAX_UPLOAD = 200 * 1024 * 1024;
const MAX_CLIP = 800 * 1024 * 1024; // a few minutes from a phone

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readBytes(req, limit) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, 'That file is too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readBody(req) {
  const bytes = await readBytes(req, 256 * 1024);
  if (!bytes.length) return {};
  try {
    return JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new HttpError(400, 'invalid JSON');
  }
}

function needProject(id) {
  const p = store.getProject(id);
  if (!p) throw new HttpError(404, 'project not found');
  // Projects from the first version have no options yet.
  p.options = sanitizeOptions({}, p.options);
  return p;
}

// A video in the film look keeps the episode settings it was made with, also when the usual ones change later.
const withEpisode = (project) => {
  if (isFilm(project.options)) project.episode ??= episodeSettings().mine;
  return project;
};
// Every town story starts the same way, so in the film look its name is the rule itself.
function titleOf(idea, options, ready) {
  if (ready) return ready.title;
  const name = isFilm(options) ? ruleOf(idea).replace(/^./u, (c) => c.toUpperCase()) : idea;
  return name.length > 48 ? `${name.slice(0, 45)}...` : name;
}
const linesFor = (project, asked) => (isFilm(project.options) ? lineCount(withEpisode(project).episode) : sceneTotal(asked));

// Music the person chose for all their short videos. Each new video gets its own copy.
const usualMusic = () => path.join(store.dataDir(), 'usual-music.wav');
const usualName = () => store.readJson(path.join(store.dataDir(), 'usual-music.json'), null)?.name;
function useUsualMusic(project) {
  if (!usualName() || !fs.existsSync(usualMusic())) return;
  const file = `music-${Date.now()}.wav`;
  fs.mkdirSync(mediaDir(project.id), { recursive: true });
  fs.copyFileSync(usualMusic(), path.join(mediaDir(project.id), file));
  project.music = { file, name: usualName() };
  store.saveProject(project);
}

// What can be seen of a scene, as opposed to its words, as text. The same scene gives the same text, in whatever order its parts were written down: a yes to it must not
// be over for nothing but that.
const SEEN = ['visual', 'motion', 'still', 'follows', 'prompt', 'refs', 'seed', 'stage', 'notes', 'start', 'direct', 'composite', 'durationSec'];
const seenOf = (scene) => JSON.stringify(SEEN.map((k) => (k === 'composite' && scene[k] ? cleanScene(scene[k]) : scene[k] ?? null)));
function needScene(project, sceneId) {
  const scene = project.scenes.find((s) => s.id === sceneId);
  if (!scene) throw new HttpError(404, 'That shot no longer exists.');
  return scene;
}

// The review with how long its two buttons take.
function reviewOf(project) {
  const review = describeReview(project);
  const now = looking();
  return { ...review, minutes: fixMinutes(project), takes: takesNow(project), ...(review.eyes && { eyes: { ...review.eyes, minutes: lookMinutes(review.eyes.left), now: now?.projectId === project.id ? now : null } }) };
}

// Somebody or something from the library, with the addresses of its pictures and files.
const showProfile = (p) => ({ ...p, words: allWords(p), pictures: p.pictures.map((file) => ({ file, url: `/files/${p.id}/library/${file}` })), ...(p.earlier && { earlier: p.earlier.map((e) => ({ ...e, url: `/files/${p.id}/earlier/${e.file}` })) }), ...(p.assets && { assets: p.assets.map((a) => shelf.showAsset(a, `/files/${p.id}/shelf`)) }) });

// What waits for somebody's yes, without where the files lie on the disk.
const withoutPaths = (v) => (Array.isArray(v) ? v.map(withoutPaths) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k, x]) => !(k === 'file' && typeof x === 'string' && path.isAbsolute(x))).map(([k, x]) => [k, withoutPaths(x)])) : v);
const showAsks = (project) => withoutPaths(asksOf(project));

const view = (project) => {
  const url = (v) => (v ? `/files/${project.id}/media/${v.file}` : null);
  const oneTake = describeTake(project);
  const meeting = describeMeeting(project);
  return { ...project, ...(project.uses && { uses: project.uses.map((u) => ({ ...u, ...howUsed(project, u) })) }), ...(project.kit && { kit: shelf.showKit(project.kit) }), drafts: undefined, tried: undefined, before: undefined, others: othersOf(project), earlier: earlierOf(project), inOneTake: inOneTake(project), meeting: meeting && { ...meeting, minutes: meetingMinutes(project) }, oneTake: oneTake && { ...oneTake, minutes: takeMinutes(project), paintMinutes: paintMinutes(project) }, modeName: modeOf(project.mode)?.name || null, review: project.options.kind === 'own' ? null : reviewOf(project), assets: (project.assets || []).map((v) => ({ ...v, url: url(v.file ? v : v.made), ...(v.file && v.made && { madeUrl: url(v.made) }), how: wayNow(v), sort: sortOf(v), drawn: isDrawnHere(v), stills: v.stills?.map((s) => ({ ...s, url: url(s) })) })), shots: describeMedia(project), toApprove: project.parts ? toApprove(project).map((p) => p.name) : [], asks: showAsks(project), steps: stepsOf(project), ...(project.direction && { openLines: linesOf(project)?.open.length ?? 0, linesWait: linesWait(project), wish: wishOf(project), asking: askingOf(project) }), ordered: orders(project).length, ways: waysOf(project), filmKey: project.options.kind === 'own' ? ownKey(project) : filmKey(project), ...(hasPreview(project) && { previewKey: filmKey(project, { preview: true }), filmMinutes: isFilm(project.options) ? null : filmMinutes(project) }), fitting: voiceFor(kindOf(project)), betterVoice: couldSpeakBetter(project), clipUrl: url(project.clip), usualMusic: !!project.music && project.music.name === usualName(), referenceUrl: url(project.reference), starUrl: url(currentStar(project)), ...(isFilm(project.options) && { oldShots: hasOldShots(project), planKey: planKey(project) }) };
};

// Save an uploaded photo or recording, convert it, and return the new file's name.
async function takeUpload(req, id, { type, name, convert, limit = MAX_UPLOAD, dir = mediaDir(id) }) {
  if (!String(req.headers['content-type']).startsWith(`${type}/`)) throw new HttpError(415, `Choose ${{ image: 'a picture', audio: 'a sound file', video: 'a video' }[type]}.`);
  const bytes = await readBytes(req, limit);
  if (!bytes.length) throw new HttpError(400, 'That file is empty.');
  fs.mkdirSync(dir, { recursive: true });
  const raw = path.join(dir, `upload-${store.newId()}`);
  fs.writeFileSync(raw, bytes);
  try {
    await convert(raw, path.join(dir, name));
  } catch (err) {
    if (err.status) throw err;
    console.error(err);
    throw new HttpError(400, 'That file could not be read. Try another one.');
  } finally {
    fs.rmSync(raw, { force: true });
  }
  return name;
}

// Opening a video after an update lays better cans into the pictures that are there. One at a time for each video.
const cleaning = new Map();
async function cleanCans(id) {
  if (cleaning.has(id)) return cleaning.get(id);
  if (!store.isValidId(id) || activeRun(id)) return undefined;
  const work = (async () => {
    try {
      const project = store.getProject(id);
      if (!project || !await freshCans(project) || activeRun(id)) return;
      store.saveQuietly({ ...store.getProject(id), media: project.media });
    } catch (err) {
      console.error(err); // the picture from before is still there
    }
  })();
  cleaning.set(id, work);
  await work;
  cleaning.delete(id);
  return undefined;
}

// Somebody's own starting picture: kept whole, so another part of it can be chosen later, and cut to the tall shape.
async function takeBase(req, id, sceneId) {
  const frame = cleanFrame();
  const whole = await takeUpload(req, id, { type: 'image', name: `whole-${store.newId()}.png`, convert: cleanWhole });
  const crop = await cutBase(id, sceneId, whole, frame);
  return { whole, crop, frame, face: await maybeSomebody(id, crop) };
}
// When nobody could check the picture, treat it as somebody real, to be on the safe side.
const maybeSomebody = async (id, file) => (await lookAtPicture(path.join(mediaDir(id), file)))?.face !== false;

function serveFile(req, res, file, root) {
  const resolved = path.resolve(file);
  if (!resolved.startsWith(path.resolve(root) + path.sep)) throw new HttpError(404, 'not found');
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) throw new HttpError(404, 'not found');
  const { size } = fs.statSync(resolved);
  const headers = { 'content-type': MIME[path.extname(resolved)] || 'application/octet-stream', 'accept-ranges': 'bytes', ...(root === PUBLIC && { 'cache-control': 'no-cache' }) };
  // Safari only plays video from servers that can send part of a file.
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  let start = 0;
  let end = size - 1;
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
    if (start > end) {
      res.writeHead(416, { 'content-range': `bytes */${size}` });
      return res.end();
    }
    headers['content-range'] = `bytes ${start}-${end}/${size}`;
  }
  res.writeHead(headers['content-range'] ? 206 : 200, { ...headers, 'content-length': end - start + 1 });
  if (size === 0) return res.end();
  // pipeline() also closes the file when the browser stops listening halfway.
  return pipeline(fs.createReadStream(resolved, { start, end }), res, () => {});
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const parts = url.pathname.split('/').filter(Boolean);
  const m = req.method;

  // Another website could point its own name at this computer, so only answer to local names.
  if (!['localhost', '127.0.0.1', HOST].includes(String(req.headers.host).replace(/:\d+$/, ''))) {
    throw new HttpError(403, 'Open this page at http://127.0.0.1');
  }
  // Only accept writes that a form on another website can't send without the browser asking first.
  if (m !== 'GET' && m !== 'HEAD' && !/^(application\/json|application\/octet-stream|image\/|audio\/|video\/)/.test(String(req.headers['content-type'] || ''))) {
    throw new HttpError(415, 'content-type must be application/json');
  }

  if (parts[0] === 'api') {
    const [, a, b, c, d, e] = parts;

    if (a === 'health' && m === 'GET') return send(res, 200, { ok: true, ffmpeg: await ffmpegCaps() });

    if (a === 'status' && m === 'GET') return send(res, 200, { version: VERSION, engine: await engineStatus(), runs: listRuns(), looking: looking(), left: listLeft(), onlyHere: onlyHere(), pilot: inShort(), alone: drawsAlone() === 'yes' });
    // The Autopilot and the AI Lab, see src/autopilot/routes.js.
    if (a === 'autopilot' || a === 'lab') {
      const said = await (a === 'lab' ? labRoute : autopilotRoute)(m, parts.slice(2), url.searchParams, () => readBody(req));
      if (said !== undefined) return send(res, 200, said);
    }
    // How things move, see src/motion-routes.js.
    if (a === 'move') {
      const said = await motionRoute(m, parts.slice(2), url.searchParams, () => readBody(req), req);
      if (said !== undefined) return send(res, 200, said);
    }
    // The videos that wait for their turn, and those that were not finished when the app closed.
    if (a === 'queue' && m === 'POST') {
      const { what, projectId } = await readBody(req);
      if (what === 'carry-on') carryOn();
      else if (what === 'forget') forgetLeft();
      else if (what === 'first') putFirst(projectId);
      else throw new HttpError(400, 'unknown change');
      return send(res, 200, { runs: listRuns(), left: listLeft() });
    }
    if (a === 'only-here' && m === 'PUT') return send(res, 200, { onlyHere: setOnlyHere((await readBody(req)).on) });
    if (a === 'choices' && m === 'GET') {
      const looks = Object.entries(LOOKS).map(([id, { label, stage = false, film = false }]) => ({ id, label, stage, film }));
      return send(res, 200, { looks, lights: Object.entries(LIGHTS).map(([id, { label }]) => ({ id, label })), rules: RULES, ready: readyIdeas(), ...await voiceChoices() });
    }
    // Who writes the scripts. The key only ever goes in, never out.
    if (a === 'writer' && m === 'GET') return send(res, 200, claudeStatus());
    if (a === 'writer' && m === 'PUT') return send(res, 200, await changeClaude(await readBody(req)));
    // Who speaks in which kind of video. The key of ElevenLabs only ever goes in, never out.
    if (a === 'voices' && !b && m === 'GET') return send(res, 200, { ...await voiceStatus(), here: canFeel() });
    if (a === 'voices' && !b && m === 'PUT') return send(res, 200, { ...await changeVoices(await readBody(req)), here: canFeel() });
    if (a === 'voices' && b === 'listen' && m === 'POST') return send(res, 200, { url: `/files/voices/${await listenTo(await readBody(req))}`, ...await voiceStatus(), here: canFeel() });
    // What worked before in each mode.
    if (a === 'learned' && m === 'GET') return send(res, 200, usualChoices());
    // What the app made so far, with what somebody said about it, and what it noticed by counting.
    if (a === 'record' && !b && m === 'GET') {
      const { q: words, verdict, kind, mode, from } = Object.fromEntries(url.searchParams);
      return send(res, 200, { ...record.search({ words, verdict, kind, mode, from }), ...(!Number(from) && { totals: record.totals(), noticed: listModes().modes.filter((x) => !x.own).flatMap((x) => record.noticed(x.id).map((l) => ({ ...l, mode: x.id }))) }) });
    }
    if (a === 'record' && b === 'noticed' && m === 'PUT') {
      const { mode, id, on } = await readBody(req);
      record.switchNoticed(String(mode), String(id), on === true);
      return send(res, 200, { ok: true });
    }
    // Looks at a script before anything is made from it, and thinks up other first lines for it, see src/story.
    if (a === 'script' && m === 'POST') {
      const { mode: asked, text, seconds, title, cover } = await readBody(req);
      const mode = modeOf(asked)?.base;
      if (!mode || !SCRIPTS[mode]) throw new HttpError(400, 'Choose what kind of video this script is for.');
      const lines = scriptLines(String(text ?? '').slice(0, 20000));
      if (!lines.length) throw new HttpError(400, 'Paste a script first.');
      const script = { mode, lines, seconds };
      if (b === 'openings') {
        // The writer needs the memory that a video needs, too.
        if (listRuns().some((r) => ['running', 'queued'].includes(r.status))) throw new HttpError(409, 'Your Mac is making a video right now. Try again when it is done.');
        return send(res, 200, { openings: rankOpenings(script, await newOpenings(script)) });
      }
      if (b) throw new HttpError(404, 'Not found');
      const [hooks, pack] = await Promise.all([packHooks([lines[0]]), packTitle(title, cover)]);
      return send(res, 200, { lines, check: checkScript(script), title: title || cover ? checkTitle({ mode, title, cover, lines }) : null, pack: { hook: hooks?.[0] ?? null, title: pack } });
    }
    // Three short tests next to what was made before, and how sharp this Mac can film.
    if (a === 'tests' && !b && m === 'GET') return send(res, 200, describeTests());
    if (a === 'tests' && !b && m === 'POST') {
      const { what, only } = await readBody(req);
      if (what === 'stop') stopTests();
      else if (what !== 'start') throw new HttpError(400, 'unknown change');
      return send(res, 200, what === 'stop' ? describeTests() : startTests(only ?? null));
    }
    if (a === 'tests' && b === 'size' && m === 'PUT') return send(res, 200, useSize((await readBody(req)).quality));
    if (a === 'tests' && b && m === 'PUT') return send(res, 200, judgeTest(b, await readBody(req)));
    // The production modes, what each of them starts with, and what somebody saved.
    if (a === 'modes' && !b && m === 'GET') return send(res, 200, listModes());
    if (a === 'modes' && b && m === 'PUT') return send(res, 200, saveUsual(b, await readBody(req)));
    if (a === 'modes' && b && m === 'DELETE') return send(res, 200, saveUsual(b, null));
    if (a === 'presets' && !b && m === 'POST') {
      const body = await readBody(req);
      return send(res, 201, savePreset(body, body.projectId ? needProject(body.projectId) : null));
    }
    if (a === 'presets' && b && m === 'DELETE') return send(res, 200, deletePreset(b));
    // The numbers for every new episode in the film look: how long, how many words and shots, how fast the narrator talks.
    if (a === 'episode-settings' && m === 'GET') return send(res, 200, episodeSettings());
    if (a === 'episode-settings' && m === 'PUT') return send(res, 200, saveEpisodeSettings(await readBody(req)));
    if (a === 'quit' && m === 'POST') {
      send(res, 200, { ok: true });
      return shutDown();
    }
    // The newest version of the app itself, see src/update.js.
    if (a === 'update' && m === 'GET') return send(res, 200, describeUpdate());
    if (a === 'update' && m === 'POST') {
      const { what } = await readBody(req);
      if (what === 'read') readUpdate();
      return send(res, 200, what === 'look' ? await lookForUpdate() : what === 'get' ? getUpdate() : what === 'change' ? changeNow(req.socket.localPort) : describeUpdate());
    }

    // The open page draws the 3D shots, see src/draw.js.
    if (a === 'draw') {
      const page = url.searchParams.get('page') || '';
      // The page that the app has opened itself, in a browser without a window, see src/drawer.js. One that was closed already is told so.
      const key = url.searchParams.get('drawer');
      if (key !== null && b === 'hello' && m === 'POST') return send(res, 200, { open: hello({ key, ...await readBody(req) }) });
      if (key !== null && !drawerAsks(key, page)) return send(res, 200, { drawing: null, over: true });
      if (m === 'GET') {
        const gone = new AbortController();
        res.once('close', () => gone.abort());
        return send(res, 200, { drawing: await nextDrawing(page, gone.signal, { alone: key !== null }) });
      }
      if (b && c === 'frames' && m === 'POST') {
        const [from, count] = ['from', 'count'].map((k) => Number(url.searchParams.get(k)));
        await takeFrames({ id: b, page, from, count, bytes: await readBytes(req, MAX_UPLOAD) });
        return send(res, 200, { ok: true });
      }
      if (b && c === 'measured' && m === 'POST') {
        takeMeasured({ id: b, page, facts: await readBody(req) });
        return send(res, 200, { ok: true });
      }
      if (b === 'left' && m === 'POST') {
        pageLeft(page, { alone: key !== null });
        return send(res, 200, { ok: true });
      }
      if (b && c === 'failed' && m === 'POST') {
        drawingFailed({ id: b, page, message: (await readBody(req)).message });
        return send(res, 200, { ok: true });
      }
    }

    if (a === 'budget' && m === 'GET') {
      return send(res, 200, { ...budget.budgetStatus(), approvals: budget.listApprovals() });
    }

    if (a === 'approvals' && b && c === 'decide' && m === 'POST') {
      return send(res, 200, budget.decideApproval(b, await readBody(req)));
    }

    // Characters, vehicles, props and places that can be used in any video.
    if (a === 'library') {
      const show = showProfile;
      if (!b && m === 'GET') return send(res, 200, library.listProfiles().map(show));
      if (!b && m === 'POST') return send(res, 201, show(library.createProfile(await readBody(req))));
      // Which profiles a prompt is about.
      if (b === 'mentioned' && m === 'GET') return send(res, 200, library.mentioned(url.searchParams.get('text') || ''));
      if (b === 'import' && m === 'POST') {
        let pack;
        try {
          pack = JSON.parse(await readBytes(req, MAX_UPLOAD));
        } catch (err) {
          if (err.status) throw err;
          throw new HttpError(400, 'That is not a file with characters for Nostalgia Studio.');
        }
        return send(res, 201, (await library.importProfiles(pack, cleanReference)).map(show));
      }
      // Files that somebody made elsewhere arrive in a tray first, all that were chosen together, see src/shelf.js.
      if (b === 'trays') {
        if (!c && m === 'POST') return send(res, 201, shelf.openTray());
        if (c && m === 'POST') return send(res, 201, await shelf.layInTray(c, url.searchParams.get('name'), req));
        if (c && m === 'PUT') {
          const { added, problems } = await shelf.unpackTray(c, await readBody(req));
          return send(res, 200, { added, problems, profiles: [...new Set(added.map((x) => x.profile))].map((id) => show(library.needProfile(id))) });
        }
      }
      if (b === 'aside') {
        if (!c && m === 'GET') return send(res, 200, library.listAside());
        if (c && m === 'POST') return send(res, 200, show(library.bringProfileBack(c)));
        if (c && m === 'DELETE') { library.throwProfileAway(c); return send(res, 200, { ok: true }); }
      }
      if (b && c === 'files' && d) {
        if (d === 'from' && !e && m === 'POST') { const asset = await shelf.fromReference(b, (await readBody(req)).picture); return send(res, 200, { ...show(library.needProfile(b)), asset }); }
        if (e === 'check' && m === 'GET') return send(res, 200, await shelf.checkOriginals(b, d));
        if (e === 'back' && m === 'POST') return send(res, 200, show(shelf.bringBack(b, d)));
        // Without its background: by itself, or as somebody has painted over it. Then the body is a picture of what was painted.
        if (e === 'cut' && m === 'POST') {
          const what = url.searchParams.get('marks');
          const { profile, help } = await shelf.cutOut(b, d, what ? { [what === 'away' ? 'away' : 'keep']: await readBytes(req, MAX_UPLOAD) } : await readBody(req));
          return send(res, 200, { ...show(profile), ...(help && { help }) });
        }
        if (e === 'thumb' && m === 'POST') return send(res, 200, show(await shelf.keepThumb(b, d, await readBytes(req, MAX_UPLOAD))));
        if (e === 'reference' && m === 'POST') {
          library.checkRoom(b);
          const file = `ref-${store.newId()}.png`;
          await shelf.asReference(b, d, path.join(library.profileDir(b), file));
          return send(res, 200, show(library.addPicture(b, file)));
        }
        if (!e && m === 'PUT') return send(res, 200, show(await shelf.changeAsset(b, d, await readBody(req))));
        if (!e && m === 'DELETE') return send(res, 200, show(url.searchParams.get('for') === 'good' ? shelf.throwAway(b, d) : shelf.putAside(b, d)));
      }
      // Its visual profile: what was measured in its first picture, and what can be written about it, see src/approval/profile.js.
      if (b && c === 'looks' && m === 'GET') {
        const profile = library.needProfile(b);
        const [file] = profile.pictures;
        return send(res, 200, { traits: TRAITS[profile.type].map(([id, name, example]) => ({ id, name, example, text: profile.looks?.[id] ?? '' })), measured: file ? toldNumbers(await numbersOf(path.join(library.profileDir(b), file)), profile.type) : [] });
      }
      if (b && !c && m === 'PUT') {
        const body = await readBody(req);
        if (body.tall !== undefined) shelf.setTall(b, body.tall);
        return send(res, 200, show(library.updateProfile(b, body)));
      }
      if (b && !c && m === 'DELETE') {
        library.deleteProfile(b);
        return send(res, 200, { ok: true });
      }
      if (b && c === 'pictures' && !d && m === 'POST') {
        const instead = url.searchParams.get('instead');
        if (!library.needProfile(b).pictures.includes(instead)) library.checkRoom(b);
        const file = await takeUpload(req, b, { type: 'image', name: `ref-${store.newId()}.png`, convert: cleanReference, dir: library.profileDir(b) });
        return send(res, 201, show(library.addPicture(b, file, instead)));
      }
      if (b && c === 'pictures' && d && m === 'DELETE') return send(res, 200, show(library.removePicture(b, d)));
      if (b && c === 'earlier' && d && m === 'POST') return send(res, 200, show(library.bringPictureBack(b, d)));
      if (b && c === 'earlier' && d && m === 'DELETE') return send(res, 200, show(library.throwPictureAway(b, d)));
      throw new HttpError(404, 'unknown endpoint');
    }

    // A video of the person's own characters and things, put together by hand, see src/composite.
    // film: the one that somebody is in the middle of, because a meeting begins a new one.
    if (a === 'composites' && !b && m === 'GET') return send(res, 200, { ...lastTogether(), things: showThings(), film: filmBegun(url.searchParams.get('of')) });
    if (a === 'composites' && !b && m === 'POST') { const body = await readBody(req); const made = await newComposite(body); return send(res, 201, view(body.again === true ? store.orUntouched(made) : made)); }
    // The recordings of real sounds that the app has, to choose one for a scene, and one of them to listen to.
    if (a === 'recordings' && m === 'GET') {
      if (!b) return send(res, 200, recordings());
      const file = await playable(b);
      return serveFile(req, res, file, path.dirname(file));
    }

    if (a === 'projects') {
      // The versions of an experiment stay in the AI Lab.
      if (!b && m === 'GET') return send(res, 200, store.listProjects().filter((p) => p.from !== 'lab'));
      if (!b && m === 'POST') {
        const body = await readBody(req);
        // "Use my script exactly": the lines are the person's own, and nobody writes them again.
        const script = body.exact === true ? scriptLines(body.idea) : null;
        const idea = cleanIdea(script ? script[0] : body.idea);
        if (!idea) throw new HttpError(400, script ? 'Paste your script first.' : 'Enter a nostalgia idea first.');
        const start = body.mode ? startIn(body) : null;
        const options = withSetup(sanitizeOptions({ ...(start ? start.options : body.options), ...(script && { kind: 'story' }) }), start?.setup);
        if (options.voice === 'first') options.voice = voiceFor(kindOf({ options, setup: start?.setup }));
        // Without a choice, the prompt says who and what is in it.
        const uses = (Array.isArray(body.uses) ? body.uses : ['nostalgia', 'scenes'].includes(options.kind) ? library.mentioned(idea) : []).map((id) => library.needProfile(id));
        const ready = body.starter === 'huss' ? hussStory(options.movement, { film: isFilm(options) })
          : body.starter === 'first-test' && options.kind === 'nostalgia' ? firstTest(uses, sanitizeScenes) : null;
        const empty = body.empty === true && isScenes(options); // the editor with one scene to fill in
        const project = store.saveProject(withEpisode({
          id: store.newId(),
          title: titleOf(idea, options, ready),
          idea,
          options: ready ? { ...options, people: ready.people } : options,
          scenes: ready ? ready.scenes : empty ? sanitizeScenes([blankScene()]) : [],
          cast: ready?.cast || {},
          ...(ready && { seed: ready.title }),
          ...(start && { mode: start.mode }),
          ...(start?.setup && { setup: start.setup }),
          ...((start?.episode || body.episode) && isFilm(options) && { episode: adjustSettings(start?.episode || episodeSettings().mine, body.episode) }),
          ...(script && { script }),
          exports: [],
          createdAt: new Date().toISOString(),
        }));
        if (body.approval) chooseWays(project, { fresh: body.approval.fresh === true, all: body.approval.ways ?? null });
        for (const { assets, dir } of start?.copy || []) project.assets = [...(project.assets || []), ...copyAssets(assets, dir, mediaDir(project.id))];
        if (uses.length) {
          try {
            for (const { id } of uses) library.useProfile(project, id);
            if (empty) beginWithTheirs(project);
          } catch (err) {
            store.deleteProject(project.id);
            throw err;
          }
        }
        store.saveProject(project);
        if (isShort(options) && !isFilm(options)) useUsualMusic(project);
        if (empty && body.again === true) return send(res, 201, view(store.orUntouched(project)));
        // 3D shots can be looked at straight away, without making anything first.
        if (ready && isStage(options) && ['pictures', 'write'].includes(body.then)) return send(res, 201, view(project));
        if (ready) startRun(project.id, { kind: ['pictures', 'preview'].includes(body.then) ? body.then : 'video', tries: body.tries });
        // A star waits for its picture and an own video for its clip, which are sent next. wait: pictures follow before the story is written.
        else if (!['star', 'own'].includes(options.kind) && body.wait !== true && !empty) startRun(project.id, { kind: 'write', count: linesFor(project, body.sceneCount), then: body.then });
        return send(res, 201, view(project));
      }
      if (b && !c) {
        if (m === 'GET') {
          await cleanCans(b);
          if (!activeRun(b)) { const project = store.getProject(b); if (project?.kit && bringMore(project)) store.saveQuietly(project); }
          return send(res, 200, view(needProject(b)));
        }
        if (m === 'PUT') {
          const body = await readBody(req); // before loading, so nothing can change in between
          const project = needProject(b);
          if (body.scenes !== undefined && activeRun(b)?.kind === 'write') throw new HttpError(409, 'The shots are still being written.');
          if (body.title !== undefined) project.title = String(body.title).trim().slice(0, 80) || project.title;
          if (body.idea !== undefined) project.idea = cleanIdea(body.idea) || project.idea;
          const wrote = body.words !== undefined && !!project.direction; // what the viewer says in their film
          if (body.scenes !== undefined || wrote) {
            const before = new Map(project.scenes.map((s) => [s.id, s]));
            // The page only sends what somebody changed in a scene (part), because the work on the video can change the rest meanwhile.
            const sent = body.scenes === undefined ? project.scenes : body.part === true && Array.isArray(body.scenes) ? body.scenes.map((s) => ({ ...before.get(s?.id), ...s })) : body.scenes;
            // The next scene of a film may have been put together somewhere else in that time. The page doesn't know it yet (knows), so nobody has taken it away there.
            if (isComposite(project.options) && Array.isArray(body.knows)) for (const [i, s] of project.scenes.entries()) if (!body.knows.includes(s.id) && !sent.some((x) => x?.id === s.id)) sent.splice(i, 0, s);
            project.scenes = sanitizeScenes(sent);
            if (wrote) takeWords(project, body.words);
            // The scene after one that has become longer or shorter may be there already.
            for (const [i, s] of project.scenes.entries()) {
              const was = before.get(s.id)?.composite;
              if (s.composite && was && looksOf(s.composite) !== looksOf(was)) s.composite = inTime(project, i); // another sound changes nothing that is seen
            }
            // Words for a scene get their time in it before it is made. One that is finished, or that is just being drawn, stays as it is until a voice says them, because only
            // then it is known how long they take.
            const drawn = activeRun(b)?.workingOn;
            for (const s of project.scenes) {
              if (!s.composite || !before.has(s.id) || staysAsDrawn(project, s) || currentClip(project, s)) continue;
              if ((s.narration ?? '') !== (before.get(s.id).narration ?? '') && !(drawn?.what === 'clip' && drawn.sceneId === s.id)) giveTime(project, s);
            }
            // A scene that somebody kept and then changes by hand is open again.
            for (const s of project.scenes) if (project.review?.[s.id]?.state === 'kept' && before.has(s.id) && seenOf(s) !== seenOf(before.get(s.id))) delete project.review[s.id];
            // What somebody changed by hand is theirs, so new shots from the idea leave it alone.
            for (const s of project.scenes) if (before.get(s.id)?.mine || (before.has(s.id) && ['visual', 'motion', 'prompt'].some((k) => s[k] !== before.get(s.id)[k]))) s.mine = true;
            // Own words for a scene that is noted as wrong are a new start for it. What somebody corrects in a finished scene is remembered.
            for (const s of project.scenes) {
              const was = before.get(s.id);
              const files = was && ['narration', 'visual', 'motion'].some((k) => s[k] !== was[k]) ? filesNow({ ...project, scenes: [...before.values()] }, was) : {};
              if (files.picture || files.clip) for (const field of ['narration', 'visual', 'motion']) if (s[field] !== was[field]) record.corrected(project, s.id, { files, field, was: was[field], is: s[field] });
              if (was && ['visual', 'prompt'].some((k) => s[k] !== was[k])) byHand(project, s.id, 'picture');
              else if (was && s.motion !== was.motion) byHand(project, s.id, 'clip');
            }
          }
          if (body.cast !== undefined) project.cast = cleanCast(body.cast);
          if (Array.isArray(body.lines) && project.lines) project.lines = project.lines.map((l, i) => correctLine(l, body.lines[i]?.text ?? l.text));
          if (body.setup !== undefined && project.setup) project.setup = { ...cleanSetup(body.setup, project.setup), base: project.setup.base };
          if (body.options !== undefined) takeSettings(project, body.options);
          withSetup(project.options, project.setup);
          if (isScenes(project.options)) for (const scene of project.scenes) useBase(project, scene);
          withEpisode(project);
          if (body.episode !== undefined && isFilm(project.options)) project.episode = adjustSettings(project.episode, body.episode);
          return send(res, 200, view(store.saveProject(project)));
        }
        if (m === 'DELETE') {
          needProject(b);
          if (activeRun(b)) throw new HttpError(409, 'Stop the work on this video first.');
          store.deleteProject(b);
          return send(res, 200, { ok: true });
        }
      }
      if (b && c === 'verdict' && m === 'PUT') {
        const body = await readBody(req);
        const project = needProject(b);
        judge(project, body);
        record.judged(project, body);
        store.saveProject(project);
        heardVerdict(project, body);
        return send(res, 200, view(project));
      }
      if (b && PROJECT_ROUTES.includes(c)) {
        const said = await projectRoute(m, needProject(b), c, url.searchParams, () => readBody(req));
        if (said !== undefined) return send(res, 200, said);
      }
      if (b && c === 'runs' && m === 'POST') {
        const body = await readBody(req);
        const project = withEpisode(needProject(b));
        store.saveProject(project);
        return send(res, 202, startRun(b, { ...body, count: linesFor(project, body.sceneCount ?? (project.scenes.length || 5)) }));
      }
      if (b && c === 'composite' && d === 'sound' && m === 'GET') return send(res, 200, await soundNow(b, url.searchParams.get('scene')));
      if (b && c === 'composite' && d && m === 'POST') {
        needProject(b);
        if (d === 'front') {
          const made = await whatStandsInFront(b, url.searchParams.get('scene'), await readBytes(req, MAX_UPLOAD), { marks: url.searchParams.get('marks'), old: url.searchParams.get('old') });
          return send(res, 200, { ...made, url: `/files/${b}/media/${made.file}` });
        }
        if (d === 'follow') return send(res, 200, await followNow(b, await readBody(req)));
        const { project, more } = changeComposite(b, d, await readBody(req));
        return send(res, 200, { ...view(project), ...more });
      }
      // What goes into a scene, how it is used and what stays out of it, and somebody's answer to what waits for their yes, see src/approval.
      if (b && c === 'approval' && d === 'gets' && !e && m === 'GET') return send(res, 200, withoutPaths(await whatEveryoneGets(needProject(b))));
      if (b && c === 'approval' && d === 'scene' && e && m === 'GET') return send(res, 200, withoutPaths(await whatGoesIn(needProject(b), e)));
      if (b && c === 'approval' && d && !e && m === 'POST') {
        const body = await readBody(req);
        if (activeRun(b)) throw new HttpError(409, 'Stop the work on this video first.');
        const project = needProject(b);
        const { start, rests } = d === 'all' ? yesToAll(project) : answerAsk(project, d, body);
        store.saveProject(project);
        if (!answered(project, { rests }) && start) startRun(b, start); // the Autopilot goes on with its own by itself
        return send(res, 200, view(needProject(b)));
      }
      // How their pictures are used: preserve, adapt or create, for a whole kind of thing or for one picture, see src/approval/ways.js.
      if (b && c === 'approval' && d === 'ways' && !e && m === 'PUT') {
        const body = await readBody(req);
        if (activeRun(b)) throw new HttpError(409, 'Stop the work on this video first.');
        const project = needProject(b);
        chooseWays(project, body);
        return send(res, 200, view(store.saveProject(project)));
      }
      // The timed plan of a video in the film look, so the page can draw its shots.
      if (b && c === 'film' && m === 'GET') {
        const project = needProject(b);
        return send(res, 200, { film: isFilm(project.options) ? episodeView(project) : null });
      }
      if (b && c === 'stop' && m === 'POST') {
        needProject(b);
        stopRun(b);
        return send(res, 200, { ok: true });
      }
      if (b && c === 'assets') {
        if (!d && m === 'POST') {
          if (broughtAssets(needProject(b)) >= MOST_ASSETS) throw new HttpError(400, `One video can have ${MOST_ASSETS} of these. Remove one first.`);
          const written = String(req.headers['content-type']).startsWith('application/json') ? await readBody(req) : null; // a character without a picture
          // Somebody or something from the library. The video gets its own copy of the first picture.
          if (written?.from) {
            const { id, type, pictures, ...profile } = library.needProfile(written.from);
            if (!pictures.length || type === 'style') throw new HttpError(400, `Add a picture of ${profile.name} to your library first.`);
            fs.mkdirSync(mediaDir(b), { recursive: true });
            const asset = await makeAsset({ kind: 'character', name: profile.name, description: allWords({ type, ...profile }), sort: type === 'place' ? undefined : type, raw: path.join(library.profileDir(id), pictures[0]), dir: mediaDir(b) });
            asset.person = profile.person === true || (asset.person && !profile.from); // what the app has drawn itself shows nobody real
            if (type === 'place') { asset.kind = 'place'; asset.way = 'preserve'; }
            const project = needProject(b);
            project.assets = [...(project.assets || []), followWays(project, asset)];
            return send(res, 201, view(store.saveProject(project)));
          }
          const { kind, name, description, sort } = written || Object.fromEntries(url.searchParams);
          if (!ASSETS.includes(kind) || (written && kind !== 'character')) throw new HttpError(400, 'Choose a picture, a video or a character.');
          let asset;
          const make = async (raw) => { asset = await makeAsset({ kind, name, description, sort, raw, dir: mediaDir(b) }); };
          if (written) await make(null);
          else await takeUpload(req, b, { type: kind === 'video' ? 'video' : 'image', name: 'asset', convert: make, limit: kind === 'video' ? MAX_CLIP : MAX_UPLOAD });
          const project = needProject(b);
          project.assets = [...(project.assets || []), followWays(project, asset)];
          return send(res, 201, view(store.saveProject(project)));
        }
        // What was drawn for this video, and got a yes, goes into the library for every other one.
        if (d && e === 'library' && m === 'POST') {
          const project = needProject(b);
          return send(res, 201, showProfile(library.keepForOthers(project, needAsset(project, d), isDrawn(project.options))));
        }
        if (d && e === 'picture' && m === 'POST') {
          needAsset(needProject(b), d);
          const file = await takeUpload(req, b, { type: 'image', name: `asset-${d}-${Date.now()}.png`, convert: cleanReference });
          const change = await setOwnPicture(needProject(b), d, file);
          const project = needProject(b);
          change(project);
          return send(res, 200, view(store.saveProject(project)));
        }
        const body = m === 'PUT' || (e === 'earlier' && m === 'POST') ? await readBody(req) : null;
        const project = needProject(b);
        if (d && e === 'earlier' && m === 'POST') takeEarlier(project, d, String(body.file ?? ''));
        else if (d && m === 'PUT') changeAsset(project, d, body);
        else if (d && m === 'DELETE') removeAsset(project, d);
        else throw new HttpError(404, 'unknown endpoint');
        return send(res, 200, view(store.saveProject(project)));
      }
      // What somebody says about a scene, see src/review.js. 'look' measures the clips that nobody measured yet.
      if (b && c === 'review' && m === 'POST') {
        if (d === 'look') {
          await readBody(req);
          const found = await lookThrough(needProject(b));
          const project = needProject(b);
          return send(res, 200, view(Object.keys(found).length ? store.saveProject(keepSeen(project, found)) : project));
        }
        const body = await readBody(req);
        const project = needProject(b);
        if (body.all === 'open') delete project.review;
        else if (body.approve) approve(project, String(body.approve));
        else if (body.note !== undefined && body.state === 'note') noteDown(project, needScene(project, body.sceneId), body);
        else if (body.forget) forget(project, body.forget);
        else answer(project, needScene(project, body.sceneId), body);
        return send(res, 200, view(store.saveProject(project)));
      }
      if (b && c === 'stages' && m === 'GET') return send(res, 200, { stages: describeStages(needProject(b)) });
      // An earlier finished video, with its words, settings, pictures and clips.
      if (b && c === 'back' && m === 'POST') {
        const { file } = await readBody(req);
        if (activeRun(b)) throw new HttpError(409, 'Stop the work on this video first.');
        return send(res, 200, view(store.saveProject(bringBack(needProject(b), String(file)))));
      }
      // A picture that sets the place or the hero for all pictures of a gaming nostalgia video.
      if (b && c === 'masters' && (m === 'POST' || m === 'DELETE')) {
        const body = m === 'POST' ? await readBody(req) : null;
        if (activeRun(b)) throw new HttpError(409, 'Stop the work on this video first.');
        const name = body && await makeMaster(needProject(b), d, body);
        const project = needProject(b);
        const { [d]: _, ...rest } = project.masters ?? {};
        const masters = name ? { ...rest, [d]: name } : rest;
        if (Object.keys(masters).length) project.masters = masters;
        else delete project.masters;
        return send(res, 200, view(store.saveProject(project)));
      }
      // A film in one take: somebody's own words for a part, another version of it, or whether it goes on by itself.
      if (b && c === 'take' && m === 'PUT') {
        const body = await readBody(req);
        if (body.file !== undefined && activeRun(b)) throw new HttpError(409, 'Stop the work on this video first.');
        const project = needProject(b);
        changeTake(project, body);
        return send(res, 200, view(store.saveProject(project)));
      }
      // What will be sent to the picture model, and the pictures that all scenes share.
      if (b && c === 'plan' && m === 'GET') return send(res, 200, await describePlan(needProject(b)));
      if (b && c === 'parts' && d && ['POST', 'PUT'].includes(m)) {
        const upload = e === 'picture' && m === 'POST';
        const body = upload ? null : await readBody(req);
        if (activeRun(b)) throw new HttpError(409, 'Stop the work on this video first.');
        let file;
        if (upload) {
          file = await takeUpload(req, b, { type: 'image', name: `place-own-${Date.now()}.png`, convert: (raw, out) => cleanPicture(raw, out, PICTURE) });
          if (await maybeSomebody(b, file)) {
            fs.rmSync(path.join(mediaDir(b), file), { force: true });
            throw new HttpError(400, 'There may be somebody in this picture. Choose one of the place alone.');
          }
        }
        const project = needProject(b);
        let start = null;
        if (upload) bringPlace(project, d, file);
        else if (m === 'PUT') setPartPrompt(project, d, body.prompt);
        else if (d === 'approve') start = approveParts(project, body.names);
        else if (e === 'version') choosePart(project, d, body.file);
        else if (e === 'again') {
          forgetPart(project, d);
          project.waiting ??= { kind: 'pictures', tries: 1 };
          start = project.waiting.sceneId ? project.waiting : { kind: 'pictures' };
        } else throw new HttpError(404, 'unknown endpoint');
        store.saveProject(project);
        if (start) startRun(b, start);
        return send(res, 200, view(needProject(b)));
      }
      // One of the compared versions, for this scene and all others.
      if (b && c === 'way' && m === 'POST') {
        const { id } = await readBody(req);
        if (activeRun(b)) throw new HttpError(409, 'Stop the work on this video first.');
        const project = needProject(b);
        await chooseWay(project, id);
        return send(res, 200, view(store.saveProject(project)));
      }
      // Every scene once more from the same place, character and can.
      if (b && c === 'new-pictures' && m === 'POST') {
        await readBody(req);
        if (activeRun(b)) throw new HttpError(409, 'Stop the work on this video first.');
        const project = needProject(b);
        project.round = (project.round ?? 0) + 1;
        delete project.review; // every picture is made again, also those that were kept
        store.saveProject(project);
        startRun(b, { kind: 'pictures' });
        return send(res, 200, view(needProject(b)));
      }
      if (b && c === 'reference' && m === 'POST') {
        if (needProject(b).options.kind !== 'star') throw new HttpError(400, 'Only a video about a picture can use one.');
        const file = await takeUpload(req, b, { type: 'image', name: `reference-${Date.now()}.png`, convert: cleanReference });
        const seen = await lookAtPicture(path.join(mediaDir(b), file));
        const project = needProject(b);
        // When nobody could check the picture, treat it as a person, to be on the safe side.
        const { face = true, faces: _, ...looks } = seen || {};
        if (face && !project.options.person) {
          project.options = sanitizeOptions({ person: true }, project.options);
          project.notice = 'There seems to be a person in your picture, so they become a made character. The real life look is only for animals, places, things and made-up characters.';
        }
        if (project.reference) fs.rmSync(path.join(mediaDir(b), project.reference.file), { force: true });
        project.reference = { file };
        project.looks = looks;
        return send(res, 200, view(store.saveProject(project)));
      }
      if (b && c === 'clip' && m === 'POST') {
        if (needProject(b).options.kind !== 'own') throw new HttpError(400, 'This video is not made from your own clip.');
        const file = await takeUpload(req, b, { type: 'video', name: `own-${Date.now()}.mp4`, convert: cleanClip, limit: MAX_CLIP });
        const { seconds } = await probe(path.join(mediaDir(b), file));
        const project = needProject(b);
        if (project.clip) fs.rmSync(path.join(mediaDir(b), project.clip.file), { force: true });
        project.clip = { file, seconds };
        delete project.lines;
        return send(res, 200, view(store.saveProject(project)));
      }
      // Pictures that came with the prompt, sent one by one: the hero of this video, saved as a new character.
      if (b && c === 'pictures' && !d && m === 'POST') {
        let project = needProject(b);
        const made = project.promptHero || library.heroForPrompt(project).id;
        library.checkRoom(made);
        try {
          library.addPicture(made, await takeUpload(req, b, { type: 'image', name: `ref-${store.newId()}.png`, convert: cleanReference, dir: library.profileDir(made) }));
        } catch (err) {
          if (!project.promptHero) library.deleteProfile(made);
          throw err;
        }
        project = needProject(b);
        if (!project.promptHero) project.uses = (project.uses ?? []).filter((u) => u.type !== 'character');
        project.promptHero = made;
        library.useProfile(project, made);
        return send(res, 201, view(store.saveProject(project)));
      }
      // Add a profile to this video, bring its copy up to date, or take it out.
      if (b && c === 'uses' && d && ['PUT', 'DELETE'].includes(m)) {
        const project = needProject(b);
        const before = project.uses;
        (m === 'PUT' ? library.useProfile : library.stopUsing)(project, d);
        beginWithTheirs(project, before);
        return send(res, 200, view(store.saveProject(project)));
      }
      if (b && c === 'nostalgia' && m === 'POST') {
        const project = needProject(b);
        if (project.options.kind !== 'memory') throw new HttpError(400, 'Only a memory can be turned into Cinematic Gaming Nostalgia.');
        if (activeRun(b)) throw new HttpError(409, 'Stop the work on this video first.');
        turnIntoNostalgia(project);
        return send(res, 200, view(store.saveProject(project)));
      }
      if (b && c === 'usual-music' && m === 'POST') {
        const { music } = needProject(b);
        const { on } = await readBody(req);
        if (on && !music) throw new HttpError(400, 'Add your music first.');
        if (on) fs.copyFileSync(path.join(mediaDir(b), music.file), usualMusic());
        else fs.rmSync(usualMusic(), { force: true });
        store.writeJson(path.join(store.dataDir(), 'usual-music.json'), { name: on ? music.name : null });
        return send(res, 200, view(needProject(b)));
      }
      if (b && c === 'music') {
        let music = null;
        needProject(b);
        if (m === 'POST') {
          let label;
          try {
            label = decodeURIComponent(url.searchParams.get('name') || '').slice(0, 120);
          } catch {
            label = '';
          }
          music = { file: await takeUpload(req, b, { type: 'audio', name: `music-${Date.now()}.wav`, convert: cleanMusic }), name: label || 'Your music' };
        } else if (m !== 'DELETE') throw new HttpError(404, 'unknown endpoint');
        const project = needProject(b);
        if (project.music) fs.rmSync(path.join(mediaDir(b), project.music.file), { force: true });
        project.music = music;
        return send(res, 200, view(store.saveProject(project)));
      }
      // A meeting that is seen through the viewer's own eyes: which picture, which film, who says the words, or the older way.
      if (b && c === 'meeting' && !d && m === 'PUT') {
        const body = await readBody(req);
        // Who says the words can also be chosen while it is filmed, because the sound comes last.
        const [now, words] = [activeRun(b), Object.keys(body).every((k) => ['who', 'line'].includes(k))];
        if (now && !(words && now.kind === 'meeting' && now.sceneId === 'film')) throw new HttpError(409, 'Stop the work on this video first.');
        const project = needProject(b);
        changeMeeting(project, body);
        store.saveProject(project);
        if (body.picture || body.note !== undefined) await matchPictures(project).catch(console.error); // or they are shown as they were painted
        return send(res, 200, view(project));
      }
      if (b && c === 'meeting' && d === 'voice' && m === 'POST') {
        const file = await takeUpload(req, b, { type: 'audio', name: `own-words-${Date.now()}.wav`, convert: async (raw, target) => {
          const even = `${target}.even.wav`;
          try { await cleanVoice(raw, even); await onlyWords(even, target); } finally { fs.rmSync(even, { force: true }); }
        } });
        const project = needProject(b);
        ownVoice(project, file);
        return send(res, 200, view(store.saveProject(project)));
      }
      // The picture that the first scene starts from, sent before the scenes are written.
      if (b && c === 'opening' && m === 'POST') {
        if (!isScenes(needProject(b).options)) throw new HttpError(400, 'Only the scene editor starts from a picture.');
        const opening = await takeBase(req, b, store.newId());
        const project = needProject(b);
        project.opening = opening;
        return send(res, 200, view(store.saveProject(project)));
      }
      // The picture that a scene ends on.
      if (b && c === 'shots' && d && e === 'goal') {
        if (!isScenes(needProject(b).options)) throw new HttpError(400, 'Only the scene editor can end on a picture.');
        needScene(needProject(b), d);
        if (activeRun(b)) throw new HttpError(409, 'Stop the work on this video first.');
        let goal;
        if (m === 'POST') {
          const file = await takeUpload(req, b, { type: 'image', name: `goal-${store.newId()}.png`, convert: (raw, target) => cropPicture(raw, target, { ...PICTURE, ...cleanFrame() }) });
          goal = { file, face: await maybeSomebody(b, file) };
        } else if (m === 'PUT') {
          const now = mediaOf(needProject(b), d).goal;
          if (!now) throw new HttpError(404, 'Add that picture first.');
          goal = { ...now, made: (await readBody(req)).made === true };
        } else throw new HttpError(405, 'unknown method');
        const project = needProject(b);
        const mine = mediaOf(project, d);
        if (mine.goal && mine.goal.file !== goal.file) fs.rmSync(path.join(mediaDir(b), mine.goal.file), { force: true });
        mine.goal = goal;
        needScene(project, d).end = 'mine';
        return send(res, 200, view(store.saveProject(project)));
      }
      if (b && c === 'shots' && d && e === 'base') {
        if (!isScenes(needProject(b).options)) throw new HttpError(400, 'Only the scene editor starts from a picture.');
        needScene(needProject(b), d);
        if (activeRun(b)) throw new HttpError(409, 'Stop the work on this video first.');
        let base;
        if (m === 'POST') base = await takeBase(req, b, d);
        else if (m === 'PUT') {
          const { frame, made } = await readBody(req);
          const now = mediaOf(needProject(b), d).base;
          if (!now) throw new HttpError(404, 'Add your own picture first.');
          base = { ...now, ...(made !== undefined && { made: made === true }) };
          if (frame) {
            const crop = await cutBase(b, d, now.whole, cleanFrame(frame));
            Object.assign(base, { frame: cleanFrame(frame), crop, face: await maybeSomebody(b, crop) }); // another part can show somebody else
          }
        } else throw new HttpError(404, 'unknown endpoint');
        const project = needProject(b);
        setBase(project, needScene(project, d), base);
        return send(res, 200, view(store.saveProject(project)));
      }
      if (b && c === 'shots' && d) {
        needScene(needProject(b), d);
        const short = d.replaceAll('-', '').slice(0, 8);
        let edit;
        if (e === 'picture' && m === 'POST') {
          const file = await takeUpload(req, b, { type: 'image', name: `picture-${short}-${Date.now()}.png`, convert: (raw, out) => cleanPicture(raw, out, PICTURE) });
          const person = (await lookAtPicture(path.join(mediaDir(b), file)))?.face !== false;
          edit = (p) => { openAgain(p, d); byHand(p, d, 'own'); addVersion(p, d, 'picture', { file, own: true, person }, neededFiles(p)); };
        } else if (e === 'recording' && m === 'POST') {
          const file = await takeUpload(req, b, { type: 'audio', name: `voice-${short}-${Date.now()}.wav`, convert: cleanVoice });
          const { seconds } = await probe(path.join(mediaDir(b), file));
          edit = (p) => setRecording(p, d, { file, seconds });
        } else if (e === 'recording' && m === 'DELETE') {
          edit = (p) => setRecording(p, d, null);
        } else if (e === 'version' && m === 'POST') {
          const { kind, file } = await readBody(req);
          edit = (p, scene) => {
            if (!['picture', 'clip'].includes(kind) || !chooseVersion(p, scene, kind, file)) throw new HttpError(404, 'That version no longer exists.');
          };
        } else throw new HttpError(404, 'unknown endpoint');
        const project = needProject(b); // read again, because an upload takes time
        edit(project, needScene(project, d));
        if (e === 'recording') giveTime(project, needScene(project, d));
        return send(res, 200, view(store.saveProject(project)));
      }
      if (b && c === 'estimate' && m === 'GET') {
        return send(res, 200, budget.estimatePaid(needProject(b).scenes));
      }
      if (b && c === 'export' && m === 'POST') {
        const project = needProject(b);
        const result = await renderTestVideo(project);
        const fresh = needProject(b); // re-read in case scenes were saved during the render
        fresh.exports = [result, ...(fresh.exports || [])].slice(0, 10);
        store.saveProject(fresh);
        return send(res, 200, result);
      }
      if (b && c === 'approvals' && !d && m === 'POST') {
        return send(res, 201, budget.requestApproval(needProject(b)));
      }
      if (b && c === 'paid-generate' && m === 'POST') {
        const body = await readBody(req);
        return send(res, 200, budget.runPaidGeneration(body.approvalId, needProject(b)));
      }
    }
    throw new HttpError(404, 'unknown endpoint');
  }

  if (parts[0] === 'files' && m === 'GET') {
    const [, id, folder, file] = parts;
    if (id === 'voices' && !file && /^\w+\.mp3$/.test(folder || '')) return serveFile(req, res, heard(folder), store.dataDir());
    // The report of the test of this Mac, to save and send to Claude, and what is shown of it on the page.
    if (id === 'mac-test' && folder === 'report' && !file) {
      const page = reportPage();
      if (!page) throw new HttpError(404, 'This Mac was not tested yet.');
      reportSaved();
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-disposition': `attachment; filename="${reportName()}"`, 'cache-control': 'no-store' });
      return res.end(page);
    }
    if (id === 'mac-test' && !file && /^[\w.-]+\.(jpg|mp4)$/.test(folder || '')) return serveFile(req, res, shownFile(folder), store.dataDir());
    if (id === 'motion-test' && !file && /^[\w.-]+\.(mp4|png)$/.test(folder || '')) return serveFile(req, res, shownIn(folder), store.dataDir());
    if (id === 'motions' && !file && /^[\w-]+\.mp4$/.test(folder || '')) return serveFile(req, res, motionVideo(folder.slice(0, -4)), store.dataDir());
    if (id === 'tests' && !file && /^[\w.-]+\.mp4$/.test(folder || '')) return serveFile(req, res, path.join(testsDir(), folder), store.dataDir());
    if (['library', 'earlier'].includes(folder) && store.isValidId(id) && /^[\w.-]+\.png$/.test(file || '')) return serveFile(req, res, path.join(folder === 'earlier' ? library.earlierDir(id) : library.profileDir(id), file), store.dataDir());
    // What somebody brought along: /files/<who>/shelf/<which>/<file>, and a video's own copy of it under kit.
    if (['shelf', 'kit'].includes(folder) && store.isValidId(id) && /^[\w-]+$/.test(file || '') && /^[\w.-]+$/.test(parts[4] || '') && !parts[4].startsWith('.')) {
      const from = folder === 'shelf' ? shelf.assetDir(id, file) : shelf.kitDir(store.projectDir(id), file);
      const save = url.searchParams.get('save'); // its own name, for the download
      if (save) res.setHeader('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(save)}`);
      return serveFile(req, res, path.join(from, parts[4]), store.dataDir());
    }
    if (!store.isValidId(id) || !['exports', 'frames', 'media'].includes(folder) || !/^[\w.-]+$/.test(file || '')) {
      throw new HttpError(404, 'not found');
    }
    return serveFile(req, res, path.join(store.projectDir(id), folder, file), store.dataDir());
  }

  if (m === 'GET') {
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    return serveFile(req, res, path.join(PUBLIC, rel), PUBLIC);
  }
  throw new HttpError(404, 'not found');
}

function setRecording(project, sceneId, recording) {
  const m = mediaOf(project, sceneId);
  if (m.recording) fs.rmSync(path.join(mediaDir(project.id), m.recording.file), { force: true });
  m.recording = recording;
}

let closing = false;
async function shutDown() {
  if (closing) return;
  closing = true;
  end();
  closeLine();
  stopAll();
  await Promise.all([stopComfy(), closeDrawer()]);
  process.exit(0);
}

// What was begun before the app was closed goes on, and what a crash left behind is ended first.
async function goOn() {
  await endLeftovers().catch(console.error);
  await endForgottenDrawer().catch(console.error);
  await wakeTest().catch(console.error);
  try { leanCloser(); } catch (err) { console.error(err); } // before anything is made of it
  openLine();
  begin();
  await shelf.mendColours().catch(console.error);
}
export function createServer() {
  const server = http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      const status = err.status || (/not found|already running|no scenes|required/i.test(err.message) ? 400 : 500);
      if (status >= 500) console.error(err);
      if (!res.headersSent) send(res, status, { error: err.message });
      else res.end();
    });
  });
  // A second copy that is opened by mistake finds the door taken. It must not touch anything of the first one before it knows that.
  server.once('listening', () => { setDoor(server.address()?.port ?? null); return goOn(); });
  // A connection to the page is usually closed after five quiet seconds. When the computer is so busy that this happens late, a press on a
  // button meets a door that is just closing, and fails. Nobody else talks to this app, so its door stays open.
  server.keepAliveTimeout = 600000;
  const { close } = server;
  server.close = (...rest) => { server.keepAliveTimeout = 1; return close.apply(server, rest); }; // and once it is closed, nothing keeps it open
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  budget.loadConfig(); // fail fast on a broken budget config
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, shutDown);
  createServer().listen(PORT, HOST, () => {
    console.log(`Nostalgia Studio running at http://${HOST}:${PORT}`);
    console.log(`Data folder: ${store.dataDir()}`);
  });
}
