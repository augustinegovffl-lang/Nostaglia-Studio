// The viewer's own car, seen from its seat: a door with everything on it, the frame around its window, the side mirror, a seat, and the outside as far as
// a mirror shows it. An ordinary car that looks like no model in particular.
//
// Where everything is measured from is in public/composite/car/measures.js. The other side of the car is this one in a mirror.
import { CAR } from '../../public/composite/car/measures.js';
import { and, bar, box, clamp, ease, facingOut, lines, mix, most, or, outline, pipe, sheet, surface, sweep, tube, turned, without } from './shapes.mjs';

export { CAR };
// Colours in amounts of light, how rough, and how much like metal. grain: how strong its small pattern is.
export const LOOKS = {
  soft: { colour: [0.022, 0.0215, 0.023], rough: 0.56, metal: 0, grain: 1 },
  insert: { colour: [0.034, 0.032, 0.033], rough: 0.68, metal: 0, grain: 1.4 },
  hard: { colour: [0.021, 0.021, 0.023], rough: 0.5, metal: 0, grain: 0.8 },
  black: { colour: [0.008, 0.008, 0.0085], rough: 0.22, metal: 0, grain: 0 },
  rubber: { colour: [0.009, 0.009, 0.009], rough: 0.62, metal: 0, grain: 0.5, spec: 0.8 },
  felt: { colour: [0.006, 0.006, 0.0065], rough: 1, metal: 0, grain: 1.2, spec: 0.3 },
  trim: { colour: [0.008, 0.008, 0.0085], rough: 0.3, metal: 0, grain: 0.15 },
  pane: { colour: [0.006, 0.014, 0.012], rough: 0.08, metal: 0, grain: 0 },
  chrome: { colour: [0.72, 0.71, 0.7], rough: 0.2, metal: 1, grain: 0 },
  housing: { colour: [0.007, 0.007, 0.0075], rough: 0.33, metal: 0, grain: 0.3 },
  paint: { colour: [0.018, 0.021, 0.026], rough: 0.6, metal: 0, grain: 0, coat: 1, spec: 0 },
  glass: { colour: [0.004, 0.0045, 0.005], rough: 0.05, metal: 0, grain: 0, coat: 1 },
  cloth: { colour: [0.05, 0.049, 0.052], rough: 0.95, metal: 0, grain: 2 },
  carpet: { colour: [0.02, 0.0195, 0.0195], rough: 1, metal: 0, grain: 3 },
  liner: { colour: [0.3, 0.29, 0.275], rough: 0.95, metal: 0, grain: 1 },
  scuff: { colour: [0.26, 0.26, 0.265], rough: 0.38, metal: 0.9, grain: 0 },
  lamp: { colour: [0.25, 0.012, 0.01], rough: 0.2, metal: 0, grain: 0, coat: 1 },
};
const { hinge: [HX], latch: LX } = CAR;
const [X0, X1] = [HX + 0.05, LX - 0.025]; // the inner side of the door

// The same outline from the front of the car to its back. shape: of [z, y].
const along = (shape, x0, x1, r = 0.004) => (x, y, z) => most(shape(z, y), Math.max(x0 - x, x - x1), r);
const round = (points, r) => { const f = outline(points); return (a, b) => f(a, b) - r; };

