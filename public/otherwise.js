// After "Something is wrong": what the app can change by itself in a scene of the film, one press each, see src/lab/otherwise.js. Every one of them is planned through
// before it is shown, which takes a moment, so nobody asks for it before somebody needs it.
//   ask(): gives { changes: [{ id, says, seconds }] }.   take(id): the scene is changed like that, and made again.   then: words that stand under them.
import { el } from './dom.js';

export function otherwise({ ask, take, then = null }) {
  const says = el('p', { class: 'hint', role: 'status', textContent: 'Looking what the app can change by itself ...' });
  const row = el('div', { class: 'row tight ways-on' });
  const box = el('div', { class: 'otherwise' }, [says, row, ...(then ? [el('p', { class: 'hint', textContent: then })] : [])]);
  const chip = ({ id, says: words, seconds }) => el('button', {
    type: 'button', class: 'chip', textContent: words, title: `The scene lasts ${Math.round(seconds * 10) / 10} seconds then`,
    onclick: async () => {
      const all = [...row.children];
      for (const b of all) b.disabled = true;
      try { await take(id); } finally { for (const b of all) b.disabled = false; }
    },
  });
  ask().then(({ changes }) => {
    says.textContent = 'Press one of these, and the app makes the scene again like that:';
    row.replaceChildren(...changes.map(chip));
    for (const o of [says, row]) o.hidden = !changes.length;
  }).catch((err) => { console.error(err); says.hidden = true; });
  return box;
}
