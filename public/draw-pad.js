// The picture that a scene begins with, to draw over what is wrong in it with the mouse or a finger. It is one surface for as long as the page is
// open, so news about the video don't take it away from under somebody's hand.
import { el } from './dom.js';
import { MOST } from './spots.js';

const BRUSH = 0.045; // half as wide as a line, a part of the width of the picture
const APART = BRUSH * 0.6;

// Whether a line goes around something and comes back to where it began. Then what is inside counts as well, like a circle around a thing.
export function insideOf(line, ratio) {
  const at = line.map(([x, y]) => [x, y / ratio]); // both as parts of the width
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const way = at.slice(1).reduce((sum, p, i) => sum + far(p, at[i]), 0);
  if (way < 6 * BRUSH || far(at[0], at.at(-1)) > Math.min(4 * BRUSH, way / 4)) return [];
  const within = (x, y) => at.reduce((odd, [ax, ay], i) => { const [bx, by] = at[(i + 1) % at.length]; return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd; }, false);
  const [xs, ys] = [0, 1].map((k) => at.map((p) => p[k]));
  const dots = [];
  for (let y = Math.min(...ys); y < Math.max(...ys); y += BRUSH) for (let x = Math.min(...xs); x < Math.max(...xs); x += BRUSH) if (within(x, y)) dots.push([x, y * ratio, BRUSH]);
  return dots;
}

// changed: called when a line is finished.
export function drawPad(changed) {
  const picture = el('img', { alt: '', draggable: false });
  const paint = el('canvas', { width: 540, height: 960 });
  const box = el('div', { class: 'pad' }, [picture, paint]);
  let spots = [];
  let line = null; // the dots of the line that is being drawn
  let ratio = 9 / 16;

  const put = (dots) => {
    const c = paint.getContext('2d');
    c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#d4ff00';
    for (const [x, y, r] of dots) { c.beginPath(); c.arc(x * paint.width, y * paint.height, r * paint.width, 0, 2 * Math.PI); c.fill(); }
  };
  const again = () => { paint.width = 540; put(spots); }; // a new width empties it
  picture.addEventListener('load', () => { ratio = picture.naturalWidth / picture.naturalHeight; paint.height = Math.round(540 / ratio); again(); });
  const add = (dots) => { const fit = dots.slice(0, Math.max(0, MOST - spots.length)); spots.push(...fit); put(fit); };

  function draw(e) {
    const { left, top, width, height } = paint.getBoundingClientRect();
    if (!width) return;
    const [x, y] = [(e.clientX - left) / width, (e.clientY - top) / height].map((n) => Math.min(1, Math.max(0, n)));
    const from = line.at(-1);
    const n = from ? Math.floor(Math.hypot(x - from[0], (y - from[1]) / ratio) / APART) : 1;
    const dots = Array.from({ length: n }, (_, i) => (from ? [from[0] + ((x - from[0]) * (i + 1)) / n, from[1] + ((y - from[1]) * (i + 1)) / n, BRUSH] : [x, y, BRUSH]));
    line.push(...dots);
    add(dots);
  }
  paint.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); line = []; draw(e); });
  addEventListener('pointermove', (e) => { if (line) draw(e); });
  for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => { if (!line) return; add(insideOf(line, ratio)); line = null; changed(); });

  return {
    box,
    // dots: what was drawn already. The same list gets the new ones.
    show(url, dots, alt = 'The picture that this scene begins with') {
      picture.alt = alt;
      const other = spots !== dots;
      spots = dots;
      if (picture.getAttribute('src') !== url) picture.src = url;
      if (other || !dots.length) again();
      return box;
    },
  };
}
