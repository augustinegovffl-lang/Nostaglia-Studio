// The land: hills under a burning evening sky, a dirt road, a footpath through the grass, stones, and grass that moves in the wind.
// Everything is drawn from numbers, so the same place looks the same every time it is needed.
import * as THREE from 'three';
import { clamp, ease, mix, pathOf } from './walk.js';

const RAD = Math.PI / 180;
const chance = (seed) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const spot = (x, y) => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const soft = (x, y) => {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy].map((f) => f * f * (3 - 2 * f));
  return mix(mix(spot(ix, iy), spot(ix + 1, iy), fx), mix(spot(ix, iy + 1), spot(ix + 1, iy + 1), fx), fy);
};

// The light of the evening. sun: where it comes from (low, from the right, a little behind the hero, so that it rolls over faces and hands).
export const EVENING = {
  sun: { from: [0.93, 0.2, -0.3], tint: '#ff9254', power: 4.4, soft: 0.04 },
  sky: { top: '#86506a', low: '#ffa27a', power: 2.0 },
  ground: { tint: '#8a4a36', power: 0.62 },
  view: { top: '#3a1a34', low: '#ff7a3c', haze: '#6e2c26', far: [14, 190] },
  grade: { exposure: 0.98, tint: [1.02, 0.99, 0.99], sat: 1.06, contrast: 1.12, bloom: 0.36, vig: 0.3 },
  stars: 0,
  lamps: 0,
  disc: 0,
};

const NOISE = `
  float n21(vec2 p) { p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float soft(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(n21(i), n21(i+vec2(1,0)), f.x), mix(n21(i+vec2(0,1)), n21(i+vec2(1,1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float s = 0., a = .5;
    for (int i = 0; i < 5; i++) { s += a*soft(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; }
    return s;
  }
`;

