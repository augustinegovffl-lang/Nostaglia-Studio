// Whoever sits in the flat picture of a vehicle and is turned towards the viewer, see towards.js, is wider there than in that picture. Below their head they would
// come out behind their own seat then, or behind a bar, where nobody can be. So what of them is behind such a part of the vehicle, seen from the middle of their
// face, is left out.
//
// But only when the part covers the edge at which they end. A steering wheel before their chest doesn't, and neither does a low seat: right above it their
// clothes go on, and next to it they would be cut off as with scissors. So there they go on behind it, as they were drawn. The same where the picture itself shows
// them on both sides of something, such as a thin post.
//
// It depends only on the two files and on how they were put together, and not on where the viewer stands, so nothing of it can flicker in a film. Only numbers in
// and out, no page, so tests can look at it. scripts/sight/alike.py knows the same, see behind() there.
const WIDER = 1.75; // so many times as wide as in the picture they are seen at most, by a viewer who stands beside the tank
// All of these are measured in heads: from the middle of the face to its lower end.
const SEEN = 0.3; // a part covers nothing when more than this of them is seen beside its top,
const CUT = 0.1; // or below it, as with a mirror that stands out in front of them, or beside what the picture shows of them on its other side
const RIM = 0.15; // what the picture shows of them on the other side of a part and is narrower than this is only the rim of their clothes
const SOFT = 0.12; // so far below their head they are lost softly there
const SOLID = 127;

// who, ride: how much of them and of the vehicle is at each point of a picture of width by height, from 0 to 255, row by row. face: the middle of their face,
// neck: how far down their head goes, cut: below that line nothing of them is seen, all of it from 0 to 1 of the picture.
// Gives how much of them is left out at each point, from 0 to 255. Where the vehicle itself is, that is as at the next point beside it, so an edge is always in
// the middle of the part that covers it.
export const leftOut = (picture, at) => evenly(pointsLeftOut(picture, at), picture);
// The same with a plain yes or no at each point.
export function pointsLeftOut({ width, height, who, ride }, { face, neck, cut }) {
  const row = (part) => Math.min(height, Math.max(0, Math.ceil(part * height - 0.5)));
  const [first, last] = [row(neck), row(cut)];
  const middle = Math.min(width - 1, Math.max(0, Math.round(face[0] * width - 0.5)));
  const head = Math.max(1, (neck - face[1]) * height);
  const rim = Math.max(2, Math.round(RIM * head));
  const { part, parts } = partsOf({ width, height, ride });
  // Next to which part a point is, counted from 1, when they are left out there because of it.
  const by = new Int32Array(width * height);
  const outwards = () => {
    by.fill(0);
    for (let y = first; y < height; y += 1) for (const side of [-1, 1]) {
      let [behind, own] = [0, 0];
      for (let x = middle; x >= 0 && x < width; x += side) {
        const i = y * width + x;
        if (part[i]) { if (parts[part[i]].covers) behind = part[i]; own = 0; continue; }
        by[i] = behind;
        own = who[i] > SOLID ? own + 1 : 0;
        if (behind && own >= rim) { behind = 0; for (let k = 0; k < own; k += 1) by[i - k * side] = 0; }
      }
    }
  };
  // How far they reach to the left and to the right in each row.
  const reach = [-1, 1].map((side) => Float32Array.from({ length: height }, (_, y) => { let x = side < 0 ? 0 : width - 1; while (x !== middle && who[y * width + x] <= SOLID) x -= side; return WIDER * Math.abs(x - middle); }));
  // A part that would leave more of an edge than that covers nothing. Then others may leave one that didn't before, so this is looked at again.
  for (let again = true; again;) {
    outwards();
    for (const p of parts) [p.above, p.beside] = [0, 0];
    const open = (i) => !part[i] && !by[i];
    for (let y = first; y < last; y += 1) for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      if (!by[i] || Math.abs(x - middle) > reach[x < middle ? 0 : 1][y]) continue;
      if (y > first && open(i - width)) parts[by[i]].above += 1;
      if ((x > 0 && open(i - 1)) || (x < width - 1 && open(i + 1)) || (y < last - 1 && open(i + width))) parts[by[i]].beside += 1;
    }
    again = false;
    for (const p of parts) if (p.covers && (p.above > SEEN * head || p.beside > CUT * head)) { p.covers = false; again = true; }
  }
  narrower({ width, height, who, part, parts, by }, { first, middle, reach, most: Math.round(SEEN * head) });
  const out = new Uint8Array(width * height);
  for (let i = first * width; i < out.length; i += 1) if (by[i]) out[i] = Math.round(255 * Math.min(1, (Math.floor(i / width) - first + 1) / Math.max(1, SOFT * head)));
  return spread(out, part, width, height);
}

