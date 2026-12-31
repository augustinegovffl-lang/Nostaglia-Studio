// Takes a flat picture of a vehicle apart into its wheels and the rest of it, so that the body can move on its springs while the wheels stay on the ground
// and turn. Nothing new is drawn: every point of a wheel is one of the picture. Only where a wheel isn't all there, because something of the body is in
// front of it or because its lowest part was cut off, it goes on as on its other side. What the body has behind a wheel nobody has ever seen, so there it
// is as dark as the inside of a wheel arch.
//
// Only numbers, no drawing, so the tests can use it too. A picture is { data, width, height } with its bytes as a canvas gives them. wheels: [{ x, y, r }],
// the middle in parts of its width and of its height, and how large it is in parts of its height.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const soft = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };

export const ROOM = 1.14; // so much larger than the wheel itself its square in the sheet is
const LARGEST = 1024; // points of such a square
const [TURNS, RINGS] = [180, 48]; // how finely a wheel is looked at
const DARK = 0.25;

const at = ({ data, width, height }, x, y) => {
  // Between its points, with the transparency multiplied in.
  const [u, v] = [clamp(x - 0.5, 0, width - 1), clamp(y - 0.5, 0, height - 1)];
  const [i, j] = [Math.min(width - 2, Math.floor(u)), Math.min(height - 2, Math.floor(v))];
  const [fu, fv] = [u - i, v - j];
  const out = [0, 0, 0, 0];
  if (x < 0 || y < 0 || x > width || y > height || width < 2 || height < 2) return out;
  for (const [di, dj, much] of [[0, 0, (1 - fu) * (1 - fv)], [1, 0, fu * (1 - fv)], [0, 1, (1 - fu) * fv], [1, 1, fu * fv]]) {
    const k = ((j + dj) * width + i + di) * 4;
    const a = (data[k + 3] / 255) * much;
    for (let c = 0; c < 3; c += 1) out[c] += data[k + c] * a;
    out[3] += a;
  }
  return out;
};
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const middle = (list) => { const s = [...list].sort((p, q) => p - q); return s.length ? s[Math.floor(s.length / 2)] : 0; };

// What is known about one wheel: how large it really is, and at which of its angles something of the body is in front of it, from which ring on.
function lookAt(picture, [x, y, r]) {
  const around = Array.from({ length: TURNS }, (_, k) => { const a = (k / TURNS) * 2 * Math.PI; return [Math.cos(a), Math.sin(a)]; }); // from its right side on downwards
  const seen = (k, m) => at(picture, x + around[k][0] * m, y + around[k][1] * m);
  const colourOf = (c) => (c[3] > 0.02 ? c.slice(0, 3).map((v) => v / c[3]) : null);
  // Beside and below it there is mostly nothing, so that is where its edge is looked for.
  const lower = around.map((_, k) => k).filter((k) => around[k][1] > -0.1);
  const covers = (m) => lower.filter((k) => seen(k, m)[3] > 0.5).length / lower.length;
  let edge = r;
  if (covers(r * 1.08) < 0.5) for (edge = r * 1.08; edge > r * 0.9 && covers(edge) < 0.5; ) edge -= r * 0.005;
  // The tyre of its lower half, ring by ring.
  const ring = Array.from({ length: RINGS }, (_, n) => {
    const m = ((n + 0.5) / RINGS) * edge;
    const all = lower.map((k) => seen(k, m)).filter((c) => c[3] > 0.9).map(colourOf);
    return all.length ? [0, 1, 2].map((c) => middle(all.map((v) => v[c]))) : null;
  });
  const usual = (m) => { const v = clamp((m / edge) * RINGS - 0.5, 0, RINGS - 1.001); const n = Math.floor(v); const [p, q] = [ring[n], ring[n + 1]]; return p && q ? p.map((c, i) => mix(c, q[i], v - n)) : p ?? q; };
  // Something is in front of it where its tyre has another colour in the upper half, from its edge on inwards for as long as it does. On the tyre that is
  // compared with its lower half, and further in with the other side of the wheel.
  const hidden = around.map(([c, down], k) => {
    if (down > 0.35) return 1;
    let m = 0.98;
    for (; m > 0.1; m -= 0.01) {
      const own = seen(k, m * edge);
      if (!(own[3] > 0.9)) break;
      const [tyre, across] = [usual(m * edge), colourOf(at(picture, x - c * m * edge, y - down * m * edge))];
      if (far(colourOf(own), (m > 0.8 ? tyre : across ?? tyre) ?? [0, 0, 0]) < 45) break;
    }
    return m > 0.97 ? 1 : m;
  });
  // One angle alone is a scratch or a light in it.
  const really = hidden.map((_, k) => { const near = [-3, -2, -1, 0, 1, 2, 3].map((d) => hidden[(k + d + TURNS) % TURNS]); return near.filter((v) => v < 1).length >= 4 ? Math.min(middle(near), hidden[k]) : 1; });
  // Where its lowest point is: a tyre is a little flat where it stands on the ground, and some are cut off there.
  const bottoms = [];
  for (let d = -0.15; d <= 0.15; d += 0.02) { let m = edge * 1.04; while (m > edge * 0.8 && at(picture, x + d * edge, y + m)[3] < 0.5) m -= 0.25; bottoms.push(m); }
  return { x, y, edge, usual, hidden: really, around, low: Math.min(edge, middle(bottoms)) };
}

