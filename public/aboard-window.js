// Puts somebody into a vehicle: two pictures of the library become one, with the person behind the door. The app makes a first guess, and in the window it
// can be moved, turned and made larger or smaller. Neither of the two files is changed, and how they were put together is kept with the new one, so it can be
// opened and changed again at any time. The sums are in public/composite/aboard.js.
import { cleanJoined, drawAboard, eyesAboard, guessAboard, pictureIn, pointsAboard, readyAboard, shownOf, twoIn, wheelsAboard } from './composite/aboard.js';
import { cleanEyes } from './composite/eyes.js';
import { findWheels } from './composite/find-wheels.js';
import { clamp } from './composite/moves.js';
import { el } from './dom.js';
import { bringFiles, hasBackground, markEyes } from './shelf-page.js';

const canvasOf = (width, height) => Object.assign(el('canvas'), { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) });
const pixelsOf = (canvas) => canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
async function pictureOf(asset) {
  const res = await fetch(asset.urls.shown ?? asset.urls.original);
  if (!res.ok) throw new Error('One of the two pictures could not be read.');
  const image = await createImageBitmap(await res.blob());
  const canvas = canvasOf(image.width, image.height);
  canvas.getContext('2d').drawImage(image, 0, 0);
  return canvas;
}
// A small copy, for finding things in it.
function smallOf(canvas, tall = 420) {
  const f = Math.min(1, tall / canvas.height);
  const small = canvasOf(canvas.width * f, canvas.height * f);
  Object.assign(small.getContext('2d'), { imageSmoothingQuality: 'high' });
  small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
  return pixelsOf(small);
}

