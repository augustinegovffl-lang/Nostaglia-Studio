// Draws the dust that rises behind wheels: soft, uneven puffs that always face the viewer. Where they are and how much of them is seen comes from dustOf in
// drive.js. They have no colour of their own. Dust is the earth of the road itself, only in the air, where more light gets to it. So each of them is as the
// ground below it looks at that moment, only softer and brighter, and it fits every road and every light.
import * as THREE from 'three';
import { FRONTS } from './fronts.js';

const MOST = 120;
const VERTEX = `
  attribute vec3 middle;
  attribute vec4 how; // how wide it is, how much of it is seen, how it is turned, and which one it is
  attribute float low; // how high the ground is there
  varying vec2 at;
  varying vec3 point;
  varying vec3 one;
  varying vec2 foot; // where the ground below it is on the screen
  void main() {
    at = position.xy * 2.;
    one = vec3(how.yw, low);
    vec3 across = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float c = cos(how.z), s = sin(how.z);
    vec2 p = position.xy * how.x * 1.6; // it has no edge, so it needs room to get lost
    point = middle + across * p.x + up * p.y * .8;
    at = mat2(c, s, -s, c) * at;
    vec4 g = projectionMatrix * viewMatrix * vec4(middle.x, low + .02, middle.z, 1.);
    foot = clamp(g.xy / max(.01, g.w) * .5 + .5, .02, .98);
    gl_Position = projectionMatrix * viewMatrix * vec4(point, 1.);
  }
`;
const FRAGMENT = `
  precision highp float;
  ${FRONTS}
  uniform sampler2D bare; // the place alone, as it is seen right now
  uniform vec3 bareSize;
  uniform vec3 air;
  uniform float seen;
  varying vec2 at;
  varying vec3 point;
  varying vec3 one;
  varying vec2 foot;
  float noise(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float smooth_(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(noise(i), noise(i + vec2(1., 0.)), f.x), mix(noise(i + vec2(0., 1.)), noise(i + 1.), f.x), f.y); }
  void main() {
    float r = length(at);
    if (r > 1.) discard;
    vec2 p = at * 1.7 + one.y * 7.31;
    float cloud = .55 * smooth_(p) + .3 * smooth_(p * 2.3 + 11.) + .15 * smooth_(p * 5.1 + 23.);
    float a = one.x * seen * smoothstep(1., .1, r + .55 * (cloud - .5)) * smoothstep(.12, .62, cloud) * smoothstep(-.02, .14, point.y - one.z);
    a *= freeAt(point);
    if (a < .002) discard;
    float soft_ = 4.5 + log2(bareSize.y / 1920.);
    // On the top of a hill the evening sky begins right above its foot. So it is never much brighter than the ground a little further down.
    vec3 earth = min(textureLod(bare, foot, max(0., soft_)).rgb, 1.6 * textureLod(bare, foot - vec2(0., .016), max(0., soft_ - 1.5)).rgb);
    float usual = dot(earth, vec3(.2126, .7152, .0722));
    vec3 c = mix(mix(vec3(usual), earth, .75) * (2.3 + .5 * cloud), air, .12);
    // In front of the evening sky the light comes through it. There it is only a thin haze, neither a dark cloud nor a pale spot on what drives.
    vec3 behind = textureLod(bare, gl_FragCoord.xy / bareSize.xy, max(0., soft_ - 1.)).rgb;
    float through = smoothstep(1.2, 3., dot(behind, vec3(.2126, .7152, .0722)) / max(.0001, dot(c, vec3(.2126, .7152, .0722))));
    c = mix(c, max(c, .45 * behind), through);
    a *= mix(1., .35, through);
    gl_FragColor = vec4(c * a, a);
  }
`;
// uniforms: bare, bareSize and those of fronts.js. Gives { set, show, close }.
export function dustIn(scene, uniforms) {
  const make = () => {
    const shape = new THREE.InstancedBufferGeometry();
    shape.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0]), 3));
    shape.setIndex([0, 1, 2, 2, 1, 3]);
    const [middle, how, low] = [3, 4, 1].map((n) => new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n).setUsage(THREE.DynamicDrawUsage));
    shape.setAttribute('middle', middle);
    shape.setAttribute('how', how);
    shape.setAttribute('low', low);
    const own = { air: { value: new THREE.Vector3() }, seen: { value: 1 } };
    const mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({
      uniforms: { ...uniforms, ...own }, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    }));
    Object.assign(mesh, { frustumCulled: false, visible: false });
    scene.add(mesh);
    return { mesh, shape, middle, how, low, own };
  };
  // Behind what drives, and in front of it.
  const both = [make(), make()];
  return {
    // puffs: from dustOf. order: when what drives is drawn. air: the colour of the light in the distance.
    set(puffs, { order, air, seen = 1 }) {
      both.forEach(({ mesh, shape, middle, how, low, own }, k) => {
        const list = puffs.filter((p) => p.near === !!k).slice(0, MOST);
        list.forEach((p, i) => { middle.setXYZ(i, p.side, p.high, -p.far); how.setXYZW(i, p.wide, p.much * 0.9, p.turn, p.seed); low.setX(i, p.low); });
        for (const x of [middle, how, low]) x.needsUpdate = true;
        shape.instanceCount = list.length;
        own.air.value.set(...air);
        own.seen.value = seen;
        mesh.visible = list.length > 0;
        mesh.renderOrder = order + (k ? 0.4 : -0.4);
      });
    },
    hide() { for (const { mesh } of both) mesh.visible = false; },
    close() { for (const { mesh, shape } of both) { scene.remove(mesh); shape.dispose(); mesh.material.dispose(); } },
  };
}
