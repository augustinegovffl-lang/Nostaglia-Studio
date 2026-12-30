// Puts a sound to where it comes from: the voice of the viewer inside a scene, somebody who answers from his Jeep a few steps ahead, an engine
// on the right that is passed. A narrator sits in a quiet booth, right at the microphone. Somebody who is there does not sound like that:
// outdoors the ground gives a little back, the farther away the duller, and when the viewer turns the head, the sound moves to the side.
//
// Nothing is made louder than it was at one metre. Both sides stay in time with each other, so nothing is lost on a phone with one speaker.
import { decode, echo, filter, limit, RATE, shape, writeWav } from './mix.js';

const db = (v) => 10 ** (v / 20);
const rad = (degrees) => (degrees * Math.PI) / 180;
const FAST = 343; // metres that sound moves in a second
const EARS = 1.65; // how high the ears of the viewer are, in metres
const HEAD = (2 * FAST) / 0.0875 / (2 * Math.PI); // above that many Hz a head keeps sound from the other ear
const STEP = 64; // samples from one place to the next
// What bushes, a car and the hills around give back outdoors: after how many milliseconds, how loud against the sound at one metre, in dB,
// and on which side, from -1 to 1.
const OPEN = [[31, -31, -0.8], [47, -32, 0.7], [73, -34, -0.4], [101, -35, 0.9], [139, -38, -0.9], [187, -41, 0.5], [263, -45, 0]];
const ROOM = { near: [[7, -17, -0.7], [11, -18, 0.8], [17, -20, 0.2]], tail: 0.5, wet: -14 };

// Less and less of what is above that many Hz, with a border that may move.
const softly = (x, hz) => { let v = 0; return x.map((s, i) => (v += (s - v) * (1 - Math.exp((-2 * Math.PI * hz(i)) / RATE)))); };

// Where something is at every moment, once every STEP samples, without a jump.
function places(path, n) {
  const list = path.length ? path : [{}];
  const all = list.map(({ at = 0, metres = 1, angle = 0, high = EARS - 0.1, behind = 0 }) => ({ at, metres: Math.max(0.3, metres), angle, high, behind }));
  return Array.from({ length: Math.ceil(n / STEP) + 2 }, (_, k) => {
    const t = (k * STEP) / RATE;
    const next = all.findIndex((p) => p.at > t);
    if (next === 0) return all[0];
    if (next < 0) return all.at(-1);
    const [a, b] = [all[next - 1], all[next]];
    const w = (t - a.at) / (b.at - a.at);
    const e = w * w * (3 - 2 * w);
    // The short way round, also from 170 degrees on the right to 170 on the left.
    const turn = ((((b.angle - a.angle) % 360) + 540) % 360) - 180;
    return { metres: a.metres + (b.metres - a.metres) * e, angle: a.angle + turn * e, high: a.high + (b.high - a.high) * e, behind: a.behind + (b.behind - a.behind) * e };
  });
}

// x: one channel, RATE samples a second. Gives both sides, "tail" seconds longer.
//   path    where it is, seen by the viewer: [{ at, metres, angle, high, behind }], at which second of the sound, how far away, at which angle
//           (0 straight ahead, 90 on the right, -90 on the left, 180 behind), how high above the ground, and how much a hill lies in the way, from 0
//           to 1. In between it moves evenly.
//   me      the voice of the viewer: right at the ears, but not as close and sharp as into a microphone. It needs no path.
//   inside  in a room or a hall, and not outdoors
export function around(x, { path = [], me = false, inside = false, tail = 0.5 } = {}) {
  const n = x.length + Math.round(tail * RATE);
  const dry = new Float32Array(n);
  dry.set(me ? filter(filter(x, shape('highshelf', 4200, { gain: -4 })), shape('bell', 240, { q: 0.8, gain: 1.5 })) : x);
  const where = places(me ? [{ metres: 1, angle: 0 }] : path, n);
  const now = (i, of) => { const k = Math.floor(i / STEP); const w = (i % STEP) / STEP; return where[k][of] * (1 - w) + where[k + 1][of] * w; };

  // The way there: quieter, but less so than outside, or nobody would hear a word from ten steps away. And duller.
  // Over the top of a hill comes mostly what is low.
  const direct = softly(dry, (i) => (18000 / (1 + Math.max(0, now(i, 'metres') - 1) / 5)) * (1 - 0.86 * now(i, 'behind'))).map((v, i) => v * Math.max(1, now(i, 'metres')) ** -0.6);
  // What the ground gives back comes a little later. Grass and earth swallow what is high.
  const low = softly(direct, () => 2200);
  const ground = low.map((_, i) => {
    const far = me ? 0.2 : now(i, 'metres');
    const way = me ? 2 * EARS : Math.hypot(far, EARS + now(i, 'high'));
    const at = i - ((way - far) / FAST) * RATE;
    if (at < 0) return 0;
    const k = Math.floor(at);
    return (low[k] + (low[k + 1] - low[k]) * (at - k)) * (me ? 0.05 : (0.45 * far) / way);
  });

  // Each ear hears it from another side.
  const beta = (2 * Math.PI * HEAD) / (2 * RATE);
  const sides = [-1, 1].map((ear) => {
    const out = new Float32Array(n);
    let [before, last] = [0, 0];
    for (let i = 0; i < n; i += 1) {
      const angle = rad(now(i, 'angle'));
      const to = Math.sin(angle) * ear; // 1: right in front of this ear
      const off = Math.acos(Math.max(-1, Math.min(1, to))); // how far the sound is away from it, 0 to PI
      const v = (direct[i] + ground[i]) * Math.SQRT2 * Math.cos((1 - to * 0.35) * (Math.PI / 4));
      // A head in the way takes away what is high, as measured by Brown and Duda, here a little less. So do the ears for what is behind.
      const g = me ? 1 : ((1.05 + 0.95 * Math.cos((off * 180) / 150)) / 0.7564) ** 0.6 * (1 - 0.45 * Math.max(0, -Math.cos(angle)));
      const y = ((beta + g) * v + (beta - g) * before - (beta - 1) * last) / (beta + 1);
      before = v;
      last = y;
      out[i] = y;
    }
    return out;
  });

  // What everything around gives back is as loud for something far away as for something close, and that is how far away sounds far.
  const all = softly(dry, () => (inside ? 5000 : 2200));
  for (const [ms, loud, side] of inside ? ROOM.near : OPEN) {
    const late = Math.round((ms * RATE) / 1000);
    sides.forEach((out, c) => { const g = db(loud) * (1 + (c ? side : -side) * 0.8); for (let i = late; i < n; i += 1) out[i] += all[i - late] * g; });
  }
  if (inside) echo(all, ROOM.tail).forEach((wet, c) => { for (let i = 0; i < n; i += 1) sides[c][i] += wet[i] * db(ROOM.wet); });
  return sides;
}

// The same from a file into a file. Gives how long it is and how high its highest peak, in dB.
export async function soundAround({ file, target, peak = -1, ...how }) {
  const sides = limit(around(await decode(file), how), db(peak));
  const top = writeWav(target, sides);
  return { seconds: sides[0].length / RATE, peak: Math.round(200 * Math.log10(top + 1e-9)) / 10 };
}
