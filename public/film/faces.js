// Faces. A face is a list of numbers (how open the eyes are, how high the brows, how wide the mouth),
// so one feeling can melt into the next instead of jumping. It is drawn on a small canvas on the head.
import * as THREE from 'three';
import { clamp, hash, mix, smooth } from './kit.js';

const REST = {
  eye: 1,
  lid: 0,
  low: 0,
  arc: 0,
  ring: 0,
  lookX: 0,
  lookY: 0,
  browY: 0,
  browTilt: 0,
  browSkew: 0,
  smile: 0.25,
  open: 0,
  round: 0,
  wide: 1,
  teeth: 0,
  skew: 0,
  blush: 0,
  tears: 0,
  flow: 0, // how far the tears have run, from 0 to 1 and again
  sweat: 0,
  wobble: 0,
  clench: 0,
  puff: 0,
};
// browTilt: + is angry, - is worried. browSkew: one brow up. smile: -1 to 1. arc: laughing eyes, drawn as ^ ^.
export const FEELINGS = {
  calm: {},
  deadpan: { lid: 0.3, smile: 0, browY: -4 },
  happy: { smile: 0.75, open: 0.45, teeth: 1, browY: 10, low: 0.12 },
  smile: { smile: 0.8, browY: 6, low: 0.1 },
  laugh: { arc: 1, smile: 0.95, open: 0.95, teeth: 1, browY: 16 },
  grin: { smile: 0.9, clench: 0.8, browY: 6, low: 0.2 },
  sweet: { arc: 0.9, smile: 0.9, browY: 14, blush: 0.6 },
  proud: { arc: 0.75, smile: 0.7, browY: 14, skew: 0.2 },
  smug: { lid: 0.42, smile: 0.55, skew: 0.55, browSkew: 1, browTilt: 0.1 },
  sleepy: { lid: 0.62, smile: -0.05, browY: -2, browTilt: -0.12 },
  asleep: { lid: 1, smile: 0, open: 0.26, round: 0.9, wide: 0.36, browY: 6, browTilt: -0.1 },
  bored: { lid: 0.52, smile: -0.12, browY: -6 },
  shocked: { eye: 1.42, ring: 1, browY: 34, browTilt: -0.12, open: 0.72, round: 1, smile: 0, wide: 0.52 },
  scared: { eye: 1.25, ring: 0.8, browY: 24, browTilt: -0.42, smile: -0.35, clench: 1, sweat: 1, wide: 0.95 },
  scream: { eye: 1.35, ring: 1, browY: 30, browTilt: -0.35, open: 1.25, round: 0.45, smile: -0.1, teeth: 1, sweat: 1, wide: 0.92 },
  panic: { eye: 1.3, ring: 1, browY: 30, browTilt: -0.45, open: 0.9, round: 0.2, smile: -0.4, teeth: 1, sweat: 1 },
  worried: { browY: 10, browTilt: -0.4, smile: -0.35, sweat: 0.6 },
  sad: { browY: 6, browTilt: -0.45, smile: -0.7, lid: 0.16, wide: 0.8 },
  cry: { arc: -1, browY: 6, browTilt: -0.5, smile: -0.8, open: 0.8, tears: 1, teeth: 0.6 },
  angry: { browY: -10, browTilt: 0.44, smile: -0.5, lid: 0.18, low: 0.12 },
  furious: { browY: -12, browTilt: 0.55, smile: -0.5, clench: 1, lid: 0.12, blush: 0.8 },
  yell: { browY: -8, browTilt: 0.5, smile: -0.25, open: 1.1, teeth: 1, lid: 0.08 },
  stern: { browY: -8, browTilt: 0.26, smile: -0.3, lid: 0.2 },
  suspicious: { lid: 0.46, low: 0.3, browY: -8, browTilt: 0.18, browSkew: 0.8, smile: -0.2, skew: -0.4 },
  confused: { browSkew: 1.3, browY: 8, wobble: 1, smile: 0, eye: 1.06, skew: 0.2 },
  dizzy: { wobble: 1, ring: 1, eye: 1.2, browY: 14 },
  puffed: { puff: 1, blush: 1, round: 1, open: 0.12, wide: 0.3, browY: 14, browTilt: -0.2, smile: 0 },
  huss: { blush: 1, round: 0.8, open: 0.5, wide: 0.5, browY: 22, browTilt: -0.24, smile: 0, sweat: 0.8 },
  hopeful: { eye: 1.2, browY: 20, browTilt: -0.3, smile: 0.6, low: 0.1 },
  wise: { lid: 0.44, smile: 0.35, browY: 4 },
  yawn: { lid: 0.86, open: 1.15, round: 0.75, wide: 0.66, browY: 18, browTilt: -0.2, smile: 0 },
  sneeze: { arc: -1, browY: -6, browTilt: 0.3, open: 0.62, teeth: 1, smile: -0.2, blush: 0.8 },
};
export const feeling = (name, more) => ({ ...REST, ...FEELINGS[name], ...more });
export const blendFeelings = (a, b, p) => {
  if (p <= 0) return a;
  if (p >= 1) return b;
  const out = {};
  for (const k of Object.keys(REST)) out[k] = mix(a[k], b[k], p);
  return out;
};

