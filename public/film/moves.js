// The animation library. Every move is a small recipe: give it the seconds since it began and it gives back a pose.
// Nothing is remembered between frames, so any moment can be drawn at any time, and a move made once works in every episode,
// for every character. Recipes for weight, anticipation and overlap follow the acting notes of manfye/blender-film-making
// (MIT licence, credit @chetaslua); the moves themselves are our own.
import { clamp, drift, easeIn, easeOut, hash, inOut, mix, smooth, spring } from './kit.js';
import { STAND, armTo, blend, pose, reach } from './people.js';

const TAU = Math.PI * 2;
const { cos, sin, abs, max, min, floor, PI } = Math;
const both = (o) => {
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    out[`${k}R`] = v;
    out[`${k}L`] = v;
  }
  return out;
};
const hands = (right, left, o) => ({ ...(right && armTo('R', right, o)), ...(left && armTo('L', left, o)) });
const pair = ([x, y, z], o) => hands([-x, y, z], [x, y, z], o); // both hands, mirrored
const ARMS = ['a', 'o', 't', 'e', 'w', 'v', 'u', 'z'].flatMap((k) => [`${k}R`, `${k}L`]);
const TOP = [...ARMS, 'nod', 'look', 'tip', 'neck', 'bend', 'twist', 'sway'];
// Legs from one move, arms and head from another: run while screaming.
export const layer = (legs, top, keys = TOP) => {
  const out = { ...legs };
  for (const k of keys) out[k] = top[k];
  return out;
};
export const arms = (legs, top) => layer(legs, top, ARMS);
const plus = (p, more) => {
  const out = { ...p };
  for (const [k, v] of Object.entries(more)) out[k] = (out[k] || 0) + v;
  return out;
};
// Key poses in time: [[0, a], [0.3, b, easeOut], ...]
const keys = (t, list) => {
  if (t <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i += 1) {
    const [at, p, ease = smooth] = list[i];
    if (t < at) return blend(list[i - 1][1], p, ease((t - list[i - 1][0]) / (at - list[i - 1][0])));
  }
  return list[list.length - 1][1];
};
// Turn the whole body around its middle instead of its feet, for falls and flips.
const tumble = (lean, { up = 0, h = 1.5, roll = 0 } = {}) => ({ lean, roll, y: up + h - h * cos(lean) * cos(roll), z: -h * sin(lean) });

// ---------- Walking and running: driven by the distance covered, so feet never slide ----------
function steps(p, { stride, stance, lift, heel, toe, kick = 0, wide = 0 }) {
  const out = {};
  for (const [q, shift] of [
    ['L', 0],
    ['R', 0.5],
  ]) {
    const u = (((p + shift) % 1) + 1) % 1;
    let z;
    let y = 0;
    let turn;
    if (u < stance) {
      const k = u / stance;
      z = mix(0.5, -0.5, k) * stride;
      turn = k < 0.2 ? -heel * (1 - smooth(k / 0.2)) : k > 0.6 ? toe * smooth((k - 0.6) / 0.4) : 0;
    } else {
      const k = (u - stance) / (1 - stance);
      z = mix(-0.5, 0.5, smooth(k)) * stride;
      y = lift * sin(PI * k ** 0.85) + kick * sin(PI * min(1, k * 1.7)) ** 2;
      turn = mix(toe + kick * 1.3 * sin(PI * min(1, k * 1.6)), -heel, smooth(k));
    }
    out[`f${q}z`] = z;
    out[`f${q}y`] = max(0, y);
    out[`f${q}p`] = turn;
    out[`f${q}x`] = -wide;
  }
  return out;
}
const far = (k, o, speed) => o.d ?? k * (o.speed ?? speed);
function walk(k, o = {}) {
  const { stride = 1.02, stance = 0.6, e = 1 } = o;
  const p = (far(k, o, 1.75) * stance) / stride + (o.seed || 0) * 0.37;
  const c = (shift = 0) => cos(TAU * (p - shift));
  const ht = -0.13 * c() * e;
  const twist = 0.27 * c(0.02) * e;
  const hr = 0.055 * c(0.3) * e;
  return pose(steps(p, { stride, stance, lift: 0.17 * e, heel: 0.32, toe: 0.55, wide: 0.05 }), {
    hy: -0.085 - 0.045 * cos(2 * TAU * (p - 0.08)),
    hx: 0.075 * c(0.3) * e,
    hr,
    ht,
    twist,
    sway: -hr * 1.35,
    bend: 0.05,
    look: -(ht + twist) * 0.86,
    nod: 0.03 * cos(2 * TAU * (p - 0.15)) - 0.03,
    tip: hr * 0.5,
    aL: 0.06 - 0.56 * c(0.03) * e,
    aR: 0.06 + 0.56 * c(0.03) * e,
    eL: 0.34 - 0.24 * c(0.09) * e,
    eR: 0.34 + 0.24 * c(0.09) * e,
    oL: 0.07,
    oR: 0.07,
  });
}
function run(k, o = {}) {
  const { stride = 1.3, stance = 0.36, e = 1 } = o;
  const p = (far(k, o, 6.4) * stance) / stride + (o.seed || 0) * 0.37;
  const c = (shift = 0) => cos(TAU * (p - shift));
  const ht = -0.2 * c();
  const twist = 0.46 * c(0.02);
  const s = steps(p, { stride, stance, lift: 0.34, heel: 0.12, toe: 0.7, kick: 0.2, wide: 0.1 });
  for (const q of ['L', 'R']) s[`f${q}z`] -= 0.16;
  return pose(s, {
    hy: -0.15 - 0.085 * cos(2 * TAU * (p - 0.17)),
    hx: 0.05 * c(0.18),
    hp: 0.2 * e,
    bend: 0.14 * e,
    hr: 0.05 * c(0.18),
    ht,
    twist,
    look: -(ht + twist) * 0.9,
    nod: -0.24 * e + 0.05 * cos(2 * TAU * (p - 0.25)),
    aL: 0.12 - 1.05 * c(0.03),
    aR: 0.12 + 1.05 * c(0.03),
    eL: 1.62 - 0.35 * c(0.08),
    eR: 1.62 + 0.35 * c(0.08),
    oL: 0.16,
    oR: 0.16,
    tL: 0.25,
    tR: 0.25,
  });
}
// Lifting every knee up high on tiptoe, hands like a cartoon thief.
function tiptoe(k, o = {}) {
  const stride = 0.86;
  const p = (far(k, o, 1.15) * 0.62) / stride + (o.seed || 0) * 0.37;
  const c = (s = 0) => cos(TAU * (p - s));
  return pose(steps(p, { stride, stance: 0.62, lift: 0.46, heel: -0.5, toe: 0.7 }), {
    hy: -0.12 - 0.06 * cos(2 * TAU * (p - 0.06)),
    bend: 0.3,
    hp: 0.06,
    hr: 0.05 * c(0.3),
    hx: 0.08 * c(0.3),
    nod: -0.24,
    sway: 0.08 * c(0.3),
    ...pair([0.62, 0.86, 0.62], { pole: [0.6, -0.8, -0.2] }),
    wR: 0.9 + 0.3 * c(0.1),
    wL: 0.9 - 0.3 * c(0.1),
  });
}
// How people walk in a town where nobody is allowed to run: painfully slow, very careful, very serious.
function creep(k, o = {}) {
  const stride = 0.66;
  const p = (far(k, o, 0.5) * 0.74) / stride + (o.seed || 0) * 0.37;
  const c = (s = 0) => cos(TAU * (p - s));
  return pose(steps(p, { stride, stance: 0.74, lift: 0.24, heel: 0.2, toe: 0.35 }), {
    hy: -0.05 - 0.03 * cos(2 * TAU * (p - 0.1)),
    hx: 0.11 * c(0.36),
    hr: 0.075 * c(0.36),
    sway: -0.13 * c(0.36),
    tip: 0.06 * c(0.4),
    aL: -0.42 * c(0.05),
    aR: 0.42 * c(0.05),
    oL: 0.32,
    oR: 0.32,
    eL: 0.2,
    eR: 0.2,
    wL: 0.5,
    wR: 0.5,
    bend: -0.03,
  });
}
const strut = (k, o = {}) => {
  const p = walk(k, { stride: 1.16, ...o, e: 1.35 });
  return plus(p, { bend: -0.16, nod: 0.02, tip: 0.05, oL: 0.2, oR: 0.2, eL: 0.3, eR: 0.3, hy: 0.015 });
};
const march = (k, o = {}) => {
  const p = walk(k, { stride: 0.96, ...o, e: 1.1 });
  return { ...p, bend: -0.07, nod: 0, hr: p.hr * 0.4, sway: 0, eL: 0.12, eR: 0.12 };
};
const drag = (k, o = {}) => {
  const p = walk(k, { stride: 0.7, speed: 0.9, ...o, e: 0.6 });
  return plus(p, { bend: 0.34, nod: 0.3, uL: -0.05, uR: -0.05, aL: 0.26, aR: 0.26, hy: -0.03 });
}; // sad walk

