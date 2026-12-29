// The person who is met. In the app this is only a stand-in: it has the size, the cap, the hair, the beard and the clothes that the
// character's own description names, and it does what the story says. The painting AI then puts the real character in its place.
// Its own space: the hips are the middle, it sits or stands looking along -z.
import * as THREE from 'three';
import { Hand, HANDS, mixPose } from './hand.js';
import { between, cloth, limb } from './body.js';
import { clamp, drift, ease, mix, reachEase } from './walk.js';

const RAD = Math.PI / 180;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const chance = (n) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

// ---------- What a face can say ----------
// lid: how open the eyes are (1 is wide awake). brow: up. worry: the inner ends of the brows go up. smile: -1 to 1. open: the mouth.
export const MOODS = {
  calm: { lid: 0.72, brow: 0, worry: 0, smile: 0, open: 0 },
  tired: { lid: 0.42, brow: -0.1, worry: 0.55, smile: -0.35, open: 0 },
  sad: { lid: 0.52, brow: 0.05, worry: 1, smile: -0.75, open: 0 },
  trying: { lid: 0.62, brow: -0.45, worry: 0.1, smile: -0.25, open: 0.04 },
  listening: { lid: 0.78, brow: 0.3, worry: 0.3, smile: -0.1, open: 0 },
  surprised: { lid: 1.12, brow: 1, worry: 0.25, smile: 0.05, open: 0.42 },
  recognizing: { lid: 1.08, brow: 0.8, worry: 0.55, smile: 0.62, open: 0.24 },
  happy: { lid: 0.7, brow: 0.45, worry: 0.1, smile: 1, open: 0.16 },
  moved: { lid: 0.9, brow: 0.55, worry: 0.8, smile: 0.62, open: 0.04 },
};

const LOOK = {
  skin: '#d79a72', hair: '#7d4c2a', beard: 'stubble', cap: '#2f5f8a', capBack: true, shirt: { check: ['#3f6b4a', '#1c3324', '#d8d2b0'] }, trousers: '#4a5a78', eyes: '#5b7a94', nose: 1, head: 1,
};