// Dark evening clouds, lit from below, with a bright gap over the horizon.
function sky(mood) {
  const from = new THREE.Vector3(...mood.sun.from).normalize();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(400, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      uniforms: { sunDir: { value: from }, time: { value: 0 } },
      vertexShader: `
        varying vec3 d;
        void main() {
          d = normalize(position);
          vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.);
          gl_Position = p.xyww;
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 d;
        uniform vec3 sunDir;
        uniform float time;
        ${NOISE}
        void main() {
          vec3 n = normalize(d);
          float y = max(n.y, 0.);
          float side = dot(normalize(n.xz + 1e-5), normalize(sunDir.xz)); // 1 towards the sun
          float s = max(dot(n, sunDir), 0.);
          float warm = smoothstep(-.55, .95, side);
          vec3 low = mix(vec3(.62,.115,.055), vec3(1.7,.66,.22), warm);
          vec3 mid = mix(vec3(.20,.040,.062), vec3(.60,.12,.075), warm);
          vec3 top = vec3(.050,.022,.060);
          vec3 c = mix(low, mid, smoothstep(.0, .17, y));
          c = mix(c, top, smoothstep(.10, .62, y));
          c += vec3(1.7,.62,.17) * (pow(s, 40.)*.9 + pow(s, 7.)*.22);
          // clouds on a flat ceiling, so they come closer together towards the horizon
          vec2 uv = n.xz / (y + .13) * vec2(.62, .95) + vec2(time*.004, 3.7);
          vec2 warp = vec2(fbm(uv*1.7 + 7.), fbm(uv*1.7 + 19.)) - .5;
          float a = fbm(uv*1.05 + warp*.9);
          float b = fbm(uv*3.1 + warp*2.2 + 4.);
          float body = a*.68 + b*.40;
          float cover = smoothstep(.36, .60, body);
          // the side that looks at the sun burns
          vec2 to = normalize(sunDir.xz + 1e-4) * vec2(.13, .19);
          float ahead = fbm((uv + to)*1.05 + warp*.9)*.68 + fbm((uv + to*.6)*3.1 + warp*2.2 + 4.)*.40;
          float edge = clamp((body - ahead)*4.2 + .16, 0., 1.);
          float high = smoothstep(.04, .55, y);
          vec3 dark = mix(vec3(.150,.036,.050), vec3(.036,.020,.044), high);
          vec3 lit = mix(vec3(1.05,.21,.06), vec3(1.9,.72,.22), warm) * mix(1., .20, high);
          float thinness = 1. - smoothstep(.48, .74, body);
          vec3 cloud = mix(dark, lit, clamp(edge*.95 + thinness*.38*(1.-high), 0., 1.) * (.45 + .55*warm));
          c = mix(c, cloud, cover * smoothstep(.0, .075, y) * .96);
          gl_FragColor = vec4(c, 1.);
        }
      `,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -9;
  return dome;
}

// road: { z: where it crosses, turn }, path: the footpath that is walked. Both are bare earth.
// bare: places [x, z, radius] where nothing grows. without: the same, but the rest of the meadow stays exactly as it was, so that a scene
// goes on in the same place when something new stands in it.
export function makeLand(scene, { path = [], road = { width: 1.35 }, seed = 7, mood = EVENING, grass = 1, bare = [], without = [] } = {}) {
  const trail = pathOf(path.length > 1 ? path : [[0, 10], [0, 2]]);
  const steps = Math.ceil(trail.length / 0.2);
  const line = Array.from({ length: steps + 1 }, (_, i) => trail.at((i / steps) * trail.length));
  const onTrail = (x, z) => {
    let best = 99;
    for (const p of line) best = Math.min(best, (p.x - x) ** 2 + (p.z - z) ** 2);
    return Math.sqrt(best);
  };
  const roadAt = (x) => 0.12 * x * Math.tan(12 * RAD) + 0.5 * Math.sin(x * 0.11) - 0.05;
  const height = (x, z) => {
    const r = Math.hypot(x, z - 3);
    const far = ease((r - 13) / 60);
    const near = 0.05 * (soft(x * 0.35 + 4, z * 0.35) - 0.5) + 0.03 * (soft(x * 1.3, z * 1.3 + 7) - 0.5);
    const rise = -0.016 * clamp(z, -10, 30); // the car stands a little higher than the place where the walk begins
    const hills =
      far * (11 * soft(x * 0.023 + 3.3, z * 0.023 + 1.7) - 4.6 + 9 * ease((x - 12) / 46) + 3.5 * ease((-x - 30) / 50)) + far * 2.2 * (soft(x * 0.085, z * 0.085) - 0.5);
    // long rounded ridges behind each other, all around
    const back = ease((r - 62) / 95) * (5 + 21 * soft(x * 0.0125 + 8.6, z * 0.0125 + 2.2) + 5 * soft(x * 0.041, z * 0.041 + 3));
    return near * (1 - far) + rise + hills + back;
  };
  const group = new THREE.Group();
  scene.add(group);
  const dome = sky(mood);
  group.add(dome);

  // How far off something is, from 0 to 1, for what is only told apart from close by.
  const OFF = (metres, from = 10, to = 34) => `smoothstep(${from}., ${to}., ${metres})`;

  // ---------- The ground ----------
  const cells = 260;
  const pos = [];
  const index = [];
  const wide = (u) => Math.sign(u) * (Math.abs(u) * 15 + Math.abs(u) ** 4 * 175);
  for (let j = 0; j <= cells; j += 1)
    for (let i = 0; i <= cells; i += 1) {
      const x = wide((i / cells) * 2 - 1);
      const z = wide((j / cells) * 2 - 1) + 4;
      pos.push(x, height(x, z), z);
    }
  for (let j = 0; j < cells; j += 1)
    for (let i = 0; i < cells; i += 1) {
      const a = j * (cells + 1) + i;
      index.push(a, a + cells + 1, a + 1, a + 1, a + cells + 1, a + cells + 2);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const POINTS = 14;
  const marks = Array.from({ length: POINTS }, (_, i) => {
    const p = trail.at((i / (POINTS - 1)) * trail.length);
    return new THREE.Vector2(p.x, p.z);
  });
  // How bare the earth is at a place: 1 on the road or the path, 0 in the meadow.
  const BARE = `
        uniform vec2 marks[${POINTS}];
        uniform float roadWide;
        ${NOISE}
        float gone(vec2 p, vec2 a, vec2 b) { vec2 q = b - a; float t = clamp(dot(p-a, q)/max(dot(q,q),1e-5), 0., 1.); return length(p - a - q*t); }
        float far_, trail_, road_, rut_;
        float bareOf(vec2 p) {
          float far = 99.;
          for (int i = 0; i < ${POINTS - 1}; i++) far = min(far, gone(p, marks[i], marks[i+1]));
          float wob = fbm(p*2.3)*.42 + fbm(p*9.)*.12;
          float trail = 1. - smoothstep(.10, .36, far - .10 + wob*.75 - .20);
          float z = p.y - (.12*p.x*${Math.tan(12 * RAD).toFixed(4)} + .5*sin(p.x*.11) - .05);
          float road = 1. - smoothstep(-.12, .34, abs(z) - roadWide + wob*.9 - .25);
          rut_ = exp(-pow((abs(z) - .64)/.17, 2.));
          float strip = (1. - smoothstep(.12, .34, abs(z) + wob*.4 - .1)) * .55;
          far_ = far; trail_ = trail; road_ = road;
          return max(trail*(.82 + .18*smoothstep(.35, .6, fbm(p*5.))), road*(1.-strip));
        }`;
  const earth = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.96 });
  earth.onBeforeCompile = (s) => {
    s.uniforms.marks = { value: marks };
    s.uniforms.roadWide = { value: road.width };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 here;').replace('#include <begin_vertex>', '#include <begin_vertex>\nhere = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 here;
        ${BARE}
        float ground_;
        vec3 land(vec2 p) {
          float bare = bareOf(p);
          float far = far_, trail = trail_, road = road_, rut = rut_;
          // Far away a meadow is one soft colour. With all its patches and tufts the hills would look sprinkled, and nobody paints them so.
          float off = ${OFF('length(vViewPosition)')};
          float detail = mix(fbm(p*15.), .5, off);
          float fine = fbm(p*88.);
          float dust = fbm(p*3.4 + 31.);
          vec3 dirt = mix(vec3(.215,.118,.074), vec3(.36,.215,.138), clamp(detail*.62 + fine*.24 + (dust-.4)*.9, 0., 1.));
          dirt *= 1. - .34*rut*road - .16*trail*(1.-smoothstep(0.,.2,far));
          float dry = mix(smoothstep(.35, .7, fbm(p*.55 + 9.)), .5, off*.65);
          vec3 green = mix(vec3(.10,.115,.040), vec3(.24,.185,.075), dry) * (.62 + .75*detail);
          ground_ = bare*(detail*.55 + fine*.16 + dust*.5) - rut*road*1.6 - trail*.5 + (1.-bare)*(detail*1.4 + fine*.6);
          return mix(green, dirt, bare);
        }`,
      )
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= land(here.xz);')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec2 q = here.xz;
          float e = .006;
          land(q); float h0 = ground_;
          land(q + vec2(e, 0.)); float hx = ground_;
          land(q + vec2(0., e)); float hz = ground_;
          float k = .013 * (1. - smoothstep(6., 22., length(vViewPosition)));
          vec3 bump = normalize(vec3(-(hx-h0)/e*k, 1., -(hz-h0)/e*k));
          vec3 up = (viewMatrix * vec4(0.,1.,0.,0.)).xyz;
          normal = normalize(normal + (viewMatrix * vec4(bump, 0.)).xyz - up);
        }`,
      );
  };
  // The same ground in flat colours: the path and the road, the meadow, and the hills far away.
  const flatGround = ([path, meadow, hills]) => new THREE.ShaderMaterial({
    uniforms: { marks: { value: marks }, roadWide: { value: road.width }, path: { value: path }, meadow: { value: meadow }, hills: { value: hills } },
    vertexShader: 'varying vec3 here; varying float deep; void main() { here = (modelMatrix * vec4(position, 1.)).xyz; vec4 seen = viewMatrix * vec4(here, 1.); deep = -seen.z; gl_Position = projectionMatrix * seen; }',
    fragmentShader: `varying vec3 here; varying float deep; uniform vec3 path, meadow, hills; ${BARE}
      void main() { gl_FragColor = vec4(deep > 30. ? hills : bareOf(here.xz) > .5 ? path : meadow, 1.); }`,
  });
  const ground = new THREE.Mesh(geometry, earth);
  ground.receiveShadow = true;
  ground.name = 'ground';
  group.add(ground);

  // How bare the earth is at a place: 1 on the road or the path, 0 in the meadow. The grass keeps off it.
  const bareAt = (x, z) => {
    const wob = soft(x * 2.3, z * 2.3) * 0.4;
    const t = (1 - ease((onTrail(x, z) - 0.13 + wob * 0.42) / 0.36)) * (0.86 + 0.14 * ease((soft(x * 5, z * 5) - 0.3) / 0.3));
    const d = Math.abs(z - roadAt(x));
    const r = 1 - ease((d - road.width + 0.12 + wob * 0.5) / 0.4);
    const strip = 1 - ease((d - 0.1) / 0.26);
    return Math.max(t, r * (1 - strip * 0.75));
  };

  // ---------- Grass ----------
  const time = { value: 0 };
  const legs = { value: [new THREE.Vector3(0, -9, 0), new THREE.Vector3(0, -9, 0)] }; // where somebody walks, the grass gives way
  // How the wind and somebody's legs bend a blade. Whoever draws the grass in another way needs the same, see paint.js.
  const wind = {
    uniforms: { time, legs },
    words: 'attribute float high; uniform float time; uniform vec3 legs[2];',
    bend: `{
          vec3 o = instanceMatrix[3].xyz;
          float gust = sin(time*1.1 + o.x*.32 + o.z*.21)*.5 + sin(time*2.3 + o.x*.9 - o.z*.6)*.3 + sin(time*4.9 + o.x*3.1 + o.z*2.7)*.2;
          float bend = high*high*(.045 + .055*gust);
          transformed.x += bend;
          transformed.z += bend*.4;
          for (int i = 0; i < 2; i++) {
            vec2 away = o.xz - legs[i].xz; // a whole tuft gives way to one side, or its blades are stretched across the foot
            float close = 1. - smoothstep(.05, .34, length(away));
            transformed.xz += normalize(away + 1e-4) * close*close*.13*high;
            transformed.y -= close*close*.07*high*high;
          }
        }`,
  };
  const blades = (seedOf, count, tall, wideAt) => {
    const r = chance(seedOf);
    const [p, n, c, k, ix] = [[], [], [], [], []];
    for (let b = 0; b < count; b += 1) {
      const a = r() * Math.PI * 2;
      const out = Math.sqrt(r()) * 0.075;
      const [bx, bz] = [Math.cos(a) * out, Math.sin(a) * out];
      const lean = (0.25 + r() * 0.75) * 0.7;
      const way = a + (r() - 0.5) * 1.6;
      const h = tall * (0.55 + r() * 0.6);
      const w = wideAt * (0.7 + r() * 0.6);
      const face = r() * Math.PI;
      const from = p.length / 3;
      const tint = 0.8 + r() * 0.4;
      for (let s = 0; s <= 4; s += 1) {
        const u = s / 4;
        const push = lean * h * u * u;
        const x = bx + Math.cos(way) * push;
        const z = bz + Math.sin(way) * push;
        const y = h * u * (1 - 0.18 * lean * u);
        const half = (w / 2) * (1 - u) ** 0.7;
        p.push(x - Math.cos(face) * half, y, z - Math.sin(face) * half, x + Math.cos(face) * half, y, z + Math.sin(face) * half);
        const nx = Math.sin(face) * 0.45;
        const nz = -Math.cos(face) * 0.45;
        n.push(nx, 0.9, nz, nx, 0.9, nz);
        const l = tint * mix(0.28, 1.15, u ** 0.8);
        c.push(l, l, l, l, l, l);
        k.push(u, u);
        if (s < 4) {
          const i = from + s * 2;
          ix.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.setAttribute('high', new THREE.Float32BufferAttribute(k, 1));
    g.setIndex(ix);
    return g;
  };
  const toSun = new THREE.Vector3(...mood.sun.from).normalize();
  const green = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  green.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, wind.uniforms);
    s.uniforms.toSun = { value: toSun };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${wind.words} varying float up_; varying vec3 at_; varying vec3 stands_;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        up_ = high;
        ${wind.bend}
        at_ = instanceMatrix[3].xyz + transformed;
        stands_ = normalMatrix * (mat3(instanceMatrix) * vec3(0., 1., 0.));`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float up_; varying vec3 at_; varying vec3 stands_; uniform vec3 toSun;')
      // A tuft that is far off has no dark foot, no bright tip and no dark back for itself. It lies in the light like the ground it stands on.
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(1.), vec3(1., .82, .86) / mix(.28, 1.15, pow(up_, .8)), ${OFF('distance(at_, cameraPosition)', 6, 20)} * .8);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = normalize(mix(normal, normalize(stands_), ${OFF('distance(at_, cameraPosition)', 6, 20)} * .8));`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec3 look = normalize(at_ - cameraPosition);
          float off = ${OFF('distance(at_, cameraPosition)', 6, 20)} * .8;
          float through = pow(max(dot(look, toSun), 0.), 3.);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.5,.66,.28) * (through*1.3 + .06) * mix(up_, .22, off);
        }`,
      );
  };
  const r = chance(seed * 977 + 5);
  const kinds = [blades(11, 9, 0.2, 0.0085), blades(23, 8, 0.27, 0.0095), blades(37, 11, 0.13, 0.008)];
  const wild = blades(51, 18, 0.3, 0.026);
  // Laid out in squares, so that only the ones in front of the eyes have to be drawn.
  const UP = new THREE.Vector3(0, 1, 0);
  const put = (g, count, where, cell, lies = false) => {
    const squares = new Map();
    const q = new THREE.Quaternion();
    let n = 0;
    for (let i = 0; i < count * 6 && n < count; i += 1) {
      const p = where();
      if (!p) continue;
      const [x, z, size] = p;
      q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.3, r() * 6.3, (r() - 0.5) * 0.3));
      // Far off a tuft stands on a slope as the slope lies, so that it gets as much light as the ground around it.
      if (lies) q.premultiply(new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(height(x - 0.4, z) - height(x + 0.4, z), 0.8, height(x, z - 0.4) - height(x, z + 0.4)).normalize()));
      const wideness = 0.85 + r() * 0.7;
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z) - 0.012, z), q, new THREE.Vector3(size * wideness, size, size * wideness));
      const dry = clamp(soft(x * 0.55 + 9, z * 0.55) * 1.5 - 0.35 + (r() - 0.5) * 0.5);
      const key = `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
      n += 1;
      if (without.some(([a, b, c]) => Math.hypot(x - a, z - b) < c)) continue;
      if (!squares.has(key)) squares.set(key, []);
      squares.get(key).push([m, new THREE.Color().setRGB(mix(0.12, 0.27, dry), mix(0.165, 0.225, dry), mix(0.05, 0.085, dry))]);
    }
    for (const list of squares.values()) {
      const mesh = new THREE.InstancedMesh(g, green, list.length);
      list.forEach(([m, tint], i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, tint);
      });
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      mesh.boundingSphere.radius += 0.15; // the wind moves the tips
      mesh.name = 'grass';
      group.add(mesh);
    }
  };
  const free = (x, z) => !bare.some(([a, b, c]) => Math.hypot(x - a, z - b) < c);
  const meadow = (reach, back) => () => {
    const s = line[Math.floor(r() * line.length)];
    const [x, z] = r() < 0.55 ? [s.x + (r() - 0.5) * reach, s.z + (r() - 0.5) * reach] : [(r() - 0.5) * 2 * back, mix(-back * 0.7, back, r())];
    const b = bareAt(x, z);
    if (!free(x, z) || r() < b * 1.35) return null;
    const wildness = 0.55 + 0.9 * soft(x * 0.7 + 2, z * 0.7);
    return [x, z, wildness * (1 - 0.55 * b) * (0.8 + r() * 0.45)];
  };
  const many = Math.round(5200 * grass);
  for (const g of kinds) put(g, many, meadow(5.5, 11), 2.2);
  put(wild, Math.round(9000 * grass), () => {
    const a = r() * Math.PI * 2;
    const d = 8 + r() ** 1.5 * 62;
    const [x, z] = [Math.cos(a) * d, 3 + Math.sin(a) * d];
    if (r() < bareAt(x, z)) return null;
    return [x, z, 0.55 + 0.7 * soft(x * 0.3, z * 0.3) + d * 0.02];
  }, 16, true);

  // ---------- Stones ----------
  const stoneShape = new THREE.IcosahedronGeometry(1, 1);
  const sp = stoneShape.attributes.position;
  for (let i = 0; i < sp.count; i += 1) {
    const v = new THREE.Vector3().fromBufferAttribute(sp, i);
    const k = 0.78 + 0.4 * soft(v.x * 2 + 5, v.y * 2 + v.z * 3);
    sp.setXYZ(i, v.x * k, v.y * k * 0.62, v.z * k);
  }
  stoneShape.computeVertexNormals();
  const stones = new THREE.InstancedMesh(stoneShape, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }), 900);
  const m = new THREE.Matrix4();
  let n = 0;
  for (let i = 0; i < 9000 && n < 900; i += 1) {
    const s = line[Math.floor(r() * line.length)];
    const [x, z] = r() < 0.6 ? [s.x + (r() - 0.5) * 1.6, s.z + (r() - 0.5) * 0.6] : [(r() - 0.5) * 16, roadAt(0) + (r() - 0.5) * 4];
    if (r() > bareAt(x, z) * 0.9 + 0.06 || !free(x, z)) continue;
    const size = 0.0035 + 0.017 * r() ** 5 + (onTrail(x, z) > 0.45 ? 0.02 * r() ** 5 : 0);
    m.compose(new THREE.Vector3(x, height(x, z) + size * 0.15, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 0.6, r() * 6.3, r() * 0.6)), new THREE.Vector3(size * (0.8 + r() * 0.6), size, size * (0.8 + r() * 0.6)));
    stones.setMatrixAt(n, m);
    const g = 0.22 + r() * 0.2;
    stones.setColorAt(n, new THREE.Color(g * 1.12, g * 0.9, g * 0.74));
    n += 1;
  }
  stones.count = n;
  stones.castShadow = stones.receiveShadow = true;
  stones.frustumCulled = false;
  group.add(stones);

  return {
    group,
    height,
    bareAt,
    roadAt,
    update(t, feet = []) {
      time.value = t;
      feet.forEach((f, i) => legs.value[i]?.set(...f));
      dome.material.uniforms.time.value = t;
    },
    dome,
    ground,
    flatGround,
    wind,
  };
}
