// Makes the meeting of a gaming nostalgia video: the viewer walks up to somebody, who hears them and knows them again, see story.js. The
// 3D stage leads. It draws a rough film of everything that happens, the picture model paints five moments of it so that they look real, and
// somebody says yes to them. Then the video model films from one to the next, and follows the rough film picture by picture. So the way
// everybody moves is decided on the stage, how everything looks is decided in the pictures, and the video model only has to bring the two
// together. The steps are heard when a foot comes down, because the stage knows when that is.
//
// project.meeting = {
//   off                          somebody wants the older way
//   note, line                   what should be different in the pictures, and other words for the viewer than ours
//   notes: { [moment]: words }   the same for one picture, said when somebody looked at it beside their own ones, see src/approval/moments.js
//   voice: { who, file, words }  who says them: 'sean', 'own' or 'none'
//   roughs: { [key]: { plan, frames, film, flat, depth, stills: { [moment]: file } } }    what the stage drew
//   keys: { [moment]: { now, versions: [{ id, file, of, like, made }] } }                 the painted pictures. of: what they were made from,
//                                like: how well they kept the view of the rough film
//   way                          'real' or 'depth', how the video model follows, see WAYS
//   takes: [{ id, way, of, rough, seed, pictures, pieces: { [piece]: { file, made } }, raw, clip, fps, film, sound }], now
// }
import fs from 'node:fs';
import path from 'node:path';
import { COLOUR_TAGS, COLOURS, EXACT, loudnessOf, ONLY_WORLD, probe, quiet, videoCodec } from '../film.js';
import { finishClip, lightOff } from '../hand.js';
import { heroPicture } from '../key-pictures.js';
import { staysFlat, staysSame } from '../approval/ways.js';
import { heroOf } from '../library.js';
import { mediaDir } from '../media.js';
import { inOneTake } from '../one-take.js';
import { partNamed, prepareRefs } from '../parts.js';
import { canSmooth, smoothClip } from '../smooth.js';
import { fingerprint } from '../storyboard.js';
import { seedFor } from '../take.js';
import { TRIES } from '../tries.js';
import { FFMPEG, run } from '../video.js';
import { ADDONS, addonFile, hasAddon, megabytes } from './addons.js';
import { leftOvers, likePainted, match } from './grade.js';
import { KEPT, sameView } from './layout.js';
import { encounterSound } from './sound.js';
import { beatsOf, firstWords, FPS, meetingOf, MOMENTS, ORDER, piecesOf, sceneOf } from './story.js';
import { filmWords, paintWords, wantsCar, wantsHero, wishFor } from './words.js';

const at = (project, file) => path.join(mediaDir(project.id), file);
const has = (project, file) => !!file && fs.existsSync(at(project, file));
const fail = (status, message) => Object.assign(new Error(message), { status });
const capital = (t) => t[0].toUpperCase() + t.slice(1);

// The rough film is as large as the paintings, because with them on it, it can be the film itself. The video model gets it smaller.
export const PAINTED = { width: 720, height: 1280 };
export const ROUGH = PAINTED;
const SMOOTH = 2; // the rough film has as many more pictures a second than the video model makes, so that it can be judged
// The sizes that the video model films in. Both sides have to be multiples of 32.
export const SIZES = [{ width: 576, height: 1024 }, { width: 480, height: 864 }];
const KEEP = { roughs: 3, versions: 12, takes: 8, laid: 3 };
// Changes when the stage is directed anew, and the value from before goes to the front of EARLIER. A video whose five pictures were painted
// from an earlier one stays with these until somebody wants the newer one. An update never takes away what was painted.
const DIRECTED = 'opening-12';
const EARLIER = ['opening-10', 'opening-7'];
// Changes when the painted pictures are matched, or laid onto the stage, in another way. Then only that is done anew.
const LAID = 'laid-3';

// How the video model is made to follow. addon: which file taught it that. guide: what it follows. pictures: how firmly it holds on to the
// painted pictures on the way. The first picture of a film is always taken exactly as it is. stage: without the video model, the 3D stage
// with the paintings on it is the film.
const WAYS = {
  real: { addon: 'real', firm: 0.85, title: 'your pictures on the moving 3D film' },
  depth: { addon: 'depth', firm: 1, title: 'how far away everything is' },
  stage: { addon: null, title: 'no video AI' },
};

// ---------- What there is ----------
// The meeting of a video, or null when it can't be told like this: another vehicle than an open car, another light, or an own story.
export const meetingIn = (project) => (inOneTake(project) ? meetingOf(project) : null);
export const isOn = (project) => !!meetingIn(project) && !project.meeting?.off;

