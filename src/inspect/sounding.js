// Whether everything that was laid under the scenes can really be heard in the finished film, and at its moment. The app knows each single sound: what it is,
// when it comes and how loud. So each of them is made once more on its own and looked for in the film. What is left of the film without it is everything else
// that is heard at that moment, the wind, the engine or the words. A sound is heard when there is a part of all tones in which it is as loud as the rest.
// Only for films out of somebody's own files. Nothing is sent anywhere, and no AI model listens.
import path from 'node:path';
import { isYou, youOf } from '../../public/composite/you.js';
import { anyway } from '../anyway.js';
import { around as inThePlace } from '../around.js';
import { heardIn, heardInAll, movingBy, nameOf } from '../composite/sound.js';
import { currentClip, currentSpeech } from '../media.js';
import { decode, library, RATE } from '../mix.js';
import { together } from '../recorded.js';
import { mediaDir } from '../shot-files.js';

const round = (n, by = 10) => Math.round(n * by) / by;
const LONG = 2048; // samples of one look, 0.04 seconds
const EVERY = LONG / 2;
// Tones that a phone can play, in thirds of an octave from 200 to 10,000 Hz.
const EDGES = Array.from({ length: 19 }, (_, i) => Math.round((178 * 2 ** (i / 3) * LONG) / RATE));
const HANN = Float64Array.from({ length: LONG }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / LONG));

// The tones of as many samples as re has, in place. Their number is a power of two.
const turns = new Map(); // that many samples: how far each tone turns
const turned = (size) => {
  if (!turns.has(size)) turns.set(size, [Math.cos, Math.sin].map((f) => Float64Array.from({ length: size / 2 }, (_, k) => f((-2 * Math.PI * k) / size))));
  return turns.get(size);
};
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const [x, y] = [re[i], im[i]]; re[i] = re[j]; im[i] = im[j]; re[j] = x; im[j] = y; }
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const [cos, sin] = turned(size);
    for (let i = 0; i < n; i += size) for (let k = 0; k < half; k += 1) {
      const a = i + k;
      const b = a + half;
      const x = re[b] * cos[k] - im[b] * sin[k];
      const y = re[b] * sin[k] + im[b] * cos[k];
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
}
// The tones of a sound, look by look.
function looks(x) {
  const all = [];
  for (let at = 0; at + LONG <= x.length; at += EVERY) {
    const [re, im] = [new Float64Array(LONG), new Float64Array(LONG)];
    for (let i = 0; i < LONG; i += 1) re[i] = x[at + i] * HANN[i];
    fft(re, im);
    all.push([re, im]);
  }
  return all;
}
// How strong each part of the tones is in the looks of a sound, and never nothing.
const strong = (all) => all.map(([re, im]) => EDGES.slice(1).map((end, b) => { let sum = 0; for (let k = EDGES[b]; k < end; k += 1) sum += re[k] * re[k] + im[k] * im[k]; return sum / (end - EDGES[b]) + 1e-9; }));
// How much of b is in a: the number by which b has to be multiplied to fit best, over all looks. Where a is loud, because somebody speaks, less can be told,
// so those tones count less. weak: that loudness, see strong. Gives the number and how far off it may be.
function partOf(a, b, weak) {
  let [both, own] = [0, 0];
  a.forEach(([re, im], i) => { const [r, m] = b[i]; for (let e = 0; e < EDGES.length - 1; e += 1) { let [x, y] = [0, 0]; for (let k = EDGES[e]; k < EDGES[e + 1]; k += 1) { x += re[k] * r[k] + im[k] * m[k]; y += r[k] * r[k] + m[k] * m[k]; } both += x / weak[i][e]; own += y / weak[i][e]; } });
  return own > 0 ? { much: both / own, off: 1 / Math.sqrt(own) } : { much: 0, off: Infinity };
}

