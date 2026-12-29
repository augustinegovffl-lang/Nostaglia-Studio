// The fuel can: a tall red metal can with a handle on top. As big as a real 10 litre can. It stands in the grass, hangs from a hand, or
// is held out. Its middle is on the ground under it.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const CAN = { wide: 0.3, tall: 0.36, deep: 0.135, grip: 0.425 };

export function makeCan(scene, { paint = '#b3140f' } = {}) {
  const root = new THREE.Group();
  scene.add(root);
  const { wide: w, tall: h, deep: d } = CAN;
  const lack = new THREE.MeshPhysicalMaterial({ color: paint, roughness: 0.38, metalness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1b1a19', roughness: 0.6, metalness: 0.4 });
  const add = (g, m, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0]) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.castShadow = o.receiveShadow = true;
    root.add(o);
    return o;
  };
  const s = new THREE.Shape();
  const [a, r] = [w / 2 - 0.012, 0.03];
  s.moveTo(-a + r, 0.012);
  s.lineTo(a - r, 0.012);
  s.quadraticCurveTo(a, 0.012, a, r + 0.012);
  s.lineTo(a, h - 0.075);
  s.lineTo(a - 0.06, h);
  s.lineTo(-a + 0.03, h);
  s.quadraticCurveTo(-a, h, -a, h - 0.03);
  s.lineTo(-a, r + 0.012);
  s.quadraticCurveTo(-a, 0.012, -a + r, 0.012);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 0.036, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.018, bevelSegments: 5, curveSegments: 10 });
  g.translate(0, 0, -(d - 0.036) / 2);
  add(g, lack);
  // the pressed cross on both sides, with its frame in the middle
  const rib = (x1, y1, x2, y2, z) => {
    const long = Math.hypot(x2 - x1, y2 - y1);
    add(new THREE.CapsuleGeometry(0.0075, long, 6, 12), lack, [(x1 + x2) / 2, (y1 + y2) / 2, z], [0, 0, Math.atan2(y2 - y1, x2 - x1) - Math.PI / 2]);
  };
  for (const z of [d / 2 - 0.001, -d / 2 + 0.001]) {
    const [bx, by, m] = [0.05, 0.062, h * 0.47];
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) rib(x * bx, m + y * by, x * 0.105, m + y * 0.125, z);
    for (const [p, q] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) rib(p[0] * bx, m + p[1] * by, q[0] * bx, m + q[1] * by, z);
  }
  // handle and spout
  const bar = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.1, h - 0.01, 0), V(-0.094, h + 0.05, 0), V(-0.07, h + 0.066, 0), V(0.03, h + 0.066, 0), V(0.052, h + 0.05, 0), V(0.058, h - 0.01, 0)], false, 'catmullrom', 0.35), 60, 0.0125, 14);
  add(bar, lack);
  add(new THREE.CylinderGeometry(0.027, 0.03, 0.045, 24), dark, [0.112, h - 0.028, 0], [0, 0, -0.78]);
  add(new THREE.CylinderGeometry(0.031, 0.031, 0.02, 24), dark, [0.128, h - 0.012, 0], [0, 0, -0.78]);
  return {
    root,
    lack,
    // Where a hand takes it.
    grip() {
      root.updateMatrixWorld(true);
      return V(-0.02, CAN.grip, 0).applyMatrix4(root.matrixWorld).toArray();
    },
    set({ at = [0, 0, 0], turn = 0, tilt = 0, roll = 0, visible = true }) {
      root.visible = visible;
      root.position.set(...at);
      root.rotation.set(tilt, turn, roll, 'YXZ');
    },
  };
}
