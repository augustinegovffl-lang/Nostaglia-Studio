// A low canvas shoe with a rubber sole and a rubber toe, as it is seen by the one who wears it: from above, below the hem of a pair of jeans. The sole closes
// up to the cloth all around, two bands with holes lie to the left and the right of the tongue, and a lace goes to and fro between them and ends in a bow.
// How a shoe stands, rolls and bends at the ball of the foot is in encounter/body.js.
//
// The middle is below the ankle, on the ground, and the toe points along -z.
import * as THREE from 'three';
import { BALL, footing, HEEL, TOE } from '../encounter/body.js';
import { clamp, ease, mix } from '../encounter/walk.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const LONG = HEEL + TOE;
const SOLE = 0.0285;
const ROWS = 112; // from the heel to the toe
const COLS = 88; // from the outer side over the foot to the inner side
export const THROAT = [0.4, 0.735]; // where the tongue is seen, in parts of the length
export const CAP = 0.805; // where the rubber toe begins

const half = (s) => (0.034 + 0.016 * ease((s - 0.3) / 0.38) - 0.006 * ease((s - 0.75) / 0.25)) * Math.sqrt(Math.max(0, 1 - ((s - 0.5) / 0.5) ** 6)); // half the width of the sole
const bend = (s) => -0.006 * Math.sin(Math.PI * s); // a right shoe is a little curved
const rise = (z) => 0.012 * ease((-z - BALL) / (TOE - BALL)) ** 1.4; // the toe looks up a little
const TALL = [[0, 0.076], [0.04, 0.088], [0.14, 0.096], [0.28, 0.096], [0.36, 0.086], [0.46, 0.069], [0.56, 0.0565], [0.66, 0.0475], [0.76, 0.041], [0.86, 0.036], [0.93, 0.0275], [0.975, 0.0165], [1, 0.004]];
const tall = (s) => { const k = Math.max(1, TALL.findIndex(([at]) => s <= at)); const [[a, x], [b, y]] = [TALL[k - 1], TALL[k]]; return mix(x, y, ease((s - a) / (b - a)) * 0.5 + 0.5 * clamp((s - a) / (b - a))); };
const gap = (s) => (s > THROAT[1] ? 0 : mix(0.0168, 0.0118, clamp((s - THROAT[0]) / (THROAT[1] - THROAT[0]))) * Math.sqrt(clamp((THROAT[1] - s) / 0.03))); // half of what is open between the two bands
const bump = (k, a, b) => ease((k - a) / (b - a));

// A point of the upper part. s: from the heel to the toe, c: from the outer side (0) over the foot to the inner side (1).
function over(s, c) {
  const a = Math.PI * c;
  const z = HEEL - s * LONG;
  const wide = half(s) * 0.985;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const x = Math.sign(cos) * Math.abs(cos) ** 0.64 * wide * (1 - 0.42 * sin ** 2 * (1 - s)) + bend(s);
  return V(x, SOLE - 0.004 + rise(z) + sin ** 0.74 * tall(s), z);
}
// The whole upper part once, with what lies on it: its points, which way they look, and how far each is from the middle of the foot along the cloth.
let made = null;
function upperPart() {
  if (made) return made;
  const rows = [];
  for (let r = 0; r <= ROWS; r += 1) {
    const s = mix(0.004, 0.996, r / ROWS);
    const row = [];
    for (let k = 0; k <= COLS; k += 1) {
      const c = k / COLS;
      const p = over(s, c);
      const e = 0.004;
      const along = over(clamp(s + e, 0.002, 0.998), c).sub(over(clamp(s - e, 0.002, 0.998), c));
      const across = over(s, clamp(c + e, 0.0005, 0.9995)).sub(over(s, clamp(c - e, 0.0005, 0.9995)));
      const n = across.cross(along).normalize();
      if (n.y < 0) n.negate();
      row.push({ p, n, s, c });
    }
    let far = 0;
    row[COLS / 2].far = 0;
    for (const way of [1, -1]) { far = 0; for (let k = COLS / 2 + way; k >= 0 && k <= COLS; k += way) { far += row[k].p.distanceTo(row[k - way].p); row[k].far = -way * far; } }
    rows.push(row);
  }
  made = rows;
  return rows;
}
// far: how far from the middle, to the outer side when it is more than 0.
export const capAt = (far) => CAP + 9 * far * far;
export function layers(s, far) {
  const l = Math.abs(far);
  const g = gap(s);
  const open = s > THROAT[0] - 0.03 && s < THROAT[1];
  const band = open || (s >= THROAT[1] && s < THROAT[1] + 0.05) ? bump(l, g - 0.0008, g + 0.0008) * (1 - bump(l, g + 0.0145, g + 0.016)) * (1 - bump(s, THROAT[1] + 0.035, THROAT[1] + 0.043)) : 0;
  const tongue = open ? 1 - bump(l, g - 0.0008, g + 0.0008) : 0;
  const cap = bump(s - capAt(far), -0.003, 0.003);
  const heel = (1 - bump(s, 0.062, 0.07)) * (l < 0.2 ? 1 : 0);
  const collar = s < 0.4 ? (1 - bump(s, 0.33, 0.37)) * bump(-l, -0.03, -0.022) : 0; // where the foot goes in
  return { band, tongue, cap, heel, collar };
}
// Where a point of its picture lies: u around the foot, v from the heel to the toe. Gives s and how far it is from the middle.
export function spotOf(u, v) {
  const rows = upperPart();
  const [r, k] = [clamp(v) * ROWS, clamp(u) * COLS];
  const [i, j] = [Math.min(ROWS - 1, Math.floor(r)), Math.min(COLS - 1, Math.floor(k))];
  const at = (a, b) => rows[a][b].far;
  return { s: mix(0.004, 0.996, v), far: mix(mix(at(i, j), at(i, j + 1), k - j), mix(at(i + 1, j), at(i + 1, j + 1), k - j), r - i), high: mix(mix(rows[i][j].p.y, rows[i][j + 1].p.y, k - j), mix(rows[i + 1][j].p.y, rows[i + 1][j + 1].p.y, k - j), r - i) };
}
// A spot on the shoe: s from the heel to the toe, far from the middle, and so high above the cloth.
function on(s, far, high = 0) {
  const rows = upperPart();
  const r = clamp((s - 0.004) / 0.992) * ROWS;
  const row = rows[Math.min(ROWS, Math.round(r))];
  let k = row.findIndex((q, i) => i > 0 && q.far <= far);
  if (k < 1) k = COLS;
  const [a, b] = [row[k - 1], row[k]];
  const u = clamp((far - a.far) / Math.min(-1e-6, b.far - a.far));
  const { band } = layers(s, far);
  const n = a.n.clone().lerp(b.n, u).normalize();
  return { p: a.p.clone().lerp(b.p, u).setZ(HEEL - s * LONG).addScaledVector(n, high + 0.0016 * band), n };
}