// What is told of somebody's looks by now wasn't all known to the earlier ones.
const looksThen = ({ someone: { tuft, ...someone }, ...looks }) => ({ someone, ...looks });
const roughKey = (me, directed = DIRECTED) => fingerprint(directed, EARLIER.includes(directed) ? looksThen(me.looks) : me.looks);
function roughFrom(project, me, directed) {
  const key = roughKey(me, directed);
  const rough = project.meeting?.roughs?.[key];
  return rough && [rough.film, rough.flat, ...Object.values(rough.stills)].every((f) => has(project, f)) ? { key, ...rough } : null;
}
const allPainted = (project, me, rough) => !!rough && picturesOf(project, me, rough).every((p) => p.version);
// The newest of the earlier ones from which all five were painted, and by which value it was directed.
function earlierOf(project, me) {
  const wanted = project.meeting?.stage;
  for (const directed of [...new Set([...EARLIER.filter((d) => d === wanted), ...EARLIER])]) {
    const rough = roughFrom(project, me, directed);
    if (allPainted(project, me, rough)) return { ...rough, earlier: directed };
  }
  return null;
}
// meeting.stage: which of them somebody chose. Without that the newest one that is there.
function roughOf(project, me = meetingOf(project)) {
  if (!me) return null;
  const chosen = project.meeting?.stage;
  if (EARLIER.includes(chosen)) return earlierOf(project, me) ?? roughFrom(project, me, DIRECTED);
  return roughFrom(project, me, DIRECTED) ?? (chosen === DIRECTED ? null : earlierOf(project, me));
}
// Which picture of the hero goes along.
const heroKey = (project) => { const star = heroOf(project); return star && !star.person ? fingerprint(star.pictures, partNamed(project, 'hero')?.file ?? null, ...(star.way ? [star.way, !!star.drawn] : [])) : null; };
// The same for somebody's own picture of the vehicle: the first one of the vehicle that this meeting is about, when there is one.
const carOf = (project, me) => { const u = me?.profile; return u && u.way !== 'create' && has(project, u.pictures?.[0]) ? { file: u.pictures[0], same: staysSame(u), flat: staysFlat(u), name: u.name } : null; };

// The five pictures. A version belongs to what it was painted from: the rough film, the hero, and what somebody wished for it. So another
// wish leaves the older ones where they are, and taking it back brings them back.
export function picturesOf(project, me = meetingOf(project), rough = roughOf(project, me)) {
  const list = MOMENTS.map((moment) => {
    const { id } = moment;
    const wish = project.meeting?.notes?.[id] || wishFor(id, project.meeting?.note, me?.name);
    const without = { rough: rough?.key ?? null, ...(wantsHero(id) && { hero: heroKey(project) }), ...(wish && { wish }) };
    const car = wantsCar(id) ? carOf(project, me) : null;
    const of = { ...without, ...(car && { car: fingerprint(car.file, car.same) }) };
    const saved = project.meeting?.keys?.[id];
    // Until 2026-12-30 the picture of the vehicle was left out, and an engine from before the update has no room for it. Those pictures stay theirs too.
    const fits = rough ? (saved?.versions ?? []).filter((v) => [of, without].some((o) => fingerprint(v.of) === fingerprint(o)) && has(project, v.file)) : [];
    return { ...moment, of, ready: !!rough, fits, version: fits.find((v) => v.id === saved.now) ?? fits.at(-1) ?? null, stage: rough?.stills[id] ?? null };
  });
  // They all meet in the middle in their colours, see matchPictures, so each matched one belongs to these five.
  const five = fingerprint(LAID, 'the middle', list.map((p) => p.version?.id ?? null));
  for (const p of list) {
    if (!p.version) continue;
    p.matched = `match-${p.id}-${five}.png`;
    p.file = has(project, p.matched) ? p.matched : p.version.file;
  }
  return list;
}
export const missingPictures = (project) => picturesOf(project).filter((p) => !p.version).length;

const wayOf = (project) => (Object.hasOwn(WAYS, project.meeting?.way) ? project.meeting.way : 'real');
const lineOf = (project, me) => project.meeting?.line || firstWords(me);
// What a take was filmed from. Another choice of pictures or of the way makes another film.
const takeOf = (project, pictures = picturesOf(project)) => fingerprint(wayOf(project), pictures.map((p) => p.version?.id ?? null), roughOf(project)?.key ?? null);
const takesOf = (project) => project.meeting?.takes ?? [];
const finished = (project, take) => has(project, take?.film);
const shownTake = (project) => { const all = takesOf(project).filter((t) => finished(project, t)); return all.find((t) => t.id === project.meeting.now) ?? all.at(-1) ?? null; };
// What the finished sound is made of, so that another voice or other words are noticed.
const soundKey = (project, me) => { const v = project.meeting?.voice; return fingerprint(v?.who && v.who !== 'none' ? [v.who, v.file ?? null, v.who === 'sean' ? lineOf(project, me) : null] : 'none'); };

