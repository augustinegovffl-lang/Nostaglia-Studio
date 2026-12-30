// The visual profile of somebody or something: what has to stay the same about them, in numbers out of their own picture and in the words that somebody
// wrote, and a new picture of them held against it. No AI model has any part in this, so it can't tell who somebody is. It can tell when a colour is
// missing, when they became wider or narrower, or when a flat drawing became a shaded figure, and it says plainly what it can't tell.
//
// The numbers need them alone in front of a plain or see-through background. That is so in every picture that the app draws of somebody once, and in many
// of the pictures that people bring. Of a place the light and the colours are measured.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { sizeOf } from '../pixels.js';
import { FFMPEG } from '../video.js';

const LONG = 360; // points on its longest side: enough for shapes and colours, and quick
const ROWS = 24;

function read(file, w, h) {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG(), ['-v', 'error', '-i', file, '-frames:v', '1', '-vf', `scale=${w}:${h}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { stdio: ['ignore', 'pipe', 'ignore'] });
    const parts = [];
    child.stdout.on('data', (d) => parts.push(d));
    child.on('error', reject);
    child.on('close', () => { const all = Buffer.concat(parts); if (all.length === w * h * 4) resolve(all); else reject(new Error('The picture could not be read.')); });
  });
}
// Colours as an eye tells them apart: how bright, how red or green, how yellow or blue.
function labOf(r, g, b) {
  const [R, G, B] = [r, g, b].map((v) => { const c = v / 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; });
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [x, y, z] = [f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047), f(0.2126 * R + 0.7152 * G + 0.0722 * B), f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883)];
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
// Light and shadow change how bright something is, and hardly its colour, so brightness counts half.
const apart = (a, b) => Math.hypot((a[0] - b[0]) / 2, a[1] - b[1], a[2] - b[2]);

// Where it stands: 1 for every point of it. Null when what is around it is not plain. The backgrounds that an AI paints get softly darker toward a side, and
// have a soft shadow on the ground, so whatever changes slowly and is only a darker or lighter shade of the background belongs to it.
const NEAR = 14;
function aloneIn(px, w, h) {
  const n = w * h;
  const rim = [];
  for (let x = 0; x < w; x += 1) rim.push(x, n - w + x);
  for (let y = 0; y < h; y += 1) rim.push(y * w, y * w + w - 1);
  const clear = rim.filter((i) => px[i * 4 + 3] < 20).length > rim.length / 2;
  const plain = [0, 1, 2].map((c) => rim.map((i) => px[i * 4 + c]).sort((a, b) => a - b)[rim.length >> 1]);
  const near = (i) => Math.max(...plain.map((v, c) => Math.abs(px[i * 4 + c] - v))) < NEAR;
  const shade = (i) => { const r = plain.map((v, c) => (px[i * 4 + c] + 8) / (v + 8)); const [low, high] = [Math.min(...r), Math.max(...r)]; return low > 0.3 && high < 1.3 && high - low < 0.09; };
  const outside = (i) => (clear ? px[i * 4 + 3] < 128 : near(i) || shade(i));
  if (!clear && rim.filter(outside).length < rim.length * 0.6) return null;
  const inside = new Uint8Array(n).fill(1);
  const open = rim.filter((i) => outside(i));
  for (const i of open) inside[i] = 0;
  const softly = (i, j) => [0, 1, 2].every((c) => Math.abs(px[i * 4 + c] - px[j * 4 + c]) <= 6);
  while (open.length) {
    const i = open.pop();
    const x = i % w;
    for (const next of [x && i - 1, x < w - 1 && i + 1, i - w, i + w]) {
      if (next === false || next < 0 || next >= n || !inside[next]) continue;
      if (clear ? outside(next) : near(next) || (shade(next) && softly(i, next))) { inside[next] = 0; open.push(next); }
    }
  }
  const area = inside.reduce((s, v) => s + v, 0);
  return area > n * 0.01 && area < n * 0.97 ? tidy(inside, w, h) : null;
}
// Only what belongs together counts: specks in the background, such as a bit of grain, would make it as wide as the whole picture.
function tidy(inside, w, h) {
  const seen = new Uint8Array(w * h);
  const groups = [];
  for (let i = 0; i < w * h; i += 1) {
    if (!inside[i] || seen[i]) continue;
    const group = [i];
    seen[i] = 1;
    for (let k = 0; k < group.length; k += 1) {
      const x = group[k] % w;
      for (const next of [x && group[k] - 1, x < w - 1 && group[k] + 1, group[k] - w, group[k] + w]) if (next !== false && next >= 0 && next < w * h && inside[next] && !seen[next]) { seen[next] = 1; group.push(next); }
    }
    groups.push(group);
  }
  const most = Math.max(...groups.map((g) => g.length));
  for (const group of groups) if (group.length < most * 0.02) for (const i of group) inside[i] = 0;
  return inside;
}

// The colours that it mostly has, the largest first: [{ hex, lab, share }].
function coloursOf(px, take, n) {
  const bins = new Map();
  for (let i = 0; i < n; i += 1) {
    if (!take(i)) continue;
    const [r, g, b] = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]];
    const key = (r >> 4 << 8) | (g >> 4 << 4) | (b >> 4);
    const bin = bins.get(key) ?? bins.set(key, [0, 0, 0, 0]).get(key);
    bin[0] += 1; bin[1] += r; bin[2] += g; bin[3] += b;
  }
  const all = [...bins.values()].sort((a, b) => b[0] - a[0]);
  const total = all.reduce((s, b) => s + b[0], 0);
  const groups = [];
  for (const [count, r, g, b] of all) {
    const lab = labOf(r / count, g / count, b / count);
    const near = groups.find((x) => apart(x.lab, lab) < 13);
    if (near) { near.count += count; continue; }
    if (groups.length < 40) groups.push({ count, lab, rgb: [r / count, g / count, b / count] });
  }
  return groups.map(({ count, lab, rgb }) => ({ hex: `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`, lab: lab.map((v) => Math.round(v * 10) / 10), share: Math.round((count / total) * 1000) / 1000 })).filter((c) => c.share >= 0.015).sort((a, b) => b.share - a.share).slice(0, 10);
}

// How much of it is covered by its eight main colours, each of them hardly any lighter or darker anywhere: nearly all of a flat drawing, also after it was
// saved with losses, and far less of anything that is shaded. The seams between two colours don't count. inks: how much of its outline is dark.
const EVEN = 5;
function evenOf(px, w, h, take) {
  const n = w * h;
  const at = (i) => [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]];
  const bins = new Map();
  let all = 0;
  let [rim, dark] = [0, 0];
  for (let y = 2; y < h - 2; y += 1) for (let x = 2; x < w - 2; x += 1) {
    const i = y * w + x;
    if (!take(i)) continue;
    if (![1, -1, w, -w].every((d) => take(i + d))) {
      // A little further in, because the very edge is mixed with what is behind it.
      const inner = [1, -1, w, -w].map((d) => i + 2 * d).filter((j) => j >= 0 && j < n && take(j));
      if (inner.length) { rim += 1; if (inner.some((j) => labOf(...at(j))[0] < 32)) dark += 1; }
      continue;
    }
    const [a, b] = [at(i - 1), at(i + 1)];
    const [c, d] = [at(i - w), at(i + w)];
    if ([0, 1, 2].some((k) => Math.abs(a[k] - b[k]) > 24 || Math.abs(c[k] - d[k]) > 24)) continue; // a seam
    all += 1;
    const [r, g, bl] = at(i);
    const key = (r >> 3 << 10) | (g >> 3 << 5) | (bl >> 3);
    const bin = bins.get(key) ?? bins.set(key, [0, 0, 0, 0]).get(key);
    bin[0] += 1; bin[1] += r; bin[2] += g; bin[3] += bl;
  }
  let left = [...bins.values()].map(([count, r, g, b]) => ({ count, lab: labOf(r / count, g / count, b / count) })).sort((a, b) => b.count - a.count);
  let covered = 0;
  for (let k = 0; k < 8 && left.length; k += 1) {
    const [{ lab }] = left;
    const near = (x) => Math.hypot(x.lab[0] - lab[0], x.lab[1] - lab[1], x.lab[2] - lab[2]) < EVEN;
    covered += left.filter(near).reduce((sum, x) => sum + x.count, 0);
    left = left.filter((x) => !near(x));
  }
  return { flat: all ? covered / all : null, inks: rim ? dark / rim : null };
}

// { alone, shape: { wide, rows, grid }, colours, flat, light: { bright, warm, from } }
//   wide   how wide it is, for a height of 1       rows   the same for each part of it from top to bottom       grid   its outline in 32 x 32
//   flat   how much of it are eight plain colours: high for a drawing, low for a shaded figure or a photo       inks  how much of its outline is dark
//   light  how bright and how warm the picture is, from -1 to 1, and on which side it is brighter
const known = new Map();
export async function numbersOf(file) {
  const { mtimeMs, size: bytes } = fs.statSync(file);
  const key = `${file} ${mtimeMs} ${bytes}`;
  if (known.has(key)) return known.get(key);
  const size = await sizeOf(file);
  if (!size) return null;
  const scale = Math.min(1, LONG / Math.max(size.width, size.height));
  const [w, h] = [size.width, size.height].map((v) => Math.max(8, Math.round(v * scale)));
  const px = await read(file, w, h);
  const n = w * h;
  const inside = aloneIn(px, w, h);
  const lit = (from, to) => { let [sum, warm, count] = [0, 0, 0]; for (let y = 0; y < h; y += 2) for (let x = Math.round(from * w); x < to * w; x += 2) { const i = (y * w + x) * 4; sum += labOf(px[i], px[i + 1], px[i + 2])[0]; warm += (px[i] - px[i + 2]) / 255; count += 1; } return [sum / count / 50 - 1, warm / count]; };
  const [all, left, right] = [lit(0, 1), lit(0, 1 / 3), lit(2 / 3, 1)];
  const numbers = { alone: !!inside, colours: coloursOf(px, (i) => (inside ? inside[i] : px[i * 4 + 3] > 128), n), light: { bright: all[0], warm: all[1], from: Math.abs(left[0] - right[0]) < 0.12 ? null : left[0] > right[0] ? 'left' : 'right' } };
  Object.assign(numbers, evenOf(px, w, h, (i) => (inside ? inside[i] : 1)));
  if (inside) {
    let [l, r, t, b] = [w, -1, h, -1];
    for (let i = 0; i < n; i += 1) if (inside[i]) { const [x, y] = [i % w, (i / w) | 0]; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
    const [bw, bh] = [r - l + 1, b - t + 1];
    const at = (u, v) => inside[Math.min(b, t + Math.floor(v * bh)) * w + Math.min(r, l + Math.floor(u * bw))];
    const rows = Array.from({ length: ROWS }, (_, k) => { let sum = 0; for (let u = 0; u < 60; u += 1) sum += at((u + 0.5) / 60, (k + 0.5) / ROWS); return (sum / 60) * (bw / bh); });
    numbers.shape = { wide: bw / bh, rows, grid: Array.from({ length: 1024 }, (_, k) => at(((k % 32) + 0.5) / 32, (((k / 32) | 0) + 0.5) / 32)), whole: l > 0 && t > 0 && r < w - 1 && b < h - 1 };
  }
  if (known.size > 200) known.delete(known.keys().next().value);
  known.set(key, numbers);
  return numbers;
}

// ---------- One held against the other ----------
export const LIMITS = {
  colour: 25, // how far away the nearest colour of the new picture may be. A shaded red next to a flat one has 10 to 20
  much: 0.05, // a colour that covers less of it than this may go
  far: 32, // the same for a place
  land: 0.12,
  bright: 0.35, // how much brighter or darker a place may be, from -1 to 1
  warm: 0.15, // and how much warmer or colder
  wide: 0.14, // how much wider or narrower it may be
  parts: 0.16, // how much the width of its parts may differ on average, of its whole width
  outline: 0.74, // how much of both outlines has to be the same
  turned: 0.6, // and below that it stands in another way
  // Measured on 30 December 2026: our own flat drawings had 0.94 to 1 of plain colour, also after they were made small and saved with losses. What the picture
  // AI made of them had 0.35 for a man, 0.80 for a coat, 0.83 for a van and 0.95 for a can, and hardly any dark outline.
  drawing: 0.975, // a flat drawing has at least that much plain colour
  inks: 0.6, // with so much dark outline it is a drawing for sure
  inked: 0.85, // and then it needs less
  bare: 0.45, // with less than that it has no outline
  shaded: 0.78, // whatever is shaded has less plain colour than that. In between nothing is said
};
const NAMES = [['black', [8, 0, 0]], ['dark grey', [35, 0, 0]], ['grey', [60, 0, 0]], ['white', [96, 0, 0]], ['red', [48, 62, 40]], ['dark red', [28, 42, 26]], ['orange', [68, 38, 62]], ['yellow', [86, 0, 74]], ['brown', [42, 18, 32]], ['skin', [80, 12, 20]], ['beige', [85, 3, 18]], ['green', [55, -42, 34]], ['dark green', [32, -22, 14]], ['turquoise', [65, -32, -6]], ['blue', [45, 8, -48]], ['light blue', [75, -10, -22]], ['dark blue', [24, 14, -34]], ['purple', [40, 42, -38]], ['pink', [72, 38, 4]]];
export const nameOf = (lab) => NAMES.map(([name, at]) => [Math.hypot((lab[0] - at[0]) * 0.8, lab[1] - at[1], lab[2] - at[2]), name]).sort((a, b) => a[0] - b[0])[0][1];
const listed = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] ?? '');
export const surfaceOf = ({ flat, inks }) => (flat === null ? null : flat > (inks > LIMITS.inks ? LIMITS.inked : LIMITS.drawing) ? 'flat' : flat < LIMITS.shaded ? 'shaded' : null);

// own, now: numbersOf() their own picture and the new one. name: what it is called. sort: what it is, see ways.js. way: a flat drawing that becomes a figure is
// right when they wanted another style, and a fault when it should stay as it is. Gives [{ id, state: 'same' | 'changed' | 'unsure', text }].
export function compareLooks(own, now, { name, sort = 'character', way = 'preserve' }) {
  if (!own || !now) return [];
  const rows = [];
  const add = (id, state, text) => rows.push({ id, state, text });
  // Which of its colours are missing now. Those of a place change with the light, so there only the large ones count.
  const [much, off] = sort === 'place' ? [LIMITS.land, LIMITS.far] : [LIMITS.much, LIMITS.colour];
  const gone = own.colours.filter((c) => c.share >= much && !now.colours.some((x) => apart(x.lab, c.lab) < off));
  const colours = () => {
    const names = [...new Set(gone.map((c) => nameOf(c.lab)))];
    if (gone.length) add('colours', 'changed', `The ${listed(names)} of your picture ${names.length > 1 ? 'are' : 'is'} not in it any more, or ${names.length > 1 ? 'have' : 'has'} become another colour.`);
    else add('colours', 'same', 'All its main colours are there.');
  };
  if (sort === 'place') {
    const [bright, warm] = [now.light.bright - own.light.bright, now.light.warm - own.light.warm];
    if (Math.abs(bright) > LIMITS.bright) add('light', 'changed', `It is much ${bright > 0 ? 'brighter' : 'darker'} than your picture.`);
    else if (Math.abs(warm) > LIMITS.warm) add('light', 'changed', `Its light is ${warm > 0 ? 'warmer' : 'colder'} than in your picture.`);
    else add('light', 'same', 'It is about as bright, and its light as warm, as in your picture.');
    colours();
    return rows;
  }
  if (!own.alone || !now.alone) {
    add('shape', 'unsure', `Colours and proportions can't be measured, because ${own.alone ? 'the new picture' : 'your picture'} shows more than ${name} alone.`);
    return rows;
  }
  colours();
  // Its outline and its proportions, when all of it is seen in both.
  if (!own.shape.whole || !now.shape.whole) add('shape', 'unsure', 'It is cut off at an edge in one of the pictures, so its proportions can\'t be compared.');
  else {
    const wide = Math.log(now.shape.wide / own.shape.wide);
    const parts = own.shape.rows.map((v, i) => Math.abs(v - now.shape.rows[i]) / own.shape.wide);
    const differ = parts.reduce((t, v) => t + v, 0) / ROWS;
    let [both, any] = [0, 0];
    own.shape.grid.forEach((v, i) => { both += v & now.shape.grid[i]; any += v | now.shape.grid[i]; });
    const thirds = [0, 1, 2].map((k) => parts.slice((k * ROWS) / 3, ((k + 1) * ROWS) / 3).reduce((t, v) => t + v, 0));
    const where = ['the upper part', 'the middle', 'the lower part'][thirds.indexOf(Math.max(...thirds))];
    if (Math.abs(wide) > LIMITS.wide) add('shape', 'changed', `It is ${wide > 0 ? 'wider' : 'narrower'} than in your picture, by about ${Math.round((Math.exp(Math.abs(wide)) - 1) * 100)} percent.`);
    else if (both / any < LIMITS.turned) add('shape', 'unsure', 'It stands in another way than in your picture, so its proportions can\'t be compared.');
    else if (differ > LIMITS.parts || both / any < LIMITS.outline) add('shape', 'changed', `Its proportions differ, most of all in ${where}.`);
    else add('shape', 'same', 'Its outline and its proportions are those of your picture.');
  }
  const [before, after] = [surfaceOf(own), surfaceOf(now)];
  const bare = own.inks > LIMITS.inks && now.inks < LIMITS.bare; // the dark outlines of the drawing are gone
  if (before === 'flat' && (after === 'shaded' || bare)) add('surface', way === 'preserve' ? 'changed' : 'wanted', `Your picture is a flat drawing${bare ? ' with dark outlines' : ''}, and this one is not.${way === 'preserve' ? '' : ' That is the other style that you chose.'}`);
  else if (before === 'shaded' && after === 'flat') add('surface', way === 'preserve' ? 'changed' : 'wanted', `This one is a flat drawing, and your picture is not.${way === 'preserve' ? '' : ' That is the other style that you chose.'}`);
  else if (before && before === after) add('surface', 'same', before === 'flat' ? 'It is a flat drawing in both.' : 'It is shaded in both, like a figure or a photo.');
  return rows;
}