// How far a point is from the edge of the sole, seen from above, for the grass that leans over it, see in-the-grass.js.
const EDGE = Array.from({ length: 96 }, (_, k) => {
  const a = (k / 96) * Math.PI * 2;
  const s = 0.5 - 0.5 * Math.cos(a);
  return [(a <= Math.PI ? 1 : -1) * (half(s) + 0.0028 * Math.min(1, half(s) / 0.02)) + bend(s), HEEL - s * LONG];
});
function rimAt(x, z) {
  let least = 1;
  for (let k = 0; k < EDGE.length; k += 1) {
    const [[ax, az], [bx, bz]] = [EDGE[k], EDGE[(k + 1) % EDGE.length]];
    const [dx, dz] = [bx - ax, bz - az];
    const h = clamp(((x - ax) * dx + (z - az) * dz) / Math.max(1e-9, dx * dx + dz * dz));
    least = Math.min(least, (ax + dx * h - x) ** 2 + (az + dz * h - z) ** 2);
  }
  return Math.sqrt(least);
}

const skinAt = (z) => ease(clamp((-z - BALL + 0.018) / 0.036));
function geometryOf({ position, color, uv, index }, right) {
  const g = new THREE.BufferGeometry();
  const n = position.length / 3;
  const [skin, weight, rim] = [new Uint16Array(n * 4), new Float32Array(n * 4), new Float32Array(n)];
  for (let i = 0; i < n; i += 1) {
    const w = skinAt(position[i * 3 + 2]);
    rim[i] = rimAt(position[i * 3], position[i * 3 + 2]);
    skin.set([0, 1, 0, 0], i * 4);
    weight.set([1 - w, w, 0, 0], i * 4);
    if (!right) position[i * 3] *= -1;
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('rim', new THREE.BufferAttribute(rim, 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(skin, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  if (!right) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
// inside: the rows run so that their front would be on the inside, so each triangle is turned.
function grid(rows, cols, { index = [], inside = false } = {}) {
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
    const [a, b, d, e] = [0, 1, cols + 1, cols + 2].map((k) => r * (cols + 1) + c + k);
    index.push(...(inside ? [a, d, b, b, d, e] : [a, b, d, b, e, d]));
  }
  return index;
}

function sole(tints) {
  const { rubber, dirt } = tints;
  const COUNT = 128;
  const out = { position: [], color: [], uv: [], index: [] };
  // [height, how far out, how light]. A groove runs around below the upper edge, and the last rows go in below the cloth, so there is never a gap.
  const wall = [[0, -0.006, 0.35], [0.001, 0.0005, 0.42], [0.005, 0.0026, 0.72], [0.011, 0.0031, 0.92], [0.0165, 0.0027, 1], [0.0178, 0.0016, 0.62], [0.0192, 0.0016, 0.62], [0.0205, 0.0028, 1], [0.0262, 0.0025, 1.03], [0.0282, 0.0012, 1], [0.0286, -0.0008, 0.8], [0.0278, -0.004, 0.5], [0.025, -0.012, 0.3]];
  for (const [r, [y, wide, light]] of wall.entries()) for (let k = 0; k <= COUNT; k += 1) {
    const a = (k / COUNT) * Math.PI * 2;
    const s = 0.5 - 0.5 * Math.cos(a);
    const side = a <= Math.PI ? 1 : -1;
    const round = Math.min(1, half(s) / 0.02);
    const z = HEEL - s * LONG - (s > 0.5 ? 1 : -1) * wide * (1 - round * 0.75);
    const front = ease((s - 0.86) / 0.1); // the front is a little higher, for the toes
    out.position.push(side * (half(s) + wide * round) + bend(s), y * (1 + 0.22 * front * (r > 4 ? 1 : 0)) + rise(z), z);
    const t = rubber.clone().lerp(dirt, 0.42 * (1 - clamp(y / 0.02)) + 0.07).multiplyScalar(light);
    out.color.push(t.r, t.g, t.b);
    out.uv.push(k / COUNT, r / (wall.length - 1));
  }
  grid(wall.length - 1, COUNT, { index: out.index });
  return out;
}
// painted: it has a picture of its own, so nothing is added to that.
function upper(tints, painted) {
  const out = { position: [], color: [], uv: [], index: grid(ROWS, COLS, { inside: true }) };
  for (const [r, row] of upperPart().entries()) for (const [k, { p, n, s, far }] of row.entries()) {
    const { band, tongue, cap, heel, collar } = layers(s, far);
    const at = p.clone().addScaledVector(n, 0.0015 * band - 0.0009 * tongue + 0.0014 * cap + 0.0008 * heel - 0.004 * collar);
    out.position.push(at.x, at.y, at.z);
    const t = painted ? { r: 1, g: 1, b: 1 } : tintAt(tints, s, far, p.y);
    out.color.push(t.r, t.g, t.b);
    out.uv.push(k / COLS, r / ROWS);
  }
  return out;
}
// The plain colour of a spot, with its seams and its dark edges.
export function tintAt({ canvas, rubber, dirt }, s, far, high) {
  const { band, tongue, cap, collar } = layers(s, far);
  const low = 1 - bump(high, SOLE - 0.002, SOLE + 0.006); // it gets darker where cloth and rubber meet
  const g = gap(s);
  const l = Math.abs(far);
  const line = (x, wide = 0.0007) => Math.exp(-(((l - x) / wide) ** 2));
  const seam = band ? line(g + 0.0025) + line(g + 0.0128) : 0;
  const t = canvas.clone().multiplyScalar(1 + 0.16 * band + 0.2 * tongue + 0.12 * seam);
  if (tongue) t.multiplyScalar(1 - 0.45 * bump(l, g - 0.004, g - 0.0005)); // below the edge of the band
  t.lerp(rubber.clone().lerp(dirt, 0.05), cap);
  t.multiplyScalar(1 - 0.5 * Math.exp(-(((s - capAt(far)) / 0.0035) ** 2)) * (1 - 0.3 * cap));
  return t.multiplyScalar((1 - 0.55 * low) * (1 - 0.8 * collar));
}
// A flat ribbon along some points: { p, n } with n looking away from the shoe.
function ribbon(out, points, tint, { wide = 0.0033, thick = 0.0011, steps = 22, round = 8 } = {}) {
  const [line, up] = [0, 1].map((k) => new THREE.CatmullRomCurve3(points.map((q) => (k ? q.n : q.p)), false, 'centripetal'));
  const first = out.position.length / 3;
  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps;
    const [p, n, along] = [line.getPoint(u), up.getPoint(u).normalize(), line.getTangent(u)];
    const across = V().crossVectors(along, n).normalize();
    for (let k = 0; k <= round; k += 1) {
      const a = (k / round) * Math.PI * 2;
      const q = p.clone().addScaledVector(across, Math.cos(a) * wide).addScaledVector(n, Math.sin(a) * thick);
      out.position.push(q.x, q.y, q.z);
      const light = 0.72 + 0.28 * clamp(Math.sin(a) + 0.35) - 0.1 * Math.abs(Math.cos(a));
      out.color.push(tint.r * light, tint.g * light, tint.b * light);
      out.uv.push(u * 9, k / round);
    }
  }
  for (let i = 0; i < steps; i += 1) for (let k = 0; k < round; k += 1) { const a = first + i * (round + 1) + k; out.index.push(a, a + 1, a + round + 1, a + 1, a + round + 2, a + round + 1); }
}
function laces(tints) {
  const { lace, metal } = tints;
  const out = { position: [], color: [], uv: [], index: [] };
  const holes = [0.437, 0.491, 0.545, 0.599, 0.653, 0.705];
  const hole = (i, side) => [holes[i], side * (gap(holes[i]) + 0.0068)];
  // rings of metal around the holes
  for (const i of holes.keys()) for (const side of [1, -1]) {
    const [s, far] = hole(i, side);
    const ring = Array.from({ length: 9 }, (_, k) => { const a = (k / 8) * Math.PI * 2; return on(s + (Math.sin(a) * 0.0027) / LONG, far + Math.cos(a) * 0.0027, 0.0004); });
    ribbon(out, ring, metal, { wide: 0.0008, thick: 0.0006, steps: 14, round: 5 });
  }
  const run = (from, to, high, tint = lace) => {
    const pts = [0, 0.14, 0.32, 0.5, 0.68, 0.86, 1].map((u) => on(mix(from[0], to[0], u), mix(from[1], to[1], u), [-0.0012, 0.001, high, high + 0.0006, high, 0.001, -0.0012][Math.round(u * 6)]));
    ribbon(out, pts, tint);
  };
  run(hole(5, 1), hole(5, -1), 0.0022);
  for (let i = 5; i > 0; i -= 1) { run(hole(i, -1), hole(i - 1, 1), 0.0022, lace.clone().multiplyScalar(0.95)); run(hole(i, 1), hole(i - 1, -1), 0.0042); }
  // the bow: a knot, two loops that hang to the sides, and two ends
  const knot = holes[0] + 0.012;
  for (const side of [1, -1]) {
    const loop = [[0, 0.001], [0.012, -0.012], [0.027, -0.006], [0.036, 0.026], [0.031, 0.05], [0.019, 0.034], [0.007, 0.01], [0, 0.002]].map(([far, s], i) => on(knot + s, side * far, [0.0058, 0.0078, 0.0068, 0.0034, 0.0026, 0.0042, 0.0062, 0.0058][i]));
    ribbon(out, loop, lace, { steps: 40, wide: 0.003 });
    ribbon(out, [[0, 0.002], [0.01, 0.03], [0.021, 0.07], [0.025, 0.115], [0.031, 0.15]].map(([far, s], i) => on(knot + s, side * far * (side > 0 ? 1 : 0.8), [0.006, 0.0058, 0.0042, 0.0032, 0.0026][i])), lace.clone().multiplyScalar(0.97), { steps: 26, wide: 0.0029 });
  }
  ribbon(out, [-0.0048, -0.002, 0.002, 0.0048].map((far, i) => on(knot + 0.004, far, i % 3 ? 0.0096 : 0.0066)), lace, { steps: 10, wide: 0.0046, thick: 0.0022 });
  return out;
}
// The ankle in its sock, up into the trousers.
function sock(tint) {
  const out = { position: [], color: [], uv: [], index: grid(10, 24, { inside: true }) };
  for (let r = 0; r <= 10; r += 1) for (let k = 0; k <= 24; k += 1) {
    const a = (k / 24) * Math.PI * 2;
    const wide = mix(0.041, 0.037, r / 10);
    out.position.push(Math.cos(a) * wide, mix(0.075, 0.19, r / 10), Math.sin(a) * wide * 1.12 - 0.004);
    out.color.push(tint.r, tint.g, tint.b);
    out.uv.push(k / 24, r / 10);
  }
  return out;
}

// material: { cloth, rubber, lace }. Gives the shoe as the rest of the body needs it, and its parts by name.
export function shoe(right, { canvas, rubber, lace, dirt = '#8a5a3c', sock: grey = '#23262e', metal = '#8d9096' }, material) {
  const tints = Object.fromEntries(Object.entries({ canvas, rubber, lace, dirt, metal }).map(([k, c]) => [k, new THREE.Color(c)]));
  const parts = { sole: [sole(tints), material.rubber], upper: [upper(tints, !!material.cloth.map), material.cloth], laces: [laces(tints), material.lace], sock: [sock(new THREE.Color(grey)), material.lace] };
  const bones = [new THREE.Bone(), new THREE.Bone()];
  for (const b of bones) b.matrixAutoUpdate = false;
  const group = new THREE.Group();
  group.add(...bones);
  const skeleton = new THREE.Skeleton(bones, [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, 0, BALL)]);
  const meshes = Object.fromEntries(Object.entries(parts).map(([name, [shape, its]]) => {
    const m = new THREE.SkinnedMesh(geometryOf(shape, right), its);
    m.name = name;
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    group.add(m);
    m.bind(skeleton, new THREE.Matrix4());
    return [name, m];
  }));
  return { object: group, meshes, set: footing(bones) };
}
