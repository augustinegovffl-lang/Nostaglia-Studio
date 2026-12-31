// The plain pictures with which the test of this Mac tries a first-person film: an old cart, somebody in a striped sweater who sits in it, and a can. They
// are painted here, point by point, out of circles, boxes and lines, and belong to nobody's film. Each comes with a clear background.
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const oval = (x, y, rx, ry, colour, more = {}) => ({ box: [x - rx, y - ry, x + rx, y + ry], has: (p, q) => ((p - x) / rx) ** 2 + ((q - y) / ry) ** 2 <= 1, colour: rgb(colour), ...more });
const slab = (x, y, w, h, r, colour) => ({ box: [x, y, x + w, y + h], has: (p, q) => { const [a, b] = [Math.max(x + r - p, p - x - w + r, 0), Math.max(y + r - q, q - y - h + r, 0)]; return a * a + b * b <= r * r; }, colour: rgb(colour) });
const line = (x, y, u, v, wide, colour) => ({ box: [Math.min(x, u) - wide, Math.min(y, v) - wide, Math.max(x, u) + wide, Math.max(y, v) + wide], has: (p, q) => { const k = Math.max(0, Math.min(1, ((p - x) * (u - x) + (q - y) * (v - y)) / Math.max(1e-9, (u - x) ** 2 + (v - y) ** 2))); return Math.hypot(p - x - k * (u - x), q - y - k * (v - y)) <= wide / 2; }, colour: rgb(colour) });
const inside = (shape, of) => ({ ...shape, has: (p, q) => shape.has(p, q) && of.has(p, q) });

// Every point is the middle of nine samples. Gives { data, width, height }, four numbers for each point.
export function paint(width, height, shapes) {
  const [sum, data] = [new Float32Array(width * height * 4), new Uint8ClampedArray(width * height * 4)];
  for (const s of shapes) {
    const [left, top, right, bottom] = [Math.max(0, Math.floor(s.box[0])), Math.max(0, Math.floor(s.box[1])), Math.min(width, Math.ceil(s.box[2]) + 1), Math.min(height, Math.ceil(s.box[3]) + 1)];
    for (let y = top; y < bottom; y += 1) for (let x = left; x < right; x += 1) {
      let n = 0;
      for (let j = 0; j < 3; j += 1) for (let i = 0; i < 3; i += 1) if (s.has(x + (i + 0.5) / 3, y + (j + 0.5) / 3)) n += 1;
      if (!n) continue;
      const [k, a] = [(y * width + x) * 4, n / 9];
      for (const c of [0, 1, 2]) sum[k + c] = sum[k + c] * (1 - a) + s.colour[c] * a;
      sum[k + 3] = sum[k + 3] * (1 - a) + 255 * a;
    }
  }
  for (let k = 0; k < data.length; k += 4) { const a = sum[k + 3] / 255; for (const c of [0, 1, 2]) data[k + c] = a ? sum[k + c] / a : 0; data[k + 3] = sum[k + 3]; }
  return { data, width, height };
}

const wheel = (x, y, r) => [
  oval(x, y, r, r, '#23262b'), oval(x, y, r * 0.74, r * 0.74, '#d8d2c0'), oval(x, y, r * 0.66, r * 0.66, '#8d8573'),
  ...Array.from({ length: 5 }, (_, i) => { const a = (i / 5) * 2 * Math.PI + 0.3; return line(x, y, x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, r * 0.15, '#e6e0cf'); }), oval(x, y, r * 0.17, r * 0.17, '#3a3f45'),
];
// Whoever drives it, from the hips up. Their eyes look forward, and both pupils can be told from the white.
const RIDER = (() => {
  const body = slab(590, 300, 260, 330, 90, '#d9a441');
  const [left, right] = [oval(682, 196, 27, 19, '#f7f4ee'), oval(764, 196, 27, 19, '#f7f4ee')];
  return [
    oval(720, 74, 46, 42, '#7a4a26'), oval(722, 176, 112, 118, '#7a4a26'), slab(690, 262, 66, 60, 20, '#cf9c78'), body, ...[352, 418, 484, 550].map((y) => inside(slab(580, y, 280, 24, 0, '#27406b'), body)),
    oval(722, 196, 98, 104, '#dcab86'), oval(626, 204, 15, 24, '#cf9c78'), oval(818, 204, 15, 24, '#cf9c78'), inside(slab(610, 80, 224, 58, 0, '#7a4a26'), oval(722, 196, 98, 104, '#7a4a26')),
    left, right, ...[686, 768].flatMap((x) => [oval(x, 198, 12, 12, '#3b5f3a'), oval(x, 198, 5.5, 5.5, '#14100e')]), line(654, 166, 706, 160, 8, '#4c2d15'), line(740, 160, 792, 166, 8, '#4c2d15'),
    line(724, 208, 731, 238, 6, '#b98058'), line(692, 262, 752, 262, 7, '#8d4a3c'), line(640, 380, 700, 560, 46, '#c8932f'), line(700, 560, 850, 520, 40, '#c8932f'), oval(862, 516, 25, 23, '#dcab86'),
  ];
})();
const CART = {
  behind: [slab(520, 330, 60, 300, 24, '#4a3a2c')],
  front: [slab(120, 560, 1260, 250, 70, '#2f8f83'), slab(930, 500, 440, 160, 60, '#2f8f83'), slab(150, 700, 1200, 26, 12, '#efe7d2'), slab(1290, 590, 74, 62, 26, '#f2d98a'), slab(130, 610, 40, 60, 14, '#b8493c'), line(930, 540, 880, 470, 12, '#3a3f45'), oval(876, 494, 14, 56, '#23262b'),
    ...[230, 520, 810, 1090].map((x) => oval(x, 660, 9, 9, '#efe7d2')), line(600, 575, 600, 790, 5, '#1f6a61'), line(860, 575, 860, 790, 5, '#1f6a61'), slab(800, 640, 40, 12, 6, '#efe7d2'), ...wheel(360, 830, 140), ...wheel(1120, 830, 140)],
};
export const SIZE = [1500, 980];
export const WHEELS = [[360, 830, 140], [1120, 830, 140]].map(([x, y, r]) => ({ x: x / SIZE[0], y: y / SIZE[1], r: r / SIZE[1] }));
export const PUPILS = [[686, 198], [768, 198]]; // where somebody would click on them
export const cart = () => paint(...SIZE, [...CART.behind, ...CART.front]);
export const rider = () => paint(...SIZE, RIDER);
export const both = () => paint(...SIZE, [...CART.behind, ...RIDER, ...CART.front]);
// Not a red one like every other can: a blue one with a yellow band.
export const can = () => paint(560, 760, [
  slab(150, 40, 230, 34, 16, '#2b4f86'), slab(150, 40, 34, 130, 16, '#2b4f86'), slab(346, 40, 34, 130, 16, '#2b4f86'), slab(40, 150, 440, 580, 46, '#3a69ad'), slab(40, 360, 440, 96, 0, '#e8c547'), line(90, 210, 430, 320, 14, '#2b4f86'), line(430, 210, 90, 320, 14, '#2b4f86'),
  line(90, 510, 430, 680, 14, '#2b4f86'), line(430, 510, 90, 680, 14, '#2b4f86'), line(440, 170, 530, 70, 46, '#3a3f45'), oval(532, 66, 26, 26, '#23262b'), ...[120, 260, 400].map((x) => oval(x, 408, 15, 15, '#3a69ad')),
]);
