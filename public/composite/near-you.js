// The viewer's hands and arms take light away from what they are close to. A can below an open hand is a little darker there, and its handle is dark in the
// closed hand. Without it a hand looks as if it lay on the picture, however real it is. The car has the same for its door and its seat, see car.js.
//
// Whatever stands in the way is a round bar, as in close-light.js: from one point to another, and how thick it is at both ends.
import * as THREE from 'three';

export const MOST = 24;
const CLOSE = 0.6; // metres from the middle of a thing to a hand. Further away nobody sees the difference

export const HEAD = `
  uniform vec4 yFrom[${MOST}], yTo[${MOST}];
  uniform int yMany;
  // How much of the light from all around still reaches a point that looks along n.
  float yOpen(vec3 p, vec3 n) {
    float open = 1.;
    for (int i = 0; i < yMany; i++) {
      vec3 along = yTo[i].xyz - yFrom[i].xyz, to = yFrom[i].xyz - p;
      float h = clamp(-dot(to, along) / max(1e-8, dot(along, along)), 0., 1.);
      vec3 d = to + along * h;
      float r = mix(yFrom[i].w, yTo[i].w, h);
      float l = max(length(d), r * 1.03);
      float o = 1. - max(0., dot(d, n)) * r * r / (l * l * l);
      open *= sqrt(o * o * o);
    }
    return open;
  }`;
export const MAIN = `
        if (yMany > 0) gl_FragColor.rgb *= yOpen(cSpot, inverseTransformDirection(normal, viewMatrix));`;

export const nearLight = () => ({ yFrom: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, yTo: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, yMany: { value: 0 } });

// Gives one thing what is close to it. bars: { right, left }, each as [from, to, how thick there, how thick here] from the fingers up to the elbow, see body.js.
// middle: of the thing. reach: how far it goes from there, in metres. The hand that is closer counts.
export function bringNear(own, bars, middle, reach) {
  let best = null;
  for (const list of Object.values(bars ?? {})) {
    const away = list.length ? Math.min(...list.slice(0, 1).map(([from]) => from.distanceTo(middle))) : Infinity;
    if (away < reach + CLOSE && (!best || away < best.away)) best = { away, list };
  }
  const list = best?.list.slice(0, MOST) ?? [];
  own.yMany.value = list.length;
  list.forEach(([from, to, r, s = r], i) => { own.yFrom.value[i].set(from.x, from.y, from.z, r); own.yTo.value[i].set(to.x, to.y, to.z, s); });
}
