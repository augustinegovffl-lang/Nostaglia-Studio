// Somebody's picture in the picture of a vehicle: behind its door, with everything below hidden, so that they sit in it. Both files stay as they are. What
// comes out is a picture of its own, and how it was put together is kept with it (asset.joined), so that it can be changed at any time.
//
// Only numbers in and out, no page, so tests can look at it. Everything is measured in heights of the vehicle's picture, from its upper left corner:
//   { x, y, size, tilt, turn, cut, front }
//   x, y: the middle of the other picture.   size: how high that is.   tilt: in degrees, clockwise.   turn: mirrored.
//   cut: below this line nothing of them is seen.   front: they are in front of the vehicle instead of behind it.
const RAD = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const round = (v) => Math.round(v * 1e5) / 1e5;
const middle = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

// What is saved with the picture that comes out. who and in: { profile, asset, file }, the two files of the library, and in file the name of the picture that was
// taken from each, see "Touched up later". high: how tall the picture is, in heights of the picture of the vehicle, so that this stays as large as it was when
// somebody is seated anew.
export function cleanJoined(j) {
  if (!j || typeof j !== 'object') return null;
  const number = (v, least, most, usual) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? round(clamp(Number(v), least, most)) : usual);
  const named = (name) => typeof name === 'string' && /^\w[\w.-]{0,160}$/.test(name) && { file: name };
  const file = (f) => (/^[\w-]{1,40}$/.test(f?.profile ?? '') && /^[\w-]{1,40}$/.test(f?.asset ?? '') ? { profile: f.profile, asset: f.asset, ...named(f.file) } : null);
  const [who, into] = [file(j.who), file(j.in)];
  if (!who || !into) return null;
  const high = number(j.high, 0.05, 20, null);
  return { who, in: into, ...placeFrom(j, number), ...(high && { high }) };
}
function placeFrom(j, number) {
  return {
    x: number(j.x, -4, 8, 0.5), y: number(j.y, -4, 4, 0.3), size: number(j.size, 0.02, 8, 0.6), cut: number(j.cut, -4, 4, 1), ...(number(j.tilt, -90, 90, 0) && { tilt: number(j.tilt, -90, 90, 0) }),
    ...(j.turn === true && { turn: true }), ...(j.front === true && { front: true }),
  };
}

// ---------- Touched up later ----------
// Somebody may correct the cut-out of one of the two after they were put together. The picture of both is a file of its own, so it doesn't change by that. That
// is why it knows which picture of each file it was made of.
//   both: the picture of both, with joined and addedAt.   part: 'who' or 'in'.   asset: that one of the two files, as the library has it now.
export const shownOf = (asset) => asset.shown ?? asset.original?.[0]?.file;
// The picture of a file that is in it, or null when nobody knows that any more. Older ones don't say it. But the name of a cut says when it was made, see
// src/cut-out.js, and one that was made later can't be in it, so it was the step before. was: the same step before its colours were put right, see mendColours in
// src/shelf.js. The file itself and the copy that the app works with are the same picture.
export function pictureIn(both, part, asset) {
  const whole = asset.original?.[0]?.file;
  const { file } = both.joined[part];
  if (file) return file === whole ? asset.upright ?? whole : file;
  const later = (name) => /^cut-[0-9a-z]{8}/.test(name ?? '') && parseInt(name.slice(4, 12), 36) > Date.parse(both.addedAt);
  const steps = [...(asset.cuts ?? []).map((c) => c?.was ?? c?.file ?? asset.upright ?? whole), asset.cut?.was ?? shownOf(asset)];
  return steps.findLast((name) => !later(name)) ?? null;
}
// Whether the library has another picture of one of them now. One that has its background again doesn't count: nobody wants that in a seat.
const isTouchedUp = (both, part, asset) => !!asset.alpha && pictureIn(both, part, asset) !== shownOf(asset);
// The two files behind a picture of both: { who, in }, each { profile, asset }, or null when one of them is gone. library: all profiles with their files.
export function twoIn(library, { joined }) {
  const [who, into] = ['who', 'in'].map((part) => { const profile = library.find((p) => p.id === joined?.[part].profile); return { profile, asset: profile?.assets?.find((a) => a.id === joined[part].asset) }; });
  return who.asset && into.asset ? { who, in: into } : null;
}
// Which of the two were touched up since then: ['who'], ['in'], both of them or none.
export function touchedUp(library, both) {
  const two = twoIn(library, both);
  return two ? ['who', 'in'].filter((part) => isTouchedUp(both, part, two[part].asset)) : [];
}
// The same in words, for whoever looks at a video that still has the older one, see showKit in src/shelf.js.
export function whatIsNewer({ touched = null, paler = false }) {
  const names = touched && (touched.length > 1 ? `${touched.slice(0, -1).join(', ')} and ${touched.at(-1)}` : touched[0]);
  if (paler) return `Until now the app made the colours of ${names ?? 'this picture'} a little duller than they are in your ${touched?.length > 1 ? 'files' : 'file'}. In your library that is put right.`;
  return `You have ${names ? `touched up ${names}` : 'changed this file'} in your library since then.`;
}
// The picture of both that can be taken as it is: put together out of the same two files in the same place, and none of them was touched up since. all: the files
// of the vehicle.   now: as in joined.   first: the id of the one to take when there are several, otherwise it is the newest.
export function readyAboard(library, all, now, first = null) {
  const how = (j) => { const { high, who, in: into, ...place } = cleanJoined(j) ?? {}; return JSON.stringify([who?.profile, who?.asset, into?.profile, into?.asset, place]); };
  const same = all.filter((a) => a.joined && how(a.joined) === how(now) && !touchedUp(library, a).length);
  return same.find((a) => a.id === first) ?? same.at(-1) ?? null;
}

