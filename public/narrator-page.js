// The window behind "Narrator": connect somebody's own ElevenLabs account for the emotional narrator. save(change) keeps it and gives the new state.
import { el } from './dom.js';

export function narratorWindow(box, { now, save }) {
  let n = now;
  const said = el('p', { role: 'status', class: 'hint' });
  const act = (change, done) => async () => {
    said.className = 'hint';
    said.textContent = 'One moment';
    try {
      n = await save(change());
      fill();
      said.textContent = done;
    } catch (err) {
      said.className = 'warn';
      said.textContent = err.message;
    }
  };
  function fill() {
    const key = el('input', { type: 'password', autocomplete: 'off', spellcheck: false, placeholder: 'sk_' });
    const keep = el('button', { type: 'button', class: 'primary', textContent: 'Connect', onclick: act(() => ({ key: key.value }), 'Connected. Write "narrator" in your sentence to hear him.') });
    key.addEventListener('keydown', (e) => { if (e.key === 'Enter') keep.click(); });
    box.replaceChildren(
      el('div', { class: 'between' }, [el('h2', { textContent: 'The emotional narrator' }), el('button', { type: 'button', class: 'quiet', textContent: 'Close', onclick: () => box.close() })]),
      ...(n.onlyHere ? [
        el('p', { textContent: `${n.here ? 'The emotional voice on this Mac says his lines' : 'A free, flatter voice on this Mac says his lines'}, because "Only on this Mac" is switched on at the top. Switch it off to use ElevenLabs.` }),
      ] : n.ready ? [
        el('p', { textContent: `${n.voice} speaks in Cinematic Gaming Nostalgia videos when you ask for a narrator.` }),
        el('p', { class: 'hint', textContent: `This month the app has used ${n.letters.toLocaleString('en-US')} of at most ${n.limit.toLocaleString('en-US')} letters.` }),
      ] : [
        el('p', { textContent: `A grown-up player who talks to the hero and tries not to cry. ${n.here ? 'The emotional voice on this Mac says his lines, for free. For Sean, connect your own ElevenLabs account.' : 'The voice comes from your own ElevenLabs account. Without it, a free voice on this Mac says his lines, but it sounds flatter.'}` }),
        el('label', {}, ['Paste your ElevenLabs key', key]),
        el('div', { class: 'row' }, [keep]),
      ]),
      said,
      el('p', { class: 'hint', textContent: 'He only uses credits that are already in your plan, and stops before they run out. The key stays on this Mac. Only his lines are sent to ElevenLabs, never your pictures or videos.' }),
      ...(n.ready ? [el('button', { type: 'button', class: 'danger', textContent: 'Remove the key from this Mac', onclick: act(() => ({ key: '' }), 'The key is gone.') })] : []),
    );
  }
  fill();
  box.showModal();
}
