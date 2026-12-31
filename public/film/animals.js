// The animals of the town. They are made of the same rounded blocks as the people and play by the same rules: a pose is a
// list of numbers, a move is a pure function of time, and any animal can do any of its moves in any episode.
import { Batch, ball, clamp, drift, easeOut, group, hash, mix, ring, smooth, tube } from './kit.js';
import { HATS, bar, round } from './people.js';
import { RAD, route, turnTo } from './paths.js';
import { ground } from './town.js';
import { JOIN } from './timing.js';
import { talking } from './faces.js';

const { sin, cos, max, abs, PI } = Math;
const TAU = PI * 2;

// ---------- A pose ----------
// up, lean, roll: the whole body. neck, nod, look, tip: the head. mouth: open. lid, brow, eye: the face.
// wing: how far the wings are lifted, spread: how far they are open. a, b: the two pairs of legs (swing), la, lb: lifted.
export const REST = Object.freeze({
  x: 0,
  y: 0,
  z: 0,
  turn: 0,
  lean: 0,
  roll: 0,
  sq: 1,
  crouch: 0,
  neck: 0,
  reach: 0,
  nod: 0,
  look: 0,
  tip: 0,
  mouth: 0,
  lid: 0,
  brow: 0,
  eye: 1,
  wing: 0,
  spread: 0,
  tail: 0,
  wag: 0,
  ears: 0,
  a: 0,
  b: 0,
  la: 0,
  lb: 0,
  cheek: 0,
});
const pose = (...more) => Object.assign({ ...REST }, ...more);
export function mixPose(a, b, p) {
  if (p <= 0) return a;
  if (p >= 1) return b;
  const out = {};
  for (const k in REST) out[k] = mix(a[k], b[k], p);
  return out;
}

