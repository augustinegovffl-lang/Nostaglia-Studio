// The 3D figures in a scene that is put together: where they stand, which way they look, how they walk there, and how the light, the ground and
// the air of the place act on them. What the figure itself can do is in public/figures/figure3d.js, and everything flat is in engine.js.
//
// Their colours stay the ones of the file. As with the flat pictures, the place only says how bright it is, which colour the light has and how
// much haze lies in between, so a flat character and a 3D one beside each other look as if they stood in the same light.
import * as THREE from 'three';
import { makeCar, THROUGH } from './car.js';
import { lidsIn } from './lids.js';
import { facingAt, FAR, goingAt, RAD, thingAt } from './moves.js';
import { bringNear, HEAD as NEAR, MAIN as NEAR_MAIN, nearLight } from './near-you.js';
import { CARRY, lidAt, takesAt } from './you.js';
import { BLADES } from './blades.js';
import { bladesAround, TUFT_FRAGMENT, TUFT_VERTEX } from './tufts.js';
import { GUSTS } from './wind.js';

const HIGH = 0.09; // of its height: what is closer to the ground than this darkens it
const clamp = THREE.MathUtils.clamp;
const smooth = (k) => { const c = clamp(k, 0, 1); return c * c * (3 - 2 * c); };
const short = (degrees) => ((((degrees + 180) % 360) + 360) % 360) - 180;
let parts = null;
const figures3d = () => (parts ??= import('../figures/figure3d.js'));

