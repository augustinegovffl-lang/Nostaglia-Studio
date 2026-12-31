// A first guess where the joints of somebody in a flat picture are, so that nobody has to put every point there by hand. It looks at the outline, and for
// two eyes: the neck is below them, where the outline gets narrow, the legs begin where the gap between them ends, and a hand is as far from its shoulder as
// one can go. That is right for somebody who stands there with everything in sight. For everybody else the points are at least somewhere on the body, and
// one drags them from there. Only numbers in and out, no page.
import { clamp } from './moves.js';
import { isAside, lineOf } from './joints.js';

const TALL = 260; // rows in which the outline is looked at
const mean = (list) => list.reduce((s, v) => s + v, 0) / Math.max(1, list.length);
const partOf = (list, k) => { const all = [...list].sort((a, b) => a - b); return all[Math.min(all.length - 1, Math.floor(k * all.length))] ?? 0; };
const middleOf = (list) => partOf(list, 0.5);
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// A smaller copy: { on, light, w, h }, on: 1 where there is something, light: how bright it is, 0 to 1. Only the largest piece of it, because dots and
// shadows beside somebody are not a part of them.
function smaller({ data, width, height }) {
  const s = Math.min(1, TALL / height);
  const [w, h] = [Math.max(1, Math.round(width * s)), Math.max(1, Math.round(height * s))];
  const all = new Uint8Array(w * h);
  const light = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    let [sum, much] = [0, 0];
    for (const v of [0.17, 0.5, 0.83]) for (const u of [0.17, 0.5, 0.83]) {
      const k = (Math.min(height - 1, Math.floor((y + v) / s)) * width + Math.min(width - 1, Math.floor((x + u) / s))) * 4;
      sum += data[k + 3] * (0.3 * data[k] + 0.59 * data[k + 1] + 0.11 * data[k + 2]);
      much += data[k + 3];
    }
    all[y * w + x] = much > 9 * 110 ? 1 : 0;
    light[y * w + x] = much ? sum / much / 255 : 1;
  }
  const of = new Int32Array(w * h).fill(-1);
  let [best, most] = [-1, 0];
  for (let i = 0; i < w * h; i += 1) {
    if (!all[i] || of[i] >= 0) continue;
    const queue = [i];
    of[i] = i;
    for (let q = 0; q < queue.length; q += 1) for (const n of beside(queue[q], w, h)) if (all[n] && of[n] < 0) { of[n] = i; queue.push(n); }
    if (queue.length > most) [best, most] = [i, queue.length];
  }
  return { on: Uint8Array.from(of, (v) => (v === best && best >= 0 ? 1 : 0)), light, w, h };
}
function beside(i, w, h) { const x = i % w; return [x + 1 < w ? i + 1 : -1, x > 0 ? i - 1 : -1, i + w < w * h ? i + w : -1, i - w].filter((n) => n >= 0); }
// The stretches of a row in which there is something: [[from, to], …].
function rowsOf({ on, w, h }) {
  return Array.from({ length: h }, (_, y) => {
    const list = [];
    for (let x = 0; x < w; x += 1) if (on[y * w + x]) { if (x && on[y * w + x - 1]) list.at(-1)[1] = x; else list.push([x, x]); }
    return list;
  });
}
const wideOf = ([a, b]) => b - a + 1;
const midOf = ([a, b]) => (a + b) / 2;

