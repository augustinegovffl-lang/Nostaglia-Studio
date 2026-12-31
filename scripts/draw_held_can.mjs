// Draws public/held-can.png: our own full-size fuel can, hanging from a fist, as seen by the person who carries it. The picture is
// see-through and as large as a scene, so it can be laid over one. Also draws public/can.png, the can alone from the front,
// and public/hand.png, the fist and the arm alone, to close around the handle of somebody else's can. The app never runs this; it is only for changing the drawing.
// Needs Playwright with Chromium:  node scripts/draw_held_can.mjs
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const page = `<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/three.module.js"}}</script><script type="module">
import * as T from 'three';
const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(1344, 2496); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.ACESFilmicToneMapping;
document.body.append(r.domElement);
const scene = new T.Scene();
const cam = new T.PerspectiveCamera(65, 672 / 1248, 0.05, 10); // metres, at the eyes, looking straight ahead
scene.add(new T.HemisphereLight(0xffe6d0, 0x6b5648, 1.3));
const sun = new T.DirectionalLight(0xffe0c0, 2.8); sun.position.set(-2, 1.4, 0.9); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.004; sun.shadow.radius = 5;
scene.add(sun, sun.target); sun.target.position.set(0, -0.3, -0.8);
const back = new T.DirectionalLight(0xffc090, 1.2); back.position.set(1, 1, -3); scene.add(back);

// Worn paint: blotches, scratches and rust.
const paint = document.createElement('canvas'); paint.width = paint.height = 1024; const c = paint.getContext('2d');
let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
c.fillStyle = '#b3201a'; c.fillRect(0, 0, 1024, 1024);
for (let i = 0; i < 500; i++) { c.fillStyle = 'rgba(' + (rnd() < 0.5 ? '70,8,6' : '215,60,45') + ',0.05)'; c.beginPath(); c.ellipse(rnd() * 1024, rnd() * 1024, 20 + rnd() * 90, 12 + rnd() * 50, rnd() * 3, 0, 7); c.fill(); }
for (let i = 0; i < 90; i++) { c.strokeStyle = 'rgba(' + (rnd() < 0.5 ? '225,190,175' : '60,20,12') + ',' + (0.15 + rnd() * 0.35) + ')'; c.lineWidth = 0.6 + rnd() * 1.6; c.beginPath(); const x = rnd() * 1024, y = rnd() * 1024; c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 120, y + (rnd() - 0.5) * 70); c.stroke(); }
for (let i = 0; i < 70; i++) { c.fillStyle = 'rgba(92,44,20,' + (0.3 + rnd() * 0.5) + ')'; c.beginPath(); c.ellipse(rnd() * 1024, rnd() * 1024, 1 + rnd() * 6, 1 + rnd() * 5, 0, 0, 7); c.fill(); }
const map = new T.CanvasTexture(paint); map.colorSpace = T.SRGBColorSpace; map.wrapS = map.wrapT = T.RepeatWrapping; map.repeat.set(2.4, 2.4);
const red = new T.MeshPhysicalMaterial({ map, roughness: 0.48, metalness: 0.15, clearcoat: 0.25, clearcoatRoughness: 0.4 });
const dark = new T.MeshStandardMaterial({ color: 0x232323, roughness: 0.5, metalness: 0.6 });
const skin = new T.MeshPhysicalMaterial({ color: 0xb5714f, roughness: 0.62, sheen: 0.4, sheenColor: 0xff9070 });
const nail = new T.MeshPhysicalMaterial({ color: 0xe0b09a, roughness: 0.35 });
const alone = location.hash === '#alone'; const empty = location.hash === '#hand';
const add = (to, geometry, material) => { const m = new T.Mesh(geometry, material); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
const tube = (to, points, radius, material, closed = false) => add(to, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), closed, 'centripetal'), 80, radius, 20, closed), material);
const ball = (to, p, radius, material, scale = [1, 1, 1]) => { const m = add(to, new T.SphereGeometry(radius, 32, 24), material); m.position.set(...p); m.scale.set(...scale); return m; };

// The can, 47 cm tall and 35 cm wide. Its origin is the grip.
const can = new T.Group(); const tin = new T.Group(); tin.position.y = -0.03; can.add(tin); // the space for the fingers under the handle
const shape = new T.Shape(); const [w, h] = [0.165, 0.39]; const R = 0.035;
shape.moveTo(-w + R, -h); shape.lineTo(w - R, -h); shape.quadraticCurveTo(w, -h, w, -h + R); shape.lineTo(w, -0.12); shape.quadraticCurveTo(w, -0.1, w - 0.015, -0.085); shape.lineTo(0.115, -0.045); shape.quadraticCurveTo(0.1, -0.03, 0.08, -0.03);
shape.lineTo(-w + R, -0.03); shape.quadraticCurveTo(-w, -0.03, -w, -0.03 - R); shape.lineTo(-w, -h + R); shape.quadraticCurveTo(-w, -h, -w + R, -h);
const body = new T.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.028, bevelSize: 0.018, bevelSegments: 8, curveSegments: 16 }); body.translate(0, 0, -0.05);
add(tin, body, red);
// Welded seam round the middle, and the pressed cross on both sides.
const seam = shape.getPoints(24).map((p) => [p.x * 1.115, (p.y + 0.21) * 1.055 - 0.21, 0]); tube(tin, seam, 0.0045, red, true);
for (const z of [0.0785, -0.0785]) {
  for (const [x1, y1, x2, y2] of [[-0.115, -0.085, -0.045, -0.165], [0.1, -0.1, 0.045, -0.165], [-0.115, -0.345, -0.045, -0.265], [0.115, -0.345, 0.045, -0.265]]) { const m = tube(tin, [[x1, y1, z], [(x1 + x2) / 2, (y1 + y2) / 2, z], [x2, y2, z]], 0.0095, red); m.scale.z = 1; }
  tube(tin, [[-0.05, -0.16, z], [0.05, -0.16, z], [0.055, -0.215, z], [0.05, -0.27, z], [-0.05, -0.27, z], [-0.055, -0.215, z]], 0.0085, red, true);
}
// Three handles in a row, the middle one is held, and the spout with its lid.
for (const z of [-0.042, 0, 0.042]) tube(can, [[-0.135, -0.055, z], [-0.13, -0.015, z], [-0.105, 0.011, z], [0, 0.014, z], [0.06, 0.011, z], [0.083, -0.015, z], [0.088, -0.055, z]], 0.0095, red);
const spout = new T.Group(); spout.position.set(0.135, -0.045, 0); spout.rotation.z = -0.75;
add(spout, new T.CylinderGeometry(0.027, 0.032, 0.05, 40), red).position.y = 0.005; add(spout, new T.CylinderGeometry(0.033, 0.033, 0.02, 40), dark).position.y = 0.036; tube(spout, [[-0.036, 0.03, 0], [-0.03, 0.058, 0], [0.03, 0.058, 0], [0.036, 0.03, 0]], 0.0045, dark);
tin.add(spout);

// The fist round the grip: fingers come over the far side and close towards the viewer.
const fist = new T.Group(); fist.position.set(-0.02, 0.016, 0);
[[-0.041, 0.0115], [-0.0165, 0.0122], [0.0085, 0.0118], [0.031, 0.0102]].forEach(([x, q], i) => {
  tube(fist, [[x, 0.018, -0.052], [x, 0.036, -0.02], [x, 0.037, 0.014], [x, 0.02, 0.044 - i * 0.001], [x, -0.008, 0.05], [x, -0.026, 0.034]], q, skin);
  ball(fist, [x, -0.027, 0.033], q, skin); ball(fist, [x, 0.0355, 0.012], q * 1.12, skin); ball(fist, [x, 0.01, 0.048], q * 1.07, skin);
});
ball(fist, [-0.004, 0.02, -0.03], 0.034, skin, [1.45, 0.75, 1.1]);
tube(fist, [[0.05, 0.022, -0.02], [0.05, 0.022, 0.02], [0.028, 0.002, 0.06], [-0.004, -0.004, 0.066]], 0.0128, skin); ball(fist, [-0.005, -0.004, 0.066], 0.0128, skin); ball(fist, [-0.004, 0.001, 0.0765], 0.0075, nail, [1.15, 0.8, 0.35]);
can.add(fist); fist.visible = !alone;
if (alone) { can.position.set(0, 0.2, -0.94); can.rotation.set(0, -0.12, 0); } else { can.position.set(0.075, -0.185, -0.94); can.rotation.set(0.06, -0.3, 0.02); }
scene.add(can); can.updateMatrixWorld(true);

// The forearm, from the lower right corner to the back of the hand.
const wrist = fist.localToWorld(new T.Vector3(0.03, 0.03, -0.012)); const elbow = new T.Vector3(0.4, -0.3, -0.42);
const along = elbow.clone().sub(wrist); const length = along.length();
const arm = add(scene, new T.LatheGeometry([[0, -0.03], [0.02, -0.026], [0.029, -0.005], [0.0285, 0.03], [0.031, 0.09], [0.04, 0.2], [0.046, 0.3], [0.047, length + 0.1]].map((p) => new T.Vector2(...p)), 48), skin);
arm.visible = !alone; arm.position.copy(wrist); arm.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), along.normalize());
if (empty) { can.children.forEach((m) => { m.visible = m === fist; }); }
r.render(scene, cam); document.title = 'ready';
</script>`;
const server = http.createServer((req, res) => {
  if (req.url === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(page);
  const file = path.join(PUBLIC, path.normalize(req.url));
  return fs.existsSync(file) ? res.writeHead(200, { 'content-type': 'text/javascript' }).end(fs.readFileSync(file)) : res.writeHead(404).end();
}).listen(0, '127.0.0.1');
await new Promise((done) => server.once('listening', done));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const tab = await browser.newPage();
tab.on('pageerror', (e) => console.error(e));
for (const [hash, name] of [['', 'held-can.png'], ['#alone', 'can.png'], ['#hand', 'hand.png']]) {
await tab.goto('about:blank');
await tab.goto(`http://127.0.0.1:${server.address().port}/${hash}`);
await tab.waitForFunction(() => document.title === 'ready', null, { timeout: 90000 });
const data = await tab.evaluate((alone) => {
  const small = document.createElement('canvas'); small.width = 672; small.height = 1248;
  const pen = small.getContext('2d'); pen.imageSmoothingQuality = 'high'; pen.drawImage(document.querySelector('canvas'), 0, 0, 672, 1248);
  if (!alone) return small.toDataURL('image/png');
  // Only as large as the can itself.
  const { data } = pen.getImageData(0, 0, 672, 1248);
  let [left, top, right, bottom] = [672, 1248, 0, 0];
  for (let i = 3; i < data.length; i += 4) if (data[i] > 8) { const at = (i - 3) / 4; const [x, y] = [at % 672, Math.floor(at / 672)]; left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
  const cut = document.createElement('canvas'); cut.width = right - left + 1; cut.height = bottom - top + 1;
  cut.getContext('2d').drawImage(small, -left, -top);
  return cut.toDataURL('image/png');
}, hash === '#alone');
fs.writeFileSync(path.join(PUBLIC, name), Buffer.from(data.split(',')[1], 'base64'));
}
await browser.close();
server.close();