// film, all, one: the same stretch of the film, of all planned sounds together, and of one of them, as numbers for one ear. usual: how loud the planned sounds are
// in the whole film, next to what was planned.
//   much    the number by which this one has to be multiplied to be as loud as in the film, and off: how far off that may be, in parts of it
//   there   the same next to all the others around it: 1 when it is as loud as planned, 0 when it is missing
//   rows    look by look: { over, level }. over: by how many dB it is louder than everything else, in the tones in which it stands out most. level: how loud it
//           is in the film, in dB below the loudest there is
export function standsOut(film, all, one, usual = null) {
  const besides = all.map((v, i) => v - one[i]);
  const [f, p, s, o] = [film, all, one, besides].map(looks);
  // Where the film is silent although something was planned, nothing would be weak, so what was planned counts as well. It is at most as loud as the film is in
  // the tones in which nothing else covers it.
  const [heard, meant] = [strong(f), strong(p)];
  const sum = (rows, b) => rows.reduce((n, row) => n + row[b], 0);
  const like = Math.min(...EDGES.slice(1).map((_, b) => sum(heard, b) / sum(meant, b)));
  const weak = heard.map((row, i) => row.map((v, b) => v + meant[i][b] * like));
  const [mine, others] = [partOf(f, s, weak), partOf(f, o, weak)];
  // While somebody speaks, everything else steps back a little. The wind around this sound knows by how much.
  const known = others.off < 0.1 * others.much && (!usual || others.much > 0.2 * usual);
  const beside = known ? others.much : usual ?? mine.much;
  const [there, off] = beside > 0 ? [mine.much / beside, mine.off / beside] : [0, Infinity];
  const much = off < 0.15 ? Math.max(0, mine.much) : beside; // it can't be told how loud it is, so it is taken to be as loud as planned
  const rows = f.map(([re, im], i) => {
    const [r, m] = s[i];
    let [best, sum] = [0, 0];
    for (let b = 0; b < EDGES.length - 1; b += 1) {
      let [own, rest] = [0, 0];
      for (let k = EDGES[b]; k < EDGES[b + 1]; k += 1) { const [x, y] = [much * r[k], much * m[k]]; own += x * x + y * y; rest += (re[k] - x) ** 2 + (im[k] - y) ** 2; }
      sum += own;
      best = Math.max(best, own / Math.max(rest, 1e-12));
    }
    // A look sees 3/8 of what it would without its soft edges, and each tone twice.
    return { over: Math.max(-99, 10 * Math.log10(best + 1e-12)), level: Math.max(-99, 10 * Math.log10((2 * sum) / (LONG * LONG * 0.375) + 1e-12)) };
  });
  return { much: mine.much, there, off, rows };
}
// By how many seconds one sound comes later than it should, and how sure that is: how far the best place stands out from all others. film: the stretch in which
// it should be, and `most` seconds more before and after it.
export function comesLate(film, one, most = 0.2) {
  let n = 1;
  while (n < film.length + one.length) n *= 2;
  const [a, b, c, d] = Array.from({ length: 4 }, () => new Float64Array(n));
  a.set(film); c.set(one);
  fft(a, b); fft(c, d);
  // Where the film is loud, because somebody speaks, less can be told, so all parts of the tones count the same.
  const parts = Array.from({ length: 19 }, (_, i) => Math.round((178 * 2 ** (i / 3) * n) / RATE));
  const [re, im] = [new Float64Array(n), new Float64Array(n)];
  for (let e = 1; e < parts.length; e += 1) {
    let sum = 0;
    for (let k = parts[e - 1]; k < parts[e]; k += 1) sum += a[k] * a[k] + b[k] * b[k];
    const weak = sum / (parts[e] - parts[e - 1]) + 1e-9;
    for (let k = parts[e - 1]; k < parts[e]; k += 1) {
      const [x, y] = [(a[k] * c[k] + b[k] * d[k]) / weak, (b[k] * c[k] - a[k] * d[k]) / weak];
      re[k] = x; im[k] = -y; re[n - k] = x; im[n - k] = y; // turned back by going the same way once more
    }
  }
  fft(re, im);
  const many = Math.round(2 * most * RATE);
  let best = 0;
  let at = 0;
  let sum = 0;
  for (let i = 0; i <= many; i += 1) { const v = re[i]; sum += v * v; if (v > best) { best = v; at = i; } }
  return { late: at / RATE - most, sure: best / Math.sqrt(sum / (many + 1) || 1) };
}

// From here on somebody hears it. It has to be as loud as everything else in one part of the tones, and not so soft that a phone in a room is louder.
export const LIMITS = { over: 0, level: -60, there: 0.25, late: 0.08, clear: 0.45 };
const isHeard = ({ over, level }) => over >= LIMITS.over && level >= LIMITS.level;

