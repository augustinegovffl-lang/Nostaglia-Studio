// A scene of somebody's own files, filmed by the video AI along the app's own drawing of it, with their files laid over that film exactly as they are.
//
// The app draws every such scene itself, to a hair the way it was put together. That is its clip, and it stays its clip for as long as nobody chooses another one.
// This makes a second one to choose from, in the way that they liked best in the movement test (src/motion-test.js). The video AI is shown the scene without
// anything of theirs, picture by picture, and films the place and the viewer's own hands, legs and car, so that they look real. What it has never seen, it
// can't change. Then their files come over it. No film follows a drawing exactly, so it is measured how far the ground around every file has moved, and the
// file goes along with that, see scripts/lay_over.py.
//
// Nobody can say without looking whether that is better, so a person picks between the two, see src/autopilot/along.js. The film of a scene goes on from the
// film of the one before it, so that they are one movement and in the same light.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanScene, planOf, shownAt } from '../../public/composite/plan.js';
import { goesOn } from '../../public/composite/stories.js';
import { eyesOf } from '../../public/composite/you.js';
import { newSeed } from '../comfy.js';
import { compositeKey, drawnKey, drawScene, madeWith, secondsOf, stillAt } from '../composite/film.js';
import { layScenes, putUnder, soundKey } from '../composite/sound.js';
import { stepsOf } from '../composite/steps.js';
import { addonFile, hasAddon, megabytes } from '../encounter/addons.js';
import { joinPieces, SIZES } from '../encounter/film.js';
import { COLOUR_TAGS, EXACT, fitPicture, output, probe, quiet, videoCodec } from '../film.js';
import { narratorPython } from '../local.js';
import { currentClip } from '../media.js';
import { VERSIONS } from '../motion-test.js';
import { stateOf } from '../review.js';
import { addVersion, mediaDir, mediaOf } from '../shot-files.js';
import { canSmooth, smoothClip } from '../smooth.js';
import { fingerprint, isComposite } from '../storyboard.js';
import { TRIES } from '../tries.js';
import { neededFiles } from '../versions.js';
import { FFMPEG, run } from '../video.js';
import { boxOf } from './knows.js';
import { cameraIn } from './words.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const FPS = 24; // of the video AI
const CARRY = 9; // pictures of the piece before, or of the scene before, that a film goes on from
export const FOLLOWS = 0.1; // how well the lines of a film have to be those of the drawing. Films that have nothing to do with it had 0.02 at most, and the real one of 29 December 2026 had 0.27
const LAY = fileURLToPath(new URL('../../scripts/lay_over.py', import.meta.url));
const DEPTH = fileURLToPath(new URL('../../scripts/depth_film.py', import.meta.url));

// What each version of the movement test does with a scene. under: the drawing that the film lies on, see draw() in public/composite/engine.js. over: what is
// laid over the film. guide: what the video AI is shown, that drawing itself, or how far away everything in it is.
// In version A it gets only words, so nobody knows where it moves its camera, and nothing fits over its film.
const WITH = {
  b: { under: 'place', over: 'things', guide: 'depth' }, // hands and legs can't be told from how far away they are, so they stay as the app draws them
  c: { under: 'you', over: 'files', guide: 'under', says: '3DREAL. Make it photorealistic. ' },
};
const chosen = (project) => stepsOf(project)?.movement ?? null;

