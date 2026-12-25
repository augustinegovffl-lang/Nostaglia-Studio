// How close a camera can be, and when two views are too much alike. Only numbers, so a plan can be written and checked in Node.

// How much of the world fits between the top and the bottom, the lens (degrees), where the face sits from the top, and how soft the background is.
export const SIZES = {
  vast: { tall: 58, lens: 40, face: 0.5, soft: 0 },
  wide: { tall: 14, lens: 38, face: 0.42, soft: 0.02 },
  full: { tall: 6.4, lens: 33, face: 0.3, soft: 0.05 },
  medium: { tall: 4.5, lens: 31, face: 0.31, soft: 0.06 },
  close: { tall: 3.1, lens: 27, face: 0.36, soft: 0.06 },
  tight: { tall: 2.15, lens: 23, face: 0.4, soft: 0.05 },
  eyes: { tall: 1.35, lens: 21, face: 0.4, soft: 0.04 },
};

// Is this view too much like the last one? Two shots of the same person need a clearly different size or side.
export function tooAlike(a, b) {
  const sizes = Object.keys(SIZES);
  if (!a || !b || a.eye || b.eye || JSON.stringify([a.on].flat()) !== JSON.stringify([b.on].flat())) return false;
  const key = a.from !== undefined && b.from !== undefined ? 'from' : 'side'; // a direction on the map, or seen from the person
  const turned = Math.abs((((((a[key] ?? 24) - (b[key] ?? 24)) % 360) + 540) % 360) - 180);
  return Math.abs(sizes.indexOf(a.size) - sizes.indexOf(b.size)) < 2 && turned < 30 && Math.abs((a.up ?? 4) - (b.up ?? 4)) < 14;
}
