// The viewer's own car around them: the door with everything on it, the frame of its window, the side mirror and the seat. Its shapes and how much light
// gets to every point of it were worked out once, by scripts/car/make.mjs, and are in one file. Here it stands in the light of the place, and its mirror
// shows what is behind it.
//
// In its own space x goes to the back of the car, y up from the lower edge of the window and z into the car from the window. The door is the one on the
// right. In a car that is seen from its other side everything is turned around as in a mirror.
import * as THREE from 'three';
import { AROUND_FRAGMENT } from './surroundings.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const RAD = Math.PI / 180;
const { clamp, lerp: mix } = THREE.MathUtils;
const bright = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const COLOURED = 0.45; // how much of the colour of the light counts in the car. The eyes get used to it, and what is thrown back by an edge has all of it

let file = null;
export const readCar = async (url = '/composite/car/car.bin') => (file ??= (async () => {
  const res = await fetch(url);
  if (!res.ok) { file = null; throw new Error('the car is missing'); }
  const all = await res.arrayBuffer();
  const long = new DataView(all).getUint32(0, true);
  return { ...JSON.parse(new TextDecoder().decode(new Uint8Array(all, 8, long))), all, begin: 8 + long };
})());

// ---------- How the light gets in ----------
// got: six numbers for a point, how much of the light from each side gets there. A door that is a little open is between two of the three times.
const VERTEX = `
  attribute vec4 lit0, lit1, lit2, lit3, lit4;
  uniform vec3 cDoors; // how much each of the three positions of the door counts
  uniform mat4 cIntoCar;
  varying vec3 cMore, cLess, cIn, cOwn; // cOwn: where it is on its own part
`;
const VERTEX_MAIN = `
  {
    vec3 more = cDoors.x * vec3(lit0.x, lit0.z, lit1.x) + cDoors.y * vec3(lit1.z, lit2.x, lit2.z) + cDoors.z * vec3(lit3.x, lit3.z, lit4.x);
    vec3 less = cDoors.x * vec3(lit0.y, lit0.w, lit1.y) + cDoors.y * vec3(lit1.w, lit2.y, lit2.w) + cDoors.z * vec3(lit3.y, lit3.w, lit4.y);
    cMore = more * more; cLess = less * less;
  }
  cIn = (cIntoCar * modelMatrix * vec4(transformed, 1.)).xyz;
  cOwn = position;
`;
// What of the outside can be seen from a point of the car in a direction: through the window or the open door, the windscreen, and the windows on the
// other side. From outside everything can be seen but the car itself. In the space of the car.
export const THROUGH = `
  uniform vec3 cPane[4], cGap[4]; // the edges of the window and of the hole that the door closes: inside of them is more than 0
  uniform float cWide; // how far the door is open, from 0 to 1
  float cSharp(float e, float s) { return smoothstep(-s, s, e); }
  float cInside(vec2 q, vec3 a, vec3 b, vec3 c, vec3 d) { vec3 p = vec3(q, 1.); return min(min(dot(a, p), dot(b, p)), min(dot(c, p), dot(d, p))); }
  float cBox(vec2 q, vec4 b) { return min(min(q.x - b.x, b.y - q.x), min(q.y - b.z, b.w - q.y)); }
  float cThrough(vec3 p, vec3 r, float rough) {
    float wide = .01 + 2. * rough * rough, seen = 0., free = 1.;
    // How much of what a rough surface throws back goes towards the car. Along its side that changes slowly, not from one point to the next.
    float lean = smoothstep(-wide, wide, r.z);
    if (lean > 0.) { float t = max(0., (-.05 - p.z) / max(r.z, .5 * wide)); free = 1. - lean * cSharp(cBox(p.xy + r.xy * t, vec4(-2., 2.75, -.86, .72)), wide * t + .02); }
    if (r.z < -1e-3) {
      float t = max(0., p.z / -r.z), s = wide * t + .004;
      vec2 q = p.xy + r.xy * t;
      seen = max(cSharp(cInside(q, cPane[0], cPane[1], cPane[2], cPane[3]), s) * (1. - .6 * cWide), cSharp(cInside(q, cGap[0], cGap[1], cGap[2], cGap[3]), s) * cWide);
    } else if (r.z > 1e-3) {
      float t = max(0., (1.45 - p.z) / r.z), s = wide * t + .01;
      vec2 q = p.xy + r.xy * t;
      seen = cSharp(max(cBox(q, vec4(-.6, .36, 0., .595)), cBox(q, vec4(.5, 1.95, 0., .595))), s);
    }
    float down = .68 * r.x - .85 * r.y; // the windscreen goes up from the front edge of the dashboard to the front edge of the roof
    if (down < -1e-3) { float t = -(.68 * (p.x + .95) - .85 * (p.y + .02)) / down; if (t > 0.) { vec3 q = p + r * t; seen = max(seen, cSharp(cBox(vec2(q.z, (q.y + .02) / .68), vec4(.06, 1.42, 0., 1.)), wide * t + .01)); } }
    if (r.x > 1e-3) { float t = max(0., (2.1 - p.x) / r.x); seen = max(seen, cSharp(cBox(p.zy + r.zy * t, vec4(.1, 1.4, .06, .6)), wide * t + .01)); }
    return mix(free, seen, smoothstep(-.045, -.005, p.z));
  }
`;
const FRAGMENT = `
  uniform vec3 cSide[6]; // the light from the right, the left, above, below, behind and ahead, in the space of the car
  uniform mat3 cTurnIn;
  uniform float cGrainy, cEyes; // how strong its small pattern is, and how much more is seen in the dark by eyes that are used to it
  uniform float cTrue, cGloss; // how much is as bright as it really is in this place, and how bright what is thrown back is inside
  uniform vec3 cSun; // how much the sun counts, in the colour that it has there
  uniform float cSeam; // where a stitched seam runs along the car on this part, or nothing
  uniform sampler2D cPattern;
  uniform vec4 cClose[14]; // parts of the viewer that are close to it, as balls: where, and how large
  varying vec3 cMore, cLess, cIn, cOwn;
  uniform mat4 modelMatrix;
  vec3 cWorld(vec3 v) { return (vec4(v, 0.) * viewMatrix).xyz; }
  ${THROUGH}
  float cCovered(vec3 p, vec3 n) { float open = 1.; for (int i = 0; i < 14; i++) if (cClose[i].w > 0.) { vec3 d = cClose[i].xyz - p; float l = max(dot(d, d), cClose[i].w * cClose[i].w * 1.02); open *= 1. - clamp(dot(n, d) / sqrt(l) + .15, 0., 1.) * .85 * cClose[i].w * cClose[i].w / l; } return open; }
`;
// A little leather, or cloth, along the direction in which the surface looks the most. And a seam with its stitches: a fold, and a thread every 7 mm.
const PATTERN = `
  if (cGrainy > 0.) {
    vec3 cw = abs(cTurnIn * cWorld(normal));
    vec2 cp = cw.z > cw.x && cw.z > cw.y ? cIn.xy : cw.y > cw.x ? cIn.xz : cIn.zy;
    vec2 cg = (texture2D(cPattern, cp * 21.).xy + .6 * texture2D(cPattern, cp.yx * 47.).xy - .8) * cGrainy * .13;
    normal = normalize(normal + (viewMatrix * vec4(cw.z > cw.x && cw.z > cw.y ? vec3(cg, 0.) : cw.y > cw.x ? vec3(cg.x, 0., cg.y) : vec3(0., cg.y, cg.x), 0.)).xyz);
  }
  if (cSeam > 0. && cOwn.y > -.02) {
    float d = cOwn.z - cSeam, fold = exp(-d * d / 2.6e-6), l = max(0., abs(fract(cOwn.x / .0072) - .5) * .0072 - .0021), r = length(vec2(l, d)) / .0007;
    float thread = 1. - smoothstep(.75, 1.15, r);
    vec3 across = normalize((viewMatrix * modelMatrix * vec4(0., 0., 1., 0.)).xyz);
    normal = normalize(normal + across * mix(-d / .0016 * fold * .9, d / .0007 * .8, thread));
    diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .55 * exp(-d * d / 7e-7)), vec3(.085, .078, .074), thread);
  }
`;
const LIGHT = `
  #if defined( RE_IndirectDiffuse )
  {
    vec3 cn = cTurnIn * cWorld(geometryNormal), cr = cTurnIn * cWorld(reflect(-geometryViewDir, geometryNormal));
    float cAlone = cCovered(cIn, cn);
    // From outside it is as bright as everything else.
    float cGot = cMore.x + cLess.x + cMore.y + cLess.y + cMore.z + cLess.z, cOut = smoothstep(.12, .5, cGot);
    #ifdef MIRRORED_CAR
      float cUsed = cTrue, cBacks = cTrue;
    #else
      float cUsed = mix(cEyes, 1., cOut), cBacks = mix(cGloss, cTrue, cOut);
    #endif
    reflectedLight.directDiffuse *= cSun; reflectedLight.directSpecular *= cSun; clearcoatSpecularDirect *= cSun;
    irradiance += PI * cUsed * cAlone * (cMore.x * cSide[0] + cLess.x * cSide[1] + cMore.y * cSide[2] + cLess.y * cSide[3] + cMore.z * cSide[4] + cLess.z * cSide[5]);
    float cOpen_ = clamp(cGot * 1.6, 0., 1.);
    #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
      vec3 cBack = getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);
      cBack = mix(cBack, vec3(dot(cBack, vec3(.2126, .7152, .0722))), smoothstep(.25, .55, material.roughness) * ${(1 - COLOURED).toFixed(2)});
      radiance += cBack * cThrough(cIn, cr, material.roughness) * mix(.35 + .65 * cOpen_, 1., .5) * mix(1., cAlone, .7) * cBacks;
      #ifdef USE_CLEARCOAT
        clearcoatRadiance += getIBLRadiance(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness) * cThrough(cIn, cTurnIn * cWorld(reflect(-geometryViewDir, geometryClearcoatNormal)), material.clearcoatRoughness) * cBacks;
      #endif
    #endif
  }
  #endif
`;