const url = (project, file) => (file ? `/files/${project.id}/media/${file}` : null);
// For the page.
export function describeMeeting(project) {
  const me = meetingIn(project);
  if (!me) return null;
  const rough = roughOf(project, me);
  const pictures = picturesOf(project, me);
  const way = wayOf(project);
  const now = takeOf(project, pictures);
  const take = shownTake(project);
  const takes = takesOf(project).filter((t) => finished(project, t));
  const open = takesOf(project).find((t) => t.of === now && !finished(project, t)) ?? null;
  return {
    on: !project.meeting?.off,
    name: me.name, him: me.him, vehicle: me.vehicle,
    beats: beatsOf(me),
    rough: rough && { url: url(project, rough.film), seconds: rough.plan.seconds },
    // Is there a better 3D film than the one these pictures were painted from? 'new', or 'painted' when there are already pictures from it.
    // before: whether there are still pictures from an earlier one.
    better: rough?.earlier ? (allPainted(project, me, roughFrom(project, me, DIRECTED)) ? 'painted' : 'new') : null,
    before: !rough?.earlier && !!earlierOf(project, me),
    moving: rough && has(project, laidOf(project, pictures).moving) ? { url: url(project, laidOf(project, pictures).moving), seconds: rough.plan.seconds } : null,
    pictures: pictures.map((p) => ({ id: p.id, title: p.title, second: p.frame / FPS, url: url(project, p.file), now: p.version?.id ?? null, versions: p.fits.map((v) => v.id), ready: p.ready, moved: !!p.version && p.version.like < KEPT,
      // Painted before their own picture of the vehicle went along.
      without: p.version && p.of.car && !p.version.of?.car ? carOf(project, me).name : null })),
    missing: pictures.filter((p) => !p.version).length,
    note: project.meeting?.note ?? '',
    line: lineOf(project, me), usualLine: firstWords(me),
    voice: { who: project.meeting?.voice?.who ?? 'none', own: has(project, project.meeting?.own), url: url(project, has(project, project.meeting?.voice?.file) ? project.meeting.voice.file : null), letters: actedLine(lineOf(project, me)).length },
    unspoken: project.meeting?.unspoken ?? null,
    way,
    ways: Object.entries(WAYS).map(([id, w]) => ({ id, title: w.title, megabytes: w.addon ? megabytes(w.addon) : 0, have: !w.addon || hasAddon(w.addon) })),
    take: take && { id: take.id, url: url(project, take.film), way: take.way, same: take.of === now, heard: take.sound === soundKey(project, me) && !(project.meeting.voice?.who === 'sean' && !project.meeting.voice.file), seconds: take.seconds },
    takes: takes.map((t) => t.id),
    // How often it was filmed from exactly these pictures and in this way, and how far one is that was stopped.
    tries: takes.filter((t) => t.of === now).length, most: TRIES,
    begun: open ? Object.keys(open.pieces).length : 0, pieces: way === 'stage' ? 0 : piecesOf(rough?.frames ?? 193).length,
    // The first piece can be looked at while the next one is filmed, so that nobody waits for a film that begins wrong.
    first: open?.pieces['part-1'] && has(project, open.pieces['part-1'].file) ? { url: url(project, open.pieces['part-1'].file), seconds: open.pieces['part-1'].frames / FPS } : null,
  };
}

// What somebody changes on the page.
export function changeMeeting(project, { off, note, line, way, who, take, picture, stage }) {
  const me = meetingIn(project);
  if (!me) throw fail(400, 'This story is told in another way.');
  const m = (project.meeting ??= {});
  if (off !== undefined) m.off = off === true;
  if (note !== undefined) m.note = String(note ?? '').trim().slice(0, 240);
  if (line !== undefined) {
    const words = String(line ?? '').replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (words && words !== firstWords(me)) m.line = words;
    else delete m.line;
  }
  if (way !== undefined) {
    if (!Object.hasOwn(WAYS, way)) throw fail(400, 'There is no such way to film it.');
    m.way = way;
  }
  if (who !== undefined) {
    if (!['sean', 'own', 'none'].includes(who)) throw fail(400, 'Nobody like that can say it.');
    if (who === 'own' && !has(project, m.own)) throw fail(400, 'Record your voice first.');
    m.voice = who === 'own' ? { who, file: m.own } : { who };
  }
  if (take !== undefined) {
    if (!takesOf(project).some((t) => t.id === take && finished(project, t))) throw fail(404, 'That version no longer exists.');
    m.now = take;
  }
  if (stage !== undefined) {
    const directed = stage === 'newest' ? DIRECTED : stage === 'before' ? earlierOf(project, me)?.earlier : null;
    if (!directed) throw fail(404, 'There are no earlier pictures.');
    m.stage = directed;
  }
  if (picture !== undefined) {
    const found = picturesOf(project, me).find((p) => p.id === picture?.id);
    if (!found?.fits.some((v) => v.id === picture.version)) throw fail(404, 'That picture no longer exists.');
    m.keys[found.id].now = picture.version;
  }
}
// Somebody's own recording of the words, already cleaned up.
export function ownVoice(project, file) {
  const m = (project.meeting ??= {});
  if (m.own && m.own !== file) fs.rmSync(at(project, m.own), { force: true });
  Object.assign(m, { own: file, voice: { who: 'own', file } });
}

// step: 'paint', 'again-' with the name of a picture, 'film' or 'sound'.
export function checkMeeting(project, step) {
  if (!meetingIn(project)) throw fail(400, 'This story is told in another way.');
  if (step === 'paint') return;
  const again = /^again-(\w+)$/.exec(step)?.[1];
  if (again) {
    const p = picturesOf(project).find((x) => x.id === again);
    if (!p) throw fail(404, 'That picture no longer exists.');
    if (!p.ready) throw fail(400, 'Paint the 5 pictures first.');
    return;
  }
  if (step === 'film') {
    if (missingPictures(project)) throw fail(400, 'Paint the pictures first.');
    return;
  }
  if (step === 'sound') {
    if (!shownTake(project)) throw fail(400, 'Film it first.');
    return;
  }
  throw fail(400, 'unknown job');
}

