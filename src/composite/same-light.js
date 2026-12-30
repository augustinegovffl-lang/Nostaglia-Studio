// Gives a painted picture the light of the rough view that it was painted from.
//
// The picture model keeps every hill and every stone where it is, but it paints an evening of its own: a violet one where it was burning red. Laid beside
// the first picture of the place, one would see where one ends and the other begins. So only what is small comes from the painting: every blade of grass
// and every crumb. What is large, how bright it is and which colour the light has, comes from the rough view.
//
// Both are compared point by point, and how they differ is averaged over whatever lies close by and is about as bright. So the sky is compared with the
// sky and the hill below it with the hill, and there is no pale or dark seam along the skyline.
const LEVELS = 256;
const linear = Float32Array.from({ length: LEVELS }, (_, v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const shown = (v) => { const c = Math.min(1, Math.max(0, v)); return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055); };
const DARK = 0.003; // so dark that nobody sees a difference any more
const logs = Float32Array.from(linear, (v) => Math.log(v + DARK));

// rough, painted: bytes of two pictures of the same size, red, green and blue. Gives the bytes of the third one. cell: how large the parts are in which
// they are compared, in points. much: how much of it is done, from 0 to 1.
export function sameLight(rough, painted, width, height, { cell = Math.max(12, Math.round(width / 26)), much = 1 } = {}) {
  const count = width * height;
  const guide = new Float32Array(count); // how bright the painting is there, as the eye sees it
  for (let i = 0; i < count; i += 1) guide[i] = Math.log(0.2126 * linear[painted[i * 3]] + 0.7152 * linear[painted[i * 3 + 1]] + 0.0722 * linear[painted[i * 3 + 2]] + DARK);
  const step = 0.45; // from one level of brightness to the next
  const low = Math.log(DARK);
  const [gx, gy, gz] = [Math.ceil(width / cell) + 2, Math.ceil(height / cell) + 2, Math.ceil(-low / step) + 3];
  const size = gx * gy * gz;
  const at = (x, y, z) => ((z * gy + y) * gx + x) * 4;
  // Reads the eight corners around a point into out: red, green, blue, and how much is known there.
  const read = (grid, x, y, v, out) => {
    const [u, w, q] = [x / cell + 0.5, y / cell + 0.5, (v - low) / step + 0.5];
    const [i, j, k] = [u | 0, w | 0, q | 0];
    const [a, b, c] = [u - i, w - j, q - k];
    out[0] = out[1] = out[2] = out[3] = 0;
    for (let n = 0; n < 8; n += 1) {
      const m = (n & 1 ? a : 1 - a) * (n & 2 ? b : 1 - b) * (n & 4 ? c : 1 - c);
      if (!m) continue;
      const p = at(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2));
      for (let e = 0; e < 4; e += 1) out[e] += grid[p + e] * m;
    }
  };
  const spread = (grid) => { // each number shares with its neighbours, in all three directions
    let [from, to] = [grid, new Float32Array(size * 4)];
    for (const [far, many] of [[4, gx], [gx * 4, gy], [gx * gy * 4, gz]]) for (let turn = 0; turn < 2; turn += 1) {
      for (let n = 0; n < size; n += 1) {
        const p = n * 4;
        const place = Math.floor(p / far) % many;
        const [a, b] = [place > 0 ? p - far : p, place < many - 1 ? p + far : p];
        for (let e = 0; e < 4; e += 1) to[p + e] = 0.5 * from[p + e] + 0.25 * (from[a + e] + from[b + e]);
      }
      [from, to] = [to, from];
    }
    return from;
  };
  // How they differ, for every second point and softly: a bright blade of grass is meant to stay brighter than the rough view is there.
  const [wide, high] = [Math.ceil(width / 2), Math.ceil(height / 2)];
  let differ = new Float32Array(wide * high * 3);
  for (let y = 0; y < high; y += 1) for (let x = 0; x < wide; x += 1) for (let e = 0; e < 3; e += 1) { const i = (y * 2 * width + x * 2) * 3 + e; differ[(y * wide + x) * 3 + e] = logs[rough[i]] - logs[painted[i]]; }
  const r = Math.max(1, Math.round(cell / 12));
  for (const [far, many, others, next] of [[3, wide, high, wide * 3], [wide * 3, high, wide, 3], [3, wide, high, wide * 3], [wide * 3, high, wide, 3]]) {
    const to = new Float32Array(differ.length);
    for (let o = 0; o < others; o += 1) for (let e = 0; e < 3; e += 1) {
      const p = o * next + e;
      const of = (n) => differ[p + Math.min(many - 1, Math.max(0, n)) * far];
      let sum = 0;
      for (let n = -r; n <= r; n += 1) sum += of(n);
      for (let n = 0; n < many; n += 1) { to[p + n * far] = sum / (2 * r + 1); sum += of(n + r + 1) - of(n - r); }
    }
    differ = to;
  }
  const got = new Float32Array(4);
  const d = new Float32Array(3);
  const compare = (before) => {
    const grid = new Float32Array(size * 4);
    for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
      const i = y * width + x;
      for (let e = 0; e < 3; e += 1) d[e] = differ[((y >> 1) * wide + (x >> 1)) * 3 + e];
      // Where one of them already shows the hill and the other still the sky, the difference says nothing.
      let w = 1;
      if (before) { read(before, x, y, guide[i], got); const k = Math.max(got[3], 1e-6); const off = (d[0] + d[1] + d[2] - (got[0] + got[1] + got[2]) / k) / 3; w = Math.exp(-((off / 0.6) ** 2)); }
      const [u, v, q] = [x / cell + 0.5, y / cell + 0.5, (guide[i] - low) / step + 0.5];
      const [a, b, c] = [u | 0, v | 0, q | 0];
      const [fa, fb, fc] = [u - a, v - b, q - c];
      for (let n = 0; n < 8; n += 1) {
        const m = w * (n & 1 ? fa : 1 - fa) * (n & 2 ? fb : 1 - fb) * (n & 4 ? fc : 1 - fc);
        if (!m) continue;
        const p = at(a + (n & 1), b + ((n >> 1) & 1), c + (n >> 2));
        grid[p] += d[0] * m; grid[p + 1] += d[1] * m; grid[p + 2] += d[2] * m; grid[p + 3] += m;
      }
    }
    return spread(grid);
  };
  const grid = compare(compare(null));
  const out = Buffer.alloc(count * 3);
  for (let y = 0, i = 0; y < height; y += 1) for (let x = 0; x < width; x += 1, i += 1) {
    read(grid, x, y, guide[i], got);
    const k = got[3] > 1e-4 ? much / got[3] : 0;
    for (let e = 0; e < 3; e += 1) out[i * 3 + e] = Math.round(shown(Math.exp(logs[painted[i * 3 + e]] + got[e] * k) - DARK));
  }
  return out;
}
