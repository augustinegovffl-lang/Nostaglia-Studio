// How the 100 points are given: how much each part counts for one kind of video, and what a number of points means. It is folded away in the
// settings of the Autopilot, because nobody has to touch it.
import { el } from './dom.js';
import { button, hint } from './pilot-parts.js';

// api(url, options): asks the server. changed(): called after the reports were worked out again.
export function pointsPart({ api, changed }) {
  let now = null;
  let kind = null;
  const inside = el('div', {}, [hint('One moment...')]);
  const node = el('details', { class: 'points', ontoggle: () => { if (node.open && !now) ask(); } }, [el('summary', { textContent: 'How the 100 points are given' }), inside]);
  // What came of the last press stands beside it. After an error the numbers stay as somebody typed them.
  const said = { points: hint('', { role: 'status' }), limits: hint('', { role: 'status' }) };
  const tell = (part, text = '', looks = 'hint') => { for (const [id, p] of Object.entries(said)) Object.assign(p, { textContent: id === part ? text : '', className: looks, hidden: id !== part || !text }); };
  async function ask(body) {
    const part = body?.limits === undefined ? 'points' : 'limits';
    try {
      now = await api('/api/autopilot/points', body && { method: 'PUT', body });
      tell(part, body ? 'Saved. The reports so far are counted this way too.' : '');
      if (body) changed();
      draw();
    } catch (err) {
      if (!now) inside.replaceChildren(said.points);
      tell(part, err.message, 'warn');
    }
  }
  const number = (name, value, about, onchange) => el('label', {}, [name, el('span', { class: 'with-unit' }, [el('input', { type: 'number', min: 0, max: 100, value, oninput: onchange })]), about ? el('small', { textContent: about }) : null]);
  function draw() {
    kind ??= now.kinds[0].id;
    const { points, own } = now.kinds.find((k) => k.id === kind);
    const mine = { ...points };
    const from = Object.fromEntries(now.limits.map((l) => [l.id, l.from]));
    const sum = hint('');
    const save = button('Save', () => ask({ mode: kind, points: mine }), { class: 'primary' });
    const add = () => { const n = Object.values(mine).reduce((a, b) => a + Number(b), 0); Object.assign(sum, { textContent: n === 100 ? 'Together 100 points.' : `Together ${n} points. They have to be 100.`, className: n === 100 ? 'hint' : 'warn' }); save.disabled = n !== 100; };
    add();
    inside.replaceChildren(...[
      hint('Each kind of video can count other things. The nine parts are always 100 points together.'),
      el('div', { class: 'row', role: 'radiogroup', 'aria-label': 'What kind of video' }, now.kinds.map((k) => button(`${k.name}${k.own ? ' (changed)' : ''}`, () => { kind = k.id; tell(); draw(); }, { class: 'chip', 'aria-pressed': String(k.id === kind) }))),
      el('div', { class: 'points-fields' }, now.parts.map((p) => number(p.name, points[p.id], points[p.id] === now.usual[p.id] ? '' : `Usually ${now.usual[p.id]}`, (e) => { mine[p.id] = e.target.value; add(); }))),
      el('div', { class: 'row' }, [save, own ? button('Back to the usual ones', () => ask({ mode: kind, points: null })) : null, sum]), said.points,
      el('h4', { textContent: 'What the points mean' }),
      el('div', { class: 'points-fields' }, now.limits.map((l) => number(`${l.name}, from`, l.from, l.about, (e) => { from[l.id] = e.target.value; }))),
      hint(`Below the last number: ${now.weak.name}. ${now.weak.about} A serious mistake, like somebody who is there twice, always stops a video, whatever its points are.`),
      el('div', { class: 'row' }, [button('Save these', () => ask({ limits: from })), now.limits.some((l) => l.from !== l.usual) ? button('Back to 90, 80 and 70', () => ask({ limits: null })) : null]), said.limits,
    ]);
  }
  tell();
  return { node };
}
