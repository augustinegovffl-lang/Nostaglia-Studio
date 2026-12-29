// Draws plain eyes of known shape, so that tests know exactly what the finder should find. Nobody's eyes: a white, a circle and lids, on a skin of one
// colour. Everything is in points of the picture, and every point is the middle of 16 samples.
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const chance = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// One eye. a, b: half of its width and height. lean: how it is turned, in degrees. upper, lower: how far the lids come down and up, as parts of b (0: not at
// all). iris: { x, y, r, tall } from the middle of the eye. line: how thick its outline is. rim: the same for the iris. shine: { x, y, r } in the iris.
export function drawEyes({ width, height, skin = '#e0ac7e', eyes, blur = 0, noise = 0, seed = 1, shade = 0 }) {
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
  let from = sum;
  for (let n = 0; n < blur; n += 1) for (const by of [3, width * 3]) { const to = Float32Array.from(from); for (let k = by; k < from.length - by; k += 1) to[k] = (from[k - by] + 2 * from[k] + from[k + by]) / 4; from = to; }
  const dice = chance(seed);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let k = 0; k < width * height; k += 1) { const off = noise * (dice() + dice() - 1); for (const c of [0, 1, 2]) data[k * 4 + c] = from[k * 3 + c] + off; data[k * 4 + 3] = 255; }
  return { data, width, height };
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
    if (e.pupil && from < e.pupil * r) return 'pupil';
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
