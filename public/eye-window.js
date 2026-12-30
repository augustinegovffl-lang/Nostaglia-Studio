// The window in which somebody shows the app where the eyes of a picture are: one click on every pupil. The app finds the rest by itself, and at once the
// eyes look around and blink, drawn the same way as in the finished video, so everybody can see whether it got them right. Only when it didn't, the lines
// can be moved by hand. Nothing here changes the picture, see public/composite/eyes.js.
import { createComposition } from './composite/engine.js';
import { boxOf, cleanEyes, MOST_EYES } from './composite/eyes.js';
import { clamp, focal } from './composite/moves.js';
import { el } from './dom.js';

const LONGEST = 3200; // points of the longer side in which the eyes are looked for
const VIEW = { horizon: 0.5, eye: 100, fov: 30 };
const ROUND = 8; // seconds in which they look everywhere once
const LOOKS = [{ t: 0.7, x: -1, y: 0 }, { t: 1.6, x: 1, y: 0 }, { t: 2.5, x: 0, y: -1 }, { t: 3.2, x: 0, y: 1 }, { t: 3.9, x: 0, y: 0 }, { t: 4.8, x: 0, y: 0, lid: 1 }, { t: 5.1, x: 0, y: 0 }, { t: 5.7, x: 0.7, y: 0, lid: 0.45 }, { t: 6.9 }];
const SVG = 'http://www.w3.org/2000/svg';
const shape = (tag, props = {}) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(props)) n.setAttribute(k, v); return n; };

