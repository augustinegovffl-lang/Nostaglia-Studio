// The window behind "What worked": everything the app made so far, with what somebody said about it. It can be searched, and it says
// what the app noticed by counting.
//   look(asked)     { words, verdict, kind, mode, from } gives { found, count, more } and, for the first page, { totals, noticed }
//   use(line, on)   whether new videos keep to what was noticed
//   open(id)        opens a video
//   modes           { id: name } of the kinds of video
import { el } from './dom.js';

const KINDS = { picture: 'Picture', clip: 'Clip', sheet: 'Clean picture', scene: 'Scene', voice: 'Voice', script: 'Story', video: 'Whole video', change: 'Your change' };
const VERDICTS = { '': 'Everything', kept: 'You kept it', wrong: 'It was wrong', changed: 'You changed it' };
const SAID = { kept: 'Kept', wrong: 'Wrong', open: 'Nobody said' };
const FIELD = { visual: 'what the scene shows', motion: 'how it moves', narration: 'the line' };
const number = (n) => Math.round(n).toLocaleString('en-US');
const day = (at) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const time = (s) => (s < 90 ? `${number(s)} seconds` : s < 5400 ? `${number(s / 60)} minutes` : `${(s / 3600).toFixed(1)} hours`);
const small = (text) => el('p', { class: 'hint', textContent: text });

// all: how much stands in the list. made: how many of these are pictures and clips of a model. A film out of somebody's own files can be finished without one.
const inAll = ({ all, made, kept, wrong, took, credits, dollars }) => (all ? [
  made ? `${number(made)} pictures and clips so far.` : 'No AI has painted or filmed anything so far.',
  !made ? '' : kept + wrong ? `Kept: ${number(kept)}. Wrong: ${number(wrong)}.` : 'You have not said yet which of them are good. Do that under "Check the scenes" of a video.',
  took ? `Your Mac worked ${time(took)} on everything here.` : '', dollars ? `Claude cost $${dollars.toFixed(2)}.` : '', credits ? `The voices took ${number(credits)} credits.` : '',
].filter(Boolean).join(' ') : 'Nothing was made yet. This list fills by itself with every picture, clip, voice and story.');

// How something was made, in one line.
const recipe = ({ model, by, settings: s, seed, copied, took, memory, credits, dollars }) => [
  model || by, s.width && `${s.width}x${s.height}`, s.steps && `${s.steps} steps`, s.num_frames && `${s.num_frames} frames`, seed !== null && `seed ${seed}`,
  copied && `copied from ${copied} picture${copied > 1 ? 's' : ''}`, took && `took ${time(took)}`, memory && `the Mac used up to ${(memory / 2 ** 30).toFixed(1)} GB`, credits && `${number(credits)} credits`, dollars && `$${dollars.toFixed(2)}`,
].filter(Boolean).join(', ');