// ---------- Being alive while doing nothing ----------
function idle(k, o = {}) {
  const s = (o.seed || 1) * 7.3;
  const e = o.e ?? 1;
  const shift = smooth(0.5 + 1.6 * drift(k * 0.24 + s, 1)) * 2 - 1;
  const breath = sin(k * 1.9 + s);
  const b = 0.5 + 0.5 * breath;
  return pose({
    hx: 0.07 * shift * e,
    hr: 0.035 * shift * e,
    sway: -0.05 * shift * e,
    hy: -0.012 - 0.008 * breath,
    ht: 0.04 * drift(k * 0.3 + s, 2) * e,
    bend: 0.018 * breath,
    uL: 0.014 * b,
    uR: 0.014 * b,
    nod: 0.05 * drift(k * 0.45 + s, 3) * e - 0.012 * breath,
    look: 0.2 * drift(k * 0.33 + s, 4) * e,
    tip: 0.05 * drift(k * 0.38 + s, 5) * e,
    aL: 0.04 + 0.05 * drift(k * 0.5 + s, 6) * e,
    aR: 0.04 + 0.05 * drift(k * 0.46 + s, 7) * e,
    eL: 0.2 + 0.07 * drift(k * 0.4 + s, 8),
    eR: 0.2 + 0.07 * drift(k * 0.42 + s, 9),
    oL: 0.05 + 0.012 * b,
    oR: 0.05 + 0.012 * b,
    fRt: 0.12,
    fLt: 0.12,
  });
}
const on =
  (change, o = {}) =>
  (k, more = {}) => ({
    ...idle(k, { ...more, e: (more.e ?? 1) * (o.e ?? 0.6) }),
    ...(typeof change === 'function' ? change(k, more) : change),
  });
const HIPS = pair([0.79, 0.16, 0.12], { pole: [1, 0.1, -0.4] });
const hipsPose = on((k) => ({ ...HIPS, vR: -0.5, vL: -0.5, bend: -0.05 + 0.015 * sin(k * 1.9) }));
const folded = on((k, o) => {
  const s = 0.012 * sin(k * 1.9);
  return {
    ...armTo('R', [-0.12, 0.66 + s, 0.52], { pole: [0.6, -1, 0] }),
    ...armTo('L', [0.14, 0.54 + s, 0.62], { pole: [0.6, -1, 0] }),
    bend: -0.05,
    fRp: o.tap ? -0.34 * max(0, sin(k * 11)) : 0,
  };
});
const behind = on({ ...pair([0.3, 0.12, -0.52], { pole: [1, 0, 0.3] }), bend: -0.05 }, { e: 0.35 });
const think = on((k) => ({
  // The hand taps the chin and leaves the mouth free.
  ...armTo('R', [-0.2, 1.1 + 0.025 * max(0, sin(k * 5)), 0.62], { pole: [0.3, -1, 0.2] }),
  ...armTo('L', [-0.1, 0.62, 0.5], { pole: [0.5, -1, 0] }),
  nod: 0.06 + 0.04 * sin(k * 2.2),
  tip: 0.14,
  look: 0.18,
}));

// ---------- Talking with the body ----------
const point = on((k, o) => {
  const s = o.side || 'R';
  const g = spring(k - 0.16, 16, 9);
  const wind = smooth(k / 0.16) * (1 - smooth((k - 0.16) / 0.12));
  const a = pose(armTo(s, [s === 'R' ? -0.7 : 0.7, 0.7, 0.3]));
  const b = pose(armTo(s, [s === 'R' ? -0.78 : 0.78, o.high ?? 1.02, 1.4]));
  const p = blend(a, b, max(0, g));
  const out = {};
  for (const q of ['a', 'o', 't', 'e', 'z']) out[q + s] = p[q + s];
  const f = s === 'R' ? 1 : -1;
  return {
    ...out,
    bend: 0.1 * g - 0.12 * wind,
    twist: f * (0.28 * g - 0.2 * wind),
    look: -f * 0.24 * g,
    hz: 0.08 * g - 0.06 * wind,
    [`f${s === 'R' ? 'L' : 'R'}z`]: 0,
  };
});
// Jabbing, throwing the arms up, leaning in: a different gesture on every beat.
function argue(k, o = {}) {
  const s = o.seed || 1;
  const beat = 0.62;
  const i = floor(k / beat);
  const f = k / beat - i;
  const g = (n) => {
    const h = floor(hash(n * 3.1 + s * 1.7) * 5);
    const q = n % 2 ? 'R' : 'L';
    const x = q === 'R' ? -1 : 1;
    const base = { bend: 0.16, hz: 0.06, nod: -0.05 };
    if (h === 0) return pose(base, armTo(q, [0.6 * x, 1.0, 0.95]), { [`w${q}`]: 0.4, twist: -0.2 * x });
    if (h === 1) return pose(base, pair([1.05, 1.0, 0.55]), both({ w: 1 }), { bend: -0.06 });
    if (h === 2) return pose(base, armTo(q, [0.5 * x, 1.5, 0.55]), HIPSOF(q), { twist: -0.12 * x, tip: 0.12 * x });
    if (h === 3) return pose(base, pair([0.55, 0.72, 0.8]), both({ w: 0.5 }), { bend: 0.24 });
    return pose(base, armTo(q, [0.9 * x, 0.82, 1.0]), { twist: -0.3 * x, bend: 0.22 });
  };
  const jab = 0.06 * max(0, sin(f * TAU * 2)) * (1 - f);
  const p = blend(g(i - 1), g(i), spring(f * beat, 15, 9));
  return plus(p, { nod: 0.07 * sin(k * 13) * (1 - f) - jab, look: 0.06 * sin(k * 9), hy: -0.03 * sin(f * PI), aR: jab * 3, aL: jab * 2 });
}
const HIPSOF = (q) => {
  const other = q === 'R' ? 'L' : 'R';
  const out = {};
  for (const k of ['a', 'o', 't', 'e', 'z']) out[k + other] = HIPS[k + other];
  return out;
};
const shrug = on((k) => {
  const g = spring(k - 0.05, 12, 7) * (1 - 0.35 * smooth((k - 0.9) / 0.4));
  return {
    ...armsOf(blend(STAND, pose(pair([1.0, 0.62, 0.42], { pole: [0.2, -1, -0.3] })), g)),
    uL: 0.13 * g,
    uR: 0.13 * g,
    wR: 0.9 * g,
    wL: 0.9 * g,
    tip: 0.16 * g,
    bend: -0.05 * g,
    neck: -0.05 * g,
  };
});
const armsOf = (p) => {
  const out = {};
  for (const k of ARMS) out[k] = p[k];
  return out;
};
const waving = on((k, o) => {
  const q = o.side || 'R';
  const x = q === 'R' ? -1 : 1;
  const g = spring(k, 12, 8);
  const lazy = o.lazy ? 0.5 : 1;
  const p = blend(STAND, pose(armTo(q, [1.2 * x, 1.68, 0.2], { pole: [1, -0.6, 0] })), g);
  const s = sin(k * 11 * lazy);
  return { ...armsOf(p), [`o${q}`]: p[`o${q}`] + 0.16 * s * g, [`v${q}`]: 0.5 * s * g, tip: 0.07 * x * -1 * g, sway: 0.05 * x * g };
});
const stop = on((k) => {
  const g = spring(k - 0.08, 17, 9);
  return {
    ...armsOf(blend(STAND, pose(armTo('R', [-0.72, 1.2, 1.3])), g)),
    wR: 1.35 * g,
    bend: 0.06 * g,
    twist: 0.24 * g,
    look: -0.2 * g,
    hz: 0.07 * g,
  };
});
const salute = on(
  (k) => ({
    ...armsOf(blend(STAND, pose(armTo('R', [-0.56, 1.6, 0.42], { pole: [1, 0, 0.1] })), spring(k, 18, 11))),
    bend: -0.07,
    sway: 0,
    hx: 0,
  }),
  { e: 0.1 },
);
const facepalm = on((k) => {
  const g = spring(k - 0.1, 14, 9);
  return {
    ...armsOf(blend(STAND, pose(armTo('R', [-0.14, 1.52, 0.72], { pole: [0.6, -1, 0.2] })), g)),
    nod: 0.34 * g,
    tip: -0.08 * g,
    look: 0.1 * g,
    bend: 0.1 * g,
  };
});
const clap = on((k, o) => {
  const s = abs(sin(k * (o.slow ? 3.4 : 10)));
  return { ...pair([0.06 + 0.34 * s, 0.9, 0.72], { pole: [0.8, -0.8, 0] }), nod: 0.05 * s };
});
const whisper = on((k, o) => {
  const x = o.side === 'L' ? 1 : -1;
  const q = x > 0 ? 'L' : 'R';
  const g = smooth(k / 0.3);
  const hand = o.open ? [0.66 * x, 1.3, 0.5] : [0.42 * x, 1.42, 0.62]; // beside the mouth, or in front of it
  return {
    ...armsOf(blend(STAND, pose(armTo(q, hand, { pole: [1, -0.6, 0.2] })), g)),
    sway: 0.2 * x * -g,
    tip: 0.2 * x * -g,
    look: 0.35 * x * g,
    bend: 0.12 * g,
    hx: 0.12 * x * g,
  };
});
const nodding = on((k) => ({ nod: 0.2 * max(0, sin(k * 7)) }));
const shaking = on((k) => ({ look: 0.42 * sin(k * 8) }));
const write = on(
  (k) => ({
    ...armTo('L', [0.34, 0.5, 0.72], { pole: [0.8, -1, 0] }),
    ...armTo('R', [0.04 + 0.09 * sin(k * 9), 0.62 + 0.03 * sin(k * 23), 0.76], { pole: [0.9, -1, 0] }),
    nod: 0.26,
    look: 0.12,
    bend: 0.03,
  }),
  { e: 0.3 },
);
const offer = on((k) => ({ ...pair([0.36, 0.72, 0.95]), bend: 0.12 * spring(k, 10, 7) }));

