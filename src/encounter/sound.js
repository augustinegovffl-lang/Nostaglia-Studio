// What the viewer hears in a meeting. A step on every landing of a foot, the grass that brushes the legs, the wind, and everything that sounds
// from where it is: an engine ahead, somebody at the wheel, a can in the own hand. Only real recordings, nothing made by a computer.
import path from 'node:path';
import { whereabouts } from '../../public/encounter/where.js';
import { around } from '../around.js';
import { decode, filter, library, limit, RATE, shape, SOUNDS, writeWav } from '../mix.js';
import { tooMuch, without } from '../said.js';

const db = (v) => 10 ** (v / 20);
const smooth = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
const chance = (n) => { const v = Math.sin(n * 127.1 + 3.3) * 43758.5453; return v - Math.floor(v); };
const STEPS = ['step-dirt-1', 'step-dirt-2', 'step-dirt-3', 'step-dirt-4', 'step-dirt-5'];
const WIND = -8; // dB for the wind, which is always there
const STEP = -2; // a step at a calm pace, dB
const BRUSH = -43; // grass along the trousers between two steps, how loud it comes out

// The loudness of a stretch of samples, in dB.
const level = (x) => 10 * Math.log10(x.reduce((s, v) => s + v * v, 0) / Math.max(1, x.length) + 1e-12);

