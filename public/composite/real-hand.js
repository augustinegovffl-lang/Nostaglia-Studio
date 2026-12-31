// The viewer's own hands as a photograph shows them. Skin that is lit by a computer still looks like a computer, however good its picture is. So here the
// light is in the picture too: the picture model of the app painted this very hand as a camera would have taken it, at the moments of a film where it is
// seen, in the red light of the evening. Such a painting is a look. It was laid onto the hand from where the eyes were, so it moves with every finger, and
// where it shows nothing the usual skin goes on in the same light. A look also has its own shape, because a real hand has knuckles that the plain one has
// not. Nobody was photographed for them.
//
// Which look a hand has depends on how it is held and from where it is seen. In between, one goes over into the next.
//
// you/real/looks.json: for each look { name, from, curl, turn, sun, gain }. from: where the eyes were, as a direction in the space of a right hand.
// curl: how far its fingers were bent, in degrees. turn: how the hand was turned in the world, nine numbers. sun: where the sun was. gain: what the colours
// of its picture have to be multiplied with.
// <name>.webp: the skin with the light on it, without the light of the place (see lightAt), which comes to it in the film. <name>.bin: how far each point of
// the hand moves, in hundredths of a millimetre, for the right hand, its arm, the left one, its arm.
import * as THREE from 'three';

const FOLDER = '/composite/you/real/';
// The part of the picture that shows the skin between the hand and the sleeve: x, y, wide, high.
export const ROOM = [0.015, 0.015, 0.34, 0.25];
const UNIT = 1e-5;
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const RAD = Math.PI / 180;
const NEAR = { view: 10 * RAD, curl: 12 }; // so much from another side counts as much as fingers that are bent so much more

// The light of a place as skin shows it in a photograph. A hand at sunset is warm, but it never loses its blue as much as the light does: skin colour times the
// light would be orange paint. In plain daylight nothing changes.
export const onSkin = ([r, g, b]) => [g * (r / g) ** (r < g ? 0.5 : 0.86), g, b < g ? g : g * (b / g) ** 0.4];
// In the evening skin has many colours, red from the sky here and nearly blue there. In plain daylight the same spots would look like bruises, so there it
// keeps only a part of them. How much, for the light of a place:
export const vividIn = ([r, , b]) => Math.min(1, Math.max(0.45, 0.45 + (0.55 * Math.log(r / b)) / Math.log(3)));