// How well words can be understood over everything else, from 0 to 1. film: the stretch in which they are said, voice: the same words on their own. In each part of
// the tones between 300 and 6,000 Hz it counts by how much they are louder than the rest: nothing at 15 dB below it, and all of it at 15 dB above. That is the
// idea of the speech intelligibility index (ANSI S3.5), in which less than 0.45 is called poor, and here every part counts the same. Tried with three real voices
// over the wind, the gasoline and the engine, at nine levels: from 0.45 on the listener of the app got 91 of 100 words right or more, at 0.2 to 0.3 about 78, and
// below that hardly any. clear is null for something that is no voice.
const WORDS = [300, 6000].map((hz) => EDGES.findIndex((e) => e >= (hz * LONG) / RATE));
// In how many of those 13 parts a sound has something, in the middle of all moments in which it is loud: real voices in 9 to 13 of them, a whistle in 2 or 3.
export function richOf(voice, below = 35) {
  const all = strong(looks(voice)).map((row) => row.slice(WORDS[0], WORDS[1]));
  const loud = all.map((row) => row.reduce((a, b) => a + b, 0));
  const least = Math.max(...loud) / 300;
  return middle(all.filter((_, i) => loud[i] >= least).map((row) => row.filter((v) => v > Math.max(...row) / 10 ** (below / 10)).length));
}
export function clearIn(film, voice) {
  const [f, v] = [film, voice].map(looks);
  const loud = strong(v);
  const { much, off } = partOf(f, v, strong(f));
  const [first, last] = [300, 6000].map((hz) => EDGES.findIndex((e) => e >= (hz * LONG) / RATE));
  const speaks = loud.map((row) => row.reduce((a, b) => a + b, 0));
  const least = Math.max(...speaks) / 300; // 25 dB below its loudest moment: in between nobody says anything
  let [sum, n] = [0, 0];
  f.forEach(([re, im], i) => {
    if (speaks[i] < least) return;
    const [r, m] = v[i];
    for (let b = first; b < last; b += 1) {
      let [own, rest] = [0, 0];
      for (let k = EDGES[b]; k < EDGES[b + 1]; k += 1) { const [x, y] = [much * r[k], much * m[k]]; own += x * x + y * y; rest += (re[k] - x) ** 2 + (im[k] - y) ** 2; }
      sum += Math.min(1, Math.max(0, (10 * Math.log10((own + 1e-12) / (rest + 1e-12)) + 15) / 30));
      n += 1;
    }
  });
  return { there: much > 0 && off < 0.2 * much, clear: richOf(voice) < 6 ? null : n ? sum / n : 0 };
}

const oneEar = ([l, r]) => { const out = new Float32Array(l.length); for (let i = 0; i < out.length; i += 1) out[i] = (l[i] + r[i]) / 2; return out; };
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

// The same stretch of a list of sounds, as if the film began at its beginning.
const cutOut = ({ hits = [], loops = [], ready = [], inside, fades = [] }, from, to) => ({
  seconds: to - from, ready: ready.map((r) => ({ ...r, at: r.at - from })), fades: fades.map((f) => ({ ...f, from: f.from - from, to: f.to - from })), ...(inside && { inside: inside.map(([t, much]) => [t - from, much]) }),
  hits: hits.map((h) => ({ ...h, at: h.at - from, ...(h.back && { back: { ...h.back, from: h.back.from - from, to: h.back.to - from } }) })), loops: loops.map((l) => ({ ...l, at: Math.max(0, l.at - from), to: l.to - from, from: (l.from ?? 0) + Math.max(0, from - l.at) })),
});

