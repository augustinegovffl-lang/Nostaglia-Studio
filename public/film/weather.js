// Weather that a shot can switch on. Everything falls by a formula, so any frame can be drawn on its own.
import * as THREE from 'three';
import { dice, surface } from './kit.js';
import { ground } from './town.js';

const wetSurfaces = ['asphalt', 'concrete', 'tile', 'grass', 'shingle'];
// Rain: thin bright streaks in the air around the picture and little crowns where drops hit the ground.
export function rain(
  parent,
  {
    at = () => [0, 0, 0],
    count = 1500,
    wide = 34,
    tall = 17,
    speed = 26,
    slant = 0.12,
    tint = '#b9cdea',
    power = 0.34,
    splashes = 420,
    low = null,
  } = {},
) {
  const r = dice(17);
  const drop = new THREE.InstancedBufferGeometry();
  drop.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  drop.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i += 1) seeds[i] = r();
  drop.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  drop.instanceCount = count;
  // low: where the rain ends (the ground). air: true lets the streaks hang around the camera instead, as wind in the sky.
  const share = {
    t: { value: 0 },
    low: { value: low === 'air' ? 0 : (low ?? 0) },
    mid: { value: new THREE.Vector3() },
    tint: { value: new THREE.Color(tint) },
    power: { value: power },
  };
  const air = new THREE.Mesh(
    drop,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { ...share, box: { value: new THREE.Vector4(wide, tall, speed, slant) } },
      vertexShader: `
        attribute vec4 seed;
        uniform float t, low;
        uniform vec3 mid;
        uniform vec4 box;
        varying float a;
        varying float v;
        void main() {
          float y = box.y - mod(seed.z * box.y * 3. + t * box.z * (.85 + .3 * seed.w), box.y);
          vec2 c = (fract(seed.xy - mid.xz / box.x) - .5) * box.x + mid.xz;
          vec3 at = vec3(c.x + y * box.w, y + low, c.y);
          vec3 way = normalize(vec3(box.w, 1., 0.));
          vec3 see = normalize(cameraPosition - at);
          vec3 side = normalize(cross(way, see));
          float d = distance(cameraPosition, at);
          vec3 p = at + way * position.y * (.7 + .5 * seed.w) + side * position.x * (.007 + d * .0011);
          a = smoothstep(.8, 3.5, d) * (1. - smoothstep(box.x * .42, box.x * .5, distance(c, mid.xz)));
          v = position.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform vec3 tint;
        uniform float power;
        varying float a;
        varying float v;
        void main() {
          gl_FragColor = vec4(tint * power * a * smoothstep(0., .5, v) * smoothstep(1., .6, v), 1.);
        }
      `,
    }),
  );
  air.frustumCulled = false;
  parent.add(air);
  const spots = new THREE.InstancedBufferGeometry();
  spots.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  spots.setIndex([0, 2, 1, 0, 3, 2]);
  const place = new Float32Array(splashes * 4);
  let made = false;
  spots.setAttribute('place', new THREE.InstancedBufferAttribute(place, 4));
  spots.instanceCount = splashes;
  const floor = new THREE.Mesh(
    spots,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: share,
      vertexShader: `
        attribute vec4 place;
        uniform float t;
        varying vec2 q;
        varying float f;
        float h(float n) {
          return fract(sin(n * 91.7) * 4371.3);
        }
        void main() {
          float beat = t * (1.6 + place.w) + place.w * 9.;
          f = fract(beat);
          float n = floor(beat) + place.w * 57.;
          vec3 c = place.xyz + vec3(h(n) - .5, 0., h(n + 3.) - .5) * 1.4;
          q = position.xz;
          gl_Position = projectionMatrix * viewMatrix * vec4(c + position * (.05 + .22 * f), 1.);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform vec3 tint;
        uniform float power;
        varying vec2 q;
        varying float f;
        void main() {
          float d = length(q);
          float ring = smoothstep(.55, .85, d) * smoothstep(1., .9, d);
          gl_FragColor = vec4(tint * power * 1.6 * ring * (1. - f) * step(f, .5), 1.);
        }
      `,
    }),
  );
  floor.frustumCulled = false;
  parent.add(floor);
  return (k, t) => {
    const [x, y, z] = at(k);
    share.t.value = t;
    if (low === 'air') {
      share.low.value = Math.floor(y / 6) * 6 - tall / 2;
      share.mid.value.set(x, 0, z);
    }
    if (!made) {
      made = true;
      share.mid.value.set(x, 0, z);
      if (!splashes) return;
      for (let i = 0; i < splashes; i += 1) {
        const [px, pz] = [x + (r() - 0.5) * wide, z + (r() - 0.5) * wide];
        place.set([px, ground(px, pz) + 0.02, pz, r()], i * 4);
      }
      spots.attributes.place.needsUpdate = true;
    }
  };
}
// Wet streets are darker and they shine. It is switched per shot, because the whole town shares its surfaces.
rain.wet = (on) => {
  for (const name of wetSurfaces) {
    const m = surface(name);
    m.userData.dry ||= { roughness: m.roughness, env: m.envMapIntensity };
    const flat = name === 'asphalt' || name === 'concrete' || name === 'tile';
    m.roughness = on ? (flat ? 0.24 : 0.6) : m.userData.dry.roughness;
    m.envMapIntensity = on ? (flat ? 1.5 : 1) : m.userData.dry.env;
    m.color.setScalar(on ? (flat ? 0.62 : 0.8) : 1);
  }
};