// ---------- The mirror ----------
// What is seen in it is what a ray meets that is thrown back by the glass: first the side of the car, and behind it the place. Every point of the car goes to
// where it is seen in the glass. That spot has to be looked for, because the glass is a part of a ball.
const MIRRORED = `
  uniform vec4 cBall; // the middle of the ball, and its radius
  uniform vec3 cGlass, cAhead; // the middle of the glass, and where it looks
  varying vec3 cSeems; // where it seems to be, behind the glass
  varying float cBefore;
`;
const MIRRORED_MAIN = `
  vec3 cPoint = (modelMatrix * vec4(transformed, 1.)).xyz;
  // What is beside the glass or behind it isn't seen. It goes to the plane of the glass, far beside it, so that nothing is torn.
  cBefore = dot(cPoint - cGlass, cAhead) - .012;
  cPoint -= cAhead * min(0., cBefore);
  vec3 cN = normalize(normalize(cameraPosition - cBall.xyz) + normalize(cPoint - cBall.xyz)), cM;
  for (int i = 0; i < 7; i++) {
    cM = cBall.xyz + cN * cBall.w;
    vec3 a = cameraPosition - cM, b = cPoint - cM;
    float la = length(a), lb = length(b);
    cN = normalize(mix(cN, normalize(a / la + b / lb), 1. / (1. + .5 * cBall.w * (1. / la + 1. / lb))));
  }
  cM = cBall.xyz + cN * cBall.w;
  // In a glass like that everything seems to stand behind it, within half of the radius of the ball. There a straight edge stays nearly straight, and what
  // is in the middle between two points of a long part stays in the middle of it.
  float cFar = distance(cPoint, cM);
  cSeems = cM - normalize(cameraPosition - cM) * cFar * cBall.w / (cBall.w + 2. * cFar);
  mvPosition = viewMatrix * vec4(cSeems, 1.);
  gl_Position = projectionMatrix * mvPosition;
`;
// The edge of the glass is ground a little aslant, and a dark seal is around it. Where it is close to the frame, the frame is seen in it.
const GROUND = [0.957, 0.984]; // from where to where, in parts of the way from its middle to its edge
const ON_GLASS = `
  uniform mat4 projectionMatrix;
  uniform vec4 cBall;
  uniform vec3 cGlass, cAcross, cUp;
  uniform float cSquare;
  varying vec3 cSeems;
  varying float cBefore;
  float cBeyond(vec3 on) { return pow(pow(abs(dot(on, cUp)), cSquare) + pow(abs(dot(on, cAcross)), cSquare), 1. / cSquare); } // cAcross and cUp are as long as one part of its width and height
`;
// Every point of it is drawn right in front of the glass, and what is further away further back. That is worked out for each point of the picture: between the
// corners of a long part the glass bulges further than two parts of a car are apart, so one would come through the other with a ragged edge.
const ON_GLASS_MAIN = `
  if (cBefore < 0.) discard;
  {
    vec3 way = normalize(cSeems - cameraPosition), to = cameraPosition - cBall.xyz;
    float b = dot(to, way), d = b * b - dot(to, to) + cBall.w * cBall.w;
    if (d < 0.) discard;
    vec3 on = cameraPosition - way * (b + sqrt(d));
    if (cBeyond(on - cGlass) > ${GROUND[0].toFixed(3)}) discard;
    vec4 at = projectionMatrix * viewMatrix * vec4(on - way * .004 * (1. - 1.9 * distance(cSeems, on) / cBall.w), 1.);
    gl_FragDepth = .5 + .5 * at.z / at.w;
  }
`;
export const IN_MIRROR = { vertex: MIRRORED, vertexMain: MIRRORED_MAIN, fragment: ON_GLASS, fragmentMain: ON_GLASS_MAIN };
const GLASS_VERTEX = 'varying vec3 at_, normal_; void main() { vec4 w = modelMatrix * vec4(position, 1.); at_ = w.xyz; normal_ = (modelMatrix * vec4(normal, 0.)).xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
// The place in a direction, for the glass and for what the paint and the handles throw back. start: where the ray begins and where it goes.
const placeFragment = (colour, more, start, end) => {
  const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('the place has changed, and the mirror doesn\'t know it any more'); return s.replace(a, b); };
  let s = swap(AROUND_FRAGMENT, 'uniform vec3 from, rayX, rayY;', `vec3 from, rayX, rayY; ${more}`);
  s = swap(s, 'varying vec3 ray;', 'vec3 ray;');
  s = swap(s, /void main\(\) \{\s*if \(screen\.x > 0\.\) \{[\s\S]*?return;\s*\}/.exec(s)?.[0] ?? '?', `void main() { ${start} rayX = dFdx(ray); rayY = dFdy(ray);`);
  return `precision highp float; ${colour}${s.replace(/\}\s*$/, ` ${end} }`)}`;
};
// Seen from the corner of the eye the skyline lies very aslant in such a mirror. That is right, but in a picture it looks as if something was wrong with it.
// So the place in it is turned a little around the way that one looks back.
const LEVEL = 20;
// The place goes on as in a mirror at the edges of its picture. Turned a little to the side, and a little less wide, both edges are outside of the glass.
const ASIDE = -3.9;
const LESS = 0.16;
const SEAM = 0.037; // how far inside of the window the seam along the door is
const HIGH = 0.0115; // how far the frame stands out in front of it, in metres
const glassFragment = (colour) => placeFragment(colour, 'varying vec3 at_, normal_; uniform float dim, cLevel, cAside, cSquare; uniform vec3 cGlass, cAhead, cAcross, cUp; float out_; vec2 on_; float cEdge(vec2 p) { p = abs(p); return pow(pow(p.x, cSquare) + pow(p.y, cSquare), 1. / cSquare); }', `
  vec3 o = at_ - cGlass; on_ = vec2(dot(o, cAcross), dot(o, cUp)); out_ = cEdge(on_);
  vec3 way = normalize(cAcross * on_.x / dot(cAcross, cAcross) + cUp * on_.y / dot(cUp, cUp));
  float soft_ = max(fwidth(out_), .001);
  float slant = smoothstep(${GROUND[0].toFixed(3)} - soft_, ${GROUND[0].toFixed(3)} + soft_, out_);
  from = at_; ray = reflect(normalize(at_ - cameraPosition), normalize(normalize(normal_) + way * slant * .16));
  vec3 straight = ray;
  {
    vec3 c = reflect(normalize(cGlass - cameraPosition), cAhead); c = normalize(vec3(c.x, 0., c.z));
    float k = cos(cLevel), s = sin(cLevel); ray = ray * k + cross(c, ray) * s + c * dot(c, ray) * (1. - k);
    float t = cAside - ${LESS} * atan(c.x * ray.z - c.z * ray.x, dot(c, ray)); ray.xz = mat2(cos(t), sin(t), -sin(t), cos(t)) * ray.xz;
  }`, `
  // Where the ray leaves the frame, or meets it.
  vec3 over = straight / max(.2, dot(straight, cAhead)) * ${HIGH};
  float meets = smoothstep(.95, 1.03, cEdge(on_ + vec2(dot(over, cAcross), dot(over, cUp))));
  gl_FragColor.rgb *= dim * mix(1., .05, meets) * mix(1., .04, smoothstep(${GROUND[1].toFixed(3)} - soft_, ${GROUND[1].toFixed(3)} + soft_, out_));`);

