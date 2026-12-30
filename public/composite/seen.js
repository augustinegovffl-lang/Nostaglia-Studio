// Where one of somebody's own flat pictures is seen in a scene: the four corners of what is seen of the file, as points of the finished picture. It is the
// same way that engine.js puts them there, only in numbers and without drawing anything, so whoever looks at the finished film knows where to look.
//
// What is in somebody's hand hangs where the drawn hand is, and that is only known here to a few centimetres.
import { boxOf } from './eyes.js';
import { RAD, toPicture, toPictureFrom } from './moves.js';
import { shownFrom } from './drive.js';
import { eyesOf, goesAlong, isSomebody, isYou, leansAt, tiltAt, whereOf, youOf } from './you.js';

const about = ([x, y, z], [a, b, c], angle) => { // a point turned around an axis through the middle
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const k = (x * a + y * b + z * c) * (1 - cos);
  return [x * cos + (b * z - c * y) * sin + a * k, y * cos + (c * x - a * z) * sin + b * k, z * cos + (a * y - b * x) * sin + c * k];
};

// Points of its file, each as [x, y] from 0 to 1 of the whole file. plan: from planOf. Gives [{ x, y, away }] with where each of them is in the picture, from 0 to
// 1 and beyond where that is outside of it, and how many metres away, or null for all of it when it can't be seen at that moment, or is a 3D file. A point
// behind the viewer is null.
export function pointsAt(plan, thing, t, points, aspect = 9 / 16) {
  const asset = plan.assets[thing.asset];
  if (!asset || asset.kind === 'model') return null;
  const where = whereOf(plan, thing, t);
  if ((where.seen ?? 1) < 0.9) return null;
  const by = asset.box?.[1] ?? 0;
  const foot = asset.foot ?? { x: 0.5, y: 1 };
  const [W, H] = [asset.width || 1, asset.height || 1];
  const metre = where.tall / Math.max(1e-3, (foot.y - by) * H);
  const flip = thing.turn ? -1 : 1;
  const own = -(thing.lean ?? 0) * RAD;
  const e = eyesOf(plan, t);
  const along = goesAlong(plan);
  const walk = along ? { x: e.x, z: -e.z, turn: e.yaw * RAD } : isYou(plan) ? youOf(plan).body(t)?.walk : null;
  const ground = where.ground ?? 0; // of the road below it, when it drives
  const spot = [where.side, ground + where.above, -where.far];
  const { turn, lean } = walk ? leansAt({ ...where, ...(thing.faces && { faces: thing.faces }), ...(isSomebody(asset) && { who: true }) }, t, [e.x, plan.view.eye + e.y, -e.z], walk) : { turn: 0, lean: 0 };
  const hold = where.grip ? [where.grip.x, where.grip.y, where.grip.z] : spot;
  // It may stand on a slope, and be turned or tipped in depth.
  const [rise, over] = [Math.sin((where.slope ?? thing.slope ?? 0) * RAD), Math.cos((where.slope ?? thing.slope ?? 0) * RAD)];
  const round = turn - (where.body ? shownFrom(where, [e.x, plan.view.eye + e.y, -e.z]) : thing.yaw ?? 0) * RAD;
  const back = (thing.tip ?? 0) * RAD;
  const tilt = where.hold ? tiltAt(where.hold, t) * RAD : 0; // tipped while something is poured out of it
  return points.map(([x, y]) => {
    const [qx, qy] = [(x - foot.x) * W * metre * flip, (foot.y - y) * H * metre];
    const [px, py] = [Math.cos(own) * qx - Math.sin(own) * qy, Math.sin(own) * qx + Math.cos(own) * qy];
    let d = [where.side + over * px - rise * (py + where.above) - hold[0], ground + rise * px + over * (py + where.above) - hold[1], spot[2] - hold[2]];
    d = [Math.cos(round) * d[0] - Math.sin(round) * d[2], d[1], Math.sin(round) * d[0] + Math.cos(round) * d[2]];
    if (tilt) d = about(d, [-Math.sin(turn), 0, Math.cos(turn)], -tilt);
    if (lean || back) d = about(d, [Math.cos(round), 0, Math.sin(round)], -lean - back);
    const at = { side: hold[0] + d[0], above: hold[1] + d[1], far: -(hold[2] + d[2]) };
    const seen = !walk && !Object.values(e).some(Boolean) ? toPicture(plan.view, at, aspect) : toPictureFrom(plan.view, e, at, aspect);
    return at.far - (e.z ?? 0) < 0.05 && !walk ? null : seen;
  });
}
// The four corners of what is seen of the file: [[x, y] for the top left, the top right, the bottom right and the bottom left], or null like above. A picture that
// is turned around has its left corners on the right.
export function cornersAt(plan, thing, t, aspect = 9 / 16) {
  const [x, y, w, h] = plan.assets[thing.asset]?.box ?? [0, 0, 1, 1];
  return pointsAt(plan, thing, t, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], aspect)?.map((p) => p && [p.x, p.y]) ?? null;
}
// How much of it is within the picture, from 0 to 1, from its corners.
export function withinPicture(corners) {
  if (!corners || corners.some((c) => !c)) return 0;
  const area = (list) => Math.abs(list.reduce((n, [x, y], i) => { const [u, v] = list[(i + 1) % list.length]; return n + x * v - u * y; }, 0)) / 2;
  let left = corners;
  for (const [axis, edge, sign] of [[0, 0, 1], [0, 1, -1], [1, 0, 1], [1, 1, -1]]) {
    const inside = (p) => (p[axis] - edge) * sign >= 0;
    left = left.flatMap((p, i) => { const q = left[(i + 1) % left.length]; const k = (edge - p[axis]) / ((q[axis] - p[axis]) || 1e-9); const cut = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; return [...(inside(p) ? [p] : []), ...(inside(p) !== inside(q) ? [cut] : [])]; });
    if (left.length < 3) return 0;
  }
  return area(left) / Math.max(1e-9, area(corners));
}
// Where the eyes of a flat picture are, once somebody has clicked on them: for each one the middle of its opening and half of its width and height, as parts
// of the whole file.
export function openings(asset) {
  const aspect = (asset?.width || 1) / (asset?.height || 1);
  return (asset?.eyes ?? []).filter((e) => e.edge?.length > 2).map((e) => { const [x, y, w, h] = boxOf(e); return [e.x + (x + w / 2) / aspect, e.y + y + h / 2, w / 2 / aspect, h / 2]; });
}
// How somebody's eyes are seen at a moment: { eyes: how many are marked, seen: how many of them are within the picture, wide: how wide the widest one of these is, of the
// width of the picture }, or null when none are marked. Whoever is turned away or stands behind the viewer isn't seen, and what stands in front is not looked at.
export function eyesSeen(plan, thing, t, aspect = 9 / 16) {
  const asset = plan.assets[thing.asset];
  const all = openings(asset);
  if (!all.length) return null;
  const wide = all.map(([x, y, half]) => {
    const [left, right] = pointsAt(plan, thing, t, [[x - half, y], [x + half, y]], aspect) ?? [];
    if (!left || !right || Math.min(left.away ?? 1, right.away ?? 1) < 0.05) return 0;
    return [left, right].every((p) => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1) ? Math.abs(right.x - left.x) : 0;
  });
  return { eyes: all.length, seen: wide.filter(Boolean).length, wide: Math.max(...wide) };
}