// Two eyes: dark spots of the same size beside each other with something lighter around them, not too far down. Gives [[x, y], [x, y]] in points, the left
// one first, or null.
function twoEyes({ on, light, w, h }, rows) {
  const spots = [];
  for (const r of [1.6, 2.4, 3.4, 4.8, 6.8]) {
    const [disc, ring] = [[], []];
    const wide = Math.ceil(r * 1.9);
    for (let y = -wide; y <= wide; y += 1) for (let x = -wide; x <= wide; x += 1) { const d = Math.hypot(x, y); if (d <= r * 0.7) disc.push(y * w + x); else if (d >= r * 1.4 && d <= r * 1.9) ring.push(y * w + x); }
    const few = Math.floor(0.22 * ring.length); // so many of those around it may be dark as well, such as a lid or a brow
    for (let y = wide; y < Math.min(h - wide, 0.75 * h); y += 1) for (let x = wide; x < w - wide; x += 1) {
      const i = y * w + x;
      if (!on[i] || light[i] > 0.5) continue;
      let dark = 0;
      for (const d of disc) dark += light[i + d];
      dark /= disc.length;
      if (dark > 0.45) continue;
      let not = 0;
      for (const d of ring) if (!on[i + d] || light[i + d] < dark + 0.16) { not += 1; if (not > few) break; }
      if (not <= few) spots.push({ x, y, r, much: partOf(ring.map((d) => (on[i + d] ? light[i + d] : 0)), 0.22) - dark });
    }
  }
  // Only the best one of each place.
  spots.sort((a, b) => b.much - a.much);
  const single = [];
  for (const s of spots) if (!single.some((o) => far([s.x, s.y], [o.x, o.y]) < 1.5 * Math.max(s.r, o.r))) { single.push(s); if (single.length > 40) break; }
  let best = null;
  for (const a of single) for (const b of single) {
    const [dx, dy, r] = [b.x - a.x, Math.abs(b.y - a.y), Math.max(a.r, b.r)];
    if (dx < 2.2 * r || dx > 16 * r || dy > 0.35 * dx || r > 2.2 * Math.min(a.r, b.r)) continue;
    const y = (a.y + b.y) / 2;
    const run = rows[Math.round(y)].find(([p, q]) => p <= a.x && q >= b.x);
    if (!run) continue;
    const off = Math.abs((a.x + b.x) / 2 - midOf(run)) / (wideOf(run) / 2);
    const good = Math.min(a.much, b.much) * (1 - dy / (0.5 * dx)) * (1 - 0.5 * off) * Math.sqrt(Math.min(a.r, b.r) / r);
    if (good > 0.1 && (!best || good > best.good)) best = { good, eyes: [[a.x, a.y], [b.x, b.y]] };
  }
  return best?.eyes ?? null;
}

// An arm lies between two lines, or between a line and the end of the picture. Here its elbow gets to the middle between them, because behind it there can be
// a rucksack or the body, and then the outline says nothing. A pattern on the sleeve can have lines as well, so all of them have to agree about how wide the
// arm is. arm: its three points, in points of the picture, half: about how thick it is, ink: the colour of the lines. Gives { points, behind }.
function amid({ data, width, height }, arm, half, ink) {
  const most = 2.6 * half;
  // How far it is to the next line, or to where nothing is.
  const line = ([x, y], [u, v], end = most) => {
    for (let r = 1; r < end; r += 1) {
      const k = (clamp(Math.round(y + v * r), 0, height - 1) * width + clamp(Math.round(x + u * r), 0, width - 1)) * 4;
      if (data[k + 3] < 110 || (data[k] - ink[0]) ** 2 + (data[k + 1] - ink[1]) ** 2 + (data[k + 2] - ink[2]) ** 2 < 3000) return r;
    }
    return null;
  };
  let elbow = arm[1];
  let thick = half;
  for (let round = 0; round < 3; round += 1) {
    const found = [];
    for (const [from, to, parts] of [[arm[0], elbow, [0.55, 0.64, 0.73, 0.82, 0.91]], [elbow, arm[2], [0.09, 0.18, 0.27, 0.36, 0.45]]]) {
      const long = far(from, to) || 1;
      const side = [-(to[1] - from[1]) / long, (to[0] - from[0]) / long];
      for (const k of parts) {
        const p = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
        const [one, two] = [line(p, side), line(p, side.map((v) => -v))];
        if (one !== null && two !== null) found.push({ wide: one + two, off: side.map((v) => (v * (one - two)) / 2) });
      }
    }
    const wide = middleOf(found.map((f) => f.wide));
    const same = found.filter((f) => Math.abs(f.wide - wide) < 0.22 * wide);
    if (same.length < 6 || wide < 1.1 * half || wide > 3.4 * half) break;
    thick = wide / 2;
    elbow = elbow.map((v, i) => v + middleOf(same.map((f) => f.off[i])));
  }
  if (far(elbow, arm[1]) > 1.3 * half) elbow = arm[1];
  // Where the arm begins: the first line that one gets to on the way from the elbow past the shoulder. When somebody holds an arm up or to the side, and that
  // line is not past the shoulder, then it is the one of a collar or a scarf, and the arm lies behind the body.
  const long = far(arm[0], elbow) || 1;
  const way = [(arm[0][0] - elbow[0]) / long, (arm[0][1] - elbow[1]) / long];
  const start = 0.6 * long;
  const ends = middleOf([-0.4, 0, 0.4].map((k) => line([elbow[0] + way[0] * start - way[1] * k * thick, elbow[1] + way[1] * start + way[0] * k * thick], way, long - start + 1.6 * thick) ?? Infinity)) - (long - start);
  const hangs = -way[1] > 0.64;
  if (hangs && ends < 0.95 * thick) { const back = Math.min(0.95 * thick - ends, 0.7 * thick, 0.25 * long); return { points: [arm[0].map((v, i) => v - way[i] * back), elbow, arm[2]], behind: false }; }
  return { points: [arm[0], elbow, arm[2]], behind: !hangs && ends < 0.5 * thick };
}