// ---------- How they look ----------
// Every builder gets joints to hang its blocks on. hip: how high the legs begin, face: where the middle of the face is,
// four: it has two pairs of legs. at: where the joints sit (from the middle of the body; mouth, eyes, ears, hat and held from
// the head), wide: how far the legs are apart, droop: how far the tail hangs or stands, lid: how far the eyes are closed when it
// feels nothing, lids: how high the eyes are, how big, how tall the eyelid is, and how far it comes out to close in front of the eye.
const EYES = (b, x, y, z, r, { gloss = '#1b171f' } = {}) => {
  for (const s of [-1, 1]) {
    b.geo('gloss', gloss, ball(r, 16), [s * x, y, z], { size: [0.7, 1.15, 1] });
    b.geo('plain', '#ffffff', ball(r * 0.34, 8), [s * (x + r * 0.42), y + r * 0.42, z + r * 0.62]);
  }
};
// face: where the camera looks. head: how much higher its middle is, half its height and its width.
const KINDS = {
  goose: {
    hip: 0.7,
    face: [0, 1.98, 0.72],
    head: [0.16, 0.27, 0.64],
    wide: 0.2,
    droop: 0,
    lids: [0.21, 0.075],
    at: {
      tail: [0, 0.42, -0.62],
      neck: [
        [0, 0.62, 0.56],
        [0, 0.36, 0],
        [0, 0.36, 0],
      ],
      mouth: [0, 0.02, 0.32],
      eyes: [0.205, 0.22, 0.29],
      wing: [0.48, 0.52, 0.24],
      span: [0.44, 0.56, 0.1],
      hat: [0, -0.14, 0.04],
      held: [0, -0.36, 0.62],
    },
    hat: 0.36,
    build(J, o, put) {
      const [coat, shade, beak] = [o.tint || '#fbf8f0', '#e4ddcf', '#f58a2c'];
      put(J.body, (b) => {
        b.geo('plain', coat, round(0.94, 0.8, 1.3, 0.32), [0, 0.3, -0.04]);
        b.geo('plain', coat, round(0.8, 0.74, 0.66, 0.3), [0, 0.38, 0.46]);
        b.geo('plain', shade, round(0.72, 0.34, 0.9, 0.16), [0, 0.0, -0.02]);
      });
      put(J.tail, (b) => {
        b.geo('plain', coat, round(0.56, 0.24, 0.5, 0.1), [0, 0, -0.14], { tilt: 0.1 });
        for (const s of [-1, 0, 1])
          b.geo('plain', s ? shade : coat, bar(0.2, 0.09, 0.44, { bevel: 0.03, rings: 2 }), [s * 0.17, 0.06, -0.42], {
            turn: s * -0.24,
            tilt: 0.24,
          });
      });
      put(J.neck, (b) => {
        b.geo('plain', coat, round(0.42, 0.52, 0.42, 0.18), [0, 0.18, 0]);
      });
      put(J.neck2, (b) => {
        b.geo('plain', coat, round(0.36, 0.56, 0.36, 0.16), [0, 0.2, 0]);
      });
      put(J.head, (b) => {
        b.geo('plain', coat, round(0.5, 0.46, 0.58, 0.19), [0, 0.12, 0.08]);
        b.geo('plain', beak, bar(0.3, 0.13, 0.42, { bevel: 0.05, rings: 3 }), [0, 0.09, 0.52], { tilt: 0.06 });
        b.geo('plain', beak, round(0.24, 0.2, 0.18, 0.08), [0, 0.18, 0.36]);
        for (const s of [-1, 1]) b.geo('plain', '#8a4a16', ball(0.022, 8), [s * 0.07, 0.17, 0.5]);
        EYES(b, 0.205, 0.22, 0.29, 0.075);
      });
      put(J.mouth, (b) => {
        b.geo('plain', '#d9701a', bar(0.26, 0.07, 0.36, { bevel: 0.03, rings: 2 }), [0, 0, 0.18]);
        b.geo('plain', '#b8324a', bar(0.16, 0.03, 0.26, { bevel: 0.01, rings: 1 }), [0, 0.04, 0.17]);
      });
      for (const s of [-1, 1]) {
        const q = s < 0 ? 'R' : 'L';
        put(J[`lid${q}`], (b) => {
          b.geo('plain', coat, bar(0.2, 0.16, 0.12, { bevel: 0.03, rings: 2 }), [0, -0.08, 0]);
        });
        put(J[`wing${q}`], (b) => {
          b.geo('plain', shade, round(0.15, 0.52, 0.92, 0.07), [s * 0.03, -0.12, -0.2]);
          for (const n of [0, 1, 2])
            b.geo(
              'plain',
              n % 2 ? coat : shade,
              bar(0.09, 0.2, 0.52, { bevel: 0.03, rings: 2 }),
              [s * (0.05 + n * 0.012), 0.02 - n * 0.16, -0.62 + n * 0.05],
              { tilt: -0.1 },
            );
        });
        put(J[`span${q}`], (b) => {
          b.geo('plain', coat, round(0.9, 0.1, 0.72, 0.045), [s * 0.42, 0, -0.1]);
          for (const n of [0, 1, 2, 3])
            b.geo(
              'plain',
              n % 2 ? shade : coat,
              bar(0.2, 0.06, 0.66, { bevel: 0.02, rings: 1 }),
              [s * (0.34 + n * 0.2), -0.02, -0.42 + n * 0.06],
              { turn: s * -0.12 * n },
            );
        });
        put(J[`leg${q}`], (b) => {
          b.geo('plain', beak, tube(0.055, 0.05, 0.62, 10), [0, -0.31, 0]);
          b.geo('plain', coat, round(0.24, 0.22, 0.28, 0.09), [0, -0.02, 0]);
        });
        put(J[`foot${q}`], (b) => {
          b.geo('plain', beak, bar(0.3, 0.06, 0.36, { bevel: 0.025, rings: 2 }), [0, 0.03, 0.12]);
          for (const n of [-1, 0, 1])
            b.geo('plain', '#d9701a', bar(0.07, 0.08, 0.2, { bevel: 0.03, rings: 1 }), [n * 0.11, 0.035, 0.32], { turn: n * 0.24 });
        });
      }
    },
  },
  rabbit: {
    hip: 0.34,
    face: [0, 1.26, 0.52],
    head: [0.02, 0.42, 0.8],
    wide: 0.3,
    droop: 0,
    lid: 0.46,
    lids: [0.29, 0.105, 0.16, 0.025],
    hops: true,
    at: {
      tail: [0, 0.2, -0.68],
      mouth: [0, -0.04, 0.44],
      eyes: [0.27, 0.3, 0.42],
      ear: [0.22, 0.52, -0.06],
      leg: -0.2,
      foot: 0.2,
      paw: [0.24, 0.44, 0.5],
      hat: [0, 0, 0.02],
      held: [0, -0.1, 0.5],
    },
    hat: 0.46,
    build(J, o, put) {
      const [coat, light, pink] = [o.tint || '#cbbba6', '#fbf6ec', '#f0a4b2'];
      put(J.body, (b) => {
        b.geo('plain', coat, round(1, 0.92, 1.12, 0.4), [0, 0.28, -0.1]);
        b.geo('plain', light, round(0.66, 0.66, 0.4, 0.18), [0, 0.24, 0.32]);
      });
      put(J.tail, (b) => {
        b.geo('plain', light, ball(0.2, 14), [0, 0, 0]);
      });
      put(J.head, (b) => {
        b.geo('plain', coat, round(0.98, 0.84, 0.84, 0.32), [0, 0.2, 0]);
        for (const s of [-1, 1]) {
          b.geo('plain', light, ball(0.2, 14), [s * 0.14, 0.05, 0.38], { size: [1, 0.82, 0.7] });
          b.geo('plain', coat, ball(0.24, 14), [s * 0.36, 0.06, 0.2], { size: [0.9, 0.9, 0.9] });
        }
        b.geo('plain', pink, round(0.16, 0.11, 0.1, 0.045), [0, 0.17, 0.5]);
        EYES(b, 0.27, 0.29, 0.4, 0.105);
      });
      put(J.mouth, (b) => {
        for (const s of [-1, 1]) b.geo('plain', '#ffffff', bar(0.1, 0.16, 0.06, { bevel: 0.02, rings: 2 }), [s * 0.055, -0.06, 0.02]);
        b.geo('plain', light, round(0.26, 0.13, 0.2, 0.06), [0, -0.12, -0.05]);
      });
      for (const s of [-1, 1]) {
        const q = s < 0 ? 'R' : 'L';
        put(J[`lid${q}`], (b) => {
          b.geo('plain', coat, bar(0.25, 0.16, 0.16, { bevel: 0.05, rings: 3 }), [0, 0.08, 0]);
        });
        put(J[`ear${q}`], (b) => {
          b.geo('plain', coat, round(0.27, 1.02, 0.16, 0.075), [0, 0.46, 0]);
          b.geo('plain', pink, round(0.15, 0.76, 0.05, 0.022), [0, 0.44, 0.075]);
        });
        put(J[`leg${q}`], (b) => {
          b.geo('plain', coat, round(0.36, 0.42, 0.56, 0.16), [s * 0.06, 0.04, -0.06]);
        });
        put(J[`foot${q}`], (b) => {
          b.geo('plain', light, bar(0.27, 0.16, 0.62, { bevel: 0.07, rings: 3 }), [s * 0.05, 0.08, 0.16]);
        });
        put(J[`paw${q}`], (b) => {
          b.geo('plain', coat, bar(0.2, 0.4, 0.22, { bevel: 0.08, rings: 3 }), [0, -0.14, 0]);
          b.geo('plain', light, round(0.21, 0.14, 0.26, 0.06), [0, -0.32, 0.04]);
        });
      }
    },
  },
  dog: {
    hip: 0.62,
    face: [0, 1.5, 1.0],
    head: [-0.05, 0.42, 0.88],
    wide: 0.25,
    droop: -0.7,
    four: true,
    lids: [0.3, 0.085, 0.14, 0.02],
    at: {
      tail: [0, 0.42, -0.72],
      mouth: [0, -0.1, 0.34],
      eyes: [0.21, 0.31, 0.4],
      ear: [0.4, 0.42, 0.02],
      leg: -0.5,
      paw: [0.25, 0.62, 0.5],
      hat: [0, -0.02, 0],
      held: [0, -0.1, 0.5],
    },
    hat: 0.42,
    build(J, o, put) {
      const [coat, dark, light] = [o.tint || '#c98a4b', '#7b4a28', '#fbeedb'];
      put(J.body, (b) => {
        b.geo('plain', coat, round(0.76, 0.7, 1.42, 0.24), [0, 0.18, -0.06]);
        b.geo('plain', light, round(0.56, 0.5, 0.5, 0.16), [0, 0.12, 0.48]);
        b.geo('plain', '#d8342c', round(0.66, 0.16, 0.6, 0.07), [0, 0.5, 0.52]);
        b.geo('metal', '#e9c45a', ball(0.085, 12), [0, 0.38, 0.84]);
      });
      put(J.tail, (b) => {
        b.geo('plain', coat, bar(0.15, 0.6, 0.15, { bevel: 0.05, rings: 3 }), [0, 0.26, 0]);
        b.geo('plain', light, bar(0.155, 0.18, 0.155, { bevel: 0.05, rings: 2 }), [0, 0.5, 0]);
      });
      put(J.head, (b) => {
        b.geo('plain', coat, round(0.78, 0.7, 0.66, 0.24), [0, 0.2, 0.06]);
        b.geo('plain', light, round(0.44, 0.34, 0.4, 0.13), [0, 0.06, 0.46]);
        b.geo('gloss', '#201a20', round(0.2, 0.14, 0.12, 0.05), [0, 0.2, 0.66]);
        EYES(b, 0.21, 0.3, 0.38, 0.085);
      });
      put(J.mouth, (b) => {
        b.geo('plain', light, bar(0.36, 0.1, 0.32, { bevel: 0.04, rings: 2 }), [0, 0, 0.14]);
        b.geo('plain', '#e8607a', bar(0.17, 0.05, 0.36, { bevel: 0.02, rings: 2 }), [0, 0.05, 0.22]);
      });
      for (const s of [-1, 1]) {
        const q = s < 0 ? 'R' : 'L';
        put(J[`lid${q}`], (b) => {
          b.geo('plain', coat, bar(0.2, 0.14, 0.14, { bevel: 0.05, rings: 2 }), [0, 0.07, 0]);
        });
        put(J[`ear${q}`], (b) => {
          b.geo('plain', dark, round(0.14, 0.5, 0.34, 0.065), [s * 0.04, -0.2, 0]);
        });
        for (const part of ['leg', 'paw']) {
          put(J[`${part}${q}`], (b) => {
            b.geo('plain', coat, bar(0.24, 0.6, 0.26, { bevel: 0.08, rings: 3 }), [0, -0.26, 0]);
            b.geo('plain', light, round(0.27, 0.16, 0.34, 0.07), [0, -0.54, 0.04]);
          });
        }
      }
    },
  },
  cat: {
    hip: 0.5,
    face: [0, 1.22, 0.76],
    head: [0.04, 0.4, 0.8],
    wide: 0.2,
    droop: -0.35,
    four: true,
    lid: 0.34,
    lids: [0.26, 0.09, 0.14, 0.035],
    at: {
      tail: [0, 0.34, -0.6],
      mouth: [0, 0.0, 0.32],
      eyes: [0.2, 0.27, 0.33],
      ear: [0.24, 0.46, 0],
      leg: -0.4,
      paw: [0.2, 0.5, 0.4],
      hat: [0, -0.02, 0],
      held: [0, -0.1, 0.5],
    },
    hat: 0.38,
    build(J, o, put) {
      const [coat, dark, light] = [o.tint || '#565266', '#3b3848', '#f6f2ea'];
      put(J.body, (b) => {
        b.geo('plain', coat, round(0.6, 0.56, 1.16, 0.22), [0, 0.14, -0.06]);
        for (const z of [-0.36, -0.1, 0.16]) b.geo('plain', dark, round(0.62, 0.2, 0.11, 0.05), [0, 0.34, z]);
        b.geo('plain', light, round(0.42, 0.4, 0.3, 0.12), [0, 0.08, 0.42]);
      });
      put(J.tail, (b) => {
        b.geo('plain', coat, bar(0.13, 0.86, 0.13, { bevel: 0.05, rings: 3 }), [0, 0.38, 0]);
        b.geo('plain', dark, bar(0.135, 0.2, 0.135, { bevel: 0.05, rings: 2 }), [0, 0.74, 0]);
      });
      put(J.head, (b) => {
        b.geo('plain', coat, round(0.76, 0.6, 0.6, 0.22), [0, 0.2, 0.04]);
        b.geo('plain', light, round(0.36, 0.2, 0.14, 0.07), [0, 0.07, 0.32]);
        b.geo('plain', '#f0a4b2', round(0.1, 0.07, 0.06, 0.03), [0, 0.15, 0.4]);
        EYES(b, 0.2, 0.26, 0.31, 0.09, { gloss: '#1b171f' });
      });
      put(J.mouth, (b) => {
        b.geo('plain', '#b8324a', bar(0.14, 0.05, 0.1, { bevel: 0.02, rings: 1 }), [0, 0, 0.02]);
      });
      for (const s of [-1, 1]) {
        const q = s < 0 ? 'R' : 'L';
        put(J[`lid${q}`], (b) => {
          b.geo('plain', coat, bar(0.21, 0.14, 0.12, { bevel: 0.05, rings: 2 }), [0, 0.07, 0]);
        });
        put(J[`ear${q}`], (b) => {
          b.geo('plain', coat, tube(0.02, 0.17, 0.32, 4), [0, 0.12, 0], { turn: PI / 4 });
          b.geo('plain', '#f0a4b2', tube(0.01, 0.1, 0.2, 4), [0, 0.1, 0.05], { turn: PI / 4 });
        });
        for (const part of ['leg', 'paw'])
          put(J[`${part}${q}`], (b) => {
            b.geo('plain', coat, bar(0.19, 0.48, 0.2, { bevel: 0.07, rings: 3 }), [0, -0.2, 0]);
            b.geo('plain', light, round(0.21, 0.13, 0.26, 0.055), [0, -0.43, 0.03]);
          });
      }
    },
  },
  pigeon: {
    hip: 0.3,
    face: [0, 0.98, 0.34],
    head: [0.04, 0.2, 0.4],
    wide: 0.12,
    droop: 0,
    lid: 0.2,
    lids: [0.15, 0.045, 0.09, 0.016],
    at: {
      tail: [0, 0.2, -0.42],
      neck: [
        [0, 0.4, 0.28],
        [0, 0.16, 0],
        [0, 0.06, 0],
      ],
      mouth: [0, 0.03, 0.18],
      eyes: [0.185, 0.15, 0.08],
      wing: [0.29, 0.38, 0.08],
      span: [0.26, 0.4, 0.1],
      hat: [0, -0.06, 0],
      held: [0, -0.1, 0.5],
    },
    hat: 0.24,
    build(J, o, put) {
      const [coat, dark] = [o.tint || '#8b94a8', '#5d677f'];
      put(J.body, (b) => {
        b.geo('plain', coat, round(0.54, 0.5, 0.82, 0.2), [0, 0.2, -0.04]);
        b.geo('plain', '#6f8f86', round(0.44, 0.36, 0.36, 0.14), [0, 0.32, 0.26]);
      });
      put(J.tail, (b) => {
        b.geo('plain', dark, bar(0.34, 0.08, 0.42, { bevel: 0.03, rings: 2 }), [0, 0, -0.16]);
      });
      put(J.neck, (b) => {
        b.geo('plain', '#6a7f90', round(0.32, 0.3, 0.32, 0.12), [0, 0.1, 0]);
      });
      put(J.neck2, () => {});
      put(J.head, (b) => {
        b.geo('plain', '#66718a', round(0.36, 0.34, 0.38, 0.14), [0, 0.1, 0.02]);
        b.geo('plain', '#3a3438', bar(0.11, 0.08, 0.2, { bevel: 0.03, rings: 2 }), [0, 0.07, 0.28]);
        b.geo('plain', '#ffffff', round(0.12, 0.07, 0.08, 0.03), [0, 0.13, 0.22]);
        for (const s of [-1, 1]) b.geo('plain', '#f08a2c', ball(0.075, 12), [s * 0.165, 0.15, 0.08], { size: [0.5, 1, 1] });
        EYES(b, 0.185, 0.15, 0.08, 0.045);
      });
      put(J.mouth, (b) => {
        b.geo('plain', '#2c272b', bar(0.09, 0.04, 0.16, { bevel: 0.015, rings: 1 }), [0, 0, 0.08]);
      });
      for (const s of [-1, 1]) {
        const q = s < 0 ? 'R' : 'L';
        put(J[`lid${q}`], (b) => {
          b.geo('plain', '#66718a', bar(0.05, 0.09, 0.14, { bevel: 0.02, rings: 1 }), [0, 0.04, 0]);
        });
        put(J[`wing${q}`], (b) => {
          b.geo('plain', '#a3abbc', round(0.1, 0.34, 0.66, 0.045), [s * 0.02, -0.06, -0.12]);
          for (const z of [-0.2, -0.36]) b.geo('plain', dark, bar(0.11, 0.3, 0.07, { bevel: 0.02, rings: 1 }), [s * 0.02, -0.07, z]);
        });
        put(J[`span${q}`], (b) => {
          b.geo('plain', '#a3abbc', round(0.66, 0.07, 0.46, 0.03), [s * 0.32, 0, -0.06]);
          b.geo('plain', dark, bar(0.3, 0.05, 0.4, { bevel: 0.015, rings: 1 }), [s * 0.7, 0, -0.14], { turn: s * -0.2 });
        });
        put(J[`leg${q}`], (b) => {
          b.geo('plain', '#e8705a', tube(0.03, 0.03, 0.26, 8), [0, -0.13, 0]);
        });
        put(J[`foot${q}`], (b) => {
          b.geo('plain', '#e8705a', bar(0.15, 0.04, 0.2, { bevel: 0.015, rings: 1 }), [0, 0.02, 0.06]);
        });
      }
    },
  },
  cow: {
    hip: 1.02,
    face: [0, 2.42, 1.98],
    head: [0, 0.58, 1.05],
    wide: 0.46,
    droop: 0.12,
    four: true,
    lid: 0.3,
    lids: [0.44, 0.105, 0.16, 0.065],
    at: {
      tail: [0, 1.0, -1.24],
      mouth: [0, -0.14, 0.4],
      eyes: [0.25, 0.45, 0.45],
      ear: [0.5, 0.5, -0.04],
      leg: -0.86,
      paw: [0.46, 1.02, 0.84],
      hat: [0, 0.16, -0.02],
      held: [0, -0.24, 0.66],
    },
    hat: 0.56,
    build(J, o, put) {
      const [coat, patch, pink] = [o.tint || '#fbf6ec', '#33292c', '#f2a3aa'];
      put(J.body, (b) => {
        b.geo('plain', coat, round(1.44, 1.3, 2.56, 0.36), [0, 0.5, -0.06]);
        b.geo('plain', coat, round(0.82, 0.86, 0.8, 0.28), [0, 0.86, 1.18], { tilt: -0.5 });
        for (const [x, y, z, w, h, d] of [
          [-0.5, 0.74, 0.44, 0.5, 0.84, 0.86],
          [0.52, 0.46, -0.52, 0.45, 0.9, 0.94],
          [0.14, 1.0, -0.26, 0.86, 0.34, 0.74],
          [-0.54, 0.34, -0.96, 0.4, 0.56, 0.6],
          [0.5, 0.86, 0.72, 0.46, 0.5, 0.44],
        ])
          b.geo('plain', patch, round(w, h, d, 0.17), [x, y, z]);
        b.geo('plain', pink, round(0.56, 0.36, 0.56, 0.16), [0, -0.14, -0.62]);
        for (const x of [-0.13, 0.13]) for (const z of [-0.74, -0.5]) b.geo('plain', '#e58a94', ball(0.055, 10), [x, -0.34, z]);
        b.geo('leather', '#d8342c', ring(0.5, 0.07, 26), [0, 0.86, 1.2], { tilt: 1.05 });
        b.geo('metal', '#e9c45a', round(0.24, 0.26, 0.22, 0.07), [0, 0.38, 1.6]);
      });
      put(J.tail, (b) => {
        b.geo('plain', coat, bar(0.11, 0.96, 0.11, { bevel: 0.03, rings: 4 }), [0, -0.44, -0.02]);
        b.geo('plain', patch, round(0.24, 0.34, 0.22, 0.09), [0, -0.96, -0.02]);
      });
      put(J.head, (b) => {
        b.geo('plain', coat, round(0.92, 0.88, 0.88, 0.27), [0, 0.28, 0.04]);
        b.geo('plain', pink, round(0.8, 0.5, 0.5, 0.2), [0, 0.02, 0.5]);
        for (const s of [-1, 1]) {
          b.geo('plain', '#a8525e', ball(0.055, 10), [s * 0.17, 0.12, 0.74], { size: [0.8, 1.2, 0.5] });
          b.geo('plain', '#f3e7cf', tube(0.03, 0.09, 0.36, 10), [s * 0.34, 0.86, -0.04], { roll: s * -0.5 });
        }
        b.geo('plain', patch, round(0.42, 0.56, 0.5, 0.15), [0.27, 0.46, 0.24]);
        b.geo('plain', coat, round(0.34, 0.24, 0.3, 0.1), [0, 0.76, 0.2], { tilt: 0.4 });
        EYES(b, 0.25, 0.44, 0.46, 0.1);
      });
      put(J.mouth, (b) => {
        b.geo('plain', '#e58a94', bar(0.6, 0.16, 0.42, { bevel: 0.06, rings: 2 }), [0, -0.02, 0.1]);
      });
      for (const s of [-1, 1]) {
        const q = s < 0 ? 'R' : 'L';
        put(J[`lid${q}`], (b) => {
          b.geo('plain', s > 0 ? patch : coat, bar(0.24, 0.16, 0.14, { bevel: 0.05, rings: 2 }), [0, 0.07, 0]);
        });
        put(J[`ear${q}`], (b) => {
          b.geo('plain', s > 0 ? patch : coat, round(0.46, 0.2, 0.26, 0.085), [s * 0.2, 0, 0]);
          b.geo('plain', pink, round(0.32, 0.11, 0.06, 0.028), [s * 0.2, 0, 0.12]);
        });
        for (const part of ['leg', 'paw'])
          put(J[`${part}${q}`], (b) => {
            b.geo('plain', part === 'leg' && s > 0 ? patch : coat, bar(0.38, 0.98, 0.42, { bevel: 0.11, rings: 4 }), [0, -0.38, 0]);
            b.geo('plain', '#3a2e2a', round(0.42, 0.22, 0.47, 0.08), [0, -0.91, 0.03]);
          });
      }
    },
  },
  snail: {
    hip: 0.3,
    face: [0, 1.5, 0.94],
    head: [0.3, 0.6, 1.25],
    wide: 0.1,
    droop: 0,
    four: true,
    lid: 0.42,
    lids: [0.92, 0.15, 0.2, 0.09],
    at: {
      tail: [0, 0, -1],
      mouth: [0, 0.02, 0.32],
      eyes: [0.21, 0.94, 0.24],
      ear: [0.1, 0.4, 0],
      leg: 0,
      paw: [0.1, 0.3, 0],
      hat: [0, -0.16, -0.14],
      held: [0, -0.3, 0.5],
    },
    hat: 0.4,
    build(J, o, put) {
      const [coat, shell, line] = [o.tint || '#d9a86a', '#c4553a', '#f2b05c'];
      put(J.body, (b) => {
        b.geo('skin', coat, bar(0.64, 0.34, 2.3, { bevel: 0.13, rings: 3 }), [0, -0.13, 0.05]);
        b.geo('skin', coat, bar(0.54, 0.9, 0.54, { bevel: 0.16, rings: 4 }), [0, 0.26, 0.94], { tilt: 0.2 });
        b.geo('gloss', shell, ball(0.8, 30), [0, 0.62, -0.24], { size: [0.68, 1, 1] });
        for (const [i, r] of [0.67, 0.47, 0.29, 0.13].entries())
          for (const e of [-1, 1])
            b.geo('gloss', i % 2 ? shell : line, ring(r, 0.08, 30), [e * (0.34 + i * 0.08), 0.64, -0.24], { turn: PI / 2 });
      });
      put(J.head, (b) => {
        b.geo('skin', coat, round(0.6, 0.52, 0.56, 0.2), [0, 0.12, 0.1]);
        for (const s of [-1, 1]) {
          b.geo('skin', coat, tube(0.055, 0.07, 0.62, 10), [s * 0.17, 0.6, 0.12], { roll: s * -0.13 });
          b.geo('plain', '#ffffff', ball(0.18, 18), [s * 0.21, 0.94, 0.14]);
          b.geo('plain', '#1d1822', ball(0.09, 12), [s * 0.21, 0.95, 0.275]);
        }
      });
      put(J.mouth, (b) => {
        b.geo('plain', '#5a2a2a', round(0.24, 0.09, 0.08, 0.035), [0, 0, 0.05]);
      });
      for (const s of [-1, 1])
        put(J[`lid${s < 0 ? 'R' : 'L'}`], (b) => {
          b.geo('skin', coat, bar(0.4, 0.2, 0.34, { bevel: 0.09, rings: 3 }), [0, 0.1, -0.1]);
        });
    },
  },
  // Things that come alive in a story. Their whole body is the face: they turn and nod with all of it (whole), and what opens
  // when they talk is a part of the furniture. lift: how far the head tilts back for it, jaw: how far the mouth turns.
  // blinds: the eyelids roll down over the whole eye. seat: where somebody stands who rides on it.
  // big: how much room the camera gives it. A person is 1, a goose 0.6.
  stairs: {
    big: 1,
    hip: 0.56,
    face: [0, 2.16, 0.02],
    head: [0.02, 0.62, 1.7],
    wide: 0.84,
    droop: 0,
    four: true,
    whole: true,
    lift: 0.42,
    jaw: 0,
    lid: 0.26,
    lids: [0.8, 0.27],
    blinds: true,
    seat: [0, 2.92, -0.96],
    at: {
      head: [0, 0.94, -1.2],
      tail: [0, 0, -1.2],
      mouth: [0, 0, 1.45],
      eyes: [0.36, 0.8, 1.12],
      ear: [1.13, 0.44, 0.7],
      leg: -0.86,
      paw: [0.84, 0.56, 0.86],
      hat: [0, 0.49, 0.2],
      held: [0, -0.2, 1.7],
    },
    hat: 0.7,
    build(J, o, put) {
      const [wood, white, runner] = [o.tint || '#b9783f', '#f6f0e2', '#c8322f'];
      const step = (b, z, y, deep) => {
        b.geo('plain', white, bar(2.16, 0.46, deep, { bevel: 0.04, rings: 2 }), [0, y + 0.23, z - deep / 2]);
        b.geo('wood', wood, bar(2.4, 0.11, 0.62, { bevel: 0.045, rings: 2 }), [0, y + 0.46, z - 0.24]);
      };
      put(J.body, (b) => {
        step(b, 1.25, 0, 2.5);
        step(b, 0.75, 0.46, 2);
        // The carpet comes out of the mouth and runs down the steps, like a tongue.
        for (const [y, z, h, d] of [
          [0.97, 0.36, 0.05, 1.3],
          [0.72, 0.8, 0.52, 0.06],
          [0.52, 1.04, 0.05, 0.56],
          [0.27, 1.31, 0.52, 0.06],
        ])
          b.geo('fabric', runner, bar(0.92, h, d, { bevel: 0.02, rings: 1 }), [0, y, z]);
        b.geo('plain', '#4a1620', bar(1.96, 0.05, 1.5, { bevel: 0.02, rings: 1 }), [0, 0.935, -0.42]);
      });
      put(J.head, (b) => {
        step(b, 1.45, 0, 1.45);
        step(b, 0.95, 0.46, 0.95);
        step(b, 0.45, 0.92, 0.45);
        for (const s of [-1, 1]) {
          b.geo('plain', '#ffffff', bar(0.24, 0.26, 0.12, { bevel: 0.04, rings: 2 }), [s * 0.14, -0.08, 1.38]);
          b.geo('plain', '#ffffff', ball(0.27, 22), [s * 0.36, 0.8, 1.12]);
          b.geo('gloss', '#1d1822', ball(0.135, 16), [s * 0.33, 0.8, 1.29]);
          b.geo('plain', '#ffffff', ball(0.045, 8), [s * 0.33 + 0.06, 0.87, 1.4]);
        }
      });
      for (const s of [-1, 1]) {
        const q = s < 0 ? 'R' : 'L';
        put(J[`lid${q}`], (b) => {
          b.geo('wood', wood, bar(0.64, 0.64, 0.62, { bevel: 0.1, rings: 3 }), [0, -0.32, 0.05]);
        });
        put(J[`ear${q}`], (b) => {
          for (const [z, y] of [
            [0.56, 0.4],
            [0, 0.86],
            [-0.56, 1.32],
          ])
            b.geo('plain', white, bar(0.1, 0.92, 0.1, { bevel: 0.03, rings: 2 }), [0, y, z]);
          b.geo('wood', wood, bar(0.18, 0.15, 1.72, { bevel: 0.06, rings: 2 }), [0, 1.32, 0], { tilt: 0.69 });
          b.geo('wood', wood, ball(0.17, 16), [0, 0.92, 0.66]);
        });
        for (const part of ['leg', 'paw'])
          put(J[`${part}${q}`], (b) => {
            b.geo('wood', wood, tube(0.11, 0.1, 0.5, 12), [0, -0.2, 0]);
            b.geo('plain', '#ffffff', bar(0.4, 0.12, 0.66, { bevel: 0.05, rings: 2 }), [0, -0.49, 0.1]);
            b.geo('plain', runner, round(0.37, 0.26, 0.58, 0.11), [0, -0.36, 0.09]);
            b.geo('plain', '#ffffff', bar(0.2, 0.05, 0.22, { bevel: 0.02, rings: 1 }), [0, -0.225, 0.13]);
          });
      }
    },
  },
  toilet: {
    big: 0.88,
    hip: 0.52,
    face: [0, 2.62, -0.36],
    head: [0, 0.5, 1.5],
    wide: 0.4,
    droop: 0,
    whole: true,
    lift: 0.05,
    jaw: -0.56,
    lid: 0.18,
    lids: [0.98, 0.15],
    blinds: true,
    seat: [0, 2.9, -0.7],
    at: {
      head: [0, 1.12, -0.74],
      tail: [0, 0, -1],
      mouth: [0, 0.1, 0.36],
      eyes: [0.32, 0.98, 0.3],
      leg: 0.04,
      hat: [0, 0.71, 0],
      held: [0, 0.2, 1.9],
    },
    hat: 0.66,
    build(J, o, put) {
      const [white, shade, plush] = [o.tint || '#f9fbfb', '#dfe7ea', '#f08fb0'];
      put(J.body, (b) => {
        b.geo('gloss', shade, round(0.86, 0.6, 1.1, 0.24), [0, 0.2, -0.16]);
        b.geo('gloss', white, round(1.3, 0.72, 1.66, 0.34), [0, 0.66, 0.16]);
        for (const [x, z, w, d] of [
          [0, 0.92, 1.3, 0.26],
          [0, -0.5, 1.3, 0.3],
          [-0.55, 0.2, 0.22, 1.3],
          [0.55, 0.2, 0.22, 1.3],
        ])
          b.geo('gloss', white, bar(w, 0.17, d, { bevel: 0.07, rings: 3 }), [x, 1.05, z]);
        b.geo('gloss', '#7ec8ea', bar(0.94, 0.05, 1.24, { bevel: 0.02, rings: 1 }), [0, 1.03, 0.2]);
        b.geo('plain', '#e8607a', round(0.5, 0.12, 0.72, 0.055), [0, 1.1, 0.74]);
      });
      put(J.head, (b) => {
        b.geo('gloss', white, round(1.6, 1.5, 0.6, 0.16), [0, 0.72, 0]);
        b.geo('gloss', shade, bar(1.76, 0.17, 0.76, { bevel: 0.06, rings: 3 }), [0, 1.52, 0]);
        b.geo('metal', '#cfd6dc', tube(0.15, 0.15, 0.12, 18), [0, 1.65, 0]);
        EYES(b, 0.32, 0.98, 0.29, 0.15);
        b.geo('metal', '#cfd6dc', bar(0.42, 0.07, 0.07, { bevel: 0.02, rings: 1 }), [0.96, 0.62, 0.06]);
        b.geo('plain', '#ffffff', tube(0.25, 0.25, 0.36, 20), [1.06, 0.6, 0.06], { roll: PI / 2 });
        b.geo('plain', '#c8a57a', tube(0.08, 0.08, 0.37, 12), [1.06, 0.6, 0.06], { roll: PI / 2 });
        b.geo('plain', '#ffffff', bar(0.34, 0.62, 0.03, { bevel: 0.01, rings: 1 }), [1.06, 0.3, 0.3]);
      });
      put(J.mouth, (b) => {
        b.geo('gloss', white, bar(1.24, 0.1, 1.42, { bevel: 0.04, rings: 2 }), [0, 0.05, 0.7]);
        b.geo('carpet', plush, round(1.18, 0.2, 1.36, 0.09), [0, 0.16, 0.7]);
      });
      for (const s of [-1, 1]) {
        const q = s < 0 ? 'R' : 'L';
        put(J[`lid${q}`], (b) => {
          b.geo('carpet', plush, bar(0.38, 0.44, 0.2, { bevel: 0.07, rings: 3 }), [0, -0.22, 0.05]);
        });
        put(J[`leg${q}`], (b) => {
          b.geo('gloss', white, tube(0.11, 0.11, 0.3, 12), [0, -0.1, 0]);
          b.geo('gloss', '#f2c12e', tube(0.18, 0.16, 0.3, 16), [0, -0.3, 0]);
        });
        put(J[`foot${q}`], (b) => {
          b.geo('gloss', '#f2c12e', round(0.38, 0.24, 0.62, 0.11), [0, 0.12, 0.12]);
          b.geo('plain', '#7a5a16', bar(0.4, 0.06, 0.64, { bevel: 0.02, rings: 1 }), [0, 0.03, 0.12]);
        });
      }
    },
  },
};
export const ANIMALS = Object.keys(KINDS);
// How high above the ground its eyes are.
export const eyesOf = ({ kind, size = 1 }) => KINDS[kind].face[1] * size;

