// What the background says about the light, so that somebody who is put into it looks as if they stood there. Everything is worked out from a
// small copy of the picture, in real amounts of light and not in the values of the file.
import { clamp } from './moves.js';

export const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const shown = (v) => { const c = clamp(v); return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055; };
export const bright = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
// How much of the light a usual outdoor place gives back. A picture in plain daylight has about this much on average.
const USUAL = 0.16;

// pixels: the bytes of a small copy of what can be seen, as { data, width, height } with four bytes a point.
export function readPlace({ data, width, height }) {
  const light = new Float32Array(width * height * 3);
  for (let i = 0; i < width * height; i += 1) for (let c = 0; c < 3; c += 1) light[i * 3 + c] = linear(data[i * 4 + c] / 255);
  // The average of a part of the picture, all from 0 to 1.
  const part = (x0, y0, x1, y1) => {
    const [a, b, c, d] = [Math.floor(clamp(x0) * (width - 1)), Math.floor(clamp(y0) * (height - 1)), Math.ceil(clamp(x1) * (width - 1)), Math.ceil(clamp(y1) * (height - 1))];
    const sum = [0, 0, 0];
    let n = 0;
    for (let y = b; y <= d; y += 1) for (let x = a; x <= c; x += 1) { for (let k = 0; k < 3; k += 1) sum[k] += light[(y * width + x) * 3 + k]; n += 1; }
    return sum.map((v) => v / Math.max(1, n));
  };
  // Where most of the light comes from: the middle of what is brighter than nine tenths of the picture, the brightest most of all. A small sun counts
  // as much as a wide glow.
  const all = Array.from({ length: width * height }, (_, i) => bright([light[i * 3], light[i * 3 + 1], light[i * 3 + 2]]));
  const order = [...all].sort((a, b) => b - a);
  const line = order[Math.floor(order.length * 0.1)];
  let [sx, sy, n] = [0, 0, 0];
  all.forEach((v, i) => { const more = v - line; if (more > 0) { sx += ((i % width) + 0.5) * more; sy += (Math.floor(i / width) + 0.5) * more; n += more; } });
  const top = order.slice(0, Math.max(1, Math.round(order.length * 0.03)));
  const middle = order[Math.floor(order.length / 2)];
  const lamp = n > 1e-6 ? { x: sx / n / width, y: sy / n / height } : { x: 0.5, y: 0.1 }; // the same everywhere: light from above
  return { part, mean: part(0, 0, 1, 1), lamp: { ...lamp, much: clamp((top.reduce((s, v) => s + v, 0) / top.length / Math.max(1e-4, middle) - 1.5) / 6) } };
}

// Where the ground seems to end in a picture: the line, all across, at which most changes from above to below. A guess that somebody can move.
// at: from 0 (top) to 1. sure: from 0 to 1.
export function guessHorizon({ data, width, height }) {
  const reach = Math.max(2, Math.round(height * 0.07));
  const near = Math.max(1, Math.round(height * 0.035)); // hills go up and down a little
  // Sums down every column, so that each average takes two steps.
  const sums = new Float64Array(width * (height + 1) * 3);
  for (let x = 0; x < width; x += 1) for (let y = 0; y < height; y += 1) for (let c = 0; c < 3; c += 1) sums[((y + 1) * width + x) * 3 + c] = sums[(y * width + x) * 3 + c] + data[(y * width + x) * 4 + c];
  const mean = (x, a, b, c) => (sums[(b * width + x) * 3 + c] - sums[(a * width + x) * 3 + c]) / Math.max(1, b - a);
  const steps = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (__, x) => (y < 2 || y > height - 3 ? 0 : [0, 1, 2].reduce((n, c) => n + Math.abs(mean(x, Math.max(0, y - reach), y, c) - mean(x, y, Math.min(height, y + reach), c)), 0))));
  const all = steps.map((_, y) => {
    let sum = 0;
    for (let x = 0; x < width; x += 1) { let most = 0; for (let k = Math.max(0, y - near); k <= Math.min(height - 1, y + near); k += 1) most = Math.max(most, steps[k][x]); sum += Math.min(160, most); }
    return (sum / width) * Math.exp(-(((y / height - 0.45) / 0.3) ** 2)); // rarely right at the top or the bottom
  });
  const best = all.indexOf(Math.max(...all));
  const usual = [...all].sort((a, b) => a - b)[Math.floor(height / 2)];
  // The middle of the steps of all columns around it.
  const rows = Array.from({ length: width }, (_, x) => { let [at, most] = [best, -1]; for (let k = Math.max(0, best - near); k <= Math.min(height - 1, best + near); k += 1) if (steps[k][x] > most) { most = steps[k][x]; at = k; } return at; }).sort((a, b) => a - b);
  return { at: Math.round((rows[Math.floor(width / 2)] / height) * 1000) / 1000, sure: Math.round(clamp((all[best] - usual) / 60) * 100) / 100 };
}