// file: a finished film of somebody's own scenes, planned: what plannedFor in gather.js gives for it. spoken: when each line is said in it, [[from, to], ...]. laid: the
// sounds that were put into it, see layScenes in src/composite/sound.js. The app learns new ones, and a film that was joined before that can't have them, so only
// those are looked for. A film without that list was joined before the app has kept one, and then nobody knows it (known). check: is asked again and again, and
// throws when somebody has stopped it. Gives null for any other film, and otherwise
//   late    by how many seconds all of the sound comes later than planned, on its way through the last mix. usual: and how loud it is there, 1 as it was planned
//   all     every single sound: { n, id, name, at, there, over, level, late }. n, id: its scene. at: seconds of the film. late: how much later it comes than all the
//           others, in seconds, or null when nobody can tell, because somebody speaks over it
//   moving  what drives: { n, id, name, from, to, there, planned }. from, to: the seconds of the film in which it can be heard, planned: [from, to] as it was laid
//   place   the sound of the place in every scene: { n, id, name, share }, in how much of its time it is heard, from 0 to 1
//   lines   every line of the viewer: { n, id, at, there, late, clear }. there: whether it is in the film at all, clear: see clearIn
//   rest    what is heard in the last seconds, after the last of all the others: { from, to, else }. else: by how many dB everything that isn't the place is quieter
//   newer   the sounds that the app has for these scenes by now, and that weren't put into this film: { n, id, name, at }
export async function soundsIn(project, file, planned, { spoken = null, laid = null, check = () => {} } = {}) {
  if (!planned.own || planned.hushed || !planned.scenes.length || planned.scenes.length !== project.scenes.length) return null;
  const scenes = project.scenes.map((s) => ({ ...s, composite: currentClip(project, s)?.settings ?? s.composite }));
  if (scenes.some((s) => !s.composite)) return null;
  const { seconds: long, moving: drive, films, loops, hits: sounds, ...around } = heardInAll(project, scenes);
  if (films.length) return null; // what is heard in a film in the background is nothing that anybody has planned
  const { hits, moving, newer } = splitBy(laid, sounds, drive);
  // All of this is worked out by the app itself and not by a helper, so the page gets its answers in between.
  const others = async () => { await new Promise(setImmediate); check(); };
  const [known, lib] = [new Map(), library()];
  const ready = await Promise.all(moving.map(async (m) => ({ sides: await movingBy(project, m), at: m.from, gain: m.gain })));
  const every = oneEar(await together({ seconds: long, loops, hits, ready, ...around, known }));
  const film = await decode(file);
  const seconds = Math.min(long, film.length / RATE);
  const of = (x, from, to) => { const out = new Float32Array(Math.round((to - from) * RATE)); const at = Math.round(from * RATE); out.set(x.subarray(Math.max(0, at), Math.max(0, at + out.length)), Math.max(0, -at)); return out; };
  const alone = async (what, from, to) => oneEar(await together({ ...cutOut({ ...around, ...what }, from, to), known }));
  const sceneAt = (t) => { const s = planned.scenes.findLast((x) => x.from <= t + 0.03) ?? planned.scenes[0]; return { n: s.n, id: s.id }; };

  // First when each of them comes, and how much later all of them do together.
  const single = [];
  for (const h of hits) {
    const { seconds: lasts = 1, hit = 0 } = lib[h.name];
    const from = Math.max(0, h.at - hit / (h.pitch ?? 1) - 0.02);
    const to = Math.min(seconds, from + Math.min(h.lasts ?? 6, lasts / (h.pitch ?? 1)) + 0.04);
    if (to - from < 2.5 * (LONG / RATE)) continue;
    await others();
    const one = await alone({ hits: [h] }, from, to);
    single.push({ h, from, to, one, ...comesLate(of(film, from - 0.2, Math.min(to, from + 1) + 0.2), of(one, 0, Math.min(to - from, 1)), 0.2) });
  }
  const sure = single.filter((x) => x.sure > 6);
  const late = sure.length ? middle(sure.map((x) => x.late)) : 0;
  // How loud everything is in the film, next to what was planned: like most of the sounds that were found.
  const pieces = Array.from({ length: Math.max(1, Math.floor(seconds / 2)) }, (_, i) => [i * 2, Math.min(seconds, i * 2 + 1)]);
  const usual = middle(sure.length > 4 ? sure.map(({ from, to, one }) => { const [f, s] = [of(film, from + late, to + late), one].map(looks); return partOf(f, s, strong(f)).much; }) : pieces.map(([a, b]) => { const [f, p] = [of(film, a + late, b + late), of(every, a, b)].map(looks); return partOf(f, p, strong(f)).much; }));
  const all = [];
  for (const { h, from, to, one, late: own, sure: told } of single) {
    await others();
    const by = told > 6 ? own : late;
    const { there, off, rows } = standsOut(of(film, from + by, to + by), of(every, from + by - late, to + by - late), one, usual);
    // The two looks after each other in which it is heard best.
    const over = Math.max(...rows.slice(1).map((r, i) => Math.min(r.over, rows[i].over)));
    all.push({ ...sceneAt(h.at), name: h.name, at: round(h.at, 100), there: round(there, 100), off: round(Math.min(off, 9), 100), over: round(over), level: round(Math.max(...rows.map((r) => r.level))), late: told > 6 ? round(own - late, 1000) : null });
  }

  // What goes on for longer, half a second at a time: whether it is heard then.
  const during = async (what, from, to) => {
    await others();
    const one = await alone(what, from, to);
    const { there, off, rows } = standsOut(of(film, from + late, to + late), of(every, from, to), one, usual);
    const many = Math.max(1, Math.round((0.5 * RATE) / EVERY));
    const halves = [];
    for (let i = 0; i < rows.length; i += many) halves.push({ from: from + (i * EVERY) / RATE, to: Math.min(to, from + ((i + many) * EVERY) / RATE), heard: rows.slice(i, i + many).filter(isHeard).length >= Math.min(many, rows.length - i) / 3 });
    return { there: round(there, 100), off: round(Math.min(off, 9), 100), halves };
  };
  const drives = [];
  for (const [i, m] of moving.entries()) {
    const to = Math.min(seconds, m.to);
    if (to - m.from < 0.2) continue;
    const { halves, ...r } = await during({ ready: [ready[i]] }, m.from, to);
    const heard = halves.filter((h) => h.heard);
    drives.push({ ...sceneAt(m.from), name: nameOf(m), ...r, planned: [m.from, to].map((t) => round(t, 100)), from: heard.length ? round(heard[0].from, 100) : null, to: heard.length ? round(heard.at(-1).to, 100) : null });
  }
  const place = [];
  for (const l of loops) for (const [i, s] of planned.scenes.entries()) {
    const [from, to] = [Math.max(l.at, s.from), Math.min(l.to, planned.scenes[i + 1]?.from ?? seconds)];
    if (to - from < 1) continue;
    const { halves, ...r } = await during({ loops: [l] }, from, to);
    place.push({ n: s.n, id: s.id, name: l.name, ...r, share: round(halves.filter((h) => h.heard).length / halves.length, 100) });
  }
  // The words. A voice gets a little of the place around it when the film is joined, see around.js.
  const lines = [];
  const speaking = project.scenes.map((s) => currentSpeech(project, s)).map((v, i) => v && { v, s: project.scenes[i] }).filter(Boolean);
  if (spoken && spoken.length === speaking.length) for (const [i, { v, s }] of speaking.entries()) {
    await others();
    const voice = oneEar(inThePlace(await decode(path.join(mediaDir(project.id), v.file)), { me: true }));
    const [at] = spoken[i];
    const long = Math.min(voice.length / RATE, seconds - at);
    if (long < 0.2) { lines.push({ n: project.scenes.indexOf(s) + 1, id: s.id, at: round(at, 100), there: false, late: null, clear: 0 }); continue; }
    const { late: own, sure: told } = comesLate(of(film, at - 1, at + Math.min(long, 3) + 1), of(voice, 0, Math.min(long, 3)), 1);
    const by = told > 6 ? own : 0;
    const { there, clear } = clearIn(of(film, at + by, at + long + by), of(voice, 0, long));
    lines.push({ n: project.scenes.indexOf(s) + 1, id: s.id, at: round(at, 100), there: there && told > 6, late: told > 6 ? round(own, 1000) : null, clear: clear === null ? null : round(clear, 100) });
  }
  // The end: nothing of all the others, and no words.
  const dark = Math.min(seconds, ...(around.fades ?? []).filter((f) => !f.comes && f.to > seconds - 0.2).map((f) => f.from));
  const last = Math.max(0, ...drives.map((d) => d.to ?? 0), ...single.filter((_, i) => isHeard(all[i])).map((x) => x.to));
  let rest = null;
  if (dark - last > 0.3 && loops.length) {
    const [f, w] = [looks(of(film, last + late, dark + late)), looks(await alone({ loops }, last, dark))];
    const { much } = partOf(f, w, strong(f));
    let [own, other] = [0, 0];
    f.forEach(([re, im], i) => { const [r, m] = w[i]; for (let k = EDGES[0]; k < EDGES.at(-1); k += 1) { const [x, y] = [much * r[k], much * m[k]]; own += x * x + y * y; other += (re[k] - x) ** 2 + (im[k] - y) ** 2; } });
    rest = { else: round(10 * Math.log10((own + 1e-12) / (other + 1e-12))) };
  }
  return { late: round(late, 1000), usual: round(usual, 100), known: !!laid, all, moving: drives, place, lines, rest: { from: round(last, 100), to: round(dark, 100), ...rest }, newer: newer.map(({ name, at }) => ({ ...sceneAt(at), name, at: round(at, 100) })) };
}
// Which of the sounds that the app would lay today are in a film already, and which came after it. laid: the list of that film, or null when it has none.
const NEAR = 0.3; // seconds. What comes later or earlier than that by now is another sound
function splitBy(laid, sounds, drive) {
  const isIn = (name, at) => !laid || laid.some(([n, t]) => n === name && Math.abs(t - at) < NEAR);
  const [hits, moving] = [sounds.filter((h) => isIn(h.name, h.at)), drive.filter((m) => isIn(nameOf(m), m.from))];
  return { hits, moving, newer: [...sounds.filter((h) => !hits.includes(h)), ...drive.filter((m) => !moving.includes(m)).map((m) => ({ name: nameOf(m), at: m.from }))].sort((a, b) => a.at - b.at) };
}

