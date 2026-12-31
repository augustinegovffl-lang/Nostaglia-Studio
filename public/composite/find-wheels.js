// Finds the wheels in a flat picture of a vehicle that is seen from the side, without its background. A wheel stands on the ground, so its lowest point is
// where the picture ends below it, and all around it there is an edge. What can be done with that is in engine.js: they turn as far as the vehicle drives.
//
// Only numbers in and out, no page, so tests can look at it. pixels: { data, width, height }, four numbers from 0 to 255 for each point.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ANGLES = 48;
const WAYS = Array.from({ length: ANGLES }, (_, k) => [Math.cos((k / ANGLES) * 2 * Math.PI), Math.sin((k / ANGLES) * 2 * Math.PI)]);
const BELOW = WAYS.map(([, s]) => s > 0.6); // the part of it that is below the vehicle

// The picture as it is seen, smaller: colours by how much they cover, and that as the fourth number. All from 0 to 1.
function smaller({ data, width, height }, tall) {
  const f = Math.max(1, height / tall);
  const [w, h] = [Math.max(1, Math.round(width / f)), Math.max(1, Math.round(height / f))];
  const out = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const [x0, x1, y0, y1] = [Math.floor(x * f), Math.max(Math.floor(x * f) + 1, Math.floor((x + 1) * f)), Math.floor(y * f), Math.max(Math.floor(y * f) + 1, Math.floor((y + 1) * f))];
    let [r, g, b, a, n] = [0, 0, 0, 0, 0];
    for (let v = y0; v < Math.min(height, y1); v += 1) for (let u = x0; u < Math.min(width, x1); u += 1) { const i = (v * width + u) * 4; const k = data[i + 3] / 255; r += data[i] * k; g += data[i + 1] * k; b += data[i + 2] * k; a += k; n += 1; }
    if (n) out.set([r / n / 255, g / n / 255, b / n / 255, a / n], (y * w + x) * 4);
  }
  return { w, h, out };
}
function at({ w, h, out }, x, y, c) {
  const [fx, fy] = [x - 0.5, y - 0.5];
  const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
  const [u, v] = [fx - x0, fy - y0];
  const g = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? 0 : out[(j * w + i) * 4 + c]);
  return (g(x0, y0) * (1 - u) + g(x0 + 1, y0) * u) * (1 - v) + (g(x0, y0 + 1) * (1 - u) + g(x0 + 1, y0 + 1) * u) * v;
}
// How much a circle looks like the outside of a wheel, from 0 to 1. closely: only what is right at its edge counts, and how strong that is.
function wheelness(pic, x, y, r, closely = false) {
  const d = closely ? Math.max(1, 0.018 * r) : Math.max(1.2, 0.055 * r);
  let [below, around, open, n, m] = [0, 0, 0, 0, 0];
  for (let k = 0; k < ANGLES; k += 1) {
    const [c, s] = WAYS[k];
    const [i, o] = [[x + c * (r - d), y + s * (r - d)], [x + c * (r + d), y + s * (r + d)]];
    let far = 0;
    for (let ch = 0; ch < 4; ch += 1) far += (at(pic, ...i, ch) - at(pic, ...o, ch)) ** 2;
    const edge = closely ? Math.sqrt(far) / 1.4 : clamp(Math.sqrt(far) / 0.35);
    if (BELOW[k]) { below += edge; n += 1; if (at(pic, ...o, 3) < 0.5 && at(pic, ...i, 3) > 0.5) open += 1; } else { around += edge; m += 1; }
  }
  if (open / n < 0.75) return 0;
  // Its tyre looks the same all around, apart from what the vehicle covers above.
  let [sum, squares, count] = [0, 0, 0];
  for (let k = 0; k < ANGLES; k += 1) if (WAYS[k][1] > -0.35) { const [c, s] = WAYS[k]; const l = [0, 1, 2].reduce((t, ch) => t + at(pic, x + c * r * 0.87, y + s * r * 0.87, ch), 0) / 3; sum += l; squares += l * l; count += 1; }
  const same = 1 - clamp(Math.sqrt(Math.max(0, squares / count - (sum / count) ** 2)) / 0.16);
  return 0.45 * (below / n) + 0.35 * (around / m) + 0.2 * same;
}
// Gives [{ x, y, r, sure }], from the left to the right, the way the library keeps them: x and y in parts of the picture, r of its height.
export function findWheels(pixels, { most = 2, least = 0.72 } = {}) {
  const pic = smaller(pixels, 300);
  const { w, h } = pic;
  const solid = (x, y) => pic.out[(y * w + x) * 4 + 3] > 0.5;
  const low = Array.from({ length: w }, (_, x) => { let y = h - 1; while (y >= 0 && !solid(x, y)) y -= 1; return y < 0 ? null : y + 1; });
  const there = low.map((y, x) => (y === null ? -1 : x)).filter((x) => x >= 0);
  if (!there.length) return [];
  const [x0, x1] = [there[0], there.at(-1) + 1];
  const ground = Math.max(...low.filter((y) => y !== null));
  let top = 0;
  while (top < h && !there.some((x) => solid(x, top))) top += 1;
  const [long, tall] = [x1 - x0, ground - top];
  const found = [];
  for (let r = Math.max(5, 0.035 * long); r < Math.min(0.24 * long, 0.42 * tall); r *= 1.05) {
    for (let x = Math.round(x0 + 0.6 * r); x < x1 - 0.6 * r; x += Math.max(1, Math.round(r / 14))) {
      if (low[x] === null || low[x] < ground - 0.22 * tall) continue;
      const score = wheelness(pic, x + 0.5, low[x] - r, r);
      if (score > least - 0.12) found.push({ x: x + 0.5, y: low[x] - r, r, score });
    }
  }
  found.sort((a, b) => b.score - a.score);
  // Each one put right, in small steps, and then once more in a larger copy.
  const fine = smaller(pixels, 900);
  const f = fine.h / h;
  const closer = (e) => {
    const near = put(pic, e, Math.max(0.8, e.r * 0.05), 0.2, false);
    const { x, y, r } = put(fine, { x: near.x * f, y: near.y * f, r: near.r * f }, Math.max(1, near.r * f * 0.03), 0.15, true);
    return { x: x / f, y: y / f, r: r / f, score: wheelness(pic, x / f, y / f, r / f) };
  };
  function put(pic, e, first, last, closely) {
    let best = { ...e, score: wheelness(pic, e.x, e.y, e.r, closely) };
    for (let step = first; step > last; step /= 2) for (let again = true; again;) {
      again = false;
      for (const [dx, dy, dr] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0, -1, 1], [0, 1, -1]]) {
        const p = { x: best.x + dx * step, y: best.y + dy * step, r: best.r + dr * step };
        if (Math.abs(p.r / e.r - 1) > 0.12) continue;
        const score = wheelness(pic, p.x, p.y, p.r, closely);
        if (score > best.score + 1e-4) { best = { ...p, score }; again = true; }
      }
    }
    return best;
  }
  const wheels = [];
  for (const e of found) {
    if (wheels.length >= most) break;
    if (wheels.some((o) => Math.hypot(o.x - e.x, o.y - e.y) < 1.15 * Math.max(o.r, e.r) || Math.max(o.r / e.r, e.r / o.r) > 1.8)) continue;
    const c = closer(e);
    if (c.score >= least && !wheels.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < o.r + 0.6 * c.r)) wheels.push(c);
  }
  const to = (v) => Math.round(v * 1e4) / 1e4;
  return wheels.sort((a, b) => a.x - b.x).map((o) => ({ x: to(o.x / w), y: to(o.y / h), r: to(o.r / h), sure: Math.round(o.score * 100) / 100 }));
}
