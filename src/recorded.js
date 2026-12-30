// Puts real recordings together into the sound of a film: a background that flows on without a seam, and single sounds on the exact
// moment. The video models make sounds too, but rough ones that crackle and hiss. Where a film can do without those, it gets this instead.
import path from 'node:path';
import { decode, library, limit, RATE, SOUNDS, writeWav } from './mix.js';

const db = (v) => 10 ** (v / 20);
const smooth = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
const [SOFT, OUT] = [0.3, 0.25]; // how long a background takes to come and go, and a sound that is cut off, in seconds

// It has stepped back when the first word is said, and comes again after the last one.
const stepsBack = ({ from, to, by }, t) => 1 - (1 - db(-by)) * smooth((t - from) / OUT + 1) * smooth((to - t) / OUT + 1);

// The same sound with less of what lies above that many Hz. What goes on and on still flows from its end into its beginning.
export const dull = (x, channels, hz) => {
  const out = Float32Array.from(x);
  const much = 1 - Math.exp((-2 * Math.PI * hz) / RATE);
  for (let twice = 0; twice < 2; twice += 1) for (let c = 0; c < channels; c += 1) {
    let v = 0;
    for (let i = Math.max(0, out.length - 2000 * channels) + c; i < out.length; i += channels) v += (out[i] - v) * much;
    for (let i = c; i < out.length; i += channels) { v += (out[i] - v) * much; out[i] = v; }
  }
  return out;
};

// The same place, heard from inside of a car: dull and quieter while it is closed, and clear once its door is open. keys: [[t, how much of it gets in,
// 0 to 1], ...] in seconds.
const [CLOSED, QUIETER] = [650, -5]; // what gets through a closed door: up to about that many Hz, and that much quieter
function through(sides, keys) {
  for (const x of sides) {
    let [k, a, b] = [0, 0, 0];
    for (let i = 0; i < x.length; i += 1) {
      const t = i / RATE;
      while (k < keys.length - 1 && keys[k + 1][0] <= t) k += 1;
      const [now, next] = [keys[k], keys[k + 1] ?? keys[k]];
      const much = next[0] > now[0] ? now[1] + (next[1] - now[1]) * Math.max(0, (t - now[0]) / (next[0] - now[0])) : now[1];
      const step = 1 - Math.exp((-2 * Math.PI * CLOSED * (20000 / CLOSED) ** much) / RATE);
      a += (x[i] - a) * step;
      b += (a - b) * step;
      const open = smooth((much - 0.85) / 0.15);
      x[i] = b * db(QUIETER * (1 - much)) * (1 - open) + x[i] * open;
    }
  }
}