// ---------- One animal ----------
export class Animal {
  constructor(scene, kind, { size = 1, tint, seed = 1, hat } = {}) {
    const make = KINDS[kind];
    if (!make) throw new Error(`There is no animal called "${kind}". There is: ${ANIMALS.join(', ')}.`);
    this.kind = kind;
    this.make = make;
    this.seed = seed;
    this.size = size;
    this.root = group(scene);
    this.root.rotation.order = 'YXZ';
    this.held = null;
    const J = {};
    this.J = J;
    const P = make.at;
    J.all = group(this.root);
    J.all.rotation.order = 'YXZ';
    J.body = group(J.all, 0, make.hip, 0);
    J.body.rotation.order = 'YXZ';
    const [, fy, fz] = make.face;
    const up = make.hip;
    J.tail = group(J.body, ...P.tail);
    if (P.neck) {
      J.neck = group(J.body, ...P.neck[0]);
      J.neck2 = group(J.neck, ...P.neck[1]);
      J.head = group(J.neck2, ...P.neck[2]);
    } else J.head = group(J.body, ...(P.head || [0, fy - up - 0.22, fz - 0.4]));
    J.head.rotation.order = 'YXZ';
    J.mouth = group(J.head, ...P.mouth);
    const side = (s, [x, y, z]) => [s * x, y, z];
    for (const s of [-1, 1]) {
      const q = s < 0 ? 'R' : 'L';
      J[`lid${q}`] = group(J.head, ...side(s, P.eyes));
      J[`leg${q}`] = group(J.all, s * make.wide, up, P.leg ?? 0);
      J[`foot${q}`] = make.hops ? group(J.all, s * make.wide, 0, P.foot) : group(J[`leg${q}`], 0, -up, 0);
      if (P.wing) {
        J[`wing${q}`] = group(J.body, ...side(s, P.wing));
        J[`span${q}`] = group(J.body, ...side(s, P.span));
      }
      if (P.ear) J[`ear${q}`] = group(J.head, ...side(s, P.ear));
      if (P.paw) J[`paw${q}`] = group(J.all, ...side(s, P.paw));
    }
    make.build(J, { tint }, (joint, work) => {
      const b = new Batch();
      work(b);
      b.build(joint).forEach((m) => {
        m.matrixAutoUpdate = true;
        m.frustumCulled = false;
      });
    });
    this.root.scale.setScalar(size);
    // Somebody important, in the body of a goose: { kind: 'goose', hat: { kind: 'tiny', colour: '#5a2d94' } }.
    if (hat) {
      const g = group(J.head, ...P.hat);
      g.scale.setScalar(make.hat);
      const b = new Batch();
      HATS[hat.kind](b, hat.colour);
      b.build(g).forEach((m) => {
        m.matrixAutoUpdate = true;
        m.frustumCulled = false;
      });
    }
  }
  // Something in the beak or between the teeth, such as a cabbage or a letter.
  hold(thing, at = this.make.at.held) {
    thing.position.set(...at);
    this.J.head.add(thing);
    this.held = thing;
    return thing;
  }
  show(p) {
    const J = this.J;
    const { hip, whole, lift: tilt = 0, jaw = 0.62 } = this.make;
    const s = this.make.four;
    J.all.position.set(p.x, p.y, p.z);
    J.all.rotation.set(p.lean, p.turn, p.roll);
    const q = p.sq;
    J.all.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q));
    J.body.position.y = hip - p.crouch;
    J.body.rotation.set(0, 0, 0);
    if (J.neck) {
      J.neck.rotation.set(p.neck, p.look * 0.4, p.tip * 0.4);
      J.neck2.rotation.set(-p.neck * 0.45 + p.reach * 0.3, p.look * 0.2, p.tip * 0.2);
      J.neck.scale.y = 1 + p.reach * 0.35;
      J.neck2.scale.y = 1 + p.reach * 0.35;
      J.head.rotation.set(p.nod - p.neck * 0.55 - p.reach * 0.3, p.look * 0.4, p.tip * 0.4);
    } else if (whole) {
      J.body.rotation.set(p.nod * 0.4, p.look * 0.42, p.tip * 0.5);
      J.head.rotation.x = -p.mouth * tilt;
    } else {
      J.head.rotation.set(p.nod, p.look, p.tip);
      J.head.position.z = this.make.face[2] - 0.4 + p.reach * 0.3;
    }
    J.mouth.rotation.x = p.mouth * jaw;
    J.mouth.position.y = this.make.at.mouth[1] - p.mouth * (this.kind === 'rabbit' ? 0.09 : 0.03);
    J.mouth.position.x = p.cheek * 0.05;
    J.tail.rotation.set(this.make.droop + p.tail, 0, p.wag);
    if (!J.neck && this.kind === 'rabbit') J.tail.rotation.set(0, 0, 0);
    for (const [e, side] of [
      [-1, 'R'],
      [1, 'L'],
    ]) {
      const lid = J[`lid${side}`];
      const shut = clamp(Math.max(p.lid, this.make.lid ?? 0) + (p.eye < 1 ? 1 - p.eye : 0) - Math.max(0, p.eye - 1) * 2);
      const [height, r, tall, out] = this.make.lids;
      const drop = 2.1 * shut + 0.4 * shut ** 4;
      lid.position.y = height + r * (1.25 - drop);
      if (tall) {
        const [x, , z] = this.make.at.eyes;
        lid.scale.y = Math.max(1, (r * (0.35 + drop)) / tall);
        if (this.kind === 'pigeon') lid.position.x = e * (x + out * shut * shut);
        else lid.position.z = z + out * shut * shut;
      }
      lid.rotation.set(
        this.kind === 'goose' || this.kind === 'pigeon' ? p.brow * 0.7 : 0,
        0,
        this.kind === 'goose' || this.kind === 'pigeon' ? 0 : e * p.brow * 0.7,
      );
      lid.visible = shut > 0.04 || abs(p.brow) > 0.05;
      if (this.make.blinds) {
        lid.position.y = height + r * 1.45;
        lid.scale.y = 0.26 + 0.78 * shut * shut;
      }
      if (this.kind === 'goose') {
        lid.rotation.order = 'YXZ';
        lid.rotation.set(0, e * 0.8, e * p.brow * 0.55);
        lid.position.set(e * (0.196 + 0.026 * shut * shut), 0.325, 0.272 + 0.026 * shut * shut);
        lid.scale.y = 0.34 + 0.72 * shut + 0.2 * shut ** 4;
      } // a strip over the eye: tilted inwards it looks angry, slid down it is a blink
      if (J[`wing${side}`]) {
        const open = p.spread > 0.02;
        J[`wing${side}`].visible = !open;
        J[`span${side}`].visible = open;
        J[`wing${side}`].rotation.set(0, 0, e * p.wing * 0.5);
        J[`span${side}`].rotation.set(0, e * (1 - p.spread) * -1.2, e * p.wing);
        J[`span${side}`].scale.set(Math.max(0.2, p.spread), 1, 1);
      }
      if (J[`ear${side}`])
        J[`ear${side}`].rotation.set(
          p.ears * (this.kind === 'rabbit' ? -1.1 : -0.4),
          0,
          e * (this.kind === 'rabbit' ? -0.12 : this.kind === 'cat' ? -0.12 : 0.12) + e * p.ears * (this.kind === 'dog' ? 0.9 : 0.1),
        );
      const one = side === 'R';
      const leg = J[`leg${side}`];
      const swing = one ? p.a : p.b;
      const lift = one ? p.la : p.lb;
      leg.rotation.x = -swing;
      if (this.kind === 'rabbit') {
        leg.position.y = hip - p.crouch * 0.5;
        J[`foot${side}`].position.set(e * 0.3, lift, 0.2 + swing * 0.4);
        J[`foot${side}`].rotation.x = -swing * 0.8;
        leg.rotation.x = 0;
        J[`paw${side}`].rotation.x = -(one ? p.b : p.a) * 0.8;
      } else {
        leg.position.y = hip + lift - (s ? p.crouch * 0.4 : 0);
        J[`foot${side}`].rotation.x = s ? 0 : swing;
        leg.scale.y = s ? 1 - p.crouch * 0.5 : Math.max(0.3, 1 - p.crouch / hip);
      }
      if (s) {
        const paw = J[`paw${side}`];
        paw.rotation.x = -(one ? p.b : p.a);
        paw.position.y = hip + (one ? p.lb : p.la);
        paw.scale.y = 1;
      }
    }
  }
}