// Over the counter, one hand next to the mouth. side: where the hand is, so it hides the mouth from everybody else.
const leanIn = on((k, o) => {
  const q = o.side || 'R';
  const x = q === 'R' ? -1 : 1;
  const g = spring(k, 11, 7);
  return {
    ...armTo(q, [0.5 * x, mix(0.5, 1.36, g), mix(0.3, 0.86, g)], { pole: [1, -0.5, 0.1] }),
    ...armTo(q === 'R' ? 'L' : 'R', [-0.62 * x, mix(0.3, 0.34, g), mix(0.3, 0.92, g)], { pole: [0.9, -0.6, 0] }),
    hp: 0.24 * g,
    bend: 0.36 * g,
    hz: -0.16 * g,
    neck: 0.1 * g,
    nod: -0.36 * g + 0.02 * sin(k * 9),
    tip: 0.1 * x * g,
    look: 0,
    [`f${q}z`]: -0.44 * g,
    [`f${q}p`]: 0.5 * g,
  };
});
// An ear for a secret. It is given with the whole body.
const listen = on((k, o) => {
  const q = o.side || 'L';
  const x = q === 'R' ? -1 : 1;
  const g = spring(k, 11, 7);
  return {
    ...armTo(q, [0.8 * x, mix(0.4, 1.46, g), mix(0.2, 0.14, g)], { pole: [1, -0.5, -0.2] }),
    hp: 0.12 * g,
    bend: 0.24 * g,
    neck: 0.06 * g,
    nod: -0.16 * g,
    look: -0.52 * x * g,
    tip: 0.14 * x * g,
  };
});
// Out of a window, as far as the hips allow, pointing at somebody and howling with laughter. The legs stay inside.
const leanOut = on((k) => {
  const g = spring(k, 11, 6);
  const ha = abs(sin(k * 8.6));
  return {
    ...armTo('R', [-0.62, mix(0.6, 1.16, g) + 0.06 * ha, mix(0.4, 1.42, g)], { pole: [1, -0.5, 0] }),
    ...armTo('L', [0.84, 0.06, mix(0.3, 0.72, g)], { pole: [1, 0.2, -0.4] }),
    hp: 0.42 * g,
    bend: 0.4 * g + 0.07 * ha,
    neck: 0.08 * g,
    nod: -0.72 * g - 0.12 * ha,
    fRz: -0.9,
    fLz: -0.9,
    tip: 0.08 * sin(k * 4.3),
    sway: 0.05 * sin(k * 4.3),
    hy: -0.04 * ha,
  };
});
// Into the microphone, with an arm for the people at the back.
const announce = on((k) => {
  const g = spring(k, 13, 8);
  const push = 0.05 * max(0, sin(k * 13));
  const wide = 0.5 + 0.5 * sin(k * 3.3);
  return {
    ...armTo('R', [mix(-0.6, -0.26, g), mix(0.4, 1.05, g), mix(0.4, 0.78, g)], { pole: [1, -0.9, 0] }),
    ...armTo('L', [mix(0.8, 1.24, g), mix(0.4, 1.02 + 0.4 * wide, g), mix(0.3, 0.6, g)], { pole: [1, -0.5, 0] }),
    wL: 0.7 * g,
    bend: 0.06 * g + push,
    nod: -0.1 * g + push,
    hy: -0.05 * abs(sin(k * 6.5)),
    sway: 0.05 * sin(k * 3.3),
    twist: -0.12 * g * wide,
  };
});
// Both arms around it, a cheek against it, and rocking from side to side.
const hug = on(
  (k) => {
    const g = spring(k + 0.4, 9, 6);
    const s = sin(k * 1.9);
    return {
      ...armTo('R', [0.12 * g, 1.08, 0.84], { pole: [1, -0.5, 0.4] }),
      ...armTo('L', [-0.1 * g, 0.72, 0.88], { pole: [1, -0.6, 0.4] }),
      bend: 0.1 * g,
      nod: 0.05,
      tip: 0.24 * g + 0.03 * s,
      look: 0.12,
      sway: 0.09 * s,
      hx: 0.06 * s,
      hr: 0.04 * s,
      uR: 0.05,
      uL: 0.05,
    };
  },
  { e: 0.2 },
);
// On both knees, with folded hands that ask for more with every word.
const KNEEL = { hy: -0.72, hz: -0.06, fRz: -0.86, fLz: -0.8, fRp: 1.35, fLp: 1.35, fRy: 0.1, fLy: 0.1 };
const beg = (k, o = {}) => {
  const g = spring(k, 10, 7);
  const ask = max(0, sin(k * 8.4));
  const e = idle(k, { ...o, e: 0.4 });
  return blend(
    STAND,
    pose(KNEEL, pair([0.13, 1.02 + 0.16 * ask, 0.72], { pole: [0.9, -1, 0] }), {
      bend: -0.04 + 0.1 * ask,
      nod: -0.34 - 0.08 * ask,
      look: e.look * 0.5,
      sway: 0.04 * sin(k * 3.1),
      uR: 0.06 * ask,
      uL: 0.06 * ask,
    }),
    max(0, min(1.06, g)),
  );
};
// Somebody hears their own stomach.
const hungry = on((k) => ({
  ...armTo('R', [-0.16 + 0.17 * cos(k * 7), 0.4 + 0.15 * sin(k * 7), 0.72], { pole: [0.9, -0.6, 0] }),
  ...armTo('L', [0.3 + 0.12 * cos(k * 7 + 2), 0.3 + 0.12 * sin(k * 7 + 2), 0.7], { pole: [0.9, -0.6, 0] }),
  bend: -0.08,
  nod: 0.05 + 0.03 * sin(k * 3.5),
  sway: 0.03 * sin(k * 3.5),
}));