// ---------- The profile for the page, and its words ----------
// What can be written about each kind of thing, for whatever the picture alone doesn't make sure. It goes to the picture AI behind their name with every scene.
export const TRAITS = {
  character: [['face', 'Face', 'light stubble, sleepy eyes, a round nose'], ['clothes', 'Clothes', 'red plaid shirt, blue jeans, brown boots'], ['body', 'Body', 'large round head, short legs, thin arms'], ['materials', 'Made of', 'ink and flat colours, or clay, or cloth']],
  vehicle: [['shape', 'Shape', 'short and tall, open top, round headlights'], ['materials', 'Made of', 'red paint with a few scratches, black rubber']],
  prop: [['shape', 'Shape', 'a rectangular can with a handle on top'], ['materials', 'Made of', 'red painted metal']],
  place: [['light', 'Light', 'low red evening sun from the left, long shadows'], ['materials', 'Ground and things', 'dry grass, dusty road, wooden fence']],
  style: [],
};
const LONGEST = 100;
const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().replace(/[.,;:]+$/, '').slice(0, LONGEST);
// looks: { face: '...', clothes: '...' }. Only what belongs to this kind of thing is kept, and only what says something.
export const cleanLooks = (type, looks) => Object.fromEntries((TRAITS[type] ?? []).map(([id]) => [id, clean(looks?.[id])]).filter(([, v]) => v));
// Everything that is written about how they look, in one sentence: the description, and behind it what the profile says.
export const allWords = ({ type, description, looks }) => [String(description ?? '').trim(), ...(TRAITS[type] ?? []).filter(([id]) => looks?.[id]).map(([id, name]) => `${name.toLowerCase()}: ${looks[id]}`)].filter(Boolean).join(', ').replace(/([.!?]), /g, '$1 ');