// ---------- How somebody stands and goes ----------
// Somebody who gets going or stops takes shorter and slower steps, both to the same amount. How far their walk has come, in its own seconds, and
// how much of it can be seen: together they are exactly the metres that they go, so a foot stays where it stands. pace: metres in a second.
const EVERY = 1 / 48;
const walks = new WeakMap();
export function stepsAt(thing, t, pace) {
  const had = walks.get(thing);
  const table = had?.pace === pace ? had.table : [0];
  if (had?.pace !== pace) {
    const end = Math.ceil(thing.keys.at(-1).t / EVERY) + 1;
    for (let i = 1; i <= end; i += 1) table.push(table[i - 1] + rate(thing, (i - 0.5) * EVERY, pace) * EVERY);
    walks.set(thing, { pace, table });
  }
  const at = Math.min(table.length - 1, t / EVERY);
  const [i, k] = [Math.floor(at), at % 1];
  return { seconds: table[i] + ((table[i + 1] ?? table[i]) - table[i]) * k, much: Math.min(1, rate(thing, t, pace)) };
}
const rate = (thing, t, pace) => { const k = goingAt(thing, t, 0.03).speed / pace; return k < 1 ? Math.sqrt(k) : k; };
// One thing after another: what somebody does from the beginning, and from later moments on (acts.then). Gives the one at a moment, the one before it,
// and how long it has been going on.
const NOTHING = {};
export function doingAt(acts, t) {
  const all = [{ ...acts, t: 0 }, ...(acts?.then ?? [])];
  const i = Math.max(0, all.findLastIndex((x) => x.t <= t + 1e-6));
  // The same movement goes on when only the face or the eyes change.
  const same = (a, b) => a && b && a.clip === b.clip && (a.speed ?? 1) === (b.speed ?? 1) && (a.loop ?? 'again') === (b.loop ?? 'again');
  const begins = (n) => { let k = n; while (k > 0 && same(all[k], all[k - 1])) k -= 1; return all[k].t; };
  return { now: all[i], before: i ? all[i - 1] : null, since: t - all[i].t, began: begins(i), beganBefore: i ? begins(i - 1) : 0, goesOn: i > 0 && same(all[i], all[i - 1]) };
}
const OVER = 0.45; // seconds from one movement to the next
const mixed = (a = NOTHING, b = NOTHING, k = 1) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((key) => [key, (a[key] ?? 0) + ((b[key] ?? 0) - (a[key] ?? 0)) * k]));
// What the figure does at a moment, in the words of its own set(). info: what the figure says about itself. scale: how large it is here.
export function actsAt(thing, t, info, scale, { eye = null, toward = null, alive = null, seed = 1 } = {}) {
  const acts = thing.acts ?? NOTHING;
  const known = (name) => info.clips.find((c) => c.name === name);
  const usual = info.usual ?? known('Stands')?.name ?? info.clips[0]?.name;
  const play = thing.play ?? NOTHING;
  const where = thingAt(thing, t);
  const { now, before, since, began, beganBefore, goesOn } = doingAt(acts, t);
  const into = before ? smooth(since / OVER) : 1;
  // What it does with its body. The one before runs on until the next one has taken over.
  const own = (x, from) => ({ clip: known(x.clip)?.name ?? usual, // a movement that this file doesn't have is not one that can be shown
    t: from > 0 ? t - from : Math.max(0, t - (play.wait ?? 0)) + (play.from ?? 0), speed: x.speed ?? 1, loop: x.loop !== 'once' });
  const mine = own(now, began);
  const over = [];
  let main = mine;
  if (before && !goesOn && into < 1) { main = own(before, beganBefore); over.push({ ...mine, much: into }); }
  // Its own movement for going somewhere. Its feet stay where they touch the ground, because the movement goes on by metres and not by seconds.
  const steps = known(acts.walk);
  if (steps && thing.keys.length > 1) {
    const pace = Math.abs(steps.pace) * scale;
    const { seconds, much } = pace > 0.05 ? stepsAt(thing, t, pace) : { seconds: t, much: smooth(goingAt(thing, t, 0.12).speed / 0.2) };
    if (much > 0.01) over.push({ clip: steps.name, t: seconds * Math.sign(steps.pace || 1), much, loop: true });
  } else if (play.stride > 0 && known(main.clip)) Object.assign(main, { t: (where.gone / play.stride) * known(main.clip).seconds, speed: 1 });
  // Where it looks. The eyes are there first, the head follows.
  const looksAt = (x) => (x.watch && toward && eye ? { ...toward(...eye), much: 1 } : x.look ? { much: 1, ...x.look } : { yaw: 0, pitch: 0, much: 0 });
  let look = looksAt(now);
  let glance = now.eyes;
  let turns = 0;
  if (before && since < OVER * 1.4) {
    const was = looksAt(before);
    turns = Math.hypot(look.yaw - was.yaw, look.pitch - was.pitch);
    // While the head is still on its way, the eyes already look there.
    const [head, eyes] = [smooth(since / (OVER * 1.3)), smooth(since / 0.16)];
    const goal = look;
    look = { yaw: was.yaw + (goal.yaw - was.yaw) * head, pitch: was.pitch + (goal.pitch - was.pitch) * head, much: Math.max(was.much * (1 - head), goal.much * head, Math.min(was.much, goal.much)) };
    glance = mixed(before.eyes, now.eyes, eyes);
    if (goal.much && was.much) { glance.yaw = (glance.yaw ?? 0) + (goal.yaw - look.yaw) * 0.5 * eyes; glance.pitch = (glance.pitch ?? 0) + (goal.pitch - look.pitch) * 0.5 * eyes; }
  }
  const lives = acts.alive !== false && alive ? alive(t, { seed, ...(look.much && { look }) }) : null;
  // Who turns quickly to something blinks while doing it, as everybody does.
  const flick = turns > 14 && since < 0.24 ? Math.sin((since / 0.24) * Math.PI) : 0;
  const number = (key) => (now[key] === undefined && before?.[key] === undefined ? undefined : (before && since < OVER ? (before[key] ?? 0) + ((now[key] ?? 0) - (before[key] ?? 0)) * into : now[key] ?? 0));
  const face = (key) => (now[key] || (before?.[key] && since < OVER) ? (before && since < OVER ? mixed(before[key], now[key], into) : now[key]) : undefined);
  const state = { clip: main.clip, speed: main.speed, loop: main.loop, ...(over.length && { blend: over }) };
  if (look.much) state.look = look;
  if (lives && info.can.look && (look.much || !steps)) state.look = { much: look.much || 0.6, ...lives.look };
  for (const [key, v] of Object.entries({ eyes: glance, blink: Math.max(number('blink') ?? 0, lives?.blink ?? 0, lives ? flick : 0) || undefined, mouth: number('mouth'), grip: number('grip'), feeling: face('feeling'), expression: face('expression'), bones: now.bones, roll: info.can.roll ? rolledAt(thing, t) / scale : undefined })) if (v !== undefined) state[key] = v;
  return { t: main.t, state };
}
// Puts something where it is in the scene, turned as it is and as large as it is. size: of its file. where: from whereOf(). Gives how large that is, compared
// with its file.
export function putThere(object, size, thing, where, t) {
  const s = where.tall / Math.max(1e-6, size.y);
  object.position.set(where.side, where.above, -where.far);
  object.rotation.set(0, (where.facing ?? facingAt(thing, t)) * RAD, -((thing.lean ?? 0)) * RAD);
  // When the viewer pours something out of it, it is tipped around the hand that has it.
  if (where.tipped) {
    const over = new THREE.Quaternion().setFromAxisAngle(where.tipped.axis, -where.tipped.by);
    object.quaternion.premultiply(over);
    object.position.sub(where.grip).applyQuaternion(over).add(where.grip);
  }
  object.scale.setScalar(s);
  object.updateMatrixWorld(true);
  return s;
}
// Puts somebody where they are, in the pose of this moment. figure: from load() in figure3d.js. eyes: from eyesOf(). Gives how large they are, as putThere does.
export function standing(figure, thing, where, t, plan, eyes, { alive, seed } = {}) {
  const { object, info } = figure;
  const s = putThere(object, figure.size, thing, where, t);
  const { t: at, state } = actsAt(thing, t, info, s, { eye: [eyes.x, plan.view.eye + eyes.y, -eyes.z], toward: figure.toward, alive, seed });
  // Its lid, when the viewer has it in the hand and opens it: one part of it after the other, as asset.pours.opens has them.
  const lid = where.held ? lidAt(where.hold, t) : 0;
  const opens = lid > 0 ? Object.entries(plan.assets[thing.asset]?.pours?.opens ?? {}) : [];
  if (opens.length) state.bones = { ...state.bones, ...Object.fromEntries(opens.map(([part, by], i) => { const u = smooth((lid * (opens.length + 1) - i) / 2); return [part, by.map((v) => v * u)]; })) };
  // What it was given, it takes with its own hand. That holds the thing a little on its own side, beside the hand that gives it.
  if (info.can.reach) for (const [hand, { grip, much, to, has, flat, thing: what }] of Object.entries(takesAt(plan, thing.id, t))) {
    const goals = [];
    if (much > 0) {
      const [x, y, z] = figure.here(...to);
      goals.push([[x, y, z - 0.05 / s], much]);
      state.bones = { ...state.bones, chest: [6 * much, 0, 0] }; // the body goes along a little
    }
    const beside = figure.carry ? figure.carry(hand, what) : flat ? [(hand === 'left' ? 1 : -1) * CARRY.aside, CARRY.high, CARRY.before].map((v) => v * figure.size.y) : null;
    if (beside && has > 0) goals.push([beside, has]);
    const all = goals.reduce((sum, [, m]) => sum + m, 0);
    if (all > 0) state.reach = { ...state.reach, [hand]: { to: [0, 1, 2].map((i) => goals.reduce((sum, [p, m]) => sum + p[i] * m, 0) / all), much: all } };
    const both = typeof state.grip === 'number' ? { left: state.grip, right: state.grip } : state.grip;
    state.grip = { ...both, [hand]: Math.max(both?.[hand] ?? 0, grip) };
  }
  figure.set(at, state);
  return s;
}
// How far the wheels have turned: forwards when it goes the way it looks, back when it goes the other way.
function rolledAt(thing, t) {
  const { keys } = thing;
  if (keys.length < 2) return 0;
  if (thing.acts?.turns) return thingAt(thing, t).gone;
  const own = (thing.look?.facing ?? 0) * RAD;
  let sum = 0;
  const { side, far } = thingAt(thing, t);
  for (let i = 1; i < keys.length; i += 1) {
    const to = keys[i].t <= t ? keys[i] : { side, far };
    sum += (to.side - keys[i - 1].side) * Math.sin(own) - (to.far - keys[i - 1].far) * Math.cos(own);
    if (keys[i].t > t) break;
  }
  return sum;
}

