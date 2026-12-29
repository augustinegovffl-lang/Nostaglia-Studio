// The window in which somebody paints roughly over what belongs to a picture, and over what doesn't. After every stroke the app looks for the
// exact edge by itself. Used to cut characters out of their background, and to say what in a background stands in front of everybody.
import { el } from './dom.js';

const LONGEST = 1400; // of what is sent. The edge itself is found in the full picture
const COLOURS = { keep: '#7dff4a', away: '#ff4a5e' };

// before: the whole picture. now: what came out until now, or null. send(what, picture): what is 'keep' or 'away'. Gives the new { now, steps }.
// back(): takes the last step back, gives the same. steps: how many can be taken back. Resolves when the window is closed: whether anything came out.
export function brushWindow({ title, says, before, now = null, steps = 0, words = {}, send, back }) {
  const names = { keep: 'This belongs to it', away: 'This is background', ...words };
  const dialog = el('dialog', { class: 'card brush' });
  let what = 'keep';
  let size = 0.045; // of the longer side
  let zoom = 1;
  let busy = false;
  let stroke = null;
  let pictures = {};
  let waiting = { keep: null, away: null }; // what was painted and not yet sent
  const picture = el('canvas');
  const paint = el('canvas', { class: 'paint' });
  const ring = el('i', { class: 'brush-ring', hidden: true });
  const stage = el('div', { class: 'brush-stage see-through' }, [picture, paint, ring]);
  const holder = el('div', { class: 'brush-holder' }, [stage]);
  // Both lie over the picture, so that it never moves while somebody paints.
  const state = el('p', { class: 'brush-says', role: 'status', hidden: true });
  const problem = el('p', { class: 'brush-says warn', role: 'alert', hidden: true });
  const tools = Object.fromEntries(['keep', 'away'].map((key) => [key, el('button', { type: 'button', class: `brush-tool ${key}`, onclick: () => { what = key; mark(); } }, [el('i'), el('span', { textContent: names[key] })])]));
  const undo = el('button', { type: 'button', textContent: 'One step back', onclick: () => step(back) });
  const done = el('button', { type: 'button', class: 'primary', textContent: 'Done', onclick: () => dialog.close() });
  const closer = el('button', { type: 'button', textContent: 'Closer', onclick: () => scale(zoom * 1.6) });
  const further = el('button', { type: 'button', textContent: 'Further away', onclick: () => scale(zoom / 1.6) });
  dialog.append(
    el('div', { class: 'between' }, [el('h2', { textContent: title }), el('div', { class: 'row tight' }, [undo, done])]),
    el('p', { class: 'hint', textContent: says }),
    el('div', { class: 'row' }, [tools.keep, tools.away,
      el('label', { class: 'brush-size' }, ['Brush', el('input', { type: 'range', min: 0.004, max: 0.16, step: 0.002, value: size, 'aria-label': 'How large the brush is', oninput: (e) => { size = Number(e.target.value); } })]),
      closer, further]),
    el('div', { class: 'brush-area' }, [holder, state, problem]),
  );
  document.body.append(dialog);

  const load = (url) => new Promise((ok, no) => { const image = new Image(); image.onload = () => ok(image); image.onerror = () => no(new Error('That picture could not be opened.')); image.src = url; });
  function mark() {
    for (const [key, node] of Object.entries(tools)) node.setAttribute('aria-pressed', String(key === what));
    stage.dataset.what = what;
    undo.disabled = busy || !steps;
    done.disabled = busy || !now;
    further.disabled = zoom <= 1;
    closer.disabled = zoom >= 8;
    stage.classList.toggle('busy', busy);
  }
  // Fits into the window at first, and keeps its middle when it comes closer.
  function scale(to) {
    const [w, h] = [picture.width, picture.height];
    const fit = Math.min(holder.clientWidth / w, holder.clientHeight / h);
    const middle = [(holder.scrollLeft + holder.clientWidth / 2) / holder.scrollWidth, (holder.scrollTop + holder.clientHeight / 2) / holder.scrollHeight];
    zoom = Math.min(8, Math.max(1, to));
    Object.assign(stage.style, { width: `${w * fit * zoom}px`, height: `${h * fit * zoom}px` });
    [holder.scrollLeft, holder.scrollTop] = [middle[0] * holder.scrollWidth - holder.clientWidth / 2, middle[1] * holder.scrollHeight - holder.clientHeight / 2];
    mark();
  }
  // What is out can still be seen faintly, so it can be painted back.
  function show() {
    const pen = picture.getContext('2d');
    pen.clearRect(0, 0, picture.width, picture.height);
    pen.globalAlpha = pictures.now ? 0.22 : 1;
    pen.drawImage(pictures.before, 0, 0, picture.width, picture.height);
    pen.globalAlpha = 1;
    if (pictures.now) pen.drawImage(pictures.now, 0, 0, picture.width, picture.height);
  }
  async function take(answer) {
    ({ now, steps } = answer);
    pictures.now = now ? await load(now) : null;
    show();
  }
  async function step(fn, then = () => {}) {
    if (busy) return;
    busy = true;
    problem.hidden = true;
    mark();
    try { await take(await fn()); } catch (err) { problem.textContent = err.message; problem.hidden = false; } finally { busy = false; state.hidden = true; then(); mark(); }
  }

  // ---------- Painting ----------
  const layer = () => el('canvas', { width: paint.width, height: paint.height });
  function draw() {
    const pen = paint.getContext('2d');
    pen.clearRect(0, 0, paint.width, paint.height);
    pen.globalAlpha = 0.55;
    for (const one of [waiting.sent?.layer, waiting.keep, waiting.away]) if (one) pen.drawImage(one, 0, 0);
    pen.globalAlpha = 1;
  }
  const at = (e) => { const r = paint.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * paint.width, ((e.clientY - r.top) / r.height) * paint.height]; };
  const wide = () => Math.max(2, size * Math.max(paint.width, paint.height));
  function along(from, to) {
    const pen = waiting[stroke.what].getContext('2d');
    Object.assign(pen, { lineWidth: wide(), lineCap: 'round', lineJoin: 'round', strokeStyle: COLOURS[stroke.what] });
    pen.beginPath();
    pen.moveTo(...from);
    pen.lineTo(to[0] + 0.01, to[1]);
    pen.stroke();
  }
  function follow(e) {
    const r = stage.getBoundingClientRect();
    const across = wide() * (r.width / paint.width);
    Object.assign(ring.style, { width: `${across}px`, height: `${across}px`, left: `${e.clientX - r.left - across / 2}px`, top: `${e.clientY - r.top - across / 2}px` });
    ring.hidden = false;
  }
  paint.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault();
    paint.setPointerCapture(e.pointerId);
    stroke = { what, last: at(e) };
    waiting[what] ??= layer();
    along(stroke.last, stroke.last);
    draw();
  });
  paint.addEventListener('pointermove', (e) => {
    follow(e);
    if (!stroke) return;
    for (const one of e.getCoalescedEvents?.() ?? [e]) { const to = at(one); along(stroke.last, to); stroke.last = to; }
    draw();
  });
  for (const end of ['pointerup', 'pointercancel']) paint.addEventListener(end, () => { if (stroke) { stroke = null; hand(); } });
  paint.addEventListener('pointerleave', () => { ring.hidden = true; });
  // Somebody may go on painting while the last stroke is worked out. That goes next then.
  function hand() {
    if (busy || stroke) return;
    const key = ['keep', 'away'].find((k) => waiting[k]);
    if (!key) return;
    waiting.sent = { layer: waiting[key] };
    waiting[key] = null;
    state.textContent = 'Looking for the edge';
    state.hidden = false;
    step(async () => {
      const bytes = await new Promise((ok) => { waiting.sent.layer.toBlob(ok, 'image/png'); });
      return send(key, bytes);
    }, () => { delete waiting.sent; draw(); setTimeout(hand); });
  }

  return new Promise((over) => {
    dialog.addEventListener('close', () => { dialog.remove(); over(!!now); });
    dialog.showModal();
    mark();
    Promise.all([load(before), now ? load(now) : null]).then(([b, n]) => {
      pictures = { before: b, now: n };
      const s = Math.min(1, LONGEST / Math.max(b.naturalWidth, b.naturalHeight));
      for (const one of [picture, paint]) Object.assign(one, { width: Math.max(1, Math.round(b.naturalWidth * s)), height: Math.max(1, Math.round(b.naturalHeight * s)) });
      show();
      scale(1);
    }).catch((err) => { problem.textContent = err.message; problem.hidden = false; });
  });
}