// ---------- The rough film ----------
const exactly = ['-c:v', 'ffv1', '-pix_fmt', 'bgr0']; // no colour may change
// draw(shot, file, says, codec) has the open page draw something, see draw.js.
async function drawRough({ look, tell, draw, save }) {
  const project = look();
  const ready = roughOf(project);
  if (ready) return ready;
  const { me, plan, problems, frames } = sceneOf(project, { line: lineOf(project, meetingOf(project)) });
  if (problems.length) throw new Error(`This story can't happen like that: ${problems.map((p) => p.says ?? p).join('. ')}`);
  const key = roughKey(me);
  fs.mkdirSync(mediaDir(project.id), { recursive: true });
  const names = { film: `rough-${key}.mp4`, flat: `rough-parts-${key}.mkv`, stills: `rough-stills-${key}.mkv` };
  const stage = { encounter: plan, encounterKey: `${project.id} ${key}`, shutter: 0 };
  await draw({ ...stage, ...ROUGH, fps: FPS * SMOOTH, frames: (frames - 1) * SMOOTH + 1, mode: 'picture', passes: 6, png: true }, at(project, names.film), 'Drawing the rough film', [...await videoCodec('master'), ...COLOURS]);
  await draw({ ...stage, ...ROUGH, fps: FPS, frames, mode: 'parts', png: true }, at(project, names.flat), 'Drawing what is where', exactly);
  await draw({ ...stage, ...PAINTED, fps: 1, times: MOMENTS.map((m) => m.frame / FPS), frames: MOMENTS.length, mode: 'picture', passes: 12, glass: false, png: true }, at(project, names.stills), 'Drawing the five moments', exactly);
  tell('Getting the five moments ready');
  const stills = {};
  for (const [i, { id }] of MOMENTS.entries()) {
    stills[id] = `rough-${key}-${id}.png`;
    await run(FFMPEG(), [...quiet, '-i', at(project, names.stills), '-vf', `select='eq(n\\,${i})'`, '-frames:v', '1', at(project, stills[id])]);
  }
  fs.rmSync(at(project, names.stills), { force: true });
  save((m) => {
    m.roughs = { ...m.roughs, [key]: { plan, frames, film: names.film, flat: names.flat, stills, drawnAt: new Date().toISOString() } };
    // Those that nothing was painted from go first.
    for (const old of Object.keys(m.roughs).filter((k) => k !== key && !Object.values(m.keys ?? {}).some((x) => x.versions.some((v) => v.of.rough === k))).slice(0, Math.max(0, Object.keys(m.roughs).length - KEEP.roughs))) {
      for (const f of [m.roughs[old].film, m.roughs[old].flat, m.roughs[old].depth, ...Object.values(m.roughs[old].stills)]) if (f) fs.rmSync(at(project, f), { force: true });
      delete m.roughs[old];
    }
  });
  return roughOf(look());
}

// ---------- The five pictures ----------
// look: gives the project as it is now. save: changes project.meeting. paint: makes a picture, see painter in runs.js. again: paint this one
// once more. next(n): called before each picture, with how many are still to come. limit: tells how many pictures the engine takes at once, when the first of them is painted.
// mayMove: asked after the last one. As long as somebody hasn't said yes to them beside their own pictures, they are not laid onto the moving film.
export async function paintMeeting({ look, tell, draw, paint, save, check = () => {}, again = null, next = () => {}, limit = () => 4, mayMove = () => true }) {
  const rough = await drawRough({ look, tell, draw, save });
  if (again) {
    next(1 + missingPictures(look()), again);
    await paintOne({ look, tell, paint, save, rough, id: again, limit });
  }
  for (const id of ORDER) {
    if (picturesOf(look()).find((p) => p.id === id).version) continue;
    next(missingPictures(look()), id);
    await paintOne({ look, tell, paint, save, rough, id, limit });
  }
  next(0, null);
  await matchPictures(look());
  if (!mayMove()) return;
  await showMoving({ look, tell, draw, check }).catch((err) => { check(); console.error(err); }); // the pictures are there all the same
}
// What the picture model gets for one of the five: { prompt, from, gets, left, of }, the frame of the 3D film first, then the hero, then the vehicle. gets: what
// each of them is, [{ name, sort, says }]. left: what there is no room for, or what this scene can't show, [{ name, sort, file, why }].
export async function jobFor(project, id, { limit = 4, rough = roughOf(project) } = {}) {
  const me = meetingOf(project);
  const { of, title } = picturesOf(project, me).find((p) => p.id === id);
  const hero = of.hero ? await heroPicture(project, true) : null;
  const car = wantsCar(id) ? carOf(project, me) : null;
  const sent = [
    { file: rough?.stills[id] ?? `later-${id}`, name: 'The 3D scene of the app', sort: 'place', made: 'app', says: 'Drawn by the app. It decides where everything is, and how you see it.' },
    ...(hero ? [{ file: hero, name: heroOf(project).name, sort: 'character', made: 'prepared', says: 'Your own picture, from the hips up, because more is not seen of somebody in a car.' }] : []),
    ...(car && limit > (hero ? 2 : 1) ? [{ file: (await prepareRefs(project, [car.file], hero ? 2 : 1))[0], name: car.name, sort: 'vehicle', made: 'prepared', says: 'Your own picture. Its colours and some of its parts are taken from it. The shape stays that of the 3D scene, because the painting is laid onto it.' }] : []),
  ];
  const theirs = sent.some((s) => s.sort === 'vehicle') ? { same: car.same, flat: car.flat } : null;
  const left = [
    ...(car && !theirs ? [{ name: car.name, sort: 'vehicle', file: car.file, why: 'The AI engine that is open takes only two pictures at once, and here these are the 3D scene and your character. Restart the AI engine to use its newer version.' }] : []),
    ...(!wantsCar(id) && carOf(project, me) ? [{ name: carOf(project, me).name, sort: 'vehicle', file: carOf(project, me).file, why: 'It is not in view here.' }] : []),
  ];
  const { car: _, ...without } = of;
  return { title, of: car && !theirs ? without : of, from: sent.map((s) => s.file), gets: sent, left, prompt: paintWords(project, me, id, { shown: !!hero, theirs, note: project.meeting?.note, wish: project.meeting?.notes?.[id] }) };
}
async function paintOne({ look, tell, paint, save, rough, id, limit }) {
  const project = look();
  const { of, title, from, prompt } = await jobFor(project, id, { limit: await limit(), rough });
  const seed = seedFor(project, project.scenes[0], 7000 + ORDER.indexOf(id) * 100 + (project.meeting?.keys?.[id]?.versions.length ?? 0) * TRIES);
  const what = `"${title}"`;
  let best = null;
  // The same rule as everywhere: at most three times, and then somebody decides.
  for (let n = 0; n < TRIES && !(best?.like >= KEPT); n += 1) {
    const file = `real-${id}-${Date.now()}.png`;
    const made = await paint(n ? `Painting ${what} once more, because the last one showed another view` : `Painting ${what}`, { prompt, from, seed: seed + n, ...PAINTED }, file);
    tell('Looking at the picture');
    const like = await sameView(at(project, rough.stills[id]), at(project, file));
    if (!best || like > best.like) {
      if (best) fs.rmSync(at(project, best.file), { force: true });
      best = { id: `${Date.now()}`, file, of, like: Math.round(like * 100) / 100, made };
    } else fs.rmSync(at(project, file), { force: true });
  }
  save((m) => {
    const saved = ((m.keys ??= {})[id] ??= { versions: [] });
    saved.versions.push(best);
    saved.now = best.id;
    while (saved.versions.length > KEEP.versions) fs.rmSync(at(project, saved.versions.shift().file), { force: true });
  });
}
// The picture model decides anew every time how red the paint is, how bright the grass and where the clouds are. In the film one picture turns
// into the next, so the same thing has to look the same in all of them. Made again whenever another version is chosen.
export async function matchPictures(project) {
  const pictures = picturesOf(project);
  const there = ORDER.map((id) => pictures.find((p) => p.id === id)).filter((p) => p.version);
  if (there.every((p) => has(project, p.matched))) return;
  const rough = roughOf(project);
  await match({ flat: at(project, rough.flat), ...PAINTED, pictures: there.map((p) => ({ frame: p.frame, stage: at(project, p.stage), painted: at(project, p.version.file), target: at(project, p.matched) })) });
  // Older ones can be made again at any time.
  const now = new Set(there.map((p) => p.matched));
  for (const f of fs.readdirSync(mediaDir(project.id))) if (/^match-.*\.png$/.test(f) && !now.has(f)) fs.rmSync(at(project, f), { force: true });
}

