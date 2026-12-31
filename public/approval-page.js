// What waits for somebody's answer in the open video, one question at a time: their originals beside the result, see side-by-side.js. Nothing is drawn from
// their pictures, filmed or used any further before they have answered. What the questions are is decided by the app, see src/approval/index.js.
import { el } from './dom.js';
import { labelOf, sideBySide } from './side-by-side.js';

// What stands above a question and on its buttons, by what it is about.
const own = (project) => project.options.kind === 'composite';
// The first picture of a video that follows a plan is its opening. After a yes to it nothing is filmed yet, see src/composite/steps.js.
const opens = (ask, { direction, scenes }) => ask.about === 'look' && !!direction && scenes[0]?.id === ask.scene;
const WORDS = {
  way: (ask) => ({ question: `How may the app use ${ask.id === 'way-star' ? 'your picture' : `your picture of ${ask.name}`}?` }),
  redraw: (ask) => ({ question: ask.id === 'master-star' ? 'Is this still the one from your picture?' : `Is this still ${ask.name}?`, yes: 'Yes, use this one', no: 'No, not from my picture', change: 'Change something', again: 'Draw it again', save: 'Draw it like that' }),
  master: (ask) => ({ question: `Should ${ask.name} look like this?`, yes: 'Yes, use this one', change: 'Change something', again: 'Draw another one', save: 'Draw it like that' }),
  left: () => ({ question: 'This can\'t be used here', yes: 'Go on without it', no: 'I change it myself' }),
  look: (ask, project) => ({ question: opens(ask, project) ? 'Is this how the video should begin?' : 'Is this how it should look?', yes: opens(ask, project) ? 'Yes, this is the opening' : own(project) || ask.moves ? 'Yes, film it' : 'Yes, use it', no: 'No', change: 'Change something', again: 'Paint it again', save: own(project) ? 'Save it' : 'Paint it like that' }),
};
const NOTHING = { way: 'Nothing is drawn before you choose.', redraw: 'No scene uses it before your yes.', master: 'No scene uses it before your yes.', left: 'Nothing is painted before you answer.', look: 'Nothing is filmed before your yes.' };
const many = (n, one, more) => (n === 1 ? one : `${n} ${more}`);

// What was done with every piece, in plain words.
export const whatWasDone = (pieces) => pieces.map((p) => el('div', { class: 'piece' }, [
  el('p', {}, [el('strong', { textContent: p.name }), ' ', labelOf(p.made, p.by)]),
  el('p', { class: 'hint', textContent: [p.says].flat().join(' ') }),
  ...(p.sent?.some((s) => s.url && !p.originals.some((o) => o.url === s.url)) ? [el('div', { class: 'row' }, p.sent.map((s) => el('figure', { class: 'sent' }, [el('img', { src: s.url, alt: s.name, loading: 'lazy' }), el('figcaption', { textContent: s.name, title: s.says ?? '' })])))] : []),
]));
const wordsFor = (words) => (words ? [el('details', { class: 'pieces' }, [el('summary', { textContent: 'The exact words that the picture AI got' }), el('p', { class: 'prompt', textContent: words })])] : []);

// What somebody wanted to be different in a scene of their own files, as long as it has not been shown to them once more.
export function wishFor({ approval, asks = [] }, sceneId) {
  const look = approval?.looks?.[sceneId];
  if (look?.said !== 'change' || !look.note || asks.some((a) => a.scene === sceneId)) return [];
  return [el('p', { class: 'wish-note' }, [el('strong', { textContent: 'You wanted: ' }), look.note, el('span', { class: 'hint', textContent: ' Change it here, then press the button. You see the new picture beside your originals first.' })])];
}

