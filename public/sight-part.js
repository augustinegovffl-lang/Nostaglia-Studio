// What the app can notice by itself about movement, faces, things and clothes, and the three free tools that it can do more with. None of them is
// fetched before somebody presses its button, and the button says how large it is. What it shows comes from src/sight/table.js.
import { el } from './dom.js';
import { badge, button, hint } from './pilot-parts.js';

const ORDER = ['faces', 'body', 'things']; // the smallest one that adds the most comes first
const right = (c) => (c ? `${c.found} of ${c.bad} found, ${c.wrong} of ${c.good} good ones called wrong` : 'Nothing to count');

// api(url, more): asks the server. changed(): a tool has arrived.
export function sightPart(api, { changed = () => {} } = {}) {
  const node = el('div', { class: 'sight' });
  const failed = el('p', { class: 'warn', role: 'alert', hidden: true });
  let now = null;
  let was = '';
  const show = (next) => {
    const before = now?.tools.filter((t) => t.here).length;
    now = next;
    if (before !== undefined && before < now.tools.filter((t) => t.here).length) changed();
    draw();
  };
  const ask = async (body) => {
    failed.hidden = true;
    try { show(await api('/api/autopilot/sight', body && { method: 'POST', body })); } catch (err) { Object.assign(failed, { textContent: err.message, hidden: false }); if (!now) node.replaceChildren(failed); }
  };

  // One tool: what it does, how large it is, and its one button. bright: the one that comes next.
  function tool(t, bright) {
    const coming = now.bringing?.id === t.id ? now.bringing : null;
    if (coming && !coming.error) {
      bar.setAttribute('aria-label', `${t.name}: how much has arrived`);
      move(coming.share);
    }
    return el('li', {}, [
      el('div', { class: 'between' }, [el('strong', { textContent: t.name }), t.here ? badge('Here') : badge(t.size, 'open')]),
      el('p', { textContent: `${t.does}.` }),
      hint(`Free, made by others: ${t.by.join(' and ')} (${t.licence.join(', ')}). It runs only on this Mac.`),
      coming?.error ? el('p', { class: 'warn', textContent: coming.error }) : null,
      t.here ? null : coming && !coming.error ? el('div', { class: 'row' }, [bar, much, button('Stop', () => ask({ what: 'stop' }), { class: 'quiet' })])
        : button(coming?.error ? 'Try again' : `Get it (${t.size})`, () => ask({ what: 'get', tool: t.id }), { class: bright ? 'primary' : '', disabled: !!now.bringing && !now.bringing.error }),
    ].filter(Boolean));
  }
  // How far the one that is coming is. Only this changes while it comes, so nothing jumps under somebody who reads the table.
  const [bar, much] = [el('progress', { max: 1, value: 0 }), el('span', {})];
  const move = (share) => { bar.value = share; much.textContent = `${Math.round(share * 100)} of 100`; };
  const named = (id) => now.tools.find((t) => t.id === id);
  const row = (r) => el('tr', {}, [
    el('th', { scope: 'row', textContent: r.name }),
    el('td', { textContent: r.without }),
    el('td', {}, [r.tool ? badge(named(r.tool).here ? `${named(r.tool).name}: here` : `${named(r.tool).name}, ${named(r.tool).size}`, named(r.tool).here ? '' : 'open') : null, r.adds ? el('span', { textContent: r.adds }) : null].filter(Boolean)),
    el('td', { textContent: right(r.counted) }),
    el('td', { textContent: r.open ?? '' }),
  ]);

  function draw() {
    const { share, ...bringing } = now.bringing ?? {};
    if (share !== undefined) move(share);
    const next = JSON.stringify([now.tools, bringing]);
    if (next === was) return;
    was = next;
    const first = ORDER.find((id) => !named(id).here);
    node.replaceChildren(
      hint('The app looks at every finished scene. Three free tools can tell it things that Gemma can\'t see or has to guess. The app works without them, and nothing is fetched before you press a button.'),
      failed,
      el('ul', { class: 'bare tools' }, ORDER.map((id) => tool(named(id), id === first))),
      el('h3', { textContent: 'Your eight things and your own characters, and who can tell them' }),
      el('div', { class: 'wide' }, [el('table', {}, [
        el('colgroup', {}, [15, 15, 28, 19, 23].map((w) => el('col', { style: `width:${w}%` }))),
        el('thead', {}, [el('tr', {}, ['', 'Without a tool', 'With a free tool', 'How often it was right', 'What stays open'].map((t) => el('th', { scope: 'col', textContent: t })))]),
        el('tbody', {}, now.rows.map(row)),
      ])]),
      hint('Counted on December 29 and 30, 2026, on another computer: real walks out of films, the scenes of your older videos, figures drawn for it, and clips that were made wrong on purpose. On new videos it will be a little worse. Whatever a tool says is a hint. Only you decide what stays.'),
    );
  }
  return { node, load: () => ask(), look: async () => { if (now?.bringing && !now.bringing.error) await ask(); } };
}