// ---------- Filming ----------
// The piece of a film between two of its pictures, both included, in the size that the video model films in. every: only each so many-th.
async function pieceOf(source, target, { from, to, every = 1, width, height }) {
  await run(FFMPEG(), [...quiet, '-i', source, '-vf', `select='not(mod(n\\,${every}))',setpts=N,select='between(n\\,${from}\\,${to})',setpts=N/${FPS}/TB,scale=${width}:${height}:force_original_aspect_ratio=increase:${EXACT}:in_color_matrix=bt709:out_color_matrix=bt709,crop=${width}:${height},format=yuv420p`,
    '-r', String(FPS), '-an', ...await videoCodec('master'), ...COLOUR_TAGS, target], { timeoutMs: 600000 });
}
const picturesFrom = (file, { from, to }, target) => run(FFMPEG(), [...quiet, '-i', file, '-vf', `select='between(n\\,${from}\\,${to})',setpts=N/${FPS}/TB`, '-r', String(FPS), '-an', ...lossless, target], { timeoutMs: 600000 });
// The video model reads its own pictures again, so they stay as they are, also in which system their colours are written.
const lossless = ['-c:v', 'ffv1'];

// The rough film with the paintings on it: the page lays them onto the 3D stage, so the paint of the car, the wool and the light on the
// grass move along with it. laid: 24 pictures a second, for the video model. moving: the same for somebody to look at, twice as many.
const laidOf = (project, pictures = picturesOf(project)) => { const key = fingerprint(LAID, roughOf(project)?.key ?? null, pictures.map((p) => p.version?.id ?? null)); return { key, laid: `laid-${key}.mp4`, moving: `moving-${key}.mp4` }; };
async function layPictures({ look, tell, draw, check }) {
  const project = look();
  const pictures = picturesOf(project);
  const { key, laid } = laidOf(project, pictures);
  if (has(project, laid)) return laid;
  const rough = roughOf(project);
  const [part, more] = [`making-${laid}`, `more-${key}.mkv`];
  const layers = pictures.map((p) => ({ frame: p.frame, stage: at(project, p.stage), painted: at(project, p.file), file: `layer-${key}-${p.id}.png` }));
  const stage = { film: at(project, rough.film), flat: at(project, rough.flat), ...ROUGH, every: SMOOTH, moments: layers };
  try {
    let there = false;
    try {
      tell('Getting your pictures ready for the 3D stage');
      await leftOvers({ ...stage, large: PAINTED, moments: layers.map((l) => ({ ...l, target: at(project, l.file) })) });
      check();
      await draw({ encounter: rough.plan, encounterKey: `${project.id} ${rough.key}`, ...ROUGH, fps: FPS, frames: rough.frames, mode: 'painted', png: true,
        paintings: layers.map((l) => ({ at: l.frame / FPS, url: url(project, l.file) })) }, at(project, more), 'Laying your pictures onto the rough film', exactly);
      there = true;
    } catch (err) {
      check(); // stopped by the person
      console.error(err); // the colours alone are still something to go by
    }
    tell('Giving the rough film the colours of your pictures');
    await likePainted({ ...stage, more: there ? at(project, more) : null, target: at(project, part), fps: FPS, frames: rough.frames, check });
    fs.renameSync(at(project, part), at(project, laid));
  } finally {
    for (const f of [part, more, ...layers.map((l) => l.file)]) fs.rmSync(at(project, f), { force: true });
  }
  // They can be made again at any time, so only the newest ones stay.
  const all = fs.readdirSync(mediaDir(project.id)).filter((f) => /^laid-\w+\.mp4$/.test(f)).map((f) => ({ f, when: fs.statSync(at(project, f)).mtimeMs })).sort((a, b) => b.when - a.when);
  for (const { f } of all.slice(KEEP.laid)) for (const old of [f, f.replace(/^laid/, 'moving')]) fs.rmSync(at(project, old), { force: true });
  return laid;
}
// Where everything was in the pictures around every one in between, so that those can be drawn from their neighbours, see ways.js. Only the
// newest ones stay, because they are large, and can be drawn again at any time. Without them the pictures in between are guessed.
async function waysOf({ look, draw, check }, key) {
  if (!canSmooth()) return null;
  const project = look();
  const { plan, frames } = project.meeting.roughs[key];
  const file = `ways-${key}.mkv`;
  if (has(project, file)) return at(project, file);
  for (const f of fs.readdirSync(mediaDir(project.id))) if (/^ways-/.test(f)) fs.rmSync(at(project, f), { force: true });
  const part = at(project, `ways-making-${key}.mkv`);
  const between = Array.from({ length: (frames - 1) * 2 }, (_, i) => Math.floor(i / 2) * SMOOTH + 1); // each of them twice: for the one before and for the one after it
  try {
    await draw({ encounter: plan, encounterKey: `${project.id} ${key}`, ...ROUGH, fps: 1, frames: between.length, mode: 'ways', png: true,
      times: between.map((k) => k / (FPS * SMOOTH)), others: between.map((k, i) => (k + (i % 2 ? 1 : -1)) / (FPS * SMOOTH)) }, part, 'Looking where every point of the film goes', exactly);
    fs.renameSync(part, at(project, file));
    return at(project, file);
  } catch (err) {
    check(); // stopped by the person
    console.error(err);
    return null;
  } finally {
    fs.rmSync(part, { force: true });
  }
}
// What the five pictures look like in motion, before anything is filmed.
async function showMoving(tools) {
  const { look, tell, check } = tools;
  const project = look();
  if (missingPictures(project)) return;
  const { moving } = laidOf(project);
  if (has(project, moving)) return;
  const laid = await layPictures(tools);
  const ways = await waysOf(tools, roughOf(project).key);
  check();
  tell('Making the movement smooth');
  const [even, part] = [`even-${moving}.mkv`, `making-${moving}`];
  try {
    const smooth = await smoothClip(at(project, laid), at(project, even), { times: SMOOTH, ways, exact: true }).catch((err) => { console.error(err); return null; });
    check();
    await run(FFMPEG(), [...quiet, '-i', at(project, smooth?.drawn && has(project, even) ? even : laid), '-an', '-vf', `scale=out_color_matrix=bt709:out_range=tv:${EXACT},format=yuv420p`, ...await videoCodec('master'), ...COLOUR_TAGS, '-movflags', '+faststart', at(project, part)], { timeoutMs: 600000 });
    fs.renameSync(at(project, part), at(project, moving));
  } finally {
    for (const f of [even, part]) fs.rmSync(at(project, f), { force: true });
  }
}
// What the video model has to follow for these pictures, all of it. Returns the name of the film.
async function guideFor({ look, tell, draw, save, take, check }) {
  if (take.way !== 'depth') return layPictures({ look, tell, draw, check });
  const project = look();
  const rough = project.meeting.roughs[take.rough];
  if (has(project, rough.depth)) return rough.depth;
  const depth = `rough-depth-${take.rough}.mp4`;
  await draw({ encounter: rough.plan, encounterKey: `${project.id} ${take.rough}`, ...ROUGH, fps: FPS, frames: rough.frames, mode: 'depth', png: true }, at(project, depth), 'Drawing how far away everything is',
    ['-vf', 'scale=out_color_matrix=bt709:out_range=tv', ...await videoCodec('master'), ...COLOUR_TAGS]);
  save((m) => { m.roughs[take.rough].depth = depth; });
  return depth;
}

