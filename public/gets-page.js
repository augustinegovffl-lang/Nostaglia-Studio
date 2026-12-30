// What the picture AI gets for every scene, before anything is made: what is drawn once from somebody's pictures, which pictures go along and what the app
// prepared from them, what stays out and why, and the exact words. It comes from the functions that make the pictures, see src/approval/gets.js.
import { el } from './dom.js';
import { WAYS } from './ways-page.js';

const small = ({ url, name }, more = {}) => (url ? el('img', { src: url, alt: name, loading: 'lazy', ...more }) : el('div', { class: 'blank', textContent: '?' }));
const words = (title, text) => (text ? [el('details', { class: 'pieces' }, [el('summary', { textContent: title }), el('p', { class: 'prompt', textContent: text })])] : []);

const drawnFirst = (f) => el('figure', {}, [
  small(f.originals[0] ?? { name: f.name }), el('figcaption', {}, [
    el('strong', { textContent: f.name }), el('span', { class: 'hint', textContent: `${f.way ? `${WAYS[f.way].name}. ` : ''}${f.says}` }), ...words('The words for it', f.words),
  ]),
]);
const goesAlong = (s, i) => el('figure', {}, [
  small(s), el('figcaption', {}, [
    el('strong', { textContent: `Image ${i + 1}: ${s.name}` }),
    ...(s.later || s.says ? [el('span', { class: 'hint', textContent: s.says || 'Still to be made.' })] : []),
    ...(s.of?.length ? [el('span', { class: 'gets-of' }, [el('span', { class: 'hint', textContent: 'From' }), ...s.of.map((o) => small({ ...o, name: 'What it was made from' }))])] : []),
  ]),
]);
const staysOut = (l) => el('li', {}, [l.url ? small(l) : null, el('span', {}, [el('strong', { textContent: `${l.name}: ` }), l.why])].filter(Boolean));

function sceneOf(s, i, many) {
  const missing = s.left.filter((l) => l.named);
  const others = s.left.filter((l) => !l.named);
  return el('section', { class: 'gets-scene' }, [
    el('h3', { textContent: many ? `${i + 1}. ${s.title}` : s.title }),
    ...(s.first.length ? [el('p', { class: 'side-title', textContent: 'Drawn once before it, and shown to you beside your picture' }), el('div', { class: 'gets-row' }, s.first.map(drawnFirst))] : []),
    s.sent.length ? el('p', { class: 'side-title', textContent: 'The pictures that the AI gets for this scene, in their order' }) : el('p', { class: 'hint', textContent: s.words ? 'No picture goes along. This scene is painted from words alone.' : 'Nothing is painted here. Your own picture is used as it is.' }),
    ...(s.sent.length ? [el('div', { class: 'gets-row' }, s.sent.map(goesAlong))] : []),
    ...(missing.length ? [el('p', { class: 'side-title', textContent: 'Can\'t be used here' }), el('ul', { class: 'gets-left warn' }, missing.map(staysOut))] : []),
    ...(others.length ? [el('p', { class: 'side-title', textContent: 'Not in this scene' }), el('ul', { class: 'gets-left' }, others.map(staysOut))] : []),
    ...words('The exact words for this scene', s.sent.length || s.words ? s.words : ''),
  ]);
}

// card: the folded part of the page. hooks: { project(), api, base(), isPainted() }
export function getsPanel(card, box, hooks) {
  let shown = '';
  let asked = 0;
  async function load(now) {
    shown = now;
    asked += 1;
    const mine = asked;
    if (!box.children.length) box.replaceChildren(el('p', { class: 'hint', textContent: 'One moment…' }));
    try {
      const { limit, scenes } = await hooks.api(`${hooks.base()}/approval/gets`);
      if (mine !== asked) return;
      box.replaceChildren(
        el('p', { class: 'hint', textContent: `The AI engine takes up to ${limit === 2 ? 'two' : 'four'} pictures for one scene. Whoever the scene names first comes first, then the place, then the picture for the style. When something of yours has no room, the app stops there and asks you.` }),
        ...scenes.map((s, i) => sceneOf(s, i, scenes.length > 1)),
      );
    } catch (err) {
      if (mine === asked) { box.replaceChildren(el('p', { class: 'warn', textContent: err.message })); shown = ''; }
    }
  }
  const refresh = (busy) => {
    const p = hooks.project();
    card.hidden = !hooks.isPainted() || !p?.scenes.length;
    if (card.hidden || !card.open || busy) return;
    const now = JSON.stringify([p.id, p.scenes.map((s) => [s.id, s.visual, s.motion, s.start, s.direct?.who, s.direct?.elsewhere, s.refs]), (p.assets ?? []).map((a) => [a.id, a.name, a.description, a.how, a.sort, a.use, a.url, a.madeUrl]), (p.uses ?? []).map((u) => [u.id, u.way, u.pictures]), p.options, Object.values(p.shots ?? {}).map((s) => s.picture), p.starUrl]);
    if (now !== shown) load(now);
  };
  card.addEventListener('toggle', () => refresh(false));
  return { refresh };
}