// ---------- The light around the car ----------
// The whole place around one spot: as something that paint and chrome throw back (globe), and as six colours, the light from every side. They are compared
// with how bright it is there on average, as with everybody else, but in the colours that it really has.
function lightAround(renderer, around, colour) {
  const uniforms = { ...around, spot: { value: V() }, usual: { value: 1 } };
  const material = (vertexShader, start, end, more = {}) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader, uniforms, fragmentShader: placeFragment(colour, 'varying vec3 way_; uniform vec3 spot; uniform float usual;', `from = spot; ${start}`, end), ...more });
  const world = new THREE.Scene();
  world.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material('varying vec3 way_; void main() { way_ = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); }', 'ray = normalize(way_);', 'gl_FragColor = vec4(min(vec3(24.), gl_FragColor.rgb / usual), 1.);', { side: THREE.BackSide })));
  world.children[0].frustumCulled = false;
  // Once around and from below to above, as numbers that can be read: the root of an eighth, so that dark places are not lost.
  const [W, H] = [72, 36];
  const map = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
  const flat = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), material('varying vec3 way_; void main() { way_ = position; gl_Position = vec4(position.xy, 0., 1.); }', 'vec2 q = way_.xy * vec2(PI_, PI_ * .5); ray = vec3(sin(q.x) * cos(q.y), sin(q.y), -cos(q.x) * cos(q.y));'.replaceAll('PI_', Math.PI.toFixed(6)), 'gl_FragColor = vec4(sqrt(clamp(gl_FragColor.rgb / 8., 0., 1.)), 1.);'));
  flat.frustumCulled = false;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const camera = new THREE.Camera();
  let [globe, key, sides, sunny] = [null, null, null, [1, 1, 1]];
  return {
    get globe() { return globe?.texture ?? null; },
    get sides() { return sides; },
    get sunny() { return sunny; }, // the colour of the brightest part of the place, which is where its light comes from
    get usual() { return uniforms.usual.value; }, // how bright the place is on average, in amounts of light
    // from: the spot, in metres. Gives true when something has changed.
    read(now, from) {
      if (now === key) return false;
      key = now;
      uniforms.spot.value.set(...from);
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(map);
      renderer.render(flat, camera);
      const seen = new Uint8Array(W * H * 4);
      renderer.readRenderTargetPixels(map, 0, 0, W, H, seen);
      renderer.setRenderTarget(before);
      const sum = Array.from({ length: 6 }, () => [0, 0, 0, 0]);
      const all = [0, 0];
      const colours = [];
      for (let j = 0; j < H; j += 1) for (let i = 0; i < W; i += 1) {
        const [az, up] = [((i + 0.5) / W * 2 - 1) * Math.PI, (((j + 0.5) / H) * 2 - 1) * (Math.PI / 2)];
        const much = Math.cos(up);
        const c = [0, 1, 2].map((k) => (seen[(j * W + i) * 4 + k] / 255) ** 2 * 8);
        all[0] += bright(c) * much; all[1] += much;
        colours.push([bright(c), much, c]);
        [Math.sin(az) * much, Math.sin(up), -Math.cos(az) * much].forEach((d, axis) => { const s = sum[axis * 2 + (d > 0 ? 0 : 1)]; const w = d * d * much; for (let k = 0; k < 3; k += 1) s[k] += c[k] * w; s[3] += w; });
      }
      uniforms.usual.value = Math.max(1e-4, all[0] / all[1]);
      sides = sum.map(([r, g, b, w]) => { const c = [r, g, b].map((v) => v / w / uniforms.usual.value); return c.map((v) => mix(bright(c), v, COLOURED)); });
      const top = [0, 0, 0];
      let left = all[1] * 0.02;
      for (const [, much, c] of colours.sort((a, b) => b[0] - a[0])) { if (left <= 0) break; left -= much; for (let k = 0; k < 3; k += 1) top[k] += c[k] * much; }
      sunny = top.map((v) => 0.15 + 0.85 * (v / Math.max(1e-6, bright(top))));
      const old = globe;
      globe = pmrem.fromScene(world, 0, 0.1, 10, { size: 256 });
      old?.dispose();
      return true;
    },
    dispose() { globe?.dispose(); map.dispose(); pmrem.dispose(); flat.geometry.dispose(); flat.material.dispose(); world.children[0].geometry.dispose(); world.children[0].material.dispose(); },
  };
}

