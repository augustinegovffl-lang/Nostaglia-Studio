// The window in which somebody shows the app where the joints of a drawn character are: shoulders, elbows, hands, hips, knees and feet. The app guesses
// them first, see find-joints.js, so only the dots that are wrong have to be dragged. Beside the picture one sees at once how it walks and waves with them,
// drawn the same way as in the finished video. Nothing here changes the picture, see public/composite/joints.js.
import { createComposition } from './composite/engine.js';
import { guessJoints } from './composite/find-joints.js';
import { cleanJoints, isAside, LIMBS, twinOf } from './composite/joints.js';
import { clamp, focal } from './composite/moves.js';
import { el } from './dom.js';

const SVG = 'http://www.w3.org/2000/svg';
const shape = (tag, props = {}, inside = []) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(props)) n.setAttribute(k, v); n.append(...inside); return n; };
const SPINE = ['top', 'neck', 'hips'];
const NAMES = { top: 'Top of its head', neck: 'Its neck, where the head sits on the body', hips: 'The middle of its hips', arm: ['shoulder', 'elbow', 'hand'], leg: ['hip', 'knee', 'ankle'] };
const COLOURS = { spine: '#5db4ff', 'left arm': '#ff6ad5', 'right arm': '#7dff4a', 'left leg': '#ffb03a', 'right leg': '#ffe94a' };
const LOOKS = [[0, 'To me'], [45, 'Half to the right'], [90, 'To the right'], [-45, 'Half to the left'], [-90, 'To the left']];
const TALL = 1200; // points of the height in which the joints are looked for
const partOf = (key) => { const [side, what, i] = key.split(' '); return { limb: `${side} ${what}`, side, what, i: Number(i) }; };
const nameOf = (key) => { if (NAMES[key]) return NAMES[key]; const { side, what, i } = partOf(key); return `Its ${side} ${NAMES[what][i]}`; };
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// How it moves beside the picture: it walks a few steps, waves, and reaches out, as far as it has arms and legs for that. Gives { seconds, thing, view }.
export function showOf(asset, joints, aspect) {
  const [walks, reaches] = ['leg', 'arm'].map((what) => ['left', 'right'].some((side) => joints[side]?.[what]));
  const view = { horizon: 0.45, eye: 1, fov: 36 };
  const [tall, [, , bw, bh]] = [1.6, asset.box ?? [0, 0, 1, 1]];
  const wide = (tall * bw * asset.width) / (bh * asset.height);
  const away = Math.max((tall * focal(view)) / 0.72, ((wide + 0.5) * focal(view)) / (0.9 * aspect));
  const aside = Math.abs(joints.turn) >= 45 ? Math.sign(joints.turn) : 0;
  const from = aside ? { side: -0.3 * aspect * (away / focal(view)) * aside, far: away } : { side: 0, far: away + 1.9 };
  const here = { side: 0, far: away };
  let at = walks ? 3.4 : 0.8;
  const then = [];
  if (reaches) for (const [clip, long] of [['Waves goodbye', 2.6], ['Reaches forward', 2.4]]) { then.push({ t: at, clip }); at += long; }
  const keys = walks ? [{ t: 0, ...from }, { t: 0.25, ...from }, { t: 3, ...here }] : [{ t: 0, ...here }];
  const acts = { ...(walks && { walk: 'Walks' }), ...(then.length && { then }) };
  return { seconds: at + 0.4, view, thing: { id: 'one', asset: asset.id, name: 'one', tall, keys, acts, look: { asIs: true } } };
}

