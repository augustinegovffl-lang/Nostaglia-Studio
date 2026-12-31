// The wind in a painted place. A painting stands still, and a meadow never does. But the ground does: the first wind in here pushed whole pieces of the painted
// meadow from side to side, a few centimetres, with their soil and their roots, and whoever saw it said that it looks like an earthquake. So only the tips of
// blades move, the light ones on top, and what is dark and deep between them stays where it is. It is a few millimetres, every hand's breadth in its own time
// and to its own side, so that the meadow as a whole never goes anywhere. The light doesn't change with it, and further away, where nobody can tell one blade
// from another, nothing moves at all. Earth, stones and water stay where they are, and high up in the sky the clouds go by, very slowly. It is the same for every
// painting of the place, see nearer.js, because all of it happens on the ground and not in a picture. Without wind nothing here is used, and every point of the
// place stays as it was painted.
//
// background.wind: from 0 to 1, how strong it is. The first half works on the bytes of a picture, so it can be tried without drawing.
import { linear } from './light.js';
import { clamp } from './moves.js';
import { MOST_NEARER } from './nearer.js';

export const ACROSS = 416; // so many points across are enough to know what is grass

// The average of what is around each point, r points to every side, twice, so that it is round.
function spread(v, width, height, r) {
  if (r < 1) return v;
  const [out, line] = [Float32Array.from(v), new Float32Array(Math.max(width, height))];
  const run = (first, step, many) => {
    let sum = 0;
    const at = (i) => out[first + clamp(i, 0, many - 1) * step];
    for (let i = -r; i <= r; i += 1) sum += at(i);
    for (let i = 0; i < many; i += 1) { line[i] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); }
    for (let i = 0; i < many; i += 1) out[first + i * step] = line[i];
  };
  for (let twice = 0; twice < 2; twice += 1) {
    for (let y = 0; y < height; y += 1) run(y * width, 1, width);
    for (let x = 0; x < width; x += 1) run(x, width, height);
  }
  return out;
}
// Where the values of a list fall into two heaps: { between, apart }, how far their middles are from each other. As with a scale of grey.
export function twoHeaps(values) {
  const [low, high, many] = [-3, 1.5, 160];
  const count = new Float64Array(many);
  for (const v of values) count[clamp(Math.floor(((v - low) / (high - low)) * many), 0, many - 1)] += 1;
  const all = values.length;
  let whole = 0;
  for (let i = 0; i < many; i += 1) whole += count[i] * i;
  let [n, sum, best] = [0, 0, { k: 0, score: -1, apart: 0 }];
  for (let i = 0; i < many - 1; i += 1) {
    n += count[i]; sum += count[i] * i;
    if (!n || n === all) continue;
    const [a, b] = [sum / n, (whole - sum) / (all - n)];
    const score = n * (all - n) * (b - a) ** 2;
    if (score > best.score) best = { k: i + 1, score, apart: b - a, less: Math.min(n, all - n) / all };
  }
  const size = (high - low) / many;
  return { between: low + best.k * size, apart: best.apart * size, less: best.less ?? 0 };
}
// How much greener than red every point is, and how light. by: so many points around it count as well.
function coloursOf({ data, width, height }, by) {
  const n = width * height;
  const [green, light] = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i += 1) {
    const [r, g, b] = [linear(data[i * 4] / 255), linear(data[i * 4 + 1] / 255), linear(data[i * 4 + 2] / 255)];
    green[i] = Math.log((g + 0.0015) / (r + 0.0015));
    light[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  return { hue: spread(green, width, height, by), light };
}
function heapsIn(hue, { width, height }, line) {
  const some = [];
  for (let i = clamp(Math.ceil(line + 0.02 * height), 0, height) * width; i < width * height; i += 7) some.push(hue[i]);
  const { between, apart, less } = some.length > 200 ? twoHeaps(some) : { between: -9, apart: 0, less: 0 };
  return { two: apart > 0.32 && less > 0.015, between };
}
// Whether there are two kinds of ground in a picture, such as grass and earth, and which colour lies between them: { two, between }.
export const kindsIn = (small, line) => heapsIn(coloursOf(small, 2 * Math.max(1, Math.round(small.width / 200))).hue, small, line);
// How much the wind moves each point of a picture, from 0 to 255. small: a copy of it, about ACROSS points wide, { data, width, height } with four bytes for
// each point. line: the row of it in which the horizon lies. Grass is greener than the earth of the same place, whatever the light is like, also when all of
// it is red in the evening. When there is only one kind of ground, that is what the wind moves. The tips of the tufts are light and move most, and down
// between them, where it is dark, hardly anything does. Where grass ends and earth begins, both stand still.
// kinds: from kindsIn of the first picture of the place. A picture that was painted from another spot is judged by the same, or in one that shows nothing but
// grass the darker half of it would be earth.
export function leavesOf(small, line, kinds = null) {
  const { width, height } = small;
  const n = width * height;
  const by = Math.max(1, Math.round(width / 200));
  const { hue, light } = coloursOf(small, 2 * by);
  const [here, usual] = [spread(light, width, height, 4 * by), spread(light, width, height, 14 * by)];
  const { two, between } = kinds ?? heapsIn(hue, small, line);
  const out = new Float32Array(n);
  for (let y = Math.max(0, Math.floor(line)); y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const i = y * width + x;
    const t = two ? clamp((hue[i] - between - 0.06) / 0.24) : 1;
    out[i] = t * t * (3 - 2 * t) * (0.45 + 0.55 * clamp((here[i] / (usual[i] + 1e-4) - 0.5) / 0.9));
  }
  return Uint8Array.from(spread(out, width, height, 2 * by), (v) => Math.round(255 * clamp(v)));
}
// The row in which the horizon of a picture from another spot lies, in parts of its height.
export const horizonOf = ({ pitch = 0, fov }) => 0.5 + Math.tan((pitch * Math.PI) / 180) / (2 * Math.tan((fov * Math.PI) / 360));

// The gusts themselves, the same ones for the grass and for what stands in it, see stands.js.
export const GUSTS = `
  uniform vec2 wind; // how strong it is, and for how many seconds it has been blowing
  const vec2 windAlong = vec2(.965, .262), windAcross = vec2(-.262, .965); // to the right and ahead
  float blowDice(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float blowCloud(vec2 p) {
    vec2 i = floor(p), f = fract(p), k = f * f * (3. - 2. * f);
    return mix(mix(blowDice(i), blowDice(i + vec2(1., 0.)), k.x), mix(blowDice(i + vec2(0., 1.)), blowDice(i + 1.), k.x), k.y) * 2. - 1.;
  }
  // It blows from the left, and a little away from the viewer: broad fronts, and smaller ones in them. q: a spot along the wind and across.
  float blowGust(vec2 q, float t) { return clamp(.5 + .46 * blowCloud(vec2((q.x - 2.3 * t) / 4.6, q.y / 7.5)) + .26 * blowCloud(vec2((q.x - 3. * t) / 1.9 + 5.3, q.y / 2.7 - 1.7)), 0., 1.); }
`;
// The tips of the blades at a spot of the ground. The place itself uses it, and what stands in the grass shows the same blades in front of its feet, because it
// takes them from the place as it is seen right now, see blades.js. It depends on the time since the film began and on nothing else, so it is the same every time
// a scene is drawn, it blows on from one scene to the next, and at the first moment of a film every blade is where it was painted.
export const TIPS = [0.02, 0.12]; // metres: how much around a spot tells whether there is a lit blade, and how much what is usual there
export const BLOWN = `
  uniform sampler2D leaf; // how much of each point of the background is grass
  ${GUSTS}
  // How much a spot belongs to blades that catch the light, and not to what is dark and deep between them. at_: the picture right around the spot, usual: further around it.
  float tipOf(vec3 at_, vec3 usual) {
    float a = dot(at_, vec3(.2126, .7152, .0722)), b = dot(usual, vec3(.2126, .7152, .0722));
    return smoothstep(-.12, .3, (a - b) / (b + .02));
  }
  // How far they are from where they were painted, in metres, to the right and ahead. The four clouds have no side that they like best, so all of it together is nothing.
  vec2 sway(vec2 g) {
    vec4 a = vec4(blowCloud(g * 7.5), blowCloud(g.yx * 7.5 + 31.7), blowCloud(g * 12. + 11.3), blowCloud(g.yx * 12. + 47.1));
    vec3 w = 6.2831853 * wind.y * vec3(.62, 1.27, .47);
    float along = .7 * (a.x * sin(w.x) + a.y * cos(w.x)) + .6 * (a.z * sin(w.y) + a.w * cos(w.y)), across = .3 * (a.w * sin(w.z) + a.x * cos(w.z));
    float gust = blowGust(vec2(dot(g, windAlong), dot(g, windAcross)), wind.y);
    return .015 * wind.x * smoothstep(0., 1.5, wind.y) * (.4 + .6 * gust) * (windAlong * along + windAcross * across);
  }
`;
// It goes into the shader of the place, behind the one of nearer.js, and needs its numbers.
export const WIND = `${BLOWN}
  // How much of a spot is grass, and how much of that its lit blades, in the pictures from other spots, where the viewer sees those. own: how much of it the first
  // picture really shows. beside: see besideIt.
  vec2 leafNearer(vec2 much, float own, vec2 beside, vec3 at) {
    float away = smoothstep(.15, 1.8, length(from - vec3(0., lens.w, 0.))), gone = max(1. - own, away);
    int joined = int(beside.y);
    for (int n = beside.x > 0. ? -1 : 0; n < ${MOST_NEARER}; n += 1) {
      if (n >= many) break;
      if (n == joined) continue;
      int i = n < 0 ? joined : n;
      vec3 its = at;
      behind(i, its);
      vec3 q = nearTurn[i] * (its - nearSpot[i]);
      if (q.z > -.05) continue;
      vec2 p = .5 + .5 * vec2(q.x, -q.y) * nearLens[i] / -q.z, rim = rimOf(i, p);
      if (min(rim.x, rim.y) <= 0.) continue;
      float there = (n < 0 ? beside.x : gone) * smoothstep(0., .1, min(rim.x, rim.y));
      float metre = .5 * nearLens[i].y * float(textureSize(nearer, 0).y) / length(its - nearSpot[i]); // so many points of the picture is one metre there
      vec4 at_ = textureLod(nearer, vec3(p, float(i)), max(0., log2(${TIPS[0]} * metre)));
      much = mix(much, vec2(at_.a, tipOf(at_.rgb, textureLod(nearer, vec3(p, float(i)), max(1., log2(${TIPS[1]} * metre))).rgb)), there);
      if (n < 0) gone = max(gone - there * (1. - away), away);
    }
    return much;
  }
  // Clouds go by a hundred times as slowly, and not at all right above the hills.
  vec3 drifted(vec3 d) {
    float up = d.y / length(d), a = wind.x * .03 * (1. - exp(-.02 * wind.y)) * smoothstep(.03, .3, up);
    return vec3(d.x * cos(a) + d.z * sin(a), d.y, d.z * cos(a) - d.x * sin(a));
  }
`;
