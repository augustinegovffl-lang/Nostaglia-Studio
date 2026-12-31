// Small helpers to build the page.
export const $ = (sel) => document.querySelector(sel);

export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node) node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...[].concat(children).filter((c) => c != null));
  return node;
}

// A table that fits into every window: in a narrow one each of its rows is a card, with the name of the column before what stands in it, see .as-cards in styles.css.
// columns: their names, without the one for the rows. rows: [[name, [cell, ...]], ...], and a cell is a text or a list of elements. widths: of all columns, in percent.
export const cardTable = (columns, rows, widths = []) => el('div', { class: 'wide as-cards' }, [el('table', {}, [
  ...(widths.length ? [el('colgroup', {}, widths.map((w) => el('col', { style: `width:${w}%` })))] : []),
  el('thead', {}, [el('tr', {}, ['', ...columns].map((textContent) => el('th', { scope: 'col', textContent })))]),
  el('tbody', {}, rows.map(([name, cells]) => el('tr', {}, [el('th', { scope: 'row', textContent: name }), ...cells.map((cell, i) => el('td', { 'data-of': columns[i] }, cell))]))),
])]);

// Who has made a file that comes with the app, and under which licence, with a link to where it is from. by: { by, license, url }.
export const madeBy = (by) => [`by ${by.by}, `, el('a', { href: by.url, target: '_blank', rel: 'noopener', textContent: by.license })];

// Whether the app can draw 3D films by itself, in a browser without a window, see src/drawer.js. Then no page has to stay open for them.
export const draws = { alone: false };
export const staysOpen = (text) => (draws.alone ? '' : text);

// A list to choose from, with a label. groups: { name: [[value, text], ...] }; the group without a name comes first.
export function pick(label, groups, value, use) {
  const option = ([id, text]) => el('option', { value: id, textContent: text, selected: String(id) === String(value ?? '') });
  return el('label', {}, [label, el('select', { onchange: (e) => use(e.target.value) },
    Object.entries(groups).flatMap(([name, list]) => (name ? [el('optgroup', { label: name }, list.map(option))] : list.map(option))))]);
}
