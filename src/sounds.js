// An original background tune and a whoosh, made from scratch so there is nothing to license.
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

// A calm piano piece, sixteen slow bars that repeat without a gap.
function piano() {
  const beat = 60 / 76;
  const chords = [
    [38, 57, 61, 66], [35, 54, 57, 62], [43, 54, 59, 62], [45, 52, 59, 61], [42, 57, 61, 64], [35, 57, 62, 64], [40, 55, 59, 66], [45, 55, 59, 64],
    [43, 57, 59, 66], [42, 54, 57, 61], [40, 54, 55, 59], [45, 52, 57, 62], [38, 54, 57, 64], [47, 54, 57, 61], [43, 50, 59, 66], [45, 55, 57, 64],
  ];
  // [bar, beat, note]: a sparse melody with room to breathe.
  const melody = [
    [0, 1, 78], [0, 2.5, 76], [1, 0.5, 73], [2, 1, 71], [2, 2, 74], [2, 3.5, 78], [3, 1, 76], [4, 1.5, 81], [4, 3, 80], [5, 0.5, 78], [6, 1, 74], [6, 2.5, 71], [7, 1, 73],
    [8, 1, 83], [8, 2.5, 81], [9, 1, 78], [10, 0.5, 79], [10, 2, 78], [10, 3, 74], [11, 1, 76], [12, 1.5, 78], [12, 2.5, 81], [13, 1, 85], [14, 0.5, 83], [14, 2.5, 78], [15, 1, 76],
  ];
  const out = new Float32Array(Math.round(chords.length * 4 * beat * RATE));
  const key = (note, at, volume, length) => {
    const f = 440 * 2 ** ((note - 69) / 12);
    const start = Math.round(at * RATE);
    const partials = [1, 2, 3, 4].map((n) => ({ w: 2 * Math.PI * f * n * (1 + 0.0002 * n * n), level: [1, 0.32, 0.1, 0.04][n - 1], fade: 0.9 * n ** 1.3 * (f / 260) ** 0.4 }));
    for (let i = 0; i < length * RATE; i += 1) {
      const t = i / RATE;
      let tone = 0;
      for (const p of partials) tone += Math.sin(p.w * t) * p.level * Math.exp(-t * p.fade);
      out[(start + i) % out.length] += tone * volume * Math.min(1, t * 90) * Math.min(1, (length - t) * 3);
    }
  };
  chords.forEach(([low, ...high], bar) => {
    const at = bar * 4 * beat;
    key(low, at, 0.2, 5);
    high.forEach((note, i) => key(note, at + (0.5 + i * 0.5) * beat, 0.1, 4));
    key(high[1], at + 2.5 * beat, 0.07, 3.5);
  });
  for (const [bar, at, note] of melody) key(note, (bar * 4 + at) * beat, 0.13, 4);
  return room(out);
}

export const writeTune = (file) => writeWav(file, piano());

// Echoes that blur into each other, like a large quiet room. The end rings on into the start.
function room(dry) {
  const n = dry.length;
  const wet = new Float32Array(n);
  for (const [ms, keep] of [[43, 0.8], [53, 0.78], [67, 0.75], [79, 0.72]]) {
    const gap = Math.round((ms / 1000) * RATE);
    const line = new Float32Array(n);
    let soft = 0;
    for (let i = 0; i < 2 * n; i += 1) {
      const k = i % n;
      soft += 0.35 * (line[(k - gap + n) % n] - soft);
      line[k] = dry[k] + soft * keep;
      if (i >= n) wet[k] += (line[k] - dry[k]) * 0.2;
    }
  }
  const mixed = dry.map((s, i) => s + wet[i]);
  // Round off the peaks, so the tune is even.
  const loud = Math.sqrt(mixed.reduce((sum, v) => sum + v * v, 0) / n);
  return mixed.map((v) => Math.tanh((v / loud) * 0.13 * 1.2) / 1.2);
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