function face(look) {
  // The skin of the head as one picture, wrapped around it: u goes around (0.5 is the front), v from the chin up.
  const [w, h] = [1024, 512];
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d');
  g.fillStyle = look.skin;
  g.fillRect(0, 0, w, h);
  const glow = (x, y, r, tint, a) => {
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, tint);
    f.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = a;
    g.fillStyle = f;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.globalAlpha = 1;
  };
  for (const s of [-1, 1]) glow(512 + s * 88, 268, 70, 'rgba(196,72,52,1)', 0.4);
  if (look.beard !== 'none') {
    const full = look.beard === 'full';
    // Stubble is skin with a shadow and dots, a beard covers it.
    const inside = (x, y) => {
      const d = Math.abs(x - 512) / 210;
      const top = 300 - 46 * ease((d - 0.55) / 0.4) + 8 * Math.cos(d * 9);
      const mouth = Math.hypot((x - 512) / 62, (y - 338) / 17) < 1;
      return y > top && y < 470 && d < 1.06 && !mouth;
    };
    const tint = new THREE.Color(look.beardTint || look.hair);
    const dots = full ? 26000 : 2600;
    if (!full) {
      // Only a breath of a shadow, without an edge: the video model makes a full beard out of a dark one.
      const s = g.createRadialGradient(0, 0, 20, 0, 0, 215);
      s.addColorStop(0, 'rgba(92,84,84,.15)');
      s.addColorStop(0.6, 'rgba(92,84,84,.11)');
      s.addColorStop(1, 'rgba(92,84,84,0)');
      g.save();
      g.translate(512, 402);
      g.scale(1, 0.5);
      g.fillStyle = s;
      g.fillRect(-222, -215, 444, 430);
      g.restore();
    }
    for (let i = 0; i < dots; i += 1) {
      const [x, y] = [290 + chance(i * 2) * 444, 250 + chance(i * 2 + 1) * 222];
      if (!inside(x, y)) continue;
      const k = 0.7 + chance(i + 0.5) * 0.5;
      g.fillStyle = `rgba(${[tint.r, tint.g, tint.b].map((v) => Math.round(Math.sqrt(v) * 255 * k * (full ? 1 : 0.7))).join()},${full ? 0.8 : 0.5})`;
      g.fillRect(x, y, full ? 3 : 2, full ? 7 : 2.4);
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// The eyes lie in hollows of the face, and the brows on the forehead above them. If they stood out in front, they would sit beside the nose
// when he is seen from the side, and the picture model would paint them where they belong: further back and higher than they are here.
const EYE = [0.064, 0.038, -0.121];
const hollow = (x, y) => 0.021 * ease(1.45 * (1 - Math.hypot((Math.abs(x) - EYE[0] - 0.002) / 0.066, (y - EYE[1] - 0.001) / 0.058)));
// The head is a ball that is pulled into its shape. faceAt: how far in front its skin is at a place in the face.
const shaped = (x, y, z) => {
  const jaw = ease((-y - 0.05) / 0.7);
  const front = Math.max(0, -z);
  const wide = 0.172 * (1 + 0.07 * Math.sin(Math.PI * jaw) - 0.12 * jaw ** 3);
  const [over, up] = [x * wide * (1 - 0.05 * Math.max(0, y)), y * (y > 0 ? 0.185 : 0.2) + 0.004];
  return [over, up, z * 0.18 * (1 + 0.05 * jaw * front) - 0.012 * front * jaw + (z < 0 ? hollow(over, up) : 0)];
};
const faceAt = (x, y) => {
  const up = (y - 0.004) / (y > 0.004 ? 0.185 : 0.2);
  const side = x / shaped(1, up, 0)[0];
  return shaped(side, up, -Math.sqrt(Math.max(0, 1 - up * up - side * side)))[2];
};

export class Someone {
  constructor(parent, look = {}) {
    this.look = { ...LOOK, ...look };
    const k = this.look.head;
    this.root = new THREE.Group();
    parent.add(this.root);
    const mat = (color, roughness = 0.7, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
    const skin = new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: face(this.look), roughness: 0.62, sheen: 0.3, sheenColor: new THREE.Color('#ff6a3c'), sheenRoughness: 0.5 });
    const bare = new THREE.MeshPhysicalMaterial({ name: 'bare skin', color: this.look.skin, roughness: 0.6, sheen: 0.3, sheenColor: new THREE.Color('#ff6a3c'), sheenRoughness: 0.5 });
    const hair = mat(this.look.hair, 0.75);
    const put = (geometry, material, [x, y, z] = [0, 0, 0], on = this.root, [a, b, c] = [1, 1, 1]) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      m.scale.set(a, b, c);
      m.castShadow = m.receiveShadow = true;
      on.add(m);
      return m;
    };
    const ball = (r, d = 32) => new THREE.SphereGeometry(r, d, Math.round(d * 0.75));

    // ---------- The trunk ----------
    this.trunk = new THREE.Group();
    this.root.add(this.trunk);
    {
      const [rows, cols] = [26, 40];
      const [pos, uv, col, index] = [[], [], [], []];
      for (let r = 0; r <= rows; r += 1) {
        const u = r / rows;
        const wide = mix(0.165, 0.205, ease(u * 1.5)) * (1 - 0.72 * ease((u - 0.82) / 0.18));
        const deep = mix(0.15, 0.135, u) * (1 - 0.55 * ease((u - 0.84) / 0.16)) + 0.018 * Math.sin(Math.PI * clamp(u * 1.6));
        for (let c = 0; c <= cols; c += 1) {
          const a = (c / cols) * Math.PI * 2;
          pos.push(Math.cos(a) * wide, u * 0.43, Math.sin(a) * deep);
          uv.push((c / cols) * 5, u * 2.1);
          col.push(1, 1, 1);
        }
      }
      for (let r = 0; r < rows; r += 1)
        for (let c = 0; c < cols; c += 1) {
          const i = r * (cols + 1) + c;
          index.push(i, i + cols + 1, i + 1, i + 1, i + cols + 1, i + cols + 2);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      put(g, cloth(this.look.shirt), [0, 0, 0], this.trunk);
    }
    put(new THREE.CylinderGeometry(0.062, 0.074, 0.12, 24), bare, [0, 0.435, 0], this.trunk);
    {
      // The collar in one piece: up along the neck, over, and down again, higher behind than in front, where it is open and has two tips.
      const [rows, cols] = [10, 56];
      const [pos, uv, col, index] = [[], [], [], []];
      for (let c = 0; c <= cols; c += 1) {
        const s = (c / cols) * 2 - 1; // from one tip around the back to the other
        const a = s * (Math.PI - 0.24);
        const front = ease((Math.abs(s) - 0.35) / 0.65);
        const tip = ease((Math.abs(s) - 0.74) / 0.26);
        const over = mix(0.452, 0.421, front);
        const line = [[0.069, 0.39], [0.071, over - 0.006], [0.077, over], [0.084, over - 0.007], [0.1 + 0.01 * tip, mix(0.413, 0.394, front) - 0.012 * tip]];
        const curve = new THREE.CatmullRomCurve3(line.map(([r, y]) => V(r, y, 0)));
        for (let r = 0; r <= rows; r += 1) {
          const at = curve.getPoint(r / rows);
          pos.push(Math.sin(a) * at.x, at.y, Math.cos(a) * at.x * 1.02);
          uv.push(s * 1.6, (r / rows) * 0.45);
          col.push(0.96, 0.96, 0.96);
          if (c && r) { const i = c * (rows + 1) + r; index.push(i - rows - 2, i - rows - 1, i, i - rows - 2, i, i - 1); }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      put(g, cloth(this.look.shirt), [0, 0, 0], this.trunk);
    }

    // ---------- The head ----------
    this.neck = new THREE.Group();
    this.neck.position.set(0, 0.44, 0);
    this.trunk.add(this.neck);
    const head = new THREE.Group();
    head.userData.head = true;
    head.position.set(0, 0.185 * k, -0.02);
    head.scale.setScalar(k);
    this.neck.add(head);
    this.head = head;
    {
      const g = new THREE.SphereGeometry(1, 72, 54, Math.PI / 2, Math.PI * 2); // so that the middle of the picture is the face
      const p = g.attributes.position;
      const uv = g.attributes.uv;
      for (let i = 0; i < p.count; i += 1) {
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        p.setXYZ(i, ...shaped(x, y, z));
        const around = Math.atan2(x, -z) / (Math.PI * 2);
        uv.setXY(i, 0.5 + around * -1, 0.5 + Math.asin(clamp(y, -1, 1)) / Math.PI);
      }
      g.computeVertexNormals();
      // the picture is closed behind the head, where the cap and the hair are
      const m = put(g, skin, [0, 0, 0], head);
      m.name = 'head';
    }
    const nose = put(ball(0.05 * this.look.nose), bare.clone(), [0, -0.012, -0.2], head, [1, 0.92, 0.95]);
    nose.material.name = 'nose';
    nose.material.color.lerp(new THREE.Color('#d0503c'), 0.34);
    for (const s of [-1, 1]) {
      const ear = put(ball(0.045), bare, [s * 0.176, -0.012, 0.018], head, [0.45, 1, 0.75]);
      ear.rotation.y = s * 0.35;
      put(ball(0.026), mat('#a85c44'), [s * 0.193, -0.012, 0.008], head, [0.3, 1, 0.7]);
    }
    // The cap goes up in front, so that the hair and the brows have room below its edge, also when they go up.
    const { knitted } = this.look;
    const cap = new THREE.Group();
    cap.position.set(0, knitted ? 0.132 : 0.124, knitted ? 0.014 : 0.006);
    cap.rotation.x = knitted ? 0.17 : 0.2;
    cap.name = 'cap';
    head.add(cap);
    const room = knitted ? V(0.184, 0.197, 0.191) : V(0.18, 0.142, 0.188); // from its middle to the wool or the felt: to the side, up, and back
    {
      // The hair is the head once more, a little larger, and lies below the skin where there is none. It goes from the temples over the ears and
      // down behind them, and without a cap over the top. In one piece, so that no skin is left in it: the picture model paints hair there.
      const g = new THREE.SphereGeometry(1, 144, 72);
      const p = g.attributes.position;
      const at = V();
      const [tilt, level] = [new THREE.Quaternion().setFromEuler(cap.rotation), new THREE.Quaternion().setFromEuler(cap.rotation).invert()];
      for (let i = 0; i < p.count; i += 1) {
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        const around = Math.atan2(Math.abs(x), -z); // 0 in front, a quarter turn at the ears
        const line = mix(1.32, 1.02, ease((y - 0.08) / 0.5)) + 0.5 * ease((0.21 - y) / 0.13); // where it begins at this height: it touches the ear
        const top = this.look.cap ? 0 : ease((y - 0.5) / 0.12);
        const much = Math.max(top, ease((around - line) / 0.16) * ease((y + 0.62) / 0.16));
        const lock = 0.35 * Math.sin(around * 46 + y * 5) + 0.2 * Math.sin(around * 83 - y * 9);
        const k = mix(0.94, 1.055 + 0.05 * top + 0.012 * lock * (1 - y * top), much);
        const [a, b, c] = shaped(x, y, z);
        at.set(a * k, b * mix(0.4 + 0.6 * k, k, top), c * k);
        if (this.look.cap) {
          // Below a cap it doesn't follow the skull but goes straight up and fills it, or one looks into the empty cap beside the hair.
          const wide = mix(1, 1.02 / Math.max(0.5, Math.hypot(x, z)), much * ease((y - 0.12) / 0.4));
          at.set(at.x * wide, at.y, at.z * wide).sub(cap.position).applyQuaternion(level);
          const here = Math.hypot(at.x / room.x, at.z / room.z);
          const most = at.y < -0.012 ? Infinity : 0.965 * Math.sqrt(Math.max(0, 1 - (Math.max(0, at.y) / room.y) ** 2));
          if (here > most) at.set((at.x * most) / here, at.y, (at.z * most) / here);
          at.applyQuaternion(tilt).add(cap.position);
        }
        p.setXYZ(i, at.x, at.y, at.z);
      }
      g.computeVertexNormals();
      put(g, hair, [0, 0, 0], head).name = 'hair';
    }

    // ---------- Eyes, brows, mouth ----------
    const white = new THREE.MeshPhysicalMaterial({ color: '#f1ebe2', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 });
    this.eyes = [-1, 1].map((s) => {
      const socket = new THREE.Group();
      socket.position.set(s * EYE[0], EYE[1], EYE[2]);
      socket.rotation.y = -s * 0.16;
      head.add(socket);
      const turn = new THREE.Group();
      turn.userData.ball = true; // what turns in its socket, see paint.js
      socket.add(turn);
      put(ball(0.045), white, [0, 0, 0], turn);
      // As large as the picture model paints them. Larger ones would shrink in the moment in which the painted eyes take over.
      put(new THREE.SphereGeometry(0.0457, 32, 16, 0, Math.PI * 2, 0, 0.44), mat(this.look.eyes, 0.25), [0, 0, 0], turn).rotation.x = -Math.PI / 2;
      put(new THREE.SphereGeometry(0.0461, 24, 12, 0, Math.PI * 2, 0, 0.26), mat('#0b0908', 0.12), [0, 0, 0], turn).rotation.x = -Math.PI / 2;
      // the evening sky in the eye: a small light that stays where it is when the eye turns
      const spark = put(ball(0.0046, 12), new THREE.MeshBasicMaterial({ color: '#ffe2c4' }), [0.0095, 0.0125, -0.0432], socket);
      spark.castShadow = false;
      spark.receiveShadow = false;
      const lid = (up) => {
        const g = new THREE.SphereGeometry(0.0492, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
        const m = put(g, bare, [0, 0, 0], socket);
        m.material.side = THREE.DoubleSide;
        m.userData.up = up;
        return m;
      };
      const [upper, lower] = [lid(true), lid(false)];
      // The edge of the upper lid is darker. Without it an eye that is closed would only be a ball.
      const edge = put(new THREE.TorusGeometry(0.0493, 0.0014, 6, 48), mat('#4a2015', 0.8, { name: 'edge of a lid' }), [0, 0, 0], upper);
      edge.rotation.x = Math.PI / 2;
      const brow = put(new THREE.CapsuleGeometry(0.0095, 0.064, 6, 14), hair, [0, 0.06, -0.029], socket, [1, 1, 0.8]);
      brow.rotation.set(0, -s * 0.3, Math.PI / 2); // along the forehead
      const eye = { s, socket, turn, upper, lower, brow, spark };
      socket.traverse((m) => { if (m.isMesh) m.name = 'face'; });
      for (const m of [upper, lower, edge]) m.userData.shuts = true; // what makes an eye look larger or smaller
      brow.userData.brow = true;
      return eye;
    });
    // Lips are skin too: by themselves they would be too small to tell what colour a painting gives them.
    this.lips = new THREE.Mesh(new THREE.BufferGeometry(), mat('#b3674f', 0.55, { name: 'bare skin' }));
    this.lips.castShadow = false;
    this.lips.name = 'face'; // what looks different from one moment to the next, see paint.js
    this.inside = put(ball(1, 20), mat('#2a0c0a', 0.9), [0, -0.098, faceAt(0, -0.098) + 0.003], head, [0.03, 0.01, 0.02]);
    this.inside.castShadow = false;
    this.inside.name = 'face';
    for (const m of [this.lips, this.inside]) m.userData.mouth = true;
    head.add(this.lips);

    // ---------- Cap and hair in front ----------
    if (this.look.cap && knitted) {
      // Wool: higher than a cap with a peak, ribs all around, and a rolled edge.
      const wool = mat(this.look.cap, 0.95, { side: THREE.DoubleSide });
      const dome = new THREE.SphereGeometry(0.186, 72, 30, 0, Math.PI * 2, 0, Math.PI / 2 + 0.06);
      const p = dome.attributes.position;
      for (let i = 0; i < p.count; i += 1) {
        const a = Math.atan2(p.getZ(i), p.getX(i));
        const k = 1 + 0.012 * Math.cos(a * 36) * Math.min(1, Math.hypot(p.getX(i), p.getZ(i)) / 0.08);
        p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
      }
      dome.computeVertexNormals();
      put(dome, wool, [0, 0, 0], cap, [0.99, 1.06, 1.03]);
      put(new THREE.CylinderGeometry(0.189, 0.193, 0.066, 72, 1, true), mat(new THREE.Color(this.look.cap).multiplyScalar(0.82), 0.95, { side: THREE.DoubleSide }), [0, 0.01, 0], cap, [0.99, 1, 1.03]);
      put(ball(0.036), wool, [0, 0.214, 0], cap);
    } else if (this.look.cap) {
      const felt = mat(this.look.cap, 0.86, { side: THREE.DoubleSide });
      put(new THREE.SphereGeometry(0.183, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2 + 0.06), felt, [0, 0, 0], cap, [0.985, 0.78, 1.03]);
      put(new THREE.TorusGeometry(0.181, 0.008, 10, 64), felt, [0, -0.004, 0], cap, [0.985, 1.03, 1.4]).rotation.x = Math.PI / 2;
      put(ball(0.014), felt, [0, 0.143, 0], cap, [1, 0.5, 1]);
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const seam = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(Math.cos(a) * 0.181, 0, Math.sin(a) * 0.19), V(Math.cos(a) * 0.165, 0.132, Math.sin(a) * 0.172), V(0, 0.145, 0)), 16, 0.0022, 5);
        put(seam, mat(new THREE.Color(this.look.cap).multiplyScalar(0.6), 0.9), [0, 0, 0], cap);
      }
      const shade = new THREE.CylinderGeometry(0.125, 0.125, 0.012, 40, 1, false, 0, Math.PI);
      const way = this.look.capBack ? 1 : -1;
      const brim = put(shade, felt, [0, way > 0 ? -0.012 : 0.004, way * 0.16], cap, [1, 1, 0.92]);
      brim.rotation.set(0, way > 0 ? -Math.PI / 2 : Math.PI / 2, way > 0 ? -0.1 : -0.32, 'YXZ'); // a little down, away from the head
    }
    // A tuft that comes out in the middle, below the edge, and ends above the brows also when they go up. Hair that lies over a brow makes one
    // dark shape with it, and the picture model then paints two brows and no hair, or the other way round.
    for (const [x, long, thick, lean] of !this.look.tuft ? [] : [[-0.027, 0.034, 0.0095, 0.08], [-0.0165, 0.048, 0.0125, 0.16], [-0.004, 0.053, 0.013, 0.2], [0.0075, 0.041, 0.0115, 0.26], [0.0165, 0.027, 0.0085, 0.3]]) {
      const way = (u) => {
        const [a, b] = [x + long * lean * u ** 1.6, 0.144 - long * u ** 1.3];
        return V(a, b, faceAt(a, Math.min(b, 0.13)) - 0.004 - 0.021 * Math.sin(2.4 * u));
      };
      const lock = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map(way)), 16, thick, 10);
      const p = lock.attributes.position;
      for (let r = 0; r <= 16; r += 1) {
        const f = (1 - (r / 16) ** 1.9) * 0.97 + 0.03; // thinner towards its end
        const mid = V();
        for (let q = 0; q < 10; q += 1) mid.add(V().fromBufferAttribute(p, r * 11 + q));
        mid.multiplyScalar(0.1);
        for (let q = 0; q <= 10; q += 1) {
          const v = V().fromBufferAttribute(p, r * 11 + q).sub(mid).multiplyScalar(f).add(mid);
          p.setXYZ(r * 11 + q, v.x, v.y, v.z);
        }
      }
      lock.computeVertexNormals();
      put(lock, hair, [0, 0, 0], head).name = 'tuft';
    }

    // ---------- Arms and legs ----------
    const [UP, LOW] = [0.225, 0.215];
    this.reach = [UP, LOW];
    const arm = (seed) =>
      limb({ upper: UP, lower: LOW, seed, tint: '#ffffff', kind: this.look.shirt, rings: 60, sides: 32, weave: [2, 5], radius: (u) => [mix(0.07, 0.046, u) + (u > 0.93 ? 0.004 : 0), mix(0.07, 0.046, u) + (u > 0.93 ? 0.004 : 0)], folds: (u) => (u > 0.92 ? 0.001 : 0.004 + 0.008 * Math.exp(-(((u - 0.52) / 0.12) ** 2))) });
    this.arms = { right: arm(4), left: arm(9) };
    this.hands = { right: new Hand('right', { tone: this.tone() }), left: new Hand('left', { tone: this.tone() }) };
    for (const s of ['right', 'left']) this.root.add(this.arms[s].object, this.hands[s].object);
    const leg = (seed) => limb({ upper: 0.36, lower: 0.36, seed, kind: 'denim', tint: this.look.trousers, rings: 50, sides: 28, radius: (u) => [mix(0.1, 0.07, ease(u * 1.6)), mix(0.1, 0.07, ease(u * 1.6))], folds: (u) => 0.004 + 0.008 * Math.exp(-(((u - 0.5) / 0.1) ** 2)) });
    this.legs = [leg(2), leg(6)];
    for (const l of this.legs) this.root.add(l.object);
    this.legs[0].set(V(0.09, 0.02, 0), V(0.11, 0.05, -0.34), V(0.12, -0.24, -0.52), V(0, 0.5, -1));
    this.legs[1].set(V(-0.09, 0.02, 0), V(-0.11, 0.05, -0.34), V(-0.12, -0.24, -0.52), V(0, 0.5, -1));
    this.mouth(0, 0);
  }

  tone() {
    const c = new THREE.Color(this.look.skin);
    return ['r', 'g', 'b'].map((k) => Math.round(255 * c[k] ** (1 / 2.2)));
  }

  mouth(smile, open) {
    const key = `${smile.toFixed(2)},${open.toFixed(2)}`;
    if (key === this.said) return;
    this.said = key;
    const pts = (low) =>
      Array.from({ length: 9 }, (_, i) => {
        const u = (i / 8) * 2 - 1;
        const wide = 0.047 + 0.012 * Math.max(0, smile) - 0.012 * open;
        const x = u * wide;
        const y = -0.1 + smile * 0.02 * (u * u - 0.35) + (low ? -1 : 1) * open * 0.034 * (1 - u * u);
        return V(x, y, faceAt(x, y) - 0.003); // on the face, or they stand out from it when he is seen from the side
      });
    const parts = [pts(false), pts(true)].map((p) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 24, 0.0062, 8));
    const pos = [];
    const nor = [];
    const index = [];
    for (const g of parts) {
      const from = pos.length / 3;
      pos.push(...g.attributes.position.array);
      nor.push(...g.attributes.normal.array);
      for (const i of g.index.array) index.push(from + i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(index);
    this.lips.geometry.dispose();
    this.lips.geometry = g;
    this.inside.visible = open > 0.03;
    this.inside.scale.set(0.043 - 0.01 * open, 0.031 * open + 0.001, 0.008);
  }

  // Everything about the person at a moment. face: like MOODS. head and eyes: degrees, right and up are more.
  // hands: { right: { at: [x, y, z] in its own space, pose, back }, left }
  // twist: how far the shoulders are turned, in degrees.
  set({ t = 0, lean = 0, tilt = 0, twist = 0, head = {}, eyes = {}, face: f = MOODS.calm, hands = {}, breath = 1, blink = 0, sigh = 0 } = {}) {
    const air = 0.5 - 0.5 * Math.cos((Math.PI * 2 * t) / 3.4 + 1);
    const chest = 1 + 0.012 * air * breath + 0.02 * sigh;
    this.trunk.rotation.set(-(lean + 0.5 * drift(t * 0.7, 2)) * RAD, -twist * RAD, tilt * RAD);
    this.trunk.scale.set(chest, 1 + 0.006 * air * breath, chest);
    this.neck.rotation.set(((head.pitch || 0) + 0.8 * drift(t * 0.9, 4)) * RAD, -((head.yaw || 0) + 0.9 * drift(t * 0.7, 6)) * RAD, -((head.roll || 0) + 0.7 * drift(t * 0.6, 8)) * RAD, 'YXZ');
    const shut = clamp(blink * 1.1);
    for (const e of this.eyes) {
      e.turn.rotation.set((eyes.pitch || 0) * RAD, -((eyes.yaw || 0) - e.s * 6) * RAD, 0, 'YXZ');
      // Two half shells, like a visor: the edge of the upper one goes up as the eye opens, the lower one a little down.
      const open = f.lid * (1 - shut) - 0.02;
      e.upper.rotation.x = (mix(-15, 40, clamp(open, 0, 1.15)) - 4 * ease((shut - 0.8) / 0.2)) * RAD; // closed, it lies over the lower one
      e.spark.visible = open > 0.55;
      e.lower.rotation.x = Math.PI - mix(14, 40, clamp(open * 0.95 - 0.38 * Math.max(0, f.smile))) * RAD;
      e.brow.position.y = 0.0555 + 0.012 * f.brow - 0.006 * shut;
      e.brow.position.z = -0.029 + 0.003 * f.brow;
      e.brow.rotation.z = Math.PI / 2 + e.s * (-0.34 * f.worry + 0.1);
      e.brow.position.x = e.s * (0.005 - 0.004 * f.worry);
    }
    this.mouth(f.smile, clamp(f.open));
    this.root.updateMatrixWorld(true);
    const back = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const trunk = new THREE.Matrix4().multiplyMatrices(back, this.trunk.matrixWorld);
    for (const name of ['right', 'left']) {
      const s = name === 'right' ? 1 : -1;
      const job = hands[name] || { at: [s * 0.2, -0.02, -0.18], pose: 'loose' };
      const from = V(s * 0.178, 0.355, 0.005).applyMatrix4(trunk);
      const { joint, end } = between(from, V(...job.at), this.reach[0], this.reach[1], V(...(job.pole || [s * 0.8, -0.75, 0.25])));
      const along = end.clone().sub(joint).normalize();
      const up = V(...(job.back || [s * 0.45, 0.9, 0]));
      up.addScaledVector(along, -up.dot(along)).normalize();
      this.arms[name].set(from, joint, end, up);
      const y = along.clone().negate();
      const x = up.clone().multiplyScalar(s);
      const m = new THREE.Matrix4().makeBasis(x, y, V().crossVectors(x, y)).setPosition(end);
      if (job.turn) m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...job.turn.map((v) => v * RAD))));
      this.hands[name].object.matrix.copy(m).scale(V(1.12, 1.0, 1.12));
      const pose = typeof job.pose === 'string' ? HANDS[job.pose] : job.pose || HANDS.loose;
      this.hands[name].pose(job.close === undefined ? pose : mixPose(HANDS.loose, pose, job.close));
    }
  }

  // Where the eyes are, in the world.
  eyePoint() {
    this.root.updateMatrixWorld(true);
    return V(0, 0.045, -0.17).applyMatrix4(this.head.matrixWorld).toArray();
  }
}

