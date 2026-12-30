// Where one of somebody's own flat pictures is seen in a scene: the four corners of what is seen of the file, as points of the finished picture. It is the
// same way that engine.js puts them there, only in numbers and without drawing anything, so whoever looks at the finished film knows where to look.
//
// What is in somebody's hand hangs where the drawn hand is, and that is only known here to a few centimetres.
import { boxOf } from './eyes.js';
import { RAD, toPicture, toPictureFrom } from './moves.js';
import { shownFrom } from './drive.js';
import { faceOf, layersIn, towards } from './towards.js';
import { eyesOf, goesAlong, isSomebody, isYou, leansAt, tiltAt, whereOf, youOf } from './you.js';

const about = ([x, y, z], [a, b, c], angle) => { // a point turned around an axis through the middle
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const k = (x * a + y * b + z * c) * (1 - cos);
  return [x * cos + (b * z - c * y) * sin + a * k, y * cos + (c * x - a * z) * sin + b * k, z * cos + (a * y - b * x) * sin + c * k];
};

// Where a flat picture is at a moment: { eyes, put([x, y]), show(place) }, or null when it can't be seen then, or is a 3D file. eyes: where those of the viewer
// are, and put: where a point of its file is, both as [to the right, up, towards the viewer] in metres. show: where in the finished picture such a place is seen.
function standsAt(plan, thing, t, aspect) {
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
  const { up: lifted, turn: leaning } = where.body ?? { up: 0, turn: 0 }; // on its springs, above wheels that stay on the ground
  const put = ([x, y]) => {
    const [ox, oy] = [(x - foot.x) * W * metre * flip, (foot.y - y) * H * metre];
    const [qx, qy] = [Math.cos(leaning) * ox - Math.sin(leaning) * oy, Math.sin(leaning) * ox + Math.cos(leaning) * oy + lifted];
    const [px, py] = [Math.cos(own) * qx - Math.sin(own) * qy, Math.sin(own) * qx + Math.cos(own) * qy];
    let d = [where.side + over * px - rise * (py + where.above) - hold[0], ground + rise * px + over * (py + where.above) - hold[1], spot[2] - hold[2]];
    d = [Math.cos(round) * d[0] - Math.sin(round) * d[2], d[1], Math.sin(round) * d[0] + Math.cos(round) * d[2]];
    if (tilt) d = about(d, [-Math.sin(turn), 0, Math.cos(turn)], -tilt);
    if (lean || back) d = about(d, [Math.cos(round), 0, Math.sin(round)], -lean - back);
    return hold.map((v, i) => v + d[i]);
  };
  const show = ([side, above, z]) => {
    const at = { side, above, far: -z };
    const seen = !walk && !Object.values(e).some(Boolean) ? toPicture(plan.view, at, aspect) : toPictureFrom(plan.view, e, at, aspect);
    return at.far - (e.z ?? 0) < 0.05 && !walk ? null : seen;
  };
  return { eyes: [e.x, plan.view.eye + e.y, -e.z], put, show };
}
// Somebody who sits in it, when they are turned towards a viewer who stands beside it, see towards.js: { by, layers, put } with how many degrees that is, what
// layersIn says about them, and where a point of them is then. Or null as long as they are as they are in the picture.
function sitsAt(plan, thing, t, { eyes, put }) {
  const asset = plan.assets[thing.asset];
  const layers = thing.flat ? null : layersIn(asset);
  if (!layers) return null;
  const STEP = 1e-3;
  const [x, y] = layers.face;
  const spot = put(layers.face);
  const [across, down] = [put([x + STEP, y]), put([x, y + STEP])].map((p) => p.map((v, i) => (v - spot[i]) / STEP)); // metres of the whole file
  const [wide, high] = [Math.hypot(...across), Math.hypot(...down)];
  const [right, up] = [across.map((v) => v / wide), down.map((v) => -v / high)];
  const out = [right[1] * up[2] - right[2] * up[1], right[2] * up[0] - right[0] * up[2], right[0] * up[1] - right[1] * up[0]];
  const now = towards({ right, up, out }, eyes.map((v, i) => v - spot[i]));
  if (!now.by) return null;
  return { by: now.by, layers, put: ([p, q]) => spot.map((v, i) => v + now.right[i] * (p - x) * wide - now.up[i] * (q - y) * high) };
}
// Points of its file, each as [x, y] from 0 to 1 of the whole file. plan: from planOf. Gives [{ x, y, away }] with where each of them is in the picture, from 0 to
// 1 and beyond where that is outside of it, and how many metres away, or null for all of it when it can't be seen at that moment, or is a 3D file. A point
// behind the viewer is null. seated: these are points of whoever sits in it, and not of the vehicle.
export function pointsAt(plan, thing, t, points, aspect = 9 / 16, { seated = false } = {}) {
  const at = standsAt(plan, thing, t, aspect);
  if (!at) return null;
  const put = (seated && sitsAt(plan, thing, t, at)?.put) || at.put;
  return points.map((p) => at.show(put(p)));
}
// The part of the picture in which whoever sits in it is turned towards the viewer at that moment, so that it isn't as in the file there: the corners of all that
// they cover, as [[x, y], ...], or null while nobody is turned by more than so many degrees.
export function turnedPart(plan, thing, t, { least = 1, aspect = 9 / 16 } = {}) {
  const at = standsAt(plan, thing, t, aspect);
  const sits = at && sitsAt(plan, thing, t, at);
  if (!sits || sits.by < least) return null;
  const [left, top, right, bottom] = sits.layers.box;
  const corners = [[left, top], [right, top], [right, bottom], [left, bottom]];
  const all = [...corners.map(sits.put), ...corners.map(at.put)].map(at.show);
  return all.every(Boolean) ? all.map((p) => [p.x, p.y]) : null;
}
// Whether whoever sits in it is seen like that at some moment of the scene, or would be if they were not kept flat.
export const isTurned = (plan, thing) => Array.from({ length: Math.floor(plan.seconds * 5) + 1 }, (_, i) => i / 5).some((t) => turnedPart(plan, { ...thing, flat: undefined }, t));
// The four corners of what is seen of the file: [[x, y] for the top left, the top right, the bottom right and the bottom left], or null like above. A picture that
// is turned around has its left corners on the right.
export function cornersAt(plan, thing, t, aspect = 9 / 16) {
  const [x, y, w, h] = plan.assets[thing.asset]?.box ?? [0, 0, 1, 1];
  return pointsAt(plan, thing, t, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], aspect)?.map((p) => p && [p.x, p.y]) ?? null;
}
// The part of the picture that it covers: { left, right, top, bottom, away, near }, from 0 to 1 and beyond where it goes on outside of the picture, or null like
// above, and when all of it is behind the viewer. Whoever stands right before a vehicle has its middle beside them, and one end of it fills what they see. So many
// points of it are asked, and those in front of the viewer count. away: how far away the part is that is seen. near: whether some of it is right before their eyes or
// behind them.
const MANY = Array.from({ length: 17 }, (_, i) => i / 16).flatMap((x) => [0, 0.25, 0.5, 0.75, 1].map((y) => [x, y]));
export function coveredBy(plan, thing, t, aspect = 9 / 16) {
  const [x, y, w, h] = plan.assets[thing.asset]?.box ?? [0, 0, 1, 1];
  const points = pointsAt(plan, thing, t, MANY.map(([a, b]) => [x + a * w, y + b * h]), aspect);
  const there = points?.filter((p) => p && p.away > 0.1);
  if (!there?.length) return null;
  const seen = there.filter((p) => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1);
  const far = (seen.length ? seen : there).map((p) => p.away);
  const [across, down] = [there.map((p) => p.x), there.map((p) => p.y)];
  return { left: Math.min(...across), right: Math.max(...across), top: Math.min(...down), bottom: Math.max(...down), away: far.reduce((sum, v) => sum + v, 0) / far.length, near: there.length < points.length || Math.min(...far) < 0.3 };
}
// What stands at the place by itself, like a bush beside the road, see stands.js. For each of them away, how many metres away it is, its corners like above, or null
// while a part of it is behind the viewer, and its edges, { left, right, top, bottom }. Whoever is behind it is hidden by it.
export function rootedAt(plan, t, aspect = 9 / 16) {
  const all = plan.background?.stands ?? [];
  if (!all.length) return [];
  const e = eyesOf(plan, t);
  return all.map(({ side, far, low = 0, wide, tall }) => {
    const [x, z] = [side - (e.x ?? 0), far - (e.z ?? 0)];
    const [right, back] = [z, -x].map((v) => (v / Math.max(1e-6, Math.hypot(x, z))) * (wide / 2)); // it always shows its front to the viewer
    const points = [[-1, tall], [1, tall], [1, 0], [-1, 0]].map(([k, up]) => toPictureFrom(plan.view, e, { side: side + k * right, above: low + up, far: far + k * back }, aspect));
    const away = points.reduce((n, p) => n + p.away, 0) / 4;
    if (points.some((p) => p.away < 0.05)) return { away, corners: null, edges: null };
    const [across, down] = [points.map((p) => p.x), points.map((p) => p.y)];
    return { away, corners: points.map((p) => [p.x, p.y]), edges: { left: Math.min(...across), right: Math.max(...across), top: Math.min(...down), bottom: Math.max(...down) } };
  });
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
    const [left, right] = pointsAt(plan, thing, t, [[x - half, y], [x + half, y]], aspect, { seated: true }) ?? [];
    if (!left || !right || Math.min(left.away ?? 1, right.away ?? 1) < 0.05) return 0;
    return [left, right].every((p) => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1) ? Math.abs(right.x - left.x) : 0;
  });
  return { eyes: all.length, seen: wide.filter(Boolean).length, wide: Math.max(...wide) };
}

