// Whether the picture of somebody in a vehicle still is made of the two files that belong to it: small copies of both are compared, and each browser makes its own.
import assert from 'node:assert/strict';
import test from 'node:test';
import { unlike } from '../public/composite/same.js';

const [W, H] = [160, 105];
const MANY = 8; // so many times as large is what the small copies are made of
const inside = (x, y, [left, top, right, bottom]) => x >= left && x < right && y >= top && y < bottom;
// A plain cart with dark outlines, thin bars and spokes, and somebody with a hat and a striped shirt behind its door. Everything in points of the small copy.
function drawn({ shirt = [200, 105, 60], head = 11, hat = true, hole = false, aside = 0 } = {}) {
  const data = new Uint8ClampedArray(W * H * MANY * MANY * 4);
  const dark = [16, 16, 18];
  const at = (px, py) => {
    const [x, y] = [px - aside, py];
    for (const cx of [38, 122]) {
      const [r, a] = [Math.hypot(px - cx, py - 86), Math.atan2(py - 86, px - cx)];
      if (r < 17) return r > 12 || r < 1.5 || Math.abs(Math.sin(a * 4.5)) < 0.12 ? dark : [216, 210, 194];
    }
    if (inside(px, py, [6, 52, 154, 86])) {
      if (hole && inside(px, py, [118, 58, 146, 70])) return null;
      if (!inside(px, py, [6.6, 52.6, 153.4, 85.4]) || Math.abs(px - 60) < 0.4 || Math.abs(px - 88) < 0.4) return dark;
      return inside(px, py, [6, 74, 154, 75]) ? [240, 230, 205] : [47, 143, 131];
    }
    if (Math.abs(px - 46) < 0.8 || Math.abs(px - 92 + (py - 12) * 0.1) < 0.8 || inside(px, py, [46, 11, 92, 12.4])) return py > 11 && py < 52 ? dark : null;
    if (hat && inside(x, y, [71 - head * 1.2, 14, 71 + head * 1.2, 20])) return [58, 74, 106];
    const r = Math.hypot(x - 71, (y - 27) / 1.1);
    if (r < head) return r > head - 0.6 || Math.hypot(Math.abs(x - 71) - 4, y - 26) < 1 ? dark : [220, 174, 136];
    if (inside(x, y, [59, 37, 83, 52])) return Math.floor(y * 1.4) % 5 === 0 ? [240, 232, 208] : shirt;
    return null;
  };
  for (let y = 0; y < H * MANY; y += 1) for (let x = 0; x < W * MANY; x += 1) { const c = at((x + 0.5) / MANY, (y + 0.5) / MANY); if (c) data.set([...c, 255], (y * W * MANY + x) * 4); }
  return data;
}
// A small copy as one browser makes it. take: which of the points of each square count, from 0 to 7 across and down. moved: so many of the large points aside.
function copyOf(data, { take = [0, 1, 2, 3, 4, 5, 6, 7], moved = 0 } = {}) {
  const out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const sum = [0, 0, 0, 0];
    for (const v of take) for (const u of take) {
      const i = (Math.min(H * MANY - 1, y * MANY + v + moved) * W * MANY + Math.min(W * MANY - 1, x * MANY + u + moved)) * 4;
      if (data[i + 3]) [0, 1, 2, 3].forEach((q) => { sum[q] += data[i + q]; });
    }
    const seen = sum[3] / 255;
    if (seen) out.set([sum[0] / seen, sum[1] / seen, sum[2] / seen, sum[3] / take.length ** 2], (y * W + x) * 4);
  }
  return out;
}

test('the same picture is the same, however a browser makes it smaller, and a changed one is another one', () => {
  const picture = drawn();
  const small = copyOf(picture);
  const with_ = (more) => unlike(small, copyOf(drawn(more)), W, H);
  assert.equal(unlike(small, small, W, H), 0);
  // Moved by a third of a point, which is more than rounding does, and out of some of its points only.
  for (const moved of [1, 2, 3]) assert.equal(unlike(small, copyOf(picture, { moved }), W, H), 0, `moved by ${moved}`);
  for (const take of [[1, 3, 5, 7], [0, 2, 4, 6], [1, 6], [2, 5]]) assert.ok(unlike(small, copyOf(picture, { take }), W, H) < 0.001, `only of ${take}`);
  // What somebody can change about one of the two files. The engine takes 0.002 as the limit.
  for (const [what, more] of Object.entries({ shirt: { shirt: [40, 160, 80] }, head: { head: 12.5 }, hat: { hat: false }, hole: { hole: true }, place: { aside: 2.5 } })) assert.ok(with_(more) > 0.005, `${what}: ${with_(more)}`);
  assert.equal(with_({ hole: true }), unlike(copyOf(drawn({ hole: true })), small, W, H), 'whichever of the two comes first');
});

test('where nothing is seen nothing is compared', () => {
  const none = new Uint8ClampedArray(W * H * 4);
  assert.equal(unlike(none, none, W, H), 1, 'two empty pictures are no picture of anybody');
  assert.ok(unlike(copyOf(drawn()), none, W, H) > 0.95);
  // What is see-through can have any colour in a file.
  const [one, other] = [copyOf(drawn()), copyOf(drawn())];
  for (let i = 0; i < other.length; i += 4) if (!other[i + 3]) other.set([255, 0, 255], i);
  assert.equal(unlike(one, other, W, H), 0);
});