// ---------- Their light and their shadow ----------
const GLOBE = `
  precision highp float;
  uniform sampler2D place;
  uniform vec4 crop;
  uniform mat4 base;
  uniform vec3 up, down, usual;
  uniform float much;
  varying vec3 way;
  vec3 toLight(vec3 c) { return mix(c / 12.92, pow((max(c, 0.) + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
  void main() {
    vec3 d = normalize(way);
    // What is behind the viewer isn't in the picture. It is about as bright as what is ahead, but without a bright spot, and soft.
    vec3 front = d.z < 0. ? d : vec3(d.x, d.y, -d.z);
    vec4 q = base * vec4(front * 40., 0.);
    vec2 p = q.w > 0. ? q.xy / q.w * .5 + .5 : vec2(.5);
    float inside = d.z < 0. ? smoothstep(1.5, .9, max(abs(p.x - .5), abs(p.y - .5)) * 2.) : 0.;
    vec2 uv = crop.xy + vec2(clamp(p.x, .02, .98), 1. - clamp(p.y, .02, .98)) * crop.zw;
    vec3 seen = toLight(textureLod(place, uv, 3.).rgb);
    vec3 around = mix(down, up, smoothstep(-.25, .3, d.y));
    vec3 c = mix(around, seen, inside);
    const vec3 eye = vec3(.2126, .7152, .0722);
    gl_FragColor = vec4(min(vec3(24.), mix(vec3(dot(c, eye)), c, much) / mix(vec3(dot(usual, eye)), usual, much)), 1.);
  }
`;
const SOFTER = `
  precision highp float;
  uniform sampler2D from;
  uniform vec2 step_;
  varying vec2 uv_;
  void main() { float s = 0.; float n = 0.; for (int i = -6; i <= 6; i++) { float w = exp(-float(i * i) / 14.); s += texture2D(from, uv_ + step_ * float(i)).a * w; n += w; } gl_FragColor = vec4(0., 0., 0., s / n); }
`;
const SCREEN = 'varying vec2 uv_; void main() { uv_ = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