// Everything that is known about two files while they are put together. vehicle, rider: files of the library, as the page has them.
export async function bothOf(vehicle, rider) {
  const [v, r] = await Promise.all([pictureOf(vehicle), pictureOf(rider)]);
  const [sv, sr] = [smallOf(v), smallOf(r)];
  const guess = (more) => guessAboard(sv, sr, more) ?? { x: v.width / v.height / 2, y: 0.4, size: 0.7, cut: 0.8, sure: false };
  return { vehicle: v, rider: r, guess };
}
// The finished picture of both, with what was marked in the two files: { blob, wheels, eyes, width, height, high }.
export async function joinedOf({ vehicle, rider }, place, { wheels = [], eyes = [] } = {}) {
  const points = pointsAboard(place, vehicle, rider);
  const canvas = canvasOf(points.width, points.height);
  drawAboard(canvas.getContext('2d'), { vehicle, rider }, place, points);
  const [va, ra] = [vehicle.width / vehicle.height, rider.width / rider.height];
  const blob = await new Promise((resolve, reject) => { canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be put together.'))), 'image/png'); });
  return {
    blob, width: canvas.width, height: canvas.height, high: points.frame[3] - points.frame[1], wheels: wheelsAboard(wheels, points, place, va, ra), eyes: cleanEyes(eyesAboard(eyes, points, place, va, ra)),
  };
}
// The wheels of a vehicle: the ones that somebody has marked, or those that the app finds.
export const wheelsOf = (asset, canvas) => (asset.wheels?.length ? asset.wheels : findWheels(smallOf(canvas, 900)).map(({ sure, ...w }) => w));
export const wheelsIn = async (asset) => wheelsOf(asset, await pictureOf(asset));

// Makes the picture and puts it into the library, as another file of the vehicle. vehicle, rider: { profile: { id, name }, asset }. Gives { profile, asset }.
// place: where they sit, or null for a guess. pictures: as from bothOf(), when they are open already. before: the picture of both that it takes the place of. That
// one is put aside, not thrown away, and what was marked in it stays marked, as long as they sit where they were.
export async function putAboard(api, { vehicle, rider, place = null, pictures = null, before = null }) {
  const open = async () => (pictures ??= await bothOf(vehicle.asset, rider.asset));
  const of = ({ profile, asset }) => ({ profile: profile.id, asset: asset.id, file: shownOf(asset) });
  const now = { ...(place ?? (await open()).guess()), who: of(rider), in: of(vehicle) };
  const files = `/api/library/${vehicle.profile.id}/files`;
  const library = await api('/api/library');
  const there = library.find((p) => p.id === vehicle.profile.id);
  const old = there.assets.find((a) => a.id === before?.id) ?? before;
  const change = (id, body) => api(`${files}/${id}`, { method: 'PUT', body });
  const done = async (id, profile) => {
    if (there.assets.find((a) => a.id === id)?.away) profile = await api(`${files}/${id}/back`, { method: 'POST', body: {} });
    if (old && old.id !== id && there.assets.some((a) => a.id === old.id && !a.away)) profile = await api(`${files}/${old.id}`, { method: 'DELETE', body: {} });
    return { profile, asset: id };
  };
  // Exactly like this they may have been put together before.
  const had = readyAboard(library, there.assets, now, old?.id);
  if (had && rider.asset.eyes?.length && !had.eyes?.length) await withTheirEyes(api, { vehicle, rider }, had);
  if (had) return done(had.id, there);

  const { vehicle: v } = await open();
  const made = await joinedOf(pictures, now, { wheels: wheelsOf(vehicle.asset, v), eyes: rider.asset.eyes });
  const joined = cleanJoined({ ...now, high: made.high });
  const stays = old?.joined && old.width === made.width && old.height === made.height && JSON.stringify(placeIn(old.joined)) === JSON.stringify(placeIn(joined));
  const marked = Object.fromEntries(['wheels', 'eyes'].map((key) => [key, stays && old[key]?.length ? old[key] : made[key]]));
  // What was touched up can be hidden behind the door. Then the picture is the very same one, and it only has to say now of what it was made.
  const sum = await sumOf(made.blob);
  const same = sum && there.assets.find((a) => a.original[0].sha256 === sum);
  if (same) return done(same.id, await change(same.id, { joined, ...Object.fromEntries(Object.entries(marked).filter(([key]) => !same[key]?.length)) }));
  const name = old?.name ?? `${rider.profile.name} in ${vehicle.profile.name}`.slice(0, 60);
  const { added, problems } = await bringFiles(api, [new File([made.blob], `${name}.png`, { type: 'image/png' })], { profile: vehicle.profile.id });
  if (!added.length) throw new Error(problems[0]?.why ?? 'The picture could not be kept.');
  const { asset } = added[0];
  return done(asset, await change(asset, { name, joined, ...marked }));
}
const placeIn = ({ who, in: into, ...place }) => place;
const sumOf = async (blob) => (globalThis.crypto?.subtle ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map((b) => b.toString(16).padStart(2, '0')).join('') : null);

async function twoOf(api, both) {
  const two = twoIn(await api('/api/library'), both);
  if (!two) throw new Error('One of the two files is not in your library any more. Bring it back there first.');
  return two;
}
// One of the two was touched up after they were put together, see touchedUp() in public/composite/aboard.js: they are put together once more, exactly where they
// were. both: the picture of both, as the library or a video has it. Gives { profile, asset }.
export async function joinAnew(api, both) {
  const two = await twoOf(api, both);
  // In the library somebody may have gone back to the whole picture.
  for (const [part, { profile, asset }] of Object.entries(two)) if (hasBackground(asset) && pictureIn(both, part, asset) !== shownOf(asset)) throw new Error(`${profile.name} has its background again. Cut it out in your library first.`);
  return putAboard(api, { vehicle: two.in, rider: two.who, place: both.joined, before: both });
}
// Opens the window with both of them where they sit now. use: does what follows with { profile, asset }, and the window stays open until it is done.
export async function seatAnew(api, both, use) {
  const { who: rider, in: vehicle } = await twoOf(api, both);
  await aboardWindow({ vehicle, rider, place: both.joined, use: async ({ place, both: pictures }) => use(await putAboard(api, { vehicle, rider, place, pictures, before: both })) });
}

// What was marked in the own picture of whoever sits in it comes into the one of both. both: that one, as the library or a video has it.
const withTheirEyes = (api, { vehicle, rider }, both) => {
  const [v, r] = [vehicle.asset, rider.asset];
  const eyes = eyesAboard(r.eyes, pointsAboard(both.joined, v, r), both.joined, v.width / v.height, r.width / r.height);
  return api(`/api/library/${vehicle.profile.id}/files/${both.id}`, { method: 'PUT', body: { eyes: cleanEyes(eyes) } });
};
// The eyes of whoever sits in a vehicle are marked in their own picture. That one is larger, and so they are known however somebody is put into the seat later.
// Gives whether anything was marked, or null when one of the two files is not in the library any more.
export async function markEyesAboard(api, both) {
  const two = twoIn(await api('/api/library'), both);
  if (!two) return null;
  const { who: rider, in: vehicle } = two;
  const saved = await markEyes(api, rider.profile.id, rider.asset.id, rider.profile.name);
  if (saved) await withTheirEyes(api, { vehicle, rider: { profile: saved, asset: saved.assets.find((a) => a.id === rider.asset.id) } }, both);
  return !!saved;
}

// The window. place: how it is put together so far, or null for a guess. use: does what follows, and the window stays open until it is done.
// Resolves when it is closed: { place, both }, or null when nothing should change.
function aboardWindow({ vehicle, rider, place = null, use = async () => {} }) {
  const dialog = el('dialog', { class: 'card brush aboard' });
  const names = [rider.profile.name, vehicle.profile.name];
  let both = null;
  let now = place && structuredClone(place);
  let answer = null;
  let where = { k: 1, frame: [0, 0, 1, 1] };
  let old = null; // before the last guess or a whole drag, so that it can be taken back
  const past = [];

  const canvas = el('canvas');
  const line = el('i', { class: 'aboard-line', title: 'Nothing of them is seen below this line. Drag it.' });
  const stage = el('div', { class: 'aboard-stage see-through' }, [canvas, line]);
  const says = el('p', { class: 'brush-says', role: 'status', textContent: 'Opening both pictures' });
  const button = (textContent, onclick, props = {}) => el('button', { type: 'button', textContent, onclick, ...props });
  const done = button('Use it like this', async () => {
    done.disabled = true;
    says.hidden = false;
    says.textContent = 'Putting both together';
    try { answer = { place: now, both }; await use(answer); dialog.close(); } catch (err) { answer = null; says.textContent = err.message; done.disabled = false; }
  }, { class: 'primary', disabled: true });
  const keep = () => { past.push(structuredClone(now)); if (past.length > 60) past.shift(); undo.disabled = false; };
  const undo = button('Undo', () => { const b = past.pop(); if (b) { now = b; lay(); } undo.disabled = !past.length; }, { disabled: true });
  const set = (what) => { Object.assign(now, what); for (const k of ['turn', 'front']) if (!now[k]) delete now[k]; lay(); };
  const slider = (label, key, [min, max, step], as) => {
    const input = el('input', { type: 'range', min, max, step, 'aria-label': label });
    const out = el('strong');
    input.addEventListener('pointerdown', keep);
    input.addEventListener('keydown', (e) => { if (/^Arrow|^Page|^Home|^End/.test(e.key) && !e.repeat) keep(); });
    input.addEventListener('input', () => set({ [key]: Number(input.value) }));
    return { node: el('label', { class: 'slide' }, [el('span', { class: 'between' }, [label, out]), input]), show: () => { input.value = now[key] ?? 0; out.textContent = as(now[key] ?? 0); } };
  };
  const sliders = [
    slider('How large', 'size', [0.1, 3, 0.002], (v) => `${Math.round(v * 100)} % of the height of ${names[1]}`),
    slider('How they lean', 'tilt', [-45, 45, 0.5], (v) => (Math.abs(v) < 0.3 ? 'Upright' : `${Math.abs(v)}° to the ${v > 0 ? 'right' : 'left'}`)),
    slider('Hidden from here down', 'cut', [0, 1.2, 0.002], (v) => `${Math.round(v * 100)} % down`),
  ];
  const turn = button('Turn around', () => { keep(); set({ turn: !now.turn, x: now.x }); });
  const front = button('', () => { keep(); set({ front: !now.front }); });
  const again = button('Guess once more', () => { keep(); const { sure, ...g } = both.guess({ turn: !!now.turn }); now = g; lay(); });
  dialog.append(
    el('div', { class: 'between' }, [el('h2', { textContent: `Seat ${names[0]} in ${names[1]}` }), el('div', { class: 'row tight' }, [button('Cancel', () => dialog.close(), { class: 'quiet' }), done])]),
    el('p', { class: 'hint', textContent: `Drag ${names[0]} to the right spot. What is behind the door is hidden, and pale here. Both of your files stay as they are.` }),
    el('div', { class: 'brush-area' }, [stage, says]),
    el('div', { class: 'aboard-slides' }, sliders.map((s) => s.node)),
    el('div', { class: 'row' }, [undo, again, turn, front]),
  );
  document.body.append(dialog);

  function lay() {
    if (!both) return;
    const [w, h] = [Math.max(1, stage.clientWidth), Math.max(1, stage.clientHeight)];
    const dense = window.devicePixelRatio || 1;
    const aspect = both.vehicle.width / both.vehicle.height;
    // Always the same part, so nothing jumps while somebody is dragged: the vehicle, with room above it.
    const frame = [-0.12 * aspect, -0.5, 1.12 * aspect, 1.12];
    const k = Math.min(w / (frame[2] - frame[0]), h / (frame[3] - frame[1]));
    const [left, top] = [(frame[0] + frame[2]) / 2 - w / 2 / k, (frame[1] + frame[3]) / 2 - h / 2 / k];
    where = { k, frame: [left, top, left + w / k, top + h / k] };
    if (canvas.width !== Math.round(w * dense) || canvas.height !== Math.round(h * dense)) Object.assign(canvas, { width: Math.round(w * dense), height: Math.round(h * dense) });
    const to = canvas.getContext('2d');
    const points = { k: k * dense, frame: where.frame };
    drawAboard(to, both, now, points);
    // All of them, pale, so that it is clear where the rest is.
    to.globalAlpha = 0.16;
    drawAboard(to, { vehicle: canvasOf(1, 1), rider: both.rider }, { ...now, cut: 99 }, points, { clear: false });
    to.globalAlpha = 1;
    line.style.top = `${(now.cut - top) * k}px`;
    for (const s of sliders) s.show();
    front.textContent = now.front ? `Behind ${names[1]}` : `In front of ${names[1]}`;
  }
  // Dragging them, or the line.
  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    if (!both || e.button) return;
    e.preventDefault();
    stage.setPointerCapture(e.pointerId);
    keep();
    const r = stage.getBoundingClientRect();
    const onLine = Math.abs(e.clientY - r.top - (now.cut - where.frame[1]) * where.k) < 9 && e.target === line;
    drag = { x: e.clientX, y: e.clientY, from: { ...now }, line: onLine };
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const [dx, dy] = [(e.clientX - drag.x) / where.k, (e.clientY - drag.y) / where.k];
    set(drag.line ? { cut: clamp(drag.from.cut + dy, -0.5, 1.5) } : { x: drag.from.x + dx, y: drag.from.y + dy });
  });
  for (const type of ['pointerup', 'pointercancel']) stage.addEventListener(type, () => { drag = null; });
  stage.addEventListener('wheel', (e) => {
    if (!both) return;
    e.preventDefault();
    if (!old) keep();
    clearTimeout(old);
    old = setTimeout(() => { old = null; }, 400);
    set({ size: clamp(now.size * Math.exp(-e.deltaY * 0.0012), 0.1, 3) });
  }, { passive: false });
  const watch = new ResizeObserver(lay);
  watch.observe(stage);

  return new Promise((resolve) => {
    dialog.addEventListener('close', () => { watch.disconnect(); clearTimeout(old); dialog.remove(); resolve(answer); });
    dialog.showModal();
    bothOf(vehicle.asset, rider.asset).then((b) => {
      both = b;
      if (!now) { const { sure, ...g } = b.guess(); now = g; }
      says.hidden = true;
      done.disabled = false;
      lay();
    }).catch((err) => { says.textContent = err.message; });
  });
}