// The same for a picture without lines, such as a photo of a doll. There only the end of the picture tells something. Where air is on both sides of the arm
// one sees how thick it is, and so far away from the outside its elbow and its shoulder belong as well.
function fromOutside({ data, width, height }, arm, half) {
  const air = ([x, y], [u, v]) => { for (let r = 1; r < 3 * half; r += 1) { const [a, b] = [Math.round(x + u * r), Math.round(y + v * r)]; if (a < 0 || b < 0 || a >= width || b >= height || data[(b * width + a) * 4 + 3] < 110) return r; } return null; };
  const looks = (from, to, parts) => {
    const long = far(from, to) || 1;
    const side = [-(to[1] - from[1]) / long, (to[0] - from[0]) / long];
    return parts.map((k) => { const p = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]; return { side, one: air(p, side), two: air(p, side.map((v) => -v)) }; });
  };
  const wides = looks(arm[1], arm[2], [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]).filter((s) => s.one !== null && s.two !== null).map((s) => (s.one + s.two) / 2);
  if (wides.length < 3) return arm;
  const thick = clamp(middleOf(wides), 0.5 * half, 2.2 * half);
  const by = ({ one, two }) => (one !== null && two !== null ? (one - two) / 2 : one !== null ? one - thick : two !== null ? thick - two : null);
  const moved = (point, list) => { const all = list.map((s) => ({ side: s.side, by: by(s) })).filter((s) => s.by !== null); if (all.length < 3) return point; return point.map((v, i) => v + clamp(middleOf(all.map((s) => s.by * s.side[i])), -1.2 * thick, 1.2 * thick)); };
  let [shoulder, elbow] = arm;
  for (let round = 0; round < 3; round += 1) {
    elbow = moved(elbow, [...looks(shoulder, elbow, [0.6, 0.7, 0.8, 0.9]), ...looks(elbow, arm[2], [0.1, 0.2, 0.3, 0.4])]);
    shoulder = moved(shoulder, looks(shoulder, elbow, [0.1, 0.2, 0.3, 0.4]));
  }
  return far(shoulder, arm[0]) < 2.2 * thick && far(elbow, arm[1]) < 2.2 * thick ? [shoulder, elbow, arm[2]] : arm;
}

