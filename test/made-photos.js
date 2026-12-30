// Pictures as a Mac and an iPhone save them, made for the tests: a profile of a screen, a file with one in it, and a photo in tiles (HEIC).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const FF = process.env.FFMPEG_PATH || 'ffmpeg';
export const number = (v) => { const b = Buffer.alloc(4); b.writeUInt32BE(v); return b; };
const short = (v) => { const b = Buffer.alloc(2); b.writeUInt16BE(v); return b; };
const word = (text) => Buffer.from(text, 'latin1');

// ---------- Profiles ----------
const fixed = (v) => { const b = Buffer.alloc(4); b.writeInt32BE(Math.round(v * 65536)); return b; };
const xyz = (...v) => Buffer.concat([word('XYZ \0\0\0\0'), ...v.map(fixed)]);
export const formula = (kind, ...v) => Buffer.concat([word('para\0\0\0\0'), Buffer.from([0, kind, 0, 0]), ...v.map(fixed)]);
export const list = (...v) => { const b = Buffer.alloc(12 + 2 * v.length); b.write('curv', 'latin1'); b.writeUInt32BE(v.length, 8); v.forEach((x, i) => b.writeUInt16BE(x, 12 + 2 * i)); return b; };
// The curve of nearly every screen, and what red, green and blue are on those of a Mac or an iPhone and on all others.
export const USUAL = [2.4, 1 / 1.055, 0.055 / 1.055, 1 / 12.92, 0.04045];
const STRONG = [[0.51512, 0.2412, -0.00105], [0.29198, 0.69225, 0.04189], [0.1571, 0.06657, 0.78407]];
export const OTHERS = [[0.43607, 0.22249, 0.01392], [0.38515, 0.71687, 0.09708], [0.14307, 0.06061, 0.7141]];
export function profile({ colours = STRONG, curve = formula(3, ...USUAL), of = 'RGB ' } = {}) {
  const tags = [['wtpt', xyz(0.9642, 1, 0.8249)], ['rXYZ', xyz(...colours[0])], ['gXYZ', xyz(...colours[1])], ['bXYZ', xyz(...colours[2])], ['rTRC', curve], ['gTRC', curve], ['bTRC', curve]];
  let to = 132 + 12 * tags.length;
  const table = tags.map(([name, bytes]) => { const row = Buffer.concat([word(name), number(to), number(bytes.length)]); to += bytes.length; return row; });
  const head = Buffer.alloc(128);
  head.writeUInt32BE(to);
  head.write(`mntr${of}XYZ `, 12, 'latin1');
  head.write('acsp', 36, 'latin1');
  head[8] = 4; // what a browser wants to see in it, too: the edition, and the light that it is meant for
  xyz(0.9642, 1, 0.8249).copy(head, 68, 8);
  return Buffer.concat([head, number(tags.length), ...table, ...tags.map(([, bytes]) => bytes)]);
}
export const SCREEN = profile();
// Puts it into a PNG or JPG, where a Mac or an iPhone puts it.
export function into(file, icc = SCREEN) {
  const bytes = fs.readFileSync(file);
  if (bytes[0] === 0xff) {
    const part = Buffer.concat([word('ICC_PROFILE\0\x01\x01'), icc]);
    fs.writeFileSync(file, Buffer.concat([bytes.subarray(0, 2), Buffer.from([0xff, 0xe2]), short(part.length + 2), part, bytes.subarray(2)]));
  } else {
    const part = Buffer.concat([word('iCCPDisplay\0\0'), zlib.deflateSync(icc)]);
    fs.writeFileSync(file, Buffer.concat([bytes.subarray(0, 33), number(part.length - 4), part, number(zlib.crc32(part)), bytes.subarray(33)]));
  }
  return file;
}
// Says in a JPG that it lies on its side, as a phone does it that was held upright: a quarter turn with the clock is missing.
export function lying(file) {
  const bytes = fs.readFileSync(file);
  const part = Buffer.concat([word('Exif\0\0MM\0*'), number(8), short(1), short(0x112), short(3), number(1), short(6), Buffer.alloc(6)]);
  fs.writeFileSync(file, Buffer.concat([bytes.subarray(0, 2), Buffer.from([0xff, 0xe1]), short(part.length + 2), part, bytes.subarray(2)]));
  return file;
}