// ---------- What they do ----------
const life = (k, s) => {
  const n = Math.floor((k + s) / 2.7);
  const f = k + s - n * 2.7;
  const at = 0.4 + 1.8 * hash(n * 3.1 + s);
  const blink = f > at && f < at + 0.14 ? 1 : 0;
  return {
    lid: blink,
    y: 0.012 * sin(k * 3.2 + s),
    look: 0.4 * drift(k * 0.55, s + 3),
    tip: 0.12 * drift(k * 0.7, s + 8),
    nod: 0.06 * drift(k * 0.8, s + 5),
  };
};
// Birds hold their head still while the body moves on, and then throw it forward.
const gait = (k, o, stride, high) => {
  const d = o.d ?? k * (o.speed ?? 1);
  const f = (d / stride) * PI;
  return { a: 0.55 * sin(f), b: -0.55 * sin(f), la: high * max(0, cos(f)), lb: high * max(0, -cos(f)), f };
};
const waddle = (k, o = {}) => {
  const g = gait(k, o, 0.62, 0.12);
  return pose(life(k, o.seed || 0), {
    ...g,
    roll: 0.13 * sin(g.f),
    y: 0.05 * abs(cos(g.f)),
    look: (o.look || 0) - 0.1 * sin(g.f),
    neck: 0.12 + 0.07 * sin(g.f * 2),
    wag: 0.16 * sin(g.f),
  });
};
const sprint = (k, o = {}) => {
  const g = gait(k, o, 0.95, 0.24);
  return pose({
    ...g,
    a: g.a * 1.7,
    b: g.b * 1.7,
    roll: 0.1 * sin(g.f),
    y: 0.1 * abs(cos(g.f)),
    lean: 0.16,
    neck: 0.95,
    reach: 0.4,
    nod: 0.05,
    brow: 0.7,
    lid: 0.18,
    spread: o.wings === false ? 0 : 0.92,
    wing: 0.35 + 0.42 * sin(k * 19),
    mouth: 0.35 + 0.3 * sin(k * 13),
  });
};
const honk = (k, o = {}) => {
  const beats = o.beats || [0.05, 0.42];
  let h = 0;
  for (const b of beats) {
    const d = k - b;
    if (d > -0.05 && d < 0.32) h = max(h, d < 0 ? 0 : (1 - d / 0.32) * Math.min(1, d / 0.03));
  }
  return pose(life(k, o.seed || 0), {
    look: 0,
    neck: 0.5 - 0.3 * h,
    reach: 0.25 + 0.75 * h,
    nod: 0.06 - 0.12 * h,
    mouth: h,
    brow: 0.7,
    lid: 0.2,
    spread: 0.6 * smooth(k / 0.12),
    wing: 0.15 + 0.35 * h,
    crouch: 0.05 * (1 - h),
    sq: 1 + 0.07 * h,
    a: 0.1,
    b: -0.1,
  });
};
const steal = (k, o = {}) => {
  const at = o.at ?? 0.3;
  const g = smooth((k - at + 0.16) / 0.14) * (1 - smooth((k - at - 0.05) / 0.16));
  const up = smooth((k - at - 0.05) / 0.2);
  return pose({
    neck: 0.25 + 0.95 * g - 0.2 * up,
    reach: 0.2 + 0.8 * g,
    nod: 0.1 * g - 0.12 * up,
    mouth: k < at ? smooth((k - at + 0.2) / 0.12) : 0.16,
    brow: 0.7,
    lid: 0.22,
    lean: 0.12 * g,
    crouch: 0.1 * g,
    look: 0.2 * up,
  });
};
const fly = (k, o = {}) => {
  const f = sin(k * 15 + (o.seed || 0));
  return pose({
    y: o.high ?? 0,
    lean: 0.12 + 0.04 * f,
    spread: 1,
    wing: 0.15 + 0.85 * f,
    neck: 0.8,
    reach: 0.3,
    a: -1.1,
    b: -1.15,
    tail: 0.1 * f,
    mouth: 0.25,
    brow: 0.5,
    lid: 0.16,
  });
};
const plunge = (k, o = {}) => {
  const hit = o.hit ?? 0.7;
  const h = o.height ?? 24;
  const s = o.seed || 1;
  if (k < hit) {
    const f = k / hit;
    return pose({
      y: h * (1 - f ** 1.4),
      lean: 0.5 + 0.8 * sin(k * 8 + s),
      roll: 0.7 * sin(k * 6 + s * 2),
      spread: 1,
      wing: 0.9 * sin(k * 27 + s),
      a: 0.6 * sin(k * 21),
      b: -0.6 * sin(k * 21),
      mouth: 0.9,
      eye: 1.4,
      neck: -0.2,
      ears: 0.8,
      sq: 1.08,
    });
  }
  const d = k - hit;
  const hop = d < 0.3 ? 0.42 * 4 * (d / 0.3) * (1 - d / 0.3) : 0;
  const thud = Math.exp(-d * 10) * cos(d * 28);
  return mixPose(
    pose({ y: hop, sq: 1 - 0.34 * thud, spread: 0.4 * (1 - smooth(d / 0.5)), wing: 0.4, mouth: 0.4, eye: 1.3, ears: 0.5 }),
    pose(life(k, s)),
    smooth((d - 0.35) / 0.3),
  );
};
const peck = (k, o = {}) => {
  const c = ((k + (o.skip || 0)) % 1.1) / 1.1;
  const g = smooth(c / 0.14) * (1 - smooth((c - 0.3) / 0.14));
  return pose(life(k, o.seed || 0), { neck: 1.5 * g, reach: 0.5 * g, nod: 0.5 * g, lean: 0.12 * g, mouth: 0.4 * g });
};
const birdIdle = (k, o = {}) => {
  const s = o.seed || 0;
  const n = Math.floor(k * 1.3 + s);
  const turn = mix(hash(n - 1 + s) - 0.5, hash(n + s) - 0.5, easeOut(((k * 1.3 + s) % 1) / 0.18));
  return pose(life(k, s), { look: 0.9 * turn, brow: o.calm ? 0 : 0.45, lid: max(life(k, s).lid, o.calm ? 0 : 0.14) });
};

