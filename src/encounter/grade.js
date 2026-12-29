// The colours of the rough film, made like those of the painted pictures. The 3D stage lays its red evening over everything, and the
// picture model paints a truer light: a low, warm sun, but skin that is skin. If the rough film stayed as it is, the video model would be
// told two different evenings, and the light would jump wherever a painted picture comes. The stage knows what every point of its pictures
// is made of: skin, paint, path, sky. So every part gets the colours that the same part has in the paintings, and it goes from one painting
// to the next as the film does. That also brings the real clothes and the real car onto the placeholders.
import { execFile, spawn } from 'node:child_process';
import { COLOUR_TAGS, quiet, videoCodec } from '../film.js';
import { FFMPEG } from '../video.js';
import { settle } from './face.js';

// Which part a colour of the flat film stands for, see numbered in public/encounter/encounter.js. 0 is the sky. Blue is glass in front of it.
export const partOf = (red, green) => (red >> 5) | ((green >> 5) << 3);
const PARTS = 64;
const ENOUGH = 120; // points of a part that a painting has to show, or the paintings before and after it tell how it looks
const FEW = 15; // the same for what is as small as the ring of an eye
const MARGIN = 3; // points along an edge that don't count, because the painting lies a point or two beside the stage here and there

const EXACTLY = 'accurate_rnd+full_chroma_int';
// Now and then FFmpeg hangs for good, and a night of work would wait for it. So nobody waits longer than this for its next sign of life. A
// program that hangs doesn't listen to anything milder than SIGKILL.
const patience = () => Number(process.env.NOSTALGIA_FFMPEG_MS) || 180_000;
const HUNG = 'FFmpeg stopped answering. Press the button once more, what is done stays.';
const inTime = async (promise, child) => {
  let timer;
  const tooLong = new Promise((_, reject) => { timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error(HUNG)); }, patience()); });
  try { return await Promise.race([promise, tooLong]); } finally { clearTimeout(timer); }
};
const ffmpeg = (args, { options = {}, input } = {}) => new Promise((resolve, reject) => {
  const child = execFile(FFMPEG(), args, { ...options, timeout: patience(), killSignal: 'SIGKILL' }, (err, stdout) => (err ? reject(err.killed && err.signal === 'SIGKILL' ? new Error(HUNG) : err) : resolve(stdout)));
  if (!input) return;
  child.stdin.on('error', () => {}); // the end of the program tells what went wrong
  child.stdin.end(input);
});
const single = (args) => ffmpeg(['-hide_banner', '-loglevel', 'error', ...args, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { options: { encoding: 'buffer', maxBuffer: 2 ** 28 } });
const save = (pixels, target, width, height) => ffmpeg([...quiet, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${width}x${height}`, '-i', '-', '-frames:v', '1', target], { input: Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength) });
// The single pictures of a film with these numbers, one after the other.
const some = (film, numbers, { width, height }, flags) => single(['-i', film, '-vf', `select='${numbers.map((n) => `eq(n\\,${n})`).join('+')}',scale=${width}:${height}:flags=${flags}`, '-fps_mode', 'passthrough']);

// How bright and how lively every part is, in red, green and blue, from one picture and its parts: { n, mean: [r, g, b], spread: [r, g, b],
// hue, top: [r, g, b] }. hue: how much its colours differ from each other, besides being brighter or darker. top: its brightest light.
function measure(picture, inner) {
  const n = new Float64Array(PARTS);
  const levels = new Uint32Array(PARTS * 768); // how many points have so much red, green and blue
  const [sum, square, both, lights] = [new Float64Array(PARTS * 3), new Float64Array(PARTS * 3), new Float64Array(PARTS * 3), new Float64Array(PARTS)];
  for (let i = 0; i < inner.length; i += 1) {
    const p = inner[i];
    if (p === 255) continue;
    n[p] += 1;
    const l = bright(picture, i * 3);
    lights[p] += l * l;
    for (let c = 0; c < 3; c += 1) {
      const v = picture[i * 3 + c];
      sum[p * 3 + c] += v;
      square[p * 3 + c] += v * v;
      both[p * 3 + c] += v * l;
      levels[(p * 3 + c) * 256 + v] += 1;
    }
  }
  const topOf = (p, c) => {
    let v = 255;
    for (let above = 0; v > 0 && (above += levels[(p * 3 + c) * 256 + v]) <= n[p] * 0.005;) v -= 1;
    return v;
  };
  return Array.from({ length: PARTS }, (_, p) => {
    if (!n[p]) return null;
    const mean = [0, 1, 2].map((c) => sum[p * 3 + c] / n[p]);
    const hues = mean.map((m) => m / Math.max(0.5, bright(mean, 0)));
    const hue = Math.sqrt(Math.max(0, hues.reduce((all, h, c) => all + square[p * 3 + c] - 2 * h * both[p * 3 + c] + h * h * lights[p], 0) / n[p]));
    return { n: n[p], mean, hue, top: [0, 1, 2].map((c) => topOf(p, c)), spread: mean.map((m, c) => Math.sqrt(Math.max(0, square[p * 3 + c] / n[p] - m * m))) };
  });
}
const GLASS = 100;
const [HEAD, EYES, BROWS, MOUTH] = [[4, 39], [40, 67], [68, 79], [80, 99]]; // somebody's head, and what moves in his face, see flats in public/encounter/encounter.js
// Every point's part, or 255 for points at an edge or behind glass. margin: how far from the edge a point has to be. counts: whether a point
// counts, by the blue that the flat film has there.
function innerParts(flat, { width, height }, margin = MARGIN, counts = () => true) {
  const part = new Uint8Array(width * height);
  for (let i = 0; i < part.length; i += 1) part[i] = partOf(flat[i * 3], flat[i * 3 + 1]);
  const inner = new Uint8Array(part.length).fill(255);
  for (let y = margin; y < height - margin; y += 1)
    for (let x = margin; x < width - margin; x += 1) {
      const i = y * width + x;
      const p = part[i];
      if (part[i - margin] === p && part[i + margin] === p && part[i - margin * width] === p && part[i + margin * width] === p && flat[i * 3 + 2] < GLASS && counts(flat[i * 3 + 2])) inner[i] = p;
    }
  return inner;
}
const light = (r, g, b) => (r * 54 + g * 183 + b * 19) >> 8; // how bright a colour is, from 0 to 255
const FAINT = 4; // near black, one level more or less says nothing

// The table that turns the colours of a part on the stage into those of the painting. A colour becomes base[light], and what it has besides
// the usual colour of the part, line[light], is added, times keep.
// Only how bright a point is gets livelier, never its hue: otherwise the light of the sky on a red car would turn green. And what is darker
// than usual keeps the hue of the painting down to black.
// most: further than this from the usual colour hardly anything is in the painting, so it isn't here either. In the red light of the stage
// the shaded side of a hand would glow like a coal.
function turn(stage, painted) {
  const sum = (list) => list.reduce((all, s) => all + s * s, 0) + 48;
  const more = Math.min(1.7, Math.max(0.6, Math.sqrt(sum(painted.spread) / sum(stage.spread))));
  const keep = Math.min(1, more);
  const [usual, wanted] = [stage, painted].map(({ mean }) => Math.max(1, light(...mean)));
  const steep = Math.min(2.5, Math.max(0.2, (more * (usual + FAINT)) / wanted));
  const [base, line] = [new Float32Array(768), new Float32Array(768)];
  for (let l = 0; l < 256; l += 1) {
    const there = ((l + FAINT) / (usual + FAINT)) ** steep;
    for (let c = 0; c < 3; c += 1) {
      base[l * 3 + c] = l < usual ? painted.mean[c] * there : painted.mean[c] + (l - usual) * more;
      line[l * 3 + c] = l < usual ? stage.mean[c] * (l / usual) : stage.mean[c] + (l - usual);
    }
  }
  return { base, line, keep, most: painted.hue === undefined ? ANY : painted.hue * 1.5 + 4, top: painted.top ?? WHITE };
}
const ANY = 1e4;
const WHITE = [255, 255, 255];
// Adds much of a colour after that to out. at: where the entries of its part begin in the tables. l: how bright it is, i: its place in the pixels.
const off = [0, 0, 0];
function turned(out, { base, line }, keep, most, at, picture, i, l, much) {
  // Between two entries of the table, or a soft sky gets steps.
  const f = l % 1;
  const n = at + (l | 0) * 3;
  let far = 0;
  if (keep) {
    for (let c = 0; c < 3; c += 1) {
      off[c] = (picture[i + c] - line[n + c] - (line[n + 3 + c] - line[n + c]) * f) * keep;
      far += off[c] * off[c];
    }
    far = Math.sqrt(far);
  }
  const k = !keep ? 0 : far > most ? (most + (far - most) * 0.15) / far : 1;
  for (let c = 0; c < 3; c += 1) out[c] += much * (base[n + c] + (base[n + 3 + c] - base[n + c]) * f + off[c] * k);
}

// ---------- One sky for the whole film ----------
// The picture model paints other clouds every time, and now and then a sun that nobody asked for. In a film that is a sky that boils. The sky
// of the stage stands still, so all pictures get that one, in the colours of the first painting.
const SKY = 0;
const GROUND = 3; // 1 to 3 are the ground, see flats in public/encounter/encounter.js
const MUCH = 0.03; // how much of a picture has to be sky before anything is learned from it
const bright = (px, i) => (px[i] * 54 + px[i + 1] * 183 + px[i + 2] * 19) / 256;
// From how bright a point of the stage's sky is to its colour in the painting: what is brightest there gets the brightest colour, and so on
// down to the darkest. Glaring light doesn't count, that would be the sun. null when hardly any sky is to be seen.
export function skyOf(stage, painted, flat, size) {
  const inner = innerParts(flat, size);
  const all = [];
  for (let i = 0; i < inner.length; i += 1) if (inner[i] === SKY) all.push(i * 3);
  if (all.length < inner.length * MUCH) return null;
  const calm = all.filter((i) => !(painted[i] > 235 && painted[i + 1] > 150));
  const from = Float32Array.from(all, (i) => bright(stage, i)).sort();
  const to = (calm.length > all.length / 2 ? calm : all).map((i) => [bright(painted, i), i]).sort((a, b) => a[0] - b[0]);
  // The first colours up to each one, added up, so that the mean of a stretch is a subtraction.
  const sums = new Float64Array((to.length + 1) * 3);
  to.forEach(([, i], n) => { for (let c = 0; c < 3; c += 1) sums[(n + 1) * 3 + c] = sums[n * 3 + c] + painted[i + c]; });
  const wide = Math.max(8, Math.round(to.length * 0.012));
  const raw = new Float32Array(768);
  let below = 0;
  for (let l = 0; l < 256; l += 1) {
    while (below < from.length && from[below] < l) below += 1;
    const n = Math.round((below / from.length) * (to.length - 1));
    const [a, b] = [Math.max(0, n - wide), Math.min(to.length, n + wide + 1)];
    for (let c = 0; c < 3; c += 1) raw[l * 3 + c] = (sums[b * 3 + c] - sums[a * 3 + c]) / (b - a);
  }
  // Without steps. What is darker or brighter than anything in this picture goes on in the same way.
  const least = Math.floor(from[0]);
  const most = Math.max(least, Math.floor(from[from.length - 1]));
  const base = new Float32Array(768);
  for (let l = 0; l < 256; l += 1) for (let c = 0; c < 3; c += 1) {
    let sum = 0;
    for (let k = -4; k <= 4; k += 1) sum += raw[Math.min(most, Math.max(least, l + k)) * 3 + c];
    base[l * 3 + c] = (sum / 9) * (l < least ? l / Math.max(1, least) : l > most ? Math.min(1.5, l / most) : 1);
  }
  return base;
}

// The ring of an eye is often painted smaller than it is on the stage, or a little beside it. What is nearly as light there as the white of the
// eye is the white, and says nothing about the colour of the ring: with it, blue eyes would be pale grey until the painted ones take over.
function withoutWhite(inner, { stage, painted, flat }) {
  const eyes = inner.map((p, i) => (flat[i * 3 + 2] <= EYES[1] ? p : 255));
  const [then, now] = [stage, painted].map((picture) => measure(picture, eyes).map((m) => (m ? { n: m.n, light: light(...m.mean) } : null)));
  const white = then.reduce((best, m, p) => (m && m.n >= ENOUGH / 4 && (best === null || m.light > then[best].light) ? p : best), null);
  if (white === null) return inner;
  const dark = then.map((m) => m && m.light < then[white].light / 2);
  const kept = eyes.map((p, i) => (p !== 255 && dark[p] && light(painted[i * 3], painted[i * 3 + 1], painted[i * 3 + 2]) > now[white].light * 0.6 ? 255 : p));
  const left = new Float64Array(256);
  for (const p of kept) left[p] += 1;
  return inner.map((p, i) => (eyes[i] !== 255 && left[p] >= FEW ? kept[i] : p)); // or there is hardly anything left to go by
}

// pairs: [{ frame, stage, flat, painted }], pixels of the same size. Gives for every part how it changes over time: [{ frame, ...turn }].
export function changesOf(pairs, size) {
  const seenIn = (enough, eyes = false) => {
    const seen = pairs.map(({ frame, stage, flat, painted }) => {
      const inner = eyes ? withoutWhite(innerParts(flat, size, 1, (blue) => blue >= EYES[0] && blue <= BROWS[1]), { stage, painted, flat }) : innerParts(flat, size);
      return { frame, stage: measure(stage, inner), painted: measure(painted, inner) };
    });
    return { seen, list: Array.from({ length: PARTS }, (_, p) => seen.filter((s) => (s.stage[p]?.n ?? 0) >= enough).map((s) => ({ frame: s.frame, ...turn(s.stage[p], s.painted[p]) }))) };
  };
  const { seen, list } = seenIn(ENOUGH);
  // The coloured ring of an eye is only a few points wide. Without a colour of its own it would be grey until somebody is painted.
  seenIn(FEW, true).list.forEach((changes, p) => { if (!list[p].length) list[p] = changes; });
  // The sky comes from the picture that shows most of it, and is the same from beginning to end.
  const open = pairs.map((p) => ({ p, n: seen.find((s) => s.frame === p.frame).stage[SKY]?.n ?? 0 })).sort((a, b) => b.n - a.n)[0];
  const sky = open?.n && skyOf(open.p.stage, open.p.painted, open.p.flat, size);
  const none = new Float32Array(768);
  if (sky) list[SKY] = [{ frame: 0, base: sky, line: none, keep: 0, most: ANY, top: WHITE }];
  // What no painting shows well enough changes like everything else does on average.
  const all = seen.flatMap((s) => s.stage.map((a, p) => (a && a.n >= ENOUGH ? { n: a.n, stage: a.mean, painted: s.painted[p].mean } : null)).filter(Boolean));
  const total = all.reduce((sum, a) => sum + a.n, 0) || 1;
  const usual = (which) => ({ mean: [0, 1, 2].map((c) => all.reduce((sum, a) => sum + a.n * a[which][c], 0) / total), spread: [0, 0, 0] });
  const other = all.length ? turn(usual('stage'), usual('painted')) : { base: none, line: none, keep: 1, most: ANY, top: WHITE };
  return list.map((changes) => (changes.length ? changes : [{ frame: 0, ...other }]));
}
// The tables for one picture of the film, between those of the paintings before and after it.
const emptyTable = () => ({ base: new Float32Array(PARTS * 768), line: new Float32Array(PARTS * 768), keep: new Float32Array(PARTS), most: new Float32Array(PARTS), top: new Float32Array(PARTS * 3) });
export function tableAt(changes, frame, table = emptyTable()) {
  changes.forEach((list, p) => {
    let i = 0;
    while (i < list.length - 1 && list[i + 1].frame <= frame) i += 1;
    const [a, b] = [list[i], list[Math.min(i + 1, list.length - 1)]];
    const k = b.frame > a.frame ? Math.min(1, Math.max(0, (frame - a.frame) / (b.frame - a.frame))) : 0;
    for (const name of ['keep', 'most']) table[name][p] = a[name] + (b[name] - a[name]) * k;
    for (const [name, many] of [['base', 768], ['line', 768], ['top', 3]]) for (let v = 0; v < many; v += 1) table[name][p * many + v] = a[name][v] + (b[name][v] - a[name][v]) * k;
  });
  return table;
}
export function recolour(picture, flat, table, width) {
  const { keep, most } = table;
  const made = new Uint8ClampedArray(picture.length);
  const height = picture.length / 3 / width;
  const ground = groundIn(flat, width, height);
  const out = [0, 0, 0];
  const add = (part, i, l, much) => turned(out, table, keep[part], most[part], part * 768, picture, i, l, much);
  for (let n = 0; n < picture.length / 3; n += 1) {
    const i = n * 3;
    const part = partOf(flat[i], flat[i + 1]);
    const l = Math.min(254.99, part === SKY ? calm(picture, flat, i, width, 1) : bright(picture, i));
    out.fill(0);
    if (part !== SKY && part <= GROUND) for (const [p, much] of ground(n)) add(p, i, l, much);
    else add(part, i, l, 1);
    for (let c = 0; c < 3; c += 1) made[i + c] = out[c];
  }
  return made;
}
// The ground of the stage is three parts: the path, the meadow and the hills. Grass hangs over the path and light doesn't end at a line, so
// their colours go over into each other. Gives for a point which of them count how much: [[part, 0 to 1], ...]
function groundIn(flat, width, height) {
  const [w, h] = [width >> 1, height >> 1]; // half as large is enough for something soft
  const here = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const k = (y * 2 * width + x * 2) * 3; here[y * w + x] = partOf(flat[k], flat[k + 1]); }
  const planes = Array.from({ length: GROUND }, (_, p) => (here.includes(p + 1) ? soften(Float32Array.from(here, (v) => (v === p + 1 ? 1 : 0)), w, h, Math.max(1, Math.round(width / 150))) : null));
  const parts = planes.flatMap((plane, p) => (plane ? [[p + 1, plane]] : []));
  const found = parts.map(([p]) => [p, 0]);
  return (n) => {
    const at = Math.min(h - 1, ((n / width) | 0) >> 1) * w + Math.min(w - 1, (n % width) >> 1);
    let all = 0;
    for (let p = 0; p < parts.length; p += 1) all += found[p][1] = parts[p][1][at];
    if (all > 0) for (const f of found) f[1] /= all;
    else for (const f of found) f[1] = f[0] === partOf(flat[n * 3], flat[n * 3 + 1]) ? 1 : 0;
    return found;
  };
}
// How bright the sky is around a point, i its place in the pixels. The stage lays a fine noise over its pictures, so that they have no steps,
// and that would be seen once its colours are livelier. Nothing but sky counts.
function calm(picture, flat, i, width, reach) {
  const row = width * 3;
  let [sum, n] = [0, 0];
  for (let y = -reach; y <= reach; y += 1) for (let x = -reach; x <= reach; x += 1) {
    const k = i + y * row + x * 3;
    if (k < 0 || k >= picture.length || partOf(flat[k], flat[k + 1]) !== SKY) continue;
    sum += bright(picture, k);
    n += 1;
  }
  return n ? sum / n : bright(picture, i);
}

// ---------- One picture like the other ----------
const SMALL = { width: 360, height: 640 }; // large enough to know how a part looks on the whole
const [LEAST, MOST] = [0.68, 1.45]; // more than this isn't another light any more, but another thing
const SURE = 2600; // points of a part that are needed to go by it: a last bit of the path in the shadow under a car says little about a path
const PLENTY = 12000; // more points than this say nothing new
const SOFT = 3; // points over which one part goes over into the next, because the painting lies a point or two beside the stage
const TINT = 40; // more than this isn't another light either

// How each part of a picture has to change so that it looks the same in all of them: { times: [r, g, b], plus: [r, g, b], usual }.
// all: one entry for each picture, { stage, painted }, measured parts, see measure. They meet in the middle, so that no single painting has
// to change much. The stage tells how much of a difference is only because the thing is further away or in the shadow now. All of a part gets
// brighter or darker by the same factor, and what is left of the difference in colour is added: multiplied, a little more blue in a red door
// would turn the pale dust on it violet.
function gainsFor(now, all) {
  const gains = Array(PARTS).fill(null);
  const sum = { n: 0, light: 0, log: [0, 0, 0] };
  for (let p = 0; p < PARTS; p += 1) {
    const mine = now.stage[p];
    if (!mine || mine.n < ENOUGH) continue;
    const showing = all.filter((b) => (b.stage[p]?.n ?? 0) >= ENOUGH);
    const others = showing.reduce((n, b) => n + (b === now ? 0 : b.stage[p].n), 0);
    if (!others) continue;
    const l = light(...mine.mean);
    const wanted = [0, 0, 0];
    let weight = 0;
    for (const b of showing) {
      const table = turn(b.stage[p], b.painted[p]);
      const much = Math.min(PLENTY, b.stage[p].n);
      weight += much;
      const like = [0, 0, 0];
      turned(like, table, table.keep, table.most, 0, mine.mean, 0, Math.min(254.99, l), 1);
      for (let c = 0; c < 3; c += 1) wanted[c] += Math.max(0, like[c]) * much;
    }
    const is = now.painted[p].mean;
    // What is small here is small in the film too, so only how much the others show of it counts.
    const sure = Math.min(1, others / Math.min(SURE, mine.n));
    const goal = wanted.map((w, c) => is[c] + (w / weight - is[c]) * sure);
    const [usual, aim] = [is, goal].map((m) => light(...m));
    const more = Math.min(MOST, Math.max(LEAST, (aim + FAINT) / (usual + FAINT)));
    gains[p] = { times: [more, more, more], plus: goal.map((w, c) => Math.min(TINT, Math.max(-TINT, w - is[c] * more))), usual: Math.max(1, usual) };
    sum.n += mine.n * sure;
    sum.light += Math.log(more) * mine.n * sure;
    for (let c = 0; c < 3; c += 1) sum.log[c] += Math.log(Math.min(MOST, Math.max(LEAST, (goal[c] + FAINT) / (is[c] + FAINT)))) * mine.n * sure;
  }
  // What none of them shows gets brighter or darker as everything else does, or the hand would stay in another evening than the grass behind
  // it. But it keeps nearly all of its own colour: a car that was painted too orange says little about skin.
  const rest = { times: sum.n ? sum.log.map((v) => Math.exp((sum.light + (v - sum.light) * 0.25) / sum.n)) : [1, 1, 1], plus: [0, 0, 0] };
  return gains.map((g, p) => g ?? { ...rest, usual: Math.max(1, now.painted[p]?.n ? light(...now.painted[p].mean) : 128) });
}
// A colour after that. What is darker than usual gets less of what is added, so that black stays black. And where the sun already lies on it,
// it isn't made as much brighter as everywhere else, or the edge of a blue cap would turn white.
const SUNNY = 1.4;
const changedTo = (v, c, l, g) => {
  const more = g.times[c];
  return v * (more > 1 && l > g.usual * SUNNY ? 1 + (more - 1) * ((g.usual * SUNNY) / l) ** 2 : more) + g.plus[c] * Math.min(1, l / g.usual);
};
// What gets too bright by that comes close to white, but doesn't become white all over.
const BRIGHT = 205;
const belowWhite = (v, was) => {
  const from = Math.max(BRIGHT, was);
  return v <= from ? v : from + (255 - from) * (1 - Math.exp((from - v) / (255.01 - from)));
};
// Soft on the way from one part to the next: a moving average, twice in each direction.
function soften(plane, width, height, radius) {
  const other = new Float32Array(plane.length);
  const pass = (from, to, count, long, next, step) => {
    for (let i = 0; i < count; i += 1) {
      const at = (k) => i * next + Math.min(long - 1, Math.max(0, k)) * step;
      let sum = 0;
      for (let k = -radius; k <= radius; k += 1) sum += from[at(k)];
      for (let k = 0; k < long; k += 1) {
        to[at(k)] = sum / (2 * radius + 1);
        sum += from[at(k + radius + 1)] - from[at(k - radius)];
      }
    }
  };
  for (let n = 0; n < 2; n += 1) {
    pass(plane, other, height, width, width, 1);
    pass(other, plane, width, height, 1, width);
  }
  return plane;
}
// Where the sky can be exchanged, from 0 to 1. Not close to a thing or to somebody, because a cap or a hand is painted a little larger than it
// is on the stage here and there.
function openSky(part, width, height) {
  const [ground, things] = [(p) => p !== SKY && p <= GROUND, (p) => p > GROUND].map((is, i) => soften(Float32Array.from(part, (p) => (is(p) ? 1 : 0)), width, height, i ? Math.round(width / 60) : 2));
  return Float32Array.from(part, (p, i) => (p === SKY ? Math.max(0, 1 - ground[i] * 2.2) * Math.max(0, 1 - things[i] * 6) : 0));
}
// Now and then the picture model paints the pane of a windscreen as a white board, although the stage leaves the pane out for it. Then what is
// behind it is taken from the stage, in the colours of this painting: boardIn gives the table for that, or null when the pane is clear.
const BOARD = 45; // so much brighter than what is behind it, from 0 to 255
const tableOf = (picture, size) => tableAt(changesOf([{ frame: 0, ...picture }], size), 0);
function boardIn({ stage, painted, flat }, size) {
  let [n, more] = [0, 0];
  for (let i = 2; i < flat.length; i += 3) if (flat[i] >= GLASS) n += 1;
  if (n < 40) return null;
  const table = tableOf({ stage, painted, flat }, size);
  const like = recolour(stage, flat, table, size.width);
  for (let i = 0; i < flat.length; i += 3) if (flat[i + 2] >= GLASS) more += bright(painted, i) - bright(like, i);
  return more / n > BOARD ? table : null;
}
// The stage in the colours of a painting, and softly, because the stage lays a fine noise over its pictures, and its colours get livelier here.
function likeIt(stage, flat, table, { width, height }) {
  const calmer = new Uint8ClampedArray(stage.length);
  for (let c = 0; c < 3; c += 1) soften(Float32Array.from({ length: width * height }, (_, i) => stage[i * 3 + c]), width, height, 1).forEach((v, i) => { calmer[i * 3 + c] = v; });
  return recolour(calmer, flat, table, width);
}
function seeThrough(painted, stage, flat, table, { width, height }) {
  const like = likeIt(stage, flat, table, { width, height });
  const glass = Float32Array.from({ length: width * height }, (_, i) => (flat[i * 3 + 2] >= GLASS ? 1 : 0));
  const far = farFrom(glass, width, height);
  // The board may reach a little over the frame around it.
  const much = soften(glass.map((v, i) => (v || (far[i] < width / 140 && bright(painted, i * 3) - bright(like, i * 3) > BOARD / 3) ? 1 : 0)), width, height, 1);
  for (let i = 0; i < much.length; i += 1) if (much[i]) for (let c = 0; c < 3; c += 1) painted[i * 3 + c] += (like[i * 3 + c] - painted[i * 3 + c]) * Math.min(1, much[i] * 1.6);
}
// pictures: [{ frame, stage, painted, target }]. All get the same sky, the one of the first picture that shows one. frame: which picture of the
// flat film shows its parts. target: where the matched one goes, or null when nobody needs it.
// Returns how much each of them had to change, besides the sky.
export async function match({ flat, pictures, width, height }) {
  const read = (file, size, flags) => single(['-i', file, '-vf', `scale=${size.width}:${size.height}:flags=${flags}+${EXACTLY}`, '-frames:v', '1']);
  const frames = [...new Set(pictures.map((p) => p.frame))].sort((a, b) => a - b);
  const [small, large] = await Promise.all([SMALL, { width, height }].map((size) => some(flat, frames, size, 'neighbor')));
  const partsOf = (all, frame, size) => { const bytes = size.width * size.height * 3; const i = frames.indexOf(frame); return all.subarray(i * bytes, (i + 1) * bytes); };
  let sky = null;
  const all = [];
  for (const p of pictures) {
    const flatSmall = partsOf(small, p.frame, SMALL);
    const inner = innerParts(flatSmall, SMALL);
    const [stage, painted] = await Promise.all([read(p.stage, SMALL, 'area'), read(p.painted, SMALL, 'area')]);
    all.push({ stage: measure(stage, inner), painted: measure(painted, inner), board: boardIn({ stage, painted, flat: flatSmall }, SMALL), table: () => tableOf({ stage, painted, flat: flatSmall }, SMALL) });
    sky ??= skyOf(stage, painted, flatSmall, SMALL);
  }
  const changed = [];
  for (const [n, p] of pictures.entries()) {
    const gains = gainsFor(all[n], all);
    changed.push(Math.max(...all[n].stage.map((m, i) => {
      if (!(m?.n >= ENOUGH)) return 0;
      const { mean } = all[n].painted[i];
      return Math.max(...mean.map((v, c) => Math.abs(Math.log((changedTo(v, c, light(...mean), gains[i]) + FAINT) / (v + FAINT)))));
    })));
    if (!p.target) continue;
    const [full, rough] = await Promise.all([p.painted, p.stage].map((file) => read(file, { width, height }, 'bicubic')));
    const flatNow = partsOf(large, p.frame, { width, height });
    if (all[n].board) seeThrough(full, rough, flatNow, all[n].board, { width, height });
    const part = Uint8Array.from({ length: width * height }, (_, i) => partOf(flatNow[i * 3], flatNow[i * 3 + 1]));
    settle(full, { stage: rough, flat: flatNow, width, height, part, faces: FACES, range: { eyes: EYES, brows: BROWS }, like: () => likeIt(rough, flatNow, all[n].table(), { width, height }) });
    const ground = groundIn(flatNow, width, height);
    const plane = (of) => soften(Float32Array.from(part, (n_, i) => (n_ !== SKY && n_ <= GROUND ? ground(i).reduce((sum, [k, much]) => sum + of(gains[k]) * much, 0) : of(gains[n_]))), width, height, SOFT);
    const [times, plus, usual] = [[0, 1, 2].map((c) => plane((g) => g.times[c])), [0, 1, 2].map((c) => plane((g) => g.plus[c])), plane((g) => g.usual)];
    const open = sky && openSky(part, width, height);
    const made = new Uint8ClampedArray(full.length);
    const here = { times: [1, 1, 1], plus: [0, 0, 0], usual: 1 };
    for (let i = 0; i < part.length; i += 1) {
      const at = i * 3;
      const shine = bright(full, at);
      for (let c = 0; c < 3; c += 1) [here.times[c], here.plus[c]] = [times[c][i], plus[c][i]];
      here.usual = usual[i];
      const k = open ? open[i] : 0;
      const l = k ? Math.min(254.99, calm(rough, flatNow, at, width, 2)) : 0;
      const s = (l | 0) * 3;
      for (let c = 0; c < 3; c += 1) {
        const mine = belowWhite(changedTo(full[at + c], c, shine, here), full[at + c]);
        made[at + c] = k ? mine * (1 - k) + (sky[s + c] + (sky[s + 3 + c] - sky[s + c]) * (l % 1)) * k : mine;
      }
    }
    await save(made, p.target, width, height);
  }
  return changed;
}

// The pictures of a film, one after the other, as pixels.
async function* pictures(film, filter, bytes) {
  const child = spawn(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-i', film, '-vf', filter, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { stdio: ['ignore', 'pipe', 'ignore'] });
  child.on('error', () => {}); // whoever reads this then gets fewer pictures than there should be
  const chunks = child.stdout[Symbol.asyncIterator]();
  try {
    let parts = [];
    let have = 0;
    for (;;) {
      const { value: chunk, done } = await inTime(chunks.next(), child);
      if (done) break;
      parts.push(chunk);
      have += chunk.length;
      if (have < bytes) continue;
      let all = Buffer.concat(parts);
      while (all.length >= bytes) { yield all.subarray(0, bytes); all = all.subarray(bytes); }
      parts = [all];
      have = all.length;
    }
  } finally {
    child.kill('SIGKILL');
  }
}

// ---------- What the paintings have more than the stage ----------
// The colours alone don't bring the light on the grass, the wool of the cap and the folds of a face into the rough film. So the page lays
// what is left of each painting onto the stage itself, see public/encounter/paint.js. This makes the pictures for it, eight times as wide:
// what has to be added, as 128 + half of it; how much this painting is to be trusted at a place; the first one again for the ground, but
// soft and also behind the things that stand on it; the first one again for the things, but clean up to their edges; that one as if the viewer
// had no hands and legs; of these only the fine folds and pores; of somebody only what is fine on him; and only what is soft on him, which
// goes on behind everything that stands in front of him.
const NOTHING = 128;
const WIDE = 8;
// A point at the edge of two parts is a mixture of both, and neither the colours nor the painting of one of them are right for it. That
// leaves a thin dark line around everything, so these points take what is around them.
export function tidy(picture, flat, width) {
  const many = flat.length / 3;
  const same = (i, j) => flat[i * 3] === flat[j * 3] && flat[i * 3 + 1] === flat[j * 3 + 1];
  const edges = [];
  for (let i = width + 1; i < many - width - 1; i += 1) if (!same(i, i + 1) || !same(i, i - 1) || !same(i, i + width) || !same(i, i - width)) edges.push(i);
  const is = new Uint8Array(many);
  for (const i of edges) is[i] = 1;
  const soft = new Uint8ClampedArray(edges.length * 3);
  const around = [[-width - 1, 1], [-width, 2], [-width + 1, 1], [-1, 2], [1, 2], [width - 1, 1], [width, 2], [width + 1, 1]];
  for (const [n, i] of edges.entries()) for (let c = 0; c < 3; c += 1) {
    let [sum, all] = [picture[i * 3 + c], 1];
    for (const [d, k] of around) { const w = is[i + d] ? k * 0.25 : k; sum += picture[(i + d) * 3 + c] * w; all += w; }
    soft[n * 3 + c] = sum / all;
  }
  for (const [n, i] of edges.entries()) for (let c = 0; c < 3; c += 1) picture[i * 3 + c] = soft[n * 3 + c];
  return picture;
}
// The sun of the stage is harsher than a painted one, and where it grazes a cheek, the skin becomes white. So nobody gets brighter than his
// painted skin is where the evening light falls onto it, and what would be white takes the gold of that.
export function golden(picture, flat, { top }, width) {
  const whose = (i) => { const p = partOf(flat[i * 3], flat[i * 3 + 1]); return p >= FACES[0] && p <= VIEWER[1] ? p : 0; };
  const many = flat.length / 3;
  // The light at the edge of a painted cheek may lie on the ear of the stage, so what is beside a point counts too.
  const beside = [1, 2].flatMap((k) => { const d = Math.max(1, Math.round((k * width) / 190)); return [d, -d, d * width, -d * width]; });
  for (let i = 0; i < many; i += 1) {
    const part = whose(i);
    if (!part || flat[i * 3 + 2] >= EYES[0] / 2) continue;
    for (let c = 0; c < 3; c += 1) {
      let most = top[part * 3 + c];
      if (picture[i * 3 + c] <= most) continue;
      for (const d of beside) if (i + d >= 0 && i + d < many) most = Math.max(most, top[whose(i + d) * 3 + c] * (whose(i + d) ? 1 : 0));
      const over = picture[i * 3 + c] - most;
      if (over > 0) picture[i * 3 + c] = most + GLOW * (1 - Math.exp(-over / GLOW));
    }
  }
  return picture;
}
const GLOW = 8; // from 0 to 255, so that it doesn't end in a flat patch
// Close to the edge of a part a painting may already show its neighbour, or a dark outline. There every part goes on as it is further inside,
// and what is too narrow for that as it is along its middle. bad: points that never count, wherever they are.
function filled(planes, part, bad, width, height) {
  const all = planes.map((p) => Float32Array.from(p));
  const deep = farFrom(Uint8Array.from(part, (p, i) => (part[i - 1] !== p || part[i + 1] !== p || part[i - width] !== p || part[i + width] !== p ? 1 : 0)), width, height);
  const enough = Math.max(MARGIN, width / 144);
  const beside = (i) => [i - 1, i + 1, i - width, i + width, i - width - 1, i - width + 1, i + width - 1, i + width + 1];
  const known = new Uint8Array(part.length);
  let open = [];
  for (let i = width; i < part.length - width; i += 1) {
    if (part[i] <= GROUND) continue;
    if (!bad[i] && deep[i] >= enough) known[i] = 1;
    else open.push(i);
  }
  const grow = (rounds) => {
    for (let round = 0; round < rounds && open.length; round += 1) {
      const now = [];
      const later = [];
      for (const i of open) {
        const from = beside(i).filter((j) => known[j] && part[j] === part[i]);
        if (!from.length) later.push(i);
        else now.push([i, all.map((p) => from.reduce((sum, j) => sum + p[j], 0) / from.length)]);
      }
      if (!now.length) return;
      for (const [i, value] of now) { value.forEach((v, c) => { all[c][i] = v; }); known[i] = 1; }
      open = later;
    }
  };
  grow(2 * enough);
  const middle = open.filter((i) => !bad[i] && !beside(i).some((j) => part[j] === part[i] && deep[j] > deep[i]));
  for (const i of middle) known[i] = 1;
  open = open.filter((i) => !known[i]);
  grow(24);
  open = open.filter((i) => bad[i]);
  grow(Infinity);
  for (const i of open) for (const p of all) p[i] = 0; // nothing of this part is known
  return all;
}
// How far every point is from the nearest one that is in here.
function farFrom(here, width, height) {
  const far = Float32Array.from(here, (v) => (v ? 0 : 1e6));
  const look = (i, j, step) => { if (far[j] + step < far[i]) far[i] = far[j] + step; };
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const i = y * width + x;
    if (x) look(i, i - 1, 1);
    if (y) look(i, i - width, 1);
    if (x && y) look(i, i - width - 1, 1.41);
    if (x < width - 1 && y) look(i, i - width + 1, 1.41);
  }
  for (let y = height - 1; y >= 0; y -= 1) for (let x = width - 1; x >= 0; x -= 1) {
    const i = y * width + x;
    if (x < width - 1) look(i, i + 1, 1);
    if (y < height - 1) look(i, i + width, 1);
    if (x < width - 1 && y < height - 1) look(i, i + width + 1, 1.41);
    if (x && y < height - 1) look(i, i + width - 1, 1.41);
  }
  return far;
}
// Whose part it is, by the numbers in public/encounter/encounter.js, and how far around it the others are doubted, for a picture 720 wide:
// what is painted never covers exactly the same as on the stage.
const OWNERS = [[4, 19, 20], [20, 47, 20], [56, 62, 20]];
const FACES = [20, 47]; // somebody's own parts, from the skin to the cap
const GRASS = 0.25;
const FOLD = 20; // so much darker or lighter than what is around it is a fold in a hand or a rib of a cap at most, from 0 to 255
const ANOTHER = 1.25; // about three and a half times as much red beside the blue, or as little, is never only the light
const HAIR = 48; // and so far away from the colour of somebody's hair something on his brow is hair at most
const VIEWER = [48, 55]; // the viewer's own hands, sleeves, legs and shoes
// The painter never draws a thing exactly where the stage has it. So a bobble that was painted a little to the side leaves a piece of the hill
// where the stage has its bobble, and it would travel along on it. Such a point looks like what is beside the thing, and not like the thing.
function strays({ part, wanted, made, width, height }, owners = [...OWNERS, VIEWER], reach = Math.max(2, Math.round(width / 60))) {
  const many = width * height;
  const found = new Float32Array(many);
  for (const [first, last] of owners) {
    const is = (i) => part[i] >= first && part[i] <= last;
    const beside = Float32Array.from({ length: many }, (_, i) => (is(i) ? 0 : 1));
    if (!beside.includes(0)) continue;
    const share = soften(Float32Array.from(beside), width, height, reach);
    const outer = [0, 1, 2].map((c) => soften(beside.map((v, i) => v * wanted[i * 3 + c]), width, height, reach));
    for (let i = 0; i < many; i += 1) {
      if (!is(i) || share[i] < 0.02) continue;
      let [own, other, between] = [0, 0, 0];
      for (let c = 0; c < 3; c += 1) {
        const [there, here] = [outer[c][i] / share[i], made[i * 3 + c]];
        own += (wanted[i * 3 + c] - here) ** 2;
        other += (wanted[i * 3 + c] - there) ** 2;
        between += (here - there) ** 2;
      }
      if (between > 40 ** 2 && other < own / 3) found[i] = 1;
    }
  }
  return soften(found, width, height, 1).map((v) => (v > 0.1 ? 1 : 0));
}

// Light makes a head brighter or darker, and a little warmer or colder. Where there is far less red beside the blue, or far more, something else
// was painted there: the cap on the tips of the hair, for example. When somebody is far away that can be all of them. It always begins where one
// part of his head ends and the next one begins, so a badge in the middle of a cap stays. And so does the pattern of a shirt, which is never the
// one that the stage draws.
function misplaced({ part, flat, wanted, made, width, height }) {
  const many = width * height;
  const warm = (px, i) => Math.log((px[i * 3] + 12) / (px[i * 3 + 2] + 12));
  const head = Uint8Array.from(part, (p, i) => (p >= FACES[0] && p <= FACES[1] && flat[i * 3 + 2] >= HEAD[0] && flat[i * 3 + 2] <= MOUTH[1] ? p : 0));
  const other = Uint8Array.from(head, (p, i) => (p && flat[i * 3 + 2] <= HEAD[1] && Math.abs(warm(wanted, i) - warm(made, i)) > ANOTHER ? 1 : 0));
  const step = Math.max(2, Math.round(width / 144));
  const found = new Float32Array(many);
  const next = [];
  const add = (i) => { if (!found[i]) { found[i] = 1; next.push(i); } };
  for (let i = step * width; i < many - step * width; i += 1) if (other[i] && [i - step, i + step, i - step * width, i + step * width].some((j) => head[j] && head[j] !== head[i])) add(i);
  while (next.length) {
    const i = next.pop();
    for (const j of [i - 1, i + 1, i - width, i + width]) if (other[j] && head[j] === head[i]) add(j);
  }
  return soften(found, width, height, 1).map((v) => (v > 0.4 ? 1 : 0));
}

async function leftOver({ stage, painted, flat, table, target, width, height }) {
  const size = { width, height };
  const [rough, wanted] = await Promise.all([stage, painted].map((file) => single(['-i', file, '-vf', `scale=${width}:${height}:flags=bicubic+${EXACTLY}`, '-frames:v', '1'])));
  const made = recolour(rough, flat, table, width);
  const many = width * height;
  const part = Uint8Array.from({ length: many }, (_, i) => partOf(flat[i * 3], flat[i * 3 + 1]));
  const land = (i) => part[i] !== SKY && part[i] <= GROUND;
  const isIn = ([first, last]) => Float32Array.from(part, (p) => (p >= first && p <= last ? 1 : 0));
  const more = [0, 1, 2].map((c) => Float32Array.from({ length: many }, (_, i) => wanted[i * 3 + c] - made[i * 3 + c]));

  const inner = innerParts(flat, size);
  const stray = strays({ part, wanted, made, width, height });
  misplaced({ part, flat, wanted, made, width, height }).forEach((v, i) => { if (v) stray[i] = 1; });
  stray.forEach((v, i) => { if (v) inner[i] = 255; });
  const sure = soften(Float32Array.from(inner, (p) => (p === 255 ? 0 : 1)), width, height, 2);
  // Grass moves in the wind, so the painted blades of a meadow only fit in their very moment. The path lies still.
  // open: the same without the edges of the parts themselves, for the pictures that are clean up to these.
  const open = new Float32Array(many);
  for (let i = 0; i < many; i += 1) {
    open[i] = (land(i) ? (part[i] === 1 ? 1 : GRASS) : 1) * (flat[i * 3 + 2] < GLASS ? 1 : 0.1);
    sure[i] = land(i) ? open[i] : open[i] * Math.max(0, sure[i] * 1.6 - 0.6);
  }
  for (const [first, last, reach] of OWNERS) {
    const here = isIn([first, last]);
    if (!here.includes(1)) continue;
    const far = farFrom(here, width, height);
    const [from, on] = [6, reach].map((v) => (v * width) / 720);
    for (let i = 0; i < many; i += 1) {
      if (here[i]) continue;
      const k = Math.min(1, Math.max(0, (far[i] - from) / ((land(i) ? Math.max(on, width / 30) : on) - from))) ** 1.6;
      sure[i] *= k;
      open[i] *= k;
    }
  }
  // What is seen of a kind, spread softly over where it isn't seen: closest first, and from further away only where nothing is close.
  const spread = (here, reaches, fits = () => 1) => {
    const [sums, over] = [[0, 1, 2].map(() => new Float32Array(many)), new Float32Array(many)];
    if (!here.some((v) => v > 0)) return null;
    for (const [reach, trust] of reaches) {
      const weight = soften(Float32Array.from(here), width, height, Math.max(1, Math.round(width / reach)));
      const planes = more.map((plane) => soften(plane.map((v, i) => v * here[i]), width, height, Math.max(1, Math.round(width / reach))));
      for (let i = 0; i < many; i += 1) {
        const k = fits(i) * trust;
        over[i] += k * weight[i];
        for (let c = 0; c < 3; c += 1) sums[c][i] += k * planes[c][i];
      }
    }
    return { sums, over };
  };
  // What is seen of a thing, stretched like a skin over where it isn't seen: at the edge as it is there, and smooth in between. Worked out
  // for blocks of a few points, because it has no edges of its own.
  const stretch = (here, planes = more) => {
    const k = Math.max(2, Math.round(width / 180));
    const [w, h] = [Math.ceil(width / k), Math.ceil(height / k)];
    const [grid, known] = [[0, 1, 2].map(() => new Float32Array(w * h)), new Float32Array(w * h)];
    for (let i = 0; i < many; i += 1) {
      if (!(here[i] > 0)) continue;
      const j = Math.floor(Math.floor(i / width) / k) * w + Math.floor((i % width) / k);
      known[j] += here[i];
      for (let c = 0; c < 3; c += 1) grid[c][j] += planes[c][i] * here[i];
    }
    let open = [];
    for (let j = 0; j < w * h; j += 1) if (known[j] > 0) for (const plane of grid) plane[j] /= known[j]; else open.push(j);
    if (open.length === w * h) return null;
    const beside = (j) => [j % w ? j - 1 : j, j % w < w - 1 ? j + 1 : j, j >= w ? j - w : j, j < w * (h - 1) ? j + w : j];
    const empty = open.map((j) => [j, beside(j)]);
    while (open.length) {
      const [now, later] = [[], []];
      for (const j of open) {
        const from = beside(j).filter((n) => known[n]);
        if (from.length) now.push([j, grid.map((plane) => from.reduce((sum, n) => sum + plane[n], 0) / from.length)]);
        else later.push(j);
      }
      for (const [j, value] of now) { value.forEach((v, c) => { grid[c][j] = v; }); known[j] = 1; }
      open = later;
    }
    for (let round = 0; round < 150; round += 1) for (const [j, [a, b, c, d]] of empty) for (const plane of grid) plane[j] += 1.8 * ((plane[a] + plane[b] + plane[c] + plane[d]) / 4 - plane[j]);
    const full = [0, 1, 2].map(() => new Float32Array(many));
    for (let y = 0; y < height; y += 1) {
      const v = Math.min(h - 1, Math.max(0, (y + 0.5) / k - 0.5));
      const [y0, fy] = [Math.min(h - 2, Math.floor(v)), v - Math.min(h - 2, Math.floor(v))];
      for (let x = 0; x < width; x += 1) {
        const u = Math.min(w - 1, Math.max(0, (x + 0.5) / k - 0.5));
        const [x0, fx] = [Math.min(w - 2, Math.floor(u)), u - Math.min(w - 2, Math.floor(u))];
        const j = y0 * w + x0;
        for (let c = 0; c < 3; c += 1) full[c][y * width + x] = (grid[c][j] * (1 - fx) + grid[c][j + 1] * fx) * (1 - fy) + (grid[c][j + w] * (1 - fx) + grid[c][j + w + 1] * fx) * fy;
      }
    }
    return full;
  };
  const eased = (v, from, to) => { const u = Math.min(1, Math.max(0, (v - from) / (to - from))); return u * u * (3 - 2 * u); };
  const kindsWhere = (is) => { const kinds = new Set(); for (let i = 0; i < many; i += 1) if (part[i] > GROUND && is(i)) kinds.add(part[i]); return kinds; };

  // How close the viewer's own body is, from 0 to 1. What is behind it can't be known, and beside it the painting has its outline.
  const body = isIn(VIEWER);
  const near = new Float32Array(many);
  if (body.includes(1)) {
    const far = farFrom(body, width, height);
    const [from, to, shadow, end] = [9, 26, 150, 200].map((v) => (v * width) / 720);
    // A sleeve is painted wider than it is on the stage now and then. What looks like it beside it, and not like what is there, is a bit of it.
    const beside = (it) => strays({ part: Uint8Array.from(it, (v) => (v ? 0 : 1)), wanted, made, width, height }, [[1, 1]], Math.round(width / 30));
    const bits = beside(body);
    const wide = soften(beside(body.map((v, i) => v || bits[i])).map((v, i) => v || bits[i]), width, height, 2);
    for (let i = 0; i < many; i += 1) near[i] = Math.max(1 - eased(far[i], from, to), Math.min(1, wide[i] * 3));
    // The painter lets a hand throw a shadow onto the door beside it. It would stay there when the hand is gone, so what is darker close to
    // the hand than everywhere else on the same thing gets as bright as there.
    for (const kind of kindsWhere((i) => !body[i] && far[i] < end)) {
      const usual = stretch(Float32Array.from({ length: many }, (_, i) => (part[i] === kind && far[i] > shadow && sure[i] > 0.3 ? 1 : 0)));
      if (!usual) continue;
      const darker = soften(Float32Array.from({ length: many }, (_, i) => (part[i] === kind ? [54, 183, 19].reduce((sum, k, c) => sum + (k * (usual[c][i] - more[c][i])) / 256, 0) : 0)), width, height, 2);
      for (let i = 0; i < many; i += 1) {
        if (part[i] !== kind || far[i] >= end) continue;
        const k = eased(darker[i], 1.5, 6) * (1 - eased(far[i], shadow, end));
        if (k) for (let c = 0; c < 3; c += 1) more[c][i] += (usual[c][i] - more[c][i]) * k;
      }
    }
  }

  // The path for itself, and meadow and hills together. Beside them it goes on as it is at their edge.
  const soft = [0, 1, 2].map(() => new Float32Array(many));
  const over = new Float32Array(many);
  for (const kinds of [[1], [2, 3]]) {
    const own = (i) => kinds.includes(part[i]);
    const it = spread(Float32Array.from({ length: many }, (_, i) => (own(i) && sure[i] > (part[i] === 1 ? 0.5 : GRASS / 2) && near[i] < 0.5 ? 1 : 0)), [[60, 1], [9, 0.02]], (i) => (land(i) && !own(i) ? 0 : 1));
    if (!it) continue;
    for (let i = 0; i < many; i += 1) { over[i] += it.over[i]; for (let c = 0; c < 3; c += 1) soft[c][i] += it.sums[c][i]; }
  }
  const clean = filled(more, part, stray.map((v, i) => (v || flat[i * 3 + 2] >= GLASS ? 1 : 0)), width, height);
  // What moves in a face by itself. Brows are always those of the stage, with the hair of the painted ones up to their edges, and a little
  // over them. Where a painted brow is narrower or higher, there is skin on them, or an eye, and that doesn't count.
  const inFace = ([from, to]) => Float32Array.from(part, (p, i) => (p >= FACES[0] && p <= FACES[1] && flat[i * 3 + 2] >= from && flat[i * 3 + 2] <= to ? 1 : 0));
  const [brow, toBrow, toEye] = [inFace(BROWS), ...[BROWS, EYES].map((range) => farFrom(inFace(range), width, height))];
  const number = part[brow.indexOf(1)] ?? 0;
  const hair = Uint8Array.from(toBrow, (far) => (far < 3 ? number : 0));
  const skinned = strays({ part: hair.map((p, i) => (brow[i] ? p : 0)), wanted, made, width, height }, [FACES]).map((v, i) => (v || !brow[i] || more.some((plane) => Math.abs(plane[i]) > HAIR) ? 1 : 0));
  const evenly = (planes, here, radius) => { // each point as those around it that belong to the same
    const share = soften(Float32Array.from(here, (v) => (v ? 1 : 0)), width, height, radius);
    return planes.map((plane) => soften(plane.map((v, i) => (here[i] ? v : 0)), width, height, radius).map((v, i) => (here[i] ? v / share[i] : 0)));
  };
  const brows = evenly(filled(more.map((plane) => plane.map((v, i) => (skinned[i] ? 0 : v))), hair, skinned, width, height), hair, Math.round(width / 144));
  // Painted eyes and lips never have exactly the same outline as those of the stage. When they move, the skin around them has to be plain,
  // so it goes on there as it is further away: around the mouth and the brows always, around the eyes in the picture without the viewer.
  // Behind them is the same skin, for when they leave it free.
  const plain = clean.map((plane) => Float32Array.from(plane));
  const [close, away, free, clear] = [10, 18, 3, 10].map((v) => (v * width) / 720); // from a brow, and from an eye
  for (const [range, places] of [[MOUTH, [clean, plain]], [[EYES[0], BROWS[1]], [plain]]]) {
    const it = inFace(range);
    const count = it.reduce((sum, v) => sum + v, 0);
    if (!count) continue;
    const far = farFrom(it, width, height);
    const eyes = range !== MOUTH;
    let [most, behind] = [0, []];
    for (const kind of kindsWhere((i) => part[i] >= FACES[0] && part[i] <= FACES[1] && !it[i] && far[i] < 2)) {
      // Seen from the side an eye is small on the stage, and the painted one goes on far beside it. So there the size of the face counts too.
      const face = eyes ? Math.sqrt(part.reduce((sum, p) => sum + (p === kind), 0)) : 0;
      const reach = Math.max(Math.sqrt(count) * 0.3 + 3, face * 0.2);
      const skin = stretch(Float32Array.from({ length: many }, (_, i) => (part[i] === kind && !it[i] && far[i] > reach && sure[i] > 0.3 ? 1 : 0)));
      if (!skin) continue;
      const beside = eyes && stretch(Float32Array.from({ length: many }, (_, i) => (part[i] === kind && !it[i] && toBrow[i] > away && toEye[i] > clear && sure[i] > 0.3 ? 1 : 0)));
      let touches = 0;
      for (let i = 0; i < many; i += 1) {
        if (part[i] !== kind || it[i] || far[i] >= reach * 1.5) continue;
        if (far[i] < 2) touches += 1;
        const k = 1 - eased(far[i], reach, reach * 1.5);
        for (const planes of places) for (let c = 0; c < 3; c += 1) planes[c][i] += (skin[c][i] - planes[c][i]) * k;
        const b = beside ? (1 - eased(toBrow[i], close, away)) * eased(toEye[i], free, clear) : 0;
        if (b) for (let c = 0; c < 3; c += 1) clean[c][i] += (beside[c][i] - clean[c][i]) * b;
      }
      if (touches > most) [most, behind] = [touches, [[plain, skin], [clean, beside || skin]]];
    }
    for (const [planes, own] of behind) for (let i = 0; i < many; i += 1) if (it[i]) for (let c = 0; c < 3; c += 1) planes[c][i] = own[c][i];
  }
  // Without the viewer: what is behind a hand goes on as it is around it.
  const around = near.some((v) => v > 0) && stretch(Float32Array.from({ length: many }, (_, i) => (part[i] > GROUND && near[i] < 0.02 ? Math.max(0.02, sure[i]) : 0)));
  const whole = plain.map((plane, c) => plane.map((v, i) => { const own = part[i] !== SKY ? v : 0; return around && near[i] > 0 ? own + (around[c][i] - own) * near[i] : own; }));
  // Of the viewer's own body only the fine folds and pores, without the light that lay on it then. They are no wider than a few points, and
  // they only make the skin a little darker or lighter. Its colour stays, or a finger that was lit from the side glows red and green later.
  // And of somebody only the wool, the hair and the freckles: the light on him belongs to how he was turned then, and it would travel along
  // on his cap when he looks up.
  const lightOf = (at) => [54, 183, 19].reduce((sum, k, c) => sum + (k * at(c)) / 256, 0);
  const foldsOf = (planes, [first, last], reach) => {
    const [folds, soft_] = [0, 1].map(() => planes.map(() => new Float32Array(many)));
    for (const kind of kindsWhere((i) => part[i] >= first && part[i] <= last)) {
      const it = Float32Array.from(part, (p) => (p === kind ? 1 : 0));
      const even = evenly(planes, it, Math.max(1, Math.round(reach)));
      for (let i = 0; i < many; i += 1) {
        if (!it[i]) continue;
        const fold = FOLD * Math.tanh(lightOf((c) => planes[c][i] - even[c][i]) / FOLD);
        const skin = Math.max(8, lightOf((c) => made[i * 3 + c]));
        for (let c = 0; c < 3; c += 1) [folds[c][i], soft_[c][i]] = [(fold * made[i * 3 + c]) / skin, even[c][i]];
      }
    }
    return [folds, soft_];
  };
  const [[fine], [texture, shades]] = [foldsOf(clean, VIEWER, width / 180), foldsOf(whole, FACES, width / 48)];
  // Behind the frame of a window his cap goes on as it is beside it.
  const him = Float32Array.from(part, (p, i) => (p >= FACES[0] && p <= FACES[1] && open[i] > 0.3 ? 1 : 0));
  const behindIt = stretch(him, shades);
  if (behindIt) for (const [c, plane] of shades.entries()) for (let i = 0; i < many; i += 1) if (!him[i]) plane[i] = behindIt[c][i];
  const wide = new Uint8ClampedArray(many * WIDE * 3).fill(NOTHING);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const i = y * width + x;
    const at = (n) => (y * width * WIDE + n * width + x) * 3;
    wide[at(1)] = 255 * sure[i];
    wide[at(1) + 1] = 255 * ((land(i) ? sure : open)[i] * (1 - near[i]) + near[i]); // as sure as beside it, or the hand's shape would still be seen
    wide[at(1) + 2] = 255 * near[i];
    for (let c = 0; c < 3; c += 1) {
      if (over[i] > 0) wide[at(2) + c] = NOTHING + soft[c][i] / over[i] / 2;
      if (part[i] !== SKY) {
        wide[at(0) + c] = NOTHING + more[c][i] / 2;
        wide[at(3) + c] = NOTHING + clean[c][i] / 2;
      }
      wide[at(4) + c] = NOTHING + whole[c][i] / 2;
      wide[at(5) + c] = NOTHING + (hair[i] ? brows : fine)[c][i] / 2;
      wide[at(6) + c] = NOTHING + texture[c][i] / 2;
      wide[at(7) + c] = NOTHING + shades[c][i] / 2;
    }
  }
  await save(wide, target, width * WIDE, height);
}

// The pictures for the page to lay onto the stage, one for each moment: [{ frame, stage, painted, target }].
export async function leftOvers({ film, flat, moments, width, height, every = 1, large }) {
  const changes = await changesFor({ film, flat, moments, width, height, every });
  const flats = await some(flat, [...new Set(moments.map((m) => m.frame))].sort((a, b) => a - b), large, 'neighbor');
  const frames = [...new Set(moments.map((m) => m.frame))].sort((a, b) => a - b);
  const bytes = large.width * large.height * 3;
  for (const m of moments) {
    const n = frames.indexOf(m.frame);
    await leftOver({ ...m, flat: flats.subarray(n * bytes, (n + 1) * bytes), table: tableAt(changes, m.frame), ...large });
  }
}
async function changesFor({ film, flat, moments, width, height, every }) {
  const size = { width, height };
  const bytes = width * height * 3;
  const steps = [...moments].sort((a, b) => a.frame - b.frame);
  const [stages, flats, painted] = await Promise.all([
    some(film, steps.map((m) => m.frame * every), size, `area+${EXACTLY}`),
    some(flat, steps.map((m) => m.frame), size, 'neighbor'),
    Promise.all(steps.map((m) => single(['-i', m.painted, '-vf', `scale=${width}:${height}:flags=area+${EXACTLY}`, '-frames:v', '1']))),
  ]);
  const nth = (all, i) => all.subarray(i * bytes, (i + 1) * bytes);
  return changesOf(steps.map((m, i) => ({ frame: m.frame, stage: nth(stages, i), flat: nth(flats, i), painted: painted[i] })), size);
}

// film: the rough film, of which every `every`-th picture counts. flat: the same moments in flat colours, one for every part.
// moments: [{ frame, painted }], the painted pictures and which picture of the flat film each of them shows.
// more: what the page made of leftOvers for each of these moments, or null when there is nothing like that.
export async function likePainted({ film, flat, more = null, moments, target, width, height, fps, every = 1, frames, check = () => {} }) {
  const bytes = width * height * 3;
  const changes = await changesFor({ film, flat, moments, width, height, every });

  const out = spawn(FFMPEG(), [...quiet, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${width}x${height}`, '-framerate', String(fps), '-i', '-',
    '-vf', `scale=out_color_matrix=bt709:out_range=tv:flags=${EXACTLY},format=yuv420p`, ...await videoCodec('master'), ...COLOUR_TAGS, target], { stdio: ['pipe', 'ignore', 'pipe'] });
  let said = '';
  out.stderr.on('data', (d) => { said = (said + d).slice(-1000); });
  out.stdin.on('error', () => {}); // the end of the program tells what went wrong
  const done = new Promise((resolve, reject) => {
    out.on('error', reject);
    out.on('close', (code) => (code === 0 ? resolve() : reject(new Error(said.trim().split('\n').pop() || 'FFmpeg could not save the rough film.'))));
  });
  done.catch(() => {}); // awaited below
  const flatPictures = pictures(flat, `scale=${width}:${height}:flags=neighbor`, bytes);
  const morePictures = more && pictures(more, `scale=${width}:${height}:flags=bilinear+${EXACTLY}`, bytes);
  let table;
  let frame = 0;
  try {
    for await (const picture of pictures(film, `select='not(mod(n\\,${every}))',scale=${width}:${height}:flags=area+${EXACTLY}`, bytes)) {
      check();
      if (frame >= frames) break;
      const { value: part, done: over } = await flatPictures.next();
      if (over) break;
      table = tableAt(changes, frame, table);
      const colours = recolour(picture, part, table, width);
      const on = morePictures && await morePictures.next();
      if (on && !on.done) {
        for (let i = 0; i < bytes; i += 1) colours[i] += (on.value[i] - NOTHING) * 2;
        tidy(colours, part, width);
      }
      golden(colours, part, table, width);
      const made = Buffer.from(colours.buffer);
      if (!out.stdin.write(made)) await inTime(Promise.race([new Promise((resolve) => { out.stdin.once('drain', resolve); }), done]), out);
      frame += 1;
    }
    out.stdin.end();
    await inTime(done, out);
  } catch (err) {
    out.kill('SIGKILL');
    throw err;
  } finally {
    await flatPictures.return();
    await morePictures?.return();
  }
  if (frame !== frames) throw new Error('The rough film is shorter than it should be.');
}