// A guess at the light of a place, that somebody can change. side: where the sun is, from -180 to 180 degrees, 0 straight ahead behind the
// scene, 90 to the right. high: how high it is. shadow and blur: from 0 to 1.
export function guessLight(place, view) {
  const { lamp } = place;
  const ahead = lamp.y < view.horizon + 0.05;
  return {
    side: Math.round(clamp((lamp.x - 0.5) * 2, -1, 1) * (ahead ? 70 : 110)),
    high: Math.round(clamp(12 + (view.horizon - lamp.y) * 90, 12, 60)),
    shadow: Math.round((0.35 + 0.3 * lamp.much) * 100) / 100,
    blur: Math.round((0.75 - 0.45 * lamp.much) * 100) / 100,
  };
}

const STEP = 1.5; // `bright` of 1 is 2 ** 1.5 times the light
export const brighter = (more) => Math.log2(1 + more) / STEP; // which `bright` gives so much more light. more: 1 for twice as much, 2 for three times as much
// The light that falls onto somebody at one spot. box: where they are in the picture, [x, y, w, h]. much: how strongly the place colours them,
// from 0 (as in the file) to 1. Gives three factors for the whole, for what the ground gives back, and for the sky above, and the colour of
// the air behind.
export function lightAt(place, view, box, { much = 0.65, bright: more = 0, warm = 0 } = {}) {
  const [x, y, w, h] = box;
  const foot = y + h;
  const ground = place.part(x - w * 0.4, foot - 0.02, x + w * 1.4, foot + 0.07);
  const around = place.part(x - w * 0.6, y, x + w * 1.6, foot);
  const sky = place.part(0, 0, 1, Math.max(0.05, Math.min(view.horizon, 0.6)));
  // Somebody in front of a bright evening sky is lit by the dim sky behind the viewer, and as dark as the ground they stand on. So the three are
  // not simply added: a bright sky must not outshine a dark ground.
  const parts = [[ground, 0.6], [around, 0.25], [sky, 0.15]];
  const level = Math.exp(parts.reduce((n, [c, k]) => n + k * Math.log(Math.max(1e-4, bright(c))), 0));
  const hue = [0, 1, 2].map((c) => parts.reduce((n, [from, k], i) => n + [0.4, 0.2, 0.4][i] * (from[c] / Math.max(1e-4, bright(from))), 0));
  // How bright it is and what colour it has are followed apart from each other: a lit sky at dusk colours more than it brightens.
  const gain = clamp((level / USUAL) ** much, 0.06, 1.5);
  const tint = hue.map((v) => clamp(Math.max(0.02, v) ** (much * 0.8), 0.35, 2.2));
  const back = bright(tint);
  const warmth = [1 + 0.35 * warm, 1 + 0.03 * warm, 1 - 0.35 * warm];
  const all = tint.map((v, c) => (v / back) * gain * 2 ** (more * STEP) * warmth[c]);
  // What is almost black has no colour that anybody could name, so it doesn't colour much either.
  const share = (from) => { const l = Math.max(1e-5, bright(from)); const k = l / (l + 0.02); return from.map((v) => clamp(1 + ((v / l) ** (much * 0.7) - 1) * k, 0.4, 2)); };
  const horizon = place.part(0, view.horizon - 0.06, 1, view.horizon + 0.01);
  return { all, ground: share(ground), sky: share(sky), air: horizon, level };
}

// How grainy a picture is, in steps of 255, from the smoothest parts of it. Grain on the background and none on somebody in front gives away
// that they were put there.
export function grainOf({ data, width, height }) {
  const B = 16;
  const found = [];
  for (let by = 0; by + B <= height; by += B) for (let bx = 0; bx + B <= width; bx += B) {
    let sum = 0;
    for (let y = by + 1; y < by + B - 1; y += 1) for (let x = bx + 1; x < bx + B - 1; x += 1) {
      const at = (i, j) => data[((y + j) * width + x + i) * 4 + 1];
      sum += Math.abs(at(-1, -1) - 2 * at(0, -1) + at(1, -1) - 2 * at(-1, 0) + 4 * at(0, 0) - 2 * at(1, 0) + at(-1, 1) - 2 * at(0, 1) + at(1, 1));
    }
    found.push((sum / ((B - 2) ** 2)) * (Math.sqrt(Math.PI / 2) / 6));
  }
  found.sort((a, b) => a - b);
  return found.length ? Math.min(12, found[Math.floor(found.length * 0.15)]) : 0;
}