const INK = '#241d28';
// A patch of colour with a soft edge: the same shape a few times, each one a little smaller.
function soft(g, [x, y, w, h], round, tint, layers, step) {
  g.fillStyle = tint;
  for (let i = 0; i < layers; i += 1) {
    const d = i * step;
    g.beginPath();
    g.roundRect(x + d, y + d, w - 2 * d, h - 2 * d, Math.max(8, round - d * 0.6));
    g.fill();
  }
}
export function drawFace(canvas, style, f) {
  const g = canvas.getContext('2d');
  const S = canvas.width / 512;
  g.setTransform(S, 0, 0, S, 0, 0);
  g.clearRect(0, 0, 512, 512);
  g.lineCap = g.lineJoin = 'round';
  const oval = (x, y, w, h, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.ellipse(x, y, Math.max(0.1, w / 2), Math.max(0.1, h / 2), 0, 0, Math.PI * 2);
    g.fill();
  };
  const line = (path, thick, ink = INK) => {
    g.strokeStyle = ink;
    g.lineWidth = thick;
    g.stroke(new Path2D(path));
  };
  const dots = style.eyes === 'dots';
  const gap = style.gap ?? (dots ? 50 : 88);
  const eyeY = style.eyeY ?? 214;
  const [ew, eh] = style.eyeSize ?? (dots ? [38, 48] : [50, 84]);
  // Cheeks first, underneath everything.
  if (f.blush > 0.02 || style.freckles)
    for (const s of [-1, 1]) {
      if (f.blush > 0.02)
        soft(
          g,
          [256 + s * (f.puff ? 178 : 160) - 57, 281 - f.puff * 10, 114, 84 + f.puff * 22],
          32,
          `rgba(236,74,70,${0.2 * f.blush})`,
          4,
          5,
        );
      if (style.freckles)
        for (const [x, y] of [
          [-20, 0],
          [4, -10],
          [24, 4],
          [0, 14],
        ])
          oval(256 + s * 138 + x, 296 + y, 9, 9, 'rgba(150,84,48,.55)');
    }
  if (f.tears > 0.05) for (const s of [-1, 1]) weep(g, f, [256 + s * (gap + (dots ? 4 : 12)), eyeY + 12], 256 + s * (dots ? 138 : 152));
  // Eyes
  if (style.eyes !== 'shades')
    for (const s of [-1, 1]) {
      const x = 256 + s * gap;
      const crooked =
        style.eyes === 'silly' ? { size: s < 0 ? 1.12 : 0.82, look: s < 0 ? [-0.55, -0.4] : [0.6, 0.45] } : { size: 1, look: [0, 0] };
      const size = f.eye * crooked.size;
      const y = eyeY + (style.eyes === 'silly' ? s * 8 : 0);
      if (Math.abs(f.arc) > 0.55) {
        const r = dots ? 27 : 40;
        const up = f.arc > 0 ? -1 : 1;
        line(`M ${x - r} ${y - up * r * 0.42} L ${x} ${y + up * r * 0.5} L ${x + r} ${y - up * r * 0.42}`, dots ? 14 : 17);
        continue;
      }
      const shut = clamp(f.lid + f.low * 0.6);
      if (shut > 0.93) {
        line(`M ${x - ew * 0.6} ${y + 6} Q ${x} ${y + 18} ${x + ew * 0.6} ${y + 6}`, dots ? 12 : 15);
        continue;
      }
      const white = style.eyes === 'silly' || (!dots && (f.ring > 0.3 || style.whites));
      const [w, h] = white ? [102 * size, 112 * size] : [ew * size, eh * size];
      const [lx, ly] = [f.lookX + crooked.look[0], f.lookY + crooked.look[1]];
      g.save();
      g.beginPath();
      const lidY = y - h / 2 - 8 + (h + 16) * f.lid;
      const lowY = y + h / 2 + 8 - (h + 16) * f.low;
      g.rect(x - w, lidY, w * 2, Math.max(0, lowY - lidY));
      g.clip();
      if (white) {
        oval(x, y, w + 15, h + 15, INK);
        oval(x, y, w, h, '#fffdf7');
        const p = style.eyes === 'silly' ? 0.4 : mix(0.62, 0.36, f.ring);
        const [px, py] = [x + lx * w * 0.24, y + ly * h * 0.24];
        oval(px, py, w * p, h * p, INK);
        oval(px + w * 0.07, py - h * 0.08, w * p * 0.32, h * p * 0.32, '#fff');
      } else {
        const [px, py] = [x + lx * (dots ? 13 : 16), y + ly * 13];
        oval(px, py, w, h, style.iris || INK);
        if (!dots) oval(px + w * 0.16, py - h * 0.22, w * 0.32, h * 0.28, '#fff');
      }
      g.restore();
      if (f.lid > 0.06) line(`M ${x - w * 0.62} ${lidY} L ${x + w * 0.62} ${lidY}`, dots ? 11 : 13);
      if (f.low > 0.2) line(`M ${x - w * 0.42} ${lowY} Q ${x} ${lowY - 5} ${x + w * 0.42} ${lowY}`, 8);
      if (style.lashes) line(`M ${x + s * w * 0.5} ${lidY + 12} l ${s * 20} -12`, 9);
    }
  // Brows
  if (style.eyes !== 'shades' || f.browY > 12)
    for (const s of [-1, 1]) {
      const x = 256 + s * (gap + (dots ? 14 : 4));
      const y = (style.browAt ?? (dots ? 148 : 128)) - f.browY - f.browSkew * (s > 0 ? 20 : -4) + (style.eyes === 'silly' ? s * 14 : 0);
      const w = style.browWide ?? (dots ? 64 : 76);
      const tilt = (f.browTilt + (dots && f.browTilt === 0 ? -0.1 : 0)) * s;
      g.save();
      g.translate(x, y);
      g.rotate(-tilt);
      const thick = style.browThick ?? 17;
      line(`M ${-w / 2} 4 Q 0 ${-9 - Math.max(0, f.browY) * 0.12} ${w / 2} 4`, thick, style.brow || INK);
      g.restore();
    }
  mouth(g, style, f, oval, line);
  if (f.sweat > 0.1)
    for (const [x, y, k] of [
      [436, 118, 1],
      [470, 176, 0.72],
    ]) {
      g.save();
      g.globalAlpha = Math.min(1, f.sweat);
      g.fillStyle = '#8fd4ff';
      g.strokeStyle = '#4b9ed6';
      g.lineWidth = 5;
      const d = new Path2D(
        `M ${x} ${y - 28 * k} Q ${x + 22 * k} ${y + 4 * k} ${x} ${y + 18 * k} Q ${x - 22 * k} ${y + 4 * k} ${x} ${y - 28 * k}`,
      );
      g.fill(d);
      g.stroke(d);
      g.restore();
    }
  if (style.stubble) soft(g, [96, 322, 320, 164], 62, 'rgba(70,56,52,.034)', 7, 10);
  if (style.wrinkles)
    for (const s of [-1, 1]) {
      line(`M ${256 + s * 176} 250 q ${s * 14} 10 ${s * 6} 26`, 6, 'rgba(120,70,50,.5)');
      line(`M ${256 + s * 118} 330 q ${s * 18} 22 ${s * 6} 50`, 7, 'rgba(120,70,50,.45)');
    }
}

