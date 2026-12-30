// Photos as an iPhone saves them (HEIC). The picture lies in the file in many small tiles, and beside them stands how they belong together and how the whole
// has to be turned. FFmpeg puts them together since version 8.1, but does nothing else in the same step: it changes no size and hands over no points. The Mac
// itself knows such photos too. So the app first makes a plain picture out of one and works with that, and the photo itself stays as it is.
import fs from 'node:fs';
import { sizeOf } from './pixels.js';
import { profileIn } from './screen-colours.js';
import { FFMPEG, run } from './video.js';

// The kinds of pictures that begin like a film, by the four letters after "ftyp". An AVIF is made in the same way, but only a very large one comes in tiles.
export const BRANDS = { avif: 'avif', avis: 'avif', heic: 'heic', heix: 'heic', hevc: 'heic', mif1: 'heic', msf1: 'heic' };
const BEGINNING = 2 ** 18; // what is told about the picture stands before the picture
function beginningOf(file) {
  const all = Buffer.alloc(BEGINNING);
  const door = fs.openSync(file, 'r');
  try { return all.subarray(0, fs.readSync(door, all, 0, BEGINNING, 0)); } finally { fs.closeSync(door); }
}
function inTiles(head) {
  const kind = head.toString('latin1', 4, 8) === 'ftyp' && BRANDS[head.toString('latin1', 8, 12)];
  return kind === 'heic' || (kind === 'avif' && head.includes('\0grid\0', 0, 'latin1'));
}
export const isPhonePhoto = (file) => inTiles(beginningOf(file));

// How large the whole picture is, the longer side first. Everything else in the file is smaller: its tiles, a small copy for lists, or how far away things are.
function wholeIn(head) {
  let whole = [0, 0];
  for (let at = head.indexOf('ispe', 0, 'latin1'); at >= 0 && at + 16 <= head.length; at = head.indexOf('ispe', at + 4, 'latin1')) {
    const [w, h] = [head.readUInt32BE(at + 8), head.readUInt32BE(at + 12)];
    if (w * h > whole[0] * whole[1]) whole = [Math.max(w, h), Math.min(w, h)];
  }
  return whole;
}
async function unpack(file, png) {
  const head = beginningOf(file);
  const whole = wholeIn(head);
  const ways = [[FFMPEG(), ['-y', '-hide_banner', '-loglevel', 'error', '-nostdin', '-i', file, '-frames:v', '1', '-update', '1', png]], ['sips', ['-s', 'format', 'png', file, '--out', png]]];
  // Only the Mac's own program keeps what is see-through in such a file.
  if (/auxid:1\0|auxiliary:alpha\0/.test(head.toString('latin1'))) ways.reverse();
  const wrong = [];
  for (const [program, args] of ways) {
    fs.rmSync(png, { force: true });
    try {
      await run(program, args);
      const is = await sizeOf(png);
      // An older FFmpeg takes the first tile for the whole picture. That would be worse than no picture.
      if (is && Math.max(is.width, is.height) > 0.75 * whole[0] && Math.min(is.width, is.height) > 0.75 * whole[1]) return;
      wrong.push(`${program} read ${is?.width} x ${is?.height} of ${whole.join(' x ')}`);
    } catch (err) { wrong.push(err.message); }
  }
  console.error(`A photo that nobody could read: ${wrong.join(' | ')}`);
  throw Object.assign(new Error('That photo could not be read. Open it in Preview, choose File and Export, save it as a PNG or JPG, and add that one.'), { status: 400 });
}

// Gives work a picture that FFmpeg can do everything with: the photo as a PNG, which is there only until then, or the file itself when it is any other picture.
// like: the file that says for which screen its colours were saved, see savePlain.
export async function unpacked(file, work) {
  if (!isPhonePhoto(file)) return work(file, file);
  const png = `${file}.png`;
  try {
    await unpack(file, png);
    return await work(png, profileIn(png) ? png : file);
  } finally { fs.rmSync(png, { force: true }); }
}