// What the place does to one figure, added to whatever its own material does. own: the numbers of this one, see ownLight. within: how the light around
// it is when it sits in a car, see WITHIN.
export function dress(object, own, shared, within = null) {
  const seen = new Set();
  object.traverse((o) => { for (const m of [o.material].flat().filter(Boolean)) seen.add(m); });
  for (const m of seen) {
    const solid = !m.transparent;
    m.userData.solid = solid;
    const near = own.yMany && m.isMeshStandardMaterial; // the viewer's hands take light from it, see near-you.js
    const before = m.onBeforeCompile;
    m.onBeforeCompile = (shader, r) => {
      before?.call(m, shader, r);
      Object.assign(shader.uniforms, own, { wind: shared.wind, cBare: shared.bare }, within);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 cSpot;').replace('#include <project_vertex>', '#include <project_vertex>\ncSpot = (modelMatrix * vec4(transformed, 1.)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 cAll, cAir;
        uniform float cHaze, cGrain, cSeed, cSink, cAbove, cMirror, cTall, cDark, cTuft;
        uniform vec2 cGround;
        varying vec3 cSpot; // in the world
        ${shader.fragmentShader.includes('sampler2D cBare') ? '' : 'uniform sampler2D cBare; // the place alone as it is seen right now, see blades.js'}
        vec3 cLight(vec3 c) { return mix(c / 12.92, pow((max(c, 0.) + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
        vec3 cShown(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
        float cBright(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
        float cNoise(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        ${GUSTS}${BLADES}${near ? NEAR : ''}`)
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        float cHigh = cSpot.y;
        vec3 cBlades = vec3(0., 1., 1.);
        if (cSink > 0. && cMirror <= 0.) {
          cBlades = bladesAt(cBare, vec2(textureSize(cBare, 0)), cSpot, cHigh - cGround.x, cSink, cGround.y, cDark * exp(-max(0., cAbove - cGround.x) / .05));
          if (cTuft > 0.) cBlades.x = 0.; // blades of its own grow around it, see tufts.js
          gl_FragColor.rgb *= cBlades.z;
        }
        ${near ? NEAR_MAIN : ''}
        gl_FragColor.rgb *= cAll * (1. - .3 * cDark * exp(-max(0., cHigh - cAbove) / (.035 * cTall + .01)) * exp(-cAbove / .05));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, cAir, cHaze);
        if (cGrain > 0.) {
          vec2 cq = gl_FragCoord.xy + cSeed * 7.13;
          float cb = sqrt(-2. * log(max(1e-5, cNoise(cq)))) * cos(6.2831853 * cNoise(cq + 17.31));
          gl_FragColor.rgb = cLight(cShown(gl_FragColor.rgb) + cb * cGrain / 255. * (1. - .5 * cBright(gl_FragColor.rgb)));
        }
        if (cBlades.x > 0.) { float cs = 1. - cBlades.x * cBlades.y; gl_FragColor = vec4(gl_FragColor.rgb * (1. - cBlades.x) / max(1e-4, cs), gl_FragColor.a * cs); }
        if (cMirror > 0.) { if (cHigh > 0.) discard; float cf = cMirror * mix(1., .25, clamp(-cHigh / cTall, 0., 1.));
        ${solid ? 'gl_FragColor = vec4(gl_FragColor.rgb * cf, cf);' : 'gl_FragColor.a *= cf;'} }`);
      if (within) shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${WITHIN}`).replace('#include <lights_fragment_maps>', WITHIN_MAIN);
    };
    m.customProgramCacheKey = () => `${m.userData.kind ?? 'a figure in a scene'}${solid ? '' : ', one can see through'}${within ? ', in a car' : ''}${near ? ', close to the viewer' : ''}`;
    m.envMapIntensity = m.envMapIntensity ?? 1;
    m.needsUpdate = true;
  }
}
// In a car the light only comes through its windows and its open door. How much of it there is in the air was worked out for a grid of points, see car.js,
// and further out it is the light of the place again.
const WITHIN = `
  #define IN_A_CAR
  uniform mediump sampler3D cAirMap; // for each point of the grid the light on the six sides of a small cube, one after the other
  uniform vec3 cAirFrom, cAirTo, cAirSize, cSame; // cSame: how bright the car is, compared with how bright somebody is in this place
  uniform mat4 cIntoCar;
  uniform mat3 cTurnIn;
  ${THROUGH}
  vec3 cWorldOf(vec3 v) { return (vec4(v, 0.) * viewMatrix).xyz; }
  vec3 cSideOf(vec2 p, float z, float side) { return texture(cAirMap, vec3(p, (z + cAirSize.z * side) / (cAirSize.z * 6.))).rgb; }
  vec3 cAirAt(vec3 p, vec3 n) {
    vec3 u = clamp((p - cAirFrom) / (cAirTo - cAirFrom), 0., 1.) * (cAirSize - 1.) + .5;
    vec2 q = u.xy / cAirSize.xy;
    return cSideOf(q, u.z, n.x > 0. ? 0. : 1.) * n.x * n.x + cSideOf(q, u.z, n.y > 0. ? 2. : 3.) * n.y * n.y + cSideOf(q, u.z, n.z > 0. ? 4. : 5.) * n.z * n.z;
  }
  float cHere(vec3 p) { vec3 a = min(p - cAirFrom, cAirTo - p); return smoothstep(0., .3, p.z - cAirFrom.z) * smoothstep(-.25, .05, min(a.x, a.y)); }
`;
const WITHIN_MAIN = `
  #if defined( RE_IndirectDiffuse ) && defined( USE_ENVMAP )
  {
    vec3 cp = (cIntoCar * vec4(cameraPosition - cWorldOf(vViewPosition), 1.)).xyz;
    float ch = cHere(cp);
    irradiance += mix(getIBLIrradiance(geometryNormal), PI * cSame * cAirAt(cp, cTurnIn * cWorldOf(geometryNormal)), ch);
    #if defined( RE_IndirectSpecular )
      radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * mix(1., cThrough(cp, cTurnIn * cWorldOf(reflect(-geometryViewDir, geometryNormal)), material.roughness), ch);
      #ifdef USE_CLEARCOAT
        clearcoatRadiance += getIBLRadiance(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness) * mix(1., cThrough(cp, cTurnIn * cWorldOf(reflect(-geometryViewDir, geometryClearcoatNormal)), material.clearcoatRoughness), ch);
      #endif
    #endif
  }
  #endif
`;
export const ownLight = () => Object.fromEntries(['cHaze', 'cGrain', 'cSeed', 'cSink', 'cAbove', 'cMirror', 'cDark', 'cTuft'].map((k) => [k, { value: 0 }]).concat([['cTall', { value: 1 }], ['cAll', { value: new THREE.Vector3(1, 1, 1) }], ['cGround', { value: new THREE.Vector2() }], ['cAir', { value: new THREE.Vector3() }]]));

export function figuresIn({ renderer, scene, shared }) {
  const here = new Map(); // thing id -> { figure, url, own, touch }
  const root = new THREE.Group();
  scene.add(root);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const sun = new THREE.DirectionalLight(0xffffff, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun, sun.target);
  // The ground itself is a picture, so only the shadow is laid over it.
  const receiver = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.5, transparent: true, depthWrite: false }));
  receiver.rotation.x = -Math.PI / 2;
  receiver.receiveShadow = true;
  receiver.renderOrder = 190;
  receiver.frustumCulled = false;
  receiver.visible = false;
  scene.add(receiver);
  let globe = null; // the light from all around, worked out of the background
  let globeKey = '';

  // Grass that stands in front of the feet lets a part of them through. Only then is it drawn as something that one can see through.
  function through(x, on) {
    if (x.through === on) return;
    x.through = on;
    x.figure.object.traverse((o) => { for (const m of [o.material].flat().filter((n) => n?.userData.solid)) { m.transparent = on; m.needsUpdate = true; } });
  }

  async function bring(thing, asset) {
    const url = asset.urls.original;
    const had = here.get(thing.id);
    if (had?.url === url) return;
    const { load, alive } = await figures3d();
    const figure = await load(url);
    if (had) drop(thing.id);
    const own = { ...ownLight(), ...nearLight() };
    dress(figure.object, own, shared);
    root.add(figure.object);
    figure.object.visible = false;
    here.set(thing.id, { figure, url, own, alive, seed: 1 + here.size * 7.3, touch: null });
  }
  function letGo(touch) { if (!touch) return; touch.plate.removeFromParent(); touch.plate.material.dispose(); touch.plate.geometry.dispose(); touch.map.dispose(); touch.spare.dispose(); }
  function drop(id) {
    const x = here.get(id);
    if (!x) return;
    x.figure.dispose();
    letGo(x.touch);
    mow(id);
    here.delete(id);
  }
  function keepOnly(ids) { for (const id of [...here.keys()]) if (!ids.has(id)) drop(id); }
  // The viewer's own body, see body.js. It stands in the same light as everybody else, and in a car in the light of that.
  let you = null;
  function wear(body) {
    if (you) { you.body.dispose(); for (const x of you.touch) letGo(x.touch); you = null; }
    if (!body) return;
    const inside = car && { cAirMap: { value: car.it.air }, cAirFrom: { value: new THREE.Vector3(...car.it.AIR.from) }, cAirTo: { value: new THREE.Vector3(...car.it.AIR.to) }, cAirSize: { value: new THREE.Vector3(...car.it.AIR.size) }, cSame: { value: new THREE.Vector3(1, 1, 1) }, ...Object.fromEntries(['cIntoCar', 'cTurnIn', 'cPane', 'cGap', 'cWide'].map((k) => [k, car.it.shared[k]])) };
    you = { body, own: ownLight(), touch: [{ touch: null }, { touch: null }], inside };
    dress(body.object, you.own, shared, inside);
    root.add(body.object);
  }
  // The viewer's own car, see car.js. It is there before the body is, because the body sits in its light. place: the numbers for what its mirror shows.
  let car = null;
  async function park(wanted, { around, colour } = {}) {
    if (wanted === !!car) return;
    if (car) { car.it.dispose(); car = null; return; }
    const own = ownLight();
    car = { it: await makeCar({ dress: (object, its) => dress(object, its, shared), own, renderer, around, colour }), own };
    root.add(car.it.object);
  }

  // The grass that grows around the foot of what stands in it, see tufts.js. wide, deep: of the foot, in metres. tall: how high the grass is there.
  const tufts = new Map(); // thing id -> { key, mesh }
  function tuftOf(id, { wide, deep, tall }) {
    const key = [wide, deep, tall].map((v) => v.toFixed(3)).join();
    const had = tufts.get(id);
    if (had?.key === key) return had.mesh;
    if (had) had.mesh.geometry.dispose();
    const made = bladesAround({ wide, deep, tall, seed: 7 });
    const geometry = new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(made.index, 1));
    for (const [name, size] of [['position', 3], ['root', 2], ['along', 3], ['tone', 3]]) geometry.setAttribute(name, new THREE.BufferAttribute(made[name], size));
    const mesh = had?.mesh ?? new THREE.Mesh(geometry, new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: TUFT_VERTEX, fragmentShader: TUFT_FRAGMENT, uniforms: { here: shared.bare, wind: shared.wind, points: shared.points } }));
    mesh.geometry = geometry;
    mesh.frustumCulled = false;
    if (!had) root.add(mesh);
    tufts.set(id, { key, mesh });
    return mesh;
  }
  function mow(id) { const x = tufts.get(id); if (!x) return; x.mesh.removeFromParent(); x.mesh.geometry.dispose(); x.mesh.material.dispose(); tufts.delete(id); }

  // The caps of tanks, see lids.js. ids: of the things that have one.
  let lids = null;
  function closed(ids) {
    if (!ids.size) { lids?.close(); lids = null; return; }
    lids ??= lidsIn({ root, dress: (object, own) => dress(object, own, shared), ownLight });
    lids.keepOnly(ids);
  }

  // ---------- Light from all around ----------
  let pmrem = null;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: GLOBE, uniforms: { place: shared.place, crop: shared.crop, base: shared.base, up: { value: new THREE.Vector3() }, down: { value: new THREE.Vector3() }, usual: { value: new THREE.Vector3() }, much: { value: 1 } } }));
  const around = new THREE.Scene();
  around.add(ball);
  function lightFrom(key, place, view, much) {
    if (!(here.size || you || car || lids) || key === globeKey) return;
    globeKey = key;
    const u = ball.material.uniforms;
    u.up.value.set(...place.part(0, 0, 1, clamp(view.horizon, 0.08, 0.7)));
    u.down.value.set(...place.part(0, clamp(view.horizon + 0.05, 0.1, 0.92), 1, 1));
    u.much.value = clamp(much * 1.1, 0, 1);
    // Compared with what it gives back on average, so how bright the place is comes in only once, with cAll.
    const mean = [0, 1, 2].map((c) => (u.up.value.getComponent(c) + u.down.value.getComponent(c)) / 2);
    u.usual.value.set(...mean).max(new THREE.Vector3(1e-4, 1e-4, 1e-4));
    pmrem ??= new THREE.PMREMGenerator(renderer);
    const old = globe;
    globe = pmrem.fromScene(around, 0.03, 1, 40);
    old?.dispose();
    scene.environment = globe.texture;
  }

  // ---------- Right below their feet ----------
  const below = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const near = new THREE.MeshDepthMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  near.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace(/gl_FragColor = vec4\( vec3\( 1\.0 - fragCoordZ \), opacity \);/, 'gl_FragColor = vec4( vec3( 0.0 ), pow( clamp( 1.0 - fragCoordZ, 0.0, 1.0 ), 2.2 ) );'); };
  const softer = new THREE.ShaderMaterial({ vertexShader: SCREEN, fragmentShader: SOFTER, uniforms: { from: { value: null }, step_: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const wipe = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), softer);
  wipe.frustumCulled = false;
  const eye = new THREE.Camera();
  const ONLY = 5; // the layer in which one figure alone is seen
  function touchOf(x) {
    if (x.touch) return x.touch;
    const make = () => new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, depthBuffer: false });
    const map = make();
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { map: { value: map.texture }, from: { value: new THREE.Matrix4() }, much: { value: 0.5 } },
      vertexShader: 'uniform mat4 from; varying vec2 on; void main() { vec4 w = modelMatrix * vec4(position, 1.); vec4 q = from * w; on = q.xy * .5 + .5; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'precision highp float; uniform sampler2D map; uniform float much; varying vec2 on; void main() { float a = min(.94, texture2D(map, on).a * much); if (a < .002) discard; gl_FragColor = vec4(0., 0., 0., a); }',
    }));
    plate.rotation.x = -Math.PI / 2;
    plate.renderOrder = 195;
    plate.frustumCulled = false;
    scene.add(plate);
    x.touch = { map, spare: make(), plate };
    return x.touch;
  }
  const wideOf = ({ size }, tall) => Math.max(size.x, size.z) * (tall / Math.max(1e-6, size.y)) * 0.75 + tall * 0.12;
  // object: what is seen from below. where: { side, far, tall }, and wide: how far around it one looks, in metres.
  function drawTouch(x, object, where, wide) {
    const { map, spare, plate } = touchOf(x);
    Object.assign(below, { left: -wide, right: wide, top: wide, bottom: -wide, near: 0, far: HIGH * where.tall });
    below.updateProjectionMatrix();
    below.position.set(where.side, 0, -where.far);
    below.rotation.set(Math.PI / 2, 0, 0);
    below.layers.set(ONLY);
    below.updateMatrixWorld(true);
    object.traverse((o) => o.layers.enable(ONLY));
    const [bg, override, shadows] = [scene.background, scene.overrideMaterial, renderer.shadowMap.autoUpdate];
    scene.overrideMaterial = near;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(map);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, below);
    Object.assign(scene, { overrideMaterial: override, background: bg });
    renderer.shadowMap.autoUpdate = shadows;
    object.traverse((o) => o.layers.disable(ONLY));
    const r = (0.012 * where.tall) / wide / 2;
    for (const [from, to, step] of [[map, spare, [r, 0]], [spare, map, [0, r]]]) {
      softer.uniforms.from.value = from.texture;
      softer.uniforms.step_.value.set(...step);
      renderer.setRenderTarget(to);
      renderer.render(wipe, eye);
    }
    plate.position.set(where.side, 0.001, -where.far);
    plate.scale.set(wide * 2, wide * 2, 1);
    plate.material.uniforms.from.value.multiplyMatrices(below.projectionMatrix, below.matrixWorldInverse);
    renderer.setRenderTarget(null);
  }

  // ---------- One moment ----------
  const stand = (thing, where, t, plan, eyes) => standing(here.get(thing.id).figure, thing, where, t, plan, eyes, here.get(thing.id));
  // list: [{ thing, where, order, shines, ground, grows }], grows: where grass grows around its foot, { side, far, above, facing }, or null. light, view and sunAt (a direction): of the scene. self: { state, shines } of the viewer's own body.
  // caps: [{ id, frame, held, turned, shines, visible }], see lids.js.
  function place(list, t, { plan, sunAt, eyes, grain, seed, only, self, caps = [] }) {
    const shadows = only !== 'place' && only !== 'bare';
    const { light, view } = plan;
    for (const x of here.values()) { x.figure.object.visible = false; if (x.touch) x.touch.plate.visible = false; }
    for (const { mesh } of tufts.values()) mesh.visible = false;
    receiver.visible = false;
    sun.intensity = 0;
    if (you) {
      you.body.object.visible = !!self && only !== 'place';
      // For the shape of the own files it only hides what is behind it, so it has to be there before them.
      you.body.object.traverse((o) => { if (!o.isMesh) return; o.renderOrder = only === 'cut' ? 1 : 900; for (const m of [o.material].flat()) m.colorWrite = only !== 'cut'; });
      for (const x of you.touch) if (x.touch) x.touch.plate.visible = false;
    }
    for (const { id, job, ...cap } of caps) lids.set(id, { ...cap, grain, seed, size: plan.you?.size ?? 1 });
    if (only === 'place' || !(list.length || (you && self) || caps.length)) return;
    // From where the light comes, how strong it is against the light from all around, and what its shadow has to reach.
    const contrast = light.shadow ?? 0.5;
    const area = new THREE.Box3();
    let dark = 0;
    for (const { thing, where, order, shines, ground, grows } of list) {
      const x = here.get(thing.id);
      if (!x || where.seen < 0.5) continue;
      const { figure, own } = x;
      const { object } = figure;
      const s = stand(thing, where, t, plan, eyes);
      object.updateMatrixWorld(true);
      bringNear(own, you && self && !thing.look?.asIs ? you.body.near : null, new THREE.Vector3(0, figure.size.y / 2, 0).applyMatrix4(object.matrixWorld), (Math.hypot(figure.size.x, figure.size.y, figure.size.z) * s) / 2);
      object.visible = only !== 'you';
      object.traverse((o) => { if (o.isMesh) { o.renderOrder = 1000 + order; o.castShadow = thing.shadow !== false; } });
      const asIs = !!thing.look?.asIs;
      own.cAll.value.set(...(asIs ? [1, 1, 1] : shines.all));
      own.cAir.value.set(...shines.air);
      own.cHaze.value = asIs ? 0 : (light.haze ?? 0) * (1 - Math.exp(-where.far / 18));
      own.cGrain.value = asIs ? 0 : grain;
      own.cSeed.value = seed;
      own.cSink.value = thing.sink ?? 0;
      own.cGround.value.set(...ground);
      own.cTuft.value = grows ? 1 : 0;
      through(x, own.cSink.value > 0 && !grows);
      if (grows && only !== 'things') {
        const mesh = tuftOf(thing.id, { wide: figure.size.x * s, deep: figure.size.z * s, tall: thing.sink });
        mesh.position.set(grows.side, grows.above, -grows.far);
        mesh.rotation.y = grows.facing * RAD;
        mesh.visible = true;
        mesh.renderOrder = only === 'cut' ? 1 : 900;
        mesh.material.colorWrite = only !== 'cut';
      }
      own.cAbove.value = where.above;
      own.cTall.value = where.tall;
      own.cDark.value = thing.shadow === false ? 0 : contrast;
      own.cMirror.value = 0;
      if (thing.shadow !== false) dark = Math.max(dark, contrast);
      const wide = Math.hypot(figure.size.x, figure.size.z) * s * 0.75 + 0.1 * where.tall;
      area.expandByPoint(new THREE.Vector3(where.side - wide, where.above, -where.far - wide));
      area.expandByPoint(new THREE.Vector3(where.side + wide, where.above + where.tall * 1.08, -where.far + wide));
      if (shadows && object.visible && thing.shadow !== false && where.above < HIGH * where.tall) { drawTouch(x, object, where, wideOf(figure, where.tall)); x.touch.plate.visible = true; x.touch.plate.material.uniforms.much.value = 0.9 * contrast + 0.15; }
    }
    if (you && self) {
      const { body, own } = you;
      own.cAll.value.set(...self.shines.all);
      own.cAir.value.set(...self.shines.air);
      own.cGrain.value = grain;
      own.cSeed.value = seed;
      own.cTall.value = plan.you.tall;
      own.cDark.value = contrast;
      body.light(sunAt, own.cAll.value);
      dark = Math.max(dark, contrast);
      const { walk: w } = self.state;
      area.expandByPoint(new THREE.Vector3(w.x - 0.75, 0, w.z - 0.95));
      area.expandByPoint(new THREE.Vector3(w.x + 0.75, plan.you.tall, w.z + 0.75));
      // A shoe that stands in the grass has the blades in front of it as well, see in-the-grass.js. For that the place is wanted by itself.
      const seen = (foot) => { const p = new THREE.Vector4(foot.x, 0, foot.z, 1).applyMatrix4(shared.now); return p.w > 0 && Math.max(Math.abs(p.x), Math.abs(p.y)) < 1.4 * p.w; };
      you.grass = only !== 'cut' && shadows && shared.wind.value.x > 0 && [w.right, w.left].some((foot) => foot.up < 0.05 && seen(foot));
      body.grass.show(you.grass ? 1 : 0);
      // Right below each shoe it is dark. The ground around is far lighter, so each one is looked at from close by.
      if (shadows && only !== 'cut') for (const [i, side] of ['right', 'left'].entries()) {
        const foot = w[side];
        const where = { side: foot.x + Math.sin(w.turn) * 0.07, far: -foot.z + Math.cos(w.turn) * 0.07, tall: 1.1 };
        const x = you.touch[i];
        drawTouch(x, body.viewer.shoes[side].object, where, 0.32);
        x.touch.plate.visible = true;
        x.touch.plate.material.uniforms.much.value = 0.9 * contrast + 0.25;
      }
    }
    // A cap throws its shadow on the hand that has it. Far from everybody it only needs its light.
    if (area.isEmpty()) for (const { frame: { at } } of caps) area.expandByPoint(at.clone().addScalar(0.2)).expandByPoint(at.clone().addScalar(-0.2));
    if (area.isEmpty()) return;
    const middle = area.getCenter(new THREE.Vector3());
    const large = area.getSize(new THREE.Vector3()).length() / 2;
    sun.intensity = Math.PI * 1.7 * contrast;
    scene.environmentIntensity = 1 - 0.42 * contrast;
    sun.target.position.copy(middle);
    sun.position.copy(middle).addScaledVector(sunAt, large * 3);
    Object.assign(sun.shadow.camera, { left: -large, right: large, top: large, bottom: -large, near: large * 0.5, far: large * 3 + middle.y / Math.max(0.07, sunAt.y) + large * 4 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.radius = 1 + (light.blur ?? 0.5) * 9;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = (large / 1024) * 1.5;
    sun.target.updateMatrixWorld();
    if (shadows && only !== 'cut' && dark > 0) {
      receiver.visible = true;
      receiver.material.opacity = dark;
      receiver.position.set(middle.x, 0.0015, middle.z);
      receiver.scale.set(FAR, FAR, 1);
    }
  }
  // The car at a moment, after everybody else has been placed. now: { at, size, mirrored, open, pull }, see carAt in you.js. Its shadow falls onto the
  // ground and into itself, so the sun has to reach all of it.
  // sky: says which place it is. shines: how bright it is there for everybody, see lightAt. down: how far the viewer looks down, in degrees.
  function drive(now, { plan, sunAt, sky, shines, down = 0, grain, seed, only }) {
    if (!car) return;
    const { it, own } = car;
    it.object.visible = !!now && only !== 'place';
    if (!it.object.visible) return;
    const { light } = plan;
    const contrast = light.shadow ?? 0.5;
    it.show(now.near !== false, only !== 'cut');
    it.object.position.set(...now.at);
    it.object.scale.set(now.mirrored ? -now.size : now.size, now.size, now.size);
    it.lightFrom(sky, [now.at[0], now.at[1] + 0.2, now.at[2]], now.mirrored);
    // Only a sun with hard shadows throws a patch of light into it. A soft one is in the light around it already.
    // Against the bright sky the car is almost black, and who looks down into it soon sees more.
    const used = smooth((down - 8) / 28);
    const real = it.usual / Math.max(1e-4, 0.2126 * shines.all[0] + 0.7152 * shines.all[1] + 0.0722 * shines.all[2]);
    it.set({ open: now.open, pull: now.pull, eyes: Math.round((0.36 + 1.24 * used) * 50) / 50, real, gloss: real + (1.26 - real) * used, sun: smooth((0.6 - (light.blur ?? 0.5)) / 0.3), close: you ? closeBy(you.body.viewer, it, now) : [] });
    // As bright as everybody else, but in the colours that the light really has there.
    const warm = light.warm ?? 0;
    own.cAll.value.set(1 + 0.35 * warm, 1 + 0.03 * warm, 1 - 0.35 * warm).multiplyScalar(0.2126 * shines.all[0] + 0.7152 * shines.all[1] + 0.0722 * shines.all[2]);
    if (you?.inside) you.inside.cSame.value.copy(own.cAll.value).divide(you.own.cAll.value);
    own.cAir.value.set(...shines.air);
    own.cGrain.value = grain;
    own.cSeed.value = seed;
    it.object.traverse((o) => { if (o.isMesh) o.renderOrder = only === 'cut' ? 0 : o.userData.mirrored ? 860 : 850; });
    const area = new THREE.Box3().setFromObject(it.object);
    if (sun.intensity > 0) { const l = (sun.shadow.camera.right - sun.shadow.camera.left) / 2; area.union(new THREE.Box3(sun.target.position.clone().subScalar(l), sun.target.position.clone().addScalar(l))); }
    sunOver(area, { light, contrast, sunAt });
  }
  // What of the viewer is close to the seat and the door: hands, forearms, thighs and shoes as balls, in the space of the car, so it gets darker behind them.
  function closeBy(viewer, it, { size }) {
    const out = [];
    const m = it.shared.cIntoCar.value.copy(it.object.updateMatrixWorld(true) ?? it.object.matrixWorld).copy(it.object.matrixWorld).invert();
    const add = (p, r) => { const q = p.clone().applyMatrix4(m); out.push([q.x, q.y, q.z, (r * viewer.size) / size]); };
    for (const side of ['right', 'left']) {
      const hand = viewer.hands[side].object.matrix;
      const at = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(hand);
      const out_ = side === 'right' ? 1 : -1;
      add(at(0, -0.055, 0), 0.036); add(at(-0.02 * out_, -0.12, 0), 0.032); add(at(0, 0.07, 0), 0.036); add(at(0, 0.17, 0), 0.044);
      const [hip, knee] = viewer.legs[side].object.children.filter((o) => o.isBone).map((b) => new THREE.Vector3().setFromMatrixPosition(b.matrix));
      add(hip.clone().lerp(knee, 0.4), 0.088); add(hip.clone().lerp(knee, 0.8), 0.075);
      add(new THREE.Vector3(0, 0.05, -0.07).applyMatrix4(viewer.shoes[side].object.children.find((o) => o.isBone).matrix), 0.055);
    }
    return out;
  }
  // The sun over everything that it shines on and that throws a shadow.
  function sunOver(area, { light, contrast, sunAt }) {
    const middle = area.getCenter(new THREE.Vector3());
    const large = area.getSize(new THREE.Vector3()).length() / 2;
    sun.intensity = Math.PI * 1.7 * contrast;
    scene.environmentIntensity = 1 - 0.42 * contrast;
    sun.target.position.copy(middle);
    sun.position.copy(middle).addScaledVector(sunAt, large * 3);
    Object.assign(sun.shadow.camera, { left: -large, right: large, top: large, bottom: -large, near: large * 0.5, far: large * 3 + middle.y / Math.max(0.07, sunAt.y) + large * 4 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.radius = 1 + (light.blur ?? 0.5) * 9;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = (large / 1024) * 1.5;
    sun.target.updateMatrixWorld();
    receiver.position.set(middle.x, 0.0015, middle.z);
  }
  // Seen in wet ground or water: everybody upside down below it. Drawn by itself before the rest.
  function mirrored(list, draw) {
    const all = list.filter(({ thing, where }) => (thing.mirror ?? 0) > 0 && where.seen > 0.5 && here.has(thing.id));
    if (!all.length) return false;
    const [was, plates] = [[...here.values()].map((x) => [x, x.figure.object.visible]), receiver.visible];
    for (const [x] of was) x.figure.object.visible = false;
    receiver.visible = false;
    for (const { thing } of all) { const x = here.get(thing.id); const { object } = x.figure; object.visible = true; object.scale.y *= -1; object.position.y *= -1; x.own.cMirror.value = thing.mirror; object.updateMatrixWorld(true); }
    // The nearest shape alone counts here, so nothing is mixed with what lies behind it.
    const solid = new Set();
    for (const { thing } of all) here.get(thing.id).figure.object.traverse((o) => { for (const m of [o.material].flat()) if (m?.userData.solid) solid.add(m); });
    for (const m of solid) m.blending = THREE.NoBlending;
    draw();
    for (const m of solid) m.blending = THREE.NormalBlending;
    for (const { thing } of all) { const x = here.get(thing.id); const { object } = x.figure; object.scale.y *= -1; object.position.y *= -1; x.own.cMirror.value = 0; object.updateMatrixWorld(true); }
    for (const [x, on] of was) x.figure.object.visible = on;
    receiver.visible = plates;
    return true;
  }
  // Points all over somebody as they were drawn last, in the scene: enough of them to say how much of the picture they cover.
  function outline(id) {
    const x = here.get(id);
    if (!x) return null;
    if (!x.points) {
      const meshes = [];
      x.figure.object.traverse((o) => { if (o.isMesh && o.visible) meshes.push(o); });
      const all = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
      const every = Math.max(1, Math.ceil(all / 700));
      x.points = meshes.flatMap((mesh) => Array.from({ length: Math.ceil(mesh.geometry.attributes.position.count / every) }, (_, i) => ({ mesh, i: i * every })));
    }
    return x.points.map(({ mesh, i }) => mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
  }
  function close() {
    for (const id of [...here.keys()]) drop(id);
    wear(null);
    lids?.close();
    car?.it.dispose();
    globe?.dispose();
    pmrem?.dispose();
    ball.geometry.dispose();
    ball.material.dispose();
    receiver.geometry.dispose();
    receiver.material.dispose();
    near.dispose();
    softer.dispose();
    sun.dispose();
  }
  return { bring, drop, keepOnly, wear, park, drive, closed, lightFrom, place, mirrored, outline, close, get size() { return here.size + (you ? 1 : 0) + (lids ? 1 : 0); }, get body() { return you?.body ?? null; }, get car() { return car?.it ?? null; }, get inside() { return !!you?.inside; }, get inGrass() { return !!you?.grass && you.body.object.visible; }, of: (id) => here.get(id)?.figure ?? null, stand, facing: (thing, t) => short(facingAt(thing, t)) };
}
