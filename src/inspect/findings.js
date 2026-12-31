// What is wrong with a finished video, worked out from what gather.js brought together and what Gemma said. Every check of catalogue.js
// gets one answer:
//   found   something is wrong, with the moments
//   fine    it was looked at, and nothing was found
//   open    nobody has looked, or nothing on this Mac can tell it. That is never the same as fine
// and how sure that is, from 0 to 1. What a person said about a scene counts more than anything that is measured here.
//
// A moment also says what helps to put it right, see src/autopilot/mend.js:
//   since   'start' when the picture that the scene begins with is wrong already, 'later' when it goes wrong while it moves
//   wants   what a person would press for it in the review, see public/review-words.js
import { inMegabytes } from '../bring.js';
import { flickers, runsAway } from '../checks.js';
import { hintsIn } from '../eyes.js';
import { LIKE_OTHERS, ONLY_WORLD } from '../film.js';
import { readAlike, saying } from '../sight/alike.js';
import { readNumbers } from '../sight/index.js';
import { bytesOf, hasTool, TOOLS } from '../sight/tools.js';
import { cutList } from '../story/index.js';
import { CHECKS, judgedSure, MEASURED, SEEN_AS, sureOf } from './catalogue.js';
import { sayHeld } from './held.js';
import { rulesFor } from './rules.js';
import { measuredIn } from './stage.js';

const round = (n, by = 10) => Math.round(n * by) / by;
const time = (n) => `${round(n)}`;
const sum = (list) => list.reduce((n, v) => n + v, 0);
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? null;
const near = (list, at, by) => list.some((x) => Math.abs(x - at) < by);

// ---------- Words ----------
const plain = (text) => String(text).toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
const NUMBERS = { 0: 'zero', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten' };
const bare = (word) => (NUMBERS[word] ?? word).replace(/'s$|'/g, '');
// Two words that sound almost the same: the listener writes "their" for "there", and that is nobody's fault.
function alike(a, b) {
  if (a === b) return true;
  const hull = (w) => w.replace(/(.)\1+/g, '$1').replace(/ph/g, 'f').replace(/gh|h/g, '').replace(/ck/g, 'k').replace(/e$/, '').replace(/[aeiouy]+/g, 'a');
  if (hull(a) === hull(b)) return true;
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  return short.length > 3 && long.startsWith(short) && long.length - short.length < 3;
}
// The words of a script next to the words that were heard: [{ said, heard, start, end }], in the order of the script. heard is null for a word
// that nobody heard.
export function nextToEachOther(script, heard) {
  const [a, b] = [plain(script), heard.flatMap((w) => plain(w.text).map((text) => ({ ...w, text })))];
  const best = Array.from({ length: a.length + 1 }, () => new Float64Array(b.length + 1));
  const like = (i, j) => (alike(bare(a[i]), bare(b[j].text)) ? 2 : 0);
  for (let i = a.length - 1; i >= 0; i -= 1) for (let j = b.length - 1; j >= 0; j -= 1) best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], like(i, j) ? best[i + 1][j + 1] + 2 : 0);
  const pairs = [];
  let [i, j] = [0, 0];
  while (i < a.length) {
    if (j < b.length && like(i, j) && best[i][j] === best[i + 1][j + 1] + 2) { pairs.push({ said: a[i], heard: b[j].text, start: b[j].start, end: b[j].end, right: true, at: j }); i += 1; j += 1; }
    else if (j < b.length && best[i][j] === best[i][j + 1] && best[i][j] !== best[i + 1][j]) j += 1;
    else { pairs.push({ said: a[i], heard: null, right: false }); i += 1; }
  }
  // What was heard where a word is missing.
  pairs.forEach((p, n) => {
    if (p.right) return;
    const before = pairs.slice(0, n).findLast((x) => x.right)?.at ?? -1;
    const after = pairs.slice(n).find((x) => x.right)?.at ?? b.length;
    const between = b.slice(before + 1, after);
    if (between.length && between.length < 4) Object.assign(p, { heard: between.map((w) => w.text).join(' '), start: between[0].start, end: between.at(-1).end });
  });
  return pairs;
}