// How many of them came after a film that is joined already: { many, kinds }, or null when it has all of them, or when nobody knows it. laidIn(): the list of that film.
// Every open page asks for it again and again, and as long as the app runs the answer for one film stays the same.
const told = { file: null, now: null };
export function newSounds(project, film, laidIn) {
  if (told.file !== film.file) {
    const newer = anyway('Which sounds a film has', () => {
      const laid = laidIn();
      const { hits, moving } = laid ? heardInAll(project, project.scenes.map((s) => ({ ...s, composite: currentClip(project, s)?.settings ?? s.composite }))) : {};
      return laid ? splitBy(laid, hits, moving).newer : [];
    }, []);
    Object.assign(told, { file: film.file, now: newer.length ? { many: newer.length, kinds: kindsOf(newer) } : null });
  }
  return told.now;
}

// ---------- What was asked for ----------
const once = (n) => Math.round(n * 10) / 10;
const list = (all) => (all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0] ?? '');
const large = (text) => text[0].toUpperCase() + text.slice(1);
const does = (s, ...what) => isYou(s.plan) && s.plan.you.does.some((d) => what.includes(d.what) && d.from < s.seconds);
// What belongs into the film of a stranded driver: what it is called, the recordings that are it, and what has to happen in a scene for it to be heard.
// some: there are many of them, so it is enough when most of them are heard.
const KINDS = [
  { id: 'door', name: 'your car door', are: /^car-/, when: (s) => isYou(s.plan) && !!s.plan.you.car?.leaves },
  { id: 'steps', name: 'your steps', are: /^step-/, some: true, many: true, when: (s) => isYou(s.plan) && youOf(s.plan).steps.filter((x) => x.t < s.seconds).length > 1 },
  { id: 'clothes', name: 'your clothes', are: /^cloth-/, some: true, many: true, when: (s) => (isYou(s.plan) && !!s.plan.you.car?.leaves) || does(s, 'take') },
  { id: 'can', name: 'the can', are: /^(can|canister|slosh)-/, when: (s) => does(s, 'take') },
  { id: 'cap', name: 'the metal at the tank', are: /^(cap|nozzle)-|^flap$/, when: (s) => does(s, 'pour') && !!s.plan.you.caps?.length },
  { id: 'fuel', name: 'the gasoline', are: /^pour$/, when: (s) => does(s, 'pour') },
  { id: 'starts', name: 'the engine when it starts', are: /^(engine-start|starter)$/, when: (s) => does(s, 'starts') },
  { id: 'engine', name: 'the engine when it drives', are: /^engine$/, when: (s) => does(s, 'drives') },
];
const isWind = (name) => /^wind/.test(name);
// What several sounds are, each kind once, in the order in which they come.
const kindsOf = (sounds) => [...new Set(sounds.map((x) => kindOf(x.name)?.name ?? 'other sounds'))];
const kindOf = (name) => KINDS.find((k) => k.are.test(name));

