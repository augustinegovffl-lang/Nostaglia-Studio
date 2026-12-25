// Flat things laid over a finished picture: a rubber stamp, and the picture itself turned into a printed photo.
// Like everything else they are worked out from the time alone.
import { clamp, mix, smooth } from './kit.js';
import { CAPTION } from './captions.js';

const RED = '#e2231a';
const sheet = (w, h) => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [Math.max(1, Math.round(w)), Math.max(1, Math.round(h))];
  return c;
};

// A stamp that comes down hard: { text, at, tint, y: the height of its middle, size, turn in degrees, until }. d: seconds since it hit.
export function drawStamp(g, { text = 'SOLD', tint = RED, y = 0.27, x = 0.5, size = 1, turn = -11 }, d, { W, H }) {
  if (d < 0) return;
  const tall = W * 0.17 * size;
  g.save();
  g.font = `900 ${tall}px ${CAPTION.font}`;
  const wide = Math.min(g.measureText(text).width, W * 0.8);
  const [w, h] = [wide + tall * 0.62, tall * 1.42];
  const hit = 1 + 1.15 * Math.exp(-d * 34);
  const shake = Math.exp(-d * 13) * W * 0.012;
  g.translate(W * x + shake * Math.sin(d * 88), H * y + shake * Math.cos(d * 73));
  g.rotate((turn * Math.PI) / 180);
  g.scale(hit, hit);
  g.globalAlpha = clamp(d / 0.03 + 0.25);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const box = (grow) => {
    g.beginPath();
    g.roundRect(-w / 2 - grow, -h / 2 - grow, w + 2 * grow, h + 2 * grow, tall * 0.16);
  };
  g.shadowColor = 'rgba(0,0,0,.42)';
  g.shadowBlur = tall * 0.14;
  g.shadowOffsetY = tall * 0.05;
  g.fillStyle = 'rgba(255,250,240,.93)';
  box(0);
  g.fill();
  g.shadowColor = 'transparent';
  g.strokeStyle = tint;
  g.lineWidth = tall * 0.1;
  box(-tall * 0.09);
  g.stroke();
  g.fillStyle = tint;
  g.fillText(text, 0, tall * 0.045, wide);
  g.restore();
}

// The whole picture freezes and becomes a photo on a dark table: { at, note, turn, zoom, x, y }. zoom: how much of the picture is on it.
export function drawPrint(g, picture, { note = '', turn = -5, zoom = 1.25, x = 0.5, y = 0.42 }, d, { W, H }) {
  const f = 1 - (1 - clamp(d / 0.34)) ** 3;
  const [w, h] = [W * 0.8, W * 0.94]; // of the paper
  const [edge, foot] = [W * 0.035, W * 0.15];
  const [iw, ih] = [w - 2 * edge, h - edge - foot];
  g.save();
  // The table: the same picture, dark and out of focus.
  const small = sheet(W / 40, H / 40);
  const s = small.getContext('2d');
  s.drawImage(picture, 0, 0, small.width, small.height);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(small, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1);
  g.fillStyle = `rgba(18,12,28,${0.62 * f})`;
  g.fillRect(0, 0, W, H);
  // It starts as big as the picture was, so the freeze is felt before the paper is seen.
  const grow = mix(W / iw, 1 + 0.02 * smooth(d / 2), f);
  g.translate(mix(0.5, 0.5, f) * W, mix(0.5, 0.41, f) * H);
  g.rotate(((turn * Math.PI) / 180) * f);
  g.scale(grow, grow);
  g.shadowColor = 'rgba(0,0,0,.6)';
  g.shadowBlur = W * 0.05;
  g.shadowOffsetY = W * 0.02;
  g.fillStyle = '#fbf8f0';
  g.fillRect(-w / 2, -h / 2, w, h);
  g.shadowColor = 'transparent';
  const cut = W / zoom;
  const tall = (cut * ih) / iw;
  g.drawImage(
    picture,
    clamp(W * x - cut / 2, 0, W - cut),
    clamp(H * y - tall / 2, 0, H - tall),
    cut,
    tall,
    -iw / 2,
    -h / 2 + edge,
    iw,
    ih,
  );
  if (note) {
    g.font = `900 ${foot * 0.5}px ${CAPTION.font}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#2b3a8c';
    g.fillText(note, 0, h / 2 - foot * 0.47, iw);
  }
  g.restore();
  const flash = Math.exp(-d * 13);
  if (flash > 0.01) {
    g.fillStyle = `rgba(255,255,255,${flash})`;
    g.fillRect(0, 0, W, H);
  }
}
