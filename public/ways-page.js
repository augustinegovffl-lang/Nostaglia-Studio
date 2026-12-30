// How the app may use somebody's own pictures: Preserve, Adapt or Create, for one picture or for a whole kind of thing. What each way does is decided in
// src/approval/ways.js, and what comes out of it always stands beside their picture first, see approval-page.js.
import { el } from './dom.js';

export const WAYS = {
  preserve: { name: 'Preserve', says: 'Every scene copies your picture itself, as closely as the AI can.' },
  adapt: { name: 'Adapt', says: 'It is drawn once in the style of the video. You see it beside your picture first.' },
  create: { name: 'Create', says: 'Your picture stays out. Somebody or something new is drawn from words, and you see it first.' },
};
export const SORTS = { character: 'Characters', vehicle: 'Vehicles', place: 'Places', clothing: 'Clothing', prop: 'Things' };
const ONE = { character: 'Somebody', vehicle: 'A vehicle', prop: 'A thing', clothing: 'Clothes' };

// Three buttons, one of them pressed. pick(way) is called with another one.
const three = (now, pick, label, off = false) => el('div', { class: 'three-ways', role: 'group', 'aria-label': label }, Object.entries(WAYS).map(([id, { name, says }]) => el('button', {
  type: 'button', textContent: name, title: says, disabled: off, 'aria-pressed': String(id === now), onclick: () => { if (id !== now) pick(id); },
})));

// For one picture. asset: { name, kind, sort, how, person, description, file }. how: the way now, or null while the app waits for a choice.
// set({ way, words }) and set({ sort }) keep it.
export function wayOf(asset, set, { off = false } = {}) {
  const words = el('div', { class: 'wish', hidden: true });
  const ask = () => {
    const box = el('textarea', { rows: 2, maxLength: 300, placeholder: 'For example: an old sailor with a white beard and a yellow raincoat' });
    words.replaceChildren(el('label', {}, [`What should be drawn instead of ${asset.name}?`, box]), el('div', { class: 'row' }, [
      el('button', { type: 'button', class: 'primary', textContent: 'Use these words', onclick: () => { if (box.value.trim()) set({ way: 'create', words: box.value.trim() }); else box.focus(); } }),
      el('button', { type: 'button', class: 'quiet', textContent: 'Back', onclick: () => { words.hidden = true; } }),
    ]));
    words.hidden = false;
    box.focus();
  };
  const says = !asset.how ? 'There may be a real person in this picture, so only you can say how it may be used. Choose Preserve only when nobody real is in it. Nothing is drawn before you choose.' : WAYS[asset.how].says;
  return el('div', { class: 'way-of' }, [
    el('div', { class: 'row' }, [
      asset.kind === 'place' ? null : el('select', { 'aria-label': `What ${asset.name} is`, disabled: off, onchange: (e) => set({ sort: e.target.value }) }, Object.entries(ONE).map(([value, textContent]) => el('option', { value, textContent, selected: value === (asset.sort ?? 'character') }))),
      three(asset.how, (way) => (way === 'create' && !asset.description ? ask() : set({ way })), `How the picture of ${asset.name} is used`, off),
    ].filter(Boolean)),
    el('p', { class: asset.how ? 'hint' : 'warn', textContent: says }), words,
  ]);
}

// For somebody or something from the library, in the open video. u: { name, how, means, drawn, person, description, words }, as the video has it.
// set({ way, words }) keeps it.
export function wayOfUsed(u, set, { off = false } = {}) {
  const box = el('textarea', { rows: 2, maxLength: 300, value: u.words || u.description || '', placeholder: 'For example: an old sailor with a white beard and a yellow raincoat' });
  const words = el('div', { class: 'wish', hidden: true }, [
    el('label', {}, [`What should be made instead of ${u.name}?`, box]),
    el('div', { class: 'row' }, [
      el('button', { type: 'button', class: 'primary', textContent: 'Use these words', onclick: () => { if (box.value.trim()) set({ way: 'create', words: box.value.trim() }); else box.focus(); } }),
      el('button', { type: 'button', class: 'quiet', textContent: 'Back', onclick: () => { words.hidden = true; } }),
    ]),
  ]);
  return el('div', { class: 'way-of' }, [
    three(u.how, (way) => { if (way === 'create') { words.hidden = false; box.focus(); } else set({ way }); }, `How the pictures of ${u.name} are used in this video`, off),
    el('p', { class: 'hint', textContent: u.means }), words,
  ]);
}

// For whole kinds of things. ways: { character: 'preserve', ... }, set(kind, way). fresh: whether they also see whoever and wherever the app makes up for its
// own story before a scene uses it, setFresh(on).
export function waysTable({ ways, set, fresh, setFresh, off = false }) {
  return el('div', { class: 'ways-table' }, [
    el('p', { class: 'hint', textContent: 'Preserve keeps your picture as it is. Adapt draws it in the style of the video. Create makes something new from words. You see every new drawing beside your picture before a scene uses it.' }),
    ...Object.entries(SORTS).map(([sort, name]) => el('div', { class: 'between' }, [el('span', { textContent: name }), three(ways[sort] ?? 'preserve', (way) => set(sort, way), `How pictures of ${name.toLowerCase()} are used`, off)])),
    ...(setFresh ? [el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: fresh, disabled: off, onchange: (e) => setFresh(e.target.checked) }), 'Also show me the characters and places that the app makes up, before a scene uses them'])] : []),
    el('p', { class: 'hint', textContent: 'In a scene of your own files, such as Cinematic Gaming Nostalgia, your file itself is used. There the app only places it, with light and shadow.' }),
  ]);
}