// seconds: how long the sound is, to the sample.
// loops: [{ name, gain, at, to, from, wide, soft }]  a background from second `at` to second `to` of the film, or all the time. from: where in
//                                                 the recording it begins, so that a clip can go on from the one before. wide: false for
//                                                 what sounds from one spot, such as a clock, which would tick twice as often. soft: as for hits
// hits:  [{ name, at, gain, pan, pitch, lasts, soft, back }]  one sound, whose loudest moment is heard at second `at`. pan: -1 left to 1 right.
//                                                 lasts: the seconds after which it has faded out. soft: above how many Hz it gets
//                                                 quieter and quieter, such as a step on grass. back: { from, to, by }, it steps
//                                                 back by so many dB while somebody talks
// ready: [{ sides, at, gain }]                    a sound that is already there for both ears, such as something that drives past
// inside: how much of all that gets into the car in which the viewer sits, see through. What has `near: true` is in there with them.
// fades: [{ from, to, comes }]                    everything gets quieter from one second to the other, until nothing is left, or comes out of nothing
// The names are those of town/sounds/library.json, gains are in dB. Nothing is made louder afterwards, only what would be too loud quieter.
// Returns the highest peak in dB.
export async function layRecordings({ target, peak = -3, ...what }) {
  return 20 * Math.log10(writeWav(target, limit(await together(what), db(peak))) + 1e-9);
}
// The same as numbers for both ears, [left, right], and nothing in it is made quieter yet. known: a Map that keeps the recordings, for whoever asks again and again.
export async function together({ seconds, loops = [], hits = [], ready = [], inside = null, fades = [], known = new Map() }) {
  const all = library();
  const n = Math.round(seconds * RATE);
  const mix = [new Float32Array(n), new Float32Array(n)];
  const beside = inside ? [new Float32Array(n), new Float32Array(n)] : mix;
  const load = async (name, soft) => {
    if (!all[name]) throw new Error(`There is no recording called "${name}".`);
    const { file, channels = 1 } = all[name];
    const key = `${name} ${soft}`;
    if (!known.has(key)) known.set(key, { x: soft ? dull((await load(name, null)).x, channels, soft) : await decode(path.join(SOUNDS, file), { channels }), channels });
    return known.get(key);
  };

  for (const { name, gain = 0, at = 0, to = seconds, from = 0, wide = true, soft = null } of loops) {
    const { x, channels } = await load(name, soft);
    const long = x.length / channels;
    const start = ((Math.round(from * RATE) % long) + long) % long;
    // One microphone is heard on both sides at different moments, so that it sounds wide.
    const apart = channels === 1 && wide ? Math.round(long * 0.47) : 0;
    const [begin, end] = [Math.max(0, Math.round(at * RATE)), Math.min(n, Math.round(to * RATE))];
    for (let i = begin; i < end; i += 1) {
      const much = db(gain) * (at > 0 ? smooth((i - begin) / (SOFT * RATE)) : 1) * (to < seconds ? smooth((end - i) / (SOFT * RATE)) : 1);
      for (const c of [0, 1]) mix[c][i] += x[((start + i - begin + c * apart) % long) * channels + (channels > 1 ? c : 0)] * much;
    }
  }
  for (const { name, at, gain = 0, pan = 0, pitch = 1, lasts = Infinity, soft = null, near = false, back = null } of hits) {
    const to = near ? beside : mix;
    const { x, channels } = await load(name, soft);
    const long = x.length / channels;
    const begin = at - all[name].hit / pitch;
    const sides = [Math.cos(((pan + 1) * Math.PI) / 4), Math.sin(((pan + 1) * Math.PI) / 4)].map((v) => v * Math.SQRT2 * db(gain));
    for (let i = Math.max(0, Math.ceil(begin * RATE)); i < n; i += 1) {
      const p = (i - begin * RATE) * pitch;
      const k = Math.floor(p);
      const left = lasts - (i / RATE - begin);
      if (k >= long - 1 || left <= 0) break;
      // One that began before the film does comes in softly.
      const much = (begin < 0 ? smooth(i / (0.03 * RATE)) : 1) * (left < OUT ? smooth(left / OUT) : 1) * (back ? stepsBack(back, i / RATE) : 1);
      for (const c of [0, 1]) {
        const s = channels > 1 ? c : 0;
        to[c][i] += (x[k * channels + s] * (k + 1 - p) + x[(k + 1) * channels + s] * (p - k)) * sides[c] * much;
      }
    }
  }
  for (const { sides, at = 0, gain = 0, near = false } of ready) {
    const to = near ? beside : mix;
    const begin = Math.round(at * RATE);
    const much = db(gain);
    for (const c of [0, 1]) for (let i = Math.max(0, -begin); i < sides[c].length && begin + i < n; i += 1) to[c][begin + i] += sides[c][i] * much;
  }
  if (inside) {
    through(mix, inside);
    for (const c of [0, 1]) for (let i = 0; i < n; i += 1) mix[c][i] += beside[c][i];
  }
  for (const { from, to, comes } of fades) for (let i = Math.max(0, Math.round(from * RATE)); i < Math.min(n, to * RATE); i += 1) {
    const k = smooth((i / RATE - from) / Math.max(1e-3, to - from));
    for (const x of mix) x[i] *= comes ? k : 1 - k;
  }
  return mix;
}
