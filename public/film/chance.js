// Chance that always falls the same way: the same number gives the same neighbour, the same crumbs and the same episode.
// Only numbers, so it works in the page and in Node.
export const hash = (n) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
export const dice = (seed) => {
  let s = (seed * 2654435761 + 1013904223) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
export const pick = (list, r) => list[Math.floor(Math.min(0.99999, Math.max(0, r)) * list.length)];