// ---------- Big feelings ----------
function laugh(k, o = {}) {
  const g = spring(k, 11, 6);
  const ha = max(0, sin(k * 15 + (o.seed || 0)));
  const roll = 0.5 + 0.5 * sin(k * 2.3 + (o.seed || 0));
  return pose(armTo('R', [-0.3, 0.42, 0.5]), armTo('L', [0.4, 0.5, 0.5]), {
    fRx: 0.08,
    fLx: 0.08,
    hy: -0.07 - 0.05 * ha,
    hp: 0.05,
    bend: (mix(-0.3, 0.34, roll) + 0.05 * ha) * g,
    nod: mix(-0.42, 0.2, roll) + 0.08 * ha,
    uR: 0.05 * ha,
    uL: 0.05 * ha,
    sway: 0.08 * sin(k * 1.7),
    tip: 0.1 * sin(k * 2.1),
    aR: 0.4,
    eR: 1.5,
  });
}
const rofl = (k, o = {}) => {
  const ha = max(0, sin(k * 15));
  return pose(
    {
      ...tumble(-PI / 2, { up: -1.16, h: 1.5 }),
      roll: 0.5 * sin(k * 3.4 + (o.seed || 0)),
      loose: 1,
      sR: 1.3 + 0.5 * sin(k * 12),
      sL: 1.3 + 0.5 * sin(k * 12 + 2.4),
      bR: 1.2 + 0.5 * sin(k * 12 + 0.8),
      bL: 1.2 + 0.5 * sin(k * 12 + 3),
      bend: 0.3 + 0.08 * ha,
      nod: 0.2 + 0.1 * ha,
    },
    pair([0.3, 0.45, 0.5]),
  );
};
function cry(k, o = {}) {
  const g = spring(k, 9, 6);
  const sob = max(0, sin(k * 9)) ** 2;
  const gulp = floor(k * 0.9 + (o.seed || 0)) % 3 === 2 ? 1 : 0;
  return pose(pair([0.4, 1.46 + 0.03 * sob, 0.6], { pole: [1, -0.7, 0] }), {
    bend: 0.26 * g - 0.3 * gulp * sob,
    nod: 0.3 * g - 0.4 * gulp,
    uR: 0.09 * sob,
    uL: 0.09 * sob,
    hy: -0.06 - 0.03 * sob,
    sway: 0.05 * sin(k * 2.1),
    fRt: -0.15,
    fLt: -0.15,
    vR: 0.5 * sin(k * 7),
    vL: 0.5 * sin(k * 7),
  });
}
const wail = (k) => {
  const g = spring(k, 10, 6);
  return pose({
    ...both({ a: -0.25, o: 0.42, e: 0.2, w: 0.8 }),
    bend: -0.24 * g,
    nod: -0.55 * g + 0.04 * sin(k * 30),
    hy: -0.05,
    uL: 0.06 * abs(sin(k * 6)),
    uR: 0.06 * abs(sin(k * 6)),
  });
};
function scream(k) {
  const g = spring(k - 0.08, 14, 7);
  const duck = smooth(k / 0.08) * (1 - smooth((k - 0.08) / 0.1));
  const j = (n) => 0.05 * sin(k * 41 + n);
  return blend(
    pose({ hy: -0.18 * duck, bend: 0.2 * duck }),
    pose(pair([0.98 + j(1), 1.62 + j(2), 0.36], { pole: [1, -0.4, -0.2] }), {
      bend: -0.16 + j(3) * 0.5,
      nod: -0.24,
      sway: j(4),
      look: j(5),
      hy: 0.0,
      fRx: 0.1,
      fLx: 0.1,
      wR: 0.5,
      wL: 0.5,
      neck: 0.05,
    }),
    max(0, g),
  );
}
const panic = (k, o = {}) => {
  const p = run(k, { ...o, e: 0.5 });
  const s = scream(1 + k);
  return { ...arms(p, s), aR: s.aR + 0.5 * sin(k * 17), aL: s.aL - 0.5 * sin(k * 17), look: p.look + 0.5 * sin(k * 5), nod: -0.2 };
};
const clutch = on((k) => {
  const g = spring(k - 0.05, 15, 8);
  return {
    ...armsOf(blend(STAND, pose(pair([0.6, 1.66, 0.12], { pole: [1, 0, 0.1] })), g)),
    bend: -0.1 * g + 0.02 * sin(k * 20),
    nod: -0.08 * g,
    hy: -0.05 * g,
    look: 0.1 * sin(k * 6),
  };
}); // hands on the head
const gasp = (k) => {
  const g = spring(k - 0.06, 15, 7);
  const dip = smooth(k / 0.06) * (1 - smooth((k - 0.06) / 0.08));
  return blend(
    pose({ hy: -0.08 * dip, bend: 0.08 * dip }),
    pose(pair([0.52, 1.46, 0.5], { pole: [1, -0.5, 0] }), {
      bend: -0.22,
      hp: -0.05,
      nod: -0.06,
      neck: 0.08,
      hz: -0.1,
      fRz: -0.2,
      hy: -0.03 + 0.01 * sin(k * 24),
    }),
    max(0, g),
  );
};
const cower = (k) => {
  const g = spring(k, 12, 7);
  const j = 0.02 * sin(k * 37);
  return blend(
    STAND,
    pose(pair([0.46, 1.7, 0.34], { pole: [1, 0, 0.6] }), {
      hy: -0.5 + j,
      hz: -0.12,
      hp: 0.3,
      bend: 0.5,
      nod: 0.3,
      sway: j * 2,
      fRx: 0.1,
      fLx: 0.1,
      kR: 0.3,
      kL: 0.3,
    }),
    max(0, g),
  );
};
// Hands on the knees, out of breath. beats: the moments of every "huss", so the body gives each one a push.
function pant(k, o = {}) {
  const beats = o.beats || [0.1, 0.42, 0.74];
  let hit = 0;
  for (const b of beats) {
    const d = k - b;
    if (d > -0.09 && d < 0.34) hit = max(hit, d < 0 ? 0 : (1 - d / 0.34) * min(1, d / 0.035));
    if (d <= 0 && d > -0.12) hit -= 0.45 * sin(((d + 0.12) / 0.12) * PI);
  }
  const slow = 0.3 * sin(k * 5.2);
  const p = pose({
    hy: -0.34 - 0.04 * hit,
    hz: -0.26,
    hp: 0.5,
    bend: 0.4 - 0.17 * hit + 0.03 * slow,
    nod: -0.74 + 0.26 * hit,
    neck: 0.05 * hit,
    uR: 0.03 + 0.06 * hit,
    uL: 0.03 + 0.06 * hit,
    fRx: 0.16,
    fLx: 0.16,
    kR: 0.22,
    kL: 0.22,
    fRt: 0.34,
    fLt: 0.34,
    sway: 0.03 * sin(k * 2.7),
  });
  return reach(reach(p, 'R', [-0.6, 0.72, 0.34], { pole: [1, 0.1, -0.5] }), 'L', [0.6, 0.72, 0.34], { pole: [1, 0.1, -0.5] });
}

// ---------- Falling ----------
const flail = (k, o = {}) => {
  const s = (o.seed || 1) * 2.1;
  return pose({
    loose: 1,
    sR: 0.5 * sin(k * 13 + s),
    sL: 0.5 * sin(k * 13 + s + 2.6),
    bR: 0.7 + 0.5 * sin(k * 13 + s + 1),
    bL: 0.7 + 0.5 * sin(k * 13 + s + 3.6),
    qR: 0.24,
    qL: 0.24,
    aR: 2.4 + 0.7 * sin(k * 15 + s),
    aL: 2.4 + 0.7 * sin(k * 15 + s + 2.3),
    oR: 0.5 + 0.3 * sin(k * 11 + s),
    oL: 0.5 + 0.3 * sin(k * 12 + s),
    eR: 0.5,
    eL: 0.5,
    bend: -0.15 + 0.1 * sin(k * 9),
    nod: -0.2 + 0.15 * sin(k * 10),
    look: 0.2 * sin(k * 8),
  });
};
const FLAT = pose({
  ...tumble(PI / 2, { up: -1.13, h: 1.5 }),
  loose: 1,
  sR: -0.06,
  sL: -0.1,
  bR: 0.12,
  bL: 0.2,
  qR: 0.2,
  qL: 0.16,
  aR: 2.75,
  aL: 2.6,
  oR: 0.34,
  oL: 0.5,
  eR: 0.35,
  eL: 0.2,
  nod: -0.05,
  look: 0.35,
  fRp: 1.1,
  fLp: 1.1,
});
const BACK = pose({
  ...tumble(-PI / 2, { up: -1.12, h: 1.5 }),
  loose: 1,
  sR: 0.14,
  sL: 0.3,
  bR: 0.2,
  bL: 0.7,
  qR: 0.3,
  qL: 0.2,
  aR: 0.2,
  aL: 0.5,
  oR: 1.2,
  oL: 1.35,
  eR: 0.3,
  eL: 0.4,
  nod: 0.05,
  look: -0.2,
});
// Falling for so long that there is time for breakfast. drop: how fast, in units a second.
const skySnack = (k, o = {}) => {
  const c = (k + (o.skip || 0)) % 2.4;
  const g = smooth((c - 0.62) / 0.2) * (1 - smooth((c - 1.02) / 0.22));
  const dip = smooth((c - 0.1) / 0.18) * (1 - smooth((c - 0.45) / 0.18));
  const x = mix(mix(-0.95, -0.1, dip), -0.22, g);
  const y = mix(mix(0.8, 0.8, dip), 0.9, g);
  const z = mix(mix(0.62, 0.86, dip), 0.98, g);
  return pose(
    {
      loose: 1,
      y: -(o.drop ?? 18) * k + 0.12 * sin(k * 5),
      lean: -(o.lie ?? 0.5) + 0.05 * sin(k * 3.7),
      hr: 0.1 * sin(k * 2.7),
      hp: -0.1,
      sR: 1.42 + 0.06 * sin(k * 11),
      sL: 1.42 + 0.06 * sin(k * 12 + 1),
      bR: 1.7 + 0.08 * sin(k * 13),
      bL: 1.86 + 0.08 * sin(k * 12 + 2),
      qR: 0.34,
      qL: 0.34,
      bend: 0.08,
      sway: -0.06 * sin(k * 3.1),
      tip: 0.05 * sin(k * 2.2),
      nod: 0.1 * g,
    },
    armTo('L', [0.24, 0.46, 0.8], { pole: [0.8, -1, 0] }),
    armTo('R', [x, y, z], { pole: [0.9, -0.8, 0] }),
  );
};
// Out of the sky and into the ground. hit: when it lands, height: where it comes from.
// land: 'sit' comes down on the behind, legs out, as if that was the plan (seat: how high above the spot).
function skyfall(k, o = {}) {
  const hit = o.hit ?? 0.7;
  const h = o.height ?? 26;
  if (o.land === 'sit') return sitDown(k - hit, k, k < hit ? h * (1 - clamp(k / hit) ** 1.5) : 0, o);
  if (k < hit) {
    const f = k / hit;
    const p = flail(k * 1.4, o);
    return {
      ...p,
      ...tumble(0.4 + 1.17 * f ** 2 + 0.15 * sin(k * 9), { up: h * (1 - f ** 1.5) - 1.0 * f, h: 1.5 }),
      roll: 0.35 * sin(k * 7) * (1 - f),
      sq: mix(1, 1.18, f),
    };
  }
  const d = k - hit;
  const hop = d < 0.36 ? 0.55 * 4 * (d / 0.36) * (1 - d / 0.36) : d < 0.56 ? 0.13 * 4 * ((d - 0.36) / 0.2) * (1 - (d - 0.36) / 0.2) : 0;
  const thud = Math.exp(-d * 9) * cos(d * 32);
  const lift = clamp(hop * 1.2);
  return {
    ...FLAT,
    y: FLAT.y + hop,
    bend: -0.5 * lift,
    sR: -0.06 - 0.7 * lift - 0.35 * max(0, thud),
    sL: -0.1 - 0.6 * lift - 0.35 * max(0, thud),
    bR: 0.12 + 1.1 * max(0, thud),
    bL: 0.2 + 0.9 * max(0, thud),
    aR: 2.75 - 0.9 * lift,
    aL: 2.6 - 0.8 * lift,
    sq: 1,
  };
}
function sitDown(d, k, high, o = {}) {
  const legs = { hy: 0.33 - 1.16 + (o.seat ?? 0), hz: -0.1, loose: 1, fRz: 0.7, fLz: 0.7, qR: 0.24, qL: 0.24 };
  const j = d < 0 ? 1 : 0;
  const hop =
    d > 0 && d < 0.26
      ? 0.42 * 4 * (d / 0.26) * (1 - d / 0.26)
      : d > 0 && d < 0.4
        ? 0.07 * 4 * ((d - 0.26) / 0.14) * (1 - (d - 0.26) / 0.14)
        : 0;
  const thud = d < 0 ? 0 : Math.exp(-d * 9) * cos(d * 30);
  const up = clamp(hop * 2.2);
  return pose(
    legs,
    armTo('L', [0.72 + 0.2 * up, 0.1 + 0.9 * up + 0.5 * j, 0.5], { pole: [1, -0.4, 0] }),
    armTo('R', [-0.78 - 0.1 * up, 0.74 + 0.5 * up + 0.3 * j, 0.5], { pole: [0.9, -1, -0.2] }),
    {
      y: high + hop,
      sR: 1.46 + 0.22 * up - 0.12 * thud + 0.08 * j * sin(k * 31),
      sL: 1.46 + 0.16 * up - 0.12 * thud + 0.08 * j * sin(k * 28 + 1),
      bR: 0.16 + 0.5 * up,
      bL: 0.2 + 0.4 * up,
      bend: 0.06 + 0.3 * max(0, thud) - 0.16 * up,
      nod: 0.3 * max(0, thud) - 0.1 * up,
      neck: -0.07 * max(0, thud),
      sq: d < 0 ? 1.1 : 1 - 0.16 * max(0, thud),
    },
  );
}
function trip(k, o = {}) {
  // running, a caught foot, a flight, a face full of road
  const go = o.at ?? 0.5;
  if (k < go) return run(k, o);
  const d = k - go;
  const start = run(go, o);
  const fly = pose({
    ...tumble(0.95, { up: 0.24, h: 1.3 }),
    loose: 1,
    sR: -0.7,
    sL: -0.2,
    bR: 0.9,
    bL: 0.4,
    aR: 2.5,
    aL: 2.8,
    oR: 0.6,
    oL: 0.6,
    eR: 0.3,
    eL: 0.2,
    nod: -0.5,
    bend: -0.2,
  });
  const slide = { ...FLAT, sR: -0.5, sL: -0.75, bR: 0.9, bL: 1.1, bend: -0.12 };
  const p = keys(d, [
    [0, start],
    [0.2, fly, easeOut],
    [0.38, slide, easeIn],
    [0.62, FLAT],
    [9, FLAT],
  ]);
  const bounce = d > 0.38 && d < 0.58 ? 0.2 * sin(((d - 0.38) / 0.2) * PI) : 0;
  return { ...p, y: p.y + bounce, z: p.z + 2.2 * easeOut(d / 0.8) };
}
function slip(k, o = {}) {
  const go = o.at ?? 0.2;
  const d = k - go;
  if (d < 0) return walk(k, o);
  const start = walk(go, o);
  const up = pose({
    ...tumble(-1.25, { up: 0.95, h: 1.2 }),
    loose: 1,
    sR: 1.2,
    sL: 0.8,
    bR: 0.1,
    bL: 0.4,
    aR: 1.8,
    aL: 1.6,
    oR: 1.1,
    oL: 1.2,
    eR: 0.3,
    eL: 0.3,
    nod: 0.3,
    bend: 0.2,
  });
  const p = keys(d, [
    [0, start],
    [0.2, up, easeOut],
    [0.42, { ...up, y: up.y + 0.1, lean: -1.42 }, smooth],
    [0.56, BACK, easeIn],
    [9, BACK],
  ]);
  return { ...p, y: p.y + (d > 0.56 && d < 0.74 ? 0.16 * sin(((d - 0.56) / 0.18) * PI) : 0) };
}
const faint = (k) => {
  const wob = pose({ sway: 0.2 * sin(k * 7) * smooth(k / 0.4), nod: -0.2, tip: 0.2, bend: -0.1 });
  return keys(k, [
    [0, STAND],
    [0.45, wob],
    [0.95, BACK, easeIn],
    [9, BACK],
  ]);
};
const getUp = (k, o = {}) => {
  const from = o.from === 'back' ? BACK : FLAT;
  const kneel = pose({ hy: -0.56, hz: -0.1, hp: 0.36, bend: 0.4, nod: -0.2, fRz: -0.55, fRp: 0.9, fLz: 0.36 }, pair([0.6, 0.0, 0.6]));
  return keys(k, [
    [0, from],
    [0.45, kneel, inOut],
    [0.62, kneel],
    [1, STAND, inOut],
  ]);
};