// ---------- Whether it is possible ----------
// The clip that the app has drawn of a scene as it is now.
export const drawnClip = (project, scene) => { const key = drawnKey(project, scene); return project.media?.[scene.id]?.clips.findLast((v) => !v.along && v.drawn === key) ?? null; };
// The newest film of a scene as it is now.
export const filmOf = (project, scene) => { const key = drawnKey(project, scene); return project.media?.[scene.id]?.clips.findLast((v) => v.along?.of === key) ?? null; };
// Why a scene can't be filmed like this, in one sentence, or null.
export function whyNotAlong(project, scene) {
  if (!isComposite(project.options) || !scene?.composite) return 'This only works for a scene that you put together from your own files.';
  const id = chosen(project);
  if (!id) return 'First choose the best way in the movement test.';
  const how = WITH[id];
  if (!how) return 'You chose version A in the movement test. There the video AI gets only words and moves the camera as it likes, so nobody knows where your files belong in its film. Your scenes stay as the app draws them.';
  const { letter, addon } = VERSIONS[id];
  if (!hasAddon(addon)) return `The free add-on of version ${letter} is not on this Mac any more (${megabytes(addon)} MB). The movement test fetches it again.`;
  if (!canSmooth()) return 'The app can\'t measure a film on this Mac yet. Install the free voice first, because that brings the program for it along.';
  const back = project.kit?.[scene.composite.background?.asset];
  if (!back?.place) return 'The place of this scene is your own picture, and the video AI would paint it anew. So this scene stays as the app draws it.';
  if (how.over === 'things' && (scene.composite.front?.length || back.nearer?.some((n) => n.front))) return `Something of this place stands in front of everybody, and version ${letter} can't tell that. So this scene stays as the app draws it.`;
  return drawnClip(project, scene) ? null : 'First the app has to draw this scene itself.';
}

// ---------- What somebody has said about it ----------
// Which of its two clips they want for a scene: { of, way, what, file, at }. what: 'film', 'drawn' for the one of the app, 'again' when it shall be filmed once
// more, or 'astray' when the video AI didn't follow the scene, so that there is nothing to choose from. It counts for the scene as it is now, and for the
// version of the movement test that is chosen now.
export function saidOf(project, scene) {
  const said = project.along?.[scene.id];
  return said && said.way === chosen(project) && said.of === drawnKey(project, scene) ? said : null;
}
export function sayWhich(project, scene, what, file = null) {
  const there = new Set(project.scenes.map((s) => s.id));
  project.along = { ...Object.fromEntries(Object.entries(project.along ?? {}).filter(([id]) => there.has(id))), [scene.id]: { of: drawnKey(project, scene), way: chosen(project), what, file, at: new Date().toISOString() } };
}
// What counts for a scene now: 'film' or 'drawn' for the one that they took, 'again', 'astray', or null as long as nothing is decided. Whoever has brought a
// version back in the scene itself, or in its review, and said yes to it has decided with that as well.
export function tookOf(project, scene) {
  const said = saidOf(project, scene)?.what ?? null;
  const clip = stateOf(project, scene).state === 'kept' ? currentClip(project, scene) : null;
  return clip?.along ? 'film' : clip && said === 'film' ? 'drawn' : said;
}
// How often a scene was filmed the way it is now.
export const triesOf = (project, scene) => filmOf(project, scene)?.along.tries ?? 0;
// The film that somebody can choose now, or null. One that shall be made once more is none.
export function filmToSee(project, scene) {
  const film = filmOf(project, scene);
  const said = saidOf(project, scene);
  return film && !(said?.what === 'again' && said.file === film.file) ? film : null;
}