// asset: a picture of the library, the way the page has it. Resolves when the window is closed: the eyes, or null when nothing should change.
export function eyeWindow({ asset, name = asset.name }) {
  const dialog = el('dialog', { class: 'card brush eyes' });
  const url = asset.urls.shown ?? asset.urls.original;
  const aspect = asset.width / asset.height;
  let eyes = structuredClone(asset.eyes ?? []);
  let engine = null;
  let finder = null; // what looks for them, and the points of the picture
  let where = { tall: 1, x: 0, y: 0 }; // how high the picture is on the screen, and where its corner is, in points of the screen
  let lines = false; // whether the lines are shown and can be moved
  let picking = false; // whether the next click is for the colour of the lids
  let busy = false;
  let answer = null;
  let started = performance.now();

  const canvas = el('canvas');
  const marks = shape('svg');
  const stage = el('div', { class: 'eye-stage' }, [canvas, marks]);
  const says = el('p', { class: 'brush-says', role: 'status' });
  const button = (textContent, onclick, props = {}) => el('button', { type: 'button', textContent, onclick, ...props });
  const done = button('Use these eyes', () => { answer = cleanEyes(eyes); dialog.close(); }, { class: 'primary' });
  const less = button('Take the last one away', () => { eyes.pop(); lay(); });
  const correct = button('Move the lines', () => { lines = !lines; picking = false; draw(); });
  const lids = button('Colour of the lids', () => { picking = !picking; draw(); });
  const byHand = button('Put an eye there by hand', () => { const [x, y] = missed; missed = null; add(plain(x, y)); lines = true; draw(); }, { hidden: true });
  let missed = null; // where nothing was found
  dialog.append(
    el('div', { class: 'between' }, [el('h2', { textContent: `Where are the eyes of ${name}?` }), el('div', { class: 'row tight' }, [button('Cancel', () => dialog.close(), { class: 'quiet' }), done])]),
    el('p', { class: 'hint', textContent: 'Click on the middle of each pupil. The app finds the rest by itself, and the eyes start to look around, so you can see whether it got them right. Your picture stays as it is.' }),
    el('div', { class: 'row' }, [less, correct, lids, byHand, el('span', { class: 'grow' }), button('Closer', () => zoom(1.6)), button('Further away', () => zoom(1 / 1.6)), button('All of it', () => whole())]),
    el('div', { class: 'brush-area' }, [stage, says]),
  );
  document.body.append(dialog);

  // ---------- Where the picture lies on the screen ----------
  const size = () => [Math.max(1, stage.clientWidth), Math.max(1, stage.clientHeight)];
  const toPicture = (e) => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left - where.x) / (where.tall * aspect), (e.clientY - r.top - where.y) / where.tall]; };
  const toScreen = (eye, [x, y]) => [where.x + (eye.x * aspect + x) * where.tall, where.y + (eye.y + y) * where.tall];
  function whole() {
    const [w, h] = size();
    const tall = Math.min(h, w / aspect) * 0.98;
    where = { tall, x: (w - tall * aspect) / 2, y: (h - tall) / 2 };
    draw();
  }
  // To begin with, only the upper part of somebody who stands upright: that is where a face is, and in a picture of a whole body a pupil is tiny.
  function face({ data, width, height }) {
    let [left, top, right, bottom] = [width, height, 0, 0];
    for (let y = 0; y < height; y += 4) for (let x = 0; x < width; x += 4) if (data[(y * width + x) * 4 + 3] > 127) { left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y); }
    if (bottom - top < 1.3 * (right - left)) return;
    const [w, h] = size();
    const tall = Math.min((0.96 * h) / ((0.45 * (bottom - top)) / height), (0.96 * w) / ((right - left) / height));
    where = { tall, x: w / 2 - ((left + right) / 2 / height) * tall, y: 0.02 * h - (top / height) * tall };
  }
  function zoom(by, at = size().map((v) => v / 2)) {
    const tall = clamp(where.tall * by, size()[1] * 0.3, size()[1] * 60);
    const k = tall / where.tall;
    where = { tall, x: at[0] - (at[0] - where.x) * k, y: at[1] - (at[1] - where.y) * k };
    draw();
  }
  // So near that the eyes can be seen well, with room beside them for the other one.
  function near() {
    const [w, h] = size();
    const boxes = eyes.map((eye) => { const [x, y, bw, bh] = boxOf(eye); return [eye.x * aspect + x, eye.y + y, bw, bh]; });
    const [left, top] = [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1]))];
    const [right, bottom] = [Math.max(...boxes.map((b) => b[0] + b[2])), Math.max(...boxes.map((b) => b[1] + b[3]))];
    const tall = Math.min((w * (eyes.length > 1 ? 0.6 : 0.2)) / (right - left), (h * 0.35) / (bottom - top));
    // Coming nearer is enough. Somebody who is nearer already stays there.
    if (where.tall > tall * 0.7 && where.tall < tall * 2.5) return;
    where = { tall, x: w / 2 - ((left + right) / 2) * tall, y: h / 2 - ((top + bottom) / 2) * tall };
  }

  // ---------- Drawing ----------
  // The picture stands one metre away, as high as it has to be on the screen.
  function plan() {
    const [w, h] = size();
    const metre = focal(VIEW) * h;
    const tall = where.tall / metre;
    return {
      seconds: ROUND, view: VIEW, camera: { kind: 'still' }, front: [], light: { side: 0, high: 45, shadow: 0, blur: 0, much: 0, bright: 0, warm: 0, haze: 0, grain: 0 }, background: { kind: 'colour', colour: '#2a2d30' },
      assets: { [asset.id]: { ...asset, kind: 'picture', made: undefined, urls: { original: url }, box: [0, 0, 1, 1], foot: { x: 0.5, y: 1 }, eyes } },
      things: [{ id: 'one', asset: asset.id, name, tall, keys: [{ t: 0, side: (where.x + (where.tall * aspect) / 2 - w / 2) / metre, far: 1, above: VIEW.eye - (where.y + where.tall - h / 2) / metre }], look: { asIs: true }, shadow: false, eyes: lines ? undefined : { keys: LOOKS } }],
    };
  }
  let laid = Promise.resolve();
  // The eyes have changed, so they are cut out once more.
  const lay = () => { laid = laid.then(async () => { if (!engine) return; await engine.lay(plan()); started = performance.now(); draw(); }).catch(problem); return laid; };
  function draw() {
    if (!engine) return;
    engine.set(plan());
    done.disabled = busy || (!eyes.length && !asset.eyes?.length);
    done.textContent = eyes.length === 1 ? 'Use this eye' : eyes.length || !asset.eyes?.length ? 'Use these eyes' : 'Use it without eyes';
    for (const b of [less, correct, lids]) b.hidden = !eyes.length;
    correct.setAttribute('aria-pressed', String(lines));
    correct.textContent = lines ? 'Try them out' : 'Move the lines';
    lids.setAttribute('aria-pressed', String(picking));
    byHand.hidden = !missed;
    stage.classList.toggle('picking', picking);
    says.textContent = busy ? 'Looking for the eye' : picking ? 'Click on the colour that the lids should have' : missed ? 'No eye found there. Click on the middle of the pupil once more' : lines ? 'Drag a dot where the line is wrong' : ['Click on the middle of a pupil', 'Now the other one, if it can be seen', ''][Math.min(2, eyes.length)];
    says.hidden = !says.textContent;
    overlay();
  }
  function problem(err) { says.textContent = err.message; says.hidden = false; says.classList.add('warn'); }
  function frame(now) {
    if (!dialog.isConnected) return;
    if (engine) engine.draw(((now - started) / 1000) % ROUND);
    requestAnimationFrame(frame);
  }

  // ---------- The lines around them, and the dots to move them ----------
  // What a dot does: takes the eye and how far it was dragged, in heights of the picture, and says what the eye is then.
  const stretched = (eye, axis, side, by) => {
    const all = eye.edge.map((p) => p[axis]);
    const middle = (Math.min(...all) + Math.max(...all)) / 2; // the iris of a sleepy eye can have its middle behind the lid
    const reach = Math.max(...all.map((v) => side * (v - middle)));
    const k = Math.max(0.15, (reach + side * by) / reach);
    return { ...eye, edge: eye.edge.map((p) => { const q = [...p]; if (side * (p[axis] - middle) > 0) q[axis] = middle + (p[axis] - middle) * k; return q; }) };
  };
  const furthest = (eye, axis, side) => eye.edge.reduce((a, p) => (side * p[axis] > side * a[axis] ? p : a));
  const DOTS = [
    ...[[0, -1], [0, 1], [1, -1], [1, 1]].map(([axis, side]) => ({ at: (eye) => furthest(eye, axis, side), move: (eye, d) => stretched(eye, axis, side, d[axis]) })),
    // The iris: its middle moves it, and the dot on its edge says how large it is. The opening stays where it is.
    { iris: true, at: () => [0, 0], move: (eye, [dx, dy]) => ({ ...eye, x: eye.x + dx / aspect, y: eye.y + dy, edge: eye.edge.map(([x, y]) => [x - dx, y - dy]) }) },
    { iris: true, at: (eye) => [eye.rx * 0.7071, eye.ry * 0.7071], move: (eye, [dx, dy]) => { const k = clamp(1 + (dx + dy) / (1.4142 * eye.rx), 0.2, 4); return { ...eye, rx: eye.rx * k, ry: eye.ry * k }; } },
  ];
  function overlay() {
    const [w, h] = size();
    marks.setAttribute('viewBox', `0 0 ${w} ${h}`);
    marks.replaceChildren();
    if (!lines) return;
    eyes.forEach((eye, i) => {
      marks.append(shape('polygon', { points: eye.edge.map((p) => toScreen(eye, p).map((v) => v.toFixed(1)).join(',')).join(' ') }));
      const [cx, cy] = toScreen(eye, [0, 0]);
      marks.append(shape('ellipse', { cx, cy, rx: eye.rx * where.tall, ry: eye.ry * where.tall }));
      DOTS.forEach((dot, k) => { const [x, y] = toScreen(eye, dot.at(eye)); marks.append(shape('circle', { cx: x, cy: y, r: 7, 'data-eye': i, 'data-dot': k, ...(dot.iris && { class: 'iris' }) })); });
    });
  }

  // ---------- Clicking and dragging ----------
  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    if (e.button || busy) return;
    e.preventDefault();
    stage.setPointerCapture(e.pointerId);
    const { eye, dot } = e.target.dataset ?? {};
    drag = { from: [e.clientX, e.clientY], where: { ...where }, moved: false, ...(eye !== undefined && { eye: Number(eye), dot: DOTS[Number(dot)], was: structuredClone(eyes[Number(eye)]) }) };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const [dx, dy] = [e.clientX - drag.from[0], e.clientY - drag.from[1]];
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    if (drag.dot) eyes[drag.eye] = drag.dot.move(drag.was, [dx / where.tall, dy / where.tall]); else where = { ...drag.where, x: drag.where.x + dx, y: drag.where.y + dy };
    draw();
  });
  stage.addEventListener('pointerup', (e) => {
    const was = drag;
    drag = null;
    if (!was) return;
    if (was.moved) { if (was.dot) lay(); return; }
    if (was.dot) return;
    const at = toPicture(e);
    if (at.some((v) => v < 0 || v > 1)) return;
    if (picking) colourAt(...at); else look(...at);
  });
  stage.addEventListener('pointercancel', () => { if (drag?.dot) eyes[drag.eye] = drag.was; drag = null; draw(); });
  // Two fingers on a trackpad: moving, and coming closer.
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * 0.01), [e.clientX - r.left, e.clientY - r.top]); else { where.x -= e.deltaX; where.y -= e.deltaY; draw(); }
  }, { passive: false });

  async function ready() {
    finder ??= (async () => {
      const { findEye } = await import('./composite/find-eyes.js');
      const image = new Image();
      image.src = url;
      await image.decode();
      const s = Math.min(1, LONGEST / Math.max(image.naturalWidth, image.naturalHeight));
      const small = el('canvas', { width: Math.max(1, Math.round(image.naturalWidth * s)), height: Math.max(1, Math.round(image.naturalHeight * s)) });
      const pen = small.getContext('2d', { willReadFrequently: true });
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(image, 0, 0, small.width, small.height);
      return { findEye, pixels: pen.getImageData(0, 0, small.width, small.height) };
    })();
    return finder;
  }
  async function look(x, y) {
    busy = true;
    missed = null;
    draw();
    try {
      const { findEye, pixels } = await ready();
      await new Promise((go) => { setTimeout(go, 30); }); // so that the page can say what it is doing
      const found = findEye(pixels, x, y);
      if (found) add(found); else { missed = [x, y]; closer(x, y); }
    } catch (err) { problem(err); } finally { busy = false; draw(); }
  }
  // Beside a small pupil it is easy to miss, so the next click is made from nearer by.
  function closer(x, y) {
    const [w, h] = size();
    const tall = Math.max(where.tall, Math.min(where.tall * 2.2, 6 * asset.height)); // but not so near that one point of it is more than a few on the screen
    where = { tall, x: w / 2 - x * aspect * tall, y: h / 2 - y * tall };
  }
  // Somebody who clicks on an eye that is there already wants it looked at once more.
  function add({ sure, ...eye }) {
    const same = eyes.findIndex((e) => { const [bx, by, bw, bh] = boxOf(e); const [x, y] = [(eye.x - e.x) * aspect, eye.y - e.y]; return x > bx && x < bx + bw && y > by && y < by + bh; });
    if (same >= 0) eyes[same] = { ...eye, ...(eyes[same].lid && { lid: eyes[same].lid }) }; else eyes = [...eyes, { ...eye, ...(eyes[0]?.lid && { lid: eyes[0].lid }) }].slice(-MOST_EYES);
    near();
    lay();
  }
  // An eye that the app can't find: as large as the others, or as it would usually be here.
  function plain(x, y) {
    const like = eyes[0];
    const r = like ? (like.rx + like.ry) / 2 : clamp((0.02 * size()[1]) / where.tall, 0.002, 0.1);
    return like ? { ...structuredClone(like), x, y } : { x, y, rx: r, ry: r, right: 16, edge: Array.from({ length: 32 }, (_, i) => { const a = Math.PI + (i / 32) * 2 * Math.PI; return [2.3 * r * Math.cos(a), 1.6 * r * Math.sin(a)]; }) };
  }
  async function colourAt(x, y) {
    try {
      const { pixels: { data, width, height } } = await ready();
      const [px, py] = [Math.floor(x * width), Math.floor(y * height)];
      const sum = [0, 0, 0, 0];
      for (let j = Math.max(0, py - 1); j <= Math.min(height - 1, py + 1); j += 1) for (let i = Math.max(0, px - 1); i <= Math.min(width - 1, px + 1); i += 1) { const k = (j * width + i) * 4; for (const q of [0, 1, 2]) sum[q] += data[k + q] * data[k + 3]; sum[3] += data[k + 3]; }
      if (!sum[3]) return;
      const lid = `#${sum.slice(0, 3).map((v) => Math.round(v / sum[3]).toString(16).padStart(2, '0')).join('')}`;
      eyes = eyes.map((e) => ({ ...e, lid }));
      picking = false;
      lay();
    } catch (err) { problem(err); }
  }

  return new Promise((over) => {
    const fit = () => { if (!engine) return; const [w, h] = size(); const s = Math.min(2, window.devicePixelRatio || 1); engine.resize(Math.round(w * s), Math.round(h * s)); draw(); };
    const watch = new ResizeObserver(fit);
    dialog.addEventListener('close', () => { watch.disconnect(); engine?.close(); engine = null; dialog.remove(); over(answer); });
    dialog.showModal();
    says.textContent = 'Opening the picture';
    (async () => {
      const [w, h] = size();
      const made = await createComposition(canvas, { width: w, height: h });
      const { pixels } = eyes.length ? {} : await ready().catch(() => ({}));
      if (!dialog.isConnected) { made.close(); return; }
      whole();
      if (eyes.length) near(); else if (pixels) face(pixels);
      engine = made;
      await lay();
      watch.observe(stage);
      fit();
      requestAnimationFrame(frame);
      ready().catch(problem);
    })().catch(problem);
  });
}
