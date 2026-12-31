// The page's parts for who writes the scripts, the short questions after a prompt, and what somebody thought of a video.
import { $, el } from './dom.js';

export const money = (usd) => (usd < 0.995 ? `${Math.max(1, Math.round(usd * 100))} cent${Math.round(usd * 100) > 1 ? 's' : ''}` : `$${usd.toFixed(2)}`);
const spent = ({ spentUsd, limitUsd }) => `$${spentUsd.toFixed(2)} of your $${limitUsd.toFixed(2)} limit used this month`;

// One sentence for the start page: who writes, and what it costs before anything is asked.
export function aboutWriter(w) {
  if (!w.on) return 'The free writer on this Mac writes the script.';
  if (!w.room) return `Your Claude limit of $${w.limitUsd.toFixed(2)} this month is almost used up, so the free writer on this Mac writes the script.`;
  return `Claude writes the script for ${w.measured ? 'about' : 'roughly'} ${money(w.usualUsd)}, never more than ${money(w.mostUsd)}. ${spent(w)}.`;
}
export const paidFor = ({ script }) => (script?.costUsd ? `${script.by === 'claude' ? 'Claude wrote the script for' : 'Claude was tried, which cost'} ${money(script.costUsd)}.` : null);

// The window behind "Script writer". save(change) keeps it and gives the new state.
export function writerWindow(box, { now, save }) {
  let w = now;
  const said = el('p', { role: 'status', class: 'hint' });
  const act = (change, done) => async () => {
    said.textContent = 'One moment';
    try {
      w = await save(change());
      fill();
      said.textContent = done;
    } catch (err) {
      said.textContent = err.message;
      said.className = 'warn';
      return;
    }
    said.className = 'hint';
  };
  function fill() {
    const key = el('input', { type: 'password', autocomplete: 'off', spellcheck: false, placeholder: 'sk-ant-', id: 'claude-key' });
    const keep = el('button', { type: 'button', class: 'primary', textContent: 'Save the key', onclick: act(() => ({ key: key.value }), 'The key works. Claude now writes your scripts.') });
    key.addEventListener('keydown', (e) => { if (e.key === 'Enter') keep.click(); });
    const limit = el('input', { type: 'number', min: 0.5, max: 50, step: 0.5, value: w.limitUsd, onchange: () => act(() => ({ limitUsd: limit.value }), 'Limit saved.')() });
    const who = (on, title, line) => el('label', {}, [
      el('input', { type: 'radio', name: 'writer', checked: w.on === on, onchange: act(() => ({ on }), 'Saved.') }), el('span', {}, [el('strong', { textContent: title }), line]),
    ]);
    box.replaceChildren(
      el('div', { class: 'between' }, [el('h2', { textContent: 'Who writes your scripts?' }), el('button', { type: 'button', class: 'quiet', textContent: 'Close', onclick: () => box.close() })]),
      ...(w.onlyHere ? [
        el('p', { textContent: 'The free writer, Gemma, writes them, because "Only on this Mac" is switched on at the top. Switch it off to use Claude.' }),
      ] : w.hasKey ? [
        el('div', { class: 'kinds' }, [
          who(true, 'Claude', `Better stories, ${w.measured ? 'about' : 'roughly'} ${money(w.usualUsd)} each, never more than ${money(w.mostUsd)}`),
          who(false, 'The free writer', 'Gemma, on this Mac. Costs nothing'),
        ]),
        el('label', {}, ['The most Claude may cost in a month, in dollars', limit]),
        el('p', { class: 'hint', textContent: `${spent(w)}. When it is reached, the free writer takes over.` }),
      ] : [
        el('p', { textContent: `Claude writes better stories than the free writer. It costs roughly ${money(w.usualUsd)} a script, never more than ${money(w.mostUsd)}, and stops at $${w.limitUsd.toFixed(2)} a month. You can change that limit afterwards.` }),
        el('label', {}, ['Paste your Claude key', key]),
        el('div', { class: 'row' }, [keep]),
      ]),
      said,
      el('p', { class: 'hint', textContent: 'The key stays on this Mac. To write a script, your idea, your settings and the words of stories you liked are sent to Claude, which may keep them for 30 days. Your pictures, videos and voice are never sent. Those are made on this Mac for free.' }),
      ...(w.hasKey ? [el('button', { type: 'button', class: 'danger', textContent: 'Remove the key from this Mac', onclick: act(() => ({ key: '' }), 'The key is gone. The free writer writes your scripts.') })] : []),
    );
  }
  fill();
  box.showModal();
}

// A quick question with one button for each answer. Gives the chosen value, or undefined when somebody goes back.
export function ask(question, choices) {
  const box = $('#question');
  return new Promise((resolve) => {
    const done = (value) => { box.hidden = true; $('#go-row').hidden = false; resolve(value); };
    box.replaceChildren(
      el('h2', { textContent: question }),
      el('div', { class: 'row' }, choices.map(({ value, label, best }) => el('button', { type: 'button', class: best ? 'primary' : '', textContent: label, onclick: () => done(value) }))),
      el('button', { type: 'button', class: 'quiet', textContent: 'Back', onclick: () => done(undefined) }),
    );
    $('#go-row').hidden = true;
    box.hidden = false;
    box.querySelector('.primary')?.focus();
  });
}

// Did you like it? The answer teaches the next video. no: what else somebody can do who says no.
export function verdictBox(verdict, save, no = '') {
  const why = el('input', { maxLength: 300, value: verdict?.why || '', placeholder: verdict?.liked ? 'What was good? For example: the goose' : 'What was wrong? For example: too slow', 'aria-label': 'Why' });
  const button = (liked, label) => el('button', { type: 'button', class: verdict?.liked === liked ? 'chosen' : '', 'aria-pressed': String(verdict?.liked === liked), textContent: label, onclick: () => save({ liked, why: verdict?.liked === liked ? why.value : '' }) });
  return el('div', { class: 'verdict' }, [
    el('div', { class: 'row' }, [el('strong', { textContent: 'Did you like it?' }), button(true, 'Yes'), button(false, 'No')]),
    ...(verdict ? [
      el('div', { class: 'row change' }, [why, el('button', { type: 'button', textContent: 'Save', onclick: () => save({ liked: verdict.liked, why: why.value }) })]),
      el('p', { class: 'hint', textContent: verdict.liked ? 'Your next videos learn from this one.' : `Your next videos will stay away from this. ${no}`.trim() }),
    ] : []),
  ]);
}