// ---------- The words ----------
// Never anything of theirs, or it would be painted into the film, also after a "no" or a "without".
const PLACES = { 'evening-hill': 'open countryside at sunset, with dark green grass that moves a little in the wind, a dirt road that climbs over a hill from the left to the right, rolling hills far away, and a deep red and orange evening sky' };
const MOVES = {
  seat: 'The viewer sits still in the driver\'s seat of the own car and looks out of its open side window. The window frame, the door and the side mirror are those of a real car.',
  out: 'The viewer opens the door of the own car, gets out and stands up, with the head going along softly.',
  walk: 'The viewer walks forward through the grass at an easy pace, and the picture goes up and down a little with every step.',
  back: 'The viewer takes a slow step back.',
  over: 'The viewer stands still and turns the head slowly.',
  stand: 'The viewer stands still and breathes calmly.',
  lean: 'The viewer leans forward a little.',
  kneel: 'The viewer bends down slowly.',
};
const BODY = 'The hands, sleeves, legs and shoes that come into view are the viewer\'s own and those of a real person: skin with fine lines, a dark canvas jacket, blue jeans and dark canvas shoes.';
export function wordsAlong(project, scene, { from = 0, to = secondsOf(scene) } = {}) {
  const how = WITH[chosen(project)] ?? WITH.c;
  const plan = planOf(project, cleanScene(scene.composite));
  const place = PLACES[project.kit?.[scene.composite.background.asset]?.place] ?? 'the place of the first picture';
  return `${how.says ?? ''}A single continuous first-person shot through the eyes of a person. ${MOVES[cameraIn(plan, from, to)] ?? MOVES.stand}${how.under === 'you' && plan.you ? ` ${BODY}` : ''} The place is ${place}. It stays the same from beginning to end, with the same ground and the same light. The camera moves like the head of a real person, with soft starts and soft stops. Sharp and full of fine detail.`;
}

// ---------- The pieces ----------
// A film is made in pieces of about four seconds, as even as they can be. Each of them is 8k + 1 pictures long, and each one but the first begins with the last
// nine of the one before. The tests make shorter ones.
const LONG = Number(process.env.NOSTALGIA_FILM_STEPS) || 12;
export function piecesFor(frames) {
  const steps = (frames - 1) / 8;
  const many = Math.max(1, Math.ceil(steps / LONG));
  const cut = (i) => Math.round((i * steps) / many) * 8;
  return Array.from({ length: many }, (_, i) => ({ id: `part-${i + 1}`, from: i ? cut(i) - 8 : 0, to: cut(i + 1), carry: i ? CARRY : 0 }));
}
// Which pictures the video AI films for a scene. lead: those of the scene before that it goes on from. own: those of the scene. rest: how often its last one is
// held, because it only makes films of 8k + 1 pictures.
export function framesAlong(project, scene) {
  const lead = filmBefore(project, scene) ? CARRY : 0;
  const own = Math.max(1, Math.round(secondsOf(scene) * FPS));
  const rest = (8 - ((lead + own - 1) % 8)) % 8;
  return { lead, own, rest, all: lead + own + rest };
}
// The film of the scene before, when this scene goes on where that one ends: { scene, version }. The one that they took, or the newest as long as nothing is
// decided. None when they have chosen the one of the app there, because then that is what comes before this scene.
function filmBefore(project, scene) {
  const i = project.scenes.findIndex((s) => s.id === scene.id);
  const before = project.scenes[i - 1];
  const took = before?.composite ? tookOf(project, before) : 'drawn';
  const version = took === 'drawn' ? null : took === 'film' ? currentClip(project, before) : filmOf(project, before);
  if (!version || version.along.way !== chosen(project)) return null;
  if (!scene.composite.you || scene.composite.background?.asset !== before.composite.background?.asset || !goesOn(project, i)) return null; // it is meant as a cut
  return fs.existsSync(path.join(mediaDir(project.id), version.raw)) ? { scene: before, version } : null;
}

// ---------- Making it ----------
const small = () => (process.env.NOSTALGIA_SCENES ? {} : { ...SIZES[0], passes: 3 }); // for the tests as small as everything else
// Some of the pictures of a film, in another size.
const cutOf = async (source, target, { from, to }, { width, height }) => run(FFMPEG(), [...quiet, '-i', source, '-vf', `select='between(n\\,${from}\\,${to})',setpts=N/${FPS}/TB,scale=${width}:${height}:${EXACT}:in_color_matrix=bt709:out_color_matrix=bt709,format=yuv420p`, '-r', String(FPS), '-an', ...await videoCodec('master'), ...COLOUR_TAGS, target], { timeoutMs: 600000 });
// The last pictures of a film, the way that the video AI writes its own ones: without loss, and in the older system of colours that it reads them in.
const endOf = (source, target, from, { older = false } = {}) => run(FFMPEG(), [...quiet, '-i', source, '-vf', `select='gte(n\\,${from})',setpts=N/${FPS}/TB${older ? `,scale=in_color_matrix=bt709:out_color_matrix=bt601:out_range=tv:${EXACT},format=yuv420p,setparams=colorspace=unknown` : ''}`, '-r', String(FPS), '-an', '-c:v', 'ffv1', target], { timeoutMs: 600000 });