// The small pattern of leather and plastic, as how much it leans to both sides.
function patternOf(size = 128) {
  const high = new Float32Array(size * size);
  const chance = (x, y, k) => { const v = Math.sin(((x % size) + size) % size * 127.1 + (((y % size) + size) % size) * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
  // Small rounded islands with narrow valleys in between.
  const cell = size / 12;
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    let [a, b] = [9, 9];
    const [cx, cy] = [Math.floor(x / cell), Math.floor(y / cell)];
    for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) { const [u, v] = [cx + i, cy + j]; const [p, q] = [((u + 12) % 12) * 7, ((v + 12) % 12) * 13]; const d = Math.hypot((u + 0.2 + 0.6 * chance(p, q, 1)) * cell - x, (v + 0.2 + 0.6 * chance(p, q, 2)) * cell - y) / cell; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    high[y * size + x] = Math.min(1, (b - a) * 2.4) ** 0.6 + 0.12 * chance(x, y, 3);
  }
  const data = new Uint8Array(size * size * 4);
  const at = (x, y) => high[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) data.set([128 + 90 * clamp(at(x - 1, y) - at(x + 1, y), -1, 1), 128 + 90 * clamp(at(x, y - 1) - at(x, y + 1), -1, 1), 128, 255], (y * size + x) * 4);
  return Object.assign(new THREE.DataTexture(data, size, size), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, needsUpdate: true });
}

