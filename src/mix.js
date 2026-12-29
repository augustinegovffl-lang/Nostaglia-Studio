// The sound of an episode: the narrator in the middle, recorded effects on the exact moment, a quiet background for
// every place, and music only if a file was chosen. Everything is mixed here, without extra programs besides FFmpeg.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { clockOf } from '../public/film/timing.js';
import { atMost, lateBy } from './ends.js';
import { FFMPEG } from './video.js';

export const RATE = 48000;
export const SOUNDS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'town', 'sounds');
export const library = () => JSON.parse(fs.readFileSync(path.join(SOUNDS, 'library.json'), 'utf8')).sounds;
const db = (v) => 10 ** (v / 20);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

// ---------- What is heard behind every place. A shot can bring its own list: "ambience": [["rain-heavy", -6]] ----------
const BEHIND = {
  day: [
    ['town-morning', -4],
    ['street', -9],
  ],
  morning: [
    ['birds', -9],
    ['street', -9],
  ],
  golden: [
    ['birds', -13],
    ['street', -9],
  ],
  dusk: [
    ['crickets', -12],
    ['street', -10],
  ],
  night: [
    ['crickets', -8],
    ['street', -11],
  ],
  rain: [
    ['rain-soft', -3],
    ['street', -12],
  ],
  snow: [
    ['wind', -13],
    ['street', -16],
  ],
  room: [],
  club: [],
};
const WHOOSH = ['whoosh-1', 'whoosh-3', 'whoosh-2'];

// ---------- Which sound plays when. Times may be words, just like in the rest of a plan ----------
export function cuesOf(plan) {
  const cues = [];
  const all = library();
  const words = plan.words || [];
  let fast = 0;
  const known = (name, shot) => {
    if (!all[name]) throw new Error(`There is no sound called "${name}" (shot ${shot + 1}). The names are in town/sounds/library.json.`);
  };
  plan.shots.forEach((shot, i) => {
    const when = clockOf({ from: shot.from, to: shot.to, words: words.filter((w) => w.shot === i) });
    const long = shot.to - shot.from;
    const wet = (shot.effects || []).some((e) => e.kind === 'rain' && e.low !== 'air');
    for (const [name, gain = -8] of shot.ambience ||
      (wet
        ? [
            ['rain-heavy', -4],
            ['rain-soft', -8],
          ]
        : BEHIND[shot.mood || 'day'] || [])) {
      known(name, i);
      cues.push({ play: name, at: shot.from, lasts: long, gain, loop: true, wide: true, in: 0.05, out: 0.07, bus: 'behind' });
    }
    // A fast camera move is heard as a whoosh, unless the shot is marked quiet.
    if (!shot.quiet)
      for (const step of [shot.camera?.then || []].flat())
        if ((step.in ?? 0.2) < 0.36 && step.ease !== 'cut') {
          cues.push({
            play: WHOOSH[fast % WHOOSH.length],
            hit: shot.from + when(step.at, 0) + (step.in ?? 0.2) * 0.45,
            gain: -13,
            bus: 'effects',
          });
          fast += 1;
        }
    // Nothing rings on for long after its shot, unless it says so with "over".
    for (const s of shot.sounds || []) {
      known(s.play, i);
      const loop = s.loop ?? all[s.play].kind === 'loop';
      const at = when(s.at, 0);
      const end =
        s.lasts === undefined
          ? long + (s.over ?? (loop ? 0 : 0.2))
          : typeof s.lasts === 'number'
            ? at + s.lasts
            : when(s.lasts) + (s.over || 0);
      // In a very short shot, what comes last is not seen any more. Then it isn't heard either.
      if (end - at < 0.05) continue;
      // hit: true puts the loudest moment of the sound on the time, which is what the eye expects from a bang.
      cues.push({
        ...s,
        lasts: undefined, // it may be a word, and until says the same in seconds
        at: shot.from + at,
        hit: (s.hit ?? (!loop && !s.lasts)) ? shot.from + at : undefined,
        until: shot.from + end,
        loop,
        wide: s.wide ?? loop,
        gain: s.gain ?? (loop ? -8 : -9),
        bus: 'effects',
      });
    }
  });
  return cues.map((c) => ({ ...c, file: path.join(SOUNDS, all[c.play].file), hitAt: all[c.play].hit || 0 }));
}