// How somebody's face in a flat picture is seen at a moment, next to how it was drawn: 1 is as wide as there, and 0.5 half as wide. Null while it is outside of the
// picture or only tiny, and when nobody knows where it is.
const TINY = { eyes: 0.02, head: 0.05 }; // of the width of the picture, and of its height for a head whose eyes nobody has marked
export function faceSeen(plan, thing, t, aspect = 9 / 16) {
  const asset = plan.assets[thing.asset];
  const face = faceOf(asset);
  if (!face) return null;
  const eyes = eyesSeen(plan, thing, t, aspect);
  if (eyes && (eyes.seen < eyes.eyes || eyes.wide < TINY.eyes)) return null;
  const STEP = 0.01; // of the height of its file
  const across = (STEP * asset.height) / asset.width;
  const [x, y] = face;
  const at = pointsAt(plan, thing, t, [[x - across, y], [x + across, y], [x, y - STEP], [x, y + STEP]], aspect, { seated: true });
  if (!at || at.some((p) => !p || (p.away ?? 1) < 0.05 || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1)) return null;
  const [wide, high] = [[0, 1], [2, 3]].map(([a, b]) => Math.hypot((at[b].x - at[a].x) * aspect, at[b].y - at[a].y));
  if (!eyes && (high / STEP) * (y - (layersIn(asset)?.box[1] ?? 0)) < TINY.head) return null;
  return wide / Math.max(1e-9, high);
}
// How much narrower than drawn a face is seen then because the viewer stands beside a flat picture, from 0 to 1, and 0 as long as nobody would notice it. What
// somebody has turned in depth by hand is meant like that, so only what comes on top of it counts.
const NARROW = 0.2;
export function narrowAt(plan, thing, t, aspect = 9 / 16) {
  const face = faceSeen(plan, thing, t, aspect);
  const much = face === null ? 0 : 1 - face / Math.max(0.2, Math.cos((thing.yaw ?? 0) * RAD));
  return much < NARROW ? 0 : much;
}
