// The same place, painted once more from where the viewer comes to stand.
//
// One picture shows the ground as well as it was seen from one spot. For whoever walks on for ten metres, the few points of it that showed the grass
// over there lie right at their feet, large and smeared. So a place can have more pictures, each of them seen from another spot: where the eyes were
// (x to the right, y above the usual height of the eyes, z ahead, in metres), where they looked (yaw, pitch in degrees) and how much they saw from
// below to above (fov). Every point of the place is shown by whichever picture saw it most like the viewer does now, and one goes over into the other
// while the viewer walks. From its own spot each of them comes out as it was painted, and the first moment of a scene stays as it is to the last point.
// While somebody looks calmly at a piece of ground, nothing goes over there: see steady.js for the spot from which that is judged.
//
// Only numbers and the shader, no drawing, so the app and the tests can use it too.
import { clamp, cropOf, FAR, focal, RAD, turned } from './moves.js';
import { STEADY } from './steady.js';
import { eyesOf } from './you.js';

export const MOST_NEARER = 19;

// How the eyes of a picture were turned: out of the directions of the world into theirs, row by row. Turned like a camera of three.js in the order YXZ.
export function turnOf({ yaw = 0, pitch = 0 }) {
  const [a, b] = [-yaw * RAD, pitch * RAD];
  const [c, s, d, e] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
  return [c, 0, -s, s * e, d, c * e, s * d, -e, c * d];
}
// How much of a wall one metre away is seen to one side and upwards, each as one by that. width, height: of the picture.
export const lensOf = ({ fov, width, height }) => { const tall = 1 / Math.tan((fov * RAD) / 2); return [(tall * height) / width, tall]; };
// Where nothing was painted any more, the hills of the outermost picture have to go on as high as they are at its edge: out of the first picture they would come
// at another height, and one would see a step in front of the sky. So the place goes on there as in an upright mirror, which stands just inside of that edge
// (on: 'right' or 'left'). As its normal on the ground, away from the picture, and 1 behind it. Nothing but zeros when the picture simply ends.
export function mirrorOf(n) {
  const side = { right: 1, left: -1 }[n.on] ?? 0;
  if (!side) return [0, 0, 0];
  const [wide, tall] = lensOf(n).map((v) => 1 / v);
  const at = (n.yaw ?? 0) * RAD + side * Math.atan((0.985 * wide) / (Math.cos((n.pitch ?? 0) * RAD) + tall * Math.abs(Math.sin((n.pitch ?? 0) * RAD))));
  return [side * Math.cos(at), side * Math.sin(at), side];
}

// One of them can go on beside the left or the right edge of the first picture (joins): painted from the same spot, and at that edge it shows the same. Where the first
// one only runs back as in a mirror, that one is seen instead, as if the first picture had been painted wider. Which one that is on the left and on the right, or -1.
export const joinsOf = (list) => ['left', 'right'].map((side) => list.findIndex((n) => n.joins === side));

// Which view of its place a scene has. A picture from another spot was painted for one of them, and with another one it doesn't fit any more.
export const viewKey = ({ background: b, view: v }) => [b.asset, b.zoom ?? 1, b.x ?? 0.5, b.y ?? 0.5, v.horizon, v.eye, v.fov].join(' ');

