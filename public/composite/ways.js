// The shortest way on foot from one place to another, around everything that stands there. Only numbers.
//
// from, to: [x, z] in metres. blocks: [{ x, z, wide, deep, room }], what stands there: its middle, how far it reaches to each side, and how much room
// somebody would like to have beside it. Nobody goes through a thing itself. Close along it one only goes when there is no better way. On the side on
// which somebody already stands closer to it, or wants to, there is only as much room as that.
// Gives { points, cost }: the first and the last point are from and to, and cost is how long it is, with what it costs to squeeze by.
export function findWay(from, to, blocks = []) {
  const cores = blocks.map(({ x, z, wide, deep }) => [x - wide, x + wide, z - deep, z + deep]);
  const wider = cores.map((c, i) => [from, to].reduce((w, p) => closer(w, c, p), [c[0] - blocks[i].room, c[1] + blocks[i].room, c[2] - blocks[i].room, c[3] + blocks[i].room]));
  const free = (a, b) => !cores.some((c) => within(a, b, c) > 0);
  const straight = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (free(from, to) && !wider.some((w) => within(from, to, w) > 0)) return { points: [from, to], cost: straight };
  const corners = wider.flatMap(([a, b, c, d]) => [[a, c], [a, d], [b, c], [b, d]]).filter((p) => !cores.some((c) => inside(p, c)));
  const spots = [from, to, ...corners];
  const [long, before, left] = [spots.map((_, i) => (i ? Infinity : 0)), spots.map(() => -1), new Set(spots.keys())];
  while (left.size) {
    // On from the nearest one so far.
    const i = [...left].reduce((a, b) => (long[b] < long[a] ? b : a));
    if (i === 1 || long[i] === Infinity) break;
    left.delete(i);
    for (const k of left) {
      const far = Math.hypot(spots[k][0] - spots[i][0], spots[k][1] - spots[i][1]);
      if (long[i] + far >= long[k] - 1e-6 || !free(spots[i], spots[k])) continue;
      const over = long[i] + far + CLOSE * wider.reduce((sum, w) => sum + within(spots[i], spots[k], w) * far, 0);
      if (over < long[k] - 1e-6) { long[k] = over; before[k] = i; }
    }
  }
  if (long[1] === Infinity) return { points: [from, to], cost: straight + 100 }; // there is none, so straight through is better than not at all
  const way = [];
  for (let i = 1; i >= 0; i = before[i]) way.unshift(spots[i]);
  // Nobody takes two corners within half a metre: one of them is left out, when what is lost by it is only a little room.
  const costs = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]) * (1 + CLOSE * wider.reduce((sum, w) => sum + within(a, b, w), 0));
  for (let i = 1; i < way.length - 1; ) {
    const [a, p, b] = way.slice(i - 1, i + 2);
    const near = Math.min(Math.hypot(p[0] - a[0], p[1] - a[1]), Math.hypot(b[0] - p[0], b[1] - p[1]));
    if (near < 0.5 && free(a, b) && costs(a, b) - costs(a, p) - costs(p, b) < 0.8) way.splice(i, 1); else i += 1;
  }
  return { points: way, cost: long[1] };
}
const EDGE = 0.004;
const CLOSE = 4; // a metre right beside something counts as five
const inside = ([x, z], [a, b, c, d]) => x > a + EDGE && x < b - EDGE && z > c + EDGE && z < d - EDGE;
// The room around a thing (core), but on the side of somebody at this point only up to them.
function closer(wide, core, p) {
  if (!inside(p, wide)) return wide;
  const sides = [[0, core[0] - p[0], p[0]], [1, p[0] - core[1], p[0]], [2, core[2] - p[1], p[1]], [3, p[1] - core[3], p[1]]].filter(([, far]) => far >= -EDGE);
  if (!sides.length) return wide; // right inside of it
  const [side, , at] = sides.reduce((a, b) => (b[1] > a[1] ? b : a));
  return wide.map((v, i) => (i === side ? at : v));
}
// Which part of a straight line is inside of a box, from 0 to 1. Along its edge doesn't count.
export function within([ax, az], [bx, bz], [x1, x2, z1, z2]) {
  let [u, v] = [0, 1];
  for (const [p, d, low, high] of [[ax, bx - ax, x1 + EDGE, x2 - EDGE], [az, bz - az, z1 + EDGE, z2 - EDGE]]) {
    if (high <= low) return 0;
    if (Math.abs(d) < 1e-9) { if (p <= low || p >= high) return 0; continue; }
    const [a, b] = [(low - p) / d, (high - p) / d];
    u = Math.max(u, Math.min(a, b));
    v = Math.min(v, Math.max(a, b));
  }
  return Math.max(0, v - u);
}