// asset: a picture of the library, the way the page has it. Resolves when the window is closed: { joints }, with null for a picture without any, or null
// when nothing should change.
export function jointWindow({ asset, name = asset.name }) {
  const dialog = el('dialog', { class: 'card brush joints' });
  const url = asset.urls.shown ?? asset.urls.original;
  const aspect = asset.width / asset.height;
  let joints = structuredClone(asset.joints ?? null);
  const touched = new Set(joints ? ['all'] : []); // the dots that somebody has put in their place, which no guess moves any more
  let pixels = null;
  let engine = null;
  let show = null; // what is being played beside the picture
  let where = { tall: 1, x: 0, y: 0 }; // how high the picture is on the screen, and where its corner is, in points of the screen
  let hold = null; // the dot under the mouse
  let answer = null;
  let started = performance.now();

  const image = el('img', { src: url, alt: name, draggable: false });
  const marks = shape('svg');
  const stage = el('div', { class: 'joint-stage' }, [image, marks]);
  const canvas = el('canvas');
  const says = el('p', { class: 'brush-says', role: 'status', hidden: true });
  const waits = el('p', { class: 'brush-says', role: 'status', textContent: 'Opening the picture' });
  const beside = el('div', { class: 'joint-show' }, [canvas, waits]);
  const limbs = el('div', { class: 'joint-limbs' });
  const button = (textContent, onclick, props = {}) => el('button', { type: 'button', textContent, onclick, ...props });
  const done = button('Use these joints', () => { answer = { joints: cleanJoints(joints) }; dialog.close(); }, { class: 'primary' });
  const looks = el('select', { onchange: (e) => { joints.turn = Number(e.target.value); again(); } }, LOOKS.map(([value, textContent]) => el('option', { value, textContent })));
  const more = el('input', { type: 'checkbox', onchange: (e) => { if (e.target.checked) joints.more = true; else delete joints.more; lay(); } });
  dialog.append(
    el('div', { class: 'between' }, [el('h2', { textContent: `Where are the joints of ${name}?` }), el('div', { class: 'row tight' }, [button('Cancel', () => dialog.close(), { class: 'quiet' }), done])]),
    el('p', { class: 'hint', textContent: 'The app has made a first guess. Drag every dot that is wrong to its place. On the right you see at once how it moves. Your picture stays as it is.' }),
    el('div', { class: 'row' }, [
      el('label', { class: 'joint-way' }, ['It looks', looks]), el('label', { class: 'joint-way' }, [more, 'Something else is in the picture too, such as a car']), el('span', { class: 'grow' }),
      button('Closer', () => zoom(1.5)), button('All of it', () => whole()), button('Guess once more', () => { touched.clear(); joints = null; guess(); }),
      ...(asset.joints ? [button('Use it without joints', () => { answer = { joints: null }; dialog.close(); }, { class: 'quiet' })] : []),
    ]),
    el('div', { class: 'joint-area' }, [el('div', { class: 'joint-side' }, [stage, says]), beside]),
    limbs,
  );
  document.body.append(dialog);

  // ---------- The points ----------
  const get = (key) => { if (SPINE.includes(key)) return joints[key]; const { side, what, i } = partOf(key); return joints[side]?.[what]?.[i]; };
  const set = (key, p) => { if (SPINE.includes(key)) { joints[key] = p; return; } const { side, what, i } = partOf(key); joints[side][what][i] = p; };
  const limbOf = (limb) => { const [side, what] = limb.split(' '); return joints[side]?.[what]; };
  const keys = () => [...SPINE, ...LIMBS.filter(limbOf).flatMap((l) => [0, 1, 2].map((i) => `${l} ${i}`))];
  // The app's guess for everything that nobody has put anywhere yet.
  function guess() {
    if (!pixels || touched.has('all')) return;
    const known = joints && Object.fromEntries(SPINE.filter((k) => touched.has(k)).map((k) => [k, joints[k]]));
    const found = guessJoints(pixels, { eyes: asset.eyes ?? [], turn: joints?.turn ?? null, known: known ?? {} }) ?? plain();
    if (joints) {
      for (const l of LIMBS) {
        const [side, what] = l.split(' ');
        const [had, now] = [joints[side]?.[what], found[side]?.[what]];
        const byHand = [0, 1, 2].map((i) => touched.has(`${l} ${i}`));
        if (byHand.some(Boolean)) found[side] = { ...found[side], [what]: had.map((p, i) => (byHand[i] || !now ? p : now[i])) };
        else if (touched.has(l) && !had) delete found[side]?.[what]; // somebody has said that it isn't seen
        else if (touched.has(l) && !now) found[side] = { ...found[side], [what]: had };
      }
      const behind = LIMBS.filter((l) => (touched.has(l) ? joints : found).behind?.includes(l));
      if (behind.length) found.behind = behind; else delete found.behind;
      if (joints.more) found.more = true;
    }
    joints = found;
    draw();
    lay();
  }
  // Somebody who stands there, for a picture in which the app finds nobody.
  const plain = () => {
    const [left, other] = [{ arm: [[0.62, 0.36], [0.66, 0.48], [0.66, 0.6]], leg: [[0.56, 0.62], [0.56, 0.78], [0.56, 0.93]] }, (limb) => limb.map(([x, y]) => [1 - x, y])];
    return { turn: 0, top: [0.5, 0.05], neck: [0.5, 0.3], hips: [0.5, 0.6], left, right: { arm: other(left.arm), leg: other(left.leg) } };
  };
  // Which way it looks has changed, or a dot in the middle of it: then the rest is guessed again.
  const again = () => { draw(); if (touched.has('all')) lay(); else guess(); };
  // A limb that is seen after all. It begins where the app finds it, or else like the other one on the other side of the body.
  function bringLimb(l) {
    const [side, what] = l.split(' ');
    const found = pixels && guessJoints(pixels, { eyes: asset.eyes ?? [], turn: joints.turn, known: { neck: joints.neck, hips: joints.hips } })?.[side]?.[what];
    const beside = isAside(joints.turn) ? ([x, y]) => [x + (0.06 * Math.sign(joints.turn)) / aspect, y] : ([x, y]) => [2 * joints[what === 'arm' ? 'neck' : 'hips'][0] - x, y];
    const like = limbOf(twinOf(l))?.map(beside).map(([x, y]) => [clamp(x, 0.01, 0.99), y]);
    joints[side] = { ...joints[side], [what]: found ?? like ?? plain()[side][what] };
  }

  // ---------- Where the picture lies on the screen ----------
  const size = () => [Math.max(1, stage.clientWidth), Math.max(1, stage.clientHeight)];
  const toScreen = ([x, y]) => [where.x + x * aspect * where.tall, where.y + y * where.tall];
  const toPicture = ([x, y]) => [(x - where.x) / (aspect * where.tall), (y - where.y) / where.tall];
  function whole() {
    const [w, h] = size();
    const [bx, by, bw, bh] = asset.box ?? [0, 0, 1, 1];
    const tall = Math.min((h * 0.92) / bh, (w * 0.9) / (bw * aspect));
    where = { tall, x: w / 2 - (bx + bw / 2) * aspect * tall, y: h / 2 - (by + bh / 2) * tall };
    draw();
  }
  function zoom(by, at = size().map((v) => v / 2)) {
    const tall = clamp(where.tall * by, size()[1] * 0.3, size()[1] * 30);
    const k = tall / where.tall;
    where = { tall, x: at[0] - (at[0] - where.x) * k, y: at[1] - (at[1] - where.y) * k };
    draw();
  }

  // ---------- Drawing ----------
  function draw() {
    Object.assign(image.style, { width: `${where.tall * aspect}px`, height: `${where.tall}px`, transform: `translate(${where.x}px, ${where.y}px)` });
    const [w, h] = size();
    marks.setAttribute('viewBox', `0 0 ${w} ${h}`);
    marks.replaceChildren();
    done.disabled = !joints || !LIMBS.some(limbOf);
    if (!joints) return;
    looks.value = String(joints.turn);
    more.checked = !!joints.more;
    for (const [colour, list] of [[COLOURS.spine, SPINE], ...LIMBS.filter(limbOf).map((l) => [COLOURS[l], [0, 1, 2].map((i) => `${l} ${i}`)])]) {
      const points = list.map((k) => toScreen(get(k)));
      const line = points.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');
      marks.append(shape('polyline', { points: line, class: 'under' }), shape('polyline', { points: line, stroke: colour }));
      list.forEach((key, i) => { const [cx, cy] = points[i]; marks.append(shape('g', { 'data-dot': key, class: key === hold ? 'on' : '' }, [shape('circle', { cx, cy, r: 15, class: 'reach' }), shape('circle', { cx, cy, r: 7, fill: colour })])); });
    }
    says.textContent = hold ? nameOf(hold) : '';
    says.hidden = !hold;
    choose();
  }
  // Which of its arms and legs there are.
  let shown = '';
  function choose() {
    const state = (l) => (!limbOf(l) ? 'none' : joints.behind?.includes(l) ? 'behind' : 'front');
    const now = JSON.stringify([joints.turn, ...LIMBS.map(state)]);
    if (now === shown) return;
    shown = now;
    limbs.replaceChildren(...LIMBS.map((l) => {
      const [side, what] = l.split(' ');
      const hidden = isAside(joints.turn) && side === (joints.turn > 0 ? 'left' : 'right'); // the one behind the body anyway
      const list = what === 'leg' || hidden ? [['front', 'is seen'], ['none', 'isn\'t seen']] : [['front', 'in front'], ['behind', 'behind its body'], ['none', 'isn\'t seen']];
      const is = hidden && state(l) === 'behind' ? 'front' : state(l);
      const pick = el('select', { onchange: (e) => change(l, e.target.value) }, list.map(([value, textContent]) => el('option', { value, textContent, selected: value === is })));
      return el('label', { class: is === 'none' ? 'none' : '' }, [el('i', { style: `background: ${COLOURS[l]}` }), `Its ${l}`, pick]);
    }));
  }
  function change(l, to) {
    const [side, what] = l.split(' ');
    if (to === 'none') { delete joints[side][what]; for (const i of [0, 1, 2]) touched.delete(`${l} ${i}`); } else if (!limbOf(l)) bringLimb(l);
    const behind = (joints.behind ?? []).filter((x) => x !== l).concat(to === 'behind' ? [l] : []);
    if (behind.length) joints.behind = behind; else delete joints.behind;
    touched.add(l);
    draw();
    lay();
  }

  // ---------- How it moves ----------
  const planOf = () => {
    show = showOf(asset, joints, Math.max(1, beside.clientWidth) / Math.max(1, beside.clientHeight));
    return {
      seconds: show.seconds, view: show.view, camera: { kind: 'still' }, front: [], background: { kind: 'colour', colour: '#8d9298' },
      light: { side: -35, high: 45, shadow: 0.55, blur: 0.4, much: 0, bright: 0, warm: 0, haze: 0, grain: 0 },
      assets: { [asset.id]: { ...asset, kind: 'picture', made: undefined, urls: { original: url }, joints: cleanJoints(joints) } }, things: [show.thing],
    };
  };
  let [laying, wanted] = [false, false];
  // Cuts the picture along the joints once more. That takes a moment, so only what is newest is done.
  async function lay() {
    wanted = true;
    if (laying || !engine) return;
    laying = true;
    const slow = setTimeout(() => { waits.textContent = 'Trying it out'; waits.hidden = false; }, 250);
    try {
      while (wanted && engine) { wanted = false; await engine.lay(planOf()); }
      waits.hidden = true;
      started = performance.now();
    } catch (err) { waits.textContent = err.message; waits.hidden = false; waits.classList.add('warn'); } finally { clearTimeout(slow); laying = false; }
  }
  function frame(now) {
    if (!dialog.isConnected) return;
    if (engine && show && !laying) engine.draw(((now - started) / 1000) % show.seconds);
    requestAnimationFrame(frame);
  }

  // ---------- Dragging ----------
  let drag = null;
  const dotAt = (e) => e.target.closest?.('[data-dot]')?.dataset.dot ?? null;
  stage.addEventListener('pointerdown', (e) => {
    if (e.button || !joints) return;
    e.preventDefault();
    stage.setPointerCapture(e.pointerId);
    // Where dots lie on each other, the closest one.
    const r = stage.getBoundingClientRect();
    const at = [e.clientX - r.left, e.clientY - r.top];
    const key = dotAt(e) && keys().reduce((a, b) => (far(toScreen(get(b)), at) < far(toScreen(get(a)), at) ? b : a));
    drag = { from: [e.clientX, e.clientY], where: { ...where }, moved: false, key, was: key && [...get(key)] };
    hold = key;
    draw();
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) { const over = joints ? dotAt(e) : null; if (over !== hold) { hold = over; draw(); } return; }
    const [dx, dy] = [e.clientX - drag.from[0], e.clientY - drag.from[1]];
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    drag.moved = true;
    if (drag.key) { const [x, y] = toScreen(drag.was); set(drag.key, toPicture([x + dx, y + dy]).map((v) => clamp(v, -0.05, 1.05))); }
    else where = { ...drag.where, x: drag.where.x + dx, y: drag.where.y + dy };
    draw();
  });
  stage.addEventListener('pointerup', () => {
    const was = drag;
    drag = null;
    if (!was?.key || !was.moved) return;
    touched.add(was.key);
    if (SPINE.includes(was.key) && was.key !== 'top') again(); else lay();
  });
  stage.addEventListener('pointercancel', () => { if (drag?.key) set(drag.key, drag.was); drag = null; draw(); });
  stage.addEventListener('pointerleave', () => { if (!drag && hold) { hold = null; draw(); } });
  // Two fingers on a trackpad: moving, and coming closer.
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * 0.01), [e.clientX - r.left, e.clientY - r.top]); else { where.x -= e.deltaX; where.y -= e.deltaY; draw(); }
  }, { passive: false });

  async function read() {
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    const s = Math.min(1, TALL / Math.max(picture.naturalWidth, picture.naturalHeight));
    const small = el('canvas', { width: Math.max(1, Math.round(picture.naturalWidth * s)), height: Math.max(1, Math.round(picture.naturalHeight * s)) });
    const pen = small.getContext('2d', { willReadFrequently: true });
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(picture, 0, 0, small.width, small.height);
    return pen.getImageData(0, 0, small.width, small.height);
  }

  return new Promise((over) => {
    const fit = () => {
      if (!engine) return;
      const s = Math.min(2, window.devicePixelRatio || 1);
      engine.resize(...[beside.clientWidth, beside.clientHeight].map((v) => Math.max(1, Math.round(v * s))));
      if (show && !laying) engine.set(planOf());
    };
    let last = [0, 0];
    const watch = new ResizeObserver(() => { fit(); const now = size(); if (now[0] !== last[0] || now[1] !== last[1]) { last = now; whole(); } });
    dialog.addEventListener('close', () => { watch.disconnect(); engine?.close(); engine = null; dialog.remove(); over(answer); });
    dialog.showModal();
    last = size();
    whole();
    watch.observe(stage);
    watch.observe(beside);
    (async () => {
      const making = createComposition(canvas, { width: Math.max(1, beside.clientWidth), height: Math.max(1, beside.clientHeight) });
      pixels = await read();
      if (joints) draw(); else guess();
      const made = await making;
      if (!dialog.isConnected) { made.close(); return; }
      engine = made;
      fit();
      await lay();
      requestAnimationFrame(frame);
    })().catch((err) => { waits.textContent = err.message; waits.hidden = false; waits.classList.add('warn'); });
  });
}