// Where every own file is in each picture of the drawing, from 0 to 1: [{ id, at: [[left, top, right, bottom] or null, …] }]. The pictures of the scene before
// come first, and at the end the last one is held.
function placesOf(project, scene, before, { lead, own, rest }) {
  const plan = planOf(project, cleanScene(scene.composite));
  const last = before && planOf(project, cleanScene(before.scene.composite));
  const was = before && Math.round(secondsOf(before.scene) * FPS);
  const box = (p, thing, n) => { const b = thing && boxOf(p, thing, Math.min(n / FPS, p.seconds)); return b ? [b.left, b.top, b.right, b.bottom] : null; };
  return plan.things.map((thing) => ({
    id: thing.id, at: [
      ...Array.from({ length: lead }, (_, i) => box(last, last.things.find((t) => t.id === thing.id), was - lead + i)),
      ...Array.from({ length: own + rest }, (_, i) => box(plan, thing, Math.min(own - 1, i))),
    ],
  }));
}
// How far away everything in the empty place is, as a film. In it are only the ground and the sky.
async function depthOf(project, scene, before, { lead, own, rest }, target) {
  const eyes = (s, n) => { const plan = planOf(project, cleanScene(s.composite)); const e = eyesOf(plan, Math.min(n / FPS, plan.seconds)); return [e.x, e.y, e.z, e.yaw, e.pitch, e.roll ?? 0]; };
  const was = before && Math.round(secondsOf(before.scene) * FPS);
  const all = [...Array.from({ length: lead }, (_, i) => eyes(before.scene, was - lead + i)), ...Array.from({ length: own + rest }, (_, i) => eyes(scene, Math.min(own - 1, i)))];
  await output(narratorPython(), [DEPTH], JSON.stringify({ ...SIZES[0], fps: FPS, ffmpeg: FFMPEG(), target, view: cleanScene(scene.composite).view, eyes: all, things: [] }));
}
// Runs the script that measures and lays over. told: { seen } and { laid } after every picture.
async function lay(job, { child, told = () => {} } = {}) {
  let rest = '';
  const listen = (program) => { child?.(program); program.stderr?.on('data', (some) => { const lines = (rest + some).split('\n'); rest = lines.pop(); for (const line of lines) if (line.startsWith('{')) { try { told(JSON.parse(line)); } catch { /* a line of the program itself */ } } }); };
  return JSON.parse((await output(narratorPython(), [LAY], JSON.stringify({ ...job, ffmpeg: FFMPEG() }), listen, { timeoutMs: 3600000 })).trim().split('\n').pop());
}

