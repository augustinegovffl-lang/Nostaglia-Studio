// The window with the characters, vehicles, objects and environments that somebody brought along: pictures with transparency, sprite sheets, films
// and 3D files, see src/shelf.js. Files are dropped on it and can be seen moving at once. What the app has worked out about a file can be put
// right here, and the file itself always stays as it was.
import { brushWindow } from './brush.js';
import { Frames } from './composite/frames.js';
import { el, madeBy } from './dom.js';
import { eyeWindow } from './eye-window.js';

export const KINDS = {
  character: ['Characters', 'a character'],
  vehicle: ['Vehicles', 'a vehicle'],
  prop: ['Objects', 'an object'],
  place: ['Environments', 'an environment'],
};
const ACCEPTS = 'image/*,video/*,.png,.webp,.gif,.apng,.jpg,.jpeg,.heic,.webm,.mov,.mp4,.glb,.gltf,.bin';
export const LOOPS = { again: 'Again and again', back: 'There and back', once: 'Once, then it stays' };
const count = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const megabytes = (n) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`);
const twoFor = (v) => String(Math.round(v * 100) / 100);
export const feet = (metres) => { const inches = Math.round(metres / 0.0254); return inches < 24 ? `${inches} in` : `${Math.floor(inches / 12)} ft${inches % 12 ? ` ${inches % 12} in` : ''}`; };
export const isMoving = (asset) => (asset.made && asset.frames > 1) || (asset.kind === 'model' && asset.figure?.can.move);
export const whatItIs = (asset) => ({
  picture: () => (asset.alpha ? 'Picture' : 'Picture with its background'),
  sheet: () => `Sprite sheet, ${count(asset.frames ?? 1, 'picture')}`,
  sequence: () => count(asset.frames ?? 1, 'picture'),
  clip: () => `Film, ${twoFor(asset.seconds ?? 0)} s${asset.alpha ? '' : ', with its background'}`,
  model: () => (asset.figure?.can.move ? '3D, moves' : '3D'),
})[asset.kind]();

// All files that were dropped, also those inside of a folder.
async function filesOf(data) {
  const entries = [...(data.items ?? [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.some((e) => e.isDirectory)) return [...data.files];
  const all = [];
  const read = async (entry) => {
    if (entry.isFile) { if (!entry.name.startsWith('.')) all.push(await new Promise((done, no) => { entry.file(done, no); })); return; }
    const reader = entry.createReader();
    for (;;) {
      const some = await new Promise((done, no) => { reader.readEntries(done, no); });
      if (!some.length) return;
      for (const e of some) await read(e);
    }
  };
  for (const e of entries) await read(e);
  return all;
}

// Lets somebody drop files on a part of the page. use(files)
export function dropOn(node, use) {
  let over = 0;
  const mark = () => node.classList.toggle('over', over > 0);
  const isFile = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  node.addEventListener('dragenter', (e) => { if (isFile(e)) { e.preventDefault(); over += 1; mark(); } });
  node.addEventListener('dragover', (e) => { if (isFile(e)) e.preventDefault(); });
  node.addEventListener('dragleave', (e) => { if (isFile(e)) { over = Math.max(0, over - 1); mark(); } });
  node.addEventListener('drop', (e) => {
    if (!isFile(e)) return;
    e.preventDefault();
    e.stopPropagation();
    over = 0;
    mark();
    filesOf(e.dataTransfer).then((files) => { if (files.length) use(files); });
  });
}

// Sends files to the library, all that belong together at once. to: { profile } or { type }. Gives { added, problems, profiles }.
export async function bringFiles(api, files, to, told = () => {}) {
  const { id } = await api('/api/library/trays', { method: 'POST', body: {} });
  const waiting = [...files];
  let done = 0;
  const one = async () => {
    for (let f = waiting.shift(); f; f = waiting.shift()) {
      await api(`/api/library/trays/${id}?name=${encodeURIComponent(f.name)}`, { method: 'POST', raw: f, type: 'application/octet-stream' });
      done += 1;
      told(done < files.length ? `Bringing in ${done} of ${files.length}` : 'Reading what is in there');
    }
  };
  told(files.length > 1 ? `Bringing in ${files.length} files` : `Bringing in ${files[0].name}`);
  await Promise.all([one(), one(), one()]);
  return api(`/api/library/trays/${id}`, { method: 'PUT', body: to });
}

// ---------- Taking a background away ----------
export const hasBackground = (asset) => !asset.alpha && asset.kind !== 'model';
const cutPlace = (profile, asset) => `/api/library/${profile}/files/${asset}/cut`;
// The brush for one single picture. Gives the character as it is afterwards.
export async function paintOver(api, profile, id, saved) {
  let last = saved;
  const now = () => { const a = last.assets.find((x) => x.id === id); return { now: a.cut || a.alpha ? a.urls.shown ?? a.urls.original : null, steps: a.cuts?.length ?? 0, before: a.urls.before }; };
  const ask = (query, body) => async () => { last = await api(`${cutPlace(profile, id)}${query}`, body); return now(); };
  await brushWindow({
    title: now().now ? 'Put the edge right' : 'What belongs to it?',
    says: now().now ? 'Paint roughly over what is missing or too much. The app finds the exact edge by itself.' : 'Paint one rough line over all of it, from top to bottom. The app finds the exact edge by itself. Then paint over whatever is still missing or too much.',
    ...now(),
    send: (what, picture) => ask(`?marks=${what}`, { method: 'POST', raw: picture, type: 'image/png' })(),
    back: ask('', { method: 'POST', body: { back: true } }),
  });
  return last;
}
// Where the eyes of a picture are: somebody clicks on the pupils, and the library keeps it with the file. Gives the profile, or null when nothing changed.
export async function markEyes(api, profile, id, name) {
  const asset = (await api('/api/library')).find((p) => p.id === profile)?.assets?.find((a) => a.id === id);
  if (!asset) throw new Error('That file is not in the library any more.');
  const eyes = await eyeWindow({ asset, name });
  return eyes ? api(`/api/library/${profile}/files/${id}`, { method: 'PUT', body: { eyes } }) : null;
}
// By itself, and with the brush where the app can't tell what belongs to it.
export async function cutItOut(api, profile, id, wish = {}) {
  const { help, ...saved } = await api(cutPlace(profile, id), { method: 'POST', body: wish });
  return help ? paintOver(api, profile, id, saved) : saved;
}

// A small picture that starts to move when the mouse is over it.
export function thumb(asset, { alt = '' } = {}) {
  const box = el('span', { class: 'see-through thumb-box' }, asset.thumbUrl ? [el('img', { src: asset.thumbUrl, alt, draggable: false })] : [el('span', { class: 'hint', textContent: asset.kind === 'model' ? '3D' : '' })]);
  if (!asset.made || asset.frames < 2) return box;
  let player = null;
  box.addEventListener('pointerenter', () => { player ??= framePlayer(asset, { most: 240 }); box.replaceChildren(player.node); });
  box.addEventListener('pointerleave', () => { player?.close(); player = null; box.replaceChildren(el('img', { src: asset.thumbUrl, alt, draggable: false })); });
  return box;
}

// Plays the pictures of a movement on a canvas, the way it is set.
function framePlayer(asset, { most = 720 } = {}) {
  const s = Math.min(1, most / Math.max(asset.width, asset.height));
  const node = el('canvas', { width: Math.max(1, Math.round(asset.width * s)), height: Math.max(1, Math.round(asset.height * s)) });
  const pen = node.getContext('2d');
  const [bx, by, bw, bh] = asset.made.box ?? [0, 0, asset.width, asset.height];
  const player = { node, playing: true, at: 0, asset, close: () => { player.gone = true; player.frames?.close(); }, step: (n) => { player.playing = false; player.at = (player.at + n + asset.frames) % asset.frames; } };
  Frames.open(asset.urls).then((frames) => {
    player.frames = frames;
    let started = performance.now();
    let shown = -1;
    const next = (now) => {
      if (player.gone) return;
      if (player.playing) player.at = frames.at((now - started) / 1000, player.asset.loop ?? 'again');
      if (player.again) { started = now; player.again = false; }
      const picture = frames.ready(player.at);
      if (!picture) frames.soon(player.at);
      else if (shown !== player.at) {
        shown = player.at;
        pen.clearRect(0, 0, node.width, node.height);
        pen.drawImage(picture, bx * s, by * s, bw * s, bh * s);
        frames.soon((player.at + 1) % frames.count, 3);
      }
      requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  }).catch((err) => console.warn(err.message));
  return player;
}

// Fills dialog. hooks: { api, safely, newScene({ uses, background }): makes a video with them, changed(): after the library has changed }
export function shelfWindow(dialog, { api, safely, newScene, changed = () => {} }) {
  let profiles = [];
  let aside = [];
  let tab = 'all';
  let open = null; // { id, asset }: what is shown on the right
  let choose = null; // a scene asks for one, see open below
  let busy = null; // what is arriving
  let problems = [];
  let showing = null; // what draws the large preview, to be closed again
  let marking = null; // 'wheels' while somebody marks them
  let cutting = null; // the id of the file that is being cut out
  let ground = ''; // what the large preview stands on, to see its edge

  const list = el('div', { class: 'shelf-list' });
  const side = el('div', { class: 'shelf-side' });
  const head = el('div', { class: 'shelf-top' });
  const body = el('div', { class: 'shelf-body' }, [list, side]);
  const input = el('input', { type: 'file', multiple: true, accept: ACCEPTS, hidden: true });
  const folder = el('input', { type: 'file', multiple: true, hidden: true });
  folder.webkitdirectory = true;
  let to = null; // where chosen files go
  for (const i of [input, folder]) i.addEventListener('change', () => { const files = [...i.files].filter((f) => !f.name.startsWith('.')); i.value = ''; if (files.length) bring(files, to); });
  dialog.replaceChildren(head, body, input, folder);
  dialog.addEventListener('close', () => { stopShowing(); choose = null; });
  // A file dropped beside the marked places must not replace the whole page.
  dialog.addEventListener('dragover', (e) => e.preventDefault());
  dialog.addEventListener('drop', (e) => e.preventDefault());
  dropOn(side, (files) => { if (who() && !busy) bring(files, { profile: who().id }); });

  const who = () => profiles.find((p) => p.id === open?.id) ?? null;
  const here = (p) => (p.assets ?? []).filter((a) => !a.away);
  const which = () => { const p = who(); return p ? (p.assets ?? []).find((a) => a.id === open.asset && !a.away) ?? here(p).at(-1) ?? null : null; };
  const stopShowing = () => { showing?.close?.(); showing = null; };

  async function reload() {
    [profiles, aside] = await Promise.all([api('/api/library'), api('/api/library/aside')]);
    if (open && !who()) open = null;
    draw();
    drawThumbs().catch((err) => console.warn(err.message));
  }
  // Something on the server has changed one of them.
  const take = (saved) => { profiles = profiles.some((p) => p.id === saved.id) ? profiles.map((p) => (p.id === saved.id ? saved : p)) : [...profiles, saved]; changed(); };
  const change = (fn) => safely(async () => { try { const saved = await fn(); if (saved?.id) take(saved); } finally { draw(); } });
  const edit = (p, a, what) => change(() => api(`/api/library/${p.id}/files/${a.id}`, { method: 'PUT', body: what }))();

  async function bring(files, target) {
    problems = [];
    busy = { ...target, text: 'Bringing it in' };
    draw();
    try {
      const { added, problems: odd, profiles: fresh } = await bringFiles(api, files, target.profile ? { profile: target.profile } : { type: target.type }, (text) => { busy.text = text; const line = dialog.querySelector('.arriving-text'); if (line) line.textContent = text; });
      problems = odd;
      for (const p of fresh) take(p);
      const last = added.at(-1);
      if (last) open = { id: last.profile, asset: last.asset };
    } catch (err) {
      problems = [{ name: null, why: err.message }];
    } finally {
      busy = null;
      draw();
      drawThumbs().catch((err) => console.warn(err.message));
    }
  }

  // The pictures that the AI copies from are here already. One click makes a file for scenes out of one, and the picture itself stays as it is.
  const useReference = (p, { url }, n) => safely(async () => {
    const got = await fetch(url);
    if (!got.ok) throw new Error('That picture could not be read.');
    await bring([new File([await got.blob()], `${p.name}${n ? ` ${n + 1}` : ''}.png`, { type: 'image/png' })], { profile: p.id });
  });
  function references(p, none) {
    if (!p.pictures.length && !p.earlier?.length) return [];
    const earlier = p.earlier ?? [];
    const row = p.pictures.length ? [
      el('p', { class: 'hint', textContent: `The AI copies ${p.name} from ${p.pictures.length === 1 ? 'this picture' : 'these pictures'}. Click on one to use it in your scenes too. The app can cut it out there, and the picture itself stays as it is.` }),
      el('div', { class: 'shelf-refs' }, p.pictures.map((picture, i) => el('button', { type: 'button', title: 'Use it in my scenes', disabled: !!busy, onclick: useReference(p, picture, i) }, [el('img', { src: picture.url, alt: `Picture ${i + 1} of ${p.name}`, loading: 'lazy' })]))),
    ] : [];
    const before = earlier.length ? [el('details', {}, [el('summary', { textContent: `Before cropping, or removed (${earlier.length})` }), ...earlier.map((e) => el('div', { class: 'row' }, [
      el('img', { src: e.url, alt: '', class: 'shelf-earlier', loading: 'lazy' }),
      el('button', { type: 'button', textContent: e.now && p.pictures.some((x) => x.file === e.now) ? 'Use this one again' : 'Bring back', onclick: () => change(() => api(`/api/library/${p.id}/earlier/${e.file}`, { method: 'POST', body: {} }))() }),
      el('button', { type: 'button', class: 'danger', textContent: 'Delete for good', onclick: () => { if (confirm('Delete this picture for good? This can\'t be undone.')) change(() => api(`/api/library/${p.id}/earlier/${e.file}`, { method: 'DELETE', body: {} }))(); } }),
    ]))])] : [];
    return none ? [...row, ...before] : [el('details', {}, [el('summary', { textContent: `Reference pictures for the AI (${p.pictures.length})` }), ...row, ...before])];
  }

  // The app can't draw a 3D file by itself, so the page makes the small picture of it, once.
  let drawing = false;
  async function drawThumbs() {
    if (drawing) return;
    drawing = true;
    try {
      for (;;) {
        const [p, a] = profiles.flatMap((x) => here(x).filter((y) => y.kind === 'model' && !y.thumb && !y.noThumb).map((y) => [x, y]))[0] ?? [];
        if (!a) return;
        try {
          const { showFigure } = await import('./figures/show3d.js');
          const figure = await showFigure(el('canvas'), a.urls.shown ?? a.urls.original, { width: 360, height: 360 });
          const picture = await figure.picture();
          figure.close();
          take(await api(`/api/library/${p.id}/files/${a.id}/thumb`, { method: 'POST', raw: picture, type: 'image/png' }));
          drawList();
        } catch (err) { a.noThumb = true; console.warn(err.message); }
      }
    } finally { drawing = false; }
  }

  // ---------- The list ----------
  function adder(type) {
    const [, one] = KINDS[type];
    const arriving = busy && busy.type === type;
    const node = el('button', { type: 'button', class: 'shelf-add', disabled: !!busy, onclick: () => { to = { type }; input.click(); } }, arriving
      ? [el('progress'), el('span', { class: 'arriving-text', textContent: busy.text })]
      : [el('b', { textContent: '+' }), el('span', { textContent: `Add ${one}` }), el('small', { textContent: 'Drop files here, or click' })]);
    dropOn(node, (files) => { if (!busy) bring(files, { type }); });
    return node;
  }
  function card(p) {
    const files = here(p);
    const best = files.at(-1);
    const on = open?.id === p.id;
    const node = el('div', { class: `shelf-card${on ? ' on' : ''}` }, [
      el('button', { type: 'button', class: 'shelf-open', 'aria-pressed': String(on), onclick: () => { open = { id: p.id, asset: best?.id }; marking = null; draw(); } }, [
        best ? thumb(best) : el('span', { class: 'see-through thumb-box' }, p.pictures[0] ? [el('img', { src: p.pictures[0].url, alt: '', class: 'faint' })] : []),
        el('strong', { textContent: p.name }),
        el('small', { textContent: best ? [files.length > 1 ? count(files.length, 'file') : whatItIs(best), p.type !== 'place' && p.tall ? `${twoFor(p.tall)} m tall` : null].filter(Boolean).join(' · ') : `Only ${count(p.pictures.length, 'reference picture')} for the AI` }),
      ]),
      choose && files.some((a) => !choose.not?.(a)) ? el('button', { type: 'button', class: 'primary wide', textContent: choose.label, onclick: () => pickOne(p, [p.id === open?.id ? which() : best, ...files].find((a) => a && !choose.not?.(a))) }) : null,
    ]);
    dropOn(node, (dropped) => { if (!busy) bring(dropped, { profile: p.id }); });
    return node;
  }
  const pickOne = (p, a) => { const { use } = choose; dialog.close(); use({ profile: p.id, asset: a.id, name: p.name }); };

  function drawHead() {
    const tabs = [['all', 'All'], ...Object.entries(KINDS).map(([id, [title]]) => [id, title])];
    head.replaceChildren(
      el('div', { class: 'between' }, [
        el('h2', { textContent: choose ? choose.title : 'My characters and things' }),
        el('button', { type: 'button', textContent: 'Close', onclick: () => dialog.close() }),
      ]),
      el('p', { class: 'hint', textContent: 'Drop your own files here: pictures, sprite sheets, numbered pictures, GIF, WebM or MOV, and 3D files (GLB, GLTF). With a transparent background they are ready at once, from any other the app can cut them out. Your files are never changed, and they stay on this Mac.' }),
      el('div', { class: 'row' }, [
        ...tabs.map(([id, text]) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(tab === id), textContent: text, onclick: () => { tab = id; draw(); } })),
        el('button', { type: 'button', class: 'quiet', textContent: 'Choose a whole folder', disabled: !!busy, onclick: () => { to = { type: tab === 'all' ? 'character' : tab }; folder.click(); } }),
      ]),
      ...problems.map((x) => el('p', { class: 'warn', role: 'alert', textContent: x.name ? `${x.name}: ${x.why}` : x.why })),
    );
  }
  function drawList() {
    const shown = tab === 'all' ? Object.keys(KINDS) : [tab];
    const top = list.scrollTop;
    list.replaceChildren(...shown.flatMap((type) => {
      const own = profiles.filter((p) => p.type === type).sort((a, b) => (here(b).length > 0) - (here(a).length > 0));
      return [el('section', {}, [el('h3', { textContent: KINDS[type][0] }), el('div', { class: 'shelf-grid' }, [adder(type), ...own.map(card)])])];
    }), ...(aside.length ? [el('details', { class: 'shelf-aside' }, [
      el('summary', { textContent: `Put aside (${aside.length})` }),
      ...aside.map((p) => el('div', { class: 'row' }, [
        el('span', { textContent: `${p.name}, ${count(p.count, 'file')}` }),
        el('button', { type: 'button', textContent: 'Bring back', onclick: safely(async () => { await api(`/api/library/aside/${p.id}`, { method: 'POST', body: {} }); changed(); await reload(); }) }),
        el('button', { type: 'button', class: 'danger', textContent: 'Delete for good', onclick: safely(async () => { if (!confirm(`Delete ${p.name} and all its files for good? This can't be undone. Videos that use it keep their own copy.`)) return; await api(`/api/library/aside/${p.id}`, { method: 'DELETE', body: {} }); await reload(); }) }),
      ])),
    ])] : []));
    list.scrollTop = top;
  }

  // ---------- One of them ----------
  // The large preview: the picture, the movement or the 3D figure, with the line where it stands on the ground.
  function preview(p, a) {
    const box = el('div', { class: `see-through shelf-preview ${a.kind === 'model' ? '' : ground}` });
    if (a.kind === 'model') {
      const canvas = el('canvas');
      box.append(canvas, el('p', { class: 'hint over-picture', textContent: 'Drag to turn it' }));
      const mine = { close() { this.gone = true; this.figure?.close(); }, state: {} };
      showing = mine;
      const [width, height] = [420, 440];
      import('./figures/show3d.js').then(({ showFigure }) => showFigure(canvas, a.urls.shown ?? a.urls.original, { width, height })).then((figure) => {
        if (mine.gone) return figure.close();
        mine.figure = figure;
        mine.state.clip ??= figure.info.clips[0]?.name;
        const started = performance.now();
        const next = (now) => { if (mine.gone) return; figure.show((now - started) / 1000, mine.state); requestAnimationFrame(next); };
        requestAnimationFrame(next);
        return null;
      }).catch((err) => { box.replaceChildren(el('p', { class: 'warn', textContent: err.message })); });
      return box;
    }
    const inner = el('div', { class: 'shelf-inner' });
    inner.style.aspectRatio = `${a.width} / ${a.height}`;
    if (a.made) { showing = framePlayer(a); inner.append(showing.node); } else { showing = { close() {} }; inner.append(el('img', { src: a.urls.shown ?? a.urls.original, alt: p.name, draggable: false })); }
    if (p.type !== 'place') {
      // Where it touches the ground, to be dragged up and down, and the middle of it to be dragged to the side.
      const line = el('div', { class: 'foot-line', role: 'slider', tabIndex: 0, 'aria-label': 'Where it touches the ground', 'aria-valuemin': 0, 'aria-valuemax': 100 }, [el('span', { textContent: 'Ground' }), el('i')]);
      const spot = { ...a.foot };
      const put = () => { line.style.top = `${spot.y * 100}%`; line.querySelector('i').style.left = `${spot.x * 100}%`; line.setAttribute('aria-valuenow', Math.round(spot.y * 100)); };
      put();
      let held = false;
      line.addEventListener('pointerdown', (e) => { held = true; line.setPointerCapture(e.pointerId); e.preventDefault(); });
      line.addEventListener('pointermove', (e) => {
        if (!held) return;
        const r = inner.getBoundingClientRect();
        spot.y = Math.min(1, Math.max(0.02, (e.clientY - r.top) / r.height));
        if (e.target.tagName === 'I' || e.shiftKey) spot.x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        put();
      });
      const done = () => { if (held) { held = false; edit(p, a, { foot: { ...spot, from: Math.min(spot.from ?? spot.x, spot.x), to: Math.max(spot.to ?? spot.x, spot.x) } }); } };
      line.addEventListener('pointerup', done);
      line.addEventListener('pointercancel', () => { held = false; Object.assign(spot, a.foot); put(); });
      line.addEventListener('keydown', (e) => { const by = { ArrowUp: -0.005, ArrowDown: 0.005 }[e.key]; if (by) { e.preventDefault(); spot.y = Math.min(1, Math.max(0.02, spot.y + by)); put(); clearTimeout(line.wait); line.wait = setTimeout(() => { held = true; done(); }, 700); } });
      inner.append(line);
    }
    // The wheels of a picture: press on the middle of one and drag to its edge.
    const rings = el('div', { class: `rings${marking ? ' marking' : ''}` });
    const ratio = a.width / a.height;
    const ring = (w) => { const i = el('i'); Object.assign(i.style, { left: `${(w.x - w.r / ratio) * 100}%`, top: `${(w.y - w.r) * 100}%`, width: `${(2 * w.r * 100) / ratio}%`, height: `${2 * w.r * 100}%` }); return i; };
    const wheels = a.wheels ?? [];
    if (marking || wheels.length) rings.append(...wheels.map(ring));
    if (marking) {
      let now = null;
      const at = (e) => { const r = inner.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
      rings.addEventListener('pointerdown', (e) => { const [x, y] = at(e); now = { x, y, r: 0.01 }; now.node = ring(now); rings.append(now.node); rings.setPointerCapture(e.pointerId); });
      rings.addEventListener('pointermove', (e) => { if (!now) return; const [x, y] = at(e); now.r = Math.min(0.5, Math.max(0.005, Math.hypot((x - now.x) * ratio, y - now.y))); const fresh = ring(now); now.node.replaceWith(fresh); now.node = fresh; });
      rings.addEventListener('pointerup', () => { if (now?.r > 0.012) edit(p, a, { wheels: [...wheels, { x: now.x, y: now.y, r: now.r }].slice(-4) }); else now?.node.remove(); now = null; });
    }
    inner.append(rings);
    // Places inside that look like the background. Only somebody who sees it can say whether that is an eye or a gap.
    if (a.cut?.way === 'plain' && a.kind === 'picture') inner.append(...a.cut.holes.map((h) => { const b = el('button', { type: 'button', class: 'hole', title: 'This is background too: take it out', 'aria-label': 'Take this place out too', textContent: '×', disabled: !!cutting, onclick: () => cut(p, a, { taken: [[h.x, h.y]] }) }); Object.assign(b.style, { left: `${h.x * 100}%`, top: `${h.y * 100}%` }); return b; }));
    box.append(inner);
    if (a.alpha) box.append(el('div', { class: 'grounds', role: 'group', 'aria-label': 'What it stands on here' }, [['', 'Squares'], ['on-light', 'Light'], ['on-dark', 'Dark'], ['on-evening', 'Evening']].map(([id, text]) => el('button', { type: 'button', class: id || 'see-through', title: text, 'aria-label': text, 'aria-pressed': String(ground === id), onclick: () => { ground = id; for (const g of ['on-light', 'on-dark', 'on-evening']) box.classList.toggle(g, g === id); for (const b of box.querySelectorAll('.grounds button')) b.setAttribute('aria-pressed', String(b.title === text)); } }))));
    return box;
  }
  const cut = (p, a, wish) => safely(async () => {
    cutting = a.id;
    drawSide();
    try { take(wish === 'brush' ? await paintOver(api, p.id, a.id, p) : await cutItOut(api, p.id, a.id, wish)); } finally { cutting = null; draw(); }
  })();
  function cutParts(p, a) {
    if (a.kind === 'model') return [];
    if (cutting === a.id) return [el('p', { class: 'banner' }, [el('progress'), ' Cutting it out. This takes a few seconds, a film a minute or two.'])];
    const single = a.kind === 'picture';
    const brush = (text) => (single ? el('button', { type: 'button', textContent: text, onclick: () => cut(p, a, 'brush') }) : null);
    if (hasBackground(a)) {
      if (p.type === 'place') return [];
      return [el('div', { class: 'banner' }, [
        el('p', { textContent: `This ${a.made && a.kind !== 'sheet' ? 'film' : 'picture'} still has its background, so its whole rectangle would stand in the scene.` }),
        el('div', { class: 'row' }, [el('button', { type: 'button', class: 'primary', textContent: 'Cut it out', onclick: () => cut(p, a, {}) }), brush('With a brush')]),
        el('p', { class: 'hint', textContent: single ? 'The app does it on this Mac. Your file itself stays as it is.' : 'This works in front of one plain colour, such as a green or a white wall. Your file itself stays as it is.' }),
      ])];
    }
    if (!a.cut) return a.cuts || !single ? [] : [el('div', { class: 'row' }, [brush('Take something away with a brush')])];
    const holes = a.cut.way === 'plain' ? a.cut.holes : [];
    return [
      holes.length ? el('p', { class: 'hint', textContent: single ? `Is there background left inside, for example between an arm and the body? Click on its ×. ${holes.length > 1 ? 'Leave eyes and teeth as they are.' : 'If it is an eye, leave it.'}` : 'Is there background left inside, for example between an arm and the body?' }) : null,
      el('div', { class: 'row' }, [
        brush('Correct it with a brush'),
        holes.length && !single ? el('button', { type: 'button', textContent: 'Take out the places inside too', onclick: () => cut(p, a, { inside: true }) }) : null,
        el('button', { type: 'button', textContent: 'One step back', disabled: !a.cuts?.length, onclick: () => cut(p, a, { back: true }) }),
        el('button', { type: 'button', textContent: 'The whole picture again', onclick: () => cut(p, a, { whole: true }) }),
      ]),
    ].filter(Boolean);
  }
  const field = (label, value, use, { min, max, step = 'any', after = null } = {}) => {
    const line = el('input', { type: 'number', value, min, max, step, onchange: (e) => { if (e.target.value !== '' && Number.isFinite(Number(e.target.value))) use(Number(e.target.value)); } });
    return el('label', {}, [label, after ? el('span', { class: 'with-unit' }, [line, el('span', { textContent: after })]) : line]);
  };
  const choice = (label, options, value, use) => el('label', {}, [label, el('select', { onchange: (e) => use(e.target.value) }, options.map(([id, text]) => el('option', { value: id, textContent: text, selected: id === value })))]);

  // What it is, and how it moves. Only what counts for this kind of file.
  function settings(p, a) {
    const out = [];
    if (a.guessed) out.push(el('p', { class: 'banner' }, [`This looks like a sprite sheet with ${a.grid.columns} columns and ${a.grid.rows} ${a.grid.rows === 1 ? 'row' : 'rows'}. Is the preview right? If not, change the numbers below.`]));
    if (a.kind === 'sheet') {
      out.push(el('div', { class: 'fields' }, [
        field('Columns', a.grid.columns, (v) => edit(p, a, { grid: { ...a.grid, columns: v, count: 0 } }), { min: 1, max: 64, step: 1 }),
        field('Rows', a.grid.rows, (v) => edit(p, a, { grid: { ...a.grid, rows: v, count: 0 } }), { min: 1, max: 64, step: 1 }),
        field('Pictures in all', a.grid.count, (v) => edit(p, a, { grid: { ...a.grid, count: v } }), { min: 1, max: 4096, step: 1 }),
      ]));
    }
    if (a.made) {
      const steps = showing;
      out.push(
        el('div', { class: 'row' }, [
          el('button', { type: 'button', textContent: 'Pause', onclick: (e) => { steps.playing = !steps.playing; e.target.textContent = steps.playing ? 'Pause' : 'Play'; } }),
          el('button', { type: 'button', textContent: 'One back', onclick: () => steps.step(-1) }),
          el('button', { type: 'button', textContent: 'One on', onclick: () => steps.step(1) }),
          el('span', { class: 'hint', textContent: `${count(a.frames, 'picture')}, ${twoFor(a.seconds)} s` }),
        ]),
        el('div', { class: 'fields' }, [
          field('Pictures a second', Math.round(a.fps * 10) / 10, (v) => edit(p, a, { fps: v }), { min: 1, max: 60 }),
          choice('It plays', Object.entries(LOOPS), a.loop ?? 'again', (v) => edit(p, a, { loop: v })),
        ]),
      );
    }
    if (a.kind === 'picture') out.push(el('div', { class: 'row' }, [el('button', { type: 'button', textContent: 'This is a sprite sheet', onclick: () => edit(p, a, { kind: 'sheet' }) })]));
    if (a.kind === 'sheet') out.push(el('div', { class: 'row' }, [el('button', { type: 'button', textContent: 'No, it is one single picture', onclick: () => edit(p, a, { kind: 'picture' }) })]));
    if (a.kind === 'model') out.push(...figureParts(p, a));
    if (['vehicle', 'prop'].includes(p.type) && a.kind !== 'model') {
      out.push(el('div', { class: 'row' }, [
        el('button', { type: 'button', class: marking ? 'primary' : '', textContent: marking ? 'Done with the wheels' : a.wheels?.length ? `Change the wheels (${a.wheels.length})` : 'Mark its wheels', onclick: () => { marking = marking ? null : 'wheels'; draw(); } }),
        marking && a.wheels?.length ? el('button', { type: 'button', textContent: 'Take the marks away', onclick: () => edit(p, a, { wheels: [] }) }) : null,
        el('span', { class: 'hint', textContent: marking ? 'Press on the middle of a wheel in the picture and drag to its edge.' : 'Then they turn exactly as far as it drives.' }),
      ]));
    }
    if (['character', 'vehicle', 'prop'].includes(p.type) && a.kind === 'picture') {
      out.push(el('div', { class: 'row' }, [
        el('button', { type: 'button', textContent: a.eyes?.length ? 'Change its eyes' : 'Make its eyes move', onclick: change(async () => { await markEyes(api, p.id, a.id, p.name); }) }),
        el('span', { class: 'hint', textContent: 'One click on each pupil. Then it can look around and blink in your scenes.' }),
      ]));
    }
    return out;
  }
  // What a 3D file can do, to try it out.
  function figureParts(p, a) {
    const { clips = [], moves = [], can = {}, triangles, pictures = [], credit, missing = [], feelings = [], wheels = [] } = a.figure ?? {};
    const state = showing.state;
    const names = [...clips.map((c) => [c.name, `${c.name}, ${twoFor(c.seconds)} s`]), ...moves.map((m) => [m, `${m} (made by the app)`])];
    const yes = [['look', 'turns its head'], ['eyes', 'moves its eyes'], ['blink', 'blinks'], ['mouth', 'opens its mouth'], ['feelings', 'shows feelings'], ['reach', 'reaches for things'], ['grip', 'closes its hands'], ['roll', 'its wheels turn']].filter(([k]) => can[k]).map(([, t]) => t);
    const slider = (label, from, to_, use) => el('label', {}, [label, el('input', { type: 'range', min: from, max: to_, step: (to_ - from) / 100, value: 0, oninput: (e) => use(Number(e.target.value)) })]);
    return [
      names.length ? choice('Movement', names, clips[0]?.name ?? 'Stands', (v) => { state.clip = v; }) : el('p', { class: 'hint', textContent: 'There is no skeleton in this file, so it moves only as a whole.' }),
      el('div', { class: 'fields' }, [
        can.look ? slider('Head, left and right', -70, 70, (v) => { state.look = { ...state.look, yaw: -v }; }) : null,
        can.look ? slider('Head, up and down', -40, 40, (v) => { state.look = { ...state.look, pitch: v }; }) : null,
        can.eyes ? slider('Eyes, left and right', -30, 30, (v) => { state.eyes = { ...state.eyes, yaw: -v }; }) : null,
        can.blink ? slider('Eyelids', 0, 1, (v) => { state.blink = v; }) : null,
        can.mouth ? slider('Mouth', 0, 1, (v) => { state.mouth = v; }) : null,
        ...feelings.map((f) => slider(`Face: ${f}`, 0, 1, (v) => { state.feeling = { ...state.feeling, [f]: v }; })),
        can.roll ? slider('Wheels', 0, 6, (v) => { state.roll = v; }) : null,
      ].filter(Boolean)),
      el('p', { class: 'hint', textContent: [yes.length ? `It ${yes.join(', ')}.` : null, `${triangles.toLocaleString('en-US')} triangles, ${count(pictures.length, 'picture')} on it.`, wheels.length ? `${count(wheels.length, 'wheel')} found.` : null].filter(Boolean).join(' ') }),
      ...missing.map((m) => el('p', { class: 'warn', textContent: m })),
      credit && (credit.author || credit.license) ? el('p', { class: 'hint', textContent: `Made by ${credit.author ?? 'somebody'}${credit.license ? `, licence: ${credit.license}` : ''}.` }) : null,
    ].filter(Boolean);
  }

  function drawSide() {
    const p = who();
    const top = side.scrollTop;
    const wanted = p && which();
    stopShowing();
    if (!p) return side.replaceChildren(el('p', { class: 'hint', textContent: profiles.some((x) => here(x).length) ? 'Click on one to see it and to set how tall it is.' : 'Nothing here yet. Start with one picture of your character: drop it on "Add a character".' }));
    const files = here(p);
    const old = (p.assets ?? []).filter((a) => a.away);
    const name = el('input', { value: p.name, maxLength: 40, 'aria-label': 'Name', class: 'shelf-name', onchange: (e) => change(() => api(`/api/library/${p.id}`, { method: 'PUT', body: { name: e.target.value } }))() });
    const large = wanted ? preview(p, wanted) : null;
    const checked = el('span', { class: 'hint' });
    side.replaceChildren(
      name,
      ...(large ? [large] : [el('h3', { textContent: p.pictures.length ? 'Which picture should stand in your scenes?' : 'No file for scenes yet' }), ...references(p, true)]),
      el('div', { class: 'shelf-files' }, [
        ...files.map((a) => el('button', { type: 'button', class: a === wanted ? 'on' : '', title: `${a.name}, ${whatItIs(a)}`, 'aria-pressed': String(a === wanted), onclick: () => { open = { id: p.id, asset: a.id }; marking = null; drawSide(); } }, [thumb(a), el('small', { textContent: a.name })])),
        el('button', { type: 'button', class: 'more', disabled: !!busy, onclick: () => { to = { profile: p.id }; input.click(); } }, busy?.profile === p.id ? [el('progress'), el('small', { class: 'arriving-text', textContent: busy.text })] : [el('b', { textContent: '+' }), el('small', { textContent: files.length ? 'Another pose or movement' : 'Another file' })]),
      ]),
      ...(wanted ? cutParts(p, wanted) : []),
      ...(wanted ? [
        choose?.not?.(wanted) ? el('p', { class: 'hint', textContent: choose.not(wanted) })
          : choose ? el('button', { type: 'button', class: 'primary big wide', textContent: choose.label, onclick: () => pickOne(p, wanted) })
          : el('button', { type: 'button', class: 'primary big wide', textContent: p.type === 'place' ? 'Make a scene in this place' : 'Put it in a new scene', onclick: safely(async () => { dialog.close(); await newScene(p.type === 'place' ? { background: { profile: p.id, asset: wanted.id } } : { uses: [{ profile: p.id, asset: wanted.id }] }); }) }),
        p.type === 'place' ? null : tallField(p),
        ...settings(p, wanted),
        el('details', {}, [
          el('summary', { textContent: 'The file, and where it belongs' }),
          el('label', {}, ['Name of this file', el('input', { value: wanted.name, maxLength: 60, onchange: (e) => edit(p, wanted, { name: e.target.value }) })]),
          choice('It belongs to', Object.entries(KINDS).map(([id, [title]]) => [id, title]), p.type, (v) => change(() => api(`/api/library/${p.id}`, { method: 'PUT', body: { type: v } }))()),
          el('p', { class: 'hint', textContent: `${wanted.original.length === 1 ? wanted.original[0].name : count(wanted.original.length, 'file')}, ${megabytes(wanted.bytes)}, ${wanted.kind === 'model' ? '3D' : `${wanted.width} by ${wanted.height} points`}. ${wanted.maker ? 'It came with the app. Made ' : 'Kept exactly as you gave it.'}` }, wanted.maker ? [...madeBy(wanted.maker), '.'] : []),
          el('div', { class: 'row' }, [
            el('button', { type: 'button', textContent: 'Check that it is unchanged', onclick: safely(async (e) => { e.target.disabled = true; try { const { same } = await api(`/api/library/${p.id}/files/${wanted.id}/check`); checked.textContent = same ? 'It is still exactly the file you gave.' : 'This file is damaged or gone. Add it again from your own copy.'; checked.classList.toggle('warn', !same); } finally { e.target.disabled = false; } }) }),
            wanted.original.length === 1 ? el('a', { class: 'button', href: `${wanted.urls.original}?save=${encodeURIComponent(wanted.original[0].name)}`, download: wanted.original[0].name, textContent: 'Save a copy of the original' }) : null,
          ]),
          checked,
          el('div', { class: 'row' }, [
            el('button', { type: 'button', textContent: 'Also use it as a reference picture for the AI', disabled: wanted.kind === 'model' && !wanted.thumb, onclick: safely(async (e) => { e.target.disabled = true; take(await api(`/api/library/${p.id}/files/${wanted.id}/reference`, { method: 'POST', body: {} })); checked.classList.remove('warn'); checked.textContent = `Done. ${p.name} now has ${count(who().pictures.length, 'reference picture')} for the AI.`; }) }),
            el('button', { type: 'button', textContent: 'Put this file aside', onclick: () => change(() => api(`/api/library/${p.id}/files/${wanted.id}`, { method: 'DELETE', body: {} }))() }),
          ]),
        ]),
      ].filter(Boolean) : []),
      ...(wanted ? references(p, false) : []),
      ...(old.length ? [el('details', {}, [el('summary', { textContent: `Files put aside (${old.length})` }), ...old.map((a) => el('div', { class: 'row' }, [
        el('span', { textContent: a.name }),
        el('button', { type: 'button', textContent: 'Bring back', onclick: () => change(() => api(`/api/library/${p.id}/files/${a.id}/back`, { method: 'POST', body: {} }))() }),
        el('button', { type: 'button', class: 'danger', textContent: 'Delete for good', onclick: () => { if (confirm(`Delete the file ${a.name} for good? This can't be undone.`)) change(() => api(`/api/library/${p.id}/files/${a.id}?for=good`, { method: 'DELETE', body: {} }))(); } }),
      ]))])] : []),
      el('div', { class: 'row' }, [el('button', { type: 'button', class: 'quiet danger', textContent: `Put all of ${p.name} aside`, onclick: safely(async () => { if (!confirm(`Put ${p.name} aside? You can bring it back at the end of the list. Videos that use it keep their own copy.`)) return; await api(`/api/library/${p.id}`, { method: 'DELETE', body: {} }); open = null; changed(); await reload(); }) })]),
    );
    side.scrollTop = top;
    return undefined;
  }
  // How tall it really is. Its size in every scene follows from that and from how far away it stands.
  function tallField(p) {
    const said = el('span', { class: 'hint', textContent: feet(p.tall ?? 1.7) });
    const save = (v) => change(() => api(`/api/library/${p.id}`, { method: 'PUT', body: { tall: v } }))();
    const line = el('input', { type: 'number', min: 0.02, max: 40, step: 0.05, value: twoFor(p.tall ?? 1.7), oninput: (e) => { if (Number(e.target.value) > 0) said.textContent = feet(Number(e.target.value)); }, onchange: (e) => { if (Number(e.target.value) > 0) save(Number(e.target.value)); } });
    return el('label', {}, ['How tall is it really, from the ground to the top?', el('span', { class: 'with-unit' }, [line, el('span', { textContent: 'metres' }), said])]);
  }

  function draw() {
    if (!dialog.open) return;
    drawHead();
    drawList();
    drawSide();
  }

  return {
    reload,
    // choice: { title, label, type, use({ profile, asset, name }), not } when a scene asks for one of them. not(asset): why that one can't be it, or null.
    open: async ({ choice: wanted = null, type = null, id = null } = {}) => {
      choose = wanted;
      tab = type ?? 'all';
      problems = [];
      marking = null;
      open = id ? { id } : wanted ? null : open;
      if (!dialog.open) dialog.showModal();
      await reload();
    },
  };
}
