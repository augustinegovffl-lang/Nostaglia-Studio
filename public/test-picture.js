// One picture to try things out, before a whole story is made from the same references, and the report about it: what was sent, with
// which settings, how long it took and how much memory it needed.
import { el, pick } from './dom.js';

const gb = (bytes) => `${(bytes / 2 ** 30).toFixed(1)} GB`;
const time = (s) => (s < 90 ? `${Math.round(s)} seconds` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);
const DETAIL = { best: 'Best', balanced: 'Balanced', fast: 'Fast' };

// The report as lines: [[what, value], …]. made: how a picture was made, as the app saved it.
export function reportOf(made) {
  const { measured: m, sent = [], from = [] } = made;
  const lines = [];
  if (m) {
    lines.push(['Generation time', `${time(m.seconds)}, with loading the model`]);
    lines.push(['Most memory, picture model', m.model ? gb(m.model) : 'Not measured']);
    if (m.mac) {
      lines.push(['Most memory, whole Mac', `${gb(m.mac.most)} of ${gb(m.mac.total)} (${gb(m.mac.before)} before it started)`]);
      if (m.mac.swapMost !== undefined) lines.push(['Moved to the disk meanwhile', gb(Math.max(0, m.mac.swapMost - m.mac.swapBefore))]);
    } else lines.push(['Most memory, whole Mac', 'Not measured']);
  } else lines.push(['Time and memory', 'Not recorded for this picture']);
  const yours = sent.filter((r) => r.by === 'you').length;
  lines.push(['Pictures sent', `${from.length} at once${yours ? `, ${yours} of them your originals` : ''}`]);
  if (m?.arrived) lines.push(['Pictures the model received', `${m.arrived.length}: ${m.arrived.map(([w, h]) => `${w}×${h}`).join(', ')}`]);
  if (made.redrawn !== undefined) lines.push(['Character redrawn first', made.redrawn ? 'Yes' : 'No']);
  if (made.detail) lines.push(['Size of the references', DETAIL[made.detail] ?? made.detail]);
  lines.push(['Seed', String(made.seed)], ['Model', `${made.model}, ${made.steps} steps, ${made.width}×${made.height}`]);
  return lines;
}
const short = (made) => {
  const { measured: m } = made;
  return [m && time(m.seconds), m?.model && gb(m.model), `${made.width}×${made.height}`, `${made.from.length} pictures`].filter(Boolean).join(' · ');
};
export const reportList = (made) => el('dl', { class: 'report' }, reportOf(made).flatMap(([what, value]) => [el('dt', { textContent: what }), el('dd', { textContent: value })]));

const load = (src) => new Promise((resolve) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src; });

