// Pictures whose colours were saved for one certain screen. A Mac writes a screenshot, and an iPhone a photo, for its own screen, which can show stronger colours
// than others. The numbers in such a file are smaller for the same red, and a profile (ICC) in it says what they stand for. A browser reads that. FFmpeg, OpenCV
// and the picture AI take the bare numbers, and then the strong red of a car comes out dull. So the app works with a copy whose numbers mean the same colours to
// every program (sRGB), and the file itself stays as it is.
//
// The profiles of screens and cameras are read: one curve for each of the three colours, and what red, green and blue are. Those of printers are large tables, and
// a picture with one of them is taken as it is.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import zlib from 'node:zlib';
import { atMost } from './ends.js';
import { FFMPEG } from './video.js';

// ---------- The profile in a file ----------
const BEGINNING = 2 ** 20; // it stands before the picture itself
// As bytes, or null. In a PNG it is packed. In all others it lies there as it is, and is known by the letters "acsp" in its head.
export function profileIn(file) {
  const all = Buffer.alloc(BEGINNING);
  const door = fs.openSync(file, 'r');
  let head;
  try { head = all.subarray(0, fs.readSync(door, all, 0, BEGINNING, 0)); } finally { fs.closeSync(door); }
  const is = (icc) => icc.length > 132 && icc.toString('latin1', 36, 40) === 'acsp' && icc.toString('latin1', 16, 24) === 'RGB XYZ ';
  if (head.length > 8 && head.readUInt32BE(0) === 0x89504e47) {
    for (let at = 8; at + 8 < head.length;) {
      const [size, name] = [head.readUInt32BE(at), head.toString('latin1', at + 4, at + 8)];
      if (name === 'IDAT') return null;
      if (name === 'iCCP') {
        const part = head.subarray(at + 8, at + 8 + size);
        try { const icc = zlib.inflateSync(part.subarray(part.indexOf(0) + 2), { maxOutputLength: 2 ** 23 }); return is(icc) ? icc : null; } catch { return null; }
      }
      at += size + 12;
    }
    return null;
  }
  for (let at = head.indexOf('acsp', 0, 'latin1'); at >= 0; at = head.indexOf('acsp', at + 4, 'latin1')) {
    if (at < 36) continue;
    const icc = head.subarray(at - 36, at - 36 + head.readUInt32BE(at - 36));
    // A larger one is cut into pieces in a JPEG. Only printers have such large ones.
    if (is(icc) && icc.length === icc.readUInt32BE(0) && icc.length < 60000) return icc;
  }
  return null;
}

// ---------- What it says ----------
const fixed = (b, at) => b.readInt32BE(at) / 65536;
// From a number in the file, 0 to 1, to how much light it stands for.
function curveOf(tag) {
  const kind = tag.toString('latin1', 0, 4);
  if (kind === 'curv') {
    const n = tag.readUInt32BE(8);
    if (n === 0) return (v) => v;
    if (n === 1) return (v) => v ** (tag.readUInt16BE(12) / 256);
    return (v) => { const x = v * (n - 1); const i = Math.min(n - 2, Math.floor(x)); const [a, b] = [i, i + 1].map((k) => tag.readUInt16BE(12 + 2 * k) / 65535); return a + (b - a) * (x - i); };
  }
  if (kind !== 'para') throw new Error(`A curve of the kind ${kind}`);
  const how = tag.readUInt16BE(8);
  const [g, a = 1, b = 0, c = 0, d = null, e = 0, f = 0] = Array.from({ length: [1, 3, 4, 5, 7][how] }, (_, i) => fixed(tag, 12 + 4 * i));
  const power = (v) => Math.max(0, a * v + b) ** g;
  return [power, power, (v) => power(v) + c, (v) => (v >= d ? power(v) : c * v), (v) => (v >= d ? power(v) + e : c * v + f)][how];
}
// What red, green and blue are in sRGB, in light that is seen on paper (D50), as every profile says it. The same numbers as in browsers.
const SCREEN = [[0.436065674, 0.385147095, 0.143066406], [0.222488403, 0.716873169, 0.06060791], [0.013916016, 0.097076416, 0.714096069]];
function turned([[a, b, c], [d, e, f], [g, h, i]]) {
  const [x, y, z] = [e * i - f * h, f * g - d * i, d * h - e * g];
  const all = a * x + b * y + c * z;
  return [[x, c * h - b * i, b * f - c * e], [y, a * i - c * g, c * d - a * f], [z, b * g - a * h, a * e - b * d]].map((row) => row.map((v) => v / all));
}
const STEPS = 65535;
let numbers = null; // how much light becomes which number in the end
const numberOf = () => (numbers ??= Uint8Array.from({ length: STEPS + 1 }, (_, i) => { const v = i / STEPS; return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); }));