const chewing = (k) => ({ mouth: 0.22 + 0.22 * sin(k * 11), cheek: sin(k * 5.5) });
const rabbitIdle = (k, o = {}) => {
  const s = o.seed || 0;
  const l = life(k, s);
  const flick = max(0, sin(k * 2.3 + s) - 0.93) * 5;
  return pose(l, o.chew === false ? {} : chewing(k), {
    look: l.look * 0.3,
    tip: l.tip * 0.4,
    nod: l.nod * 0.4,
    ears: 0.1 + 0.05 * drift(k, 4) + flick,
    sq: 1 + 0.012 * sin(k * 3.4),
  });
};
const hop = (k, o = {}) => {
  const d = o.d ?? k * (o.speed ?? 2.2);
  const long = o.long ?? 1.3;
  const c = (((d / long) % 1) + 1) % 1;
  const air = c < 0.62 ? sin((c / 0.62) * PI) : 0;
  const press = c >= 0.62 ? sin(((c - 0.62) / 0.38) * PI) : 0;
  const f = Math.min(1, (o.speed ?? 2.2) / 2.2);
  return pose({
    y: 0.55 * f * air,
    lean: c < 0.62 ? mix(-0.32, 0.3, c / 0.62) : 0.3 * (1 - (c - 0.62) / 0.38),
    crouch: 0.12 * press,
    sq: 1 + 0.1 * air - 0.14 * press,
    a: 0.6 * cos((c / 0.62) * PI) * (c < 0.62 ? 1 : 0) - 0.2,
    b: 0.6 * cos((c / 0.62) * PI) * (c < 0.62 ? 1 : 0) - 0.2,
    la: 0.12 * air,
    lb: 0.12 * air,
    ears: 0.25 + 0.5 * air,
    ...(o.chew === false ? {} : chewing(k)),
  });
};
const huff = (k, o = {}) => {
  const beats = o.beats || [0.1, 0.4, 0.7];
  let h = 0;
  for (const b of beats) {
    const d = k - b;
    if (d > 0 && d < 0.26) h = max(h, (1 - d / 0.26) * Math.min(1, d / 0.03));
  }
  return pose({
    mouth: 0.1 + 1.1 * h,
    sq: 1 + 0.12 * h,
    nod: -0.12 * h,
    ears: 0.1 + 0.35 * h,
    lid: 0.2,
    eye: 1 + 0.2 * h,
    y: 0.05 * h,
    crouch: 0.04 * (1 - h),
  });
};

