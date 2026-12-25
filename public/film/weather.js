// Weather that a shot can switch on. Everything falls by a formula, so any frame can be drawn on its own.
import * as THREE from 'three';
import { dice, surface } from './kit.js';
import { ground } from './town.js';

// One small card, drawn many times. Every copy gets four numbers of its own by chance.
function many(count, r) {
  const card = new THREE.InstancedBufferGeometry();
  card.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  card.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i += 1) seeds[i] = r();
  card.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  card.instanceCount = count;
  return card;
}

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
  const drop = many(count, r);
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

// Snow: soft flakes that sway on their way down. They hang around the camera, `view` tells where it is and what it looks at.
export function snow(parent, { view, count = 2600, wide = 30, tall = 15, speed = 2.1, slant = 0.5, low = 0 } = {}) {
  const uniforms = {
    t: { value: 0 },
    low: { value: low },
    mid: { value: new THREE.Vector3() },
    box: { value: new THREE.Vector4(wide, tall, speed, slant) },
  };
  const flakes = new THREE.Mesh(
    many(count, dice(29)),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      vertexShader: `
        attribute vec4 seed;
        uniform float t, low;
        uniform vec3 mid;
        uniform vec4 box;
        varying vec2 q;
        varying float a;
        void main() {
          float y = box.y - mod(seed.z * box.y * 3. + t * box.z * (.7 + .6 * seed.w), box.y);
          vec2 c = (fract(seed.xy + (vec2(t * box.w, 0.) - mid.xz) / box.x) - .5) * box.x + mid.xz;
          vec2 sway = .3 * vec2(sin(t * (.9 + seed.w) + seed.x * 40.), cos(t * (.7 + seed.z) + seed.y * 40.));
          vec4 at = viewMatrix * vec4(c.x + sway.x, y + low, c.y + sway.y, 1.);
          float d = -at.z;
          q = vec2(position.x, position.y * 2. - 1.);
          at.xy += q * (.03 + .035 * seed.w * seed.w + d * .0007);
          a = smoothstep(1.2, 3., d) * (1. - smoothstep(box.x * .4, box.x * .5, distance(c, mid.xz)));
          gl_Position = projectionMatrix * at;
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec2 q;
        varying float a;
        void main() {
          gl_FragColor = vec4(vec3(1.05, 1.1, 1.2), a * smoothstep(1., .3, length(q)));
        }
      `,
    }),
  );
  flakes.frustumCulled = false;
  parent.add(flakes);
  return (k, t) => {
    const { eye, aim } = view(k);
    const [x, z] = [aim[0] - eye[0], aim[2] - eye[2]];
    const along = Math.min(1, (wide * 0.35) / (Math.hypot(x, z) || 1));
    uniforms.mid.value.set(eye[0] + x * along, 0, eye[2] + z * along);
    uniforms.t.value = t;
  };
}
// The same surface with snow on everything that looks up. Wheels and feet have cleared the roads and pavements in patches.
const covered = new Map();
function snowy(material) {
  if (!material.isMeshStandardMaterial || !material.fog) return material;
  if (covered.has(material)) return covered.get(material);
  const m = material.clone();
  const { dry } = material.userData;
  if (dry) {
    m.roughness = dry.roughness;
    m.envMapIntensity = dry.env;
    m.color.setScalar(1);
  }
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 lies;\nvarying float up;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          mat4 stands = modelMatrix * instanceMatrix;
        #else
          mat4 stands = modelMatrix;
        #endif
        lies = (stands * vec4(position, 1.)).xyz;
        up = normalize(mat3(stands) * objectNormal).y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 lies;
        varying float up;
        float chance(vec2 p) {
          return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5);
        }
        float patches(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f *= f * (3. - 2. * f);
          return mix(mix(chance(i), chance(i + vec2(1., 0.)), f.x), mix(chance(i + vec2(0., 1.)), chance(i + vec2(1., 1.)), f.x), f.y);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float uneven = patches(lies.xz * .5) * .6 + patches(lies.xz * 2.6) * .4;
        // How far from the middle of the street, and how far along it.
        float across = min(abs(lies.x), abs(lies.z));
        float along = max(abs(lies.x), abs(lies.z));
        float road = smoothstep(-.09, -.05, lies.y) * (1. - smoothstep(.04, .07, lies.y)) * step(across, 6.6);
        float heap = max(road, smoothstep(.45, .75, up + (uneven - .5) * .3)); // the painted lines are flat, edges and all
        float streaks = patches(vec2(across * 1.8, along * .2)) * .45 + patches(vec2(across * 6., along * .8)) * .3 + patches(lies.xz * 5.) * .25 - .5;
        float wheels = min(abs(across - 1.75), abs(across - 4.75));
        heap *= 1. - road * (1. - smoothstep(.45, .8, wheels + streaks * 1.1) * smoothstep(5., 8., along));
        float path = smoothstep(.1, .14, lies.y) * (1. - smoothstep(.26, .3, lies.y));
        float feet = across < 11.2 ? abs(across - 8.8) + streaks * 1.6 : 2.4 * uneven;
        heap *= 1. - path * .85 * (1. - smoothstep(.8, 1.4, feet));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .86, .95), heap);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .95, heap);')
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz, road));',
      );
  };
  covered.set(material, m);
  return m;
}
// Everything in a town that is out in the open.
export function snowOver(root) {
  root.traverse((o) => {
    if (o.isMesh && !Array.isArray(o.material)) o.material = snowy(o.material);
  });
}