// Gives a function that changes points in their place: red, green and blue of each, and maybe how solid it is, so each has three or four bytes. Null when nothing
// has to be changed, because the numbers mean the same already, or when the profile can't be read.
export function plainFrom(icc) {
  if (!icc) return null;
  let to;
  try {
    const tags = new Map(Array.from({ length: icc.readUInt32BE(128) }, (_, i) => { const [at, size] = [icc.readUInt32BE(136 + 12 * i), icc.readUInt32BE(140 + 12 * i)]; return [icc.toString('latin1', 132 + 12 * i, 136 + 12 * i), icc.subarray(at, at + size)]; }));
    const light = ['rTRC', 'gTRC', 'bTRC'].map((name) => { const curve = curveOf(tags.get(name)); return Float64Array.from({ length: 256 }, (_, v) => Math.min(1, Math.max(0, curve(v / 255)))); });
    const own = ['rXYZ', 'gXYZ', 'bXYZ'].map((name) => [8, 12, 16].map((at) => fixed(tags.get(name), at)));
    to = pointsWith(light, turned(SCREEN).map((row) => own.map((colour) => row.reduce((sum, v, k) => sum + v * colour[k], 0))));
  } catch { return null; }
  // A few numbers that are one or two steps away are nothing that anybody sees.
  const some = Buffer.from([0, 64, 128, 192, 255].flatMap((r, _, all) => all.flatMap((g) => all.flatMap((b) => [r, g, b]))));
  const was = Buffer.from(some);
  to(some, 3);
  return some.some((v, i) => Math.abs(v - was[i]) > 2) ? to : null;
}
function pointsWith([red, green, blue], [[a, b, c], [d, e, f], [g, h, i]]) {
  if (![a, b, c, d, e, f, g, h, i].every(Number.isFinite)) throw new Error('No colours in it');
  const number = numberOf();
  const step = (v) => (v <= 0 ? 0 : v >= 1 ? STEPS : Math.round(v * STEPS));
  return (points, bytes = 4) => {
    for (let at = 0; at + 2 < points.length; at += bytes) {
      const [r, s, t] = [red[points[at]], green[points[at + 1]], blue[points[at + 2]]];
      points[at] = number[step(a * r + b * s + c * t)];
      points[at + 1] = number[step(d * r + e * s + f * t)];
      points[at + 2] = number[step(g * r + h * s + i * t)];
    }
  };
}
export const hasOwnColours = (file) => !!plainFrom(profileIn(file));

// ---------- The copy ----------
// A PNG with a list of at most 256 colours. FFmpeg can't tell beforehand whether one of them is see-through.
function hasFewColours(file) {
  const head = Buffer.alloc(26);
  const door = fs.openSync(file, 'r');
  try { fs.readSync(door, head, 0, 26, 0); } finally { fs.closeSync(door); }
  return head.readUInt32BE(0) === 0x89504e47 && head[25] === 3;
}
// Saves a picture so that its numbers mean the same colours to every program. out: what FFmpeg does with it on the way, such as ['-vf', 'scale=…'].
// like: the file whose profile it follows, for something that was made out of that one's bare numbers. Gives false when nothing had to be done.
export async function savePlain(file, target, { out = [], like = file } = {}) {
  const change = plainFrom(profileIn(like));
  if (!change) return false;
  const go = (args, stdio) => {
    const child = atMost(spawn(FFMPEG(), ['-y', '-hide_banner', '-loglevel', 'error', ...args], { stdio }), 120000);
    let said = '';
    child.stderr.on('data', (d) => { said = (said + d).slice(-2000); });
    return [child, new Promise((resolve, reject) => { child.on('error', reject); child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(said.trim() || `FFmpeg ended with ${code}`)))); })];
  };
  // PAM is a few words about the size, and then the points as they are. Only pictures that can be see-through keep the fourth byte.
  const [reader, read] = go(['-nostdin', '-i', file, '-frames:v', '1', '-vf', hasFewColours(file) ? 'format=rgba' : 'format=rgba|rgb24', '-c:v', 'pam', '-f', 'image2pipe', '-'], ['ignore', 'pipe', 'pipe']);
  const [writer, written] = go(['-f', 'pam_pipe', '-i', '-', ...out, '-frames:v', '1', target], ['pipe', 'ignore', 'pipe']);
  let [rest, bytes] = [Buffer.alloc(0), null];
  const points = new Transform({
    transform(chunk, _, done) {
      let all = rest.length ? Buffer.concat([rest, chunk]) : chunk;
      if (!bytes) {
        const end = all.indexOf('ENDHDR\n', 0, 'latin1') + 7;
        if (end < 7) { rest = all; return done(); }
        this.push(all.subarray(0, end));
        [all, bytes] = [all.subarray(end), Number(all.toString('latin1', 0, end).match(/DEPTH (\d)/)[1])];
      }
      const whole = all.length - (all.length % bytes);
      rest = Buffer.from(all.subarray(whole));
      const now = all.subarray(0, whole);
      change(now, bytes);
      return done(null, now);
    },
  });
  await Promise.all([pipeline(reader.stdout, points, writer.stdin), read, written]);
  return true;
}
