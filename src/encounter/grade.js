// The colours of the rough film, made like those of the painted pictures. The 3D stage lays its red evening over everything, and the
// picture model paints a truer light: a low, warm sun, but skin that is skin. If the rough film stayed as it is, the video model would be
// told two different evenings, and the light would jump wherever a painted picture comes. The stage knows what every point of its pictures
// is made of: skin, paint, path, sky. So every part gets the colours that the same part has in the paintings, and it goes from one painting
// to the next as the film does. That also brings the real clothes and the real car onto the placeholders.
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { COLOUR_TAGS, quiet, videoCodec } from '../film.js';
import { FFMPEG } from '../video.js';

// Which part a colour of the flat film stands for, see numbered in public/encounter/encounter.js. 0 is the sky.
export const partOf = (red, green) => (red >> 5) | ((green >> 5) << 3);
const PARTS = 64;
const ENOUGH = 120; // points of a part that a painting has to show, or the paintings before and after it tell how it looks
const MARGIN = 3; // points along an edge that don't count, because the painting lies a point or two beside the stage here and there

const EXACTLY = 'accurate_rnd+full_chroma_int';
const single = async (args) => (await promisify(execFile)(FFMPEG(), ['-hide_banner', '-loglevel', 'error', ...args, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer', maxBuffer: 2 ** 28 })).stdout;
// The single pictures of a film with these numbers, one after the other.
const some = (film, numbers, { width, height }, flags) => single(['-i', film, '-vf', `select='${numbers.map((n) => `eq(n\\,${n})`).join('+')}',scale=${width}:${height}:flags=${flags}`, '-fps_mode', 'passthrough']);

// How bright and how lively every part is, in red, green and blue: { n, mean: [r, g, b], spread: [r, g, b] }, from one picture and its parts.
function measure(picture, inner) {
  const n = new Float64Array(PARTS);
  const [sum, square] = [new Float64Array(PARTS * 3), new Float64Array(PARTS * 3)];
  for (let i = 0; i < inner.length; i += 1) {
    const p = inner[i];
    if (p === 255) continue;
    n[p] += 1;
    for (let c = 0; c < 3; c += 1) {
      const v = picture[i * 3 + c];
      sum[p * 3 + c] += v;
      square[p * 3 + c] += v * v;
    }
  }
  return Array.from({ length: PARTS }, (_, p) => {
    if (!n[p]) return null;
    const mean = [0, 1, 2].map((c) => sum[p * 3 + c] / n[p]);
    return { n: n[p], mean, spread: mean.map((m, c) => Math.sqrt(Math.max(0, square[p * 3 + c] / n[p] - m * m))) };
  });
}
// Every point's part, or 255 for points at an edge.
function innerParts(flat, { width, height }) {
  const part = new Uint8Array(width * height);
  for (let i = 0; i < part.length; i += 1) part[i] = partOf(flat[i * 3], flat[i * 3 + 1]);
  const inner = new Uint8Array(part.length).fill(255);
  for (let y = MARGIN; y < height - MARGIN; y += 1)
    for (let x = MARGIN; x < width - MARGIN; x += 1) {
      const i = y * width + x;
      const p = part[i];
      if (part[i - MARGIN] === p && part[i + MARGIN] === p && part[i - MARGIN * width] === p && part[i + MARGIN * width] === p) inner[i] = p;
    }
  return inner;
}
const light = (r, g, b) => (r * 54 + g * 183 + b * 19) >> 8; // how bright a colour is, from 0 to 255
const FAINT = 4; // near black, one level more or less says nothing

// The table that turns the colours of a part on the stage into those of the painting. A colour becomes base[light] + colour * keep.
// Only how bright a point is gets livelier, never its hue: otherwise the light of the sky on a red car would turn green. And what is darker
// than usual keeps the hue of the painting down to black.
function turn(stage, painted) {
  const sum = (list) => list.reduce((all, s) => all + s * s, 0) + 48;
  const more = Math.min(1.7, Math.max(0.6, Math.sqrt(sum(painted.spread) / sum(stage.spread))));
  const keep = Math.min(1, more);
  const [usual, wanted] = [stage, painted].map(({ mean }) => Math.max(1, light(...mean)));
  const steep = Math.min(2.5, Math.max(0.2, (more * (usual + FAINT)) / wanted));
  const base = new Float32Array(768);
  for (let l = 0; l < 256; l += 1) {
    const there = ((l + FAINT) / (usual + FAINT)) ** steep;
    for (let c = 0; c < 3; c += 1) {
      base[l * 3 + c] = l < usual ? painted.mean[c] * there - stage.mean[c] * (l / usual) * keep : painted.mean[c] + (l - usual) * (more - keep) - stage.mean[c] * keep;
    }
  }
  return { base, keep };
}

// pairs: [{ frame, stage, flat, painted }], pixels of the same size. Gives for every part how it changes over time: [{ frame, base, keep }].
export function changesOf(pairs, size) {
  const seen = pairs.map(({ frame, stage, flat, painted }) => {
    const inner = innerParts(flat, size);
    return { frame, stage: measure(stage, inner), painted: measure(painted, inner) };
  });
  const list = Array.from({ length: PARTS }, (_, p) => seen.filter((s) => (s.stage[p]?.n ?? 0) >= ENOUGH).map((s) => ({ frame: s.frame, ...turn(s.stage[p], s.painted[p]) })));
  // What no painting shows well enough changes like everything else does on average.
  const all = seen.flatMap((s) => s.stage.map((a, p) => (a && a.n >= ENOUGH ? { n: a.n, stage: a.mean, painted: s.painted[p].mean } : null)).filter(Boolean));
  const total = all.reduce((sum, a) => sum + a.n, 0) || 1;
  const usual = (which) => ({ mean: [0, 1, 2].map((c) => all.reduce((sum, a) => sum + a.n * a[which][c], 0) / total), spread: [0, 0, 0] });
  const other = all.length ? turn(usual('stage'), usual('painted')) : { base: new Float32Array(768), keep: 1 };
  return list.map((changes) => (changes.length ? changes : [{ frame: 0, ...other }]));
}
// The tables for one picture of the film, between those of the paintings before and after it.
export function tableAt(changes, frame, table = { base: new Float32Array(PARTS * 768), keep: new Float32Array(PARTS) }) {
  changes.forEach((list, p) => {
    let i = 0;
    while (i < list.length - 1 && list[i + 1].frame <= frame) i += 1;
    const [a, b] = [list[i], list[Math.min(i + 1, list.length - 1)]];
    const k = b.frame > a.frame ? Math.min(1, Math.max(0, (frame - a.frame) / (b.frame - a.frame))) : 0;
    table.keep[p] = a.keep + (b.keep - a.keep) * k;
    for (let v = 0; v < 768; v += 1) table.base[p * 768 + v] = a.base[v] + (b.base[v] - a.base[v]) * k;
  });
  return table;
}
export function recolour(picture, flat, { base, keep }, made = new Uint8ClampedArray(picture.length)) {
  for (let i = 0; i < picture.length; i += 3) {
    const [r, g, b] = [picture[i], picture[i + 1], picture[i + 2]];
    const part = partOf(flat[i], flat[i + 1]);
    const at = part * 768 + light(r, g, b) * 3;
    const k = keep[part];
    made[i] = base[at] + r * k;
    made[i + 1] = base[at + 1] + g * k;
    made[i + 2] = base[at + 2] + b * k;
  }
  return made;
}

// ---------- One picture like the other ----------
const SMALL = { width: 360, height: 640 }; // large enough to know how a part looks on the whole
const [LEAST, MOST] = [0.6, 1.65]; // more than this isn't another light any more, but another thing
const SOFT = 3; // points over which one part goes over into the next, because the painting lies a point or two beside the stage

// What each part of a picture has to be multiplied with, in red, green and blue, to look as it does in the pictures before it.
// One entry for each picture: { stage, painted, inner }, measured parts, see measure. The stage tells how much of a difference is only
// because the thing is further away or in the shadow now.
function gainsFor(now, before) {
  const gains = Array(PARTS).fill(null);
  const all = { n: 0, log: [0, 0, 0] };
  for (let p = 0; p < PARTS; p += 1) {
    const mine = now.stage[p];
    if (!mine || mine.n < ENOUGH) continue;
    const others = before.filter((b) => (b.stage[p]?.n ?? 0) >= ENOUGH);
    if (!others.length) continue;
    const total = others.reduce((sum, b) => sum + b.stage[p].n, 0);
    const wanted = [0, 0, 0];
    for (const b of others) {
      const { base, keep } = turn(b.stage[p], b.painted[p]);
      const l = light(...mine.mean);
      for (let c = 0; c < 3; c += 1) wanted[c] += (Math.max(0, base[l * 3 + c] + mine.mean[c] * keep) * b.stage[p].n) / total;
    }
    gains[p] = wanted.map((w, c) => Math.min(MOST, Math.max(LEAST, (w + FAINT) / (now.painted[p].mean[c] + FAINT))));
    all.n += mine.n;
    for (let c = 0; c < 3; c += 1) all.log[c] += Math.log(gains[p][c]) * mine.n;
  }
  // What none of them shows changes as everything else does, or the hand would stay in another evening than the grass behind it.
  const rest = all.n ? all.log.map((v) => Math.exp(v / all.n)) : [1, 1, 1];
  return gains.map((g) => g ?? rest);
}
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
// pictures: [{ frame, stage, painted, target }], the one that says how things look first. Everybody goes by all those before. frame: which
// picture of the flat film shows its parts. target: where the matched one goes, or null to leave it as it is. Returns how much had to change.
export async function match({ flat, pictures, width, height }) {
  const read = (file, size, flags) => single(['-i', file, '-vf', `scale=${size.width}:${size.height}:flags=${flags}+${EXACTLY}`, '-frames:v', '1']);
  const frames = [...new Set(pictures.map((p) => p.frame))].sort((a, b) => a - b);
  const [small, large] = await Promise.all([SMALL, { width, height }].map((size) => some(flat, frames, size, 'neighbor')));
  const partsOf = (all, frame, size) => { const bytes = size.width * size.height * 3; const i = frames.indexOf(frame); return all.subarray(i * bytes, (i + 1) * bytes); };
  const before = [];
  const changed = [];
  for (const p of pictures) {
    const inner = innerParts(partsOf(small, p.frame, SMALL), SMALL);
    const [stage, painted] = await Promise.all([read(p.stage, SMALL, 'area'), read(p.painted, SMALL, 'area')]);
    const now = { stage: measure(stage, inner), painted: measure(painted, inner) };
    const gains = before.length ? gainsFor(now, before) : Array(PARTS).fill([1, 1, 1]);
    // From here on it counts the way it looks when it is matched.
    now.painted = now.painted.map((m, i) => m && { ...m, mean: m.mean.map((v, c) => v * gains[i][c]) });
    before.push(now);
    changed.push(Math.max(...now.stage.map((m, i) => (m?.n >= ENOUGH ? Math.max(...gains[i].map((g) => Math.abs(Math.log(g)))) : 0))));
    if (!p.target) continue;
    const full = await read(p.painted, { width, height }, 'bicubic');
    const flatNow = partsOf(large, p.frame, { width, height });
    const planes = [0, 1, 2].map((c) => soften(Float32Array.from({ length: width * height }, (_, i) => gains[partOf(flatNow[i * 3], flatNow[i * 3 + 1])][c]), width, height, SOFT));
    const made = new Uint8ClampedArray(full.length);
    for (let i = 0; i < full.length; i += 1) made[i] = full[i] * planes[i % 3][(i / 3) | 0];
    await new Promise((resolve, reject) => {
      const child = execFile(FFMPEG(), [...quiet, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${width}x${height}`, '-i', '-', '-frames:v', '1', p.target], (err) => (err ? reject(err) : resolve()));
      child.stdin.on('error', () => {}); // the end of the program tells what went wrong
      child.stdin.end(Buffer.from(made.buffer));
    });
  }
  return changed;
}

// The pictures of a film, one after the other, as pixels.
async function* pictures(film, filter, bytes) {
  const child = spawn(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-i', film, '-vf', filter, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    let parts = [];
    let have = 0;
    for await (const chunk of child.stdout) {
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

// film: the rough film, of which every `every`-th picture counts. flat: the same moments in flat colours, one for every part.
// moments: [{ frame, painted }], the painted pictures and which picture of the flat film each of them shows.
export async function likePainted({ film, flat, moments, target, width, height, fps, every = 1, frames, check = () => {} }) {
  const size = { width, height };
  const bytes = width * height * 3;
  const steps = [...moments].sort((a, b) => a.frame - b.frame);
  const [stages, flats, painted] = await Promise.all([
    some(film, steps.map((m) => m.frame * every), size, `area+${EXACTLY}`),
    some(flat, steps.map((m) => m.frame), size, 'neighbor'),
    Promise.all(steps.map((m) => single(['-i', m.painted, '-vf', `scale=${width}:${height}:flags=area+${EXACTLY}`, '-frames:v', '1']))),
  ]);
  const nth = (all, i) => all.subarray(i * bytes, (i + 1) * bytes);
  const changes = changesOf(steps.map((m, i) => ({ frame: m.frame, stage: nth(stages, i), flat: nth(flats, i), painted: painted[i] })), size);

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
  let table;
  let frame = 0;
  try {
    for await (const picture of pictures(film, `select='not(mod(n\\,${every}))',scale=${width}:${height}:flags=area+${EXACTLY}`, bytes)) {
      check();
      if (frame >= frames) break;
      const { value: part, done: over } = await flatPictures.next();
      if (over) break;
      table = tableAt(changes, frame, table);
      const made = Buffer.from(recolour(picture, part, table).buffer);
      if (!out.stdin.write(made)) await Promise.race([new Promise((resolve) => { out.stdin.once('drain', resolve); }), done]);
      frame += 1;
    }
    out.stdin.end();
    await done;
  } catch (err) {
    out.kill('SIGKILL');
    throw err;
  } finally {
    await flatPictures.return();
  }
  if (frame !== frames) throw new Error('The rough film is shorter than it should be.');
}