// ---------- Where the seat is ----------
// What of a picture is not see-through: { width, height, on(x, y) }. pixels: { data, width, height }, four numbers from 0 to 255 for each point.
const seenIn = ({ data, width, height }) => ({ width, height, on: (x, y) => x >= 0 && y >= 0 && x < width && y < height && data[(y * width + x) * 4 + 3] > 127 });
function boxOf({ width, height, on }) {
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) if (on(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}
// Where the body of a vehicle begins in each column, without what is thin and stands on it, such as a windscreen, a bar or an antenna: below it, at least a
// ninth of its height is there without a gap. And where the first thing at all begins.
function edges(seen, box) {
  const thick = Math.max(3, Math.round((box.y1 - box.y0) * 0.11));
  const body = [];
  const first = [];
  for (let x = box.x0; x < box.x1; x += 1) {
    let [run, at, top] = [0, null, null];
    for (let y = box.y0; y < box.y1 && at === null; y += 1) {
      if (seen.on(x, y)) { top ??= y; run += 1; if (run >= thick) at = y - run + 1; } else run = 0;
    }
    body.push(at);
    first.push(top);
  }
  return { body, first };
}
// The opening somebody sits in: the widest part in the middle of the vehicle where nothing stands on its body. { from, to, edge, floor }, in points.
export function openingOf(vehicle) {
  const seen = seenIn(vehicle);
  const box = boxOf(seen);
  if (!box) return null;
  const [long, tall] = [box.x1 - box.x0, box.y1 - box.y0];
  const { body, first } = edges(seen, box);
  const near = Math.max(2, Math.round(tall * 0.03));
  const free = body.map((y, i) => y !== null && y - first[i] <= near && i > long * 0.12 && i < long * 0.86);
  // Something thin, such as an antenna, doesn't end it. A step in the edge does, as between a door and what is behind it.
  const gap = Math.max(1, Math.round(long * 0.012));
  const step = tall * 0.05;
  const parts = [];
  for (let i = 0; i < long; i += 1) {
    if (!free[i]) continue;
    const last = parts.at(-1);
    if (last && i - last.to <= gap && Math.abs(body[i] - body[last.to - 1]) < step) last.to = i + 1; else parts.push({ from: i, to: i + 1 });
  }
  // How well somebody would sit there: wide, in the middle, and rather low. A flat bonnet or a bed is free too, but at an end.
  const heights = body.filter((y) => y !== null);
  const usual = middle(heights);
  const good = (p) => {
    const at = (p.from + p.to) / 2 / long;
    const low = middle(body.slice(p.from, p.to).filter((y) => y !== null));
    return Math.min(p.to - p.from, long * 0.42) * Math.exp(-(((at - 0.47) / 0.22) ** 2)) * (1 + clamp((low - usual) / tall, -0.3, 0.6));
  };
  const best = parts.filter((p) => p.to - p.from > long * 0.06).sort((a, b) => good(b) - good(a))[0] ?? { from: Math.round(long * 0.32), to: Math.round(long * 0.62), nowhere: true };
  const inside = body.slice(best.from, best.to).filter((y) => y !== null);
  const edge = inside.length ? middle(inside) : usual || box.y0 + tall * 0.4;
  // How far down the body goes there.
  const floors = [];
  for (let i = best.from; i < best.to; i += Math.max(1, Math.round(long * 0.01))) {
    let y = Math.round(edge) + 2;
    while (y < box.y1 && seen.on(box.x0 + i, y)) y += 1;
    floors.push(y);
  }
  return { from: box.x0 + best.from, to: box.x0 + best.to, edge, floor: floors.length ? middle(floors) : box.y1, long, box, sure: !best.nowhere };
}
// Where somebody sits in it, as a first guess that can be moved. vehicle, rider: pixels, both can be small copies. Both look to the right, as in most
// pictures from the side. turn: when the vehicle looks to the left.
export function guessAboard(vehicle, rider, { turn = false } = {}) {
  const place = openingOf(vehicle);
  const own = boxOf(seenIn(rider));
  if (!place || !own) return null;
  const H = vehicle.height;
  const [tall, wide] = [own.y1 - own.y0, own.x1 - own.x0];
  // Somebody who stands is three times as high as wide. What is as wide as it is high shows only the upper half, or somebody who sits already.
  const standing = clamp((tall / wide - 1.1) / 0.8);
  const { long, from, to, edge, floor } = place;
  const whole = clamp((to - from) * 1.75, 0.42 * long, 0.6 * long); // how high somebody who stands would be next to it
  const high = whole * (0.56 + 0.44 * standing);
  const size = (high * rider.height) / tall;
  // The seat is in the rear part of the opening, and its hips are a little below the edge of the door.
  const seat = turn ? to - 0.3 * (to - from) : from + 0.3 * (to - from);
  const hips = 0.92 + (0.55 - 0.92) * standing; // in parts of what is seen of the rider
  const top = edge + 0.07 * whole - hips * high;
  const k = size / rider.height;
  const across = ((own.x0 + own.x1) / 2 - rider.width / 2) * k;
  // Arms that reach forward make somebody wider to the front. What counts is where the body is: the middle of what is seen between chest and hips.
  let [sum, n] = [0, 0];
  const seen = seenIn(rider);
  for (let y = Math.round(own.y0 + tall * (hips - 0.12)); y < own.y0 + tall * hips; y += 1) for (let x = own.x0; x < own.x1; x += 1) if (seen.on(x, y)) { sum += x; n += 1; }
  const trunk = n ? ((sum / n - rider.width / 2) * k) : across;
  return {
    x: round((seat - (turn ? -trunk : trunk)) / H), y: round((top + (rider.height / 2 - own.y0) * k) / H), size: round(size / H), cut: round((edge + 0.3 * (floor - edge)) / H), ...(turn && { turn: true }), sure: place.sure,
  };
}

// ---------- Both as one picture ----------
// The corners of the other picture, and with them the whole that comes out: [left, top, right, bottom], in heights of the vehicle's picture.
export function cornersAboard({ x, y, size, tilt = 0 }, aspect) {
  const [c, s] = [Math.cos(tilt * RAD), Math.sin(tilt * RAD)];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const [a, b] = [(u * size * aspect) / 2, (v * size) / 2]; return [x + c * a - s * b, y + s * a + c * b]; });
}
export function frameAboard(place, vehicleAspect, riderAspect) {
  const all = cornersAboard(place, riderAspect);
  return [Math.min(0, ...all.map((p) => p[0])), Math.min(0, ...all.map((p) => p[1])), Math.max(vehicleAspect, ...all.map((p) => p[0])), Math.max(1, Math.min(place.cut, Math.max(...all.map((p) => p[1]))))];
}
// How many points the picture gets: none of the two loses any, as far as that makes sense. vehicle, rider: { width, height } of the files.
export function pointsAboard(place, vehicle, rider, most = 4096) {
  const [left, top, right, bottom] = frameAboard(place, vehicle.width / vehicle.height, rider.width / rider.height);
  const k = Math.min(Math.max(vehicle.height, Math.min(rider.height / place.size, vehicle.height * 3)), most / (right - left), most / (bottom - top));
  return { k, frame: [left, top, right, bottom], width: Math.max(1, Math.round((right - left) * k)), height: Math.max(1, Math.round((bottom - top) * k)) };
}
// Draws both. to: what a canvas is drawn with. k: points for one height of the vehicle, left and top: what is at its corner.
export function drawAboard(to, { vehicle, rider }, place, { k, frame: [left, top] }, { clear = true } = {}) {
  const { canvas } = to;
  const aspect = rider.width / rider.height;
  const inIt = () => {
    to.save();
    to.beginPath();
    to.rect(0, 0, canvas.width, Math.max(0, (place.cut - top) * k));
    to.clip();
    to.translate((place.x - left) * k, (place.y - top) * k);
    to.rotate((place.tilt ?? 0) * RAD);
    if (place.turn) to.scale(-1, 1);
    to.drawImage(rider, (-place.size * aspect * k) / 2, (-place.size * k) / 2, place.size * aspect * k, place.size * k);
    to.restore();
  };
  to.setTransform(1, 0, 0, 1, 0, 0);
  if (clear) to.clearRect(0, 0, canvas.width, canvas.height);
  Object.assign(to, { imageSmoothingEnabled: true, imageSmoothingQuality: 'high' });
  if (!place.front) inIt();
  to.drawImage(vehicle, -left * k, -top * k, (vehicle.width / vehicle.height) * k, k);
  if (place.front) inIt();
}