// follow(says, { prompt, seed, frames, plan(size) }, name) films one piece, see follower in runs.js. bring(id) fetches an add-on.
export async function filmMeeting({ look, tell, draw, bring, follow, save, speak, check = () => {}, next = () => {} }) {
  let project = look();
  await matchPictures(project);
  const pictures = picturesOf(project);
  const of = takeOf(project, pictures);
  // One that was stopped halfway goes on where it was.
  let take = takesOf(project).find((t) => t.of === of && !finished(project, t) && Object.values(t.pieces).every((p) => has(project, p.file)));
  if (!take) {
    take = { id: `${Date.now()}`, way: wayOf(project), of, rough: roughOf(project).key, seed: seedFor(project, project.scenes[0], 9000 + takesOf(project).filter((t) => t.of === of).length * 10), pictures: Object.fromEntries(pictures.map((p) => [p.id, p.version.id])), pieces: {}, begunAt: new Date().toISOString() };
    save((m) => { m.takes = [...(m.takes ?? []), take]; tidyTakes(look(), m); });
  }
  const keep = (edit) => { save((m) => { const t = m.takes.find((x) => x.id === take.id); if (t) edit(t); }); take = takesOf(look()).find((t) => t.id === take.id); };
  const way = WAYS[take.way];
  if (way.addon) await bring(way.addon);
  const guide = await guideFor({ look, tell, draw, save, take, check });
  const ways = await waysOf({ look, draw, check }, take.rough); // the page may be closed when it comes to that
  project = look();
  const me = meetingOf(project);
  const { frames } = project.meeting.roughs[take.rough];
  const pieces = way.addon ? piecesOf(frames) : [];
  let size = Object.values(take.pieces)[0]?.size ?? null; // all pieces of a film in one size
  for (const [i, piece] of pieces.entries()) {
    if (take.pieces[piece.id]) continue;
    next(i, pieces.length);
    const long = piece.to - piece.from + 1;
    const name = `piece-${take.id}-${piece.id}.mp4`;
    const before = i ? take.pieces[pieces[i - 1].id] : null;
    const temporary = [];
    const plan = async (wanted) => {
      const [cut, end] = [`cut-${take.id}-${piece.id}-${wanted.width}.mp4`, `end-${take.id}-${piece.id}.mkv`];
      temporary.push(cut, end);
      await pieceOf(at(project, guide), at(project, cut), { ...piece, ...wanted });
      if (before) await picturesFrom(at(project, before.file), { from: before.frames - piece.carry, to: before.frames - 1 }, at(project, end));
      const here = pictures.filter((p) => p.frame >= piece.from + piece.carry && p.frame <= piece.to);
      return {
        loras: [[addonFile(way.addon), 1]], guides: [[at(project, cut), 1]],
        pictures: here.map((p) => [at(project, p.file), p.frame - piece.from, p.frame === piece.from ? 1 : way.firm]),
        before: before ? at(project, end) : null, passes: 1,
      };
    };
    try {
      const made = await follow(pieces.length > 1 ? `Filming seconds ${Math.round((piece.from + piece.carry) / FPS)} to ${Math.round(piece.to / FPS)}` : 'Filming', {
        id: piece.id, prompt: filmWords(project, me, piece, { way: take.way, note: project.meeting.note }), seed: take.seed + i, frames: long, plan, size, from: [guide, ...pictures.map((p) => p.file)],
      }, name);
      size = { width: made.width, height: made.height };
      const seen = await probe(at(project, name));
      const many = Math.round(seen.seconds * seen.fps);
      if (Math.abs(many - long) > 1) throw new Error(`The video AI made ${many} pictures instead of ${long}.`);
      keep((t) => { t.pieces[piece.id] = { file: name, frames: long, size, made }; });
    } finally {
      for (const f of temporary) fs.rmSync(at(project, f), { force: true });
    }
  }
  next(pieces.length, pieces.length);
  tell('Joining the film');
  const raw = `raw-${take.id}.mp4`;
  if (pieces.length) await joinPieces(pieces.map((p) => ({ ...p, file: at(project, take.pieces[p.id].file) })), at(project, raw));
  else fs.copyFileSync(at(project, guide), at(project, raw));
  check();
  tell('Making the movement smooth');
  const even = `even-${take.id}.mkv`;
  const smooth = await smoothClip(at(project, raw), at(project, even), { times: SMOOTH, ways, exact: !pieces.length }).catch((err) => { console.error(err); return null; });
  check();
  const drawn = !!smooth?.drawn && has(project, even);
  keep((t) => Object.assign(t, { raw, smooth, fps: drawn ? FPS * 2 : FPS, clip: drawn ? even : raw }));
  await soundMeeting({ look, tell, save, speak, id: take.id });
}
// Takes that were given up make room, and the oldest ones when there are many.
function tidyTakes(project, m) {
  const old = m.takes.slice(0, Math.max(0, m.takes.length - KEEP.takes)).filter((t) => t.id !== m.now);
  for (const t of old) for (const f of [t.raw, t.clip, t.film, ...Object.values(t.pieces).map((p) => p.file)]) if (f) fs.rmSync(at(project, f), { force: true });
  m.takes = m.takes.filter((t) => !old.includes(t));
}