const trot = (k, o = {}) => {
  const g = gait(k, o, 0.95, 0.1);
  return pose(life(k, o.seed || 0), {
    ...g,
    y: 0.05 * abs(sin(g.f)),
    nod: 0.05 * sin(g.f * 2),
    wag: 0.5 * sin(k * 12),
    mouth: 0.35,
    ears: 0.1 * sin(g.f * 2),
  });
};
const gallop = (k, o = {}) => {
  const d = o.d ?? k * (o.speed ?? 6);
  const f = (d / 2.1) * TAU;
  return pose({
    y: 0.22 * max(0, sin(f)),
    lean: 0.16 * cos(f),
    a: 1 * sin(f),
    b: 0.9 * sin(f + 0.5),
    la: 0.12 * max(0, cos(f)),
    lb: 0.12 * max(0, cos(f + 0.5)),
    nod: -0.12 * cos(f),
    ears: 0.5 + 0.3 * sin(f),
    mouth: 0.7,
    wag: 0.3 * sin(k * 15),
    tail: 0.4,
    eye: 1.2,
  });
};
const dogIdle = (k, o = {}) =>
  pose(life(k, o.seed || 0), { wag: 0.65 * sin(k * 13), mouth: 0.42 + 0.1 * sin(k * 9), sq: 1 + 0.015 * sin(k * 9) });