// ---------- Small tools for sound ----------
export function decode(file, { channels = 1 } = {}) {
  return new Promise((resolve, reject) => {
    const child = atMost(spawn(FFMPEG(), [
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      file,
      '-ac',
      String(channels),
      '-ar',
      String(RATE),
      '-f',
      'f32le',
      '-',
    ]), 5 * 60000);
    const parts = [];
    let trouble = '';
    child.stdout.on('data', (d) => parts.push(d));
    child.stderr.on('data', (d) => {
      trouble += d;
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(child.late ? lateBy('Reading a sound', 5 * 60000) : `This sound could not be read: ${path.basename(file)} ${trouble.slice(0, 200)}`));
        return;
      }
      const b = Buffer.concat(parts);
      resolve(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length >> 2) * 4)));
    });
  });
}
// The usual filters (cookbook formulas of Robert Bristow-Johnson): highpass, lowpass, bell, highshelf.
export function shape(kind, f, { q = 0.707, gain = 0 } = {}) {
  const w = (2 * Math.PI * Math.min(f, RATE * 0.49)) / RATE;
  const [c, s] = [Math.cos(w), Math.sin(w)];
  const a = s / (2 * q);
  const A = 10 ** (gain / 40);
  let b0;
  let b1;
  let b2;
  let a0;
  let a1;
  let a2;
  if (kind === 'highpass') [b0, b1, b2, a0, a1, a2] = [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + a, -2 * c, 1 - a];
  else if (kind === 'lowpass') [b0, b1, b2, a0, a1, a2] = [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + a, -2 * c, 1 - a];
  else if (kind === 'bell') [b0, b1, b2, a0, a1, a2] = [1 + a * A, -2 * c, 1 - a * A, 1 + a / A, -2 * c, 1 - a / A];
  else {
    const r = 2 * Math.sqrt(A) * a;
    [b0, b1, b2, a0, a1, a2] = [
      A * (A + 1 + (A - 1) * c + r),
      -2 * A * (A - 1 + (A + 1) * c),
      A * (A + 1 + (A - 1) * c - r),
      A + 1 - (A - 1) * c + r,
      2 * (A - 1 - (A + 1) * c),
      A + 1 - (A - 1) * c - r,
    ];
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
export function filter(x, [b0, b1, b2, a1, a2], out = new Float32Array(x.length)) {
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < x.length; i += 1) {
    const v = x[i];
    const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = v;
    y2 = y1;
    y1 = y;
    out[i] = y;
  }
  return out;
}
// How loud something is for people (ITU-R BS.1770), in LUFS.
export function loudness(channels) {
  const k = channels.map((x) =>
    filter(
      filter(x, [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585]),
      [1, -2, 1, -1.99004745483398, 0.99007225036621],
    ),
  );
  const block = Math.round(RATE * 0.4);
  const step = Math.round(RATE * 0.1);
  const power = [];
  for (let i = 0; i + block <= k[0].length; i += step) {
    let p = 0;
    for (const x of k) {
      let n = 0;
      for (let j = i; j < i + block; j += 1) n += x[j] * x[j];
      p += n / block;
    }
    power.push(p);
  }
  const level = (p) => -0.691 + 10 * Math.log10(p + 1e-12);
  const mean = (list) => list.reduce((n, v) => n + v, 0) / Math.max(1, list.length);
  const heard = power.filter((p) => level(p) > -70);
  const gate = level(mean(heard)) - 10;
  return level(mean(heard.filter((p) => level(p) > gate)));
}
// Makes loud parts of a voice softer, so every word is easy to hear.
function squeeze(x, { from = -24, by = 2.2, attack = 0.006, release = 0.09 } = {}) {
  const out = new Float32Array(x.length);
  const [ka, kr] = [Math.exp(-1 / (attack * RATE)), Math.exp(-1 / (release * RATE))];
  let e = 0;
  for (let i = 0; i < x.length; i += 1) {
    const v = Math.abs(x[i]);
    e = v > e ? ka * e + (1 - ka) * v : kr * e + (1 - kr) * v;
    const over = 20 * Math.log10(e + 1e-9) - from;
    out[i] = x[i] * (over > 0 ? db(-over * (1 - 1 / by)) : 1);
  }
  return out;
}
// How much the background steps back while somebody talks: 0 in silence, 1 during words.
function talkingOf(voice) {
  const out = new Float32Array(voice.length);
  const [up, down] = [Math.exp(-1 / (0.012 * RATE)), Math.exp(-1 / (0.22 * RATE))];
  let e = 0;
  for (let i = 0; i < voice.length; i += 1) {
    const v = Math.min(1, Math.abs(voice[i]) * 9);
    e = v > e ? up * e + (1 - up) * v : down * e + (1 - down) * v;
    out[i] = smooth(e * 1.6);
  }
  return out;
}
// A short echo of walls and streets. Different on both sides, so it sounds wide.
export function echo(x, seconds = 0.45) {
  return [
    [1557, 1617, 1491, 1422, 556, 341],
    [1580, 1640, 1514, 1445, 579, 364],
  ].map((d) => {
    const sum = new Float32Array(x.length);
    for (const n0 of d.slice(0, 4)) {
      const n = Math.round((n0 * RATE) / 44100);
      const g = 10 ** ((-3 * n) / (seconds * RATE));
      const buf = new Float32Array(n);
      let low = 0;
      let p = 0;
      for (let i = 0; i < x.length; i += 1) {
        const y = buf[p];
        low = y * 0.72 + low * 0.28;
        buf[p] = x[i] + low * g;
        sum[i] += y * 0.25;
        p = p + 1 === n ? 0 : p + 1;
      }
    }
    for (const n of d.slice(4)) {
      const buf = new Float32Array(n);
      let p = 0;
      for (let i = 0; i < sum.length; i += 1) {
        const y = buf[p];
        const v = sum[i] + y * 0.5;
        buf[p] = v;
        sum[i] = y - v * 0.5;
        p = p + 1 === n ? 0 : p + 1;
      }
    }
    return sum;
  });
}
// Never louder than the ceiling: looks a few milliseconds ahead and turns down in time, without a click.
export function limit([L, R], ceiling) {
  const n = L.length;
  const need = new Float32Array(n);
  const mid = (x, i) => {
    const [a, b, c, d] = [x[i - 1] || 0, x[i], x[i + 1] || 0, x[i + 2] || 0];
    return Math.abs(0.5625 * (b + c) - 0.0625 * (a + d));
  };
  for (let i = 0; i < n; i += 1) {
    const p = Math.max(Math.abs(L[i]), Math.abs(R[i]), mid(L, i), mid(R, i));
    need[i] = p > ceiling ? ceiling / p : 1;
  }
  const look = 192;
  const low = new Float32Array(n);
  const line = new Int32Array(n);
  let head = 0;
  let tail = 0; // the lowest need inside the next few milliseconds
  for (let i = n - 1; i >= 0; i -= 1) {
    while (tail > head && need[line[tail - 1]] >= need[i]) tail -= 1;
    line[tail] = i;
    tail += 1;
    while (line[head] > i + look) head += 1;
    low[i] = need[line[head]];
  }
  const back = Math.exp(-1 / (0.06 * RATE));
  let hold = 1;
  for (let i = 0; i < n; i += 1) {
    hold = Math.min(low[i], 1 - (1 - hold) * back);
    low[i] = hold;
  }
  let sum = look;
  const out = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i += 1) {
    sum += low[i] - (i >= look ? low[i - look] : 1);
    const g = Math.min(sum / look, need[i]);
    out[0][i] = L[i] * g;
    out[1][i] = R[i] * g;
  }
  return out;
}

