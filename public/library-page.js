// The panel with characters, vehicles, environments, objects and visual styles that can be used in any video.
import { el } from './dom.js';
import { wayOfUsed } from './ways-page.js';

const TYPES = {
  character: ['Characters', 'Add a character', 'Everyone keeps the same face, shape, clothes and cartoon style in every scene. The first one you use is the hero.'],
  vehicle: ['Vehicles', 'Add a vehicle', ''],
  place: ['Environments', 'Add an environment', ''],
  prop: ['Objects', 'Add an object', ''],
  style: ['Visual styles', 'Add a visual style', 'A picture with the light, colours and mood you want. Nothing else is copied from it.'],
};
const SIZE = 'Such as: half a metre tall, 20 litres';
const MOST = 8;
const DRAWN = 'Stays a flat drawing with black outlines, instead of 3D';
const COUNTED = (n) => (n === 1 ? '1 picture' : `${n} pictures`);

// Fills box and keeps it up to date.
//   api(path, { method, body, raw, type })   talks to the app
//   used()           the profiles in the video: ids, or the video's own copies of them
//   use(id, on)      puts a profile in the video, brings its copy up to date, or takes it out. Works before the video exists.
//   safely(fn)       shows what went wrong
//   setWay(id, what) how the pictures of one of them are used in the open video: { way, words }. Without it, or before there is a video, nobody can choose
export function libraryPanel(box, { api, used, use, safely, setWay = null }) {
  let profiles = [];
  let adding = null; // the type of profile that is being added
  const copyOf = (p) => used().find((u) => (u.id ?? u) === p.id);
  const isOld = (p) => {
    const copy = copyOf(p);
    return !!copy?.id && JSON.stringify([copy.name, copy.description, !!copy.drawn, copy.size || '', copy.pictures]) !== JSON.stringify([p.name, p.words ?? p.description, !!p.drawn, p.size || '', p.pictures.map((x) => x.file)]);
  };

  const reload = async () => {
    profiles = await api('/api/library');
    for (const u of [...used()]) if (!u.id && !profiles.some((p) => p.id === u)) await use(u, false); // deleted meanwhile
    draw();
  };
  // Change a profile, and the open video with it.
  const change = (fn) => safely(async () => {
    try {
      const saved = await fn();
      if (saved?.id && copyOf(saved)) await (saved.pictures.length ? use(saved.id, true) : use(saved.id, false));
    } finally {
      await reload();
    }
  });
  const send = async (id, files) => {
    let saved;
    for (const file of files) saved = await api(`/api/library/${id}/pictures`, { method: 'POST', raw: file, type: file.type || 'image/png' });
    return saved;
  };
  const chooser = (onFiles) => {
    const input = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
    input.addEventListener('change', () => { if (input.files.length) onFiles([...input.files]); });
    return input;
  };

  function form(type) {
    let files = [];
    const name = el('input', { maxLength: 40, placeholder: { character: 'The driver', vehicle: 'Red jeep', prop: 'Fuel can', place: 'The green hills', style: 'Red evening' }[type] });
    const description = el('input', { maxLength: 400, placeholder: 'Only what the pictures don\'t make clear' });
    const game = el('input', { maxLength: 60, placeholder: 'Everything with the same game belongs together' });
    const person = el('input', { type: 'checkbox' });
    const size = el('input', { maxLength: 120, placeholder: SIZE });
    const drawn = el('input', { type: 'checkbox' });
    const list = el('div', { class: 'thumbs' });
    const input = chooser((more) => {
      files = [...files, ...more].slice(0, MOST);
      list.replaceChildren(...files.map((f) => el('img', { src: URL.createObjectURL(f), alt: f.name })));
    });
    const save = el('button', { type: 'button', class: 'primary', textContent: 'Save' });
    save.addEventListener('click', () => change(async () => {
      if (!files.length) throw new Error('Choose at least one picture first.');
      save.disabled = true;
      try {
        const made = await api('/api/library', { method: 'POST', body: { type, name: name.value, description: description.value, game: game.value, person: person.checked, drawn: drawn.checked, size: size.value } });
        try {
          await send(made.id, files);
        } catch (err) {
          await api(`/api/library/${made.id}`, { method: 'DELETE', body: {} });
          throw err;
        }
        adding = null;
        await use(made.id, true);
      } finally {
        save.disabled = false;
      }
    })());
    return el('div', { class: 'profile adding' }, [
      el('label', {}, ['Name', name]),
      el('div', { class: 'row' }, [el('button', { type: 'button', textContent: 'Choose pictures', onclick: () => input.click() }), input, el('span', { class: 'hint', textContent: `Up to ${MOST}. ${type === 'character' ? 'Best: front, side, back and the face.' : 'Different sides work best.'}` })]),
      list,
      el('label', {}, ['Game (optional)', game]),
      el('label', {}, ['Description (optional)', description]),
      ...(['vehicle', 'prop'].includes(type) ? [el('label', {}, ['Real size (optional)', size])] : []),
      ...(type === 'character' ? [el('label', { class: 'tick' }, [drawn, DRAWN]), el('label', { class: 'tick' }, [person, 'These are photos of a real person (they become a cartoon character)'])] : []),
      el('div', { class: 'row' }, [save, el('button', { type: 'button', class: 'quiet', textContent: 'Cancel', onclick: () => { adding = null; draw(); } })]),
    ]);
  }

  // What has to stay the same about them: what was measured in their first picture, and what somebody has written. See src/approval/profile.js.
  const opened = new Set(); // whose profile is open, so that it stays open when the page is drawn again
  function looksOf(p) {
    const inside = el('div', { class: 'looks' });
    let asked = false;
    const fill = safely(async () => {
      if (asked) return;
      asked = true;
      const { traits, measured } = await api(`/api/library/${p.id}/looks`);
      const texts = Object.fromEntries(traits.map((t) => [t.id, t.text]));
      inside.replaceChildren(
        ...(measured.length ? [el('dl', {}, measured.flatMap((m) => [el('dt', { textContent: m.name }), el('dd', {}, [
          ...(m.colours ? [el('span', { class: 'swatches' }, m.colours.map((c) => el('span', { style: `background:${c}`, title: c })))] : []), el('span', { textContent: m.text })])]))]
          : [el('p', { class: 'hint', textContent: `Colours and proportions can be measured when ${p.name} is alone in front of a plain background. Crop the first picture, or add one like that and remove the others.` })]),
        ...traits.map((t) => el('label', {}, [t.name, el('input', { value: t.text, maxLength: 100, placeholder: `Such as: ${t.example}`, onchange: (e) => { texts[t.id] = e.target.value; change(() => api(`/api/library/${p.id}`, { method: 'PUT', body: { looks: texts } }))(); } })])),
        el('p', { class: 'hint', textContent: 'What you write here goes to the picture AI with every scene. What was measured is compared with every new picture of it before you are asked.' }),
      );
    });
    const box = el('details', { class: 'looks-of', open: opened.has(p.id), ontoggle: (e) => { if (e.target.open) { opened.add(p.id); fill(); } else opened.delete(p.id); } }, [el('summary', { textContent: 'How it has to look' }), inside]);
    if (opened.has(p.id)) fill();
    return box;
  }

  function card(p) {
    const input = chooser((files) => change(() => send(p.id, files))());
    const set = (key) => (e) => change(() => api(`/api/library/${p.id}`, { method: 'PUT', body: { [key]: e.target.value } }))();
    return el('div', { class: 'profile' }, [
      el('label', { class: 'tick' }, [
        el('input', { type: 'checkbox', checked: !!copyOf(p), disabled: !p.pictures.length && !copyOf(p), onchange: (e) => safely(async () => { try { await use(p.id, e.target.checked); } finally { draw(); } })() }),
        el('strong', { textContent: p.name }),
      ]),
      el('div', { class: 'thumbs' }, p.pictures.map((picture, i) => el('button', {
        type: 'button', title: 'Crop or remove this picture', 'aria-label': `Crop or remove picture ${i + 1} of ${p.name}`,
        onclick: () => cropper(p, picture),
      }, [el('img', { src: picture.url, alt: '' })]))),
      setWay && copyOf(p)?.how ? wayOfUsed(copyOf(p), safely(async (what) => { try { await setWay(p.id, what); } finally { draw(); } })) : null,
      isOld(p) ? el('div', { class: 'row' }, [el('button', { type: 'button', textContent: 'Use the newest version in this video', onclick: safely(async () => { await use(p.id, true); draw(); }) })]) : null,
      p.type === 'style' || !p.pictures.length ? null : looksOf(p),
      p.from ? el('p', { class: 'hint', textContent: 'Drawn by the app for one of your videos, and you said yes to it.' }) : null,
      el('details', {}, [
        el('summary', { textContent: `Change (${COUNTED(p.pictures.length)})` }),
        el('label', {}, ['Name', el('input', { value: p.name, maxLength: 40, onchange: set('name') })]),
        el('label', {}, ['Game (optional)', el('input', { value: p.game || '', maxLength: 60, onchange: set('game') })]),
        el('label', {}, ['Description (optional)', el('input', { value: p.description, maxLength: 400, onchange: set('description') })]),
        ['vehicle', 'prop'].includes(p.type) ? el('label', {}, ['Real size (optional)', el('input', { value: p.size || '', maxLength: 120, placeholder: SIZE, onchange: set('size') })]) : null,
        p.type === 'character' ? el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: !!p.drawn, onchange: (e) => change(() => api(`/api/library/${p.id}`, { method: 'PUT', body: { drawn: e.target.checked } }))() }), DRAWN]) : null,
        el('div', { class: 'row' }, [
          el('button', { type: 'button', textContent: 'Add pictures', disabled: p.pictures.length >= MOST, onclick: () => input.click() }), input,
          el('button', {
            type: 'button', class: 'danger', textContent: 'Delete',
            onclick: () => { if (confirm(`Delete ${p.name} from your library? Videos that already use it keep their own copy.`)) change(() => api(`/api/library/${p.id}`, { method: 'DELETE', body: {} }))(); },
          }),
        ]),
      ]),
    ]);
  }

  // Drag a box around the part that counts. Screenshots of games are full of buttons and scenery.
  function cropper(p, picture) {
    const image = el('img', { src: picture.url, alt: p.name, draggable: false });
    const frame = el('div', { class: 'frame', hidden: true });
    const stage = el('div', { class: 'cropping' }, [image, frame]);
    let from = null;
    let part = null; // in parts of the whole, 0 to 1
    const at = (e) => {
      const r = image.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height].map((v) => Math.min(1, Math.max(0, v)));
    };
    stage.addEventListener('pointerdown', (e) => { from = at(e); stage.setPointerCapture(e.pointerId); });
    stage.addEventListener('pointermove', (e) => {
      if (!from) return;
      const to = at(e);
      part = { x: Math.min(from[0], to[0]), y: Math.min(from[1], to[1]), w: Math.abs(from[0] - to[0]), h: Math.abs(from[1] - to[1]) };
      frame.hidden = false;
      for (const [key, v] of [['left', part.x], ['top', part.y], ['width', part.w], ['height', part.h]]) frame.style[key] = `${v * 100}%`;
      keep.disabled = part.w * image.naturalWidth < 16 || part.h * image.naturalHeight < 16;
    });
    for (const end of ['pointerup', 'pointercancel']) stage.addEventListener(end, () => { from = null; });
    const dialog = el('dialog', { class: 'card' });
    const close = () => { dialog.close(); dialog.remove(); };
    dialog.addEventListener('cancel', () => dialog.remove());
    const keep = el('button', {
      type: 'button', class: 'primary', textContent: 'Keep only the box', disabled: true,
      onclick: () => change(async () => {
        const w = part.w * image.naturalWidth;
        const h = part.h * image.naturalHeight;
        // Small characters are enlarged, so that the picture model gets enough of them to copy.
        const scale = Math.min(4, Math.max(1, 768 / Math.max(w, h)));
        const canvas = el('canvas', { width: Math.round(w * scale), height: Math.round(h * scale) });
        const pen = canvas.getContext('2d');
        pen.imageSmoothingQuality = 'high';
        pen.drawImage(image, part.x * image.naturalWidth, part.y * image.naturalHeight, w, h, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((done) => { canvas.toBlob(done, 'image/png'); });
        close();
        return api(`/api/library/${p.id}/pictures?instead=${picture.file}`, { method: 'POST', raw: blob, type: 'image/png' });
      })(),
    });
    dialog.append(
      el('p', { textContent: `Drag a box around ${p.name}, without buttons, numbers or other things.` }),
      stage,
      el('div', { class: 'row' }, [
        keep,
        el('button', { type: 'button', textContent: 'Remove this picture', onclick: () => { close(); change(() => api(`/api/library/${p.id}/pictures/${picture.file}`, { method: 'DELETE', body: {} }))(); } }),
        el('button', { type: 'button', class: 'quiet', textContent: 'Close', onclick: close }),
      ]),
    );
    document.body.append(dialog);
    dialog.showModal();
  }

  function draw() {
    box.replaceChildren(...Object.entries(TYPES).map(([type, [title, add, hint]]) => el('section', { class: 'library' }, [
      el('div', { class: 'between' }, [el('h3', { textContent: title }), el('button', { type: 'button', textContent: add, onclick: () => { adding = type; draw(); } })]),
      hint ? el('p', { class: 'hint', textContent: hint }) : null,
      ...(adding === type ? [form(type)] : []),
      el('div', { class: 'profiles' }, [
        ...profiles.filter((p) => p.type === type).map(card),
        ...used().filter((u) => u.type === type && !profiles.some((p) => p.id === u.id)).map((u) => el('div', { class: 'profile' }, [
          el('strong', { textContent: u.name }),
          el('p', { class: 'hint', textContent: 'Deleted from your library. This video still has its own copy.' }),
          el('button', { type: 'button', textContent: 'Take it out of this video', onclick: safely(async () => { await use(u.id, false); draw(); }) }),
        ])),
      ]),
    ])));
  }

  return { reload, draw };
}
