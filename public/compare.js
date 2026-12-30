// A finished picture beside the pictures it had to copy, large enough to see whether the face and the clothes are right.
import { el } from './dom.js';
import { zoomable } from './zoom.js';

// items: [{ title, picture, clip, refs: [{ name, url, by }], checks }]. clip: a film, in the place of the picture. at: which one is shown first.
export function compare(items, at = 0) {
  const dialog = el('dialog', { class: 'card compare', 'aria-label': 'Compare side by side' });
  const close = () => { dialog.close(); dialog.remove(); };
  const draw = () => {
    const { title, picture, clip, refs, checks = [] } = items[at];
    dialog.replaceChildren(
      el('div', { class: 'between' }, [el('h2', { textContent: title }), el('button', { type: 'button', class: 'quiet', textContent: 'Close', onclick: close })]),
      el('div', { class: 'beside' }, [
        el('figure', {}, [picture ? zoomable(el('img', { src: picture, alt: title })) : clip ? el('video', { src: clip, controls: true, playsInline: true, preload: 'metadata' }) : el('div', { class: 'blank', textContent: 'No picture yet' }), el('figcaption', { textContent: picture ? 'Made by the app. Click a picture to look closer.' : 'Made by the app' })]),
        el('div', { class: 'originals' }, refs.length ? refs.map((r) => el('figure', {}, [zoomable(el('img', { src: r.url, alt: r.name })), el('figcaption', { textContent: `${r.name} (${{ you: 'your picture', ai: 'painted by an AI' }[r.by] ?? 'made by the app'})` })])) : [el('p', { class: 'hint', textContent: 'There is no picture of yours to compare this with.' })]),
      ]),
      ...checks.map((c) => el('p', { class: c.level === 'warn' ? 'warn' : 'hint', textContent: c.text })),
      ...(items.length > 1 ? [el('div', { class: 'row' }, [
        el('button', { type: 'button', textContent: 'Previous', disabled: at === 0, onclick: () => { at -= 1; draw(); } }),
        el('span', { class: 'hint', textContent: `${at + 1} of ${items.length}` }),
        el('button', { type: 'button', textContent: 'Next', disabled: at === items.length - 1, onclick: () => { at += 1; draw(); } }),
      ])] : []),
    );
  };
  draw();
  dialog.addEventListener('cancel', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}