// Films a scene along its drawing, and lays the own files over it. It becomes a version of its clip, and the one that the scene has stays chosen. Whatever is
// finished stays when this is ended in between, and the next time it goes on from there. Gives the name of the file.
//   look()              the video as it is saved now          tell(words)   what is being done
//   change(edit)        changes the saved video               check()       throws when somebody has stopped it
//   follow(…)           films one piece, see follower in src/runs.js        part(n), next()   how far it is
//   child(program)      a program that has to end when somebody stops it    watch(file)       what can be measured in the finished clip
export async function filmAlong({ look, tell, change, check, follow, part = () => {}, next = () => {}, child = () => {}, watch = async () => undefined }, sceneId) {
  const project = look();
  const scene = structuredClone(project.scenes.find((s) => s.id === sceneId));
  const why = whyNotAlong(project, scene);
  if (why) throw fail(why, 409);
  const way = chosen(project);
  const how = WITH[way];
  const dir = mediaDir(project.id);
  const at = (file) => path.join(dir, file);
  const has = (file) => !!file && fs.existsSync(at(file));
  const drawn = drawnClip(project, scene);
  // What it is made of is written down now. When somebody moves something in the scene meanwhile, this is a film of how it was before.
  const is = { ...madeWith(project, scene), way: 'hybrid', key: compositeKey(project, scene) };
  const of = drawnKey(project, scene);
  const before = filmBefore(project, scene);
  const frames = framesAlong(project, scene);
  const n = project.scenes.length > 1 ? `scene ${project.scenes.findIndex((s) => s.id === sceneId) + 1}` : 'your scene';
  const short = sceneId.replaceAll('-', '').slice(0, 8);
  // What was made for exactly this film already. Everything else of an earlier try goes.
  const tries = triesOf(project, scene);
  const clip = await probe(at(drawn.file));
  const key = fingerprint('along 1', way, of, clip.width, clip.fps, before?.version.raw ?? null, tries);
  const mine = () => { const w = look().media?.[sceneId]?.filming; return w?.key === key ? w : null; };
  const work = (name) => `along-${short}-${key}-${name}`;
  const old = (f) => new RegExp(`^(half-)?along-${short}-`).test(f) || (/^(half-)?along-/.test(f) && Date.now() - fs.statSync(at(f)).mtimeMs > 7 * 24 * 3600000);
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) if (old(f) && !f.includes(`-${key}-`)) fs.rmSync(at(f), { force: true });
  const wipe = () => { for (const f of fs.readdirSync(dir)) if (new RegExp(`^(half-)?along-${short}-`).test(f)) fs.rmSync(at(f), { force: true }); };
  if (!mine()) change((p) => { mediaOf(p, sceneId).filming = { key, way, pieces: {} }; });
  // A file is only there under its name when it is whole.
  const once = async (name, make) => { const file = work(name); if (!has(file)) { const half = at(`half-${file}`); try { await make(half); fs.renameSync(half, at(file)); } finally { fs.rmSync(half, { force: true }); } } return at(file); };
  const size = () => mine()?.size ?? before?.version.along.size ?? null;

  // Everything that the app draws for it comes first. Afterwards the video AI fills the memory of this Mac.
  tell(`Drawing ${n} without your files, for the video AI`);
  const under = await once('under.mp4', async (target) => {
    const [first, own] = ['lead', 'own'].map((x) => `${target}-${x}.mp4`);
    try {
      const draw = (s, file, more = {}) => drawScene(project, s, file, { ...small(), fps: FPS, only: how.under, check, onProgress: part, ...more });
      if (before) { const end = Math.round(secondsOf(before.scene) * FPS); await draw(before.scene, first, { from: (end - CARRY) / FPS, to: end / FPS }); }
      await draw(scene, own);
      await run(FFMPEG(), [...quiet, ...(before ? ['-i', first] : []), '-i', own, '-filter_complex', `${before ? '[0:v][1:v]concat=n=2:v=1:a=0' : '[0:v]null'},tpad=stop_mode=clone:stop=${frames.rest},settb=1/${FPS},setpts=N,trim=end_frame=${frames.all}[v]`, '-map', '[v]', '-r', String(FPS), ...await videoCodec('master'), ...COLOUR_TAGS, target], { timeoutMs: 600000 });
    } finally { for (const f of [first, own]) fs.rmSync(f, { force: true }); }
  });
  part(0);
  const guide = how.guide === 'depth' ? await once('depth.mp4', (target) => depthOf(project, scene, before, frames, target)) : under;
  const first = before ? null : await once('first.png', (target) => stillAt(project, 0, target, { ...SIZES[0], ...(process.env.NOSTALGIA_SCENES ? { passes: 1 } : { passes: 6 }), only: how.under, sceneId, check }));
  tell('Drawing your own files alone');
  const layer = await once('over.mov', (target) => drawScene(project, scene, target, { width: clip.width, height: clip.height, fps: Math.round(clip.fps), only: how.over, check, onProgress: part }));
  part(0);
  next();

  // The pieces, one after the other. Each of them is held against the drawing right away, and one that goes its own way is filmed again.
  const pieces = piecesFor(frames.all);
  const label = (p) => `Filming ${n} along its drawing${pieces.length > 1 ? `, part ${pieces.indexOf(p) + 1} of ${pieces.length}` : ''}`;
  for (const [i, piece] of pieces.entries()) {
    if (has(mine()?.pieces[piece.id]?.file)) { next(); continue; }
    const long = piece.to - piece.from + 1;
    const [cut, end, start, seen] = ['cut.mp4', 'end.mkv', 'start.png', 'seen.mp4'].map((x) => at(work(`${piece.id}-${x}`)));
    const secondsIn = (f) => Math.min(frames.own, Math.max(0, f - frames.lead)) / FPS;
    const words = wordsAlong(project, scene, { from: secondsIn(piece.from), to: Math.max(secondsIn(piece.to), secondsIn(piece.from) + 0.1) });
    try {
      for (let t = 1; ; t += 1) { // every try has a seed of its own
        const file = work(`${piece.id}-${Date.now()}.mp4`);
        const made = await follow(label(piece), {
          id: sceneId, prompt: words, seed: newSeed(), frames: long, from: [], ...(size() && { size: size() }),
          plan: async (wanted) => {
            await cutOf(guide, cut, piece, wanted);
            const last = i ? mine().pieces[pieces[i - 1].id] : null;
            if (last) await endOf(at(last.file), end, last.frames - CARRY);
            else if (before) await endOf(at(before.version.raw), end, before.version.along.frames - CARRY, { older: true });
            else await fitPicture(first, start, wanted);
            const goesFrom = last || before;
            return { loras: [[addonFile(VERSIONS[way].addon), 1]], guides: [[cut, 1]], pictures: goesFrom ? [] : [[start, 0, 1]], before: goesFrom ? end : null, passes: 1 };
          },
        }, file);
        check();
        tell(`Looking whether the film follows ${n}`);
        await cutOf(under, seen, piece, { width: made.width, height: made.height });
        const { follows, least } = await lay({ film: at(file), guide: seen }, { child });
        check();
        if (follows >= FOLLOWS) { change((p) => { const w = mediaOf(p, sceneId).filming; w.size = { width: made.width, height: made.height }; w.pieces[piece.id] = { file, frames: long, seed: made.seed, follows, least, words, seconds: made.measured?.seconds ?? null }; }); break; }
        fs.rmSync(at(file), { force: true });
        if (t >= TRIES) { wipe(); change((p) => { delete mediaOf(p, sceneId).filming; const now = p.scenes.find((s) => s.id === sceneId); if (now) sayWhich(p, now, 'astray'); }); throw Object.assign(fail(`The video AI didn't follow ${n} in ${TRIES} tries, so nothing would fit over its film. Your scene stays as the app has drawn it.`, 409), { final: true }); }
      }
    } finally { for (const f of [cut, end, start, seen]) fs.rmSync(f, { force: true }); }
    next();
  }

  // One film out of them. raw: only the pictures of this scene, on which the film of the next scene goes on.
  tell('Joining the film');
  const stamp = Date.now();
  const [raw, file] = [`raw-${short}-${stamp}.mp4`, `clip-${short}-${stamp}.mp4`];
  const temporary = ['joined.mp4', 'whole.mp4', 'smooth.mkv', 'laid.mp4', 'sound.wav', 'lead.mkv'].map((x) => at(work(x)));
  const [joined, whole, smooth, laid, sound, tail] = temporary;
  const made = structuredClone(mine());
  const done = made.pieces;
  const written = async (source, target, [from, to]) => run(FFMPEG(), [...quiet, '-i', source, '-an', '-vf', `trim=start_frame=${from}:end_frame=${to},settb=1/${FPS},setpts=N,scale=out_color_matrix=bt709:out_range=tv:${EXACT},format=yuv420p`, '-r', String(FPS), ...await videoCodec('master'), ...COLOUR_TAGS, '-movflags', '+faststart', target], { timeoutMs: 600000 });
  try {
    // Where it goes on from the scene before, the end of that film is its first piece. So the light is brought to that one's, and one melts into the other.
    const early = before ? 2 * CARRY - 1 : 0;
    if (before) await endOf(at(before.version.raw), tail, before.version.along.frames - early, { older: true });
    await joinPieces([...(before ? [{ from: 0, to: early - 1, carry: 0, file: tail }] : []), ...pieces.map((p, i) => ({ ...p, carry: before && !i ? CARRY : p.carry, file: at(done[p.id].file) }))], joined);
    const skip = before ? early - CARRY : 0;
    await written(joined, whole, [skip, skip + frames.all]);
    await written(joined, at(raw), [skip + frames.lead, skip + frames.lead + frames.own]);
    check();
    tell('Making the movement smooth');
    const twice = clip.fps > FPS * 1.5;
    const even = twice ? await smoothClip(at(raw), smooth, { times: 2 }) : null;
    check();
    tell('Laying your own files over it');
    const plan = planOf(project, cleanScene(scene.composite));
    const fps = Math.round(clip.fps);
    const count = Math.max(1, Math.round(secondsOf(scene) * fps));
    const said = await lay({
      film: whole, guide: under, lead: frames.lead, layer, things: placesOf(project, scene, before, frames),
      ...(even?.drawn ? { base: smooth, pace: 2 * FPS } : { base: at(raw), pace: FPS }),
      ...(plan.fade && { shown: Array.from({ length: count }, (_, i) => Math.round(shownAt(plan, i / fps) * 1e4) / 1e4) }),
      width: clip.width, height: clip.height, fps, codec: [...await videoCodec('master'), '-pix_fmt', 'yuv420p'], target: laid,
    }, { child, told: ({ seen, laid: over }) => part(seen ? 0.4 * (seen / frames.all) : 0.4 + 0.6 * (over / count)) });
    check();
    part(0);
    if (soundKey(project, scene)) {
      tell('Putting the sound under it');
      const heard = await layScenes(project, [scene], sound);
      await putUnder(laid, heard?.file, at(file));
    } else fs.renameSync(laid, at(file));
    const seen = await watch(at(file));
    let kept = false;
    change((p) => {
      const now = p.scenes.find((s) => s.id === sceneId);
      const m = mediaOf(p, sceneId);
      delete m.filming;
      if (!now) return;
      kept = true;
      const had = m.clip;
      addVersion(p, sceneId, 'clip', {
        ...is, file, raw, seconds: secondsOf(scene), seen, createdAt: new Date().toISOString(),
        along: {
          of, way, size: made.size, frames: frames.own, from: before?.version.file ?? null, tries: tries + 1, follows: said.follows, least: said.least, things: said.things,
          parts: pieces.map((x) => { const { seed, words, follows, seconds } = done[x.id]; return { seconds: [x.from + x.carry - frames.lead, x.to + 1 - frames.lead].map((f) => Math.round((Math.min(frames.own, Math.max(0, f)) / FPS) * 10) / 10), seed, words, follows, took: seconds }; }),
        },
      }, new Set([...neededFiles(p), drawn.file, had].filter(Boolean)));
      if (had) m.clip = had; // a person picks
    });
    if (!kept) for (const f of [raw, file]) fs.rmSync(at(f), { force: true });
    else wipe();
    return kept ? file : null;
  } catch (err) {
    for (const f of [raw, file]) fs.rmSync(at(f), { force: true });
    throw err;
  } finally {
    for (const f of temporary) fs.rmSync(f, { force: true });
  }
}