// In the scenes as they were put together: { sounds, quiet }, each { state, items, how }. scenes: what playedIn in direction.js gives, say: makes an item out of it.
export function soundsPlanned(project, scenes, say) {
  const heard = scenes.map((s) => ({ s, ...heardIn(project, s.scene, s.plan) }));
  const names = (h) => [...h.hits, ...h.moving].map((x) => x.name);
  const items = [];
  const there = new Map();
  for (const h of heard) {
    const { s } = h;
    if (!h.loops.length && !h.hits.length && !h.moving.length && !h.film) { items.push(say(s, 0, `The sound of scene ${s.n} is switched off.`)); continue; }
    for (const k of KINDS) if (k.when(s)) { if (names(h).some((n) => k.are.test(n))) there.set(k.id, s); else items.push(say(s, 0, `In scene ${s.n} ${k.name} can't be heard. Look at its sound there.`)); }
    if (!h.film && !h.loops.some((l) => isWind(l.name))) items.push(say(s, 0, `There is no wind in scene ${s.n}.`));
  }
  const [now, later] = [KINDS.filter((k) => there.has(k.id)), KINDS.filter((k) => !there.has(k.id) && !scenes.some(k.when) && !(k.id === 'cap' && scenes.some((s) => does(s, 'pour'))))].map((all) => all.map((k) => k.name));
  const whole = does(scenes.at(-1), 'drives');
  const sounds = items.length ? { state: 'found', items } : later.length && !whole ? { state: 'open', items: [], how: `So far ${list(['the wind', ...now])} can be heard. The rest comes with its scenes: ${list(later)}.` }
    : { state: 'fine', items: [], how: `${large(list(['the wind', ...now]))}: a real recording is laid at the moment of each of them.${later.length ? ` Nothing in this film makes the sound of ${list(later)}.` : ''}` };

  // When it has driven off: its engine gets softer and softer, and nothing but the place is left.
  const end = heard.at(-1);
  const engine = end.moving.find((m) => m.name === 'engine');
  if (!does(end.s, 'drives') || !engine) return { sounds, quiet: { state: 'open', items: [], how: 'It comes with the scene in which it drives away.' } };
  const dark = end.s.seconds - (end.fade?.out ?? 0);
  // Its last second is so soft that nobody hears it any more: less than a tenth of the loudest there is.
  const until = engine.from + (engine.way.findLast((w) => w.much > 0.1)?.at ?? 0);
  const more = end.hits.filter((x) => x.at > until);
  const wrong = [
    ...(until > dark - 0.3 ? [say(end.s, dark, `Its engine can still be heard when ${end.fade?.out ? 'it gets dark' : 'the film is over'}. Let the last scene last a little longer.`)] : []),
    ...more.slice(0, 3).map((x) => say(end.s, x.at, `Something else than the wind can be heard after it is gone, at ${once(end.s.from + x.at)} seconds.`)),
    ...(end.loops.some((l) => isWind(l.name)) || end.film ? [] : [say(end.s, until, 'After it is gone, nothing can be heard, not even the wind.')]),
  ];
  return { sounds, quiet: wrong.length ? { state: 'found', items: wrong } : { state: 'fine', items: [], how: `Its engine gets softer and softer until ${once(end.s.from + until)} seconds, and then only the wind is left.` } };
}

