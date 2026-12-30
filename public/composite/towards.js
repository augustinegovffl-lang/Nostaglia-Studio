// Somebody who was put into the picture of a vehicle, see aboard.js, is as flat as that picture. Whoever walks up to it and stands beside it, at the cap of
// its tank for example, sees both of them from the side. A vehicle looks right like that: it is long, and goes away from the viewer. A face doesn't. It gets
// narrow and leans over, until nobody knows it any more. So there the one who sits in it is turned towards the viewer, just as far as it takes for the face to
// stay as it was drawn, and the vehicle stays where it is. The middle of the face doesn't move, so whoever looks there looks at the same spot as before.
//
// It depends only on where the viewer stands, not on where they look. In front of the vehicle nothing is turned at all. While its engine runs, and when it drives
// off, they stay turned and go with its body, up and down on its springs, so nobody's face changes in the moment in which it starts.
//
// Only numbers in and out, no page, so tests can look at it. Directions and places are [x, y, z] in the world of the drawing, in metres.
import { frameAboard } from './aboard.js';
import { boxOf } from './eyes.js';
import { RAD } from './moves.js';

// Up to so many degrees at the side they are seen as they are, and never from further at the side than the other number.
const SIDE = [12, 23];
const HIGH = [7, 14]; // the same for a viewer whose eyes are above or below them
export const seenFrom = (degrees, [free, most] = SIDE) => {
  const more = Math.abs(degrees) - free;
  return more <= 0 ? degrees : Math.sign(degrees) * (free + (most - free) * Math.tanh(more / (most - free)));
};

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mixed = (a, k, b, l) => a.map((v, i) => v * k + b[i] * l);
// right, up, out: where these are for the flat picture, each one metre long. to: from the face to the eyes of the viewer.
// Gives { right, up, by }: the same directions for whoever sits in it, and by how many degrees they are turned.
export function towards({ right, up, out }, to) {
  const [r, u, o] = [dot(right, to), dot(up, to), dot(out, to)];
  // From behind one sees the picture through its back, and there it is the same the other way round.
  const front = o < 0 ? out.map((v) => -v) : out;
  const [side, high] = [Math.atan2(r, Math.abs(o)) / RAD, Math.atan2(u, Math.hypot(r, o)) / RAD];
  const [a, b] = [side - seenFrom(side), high - seenFrom(high, HIGH)];
  const [ca, sa, cb, sb] = [Math.cos(a * RAD), Math.sin(a * RAD), Math.cos(b * RAD), Math.sin(b * RAD)];
  const ahead = mixed(front, ca, right, sa);
  return { right: mixed(right, ca, front, -sa), up: mixed(up, cb, ahead, -sb), by: Math.hypot(a, b) };
}

const NECK = 0.9; // so much of what is above the middle of a face, with its hair or a hat, a head goes down below it at most

// The two files that such a picture was made of, as a video keeps them with it: asset.layers = { who, in }, each { file, width, height, box }. Gives where they are
// in it, or null when it doesn't have them:
//   who, in   two rows each. A point [x, y] of the whole picture, from 0 to 1, is at row[0] * x + row[1] * y + row[2] of that file, once for its x and once for its y
//   cut       below this line of the picture nothing of whoever sits in it is seen      front   whether they are in front of the vehicle
//   face      the middle of their face in the picture       neck  how far down their head goes at most       box   the part of it in which they are seen: [left, top, right, bottom]
export function layersIn(asset) {
  const { layers, joined } = asset ?? {};
  if (!layers?.who || !layers.in || !joined) return null;
  const [who, into] = [layers.who.width / layers.who.height, layers.in.width / layers.in.height];
  const [left, top, right, bottom] = frameAboard(joined, into, who);
  const [wide, high] = [right - left, bottom - top];
  const [c, s] = [Math.cos((joined.tilt ?? 0) * RAD), Math.sin((joined.tilt ?? 0) * RAD)];
  const flip = joined.turn ? -1 : 1;
  const across = joined.size * who;
  const [x, y] = [left - joined.x, top - joined.y]; // from their middle to the corner of the picture
  const rows = [[(flip * c * wide) / across, (flip * s * high) / across, (flip * (c * x + s * y)) / across + 0.5], [(-s * wide) / joined.size, (c * high) / joined.size, (-s * x + c * y) / joined.size + 0.5]];
  // The other way round, for a point of their file.
  const back = ([p, q]) => { const [a, b] = [flip * (p - 0.5) * across, (q - 0.5) * joined.size]; return [(joined.x + c * a - s * b - left) / wide, (joined.y + s * a + c * b - top) / high]; };
  const [bx, by, bw, bh] = layers.who.box ?? [0, 0, 1, 1];
  const cut = (joined.cut - top) / high;
  const corners = [[bx, by], [bx + bw, by], [bx + bw, by + bh], [bx, by + bh]].map(back);
  const edges = [0, 1].map((k) => [Math.min(...corners.map((p) => p[k])), Math.max(...corners.map((p) => p[k]))]);
  const face = faceIn(asset) ?? back([bx + bw / 2, by + 0.16 * bh]);
  return {
    who: rows, in: [[wide / into, 0, left / into], [0, high, top]], cut, front: joined.front === true, face, neck: face[1] + NECK * (face[1] - edges[1][0]),
    box: [edges[0][0], edges[1][0], edges[0][1], Math.min(cut, edges[1][1])],
  };
}
// Where the middle of a face is in a flat picture, or null when nobody knows: no eyes are marked in it, and nobody was seated in it.
export const faceOf = (asset) => (asset?.kind === 'picture' ? layersIn(asset)?.face ?? faceIn(asset) : null);
// The middle between the eyes that somebody has marked, or null.
function faceIn({ eyes, width, height }) {
  const all = (eyes ?? []).filter((e) => e.edge?.length > 2).map((e) => { const [x, y, w, h] = boxOf(e); return [e.x + ((x + w / 2) * height) / width, e.y + y + h / 2]; });
  return all.length ? [0, 1].map((k) => all.reduce((n, p) => n + p[k], 0) / all.length) : null;
}
