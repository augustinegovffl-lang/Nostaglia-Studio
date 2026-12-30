// Files that somebody made elsewhere and brings along: pictures with transparency, sprite sheets, pictures in a row, moving pictures with
// transparency, and 3D figures. Here they are only read. What the app needs to draw them quickly is made beside them, and can be made once
// more at any time, so the file itself never has to be touched. Who keeps them is src/shelf.js.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { atMost } from './ends.js';
import { output, probe } from './film.js';
import { BRANDS } from './phone-photos.js';
import { savePlain } from './screen-colours.js';
import { FFMPEG } from './video.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const LONG = 30 * 60000;
export const MOST_FRAMES = 900;
const LOOKED_AT = 2048; // the longest side of what is measured. Everything found is kept in parts of the whole, so more would not help.

// ---------- What kind of file it is ----------
// Going by the bytes and not by the name, because a wrong ending is common.
const TOLD = {
  psd: 'That is a Photoshop file. Save it there as a PNG with transparency (File, Export), and add that one.',
  zip: 'That is a zip. Double-click it in Finder first, then add the files that were in it.',
  fbx: 'That is an FBX file. The app reads GLB and GLTF. Blender is free and can save it as GLB: File, Export, glTF 2.0.',
  blend: 'That is a Blender file. Save it there as GLB: File, Export, glTF 2.0. Then add the GLB.',
  svg: 'That is an SVG. Open it in the program it comes from, save it as a PNG with transparency, and add that one.',
};
export function formatOf(file) {
  const door = fs.openSync(file, 'r');
  const read = (at, n) => { const b = Buffer.alloc(n); return b.subarray(0, fs.readSync(door, b, 0, n, at)); };
  try {
    const head = read(0, 64);
    const word = (from, to) => head.toString('latin1', from, to);
    if (head.length >= 8 && head.readUInt32BE(0) === 0x89504e47) {
      // A moving PNG says so before its first picture.
      for (let at = 8, part = read(at, 8); part.length === 8 && !['IDAT', 'IEND'].includes(part.toString('latin1', 4)); at += part.readUInt32BE(0) + 12, part = read(at, 8)) {
        if (part.toString('latin1', 4) === 'acTL') return { format: 'png', moves: true };
      }
      return { format: 'png' };
    }
    if (word(0, 4) === 'RIFF' && word(8, 12) === 'WEBP') return { format: 'webp', ...(word(12, 16) === 'VP8X' && head[20] & 2 && { moves: true }) };
    if (word(0, 4) === 'GIF8') return { format: 'gif', moves: true };
    if (head[0] === 0xff && head[1] === 0xd8) return { format: 'jpeg' };
    if (word(0, 4) === 'glTF') return { format: 'glb' };
    if (word(4, 8) === 'ftyp') return BRANDS[word(8, 12)] ? { format: BRANDS[word(8, 12)] } : { format: 'film', moves: true };
    if (['moov', 'mdat', 'wide', 'free', 'skip'].includes(word(4, 8)) || (head.length >= 4 && head.readUInt32BE(0) === 0x1a45dfa3)) return { format: 'film', moves: true };
    if (word(0, 4) === '8BPS') return { format: 'psd' };
    if (word(0, 4) === 'PK\x03\x04') return { format: 'zip' };
    if (word(0, 18) === 'Kaydara FBX Binary') return { format: 'fbx' };
    if (word(0, 7) === 'BLENDER' || (head.length >= 4 && head.readUInt32LE(0) === 0xfd2fb528)) return { format: 'blend' };
    const begin = word(0, 64).replace(/^\xef\xbb\xbf/, '').trimStart();
    if (begin.startsWith('; FBX')) return { format: 'fbx' };
    if (/^(<\?xml|<!--|<svg)/i.test(begin) && /<svg[\s>]/i.test(read(0, 4096).toString('latin1'))) return { format: 'svg' };
    if (begin.startsWith('{')) {
      try {
        const said = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (said.asset?.version && (said.scenes || said.nodes || said.meshes)) return { format: 'gltf', said };
        if (said.frames) return { format: 'atlas', said };
      } catch { /* some other text */ }
    }
    return { format: null };
  } finally {
    fs.closeSync(door);
  }
}
const PICTURES = ['png', 'webp', 'jpeg', 'avif', 'heic'];
export const isPicture = ({ format, moves }) => PICTURES.includes(format) && !moves;