// Gives { sheet, body, cover, list }.
// sheet   all wheels side by side, each in a square that is ROOM times as wide as the wheel. The transparency is multiplied in, as in the other two
// body    the picture without them
// cover   what of the body is in front of a wheel, or null when nothing is
// list    [{ x, y, r, low }] of the wheels as they really are, in the same parts of the picture as wheels. low: where the ground is below each of them
export function wheelsApart(picture, wheels) {
  const { data, width, height } = picture;
  const found = wheels.map((w) => lookAt(picture, [w.x * width, w.y * height, w.r * height]));
  const size = Math.min(LARGEST, Math.max(16, 2 * Math.ceil(Math.max(...found.map((f) => f.edge)) * ROOM)));
  const sheet = { data: new Uint8ClampedArray(size * size * found.length * 4), width: size * found.length, height: size };
  const angle = (f, dx, dy) => (Math.atan2(dy, dx) / (2 * Math.PI) + 1) * TURNS;
  // How much of it is hidden at a spot. more: a little less than that much further in as well.
  const hiddenAt = (f, dx, dy, m, more = 0) => { const a = angle(f, dx, dy); const k = Math.floor(a); const from = mix(f.hidden[k % TURNS], f.hidden[(k + 1) % TURNS], a - k); return from > 0.985 ? 0 : soft((m / f.edge - from + more) / 0.03 + 0.5); };
  found.forEach((f, n) => {
    const step = (2 * f.edge * ROOM) / size; // points of the picture for one of the sheet
    for (let j = 0; j < size; j += 1) for (let i = 0; i < size; i += 1) {
      const [dx, dy] = [(i + 0.5 - size / 2) * step, (j + 0.5 - size / 2) * step];
      const m = Math.hypot(dx, dy);
      const inside = clamp((f.edge - m) / Math.max(1, step) + 0.5);
      if (inside <= 0) continue;
      const own = at(picture, f.x + dx, f.y + dy);
      const covered = hiddenAt(f, dx, dy, m, 0.015);
      // A hole near its middle is one that somebody has drawn. At its edge it is a part that is missing.
      const missing = Math.max(covered, soft((m / f.edge - 0.72) / 0.1) * (1 - own[3]));
      let c = own;
      if (missing > 0.004) {
        const tries = [[-dx, -dy], [-dy, dx], [dy, -dx]].map(([p, q]) => ({ c: at(picture, f.x + p, f.y + q), free: 1 - hiddenAt(f, p, q, m, 0.03) }));
        const good = tries.find((t) => t.c[3] > 0.97 && t.free > 0.97)?.c;
        const tyre = f.usual(m);
        const other = good ?? (tyre ? [...tyre, 1] : own);
        c = own.map((v, k) => mix(v, other[k], missing));
      }
      const k = ((j * size * found.length) + n * size + i) * 4;
      for (let q = 0; q < 3; q += 1) sheet.data[k + q] = c[q] * inside;
      sheet.data[k + 3] = c[3] * 255 * inside;
    }
  });

  const body = { data: new Uint8ClampedArray(data.length), width, height };
  for (let k = 0; k < data.length; k += 4) { const a = data[k + 3] / 255; for (let q = 0; q < 3; q += 1) body.data[k + q] = data[k + q] * a; body.data[k + 3] = data[k + 3]; }
  let cover = null;
  for (const f of found) {
    const out = f.edge * 1.02 + 1.5; // with its soft edge
    // What is right around it, at every angle, a little evened out.
    const rim = f.around.map(([c, s]) => {
      const list = [1.03, 1.07, 1.12].map((m) => at(picture, f.x + c * (f.edge * m + 1.5), f.y + s * (f.edge * m + 1.5)));
      const least = Math.min(...list.map((v) => v[3])); // one can see through a gap beside it, and then behind it as well
      const sum = [0, 1, 2, 3].map((q) => list[0][q] + list[1][q] + list[2][q]);
      return sum[3] > 0.01 ? [...sum.slice(0, 3).map((v) => (v / sum[3]) * least), least] : [0, 0, 0, 0];
    });
    const even = rim.map((_, k) => { const sum = [0, 0, 0, 0]; for (let d = -5; d <= 5; d += 1) for (let q = 0; q < 4; q += 1) sum[q] += rim[(k + d + TURNS) % TURNS][q] / 11; return sum; });
    for (let j = Math.max(0, Math.floor(f.y - out)); j < Math.min(height, f.y + out); j += 1) for (let i = Math.max(0, Math.floor(f.x - out)); i < Math.min(width, f.x + out); i += 1) {
      const [dx, dy] = [i + 0.5 - f.x, j + 0.5 - f.y];
      const m = Math.hypot(dx, dy);
      const inside = clamp(out - m);
      if (inside <= 0) continue;
      const k = (j * width + i) * 4;
      const covered = hiddenAt(f, dx, dy, m) * inside;
      if (covered > 0.004) {
        cover ??= { data: new Uint8ClampedArray(data.length), width, height };
        for (let q = 0; q < 4; q += 1) cover.data[k + q] = body.data[k + q] * covered;
      }
      const a = angle(f, dx, dy);
      const n = Math.floor(a);
      const near = soft((m / f.edge - 0.5) / 0.25); // the middle is never seen, unless somebody has drawn a hole there
      for (let q = 0; q < 4; q += 1) {
        const behind = mix(even[n % TURNS][q], even[(n + 1) % TURNS][q], a - n) * near * (q < 3 ? DARK : 255);
        body.data[k + q] = mix(body.data[k + q], behind, inside);
      }
    }
  }
  return { sheet, body, cover, list: found.map((f) => ({ x: f.x / width, y: f.y / height, r: f.edge / height, low: (f.y + f.low) / height })) };
}