export function parts() {
  const all = [];
  const add = (name, group, look, f, xs, ys, zs, { from, ...more } = {}) => all.push({ name, group, look, sdf: f, mesh: () => surface(f, xs, ys, zs), ...more });
  // from: a point that it turns its back on. to: one that it looks at.
  const put = (name, group, look, mesh, { from, to, ...more } = {}) => all.push({ name, group, look, mesh: () => facingOut(from ? looking(mesh, from, -1) : to ? looking(mesh, to, 1) : mesh), ...more });
  const seat = { to: [0.25, 0.1, 0.72] };

  // ---------- The inner side of the door ----------
  const roll = along(round([[0.0215, -0.0155], [0.0285, -0.0045], [0.05, -0.0085], [0.0735, -0.028], [0.08, -0.066], [0.073, -0.108], [0.022, -0.112]], 0.0125), X0, X1, 0.008);
  add('roll', 'door', 'soft', roll, lines(X0 - 0.01, X1 + 0.01, 0.03, [[X0, 0.004, 0.012], [X1, 0.004, 0.012]]), lines(-0.13, 0.016, 0.0036), lines(0.004, 0.1, 0.0036));
  const bowlAt = [-0.375, -0.176];
  const hole = box([bowlAt[0], bowlAt[1], 0.09], [0.0785, 0.0335, 0.06], 0.013);
  const face = along(round([[0.0, -0.129], [0.062, -0.129], [0.067, -0.19], [0.0675, -0.255], [0.0, -0.255]], 0.003), X0, X1, 0.004);
  add('insert', 'door', 'insert', without(0.003, face, hole), lines(X0 - 0.01, X1 + 0.01, 0.03, [[X0, 0.004, 0.01], [X1, 0.004, 0.01], [bowlAt[0] - 0.0785, 0.003, 0.014], [bowlAt[0] + 0.0785, 0.003, 0.014]]), lines(-0.262, -0.122, 0.012, [[-0.127, 0.003, 0.004], [-0.256, 0.003, 0.006], [bowlAt[1] - 0.0335, 0.003, 0.012], [bowlAt[1] + 0.0335, 0.003, 0.012]]), lines(-0.004, 0.078, 0.02, [[0.068, 0.003, 0.01]]));
  // The bowl behind the handle, with a rim.
  const bowl = without(0.002, box([bowlAt[0], bowlAt[1], 0.047], [0.0775, 0.0325, 0.0275], 0.012), box([bowlAt[0], bowlAt[1], 0.071], [0.0715, 0.0265, 0.03], 0.0125));
  add('bowl', 'door', 'black', bowl, lines(-0.458, -0.292, 0.008, [[-0.4495, 0.0022, 0.012], [-0.3005, 0.0022, 0.012]]), lines(-0.214, -0.138, 0.005, [[-0.2055, 0.002, 0.008], [-0.1465, 0.002, 0.008]]), lines(0.014, 0.08, 0.005, [[0.074, 0.0018, 0.004]]));
  // The handle. It turns around its front end, and a finger fits behind the other one.
  put('lever', 'lever', 'chrome', sheet((u, v) => {
    const k = 1 - 2 * u; // from its axis to its end, with round ends
    const x = mix(-0.437, -0.312, u ** 2 * (3 - 2 * u));
    const w = clamp((x + 0.437) / 0.125);
    const end = Math.max(0, 1 - Math.abs(k) ** 7) ** 0.42;
    const a = v * 2 * Math.PI;
    const soft = (c, power) => Math.sign(c) * Math.abs(c) ** power;
    // Bent like a bow, hollow at its back, and its edges are round.
    const middle = 0.0655 + 0.0065 * Math.sin(Math.PI * Math.min(1, w * 1.12)) - 0.004 * w;
    return [x, bowlAt[1] + soft(Math.sin(a), 0.62) * end * mix(0.0168, 0.0138, w), middle + soft(Math.cos(a), 0.7) * end * mix(0.0058, 0.0044, w)];
  }, 56, 40), { smooth: true });
  // The armrest, with a bowl to pull the door shut, and its buttons.
  const rest = and(0.02, along(round([[0.0, -0.274], [0.122, -0.274], [0.136, -0.29], [0.126, -0.322], [0.078, -0.338], [0.0, -0.338]], 0.0125), X0, X1, 0.012), (x, y, z) => (-(x + 0.478) * 0.86 + (z - 0.07) * 0.51));
  const pull = box([-0.13, -0.258, 0.1], [0.088, 0.05, 0.0225], 0.0165);
  add('armrest', 'door', 'soft', without(0.006, rest, pull), lines(-0.52, X1 + 0.01, 0.026, [[-0.218, 0.004, 0.018], [-0.042, 0.004, 0.018], [X1, 0.004, 0.014], [-0.44, 0.007, 0.05]]), lines(-0.358, -0.254, 0.0055), lines(-0.004, 0.156, 0.0055));
  add('plate', 'door', 'black', box([-0.325, -0.2615, 0.099], [0.07, 0.0045, 0.0265], 0.0035), lines(-0.4, -0.25, 0.01, [[-0.395, 0.0018, 0.004], [-0.255, 0.0018, 0.004]]), lines(-0.268, -0.254, 0.0018), lines(0.07, 0.128, 0.006, [[0.0725, 0.0018, 0.004], [0.1255, 0.0018, 0.004]]));
  for (const [i, x] of [-0.366, -0.33, -0.294].entries()) add(`button${i}`, 'door', 'hard', turned(box([x, -0.256, 0.099], [0.0135, 0.0052, 0.0135], 0.0032), [x, -0.256, 0.099], [0, 0, 7]), lines(x - 0.017, x + 0.017, 0.0024), lines(-0.266, -0.246, 0.0018), lines(0.083, 0.115, 0.0026));
  // Below it, with a loudspeaker and a pocket.
  const speaker = [-0.565, -0.475];
  const low = along(round([[0.0, -0.34], [0.056, -0.34], [0.062, -0.5], [0.056, -0.715], [0.0, -0.715]], 0.005), X0, X1, 0.008);
  const hollow = (x, y, z) => most(Math.hypot(x - speaker[0], y - speaker[1]) - 0.082, 0.0585 - z, 0.002);
  add('low', 'door', 'hard', without(0.003, low, hollow), lines(X0 - 0.01, X1 + 0.01, 0.035, [[X0, 0.004, 0.012], [X1, 0.004, 0.012], [speaker[0], 0.007, 0.088]]), lines(-0.728, -0.33, 0.035, [[-0.72, 0.004, 0.012], [speaker[1], 0.007, 0.088]]), lines(-0.004, 0.074, 0.02, [[0.062, 0.003, 0.01]]));
  add('speaker', 'door', 'rubber', (x, y, z) => { const r = Math.hypot(x - speaker[0], y - speaker[1]); return most(r - 0.079, z - 0.0615 - 0.0035 * (1 - (r / 0.079) ** 2), 0.003); }, lines(speaker[0] - 0.086, speaker[0] + 0.086, 0.007, [[speaker[0], 0.006, 0.08]]), lines(speaker[1] - 0.086, speaker[1] + 0.086, 0.006), lines(0.05, 0.07, 0.003), { dots: speaker });
  const wall = without(0.005, box([-0.27, -0.645, 0.09], [0.345, 0.072, 0.0405], 0.022), box([-0.27, -0.585, 0.0875], [0.334, 0.115, 0.029], 0.02));
  add('pocket', 'door', 'hard', wall, lines(-0.625, 0.085, 0.035, [[-0.61, 0.005, 0.022], [0.07, 0.005, 0.022]]), lines(-0.725, -0.565, 0.02, [[-0.573, 0.003, 0.006], [-0.7, 0.007, 0.02]]), lines(0.044, 0.137, 0.0055));

  // ---------- The door itself ----------
  add('shell', 'door', 'paint', box([(HX + LX) / 2, -0.413, -0.014], [(LX - HX) / 2, 0.4, 0.035], 0.014), lines(HX - 0.01, LX + 0.01, 0.07, [[HX, 0.006, 0.014], [LX, 0.006, 0.014]]), lines(-0.822, 0.0, 0.07, [[-0.81, 0.006, 0.014], [-0.012, 0.006, 0.012]]), lines(-0.072, 0.028, 0.012, [[-0.062, 0.006, 0.008], [0.018, 0.006, 0.008]]), { mirrored: true });
  // The frame of the window. What is above the door goes along with it.
  const [w0, w1, w2, w3] = CAR.window;
  const pane = [[w0[0] - 0.022, -0.025], w1, w2, [w3[0] + 0.002, -0.025]];
  put('frame', 'door', 'housing', sweep(pane, bar(0, 0.052, -0.042, 0.026, 0.009, 4), { radius: 0.03 }), { mirrored: true });
  // Rubber along the edge of the window, all around.
  put('lip', 'door', 'rubber', sweep(pane, pipe(0.001, -0.004, 0.0075), { radius: 0.03 }));
  // Its lower edge, from the outside to the inside: a smooth black strip, a lip that wipes the glass, the upper edge of the glass, which is wound down, and
  // a soft one along the inner side of the door.
  add('belt', 'door', 'trim', box([-0.123, -0.0075, -0.0155], [0.49, 0.0075, 0.007], 0.0064), lines(-0.62, 0.374, 0.05, [[-0.612, 0.004, 0.008], [0.366, 0.004, 0.008]]), lines(-0.0165, 0.0015, 0.001), lines(-0.0245, -0.0065, 0.001));
  add('outer', 'door', 'rubber', tube([-0.61, -0.0035, -0.0066], [0.36, -0.0035, -0.0066], 0.003), lines(-0.622, 0.372, 0.05, [[-0.61, 0.004, 0.008], [0.36, 0.004, 0.008]]), lines(-0.0085, 0.0015, 0.0007), lines(-0.0115, -0.0018, 0.0007));
  add('wound', 'door', 'pane', box([-0.123, -0.0145, -0.0008], [0.484, 0.0075, 0.0019], 0.0008), lines(-0.62, 0.374, 0.05, [[-0.607, 0.003, 0.006], [0.361, 0.003, 0.006]]), lines(-0.023, -0.006, 0.0012), lines(-0.0034, 0.0018, 0.0004));
  add('inner', 'door', 'felt', tube([-0.61, -0.003, 0.0062], [0.36, -0.003, 0.0062], 0.0045), lines(-0.622, 0.372, 0.05, [[-0.61, 0.004, 0.008], [0.36, 0.004, 0.008]]), lines(-0.0095, 0.0035, 0.001), lines(-0.0003, 0.0127, 0.001));

  // ---------- The side mirror ----------
  const { at } = CAR.mirror;
  all.push(...mirrorParts(at));

  // ---------- The body around the door ----------
  const post = (a, b, wide, deep, z, r) => { const long = Math.hypot(b[0] - a[0], b[1] - a[1]); const deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI; const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z]; return turned(box(c, [long / 2, wide, deep], r), c, [0, 0, deg]); };
  const front = post([-0.81, -0.13], [-0.155, 0.655], 0.052, 0.042, 0.085, 0.022);
  add('pillar', 'body', 'hard', front, lines(-0.89, -0.08, 0.014), lines(-0.22, 0.75, 0.014), lines(0.036, 0.134, 0.009));
  add('rail', 'body', 'liner', box([0.6, 0.7, 0.1], [0.82, 0.045, 0.06], 0.03), lines(-0.24, 1.44, 0.06, [[-0.2, 0.01, 0.03]]), lines(0.635, 0.755, 0.009), lines(0.03, 0.17, 0.009));
  add('middle', 'body', 'hard', box([0.455, -0.06, 0.07], [0.07, 0.72, 0.045], 0.024), lines(0.37, 0.54, 0.0085), lines(-0.8, 0.68, 0.05), lines(0.018, 0.122, 0.0085));
  // Its edge where the door closes, with the rubber all around.
  const gap = [[HX + 0.02, -0.735], [HX + 0.02, -0.13], [-0.145, 0.638], [LX + 0.012, 0.638], [LX + 0.012, -0.735]];
  put('rim', 'body', 'paint', sweep(gap, bar(0, 0.045, 0.006, 0.05, 0.007, 3), { closed: true, radius: 0.05 }));
  put('bulb', 'body', 'rubber', sweep(gap, pipe(-0.001, 0.024, 0.0095), { closed: true, radius: 0.05 }));
  add('sill', 'body', 'paint', box([0.3, -0.83, -0.005], [1.1, 0.082, 0.058], 0.022), lines(-0.82, 1.42, 0.08, [[-0.8, 0.01, 0.02]]), lines(-0.92, -0.742, 0.01), lines(-0.07, 0.06, 0.009));
  add('scuff', 'body', 'hard', box([-0.17, -0.745, 0.055], [0.43, 0.006, 0.04], 0.0045), lines(-0.61, 0.27, 0.05, [[-0.6, 0.0025, 0.006], [0.26, 0.0025, 0.006]]), lines(-0.754, -0.736, 0.0025), lines(0.012, 0.098, 0.012, [[0.015, 0.0025, 0.004], [0.095, 0.0025, 0.004]]));
  // What the door hangs on, down to the floor.
  add('kick', 'body', 'hard', box([-0.86, -0.42, 0.03], [0.1, 0.36, 0.055], 0.02), lines(-0.98, -0.745, 0.014), lines(-0.8, -0.04, 0.05, [[-0.06, 0.008, 0.02]]), lines(-0.035, 0.095, 0.009));
  // ---------- Inside ----------
  const wavy = (x, z) => 0.004 * Math.sin(x * 21 + 1.3 * Math.sin(z * 17)) + 0.003 * Math.sin(z * 31 + x * 9);
  put('floor', 'body', 'carpet', sheet((u, v) => { const [x, z] = [mix(-1.12, 1.3, u), mix(0.07, 1.42, v)]; const up = 0.34 * ease((-x - 0.72) / 0.4) ** 1.2 + 0.03 * ease((0.13 - z) / 0.05); return [x, CAR.floor + up + wavy(x, z), z]; }, 90, 50, { flip: true }));
  const cushion = (() => {
    const c = [-0.12, -0.565, 0.445];
    const flat = or(0.05, box(c, [0.27, 0.075, 0.2], 0.05), box([c[0] - 0.005, c[1] + 0.022, c[2] - 0.215], [0.24, 0.075, 0.045], 0.042), box([c[0] - 0.005, c[1] + 0.022, c[2] + 0.215], [0.24, 0.075, 0.045], 0.042));
    // Pressed in by who sits on it.
    return turned((x, y, z) => flat(x, y, z) + 0.018 * Math.exp(-(((x - 0.02) / 0.17) ** 2) - ((z - c[2]) / 0.17) ** 2) * ease((y - c[1]) / 0.05) - 0.0022 * Math.sin((x + 0.02) * 72) ** 2 * ease((y - c[1]) / 0.05) * ease((0.16 - Math.abs(z - c[2])) / 0.03), c, [0, 0, -9]);
  })();
  add('cushion', 'body', 'cloth', cushion, lines(-0.45, 0.2, 0.011), lines(-0.7, -0.42, 0.013), lines(0.16, 0.73, 0.012));
  const rear = turned(or(0.05, box([0.27, -0.1, 0.445], [0.055, 0.36, 0.19], 0.05), box([0.24, -0.12, 0.25], [0.07, 0.3, 0.045], 0.042), box([0.24, -0.12, 0.64], [0.07, 0.3, 0.045], 0.042), box([0.28, 0.36, 0.445], [0.045, 0.09, 0.12], 0.04)), [0.27, -0.45, 0.445], [0, 0, -17]);
  add('backrest', 'body', 'cloth', rear, lines(0.04, 0.66, 0.016), lines(-0.54, 0.5, 0.018), lines(0.18, 0.72, 0.016));
  const board = or(0.03, along(round([[0.09, -0.07], [1.42, -0.07], [1.42, -0.22], [0.09, -0.22]], 0.045), -1.05, -0.585, 0.045), along(round([[0.11, -0.2], [1.42, -0.2], [1.42, -0.44], [0.11, -0.44]], 0.03), -1.05, -0.66, 0.05));
  add('dash', 'body', 'soft', board, lines(-1.08, -0.56, 0.015), lines(-0.5, 0.0, 0.0135), lines(0.02, 1.5, 0.06, [[0.05, 0.01, 0.05]]));
  // What is only there so that the light inside is right, and nobody sees the sky through the car.
  put('roof', 'body', 'liner', sheet((u, v) => [mix(-0.2, 2.1, u), 0.705 + 0.05 * Math.sin(Math.PI * v), mix(0.04, 1.44, v)], 24, 12), seat);
  put('far', 'body', 'hard', sheet((u, v) => [mix(-1.05, 2.1, u), mix(-0.8, -0.01, v), 1.45], 24, 8), seat);
  put('farPost', 'body', 'hard', sheet((u, v) => [mix(0.36, 0.5, u), mix(-0.02, 0.72, v), 1.45], 2, 8), seat);
  put('farRail', 'body', 'hard', sheet((u, v) => [mix(-0.2, 2.1, u), mix(0.595, 0.73, v), 1.45], 20, 2), seat);
  put('end', 'body', 'hard', sheet((u, v) => [2.1, mix(-0.8, 0.05, v), mix(1.45, 0.02, u)], 12, 8), seat);
  put('wall', 'body', 'carpet', sheet((u, v) => [-1.12, mix(-0.45, -0.02, v), mix(0.02, 1.45, u)], 12, 6), seat);
  put('bench', 'body', 'cloth', sheet((u, v) => { const k = v * 2; return k < 1 ? [mix(1.05, 1.55, k), -0.45, mix(0.08, 1.4, 1 - u)] : [mix(1.55, 1.75, k - 1), mix(-0.45, 0.15, k - 1), mix(0.08, 1.4, 1 - u)]; }, 16, 12), seat);

  // ---------- Its outside ----------
  // The mirror shows all of this but the front.
  const seen = (f, n) => (name, ...more) => { const last = more[n - 1] ?? {}; more[n - 1] = { ...last, from: [0.25, 0.1, 0.72], mirrored: name !== 'fender' }; f(name, ...more); };
  outside(seen(put, 4), seen(add, 7));
  return all;
}

