// What stands in front in a further picture of the place: a hedge beside the road, or the grass on the top of a hill. Whoever drives along behind it is
// hidden there, and comes out again on its other side. Each of these pictures can have a mask, front: { file, far }, which is as wide and high as the picture
// itself, or smaller. White is what stands in front of everything that is more than far metres away from the viewer. Only the shader and its numbers, see
// nearer.js for how such a picture is laid onto the place.
import { FAR } from './moves.js';
import { lensOf, turnOf } from './nearer.js';

export const MOST_FRONTS = 3;
export const FRONTS = `
  precision highp sampler2DArray;
  uniform sampler2DArray fronts;
  uniform int frontMany;
  uniform mat3 frontTurn[${MOST_FRONTS}]; // out of the directions of the world into those of the eyes that saw it
  uniform vec3 frontSpot[${MOST_FRONTS}]; // where these were
  uniform vec2 frontLens[${MOST_FRONTS}];
  uniform float frontFar[${MOST_FRONTS}];
  // How much of a point of the world is seen, and not hidden by any of them.
  float freeAt(vec3 w) {
    float free_ = 1.;
    if (frontMany == 0) return free_;
    vec3 way = w - cameraPosition;
    float away = max(.01, length(way.xz)), most = ${FAR.toFixed(1)} / away;
    vec3 shown = cameraPosition + way * (way.y < 0. ? min(most, cameraPosition.y / max(1e-4, -way.y)) : most); // the place shows this point there
    for (int i = 0; i < ${MOST_FRONTS}; i += 1) {
      if (i >= frontMany) break;
      vec3 q = frontTurn[i] * (shown - frontSpot[i]);
      if (q.z > -.05) continue;
      vec2 p = .5 + .5 * vec2(q.x, -q.y) * frontLens[i] / -q.z;
      if (p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1.) continue;
      free_ *= 1. - textureLod(fronts, vec3(p, float(i)), 0.).r * step(frontFar[i], away);
    }
    return free_;
  }
`;
// The ones among the further pictures of a place that have such a mask.
export const frontsOf = (nearer = []) => nearer.filter((n) => n.front?.url).slice(0, MOST_FRONTS);
// Their numbers for the shader. uniforms: with frontTurn, frontSpot, frontLens and frontFar. eye: how high the eyes usually are.
export function placeFronts(uniforms, list, eye) {
  list.forEach((n, i) => {
    uniforms.frontTurn.value[i].set(...turnOf(n));
    uniforms.frontSpot.value[i].set(n.x ?? 0, eye + (n.y ?? 0), -(n.z ?? 0));
    uniforms.frontLens.value[i].set(...lensOf(n));
    uniforms.frontFar.value[i] = n.front.far ?? 0;
  });
  uniforms.frontMany.value = list.length;
}