// What to add when the app can't use a file, in words that help.
export const whyNot = ({ format }, name) => TOLD[format] ?? `The app can't read ${name}. It reads PNG, WebP, GIF, JPG, MOV, MP4 and WebM, and GLB or GLTF for 3D figures.`;

// ---------- Reading pictures ----------
// The pictures of a file as raw bytes, one after the other. each(bytes, n) must not keep the bytes. Gives { width, height, count }.
async function readRaw(before, { filter, format }, each) {
  const child = atMost(spawn(FFMPEG(), ['-hide_banner', '-loglevel', 'info', '-nostats', ...before, '-an', '-vf', filter, '-fps_mode', 'passthrough', '-pix_fmt', format, '-f', 'rawvideo', '-'], { stdio: ['ignore', 'pipe', 'pipe'] }), LONG);
  let said = '';
  let size = null;
  const waiting = [];
  let have = 0;
  let count = 0;
  let wrong = null;
  child.stderr.setEncoding('utf8').on('data', (d) => { said = (said + d).slice(-20000); });
  const take = () => {
    size ??= sizeIn(said);
    const one = size && size.width * size.height * (format === 'rgba' ? 4 : 1);
    while (one && have >= one) {
      let whole = waiting[0];
      if (whole.length < one) { whole = Buffer.concat(waiting); waiting.length = 0; waiting.push(whole); }
      each(whole.subarray(0, one), count, size);
      count += 1;
      have -= one;
      if (whole.length === one) waiting.shift(); else waiting[0] = whole.subarray(one);
    }
  };
  child.stdout.on('data', (d) => {
    waiting.push(d);
    have += d.length;
    try { take(); } catch (err) { wrong ??= err; child.kill('SIGKILL'); }
  });
  const code = await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', resolve); });
  if (wrong) throw wrong;
  take();
  if (!count) throw fail('That file could not be read. It may be damaged.');
  if (code !== 0) console.error(said.trim().split('\n').slice(-2).join(' | ')); // some programs leave a broken end, and the pictures before it are fine
  return { ...size, count };
}
const sizeIn = (said) => {
  const [, width, height] = said.match(/Output #0[\s\S]*?rawvideo[^\n]*?[ ,](\d{1,5})x(\d{1,5})[ ,[]/) ?? [];
  return width ? { width: Number(width), height: Number(height) } : null;
};
const SMALLER = (most) => `scale='min(${most},iw)':'min(${most},ih)':force_original_aspect_ratio=decrease:flags=area`;

// A moving WebP says itself how large it is and how long each picture stays. Not every ffprobe can read that.
function movingWebp(file) {
  const door = fs.openSync(file, 'r');
  const read = (at, n) => { const b = Buffer.alloc(n); return b.subarray(0, fs.readSync(door, b, 0, n, at)); };
  try {
    const seconds = [];
    let size = null;
    for (let at = 12, part = read(at, 40); part.length >= 8; at += 8 + part.readUInt32LE(4) + (part.readUInt32LE(4) % 2), part = read(at, 40)) {
      const kind = part.toString('latin1', 0, 4);
      if (kind === 'VP8X') size = { width: part.readUIntLE(12, 3) + 1, height: part.readUIntLE(15, 3) + 1 };
      if (kind === 'ANMF') seconds.push(Math.max(10, part.readUIntLE(20, 3)) / 1000);
    }
    return size && seconds.length ? { before: ['-i', file], ...size, seconds } : null;
  } finally {
    fs.closeSync(door);
  }
}

// How a file has to be opened, how large its pictures are, and when each of them is shown.
export async function openFilm(file) {
  const { format, moves } = formatOf(file);
  const webp = format === 'webp' && moves && movingWebp(file);
  if (webp) return webp;
  const info = JSON.parse(await output(process.env.FFPROBE_PATH || FFMPEG().replace(/ffmpeg([^/]*)$/, 'ffprobe$1'), ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,width,height,avg_frame_rate,duration,color_space:stream_tags=alpha_mode,ALPHA_MODE:stream_side_data=rotation:format=duration:frame=pts_time,best_effort_timestamp_time,duration_time:frame_side_data=rotation', '-of', 'json', file], undefined, undefined, { timeoutMs: 10 * 60000 }).catch(() => '{}'));
  const [film] = info.streams ?? [];
  if (!film) throw fail('There are no pictures in that file.');
  const at = (info.frames ?? []).map((f) => Number(f.pts_time ?? f.best_effort_timestamp_time)).filter(Number.isFinite);
  const [pictures, over] = String(film.avg_frame_rate ?? '0/0').split('/').map(Number);
  const usual = over && pictures ? over / pictures : 0.1;
  // A phone often keeps a picture lying on its side and says beside it how to turn it. FFmpeg does that by itself, so here it only changes the size.
  const turned = [...(info.frames?.[0]?.side_data_list ?? []), ...(film.side_data_list ?? [])].some((d) => Math.abs(Number(d.rotation) % 180) === 90);
  const last = Number(info.frames?.at(-1)?.duration_time) || usual;
  return {
    // FFmpeg's own decoder of VP8 and VP9 leaves the transparency out.
    before: [...({ vp9: ['-c:v', 'libvpx-vp9'], vp8: ['-c:v', 'libvpx'] }[film.codec_name] ?? []), '-i', file],
    width: turned ? film.height : film.width, height: turned ? film.width : film.height, turned: turned || [...(info.frames?.[0]?.side_data_list ?? [])].some((d) => Number(d.rotation)),
    // Files that don't say how their colours are written: large ones use the newer system, as every player takes them.
    matrix: { bt709: 'bt709', smpte170m: 'bt601', bt470bg: 'bt601', bt2020nc: 'bt2020' }[film.color_space] ?? (Math.min(film.width, film.height) >= 700 ? 'bt709' : 'bt601'),
    seconds: at.map((t, i) => (i + 1 < at.length ? Math.max(0.001, at[i + 1] - t) : last)),
  };
}

// ---------- Where something is in a picture ----------
const SEEN = 24; // of 255: fainter than that nobody sees
// What the transparency says: how much is covered, the box around it, and where it stands on the ground. All in parts of the whole picture.
export function measureAlpha(alpha, width, height) {
  const across = new Uint32Array(width);
  const down = new Uint32Array(height);
  let clear = 0;
  for (let y = 0, i = 0; y < height; y += 1) for (let x = 0; x < width; x += 1, i += 1) {
    if (alpha[i] < 128) clear += 1;
    if (alpha[i] < SEEN) continue;
    across[x] += 1;
    down[y] += 1;
  }
  const first = (list, least) => list.findIndex((n) => n >= least);
  const last = (list, least) => { for (let i = list.length - 1; i >= 0; i -= 1) if (list[i] >= least) return i; return -1; };
  const [left, right, top, bottom] = [first(across, 1), last(across, 1), first(down, 1), last(down, 1)];
  if (left < 0) return { clear: 1, box: null, foot: null };
  // A single hair or a speck of dust below the shoes is not what it stands on.
  const sole = Math.max(top, last(down, Math.max(2, (right - left + 1) * 0.02)));
  const band = Math.max(1, Math.round((bottom - top + 1) * 0.035));
  let [from, to] = [width, -1];
  for (let y = Math.max(top, sole - band); y <= sole; y += 1) for (let x = left; x <= right; x += 1) if (alpha[y * width + x] >= 128) { from = Math.min(from, x); to = Math.max(to, x); }
  if (to < 0) [from, to] = [left, right];
  const part = (v) => Math.round(v * 1e5) / 1e5;
  return {
    clear: part(clear / (width * height)), spouts: spoutsIn(alpha, width, height, [left, right, top, bottom]),
    box: [left / width, top / height, (right - left + 1) / width, (bottom - top + 1) / height].map(part),
    foot: { x: part((from + to + 1) / 2 / width), y: part((sole + 1) / height), from: part(from / width), to: part((to + 1) / width) },
  };
}

// Where something runs out of it when it is tipped to its left or to its right: what reaches furthest to that side and up. For a can that is its spout, and
// for something plain its upper corner. { left: { x, y }, right: { x, y } }, in parts of the whole picture.
function spoutsIn(alpha, width, height, [left, right, top, bottom]) {
  const UP = 0.35; // so much counts how high it is, compared with how far aside
  const wide = Math.max(1, right - left);
  const of = (side) => {
    // The outermost point of every row is enough.
    const rows = [];
    for (let y = top; y <= bottom; y += 1) {
      let x = side > 0 ? right : left;
      while (x >= left && x <= right && alpha[y * width + x] < 128) x -= side;
      if (x >= left && x <= right) rows.push({ x, y, far: side * x - UP * y });
    }
    if (!rows.length) return { x: side > 0 ? right : left, y: top };
    // The middle of its end, and not only its most outward point.
    const most = Math.max(...rows.map((r) => r.far));
    const end = rows.filter((r) => r.far > most - 0.03 * wide);
    return { x: end.reduce((sum, r) => sum + r.x, 0) / end.length, y: end.reduce((sum, r) => sum + r.y, 0) / end.length };
  };
  return Object.fromEntries([['left', -1], ['right', 1]].map(([name, side]) => { const p = of(side); return [name, { x: Math.round(((p.x + 0.5) / width) * 1e4) / 1e4, y: Math.round(((p.y + 0.5) / height) * 1e4) / 1e4 }]; }));
}

// Whether a picture is a sheet with many small ones: { columns, rows, count }, or null. The lines between them have to be empty, and what is
// between the lines has to look alike, because a car beside a tree is no sheet.
export function sheetIn(alpha, width, height) {
  const at = (x, y) => alpha[y * width + x] >= SEEN;
  const emptyColumn = Array.from({ length: width }, (_, x) => { for (let y = 0; y < height; y += 1) if (at(x, y)) return false; return true; });
  const emptyRow = Array.from({ length: height }, (_, y) => { for (let x = 0; x < width; x += 1) if (at(x, y)) return false; return true; });
  const splits = (empty) => {
    const n = [];
    for (let k = 1; k <= 32 && empty.length / k >= 8; k += 1) {
      let clear = true;
      for (let i = 1; i < k && clear; i += 1) { const line = Math.round((i * empty.length) / k); clear = empty[line] || empty[line - 1]; }
      if (clear) n.push(k);
    }
    return n;
  };
  let best = null;
  for (const rows of splits(emptyRow)) for (const columns of splits(emptyColumn)) {
    if (rows * columns < 3 || rows * columns > MOST_FRAMES) continue;
    const alike = likeness(alpha, width, height, columns, rows);
    if (alike && (!best || alike.count > best.count)) best = { columns, rows, count: alike.count };
  }
  return best;
}
// How many cells have something in them, when those look alike. The empty ones may only be at the end.
function likeness(alpha, width, height, columns, rows) {
  const N = 16;
  const shapes = [];
  let ended = false;
  for (let row = 0; row < rows; row += 1) for (let column = 0; column < columns; column += 1) {
    const [x0, y0, x1, y1] = [column * width / columns, row * height / rows, (column + 1) * width / columns, (row + 1) * height / rows];
    const shape = new Float32Array(N * N);
    let sum = 0;
    for (let j = 0; j < N * 2; j += 1) for (let i = 0; i < N * 2; i += 1) {
      const seen = alpha[Math.min(height - 1, Math.floor(y0 + ((j + 0.5) / (N * 2)) * (y1 - y0))) * width + Math.min(width - 1, Math.floor(x0 + ((i + 0.5) / (N * 2)) * (x1 - x0)))] >= 128 ? 0.25 : 0;
      shape[(j >> 1) * N + (i >> 1)] += seen;
      sum += seen;
    }
    if (sum < 1) { ended = true; continue; }
    if (ended) return null; // a hole in the middle
    shapes.push({ shape, sum });
  }
  if (shapes.length < 3) return null;
  const same = shapes.slice(1).map((b, i) => {
    const a = shapes[i];
    let both = 0;
    for (let k = 0; k < N * N; k += 1) both += Math.min(a.shape[k], b.shape[k]);
    return both / (a.sum + b.sum - both);
  }).sort((a, b) => a - b);
  return same[Math.floor(same.length / 2)] > 0.42 && same[Math.floor(same.length / 10)] > 0.18 ? { count: shapes.length } : null;
}

// A picture as it is: how large, whether it has transparency, where something is, and whether it looks like a sheet.
export async function measurePicture(file) {
  const { width, height, turned = false } = await openFilm(file);
  let found;
  await readRaw(['-i', file], { filter: `${SMALLER(LOOKED_AT)},format=rgba,alphaextract`, format: 'gray' }, (alpha, n, size) => {
    if (n) return;
    found = measureAlpha(alpha, size.width, size.height);
    found.alpha = found.clear > 0.002;
    if (found.alpha) found.sheet = sheetIn(alpha, size.width, size.height);
  });
  if (!found.box) throw fail('That picture is empty: everything in it is transparent.');
  return { width, height, turned, alpha: found.alpha, ...(found.alpha ? { box: found.box, foot: found.foot, spouts: found.spouts, sheet: found.sheet } : { box: [0, 0, 1, 1], foot: { x: 0.5, y: 1, from: 0.3, to: 0.7 }, sheet: null }) };
}

// ---------- The pictures of a movement ----------
// They are kept all in one file, and beside it a list that says where each begins and how long it stays. The page asks for the few that it needs
// next, see public/composite/frames.js. With transparency they are PNGs, and nothing in them is changed. A film without any is kept as JPEGs,
// because it would need ten times the room.
//
// A PNG is 8 bytes and then parts, each with its length, its name, what is in it and 4 more bytes. The last part is called IEND.
function pngEnds() {
  let [state, left, head, size, end] = ['mark', 8, [], 0, false];
  return (d, done) => {
    for (let at = 0; at < d.length;) {
      if (state === 'part') {
        head.push(d[at]);
        at += 1;
        size += 1;
        if (head.length < 8) continue;
        const part = Buffer.from(head);
        [state, left, head, end] = ['inside', part.readUInt32BE(0) + 4, [], part.toString('latin1', 4) === 'IEND'];
      } else {
        const n = Math.min(left, d.length - at);
        at += n;
        left -= n;
        size += n;
        if (left) continue;
        if (end) { done(size); [state, left, size, end] = ['mark', 8, 0, false]; } else state = 'part';
      }
    }
  };
}
// A JPEG ends with the two bytes ff d9, which never stand next to each other before.
function jpegEnds() {
  let [size, ff] = [0, false];
  return (d, done) => {
    for (let at = 0; at < d.length; at += 1) {
      size += 1;
      if (ff && d[at] === 0xd9) { done(size); size = 0; }
      ff = d[at] === 0xff;
    }
  };
}
// Gives how many bytes each picture has.
async function pack(args, target, solid) {
  const child = atMost(spawn(FFMPEG(), ['-hide_banner', '-loglevel', 'error', ...args, '-an', '-fps_mode', 'passthrough', ...(solid ? ['-c:v', 'mjpeg', '-q:v', '2'] : ['-c:v', 'png']), '-f', 'image2pipe', '-'], { stdio: ['ignore', 'pipe', 'pipe'] }), LONG);
  const out = fs.createWriteStream(target);
  const written = new Promise((resolve, reject) => { out.on('finish', resolve); out.on('error', reject); });
  const sizes = [];
  const split = solid ? jpegEnds() : pngEnds();
  let said = '';
  child.stderr.on('data', (d) => { said = (said + d).slice(-2000); });
  child.stdout.on('data', (d) => {
    split(d, (size) => sizes.push(size));
    if (!out.write(d)) { child.stdout.pause(); out.once('drain', () => child.stdout.resume()); }
  });
  const code = await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', resolve); });
  out.end();
  await written;
  if (!sizes.length) throw fail(`The pictures of this movement could not be read. ${said.trim().split('\n').pop() ?? ''}`.trim());
  if (code !== 0) console.error(said.trim().split('\n').pop());
  return sizes;
}
// name: the beginning of both files. The box is in points of the picture that they are cut from.
async function keepMovement({ args, dir, name, seconds, whole, box, solid = false }) {
  const file = `${name}.frames`;
  const list = `${name}.json`;
  try {
    const sizes = await pack(args, path.join(dir, file), solid);
    let at = 0;
    const frames = sizes.map((bytes, i) => { const one = [at, bytes, Math.round((seconds[i] ?? seconds.at(-1) ?? 1 / 12) * 1e6) / 1e6]; at += bytes; return one; });
    fs.writeFileSync(path.join(dir, list), JSON.stringify({ width: box[2], height: box[3], whole, box, frames }));
    return { file, list, box, count: frames.length };
  } catch (err) {
    for (const f of [file, list]) fs.rmSync(path.join(dir, f), { force: true });
    throw err;
  }
}
// The box around everything that is ever seen of a movement, and where it stands.
async function measureMovement(before, filter = '') {
  let most = null;
  const feet = [];
  let size = null;
  await readRaw(before, { filter: `${filter}${SMALLER(LOOKED_AT / 2)},format=rgba,alphaextract`, format: 'gray' }, (alpha, n, s) => {
    size = s;
    most ??= new Uint8Array(alpha.length);
    for (let i = 0; i < alpha.length; i += 1) if (alpha[i] > most[i]) most[i] = alpha[i];
    const { foot } = measureAlpha(alpha, s.width, s.height);
    if (foot) feet.push(foot);
    if (n >= MOST_FRAMES) throw fail(`That movement has more than ${MOST_FRAMES} pictures. Cut it shorter first.`);
  });
  const { clear, box } = measureAlpha(most, size.width, size.height);
  if (!box) throw fail('Everything in that file is transparent.');
  const middle = (key) => [...feet].map((f) => f[key]).sort((a, b) => a - b)[Math.floor(feet.length / 2)];
  // It stands where the lowest picture of the movement stands, for example with the foot that carries it.
  const y = [...feet].map((f) => f.y).sort((a, b) => a - b)[Math.floor(feet.length * 0.9)];
  return { alpha: clear > 0.002, box, foot: { x: middle('x'), y, from: middle('from'), to: middle('to') } };
}
const inPoints = ([x, y, w, h], width, height, more = 2) => {
  const [x0, y0] = [Math.max(0, Math.floor(x * width) - more), Math.max(0, Math.floor(y * height) - more)];
  return [x0, y0, Math.min(width, Math.ceil((x + w) * width) + more) - x0, Math.min(height, Math.ceil((y + h) * height) + more) - y0];
};
const cropTo = ([x, y, w, h]) => `format=rgba,crop=${w}:${h}:${x}:${y}`;

// ---------- Each kind ----------
// Moving pictures: GIF, moving PNG and WebP, WebM and MOV. dir, name: where the working copy goes.
export async function readClip(file, { dir, name, fps = null }) {
  const film = await openFilm(file);
  if (film.seconds.length > MOST_FRAMES) throw fail(`That movement has ${film.seconds.length} pictures, and the app takes up to ${MOST_FRAMES}. Cut it shorter first.`);
  const found = await measureMovement(film.before);
  const box = found.alpha ? inPoints(found.box, film.width, film.height) : [0, 0, film.width, film.height];
  const filter = found.alpha ? cropTo(box) : `scale=in_color_matrix=${film.matrix}:out_color_matrix=bt601:out_range=full,format=yuvj420p`;
  const made = await keepMovement({ args: [...film.before, '-vf', filter], dir, name, seconds: fps ? [1 / fps] : film.seconds, whole: [film.width, film.height], box, solid: !found.alpha });
  const { audio } = await probe(file).catch(() => ({}));
  return { width: film.width, height: film.height, ...found, made, frames: made.count, seconds: total(film.seconds, made.count, fps), ...(audio && { speaks: true }) };
}
const total = (seconds, count, fps) => Math.round((fps ? count / fps : Array.from({ length: count }, (_, i) => seconds[i] ?? seconds.at(-1)).reduce((a, b) => a + b, 0)) * 1000) / 1000;

// Pictures in a row: files with a number in their name. list: a file for their names, which is only needed as long as they are read.
export function inARow(files, list, fps) {
  fs.writeFileSync(list, files.map((f) => `file '${path.resolve(f).replaceAll("'", "'\\''")}'\nduration ${1 / fps}\n`).join(''));
  return ['-f', 'concat', '-safe', '0', '-i', list];
}
export async function readSequence(files, { dir, name, fps = 12 }) {
  if (files.length > MOST_FRAMES) throw fail(`These are ${files.length} pictures, and the app takes up to ${MOST_FRAMES} for one movement.`);
  const { width, height } = await openFilm(files[0]);
  const list = path.join(dir, `${name}.txt`);
  const before = inARow(files, list, fps);
  // Pictures of different sizes are put onto the size of the first one, with the same lower middle.
  const same = `format=rgba,scale=w='min(${width},iw)':h='min(${height},ih)':force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:oh-ih:color=black@0,`;
  try {
    const found = await measureMovement(before, same);
    const box = inPoints(found.box, width, height);
    const made = await keepMovement({ args: [...before, '-vf', `${same}${cropTo(box)}`, '-frames:v', String(files.length)], dir, name, seconds: [1 / fps], whole: [width, height], box });
    return { width, height, ...found, made, frames: made.count, seconds: total([], made.count, fps) };
  } finally {
    fs.rmSync(list, { force: true });
  }
}

// One picture with many small ones, in rows. grid: { columns, rows, count }.
export async function readSheet(file, { dir, name, grid, fps = 12 }) {
  const { width, height } = await openFilm(file);
  const [columns, rows] = [grid.columns, grid.rows];
  const count = Math.min(grid.count || columns * rows, columns * rows);
  const [w, h] = [Math.floor(width / columns), Math.floor(height / rows)];
  if (w < 4 || h < 4) throw fail('With so many columns and rows, each picture would be smaller than 4 points.');
  // Each one is cut out at whole points, so nothing in it is changed.
  const one = `format=rgba,loop=loop=${count}:size=1:start=0,setpts=N/${fps}/TB,trim=end_frame=${count},crop=${w}:${h}:'trunc(mod(n,${columns})*iw/${columns})':'trunc(floor(n/${columns})*ih/${rows})',`;
  const found = await measureMovement(['-i', file], one);
  const box = inPoints(found.box, w, h);
  const made = await keepMovement({ args: ['-i', file, '-vf', `${one}${cropTo(box)}`, '-frames:v', String(count)], dir, name, seconds: [1 / fps], whole: [w, h], box });
  return { width: w, height: h, ...found, made, frames: made.count, seconds: total([], made.count, fps) };
}

// ---------- What belongs together ----------
const NUMBERED = /^(.*?)[\s._-]*\(?(\d{1,6})\)?$/;
// The files that somebody chose at once, sorted into what they are: [{ kind, name, files }]. kind: picture, sequence, clip or model. A sheet
// is only seen when the picture is read. files: [{ file, name }]
export function groupFiles(files) {
  const known = files.map((f) => ({ ...f, ...formatOf(f.file), stem: f.name.replace(/\.[^.]+$/, '') }));
  const groups = [];
  const used = new Set();
  const take = (kind, name, list, more = {}) => { groups.push({ kind, name: called(name), files: list.map(({ file, name: n }) => ({ file, name: n })), ...more }); for (const f of list) used.add(f); };
  for (const f of known) if (f.format === 'glb') take('model', f.stem, [f]);
  for (const f of known) if (f.format === 'gltf') {
    const wants = [...(f.said.buffers ?? []), ...(f.said.images ?? [])].map((x) => x.uri).filter((uri) => uri && !uri.startsWith('data:')).map((uri) => path.basename(decodeURIComponent(uri)));
    const missing = wants.filter((n) => !known.some((x) => x.name === n));
    if (missing.length) throw fail(`${f.name} needs ${missing.length === 1 ? 'another file' : 'other files'} that came with it: ${missing.slice(0, 4).join(', ')}. Choose all of them together.`);
    take('model', f.stem, [f, ...known.filter((x) => wants.includes(x.name))]);
  }
  for (const f of known) if (f.moves && !used.has(f)) take('clip', f.stem, [f]);
  const pictures = known.filter((f) => isPicture(f) && !used.has(f));
  const rows = new Map();
  for (const f of pictures) {
    const [, stem, n] = f.stem.match(NUMBERED) ?? [];
    if (n === undefined) continue;
    const key = `${stem}|${f.format}`;
    rows.set(key, [...(rows.get(key) ?? []), { f, n: Number(n), stem }]);
  }
  for (const row of rows.values()) {
    row.sort((a, b) => a.n - b.n);
    // Three pictures called front 1, front 2 and front 3 can be anything, so it takes more to be sure.
    const whole = row.every((x, i) => i === 0 || x.n - row[i - 1].n <= 2) && new Set(row.map((x) => x.n)).size === row.length;
    if (row.length >= 4 && whole) take('sequence', row[0].stem || 'Movement', row.map((x) => x.f));
  }
  for (const f of pictures) if (!used.has(f)) take('picture', f.stem, [f]);
  const [strange] = known.filter((f) => !used.has(f) && f.format !== 'atlas');
  if (strange && !groups.length) throw fail(whyNot(strange, strange.name));
  return { groups, left: known.filter((f) => !used.has(f)).map((f) => ({ name: f.name, why: f.format === 'atlas' ? null : whyNot(f, f.name) })).filter((f) => f.why) };
}
// A name that somebody can read, from the name of a file.
export function called(stem) {
  const words = String(stem).replace(/[_\-.]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim().slice(0, 40).trim();
  return words ? words[0].toUpperCase() + words.slice(1) : 'New';
}
// Whether a name says nothing about what is in the file, because a phone, a camera or a computer has given it: IMG 4417, DSC 0012, Screenshot 2026 12 30 at 3.30 PM,
// image (3), or only numbers.
const GIVEN = new Set('img image images photo photos foto picture pic pict dsc dscn dscf dcim pxl vid mvi screen shot screenshot screenshots snapshot capture cleanshot simulator bildschirmfoto bild whatsapp whats app fb received download downloaded unnamed untitled unbenannt clipboard pasted copy new edited export at um uhr am pm'.split(' '));
const NUMBERED_KEY = /^[0-9a-f]{8}([ -][0-9a-f]{4}){3}[ -][0-9a-f]{12}$/i; // such as 3F2504E0-4F89-11D3-9A0C-0305E82C3301
export const saysNothing = (name) => NUMBERED_KEY.test(name) || name.toLowerCase().split(/[^\p{L}\p{N}]+/u).every((word) => !word || GIVEN.has(word.replace(/\d+$/, '')) || /^([a-z]\d\d)?\d+$/.test(word));

// A picture that not every browser can show, or whose colours were saved for one certain screen, as one that looks the same everywhere. like: see savePlain.
export const convertPicture = async (file, target, like = file) => {
  const out = target.endsWith('.jpg') ? ['-q:v', '1', '-pix_fmt', 'yuvj444p'] : [];
  const unread = () => fail('That picture could not be read. Save it as a PNG or JPG first.');
  if (await savePlain(file, target, { out, like }).catch(() => { throw unread(); })) return;
  const child = atMost(spawn(FFMPEG(), ['-y', '-hide_banner', '-loglevel', 'error', '-i', file, '-frames:v', '1', ...out, target], { stdio: ['ignore', 'ignore', 'pipe'] }), 120000);
  await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', (code) => (code === 0 ? resolve() : reject(unread()))); });
};
// A small picture for the list, with its transparency.
export const thumbOf = async (before, target, filter = '') => {
  const child = atMost(spawn(FFMPEG(), ['-y', '-hide_banner', '-loglevel', 'error', ...before, '-vf', `${filter}format=rgba,scale=360:360:force_original_aspect_ratio=decrease:flags=area`, '-frames:v', '1', target], { stdio: ['ignore', 'ignore', 'pipe'] }), 120000);
  await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', (code) => (code === 0 ? resolve() : reject(fail('That picture could not be read.')))); });
};
// The same on plain grey, cut to what is in it. box: [x, y, w, h] in parts of the picture.
export const onGrey = async (before, target, [x, y, w, h]) => {
  // rgba twice, because without the second one FFmpeg leaves the transparency out when it makes a picture larger, and everything around it gets black.
  const cut = `format=rgba,crop=max(8\\,iw*${w}):max(8\\,ih*${h}):iw*${x}:ih*${y},scale=1536:1536:force_original_aspect_ratio=decrease:flags=lanczos,format=rgba,pad=iw*1.12:ih*1.12:(ow-iw)/2:(oh-ih)/2:color=black@0`;
  const child = atMost(spawn(FFMPEG(), ['-y', '-hide_banner', '-loglevel', 'error', ...before, '-filter_complex', `[0:v]${cut},split[a][b];[b]drawbox=t=fill:c=0x808080:replace=1,format=rgb24[grey];[grey][a]overlay=format=rgb`, '-frames:v', '1', target], { stdio: ['ignore', 'ignore', 'pipe'] }), 120000);
  await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', (code) => (code === 0 ? resolve() : reject(fail('That picture could not be read.')))); });
};