// Writes both sides into a WAV file, without a click at its beginning and end. Returns the highest peak, 1 for the loudest there is.
export function writeWav(file, sides) {
  const n = sides[0].length;
  const edge = Math.round(0.004 * RATE);
  const data = Buffer.alloc(44 + n * 4);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + n * 4, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(n * 4, 40);
  let seed = 1;
  const noise = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff - 0.5;
  };
  let top = 0;
  for (let i = 0; i < n; i += 1) {
    const e = Math.min(1, i / edge, (n - i) / edge);
    for (const c of [0, 1]) {
      const v = sides[c][i] * e;
      top = Math.max(top, Math.abs(v));
      data.writeInt16LE(Math.round(clamp(v * 32767 + noise() + noise(), -32768, 32767)), 44 + i * 4 + c * 2);
    }
  }
  fs.writeFileSync(file, data);
  return top;
}

// ---------- The mix ----------
// plan: a timed plan (from recordEpisode). music: a file, or nothing. effects: false leaves only the voice and the music.
// Gives { file, loudness, peak, cues }.
export async function mixEpisode(
  plan,
  { out, voice = plan.voice?.file, settings = {}, music = settings.sound?.music || null, effects = true, onStep = () => {} },
) {
  const { loudness: goal = -14, peak = -1, musicBelowVoice = 16 } = settings.sound || {};
  const n = Math.ceil(plan.seconds * RATE);
  const bus = () => [new Float32Array(n), new Float32Array(n)];
  const buses = { effects: bus(), behind: bus() };
  const far = new Float32Array(n);
  const cache = new Map();
  const load = async (file) => {
    if (!cache.has(file)) cache.set(file, await decode(file));
    return cache.get(file);
  };
  onStep('Mixing the sound');
  // The voice: clear and even, at one fixed loudness. Everything else is set against it.
  let talk = new Float32Array(n);
  if (voice) {
    const raw = await decode(voice);
    talk.set(raw.subarray(0, n));
    talk = filter(talk, shape('highpass', 78));
    talk = filter(talk, shape('bell', 3100, { q: 0.8, gain: 1.6 }));
    talk = filter(talk, shape('highshelf', 7600, { gain: 1.4 }));
    const before = loudness([talk, talk]);
    for (let i = 0; i < n; i += 1) talk[i] *= db(-19 - before);
    talk = squeeze(talk);
    const after = loudness([talk, talk]);
    for (let i = 0; i < n; i += 1) talk[i] *= db(-17 - after);
  }
  const talking = talkingOf(talk);

  const cues = effects ? cuesOf(plan) : [];
  for (const c of cues) {
    const x = await load(c.file);
    const speed = c.pitch ?? 1;
    const first = c.hit !== undefined ? c.hit - c.hitAt / speed : c.at;
    const whole = (x.length / RATE - (c.skip || 0)) / speed;
    const cut = !c.loop && c.until !== undefined && c.until - first < whole;
    const long = c.loop ? (c.lasts ?? c.until - first) : cut ? c.until - first : whole;
    const gain = db(c.gain);
    const pan = clamp(c.pan || 0, -1, 1);
    const fall = c.fall; // fall: [speed at the start, speed at the end], for whistles
    const inn = c.in ?? 0;
    const end = c.out ?? (c.loop ? 0.06 : cut ? 0.16 : 0);
    const [L, R] = buses[c.bus];
    const away = clamp(c.far || 0);
    const lp = away ? shape('lowpass', 9000 * (1 - away) ** 1.6 + 500) : null;
    const count = Math.floor(long * RATE);
    const piece = new Float32Array(count);
    const other = c.wide ? new Float32Array(count) : null;
    let pos = 0;
    const take = (at) => {
      let p = at;
      if (c.loop) p %= x.length - 2;
      else if (p > x.length - 2) return 0;
      const i = Math.floor(p);
      const f = p - i;
      const [a, b, d, e] = [x[i - 1] ?? x[i], x[i], x[i + 1], x[i + 2] ?? x[i + 1]];
      return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a)));
    };
    const start = (c.skip || 0) * RATE;
    for (let i = 0; i < count; i += 1) {
      const t = i / RATE;
      const e =
        (inn ? smooth(t / inn) : 1) *
        (end ? smooth((long - t) / end) : 1) *
        (c.swell ? db(c.swell[0] + (c.swell[1] - c.swell[0]) * clamp(t / long)) : 1);
      piece[i] = take(start + pos) * e;
      if (other) other[i] = take(start + pos + x.length * 0.47) * e;
      pos += speed * (fall ? fall[0] + (fall[1] - fall[0]) * clamp(t / long) : 1);
    }
    const [a, b] = lp ? [filter(filter(piece, lp), lp), other && filter(filter(other, lp), lp)] : [piece, other];
    const s0 = Math.round(first * RATE);
    const [gl, gr] = [Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2, Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2];
    const room = c.bus === 'behind' ? 0 : 0.1 + away * 0.75;
    for (let i = Math.max(0, -s0); i < count && s0 + i < n; i += 1) {
      const v = a[i] * gain;
      const w = b ? b[i] * gain : v;
      L[s0 + i] += (b ? v * 0.9 + w * 0.25 : v) * gl * (1 - away * 0.35);
      R[s0 + i] += (b ? w * 0.9 + v * 0.25 : v) * gr * (1 - away * 0.35);
      far[s0 + i] += v * room;
    }
  }
  const [wl, wr] = echo(far);
  let song = null;
  if (music) {
    const m = await decode(music, { channels: 2 });
    song = [new Float32Array(n), new Float32Array(n)];
    const frames = m.length >> 1;
    for (let i = 0; i < n; i += 1) {
      song[0][i] = m[(i % frames) * 2];
      song[1][i] = m[(i % frames) * 2 + 1];
    }
    const g = db(-17 - musicBelowVoice + 4 - loudness(song));
    const fade = 0.8 * RATE;
    for (let i = 0; i < n; i += 1) {
      const e = g * smooth(i / 1200) * smooth((n - i) / fade);
      song[0][i] *= e;
      song[1][i] *= e;
    }
  }
  // While somebody talks, the other sounds make room exactly where a voice lives (around 1500 Hz), and only a little everywhere else.
  const middle = shape('bell', 1500, { q: 0.42, gain: 40 });
  const voiceBand = (x) => {
    const y = filter(x, middle);
    for (let i = 0; i < n; i += 1) y[i] = (y[i] - x[i]) / 99;
    return y;
  };
  const others = [0, 1].map((c) => {
    const y = new Float32Array(n);
    const wet = [wl, wr][c];
    for (let i = 0; i < n; i += 1)
      y[i] =
        (buses.effects[c][i] + wet[i]) * (1 - 0.3 * talking[i]) +
        buses.behind[c][i] * (1 - 0.45 * talking[i]) +
        (song ? song[c][i] * (1 - 0.35 * talking[i]) : 0);
    const m = voiceBand(y);
    for (let i = 0; i < n; i += 1) y[i] -= m[i] * 0.68 * talking[i];
    return y;
  });
  // Can every word be heard? How far the voice stands above everything else, word by word, in the middle of speech sounds (300 to 4000 Hz).
  const band = (x) => filter(filter(x, shape('highpass', 300)), shape('lowpass', 4000));
  const clear = band(talk);
  const CLEAR = 5;
  const hear = () => {
    const rest = band(Float32Array.from(others[0], (v, i) => (v + others[1][i]) / 2));
    for (const w of plan.words || []) {
      let [a, b] = [0, 0];
      for (let i = Math.round(w.start * RATE); i < Math.min(n, w.end * RATE); i += 1) {
        a += clear[i] ** 2;
        b += rest[i] ** 2;
      }
      w.above = Math.round(100 * Math.log10((a + 1e-12) / (b + 1e-12))) / 10;
    }
    return (plan.words || []).filter((w) => w.above < CLEAR);
  };
  // Where a word would still get lost, everything else steps back a little further, for as long as that word lasts.
  const room = new Float32Array(n).fill(1);
  const soft = 0.05;
  for (const w of hear()) {
    const low = db(-Math.min(8, CLEAR + 0.6 - w.above));
    const [from, to] = [w.start - soft, w.end + soft];
    for (let i = Math.max(0, Math.round(from * RATE)); i < Math.min(n, to * RATE); i += 1) {
      const t = i / RATE;
      room[i] = Math.min(room[i], 1 - (1 - low) * smooth((t - from) / soft) * smooth((to - t) / soft));
    }
  }
  for (const x of others) for (let i = 0; i < n; i += 1) x[i] *= room[i];
  const masked = hear().map((w) => `${w.text} (${w.above} dB)`);
  const mix = others.map((x) => {
    const y = new Float32Array(n);
    for (let i = 0; i < n; i += 1) y[i] = talk[i] + x[i];
    return y;
  });
  // The ceiling is a little lower than asked, because the sound of a video file (AAC) adds almost a decibel to the highest peaks.
  // Bring the whole mix to the goal. A few rounds, because holding back the peaks changes the loudness a little.
  // Without a voice the other sounds stay as loud as they would be behind one.
  let raise = voice ? goal - loudness(mix) : 17 + goal;
  let done = mix;
  for (let round = 0; round < 4; round += 1) {
    const g = db(raise);
    done = limit(
      mix.map((x) => {
        const y = new Float32Array(n);
        for (let i = 0; i < n; i += 1) y[i] = x[i] * g;
        return y;
      }),
      db(peak - 1.2),
    );
    const miss = goal - loudness(done);
    if (!voice || Math.abs(miss) < 0.1) break;
    raise += miss;
  }
  const top = writeWav(out, done);
  return {
    file: out,
    loudness: Math.round(loudness(done) * 10) / 10,
    peak: Math.round(200 * Math.log10(top + 1e-9)) / 10,
    cues: cues.length,
    masked,
  };
}

// The same in a worker. onChild gets something with kill(), to stop halfway.
export const mixAside = (plan, options, onChild = () => {}) =>
  new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./mix-worker.js', import.meta.url), { workerData: { plan, options } });
    onChild({ kill: () => worker.terminate() });
    worker.on('message', resolve);
    worker.on('error', reject);
    worker.on('exit', (code) => {
      if (code) reject(new Error('The sound could not be mixed.'));
    });
  });
