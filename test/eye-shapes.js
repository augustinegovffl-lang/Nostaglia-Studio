// Draws plain eyes of known shape, so that tests know exactly what the finder should find. Nobody's eyes: a white, a circle and lids, on a skin of one
// colour. Everything is in points of the picture, and every point is the middle of 16 samples.
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const chance = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// One eye. a, b: half of its width and height. lean: how it is turned, in degrees. upper, lower: how far the lids come down and up, as parts of b (0: not at
// all). iris: { x, y, r, tall } from the middle of the eye. line: how thick its outline is. rim: the same for the iris. shine: { x, y, r } in the iris.
export function drawEyes({ width, height, skin = '#e0ac7e', eyes, blur = 0, noise = 0, seed = 1, shade = 0, front = null }) {
  const sum = new Float32Array(width * height * 3);
  const base = rgb(skin);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) for (const c of [0, 1, 2]) sum[(y * width + x) * 3 + c] = base[c] * (1 - shade * (y / height));
  for (const e of eyes) {
    const [cs, sn] = [Math.cos((e.lean ?? 0) * Math.PI / 180), Math.sin((e.lean ?? 0) * Math.PI / 180)];
    const colours = Object.fromEntries(Object.entries({ white: '#f6f3ec', iris: '#5a3a20', pupil: '#14100e', lid: e.lids ?? skin, line: '#1b1412', shine: '#ffffff', ...e.colours }).map(([k, v]) => [k, rgb(v)]));
    const reach = Math.ceil(Math.max(e.a, e.b) + (e.line ?? 0) * 2 + 3);
    for (let y = Math.max(0, Math.floor(e.y - reach)); y < Math.min(height, e.y + reach); y += 1) for (let x = Math.max(0, Math.floor(e.x - reach)); x < Math.min(width, e.x + reach); x += 1) {
      const at = (y * width + x) * 3;
      const mean = [0, 0, 0];
      for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) {
        const [dx, dy] = [x + (i + 0.5) / 4 - e.x, y + (j + 0.5) / 4 - e.y];
        const what = pointOf(e, dx * cs + dy * sn, -dx * sn + dy * cs);
        for (const c of [0, 1, 2]) mean[c] += (what ? colours[what][c] * (what === 'white' ? 1 - (e.shadow ?? 0) * Math.max(0, 1 - (dy + e.b) / e.b) : 1) : sum[at + c]) / 16;
      }
      for (const c of [0, 1, 2]) sum[at + c] = mean[c];
    }
  }
  const there = new Float32Array(width * height).fill(1);
  if (front) headOf(front, eyes[0], { width, height, sum, there });
  const soft = (list, n) => { let from = list; for (let q = 0; q < blur; q += 1) for (const by of [n, width * n]) { const to = Float32Array.from(from); for (let k = by; k < from.length - by; k += 1) to[k] = (from[k - by] + 2 * from[k] + from[k + by]) / 4; from = to; } return from; };
  const from = soft(sum, 3);
  const seen = front ? soft(there, 1) : there;
  const dice = chance(seed);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let k = 0; k < width * height; k += 1) { const off = noise * (dice() + dice() - 1); for (const c of [0, 1, 2]) data[k * 4 + c] = from[k * 3 + c] + off; data[k * 4 + 3] = Math.round(255 * seen[k]); }
  return { data, width, height };
}
// In front of an eye that is seen from the side the head ends: a line goes up from its front corner, the forehead, and another one goes on ahead, the nose.
// way: 1 to the right, -1 to the left. cut: whether there is nothing at all in front of them, or a plain grey.
function headOf({ way, line, slope, nose, cut }, e, { width, height, sum, there }) {
  const colour = rgb(e.colours?.line ?? '#1b1412');
  const [cs, sn] = [Math.cos((e.lean ?? 0) * Math.PI / 180), Math.sin((e.lean ?? 0) * Math.PI / 180)];
  const corner = [e.x + way * (e.a + line / 2) * cs, e.y + way * (e.a + line / 2) * sn - 0.45 * e.b];
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const [u, v] = [way * (x + 0.5 - corner[0]), y + 0.5 - corner[1]]; // ahead of the corner, and below it
    const [up, on] = [u + v * slope, v - u * nose]; // how far beyond the line of the forehead, and below that of the nose
    const inFront = v < 0 ? up : Math.min(up, -on);
    const wide = v < 0 && on < 0 ? Math.abs(up) / Math.hypot(1, slope) : u > 0 ? Math.abs(on) / Math.hypot(1, nose) : 1e9;
    const ink = Math.min(1, Math.max(0, line / 2 - wide + 0.5));
    const k = y * width + x;
    for (const c of [0, 1, 2]) sum[k * 3 + c] += (colour[c] - sum[k * 3 + c]) * ink;
    if (inFront > line / 2) { if (cut) there[k] = Math.max(0, 1 - (inFront - line / 2)); else for (const c of [0, 1, 2]) sum[k * 3 + c] = 217; }
  }
}
// Where the lids are at a place: from the edge of the round eye at its corners to where they come to in the middle.
const lidsAt = (e, x) => {
  const k = 1 - (x / e.a) ** 2;
  const full = e.shape === 'square' ? e.b : e.b * Math.sqrt(Math.max(0, k));
  const bend = e.bend ?? 0.25;
  const [up, low] = [-e.b * (1 - 2 * (e.upper ?? 0)) - bend * e.b * (k - 1) * (e.upper ? 1 : 0), e.b * (1 - 2 * (e.lower ?? 0)) + bend * e.b * (k - 1) * (e.lower ? 1 : 0)];
  return { full, up: Math.max(-full, up), low: Math.min(full, low) };
};
function pointOf(e, x, y) {
  const line = e.line ?? 0;
  const inside = (by) => (e.shape === 'square' ? Math.max(Math.abs(x) - (e.a - e.b * 0.35), 0) ** 2 + Math.max(Math.abs(y) - e.b * 0.65, 0) ** 2 < (e.b * 0.35 + by) ** 2 : (x / (e.a + by)) ** 2 + (y / (e.b + by)) ** 2 < 1);
  if (!inside(line)) return null;
  if (!inside(0)) return 'line';
  const { up, low } = lidsAt(e, x);
  if (y < up) return y > up - line ? 'line' : 'lid';
  if (y > low) return y < low + line * 0.6 ? 'line' : 'lid';
  const { x: ix, y: iy, r, tall = 1 } = e.iris;
  const s = e.shine;
  const from = Math.hypot(x - ix, (y - iy) / tall);
  if (from < r) {
    if (s && Math.hypot(x - ix - s.x * r, y - iy - s.y * r) < s.r * r) return 'shine';
    if (e.pupil && Math.hypot(x - ix - (e.ahead ?? 0) * r, (y - iy) / tall) < e.pupil * r) return 'pupil';
    return e.rim && from > r - e.rim ? 'line' : 'iris';
  }
  return 'white';
}
// The line around what can be seen of an eye, and its iris: what the finder should find, in points of the picture.
export function truthOf(e) {
  const [cs, sn] = [Math.cos((e.lean ?? 0) * Math.PI / 180), Math.sin((e.lean ?? 0) * Math.PI / 180)];
  const put = (x, y) => [e.x + x * cs - y * sn, e.y + x * sn + y * cs];
  const open = (x, y) => { const what = pointOf(e, x, y); return what && what !== 'lid' && (what !== 'line' || (e.rim > 0 && Math.hypot(x - e.iris.x, (y - e.iris.y) / (e.iris.tall ?? 1)) < e.iris.r)); };
  const [cx, cy] = put(e.iris.x, e.iris.y);
  return { x: cx, y: cy, r: e.iris.r, tall: e.iris.r * (e.iris.tall ?? 1), open: (px, py) => { const [dx, dy] = [px - e.x, py - e.y]; return !!open(dx * cs + dy * sn, -dx * sn + dy * cs); }, reach: Math.max(e.a, e.b) };
}
// How much of two shapes is the same: 1 when the line around the found one is exactly where it should be.
export function alike(eye, pixels, truth) {
  const line = eye.edge.map(([x, y]) => [eye.x * pixels.width + x * pixels.height, eye.y * pixels.height + y * pixels.height]);
  const within = (x, y) => { let odd = false; for (let i = 0, k = line.length - 1; i < line.length; k = i, i += 1) { const [[ax, ay], [bx, by]] = [line[i], line[k]]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd; } return odd; };
  const reach = Math.max(truth.reach * 1.6, ...line.map(([x, y]) => Math.max(Math.abs(x - truth.x), Math.abs(y - truth.y))));
  const step = truth.reach / 40;
  let [both, any] = [0, 0];
  for (let y = truth.y - reach; y < truth.y + reach; y += step) for (let x = truth.x - reach; x < truth.x + reach; x += step) { const [a, b] = [within(x, y), truth.open(x, y)]; if (a && b) both += 1; if (a || b) any += 1; }
  return both / Math.max(1, any);
}
// An eye of any sort, always the same one for a number: wide or narrow, round or square, with heavy lids or none, with an outline, a pupil, a bright spot,
// on skin of any colour, soft or full of noise. click: where somebody clicks who doesn't hit the middle exactly, in points of the picture.
export function anyEye(seed) {
  const d = chance(seed * 7919 + 13);
  const pick = (...l) => l[Math.floor(d() * l.length)];
  const between = (a, b) => a + (b - a) * d();
  const a = between(14, 90);
  const b = a * between(0.45, 1.25);
  const square = d() < 0.12;
  const line = d() < 0.6 ? a * between(0.03, 0.12) : 0;
  const r = Math.min(a, b) * between(0.32, 0.72);
  const upper = d() < 0.6 ? between(0.08, 0.5) : 0;
  const lower = d() < 0.25 ? between(0.05, 0.2) : 0;
  const lean = between(-14, 14);
  const eye = {
    a, b, lean, upper, lower, line, bend: between(0, 0.5), shape: square ? 'square' : undefined, lids: d() < 0.5 ? pick('#c98f63', '#a9744d', '#d8a0a0', '#7fb069') : undefined, shadow: d() < 0.4 ? between(0, 0.25) : 0,
    iris: { r, tall: d() < 0.3 ? between(1, 1.35) : 1, x: between(-0.55, 0.55) * (a - r), y: between(-0.2, 0.45) * Math.max(0, b - r) }, pupil: d() < 0.7 ? between(0.35, 0.7) : 0, rim: d() < 0.35 ? Math.max(1, r * between(0.06, 0.14)) : 0,
    shine: d() < 0.6 ? { x: between(-0.45, 0.45), y: between(-0.55, 0), r: between(0.12, 0.3) } : null,
    colours: { white: pick('#f6f3ec', '#ffffff', '#e9e4d2', '#dfe6ee'), iris: pick('#5a3a20', '#2f6da8', '#3f7d3a', '#14100e', '#6b6f75', '#8a5a2c'), line: pick('#1b1412', '#000000', '#5b3420') },
  };
  const [width, height] = [Math.round(a * between(4, 9)), Math.round(a * between(4, 10))];
  eye.x = width * between(0.35, 0.65); eye.y = height * between(0.3, 0.6);
  const skin = pick('#e0ac7e', '#f3cfae', '#8a5a3a', '#f2d64b', '#b9c4cc', '#c7e08a');
  const scene = { width, height, skin, eyes: [eye], blur: Math.floor(between(0, 3)), noise: d() < 0.5 ? between(2, 14) : 0, seed, shade: between(0, 0.3) };
  const angle = d() * 2 * Math.PI;
  const off = 0.55 * Math.sqrt(d());
  const truth = truthOf(eye);
  const click = [truth.x + Math.cos(angle) * off * r, truth.y + Math.sin(angle) * off * r];
  // People click on what they see of it, and not on the lid.
  for (let k = 0; k < 40 && !truth.open(...click); k += 1) click[1] += r * 0.05;
  return { scene, eye, truth, click };
}
// An eye seen from the side, as in a drawing in profile, also always the same one for a number: the iris lies in the front corner, the outline of the eye cuts
// off a part of it, and lines lead away from that corner, the forehead and the nose. In front of them there is nothing, or a plain grey.
export function sideEye(seed) {
  const d = chance(seed * 6151 + 29);
  const pick = (...l) => l[Math.floor(d() * l.length)];
  const between = (a, b) => a + (b - a) * d();
  const front = d() < 0.5 ? 1 : -1; // where they look
  const a = between(12, 60);
  const b = a * between(0.5, 0.85);
  const r = b * between(0.45, 0.75);
  const line = Math.max(1.5, a * between(0.07, 0.17));
  const upper = d() < 0.7 ? between(0.05, 0.35) : 0;
  const lower = d() < 0.3 ? between(0.03, 0.12) : 0;
  const lean = -front * between(-6, 26);
  const eye = {
    a, b, lean, upper, lower, line, bend: between(0, 0.4), lids: d() < 0.4 ? pick('#c98f63', '#a9744d', '#d8a0a0') : undefined, shadow: d() < 0.4 ? between(0, 0.2) : 0,
    iris: { r, tall: between(1, 1.3), x: front * (a - r * between(0.2, 0.95)), y: between(-0.35, 0.15) * b }, pupil: d() < 0.8 ? between(0.4, 0.65) : 0, ahead: front * between(0, 0.35),
    shine: d() < 0.3 ? { x: -front * between(0.1, 0.45), y: between(-0.5, 0), r: between(0.12, 0.25) } : null,
    colours: { white: pick('#f6f3ec', '#ffffff', '#fdfdfd', '#e9e4d2'), iris: pick('#5a3a20', '#3f6796', '#2a7f8f', '#3f7d3a', '#14100e', '#6b6f75'), line: pick('#1b1412', '#000000', '#3a2214') },
  };
  const [width, height] = [Math.round(a * between(5, 9)), Math.round(a * between(5, 10))];
  eye.x = width * between(0.42, 0.58); eye.y = height * between(0.3, 0.6);
  const skin = pick('#e0ac7e', '#f3cfae', '#8a5a3a', '#e6b86a', '#b9c4cc', '#c7e08a');
  const scene = { width, height, skin, eyes: [eye], blur: Math.round(between(0, 6)), noise: d() < 0.5 ? between(2, 8) : 0, seed, shade: between(0, 0.2), front: { way: front, line: line * between(0.9, 1.4), cut: d() < 0.6, slope: between(0.05, 0.35), nose: between(-0.1, 0.3) } };
  const truth = truthOf(eye);
  // Where somebody clicks: near the middle of what can be seen of it.
  let [n, sx, sy] = [0, 0, 0];
  for (let y = -r * 1.4; y <= r * 1.4; y += r / 12) for (let x = -r; x <= r; x += r / 12) if (Math.hypot(x, y / (eye.iris.tall)) < r && truth.open(truth.x + x, truth.y + y)) { n += 1; sx += x; sy += y; }
  const angle = d() * 2 * Math.PI;
  const off = 0.35 * Math.sqrt(d());
  const click = [truth.x + sx / n + Math.cos(angle) * off * r, truth.y + sy / n + Math.sin(angle) * off * r];
  return { scene, eye, truth, click, share: n / (Math.PI * 144 * eye.iris.tall) };
}
// The same one as in many cartoons: with a thick black outline in front, and a pupil that touches it. dot: there is only a black dot in the white, without a
// colour around it.
export function inkedEye(seed, dot) {
  const { scene } = sideEye(seed);
  const d = chance(seed * 331 + 7);
  const between = (a, b) => a + (b - a) * d();
  const [eye] = scene.eyes;
  const { way } = scene.front;
  scene.front.line = eye.line * between(1.4, 2.8);
  if (dot) {
    const r = eye.b * between(0.35, 0.6);
    Object.assign(eye, { pupil: 0, shine: null, iris: { ...eye.iris, r, x: way * (eye.a - r * between(0.35, 0.95)) }, colours: { ...eye.colours, iris: '#14100e', line: '#1b1412' } });
  } else {
    Object.assign(eye, { pupil: between(0.42, 0.66), ahead: way * between(0.05, 0.35) });
    if (d() < 0.6) eye.colours.iris = ['#3f6796', '#2a7f8f', '#4a86b8'][Math.floor(d() * 3)];
  }
  const truth = truthOf(eye);
  let [n, x, y] = [0, 0, 0];
  for (let v = -1; v <= 1; v += 0.08) for (let u = -1; u <= 1; u += 0.08) { const [px, py] = [truth.x + u * truth.r, truth.y + v * truth.tall]; if (Math.hypot(u, v) < 1 && truth.open(px, py)) { n += 1; x += px; y += py; } }
  return { scene, eye, truth, click: [x / n, y / n] };
}
// The same one, only small, as in the picture of a whole body: drawn large, and then every point is the average of all that fall on it. a: half as wide as the eye
// is then, in points.
export function smallEye(seed, a) {
  const { scene, truth, click } = sideEye(seed);
  const by = scene.eyes[0].a / a;
  const from = drawEyes({ ...scene, noise: 0, blur: Math.min(6, scene.blur + 1) });
  const [width, height] = [from.width, from.height].map((v) => Math.floor(v / by));
  const data = new Uint8ClampedArray(width * height * 4);
  const share = (k, i) => Math.max(0, Math.min(k + 1, (i + 1) * by) - Math.max(k, i * by));
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const [sum, k] = [[0, 0, 0, 0], (y * width + x) * 4];
    for (let v = Math.floor(y * by); v < (y + 1) * by; v += 1) for (let u = Math.floor(x * by); u < (x + 1) * by; u += 1) {
      const o = (Math.min(from.height - 1, v) * from.width + Math.min(from.width - 1, u)) * 4;
      const w = (share(u, x) * share(v, y) * from.data[o + 3]) / 255;
      for (const q of [0, 1, 2]) sum[q] += w * from.data[o + q];
      sum[3] += w;
    }
    for (const q of [0, 1, 2]) data[k + q] = sum[3] ? sum[q] / sum[3] : 0;
    data[k + 3] = (255 * sum[3]) / by ** 2;
  }
  const { x, y, r, tall, reach, open } = truth;
  return { pixels: { data, width, height }, truth: { x: x / by, y: y / by, r: r / by, tall: tall / by, reach: reach / by, open: (u, v) => open(u * by, v * by) }, click: click.map((v) => v / by) };
}
