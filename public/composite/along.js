// The camera of a film moves by itself. The app works out its way once, see scripts/follow_film.py and src/composite/follow.js, and from then on a scene
// in front of that film is seen from there, in every picture of it. So whoever is put into the film stays in their place, gets larger when the camera
// comes closer, and keeps the ground under their feet. The film itself is shown as it is.
//
// asset.way is what was found: { key, each, takes }. each: how many seconds a picture stays, one number or one for every picture. takes: the parts
// without a cut, { from, to, kind, eyes, view, horizon, ground, off, fits }. In a scene that goes along, camera is { kind: 'film', of, tip }. of: the key
// of the way in which everybody has their place, so that only goAlong and stayBehind change from the one to the other. tip: by how many degrees somebody
// has tipped the ground, when the app has it wrong. What the scene knew about its view before stays as it was, for any other camera.
import { clamp, cropOf, eyesAt, focal, NEAR, pictureAt, RAD, startsOf, thingAt, toGroundFrom, toPictureFrom, turned } from './moves.js';

const EYES = 1.6; // metres above the ground, for which the script has worked it out
const round = (v) => Math.round(v * 1e4) / 1e4;

// When each picture of the film begins, the same as in frames.js, so that both mean the same picture at every moment.
const known = new WeakMap(); // a way -> what was worked out for it
function timesOf(way) {
  if (!known.has(way)) known.set(way, startsOf(way.each, way.takes.at(-1).to + 1));
  return known.get(way);
}
// The part without a cut in which a scene begins, when the app could follow the camera in it.
export function takeOf(way, { from = 0, loop = 'once' } = {}) {
  if (!way?.takes?.length) return null;
  const first = pictureAt(timesOf(way), from, loop);
  const take = way.takes.find((x) => first >= x.from && first <= x.to);
  return take?.eyes?.length ? take : null;
}
// When the scene comes to a cut in the film, in seconds of the scene, or null. Behind it everybody would stand somewhere else.
export function cutAt(way, background, seconds) {
  const take = takeOf(way, background);
  if (!take || take.to === way.takes.at(-1).to) return null;
  const { starts } = timesOf(way);
  const at = (starts[take.to + 1] - (background.from ?? 0)) / (background.speed ?? 1);
  return at < seconds - 0.02 ? Math.round(at * 100) / 100 : null;
}
// Whether there is anything to go along with.
export const movesItself = (way, background) => ['way', 'turns'].includes(takeOf(way, background)?.kind);

// Where the ground seems to end in the whole film, by what a scene knows of the part that it shows. Only a first guess, before the way is known.
export const horizonIn = ({ background, view }, asset, aspect = 9 / 16) => { const [, y, , h] = cropOf(background, [asset.width, asset.height], aspect); return y + view.horizon * h; };