// In the finished film: the same two answers, and one about the words of the viewer. heard: what soundsIn gives. at: makes an item out of a second and a text.
// says: the words of a scene, by its number.
export function soundsHeard(heard, at, says = () => '') {
  const words = heard.lines.flatMap(({ n, at: t, there, late, clear }) => {
    const line = says(n) ? `Your line "${says(n)}"` : `Your line in scene ${n}`;
    return !there ? [at(t, `${line} can't be heard in the finished film.`)] : Math.abs(late) > LIMITS.late ? [at(t, `${line} is heard ${once(Math.abs(late))} seconds too ${late > 0 ? 'late' : 'early'}.`)]
      : clear !== null && clear < LIMITS.clear ? [at(t, `${line} is hard to understand, because everything else is almost as loud.`)] : [];
  });
  const [one, softest] = [heard.lines.length === 1, heard.lines.some((l) => l.clear === null) ? null : Math.min(...heard.lines.map((l) => l.clear))];
  const lines = !heard.lines.length ? null : words.length ? { state: 'found', items: words }
    : { state: 'fine', items: [], how: `${one ? 'Your line is' : `All ${heard.lines.length} lines are`} in the finished film at ${one ? 'its' : 'their'} moment${softest === null ? '.' : `, and can be understood over the wind and everything else. ${one ? 'It' : 'The softest one'} reaches ${round(softest, 100)} of 1 there, and ${LIMITS.clear} is enough.`}` };
  const items = [];
  const gone = []; // what isn't in it at all, when nobody knows whether it was ever put into it
  const first = new Map();
  const isMissing = (x) => x.off < 0.15 && x.there < LIMITS.there;
  const fine = (x) => !isMissing(x) && isHeard(x) && Math.abs(x.late ?? 0) <= LIMITS.late;
  const engines = heard.moving.map((m) => ({ ...m, at: m.from ?? m.planned[0], over: m.from === null ? -99 : 99, level: 0, late: null }));
  for (const { n } of heard.place) for (const k of KINDS) {
    const all = [...heard.all, ...engines].filter((x) => x.n === n && k.are.test(x.name));
    if (!all.length) continue;
    const [good, bad] = [all.filter(fine), all.filter((x) => !fine(x) && (heard.known !== false || !isMissing(x)))];
    if (good.length && !first.has(k.id)) first.set(k.id, good[0].at);
    if (heard.known === false) { const x = all.find(isMissing); if (x && !(k.some && good.length >= all.length / 2)) gone.push(`${k.name} at ${once(x.at)} seconds`); }
    if (!bad.length || (k.some && good.length >= all.length / 2)) continue;
    const [x] = bad;
    const late = Math.abs(x.late ?? 0) > LIMITS.late;
    items.push(at(x.at, `${large(k.name)} ${isMissing(x) ? `can't be heard at ${once(x.at)} seconds, although the sound was planned there` : late ? `${k.many ? 'are' : 'is'} heard ${once(Math.abs(x.late))} seconds too ${x.late > 0 ? 'late' : 'early'}, at ${once(x.at)} seconds`
      : x.level < LIMITS.level ? `can't be heard at ${once(x.at)} seconds, because it is too soft there` : `can't be heard at ${once(x.at)} seconds, because everything else is louder`}.`));
  }
  const still = heard.place.filter((p) => isWind(p.name) && (p.share < 0.2 || (p.off < 0.15 && p.there < LIMITS.there)));
  for (const p of still) items.push(at(null, `The wind can't be heard in scene ${p.n}.`));
  // One mistake is told once.
  if (still.length === heard.place.length && !heard.all.some(fine) && items.length > 1) items.splice(0, Infinity, at(null, 'None of the planned sounds can be heard in the finished film.'));
  const said = KINDS.filter((k) => first.has(k.id)).map((k) => `${k.name} (${once(first.get(k.id))})`);
  const [many, more] = [heard.all.length + heard.moving.length, heard.newer?.length ?? 0];
  const sounds = items.length ? { state: 'found', items }
    : gone.length ? { state: 'open', items: [], how: `The app didn't find ${list(gone)}. An older version of the app has joined this film, so these sounds may be newer than it. All the others are there. Listen to it yourself at these moments.` }
      : { state: 'fine', items: [], how: `The app looked for all ${many} sounds in the finished film, one by one. Each is there, at its moment, and stands out from the others. So you can listen yourself, here is the second at which each kind is heard first: ${list(said)}. The wind is there all the time.${more ? ` The app has ${more} more for these scenes by now: ${list(kindsOf(heard.newer))}. ${more === 1 ? 'It comes' : 'They come'} in when the film is joined anew.` : ''}` };

  const { from, to, else: other = null } = heard.rest;
  const engine = heard.moving.filter((m) => m.name === 'engine').at(-1);
  if (!engine) return { sounds, ...(lines && { lines }) };
  const wrong = to - from < 0.3 ? [at(to, 'Its engine can still be heard when it gets dark.')] : other !== null && other < 6 ? [at(from, 'Something else than the wind can be heard in the last seconds.')] : [];
  return { sounds, quiet: wrong.length ? { state: 'found', items: wrong } : { state: 'fine', items: [], how: `In the finished film its engine can be heard until ${once(engine.to ?? from)} seconds. After that there is only the wind, until it gets dark at ${once(to)}.` }, ...(lines && { lines }) };
}
