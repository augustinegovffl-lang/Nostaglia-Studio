// Captions: a few big words at a time, each one popping up at the moment it is said. White with a thick black outline,
// the words that matter in yellow. They stay clear of the buttons that TikTok, Instagram and YouTube lay over a video.
import { clamp, spring } from './kit.js';

export const CAPTION = {
  font: 'TownCaption',
  size: 0.094,
  most: 4,
  letters: 15,
  white: '#ffffff',
  key: '#ffdf2b',
  ink: '#0d0b10',
  outline: 0.2, // sizes are parts of the picture's width
  safe: { side: 0.11, top: 0.12, bottom: 0.79 },
  places: [0.6, 0.66, 0.72, 0.53, 0.2], // heights to try, best first
};
let loading = null;
export const loadCaptionFont = (url = new URL('../vendor/fonts/montserrat-black.woff2', import.meta.url)) => {
  loading ||= new FontFace(CAPTION.font, `url(${url})`, { weight: '900' }).load().then((face) => {
    document.fonts.add(face);
  });
  return loading;
};

// What is shown: no quote marks, commas or full stops. The words that a rule or a joke hangs on are written in capitals by the plan.
const shown = (text) =>
  text
    .replace(/["“”„«»()]/g, '')
    .replace(/[.,;:…]+$/u, '')
    .replace(/^[.,;:…]+/u, '');
const SMALL = new Set([
  'a',
  'an',
  'the',
  'of',
  'to',
  'in',
  'on',
  'at',
  'for',
  'and',
  'or',
  'but',
  'so',
  'is',
  'was',
  'my',
  'his',
  'her',
  'their',
  'our',
  'your',
  'who',
  'that',
]);

// words: [{ text, start, end, key, loud, shot }] with times in the whole film. A group ends at a pause, a full stop, a cut or when it is full.
export function groupWords(words, { most = CAPTION.most, letters = CAPTION.letters } = {}) {
  const groups = [];
  let open = null;
  // "forty-" and "one" are heard as two words but read as one.
  words = words.reduce((list, w) => {
    const last = list[list.length - 1];
    if (last && /-$/.test(last.text) && last.shot === w.shot)
      list[list.length - 1] = { ...last, text: last.text + w.text, end: w.end, key: last.key || w.key };
    else list.push(w);
    return list;
  }, []);
  words.forEach((w, i) => {
    const text = shown(w.text);
    if (!text) return;
    const next = words[i + 1];
    const long = (open ? open.words.reduce((n, x) => n + x.text.length + 1, 0) : 0) + text.length;
    const last = /[.!?…]["”']?$/.test(w.text); // the last word of a sentence may squeeze in
    if (
      open &&
      (w.fresh ||
        open.shot !== w.shot ||
        open.loud ||
        w.loud ||
        open.words.length >= most ||
        long > letters * 1.5 ||
        (open.words.length >= 2 && long > letters * (last ? 1.35 : 1)))
    )
      open = null;
    if (!open) {
      open = { words: [], shot: w.shot, loud: !!w.loud, fresh: !!w.fresh };
      groups.push(open);
    }
    open.words.push({ text: w.loud ? text.toUpperCase() : text, start: w.start, end: w.end, key: !!w.key || !!w.loud });
    if (/[.!?…]["”']?$/.test(w.text) || (next && next.start - w.end > 0.22) || (/[,;:]["”']?$/.test(w.text) && open.words.length > 1))
      open = null;
  });
  // A small word alone at the end of a group reads better in the next one ("a kid falls out | of the sky").
  for (let i = 0; i + 1 < groups.length; i += 1) {
    const [a, b] = [groups[i], groups[i + 1]];
    const last = a.words[a.words.length - 1];
    if (
      a.shot === b.shot &&
      !b.fresh &&
      !a.loud &&
      !b.loud &&
      a.words.length > 2 &&
      b.words.length < most &&
      SMALL.has(last.text.toLowerCase()) &&
      b.words[0].start - last.end < 0.2
    )
      b.words.unshift(a.words.pop());
  }
  for (let i = 0; i + 1 < groups.length; i += 1) {
    const [a, b] = [groups[i], groups[i + 1]];
    if (
      b.words.length === 1 &&
      a.shot === b.shot &&
      !b.fresh &&
      !a.loud &&
      !b.loud &&
      a.words.length > 2 &&
      b.words[0].start - a.words[a.words.length - 1].end < 0.2
    )
      b.words.unshift(a.words.pop());
  }
  groups.forEach((g) => {
    g.start = g.words[0].start;
  });
  groups.forEach((g, i) => {
    const next = groups[i + 1];
    const said = g.words[g.words.length - 1].end;
    g.end = next ? Math.min(next.start, said + 0.5) : said + 0.5;
    if (next && next.start - said < 0.35) g.end = next.start;
  });
  return groups;
}

// One or two lines of about the same length.
function linesOf(g, words, size, wide) {
  g.font = `900 ${size}px ${CAPTION.font}`;
  const gap = size * 0.27;
  const w = words.map((x) => g.measureText(x.text).width);
  const long = (a, b) => w.slice(a, b).reduce((n, v) => n + v, 0) + gap * (b - a - 1);
  const all = words.length;
  let lines = [[0, all]];
  if (all > 1 && long(0, all) > wide * 1.14) {
    // a little too long is made smaller, much too long gets two lines
    let best = Infinity;
    for (let c = 1; c < all; c += 1) {
      const worst = Math.max(long(0, c), long(c, all));
      if (worst < best) {
        best = worst;
        lines = [
          [0, c],
          [c, all],
        ];
      }
    }
  }
  return { lines: lines.map(([a, b]) => ({ a, b, long: long(a, b) })), w, gap };
}

// Draw what is said at time t. y: the height of the middle of the text, as a part of the picture.
export function drawCaption(g, groups, t, { W, H, y = CAPTION.places[0] } = {}) {
  const now = groups.find((x) => t >= x.start - 0.001 && t < x.end);
  if (!now) return null;
  const wide = W * (1 - CAPTION.safe.side * 2);
  let size = W * CAPTION.size * (now.loud ? 1.5 : 1);
  let set = linesOf(g, now.words, size, wide);
  const most = Math.max(...set.lines.map((l) => l.long));
  if (most > wide) {
    size *= wide / most;
    set = linesOf(g, now.words, size, wide);
  }
  const step = size * 1.12;
  const top = H * y - ((set.lines.length - 1) * step) / 2;
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.miterLimit = 2;
  const laid = [];
  set.lines.forEach((line, row) => {
    let x = W / 2 - line.long / 2;
    for (let i = line.a; i < line.b; i += 1) {
      laid.push([now.words[i], x + set.w[i] / 2, top + row * step, i]);
      x += set.w[i] + set.gap;
    }
  });
  // Outlines first, so no letter is covered by its neighbour's outline.
  for (const pass of ['back', 'front'])
    for (const [w, x, cy, i] of laid) {
      const k = t - w.start;
      if (k < -0.02) continue;
      const grow = clamp(0.62 + 0.38 * spring(k + 0.034, 26, 15), 0.5, 1.14);
      const kick = w.key ? 0.06 * Math.exp(-Math.max(0, k) * 9) : 0;
      g.save();
      g.translate(x, cy);
      if (now.loud) g.rotate((i % 2 ? 1 : -1) * (0.05 + 0.03 * Math.sin(k * 40) * Math.exp(-k * 8)));
      g.scale(grow + kick, grow + kick);
      g.font = `900 ${size}px ${CAPTION.font}`;
      if (pass === 'back') {
        g.strokeStyle = CAPTION.ink;
        g.fillStyle = CAPTION.ink;
        g.lineWidth = size * CAPTION.outline;
        g.shadowColor = 'rgba(0,0,0,.45)';
        g.shadowBlur = size * 0.16;
        g.shadowOffsetY = size * 0.05;
        g.strokeText(w.text, 0, size * 0.03);
      } else {
        g.fillStyle = w.key ? CAPTION.key : CAPTION.white;
        g.fillText(w.text, 0, size * 0.03);
      }
      g.restore();
    }
  g.restore();
  return {
    top: (top - size * 0.62) / H,
    bottom: (top + (set.lines.length - 1) * step + size * 0.62) / H,
    left: 0.5 - Math.min(wide, most) / W / 2,
    right: 0.5 + Math.min(wide, most) / W / 2,
    text: now.words.map((w) => w.text).join(' '),
  };
}
// The best height for a shot: the first one where the text covers no face. faces: boxes { left, right, top, bottom } in parts of the picture.
// In a very close shot there is no such place. Then the text may go over the forehead, but not over the eyes or the mouth.
export function placeCaption(faces, { tall = 0.075, wide = 0.42, places = CAPTION.places } = {}) {
  const over = (box, y) =>
    Math.max(0, Math.min(box.bottom, y + tall) - Math.max(box.top, y - tall)) *
    Math.max(0, Math.min(box.right, 0.5 + wide) - Math.max(box.left, 0.5 - wide));
  let best = [places[0], Infinity];
  for (const y of places) {
    let bad = 0;
    for (const f of faces) bad += (0.25 * over(f, y) + 0.75 * over({ ...f, top: f.top + (f.bottom - f.top) * 0.36 }, y)) * (f.weight ?? 1);
    if (bad < best[1] - 1e-4) best = [y, bad];
    if (bad < 1e-4) break;
  }
  return best[0];
}