const download = async (canvas, name) => {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  const link = el('a', { href: URL.createObjectURL(blob), download: `${name}.png` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

// All versions of one scene next to each other, with what each of them took. ways: [{ id, title, about, picture, made, checks, error }]
export function comparedPanel({ title, ways, busy, now, keeps, look, use, save, others, go, asks, show, step, trouble }) {
  const good = ways.filter((w) => w.picture);
  return el('section', { class: 'test' }, [
    el('h3', { textContent: `Which one is best? ${title}` }),
    el('p', { class: 'hint', textContent: 'The same words every time. Tap a picture to see it large next to yours. The one you choose is how every scene is made from then on. Nothing else is made until you say so.' }),
    el('div', { class: 'ways' }, ways.map((w) => el('div', { class: 'way' }, [
      el('strong', { textContent: w.title }),
      w.picture ? el('button', { class: 'plain', 'aria-label': `See ${w.title} large`, onclick: () => look(good.indexOf(w)) }, [el('img', { src: w.picture, alt: w.title })]) : el('p', { class: 'warn', textContent: `Did not work: ${w.error}` }),
      ...(w.made ? [el('span', { class: 'hint', textContent: short(w.made) })] : []),
      el('span', { class: 'hint', textContent: w.about }),
      ...(w.checks ?? []).filter((c) => c.level === 'warn').map((c) => el('p', { class: 'warn', textContent: c.text })),
      ...(w.picture ? [...(w.id === now ? [el('strong', { textContent: '✓ Your choice' })] : []), el('button', { textContent: 'Use this one', disabled: busy, onclick: () => use(w.id) })] : []),
    ]))),
    ...(good.length ? [el('div', { class: 'row' }, [
      ...(others && asks && !busy ? [el('button', { class: 'primary big', textContent: 'First say yes to the pictures above', onclick: show })] : others ? [el('button', { class: 'primary big', textContent: others > 1 ? `Make the other ${others} scenes like this` : 'Make the other scene like this', disabled: busy, onclick: go })] : []),
      el('button', { textContent: 'Save them all as one picture', onclick: save }),
    ])] : []),
    ...(busy ? [el('p', { class: 'now', textContent: `${step || 'Working on it'}. This takes about a minute for each picture.` })] : []),
    ...(trouble ? [el('p', { class: 'warn now', textContent: `It stopped: ${trouble}` })] : []),
    ...(others ? [el('p', { class: 'hint', textContent: 'Only pictures are made, and the one you chose stays. Nothing moves until you say so.' })] : []),
    ...(now ? [el('p', { class: 'hint', textContent: `Chosen: ${ways.find((w) => w.id === now)?.title ?? now}` })] : []),
    ...(keeps ? [el('p', { class: 'hint', textContent: 'Your picture from before stays in the video unless you choose one of these.' })] : []),
  ]);
}

// One file with everything, so that there is only one to send to somebody.
export async function saveCompared({ title, ways, refs }) {
  const pictures = await Promise.all([...ways.map((w) => w.picture), ...refs.map((r) => r.url)].map((url) => (url ? load(url) : null)));
  const [wide, high, gap] = [480, 892, 30];
  const canvas = el('canvas', { width: gap + ways.length * (wide + gap), height: high + 620 });
  const c = canvas.getContext('2d');
  const font = (size, bold) => { c.font = `${bold ? '600 ' : ''}${size}px -apple-system, Helvetica, Arial, sans-serif`; };
  const fit = (img, x, y, w, h) => { if (!img) return; const k = Math.min(w / img.naturalWidth, h / img.naturalHeight); c.drawImage(img, x, y, img.naturalWidth * k, img.naturalHeight * k); };
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = '#221f1b'; font(34, true); c.fillText(title, gap, 52);
  ways.forEach((w, i) => {
    const x = gap + i * (wide + gap);
    font(26, true); c.fillText(w.title, x, 105, wide);
    fit(pictures[i], x, 125, wide, high);
    font(21); c.fillText(w.made ? short(w.made) : 'Did not work', x, high + 160, wide);
    if (w.made?.measured?.mac) c.fillText(`Whole Mac: ${gb(w.made.measured.mac.most)} · seed ${w.made.seed} · ${w.made.steps} steps`, x, high + 190, wide);
  });
  font(26, true); c.fillText('Your pictures', gap, high + 250);
  refs.forEach((r, i) => { fit(pictures[ways.length + i], gap + i * 330, high + 275, 300, 290); font(19); c.fillText(r.name, gap + i * 330, high + 592, 300); });
  await download(canvas, `Compared, ${title}`);
}

// The result, everything that was sent, and the report in one picture, so that there is only one file to send to somebody.
export async function saveReport({ title, name, picture, sent, made }) {
  const [result, ...refs] = await Promise.all([picture, ...sent.map((r) => r.url)].map(load));
  const canvas = el('canvas', { width: 1800, height: 1500 });
  const c = canvas.getContext('2d');
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, canvas.width, canvas.height);
  const fit = (img, x, y, w, h) => {
    if (!img) return;
    const k = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    c.drawImage(img, x, y, img.naturalWidth * k, img.naturalHeight * k);
  };
  const font = (size, bold) => { c.font = `${bold ? '600 ' : ''}${size}px -apple-system, Helvetica, Arial, sans-serif`; };
  const wrap = (text, x, y, width, line, most) => {
    let row = '';
    let n = 0;
    for (const word of text.split(' ')) {
      if (c.measureText(`${row}${word}`).width > width && row) { c.fillText(row, x, y); y += line; row = ''; n += 1; if (n >= most) return y; }
      row += `${word} `;
    }
    c.fillText(row, x, y);
    return y + line;
  };
  c.fillStyle = '#221f1b';
  font(34, true); c.fillText(title, 40, 60);
  fit(result, 40, 90, 720, 1337);
  let y = 60;
  font(24, true); c.fillText('What the model was given', 800, y);
  refs.forEach((img, i) => {
    const x = 800 + i * 240;
    fit(img, x, y + 20, 225, 400);
    font(17); wrap(`Image ${i + 1}: ${sent[i].name} (${sent[i].by === 'you' ? 'original' : 'by the app'})`, x, y + 448, 220, 22, 3);
  });
  y = 590;
  for (const [what, value] of reportOf(made)) {
    font(20, true); c.fillText(what, 800, y);
    font(20); y = wrap(value, 1130, y, 630, 26, 3) + 8;
  }
  font(20, true); c.fillText('Exact words', 800, y + 16);
  font(16); wrap(made.prompt, 800, y + 46, 960, 21, Math.floor((1470 - y - 46) / 21));
  await download(canvas, name);
}

// The panel. scenes: [{ s, i, refs }]; at: the chosen one. use(id) chooses, start() makes the picture.
export function testPanel({ scenes, at, picture, busy, ready, asks, picks, thumb, forced, changed, use, start, close, compare, save, report }) {
  const { s, refs, left } = scenes.find((x) => x.s.id === at);
  return el('section', { class: 'test' }, [
    el('div', { class: 'between' }, [el('h3', { textContent: 'One test picture' }), el('button', { class: 'quiet', textContent: 'Close', onclick: close })]),
    el('p', { class: 'hint', textContent: 'Only this one scene is made. The first time, the app makes the empty place for it and asks you about that. Then it makes the picture and stops.' }),
    pick('Scene', { '': scenes.map((x) => [x.s.id, `${x.i + 1}. ${x.s.title} (${x.refs.length} ${x.refs.length === 1 ? 'picture' : 'pictures'})`]) }, at, use),
    el('label', {}, ['What the picture shows (write HERO for your character)', el('textarea', { value: s.visual, rows: 4, maxLength: 900, onchange: (e) => { s.visual = e.target.value; changed(); } })]),
    el('strong', { textContent: `Sent to the model: ${refs.length} of 4 pictures` }),
    el('div', { class: 'sents' }, refs.map(thumb)),
    ...picks,
    ...(refs.length < 4 ? [el('p', { class: 'hint', textContent: 'To fill all four, add more pictures of your character under References below, or choose another scene.' })] : []),
    ...(left.length ? [el('p', { class: 'hint', textContent: `Not sent: ${left.map((l) => `${l.name}. ${l.why}`).join(' ')}` })] : []),
    ...(forced ? [el('p', { class: 'warn', textContent: 'The character is still redrawn first, because there is no picture of it, or because it is marked as a real person.' })] : []),
    el('label', {}, ['Seed, locked for this scene', el('input', { type: 'number', min: 0, max: 2147483647, value: s.seed ?? '', onchange: (e) => { if (e.target.value === '') return; s.seed = Number(e.target.value); changed(); } })]),
    el('p', { class: 'hint', textContent: 'The same seed, words and pictures give the same picture again. Set for you: best quality, your original pictures, character redrawing off.' }),
    ...(asks ? [el('p', { class: 'hint', textContent: 'First look at the pictures above and say yes to them.' })] : [el('div', { class: 'row' }, [el('button', { class: 'primary big', textContent: picture ? 'Make it again with this seed' : 'Make this one picture', disabled: busy || !ready, onclick: start })])]),
    ...(picture ? [
      el('div', { class: 'tested' }, [
        el('img', { src: picture, alt: s.title }),
        el('div', {}, [...(report ? [reportList(report)] : []), el('div', { class: 'row' }, [el('button', { textContent: 'Compare with yours', onclick: compare }), ...(report ? [el('button', { textContent: 'Save the report as a picture', onclick: save })] : [])])]),
      ]),
    ] : []),
  ]);
}