// Diving at something: two steps, a leap with both arms out, then a slide on the belly. far: how far away it lands.
function dive(k, o = {}) {
  const hit = o.hit ?? 1;
  const far2 = o.far ?? 4.4;
  const go = Math.max(0.05, hit - 0.62);
  if (k < go) {
    const f = k / go;
    return plus(run(k, { ...o, d: k * 5 }), { z: 0, hy: -0.12 * f, bend: 0.16 * f });
  }
  const d = k - go;
  const f = clamp(d / (hit - go));
  const leap = pose({
    ...tumble(mix(0.55, 1.5, smooth(f)), { up: mix(0.1, -1.1, f * f) + 1.7 * 4 * f * (1 - f) * 0.55, h: 1.5 }),
    loose: 1,
    sR: -0.15,
    sL: -0.4,
    bR: 0.25,
    bL: 0.7,
    qR: 0.4,
    qL: 0.3,
    aR: 2.9,
    aL: 2.85,
    oR: 0.22,
    oL: 0.22,
    eR: 0.06,
    eL: 0.06,
    nod: -0.75,
    bend: -0.16,
  });
  const p = f < 0.18 ? blend(run(go, { ...o, d: go * 5 }), leap, smooth(f / 0.18)) : leap;
  if (k < hit) return { ...p, z: p.z + far2 * f };
  const e = k - hit;
  const slide = 1 - Math.exp(-e * 5);
  const kick = Math.exp(-e * 5) * sin(min(1, e / 0.2) * PI);
  return {
    ...FLAT,
    z: FLAT.z + far2 + 1.1 * slide,
    aR: 2.9,
    aL: 2.85,
    oR: 0.2,
    oL: 0.2,
    eR: 0.1,
    eL: 0.1,
    nod: -0.55,
    sR: -0.1 - 0.5 * kick,
    sL: -0.14 - 0.7 * kick,
    bR: 0.1 + 1.0 * kick,
    bL: 0.2 + 1.2 * kick,
    look: 0,
  };
}
// Blown into the sky. hit: the moment of the bang.
function launch(k, o = {}) {
  const hit = o.hit ?? 0.6;
  if (k < hit) return cower(k, o);
  const d = k - hit;
  const p = flail(k * 1.3, o);
  const up = 30 * d - 5 * d * d;
  const lean = (o.seed || 1) % 2 ? 5.2 * d : -4.6 * d;
  return {
    ...p,
    ...tumble(lean, { up, h: 1.5 }),
    roll: 0.8 * sin(d * 4 + (o.seed || 1)),
    z: -1.5 * sin(lean) + 1.4 * d,
    sq: 1 + 0.3 * Math.exp(-d * 5),
  };
}

// Hanging in the sky like a lamp: arms and legs have nothing to do up there. hit: when they are pulled up, by the belly.
const limp = (k, o = {}) => {
  const w = (n, pace = 1.3) => (o.much ?? 1) * sin(k * pace + (o.seed || 1) * 1.7 + n);
  return pose({
    loose: 1,
    y: 0.06 * w(0),
    roll: 0.05 * w(2, 0.7),
    lean: 0.03 * w(1, 0.9),
    sR: 0.1 + 0.15 * w(0.4, 1.6),
    sL: 0.02 + 0.15 * w(2.1, 1.6),
    bR: 0.34 + 0.12 * w(1.5, 1.6),
    bL: 0.46 + 0.12 * w(3, 1.6),
    qR: 0.24,
    qL: 0.24,
    aR: 0.1 + 0.07 * w(1.2),
    aL: 0.1 + 0.07 * w(2.7),
    oR: 0.86 + 0.05 * w(0.7),
    oL: 0.86 + 0.05 * w(3.1),
    eR: 0.3,
    eL: 0.3,
    wR: -0.2,
    wL: -0.2,
    nod: 0.1,
    tip: 0.05 * w(1.9, 0.8),
  });
};
function dangle(k, o = {}) {
  if (o.hit === undefined) return limp(k, o);
  const d = k - o.hit;
  if (d <= 0) return STAND;
  // First the belly goes, then everything that hangs on it. At the top it stops with a jerk and swings.
  const height = o.height ?? 9;
  const long = 0.6;
  const p = clamp(d / long);
  const after = Math.max(0, d - long);
  const trail = pose({ loose: 1, sR: -0.1, sL: 0.16, bR: 0.2, bL: 0.5, qR: 0.12, qL: 0.12, aR: 0.3, aL: 0.3, oR: 0.5, oL: 0.5, nod: 0.4, bend: 0.24 });
  const pulled = blend(blend(STAND, trail, smooth(d / 0.12)), limp(k, o), smooth(after / 0.3));
  return {
    ...pulled,
    y: height * (1 - (1 - p) ** 1.8) + pulled.y * p + (after ? 0.9 * Math.exp(-after * 5) * sin(after * 15) : 0),
    roll: 0.14 * sin(d * 17) * Math.exp(-after * 3),
    sq: 1 + 0.24 * smooth(d / 0.12) * (1 - smooth((d - long * 0.7) / 0.3)),
  };
}

