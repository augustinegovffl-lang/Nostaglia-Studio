// Whether two small copies show the same picture, although different browsers have made them. Only numbers in and out, no page, so tests can look at it.
const FAR = 72; // of 255: a point that is further away than this from everything around it in the other copy is another one. A thin line gets this much lighter
// or darker when it lies between two points of one copy and on a single point of the other one.

// one, other: two copies of the same size, four numbers from 0 to 255 for each point. Gives how much of what is seen in them has nothing like it at the same place
// of the other one, from 0 to 1. What lies at an edge comes out a little differently in every browser and at every size, and a drawing with dark outlines has edges
// everywhere, so a point is compared with everything between the least and the most that the other copy has right around it.
export function unlike(one, other, width, height) {
  // Colours as they are seen, so what is see-through has none.
  const seen = [one, other].map((data) => Float32Array.from(data, (v, i) => (i % 4 === 3 ? v : (v * data[i - (i % 4) + 3]) / 255)));
  const from = (a, b) => {
    let [off, many] = [0, 0];
    const [least, most] = [new Float32Array(4), new Float32Array(4)];
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
      least.fill(255);
      most.fill(0);
      for (let v = Math.max(0, y - 1); v <= Math.min(height - 1, y + 1); v += 1) for (let u = Math.max(0, x - 1); u <= Math.min(width - 1, x + 1); u += 1) for (let q = 0; q < 4; q += 1) {
        const c = b[(v * width + u) * 4 + q];
        if (c < least[q]) least[q] = c;
        if (c > most[q]) most[q] = c;
      }
      const i = (y * width + x) * 4;
      if (a[i + 3] < 8 && most[3] < 8) continue;
      many += 1;
      if ([0, 1, 2, 3].some((q) => least[q] - a[i + q] > FAR || a[i + q] - most[q] > FAR)) off += 1;
    }
    return many ? off / many : 1;
  };
  return Math.max(from(...seen), from(...seen.reverse()));
}
