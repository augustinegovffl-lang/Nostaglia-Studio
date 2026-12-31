// The light on the viewer's own body. Nobody is seen from as close by, so two things count here that nobody misses on somebody further away. Where one part of
// the body comes close to another, between the fingers, in the hollow of a hand, on the thighs below a forearm, only a little light gets in. And below a low
// sun the side towards it is warm and bright, while the other side only has the sky, so it is darker and hardly warm at all.
//
// Whatever can stand in the way is a round bar here: from one point to another, and how thick it is at both ends.
import * as THREE from 'three';

const MOST = 20;
const HEAD = `
  uniform vec4 bFrom[${MOST}], bTo[${MOST}];
  uniform int bMany;
  uniform vec3 bSun, bWarm, bCool, bDeep;
  uniform float bInside;
  varying vec3 bAt;
  // How much of the light from all around still reaches a point that looks along n.
  float bOpen(vec3 p, vec3 n) {
    float open = 1.;
    for (int i = 0; i < bMany; i++) {
      vec3 along = bTo[i].xyz - bFrom[i].xyz, to = bFrom[i].xyz - p;
      float h = clamp(-dot(to, along) / max(1e-8, dot(along, along)), 0., 1.);
      vec3 d = to + along * h;
      float r = mix(bFrom[i].w, bTo[i].w, h);
      float l = max(length(d), r * 1.03);
      float o = 1. - max(0., dot(d, n)) * r * r / (l * l * l);
      open *= sqrt(o * o * o);
    }
    return open;
  }`;
const MAIN = `
  {
    vec3 bn = inverseTransformDirection(normal, viewMatrix);
    float inside = gl_FrontFacing ? 1. : bInside;
    float open = bOpen(bAt, bn) * inside;
    float side = smoothstep(-.25, 1., dot(bn, bSun));
    vec3 tint = mix(bCool, bWarm, side);
    #ifdef IN_A_CAR
      tint = mix(tint, vec3(1.), cHere((cIntoCar * vec4(bAt, 1.)).xyz)); // in there every side has its own light already
    #endif
    vec3 deep = pow(vec3(open), bDeep);
    reflectedLight.indirectDiffuse *= tint * deep;
    reflectedLight.indirectSpecular *= tint * open;
    reflectedLight.directDiffuse *= mix(1., open, .5) * inside;
  }`;

const usual = () => ({
  bFrom: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, bTo: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, bMany: { value: 0 },
  bSun: { value: new THREE.Vector3(0, 1, 0) }, bWarm: { value: new THREE.Vector3(1, 1, 1) }, bCool: { value: new THREE.Vector3(1, 1, 1) }, bDeep: { value: new THREE.Vector3(1, 1, 1) }, bInside: { value: 1 },
});

// kind: what it is, because every kind is a program of its own. deep: how fast it gets dark in between for red, green and blue. Skin lets red light through.
// warm, cool: how much of the colour of the evening the side towards the sun shows (1: all of it), and the side away from it, and how bright they are. Skin never
// looks grey. A camera is set to the light of the evening, so in a photograph cloth keeps more of its own colour than paint would that is lit by a computer.
// inside: how much of the light gets into a sleeve, where one looks into it beside the wrist.
export function closeLight(materials, kind, { deep = [1, 1, 1], warm = [1.05, 1.75], cool = [0.5, 0.78], inside = 1 } = {}) {
  const u = usual();
  u.bDeep.value.set(...deep);
  u.bInside.value = inside;
  for (const material of materials) {
    material.userData.kind = `the viewer's ${kind}`;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 bAt;').replace('#include <project_vertex>', '#include <project_vertex>\nbAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${MAIN}`);
    };
  }
  return {
    // bars: [from, to, how thick there, how thick here]
    bars(list) {
      u.bMany.value = Math.min(MOST, list.length);
      list.slice(0, MOST).forEach(([from, to, r, s = r], i) => { u.bFrom.value[i].set(from.x, from.y, from.z, r); u.bTo.value[i].set(to.x, to.y, to.z, s); });
    },
    // towards: where the sun is. all: the light of the place on somebody, see lightAt. Its colour is that of the whole place, and here it is taken apart.
    light(towards, all) {
      const level = all.x * 0.2126 + all.y * 0.7152 + all.z * 0.0722;
      const colour = (power, much, to) => {
        const c = [all.x, all.y, all.z].map((v) => Math.max(1e-3, v / level) ** power);
        const l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
        to.set(...c.map((v, i) => (((v / l) * level) / [all.x, all.y, all.z][i]) * much));
      };
      colour(...warm, u.bWarm.value);
      colour(...cool, u.bCool.value);
      u.bSun.value.set(towards.x, Math.max(0.3, towards.y), towards.z).normalize(); // the sky glows around a low sun, and higher up as well
    },
  };
}
