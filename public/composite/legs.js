// What somebody carries goes around their own legs and not through them, wherever these are: kneeling, walking, or while the body turns and the feet
// come after it. Everything is seen from above here, and only in numbers: how far to the side something has to go, so that both legs are beside it.
import { RAD } from './moves.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const soft = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
// How thick a leg is with its trousers, for somebody of the usual size: at the hip, at the knee, right below it, and at the ankle. And how much air stays between.
const [HIP, KNEE, SHIN, ANKLE, AIR] = [0.082, 0.062, 0.06, 0.062, 0.006];
// From how far away it makes room: before and behind the leg, and above and below it, in metres.
const [NEAR, OVER] = [0.25, 0.24];
const MANY = 12;

// Where the side of a rectangle that looks at the middle of the body is, seen from its own middle, a metres further ahead than that. long: where its long side
// points, [to the outside, ahead]. half: half of its long and of its short side.
function innerSide([s, f], [x, z], a) {
  let inner = -Infinity;
  for (const [u, v, most] of [[s, f, x], [-f, s, z]]) if (Math.abs(u) > 1e-6) inner = Math.max(inner, Math.min((-most - a * v) / u, (most - a * v) / u));
  return inner;
}

// legs: { right: { top, joint, end }, left }, each with x, y and z. at: where the hand has it, right above its middle. facing: how it is turned, in degrees.
// half: half of its long and of its short side. from, to: the heights of its foot and of its top. body: { turn, size }. out: 1 for the right hand, -1 for the left.
export function besideLegs(legs, { at, facing, half, from, to, turn, size, out }) {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const long = [out * Math.cos(facing * RAD + turn), Math.sin(facing * RAD + turn)];
  const deep = Math.abs(long[1]) * half[0] + Math.abs(long[0]) * half[1];
  let most = 0;
  for (const { top, joint, end } of [legs.right, legs.left]) for (const [a, b, r0, r1] of [[top, joint, HIP, KNEE], [joint, end, SHIN, ANKLE]]) for (let i = 0; i <= MANY; i += 1) {
    const k = i / MANY;
    const r = (r0 + (r1 - r0) * k) * size + AIR;
    const [x, y, z] = ['x', 'y', 'z'].map((n) => a[n] + (b[n] - a[n]) * k);
    const aside = ((x - at.x) * cos + (z - at.z) * sin) * out;
    const ahead = (x - at.x) * sin - (z - at.z) * cos;
    const close = (1 - soft((Math.abs(ahead) - deep - r) / NEAR)) * (1 - soft((Math.max(from - y, y - to) - r) / OVER));
    if (!close) continue;
    // The leg is round: its border is as far as it reaches there around every point of the rectangle.
    const near = clamp(ahead, -deep - r, deep + r);
    let border = Infinity;
    for (let j = -8; j <= 8; j += 1) {
      const by = clamp(near + (j / 8) * r, -deep, deep);
      if (Math.abs(near - by) <= r + 1e-9) border = Math.min(border, innerSide(long, half, by) - Math.sqrt(Math.max(0, r * r - (near - by) ** 2)));
    }
    most = Math.max(most, (aside - border) * close);
  }
  return most;
}
