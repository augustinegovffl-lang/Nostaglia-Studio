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