// The housing, its arm and the glass. The glass looks to the back of the car, and up to the eyes, because they are higher. It is rounded a little, as
// most of them are, so it shows more.
function mirrorParts(at) {
  const all = [];
  // How something is turned that looks along a direction, given by two angles, and stays level. In its own space it looks along x, y is up, and z goes into the car.
  const facing = (side, up) => {
    const [cs, ss, cu, su] = [side, up].flatMap((v) => [Math.cos((v * Math.PI) / 180), Math.sin((v * Math.PI) / 180)]);
    const [n, h, w] = [[cs * cu, su, ss * cu], [-cs * su, cu, -ss * su], [-ss, 0, cs]];
    return { to: ([x, y, z]) => [0, 1, 2].map((i) => n[i] * x + h[i] * y + w[i] * z), back: ([x, y, z]) => [n, h, w].map((v) => v[0] * x + v[1] * y + v[2] * z), n, h, w };
  };
  const own = facing(34, 9);
  const [wide, high] = [0.137, 0.088];
  // Once around, as a rounded square: how far its edge is from the middle at an angle.
  const { square } = CAR.mirror;
  const around = (a) => 1 / (Math.abs(Math.cos(a)) ** square + Math.abs(Math.sin(a)) ** square) ** (1 / square);
  // Two pieces: a black frame around the glass, and behind a narrow gap the shell in the colour of the car. For a way over each of them: how much smaller
  // than the opening it is, how far in front, and how much of its size is left.
  const [thick, front, deep] = [0.0142, 0.0045, 0.112];
  const quarter = (k) => [Math.sin((k * Math.PI) / 2), Math.cos((k * Math.PI) / 2)];
  const well = (v) => [-thick, mix(-0.034, front - 0.0026, v), 1];
  const frame = (v) => {
    if (v < 0.2) { const [s, c] = quarter(v / 0.2); return [-thick + 0.0026 * (1 - c), front - 0.0026 * (1 - s), 1]; }
    if (v < 0.4) return [mix(-thick + 0.0026, -0.0088, (v - 0.2) / 0.2), front, 1];
    if (v < 0.84) { const [s, c] = quarter((v - 0.4) / 0.44); return [-0.0088 * (1 - s), front - 0.0125 * (1 - c), 1]; }
    const k = (v - 0.84) / 0.16;
    return [-0.0035 * k ** 2, front - 0.0125 - 0.0035 * k ** 0.5, 1];
  };
  const shell = (v) => {
    if (v < 0.06) { const [s, c] = quarter(v / 0.06); return [-0.0045 + 0.004 * s, -0.0095 - 0.0016 * (1 - c) - 0.0012, 1]; }
    const k = ((v - 0.06) / 0.94) * Math.PI * 0.5;
    return [-0.0005, -0.0123 - deep * Math.sin(k) ** 0.95, Math.max(0, Math.cos(k)) ** 0.42];
  };
  const over = (way) => (u, v) => { const [g, x, k] = way(v); const q = u * 2 * Math.PI; return own.to([x, Math.sin(q) * around(q) * (high + g) * k, Math.cos(q) * around(q) * (wide + g) * k]).map((p, i) => p + at[i]); };
  all.push({ name: 'housing', group: 'door', look: 'housing', mesh: () => facingAway(sheet(over(frame), 128, 48), at, 1) });
  all.push({ name: 'well', group: 'door', look: 'felt', mesh: () => facingAway(sheet(over(well), 128, 6), at, -1) });
  all.push({ name: 'cap', group: 'door', look: 'paint', mesh: () => facingAway(sheet(over(shell), 96, 48), at, 1) });
  // The arm to the door.
  const arm = or(0.03, tube([at[0] - 0.06, at[1] - 0.05, at[2] + 0.05], [at[0] - 0.17, at[1] - 0.06, -0.035], 0.03, 0.034), box([at[0] - 0.2, -0.055, -0.035], [0.085, 0.036, 0.016], 0.014));
  all.push({ name: 'arm', group: 'door', look: 'housing', sdf: arm, mesh: () => surface(arm, lines(-0.5, -0.2, 0.007), lines(-0.1, 0.0, 0.006), lines(-0.17, -0.01, 0.006)) });
  // The glass is turned a little more than its housing, as somebody has set it.
  const glass = facing(34.2, 13.2);
  const [rw, rh] = [wide - thick - 0.0008, high - thick - 0.0008];
  const R = CAR.mirror.round;
  const spot = own.to([-0.007, 0, 0]).map((q, i) => q + at[i]);
  const mesh = sheet((u, v) => {
    const a = u * 2 * Math.PI;
    const k = v * around(a);
    const [y, z] = [Math.sin(a) * k * rh, Math.cos(a) * k * rw];
    return glass.to([Math.sqrt(R * R - y * y - z * z) - R, y, z]).map((q, i) => q + spot[i]);
  }, 128, 16);
  const middle = glass.to([-R, 0, 0]).map((q, i) => q + spot[i]); // of the ball
  for (let i = 0; i < mesh.nor.length; i += 3) mesh.nor.set([0, 1, 2].map((k) => (mesh.pos[i + k] - middle[k]) / R), i);
  all.push({ name: 'mirror', group: 'door', look: 'glass', mesh: () => mesh, ball: { middle, round: R, at: spot, normal: glass.n, wide: glass.w, high: glass.h, half: [rw, rh] } });
  return all;
}

