// The 3D scene behind assets/style-toys.png, the example picture for the "Blocky toy world" look.
// Our own design: people made of painted wooden blocks, held together with pegs.
// Needs three.js, which the app itself doesn't use. Exposes window.ready once it is drawn.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const W = 672;
const H = 1248;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#9fd3ec');
const camera = new THREE.PerspectiveCamera(34, W / H, 0.1, 100);
camera.position.set(0, 3.4, 17);
camera.lookAt(0, 3.1, 0);
scene.add(new THREE.HemisphereLight('#ffffff', '#c9b48f', 1.9));
const sun = new THREE.DirectionalLight('#fff1d6', 3.2);
sun.position.set(-5, 9, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 10, bottom: -6 });
scene.add(sun);

let seed = 7;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// Flat paint with a little wood grain showing through.
function paint(colour) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = colour;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 38; i += 1) {
    g.strokeStyle = `rgba(70,40,15,${0.03 + random() * 0.07})`;
    g.lineWidth = 0.6 + random() * 2;
    const y = random() * 256;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(80, y + random() * 14 - 7, 170, y + random() * 14 - 7, 256, y);
    g.stroke();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.55 });
}

function block(parent, w, h, d, x, y, z, material) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.07), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function peg(parent, x, y, z, turn) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 20), paint('#a9713c'));
  mesh.position.set(x, y, z);
  if (turn) mesh.rotation.z = Math.PI / 2;
  mesh.castShadow = true;
  parent.add(mesh);
}

function person({ x, z, turn, wood, top, legs, hair, wave, size = 1 }) {
  const p = new THREE.Group();
  const skin = paint(wood);
  const shirt = paint(top);
  const trousers = paint(legs);
  const dark = new THREE.MeshStandardMaterial({ color: '#2a211b', roughness: 0.6 });
  for (const side of [-1, 1]) {
    block(p, 0.4, 0.72, 0.42, side * 0.24, 0.42, 0, trousers);
    block(p, 0.42, 0.16, 0.6, side * 0.24, 0.08, 0.08, paint('#5b3a22'));
    peg(p, side * 0.57, 1.55, 0, true);
    const arm = new THREE.Group();
    arm.position.set(side * 0.75, 1.62, 0);
    block(arm, 0.28, 0.6, 0.3, 0, -0.24, 0, shirt);
    block(arm, 0.28, 0.26, 0.3, 0, -0.69, 0, skin);
    arm.rotation.z = wave && side === 1 ? 2.6 : side * 0.1;
    p.add(arm);
  }
  block(p, 1.02, 1.0, 0.56, 0, 1.3, 0, shirt);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.14, 20), paint('#a9713c'));
  neck.position.y = 1.85;
  p.add(neck);
  block(p, 1.24, 1.2, 1.14, 0, 2.5, 0, skin);
  // The face is painted flat on the front: two dots and a line.
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.CircleGeometry(0.085, 28), dark);
    eye.position.set(side * 0.27, 2.55, 0.573);
    p.add(eye);
  }
  const mouth = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.055), dark);
  mouth.position.set(0, 2.27, 0.573);
  p.add(mouth);
  if (hair) {
    const h = paint(hair);
    block(p, 1.32, 0.3, 1.22, 0, 3.16, -0.02, h);
    block(p, 1.32, 0.75, 0.24, 0, 2.75, -0.56, h);
    block(p, 0.42, 0.24, 0.42, -0.36, 3.4, 0.1, h);
    block(p, 0.42, 0.34, 0.42, 0.12, 3.44, -0.1, h);
  }
  p.position.set(x, 0, z);
  p.rotation.y = turn;
  p.scale.setScalar(size);
  scene.add(p);
}

function house(x, z, colour, roof, tall) {
  const g = new THREE.Group();
  block(g, 2.5, tall, 2, 0, tall / 2, 0, paint(colour));
  [2.8, 2, 1.2].forEach((w, i) => block(g, w, 0.42, 2.2, 0, tall + 0.2 + i * 0.42, 0, paint(roof)));
  block(g, 0.6, 1.1, 0.12, 0, 0.55, 1.02, paint('#8a5a34'));
  for (const side of [-1, 1]) for (let y = 1.75; y < tall - 0.3; y += 1.2) block(g, 0.56, 0.56, 0.12, side * 0.65, y, 1.02, paint('#fff3cf'));
  g.position.set(x, 0, z);
  g.rotation.y = -x * 0.09;
  scene.add(g);
}
function tree(x, z, s) {
  const g = new THREE.Group();
  block(g, 0.4, 1.2, 0.4, 0, 0.6, 0, paint('#8a5a34'));
  block(g, 1.5, 1.1, 1.5, 0, 1.6, 0, paint('#5fa463'));
  block(g, 0.95, 0.8, 0.95, 0, 2.5, 0, paint('#76b86f'));
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  scene.add(g);
}

block(scene, 60, 0.4, 60, 0, -0.2, -10, paint('#8cc07a'));
for (let z = 5; z > -14; z -= 1.05) for (let i = -1; i <= 1; i += 1) block(scene, 1.35, 0.08, 1, i * 1.4, 0.02, z, paint(['#d9c39a', '#cfb587', '#e2cfaa'][Math.floor(random() * 3)]));
for (let i = 0; i < 4; i += 1) block(scene, 13 - i * 3, 1.5, 5, 1, 0.7 + i * 1.5, -20 + i, paint('#7fb974'));
house(-3.7, -4, '#ee7f6b', '#b34a3f', 3.4);
house(3.8, -5, '#f2cf52', '#cc8b2c', 4.4);
house(-3.4, -9, '#3fa7a0', '#2b6f74', 4.6);
house(3.2, -11, '#ee7f6b', '#8d4b6b', 3.6);
tree(-2.9, -0.6, 0.75);
tree(3.1, -1.4, 0.85);
for (const [x, y, z, s] of [[-3.4, 9.6, -14, 1], [3.3, 11.2, -15, 1.1]]) {
  block(scene, 2.6 * s, 0.8 * s, 1, x, y, z, paint('#ffffff'));
  block(scene, 1.3 * s, 0.7 * s, 1, x + 0.2, y + 0.65 * s, z, paint('#ffffff'));
}
person({ x: -1.15, z: 2.2, turn: 0.28, wood: '#e2b27c', top: '#3fa7a0', legs: '#34465f', hair: '#4a2d1c', wave: true });
person({ x: 1.2, z: 1.5, turn: -0.3, wood: '#a86f45', top: '#f2cf52', legs: '#7c4a63' });
person({ x: 0.1, z: -2.2, turn: 0, wood: '#f0cda0', top: '#ee7f6b', legs: '#3d6b52', hair: '#d9d3c8', size: 0.95 });

renderer.render(scene, camera);
window.ready = true;