// Up a ladder, hand over hand. speed: how fast he comes up. The ladder is in front of him, close enough to hug.
const climb = (k, o = {}) => {
  const speed = o.speed ?? 1.5;
  const up = k * speed;
  const f = (up / 1.44) * TAU;
  const [r, l] = [0.5 + 0.5 * sin(f), 0.5 - 0.5 * sin(f)];
  const step = (g) => 0.12 + 0.62 * g;
  return pose(
    {
      y: up,
      hy: -0.16,
      hx: 0.05 * sin(f),
      hr: 0.06 * sin(f),
      bend: 0.1,
      sway: -0.05 * sin(f),
      fRy: step(l),
      fLy: step(r),
      fRz: 0.34,
      fLz: 0.34,
      fRx: 0.04,
      fLx: 0.04,
      fRp: 0.12,
      fLp: 0.12,
      nod: -0.24 + 0.04 * sin(f * 2),
    },
    armTo('R', [-0.5, 1.12 + 0.52 * r, 0.62], { pole: [1, -0.6, -0.2] }),
    armTo('L', [0.5, 1.12 + 0.52 * l, 0.62], { pole: [1, -0.6, -0.2] }),
  );
};
// One finger, one button, a lot of respect. at: when the finger gets there.
const press = on(
  (k, o) => {
    const at = o.at ?? 0.4;
    const g = smooth((k - at + 0.26) / 0.24);
    const back = smooth((k - at - 0.24) / 0.3);
    const f = g * (1 - 0.75 * back);
    return {
      ...armTo('R', [mix(-0.7, -0.34, f), mix(0.3, 1.02, f), mix(0.3, 1.24, f)], { pole: [1, -0.8, 0] }),
      bend: 0.12 * f,
      nod: 0.08 * f,
      hz: 0.06 * f,
      twist: 0.2 * f,
      look: -0.06 * f,
    };
  },
  { e: 0.4 },
);

// ---------- Sitting, eating, driving ----------
// seat: how high the top of the seat is. On a grown-up's chair the legs of a kid just dangle.
const seat = (h = 1.38, k = 0) => ({
  hy: h + 0.33 - 1.16,
  hz: -0.1,
  loose: clamp((h - 0.2) / 0.25),
  fRz: 0.62,
  fLz: 0.62,
  sR: 1.44,
  sL: 1.44,
  bR: 1.3 + 0.12 * sin(k * 3.1),
  bL: 1.3 + 0.12 * sin(k * 3.1 + 2),
  qR: 0.06,
  qL: 0.06,
});
const SIT = (h, k) => pose(seat(h, k), pair([0.5, 0.1, 0.62]), { bend: 0.04 });
const sit = (k, o = {}) => {
  const h = o.seat ?? 1.38;
  const e = idle(k, o);
  const down = keys(k, [
    [0, o.from === 'seat' ? SIT(h) : STAND],
    [0.16, pose({ bend: 0.12, hy: -0.03 })],
    [0.52, SIT(h - 0.04), inOut],
    [0.7, SIT(h, k)],
  ]);
  const g = o.from === 'seat' ? 1 : smooth((k - 0.5) / 0.4);
  return plus(g >= 1 && o.from === 'seat' ? SIT(h, k) : down, { nod: e.nod * g, look: e.look * g, tip: e.tip * g, bend: e.bend * g });
};
const standUp = (k, o = {}) => {
  const h = o.seat ?? 1.38;
  return keys(k, [
    [0, SIT(h)],
    [0.2, { ...SIT(h), bend: 0.5, hp: 0.12 }],
    [0.5, pose({ hy: -0.12, bend: 0.2 }), inOut],
    [0.72, STAND],
  ]);
};
const drive = (k, o = {}) => {
  const turn = (o.steer ?? 0.5) * sin(k * 2.1 + (o.seed || 0));
  const bump = 0.012 * sin(k * 23) + 0.02 * drift(k * 5, 2);
  return pose(
    seat(o.seat ?? 1.3),
    armTo('R', [-0.36 + 0.05 * turn, 0.68 + 0.26 * turn, 0.94], { pole: [1, -1, 0] }),
    armTo('L', [0.36 + 0.05 * turn, 0.68 - 0.26 * turn, 0.94], { pole: [1, -1, 0] }),
    { hy: (o.seat ?? 1.3) - 0.83 + bump, bend: 0.03, sway: -0.1 * turn, look: 0.24 * turn, nod: -0.02 + bump },
  );
};
// Paddling, sitting down: deep on one side, over the lap, deep on the other. It does not get you anywhere without water.
const row = (k, o = {}) => {
  const f = k * (o.pace ?? 4.4);
  const side = sin(f * 0.5) >= 0 ? 1 : -1;
  const s = abs(sin(f * 0.5));
  const dig = sin(f);
  return pose(
    seat(o.seat ?? 0.9, 0),
    armTo('R', [mix(-0.34, side > 0 ? 0.24 : -0.86, s), side > 0 ? 1.12 : 0.56 - 0.1 * s, 0.7 + 0.2 * dig * side], { pole: [1, -0.7, 0] }),
    armTo('L', [mix(0.34, side > 0 ? 0.86 : -0.24, s), side > 0 ? 0.56 - 0.1 * s : 1.12, 0.7 + 0.2 * dig * side], { pole: [1, -0.7, 0] }),
    {
      bend: 0.16 + 0.12 * dig,
      twist: 0.26 * side * s,
      look: -0.2 * side * s,
      sway: -0.14 * side * s,
      nod: -0.08,
      bR: 0.5,
      bL: 0.5,
      sR: 1.3,
      sL: 1.3,
    },
  );
};
const bite = (k) => {
  const c = (k % 1.7) / 1.7;
  return smooth(c / 0.18) * (1 - smooth((c - 0.3) / 0.16));
};
const eat = (k, o = {}) => {
  const g = bite(k);
  const chew = (1 - g) * sin(k * 16) * 0.03;
  const base = o.seated ? SIT(o.seat ?? 1.38, k) : idle(k, { ...o, e: 0.5 });
  return {
    ...base,
    ...armTo('R', [mix(-0.42, -0.1, g), mix(0.78, 1.42, g), mix(0.72, 0.78, g)], { pole: [0.8, -1, 0] }),
    twist: -0.16 * g,
    look: 0.1 * g,
    nod: 0.12 * g + chew,
    bend: 0.08,
  };
};
const drink = (k, o = {}) => {
  const c = (k % 2.6) / 2.6;
  const g = smooth(c / 0.16) * (1 - smooth((c - 0.6) / 0.16));
  const base = o.seated ? SIT(o.seat ?? 1.38, k) : idle(k, { ...o, e: 0.5 });
  return {
    ...base,
    ...armTo('R', [mix(-0.5, -0.12, g), mix(0.72, 1.5, g), mix(0.7, 0.8, g)], { pole: [1, -0.6, 0] }),
    wR: 0.7 * g,
    nod: -0.42 * g + 0.03 * sin(k * 14) * g,
    bend: -0.1 * g,
    twist: -0.14 * g,
  };
};

// ---------- The law ----------
const handsUp = on(
  (k) => {
    const g = spring(k, 14, 8);
    return {
      ...armsOf(blend(STAND, pose(pair([1.02, 1.6, 0.16], { pole: [1, -0.6, 0] })), g)),
      wR: 0.5 * g,
      wL: 0.5 * g,
      hy: -0.03,
      neck: -0.05 * g,
    };
  },
  { e: 0.4 },
);
const cuffed = on(
  (k) => ({ ...pair([0.2, 0.1, -0.56], { pole: [1, 0.1, 0.4] }), bend: 0.16, nod: 0.26 + 0.03 * sin(k * 2), uR: 0.05, uL: 0.05 }),
  { e: 0.5 },
);
const ledAway = (k, o = {}) => {
  const p = walk(k, { stride: 0.72, speed: 1.2, ...o, e: 0.7 });
  return { ...p, ...pair([0.2, 0.1, -0.56], { pole: [1, 0.1, 0.4] }), bend: 0.2, nod: 0.3, look: 0.1 * sin(k * 2) };
};
const leading = (k, o = {}) => ({
  ...walk(k, { stride: 0.72, speed: 1.2, ...o, e: 0.7 }),
  ...armTo(o.side || 'L', [(o.side || 'L') === 'L' ? 1.1 : -1.1, 0.72, 0.6]),
});
const cuffing = on((k) => ({ ...pair([0.24, 0.3 + 0.03 * sin(k * 9), 0.95]), bend: 0.2, nod: 0.16 }), { e: 0.4 });

