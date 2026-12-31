// Brings the painted eyes to where the stage has them. The picture model knows how a face looks, and paints eyes and brows where they belong in
// its opinion, not always where they are on the stage. Laid onto a head that turns, there would be a second eye beside the real one. So both
// are looked for in the painting. The eyes move to those of the stage, and the skin closes behind them. A dark brow becomes that of the stage,
// because that one tells how he feels, and is there in every picture.
const LEAST = 0.0005; // how much of a picture the eyes have to be. Those of somebody far away can't be told from the skin
const FAR = 0.34; // how far from the stage's the painted ones are looked for, in widths of the face
const COOL = 0.3; // the white and the colour of an eye have so much less red in them than skin
const DARK = 0.2; // and a brow is so much darker

// part(i): which part a point is made of. range: the blue that the flat film gives to { eyes, brows }. like(): the stage in the colours of the
// painting. Changes painted, and returns { x, y, brow }: how far the painted eyes were beside those of the stage, and whether a brow was
// exchanged. Null when nothing had to be done, or nothing was found.
export function settle(painted, { stage, flat, width, height, part, faces, range, like }) {
  const inFace = (p) => p >= faces[0] && p <= faces[1];
  const within = (v, [from, to]) => v >= from && v <= to;
  const still = (i) => flat[i * 3 + 2] < range.eyes[0] / 2; // nothing that moves by itself
  let [x0, y0, x1, y1, count] = [width, height, 0, 0, 0];
  const beside = new Map();
  for (let y = 2; y < height - 2; y += 1) for (let x = 2; x < width - 2; x += 1) {
    const i = y * width + x;
    if (!inFace(part[i]) || !within(flat[i * 3 + 2], range.eyes)) continue;
    count += 1;
    [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    for (const j of [i - 2, i + 2, i - 2 * width, i + 2 * width]) if (inFace(part[j]) && still(j)) beside.set(part[j], (beside.get(part[j]) ?? 0) + 1);
  }
  if (count < width * height * LEAST || !beside.size) return null;
  const skin = [...beside].sort((a, b) => b[1] - a[1])[0][0];
  const size = Math.sqrt(part.reduce((sum, p) => sum + (p === skin), 0));
  const reach = Math.round(size * FAR);

  // From here on only a window around the eyes, in which: 1 skin, 2 an eye, 3 a brow, 0 everything else.
  [x0, y0, x1, y1] = [Math.max(0, x0 - 2 * reach), Math.max(0, y0 - 2 * reach), Math.min(width, x1 + 2 * reach), Math.min(height, y1 + 2 * reach)];
  const [w, h] = [x1 - x0, y1 - y0];
  const many = w * h;
  const at = (i) => (y0 + Math.floor(i / w)) * width + x0 + (i % w);
  const kind = Uint8Array.from({ length: many }, (_, i) => {
    const j = at(i);
    if (!inFace(part[j])) return 0;
    const blue = flat[j * 3 + 2];
    return within(blue, range.eyes) ? 2 : within(blue, range.brows) ? 3 : part[j] === skin && still(j) ? 1 : 0;
  });
  const soft = (from, radius) => {
    const [a, b] = [Float32Array.from(from), new Float32Array(many)];
    const pass = (p, q, lines, long, next, step) => {
      for (let i = 0; i < lines; i += 1) {
        const k_ = (k) => i * next + Math.min(long - 1, Math.max(0, k)) * step;
        let sum = 0;
        for (let k = -radius; k <= radius; k += 1) sum += p[k_(k)];
        for (let k = 0; k < long; k += 1) { q[k_(k)] = sum / (2 * radius + 1); sum += p[k_(k + radius + 1)] - p[k_(k - radius)]; }
      }
    };
    for (let n = 0; n < 2; n += 1) { pass(a, b, h, w, w, 1); pass(b, a, w, h, 1, w); }
    return a;
  };
  const wider = (mask, reach_) => soft(mask, Math.ceil(reach_ / 2)).map((v) => (v > 1e-4 ? 1 : 0));

  // Where a picture is cooler and where it is darker than the skin around it.
  const seen = (picture) => {
    const [r, g, b] = [0, 1, 2].map((c) => soft(Float32Array.from({ length: many }, (_, i) => picture[at(i) * 3 + c]), 1));
    const light = r.map((v, i) => 0.3 * v + 0.59 * g[i] + 0.11 * b[i]);
    const own = Float32Array.from(kind, (k) => (k === 1 ? 1 : 0));
    const [much, share] = [soft(light.map((v, i) => v * own[i]), Math.round(size / 6)), soft(own, Math.round(size / 6))];
    const tint = r.map((v, i) => Math.log((g[i] + b[i] + 12) / (v + 12)));
    const usual = tint.filter((_, i) => own[i]).sort()[Math.floor(own.reduce((sum, v) => sum + v, 0) / 2)];
    const cool = tint.map((v, i) => (kind[i] ? Math.min(1.2, Math.max(0, v - usual)) : 0));
    const dark = light.map((v, i) => (kind[i] && cool[i] < COOL * 0.8 ? Math.min(1, Math.max(0, 1 - (v + 4) / (much[i] / Math.max(share[i], 1e-3) + 4))) : 0));
    return { cool, dark };
  };
  const [there, here] = [seen(stage), seen(painted)];

  // How far the same is moved in b as in a, in the points of a mask: the place where both are most alike.
  const fit = (a, b, mask, [mx, my], far) => {
    const points = [];
    for (let i = 0; i < many; i += 1) if (mask[i] && kind[i] && (i % w) % 2 === 0 && Math.floor(i / w) % 2 === 0) points.push(i);
    const mean = points.reduce((sum, i) => sum + a[i], 0) / points.length;
    const own = points.map((i) => a[i] - mean);
    const all = Math.sqrt(own.reduce((sum, v) => sum + v * v, 0));
    const alike = (dx, dy) => {
      let [sum, square, both] = [0, 0, 0];
      for (let n = 0; n < points.length; n += 1) {
        const [x, y] = [(points[n] % w) + dx, Math.floor(points[n] / w) + dy];
        const v = x < 0 || y < 0 || x >= w || y >= h ? 0 : b[y * w + x];
        sum += v;
        square += v * v;
        both += v * own[n];
      }
      return both / Math.max(1e-6, all * Math.sqrt(Math.max(0, square - (sum * sum) / points.length)));
    };
    let best = { x: mx, y: my, alike: alike(mx, my) };
    const look = (x, y, wide, step) => {
      for (let dy = -wide; dy <= wide; dy += step) for (let dx = -wide; dx <= wide; dx += step) {
        const v = alike(x + dx, y + dy);
        if (v > best.alike) best = { x: x + dx, y: y + dy, alike: v };
      }
    };
    look(mx, my, far, 2);
    look(best.x, best.y, 1, 1);
    return { ...best, before: alike(0, 0) };
  };
  const eyes = Float32Array.from(kind, (k) => (k === 2 ? 1 : 0));
  const edge = Math.max(2, Math.round(size / 24));
  const moved = fit(there.cool, here.cool, wider(eyes, edge), [0, 0], reach);
  const moves = moved.alike > 0.45 && moved.alike - moved.before > 0.15 && Math.hypot(moved.x, moved.y) > size / 40;
  const [dx, dy] = moves ? [moved.x, moved.y] : [0, 0];

  // Everything in the painting that goes on from these points, as long as goes(i).
  const joined = (from, goes) => {
    const found = new Float32Array(many);
    const open = [];
    for (let i = 0; i < many; i += 1) if (from[i] && goes(i)) { found[i] = 1; open.push(i); }
    while (open.length) {
      const i = open.pop();
      for (const j of [i % w ? i - 1 : i, i % w < w - 1 ? i + 1 : i, i >= w ? i - w : i, i < many - w ? i + w : i]) if (!found[j] && goes(j)) { found[j] = 1; open.push(j); }
    }
    return found;
  };
  const shifted = (mask, sx, sy) => Float32Array.from(mask, (_, i) => { const [x, y] = [(i % w) - sx, Math.floor(i / w) - sy]; return x < 0 || y < 0 || x >= w || y >= h ? 0 : mask[y * w + x]; });
  // The painted brows, each beside its own on the stage.
  const brow = new Float32Array(many);
  const [hair, gone] = [new Float32Array(many), new Float32Array(many)]; // the painted ones, and with their edges
  const left = Float32Array.from(kind, (k) => (k === 3 ? 1 : 0));
  for (let i = 0; i < many; i += 1) {
    if (!left[i]) continue;
    const one = joined(left.map((_, j) => (j === i ? 1 : 0)), (j) => left[j]);
    one.forEach((v, j) => { if (v) left[j] = 0; });
    const wide = one.reduce((sum, v) => sum + v, 0);
    if (wide < count / 40) continue;
    const it = fit(there.dark, here.dark, wider(one, edge), [dx, dy], Math.round(reach / 2));
    if (it.alike < 0.35 || Math.hypot(it.x, it.y) < size / 24) continue;
    const dark = joined(shifted(one, it.x, it.y), (j) => here.dark[j] > DARK);
    const found = dark.reduce((sum, v) => sum + v, 0);
    if (found < wide / 4 || found > wide * 8) continue;
    dark.forEach((v, j) => { if (v) hair[j] = 1; });
    wider(dark, edge).forEach((v, j) => { if (v) gone[j] = 1; });
    one.forEach((v, j) => { if (v) brow[j] = 1; });
  }

  if (!moves && !gone.includes(1)) return null;
  // The painted eyes, with their lids, and with what goes on beside those of the stage because they are larger.
  const placed = moves ? shifted(eyes, dx, dy) : eyes;
  const eye = moves ? wider(joined(placed, (i) => here.cool[i] > COOL).map((v, i) => (v || placed[i] ? 1 : 0)), edge).map((v, i) => (hair[i] ? 0 : v)) : new Float32Array(many);

  // The skin as if there were no eyes and no brows: at the edge as it is there, and smooth in between.
  const open = [];
  const full = [0, 1, 2].map((c) => Float32Array.from({ length: many }, (_, i) => painted[at(i) * 3 + c]));
  const plain = full.map((plane) => Float32Array.from(plane));
  const known = Uint8Array.from(kind, (k, i) => (k && !eye[i] && !gone[i] ? 1 : 0));
  for (let i = 0; i < many; i += 1) if (kind[i] && !known[i]) open.push(i);
  const around = (i) => [i % w ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1, i - w, i + w < many ? i + w : -1].filter((j) => j >= 0 && kind[j]);
  const next = open.map((i) => [i, around(i)]);
  for (let rest = next; rest.length;) {
    const now = rest.map(([i, near]) => [i, near.filter((j) => known[j])]).filter(([, near]) => near.length);
    if (!now.length) { // the other eye, of which one sees a bit between the nose and the car
      const [much, share] = [plain.map((plane) => soft(plane.map((v, i) => v * known[i]), reach)), soft(known, reach)];
      for (const [i] of rest) plain.forEach((plane, c) => { if (share[i] > 0) plane[i] = much[c][i] / share[i]; });
      break;
    }
    const values = now.map(([, near]) => plain.map((plane) => near.reduce((sum, j) => sum + plane[j], 0) / near.length));
    now.forEach(([i], n) => { known[i] = 1; values[n].forEach((v, c) => { plain[c][i] = v; }); });
    rest = rest.filter(([i]) => !known[i]);
  }
  for (let round = 0; round < 300; round += 1) for (const [i, near] of next) if (near.length) for (const plane of plain) plane[i] += 1.85 * (near.reduce((sum, j) => sum + plane[j], 0) / near.length - plane[i]);

  const own = brow.includes(1) ? like() : null;
  const line = own && soft(brow, 1);
  for (let i = 0; i < many; i += 1) {
    if (!kind[i]) continue;
    const [x, y] = [(i % w) + dx, Math.floor(i / w) + dy];
    const from = x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x;
    const lies = from >= 0 && kind[from] && eye[from];
    for (let c = 0; c < 3; c += 1) {
      const v = plain[c][i] + (lies ? full[c][from] - plain[c][from] : 0);
      painted[at(i) * 3 + c] = Math.min(255, Math.max(0, line?.[i] ? v + (own[at(i) * 3 + c] - v) * line[i] : v));
    }
  }
  return { x: dx, y: dy, brow: gone.includes(1) };
}