// Beside the top of a part that covers them a little is left that it doesn't cover. There they aren't cut off straight, which would be a step in their clothes, but
// get narrower towards it: one point for every two points further down, as the back of somebody who leans against it.
function narrower({ width, height, who, part, parts, by }, { first, middle, reach, most }) {
  const steps = new Uint16Array(width * height);
  const more = [];
  for (const p of parts) p.lost = 0;
  for (const side of [-1, 1]) for (let x = middle + side; x >= 0 && x < width; x += side) for (let y = first; y < height - 2; y += 1) {
    const i = y * width + x;
    if (by[i] || part[i] || who[i] > SOLID || Math.abs(x - middle) > reach[side < 0 ? 0 : 1][y]) continue;
    const from = [1, 2].map((down) => i - side + down * width).find((j) => by[j] && steps[j] < most);
    if (!from) continue;
    [by[i], steps[i]] = [by[from], steps[from] + 1];
    more.push(i);
    parts[by[i]].lost += 1;
  }
  // Where that would take away more of them than such an edge, it is an arm that is seen above the part, and stays as it is.
  for (const i of more) if (parts[by[i]].lost > 1.5 * most * most) by[i] = 0;
}

// The parts of the vehicle. Two points belong to the same one when the way straight up from them, or along it, ends at the same top: so the back of a seat is one,
// and the wheel before it is another, even though both of them stand on the same floor. part: which one each point belongs to, from 1, and 0 where nothing is.
function partsOf({ width, height, ride }) {
  const part = new Int32Array(width * height);
  const parts = [{ covers: false }];
  let above = [];
  for (let y = 0; y < height; y += 1) {
    const row = [];
    for (let [x, k] = [0, 0]; x < width; x += 1) {
      if (ride[y * width + x] <= SOLID) continue;
      const from = x;
      while (x < width && ride[y * width + x] > SOLID) x += 1;
      // The one above it that goes up the furthest.
      while (k < above.length && above[k].to < from) k += 1;
      let of = 0;
      for (let n = k; n < above.length && above[n].from <= x; n += 1) if (!of || parts[above[n].of].top < parts[of].top) of = above[n].of;
      of ||= parts.push({ top: y, covers: true }) - 1;
      part.fill(of, y * width + from, y * width + x);
      row.push({ from, to: x, of });
    }
    above = row;
  }
  return { part, parts };
}

// Every point of the vehicle gets what the nearest point beside it has.
function spread(out, part, width, height) {
  const far = Float32Array.from(part, (p) => (p ? Infinity : 0));
  const from = (i, j, by) => { if (far[j] + by < far[i]) { far[i] = far[j] + by; out[i] = out[j]; } };
  const { SQRT2 } = Math;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const i = y * width + x;
    if (x > 0) from(i, i - 1, 1);
    if (y > 0) { from(i, i - width, 1); if (x > 0) from(i, i - width - 1, SQRT2); if (x < width - 1) from(i, i - width + 1, SQRT2); }
  }
  for (let y = height - 1; y >= 0; y -= 1) for (let x = width - 1; x >= 0; x -= 1) {
    const i = y * width + x;
    if (x < width - 1) from(i, i + 1, 1);
    if (y < height - 1) { from(i, i + width, 1); if (x < width - 1) from(i, i + width + 1, SQRT2); if (x > 0) from(i, i + width - 1, SQRT2); }
  }
  return out;
}

// Points of yes and no make steps wherever an edge is slanted. Beside the viewer the vehicle is large, and then those steps are seen in somebody's clothes. So
// every point is mixed with those around it, and where half of them is left out the edge goes on evenly.
function evenly(out, { width, height }) {
  let from = Float32Array.from(out);
  let to = new Float32Array(from.length);
  for (let round = 0; round < 3; round += 1) for (const [by, long, across, other] of [[1, width, width, height], [width, height, 1, width]]) {
    for (let k = 0; k < other; k += 1) for (let i = 0; i < long; i += 1) { const at = k * across + i * by; to[at] = (from[i > 0 ? at - by : at] + 2 * from[at] + from[i < long - 1 ? at + by : at]) / 4; }
    [from, to] = [to, from];
  }
  return Uint8Array.from(from, Math.round);
}