// ---------- Money, dances, magic ----------
const rainMoney = on(
  (k, o) => {
    const f = (k * (o.rate || 3.2)) % 1;
    const flick = f < 0.35 ? easeOut(f / 0.35) : 1 - smooth((f - 0.35) / 0.65);
    return {
      ...armTo('L', [0.42, 1.16, 0.62], { pole: [0.8, -1, 0] }),
      ...armTo('R', [mix(0.16, -0.72, flick), mix(1.26, 1.34, flick), mix(0.66, 0.92, flick)], { pole: [0.9, -0.8, 0] }),
      wR: mix(0.2, 1.1, flick),
      bend: -0.1,
      nod: -0.06,
      hx: 0.08 * sin(k * 5),
      hr: 0.05 * sin(k * 5),
      hy: -0.05 + 0.03 * cos(k * 10),
    };
  },
  { e: 0.4 },
);
const tossMoney = on((k) => {
  const p = keys(k % 1.5, [
    [0, pose(pair([0.5, 0.4, 0.5]), { hy: -0.12, bend: 0.2 })],
    [0.24, pose(pair([0.5, 0.3, 0.46]), { hy: -0.2, bend: 0.28 })],
    [0.42, pose(pair([0.86, 1.72, 0.4]), { bend: -0.2, nod: -0.3, hy: 0 }), easeOut],
    [1.5, pose(pair([1.0, 1.5, 0.3]), { bend: -0.14, nod: -0.24 })],
  ]);
  return p;
});
export const DANCES = {
  bop: (k, o = {}) => {
    const b = k * (o.beat || 2);
    const s = sin(PI * b);
    const d = abs(cos(PI * b));
    return pose(
      {
        hy: -0.05 - 0.12 * d,
        hx: 0.16 * s,
        hr: -0.09 * s,
        sway: 0.16 * s,
        tip: -0.12 * s,
        nod: 0.1 * d,
        twist: 0.12 * s,
        fRx: 0.08,
        fLx: 0.08,
        fRp: s > 0 ? 0.4 * s : 0,
        fLp: s < 0 ? -0.4 * s : 0,
      },
      armTo('R', [-0.72, 0.92 + 0.24 * s, 0.66]),
      armTo('L', [0.72, 0.92 - 0.24 * s, 0.66]),
    );
  },
  pump: (k, o = {}) => {
    const b = k * (o.beat || 2);
    const u = abs(sin(PI * b));
    const side = floor(b / 4) % 2;
    const q = side ? 'L' : 'R';
    const x = side ? 1 : -1;
    return pose(
      { hy: -0.12 + 0.1 * u, y: 0.12 * max(0, u - 0.3), nod: -0.1 + 0.12 * (1 - u), sway: 0.08 * x, twist: -0.14 * x, fRx: 0.1, fLx: 0.1 },
      armTo(q, [0.95 * x, 1.35 + 0.36 * u, 0.3], { pole: [1, -0.5, 0] }),
      HIPSOF(q),
    );
  },
  jump: (k, o = {}) => {
    const f = (k * (o.beat || 2)) % 1;
    const air = f > 0.28 ? sin(((f - 0.28) / 0.72) * PI) : 0;
    const crouch = f < 0.28 ? sin((f / 0.28) * PI) : 0;
    const spinUp = 0.5 * sin(k * 3);
    return pose(
      {
        y: 0.62 * air,
        hy: -0.24 * crouch,
        bend: 0.16 * crouch - 0.1 * air,
        nod: -0.18 * air,
        sway: 0.08 * spinUp,
        fRp: 0.7 * air,
        fLp: 0.7 * air,
        fRy: 0.16 * air,
        fLy: 0.16 * air,
        fRz: -0.12 * air,
        fLz: -0.12 * air,
      },
      pair([0.92, mix(0.9, 1.72, air), 0.3], { pole: [1, -0.5, 0] }),
    );
  },
  robot: (k, o = {}) => {
    const b = k * (o.beat || 2);
    const i = floor(b);
    const f = min(1, (b - i) * 5);
    const at = (n) => {
      const h = (m) => hash(n * 2.3 + m);
      return pose({
        aR: h(1) > 0.5 ? 1.57 : 0,
        eR: h(2) > 0.5 ? 1.57 : 0.2,
        oR: h(3) * 0.8,
        aL: h(4) > 0.5 ? 1.57 : 0,
        eL: h(5) > 0.5 ? 1.57 : 0.2,
        oL: h(6) * 0.8,
        look: (floor(h(7) * 3) - 1) * 0.6,
        twist: (floor(h(8) * 3) - 1) * 0.3,
        hy: -0.06 * floor(h(9) * 2),
      });
    };
    return blend(at(i - 1), at(i), f);
  },
  sweep: (k, o = {}) => {
    const s = sin(PI * k * (o.beat || 2) * 0.5);
    return pose(
      { hx: 0.2 * s, hr: -0.07 * s, twist: -0.3 * s, look: 0.3 * s, hy: -0.12 + 0.06 * abs(s), fRx: 0.14, fLx: 0.14, kR: 0.2, kL: 0.2 },
      armTo('R', [-0.5 + 0.55 * s, 1.0 + 0.4 * abs(s), 0.72]),
      armTo('L', [0.5 + 0.55 * s, 1.0 + 0.4 * abs(s), 0.72]),
    );
  },
  twirl: (k, o = {}) => ({ ...DANCES.pump(k, o), turn: TAU * inOut((k % 1.6) / 0.8 > 1 ? 1 : (k % 1.6) / 0.8) }),
  conga: (k, o = {}) => {
    const p = walk(k, { ...o, stride: 0.8 });
    const s = sin(TAU * (o.beat || 2) * 0.5 * k);
    return { ...p, ...pair([0.5, 1.0, 1.05]), hr: 0.13 * s, sway: -0.16 * s, hx: 0.1 * s };
  },
};
const dance = (k, o = {}) => {
  const names = Object.keys(DANCES).filter((n) => n !== 'conga');
  return (DANCES[o.style] || DANCES[names[floor(hash((o.seed || 1) * 1.93) * names.length)]])(k + hash(o.seed || 1) * 0.06, o);
};
const cheer = (k, o = {}) => {
  const j = DANCES.jump(k + hash(o.seed || 1) * 0.5, { beat: 1.9 + 0.5 * hash((o.seed || 1) + 5) });
  return plus(j, { wR: 0.3 * sin(k * 19), wL: 0.3 * sin(k * 19), look: 0.2 * sin(k * 3 + (o.seed || 1)) });
};
// Shaking harder and harder, one last crouch, then the pop: swap the look at `pop` and the new one bursts out.
function transform(k, o = {}) {
  const pop = o.pop ?? 1.1;
  if (k < pop) {
    const f = k / pop;
    const j = 0.09 * f * f;
    const crouch = smooth((k - pop + 0.22) / 0.2);
    return pose(both({ a: 0.1, o: 0.3 * f, e: 0.9 * f }), {
      x: j * sin(k * 61),
      z: j * cos(k * 53),
      turn: 0.2 * f * sin(k * 21) + TAU * 2 * easeIn((f - 0.55) / 0.45),
      hy: -0.12 * f - 0.36 * crouch,
      bend: 0.12 * f + 0.3 * crouch,
      nod: 0.2 * f,
      sq: 1 - 0.32 * crouch,
      big: 1 + 0.12 * f * sin(k * 33) * f,
    });
  }
  const d = k - pop;
  const s = spring(d, 15, 6);
  return blend(pose({ sq: 0.5, hy: -0.3 }), pose(pair([1.05, 1.3, 0.3]), { bend: -0.16, nod: -0.1, sq: 1 }), max(0, s));
}
// Reaching out in slow motion: "nooooo".
const nooo = (k) => {
  const g = inOut(k / 1.1);
  return blend(
    STAND,
    pose(armTo('R', [-0.42, 1.12, 1.5]), armTo('L', [1.25, 0.9, -0.2]), {
      hp: 0.24,
      bend: 0.2,
      nod: -0.4,
      twist: 0.3,
      look: -0.26,
      fLz: 0.62,
      fRz: -0.5,
      fRp: 0.7,
      hy: -0.18,
      hz: 0.24,
    }),
    g,
  );
};
const jump = (k, o = {}) => {
  const c = 0.16;
  const air = o.air ?? 0.5;
  const h = o.height ?? 1.1;
  if (k < c) return blend(STAND, pose({ hy: -0.3, bend: 0.3, nod: -0.1 }, both({ a: -0.7, e: 0.3 })), easeOut(k / c));
  const f = (k - c) / air;
  if (f < 1) {
    const u = 4 * f * (1 - f);
    return pose(
      { y: h * u, bend: -0.1, sq: 1 + 0.1 * (1 - u), fRy: 0.24 * u, fLy: 0.1 * u, fRp: 0.6 * (1 - u), fLp: 0.8 * (1 - u) },
      pair([0.8, 1.6, 0.3]),
    );
  }
  const d = k - c - air;
  const s = Math.exp(-d * 8) * cos(d * 16);
  return pose({ hy: -0.28 * s, bend: 0.26 * s, sq: 1 - 0.08 * s }, both({ a: 0.4 * s, o: 0.2 * abs(s) }));
};
const flinch = (k) => {
  const g = Math.exp(-max(0, k) * 3.2) * min(1, k / 0.05);
  return plus(idle(k), {
    y: 0.16 * sin(min(1, k / 0.22) * PI),
    uR: 0.14 * g,
    uL: 0.14 * g,
    neck: -0.08 * g,
    bend: 0.06 * g,
    eR: 0.9 * g,
    eL: 0.9 * g,
    aR: 0.4 * g,
    aL: 0.4 * g,
  });
};
// One arm at a time gets the big moment, and he looks at it with love.
const flex = on((k, o) => {
  const c = sin((k + 0.12) * (o.pace ?? 3.4));
  const s = Math.sign(c) * smooth(Math.abs(c) * 1.7);
  const [r, l] = [max(0, s), max(0, -s)];
  const pump = 0.5 + 0.5 * sin(k * 15);
  return {
    ...armTo('R', [-1.34 + 0.2 * r, 1.5 + (0.24 + 0.05 * pump) * r, 0.12 + 0.06 * r], { pole: [1, -0.05, 0] }),
    ...armTo('L', [1.34 - 0.2 * l, 1.5 + (0.24 + 0.05 * pump) * l, 0.12 + 0.06 * l], { pole: [1, -0.05, 0] }),
    bend: -0.12,
    nod: 0.02,
    look: -0.5 * s,
    uR: 0.07 * r,
    uL: 0.07 * l,
    tip: 0.09 * s,
    sway: -0.05 * s,
    hr: 0.03 * s,
  };
});
const phone = on(() => ({ ...armTo('R', [-0.56, 1.44, 0.18], { pole: [1, -0.7, 0.2] }), tip: -0.12, look: -0.1 }));
const holdUp = on((k) => ({ ...pair([0.5, 0.78 + 0.02 * sin(k * 2), 0.78], { pole: [0.9, -0.8, 0] }), bend: -0.03 }));
// Low in front of the belly, so that a fan of photos or a hand of cards does not cover the face behind it.
const holdLow = on((k) => ({
  ...hands([-0.14, 0.16 + 0.015 * sin(k * 2), 0.92], [0.42, 0.12, 0.8], { pole: [0.9, -0.8, 0] }),
  bend: 0.04,
  nod: 0.05,
}));
const carry = on((k, o) => ({
  ...armTo(o.side || 'R', [(o.side || 'R') === 'R' ? -0.72 : 0.72, 0.62 + 0.015 * sin(k * 2), 0.74], { pole: [0.6, -1, -0.2] }),
}));
const stick = on((k) => ({ ...armTo('R', [-0.84, 0.36, 0.52]), bend: 0.12, nod: -0.06 + 0.02 * sin(k * 2) }));
const stiff = on(
  (k, o) => ({
    bend: -0.09,
    hx: 0,
    hr: 0,
    sway: 0,
    aR: 0,
    aL: 0,
    eR: 0.06,
    eL: 0.06,
    look: 0.7 * smooth(0.5 + 1.8 * drift(k * 0.36 + (o.seed || 1), 3)) - 0.35,
    nod: 0.02,
    tip: 0,
  }),
  { e: 0.2 },
);
const slump = on(
  (k, o) => {
    const m = o.much ?? 1;
    return {
      bend: 0.3 * m,
      nod: (0.32 + 0.02 * sin(k * 1.6)) * m,
      uR: -0.07,
      uL: -0.07,
      aR: 0.2 * m,
      aL: 0.2 * m,
      eR: 0.08,
      eL: 0.08,
      hy: -0.05 * m,
    };
  },
  { e: 0.5 },
);
// Six, seven: both palms up, one goes up while the other goes down, like weighing two sandwiches.
const sixSeven = on((k, o) => {
  const s = sin(TAU * (o.beat || 1.55) * k);
  return {
    ...armTo('R', [-0.6, 0.94 + 0.27 * s, 0.86], { pole: [0.7, -1, 0] }),
    ...armTo('L', [0.6, 0.94 - 0.27 * s, 0.86], { pole: [0.7, -1, 0] }),
    wR: 0.5,
    wL: 0.5,
    sway: 0.08 * s,
    tip: -0.1 * s,
    hx: 0.06 * s,
    hy: -0.05 * abs(s),
    nod: -0.04,
  };
});
// Nobody breathes. Cheeks do the rest.
const holdBreath = on(
  (k) => {
    const g = smooth(k / 0.3);
    return {
      uR: 0.13 * g,
      uL: 0.13 * g,
      bend: -0.09 * g,
      aR: 0,
      aL: 0,
      oR: 0.16 * g,
      oL: 0.16 * g,
      eR: 0.1,
      eL: 0.1,
      look: 0,
      nod: -0.05 * g + 0.012 * sin(k * 31) * smooth((k - 0.7) / 1.4),
    };
  },
  { e: 0.1 },
);
// One hand holds something up next to the face, and the face is proud of it.
const present = on((k) => {
  const g = spring(k, 13, 8);
  const up = {
    ...armTo('R', [-1.04, 1.3 + 0.02 * sin(k * 2.2), 0.66], { pole: [0.9, -0.9, 0] }),
    ...armTo('L', [0.74, 0.2, 0.18], { pole: [1, 0.1, -0.3] }),
  };
  return { ...armsOf(blend(STAND, pose(up), g)), bend: -0.07 * g, look: 0.16 * g, tip: 0.09 * g, hx: 0.05 * g };
});
// Ah... until `hit`, and then choo, with everything they have.
const sneeze = (k, o = {}) => {
  const hit = o.hit ?? 0.36;
  const ah = pose(pair([0.5, 1.1, 0.5], { pole: [1, -0.5, 0] }), { bend: -0.3, nod: -0.55, neck: 0.07, uL: 0.13, uR: 0.13, hy: 0.02 });
  if (k < hit) return blend(STAND, ah, smooth(k / hit));
  const d = k - hit;
  const choo = pose(pair([0.78, 0.2, -0.3], { pole: [1, -0.2, -0.5] }), {
    bend: 0.8,
    nod: 0.42,
    hy: -0.26,
    hz: -0.16,
    sway: 0.06 * sin(d * 44) * Math.exp(-d * 5),
  });
  return blend(d < 0.08 ? ah : STAND, choo, d < 0.08 ? smooth(d / 0.08) : Math.exp(-(d - 0.08) * 3));
};
// Arms wide, mouth wide, and nobody else can stop looking at it.
const yawn = on((k) => {
  const g = smooth(k / 0.4) * (1 - smooth((k - 1.7) / 0.5));
  return {
    ...armsOf(blend(STAND, pose(pair([1.16, 1.86, -0.08], { pole: [1, 0.2, -0.4] })), g)),
    bend: -0.2 * g,
    nod: -0.36 * g,
    uR: 0.1 * g,
    uL: 0.1 * g,
    tip: 0.08 * sin(k * 2.6) * g,
  };
});
// Forty coffees, or no coat.
const shiver = (k, o = {}) => {
  const j = (n) => (o.much ?? 1) * 0.045 * sin(k * 47 + n * 2.1);
  return pose(pair([0.4 + j(7), 0.92 + j(8), 0.62], { pole: [1, -0.6, 0] }), {
    hx: j(1),
    hy: -0.07 + j(2) * 0.6,
    sway: j(3),
    look: j(4) * 2,
    nod: 0.06 + j(5),
    tip: j(6),
    uR: 0.1,
    uL: 0.1,
  });
};
const lookUp = on((k) => {
  const g = smooth(k / 0.25);
  return { nod: -0.62 * g, bend: -0.1 * g };
});

