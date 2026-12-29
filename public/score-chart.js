// The points of every checked video, one dot after the other. A full dot is a video that passes, a ring is one with a mistake that no points
// make up for. Pointing at a dot, or going there with the keyboard, says which video it is, and a press opens its report.
import { el } from './dom.js';
import { when } from './pilot-parts.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, props = {}, children = []) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) n.setAttribute(k, v); n.append(...children); return n; };
const [W, H, LEFT, RIGHT, TOP, BOTTOM] = [1160, 170, 34, 76, 12, 26];

// history: [{ at, title, modeName, percent, critical, band }], the oldest first. good: from how many points on a video counts as good.
export function scoreHistory(history, { good = 80, open = () => {} } = {}) {
  const x = (i) => LEFT + (history.length === 1 ? 0.5 : i / (history.length - 1)) * (W - LEFT - RIGHT);
  const y = (p) => TOP + (1 - p / 100) * (H - TOP - BOTTOM);
  const tip = el('div', { class: 'chart-tip', role: 'status', hidden: true });
  const text = (at, words, more = {}) => { const t = svg('text', { x: at[0], y: at[1], ...more }); t.textContent = words; return t; };
  const show = (h, i) => { tip.replaceChildren(el('strong', { textContent: `${Math.round(h.percent)} of 100` }), el('span', { textContent: `${h.title}, ${h.modeName}, ${when(h.at)}${h.critical ? '. Does not pass' : ''}` })); tip.hidden = false; tip.style.left = `${(x(i) / W) * 100}%`; tip.style.top = `${(y(h.percent) / H) * 100}%`; tip.classList.toggle('left', i > history.length / 2); };
  const dots = history.map((h, i) => {
    const dot = svg('g', { class: `dot${h.critical ? ' ring' : ''}`, tabindex: '0', role: 'button', 'aria-label': `${h.title}: ${Math.round(h.percent)} of 100${h.critical ? ', does not pass' : ''}` }, [svg('circle', { class: 'hit', cx: x(i), cy: y(h.percent), r: 13 }), svg('circle', { class: 'mark', cx: x(i), cy: y(h.percent), r: 5 })]);
    for (const e of ['pointerenter', 'focus']) dot.addEventListener(e, () => show(h, i));
    for (const e of ['pointerleave', 'blur']) dot.addEventListener(e, () => { tip.hidden = true; });
    dot.addEventListener('click', () => open(h));
    dot.addEventListener('keydown', (e) => { if (['Enter', ' '].includes(e.key)) { e.preventDefault(); open(h); } });
    return dot;
  });
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Points of every checked video over time' }, [
    ...[0, 50, 100].flatMap((p) => [svg('line', { class: 'grid', x1: LEFT, x2: W - RIGHT, y1: y(p), y2: y(p) }), text([LEFT - 8, y(p) + 4], String(p), { 'text-anchor': 'end' })]),
    svg('line', { class: 'aim', x1: LEFT, x2: W - RIGHT, y1: y(good), y2: y(good) }), text([W - RIGHT + 8, y(good) + 4], `good: ${good}`),
    svg('polyline', { class: 'way', points: history.map((h, i) => `${x(i)},${y(h.percent)}`).join(' ') }), ...dots,
    text([LEFT, H - 4], when(history[0].at)), text([W - RIGHT, H - 4], when(history.at(-1).at), { 'text-anchor': 'end' }),
  ]);
  return el('figure', { class: 'chart' }, [
    el('figcaption', {}, [el('h3', { textContent: 'Points of every checked video' }), el('span', { class: 'key' }, [el('i', { class: 'full' }), 'passes', el('i', { class: 'ring' }), 'has a mistake that no points make up for'])]),
    el('div', { class: 'plot' }, [chart, tip]),
    el('details', {}, [el('summary', { textContent: 'The same as a table' }), el('table', {}, [
      el('thead', {}, [el('tr', {}, ['Video', 'Kind', 'When', 'Points', 'Passes'].map((textContent) => el('th', { textContent })))]),
      el('tbody', {}, history.toReversed().map((h) => el('tr', {}, [h.title, h.modeName, when(h.at), String(Math.round(h.percent)), h.critical ? 'no' : 'yes'].map((textContent) => el('td', { textContent }))))),
    ])]),
  ]);
}