const times = (n) => (Math.round(n * 10) / 10).toString();
const wideOf = (wide) => (wide > 1.08 ? `About ${times(wide)} times as wide as tall` : wide < 0.93 ? `About ${times(1 / wide)} times as tall as wide` : 'About as wide as tall');
const lightOf = ({ bright, warm, from }) => `${bright < -0.45 ? 'Dark' : bright < 0.1 ? 'Half dark' : 'Bright'}, ${warm > 0.12 ? 'warm light' : warm < -0.08 ? 'cold light' : 'neither warm nor cold'}${from ? `, brighter on the ${from}` : ''}`;
// What was measured in one picture, in plain words: [{ id, name, text, colours }]. Empty when nothing can be measured in it.
export function toldNumbers(numbers, type) {
  if (!numbers || type === 'style') return [];
  const place = type === 'place';
  const colours = { id: 'colours', name: 'Colours', text: listed([...new Set(numbers.colours.slice(0, 6).map((c) => nameOf(c.lab)))]), colours: numbers.colours.slice(0, 8).map((c) => c.hex) };
  if (place) return [{ id: 'light', name: 'Light', text: lightOf(numbers.light) }, colours];
  if (!numbers.alone) return [];
  const made = surfaceOf(numbers);
  return [colours, { id: 'shape', name: type === 'character' ? 'Body' : 'Shape', text: numbers.shape.whole ? wideOf(numbers.shape.wide) : 'Cut off at an edge of the picture, so the proportions can\'t be measured' }, ...(made ? [{ id: 'surface', name: 'Drawn or shaded', text: made === 'flat' ? 'A flat drawing with even colours' : 'Shaded, like a figure or a photo' }] : [])];
}

