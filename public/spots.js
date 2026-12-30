// What somebody drew over in a picture, as dots: [[x, y, r], ...]. x is a part of the width, y of the height, and r of the width.
// Used by the page, where it is drawn, and by src/wipe.js, which has that part painted again.
export const MOST = 1500; // as many as somebody draws with a mouse in a few long lines

// 1 wherever somebody drew, and grow pixels around it.
export function shapeOf(spots, w, h, grow = 0) {
  const out = new Uint8Array(w * h);
  for (const [x, y, r] of spots) {
    const [cx, cy, far] = [x * w, y * h, r * w + grow];
    for (let j = Math.max(0, Math.ceil(cy - far - 0.5)); j < Math.min(h, cy + far + 0.5); j += 1) {
      const half = Math.sqrt(Math.max(0, far * far - (j + 0.5 - cy) ** 2));
      out.fill(1, j * w + Math.max(0, Math.round(cx - half)), j * w + Math.min(w, Math.max(0, Math.round(cx + half))));
    }
  }
  return out;
}

// When more than half of the picture is covered, nothing is left that says what belongs there.
export function isTooMuch(spots) {
  const [w, h] = [90, 160];
  return shapeOf(spots, w, h).reduce((n, v) => n + v, 0) > w * h * 0.5;
}