const NOT_SEEN = 6; // what is only made up counts as badly as that
// It goes into the shader of the place, see surroundings.js, and needs its from, cloudy(), toLight(), streaks() and missing().
export const NEARER = `
  precision highp sampler2DArray;
  uniform sampler2DArray nearer; // the other pictures of the place, one behind the other
  uniform int many; // how many there are
  uniform mat3 nearTurn[${MOST_NEARER}]; // out of the directions of the world into those of the eyes that saw it
  uniform vec3 nearSpot[${MOST_NEARER}]; // where these were
  uniform vec2 nearLens[${MOST_NEARER}]; // see lensOf
  uniform vec3 nearMirror[${MOST_NEARER}]; // see mirrorOf
  uniform vec2 joins; // see joinsOf
  ${STEADY}
  vec2 leafNearer(int i, vec2 p, float far); // see wind.js
  // Behind the mirror a point of the place lies where its image is. Back comes how far behind it, as an angle.
  float behind(int i, inout vec3 at) {
    vec3 n = vec3(nearMirror[i].x, 0., nearMirror[i].y), d = at - nearSpot[i];
    float past = max(0., dot(d, n));
    at -= 2. * past * n;
    return past / length(d);
  }
  vec3 turnedBack(int i, vec3 along) { vec3 n = vec3(nearMirror[i].x, 0., nearMirror[i].y); return along - 2. * dot(along, n) * n; }
  // How far inside of the edges of a picture a point of it is. The one with the mirror doesn't count.
  vec2 rimOf(int i, vec2 p) { return vec2(nearMirror[i].z == 0. ? min(p.x, 1. - p.x) : min(.5, nearMirror[i].z > 0. ? p.x : 1. - p.x), min(p.y, 1. - p.y)); }
  // How much of what lies beyond an edge of the first picture is only made up, out of how far beyond it that is, as an angle: all of it after four degrees.
  // The head of somebody who sits still moves a little all the time, and that shows a narrow strip there. Right beside its edge the picture goes on as it
  // is, so nobody sees where it ends. With another picture there, one would see a line from the hills down to the grass.
  float goesOn(float over) { return smoothstep(0., .07, over); }
  // The one that goes on beside that edge (joins) shows the same there, so it comes after half a degree. side: less than nothing to the left. As x how much of it
  // is seen that far beyond the edge, and as y which one it is.
  vec2 besideIt(float over, float side) { float i = side < 0. ? joins.x : joins.y; return vec2(i < 0. ? 0. : goesOn(8. * over), i); }
  // How far off a point of the place looks that was seen from the spot eyes: from how much another side, and by how much it is enlarged. judge: the spot
  // for which that counts, see judgeOf. px, py: how many points of the picture go by from one point of the screen to the next, for whoever sees it now.
  float amiss(vec3 at, vec3 eyes, vec3 judge, vec2 px, vec2 py) {
    float side = acos(clamp(dot(normalize(at - judge), normalize(at - eyes)), -1., 1.)) / .15;
    float sum = dot(px, px) + dot(py, py), d = px.x * py.y - px.y * py.x;
    float larger = max(0., -.5 * log2(max(1e-6, .5 * (sum - sqrt(max(0., sum * sum - 4. * d * d))))) + log2(length(at - from) / max(.05, length(at - judge))));
    return min(24., side * side + .5 * larger * larger);
  }
  // These pictures saw the ground flat as well, so blades and stones that stood upright lie on it as streaks. Whoever looks steeply down at it from another
  // spot gets only the colour of the ground from them, and the blades or the earth of a piece that was painted from above, as in ground().
  // i: which picture, p: where in it the point is.
  vec3 fromAbove(vec3 c, int i, vec2 p, vec3 at, vec3 atX, vec3 atY) {
    vec3 d = at - nearSpot[i];
    vec2 size = vec2(textureSize(nearer, 0)), gx = vec2(atX.x, -atX.z), gy = vec2(atY.x, -atY.z), u = vec2(d.x, -d.z) / max(1e-3, length(d.xz)), w = vec2(u.y, -u.x);
    // What one point of the screen covers on the ground, away from the eyes of that picture and across, and what one point of the picture does.
    vec2 has = vec2(length(vec2(dot(gx, u), dot(gy, u))), length(vec2(dot(gx, w), dot(gy, w))));
    float far = length(d), wide = 2. * far / (nearLens[i].y * size.y), longer_ = far / nearSpot[i].y;
    float flat_ = streaks(longer_ * has.y / has.x, at);
    if (flat_ <= 0.) return c;
    float n = max(0., log2(.2 / wide)), z = float(i);
    vec2 e = .75 * exp2(n) / size;
    vec3 low = toLight((2. * textureLod(nearer, vec3(p, z), n).rgb + textureLod(nearer, vec3(p + e, z), n).rgb + textureLod(nearer, vec3(p - e, z), n).rgb
      + textureLod(nearer, vec3(p + vec2(e.x, -e.y), z), n).rgb + textureLod(nearer, vec3(p - vec2(e.x, -e.y), z), n).rgb) / 6.);
    float second = kinds.y == 0. ? 0. : clamp((log((low.g + .0015) / (low.r + .0015)) - kinds.x) / kinds.y + .5, 0., 1.);
    vec2 had = max(vec2(.2 * longer_, .2), has);
    return mix(c, low * max(vec3(.04), 1. + missing(vec2(at.x, -at.z), vec4(gx, gy), vec4(u * had.x, w * had.y), 1., second)), flat_);
  }
  // c: how the first picture shows a point of the place, off: how far off that is, own: how much of it that picture really shows, and doesn't only go on
  // beyond it. beside: see besideIt. at: where the point is, atX, atY: how that changes from one point of the screen to the next. judge: see amiss. grain: a little unevenness, so
  // that two pictures don't meet along a line. blown: how far the wind takes the tips of the blades there, see wind.js. grass: how much of the point is grass, first in the
  // first picture, and afterwards in what is seen.
  vec3 fromNearer(vec3 c, float off, float own, vec2 beside, vec3 at, vec4 judge, vec3 atX, vec3 atY, float grain, vec2 blown, inout float grass) {
    // Where it was painted, the first picture stays alone, and what it really shows it only gives away step by step.
    float away = smoothstep(.15, 1.8, length(judge.xyz - vec3(0., lens.w, 0.))), gone = max(1. - own, away), alone = off - .8;
    vec3 size = vec3(textureSize(nearer, 0));
    off = mix(off + ${NOT_SEEN.toFixed(1)}, alone, own);
    // The one beside its edge comes before all others, and stays alone there just as long.
    int joined = int(beside.y);
    for (int n = beside.x > 0. ? -1 : 0; n < ${MOST_NEARER}; n += 1) {
      if (n >= many) break;
      if (n == joined) continue;
      int i = n < 0 ? joined : n;
      vec3 its_ = at, itsX = atX, itsY = atY;
      float past = behind(i, its_);
      if (past > 0.) { itsX = turnedBack(i, atX); itsY = turnedBack(i, atY); }
      vec3 q = nearTurn[i] * (its_ - nearSpot[i]);
      if (q.z > -.05) continue;
      vec2 p = .5 + .5 * vec2(q.x, -q.y) * nearLens[i] / -q.z, rim = rimOf(i, p);
      float inside = min(rim.x * size.x, rim.y * size.y) / (.13 * min(size.x, size.y));
      if (inside <= 0.) continue;
      vec3 qx = nearTurn[i] * itsX, qy = nearTurn[i] * itsY;
      vec2 k = .5 * vec2(1., -1.) * nearLens[i] / (q.z * q.z);
      vec2 px = k * (q.xy * qx.z - qx.xy * q.z), py = k * (q.xy * qy.z - qy.xy * q.z);
      // Of two that saw it equally well, the one counts that has it further inside.
      float its = amiss(at, nearSpot[i], judge.xyz, px * size.xy, py * size.xy) - 3. * min(rim.x, rim.y) + .6 * grain + 4. * smoothstep(0., .08, past);
      // Where no picture fits any more and only one that fits badly meets another, they go over into each other over a longer way.
      float slow = 1. + .4 * judge.w * (max(0., its) + max(0., off));
      float much = (n < 0 ? beside.x : gone) * smoothstep(0., 1., inside + .35 * grain * inside * (1. - min(1., inside)));
      if (n >= 0) {
        // Close to the viewer the better one of two is seen alone, up to about a metre around where they meet. With a little of the other one over it the grass there
        // was soft, although both of them are sharp. Further away that metre is only a few points high, and one would see a line there instead. Where a picture ends, it
        // still goes over softly: beyond its edge there may be none that fits. And so does all of it while the head turns quickly, when the paintings change places (see
        // steady.js). That strip runs over the whole meadow then, and if it were narrow, all of the ground would be another one from one picture to the next.
        float better = 1. / (1. + exp(clamp(1.8 * (its - off) / slow, -30., 30.)));
        much *= mix(better, smoothstep(.27, .73, better), (1. - smoothstep(7., 14., length(at - from))) * abs(2. * judgeMuch - 1.));
      }
      if (much < .002) continue;
      // Of every picture its own lit blades sway, and what is dark between them in it stands still. No blade of one picture is at the same spot in another one.
      float leaf_ = grass;
      if (at.y == 0. && (told > 0. || blown != vec2(0.))) {
        vec2 blades = leafNearer(i, p, length(its_ - nearSpot[i]));
        leaf_ = blades.x;
        vec2 d = blades.x * blades.y * blown;
        vec3 there = at - vec3(d.x, 0., -d.y);
        behind(i, there);
        there = nearTurn[i] * (there - nearSpot[i]);
        p = .5 + .5 * vec2(there.x, -there.y) * nearLens[i] / -there.z;
      }
      vec3 seen = toLight(textureGrad(nearer, vec3(p, float(i)), px, py).rgb);
      if (at.y == 0. && even <= 0. && piece.z > .5) seen = fromAbove(seen, i, p, its_, itsX, itsY);
      if (n < 0) { c = mix(c, seen, much); grass = mix(grass, leaf_, much); much *= 1. - away; off = mix(off, alone, much); gone = max(gone - much, away); continue; }
      // The blades of one reach over into the other there, and its blades into the gaps between them. Otherwise one would see a line where they meet.
      much = clamp(much + 2.5 * judge.w * (seen.g - c.g) / (seen.g + c.g + .002) * much * (1. - much), 0., 1.);
      c = mix(c, seen, much); grass = mix(grass, leaf_, much);
      off = mix(off, its, much);
    }
    return c;
  }
`;

