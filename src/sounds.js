// An original background tune and a whoosh, made from scratch so there is nothing to license.
import fs from 'node:fs';
import { MOMENT_TIMES } from '../public/stage-words.js';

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

// Short noises for the big moments. All of them are made here from hiss and falling tones.
const hiss = () => Math.random() * 2 - 1;
function noiseOf(length, sample) {
  const out = new Float32Array(Math.round(length * RATE));
  let low = 0;
  let turn = 0;
  const soften = (amount) => (low += amount * (hiss() - low));
  const tone = (hz) => Math.sin(2 * Math.PI * (turn += hz / RATE));
  for (let i = 0; i < out.length; i += 1) out[i] = sample(i / RATE, { soften, tone });
  // Even out the level and round off the ends, so nothing clicks.
  const top = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0.001);
  return out.map((v, i) => (v / top) * 0.9 * Math.min(1, i / 40, (out.length - i) / 400));
}
const NOISES = {
  whoosh: () => noiseOf(0.28, (t, { soften }) => soften(0.05 + 1.07 * t) * Math.sin((Math.PI * t) / 0.28) ** 2),
  // Something heavy hits the ground: a deep knock, then rubble.
  crash: () => {
    const rubble = Array.from({ length: 16 }, () => [0.06 + Math.random() * 0.6, 0.15 + Math.random() * 0.35]);
    return noiseOf(1, (t, { soften, tone }) => Math.tanh(3 * (tone(45 + 130 * Math.exp(-t * 24)) * Math.exp(-t * 9) + soften(0.5 * Math.exp(-t * 5) + 0.06) * Math.exp(-t * 7) * 1.7))
      + rubble.reduce((sum, [at, loud]) => (t > at ? sum + hiss() * loud * Math.exp(-(t - at) * 70) : sum), 0));
  },
  thud: () => noiseOf(0.3, (t, { soften, tone }) => tone(60 + 120 * Math.exp(-t * 30)) * Math.exp(-t * 16) + soften(0.12) * Math.exp(-t * 26) * 1.4),
  // Cream: wet and wobbly.
  splat: () => noiseOf(0.55, (t, { soften, tone }) => soften(0.1 + 0.35 * Math.abs(Math.sin(t * 46))) * Math.exp(-t * 8) * 1.8 + tone(210 - 230 * t + 60 * Math.sin(t * 75)) * Math.exp(-t * 11) * 0.5),
  fall: () => noiseOf(0.55, (t, { tone }) => { const v = tone(1500 - 1600 * t); return (v + 0.25 * v ** 3) * Math.min(1, t * 9) * 0.6; }),
  rise: () => noiseOf(0.7, (t, { tone }) => tone(420 + 1700 * t) * Math.exp(-t * 2.4) * 0.6),
  boom: () => noiseOf(1.2, (t, { soften, tone }) => Math.tanh(4 * (tone(32 + 75 * Math.exp(-t * 11)) * Math.exp(-t * 4) + soften(0.3 * Math.exp(-t * 3) + 0.02) * Math.exp(-t * 4.5) * 1.6))),
  pop: () => noiseOf(0.12, (t, { soften, tone }) => (tone(280 + 3600 * t) + soften(0.4) * 0.5) * Math.exp(-t * 30)),
  honk: () => noiseOf(0.24, (t, { tone }) => { const v = tone(390 + 110 * Math.sin((Math.PI * t) / 0.24)); return Math.tanh(5 * (v + 0.35)) * Math.sin((Math.PI * t) / 0.24) ** 0.6 * (0.8 + 0.2 * Math.sin(t * 420)); }),
};
export const writeNoise = (file, name) => writeWav(file, NOISES[name]());

// What is heard during a big moment, and when.
export function soundsOf(stage, seconds) {
  const { moment } = stage || {};
  if (!moment) return [];
  const goose = stage.props.includes('goose') ? [0.12, 0.42].map((at) => ({ name: 'honk', at, volume: 0.16 })) : [];
  const at = MOMENT_TIMES[moment](seconds);
  const each = (name, volume, before = 0) => at.map((s) => ({ name, at: Math.max(0, s - before), volume }));
  return {
    crash: () => [...each('fall', 0.22, 0.5), ...each(stage.props.includes('big-cake') ? 'splat' : 'crash', 0.55)],
    chase: () => [...goose, ...Array.from({ length: Math.ceil(seconds / 0.33) }, (_, i) => ({ name: i % 3 === 1 ? 'crash' : 'thud', at: 0.2 + i * 0.33, volume: i % 3 === 1 ? 0.12 : 0.18 }))],
    wall: () => [...(goose.length ? each('crash', 0.22, 0.3) : []), ...each('crash', 0.5)],
    rain: () => each('thud', 0.25),
    grab: () => [...each('whoosh', 0.45, 0.2), ...(goose.length ? each('honk', 0.22) : [])],
    dive: () => [{ name: 'whoosh', at: 0.05, volume: 0.6 }, ...each('thud', 0.8), ...(goose.length ? each('honk', 0.35, -0.08) : [])],
    appear: () => [...each('pop', 0.5), ...(goose.length ? each('honk', 0.22, -0.2) : [])],
    door: () => [{ name: 'thud', at: at[1], volume: 0.7 }],
    launch: () => [...each('boom', 0.85), ...each('rise', 0.25, -0.12)],
  }[moment]?.() || [];
}