// The pieces in one film. Both have the same few pictures where they meet, so one melts into the other there, and the light of the second is
// brought to that of the first. FFmpeg's quick way from a film to red, green and blue makes everything 1 to 2 of 255 levels darker. With it, every piece would
// be darker than the one before, and so would every film that goes on from another one.
const RGB = `scale=${EXACT},format=`;
export async function joinPieces(pieces, target) {
  if (pieces.length === 1) return fs.copyFileSync(pieces[0].file, target);
  const filters = [];
  const parts = [];
  let tone = [0, 0, 0];
  for (const [i, p] of pieces.entries()) {
    const following = pieces[i + 1];
    const long = p.to - p.from + 1;
    if (i) {
      const shared = `${target}.shared-${i}.png`;
      const before = pieces[i - 1];
      await run(FFMPEG(), [...quiet, '-i', before.file, '-vf', `select='eq(n\\,${before.to - before.from - p.carry + 1})',${RGB}rgb24`, '-frames:v', '1', shared]);
      const off = await lightOff(shared, p.file);
      fs.rmSync(shared, { force: true });
      tone = tone.map((v, c) => v + off[c]);
    }
    const toned = tone.some((v) => Math.abs(v) > 0.4) ? `,lutrgb=${['r', 'g', 'b'].map((c, k) => `${c}='clip(val+${tone[k].toFixed(2)}*min(val/24,1),0,255)'`).join(':')}` : '';
    const ends = [i ? p.carry : 0, following ? long - following.carry : long];
    filters.push(`[${i}:v]setsar=1,${RGB}gbrp${toned},settb=1/${FPS},setpts=N,split=${1 + (i ? 1 : 0) + (following ? 1 : 0)}[m${i}]${i ? `[a${i}]` : ''}${following ? `[z${i}]` : ''}`);
    if (i) {
      filters.push(`[a${i}]trim=start_frame=0:end_frame=${p.carry},setpts=N[b${i}]`, `[y${i - 1}][b${i}]blend=all_expr='A+(B-A)*(N+1)/${p.carry + 1}'[x${i}]`);
      parts.push(`[x${i}]`);
    }
    filters.push(`[m${i}]trim=start_frame=${ends[0]}:end_frame=${ends[1]},setpts=N[c${i}]`);
    parts.push(`[c${i}]`);
    if (following) filters.push(`[z${i}]trim=start_frame=${ends[1]}:end_frame=${long},setpts=N[y${i}]`);
  }
  filters.push(`${parts.join('')}concat=n=${parts.length}:v=1:a=0,settb=1/${FPS},setpts=N,scale=out_color_matrix=bt709:out_range=tv:${EXACT},format=yuv420p[v]`);
  await run(FFMPEG(), [...quiet, ...pieces.flatMap((p) => ['-i', p.file]), '-filter_complex', filters.join(';'), '-map', '[v]', '-r', String(FPS), '-an', ...await videoCodec('master'), ...COLOUR_TAGS, target], { timeoutMs: 600000 });
}