// picture: { data, width, height }. eyes: the ones that somebody has marked, as in eyes.js. turn: which way it looks, when that is known. known: the top of
// the head, the neck and the hips, as far as somebody has shown where they are, in parts of the picture.
// Gives joints as they are saved, see joints.js, or null when there is nobody.
export function guessJoints(picture, { eyes = [], turn = null, known = {} } = {}) {
  const shape = smaller(picture);
  const { on, w, h } = shape;
  const rows = rowsOf(shape);
  const [top, bottom] = [rows.findIndex((r) => r.length), rows.findLastIndex((r) => r.length)];
  if (top < 0 || bottom - top < 12) return null;
  const tall = bottom - top + 1;
  const at = (part) => clamp(Math.round(top + part * tall), top, bottom);
  const given = Object.fromEntries(Object.entries(known).map(([k, [x, y]]) => [k, [x * w - 0.5, y * h - 0.5]]));
  const look = eyes.length ? eyes.map((e) => [e.x * w - 0.5, e.y * h - 0.5]) : twoEyes(shape, rows) ?? [];
  const eye = look.length ? [mean(look.map((p) => p[0])), mean(look.map((p) => p[1]))] : null;

  // ---------- Head and neck ----------
  // The stretch in the middle, always the one that goes on from the one before: from the eyes up and down, or from the top of the head.
  const core = [];
  const follow = (from, to, start) => {
    let before = start;
    for (let y = from; y !== to; y += Math.sign(to - from)) {
      const shared = ([a, b]) => (before ? Math.min(b, before[1]) - Math.max(a, before[0]) : b - a);
      if (rows[y].length) before = rows[y].reduce((best, r) => (shared(r) > shared(best) ? r : best));
      core[y] = before;
    }
  };
  const seenAt = eye && rows[clamp(Math.round(eye[1]), top, bottom)].find(([a, b]) => a <= eye[0] && b >= eye[0]);
  if (seenAt) { follow(Math.round(eye[1]), bottom + 1, seenAt); follow(Math.round(eye[1]), top - 1, seenAt); } else follow(top, bottom + 1, null);
  const coreAt = (y) => core[clamp(Math.round(y), top, bottom)];
  const wide = (y) => wideOf(coreAt(y));
  // Ears and horns are no part of how high the head goes.
  const crown = !seenAt ? top : middleOf(Array.from({ length: 9 }, (_, i) => { const x = clamp(Math.round(eye[0] + ((i - 4) / 10) * wideOf(seenAt)), 0, w - 1); for (let y = top; y < bottom; y += 1) if (on[y * w + x]) return y; return top; }));
  // On both sides: how far the outline goes in between what is above and what is below. That is the neck, and the more so the better. Where nothing is
  // known about the eyes, both sides have to do that together.
  const [first, last] = seenAt ? [eye[1] + 0.3 * (eye[1] - crown), Math.min(at(0.8), eye[1] + 1.9 * (eye[1] - crown))].map(Math.round) : [at(0.08), at(0.72)];
  const dents = [0, 1].map((side) => {
    const out = (y) => middleOf([-2, -1, 0, 1, 2].map((d) => coreAt(y + d)[side])) * (side ? 1 : -1); // one torn row isn't a neck
    const below = Math.round(0.22 * tall);
    let above = -Infinity;
    for (let y = seenAt ? Math.round((eye[1] + crown) / 2) : top; y < first; y += 1) above = Math.max(above, out(y));
    return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => { const y = first + i; above = Math.max(above, out(y)); let under = -Infinity; for (let v = y; v <= Math.min(bottom, y + below); v += 1) under = Math.max(under, out(v)); return Math.min(above, under) - out(y); });
  });
  const usually = seenAt ? eye[1] + 0.85 * (eye[1] - crown) : null;
  const near = (y) => (usually === null ? 1 : Math.exp(-(((y - usually) / (0.9 * (eye[1] - crown))) ** 2)));
  let neck = null;
  for (let i = 0; i < dents[0].length; i += 1) {
    const [l, r] = dents.map((d) => d[i]);
    const y = first + i;
    const much = (seenAt ? l + r : 2 * Math.min(l, r)) * near(y);
    if (much > 0.024 * tall && (!neck || much > neck.much)) neck = { i, y, much, l, r };
  }
  let across = null; // where it is from left to right
  if (neck) {
    // The middle of it, when it is a longer one.
    let [a, b] = [neck.i, neck.i];
    const same = (i) => dents[0][i] + dents[1][i] > 0.92 * (neck.l + neck.r);
    while (a > 0 && same(a - 1)) a -= 1;
    while (b < dents[0].length - 1 && same(b + 1)) b += 1;
    const y = first + (a + b) / 2;
    if (Math.min(neck.l, neck.r) > 0.35 * Math.max(neck.l, neck.r)) across = midOf(coreAt(y));
    neck = y;
  } else {
    // A head that sits right on the shoulders, as on somebody made of blocks: there it suddenly gets wider.
    let jump = null;
    const few = Math.max(2, Math.round(0.02 * tall));
    for (let y = first; y <= Math.min(last, at(0.6)); y += 1) { const much = wide(y + few) / wide(y); if (much > 1.2 && (!jump || much > jump.much)) jump = { y, much }; }
    neck = jump ? jump.y + few / 2 : usually ?? at(0.28);
  }
  if (given.neck) [across, neck] = given.neck;
  const ofHead = Array.from({ length: Math.max(1, Math.round((seenAt ? eye[1] : neck) - crown)) }, (_, i) => coreAt(crown + i));
  const head = middleOf(ofHead.slice(Math.floor(ofHead.length * 0.2)).map(midOf));
  const headWide = Math.max(...ofHead.map(wideOf)) / 2;
  across ??= head;
  const looks = turn ?? (!eye ? 0 : look.length === 1 ? 90 * (Math.sign(eye[0] - head) || 1) : Math.abs(eye[0] - head) > 0.3 * headWide ? 45 * Math.sign(eye[0] - head) : 0);
  const aside = isAside(looks);

  // ---------- Legs ----------
  // The gap between them, from a little above the ground upwards, as long as it goes on.
  const gapsAt = (y) => rows[y].slice(1).map((r, i) => [rows[y][i][1] + 1, r[0] - 1]);
  const line = given.hips ? (across + given.hips[0]) / 2 : across;
  let gap = null;
  for (let y = at(0.93); y > at(0.8) && !gap; y -= 1) {
    const list = gapsAt(y).filter((g) => wideOf(g) >= 2 && Math.abs(midOf(g) - line) < 0.18 * tall).sort((a, b) => Math.abs(midOf(a) - line) - Math.abs(midOf(b) - line));
    if (list.length) gap = { y, at: list[0] };
  }
  let crotch = null;
  const between = new Map();
  if (gap) {
    const goOn = (y, now) => gapsAt(y).find((g) => Math.min(g[1], now[1]) - Math.max(g[0], now[0]) >= 0);
    let [y, now] = [gap.y, gap.at];
    between.set(y, now);
    for (let next; y > neck + 0.12 * tall && (next = goOn(y - 1, now)); between.set(y, now)) { y -= 1; now = next; }
    crotch = { y, x: midOf(now) };
    [y, now] = [gap.y, gap.at];
    for (let next; y < bottom && (next = goOn(y + 1, now)); between.set(y, now)) { y += 1; now = next; }
    // Shoes that touch each other are parted below the place where the gap ends.
    for (now = midOf(now), y += 1; y <= bottom; y += 1) between.set(y, [now + 0.5, now - 0.5]);
  }
  const long = bottom - neck;
  const parted = crotch && gap.y - crotch.y > 0.06 * tall; // otherwise there is only something between the shoes
  const fits = parted && crotch.y < neck + 0.8 * long && crotch.y > neck + 0.2 * long;
  // A leg turns around a point that is about half of its own width above the end of the gap.
  const thigh = fits ? middleOf([0.2, 0.3, 0.4, 0.5].flatMap((k) => { const y = Math.round(crotch.y + k * (gap.y - crotch.y)); const g = between.get(y); return g ? rows[y].filter((r) => r[1] === g[0] - 1 || r[0] === g[1] + 1).map(wideOf) : []; })) / 2 : 0;
  let hips = [0, fits ? crotch.y - clamp(0.9 * thigh, 0.015 * tall, 0.05 * tall) : neck + 0.5 * long];
  // From the front the gap between the legs is in the middle of the body, whatever somebody carries on one side.
  hips[0] = fits && !aside ? 0.7 * crotch.x + 0.3 * across : aside ? midOf(coreAt(hips[1])) : across;
  if (given.hips) hips = given.hips;
  const hipsAt = hips[1];
  // One leg: the stretch beside the gap, in the middle of which it goes down. side: -1 is the one on the left of the picture.
  const legOf = (side) => {
    const free = (y) => {
      const g = between.get(Math.round(y));
      const list = rows[clamp(Math.round(y), top, bottom)];
      if (!g) return null;
      if (g[0] > g[1]) { const r = list.find(([a, b]) => a <= g[0] && b >= g[1]) ?? (side < 0 ? list[0] : list.at(-1)); return !r ? null : side < 0 ? [r[0], Math.min(r[1], g[1])] : [Math.max(r[0], g[0]), r[1]]; }
      return side < 0 ? list.findLast((r) => r[1] < g[0]) : list.find((r) => r[0] > g[1]);
    };
    // Above the gap it goes as far out as it does below, because there a hand or a coat can be beside it.
    const lower = parted ? free(crotch.y + 0.25 * (gap.y - crotch.y)) : null;
    const strip = (y) => {
      const own = free(y);
      if (own) return own;
      const r = coreAt(y);
      if (aside) return r;
      const inner = parted ? crotch.x : hips[0];
      const slack = 0.02 * tall;
      return side < 0 ? [Math.max(r[0], lower ? lower[0] - slack : r[0]), inner] : [inner, Math.min(r[1], lower ? lower[1] + slack : r[1])];
    };
    // Where its shoe begins it gets wider.
    const usual = middleOf([0.35, 0.45, 0.55, 0.65].map((k) => wideOf(strip(hipsAt + k * (bottom - hipsAt)) ?? [0, 0])));
    let low = bottom; // where this foot ends, because one of them often stands a little further back
    if (gap) { low = gap.y; for (let r = free(low), next; r && low < bottom && (next = free(low + 1)) && Math.min(next[1], r[1]) >= Math.max(next[0], r[0]); r = next) low += 1; }
    let ankle = Math.round(low - 0.035 * tall);
    while (ankle > low - 0.16 * tall && wideOf(strip(ankle) ?? [0, 0]) > 1.12 * usual) ankle -= 1;
    const x = (y) => midOf(strip(y) ?? coreAt(y));
    const knee = (hipsAt + ankle) / 2;
    const hip = x(Math.min(knee, hipsAt + 0.05 * tall));
    return [[hip, hipsAt], [x(knee), knee], [x(ankle), Math.min(ankle + 0.01 * tall, low)]];
  };

  // ---------- Arms ----------
  const trunk = Math.max(4, hipsAt - neck);
  const middle = (y) => across + (hips[0] - across) * clamp((y - neck) / trunk);
  const shoulderAt = neck + 0.18 * trunk;
  // Half of how wide the body is by itself: where it is narrow, because at some places the arms are a part of the same stretch.
  const halves = [-1, 1].map((side) => partOf(Array.from({ length: 13 }, (_, i) => { const y = neck + (0.3 + i * 0.045) * trunk; return Math.max(0, (coreAt(y)[side < 0 ? 0 : 1] - middle(y)) * side); }), 0.25));
  const plain = Math.max(2, Math.min(...halves));
  // An arm with air around it: everything beside the body, and above the shoulders whatever isn't the head. From the shoulder on, the hand is where one
  // can go furthest.
  function freeArm(side) {
    const isArm = new Uint8Array(w * h);
    const [from, to] = [Math.max(top, Math.round(neck - 1.2 * trunk)), Math.min(bottom, Math.round(hipsAt + 0.55 * trunk))];
    for (let y = from; y <= to; y += 1) for (const r of rows[y]) {
      // Where the head is in the same stretch, the arm begins beside that.
      const head_ = y < neck && r[0] <= coreAt(y)[1] && r[1] >= coreAt(y)[0];
      const least = head_ ? 1.06 * plain + Math.max(0, 1.08 * headWide + (head - across) * side - 1.06 * plain) * clamp((neck - y) / (0.3 * trunk)) : 1.06 * plain;
      for (let x = r[0]; x <= r[1]; x += 1) if ((x - middle(y)) * side > least) isArm[y * w + x] = 1;
    }
    const how = new Float32Array(w * h).fill(-1);
    const came = new Int32Array(w * h).fill(-1);
    let list = [];
    for (let y = Math.round(neck); y <= neck + 0.45 * trunk; y += 1) { const x = Math.round(middle(y) + side * (1.06 * plain + 1)); const i = y * w + x; if (x >= 0 && x < w && isArm[i] && how[i] < 0) { how[i] = Math.abs(y - shoulderAt); list.push(i); } }
    list.sort((a, b) => how[a] - how[b]);
    let tip = -1;
    // Step by step, straight and slanted by turns, so that it is about as far as with a ruler.
    for (let round = 0; list.length; round += 1) {
      const next = [];
      for (const i of list) {
        if (tip < 0 || how[i] > how[tip]) tip = i;
        const x = i % w;
        const more = round % 2 ? [i + w + 1, i + w - 1, i - w + 1, i - w - 1].filter((n) => Math.abs((n % w) - x) === 1) : [];
        for (const n of [...beside(i, w, h), ...more]) if (n >= 0 && n < w * h && isArm[n] && how[n] < 0) { how[n] = how[i] + (Math.abs((n % w) - x) === 1 && Math.abs(n - i) !== 1 ? 1.414 : 1); came[n] = i; next.push(n); }
      }
      list = next;
    }
    if (tip < 0 || how[tip] < 0.5 * trunk) return null;
    const path = [];
    for (let i = tip; i >= 0; i = came[i]) path.push([i % w, Math.floor(i / w)]);
    // The middle of the arm beside a point of that way. half: about how thick the arm is there.
    const half = clamp(0.3 * plain, 0.022 * tall, 0.055 * tall);
    const inside = ([px, py]) => { const all = []; for (let y = Math.max(0, Math.floor(py - 2 * half)); y <= Math.min(h - 1, py + 2 * half); y += 1) for (let x = Math.max(0, Math.floor(px - 2 * half)); x <= Math.min(w - 1, px + 2 * half); x += 1) { const i = y * w + x; if (isArm[i] && Math.hypot(x - px, y - py) < 2 * half && Math.abs(how[i] - how[Math.round(py) * w + Math.round(px)]) < 0.8 * half) all.push([x, y]); } return all.length ? [mean(all.map((p) => p[0])), mean(all.map((p) => p[1]))] : [px, py]; };
    const shoulder = [middle(shoulderAt) + side * 0.84 * plain, shoulderAt];
    const last = Math.min(path.length - 1, Math.round(1.25 * half));
    const more = far(shoulder, path.at(-1)); // from the shoulder to where the arm leaves the body
    const elbow = Math.min(path.length - 1, Math.round(last + (path.length - 1 - last + more) / 2));
    return [shoulder, inside(path[elbow]), inside(path[last])];
  }
  const armOf = (side) => {
    const free = freeArm(side);
    if (free) return free;
    // Right beside the body: the hand ends where the outline gets much narrower, and that step is as wide as what one sees of the hand.
    const reach = (y) => { const list = rows[clamp(Math.round(y), top, bottom)]; return list.length ? Math.max(0, ((side < 0 ? list[0][0] : list.at(-1)[1]) - middle(y)) * side) : 0; };
    let drop = null;
    for (let y = Math.round(neck + 0.55 * trunk); y < Math.min(bottom - 0.12 * tall, hipsAt + 0.22 * tall); y += 1) {
      const by = reach(y) - reach(y + Math.max(2, Math.round(0.018 * tall)));
      if (by > 0.018 * tall && (!drop || by > drop.by)) drop = { y, by };
    }
    const half = drop ? clamp(0.54 * drop.by, 0.022 * tall, 0.07 * tall) : Math.max(2, clamp(0.36 * plain, 0.02 * tall, 0.06 * tall));
    const end = drop ? drop.y - 0.8 * half : hipsAt;
    // With air between the arm and the body it is as thick as that stretch.
    const spot = (y) => {
      const list = rows[clamp(Math.round(y), top, bottom)];
      const r = side < 0 ? list[0] : list.at(-1);
      if (list.length > 1 && r && wideOf(r) < 0.13 * tall) return [midOf(r), y];
      return [middle(y) + side * (reach(y) - half), y];
    };
    return [[middle(shoulderAt) + side * Math.max(0.5 * plain, Math.min(reach(shoulderAt) - half, plain)), shoulderAt], spot((shoulderAt + end) / 2), spot(end)];
  };
  // From the side the nearer arm lies over the body. What sticks out in front of it is the other one.
  const nearArm = () => { const x = (y) => midOf(coreAt(y)); const end = Math.min(bottom, hipsAt - 0.01 * tall); const s = Math.sign(looks); return [[x(shoulderAt), shoulderAt + 0.04 * trunk], [x((shoulderAt + end) / 2) - 0.12 * plain * s, (shoulderAt + end) / 2], [x(end) + 0.2 * plain * s, end]]; };
  const farArm = () => { const arm = freeArm(Math.sign(looks)); if (arm) arm[0][0] = middle(shoulderAt); return arm; };

  const ink = lineOf(picture, Uint8Array.from({ length: picture.width * picture.height }, (_, i) => (picture.data[i * 4 + 3] > 110 ? 1 : 0)))?.colour;
  const amidst = (arm) => {
    if (!arm) return arm;
    const s = picture.height / h;
    const [large, half] = [arm.map((p) => p.map((v) => (v + 0.5) * s - 0.5)), clamp(0.3 * plain, 0.022 * tall, 0.055 * tall) * s];
    const { points, behind } = ink ? amid(picture, large, half, ink) : { points: fromOutside(picture, large, half) };
    return Object.assign(points.map((p) => p.map((v) => (v + 0.5) / s - 0.5)), { behind: !!behind });
  };
  const part = ([x, y]) => [(x + 0.5) / w, (y + 0.5) / h].map((v) => Math.round(v * 1e4) / 1e4);
  // Somebody who looks at the viewer has their left arm on the right side of the picture. From the side the nearer ones are the right ones, when they look to
  // the right.
  const of = (arm, leg) => ({ ...(arm && { arm: Object.assign(arm.map(part), { behind: arm.behind }) }), ...(leg && { leg: leg.map(part) }) });
  const plainly = ({ arm, ...rest }) => ({ ...(arm && { arm: [...arm] }), ...rest });
  const nearer = looks > 0 ? 'right' : 'left';
  const other = nearer === 'right' ? 'left' : 'right';
  const [one, two] = [legOf(-1), legOf(1)];
  const limbs = !aside ? { right: of(amidst(armOf(-1)), one), left: of(amidst(armOf(1)), two) }
    : { [nearer]: of(amidst(nearArm()), looks > 0 ? one : two), [other]: of(farArm(), parted ? (looks > 0 ? two : one) : null) };
  const behind = !aside ? [['right arm', limbs.right.arm], ['left arm', limbs.left.arm]].filter(([, a]) => a?.behind).map(([l]) => l) : [];
  return { ...(behind.length && { behind }), turn: looks, top: known.top ?? part([head, crown]), neck: known.neck ?? part([across, neck]), hips: known.hips ?? part(hips), left: plainly(limbs.left), right: plainly(limbs.right) };
}