const catIdle = (k, o = {}) => pose(life(k, o.seed || 0), { wag: 0.4 * sin(k * 1.7), tail: 0.12 * sin(k * 1.1) });
const sitting = (k, o = {}) => pose(life(k, o.seed || 0), { lean: -0.42, y: -0.02, crouch: 0.1, a: -0.9, nod: 0.3, wag: 0.4 * sin(k * 3) });
const bark = (k, o = {}) => {
  const beats = o.beats || [0.05, 0.35];
  let h = 0;
  for (const b of beats) {
    const d = k - b;
    if (d > 0 && d < 0.2) h = max(h, 1 - d / 0.2);
  }
  return pose(life(k, o.seed || 0), {
    look: 0,
    mouth: 0.15 + 0.95 * h,
    nod: -0.25 * h,
    y: 0.1 * h,
    wag: 0.5 * sin(k * 16),
    ears: 0.4 * h,
    lean: -0.08 * h,
  });
};
// At the wheel, on two hind legs, looking straight ahead: anybody who drives in this town takes it seriously.
const driving = (k, o = {}) => {
  const bump = 0.02 * sin(k * 23) + 0.03 * drift(k * 5, 2);
  return pose({
    lean: -0.86,
    y: 0.42 + bump,
    z: 0.9,
    a: -1.5,
    b: 0.5 + 0.08 * sin(k * 2.1),
    nod: 0.78 + 0.03 * sin(k * 3),
    look: 0.16 * sin(k * 2.1 + (o.seed || 0)),
    lid: 0.3,
    ears: 0.3 + 0.1 * sin(k * 9),
  });
};
const chewing2 = (k, o = {}) =>
  pose(life(k, o.seed || 0), {
    mouth: 0.25 + 0.25 * sin(k * 7),
    cheek: 1.6 * sin(k * 3.5),
    wag: 0.35 * sin(k * 1.9),
    ears: 0.12 * sin(k * 2.7),
  });
// A snail stretches and pulls itself along. Even at full speed.
const crawl = (k, o = {}) => {
  const d = o.d ?? k * (o.speed ?? 0.3);
  const f = d * 9 + k * 2;
  return pose(life(k, o.seed || 0), { sq: 1 + 0.045 * sin(f), z: 0.05 * sin(f), nod: 0.05 * sin(f + 1), tip: 0.05 * sin(k * 1.3) });
};
const nap = (k) => pose({ y: -0.32, crouch: 0.14, nod: 0.3, lid: 1, sq: 1 + 0.03 * sin(k * 1.8), a: 1.2, b: 1.2, neck: 0.7 });
const fright =
  (base) =>
  (k, o = {}) => {
    const g = Math.exp(-max(0, k) * 3);
    return mixPose(
      base(k, o),
      pose({
        y: 0.5 * max(0, sin(Math.min(1, k / 0.3) * PI)),
        sq: 1.12,
        eye: 1.5,
        mouth: 1,
        spread: 1,
        wing: 0.8 * sin(k * 28),
        ears: -0.2,
        tail: 0.6,
        reach: 0.6,
      }),
      Math.min(1, k / 0.05) * g,
    );
  };
const lookingUp =
  (base) =>
  (k, o = {}) => ({ ...base(k, { ...o, calm: true }), nod: -0.6 * smooth(k / 0.25), look: 0 });

// Party tricks that every animal knows.
const dancing =
  (base) =>
  (k, o = {}) => {
    const f = (k + (o.seed || 0) * 0.13) * 7.4;
    const up = abs(sin(f));
    return {
      ...base(k, o),
      look: 0.5 * sin(f / 2),
      roll: 0.24 * sin(f / 2),
      y: 0.34 * up,
      sq: 1 + 0.08 * up - 0.1 * (1 - up) ** 3,
      spread: 0.85,
      wing: 0.35 + 0.55 * sin(f),
      ears: 0.4 * sin(f),
      wag: 0.6 * sin(f * 1.5),
      a: 0.5 * sin(f),
      b: -0.5 * sin(f),
      mouth: 0.35,
      neck: 0.15 + 0.25 * sin(f),
      nod: 0.14 * sin(f),
    };
  };
const hopping =
  (base) =>
  (k, o = {}) => {
    const c = ((k + (o.skip || 0)) % 0.56) / 0.56;
    const air = c < 0.7 ? sin((c / 0.7) * PI) : 0;
    return {
      ...base(k, o),
      y: 0.85 * air,
      sq: 1 + 0.1 * air - (c >= 0.7 ? 0.16 * sin(((c - 0.7) / 0.3) * PI) : 0),
      spread: air,
      wing: 0.2 + 0.7 * sin(k * 24),
      ears: 0.6 * air,
      mouth: 0.5,
      eye: 1.25,
      wag: 0.6 * sin(k * 15),
      a: 0.5 * air,
      b: 0.5 * air,
    };
  };
// Stiff as a board, onto one side, with the legs in the air. wide: half of how wide it is, which is where it ends up lying.
const fainting =
  (base, wide = 0.34) =>
  (k, o = {}) => {
    const f = smooth((k - 0.25) / 0.34);
    const bounce = k > 0.59 ? 0.12 * Math.exp(-(k - 0.59) * 7) * abs(sin((k - 0.59) * 16)) : 0;
    return mixPose(
      base(k, o),
      pose({ roll: 1.42, y: wide + bounce, a: 0.5, b: -0.35, mouth: 0.4, lid: 1, neck: 0.1, ears: 0.5, spread: 0.2 }),
      f,
    );
  };

// Furniture on the move: short legs, quick steps, and everything that is loose claps along.
const furniture = (stride, wide) => {
  const idle = (k, o = {}) => {
    const l = life(k, o.seed || 0);
    return pose(l, { tip: l.tip * 0.4, sq: 1 + 0.008 * sin(k * 2.6 + (o.seed || 0)), ears: 0.06 * drift(k, 4) });
  };
  const walk = (k, o = {}) => {
    const g = gait(k, o, stride, 0.1);
    return { ...idle(k, o), ...g, y: 0.06 * abs(sin(g.f)), roll: 0.05 * sin(g.f), mouth: 0.1 * abs(sin(g.f)), ears: 0.1 * sin(g.f) };
  };
  const run = (k, o = {}) => {
    const g = gait(k, { speed: 6, ...o }, stride * 2.1, 0.2);
    return pose({
      ...g,
      a: g.a * 1.7,
      b: g.b * 1.7,
      y: 0.26 * abs(sin(g.f)),
      lean: 0.1 * sin(g.f * 2),
      roll: 0.05 * sin(g.f),
      mouth: 0.25 + 0.45 * abs(cos(g.f)),
      ears: 0.3 * sin(g.f * 2),
      eye: 1.3,
      brow: -0.4,
    });
  };
  const low = (k, o) => ({ ...idle(k, o), crouch: 0.3 });
  return each(idle, walk, run, {
    bark,
    sit: low,
    sleep: (k, o) => ({ ...low(k, o), lid: 1, sq: 1 + 0.03 * sin(k * 1.8), mouth: 0.12 + 0.12 * sin(k * 1.8) }),
    faint: fainting(idle, wide),
  });
};

const each = (idle, walk, run, more) => ({
  stand: idle,
  dance: dancing(idle),
  jump: hopping(idle),
  faint: fainting(idle),
  walk,
  run,
  sit: sitting,
  sleep: nap,
  drive: driving,
  startled: fright(idle),
  'look-up': lookingUp(idle),
  'sky-fall': plunge,
  ...more,
});
export const TRICKS = {
  goose: each(birdIdle, waddle, sprint, {
    honk,
    steal,
    fly,
    peck,
    sit: (k, o) => ({ ...birdIdle(k, o), crouch: 0.52 }),
    hold: (k, o) => ({ ...birdIdle(k, o), mouth: 0.16, neck: 0.1 }),
  }),
  pigeon: each(
    (k, o = {}) => birdIdle(k, { ...o, calm: true }),
    (k, o = {}) => {
      const p = waddle(k, o);
      const d = o.d ?? k * 0.8;
      return { ...p, reach: 0.9 * abs(sin((d / 0.34) * PI)), a: p.a, b: p.b };
    },
    sprint,
    {
      fly,
      peck,
      honk,
      sit: (k, o) => ({ ...birdIdle(k, { ...o, calm: true }), crouch: 0.2 }),
      drive: (k, o) => ({ ...driving(k, o), lean: -0.2, y: 0.03 * drift(k * 5, 2), z: 0.2, a: -0.5, nod: 0.16 + 0.03 * sin(k * 3) }), // it has no neck to bend
    },
  ),
  rabbit: each(rabbitIdle, (k, o) => hop(k, { speed: 1.2, long: 0.8, ...o }), hop, {
    huss: huff,
    sit: rabbitIdle,
    'chew-slowly': (k, o) => rabbitIdle(k * 0.6, o),
  }),
  dog: each(dogIdle, trot, gallop, { bark }),
  cat: each(catIdle, trot, gallop, { bark }),
  cow: each(chewing2, trot, gallop, { bark }),
  snail: each((k, o) => crawl(k * 0.4, { ...o, d: 0 }), crawl, crawl, { bark }),
  stairs: furniture(0.62, 1.16),
  toilet: furniture(0.5, 0.8),
};
export const PACE = {
  walk: { goose: 1.1, pigeon: 0.8, rabbit: 1.3, dog: 1.8, cat: 1.4, cow: 1.6, snail: 0.3, stairs: 1.6, toilet: 1.2 },
  run: { goose: 6, pigeon: 3.4, rabbit: 5.5, dog: 7, cat: 7, cow: 6, snail: 0.6, stairs: 6.5, toilet: 5 },
};