// Turns a surface with one side so that it looks at a point (way 1), or away from it (way -1).
function looking(m, point, way) {
  let s = 0;
  for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k += 1) s += m.nor[i + k] * (point[k] - m.pos[i + k]);
  if (s * way < 0) for (let i = 0; i < m.nor.length; i += 1) m.nor[i] *= -1;
  return m;
}
// Turns the normals of a part around the mirror: away from its middle (way 1), or to it (way -1). They all turn the same way along a sheet, so the
// ones in its last third say it for all of them.
function facingAway(m, at, way) {
  const { pos, nor } = m;
  const n = pos.length / 3;
  let s = 0;
  for (let i = Math.floor(n * 0.62); i < Math.floor(n * 0.8); i += 1) s += [0, 1, 2].reduce((q, k) => q + nor[i * 3 + k] * (pos[i * 3 + k] - at[k]), 0);
  if (s * way < 0) for (let i = 0; i < nor.length; i += 1) nor[i] *= -1;
  return facingOut(m);
}

// The side of the car behind the door and in front of it: paint, dark windows, handles and a wheel.
function outside(put, add) {
  // How far it reaches out at a height, and that it goes in again towards both ends.
  const side = (x, y) => {
    const v = clamp((y + 0.86) / 0.86);
    const belly = 0.075 * Math.sin(Math.PI * Math.min(1, v * 0.94 + 0.05)) ** 0.55 * (y < 0 ? 1 : 0);
    const line = 0.012 * Math.exp(-(((y + 0.115) / 0.02) ** 2)) + 0.012 * ease((-0.115 - y) / 0.03) * 0; // an edge below the windows
    const arch = 0.03 * Math.exp(-((Math.hypot(x - 1.86, y + 0.93) - 0.42) ** 2) / 0.004) * ease((1.02 - Math.abs(y + 0.93)) / 0.2);
    const ends = 0.09 * Math.max(0, (x - 1.2) / 1.4) ** 2 + 0.1 * Math.max(0, (-x - 0.9) / 1.2) ** 2;
    const top = 0.03 * ease((y + 0.075) / 0.063) ** 1.6; // and at the window
    return -0.048 - belly - line - arch + ends + top;
  };
  const skin = (name, group, x0, x1, nu) => put(name, group, 'paint', sheet((u, v) => { const [x, y] = [mix(x0, x1, u), mix(-0.86, -0.012, v)]; const edge = Math.min(u, 1 - u) * (x1 - x0); return [x, y, side(x, y) + 0.012 * (1 - ease(edge / 0.012)) + 0.03 * ease((y + 0.03) / 0.02)]; }, nu, 60));
  skin('doorSkin', 'door', CAR.hinge[0] + 0.004, CAR.latch - 0.004, 60);
  skin('backDoor', 'body', CAR.latch + 0.008, 1.4, 60);
  // Behind that with an arch for the wheel.
  put('flank', 'body', 'paint', sheet((u, v) => { const x = mix(1.408, 2.75, u); const low = Math.max(-0.86, -0.93 + Math.sqrt(Math.max(0, 0.39 ** 2 - (x - 1.86) ** 2))); const y = mix(low, -0.012, v); return [x, y, side(x, y) + 0.03 * ease((y + 0.03) / 0.02)]; }, 90, 50));
  // The dark gap behind the door, and the handles.
  put('gaps', 'body', 'black', sheet((u, v) => [mix(CAR.latch + 0.004, 1.5, u), mix(-0.84, -0.03, v), -0.012], 6, 4));
  for (const [name, group, x] of [['handleA', 'door', 0.235], ['handleB', 'body', 1.26]]) {
    const z = side(x, -0.165);
    const f = or(0.014, box([x, -0.165, z - 0.019], [0.092, 0.0125, 0.0075], 0.0074), box([x, -0.165, z - 0.004], [0.074, 0.008, 0.014], 0.007));
    add(name, group, 'paint', f, lines(x - 0.1, x + 0.1, 0.005), lines(-0.183, -0.147, 0.0022), lines(z - 0.031, z + 0.012, 0.0022));
  }
  put('fender', 'body', 'paint', sheet((u, v) => { const x = mix(-2.0, CAR.hinge[0] - 0.006, u); const low = Math.max(-0.86, -0.93 + Math.sqrt(Math.max(0, 0.39 ** 2 - (x + 1.3) ** 2))); const y = mix(low, -0.06 - 0.12 * ease((-x - 1.1) / 0.9), v); return [x, y, side(x, y)]; }, 70, 30));
  // Dark windows behind the door, and the roof.
  put('backWindow', 'body', 'glass', sheet((u, v) => [mix(0.52, 1.36, u), mix(-0.004, 0.585, v), -0.022 + 0.01 * v], 12, 8));
  put('lastWindow', 'body', 'glass', sheet((u, v) => [mix(1.46, 2.2 - 0.25 * v, u), mix(-0.004, 0.585, v), -0.018 + 0.03 * u + 0.01 * v], 12, 8));
  put('posts', 'body', 'black', sheet((u, v) => [mix(0.36, 2.5 - 0.3 * v, u), mix(-0.02, 0.635, v), -0.004 + 0.03 * Math.max(0, u - 0.6)], 24, 6));
  put('edge', 'body', 'paint', sheet((u, v) => { const a = v * Math.PI * 0.5; return [mix(-0.2, 2.3, u), 0.635 + 0.075 * Math.sin(a), -0.035 + 0.12 * (1 - Math.cos(a)) + 0.02 * u]; }, 20, 10));
}