// ---------- A photo as an iPhone saves it ----------
const TILE = 512;
const box = (name, ...parts) => { const inside = Buffer.concat(parts); return Buffer.concat([number(inside.length + 8), word(name), inside]); };
const full = (name, version, flags, ...parts) => box(name, number(version * 2 ** 24 + flags), ...parts);
// One tile, packed as a film of one picture (HEVC): how it has to be read, and the picture. Without the program for that both stay empty.
function packed(points, dir) {
  const film = path.join(dir, 'tile.mp4');
  const { status } = spawnSync(FF, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${TILE}x${TILE}`, '-i', '-', '-frames:v', '1', '-vf', 'scale=out_range=pc:out_color_matrix=bt601,format=yuvj420p',
    '-c:v', 'libx265', '-x265-params', 'log-level=none:keyint=1:crf=4:info=0:range=full', '-tag:v', 'hvc1', film], { input: points });
  if (status !== 0) return { how: box('hvcC'), data: Buffer.alloc(8) };
  const all = fs.readFileSync(film);
  const [how, data] = ['hvcC', 'mdat'].map((name) => { const at = all.indexOf(name, 0, 'latin1') - 4; return Buffer.from(all.subarray(at, at + all.readUInt32BE(at))); });
  return { how, data: data.subarray(8) };
}
// points: RGB, one row after the other.   turns: how many quarters against the clock it has to be turned to be upright.
export function phonePhoto(points, width, height, { icc = SCREEN, turns = 0, more = '' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nostalgia-test-photo-'));
  const [across, down] = [width, height].map((v) => Math.ceil(v / TILE));
  const tiles = Array.from({ length: across * down }, (_, n) => {
    const tile = Buffer.alloc(TILE * TILE * 3);
    for (let y = 0; y < TILE; y += 1) for (let x = 0; x < TILE; x += 1) {
      const from = (Math.min(height - 1, Math.floor(n / across) * TILE + y) * width + Math.min(width - 1, (n % across) * TILE + x)) * 3;
      points.copy(tile, (y * TILE + x) * 3, from, from + 3);
    }
    return packed(tile, dir);
  });
  fs.rmSync(dir, { recursive: true, force: true });
  const whole = tiles.length + 1; // the tiles are the things 1, 2, 3 ... in the file, and the picture that is made of them is the last one
  const ids = tiles.map((_, i) => i + 1);
  const about = [tiles[0].how, full('ispe', 0, 0, number(TILE), number(TILE)), full('ispe', 0, 0, number(width), number(height)), box('colr', word('prof'), icc), box('irot', Buffer.from([turns]))];
  const belongs = [...ids.map((id) => [id, [0x81, 2, 4]]), [whole, [3, 4, 0x85]]].map(([id, which]) => Buffer.concat([short(id), Buffer.from([which.length, ...which])]));
  const plan = Buffer.concat([Buffer.from([0, 0, down - 1, across - 1]), short(width), short(height)]);
  const thing = (id, kind, flags) => full('infe', 2, flags, short(id), short(0), word(`${kind}\0`));
  const meta = (from) => {
    let next = from;
    const places = tiles.map(({ data }, i) => { const at = next; next += data.length; return Buffer.concat([short(i + 1), short(0), short(0), short(1), number(at), number(data.length)]); });
    return full('meta', 0, 0, full('hdlr', 0, 0, number(0), word('pict'), Buffer.alloc(13)), full('pitm', 0, 0, short(whole)),
      full('iinf', 0, 0, short(whole), ...ids.map((id) => thing(id, 'hvc1', 1)), thing(whole, 'grid', 0)), full('iref', 0, 0, box('dimg', short(whole), short(ids.length), ...ids.map(short))),
      box('iprp', box('ipco', ...about), full('ipma', 0, 0, number(belongs.length), ...belongs)), box('idat', plan),
      full('iloc', 1, 0, short(0x4400), short(whole), ...places, short(whole), short(1), short(0), short(1), number(0), number(plan.length)), ...(more ? [box('free', word(`${more}\0`))] : []));
  };
  const kind = box('ftyp', word('heic'), number(0), word('mif1heic'));
  return Buffer.concat([kind, meta(kind.length + meta(0).length + 8), box('mdat', ...tiles.map((t) => t.data))]);
}
