// An open four-wheel drive car, built from plain shapes. Its front looks along -x and the driver sits on the +z side, next to a door.
// Lengths in metres. set() moves what moves: the wheels, the body on its springs, the lamps, the steering wheel, the fuel cap, the door.
import * as THREE from 'three';
import { clamp, ease, mix } from './walk.js';
import { CAR } from './where.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const RAD = Math.PI / 180;
export { CAR };

export function makeCar(scene, { paint = '#a51512', dark = '#17171a', at = [0, 0, 0], turn = 18, lamps = 1 } = {}) {
  const root = new THREE.Group();
  root.position.set(...at);
  root.rotation.y = turn * RAD;
  scene.add(root);
  const body = new THREE.Group(); // on its springs
  root.add(body);
  const lack = new THREE.MeshPhysicalMaterial({ color: paint, roughness: 0.55, metalness: 0.1, clearcoat: 0.45, clearcoatRoughness: 0.45, side: THREE.DoubleSide });
  // Dust of the road on the paint, more of it further down, and a little unevenness, so that a door is not one flat red.
  lack.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 own;').replace('#include <begin_vertex>', '#include <begin_vertex>\nown = position;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 own;
        float spot3(vec3 p) { p = fract(p*vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y)*p.z); }
        float soft3(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(mix(spot3(i), spot3(i+vec3(1,0,0)), f.x), mix(spot3(i+vec3(0,1,0)), spot3(i+vec3(1,1,0)), f.x), f.y),
                     mix(mix(spot3(i+vec3(0,0,1)), spot3(i+vec3(1,0,1)), f.x), mix(spot3(i+vec3(0,1,1)), spot3(i+vec3(1,1,1)), f.x), f.y), f.z);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float cloud_ = soft3(own*5.)*.5 + soft3(own*17.)*.3 + soft3(own*61.)*.2;
        float dust_ = clamp(smoothstep(1.05, .38, own.y)*.75 + (cloud_ - .5)*.7, 0., .7);
        diffuseColor.rgb = mix(diffuseColor.rgb*(.86 + .28*cloud_), vec3(.23,.125,.085), dust_);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .95, dust_*1.3);')
      .replace('#include <clearcoat_pars_fragment>', '#include <clearcoat_pars_fragment>');
  };
  const plain = (color, roughness = 0.8, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
  const [black, rubber, leather, alloy] = [plain(dark, 0.62), plain('#131313', 0.92), plain('#2a2623', 0.66), plain('#8d8a86', 0.42, { metalness: 0.75 })];
  const gap = plain('#0a0606', 1);
  const grip = plain('#1a1a1c', 0.6); // the steering wheel for itself, or it gets the colour in which somebody painted the seats
  const inside = plain(dark, 0.62); // and the dashboard, or it gets that of the bars in the evening sun
  const put = (geometry, material, [x, y, z] = [0, 0, 0], parent = body, [rx, ry, rz] = [0, 0, 0]) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const round = (w, h, d, r = 0.02) => {
    // a box with soft edges
    const s = new THREE.Shape();
    const [a, b] = [w / 2 - r, h / 2 - r];
    s.moveTo(-a, -b);
    s.lineTo(a, -b);
    s.lineTo(a, b);
    s.lineTo(-a, b);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - r * 2), bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 3, curveSegments: 4 });
    g.translate(0, 0, -(d - r * 2) / 2);
    return g;
  };
  const pipe = (points, r, sides = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => V(...p)), false, 'catmullrom', 0.12), points.length * 10, r, sides);

  // ---------- The two sides ----------
  const side = new THREE.Shape();
  side.moveTo(1.7, 0.5);
  side.lineTo(1.72, 1.03);
  side.lineTo(-0.5, 1.05);
  side.lineTo(-0.62, 1.07);
  side.quadraticCurveTo(-1.5, 1.02, -1.62, 0.99);
  side.quadraticCurveTo(-1.7, 0.95, -1.7, 0.86);
  side.lineTo(-1.7, 0.56);
  side.lineTo(-1.55, 0.5);
  side.absarc(-1.1, 0.4, 0.46, Math.PI * 0.93, 0.08 * Math.PI, true);
  side.lineTo(-0.6, 0.4);
  side.lineTo(0.58, 0.4);
  side.absarc(1.08, 0.4, 0.46, Math.PI * 0.92, 0.07 * Math.PI, true);
  side.lineTo(1.7, 0.5);
  const panel = new THREE.ExtrudeGeometry(side, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 20 });
  put(panel, lack, [0, 0, 0.71]);
  put(panel, lack, [0, 0, -0.74]);
  // wheel arches that stand out a little
  for (const x of [-1.1, 1.08])
    for (const z of [0.765, -0.765]) {
      const arch = new THREE.TorusGeometry(0.475, 0.034, 8, 40, Math.PI * 0.92);
      arch.rotateZ(Math.PI * 0.04);
      const m = put(arch, lack, [x, 0.4, z]);
      m.scale.z = 1.7;
      put(new THREE.CylinderGeometry(0.455, 0.455, 0.42, 28, 1, true, Math.PI / 2, Math.PI), gap, [x, 0.4, z * 0.7], body, [Math.PI / 2, 0, 0]).material.side = THREE.DoubleSide;
    }
  // the bonnet, a little rounded across
  {
    const [cols, rows] = [28, 20];
    const [pos, index] = [[], []];
    for (let i = 0; i <= cols; i += 1)
      for (let j = 0; j <= rows; j += 1) {
        const u = i / cols;
        const v = (j / rows) * 2 - 1;
        const x = mix(-1.7, -0.52, u);
        const top = mix(0.985, 1.075, u ** 0.7) - 0.14 * Math.max(0, (0.05 - u) / 0.05) ** 2;
        const bulge = 0.026 * (1 - v * v) + 0.018 * ease((0.55 - Math.abs(v)) / 0.08);
        pos.push(x, top + bulge - 0.05 * Math.max(0, (Math.abs(v) - 0.94) / 0.06) ** 2, v * 0.735);
      }
    for (let i = 0; i < cols; i += 1)
      for (let j = 0; j < rows; j += 1) {
        const a = i * (rows + 1) + j;
        index.push(a, a + 1, a + rows + 1, a + 1, a + rows + 2, a + rows + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    put(g, lack);
    for (const z of [0.7, -0.7]) put(round(1.1, 0.008, 0.012, 0.003), gap, [-1.08, 1.035, z], body, [0, 0, 0.045]);
  }
  // ---------- Front and back ----------
  put(round(0.05, 0.42, 1.44, 0.02), lack, [-1.7, 0.76, 0]);
  put(round(0.04, 0.25, 0.8, 0.012), black, [-1.72, 0.78, 0]);
  for (let i = 0; i < 7; i += 1) put(round(0.02, 0.22, 0.03, 0.006), lack, [-1.742, 0.78, -0.33 + i * 0.11]);
  const glow = new THREE.MeshBasicMaterial({ color: '#ffb45e' });
  const lampGlass = [];
  for (const z of [0.54, -0.54]) {
    put(new THREE.CylinderGeometry(0.115, 0.125, 0.05, 32), alloy, [-1.73, 0.8, z], body, [0, 0, Math.PI / 2]);
    const m = put(new THREE.SphereGeometry(0.1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), glow, [-1.745, 0.8, z], body, [0, 0, Math.PI / 2]);
    m.scale.y = 0.35;
    m.castShadow = false;
    lampGlass.push(m);
  }
  const beam = new THREE.SpotLight('#ffb668', 0, 9, 0.6, 0.8, 1.6);
  beam.position.set(-1.85, 0.8, 0.54);
  beam.target.position.set(-6, 0.2, 0.9);
  body.add(beam, beam.target);
  put(round(0.13, 0.14, 1.56, 0.03), black, [-1.83, 0.52, 0]);
  put(round(0.13, 0.13, 1.5, 0.03), black, [1.79, 0.5, 0]);
  put(round(0.05, 0.54, 1.44, 0.02), lack, [1.69, 0.76, 0]);
  for (const z of [0.63, -0.63]) put(round(0.03, 0.16, 0.09, 0.01), plain('#5c0f0c', 0.35), [1.73, 0.82, z]);
  put(round(0.12, 0.05, 0.02, 0.006), plain('#d06a1c', 0.4), [-1.4, 0.88, 0.762]);
  // ---------- Inside ----------
  put(round(2.2, 0.06, 1.4, 0.01), inside, [0.58, 0.5, 0]);
  put(round(0.06, 0.6, 1.4, 0.01), inside, [-0.52, 0.78, 0]);
  put(round(0.24, 0.17, 1.38, 0.04), inside, [-0.42, 0.99, 0]);
  put(round(1.0, 0.4, 0.3, 0.02), inside, [1.2, 0.62, 0.55]);
  put(round(1.0, 0.4, 0.3, 0.02), inside, [1.2, 0.62, -0.55]);
  for (const z of [0.36, -0.36]) {
    put(round(0.48, 0.16, 0.48, 0.05), leather, [0.2, 0.74, z]);
    put(round(0.13, 0.62, 0.46, 0.05), leather, [0.5, 1.06, z], body, [0, 0, -0.2]);
    put(round(0.1, 0.17, 0.27, 0.04), leather, [0.585, 1.42, z], body, [0, 0, -0.2]);
    // Four long cushions, so that the lines between them are only shade. As lines of their own they stayed black on a seat painted brown.
    for (let i = 0; i < 4; i += 1) put(round(0.05, 0.5, 0.108, 0.024), leather, [0.439, 1.055, z + (i - 1.5) * 0.11], body, [0, 0, -0.2]);
  }
  // the dashboard: a round dial for the fuel, so that its needle can be seen
  put(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 28), plain('#7d715d', 0.6), [-0.29, 1.02, 0.36], body, [0, 0, Math.PI / 2 - 0.25]);
  const needle = put(round(0.004, 0.045, 0.006, 0.001), plain('#d02a16', 0.5), [-0.282, 1.03, 0.36]);
  // ---------- The windscreen ----------
  const tilt = 0.4;
  const frame = new THREE.Group();
  frame.position.set(-0.5, 1.07, 0);
  frame.rotation.z = -tilt;
  body.add(frame);
  for (const z of [0.7, -0.7]) put(round(0.045, 0.56, 0.05, 0.014), lack, [0, 0.27, z], frame);
  put(round(0.045, 0.055, 1.44, 0.016), lack, [0, 0.54, 0], frame);
  put(round(0.05, 0.05, 1.44, 0.014), lack, [0, 0.02, 0], frame);
  const glass = put(new THREE.PlaneGeometry(1.36, 0.5), new THREE.MeshPhysicalMaterial({ color: '#d9c0b8', roughness: 0.08, transparent: true, opacity: 0.2, envMapIntensity: 2.4, side: THREE.DoubleSide, depthWrite: false }), [0, 0.28, 0], frame, [0, -Math.PI / 2, 0]);
  glass.castShadow = false;
  for (const z of [0.28, -0.28]) put(round(0.012, 0.3, 0.016, 0.004), black, [-0.035, 0.09, z], frame, [1.15, 0, 0]);
  // ---------- Bars, rails, mirror, handle ----------
  put(pipe([[0.72, 1.0, 0.64], [0.7, 1.45, 0.62], [0.69, 1.55, 0.54], [0.69, 1.565, 0], [0.69, 1.55, -0.54], [0.7, 1.45, -0.62], [0.72, 1.0, -0.64]], 0.034, 12), black);
  for (const z of [0.6, -0.6]) put(pipe([[0.7, 1.46, z], [1.02, 1.28, z], [1.3, 1.03, z]], 0.024, 10), black);
  for (const z of [0.7, -0.7]) {
    put(pipe([[0.78, 1.04, z], [0.82, 1.14, z], [1.6, 1.13, z], [1.68, 1.04, z]], 0.02, 10), black);
    put(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 8), black, [1.2, 1.08, z]);
  }
  put(pipe([[-0.46, 1.06, 0.74], [-0.45, 1.1, 0.8], [-0.45, 1.13, 0.83]], 0.01, 8), black);
  put(round(0.045, 0.13, 0.115, 0.022), black, [-0.455, 1.17, 0.86], body, [0, 0.35, 0]);
  // lines of the door, its hinges and handle
  const door = new THREE.Group();
  body.add(door);
  for (const [x, y, w, h, r] of [[-0.44, 0.73, 0.009, 0.6, 0], [0.52, 0.73, 0.009, 0.6, 0], [0.04, 0.432, 0.96, 0.009, 0]]) put(round(w, h, 0.004, 0.001), gap, [x, y, 0.7535], door, [0, 0, r]);
  put(round(0.12, 0.05, 0.02, 0.008), black, [0.38, 0.92, 0.76], door);
  for (const y of [0.92, 0.6]) put(round(0.07, 0.05, 0.022, 0.006), lack, [-0.47, y, 0.758], door);
  for (let i = 0; i < 4; i += 1) put(round(0.17, 0.014, 0.012, 0.004), gap, [-0.72, 0.87 - i * 0.035, 0.757], body);
  put(round(0.9, 0.05, 0.1, 0.02), black, [0.02, 0.37, 0.72]);
  // the fuel cap, on the side behind the door
  put(new THREE.CylinderGeometry(0.075, 0.075, 0.014, 30), gap, [CAR.cap[0], CAR.cap[1], 0.754], body, [Math.PI / 2, 0, 0]);
  const cap = new THREE.Group();
  cap.position.set(CAR.cap[0], CAR.cap[1], 0.766);
  body.add(cap);
  put(new THREE.CylinderGeometry(0.055, 0.06, 0.026, 26), black, [0, 0, 0], cap, [Math.PI / 2, 0, 0]);
  put(round(0.085, 0.022, 0.02, 0.006), black, [0, 0, 0.018], cap);
  // ---------- Steering wheel ----------
  const steer = new THREE.Group();
  steer.position.set(-0.13, 1.06, 0.36);
  steer.rotation.set(0, -Math.PI / 2, 0);
  const rim = new THREE.Group();
  rim.rotation.x = 0.42;
  steer.add(rim);
  body.add(steer);
  const turning = new THREE.Group();
  rim.add(turning);
  put(new THREE.TorusGeometry(0.175, 0.016, 12, 48), grip, [0, 0, 0], turning);
  for (const a of [0, 2.1, -2.1]) put(round(0.17, 0.026, 0.012, 0.005), grip, [Math.sin(a) * -0.085, -Math.cos(a) * 0.085, 0], turning, [0, 0, a + Math.PI / 2]);
  put(new THREE.CylinderGeometry(0.045, 0.05, 0.03, 24), grip, [0, 0, 0], turning, [Math.PI / 2, 0, 0]);
  put(pipe([[-0.2, 1.05, 0.36], [-0.42, 0.95, 0.36]], 0.025, 10), black);
  // ---------- Wheels ----------
  const wheels = [];
  const profile = [];
  for (let i = 0; i <= 24; i += 1) {
    const a = (i / 24) * Math.PI;
    profile.push(new THREE.Vector2(0.232 + Math.sin(a) ** 0.5 * (CAR.wheel - 0.236), -Math.cos(a) * 0.118));
  }
  const tyre = new THREE.LatheGeometry(profile, 56);
  tyre.rotateX(Math.PI / 2);
  const lug = round(0.044, 0.018, 0.08, 0.006);
  for (const [x, z] of [[-1.1, 0.68], [1.08, 0.68], [-1.1, -0.68], [1.08, -0.68]]) {
    const w = new THREE.Group();
    w.position.set(x, CAR.wheel, z);
    root.add(w);
    put(tyre, rubber, [0, 0, 0], w);
    const lugs = new THREE.InstancedMesh(lug, rubber, 78);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < 78; i += 1) {
      const a = (Math.floor(i / 3) / 26) * Math.PI * 2 + (i % 3 === 1 ? 0.12 : 0);
      q.setFromAxisAngle(V(0, 0, 1), a - Math.PI / 2);
      m.compose(V(Math.cos(a) * (CAR.wheel - 0.004), Math.sin(a) * (CAR.wheel - 0.004), [-0.075, 0, 0.075][i % 3]), q, V(1, 1, i % 3 === 1 ? 0.7 : 0.75));
      lugs.setMatrixAt(i, m);
    }
    lugs.castShadow = lugs.receiveShadow = true;
    w.add(lugs);
    const out = Math.sign(z);
    put(new THREE.CylinderGeometry(0.236, 0.236, 0.16, 40, 1, true), alloy, [0, 0, 0], w, [Math.PI / 2, 0, 0]).material.side = THREE.DoubleSide;
    put(new THREE.CylinderGeometry(0.225, 0.225, 0.02, 40), black, [0, 0, out * 0.03], w, [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      put(round(0.17, 0.062, 0.03, 0.01), alloy, [Math.cos(a) * 0.14, Math.sin(a) * 0.14, out * 0.07], w, [0, 0, a]);
    }
    put(new THREE.CylinderGeometry(0.052, 0.06, 0.05, 24), alloy, [0, 0, out * 0.08], w, [Math.PI / 2, 0, 0]);
    wheels.push(w);
  }
  put(round(3.0, 0.12, 0.5, 0.03), black, [0, 0.42, 0], root);

  const local = V();
  return {
    root,
    body,
    // A place on the car, in the world.
    point(p) {
      root.updateMatrixWorld(true);
      const [x, y, z] = typeof p === 'string' ? CAR[p] : p;
      return local.set(x, y, z).applyMatrix4(body.matrixWorld).toArray();
    },
    // shake: how much the engine shakes it, 0 to 1. rolled: metres driven. steer: turn of the wheel in degrees. fuel: 0 to 1.
    // light: how bright the lamps are. capOff: 0 closed, 1 away.
    // place: { at: [x, y, z], turn } when it has left.
    set(t, { shake = 0, rolled = 0, turn: steering = 0, fuel = 0, light = lamps, capOff = 0, dip = 0, place = null } = {}) {
      if (place) {
        root.position.set(...place.at);
        root.rotation.set(0, place.turn * RAD, 0);
      }
      const s = shake * (0.7 + 0.3 * Math.sin(t * 7.1));
      body.position.set(0, 0.0035 * s * Math.sin(t * 71) - dip * 0.02, 0);
      body.rotation.set(0.0075 * s * Math.sin(t * 58 + 1), 0, 0.0035 * s * Math.sin(t * 43) + dip * 0.004);
      wheels.forEach((w, i) => {
        w.rotation.set(0, i % 2 === 0 ? 0 : 0, rolled / CAR.wheel);
        if (i === 0 || i === 2) w.rotation.y = steering * 0.08 * RAD;
      });
      turning.rotation.z = steering * RAD;
      needle.rotation.set(0, 0, 0);
      needle.rotation.x = mix(1.1, -1.1, clamp(fuel));
      glow.color.set('#ffb45e').multiplyScalar(0.15 + 3.2 * light);
      beam.intensity = 9 * light;
      // The fuel cap is turned, comes off, and hangs on its strap below the opening.
      const [turned, off] = [ease(capOff / 0.55), ease((capOff - 0.55) / 0.45)];
      cap.rotation.set(0, 0.5 * off, turned * 3.4 + off * 0.5);
      cap.position.set(CAR.cap[0] + 0.05 * off, CAR.cap[1] - 0.13 * off, 0.766 + 0.035 * turned * (1 - off) + 0.016 * off);
    },
    steerPoint(a) {
      // a point on the rim of the steering wheel: 0 is its top, to the driver's right is more
      root.updateMatrixWorld(true);
      return V(Math.sin(a) * -0.175, Math.cos(a) * 0.175, 0.01).applyMatrix4(turning.matrixWorld).toArray();
    },
  };
}
