// A small original background tune and a whoosh, made from scratch so there is nothing to license.
import fs from 'node:fs';

const RATE = 48000;

function writeWav(file, samples) {
  const data = Buffer.alloc(44 + samples.length * 2);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + samples.length * 2, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20); // PCM
  data.writeUInt16LE(1, 22); // mono
  data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2));
  fs.writeFileSync(file, data);
}

// Eight bars of plucked notes that repeat without a gap.
export function writeTune(file) {
  const beat = 60 / 126;
  const chords = [[50, 57, 62, 66], [47, 54, 62, 66], [55, 59, 62, 67], [45, 57, 61, 64], [50, 57, 62, 69], [52, 55, 59, 67], [43, 55, 59, 62], [45, 52, 61, 67]];
  const order = [2, null, 1, 3, null, 2, 3, null]; // eighth notes, with gaps so it skips along
  const out = new Float32Array(Math.round(chords.length * 4 * beat * RATE));
  const pluck = (note, at, volume, length) => {
    const f = 440 * 2 ** ((note - 69) / 12);
    const start = Math.round(at * RATE);
    for (let i = 0; i < length * RATE; i += 1) {
      const t = i / RATE;
      const tone = Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(4 * Math.PI * f * t) * Math.exp(-t * 9) + 0.15 * Math.sin(8 * Math.PI * f * t) * Math.exp(-t * 20);
      out[(start + i) % out.length] += tone * volume * Math.min(1, t * 400) * Math.exp(-t * 7) * Math.min(1, (length - t) * 50);
    }
  };
  chords.forEach((chord, bar) => {
    const at = bar * 4 * beat;
    pluck(chord[0], at, 0.32, 0.8);
    pluck(chord[0] + 7, at + 2 * beat, 0.24, 0.8);
    order.forEach((n, i) => { if (n !== null) pluck(chord[n] + 12, at + (i * beat) / 2, 0.17, 0.6); });
  });
  writeWav(file, out);
}

export function writeWhoosh(file) {
  const length = Math.round(0.28 * RATE);
  const out = new Float32Array(length);
  let low = 0;
  for (let i = 0; i < length; i += 1) {
    const p = i / length;
    low += (0.05 + 0.3 * p) * (Math.random() * 2 - 1 - low);
    out[i] = low * Math.sin(Math.PI * p) ** 2 * 0.8;
  }
  writeWav(file, out);
}
