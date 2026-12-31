// The caps on the tanks of what stands in the scene, and the openings below them. What of it is where, and how a hand holds a cap, is in cap.js. A cap lies
// over the picture of a thing, or it is in the hand that has taken it off. Then the picture has a hole there, see engine.js, and the opening is seen in it.
import * as THREE from 'three';
import { CAP, CLOCK, GRIP, HAND, mirrored, TURNS } from './cap.js';
import { RAD } from './moves.js';

const V = (v) => new THREE.Vector3(...v);
const ROUND = 120; // so many corners around, a multiple of the ridges
const RIDGES = 20;

// Something round, all around its own middle, y goes out of it. line: [how far from the middle, how high, how much the ridges take away there], in metres.
function turned(line, { colour = null, inside = false } = {}) {
  const [spots, faces, colours] = [[], [], []];
  line.forEach(([r, y, ridge = 0], j) => {
    for (let i = 0; i <= ROUND; i += 1) {
      const a = (i / ROUND) * 2 * Math.PI;
      const less = ridge * (0.5 - 0.5 * Math.cos(a * RIDGES)) ** 2;
      spots.push(Math.sin(a) * (r - less), y, -Math.cos(a) * (r - less));
      if (colour) colours.push(...colour(j));
      if (j && i) { const [p, q] = [(j - 1) * (ROUND + 1) + i, j * (ROUND + 1) + i]; faces.push(...(inside ? [p - 1, q - 1, p, p, q - 1, q] : [p - 1, p, q - 1, p, q, q - 1])); }
    }
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  if (colour) shape.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  // It begins and ends at the same spot, and there it has to be as round as anywhere else.
  const n = shape.attributes.normal;
  for (let j = 0; j < line.length; j += 1) { const [a, b] = [j * (ROUND + 1), j * (ROUND + 1) + ROUND]; const both = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n, b)).normalize(); for (const i of [a, b]) n.setXYZ(i, both.x, both.y, both.z); }
  return shape;
}
// An edge that isn't sharp: points around a corner, from one direction to the other.
const corner = (r, y, by, from, to, ridge = 0) => [0, 0.25, 0.5, 0.75, 1].map((u) => { const a = (from + (to - from) * u) * RAD; return [r + by * Math.sin(a), y + by * Math.cos(a), ridge]; });

// A plain black cap with ridges all around and a bar on top by which it is turned.
function capShape() {
  const [r, h] = [CAP.wide, CAP.high];
  const body = turned([[0.0001, h - 0.0042], [r * 0.52, h - 0.0042], [r * 0.6, h - 0.0036], [r * 0.7, h - 0.0008], [r * 0.76, h], ...corner(r - 0.0032, h - 0.0032, 0.0032, 0, 90), [r, h - 0.006, 0.0014], [r, 0.0045, 0.0014], ...corner(r - 0.0012, 0.0012, 0.0012, 90, 180), [r * 0.8, 0]]);
  const bar = new THREE.CapsuleGeometry(0.0052, r * 1.02, 6, 20).rotateZ(Math.PI / 2).scale(1, 1.25, 1).translate(0, h - 0.0042, 0);
  const below = turned([[r * 0.8, 0], [CAP.opening * 0.9, 0], [CAP.opening * 0.9, -0.016], [0.0001, -0.016]]); // what goes into the opening
  return [body, bar, below];
}
// The end of a pipe, with a metal ring around it. It is dark in there.
function openingShape() {
  const [o, r] = [CAP.opening, CAP.ring];
  const ring = turned([[r, -0.002], [r, 0.0012], ...corner(r - 0.0014, 0.0012, 0.0014, 90, 0), ...corner(o + 0.0012, 0.0014, 0.0012, 0, -90), [o, -0.003]], { inside: true });
  const pipe = turned([[o, -0.003], [o, -0.008], [o * 0.95, -0.0095], [o, -0.011], [o, -0.0135], [o * 0.95, -0.015], [o, -0.0165], [o, -0.03], [o * 0.96, -0.055], [0.0001, -0.056]], { colour: (j) => { const v = [1, 0.6, 0.5, 0.3, 0.24, 0.2, 0.12, 0.05, 0.01, 0.004][j]; return [v, v, v]; } });
  return [ring, pipe];
}

