// Draws the 3D stories. Every frame depends only on the shot and the time, so a shot can be
// played live on the page or drawn frame by frame for the finished video.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/three/RoundedBoxGeometry.js';
import { createMoments } from './stage-moments.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t) => { const x = clamp(t); return x * x * (3 - 2 * x); };
const spring = (t) => (t <= 0 ? 0 : 1 - Math.exp(-7 * t) * Math.cos(14 * t));
const wave = (t, speed, phase = 0) => Math.sin(t * speed + phase);
const random = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

export function createStage(canvas, { theme = 'toys', width = 1080, height = 1920 } = {}) {
  const cubes = theme === 'cubes';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 220);

  // Soft reflections, so the blocks look like smooth plastic.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new THREE.Scene();
  room.background = new THREE.Color('#e4e6ea');
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(6, 0.2, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  lamp.position.y = 5;
  const under = new THREE.Mesh(new THREE.BoxGeometry(20, 0.2, 20), new THREE.MeshBasicMaterial({ color: '#b8aca0' }));
  under.position.y = -4;
  room.add(lamp, under);
  const environment = pmrem.fromScene(room, 0.03).texture;

  // ---------- Materials and blocks ----------
  const materials = new Map();
  function paint(colour, { stripes, glow, seeThrough } = {}) {
    const key = [colour, stripes, glow, seeThrough].join();
    if (materials.has(key)) return materials.get(key);
    const material = new THREE.MeshStandardMaterial({ color: colour, roughness: cubes ? 0.85 : 0.42, metalness: 0 });
    if (glow) Object.assign(material, { emissive: new THREE.Color(colour), emissiveIntensity: 0.5 });
    if (seeThrough) Object.assign(material, { transparent: true, opacity: seeThrough, depthWrite: false });
    if (stripes || cubes) {
      const c = document.createElement('canvas');
      c.width = c.height = 8;
      const g = c.getContext('2d');
      for (let y = 0; y < 8; y += 1) {
        for (let x = 0; x < 8; x += 1) {
          const base = new THREE.Color(stripes && y % 4 < 2 ? stripes : colour);
          if (cubes) base.multiplyScalar(0.86 + 0.2 * random(x * 13 + y * 71 + key.length));
          g.fillStyle = `#${base.getHexString()}`;
          g.fillRect(x, y, 1, 1);
        }
      }
      material.map = new THREE.CanvasTexture(c);
      material.map.colorSpace = THREE.SRGBColorSpace;
      material.map.magFilter = THREE.NearestFilter;
      material.color.set('#ffffff');
    }
    materials.set(key, material);
    return material;
  }
  const shapes = new Map();
  function shape(w, h, d, bevel) {
    const key = [w, h, d, bevel].join();
    if (!shapes.has(key)) shapes.set(key, bevel ? new RoundedBoxGeometry(w, h, d, 3, bevel) : new THREE.BoxGeometry(w, h, d));
    return shapes.get(key);
  }
  function block(parent, [w, h, d], [x, y, z], material, bevel = Math.min(w, h, d) * 0.12) {
    const mesh = new THREE.Mesh(shape(w, h, d, cubes ? 0 : Math.min(bevel, 0.14)), typeof material === 'string' ? paint(material) : material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  // People: flat, cut-off edges that catch the light, and softly rounded heads and hair.
  function cut(parent, [w, h, d], at, material, edge = 0.075) {
    if (cubes) return block(parent, [w, h, d], at, material);
    const key = ['cut', w, h, d, edge].join();
    if (!shapes.has(key)) {
      const geometry = new RoundedBoxGeometry(w, h, d, 1, edge);
      geometry.computeVertexNormals();
      shapes.set(key, geometry);
    }
    const mesh = block(parent, [w, h, d], at, material);
    mesh.geometry = shapes.get(key);
    return mesh;
  }
  function soft(parent, [w, h, d], at, material, round) {
    if (cubes) return block(parent, [w, h, d], at, material);
    const key = ['soft', w, h, d, round].join();
    if (!shapes.has(key)) shapes.set(key, new RoundedBoxGeometry(w, h, d, 8, Math.min(round, w / 2.01, h / 2.01, d / 2.01)));
    const mesh = block(parent, [w, h, d], at, material);
    mesh.geometry = shapes.get(key);
    return mesh;
  }
  const group = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };

  // ---------- Faces: printed flat on the front of the head, made only of squares ----------
  const faces = new Map();
  function faceMaterial(face, { blink = false, open = false, moustache = null, glasses = false, funny = null } = {}) {
    const key = [face, blink, open, moustache, glasses, funny].join();
    if (faces.has(key)) return faces.get(key);
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d');
    const ink = '#26202b';
    const box = (x, y, w, h, fill, r = 14) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, r); g.fill(); };
    const oval = (x, y, w, h, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2); g.fill(); };
    const curve = (x, y, w, bend, thick = 17) => {
      g.strokeStyle = ink;
      g.lineWidth = thick;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x - w / 2, y);
      g.quadraticCurveTo(x, y + bend * 2, x + w / 2, y);
      g.stroke();
    };
    const lids = { sleepy: 0.5, smug: 0.36, angry: 0.24 }[face] || 0;
    const wideOpen = face === 'shocked' || face === 'scared';
    if (funny) funnyFace(g, funny, { face, blink, open, oval, curve, ink });
    else for (const side of [-1, 1]) {
      const x = 256 + side * 92;
      const y = 214;
      if (blink) curve(x, y, 58, 10, 14);
      else {
        if (wideOpen) {
          oval(x, y, 108, 124, '#ffffff');
          oval(x, y + 4, 42, 54, ink);
        } else oval(x, y + (face === 'sad' ? 8 : 0), 52, 94, ink);
        oval(x + 8, y - (wideOpen ? 8 : 22), 17, 25, '#ffffff');
        if (lids) {
          g.clearRect(x - 40, y - 50, 80, 94 * lids + 4);
          curve(x, y - 46 + 94 * lids, 66, 0, 13);
        }
      }
      const tilt = { angry: 0.38, sad: -0.32, scared: -0.38, smug: side * 0.22 }[face] || 0;
      const lift = { shocked: -30, scared: -24, puffed: -10 }[face] || 0;
      g.save();
      g.translate(x, y - 80 + lift + (lids && !glasses ? 26 : 0) - (glasses ? 16 : 0));
      g.rotate(side * -tilt);
      curve(0, 0, 66, -5, 16);
      g.restore();
    }
    const y = 372;
    if (funny) { /* its mouth is already drawn */ } else if (open || face === 'shocked') {
      oval(256, y, open ? 124 : 74, open ? 104 : 88, '#4a1626');
      oval(256, y + (open ? 30 : 24), open ? 78 : 44, 30, '#e8697d');
    } else if (face === 'happy') {
      // A big open grin with a row of teeth.
      const mouth = new Path2D('M 158 330 Q 256 368 354 330 Q 340 448 256 448 Q 172 448 158 330 Z');
      g.fillStyle = '#4a1626';
      g.fill(mouth);
      g.save();
      g.clip(mouth);
      oval(256, 446, 120, 62, '#e8697d');
      g.fillStyle = '#ffffff';
      g.fill(new Path2D('M 150 320 L 362 320 L 350 366 Q 256 392 162 366 Z'));
      g.restore();
      g.strokeStyle = ink;
      g.lineWidth = 10;
      g.lineJoin = 'round';
      g.stroke(mouth);
    } else if (face === 'scared') {
      box(256, y, 148, 50, ink, 22);
      for (let i = 0; i < 4; i += 1) box(208 + i * 32, y, 24, 30, '#ffffff', 6);
    } else if (face === 'sad') curve(256, y + 14, 110, -22);
    else if (face === 'smug') curve(270, y - 4, 110, 16);
    else if (face === 'angry') curve(256, y + 6, 110, -10);
    else if (face === 'puffed') oval(256, y, 34, 28, ink);
    else curve(256, y - 6, 96, 9);
    if (face === 'puffed') {
      for (const side of [-1, 1]) box(256 + side * 182, 326, 108, 100, 'rgba(235,60,60,0.75)', 14);
    }
    if (moustache) {
      for (const side of [-1, 1]) {
        box(256 + side * 62, 322, 128, 44, moustache, 10);
        box(256 + side * 128, 304, 36, 48, moustache, 10);
      }
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const material = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
    faces.set(key, material);
    return material;
  }

  // Silly faces with uneven eyes. The tongue itself is a real block, see person().
  function funnyFace(g, kind, { face, blink, open, oval, curve, ink }) {
    const eye = (x, y, size, lookX, lookY, lid = 0) => {
      if (blink) return curve(x, y, size * 0.8, 12, 15);
      oval(x, y, size + 14, size + 22, ink);
      oval(x, y, size, size + 8, '#ffffff');
      const [px, py] = [x + lookX * size * 0.24, y + lookY * size * 0.24];
      oval(px, py, size * 0.4, size * 0.46, ink);
      oval(px + 5, py - 8, size * 0.13, size * 0.15, '#ffffff');
      if (lid) {
        g.save();
        g.beginPath();
        g.ellipse(x, y, size / 2 + 7, size / 2 + 11, 0, 0, Math.PI * 2);
        g.clip();
        g.clearRect(x - size, y - size, size * 2, size * lid + size * 0.42);
        g.restore();
        curve(x, y - size * 0.58 + size * lid, size + 6, 0, 14);
      }
    };
    const brow = (x, y, w, turn) => { g.save(); g.translate(x, y); g.rotate(turn); curve(0, 0, w, -9, 20); g.restore(); };
    const shape = (path, fill) => { g.fillStyle = fill; g.fill(new Path2D(path)); };
    if (kind === 'tongue') { // one huge eye, one squinting eye, lopsided grin
      eye(158, 196, 124, 0.5, 0.1);
      eye(348, 218, 84, -0.5, 0.2, 0.42);
      brow(150, 88, 100, -0.2);
      brow(354, 158, 86, 0.22);
      shape('M 130 332 Q 260 372 396 306 Q 398 420 284 432 Q 164 436 130 332 Z', '#4a1626');
      shape('M 134 334 Q 260 374 394 308 L 392 338 Q 270 400 146 360 Z', '#ffffff');
    } else if (kind === 'teeth') { // tiny black eyes close together, and two big front teeth in every mood
      const up = { shocked: -34, scared: -20 }[face] || 0;
      for (const side of [-1, 1]) {
        if (blink) curve(256 + side * 46, 218, 38, 6, 12);
        else oval(256 + side * 46, 214, 34, 42, ink);
        brow(256 + side * 62, 146 + up, 66, side * ({ scared: 0.5, sad: 0.5, angry: -0.45, shocked: 0.12 }[face] ?? (side < 0 ? 0.25 : 0.05)));
      }
      const wideOpen = open || face === 'shocked';
      let teeth = 352;
      if (wideOpen) {
        oval(256, 382, 128, 124, '#4a1626');
        oval(256, 420, 80, 34, '#e8697d');
        teeth = 322;
      } else if (face === 'scared' || face === 'sad') {
        curve(256, 356, 200, -14, 20);
        teeth = 346;
      } else curve(256, 340, 210, 26, 20);
      g.lineWidth = 9;
      for (const x of [212, 258]) { g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(x, teeth, 42, 66, 8); g.fill(); g.strokeStyle = ink; g.stroke(); }
    } else { // eyes that look in different directions and a wobbly mouth
      eye(156, 212, 104, -0.9, -0.9);
      eye(352, 188, 136, 0.9, 0.9);
      brow(146, 118, 84, 0.3);
      brow(362, 76, 100, 0.1);
      g.strokeStyle = ink;
      g.lineWidth = 21;
      g.lineCap = g.lineJoin = 'round';
      g.stroke(new Path2D('M 128 372 Q 160 330 194 366 Q 228 402 262 366 Q 296 330 328 366 Q 356 396 388 352'));
    }
  }

  // ---------- People: a small head on a broad body with thick, jointed arms and legs. Our own design. ----------
  const HIP = 1.16;
  const NECK = 2.36;
  const HEAD = 0.64; // the head, hair and hats are built large and then scaled down
  const SIZE = 0.98;
  function buildHair(head, look) {
    const m = paint(look.hairColour);
    const cap = () => {
      soft(head, [1.5, 0.62, 1.42], [0, 1.18, cubes ? -0.03 : -0.06], m, 0.3);
      soft(head, [1.48, 1.02, 0.5], [0, 0.9, -0.48], m, 0.24);
    };
    const sides = (h) => { for (const s of [-1, 1]) soft(head, [0.2, h, 0.72], [s * 0.67, 1.36 - h / 2, -0.2], m, 0.1); };
    // Tall hair would poke through a hat.
    if (['bun', 'mohican', 'messy'].includes(look.hair) && look.extras.some((x) => ['cap', 'chef-hat', 'crown'].includes(x))) look = { ...look, hair: 'short' };
    if (look.hair === 'none') return;
    if (look.hair === 'mohican') {
      for (let i = 0; i < 4; i += 1) block(head, [0.34, 0.62 - Math.abs(i - 1) * 0.1, 0.36], [0, 1.6, 0.5 - i * 0.37], m);
      return;
    }
    cap();
    if (look.hair === 'messy') {
      sides(0.66);
      // Chunky tufts swept to one side.
      const tuft = (size, at, [x, y, z]) => cut(head, size, at, m, 0.1).rotation.set(x, y, z);
      tuft([0.62, 0.5, 0.7], [-0.4, 1.46, 0.12], [0.1, 0.2, 0.42]);
      tuft([0.62, 0.62, 0.74], [0.04, 1.56, 0.02], [-0.05, -0.1, 0.26]);
      tuft([0.6, 0.56, 0.7], [0.46, 1.5, 0.06], [0.05, 0.2, -0.02]);
      tuft([0.7, 0.5, 0.6], [0.1, 1.42, -0.5], [-0.35, 0.1, 0.2]);
      tuft([0.58, 0.44, 0.34], [-0.42, 1.24, 0.56], [0.12, -0.12, 0.34]);
      tuft([0.6, 0.46, 0.36], [0.06, 1.27, 0.6], [0.12, 0, 0.3]);
      tuft([0.46, 0.4, 0.34], [0.5, 1.26, 0.54], [0.1, 0.15, 0.1]);
    } else if (look.hair === 'short') sides(0.4);
    else if (look.hair === 'curly') {
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2;
        const back = Math.sin(a) < 0.35;
        block(head, [0.42, 0.42, 0.42], [Math.cos(a) * 0.66, back ? 1.05 + (i % 2) * 0.3 : 1.46, Math.sin(a) * 0.62 - 0.06], m).rotation.set(i, i * 2, 0);
      }
      for (const x of [-0.36, 0, 0.36]) block(head, [0.44, 0.4, 0.5], [x, 1.68, -0.05], m).rotation.y = x * 3;
    } else if (look.hair === 'bob' || look.hair === 'fringe') {
      sides(look.hair === 'bob' ? 1.1 : 0.7);
      block(head, [1.42, 0.3, 0.18], [0, 1.24, 0.68], m);
    } else if (look.hair === 'plaits') {
      sides(0.5);
      block(head, [1.3, 0.2, 0.16], [0, 1.3, 0.67], m);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i += 1) block(head, [0.3 - i * 0.04, 0.32, 0.3 - i * 0.04], [s * 0.88, 0.72 - i * 0.32, -0.1], m);
    } else if (look.hair === 'bun') {
      sides(0.55);
      block(head, [0.66, 0.6, 0.66], [0, 1.82, -0.12], m);
    }
  }

  // The face is printed on, so it follows the rounded front of the head.
  const faceShape = new THREE.PlaneGeometry(1.24, 1.24, 24, 24);
  if (!cubes) {
    const at = faceShape.attributes.position;
    const drop = (v, half) => { const over = Math.max(0, Math.abs(v) - (half - 0.34)); return over; };
    for (let i = 0; i < at.count; i += 1) {
      const over = Math.hypot(drop(at.getX(i), 0.69), drop(at.getY(i) - 0.04, 0.67));
      at.setZ(i, 0.31 + Math.sqrt(Math.max(0, 0.34 ** 2 - Math.min(over, 0.335) ** 2)) + 0.004);
    }
    faceShape.computeVertexNormals();
  } else faceShape.translate(0, 0, 0.655);

  function person(parent, look, seed) {
    const root = group(parent);
    const body = group(root, 0, HIP, 0);
    const wide = look.wide ? 1.35 : 1;
    const top = look.top === 'stripes' ? paint(look.topColour, { stripes: '#f7f7f2' }) : paint(look.topColour);
    const skin = paint(look.skin);
    const knees = [];
    const legs = [-1, 1].map((s) => {
      const leg = group(root, s * 0.32 * wide, HIP, 0);
      const w = 0.6 * wide;
      const cloth = look.top === 'stripes' ? top : look.legs;
      cut(leg, [w, 0.68, 0.64], [0, -0.26, 0], cloth);
      const knee = group(leg, 0, -0.56, 0);
      cut(knee, [w, 0.42, 0.63], [0, -0.17, 0], cloth);
      cut(knee, [w + 0.03, 0.24, 0.74], [0, -0.48, 0.05], '#f2f0ea', 0.05);
      knees.push(knee);
      return leg;
    });
    const under = look.top === 'dungarees' ? paint('#f4efe2') : top;
    const deep = 0.7 * (look.wide ? 1.3 : 1);
    const front = deep / 2;
    cut(body, [1.3 * wide, 1.2, deep], [0, 0.6, 0], under);
    if (look.top === 'dungarees') {
      cut(body, [1.33 * wide, 0.5, deep + 0.03], [0, 0.25, 0], look.topColour);
      block(body, [0.84, 0.5, 0.06], [0, 0.7, front + 0.01], look.topColour, 0.02);
      for (const s of [-1, 1]) {
        block(body, [0.16, 0.36, deep + 0.06], [s * 0.36, 1.05, 0], look.topColour, 0.03);
        block(body, [0.12, 0.12, 0.05], [s * 0.36, 0.88, front + 0.05], '#ffd34d', 0.02);
      }
    } else if (look.top === 'hoodie') {
      cut(body, [0.98, 0.26, 0.42], [0, 1.24, -front + 0.12], top, 0.09); // the hood, folded down behind the neck
      cut(body, [0.82, 0.36, 0.09], [0, 0.36, front + 0.01], top, 0.04);
      for (const s of [-1, 1]) block(body, [0.05, 0.3, 0.05], [s * 0.17, 0.96, front + 0.01], '#ffffff', 0.02);
    } else if (look.top === 'coat') {
      block(body, [0.05, 1.1, 0.04], [0, 0.6, front + 0.005], '#26202b', 0);
      for (const y of [0.32, 0.6, 0.88]) block(body, [0.13, 0.13, 0.06], [0.17, y, front + 0.02], '#ffd34d', 0.03);
      cut(body, [0.86 * wide, 0.14, deep + 0.05], [0, 1.18, 0], '#f7f7f2', 0.04);
    }
    // Thick arms that bend at the elbow, ending in one solid block for a hand.
    const elbows = [];
    const arms = [-1, 1].map((s) => {
      const arm = group(body, s * (0.65 * wide + 0.27), 0.94, 0);
      cut(arm, [0.52, 0.74, 0.6], [0, -0.12, 0], under);
      const elbow = group(arm, 0, -0.42, 0);
      cut(elbow, [0.51, 0.4, 0.59], [0, -0.08, 0], under);
      cut(elbow, [0.52, 0.34, 0.6], [0, -0.42, 0], skin);
      elbows.push(elbow);
      return arm;
    });
    const neck = group(body, 0, NECK - HIP, 0);
    const head = group(neck);
    head.scale.setScalar(HEAD);
    soft(head, [1.38, 1.34, 1.3], [0, 0.66, 0], skin, 0.34);
    const face = new THREE.Mesh(faceShape, faceMaterial('calm'));
    face.position.set(0, 0.62, 0);
    face.receiveShadow = true;
    head.add(face);
    buildHair(head, look);
    let tongue = null;
    if (look.silly) {
      for (const s of [-1, 1]) soft(head, [0.2, 0.36, 0.3], [s * 0.72, 0.62, 0], skin, 0.09); // little ears
      const at = { tongue: [0.1, 0.27, 0.665], wobbly: [0.17, 0.3, 0.665] }[look.silly];
      if (at) {
        tongue = group(head, ...at);
        tongue.rotation.set(-0.28, 0, look.silly === 'tongue' ? 0.2 : -0.12);
        const long = look.silly === 'tongue' ? 0.5 : 0.36;
        soft(tongue, [0.32, long, 0.13], [0, -long / 2 + 0.05, 0], paint('#f0617c'), 0.06);
        block(tongue, [0.025, long * 0.7, 0.02], [0, -long / 2 + 0.07, 0.066], '#c23f5c', 0);
      }
    }
    const has = (x) => look.extras.includes(x);
    if (has('glasses')) {
      const m = paint('#1c7a4b');
      for (const s of [-1, 1]) {
        const lens = group(head, s * 0.235, 0.74, 0.68);
        lens.rotation.y = s * 0.12;
        for (const [w, h, x, y] of [[0.4, 0.05, 0, 0.18], [0.4, 0.05, 0, -0.18], [0.05, 0.4, -0.18, 0], [0.05, 0.4, 0.18, 0]]) block(lens, [w, h, 0.05], [x, y, 0], m, 0.02);
        const arm = block(head, [0.04, 0.05, 0.62], [s * 0.57, 0.78, 0.38], m, 0.015);
        arm.rotation.y = s * -0.42;
      }
      block(head, [0.12, 0.05, 0.05], [0, 0.77, 0.7], m, 0.02);
    }
    if (has('bowtie')) {
      for (const s of [-1, 1]) block(body, [0.26, 0.26, 0.12], [s * 0.17, 1.03, front + 0.05], '#1fae5a').rotation.z = s * 0.25;
      block(body, [0.13, 0.15, 0.16], [0, 1.03, front + 0.06], '#168246');
    }
    if (has('tiny-hat')) {
      const hat = group(head, 0.1, look.hair === 'none' ? 1.38 : 1.58, 0);
      block(hat, [0.72, 0.09, 0.66], [0, 0.02, 0], '#7a3fc4');
      block(hat, [0.46, 0.4, 0.42], [0, 0.24, 0], '#7a3fc4');
      block(hat, [0.48, 0.09, 0.44], [0, 0.12, 0], '#ffd34d');
    }
    if (has('headband')) block(head, [1.46, 0.2, 1.36], [0, 1.18, 0], '#e8413c');
    if (has('whistle')) {
      block(body, [0.5, 0.06, 0.06], [0, 1.12, front + 0.02], '#e8413c');
      block(body, [0.34, 0.24, 0.2], [0, 0.7, front + 0.1], '#ffd34d');
      block(body, [0.05, 0.3, 0.05], [0, 0.94, front + 0.03], '#e8413c');
    }
    if (has('chef-hat')) {
      block(head, [1.3, 0.36, 1.24], [0, 1.5, 0], '#ffffff');
      block(head, [1.6, 0.62, 1.5], [0, 1.95, 0], '#ffffff');
    }
    if (has('cap')) {
      block(head, [1.46, 0.42, 1.4], [0, 1.46, 0], '#e8413c');
      block(head, [1.1, 0.1, 0.6], [0, 1.32, 0.86], '#e8413c');
    }
    if (has('crown')) {
      block(head, [1.2, 0.24, 1.14], [0, 1.52, 0], '#ffd34d');
      for (const x of [-0.45, 0, 0.45]) block(head, [0.24, 0.34, 0.24], [x, 1.76, 0.44], '#ffd34d');
    }
    root.scale.setScalar(SIZE * (look.grown ? 1.22 : 1));
    return { root, body, legs, arms, knees, elbows, head: neck, face, tongue, look, seed, moustache: has('moustache') ? look.hairColour : null };
  }

  // Someone different every time, for crowds.
  function stranger(n) {
    const from = (list, k) => list[Math.floor(random(n * 7.3 + k) * list.length)];
    return {
      skin: from(['#f3c9a2', '#d99a6c', '#a86b43', '#75462c', '#ffdcb8'], 1),
      hair: from(['short', 'curly', 'bob', 'plaits', 'mohican', 'fringe', 'bun', 'messy'], 2),
      hairColour: from(['#2b211d', '#5b3a24', '#e6b84f', '#c4502e', '#8a5fd0', '#1f1a26'], 3),
      top: from(['plain', 'stripes', 'hoodie', 'dungarees', 'plain'], 4),
      topColour: from(['#e8413c', '#2f8fe0', '#28b07a', '#ff8a3c', '#e35aa0', '#f4c52e', '#6b5bd6'], 5),
      legs: from(['#34406b', '#6b4a35', '#2f6b5c', '#54505e'], 6),
      grown: false, wide: false, extras: random(n * 3.1) > 0.8 ? ['cap'] : [],
    };
  }

  // ---------- Movement ----------
  function act(p, action, face, t, extra = {}) {
    const { root, body, legs, arms, knees, elbows, head, seed } = p;
    const [L, R] = arms;
    const phase = seed * 1.7;
    const w = (speed, offset = 0) => wave(t, speed, phase + offset);
    root.rotation.x = root.rotation.z = 0;
    body.rotation.set(0, 0, 0);
    body.position.y = HIP + w(3) * 0.012;
    body.scale.set(1, 1, 1);
    head.rotation.set(0, w(1.3) * 0.05, w(1.1) * 0.02);
    head.scale.set(1, 1, 1);
    legs.forEach((l) => l.rotation.set(0, 0, 0));
    knees.forEach((k) => k.rotation.set(0, 0, 0));
    elbows.forEach((e) => e.rotation.set(-0.22, 0, 0));
    L.rotation.set(0, 0, -0.08);
    R.rotation.set(0, 0, 0.08);
    let up = 0;
    let forward = 0;
    let open = false;
    const step = (speed, size) => {
      const s = w(speed);
      legs[0].rotation.x = s * size;
      legs[1].rotation.x = -s * size;
      L.rotation.x = -s * size;
      R.rotation.x = s * size;
      // The back leg folds, the front one stays a little bent, and the arms pump.
      knees.forEach((k, i) => { const back = i ? -s : s; k.rotation.x = size * (0.25 + 1.1 * Math.max(0, back)); });
      elbows.forEach((e) => { e.rotation.x = -0.35 - size * 0.9; });
      up = Math.abs(w(speed)) * size * 0.14;
    };
    switch (action) {
      case 'walk': step(8, 0.6); forward = t * 0.5; break;
      case 'run': step(15, 1.1); forward = t * 1.4; body.rotation.x = 0.16; break;
      case 'tiptoe': {
        step(4, 0.42);
        up += 0.12;
        L.rotation.set(-0.5, 0, -0.9);
        R.rotation.set(-0.5, 0, 0.9);
        body.rotation.z = w(4) * 0.06;
        forward = t * 0.16;
        break;
      }
      case 'jump': up = Math.abs(w(6)) * 0.8; L.rotation.z = -2.5; R.rotation.z = 2.5; break;
      case 'cheer': up = Math.abs(w(9)) * 0.3; L.rotation.z = -2.7 + w(12) * 0.2; R.rotation.z = 2.7 + w(12) * 0.2; break;
      case 'dance':
        body.rotation.z = w(7) * 0.16;
        body.rotation.y = w(3.5) * 0.4;
        up = Math.abs(w(7)) * 0.18;
        L.rotation.set(0, 0, -1.6 + w(7) * 0.9);
        R.rotation.set(0, 0, 1.6 + w(7) * 0.9);
        break;
      case 'wave': R.rotation.z = 2.8 + w(10) * 0.22; head.rotation.z = 0.08; break;
      case 'point': R.rotation.x = -1.5 * spring(t * 1.6); R.rotation.z = extra.pointAt ?? 0.1; L.rotation.z = -0.35; head.rotation.y = -(extra.pointAt ?? 0) * 0.5; break;
      case 'panic':
        L.rotation.set(-0.15, 0, -2.75 + w(26) * 0.2);
        R.rotation.set(-0.15, 0, 2.75 + w(23) * 0.2);
        head.rotation.y = w(15) * 0.32;
        step(20, 0.35);
        L.rotation.x = R.rotation.x = -0.2;
        break;
      case 'cry': L.rotation.set(-2.2, 0, 0.45); R.rotation.set(-2.2, 0, -0.45); head.rotation.x = 0.28; body.position.y += w(17) * 0.02; break;
      case 'shout': open = w(13) > -0.55; L.rotation.z = -2.2 + w(8) * 0.35; R.rotation.z = 2.2 + w(8, 1) * 0.35; body.rotation.x = 0.1; break;
      case 'whisper': open = w(9) > 0.2; R.rotation.set(-2.25, 0, -0.35); body.rotation.x = 0.3; body.rotation.y = -0.25; break;
      case 'salute': R.rotation.set(-1.0, 0, 2.45 * spring(t * 2) - 0.1); up = 0.16 * Math.max(0, 1 - Math.abs(t - 0.15) * 7); break;
      case 'throw': {
        const wind = smooth(t / 0.35);
        const go = smooth((t - 0.4) / 0.16);
        L.rotation.x = R.rotation.x = (-2.0 * wind - 0.9 * go) * (1 - 0.75 * smooth((t - 0.75) / 0.4));
        body.rotation.x = -0.12 * wind + 0.2 * go;
        up = Math.max(0, Math.sin(clamp((t - 0.35) / 0.6) * Math.PI)) * 0.7;
        break;
      }
      case 'fall': root.rotation.x = -1.5 * smooth((t - 0.2) / 0.35); up = 0.35 * smooth((t - 0.2) / 0.35); L.rotation.z = -1.4; R.rotation.z = 1.4; break;
      case 'sit': up = -0.56; legs.forEach((l) => { l.rotation.x = -1.5; }); knees.forEach((k) => { k.rotation.x = 1.45; }); L.rotation.x = R.rotation.x = -0.4; break;
      case 'sleep': head.rotation.x = 0.4 + w(2) * 0.05; body.rotation.x = 0.1; break;
      case 'shrug': { const s = Math.max(0, w(4)); L.rotation.set(-0.5, 0, -0.75 - s * 0.35); R.rotation.set(-0.5, 0, 0.75 + s * 0.35); head.rotation.z = 0.18; body.position.y += s * 0.05; break; }
      case 'look': head.rotation.x = -0.3 * smooth(t / 0.5); head.rotation.y = 0; break;
      case 'breathe-in': {
        const s = smooth(t / 1.4);
        body.scale.set(1 + s * 0.38, 1 + s * 0.12, 1 + s * 0.7);
        head.scale.set(1 / (1 + s * 0.38), 1 / (1 + s * 0.12), 1 / (1 + s * 0.7));
        head.rotation.x = -0.28 * s;
        L.rotation.z = -0.2 - s * 0.7;
        R.rotation.z = 0.2 + s * 0.7;
        open = t < 1.3;
        break;
      }
      case 'breathe-out': {
        const s = smooth(t / 0.16) * (1 - smooth((t - 0.5) / 0.3));
        head.rotation.x = 0.2 * s;
        body.rotation.x = 0.22 * s;
        L.rotation.x = R.rotation.x = 0.5 * s;
        open = s > 0.35;
        break;
      }
      case 'offer': // down on one knee, sweetly holding something out
        up = -0.52;
        legs[0].rotation.x = -1.5;
        knees[0].rotation.x = 1.5;
        legs[1].rotation.x = 0.15;
        knees[1].rotation.x = 1.4;
        L.rotation.set(-1.15, 0, 0.12);
        R.rotation.set(-1.15, 0, -0.12);
        body.rotation.x = 0.12;
        head.rotation.z = 0.16 + w(2.4) * 0.05;
        break;
      case 'pant': { // bent over, hands on knees, out of breath
        const breath = Math.max(0, w(15));
        body.rotation.x = 0.62 + breath * 0.1;
        head.rotation.x = -0.5 - breath * 0.12;
        L.rotation.set(-0.95, 0, -0.1);
        R.rotation.set(-0.95, 0, 0.1);
        knees.forEach((k) => { k.rotation.x = 0.25; });
        body.scale.setScalar(1 + breath * 0.04);
        open = breath > 0.25;
        break;
      }
      case 'six-seven': { // both palms up, one goes up when the other goes down
        const s = w(9, -phase);
        L.rotation.set(-0.5 - s * 0.5, 0, -0.18);
        R.rotation.set(-0.5 + s * 0.5, 0, 0.18);
        elbows.forEach((e) => { e.rotation.x = -1.15; });
        head.rotation.z = s * 0.12;
        break;
      }
      case 'hold-breath': root.position.x += w(38) * 0.012; L.rotation.z = -0.3; R.rotation.z = 0.3; body.scale.set(1.08, 1.02, 1.12); break;
      default: break;
    }
    if (action === 'pop') {
      const s = t - extra.popAt;
      root.visible = s > 0;
      root.scale.setScalar((p.look.grown ? 1.22 : 1) * Math.max(0.01, spring(s * 1.5)));
      up = Math.max(0, 0.9 * (1 - (s / 0.45) ** 2)) * (s < 0.45 ? 1 : 0) + Math.max(0, Math.sin(clamp((s - 0.45) / 0.3) * Math.PI)) * 0.3;
      L.rotation.z = -2.2 + smooth((s - 0.5) / 0.4) * 1.9;
      R.rotation.z = 2.2 - smooth((s - 0.5) / 0.4) * 1.9;
      root.rotation.y += (1 - smooth(s / 0.5)) * 5;
    }
    const blink = blinking && action !== 'breathe-out' && !['shocked', 'scared'].includes(face) && (t + random(seed) * 2.4) % 2.6 < 0.11;
    // A silly face gives way when someone is scared, sad or out of breath, except the one that has every mood.
    const silly = p.look.silly && (p.look.silly === 'teeth' || (!open && ['happy', 'calm', 'smug', 'sleepy'].includes(face))) ? p.look.silly : null;
    if (p.tongue) {
      p.tongue.visible = !!silly;
      p.tongue.rotation.x = -0.28 + w(9) * 0.12;
    }
    p.face.material = faceMaterial(face, { blink, open, moustache: p.moustache, glasses: p.look.extras.includes('glasses'), funny: silly });
    return { up, forward };
  }

  // ---------- Things ----------
  const things = {
    ball(g) {
      const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, cubes ? 0 : 3), paint('#ee7a2b'));
      ball.castShadow = true;
      g.add(ball);
      for (const r of [[0, 0, 0], [Math.PI / 2, 0, 0], [0, Math.PI / 2, 0]]) {
        const line = new THREE.Mesh(new THREE.TorusGeometry(0.402, 0.014, 6, 40), paint('#3a2320'));
        line.rotation.set(...r);
        g.add(line);
      }
    },
    pineapple(g) {
      block(g, [0.44, 0.6, 0.44], [0, 0, 0], '#f0b429');
      for (let i = 0; i < 4; i += 1) block(g, [0.13, 0.42, 0.13], [Math.cos(i * 1.57) * 0.1, 0.46, Math.sin(i * 1.57) * 0.1], '#2f9e4f').rotation.set(Math.sin(i * 1.57) * 0.4, 0, -Math.cos(i * 1.57) * 0.4);
    },
    pizza(g) {
      block(g, [0.95, 0.1, 0.95], [0, 0, 0], '#e2a04a');
      block(g, [0.8, 0.06, 0.8], [0, 0.06, 0], '#ffd45e');
      for (const [x, z] of [[-0.2, 0.2], [0.22, 0.1], [0, -0.22]]) block(g, [0.18, 0.05, 0.18], [x, 0.1, z], '#d8392f');
    },
    umbrella(g) {
      block(g, [0.07, 1.7, 0.07], [0, 0.7, 0], '#5b3a24');
      [2, 1.4, 0.7].forEach((w, i) => block(g, [w, 0.16, w], [0, 1.5 + i * 0.16, 0], i % 2 ? '#ffffff' : '#e8413c'));
    },
    book(g) { block(g, [0.6, 0.76, 0.16], [0, 0, 0], '#2f8fe0'); block(g, [0.52, 0.7, 0.18], [0.03, 0, 0], '#ffffff'); },
    phone(g) { block(g, [0.32, 0.56, 0.08], [0, 0, 0], '#26202b'); block(g, [0.26, 0.44, 0.09], [0, 0, 0], paint('#7fd4ff', { glow: true })); },
    cake(g) { block(g, [0.8, 0.36, 0.8], [0, 0, 0], '#f7a8c4'); block(g, [0.84, 0.12, 0.84], [0, 0.22, 0], '#ffffff'); block(g, [0.08, 0.3, 0.08], [0, 0.42, 0], '#ffd34d'); },
    sandwich(g) { block(g, [0.8, 0.14, 0.6], [0, 0.14, 0], '#e2a04a'); block(g, [0.86, 0.08, 0.66], [0, 0.03, 0], '#4fb04a'); block(g, [0.8, 0.14, 0.6], [0, -0.1, 0], '#e2a04a'); },
    minivan(g) {
      const paintwork = paint('#f4c52e');
      block(g, [2.9, 1.2, 4.4], [0, 1.15, 0], paintwork);
      block(g, [2.7, 0.24, 3.4], [0, 2.95, -0.4], paintwork);
      for (const [x, z] of [[-1.25, 1.2], [1.25, 1.2], [-1.25, -2], [1.25, -2]]) block(g, [0.16, 1.3, 0.16], [x, 2.3, z], paintwork);
      for (const s of [-1, 1]) for (const z of [1.4, -1.4]) block(g, [0.44, 0.96, 0.96], [s * 1.36, 0.48, z], '#2b2833', 0.14);
      for (const s of [-1, 1]) block(g, [0.5, 0.34, 0.1], [s * 0.98, 1.3, 2.22], paint('#fffbe0', { glow: true }));
      block(g, [1.2, 0.24, 0.1], [0, 1.0, 2.22], '#54505e');
      block(g, [3, 0.28, 0.3], [0, 0.62, 2.2], '#dcdce2');
    },
    snail(g) {
      block(g, [0.44, 0.2, 1.1], [0, 0.1, 0], '#d9b48a');
      block(g, [0.4, 0.62, 0.62], [0, 0.48, -0.12], '#c25a8c');
      block(g, [0.42, 0.34, 0.34], [0, 0.48, -0.12], '#e58ab4');
      for (const s of [-1, 1]) { block(g, [0.06, 0.4, 0.06], [s * 0.12, 0.36, 0.46], '#d9b48a'); block(g, [0.14, 0.14, 0.14], [s * 0.12, 0.6, 0.46], '#26202b'); }
    },
    goose(g) {
      block(g, [0.8, 0.7, 1.2], [0, 0.85, 0], '#ffffff');
      block(g, [0.3, 1, 0.3], [0, 1.5, 0.5], '#ffffff');
      block(g, [0.44, 0.42, 0.5], [0, 2.1, 0.56], '#ffffff');
      block(g, [0.26, 0.14, 0.34], [0, 2.04, 0.94], '#ff8a3c');
      for (const s of [-1, 1]) { block(g, [0.06, 0.1, 0.1], [s * 0.23, 2.18, 0.64], '#26202b'); block(g, [0.1, 0.5, 0.1], [s * 0.2, 0.28, 0], '#ff8a3c'); block(g, [0.3, 0.08, 0.4], [s * 0.2, 0.05, 0.1], '#ff8a3c'); }
    },
    pigeon(g) {
      block(g, [0.5, 0.46, 0.8], [0, 0.46, 0], '#8b93a7');
      block(g, [0.36, 0.4, 0.36], [0, 0.88, 0.32], '#6b7590');
      block(g, [0.12, 0.1, 0.18], [0, 0.86, 0.58], '#ff8a3c');
      for (const s of [-1, 1]) { block(g, [0.04, 0.09, 0.09], [s * 0.19, 0.95, 0.4], '#ffffff'); block(g, [0.07, 0.26, 0.07], [s * 0.13, 0.13, 0], '#ff8a3c'); }
    },
    dog(g) { animal(g, '#b5773f', '#7b4a28', 0.36); },
    cat(g) { animal(g, '#54505e', '#ffffff', 0.18); },
    bin(g) { block(g, [1.2, 1.5, 1.2], [0, 0.75, 0], '#3f8f6a'); block(g, [1.34, 0.2, 1.34], [0, 1.56, 0], '#2f6b50'); },
    chair(g) {
      block(g, [0.9, 0.12, 0.9], [0, 0.8, 0], '#ff8a3c');
      block(g, [0.9, 1, 0.12], [0, 1.35, -0.4], '#ff8a3c');
      for (const x of [-0.36, 0.36]) for (const z of [-0.36, 0.36]) block(g, [0.1, 0.8, 0.1], [x, 0.4, z], '#8a8f9c');
    },
    'blanket-ball'(g) {
      // A basketball tucked up in its own little bed.
      block(g, [2.1, 0.5, 2.7], [0, 0.3, 0], '#8a5a34');
      block(g, [2.1, 1.5, 0.2], [0, 0.85, -1.35], '#8a5a34');
      block(g, [1.9, 0.3, 2.5], [0, 0.65, 0], '#ffffff');
      block(g, [1.5, 0.34, 0.8], [0, 0.9, -0.8], '#8fd3f2');
      const ball = group(g, 0, 1.4, -0.45);
      ball.scale.setScalar(1.5);
      ball.rotation.set(0.4, 0.3, 0);
      things.ball(ball);
      const blanket = paint('#e35aa0', { stripes: '#ffffff' });
      block(g, [2.2, 0.16, 1.6], [0, 0.95, 0.65], blanket);
      for (const s of [-1, 1]) block(g, [0.12, 0.6, 1.6], [s * 1.08, 0.65, 0.65], blanket);
      block(g, [2.2, 0.6, 0.12], [0, 0.65, 1.42], blanket);
      block(g, [1.2, 0.6, 0.6], [0, 1.1, 0.15], blanket);
    },
    olive(g) { block(g, [0.34, 0.34, 0.34], [0, 0, 0], '#5d8f2f', 0.12); block(g, [0.12, 0.12, 0.05], [0, 0.02, 0.17], '#d8392f'); },
    cloud(g) { block(g, [2.4, 0.8, 1], [0, 0, 0], '#ffffff'); block(g, [1.2, 0.7, 1], [0.2, 0.6, 0], '#ffffff'); },
    sofa(g) { block(g, [3.4, 0.7, 1.4], [0, 0.45, 0], '#6b5bd6'); block(g, [3.4, 1.2, 0.4], [0, 1.2, -0.6], '#6b5bd6'); for (const s of [-1, 1]) block(g, [0.4, 1, 1.4], [s * 1.7, 0.7, 0], '#5848bd'); },
    bell(g) { block(g, [1, 0.8, 1], [0, 3.6, 0], '#ffd34d'); block(g, [1.3, 0.2, 1.3], [0, 3.15, 0], '#ffd34d'); block(g, [0.3, 0.3, 0.3], [0, 2.95, 0], '#8a5a34'); },
    rabbit(g) {
      const [coat, inner] = ['#cdbfae', '#f0a9b4'];
      block(g, [0.9, 0.8, 1.05], [0, 0.45, -0.1], coat);
      block(g, [0.34, 0.34, 0.3], [0, 0.5, -0.72], '#ffffff');
      for (const s of [-1, 1]) block(g, [0.28, 0.2, 0.5], [s * 0.26, 0.1, 0.5], '#ffffff');
      const head = group(g, 0, 1.16, 0.3);
      block(head, [0.86, 0.76, 0.74], [0, 0, 0], coat);
      const jaw = block(head, [0.46, 0.26, 0.2], [0, -0.2, 0.38], '#ffffff');
      const teeth = block(head, [0.17, 0.16, 0.06], [0, -0.34, 0.47], '#ffffff', 0.02);
      block(head, [0.14, 0.09, 0.08], [0, -0.05, 0.49], inner);
      for (const s of [-1, 1]) {
        block(head, [0.15, 0.17, 0.05], [s * 0.26, 0.1, 0.37], '#1d1920', 0.02);
        block(head, [0.24, 0.11, 0.1], [s * 0.26, 0.2, 0.37], coat, 0.02); // heavy eyelids: nothing impresses him
        const ear = group(head, s * 0.22, 0.36, -0.08);
        ear.rotation.z = s * -0.1;
        block(ear, [0.24, 0.95, 0.16], [0, 0.42, 0], coat);
        block(ear, [0.12, 0.7, 0.05], [0, 0.42, 0.08], inner, 0.02);
      }
      // He chews, slowly, whatever happens.
      g.userData.live = (t) => {
        const chew = Math.sin(t * 11);
        jaw.position.set(chew * 0.035, -0.2 - Math.abs(chew) * 0.04, 0.38);
        teeth.position.set(chew * 0.035, -0.34 - Math.abs(chew) * 0.05, 0.47);
      };
    },
    cabbage(g) {
      block(g, [0.5, 0.46, 0.5], [0, 0, 0], '#8fd06a', 0.14);
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        const leaf = block(g, [0.46, 0.4, 0.1], [Math.sin(a) * 0.29, -0.04, Math.cos(a) * 0.29], i % 2 ? '#5fb04c' : '#74c05a', 0.04);
        leaf.rotation.set(0.28, a, 0, 'YXZ');
      }
    },
    'big-cake'(g) {
      return [[2.6, 1.1], [1.9, 0.95], [1.2, 0.85]].map(([w, h], i) => {
        const layer = group(g, 0, [0, 1.1, 2.05][i], 0);
        block(layer, [w, h, w], [0, h / 2, 0], i % 2 ? '#f7a8c4' : '#fff3df');
        block(layer, [w + 0.12, 0.2, w + 0.12], [0, h - 0.06, 0], '#ffffff');
        for (let n = 0; n < 5; n += 1) block(layer, [0.2, 0.3, 0.12], [(n - 2) * (w / 5), h - 0.28, w / 2 + 0.04], i % 2 ? '#ffffff' : '#f7a8c4');
        if (i === 2) block(layer, [0.24, 0.24, 0.24], [0, h + 0.14, 0], '#e8413c');
        return layer;
      });
    },
    smoke() {},
  };
  function animal(g, coat, other, ear) {
    block(g, [0.7, 0.64, 1.2], [0, 0.72, 0], coat);
    const head = group(g, 0, 1.24, 0.66);
    block(head, [0.76, 0.7, 0.66], [0, 0, 0], coat);
    block(head, [0.4, 0.28, 0.28], [0, -0.14, 0.42], other);
    block(head, [0.14, 0.1, 0.08], [0, -0.04, 0.57], '#26202b');
    for (const s of [-1, 1]) {
      block(head, [0.13, 0.17, 0.05], [s * 0.21, 0.12, 0.34], '#26202b');
      block(head, [0.2, ear * 1.3, 0.16], [s * 0.32, 0.44, 0], other);
      for (const z of [-0.42, 0.42]) block(g, [0.2, 0.44, 0.2], [s * 0.22, 0.22, z], coat);
    }
    block(g, [0.14, 0.5, 0.14], [0, 1.16, -0.62], other).rotation.x = -0.5;
  }

  // ---------- Places ----------
  function house(parent, x, z, wall, roof, tall, turn = 0) {
    const g = group(parent, x, 0, z);
    g.rotation.y = turn;
    block(g, [4.2, tall, 3.6], [0, tall / 2, 0], wall);
    [4.7, 3.5, 2.2].forEach((w, i) => block(g, [w, 0.6, 3.9], [0, tall + 0.28 + i * 0.58, 0], roof));
    block(g, [0.7, 1.4, 0.7], [1, tall + 1.8, 0], '#c9c4d0');
    block(g, [1.1, 1.9, 0.16], [0, 0.95, 1.82], '#ffffff');
    block(g, [0.86, 1.7, 0.2], [0, 0.9, 1.84], roof);
    block(g, [0.12, 0.12, 0.1], [0.28, 0.9, 1.98], '#ffd34d');
    for (let y = 2.9; y < tall - 0.4; y += 1.9) {
      for (const s of [-1, 1]) {
        block(g, [1.16, 1.16, 0.16], [s * 1.15, y, 1.82], '#ffffff');
        block(g, [0.9, 0.9, 0.2], [s * 1.15, y, 1.83], '#8fd3f2');
        block(g, [0.09, 0.9, 0.24], [s * 1.15, y, 1.83], '#ffffff');
      }
    }
  }
  function tree(parent, x, z, s = 1) {
    const g = group(parent, x, 0, z);
    g.scale.setScalar(s);
    block(g, [0.6, 1.8, 0.6], [0, 0.9, 0], '#8a5a34');
    block(g, [2.3, 1.5, 2.3], [0, 2.4, 0], '#36a853');
    block(g, [1.5, 1.2, 1.5], [0, 3.6, 0], '#4cc168');
  }
  function outside(g, { hills = true } = {}) {
    block(g, [160, 1, 160], [0, -0.52, -40], '#5cc25a', 0);
    if (hills) for (const [x, z, w, n] of [[-13, -44, 20, 4], [12, -50, 24, 5], [0, -62, 26, 6]]) for (let i = 0; i < n; i += 1) block(g, [w - i * 4, 2, 9 - i], [x, 1 + i * 2, z], i % 2 ? '#52b552' : '#47a84c');
    for (const [x, y, z, s] of [[-7, 19, -40, 1.7], [6, 23, -46, 2], [1, 15, -52, 1.4]]) {
      const c = group(g, x, y, z);
      c.scale.setScalar(s);
      things.cloud(c);
    }
  }
  function tower(g, x, z) {
    for (const a of [-1, 1]) for (const b of [-1, 1]) block(g, [0.3, 7, 0.3], [x + a * 1.2, 3.5, z + b * 1.2], '#168f8b');
    block(g, [3.8, 3, 3.8], [x, 8.4, z], '#1fb5ae');
    block(g, [4.2, 0.4, 4.2], [x, 10.1, z], '#168f8b');
    block(g, [2.4, 0.7, 2.4], [x, 10.6, z], '#168f8b');
  }
  function road(g) {
    block(g, [7, 0.1, 60], [0, 0, -20], '#6d7282', 0);
    for (const s of [-1, 1]) block(g, [1.6, 0.24, 60], [s * 4.2, 0.06, -20], '#d6d3dc', 0.03);
    for (let z = 6; z > -46; z -= 3.4) block(g, [0.3, 0.04, 1.6], [0, 0.06, z], '#ffffff', 0);
  }
  function indoors(g, { wall, lower, floor, plank = false, deep = 9, wide = 12, high = 9 }) {
    block(g, [wide, 0.4, deep + 14], [0, -0.2, 2], floor, 0);
    if (plank) for (let x = -wide / 2 + 0.6; x < wide / 2; x += 1.2) block(g, [0.03, 0.02, deep + 14], [x, 0.01, 2], '#b97b3f', 0);
    block(g, [wide, high, 0.4], [0, high / 2, -deep], wall, 0);
    block(g, [wide, 1.7, 0.5], [0, 0.85, -deep], lower, 0);
    for (const s of [-1, 1]) {
      block(g, [0.4, high, deep + 14], [(s * wide) / 2, high / 2, 2], wall, 0);
      block(g, [0.5, 1.7, deep + 14], [(s * wide) / 2, 0.85, 2], lower, 0);
    }
  }
  const HOOP = { x: 0, y: 5.1, z: -4.5 };
  const sets = {
    street(g) {
      outside(g);
      road(g);
      [[-8, -5, '#ff7d6b', '#c23b45', 5.6], [8.1, -7, '#ffd34d', '#e3752b', 6.6], [-8.2, -14, '#4fc3c7', '#24788f', 7.4], [8, -17, '#b78cf0', '#6b45b8', 5.6], [-8, -24, '#ffd34d', '#c23b45', 6], [8.2, -28, '#ff7d6b', '#24788f', 7]]
        .forEach(([x, z, a, b, h]) => house(g, x, z, a, b, h, x < 0 ? 0.75 : -0.75));
      tree(g, -4.9, -1.5, 0.75);
      tree(g, 5, -2.8, 0.85);
      tree(g, -5, -10, 0.9);
      tree(g, 5, -12, 0.9);
      tower(g, 2.6, -37);
    },
    square(g) {
      outside(g);
      block(g, [30, 0.16, 26], [0, 0, -4], '#e6dccb', 0);
      for (let x = -12; x <= 12; x += 2) block(g, [0.05, 0.02, 26], [x, 0.09, -4], '#c9bca6', 0);
      for (let z = 8; z > -16; z -= 2) block(g, [30, 0.02, 0.05], [0, 0.09, z], '#c9bca6', 0);
      const hall = group(g, 0, 0, -11);
      block(hall, [10, 10, 5], [0, 5, 0], '#ffe9c9');
      [11, 8, 5].forEach((w, i) => block(hall, [w, 1, 5.6], [0, 10.4 + i, 0], '#7a3fc4'));
      block(hall, [2, 3, 0.3], [0, 1.5, 2.5], '#7a3fc4');
      for (const x of [-3.4, 3.4]) for (const y of [2.4, 7]) { block(hall, [1.7, 2.1, 0.2], [x, y, 2.5], '#ffffff'); block(hall, [1.4, 1.8, 0.26], [x, y, 2.5], '#8fd3f2'); }
      block(hall, [1.8, 2.8, 0.2], [0, 6.6, 2.5], '#5a2d94');
      block(hall, [4.4, 0.4, 2.2], [0, 4.9, 3.4], '#ffffff');
      for (let x = -2; x <= 2; x += 0.5) block(hall, [0.16, 0.9, 0.16], [x, 5.5, 4.4], '#ffffff');
      block(hall, [4.4, 0.18, 0.24], [0, 6, 4.4], '#ffffff');
      house(g, -10.5, -9, '#4fc3c7', '#24788f', 6, 0.5);
      house(g, 10.5, -9, '#ff7d6b', '#c23b45', 6, -0.5);
    },
    gym(g) {
      indoors(g, { wall: '#fff0d2', lower: '#2f8fe0', floor: '#eab170', plank: true, deep: 7, high: 11 });
      block(g, [7, 0.03, 0.14], [0, 0.02, -2], '#ffffff', 0);
      for (const s of [-1, 1]) block(g, [0.14, 0.03, 9], [s * 3.5, 0.02, -2.4], '#ffffff', 0);
      block(g, [0.4, 6.4, 0.4], [0, 3.2, -6.4], '#54505e');
      block(g, [3.4, 2.4, 0.2], [0, 6.3, -5.7], '#ffffff');
      for (const [w, h, x, y] of [[1.3, 0.1, 0, 0.35], [1.3, 0.1, 0, -0.55], [0.1, 1, -0.6, -0.1], [0.1, 1, 0.6, -0.1]]) block(g, [w, h, 0.06], [x, 5.9 + y, -5.58], '#e8413c', 0);
      const rim = paint('#ff6a2b');
      for (const [w, d, x, z] of [[1.7, 0.14, 0, -0.78], [1.7, 0.14, 0, 0.78], [0.14, 1.7, -0.78, 0], [0.14, 1.7, 0.78, 0]]) block(g, [w, 0.14, d], [x, HOOP.y, HOOP.z + z], rim, 0.04);
      for (let i = 0; i < 4; i += 1) for (const s of [-1, 1]) { block(g, [0.05, 0.9, 0.05], [s * 0.66, HOOP.y - 0.5, HOOP.z - 0.6 + i * 0.4], '#ffffff', 0); block(g, [0.05, 0.9, 0.05], [-0.6 + i * 0.4, HOOP.y - 0.5, HOOP.z + s * 0.66], '#ffffff', 0); }
      for (const s of [-1, 1]) for (let i = 0; i < 3; i += 1) block(g, [1, 0.6 + i * 0.7, 9], [s * (4 + i * 0.7), (0.6 + i * 0.7) / 2, -2], i % 2 ? '#e8413c' : '#ff7a5c');
      for (const x of [-4, 4]) { block(g, [2, 1.6, 0.14], [x, 8.4, -6.75], '#ffffff'); block(g, [1.7, 1.3, 0.18], [x, 8.4, -6.75], '#8fd3f2'); }
    },
    field(g) {
      outside(g);
      for (let i = 0; i < 9; i += 1) block(g, [40, 0.04, 2.6], [0, 0.0, 6 - i * 5.2], '#6fd06a', 0);
      const goal = paint('#ffffff');
      for (const s of [-1, 1]) block(g, [0.3, 4, 0.3], [s * 3, 2, -6], goal);
      block(g, [6.3, 0.3, 0.3], [0, 4, -6], goal);
      for (let i = -5; i <= 5; i += 1) block(g, [0.05, 4, 0.05], [i * 0.55, 2, -7.4], goal, 0);
      for (let y = 0.5; y < 4; y += 0.55) block(g, [6, 0.05, 0.05], [0, y, -7.4], goal, 0);
      const web = paint('#ffffff', { seeThrough: 0.8 });
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i += 1) block(g, [1.9 - i * 0.42, 0.04, 0.04], [s * (2.5 + i * 0.03), 3.3 - i * -0.14, -5.8], web, 0).rotation.z = s * -0.8;
        block(g, [0.04, 1.9, 0.04], [s * 2.4, 3.2, -5.8], web, 0).rotation.z = s * -0.75;
      }
      tree(g, -7, -10, 1.2);
      tree(g, 7, -12, 1.3);
    },
    hallway(g) {
      indoors(g, { wall: '#e4f3f0', lower: '#1fb5ae', floor: '#e9e4d8', deep: 16, wide: 8 });
      for (const s of [-1, 1]) for (let i = 0; i < 11; i += 1) {
        block(g, [0.7, 3.8, 1.34], [s * 3.5, 1.95, 2 - i * 1.42], ['#ff7d6b', '#ffd34d', '#2f8fe0'][i % 3]);
        for (const y of [3, 3.2, 3.4]) block(g, [0.04, 0.06, 0.7], [s * 3.14, y, 2 - i * 1.42], '#26202b', 0);
        block(g, [0.1, 0.3, 0.12], [s * 3.12, 2, 2.4 - i * 1.42], '#ffffff');
      }
      block(g, [2.6, 4, 0.3], [0, 2, -15.8], '#e3752b');
      for (const s of [-1, 1]) block(g, [0.7, 1, 0.36], [s * 0.62, 2.8, -15.8], '#8fd3f2');
      for (let i = 0; i < 4; i += 1) block(g, [2, 0.1, 0.8], [0, 8.4, 0 - i * 4], paint('#ffffff', { glow: true }));
    },
    classroom(g) {
      indoors(g, { wall: '#fff0d2', lower: '#ff8a3c', floor: '#dcb98a', plank: true, deep: 6 });
      block(g, [7.4, 3.6, 0.2], [0, 4.4, -5.75], '#8a5a34');
      block(g, [7, 3.2, 0.26], [0, 4.4, -5.72], '#2f6b50');
      for (const [w, x, y] of [[2.4, -1.8, 5.2], [3.4, -1.3, 4.6], [1.6, -2.2, 4]]) block(g, [w, 0.1, 0.05], [x, y, -5.56], '#ffffff', 0);
      block(g, [0.9, 0.9, 0.05], [2.2, 4.6, -5.56], '#ffd34d', 0);
    },
    canteen(g) {
      indoors(g, { wall: '#e4f3f0', lower: '#e8413c', floor: '#f0ece2', deep: 11 });
      for (let x = -5; x <= 5; x += 2) for (let z = 4; z > -11; z -= 4) block(g, [2, 0.02, 2], [x + ((z / 4) % 2 ? 1 : 0), 0.01, z], '#cfe3df', 0);
      for (const [x, z] of [[-2.9, -2.4], [2.9, -3.4], [-2.6, -7.4], [2.7, -8.2]]) { block(g, [2.8, 0.2, 1.6], [x, 1.5, z], '#ffd34d'); for (const s of [-1, 1]) block(g, [0.24, 1.4, 1], [x + s, 0.7, z], '#8a8f9c'); }
      block(g, [8, 1.9, 1], [0, 0.95, -10.2], '#8a8f9c');
      for (const x of [-3, 0, 3]) { block(g, [2.2, 2.2, 0.2], [x, 5.6, -10.7], '#ffffff'); block(g, [1.8, 1.8, 0.26], [x, 5.6, -10.7], '#8fd3f2'); }
    },
    shop(g) {
      indoors(g, { wall: '#ffe2c4', lower: '#36a853', floor: '#f0ece2', deep: 7 });
      block(g, [6.4, 1.6, 1.4], [0, 0.8, 1], '#e8413c');
      block(g, [6.8, 0.2, 1.7], [0, 1.7, 1], '#ffffff');
      block(g, [4.6, 3.4, 0.2], [0, 4.8, -6.75], '#ffffff');
      block(g, [4.2, 3, 0.24], [0, 4.8, -6.74], '#8fd3f2');
      for (const s of [-1, 1]) for (let i = 0; i < 4; i += 1) { block(g, [1, 0.14, 1.4], [s * 4.8, 2.4 + i * 1.3, -5.6], '#8a5a34'); }
      for (let i = 0; i < 7; i += 1) block(g, [1.3, 0.8, 0.5], [-3.9 + i * 1.3, 8.2, -6.4], i % 2 ? '#ffffff' : '#e8413c');
    },
    home(g) {
      indoors(g, { wall: '#cfe6ff', lower: '#ffffff', floor: '#dcb98a', plank: true, deep: 5, wide: 11 });
      block(g, [5.4, 0.08, 4], [0, 0.03, 0], paint('#ff7d6b', { stripes: '#ffe2c4' }));
      block(g, [2.8, 2.6, 0.2], [-2.4, 4.8, -4.75], '#ffffff');
      block(g, [2.4, 2.2, 0.26], [-2.4, 4.8, -4.74], '#8fd3f2');
      block(g, [1.7, 4.4, 1], [3.7, 2.2, -4.2], '#8a5a34');
      for (let i = 0; i < 9; i += 1) block(g, [0.32, 0.8, 0.5], [3.1 + (i % 3) * 0.4, 1.4 + Math.floor(i / 3) * 1.3, -3.6], ['#e8413c', '#2f8fe0', '#ffd34d'][i % 3]);
    },
    town(g) {
      outside(g, { hills: false });
      for (const s of [0, 1]) for (let i = -3; i <= 3; i += 1) block(g, s ? [130, 0.1, 5] : [5, 0.1, 130], s ? [0, 0.02, i * 18 - 10] : [i * 18, 0.03, -10], '#6d7282', 0);
      let n = 0;
      for (let x = -3; x < 3; x += 1) for (let z = -4; z < 3; z += 1) {
        n += 1;
        const [cx, cz] = [x * 18 + 9, z * 18 - 1];
        if (n % 6 === 4) { tree(g, cx - 3, cz, 1.6); tree(g, cx + 3, cz + 2, 1.9); continue; }
        for (const s of [-1, 1]) house(g, cx + s * 3.3, cz - s * 1.6, ['#ff7d6b', '#ffd34d', '#4fc3c7', '#b78cf0'][(n + (s > 0 ? 1 : 0)) % 4], ['#c23b45', '#24788f', '#6b45b8', '#e3752b'][(n * 3 + (s > 0 ? 2 : 0)) % 4], 4 + (n % 3) * 1.4, s * 0.1);
        tree(g, cx, cz + 4.4, 1);
      }
      tower(g, 9, -26);
    },
  };
  const ANIMALS = ['goose', 'pigeon', 'dog', 'cat', 'rabbit'];
  // Where up to four animals stand, as [x, z]: next to one person, or in front of several people.
  const BY_ONE = [[1.15, 0.5], [0.35, 1.9], [2, -0.9], [-0.95, 2.3]];
  const IN_FRONT = [[-0.75, 2.3], [0.85, 2.5], [-2, 1.7], [2.1, 1.7]];
  const BESIDE = ['snail', 'goose', 'pigeon', 'dog', 'cat', 'rabbit', 'cabbage', 'big-cake', 'bin', 'chair', 'blanket-ball'];
  const INSIDE = ['gym', 'hallway', 'classroom', 'canteen', 'shop', 'home'];

  // ---------- Smoke: white blocks that burst out and shrink ----------
  function puff(parent, x, y, z, at, size = 1, seed = 1) {
    const g = group(parent, x, y, z);
    const bits = Array.from({ length: 14 }, (_, i) => block(g, [0.62, 0.62, 0.62], [0, 0, 0], '#ffffff', 0.12));
    return (t) => {
      const p = (t - at) / 0.75;
      g.visible = p > 0 && p < 1;
      if (!g.visible) return;
      bits.forEach((b, i) => {
        const a = (i / bits.length) * Math.PI * 2 + seed;
        const reach = (0.5 + 1.5 * (1 - (1 - p) ** 3)) * (0.7 + 0.5 * random(i + seed)) * size;
        b.position.set(Math.cos(a) * reach, Math.sin(a * 1.0) * reach * 0.8 + p * 0.5, (random(i * 3 + seed) - 0.2) * size);
        b.rotation.set(a + p * 2, a * 2, p * 3);
        b.scale.setScalar(Math.max(0.01, size * (1.25 - p * 1.2)));
      });
    };
  }

  const moments = createMoments({ THREE, block, group, paint, person, stranger, act, things, puff, isInside: (set) => INSIDE.includes(set) });
  // The people who see it happen, in a half circle at the back.
  function bystanders(scene, { count, do: doing, face }) {
    const people = Array.from({ length: count }, (_, i) => {
      const row = Math.floor(i / 6);
      const turn = ((i % 6) - 2.5) * 0.42;
      return { body: person(scene, stranger(i + 3), i + 2), x: Math.sin(turn) * (4.4 + row * 1.6), z: -Math.cos(turn) * (4.4 + row * 1.6) + 0.6, turn: -turn };
    });
    return (t) => people.forEach((p) => {
      p.body.root.rotation.y = p.turn;
      const { up } = act(p.body, doing, face, t);
      p.body.root.position.set(p.x, up, p.z);
    });
  }

  // ---------- One shot ----------
  function build(shot, cast, seconds) {
    // In a longer sentence, people pop up when it's about them, not in the first word.
    const popAt = seconds > 2.5 ? seconds * 0.45 : 0.25;
    const scene = new THREE.Scene();
    const inside = INSIDE.includes(shot.set) && shot.moment !== 'launch';
    scene.environment = environment;
    scene.environmentIntensity = 0.55;
    const sky = cubes ? '#ffd9a0' : '#5fb9f5';
    scene.background = new THREE.Color(inside ? '#e4f3f0' : sky);
    if (!inside) scene.fog = new THREE.Fog(cubes ? '#ffe0b0' : '#a9dcfa', 40, 150);
    scene.add(new THREE.HemisphereLight('#ffffff', inside ? '#ead9c2' : '#d9d2c4', 1.35));
    const sun = new THREE.DirectionalLight(cubes ? '#ffd092' : '#fff4dc', inside ? 2.1 : 2.9);
    const reach = shot.set === 'town' ? 60 : 13;
    sun.position.set(-7, 13, 14).multiplyScalar(reach / 13);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.07;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: reach * 6 });
    scene.add(sun);
    if (inside) sun.position.set(-3, 14, 14);
    // A light from behind, so edges shine and people stand out from the background.
    const rim = new THREE.DirectionalLight('#fff0c8', 1.5);
    rim.position.set(9, 8, -10);
    scene.add(rim);
    sets[shot.moment === 'launch' && INSIDE.includes(shot.set) ? 'street' : shot.set](group(scene)); // nobody flies through a ceiling

    const updates = [];
    const actors = shot.actors.map((a, i) => ({ ...a, body: person(scene, cast[a.who] || stranger(a.who.length * 31 + i), i + 1) }));
    if (shot.moment) {
      const moment = moments[shot.moment]({ scene, shot, actors, seconds: seconds || 2 });
      if (shot.crowd && !['rain', 'six-seven', 'chase', 'door'].includes(shot.moment)) updates.push(bystanders(scene, shot.crowd));
      updates.push(moment.update);
      return { scene, update: (t) => updates.forEach((u) => u(t)), aimAt: moment.aim };
    }
    const van = shot.props.includes('minivan') ? group(scene, 0, 0, -1.2) : null;
    if (van) {
      things.minivan(van);
      van.rotation.y = -0.42;
      updates.push((t) => { van.rotation.z = wave(t, 9) * 0.035; van.position.y = Math.abs(wave(t, 11)) * 0.06; });
    }

    // People stand side by side, unless the shot gives them a place.
    const free = actors.filter((a) => !['hoop', 'balcony', 'van', 'back'].includes(a.spot));
    const order = { left: -1, middle: 0, right: 1 };
    const sorted = [...free].sort((a, b) => (order[a.spot] ?? 0) - (order[b.spot] ?? 0));
    const gap = sorted.some((a) => a.body.look.wide) ? 2.4 : [0, 0, 1.95, 1.7, 1.25, 1.15][sorted.length];
    sorted.forEach((a, i) => {
      a.x = (i - (sorted.length - 1) / 2) * gap;
      a.z = sorted.length > 2 ? (i % 2 ? 0.9 : -0.7) : 0;
      if (sorted.length === 1 && a.spot === 'left') a.x = -0.9;
      if (sorted.length === 1 && a.spot === 'right') a.x = 0.9;
      a.turn = a.do === 'pant' ? 0.85 : a.do === 'offer' ? 0.6 : -a.x * 0.16;
    });
    // One person with an animal or a thing: make room, so both are in view.
    const beside = sorted.length === 1 && shot.props.some((p) => BESIDE.includes(p));
    if (beside) Object.assign(sorted[0], { x: -1, turn: 0.16 });
    // Someone throwing stands sideways on, so both the thrower and the target are in view.
    if (shot.set === 'gym') sorted.filter((a) => a.do === 'throw').forEach((a) => Object.assign(a, { x: -1.15, z: 1.6, turn: 2.3 }));
    if (shot.set === 'shop') sorted.forEach((a) => { a.z -= 0.9; a.y = a.body.look.grown ? 0.25 : 0.65; });
    for (const a of actors) {
      if (a.spot === 'back') Object.assign(a, { x: 1.4, z: -3.2, turn: -0.2 });
      if (a.spot === 'hoop') Object.assign(a, { x: 0, y: HOOP.y - 0.2, z: HOOP.z, turn: 0, on: 'hoop' });
      if (a.spot === 'balcony') Object.assign(a, { x: 0, y: 5.1, z: -7.8, turn: 0 });
      if (a.spot === 'van' && van) { van.add(a.body.root); Object.assign(a, { x: -0.62, y: 0.55, z: 0.75, turn: 0, scale: 0.72 }); }
    }
    const poppers = actors.filter((a) => a.do === 'pop');
    for (const a of actors) {
      const { root } = a.body;
      if (a.do === 'pop') updates.push(puff(scene, a.x, (a.y || 0) + 2.1, a.z + 0.5, popAt - 0.13, 1.25, a.x + 3));
      const held = a.hold && a.do !== 'throw' ? group(a.body.body, 0, 0.42, 0.72) : null;
      if (held) { things[a.hold](held); held.position.y = a.hold === 'umbrella' ? 1.6 : 0.42; }
      const target = poppers.find((p) => p !== a);
      const pointAt = target ? clamp((target.x - a.x) * 0.25, -0.7, 0.7) : 0.15;
      updates.push((t) => {
        root.position.set(a.x, a.y || 0, a.z);
        root.rotation.y = a.turn || 0;
        if (a.do === 'tiptoe') root.rotation.y = 0.7;
        if (a.do === 'run') root.rotation.y = (a.turn || 0) - 0.42;
        const doing = a.on === 'hoop' && a.do === 'sit' ? 'sit' : a.do;
        const { up, forward } = act(a.body, doing, a.face, t, { pointAt, popAt });
        if (a.scale) root.scale.setScalar(a.scale);
        root.position.y += up;
        root.position.z += forward;
        if (a.on === 'hoop') {
          const land = t - 0.5;
          root.position.y += land < 0 ? (0.5 - t) * 9 : 0.35 * Math.exp(-4 * land) * Math.abs(Math.sin(land * 9));
          root.rotation.z = Math.exp(-2 * Math.max(0, land)) * wave(t, 12) * 0.16;
          if (doing !== 'sit') a.body.legs.forEach((l) => { l.rotation.x = -1.35; });
        }
        if (held) { a.body.arms.forEach((arm, i) => { arm.rotation.set(-1.15, 0, i ? -0.32 : 0.32); }); }
      });
      if (a.do === 'throw') {
        const ball = group(scene);
        things[a.hold || 'ball'](ball);
        updates.push((t) => {
          const s = clamp((t - 0.52) / 0.95);
          const [x, z] = [a.x + Math.sin(a.turn) * 0.75, a.z + Math.cos(a.turn) * 0.75];
          if (s <= 0) ball.position.set(x, 1.7 + smooth(t / 0.35) * 2 + (t > 0.35 ? (t - 0.35) * 4 : 0), z);
          else ball.position.set(x + (HOOP.x - x) * s, 4.4 + (HOOP.y + 0.3 - 4.4) * s + Math.sin(s * Math.PI) * 2.2, z + (HOOP.z - z) * s);
          if (t > 1.47) ball.position.y -= (t - 1.47) ** 2 * 12;
          ball.position.y = Math.max(0.4, ball.position.y);
          ball.rotation.x = -t * 7;
        });
      }
      if (['breathe-out', 'shout'].includes(a.do) && shot.camera === 'close') {
        const breath = Array.from({ length: 7 }, (_, i) => block(scene, [0.11, 0.11, 0.11], [0, 0, 0], '#ffffff'));
        updates.push((t) => breath.forEach((b, i) => {
          const p = (t - 0.14 - i * 0.03) / 0.5;
          b.visible = a.do === 'breathe-out' && p > 0 && p < 1;
          b.position.set(a.x + (random(i) - 0.5) * (0.4 + p * 1.7), 2.4 + (random(i + 9) - 0.5) * p * 0.9, a.z + 0.8 + p * 1.5);
          b.scale.setScalar(Math.max(0.01, 1.4 - p));
        }));
      }
      if (a.do === 'cry') {
        const drops = Array.from({ length: 10 }, () => block(scene, [0.13, 0.2, 0.13], [0, 0, 0], paint('#4db8ff')));
        updates.push((t) => drops.forEach((d, i) => {
          const p = (t * 1.5 + i / 10) % 1;
          const s = i % 2 ? 1 : -1;
          d.position.set(a.x + s * (0.25 + p * 0.5), (a.y || 0) + (a.body.look.grown ? 3.35 : 2.75) + p * 0.3 - p * p * 2.6, a.z + 0.6);
        }));
      }
    }

    if (van) {
      const seats = [[0.62, 0.55, 0.75], [-0.75, 0.6, -0.5], [0, 0.95, -0.55], [0.75, 0.6, -0.5], [-0.72, 0.75, -1.6], [0.1, 0.55, -1.6], [0.74, 0.8, -1.6]];
      seats.forEach(([x, y, z], i) => {
        const kid = person(van, stranger(i + 40), i + 4);
        updates.push((t) => {
          kid.root.position.set(x, y, z);
          act(kid, i % 2 ? 'cheer' : 'wave', 'happy', t);
          kid.arms.forEach((arm) => { arm.visible = false; });
          kid.root.scale.setScalar(0.68);
          kid.root.position.y += Math.abs(wave(t, 8, i)) * 0.09;
          kid.root.rotation.y = x * 0.7;
        });
      });
    } else if (shot.props.includes('smoke')) {
      const wide = shot.set === 'town';
      for (let i = 0; i < (wide ? 60 : 3); i += 1) {
        const x = wide ? (random(i) - 0.5) * 34 : [-1.7, 1.75, 0.9][i];
        const z = wide ? 15 - random(i + 50) * 48 : [-1.5, -1.9, -4.2][i];
        const at = wide ? 0.35 + random(i + 7) * 1.1 : 0.45 + i * 0.4;
        updates.push(puff(scene, x, wide ? 2.5 : 1.8, z, at, wide ? 1.5 : 1, i));
        {
          // Every puff of smoke leaves a new kid behind: the story's own kids first, then strangers.
          const kids = Object.entries(cast).filter(([id, c]) => id !== 'narrator' && !c.grown && !shot.actors.some((a) => a.who === id));
          const kid = person(scene, (!wide && kids[i + 1]?.[1]) || stranger(i + 60), i);
          updates.push((t) => {
            const s = t - at - 0.1;
            kid.root.visible = s > 0;
            if (s <= 0) return;
            act(kid, 'cheer', wide ? 'happy' : 'shocked', t);
            kid.root.position.set(x, Math.max(0, Math.sin(clamp(s / 0.5) * Math.PI)) * (wide ? 2.5 : 1), z);
            kid.root.scale.setScalar((wide ? 1.25 : 1) * Math.max(0.01, spring(s * 1.4)));
          });
        }
      }
    }

    const animals = [];
    shot.props.filter((p) => !['minivan', 'smoke'].includes(p)).forEach((name, i) => {
      const alone = !actors.length && !shot.crowd;
      const side = i % 2 ? -1 : 1;
      const flock = ANIMALS.includes(name) && !alone && shot.set !== 'shop' ? (beside ? BY_ONE : IN_FRONT)[animals.push(name) - 1] : null;
      const g = group(scene, alone ? (i - (shot.props.length - 1) / 2) * 2 + 0.3 : side * (beside ? 1.15 : 1.9), 0, alone ? 0 : 0.5);
      things[name](g);
      if (flock) g.position.set(flock[0], 0, flock[1]);
      if (shot.set === 'shop' && name !== 'snail' && BESIDE.includes(name)) g.position.set(side * 1.15, 1.8, 1);
      if (name === 'cloud') g.position.set(side * 1.4, 5.4, -1);
      if (name === 'sofa') g.position.set(0, 0, -1.6);
      if (name === 'olive') { g.position.set(-0.8, shot.set === 'shop' ? 2.06 : 0.26, 1.3); g.scale.setScalar(1.5); }
      if (name === 'snail') g.scale.setScalar(1.35);
      g.rotation.y = name === 'snail' ? 0.7 : name === 'sofa' ? 0 : name === 'blanket-ball' ? -0.5 : side * -0.35;
      const start = g.position.clone();
      updates.push((t) => {
        g.userData.live?.(t);
        if (name === 'snail') { g.position.set(start.x - 1.6 + t * 0.6, 0, start.z - 0.4 + t * 0.75); g.scale.z = 1.35 * (1 + wave(t, 7) * 0.12); }
        else if (name === 'olive') { g.position.x = start.x + smooth(t / 2.4) * 1.6; g.rotation.z = -smooth(t / 2.4) * 4.7; }
        else if (name === 'cloud') g.position.x = start.x + wave(t, 0.8) * 0.3;
        else if (name === 'bell') g.rotation.z = wave(t, 10) * 0.05;
        else if (ANIMALS.includes(name)) { g.position.y = start.y + Math.abs(wave(t, 9, i)) * 0.16; g.rotation.y = start.x * -0.2 + wave(t, 2.5, i) * 0.25; }
      });
    });

    if (shot.crowd) {
      const { count } = shot.crowd;
      const front = actors.some((a) => a.y === undefined || a.y < 1);
      const perRow = 4;
      const window = shot.set === 'shop';
      for (let i = 0; i < count; i += 1) {
        const row = Math.floor(i / perRow);
        const p = person(scene, stranger(i + 3), i + 2);
        const stacked = shot.set === 'canteen' && i % 4 === 1;
        const x = ((i % perRow) - 1.5) * 1.75 + (row % 2 ? 0.45 : -0.45) + (random(i) - 0.5) * 0.3;
        const z = (front ? -2.7 : shot.actors.length ? 3 : 0) - row * 1.75 - (window ? 1.6 : 0);
        const y = stacked ? 2.05 : 0;
        updates.push((t) => {
          p.root.position.set(x, y, z);
          p.root.rotation.y = shot.actors.some((a) => a.spot === 'balcony') ? Math.PI : -x * 0.06;
          const { up, forward } = act(p, shot.crowd.do, shot.crowd.face, t, { popAt });
          p.root.position.y += Math.max(up, stacked ? 0 : -1);
          p.root.position.z += forward;
          if (stacked) { p.legs.forEach((l) => { l.rotation.x = -1.4; }); p.root.rotation.z = wave(t, 3, i) * 0.1; }
        });
        if (shot.crowd.do === 'pop' && i % 2 === 0) updates.push(puff(scene, x, 2, z + 0.4, popAt - 0.13, 1, i));
      }
    }
    return { scene, update: (t) => updates.forEach((u) => u(t)), aim: aim(shot, actors, sorted, beside) };
  }

  // Where the camera is, and where it looks.
  function aim(shot, actors, standing, beside) {
    const high = actors.find((a) => a.spot === 'hoop' || a.spot === 'balcony');
    const main = high || standing[0];
    const tall = actors.some((a) => a.body.look.grown) ? 0.5 : 0;
    if (shot.set === 'town') return { from: [0, 30, 26], to: [0, 0, -9] };
    if (high?.spot === 'hoop') return shot.camera === 'close' ? { from: [1.2, 6.4, 2.2], to: [0, 6.5, HOOP.z] } : { from: [1.4, 3.2, 5.6], to: [0, 5.4, HOOP.z] };
    if (high) return { from: [0, 5.2, 13], to: [0, 4.7, -8] };
    if (shot.props.includes('minivan')) return { from: [0.4, 3, 11], to: [0, 1.7, -1] };
    if (shot.set === 'gym' && main?.do === 'throw') return { from: [2.2, 3.1, 12.5], to: [-0.3, 3.5, -2] };
    // Far enough back for everyone to fit across a tall, narrow picture.
    const reach = Math.max(1.35, ...standing.map((a) => Math.abs(a.x) + (a.body.look.wide ? 1.35 : 1)), shot.crowd && !standing.length ? 2.75 : 0, shot.props.includes('blanket-ball') ? 1.7 : 0, beside ? 2 : 0, standing.length || shot.crowd ? 0 : shot.props.length * 1.1);
    const smoky = shot.props.includes('smoke') ? 0.75 : 0;
    const front = Math.max(0, ...standing.map((a) => a.z));
    const back = front + (reach + smoky + (shot.set === 'shop' ? 0.7 : 0)) / 0.185;
    const x = shot.camera === 'close' && main ? main.x : 0;
    const small = shot.props.filter((p) => p === 'snail' || ANIMALS.includes(p));
    // A few small things on their own: come down to them.
    if (!main && !shot.crowd && small.length && small.length === shot.props.length) return { from: [0.3, 2.6, 5.4 + small.length * 1.8], to: [-0.2, 0.9, 0.4] };
    // A close-up of a face would leave an animal at its feet out of the picture.
    switch (shot.camera === 'close' && small.length ? 'medium' : shot.camera) {
      case 'close': return { from: [x + 0.35, 2.8 + tall, 4.9 + tall * 3], to: [x, 1.95 + tall * 1.25, 0] };
      case 'low': return { from: [x + 0.8, 0.8, back + 0.8], to: [x * 0.4, 2.9 + tall, -1.6] };
      case 'high': return { from: [0, 8.6, back + 2], to: [0, 0.8, -1.8] };
      case 'wide': return { from: [0.5, 4.2, Math.max(14.5, back + 3)], to: [0, 2.7, -2] };
      default: return { from: [0.3, shot.crowd && !main ? 7 : 2.9, back], to: [0, 1.75 + tall, -0.4] };
    }
  }

  let current = null;
  let blinking = true;
  return {
    show(shot, cast, seconds = 0) {
      if (current) current.scene.traverse((o) => { if (o.isDirectionalLight) o.shadow.dispose(); });
      current = build(shot, cast, seconds);
    },
    draw(t, { blinks = true } = {}) {
      blinking = blinks;
      current.update(t);
      if (current.aimAt) {
        const { from, to, shake = 0, roll = 0 } = current.aimAt(t);
        camera.position.set(from[0] + shake * 0.5, from[1] + shake, from[2]);
        camera.lookAt(to[0], to[1] + shake * 0.4, to[2]);
        camera.rotateZ(roll + shake * 0.05);
        renderer.render(current.scene, camera);
        return;
      }
      const { from, to } = current.aim;
      // A quick settle right after the cut, then a slow push in.
      const push = 1.0 + 0.08 * Math.exp(-t * 9) - 0.022 * Math.min(t, 6);
      camera.position.set(to[0] + (from[0] - to[0]) * push, to[1] + (from[1] - to[1]) * push, to[2] + (from[2] - to[2]) * push);
      camera.lookAt(...to);
      renderer.render(current.scene, camera);
    },
    close() {
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