// ---------- Whether it is a flat drawing ----------
// The picture AI has to be told so, or it makes a doll out of a drawn man, see FLAT in words.js. Every own picture is measured once for that, and what came
// out stays with it: seen = { of: file, flat }. dir: where the pictures are. Gives true when there was something new, which the caller may save.
const theirs = (project) => [
  ...(project.assets ?? []).filter((a) => a.kind === 'character' && a.file).map((a) => [a, a.file]),
  ...(project.uses ?? []).filter((u) => ['character', 'vehicle', 'prop'].includes(u.type) && u.pictures?.[0]).map((u) => [u, u.pictures[0]]),
  ...(project.reference?.file ? [[project.reference, project.reference.file]] : []),
];
export async function lookAtTheirs(project, dir) {
  let news = false;
  for (const [one, file] of theirs(project)) {
    if (one.seen?.of === file) continue;
    const numbers = await numbersOf(path.join(dir, file)).catch(() => null);
    // A whole drawn scene is told too, but not a picture of one plain colour.
    one.seen = { of: file, flat: !!numbers && (numbers.alone || numbers.colours.length > 2) && surfaceOf(numbers) === 'flat' };
    news = true;
  }
  return news;
}
// The same for the project as it is saved now, because it may have been changed meanwhile.
export function keepLooked(project, from) {
  const known = new Map(theirs(from).map(([one, file]) => [file, one.seen]));
  for (const [one, file] of theirs(project)) if (known.get(file)) one.seen = known.get(file);
}