// What runs out of a spout into the opening. It falls as anything does: first aside, then down.
const [ALONG, SIDES] = [22, 10];
function stream() {
  const shape = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) shape.setAttribute(name, new THREE.BufferAttribute(new Float32Array((ALONG + 1) * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const faces = [];
  for (let j = 0; j < ALONG; j += 1) for (let i = 0; i < SIDES; i += 1) { const [a, b] = [j * SIDES + i, j * SIDES + ((i + 1) % SIDES)]; faces.push(a, b, a + SIDES, b, b + SIDES, a + SIDES); }
  shape.setIndex(faces);
  const [p, w, u, v, n] = Array.from({ length: 5 }, () => new THREE.Vector3());
  // from, to: where. begin, end: which part of its way there is something, from 0 to 1. s: how large everything is.
  return { shape, set(from, to, { begin, end, t, s }) {
    const bend = new THREE.Vector3(from.x + (to.x - from.x) * 0.7, from.y + (to.y - from.y) * 0.22, from.z + (to.z - from.z) * 0.6);
    const at = (k, out) => out.copy(from).multiplyScalar((1 - k) ** 2).addScaledVector(bend, 2 * k * (1 - k)).addScaledVector(to, k * k);
    for (let j = 0; j <= ALONG; j += 1) {
      const k = begin + ((end - begin) * j) / ALONG;
      at(k, p);
      w.copy(from).multiplyScalar(-2 * (1 - k)).addScaledVector(bend, 2 - 4 * k).addScaledVector(to, 2 * k).normalize();
      u.set(1, 0, 0).addScaledVector(w, -w.x).normalize();
      v.crossVectors(w, u);
      const tip = Math.sqrt(Math.max(0, Math.min(1, j / (begin > 0 ? 4 : 2), (end < 1 ? (ALONG - j) / 3 : 1)))); // it is closed where it begins, and has no hole there
      const r = s * tip * (0.0064 - 0.0022 * k) * (1 + 0.11 * Math.sin(k * 23 - t * 37) + 0.08 * Math.sin(k * 41 - t * 53 + 1));
      for (let i = 0; i < SIDES; i += 1) {
        const a = (i / SIDES) * 2 * Math.PI;
        n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
        const q = j * SIDES + i;
        shape.attributes.normal.setXYZ(q, n.x, n.y, n.z);
        shape.attributes.position.setXYZ(q, p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
      }
    }
    for (const x of Object.values(shape.attributes)) x.needsUpdate = true;
  } };
}

// dress, ownLight: how the place gives its light to something, see figures.js.
export function lidsIn({ root, dress, ownLight }) {
  const [caps, openings] = [capShape(), openingShape()];
  const here = new Map(); // thing id -> { cap, opening, own, materials }
  function make() {
    const own = ownLight();
    const black = new THREE.MeshPhysicalMaterial({ color: 0x17181a, roughness: 0.46, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.35 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x8d8f92, roughness: 0.42, metalness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x55575a, roughness: 0.6, metalness: 0.5, vertexColors: true, side: THREE.DoubleSide });
    const part = (shapes, materials) => {
      const group = new THREE.Group();
      for (const [i, shape] of shapes.entries()) { const mesh = new THREE.Mesh(shape, materials[i] ?? materials[0]); Object.assign(mesh, { castShadow: true, receiveShadow: true, renderOrder: 895, frustumCulled: false }); group.add(mesh); }
      group.matrixAutoUpdate = false;
      dress(group, own);
      root.add(group);
      return group;
    };
    const fuel = new THREE.MeshPhysicalMaterial({ color: 0xe0a63c, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.78, depthWrite: false });
    const runs = stream();
    return { cap: part(caps, [black]), opening: part(openings, [metal, dark]), runs, fuel: part([runs.shape], [fuel]), own, materials: [black, metal, dark, fuel] };
  }
  function drop(id) {
    const { cap, opening, fuel, runs, materials } = here.get(id);
    for (const x of [cap, opening, fuel]) x.removeFromParent();
    runs.shape.dispose();
    for (const m of materials) m.dispose();
    here.delete(id);
  }
  // Its own space: x to the right on the picture, y out of it, and so z down on it.
  const spaceOf = ({ at, right, up, out }, s) => new THREE.Matrix4().makeBasis(right, out, up.clone().negate()).scale(new THREE.Vector3(s, s, s)).setPosition(at);
  // In a hand it is as it was in the moment in which it came off.
  function inHand({ hand, matrix }, s) {
    const through = V(mirrored(GRIP.through, hand));
    const steep = -through.y;
    const around = through.clone().multiplyScalar(steep).add(new THREE.Vector3(0, 1, 0)).divideScalar(Math.sqrt(1 - steep * steep)); // from the cap to the wrist
    const out = through.clone().negate();
    const across = around.clone().cross(out);
    const a = (CLOCK[hand] - TURNS) * RAD;
    const right = around.clone().multiplyScalar(Math.sin(a)).addScaledVector(across, Math.cos(a));
    const up = around.clone().multiplyScalar(Math.cos(a)).addScaledVector(across, -Math.sin(a));
    const at = V(mirrored(GRIP.at, hand)).addScaledVector(out, -CAP.high / 2);
    // The matrix of a hand has its size in it already.
    const k = s / new THREE.Vector3().setFromMatrixColumn(matrix, 0).length();
    return matrix.clone().multiply(spaceOf({ at, right, up, out }, k));
  }
  return {
    // One of them right now. frame: { at, right, up, out } on its picture. held: from body.capOf(), when a hand has it. turned: degrees against the clock.
    // run: { at, begin, end, t, order }, what flows into it, from the spot at. size: of the viewer, so that it fits their hand. shines: how bright it is there,
    // see lightAt.
    set(id, { frame, held = null, turned: far = 0, run = null, size = 1, visible = true, shines, haze = 0, grain = 0, seed = 0 }) {
      if (!here.has(id)) here.set(id, make());
      const { cap, opening, fuel, runs, own } = here.get(id);
      const s = size * HAND;
      const lies = spaceOf(frame, s);
      cap.visible = visible;
      opening.visible = visible && !!held;
      opening.matrix.copy(lies);
      cap.matrix.copy(held ? inHand(held, s) : lies.multiply(new THREE.Matrix4().makeRotationY(far * RAD)));
      fuel.visible = visible && !!run;
      if (run) { runs.set(run.at, frame.at.clone().addScaledVector(frame.out, -0.014 * s).addScaledVector(frame.up, -0.006 * s), { ...run, s }); fuel.children[0].renderOrder = run.order; }
      for (const x of [cap, opening]) x.matrixWorldNeedsUpdate = true;
      own.cAll.value.set(...shines.all);
      own.cAir.value.set(...shines.air);
      Object.assign(own.cHaze, { value: haze });
      Object.assign(own.cGrain, { value: grain });
      Object.assign(own.cSeed, { value: seed });
    },
    keepOnly(ids) { for (const id of [...here.keys()]) if (!ids.has(id)) drop(id); },
    get size() { return here.size; },
    close() { for (const id of [...here.keys()]) drop(id); for (const shape of [...caps, ...openings]) shape.dispose(); },
  };
}