// plan: the timeline of public/encounter/encounter.js. Beside what follows from the movement it may bring its own:
//   sounds: [{ name, at, to, on, gain, pitch, lasts }]   on: 'engine', 'someone', 'can', 'car', a place, or 'viewer' for what is right here.
//           at: when its loudest moment is heard. to: it is cut there, for something that lasts
//   lines:  [{ at, who: 'viewer' | 'someone', file, gain }]   something that is said; at: when it begins
export async function encounterSound(plan, target, { peak = -2, wind = WIND } = {}) {
  const all = library();
  const n = Math.round(plan.seconds * RATE);
  const mix = [new Float32Array(n), new Float32Array(n)];
  const w = whereabouts(plan);
  const known = new Map();
  const load = async (name) => {
    if (!all[name]) throw new Error(`There is no recording called "${name}".`);
    if (!known.has(name)) known.set(name, await decode(path.join(SOUNDS, all[name].file), { channels: all[name].channels || 1 }));
    return known.get(name);
  };
  const add = (sides, begin, gain = 0) => {
    const from = Math.round(begin * RATE);
    for (const c of [0, 1]) for (let i = Math.max(0, -from); i < sides[c].length && i + from < n; i += 1) mix[c][i + from] += sides[c][i] * db(gain) * (from < 0 ? smooth((i + from) / (0.02 * RATE)) : 1);
  };
  const lean = (x, pan) => [Math.cos(((pan + 1) * Math.PI) / 4), Math.sin(((pan + 1) * Math.PI) / 4)].map((g) => x.map((v) => v * g * Math.SQRT2));
  const cut = (x, from, to, rise = 0.02, fall = 0.05) => {
    const part = x.slice(Math.round(from * RATE), Math.round(to * RATE));
    return part.map((v, i) => v * smooth(i / (rise * RATE)) * smooth((part.length - i) / (fall * RATE)));
  };
  // Slower or faster, as a tape would be.
  const speed = (x, pitch) => (pitch === 1 ? x : Float32Array.from({ length: Math.floor(x.length / pitch) }, (_, i) => { const p = i * pitch; const k = Math.floor(p); return x[k] + ((x[k + 1] || 0) - x[k]) * (p - k); }));

  // ---------- The air ----------
  {
    const x = await load('wind-soft');
    const long = x.length / 2;
    const start = Math.round((plan.seed || 7) * 1.37 * RATE);
    for (let i = 0; i < n; i += 1) for (const c of [0, 1]) mix[c][i] += x[((start + i) % long) * 2 + c] * db(wind);
  }
  // ---------- Feet ----------
  const leaves = await load('steps-leaves');
  let before = -1;
  for (const [i, l] of w.walk.landings.entries()) {
    let k = Math.floor(chance(i + (plan.seed || 0)) * STEPS.length);
    if (k === before) k = (k + 1) % STEPS.length;
    before = k;
    const x = filter(filter(await load(STEPS[k]), shape('lowpass', 1900)), shape('bell', 170, { q: 0.8, gain: 2.5 }));
    const pace = Math.min(1.2, l.v / 1.4);
    const pan = (l.right ? 1 : -1) * 0.14;
    add(lean(speed(x, 0.94 + chance(i * 3 + 1) * 0.12), pan), l.time - all[STEPS[k]].hit, STEP - 9 * (1 - pace) + (chance(i * 5 + 2) - 0.5) * 2.4);
    // The other leg swings through the grass until the next landing.
    const swing = 0.3 / Math.max(0.6, pace);
    const from = 0.4 + chance(i * 7 + 3) * 6.6;
    const grass = filter(filter(cut(leaves, from, from + swing, swing * 0.45, swing * 0.5), shape('highpass', 500)), shape('lowpass', 3400));
    const loud = level(grass);
    if (loud > -70) add(lean(grass, -pan * 1.6), l.time + 0.07, BRUSH - loud - 14 * (1 - pace) + (chance(i * 11 + 4) - 0.5) * 4);
  }
  // ---------- What sounds somewhere ----------
  const from = (on, x, begin) => {
    if (!on || on === 'viewer') return lean(x, 0);
    const steps = Math.max(1, Math.ceil(x.length / RATE / 0.1));
    const path_ = Array.from({ length: steps + 1 }, (_, i) => ({ at: i * 0.1, ...w.heard(on, Math.max(0, begin + i * 0.1)) }));
    return around(x, { path: path_ });
  };
  for (const s of plan.sounds || []) {
    const raw = await load(s.name);
    const mono = (all[s.name].channels || 1) > 1 ? raw.filter((_, i) => i % 2 === 0) : raw;
    let x = speed(mono, s.pitch || 1);
    const hit = s.to === undefined ? (all[s.name].hit || 0) / (s.pitch || 1) : 0;
    const begin = s.at - hit;
    const long = s.to !== undefined ? s.to - s.at : s.lasts;
    if (long !== undefined) {
      if (long * RATE > x.length) { // goes on and on
        const once = x;
        const seam = Math.round(0.03 * RATE);
        x = new Float32Array(Math.round(long * RATE));
        for (let at = 0; at < x.length; at += once.length - seam) for (let i = 0; i < once.length && at + i < x.length; i += 1) x[at + i] += once[i] * (at ? smooth(i / seam) : 1) * smooth((once.length - i) / seam);
      }
      x = cut(x, 0, long, s.rise ?? 0.004, s.fall ?? 0.07);
    }
    add(from(s.on, x, begin), begin, s.gain || 0);
  }
  for (const l of plan.lines || []) {
    if (!l.file) continue;
    const x = await decode(l.file);
    add(l.who === 'viewer' ? around(x, { me: true }) : from('someone', x, l.at), l.at, l.gain || 0);
  }
  const top = writeWav(target, limit(mix, db(peak)));
  return { peak: Math.round(200 * Math.log10(top + 1e-9)) / 10, steps: w.walk.landings.map((l) => Math.round(l.time * 1000) / 1000) };
}

// Cuts a recording of somebody who says something down to the words, so that they are heard exactly when they should be.
export async function onlyWords(source, target, { text = '', letters = [], listened = [] } = {}) {
  const all = await decode(source);
  const x = text ? without(all, tooMuch(all, { text, letters, listened })) : all; // a word that the voice said twice is heard once
  const step = Math.round(0.02 * RATE);
  const loud = Array.from({ length: Math.max(1, Math.floor(x.length / step)) }, (_, i) => level(x.subarray(i * step, (i + 1) * step)));
  const least = Math.max(-58, Math.max(...loud) - 32);
  const [first, last] = [loud.findIndex((v) => v > least), loud.findLastIndex((v) => v > least)];
  if (first < 0) throw new Error('Nothing can be heard in this recording.');
  // A breath before, and the end of the last word after.
  const part = x.slice(Math.max(0, first * step - Math.round(0.05 * RATE)), Math.min(x.length, (last + 1) * step + Math.round(0.16 * RATE)));
  const edge = Math.round(0.012 * RATE);
  const soft = part.map((v, i) => v * smooth(i / edge) * smooth((part.length - i) / (edge * 4)));
  writeWav(target, [soft, soft]);
  return part.length / RATE;
}