// A stream of tears from one eye, past the corner of the mouth and down to the chin. The light in it runs down.
function weep(g, f, [x, y], side) {
  const path = new Path2D(`M ${x} ${y} C ${x} ${y + 62} ${side} ${y + 48} ${side} ${y + 138} L ${side} 540`);
  g.save();
  g.beginPath();
  g.rect(0, 0, 512, mix(y, 520, clamp(f.tears)));
  g.clip();
  for (const [ink, thick] of [
    ['#4b9ed6', 42],
    ['#8fd4ff', 31],
  ]) {
    g.strokeStyle = ink;
    g.lineWidth = thick;
    g.stroke(path);
  }
  g.strokeStyle = 'rgba(255,255,255,.9)';
  g.lineWidth = 8;
  g.setLineDash([44, 64]);
  g.lineDashOffset = -108 * f.flow;
  g.translate(-5, 0);
  g.stroke(path);
  g.restore();
}

function mouth(g, style, f, oval, line) {
  const cx = 256 + f.skew * 26;
  const y = style.mouthY ?? (style.eyes === 'dots' ? 348 : 366);
  const half = (style.mouthWide ?? (style.eyes === 'dots' ? 100 : 84)) * f.wide * mix(1, 0.62, f.round);
  const buck = style.buck;
  const curve = f.smile * 34;
  const tilt = f.skew * 14;
  const [lx, rx] = [cx - half, cx + half];
  const [ly, ry] = [y - curve * 0.55 + tilt, y - curve * 0.55 - tilt];
  if (f.wobble > 0.5) {
    const p = `M ${lx} ${y + 8} q ${half * 0.25} -34 ${half * 0.5} 0 t ${half * 0.5} 0 t ${half * 0.5} 0 t ${half * 0.5} -6`;
    line(p, 18);
    if (buck) teeth(g, cx, y - 6, 1);
    return;
  }
  const open = f.open;
  if (f.clench > 0.4 && open < 0.2) {
    const h = 50;
    g.fillStyle = '#fffdf7';
    g.strokeStyle = INK;
    g.lineWidth = 13;
    const bend = curve * 0.8;
    const p = new Path2D(
      `M ${lx} ${y - 20 - bend * 0.4} Q ${cx} ${y - 20 + bend * 0.7} ${rx} ${y - 20 - bend * 0.4} L ${rx - 6} ${y - 20 + h - bend * 0.2} Q ${cx} ${y - 20 + h + bend * 0.9} ${lx + 6} ${y - 20 + h - bend * 0.2} Z`,
    );
    g.fill(p);
    g.save();
    g.clip(p);
    for (let i = 1; i < 6; i += 1) line(`M ${lx + (i / 6) * half * 2} ${y - 60} v 130`, 6, 'rgba(36,29,40,.75)');
    g.restore();
    g.stroke(p);
    return;
  }
  if (open > 0.07) {
    const h = 118 * open;
    const p = new Path2D();
    if (f.round > 0.55) p.ellipse(cx, y + 6, Math.max(14, half * 0.78), Math.max(13, h * 0.62), 0, 0, Math.PI * 2);
    else {
      const lift = Math.max(0, f.smile);
      const sag = clamp((-f.smile - 0.5) / 0.3) * h; // a mouth that cries has its corners down
      const low = y + h - 0.16 * sag;
      const side = y + h * (0.55 + 0.3 * lift) + 0.34 * sag;
      p.moveTo(lx, ly + 0.5 * sag);
      p.quadraticCurveTo(cx, y + curve * 0.42 - (f.smile < 0 ? 26 * -f.smile : 0) - 0.5 * sag, rx, ry + 0.5 * sag);
      p.bezierCurveTo(rx + 2, side, cx + half * 0.6, low, cx, low);
      p.bezierCurveTo(cx - half * 0.6, low, lx - 2, side, lx, ly + 0.5 * sag);
    }
    g.fillStyle = '#54141f';
    g.fill(p);
    g.save();
    g.clip(p);
    oval(cx + 6, y + h * 0.98, half * 1.25, h * 0.72, '#ee6a78');
    if (f.teeth > 0.4 && !buck && f.round < 0.55) {
      g.fillStyle = '#fffdf7';
      g.beginPath();
      g.moveTo(lx - 10, ly - 30);
      g.lineTo(rx + 10, ry - 30);
      g.lineTo(rx, ry + 6);
      g.quadraticCurveTo(cx, y + curve * 0.42 + 40, lx, ly + 6);
      g.fill();
    }
    g.restore();
    g.strokeStyle = INK;
    g.lineWidth = 13;
    g.stroke(p);
    if (buck) teeth(g, cx, f.round > 0.55 ? y + 6 - h * 0.62 + 2 : y + curve * 0.2 - 6, 1);
    if (style.gapTooth && f.round < 0.55) {
      g.fillStyle = '#54141f';
      g.fillRect(cx + 10, y + curve * 0.2 - 2, 22, 32);
    }
    return;
  }
  line(`M ${lx} ${ly} Q ${cx} ${y + curve * 1.25} ${rx} ${ry}`, 18);
  if (Math.abs(f.smile) > 0.5) {
    line(`M ${lx - 6} ${ly - 11} q 2 10 12 15`, 11);
    line(`M ${rx + 6} ${ry - 11} q -2 10 -12 15`, 11);
  }
  if (buck) teeth(g, cx, y + curve * 0.34 + 1, 1);
}
function teeth(g, x, y, s) {
  g.lineWidth = 9;
  g.strokeStyle = INK;
  for (const o of [-46, 2]) {
    g.fillStyle = '#fffdf7';
    g.beginPath();
    g.roundRect(x + o * s, y, 43 * s, 62 * s, 9);
    g.fill();
    g.stroke();
  }
}

// The mouth moves in little beats while somebody talks.
export function talking(t, seed = 0) {
  const beat = t * 7.4 + seed;
  const i = Math.floor(beat);
  const f = beat - i;
  const a = hash(i * 3.7 + seed);
  const b = hash((i + 1) * 3.7 + seed);
  return { open: mix(a, b, smooth(f)) * 0.85 + 0.1, round: hash(i * 5.1 + seed) > 0.72 ? 0.7 : 0 };
}

export class Face {
  constructor(style, size = 512) {
    this.style = style;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = size;
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 8;
    this.material = new THREE.MeshStandardMaterial({
      map: this.map,
      transparent: true,
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.key = '';
  }
  show(f) {
    const key = Object.values(f)
      .map((v) => Math.round(v * 40))
      .join();
    if (key === this.key) return;
    this.key = key;
    drawFace(this.canvas, this.style, f);
    this.map.needsUpdate = true;
  }
}