// hooks: { project(), api, base(), safely, take(saved), flush(), refreshStatus(), refresh(), goesOn() }. goesOn: what comes after a yes.
export function asksPanel(box, hooks) {
  let shown = '';
  let open = null; // the question that somebody has picked themselves, when there are several
  const send = (path, body, yes = false) => hooks.safely(async () => {
    await hooks.flush();
    const saved = await hooks.api(`${hooks.base()}/${path}`, { method: 'POST', body });
    if (saved?.scenes) hooks.take(saved); // the video, and not the work that was started
    await hooks.refreshStatus();
    hooks.refresh();
    if (yes) await hooks.goesOn?.();
  });
  const answer = (ask) => (said, note) => send(`approval/${ask.id}`, { answer: said, note }, said === 'yes')();
  // All of them small, so that somebody sees what there is before they say yes to everything. A question can show later moments of its scene as well.
  const small = (a, now) => {
    const later = a.result?.more?.length ?? 0;
    const name = later ? `${a.name}, with ${many(later, 'a later moment', 'later moments')}` : a.name;
    return el('button', { type: 'button', title: name, 'aria-label': name, 'aria-pressed': String(a === now), onclick: () => { open = a.id; panel.refresh(false); } }, [
      el('img', { src: (a.result ?? a.originals[0])?.url, alt: '', loading: 'lazy' }), ...(later ? [el('span', { class: 'later', textContent: `+${later}` })] : []),
    ]);
  };
  const strip = (asks, now) => el('div', { class: 'side-strip' }, asks.map((a) => small(a, now)));
  function fill(project, asks, ordered) {
    const again = ordered ? el('p', { class: 'hint', textContent: `${many(ordered, 'One picture is', 'pictures are')} made once more after your last answer.` }) : null;
    // What they wanted to be different was cut off, so they start it again.
    if (!asks.length) {
      return [el('h2', { textContent: many(ordered, 'One picture waits to be made once more', 'pictures wait to be made once more') }), el('p', { textContent: 'You wanted something else in it, and that was not finished.' }),
        el('div', { class: 'row' }, [el('button', { type: 'button', class: 'primary big', textContent: 'Make it now', onclick: send('runs', { kind: 'redo' }) })])];
    }
    const ask = asks.find((a) => a.id === open) ?? asks[0];
    const { question, ...names } = WORDS[ask.about](ask, project);
    const pictures = asks.filter((a) => a.result).length;
    const scene = ask.moment || (project.scenes.length > 1 && ask.scene && !opens(ask, project)) ? `${ask.name}: ` : '';
    return [
      ...(asks.length > 1 ? [el('div', { class: 'between' }, [
        el('div', {}, [el('p', { class: 'hint', textContent: `${asks.length} questions wait for you. This is ${ask === asks[0] ? 'the first of them' : 'one of them'}.` }), strip(asks, ask)]),
        ...(pictures > 1 ? [el('button', { type: 'button', textContent: `Yes to all ${pictures} pictures`, onclick: send('approval/all', {}, true) })] : []),
      ])] : []),
      ...(again ? [again] : []),
      sideBySide({
        ...ask, question: `${scene}${question}`, says: [ask.why, ask.says, NOTHING[ask.about]].flat(), names, onAnswer: answer(ask),
        more: [...(ask.pieces?.length ? [el('details', { class: 'pieces' }, [el('summary', { textContent: 'What the app did with each of them' }), ...whatWasDone(ask.pieces)])] : []), ...wordsFor(ask.words)],
      }),
    ];
  }
  const panel = {
    refresh(busy) {
      const project = hooks.project();
      const { asks = [], ordered = 0, id } = project ?? {};
      box.hidden = busy || !(asks.length || ordered);
      const now = box.hidden ? '' : JSON.stringify([id, asks, ordered, open]);
      if (now === shown) return; // somebody may be writing in it
      const first = !shown;
      shown = now;
      if (box.hidden) { open = null; box.replaceChildren(); return; }
      box.replaceChildren(...fill(project, asks, ordered));
      if (first) box.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    },
  };
  return panel;
}