// ---------- A little play for the person ----------
// acts: [{ at, over, mood, lean, head: { yaw, pitch, roll }, eyes: 'viewer' | { yaw, pitch }, hands, sigh }], in order. Each one starts from wherever the one before was.
const KEYS = ['lid', 'brow', 'worry', 'smile', 'open'];
export function planActs(acts, { seed = 3, seconds = 60 } = {}) {
  const list = [...acts].sort((a, b) => a.at - b.at);
  // Blinks: every few seconds, and always when the head turns quickly.
  const blinks = [];
  for (let t = 0.9 + chance(seed) * 1.6, i = 0; t < seconds; i += 1) {
    blinks.push(t);
    t += 2.3 + chance(seed * 7 + i) * 2.9;
  }
  for (const a of list) if (a.blink !== false && a.eyes === 'viewer' && a.at > 0) blinks.push(a.at + 0.12);
  // toViewer: where the viewer's eyes are, seen from the person, as { yaw, pitch } in degrees.
  return (t, toViewer = { yaw: 0, pitch: 0 }) => {
    const state = { mood: { ...MOODS.calm }, lean: 0, tilt: 0, twist: 0, head: { yaw: 0, pitch: 0, roll: 0 }, eyes: { yaw: 0, pitch: 0 }, hands: {}, sigh: 0 };
    for (const a of list) {
      if (t < a.at && a !== list[0]) break;
      const u = a === list[0] ? 1 : reachEase((t - a.at) / (a.over ?? 0.6));
      const quick = a === list[0] ? 1 : reachEase((t - a.at) / Math.min(0.16, a.over ?? 0.6)); // the eyes go first
      if (a.mood) for (const k of KEYS) state.mood[k] = mix(state.mood[k], (MOODS[a.mood] || a.mood)[k], reachEase((t - a.at - (a.late || 0)) / (a.faceOver ?? a.over ?? 0.6)) * (a === list[0] ? 0 : 1) + (a === list[0] ? 1 : 0));
      for (const k of ['lean', 'tilt', 'sigh']) if (a[k] !== undefined) state[k] = mix(state[k], a[k], u);
      if (a.head) {
        // Who is looked at from the side or from behind is followed with the shoulders too. more: a nod or a shake of the head on top.
        const follows = a.head === 'viewer' || a.head.viewer;
        const more = follows && a.head !== 'viewer' ? a.head : {};
        const shoulders = follows ? Math.sign(toViewer.yaw) * clamp(Math.abs(toViewer.yaw) - 66, 0, 38) : 0;
        const h = follows ? { yaw: clamp((toViewer.yaw - shoulders) * 0.86, -78, 78) + (more.yaw ?? 0), pitch: toViewer.pitch * 0.7 + (more.pitch ?? 0) } : a.head;
        for (const k of ['yaw', 'pitch', 'roll']) if (h[k] !== undefined) state.head[k] = mix(state.head[k], h[k], u);
        state.twist = mix(state.twist, shoulders, u);
      }
      if (a.eyes) {
        const e = a.eyes === 'viewer' ? { yaw: clamp(toViewer.yaw - state.head.yaw - state.twist, -34, 34), pitch: clamp(toViewer.pitch - state.head.pitch, -22, 22) } : a.eyes;
        for (const k of ['yaw', 'pitch']) if (e[k] !== undefined) state.eyes[k] = mix(state.eyes[k], e[k], quick);
      }
      for (const [side, h] of Object.entries(a.hands || {})) {
        const was = state.hands[side] || { ...h, much: 0 }; // it comes from the wheel, and goes back there when much is 0 again
        state.hands[side] = {
          ...h,
          much: mix(was.much ?? 1, h.much ?? 1, u),
          at: was.at.map((v, i) => mix(v, h.at[i], u)),
          pose: mixPose(typeof was.pose === 'string' ? HANDS[was.pose] : was.pose || HANDS.loose, typeof h.pose === 'string' ? HANDS[h.pose] : h.pose || HANDS.loose, u),
          back: h.back,
        };
      }
    }
    let blink = 0;
    for (const b of blinks) if (t > b && t < b + 0.2) blink = Math.max(blink, Math.sin((Math.PI * (t - b)) / 0.2) ** 0.7);
    return { t, face: state.mood, lean: state.lean, tilt: state.tilt, twist: state.twist, head: state.head, eyes: state.eyes, hands: state.hands, sigh: state.sigh, blink };
  };
}
