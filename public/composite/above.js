// The ground as somebody sees it who looks down at their feet. A painting that looks ahead shows every blade of grass from the side, so there is nothing in
// it that could lie right below the viewer. A further painting of the same place, see nearer.js, that was painted looking down has it: grass from above, and
// the earth of a path. A square is cut out of each, and it lies wherever else the viewer looks down in this place, in small parts, each from somewhere else.
// Everything here works on the bytes of a picture, so it can be tried without drawing.
import { linear } from './light.js';
import { clamp, RAD } from './moves.js';
import { lensOf, turnOf } from './nearer.js';
import { differences } from './surroundings.js';

export const FINE = 1024; // points of a side of such a square, at most
export const STEEP = -40; // degrees: who looks down at least so far sees the ground from above
const SIZES = [1.5, 1.25, 1, 0.8, 0.62]; // metres
const RIM = 0.03; // so much at the edges of a picture isn't used

// A spot of the ground, to the right and ahead in metres, in a picture that was painted from n: [x, y] from 0 to 1, or null when it lies behind.
export function groundAt(n, eye) {
  const [turn, lens] = [turnOf(n), lensOf(n)];
  const from = [n.x ?? 0, eye + (n.y ?? 0), -(n.z ?? 0)];
  return (side, far) => {
    const d = [side - from[0], -from[1], -far - from[2]];
    const [r, u, f] = [0, 3, 6].map((i) => turn[i] * d[0] + turn[i + 1] * d[1] + turn[i + 2] * d[2]);
    return f > -0.05 ? null : [0.5 - (0.5 * r * lens[0]) / f, 0.5 + (0.5 * u * lens[1]) / f];
  };
}
// The best square of one kind of ground: as large as there is one, and as near as possible to right below the eyes. moves: from 0 to 255, how much the wind
// moves each point, see leavesOf in wind.js. That is also what tells grass from earth.
function squareIn(n, eye, moves, grass) {
  const at = groundAt(n, eye);
  const [s, c] = [Math.sin((n.yaw ?? 0) * RAD), Math.cos((n.yaw ?? 0) * RAD)];
  const high = eye + (n.y ?? 0);
  let best = null;
  for (const size of SIZES) for (let ahead = -0.6; ahead <= 2.4; ahead += 0.1) for (let across = -1; across <= 1.001; across += 0.1) {
    const middle = Math.hypot(ahead, across);
    const cost = Math.atan(middle / high) + 0.9 * Math.log(SIZES[0] / size);
    if (best && cost >= best.cost) continue;
    const spot = (u, v) => { const [x, y] = [across + u * size, ahead + v * size]; return [(n.x ?? 0) + x * c + y * s, (n.z ?? 0) + y * c - x * s]; };
    let pure = 0;
    let whole = true;
    for (let j = 0; j <= 6 && whole; j += 1) for (let i = 0; i <= 6; i += 1) {
      const p = at(...spot(i / 6 - 0.5, j / 6 - 0.5));
      if (!p || Math.min(p[0], 1 - p[0], p[1], 1 - p[1]) < RIM) { whole = false; break; }
      const much = moves.data[Math.floor(p[1] * moves.height) * moves.width + Math.floor(p[0] * moves.width)];
      pure += (grass ? much > 60 : much < 10) / 49;
    }
    if (whole && pure > 0.95) best = { cost, size, spot };
  }
  return best;
}
// picture: { data, width, height } with four bytes for each point. n: from where it was painted, eye: how high the eyes of the viewer are.
// Gives { grass, data, points, metres, grains, hue } like pieceOf in surroundings.js, or null when it doesn't show enough of this kind of ground from above.
// A painting with above: false is only there for its own spot: the ground at the feet stays the one that the others give, all through a film.
export function squareOf(picture, n, eye, moves, grass, reach) {
  if ((n.pitch ?? 0) > STEEP || n.above === false) return null;
  const square = squareIn(n, eye, moves, grass);
  if (!square) return null;
  const at = groundAt(n, eye);
  const { data, width, height } = picture;
  const grains = Math.hypot(eye + (n.y ?? 0), 0.4) / ((lensOf(n)[1] * height) / 2);
  const points = Math.min(FINE, Math.max(128, Math.round(square.size / grains / 64) * 64));
  const light = Float32Array.from({ length: 256 }, (_, i) => linear(i / 255));
  const all = new Float32Array(points * points * 3);
  const sum = [0, 0, 0];
  for (let j = 0; j < points; j += 1) for (let i = 0; i < points; i += 1) {
    const p = at(...square.spot((i + 0.5) / points - 0.5, (j + 0.5) / points - 0.5));
    const [px, py] = [clamp(p[0] * width - 0.5, 0, width - 1.001), clamp(p[1] * height - 0.5, 0, height - 1.001)];
    const [x, y] = [Math.floor(px), Math.floor(py)];
    const [fx, fy] = [px - x, py - y];
    const q = (y * width + x) * 4;
    const to = (j * points + i) * 3;
    for (let k = 0; k < 3; k += 1) {
      const v = (light[data[q + k]] * (1 - fx) + light[data[q + 4 + k]] * fx) * (1 - fy) + (light[data[q + width * 4 + k]] * (1 - fx) + light[data[q + width * 4 + 4 + k]] * fx) * fy;
      all[to + k] = v; sum[k] += v;
    }
  }
  return { grass, data: differences(all, points, square.size, reach), points, metres: square.size, grains: Math.max(grains, square.size / points), hue: hueOf(sum) };
}
// How much greener than red a colour is. It tells grass from earth, whatever the light of the evening does to both.
export const hueOf = ([r, g]) => Math.log((g + 1e-6) / (r + 1e-6));
// Which of the squares belongs to a kind of ground of the first picture, by its colour: the one that is most like it, and none when all look too different.
export function squareFor(colour, squares) {
  const [best] = squares.filter(Boolean).map((x) => ({ x, off: Math.abs(x.hue - hueOf(colour)) })).sort((a, b) => a.off - b.off);
  return best && best.off < 0.45 ? best.x : null;
}
