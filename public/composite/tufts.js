// Grass that grows right around the foot of something that stands in it. The place is a painting laid onto the ground, so whatever stands there would end in a
// clean line on top of the grass, like a sticker. So blades of its own grow around it: they stand in front of its foot and behind it, some lean against it, and
// they have the colours that the ground has at their roots right now. So they are as light and as green as the meadow around, in every light. Their tips swing a
// little in the same gusts, their roots never move, and they stay where they are when somebody takes the thing away.
//
// Only 3D things have them, when they stand on a spot where nothing but grass grows (grass: true, see spots.fuel of a place). A flat picture always shows its
// front to the viewer, so it can't stand in the middle of something, and has the blades of the painting in front of it instead, see blades.js.
//
// In here are only numbers and what the graphics chip has to know, figures.js puts them into the scene.
import { GUSTS } from './wind.js';

export const ROWS = 5; // of points along a blade, two in each
const MANY = 420; // blades around something as large as a gas can
// Always the same ones for the same thing, or they would change from one scene to the next.
function dice(seed) {
  let a = Math.imul(seed + 1, 0x9e3779b1) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const mix = (a, b, k) => a + (b - a) * k;
// A spot on the edge of a box that is wide and deep, and which way is out of it there. s: from 0 to 1, once around.
function edgeAt(s, wide, deep) {
  let at = s * 2 * (wide + deep);
  if (at < wide) return { x: at - wide / 2, z: deep / 2, out: [0, 1] };
  at -= wide;
  if (at < deep) return { x: wide / 2, z: deep / 2 - at, out: [1, 0] };
  at -= deep;
  if (at < wide) return { x: wide / 2 - at, z: -deep / 2, out: [0, -1] };
  return { x: -wide / 2, z: at - wide - deep / 2, out: [-1, 0] };
}
// The blades around a foot. wide, deep: of the foot, in metres. tall: how high the grass is there. Gives for every point of them, in metres around the middle of the
// foot: position, root (where its blade grows), along (from 0 at the root to 1 at the tip, which side of the blade it is on, and how high its blade is) and tone (how
// light its blade is, how yellow, and when it swings). index: which points belong together. many: blades.
export function bladesAround({ wide, deep, tall, seed = 1 }) {
  const next = dice(seed);
  const many = Math.round(MANY * Math.min(3, Math.max(0.3, (wide + deep) / 0.5)));
  const [position, root, along, tone, index] = [[], [], [], [], []];
  for (let b = 0; b < many; b += 1) {
    const { x, z, out } = edgeAt((b + next()) / many, wide, deep);
    // Most of them grow close to it, and further out there are fewer and fewer, so nobody sees where they end and the painted ones begin.
    const far = 0.003 + 0.11 * next() ** 2.4;
    const beside = 0.03 * (next() - 0.5);
    const at = [x + out[0] * far + out[1] * beside, z + out[1] * far + out[0] * beside];
    const kind = next();
    const high = tall * (kind < 0.45 ? mix(0.35, 0.6, next()) : kind < 0.82 ? mix(0.6, 0.95, next()) : mix(0.95, 1.4, next()));
    // They lean to every side, a little more away from it, and a few of the ones further out lie against it.
    const turn = next() * 2 * Math.PI;
    const away = far > 0.02 && next() < 0.3 ? -0.8 : 0.55;
    const [lx, lz] = [Math.cos(turn) + away * out[0], Math.sin(turn) + away * out[1]];
    const long = Math.max(1e-3, Math.hypot(lx, lz));
    const lean = [lx / long, lz / long];
    const bent = mix(0.2, 0.95, next());
    const width = mix(0.004, 0.0085, next());
    const twist = mix(-0.9, 0.9, next());
    // Across a blade: mostly at a right angle to where it leans, and never exactly with its edge to the viewer.
    const across = [-lean[1] * Math.cos(twist) + lean[0] * Math.sin(twist), lean[0] * Math.cos(twist) + lean[1] * Math.sin(twist)];
    const shade = [mix(0.6, 1.55, next()), next() < 0.22 ? mix(0.4, 1, next()) : 0.2 * next(), next()];
    const first = position.length / 3;
    for (let r = 0; r < ROWS; r += 1) {
      const u = r / (ROWS - 1);
      const [reach, up] = [bent * high * u ** 1.8, high * (u - 0.3 * bent * u * u)];
      const w = (width / 2) * (1 - u) ** 0.6 * (r ? 1 : 0.75);
      for (const side of [-1, 1]) {
        position.push(at[0] + lean[0] * reach + across[0] * w * side, up, at[1] + lean[1] * reach + across[1] * w * side);
        root.push(...at);
        along.push(u, side, high);
        tone.push(...shade);
      }
      if (r) { const i = first + 2 * r; index.push(i - 2, i - 1, i, i - 1, i + 1, i); }
    }
  }
  return { position: new Float32Array(position), root: new Float32Array(root), along: new Float32Array(along), tone: new Float32Array(tone), index: new Uint16Array(index), many };
}

// here: the place alone, as it is seen right now, see engine.js. The colour of a blade is the average of the ground around its root: about the middle between the
// lit blades and the dark between them. So it begins darker than that and ends lighter.
export const TUFT_VERTEX = `
  attribute vec2 root;
  attribute vec3 along, tone;
  varying vec3 its, tint;
  varying vec4 grows;
  varying float metre; // so many points of the picture is one metre there
  uniform float points; // of the picture, from top to bottom
  ${GUSTS}
  void main() {
    vec4 at = modelMatrix * vec4(position, 1.), foot = modelMatrix * vec4(root.x, 0., root.y, 1.);
    if (wind.x > 0.) {
      vec2 g = vec2(foot.x, -foot.z), q = vec2(dot(g, windAlong), dot(g, windAcross));
      float swing = sin(6.2831853 * (.72 * wind.y + tone.z)) - sin(6.2831853 * tone.z), gust = blowGust(q, wind.y) - blowGust(q, 0.);
      float by = wind.x * along.z * along.x * along.x * (.08 * gust + .06 * swing);
      at.xz += vec2(windAlong.x, -windAlong.y) * by;
    }
    its = along;
    tint = tone;
    grows = projectionMatrix * viewMatrix * foot;
    metre = .5 * points * projectionMatrix[1][1] / max(.05, grows.w);
    gl_Position = projectionMatrix * viewMatrix * at;
  }
`;
export const TUFT_FRAGMENT = `
  precision highp float;
  uniform sampler2D here;
  varying vec3 its, tint;
  varying vec4 grows;
  varying float metre;
  void main() {
    vec2 at = clamp(grows.xy / grows.w * .5 + .5, .003, .997);
    vec4 ground = textureLod(here, at, clamp(log2(.07 * metre), 1., 7.));
    if (ground.a < .08) discard;
    float up = its.x;
    vec3 c = ground.rgb * mix(.3, 2.15, up) * tint.x * (its.y > 0. ? 1.14 : .86);
    c *= mix(vec3(1.), vec3(1.32, 1.04, .6), tint.y * up);
    gl_FragColor = vec4(c, 1.);
  }
`;
