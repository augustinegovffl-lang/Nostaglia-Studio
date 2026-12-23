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

// A dreamy bedroom loop: soft synth chords that drift in and out of tune like an old tape, a round
// bass, and quiet brushed drums a little behind the beat.
function synth() {
  const beat = 60 / 92;
  const chords = [
    [39, 58, 62, 65, 67], [36, 58, 63, 65, 67], [44, 56, 60, 63, 67], [41, 56, 60, 63, 67],
    [39, 58, 62, 65, 70], [43, 58, 62, 65, 69], [44, 60, 63, 67, 70], [46, 56, 60, 63, 65],
  ];
  // [bar, beat, note, beats long]: one little hook that comes back, with a different ending each time.
  const hook = [[0, 0, 75, 0.5], [0, 0.5, 79, 0.5], [0, 1.5, 82, 0.5], [0, 2, 79, 0.75], [0, 3, 77, 0.5], [0, 3.5, 79, 1]];
  const endings = [
    [[1, 1, 75, 0.5], [1, 1.5, 74, 0.5], [1, 2, 70, 1.5]],
    [[1, 1, 72, 0.5], [1, 1.5, 75, 0.5], [1, 2, 77, 1.5]],
    [[1, 1, 82, 0.5], [1, 1.5, 81, 0.5], [1, 2, 77, 1.5]],
    [[1, 0.5, 77, 0.5], [1, 1, 75, 0.5], [1, 1.5, 74, 0.5], [1, 2, 72, 0.75], [1, 3, 74, 0.75]],
  ];
  const melody = endings.flatMap((ending, n) => [...hook, ...ending].map(([bar, ...rest]) => [bar + n * 2, ...rest]));
  const bars = chords.length * 2; // the second time round, the hook only answers in every other pair of bars
  const total = bars * 4 * beat;
  const out = new Float32Array(Math.round(total * RATE));
  // The drift fits a whole number of times in the loop, so its end meets its start.
  const drift = (t) => 1 + 0.0032 * Math.sin((2 * Math.PI * 19 * t) / total) + 0.0011 * Math.sin((2 * Math.PI * 141 * t) / total);
  const note = (pitch, at, length, volume, { attack = 0.03, bright = 3, release = 0.25, spread = 0.0028 } = {}) => {
    const f = 440 * 2 ** ((pitch - 69) / 12);
    const start = Math.round(at * RATE);
    const phases = [0, 0.37, 0.71];
    for (let i = 0; i < (length + release) * RATE; i += 1) {
      const t = i / RATE;
      const step = (f * drift(at + t)) / RATE;
      let tone = 0;
      for (let v = 0; v < 3; v += 1) {
        phases[v] += step * (1 + (v - 1) * spread);
        // A few harmonics of a triangle-like wave that get softer as the note goes on.
        for (let h = 1; h <= 4; h += 1) tone += (Math.sin(2 * Math.PI * h * phases[v]) / h ** 2) * Math.exp(-(h - 1) * (0.5 + t * 6 / bright)) / 3;
      }
      const fade = t < length ? 0.55 + 0.45 * Math.exp(-t * 2.2) : (0.55 + 0.45 * Math.exp(-length * 2.2)) * Math.max(0, 1 - (t - length) / release) ** 2;
      out[(start + i) % out.length] += tone * volume * Math.min(1, t / attack) * fade;
    }
  };
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const hit = (at, volume, length, tone, noise, smooth) => {
    const start = Math.round(at * RATE);
    let soft = 0;
    let turn = 0;
    for (let i = 0; i < length * RATE; i += 1) {
      const t = i / RATE;
      soft += smooth * (random() - soft);
      turn += (tone * (1 + 1.6 * Math.exp(-t * 45))) / RATE;
      out[(start + i) % out.length] += volume * (Math.sin(2 * Math.PI * turn) * (1 - noise) + soft * noise * 1.6) * Math.exp((-t * 5) / length) * Math.min(1, t * 700);
    }
  };
  for (let bar = 0; bar < bars; bar += 1) {
    const [low, ...high] = chords[bar % chords.length];
    const at = bar * 4 * beat;
    for (const [when, length] of [[0, 1.4], [1.5, 0.9], [2.75, 1.1]]) high.forEach((n, i) => note(n, at + when * beat + i * 0.012, length * beat, 0.075));
    for (const [when, length, up] of [[0, 1.2, 0], [1.5, 0.45, 0], [2, 0.9, 7], [3.5, 0.45, 12]]) note(low + up, at + when * beat, length * beat, 0.2, { attack: 0.012, bright: 1, release: 0.08, spread: 0 });
    for (const when of [0, 2.5]) hit(at + when * beat, 0.3, 0.28, 52, 0.05, 0.1);
    for (const when of [1, 3]) hit(at + when * beat + 0.018, 0.13, 0.2, 180, 0.8, 0.45);
    for (let n = 0; n < 8; n += 1) hit(at + (n / 2 + (n % 2 ? 0.06 : 0)) * beat, n % 2 ? 0.022 : 0.035, 0.05, 400, 1, 0.95);
  }
  const sing = (bar, at, n, length, volume) => {
    note(n, (bar * 4 + at) * beat, length * beat, volume, { attack: 0.008, bright: 6, release: 0.3 });
    note(n + 12, (bar * 4 + at) * beat, 0.12, volume * 0.35, { attack: 0.004, bright: 1, release: 0.25, spread: 0 });
  };
  for (const [bar, at, n, length] of melody) {
    sing(bar, at, n, length, 0.13);
    if (bar % 4 < 2) sing(bar + chords.length, at, n, length, 0.1);
  }
  return room(out, 0.12);
}

export const TUNES = { synth: 'Dreamy synth', piano: 'Calm piano' };
export const writeTune = (file, tune) => writeWav(file, { synth, piano }[tune]());

// Echoes that blur into each other, like a large quiet room. The end rings on into the start.
function room(dry, amount = 0.2) {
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
      if (i >= n) wet[k] += (line[k] - dry[k]) * amount;
    }
  }
  const mixed = dry.map((s, i) => s + wet[i]);
  // Both tunes come out equally loud, with their peaks rounded off.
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