let brought = null;
export const loadLooks = () => (brought ??= (async () => {
  const list = await (await fetch(`${FOLDER}looks.json`)).json();
  return Promise.all(list.map(async (look) => {
    const [map, shape] = await Promise.all([new THREE.TextureLoader().loadAsync(`${FOLDER}${look.name}.webp`), fetch(`${FOLDER}${look.name}.bin`).then((r) => r.arrayBuffer())]);
    Object.assign(map, { flipY: false, colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
    return { ...look, map, shape: new Int16Array(shape) };
  }));
})());

// The three looks that count, the nearest one first, and how much there is of each: [{ i, much }, ...]. The fourth one is taken off all three, so nothing jumps
// when another look comes in. view: where the eyes are in the hand's own space, of a right hand. curl: how far the fingers are bent.
export function looksFor(looks, { view, curl }) {
  const [x, y, z] = view;
  const all = looks.map((look, i) => {
    const away = Math.acos(Math.min(1, Math.max(-1, x * look.from[0] + y * look.from[1] + z * look.from[2])));
    return { i, far: (away / NEAR.view) ** 2 + ((curl - look.curl) / NEAR.curl) ** 2 };
  }).sort((p, q) => p.far - q.far).slice(0, 4);
  // Between two that are far apart, as an open hand and a fist, one goes over into the other more slowly than between two that are alike.
  const [p, q = 0, r = 0, rest = 0] = all.map((o) => (o.far + 0.03) ** -1.5);
  // Where the fourth is about as near as the first, the least movement would change which three it wears. There all three count about the same.
  const alike = Math.min(1, Math.max(0, (rest / p - 0.45) / 0.55));
  const least = rest - 0.25 * p * alike * alike * (3 - 2 * alike);
  const sum = p + q + r - 3 * least;
  return [p, q, r].map((x, k) => ({ i: (all[k] ?? all[0]).i, much: k && !all[k] ? 0 : (x - least) / sum }));
}

const ONE = ['A', 'B', 'C'];
const HEAD = `
  uniform sampler2D rA, rB, rC;
  uniform float rVivid;
  uniform vec3 rMuch, rGainA, rGainB, rGainC, rSkin, rSun, rSunA, rSunB, rSunC, rWarm, rCool;
  uniform mat3 rTurnA, rTurnB, rTurnC;
  // The light of an evening on skin that looks along n: warm towards the sun, and cooler where there is only the sky.
  vec3 rLight(vec3 n, vec3 sun) { return mix(rCool, rWarm, smoothstep(-.25, 1., dot(n, sun))); }
  vec3 rCalm(vec3 c) { return mix(dot(c, vec3(.3, .6, .1)) * vec3(1.36, .91, .5), c, rVivid); } // vec3: the colour that all of the skin has on average`;
// The hand has turned since it was painted, so what looks towards the sun now is a little brighter than in the painting, and what looks away from it darker.
const MAIN = `
  {
    vec3 rn = inverseTransformDirection(normal, viewMatrix);
    vec3 rNow = rLight(rn, rSun);
    vec3 pa = texture2D(rA, vMapUv).rgb * rGainA * clamp(rNow / rLight(normalize(rTurnA * rn), rSunA), .5, 1.9);
    vec3 pb = texture2D(rB, vMapUv).rgb * rGainB * clamp(rNow / rLight(normalize(rTurnB * rn), rSunB), .5, 1.9);
    vec3 pc = texture2D(rC, vMapUv).rgb * rGainC * clamp(rNow / rLight(normalize(rTurnC * rn), rSunC), .5, 1.9);
    outgoingLight = rCalm(pa * rMuch.x + pb * rMuch.y + pc * rMuch.z) * rSkin;
  }
  #include <opaque_fragment>`;

// hand: a Hand of public/encounter/hand.js. looks: from loadLooks(). light: what the place does to the skin, from closeLight().
export function realHand(hand, looks) {
  const right = hand.side === 'right';
  const v3 = (x = 1, y = 1, z = 1) => ({ value: new THREE.Vector3(x, y, z) });
  const u = { rMuch: v3(1, 0, 0), rVivid: { value: 1 }, rSkin: v3(), rSun: v3(), rWarm: v3(), rCool: v3() };
  for (const k of ONE) Object.assign(u, { [`r${k}`]: { value: looks[0].map }, [`rGain${k}`]: v3(), [`rSun${k}`]: v3(), [`rTurn${k}`]: { value: new THREE.Matrix3() } });
  const material = new THREE.MeshStandardMaterial({ map: looks[0].map, roughness: 1, metalness: 0 });
  material.userData.kind = "the viewer's real skin";
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <opaque_fragment>', MAIN);
  };
  hand.mesh.material = material;
  hand.withArm({ room: ROOM });
  // The shape of each look. The two hands have their points in another order, so each has its own numbers.
  const parts = [hand.mesh, hand.armSkin];
  const [n, m] = parts.map((x) => x.geometry.attributes.position.count);
  const from = right ? 0 : (n + m) * 3;
  for (const [i, { geometry }] of parts.entries()) {
    const [a, b] = i ? [from + n * 3, from + (n + m) * 3] : [from, from + n * 3];
    geometry.morphAttributes.position = looks.map(({ shape }) => new THREE.BufferAttribute(Float32Array.from(shape.subarray(a, b), (x) => x * UNIT), 3));
    geometry.morphTargetsRelative = true;
  }
  for (const x of parts) x.updateMorphTargets();
  const [view, turn, back, tilt] = [new THREE.Vector3(), new THREE.Matrix3(), new THREE.Matrix4(), new THREE.Matrix3()];
  const seen = []; // which paintings it wears at the moment, see looksFor()
  const all = new THREE.Vector3(1, 1, 1);
  return {
    material, seen,
    // eye: where the viewer's eyes are. Once for every moment, after the hand has its pose.
    set(eye) {
      const { matrix } = hand.object;
      view.copy(eye).applyMatrix4(back.copy(matrix).invert()).sub(hand.point('middle-finger-phalanx-proximal')).normalize();
      if (!right) view.x *= -1;
      const bent = FINGERS.map((f) => { const [p, q, r] = ['proximal', 'intermediate', 'distal'].map((k) => hand.point(`${f}-finger-phalanx-${k}`)); return q.clone().sub(p).angleTo(r.sub(q)) / RAD; });
      seen.splice(0, 3, ...looksFor(looks, { view: view.toArray(), curl: bent.reduce((s, x) => s + x, 0) / 4 }));
      for (const x of parts) { x.morphTargetInfluences.fill(0); for (const { i, much } of seen) x.morphTargetInfluences[i] += much; }
      // From how a point of the skin looks now to how the same point looked in the painting. A left hand is painted as a right one in a mirror.
      turn.setFromMatrix4(matrix);
      const long = Math.cbrt(Math.abs(turn.determinant()));
      turn.multiplyScalar(1 / long).transpose();
      if (!right) turn.premultiply(tilt.set(-1, 0, 0, 0, 1, 0, 0, 0, 1));
      for (const [n, k] of ONE.entries()) {
        const look = looks[seen[n].i];
        u[`r${k}`].value = look.map;
        u[`rTurn${k}`].value.set(...look.turn).multiply(turn);
        u[`rSun${k}`].value.set(...look.sun);
        u[`rGain${k}`].value.set(...look.gain);
      }
      u.rMuch.value.set(...seen.map((x) => x.much));
    },
    // The same as in close-light.js: where the sun is, and the light of the place on somebody. All of the body is multiplied with that light afterwards, so
    // here it is only turned into what skin shows of it.
    light(towards, now) {
      all.copy(now);
      u.rSkin.value.set(...onSkin(now.toArray()).map((x, i) => x / Math.max(1e-5, now.getComponent(i))));
      u.rVivid.value = vividIn(now.toArray());
      const level = all.x * 0.2126 + all.y * 0.7152 + all.z * 0.0722;
      const colour = (power, much, to) => {
        const c = [all.x, all.y, all.z].map((x) => Math.max(1e-3, x / level) ** power);
        const l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
        to.set(...c.map((x, i) => (((x / l) * level) / [all.x, all.y, all.z][i]) * much));
      };
      colour(1.05, 1.75, u.rWarm.value);
      colour(0.66, 0.88, u.rCool.value);
      u.rSun.value.set(towards.x, Math.max(0.3, towards.y), towards.z).normalize();
    },
    dispose() { material.dispose(); },
  };
}