// ---------- The answers ----------
const found = (items, sure) => ({ state: 'found', sure, items });
const fine = (sure, how = null) => ({ state: 'fine', sure, items: [], ...(how && { how }) });
const open = (how) => ({ state: 'open', sure: null, items: [], how });
const LOOK = 'Nothing on this Mac can tell this reliably, so it is for you to look at.';
// Who has what in a film out of somebody's own files, see held.js.
const holding = ({ all, lost, told }, item) => (lost.length ? (told ? open('Something in your hand is not the same where two scenes meet. Your direction names the scene.') : found(lost.map(({ at, text }) => item(at, text)), 0.9))
  : all.length ? fine(0.9, sayHeld(all)) : open('Nobody takes anything in this video.'));

// e: what gather.js gives, with { scenes, … } of what was planned, or without. story: what judge.js gives, or null.
export function findingsIn(e, { story = null } = {}) {
  const rules = rulesFor(e.mode);
  const scenes = e.scenes ?? [];
  const sceneAt = (at) => scenes.findLast((s) => s.from <= at + 0.02) ?? null;
  const item = (at, text, more = {}) => { const s = at === null ? null : sceneAt(at); return { text, at: at === null ? null : round(at, 100), ...(s && { scene: s.id, n: s.n }), ...more }; };
  const { seen } = e;
  const total = seen.seconds;
  const heard = e.words ?? [];
  const speech = heard.length >= 4;
  const answers = {};

  // ---------- What was seen in the scenes ----------
  // Measured by a tool when it is here, see src/sight/index.js, and judged by Gemma.
  const looked = scenes.filter((s) => s.eyes);
  // When its first picture was looked at before filming, that tells best whether the fault was there from the start.
  const since = (s, h) => { const then = s.began ? (hintsIn({ eyes: s.began, sight: s.began.sight }).some((b) => SEEN_AS[b.what] === SEEN_AS[h.what]) ? 'start' : 'later') : h.since; return then ? { since: then } : {}; };
  const inScenes = (id) => {
    const { tool = null, what = null, only = null, most = 1 } = MEASURED[id] ?? {};
    const byGemma = CHECKS[id].by === 'eyes';
    const like = byGemma && looked.some((s) => s.eyes.like); // compared with the picture that a clip began with, see countedFor
    const items = scenes.flatMap((s) => hintsIn(s).filter((h) => SEEN_AS[h.what] === id).map((h) => ({ text: h.text, at: round(s.from + Math.min(h.at ?? 0, s.to - s.from), 100), scene: s.id, n: s.n, ...since(s, h), ...(h.by && { by: h.by }) })));
    const told = what ? scenes.flatMap((s) => readNumbers(s.sight).filter((r) => [what].flat().includes(r.what))) : [];
    const known = told.filter((r) => r.state !== 'unsure');
    const of = byGemma && looked.length && looked.length < scenes.length ? `Gemma looked at ${looked.length} of ${scenes.length} scenes.` : null;
    if (items.length) {
      // Of two that found something, the one that was right more often in the tests says how sure it is.
      const best = items.map((i) => ({ by: i.by ?? null, sure: sureOf(id, 'found', { by: i.by ?? null, like }) ?? 0.7 })).sort((x, y) => y.sure - x.sure)[0];
      return { ...found(items, best.sure), ...(best.by ? { by: 'ruler', counted: best.by } : like && { like }), ...(of && { how: of }) };
    }
    if (known.length) {
      const by = what === 'face' ? 'other' : [what].flat().find((w) => known.some((r) => r.what === w));
      const sure = Math.min(most, Math.max(sureOf(id, 'fine', { by }) ?? 0.6, byGemma && looked.length ? sureOf(id, 'fine', { like }) ?? 0 : 0));
      return { ...fine(sure, [`Measured in ${known.length} of ${scenes.length} ${scenes.length === 1 ? 'scene' : 'scenes'}.`, only, looked.length && byGemma ? 'Gemma looked as well.' : null].filter(Boolean).join(' ')), by: 'ruler' };
    }
    if (byGemma) return looked.length ? { ...fine(sureOf(id, 'fine', { like }) ?? 0.6, of), ...(like && { like }) } : open(e.oneTake || e.town || e.own ? 'Gemma does not look at this kind of video.' : 'Gemma has not looked at the scenes yet.');
    if (e.town || e.own || e.oneTake) return open(LOOK); // these are not looked at scene by scene, so no tool would change that
    if (hasTool(tool)) return open(told.length ? told[0].text : 'It was not measured in this video yet.');
    return { ...open(`Without a tool nothing on this Mac can tell this, so it is for you to look at. The free tool "${TOOLS[tool].name}" (${inMegabytes(bytesOf(tool))}) can measure it.`), tool };
  };
  for (const id of ['twice', 'stranger', 'face', 'clothes', 'gone', 'morph', 'feet', 'walking']) answers[id] = inScenes(id);

  // Somebody's own characters, vehicles and things next to the pictures that they gave: in the finished film where the app drew the scenes itself, and in
  // each clip of the video AI. In a clip somebody may turn or walk, and then it is for a person to look at.
  const next = saying([...(e.alike ?? []).map((a) => ({ a, r: readAlike(a), from: 0 })), ...scenes.flatMap((s) => (s.sight?.alike ?? []).map((a) => ({ a, r: readAlike(a), from: s.from })))]);
  if (next.length) {
    const [bad, unsure] = ['changed', 'unsure'].map((state) => next.filter(({ r }) => r.state === state));
    const all = (list) => [...new Set(list.map(({ r }) => r.text))].join(' ');
    answers.alike = bad.length ? { ...found(bad.map(({ r, from }) => item(from + r.at, r.text, { since: r.at > 0.3 ? 'later' : 'start' })), sureOf('alike', 'found', { by: 'alike' }) ?? 0.85), counted: 'alike' }
      : unsure.length ? open(all(unsure)) : { ...fine(sureOf('alike', 'fine', { by: 'alike' }) ?? 0.8, all(next)), counted: 'alike' };
  }

  // ---------- The plan ----------
  answers.owner = e.held ? holding(e.held, item)
    : e.plan === undefined || e.plan === null ? open('There is no plan of who holds what for this video.')
    : e.plan.length ? found(e.plan.map(({ text, n }) => { const s = scenes.find((x) => x.n === n); return { text, at: s ? round(s.from, 100) : null, ...(s && { scene: s.id, n }) }; }), 0.7) : fine(0.5, 'Only the plan was compared, not the picture.');

  // ---------- The picture ----------
  // Where the app itself comes a little closer to a filmed scene, all that moves in the clip moves by itself, however little of the picture it is.
  const filmed = (s) => { const scene = sceneAt((s.from + s.to) / 2); return !!scene?.edited && scene.seen?.moves >= 0.35 && !scene.seen.frozen?.length; };
  const still = (e.shots ?? []).filter((s) => s.sure > 0.6 && s.flat >= 0.7 && Math.abs(s.zoom) >= 1.08 && s.to - s.from >= 0.6 && !filmed(s));
  const share = sum(still.map((s) => s.to - s.from)) / total;
  answers.zoom = !e.shots ? open('The part that follows the camera is not installed.')
    : share > rules.still ? { ...found(still.map((s) => item(s.from, `From ${time(s.from)} to ${time(s.to)} seconds nothing moves by itself. It is a still picture that ${s.zoom > 0 ? 'comes closer' : 'goes away'}.`, { to: s.to })), 0.95), share: round(share, 100) }
      : { ...fine(0.95, still.length ? `${still.length === 1 ? 'One still picture' : `${still.length} still pictures`} with a slow zoom, which is fine in this kind of video.` : null), share: round(share, 100) };
  const stands = seen.frozen.filter((p) => p.to - p.from > 0.7).map((p) => item(p.from, `The picture stands completely still from ${time(p.from)} to ${time(p.to)} seconds.`, { to: p.to }));
  if (seen.repeats >= 0.25) stands.push(item(null, `${Math.round(seen.repeats * 100)} of 100 pictures only repeat the one before, so movements stutter.`));
  answers.frozen = stands.length ? found(stands, 0.95) : fine(0.9);
  // When the story says that the light goes out, the picture has to be dark.
  const toldDark = (p) => /\b(dark(ness)?|black|blackout|pitch|lights?|lamp|moon|switch\w*|blind|see (anything|nothing))\b/i.test(heard.filter((w) => w.end > p.from - 1.5 && w.start < p.to + 0.5).map((w) => w.text).join(' '));
  // And half a second in the dark before a light goes on is a joke and no fault.
  const dark = seen.dark.filter((p) => p.to > 0.4);
  // Nor is a scene that was made to come out of the dark, or to go into it.
  const faded = scenes.flatMap((s) => [...(s.fade?.in ? [[s.from, s.from + s.fade.in]] : []), ...(s.fade?.out ? [[s.to - s.fade.out, s.to]] : [])]);
  const black = dark.filter((p) => p.to - p.from > 0.8 && !toldDark(p) && !faded.some(([a, b]) => p.from > a - 0.3 && p.to < b + 0.3));
  answers.black = black.length ? found(black.map((p) => item(p.from, `Hardly anything can be seen from ${time(p.from)} to ${time(p.to)} seconds.`, { to: p.to, long: p.to - p.from, since: p.from - (sceneAt(p.from)?.from ?? 0) < 0.4 ? 'start' : 'later' })), 0.95)
    : fine(0.97, dark.length ? `It is dark for a moment at ${dark.map((p) => time(p.from)).join(' and ')} seconds.` : null);
  // At a cut that was planned, and while one picture melts into another, the light may change as it likes. A strong flash looks like a sudden
  // cut as well, to FFmpeg and to what follows the camera. But after it the old picture is back, so there it is a flash and no cut.
  const sudden = e.sudden ?? [];
  const meant = seen.cuts.filter((c) => !seen.jumps.includes(c));
  const bright = seen.flashes.filter((at) => !near(meant, at, 0.15) && !near((e.changes ?? []).filter((c) => !sudden.includes(c)), at, 0.4));
  const flashes = e.town ? flickers(bright) : bright;
  answers.flash = flashes.length ? found(flashes.map((at) => item(at, `It flashes at ${time(at)} seconds.`)), 0.8) : fine(0.9);
  // A scene that the app drew out of somebody's own files is one picture from its beginning to its end, with one light. What changes there is where the viewer
  // looks, and a quick look from a hand up to a face is no cut. Only a film of theirs that is the place may have cuts of its own.
  const lit = (s) => !!e.own && s.measured?.moments > 0;
  const isWhole = (at) => { const s = sceneAt(at); return !!s && lit(s) && !s.filmBehind; };
  const jumps = seen.jumps.filter((at) => !near(bright, at, 0.15) && !isWhole(at)).map((at) => item(at, `The picture suddenly changes at ${time(at)} seconds, where no cut was planned.`));
  // In a film without cuts, or right inside of a scene, a picture that melts into another one is a break that nobody planned.
  // Where nobody knows the planned cuts, a sudden one is taken for one of them.
  const melts = (e.changes ?? []).filter((at) => !(sudden.includes(at) && near(bright, at, 0.15)) && (e.oneTake || !near(e.cutsKnown ? e.cuts ?? [] : sudden, at, 0.6)) && !(e.town || isWhole(at) || (e.melts && near(e.cuts ?? [], at, 1.2))) && !near(seen.jumps, at, 0.3));
  const breaks = melts.map((at) => item(at, `At ${time(at)} seconds the picture ${sudden.includes(at) ? 'suddenly is' : 'melts into'} a different one${e.oneTake ? ', although this film is one long take' : sudden.includes(at) ? ', where no cut was planned' : ', without a cut'}.`));
  answers.jump = !e.changes && !e.cutsKnown ? open('Nobody knows where this video is supposed to cut.') : jumps.length + breaks.length ? found([...jumps, ...breaks].sort((a, b) => a.at - b.at), 0.85) : fine(e.changes ? 0.85 : 0.6);
  const drifts = scenes.filter((s) => s.seen?.drift && !s.still && !lit(s) && runsAway(s.seen, s.turns)).map((s) => item(s.from, 'The colours at the end of this scene are different from those at its start.', { since: 'later' }));
  const apart = scenes.filter((s, i) => i && s.plan?.place && s.plan.place === scenes[i - 1].plan?.place && s.seen?.starts && scenes[i - 1].seen?.ends
    && (Math.abs(scenes[i - 1].seen.ends.light - s.seen.starts.light) > 34 || Math.hypot(scenes[i - 1].seen.ends.u - s.seen.starts.u, scenes[i - 1].seen.ends.v - s.seen.starts.v) > 11)).map((s) => item(s.from, `The light changes a lot from scene ${s.n - 1} to ${s.n}, although both are in the same place.`, { since: 'start' }));
  answers.light = scenes.some((s) => s.seen?.drift) ? (drifts.length + apart.length ? found([...drifts, ...apart], 0.8) : scenes.every(lit) ? fine(0.95, 'Every scene has one light, which is worked out from its background.') : fine(0.8)) : open('This needs the single scenes of the video.');

  // ---------- Words on the screen ----------
  const lines = (e.moments ?? []).flatMap((m) => m.words.filter((w) => w.w > 0.12 && w.letters >= 3 && Math.abs(w.x + w.w / 2 - 0.5) < 0.14).map((w) => ({ ...w, at: m.at })));
  const shown = new Set(lines.map((l) => l.at)).size;
  const spokenMoments = (e.moments ?? []).filter((m) => heard.some((w) => w.start <= m.at && w.end + 0.2 >= m.at)).length;
  const missingWords = e.captions && speech && spokenMoments > 5 && shown < spokenMoments * 0.4;
  const tall = middle(lines.map((l) => l.tall));
  // One entry for every scene with such moments, or one for the whole video when nobody knows its scenes. most: how large a part of the
  // words of a scene it has to be.
  const inEach = (bad, text, more, most = 0) => {
    const [all, wrong] = [new Map(), new Map()];
    for (const l of lines) { const id = sceneAt(l.at)?.id ?? null; all.set(id, (all.get(id) ?? 0) + 1); }
    for (const b of bad) { const id = sceneAt(b.at)?.id ?? null; wrong.set(id, [...(wrong.get(id) ?? []), b.at]); }
    return [...wrong].filter(([id, times]) => times.length >= (all.get(id) ?? 0) * most).map(([, times]) => item(times[0], text(times), more));
  };
  if (!e.moments) answers.small = answers.covers = open('The part that finds words on the screen is not installed.');
  else if (!shown) {
    answers.small = e.captions ? { ...open('There should be words on the screen, but the app could not find them. Look whether you can read them.') } : fine(0.6, 'There are no words on the screen.');
    answers.covers = e.captions ? open('The app could not find the words on the screen.') : fine(0.6, 'There are no words on the screen.');
  } else {
    const hard = [];
    if (tall < 0.013) hard.push(item(null, `The letters are only ${round(tall * 100)}% of the picture tall, which is small on a phone.`));
    const low = lines.filter((l) => l.y + l.h > 0.84);
    if (low.length > lines.length / 4) hard.push(...inEach(low, () => 'The words are so low that the buttons of YouTube, Instagram or TikTok would cover them.', { wants: 'higher' }, 0.25));
    if (missingWords) hard.push(item(null, 'Many words are heard without being on the screen, or they can hardly be told from the picture.'));
    answers.small = hard.length ? found(hard, 0.7) : fine(0.7);
    const over = [];
    for (const m of e.moments) {
      const face = m.faces.find((f) => f.sure >= 0.8 && m.words.some((w) => w.letters >= 3 && w.x < f.x + f.w && w.x + w.w > f.x && Math.min(w.y + w.h, f.y + f.h) - Math.max(w.y, f.y) > 0.25 * f.h));
      if (face) over.push(m.at);
    }
    // The face finder only knows faces of people. Animals and most drawn figures have none for it, but whoever a scene is about stands in the
    // middle of the picture.
    const inside = lines.filter((l) => l.y + l.h / 2 > 0.3 && l.y + l.h / 2 < 0.62);
    if (over.length > 1) answers.covers = found(inEach(over.map((at) => ({ at })), ([at]) => `The words stand on somebody's face, for example at ${time(at)} seconds.`, { wants: 'higher' }), 0.85);
    else if (inside.length > lines.length / 3) answers.covers = { ...found(inEach(inside, ([at]) => `The words stand in the middle of the picture at ${time(at)} seconds, right where faces and bodies are.`, { wants: 'higher' }, 0.33), 0.7), how: `That is so in ${Math.round((new Set(inside.map((l) => l.at)).size / shown) * 100)} of 100 moments with words.` };
    else answers.covers = fine(0.7);
  }

  // ---------- The voice ----------
  const nobody = e.speaks === false && !speech;
  if (!e.words) answers.robot = answers.said = answers.timing = open('The part that listens is not installed.');
  else if (nobody) answers.robot = answers.said = answers.timing = open('Nobody speaks in this video.');
  else if (!speech) {
    answers.robot = open('No words were heard.');
    answers.said = e.speaks ? found([item(null, 'The listener could not understand a single line.')], 0.8) : open('Nobody knows what should be said in this video.');
    answers.timing = open('No words were heard.');
  } else {
    const { swell, count, voiced } = e.voice ?? {};
    const flat = swell != null && count >= 5 && voiced > 5 && swell < 0.9;
    const free = e.voice && e.speaker?.free;
    answers.robot = flat || free ? found([
      ...(free ? [item(null, `A free voice of this Mac speaks (${e.speaker.name}). It sounds flatter than a chosen one.`)] : []),
      ...(flat ? [item(null, `The voice stays almost equally loud from sentence to sentence (${swell} dB). A person who reads aloud changes about twice as much.`)] : []),
    ], free ? 0.6 : 0.35) : swell != null && count >= 5 ? { ...fine(0.35, 'The voice rises and falls. Whether it sounds like a person is only for your ears.') } : open('Too little is said to tell.');
    const script = scenes.map((s) => s.line).filter(Boolean).join(' ');
    if (!script) { answers.said = answers.timing = open('Nobody knows what should be said in this video.'); }
    else {
      const pairs = nextToEachOther(script, heard);
      const right = pairs.filter((p) => p.right).length / pairs.length;
      // Names and made-up words are written down differently by every listener.
      const names = new Set((script.match(/(?<![.!?]\s|^)\b[A-Z][a-z]+/g) ?? []).map((w) => w.toLowerCase()));
      const off = pairs.filter((p) => !p.right && p.said.length > 3 && !names.has(p.said));
      answers.said = { ...(right < 0.9 && off.length > 1 ? found(off.slice(0, 5).map((p) => item(p.start ?? null, p.heard ? `"${p.said}" sounded like "${p.heard}".` : `"${p.said}" could not be heard.`)), 0.5) : fine(0.7)), right: round(right, 100), how: 'A small listener wrote down what it heard. It makes mistakes too.' };
      // Every line has to be over before the next scene is well on its way.
      let k = 0;
      const late = [];
      const lines = [];
      for (const s of scenes) {
        const many = plain(s.line).length;
        const all = pairs.slice(k, k + many);
        const mine = all.filter((p) => p.right);
        k += many;
        // How long nobody speaks between two lines is only known when the words on both sides of it were heard.
        if (mine.length) lines.push({ s, text: s.line, start: mine[0].start, end: mine.at(-1).end, first: all[0].right, last: all.at(-1).right });
        if (!mine.length) continue;
        if (mine[0].start < s.from - 0.3) late.push(item(s.from, `The words of scene ${s.n} begin ${time(s.from - mine[0].start)} seconds before its picture.`));
        if (mine.at(-1).end > s.to + 0.5 && !e.town) late.push(item(s.from, `The words of scene ${s.n} go on ${time(mine.at(-1).end - s.to)} seconds into the next one.`, { wants: 'longer' }));
      }
      // Nobody says anything for too long, although something else can still be heard. In the last scene and around a scene without words
      // that is meant. When the next scene follows right away, the one before is cut shorter. The half second more is what the cutter itself
      // may leave when a clip is long, see cutOf in production/editor.js.
      const rests = rules.gap ? cutList({ mode: e.mode, said: lines, quiet: rules.gap + 0.5 }).cuts.filter((c) => c.kind === 'silence').flatMap((c) => {
        const [before, after] = [lines[c.line - 1], lines[c.line]];
        if (!before.last || !after.first || after.s.n !== before.s.n + 1 || late.some((l) => l.scene === before.s.id)) return [];
        return [item(before.s.from, `After the words of scene ${before.s.n} nobody says anything for ${time(c.until - c.since)} seconds.`, { at: c.since, to: c.until, ...(!e.town && { wants: 'shorter' }) })];
      }) : [];
      late.push(...rests);
      answers.timing = late.length ? found(late, 0.75) : fine(0.75);
    }
  }

  // ---------- The sound ----------
  const { sound } = seen;
  const silent = !sound || sound.loudness === null || sound.loudness < -50;
  const unsaid = scenes.filter((s) => e.unspoken?.includes(s.id));
  answers.mute = silent && e.hushed ? fine(0.99) : silent ? found([item(null, 'It has no sound.')], 0.99) : unsaid.length ? found(unsaid.map((s) => item(s.from, `Nobody says the words of scene ${s.n}, because the voice did not work.`)), 0.99) : e.speaks && e.words && !speech ? found([item(null, 'Somebody should speak in this video, and no words can be heard.')], 0.85) : fine(0.95);
  if (silent) answers.mix = open(e.hushed ? 'Somebody wants no sound in it.' : 'There is nothing to hear.');
  else {
    const goal = speech || e.speaks || e.speaks === undefined ? LIKE_OTHERS : ONLY_WORLD;
    const mixed = [];
    // Somebody who only says something now and then is as loud as in other videos, and everything around the words may be as quiet as it likes.
    const byWords = goal === LIKE_OTHERS && Number.isFinite(sound.words) && sound.loudness < goal;
    const loud = byWords ? sound.words : sound.loudness;
    if (goal === LIKE_OTHERS ? Math.abs(loud - goal) > 3 : loud - goal > 6) mixed.push(item(null, `${byWords ? 'The words are' : 'It is'} ${loud < goal ? 'quieter' : 'louder'} than ${byWords ? 'those in ' : ''}other videos on a phone (${Math.round(loud)} instead of about ${goal} LUFS).`));
    if (sound.peak > -0.3) mixed.push(item(null, 'The sound is so loud in places that it breaks up.'));
    if (speech && e.voice?.over != null && e.voice.over < 6) mixed.push(item(null, `What is heard behind the voice is almost as loud as the voice (${e.voice.over} dB apart).`));
    if (rules.gap && speech) for (const p of sound.silent.filter((q) => q.to - q.from > rules.gap + 1 && q.to < total - 0.5)) mixed.push(item(p.from, `Nothing can be heard from ${time(p.from)} to ${time(p.to)} seconds.`, { to: p.to }));
    answers.mix = mixed.length ? found(mixed, 0.85) : fine(0.8);
  }

  // ---------- What it tells ----------
  const facts = opening(e, rules);
  // An opinion that is wrong too often, as was counted, calls nothing a fault and nothing fine.
  const TOO_OFTEN = 'Gemma was asked, but in tests it was wrong about this too often.';
  const curious = story?.curious && { ...story.curious, sure: judgedSure('hook', story.curious.yes ? 'fine' : 'found', story.curious.yes ? 0.35 : 0.45) };
  const slow = [
    ...(facts.word !== null && facts.word > rules.first ? [item(0, `The first word comes only after ${time(facts.word)} seconds.`)] : []),
    ...(facts.change !== null && facts.change > rules.change ? [item(0, `Nothing new is seen in the first ${time(facts.change)} seconds.`)] : []),
    ...(curious?.yes === false && curious.sure !== null ? [item(0, `Gemma would not stay after the first line: ${curious.why}`)] : []),
    ...(e.script?.findings ?? []).filter((x) => x.part === 'hook' && x.serious).map((x) => item(0, x.text, { fix: x.fix })),
  ];
  const counted = (facts.word !== null && facts.word > rules.first) || (facts.change !== null && facts.change > rules.change);
  answers.hook = slow.length ? found(slow, counted ? 0.7 : curious?.yes === false && curious.sure ? curious.sure : 0.45) : curious?.yes && curious.sure !== null ? fine(curious.sure, 'Gemma would stay after the first line. Whether real viewers would, nobody can know before it is shown.')
    : open(`Only when it begins was measured. ${curious ? TOO_OFTEN : 'Whether it makes anybody curious was not judged.'}`);
  // Far too many or too few words, or the same lines twice. That is counted, and no picture makes up for it.
  const cant = e.script?.stop ? [item(null, e.script.why)] : [];
  if (!story?.listener) {
    answers.story = cant.length ? found(cant, 0.8) : open(story?.why ?? 'Nobody has judged the story yet.');
    answers.ending = open(story?.why ?? 'Nobody has judged the story yet.');
  } else {
    const { missing, bored } = story.listener;
    const [heard, end] = [judgedSure('story', missing.length ? 'found' : 'fine', 0.6), story.ending && judgedSure('ending', story.ending.yes ? 'fine' : 'found', 0.4)];
    const lost = heard === null ? [] : missing.map((what) => item(null, `Somebody who only heard the words could not say ${what}.`));
    // Whether anybody would watch it to the end. That only counts as much as Gemma was right in its test on this Mac, see exam.js.
    const { worth } = story;
    const dull = worth?.trust && !worth.yes ? [item(null, `Gemma would not watch it to the end, because ${worth.why}.`)] : [];
    const both = [...(lost.length ? [heard] : []), ...(dull.length ? [worth.trust] : [])];
    answers.story = both.length || cant.length ? found([...cant, ...dull, ...lost], cant.length ? 0.8 : Math.max(...both)) : heard === null && !worth?.trust ? open(TOO_OFTEN)
      : fine(Math.max(heard ?? 0, worth?.trust ?? 0), [worth?.trust ? 'Gemma would watch it to the end.' : '', bored.length ? `Gemma got bored at ${bored.length === 1 ? 'one line' : `${bored.length} lines`}.` : ''].filter(Boolean).join(' ') || null);
    answers.ending = !story.ending ? open('A test of a few seconds has no ending yet.') : end === null ? open(TOO_OFTEN) : story.ending.yes ? fine(end) : found([item(total - 1, `Gemma does not find the end satisfying: ${story.ending.why}`)], end);
  }

  // ---------- What a scene that the app draws says about itself ----------
  // It knows better than anything that is guessed from the picture. What was measured in the finished file stays next to it.
  for (const [id, a] of Object.entries(measuredIn(e, item))) answers[id] = ['frozen', 'small'].includes(id) && answers[id].state === 'found' ? { ...answers[id], items: [...answers[id].items, ...a.items] } : a;

  // ---------- What only a person can tell ----------
  const said = scenes.filter((s) => s.review && ['kept', 'wrong'].includes(s.review.state));
  const kept = said.filter((s) => s.review.state === 'kept');
  for (const [id, { by, mistake }] of Object.entries(CHECKS)) {
    const wrong = said.filter((s) => s.review.state === 'wrong' && s.review.by !== 'autopilot' && s.review.mistakes?.includes(mistake));
    const eyesOnly = ['person', 'tool'].includes(by);
    if (eyesOnly && wrong.length && ['move', 'place'].includes(mistake)) {
      answers[id] = { ...found(wrong.map((s) => item(s.from, `You said that something is wrong in scene ${s.n}${s.review.note ? `: "${s.review.note}"` : '.'}`)), 0.9), said: true, by: 'person' };
    } else if (eyesOnly && scenes.length && kept.length === scenes.length) answers[id] = { ...fine(1, 'You kept every scene.'), said: true, by: 'person' };
    else if (eyesOnly || by === 'eyes') {
      answers[id] ??= open(LOOK);
      if (!scenes.length || !kept.length || answers[id].state !== 'found') continue;
      // Whoever kept a scene has seen it, so Gemma or the tool was wrong about it.
      const left = answers[id].items.filter((i) => !kept.some((s) => s.id === i.scene));
      if (left.length < answers[id].items.length) {
        const its = answers[id].counted || answers[id].by === 'ruler' || by === 'person'; // whose doubt it was
        answers[id] = left.length ? { ...answers[id], items: left } : { ...fine(1, `You kept the scenes that ${its ? 'the app' : 'Gemma'} was not sure about.`), said: true, by: 'person' };
      }
    }
  }
  return Object.fromEntries(Object.entries(CHECKS).filter(([id]) => answers[id]).map(([id, c]) => [id, { id, name: c.name, by: c.by === 'tool' ? 'person' : c.by, part: c.part, stops: !!c.stops && answers[id].state === 'found', ...answers[id] }]));
}

// When the first word is heard and when something new is seen, in seconds, or null. A slow zoom is nothing new.
export function opening(e, rules = rulesFor(e.mode)) {
  const first = e.words?.[0]?.start ?? null;
  const cut = [...e.seen.cuts, ...(e.changes ?? [])].filter((at) => at > 0.3).sort((a, b) => a - b)[0] ?? null;
  const [shot] = e.shots ?? [];
  // When the first shot shows something else than its first picture. Of a report from before that was measured, only how much moved is known.
  const alive = !shot ? null : shot.news !== undefined ? shot.news : shot.own >= 6 ? Math.min(1, shot.to) : null;
  // Of somebody's own scenes the plan says when something begins, also when hardly anything changes in the picture.
  const planned = e.own ? e.scenes.flatMap((s) => (s.begins ?? []).map((t) => s.from + t)) : [];
  const seen = [cut, alive, ...planned].filter((v) => v !== null);
  return { word: e.words ? first : null, change: e.shots || e.cutsKnown ? (seen.length ? Math.min(...seen) : e.seen.seconds) : null, limit: rules.first };
}
export { plain as wordsOf };