// What the drawing needs, see planOf in plan.js: the lens, and from where every picture is seen. Of the film only a part is shown, so the middle of its
// lens can be anywhere. The way gets longer with the height of the eyes. Null when nobody knows how the camera moves.
export function alongFilm(scene, asset, aspect = 9 / 16) {
  const { background, view, camera } = scene;
  const take = camera.kind === 'film' && camera.of && camera.of === asset?.way?.key ? takeOf(asset.way, background) : null;
  if (!take) return null;
  const [x, y, w, h] = cropOf(background, [asset.width, asset.height], aspect);
  const had = known.get(asset.way);
  const [tip, longer] = [camera.tip ?? 0, view.eye / EYES];
  const key = JSON.stringify([take.from, tip, longer]);
  if (had.key !== key) Object.assign(had, { key, eyes: tipped(take.eyes, tip * RAD, longer) });
  const { starts, long } = timesOf(asset.way);
  return {
    view: { horizon: (0.5 - y) / h, across: (0.5 - x) / w, eye: view.eye, fov: round((2 * Math.atan(Math.tan((take.view * RAD) / 2) * h)) / RAD) },
    camera: { kind: 'film', eyes: had.eyes, first: take.from, starts, long, from: background.from ?? 0, speed: background.speed ?? 1, loop: background.loop ?? asset.loop ?? 'once', cut: cutAt(asset.way, background, scene.seconds) ?? undefined },
  };
}
// The view at one moment, as if the head was held upright and the lens moved up or down instead: so the ground ends where it does in that picture.
export const levelAt = (view, { pitch = 0 }) => ({ ...view, horizon: view.horizon + focal(view) * Math.tan(clamp(pitch, -80, 80) * RAD) });
// How far the ground has to be tipped so that it ends at another height of the picture at that moment.
export const tipFor = (view, { pitch }, horizon) => Math.atan((horizon - view.horizon) / focal(view)) / RAD - pitch;
// The whole way, tipped up or down around the first eyes, and longer or shorter. Nobody can be put behind the place from which a scene begins, so when
// the camera goes backwards, it begins that much further ahead.
function tipped(eyes, tip, longer) {
  const [c, s] = [Math.cos(tip), Math.sin(tip)];
  const tips = ([x, y, z]) => [x, y * c - z * s, y * s + z * c];
  const all = eyes.map(([x, y, z, yaw, pitch, roll]) => {
    const [px, py, pz] = tips([x, y, -z]);
    if (!tip) return [px * longer, py * longer, -pz * longer, yaw, pitch, roll];
    const e = { yaw, pitch, roll };
    const [ahead, right] = [tips(turned(e, [0, 0, -1])), tips(turned(e, [1, 0, 0]))];
    const to = Math.atan2(ahead[0], -ahead[2]);
    const level = [Math.cos(to), 0, Math.sin(to)];
    const above = [level[1] * ahead[2] - level[2] * ahead[1], level[2] * ahead[0] - level[0] * ahead[2], level[0] * ahead[1] - level[1] * ahead[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    return [px * longer, py * longer, -pz * longer, to / RAD, Math.asin(clamp(ahead[1], -1, 1)) / RAD, -Math.atan2(dot(right, above), dot(right, level)) / RAD];
  });
  const back = Math.min(0, ...all.map((e) => e[2]));
  return all.map(([x, y, z, ...turns]) => [x, y, z - back, ...turns].map(round));
}

// A flat picture shows its front to whoever sees it, and stands still from then on. So it faces the camera in the moment in which it is closest to the
// middle of the picture. Gives that angle, as turnsTo in you.js counts it.
export function facesOf(plan, thing) {
  let best = null;
  const [from, to] = [thing.from ?? 0, Math.min(plan.seconds, thing.to ?? plan.seconds)];
  for (let i = 0, n = Math.max(1, Math.ceil((to - from) * 4)); i <= n; i += 1) {
    const t = from + ((to - from) * i) / n;
    const [e, at] = [eyesAt(plan.camera, t, plan.seconds), thingAt(thing, t)];
    const p = toPictureFrom(plan.view, e, { ...at, above: at.above + at.tall / 2 }, 9 / 16);
    const off = p.away < NEAR ? 9 : Math.abs(p.x - 0.5);
    if (!best || off < best.off - 1e-6) best = { off, angle: Math.atan2(e.x - at.side, at.far - e.z) };
  }
  return round(best.angle);
}

// The same scene from another place, or through another lens: whoever stands in it keeps the point of the picture on which they stood at that moment.
// before, after: plans of the scene. Gives its things.
export function keepFeet(things, before, after, aspect = 9 / 16) {
  const [was, is] = [before, after].map((p) => (t) => eyesAt(p.camera, t, p.seconds));
  return things.map((x) => ({ ...x, keys: x.keys.map((k) => {
    const p = toPictureFrom(before.view, was(k.t), { side: k.side, far: k.far }, aspect);
    if (p.away < 0.1) return k;
    const spot = toGroundFrom(after.view, is(k.t), p.x, p.y, aspect);
    return { ...k, side: Math.round(spot.side * 1000) / 1000, far: Math.round(clamp(spot.far, NEAR, 80) * 1000) / 1000 };
  }) }));
}
// From now on with the camera of its film, or not any more. asset: the film in the background, with its way. camera: which one it has then.
const still = ({ view, seconds }) => ({ view, camera: { kind: 'still' }, seconds });
export function goAlong(scene, asset, aspect = 9 / 16) {
  if (scene.camera.kind !== 'film' || !asset?.way || scene.camera.of === asset.way.key) return scene;
  const next = { ...scene, camera: { ...scene.camera, of: asset.way.key } };
  const along = alongFilm(next, asset, aspect); // null when nobody could work it out for this part of the film
  return along ? { ...next, things: keepFeet(scene.things, still(scene), { ...along, seconds: scene.seconds }, aspect) } : next;
}
export function stayBehind(scene, asset, camera, aspect = 9 / 16) {
  const along = alongFilm(scene, asset, aspect);
  return { ...scene, camera, ...(along && { things: keepFeet(scene.things, { ...along, seconds: scene.seconds }, still(scene), aspect) }) };
}
// A good place in the film for somebody new: where they are seen for as long as possible, neither far away nor cut off, not in the way of the camera, and
// neither in the middle of somebody else nor before or behind them. along: from alongFilm. tall, wide, deep: in metres. others: the things that are
// there already.
export function goodSpot(along, seconds, { tall, wide = tall / 3, deep = 0, others = [] }, aspect = 9 / 16) {
  const parts = Math.min(24, Math.ceil(seconds * 4));
  const times = Array.from({ length: parts + 1 }, (_, i) => (seconds * i) / parts);
  const eyes = times.map((t) => eyesAt(along.camera, t, seconds));
  const taken = times.map((t) => others.map((x) => ({ ...thingAt(x, t), half: x.tall * 0.25 })));
  const judge = ({ side, far }) => {
    let [seen, largest, close, beside, covered] = [0, 0, 9, 9, 0];
    eyes.forEach((e, i) => {
      const [foot, head] = [0, tall].map((above) => toPictureFrom(along.view, e, { side, far, above }, aspect));
      const half = (focal(along.view) * wide) / 2 / (foot.away * aspect);
      close = Math.min(close, Math.hypot(side - e.x, far - e.z) - wide / 2 - deep / 2);
      for (const o of taken[i]) beside = Math.min(beside, Math.hypot(side - o.side, far - o.far) - wide / 2 - o.half);
      if (foot.away < 0.5 || foot.y > 0.97 || head.y < 0.02 || foot.x - half < 0.02 || foot.x + half > 0.98) return;
      seen += 1 / eyes.length;
      largest = Math.max(largest, foot.y - head.y, (2 * half) / 1.4);
      for (const o of taken[i]) {
        const p = toPictureFrom(along.view, e, { side: o.side, far: o.far }, aspect);
        const halves = p.away > 0.5 ? (focal(along.view) * o.half) / (p.away * aspect) : 0;
        if (halves) covered += clamp((half + halves - Math.abs(foot.x - p.x)) / (2 * Math.min(half, halves)), 0, 1) / eyes.length;
      }
    });
    if (!largest) return -9;
    // A bit more than a third of the picture at most is about as large as one would look at them.
    return 2 * seen - Math.abs(Math.log(largest / 0.4)) - (close < 0.5 ? 3 * (0.5 - close) : 0) - (beside < 0.3 ? 2 * (0.3 - beside) : 0) - covered;
  };
  let best = null;
  for (const i of [0, Math.floor(times.length / 2), times.length - 1]) {
    const ends = levelAt(along.view, eyes[i]).horizon;
    for (const y of [0.03, 0.05, 0.075, 0.1, 0.14, 0.18, 0.24, 0.32, 0.42].map((v) => ends + v)) for (const x of [0.5, 0.38, 0.62, 0.26, 0.74]) {
      const { side, far } = toGroundFrom(along.view, eyes[i], x, y, aspect);
      const points = judge({ side, far }) - 0.15 * Math.abs(x - 0.5);
      if (far < 60 && (!best || points > best.points + 1e-9)) best = { points, side, far };
    }
  }
  if (best) return { side: best.side, far: best.far };
  // The camera never looks at the ground: four metres ahead of it.
  const [e] = eyes;
  return { side: e.x + 4 * Math.sin((e.yaw ?? 0) * RAD), far: Math.max(NEAR, e.z + 4 * Math.cos((e.yaw ?? 0) * RAD)) };
}