// ---------- From where a place has to be painted once more ----------
// The spots at which the viewer stands or walks for a while and sees what the pictures so far show badly, best first. Nothing is painted here: it only
// says what would help, as { x, y, z, yaw, pitch, fov, width, height, from, to }, with the seconds in which it would be seen.
export const SHAPE = { width: 832, height: 1472 }; // as large as every other picture that the picture model paints for a film
const WIDER = 1.22; // so much more than the screen shows, because its edges go over softly into the others, and nobody stands still like a statue
const EVERY = 0.25; // seconds from one look to the next
const [ACROSS, DOWN] = [[0.06, 0.28, 0.5, 0.72, 0.94], [0.12, 0.3, 0.46, 0.58, 0.7, 0.82, 0.95]]; // where on the screen it is looked at

const length = (v) => Math.hypot(...v);
const minus = (a, b) => a.map((v, i) => v - b[i]);
// Where a direction of the screen meets the place, in the axes of the drawing: to the right, up, and towards the viewer.
function met(eyes, ray) {
  if (ray[1] < -1e-4) { const k = eyes[1] / -ray[1]; const at = [eyes[0] + ray[0] * k, 0, eyes[2] + ray[2] * k]; if (Math.hypot(at[0], at[2]) < FAR) return at; }
  const [k, l, m] = [ray[0] ** 2 + ray[2] ** 2, eyes[0] * ray[0] + eyes[2] * ray[2], eyes[0] ** 2 + eyes[2] ** 2 - FAR ** 2];
  const far = (Math.sqrt(Math.max(0, l * l - k * m)) - l) / Math.max(1e-9, k);
  return eyes.map((v, i) => v + ray[i] * far);
}
// The same measure as amiss() in the shader. from: the eyes now, eyes and sharp: of the picture, sharp as many points as come to one metre at one metre.
function amissAt(at, from, screen, eyes, sharp) {
  const [a, b] = [minus(at, from), minus(at, eyes)];
  const [da, db] = [length(a), length(b)];
  const side = Math.acos(clamp((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.max(1e-6, da * db), -1, 1)) / 0.15;
  const closer = db / Math.max(0.05, da);
  const larger = Math.max(0, Math.log2((screen / sharp) * (at[1] === 0 ? Math.max(closer, closer ** 2) : closer)));
  return Math.min(24, side * side + 0.5 * larger * larger);
}
export function spotsFor(plan, { aspect = 9 / 16, most = 5, had = plan.background.nearer ?? [] } = {}) {
  const { view, background } = plan;
  const none = { spots: [], amiss: 0, left: 0 };
  if (background.kind !== 'picture') return none; // in front of a film the place is always seen as it was filmed
  const eye = (e) => [e.x, view.eye + e.y, -e.z];
  const [tall, screen] = [1 / focal(view), 1920 * focal(view)];
  const [, , cw, ch] = cropOf(background, [background.width || 1080, background.height || 1920], aspect);
  const first = { eyes: [0, view.eye, 0], sharp: Math.min(1, (ch * (background.height || 1920)) / 1920) * screen, half: (tall * aspect) / 2 };
  const down = Math.atan((view.horizon - 0.5) / focal(view)) / RAD; // how far below straight ahead the middle of the screen looks
  // Everything that is looked at: how much it counts, and how far off it is with what there is.
  const moments = [];
  const looks = [];
  for (let t = 0; t <= plan.seconds + 1e-6; t += EVERY) {
    const [e, n] = [eyesOf(plan, t), eyesOf(plan, Math.min(plan.seconds, t + 0.1))];
    // While somebody turns or walks quickly everything is soft anyway.
    const quick = Math.hypot(n.yaw - e.yaw, n.pitch - e.pitch) / 0.1 / 25 + Math.hypot(n.x - e.x, n.z - e.z) / 0.1 / 1.6;
    const moment = { t, e, eyes: eye(e), much: 1 / (1 + quick * quick) };
    moments.push(moment);
    for (const y of DOWN) for (const x of ACROSS) {
      const at = met(moment.eyes, turned(e, [(x - 0.5) * tall * aspect, (view.horizon - y) * tall, -1]));
      const ahead = -at[2];
      const shows = ahead > 0.05 && Math.abs(at[0] / ahead) < first.half && (at[1] > 0 || view.horizon + (focal(view) * view.eye) / ahead < 1);
      looks.push({ moment, at, much: moment.much, off: amissAt(at, moment.eyes, screen, first.eyes, first.sharp) + (shows ? 0 : NOT_SEEN) });
    }
  }
  const fov = clamp((2 * Math.atan(((tall / 2) * WIDER))) / RAD, 20, 100);
  const pictureOf = (n) => ({ ...n, turn: turnOf(n), lens: lensOf(n), eyes: eye({ x: n.x, y: n.y ?? 0, z: n.z }), sharp: (n.height / 2) * lensOf(n)[1] });
  const offWith = (p, look) => {
    const d = minus(look.at, p.eyes);
    const [r, u, f] = [0, 3, 6].map((i) => p.turn[i] * d[0] + p.turn[i + 1] * d[1] + p.turn[i + 2] * d[2]);
    if (f > -0.05) return Infinity;
    const rim = Math.max(Math.abs((r / -f) * p.lens[0]), Math.abs((u / -f) * p.lens[1]));
    return rim > 0.93 ? Infinity : amissAt(look.at, look.moment.eyes, screen, p.eyes, p.sharp);
  };
  const lay = (p) => { for (const look of looks) look.off = Math.min(look.off, offWith(p, look)); };
  const sum = () => looks.reduce((all, l) => all + l.off * l.much, 0) / Math.max(1e-6, looks.reduce((all, l) => all + l.much, 0));
  const alone = sum();
  for (const n of had) lay(pictureOf(n));
  const before = sum();
  const spots = [];
  const round = (v) => Math.round(v * 100) / 100;
  const wishes = moments.map(({ t, e }) => pictureOf({ t, x: round(e.x), y: round(e.y), z: round(e.z), yaw: Math.round(e.yaw), pitch: Math.round(clamp(e.pitch + down, -80, 60)), fov: Math.round(fov * 10) / 10, ...SHAPE }));
  const all = looks.reduce((n, l) => n + l.much, 0);
  while (spots.length < Math.min(most, MOST_NEARER - had.length)) {
    let best = null;
    for (const p of wishes) {
      const gain = looks.reduce((n, l) => n + l.much * Math.max(0, l.off - offWith(p, l)), 0) / all;
      if (!best || gain > best.gain + 1e-9) best = { p, gain };
    }
    // A picture costs a minute or more, so it has to be worth it.
    if (!best || best.gain < Math.max(0.25, 0.035 * alone)) break;
    const helped = moments.filter((m) => looks.some((l) => l.moment === m && l.off - offWith(best.p, l) > 0.5));
    lay(best.p);
    const { t, turn, lens, eyes, sharp, ...spot } = best.p;
    spots.push({ ...spot, from: round(helped[0]?.t ?? t), to: round(helped.at(-1)?.t ?? t), at: round(t), gain: round(best.gain) });
  }
  return { spots, amiss: round(before), left: round(sum()) };
}