// How an animal feels: only what is different from its usual face.
const FEELING = {
  angry: { brow: 0.8, lid: 0.2, mouth: 0.1 },
  yell: { brow: 0.8, mouth: 0.95 },
  scream: { brow: -0.4, mouth: 1, eye: 1.4 },
  stern: { brow: 0.6, lid: 0.24 },
  suspicious: { brow: 0.45, lid: 0.42 },
  smug: { brow: 0.2, lid: 0.45, tip: 0.14 },
  shocked: { eye: 1.5, mouth: 0.75, ears: 0.2 },
  scared: { eye: 1.45, brow: -0.6, ears: 0.9, crouch: 0.1 },
  panic: { eye: 1.5, brow: -0.5, mouth: 0.8, ears: 0.6 },
  worried: { brow: -0.6, eye: 1.12 },
  sad: { brow: -0.8, lid: 0.3, nod: 0.24, ears: 0.8 },
  cry: { brow: -0.9, lid: 0.36, mouth: 0.6, ears: 0.8 },
  happy: { mouth: 0.5, brow: -0.15, ears: 0.1 },
  laugh: { mouth: 0.95, lid: 0.45 },
  sleepy: { lid: 0.62, nod: 0.18 },
  bored: { lid: 0.5 },
  dizzy: { eye: 1.3, tip: 0.3 },
  hopeful: { brow: -0.5, eye: 1.2 },
  sweet: { brow: -0.4, eye: 1.15 },
};
const MORE = ['mouth', 'eye', 'ears', 'crouch']; // these only ever grow, so a honk stays a honk

// ---------- One animal in one shot ----------
// spec: { kind, as, at, face, do, feel, to, speed, look, talk, beats: [{ at, do, to, look, face, feel }], o, size, hold }.
// It answers the same questions as a person does. talk: from when to when it says something, as for people.
// was: the same animal in the line before, when both lines are one take.
export function animalOf(spec, { animal, id, when, seed, find, eye, seconds, plan, from, flat, seatOf, was }) {
  const { kind, make } = animal;
  const tricks = TRICKS[kind];
  const home = spec.at || [0, 0];
  const [x0, z0] = home.length > 2 ? [home[0], home[2]] : home;
  const fixed = home.length > 2 ? home[1] : null;
  const beats = [
    { at: 0, do: spec.do, to: spec.to, speed: spec.speed, arrive: spec.arrive, look: spec.look, o: spec.o },
    ...(spec.beats || []),
  ]
    .map((b, i) => ({ ...b, start: i ? when(b.at, 0) : 0 }))
    .sort((a, b) => a.start - b.start);
  const travel = [];
  const moves = [];
  const looks = [];
  const moods = [{ start: 0, feel: spec.feel }];
  const talk = (spec.talk || []).map(([a, b]) => [when(a), when(b)]);
  const turns = [{ start: -9, of: spec.face ?? 0 }];
  let doing = 'stand';
  for (const b of beats) {
    const go = b.do || (b.to ? 'walk' : null);
    if (go && !tricks[go]) throw new Error(`A ${kind} can't "${go}". It can: ${Object.keys(tricks).join(', ')}.`);
    if (go) {
      const o = { seed, ...b.o };
      for (const key of ['hit', 'at']) if (o[key] !== undefined) o[key] = when(o[key]) - b.start;
      if (o.beats) o.beats = o.beats.map((t) => when(t) - b.start);
      moves.push({ start: b.start, name: go, o, moving: !!b.to });
      doing = go;
    }
    if (b.to) {
      const before = travel[travel.length - 1];
      const from = before ? before.points[before.points.length - 1] : [x0, z0];
      const points = Array.isArray(b.to[0]) ? b.to : [b.to];
      let long = 0;
      let p = from;
      for (const n of points) {
        long += Math.hypot(n[0] - p[0], n[1] - p[1]);
        p = n;
      }
      const speed = b.arrive !== undefined ? long / Math.max(0.1, when(b.arrive) - b.start) : (b.speed ?? PACE[doing]?.[kind] ?? 1.4);
      travel.push({ start: b.start, to: points, points, speed });
      moves[moves.length - 1].o.speed = speed;
      const end = b.start + long / speed;
      if (end < seconds && !beats.some((c) => c.do && c.start > b.start && c.start <= end))
        moves.push({ start: end, name: 'stand', o: { seed } });
      turns.push({ start: b.start, path: true });
    }
    if (b.face !== undefined) turns.push({ start: b.start, of: b.face });
    if (b.look !== undefined) looks.push({ start: b.start, to: b.look });
    if (b.feel) moods.push({ start: b.start, feel: b.feel });
  }
  moves.sort((a, b) => a.start - b.start);
  if (!moves.length) moves.push({ start: 0, name: 'stand', o: { seed } });
  const path = route([x0, z0], travel);
  const own = (m, k, w) => tricks[m.name](k - m.start + (m.o.skip || 0), m.moving ? { ...m.o, d: w.d } : m.o);
  const poseAt = (k, w) => {
    let p = own(moves[0], k, w);
    for (const m of moves.slice(1)) {
      if (k < m.start) break;
      p = mixPose(p, own(m, k, w), smooth((k - m.start) / 0.14));
    }
    return p;
  };
  const placeAt = (k) => {
    if (spec.rides) return seatOf(spec, k);
    const w = path.at(k);
    return { ...w, y: fixed ?? (flat ? 0 : ground(w.x, w.z)) };
  };
  const toAngle = (f, k, w) => {
    if (typeof f === 'number') return f * RAD;
    const at = f === 'camera' ? eye(k) : find(f, k).at;
    return Math.atan2(at[0] - w.x, at[2] - w.z);
  };
  const facing = (k, w) => {
    if (spec.rides) return w.heading;
    let a = null;
    for (const t of turns) {
      if (k < t.start) break;
      const b = t.path ? (w.heading ?? a) : toAngle(t.of, k, w);
      a = a === null || t.start <= 0 ? b : turnTo(a, b, smooth((k - t.start) / 0.22));
    }
    return a ?? 0;
  };
  const now = (k) => {
    let m = moves[0];
    for (const n of moves) if (k >= n.start) m = n;
    return m;
  };
  const poseOf = (k) => {
    const w = placeAt(k);
    const turn = facing(k, w);
    const p = { ...poseAt(k, w) };
    let to = null;
    for (const l of looks) if (k >= l.start) to = l;
    if (to && to.to !== 'nothing') {
      const at = to.to === 'camera' ? eye(k) : Array.isArray(to.to) ? to.to : find(to.to, k).at;
      const [, y, z] = make.face;
      const [dx, dy, dz] = [at[0] - w.x - sin(turn) * z, at[1] - w.y - y, at[2] - w.z - cos(turn) * z];
      const yaw = clamp(Math.atan2(sin(Math.atan2(dx, dz) - turn), cos(Math.atan2(dx, dz) - turn)), -1.3, 1.3);
      const f = to.start <= 0 ? 1 : smooth((k - to.start) / 0.2);
      p.look = mix(p.look, yaw, f);
      p.nod += clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.7, 0.6) * 0.7 * f;
    }
    const felt = (q, feel) => {
      const out = { ...q };
      for (const [key, v] of Object.entries(FEELING[feel] || {}))
        out[key] = MORE.includes(key) ? max(q[key] || 0, v) : key === 'nod' || key === 'tip' ? (q[key] || 0) + v : v;
      return out;
    };
    let shown = felt(p, moods[0].feel);
    for (const m of moods.slice(1)) if (k >= m.start) shown = mixPose(shown, felt(p, m.feel), smooth((k - m.start) / 0.14));
    for (const [a, b] of talk)
      if (k >= a && k <= b) {
        const loud = plan?.loudAt?.(from + k);
        shown.mouth = max(0.06, loud === undefined ? talking(from + k, seed).open : loud * 1.15);
      }
    return { p: shown, w, turn };
  };
  const poseAll = (k) => {
    const mine = poseOf(k);
    if (!was || k >= JOIN) return mine;
    const old = was.actor.pose(was.long + k);
    const f = smooth(k / JOIN);
    const w = { ...mine.w };
    for (const n of ['x', 'y', 'z']) w[n] = mix(old.w[n], mine.w[n], f);
    return { p: mixPose(old.p, mine.p, f), w, turn: turnTo(old.turn, mine.turn, f) };
  };
  // Where somebody stands who rides on it. Without where it looks, because it may look at the camera, which looks at the rider.
  const back = (k) => {
    const w = placeAt(k);
    const turn = facing(k, w);
    const [, y, z] = make.seat.map((v) => v * animal.size);
    return { x: w.x + z * sin(turn), y: w.y + y + poseAt(k, w).y, z: w.z + z * cos(turn), heading: turn, moving: false, d: 0 };
  };
  return {
    id,
    spec,
    seed,
    animal,
    person: null,
    placeAt,
    back: make.seat && back,
    pose: poseAll,
    doing: (k) => now(k).name,
    clock: (k) => {
      const m = now(k);
      return { name: m.name, k: k - m.start + (m.o.skip || 0) };
    },
    spot(k) {
      if (was && k < 0) return was.actor.spot(was.long + k);
      const w = placeAt(k);
      const turn = facing(k, w);
      const [, y, z] = make.face;
      const s = animal.size;
      const { name } = now(k);
      const p = name === 'fly' ? poseAt(k, w).y : { faint: -0.45 * y * s, jump: 0.34 * s }[name] || 0;
      return {
        at: [w.x + sin(turn) * z * s, w.y + y * s + p, w.z + cos(turn) * z * s],
        turn,
        size: s * max(make.big ?? 0.6, name === 'jump' ? 0.95 : 0),
        least: s * make.head[2] * 2.05,
      };
    }, // the camera leaves room for a jump, and never comes closer than the whole face
    show(k) {
      const { p, w, turn } = poseAll(k);
      animal.root.position.set(w.x, w.y, w.z);
      animal.root.rotation.y = turn;
      animal.show(p);
      return p;
    },
  };
}