export const MOVES = {
  stand: idle,
  walk,
  run,
  tiptoe,
  creep,
  strut,
  march,
  'sad-walk': drag,
  dance,
  cheer,
  laugh,
  rofl,
  cry,
  wail,
  scream,
  panic,
  gasp,
  cower,
  'hands-on-head': clutch,
  pant,
  'sky-fall': skyfall,
  'sky-snack': skySnack,
  falling: flail,
  trip,
  slip,
  faint,
  'get-up': getUp,
  'lie-flat': () => FLAT,
  'lie-back': () => BACK,
  sit,
  'stand-up': standUp,
  drive,
  row,
  eat,
  drink,
  point,
  argue,
  shrug,
  wave: waving,
  stop,
  salute,
  facepalm,
  clap,
  whisper,
  nod: nodding,
  'shake-head': shaking,
  write,
  offer,
  'lean-in': leanIn,
  'lean-out': leanOut,
  listen,
  announce,
  hug,
  beg,
  hungry,
  think,
  folded,
  'hands-on-hips': hipsPose,
  'hands-behind': behind,
  'hands-up': handsUp,
  cuffed,
  'led-away': ledAway,
  leading,
  cuffing,
  'rain-money': rainMoney,
  'toss-money': tossMoney,
  transform,
  'slow-no': nooo,
  jump,
  flinch,
  flex,
  phone,
  'hold-up': holdUp,
  'hold-low': holdLow,
  carry,
  stick,
  stiff,
  slump,
  'look-up': lookUp,
  dive,
  launch,
  dangle,
  climb,
  press,
  'six-seven': sixSeven,
  'hold-breath': holdBreath,
  present,
  sneeze,
  yawn,
  shiver,
};
// How each of the regulars stands around when nobody asks them for anything.
export const MANNER = {
  kevin: (k, o) => plus(idle(k, o), { bend: 0.05, uR: 0.02, uL: 0.02, look: 0.16 * drift(k * 0.7, 9) }),
  mike: (k, o) => plus(idle(k, { ...o, e: 1.5 }), { tip: 0.15 + 0.06 * sin(k * 1.3), sway: 0.05 * sin(k * 1.3), oR: 0.1, oL: 0.1 }),
  dad: (k, o) => plus(hipsPose(k, o), { bend: -0.05 }),
  mom: (k, o) => folded(k, { ...o, tap: true }),
  grandma: (k, o) => stick(k, o),
  mayor: (k, o) => ({ ...idle(k, { ...o, e: 0.6 }), ...pair([0.5, 0.42, 0.78]), bend: -0.1, nod: -0.03 }),
  greg: stiff,
  chad: (k, o) => plus(flex(k, o), { tip: 0.08 }),
  dave: (k, o) => plus(behind(k, o), { nod: 0.05 * sin(k * 0.9), tip: 0.07 }),
};
export const move = (name, k, o = {}) => (MANNER[name] || MOVES[name] || idle)(k, o);
export { TOP, ARMS, keys, plus, tumble, pair, hands };