// ---------- The voice and the sound ----------
// How the words are written for a voice that can act. The directions stay in brackets and are never spoken.
export function actedLine(line) {
  const [, begin, rest] = /^(.*?(?:\.\.\.|…))\s*(.+)$/.exec(line) ?? [];
  return begin ? `[quietly, unsure] ${begin} [softly, hopeful] ${rest}` : `[quietly, unsure] ${line}`;
}
const VOICE = { ends: 6.95, least: 4.7, most: 5.4, above: 12, loud: -17 }; // when the words may be heard, how far above the wind, in dB, and how loud
const PEAK = 0.84;

// Puts the sound under a filmed take, and makes the finished film of it. speak(text, name) has the words said, see runs.js.
export async function soundMeeting({ look, tell, save, speak, id = null }) {
  let project = look();
  const me = meetingOf(project);
  const take = takesOf(project).find((t) => t.id === id) ?? shownTake(project);
  const { plan } = project.meeting.roughs[take.rough];
  const line = lineOf(project, me);
  if (project.meeting.voice?.who === 'sean' && (project.meeting.voice.words !== line || !has(project, project.meeting.voice.file))) {
    const file = await speak(actedLine(line), `says-${fingerprint(line)}`);
    save((m) => { if (m.voice?.who === 'sean') m.voice = { who: 'sean', words: line, file }; });
    project = look();
  }
  tell('Putting the sound under it');
  const voice = project.meeting.voice?.who !== 'none' && has(project, project.meeting.voice?.file) ? project.meeting.voice.file : null;
  const [air, sound, film] = [`air-${take.id}.wav`, `sound-${take.id}.wav`, `film-${take.id}-${Date.now()}.mp4`];
  try {
    await encounterSound({ ...plan, lines: [] }, at(project, air));
    const world = await loudnessOf(at(project, air)) ?? -30;
    let gain = ONLY_WORLD - world;
    if (voice) {
      const [{ seconds }, loud] = await Promise.all([probe(at(project, voice)), loudnessOf(at(project, voice))]);
      const says = Math.min(VOICE.most, Math.max(VOICE.least, VOICE.ends - seconds));
      await encounterSound({ ...plan, lines: [{ at: says, who: 'viewer', file: at(project, voice), gain: world + VOICE.above - (loud ?? -16) }] }, at(project, air));
      gain = VOICE.loud - world - VOICE.above;
    }
    await run(FFMPEG(), [...quiet, '-i', at(project, air), '-af', `volume=${gain.toFixed(1)}dB,alimiter=limit=${PEAK}:level=false`, '-ar', '48000', at(project, sound)]);
    await finishClip(at(project, take.clip), at(project, film), { sound: at(project, sound), fps: take.fps });
  } finally {
    for (const f of [air, sound]) fs.rmSync(at(project, f), { force: true });
  }
  const { seconds } = await probe(at(project, film));
  save((m) => {
    const t = m.takes.find((x) => x.id === take.id);
    if (!t) return fs.rmSync(at(project, film), { force: true });
    if (t.film) fs.rmSync(at(project, t.film), { force: true });
    Object.assign(t, { film, seconds, sound: soundKey(look(), me), madeAt: new Date().toISOString() });
    m.now = t.id;
  });
}
export { ADDONS, WAYS };
