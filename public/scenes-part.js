// The report of a film scene by scene: where every part of a scene comes from, what went to an AI for it, and what was measured in it. It is only asked for when
// somebody opens it.
import { el } from './dom.js';
import { sceneChecks } from './film-part.js';
import { sceneGets } from './gets-page.js';
import { hint } from './pilot-parts.js';

// Both answers of the app that belong to it. at: the address of the video.
export const askScenes = (api, at) => async () => { const [{ scenes }, gets] = await Promise.all([api(`${at}/seen`), api(`${at}/approval/gets`)]); return { scenes, gets }; };

const measured = (rows) => (rows.length ? el('ul', {}, sceneChecks(rows).map(({ level, text }) => el('li', { class: level === 'warn' ? 'warn' : '', textContent: text }))) : hint('Nothing was measured in it yet.'));

// load(): what askScenes gives.
export function scenesPart(load) {
  const box = el('div', {});
  const fold = el('details', { class: 'by-scene' }, [el('summary', { textContent: 'Scene by scene: where everything comes from, and what was measured' }), box]);
  let asked = false;
  fold.addEventListener('toggle', async () => {
    if (!fold.open || asked) return;
    asked = true;
    box.replaceChildren(hint('One moment…'));
    try {
      const { scenes, gets } = await load();
      const from = new Map(gets.scenes.map((s) => [s.id, s]));
      box.replaceChildren(...scenes.map((s, i) => el('section', { class: 'scene-seen' }, [
        !s.url ? el('div', { class: 'blank', textContent: '?' }) : s.moves ? el('video', { src: `${s.url}#t=0.4`, controls: true, playsInline: true, preload: 'metadata' }) : el('img', { src: s.url, alt: s.name, loading: 'lazy' }),
        el('div', {}, [
          el('h3', { textContent: scenes.length > 1 ? `${s.n}. ${s.name}` : s.name }), measured(s.rows),
          ...(from.has(s.id) ? [el('details', {}, [el('summary', { textContent: gets.files ? 'Where every part of it comes from' : 'What the picture AI gets for it' }), sceneGets(from.get(s.id), i, false, gets.files)])] : []),
        ]),
      ])));
    } catch (err) { asked = false; box.replaceChildren(el('p', { class: 'warn', textContent: err.message })); }
  });
  return fold;
}