// dress: what the place does to it, see figures.js. around: the numbers of the place for its mirror, see surroundings.js. colour: helpers for its shader.
export async function makeCar({ dress, own, renderer, around, colour }) {
  const { CAR, LOOKS, OPEN, WIDE, SIDES, AIR, meshes, all, begin } = await readCar();
  const object = new THREE.Group();
  const [door, lever] = [new THREE.Group(), new THREE.Group()];
  object.add(door);
  door.position.set(CAR.hinge[0], 0, CAR.hinge[1]);
  door.add(lever);
  lever.position.set(CAR.lever[0] - CAR.hinge[0], 0, CAR.lever[1] - CAR.hinge[1]);
  const off = { body: V(), door: door.position.clone(), lever: V(CAR.lever[0], 0, CAR.lever[1]) };
  const into = { body: object, door, lever };
  const line = (corners) => corners.map((p, i) => { const q = corners[(i + 1) % corners.length]; const [ex, ey] = [q[0] - p[0], q[1] - p[1]]; const l = Math.hypot(ex, ey); return V(ey / l, -ex / l, (-ey * p[0] + ex * p[1]) / l); });
  const [HX, LX] = [CAR.hinge[0], CAR.latch];
  const pattern = patternOf();
  const shared = {
    cTrue: { value: 1 }, cGloss: { value: 1 },
    cDoors: { value: V(1, 0, 0) }, cIntoCar: { value: new THREE.Matrix4() }, cTurnIn: { value: new THREE.Matrix3() }, cSide: { value: Array.from({ length: SIDES }, () => V()) }, cWide: { value: 0 }, cEyes: { value: 1 }, cSun: { value: V(1, 1, 1) },
    cPane: { value: line(CAR.window) }, cGap: { value: line([[HX + 0.02, -0.735], [-0.16, 0.638], [LX + 0.012, 0.638], [LX + 0.012, -0.735]]) }, cPattern: { value: pattern }, cClose: { value: Array.from({ length: 14 }, () => new THREE.Vector4()) },
    cBall: { value: new THREE.Vector4() }, cGlass: { value: V() }, cAhead: { value: V(1) }, cAcross: { value: V() }, cUp: { value: V() }, cLevel: { value: 0 }, cAside: { value: 0 }, cSquare: { value: CAR.mirror.square },
  };
  const made = [];
  const materialOf = (look, mirrored, seam = 0) => {
    const l = LOOKS[look];
    const m = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...l.colour), roughness: l.rough, metalness: l.metal, clearcoat: l.coat ?? 0, clearcoatRoughness: 0.04, specularIntensity: l.spec ?? 1 });
    m.userData.kind = `the car${mirrored ? ', in its mirror' : ''}`;
    if (mirrored) m.defines = { ...m.defines, MIRRORED_CAR: '' };
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared, { cGrainy: { value: l.grain }, cSeam: { value: seam } });
      const main = `${VERTEX_MAIN}\n#include <project_vertex>\n${mirrored ? MIRRORED_MAIN : ''}`;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX}${mirrored ? MIRRORED : ''}`).replace('#include <project_vertex>', main);
      if (mirrored) shader.vertexShader = shader.vertexShader.replace('vViewPosition = - mvPosition.xyz;', 'vViewPosition = (viewMatrix * vec4(cM - cPoint, 0.)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${FRAGMENT}${mirrored ? ON_GLASS : ''}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${PATTERN}`).replace('#include <lights_fragment_maps>', LIGHT);
      if (mirrored) shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `${ON_GLASS_MAIN}\n#include <clipping_planes_fragment>`);
    };
    made.push(m);
    return m;
  };
  const read = (Kind, at, n) => new Kind(all, begin + at, n);
  const glass = { mesh: null, ball: null };
  for (const m of meshes) {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(m.points * 3);
    const from = read(Int16Array, m.pos, m.points * 4);
    const o = off[m.group];
    for (let i = 0; i < m.points; i += 1) pos.set([(from[i * 4] / 32767) * WIDE - o.x, (from[i * 4 + 1] / 32767) * WIDE - o.y, (from[i * 4 + 2] / 32767) * WIDE - o.z], i * 3);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(read(Int16Array, m.nor, m.points * 4), 4), 3, 0, true));
    const index = read(m.wide === 2 ? Uint16Array : Uint32Array, m.index, m.many);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    if (m.ball) {
      glass.ball = m.ball;
      glass.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: GLASS_VERTEX, fragmentShader: glassFragment(colour), uniforms: { ...around, dim: { value: 0.8 }, ...Object.fromEntries(['cLevel', 'cAside', 'cGlass', 'cAhead', 'cAcross', 'cUp', 'cSquare'].map((k) => [k, shared[k]])) } }));
      made.push(glass.mesh.material);
      glass.mesh.userData.key = 'mirror';
      into[m.group].add(glass.mesh);
      continue;
    }
    // Six numbers for each of three positions of the door, and two bytes to make it a whole number of fours.
    const light = new Uint8Array(m.points * 20);
    const lit = read(Uint8Array, m.light, m.points * SIDES * OPEN.length);
    for (let i = 0; i < m.points; i += 1) for (let k = 0; k < 18; k += 1) light[i * 20 + k] = lit[i * 18 + k];
    const buffer = new THREE.InterleavedBuffer(light, 20);
    for (let k = 0; k < 5; k += 1) g.setAttribute(`lit${k}`, new THREE.InterleavedBufferAttribute(buffer, 4, k * 4, true));
    const mesh = new THREE.Mesh(g, materialOf(m.look, false, m.key === 'door-soft' ? SEAM - CAR.hinge[1] : 0));
    mesh.userData.key = m.key;
    mesh.castShadow = mesh.receiveShadow = true;
    into[m.group].add(mesh);
    // Its outside is also seen in the mirror, where left and right change places.
    if (m.mirrored) {
      const other = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(g.attributes)) other.setAttribute(name, a);
      const turned = index.slice();
      for (let i = 0; i < turned.length; i += 3) [turned[i + 1], turned[i + 2]] = [turned[i + 2], turned[i + 1]];
      other.setIndex(new THREE.BufferAttribute(turned, 1));
      const twin = new THREE.Mesh(other, materialOf(m.look, true));
      Object.assign(twin.userData, { key: `${m.key}, in the mirror`, mirrored: true });
      twin.receiveShadow = true;
      into[m.group].add(twin);
    }
  }
  object.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  dress(object, own);

  // ---------- The light in the air, for whoever sits there ----------
  const [nx, ny, nz] = AIR.size;
  const few = read(Uint8Array, AIR.at, nx * ny * nz * 6 * SIDES * OPEN.length);
  const cells = Float32Array.from(few, (v) => (v / 255) ** 2);
  const air = Object.assign(new THREE.Data3DTexture(new Uint16Array(nx * ny * nz * 6 * 4), nx, ny, nz * 6), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 });
  function fillAir() {
    const n = nx * ny * nz;
    const [d, side, eyes] = [shared.cDoors.value.toArray(), shared.cSide.value.map((v) => v.toArray()), shared.cEyes.value];
    const { data } = air.image;
    for (let q = 0; q < 6; q += 1) for (let i = 0; i < n; i += 1) {
      const rgb = [0, 0, 0];
      for (let s = 0; s < OPEN.length; s += 1) if (d[s]) for (let k = 0; k < SIDES; k += 1) { const v = cells[((s * n + i) * 6 + q) * SIDES + k] * d[s]; if (v) for (let c = 0; c < 3; c += 1) rgb[c] += v * side[k][c]; }
      const at = (q * n + i) * 4;
      for (let c = 0; c < 3; c += 1) data[at + c] = THREE.DataUtils.toHalfFloat(rgb[c] * eyes);
      data[at + 3] = 15360; // 1
    }
    air.needsUpdate = true;
  }

  let last = '';
  // The light around it, for a key that says which place it is.
  const sky = lightAround(renderer, around, colour);
  let sides = null;
  function lightFrom(key, from, mirrored) {
    const now = JSON.stringify([key, from, mirrored]);
    if (sky.read(now, from)) for (const m of made) if (m.isMeshPhysicalMaterial) m.envMap = sky.globe;
    // In a car that is seen from its other side, left and right change places.
    sides = mirrored ? [sky.sides[1], sky.sides[0], ...sky.sides.slice(2)] : sky.sides;
  }
  // open: degrees of the door. pull: degrees of its handle. sun: how much of the light that has a direction gets to it. close: parts of the viewer, in the
  // space of the car.
  function set({ open = 0, pull = 0, eyes = 1.7, gloss = 1.26, real = 1, sun = 1, close = [] }) {
    door.rotation.y = open * RAD;
    lever.rotation.y = -pull * RAD;
    object.updateMatrixWorld(true);
    shared.cIntoCar.value.copy(object.matrixWorld).invert();
    shared.cTurnIn.value.setFromMatrix4(shared.cIntoCar.value).multiplyScalar(object.scale.y);
    const [a, b, c] = OPEN;
    const k = open < b ? clamp((open - a) / (b - a), 0, 1) : 1 + clamp((open - b) / (c - b), 0, 1);
    shared.cDoors.value.set(clamp(1 - k, 0, 1), 1 - Math.abs(k - 1), clamp(k - 1, 0, 1));
    shared.cWide.value = clamp(open / 40, 0, 1);
    shared.cEyes.value = eyes;
    shared.cGloss.value = gloss;
    shared.cTrue.value = real;
    shared.cSun.value.set(...sky.sunny).multiplyScalar(sun);
    sides.forEach((s, i) => shared.cSide.value[i].set(...s));
    shared.cClose.value.forEach((v, i) => (close[i] ? v.set(...close[i]) : v.set(0, 0, 0, 0)));
    const { middle, round, at, normal, wide, high, half } = glass.ball;
    const there = (p) => V(...p).sub(off.door).applyMatrix4(door.matrixWorld);
    const scale = object.scale.y;
    shared.cBall.value.set(...there(middle).toArray(), round * scale);
    shared.cGlass.value.copy(there(at));
    shared.cLevel.value = (object.scale.x < 0 ? -1 : 1) * LEVEL * RAD;
    shared.cAside.value = (object.scale.x < 0 ? -1 : 1) * ASIDE * RAD;
    const flat = (v) => V(...v).transformDirection(door.matrixWorld);
    shared.cAhead.value.copy(flat(normal));
    shared.cAcross.value.copy(flat(wide)).divideScalar(half[0] * scale);
    shared.cUp.value.copy(flat(high)).divideScalar(half[1] * scale);
    const key = JSON.stringify([shared.cDoors.value.toArray(), sides, eyes]);
    if (key !== last) { last = key; fillAir(); }
  }
  return {
    object, door, lever, CAR, shared, air, AIR, set, lightFrom,
    get usual() { return sky.usual; },
    // Without it only its shadow is there. seen: whether it is seen itself, or only hides what is behind it.
    show(on, seen = true) { for (const m of made) { m.depthWrite = on; m.colorWrite = on && seen; } },
    dispose() {
      object.removeFromParent();
      object.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const m of made) m.dispose();
      pattern.dispose();
      air.dispose();
      sky.dispose();
    },
  };
}
