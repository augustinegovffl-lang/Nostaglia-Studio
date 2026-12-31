// What the picture AI gets for every scene, before anything is made: what is drawn once from somebody's pictures, which pictures go along and what the app
// prepared from them, what stays out and why, and the exact words. It comes from the functions that make the pictures, see src/approval/gets.js.
import { el } from './dom.js';
import { labelOf } from './side-by-side.js';
import { WAYS } from './ways-page.js';

const small = ({ url, name }, more = {}) => (url ? el('img', { src: url, alt: name, loading: 'lazy', ...more }) : el('div', { class: 'blank', textContent: '?' }));
const words = (title, text) => (text ? [el('details', { class: 'pieces' }, [el('summary', { textContent: title }), el('p', { class: 'prompt', textContent: text })])] : []);

const drawnFirst = (f) => el('figure', {}, [
  small(f.originals[0] ?? (f.url ? { url: f.url, name: f.name } : { name: f.name })), el('figcaption', {}, [
    el('strong', { textContent: f.name }), el('span', { class: 'hint', textContent: `${f.way ? `${WAYS[f.way].name}. ` : ''}${f.says}` }), ...words('The words for it', f.words),
  ]),
]);
const goesAlong = (s, i) => el('figure', {}, [
  small(s), el('figcaption', {}, [
    el('strong', { textContent: `Image ${i + 1}: ${s.name}` }), ...(s.made ? [labelOf(s.made)] : []),
    ...(s.later || s.says ? [el('span', { class: 'hint', textContent: s.says || 'Still to be made.' })] : []),
    ...(s.of?.length ? [el('span', { class: 'gets-of' }, [el('span', { class: 'hint', textContent: 'From' }), ...s.of.map((o) => small({ ...o, name: 'What it was made from' }))])] : []),
  ]),
]);
const staysOut = (l) => el('li', {}, [l.url ? small(l) : null, el('span', {}, [el('strong', { textContent: `${l.name}: ` }), l.why])].filter(Boolean));

// A scene of somebody's own files: every part of it, where it comes from, and what the app does with it. No AI gets any of them. words: what the video AI was told,
// when they have taken its film of the place.
const partOf = (p) => el('figure', {}, [
  small(p.originals[0] ?? p.sent?.[0] ?? { name: p.name }), el('figcaption', {}, [el('strong', { textContent: p.name }), labelOf(p.made, p.by), el('span', { class: 'hint', textContent: [p.says].flat().join(' ') })]),
]);
const ofFiles = (s, i, many) => el('section', { class: 'gets-scene' }, [
  el('h3', { textContent: many ? `${i + 1}. ${s.title}` : s.title }),
  s.pieces.length ? el('div', { class: 'gets-row' }, s.pieces.map(partOf)) : el('p', { class: 'hint', textContent: 'Nothing stands in this scene yet.' }),
  ...(s.left.length ? [el('details', { class: 'pieces' }, [el('summary', { textContent: 'More of yours that this scene doesn\'t use' }), el('ul', { class: 'gets-left' }, s.left.map(staysOut))])] : []),
  ...words('The exact words that the video AI got', s.words),
]);

function sceneOf(s, i, many) {
  const placed = s.left.filter((l) => l.placed);
  const missing = s.left.filter((l) => l.named && !l.placed);
  const others = s.left.filter((l) => !l.named);
  return el('section', { class: 'gets-scene' }, [
    el('h3', { textContent: many ? `${i + 1}. ${s.title}` : s.title }),
    ...(s.first.length ? [el('p', { class: 'side-title', textContent: s.first.some((f) => f.part) ? 'Made before it, one after the other, and shown to you' : 'Drawn once before it, and shown to you beside your picture' }), el('div', { class: 'gets-row' }, s.first.map(drawnFirst))] : []),
    s.sent.length ? el('p', { class: 'side-title', textContent: 'The pictures that the AI gets for this scene, in their order' }) : el('p', { class: 'hint', textContent: s.words ? 'No picture goes along. This scene is painted from words alone.' : 'Nothing is painted here. Your own picture is used as it is.' }),
    ...(s.sent.length ? [el('div', { class: 'gets-row' }, s.sent.map(goesAlong))] : []),
    ...(placed.length ? [el('p', { class: 'side-title', textContent: 'Already in the place' }), el('ul', { class: 'gets-left' }, placed.map(staysOut))] : []),
    ...(missing.length ? [el('p', { class: 'side-title', textContent: 'Can\'t be used here' }), el('ul', { class: 'gets-left warn' }, missing.map(staysOut))] : []),
    ...(others.length ? [el('p', { class: 'side-title', textContent: 'Not in this scene' }), el('ul', { class: 'gets-left' }, others.map(staysOut))] : []),
    ...words('The exact words for this scene', s.sent.length || s.words ? s.words : ''),
  ]);
}

// One scene, for the report of a video too, see scenes-part.js. files: whether it is put together out of somebody's own files.
export const sceneGets = (s, i, many, files) => (files ? ofFiles : sceneOf)(s, i, many);

// card: the folded part of the page. hooks: { project(), api, base(), shows() }. shows: 'pictures' where an AI paints, 'files' for scenes of own files, or null.
export function getsPanel(card, box, hooks) {
  let shown = '';
  let asked = 0;
  async function load(now) {
    shown = now;
    asked += 1;
    const mine = asked;
    if (!box.children.length) box.replaceChildren(el('p', { class: 'hint', textContent: 'One moment…' }));
    try {
      const { limit, scenes, files } = await hooks.api(`${hooks.base()}/approval/gets`);
      if (mine !== asked) return;
      if (files) {
        box.replaceChildren(el('p', { class: 'hint', textContent: 'Imported is your file itself. Composited is your file, put into the scene with light and shadow, and nothing in it is painted again. Generated is newly painted by an AI.' }), ...scenes.map((s, i) => ofFiles(s, i, scenes.length > 1)));
        return;
      }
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
    const shows = hooks.shows();
    card.hidden = !shows || !p?.scenes.length;
    card.querySelector('summary').textContent = shows === 'files' ? 'Where every part of your scenes comes from' : 'What the AI gets for every scene';
    if (card.hidden || !card.open || busy) return;
    const now = JSON.stringify([p.id, p.scenes.map((s) => [s.id, s.visual, s.motion, s.start, s.direct?.who, s.direct?.elsewhere, s.refs, s.composite]), (p.assets ?? []).map((a) => [a.id, a.name, a.description, a.how, a.sort, a.use, a.url, a.madeUrl]), (p.uses ?? []).map((u) => [u.id, u.way, u.pictures]), p.options, Object.values(p.shots ?? {}).map((s) => s.picture), p.starUrl, p.meeting?.on && [p.meeting.note, p.meeting.pictures.map((x) => x.url)], p.asks?.map((a) => a.id)]);
    if (now !== shown) load(now);
  };
  card.addEventListener('toggle', () => refresh(false));
  return { refresh };
}
