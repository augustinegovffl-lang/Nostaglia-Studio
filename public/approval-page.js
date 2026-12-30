// What waits for somebody's yes in the open video, one question at a time: their originals beside the result, see side-by-side.js. Nothing is filmed or used
// any further before they have answered. What the questions are is decided by the app, see src/approval/index.js.
import { el } from './dom.js';
import { labelOf, sideBySide } from './side-by-side.js';

const QUESTION = { look: 'Is this how it should look?' };
const NAMES = { look: { yes: 'Yes, film it', no: 'No', change: 'Change something' } };
// The first picture of a video that follows a plan is its opening. After a yes to it nothing is filmed yet, see src/composite/steps.js.
const opens = (ask, { direction, scenes }) => ask.about === 'look' && !!direction && scenes[0]?.id === ask.scene;
const OPENING = { question: 'Is this how the video should begin?', names: { ...NAMES.look, yes: 'Yes, this is the opening' } };

// What was done with every piece, in plain words.
export const whatWasDone = (pieces) => pieces.map((p) => el('div', { class: 'piece' }, [
  el('p', {}, [el('strong', { textContent: p.name }), ' ', labelOf(p.made, p.by)]),
  el('p', { class: 'hint', textContent: [p.says].flat().join(' ') }),
  ...(p.sent?.some((s) => s.url && !p.originals.some((o) => o.url === s.url)) ? [el('div', { class: 'row' }, p.sent.map((s) => el('figure', { class: 'sent' }, [el('img', { src: s.url, alt: s.name, loading: 'lazy' }), el('figcaption', { textContent: s.name, title: s.says ?? '' })])))] : []),
]));

// What somebody wanted to be different in a scene of their own files, as long as it has not been shown to them once more.
export function wishFor({ approval, asks = [] }, sceneId) {
  const look = approval?.looks?.[sceneId];
  if (look?.said !== 'change' || !look.note || asks.some((a) => a.scene === sceneId)) return [];
  return [el('p', { class: 'wish-note' }, [el('strong', { textContent: 'You wanted: ' }), look.note, el('span', { class: 'hint', textContent: ' Change it here, then press the button. You see the new picture beside your originals first.' })])];
}

// hooks: { project(), api, base(), safely, take(saved), flush(), refreshStatus(), refresh() }
export function asksPanel(box, hooks) {
  let shown = '';
  const answer = (ask) => hooks.safely(async (said, note) => {
    await hooks.flush();
    hooks.take(await hooks.api(`${hooks.base()}/approval/${ask.id}`, { method: 'POST', body: { answer: said, note } }));
    await hooks.refreshStatus();
    hooks.refresh();
  });
  return {
    refresh(busy) {
      const { asks = [], id } = hooks.project() ?? {};
      const [ask] = asks;
      box.hidden = busy || !ask;
      const now = ask ? JSON.stringify([id, asks]) : '';
      if (now === shown) return; // somebody may be writing in it
      shown = now;
      if (!ask) { box.replaceChildren(); return; }
      const scenes = hooks.project().scenes.length > 1 && ask.scene ? `${ask.name}: ` : '';
      box.replaceChildren(
        ...(asks.length > 1 ? [el('p', { class: 'hint', textContent: `${asks.length} pictures wait for you. This is the first of them.` })] : []),
        sideBySide({
          ...ask, question: opens(ask, hooks.project()) ? OPENING.question : `${scenes}${QUESTION[ask.about] ?? 'Is this right?'}`, says: [ask.says, 'Nothing is filmed before your yes.'],
          names: opens(ask, hooks.project()) ? OPENING.names : NAMES[ask.about], onAnswer: answer(ask),
          more: [el('details', { class: 'pieces' }, [el('summary', { textContent: 'What the app did with each of them' }), ...whatWasDone(ask.pieces ?? [])])],
        }),
      );
      box.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    },
  };
}