export function recordWindow(box, { look, use, open, modes }) {
  const asked = { words: '', verdict: '', kind: '', mode: '', from: 0 };
  const [list, noticed, sum, count] = [el('div', { class: 'made-list' }), el('div'), small(''), el('p', { class: 'hint', role: 'status' })];
  const more = el('button', { type: 'button', textContent: 'Show more', hidden: true, onclick: () => { asked.from = list.children.length; show(false); } });

  const card = (e) => el('article', { class: 'made' }, [
    e.picture ? el('img', { src: e.picture, alt: '', loading: 'lazy' }) : el('span', { class: 'shown', style: e.moments ? `background-image: url("${e.moments}")` : '', textContent: e.moments ? '' : KINDS[e.kind] }),
    el('div', {}, [
      el('div', { class: 'row' }, [
        el('span', { class: `badge ${e.verdict}`, textContent: SAID[e.verdict] }),
        el('strong', { textContent: `${KINDS[e.kind] ?? 'Scene'}${e.n ? ` of scene ${e.n}` : ''}` }), el('span', { class: 'hint', textContent: `${e.title}, ${day(e.at)}` }),
        ...(e.project ? [el('button', { type: 'button', class: 'text', textContent: 'Open this video', onclick: () => { box.close(); open(e.project); } })] : []),
      ]),
      ...(e.line ? [el('p', { textContent: `“${e.line}”` })] : []),
      ...(e.reasons.length || e.note ? [el('p', { class: e.verdict === 'wrong' ? 'warn' : '', textContent: [...e.reasons, e.note && `You wrote: “${e.note}”`].filter(Boolean).join('. ') })] : []),
      ...e.changes.map((c) => small(c.wish ? `You asked for: “${c.wish}”` : `You changed ${FIELD[c.field] ?? 'it'} to: “${c.is}”`)),
      ...(e.prompt || recipe(e) ? [el('details', {}, [el('summary', { textContent: 'How it was made' }), small(recipe(e)), el('p', { class: 'words', textContent: e.prompt })])] : []),
    ]),
  ]);
  const line = (l) => {
    const tick = el('input', { type: 'checkbox', checked: l.on, onchange: () => use(l, tick.checked).catch((err) => { tick.checked = !tick.checked; count.textContent = err.message; }) });
    const text = [el('strong', { textContent: modes[l.mode] ?? 'Video' }), `: ${l.text} `, el('span', { class: 'hint', textContent: l.does })];
    return l.for === 'you' ? el('p', {}, text) : el('label', { class: 'tick' }, [tick, el('span', {}, text)]);
  };

  let turn = 0; // only the answer to the last question counts
  async function show(fresh = true) {
    const mine = (turn += 1);
    if (fresh) asked.from = 0;
    try {
      const now = await look(asked);
      if (mine !== turn) return;
      if (now.totals) sum.textContent = inAll(now.totals);
      if (now.noticed) noticed.replaceChildren(...(now.noticed.length ? [el('h3', { textContent: 'What the app noticed' }), ...now.noticed.map(line)] : [small('The app has not noticed anything yet. It needs to hear what you think of at least four scenes that have something in common.')]));
      list[fresh ? 'replaceChildren' : 'append'](...now.found.map(card));
      more.hidden = !now.more;
      count.textContent = now.count ? `${number(now.count)} found` : 'Nothing found. Try fewer words.';
    } catch (err) {
      count.textContent = err.message;
    }
  }

  let soon;
  const words = el('input', { type: 'search', placeholder: 'A character, a word, a model or a seed', 'aria-label': 'Search in everything the app made', oninput: () => { asked.words = words.value; clearTimeout(soon); soon = setTimeout(show, 200); } });
  const chips = Object.entries(VERDICTS).map(([id, text]) => el('button', { type: 'button', class: 'chip', textContent: text, 'aria-pressed': String(!id), onclick: () => {
    asked.verdict = id;
    chips.forEach((c, i) => c.setAttribute('aria-pressed', String(Object.keys(VERDICTS)[i] === id)));
    show();
  } }));
  const pick = (label, key, all, options) => el('select', { 'aria-label': label, onchange: (e) => { asked[key] = e.target.value; show(); } }, [el('option', { value: '', textContent: all }), ...Object.entries(options).map(([value, textContent]) => el('option', { value, textContent }))]);

  box.replaceChildren(
    el('div', { class: 'between' }, [el('h2', { textContent: 'What worked' }), el('button', { type: 'button', class: 'quiet', textContent: 'Close', onclick: () => box.close() })]),
    sum, noticed,
    el('div', { class: 'finding' }, [words, pick('Kind of video', 'mode', 'All kinds of video', modes), pick('Kind of thing', 'kind', 'All things', KINDS)]),
    el('div', { class: 'row' }, chips), count, list, more,
    small('The app writes this down on your Mac and counts it, to plan new videos better. The AI models themselves stay as they are and learn nothing from it.'),
  );
  show();
  box.showModal();
}