// ---------- What was marked in the two files ----------
// A point of the vehicle's picture, and of the other one, in parts of the whole that comes out.
export function toWhole({ frame: [left, top, right, bottom] }, place, vehicleAspect, riderAspect) {
  const out = ([x, y]) => [(x - left) / (right - left), (y - top) / (bottom - top)];
  const [c, s] = [Math.cos((place.tilt ?? 0) * RAD), Math.sin((place.tilt ?? 0) * RAD)];
  return {
    high: 1 / (bottom - top), // one height of the vehicle's picture, in heights of the whole
    ofVehicle: ([x, y]) => out([x * vehicleAspect, y]),
    ofRider: ([x, y]) => { const [a, b] = [(place.turn ? 0.5 - x : x - 0.5) * place.size * riderAspect, (y - 0.5) * place.size]; return out([place.x + c * a - s * b, place.y + s * a + c * b]); },
  };
}
export function wheelsAboard(wheels, points, place, vehicleAspect, riderAspect) {
  const to = toWhole(points, place, vehicleAspect, riderAspect);
  return (wheels ?? []).map((w) => { const [x, y] = to.ofVehicle([w.x, w.y]); return { x: round(x), y: round(y), r: round(w.r * to.high) }; });
}
// Their eyes, the way somebody has marked them, see eyes.js: moved, and with everything around the pupil as large, as tilted and the same way round.
export function eyesAboard(eyes, points, place, vehicleAspect, riderAspect) {
  const to = toWhole(points, place, vehicleAspect, riderAspect);
  const k = place.size * to.high;
  const [c, s] = [Math.cos((place.tilt ?? 0) * RAD), Math.sin((place.tilt ?? 0) * RAD)];
  const moved = ([x, y]) => { const u = place.turn ? -x : x; return [round((c * u - s * y) * k), round((s * u + c * y) * k)]; };
  return (eyes ?? []).map((e) => {
    const [x, y] = to.ofRider([e.x, e.y]);
    // The upper lid goes from the left to the right, and the lower one back.
    const [upper, lower] = [e.edge.slice(0, e.right + 1), e.edge.slice(e.right + 1)];
    const edge = (place.turn ? [...upper.reverse(), ...lower.reverse()] : e.edge).map(moved);
    return { ...e, x: round(x), y: round(y), rx: round(e.rx * k), ry: round(e.ry * k), edge };
  });
}
